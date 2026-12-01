// Proof Runner — everything the player sees.
// One job: the board, the sprites, the timing marks, the HUD, the
// particles and the terminal panel, all drawn from state. No rules here.

window.ProofRunner = window.ProofRunner || {};
(function (PR) {
  'use strict';

  var G = PR.GEOM;
  var C = PR.COLORS;
  var texturePattern = null;

  function font(weight, size) {
    return weight + ' ' + size + 'px system-ui, "Segoe UI", Arial, sans-serif';
  }

  function makeTexture(ctx) {
    var off = document.createElement('canvas');
    off.width = 160;
    off.height = 160;
    var o = off.getContext('2d');
    var rng = PR.makeRng(20261201);
    for (var i = 0; i < 110; i++) {
      o.fillStyle = 'rgba(70, 45, 20, ' + (0.03 + rng() * 0.05).toFixed(3) + ')';
      o.beginPath();
      o.arc(rng() * 160, rng() * 160, 0.6 + rng() * 1.4, 0, Math.PI * 2);
      o.fill();
    }
    for (var j = 0; j < 14; j++) {
      o.strokeStyle = 'rgba(70, 45, 20, 0.035)';
      o.lineWidth = 1;
      o.beginPath();
      var x = rng() * 160, y = rng() * 160;
      o.moveTo(x, y);
      o.lineTo(x + (rng() - 0.5) * 22, y + (rng() - 0.5) * 6);
      o.stroke();
    }
    texturePattern = ctx.createPattern(off, 'repeat');
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- glyphs -----------------------------------------------------------

  function drawGlyph(ctx, kind, cx, cy, size, color, rotation) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation || 0);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3, size * 0.07);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    var r = size / 2;
    if (kind === 'star') {
      ctx.beginPath();
      for (var i = 0; i < 10; i++) {
        var rad = i % 2 === 0 ? r : r * 0.45;
        var a = -Math.PI / 2 + (i * Math.PI) / 5;
        var px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'sun') {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      for (var k = 0; k < 8; k++) {
        var ang = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.6, Math.sin(ang) * r * 0.6);
        ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        ctx.stroke();
      }
    } else if (kind === 'spiral') {
      ctx.beginPath();
      for (var t = 0; t <= Math.PI * 5; t += 0.15) {
        var rr = (t / (Math.PI * 5)) * r;
        var sx = Math.cos(t) * rr, sy = Math.sin(t) * rr;
        if (t === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    } else if (kind === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = C.paper;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.45);
      ctx.lineTo(r * 0.45, 0);
      ctx.lineTo(0, r * 0.45);
      ctx.lineTo(-r * 0.45, 0);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'wave') {
      for (var w = -1; w <= 1; w++) {
        ctx.beginPath();
        for (var x = -r; x <= r; x += 6) {
          var y = Math.sin((x / r) * Math.PI * 1.5) * r * 0.28 + w * r * 0.42;
          if (x === -r) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else { // plus
      var t2 = r * 0.34;
      ctx.beginPath();
      ctx.moveTo(-t2, -r); ctx.lineTo(t2, -r); ctx.lineTo(t2, -t2);
      ctx.lineTo(r, -t2); ctx.lineTo(r, t2); ctx.lineTo(t2, t2);
      ctx.lineTo(t2, r); ctx.lineTo(-t2, r); ctx.lineTo(-t2, t2);
      ctx.lineTo(-r, t2); ctx.lineTo(-r, -t2); ctx.lineTo(-t2, -t2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- stamps -----------------------------------------------------------

  function drawStamp(ctx, state, s) {
    var finalWindow = s.state === 'raised' && s.warnLeft <= 180;
    var cx = s.x + s.w / 2, cy = s.y + s.h / 2;

    if (s.state === 'raised') {
      // Shadow: tightens in the final window.
      ctx.fillStyle = finalWindow ? 'rgba(23, 19, 16, 0.32)' : 'rgba(23, 19, 16, 0.16)';
      var sh = finalWindow ? 4 : 10;
      ctx.fillRect(s.x + 2, s.y + sh, s.w, s.h);

      // Dashed vermilion footprint; the border doubles in the final window.
      ctx.save();
      ctx.strokeStyle = C.vermilion;
      ctx.lineWidth = finalWindow ? 6 : 3;
      ctx.setLineDash([12, 9]);
      ctx.strokeRect(s.x, s.y, s.w, s.h);
      ctx.restore();

      // Four timing ticks along the top edge; each closes in turn.
      for (var i = 0; i < 4; i++) {
        var tx = s.x + (s.w * (2 * i + 1)) / 8 - 8;
        var ty = s.y - 8;
        ctx.fillStyle = i < s.ticksClosed ? C.vermilion : C.paper;
        ctx.strokeStyle = C.vermilion;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.rect(tx, ty, 16, 16);
        ctx.fill();
        ctx.stroke();
      }

      // Ink pips: four small squares stacked inside the right edge.
      for (var p = 0; p < 4; p++) {
        var px = s.x + s.w - 22;
        var py = s.y + 10 + p * 16;
        ctx.fillStyle = p < s.pips ? C.ink : 'rgba(21, 154, 140, 0.18)';
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.rect(px, py, 11, 11);
        ctx.fill();
        ctx.stroke();
      }

      // Timing chevrons for offset presses (wave 3 and later).
      if (s.chevrons > 0) {
        ctx.fillStyle = C.vermilion;
        ctx.font = font(800, 30);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        var marks = s.chevrons === 2 ? '»»' : '»';
        ctx.fillText(marks, s.x + 10, s.y + s.h - 10);
      }
    } else {
      // Landed: one-frame compression flash, then the printed glyph.
      if (state.time < s.flashUntil) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.86);
        ctx.fillStyle = C.vermilion;
        ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
        ctx.restore();
        return;
      }
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(s.x, s.y, s.w, s.h);
      var rot = ((s.bornAt % 7) - 3) * 0.02;
      ctx.globalAlpha = 0.92;
      drawGlyph(ctx, s.glyph, cx, cy, Math.min(s.w, s.h) * 0.62, C.ink, rot);
      ctx.globalAlpha = 1;
    }
  }

  // ---- the roller -------------------------------------------------------

  function drawRoller(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(23, 19, 16, 0.18)';
    ctx.beginPath();
    ctx.ellipse(2, 16, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(angle || 0);
    // Bright handle bar.
    ctx.fillStyle = C.inkLight;
    roundRect(ctx, -30, -20, 60, 12, 6);
    ctx.fill();
    ctx.strokeStyle = C.inkDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Axle.
    ctx.strokeStyle = '#241d17';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-22, 2);
    ctx.lineTo(22, 2);
    ctx.stroke();
    // Two large black wheels.
    [-22, 22].forEach(function (wx) {
      ctx.fillStyle = '#14100c';
      ctx.beginPath();
      ctx.arc(wx, 4, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5a4c38';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#8a7a5e';
      ctx.beginPath();
      ctx.arc(wx, 4, 4, 0, Math.PI * 2);
      ctx.fill();
    });
    // The hub: the collision point.
    ctx.fillStyle = C.vermilionDark;
    ctx.beginPath();
    ctx.arc(0, 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- HUD --------------------------------------------------------------

  function drawHud(ctx, state) {
    ctx.fillStyle = C.hardware;
    ctx.fillRect(0, 0, G.width, G.hudHeight);
    ctx.fillStyle = 'rgba(226, 72, 42, 0.55)';
    ctx.fillRect(0, G.hudHeight - 2, G.width, 2);

    // Lives, top left: label, wheel icons, count.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.textDim;
    ctx.font = font(700, 12);
    try { ctx.letterSpacing = '2px'; } catch (e) {}
    ctx.fillText('LIVES', 24, 24);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    for (var i = 0; i < 3; i++) {
      var lx = 88 + i * 26;
      ctx.beginPath();
      ctx.arc(lx, 36, 8, 0, Math.PI * 2);
      if (i < state.lives) {
        ctx.fillStyle = '#14100c';
        ctx.fill();
        ctx.strokeStyle = C.inkLight;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#5a4c38';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.fillStyle = C.text;
    ctx.font = font(800, 22);
    ctx.fillText(String(state.lives), 172, 44);

    // Score, top centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = C.textDim;
    ctx.font = font(700, 11);
    try { ctx.letterSpacing = '3px'; } catch (e) {}
    ctx.fillText('SCORE', G.width / 2, 18);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    ctx.fillStyle = C.text;
    ctx.font = font(800, 30);
    ctx.fillText(String(state.score).replace(/\B(?=(\d{3})+(?!\d))/g, ','), G.width / 2, 46);

    // Wave, top right.
    ctx.textAlign = 'right';
    ctx.fillStyle = C.text;
    ctx.font = font(800, 22);
    var waveText = 'WAVE ' + String(state.wave).padStart(2, '0') + ' · ' + state.impacts + '/8';
    ctx.fillText(waveText, G.width - 24, 38);
  }

  function drawBottomStrip(ctx) {
    ctx.fillStyle = C.hardware;
    ctx.fillRect(0, G.bottomStripY, G.width, G.height - G.bottomStripY);
    ctx.fillStyle = 'rgba(226, 72, 42, 0.55)';
    ctx.fillRect(0, G.bottomStripY, G.width, 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.bezelText;
    ctx.font = font(700, 16);
    try { ctx.letterSpacing = '10px'; } catch (e) {}
    ctx.fillText('PROOF RUNNER', G.width / 2, G.bottomStripY + 36);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
  }

  // ---- overlays ---------------------------------------------------------

  function drawBanner(ctx, state) {
    if (!state.banner) return;
    var remain = state.banner.until - state.time;
    var alpha = Math.min(1, remain / 400);
    var cx = G.boardX + G.boardWidth / 2;
    var cy = G.boardY + G.boardHeight / 2 - 40;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = C.hardware;
    ctx.font = font(800, 66);
    ctx.fillText(state.banner.text, cx, cy);
    ctx.fillStyle = C.vermilion;
    ctx.font = font(700, 20);
    try { ctx.letterSpacing = '6px'; } catch (e) {}
    ctx.fillText(state.banner.sub, cx, cy + 38);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    ctx.restore();
  }

  function drawInstruction(ctx, state) {
    if (state.mode !== 'play' || state.time >= state.instructionUntil) return;
    var pulse = 0.75 + 0.25 * Math.sin(state.time / 280);
    var text = 'INK HERE · ROLL OUT BEFORE IMPACT';
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.font = font(800, 17);
    var w = ctx.measureText(text).width + 36;
    var x = G.width / 2 - w / 2;
    var y = G.boardY + 14;
    ctx.fillStyle = C.hardware;
    roundRect(ctx, x, y, w, 34, 17);
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, G.width / 2, y + 18);
    ctx.restore();
  }

  function drawPanel(ctx, state) {
    // Compact terminal panel over the board.
    ctx.fillStyle = 'rgba(23, 19, 16, 0.62)';
    ctx.fillRect(G.boardX, G.boardY, G.boardWidth, G.boardHeight);
    var pw = 540, ph = 380;
    var px = G.width / 2 - pw / 2;
    var py = G.boardY + 110;
    ctx.fillStyle = C.hardware;
    roundRect(ctx, px, py, pw, ph, 10);
    ctx.fill();
    ctx.strokeStyle = C.vermilion;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.vermilion;
    ctx.font = font(800, 46);
    ctx.fillText('GAME OVER', G.width / 2, py + 66);
    ctx.fillStyle = C.textDim;
    ctx.font = font(700, 13);
    try { ctx.letterSpacing = '3px'; } catch (e) {}
    ctx.fillText('FINAL SCORE', G.width / 2, py + 112);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    ctx.fillStyle = C.text;
    ctx.font = font(800, 58);
    ctx.fillText(String(state.score).replace(/\B(?=(\d{3})+(?!\d))/g, ','), G.width / 2, py + 176);
    ctx.fillStyle = C.textDim;
    ctx.font = font(700, 17);
    ctx.fillText('WAVE REACHED ' + String(state.wave).padStart(2, '0') + '   ·   BEST ' + String(state.best).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '   ·   LIVES 0', G.width / 2, py + 222);
    var blink = Math.sin(state.time / 280) > -0.2 ? 1 : 0.3;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.fillStyle = C.inkLight;
    ctx.font = font(800, 19);
    ctx.fillText('R / ENTER / CLICK TO REPRINT', G.width / 2, py + 292);
    ctx.restore();
    ctx.fillStyle = C.textDim;
    ctx.font = font(400, 14);
    ctx.fillText('Proof Runner · make.fun arcade', G.width / 2, py + 336);
  }

  function drawTitle(ctx, state) {
    // One decorative footprint behind the title card.
    ctx.save();
    ctx.strokeStyle = C.vermilion;
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 9]);
    var dr = PR.stampRect([{ c: 1, r: 1 }]);
    ctx.strokeRect(dr.x, dr.y, dr.w, dr.h);
    ctx.restore();
    ctx.fillStyle = 'rgba(23, 19, 16, 0.55)';
    ctx.fillRect(G.boardX, G.boardY, G.boardWidth, G.boardHeight);

    var pw = 620, ph = 400;
    var px = G.width / 2 - pw / 2;
    var py = G.boardY + 100;
    ctx.fillStyle = C.paper;
    roundRect(ctx, px, py, pw, ph, 10);
    ctx.fill();
    ctx.strokeStyle = C.hardware;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = C.hardware;
    ctx.font = font(800, 54);
    ctx.fillText('PROOF RUNNER', G.width / 2, py + 78);
    ctx.fillStyle = C.vermilion;
    ctx.font = font(700, 19);
    ctx.fillText('Ink the outlined patch. Escape before the stamp lands.', G.width / 2, py + 116);

    ctx.fillStyle = C.hardware;
    ctx.font = font(700, 17);
    var lines = [
      'MOVE — WASD / ARROW KEYS',
      'INK — SIT INSIDE A FOOTPRINT · EACH PIP +100',
      'ESCAPE — ROLL OUT IN THE LAST 180 ms · LATE +200',
      'CAUGHT UNDER THE STAMP — LOSE A LIFE · 3 LIVES',
    ];
    lines.forEach(function (line, i) {
      ctx.fillText(line, G.width / 2, py + 168 + i * 30);
    });

    if (state.best > 0) {
      ctx.fillStyle = C.inkDark;
      ctx.font = font(800, 17);
      ctx.fillText('BEST ' + String(state.best).replace(/\B(?=(\d{3})+(?!\d))/g, ','), G.width / 2, py + 306);
    }
    var blink = Math.sin(state.time / 280) > -0.2 ? 1 : 0.3;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.fillStyle = C.vermilion;
    ctx.font = font(800, 20);
    ctx.fillText('CLICK OR PRESS ENTER TO START', G.width / 2, py + 348);
    ctx.restore();
  }

  // ---- main draw --------------------------------------------------------

  PR.art = {
    draw: function (ctx, state) {
      if (!texturePattern) makeTexture(ctx);

      // Cabinet shell.
      ctx.fillStyle = C.hardwareSoft;
      ctx.fillRect(0, 0, G.width, G.height);

      // Shaken playfield: board and everything on it. HUD stays fixed.
      ctx.save();
      if (state.time < state.shakeUntil) {
        ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      }

      // Paper board.
      ctx.fillStyle = C.paper;
      ctx.fillRect(G.boardX, G.boardY, G.boardWidth, G.boardHeight);
      ctx.fillStyle = texturePattern;
      ctx.fillRect(G.boardX, G.boardY, G.boardWidth, G.boardHeight);
      ctx.strokeStyle = C.paperGrid;
      ctx.lineWidth = 1;
      for (var c = 1; c < G.cols; c++) {
        ctx.beginPath();
        ctx.moveTo(G.boardX + c * G.cellWidth, G.boardY);
        ctx.lineTo(G.boardX + c * G.cellWidth, G.boardY + G.boardHeight);
        ctx.stroke();
      }
      for (var r = 1; r < G.rows; r++) {
        ctx.beginPath();
        ctx.moveTo(G.boardX, G.boardY + r * G.cellHeight);
        ctx.lineTo(G.boardX + G.boardWidth, G.boardY + r * G.cellHeight);
        ctx.stroke();
      }

      // Stamps: landed first, then raised.
      state.stamps.forEach(function (s) {
        if (s.state === 'landed') drawStamp(ctx, state, s);
      });
      state.stamps.forEach(function (s) {
        if (s.state === 'raised') drawStamp(ctx, state, s);
      });

      // Gold registration marks from late escapes.
      state.goldMarks.forEach(function (m) {
        var remain = (m.until - state.time) / 1600;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, remain));
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(m.x - 24, m.y);
        ctx.lineTo(m.x + 24, m.y);
        ctx.moveTo(m.x, m.y - 24);
        ctx.lineTo(m.x, m.y + 24);
        ctx.stroke();
        ctx.restore();
      });

      // Ink fleck particles.
      state.particles.forEach(function (p) {
        var remain = 1 - (state.time - p.born) / p.life;
        if (remain <= 0) return;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = remain;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });

      // The roller (frozen at the hub during a death hold).
      if (state.mode !== 'over') {
        drawRoller(ctx, state.roller.x, state.roller.y, state.roller.angle);
      }

      // Ink crosses left by deaths, drawn over the roller so the mark at
      // the hub stays visible during the death hold.
      state.crosses.forEach(function (cr) {
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 4;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(cr.x - 14, cr.y - 14);
        ctx.lineTo(cr.x + 14, cr.y + 14);
        ctx.moveTo(cr.x + 14, cr.y - 14);
        ctx.lineTo(cr.x - 14, cr.y + 14);
        ctx.stroke();
        ctx.globalAlpha = 1;
      });

      // Floating score labels.
      state.floaters.forEach(function (f) {
        var remain = 1 - (state.time - f.born) / f.life;
        if (remain <= 0) return;
        ctx.save();
        ctx.globalAlpha = remain;
        ctx.fillStyle = f.color;
        ctx.font = font(800, 19);
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      });

      drawBanner(ctx, state);
      drawInstruction(ctx, state);
      ctx.restore();

      // Fixed chrome: HUD, bezel title, and the title / game-over panels.
      drawHud(ctx, state);
      drawBottomStrip(ctx);
      if (state.mode === 'title') drawTitle(ctx, state);
      if (state.mode === 'over') drawPanel(ctx, state);
    },
  };
})(window.ProofRunner);
