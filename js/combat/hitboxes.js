/*
 * Hitboxes (ataque) e hurtboxes (defesa) como esferas presas a juntas do rig.
 * As posições são recalculadas a cada passo, depois de aplicar a pose.
 */
(function (MMA) {
  'use strict';

  var HURT = [
    { point: 'head', r: 0.14, region: 'head' },
    { point: 'chest', r: 0.2, region: 'body' },
    { point: 'belly', r: 0.17, region: 'body' },
    { point: 'thighL', r: 0.11, region: 'legs' },
    { point: 'thighR', r: 0.11, region: 'legs' },
    { point: 'shinMidL', r: 0.09, region: 'legs' },
    { point: 'shinMidR', r: 0.09, region: 'legs' },
  ];

  var _p = new THREE.Vector3();

  var Hitboxes = (MMA.Hitboxes = {
    HURT: HURT,

    update: function (fighter) {
      var list = fighter.hurtboxes;
      if (list.length !== HURT.length) {
        list.length = 0;
        for (var i = 0; i < HURT.length; i++) {
          list.push({ pos: new THREE.Vector3(), r: HURT[i].r, region: HURT[i].region });
        }
      }
      for (var j = 0; j < HURT.length; j++) fighter.rig.point(HURT[j].point, list[j].pos);
    },

    attackPoint: function (fighter, move, out) {
      return fighter.rig.point(move.limb, out);
    },

    /*
     * Testa o golpe em pé de `att` contra `def`. Retorna a hurtbox atingida
     * (a mais próxima) ou null. O ponto de contato vai em `outPoint`.
     */
    testStrike: function (att, def, outPoint) {
      var at = att.attack;
      if (!at || at.hasHit || at.move.type !== 'strike') return null;
      if (att.attackPhase() !== 'active') return null;
      Hitboxes.attackPoint(att, at.move, _p);
      var best = null;
      var bestD = Infinity;
      var boxes = def.hurtboxes;
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        var d = b.pos.distanceTo(_p);
        if (d <= b.r + at.move.hitR && d < bestD) {
          best = b;
          bestD = d;
        }
      }
      if (best && outPoint) outPoint.copy(_p).lerp(best.pos, 0.5);
      return best;
    },
  });
})(window.MMA);
