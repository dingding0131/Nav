// 基于 Cloudflare KV 的登录失败限流
// 同一 IP 在时间窗口内失败达到上限后临时锁定
const MAX_FAILS = 8;
const WINDOW_SECONDS = 600;

function getKv(env) {
  return env.NAV_KV || env.KV || null;
}

export async function isLocked(env, ip) {
  const kv = getKv(env);
  if (!kv || !ip) return false;
  const raw = await kv.get(`login_fail:${ip}`);
  const count = raw ? parseInt(raw, 10) : 0;
  return count >= MAX_FAILS;
}

export async function recordFail(env, ip) {
  const kv = getKv(env);
  if (!kv || !ip) return;
  const key = `login_fail:${ip}`;
  const raw = await kv.get(key);
  const count = raw ? parseInt(raw, 10) + 1 : 1;
  await kv.put(key, String(count), { expirationTtl: WINDOW_SECONDS });
}

export async function clearFail(env, ip) {
  const kv = getKv(env);
  if (!kv || !ip) return;
  await kv.delete(`login_fail:${ip}`);
}
