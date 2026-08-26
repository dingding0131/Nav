// 极简 JWT (HS256) 实现，基于 Web Crypto API，无第三方依赖
import { randomHex } from './crypto.js';

function base64url(input) {
  let bytes;
  if (typeof input === 'string') bytes = new TextEncoder().encode(input);
  else bytes = new Uint8Array(input);
  let str = btoa(String.fromCharCode(...bytes));
  return str.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function getKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signJWT(payload, secret, expiresInSeconds = 604800) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + expiresInSeconds };
  const encHeader = base64url(JSON.stringify(header));
  const encBody = base64url(JSON.stringify(body));
  const data = `${encHeader}.${encBody}`;
  const key = await getKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return `${data}.${base64url(sig)}`;
}

export async function verifyJWT(token, secret) {
  const parts = (token || '').split('.');
  if (parts.length !== 3) throw new Error('invalid token');
  const [encHeader, encBody, encSig] = parts;
  const key = await getKey(secret);
  const sig = base64urlDecode(encSig);
  const valid = await crypto.subtle.verify('HMAC', key, sig, new TextEncoder().encode(`${encHeader}.${encBody}`));
  if (!valid) throw new Error('invalid signature');
  const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(encBody)));
  if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) throw new Error('token expired');
  return payload;
}

export async function getJwtSecret(env) {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  const kv = env.NAV_KV || env.KV;
  if (!kv) return 'nav-item-cf-fallback-secret-please-set-JWT_SECRET';
  let secret = await kv.get('jwt_secret');
  if (!secret) {
    secret = randomHex(32);
    await kv.put('jwt_secret', secret);
  }
  return secret;
}

export async function requireAuth(request, env) {
  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ') && !authHeader.startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const secret = await getJwtSecret(env);
    return await verifyJWT(token, secret);
  } catch {
    return null;
  }
}
