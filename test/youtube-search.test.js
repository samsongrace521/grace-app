import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeEntities, parseIsoDuration, looksLikeLink, searchUrl, explainError, searchVideos } from '../src/youtube-search.js';

test('decodeEntities restores API titles', () => {
  assert.equal(decodeEntities('Don&#39;t Stop &amp; Go &quot;Live&quot; &#x4E2D;'), 'Don\'t Stop & Go "Live" 中');
  assert.equal(decodeEntities('&bogus; ok'), '&bogus; ok');
});

test('parseIsoDuration reads ISO 8601 durations', () => {
  assert.equal(parseIsoDuration('PT4M3S'), 243);
  assert.equal(parseIsoDuration('PT1H2M3S'), 3723);
  assert.equal(parseIsoDuration('PT45S'), 45);
  assert.equal(parseIsoDuration('P0D'), 0);
  assert.equal(parseIsoDuration('nonsense'), 0);
});

test('looksLikeLink tells links from song names', () => {
  assert.ok(looksLikeLink('https://youtu.be/bu7nU9Mhpyo'));
  assert.ok(looksLikeLink('youtube.com/watch?v=bu7nU9Mhpyo'));
  assert.ok(looksLikeLink('m.youtube.com/watch?v=bu7nU9Mhpyo'));
  assert.ok(!looksLikeLink('告白氣球'));
  assert.ok(!looksLikeLink('Butterflies')); // 11 letters, but a song name
  assert.ok(!looksLikeLink('周杰倫 告白氣球 MV'));
});

test('searchUrl asks only for embeddable videos', () => {
  const u = new URL(searchUrl('告白氣球', 'KEY'));
  assert.equal(u.searchParams.get('q'), '告白氣球');
  assert.equal(u.searchParams.get('videoEmbeddable'), 'true');
  assert.equal(u.searchParams.get('type'), 'video');
  assert.equal(u.searchParams.get('key'), 'KEY');
});

test('explainError gives actionable messages', () => {
  assert.match(explainError(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }), /額度/);
  assert.match(explainError(400, { error: { message: 'API key not valid. Please pass a valid API key.' } }), /金鑰無效/);
  assert.match(explainError(403, { error: { errors: [{ reason: 'ipRefererBlocked' }], message: 'Requests from referer are blocked.' } }), /網站限制/);
  assert.match(explainError(403, { error: { errors: [{ reason: 'accessNotConfigured' }] } }), /啟用/);
  assert.match(explainError(500, null), /500/);
});

test('searchVideos maps results and fills durations', async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    const body = url.includes('/search?')
      ? { items: [
          { id: { videoId: 'bu7nU9Mhpyo' }, snippet: { title: 'A &amp; B', channelTitle: 'Ch', thumbnails: { medium: { url: 'https://i.ytimg.com/x.jpg' } } } },
          { id: { channelId: 'nope' }, snippet: {} },
        ] }
      : { items: [{ id: 'bu7nU9Mhpyo', contentDetails: { duration: 'PT3M35S' } }] };
    return { ok: true, status: 200, json: async () => body };
  };
  const vids = await searchVideos('q', 'KEY');
  assert.deepEqual(vids, [{ id: 'bu7nU9Mhpyo', title: 'A & B', channel: 'Ch', thumb: 'https://i.ytimg.com/x.jpg', live: false, duration: 215 }]);
  assert.equal(calls.length, 2);

  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => ({ error: { errors: [{ reason: 'quotaExceeded' }] } }) });
  await assert.rejects(searchVideos('q', 'KEY'), /額度/);
});
