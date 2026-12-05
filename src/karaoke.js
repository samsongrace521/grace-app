// The two-row KTV display: rows alternate, top row left-aligned and bottom row
// right-aligned. The row being sung fills with colour from left to right,
// segment by segment; the other row shows the next line waiting its turn.

import { lineIndexAt, progressAt } from './timing.js';

const LONG_GAP = 6; // seconds of silence that count as an interlude
const COUNTDOWN = 4; // seconds of dots before a line after an interlude

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

class Row {
  constructor(el) {
    this.el = el;
    this.el.innerHTML = '<div class="kfit"><span class="kdots"></span><span class="kbase"></span><span class="kfill" aria-hidden="true"></span></div>';
    this.fit = el.querySelector('.kfit');
    this.dots = el.querySelector('.kdots');
    this.base = el.querySelector('.kbase');
    this.fill = el.querySelector('.kfill');
    this.key = null;
    this.edges = [];
    this.width = 0;
    this.lastX = -1;
  }

  show(line, key) {
    if (this.key === key) return;
    this.key = key;
    if (!line) {
      this.base.innerHTML = '';
      this.fill.textContent = '';
      this.edges = [];
      this.el.classList.add('empty');
      return;
    }
    this.el.classList.remove('empty');
    this.base.innerHTML = line.segs.map((s) => `<span>${esc(s.display ?? s.text)}</span>`).join('');
    this.fill.textContent = line.segs.map((s) => s.display ?? s.text).join('');
    this.measure();
  }

  measure() {
    this.fit.style.transform = '';
    const spans = [...this.base.children];
    this.edges = spans.map((s) => [s.offsetLeft, s.offsetWidth]);
    this.width = this.base.offsetWidth;
    const room = this.el.clientWidth;
    const need = this.fit.scrollWidth;
    if (need > room && room > 0) this.fit.style.transform = `scale(${room / need})`;
    this.lastX = -1;
  }

  progress(p) {
    let x = 0;
    if (this.edges.length) {
      const k = Math.min(Math.floor(p), this.edges.length);
      if (k >= this.edges.length) x = this.width;
      else x = this.edges[k][0] + (p - k) * this.edges[k][1];
    }
    x = Math.round(x * 2) / 2;
    if (x === this.lastX) return;
    this.lastX = x;
    this.fill.style.visibility = x > 0 ? 'visible' : 'hidden';
    this.fill.style.clipPath = `inset(-0.5em ${Math.max(0, this.width - x)}px -0.5em -0.5em)`;
  }

  countdown(n) {
    this.dots.textContent = n > 0 ? '●'.repeat(n) : '';
  }
}

export class Karaoke {
  /** @param {HTMLElement} root element containing two `.krow` children */
  constructor(root) {
    this.root = root;
    this.rows = [...root.querySelectorAll('.krow')].map((el) => new Row(el));
    this.tl = [];
    this.ro = new ResizeObserver(() => this.rows.forEach((r) => r.key != null && r.measure()));
    this.ro.observe(root);
  }

  /** @param {{pages?:boolean}} [opts] pages:false = plain alternation, no interlude pages */
  setTimeline(tl, { pages = true } = {}) {
    // Each "page" (song start, or after an interlude) begins on the top row,
    // then lines alternate rows.
    tl.forEach((l, k) => {
      const prev = tl[k - 1];
      l.slot = !prev || (pages && l.start - prev.end > LONG_GAP) ? 0 : 1 - prev.slot;
    });
    this.tl = tl;
    this.pages = pages;
    this.rows.forEach((r) => { r.key = undefined; });
    this.root.classList.toggle('has-lyrics', tl.length > 0);
  }

  /** @returns {number} the index of the active line, or -1 */
  update(t) {
    const tl = this.tl;
    const shown = [null, null];
    let active = -1, dotsFor = -1;
    const i = tl.length ? lineIndexAt(tl, t) : -1;
    if (tl.length) {
      const next = tl[i + 1];
      const interlude = this.pages && i >= 0 && next && next.slot === 0 && t > tl[i].end + 1;
      // During an interlude (or before the first line) show the next page;
      // otherwise the line being sung plus the one after it.
      const first = i < 0 || interlude ? i + 1 : i;
      if (first === i) active = i;
      else if (tl[first].start - t <= COUNTDOWN) dotsFor = first;
      shown[tl[first].slot] = first;
      const after = tl[first + 1];
      if (after && after.slot !== tl[first].slot) shown[after.slot] = first + 1;
    }
    this.rows.forEach((row, r) => {
      const idx = shown[r];
      const line = idx == null ? null : tl[idx];
      row.show(line, line ? idx : 'none');
      if (!line) { row.countdown(0); return; }
      row.progress(idx === active ? progressAt(line, t) : 0);
      row.countdown(idx === dotsFor ? Math.ceil(line.start - t) : 0);
    });
    return i;
  }
}
