import { apiUrl } from '../api.js';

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
    this.online = false;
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

  async _request(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(path, {
        ...options,
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || `请求失败 ${response.status}`);
      this.online = true;
      this.lastError = '';
      return data;
    } catch (error) {
      this.online = false;
      this.lastError = error.name === 'AbortError' ? '网络超时' : error.message;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async submit(result, name) {
    const playerName = this.setName(name || this.name);
    const data = await this._request(apiUrl('/api/scores'), {
      method: 'POST',
      body: JSON.stringify({
        clientId: this.clientId,
        name: playerName,
        score: result.score,
        wave: result.wave,
        level: result.level,
        device: this.deviceLabel,
      }),
    });
    return data;
  }

  async fetchBoard(limit = 20) {
    return this._request(apiUrl(`/api/scores?limit=${limit}`));
  }

  async fetchMe() {
    return this._request(apiUrl(`/api/me?clientId=${encodeURIComponent(this.clientId)}`));
  }
}
