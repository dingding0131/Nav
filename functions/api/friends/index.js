import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const page = url.searchParams.get('page');
  const pageSize = url.searchParams.get('pageSize');

  if (!page && !pageSize) {
    const { results } = await env.NAV_DB.prepare('SELECT * FROM friends').all();
    return json(results);
  }
  const pageNum = parseInt(page) || 1;
  const size = parseInt(pageSize) || 10;
  const offset = (pageNum - 1) * size;
  const countRow = await env.NAV_DB.prepare('SELECT COUNT(*) as total FROM friends').first();
  const { results } = await env.NAV_DB.prepare('SELECT * FROM friends LIMIT ? OFFSET ?').bind(size, offset).all();
  return json({ total: countRow.total, page: pageNum, pageSize: size, data: results });
}

export async function onRequestPost({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  const { title, url, logo } = await readJson(request);
  if (!title || !url) return json({ error: 'title and url are required' }, 400);
  try {
    const res = await env.NAV_DB.prepare('INSERT INTO friends (title, url, logo) VALUES (?, ?, ?)')
      .bind(title, url, logo || null)
      .run();
    return json({ id: res.meta.last_row_id, success: true });
  } catch (e) {
    console.error('Insert friend error:', e.message);
    return json({ error: '添加友链失败: ' + (e.message || '数据库错误') }, 500);
  }
}
