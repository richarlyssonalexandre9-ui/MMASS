/*
 * Agarramento: queda, sprawl, clinch, solo (ground and pound, escape) e
 * minigame de finalização. Uma "sessão" (match.session) conduz os dois
 * lutadores ao mesmo tempo enquanto estão presos um ao outro.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;
  var GC = C.GRAPPLE;
  var U = MMA.utils;
  var Clips = MMA.Clips;
  var MOVES = MMA.MOVES;

  var _F = new THREE.Vector3();
  var _m = new THREE.Vector3();

  var G = (MMA.Grappling = {});

  /* ---------- Ações dentro da sessão (golpes no clinch e no solo) ---------- */

  function startAction(f, moveId) {
    var m = MOVES[moveId];
    var fr = f.frames(m);
    f.spendStamina(m.stamina);
    f.action = { move: m, t: 0, s: fr.s, a: fr.a, r: fr.r };
    f.addStat('thrown', 1);
    f.animator.play(Clips.attack(m, fr.s, fr.a, fr.r, m.base), { blend: 3, restart: true });
  }

  /* Avança a ação: retorna 'contact' no frame de contato, 'done' ao terminar. */
  function tickAction(f, loopClip) {
    var a = f.action;
    a.t++;
    if (a.t === a.s) {
      MMA.events.emit('attack:swing', { fighter: f, move: a.move });
      return 'contact';
    }
    if (a.t >= a.s + a.a + a.r) {
      f.action = null;
      f.animator.play(loopClip, { blend: 6 });
      return 'done';
    }
    return null;
  }

  function intentOf(match, f, intents) {
    return f === match.f1 ? intents[0] : intents[1];
  }

  /* ---------- Queda / sprawl ---------- */

  G.tryTakedown = function (match, att, def, bonus) {
    if (def.invulnerable() || !def.isStanding()) return false;
    if (att.distanceTo(def) > GC.RANGE + 0.1) return false;
    if (Math.abs(U.wrapAngle(att.yawTo(def) - att.yaw)) > GC.FACING_ANGLE) return false;

    if (def.blockPressAge <= GC.SPRAWL_WINDOW_F) {
      G.sprawl(match, def, att);
      return true;
    }
    var recovering = def.attackPhase() === 'recovery' || def.state === 'HITSTUN' || def.state === 'STAGGER';
    var chance = GC.BASE_CHANCE + (att.stamina - def.stamina) / 200 + (recovering ? GC.RECOVERY_BONUS : 0) + (bonus || 0);
    chance *= att.attrs.grappling / def.attrs.grappling;
    chance = U.clamp(chance, 0.05, 0.95);
    if (MMA.rng.chance(chance)) G.startTakedown(match, att, def, false);
    else G.startClinch(match, att, def);
    return true;
  };

  G.sprawl = function (match, sprawler, stuffed) {
    match.session = null;
    sprawler.setState('SPRAWL', { role: 'sprawler', len: GC.SPRAWL_F });
    stuffed.setState('SPRAWL', { role: 'stuffed', len: GC.STUFFED_F });
    stuffed.spendStamina(GC.STUFFED_STAMINA);
    MMA.events.emit('sprawl', { match: match, sprawler: sprawler, stuffed: stuffed });
  };

  /* ---------- Clinch ---------- */

  G.startClinch = function (match, a, b) {
    match.session = { type: 'clinch', a: a, b: b, t: 0 };
    a.setState('CLINCH');
    b.setState('CLINCH');
    placeClinch(a, b);
    MMA.events.emit('clinch', { match: match, a: a, b: b });
  };

  function placeClinch(a, b) {
    _m.addVectors(a.pos, b.pos).multiplyScalar(0.5);
    MMA.Arena.clampInside(_m, GC.CLINCH_DIST + C.FIGHTER.RADIUS);
    _F.subVectors(b.pos, a.pos);
    _F.y = 0;
    if (_F.lengthSq() < 1e-6) a.forward(_F);
    _F.normalize();
    a.pos.copy(_m).addScaledVector(_F, -GC.CLINCH_DIST / 2);
    b.pos.copy(_m).addScaledVector(_F, GC.CLINCH_DIST / 2);
    a.yaw = Math.atan2(_F.x, _F.z);
    b.yaw = a.yaw + Math.PI;
  }

  G.breakClinch = function (match) {
    var s = match.session;
    if (!s || s.type !== 'clinch') return;
    match.session = null;
    _F.subVectors(s.b.pos, s.a.pos).setY(0).normalize();
    s.a.setState('IDLE');
    s.b.setState('IDLE');
    s.a.knock.addScaledVector(_F, -2.2);
    s.b.knock.addScaledVector(_F, 2.2);
    MMA.events.emit('clinch:break', { match: match });
  };

  function updateClinch(match, s, intents) {
    s.t++;
    var pair = [[s.a, s.b], [s.b, s.a]];
    for (var i = 0; i < 2; i++) {
      var f = pair[i][0];
      var o = pair[i][1];
      if (match.session !== s) return;
      if (f.action) {
        if (tickAction(f, Clips.clinch) === 'contact') {
          var oi = intentOf(match, o, intents);
          MMA.Combat.resolveDirect(match, f, o, f.action.move, {
            blocking: oi.held.has('BLOCK') && !o.action,
            blockReduction: GC.CLINCH_BLOCK_REDUCTION,
          });
          o.struggle = 0.6;
        }
        continue;
      }
      var b = f.buffer;
      if (!b) continue;
      if (MMA.MOVE_FOR.clinch[b]) {
        f.takeBuffer();
        startAction(f, MMA.MOVE_FOR.clinch[b]);
      } else if (b === 'GRAPPLE') {
        f.takeBuffer();
        f.addStat('tdAttempts', 1);
        clinchTakedown(match, f, o);
      } else if (b === 'DODGE') {
        f.takeBuffer();
        G.breakClinch(match);
      }
    }
    if (match.session === s) {
      placeClinch(s.a, s.b);
      if (s.t > GC.CLINCH_MAX_F) G.breakClinch(match);
    }
  }

  function clinchTakedown(match, att, def) {
    att.spendStamina(MOVES.GRAPPLE.stamina * 0.6);
    if (def.blockPressAge <= GC.SPRAWL_WINDOW_F) {
      G.sprawl(match, def, att);
      return;
    }
    var chance = GC.BASE_CHANCE + GC.CLINCH_BONUS + (att.stamina - def.stamina) / 200;
    chance *= att.attrs.grappling / def.attrs.grappling;
    if (MMA.rng.chance(U.clamp(chance, 0.05, 0.95))) G.startTakedown(match, att, def, false);
    else att.struggle = 1;
  }

  /* ---------- Queda (transição para o solo) ---------- */

  G.pounce = function (match, att, def) {
    G.startTakedown(match, att, def, true);
  };

  G.startTakedown = function (match, top, bottom, pounce) {
    var F = new THREE.Vector3();
    if (pounce) {
      bottom.forward(F);
    } else {
      F.subVectors(top.pos, bottom.pos);
      F.y = 0;
      if (F.lengthSq() < 1e-6) bottom.forward(F);
      F.normalize();
    }
    var bottomEnd = bottom.pos.clone();
    if (!pounce) bottomEnd.addScaledVector(F, -0.3);
    // o corpo deitado se estende para trás (-F): garante folga até a grade
    var center = bottomEnd.clone().addScaledVector(F, -0.45);
    MMA.Arena.clampInside(center, C.ARENA.GROUND_MARGIN);
    bottomEnd.copy(center).addScaledVector(F, 0.45);
    var topEnd = bottomEnd.clone().addScaledVector(F, -GC.TOP_OFFSET);
    var bottomYaw = Math.atan2(F.x, F.z);

    match.session = {
      type: 'takedown', top: top, bottom: bottom, t: 0,
      len: pounce ? GC.POUNCE_F : GC.TAKEDOWN_F,
      F: F,
      topStart: top.pos.clone(), topEnd: topEnd, topYaw0: top.yaw,
      bottomStart: bottom.pos.clone(), bottomEnd: bottomEnd, bottomYaw0: bottom.yaw,
      topYaw: bottomYaw + Math.PI, bottomYaw: bottomYaw,
      pounce: pounce,
    };
    top.setState('TAKEDOWN', { clip: pounce ? 'pounceTop' : 'takedownTop', top: true });
    bottom.setState('TAKEDOWN', { clip: pounce ? 'pounceBottom' : 'takedownBottom', bottom: true });
    if (!pounce) top.addStat('takedowns', 1);
    MMA.events.emit('takedown', { match: match, top: top, bottom: bottom, pounce: pounce });
  };

  function lerpAngle(a, b, t) {
    return a + U.wrapAngle(b - a) * t;
  }

  function updateTakedown(match, s) {
    s.t++;
    var u = U.ease.inOutQuad(Math.min(1, s.t / s.len));
    var ub = U.ease.outQuad(Math.min(1, s.t / (s.len * 0.75)));
    s.top.pos.lerpVectors(s.topStart, s.topEnd, u);
    s.bottom.pos.lerpVectors(s.bottomStart, s.bottomEnd, ub);
    s.top.yaw = lerpAngle(s.topYaw0, s.topYaw, Math.min(1, u * 2));
    s.bottom.yaw = lerpAngle(s.bottomYaw0, s.bottomYaw, Math.min(1, ub * 2));
    if (s.t === Math.round(s.len * 0.75) && !s.pounce) MMA.events.emit('slam', { match: match, fighter: s.bottom });
    if (s.t >= s.len) G.startGround(match, s.top, s.bottom, s.F);
  }

  /* ---------- Solo ---------- */

  G.startGround = function (match, top, bottom, F) {
    match.session = { type: 'ground', top: top, bottom: bottom, t: 0, escape: 0, idle: 0, tkoHits: [], F: F };
    top.yaw = Math.atan2(F.x, F.z) + Math.PI;
    bottom.yaw = Math.atan2(F.x, F.z);
    top.setState('GROUND_TOP', { top: true });
    bottom.setState('GROUND_BOTTOM', { bottom: true });
  };

  function updateGround(match, s, intents) {
    var top = s.top;
    var bot = s.bottom;
    var iBot = intentOf(match, bot, intents);
    s.t++;
    s.idle++;
    top.addStat('control', C.DT);

    var blocking = iBot.held.has('BLOCK');
    bot.animator.play(blocking ? Clips.groundBottomBlock : Clips.groundBottom, { blend: 5 });

    // Por cima
    if (top.action) {
      if (tickAction(top, Clips.groundTop) === 'contact') {
        var r = MMA.Combat.resolveDirect(match, top, bot, top.action.move, {
          blocking: blocking,
          blockReduction: GC.GROUND_BLOCK_REDUCTION,
          alreadyDown: true,
        });
        if (r === 'ko' || match.session !== s) return;
        s.idle = 0;
        if (r === 'hit') {
          s.escape = Math.max(0, s.escape - GC.GNP_ESCAPE_PENALTY);
          s.tkoHits.push(match.clock);
          checkTKO(match, s);
          if (match.session !== s) return;
        }
      }
    } else if (top.buffer) {
      var b = top.takeBuffer();
      if (MMA.MOVE_FOR.groundTop[b]) {
        startAction(top, MMA.MOVE_FOR.groundTop[b]);
      } else if (b === 'GRAPPLE' && top.stamina >= GC.SUB_COST * 0.5) {
        G.startSub(match, top, bot, false);
        return;
      } else if (b === 'DODGE') {
        G.standUp(match, 'disengage');
        return;
      }
    }

    // Por baixo
    if (iBot.pressed.has('DODGE')) {
      s.escape += GC.ESCAPE_PER_PRESS * bot.attrs.grappling * (0.5 + 0.5 * bot.stamina / C.STAMINA.MAX);
      bot.struggle = 1;
    }
    s.escape = Math.max(0, s.escape - GC.ESCAPE_DECAY * C.DT);
    if (s.escape >= 100) {
      MMA.events.emit('escape', { match: match, fighter: bot });
      G.standUp(match, 'escape');
      return;
    }
    if (iBot.pressed.has('GRAPPLE') && bot.stamina >= GC.SUB_COST * 0.5) {
      G.startSub(match, bot, top, true);
      return;
    }

    if (s.idle > GC.GROUND_IDLE_STANDUP_SEC * C.SIM_HZ) G.standUp(match, 'referee');
  }

  function checkTKO(match, s) {
    var M = C.MATCH;
    var since = match.clock - M.TKO_WINDOW_SEC;
    while (s.tkoHits.length && s.tkoHits[0] < since) s.tkoHits.shift();
    if (s.bottom.health.head < M.TKO_HEAD && s.tkoHits.length >= M.TKO_HITS) {
      match.finishByKO(s.top, s.bottom, 'TKO', true);
    }
  }

  /* ---------- Finalização (minigame de alternância) ---------- */

  G.startSub = function (match, att, def, fromBottom) {
    var ground = match.session;
    att.spendStamina(GC.SUB_COST);
    att.addStat('subAttempts', 1);
    match.session = {
      type: 'sub', att: att, def: def, fromBottom: fromBottom,
      meter: fromBottom ? GC.SUB_START_BOTTOM : GC.SUB_START,
      t: 0, lastAtk: null, lastDef: null,
      top: ground.top, bottom: ground.bottom, F: ground.F,
      name: fromBottom ? MMA.STR.subs.bottom : MMA.STR.subs.top,
    };
    att.action = null;
    def.action = null;
    att.setState('SUB_ATTACK', { bottom: fromBottom });
    def.setState('SUB_DEFEND', { bottom: !fromBottom });
    MMA.events.emit('sub:start', { match: match, attacker: att, defender: def, name: match.session.name });
  };

  function updateSub(match, s, intents) {
    var att = s.att;
    var def = s.def;
    var ia = intentOf(match, att, intents);
    var id = intentOf(match, def, intents);
    s.t++;

    var af = (0.5 + 0.5 * att.stamina / C.STAMINA.MAX) * att.attrs.grappling;
    var df = (0.5 + 0.5 * def.stamina / C.STAMINA.MAX) * def.attrs.grappling * (0.7 + 0.3 * def.health.head / C.HEALTH_MAX);

    ['JAB', 'CROSS'].forEach(function (a) {
      if (!ia.pressed.has(a)) return;
      s.meter += GC.SUB_ATK_PER_PRESS * (a !== s.lastAtk ? 1 : GC.SUB_REPEAT_FACTOR) * af;
      s.lastAtk = a;
      att.spendStamina(GC.SUB_PRESS_STAMINA);
      att.struggle = 1;
    });
    ['BLOCK', 'DODGE'].forEach(function (a) {
      if (!id.pressed.has(a)) return;
      s.meter -= GC.SUB_DEF_PER_PRESS * (a !== s.lastDef ? 1 : GC.SUB_REPEAT_FACTOR) * df;
      s.lastDef = a;
      def.spendStamina(GC.SUB_PRESS_STAMINA);
      def.struggle = 1;
    });
    s.meter -= GC.SUB_DRIFT * C.DT;
    s.meter = U.clamp(s.meter, 0, 100);

    if (s.meter >= 100) {
      match.finishBySub(att, def, s.name);
    } else if (s.meter <= 0 || s.t > GC.SUB_MAX_SEC * C.SIM_HZ) {
      att.spendStamina(GC.SUB_ESCAPE_STAMINA);
      MMA.events.emit('sub:escape', { match: match, attacker: att, defender: def });
      G.standUp(match, 'subEscape');
    }
  }

  /* ---------- Levantar (escape, árbitro, desistência de quem está por cima) ---------- */

  G.standUp = function (match, reason) {
    var s = match.session;
    if (!s) return;
    var top = s.top;
    var bot = s.bottom;
    var F = s.F;
    match.session = null;

    var bottomNew = bot.pos.clone().addScaledVector(F, -0.35);
    var topNew = bottomNew.clone().addScaledVector(F, 1.2);
    var margin = C.FIGHTER.RADIUS + C.ARENA.FIGHTER_MARGIN;
    MMA.Arena.clampInside(bottomNew, margin);
    MMA.Arena.clampInside(topNew, margin);

    top.setState('GETUP', { fromTop: true, len: GC.STANDUP_TOP_F, fromPos: top.pos.clone(), toPos: topNew });
    bot.setState('GETUP', { len: C.KNOCKDOWN.GETUP_F, fromPos: bot.pos.clone(), toPos: bottomNew });
    MMA.events.emit('standup', { match: match, reason: reason });
  };

  /* Encerra qualquer sessão sem transição (fim de round/luta). */
  G.clear = function (match) {
    match.session = null;
  };

  G.update = function (match, intents) {
    var s = match.session;
    if (!s) return;
    if (s.type === 'clinch') updateClinch(match, s, intents);
    else if (s.type === 'takedown') updateTakedown(match, s);
    else if (s.type === 'ground') updateGround(match, s, intents);
    else if (s.type === 'sub') updateSub(match, s, intents);
  };
})(window.MMA);
