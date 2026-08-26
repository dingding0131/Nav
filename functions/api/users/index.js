import { json, handleOptions } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestGet({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录', message: '登录已过期或无效，请重新登录' }, 401);

  const url = new URL(request.url);
  const page = url.searchParams.get('page');
  const pageSize = url.searchParams.get('pageSize');

  if (!page && !pageSize) {
    const { results } = await env.NAV_DB.prepare('SELECT id, username FROM users').all();
    return json({ data: results });
  }
  const pageNum = parseInt(page) || 1;
  const size = parseInt(pageSize) || 10;
  const offset = (pageNum - 1) * size;
  const countRow = await env.NAV_DB.prepare('SELECT COUNT(*) as total FROM users').first();
  const { results } = await env.NAV_DB.prepare('SELECT id, username FROM users LIMIT ? OFFSET ?')
    .bind(size, offset)
    .all();
  return json({ total: countRow.total, page: pageNum, pageSize: size, data: results });
}
