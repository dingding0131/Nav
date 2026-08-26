import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';
import { ensureSchema } from '../../_lib/migrate.js';

export const onRequestOptions = () => handleOptions();

// 对应原 GET /api/cards/:menuId ，[id] 在此处代表 menuId
export async function onRequestGet({ request, env, params }) {
  if (env.NAV_DB) await ensureSchema(env);
  const url = new URL(request.url);
  const subMenuId = url.searchParams.get('subMenuId');

  let results;
  if (subMenuId) {
    ({ results } = await env.NAV_DB.prepare('SELECT * FROM cards WHERE sub_menu_id = ? ORDER BY "order"')
      .bind(subMenuId)
      .all());
  } else {
    ({ results } = await env.NAV_DB.prepare(
      'SELECT * FROM cards WHERE menu_id = ? AND sub_menu_id IS NULL ORDER BY "order"'
    )
      .bind(params.id)
      .all());
  }

  const cards = (results || []).map((card) => {
    let display_logo;
    if (card.custom_logo_path) {
      // 本地已缓存的图标（国内可直接访问）
      display_logo = '/uploads/' + card.custom_logo_path;
    } else if (card.logo_url) {
      display_logo = card.logo_url;
    } else {
      try {
        const host = new URL(card.url).hostname;
        // DuckDuckGo 在国内相对更稳，Google 作次选由前端再回退
        display_logo = `https://icons.duckduckgo.com/ip3/${host}.ico`;
      } catch {
        display_logo = '/default-favicon.png';
      }
    }
    return { ...card, display_logo };
  });
  return json(cards);
}

// 对应原 PUT/DELETE /api/cards/:id ，[id] 在此处代表 cardId
export async function onRequestPut({ request, env, params }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  const { menu_id, sub_menu_id, title, url, logo_url, custom_logo_path, desc, order } = await readJson(request);
  try {
    const res = await env.NAV_DB.prepare(
      'UPDATE cards SET menu_id=?, sub_menu_id=?, title=?, url=?, logo_url=?, custom_logo_path=?, "desc"=?, "order"=? WHERE id=?'
    )
      .bind(menu_id || null, sub_menu_id || null, title, url, logo_url || null, custom_logo_path || null, desc || null, order || 0, params.id)
      .run();
    return json({ changed: res.meta.changes, success: true });
  } catch (e) {
    console.error('Update card error:', e.message);
    return json({ error: '更新卡片失败: ' + (e.message || '数据库错误') }, 500);
  }
}

export async function onRequestDelete({ request, env, params }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  const res = await env.NAV_DB.prepare('DELETE FROM cards WHERE id = ?').bind(params.id).run();
  return json({ deleted: res.meta.changes });
}
