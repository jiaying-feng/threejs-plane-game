/**
 * 本地排行榜（纯前端，无网络请求）
 *
 * 解决静态托管（如 Netlify）没有后端 API 的问题：
 * - 所有成绩只保存在当前浏览器的 localStorage，不会上传
 * - localStorage 不可用时自动降级为内存存储，游戏与提交功能仍可正常游玩
 * - 无需 API Key、无需环境变量、无需第三方账号
 */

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
    // 隐私模式或存储配额不足时，仅保留在内存中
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

function sorted(list) {
  return [...list].sort((a, b) => b.score - a.score || (a.updatedAt || 0) - (b.updatedAt || 0));
}

function rankOf(list, clientId) {
  const index = sorted(list).findIndex((item) => item.clientId === clientId);
  return index < 0 ? null : index + 1;
}

export function fetchBoard(limit = 20) {
  const list = sorted(readBoard());
  const size = Math.min(100, Math.max(1, Number(limit) || 20));
  return {
    ok: true,
    totalPlayers: list.length,
    scores: list.slice(0, size).map((entry, index) => ({
      rank: index + 1,
      name: entry.name,
      score: entry.score,
      wave: entry.wave,
      level: entry.level,
      device: entry.device,
      updatedAt: entry.updatedAt,
    })),
    time: Date.now(),
  };
}

export function fetchMe(clientId) {
  const list = sorted(readBoard());
  const id = String(clientId || '');
  const entry = list.find((item) => item.clientId === id) || null;
  return { ok: true, entry, rank: entry ? rankOf(list, id) : null };
}

export function submitScore({ clientId, name, score, wave, level, device }) {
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
    return { ok: true, updated: false, entry: previous, rank: rankOf(list, id) };
  }

  if (index >= 0) list[index] = next;
  else list.push(next);
  const trimmed = sorted(list).slice(0, MAX_ENTRIES);
  writeBoard(trimmed);

  return { ok: true, updated: true, entry: next, rank: rankOf(trimmed, id) };
}
