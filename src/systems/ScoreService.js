import { fetchBoard, fetchMe, submitScore } from '../api.js';

const LOCAL_KEY = 'threejs-plane-local-best-v1';
const CLIENT_KEY = 'threejs-plane-client-id-v1';
const NAME_KEY = 'threejs-plane-player-name-v1';

function readStore(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式下忽略存储失败
  }
}

function createClientId() {
  try {
    if (crypto?.randomUUID) return crypto.randomUUID();
  } catch {
    // 回退到时间戳加随机串
  }
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class ScoreService {
  constructor() {
    this.clientId = readStore(CLIENT_KEY, null) || createClientId();
    writeStore(CLIENT_KEY, this.clientId);
    this.name = String(readStore(NAME_KEY, '') || '');
    this.localBest = readStore(LOCAL_KEY, {
      score: 0,
      wave: 0,
      level: 1,
      kills: 0,
      combo: 1,
      updatedAt: 0,
    });
    this.online = true;
    this.lastError = '';
  }

  get deviceLabel() {
    const ua = navigator.userAgent || '';
    if (/iPad|Tablet|PlayBook/i.test(ua)) return '平板';
    if (/iPhone|Android.*Mobile|Mobile/i.test(ua)) return '手机';
    return '电脑';
  }

  saveLocal(result) {
    const previous = this.localBest.score || 0;
    const isNew = result.score > previous;
    if (result.score >= previous) {
      this.localBest = {
        score: result.score,
        wave: result.wave,
        level: result.level,
        kills: result.kills,
        combo: result.combo,
        updatedAt: Date.now(),
      };
      writeStore(LOCAL_KEY, this.localBest);
    }
    return { isNew, best: this.localBest };
  }

  setName(name) {
    const cleaned = String(name || '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 16);
    this.name = cleaned;
    writeStore(NAME_KEY, cleaned);
    return cleaned;
  }

  async submit(result, name) {
    const playerName = this.setName(name || this.name);
    try {
      const data = submitScore({
        clientId: this.clientId,
        name: playerName,
        score: result.score,
        wave: result.wave,
        level: result.level,
        device: this.deviceLabel,
      });
      if (!data.ok) throw new Error(data.error || '保存失败');
      this.online = true;
      this.lastError = '';
      return data;
    } catch (error) {
      this.online = false;
      this.lastError = error.message || '本地存储不可用';
      throw error;
    }
  }

  async fetchBoard(limit = 20) {
    try {
      const data = fetchBoard(limit);
      this.online = true;
      this.lastError = '';
      return data;
    } catch (error) {
      this.online = false;
      this.lastError = error.message || '读取失败';
      throw error;
    }
  }

  async fetchMe() {
    try {
      const data = fetchMe(this.clientId);
      this.online = true;
      this.lastError = '';
      return data;
    } catch (error) {
      this.online = false;
      this.lastError = error.message || '读取失败';
      throw error;
    }
  }
}
