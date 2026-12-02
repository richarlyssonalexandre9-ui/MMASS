/*
 * HUD em DOM sobre o canvas: vida (cabeça/corpo/pernas), fôlego, round,
 * cronômetro, anúncios, dicas contextuais e barra de escape/finalização.
 */
(function (MMA) {
  'use strict';

  var U = MMA.utils;
  var STR = MMA.STR;
  var el = U.el;

  var HUD = (MMA.HUD = {
    root: null,
    bars: [],
    _cache: {},
  });

  function bar(kind, label) {
    var fill = el('div', { class: 'bar-fill' });
    var trail = el('div', { class: 'bar-trail' });
    var cap = el('div', { class: 'bar-cap' });
    var node = el('div', { class: 'bar bar-' + kind }, [
      el('span', { class: 'bar-label', text: label }),
      el('div', { class: 'bar-track' }, [trail, fill, cap]),
    ]);
    return { node: node, fill: fill, trail: trail, cap: cap, value: -1, trailValue: 1, capValue: -1 };
  }

  /* Dano permanente: faixa escura no fim da barra. */
  function setCap(b, v) {
    v = U.clamp(1 - v, 0, 1);
    if (Math.abs(v - b.capValue) < 0.001) return;
    b.capValue = v;
    b.cap.style.transform = 'scaleX(' + v.toFixed(4) + ')';
  }

  function fighterBox(side) {
    var name = el('div', { class: 'fname' });
    var tag = el('span', { class: 'ftag' });
    var bars = {
      head: bar('head', STR.hud.head),
      body: bar('body', STR.hud.body),
      legs: bar('legs', STR.hud.legs),
      stamina: bar('stamina', STR.hud.stamina),
    };
    var box = el('div', { class: 'fbox ' + side }, [
      el('div', { class: 'fhead' }, [tag, name]),
      bars.head.node, bars.body.node, bars.legs.node, bars.stamina.node,
    ]);
    return { box: box, name: name, tag: tag, bars: bars };
  }

  HUD.init = function (container, onPause) {
    var p1 = fighterBox('p1');
    var p2 = fighterBox('p2');
    var roundEl = el('div', { class: 'round' });
    var timeEl = el('div', { class: 'time' });
    var announce = el('div', { class: 'announce' }, [el('div', { class: 'ann-text' }), el('div', { class: 'ann-sub' })]);
    var promptText = el('div', { class: 'prompt-text' });
    var meterFill = el('div', { class: 'meter-fill' });
    var meterLabel = el('div', { class: 'meter-label' });
    var meter = el('div', { class: 'meter' }, [el('div', { class: 'meter-track' }, [meterFill]), meterLabel]);
    var pauseBtn = el('button', { class: 'hud-pause', 'aria-label': STR.menu.pause, text: '⏸', onclick: function (e) { e.stopPropagation(); onPause(); } });

    var root = el('div', { class: 'hud-inner' }, [
      el('div', { class: 'hud-top' }, [p1.box, el('div', { class: 'clock' }, [roundEl, timeEl]), p2.box]),
      pauseBtn,
      announce,
      el('div', { class: 'prompt' }, [promptText, meter]),
    ]);
    container.appendChild(root);

    HUD.root = container;
    HUD.p = [p1, p2];
    HUD.roundEl = roundEl;
    HUD.timeEl = timeEl;
    HUD.announceEl = announce;
    HUD.promptText = promptText;
    HUD.meter = meter;
    HUD.meterFill = meterFill;
    HUD.meterLabel = meterLabel;

    MMA.events.on('announce', HUD.announce);
    MMA.events.on('knockdown', function () {
      HUD.announce({ text: STR.announce.knockdown, kind: 'kd' });
    });
    MMA.events.on('takedown', function (e) {
      if (!e.pounce) HUD.announce({ text: STR.announce.takedown, kind: 'small' });
    });
    MMA.events.on('sprawl', function () {
      HUD.announce({ text: STR.announce.sprawl, kind: 'small' });
    });
    MMA.events.on('standup', function (e) {
      if (e.reason === 'referee') HUD.announce({ text: STR.announce.refStandup, kind: 'small' });
      else if (e.reason === 'escape' || e.reason === 'subEscape') HUD.announce({ text: STR.announce.escape, kind: 'small' });
    });
    MMA.events.on('hit', function (e) {
      if (e.counter && !e.knockdown) HUD.announce({ text: STR.announce.counter, kind: 'small' });
    });
    MMA.events.on('sub:start', function (e) {
      HUD.announce({ text: e.name.toUpperCase() + '!', kind: 'small' });
    });
  };

  HUD.show = function (on) {
    HUD.root.hidden = !on;
  };

  HUD.setFighters = function (match) {
    [match.f1, match.f2].forEach(function (f, i) {
      var box = HUD.p[i];
      box.name.textContent = f.nick;
      box.tag.textContent = f.isPlayer ? STR.hud.you : STR.hud.cpu;
      box.box.style.setProperty('--accent', f.rig.look.shortsColor);
      Object.keys(box.bars).forEach(function (k) {
        box.bars[k].value = -1;
        box.bars[k].trailValue = 1;
        box.bars[k].capValue = -1;
      });
    });
  };

  HUD.announce = function (e) {
    var a = HUD.announceEl;
    a.firstChild.textContent = e.text || '';
    a.lastChild.textContent = e.sub || '';
    a.className = 'announce';
    void a.offsetWidth; // reinicia a animação CSS
    a.className = 'announce show ' + (e.kind || '');
  };

  function setBar(b, v, dt) {
    v = U.clamp(v, 0, 1);
    if (Math.abs(v - b.value) > 0.001) {
      b.value = v;
      b.fill.style.transform = 'scaleX(' + v.toFixed(4) + ')';
      b.node.classList.toggle('low', v < 0.25);
    }
    // rastro branco que desce devagar até o valor atual
    if (b.trailValue > v) {
      b.trailValue = Math.max(v, b.trailValue - dt * 0.35);
      b.trail.style.transform = 'scaleX(' + b.trailValue.toFixed(4) + ')';
    } else if (b.trailValue < v) {
      b.trailValue = v;
      b.trail.style.transform = 'scaleX(' + v.toFixed(4) + ')';
    }
  }

  HUD.update = function (match, dt) {
    var H = MMA.CONFIG.HEALTH_MAX;
    [match.f1, match.f2].forEach(function (f, i) {
      var bars = HUD.p[i].bars;
      setBar(bars.head, f.health.head / H, dt);
      setBar(bars.body, f.health.body / H, dt);
      setBar(bars.legs, f.health.legs / H, dt);
      setCap(bars.head, f.cap.head / H);
      setCap(bars.body, f.cap.body / H);
      setCap(bars.legs, f.cap.legs / H);
      setBar(bars.stamina, f.stamina / MMA.CONFIG.STAMINA.MAX, dt);
    });

    var roundTxt = STR.hud.round(match.round);
    if (HUD._cache.round !== roundTxt) HUD.roundEl.textContent = HUD._cache.round = roundTxt;
    var t = U.formatTime(Math.max(0, match.timeLeft));
    if (HUD._cache.time !== t) {
      HUD.timeEl.textContent = HUD._cache.time = t;
      HUD.timeEl.classList.toggle('urgent', match.phase === 'fight' && match.timeLeft <= 10);
    }

    // Dicas contextuais
    var ctx = match.playerContext();
    var device = MMA.Input.lastDevice === 'touch' ? 'touch' : 'kbm';
    var key = ctx + ':' + device;
    if (HUD._cache.prompt !== key) {
      HUD._cache.prompt = key;
      HUD.promptText.textContent = STR.prompts[device][ctx] || '';
    }

    var m = match.meter();
    if (m) {
      HUD.meter.hidden = false;
      var v = m.value / 100;
      HUD.meterFill.style.transform = 'scaleX(' + U.clamp(v, 0, 1).toFixed(3) + ')';
      var label = m.kind === 'escape' ? STR.prompts.escape : STR.prompts.submission + ' · ' + m.name;
      if (HUD._cache.meterLabel !== label) HUD.meterLabel.textContent = HUD._cache.meterLabel = label;
      var good = m.kind === 'escape' ? m.playerBottom : m.playerAttacking;
      HUD.meter.classList.toggle('good', !!good);
      HUD.meter.classList.toggle('bad', !good);
    } else if (!HUD.meter.hidden) {
      HUD.meter.hidden = true;
    }
  };
})(window.MMA);
