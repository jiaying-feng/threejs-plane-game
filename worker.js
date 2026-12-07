/**
 * Cloudflare Worker: 静态资源托管 + 排行榜 API
 *
 * 接口来源：本 Worker，与前端同域部署在 *.workers.dev（或自定义域名）
 * 认证方式：无需认证。玩家身份由浏览器随机生成的 clientId 区分，服务端不收集个人信息。
 * 持久化：绑定 SCORES_KV 时写入 KV；未绑定时使用 Worker 实例内存（重启后清空）。
 *
 * 接口：
 *   GET  /api/health                     健康检查
 *   GET  /api/lan-urls                   返回当前公网访问地址（供游戏内二维码使用）
 *   GET  /api/scores?limit=N             排行榜
 *   POST /api/scores                     提交成绩
 *   GET  /api/me?clientId=xxx            查询本人成绩与排名
 */

const MAX_ENTRIES = 200;
const MAX_NAME = 16;
const POST_INTERVAL = 1000;
const KV_KEY = 'scores:all';

const PRIVACY_HEADERS = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
};

// 内存降级存储：仅在未绑定 KV 时使用，生命周期与 Worker 实例一致
let memoryScores = null;
const memoryLastPost = new Map();

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function jsonResponse(request, status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...PRIVACY_HEADERS,
      ...corsHeaders(request),
    },
  });
}

function cleanName(value) {
  return (
    String(value ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, MAX_NAME) || '匿名飞行员'
  );
}

function sanitize(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(
    (entry) =>
      entry &&
      typeof entry.clientId === 'string' &&
      typeof entry.name === 'string' &&
      Number.isFinite(entry.score),
  );
}

function sortedScores(scores) {
  return [...scores].sort((a, b) => b.score - a.score || (a.updatedAt || 0) - (b.updatedAt || 0));
}

function rankOf(scores, clientId) {
  const index = sortedScores(scores).findIndex((entry) => entry.clientId === clientId);
  return index < 0 ? null : index + 1;
}

async function loadScores(env) {
  if (env.SCORES_KV) {
    try {
      const raw = await env.SCORES_KV.get(KV_KEY, 'text');
      if (raw) return sanitize(JSON.parse(raw));
    } catch {
      // KV 读取失败时回退到内存
    }
  }
  if (!memoryScores) memoryScores = [];
  return memoryScores;
}

async function saveScores(env, scores) {
  memoryScores = scores;
  if (env.SCORES_KV) {
    try {
      await env.SCORES_KV.put(KV_KEY, JSON.stringify(scores));
    } catch {
      // KV 写入失败时保留内存副本
    }
  }
}

async function handleApi(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  const scores = await loadScores(env);

  if (url.pathname === '/api/health' && request.method === 'GET') {
    return jsonResponse(request, 200, { ok: true, players: scores.length, time: Date.now() });
  }

  if (url.pathname === '/api/lan-urls' && request.method === 'GET') {
    return jsonResponse(request, 200, {
      ok: true,
      urls: [`${url.origin}/`],
      protocol: url.protocol.replace(':', ''),
    });
  }

  if (url.pathname === '/api/scores' && request.method === 'GET') {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20));
    const list = sortedScores(scores)
      .slice(0, limit)
      .map((entry, index) => ({
        rank: index + 1,
        name: entry.name,
        score: entry.score,
        wave: entry.wave,
        level: entry.level,
        device: entry.device,
        updatedAt: entry.updatedAt,
      }));
    return jsonResponse(request, 200, {
      ok: true,
      totalPlayers: scores.length,
      scores: list,
      time: Date.now(),
    });
  }

  if (url.pathname === '/api/me' && request.method === 'GET') {
    const clientId = String(url.searchParams.get('clientId') || '');
    const entry = scores.find((item) => item.clientId === clientId) || null;
    return jsonResponse(request, 200, {
      ok: true,
      entry,
      rank: entry ? rankOf(scores, clientId) : null,
    });
  }

  if (url.pathname === '/api/scores' && request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse(request, 400, { ok: false, error: 'JSON 格式错误' });
    }

    const clientId = String(body.clientId || '').slice(0, 64);
    const score = Math.floor(Number(body.score));
    if (clientId.length < 6 || !Number.isFinite(score) || score < 0 || score > 1e9) {
      return jsonResponse(request, 400, { ok: false, error: '成绩参数无效' });
    }

    const now = Date.now();
    if (now - (memoryLastPost.get(clientId) || 0) < POST_INTERVAL) {
      return jsonResponse(request, 429, { ok: false, error: '提交过于频繁' });
    }
    memoryLastPost.set(clientId, now);

    const next = {
      clientId,
      name: cleanName(body.name),
      score,
      wave: Math.max(0, Math.floor(Number(body.wave) || 0)),
      level: Math.max(1, Math.floor(Number(body.level) || 1)),
      device: String(body.device || 'browser').slice(0, 24),
      updatedAt: now,
    };

    const index = scores.findIndex((item) => item.clientId === clientId);
    const previous = index >= 0 ? scores[index] : null;
    if (previous && previous.score >= score) {
      return jsonResponse(request, 200, {
        ok: true,
        updated: false,
        entry: previous,
        rank: rankOf(scores, clientId),
      });
    }

    if (index >= 0) scores[index] = next;
    else scores.push(next);
    const trimmed = sortedScores(scores).slice(0, MAX_ENTRIES);
    await saveScores(env, trimmed);

    return jsonResponse(request, 200, {
      ok: true,
      updated: true,
      entry: next,
      rank: rankOf(trimmed, clientId),
    });
  }

  return jsonResponse(request, 404, { ok: false, error: '接口不存在' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (error) {
        return jsonResponse(request, 500, { ok: false, error: error.message || '服务内部错误' });
      }
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found', { status: 404 });
  },
};
