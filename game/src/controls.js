// Proof Runner — keyboard and mouse controls.
// One job: held directions for the roller, fresh start/restart presses,
// and clearing everything when the window loses focus.

window.ProofRunner = window.ProofRunner || {};
(function (PR) {
  'use strict';

  var DIRECTIONS = {
    arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
    arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
    arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
    arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
  };

  PR.createControls = function (canvas, hooks) {
    var held = {};
    var pressed = {};

    function keyOf(event) {
      return (event.key || '').toLowerCase();
    }

    window.addEventListener('keydown', function (event) {
      var key = keyOf(event);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(key) !== -1) {
        event.preventDefault();
      }
      if (!event.repeat) pressed[key] = true;
      held[key] = true;
      if (hooks.onGesture) hooks.onGesture();
    });
    window.addEventListener('keyup', function (event) {
      held[keyOf(event)] = false;
    });
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) clearHeld();
    });

    canvas.addEventListener('pointerdown', function () {
      pressed.pointer = true;
      if (hooks.onGesture) hooks.onGesture();
    });

    function clearHeld() {
      held = {};
    }

    // Normalised 8-direction movement from WASD / arrows. Full speed
    // immediately, stops on release.
    function direction() {
      var x = 0, y = 0, key;
      for (key in DIRECTIONS) {
        if (held[key]) { x += DIRECTIONS[key].x; y += DIRECTIONS[key].y; }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      var len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    }

    // Fresh press since the last frame (start, restart, pause, mute).
    function wasPressed(key) {
      return !!pressed[key];
    }

    function endFrame() {
      pressed = {};
    }

    return {
      direction: direction,
      wasPressed: wasPressed,
      endFrame: endFrame,
      clearHeld: clearHeld,
    };
  };
})(window.ProofRunner);
