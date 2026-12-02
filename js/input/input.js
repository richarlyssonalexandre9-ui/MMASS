/*
 * Agregador de input. As fontes (teclado/mouse e touch) escrevem aqui; o
 * gameplay só enxerga o InputState gerado por poll() a cada passo:
 *   { move: {x, y}, pressed: Set<Action>, held: Set<Action> }
 * O delta de câmera é consumido à parte, no render (consumeLook).
 *
 * Bordas de "pressionado" ficam travadas até o próximo poll(), então um toque
 * rápido entre dois passos não se perde. Com vários passos no mesmo frame, a
 * borda só aparece no primeiro.
 */
(function (MMA) {
  'use strict';

  var held = { kbm: new Set(), touch: new Set() };
  var latched = new Set();
  var keyMove = { up: false, down: false, left: false, right: false };
  var touchMove = { x: 0, y: 0 };
  var look = { dx: 0, dy: 0 };

  var Input = (MMA.Input = {
    lastDevice: 'kbm',

    createState: function () {
      return { move: { x: 0, y: 0 }, pressed: new Set(), held: new Set() };
    },

    press: function (action, source) {
      var set = held[source];
      if (!set.has(action)) {
        set.add(action);
        latched.add(action);
      }
      Input.setDevice(source);
    },

    release: function (action, source) {
      held[source].delete(action);
    },

    setKeyMove: function (dir, down) {
      keyMove[dir] = down;
    },

    setTouchMove: function (x, y) {
      touchMove.x = x;
      touchMove.y = y;
    },

    /* dx/dy em radianos (as fontes já aplicam a sensibilidade base). */
    addLook: function (dx, dy) {
      look.dx += dx;
      look.dy += dy;
    },

    consumeLook: function (out) {
      out.dx = look.dx;
      out.dy = look.dy;
      look.dx = 0;
      look.dy = 0;
      return out;
    },

    setDevice: function (device) {
      if (device === Input.lastDevice) return;
      Input.lastDevice = device;
      MMA.events.emit('input:device', device);
    },

    /* Solta tudo (perda de foco, pausa, troca de tela). */
    clearAll: function () {
      held.kbm.clear();
      held.touch.clear();
      latched.clear();
      keyMove.up = keyMove.down = keyMove.left = keyMove.right = false;
      touchMove.x = touchMove.y = 0;
      look.dx = look.dy = 0;
    },

    poll: function (out) {
      var x = (keyMove.right ? 1 : 0) - (keyMove.left ? 1 : 0) + touchMove.x;
      var y = (keyMove.up ? 1 : 0) - (keyMove.down ? 1 : 0) + touchMove.y;
      var len = Math.sqrt(x * x + y * y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      out.move.x = x;
      out.move.y = y;

      out.pressed.clear();
      latched.forEach(function (a) { out.pressed.add(a); });
      latched.clear();

      out.held.clear();
      held.kbm.forEach(function (a) { out.held.add(a); });
      held.touch.forEach(function (a) { out.held.add(a); });
      return out;
    },
  });

  if (MMA.params.forceTouch) Input.lastDevice = 'touch';
  else if (MMA.utils.isTouchDevice() && !(window.matchMedia && window.matchMedia('(pointer: fine)').matches)) {
    Input.lastDevice = 'touch';
  }
})(window.MMA);
