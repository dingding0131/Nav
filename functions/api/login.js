import { json, handleOptions, readJson, shanghaiTime, getClientIp } from '../_lib/http.js';
import { verifyPassword, hashPassword } from '../_lib/crypto.js';
import { signJWT, getJwtSecret } from '../_lib/jwt.js';
import { isLocked, recordFail, clearFail } from '../_lib/ratelimit.js';
import { ensureSchema } from '../_lib/migrate.js';

export const onRequestOptions = () => handleOptions();

function getKv(env) {
  return env.NAV_KV || env.KV || null;
}

/** KV / 环境变量中的管理员（明文存储、明文比对） */
async function getBootstrapAdmin(env) {
  let username = env.ADMIN_USERNAME ? String(env.ADMIN_USERNAME).trim() : null;
  let password = env.ADMIN_PASSWORD != null ? String(env.ADMIN_PASSWORD).trim() : null;

  const kv = getKv(env);
  if (kv) {
    try {
      const ku = await kv.get('admin_username');
      const kp = await kv.get('admin_password');
      if (ku != null && String(ku).trim() !== '') username = String(ku).trim();
      if (kp != null && String(kp).trim() !== '') password = String(kp).trim();
    } catch (_) {}
  }

  if (username && password) return { username, password };
  return null;
}

async function upsertBootstrapUser(env, username, password) {
  if (!env.NAV_DB) return { id: 0, username, last_login_time: null, last_login_ip: null };
  try {
    const { hash, salt } = await hashPassword(password);
    const existing = await env.NAV_DB.prepare(
      'SELECT id, last_login_time, last_login_ip FROM users WHERE username = ?'
    )
      .bind(username)
      .first();
    if (existing) {
      await env.NAV_DB.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
        .bind(hash, salt, existing.id)
        .run();
      return {
        id: existing.id,
        username,
        last_login_time: existing.last_login_time || null,
        last_login_ip: existing.last_login_ip || null,
      };
    }
    const result = await env.NAV_DB.prepare(
      'INSERT INTO users (username, password_hash, password_salt) VALUES (?, ?, ?)'
    )
      .bind(username, hash, salt)
      .run();
    return { id: result.meta.last_row_id, username, last_login_time: null, last_login_ip: null };
  } catch (_) {
    return { id: 0, username, last_login_time: null, last_login_ip: null };
  }
}

export async function onRequestPost({ request, env }) {
  if (env.NAV_DB) {
    try {
      await ensureSchema(env);
    } catch (_) {}
  }

  const body = await readJson(request);
  const username = body.username != null ? String(body.username).trim() : '';
  const password = body.password != null ? String(body.password).trim() : '';
  if (!username || !password) return json({ error: '请输入用户名和密码' }, 401);

  const ip = getClientIp(request);
  if (await isLocked(env, ip)) {
    return json({ error: '登录失败次数过多，请稍后再试' }, 429);
  }

  let user = null;
  const boot = await getBootstrapAdmin(env);

  // 1. 优先：KV / 环境变量（明文）
  if (boot && username === boot.username && password === boot.password) {
    user = await upsertBootstrapUser(env, boot.username, boot.password);
  }

  // 2. D1 用户表（哈希）
  if (!user && env.NAV_DB) {
    try {
      const row = await env.NAV_DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
      if (row && (await verifyPassword(password, row.password_salt, row.password_hash))) {
        user = row;
      }
    } catch (_) {}
  }

  // 3. 未配置启动账号且库为空时：admin / 123456
  if (!user && !boot && env.NAV_DB && username === 'admin' && password === '123456') {
    try {
      const countRow = await env.NAV_DB.prepare('SELECT COUNT(*) AS c FROM users').first();
      if (!countRow || Number(countRow.c) === 0) {
        user = await upsertBootstrapUser(env, 'admin', '123456');
      }
    } catch (_) {}
  }

  if (!user) {
    await recordFail(env, ip);
    return json({ error: '用户名或密码错误' }, 401);
  }

  await clearFail(env, ip);

  const lastLoginTime = user.last_login_time || null;
  const lastLoginIp = user.last_login_ip || null;
  const now = shanghaiTime();

  if (env.NAV_DB && user.id > 0) {
    try {
      await env.NAV_DB.prepare('UPDATE users SET last_login_time = ?, last_login_ip = ? WHERE id = ?')
        .bind(now, ip, user.id)
        .run();
    } catch (_) {}
  }

  const secret = await getJwtSecret(env);
  const token = await signJWT({ id: user.id, username: user.username }, secret, 604800);
  return json({ token, lastLoginTime, lastLoginIp });
}
