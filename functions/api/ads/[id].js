import { json, handleOptions, readJson } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/jwt.js';

export const onRequestOptions = () => handleOptions();

export async function onRequestPut({ request, env, params }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  const { img, url } = await readJson(request);
  const res = await env.NAV_DB.prepare('UPDATE ads SET img=?, url=? WHERE id=?').bind(img, url, params.id).run();
  return json({ changed: res.meta.changes });
}

export async function onRequestDelete({ request, env, params }) {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: '登录已过期或无效，请重新登录' }, 401);

  const res = await env.NAV_DB.prepare('DELETE FROM ads WHERE id=?').bind(params.id).run();
  return json({ deleted: res.meta.changes });
}
