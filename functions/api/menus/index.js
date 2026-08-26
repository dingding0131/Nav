import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';
import { ensureSchema } from '../../_lib/migrate.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestGet({ request, env }) {
  if (env.NAV_DB) await ensureSchema(env);
  if (!env.NAV_DB) return json({ error: '数据库未绑定' }, 500);

  try {
    const url = new URL(request.url);
    const page = url.searchParams.get('page');
    const pageSize = url.searchParams.get('pageSize');

    if (!page && !pageSize) {
      const { results: menus } = await env.NAV_DB.prepare('SELECT * FROM menus ORDER BY "order"').all();
      const menusWithSub = await Promise.all(
        (menus || []).map(async (menu) => {
          const { results: subMenus } = await env.NAV_DB.prepare(
            'SELECT * FROM sub_menus WHERE parent_id = ? ORDER BY "order"'
          )
            .bind(menu.id)
            .all();
          return { ...menu, subMenus: subMenus || [] };
        })
      );
      return json(menusWithSub);
    }

    const pageNum = parseInt(page) || 1;
    const size = parseInt(pageSize) || 10;
    const offset = (pageNum - 1) * size;
    const countRow = await env.NAV_DB.prepare('SELECT COUNT(*) as total FROM menus').first();
    const { results } = await env.NAV_DB.prepare('SELECT * FROM menus ORDER BY "order" LIMIT ? OFFSET ?')
      .bind(size, offset)
      .all();
    return json({ total: countRow?.total || 0, page: pageNum, pageSize: size, data: results || [] });
  } catch (e) {
    console.error('Get menus error:', e.message);
    return json({ error: '获取菜单失败: ' + (e.message || '数据库错误') }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  if (!env.NAV_DB) return json({ error: '数据库未绑定，请检查 Pages 项目绑定 NAV_DB' }, 500);

  const body = await readJson(request);
  const name = (body.name || '').trim();
  const order = body.order;
  if (!name) return json({ error: '菜单名称不能为空' }, 400);

  try {
    const res = await env.NAV_DB.prepare('INSERT INTO menus (name, "order") VALUES (?, ?)')
      .bind(name, order != null ? Number(order) : 0)
      .run();
    if (!res.success) {
      return json({ error: '添加主菜单失败' }, 500);
    }
    return json({ id: res.meta.last_row_id, success: true });
  } catch (e) {
    console.error('Insert menu error:', e.message);
    return json({ error: '添加主菜单失败: ' + (e.message || '数据库错误') }, 500);
  }
}
