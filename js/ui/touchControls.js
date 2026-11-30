/*
 * Monta os controles touch na tela (joystick dinâmico, zona de câmera e
 * botões de ação) e troca os rótulos conforme o contexto da luta.
 * O tratamento dos toques fica em input/touch.js.
 */
(function (MMA) {
  'use strict';

  var el = MMA.utils.el;
  var STR = MMA.STR;

  var LAYOUT = [
    { action: 'LOW_KICK', area: 'lk', cls: 'kick' },
    { action: 'HIGH_KICK', area: 'hk', cls: 'kick' },
    { action: 'GRAPPLE', area: 'gr', cls: 'grapple' },
    { action: 'HOOK', area: 'hook', cls: 'punch' },
    { action: 'DODGE', area: 'dg', cls: 'util' },
    { action: 'JAB', area: 'jab', cls: 'punch' },
    { action: 'CROSS', area: 'cross', cls: 'punch' },
    { action: 'BLOCK', area: 'bl', cls: 'util big' },
    { action: 'UPPERCUT', area: 'up', cls: 'punch' },
  ];

  var HOT = {
    subAtk: { JAB: 1, CROSS: 1 },
    subDef: { BLOCK: 1, DODGE: 1 },
    groundBottom: { DODGE: 1 },
    down: { DODGE: 1 },
    pounce: { GRAPPLE: 1 },
  };

  var TC = (MMA.TouchControls = {
    root: null,
    buttons: {},
    context: null,
  });

  TC.init = function (container) {
    TC.root = container;
    var leftZone = el('div', { class: 'tz-left' });
    var lookZone = el('div', { class: 'tz-look' });
    var joyKnob = el('div', { class: 'joy-knob' });
    var joyBase = el('div', { class: 'joy-base' }, [joyKnob]);
    var grid = el('div', { class: 'tbtns' });
    var list = [];
    LAYOUT.forEach(function (b) {
      var btn = el('button', {
        class: 'tbtn ' + b.cls, type: 'button', 'aria-label': STR.touchLabels.stand[b.action],
        style: 'grid-area:' + b.area, dataset: { action: b.action },
      }, [el('span', { class: 'tlabel' })]);
      TC.buttons[b.action] = btn;
      grid.appendChild(btn);
      list.push(btn);
    });
    container.appendChild(lookZone);
    container.appendChild(leftZone);
    container.appendChild(joyBase);
    container.appendChild(grid);
    MMA.TouchInput.attach({ leftZone: leftZone, lookZone: lookZone, joyBase: joyBase, joyKnob: joyKnob, buttons: list });
    TC.setContext('stand');
  };

  TC.show = function (on) {
    if (TC.root) TC.root.hidden = !on;
  };

  TC.setContext = function (ctx) {
    if (ctx === TC.context) return;
    TC.context = ctx;
    var labels = STR.touchLabels[ctx] || {};
    var base = ctx === 'stand' || ctx === 'pounce' ? STR.touchLabels.stand : {};
    var hot = HOT[ctx] || {};
    Object.keys(TC.buttons).forEach(function (a) {
      var btn = TC.buttons[a];
      var label = labels[a] || base[a];
      var text = label || STR.touchLabels.stand[a];
      btn.firstChild.textContent = text;
      btn.classList.toggle('long', text.length > 7);
      btn.classList.toggle('disabled', !label);
      btn.classList.toggle('hot', !!hot[a]);
    });
  };
})(window.MMA);
