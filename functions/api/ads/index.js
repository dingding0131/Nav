import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const page = url.searchParams.get('page');
  const pageSize = url.searchParams.get('pageSize');

  if (!page && !pageSize) {
    const { results } = await env.NAV_DB.prepare('SELECT * FROM ads').all();
    return json(results);
  }
  const pageNum = parseInt(page) || 1;
  const size = parseInt(pageSize) || 10;
  const offset = (pageNum - 1) * size;
  const countRow = await env.NAV_DB.prepare('SELECT COUNT(*) as total FROM ads').first();
  const { results } = await env.NAV_DB.prepare('SELECT * FROM ads LIMIT ? OFFSET ?').bind(size, offset).all();
  return json({ total: countRow.total, page: pageNum, pageSize: size, data: results });
}

export async function onRequestPost({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  const { position, img, url } = await readJson(request);
  if (!position || !img || !url) return json({ error: 'position, img, url are required' }, 400);
  try {
    const res = await env.NAV_DB.prepare('INSERT INTO ads (position, img, url) VALUES (?, ?, ?)')
      .bind(position, img, url)
      .run();
    return json({ id: res.meta.last_row_id, success: true });
  } catch (e) {
    console.error('Insert ad error:', e.message);
    return json({ error: '添加广告失败: ' + (e.message || '数据库错误') }, 500);
  }
}
