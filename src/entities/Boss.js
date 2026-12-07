import { ShipFactory } from '../factories/ShipFactory.js';
import { rand, random } from '../core/Utils.js';

const PHASE_COLORS = [0xff4d6d, 0xffa64d, 0xff2e5f];

export const BOSS_VARIANTS = ['standard', 'cannon', 'summoner'];

export const BOSS_VARIANT_NAMES = {
  standard: '标准型',
  cannon: '炮击型',
  summoner: '召唤型',
};

export class Boss {
  constructor(scene) {
    this.object = ShipFactory.createBoss();
    this.object.visible = false;
    scene.add(this.object);

    this.core = this.object.userData.core;
    this.radius = 2.2;
    this.hp = 0;
    this.maxHp = 0;
    this.level = 1;
    this.active = false;
    this.entering = false;
    this.phase = 1;
    this.age = 0;
    this.fireTimer = 0;
    this.summonTimer = 0;
    this.variant = 'standard';
  }

  activate(level, variant = 'standard') {
    this.level = level;
    this.variant = variant;
    this.maxHp = 220 + (level - 1) * 120;
    this.hp = this.maxHp;
    this.active = true;
    this.entering = true;
    this.age = 0;
    this.phase = 1;
    this.fireTimer = 1.1;
    this.summonTimer = 4;
    this.object.position.set(0, 1.5, -55);
    this.object.scale.setScalar(0.15);
    this.object.visible = true;
    this._setPhase(1);
  }

  _setPhase(phase) {
    this.phase = phase;
    if (this.core) this.core.material.color.setHex(PHASE_COLORS[phase - 1]);
  }

  update(dt, context) {
    if (!this.active) return true;
    this.age += dt;
    const position = this.object.position;

    if (this.entering) {
      position.z += dt * 22;
      const progress = Math.min(1, (position.z + 55) / 41);
      this.object.scale.setScalar(0.15 + progress * 0.85);
      this.object.rotation.y = Math.sin(this.age * 3) * 0.1;
      if (progress >= 1) {
        this.entering = false;
        position.z = -14;
      }
      return true;
    }

    const speed = this.phase === 3 ? 3.4 : this.phase === 2 ? 2.2 : 1.5;
    const targetX = Math.sin(this.age * 0.7) * 4.5;
    position.x += (targetX - position.x) * Math.min(1, dt * speed);
    position.y = 1.2 + Math.sin(this.age * 1.1) * 0.7;
    position.z = -14 + Math.sin(this.age * 0.5) * 1.2;
    this.object.rotation.z = Math.sin(this.age * 1.4) * 0.08;
    this.object.rotation.y = Math.sin(this.age * 0.9) * 0.12;

    const ratio = this.hp / this.maxHp;
    const nextPhase = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (nextPhase !== this.phase) {
      this._setPhase(nextPhase);
      this.fireTimer = 0.4;
      context.particleSystem.explode(position, PHASE_COLORS[nextPhase - 1], 30);
      context.onPhaseChange?.(nextPhase);
    }

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      const baseCounts = [7, 9, 13];
      const counts = this.variant === 'cannon'
        ? [9, 13, 17]
        : this.variant === 'summoner'
          ? [6, 10, 14]
          : baseCounts;
      const spreads = [0.9, 1.15, 1.3];
      const speeds = [11 + this.level * 0.4, 12, 14];
      const cooldowns = [1.4, 1, 0.55];
      const index = this.phase - 1;
      context.bulletSystem.fireFan(
        position,
        context.player.position,
        counts[index],
        spreads[index],
        speeds[index],
        1,
        PHASE_COLORS[index],
        0.14,
      );
      this.fireTimer = cooldowns[index] * (this.variant === 'cannon' ? 0.85 : 1);
    }

    const canSummon = this.variant === 'summoner' || this.phase >= 2;
    if (canSummon) {
      this.summonTimer -= dt;
      if (this.summonTimer <= 0) {
        const type = random() > 0.5 ? 'charger' : 'snake';
        context.enemySystem.spawn(type, {
          x: position.x + rand(-2, 2),
          y: position.y + rand(-1, 1),
          z: position.z + 1,
          level: this.level,
          playerX: context.player.position.x,
        });
        this.summonTimer =
          this.variant === 'summoner'
            ? this.phase === 3 ? 1.8 : 2.8
            : this.phase === 3 ? 2.2 : 3.6;
      }
    }

    return true;
  }

  hit(damage) {
    this.hp -= damage;
    return this.hp <= 0;
  }

  deactivate() {
    this.active = false;
    this.entering = false;
    this.object.visible = false;
  }

  get position() {
    return this.object.position;
  }
}
