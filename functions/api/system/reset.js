import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';
import { ensureSchema } from '../../_lib/migrate.js';

export const onRequestOptions = () => handleOptions();

/**
 * POST /api/system/reset
 * 恢复出厂：清空栏目 / 子菜单 / 卡片 / 广告 / 友链 / 上传文件
 * **不会**删除或修改 users 表，**不会**读写 KV 中的 admin_username / admin_password
 *
 * body: { confirm: "RESET" }
 */
export async function onRequestPost({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);
  if (!env.NAV_DB) return json({ error: '数据库未绑定' }, 500);

  const body = await readJson(request);
  if (!body || body.confirm !== 'RESET') {
    return json({
      error: '请在确认框中输入 RESET 以确认还原',
    }, 400);
  }

  await ensureSchema(env);

  try {
    // 顺序删除，避免外键问题；uploads 与业务数据一并清空
    await env.NAV_DB.prepare('DELETE FROM cards').run();
    await env.NAV_DB.prepare('DELETE FROM sub_menus').run();
    await env.NAV_DB.prepare('DELETE FROM menus').run();
    await env.NAV_DB.prepare('DELETE FROM ads').run();
    await env.NAV_DB.prepare('DELETE FROM friends').run();
    await env.NAV_DB.prepare('DELETE FROM uploads').run();

    // 明确不触碰 users 表
    // 明确不触碰 KV 的 admin_username / admin_password / jwt_secret

    return json({
      success: true,
      message: '已恢复出厂设置：栏目、网站卡片、广告、友链及上传文件已清空。管理员账号密码未改动。',
    });
  } catch (e) {
    return json({ error: '还原失败：' + (e.message || '未知错误') }, 500);
  }
}
