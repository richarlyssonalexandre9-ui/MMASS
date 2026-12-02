/*
 * Fonte de input: touch. Recebe os elementos criados por ui/touchControls.js
 * e trata multitoque real com Pointer Events + pointerId:
 *   - joystick dinâmico na zona esquerda;
 *   - arrastar na zona direita = câmera;
 *   - botões de ação (segurar/soltar).
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;

  var TouchInput = (MMA.TouchInput = {
    sensitivity: 1,

    attach: function (els) {
      attachJoystick(els.leftZone, els.joyBase, els.joyKnob);
      attachLook(els.lookZone);
      els.buttons.forEach(attachButton);
    },
  });

  function accepts(e) {
    return e.pointerType === 'touch' || e.pointerType === 'pen' || MMA.params.forceTouch;
  }

  function attachJoystick(zone, base, knob) {
    var id = null;
    var ox = 0;
    var oy = 0;
    var R = C.TOUCH.JOY_RADIUS;

    zone.addEventListener('pointerdown', function (e) {
      if (!accepts(e) || id !== null) return;
      e.preventDefault();
      if (MMA.Audio) MMA.Audio.unlock();
      id = e.pointerId;
      ox = e.clientX;
      oy = e.clientY;
      try { zone.setPointerCapture(id); } catch (err) { /* ok */ }
      base.style.left = ox + 'px';
      base.style.top = oy + 'px';
      knob.style.transform = 'translate(-50%, -50%)';
      base.classList.add('active');
      MMA.Input.setDevice('touch');
    });

    zone.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      var dx = e.clientX - ox;
      var dy = e.clientY - oy;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len > R) {
        dx *= R / len;
        dy *= R / len;
        len = R;
      }
      knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
      var mag = len / R;
      if (mag < C.TOUCH.DEAD_ZONE) {
        MMA.Input.setTouchMove(0, 0);
        return;
      }
      // Reescala para que a zona morta não gere "salto" no valor.
      var scaled = (mag - C.TOUCH.DEAD_ZONE) / (1 - C.TOUCH.DEAD_ZONE);
      MMA.Input.setTouchMove((dx / len) * scaled, (-dy / len) * scaled);
    });

    function end(e) {
      if (e.pointerId !== id) return;
      id = null;
      base.classList.remove('active');
      MMA.Input.setTouchMove(0, 0);
    }
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);
  }

  function attachLook(zone) {
    var id = null;
    var lx = 0;
    var ly = 0;

    zone.addEventListener('pointerdown', function (e) {
      if (!accepts(e) || id !== null) return;
      e.preventDefault();
      if (MMA.Audio) MMA.Audio.unlock();
      id = e.pointerId;
      lx = e.clientX;
      ly = e.clientY;
      try { zone.setPointerCapture(id); } catch (err) { /* ok */ }
      MMA.Input.setDevice('touch');
    });

    zone.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      var s = C.CAMERA.TOUCH_SENS * TouchInput.sensitivity;
      MMA.Input.addLook((e.clientX - lx) * s, (e.clientY - ly) * s);
      lx = e.clientX;
      ly = e.clientY;
    });

    function end(e) {
      if (e.pointerId === id) id = null;
    }
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);
  }

  function attachButton(btn) {
    var action = btn.dataset.action;
    var id = null;

    btn.addEventListener('pointerdown', function (e) {
      if (!accepts(e)) return;
      e.preventDefault();
      if (MMA.Audio) MMA.Audio.unlock();
      if (id !== null) return;
      id = e.pointerId;
      try { btn.setPointerCapture(id); } catch (err) { /* ok */ }
      btn.classList.add('pressed');
      MMA.Input.press(action, 'touch');
    });

    function end(e) {
      if (e.pointerId !== id) return;
      id = null;
      btn.classList.remove('pressed');
      MMA.Input.release(action, 'touch');
    }
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
  }
})(window.MMA);
