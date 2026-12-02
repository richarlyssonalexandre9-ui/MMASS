/*
 * Boneco procedural: hierarquia de THREE.Group (juntas) com malhas simples.
 * Coluna, pescoço e cabeça usam FK (rotações da pose). Braços e pernas usam
 * IK analítico de 2 ossos: a pose define alvos de mão/pé no espaço do root.
 *
 * Convenções: o lutador olha para +Z; o lado ESQUERDO dele é +X; Y para cima.
 * Membros apontam para -Y na pose de repouso.
 */
(function (MMA) {
  'use strict';

  var V3 = THREE.Vector3;
  var Q = THREE.Quaternion;

  var DIM = (MMA.RIG_DIM = {
    hipX: 0.1,
    hipY: -0.03,
    thigh: 0.44,
    shin: 0.43,
    spine: 0.08,
    chest: 0.18,
    neck: 0.3,
    head: 0.08,
    shoulderX: 0.2,
    shoulderY: 0.26,
    upperArm: 0.3,
    foreArm: 0.26,
  });

  // Temporários reutilizados (nada de `new` no hot loop).
  var _S = new V3(), _T = new V3(), _P = new V3(), _n = new V3(), _bend = new V3();
  var _E = new V3(), _u = new V3(), _f = new V3(), _x = new V3(), _y = new V3(), _z = new V3();
  var _end = new V3(), _m = new THREE.Matrix4();
  var _qParent = new Q(), _qUpper = new Q(), _qLower = new Q(), _qTmp = new Q();

  function std(color, rough) {
    return new THREE.MeshStandardMaterial({ color: color, roughness: rough === undefined ? 0.6 : rough });
  }

  function Rig(look) {
    var self = this;
    this.look = look;
    this.geometries = [];
    this.materials = [];
    this.meshes = [];

    var build = look.build || 1;
    this.mat = {
      skin: std(look.skin, 0.55),
      shorts: std(look.shortsColor || look.shorts, 0.75),
      gloves: std(look.gloves, 0.45),
      hair: std(look.hair, 0.9),
      dark: std('#0b0b0c', 0.6),
      eye: new THREE.MeshBasicMaterial({ color: 0x101010 }),
    };
    Object.keys(this.mat).forEach(function (k) { self.materials.push(self.mat[k]); });
    this.mat.skin.emissive = new THREE.Color(0xff2a10);
    this.mat.skin.emissiveIntensity = 0;
    this.flashAmt = 0;

    var root = (this.root = new THREE.Group());
    root.name = 'fighter';

    var J = (this.j = {});
    function joint(name, parent, x, y, z) {
      var g = new THREE.Group();
      g.name = name;
      g.position.set(x, y, z);
      parent.add(g);
      J[name] = g;
      return g;
    }

    var hips = joint('hips', root, 0, 0.88, 0);
    var spine = joint('spine', hips, 0, DIM.spine, 0);
    var chest = joint('chest', spine, 0, DIM.chest, 0);
    var neck = joint('neck', chest, 0, DIM.neck, 0);
    var head = joint('head', neck, 0, DIM.head, 0);

    ['L', 'R'].forEach(function (side) {
      var sx = side === 'L' ? 1 : -1;
      var ua = joint('upperArm' + side, chest, sx * DIM.shoulderX, DIM.shoulderY, 0);
      var fa = joint('foreArm' + side, ua, 0, -DIM.upperArm, 0);
      joint('hand' + side, fa, 0, -DIM.foreArm, 0);
      var th = joint('thigh' + side, hips, sx * DIM.hipX, DIM.hipY, 0);
      var sh = joint('shin' + side, th, 0, -DIM.thigh, 0);
      joint('foot' + side, sh, 0, -DIM.shin, 0);
    });

    // ---------- Malhas ----------
    var M = this.mat;
    function add(parent, geo, mat, x, y, z, sx, sy, sz) {
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x || 0, y || 0, z || 0);
      if (sx) mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      parent.add(mesh);
      self.geometries.push(geo);
      self.meshes.push(mesh);
      return mesh;
    }
    function capsule(r, len) {
      return new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10);
    }

    // quadril/calção
    var pelvis = add(hips, capsule(0.14, 0.12), M.shorts, 0, -0.02, 0, 1.0, 1.0 * build, 0.85);
    pelvis.rotation.z = Math.PI / 2;
    add(hips, new THREE.CylinderGeometry(0.155 * build, 0.15 * build, 0.05, 14), M.dark, 0, 0.06, 0, 1, 1, 0.8); // cós
    // abdômen e peito
    add(spine, capsule(0.13 * build, 0.1), M.skin, 0, 0.08, 0, 1.15, 1, 0.8);
    add(chest, capsule(0.165, 0.12), M.skin, 0, 0.15, 0.0, 1.4 * build, 1, 0.82);
    // ombros (deltoides)
    add(chest, new THREE.SphereGeometry(0.075 * build, 10, 8), M.skin, DIM.shoulderX, DIM.shoulderY - 0.01, 0);
    add(chest, new THREE.SphereGeometry(0.075 * build, 10, 8), M.skin, -DIM.shoulderX, DIM.shoulderY - 0.01, 0);
    // pescoço e cabeça
    add(neck, new THREE.CylinderGeometry(0.055 * build, 0.065 * build, 0.12, 10), M.skin, 0, 0.04, 0);
    add(head, new THREE.SphereGeometry(0.115, 16, 12), M.skin, 0, 0.12, 0, 0.92, 1.08, 1);
    add(head, new THREE.BoxGeometry(0.03, 0.045, 0.04), M.skin, 0, 0.1, 0.115); // nariz
    add(head, new THREE.SphereGeometry(0.014, 6, 4), M.eye, 0.04, 0.145, 0.1);
    add(head, new THREE.SphereGeometry(0.014, 6, 4), M.eye, -0.04, 0.145, 0.1);
    add(head, new THREE.SphereGeometry(0.03, 6, 6), M.skin, 0.105, 0.12, 0, 0.6, 1, 0.8); // orelhas
    add(head, new THREE.SphereGeometry(0.03, 6, 6), M.skin, -0.105, 0.12, 0, 0.6, 1, 0.8);
    if (look.hairStyle !== 'bald') {
      var hairGeo = new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, look.hairStyle === 'top' ? Math.PI * 0.32 : Math.PI * 0.5);
      add(head, hairGeo, M.hair, 0, 0.135, -0.008, 0.95, 1.05, 1.03);
    }

    ['L', 'R'].forEach(function (side) {
      // braço
      add(J['upperArm' + side], capsule(0.055 * build, DIM.upperArm - 0.1), M.skin, 0, -DIM.upperArm / 2, 0);
      add(J['foreArm' + side], capsule(0.046 * build, DIM.foreArm - 0.09), M.skin, 0, -DIM.foreArm / 2, 0);
      add(J['foreArm' + side], new THREE.SphereGeometry(0.05 * build, 8, 6), M.skin, 0, 0, 0); // cotovelo
      add(J['hand' + side], new THREE.SphereGeometry(0.068, 12, 10), M.gloves, 0, -0.05, 0.005, 1, 1.15, 1.2);
      add(J['hand' + side], new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10), M.gloves, 0, 0.0, 0);
      // perna
      add(J['thigh' + side], capsule(0.08 * build, DIM.thigh - 0.12), M.skin, 0, -DIM.thigh / 2, 0);
      add(J['thigh' + side], new THREE.CylinderGeometry(0.1 * build, 0.095 * build, 0.2, 12), M.shorts, 0, -0.08, 0);
      add(J['shin' + side], capsule(0.058 * build, DIM.shin - 0.1), M.skin, 0, -DIM.shin / 2, 0);
      add(J['shin' + side], new THREE.SphereGeometry(0.068 * build, 8, 6), M.skin, 0, 0, 0); // joelho
      add(J['foot' + side], new THREE.BoxGeometry(0.09, 0.06, 0.22), M.skin, 0, -0.035, 0.05);
    });

    // Sombra falsa (disco) para quando as sombras reais estão desligadas.
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g2 = c.getContext('2d');
    var grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g2.fillStyle = grad;
    g2.fillRect(0, 0, 64, 64);
    this.blobTex = new THREE.CanvasTexture(c);
    var blobGeo = new THREE.PlaneGeometry(1, 1);
    var blobMat = new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, depthWrite: false });
    this.blob = new THREE.Mesh(blobGeo, blobMat);
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.position.y = 0.012;
    this.blob.scale.set(0.9, 0.9, 1);
    this.blob.renderOrder = 1;
    root.add(this.blob);
    this.geometries.push(blobGeo);
    this.materials.push(blobMat);
  }

  Rig.prototype.setTransform = function (pos, yaw) {
    this.root.position.set(pos.x, 0, pos.z);
    this.root.rotation.set(0, yaw, 0);
  };

  /* Resolve uma cadeia de 2 ossos. Retorna o quaternion de mundo do osso inferior. */
  Rig.prototype._solveLimb = function (upper, lower, lenA, lenB, target, pole) {
    var root = this.root;
    _S.setFromMatrixPosition(upper.matrixWorld);
    _T.copy(target).applyMatrix4(root.matrixWorld);
    _P.copy(pole).applyQuaternion(root.quaternion).normalize();

    _n.subVectors(_T, _S);
    var d = _n.length();
    if (d < 1e-5) {
      _n.set(0, -1, 0);
      d = 1e-5;
    } else {
      _n.divideScalar(d);
    }
    var maxD = (lenA + lenB) * 0.9995;
    var minD = Math.abs(lenA - lenB) + 0.02;
    if (d > maxD) d = maxD;
    if (d < minD) d = minD;

    var a = (lenA * lenA - lenB * lenB + d * d) / (2 * d);
    var h = Math.sqrt(Math.max(0, lenA * lenA - a * a));

    _bend.copy(_P).addScaledVector(_n, -_P.dot(_n));
    if (_bend.lengthSq() < 1e-8) {
      _bend.set(0, 0, 1).applyQuaternion(root.quaternion);
      _bend.addScaledVector(_n, -_bend.dot(_n));
      if (_bend.lengthSq() < 1e-8) _bend.set(1, 0, 0);
    }
    _bend.normalize();

    _E.copy(_S).addScaledVector(_n, a).addScaledVector(_bend, h);
    _end.copy(_S).addScaledVector(_n, d);
    _u.subVectors(_E, _S).normalize();
    _f.subVectors(_end, _E).normalize();

    // eixo da dobradiça (perpendicular ao plano de dobra)
    _x.crossVectors(_n, _bend).normalize();

    // osso superior: -Y local aponta para o cotovelo/joelho
    _y.copy(_u).negate();
    _z.crossVectors(_x, _y);
    _m.makeBasis(_x, _y, _z);
    _qUpper.setFromRotationMatrix(_m);
    upper.parent.getWorldQuaternion(_qParent);
    upper.quaternion.copy(_qParent.invert()).multiply(_qUpper);

    // osso inferior
    _y.copy(_f).negate();
    _z.crossVectors(_x, _y);
    _m.makeBasis(_x, _y, _z);
    _qLower.setFromRotationMatrix(_m);
    lower.quaternion.copy(_qTmp.copy(_qUpper).invert()).multiply(_qLower);
    return _qLower;
  };

  Rig.prototype.applyPose = function (p) {
    var J = this.j;
    J.hips.position.copy(p.hipsPos);
    J.hips.quaternion.copy(p.hips);
    J.spine.quaternion.copy(p.spine);
    J.chest.quaternion.copy(p.chest);
    J.neck.quaternion.copy(p.neck);
    J.head.quaternion.copy(p.head);

    this.root.updateMatrixWorld(true);

    this._solveLimb(J.upperArmL, J.foreArmL, DIM.upperArm, DIM.foreArm, p.handL, p.elbowL);
    this._solveLimb(J.upperArmR, J.foreArmR, DIM.upperArm, DIM.foreArm, p.handR, p.elbowR);

    var q = this._solveLimb(J.thighL, J.shinL, DIM.thigh, DIM.shin, p.footL, p.kneeL);
    _qTmp.copy(q).invert();
    J.footL.quaternion.copy(_qTmp).multiply(_qParent.copy(this.root.quaternion).multiply(p.footRotL));

    q = this._solveLimb(J.thighR, J.shinR, DIM.thigh, DIM.shin, p.footR, p.kneeR);
    _qTmp.copy(q).invert();
    J.footR.quaternion.copy(_qTmp).multiply(_qParent.copy(this.root.quaternion).multiply(p.footRotR));

    // sombra falsa segue o quadril
    this.blob.position.x = p.hipsPos.x;
    this.blob.position.z = p.hipsPos.z;

    this.root.updateMatrixWorld(true);
  };

  /* Pontos nomeados em espaço de mundo (hitboxes, câmera, efeitos). */
  var POINTS = {
    handL: ['handL', 0, -0.05, 0.01],
    handR: ['handR', 0, -0.05, 0.01],
    footL: ['footL', 0, -0.03, 0.08],
    footR: ['footR', 0, -0.03, 0.08],
    shinL: ['shinL', 0, -0.28, 0.03],
    shinR: ['shinR', 0, -0.28, 0.03],
    kneeL: ['shinL', 0, 0, 0.05],
    kneeR: ['shinR', 0, 0, 0.05],
    head: ['head', 0, 0.12, 0.01],
    chest: ['chest', 0, 0.14, 0.02],
    belly: ['spine', 0, 0.06, 0.02],
    thighL: ['thighL', 0, -0.22, 0],
    thighR: ['thighR', 0, -0.22, 0],
    shinMidL: ['shinL', 0, -0.2, 0],
    shinMidR: ['shinR', 0, -0.2, 0],
    hips: ['hips', 0, 0, 0],
  };

  Rig.prototype.point = function (name, out) {
    var def = POINTS[name];
    return out.set(def[1], def[2], def[3]).applyMatrix4(this.j[def[0]].matrixWorld);
  };

  Rig.prototype.flash = function (amount) {
    this.flashAmt = Math.max(this.flashAmt, amount);
  };

  Rig.prototype.update = function (dt) {
    if (this.flashAmt > 0.001) {
      this.flashAmt *= Math.exp(-14 * dt);
      this.mat.skin.emissiveIntensity = this.flashAmt;
    } else if (this.mat.skin.emissiveIntensity !== 0) {
      this.flashAmt = 0;
      this.mat.skin.emissiveIntensity = 0;
    }
    this.blob.visible = !MMA.Render.shadowsOn;
  };

  Rig.prototype.dispose = function () {
    if (this.root.parent) this.root.parent.remove(this.root);
    this.geometries.forEach(function (g) { g.dispose(); });
    this.materials.forEach(function (m) { m.dispose(); });
    if (this.blobTex) this.blobTex.dispose();
  };

  MMA.Rig = Rig;
})(window.MMA);
