/*
 * Partida: rounds, cronômetro, intervalo, pontuação dos juízes e condições de
 * vitória (KO, TKO, finalização, decisão). Conduz o passo de simulação:
 *   intents → buffer → sessão de agarramento → fighters → colisão → animação → golpes.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;
  var M = C.MATCH;
  var U = MMA.utils;
  var STR = MMA.STR;
  var EMPTY = { move: { x: 0, z: 0 }, pressed: new Set(), held: new Set() };

  function Match(opts) {
    this.demo = !!opts.demo;
    this.opts = opts;
    this.difficulty = opts.difficulty || 'medium';
    this.roundSec = opts.roundSec || M.ROUND_SEC;
    this.scene = opts.scene;

    var sameLook = opts.p1.id === opts.p2.id;
    this.playerController = this.demo ? null : new MMA.PlayerController(opts.cameraRig);
    this.f1 = new MMA.Fighter({ def: opts.p1, index: 0, isPlayer: !this.demo, controller: this.playerController, scene: opts.scene });
    this.f2 = new MMA.Fighter({
      def: opts.p2, index: 1, isPlayer: false, altColors: sameLook, scene: opts.scene,
      controller: this.demo ? null : new MMA.AIController(this.difficulty),
    });
    this.f1.opponent = this.f2;
    this.f2.opponent = this.f1;
    this.f1.match = this;
    this.f2.match = this;

    this.round = 1;
    this.clock = 0;
    this.session = null;
    this.hitstopF = 0;
    this.cards = [[0, 0], [0, 0], [0, 0]];
    this.roundCards = [];
    this.result = null;
    this._resultSent = false;
    this.startRound();
    if (this.demo) this.phase = 'demo';
  }

  Match.prototype.startRound = function () {
    var d = M.START_DIST / 2;
    this.session = null;
    this.hitstopF = 0;
    this.f1.reset(0, -d, 0);
    this.f2.reset(0, d, Math.PI);
    this.f1.resetRoundStats();
    this.f2.resetRoundStats();
    this.timeLeft = this.roundSec;
    this.phase = 'intro';
    this.phaseT = 0;
    this._announced = false;
    MMA.events.emit('round:intro', { match: this, round: this.round });
  };

  Match.prototype.hitstop = function (frames) {
    this.hitstopF = Math.max(this.hitstopF, frames);
  };

  Match.prototype.update = function (dt) {
    this.phaseT += dt;
    var f1 = this.f1;
    var f2 = this.f2;

    if (this.phase === 'fight') {
      this.clock += dt;
      this.timeLeft -= dt;
      var i1 = f1.controller ? f1.controller.getIntent(f1, f2, dt) : EMPTY;
      var i2 = f2.controller ? f2.controller.getIntent(f2, f1, dt) : EMPTY;
      f1.collectBuffer(i1);
      f2.collectBuffer(i2);
      if (this.hitstopF > 0) {
        this.hitstopF--;
        return;
      }
      MMA.Grappling.update(this, [i1, i2]);
      f1.update(i1, dt);
      f2.update(i2, dt);
      this._separate();
      f1.animate(dt);
      f2.animate(dt);
      if (this.phase === 'fight') MMA.Combat.checkStanding(this);
      if (this.phase === 'fight' && this.timeLeft <= 0) this.endRound();
      return;
    }

    if (this.phase === 'intro') {
      if (!this._announced && this.phaseT > 0.3) {
        this._announced = true;
        var final = this.round === M.ROUNDS && M.ROUNDS > 1;
        MMA.events.emit('announce', { text: STR.announce.round(this.round), sub: final ? STR.announce.finalRound : '', kind: 'round' });
      }
      if (this.phaseT >= M.INTRO_SEC) {
        this.phase = 'fight';
        this.phaseT = 0;
        MMA.events.emit('announce', { text: STR.announce.fight, kind: 'fight' });
        MMA.events.emit('bell', { count: 1 });
        MMA.events.emit('round:start', { match: this, round: this.round });
      }
    } else if (this.phase === 'break') {
      if (this.phaseT >= M.BREAK_SEC) {
        this.round++;
        this.startRound();
        return;
      }
    } else if (this.phase === 'ended') {
      var w = this.result && this.result.winner;
      if (w && w.state === 'IDLE' && this.phaseT > 0.6) w.setState('VICTORY');
      if (!this._resultSent && this.phaseT >= M.END_SEC) {
        this._resultSent = true;
        MMA.events.emit('match:end', { match: this, result: this.result });
      }
    }

    f1.update(EMPTY, dt);
    f2.update(EMPTY, dt);
    this._separate();
    f1.animate(dt);
    f2.animate(dt);
  };

  var LYING = { KNOCKDOWN: 1, KO: 1 };

  Match.prototype._separate = function () {
    var a = this.f1;
    var b = this.f2;
    if (a.inSession() || b.inSession() || LYING[a.state] || LYING[b.state]) return;
    if (a.state === 'GETUP' && a.data.toPos) return;
    if (b.state === 'GETUP' && b.data.toPos) return;
    var dx = b.pos.x - a.pos.x;
    var dz = b.pos.z - a.pos.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    var min = C.FIGHTER.RADIUS * 2;
    if (d >= min) return;
    if (d < 1e-4) {
      dx = 0;
      dz = 1;
      d = 1;
    } else {
      dx /= d;
      dz /= d;
    }
    var push = (min - d) / 2;
    a.pos.x -= dx * push;
    a.pos.z -= dz * push;
    b.pos.x += dx * push;
    b.pos.z += dz * push;
    var margin = C.FIGHTER.RADIUS + C.ARENA.FIGHTER_MARGIN;
    MMA.Arena.clampInside(a.pos, margin);
    MMA.Arena.clampInside(b.pos, margin);
  };

  /* ---------- Pontuação ---------- */

  Match.prototype._scoreRound = function () {
    var S = C.SCORING;
    function pts(f) {
      var s = f.roundStats;
      return s.damage * S.DAMAGE + s.landed * S.STRIKE + s.takedowns * S.TAKEDOWN + s.control * S.CONTROL_SEC + s.knockdowns * S.KNOCKDOWN;
    }
    var p1 = pts(this.f1);
    var p2 = pts(this.f2);
    var round = [];
    for (var j = 0; j < 3; j++) {
      var diff = p1 - p2 + MMA.rng.range(-S.JUDGE_NOISE, S.JUDGE_NOISE);
      var a = 10;
      var b = 10;
      if (diff > S.DRAW_DIFF) b = diff > S.TEN_EIGHT_DIFF ? 8 : 9;
      else if (diff < -S.DRAW_DIFF) a = -diff > S.TEN_EIGHT_DIFF ? 8 : 9;
      this.cards[j][0] += a;
      this.cards[j][1] += b;
      round.push([a, b]);
    }
    this.roundCards.push(round);
  };

  Match.prototype.endRound = function () {
    MMA.Grappling.clear(this);
    this._scoreRound();
    MMA.events.emit('bell', { count: 3 });
    MMA.events.emit('round:end', { match: this, round: this.round });
    if (this.round >= M.ROUNDS) {
      MMA.events.emit('announce', { text: STR.announce.decision, kind: 'end' });
      this._decision();
      return;
    }
    MMA.events.emit('announce', { text: STR.announce.timeUp, sub: STR.announce.rest, kind: 'end' });
    this.phase = 'break';
    this.phaseT = 0;
    [this.f1, this.f2].forEach(function (f) {
      f.stamina = C.STAMINA.MAX;
      // No intervalo: recupera o dano superficial e parte do permanente.
      ['head', 'body', 'legs'].forEach(function (k) {
        f.cap[k] = Math.min(C.HEALTH_MAX, f.cap[k] + (C.HEALTH_MAX - f.cap[k]) * M.BREAK_HEAL);
        f.health[k] = f.cap[k];
      });
      // Clinch/sprawl são "em pé": só quem está no chão toca a animação de levantar.
      if (f.isDown() || f.isGrappling()) {
        f.setState('GETUP', { len: C.KNOCKDOWN.GETUP_F, fromTop: !f.isDown() });
      } else {
        f.setState('IDLE');
      }
    });
  };

  Match.prototype._decision = function () {
    var w1 = 0;
    var w2 = 0;
    this.cards.forEach(function (c) {
      if (c[0] > c[1]) w1++;
      else if (c[1] > c[0]) w2++;
    });
    var winner = null;
    if (w1 >= 2 && w1 > w2) winner = this.f1;
    else if (w2 >= 2 && w2 > w1) winner = this.f2;
    var type = null;
    if (winner) {
      var wins = Math.max(w1, w2);
      var losses = Math.min(w1, w2);
      type = wins === 3 ? 'unanimous' : losses === 1 ? 'split' : 'majority';
    }
    this.timeLeft = 0;
    this._finish(winner, winner ? 'DEC' : 'DRAW', { decision: type });
    if (winner) winner.opponent.setState('DEFEATED');
    else {
      this.f1.setState('DEFEATED');
      this.f2.setState('DEFEATED');
    }
  };

  /* ---------- Fim de luta ---------- */

  Match.prototype.finishByKO = function (winner, loser, method, alreadyDown) {
    if (this.phase !== 'fight') return;
    var wasDown = !!alreadyDown || loser.isDown();
    this._standWinner(winner);
    loser.setState('KO', { alreadyDown: wasDown });
    MMA.events.emit('announce', { text: method === 'TKO' ? STR.announce.tko : STR.announce.ko, kind: 'ko' });
    MMA.events.emit('ko', { match: this, winner: winner, loser: loser, method: method });
    this._finish(winner, method, {});
  };

  Match.prototype.finishBySub = function (winner, loser, subName) {
    if (this.phase !== 'fight') return;
    this._standWinner(winner);
    loser.setState('KO', { alreadyDown: true });
    MMA.events.emit('announce', { text: STR.announce.submission, sub: STR.announce.tapped(loser.nick), kind: 'ko' });
    MMA.events.emit('ko', { match: this, winner: winner, loser: loser, method: 'SUB' });
    this._finish(winner, 'SUB', { subName: subName });
  };

  /* Se o vencedor está no chão/agarrado, levanta e se afasta antes de comemorar. */
  Match.prototype._standWinner = function (winner) {
    MMA.Grappling.clear(this);
    if (!winner.isDown() && !winner.isGrappling()) {
      winner.setState('IDLE');
      return;
    }
    var onTop = winner.state === 'GROUND_TOP' || (winner.data && winner.data.top) ||
      (winner.state === 'SUB_ATTACK' && !winner.data.bottom) || (winner.state === 'SUB_DEFEND' && !winner.data.bottom);
    var back = winner.forward(new THREE.Vector3()).multiplyScalar(onTop ? -0.9 : -0.35).add(winner.pos);
    MMA.Arena.clampInside(back, C.FIGHTER.RADIUS + C.ARENA.FIGHTER_MARGIN);
    winner.setState('GETUP', { fromTop: onTop, len: onTop ? 24 : C.KNOCKDOWN.GETUP_F, fromPos: winner.pos.clone(), toPos: back });
  };

  Match.prototype._finish = function (winner, method, extra) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.phaseT = 0;
    this.session = null;
    var elapsed = this.roundSec - Math.max(0, this.timeLeft);
    this.result = {
      winner: winner,
      loser: winner ? winner.opponent : null,
      method: method,
      decision: extra.decision || null,
      subName: extra.subName || null,
      round: this.round,
      time: U.formatTime(Math.min(this.roundSec, elapsed)),
      cards: this.cards.map(function (c) { return c.slice(); }),
      roundCards: this.roundCards,
      playerWon: winner === this.f1,
      draw: !winner,
      fighters: [this.f1, this.f2],
    };
    MMA.events.emit('match:finish', { match: this, result: this.result });
  };

  /* ---------- Consultas para HUD / touch ---------- */

  Match.prototype.playerContext = function () {
    if (this.phase !== 'fight') return 'busy';
    var p = this.f1;
    switch (p.state) {
      case 'KNOCKDOWN': return 'down';
      case 'CLINCH': return 'clinch';
      case 'GROUND_TOP': return 'groundTop';
      case 'GROUND_BOTTOM': return 'groundBottom';
      case 'SUB_ATTACK': return 'subAtk';
      case 'SUB_DEFEND': return 'subDef';
      case 'TAKEDOWN': case 'KO': return 'busy';
      default:
        if (this.f2.state === 'KNOCKDOWN' && p.distanceTo(this.f2) < C.KNOCKDOWN.POUNCE_RANGE + 0.4) return 'pounce';
        return 'stand';
    }
  };

  /* Barra central (escape no solo ou finalização), do ponto de vista do jogador. */
  Match.prototype.meter = function () {
    var s = this.session;
    if (!s || this.phase !== 'fight') return null;
    if (s.type === 'ground') {
      return { kind: 'escape', value: s.escape, playerBottom: s.bottom === this.f1 };
    }
    if (s.type === 'sub') {
      return { kind: 'submission', value: s.meter, playerAttacking: s.att === this.f1, name: s.name };
    }
    return null;
  };

  Match.prototype.dispose = function () {
    this.f1.dispose();
    this.f2.dispose();
  };

  MMA.Match = Match;
})(window.MMA);
