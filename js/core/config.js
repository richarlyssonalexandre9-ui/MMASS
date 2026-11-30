/*
 * Constantes e números de balanceamento. NADA de número mágico na lógica:
 * se precisa ajustar, é aqui (ou em fighter/moves.js para a frame data).
 * Unidades: metros, segundos, radianos. Frame data em frames de 60 Hz (sufixo F).
 */
(function (MMA) {
  'use strict';

  var DEG = Math.PI / 180;

  MMA.CONFIG = {
    SIM_HZ: 60,
    DT: 1 / 60,
    MAX_STEPS: 5,

    ARENA: {
      RADIUS: 4.5, // raio até o vértice do octógono (diâmetro 9 m)
      FENCE_HEIGHT: 1.75,
      PLATFORM_HEIGHT: 0.9,
      CAMERA_MARGIN: 0.3,
      FIGHTER_MARGIN: 0.05,
      GROUND_MARGIN: 1.15, // folga extra para o corpo deitado não atravessar a grade
    },

    FIGHTER: {
      RADIUS: 0.3,
      WALK_SPEED: 2.3,
      BACK_SPEED: 1.9,
      STRAFE_SPEED: 2.1,
      BLOCK_SPEED_MULT: 0.5,
      STAGGER_SPEED_MULT: 0.3,
      TURN_RATE: 10,
      ATTACK_TURN_MULT: 0.35,
      LEG_SPEED_PENALTY: 0.4,
      KNOCKBACK_DAMP: 9,
      ACCEL: 14,
    },

    HEALTH_MAX: 100,

    // Fração permanente do dano por área; o resto volta devagar sem apanhar.
    RECOVERY: {
      PERMANENT: { head: 0.5, body: 0.6, legs: 1 },
      DELAY_SEC: 2,
      RATE: 2.5, // pontos por segundo
    },

    STAMINA: {
      MAX: 100,
      REGEN_IDLE: 12,
      REGEN_MOVE: 6,
      REGEN_BLOCK: 5,
      REGEN_GROUND_TOP: 5,
      REGEN_GROUND_BOTTOM: 3,
      LOW: 25,
      LOW_STARTUP_MULT: 1.3,
      LOW_DAMAGE_MULT: 0.7,
      BODY_REGEN_MIN: 0.5, // fator de regeneração com o corpo em 0
      BODY_HIT_DRAIN: 0.5, // stamina perdida por ponto de dano no corpo
    },

    BLOCK: {
      REDUCTION: 0.8,
      LOW_KICK_REDUCTION: 0.4,
      STAMINA_FACTOR: 0.5,
      FRONT_ANGLE: 75 * DEG,
    },

    COUNTER: {
      MULT: 1.5,
      KD_HEAD: 30,
      KD_CHANCE: 0.35,
      KD_HEAVY_BONUS: 0.15,
      KD_HEAVY_DAMAGE: 7,
      STAGGER_MIN_DAMAGE: 7,
    },

    HITSTUN: {
      BASE: 8,
      PER_DAMAGE: 1.5,
      BLOCK_BASE: 6,
      BLOCK_PER_DAMAGE: 0.6,
      STAGGER_F: 45,
    },

    HITSTOP: { NORMAL: 4, COUNTER: 6, BLOCKED: 2 },

    DODGE: {
      FRAMES: 20,
      IFRAME_START: 3,
      IFRAME_END: 12,
      STAMINA: 8,
      SPEED: 4.2,
    },

    KNOCKDOWN: {
      FALL_F: 28,
      DOWN_F: 100,
      MASH_F: 6,
      GETUP_F: 30,
      POUNCE_RANGE: 1.6,
    },

    INPUT_BUFFER_F: 8,
    CANCEL_WINDOW_F: 4,

    GRAPPLE: {
      RANGE: 0.9,
      FACING_ANGLE: 60 * DEG,
      BASE_CHANCE: 0.5,
      RECOVERY_BONUS: 0.25,
      CLINCH_BONUS: 0.15,
      SPRAWL_WINDOW_F: 10,
      SPRAWL_F: 24,
      STUFFED_F: 40,
      STUFFED_STAMINA: 10,
      CLINCH_DIST: 0.55,
      CLINCH_MAX_F: 180,
      CLINCH_BLOCK_REDUCTION: 0.6,
      TAKEDOWN_F: 34,
      POUNCE_F: 24,
      TOP_OFFSET: 0.55, // distância do root de quem está por cima até o root de quem está por baixo
      GROUND_BLOCK_REDUCTION: 0.6,
      ESCAPE_PER_PRESS: 5,
      ESCAPE_DECAY: 12,
      GNP_ESCAPE_PENALTY: 8, // cada soco limpo no solo derruba o progresso do escape
      GROUND_IDLE_STANDUP_SEC: 8,
      STANDUP_TOP_F: 20,
      SUB_COST: 15,
      SUB_START: 35,
      SUB_START_BOTTOM: 30,
      SUB_ATK_PER_PRESS: 4,
      SUB_DEF_PER_PRESS: 4.5,
      SUB_DRIFT: 4, // por segundo, a favor de quem defende
      SUB_REPEAT_FACTOR: 0.25,
      SUB_PRESS_STAMINA: 0.8,
      SUB_MAX_SEC: 8,
      SUB_ESCAPE_STAMINA: 10,
    },

    MATCH: {
      ROUNDS: 3,
      ROUND_SEC: 120,
      BREAK_SEC: 5,
      BREAK_HEAL: 0.2,
      INTRO_SEC: 2.2,
      END_SEC: 3.2,
      START_DIST: 3.2,
      TKO_HITS: 5,
      TKO_WINDOW_SEC: 4,
      TKO_HEAD: 20,
    },

    SCORING: {
      DAMAGE: 1,
      STRIKE: 0.5,
      TAKEDOWN: 5,
      CONTROL_SEC: 0.3,
      KNOCKDOWN: 15,
      JUDGE_NOISE: 3,
      TEN_EIGHT_DIFF: 40,
      DRAW_DIFF: 1,
    },

    CAMERA: {
      FOV: 60,
      BASE_YAW: 45 * DEG, // câmera em diagonal (atrás e à direita) para os dois nunca se esconderem
      DIST: 2.9,
      HEIGHT: 1.9,
      SIDE: 0.25,
      TARGET_WEIGHT: 0.5,
      TARGET_HEIGHT: 1.25,
      FOLLOW_K: 6,
      YAW_MAX: 70 * DEG,
      PITCH_MIN: -10 * DEG,
      PITCH_MAX: 35 * DEG,
      RETURN_DELAY: 1.5,
      RETURN_K: 2.5,
      MOUSE_SENS: 0.0025,
      TOUCH_SENS: 0.006,
      SEPARATION_PULLBACK: 0.4,
      GROUND_HEIGHT: 2.0,
      GROUND_DIST: 2.7,
      GROUND_SIDE: 0.3,
      GROUND_TARGET_HEIGHT: 0.45,
      MENU_RADIUS: 7.5,
      MENU_HEIGHT: 3.0,
      MENU_SPEED: 0.12,
      KO_ZOOM_FOV: 10,
    },

    AI: {
      // guardChance: chance de levantar a guarda por antecipação (jab sai mais rápido que qualquer reação)
      easy: { reactionMs: 450, blockChance: 0.3, guardChance: 0.25, aggression: 0.35, punishChance: 0.2, comboChance: 0.15, decisionMs: 700, mashRate: 4, subRate: 4.5, grappleBias: 0.6 },
      medium: { reactionMs: 300, blockChance: 0.55, guardChance: 0.42, aggression: 0.55, punishChance: 0.45, comboChance: 0.35, decisionMs: 520, mashRate: 6, subRate: 6.5, grappleBias: 1 },
      hard: { reactionMs: 180, blockChance: 0.75, guardChance: 0.55, aggression: 0.75, punishChance: 0.75, comboChance: 0.6, decisionMs: 380, mashRate: 8, subRate: 8.5, grappleBias: 1.2 },
    },

    RENDER: {
      PIXEL_RATIO_TOUCH: 1.5,
      PIXEL_RATIO_DESKTOP: 2,
      PIXEL_RATIO_LOW: 1,
      SHADOW_DESKTOP: 1024,
      SHADOW_TOUCH: 512,
      AUTO_QUALITY_MS: 20,
      AUTO_QUALITY_SEC: 3,
      CROWD_RINGS_HIGH: 6,
      CROWD_RINGS_LOW: 3,
    },

    TOUCH: {
      JOY_RADIUS: 60,
      DEAD_ZONE: 0.15,
      LEFT_ZONE: 0.4,
    },

    // Lutadores originais (nomes e visual fictícios).
    ROSTER: [
      {
        id: 'trovao', name: 'Tiago "Trovão" Lima', style: 'striker',
        attrs: { power: 1.15, speed: 1.0, grappling: 0.85, cardio: 0.95 },
        look: { skin: '#c68e6a', hair: '#1b130e', shorts: '#c1121f', alt: '#1d4ed8', gloves: '#141414', build: 1.0, hairStyle: 'short' },
      },
      {
        id: 'muralha', name: 'Bruno "Muralha" Siqueira', style: 'wrestler',
        attrs: { power: 1.0, speed: 0.92, grappling: 1.25, cardio: 1.05 },
        look: { skin: '#e0b48f', hair: '#3b2a1a', shorts: '#14532d', alt: '#b45309', gloves: '#1f2937', build: 1.12, hairStyle: 'bald' },
      },
      {
        id: 'faisca', name: 'Davi "Faísca" Rocha', style: 'speed',
        attrs: { power: 0.9, speed: 1.12, grappling: 1.0, cardio: 1.1 },
        look: { skin: '#8d5b3f', hair: '#0d0a08', shorts: '#facc15', alt: '#7c3aed', gloves: '#111827', build: 0.94, hairStyle: 'short' },
      },
      {
        id: 'jiboia', name: 'Igor "Jiboia" Prado', style: 'bjj',
        attrs: { power: 0.95, speed: 1.0, grappling: 1.15, cardio: 1.0 },
        look: { skin: '#5e3b28', hair: '#0b0b0b', shorts: '#0f172a', alt: '#e11d48', gloves: '#262626', build: 1.03, hairStyle: 'top' },
      },
    ],
  };

  MMA.DEG = DEG;
})(window.MMA);
