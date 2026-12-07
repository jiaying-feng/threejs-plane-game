import { Boss } from '../entities/Boss.js';

export class BossSystem {
  constructor(scene) {
    this.entity = new Boss(scene);
  }

  spawn(level, variant = 'standard') {
    if (this.entity.active) return false;
    this.entity.activate(level, variant);
    return true;
  }

  update(dt, context) {
    if (!this.entity.active) return;
    this.entity.update(dt, context);
  }

  hit(damage) {
    return this.entity.hit(damage);
  }

  despawn() {
    this.entity.deactivate();
  }

  clear() {
    this.despawn();
  }

  get active() {
    return this.entity.active;
  }
}
