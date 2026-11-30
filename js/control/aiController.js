/*
 * IA por utilidade com atraso de reação. Só "vê" estado observável do
 * oponente (estado, fase do golpe, distância, vida, fôlego) com o atraso da
 * dificuldade — nunca o input bruto do jogador. Gera o mesmo Intent do jogador.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;
  var U = MMA.utils;
  var rng = MMA.rng;
  var MOVES = MMA.MOVES;
  var RING = 64;

  var COMBOS = {
    JAB: [['CROSS'], ['CROSS', 'HOOK'], ['JAB', 'CROSS'], ['LOW_KICK']],
    CROSS: [['HOOK'], ['LOW_KICK']],
    HOOK: [['CROSS']],
  };

  function AIController(level) {
    this.level = level;
    this.cfg = C.AI[level] || C.AI.medium;
    this.intent = { move: { x: 0, z: 0 }, pressed: new Set(), held: new Set() };
    this.delayF = Math.round((this.cfg.reactionMs / 1000) * C.SIM_HZ);
    this.ring = [];
    for (var i = 0; i < RING; i++) this.ring.push({ state: 'IDLE', phase: null, moveId: null, serial: 0, actionWinding: false, actionSerial: 0 });
    this.w = 0;
    this.filled = 0;
    this.decisionTimer = 0;
    this.timer = 0;
    this.mode = 'approach';
    this.strafe = 1;
    this.blockHold = 0;
    this.reacted = -1;
    this.reactedAction = -1;
    this.queue = [];
    this.mashAcc = 0;
    this.alt = false;
    this.actionCounter = 0;
  }

  AIController.prototype._record = function (opp) {
    var r = this.ring[this.w];
    r.state = opp.state;
    r.phase = opp.attackPhase();
    r.moveId = opp.attack ? opp.attack.move.id : null;
    r.serial = opp.attackSerial;
    r.actionWinding = !!(opp.action && opp.action.t < opp.action.s);
    if (opp.action && opp.action.t === 1) this.actionCounter++;
    r.actionSerial = this.actionCounter;
    this.w = (this.w + 1) % RING;
    this.filled = Math.min(RING, this.filled + 1);
  };

  /* Estado do oponente visto `d` frames atrás. */
  AIController.prototype._seen = function (d) {
    d = Math.min(d, this.filled - 1);
    return this.ring[(this.w - 1 - d + RING * 2) % RING];
  };

  AIController.prototype.press = function (a) {
    this.intent.pressed.add(a);
  };

  AIController.prototype.getIntent = function (self, opp, dt) {
    var it = this.intent;
    it.pressed.clear();
    it.held.clear();
    it.move.x = 0;
    it.move.z = 0;
    dt = dt || C.DT;
    if (MMA.params.aiOff) return it;

    this._record(opp);
    var seen = this._seen(this.delayF);

    switch (self.state) {
      case 'IDLE': case 'MOVE': case 'BLOCK': case 'ATTACK': case 'DODGE':
      case 'HITSTUN': case 'BLOCKSTUN': case 'STAGGER':
        this._stand(self, opp, seen);
        break;
      case 'KNOCKDOWN':
        this._mash(dt, this.cfg.mashRate, 'DODGE', 'DODGE');
        break;
      case 'CLINCH':
        this._clinch(self, opp, seen);
        break;
      case 'GROUND_TOP':
        this._groundTop(self, opp);
        break;
      case 'GROUND_BOTTOM':
        this._groundBottom(self, opp, seen, dt);
        break;
      case 'SUB_ATTACK':
        this._mash(dt, this.cfg.subRate, 'JAB', 'CROSS');
        break;
      case 'SUB_DEFEND':
        this._mash(dt, this.cfg.subRate, 'BLOCK', 'DODGE');
        break;
      default:
        break;
    }
    return it;
  };

  /* Aperta botões em ritmo constante, alternando entre a e b. */
  AIController.prototype._mash = function (dt, rate, a, b) {
    this.mashAcc += rate * dt * rng.range(0.7, 1.3);
    if (this.mashAcc >= 1) {
      this.mashAcc -= 1;
      this.press(this.alt ? a : b);
      this.alt = !this.alt;
    }
  };

  AIController.prototype._stand = function (self, opp, seen) {
    var cfg = this.cfg;
    var dist = self.distanceTo(opp);

    // Defesa: reage a golpes que "viu" começarem
    if (seen.state === 'ATTACK' && seen.serial !== this.reacted && seen.moveId) {
      var mv = MOVES[seen.moveId];
      if (mv.type === 'grapple') {
        // leitura de queda é um pouco mais rápida que a de golpes
        var early = this._seen(Math.round(this.delayF * 0.6));
        if (early.state === 'ATTACK' && early.moveId === 'GRAPPLE' && early.serial !== this.reacted) {
          this.reacted = early.serial;
          if (dist < mv.range + 0.6 && rng.chance(cfg.blockChance)) this.press('BLOCK');
        }
      } else if (seen.phase === 'startup') {
        this.reacted = seen.serial;
        if (dist < mv.range + 0.45 && rng.chance(cfg.blockChance)) {
          if (rng.chance(0.75)) this.blockHold = 22 + rng.int(0, 10);
          else this.press('DODGE');
        }
      }
    }

    if (this.blockHold > 0) {
      this.blockHold--;
      this.intent.held.add('BLOCK');
      this._move(self, opp, dist, 'retreat', 0.3);
      return;
    }

    if (self.state === 'ATTACK') {
      // Continua o combo quando a janela de cancelamento está perto
      var at = self.attack;
      if (this.queue.length && self.stateTime >= at.s + at.a - 2) this.press(this.queue.shift());
      return;
    }
    if (self.state !== 'IDLE' && self.state !== 'MOVE' && self.state !== 'BLOCK') return;

    this.decisionTimer--;
    if (this.decisionTimer <= 0) {
      this.queue.length = 0;
      this._decide(self, opp, seen, dist);
      this.decisionTimer = Math.round((cfg.decisionMs / 1000) * C.SIM_HZ * rng.range(0.6, 1.3));
    }
    this._move(self, opp, dist, this.mode, 1);
  };

  AIController.prototype._desired = function () {
    return U.lerp(1.25, 0.95, this.cfg.aggression);
  };

  AIController.prototype._decide = function (self, opp, seen, dist) {
    var cfg = this.cfg;

    if (opp.state === 'KNOCKDOWN') {
      if (dist < C.KNOCKDOWN.POUNCE_RANGE && rng.chance(0.4 + cfg.aggression * 0.6)) this.press('GRAPPLE');
      else this.mode = 'approach';
      return;
    }
    if (opp.state === 'GETUP' || opp.state === 'KO') {
      this.mode = 'hold';
      return;
    }

    // Punir golpe que errou / adversário atordoado
    var vulnerable = (seen.state === 'ATTACK' && seen.phase === 'recovery') || seen.state === 'STAGGER';
    if (vulnerable && dist < MOVES.CROSS.range && rng.chance(cfg.punishChance)) {
      var p = rng.pick(['CROSS', 'HOOK', 'JAB']);
      this.press(p);
      if (rng.chance(cfg.comboChance) && COMBOS[p]) this.queue = rng.pick(COMBOS[p]).slice();
      return;
    }

    if (self.isLowStamina()) {
      this.mode = rng.chance(0.6) ? 'retreat' : 'circle';
      this.strafe = rng.chance(0.5) ? 1 : -1;
      if (rng.chance(0.3)) this.blockHold = 30;
      return;
    }

    if (dist > 1.5) {
      this.mode = 'approach';
      return;
    }

    // Guarda por antecipação na distância de troca (o jab é rápido demais para reagir)
    if (dist < 1.35 && rng.chance(cfg.guardChance)) {
      this.blockHold = 24 + rng.int(0, 30);
      this.strafe = rng.chance(0.5) ? 1 : -1;
      this.mode = rng.chance(0.5) ? 'circle' : 'hold';
      return;
    }

    if (rng.chance(0.2 + cfg.aggression * 0.4)) {
      var st = self.stamina;
      var opts = [];
      var inRange = function (id, minD) {
        return dist <= MOVES[id].range && dist >= (minD || 0);
      };
      if (inRange('JAB')) opts.push({ w: 30, v: 'JAB' });
      if (inRange('CROSS')) opts.push({ w: 20, v: 'CROSS' });
      if (inRange('HOOK')) opts.push({ w: 12, v: 'HOOK' });
      if (inRange('UPPERCUT')) opts.push({ w: 8, v: 'UPPERCUT' });
      if (inRange('LOW_KICK', 0.75)) opts.push({ w: 15, v: 'LOW_KICK' });
      if (inRange('HIGH_KICK', 0.9) && st > 30) opts.push({ w: 8 + cfg.aggression * 6, v: 'HIGH_KICK' });
      if (inRange('GRAPPLE') && st > 30) opts.push({ w: 7 * cfg.grappleBias * self.attrs.grappling, v: 'GRAPPLE' });
      var pick = rng.weighted(opts);
      if (pick) {
        this.press(pick);
        if (COMBOS[pick] && rng.chance(cfg.comboChance)) this.queue = rng.pick(COMBOS[pick]).slice();
        this.mode = 'hold';
        return;
      }
      this.mode = 'approach';
      return;
    }

    this.strafe = rng.chance(0.5) ? 1 : -1;
    this.mode = rng.pick(['circle', 'circle', dist < this._desired() ? 'retreat' : 'approach']);
  };

  AIController.prototype._move = function (self, opp, dist, mode, scale) {
    var fx = opp.pos.x - self.pos.x;
    var fz = opp.pos.z - self.pos.z;
    var fl = Math.sqrt(fx * fx + fz * fz) || 1;
    fx /= fl;
    fz /= fl;
    var rx = -fz;
    var rz = fx;
    var desired = this._desired();
    var fwd = 0;
    var side = 0;
    switch (mode) {
      case 'approach':
        fwd = 1;
        side = this.strafe * 0.2;
        if (dist < desired) this.mode = 'hold';
        break;
      case 'retreat':
        fwd = -1;
        side = this.strafe * 0.4;
        if (dist > desired + 0.6) this.mode = 'circle';
        break;
      case 'circle':
        side = this.strafe;
        fwd = U.clamp((dist - desired) * 1.5, -0.6, 0.6);
        break;
      default:
        fwd = U.clamp((dist - desired) * 1.2, -0.5, 0.5);
    }
    var mx = (fx * fwd + rx * side) * scale;
    var mz = (fz * fwd + rz * side) * scale;

    // Perto da grade: puxa para o centro
    var r = Math.sqrt(self.pos.x * self.pos.x + self.pos.z * self.pos.z);
    var edge = MMA.Arena.APOTHEM - 1.2;
    if (r > edge && r > 0.01) {
      var k = U.clamp((r - edge) / 0.8, 0, 1);
      mx += (-self.pos.x / r) * k;
      mz += (-self.pos.z / r) * k;
      if (mode === 'retreat') this.strafe = -this.strafe * (rng.chance(0.02) ? 1 : -1);
    }
    var len = Math.sqrt(mx * mx + mz * mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    this.intent.move.x = mx;
    this.intent.move.z = mz;
  };

  AIController.prototype._clinch = function (self, opp, seen) {
    var cfg = this.cfg;
    if (seen.actionWinding && seen.actionSerial !== this.reactedAction) {
      this.reactedAction = seen.actionSerial;
      if (rng.chance(cfg.blockChance)) this.blockHold = 14;
    }
    if (this.blockHold > 0) {
      this.blockHold--;
      this.intent.held.add('BLOCK');
    }
    if (self.action) return;
    if (--this.timer > 0) return;
    this.timer = Math.round(rng.range(14, 34) / (0.6 + cfg.aggression));
    var pick = rng.weighted([
      { w: 40, v: 'LOW_KICK' },
      { w: 25, v: 'JAB' },
      { w: 15 * cfg.grappleBias * self.attrs.grappling, v: 'GRAPPLE' },
      { w: self.isLowStamina() ? 40 : 12, v: 'DODGE' },
    ]);
    this.press(pick);
  };

  AIController.prototype._groundTop = function (self, opp) {
    var cfg = this.cfg;
    if (self.action) return;
    if (--this.timer > 0) return;
    this.timer = Math.round(rng.range(16, 36) / (0.6 + cfg.aggression));
    if (self.stamina < 12 && rng.chance(0.5)) {
      this.press('DODGE');
      return;
    }
    var wantsSub = self.stamina > 35 && (opp.health.head < 50 || opp.stamina < 30 || rng.chance(0.12));
    if (wantsSub && rng.chance(0.22 * cfg.grappleBias * self.attrs.grappling)) {
      this.press('GRAPPLE');
      return;
    }
    this.press(this.alt ? 'JAB' : 'CROSS');
    this.alt = !this.alt;
  };

  AIController.prototype._groundBottom = function (self, opp, seen, dt) {
    var cfg = this.cfg;
    if (seen.actionWinding && seen.actionSerial !== this.reactedAction) {
      this.reactedAction = seen.actionSerial;
      if (rng.chance(cfg.blockChance)) this.blockHold = 16;
    }
    if (this.blockHold > 0) {
      this.blockHold--;
      this.intent.held.add('BLOCK');
    }
    this._mash(dt, cfg.mashRate, 'DODGE', 'DODGE');
    if (self.stamina > 45 && rng.chance(0.0025 * cfg.grappleBias * self.attrs.grappling)) this.press('GRAPPLE');
  };

  MMA.AIController = AIController;
})(window.MMA);
