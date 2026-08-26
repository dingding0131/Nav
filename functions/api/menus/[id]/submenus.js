import { json, handleOptions, readJson } from '../../../_lib/http.js';
import { requireAuth } from '../../../_lib/jwt.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestGet({ env, params }) {
  const { results } = await env.NAV_DB.prepare('SELECT * FROM sub_menus WHERE parent_id = ? ORDER BY "order"')
    .bind(params.id)
    .all();
  return json(results);
}

export async function onRequestPost({ request, env, params }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  if (!env.NAV_DB) return json({ error: '数据库未绑定' }, 500);

  const body = await readJson(request);
  const name = (body.name || '').trim();
  const order = body.order;
  if (!name) return json({ error: '子菜单名称不能为空' }, 400);

  try {
    const res = await env.NAV_DB.prepare('INSERT INTO sub_menus (parent_id, name, "order") VALUES (?, ?, ?)')
      .bind(params.id, name, order != null ? Number(order) : 0)
      .run();
    return json({ id: res.meta.last_row_id, success: true });
  } catch (e) {
    console.error('Insert submenu error:', e.message);
    return json({ error: '添加子菜单失败: ' + (e.message || '数据库错误') }, 500);
  }
}
