/*
 * Controller do jogador: converte o InputState em Intent (direção no mundo).
 * Movimento com lock-on no eixo da luta: W = avançar até o oponente,
 * S = recuar, A/D = circular. Como a câmera fica atrás do jogador (em diagonal),
 * isso coincide com "para dentro da tela" e esquerda/direita da tela.
 * Mesma interface do AIController: getIntent(self, opp).
 */
(function (MMA) {
  'use strict';

  var _fwd = new THREE.Vector3();
  var _right = new THREE.Vector3();

  function PlayerController(cameraRig) {
    this.cameraRig = cameraRig;
    this.input = MMA.Input.createState();
    this.intent = { move: { x: 0, z: 0 }, pressed: new Set(), held: new Set() };
  }

  PlayerController.prototype.setInput = function (state) {
    this.input = state;
  };

  PlayerController.prototype.getIntent = function (self, opp) {
    var inp = this.input;
    var it = this.intent;
    if (self && opp) {
      _fwd.subVectors(opp.pos, self.pos);
      _fwd.y = 0;
      if (_fwd.lengthSq() < 1e-6) self.forward(_fwd);
      _fwd.normalize();
      // direita do lutador quando olha para _fwd (= direita da tela com a câmera atrás)
      _right.set(-_fwd.z, 0, _fwd.x);
    } else {
      this.cameraRig.getMoveBasis(_fwd, _right);
    }
    var x = _right.x * inp.move.x + _fwd.x * inp.move.y;
    var z = _right.z * inp.move.x + _fwd.z * inp.move.y;
    var len = Math.sqrt(x * x + z * z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    it.move.x = x;
    it.move.z = z;
    it.pressed = inp.pressed;
    it.held = inp.held;
    return it;
  };

  MMA.PlayerController = PlayerController;
})(window.MMA);
