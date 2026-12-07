export class ObjectPool {
  constructor({ create, onSpawn, onDespawn }) {
    this.create = create;
    this.onSpawn = onSpawn;
    this.onDespawn = onDespawn;
    this.active = [];
    this.inactive = [];
  }

  spawn(...args) {
    const item = this.inactive.pop() || this.create();
    this.onSpawn?.(item, ...args);
    this.active.push(item);
    return item;
  }

  despawn(item) {
    const index = this.active.indexOf(item);
    if (index === -1) return;
    this.active.splice(index, 1);
    this.onDespawn?.(item);
    this.inactive.push(item);
  }

  update(dt, updater) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const item = this.active[i];
      if (updater(item, dt) === false) {
        this.active.splice(i, 1);
        this.onDespawn?.(item);
        this.inactive.push(item);
      }
    }
  }

  clear() {
    while (this.active.length) {
      const item = this.active.pop();
      this.onDespawn?.(item);
      this.inactive.push(item);
    }
  }

  get activeCount() {
    return this.active.length;
  }

  get pooledCount() {
    return this.inactive.length;
  }
}
