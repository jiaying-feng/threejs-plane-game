import * as THREE from 'three';
import { ObjectPool } from '../core/ObjectPool.js';
import { PowerUp, POWERUP_TYPES } from '../entities/PowerUp.js';
import { rand, random } from '../core/Utils.js';

const PICKUP_RADIUS = 1.0;

export class PowerUpSystem {
  constructor(scene) {
    this.pools = {};
    for (const type of POWERUP_TYPES) {
      this.pools[type] = new ObjectPool({
        create: () => new PowerUp(scene, type),
        onSpawn: (powerUp, options) => powerUp.activate(options.position),
        onDespawn: (powerUp) => powerUp.deactivate(),
      });
    }
  }

  maybeDrop(position, playerPosition, chance = 0.22) {
    if (random() > chance) return null;
    const type = POWERUP_TYPES[Math.floor(random() * POWERUP_TYPES.length)];
    const dropPosition = position.clone().lerp(playerPosition, 0.55);
    dropPosition.x += rand(-1.2, 1.2);
    dropPosition.y += rand(-0.8, 0.8);
    dropPosition.z += rand(0, 1.5);
    return this.spawn(type, dropPosition);
  }

  spawn(type, position) {
    return this.pools[type].spawn({ position });
  }

  spawnRandom(position, playerPosition, count = 6) {
    const center = position.clone().lerp(playerPosition, 0.6);
    for (let i = 0; i < count; i++) {
      const type = POWERUP_TYPES[Math.floor(random() * POWERUP_TYPES.length)];
      const offset = new THREE.Vector3(rand(-1.8, 1.8), rand(-1.2, 1.2), rand(0, 1.5));
      this.spawn(type, center.clone().add(offset));
    }
  }

  update(dt, playerPosition, onCollect) {
    for (const type of POWERUP_TYPES) {
      this.pools[type].update(dt, (powerUp, delta) => {
        const keep = powerUp.update(delta, playerPosition);
        if (!keep) return false;

        const reach = powerUp.radius + PICKUP_RADIUS;
        if (powerUp.position.distanceToSquared(playerPosition) < reach * reach) {
          onCollect?.(powerUp.type);
          return false;
        }
        return true;
      });
    }
  }

  clear() {
    for (const type of POWERUP_TYPES) this.pools[type].clear();
  }

  get activeCount() {
    return POWERUP_TYPES.reduce((total, type) => total + this.pools[type].activeCount, 0);
  }
}
