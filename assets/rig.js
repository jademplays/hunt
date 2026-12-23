/* The rig: the four-axis radar as a solid machine, drawn on a 2D canvas.
 *
 * A small flat-shaded renderer. Every part is a convex prism in rig space, where 1 is a
 * score of 10, x runs right, y runs down and z comes at the viewer. Parts are drawn in layer
 * order, then far to near, which is enough for a machine this flat. The light and the tilt
 * follow the pointer. Nothing here is decoration only: the white plate is the score, plotted on
 * its axes with a point at each corner, the way the channel's avatar plots a J. */

const RIG_KEYS = ['h', 'u', 'n', 't'];
const RIG_DIR = { h: [0, -1], u: [1, 0], n: [0, 1], t: [-1, 0] };
const RIG_ROLL = { h: Math.PI / 2, u: 0, n: -Math.PI / 2, t: Math.PI };
const RIG_TINT = { h: [59, 130, 246], u: [34, 197, 94], n: [168, 85, 247], t: [234, 179, 8], e: [34, 211, 238], r: [244, 114, 182] };
const CAM = 5.2;

/* One pointer and one clock for the page. */
const PTR = { x: 0.35, y: -0.45, seen: false };
addEventListener('pointermove', e => {
  PTR.x = e.clientX / innerWidth * 2 - 1;
  PTR.y = e.clientY / innerHeight * 2 - 1;
  PTR.seen = true;
}, { passive: true });

const MOTION = { paused: false, jobs: new Set(), on: false };
function runJob(fn) {
  MOTION.jobs.add(fn);
  if (MOTION.on) return;
  MOTION.on = true;
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    MOTION.jobs.forEach(j => { if (j(dt, now) === false) MOTION.jobs.delete(j); });
    if (MOTION.jobs.size) requestAnimationFrame(loop); else MOTION.on = false;
  };
  requestAnimationFrame(loop);
}

const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.min(1, Math.max(0, v));
const outExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/* A plate from a flat outline: straight sides, then a bevel in to a smaller top. The bevel is
   what makes it read as cut metal, since each edge catches the light on its own. */
function prism(pts, z0, z1, extra) {
  const o = Object.assign({ out: [0, 0], layer: 1, tone: 'plate', delay: 0, bevel: 0 }, extra);
  const n = pts.length, b = o.bevel, faces = [];
  let v = pts.map(p => [p[0], p[1], z0]).concat(pts.map(p => [p[0], p[1], z1 - b * 0.8]));
  for (let i = 0; i < n; i++) faces.push({ i: [i, (i + 1) % n, (i + 1) % n + n, i + n] });
  if (b) {
    v = v.concat(inset(pts, b).map(p => [p[0], p[1], z1]));
    for (let i = 0; i < n; i++) faces.push({ i: [i + n, (i + 1) % n + n, (i + 1) % n + n * 2, i + n * 2], bevel: true });
  }
  const t = b ? n * 2 : n;
  faces.push({ i: pts.map((_, i) => i + t), top: true });
  return Object.assign(o, { v, faces });
}
/* Moves every edge of a convex outline in by d. */
function inset(pts, d) {
  const n = pts.length;
  const area = pts.reduce((a, p, i) => { const q = pts[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  const side = Math.sign(area);
  const edge = pts.map((p, i) => {
    const q = pts[(i + 1) % n], x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y);
    const nx = -y / l * side, ny = x / l * side;
    return { nx, ny, c: nx * p[0] + ny * p[1] + d };
  });
  return pts.map((_, i) => {
    const a = edge[(i + n - 1) % n], b = edge[i], det = a.nx * b.ny - a.ny * b.nx;
    return [(a.c * b.ny - b.c * a.ny) / det, (a.nx * b.c - b.nx * a.c) / det];
  });
}
const turn = (pts, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]);
};
const flip = pts => pts.map(p => [p[0], -p[1]]);

/* Four axes sit on a cross. Six sit on the corners of the hexagon. */
const rigDirs = keys => (keys.length === 4 ? RIG_DIR : Object.fromEntries(keys.map((k, i) => {
  const a = (i / 6 - 0.25) * Math.PI * 2;
  return [k, [Math.cos(a), Math.sin(a)]];
})));

function rigParts(keys, dirs) {
  const parts = [];
  // Outer frame: a second hexagon, each side a long bar and a heavier block, so you can see it turn.
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, out = [Math.cos(a), Math.sin(a)], delay = 0.1 + i * 0.04;
    parts.push(prism(turn([[1.49, -0.71], [1.57, -0.755], [1.57, 0.24], [1.49, 0.32]], a), -0.34, -0.22, { layer: 0, gear: true, tone: 'plate', bevel: 0.02, out, delay }));
    parts.push(prism(turn([[1.46, 0.41], [1.62, 0.31], [1.62, 0.7], [1.54, 0.75], [1.46, 0.7]], a), -0.34, -0.16, { layer: 0, gear: true, tone: 'lit', bevel: 0.026, out, delay: delay + 0.1 }));
  }
  const N = keys.length;
  keys.forEach((k, q) => {
    const a = Math.atan2(dirs[k][1], dirs[k][0]), out = dirs[k];
    // The rail the score runs along, with a tooth at every point and a wide one at 7.
    parts.push(prism(turn([[0.05, -0.026], [1.12, -0.026], [1.12, 0.026], [0.05, 0.026]], a), -0.06, 0.0, { layer: 1, axis: k, tone: 'rail', out, delay: 0.2 }));
    for (let s = 1; s <= 10; s++) {
      const w = s === 7 ? 0.1 : 0.055;
      parts.push(prism(turn([[s / 10 - 0.007, -w], [s / 10 + 0.007, -w], [s / 10 + 0.007, w], [s / 10 - 0.007, w]], a), -0.05, 0.004,
        { layer: 1, axis: k, tone: s === 7 ? 'mark' : 'rail', out, delay: 0.2 + s * 0.012 }));
    }
    // Two claws, and the pad they grip, which carries the letter.
    const half = [[1.04, 0.1], [1.2, 0.18], [1.44, 0.18], [1.55, 0.13], [1.47, 0.33], [1.15, 0.33]];
    [half, flip(half)].forEach((o, i) => parts.push(prism(turn(o, a), -0.06, 0.13, { layer: 3.4, axis: k, tone: 'plate', bevel: 0.024, out, delay: 0.3 + q * 0.07, slip: turn([[0, i ? -1 : 1]], a)[0], beat: q })));
    parts.push(prism(turn([[1.05, 0], [1.17, -0.17], [1.45, -0.17], [1.6, 0], [1.45, 0.17], [1.17, 0.17]], a),
      0, 0.22, { layer: 4, axis: k, tone: 'clamp', bevel: 0.034, out, delay: 0.38 + q * 0.07 }));
    // The line at 7, joining the wide teeth.
    const p = dirs[k], n = dirs[keys[(q + 1) % N]], r = 0.7, r2 = 0.688;
    parts.push(prism([[p[0] * r, p[1] * r], [n[0] * r, n[1] * r], [n[0] * r2, n[1] * r2], [p[0] * r2, p[1] * r2]], -0.05, -0.02, { layer: 1, tone: 'mark', out: [0, 0], delay: 0.4 }));
  });
  // The housing is the channel's hexagon, point up. The outline stays plain; the machine is inside
  // it. Each side: a spine, a bed, a hot channel, and armour in two halves on a raked cut.
  for (let q = 0; q < 6; q++) {
    const m = q * Math.PI / 3, dir = [Math.cos(m), Math.sin(m)], d = 0.12 + q * 0.045;
    const along = [-dir[1], dir[0]], back = [dir[1], -dir[0]];
    const add = (o, z0, z1, layer, tone, bevel, late, slip) => parts.push(prism(turn(o, m), z0, z1, { layer, tone, bevel, out: dir, delay: d + late, slip, beat: q }));
    add([[0.99, -0.57], [1.06, -0.61], [1.11, -0.62], [1.11, 0.62], [1.06, 0.61], [0.99, 0.57]], -0.16, -0.05, 2, 'deep', 0.015, 0);
    add([[1.06, -0.575], [1.32, -0.725], [1.32, 0.725], [1.06, 0.575]], -0.1, -0.01, 2.2, 'deep', 0.02, 0.04);
    add([[1.08, -0.1], [1.31, -0.26], [1.31, -0.08], [1.08, 0.08]], -0.02, 0, 2.25, 'hot', 0, 0.06);
    add([[1.07, -0.555], [1.33, -0.7], [1.33, -0.215], [1.07, -0.05]], -0.01, 0.09, 2.3, 'plate', 0.028, 0.1, back);
    add([[1.07, 0.005], [1.33, -0.16], [1.33, 0.7], [1.07, 0.555]], -0.01, 0.09, 2.3, 'plate', 0.028, 0.14, along);
    // Three vents in the short half, a raised block on the long one.
    [-0.5, -0.41, -0.32].forEach(y => add([[1.13, y + 0.05], [1.27, y - 0.04], [1.27, y], [1.13, y + 0.09]], 0.09, 0.096, 2.4, 'hot', 0, 0.12, back));
    add([[1.13, 0.1], [1.275, 0.01], [1.275, 0.4], [1.225, 0.46], [1.13, 0.4]], 0.08, 0.16, 2.4, 'lit', 0.026, 0.2, along);
    // A cap over every corner that has no letter on it.
    const v = m + Math.PI / 6, at = [Math.cos(v), Math.sin(v)];
    if (!keys.some(k => dirs[k][0] * at[0] + dirs[k][1] * at[1] > 0.99)) {
      parts.push(prism(turn([[1.2, 0], [1.31, -0.13], [1.46, -0.1], [1.54, 0], [1.46, 0.1], [1.31, 0.13]], v), 0.02, 0.15, { layer: 2.6, tone: 'lit', bevel: 0.028, out: at, delay: d + 0.26 }));
    }
  }
  return parts;
}

const RIG_TONES = {
  deep: [[7, 11, 20], [38, 52, 80]],
  plate: [[9, 14, 25], [62, 80, 114]],
  lit: [[12, 18, 32], [92, 114, 152]],
  rail: [[40, 22, 16], [142, 70, 34]],
  mark: [[92, 38, 14], [214, 104, 44]],
  clamp: [[13, 19, 34], [84, 105, 144]],
  hot: [[150, 62, 20], [226, 126, 60]],
  body: [[112, 118, 134], [255, 255, 255]],
};

/* opts: scores, tilt (radians off square), idle (sway and gear turn), handles, still */
class Rig {
  constructor(host, opts) {
    this.host = host;
    this.opts = opts;
    this.cv = document.createElement('canvas');
    this.cv.setAttribute('aria-hidden', 'true');
    this.cv.className = 'rig-cv';
    host.append(this.cv);
    this.cx = this.cv.getContext('2d');
    this.keys = opts.keys || RIG_KEYS;
    this.dirs = rigDirs(this.keys);
    this.parts = rigParts(this.keys, this.dirs);
    this.want = Object.assign({}, opts.scores);
    this.at = {}; this.vel = {};
    this.glow = {};
    this.keys.forEach(k => { this.at[k] = this.want[k]; this.vel[k] = 0; this.glow[k] = 0; });
    this.yaw = this.pitch = this.roll = this.rollTo = 0;
    this.gear = 0; this.gearV = 0; this.time = 0;
    this.open = 0; this.clock = ANIMATE ? 0 : 9; this.kick = 0;
    this.hot = null;
    this.live = false;
    this.aim(1);
    this.size();
    new ResizeObserver(() => { this.size(); this.draw(); }).observe(host);
    document.fonts.ready.then(() => this.draw());
    // Only spends time while on screen.
    new IntersectionObserver(es => {
      this.live = es[es.length - 1].isIntersecting;
      if (this.live && ANIMATE) runJob(this.job);
    }, { rootMargin: '80px' }).observe(host);
    this.job = (dt, now) => this.step(dt, now);
    host._rig = this;
    this.draw();
  }

  size() {
    const r = this.host.getBoundingClientRect();
    const d = Math.min(devicePixelRatio || 1, 2);
    this.w = r.width; this.h = r.height; this.dpr = d;
    this.cv.width = Math.round(r.width * d);
    this.cv.height = Math.round(r.height * d);
    this.unit = Math.min(r.width, r.height) / 2 / (this.opts.fit || 2.04);
  }

  /* Where the tilt is heading. f is how far to go there this frame. */
  aim(f) {
    const t = this.opts.tilt === undefined ? 0.5 : this.opts.tilt, base = this.opts.base || [0, 0];
    const idle = MOTION.paused || !ANIMATE ? 0 : 1;
    const yaw = base[0] + PTR.x * t + Math.sin(this.time * 0.5) * 0.07 * idle;
    const pitch = base[1] - PTR.y * t * 0.8 + Math.cos(this.time * 0.37) * 0.05 * idle;
    this.yaw += (yaw - this.yaw) * f;
    this.pitch += (pitch - this.pitch) * f;
  }

  to(scores, slam) {
    this.keys.forEach(k => { this.want[k] = scores[k]; });
    if (!ANIMATE) { Object.assign(this.at, this.want); this.draw(); return; }
    if (slam) { this.kick = 1; this.gearV += 5; }
    if (this.live) runJob(this.job);
  }

  /* Rolls an axis round to face right and lights its arm. */
  face(k) {
    this.hot = k;
    let d = (RIG_ROLL[k] - this.rollTo) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    this.rollTo += d;
    this.gearV -= Math.sign(d) * 3;
    if (!ANIMATE) { this.roll = this.rollTo; this.glow = { h: 0, u: 0, n: 0, t: 0 }; this.glow[k] = 1; this.draw(); }
  }

  /* Let it rip: five turns that wind down, a wobble that dies with them, and it lands square. */
  rip() {
    if (!ANIMATE || MOTION.paused || this.spin) return;
    this.spin = 0.0001;
    this.kick = 1;
    if (this.live) runJob(this.job);
  }

  step(dt) {
    if (!this.live) return false;
    const f = r => 1 - Math.pow(r, dt);
    this.clock += dt;
    if (!MOTION.paused) { this.time += dt; this.gear += dt * 0.09; }
    this.gear += this.gearV * dt;
    this.gearV *= Math.pow(0.02, dt);
    if (this.spin) {
      this.spin += dt / 2.8;
      if (this.spin >= 1) { this.spin = 0; this.kick = 0.7; }
    }
    this.kick = Math.max(0, this.kick - dt * 1.7);
    this.roll += (this.rollTo - this.roll) * f(0.004);
    this.aim(f(0.03));
    this.keys.forEach(k => {
      // A stiff spring, so a new score lands with a small overshoot.
      this.vel[k] += ((this.want[k] - this.at[k]) * 190 - this.vel[k] * 17) * dt;
      this.at[k] += this.vel[k] * dt;
      this.glow[k] += ((this.hot === k ? 1 : 0) - this.glow[k]) * f(0.002);
    });
    this.draw();
  }

  /* Rig space to the canvas. */
  place(x, y, z) {
    const cr = this.cr, sr = this.sr;
    let X = x * cr - y * sr, Y = x * sr + y * cr;
    let x2 = X * this.cy + z * this.sy, z2 = -X * this.sy + z * this.cy;
    const y2 = Y * this.cp - z2 * this.sp;
    z2 = Y * this.sp + z2 * this.cp;
    const s = CAM / (CAM - z2);
    return [this.w / 2 + x2 * s * this.unit, this.h / 2 + y2 * s * this.unit, x2, y2, z2, s];
  }

  body() {
    const base = 0.03, N = this.keys.length, tip = this.keys.map(k => {
      const r = Math.max(0.03, this.at[k] / 10) * outExpo(clamp01((this.clock - 0.75) / 0.8));
      return [this.dirs[k][0] * r, this.dirs[k][1] * r];
    });
    const v = tip.map(p => [p[0], p[1], base]).concat(tip.map(p => [p[0], p[1], -0.01]), [[0, 0, 0.3]]);
    const faces = [];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      faces.push({ i: [i, j, N * 2], top: true }, { i: [i, j, j + N, i + N] });
    }
    return { v, faces, layer: 3, tone: 'body', out: [0, 0], delay: 0 };
  }

  draw() {
    if (!this.w) return;
    const c = this.cx;
    const s = this.spin || 0, left = (1 - s) * (1 - s), sway = s ? 0.2 * left * Math.min(1, s * 12) : 0;
    const yaw = this.yaw + Math.cos(s * 52) * sway, pitch = this.pitch + Math.sin(s * 52) * sway;
    const roll = this.roll + (1 - left * (1 - s)) * (s ? Math.PI * 10 : 0);
    this.cy = Math.cos(yaw); this.sy = Math.sin(yaw);
    this.cp = Math.cos(pitch); this.sp = Math.sin(pitch);
    this.cr = Math.cos(roll); this.sr = Math.sin(roll);
    let L = [PTR.x * 1.1, PTR.y * 1.1 - 0.25, 0.95];
    const ll = Math.hypot(...L); L = L.map(q => q / ll);

    const drawn = [];
    const kick = Math.sin(this.kick * Math.PI) * 0.22;
    // The frame rests square with the housing and clicks round one side at a time.
    const turnBy = Math.PI / 3, n6 = this.gear / turnBy, f6 = clamp01((n6 - Math.floor(n6) - 0.88) / 0.12);
    const g = (Math.floor(n6) + f6 * f6 * (3 - 2 * f6)) * turnBy, cg = Math.cos(g), sg = Math.sin(g);
    this.parts.concat(this.body()).forEach(p => {
      const come = outExpo(clamp01((this.clock - p.delay) / 0.75));
      if (come <= 0) return;
      const push = (1 - come) * 1.5 + (p.layer === 2 || p.layer === 4 ? kick : 0), lift = (1 - come) * 0.9;
      // The armour breathes a little at rest and jumps open on a slam or when its axis is lit.
      const gap = p.slip ? 0.012 + 0.012 * Math.sin(this.time * 1.1 + p.beat) + kick * 0.42 + (p.axis ? this.glow[p.axis] * 0.05 : 0) : 0;
      const at = p.v.map(q => {
        let x = q[0] + p.out[0] * push, y = q[1] + p.out[1] * push;
        if (gap) { x += p.slip[0] * gap; y += p.slip[1] * gap; }
        if (p.gear) { const x0 = x; x = x * cg - y * sg; y = x0 * sg + y * cg; }
        return this.place(x, y, q[2] + lift);
      });
      let mx = 0, my = 0, mz = 0;
      at.forEach(q => { mx += q[2]; my += q[3]; mz += q[4]; });
      mx /= at.length; my /= at.length; mz /= at.length;
      p.faces.forEach(face => {
        const a = at[face.i[0]], b = at[face.i[1]], d = at[face.i[2]];
        const ux = b[2] - a[2], uy = b[3] - a[3], uz = b[4] - a[4], wx = d[2] - a[2], wy = d[3] - a[3], wz = d[4] - a[4];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        let fx = 0, fy = 0, fz = 0;
        face.i.forEach(i => { fx += at[i][2]; fy += at[i][3]; fz += at[i][4]; });
        const n = face.i.length;
        fx /= n; fy /= n; fz /= n;
        if (nx * (fx - mx) + ny * (fy - my) + nz * (fz - mz) < 0) { nx = -nx; ny = -ny; nz = -nz; }
        if (nx * -fx + ny * -fy + nz * (CAM - fz) <= 0) return;
        const lit = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        drawn.push({ layer: p.layer, z: fz + (face.top ? 0.01 : 0), bevel: face.bevel, pts: face.i.map(i => at[i]), lit, top: face.top, p, come });
      });
    });
    drawn.sort((a, b) => a.layer - b.layer || a.z - b.z);

    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.lineJoin = 'round';
    const seams = this.seams();
    const mesh = this.mesh(), grain = this.grain();
    let lit = 0;
    drawn.forEach(f => {
      while (lit < seams.length && f.layer > seams[lit].layer) this.seam(seams[lit++]);
      const [lo, hi] = RIG_TONES[f.p.tone];
      const k = f.p.axis, glow = k ? this.glow[k] : 0;
      const t = Math.min(1, Math.pow(f.lit, f.bevel ? 3 : 2.4) * (f.bevel ? 1.5 : 0.8));
      let rgb = lo.map((v, i) => mix(v, hi[i], t));
      if (glow > 0.01) rgb = rgb.map((v, i) => mix(v, RIG_TINT[k][i] * (0.45 + 0.55 * t), glow));
      const css = 'rgb(' + rgb.map(Math.round).join() + ')';
      c.globalAlpha = Math.min(1, f.come * 1.6);
      c.beginPath();
      f.pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      c.closePath();
      c.fillStyle = c.strokeStyle = css;
      // The outline is the face's own colour, so its round joins take the points off the corners.
      c.lineWidth = f.p.tone === 'body' ? 1 : Math.max(0.7, this.unit * 0.017);
      c.fill();
      c.stroke();
      if (f.top && mesh && !f.p.gear && (f.p.bevel || f.p.tone === 'deep')) { c.fillStyle = mesh; c.fill(); }
      if (f.top && f.p.tone === 'body') {
        if (grain) { c.fillStyle = grain; c.fill(); }
        c.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.4 * t).toFixed(2) + ')';
        c.lineWidth = 1.2;
        c.stroke();
        // Panel cuts, running parallel to the outline.
        const [a, b, tip] = f.pts;
        c.strokeStyle = 'rgba(20,28,48,0.3)';
        c.lineWidth = 1.4;
        [0.42, 0.5].forEach(m => {
          c.beginPath();
          c.moveTo(mix(tip[0], a[0], m), mix(tip[1], a[1], m));
          c.lineTo(mix(tip[0], b[0], m), mix(tip[1], b[1], m));
          c.stroke();
        });
      } else if (f.bevel) {
        c.strokeStyle = 'rgba(190,208,240,' + (0.03 + 0.3 * t).toFixed(2) + ')';
        c.lineWidth = 0.8;
        c.stroke();
      }
    });
    c.globalAlpha = 1;

    this.keys.forEach((k, q) => {
      const come = outExpo(clamp01((this.clock - 0.34 - q * 0.07) / 0.75));
      if (come < 0.5) return;
      const r = 1.34 + kick + (1 - come) * 1.5, p = this.place(this.dirs[k][0] * r, this.dirs[k][1] * r, 0.22);
      c.font = '800 ' + (0.2 * this.unit * p[5]).toFixed(1) + 'px Archivo, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = this.glow[k] > 0.5 ? '#0a0e1a' : '#f2f4f9';
      c.fillText(k.toUpperCase(), p[0], p[1] + 0.012 * this.unit);
      // The plotted point. In the scorer it is bigger, because there it is the thing you drag.
      const n = this.opts.handles, grow = outExpo(clamp01((this.clock - 0.75) / 0.8));
      const at = Math.max(0.03, this.at[k] / 10) * grow, v = this.place(this.dirs[k][0] * at, this.dirs[k][1] * at, 0.05);
      const s = (this.held === k ? 0.105 : n ? 0.08 : 0.042) * this.unit;
      const hex = m => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6 - 0.25) * Math.PI * 2; c.lineTo(v[0] + Math.cos(a) * s * m, v[1] + Math.sin(a) * s * m); } c.closePath(); };
      hex(1.9); c.fillStyle = 'rgba(255,120,40,0.16)'; c.fill();
      hex(1); c.fillStyle = '#ff8c42'; c.fill();
      if (n) { c.lineWidth = 3; c.strokeStyle = '#0a0e1a'; c.stroke(); }
    });
  }

  /* Light in the gaps: the thing that makes it his. Two hexagons and the six
     corner joints, drawn under the plates that
     cover them, so only what shows between the plates glows. */
  seams() {
    const come = outExpo(clamp01((this.clock - 0.85) / 0.9));
    if (come <= 0) return [];
    const hex = (r, z) => [0, 1, 2, 3, 4, 5].map(i => { const a = (i / 6 - 0.25) * Math.PI * 2; return this.place(Math.cos(a) * r, Math.sin(a) * r, z); });
    const beat = 1 + 0.9 * this.kick;
    return [{ layer: 1.9, pts: hex(1.135, -0.06), a: 0.8 * come * beat, w: 1.2 }, { layer: 2.1, pts: hex(1.2, -0.02), a: come * beat, w: 1 }]
      .concat([0, 1, 2, 3, 4, 5].map(i => {
        const a = (i / 6 - 0.25) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
        return { layer: 2.1, pts: [this.place(x * 1.2, y * 1.2, -0.02), this.place(x * 1.5, y * 1.5, -0.02)], a: 0.8 * come * beat, w: 0.8 };
      }));
  }
  seam(s) {
    const c = this.cx, u = this.unit / 200;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.beginPath();
    s.pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
    c.closePath();
    [[30, 'rgba(255,92,22,0.045)'], [24, 'rgba(255,96,24,0.05)'], [18, 'rgba(255,100,26,0.07)'], [13, 'rgba(255,108,30,0.1)'], [9, 'rgba(255,118,36,0.16)'], [6, 'rgba(255,132,48,0.3)'], [3.6, 'rgba(255,160,84,0.45)'], [1.8, 'rgba(255,214,160,0.9)']].forEach(l => {
      c.globalAlpha = Math.min(1, s.a * 0.68);
      c.lineWidth = Math.max(1, l[0] * u * s.w);
      c.strokeStyle = l[1];
      c.stroke();
    });
    c.restore();
  }

  /* Brushed grain for the white plate, turning with it. */
  grain() {
    if (!Rig.brush) {
      const t = document.createElement('canvas');
      t.width = t.height = 256;
      const g = t.getContext('2d');
      let r = 7;
      const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < 520; i++) {
        const y = rnd() * 256, x = rnd() * 256, w = 40 + rnd() * 190;
        g.fillStyle = (rnd() < 0.5 ? 'rgba(255,255,255,' : 'rgba(30,38,58,') + (0.02 + rnd() * 0.055).toFixed(3) + ')';
        [x, x - 256].forEach(q => g.fillRect(q, y, w, 0.6 + rnd() * 1.4));
      }
      Rig.brush = t;
    }
    if (this.unit < 60) return null;
    const m = this.cx.createPattern(Rig.brush, 'repeat'), o = this.place(0, 0, 0.1), x = this.place(0.1, -0.06, 0.1), y = this.place(0.06, 0.1, 0.1), k = 10 * 0.9 / 256;
    m.setTransform(new DOMMatrix([(x[0] - o[0]) * k, (x[1] - o[1]) * k, (y[0] - o[0]) * k, (y[1] - o[1]) * k, o[0], o[1]]));
    return m;
  }

  /* The fine weave on the channel's plates, laid in rig space so it turns with the metal. */
  mesh() {
    if (!Rig.weave) {
      const t = document.createElement('canvas');
      t.width = t.height = 16;
      const g = t.getContext('2d');
      g.fillStyle = 'rgba(3,6,14,0.24)';
      [[4, 4], [12, 12]].forEach(p => { g.beginPath(); g.moveTo(p[0], p[1] - 4); g.lineTo(p[0] + 4, p[1]); g.lineTo(p[0], p[1] + 4); g.lineTo(p[0] - 4, p[1]); g.fill(); });
      Rig.weave = t;
    }
    if (this.unit < 110) return null;
    const m = this.cx.createPattern(Rig.weave, 'repeat'), o = this.place(0, 0, 0), x = this.place(0.1, 0, 0), y = this.place(0, 0.1, 0), k = 0.036 / 16 * 10;
    m.setTransform(new DOMMatrix([(x[0] - o[0]) * k, (x[1] - o[1]) * k, (y[0] - o[0]) * k, (y[1] - o[1]) * k, o[0], o[1]]));
    return m;
  }

  /* The axis nearest a point on the page, and the score that point stands for on axis k. */
  read(clientX, clientY, k) {
    const b = this.host.getBoundingClientRect(), o = this.place(0, 0, 0);
    const x = clientX - b.left - o[0], y = clientY - b.top - o[1];
    const along = key => {
      const e = this.place(RIG_DIR[key][0], RIG_DIR[key][1], 0), ax = e[0] - o[0], ay = e[1] - o[1];
      return (x * ax + y * ay) / (ax * ax + ay * ay);
    };
    const key = k || RIG_KEYS.reduce((a, c2) => (along(c2) > along(a) ? c2 : a));
    return { key, score: Math.min(10, Math.max(1, Math.round(along(key) * 10))) };
  }
}

/* The same shape flat, for a row of games. */
function shapeSvg(scores, letters) {
  const P = RIG_KEYS.map(k => RIG_DIR[k].map(d => +(d * scores[k] * 10).toFixed(1)));
  const ring = r => 'M0 ' + -r + 'L' + r + ' 0L0 ' + r + 'L' + -r + ' 0Z';
  const pad = letters ? 128 : 104;
  return '<svg class="shape" viewBox="' + [-pad, -pad, pad * 2, pad * 2].join(' ') + '" aria-hidden="true" focusable="false">' +
    '<path class="sh-ring" d="' + ring(100) + '"/><path class="sh-seven" d="' + ring(70) + '"/>' +
    '<path class="sh-ring" d="M0 -100V100M-100 0H100"/><g class="sh-body">' +
    P.map((p, i) => '<path class="f' + i + '" d="M0 0L' + p.join(' ') + 'L' + P[(i + 1) % 4].join(' ') + 'Z"/>').join('') + P.map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="6.5"/>').join('') + '</g>' +
    (letters ? RIG_KEYS.map(k => '<text data-k="' + k + '" x="' + RIG_DIR[k][0] * 117 + '" y="' + (RIG_DIR[k][1] * 115 + 7) + '">' + k.toUpperCase() + '</text>').join('') : '') +
    '</svg>';
}
