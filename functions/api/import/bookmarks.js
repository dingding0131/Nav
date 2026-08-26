import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';
import { ensureSchema } from '../../_lib/migrate.js';
import { fetchAndStoreFavicon } from '../../_lib/favicon.js';

export const onRequestOptions = () => handleOptions();

/**
 * POST /api/import/bookmarks
 * body: {
 *   mode: 'flat' | 'structure',
 *   menu_id?: number,          // flat 模式目标主菜单
 *   menu_name?: string,        // flat 模式新建主菜单名
 *   items: Array<{             // structure: 树；flat: 扁平链接列表
 *     type: 'folder' | 'link',
 *     name?: string,
 *     title?: string,
 *     url?: string,
 *     children?: items[]
 *   }>,
 *   fetch_icons?: boolean      // 是否拉取并缓存图标（较慢）
 * }
 */
export async function onRequestPost({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);
  if (!env.NAV_DB) return json({ error: '数据库未绑定' }, 500);

  await ensureSchema(env);

  const body = await readJson(request);
  const mode = body.mode === 'structure' ? 'structure' : 'flat';
  const items = Array.isArray(body.items) ? body.items : [];
  const fetchIcons = !!body.fetch_icons;

  if (!items.length) return json({ error: '没有可导入的数据' }, 400);

  let menusCreated = 0;
  let subMenusCreated = 0;
  let cardsCreated = 0;
  let iconsCached = 0;
  const errors = [];

  try {
    if (mode === 'flat') {
      let menuId = body.menu_id ? Number(body.menu_id) : null;
      if (!menuId) {
        const name = (body.menu_name || '导入的收藏').trim() || '导入的收藏';
        const maxOrder = await env.NAV_DB.prepare('SELECT MAX("order") AS m FROM menus').first();
        const order = (maxOrder?.m || 0) + 1;
        const res = await env.NAV_DB.prepare('INSERT INTO menus (name, "order") VALUES (?, ?)')
          .bind(name, order)
          .run();
        menuId = res.meta.last_row_id;
        menusCreated++;
      }

      const links = flattenLinks(items);
      let order = 1;
      const maxCard = await env.NAV_DB.prepare(
        'SELECT MAX("order") AS m FROM cards WHERE menu_id = ? AND sub_menu_id IS NULL'
      )
        .bind(menuId)
        .first();
      order = (maxCard?.m || 0) + 1;

      for (const link of links) {
        try {
          const r = await insertCard(env, {
            menu_id: menuId,
            sub_menu_id: null,
            title: link.title,
            url: link.url,
            order: order++,
            fetchIcons,
          });
          cardsCreated++;
          if (r.icon) iconsCached++;
        } catch (e) {
          errors.push(link.title + ': ' + (e.message || e));
        }
      }
    } else {
      // structure: 每个顶层 folder → 主菜单；其下 folder → 子菜单；link → 卡片
      const top = items.filter((i) => i.type === 'folder' || i.type === 'link');
      const maxMenu = await env.NAV_DB.prepare('SELECT MAX("order") AS m FROM menus').first();
      let menuOrder = (maxMenu?.m || 0) + 1;

      // 顶层零散链接：放进「导入的收藏」主菜单
      const topLinks = top.filter((i) => i.type === 'link');
      if (topLinks.length) {
        const res = await env.NAV_DB.prepare('INSERT INTO menus (name, "order") VALUES (?, ?)')
          .bind('导入的收藏', menuOrder++)
          .run();
        const menuId = res.meta.last_row_id;
        menusCreated++;
        let o = 1;
        for (const link of topLinks) {
          try {
            const r = await insertCard(env, {
              menu_id: menuId,
              sub_menu_id: null,
              title: link.title,
              url: link.url,
              order: o++,
              fetchIcons,
            });
            cardsCreated++;
            if (r.icon) iconsCached++;
          } catch (e) {
            errors.push((link.title || '') + ': ' + (e.message || e));
          }
        }
      }

      for (const folder of top.filter((i) => i.type === 'folder')) {
        const menuName = (folder.name || '未命名文件夹').trim();
        const res = await env.NAV_DB.prepare('INSERT INTO menus (name, "order") VALUES (?, ?)')
          .bind(menuName, menuOrder++)
          .run();
        const menuId = res.meta.last_row_id;
        menusCreated++;

        const children = Array.isArray(folder.children) ? folder.children : [];
        let cardOrder = 1;
        let subOrder = 1;

        for (const child of children) {
          if (child.type === 'link') {
            try {
              const r = await insertCard(env, {
                menu_id: menuId,
                sub_menu_id: null,
                title: child.title,
                url: child.url,
                order: cardOrder++,
                fetchIcons,
              });
              cardsCreated++;
              if (r.icon) iconsCached++;
            } catch (e) {
              errors.push((child.title || '') + ': ' + (e.message || e));
            }
          } else if (child.type === 'folder') {
            const subName = (child.name || '未命名').trim();
            const sm = await env.NAV_DB.prepare(
              'INSERT INTO sub_menus (parent_id, name, "order") VALUES (?, ?, ?)'
            )
              .bind(menuId, subName, subOrder++)
              .run();
            const subId = sm.meta.last_row_id;
            subMenusCreated++;

            const nestedLinks = flattenLinks(child.children || []);
            let so = 1;
            for (const link of nestedLinks) {
              try {
                const r = await insertCard(env, {
                  menu_id: null,
                  sub_menu_id: subId,
                  title: link.title,
                  url: link.url,
                  order: so++,
                  fetchIcons,
                });
                cardsCreated++;
                if (r.icon) iconsCached++;
              } catch (e) {
                errors.push((link.title || '') + ': ' + (e.message || e));
              }
            }
          }
        }
      }
    }

    return json({
      success: true,
      menusCreated,
      subMenusCreated,
      cardsCreated,
      iconsCached,
      errors: errors.slice(0, 20),
    });
  } catch (e) {
    console.error('Import bookmarks error:', e.message || e);
    return json({ error: '导入失败: ' + (e.message || '未知错误') }, 500);
  }
}

function flattenLinks(items) {
  const out = [];
  function walk(list) {
    if (!Array.isArray(list)) return;
    for (const it of list) {
      if (it.type === 'link' && it.url) {
        out.push({ title: (it.title || it.url).trim(), url: normalizeUrl(it.url) });
      } else if (it.type === 'folder' && it.children) {
        walk(it.children);
      }
    }
  }
  walk(items);
  // 去重 url
  const seen = new Set();
  return out.filter((l) => {
    if (!l.url || seen.has(l.url)) return false;
    seen.add(l.url);
    return true;
  });
}

function normalizeUrl(u) {
  u = String(u || '').trim();
  if (!u) return '';
  if (/^javascript:/i.test(u) || /^data:/i.test(u) || /^place:/i.test(u)) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  return u;
}

async function insertCard(env, { menu_id, sub_menu_id, title, url, order, fetchIcons }) {
  url = normalizeUrl(url);
  if (!url) throw new Error('无效链接');
  title = (title || url).trim().slice(0, 200);

  let custom_logo_path = null;
  let logo_url = null;
  try {
    const host = new URL(url).hostname;
    logo_url = `https://icons.duckduckgo.com/ip3/${host}.ico`;
  } catch {
    /* ignore */
  }

  if (fetchIcons) {
    try {
      const filename = await fetchAndStoreFavicon(env, url);
      if (filename) custom_logo_path = filename;
    } catch {
      /* ignore */
    }
  }

  await env.NAV_DB.prepare(
    'INSERT INTO cards (menu_id, sub_menu_id, title, url, logo_url, custom_logo_path, "desc", "order") VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(menu_id || null, sub_menu_id || null, title, url, logo_url, custom_logo_path, null, order || 0)
    .run();

  return { icon: !!custom_logo_path };
}
