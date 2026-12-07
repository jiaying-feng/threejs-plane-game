import { CONFIG } from '../config.js';
import { clamp } from '../core/Utils.js';

const PLAYER_RADIUS = 0.55;
const MISS_Z = CONFIG.world.spawnZ - 4;

export class CollisionSystem {
  constructor({
    bulletSystem,
    enemySystem,
    bossSystem,
    particleSystem,
    onEnemyHit,
    onEnemyKilled,
    onBossHit,
    onBossKilled,
    onPlayerHit,
    onHeroMiss,
  }) {
    this.bulletSystem = bulletSystem;
    this.enemySystem = enemySystem;
    this.bossSystem = bossSystem;
    this.particleSystem = particleSystem;
    this.onEnemyHit = onEnemyHit;
    this.onEnemyKilled = onEnemyKilled;
    this.onBossHit = onBossHit;
    this.onBossKilled = onBossKilled;
    this.onPlayerHit = onPlayerHit;
    this.onHeroMiss = onHeroMiss;
  }

  _segmentHits(from, to, center, radiusSquared) {
    const abx = to.x - from.x;
    const aby = to.y - from.y;
    const abz = to.z - from.z;
    const acx = center.x - from.x;
    const acy = center.y - from.y;
    const acz = center.z - from.z;
    const lengthSquared = abx * abx + aby * aby + abz * abz;
    const t = lengthSquared > 1e-9
      ? clamp((acx * abx + acy * aby + acz * abz) / lengthSquared, 0, 1)
      : 0;
    const dx = acx - abx * t;
    const dy = acy - aby * t;
    const dz = acz - abz * t;
    return dx * dx + dy * dy + dz * dz <= radiusSquared;
  }

  update() {
    const bullets = this.bulletSystem.bullets;
    const enemies = this.enemySystem.active;
    const boss = this.bossSystem.entity;

    for (let i = bullets.length - 1; i >= 0; i--) {
      const bullet = bullets[i];
      if (!bullet.fromHero) continue;
      let consumed = false;

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (!enemy.alive) continue;
        const reach = bullet.radius + enemy.radius;
        if (this._segmentHits(bullet.previousPosition, bullet.position, enemy.position, reach * reach)) {
          this.particleSystem.spark(bullet.position, 0xffe08a);
          const killed = enemy.hit(bullet.damage);
          this.onEnemyHit?.(enemy, bullet, killed);
          this.bulletSystem.despawn(bullet);
          consumed = true;
          if (killed) {
            this.onEnemyKilled?.(enemy, 'shot');
            this.enemySystem.despawn(enemy);
          }
          break;
        }
      }

      if (!consumed && boss.active) {
        const reach = bullet.radius + boss.radius;
        if (this._segmentHits(bullet.previousPosition, bullet.position, boss.position, reach * reach)) {
          this.particleSystem.spark(bullet.position, 0xffe08a);
          const killed = this.bossSystem.hit(bullet.damage);
          this.onBossHit?.(boss, bullet, killed);
          this.bulletSystem.despawn(bullet);
          consumed = true;
          if (killed) {
            this.onBossKilled?.();
            this.bossSystem.despawn();
          }
        }
      }

      if (
        !consumed &&
        !bullet.missReported &&
        bullet.position.z < MISS_Z
      ) {
        bullet.missReported = true;
        this.onHeroMiss?.(bullet.position);
      }
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
      const bullet = bullets[i];
      if (bullet.fromHero) continue;
      const reach = bullet.radius + PLAYER_RADIUS;
      if (bullet.position.distanceToSquared(this._playerPosition) < reach * reach) {
        this.particleSystem.spark(bullet.position, 0xff7a8a);
        this.bulletSystem.despawn(bullet);
        this.onPlayerHit?.(bullet.damage);
      }
    }

    for (let j = enemies.length - 1; j >= 0; j--) {
      const enemy = enemies[j];
      if (!enemy.alive) continue;
      const reach = enemy.radius + PLAYER_RADIUS;
      if (enemy.position.distanceToSquared(this._playerPosition) < reach * reach) {
        this.onEnemyKilled?.(enemy, 'collision');
        this.enemySystem.despawn(enemy);
        this.onPlayerHit?.(1);
      }
    }

    if (boss.active) {
      const reach = boss.radius + PLAYER_RADIUS;
      if (boss.position.distanceToSquared(this._playerPosition) < reach * reach) {
        this.onPlayerHit?.(1);
      }
    }
  }

  setPlayerPosition(position) {
    this._playerPosition = position;
  }
}
