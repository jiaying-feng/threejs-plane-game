/**
 * Cloudflare Worker: 静态资源托管 + 全局玩家统计 / 排行榜 API
 *
 * 数据存储在 Durable Object 单实例中：
 * - players：所有首次有效游玩过的匿名 clientId，用于累计玩家数
 * - scores：每个 clientId 的最高记录，按分数排序展示
 *
 * 接口：
 *   GET  /api/health                     健康检查与累计玩家数
 *   GET  /api/stats                      累计玩家数 / 上榜人数
 *   GET  /api/lan-urls                   返回当前公网访问地址
 *   GET  /api/scores?limit=N             全球排行榜
 *   POST /api/scores                     提交成绩并登记玩家
 *   GET  /api/me?clientId=xxx            查询本人成绩与排名
 *   POST /api/players                    登记一次有效游玩
 *
 * 不收集姓名、手机号、IP、精确位置或登录信息；玩家标识为浏览器随机生成的 clientId。
 */

const MAX_ENTRIES = 200;
const MAX_NAME = 16;
const POST_INTERVAL = 1000;
const DO_NAME = 'global';

const PRIVACY_HEADERS = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
};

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

function cleanId(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 64);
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

function sanitizeScores(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(
    (entry) =>
      entry &&
      typeof entry.clientId === 'string' &&
      typeof entry.name === 'string' &&
      Number.isFinite(entry.score),
  );
}

function sanitizePlayers(list) {
  if (!Array.isArray(list)) return [];
  return [
    ...new Set(
      list
        .filter((id) => typeof id === 'string' && cleanId(id).length >= 6)
        .map((id) => cleanId(id)),
    ),
  ];
}

function sortedScores(scores) {
  return [...scores].sort((a, b) => b.score - a.score || (a.updatedAt || 0) - (b.updatedAt || 0));
}

function rankOf(scores, clientId) {
  const index = sortedScores(scores).findIndex((entry) => entry.clientId === clientId);
  return index < 0 ? null : index + 1;
}

function publicEntry(entry, rank) {
  if (!entry) return null;
  return {
    rank,
    playerId: publicId(entry.clientId),
    name: entry.name,
    score: entry.score,
    wave: entry.wave,
    level: entry.level,
    device: entry.device,
    updatedAt: entry.updatedAt,
  };
}

export class LeaderboardDurableObject {
  constructor(state) {
    this.state = state;
    this.scores = [];
    this.players = [];
    this.lastPost = new Map();
  }

  async _load() {
    const [scoresRaw, playersRaw] = await Promise.all([
      this.state.storage.get('scores'),
      this.state.storage.get('players'),
    ]);
    this.scores = sanitizeScores(scoresRaw);
    this.players = sanitizePlayers(playersRaw);
    // 历史成绩中的 clientId 也计入累计玩家，保证玩家数与成绩表口径一致
    let changed = false;
    for (const entry of this.scores) {
      if (!this.players.includes(entry.clientId)) {
        this.players.push(entry.clientId);
        changed = true;
      }
    }
    if (changed) await this.state.storage.put('players', this.players);
  }

  async _save() {
    await Promise.all([
      this.state.storage.put('scores', this.scores),
      this.state.storage.put('players', this.players),
    ]);
  }

  async _register(clientId) {
    if (this.players.includes(clientId)) return false;
    this.players.push(clientId);
    await this.state.storage.put('players', this.players);
    return true;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    try {
      await this._load();
    } catch (error) {
      return jsonResponse(request, 500, { ok: false, error: error.message || '存储读取失败' });
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse(request, 200, {
        ok: true,
        totalPlayers: this.players.length,
        totalScores: this.scores.length,
        time: Date.now(),
      });
    }

    if (url.pathname === '/api/stats' && request.method === 'GET') {
      return jsonResponse(request, 200, {
        ok: true,
        totalPlayers: this.players.length,
        totalScores: this.scores.length,
        time: Date.now(),
      });
    }

    if (url.pathname === '/api/scores' && request.method === 'GET') {
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20));
      const list = sortedScores(this.scores).slice(0, limit).map((entry, index) =>
        publicEntry(entry, index + 1),
      );
      return jsonResponse(request, 200, {
        ok: true,
        totalPlayers: this.players.length,
        totalScores: this.scores.length,
        scores: list,
        source: 'online',
        time: Date.now(),
      });
    }

    if (url.pathname === '/api/me' && request.method === 'GET') {
      const clientId = cleanId(url.searchParams.get('clientId'));
      const entry = this.scores.find((item) => item.clientId === clientId) || null;
      return jsonResponse(request, 200, {
        ok: true,
        entry: entry ? { ...entry, playerId: publicId(entry.clientId) } : null,
        rank: entry ? rankOf(this.scores, clientId) : null,
        totalPlayers: this.players.length,
        source: 'online',
      });
    }

    if (url.pathname === '/api/players' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(request, 400, { ok: false, error: 'JSON 格式错误' });
      }
      const clientId = cleanId(body?.clientId);
      if (clientId.length < 6) {
        return jsonResponse(request, 400, { ok: false, error: '玩家标识无效' });
      }
      try {
        const registered = await this._register(clientId);
        return jsonResponse(request, 200, {
          ok: true,
          registered,
          totalPlayers: this.players.length,
          source: 'online',
        });
      } catch (error) {
        return jsonResponse(request, 500, { ok: false, error: error.message || '登记失败' });
      }
    }

    if (url.pathname === '/api/scores' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(request, 400, { ok: false, error: 'JSON 格式错误' });
      }

      const clientId = cleanId(body?.clientId);
      const score = Math.floor(Number(body?.score));
      if (clientId.length < 6 || !Number.isFinite(score) || score < 0 || score > 1e9) {
        return jsonResponse(request, 400, { ok: false, error: '成绩参数无效' });
      }

      const now = Date.now();
      if (now - (this.lastPost.get(clientId) || 0) < POST_INTERVAL) {
        return jsonResponse(request, 429, { ok: false, error: '提交过于频繁' });
      }
      this.lastPost.set(clientId, now);

      const next = {
        clientId,
        name: cleanName(body.name),
        score,
        wave: Math.max(0, Math.floor(Number(body.wave) || 0)),
        level: Math.max(1, Math.floor(Number(body.level) || 1)),
        device: String(body.device || 'browser').slice(0, 24),
        updatedAt: now,
      };

      const index = this.scores.findIndex((item) => item.clientId === clientId);
      const previous = index >= 0 ? this.scores[index] : null;
      let registered = false;

      try {
        registered = await this._register(clientId);
        if (previous && previous.score >= score) {
          return jsonResponse(request, 200, {
            ok: true,
            updated: false,
            registered,
            entry: { ...previous, playerId: publicId(previous.clientId) },
            rank: rankOf(this.scores, clientId),
            totalPlayers: this.players.length,
            source: 'online',
          });
        }

        if (index >= 0) this.scores[index] = next;
        else this.scores.push(next);
        this.scores = sortedScores(this.scores).slice(0, MAX_ENTRIES);
        await this.state.storage.put('scores', this.scores);

        return jsonResponse(request, 200, {
          ok: true,
          updated: true,
          registered,
          entry: { ...next, playerId: publicId(next.clientId) },
          rank: rankOf(this.scores, clientId),
          totalPlayers: this.players.length,
          source: 'online',
        });
      } catch (error) {
        return jsonResponse(request, 500, { ok: false, error: error.message || '保存失败' });
      }
    }

    return jsonResponse(request, 404, { ok: false, error: '接口不存在' });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/') && request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        if (url.pathname === '/api/lan-urls' && request.method === 'GET') {
          return jsonResponse(request, 200, {
            ok: true,
            urls: [`${url.origin}/`],
            protocol: url.protocol.replace(':', ''),
            source: 'online',
          });
        }
        if (!env.LEADERBOARD) {
          return jsonResponse(request, 503, { ok: false, error: '排行榜服务未配置' });
        }
        const id = env.LEADERBOARD.idFromName(DO_NAME);
        return await env.LEADERBOARD.get(id).fetch(request);
      } catch (error) {
        return jsonResponse(request, 500, { ok: false, error: error.message || '服务内部错误' });
      }
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found', { status: 404 });
  },
};
