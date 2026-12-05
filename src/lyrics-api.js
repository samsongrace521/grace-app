// Lyrics lookup against LRCLIB (https://lrclib.net), a free, open, CORS-enabled
// database of time-synced lyrics. No API key needed.

import { buildQueries, scoreResult, guessSong, splitScripts } from './search.js';

const API = 'https://lrclib.net/api';

async function getJson(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`歌詞服務回應 ${res.status}`);
  return res.json();
}

export async function searchText(q, signal) {
  return getJson(`${API}/search?q=${encodeURIComponent(q)}`, signal);
}

/**
 * Search with several queries derived from the video, merge and rank.
 * @param {{title:string, author:string, duration:number}} video
 * @param {{toSimplified?:(s:string)=>string, extraQuery?:string, signal?:AbortSignal}} opts
 * @returns {Promise<{results:object[], queries:string[]}>}
 */
export async function findLyrics(video, opts = {}) {
  let queries = opts.extraQuery ? [opts.extraQuery] : buildQueries(video.title, video.author);
  // Much of the database is in Simplified Chinese; also try a simplified spelling.
  if (opts.toSimplified) {
    const simp = queries.map(opts.toSimplified).filter((q) => !queries.includes(q));
    queries = [...queries.slice(0, 2), ...simp.slice(0, 2), ...queries.slice(2)];
  }
  queries = [...new Set(queries)].slice(0, 6);

  const settled = await Promise.allSettled(queries.map((q) => searchText(q, opts.signal)));
  const failed = settled.filter((s) => s.status === 'rejected');
  if (failed.length === settled.length && failed.length) throw failed[0].reason;

  const { song, artist } = guessSong(video.title, video.author);
  const variants = [song, artist, ...splitScripts(song), ...splitScripts(artist)];
  if (opts.toSimplified) variants.push(...variants.map(opts.toSimplified), opts.toSimplified(video.title));
  if (opts.extraQuery) variants.push(opts.extraQuery);
  const ctx = { title: video.title, author: video.author, duration: video.duration, variants };

  const seen = new Map();
  settled.forEach((s, qi) => {
    if (s.status !== 'fulfilled' || !Array.isArray(s.value)) return;
    s.value.forEach((rec, rank) => {
      if (!rec || seen.has(rec.id)) return;
      // Small bonus for appearing early in an early (more specific) query.
      const score = scoreResult(rec, ctx) - qi * 2 - Math.min(rank, 10) * 0.5;
      seen.set(rec.id, { ...rec, score });
    });
  });
  const results = [...seen.values()].sort((a, b) => b.score - a.score).slice(0, 20);
  return { results, queries };
}

/** True when the best result is confident enough to apply without asking. */
export function isConfident(best, video) {
  if (!best || !best.syncedLyrics) return false;
  const durOk = !video.duration || !best.duration || Math.abs(best.duration - video.duration) <= 20;
  return durOk && best.score >= 150;
}
