/*
 * Game loop: simulação em passo fixo (1/60 s) com acumulador e render a cada
 * requestAnimationFrame. `simulating = false` pausa a simulação mas mantém o render.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;

  function Loop(opts) {
    this.step = opts.step;
    this.render = opts.render;
    this.simulating = false;
    this.acc = 0;
    this.last = 0;
    this.frameMs = 16.7; // média móvel do tempo de frame (debug / qualidade auto)
    this.running = false;
    this._tick = this._tick.bind(this);
  }

  Loop.prototype.start = function () {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._tick);
  };

  Loop.prototype._tick = function (now) {
    if (!this.running) return;
    var frameDt = (now - this.last) / 1000;
    this.last = now;
    if (!(frameDt > 0)) frameDt = C.DT;
    if (frameDt > 0.25) frameDt = 0.25;
    this.frameMs += (frameDt * 1000 - this.frameMs) * 0.05;

    if (this.simulating) {
      this.acc += frameDt;
      var steps = 0;
      while (this.acc >= C.DT && steps < C.MAX_STEPS) {
        this.step(C.DT);
        this.acc -= C.DT;
        steps++;
      }
      // Evita a "espiral da morte" se o dispositivo não aguenta.
      if (steps === C.MAX_STEPS) this.acc = 0;
    } else {
      this.acc = 0;
    }

    this.render(frameDt);
    requestAnimationFrame(this._tick);
  };

  /* Avança exatamente um passo (frame-step do modo debug). */
  Loop.prototype.stepOnce = function () {
    this.step(C.DT);
  };

  MMA.Loop = Loop;
})(window.MMA);
