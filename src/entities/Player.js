import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { ShipFactory } from '../factories/ShipFactory.js';
import { clamp, damp } from '../core/Utils.js';

export class Player {
  constructor(input) {
    this.input = input;
    this.object = ShipFactory.createPlayer();
    this.target = new THREE.Vector3(0, 0, 0);
    this.desiredTarget = new THREE.Vector3(0, 0, 0);
    this.controlSource = 'none';
    this.roll = 0;
    this.pitch = 0;
    this.invulnerable = 0;
    this.alive = true;
    this.weaponLevel = 1;
    this.fireTimer = 0;
    this.shouldFire = false;
    this.maxHp = 5;
    this.hp = this.maxHp;
    this.shield = 0;
    this.speedBoostTimer = 0;
  }

  update(dt, elapsed) {
    const speedBoost = this.speedBoostTimer > 0 ? 1.7 : 1;
    if (this.speedBoostTimer > 0) this.speedBoostTimer -= dt;

    const keyX =
      (this.input.isDown('KeyD', 'ArrowRight') ? 1 : 0) -
      (this.input.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const keyY =
      (this.input.isDown('KeyW', 'ArrowUp') ? 1 : 0) -
      (this.input.isDown('KeyS', 'ArrowDown') ? 1 : 0);

    const orientation = this.input.orientation;
    let source = 'hold';
    if (keyX || keyY) {
      source = 'keyboard';
      this.desiredTarget.x += keyX * CONFIG.player.speed * speedBoost * dt;
      this.desiredTarget.y += keyY * CONFIG.player.speed * speedBoost * dt;
    } else if (this.input.pointerDown && this.input.mouse.active) {
      source = 'pointer';
      this.desiredTarget.x = this.input.mouse.x * CONFIG.world.boundX;
      this.desiredTarget.y = this.input.mouse.y * CONFIG.world.boundY;
    } else if (orientation.active && (orientation.x !== 0 || orientation.y !== 0)) {
      source = 'tilt';
      const tiltSpeed = CONFIG.player.speed * CONFIG.player.tiltSpeedMultiplier * speedBoost;
      this.desiredTarget.x += orientation.x * tiltSpeed * dt;
      this.desiredTarget.y += orientation.y * tiltSpeed * dt;
    } else if (this.input.mouse.active) {
      source = 'pointer';
      this.desiredTarget.x = this.input.mouse.x * CONFIG.world.boundX;
      this.desiredTarget.y = this.input.mouse.y * CONFIG.world.boundY;
    }
    this.controlSource = source;

    this.desiredTarget.x = clamp(this.desiredTarget.x, -CONFIG.world.boundX, CONFIG.world.boundX);
    this.desiredTarget.y = clamp(this.desiredTarget.y, -CONFIG.world.boundY, CONFIG.world.boundY);
    const targetLambda =
      source === 'pointer'
        ? CONFIG.player.pointerTargetLambda
        : source === 'keyboard'
          ? 12
          : CONFIG.player.tiltTargetLambda;
    this.target.x = damp(this.target.x, this.desiredTarget.x, targetLambda, dt);
    this.target.y = damp(this.target.y, this.desiredTarget.y, targetLambda, dt);

    const position = this.object.position;
    const lambda =
      (source === 'pointer' ? CONFIG.player.pointerFollowLambda : CONFIG.player.followLambda) *
      speedBoost;
    position.x = damp(position.x, this.target.x, lambda, dt);
    position.y = damp(position.y, this.target.y, lambda, dt);

    const desiredRoll = clamp(
      (this.target.x - position.x) * -0.18,
      -CONFIG.player.tiltMax,
      CONFIG.player.tiltMax,
    );
    const desiredPitch = clamp(
      (this.target.y - position.y) * 0.14,
      -CONFIG.player.pitchMax,
      CONFIG.player.pitchMax,
    );
    this.roll = damp(this.roll, desiredRoll, 8, dt);
    this.pitch = damp(this.pitch, desiredPitch, 8, dt);
    this.object.rotation.z = this.roll;
    this.object.rotation.x = this.pitch;

    const flames = this.object.userData.flames || [];
    flames.forEach((flame, index) => {
      flame.scale.y = 0.85 + Math.sin(elapsed * 20 + index * 1.7) * 0.22;
    });

    if (this.invulnerable > 0) {
      this.invulnerable -= dt;
      this.object.visible = Math.floor(this.invulnerable * 12) % 2 === 0;
    } else {
      this.object.visible = true;
    }

    this.fireTimer -= dt;
    this.shouldFire = false;
    if (this.fireTimer <= 0) {
      this.fireTimer = CONFIG.player.fireInterval[this.weaponLevel - 1];
      this.shouldFire = true;
    }
  }

  upgradeWeapon() {
    if (this.weaponLevel < 3) this.weaponLevel++;
  }

  addShield(max = 5) {
    this.shield = Math.min(max, this.shield + 1);
  }

  heal() {
    this.hp = Math.min(this.maxHp, this.hp + 1);
  }

  get position() {
    return this.object.position;
  }
}
