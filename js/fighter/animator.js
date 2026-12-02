/*
 * Animator: toca clipes (em frames de simulação), faz blend entre clipes e
 * aplica camadas aditivas (balanço da guarda, passos, reação de impacto, tremor).
 */
(function (MMA) {
  'use strict';

  var Pose = MMA.Pose;
  var ease = MMA.utils.ease;
  var _a = new Pose();

  function sampleClip(clip, t, out) {
    var keys = clip.keys;
    if (clip.loop && clip.len > 0) t = t % clip.len;
    if (t <= keys[0].f) return out.copy(keys[0].p);
    var last = keys[keys.length - 1];
    if (t >= last.f) return out.copy(last.p);
    for (var i = 1; i < keys.length; i++) {
      var k1 = keys[i];
      if (t <= k1.f) {
        var k0 = keys[i - 1];
        var span = k1.f - k0.f;
        var u = span > 0 ? (t - k0.f) / span : 1;
        return out.lerpPoses(k0.p, k1.p, (ease[k1.ease] || ease.linear)(u));
      }
    }
    return out.copy(last.p);
  }

  function Animator() {
    this.clip = MMA.Clips.idle;
    this.t = 0;
    this.speed = 1;
    this.prev = MMA.POSES.STANCE.clone();
    this.out = MMA.POSES.STANCE.clone();
    this.blendT = 0;
    this.blendDur = 0;
  }

  /* opts: { blend: frames, restart: bool, speed: número } */
  Animator.prototype.play = function (clip, opts) {
    opts = opts || {};
    if (clip === this.clip && !opts.restart) {
      if (opts.speed) this.speed = opts.speed;
      return;
    }
    this.prev.copy(this.out);
    this.clip = clip;
    this.t = 0;
    this.speed = opts.speed || 1;
    this.blendT = 0;
    this.blendDur = opts.blend === undefined ? 6 : opts.blend;
  };

  Animator.prototype.isDone = function () {
    return !this.clip.loop && this.t >= this.clip.len;
  };

  Animator.prototype.update = function (frames) {
    this.t += frames * this.speed;
    sampleClip(this.clip, this.t, _a);
    if (this.blendDur > 0 && this.blendT < this.blendDur) {
      this.blendT += frames;
      var w = Math.min(1, this.blendT / this.blendDur);
      this.out.lerpPoses(this.prev, _a, ease.inOutQuad(w));
    } else {
      this.out.copy(_a);
    }
    return this.out;
  };

  MMA.Animator = Animator;
  MMA.sampleClip = sampleClip;
})(window.MMA);
