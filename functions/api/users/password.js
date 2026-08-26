import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';
import { verifyPassword, hashPassword } from '../../_lib/crypto.js';

export const onRequestOptions = () => handleOptions();

function getKv(env) {
  return env.NAV_KV || env.KV || null;
}

export async function onRequestPut({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录', message: '登录已过期或无效，请重新登录' }, 401);

  const { oldPassword, newPassword } = await readJson(request);
  if (!oldPassword || !newPassword) return json({ message: '请提供旧密码和新密码' }, 400);
  if (String(newPassword).trim().length < 6) return json({ message: '新密码长度至少6位' }, 400);

  const oldPwd = String(oldPassword).trim();
  const newPwd = String(newPassword).trim();

  let verified = false;
  if (env.NAV_DB && auth.id > 0) {
    try {
      const user = await env.NAV_DB.prepare('SELECT * FROM users WHERE id = ?').bind(auth.id).first();
      if (user) verified = await verifyPassword(oldPwd, user.password_salt, user.password_hash);
    } catch (_) {}
  }
  if (!verified) {
    const kv = getKv(env);
    if (kv) {
      const kp = await kv.get('admin_password');
      if (kp != null && String(kp).trim() === oldPwd) verified = true;
    }
  }
  if (!verified) return json({ message: '旧密码错误' }, 400);

  if (env.NAV_DB && auth.id > 0) {
    const { hash, salt } = await hashPassword(newPwd);
    await env.NAV_DB.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
      .bind(hash, salt, auth.id)
      .run();
  }

  const kv = getKv(env);
  if (kv) {
    try {
      await kv.put('admin_password', newPwd);
      if (auth.username) await kv.put('admin_username', String(auth.username).trim());
    } catch (_) {}
  }

  return json({ message: '密码修改成功' });
}
