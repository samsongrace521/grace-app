// Video-link parsing, YouTube-title → lyrics search queries, and result ranking.

const ID = /^[A-Za-z0-9_-]{11}$/;

/** Extract the 11-char video id from any common YouTube URL (or a bare id). */
export function parseVideoId(input) {
  const s = String(input || '').trim();
  if (ID.test(s)) return s;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    id = url.searchParams.get('v');
    if (!id) {
      const m = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
      if (m) id = m[1];
    }
  }
  return id && ID.test(id) ? id : null;
}

const NOISE = [
  /official\s*(music\s*)?(video|mv|audio|lyrics?\s*video|visualizer)/gi,
  /(music|lyrics?|lyric)\s*video/gi,
  /\b(m\/?v|4k|hd|hq|hi-?res|remaster(ed)?|live|audio|lyrics?|visualizer|teaser|performance\s*video)\b/gi,
  /(官方)?(完整|高畫質|高画质|高清|動態|动态)?(版)?\s*(mv|MV)/g,
  /官方(完整版|版|頻道|频道|正式版)?/g,
  /(動態|动态)?歌詞(版)?|(动态)?歌词(版)?|完整版|正式版|高畫質|高画质|字幕版|伴奏|純享版|纯享版/g,
  /\b(feat|ft)\.?\s.*$/gi,
];

const PAIRS = /[【\[「『《〈（(]\s*([^】\]」』》〉）)]+?)\s*[】\]」』》〉）)]/g;
const HAS_CJK = /[぀-ヿ㐀-䶿一-鿿가-힯]/;

function clean(s) {
  let out = s;
  for (const re of NOISE) out = out.replace(re, ' ');
  return out.replace(/[|｜/\\\-–—_~:：·•#]+\s*$/g, ' ').replace(/^\s*[|｜/\\\-–—_~:：·•#]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Split "告白氣球 Love Confession" into ["告白氣球", "Love Confession"]. */
export function splitScripts(s) {
  if (!HAS_CJK.test(s)) return [s.trim()].filter(Boolean);
  const cjk = s.match(/[぀-ヿ㐀-䶿一-鿿가-힯豈-﫿0-9\s.,'!?！？．·]+/g) || [];
  const cjkPart = cjk.filter((x) => HAS_CJK.test(x)).map((x) => x.trim()).join(' ').trim();
  const latin = s.replace(/[぀-ヿ㐀-䶿一-鿿가-힯豈-﫿]+/g, ' ').replace(/\s+/g, ' ').trim();
  return [cjkPart, /[A-Za-z]{2,}/.test(latin) ? latin : ''].filter(Boolean);
}

function cleanAuthor(a) {
  return String(a || '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/vevo$/i, '')
    .replace(/(official|官方頻道|官方频道|官方|channel|music|唱片|records?|entertainment)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Guess song + artist from a YouTube title and channel name.
 * @returns {{song:string, artist:string}}
 */
export function guessSong(title, author = '') {
  const raw = String(title || '');
  let song = '', artist = '';
  const brackets = [...raw.matchAll(PAIRS)].map((m) => m[1]).map(clean).filter(Boolean);
  if (brackets.length && /[【「『《]/.test(raw)) {
    song = brackets[0];
    artist = clean(raw.replace(PAIRS, ' '));
  } else {
    const t = clean(raw.replace(PAIRS, (m, inner) => (clean(inner) ? ` ${inner} ` : ' ')));
    const parts = t.split(/\s+[-–—|｜]\s+|\s*[|｜]\s*/).map((x) => x.trim()).filter(Boolean);
    const outside = clean(raw.replace(PAIRS, ' '));
    if (parts.length >= 2) {
      artist = parts[0];
      song = parts[1];
    } else if (brackets.length && outside) {
      // "Artist [Song] Official Video"
      song = brackets[0];
      artist = outside;
    } else {
      song = t || brackets[0] || '';
    }
  }
  if (!artist) artist = cleanAuthor(author);
  return { song: clean(song), artist: clean(artist) };
}

/** Ordered, de-duplicated free-text queries to try against the lyrics database. */
export function buildQueries(title, author = '') {
  const { song, artist } = guessSong(title, author);
  const songs = splitScripts(song);
  const artists = splitScripts(artist);
  const qs = [];
  const add = (...p) => {
    const q = p.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (q && !qs.includes(q)) qs.push(q);
  };
  for (const s of songs) add(s, artists[0]);
  for (const s of songs) add(s, artists[1]);
  for (const s of songs) add(s);
  add(clean(title));
  return qs.slice(0, 5);
}

function norm(s) {
  return String(s || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

/**
 * Rank a LRCLIB record against the video. Higher is better.
 * @param {{trackName:string, artistName:string, duration:number, syncedLyrics?:string, plainLyrics?:string, instrumental?:boolean}} rec
 * @param {{title:string, author:string, duration:number, variants?:string[]}} ctx
 */
export function scoreResult(rec, ctx) {
  let s = 0;
  if (rec.instrumental) s -= 200;
  if (rec.syncedLyrics) s += 100;
  else if (rec.plainLyrics) s += 10;
  if (ctx.duration && rec.duration) {
    const diff = Math.abs(rec.duration - ctx.duration);
    // MVs often have an intro/outro, so be forgiving up to ~15s.
    s += diff <= 3 ? 40 : diff <= 15 ? 25 - diff : Math.max(-40, -diff);
  }
  const hay = [ctx.title, ctx.author, ...(ctx.variants || [])].map(norm).join('|');
  const track = norm(rec.trackName);
  if (track && hay.includes(track)) s += 30;
  const art = norm(rec.artistName);
  if (art && hay.includes(art)) s += 20;
  else if (art) for (const piece of String(rec.artistName).split(/[,&、/]|\s+/)) {
    const p = norm(piece);
    if (p.length >= 2 && hay.includes(p)) { s += 12; break; }
  }
  return s;
}
