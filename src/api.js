/**
 * 全局排行榜 / 玩家统计 API 客户端
 *
 * 优先请求服务端接口（Cloudflare Worker 或本地 Node 服务）：
 * - VITE_API_BASE 未设置时请求同域 /api/*
 * - 设置时请求指定绝对地址，例如 https://api.example.com
 *
 * 接口不可用时自动降级为当前浏览器 localStorage，UI 会显示“本地模式”，
 * 不会把 HTML 404 当成 JSON 解析，也不会产生提交异常。
 */

const API_BASE = String(import.meta.env?.VITE_API_BASE || '').replace(/\/+$/, '');
const STORE_KEY = 'threejs-plane-local-board-v1';
const MAX_ENTRIES = 50;
const MAX_NAME = 16;

let memoryBoard = [];

function readBoard() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return memoryBoard;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return memoryBoard;
    return parsed
      .filter(
        (entry) =>
          entry &&
          typeof entry.clientId === 'string' &&
          typeof entry.name === 'string' &&
          Number.isFinite(entry.score),
      )
      .slice(0, MAX_ENTRIES);
  } catch {
    return memoryBoard;
  }
}

function writeBoard(list) {
  memoryBoard = list;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
  } catch {
    // 隐私模式或存储配额不足时仅保留在内存中
  }
}

function cleanName(value) {
  return (
    String(value ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, MAX_NAME) || '匿名飞行员'
  );
}

function publicId(clientId) {
  return String(clientId || '').slice(0, 8) || '匿名';
}

function sorted(list) {
  return [...list].sort((a, b) => b.score - a.score || (a.updatedAt || 0) - (b.updatedAt || 0));
}

function rankOf(list, clientId) {
  const index = sorted(list).findIndex((item) => item.clientId === clientId);
  return index < 0 ? null : index + 1;
}

export function apiUrl(path) {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

async function requestJson(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  const hasBody = options.body !== undefined && options.body !== null;
  try {
    const response = await fetch(apiUrl(path), {
      ...options,
      signal: controller.signal,
      headers: {
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    if (!response.ok) throw new Error(`请求失败 ${response.status}`);
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) throw new Error('接口返回格式错误');
    const data = await response.json();
    if (!data || data.ok === false) throw new Error(data?.error || '请求失败');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function localStats() {
  const list = readBoard();
  return {
    ok: true,
    totalPlayers: list.length,
    totalScores: list.length,
    source: 'local',
    time: Date.now(),
  };
}

function localBoard(limit = 20) {
  const list = sorted(readBoard());
  const size = Math.min(100, Math.max(1, Number(limit) || 20));
  return {
    ok: true,
    totalPlayers: list.length,
    totalScores: list.length,
    scores: list.slice(0, size).map((entry, index) => ({
      rank: index + 1,
      playerId: publicId(entry.clientId),
      name: entry.name,
      score: entry.score,
      wave: entry.wave,
      level: entry.level,
      device: entry.device,
      updatedAt: entry.updatedAt,
    })),
    source: 'local',
    time: Date.now(),
  };
}

function localMe(clientId) {
  const list = sorted(readBoard());
  const id = String(clientId || '');
  const entry = list.find((item) => item.clientId === id) || null;
  return {
    ok: true,
    entry: entry ? { ...entry, playerId: publicId(entry.clientId) } : null,
    rank: entry ? rankOf(list, id) : null,
    totalPlayers: list.length,
    source: 'local',
  };
}

function localSubmit({ clientId, name, score, wave, level, device }) {
  const id = String(clientId || '').slice(0, 64);
  const value = Math.floor(Number(score));
  if (id.length < 6 || !Number.isFinite(value) || value < 0 || value > 1e9) {
    return { ok: false, error: '成绩参数无效' };
  }

  const list = readBoard();
  const next = {
    clientId: id,
    name: cleanName(name),
    score: value,
    wave: Math.max(0, Math.floor(Number(wave) || 0)),
    level: Math.max(1, Math.floor(Number(level) || 1)),
    device: String(device || 'browser').slice(0, 24),
    updatedAt: Date.now(),
  };

  const index = list.findIndex((item) => item.clientId === id);
  const previous = index >= 0 ? list[index] : null;
  if (previous && previous.score >= value) {
    return {
      ok: true,
      updated: false,
      entry: { ...previous, playerId: publicId(previous.clientId) },
      rank: rankOf(list, id),
      totalPlayers: list.length,
      source: 'local',
    };
  }

  if (index >= 0) list[index] = next;
  else list.push(next);
  const trimmed = sorted(list).slice(0, MAX_ENTRIES);
  writeBoard(trimmed);
  return {
    ok: true,
    updated: true,
    entry: { ...next, playerId: publicId(next.clientId) },
    rank: rankOf(trimmed, id),
    totalPlayers: trimmed.length,
    source: 'local',
  };
}

export async function fetchStats() {
  try {
    return await requestJson('/api/stats');
  } catch {
    return localStats();
  }
}

export async function registerPlay(clientId) {
  const id = String(clientId || '');
  if (id.length < 6) return { ok: false, error: '玩家标识无效' };
  try {
    return await requestJson('/api/players', {
      method: 'POST',
      body: JSON.stringify({ clientId: id }),
    });
  } catch {
    return { ok: true, registered: false, ...localStats() };
  }
}

export async function fetchBoard(limit = 20) {
  try {
    return await requestJson(`/api/scores?limit=${limit}`);
  } catch {
    return localBoard(limit);
  }
}

export async function fetchMe(clientId) {
  try {
    return await requestJson(`/api/me?clientId=${encodeURIComponent(clientId)}`);
  } catch {
    return localMe(clientId);
  }
}

export async function submitScore(payload) {
  try {
    return await requestJson('/api/scores', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    return localSubmit(payload);
  }
}
