// Proof Runner — synthesised press-room sound.
// One job: every sound the game makes, built live with WebAudio. No audio
// files. The context starts on the first keypress or click, and every
// timing cue is also visible, so silence never hides information.

window.ProofRunner = window.ProofRunner || {};
(function (PR) {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch (e) {
      return false;
    }
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    if (!ctx || muted) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gainValue, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, gainValue, filterFreq) {
    if (!ctx || muted) return;
    var t = ctx.currentTime;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gainValue, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
  }

  PR.audio = {
    ensure: ensure,
    // Dry tick per closing timing marker.
    tick: function () {
      ensure();
      tone(1350, 0.035, 'square', 0.10);
    },
    // Short low thump on impact.
    thump: function () {
      ensure();
      tone(105, 0.14, 'sine', 0.5, 42);
      noiseBurst(0.08, 0.18, 500);
    },
    // Two-note ascending chime for a gold print.
    chime: function () {
      ensure();
      if (!ctx || muted) return;
      tone(659.25, 0.10, 'triangle', 0.22);
      window.setTimeout(function () { tone(880.0, 0.16, 'triangle', 0.22); }, 90);
    },
    // One muted clack on death: cut the tick sequence short.
    clack: function () {
      ensure();
      noiseBurst(0.06, 0.22, 900);
      tone(170, 0.07, 'sine', 0.25, 90);
    },
    // Quiet blip when an ink pip is earned.
    pip: function () {
      ensure();
      tone(990, 0.04, 'sine', 0.08);
    },
    setMuted: function (value) { muted = !!value; },
    isMuted: function () { return muted; },
  };
})(window.ProofRunner);
