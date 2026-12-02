/*
 * Câmera em terceira pessoa: atrás e acima do ombro do jogador, mirando um
 * ponto entre os dois lutadores para manter ambos enquadrados. Mouse/arrasto
 * aplicam um offset de órbita que volta sozinho para 0 após um tempo parado.
 */
(function (MMA) {
  'use strict';

  var C = MMA.CONFIG.CAMERA;
  var U = MMA.utils;

  var _dir = new THREE.Vector3();
  var _right = new THREE.Vector3();
  var _desired = new THREE.Vector3();
  var _target = new THREE.Vector3();
  var _a = new THREE.Vector3();
  var _b = new THREE.Vector3();

  function ThirdPersonCamera(camera) {
    this.cam = camera;
    this.pos = new THREE.Vector3(0, 3, 6);
    this.target = new THREE.Vector3(0, 1.2, 0);
    this.yawOff = 0;
    this.pitchOff = 0;
    this.idleTime = 99;
    this.shakeAmt = 0;
    this.zoom = 0; // 0..1 (KO/knockdown)
    this.zoomHold = 0;
    this.groundBlend = 0;
    this.invertY = false;
    this.menuAngle = 0;
    this._snap = true;
  }

  ThirdPersonCamera.prototype.snap = function () {
    this._snap = true;
    this.yawOff = 0;
    this.pitchOff = 0;
    this.zoom = 0;
  };

  ThirdPersonCamera.prototype.addShake = function (amount) {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  };

  ThirdPersonCamera.prototype.punchZoom = function (amount, holdSec) {
    this.zoom = Math.max(this.zoom, amount);
    this.zoomHold = Math.max(this.zoomHold, holdSec || 0);
  };

  /* Base da câmera projetada no plano horizontal (frente/direita da tela). */
  ThirdPersonCamera.prototype.getMoveBasis = function (outFwd, outRight) {
    outFwd.subVectors(this.target, this.pos);
    outFwd.y = 0;
    if (outFwd.lengthSq() < 1e-6) outFwd.set(0, 0, 1);
    outFwd.normalize();
    // direita = frente × cima
    outRight.set(-outFwd.z, 0, outFwd.x);
  };

  ThirdPersonCamera.prototype.update = function (dt, player, opponent, look) {
    // Órbita manual
    if (look && (look.dx !== 0 || look.dy !== 0)) {
      this.yawOff -= look.dx;
      this.pitchOff += this.invertY ? -look.dy : look.dy;
      this.idleTime = 0;
    } else {
      this.idleTime += dt;
    }
    this.yawOff = U.clamp(this.yawOff, -C.YAW_MAX, C.YAW_MAX);
    this.pitchOff = U.clamp(this.pitchOff, C.PITCH_MIN, C.PITCH_MAX);
    if (this.idleTime > C.RETURN_DELAY) {
      var k = U.damp(C.RETURN_K, dt);
      this.yawOff += (0 - this.yawOff) * k;
      this.pitchOff += (0 - this.pitchOff) * k;
    }

    // Mais alto e mais de lado quando a luta vai para o chão ou para o clinch.
    var wantGround = player.isGrappling() || opponent.isGrappling() || player.isDown() || opponent.isDown() ? 1 : 0;
    this.groundBlend += (wantGround - this.groundBlend) * U.damp(3, dt);
    var g = this.groundBlend;

    // Direção base: do oponente para o jogador (câmera fica atrás do jogador).
    _dir.subVectors(player.pos, opponent.pos);
    _dir.y = 0;
    if (_dir.lengthSq() < 1e-6) _dir.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    _dir.normalize();
    var sep = player.pos.distanceTo(opponent.pos);

    // Gira pelo ângulo base (diagonal) + órbita manual
    var yaw = C.BASE_YAW + this.yawOff;
    var cy = Math.cos(yaw);
    var sy = Math.sin(yaw);
    var dx = _dir.x * cy - _dir.z * sy;
    var dz = _dir.x * sy + _dir.z * cy;
    _dir.set(dx, 0, dz);
    // câmera olha para -dir; direita da câmera = (dir.z, 0, -dir.x)
    _right.set(_dir.z, 0, -_dir.x);

    var dist = U.lerp(C.DIST, C.GROUND_DIST, g) + Math.max(0, sep - 1.5) * C.SEPARATION_PULLBACK;
    var height = U.lerp(C.HEIGHT, C.GROUND_HEIGHT, g);
    var side = U.lerp(C.SIDE, C.GROUND_SIDE, g);
    dist *= 1 - this.zoom * 0.25;

    var hDist = dist * Math.cos(this.pitchOff);
    height += dist * Math.sin(this.pitchOff);

    // Âncora: meio-termo entre o jogador e o centro da ação quando no chão.
    _a.copy(player.pos);
    if (g > 0) {
      _b.addVectors(player.pos, opponent.pos).multiplyScalar(0.5);
      _a.lerp(_b, g * 0.6);
    }
    _desired.copy(_a).addScaledVector(_dir, hDist).addScaledVector(_right, side);
    _desired.y = height;

    // Nunca sair do octógono; ao bater no limite, sobe um pouco.
    var pushed = MMA.Arena.clampInside(_desired, MMA.CONFIG.ARENA.CAMERA_MARGIN);
    _desired.y += pushed * 0.6;

    // Alvo: ponto entre os dois peitos, com peso para o oponente.
    _a.copy(player.pos);
    _a.y = player.focusHeight();
    _b.copy(opponent.pos);
    _b.y = opponent.focusHeight();
    _target.copy(_a).lerp(_b, C.TARGET_WEIGHT);

    if (this._snap) {
      this.pos.copy(_desired);
      this.target.copy(_target);
      this._snap = false;
    } else {
      this.pos.lerp(_desired, U.damp(C.FOLLOW_K, dt));
      this.target.lerp(_target, U.damp(C.FOLLOW_K * 1.5, dt));
    }

    this._apply(dt);
  };

  /* Câmera do menu: órbita lenta ao redor do octógono. */
  ThirdPersonCamera.prototype.updateMenu = function (dt) {
    this.menuAngle += dt * C.MENU_SPEED;
    _desired.set(Math.sin(this.menuAngle) * C.MENU_RADIUS, C.MENU_HEIGHT, Math.cos(this.menuAngle) * C.MENU_RADIUS);
    _target.set(0, 1.0, 0);
    if (this._snap) {
      this.pos.copy(_desired);
      this.target.copy(_target);
      this._snap = false;
    } else {
      this.pos.lerp(_desired, U.damp(2, dt));
      this.target.lerp(_target, U.damp(2, dt));
    }
    this.zoom = 0;
    this._apply(dt);
  };

  ThirdPersonCamera.prototype._apply = function (dt) {
    var cam = this.cam;
    cam.position.copy(this.pos);
    if (this.shakeAmt > 0.0005) {
      cam.position.x += (Math.random() - 0.5) * this.shakeAmt;
      cam.position.y += (Math.random() - 0.5) * this.shakeAmt;
      cam.position.z += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt *= Math.exp(-8 * dt);
    }
    cam.lookAt(this.target);

    if (this.zoomHold > 0) this.zoomHold -= dt;
    else this.zoom += (0 - this.zoom) * U.damp(2, dt);
    var fov = C.FOV - this.zoom * C.KO_ZOOM_FOV;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  };

  MMA.ThirdPersonCamera = ThirdPersonCamera;
})(window.MMA);
