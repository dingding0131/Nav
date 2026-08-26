import { randomId } from './crypto.js';

/**
 * 从多个来源拉取网站图标，并保存到 D1 uploads 表。
 * Cloudflare Workers 在边缘可访问 Google，国内用户访问时读本地 /uploads/ 即可。
 */
export async function fetchAndStoreFavicon(env, siteUrl) {
  if (!env?.NAV_DB || !siteUrl) return null;

  let host;
  try {
    let u = String(siteUrl).trim();
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    host = new URL(u).hostname;
  } catch {
    return null;
  }
  if (!host) return null;

  // 按优先级尝试多个图标源（Workers 出口不在国内，Google 可用）
  const sources = [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${host}.ico`,
    `https://${host}/favicon.ico`,
    `https://${host}/favicon.png`,
    `https://favicon.im/${host}?larger=true`,
  ];

  for (const src of sources) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      let res;
      try {
        res = await fetch(src, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; NavItemBot/1.0)',
            Accept: 'image/*,*/*',
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (!res.ok) continue;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      // 排除明显不是图片的响应
      if (contentType.includes('text/html') || contentType.includes('application/json')) continue;

      const buf = await res.arrayBuffer();
      // 太小多半是空图/1x1 占位
      if (!buf || buf.byteLength < 50 || buf.byteLength > 1.5 * 1024 * 1024) continue;

      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);

      let ext = 'png';
      if (contentType.includes('svg')) ext = 'svg';
      else if (contentType.includes('jpeg') || contentType.includes('jpg')) ext = 'jpg';
      else if (contentType.includes('webp')) ext = 'webp';
      else if (contentType.includes('ico') || contentType.includes('icon')) ext = 'ico';
      else if (contentType.includes('gif')) ext = 'gif';
      else if (src.endsWith('.ico')) ext = 'ico';

      const filename = `fav_${Date.now()}_${randomId().slice(0, 8)}.${ext}`;
      const mime = contentType.startsWith('image/')
        ? contentType.split(';')[0].trim()
        : `image/${ext === 'ico' ? 'x-icon' : ext}`;

      await env.NAV_DB.prepare(
        'INSERT INTO uploads (filename, mimetype, data, created_at) VALUES (?, ?, ?, ?)'
      )
        .bind(filename, mime, base64, new Date().toISOString())
        .run();

      return filename;
    } catch (e) {
      // skip
    }
  }
  return null;
}

/** 仅生成外链图标地址（不落库），国内备用 */
export function externalFaviconUrls(siteUrl) {
  try {
    let u = String(siteUrl).trim();
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    const host = new URL(u).hostname;
    return [
      `https://icons.duckduckgo.com/ip3/${host}.ico`,
      `https://favicon.im/${host}?larger=true`,
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`,
      `https://${host}/favicon.ico`,
    ];
  } catch {
    return [];
  }
}
