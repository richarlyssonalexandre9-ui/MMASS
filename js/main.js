/*
 * Bootstrap e fluxo do app: menu → luta → pausa → resultado.
 * SEMPRE o último script carregado pelo index.html.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;
  var STR = MMA.STR;
  var Input = MMA.Input;
  var KM = MMA.KeyboardMouse;

  var DEFAULT_OPTIONS = { sensitivity: 1, invertY: false, volume: 0.8, muted: false, vibration: true, quality: 'auto' };

  var App = (MMA.App = {
    state: 'boot', // 'menu' | 'fight' | 'paused' | 'result'
    match: null,
    preview: null,
    lastCfg: null,
    options: null,
    camRig: null,
    loop: null,
    inputState: null,
    look: { dx: 0, dy: 0 },
    _hadLock: false,
  });

  function showBootError(msg) {
    var box = document.getElementById('boot-error');
    var loading = document.getElementById('loading');
    if (loading) loading.hidden = true;
    if (box) {
      box.textContent = msg;
      box.hidden = false;
    }
  }

  function boot() {
    if (!window.THREE) {
      showBootError(STR.bootError);
      return;
    }
    if (!MMA.Render.init(document.getElementById('game'))) {
      showBootError(STR.webglError);
      return;
    }
    var scene = MMA.Render.scene;

    var saved = MMA.storage.get('mmass.options', {}) || {};
    App.options = {};
    Object.keys(DEFAULT_OPTIONS).forEach(function (k) {
      App.options[k] = saved[k] !== undefined ? saved[k] : DEFAULT_OPTIONS[k];
    });

    MMA.Arena.build(scene, MMA.Render.isTouch ? 'low' : 'high');
    App.camRig = new MMA.ThirdPersonCamera(MMA.Render.camera);
    KM.init(MMA.Render.renderer.domElement);
    MMA.HUD.init(document.getElementById('hud'), App.pause);
    MMA.TouchControls.init(document.getElementById('touch-ui'));
    MMA.Menus.init(document.getElementById('menus'), App);
    MMA.Audio.bindEvents();
    MMA.Debug.init(scene);
    MMA.Render.setQualitySetting(App.options.quality);
    applyOptions();
    bindEvents();

    App.inputState = Input.createState();
    App.loop = new MMA.Loop({ step: step, render: render });
    App.loop.simulating = true;

    document.getElementById('loading').hidden = true;
    document.body.classList.toggle('touch-mode', Input.lastDevice === 'touch');

    if (MMA.params.autostart) {
      App.startMatch({
        p1: C.ROSTER[0], p2: C.ROSTER[1], difficulty: 'medium',
        roundSec: MMA.params.roundSec || C.MATCH.ROUND_SEC,
      });
    } else {
      App.toMenu();
    }
    App.loop.start();
  }

  function applyOptions() {
    var o = App.options;
    KM.sensitivity = o.sensitivity;
    MMA.TouchInput.sensitivity = o.sensitivity;
    App.camRig.invertY = !!o.invertY;
    MMA.Audio.setVolume(o.volume);
    MMA.Audio.setMuted(!!o.muted);
  }

  App.setOption = function (key, value) {
    App.options[key] = value;
    MMA.storage.set('mmass.options', App.options);
    if (key === 'quality') MMA.Render.setQualitySetting(value);
    else applyOptions();
  };

  /* ---------- Simulação e render ---------- */

  function step(dt) {
    if (App.state === 'fight') {
      Input.poll(App.inputState);
      App.match.playerController.setInput(App.inputState);
      App.match.update(dt);
    } else if (App.state === 'result' && App.match) {
      App.match.update(dt);
    } else if (App.state === 'menu' && App.preview) {
      App.preview.update(dt);
    }
  }

  function render(frameDt) {
    var t = performance.now() / 1000;
    Input.consumeLook(App.look);
    var m = App.match;
    if (m && App.state !== 'menu') {
      if (App.state !== 'paused') App.camRig.update(frameDt, m.f1, m.f2, App.state === 'fight' ? App.look : null);
      MMA.HUD.update(m, frameDt);
      MMA.TouchControls.setContext(m.playerContext());
      if (App.state === 'fight') MMA.Render.monitor(App.loop.frameMs, frameDt);
    } else {
      App.camRig.updateMenu(frameDt);
    }
    MMA.Arena.update(t, frameDt);
    MMA.Render.updateEffects(frameDt);
    MMA.Audio.update(frameDt);
    MMA.Debug.update(frameDt, App.loop, m || App.preview, MMA.Render.camera);
    MMA.Render.render();
  }

  /* ---------- Fluxo ---------- */

  function setState(s) {
    App.state = s;
    App.loop.simulating = s !== 'paused';
    KM.gameplayActive = s === 'fight';
    KM.wantLock = s === 'fight';
    updateTouchVisibility();
  }

  function updateTouchVisibility() {
    var touch = Input.lastDevice === 'touch';
    document.body.classList.toggle('touch-mode', touch);
    MMA.TouchControls.show(App.state === 'fight' && touch);
  }

  App.toMenu = function () {
    if (!App.preview) {
      App.preview = new MMA.Match({ demo: true, p1: C.ROSTER[0], p2: C.ROSTER[1], scene: MMA.Render.scene, cameraRig: App.camRig });
    }
    App.camRig.snap();
    MMA.HUD.show(false);
    MMA.Menus.show('title');
    MMA.Audio.setCrowdActive(false);
    setState('menu');
  };

  App.startMatch = function (cfg) {
    App.lastCfg = cfg;
    if (App.preview) {
      App.preview.dispose();
      App.preview = null;
    }
    if (App.match) App.match.dispose();
    Input.clearAll();
    App.match = new MMA.Match({
      p1: cfg.p1, p2: cfg.p2, difficulty: cfg.difficulty, roundSec: cfg.roundSec,
      scene: MMA.Render.scene, cameraRig: App.camRig,
    });
    MMA.HUD.setFighters(App.match);
    MMA.HUD.show(true);
    MMA.Menus.hide();
    App.camRig.snap();
    App.camRig.update(C.DT, App.match.f1, App.match.f2, null);
    MMA.Audio.setCrowdActive(true);
    setState('fight');
  };

  App.pause = function () {
    if (App.state !== 'fight') return;
    Input.clearAll();
    setState('paused');
    KM.exitLock();
    MMA.Menus.show('pause');
  };

  App.resume = function () {
    if (App.state !== 'paused') return;
    MMA.Menus.hide();
    Input.clearAll();
    setState('fight');
    if (Input.lastDevice === 'kbm') KM.requestLock();
  };

  App.quitToMenu = function () {
    KM.exitLock();
    if (App.match) {
      App.match.dispose();
      App.match = null;
    }
    App.toMenu();
  };

  App.rematch = function () {
    if (App.lastCfg) App.startMatch(App.lastCfg);
  };

  App.showResult = function (result) {
    KM.exitLock();
    setState('result');
    MMA.HUD.show(false);
    MMA.Menus.show('result', result);
  };

  App.toggleFullscreen = function () {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen();
        return;
      }
      var p = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.then) {
        p.then(function () {
          if (screen.orientation && screen.orientation.lock && Input.lastDevice === 'touch') {
            screen.orientation.lock('landscape').catch(function () {});
          }
        }).catch(function () {});
      }
    } catch (e) {
      /* sem suporte: ignora */
    }
  };

  /* ---------- Eventos ---------- */

  function bindEvents() {
    var ev = MMA.events;

    ev.on('input:system', function (a) {
      if (a === 'PAUSE') {
        if (App.state === 'fight') App.pause();
        else if (App.state === 'paused') {
          if (MMA.Menus.current && MMA.Menus.current.name === 'pause') App.resume();
          else MMA.Menus.back();
        } else if (App.state === 'menu' && MMA.Menus.stack.length) MMA.Menus.back();
      } else if (a === 'MUTE') {
        App.setOption('muted', !App.options.muted);
      } else if (a === 'TOGGLE_HITBOXES') {
        MMA.Debug.toggleBoxes();
      } else if (a === 'FRAME_STEP') {
        if (MMA.Debug.enabled && App.state === 'paused' && App.match) {
          Input.poll(App.inputState);
          App.match.playerController.setInput(App.inputState);
          App.match.update(C.DT);
        }
      }
    });

    ev.on('input:lockchange', function (locked) {
      if (locked) {
        App._hadLock = true;
        return;
      }
      if (App._hadLock && App.state === 'fight') App.pause();
      App._hadLock = false;
    });

    ev.on('input:device', updateTouchVisibility);

    ev.on('match:end', function (e) {
      if (e.match === App.match) App.showResult(e.result);
    });

    ev.on('hit', function (e) {
      if (e.match !== App.match) return;
      var s = e.blocked ? 0.02 : Math.min(0.12, 0.02 + e.damage * 0.008);
      App.camRig.addShake(s);
      if (e.point) MMA.Render.spawnImpact(e.point, e.damage, e.blocked);
      MMA.Arena.excite(e.blocked ? 0.03 : Math.min(0.3, e.damage * 0.025));
      if (App.options.vibration && Input.lastDevice === 'touch' && navigator.vibrate) {
        try { navigator.vibrate(e.defender.isPlayer ? 35 : 12); } catch (err) { /* ok */ }
      }
    });

    ev.on('knockdown', function (e) {
      if (e.match !== App.match) return;
      App.camRig.punchZoom(0.6, 0.8);
      App.camRig.addShake(0.15);
      MMA.Arena.excite(0.8);
    });

    ev.on('slam', function () {
      App.camRig.addShake(0.12);
    });

    ev.on('ko', function (e) {
      if (e.match !== App.match) return;
      App.camRig.punchZoom(1, 1.6);
      App.camRig.addShake(0.2);
      MMA.Arena.excite(1);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) App.pause();
    });
    window.addEventListener('blur', function () {
      if (Input.lastDevice === 'kbm') App.pause();
    });
    window.addEventListener('error', function (e) {
      if (App.state === 'boot') showBootError(STR.bootError + ' (' + e.message + ')');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.MMA);
