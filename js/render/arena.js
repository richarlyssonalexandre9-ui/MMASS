/*
 * Octógono (9 m de diâmetro), grade de alambrado, postes acolchoados,
 * arquibancada com público em InstancedMesh e treliça de luz.
 * Tudo procedural: texturas desenhadas em canvas (nada de imagem externa).
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG;
  var A = C.ARENA;
  var R = A.RADIUS;
  var APOTHEM = R * Math.cos(Math.PI / 8);

  var Arena = (MMA.Arena = {
    R: R,
    APOTHEM: APOTHEM,
    group: null,
    crowd: null,
    _crowdData: null,
    excitement: 0.2,
    _frame: 0,
  });

  /* Mantém `pos` (Vector3, y ignorado) dentro de um círculo de raio limite. */
  Arena.clampInside = function (pos, margin) {
    var limit = APOTHEM - margin;
    var d = Math.sqrt(pos.x * pos.x + pos.z * pos.z);
    if (d > limit) {
      pos.x *= limit / d;
      pos.z *= limit / d;
      return d - limit;
    }
    return 0;
  };

  function canvasTexture(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  function matTexture() {
    return canvasTexture(1024, 1024, function (g, w, h) {
      var cx = w / 2;
      var cy = h / 2;
      g.fillStyle = '#cfd4dc';
      g.fillRect(0, 0, w, h);
      // textura sutil de lona
      for (var i = 0; i < 2200; i++) {
        var v = 190 + Math.floor(Math.random() * 30);
        g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 8) + ',0.25)';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // anel externo escuro
      g.strokeStyle = 'rgba(20,24,32,0.55)';
      g.lineWidth = 26;
      g.beginPath();
      g.arc(cx, cy, w * 0.47, 0, Math.PI * 2);
      g.stroke();
      // círculo central
      g.fillStyle = 'rgba(193,18,31,0.85)';
      g.beginPath();
      g.arc(cx, cy, w * 0.17, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 8;
      g.beginPath();
      g.arc(cx, cy, w * 0.17, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.font = 'italic 900 118px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('MMASS', cx, cy + 4);
      // marcas de canto (estilo patrocinador genérico)
      g.font = '800 44px system-ui, sans-serif';
      g.fillStyle = 'rgba(15,23,42,0.55)';
      for (var k = 0; k < 4; k++) {
        g.save();
        g.translate(cx, cy);
        g.rotate((k * Math.PI) / 2);
        g.fillText('★  OCTÓGONO  ★', 0, -h * 0.33);
        g.restore();
      }
    });
  }

  function fenceTexture() {
    var t = canvasTexture(128, 128, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(20,20,22,1)';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w / 2, 0);
      g.lineTo(w, h / 2);
      g.lineTo(w / 2, h);
      g.closePath();
      g.stroke();
      // arestas nas bordas para fechar o padrão ao repetir
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(4, 4);
      g.moveTo(w, 0); g.lineTo(w - 4, 4);
      g.moveTo(0, h); g.lineTo(4, h - 4);
      g.moveTo(w, h); g.lineTo(w - 4, h - 4);
      g.stroke();
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  Arena.build = function (scene, quality) {
    var group = new THREE.Group();
    group.name = 'arena';
    Arena.group = group;

    // Piso do ginásio
    var floor = new THREE.Mesh(
      new THREE.CircleGeometry(40, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -A.PLATFORM_HEIGHT;
    group.add(floor);

    // Plataforma (avental) abaixo da lona
    var apron = new THREE.Mesh(
      new THREE.CylinderGeometry(R + 0.9, R + 1.1, A.PLATFORM_HEIGHT, 8),
      new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.8 })
    );
    apron.position.y = -A.PLATFORM_HEIGHT / 2 - 0.02;
    apron.receiveShadow = true;
    group.add(apron);

    // Lona: o topo do cilindro de 8 lados usa a textura do canvas
    var sideMat = new THREE.MeshStandardMaterial({ color: 0x1f2430, roughness: 0.9 });
    var topMat = new THREE.MeshStandardMaterial({ map: matTexture(), roughness: 0.85 });
    var mat = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.12, 8), [sideMat, topMat, sideMat]);
    mat.position.y = -0.06;
    mat.receiveShadow = true;
    group.add(mat);

    // Grade (cilindro aberto de 8 lados = 8 painéis)
    var sideLen = 2 * R * Math.sin(Math.PI / 8);
    var ft = fenceTexture();
    ft.repeat.set((8 * sideLen) / 0.16, A.FENCE_HEIGHT / 0.16);
    var fence = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, A.FENCE_HEIGHT, 8, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x2a2d33,
        map: ft,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        metalness: 0.6,
        roughness: 0.45,
      })
    );
    fence.position.y = 0.1 + A.FENCE_HEIGHT / 2;
    group.add(fence);

    // Trilho superior e almofada inferior (toro de 8 segmentos = octógono)
    var rail = new THREE.Mesh(
      new THREE.TorusGeometry(R, 0.06, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f1115, roughness: 0.5, metalness: 0.3 })
    );
    rail.rotation.x = -Math.PI / 2;
    rail.position.y = 0.1 + A.FENCE_HEIGHT;
    group.add(rail);

    var pad = new THREE.Mesh(
      new THREE.TorusGeometry(R, 0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.6 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.1;
    group.add(pad);

    // Postes acolchoados nos vértices (um único InstancedMesh)
    var posts = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.1, 0.1, A.FENCE_HEIGHT + 0.25, 12),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55 }),
      8
    );
    var m = new THREE.Matrix4();
    for (var k = 0; k < 8; k++) {
      var th = (k * Math.PI) / 4;
      m.makeTranslation(R * Math.sin(th), (A.FENCE_HEIGHT + 0.25) / 2, R * Math.cos(th));
      posts.setMatrixAt(k, m);
    }
    posts.castShadow = true;
    group.add(posts);

    // Treliça de luz acima do octógono
    var truss = new THREE.Mesh(
      new THREE.TorusGeometry(R + 0.6, 0.08, 6, 8),
      new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.7 })
    );
    truss.rotation.x = -Math.PI / 2;
    truss.position.y = 6.2;
    group.add(truss);

    var lamps = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.5, 0.12, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xfff4d6 }),
      8
    );
    for (k = 0; k < 8; k++) {
      th = (k * Math.PI) / 4 + Math.PI / 8;
      m.makeTranslation((R + 0.6) * Math.sin(th), 6.1, (R + 0.6) * Math.cos(th));
      lamps.setMatrixAt(k, m);
    }
    group.add(lamps);

    buildCrowd(group, quality);
    scene.add(group);
    return group;
  };

  function buildCrowd(group, quality) {
    var rings = quality === 'low' ? C.RENDER.CROWD_RINGS_LOW : C.RENDER.CROWD_RINGS_HIGH;
    var spacing = quality === 'low' ? 0.85 : 0.62;
    var data = [];
    var tierMat = new THREE.MeshStandardMaterial({ color: 0x101217, roughness: 1 });

    for (var i = 0; i < rings; i++) {
      var radius = 8 + i * 1.15;
      var y = -A.PLATFORM_HEIGHT + 0.1 + i * 0.55;
      // degrau da arquibancada
      var tier = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.6, radius + 0.6, 0.55, 40, 1, true), tierMat);
      tier.position.y = y - 0.25;
      tier.material.side = THREE.DoubleSide;
      group.add(tier);

      var count = Math.floor((Math.PI * 2 * radius) / spacing);
      for (var j = 0; j < count; j++) {
        var a = (j / count) * Math.PI * 2;
        // corredores
        if (Math.abs(((a / (Math.PI / 2)) % 1) - 0.5) > 0.47) continue;
        data.push({
          x: Math.sin(a) * radius + (Math.random() - 0.5) * 0.12,
          z: Math.cos(a) * radius + (Math.random() - 0.5) * 0.12,
          y: y,
          rot: a + Math.PI,
          phase: Math.random() * Math.PI * 2,
          rate: 4 + Math.random() * 4,
          scale: 0.85 + Math.random() * 0.3,
        });
      }
    }

    var geo = new THREE.CylinderGeometry(0.16, 0.21, 0.8, 6);
    geo.translate(0, 0.4, 0);
    var head = new THREE.SphereGeometry(0.12, 8, 6);
    head.translate(0, 0.92, 0);
    var merged = mergeSimple([geo, head]);
    var mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    var crowd = new THREE.InstancedMesh(merged, mat, data.length);
    var color = new THREE.Color();
    for (var n = 0; n < data.length; n++) {
      var hue = Math.random();
      color.setHSL(hue, 0.35 + Math.random() * 0.3, 0.12 + Math.random() * 0.16);
      crowd.setColorAt(n, color);
    }
    crowd.frustumCulled = false;
    group.add(crowd);
    Arena.crowd = crowd;
    Arena._crowdData = data;
    Arena.updateCrowd(0, true);
  }

  /* Junta geometrias não indexadas com os mesmos atributos (position/normal). */
  function mergeSimple(geos) {
    var parts = geos.map(function (g) { return g.index ? g.toNonIndexed() : g; });
    var total = 0;
    parts.forEach(function (g) { total += g.attributes.position.count; });
    var pos = new Float32Array(total * 3);
    var nor = new Float32Array(total * 3);
    var off = 0;
    parts.forEach(function (g) {
      pos.set(g.attributes.position.array, off * 3);
      nor.set(g.attributes.normal.array, off * 3);
      off += g.attributes.position.count;
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geos.forEach(function (g) { g.dispose(); });
    parts.forEach(function (g) { g.dispose(); });
    return out;
  }

  var _m = new THREE.Matrix4();
  var _q = new THREE.Quaternion();
  var _p = new THREE.Vector3();
  var _s = new THREE.Vector3();
  var _up = new THREE.Vector3(0, 1, 0);

  /* Animação cosmética do público: pula mais quando a luta esquenta. */
  Arena.updateCrowd = function (t, force) {
    var crowd = Arena.crowd;
    if (!crowd) return;
    Arena._frame++;
    // Em qualidade baixa, atualiza a cada 2 frames.
    if (!force && MMA.Render.quality === 'low' && Arena._frame % 2) return;
    var data = Arena._crowdData;
    var amp = 0.03 + Arena.excitement * 0.22;
    for (var i = 0; i < data.length; i++) {
      var d = data[i];
      var hop = Math.max(0, Math.sin(t * d.rate + d.phase)) * amp;
      _p.set(d.x, d.y + hop, d.z);
      _q.setFromAxisAngle(_up, d.rot);
      _s.set(d.scale, d.scale, d.scale);
      _m.compose(_p, _q, _s);
      crowd.setMatrixAt(i, _m);
    }
    crowd.instanceMatrix.needsUpdate = true;
  };

  Arena.update = function (t, dt) {
    Arena.excitement += (0.2 - Arena.excitement) * MMA.utils.damp(0.35, dt);
    Arena.updateCrowd(t, false);
  };

  Arena.excite = function (amount) {
    Arena.excitement = Math.min(1, Arena.excitement + amount);
  };
})(window.MMA);
