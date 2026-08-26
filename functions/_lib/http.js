// 通用 HTTP 响应工具（CORS 允许所有来源，方便直接用 Pages 分配的域名访问）
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json;charset=UTF-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function corsHeaders() {
  return { ...CORS_HEADERS };
}

export function handleOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export function shanghaiTime() {
  const d = new Date();
  const s = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }));
  const p = (n) => String(n).padStart(2, '0');
  return `${s.getFullYear()}-${p(s.getMonth() + 1)}-${p(s.getDate())} ${p(s.getHours())}:${p(s.getMinutes())}:${p(s.getSeconds())}`;
}

export function getClientIp(request) {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('x-forwarded-for') || 'unknown';
}
