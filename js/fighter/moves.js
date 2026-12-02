/*
 * Tabela de golpes (frame data a 60 Hz). Ajuste de balanceamento é AQUI.
 *   startupF/activeF/recoveryF: fases do golpe (o contato da animação = startupF)
 *   damage/stamina: dano base e custo de fôlego
 *   range: alcance de referência (m, centro a centro) usado pela IA
 *   limb: ponto do rig que vira hitbox; hitR: raio da hitbox
 *   lunge: quanto o lutador avança durante startup+ativo
 *   knockback: impulso (m/s) aplicado em quem é atingido
 *   cancelInto: golpes que podem cancelar a recuperação (CANCEL_WINDOW_F)
 *   pose: nomes das poses (MMA.POSES) usadas pelo clipe gerado
 */
(function (MMA) {
  'use strict';

  var PUNCHES = ['JAB', 'CROSS', 'HOOK', 'UPPERCUT'];

  function move(id, o) {
    o.id = id;
    o.name = MMA.STR.moves[id] || id;
    o.cancelInto = o.cancelInto || [];
    o.hitR = o.hitR || 0.12;
    o.knockback = o.knockback || 0;
    o.lunge = o.lunge || 0;
    o.base = o.base || 'STANCE';
    return o;
  }

  MMA.MOVES = {
    JAB: move('JAB', {
      type: 'strike', limb: 'handL', target: 'head',
      startupF: 6, activeF: 3, recoveryF: 10, damage: 2, stamina: 3,
      range: 1.2, lunge: 0.1, knockback: 0.8,
      cancelInto: PUNCHES,
      pose: { ext: 'JAB_EXT' },
    }),
    CROSS: move('CROSS', {
      type: 'strike', limb: 'handR', target: 'head',
      startupF: 9, activeF: 3, recoveryF: 14, damage: 4, stamina: 5,
      range: 1.2, lunge: 0.15, knockback: 1.2,
      cancelInto: PUNCHES,
      pose: { ext: 'CROSS_EXT' },
    }),
    HOOK: move('HOOK', {
      type: 'strike', limb: 'handL', target: 'head',
      startupF: 11, activeF: 3, recoveryF: 16, damage: 6, stamina: 7,
      range: 0.9, lunge: 0.15, knockback: 1.2,
      pose: { wind: 'HOOK_WIND', windAt: 0.45, ext: 'HOOK_EXT', ext2: 'HOOK_EXT2' },
    }),
    UPPERCUT: move('UPPERCUT', {
      type: 'strike', limb: 'handR', target: 'head',
      startupF: 12, activeF: 3, recoveryF: 18, damage: 7, stamina: 8,
      range: 0.85, lunge: 0.1, knockback: 1.4,
      pose: { wind: 'UPPER_WIND', windAt: 0.5, ext: 'UPPER_EXT' },
    }),
    LOW_KICK: move('LOW_KICK', {
      type: 'strike', limb: 'shinR', target: 'legs', hitR: 0.14,
      startupF: 12, activeF: 4, recoveryF: 16, damage: 4, stamina: 6,
      range: 1.15, lunge: 0.15, knockback: 0.4,
      pose: { wind: 'LK_CHAMBER', windAt: 0.5, ext: 'LK_EXT', ext2: 'LK_EXT2' },
    }),
    HIGH_KICK: move('HIGH_KICK', {
      type: 'strike', limb: 'footR', target: 'head', hitR: 0.15,
      startupF: 20, activeF: 4, recoveryF: 24, damage: 10, stamina: 12,
      range: 1.3, lunge: 0.25, knockback: 2.0,
      pose: { wind: 'HK_CHAMBER', windAt: 0.55, ext: 'HK_EXT', ext2: 'HK_EXT2' },
    }),
    GRAPPLE: move('GRAPPLE', {
      type: 'grapple', target: null,
      startupF: 14, activeF: 6, recoveryF: 26, damage: 0, stamina: 15,
      range: 0.9, lunge: 0.5,
      pose: { ext: 'SHOOT' },
    }),

    // Solo (por cima). Dano já reduzido em relação aos socos em pé.
    GNP_L: move('GNP_L', {
      type: 'ground', target: 'head', base: 'MOUNT_TOP',
      startupF: 8, activeF: 3, recoveryF: 12, damage: 3, stamina: 4,
      pose: { wind: 'GNP_L_WIND', windAt: 0.5, ext: 'GNP_L_EXT' },
    }),
    GNP_R: move('GNP_R', {
      type: 'ground', target: 'head', base: 'MOUNT_TOP',
      startupF: 11, activeF: 3, recoveryF: 14, damage: 4, stamina: 5,
      pose: { wind: 'GNP_R_WIND', windAt: 0.5, ext: 'GNP_R_EXT' },
    }),

    // Clinch
    KNEE: move('KNEE', {
      type: 'clinch', target: 'body', base: 'CLINCH',
      startupF: 10, activeF: 3, recoveryF: 14, damage: 4, stamina: 6,
      pose: { ext: 'CLINCH_KNEE' },
    }),
    CLINCH_PUNCH: move('CLINCH_PUNCH', {
      type: 'clinch', target: 'head', base: 'CLINCH',
      startupF: 8, activeF: 3, recoveryF: 12, damage: 3, stamina: 4,
      pose: { wind: 'CLINCH_PUNCH_WIND', windAt: 0.5, ext: 'CLINCH_PUNCH_EXT' },
    }),
  };

  /* Ação → golpe em cada contexto. */
  MMA.MOVE_FOR = {
    stand: { JAB: 'JAB', CROSS: 'CROSS', HOOK: 'HOOK', UPPERCUT: 'UPPERCUT', LOW_KICK: 'LOW_KICK', HIGH_KICK: 'HIGH_KICK', GRAPPLE: 'GRAPPLE' },
    clinch: { JAB: 'CLINCH_PUNCH', CROSS: 'CLINCH_PUNCH', HOOK: 'CLINCH_PUNCH', UPPERCUT: 'CLINCH_PUNCH', LOW_KICK: 'KNEE', HIGH_KICK: 'KNEE' },
    groundTop: { JAB: 'GNP_L', CROSS: 'GNP_R' },
  };
})(window.MMA);
