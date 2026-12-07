import { ObjectPool } from '../core/ObjectPool.js';
import { Enemy } from '../entities/Enemy.js';

const TYPES = ['charger', 'snake', 'shooter'];

export class EnemySystem {
  constructor(scene) {
    this.pools = {};
    for (const type of TYPES) {
      this.pools[type] = new ObjectPool({
        create: () => new Enemy(scene, type),
        onSpawn: (enemy, options) => enemy.activate(options),
        onDespawn: (enemy) => enemy.deactivate(),
      });
    }
  }

  spawn(type, options) {
    return this.pools[type].spawn(options);
  }

  update(dt, context) {
    for (const type of TYPES) {
      this.pools[type].update(dt, (enemy, delta) => enemy.update(delta, context));
    }
  }

  despawn(enemy) {
    this.pools[enemy.type].despawn(enemy);
  }

  damageAll(damage) {
    const killed = [];
    for (const enemy of this.active) {
      if (enemy.hit(damage)) {
        killed.push(enemy);
        this.despawn(enemy);
      }
    }
    return killed;
  }

  clear() {
    for (const type of TYPES) this.pools[type].clear();
  }

  get active() {
    const result = [];
    for (const type of TYPES) result.push(...this.pools[type].active);
    return result;
  }

  get activeCount() {
    return TYPES.reduce((total, type) => total + this.pools[type].activeCount, 0);
  }
}
