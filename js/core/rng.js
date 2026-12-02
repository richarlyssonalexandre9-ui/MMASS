/*
 * PRNG com seed (mulberry32). Toda aleatoriedade de gameplay passa por MMA.rng
 * para que ?seed=N reproduza bugs. Math.random só em efeitos cosméticos.
 */
(function (MMA) {
  'use strict';

  var state = 0;

  function seed(s) {
    state = (s >>> 0) || 1;
    MMA.rng.currentSeed = state;
  }

  function next() {
    state = (state + 0x6d2b79f5) | 0;
    var t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  MMA.rng = {
    currentSeed: 0,
    seed: seed,
    next: next,
    range: function (a, b) {
      return a + (b - a) * next();
    },
    int: function (a, b) {
      return Math.floor(a + (b - a + 1) * next());
    },
    chance: function (p) {
      return next() < p;
    },
    pick: function (arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    /* Escolha ponderada: [{w: 2, v: 'A'}, ...] → v */
    weighted: function (items) {
      var total = 0, i;
      for (i = 0; i < items.length; i++) total += Math.max(0, items[i].w);
      if (total <= 0) return null;
      var r = next() * total;
      for (i = 0; i < items.length; i++) {
        r -= Math.max(0, items[i].w);
        if (r <= 0) return items[i].v;
      }
      return items[items.length - 1].v;
    },
  };

  seed(MMA.params.seed !== null ? MMA.params.seed : (Date.now() ^ 0x5f3759df) >>> 0);
})(window.MMA);
