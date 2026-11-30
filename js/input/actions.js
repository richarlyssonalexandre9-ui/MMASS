/*
 * Ações de gameplay e bindings padrão. Os bindings são DADOS: para remapear,
 * altere esta tabela. Usamos event.code (posição física da tecla), então
 * WASD funciona igual em ABNT2, AZERTY etc.
 */
(function (MMA) {
  'use strict';

  MMA.Action = Object.freeze({
    JAB: 'JAB',
    CROSS: 'CROSS',
    HOOK: 'HOOK',
    UPPERCUT: 'UPPERCUT',
    LOW_KICK: 'LOW_KICK',
    HIGH_KICK: 'HIGH_KICK',
    BLOCK: 'BLOCK',
    DODGE: 'DODGE',
    GRAPPLE: 'GRAPPLE',
    PAUSE: 'PAUSE',
  });

  /* Ações de sistema: disparadas na hora como evento ('input:system'), fora da simulação. */
  MMA.SystemAction = Object.freeze({
    PAUSE: 'PAUSE',
    MUTE: 'MUTE',
    TOGGLE_HITBOXES: 'TOGGLE_HITBOXES',
    FRAME_STEP: 'FRAME_STEP',
  });

  MMA.ATTACK_ACTIONS = ['JAB', 'CROSS', 'HOOK', 'UPPERCUT', 'LOW_KICK', 'HIGH_KICK'];

  MMA.BINDINGS = {
    move: {
      KeyW: 'up', ArrowUp: 'up',
      KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right',
    },
    keys: {
      KeyQ: 'HOOK',
      KeyE: 'UPPERCUT',
      KeyF: 'LOW_KICK',
      KeyR: 'HIGH_KICK',
      ShiftLeft: 'BLOCK',
      ShiftRight: 'BLOCK',
      Space: 'DODGE',
      KeyG: 'GRAPPLE',
    },
    mouse: {
      0: 'JAB',
      2: 'CROSS',
    },
    system: {
      Escape: 'PAUSE',
      KeyP: 'PAUSE',
      KeyM: 'MUTE',
      KeyH: 'TOGGLE_HITBOXES',
      Period: 'FRAME_STEP',
    },
    /* Teclas cujo comportamento padrão do navegador deve ser bloqueado. */
    preventDefault: ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
  };
})(window.MMA);
