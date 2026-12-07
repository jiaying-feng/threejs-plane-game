import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, damp } from '../core/Utils.js';

export class AimSystem {
  constructor() {
    this.direction = new THREE.Vector3(0, 0, -1);
    this.locked = false;
    this.focus = 0;
    this.targetDistance = CONFIG.aim.distance;
    this.spreadScale = 1;
    this.screenX = 0;
    this.screenY = 0;
    this.crossSize = CONFIG.aim.crossSizeNear;
    this.target = null;

    this._muzzle = new THREE.Vector3();
    this._basePoint = new THREE.Vector3();
    this._baseDir = new THREE.Vector3();
    this._targetDir = new THREE.Vector3();
    this._desiredDir = new THREE.Vector3();
    this._aimPoint = new THREE.Vector3();
    this._projected = new THREE.Vector3();
    this._aimReady = false;
    this._crossReady = false;
  }

  reset() {
    this.direction.set(0, 0, -1);
    this.locked = false;
    this.focus = 0;
    this.targetDistance = CONFIG.aim.distance;
    this.spreadScale = 1;
    this.target = null;
    this._aimReady = false;
    this._crossReady = false;
  }

  update(dt, { player, camera, enemies, boss, width, height }) {
    const cfg = CONFIG.aim;
    const w = Math.max(1, width);
    const h = Math.max(1, height);

    const muzzle = this._muzzle.copy(player.position);
    muzzle.z -= 0.9;
    this._basePoint.set(player.desiredTarget.x, player.desiredTarget.y, muzzle.z - cfg.distance);
    this._baseDir.copy(this._basePoint).sub(muzzle).normalize();

    camera.updateMatrixWorld();

    let best = null;
    let bestScore = Infinity;
    let bestStrength = 0;

    const consider = (entity, isBoss = false) => {
      if (!entity) return;
      if (isBoss ? !entity.active : !entity.alive) return;
      const position = entity.position;
      if (position.z >= muzzle.z - 1) return;

      this._projected.copy(position).project(camera);
      if (this._projected.z < -1 || this._projected.z > 1) return;
      if (
        Math.abs(this._projected.x) > cfg.offscreenTolerance ||
        Math.abs(this._projected.y) > cfg.offscreenTolerance
      ) return;

      const travel = (position.z - muzzle.z) / this._baseDir.z;
      const predictedX = muzzle.x + this._baseDir.x * travel;
      const predictedY = muzzle.y + this._baseDir.y * travel;
      const worldError = Math.hypot(position.x - predictedX, position.y - predictedY);

      const depth = Math.max(1, -position.z);
      let assistWorld = cfg.assistWorldMin + depth * cfg.assistWorldPerDepth;
      if (entity === this.target) assistWorld *= cfg.lockHysteresis;
      if (worldError > assistWorld) return;

      const closeness = 1 - worldError / assistWorld;
      const depthFactor = clamp(
        depth / cfg.depthReference,
        cfg.depthFactorMin,
        cfg.depthFactorMax,
      );
      const strength = clamp(
        closeness * depthFactor * cfg.snapStrength,
        0,
        cfg.maxSnap,
      );
      const score = worldError / assistWorld;
      if (score >= bestScore) return;

      bestScore = score;
      bestStrength = strength;
      best = {
        entity,
        position,
        distance: muzzle.distanceTo(position),
        isBoss,
      };
    };

    for (const enemy of enemies) consider(enemy);
    consider(boss, true);

    if (best) {
      this._targetDir.copy(best.position).sub(muzzle).normalize();
      this._desiredDir.copy(this._baseDir).lerp(this._targetDir, bestStrength).normalize();
      this.locked = true;
      this.target = best.entity;
      this.targetDistance = damp(this.targetDistance, best.distance, cfg.aimLambda, dt);
      this.focus = damp(this.focus, bestStrength, cfg.aimLambda, dt);
    } else {
      this._desiredDir.copy(this._baseDir);
      this.locked = false;
      this.target = null;
      this.targetDistance = damp(this.targetDistance, cfg.distance, cfg.aimLambda, dt);
      this.focus = damp(this.focus, 0, cfg.aimLambda, dt);
    }

    this._desiredDir.x = clamp(this._desiredDir.x, -cfg.maxSlopeX, cfg.maxSlopeX);
    this._desiredDir.y = clamp(this._desiredDir.y, -cfg.maxSlopeY, cfg.maxSlopeY);
    this._desiredDir.normalize();

    if (!this._aimReady) {
      this.direction.copy(this._desiredDir);
      this._aimReady = true;
    } else {
      this.direction.lerp(this._desiredDir, 1 - Math.exp(-cfg.aimLambda * dt)).normalize();
    }

    this.spreadScale = clamp(
      1 - cfg.spreadConvergence * this.focus,
      cfg.minSpreadScale,
      1,
    );

    this._aimPoint.copy(muzzle).addScaledVector(this.direction, cfg.distance);
    this._projected.copy(this._aimPoint).project(camera);
    const targetX = (this._projected.x * 0.5 + 0.5) * w;
    const targetY = (-this._projected.y * 0.5 + 0.5) * h;
    if (!this._crossReady) {
      this.screenX = targetX;
      this.screenY = targetY;
      this._crossReady = true;
    } else {
      this.screenX = damp(this.screenX, targetX, cfg.crosshairLambda, dt);
      this.screenY = damp(this.screenY, targetY, cfg.crosshairLambda, dt);
    }

    const distanceBlend = clamp((this.targetDistance - 12) / (80 - 12), 0, 1);
    this.crossSize = cfg.crossSizeNear + (cfg.crossSizeFar - cfg.crossSizeNear) * distanceBlend;
  }
}
