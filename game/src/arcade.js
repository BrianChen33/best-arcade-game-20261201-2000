// Proof Runner — the frame loop and the transitions between screens.
// One job: run the loop, move between title / play / hit recovery / game
// over, and stage fixed scenes for screenshots (?shot=cover|first|caught
// |over). All rules live in press-rules; all drawing in canvas-art.

window.ProofRunner = window.ProofRunner || {};
(function (PR) {
  'use strict';

  var canvas, ctx, state, controls, lastTime;

  function query(name) {
    var params = new URLSearchParams(window.location.search);
    return params.get(name);
  }

  function boot() {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    var seed = Number(query('seed') || 7);
    state = PR.newState(seed);
    controls = PR.createControls(canvas, {
      onGesture: function () { PR.audio.ensure(); },
    });

    // A staged screenshot scene: build it, render once, signal readiness.
    var shot = query('shot');
    if (shot) {
      PR.stageShot(state, shot);
      PR.art.draw(ctx, state);
      window.__shotReady = true;
      window.__proof = snapshot();
      return;
    }

    lastTime = performance.now();
    requestAnimationFrame(frame);
  }

  function snapshot() {
    return {
      mode: state.mode,
      score: state.score,
      lives: state.lives,
      wave: state.wave,
      impacts: state.impacts,
      best: state.best,
      golds: state.stats.golds,
      goldMarks: state.goldMarks.length,
      roller: { x: Math.round(state.roller.x), y: Math.round(state.roller.y) },
      stamps: state.stamps.map(function (s) {
        return { state: s.state, x: Math.round(s.x), y: Math.round(s.y), w: Math.round(s.w), h: Math.round(s.h), warnLeft: Math.round(s.warnLeft), pips: s.pips };
      }),
      queue: state.queue.length,
    };
  }

  function frame(now) {
    var dtMs = now - lastTime;
    lastTime = now;

    // Fresh presses: start, restart, mute.
    if (controls.wasPressed('m')) {
      PR.audio.setMuted(!PR.audio.isMuted());
    }
    if (state.mode === 'title') {
      if (controls.wasPressed('enter') || controls.wasPressed(' ') || controls.wasPressed('pointer')) {
        PR.audio.ensure();
        PR.startPlay(state);
      }
    } else if (state.mode === 'over') {
      if (controls.wasPressed('r') || controls.wasPressed('enter') || controls.wasPressed(' ') || controls.wasPressed('pointer')) {
        controls.clearHeld();
        PR.audio.ensure();
        PR.startPlay(state);
      }
    }
    // During play, R restarts the run from wave 1 as well.
    if (state.mode === 'play' && controls.wasPressed('r')) {
      controls.clearHeld();
      PR.startPlay(state);
    }

    PR.update(state, controls, dtMs);
    PR.art.draw(ctx, state);
    controls.endFrame();
    window.__proof = snapshot();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.ProofRunner);
