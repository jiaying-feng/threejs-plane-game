import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { ShipFactory } from '../factories/ShipFactory.js';
import { rand } from '../core/Utils.js';

const TYPE_STATS = {
  charger: { hp: 2, radius: 0.55 },
  snake: { hp: 3, radius: 0.65 },
  shooter: { hp: 4, radius: 0.75 },
};

export class Enemy {
  constructor(scene, type) {
    this.type = type;
    this.stats = TYPE_STATS[type];
    this.object = ShipFactory.createEnemy(type);
    this.object.visible = false;
    scene.add(this.object);

    this.radius = this.stats.radius;
    this.score = CONFIG.score.killBase[type] || 10;
    this.hp = this.stats.hp;
    this.age = 0;
    this.fireTimer = 0;
    this.baseX = 0;
    this.baseY = 0;
    this.speed = 0;
    this.vx = 0;
    this.phase = 0;
    this.alive = false;
    this.affix = null;
    this.shieldHp = 0;
  }

  activate({ x, y, z, level = 1, playerX = 0, affix = null }) {
    this.age = 0;
    this.alive = true;
    this.affix = affix;
    this.shieldHp = 0;
    this.object.scale.setScalar(1);
    this.score = CONFIG.score.killBase[this.type] || 10;
    this.hp = this.stats.hp + Math.floor((level - 1) / 2);

    if (affix === 'armored') {
      this.hp = Math.ceil(this.hp * 1.5);
      this.score = Math.round(this.score * CONFIG.score.affixMultiplier.armored);
      this.object.scale.setScalar(1.18);
    } else if (affix === 'shielded') {
      this.shieldHp = 2 + Math.floor(level / 3);
      this.score = Math.round(this.score * CONFIG.score.affixMultiplier.shielded);
      this.object.scale.setScalar(1.08);
    } else if (affix === 'splitter') {
      this.score = Math.round(this.score * CONFIG.score.affixMultiplier.splitter);
      this.object.scale.setScalar(1.12);
    }
    this.baseX = x;
    this.baseY = y;
    this.phase = rand(0, Math.PI * 2);
    this.fireTimer = rand(0.6, 1.4);

    const position = this.object.position;
    position.set(x, y, z);
    this.object.rotation.set(0, 0, 0);
    this.object.visible = true;

    if (this.type === 'charger') {
      this.speed = 13 + level * 1.2;
      this.vx = (playerX - x) * 0.18;
    } else if (this.type === 'snake') {
      this.speed = 8.5 + level * 0.7;
    } else {
      this.speed = 6 + level * 0.4;
    }
  }

  update(dt, context) {
    this.age += dt;
    const position = this.object.position;

    if (this.type === 'charger') {
      position.z += this.speed * dt;
      position.x += this.vx * dt;
      this.object.rotation.z = -this.vx * 0.06;
      this.object.rotation.x = Math.sin(this.age * 8) * 0.04;
    } else if (this.type === 'snake') {
      position.z += this.speed * dt;
      position.x = this.baseX + Math.sin(this.age * 2.6 + this.phase) * 2.2;
      position.y = this.baseY + Math.sin(this.age * 1.7 + this.phase) * 0.5;
      this.object.rotation.z = Math.cos(this.age * 2.6 + this.phase) * 0.35;
    } else {
      if (position.z < -7) {
        position.z += this.speed * dt;
      } else {
        position.z = -7 + Math.sin(this.age * 0.8) * 1.4;
      }
      position.x = this.baseX + Math.sin(this.age * 1.1 + this.phase) * 0.9;
      this.object.rotation.y = Math.sin(this.age * 1.4) * 0.1;

      this.fireTimer -= dt;
      if (this.fireTimer <= 0 && position.z > -14 && position.z < 3) {
        context.bulletSystem.fireEnemy(
          position,
          context.player.position,
          10.5 + context.level * 0.5,
        );
        this.fireTimer = 1.35;
      }
    }

    if (
      position.z > CONFIG.world.despawnZ + 4 ||
      Math.abs(position.x) > 18 ||
      Math.abs(position.y) > 12
    ) {
      return false;
    }
    return true;
  }

  hit(damage) {
    if (this.shieldHp > 0) {
      this.shieldHp -= damage;
      if (this.shieldHp > 0) return false;
      damage = -this.shieldHp;
    }
    this.hp -= damage;
    return this.hp <= 0;
  }

  deactivate() {
    this.object.visible = false;
    this.alive = false;
    this.object.scale.setScalar(1);
  }

  get position() {
    return this.object.position;
  }
}
