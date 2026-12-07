import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'scores.json');
const PLAYERS_FILE = path.join(DATA_DIR, 'players.json');
const USE_HTTPS = process.env.HTTPS === '1';
const PORT = Number(process.env.PORT || (USE_HTTPS ? 3443 : 3001));
const HOST = process.env.HOST || '0.0.0.0';
const KEY_FILE = path.join(__dirname, 'certs', 'key.pem');
const CERT_FILE = path.join(__dirname, 'certs', 'cert.pem');
const MAX_ENTRIES = 200;
const MAX_NAME = 16;
const POST_INTERVAL = 1000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const PRIVACY_HEADERS = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
};

function loadScores() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry) =>
        entry &&
        typeof entry.clientId === 'string' &&
        typeof entry.name === 'string' &&
        Number.isFinite(entry.score),
    );
  } catch {
    return [];
  }
}

let scores = loadScores();
const lastPost = new Map();

function persist() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(scores, null, 2), 'utf8');
  fs.renameSync(temp, DATA_FILE);
}

function loadPlayers() {
  try {
    const parsed = JSON.parse(fs.readFileSync(PLAYERS_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id) => typeof id === 'string' && id.length >= 6))];
  } catch {
    return [];
  }
}

let players = loadPlayers();

// 历史成绩中的 clientId 也计入累计玩家，保证玩家数与成绩表口径一致
for (const entry of scores) {
  if (typeof entry.clientId === 'string' && !players.includes(entry.clientId)) {
    players.push(entry.clientId);
  }
}
if (players.length) persistPlayers();

function persistPlayers() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = `${PLAYERS_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(players, null, 2), 'utf8');
  fs.renameSync(temp, PLAYERS_FILE);
}

function registerPlayer(clientId) {
  if (players.includes(clientId)) return false;
  players.push(clientId);
  persistPlayers();
  return true;
}

function publicId(clientId) {
  return String(clientId || '').slice(0, 8) || '匿名';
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

function sortedScores() {
  return [...scores].sort((a, b) => b.score - a.score || a.updatedAt - b.updatedAt);
}

function rankOf(clientId) {
  const index = sortedScores().findIndex((entry) => entry.clientId === clientId);
  return index < 0 ? null : index + 1;
}

function corsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function sendJson(req, res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...PRIVACY_HEADERS,
    ...corsHeaders(req),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 8192) {
        reject(new Error('请求体过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON 格式错误'));
      }
    });
    req.on('error', reject);
  });
}

function cleanName(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, MAX_NAME) || '匿名飞行员';
}

function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') return sendJson(req, res, 204, { ok: true });

  if (url.pathname === '/api/health' && req.method === 'GET') {
    return sendJson(req, res, 200, {
      ok: true,
      totalPlayers: players.length,
      totalScores: scores.length,
      time: Date.now(),
    });
  }

  if (url.pathname === '/api/stats' && req.method === 'GET') {
    return sendJson(req, res, 200, {
      ok: true,
      totalPlayers: players.length,
      totalScores: scores.length,
      time: Date.now(),
    });
  }

  if (url.pathname === '/api/lan-urls' && req.method === 'GET') {
    const protocol = USE_HTTPS ? 'https' : 'http';
    const addresses = [];
    for (const entries of Object.values(os.networkInterfaces())) {
      for (const entry of entries || []) {
        if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address);
      }
    }
    return sendJson(req, res, 200, {
      ok: true,
      urls: addresses.map((address) => `${protocol}://${address}:${PORT}/`),
      protocol,
      port: PORT,
      source: 'online',
    });
  }

  if (url.pathname === '/api/scores' && req.method === 'GET') {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20));
    const list = sortedScores().slice(0, limit).map((entry, index) => publicEntry(entry, index + 1));
    return sendJson(req, res, 200, {
      ok: true,
      totalPlayers: players.length,
      totalScores: scores.length,
      scores: list,
      source: 'online',
      time: Date.now(),
    });
  }

  if (url.pathname === '/api/me' && req.method === 'GET') {
    const clientId = String(url.searchParams.get('clientId') || '').slice(0, 64);
    const entry = scores.find((item) => item.clientId === clientId) || null;
    return sendJson(req, res, 200, {
      ok: true,
      entry: entry ? { ...entry, playerId: publicId(entry.clientId) } : null,
      rank: entry ? rankOf(clientId) : null,
      totalPlayers: players.length,
      source: 'online',
    });
  }

  if (url.pathname === '/api/players' && req.method === 'POST') {
    return readBody(req)
      .then((body) => {
        const clientId = String(body?.clientId || '').slice(0, 64);
        if (clientId.length < 6) {
          return sendJson(req, res, 400, { ok: false, error: '玩家标识无效' });
        }
        const registered = registerPlayer(clientId);
        return sendJson(req, res, 200, {
          ok: true,
          registered,
          totalPlayers: players.length,
          source: 'online',
        });
      })
      .catch((error) => sendJson(req, res, 400, { ok: false, error: error.message }));
  }

  if (url.pathname === '/api/scores' && req.method === 'POST') {
    return readBody(req)
      .then((body) => {
        const clientId = String(body?.clientId || '').slice(0, 64);
        const score = Math.floor(Number(body?.score));
        if (clientId.length < 6 || !Number.isFinite(score) || score < 0 || score > 1e9) {
          return sendJson(req, res, 400, { ok: false, error: '成绩参数无效' });
        }

        const now = Date.now();
        if (now - (lastPost.get(clientId) || 0) < POST_INTERVAL) {
          return sendJson(req, res, 429, { ok: false, error: '提交过于频繁' });
        }
        lastPost.set(clientId, now);

        const registered = registerPlayer(clientId);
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
          return sendJson(req, res, 200, {
            ok: true,
            updated: false,
            registered,
            entry: { ...previous, playerId: publicId(previous.clientId) },
            rank: rankOf(clientId),
            totalPlayers: players.length,
            source: 'online',
          });
        }

        if (index >= 0) scores[index] = next;
        else scores.push(next);
        scores = sortedScores().slice(0, MAX_ENTRIES);
        persist();
        return sendJson(req, res, 200, {
          ok: true,
          updated: true,
          registered,
          entry: { ...next, playerId: publicId(next.clientId) },
          rank: rankOf(clientId),
          totalPlayers: players.length,
          source: 'online',
        });
      })
      .catch((error) => sendJson(req, res, 400, { ok: false, error: error.message }));
  }

  return sendJson(req, res, 404, { ok: false, error: '接口不存在' });
}

function serveStatic(res, pathname) {
  if (!fs.existsSync(DIST)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('未找到 dist 目录，请先执行 npm run build');
  }
  const requested = path.join(DIST, decodeURIComponent(pathname));
  const target = requested.startsWith(DIST) && fs.existsSync(requested) && fs.statSync(requested).isFile()
    ? requested
    : path.join(DIST, 'index.html');
  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    ...PRIVACY_HEADERS,
  });
  fs.createReadStream(target).pipe(res);
}

const requestHandler = (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end();
  }
  return serveStatic(res, url.pathname);
};

if (USE_HTTPS && (!fs.existsSync(KEY_FILE) || !fs.existsSync(CERT_FILE))) {
  console.error('HTTPS 模式缺少证书文件：server/certs/key.pem 与 server/certs/cert.pem');
  process.exit(1);
}

const server = USE_HTTPS
  ? https.createServer(
      {
        key: fs.readFileSync(KEY_FILE),
        cert: fs.readFileSync(CERT_FILE),
      },
      requestHandler,
    )
  : http.createServer(requestHandler);

server.listen(PORT, HOST, () => {
  const protocol = USE_HTTPS ? 'https' : 'http';
  console.log(`排行榜服务已启动: ${protocol}://${HOST}:${PORT}`);
  console.log(`已加载 ${scores.length} 条历史最高记录`);
});
