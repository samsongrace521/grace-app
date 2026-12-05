// Turns lyric lines into a karaoke timeline: every line gets a start/end and
// is split into segments (one CJK character, or one Latin word) that each get
// their own start/end, so the colour fill can sweep across the line.
//
// Most synced lyrics only time the start of each line. Inside a line we spread
// the time by how long each segment takes to sing (CJK char ≈ one beat, Latin
// words by syllables). Lines that carry word-level timestamps use those as-is.

const CJK = /[⺀-⿿぀-ヿ㄀-ㄯ㆐-ㇿ㐀-䶿一-鿿가-힯豈-﫿]/;
const WORD = /[A-Za-z0-9À-ɏ'’]/;

export const SECONDS_PER_UNIT = 0.5;

function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  let n = (w.match(/[aeiouy]+/g) || []).length;
  if (n > 1 && /[^aeiou]e$/.test(w)) n -= 1;
  return Math.max(1, n);
}

/** Split a line into singable segments with relative weights. */
export function segment(text) {
  const segs = [];
  let lead = '';
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; ) {
    const c = chars[i];
    if (CJK.test(c)) {
      segs.push({ text: lead + c, w: 1 });
      lead = '';
      i++;
    } else if (WORD.test(c)) {
      let j = i;
      while (j < chars.length && WORD.test(chars[j])) j++;
      const word = chars.slice(i, j).join('');
      segs.push({ text: lead + word, w: /^\d+$/.test(word) ? word.length * 0.8 : syllables(word) * 0.75 });
      lead = '';
      i = j;
    } else {
      // Spaces and punctuation: glue onto the previous segment (or the next one at line start).
      if (segs.length) segs[segs.length - 1].text += c;
      else lead += c;
      i++;
    }
  }
  if (lead) {
    if (segs.length) segs[segs.length - 1].text += lead;
    else segs.push({ text: lead, w: 1 });
  }
  return segs;
}

/** How long a line probably takes to sing, in seconds. */
export function estimateDuration(segs) {
  const units = segs.reduce((a, s) => a + s.w, 0);
  return Math.min(14, Math.max(1.2, units * SECONDS_PER_UNIT + 0.6));
}

/**
 * @param {{time:number,end?:number,text:string,words?:{time:number,text:string}[]}[]} lines timed lines, sorted
 * @param {number} [mediaEnd] video length; bounds the last line
 */
export function buildTimeline(lines, mediaEnd = Infinity) {
  const timed = lines.filter((l) => l.time != null && l.text);
  return timed.map((l, i) => {
    const next = timed[i + 1];
    const nextStart = next ? next.time : Math.min(mediaEnd, l.time + 30);
    if (l.words && l.words.length > 1) {
      const ws = l.words;
      const last = ws[ws.length - 1];
      const hasEndMarker = !last.text;
      const words = hasEndMarker ? ws.slice(0, -1) : ws;
      const lineEnd = hasEndMarker ? last.time : l.end ?? Math.min(nextStart, words[words.length - 1].time + 1);
      const segs = words.map((w, k) => ({
        text: w.text,
        start: w.time,
        end: k + 1 < words.length ? words[k + 1].time : Math.max(w.time + 0.1, lineEnd),
      }));
      return { start: l.time, end: segs[segs.length - 1].end, text: l.text, segs };
    }
    const parts = segment(l.text);
    let end = l.end ?? Math.min(nextStart - 0.12, l.time + estimateDuration(parts));
    end = Math.max(end, l.time + 0.3);
    const total = parts.reduce((a, s) => a + s.w, 0) || 1;
    let t = l.time;
    const segs = parts.map((p) => {
      const d = ((end - l.time) * p.w) / total;
      const s = { text: p.text, start: t, end: t + d };
      t += d;
      return s;
    });
    return { start: l.time, end, text: l.text, segs };
  });
}

/** Index of the line whose start is the latest one ≤ t, or -1. */
export function lineIndexAt(timeline, t) {
  let lo = 0, hi = timeline.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (timeline[mid].start <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

/** Fill progress through a line, as a fractional segment count in [0, segs.length]. */
export function progressAt(line, t) {
  const segs = line.segs;
  if (t <= line.start) return 0;
  if (t >= line.end) return segs.length;
  for (let k = 0; k < segs.length; k++) {
    const s = segs[k];
    if (t < s.end) return t <= s.start ? k : k + (t - s.start) / (s.end - s.start || 1);
  }
  return segs.length;
}
