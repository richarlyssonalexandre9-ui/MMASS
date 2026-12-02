/*
 * Resolução de golpes: guarda, contra-ataque, dano por área, knockdown,
 * atordoamento, hitstun e nocaute. Emite 'hit' para HUD/áudio/câmera.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;
  var U = MMA.utils;

  var _pA = new THREE.Vector3();
  var _pB = new THREE.Vector3();
  var _d = new THREE.Vector3();

  var Combat = (MMA.Combat = {});

  /* Golpe veio da frente de quem defende? */
  Combat.isFrontal = function (def, att) {
    var yawToAtt = def.yawTo(att);
    return Math.abs(U.wrapAngle(yawToAtt - def.yaw)) <= C.BLOCK.FRONT_ANGLE;
  };

  /* Checa os golpes em pé dos dois lados ANTES de resolver: permite trocação simultânea. */
  Combat.checkStanding = function (match) {
    var a = match.f1;
    var b = match.f2;
    var hitA = !b.invulnerable() && b.isStanding() ? MMA.Hitboxes.testStrike(a, b, _pA) : null;
    var hitB = !a.invulnerable() && a.isStanding() ? MMA.Hitboxes.testStrike(b, a, _pB) : null;
    var moveA = hitA ? a.attack.move : null;
    var moveB = hitB ? b.attack.move : null;
    var stateA = { state: a.state, phase: a.attackPhase(), dodgeT: a.stateTime };
    var stateB = { state: b.state, phase: b.attackPhase(), dodgeT: b.stateTime };
    if (hitA) Combat.resolveStrike(match, a, b, moveA, _pA, stateB);
    if (hitB) Combat.resolveStrike(match, b, a, moveB, _pB, stateA);
  };

  function wasCounter(prev) {
    if (prev.state === 'ATTACK') return prev.phase === 'startup' || prev.phase === 'recovery';
    if (prev.state === 'DODGE') return prev.dodgeT > C.DODGE.IFRAME_END;
    return false;
  }

  /* Parte do dano é permanente (baixa o teto); o resto se recupera com o tempo. */
  Combat.applyDamage = function (def, region, dmg) {
    def.health[region] = Math.max(0, def.health[region] - dmg);
    var perm = C.RECOVERY.PERMANENT[region];
    def.cap[region] = Math.max(def.health[region], def.cap[region] - dmg * perm);
    def.lastHitAt = def.time;
  };

  Combat.resolveStrike = function (match, att, def, move, point, defPrev) {
    if (att.attack) att.attack.hasHit = true;
    var blocking = (defPrev.state === 'BLOCK' || defPrev.state === 'BLOCKSTUN') && Combat.isFrontal(def, att);
    var counter = !blocking && wasCounter(defPrev);
    var dmg = move.damage * att.attrs.power * (att.isLowStamina() ? C.STAMINA.LOW_DAMAGE_MULT : 1);
    if (counter) dmg *= C.COUNTER.MULT;
    var region = move.target;

    _d.subVectors(def.pos, att.pos);
    _d.y = 0;
    if (_d.lengthSq() < 1e-6) att.forward(_d);
    _d.normalize();

    if (blocking) {
      var red = region === 'legs' ? C.BLOCK.LOW_KICK_REDUCTION : C.BLOCK.REDUCTION;
      dmg *= 1 - red;
      def.spendStamina(move.stamina * C.BLOCK.STAMINA_FACTOR);
      Combat.applyDamage(def, region, dmg);
      def.knock.addScaledVector(_d, move.knockback * 0.6);
      if (def.health.head <= 0) {
        match.finishByKO(att, def, 'KO');
      } else {
        def.setState('BLOCKSTUN', { frames: Math.round(C.HITSTUN.BLOCK_BASE + move.damage * C.HITSTUN.BLOCK_PER_DAMAGE) });
        match.hitstop(C.HITSTOP.BLOCKED);
      }
      MMA.events.emit('hit', { match: match, attacker: att, defender: def, move: move, damage: dmg, blocked: true, counter: false, region: region, point: point });
      return;
    }

    Combat.applyDamage(def, region, dmg);
    if (region === 'body') def.spendStamina(dmg * C.STAMINA.BODY_HIT_DRAIN);
    att.addStat('landed', 1);
    att.addStat('damage', dmg);

    var strength = U.clamp(dmg / 8, 0.25, 1.3);
    var side = move.limb && move.limb.charAt(move.limb.length - 1) === 'L' ? -1 : 1;
    if (region === 'head') {
      var lateral = move.id === 'HOOK' || move.id === 'HIGH_KICK' ? 0.9 : 0.15;
      def.addHitReact(strength * (move.id === 'UPPERCUT' ? -0.6 : 1), side * strength * lateral);
    } else if (region === 'body') {
      def.addHitReact(-strength * 0.4, 0);
    } else {
      def.addHitReact(strength * 0.15, 0);
    }
    def.knock.addScaledVector(_d, move.knockback * (counter ? 1.3 : 1));
    def.rig.flash(0.35 + strength * 0.3);

    var kd = false;
    var KDC = C.COUNTER;
    if (def.health.head <= 0) {
      match.finishByKO(att, def, 'KO');
    } else {
      if (region === 'head' && def.health.head < KDC.KD_HEAD && (counter || move.id === 'HIGH_KICK')) {
        kd = MMA.rng.chance(KDC.KD_CHANCE + (dmg >= KDC.KD_HEAVY_DAMAGE ? KDC.KD_HEAVY_BONUS : 0));
      } else if (region === 'legs' && def.health.legs <= 0) {
        kd = MMA.rng.chance(0.5);
      } else if (region === 'body' && def.health.body <= 0) {
        kd = MMA.rng.chance(0.4);
      }
      if (kd) {
        Combat.knockdown(match, att, def);
      } else if (counter && dmg >= KDC.STAGGER_MIN_DAMAGE) {
        def.setState('STAGGER');
      } else {
        def.setState('HITSTUN', { frames: Math.round(C.HITSTUN.BASE + dmg * C.HITSTUN.PER_DAMAGE), region: region });
      }
      match.hitstop(counter ? C.HITSTOP.COUNTER : C.HITSTOP.NORMAL);
    }

    MMA.events.emit('hit', { match: match, attacker: att, defender: def, move: move, damage: dmg, blocked: false, counter: counter, region: region, point: point, knockdown: kd });
  };

  Combat.knockdown = function (match, att, def) {
    def.setState('KNOCKDOWN', { downLeft: C.KNOCKDOWN.DOWN_F });
    att.addStat('knockdowns', 1);
    MMA.events.emit('knockdown', { match: match, attacker: att, defender: def });
  };

  /*
   * Golpe "garantido" (clinch e solo): sem hitbox, só checa a defesa.
   * opts: { blocking: bool, blockReduction: 0..1, alreadyDown: bool }
   */
  Combat.resolveDirect = function (match, att, def, move, opts) {
    var dmg = move.damage * att.attrs.power * (att.isLowStamina() ? C.STAMINA.LOW_DAMAGE_MULT : 1);
    var blocked = !!opts.blocking;
    if (blocked) dmg *= 1 - opts.blockReduction;
    var region = move.target;
    Combat.applyDamage(def, region, dmg);
    if (region === 'body') def.spendStamina(dmg * C.STAMINA.BODY_HIT_DRAIN);
    if (!blocked) {
      att.addStat('landed', 1);
      att.addStat('damage', dmg);
    }
    var strength = U.clamp(dmg / 8, 0.2, 1);
    def.addHitReact(blocked ? strength * 0.3 : strength * 0.8, (MMA.rng.next() - 0.5) * strength);
    if (!blocked) def.rig.flash(0.3 + strength * 0.3);
    def.rig.point(region === 'body' ? 'belly' : 'head', _pA);
    match.hitstop(blocked ? C.HITSTOP.BLOCKED : C.HITSTOP.NORMAL);
    MMA.events.emit('hit', { match: match, attacker: att, defender: def, move: move, damage: dmg, blocked: blocked, counter: false, region: region, point: _pA, direct: true });
    if (def.health.head <= 0) {
      match.finishByKO(att, def, 'KO', opts.alreadyDown);
      return 'ko';
    }
    return blocked ? 'blocked' : 'hit';
  };
})(window.MMA);
