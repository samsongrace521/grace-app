// Thin wrapper around the YouTube IFrame Player API with a smoothed clock.
// getCurrentTime() only updates every so often, so we interpolate between
// samples with performance.now() to get a steady 60fps time for the wipe.

let apiPromise;
function loadApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev();
      resolve(window.YT);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiPromise = null; reject(new Error('無法載入 YouTube 播放器')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export const ERRORS = {
  2: '影片網址無效。',
  5: '瀏覽器無法播放這支影片。',
  100: '影片不存在或已被設為私人。',
  101: '這支影片的上傳者不允許嵌入播放，請換一個版本（例如官方 Lyric Video 或其他上傳者）。',
  150: '這支影片的上傳者不允許嵌入播放，請換一個版本（例如官方 Lyric Video 或其他上傳者）。',
  153: 'YouTube 拒絕播放：網頁需要透過 http(s) 開啟（不能直接雙擊 index.html）。',
};

export class Player {
  constructor(el, handlers = {}) {
    this.el = el;
    this.h = handlers;
    this.p = null;
    this.ready = false;
    this._base = 0;
    this._baseAt = 0;
    this._lastRaw = -1;
    this._last = 0;
  }

  async load(videoId) {
    const YT = await loadApi();
    this.ready = false;
    this._lastRaw = -1;
    this._last = 0;
    if (this.p) {
      this.p.cueVideoById(videoId);
      this._waitMeta(videoId);
      return;
    }
    const vars = { playsinline: 1, rel: 0, fs: 0, modestbranding: 1, cc_load_policy: 0, iv_load_policy: 3 };
    if (/^https?:$/.test(location.protocol)) vars.origin = location.origin;
    this.p = new YT.Player(this.el, {
      videoId,
      playerVars: vars,
      events: {
        onReady: () => this._waitMeta(videoId),
        onStateChange: (e) => this.h.onState && this.h.onState(e.data),
        onError: (e) => this.h.onError && this.h.onError(ERRORS[e.data] || `播放器錯誤（${e.data}）`),
      },
    });
  }

  // Title/duration appear a moment after the video is cued.
  _waitMeta(videoId, tries = 0) {
    const d = this.p.getVideoData ? this.p.getVideoData() : {};
    const dur = this.p.getDuration ? this.p.getDuration() : 0;
    if ((d && d.title && d.video_id === videoId) || tries > 40) {
      this.ready = true;
      this.h.onMeta && this.h.onMeta({ title: d.title || '', author: d.author || '', duration: dur || 0, videoId });
      if (!dur) this._waitDuration(0);
      return;
    }
    setTimeout(() => this._waitMeta(videoId, tries + 1), 150);
  }

  _waitDuration(tries) {
    const dur = this.p.getDuration();
    if (dur) return this.h.onDuration && this.h.onDuration(dur);
    if (tries < 60) setTimeout(() => this._waitDuration(tries + 1), 500);
  }

  get playing() {
    return !!(this.p && this.p.getPlayerState && this.p.getPlayerState() === 1);
  }

  /** Smoothed playback time in seconds. */
  time() {
    if (!this.p || !this.p.getCurrentTime) return 0;
    const raw = this.p.getCurrentTime() || 0;
    const now = performance.now();
    if (!this.playing) {
      this._base = raw; this._baseAt = now; this._lastRaw = raw; this._last = raw;
      return raw;
    }
    if (raw !== this._lastRaw) {
      this._lastRaw = raw; this._base = raw; this._baseAt = now;
    }
    const rate = (this.p.getPlaybackRate && this.p.getPlaybackRate()) || 1;
    let t = this._base + ((now - this._baseAt) / 1000) * rate;
    if (t - raw > 0.5) t = raw; // stalled / buffering
    // Never jitter backwards by a hair; real seeks jump far.
    if (t < this._last && this._last - t < 0.25) t = this._last;
    this._last = t;
    return t;
  }

  play() { this.p && this.p.playVideo && this.p.playVideo(); }
  pause() { this.p && this.p.pauseVideo && this.p.pauseVideo(); }
  toggle() { this.playing ? this.pause() : this.play(); }
  seek(t) {
    if (!this.p || !this.p.seekTo) return;
    this.p.seekTo(Math.max(0, t), true);
    this._lastRaw = -1; this._last = Math.max(0, t); this._base = this._last; this._baseAt = performance.now();
  }
  duration() { return (this.p && this.p.getDuration && this.p.getDuration()) || 0; }
}
