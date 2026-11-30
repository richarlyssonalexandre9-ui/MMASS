/*
 * Overlay de debug (só com ?debug=1): FPS/ms, hitboxes e hurtboxes em
 * wireframe, estado de cada lutador e avanço de 1 frame com o jogo pausado.
 */
(function (MMA) {
  'use strict';

  var Debug = (MMA.Debug = {
    enabled: MMA.params.debug,
    showBoxes: true,
    panel: null,
    labels: [],
    spheres: [],
    group: null,
    _acc: 0,
  });

  var _v = new THREE.Vector3();

  Debug.init = function (scene) {
    if (!Debug.enabled) return;
    window.MMA = MMA; // já é global; explícito para quem procura no console
    Debug.panel = MMA.utils.el('div', { class: 'debug-panel' });
    document.body.appendChild(Debug.panel);
    for (var i = 0; i < 2; i++) {
      var lab = MMA.utils.el('div', { class: 'debug-label' });
      document.body.appendChild(lab);
      Debug.labels.push(lab);
    }
    Debug.group = new THREE.Group();
    Debug.group.renderOrder = 20;
    scene.add(Debug.group);
    var geo = new THREE.SphereGeometry(1, 10, 6);
    var hurtMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, depthTest: false, transparent: true, opacity: 0.6 });
    var hitMat = new THREE.MeshBasicMaterial({ color: 0xff3355, wireframe: true, depthTest: false });
    var count = MMA.Hitboxes.HURT.length;
    for (var f = 0; f < 2; f++) {
      var list = [];
      for (var k = 0; k < count; k++) {
        var s = new THREE.Mesh(geo, hurtMat);
        Debug.group.add(s);
        list.push(s);
      }
      var atk = new THREE.Mesh(geo, hitMat);
      Debug.group.add(atk);
      list.push(atk);
      Debug.spheres.push(list);
    }
  };

  Debug.toggleBoxes = function () {
    if (!Debug.enabled) return;
    Debug.showBoxes = !Debug.showBoxes;
  };

  Debug.update = function (dt, loop, match, camera) {
    if (!Debug.enabled) return;
    Debug._acc += dt;
    if (Debug._acc > 0.25 && loop) {
      Debug._acc = 0;
      var info = renderInfo();
      Debug.panel.textContent =
        'FPS ' + Math.round(1000 / loop.frameMs) + ' · ' + loop.frameMs.toFixed(1) + ' ms · ' +
        info + ' · qualidade ' + MMA.Render.quality + ' · seed ' + MMA.rng.currentSeed + '\n' + MMA.STR.debug.hint;
    }
    Debug.group.visible = !!match && Debug.showBoxes;
    if (!match) {
      Debug.labels.forEach(function (l) { l.hidden = true; });
      return;
    }
    [match.f1, match.f2].forEach(function (f, i) {
      var list = Debug.spheres[i];
      for (var k = 0; k < f.hurtboxes.length; k++) {
        list[k].position.copy(f.hurtboxes[k].pos);
        list[k].scale.setScalar(f.hurtboxes[k].r);
      }
      var atk = list[list.length - 1];
      var mv = f.attack && f.attack.move;
      if (mv && mv.limb) {
        MMA.Hitboxes.attackPoint(f, mv, atk.position);
        atk.scale.setScalar(mv.hitR);
        atk.visible = true;
        atk.material.opacity = f.attackPhase() === 'active' ? 1 : 0.3;
        atk.material.transparent = true;
      } else {
        atk.visible = false;
      }
      // rótulo de estado sobre a cabeça
      var lab = Debug.labels[i];
      _v.copy(f.pos);
      _v.y = 2.15;
      _v.project(camera);
      lab.hidden = _v.z > 1;
      lab.style.left = ((_v.x * 0.5 + 0.5) * window.innerWidth) + 'px';
      lab.style.top = ((-_v.y * 0.5 + 0.5) * window.innerHeight) + 'px';
      var phase = f.attackPhase();
      lab.textContent = f.state + (phase ? ':' + phase : '') + ' ' + f.stateTime + 'f · st ' + Math.round(f.stamina);
    });
  };

  function renderInfo() {
    var r = MMA.Render.renderer;
    if (!r) return '';
    return r.info.render.calls + ' draws · ' + r.info.render.triangles + ' tris';
  }
})(window.MMA);
