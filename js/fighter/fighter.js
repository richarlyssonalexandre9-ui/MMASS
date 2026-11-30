/*
 * Lutador: máquina de estados, movimento, fôlego e animação.
 * Não sabe se é controlado por humano ou IA: recebe um Intent por passo
 *   { move: {x, z} (mundo, |v| <= 1), pressed: Set<Action>, held: Set<Action> }
 * Transições SÓ via setState(). Estados de agarramento (clinch, queda, solo,
 * finalização) são conduzidos por combat/grappling.js, que conhece os dois lutadores.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;
  var F = C.FIGHTER;
  var ST = C.STAMINA;
  var U = MMA.utils;
  var Clips = MMA.Clips;
  var MOVES = MMA.MOVES;

  var STANDING = { IDLE: 1, MOVE: 1, ATTACK: 1, BLOCK: 1, DODGE: 1, HITSTUN: 1, BLOCKSTUN: 1, STAGGER: 1 };
  var GROUNDWORK = { TAKEDOWN: 1, GROUND_TOP: 1, GROUND_BOTTOM: 1, SUB_ATTACK: 1, SUB_DEFEND: 1 };
  var SESSION_STATES = { CLINCH: 1, TAKEDOWN: 1, GROUND_TOP: 1, GROUND_BOTTOM: 1, SUB_ATTACK: 1, SUB_DEFEND: 1 };
  var BUFFERABLE = ['JAB', 'CROSS', 'HOOK', 'UPPERCUT', 'LOW_KICK', 'HIGH_KICK', 'GRAPPLE', 'DODGE'];

  var _v = new THREE.Vector3();

  function newStats() {
    return { thrown: 0, landed: 0, damage: 0, takedowns: 0, tdAttempts: 0, knockdowns: 0, control: 0, subAttempts: 0 };
  }

  function nickname(name) {
    var m = /"([^"]+)"/.exec(name);
    return m ? m[1] : name;
  }

  function Fighter(opts) {
    var def = opts.def;
    this.def = def;
    this.name = def.name;
    this.nick = nickname(def.name);
    this.index = opts.index;
    this.isPlayer = !!opts.isPlayer;
    this.attrs = def.attrs;
    this.controller = opts.controller || null;
    this.match = null;
    this.opponent = null;

    var look = {};
    Object.keys(def.look).forEach(function (k) { look[k] = def.look[k]; });
    look.shortsColor = opts.altColors ? def.look.alt : def.look.shorts;
    this.rig = new MMA.Rig(look);
    if (opts.scene) opts.scene.add(this.rig.root);
    this.animator = new MMA.Animator();

    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.vel = new THREE.Vector3();
    this.knock = new THREE.Vector3();
    this.moveLocal = { x: 0, z: 0 };

    this.health = { head: C.HEALTH_MAX, body: C.HEALTH_MAX, legs: C.HEALTH_MAX };
    this.cap = { head: C.HEALTH_MAX, body: C.HEALTH_MAX, legs: C.HEALTH_MAX }; // teto (dano permanente)
    this.lastHitAt = -99;
    this.stamina = ST.MAX;

    this.state = 'IDLE';
    this.stateTime = 0;
    this.data = {};
    this.attack = null;
    this.action = null; // ação dentro de clinch/solo: { move, t, s, a, r, hasHit }
    this.attackSerial = 0;
    this.buffer = null;
    this.bufferTTL = 0;
    this.blockPressAge = 999;

    this.hitReact = { x: 0, y: 0 };
    this.struggle = 0;
    this.locoPhase = 0;
    this.time = 0;
    this.hurtboxes = [];

    this.roundStats = newStats();
    this.totalStats = newStats();
  }

  /* ---------- Consultas ---------- */

  Fighter.prototype.isStanding = function () { return !!STANDING[this.state]; };
  Fighter.prototype.inSession = function () { return !!SESSION_STATES[this.state]; };
  Fighter.prototype.isGrappling = function () { return !!GROUNDWORK[this.state]; };
  Fighter.prototype.isDown = function () {
    var s = this.state;
    return s === 'KNOCKDOWN' || s === 'KO' || s === 'GROUND_BOTTOM' ||
      ((s === 'SUB_ATTACK' || s === 'SUB_DEFEND' || s === 'TAKEDOWN') && this.data.bottom);
  };
  Fighter.prototype.focusHeight = function () {
    if (this.isDown()) return C.CAMERA.GROUND_TARGET_HEIGHT;
    if (this.isGrappling()) return 0.75;
    return C.CAMERA.TARGET_HEIGHT;
  };

  Fighter.prototype.invulnerable = function () {
    var s = this.state;
    if (s === 'DODGE') return this.stateTime >= C.DODGE.IFRAME_START && this.stateTime <= C.DODGE.IFRAME_END;
    return s === 'GETUP' || s === 'KNOCKDOWN' || s === 'KO' || s === 'TAKEDOWN' || s === 'VICTORY' || s === 'DEFEATED';
  };

  Fighter.prototype.attackPhase = function () {
    var at = this.attack;
    if (this.state !== 'ATTACK' || !at) return null;
    var t = this.stateTime;
    if (t < at.s) return 'startup';
    if (t < at.s + at.a) return 'active';
    return 'recovery';
  };

  Fighter.prototype.forward = function (out) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  };

  Fighter.prototype.distanceTo = function (other) {
    var dx = other.pos.x - this.pos.x;
    var dz = other.pos.z - this.pos.z;
    return Math.sqrt(dx * dx + dz * dz);
  };

  Fighter.prototype.yawTo = function (other) {
    return Math.atan2(other.pos.x - this.pos.x, other.pos.z - this.pos.z);
  };

  Fighter.prototype.isLowStamina = function () { return this.stamina < ST.LOW; };

  /* Frame data efetiva (fôlego baixo deixa mais lento; atributo de velocidade acelera). */
  Fighter.prototype.frames = function (move) {
    var low = this.isLowStamina() ? ST.LOW_STARTUP_MULT : 1;
    var spd = this.attrs.speed;
    return {
      s: Math.max(3, Math.round((move.startupF * low) / spd)),
      a: move.activeF,
      r: Math.max(4, Math.round((move.recoveryF * (low > 1 ? 1.15 : 1)) / spd)),
    };
  };

  Fighter.prototype.spendStamina = function (amount) {
    this.stamina = Math.max(0, this.stamina - amount / this.attrs.cardio);
  };

  /* ---------- Estados ---------- */

  Fighter.prototype.setState = function (name, data) {
    var prev = this.state;
    this.state = name;
    this.stateTime = 0;
    this.data = data || {};
    if (name !== 'ATTACK') this.attack = null;
    if (!SESSION_STATES[name]) this.action = null;
    this._enterAnim(name, prev);
    MMA.events.emit('fighter:state', { fighter: this, state: name, prev: prev });
  };

  Fighter.prototype._enterAnim = function (name) {
    var an = this.animator;
    var d = this.data;
    switch (name) {
      case 'IDLE':
      case 'MOVE':
        an.play(this.isLowStamina() ? Clips.tired : Clips.idle, { blend: 6 });
        break;
      case 'BLOCK':
        an.play(Clips.block, { blend: 4 });
        break;
      case 'DODGE':
        an.play(d.kind === 'L' ? Clips.dodgeL : d.kind === 'R' ? Clips.dodgeR : Clips.dodgeB, { blend: 3, restart: true });
        break;
      case 'HITSTUN': {
        var c = d.region === 'body' ? Clips.hurtBody : d.region === 'legs' ? Clips.hurtLegs : Clips.hurt;
        an.play(c, { blend: 2, restart: true, speed: c.len / Math.max(6, d.frames) });
        break;
      }
      case 'BLOCKSTUN':
        an.play(Clips.blockstun, { blend: 2, restart: true });
        break;
      case 'STAGGER':
        an.play(Clips.stagger, { blend: 4, restart: true });
        break;
      case 'KNOCKDOWN':
        an.play(Clips.knockdown, { blend: 3, restart: true });
        break;
      case 'GETUP':
        an.play(d.fromTop ? Clips.standupTop : Clips.getup, { blend: 4, restart: true, speed: d.speed || 1 });
        break;
      case 'KO':
        an.play(d.alreadyDown ? Clips.koLying : Clips.ko, { blend: d.alreadyDown ? 10 : 3, restart: true });
        break;
      case 'CLINCH':
        an.play(Clips.clinch, { blend: 6 });
        break;
      case 'TAKEDOWN':
        an.play(Clips[d.clip], { blend: 3, restart: true });
        break;
      case 'GROUND_TOP':
        an.play(Clips.groundTop, { blend: 6 });
        break;
      case 'GROUND_BOTTOM':
        an.play(Clips.groundBottom, { blend: 6 });
        break;
      case 'SUB_ATTACK':
        an.play(d.bottom ? Clips.subBottomAtk : Clips.subTopAtk, { blend: 8 });
        break;
      case 'SUB_DEFEND':
        an.play(d.bottom ? Clips.subBottomDef : Clips.subTopDef, { blend: 8 });
        break;
      case 'SPRAWL':
        an.play(d.role === 'stuffed' ? Clips.stuffed : Clips.sprawl, { blend: 3, restart: true });
        break;
      case 'VICTORY':
        an.play(Clips.victory, { blend: 10 });
        break;
      case 'DEFEATED':
        an.play(Clips.defeated, { blend: 10 });
        break;
      default:
        break;
    }
  };

  /* Volta ao estado neutro no início de cada round. */
  Fighter.prototype.reset = function (x, z, yaw) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.vel.set(0, 0, 0);
    this.knock.set(0, 0, 0);
    this.buffer = null;
    this.bufferTTL = 0;
    this.hitReact.x = this.hitReact.y = 0;
    this.struggle = 0;
    this.setState('IDLE');
    this.animator.play(Clips.idle, { blend: 0, restart: true });
    this.animate(0);
  };

  /* ---------- Buffer de input ---------- */

  Fighter.prototype.collectBuffer = function (intent) {
    this.blockPressAge++;
    if (intent.pressed.has('BLOCK')) this.blockPressAge = 0;
    for (var i = 0; i < BUFFERABLE.length; i++) {
      if (intent.pressed.has(BUFFERABLE[i])) {
        this.buffer = BUFFERABLE[i];
        this.bufferTTL = C.INPUT_BUFFER_F;
        return;
      }
    }
    if (this.bufferTTL > 0) {
      this.bufferTTL--;
      if (this.bufferTTL === 0) this.buffer = null;
    }
  };

  Fighter.prototype.takeBuffer = function () {
    var b = this.buffer;
    this.buffer = null;
    this.bufferTTL = 0;
    return b;
  };

  /* ---------- Ações em pé ---------- */

  Fighter.prototype.startAttack = function (moveId) {
    var m = MOVES[moveId];
    var fr = this.frames(m);
    this.spendStamina(m.stamina);
    this.attack = { move: m, s: fr.s, a: fr.a, r: fr.r, hasHit: false, resolved: false, serial: ++this.attackSerial };
    if (m.type === 'grapple') {
      this.roundStats.tdAttempts++;
      this.totalStats.tdAttempts++;
    } else {
      this.roundStats.thrown++;
      this.totalStats.thrown++;
    }
    this.state = 'ATTACK';
    this.stateTime = 0;
    this.data = {};
    this.animator.play(Clips.attack(m, fr.s, fr.a, fr.r, m.base), { blend: 3, restart: true });
    MMA.events.emit('fighter:state', { fighter: this, state: 'ATTACK', prev: null });
  };

  Fighter.prototype.startDodge = function (intent) {
    this.spendStamina(C.DODGE.STAMINA);
    var fx = Math.sin(this.yaw);
    var fz = Math.cos(this.yaw);
    var rx = -fz;
    var rz = fx;
    var fwd = intent.move.x * fx + intent.move.z * fz;
    var side = intent.move.x * rx + intent.move.z * rz;
    var kind = 'B';
    var dx = -fx;
    var dz = -fz;
    if (Math.abs(side) > 0.3 && Math.abs(side) >= Math.abs(fwd) * 0.6) {
      kind = side > 0 ? 'R' : 'L';
      var sgn = side > 0 ? 1 : -1;
      dx = rx * sgn;
      dz = rz * sgn;
    } else if (fwd > 0.3) {
      // esquiva para a frente vira slip lateral (mais seguro do que avançar no golpe)
      kind = this.index === 0 ? 'L' : 'R';
      dx = kind === 'R' ? rx : -rx;
      dz = kind === 'R' ? rz : -rz;
    }
    this.setState('DODGE', { kind: kind, dx: dx, dz: dz });
    MMA.events.emit('dodge', { fighter: this });
  };

  Fighter.prototype.tryStartFromBuffer = function (intent) {
    var act = this.buffer;
    if (!act) return false;
    if (act === 'DODGE') {
      this.takeBuffer();
      if (this.stamina < C.DODGE.STAMINA * 0.5) return false;
      this.startDodge(intent);
      return true;
    }
    var opp = this.opponent;
    if (act === 'GRAPPLE' && opp.state === 'KNOCKDOWN' && opp.stateTime > C.KNOCKDOWN.FALL_F * 0.5 &&
        this.distanceTo(opp) < C.KNOCKDOWN.POUNCE_RANGE) {
      this.takeBuffer();
      MMA.Grappling.pounce(this.match, this, opp);
      return true;
    }
    var moveId = MMA.MOVE_FOR.stand[act];
    if (!moveId) return false;
    this.takeBuffer();
    this.startAttack(moveId);
    return true;
  };

  Fighter.prototype.locomote = function (intent, dt, mult) {
    var fx = Math.sin(this.yaw);
    var fz = Math.cos(this.yaw);
    var rx = -fz;
    var rz = fx;
    var mx = intent ? intent.move.x : 0;
    var mz = intent ? intent.move.z : 0;
    var fwd = mx * fx + mz * fz;
    var side = mx * rx + mz * rz;
    var legs = 1 - F.LEG_SPEED_PENALTY * (1 - this.health.legs / C.HEALTH_MAX);
    var k = mult * legs * (0.9 + 0.1 * this.attrs.speed);
    var vf = fwd * (fwd >= 0 ? F.WALK_SPEED : F.BACK_SPEED) * k;
    var vs = side * F.STRAFE_SPEED * k;
    var tx = fx * vf + rx * vs;
    var tz = fz * vf + rz * vs;
    var a = U.damp(F.ACCEL, dt);
    this.vel.x += (tx - this.vel.x) * a;
    this.vel.z += (tz - this.vel.z) * a;
    this.moveLocal.x = side;
    this.moveLocal.z = fwd;
  };

  /* ---------- Atualização por passo ---------- */

  Fighter.prototype.update = function (intent, dt) {
    this.stateTime++;
    this.time += dt;
    var s = this.state;
    this.moveLocal.x = this.moveLocal.z = 0;

    if (s === 'IDLE' || s === 'MOVE' || s === 'BLOCK') {
      this._updateNeutral(intent, dt);
    } else if (s === 'ATTACK') {
      this._updateAttack(intent, dt);
    } else if (s === 'DODGE') {
      var t = this.stateTime;
      var D = C.DODGE;
      var u = Math.max(0, 1 - t / D.FRAMES);
      var sp = D.SPEED * Math.pow(u, 1.5) * (this.data.kind === 'B' ? 1 : 0.8);
      this.vel.set(this.data.dx * sp, 0, this.data.dz * sp);
      if (t >= D.FRAMES) this.setState('IDLE');
    } else if (s === 'HITSTUN' || s === 'BLOCKSTUN') {
      this._brake(dt);
      if (this.stateTime >= this.data.frames) this.setState('IDLE');
    } else if (s === 'STAGGER') {
      this.locomote(intent, dt, F.STAGGER_SPEED_MULT);
      if (this.stateTime >= C.HITSTUN.STAGGER_F) this.setState('IDLE');
    } else if (s === 'KNOCKDOWN') {
      this._brake(dt);
      if (this.stateTime > C.KNOCKDOWN.FALL_F) {
        if (intent && intent.pressed.has('DODGE')) this.data.downLeft -= C.KNOCKDOWN.MASH_F;
        this.data.downLeft--;
        if (this.data.downLeft <= 0) {
          // o corpo caiu para trás do root: levanta onde está o quadril
          var to = this.forward(_v).multiplyScalar(-0.35).add(this.pos);
          MMA.Arena.clampInside(to, F.RADIUS + C.ARENA.FIGHTER_MARGIN);
          this.setState('GETUP', { fromPos: this.pos.clone(), toPos: to });
        }
      }
    } else if (s === 'GETUP') {
      this._brake(dt);
      var len = this.data.len || C.KNOCKDOWN.GETUP_F;
      if (this.data.toPos) {
        this.pos.lerpVectors(this.data.fromPos, this.data.toPos, U.ease.inOutQuad(Math.min(1, this.stateTime / len)));
      }
      if (this.stateTime >= len) this.setState('IDLE');
    } else if (s === 'SPRAWL') {
      this._brake(dt);
      if (this.stateTime >= this.data.len) this.setState('IDLE');
    } else {
      // KO, VICTORY, DEFEATED e estados de sessão (conduzidos por Grappling)
      if (!SESSION_STATES[s]) this._brake(dt);
    }

    // Recuperação de fôlego e do dano superficial
    this._regen(dt);
    if (this.time - this.lastHitAt > C.RECOVERY.DELAY_SEC && this.state !== 'KO') {
      var rec = C.RECOVERY.RATE * dt;
      this.health.head = Math.min(this.cap.head, this.health.head + rec);
      this.health.body = Math.min(this.cap.body, this.health.body + rec);
    }

    // Sempre de frente para o oponente quando em pé
    if (STANDING[this.state] && this.opponent) {
      var rate = F.TURN_RATE * (this.state === 'ATTACK' ? F.ATTACK_TURN_MULT : 1);
      this.yaw = U.turnTowards(this.yaw, this.yawTo(this.opponent), rate, dt);
    }

    // Integração (estados de sessão posicionam o root por conta própria)
    if (!SESSION_STATES[this.state]) {
      this.pos.x += (this.vel.x + this.knock.x) * dt;
      this.pos.z += (this.vel.z + this.knock.z) * dt;
      var kd = Math.exp(-F.KNOCKBACK_DAMP * dt);
      this.knock.multiplyScalar(kd);
      MMA.Arena.clampInside(this.pos, F.RADIUS + C.ARENA.FIGHTER_MARGIN);
    }
  };

  Fighter.prototype._brake = function (dt) {
    var a = U.damp(F.ACCEL, dt);
    this.vel.x -= this.vel.x * a;
    this.vel.z -= this.vel.z * a;
  };

  Fighter.prototype._updateNeutral = function (intent, dt) {
    if (this.tryStartFromBuffer(intent)) return;
    var blocking = intent && intent.held.has('BLOCK');
    if (blocking && this.state !== 'BLOCK') this.setState('BLOCK');
    else if (!blocking && this.state === 'BLOCK') this.setState('IDLE');
    this.locomote(intent, dt, this.state === 'BLOCK' ? F.BLOCK_SPEED_MULT : 1);
    if (this.state !== 'BLOCK') {
      var moving = this.vel.x * this.vel.x + this.vel.z * this.vel.z > 0.04;
      if (moving && this.state === 'IDLE') this.setState('MOVE');
      else if (!moving && this.state === 'MOVE') this.setState('IDLE');
    }
  };

  Fighter.prototype._updateAttack = function (intent, dt) {
    var at = this.attack;
    var t = this.stateTime;
    var m = at.move;

    if (t <= at.s + at.a) {
      var v = m.lunge / ((at.s + at.a) * C.DT);
      this.vel.set(Math.sin(this.yaw) * v, 0, Math.cos(this.yaw) * v);
    } else {
      this._brake(dt);
    }

    if (t === at.s) MMA.events.emit('attack:swing', { fighter: this, move: m });

    // Queda: tenta resolver em cada frame ativo até conectar
    if (m.type === 'grapple' && !at.resolved && t >= at.s && t < at.s + at.a) {
      if (MMA.Grappling.tryTakedown(this.match, this, this.opponent, 0)) {
        at.resolved = true;
        return;
      }
    }

    // Cancelamento na janela inicial da recuperação (combos de socos)
    if (t >= at.s + at.a && t < at.s + at.a + C.CANCEL_WINDOW_F && this.buffer &&
        m.cancelInto.indexOf(this.buffer) >= 0) {
      this.startAttack(MMA.MOVE_FOR.stand[this.takeBuffer()]);
      return;
    }

    if (t >= at.s + at.a + at.r) {
      if (!at.hasHit && m.type === 'strike') MMA.events.emit('attack:whiff', { fighter: this, move: m });
      this.setState('IDLE');
      this.tryStartFromBuffer(intent);
    }
  };

  Fighter.prototype._regen = function (dt) {
    var r = 0;
    switch (this.state) {
      case 'IDLE': r = ST.REGEN_IDLE; break;
      case 'MOVE': r = ST.REGEN_MOVE; break;
      case 'BLOCK': r = ST.REGEN_BLOCK; break;
      case 'CLINCH': r = ST.REGEN_MOVE * 0.5; break;
      case 'GROUND_TOP': r = this.action ? 0 : ST.REGEN_GROUND_TOP; break;
      case 'GROUND_BOTTOM': r = ST.REGEN_GROUND_BOTTOM; break;
      case 'HITSTUN': case 'BLOCKSTUN': case 'STAGGER': case 'KNOCKDOWN': case 'GETUP': case 'SPRAWL':
        r = ST.REGEN_MOVE * 0.5; break;
      default: r = 0;
    }
    if (r <= 0) return;
    var body = U.lerp(ST.BODY_REGEN_MIN, 1, this.health.body / C.HEALTH_MAX);
    this.stamina = Math.min(ST.MAX, this.stamina + r * body * this.attrs.cardio * dt);
  };

  /* ---------- Animação ---------- */

  Fighter.prototype.animate = function (dt) {
    var s = this.state;
    if ((s === 'IDLE' || s === 'MOVE') && this.animator.blendT >= this.animator.blendDur) {
      this.animator.play(this.isLowStamina() ? Clips.tired : Clips.idle, { blend: 10 });
    }
    var pose = this.animator.update(dt > 0 ? 1 : 0);

    // Balanço da guarda e passos (só em pé e neutro)
    if (s === 'IDLE' || s === 'MOVE' || s === 'BLOCK') {
      var tired = this.isLowStamina() ? 0.4 : 1;
      var bt = this.time * Math.PI * 2 * 1.7 + this.index * 1.3;
      pose.hipsPos.y += Math.sin(bt) * 0.018 * tired;
      pose.handL.y += Math.sin(bt + 1) * 0.01;
      pose.handR.y += Math.sin(bt + 2) * 0.01;

      var speed = Math.sqrt(this.vel.x * this.vel.x + this.vel.z * this.vel.z);
      var amt = U.clamp(speed / F.WALK_SPEED, 0, 1);
      if (amt > 0.05) {
        this.locoPhase += dt * (7 + 6 * amt);
        // direção no espaço local do root: direita do lutador = -X
        var lx = -this.moveLocal.x;
        var lz = this.moveLocal.z;
        var ll = Math.sqrt(lx * lx + lz * lz) || 1;
        lx /= ll;
        lz /= ll;
        var stride = 0.13 * amt;
        var sp = Math.sin(this.locoPhase);
        var cp = Math.cos(this.locoPhase);
        pose.footL.x += lx * stride * sp;
        pose.footL.z += lz * stride * sp;
        pose.footL.y += Math.max(0, cp) * 0.07 * amt;
        pose.footR.x -= lx * stride * sp;
        pose.footR.z -= lz * stride * sp;
        pose.footR.y += Math.max(0, -cp) * 0.07 * amt;
        pose.hipsPos.y -= 0.012 * amt * Math.abs(Math.sin(this.locoPhase * 2));
      }
    }

    // Reação de impacto (cabeça/tronco jogados)
    var hr = this.hitReact;
    if (Math.abs(hr.x) > 0.001 || Math.abs(hr.y) > 0.001) {
      pose.addRot('head', -hr.x * 0.7, hr.y * 0.8, 0);
      pose.addRot('chest', -hr.x * 0.25, hr.y * 0.3, 0);
      pose.addRot('neck', -hr.x * 0.2, hr.y * 0.2, 0);
      var decay = Math.exp(-9 * dt);
      hr.x *= decay;
      hr.y *= decay;
    }

    // Tremor de esforço (finalização/clinch) — cosmético
    if (this.struggle > 0.01) {
      var j = this.struggle * 0.025;
      pose.handL.x += (Math.random() - 0.5) * j;
      pose.handL.y += (Math.random() - 0.5) * j;
      pose.handR.x += (Math.random() - 0.5) * j;
      pose.handR.y += (Math.random() - 0.5) * j;
      pose.hipsPos.x += (Math.random() - 0.5) * j * 0.5;
      this.struggle *= Math.exp(-3 * dt);
    }

    this.rig.setTransform(this.pos, this.yaw);
    this.rig.applyPose(pose);
    this.rig.update(dt);
    MMA.Hitboxes.update(this);
  };

  Fighter.prototype.addHitReact = function (pitch, yaw) {
    this.hitReact.x = U.clamp(this.hitReact.x + pitch, -1.2, 1.2);
    this.hitReact.y = U.clamp(this.hitReact.y + yaw, -1.2, 1.2);
  };

  Fighter.prototype.addStat = function (key, amount) {
    this.roundStats[key] += amount;
    this.totalStats[key] += amount;
  };

  Fighter.prototype.resetRoundStats = function () {
    this.roundStats = newStats();
  };

  Fighter.prototype.dispose = function () {
    this.rig.dispose();
  };

  MMA.Fighter = Fighter;
  MMA.Fighter.newStats = newStats;
})(window.MMA);
