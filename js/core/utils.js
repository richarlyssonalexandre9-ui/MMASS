/* Utilidades: math, easing, DOM, storage seguro e um event bus simples. */
(function (MMA) {
  'use strict';

  var U = (MMA.utils = {});
  var TAU = Math.PI * 2;

  U.TAU = TAU;

  U.clamp = function (v, a, b) {
    return v < a ? a : v > b ? b : v;
  };

  U.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  /* Fator de amortecimento exponencial independente do frame rate. */
  U.damp = function (k, dt) {
    return 1 - Math.exp(-k * dt);
  };

  U.wrapAngle = function (a) {
    a = (a + Math.PI) % TAU;
    if (a < 0) a += TAU;
    return a - Math.PI;
  };

  /* Aproxima o ângulo `a` de `b` com velocidade máxima `rate` (rad/s). */
  U.turnTowards = function (a, b, rate, dt) {
    var d = U.wrapAngle(b - a);
    var step = rate * dt;
    if (Math.abs(d) <= step) return b;
    return a + Math.sign(d) * step;
  };

  U.ease = {
    linear: function (t) { return t; },
    inQuad: function (t) { return t * t; },
    outQuad: function (t) { return t * (2 - t); },
    inOutQuad: function (t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; },
    outCubic: function (t) { var u = t - 1; return u * u * u + 1; },
    inCubic: function (t) { return t * t * t; },
    outBack: function (t) { var c = 1.70158, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; },
  };

  U.formatTime = function (sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  };

  U.isTouchDevice = function () {
    try {
      return (
        MMA.params.forceTouch ||
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0
      );
    } catch (e) {
      return false;
    }
  };

  /* Cria elemento DOM: U.el('div', {class: 'x', text: 'oi', onclick: fn}, [filhos]) */
  U.el = function (tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'style') node.setAttribute('style', v);
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.keys(v).forEach(function (d) { node.dataset[d] = v[d]; });
        else node.setAttribute(k, v === true ? '' : v);
      });
    }
    if (children) {
      children.forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return node;
  };

  /* localStorage pode falhar ou não persistir em file://: sempre com try/catch. */
  MMA.storage = {
    get: function (key, def) {
      try {
        var v = window.localStorage.getItem(key);
        return v === null ? def : JSON.parse(v);
      } catch (e) {
        return def;
      }
    },
    set: function (key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        /* sem storage: segue com o valor em memória */
      }
    },
  };

  /* Event bus simples: HUD, áudio e câmera reagem a eventos do gameplay. */
  var listeners = {};
  MMA.events = {
    on: function (name, fn) {
      (listeners[name] = listeners[name] || []).push(fn);
    },
    off: function (name, fn) {
      var l = listeners[name];
      if (!l) return;
      var i = l.indexOf(fn);
      if (i >= 0) l.splice(i, 1);
    },
    emit: function (name, data) {
      var l = listeners[name];
      if (!l) return;
      for (var i = 0; i < l.length; i++) {
        try {
          l[i](data);
        } catch (e) {
          console.error('[MMA.events] erro no listener de "' + name + '":', e);
        }
      }
    },
  };
})(window.MMA);
