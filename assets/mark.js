/* The mark: the word, with the game's picture inside it.
 *
 * Letters never change size. A score of 7 or more leaves its letter open; under 7 the
 * letter is slatted over a picture, or dimmed where there is no picture. Changing game
 * shuts every letter in orange, swaps the picture behind it, and opens again.
 * One unit is 1/100 of a letter's width. */

const MARK_W = 100;
const MARK_GAP = 9;
const STEM = 32;
const SLAT = 9;          /* slat pitch */
const SHUT = 0.52;       /* how much of the pitch a slat covers on a letter under 7 */

/* Every corner is cut, never rounded, to match the rig. */
const GLYPH = {
  h(H) {
    const b = Math.min(28, H * 0.26), y = (H - b) / 2;
    return `M0 0H${STEM}V${y}H${100 - STEM}V0H100V${H - 10}L90 ${H}H${100 - STEM}V${y + b}H${STEM}V${H}H0Z`;
  },
  u(H) {
    const b = Math.min(29, H * 0.27), c = Math.min(20, H * 0.2);
    return `M0 0H${STEM}V${H - b}H${100 - STEM}V0H100V${H - c}L${100 - c} ${H}H${c}L0 ${H - c}Z`;
  },
  n(H) {
    const d = H * 0.52;
    return `M0 0H${STEM + 4}L${100 - STEM} ${H - d}V0H100V${H}H${96 - STEM}L${STEM} ${d}V${H}H0Z`;
  },
  t(H) {
    const b = Math.min(29, H * 0.27), l = (100 - STEM) / 2;
    return `M10 0H100V${b}H${100 - l}V${H}H${l}V${b}H0V10Z`;
  },
  e(H) {
    const b = Math.min(26, H * 0.23), y = (H - b) / 2;
    return `M0 0H97V${b}H${STEM}V${y}H88V${y + b}H${STEM}V${H - b}H97V${H}H10L0 ${H - 10}Z`;
  },
  r(H) {
    const b = Math.min(25, H * 0.21), m = H * 0.62, c = Math.min(18, m * 0.3);
    return `M0 0H${100 - c}L100 ${c}V${m - c}L${100 - c + 2} ${m}L100 ${H}H${97 - STEM}L56 ${m}H${STEM}V${H}H0Z` +
      `M${STEM} ${b}V${m - b}H${100 - STEM}V${b}Z`;
  },
};

/* The picture's useful span: left and right edge, and the row to centre on, in image pixels. */
const ART = {
  armoredcore6: { src: 'assets/art-armoredcore6.jpg', w: 1600, h: 648, x1: 20, x2: 1580, cy: 290 },
  vintagestory: { src: 'assets/art-vintagestory.jpg', w: 1600, h: 648, x1: 330, x2: 1370, cy: 385 },
  warcraft: { src: 'assets/art-warcraft.jpg', w: 1600, h: 681, x1: 95, x2: 745, cy: 295 },
  poe2: { src: 'assets/art-poe2.jpg', w: 1600, h: 650, x1: 275, x2: 1183, cy: 258 },
  dinoblade: { src: 'assets/art-dinoblade.jpg', w: 1600, h: 517, x1: 16, x2: 1183, cy: 220 },
  crimsondesert: { src: 'assets/art-crimsondesert.jpg', w: 1600, h: 517, x1: 541, x2: 1566, cy: 225 },
  monsterhunterworld: { src: 'assets/art-monsterhunterworld.jpg', w: 1600, h: 517, x1: 466, x2: 1300, cy: 275 },
  wheelworld: { src: 'assets/art-wheelworld.jpg', w: 1600, h: 517, x1: 350, x2: 1250, cy: 275 },
  kenshi: { src: 'assets/art-kenshi.jpg', w: 1600, h: 517, x1: 250, x2: 1375, cy: 233 },
  duneawakening: { src: 'assets/art-duneawakening.jpg', w: 1600, h: 775, x1: 125, x2: 1541, cy: 408 },
  ark: { src: 'assets/art-ark.jpg', w: 1600, h: 517, x1: 108, x2: 1375, cy: 225 },
  enshrouded: { src: 'assets/art-enshrouded.jpg', w: 1600, h: 750, x1: 250, x2: 1416, cy: 275 },
  paxdei: { src: 'assets/art-paxdei.jpg', w: 1600, h: 833, x1: 416, x2: 1416, cy: 350 },
  palworld: { src: 'assets/art-palworld.jpg', w: 1600, h: 517, x1: 16, x2: 1583, cy: 275 },
};

let markId = 0;
/* A picture is fetched when its mark comes near the screen, not before. */
const NEAR = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  NEAR.unobserve(e.target);
  const m = e.target._mark;
  m.near = true;
  m.show(m.shown);
}), { rootMargin: '600px' });

/* opts: scores, keys, tall (units, or {desk, phone}), art (slug or slugs), the, cls */
class Mark {
  constructor(opts) {
    this.keys = opts.keys || ['h', 'u', 'n', 't'];
    this.tallness = typeof opts.tall === 'object' ? opts.tall : { desk: opts.tall, phone: opts.tall };
    this.width = this.keys.length * MARK_W + (this.keys.length - 1) * MARK_GAP;
    this.want = {};
    this.keys.forEach(k => { this.want[k] = opts.scores[k]; });
    this.id = 'mk' + (++markId);
    this.arts = [].concat(opts.art || []);
    this.the = opts.the;
    this.cover = {}; this.flash = {};
    this.keys.forEach(k => { this.cover[k] = this.rest(k); this.flash[k] = 0; });
    this.hover = null; this.all = false;
    this.pan = [0, 0];
    this.swapAt = null;
    this.el = document.createElement('div');
    this.el.className = 'mark ' + (opts.cls || '') + (this.arts.length ? ' has-art' : '');
    this.el._mark = this;
    this.job = dt => this.step(dt);
    // With motion off every picture loads at once, so a screenshot of the whole page has them all.
    this.near = !ANIMATE;
    if (ANIMATE && this.arts.length) NEAR.observe(this.el);
    this.fit();
  }

  low(k) { return this.want[k] < THRESHOLD; }
  rest(k) { return this.low(k) ? SHUT : 0; }

  /* Builds the drawing for the current width. */
  fit() {
    const H = this.tall = PHONE.matches ? this.tallness.phone : this.tallness.desk;
    const x = i => i * (MARK_W + MARK_GAP);
    const paths = this.keys.map((k, i) => `<path data-k="${k}" transform="translate(${x(i)})" d="${GLYPH[k](H)}" fill-rule="evenodd" clip-rule="evenodd"></path>`).join('');
    const pat = (kind, k) => `<pattern id="${this.id}${kind}${k}" width="${SLAT}" height="${SLAT}" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect class="${kind}" height="${SLAT}" width="0"></rect></pattern>`;
    const pane = (kind, k, i) => `<rect x="${x(i) - 1}" y="-1" width="${MARK_W + 2}" height="${H + 2}" fill="url(#${this.id}${kind}${k})"></rect>`;
    this.el.style.setProperty('--ratio', this.width + ' / ' + H);
    this.el.innerHTML = `<svg viewBox="0 0 ${this.width} ${H}" aria-hidden="true" focusable="false">` +
      (this.arts.length
        ? `<defs><clipPath id="${this.id}">${paths}</clipPath>${this.keys.map(k => pat('slat', k) + pat('flash', k)).join('')}</defs>` +
          `<g clip-path="url(#${this.id})"><g class="pan">${this.arts.map(a => this.image(a)).join('')}</g>` +
          this.keys.map((k, i) => pane('slat', k, i) + pane('flash', k, i)).join('') + `</g><g class="rim">${paths}</g>`
        : `<g class="solid">${paths}</g>`) +
      (this.the ? this.nested(H) : '') + '</svg>';
    this.panEl = this.el.querySelector('.pan');
    this.letters = [...this.el.querySelectorAll('.solid path, .rim path')];
    this.bars = this.keys.map(k => ['slat', 'flash'].map(kind => this.el.querySelector('#' + this.id + kind + k + ' rect')));
    this.show(this.shown || this.arts[0]);
    this.draw();
  }

  /* THE, cut from the same letters, sits on the crossbar of the H. */
  nested(H) {
    const b = Math.min(28, H * 0.26), gap = 4, slotW = 100 - STEM * 2, slotH = (H - b) / 2;
    const side = slotH < slotW * 1.4;
    const n = side ? { w: (slotW - gap * 2 - 4) / 3, h: slotH - gap - 5 } : { w: slotW - gap * 2, h: (slotH - gap * 3 - 3) / 3 };
    return '<g class="the">' + ['t', 'h', 'e'].map((k, i) => {
      const s = n.w / 100;
      const px = side ? STEM + gap + i * (n.w + 2) : STEM + gap, py = side ? slotH - gap - n.h : slotH - gap - (3 - i) * n.h - (2 - i) * 3;
      return `<path transform="translate(${px} ${py}) scale(${s})" d="${GLYPH[k](n.h / s)}"></path>`;
    }).join('') + '</g>';
  }

  image(slug) {
    const a = ART[slug], s = Math.max(this.width / (a.x2 - a.x1), this.tall / a.h) * 1.06;
    const mid = (v, lo) => Math.min(-4, Math.max(lo + 4, v));
    const x = mid(this.width / 2 - (a.x1 + a.x2) / 2 * s, this.width - a.w * s);
    const y = mid(this.tall / 2 - a.cy * s, this.tall - a.h * s);
    return `<image data-art="${slug}" x="${x}" y="${y}" width="${a.w * s}" height="${a.h * s}" preserveAspectRatio="none"></image>`;
  }

  show(slug) {
    this.shown = slug;
    this.el.querySelectorAll('image').forEach(i => { 
      const on = i.dataset.art === slug;
      i.style.display = on ? '' : 'none';
      if (on && this.near) i.setAttribute('href', ART[slug].src);
    });
  }

  draw() {
    this.stale = false;
    this.letters.forEach(p => p.classList.toggle('low', this.low(p.dataset.k)));
    if (!this.arts.length) return;
    this.keys.forEach((k, i) => [this.cover[k], this.flash[k]].forEach((v, n) => this.bars[i][n].setAttribute('width', (v * SLAT).toFixed(2))));
    this.panEl.setAttribute('transform', 'translate(' + this.pan.map(v => v.toFixed(2)).join(' ') + ')');
  }

  /* New scores, and a new picture behind the shutters when there is one. */
  set(scores, slug) {
    this.keys.forEach(k => { this.want[k] = scores[k]; });
    if (!ANIMATE || !this.arts.length) {
      this.keys.forEach(k => { this.cover[k] = this.rest(k); });
      if (slug) this.show(slug);
      this.draw();
      return;
    }
    if (slug && slug !== (this.next || this.shown)) { this.next = slug; this.swapAt = 0; }
    this.stale = true;
    runJob(this.job);
  }

  /* Starts shut and opens, letter by letter. */
  reveal() {
    if (!ANIMATE || !this.arts.length) return;
    this.keys.forEach(k => { this.flash[k] = 1; });
    this.next = null;
    this.swapAt = 0.22 + this.keys.length * 0.05;
    this.draw();
    runJob(this.job);
  }

  look(key, all) {
    this.hover = key; this.all = !!all;
    this.letters.forEach(p => p.classList.toggle('aim', p.dataset.k === key));
    if (!this.arts.length) return;
    if (ANIMATE) { this.stale = true; runJob(this.job); }
    else { this.keys.forEach(k => { this.cover[k] = this.all || k === key ? 0 : this.rest(k); }); this.draw(); }
  }

  step(dt) {
    let busy = false;
    const f = 1 - Math.pow(0.0006, dt), shutBy = 0.22, gap = 0.05, swap = shutBy + this.keys.length * gap;
    if (this.swapAt !== null) {
      this.swapAt += dt;
      const t = this.swapAt;
      if (this.next && t >= swap) { this.show(this.next); this.next = null; }
      this.keys.forEach((k, i) => {
        const closing = clamp01((t - i * gap) / shutBy), opening = clamp01((t - swap - i * gap * 1.5) / 0.5);
        this.flash[k] = t < swap ? closing * closing : 1 - outExpo(opening);
      });
      if (t > swap + 0.5 + this.keys.length * gap * 1.5) { this.swapAt = null; this.keys.forEach(k => { this.flash[k] = 0; }); }
      busy = true;
    }
    this.keys.forEach(k => {
      const to = this.all || this.hover === k ? 0 : this.rest(k), d = to - this.cover[k];
      if (Math.abs(d) > 0.004) { this.cover[k] += d * f; busy = true; } else this.cover[k] = to;
    });
    const goal = this.drift ? [-PTR.x * 7, -PTR.y * 5] : [0, 0];
    goal.forEach((g, i) => { const d = g - this.pan[i]; if (Math.abs(d) > 0.02) { this.pan[i] += d * f * 0.35; busy = true; } });
    if (busy || this.stale) this.draw();
    this.stale = busy;
    return busy || !!this.drift;
  }
}

/* FRAMEWORK: each letter is a block standing off the page. The one under the pointer is
 * driven back into it: three slices jump, turn to dark metal one after another, and lock. */
class Slab {
  constructor(host, word) {
    this.host = host;
    const letters = word.split('');
    host.innerHTML = '<span class="slab-deep">' + letters.map(l => '<b>' + l + '</b>').join('') + '</span>' +
      '<span class="slab-face">' + letters.map(l => '<b><i>' + l + '</i><i>' + l + '</i><i>' + l + '</i></b>').join('') + '</span>';
    this.deep = [...host.querySelectorAll('.slab-deep b')];
    this.face = [...host.querySelectorAll('.slab-face b')];
    this.z = letters.map(() => 1);
    this.to = letters.map(() => 1);
    this.v = letters.map(() => 0);
    this.lean = [0.5, 0.6];
    this.on = -1;
    this.job = dt => this.step(dt);
    const find = e => this.face.findIndex(b => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
    host.addEventListener('pointermove', e => this.press(find(e)));
    host.addEventListener('pointerdown', e => this.press(find(e)));
    host.addEventListener('pointerleave', () => this.press(-1));
    const fit = () => {
      host.style.fontSize = '100px';
      // The depth copy never moves, so it can be measured while the faces are still falling.
      const w = this.deep[letters.length - 1].getBoundingClientRect().right - this.deep[0].getBoundingClientRect().left;
      host.style.fontSize = (100 * host.clientWidth / w * 1.012).toFixed(2) + 'px';
      this.draw();
    };
    document.fonts.ready.then(fit);
    new ResizeObserver(() => { if (this.w !== host.clientWidth) { this.w = host.clientWidth; fit(); } }).observe(host);
    this.draw();
  }

  press(n) {
    if (n === this.on) return;
    const was = this.on;
    this.on = n;
    this.to = this.to.map((_, i) => (n < 0 ? 1 : i === n ? 0 : Math.abs(i - n) === 1 ? 0.62 : 1));
    [was, n].forEach(i => { if (i >= 0) this.slice(i, i === n); });
    if (ANIMATE) runJob(this.job); else { this.z = this.to.slice(); this.draw(); }
  }

  slice(i, on) {
    [...this.face[i].children].forEach((el, b) => {
      const jump = (b === 1 ? -1 : 1) * (on ? 0.17 : 0.07);
      if (!ANIMATE) { el.classList.toggle('in', on); return; }
      el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + jump + 'em)', offset: 0.35 }, { transform: 'translateX(0)' }],
        { duration: 300, delay: b * 45, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' });
      setTimeout(() => el.classList.toggle('in', this.on === i), 80 + b * 45);
    });
  }

  /* Blocks fall in from above the page, one by one. */
  drop() {
    if (!ANIMATE) return;
    this.z = this.z.map((_, i) => 9 + i * 2.6);
    this.v = this.v.map(() => 0);
    this.draw();
    runJob(this.job);
  }

  follow() { this.live = true; runJob(this.job); }

  step(dt) {
    let busy = false;
    this.z.forEach((z, i) => {
      this.v[i] += ((this.to[i] - z) * 240 - this.v[i] * 21) * dt;
      this.z[i] += this.v[i] * dt;
      if (Math.abs(this.v[i]) > 0.01 || Math.abs(this.to[i] - z) > 0.004) busy = true;
    });
    const f = 1 - Math.pow(0.02, dt);
    [-PTR.x, -PTR.y].forEach((g, i) => { const d = (i ? 0.8 + g * 0.35 : g * 0.9) - this.lean[i]; if (Math.abs(d) > 0.003) { this.lean[i] += d * f; busy = true; } });
    if (busy) this.draw();
    return busy || !!this.live;
  }

  draw() {
    const N = 9, unit = 0.011;
    this.face.forEach((b, i) => {
      const z = Math.max(0, this.z[i]), x = -this.lean[0] * unit * z * N, y = -this.lean[1] * unit * z * N;
      b.style.transform = 'translate(' + x.toFixed(4) + 'em,' + y.toFixed(4) + 'em)';
      let s = '';
      for (let n = 1; n <= N; n++) {
        const t = n / N, c = [mix(74, 196, t), mix(24, 78, t), mix(16, 32, t)].map(Math.round);
        s += (n > 1 ? ',' : '') + (x * t).toFixed(4) + 'em ' + (y * t).toFixed(4) + 'em 0 rgb(' + c.join() + ')';
      }
      // Nearest the face is painted first, so it lies on top.
      this.deep[i].style.textShadow = s.split(/,(?=-?[0-9.]+em )/).reverse().join(',');
    });
  }
}
