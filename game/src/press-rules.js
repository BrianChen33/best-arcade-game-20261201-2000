// Proof Runner — the rules of the press.
// One job: the roller, the stamps, the ink, the points and the lives.
// Everything here is pure state in, state out; drawing lives in canvas-art.

window.ProofRunner = window.ProofRunner || {};
(function (PR) {
  'use strict';

  var G = PR.GEOM;
  var ROLLER_SPEED = 440; // px/s: ~240 ms from a cell centre to its edge
  var ROLLER_RADIUS = 15;
  var PIP_TIMES = [150, 300, 450, 600]; // ms of ink inside one footprint
  var PIP_POINTS = 100;
  var LATE_WINDOW_MS = 180; // gold escape window before impact
  var LATE_BONUS = 200;
  var IMPACTS_PER_WAVE = 8;
  var START_LIVES = 3;
  var FREEZE_MS = 45; // hit freeze before the shake
  var SHAKE_MS = 90; // playfield shake, 3 px, HUD fixed
  var HOLD_MS = 300; // death hold: landed print + hub + ink cross
  var RESPAWN_BREATHER_MS = 900; // quiet before a fresh stamp can hurt

  // ---- state ------------------------------------------------------------

  PR.newState = function (seed) {
    var state = {
      mode: 'title', // 'title' | 'play' | 'hit' | 'over'
      time: 0,
      score: 0,
      lives: START_LIVES,
      wave: 1,
      impacts: 0, // stamp impacts banked in this wave
      roller: { x: G.boardX + G.cellWidth * 1.5, y: G.boardY + G.cellHeight * 1.5, vx: 0, vy: 0, angle: 0 },
      stamps: [], // live stamps, raised or landed
      queue: [], // specs waiting to spawn this wave
      lastSpawnAt: -1e9,
      spawnBreatherUntil: 0,
      particles: [],
      floaters: [],
      crosses: [], // ink crosses left where the roller was caught
      goldMarks: [], // gold registration marks from late escapes
      banner: null, // { text, sub, until }
      instructionUntil: 0, // wave-1 hint line
      hit: null, // { phase, until, stamp } during a death
      shakeUntil: 0,
      best: 0,
      stats: { pips: 0, golds: 0, prints: 0 },
      rng: PR.makeRng(seed || 7),
      seed: seed || 7,
    };
    try {
      state.best = Number(window.localStorage.getItem('proof-runner-best') || 0) || 0;
    } catch (e) { state.best = 0; }
    return state;
  };

  function saveBest(state) {
    if (state.score <= state.best) return;
    state.best = state.score;
    try { window.localStorage.setItem('proof-runner-best', String(state.best)); } catch (e) {}
  }

  // Rect of a stamp spec in board pixels.
  PR.stampRect = function (specCells) {
    var minC = 99, minR = 99, maxC = -1, maxR = -1;
    specCells.forEach(function (cl) {
      if (cl.c < minC) minC = cl.c;
      if (cl.r < minR) minR = cl.r;
      if (cl.c > maxC) maxC = cl.c;
      if (cl.r > maxR) maxR = cl.r;
    });
    return {
      x: G.boardX + minC * G.cellWidth + 6,
      y: G.boardY + minR * G.cellHeight + 6,
      w: (maxC - minC + 1) * G.cellWidth - 12,
      h: (maxR - minR + 1) * G.cellHeight - 12,
    };
  };

  function pointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  function spawnStamp(state, specCells, warnMs, chevrons) {
    var rect = PR.stampRect(specCells);
    var glyph = PR.GLYPHS[state.stats.prints % PR.GLYPHS.length];
    state.stamps.push({
      cells: specCells,
      x: rect.x, y: rect.y, w: rect.w, h: rect.h,
      state: 'raised',
      warnTotal: warnMs,
      warnLeft: warnMs,
      ticksClosed: 0,
      glyph: glyph,
      chevrons: chevrons || 0,
      inkMs: 0,
      pips: 0,
      latePaid: false,
      hubInside: false,
      flashUntil: 0,
      bornAt: state.time,
    });
    state.lastSpawnAt = state.time;
  }

  // ---- flow -------------------------------------------------------------

  PR.startPlay = function (state) {
    state.mode = 'play';
    state.score = 0;
    state.lives = START_LIVES;
    state.wave = 1;
    state.impacts = 0;
    state.stamps = [];
    state.particles = [];
    state.floaters = [];
    state.crosses = [];
    state.goldMarks = [];
    state.hit = null;
    state.shakeUntil = 0;
    state.stats = { pips: 0, golds: 0, prints: 0 };
    state.queue = PR.wavePlan(1, state.rng);
    state.lastSpawnAt = -1e9;
    state.spawnBreatherUntil = 0;
    // Roller starts inside the first outline, near an edge.
    var first = state.queue[0];
    var rect = PR.stampRect(first.cells);
    state.roller.x = rect.x + rect.w - 26;
    state.roller.y = rect.y + rect.h / 2;
    state.roller.vx = 0;
    state.roller.vy = 0;
    state.banner = { text: 'WAVE 01', sub: PR.waveSubtitle(1), until: state.time + 1400 };
    state.instructionUntil = state.time + 5200;
  };

  PR.startWave = function (state, wave) {
    state.wave = wave;
    state.impacts = 0;
    state.queue = PR.wavePlan(wave, state.rng);
    state.lastSpawnAt = -1e9;
    state.spawnBreatherUntil = state.time + 500;
    state.banner = { text: 'WAVE ' + String(wave).padStart(2, '0'), sub: PR.waveSubtitle(wave), until: state.time + 1400 };
  };

  function addFloater(state, x, y, text, color) {
    state.floaters.push({ x: x, y: y, text: text, color: color, born: state.time, life: 1100 });
  }

  function burstFlecks(state, x, y, color, count) {
    for (var i = 0; i < count; i++) {
      var a = state.rng() * Math.PI * 2;
      var sp = 60 + state.rng() * 180;
      state.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        rot: state.rng() * Math.PI, vr: (state.rng() - 0.5) * 12,
        w: 5 + state.rng() * 9, h: 3 + state.rng() * 5,
        color: color, born: state.time, life: 500 + state.rng() * 500,
      });
    }
  }

  // ---- the hit ----------------------------------------------------------

  function beginHit(state, stamp) {
    state.lives -= 1;
    state.mode = 'hit';
    state.hit = {
      phase: 'freeze',
      until: state.time + FREEZE_MS,
      stamp: stamp,
      hubX: state.roller.x,
      hubY: state.roller.y,
    };
    state.crosses.push({ x: state.roller.x, y: state.roller.y });
    if (state.crosses.length > 6) state.crosses.shift();
    PR.audio.clack();
    saveBest(state);
  }

  function respawnRoller(state) {
    // A visibly safe cell: one no raised stamp covers, farthest from any.
    var bestCell = null;
    var bestScore = -1;
    for (var c = 0; c < G.cols; c++) {
      for (var r = 0; r < G.rows; r++) {
        var cx = G.boardX + c * G.cellWidth + G.cellWidth / 2;
        var cy = G.boardY + r * G.cellHeight + G.cellHeight / 2;
        var safe = true;
        var clearance = 1e9;
        for (var i = 0; i < state.stamps.length; i++) {
          var s = state.stamps[i];
          if (s.state !== 'raised') continue;
          if (pointInRect(cx, cy, s)) { safe = false; break; }
          var dx = Math.max(s.x - cx, 0, cx - (s.x + s.w));
          var dy = Math.max(s.y - cy, 0, cy - (s.y + s.h));
          clearance = Math.min(clearance, Math.hypot(dx, dy));
        }
        if (safe && clearance > bestScore) { bestScore = clearance; bestCell = { x: cx, y: cy }; }
      }
    }
    if (!bestCell) bestCell = { x: G.boardX + G.cellWidth / 2, y: G.boardY + G.cellHeight / 2 };
    state.roller.x = bestCell.x;
    state.roller.y = bestCell.y;
    state.roller.vx = 0;
    state.roller.vy = 0;
    // The press resets: raised stamps clear without counting, and a fresh
    // stamp cannot hurt until the breather has passed.
    state.stamps = state.stamps.filter(function (s) { return s.state === 'landed'; });
    state.spawnBreatherUntil = state.time + RESPAWN_BREATHER_MS;
    state.lastSpawnAt = state.time;
  }

  // ---- per-frame update -------------------------------------------------

  PR.update = function (state, input, dtMs) {
    var dt = Math.min(dtMs, 50) / 1000;
    state.time += dtMs;

    // Particles and floaters animate in every mode.
    updateParticles(state, dtMs);
    updateFloaters(state, dtMs);
    if (state.banner && state.time > state.banner.until) state.banner = null;
    state.goldMarks = state.goldMarks.filter(function (m) { return state.time < m.until; });

    if (state.mode === 'hit') { updateHit(state); return; }
    if (state.mode !== 'play') return;

    moveRoller(state, input, dt);
    spawnTick(state);
    updateStamps(state, dtMs);
    if (state.mode === 'hit') return; // a stamp just caught the roller

    // Wave complete: 8 impacts banked and no footprint still raised.
    var anyRaised = state.stamps.some(function (s) { return s.state === 'raised'; });
    if (state.impacts >= IMPACTS_PER_WAVE && state.queue.length === 0 && !anyRaised) {
      PR.startWave(state, state.wave + 1);
    }
  };

  function updateParticles(state, dtMs) {
    var dt = dtMs / 1000;
    state.particles = state.particles.filter(function (p) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.rot += p.vr * dt;
      return state.time < p.born + p.life;
    });
  }

  function updateFloaters(state, dtMs) {
    state.floaters = state.floaters.filter(function (f) {
      f.y -= 34 * (dtMs / 1000);
      return state.time < f.born + f.life;
    });
  }

  function moveRoller(state, input, dt) {
    var dir = input.direction();
    var r = state.roller;
    r.vx = dir.x * ROLLER_SPEED;
    r.vy = dir.y * ROLLER_SPEED;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    var minX = G.boardX + ROLLER_RADIUS;
    var maxX = G.boardX + G.boardWidth - ROLLER_RADIUS;
    var minY = G.boardY + ROLLER_RADIUS;
    var maxY = G.boardY + G.boardHeight - ROLLER_RADIUS;
    if (r.x < minX) r.x = minX;
    if (r.x > maxX) r.x = maxX;
    if (r.y < minY) r.y = minY;
    if (r.y > maxY) r.y = maxY;
    if (dir.x !== 0 || dir.y !== 0) r.angle = Math.atan2(dir.y, dir.x) * 0.12;
    else r.angle *= 0.85;
  }

  function spawnTick(state) {
    if (state.queue.length === 0) return;
    if (state.stamps.filter(function (s) { return s.state === 'raised'; }).length >= 2) return;
    if (state.time < state.spawnBreatherUntil) return;
    var next = state.queue[0];
    if (state.time - state.lastSpawnAt < next.delayMs) return;
    state.queue.shift();
    spawnStamp(state, next.cells, next.warnMs, next.chevrons);
  }

  function updateStamps(state, dtMs) {
    var r = state.roller;
    for (var i = 0; i < state.stamps.length; i++) {
      var s = state.stamps[i];
      if (s.state !== 'raised') continue;
      s.warnLeft -= dtMs;

      // One dry tick per closing timing marker (quarters of the warning).
      var quarters = Math.floor((1 - s.warnLeft / s.warnTotal) * 4);
      if (quarters > s.ticksClosed && s.warnLeft > 0) {
        s.ticksClosed = quarters;
        PR.audio.tick();
      }

      var inside = pointInRect(r.x, r.y, s);

      // Ink: time inside the footprint earns pips, 100 points each.
      if (inside) {
        s.inkMs += dtMs;
        while (s.pips < 4 && s.inkMs >= PIP_TIMES[s.pips]) {
          s.pips += 1;
          state.score += PIP_POINTS;
          state.stats.pips += 1;
          addFloater(state, r.x, r.y - 30, '+' + PIP_POINTS, PR.COLORS.inkDark);
          burstFlecks(state, r.x, r.y, PR.COLORS.inkLight, 3);
          PR.audio.pip();
        }
      }

      // Late escape: crossing out in the final 180 ms with >= 2 pips.
      if (s.hubInside && !inside && s.warnLeft <= LATE_WINDOW_MS && s.warnLeft > 0 && s.pips >= 2 && !s.latePaid) {
        s.latePaid = true;
        state.score += LATE_BONUS;
        state.stats.golds += 1;
        state.goldMarks.push({ x: r.x, y: r.y, until: state.time + 1600 });
        addFloater(state, r.x, r.y - 34, 'LATE +' + LATE_BONUS, PR.COLORS.gold);
        PR.audio.chime();
      }
      s.hubInside = inside;

      // Impact.
      if (s.warnLeft <= 0) {
        s.state = 'landed';
        s.flashUntil = state.time + 60;
        state.stats.prints += 1;
        PR.audio.thump();
        burstFlecks(state, s.x + s.w / 2, s.y + s.h / 2, PR.COLORS.ink, 5);
        state.impacts += 1;
        if (pointInRect(r.x, r.y, s)) {
          beginHit(state, s);
          return;
        }
      }
    }
    // Landed prints stay on the board; raised ones that landed are kept for
    // the art. Prune landed prints once the board gets crowded.
    var landed = state.stamps.filter(function (s) { return s.state === 'landed'; });
    if (landed.length > 6) {
      var drop = landed[0];
      state.stamps.splice(state.stamps.indexOf(drop), 1);
    }
  }

  function updateHit(state) {
    var hit = state.hit;
    if (!hit) { state.mode = 'play'; return; }
    if (hit.phase === 'freeze' && state.time >= hit.until) {
      hit.phase = 'shake';
      hit.until = state.time + SHAKE_MS;
      state.shakeUntil = state.time + SHAKE_MS;
    } else if (hit.phase === 'shake' && state.time >= hit.until) {
      hit.phase = 'hold';
      hit.until = state.time + HOLD_MS;
    } else if (hit.phase === 'hold' && state.time >= hit.until) {
      state.hit = null;
      if (state.lives <= 0) {
        state.mode = 'over';
        saveBest(state);
      } else {
        state.mode = 'play';
        respawnRoller(state);
      }
    }
  }

  // ---- screenshots ------------------------------------------------------

  // Stage a fixed scene for a screenshot. All values are literal so the
  // render is identical on every run.
  PR.stageShot = function (state, kind) {
    state.particles = [];
    state.floaters = [];
    state.crosses = [];
    state.goldMarks = [];
    state.banner = null;
    state.hit = null;
    state.shakeUntil = 0;

    if (kind === 'cover') {
      // Wave 3, just after a gold escape: a finished glyph carries
      // "LATE +200", the roller sits just beyond its edge, the next
      // dashed footprint is already counting down.
      state.mode = 'play';
      state.score = 1450;
      state.lives = 3;
      state.wave = 3;
      state.impacts = 5;
      state.queue = [];
      var landed = { cells: [{ c: 1, r: 1 }], x: 0, y: 0, w: 0, h: 0, state: 'landed', warnTotal: 1600, warnLeft: 0, ticksClosed: 4, glyph: 'star', chevrons: 0, inkMs: 620, pips: 4, latePaid: true, hubInside: false, flashUntil: 0, bornAt: 0 };
      var lr = PR.stampRect(landed.cells);
      landed.x = lr.x; landed.y = lr.y; landed.w = lr.w; landed.h = lr.h;
      state.stamps = [landed];
      state.roller.x = lr.x + lr.w + 34;
      state.roller.y = lr.y + lr.h / 2;
      state.goldMarks.push({ x: lr.x + lr.w - 8, y: lr.y + lr.h / 2, until: state.time + 1600 });
      state.floaters.push({ x: lr.x + lr.w - 8, y: lr.y + lr.h / 2 - 34, text: 'LATE +200', color: PR.COLORS.gold, born: state.time, life: 1600 });
      burstFlecks(state, lr.x + lr.w / 2, lr.y + lr.h / 2, PR.COLORS.ink, 5);
      var next = { cells: [{ c: 2, r: 0 }, { c: 3, r: 0 }], x: 0, y: 0, w: 0, h: 0, state: 'raised', warnTotal: 1600, warnLeft: 520, ticksClosed: 2, glyph: 'sun', chevrons: 2, inkMs: 0, pips: 0, latePaid: false, hubInside: false, flashUntil: 0, bornAt: 0 };
      var nr = PR.stampRect(next.cells);
      next.x = nr.x; next.y = nr.y; next.w = nr.w; next.h = nr.h;
      state.stamps.push(next);
    } else if (kind === 'first') {
      // Wave 1, roller inside the first footprint, two pips filled.
      state.mode = 'play';
      state.score = 200;
      state.lives = 3;
      state.wave = 1;
      state.impacts = 0;
      state.queue = [];
      var first = { cells: [{ c: 1, r: 1 }], x: 0, y: 0, w: 0, h: 0, state: 'raised', warnTotal: 1600, warnLeft: 700, ticksClosed: 2, glyph: 'star', chevrons: 0, inkMs: 320, pips: 2, latePaid: false, hubInside: true, flashUntil: 0, bornAt: 0 };
      var fr = PR.stampRect(first.cells);
      first.x = fr.x; first.y = fr.y; first.w = fr.w; first.h = fr.h;
      state.stamps = [first];
      state.roller.x = fr.x + fr.w - 26;
      state.roller.y = fr.y + fr.h / 2;
      state.instructionUntil = state.time + 60000;
    } else if (kind === 'caught') {
      // Death hold in a later wave: hub inside the landed outline, an ink
      // cross at the hub, one life already lost.
      state.mode = 'hit';
      state.score = 1980;
      state.lives = 2;
      state.wave = 4;
      state.impacts = 3;
      state.queue = [];
      var dead = { cells: [{ c: 2, r: 0 }, { c: 2, r: 1 }], x: 0, y: 0, w: 0, h: 0, state: 'landed', warnTotal: 1600, warnLeft: 0, ticksClosed: 4, glyph: 'spiral', chevrons: 0, inkMs: 0, pips: 0, latePaid: false, hubInside: false, flashUntil: 0, bornAt: 0 };
      var dr = PR.stampRect(dead.cells);
      dead.x = dr.x; dead.y = dr.y; dead.w = dr.w; dead.h = dr.h;
      state.stamps = [dead];
      state.roller.x = dr.x + dr.w / 2;
      state.roller.y = dr.y + dr.h / 2;
      state.crosses.push({ x: state.roller.x, y: state.roller.y });
      state.hit = { phase: 'hold', until: state.time + 60000, stamp: dead, hubX: state.roller.x, hubY: state.roller.y };
    } else if (kind === 'over') {
      // Genuine terminal state: final score, wave reached, lives 0.
      state.mode = 'over';
      state.score = 2350;
      state.best = 2350;
      state.lives = 0;
      state.wave = 4;
      state.impacts = 6;
      state.queue = [];
      var g1 = { cells: [{ c: 0, r: 0 }], x: 0, y: 0, w: 0, h: 0, state: 'landed', warnTotal: 1600, warnLeft: 0, ticksClosed: 4, glyph: 'sun', chevrons: 0, inkMs: 0, pips: 0, latePaid: false, hubInside: false, flashUntil: 0, bornAt: 0 };
      var g1r = PR.stampRect(g1.cells);
      g1.x = g1r.x; g1.y = g1r.y; g1.w = g1r.w; g1.h = g1r.h;
      var g2 = { cells: [{ c: 2, r: 2 }, { c: 3, r: 2 }], x: 0, y: 0, w: 0, h: 0, state: 'landed', warnTotal: 1600, warnLeft: 0, ticksClosed: 4, glyph: 'diamond', chevrons: 0, inkMs: 0, pips: 0, latePaid: false, hubInside: false, flashUntil: 0, bornAt: 0 };
      var g2r = PR.stampRect(g2.cells);
      g2.x = g2r.x; g2.y = g2r.y; g2.w = g2r.w; g2.h = g2r.h;
      state.stamps = [g1, g2];
      state.roller.x = G.boardX + G.cellWidth * 3.5;
      state.roller.y = G.boardY + G.cellHeight * 0.5;
    }
  };
})(window.ProofRunner);
