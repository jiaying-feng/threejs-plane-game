const COMBO_WINDOW = 4;
const RECOVER_WINDOW = 2;

export class ScoreSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.score = 0;
    this.combo = 0;
    this.multiplier = 1;
    this.timer = 0;
    this.lastGain = 0;
    this.decayMultiplier = 0;
    this.recoverTimer = 0;
  }

  update(dt) {
    if (this.recoverTimer > 0) {
      this.recoverTimer -= dt;
      if (this.recoverTimer <= 0) this.decayMultiplier = 0;
    }
    if (this.combo === 0) return;

    this.timer -= dt;
    if (this.timer <= 0) {
      this.decayMultiplier = this.multiplier * 0.5;
      this.combo = 0;
      this.multiplier = Math.max(1, this.decayMultiplier);
      this.timer = 0;
      this.recoverTimer = RECOVER_WINDOW;
    }
  }

  onKill(baseScore = 10) {
    const recovered = this.recoverTimer > 0 ? this.decayMultiplier * 0.8 : 0;
    this.combo++;
    this.timer = COMBO_WINDOW;
    const computed = Math.min(5, 1 + Math.floor(this.combo / 3) * 0.5);
    this.multiplier = Math.min(5, Math.max(computed, recovered));
    this.decayMultiplier = 0;
    this.recoverTimer = 0;

    const gained = Math.round(baseScore * this.multiplier);
    this.score += gained;
    this.lastGain = gained;
    return gained;
  }

  onBonus(amount) {
    this.score += amount;
  }
}
