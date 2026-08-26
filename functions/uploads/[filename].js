// 提供 /uploads/:filename 静态文件访问，数据来源于 D1 uploads 表（管理后台上传的 logo）
export async function onRequestGet({ env, params }) {
  const row = await env.NAV_DB.prepare('SELECT * FROM uploads WHERE filename = ?').bind(params.filename).first();
  if (!row) return new Response('Not Found', { status: 404 });

  const binary = atob(row.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': row.mimetype || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
