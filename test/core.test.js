import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLrc, parsePlain, toLrc, isLrc } from '../src/lrc.js';
import { segment, buildTimeline, lineIndexAt, progressAt } from '../src/timing.js';
import { parseVideoId, guessSong, buildQueries, scoreResult, splitScripts } from '../src/search.js';

test('parseVideoId handles common link shapes', () => {
  assert.equal(parseVideoId('https://youtu.be/bu7nU9Mhpyo?si=Ayl5SZ6zVNvWQh6u'), 'bu7nU9Mhpyo');
  assert.equal(parseVideoId('https://www.youtube.com/watch?v=bu7nU9Mhpyo&t=30s'), 'bu7nU9Mhpyo');
  assert.equal(parseVideoId('https://m.youtube.com/watch?v=bu7nU9Mhpyo'), 'bu7nU9Mhpyo');
  assert.equal(parseVideoId('https://music.youtube.com/watch?v=bu7nU9Mhpyo'), 'bu7nU9Mhpyo');
  assert.equal(parseVideoId('youtube.com/shorts/bu7nU9Mhpyo'), 'bu7nU9Mhpyo');
  assert.equal(parseVideoId('https://www.youtube.com/embed/bu7nU9Mhpyo'), 'bu7nU9Mhpyo');
  assert.equal(parseVideoId('bu7nU9Mhpyo'), 'bu7nU9Mhpyo');
  assert.equal(parseVideoId('https://example.com/watch?v=bu7nU9Mhpyo'), null);
  assert.equal(parseVideoId('hello'), null);
});

test('parseLrc reads timestamps, repeats, offsets and interlude markers', () => {
  const { lines } = parseLrc(`[ti:Song]
[00:01.00]第一句
[00:05.50][00:20.00]重複句
[00:09.000]第三句
[00:12.00]
[01:02.5]最後`);
  assert.deepEqual(lines.map((l) => [l.time, l.text]), [
    [1, '第一句'], [5.5, '重複句'], [9, '第三句'], [20, '重複句'], [62.5, '最後'],
  ]);
  assert.equal(lines[2].end, 12);

  const shifted = parseLrc('[offset:+500]\n[00:10.00]a');
  assert.equal(shifted.lines[0].time, 9.5);
});

test('parseLrc reads enhanced word timestamps', () => {
  const { lines } = parseLrc('[00:10.00]<00:10.00>Hello <00:10.80>world<00:12.00>');
  assert.equal(lines[0].text, 'Hello world');
  assert.deepEqual(lines[0].words.map((w) => w.time), [10, 10.8, 12]);
  const tl = buildTimeline(lines);
  assert.equal(tl[0].segs.length, 2);
  assert.equal(tl[0].end, 12);
  assert.equal(progressAt(tl[0], 10.4), 0.5);
});

test('toLrc round-trips', () => {
  const src = [{ time: 1, text: 'a', end: 3 }, { time: 3, text: 'b' }, { time: 61.25, text: 'c', end: 64 }];
  const out = toLrc(src);
  assert.equal(out, '[00:01.00]a\n[00:03.00]b\n[01:01.25]c\n[01:04.00]');
  assert.deepEqual(parseLrc(out).lines.map((l) => l.time), [1, 3, 61.25]);
  assert.ok(isLrc(out));
  assert.ok(!isLrc('just words'));
  assert.equal(parsePlain('a\n\n b \n[ar:x]').length, 2);
});

test('segment splits CJK per char and Latin per word', () => {
  assert.deepEqual(segment('我愛你，baby love').map((s) => s.text), ['我', '愛', '你，', 'baby ', 'love']);
  assert.deepEqual(segment('(啊) 好').map((s) => s.text), ['(啊) ', '好']);
});

test('buildTimeline bounds each line before the next and fills monotonically', () => {
  const tl = buildTimeline([{ time: 10, text: '一二三四' }, { time: 12, text: '五六' }, { time: 40, text: '七' }]);
  assert.ok(tl[0].end <= 12);
  assert.ok(tl[1].end < 20, 'long gaps do not stretch a short line');
  assert.equal(lineIndexAt(tl, 5), -1);
  assert.equal(lineIndexAt(tl, 12.1), 1);
  assert.equal(lineIndexAt(tl, 99), 2);
  let prev = -1;
  for (let t = 9; t < 13; t += 0.1) {
    const p = progressAt(tl[0], t);
    assert.ok(p >= prev);
    prev = p;
  }
  assert.equal(progressAt(tl[0], 13), 4);
});

test('guessSong understands common MV title shapes', () => {
  assert.deepEqual(guessSong('周杰倫 Jay Chou【告白氣球 Love Confession】Official MV'), { song: '告白氣球 Love Confession', artist: '周杰倫 Jay Chou' });
  assert.deepEqual(guessSong('Taylor Swift - Anti-Hero (Official Music Video)'), { song: 'Anti-Hero', artist: 'Taylor Swift' });
  assert.deepEqual(guessSong('鄧紫棋 G.E.M. - 句號 Full Stop (Official Music Video)'), { song: '句號 Full Stop', artist: '鄧紫棋 G.E.M.' });
  assert.deepEqual(guessSong('五月天 Mayday [ 突然好想你 Suddenly Missing You So Bad ] Official Music Video'), { song: '突然好想你 Suddenly Missing You So Bad', artist: '五月天 Mayday' });
  assert.deepEqual(guessSong('Someone Like You', 'Adele - Topic'), { song: 'Someone Like You', artist: 'Adele' });
  assert.deepEqual(guessSong('告五人 Accusefive [愛人錯過 Sorry I Missed You] Official Music Video'), { song: '愛人錯過 Sorry I Missed You', artist: '告五人 Accusefive' });
});

test('buildQueries puts the CJK title + artist first', () => {
  const q = buildQueries('周杰倫 Jay Chou【告白氣球 Love Confession】Official MV', '周杰倫 Jay Chou');
  assert.equal(q[0], '告白氣球 周杰倫');
  assert.ok(q.includes('Love Confession Jay Chou'));
  assert.ok(q.length <= 5);
  assert.deepEqual(splitScripts('告白氣球 Love Confession'), ['告白氣球', 'Love Confession']);
});

test('scoreResult prefers synced lyrics with matching duration and names', () => {
  const ctx = { title: '周杰倫 Jay Chou【告白氣球】', author: '周杰倫 Jay Chou', duration: 220 };
  const good = scoreResult({ trackName: '告白氣球', artistName: '周杰倫', duration: 215, syncedLyrics: '[00:01.00]x' }, ctx);
  const plain = scoreResult({ trackName: '告白氣球', artistName: '周杰倫', duration: 215, plainLyrics: 'x' }, ctx);
  const wrong = scoreResult({ trackName: '別的歌', artistName: '別人', duration: 300, syncedLyrics: '[00:01.00]x' }, ctx);
  assert.ok(good > plain);
  assert.ok(good > wrong);
});
