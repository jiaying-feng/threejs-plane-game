import { CONFIG } from '../config.js';

const COMBO_WINDOW = CONFIG.score.comboWindow;
const RECOVER_WINDOW = CONFIG.score.recoverWindow;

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
      this.decayMultiplier = this.multiplier * CONFIG.score.comboDecay;
      this.combo = 0;
      this.multiplier = Math.max(1, this.decayMultiplier);
      this.timer = 0;
      this.recoverTimer = RECOVER_WINDOW;
    }
  }

  onKill(baseScore = CONFIG.score.killBase.charger) {
    const recovered =
      this.recoverTimer > 0 ? this.decayMultiplier * CONFIG.score.comboRecover : 0;
    this.combo++;
    this.timer = COMBO_WINDOW;
    const computed = Math.min(
      CONFIG.score.comboMax,
      1 + Math.floor(this.combo / CONFIG.score.comboStepKills) * CONFIG.score.comboStep,
    );
    this.multiplier = Math.min(CONFIG.score.comboMax, Math.max(computed, recovered));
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
