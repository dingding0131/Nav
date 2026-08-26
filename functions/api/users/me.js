import { json, handleOptions } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestGet({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录', message: '登录已过期或无效，请重新登录' }, 401);

  const user = await env.NAV_DB.prepare(
    'SELECT id, username, last_login_time, last_login_ip FROM users WHERE id = ?'
  )
    .bind(auth.id)
    .first();
  if (!user) return json({ message: '用户不存在' }, 404);
  return json({ last_login_time: user.last_login_time, last_login_ip: user.last_login_ip });
}
