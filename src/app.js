import { Player } from './player.js';
import { Karaoke } from './karaoke.js';
import { findLyrics, isConfident } from './lyrics-api.js';
import { parseLrc, parsePlain, toLrc, isLrc } from './lrc.js';
import { buildTimeline } from './timing.js';
import { parseVideoId, buildQueries } from './search.js';
import { searchVideos, looksLikeLink } from './youtube-search.js';
import { YOUTUBE_API_KEY } from './config.js';

const $ = (s) => document.querySelector(s);
const OPENCC_URL = 'https://cdn.jsdelivr.net/npm/opencc-js@1.4.2/dist/umd/full.js';

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const state = {
  videoId: null,
  meta: { title: '', author: '', duration: 0 },
  lines: [],            // timed lines currently in use
  timeline: [],
  offset: 0,            // seconds; positive = lyrics earlier
  sourceId: null,       // LRCLIB record id, or 'custom'
  results: [],
  prefs: store.get('ktv:prefs', { color: 'blue', size: 1, trad: true }),
  conv: null,           // { s2t, t2s } once OpenCC loads
  lastIdx: -2,
  tap: null,
};

const stage = $('#stage');
const karaoke = new Karaoke($('#karaoke'));
const player = new Player($('#player'), {
  onMeta: onMeta,
  onDuration: (d) => { state.meta.duration = d; rebuild(); },
  onError: (msg) => status(msg, true),
  onState: () => {},
});

/* ---------- small helpers ---------- */

function status(msg, err = false) {
  const el = $('#status');
  el.textContent = msg || '';
  el.classList.toggle('err', !!err);
}

function mmss(t) {
  if (t == null || !isFinite(t) || t > 1e8) return '';
  t = Math.max(0, t);
  const m = Math.floor(t / 60);
  return `${m}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function selectTab(name) {
  for (const t of document.querySelectorAll('[role=tab]')) {
    const on = t.id === `tab-${name}`;
    t.setAttribute('aria-selected', on);
    $(`#${t.getAttribute('aria-controls')}`).hidden = !on;
  }
}

/* ---------- Simplified ↔ Traditional (optional, lazy) ---------- */

let openccPromise;
function loadOpenCC() {
  if (openccPromise) return openccPromise;
  openccPromise = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = OPENCC_URL;
    s.async = true;
    s.onload = () => {
      try {
        const O = window.OpenCC;
        state.conv = { s2t: O.Converter({ from: 'cn', to: 'tw' }), t2s: O.Converter({ from: 'tw', to: 'cn' }) };
      } catch { state.conv = null; }
      resolve(state.conv);
    };
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return openccPromise;
}
function withTimeout(p, ms) {
  return Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
}

function displayLine(line) {
  const s2t = state.prefs.trad && state.conv && state.conv.s2t;
  if (!s2t) { line.segs.forEach((s) => { s.display = s.text; }); line.display = line.text; return; }
  const whole = s2t(line.text);
  line.display = whole;
  const out = Array.from(whole);
  if (out.length === Array.from(line.text).length) {
    let k = 0;
    for (const s of line.segs) {
      const n = Array.from(s.text).length;
      s.display = out.slice(k, k + n).join('');
      k += n;
    }
  } else {
    line.segs.forEach((s) => { s.display = s2t(s.text); });
  }
}

/* ---------- lyrics state ---------- */

function rebuild() {
  state.timeline = buildTimeline(state.lines, state.meta.duration || Infinity);
  state.timeline.forEach(displayLine);
  karaoke.setTimeline(state.timeline, { pages: !state.tap });
  state.lastIdx = -2;
  renderLines();
  renderResults();
}

function setLyrics(lines, sourceId, { save = true } = {}) {
  state.lines = lines;
  state.sourceId = sourceId;
  rebuild();
  renderResults();
  if (save) persist();
}

function persist() {
  if (!state.videoId || !state.lines.length) return;
  store.set(`ktv:v:${state.videoId}`, { lrc: toLrc(state.lines), sourceId: state.sourceId, offset: state.offset });
}

function setOffset(v) {
  state.offset = Math.round(v * 10) / 10;
  $('#offsetOut').value = `${state.offset > 0 ? '+' : state.offset < 0 ? '−' : '±'}${Math.abs(state.offset).toFixed(1)}s`;
  $('#offsetOut').title = state.offset > 0 ? '字幕提早' : state.offset < 0 ? '字幕延後' : '';
  persist();
}

function renderLines() {
  const ol = $('#lines');
  if (!state.timeline.length) {
    ol.innerHTML = '<li class="hint">還沒有歌詞。</li>';
    return;
  }
  ol.innerHTML = state.timeline
    .map((l, i) => `<li data-i="${i}"><button type="button"><span class="tm">${mmss(l.start - state.offset)}</span><span>${esc(l.display ?? l.text)}</span></button></li>`)
    .join('');
}

// Show names in Traditional when that preference is on (the database is often Simplified).
function tr(s) {
  const s2t = state.prefs.trad && state.conv && state.conv.s2t;
  return s2t && s ? s2t(s) : s;
}

function renderResults() {
  const ol = $('#results');
  if (!state.results.length) { ol.innerHTML = ''; return; }
  ol.innerHTML = state.results.map((r, i) => {
    const badge = r.instrumental ? '<span class="badge plain">純音樂</span>'
      : r.syncedLyrics ? '<span class="badge sync">有時間軸</span>'
      : '<span class="badge plain">只有歌詞</span>';
    return `<li><button type="button" data-r="${i}" aria-current="${r.id === state.sourceId}">
      <span class="t">${esc(tr(r.trackName))}</span><span class="d">${mmss(r.duration)}</span>
      <span class="a">${esc(tr(r.artistName))}${r.albumName ? ' · ' + esc(tr(r.albumName)) : ''}</span>${badge}</button></li>`;
  }).join('');
}

function applyRecord(rec, { auto = false } = {}) {
  if (rec.syncedLyrics) {
    setLyrics(parseLrc(rec.syncedLyrics).lines, rec.id);
    status(`${auto ? '自動選用' : '已套用'}：${tr(rec.trackName)} — ${tr(rec.artistName)}。${auto ? '不對的話可在右邊換一筆。' : ''}時間不準可以用「字幕時間」微調。`);
  } else if (rec.plainLyrics) {
    $('#paste').value = rec.plainLyrics;
    selectTab('custom');
    status('這筆只有純文字歌詞、沒有時間軸。按「開始對拍」邊聽邊按，就能做出 KTV 字幕。');
  } else {
    status('這筆是純音樂，沒有歌詞。', true);
  }
}

/* ---------- loading a video ---------- */

function loadVideo(id, { keepBox = false } = {}) {
  if (state.tap) endTap(false);
  state.videoId = id;
  state.results = [];
  state.meta = { title: '', author: '', duration: 0 };
  renderResults();
  $('#queriesUsed').textContent = '';
  stage.classList.add('loaded');
  const u = new URL(location.href);
  u.searchParams.set('v', id);
  history.replaceState(null, '', u);
  if (!keepBox) $('#url').value = `https://youtu.be/${id}`;
  syncClear();

  const saved = store.get(`ktv:v:${id}`, null);
  if (saved && saved.lrc) {
    state.offset = saved.offset || 0;
    setOffset(state.offset);
    setLyrics(parseLrc(saved.lrc).lines, saved.sourceId, { save: false });
  } else {
    setOffset(0);
    setLyrics([], null, { save: false });
  }
  status('載入影片中…');
  player.load(id).catch((e) => status(e.message, true));
}

async function onMeta(meta) {
  state.meta = { ...state.meta, ...meta };
  const q = buildQueries(meta.title, meta.author)[0] || meta.title;
  $('#q').value = q;
  syncClear();
  await runSearch();
}

async function runSearch(extraQuery) {
  if (!state.meta.title && !extraQuery) return;
  const hadLyrics = state.lines.length > 0;
  status(extraQuery ? `搜尋「${extraQuery}」…` : `找歌詞中：${state.meta.title}`);
  selectTab('results');
  $('#results').innerHTML = '<li class="hint">搜尋中…</li>';
  const conv = await withTimeout(loadOpenCC(), 5000);
  try {
    const { results, queries } = await findLyrics(state.meta, { extraQuery, toSimplified: conv && conv.t2s });
    state.results = results;
    $('#queriesUsed').textContent = results.length ? `用「${queries.slice(0, 3).join('」「')}」找到 ${results.length} 筆：` : '';
    renderResults();
    if (!results.length) {
      status('找不到歌詞。試著把搜尋框改成「歌名 歌手」再搜一次，或到「自己貼 / 對拍」貼上歌詞。', true);
      $('#results').innerHTML = '<li class="hint">沒有結果。</li>';
      return;
    }
    const best = results[0];
    if (hadLyrics && !extraQuery) {
      status('已載入上次為這支影片選的歌詞。右邊可以換一筆。');
    } else if (!extraQuery && isConfident(best, state.meta)) {
      applyRecord(best, { auto: true });
    } else {
      status('請在右邊選一筆歌詞（優先選「有時間軸」、長度接近影片的）。');
    }
  } catch (e) {
    $('#results').innerHTML = '';
    status(`歌詞搜尋失敗：${e.message}`, true);
  }
}

/* ---------- YouTube search by song name ---------- */

const ytKey = () => store.get('ktv:ytkey', '') || YOUTUBE_API_KEY;
const ytCache = new Map();
let ytAbort = null;
let ytQuery = '';

async function searchYouTube(q) {
  ytQuery = q;
  const panel = $('#yt');
  panel.hidden = false;
  $('#ytTitle').textContent = `「${q}」的 YouTube 搜尋結果`;
  $('#ytOpen').href = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  const key = ytKey();
  $('#ytNoKey').hidden = !!key;
  const list = $('#ytList');
  const msg = $('#ytMsg');
  if (!key) {
    list.innerHTML = '';
    msg.textContent = '';
    $('#keyBox').open = true;
    return;
  }
  if (ytAbort) ytAbort.abort();
  ytAbort = new AbortController();
  msg.textContent = '搜尋中…';
  list.innerHTML = '';
  try {
    const vids = ytCache.get(q) || await searchVideos(q, key, { signal: ytAbort.signal });
    ytCache.set(q, vids);
    if (q !== ytQuery) return;
    msg.textContent = vids.length ? '點一支 MV 開始唱（只列出可以在這裡播放的影片）。' : '沒有找到可以在這裡播放的影片，換個關鍵字試試（例如加上歌手名）。';
    list.innerHTML = vids.map((v) => `<li><button type="button" data-vid="${esc(v.id)}">
      <span class="th"><img src="${esc(v.thumb)}" alt="" loading="lazy">${v.duration ? `<span class="dur">${mmss(v.duration)}</span>` : v.live ? '<span class="dur">直播</span>' : ''}</span>
      <span class="vt">${esc(v.title)}</span><span class="vc">${esc(v.channel)}</span></button></li>`).join('');
  } catch (e) {
    if (e.name === 'AbortError') return;
    msg.textContent = e.message;
  }
}

$('#ytList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-vid]');
  if (!b) return;
  $('#yt').hidden = true;
  loadVideo(b.dataset.vid, { keepBox: true });
  stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#ytClose').addEventListener('click', () => { $('#yt').hidden = true; });
$('#keyForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const k = $('#ytKey').value.trim();
  if (!k) return;
  store.set('ktv:ytkey', k);
  $('#ytKey').value = '';
  $('#keyBox').open = false;
  ytCache.clear();
  if (ytQuery) searchYouTube(ytQuery);
});
$('#keyRemove').addEventListener('click', () => {
  store.set('ktv:ytkey', '');
  ytCache.clear();
  $('#ytMsg').textContent = YOUTUBE_API_KEY ? '已移除這台裝置的金鑰，改用網站預設的金鑰。' : '已移除金鑰。';
  $('#ytNoKey').hidden = !!ytKey();
});

/* ---------- tap-to-sync ---------- */

function tapLinesFromInput() {
  const raw = $('#paste').value.trim();
  if (raw) return isLrc(raw) ? parseLrc(raw).lines.map((l) => ({ text: l.text })) : parsePlain(raw);
  return state.lines.map((l) => ({ text: l.text }));
}

function startTap() {
  const lines = tapLinesFromInput();
  if (!lines.length) { status('先在框框裡貼上歌詞（一行一句）。', true); return; }
  if (!state.videoId) { status('先載入一支影片。', true); return; }
  state.tap = { lines, stamps: [], downAt: 0, prev: { lines: state.lines, sourceId: state.sourceId, offset: state.offset } };
  state.offset = 0;
  setOffset(0);
  $('#tapPanel').hidden = false;
  $('#tapHint').hidden = false;
  updateTapPreview();
  player.seek(0);
  player.play();
  $('#tapBtn').focus();
  status('對拍開始：每句開口唱的瞬間按一下（空白鍵或大按鈕），按住到這句唱完再放開會更準。');
}

function updateTapPreview() {
  const t = state.tap;
  const next = t.lines[t.stamps.length];
  $('#tapNext').textContent = next ? next.text : '（全部完成，按「完成」）';
  const preview = t.stamps.map((s) => ({ ...s }));
  if (next) preview.push({ time: 1e9, text: next.text });
  state.lines = preview;
  rebuild();
}

function tapDown() {
  const t = state.tap;
  if (!t || t.stamps.length >= t.lines.length || t.downAt) return;
  if (!player.playing) player.play();
  t.downAt = performance.now();
  t.stamps.push({ time: player.time(), text: t.lines[t.stamps.length].text });
  $('#tapBtn').classList.add('down');
  updateTapPreview();
}

function tapUp() {
  const t = state.tap;
  if (!t || !t.downAt) return;
  const held = performance.now() - t.downAt;
  t.downAt = 0;
  $('#tapBtn').classList.remove('down');
  if (held > 400 && t.stamps.length) {
    t.stamps[t.stamps.length - 1].end = player.time();
    updateTapPreview();
  }
}

function tapUndo() {
  const t = state.tap;
  if (!t || !t.stamps.length) return;
  const last = t.stamps.pop();
  updateTapPreview();
  player.seek(Math.max(0, last.time - 3));
}

function endTap(keep) {
  const t = state.tap;
  state.tap = null;
  $('#tapPanel').hidden = true;
  $('#tapHint').hidden = true;
  $('#tapBtn').classList.remove('down');
  if (keep && t.stamps.length) {
    setLyrics(t.stamps, 'custom');
    $('#paste').value = toLrc(t.stamps);
    status(`對拍完成，共 ${t.stamps.length} 句，已存起來（下次開同一支影片會自動套用）。`);
  } else {
    state.offset = t.prev.offset;
    setOffset(state.offset);
    setLyrics(t.prev.lines, t.prev.sourceId, { save: false });
    if (keep) status('沒有拍到任何一句。');
  }
}

/* ---------- render loop ---------- */

function frame() {
  const t = player.time() + state.offset;
  const i = karaoke.update(t);
  if (i !== state.lastIdx) {
    state.lastIdx = i;
    const ol = $('#lines');
    ol.querySelector('li.on')?.classList.remove('on');
    const li = ol.querySelector(`li[data-i="${i}"]`);
    if (li) {
      li.classList.add('on');
      const pane = $('#pane-lines');
      if (!pane.hidden) pane.scrollTo({ top: li.offsetTop - pane.clientHeight / 3, behavior: 'smooth' });
    }
  }
  requestAnimationFrame(frame);
}

/* ---------- preferences ---------- */

const COLORS = { blue: '#28c8ff', pink: '#ff3d8b', gold: '#ffc533' };
function applyPrefs() {
  const p = state.prefs;
  document.documentElement.style.setProperty('--fill', COLORS[p.color] || COLORS.blue);
  document.documentElement.style.setProperty('--lyric-size', p.size);
  for (const b of document.querySelectorAll('[data-color]')) b.setAttribute('aria-pressed', b.dataset.color === p.color);
  $('#toTrad').checked = p.trad;
  store.set('ktv:prefs', p);
}

/* ---------- fullscreen ---------- */

// Real fullscreen where the browser allows it; otherwise (iPhone, or when the
// request is refused) the stage is stretched over the page with CSS. The CSS
// mode adds a history entry so the phone's Back gesture also leaves it.
const nativeFsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
let cssFs = false;

function syncFsUi() {
  const on = cssFs || nativeFsElement() === stage;
  stage.classList.toggle('fs', on);
  document.body.classList.toggle('noscroll', cssFs);
  $('#fsBtn').textContent = on ? '離開全螢幕' : '全螢幕';
}

function setCssFs(on) {
  if (cssFs === on) return;
  cssFs = on;
  if (on) history.pushState({ ktvFs: true }, '');
  else if (history.state && history.state.ktvFs) history.back();
  syncFsUi();
}

function enterFullscreen() {
  const req = stage.requestFullscreen || stage.webkitRequestFullscreen;
  const allowed = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  if (!req || !allowed) { setCssFs(true); return; }
  try {
    const p = req.call(stage);
    if (p && p.catch) p.catch(() => setCssFs(true));
  } catch {
    setCssFs(true);
  }
}

function exitFullscreen() {
  if (nativeFsElement()) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try { const p = exit.call(document); if (p && p.catch) p.catch(() => {}); } catch { /* already out */ }
  }
  setCssFs(false);
  syncFsUi();
}

function isFullscreen() { return cssFs || nativeFsElement() === stage; }
function toggleFullscreen() { if (isFullscreen()) exitFullscreen(); else enterFullscreen(); }

document.addEventListener('fullscreenchange', syncFsUi);
document.addEventListener('webkitfullscreenchange', syncFsUi);
window.addEventListener('popstate', () => {
  // Back gesture while in CSS fullscreen: the entry is already popped, just leave.
  if (cssFs && !(history.state && history.state.ktvFs)) { cssFs = false; syncFsUi(); }
});

/* ---------- events ---------- */

$('#urlForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = $('#url').value.trim();
  if (!raw) return;
  if (!looksLikeLink(raw)) { searchYouTube(raw); return; }
  const id = parseVideoId(raw);
  if (!id) { status('看不懂這個網址，請貼 YouTube 影片連結（youtube.com/watch?v=… 或 youtu.be/…）。', true); return; }
  $('#yt').hidden = true;
  loadVideo(id);
});
$('#url').addEventListener('paste', () => setTimeout(() => {
  const raw = $('#url').value.trim();
  const id = looksLikeLink(raw) && parseVideoId(raw);
  if (id && id !== state.videoId) { $('#yt').hidden = true; loadVideo(id); }
}, 0));

// ✕ buttons inside the inputs: clear and focus, ready to paste the next link.
function syncClear() {
  for (const b of document.querySelectorAll('[data-clear]')) b.hidden = !document.getElementById(b.dataset.clear).value;
}
for (const b of document.querySelectorAll('[data-clear]')) {
  const input = document.getElementById(b.dataset.clear);
  input.addEventListener('input', syncClear);
  b.addEventListener('click', () => { input.value = ''; syncClear(); input.focus(); });
}

$('#searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (q) runSearch(q);
});
$('#results').addEventListener('click', (e) => {
  const b = e.target.closest('[data-r]');
  if (b) applyRecord(state.results[Number(b.dataset.r)]);
});
$('#lines').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-i]');
  if (!li) return;
  const line = state.timeline[Number(li.dataset.i)];
  player.seek(line.start - state.offset - 0.8);
  player.play();
});
$('#copyLrc').addEventListener('click', async () => {
  const lrc = toLrc(state.lines.map((l) => ({ ...l, time: l.time - state.offset, end: l.end != null ? l.end - state.offset : undefined })), { title: state.meta.title });
  try { await navigator.clipboard.writeText(lrc); status('LRC 已複製。'); }
  catch { $('#paste').value = lrc; selectTab('custom'); status('無法使用剪貼簿，已把 LRC 放到「自己貼」的框框裡。'); }
});

for (const t of document.querySelectorAll('[role=tab]')) t.addEventListener('click', () => {
  selectTab(t.id.replace('tab-', ''));
  if (t.id === 'tab-lines') state.lastIdx = -2;
});

for (const b of document.querySelectorAll('[data-offset]')) b.addEventListener('click', () => setOffset(state.offset + Number(b.dataset.offset)));
$('#offsetReset').addEventListener('click', () => setOffset(0));
for (const b of document.querySelectorAll('[data-color]')) b.addEventListener('click', () => { state.prefs.color = b.dataset.color; applyPrefs(); });
for (const b of document.querySelectorAll('[data-size]')) b.addEventListener('click', () => {
  state.prefs.size = Math.min(1.8, Math.max(0.6, Math.round((state.prefs.size + Number(b.dataset.size) * 0.1) * 10) / 10));
  applyPrefs();
});
$('#toTrad').addEventListener('change', async (e) => {
  state.prefs.trad = e.target.checked;
  applyPrefs();
  if (state.prefs.trad) await loadOpenCC();
  rebuild();
});
$('#fsBtn').addEventListener('click', toggleFullscreen);
$('#fsExit').addEventListener('click', exitFullscreen);

$('#applyPaste').addEventListener('click', () => {
  const raw = $('#paste').value.trim();
  if (!raw) { status('框框是空的。', true); return; }
  if (isLrc(raw)) {
    setLyrics(parseLrc(raw).lines, 'custom');
    status('已套用你貼的 LRC 歌詞。');
  } else {
    status('這是沒有時間的純文字歌詞，請按「開始對拍」幫每一句打上時間。');
  }
});
$('#tapStart').addEventListener('click', startTap);
$('#tapUndo').addEventListener('click', tapUndo);
$('#tapDone').addEventListener('click', () => endTap(true));
$('#tapCancel').addEventListener('click', () => endTap(false));
const tapBtn = $('#tapBtn');
tapBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); tapDown(); });
tapBtn.addEventListener('pointerup', tapUp);
tapBtn.addEventListener('pointerleave', tapUp);
tapBtn.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });

document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (state.tap && (e.code === 'Space' || e.key === 'Enter')) {
    e.preventDefault();
    if (!e.repeat) tapDown();
    return;
  }
  if (e.target.closest('button') && (e.code === 'Space' || e.key === 'Enter')) return;
  switch (e.key) {
    case ' ': e.preventDefault(); player.toggle(); break;
    case 'ArrowLeft': e.preventDefault(); player.seek(player.time() - 5); break;
    case 'ArrowRight': e.preventDefault(); player.seek(player.time() + 5); break;
    case '[': setOffset(state.offset - 0.1); break;
    case ']': setOffset(state.offset + 0.1); break;
    case 'f': case 'F': toggleFullscreen(); break;
    case 'Escape': if (cssFs) exitFullscreen(); break;
    default:
  }
});
document.addEventListener('keyup', (e) => {
  if (state.tap && (e.code === 'Space' || e.key === 'Enter')) { e.preventDefault(); tapUp(); }
});

/* ---------- start ---------- */

applyPrefs();
setOffset(0);
renderLines();
if (state.prefs.trad) loadOpenCC().then(() => state.timeline.length && rebuild());
if (location.protocol === 'file:') {
  status('提醒：直接雙擊開啟檔案時 YouTube 可能拒絕播放。請用 GitHub Pages 或在資料夾執行「npm start」後開 http://localhost:8080。', true);
}
const startId = parseVideoId(new URLSearchParams(location.search).get('v') || '');
if (startId) loadVideo(startId);
requestAnimationFrame(frame);
