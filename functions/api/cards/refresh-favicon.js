import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';
import { fetchAndStoreFavicon } from '../../_lib/favicon.js';

export const onRequestOptions = () => handleOptions();

/** POST { id } 或 { id: 'all' } — 为已有卡片重新拉取并缓存图标 */
export async function onRequestPost({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);
  if (!env.NAV_DB) return json({ error: '数据库未绑定' }, 500);

  const body = await readJson(request);
  const id = body.id;

  let cards = [];
  if (id && id !== 'all') {
    const row = await env.NAV_DB.prepare('SELECT id, url, custom_logo_path FROM cards WHERE id = ?').bind(id).first();
    if (row) cards = [row];
  } else {
    // 只处理还没有本地缓存的卡片
    const { results } = await env.NAV_DB.prepare(
      'SELECT id, url, custom_logo_path FROM cards WHERE custom_logo_path IS NULL OR custom_logo_path = \'\''
    ).all();
    cards = results || [];
  }

  let ok = 0;
  let fail = 0;
  for (const card of cards) {
    try {
      const filename = await fetchAndStoreFavicon(env, card.url);
      if (filename) {
        await env.NAV_DB.prepare('UPDATE cards SET custom_logo_path = ? WHERE id = ?')
          .bind(filename, card.id)
          .run();
        ok++;
      } else {
        fail++;
      }
    } catch (e) {
      console.error('refresh favicon', card.id, e.message);
      fail++;
    }
  }

  return json({ success: true, updated: ok, failed: fail, total: cards.length });
}
