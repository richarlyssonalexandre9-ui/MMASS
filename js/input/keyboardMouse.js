/*
 * Fonte de input: teclado + mouse. Usa Pointer Events filtrando
 * pointerType === 'mouse' para não confundir com toques (que no celular geram
 * eventos de mouse de compatibilidade).
 */
(function (MMA) {
  'use strict';

  var B = MMA.BINDINGS;
  var C = MMA.CONFIG;
  var canvas = null;
  var lastLockLoss = 0;
  var lockUnavailable = false;

  var KM = (MMA.KeyboardMouse = {
    /* O App liga isto durante a luta para pedir pointer lock no clique. */
    wantLock: false,
    /* true só durante a luta (não pausada): fora disso as teclas não viram golpes. */
    gameplayActive: false,
    sensitivity: 1,

    init: function (targetCanvas) {
      canvas = targetCanvas;

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', function () { MMA.Input.clearAll(); });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) MMA.Input.clearAll();
      });

      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointermove', onPointerMove);
      document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      document.addEventListener('pointerlockchange', function () {
        var locked = KM.isLocked();
        if (!locked) lastLockLoss = performance.now();
        MMA.events.emit('input:lockchange', locked);
      });
      document.addEventListener('pointerlockerror', function () {
        // Sem pointer lock disponível: os cliques passam a valer como golpe direto.
        lockUnavailable = true;
        MMA.events.emit('input:lockchange', false);
      });
    },

    isLocked: function () {
      return !!canvas && document.pointerLockElement === canvas;
    },

    requestLock: function () {
      if (!canvas || KM.isLocked() || !canvas.requestPointerLock) return;
      try {
        var p = canvas.requestPointerLock();
        if (p && typeof p.catch === 'function') p.catch(function () { /* negado: segue sem lock */ });
      } catch (e) {
        /* navegadores antigos lançam exceção em vez de rejeitar */
      }
    },

    exitLock: function () {
      if (KM.isLocked() && document.exitPointerLock) document.exitPointerLock();
    },
  });

  function onKeyDown(e) {
    if (MMA.Audio) MMA.Audio.unlock();
    var code = e.code;
    if (isTypingTarget(e.target)) return;

    var sys = B.system[code];
    if (sys) {
      e.preventDefault();
      if (e.repeat) return;
      // O Esc que tira o pointer lock já pausou o jogo: ignora o keydown duplicado.
      if (code === 'Escape' && performance.now() - lastLockLoss < 400) return;
      MMA.events.emit('input:system', sys);
      return;
    }

    // Fora da luta (menus), as teclas mantêm o comportamento normal do navegador.
    if (!KM.gameplayActive) return;

    var dir = B.move[code];
    if (dir) {
      e.preventDefault();
      MMA.Input.setKeyMove(dir, true);
      MMA.Input.setDevice('kbm');
      return;
    }

    var action = B.keys[code];
    if (action) {
      e.preventDefault();
      if (!e.repeat) MMA.Input.press(action, 'kbm');
      return;
    }

    if (B.preventDefault.indexOf(code) >= 0) e.preventDefault();
  }

  function onKeyUp(e) {
    var code = e.code;
    var dir = B.move[code];
    if (dir) {
      MMA.Input.setKeyMove(dir, false);
      return;
    }
    var action = B.keys[code];
    if (action) MMA.Input.release(action, 'kbm');
  }

  function onPointerDown(e) {
    if (e.pointerType !== 'mouse') return;
    if (MMA.Audio) MMA.Audio.unlock();
    MMA.Input.setDevice('kbm');
    if (!KM.gameplayActive) return;
    // O primeiro clique só captura o mouse; não deve virar um jab.
    if (KM.wantLock && !KM.isLocked() && !lockUnavailable && canvas.requestPointerLock) {
      KM.requestLock();
      return;
    }
    var action = B.mouse[e.button];
    if (action) {
      e.preventDefault();
      MMA.Input.press(action, 'kbm');
    }
  }

  function onPointerUp(e) {
    if (e.pointerType !== 'mouse') return;
    var action = B.mouse[e.button];
    if (action) MMA.Input.release(action, 'kbm');
  }

  function onPointerMove(e) {
    if (e.pointerType !== 'mouse' || !KM.isLocked()) return;
    var s = C.CAMERA.MOUSE_SENS * KM.sensitivity;
    MMA.Input.addLook(e.movementX * s, e.movementY * s);
  }

  function isTypingTarget(t) {
    return t && (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox');
  }
})(window.MMA);
