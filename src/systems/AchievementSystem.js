import { CONFIG } from '../config.js';

const STORAGE_KEY = 'threejs-plane-achievements';

const DEFINITIONS = [
  {
    id: 'comboMaster',
    name: '连击大师',
    test: (s) => s.maxCombo >= CONFIG.score.comboMasterThreshold,
  },
  { id: 'bossHunter', name: 'Boss 猎人', test: (s) => s.bossKills >= 3 },
  { id: 'noHitWave', name: '无伤通关', test: (s) => s.noHitMissions >= 1 },
  { id: 'bombMaster', name: '清屏专家', test: (s) => s.bombKills >= 10 },
  { id: 'maxWeapon', name: '满级火力', test: (s) => s.maxWeapon >= 3 },
];

export class AchievementSystem {
  constructor() {
    this.unlocked = new Set();
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      for (const id of stored) this.unlocked.add(id);
    } catch {
      this.unlocked.clear();
    }
  }

  update(stats) {
    const fresh = [];
    for (const definition of DEFINITIONS) {
      if (this.unlocked.has(definition.id)) continue;
      if (definition.test(stats)) {
        this.unlocked.add(definition.id);
        fresh.push(definition.name);
      }
    }
    if (fresh.length) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.unlocked]));
      } catch {
        // localStorage 不可用时仅保留本次会话进度
      }
    }
    return fresh;
  }

  get names() {
    return DEFINITIONS.filter((definition) => this.unlocked.has(definition.id)).map(
      (definition) => definition.name,
    );
  }
}
