// LRC lyrics parsing and serialising.
//
// Supports:
//   [mm:ss.xx]text                    line timestamps (several per line allowed)
//   [mm:ss.xx]<mm:ss.xx>word <..>word  "enhanced" word-level timestamps
//   [offset:+/-ms]                     global offset tag
// A timed line with no text marks the end of the previous line (an interlude).

const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TAG = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
const META_TAG = /^\[([a-zA-Z#]+):(.*)\]\s*$/;

function toSeconds(min, sec, frac) {
  let f = 0;
  if (frac) f = Number(frac) / 10 ** frac.length;
  return Number(min) * 60 + Number(sec) + f;
}

export function isLrc(text) {
  return /^\s*\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/m.test(text || '');
}

function parseWords(body, lineTime) {
  WORD_TAG.lastIndex = 0;
  if (!WORD_TAG.test(body)) return null;
  WORD_TAG.lastIndex = 0;
  const words = [];
  let m, lastTime = lineTime, lastIdx = 0, pendingText = '';
  // Text before the first tag belongs to the line start.
  while ((m = WORD_TAG.exec(body))) {
    const chunk = body.slice(lastIdx, m.index);
    pendingText += chunk;
    if (pendingText) words.push({ time: lastTime, text: pendingText });
    pendingText = '';
    lastTime = toSeconds(m[1], m[2], m[3]);
    lastIdx = m.index + m[0].length;
  }
  const tail = body.slice(lastIdx);
  if (tail) words.push({ time: lastTime, text: tail });
  else if (words.length) words.push({ time: lastTime, text: '' }); // end marker
  return words;
}

/**
 * Parse LRC text.
 * @returns {{lines: {time:number, end?:number, text:string, words?:{time:number,text:string}[]}[], offset:number}}
 */
export function parseLrc(text) {
  const raw = [];
  let offset = 0;
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const meta = line.match(META_TAG);
    if (meta && !/^\d/.test(meta[1])) {
      if (meta[1].toLowerCase() === 'offset') offset = Number(meta[2]) / 1000 || 0;
      continue;
    }
    TIME_TAG.lastIndex = 0;
    const times = [];
    let m, bodyStart = 0;
    // Timestamps must be leading: [t1][t2]text
    while ((m = TIME_TAG.exec(line)) && m.index === bodyStart) {
      times.push(toSeconds(m[1], m[2], m[3]));
      bodyStart = m.index + m[0].length;
    }
    if (!times.length) continue;
    const body = line.slice(bodyStart);
    for (const t of times) {
      const words = parseWords(body, t);
      const plain = (words ? words.map((w) => w.text).join('') : body).trim();
      raw.push({ time: t, text: plain, words: words ? words.filter((w) => w.text.trim() || w === words[words.length - 1]) : undefined });
    }
  }
  raw.sort((a, b) => a.time - b.time);

  // LRC offset: positive value means lyrics should appear earlier.
  if (offset) for (const l of raw) {
    l.time -= offset;
    if (l.words) for (const w of l.words) w.time -= offset;
  }

  const lines = [];
  for (const l of raw) {
    if (!l.text) {
      // Empty timed line: ends the previous line.
      if (lines.length && lines[lines.length - 1].end == null) lines[lines.length - 1].end = l.time;
      continue;
    }
    const out = { time: l.time, text: l.text };
    if (l.words && l.words.length) out.words = l.words;
    lines.push(out);
  }
  return { lines, offset };
}

/** Plain (untimed) lyrics → lines with time = null. */
export function parsePlain(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !/^\[[a-zA-Z]+:.*\]$/.test(s))
    .map((s) => ({ time: null, text: s }));
}

function fmt(t) {
  t = Math.max(0, t);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

/** Serialise lines (with numeric `time`) back to LRC. Untimed lines are skipped. */
export function toLrc(lines, meta = {}) {
  const out = [];
  if (meta.title) out.push(`[ti:${meta.title}]`);
  if (meta.artist) out.push(`[ar:${meta.artist}]`);
  const timed = lines.filter((l) => l.time != null);
  timed.forEach((l, i) => {
    out.push(`[${fmt(l.time)}]${l.text}`);
    const next = timed[i + 1];
    if (l.end != null && (!next || l.end < next.time - 0.01)) out.push(`[${fmt(l.end)}]`);
  });
  return out.join('\n');
}
