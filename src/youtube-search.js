// Search YouTube for videos by song name, using the YouTube Data API v3.
// Needs a (free) API key; see README for how to make one. Only videos that
// allow embedding are returned, so every result can play inside this page.

const API = 'https://www.googleapis.com/youtube/v3';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** The API returns titles HTML-escaped ("Don&#39;t"). Turn them back into text. */
export function decodeEntities(s) {
  return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** "PT1H2M3S" → 3723 seconds. */
export function parseIsoDuration(s) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(s || ''));
  if (!m) return 0;
  const [, d, h, min, sec] = m.map((x) => Number(x) || 0);
  return d * 86400 + h * 3600 + min * 60 + sec;
}

/** Whether the text in the top box is a link rather than a song name. */
export function looksLikeLink(s) {
  return /(^https?:\/\/)|youtu\.be\/|youtube(-nocookie)?\.com\//i.test(String(s || '').trim());
}

export function searchUrl(q, key, maxResults = 12) {
  const p = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults: String(maxResults),
    regionCode: 'TW',
    relevanceLanguage: 'zh-Hant',
    q,
    key,
  });
  return `${API}/search?${p}`;
}

/** Turn an API error response into a message a person can act on. */
export function explainError(status, body) {
  const reason = body?.error?.errors?.[0]?.reason || body?.error?.status || '';
  const msg = body?.error?.message || '';
  if (/quota/i.test(reason)) return '今天的 YouTube 搜尋額度用完了（每天約 100 次），明天下午會恢復。這段時間可以直接貼影片網址。';
  if (/keyInvalid|API_KEY_INVALID/i.test(reason) || /API key not valid/i.test(msg)) return 'YouTube API 金鑰無效，請檢查設定裡的金鑰。';
  if (/referer|ipRefererBlocked|API_KEY_HTTP_REFERRER_BLOCKED/i.test(reason + msg)) return '這個 API 金鑰不允許從這個網址使用，請在 Google Cloud 的金鑰「網站限制」加入這個網站。';
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason) || /has not been used|is disabled/i.test(msg)) return '這把金鑰所在的專案還沒啟用「YouTube Data API v3」，請到 Google Cloud 啟用。';
  return `YouTube 搜尋失敗（${status}${msg ? '：' + msg : ''}）`;
}

async function getJson(url, signal) {
  const res = await fetch(url, { signal });
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) throw new Error(explainError(res.status, body));
  return body;
}

/**
 * @returns {Promise<{id:string,title:string,channel:string,thumb:string,duration:number}[]>}
 */
export async function searchVideos(q, key, { signal } = {}) {
  const data = await getJson(searchUrl(q, key), signal);
  const items = (data.items || []).filter((it) => it.id && it.id.videoId);
  const out = items.map((it) => {
    const sn = it.snippet || {};
    const th = sn.thumbnails || {};
    return {
      id: it.id.videoId,
      title: decodeEntities(sn.title),
      channel: decodeEntities(sn.channelTitle),
      thumb: (th.medium || th.high || th.default || {}).url || `https://i.ytimg.com/vi/${it.id.videoId}/mqdefault.jpg`,
      live: sn.liveBroadcastContent === 'live',
      duration: 0,
    };
  });
  if (!out.length) return out;
  // Durations cost 1 quota unit for all results; nice to have, not essential.
  try {
    const p = new URLSearchParams({ part: 'contentDetails', id: out.map((v) => v.id).join(','), key });
    const det = await getJson(`${API}/videos?${p}`, signal);
    const byId = new Map((det.items || []).map((v) => [v.id, parseIsoDuration(v.contentDetails?.duration)]));
    for (const v of out) v.duration = byId.get(v.id) || 0;
  } catch { /* leave durations blank */ }
  return out;
}
