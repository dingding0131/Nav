import { json, handleOptions } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';
import { randomId } from '../../_lib/crypto.js';

export const onRequestOptions = () => handleOptions();

const MAX_SIZE = 2 * 1024 * 1024; // 2MB，避免单个 D1 行过大

export async function onRequestPost({ request, env }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: 'No file uploaded' }, 400);
  }
  const file = form.get('logo');
  if (!file || typeof file === 'string') return json({ error: 'No file uploaded' }, 400);
  if (file.size > MAX_SIZE) return json({ error: '文件过大，最大支持 2MB' }, 400);

  const ext = (file.name && file.name.includes('.')) ? file.name.split('.').pop() : 'png';
  const filename = `${Date.now()}_${randomId().slice(0, 8)}.${ext}`;

  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const base64 = btoa(binary);

  await env.NAV_DB.prepare(
    'INSERT INTO uploads (filename, mimetype, data, created_at) VALUES (?, ?, ?, ?)'
  )
    .bind(filename, file.type || 'application/octet-stream', base64, new Date().toISOString())
    .run();

  return json({ filename, url: '/uploads/' + filename });
}
