// Proof Runner — board geometry, seeded random, and wave press patterns.
// One job: where things sit on the cabinet, and what each wave asks the
// player to do. No game logic here, only shapes and schedules.

window.ProofRunner = window.ProofRunner || {};
(function (PR) {
  'use strict';

  // Cabinet geometry. Canvas is 960 x 720, captured at native resolution.
  PR.GEOM = {
    width: 960,
    height: 720,
    hudHeight: 56,
    boardX: 48,
    boardY: 64,
    boardWidth: 864,
    boardHeight: 600,
    cols: 4,
    rows: 3,
    cellWidth: 216, // 864 / 4
    cellHeight: 200, // 600 / 3
    bottomStripY: 664,
  };

  // Palette: warm paper, nearly black press hardware, vermilion warning
  // edges, turquoise ink, metallic yellow reserved for gold seals.
  PR.COLORS = {
    paper: '#f3e9d2',
    paperGrid: '#e2d3b2',
    hardware: '#171310',
    hardwareSoft: '#241d17',
    bezelText: '#c9b48a',
    text: '#f5ead0',
    textDim: '#b8a888',
    vermilion: '#e2482a',
    vermilionDark: '#a92f18',
    ink: '#159a8c',
    inkDark: '#0e6e64',
    inkLight: '#37c8b8',
    gold: '#e8b92a',
    goldLight: '#ffd94d',
    danger: '#ff5d7a',
  };

  // Small deterministic RNG (mulberry32) so screenshot stages are stable.
  PR.makeRng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // A stamp shape: a list of board cells it covers, plus its warning time
  // and how long after the previous stamp spawns it appears.
  // kind: 'single' | 'wide' (two cells, horizontal) | 'tall' (two, vertical)
  function spec(cells, warnMs, delayMs, chevrons) {
    return { cells: cells, warnMs: warnMs, delayMs: delayMs, chevrons: chevrons || 0 };
  }
  function cell(c, r) { return { c: c, r: r }; }

  function shuffled(rng, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function randomCell(rng, avoid) {
    var c, r, key, tries = 0;
    do {
      c = Math.floor(rng() * 4);
      r = Math.floor(rng() * 3);
      key = c + ',' + r;
      tries++;
    } while (avoid && avoid[key] && tries < 40);
    return cell(c, r);
  }

  // A horizontal double that fits: pick a left column 0..2 and a row.
  function randomWide(rng, avoid) {
    var c, r, tries = 0;
    do {
      c = Math.floor(rng() * 3);
      r = Math.floor(rng() * 3);
      tries++;
    } while (avoid && (avoid[c + ',' + r] || avoid[(c + 1) + ',' + r]) && tries < 40);
    return [cell(c, r), cell(c + 1, r)];
  }

  // A vertical double that fits: pick a column and a top row 0..1.
  function randomTall(rng, avoid) {
    var c, r, tries = 0;
    do {
      c = Math.floor(rng() * 4);
      r = Math.floor(rng() * 2);
      tries++;
    } while (avoid && (avoid[c + ',' + r] || avoid[c + ',' + (r + 1)]) && tries < 40);
    return [cell(c, r), cell(c, r + 1)];
  }

  // Cells used by the previous spec, so neighbours never overlap.
  function usedBy(cells) {
    var used = {};
    cells.forEach(function (cl) { used[cl.c + ',' + cl.r] = true; });
    return used;
  }

  // Warning time per wave: 1.6 s early, tightening toward 1.1 s.
  PR.warnMsForWave = function (wave) {
    if (wave <= 4) return 1600;
    return Math.max(1100, 1600 - (wave - 4) * 100);
  };

  // The press plan for one wave: 8 stamp impacts. Returns stamp specs in
  // spawn order; each carries the delay after the previous stamp spawned.
  PR.wavePlan = function (wave, rng) {
    var warn = PR.warnMsForWave(wave);
    var plan = [];
    var prevCells = [];
    var i, cells, avoid;

    function pushSingle(delay, chevrons) {
      avoid = usedBy(prevCells);
      cells = [randomCell(rng, avoid)];
      plan.push(spec(cells, warn, delay, chevrons));
      prevCells = cells;
    }
    function pushWide(delay, chevrons) {
      avoid = usedBy(prevCells);
      cells = randomWide(rng, avoid);
      plan.push(spec(cells, warn, delay, chevrons));
      prevCells = cells;
    }
    function pushTall(delay, chevrons) {
      avoid = usedBy(prevCells);
      cells = randomTall(rng, avoid);
      plan.push(spec(cells, warn, delay, chevrons));
      prevCells = cells;
    }

    if (wave === 1) {
      // Single impressions, one cell at a time. First stamp is fixed near
      // the middle so the roller can start inside it, near an edge.
      plan.push(spec([cell(1, 1)], warn, 600, 0));
      prevCells = [cell(1, 1)];
      for (i = 1; i < 8; i++) pushSingle(1900, 0);
    } else if (wave === 2) {
      // Wide type: alternate single-cell and two-cell horizontal stamps.
      for (i = 0; i < 8; i++) {
        if (i % 2 === 0) pushSingle(i === 0 ? 600 : 1900, 0);
        else pushWide(1900, 0);
      }
    } else if (wave === 3) {
      // Alternating press: two footprints visible, impacts offset ~700 ms,
      // marked with one and two timing chevrons.
      for (i = 0; i < 4; i++) {
        pushSingle(i === 0 ? 600 : 1900, 1);
        pushSingle(700, 2);
      }
    } else if (wave === 4) {
      // Cross-grain: mix horizontal and vertical doubles with singles.
      var kinds = shuffled(rng, ['wide', 'tall', 'wide', 'tall', 'single', 'wide', 'tall', 'single']);
      for (i = 0; i < 8; i++) {
        if (kinds[i] === 'wide') pushWide(i === 0 ? 600 : 1900, 0);
        else if (kinds[i] === 'tall') pushTall(i === 0 ? 600 : 1900, 0);
        else pushSingle(i === 0 ? 600 : 1900, 0);
      }
    } else {
      // Production run: recombine the shapes into short authored sequences,
      // warning tightening with the wave, at most two live outlines.
      var seq = shuffled(rng, ['single', 'wide', 'tall', 'single', 'wide', 'tall', 'single', 'wide']);
      for (i = 0; i < 8; i++) {
        // Every third stamp pairs with the next at a 700 ms offset.
        var pair = i % 3 === 1;
        if (seq[i] === 'wide') pushWide(i === 0 ? 600 : (pair ? 700 : 1900), pair ? 2 : 1);
        else if (seq[i] === 'tall') pushTall(i === 0 ? 600 : (pair ? 700 : 1900), pair ? 2 : 1);
        else pushSingle(i === 0 ? 600 : (pair ? 700 : 1900), pair ? 2 : 1);
      }
    }
    return plan;
  };

  // Hand-designed impression glyphs, drawn large in turquoise ink.
  PR.GLYPHS = ['star', 'sun', 'spiral', 'diamond', 'wave', 'plus'];

  // Wave subtitles shown on the wave banner.
  PR.waveSubtitle = function (wave) {
    if (wave === 1) return 'SINGLE IMPRESSIONS';
    if (wave === 2) return 'WIDE TYPE';
    if (wave === 3) return 'ALTERNATING PRESS';
    if (wave === 4) return 'CROSS-GRAIN';
    return 'PRODUCTION RUN';
  };
})(window.ProofRunner);
