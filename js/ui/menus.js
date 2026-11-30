/*
 * Menus em DOM: título, escolha de lutador/dificuldade, opções, controles,
 * pausa e resultado. As ações chamam o App (main.js).
 */
(function (MMA) {
  'use strict';

  var U = MMA.utils;
  var STR = MMA.STR;
  var C = MMA.CONFIG;
  var el = U.el;

  var Menus = (MMA.Menus = {
    root: null,
    app: null,
    current: null,
    stack: [],
    selection: null,
  });

  Menus.init = function (container, app) {
    Menus.root = container;
    Menus.app = app;
    Menus.selection = MMA.storage.get('mmass.select', null) || { p1: 0, p2: -1, difficulty: 'medium', roundSec: C.MATCH.ROUND_SEC };
  };

  Menus.isOpen = function () {
    return !!Menus.current;
  };

  Menus.show = function (name, data, push) {
    if (push && Menus.current) Menus.stack.push(Menus.current);
    else if (!push) Menus.stack.length = 0;
    Menus.current = { name: name, data: data };
    render();
  };

  Menus.back = function () {
    var prev = Menus.stack.pop();
    if (prev) {
      Menus.current = prev;
      render();
    } else {
      Menus.show('title');
    }
  };

  Menus.hide = function () {
    Menus.current = null;
    Menus.stack.length = 0;
    Menus.root.innerHTML = '';
    Menus.root.hidden = true;
  };

  function render() {
    var cur = Menus.current;
    var build = SCREENS[cur.name];
    Menus.root.innerHTML = '';
    Menus.root.hidden = false;
    var screen = build(cur.data);
    screen.classList.add('screen', 'screen-' + cur.name);
    Menus.root.appendChild(screen);
    var first = screen.querySelector('[data-autofocus]') || screen.querySelector('button');
    if (first && MMA.Input.lastDevice !== 'touch') {
      try { first.focus({ preventScroll: true }); } catch (e) { /* ok */ }
    }
  }

  function button(label, onClick, cls, extra) {
    var attrs = { class: 'btn ' + (cls || ''), type: 'button', text: label, onclick: function () {
      if (MMA.Audio) MMA.Audio.unlock();
      onClick();
    } };
    if (extra) Object.keys(extra).forEach(function (k) { attrs[k] = extra[k]; });
    return el('button', attrs);
  }

  function panel(title, children, cls) {
    return el('div', { class: 'panel ' + (cls || '') }, [title ? el('h2', { text: title }) : null].concat(children));
  }

  /* ---------- Telas ---------- */

  var SCREENS = {
    title: function () {
      var buttons = [
        button(STR.menu.play, function () { Menus.show('select', null, true); }, 'primary', { 'data-autofocus': true }),
        button(STR.menu.controls, function () { Menus.show('controls', null, true); }),
        button(STR.menu.options, function () { Menus.show('options', null, true); }),
      ];
      if (document.fullscreenEnabled) buttons.push(button(STR.menu.fullscreen, Menus.app.toggleFullscreen, 'ghost'));
      return el('div', {}, [
        el('div', { class: 'logo' }, [
          el('h1', { text: STR.title }),
          el('p', { text: STR.subtitle }),
        ]),
        el('div', { class: 'menu-buttons' }, buttons),
      ]);
    },

    select: function () {
      var sel = Menus.selection;
      var roster = C.ROSTER;

      function cards(key, allowRandom) {
        var list = el('div', { class: 'cards' });
        roster.forEach(function (f, i) {
          list.appendChild(fighterCard(f, sel[key] === i, function () {
            sel[key] = i;
            render();
          }));
        });
        if (allowRandom) {
          list.appendChild(el('button', {
            class: 'card random' + (sel[key] === -1 ? ' selected' : ''), type: 'button',
            onclick: function () { sel[key] = -1; render(); },
          }, [el('div', { class: 'card-name', text: '?' }), el('div', { class: 'card-style', text: STR.menu.random })]));
        }
        return list;
      }

      var diffs = el('div', { class: 'segmented' }, ['easy', 'medium', 'hard'].map(function (d) {
        return el('button', {
          type: 'button', class: sel.difficulty === d ? 'on' : '', text: STR.difficulty[d],
          onclick: function () { sel.difficulty = d; render(); },
        });
      }));

      var times = el('div', { class: 'segmented' }, [60, 120, 180].map(function (s) {
        return el('button', {
          type: 'button', class: sel.roundSec === s ? 'on' : '', text: STR.menu.minutes(s / 60),
          onclick: function () { sel.roundSec = s; render(); },
        });
      }));

      return el('div', { class: 'select-wrap' }, [
        el('div', { class: 'select-cols' }, [
          panel(STR.menu.chooseFighter, [cards('p1', false)]),
          panel(STR.menu.chooseOpponent, [cards('p2', true)]),
        ]),
        el('div', { class: 'select-opts' }, [
          el('div', { class: 'opt-group' }, [el('span', { class: 'opt-label', text: STR.menu.difficulty }), diffs]),
          el('div', { class: 'opt-group' }, [el('span', { class: 'opt-label', text: STR.menu.roundTime }), times]),
        ]),
        el('div', { class: 'menu-buttons row' }, [
          button(STR.menu.back, Menus.back, 'ghost'),
          button(STR.menu.start, function () {
            MMA.storage.set('mmass.select', sel);
            // aleatório nunca repete o lutador do jogador
            var p2 = sel.p2 === -1 ? (sel.p1 + MMA.rng.int(1, roster.length - 1)) % roster.length : sel.p2;
            Menus.app.startMatch({ p1: roster[sel.p1], p2: roster[p2], difficulty: sel.difficulty, roundSec: sel.roundSec });
          }, 'primary', { 'data-autofocus': true }),
        ]),
      ]);
    },

    options: function () {
      var o = Menus.app.options;
      function row(label, control) {
        return el('label', { class: 'opt-row' }, [el('span', { text: label }), control]);
      }
      function range(key, min, max, step) {
        var out = el('output', { text: Number(o[key]).toFixed(step < 1 ? 1 : 0) });
        var input = el('input', { type: 'range', min: min, max: max, step: step, value: o[key] });
        input.addEventListener('input', function () {
          Menus.app.setOption(key, Number(input.value));
          out.textContent = Number(input.value).toFixed(step < 1 ? 1 : 0);
        });
        return el('span', { class: 'range' }, [input, out]);
      }
      function check(key) {
        var input = el('input', { type: 'checkbox' });
        input.checked = !!o[key];
        input.addEventListener('change', function () { Menus.app.setOption(key, input.checked); });
        return input;
      }
      var quality = el('select', {}, [
        ['auto', STR.options.qualityAuto], ['low', STR.options.qualityLow], ['high', STR.options.qualityHigh],
      ].map(function (q) {
        var opt = el('option', { value: q[0], text: q[1] });
        if (o.quality === q[0]) opt.selected = true;
        return opt;
      }));
      quality.addEventListener('change', function () { Menus.app.setOption('quality', quality.value); });

      return panel(STR.options.title, [
        row(STR.options.sensitivity, range('sensitivity', 0.3, 2.5, 0.1)),
        row(STR.options.invertY, check('invertY')),
        row(STR.options.volume, range('volume', 0, 1, 0.1)),
        row(STR.options.mute, check('muted')),
        row(STR.options.vibration, check('vibration')),
        row(STR.options.quality, quality),
        el('div', { class: 'menu-buttons row' }, [button(STR.menu.back, Menus.back, 'primary', { 'data-autofocus': true })]),
      ], 'options');
    },

    controls: function () {
      var S = STR.controls;
      var table = el('table', { class: 'controls-table' }, [
        el('thead', {}, [el('tr', {}, [el('th', { text: '' }), el('th', { text: S.kbm }), el('th', { text: S.touch })])]),
        el('tbody', {}, S.rows.map(function (r) {
          return el('tr', {}, [el('td', { text: r[0] }), el('td', {}, [el('kbd', { text: r[1] })]), el('td', { text: r[2] })]);
        })),
      ]);
      return panel(S.title, [
        el('div', { class: 'scroll' }, [
          table,
          el('h3', { text: S.ground }),
          el('ul', { class: 'tips' }, S.groundTips.map(function (t) { return el('li', { text: t }); })),
        ]),
        el('div', { class: 'menu-buttons row' }, [button(STR.menu.back, Menus.back, 'primary', { 'data-autofocus': true })]),
      ], 'controls');
    },

    pause: function () {
      return panel(STR.menu.pause, [
        el('div', { class: 'menu-buttons' }, [
          button(STR.menu.resume, Menus.app.resume, 'primary', { 'data-autofocus': true }),
          button(STR.menu.controls, function () { Menus.show('controls', null, true); }),
          button(STR.menu.options, function () { Menus.show('options', null, true); }),
          document.fullscreenEnabled ? button(STR.menu.fullscreen, Menus.app.toggleFullscreen, 'ghost') : null,
          button(STR.menu.quit, Menus.app.quitToMenu, 'danger'),
        ]),
      ], 'pause');
    },

    result: function (res) {
      var R = STR.result;
      var head = res.draw ? R.draw : res.playerWon ? R.win : R.loss;
      var method = R.methods[res.method] || res.method;
      if (res.method === 'DEC' && res.decision) method += ' ' + R.decisions[res.decision];
      if (res.method === 'SUB' && res.subName) method += ' (' + res.subName + ')';
      var winnerName = res.winner ? res.winner.name : '';

      var cards = null;
      if (res.method === 'DEC' || res.method === 'DRAW') {
        cards = el('div', { class: 'cards-score' }, res.cards.map(function (c, i) {
          return el('div', { class: 'judge' }, [el('span', { text: R.judge(i) }), el('b', { text: c[0] + ' – ' + c[1] })]);
        }));
      }

      var f1 = res.fighters[0];
      var f2 = res.fighters[1];
      function statRow(label, a, b) {
        return el('tr', {}, [el('td', { class: 'num', text: String(a) }), el('td', { text: label }), el('td', { class: 'num', text: String(b) })]);
      }
      var s1 = f1.totalStats;
      var s2 = f2.totalStats;
      var stats = el('table', { class: 'stats' }, [
        el('thead', {}, [el('tr', {}, [el('th', { text: f1.nick }), el('th', { text: '' }), el('th', { text: f2.nick })])]),
        el('tbody', {}, [
          statRow(R.stats.strikes, s1.landed + '/' + s1.thrown, s2.landed + '/' + s2.thrown),
          statRow(R.stats.damage, Math.round(s1.damage), Math.round(s2.damage)),
          statRow(R.stats.takedowns, s1.takedowns + '/' + s1.tdAttempts, s2.takedowns + '/' + s2.tdAttempts),
          statRow(R.stats.knockdowns, s1.knockdowns, s2.knockdowns),
          statRow(R.stats.control, U.formatTime(s1.control), U.formatTime(s2.control)),
          statRow(R.stats.subs, s1.subAttempts, s2.subAttempts),
        ]),
      ]);

      return panel(null, [
        el('h1', { class: 'result-head ' + (res.draw ? 'draw' : res.playerWon ? 'win' : 'loss'), text: head }),
        el('p', { class: 'result-method', text: method + (res.method !== 'DEC' && res.method !== 'DRAW' ? ' — ' + R.at(res.round, res.time) : '') }),
        winnerName ? el('p', { class: 'result-winner', text: winnerName }) : null,
        cards,
        stats,
        el('div', { class: 'menu-buttons row' }, [
          button(STR.menu.toMenu, Menus.app.quitToMenu, 'ghost'),
          button(STR.menu.rematch, Menus.app.rematch, 'primary', { 'data-autofocus': true }),
        ]),
      ], 'result');
    },
  };

  function fighterCard(f, selected, onPick) {
    var attrs = el('div', { class: 'card-attrs' }, Object.keys(STR.attrs).map(function (k) {
      var v = U.clamp((f.attrs[k] - 0.8) / 0.5, 0.05, 1);
      return el('div', { class: 'attr' }, [
        el('span', { text: STR.attrs[k] }),
        el('i', {}, [el('b', { style: 'width:' + Math.round(v * 100) + '%' })]),
      ]);
    }));
    return el('button', { class: 'card' + (selected ? ' selected' : ''), type: 'button', onclick: onPick, style: '--accent:' + f.look.shorts }, [
      el('div', { class: 'card-swatch' }),
      el('div', { class: 'card-name', text: f.name }),
      el('div', { class: 'card-style', text: STR.styles[f.style] }),
      attrs,
    ]);
  }
})(window.MMA);
