export class MissionSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.mission = null;
  }

  startWave(wave, isBossWave) {
    if (isBossWave) {
      this.mission = this._create('boss', '击败 Boss', 1);
      return;
    }

    if (wave === 2) {
      this.mission = this._create('noHit', '无伤通过本波', 1);
    } else if (wave === 4 || wave === 7) {
      this.mission = this._create('killShooter', '击落 2 架射击型', 2);
    } else if (wave === 5 || wave === 8) {
      this.mission = this._create('combo', '达成 x2 连击', 2);
    } else {
      const target = 7 + wave;
      this.mission = this._create('killCount', `击落 ${target} 架敌机`, target);
    }
  }

  _create(type, label, target) {
    return { type, label, target, progress: 0, completed: false, failed: false };
  }

  onEnemyKilled(enemy) {
    if (!this.mission || this.mission.completed) return false;
    if (this.mission.type === 'killCount') this.mission.progress++;
    if (this.mission.type === 'killShooter' && enemy.type === 'shooter') {
      this.mission.progress++;
    }
    return this._check();
  }

  onPlayerHit() {
    if (this.mission?.type === 'noHit') this.mission.failed = true;
  }

  onCombo(multiplier) {
    if (!this.mission || this.mission.completed) return false;
    if (this.mission.type === 'combo' && multiplier >= this.mission.target) {
      this.mission.progress = this.mission.target;
    }
    return this._check();
  }

  onBossKilled() {
    if (!this.mission || this.mission.completed) return false;
    if (this.mission.type === 'boss') this.mission.progress = this.mission.target;
    return this._check();
  }

  onWaveClear() {
    if (!this.mission || this.mission.completed) return false;
    if (this.mission.type === 'noHit' && !this.mission.failed) {
      this.mission.progress = this.mission.target;
    }
    return this._check();
  }

  _check() {
    if (!this.mission || this.mission.completed) return false;
    if (this.mission.progress < this.mission.target) return false;
    this.mission.completed = true;
    return true;
  }

  get hudText() {
    if (!this.mission) return '任务: 等待波次开始';
    if (this.mission.type === 'noHit') {
      return `任务: ${this.mission.label}${this.mission.failed ? '（已失败）' : ''}`;
    }
    if (this.mission.type === 'boss') {
      return `任务: ${this.mission.label}`;
    }
    return `任务: ${this.mission.label} (${Math.min(this.mission.progress, this.mission.target)}/${this.mission.target})`;
  }
}
