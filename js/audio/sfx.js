/*
 * Áudio 100% sintetizado com Web Audio (nada de arquivo de som: decodeAudioData
 * dependeria de fetch, bloqueado em file://). O AudioContext só é criado no
 * primeiro gesto do usuário (política de autoplay).
 */
(function (MMA) {
  'use strict';

  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var crowd = null;

  var Audio = (MMA.Audio = {
    volume: 0.8,
    muted: false,
    excitement: 0,
  });

  Audio.unlock = function () {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
    } catch (e) {
      return;
    }
    master = ctx.createGain();
    master.connect(ctx.destination);
    applyVolume();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    startCrowd();
  };

  function applyVolume() {
    if (!master) return;
    master.gain.setTargetAtTime(Audio.muted ? 0 : Audio.volume, ctx.currentTime, 0.02);
  }

  Audio.setVolume = function (v) {
    Audio.volume = v;
    applyVolume();
  };

  Audio.setMuted = function (m) {
    Audio.muted = m;
    applyVolume();
  };

  Audio.toggleMute = function () {
    Audio.setMuted(!Audio.muted);
    return Audio.muted;
  };

  function noise(dur, filterType, freq, q, gain, when) {
    var t = (when || ctx.currentTime);
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q || 1;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
    return f;
  }

  function tone(type, freq, dur, gain, when, endFreq) {
    var t = when || ctx.currentTime;
    var o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  var SOUNDS = {
    hit: function (o) {
      var s = Math.min(1.4, 0.5 + (o.strength || 0.5));
      noise(0.12 + s * 0.05, 'lowpass', 900 + s * 600, 0.8, 0.55 * s);
      tone('sine', 120 + Math.random() * 30, 0.12, 0.5 * s, 0, 45);
    },
    block: function () {
      noise(0.07, 'bandpass', 1800, 2, 0.35);
      tone('triangle', 260, 0.06, 0.15, 0, 180);
    },
    whoosh: function (o) {
      var f = noise(0.18, 'bandpass', 600, 1.5, 0.12 * (o.strength || 1));
      f.frequency.exponentialRampToValueAtTime(2200, ctx.currentTime + 0.15);
    },
    thud: function () {
      noise(0.35, 'lowpass', 300, 0.7, 0.8);
      tone('sine', 70, 0.35, 0.7, 0, 35);
    },
    bell: function (o) {
      var n = o.count || 1;
      for (var i = 0; i < n; i++) {
        var t = ctx.currentTime + i * 0.32;
        [1, 2.76, 5.4, 8.93].forEach(function (mult, k) {
          tone('sine', 640 * mult, 1.6 / (k + 1), 0.22 / (k + 1), t);
        });
      }
    },
    cheer: function () {
      Audio.excite(1);
    },
  };

  Audio.play = function (name, opts) {
    if (!ctx || Audio.muted || ctx.state !== 'running') return;
    var fn = SOUNDS[name];
    if (fn) {
      try {
        fn(opts || {});
      } catch (e) {
        /* som é cosmético: nunca derruba o jogo */
      }
    }
  };

  /* Público: ruído filtrado em loop, volume reage à ação. */
  function startCrowd() {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 0.5;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    var g = ctx.createGain();
    g.gain.value = 0;
    src.connect(bp);
    bp.connect(lp);
    lp.connect(g);
    g.connect(master);
    src.start();
    crowd = { gain: g, lp: lp, active: false };
  }

  Audio.setCrowdActive = function (on) {
    if (crowd) crowd.active = on;
  };

  Audio.excite = function (amount) {
    Audio.excitement = Math.min(1, Audio.excitement + amount);
  };

  Audio.update = function (dt) {
    Audio.excitement *= Math.exp(-0.6 * dt);
    if (!crowd || !ctx) return;
    var base = crowd.active ? 0.05 : 0.025;
    var target = base + Audio.excitement * 0.22;
    crowd.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
    crowd.lp.frequency.setTargetAtTime(1200 + Audio.excitement * 2200, ctx.currentTime, 0.2);
  };

  /* Liga o áudio aos eventos do jogo. */
  Audio.bindEvents = function () {
    var ev = MMA.events;
    ev.on('hit', function (e) {
      if (e.blocked) Audio.play('block');
      else Audio.play('hit', { strength: e.damage / 8 });
      Audio.excite(e.blocked ? 0.04 : Math.min(0.35, e.damage * 0.03));
    });
    ev.on('attack:swing', function (e) {
      Audio.play('whoosh', { strength: e.move.damage > 7 ? 1.4 : 1 });
    });
    ev.on('knockdown', function () {
      Audio.play('thud');
      Audio.excite(0.8);
    });
    ev.on('slam', function () {
      Audio.play('thud');
      Audio.excite(0.4);
    });
    ev.on('takedown', function () { Audio.excite(0.3); });
    ev.on('sub:start', function () { Audio.excite(0.5); });
    ev.on('bell', function (e) { Audio.play('bell', e); });
    ev.on('ko', function () {
      Audio.play('thud');
      Audio.excite(1);
    });
    ev.on('match:finish', function () { Audio.excite(0.8); });
  };
})(window.MMA);
