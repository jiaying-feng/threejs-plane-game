import * as THREE from 'three';
import { ObjectPool } from '../core/ObjectPool.js';
import { Bullet } from '../entities/Bullet.js';
import { CONFIG } from '../config.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const DEFAULT_AIM = new THREE.Vector3(0, 0, -1);

export class BulletSystem {
  constructor(scene) {
    this.scene = scene;
    this.pool = new ObjectPool({
      create: () => new Bullet(scene),
      onSpawn: (bullet, options) => bullet.activate(options),
      onDespawn: (bullet) => bullet.deactivate(),
    });
    this._position = new THREE.Vector3();
    this._velocity = new THREE.Vector3();
    this._direction = new THREE.Vector3();
    this._baseVelocity = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
  }

  fireHero(player, level = 1, damageMultiplier = 1, speedMultiplier = 1, aim = null) {
    const speed = (level === 1 ? 55 : 28) * speedMultiplier;
    const origin = player.position;
    const direction = this._direction.copy(aim?.direction || DEFAULT_AIM);
    if (direction.lengthSq() < 1e-6) direction.copy(DEFAULT_AIM);
    direction.normalize();
    const spreadScale = aim?.spreadScale ?? 1;

    const right = this._right.crossVectors(direction, WORLD_UP);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = this._up.crossVectors(right, direction).normalize();
    const baseVelocity = this._baseVelocity.copy(direction).multiplyScalar(speed);
    const muzzleZ = origin.z - 0.9;

    const spawn = (offset, velocity, damage) => {
      this._position.set(
        origin.x + right.x * offset,
        origin.y + right.y * offset,
        muzzleZ + right.z * offset,
      );
      this._velocity.copy(velocity);
      this.pool.spawn({
        position: this._position,
        velocity: this._velocity,
        fromHero: true,
        damage: damage * damageMultiplier,
        color: CONFIG.colors.bullet,
        radius: 0.09,
      });
    };

    if (level === 1) {
      spawn(0, baseVelocity, CONFIG.weapon.damage[0]);
      return;
    }

    if (level === 2) {
      for (const dx of [-0.38, 0, 0.38]) {
        const velocity = this._velocity
          .copy(baseVelocity)
          .addScaledVector(right, dx * 2.2 * spreadScale);
        spawn(dx * spreadScale, velocity, CONFIG.weapon.damage[1]);
      }
      return;
    }

    const count = 5;
    const spread = 0.262 * spreadScale;
    for (let i = 0; i < count; i++) {
      const angle = -spread / 2 + (spread * i) / (count - 1);
      const velocity = this._velocity
        .copy(direction)
        .applyAxisAngle(up, angle)
        .multiplyScalar(speed);
      spawn(Math.sin(angle) * 0.9, velocity, CONFIG.weapon.damage[2]);
    }
  }

  fireEnemy(position, target, speed = 12, damage = 1) {
    this._position.copy(position);
    this._velocity.copy(target).sub(position).normalize().multiplyScalar(speed);
    this.pool.spawn({
      position: this._position,
      velocity: this._velocity,
      fromHero: false,
      damage,
      color: CONFIG.colors.enemyBullet,
      radius: 0.11,
    });
  }

  fireFan(position, target, count, spread, speed, damage, color, radius) {
    const direction = new THREE.Vector3().copy(target).sub(position).normalize();
    const axis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const angle = -spread / 2 + (spread * i) / (count - 1);
      const velocity = direction.clone().applyAxisAngle(axis, angle).multiplyScalar(speed);
      this.pool.spawn({
        position,
        velocity,
        fromHero: false,
        damage,
        color,
        radius,
      });
    }
  }

  despawn(bullet) {
    this.pool.despawn(bullet);
  }

  clearEnemyBullets() {
    for (let i = this.pool.active.length - 1; i >= 0; i--) {
      const bullet = this.pool.active[i];
      if (!bullet.fromHero) this.pool.despawn(bullet);
    }
  }

  update(dt) {
    this.pool.update(dt, (bullet, delta) => bullet.update(delta));
  }

  clear() {
    this.pool.clear();
  }

  get bullets() {
    return this.pool.active;
  }
}
