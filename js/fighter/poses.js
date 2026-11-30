/*
 * Poses e clipes de animação (dados).
 *
 * Uma pose tem:
 *   - hipsPos: posição do quadril no espaço do root;
 *   - hips/spine/chest/neck/head: rotações (Euler [x, y, z] em radianos);
 *   - handL/handR/footL/footR: alvos de IK no espaço do root (pé = tornozelo);
 *   - elbowL/elbowR/kneeL/kneeR: direção para onde o cotovelo/joelho dobra;
 *   - footRotL/footRotR: orientação do pé no espaço do root.
 * Lutador olha para +Z, esquerda = +X. Base ortodoxa: mão/pé esquerdo à frente.
 *
 * Um clipe é { len, loop, keys: [{ f: frame, p: pose, ease }] }.
 * O keyframe de CONTATO de um golpe é sempre o frame `startupF` (ver Clips.attack).
 */
(function (MMA) {
  'use strict';

  var V3 = THREE.Vector3;
  var Q = THREE.Quaternion;
  var VKEYS = ['hipsPos', 'handL', 'handR', 'footL', 'footR', 'elbowL', 'elbowR', 'kneeL', 'kneeR'];
  var QKEYS = ['hips', 'spine', 'chest', 'neck', 'head', 'footRotL', 'footRotR'];
  var _e = new THREE.Euler();

  function Pose() {
    var self = this;
    VKEYS.forEach(function (k) { self[k] = new V3(); });
    QKEYS.forEach(function (k) { self[k] = new Q(); });
  }

  Pose.VKEYS = VKEYS;
  Pose.QKEYS = QKEYS;

  Pose.prototype.copy = function (o) {
    for (var i = 0; i < VKEYS.length; i++) this[VKEYS[i]].copy(o[VKEYS[i]]);
    for (i = 0; i < QKEYS.length; i++) this[QKEYS[i]].copy(o[QKEYS[i]]);
    return this;
  };

  Pose.prototype.clone = function () {
    return new Pose().copy(this);
  };

  Pose.prototype.lerpPoses = function (a, b, t) {
    for (var i = 0; i < VKEYS.length; i++) this[VKEYS[i]].lerpVectors(a[VKEYS[i]], b[VKEYS[i]], t);
    for (i = 0; i < QKEYS.length; i++) this[QKEYS[i]].slerpQuaternions(a[QKEYS[i]], b[QKEYS[i]], t);
    return this;
  };

  /* Aplica uma rotação extra (Euler) em cima de uma junta: usado por camadas aditivas. */
  Pose.prototype.addRot = function (key, x, y, z) {
    _e.set(x, y, z);
    this[key].multiply(_tmpQ.setFromEuler(_e));
    return this;
  };
  var _tmpQ = new Q();

  MMA.Pose = Pose;

  /* Cria uma pose a partir de arrays, herdando de `base` o que não for informado. */
  function def(o, base) {
    var p = new Pose();
    if (base) p.copy(base);
    VKEYS.forEach(function (k) { if (o[k]) p[k].fromArray(o[k]); });
    QKEYS.forEach(function (k) { if (o[k]) p[k].setFromEuler(_e.set(o[k][0], o[k][1], o[k][2])); });
    return p;
  }

  var P = (MMA.POSES = {});

  /* ---------------- Em pé ---------------- */

  P.STANCE = def({
    hipsPos: [0, 0.88, 0],
    hips: [0.05, -0.45, 0], spine: [0.06, 0.1, 0], chest: [0.06, 0.08, 0],
    neck: [-0.02, 0.12, 0], head: [-0.04, 0.15, 0],
    handL: [0.1, 1.46, 0.34], handR: [-0.11, 1.5, 0.2],
    elbowL: [0.5, -1, -0.2], elbowR: [-0.5, -1, -0.2],
    footL: [0.13, 0.07, 0.2], footR: [-0.15, 0.07, -0.24],
    kneeL: [0.25, 0, 1], kneeR: [-0.25, 0, 1],
    footRotL: [0, -0.25, 0], footRotR: [0, -0.7, 0],
  });

  P.BLOCK = def({
    hipsPos: [0, 0.86, -0.02],
    hips: [0.1, -0.35, 0], spine: [0.1, 0.1, 0], chest: [0.12, 0.05, 0],
    neck: [-0.1, 0.1, 0], head: [-0.15, 0.1, 0],
    handL: [0.08, 1.58, 0.24], handR: [-0.08, 1.58, 0.2],
    elbowL: [0.15, -1, 0.4], elbowR: [-0.15, -1, 0.4],
  }, P.STANCE);

  P.TIRED = def({
    hipsPos: [0, 0.85, 0],
    hips: [0.12, -0.4, 0], spine: [0.1, 0.1, 0], chest: [0.1, 0.05, 0],
    handL: [0.14, 1.3, 0.3], handR: [-0.14, 1.32, 0.18],
  }, P.STANCE);

  // Jab (mão esquerda)
  P.JAB_EXT = def({
    hipsPos: [0, 0.87, 0.06],
    hips: [0.08, -0.65, 0], spine: [0.06, 0, 0], chest: [0.08, -0.1, 0],
    neck: [0, 0.3, 0], head: [-0.04, 0.4, 0],
    handL: [0.0, 1.52, 1.0], elbowL: [0.6, -0.6, 0],
    handR: [-0.1, 1.5, 0.18],
    footL: [0.13, 0.07, 0.26],
  }, P.STANCE);

  // Direto (mão direita)
  P.CROSS_EXT = def({
    hipsPos: [0, 0.86, 0.08],
    hips: [0.08, 0.15, 0], spine: [0.06, 0.1, 0], chest: [0.1, 0.1, 0],
    neck: [0, -0.15, 0], head: [-0.04, -0.2, 0],
    handR: [0.0, 1.52, 1.05], elbowR: [-0.6, -0.6, 0],
    handL: [0.12, 1.5, 0.22],
    footR: [-0.15, 0.1, -0.22], footRotR: [0.35, -0.2, 0], kneeR: [-0.1, 0, 1],
  }, P.STANCE);

  // Gancho de esquerda
  P.HOOK_WIND = def({
    hipsPos: [0, 0.85, 0],
    hips: [0.05, -0.75, 0], spine: [0.04, 0, 0], chest: [0.06, -0.15, 0],
    neck: [0, 0.4, 0], head: [0, 0.45, 0],
    handL: [0.38, 1.45, 0.2], elbowL: [1, 0.2, -0.3],
  }, P.STANCE);

  P.HOOK_EXT = def({
    hipsPos: [0, 0.86, 0.06],
    hips: [0.1, 0.1, 0], spine: [0.06, 0.1, 0], chest: [0.1, 0.15, 0],
    neck: [0, -0.15, 0], head: [-0.03, -0.2, 0],
    handL: [-0.02, 1.55, 0.52], elbowL: [1, 0.45, 0],
    handR: [-0.12, 1.5, 0.18],
    footRotL: [0, 0.5, 0],
  }, P.STANCE);

  P.HOOK_EXT2 = def({
    chest: [0.1, 0.3, 0],
    handL: [-0.16, 1.53, 0.46],
  }, P.HOOK_EXT);

  // Uppercut de direita
  P.UPPER_WIND = def({
    hipsPos: [0, 0.8, 0],
    hips: [0.1, -0.3, 0.12], spine: [0.08, 0, 0], chest: [0.1, -0.1, 0],
    neck: [0, 0.2, -0.05], head: [0, 0.2, -0.05],
    handR: [-0.18, 1.05, 0.28], elbowR: [-0.3, -1, -0.5],
    handL: [0.1, 1.45, 0.25],
  }, P.STANCE);

  P.UPPER_EXT = def({
    hipsPos: [0, 0.9, 0.05],
    hips: [0, 0.2, -0.05], spine: [0.02, 0.05, 0], chest: [0, 0.2, 0],
    neck: [0, -0.2, 0], head: [-0.05, -0.25, 0],
    handR: [-0.02, 1.62, 0.48], elbowR: [-0.2, -1, 0.3],
    handL: [0.1, 1.48, 0.24],
    footR: [-0.15, 0.1, -0.22], footRotR: [0.35, -0.3, 0],
  }, P.STANCE);

  // Chute baixo (perna direita)
  P.LK_CHAMBER = def({
    hipsPos: [0, 0.9, 0],
    hips: [0, -0.1, 0.1], spine: [0, -0.1, 0], chest: [0.05, -0.1, 0],
    neck: [0, 0.15, 0], head: [0, 0.15, 0],
    footR: [-0.15, 0.5, 0.05], kneeR: [-0.4, 0.4, 1],
    footL: [0.1, 0.07, 0.12],
    handR: [-0.2, 1.35, 0.15],
  }, P.STANCE);

  P.LK_EXT = def({
    hipsPos: [0, 0.9, 0.05],
    hips: [-0.05, 0.75, 0.15], spine: [0, 0.1, 0], chest: [0.05, 0.1, 0],
    neck: [0, -0.4, 0], head: [0, -0.5, 0],
    footR: [-0.05, 0.45, 0.8], kneeR: [-0.2, 0.8, 0.5], footRotR: [0.3, 1.0, 0],
    footL: [0.1, 0.07, 0.12], footRotL: [0, 0.9, 0],
    handR: [-0.35, 1.15, -0.1], elbowR: [-1, -1, 0],
    handL: [0.08, 1.5, 0.25],
  }, P.STANCE);

  P.LK_EXT2 = def({
    footR: [0.25, 0.42, 0.7],
  }, P.LK_EXT);

  // Chute alto (perna direita)
  P.HK_CHAMBER = def({
    hipsPos: [0, 0.9, -0.02],
    hips: [-0.15, 0.1, 0.2], spine: [-0.05, 0, 0], chest: [0, -0.05, 0],
    neck: [0, 0, 0], head: [0, -0.05, 0],
    footR: [-0.1, 0.85, 0.15], kneeR: [-0.3, 1, 0.6],
    footL: [0.1, 0.07, 0.1], footRotL: [0, 0.6, 0],
    handR: [-0.3, 1.3, -0.05], handL: [0.1, 1.5, 0.25],
  }, P.STANCE);

  P.HK_EXT = def({
    hipsPos: [0, 0.92, 0],
    hips: [-0.35, 0.95, 0.35], spine: [-0.05, 0.1, 0], chest: [0.05, 0.1, 0],
    neck: [0.1, -0.5, 0], head: [0.1, -0.55, 0],
    footR: [-0.15, 1.6, 0.85], kneeR: [0, 1, 0.3], footRotR: [0.4, 1.2, 0],
    footL: [0.1, 0.07, 0.1], footRotL: [0, 1.2, 0],
    handR: [-0.45, 1.1, -0.25], elbowR: [-1, -1, 0],
    handL: [0.15, 1.45, 0.2],
  }, P.STANCE);

  P.HK_EXT2 = def({
    footR: [0.25, 1.5, 0.75],
  }, P.HK_EXT);

  // Tentativa de queda (shoot)
  P.SHOOT = def({
    hipsPos: [0, 0.62, 0.15],
    hips: [0.55, -0.1, 0], spine: [0.25, 0.05, 0], chest: [0.2, 0.05, 0],
    neck: [-0.35, 0, 0], head: [-0.3, 0, 0],
    handL: [0.25, 0.85, 0.6], handR: [-0.25, 0.85, 0.6],
    elbowL: [1, -0.5, 0], elbowR: [-1, -0.5, 0],
    footL: [0.13, 0.07, 0.5], kneeL: [0.2, 0, 1],
    footR: [-0.15, 0.1, -0.45], kneeR: [-0.2, -0.3, 1], footRotR: [0.5, 0, 0],
  }, P.STANCE);

  // Esquivas
  P.DODGE_L = def({
    hipsPos: [0.12, 0.8, 0],
    hips: [0.1, -0.45, -0.3], spine: [0.1, 0.1, -0.15], chest: [0.1, 0.05, -0.1],
    neck: [0, 0.15, 0.2], head: [0, 0.15, 0.15],
    handL: [0.14, 1.36, 0.28], handR: [-0.02, 1.38, 0.2],
  }, P.STANCE);

  P.DODGE_R = def({
    hipsPos: [-0.12, 0.8, 0],
    hips: [0.1, -0.45, 0.3], spine: [0.1, 0.1, 0.15], chest: [0.1, 0.05, 0.1],
    neck: [0, 0.15, -0.2], head: [0, 0.15, -0.15],
    handL: [0.02, 1.4, 0.3], handR: [-0.16, 1.4, 0.18],
  }, P.STANCE);

  P.DODGE_B = def({
    hipsPos: [0, 0.86, -0.1],
    hips: [-0.15, -0.45, 0], spine: [-0.1, 0.1, 0], chest: [-0.05, 0.08, 0],
    neck: [0.1, 0.12, 0], head: [0.1, 0.15, 0],
  }, P.STANCE);

  // Reações a golpes
  P.HURT = def({
    hipsPos: [0, 0.86, -0.05],
    hips: [-0.1, -0.4, 0], spine: [-0.1, 0.1, 0], chest: [-0.1, 0.05, 0],
    neck: [0.1, 0.1, 0], head: [0.2, 0.15, 0],
    handL: [0.14, 1.35, 0.25], handR: [-0.14, 1.38, 0.15],
  }, P.STANCE);

  P.HURT_BODY = def({
    hipsPos: [0, 0.82, -0.05],
    hips: [0.3, -0.4, 0], spine: [0.25, 0.1, 0], chest: [0.2, 0.05, 0],
    neck: [-0.2, 0.1, 0], head: [-0.1, 0.15, 0],
    handL: [0.1, 1.1, 0.25], handR: [-0.1, 1.1, 0.22],
  }, P.STANCE);

  P.HURT_LEGS = def({
    hipsPos: [0, 0.84, 0],
    hips: [0.05, -0.45, 0.1],
    footL: [0.15, 0.15, 0.15], kneeL: [0.4, 0, 1],
  }, P.STANCE);

  P.STAGGER_A = def({
    hipsPos: [0.06, 0.82, 0],
    hips: [0.1, -0.4, -0.15], chest: [0.05, 0.05, -0.1], neck: [0.15, 0.1, 0.1], head: [0.2, 0.1, 0.15],
    handL: [0.22, 1.15, 0.2], handR: [-0.18, 1.12, 0.16],
    footL: [0.2, 0.07, 0.2], footR: [-0.2, 0.07, -0.2],
  }, P.STANCE);

  P.STAGGER_B = def({
    hipsPos: [-0.06, 0.8, 0],
    hips: [0.1, -0.5, 0.15], chest: [0.05, 0.1, 0.1], neck: [0.2, 0.15, -0.1], head: [0.25, 0.15, -0.15],
    handL: [0.18, 1.12, 0.18], handR: [-0.22, 1.16, 0.2],
  }, P.STAGGER_A);

  // Queda, deitado, levantar, nocaute
  P.FALL_MID = def({
    hipsPos: [0, 0.55, -0.25],
    hips: [-0.6, -0.2, 0], spine: [-0.2, 0, 0], chest: [-0.1, 0, 0],
    neck: [0.3, 0, 0], head: [0.2, 0, 0],
    handL: [0.35, 1.2, -0.2], handR: [-0.35, 1.2, -0.2],
    elbowL: [1, 0, 0], elbowR: [-1, 0, 0],
    footL: [0.15, 0.07, 0.25], footR: [-0.15, 0.07, 0.05],
    kneeL: [0.2, 0.3, 1], kneeR: [-0.2, 0.3, 1],
    footRotL: [0, 0, 0], footRotR: [0, 0, 0],
  }, P.STANCE);

  P.LYING = def({
    hipsPos: [0, 0.13, -0.35],
    hips: [-1.5, 0, 0], spine: [0.05, 0, 0], chest: [0.05, 0, 0],
    neck: [0.1, 0, 0], head: [0.15, 0.3, 0],
    handL: [0.35, 0.08, -1.0], handR: [-0.35, 0.08, -0.9],
    elbowL: [1, 0.3, 0], elbowR: [-1, 0.3, 0],
    footL: [0.18, 0.07, 0.45], footR: [-0.2, 0.07, 0.4],
    kneeL: [0.2, 1, 0.3], kneeR: [-0.2, 1, 0.3],
    footRotL: [0, 0, 0], footRotR: [0, 0, 0],
  }, P.STANCE);

  P.KO_LYING = def({
    head: [0.15, 0.8, 0],
    handL: [0.75, 0.07, -0.75], handR: [-0.75, 0.07, -0.7],
    elbowL: [0.3, 1, 0], elbowR: [-0.3, 1, 0],
    footL: [0.25, 0.07, 0.5], footR: [-0.15, 0.07, 0.55],
    kneeL: [0.4, 1, 0], kneeR: [-0.4, 1, 0],
    footRotL: [-0.6, 0.3, 0], footRotR: [-0.6, -0.3, 0],
  }, P.LYING);

  P.GETUP_MID = def({
    hipsPos: [0, 0.45, -0.25],
    hips: [0.2, -0.3, 0], spine: [0.2, 0, 0], chest: [0.1, 0, 0],
    neck: [0, 0.1, 0], head: [0, 0.2, 0],
    handR: [-0.35, 0.1, -0.35], handL: [0.15, 1.0, 0.2],
    elbowR: [-1, 0, -0.5], elbowL: [0.5, -1, 0],
    footL: [0.15, 0.07, 0.15], kneeL: [0.2, 0.3, 1],
    footR: [-0.15, 0.07, -0.55], kneeR: [-0.1, -0.5, 0.5],
  }, P.STANCE);

  // Clinch
  P.CLINCH = def({
    hipsPos: [0, 0.84, 0],
    hips: [0.12, -0.1, 0], spine: [0.12, 0, 0], chest: [0.15, 0, 0],
    neck: [-0.15, 0.05, 0], head: [-0.1, 0.05, 0],
    handL: [0.1, 1.48, 0.42], handR: [-0.1, 1.48, 0.42],
    elbowL: [0.6, -1, 0], elbowR: [-0.6, -1, 0],
    footL: [0.15, 0.07, 0.1], footR: [-0.15, 0.07, -0.2],
    footRotL: [0, 0, 0], footRotR: [0, -0.3, 0],
  }, P.STANCE);

  P.CLINCH_KNEE = def({
    hipsPos: [0, 0.86, -0.03],
    hips: [-0.05, -0.1, 0],
    handL: [0.1, 1.38, 0.4], handR: [-0.1, 1.38, 0.4],
    footR: [-0.08, 0.55, 0.1], kneeR: [0, 0.6, 1], footRotR: [0.8, 0, 0],
  }, P.CLINCH);

  P.CLINCH_PUNCH_WIND = def({
    hipsPos: [0, 0.8, 0],
    handR: [-0.15, 1.1, 0.2], elbowR: [-0.3, -1, -0.5],
  }, P.CLINCH);

  P.CLINCH_PUNCH_EXT = def({
    hipsPos: [0, 0.86, 0],
    chest: [0.1, 0.25, 0],
    handR: [-0.05, 1.5, 0.4], elbowR: [-0.2, -1, 0.3],
  }, P.CLINCH);

  // Sprawl e quem teve a queda defendida
  P.SPRAWL = def({
    hipsPos: [0, 0.45, -0.35],
    hips: [1.0, -0.2, 0], spine: [0.3, 0, 0], chest: [0.2, 0, 0],
    neck: [-0.5, 0, 0], head: [-0.4, 0, 0],
    handL: [0.2, 0.75, 0.45], handR: [-0.2, 0.75, 0.45],
    elbowL: [1, -0.5, 0], elbowR: [-1, -0.5, 0],
    footL: [0.2, 0.07, -0.95], footR: [-0.2, 0.07, -0.95],
    kneeL: [0.1, -1, 0.2], kneeR: [-0.1, -1, 0.2],
    footRotL: [0.9, 0, 0], footRotR: [0.9, 0, 0],
  }, P.STANCE);

  P.STUFFED = def({
    hipsPos: [0, 0.45, 0.1],
    hips: [0.9, 0, 0], spine: [0.3, 0, 0], chest: [0.2, 0, 0],
    neck: [-0.5, 0, 0], head: [-0.4, 0, 0],
    handL: [0.25, 0.08, 0.5], handR: [-0.25, 0.08, 0.5],
    elbowL: [1, 0, -0.3], elbowR: [-1, 0, -0.3],
    footL: [0.15, 0.07, -0.3], footR: [-0.15, 0.07, -0.35],
    kneeL: [0.1, -1, 0.5], kneeR: [-0.1, -1, 0.5],
    footRotL: [0.9, 0, 0], footRotR: [0.9, 0, 0],
  }, P.STANCE);

  // Solo: por cima (montada) e por baixo
  P.MOUNT_TOP = def({
    hipsPos: [0, 0.5, 0],
    hips: [0.35, 0, 0], spine: [0.2, 0, 0], chest: [0.15, 0, 0],
    neck: [-0.3, 0, 0], head: [-0.25, 0, 0],
    handL: [0.15, 0.9, 0.3], handR: [-0.15, 0.9, 0.3],
    elbowL: [0.6, -1, 0], elbowR: [-0.6, -1, 0],
    footL: [0.32, 0.07, -0.4], footR: [-0.32, 0.07, -0.4],
    kneeL: [0.6, -1, 0.6], kneeR: [-0.6, -1, 0.6],
    footRotL: [1.2, 0, 0], footRotR: [1.2, 0, 0],
  }, P.STANCE);

  P.GNP_L_WIND = def({
    hips: [0.15, 0.15, 0], chest: [0.05, 0.1, 0],
    handL: [0.25, 1.15, 0.05], elbowL: [1, 0.3, -0.5],
  }, P.MOUNT_TOP);

  P.GNP_L_EXT = def({
    hips: [0.55, -0.1, 0], chest: [0.25, -0.1, 0],
    handL: [0.02, 0.25, 0.6], elbowL: [1, 0, 0],
  }, P.MOUNT_TOP);

  P.GNP_R_WIND = def({
    hips: [0.15, -0.15, 0], chest: [0.05, -0.1, 0],
    handR: [-0.25, 1.15, 0.05], elbowR: [-1, 0.3, -0.5],
  }, P.MOUNT_TOP);

  P.GNP_R_EXT = def({
    hips: [0.55, 0.1, 0], chest: [0.25, 0.1, 0],
    handR: [-0.02, 0.25, 0.6], elbowR: [-1, 0, 0],
  }, P.MOUNT_TOP);

  P.MOUNT_BOTTOM = def({
    handL: [0.15, 0.5, -0.5], handR: [-0.15, 0.5, -0.5],
    elbowL: [1, 0, 0], elbowR: [-1, 0, 0],
    footL: [0.2, 0.07, 0.45], footR: [-0.2, 0.07, 0.45],
    kneeL: [0.3, 1, 0.3], kneeR: [-0.3, 1, 0.3],
    head: [0.3, 0, 0],
  }, P.LYING);

  P.MOUNT_BOTTOM_BLOCK = def({
    handL: [0.08, 0.4, -0.98], handR: [-0.08, 0.4, -0.98],
    elbowL: [1, 0.5, 0.3], elbowR: [-1, 0.5, 0.3],
    head: [0.45, 0, 0],
  }, P.MOUNT_BOTTOM);

  P.SUB_TOP_ATK = def({
    hipsPos: [0, 0.42, 0.05],
    hips: [0.8, 0, 0], spine: [0.2, 0, 0], chest: [0.3, 0, 0],
    neck: [-0.2, 0.4, 0], head: [-0.1, 0.4, 0],
    handL: [0.15, 0.25, 0.5], handR: [-0.15, 0.25, 0.5],
    elbowL: [1, 0.5, 0], elbowR: [-1, 0.5, 0],
  }, P.MOUNT_TOP);

  P.SUB_TOP_DEF = def({
    hipsPos: [0, 0.55, -0.02],
    hips: [-0.1, 0, 0], spine: [0, 0, 0], chest: [0.05, 0, 0],
    neck: [-0.1, 0, 0], head: [0, 0, 0.2],
    handL: [0.2, 0.8, 0.15], handR: [-0.2, 0.8, 0.15],
  }, P.MOUNT_TOP);

  P.SUB_BOTTOM_ATK = def({
    hipsPos: [0, 0.2, -0.35],
    hips: [-1.2, 0, 0],
    handL: [0.1, 0.6, -0.4], handR: [-0.1, 0.6, -0.4],
    footL: [0.15, 0.85, -0.25], footR: [-0.15, 0.85, -0.25],
    kneeL: [0.6, 1, 0.2], kneeR: [-0.6, 1, 0.2],
    footRotL: [-1, 0, 0], footRotR: [-1, 0, 0],
  }, P.MOUNT_BOTTOM);

  P.SUB_BOTTOM_DEF = def({
    handL: [0.15, 0.6, -0.6], handR: [-0.15, 0.6, -0.6],
    head: [0.4, 0.3, 0],
  }, P.MOUNT_BOTTOM);

  // Fim de luta
  P.VICTORY = def({
    hipsPos: [0, 0.92, 0],
    hips: [-0.05, -0.1, 0], spine: [-0.05, 0, 0], chest: [-0.1, 0.05, 0],
    neck: [-0.2, 0.05, 0], head: [-0.25, 0, 0],
    handL: [0.3, 2.3, 0.05], handR: [-0.3, 2.3, 0.05],
    elbowL: [1, 0, -0.3], elbowR: [-1, 0, -0.3],
    footL: [0.15, 0.07, 0.08], footR: [-0.15, 0.07, -0.05],
    footRotL: [0, 0, 0], footRotR: [0, 0, 0],
  }, P.STANCE);

  P.VICTORY_B = def({
    hipsPos: [0, 0.86, 0],
    handL: [0.4, 2.1, 0.1], handR: [-0.4, 2.1, 0.1],
  }, P.VICTORY);

  P.DEFEATED = def({
    hipsPos: [0, 0.88, 0],
    hips: [0.15, 0, 0], spine: [0.05, 0, 0], chest: [0.15, 0, 0],
    neck: [0.3, 0, 0], head: [0.25, 0, 0],
    handL: [0.25, 0.85, 0.05], handR: [-0.25, 0.85, 0.05],
    elbowL: [0.5, -0.2, -1], elbowR: [-0.5, -0.2, -1],
    footL: [0.15, 0.07, 0.05], footR: [-0.15, 0.07, -0.05],
    footRotL: [0, 0, 0], footRotR: [0, 0, 0],
  }, P.STANCE);

  /* ---------------- Clipes ---------------- */

  function k(f, p, ease) {
    return { f: f, p: p, ease: ease || 'inOutQuad' };
  }
  function clip(loop, keys) {
    return { loop: loop, len: keys[keys.length - 1].f, keys: keys };
  }
  function hold(p) {
    return clip(false, [k(0, p), k(1, p)]);
  }

  var Clips = (MMA.Clips = {
    idle: hold(P.STANCE),
    block: hold(P.BLOCK),
    tired: hold(P.TIRED),
    dodgeL: clip(false, [k(0, P.DODGE_L, 'outQuad'), k(12, P.DODGE_L), k(20, P.STANCE)]),
    dodgeR: clip(false, [k(0, P.DODGE_R, 'outQuad'), k(12, P.DODGE_R), k(20, P.STANCE)]),
    dodgeB: clip(false, [k(0, P.DODGE_B, 'outQuad'), k(12, P.DODGE_B), k(20, P.STANCE)]),
    hurt: clip(false, [k(0, P.HURT), k(6, P.HURT), k(18, P.STANCE)]),
    hurtBody: clip(false, [k(0, P.HURT_BODY), k(8, P.HURT_BODY), k(18, P.STANCE)]),
    hurtLegs: clip(false, [k(0, P.HURT_LEGS), k(8, P.HURT_LEGS), k(18, P.STANCE)]),
    blockstun: clip(false, [k(0, P.BLOCK), k(12, P.BLOCK)]),
    stagger: clip(true, [k(0, P.STAGGER_A), k(20, P.STAGGER_B), k(40, P.STAGGER_A)]),
    knockdown: clip(false, [k(0, P.HURT), k(14, P.FALL_MID, 'inQuad'), k(28, P.LYING, 'outQuad')]),
    lying: hold(P.LYING),
    getup: clip(false, [k(0, P.LYING), k(15, P.GETUP_MID), k(30, P.STANCE)]),
    ko: clip(false, [k(0, P.HURT), k(12, P.FALL_MID, 'inQuad'), k(26, P.KO_LYING, 'outQuad')]),
    koLying: hold(P.KO_LYING),
    clinch: clip(true, [k(0, P.CLINCH), k(30, def({ hipsPos: [0.03, 0.83, 0] }, P.CLINCH)), k(60, P.CLINCH)]),
    sprawl: clip(false, [k(0, P.STANCE), k(8, P.SPRAWL, 'outQuad'), k(24, P.SPRAWL)]),
    stuffed: clip(false, [k(0, P.SHOOT), k(10, P.STUFFED, 'outQuad'), k(30, P.STUFFED), k(40, P.STANCE)]),
    takedownTop: clip(false, [k(0, P.SHOOT), k(12, def({ hipsPos: [0, 0.7, 0.1], hips: [0.6, 0, 0] }, P.SHOOT)), k(34, P.MOUNT_TOP, 'outQuad')]),
    takedownBottom: clip(false, [k(0, P.HURT), k(12, P.FALL_MID, 'inQuad'), k(26, P.MOUNT_BOTTOM, 'outQuad'), k(34, P.MOUNT_BOTTOM)]),
    pounceTop: clip(false, [k(0, P.STANCE), k(10, P.SHOOT), k(24, P.MOUNT_TOP, 'outQuad')]),
    pounceBottom: clip(false, [k(0, P.LYING), k(24, P.MOUNT_BOTTOM)]),
    groundTop: clip(true, [k(0, P.MOUNT_TOP), k(40, def({ hipsPos: [0, 0.52, 0.02] }, P.MOUNT_TOP)), k(80, P.MOUNT_TOP)]),
    groundBottom: clip(true, [k(0, P.MOUNT_BOTTOM), k(35, def({ handL: [0.18, 0.55, -0.45] }, P.MOUNT_BOTTOM)), k(70, P.MOUNT_BOTTOM)]),
    groundBottomBlock: hold(P.MOUNT_BOTTOM_BLOCK),
    subTopAtk: hold(P.SUB_TOP_ATK),
    subTopDef: hold(P.SUB_TOP_DEF),
    subBottomAtk: hold(P.SUB_BOTTOM_ATK),
    subBottomDef: hold(P.SUB_BOTTOM_DEF),
    standupTop: clip(false, [k(0, P.MOUNT_TOP), k(20, P.STANCE)]),
    victory: clip(true, [k(0, P.VICTORY), k(18, P.VICTORY_B), k(36, P.VICTORY)]),
    defeated: hold(P.DEFEATED),
  });

  /*
   * Clipe de golpe gerado a partir da frame data efetiva:
   *   0 → base; (wind) → startup = CONTATO (ext); startup+active = ext2; total → base.
   */
  var attackCache = {};
  Clips.attack = function (move, startupF, activeF, recoveryF, baseName) {
    var base = P[baseName || 'STANCE'];
    var key = move.id + ':' + startupF + ':' + activeF + ':' + recoveryF + ':' + (baseName || 'STANCE');
    if (attackCache[key]) return attackCache[key];
    var ext = P[move.pose.ext];
    var ext2 = move.pose.ext2 ? P[move.pose.ext2] : ext;
    var keys = [k(0, base)];
    if (move.pose.wind) {
      var wf = Math.max(1, Math.round(startupF * (move.pose.windAt || 0.5)));
      keys.push(k(wf, P[move.pose.wind], 'outQuad'));
    }
    keys.push(k(startupF, ext, 'outQuad'));
    keys.push(k(startupF + activeF, ext2, 'linear'));
    keys.push(k(startupF + activeF + recoveryF, base, 'inOutQuad'));
    var c = clip(false, keys);
    attackCache[key] = c;
    return c;
  };
})(window.MMA);
