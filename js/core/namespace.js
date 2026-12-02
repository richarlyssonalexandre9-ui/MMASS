/*
 * Namespace global do jogo. Deve ser o PRIMEIRO script nosso a carregar
 * (logo depois de vendor/three.min.js). Também lê os parâmetros de URL,
 * que funcionam normalmente em file://.
 */
(function () {
  'use strict';

  var MMA = (window.MMA = window.MMA || {});

  var query;
  try {
    query = new URLSearchParams(window.location.search);
  } catch (e) {
    query = new URLSearchParams('');
  }

  function num(name) {
    var v = query.get(name);
    if (v === null || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  MMA.params = {
    debug: query.get('debug') === '1',
    seed: num('seed'),
    autostart: query.get('autostart') === '1',
    aiOff: query.get('ai') === 'off',
    roundSec: num('round'),
    forceTouch: query.get('touch') === '1',
  };
})();
