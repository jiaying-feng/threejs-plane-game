/**
 * 线上接口地址配置
 *
 * 接口来源：与前端同域部署的 Cloudflare Worker（worker.js）。
 * 默认使用空前缀，即相对路径 /api/*，部署后自动指向当前域名：
 *   https://threejs-plane-game.<你的子域>.workers.dev/api/scores
 *
 * 如前后端分离部署，可在构建时通过 VITE_API_BASE 指定绝对地址，例如：
 *   VITE_API_BASE=https://api.example.com npm run build
 * Worker 已开启 CORS（按请求 Origin 反射），支持跨域调用。
 */
const rawBase = import.meta.env?.VITE_API_BASE || '';
export const API_BASE = String(rawBase).replace(/\/+$/, '');

export function apiUrl(path) {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}
