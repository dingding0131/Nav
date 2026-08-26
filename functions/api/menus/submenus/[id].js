import { json, handleOptions, readJson } from '../../../_lib/http.js';
import { requireAuth } from '../../../_lib/jwt.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestPut({ request, env, params }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  if (!env.NAV_DB) return json({ error: '数据库未绑定' }, 500);

  const body = await readJson(request);
  const name = (body.name || '').trim();
  const order = body.order;
  if (!name) return json({ error: '子菜单名称不能为空' }, 400);

  try {
    const res = await env.NAV_DB.prepare('UPDATE sub_menus SET name = ?, "order" = ? WHERE id = ?')
      .bind(name, order != null ? Number(order) : 0, params.id)
      .run();
    return json({ changed: res.meta.changes, success: true });
  } catch (e) {
    console.error('Update submenu error:', e.message);
    return json({ error: '更新子菜单失败: ' + (e.message || '数据库错误') }, 500);
  }
}

export async function onRequestDelete({ request, env, params }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  if (!env.NAV_DB) return json({ error: '数据库未绑定' }, 500);

  try {
    await env.NAV_DB.prepare('DELETE FROM cards WHERE sub_menu_id = ?').bind(params.id).run();
    const res = await env.NAV_DB.prepare('DELETE FROM sub_menus WHERE id = ?').bind(params.id).run();
    return json({ deleted: res.meta.changes, success: true });
  } catch (e) {
    console.error('Delete submenu error:', e.message);
    return json({ error: '删除子菜单失败: ' + (e.message || '数据库错误') }, 500);
  }
}
