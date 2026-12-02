/*
 * Renderer, cena, luzes, sombras, qualidade gráfica e faíscas de impacto.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;
  var U = MMA.utils;

  var Render = (MMA.Render = {
    renderer: null,
    scene: null,
    camera: null,
    keyLight: null,
    isTouch: false,
    quality: 'high', // nível efetivo: 'high' | 'low'
    qualitySetting: 'auto', // escolha do jogador: 'auto' | 'high' | 'low'
    shadowsOn: true,
    _slowTime: 0,
    _autoDowngraded: false,
    _impacts: [],
  });

  Render.init = function (container) {
    Render.isTouch = U.isTouchDevice();

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !Render.isTouch,
        powerPreference: 'high-performance',
      });
    } catch (e) {
      return false;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.id = 'game-canvas';
    container.appendChild(renderer.domElement);
    Render.renderer = renderer;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07080c);
    scene.fog = new THREE.Fog(0x07080c, 14, 34);
    Render.scene = scene;

    var camera = new THREE.PerspectiveCamera(C.CAMERA.FOV, 1, 0.05, 80);
    camera.position.set(0, 3, 8);
    Render.camera = camera;

    // Luzes: hemisférica + luz principal com sombra + contraluz fria.
    scene.add(new THREE.HemisphereLight(0x9fb3ff, 0x1a120c, 0.6));

    var key = new THREE.DirectionalLight(0xfff1dd, 2.6);
    key.position.set(3, 9, 4);
    key.castShadow = true;
    key.shadow.camera.left = -5.5;
    key.shadow.camera.right = 5.5;
    key.shadow.camera.top = 5.5;
    key.shadow.camera.bottom = -5.5;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 22;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);
    scene.add(key.target);
    Render.keyLight = key;

    var rim = new THREE.DirectionalLight(0x6688ff, 0.9);
    rim.position.set(-5, 4, -6);
    scene.add(rim);

    initImpacts(scene);

    window.addEventListener('resize', Render.resize);
    window.addEventListener('orientationchange', function () {
      setTimeout(Render.resize, 150);
    });
    Render.resize();
    return true;
  };

  Render.resize = function () {
    if (!Render.renderer) return;
    var w = window.innerWidth;
    var h = window.innerHeight;
    Render.renderer.setSize(w, h, false);
    Render.renderer.domElement.style.width = w + 'px';
    Render.renderer.domElement.style.height = h + 'px';
    Render.camera.aspect = w / Math.max(1, h);
    Render.camera.updateProjectionMatrix();
  };

  /* setting: 'auto' | 'high' | 'low' */
  Render.setQualitySetting = function (setting) {
    Render.qualitySetting = setting;
    Render._slowTime = 0;
    Render._autoDowngraded = false;
    Render.applyQuality(setting === 'low' ? 'low' : 'high');
  };

  Render.applyQuality = function (level) {
    var r = Render.renderer;
    if (!r) return;
    Render.quality = level;
    var dpr = window.devicePixelRatio || 1;
    var cap = level === 'low' ? C.RENDER.PIXEL_RATIO_LOW
      : Render.isTouch ? C.RENDER.PIXEL_RATIO_TOUCH : C.RENDER.PIXEL_RATIO_DESKTOP;
    r.setPixelRatio(Math.min(dpr, cap));

    var shadows = level === 'high';
    var size = Render.isTouch ? C.RENDER.SHADOW_TOUCH : C.RENDER.SHADOW_DESKTOP;
    var key = Render.keyLight;
    if (key.shadow.mapSize.x !== size) {
      key.shadow.mapSize.set(size, size);
      if (key.shadow.map) {
        key.shadow.map.dispose();
        key.shadow.map = null;
      }
    }
    if (r.shadowMap.enabled !== shadows) {
      r.shadowMap.enabled = shadows;
      // Materiais precisam recompilar ao ligar/desligar sombras.
      Render.scene.traverse(function (o) {
        if (!o.material) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
          m.needsUpdate = true;
        });
      });
    }
    Render.shadowsOn = shadows;
    Render.resize();
    MMA.events.emit('render:quality', level);
  };

  /* Qualidade automática: se o frame médio passar do limite por alguns segundos, reduz. */
  Render.monitor = function (frameMs, dt) {
    if (Render.qualitySetting !== 'auto' || Render._autoDowngraded) return;
    if (frameMs > C.RENDER.AUTO_QUALITY_MS) Render._slowTime += dt;
    else Render._slowTime = Math.max(0, Render._slowTime - dt * 0.5);
    if (Render._slowTime > C.RENDER.AUTO_QUALITY_SEC) {
      Render._autoDowngraded = true;
      Render.applyQuality('low');
    }
  };

  Render.render = function () {
    Render.renderer.render(Render.scene, Render.camera);
  };

  /* ---------- Faíscas de impacto (sprites aditivos em pool) ---------- */

  function makeSparkTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,230,170,0.9)');
    grad.addColorStop(0.6, 'rgba(255,140,60,0.35)');
    grad.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function initImpacts(scene) {
    var tex = makeSparkTexture();
    for (var i = 0; i < 8; i++) {
      var mat = new THREE.SpriteMaterial({
        map: tex,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0,
      });
      var s = new THREE.Sprite(mat);
      s.visible = false;
      s.renderOrder = 10;
      scene.add(s);
      Render._impacts.push({ sprite: s, t: 1, life: 0.16, size: 0.4 });
    }
  }

  Render.spawnImpact = function (pos, strength, blocked) {
    var best = Render._impacts[0];
    for (var i = 1; i < Render._impacts.length; i++) {
      if (Render._impacts[i].t > best.t) best = Render._impacts[i];
    }
    best.t = 0;
    best.size = (blocked ? 0.25 : 0.35) + Math.min(0.5, strength * 0.03);
    best.sprite.material.color.set(blocked ? 0x9cc8ff : 0xffffff);
    best.sprite.position.copy(pos);
    best.sprite.visible = true;
  };

  Render.updateEffects = function (dt) {
    for (var i = 0; i < Render._impacts.length; i++) {
      var fx = Render._impacts[i];
      if (fx.t >= 1) continue;
      fx.t = Math.min(1, fx.t + dt / fx.life);
      var s = fx.size * (0.35 + fx.t * 0.9);
      fx.sprite.scale.set(s, s, s);
      fx.sprite.material.opacity = 1 - fx.t;
      if (fx.t >= 1) fx.sprite.visible = false;
    }
  };
})(window.MMA);
