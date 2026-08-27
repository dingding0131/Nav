import { json, handleOptions } from '../../_lib/http.js';

export const onRequestOptions = () => handleOptions();

/** WMO 天气代码 → 中文简述 + emoji */
const WMO = {
  0: { text: '晴', icon: '☀️' },
  1: { text: '大部晴朗', icon: '🌤️' },
  2: { text: '局部多云', icon: '⛅' },
  3: { text: '阴', icon: '☁️' },
  45: { text: '雾', icon: '🌫️' },
  48: { text: '雾凇', icon: '🌫️' },
  51: { text: '小毛毛雨', icon: '🌦️' },
  53: { text: '毛毛雨', icon: '🌦️' },
  55: { text: '大毛毛雨', icon: '🌧️' },
  56: { text: '冻毛毛雨', icon: '🌧️' },
  57: { text: '强冻毛毛雨', icon: '🌧️' },
  61: { text: '小雨', icon: '🌧️' },
  63: { text: '中雨', icon: '🌧️' },
  65: { text: '大雨', icon: '🌧️' },
  66: { text: '冻雨', icon: '🌧️' },
  67: { text: '强冻雨', icon: '🌧️' },
  71: { text: '小雪', icon: '🌨️' },
  73: { text: '中雪', icon: '🌨️' },
  75: { text: '大雪', icon: '❄️' },
  77: { text: '雪粒', icon: '🌨️' },
  80: { text: '小阵雨', icon: '🌦️' },
  81: { text: '阵雨', icon: '🌧️' },
  82: { text: '强阵雨', icon: '⛈️' },
  85: { text: '小阵雪', icon: '🌨️' },
  86: { text: '强阵雪', icon: '❄️' },
  95: { text: '雷暴', icon: '⛈️' },
  96: { text: '雷暴伴冰雹', icon: '⛈️' },
  99: { text: '强雷暴冰雹', icon: '⛈️' },
};

/**
 * GET /api/weather
 * 位置优先使用 Cloudflare 边缘节点提供的 geo（访客 IP 对应城市），
 * 天气数据来自 Open-Meteo（免费、无需 Key、可长期使用）。
 */
export async function onRequestGet({ request }) {
  try {
    const cf = request.cf || {};
    let lat = cf.latitude != null ? Number(cf.latitude) : null;
    let lon = cf.longitude != null ? Number(cf.longitude) : null;
    let city = cf.city || '';
    let region = cf.region || cf.regionCode || '';
    let country = cf.country || '';

    // 本地开发 / 无 geo 时的兜底（上海）
    if (lat == null || lon == null || Number.isNaN(lat) || Number.isNaN(lon)) {
      lat = 31.23;
      lon = 121.47;
      if (!city) city = '上海';
      if (!country) country = 'CN';
    }

    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,apparent_temperature` +
      `&timezone=auto&forecast_days=1`;

    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      cf: { cacheTtl: 600, cacheEverything: true },
    });
    if (!res.ok) {
      return json({ error: '天气服务暂时不可用' }, 502);
    }
    const data = await res.json();
    const cur = data.current || {};
    const code = cur.weather_code ?? 0;
    const meta = WMO[code] || { text: '未知', icon: '🌡️' };

    const locationLabel = [city, region, country].filter(Boolean).join(' · ') || '当前位置';

    return json(
      {
        location: locationLabel,
        city: city || null,
        region: region || null,
        country: country || null,
        temperature: cur.temperature_2m != null ? Math.round(cur.temperature_2m) : null,
        feelsLike: cur.apparent_temperature != null ? Math.round(cur.apparent_temperature) : null,
        humidity: cur.relative_humidity_2m ?? null,
        windSpeed: cur.wind_speed_10m != null ? Math.round(cur.wind_speed_10m) : null,
        weatherCode: code,
        text: meta.text,
        icon: meta.icon,
        source: 'Open-Meteo',
        updatedAt: cur.time || null,
      },
      200,
      {
        'Cache-Control': 'public, max-age=300',
      }
    );
  } catch (e) {
    return json({ error: '获取天气失败' }, 500);
  }
}
