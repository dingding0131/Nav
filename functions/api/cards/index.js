import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';
import { fetchAndStoreFavicon } from '../../_lib/favicon.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestPost({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  const body = await readJson(request);
  let { menu_id, sub_menu_id, title, url, logo_url, custom_logo_path, desc, order } = body;
  if (!title || !url) return json({ error: 'title and url are required' }, 400);

  url = String(url).trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  title = String(title).trim();
  logo_url = logo_url ? String(logo_url).trim() : null;

  // 未指定已上传的自定义图时，由 CF 边缘拉取图标并写入 D1，国内访问不依赖 Google
  if (!custom_logo_path) {
    try {
      const filename = await fetchAndStoreFavicon(env, url);
      if (filename) {
        custom_logo_path = filename;
        if (!logo_url) {
          try {
            const host = new URL(url).hostname;
            logo_url = `https://icons.duckduckgo.com/ip3/${host}.ico`;
          } catch { /* ignore */ }
        }
      }
    } catch (e) {
      console.error('Auto favicon store failed:', e.message || e);
    }
  }

  if (!logo_url && !custom_logo_path) {
    try {
      const host = new URL(url).hostname;
      logo_url = `https://icons.duckduckgo.com/ip3/${host}.ico`;
    } catch { /* ignore */ }
  }

  try {
    const res = await env.NAV_DB.prepare(
      'INSERT INTO cards (menu_id, sub_menu_id, title, url, logo_url, custom_logo_path, "desc", "order") VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(
        menu_id || null,
        sub_menu_id || null,
        title,
        url,
        logo_url || null,
        custom_logo_path || null,
        desc || null,
        order || 0
      )
      .run();
    return json({
      id: res.meta.last_row_id,
      success: true,
      logo_url,
      custom_logo_path,
    });
  } catch (e) {
    console.error('Insert card error:', e.message);
    return json({ error: '添加卡片失败: ' + (e.message || '数据库错误') }, 500);
  }
}
