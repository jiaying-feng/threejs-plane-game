import { CONFIG } from '../config.js';
import { rand, random } from '../core/Utils.js';

export class WaveManager {
  constructor(enemySystem, onWaveStart, onBossWave) {
    this.enemySystem = enemySystem;
    this.onWaveStart = onWaveStart;
    this.onBossWave = onBossWave;
    this.isBossWave = false;
    this.isBufferWave = false;
    this.wave = 0;
    this.level = 1;
    this.toSpawn = 0;
    this.spawnTimer = 0;
    this.intermission = 1;
    this.active = false;
  }

  start() {
    this.wave = 0;
    this.level = 1;
    this.isBossWave = false;
    this.isBufferWave = false;
    this.active = false;
    this.intermission = 0.8;
  }

  _beginWave() {
    this.wave++;
    this.level = 1 + (this.wave - 1) * 0.35;
    this.isBossWave = this.wave % 3 === 0;
    this.isBufferWave = !this.isBossWave && this.wave > 1 && (this.wave - 1) % 3 === 0;
    const normalCount = 5 + Math.ceil(this.wave * 1.2);
    this.toSpawn = this.isBossWave
      ? 2 + Math.floor(this.wave / 4)
      : this.isBufferWave
        ? Math.max(3, Math.floor(normalCount * 0.6))
        : normalCount;
    this.spawnTimer = 0.6;
    this.active = true;
    this.onWaveStart?.(this.wave, this.level, this.isBossWave, this.isBufferWave);
    if (this.isBossWave) this.onBossWave?.(this.level);
  }

  update(dt, context) {
    if (!this.active) {
      this.intermission -= dt;
      if (this.intermission <= 0) this._beginWave();
      return;
    }

    if (this.toSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnOne(context);
        this.toSpawn--;
        const base = Math.max(0.55, 1.25 - this.wave * 0.035);
        this.spawnTimer = base * (this.isBufferWave ? 1.25 : 1) * rand(0.7, 1.3);
      }
      return;
    }

    if (this.enemySystem.activeCount === 0) {
      this.active = false;
      this.intermission = 2.2;
      context.onWaveClear?.(this.wave);
    }
  }

  pauseSpawning(seconds) {
    this.active = false;
    this.toSpawn = 0;
    this.intermission = seconds;
  }

  _spawnOne(context) {
    const roll = random();
    let type = 'charger';
    if (this.wave >= 2 && roll > 0.7) type = 'snake';
    if (this.wave >= 4 && roll > 0.88) type = 'shooter';

    let affix = null;
    if (this.wave >= 5) {
      const routeBonus = context.routeModifier === 'danger' ? 0.15 : 0;
      const chance = Math.min(0.5, 0.08 + (this.wave - 5) * 0.03 + routeBonus);
      if (random() < chance) {
        const affixes = ['armored', 'shielded', 'splitter'];
        affix = affixes[Math.floor(random() * affixes.length)];
      }
    }

    this.enemySystem.spawn(type, {
      x: rand(-CONFIG.world.boundX, CONFIG.world.boundX),
      y: rand(-CONFIG.world.boundY * 0.7, CONFIG.world.boundY * 0.7),
      z: CONFIG.world.spawnZ + rand(-8, 0),
      level: this.level,
      playerX: context.player.position.x,
      affix,
    });
  }
}
