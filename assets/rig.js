/* The rig: the radar as a machine, drawn with WebGL2 and no library.
 *
 * Rig space: 1 is a score of 10, x runs right, y runs down, z comes at the viewer. The outline is
 * the channel's hexagon. Every blade tapers the same way, into the spin, the way a real Beyblade's
 * do; mirrored blocks of one size are what made the first version look cheap. The white plate is
 * the score, plotted with a point on each axis like the J on the channel's avatar.
 * A frame: shadow map, lit scene plus a glow layer, blur along the turn, bloom, composite.
 * Loaded only by pages that have a machine. The pointer, the clock and the small helpers are in site.js.
 * This file also runs as a worker, where only the drawing side (RigGL) is used: see RigFar. */
const RIG_SRC = typeof document === 'undefined' || !document.currentScript ? '' : document.currentScript.src;

/* The machine always has six sockets. HUNT fills four; the two personal chips, E and R, make it HUNTER. */
const SOCKETS = ['h', 'u', 'n', 't', 'e', 'r'];
const RIG_TINT = { h: [59, 130, 246], u: [34, 197, 94], n: [168, 85, 247], t: [234, 179, 8], e: [34, 211, 238], r: [244, 114, 182] };
const CAM = 5.2, TAU = Math.PI * 2;

/* ------------------------------------------------------------------ shapes */

const turn = (pts, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]);
};
const curve = (a, q, b, n) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return [0, 1].map(k => u * u * a[k] + 2 * u * t * q[k] + t * t * b[k]);
});
const hexagon = (r, at) => Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6 - 0.25) * TAU;
  return [(at ? at[0] : 0) + Math.cos(a) * r, (at ? at[1] : 0) + Math.sin(a) * r];
});
const SOCKET_DIR = Object.fromEntries(SOCKETS.map((k, i) => {
  const a = (i / 6 - 0.25) * TAU;
  return [k, [Math.cos(a), Math.sin(a)]];
}));

const disc = (r, c, n) => Array.from({ length: n }, (_, i) => [c[0] + Math.cos(i / n * TAU) * r, c[1] + Math.sin(i / n * TAU) * r]);

/* Rounds the corners of an outline. Hard corners on big flat plates are what read as low poly. */
function soft(pts, r, n = 4) {
  const out = [], L = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + L - 1) % L], b = pts[(i + 1) % L], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    if ((u[0] * v[0] + u[1] * v[1]) / (lu * lv) < -0.94) return out.push(p);
    const k = Math.min(r, lu * 0.45, lv * 0.45);
    out.push(...curve([p[0] + u[0] / lu * k, p[1] + u[1] / lu * k], p, [p[0] + v[0] / lv * k, p[1] + v[1] / lv * k], n));
  });
  return out;
}
const box = (x0, x1, w0, w1) => [[x0, w0], [x1, w0], [x1, w1], [x0, w1]];

/* Two wheels set into the rim, in a side's own frame. Real tooth counts, so they mesh. */
const GEARS = [{ c: [1.385, 0.13], r: 0.105, n: 21 }, { c: [1.385, 0.305], r: 0.07, n: 14 }];
const meshed = t => { const [a, b] = GEARS.map(g => TAU / g.n), up = Math.PI / 2; return [t, up + Math.PI - b * (0.5 - (up - t) / a)]; };

/* Outward normals of an outline, and the outline moved in by d. */
function edges(pts) {
  const n = pts.length;
  const side = Math.sign(pts.reduce((a, p, i) => { const q = pts[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0));
  return pts.map((p, i) => {
    const q = pts[(i + 1) % n], x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y) || 1;
    return [y / l * side, -x / l * side];
  });
}
function inset(pts, nrm, d) {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = nrm[(i + n - 1) % n], b = nrm[i], x = a[0] + b[0], y = a[1] + b[1];
    const k = Math.min(2.2, 2 / Math.max(0.2, x * x + y * y)) * d;
    return [p[0] - x * k, p[1] - y * k];
  });
}
/* Ear clipping, for outlines that curve inward. */
function triangles(pts) {
  const left = pts.map((_, i) => i), out = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const side = Math.sign(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0));
  for (let guard = 0; left.length > 3 && guard < 500; guard++) {
    const n = left.length;
    let cut = left.findIndex((_, i) => {
      const a = pts[left[(i + n - 1) % n]], b = pts[left[i]], c = pts[left[(i + 1) % n]];
      if (cross(a, b, c) * side <= 0) return false;
      return !left.some(j => { const p = pts[j]; return p !== a && p !== b && p !== c && cross(a, b, p) * side >= 0 && cross(b, c, p) * side >= 0 && cross(c, a, p) * side >= 0; });
    });
    if (cut < 0) cut = 0;
    out.push(left[(cut + n - 1) % n], left[cut], left[(cut + 1) % n]);
    left.splice(cut, 1);
  }
  return out.concat(left);
}

/* What a surface is made of. The shader reads the number. */
const T = { gun: 0, deep: 1, steel: 2, mesh: 3, pad: 4, white: 5, floor: 6, tube: 7, hot: 8, point: 9, rail: 10, spark: 11, slot: 12, ring: 13, wheel: 14, brass: 15, hose: 16, edge: 17, hone: 18, gem: 19 };
const STRIDE = 12;

/* Collects triangles. A vertex: position, normal, group, material, two spare numbers, axis, edge. */
class Mesh {
  constructor() { this.v = []; }
  put(p, n, o, a, b, edge) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], o.group, o.tone, a, b, o.axis === undefined ? -1 : o.axis, edge || 0); }
  /* A plate from an outline: sides, a rounded shoulder that catches the light, a flat top. */
  plate(pts, z0, z1, bevel, o) {
    const n = pts.length, nrm = edges(pts), top = bevel ? inset(pts, nrm, bevel) : pts, zb = z1 - bevel * 0.8;
    // Neighbouring edges that nearly line up share a normal, so a curve shades as a curve.
    const at = (i, e) => {
      const a = nrm[(i + n - 1) % n], b = nrm[i], own = nrm[e];
      if (a[0] * b[0] + a[1] * b[1] < 0.8) return own;
      const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1;
      return [x / l, y / l];
    };
    const c = o.at || [0, 0], uv = p => [p[0] - c[0], p[1] - c[1]];
    const quad = (A, B, C, D) => [A, B, C, A, C, D].forEach(q => this.put(q[0], q[1], o, ...uv(q[0]), q[2]));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = at(i, i), b = at(j, i), p = pts[i], q = pts[j], P = top[i], Q = top[j];
      quad([[p[0], p[1], z0], [a[0], a[1], 0]], [[q[0], q[1], z0], [b[0], b[1], 0]], [[q[0], q[1], zb], [b[0], b[1], 0]], [[p[0], p[1], zb], [a[0], a[1], 0]]);
      if (bevel) {
        const steps = bevel < 0.009 ? 1 : bevel < 0.0135 ? 2 : 3, ring = Array.from({ length: steps + 1 }, (_, s) => {
          const t = s / steps * Math.PI / 2;
          return { pts: inset(pts, nrm, bevel * (1 - Math.cos(t))), z: zb + (z1 - zb) * Math.sin(t), n: steps < 2 ? [0.6, 0.8] : [Math.cos(t), Math.sin(t)] };
        });
        for (let s = 0; s < steps; s++) {
          const u = ring[s], v = ring[s + 1], nn = (m, r) => [m[0] * r.n[0], m[1] * r.n[0], r.n[1]];
          quad([[...u.pts[i], u.z], nn(a, u), 1], [[...u.pts[j], u.z], nn(b, u), 1], [[...v.pts[j], v.z], nn(b, v), 1], [[...v.pts[i], v.z], nn(a, v), 1]);
        }
      }
    }
    this.face(top, z1, o);
  }
  /* A round form swept along points of [x, y, z, radius]: hoses, pipes, rams, rivets. */
  sweep(path, sides, o) {
    const rings = path.map((p, i) => {
      let a = path[i], b = path[Math.min(i + 1, path.length - 1)], k = i;
      while (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1e-5 && k > 0) a = path[--k];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, t = [0, 1, 2].map(q => (b[q] - a[q]) / l);
      const flat = Math.hypot(t[0], t[1]), e = flat < 1e-3 ? [1, 0, 0] : [-t[1] / flat, t[0] / flat, 0];
      const f = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]];
      return Array.from({ length: sides }, (_, s) => { const g = s / sides * TAU, c = Math.cos(g), d = Math.sin(g), n = [0, 1, 2].map(q => e[q] * c + f[q] * d); return { n, t, p: n.map((v, q) => p[q] + v * p[3]) }; });
    });
    for (let i = 0; i + 1 < path.length; i++) {
      const p = path[i], q = path[i + 1], ds = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), dr = q[3] - p[3], l = Math.hypot(ds, dr) || 1;
      const n = v => v.n.map((x, k) => x * ds / l - v.t[k] * dr / l);
      for (let s = 0; s < sides; s++) {
        const A = rings[i][s], B = rings[i][(s + 1) % sides], C = rings[i + 1][(s + 1) % sides], D = rings[i + 1][s];
        [[A, A], [B, B], [C, B], [A, A], [C, B], [D, A]].forEach(v => this.put(v[0].p, n(Object.assign({}, v[1], { t: A.t })), o, 0, 0, 0));
      }
    }
  }
  /* A skin between two rails of [x, y, z] with the same count: the ground faces of a blade. */
  skin(A, B, o, flat) {
    const n = A.length, face = (i, j) => {
      const u = [0, 1, 2].map(q => A[j][q] - A[i][q] + B[j][q] - B[i][q]), v = [0, 1, 2].map(q => B[i][q] - A[i][q] + B[j][q] - A[j][q]);
      const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = (Math.hypot(...c) || 1) * (c[2] < 0 ? -1 : 1);
      return c.map(q => q / l);
    };
    for (let i = 0; i + 1 < n; i++) {
      const a = flat ? face(i, i + 1) : face(Math.max(0, i - 1), i + 1), b = flat ? a : face(i, Math.min(n - 1, i + 2));
      [[A[i], a], [A[i + 1], b], [B[i + 1], b], [A[i], a], [B[i + 1], b], [B[i], a]].forEach(v => this.put(v[0], v[1], o, 0, 0, 0));
    }
  }
  /* A copy of the vertices from a to b, turned about the centre: on groups `shift` further on and, given an
     axis, with that axis wherever the piece had one. The machine is the same few pieces turned round. */
  spun(a, b, angle, shift, axis) {
    const c = Math.cos(angle), s = Math.sin(angle), v = this.v;
    for (let i = a; i < b; i += STRIDE) {
      const x = v[i], y = v[i + 1], nx = v[i + 3], ny = v[i + 4], p = v[i + 8], q = v[i + 9];
      v.push(x * c - y * s, x * s + y * c, v[i + 2], nx * c - ny * s, nx * s + ny * c, v[i + 5], v[i + 6] + shift, v[i + 7], p * c - q * s, p * s + q * c, axis >= 0 && v[i + 10] >= 0 ? axis : v[i + 10], v[i + 11]);
    }
  }
  /* Hangs everything added since `from` on a hinge at p. */
  hinge(from, p) { for (let i = from; i < this.v.length; i += STRIDE) { this.v[i + 8] = p[0]; this.v[i + 9] = p[1]; } }
  /* A domed rivet on a collar. */
  rivet(c, z, r, o) { this.sweep([[c[0], c[1], z - 0.002, r * 1.45], [c[0], c[1], z + r * 0.3, r * 1.35], [c[0], c[1], z + r * 0.3, r], [c[0], c[1], z + r * 0.8, r * 0.72], [c[0], c[1], z + r * 1.05, 0]], 8, o); }
  /* A toothed wheel with cut spokes and a stepped hub. The shader turns it about c. */
  wheel(c, r, teeth, z0, z1, spin, o) {
    const out = [], inn = [], P = Object.assign({ at: c }, o), step = TAU / teeth, tall = r * 0.105, rim = r * 0.74;
    for (let i = 0; i < teeth; i++) [[-0.28, -1], [-0.13, 1], [0.13, 1], [0.28, -1]].forEach(q => {
      const a = (i + q[0]) * step + spin, R = r + q[1] * tall;
      out.push([Math.cos(a) * R, Math.sin(a) * R]);
      inn.push([Math.cos(a) * rim, Math.sin(a) * rim]);
    });
    const at = (p, z, n) => this.put([c[0] + p[0], c[1] + p[1], z], n, P, p[0], p[1]);
    out.forEach((p, i) => {
      const j = (i + 1) % out.length, q = out[j], a = inn[i], b = inn[j], x = q[1] - p[1], y = p[0] - q[0], l = Math.hypot(x, y) || 1, n = [x / l, y / l, 0], m = Math.hypot(a[0], a[1]), k = [-a[0] / m, -a[1] / m, 0], up = [0, 0, 1];
      [[p, z1, up], [q, z1, up], [b, z1, up], [p, z1, up], [b, z1, up], [a, z1, up], [p, z0, n], [q, z0, n], [q, z1, n], [p, z0, n], [q, z1, n], [p, z1, n], [a, z0, k], [b, z0, k], [b, z1, k], [a, z0, k], [b, z1, k], [a, z1, k]].forEach(v => at(...v));
    });
    const put = pts => pts.map(p => [p[0] + c[0], p[1] + c[1]]);
    for (let i = 0; i < 6; i++) this.plate(put(turn([[0.01, -r * 0.1], [r * 0.78, -r * 0.055], [r * 0.78, r * 0.055], [0.01, r * 0.1]], i * TAU / 6 + spin)), z0, z1 - 0.006, 0.004, P);
    this.plate(disc(r * 0.36, c, 18), z0, z1 + 0.006, 0.006, P);
    this.plate(disc(r * 0.18, c, 14), z1, z1 + 0.018, 0.006, P);
  }
  face(pts, z, o) {
    const c = o.at || [0, 0];
    triangles(pts).forEach(i => this.put([pts[i][0], pts[i][1], z], [0, 0, 1], o, pts[i][0] - c[0], pts[i][1] - c[1], o.edge));
  }
}

/* Which way the slots lean, in a side's own frame. The shader uses the same angle to look down into them. */
const SLOT = [Math.cos(-0.5), Math.sin(-0.5)];

/* The machine. Each group moves as one piece: out is the way it arrives from, slip the way it opens. */
const SWING = 0.36;   // how far a blade swings out on its hinge, in radians
const MODELS = {};   // rigs with the same chips share one build
function* buildRig(chips) {
  const m = new Mesh(), groups = [];
  const group = g => groups.push(Object.assign({ out: [0, 0], delay: 0, beat: 0 }, g)) - 1;
  const still = group({ delay: 0.05 });
  m.plate(hexagon(1.12), -0.2, -0.13, 0, { group: still, tone: T.floor });
  // The hub the score plate hangs from. With sockets empty the plate covers one side, so this holds the centre.
  m.plate(disc(0.2, [0, 0], 40), -0.14, -0.075, 0.014, { group: still, tone: T.deep });
  const built = [];
  for (let q = 0; q < 6; q++) {
    const a = q * Math.PI / 3, dir = [Math.cos(a), Math.sin(a)], along = [-dir[1], dir[0]], d = 0.1 + q * 0.045;
    const w = x => x * 0.57735, bar = (x0, x1) => turn([[x0, -w(x0)], [x1, -w(x1)], [x1, w(x1)], [x0, w(x0)]], a);
    const base = group({ out: dir, delay: d, beat: q }), fang = group({ out: dir, delay: d + 0.1, slip: along, beat: q });
    const under = group({ out: dir, delay: d + 0.05, slip: along.map(v => -v), beat: q }), g = group({ out: dir, delay: d + 0.18, gear: true });
    // Every second side is the same piece a third of a turn round, so two are built and four are copies.
    if (q > 1) { m.spun(...built[q % 2], (q - q % 2) * Math.PI / 3, (q - q % 2) * 4); yield; continue; }
    const begin = m.v.length;
    m.plate(bar(0.945, 0.985), -0.16, 0.035, 0.012, { group: base, tone: T.gun });
    m.plate(bar(1.0, 1.036), -0.12, -0.03, 0, { group: base, tone: T.tube, at: turn([[1.018, 0]], a)[0] });
    m.plate(bar(0.985, 1.36), -0.16, -0.058, 0, { group: base, tone: T.deep });
    m.plate(bar(1.32, 1.475), -0.14, -0.054, 0.012, { group: base, tone: T.deep });
    const on = p => turn([p], a)[0], lay = pts => turn(pts, a), solid = path => path.map(p => [...on(p), p[2], p[3]]);
    const odd = q % 2, at0 = (g, tone) => ({ group: g, tone });
    // Fine teeth round the inner lip, like the bezel of an instrument.
    for (let n = -8; n <= 8; n++) m.plate(lay(box(0.951, n % 4 ? 0.966 : 0.979, n * 0.058 - 0.009, n * 0.058 + 0.009)), 0.03, 0.043, 0.004, at0(base, T.gun));

    yield;
    // The big blade is armour in layers: a dark carrier, a slotted plate, and a raised plate laid over it.
    const sweep = curve([1.3, 0.66], [1.1, 0.34], [1.066, -0.07], 14);
    const bite = [[1.333, 0.0], [1.29, 0.02], [1.268, 0.07], [1.268, 0.31], [1.29, 0.375], [1.333, 0.395]];
    m.plate(lay([[1.066, -0.5], [1.115, -0.6], [1.345, -0.72]].concat(odd ? bite : [], [[1.345, 0.745], [1.318, 0.715]], sweep)), -0.05, 0.078, 0.01, at0(fang, T.deep));
    m.plate(lay(soft([[1.08, -0.495], [1.124, -0.585], [1.334, -0.695], [1.334, -0.44], [1.319, -0.43], [1.319, -0.37], [1.334, -0.36], [1.334, -0.045], [1.262, -0.045], [1.238, -0.075], [1.086, -0.075]], 0.016)), 0.07, 0.11, 0.013, at0(fang, T.gun));
    const edge = sweep.filter(p => p[1] > 0).map(p => [p[0] + 0.015, p[1]]);
    m.plate(lay(soft([[1.108, -0.055], [1.232, -0.055], [1.256, -0.026], [1.334, -0.026]].concat(odd ? [[1.334, -0.012], [1.279, 0.012], [1.256, 0.066], [1.256, 0.315], [1.28, 0.386], [1.334, 0.41]] : [[1.334, 0.15], [1.32, 0.16], [1.32, 0.23], [1.334, 0.24]], [[1.334, 0.715], [1.322, 0.7]], edge), 0.012)), 0.07, 0.126, 0.014, at0(fang, T.gun));
    // Four slots, shorter as the blade narrows. They keep clear of whichever badge is near.
    const first = -0.36;
    [0.086, 0.073, 0.06, 0.047].forEach((half, n) => {
      const c = [1.288 - half * SLOT[0], first + n * 0.066 - half * SLOT[1]], w = 0.016, tip = 0.0105;
      const bar4 = (l, h, t) => [[-l, -h + t], [-l + t, -h], [l - t, -h], [l, -h + t], [l, h - t], [l - t, h], [-l + t, h], [-l, h - t]].map(p => [c[0] + p[0] * SLOT[0] - p[1] * SLOT[1], c[1] + p[0] * SLOT[1] + p[1] * SLOT[0]]);
      m.plate(lay(bar4(half + 0.011, w + 0.011, tip + 0.004)), 0.1, 0.12, 0.007, at0(fang, T.gun));
      m.face(lay(bar4(half, w, tip)), 0.1205, { group: fang, tone: T.slot, at: on(c), edge: half });
    });
    [[1.312, -0.56], [1.312, -0.5], [1.306, -0.09], [1.12, -0.11]].forEach(p => m.rivet(on(p), 0.11, 0.0085, at0(fang, T.steel)));
    if (odd) {
      m.plate(lay(soft([[1.122, -0.03], [1.205, -0.03], [1.228, -0.004], [1.238, 0.03], [1.238, 0.12], [1.226, 0.13], [1.226, 0.19], [1.238, 0.2], [1.238, 0.32], [1.262, 0.4], [1.255, 0.46], [1.226, 0.42], [1.182, 0.31], [1.15, 0.2], [1.13, 0.1]], 0.01)), 0.118, 0.15, 0.011, at0(fang, T.gun));
      for (let n = 0; n < 5; n++) m.plate(lay(box(1.147 + n * 0.004, 1.2, 0.0 + n * 0.026, 0.012 + n * 0.026)), 0.146, 0.16, 0.004, at0(fang, T.steel));
      [[1.221, 0.045], [1.221, 0.1], [1.222, 0.225], [1.226, 0.29], [1.244, 0.4]].forEach(p => m.rivet(on(p), 0.15, 0.0072, at0(fang, T.steel)));
      // The wheels: under the armour, seen through the window, lit from behind.
      m.plate(lay(soft([[1.272, 0.03], [1.44, 0.03], [1.44, 0.37], [1.272, 0.37]], 0.03)), -0.056, -0.05, 0, at0(base, T.hot));
      GEARS.forEach((g, n) => {
        m.wheel(on(g.c), g.r, g.n, n ? -0.012 : -0.016, n ? 0.024 : 0.02, a, { group: base, tone: T.wheel, axis: n });
        m.rivet(on(g.c), 0.038, g.r * 0.12, at0(base, T.steel));
      });
      // The bridge that holds them, as a watch would.
      m.plate(lay(soft([[1.44, 0.02], [1.462, 0.02], [1.462, 0.39], [1.44, 0.39], [1.424, 0.33], [1.37, 0.319], [1.37, 0.291], [1.424, 0.28], [1.432, 0.16], [1.37, 0.146], [1.37, 0.114], [1.432, 0.1]], 0.008)), 0.03, 0.05, 0.007, at0(base, T.gun));
      [[1.432, 0.05], [1.45, 0.22], [1.432, 0.36]].forEach(p => m.rivet(on([1.45, p[1]]), 0.05, 0.0068, at0(base, T.brass)));
      [[1.352, 0.44], [1.352, 0.5], [1.312, 0.44]].forEach(p => m.rivet(on(p.map((v, k) => k ? v : v - 0.03)), 0.126, 0.0075, at0(fang, T.steel)));
      // A ram beside them: barrel, collars, bright rod, pinned end.
      m.sweep(solid([[1.39, -0.44, 0, 0], [1.39, -0.44, 0, 0.036], [1.39, -0.41, 0, 0.036], [1.39, -0.41, 0, 0.029], [1.39, -0.27, 0, 0.029], [1.39, -0.27, 0, 0.034], [1.39, -0.255, 0, 0.034], [1.39, -0.255, 0, 0.029], [1.39, -0.18, 0, 0.029], [1.39, -0.18, 0, 0.037], [1.39, -0.15, 0, 0.037], [1.39, -0.145, 0, 0.024], [1.39, -0.13, 0, 0.024], [1.39, -0.13, 0, 0]]), 16, at0(base, T.gun));
      m.sweep(solid([[1.39, -0.14, 0, 0.0145], [1.39, -0.01, 0, 0.0145]]), 14, at0(base, T.steel));
      m.sweep(solid([[1.39, -0.27, 0, 0.0345], [1.39, -0.255, 0, 0.0345]]), 16, at0(base, T.brass));
      m.plate(lay(soft([[1.355, -0.03], [1.425, -0.03], [1.425, 0.0], [1.41, 0.015], [1.37, 0.015], [1.355, 0.0]], 0.008)), -0.05, 0.032, 0.007, at0(base, T.gun));
      m.rivet(on([1.39, -0.01]), 0.032, 0.01, at0(base, T.brass));
    } else {
      // A narrow plate bolted on top, stepped in from the edge below it.
      m.plate(lay(soft([[1.2, 0.035], [1.302, 0.035], [1.314, 0.05], [1.314, 0.13], [1.3, 0.14], [1.3, 0.25], [1.314, 0.26], [1.314, 0.49], [1.297, 0.53], [1.268, 0.46], [1.228, 0.34], [1.202, 0.22], [1.188, 0.06]], 0.01)), 0.118, 0.152, 0.011, at0(fang, T.gun));
      [0.075, 0.195, 0.31, 0.37, 0.43].forEach(w => m.rivet(on([w === 0.195 ? 1.284 : 1.296, w]), 0.152, 0.0075, at0(fang, T.steel)));
      for (let n = 0; n < 4; n++) m.plate(lay(box(1.216 + n * 0.006, 1.262, 0.085 + n * 0.032, 0.099 + n * 0.032)), 0.148, 0.162, 0.005, at0(fang, T.steel));
      // A ribbed hose in the channel, held by clips.
      const hose = [];
      for (let w = -0.47; w < 0.5; w += 0.021) { const x = 1.39 + Math.sin(w * 6) * 0.007; hose.push([x, w, 0, 0.029], [x, w + 0.012, 0, 0.029], [x, w + 0.012, 0, 0.022], [x, w + 0.021, 0, 0.022]); }
      m.sweep(solid(hose), 8, at0(base, T.hose));
      [-0.3, 0.02, 0.34].forEach(w => {
        m.sweep(solid([[1.39 + Math.sin(w * 6) * 0.007, w - 0.02, 0, 0.0], [1.39 + Math.sin(w * 6) * 0.007, w - 0.02, 0, 0.035], [1.39 + Math.sin(w * 6) * 0.007, w + 0.02, 0, 0.035], [1.39 + Math.sin(w * 6) * 0.007, w + 0.02, 0, 0]]), 16, at0(base, T.brass));
      });
      // Two thin lines cross from the armour to the outer edge.
      [0, 0.022].forEach(o => m.sweep(solid(curve([1.32, -0.2 + o], [1.4, -0.21 + o], [1.462, -0.15 + o], 12).map((p, k) => [...p, 0.075 + Math.sin(k / 12 * Math.PI) * 0.03 - k / 12 * 0.055, 0.0075])), 8, at0(base, o ? T.brass : T.hose)));
    }
    yield;
    // The smaller one under it, with cooling fins. The light runs through the curved cut between them.
    const near = curve([1.238, 0.66], [1.092, 0.37], [1.076, 0.03], 14);
    m.plate(lay([[1.062, 0.03], [1.062, 0.575], [1.09, 0.615]].concat(near)), -0.05, 0.04, 0.008, at0(under, T.deep));
    for (let w = 0.12; w < 0.56; w += 0.026) {
      const n = near.reduce((b, p) => (Math.abs(p[1] - w) < Math.abs(b[1] - w) ? p : b));
      m.plate(lay(box(1.066, n[0] - 0.006, w - 0.0065, w + 0.0065)), 0.034, 0.064, 0.004, at0(under, T.gun));
    }
    m.plate(lay(sweep.map(p => [p[0] + 0.03, p[1]]).concat(near.slice().reverse().map(p => [p[0] - 0.012, p[1]]))), -0.05, -0.015, 0, at0(base, T.hot));

    yield;
    // The blades. They click round the housing one side at a time. Built as a knife is: a flat dark body, a
    // plunge line where the grind starts, then a bright bevel falling to an edge with no wall under it.
    // Each is a list of cuts across it: a point on the back, a point on the edge, where the bevel starts between.
    const blade = (cuts, z, k0, k1) => {
      const wide = c => Math.min(1, Math.hypot(c[2] - c[0], c[3] - c[1]) / 0.07);
      const rail = (f, h) => cuts.map(c => { const t = f(c[4]); return [...on([mix(c[0], c[2], t), mix(c[1], c[3], t)]), z + h * wide(c)]; });
      const low = rail(() => 0, -0.05), top = rail(() => 0, 0.045), a = rail(v => v * 0.7, 0.045), b = rail(v => v * 0.84, 0.045), line = rail(v => v, 0.045), hone = rail(v => mix(v, 1, 0.88), -0.004), edge = rail(() => 1, -0.012), under = rail(() => 0.7, -0.03);
      const skin = (p, q, tone) => m.skin(p, q, { group: g, tone }, true);
      const part = r => r.slice(k0, k1 + 1), sink = r => part(r).map(p => [p[0], p[1], p[2] - 0.014]);
      skin(low, top, T.gun); skin(top, a, T.gun);
      [r => r.slice(0, k0 + 1), r => r.slice(k1)].forEach(f => skin(f(a), f(b), T.gun));
      skin(part(a), sink(a), T.deep); skin(sink(a), sink(b), T.hot); skin(sink(b), part(b), T.deep);
      [k0, k1].forEach(k => skin([a[k], b[k]], [a[k], b[k]].map(p => [p[0], p[1], p[2] - 0.014]), T.deep));
      skin(b, line, T.gun); skin(line, hone, T.edge); skin(hone, edge, T.hone); skin(edge, under, T.deep); skin(under, low, T.deep);
    };
    if (odd) {
      // Between two blades, the ram that throws them: a cradle, a barrel with seals, and a bright rod to the next heel.
      const part = (slide, make) => { const from = m.v.length, o = on([0, 0]), q = on([0, 1]), len = 6 + slide; make(); m.hinge(from, [(q[0] - o[0]) * len, (q[1] - o[1]) * len]); };
      const x = 1.525, z = 0.035, run = (list, tone) => m.sweep(list.map(p => [...on([x, p[0]]), z, p[1]]), 20, at0(g, tone));
      const ringAt = (w, r, tone) => run([[w - 0.016, r - 0.008], [w - 0.012, r], [w + 0.012, r], [w + 0.016, r - 0.008]], tone);
      part(0, () => {
        m.plate(lay(soft([[1.446, -0.62], [1.5, -0.6], [1.556, -0.52], [1.566, -0.44], [1.566, 0.1], [1.54, 0.17], [1.5, 0.2], [1.488, 0.5], [1.446, 0.56]], 0.012)), -0.06, -0.012, 0.012, at0(g, T.gun));
        run([[-0.5, 0.022], [-0.485, 0.042], [-0.4, 0.05], [0.07, 0.05], [0.09, 0.044]], T.gun);
        [-0.4, -0.355].forEach(w => ringAt(w, 0.057, T.steel));
        ringAt(-0.13, 0.055, T.brass);
        [0.05, 0.088].forEach(w => ringAt(w, 0.06, T.steel));
        ringAt(0.118, 0.05, T.brass);
        // Two saddles hold the barrel down.
        [-0.27, -0.03].forEach(w => {
          m.plate(lay(soft(box(1.452, 1.59, w - 0.028, w + 0.028), 0.008)), 0.05, 0.094, 0.009, at0(g, T.steel));
          [1.466, 1.577].forEach(p => m.rivet(on([p, w]), 0.094, 0.0072, at0(g, T.brass)));
        });
      });
      // Folded under the cradle, out of sight until a turn: a short blade that swings twice as far as the long ones.
      const from = m.v.length;
      blade([[1.45, -0.5, 1.5, -0.54, 0.95], [1.45, -0.42, 1.55, -0.44, 0.95], [1.45, -0.38, 1.562, -0.38, 0.5], [1.45, 0.2, 1.562, 0.22, 0.48], [1.455, 0.42, 1.535, 0.48, 0.5], [1.484, 0.66, 1.487, 0.67, 0.5]], -0.112, 2, 3);
      m.hinge(from, on([1.49, -0.46]).map(v => v * 20));
      part(0.5, () => {
        // The hot end of the rod sits inside the barrel and only shows as it comes out.
        run([[-0.13, 0.02], [-0.12, 0.029], [0.07, 0.029], [0.08, 0.024]], T.hot);
        run([[0.08, 0.024], [0.5, 0.024]], T.steel);
        ringAt(0.49, 0.036, T.brass);
        m.plate(lay(soft([[1.49, 0.5], [1.56, 0.5], [1.572, 0.54], [1.56, 0.62], [1.525, 0.66], [1.49, 0.62], [1.478, 0.54]], 0.012)), 0.0, 0.07, 0.012, at0(g, T.steel));
        m.rivet(on([1.525, 0.58]), 0.07, 0.013, at0(g, T.brass));
      });
    } else {
      const from = m.v.length;
      // The long one: a square heel, a straight edge, a chisel point that carries past the corner.
      blade([[1.446, -0.76, 1.478, -0.84, 0.95], [1.446, -0.66, 1.612, -0.72, 0.95], [1.446, -0.55, 1.63, -0.59, 0.95], [1.446, -0.51, 1.627, -0.54, 0.52], [1.446, 0.5, 1.64, 0.52, 0.5], [1.45, 0.66, 1.63, 0.76, 0.5], [1.5, 0.92, 1.592, 1.0, 0.5], [1.55, 1.1, 1.553, 1.112, 0.5]], 0.0, 3, 5);
      // Its root is clamped: a stepped plate and three bolts.
      m.plate(lay(soft([[1.452, -0.7], [1.5, -0.71], [1.566, -0.69], [1.58, -0.66], [1.58, -0.6], [1.548, -0.57], [1.52, -0.5], [1.5, -0.36], [1.47, -0.33], [1.452, -0.33]], 0.01)), 0.03, 0.064, 0.009, at0(g, T.steel));
      [[1.474, -0.66], [1.55, -0.645], [1.476, -0.53], [1.474, -0.4]].forEach(p => m.rivet(on(p), 0.064, 0.0078, at0(g, T.brass)));
      m.hinge(from, on([1.474, -0.66]));
    }
    built.push([begin, m.v.length]);
    yield;
  }
  // The sockets are one piece turned round, so one is built and five are copies. Each keeps its own four groups:
  // rail, seat, and a clamp either side.
  const holds = SOCKETS.map((k, i) => {
    const out = SOCKET_DIR[k], a = Math.atan2(out[1], out[0]), delay = 0.34 + i * 0.07;
    return [group({ out, delay: 0.2 }), group({ out, delay })].concat([-1, 1].map(way => group({ out, delay: delay - 0.05, slip: turn([[0, way]], a)[0], beat: i, axis: i })));
  });
  let made;
  for (const [i, k] of SOCKETS.entries()) {
    const dir = SOCKET_DIR[k], a = Math.atan2(dir[1], dir[0]), at = dir.map(v => v * 1.32), lay = pts => turn(pts, a);
    if (i) m.spun(...made, i * TAU / 6, i * 4, i);
    else {
      const begin = m.v.length, hold = holds[0], rail = hold[0], seat = hold[1];
      m.plate(turn([[0.03, -0.011], [0.99, -0.011], [0.99, 0.011], [0.03, 0.011]], a), -0.08, -0.05, 0.004, { group: rail, tone: T.rail, axis: i });
      // The socket: a raised wall round a floor, with three pins the chip sits on.
      const six = Array.from({ length: 6 }, (_, n) => [1.32 - Math.cos(n * TAU / 6) * 0.196, -Math.sin(n * TAU / 6) * 0.196]), sides = edges(six);
      const grown = d => inset(six, sides, -d), hole = grown(0.02), rim = grown(0.05);
      m.plate(lay(hole), -0.05, 0.116, 0, { group: seat, tone: T.ring, axis: i, at });
      six.forEach((_, n) => { const o = (n + 1) % 6; m.plate(lay([hole[n], rim[n], rim[o], hole[o]]), -0.05, 0.162, 0.008, { group: seat, tone: T.gun, axis: i }); m.rivet(lay([[0, 1].map(v => (hole[n][v] + rim[n][v]) / 2)])[0], 0.16, 0.0085, { group: seat, tone: T.steel }); });
      [[1.19, 0], [1.45, 0]].forEach(p => m.sweep([[...lay([p])[0], 0.112, 0.024], [...lay([p])[0], 0.122, 0.024], [...lay([p])[0], 0.122, 0.014], [...lay([p])[0], 0.142, 0.012], [...lay([p])[0], 0.146, 0]], 14, { group: seat, tone: T.brass }));
      const outer = grown(-0.014), inner = grown(-0.026);
      six.forEach((_, n) => { const o = (n + 1) % 6; m.plate(lay([outer[n], inner[n], inner[o], outer[o]]), 0.11, 0.128, 0.004, { group: seat, tone: T.gun }); });
      [-1, 1].forEach(v => { for (let n = 0; n < 7; n++) m.plate(lay(box(1.236 + n * 0.028, 1.25 + n * 0.028, v * 0.108 - 0.012, v * 0.108 + 0.012)), 0.112, 0.121, 0.003, { group: seat, tone: T.brass }); });
      m.plate(lay(hexagon(0.045, [1.32, 0])), 0.112, 0.124, 0.005, { group: seat, tone: T.gun });
      // Two clamps cut from the same hexagon, so every edge runs parallel to the badge. Each is broad
      // where it starts and comes to a point the way the machine turns.
      [0, 3].forEach(h => {
        const near = grown(0.06), far = grown(0.118), at6 = n => (n + h) % 6;
        const on = (pts, n, t) => [0, 1].map(q => mix(pts[at6(n)][q], pts[at6(n + 1)][q], t));
        const shape = [on(near, 0, 0.42), on(far, 0, 0.5), far[at6(1)], far[at6(2)], on(near, 2, 0.8), near[at6(2)], near[at6(1)]];
        const clamp = hold[h ? 3 : 2], o = { group: clamp, tone: T.steel, axis: i };
        m.plate(lay(soft(shape, 0.012)), -0.05, 0.125, 0.013, o);
        // A darker strap over the long run, a pivot bolt at each bend.
        const mid = (n, t, k) => { const p = on(near, n, t), q = on(far, n, t); return [0, 1].map(v => mix(p[v], q[v], k)); };
        m.plate(lay(soft([mid(1, 0.2, 0.14), mid(1, 0.2, 0.86), mid(1, 0.8, 0.86), mid(1, 0.8, 0.14)], 0.008)), 0.118, 0.142, 0.007, { group: clamp, tone: T.gun });
        for (let n = 0; n < 5; n++) { const t = 0.32 + n * 0.09; m.plate(lay([mid(1, t - 0.014, 0.28), mid(1, t - 0.014, 0.72), mid(1, t + 0.014, 0.72), mid(1, t + 0.014, 0.28)]), 0.138, 0.15, 0.004, { group: clamp, tone: T.steel }); }
        [mid(1, 0.04, 0.5), mid(1, 0.96, 0.5)].forEach(p => m.rivet(lay([p])[0], 0.125, 0.0125, { group: clamp, tone: T.brass }));
      });
      made = [begin, m.v.length];
    }
    // The chip: a cap and the face that carries the letter. It drops in from above.
    if (chips.includes(k)) {
      const chip = group({ delay: 0.95 + chips.indexOf(k) * 0.13, chip: i });
      // A hexagon step cut: rings of flat facets round a table, all parallel, each side catching its own light.
      const stone = (r, z) => Array.from({ length: 6 }, (_, n) => { const v = Math.PI - n * TAU / 6; return [...lay([[1.32 + Math.cos(v) * r, -Math.sin(v) * r]])[0], z]; });
      const steps = [[0.194, 0.1, T.steel], [0.194, 0.15, T.edge], [0.186, 0.158, T.gem], [0.162, 0.192, T.gem], [0.138, 0.214]].map(q => [stone(q[0], q[1]), q[2]]);
      for (let q = 0; q < 4; q++) for (let n = 0; n < 6; n++) {
        const o = (n + 1) % 6, A = steps[q][0], B = steps[q + 1][0];
        m.skin([A[n], A[o]], [B[n], B[o]], { group: chip, tone: steps[q][1], axis: i }, true);
      }
      m.plate(steps[4][0].map(p => [p[0], p[1]]), 0.2, 0.217, 0.005, { group: chip, tone: T.pad, axis: i, at });
    }
    yield;
  }
  return { data: new Float32Array(m.v), groups };
}
/* Settles when test() is true, looking again every few milliseconds. A question the card has to stop and
   answer is what freezes a page, so these are only ever the kind it answers at once. */
const until = test => new Promise(go => { const ask = () => (test() ? go() : setTimeout(ask, 8)); ask(); });
/* Runs a build in short slices, so no frame waits on it. */
async function sliced(build) {
  for (let r = {}; !r.done;) {
    const t = performance.now();
    do r = build.next(); while (!r.done && performance.now() - t < 10);
    if (r.done) return r.value;
    await new Promise(setTimeout);
  }
}

/* ------------------------------------------------------------------ shaders */

const GROUPS = 80;
const GLSL = {
  head: '#version 300 es\nprecision highp float;\n',
  move: `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aMat; layout(location=3) in vec2 aAxis;
uniform vec4 uGroup[${GROUPS}]; uniform vec2 uGear; uniform vec2 uOpen; uniform mat3 uR; uniform float uWheel[2];
vec3 nrm;
vec3 move(){
  vec4 g = uGroup[int(aMat.x)];
  vec3 p = aPos + g.xyz; nrm = aNrm;
  if (aMat.y > 13.5 && aMat.y < 14.5) { float a = uWheel[int(aAxis.x)], c = cos(a), s = sin(a); mat2 r = mat2(c, s, -s, c); p.xy += r * aMat.zw - aMat.zw; nrm.xy = r * nrm.xy; }
  // A hinge spot past 5 is no hinge: it is a rod, and says which way and how far it slides.
  float far = length(aMat.zw);
  if (g.w < 0. && far > 5. && far < 20.) p.xy += aMat.zw / far * (far - 6.) * -uOpen.y;
  // Past 20 it is a hinge again, scaled up to say it swings double.
  if (g.w < 0. && (far < 5. || far > 20.)) {
    vec2 o = far > 20. ? vec2(uOpen.x * uOpen.x - uOpen.y * uOpen.y, 2. * uOpen.x * uOpen.y) : uOpen, h = (far > 20. ? aMat.zw / 20. : aMat.zw) + g.xy;
    mat2 q = mat2(o.x, o.y, -o.y, o.x); p.xy = h + q * (p.xy - h); nrm.xy = q * nrm.xy;
  }
  if (g.w < 0.) { mat2 r = mat2(uGear.x, uGear.y, -uGear.y, uGear.x); p.xy = r * p.xy; nrm.xy = r * nrm.xy; }
  return p;
}`,
  shadowV: `uniform mat3 uS; void main(){ vec3 p = uS * move(); gl_Position = vec4(p.xy / 2., -p.z / 2.4, 1.); }`,
  shadowF: `void main(){}`,
  sceneV: `
uniform vec2 uView;
out vec3 vRig; out vec3 vRigN; out vec3 vPos; out vec3 vN; out vec2 vUv; flat out int vTone; flat out int vAxis; out float vEdge; out float vCome;
void main(){
  vec3 p = move();
  vRig = p; vRigN = nrm; vPos = uR * p; vN = uR * nrm; vUv = aMat.zw; vTone = int(aMat.y + .5); vAxis = aMat.y > 13.5 ? -1 : int(aAxis.x); vEdge = aAxis.y;
  vCome = min(1., abs(uGroup[int(aMat.x)].w) * 1.6);
  float w = (${CAM.toFixed(1)} - vPos.z) / ${CAM.toFixed(1)};
  gl_Position = vec4(vPos.x * uView.x, -vPos.y * uView.y, 2.597 * w - 2.212, w);
}`,
  sceneF: `
in vec3 vRig; in vec3 vRigN; in vec3 vPos; in vec3 vN; in vec2 vUv; flat in int vTone; flat in int vAxis; in float vEdge; in float vCome;
uniform mat3 uR; uniform mat3 uS; uniform vec3 uL; uniform vec2 uPtr; uniform vec2 uRoll; uniform float uHeat; uniform float uDim; uniform float uGlow[6]; uniform float uChip[6]; uniform vec3 uTint[6]; uniform vec4 uPts[6];
uniform highp sampler2DShadow uShadow; uniform sampler2D uLetters; uniform highp sampler2D uHigh;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oGlow;
const vec3 FIRE = vec3(1., .235, .035);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
/* The room the metal reflects: a dim blue studio, a big soft lamp that follows the pointer, a cold strip. */
vec3 room(vec3 r, float ro){
  vec3 c = mix(vec3(.012, .018, .034), vec3(.16, .21, .34), smoothstep(-.6, 1., -r.y));
  vec3 a = normalize(vec3(-.62 + uPtr.x * .5, -.72 + uPtr.y * .35, .46));
  float w = .05 + ro * .42;
  c += vec3(1., .97, .93) * 3. * smoothstep(-w, w, dot(r, a) - .93 + ro * .1);
  float s = abs(dot(r, normalize(vec3(.75, -.5, .1))) - .42 + uPtr.x * .22);
  c += vec3(.5, .68, 1.) * 1.1 * (1. - smoothstep(.02, .07 + ro * .45, s));
  return c + FIRE * .3 * smoothstep(.1, 1., r.y);
}
float ggx(vec3 n, vec3 v, vec3 l, float ro){
  float a = ro * ro, h = max(0., dot(n, normalize(v + l))), d = h * h * (a * a - 1.) + 1.;
  return a * a / (3.1416 * d * d) * .25;
}
/* The seam as six strips of light, worked out from the nearest point on each. This is what spills. */
vec3 seam(vec3 p, vec3 n, vec3 v, float ro, float metal){
  float dif = 0., spc = 0.;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0471976; vec2 d = vec2(cos(a), sin(a)), t = vec2(-d.y, d.x);
    vec3 c = vec3(d * 1.018 + t * clamp(dot(p.xy, t), -.588, .588), .02), l = c - p;
    float q = dot(l, l), k = 1. / (.012 + q * 5.5); l /= sqrt(q + 1e-4);
    float nl = dot(n, l);
    dif += max(0., nl * .8 + .2) * k * exp(-q * 5.);
    spc += min(6., ggx(n, v, l, max(ro, .34))) * max(0., nl + .1) * k * exp(-q * 3.);
  }
  return FIRE * (dif * .11 + spc * .17 * metal);
}
float shade(vec3 p, vec3 n){
  vec3 s = uS * (p + n * .014); vec3 c = vec3(s.xy / 4. + .5, -s.z / 4.8 + .5 - .0012);
  float k = 0.; for (int i = 0; i < 9; i++) k += texture(uShadow, c + vec3(vec2(i % 3 - 1, i / 3 - 1) * .0011, 0.));
  return k / 9.;
}
/* How high the machine stands at a spot, seen from straight above. Crevices and edges are read from it. */
float high(vec2 p){ return (.5 - texture(uHigh, p / 4. + .5).r) * 4.8; }
float ink(vec2 q){ return all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.))) ? texture(uLetters, vec2((q.x + float(vAxis)) / 6., q.y)).r : 0.; }
float chart(vec2 p){ p = abs(p); return max(p.x, p.x * .5 + p.y * .8660254) / .8660254; }
/* Looks down into a slot: where the eye's ray lands decides wall or lit floor, so it has depth. */
vec3 slot(vec2 at, float half_, vec3 v, vec2 d){
  vec2 t = vec2(-d.y, d.x), k = vec2(${SLOT.map(v => v.toFixed(5)).join(', ')});
  vec2 p = vec2(dot(at, d), dot(at, t)), e = vec2(dot(v.xy, d), dot(v.xy, t));
  p = vec2(dot(p, k), dot(p, vec2(-k.y, k.x))); e = vec2(dot(e, k), dot(e, vec2(-k.y, k.x))) / max(v.z, .3) * .03;
  vec2 h = vec2(half_, .016), f = p - e;
  vec2 go = (sign(-e) * h - p) / (-e + 1e-6 * sign(-e) + 1e-7);
  float hit = min(go.x, go.y);
  if (hit < 1.) return FIRE * (.05 + .5 * hit * hit);
  float core = 1. - abs(f.y) / h.y, end = smoothstep(0., .02, half_ - abs(f.x));
  return FIRE * (.62 + .5 * core * end) + vec3(.3, .34, .13) * smoothstep(.45, 1., core) * end;
}
vec2 uvDir(vec2 p){ float a = floor(atan(p.y, p.x) / 1.0471976 + .5) * 1.0471976; return vec2(cos(a), sin(a)); }
float line(float d, float w){ float a = fwidth(d); return 1. - smoothstep(w, w + a * 1.4, abs(d)); }
void main(){
  vec3 N = normalize(vN), V = normalize(vec3(0., 0., ${CAM.toFixed(1)}) - vPos);
  vec3 glow = vec3(0.), f0 = vec3(.034, .043, .066); float ro = .36, dif = .05, g = vAxis >= 0 ? uGlow[vAxis] : 0.;
  bool top = vRigN.z > .97 && vEdge < .5;
  float grit = noise(vRig.xy * 110.) * .5 + noise(vRig.xy * 260.) * .5;
  // On a thin edge the grain lands one speck a pixel and reads as a dotted line.
  if (vEdge > .5) grit = .5;
  float brush = noise(vec2(dot(vRig.xy, vec2(.8, .6)) * 7., dot(vRig.xy, vec2(-.6, .8)) * 190.));
  float ao = mix(.22, 1., smoothstep(-.15, .07, vRig.z));
  // Dark gathers beside anything taller, bare metal shows on anything that stands proud.
  float pit = 0., worn = 0.;
  if (vTone != ${T.white}) {
    for (int i = 0; i < 8; i++) {
      float a = float(i) * .7853982 + .39; vec2 e = vec2(cos(a), sin(a));
      float h1 = high(vRig.xy + e * .012) - vRig.z, h2 = high(vRig.xy + e.yx * .034) - vRig.z;
      pit += clamp(h1 / .02 - .12, 0., 1.) * .5 + clamp(h2 / .05 - .12, 0., 1.) * .5;
      worn += smoothstep(.006, .016, -h1);
    }
    pit /= 8.; worn = vRigN.z > .5 ? smoothstep(.12, .5, worn / 8.) : 0.;
    ao *= 1. - .82 * smoothstep(0., .75, pit);
  }
  if (vTone == ${T.ring}) { f0 = vec3(.022, .028, .044); ro = .5; }
  else if (vTone == ${T.gun}) { ro = .33 + grit * .08; f0 *= .9 + grit * .2;
    // Paint, a little uneven from panel to panel.
    f0 *= .86 + .34 * noise(vRig.xy * 5.);
  }
  else if (vTone == ${T.deep}) { f0 = vec3(.022, .028, .044); ro = .5; }
  else if (vTone == ${T.wheel}) {
    // Turned on a lathe, so the grain runs in circles.
    float ring = noise(vec2(length(vUv) * 420., 3.)); f0 = vec3(.32, .175, .08) * (.75 + ring * .5); ro = .22 + ring * .12; dif = .05; ao = max(ao, .45);
  }
  else if (vTone == ${T.brass}) { f0 = vec3(.34, .19, .085) * (.85 + grit * .3); ro = .28; dif = .04; ao = max(ao, .4); }
  else if (vTone == ${T.edge}) {
    // Ground steel: fine marks run straight down the bevel to the edge.
    vec2 d = uvDir(vRig.xy); float w = dot(vRig.xy, vec2(-d.y, d.x)), mark = noise(vec2(w * 170., 1.)) * .6 + noise(vec2(w * 420., 5.)) * .4;
    f0 = vec3(.62, .69, .82) * (.72 + mark * .5); ro = .26 + mark * .1; dif = .2; ao = max(ao, .85);
  }
  else if (vTone == ${T.hone}) { f0 = vec3(.95, .98, 1.); ro = .3; dif = .75; ao = 1.; glow = vec3(.16, .19, .24); }
  else if (vTone == ${T.gem}) {
    // Glass over dark metal: hard flat mirrors, brighter as they turn to the lamp or the light beside it.
    vec3 q = normalize(vN); float fl = pow(max(0., dot(q, normalize(uL + vec3(0., 0., .7)))), 10.), fr = pow(max(0., dot(q, normalize(vec3(.62, -.05, .78)))), 22.);
    f0 = mix(vec3(.07, .092, .15), uTint[max(vAxis, 0)] * .4, g) * (.5 + 5.5 * fl + 2.6 * fr); ro = .13; dif = .12; ao = 1.;
  }
  else if (vTone == ${T.hose}) { f0 = vec3(.03, .034, .045); ro = .46; dif = .06; ao = max(ao, .5);
  }
  else if (vTone == ${T.steel}) { f0 = vec3(.2, .235, .31) * (.8 + brush * .3) * (vAxis >= 0 ? .5 : 1.); ro = .24 + brush * .14; dif = .03; }
  else if (vTone == ${T.pad}) { f0 = mix(vec3(.05, .064, .098) * (.96 + grit * .08), uTint[max(vAxis, 0)] * .16, g); ro = .3; }
  else if (vTone == ${T.white}) {
    f0 = vec3(.9, .92, .95) * (.86 + brush * .16); ro = .34 + brush * .16; dif = .15; ao = 1.;
    N = normalize(N + uR * vec3(-.6, .8, 0.) * (brush - .5) * .07);
    // Marks cut into it along each spoke, one for every point of score, longer at 5.
    float sa = (floor(atan(vRig.y, vRig.x) / 1.0471976) + .5) * 1.0471976; vec2 sd = vec2(cos(sa), sin(sa));
    float along = dot(vRig.xy, sd) * 10., side = abs(dot(vRig.xy, vec2(-sd.y, sd.x))), five = step(abs(along - 5.), .5);
    if (vEdge < .5 && along > 1.4) {
      float d = (fract(along + .5) - .5) / 10., on = 1. - smoothstep(0., .003, side - mix(.02, .038, five));
      f0 *= 1. - .62 * line(d, .0022) * on; f0 += .2 * line(d - .006, .0014) * on;
      f0 *= 1. - .3 * line(side, .0011);
    }
  }
  else if (vTone == ${T.rail}) { f0 = vec3(.3, .14, .07); ro = .4; glow = mix(FIRE * .1, uTint[max(vAxis, 0)] * .9, g); }
  else if (vTone == ${T.floor}) {
    f0 = vec3(.03, .036, .05); ro = .55; ao = .7;
    float d = chart(vRig.xy), r = 0.;
    for (int i = 1; i <= 5; i++) r += line(d - float(i) * .2, .002) * .5;
    glow = FIRE * (r * .13 + line(d - .7, .0045) * .42) * smoothstep(1.03, .97, d);
  }
  vec3 R = reflect(-V, N); float nv = max(0., dot(N, V)), sh = shade(vRig, vRigN), nl = max(0., dot(N, uL));
  vec3 F = f0 + (1. - f0) * pow(1. - nv, 5.) * (1. - ro) * .7;
  vec3 c = room(R, ro) * F * ao * mix(.5, 1., sh) + f0 * dif * (.5 + 3. * nl * sh) + F * min(5., ggx(N, V, uL, ro)) * nl * sh * (vTone == ${T.white} || vEdge > .5 ? 1.5 : .35);
  // Bare blades would take the orange as pink, so they keep to cold steel and let the light line do it.
  bool cold = vTone == ${T.edge} || vTone == ${T.hone};
  if (cold) c = min(c, c.bbb * vec3(.98, 1., 1.) + .02);
  // The points on the plate are lamps too.
  vec3 fire = seam(vRig, vRigN, normalize(V * uR), ro, vTone == ${T.white} ? .5 : 1.) * (vTone == ${T.white} ? .3 : 1.);
  for (int i = 0; i < 6; i++) { vec3 l = uPts[i].xyz - vRig; fire += FIRE * uPts[i].w * .0045 / (.004 + dot(l, l)) * (vTone == ${T.white} ? .55 : 1.); }
  fire *= uHeat * (.16 + f0 * 2.4) * (1. - .6 * pit) * (cold ? .12 : 1.);
  // Worn edges: bare metal where the paint has gone.
  if (vTone < ${T.mesh}) c += room(R, .45) * vec3(.13, .15, .19) * worn * (.35 + .65 * smoothstep(.3, .7, grit)) * (.35 + .65 * sh);
  if (vEdge > .5 && vTone != ${T.white}) c = c * 2.2 + room(R, .5) * smoothstep(.5, .85, grit) * (vTone == ${T.pad} ? 0. : .025);
  if (vTone == ${T.tube}) { glow = (FIRE * 1.15 + vec3(.3, .36, .15) * smoothstep(.012, .001, abs(vUv.x * uvDir(vRig.xy).x + vUv.y * uvDir(vRig.xy).y))) * uHeat; c = vec3(0.); }
  else if (vTone == ${T.hot}) { glow = (FIRE * (top ? .8 : .3) * uHeat + vec3(.06, .02, .004)) * (dot(vRig.xy, uvDir(vRig.xy)) > 1.446 ? 1.15 : mix(1., .16, smoothstep(.02, .6, pit))); c *= .2; }
  else if (vTone == ${T.point}) { float lit = max(0., dot(N, uL)); glow = (FIRE * mix(.42, 1., lit) + vec3(.05, .025, .005)) * mix(.42, 1.12, smoothstep(.25, .95, nv)); c = vec3(1., .62, .3) * pow(lit, 40.) * .22; }
  else if (vTone == ${T.spark}) { glow = (FIRE * 2. + vec3(.7, .5, .25)) * vUv.x; c = vec3(0.); }
  if (vTone == ${T.slot}) { glow = slot(vUv, vEdge, normalize(V * uR), uvDir(vRig.xy)) * uHeat; c = vec3(0.); }
  else if (vTone == ${T.ring}) { float on = uChip[max(vAxis, 0)]; glow = mix(FIRE * .75 + vec3(.05, .05, .015), uTint[max(vAxis, 0)] * 1.1, g) * uHeat * on; c *= 1. - on; }
  if (vTone == ${T.pad} && top) {
    mat2 up = mat2(uRoll.x, uRoll.y, -uRoll.y, uRoll.x);
    vec2 q = up * vUv / .3 + .5, tilt = uL.xy * vec2(.022, .022);
    float a = ink(q), lip = ink(q + tilt) - ink(q - tilt);
    // Inlaid metal: the edge toward the lamp is lit, the far edge drops a shadow.
    vec3 metal = vec3(.8, .83, .88) * (.9 + brush * .14) + max(0., -lip) * .25;
    c = mix(c * (1. - .75 * max(0., ink(q + tilt * 1.6) - a)), mix(metal, vec3(.004, .006, .014), g), a);
    float pane = floor(atan(vUv.y, vUv.x) / 1.0471976 + 6.);
    c *= mix(.62 + .75 * hash(vec2(pane, 3.)), 1., a);
    glow += uTint[vAxis] * g * .6 * (1. - a);
  }
  c *= uDim;
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  // Orange is added after the film curve, which would turn it yellow.
  if (vTone < ${T.tube} || vTone == ${T.rail} || vTone >= ${T.wheel}) c += fire / (1. + fire.r * .7) * (1. - c * .6);
  c += glow * (1. - c * .5);
  c = pow(clamp(c, 0., 1.), vec3(.4545));
  oCol = vec4(c, 1.) * vCome;
  oGlow = vec4(sqrt(min(glow * .5, 1.)), 1.) * vCome;
}`,
  fullV: `out vec2 uv; void main(){ uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0., 1.); }`,
  /* Smears the frame along the turn, on the tilted plane the rig spins in. */
  spinF: `
in vec2 uv; uniform sampler2D uA; uniform sampler2D uB; uniform mat3 uH; uniform mat3 uHi; uniform vec2 uView; uniform float uArc; uniform float uTrail;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oGlow;
void main(){
  vec2 p = (uv * 2. - 1.) * vec2(1., -1.) / uView; vec3 q = uHi * vec3(p, 1.); q.xy /= q.z;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  oCol = oGlow = vec4(0.);
  for (int i = 0; i < 28; i++) {
    float a = ((float(i) + j) / 28. - .5) * uArc, c = cos(a), s = sin(a);
    vec3 h = uH * vec3(c * q.x - s * q.y, s * q.x + c * q.y, 1.);
    vec2 t = h.xy / h.z * uView * vec2(.5, -.5) + .5;
    oCol += texture(uA, t); oGlow += texture(uB, t);
  }
  oCol /= 28.; oGlow /= 28.;
  float d = length(q.xy) - 1.6, k = uTrail * (exp(-d * d / .00035) + .4 * exp(-d * d / .006) * step(d, 0.)) * .85;
  vec3 e = vec3(1., .47, .13) * k;
  oCol = vec4(oCol.rgb * (1. - k) + e, max(oCol.a, k)); oGlow.rgb += e * .55;
}`,
  blurF: `
in vec2 uv; uniform sampler2D uA; uniform vec2 uStep; out vec4 o;
void main(){ o = texture(uA, uv) * .227; o += (texture(uA, uv + uStep * 1.385) + texture(uA, uv - uStep * 1.385)) * .3162; o += (texture(uA, uv + uStep * 3.231) + texture(uA, uv - uStep * 3.231)) * .0703; }`,
  lastF: `
in vec2 uv; uniform sampler2D uA; uniform sampler2D uB; uniform sampler2D uC; out vec4 o;
void main(){
  vec4 c = texture(uA, uv); vec3 b = texture(uB, uv).rgb, w = texture(uC, uv).rgb;
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) / 255.;
  vec3 g = b * b * 1.15 + w * w * 1.5;
  o = vec4(c.rgb + g * (1. - c.rgb * .6) + n * step(.002, g.r), c.a);
}`,
};

/* One rig's drawing side: buffers, targets and the passes. */
class RigGL {
  static context(cv) {
    const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    if (!gl) throw new Error('no webgl2');
    return gl;
  }
  constructor(cv) {
    const gl = this.gl = RigGL.context(this.cv = cv);
    // The five programs compile off the main thread where the browser allows it. Nothing is asked of one
    // until it is done, because asking is what makes the whole page wait.
    const par = gl.getExtension('KHR_parallel_shader_compile'), progs = {};
    [['shadow', GLSL.move + GLSL.shadowV, GLSL.shadowF], ['scene', GLSL.move + GLSL.sceneV, GLSL.sceneF], ['spin', GLSL.fullV, GLSL.spinF], ['blur', GLSL.fullV, GLSL.blurF], ['last', GLSL.fullV, GLSL.lastF]].forEach(([name, v, f]) => {
      const p = progs[name] = gl.createProgram();
      [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(s => { const o = gl.createShader(s[0]); gl.shaderSource(o, GLSL.head + s[1]); gl.compileShader(o); gl.attachShader(p, o); });
      gl.linkProgram(p);
    });
    this.ready = until(() => !par || gl.isContextLost() || Object.values(progs).every(p => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR))).then(() => Object.entries(progs).forEach(([name, p]) => {
      if (gl.isContextLost()) return;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
      this[name] = { p, u };
    }));
    this.vao = data => {
      const v = gl.createVertexArray(), b = gl.createBuffer();
      gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, data.length ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
      [[3, 0], [3, 3], [4, 6], [2, 10]].forEach((a, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[0], gl.FLOAT, false, STRIDE * 4, a[1] * 4); });
      return { v, b };
    };
    this.body = this.vao(new Float32Array(0));
    this.none = gl.createVertexArray();
    // Shadow map.
    this.shTex = gl.createTexture(); this.shFb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, this.shTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(q => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0);
    this.hiTex = gl.createTexture(); this.hiFb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, this.hiTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
    [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(q => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hiFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.hiTex, 0);
    this.ink = gl.createTexture();
  }
  /* The machine's own geometry, which never changes, and the letters in whatever font is in by now. */
  load(data, strip) { this.fixed = this.vao(data); this.static = data.length / STRIDE; this.letters(strip); }
  dead() { return this.gl.isContextLost(); }
  /* Settles when the card has finished everything sent so far. */
  idle() {
    const gl = this.gl, mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return new Promise(setTimeout).then(() => until(() => gl.isContextLost() || gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.SIGNALED));
  }
  /* The letters, as a strip the pads read from. */
  letters(strip) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.ink);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, strip);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  size(w, h) {
    if (this.w === w && this.h === h) return;
    const gl = this.gl;
    this.w = this.cv.width = w; this.h = this.cv.height = h;
    (this.trash || []).forEach(f => f());
    this.trash = [];
    const target = (tw, th, n) => {
      const fb = gl.createFramebuffer(), tex = [];
      for (let i = 0; i < n; i++) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(q => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]));
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
        tex.push(t);
      }
      if (n > 1) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      this.trash.push(() => { tex.forEach(t => gl.deleteTexture(t)); gl.deleteFramebuffer(fb); });
      return { fb, tex, w: tw, h: th };
    };
    const ms = gl.createFramebuffer(), rb = [0, 1, 2].map(() => gl.createRenderbuffer()), n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    rb.forEach((r, i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, i < 2 ? gl.RGBA8 : gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i < 2 ? gl.COLOR_ATTACHMENT0 + i : gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r);
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    this.trash.push(() => { rb.forEach(r => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(ms); });
    this.ms = ms;
    this.flat = [target(w, h, 1), target(w, h, 1)];
    this.whirl = target(w, h, 2);
    const q = d => [Math.max(1, Math.ceil(w / d)), Math.max(1, Math.ceil(h / d))];
    this.near = [target(...q(4), 1), target(...q(4), 1)];
    this.wide = [target(...q(16), 1), target(...q(16), 1)];
  }
  bind(tex) { const gl = this.gl; tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); }
  pass(prog, to, tex) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null);
    gl.viewport(0, 0, to ? to.w : this.w, to ? to.h : this.h);
    gl.useProgram(prog.p);
    this.bind(tex);
    ['uA', 'uB', 'uC'].forEach((n, i) => { if (prog.u[n]) gl.uniform1i(prog.u[n], i); });
  }
  draw(f) {
    const gl = this.gl;
    const parts = () => {
      [[this.fixed, this.static], [this.body, f.body.length / STRIDE]].forEach(b => { gl.bindVertexArray(b[0].v); gl.drawArrays(gl.TRIANGLES, 0, b[1]); });
    };
    const common = p => { gl.useProgram(p.p); gl.uniform4fv(p.u.uGroup, f.groups); gl.uniform2f(p.u.uGear, Math.cos(f.gear), Math.sin(f.gear)); gl.uniform2f(p.u.uOpen, Math.cos(f.open), Math.sin(f.open)); gl.uniformMatrix3fv(p.u.uS, false, f.S); gl.uniform1fv(p.u.uWheel, f.wheels); };
    if (this.sent !== f.body) { gl.bindBuffer(gl.ARRAY_BUFFER, this.body.b); gl.bufferData(gl.ARRAY_BUFFER, this.sent = f.body, gl.DYNAMIC_DRAW); }
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb);
    gl.viewport(0, 0, 2048, 2048);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    common(this.shadow);
    parts();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hiFb);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(this.shadow.u.uS, false, [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    parts();

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms);
    gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const s = this.scene.u;
    common(this.scene);
    this.bind([this.shTex, this.ink, this.hiTex]);
    gl.uniform1i(s.uShadow, 0); gl.uniform1i(s.uLetters, 1); gl.uniform1i(s.uHigh, 2);
    gl.uniformMatrix3fv(s.uR, false, f.R);
    gl.uniform3fv(s.uL, f.L); gl.uniform2f(s.uPtr, f.ptr[0], f.ptr[1]); gl.uniform2f(s.uRoll, Math.cos(f.roll), Math.sin(f.roll));
    gl.uniform1f(s.uHeat, f.heat); gl.uniform1f(s.uDim, f.dim); gl.uniform1fv(s.uChip, f.chip);
    gl.uniform1fv(s.uGlow, f.glow); gl.uniform3fv(s.uTint, f.tint); gl.uniform4fv(s.uPts, f.pts); gl.uniform2fv(s.uView, f.view);
    parts();
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.none);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms);
    this.flat.forEach((t, i) => {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fb);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    });
    let col = this.flat[0].tex[0], glow = this.flat[1].tex[0];
    const full = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (Math.abs(f.arc) > 0.012) {
      this.pass(this.spin, this.whirl, [col, glow]);
      gl.uniformMatrix3fv(this.spin.u.uH, false, f.H); gl.uniformMatrix3fv(this.spin.u.uHi, false, f.Hi);
      gl.uniform2fv(this.spin.u.uView, f.view); gl.uniform1f(this.spin.u.uArc, f.arc); gl.uniform1f(this.spin.u.uTrail, Math.min(1, f.fan) * Math.min(1, Math.abs(f.arc) * 2.5));
      full();
      [col, glow] = this.whirl.tex;
    }
    const soft = (from, pair, spread) => [[from, pair[1], 1, 0], [pair[1].tex[0], pair[0], 0, 1], [pair[0].tex[0], pair[1], spread, 0], [pair[1].tex[0], pair[0], 0, spread]].forEach(q => {
      this.pass(this.blur, q[1], [q[0]]);
      gl.uniform2f(this.blur.u.uStep, q[2] / q[1].w, q[3] / q[1].h);
      full();
    });
    soft(glow, this.near, 1.6);
    soft(this.near[0].tex[0], this.wide, 1.8);
    this.pass(this.last, null, [col, this.near[0].tex[0], this.wide[0].tex[0]]);
    full();
  }
}

/* The letters drawn on the page, which is where the font is. */
function inkStrip() {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  c.width = 1536; c.height = 256;
  g.font = '800 178px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  SOCKETS.forEach((k, i) => g.fillText(k.toUpperCase(), i * 256 + 128, 192));
  return g.getImageData(0, 0, c.width, c.height);
}

/* The same drawing side in a worker. Firefox cannot compile a shader in the background, so on the page every
   machine froze it for about a second (2026-12-23). In a worker the wait is the worker's.
   It answers to the same calls as RigGL. One frame is on its way at a time, and only the newest one waits.
   One worker for all three was tried: it has to copy every picture back, 14 ms each, and halves the frame rate. */
class RigFar {
  constructor(cv, rig) {
    const w = this.worker = new Worker(RIG_SRC);
    this.busy = this.late = this.gone = false; this.next = this.sent = null;
    this.ready = new Promise((ok, no) => {
      w.onerror = () => no(new Error('no worker'));
      w.onmessage = e => {
        const [what, why] = e.data;
        if (what === 'up') { const o = cv.transferControlToOffscreen(); w.postMessage(['open', o], [o]); }
        else if (what === 'ready') ok();
        else if (what === 'failed') no(new Error(why));
        else if (what === 'idle') this.rest();
        else if (what === 'drawn') { this.busy = false; if (this.next) { const f = this.next; this.next = null; this.send(f); } }
        else if (what === 'lost') this.gone = rig.lost = true;
        else if (what === 'restored') { this.end(); rig.again(); }
      };
    });
  }
  end() { this.worker.terminate(); }
  dead() { return this.gone; }
  load(data, strip) { this.worker.postMessage(['load', data, strip]); }
  letters(strip) { this.worker.postMessage(['letters', strip]); }
  idle() { return new Promise(go => { this.rest = go; this.worker.postMessage(['idle']); }); }
  size(w, h) { this.wh = [w, h]; }
  draw(f) {
    this.late = this.busy && performance.now() - this.at > 26;
    if (this.busy) this.next = f; else this.send(f);
  }
  send(f) {
    this.busy = true;
    this.at = performance.now();
    // The plate is only sent when it has changed.
    const body = f.body === this.sent ? null : f.body;
    this.sent = f.body;
    this.worker.postMessage(['draw', Object.assign({}, f, { body, wh: this.wh })]);
  }
}
if (typeof document === 'undefined') {
  let g = null, body = null, before = null;
  onmessage = async e => {
    const [what, a, b] = e.data;
    if (what === 'open') {
      try {
        g = new RigGL(a);
        a.addEventListener('webglcontextlost', q => { q.preventDefault(); postMessage(['lost']); });
        a.addEventListener('webglcontextrestored', () => postMessage(['restored']));
        await g.ready;
        postMessage(['ready']);
      } catch (err) { postMessage(['failed', err.message]); }
    } else if (what === 'draw') {
      if (a.body) body = a.body;
      a.body = body;
      // Answers once the frame before this one is really finished, or frames pile up behind the card.
      if (!g.dead()) { const last = before; g.size(...a.wh); g.draw(a); before = g.idle(); await last; }
      postMessage(['drawn']);
    } else if (what === 'idle') { await g.idle(); postMessage(['idle']); }
    else g[what](a, b);
  };
  postMessage(['up']);
}

/* ------------------------------------------------------------------ the rig */

/* opts: scores, keys, tilt and base (radians off square), handles (its points are for dragging),
   dim (how bright the metal is, for a rig that sits behind words) */
class Rig {
  static all = [];
  static making = 0;
  /* Firefox is the browser with no background compile. Opening a context just to ask costs it 200 ms, so its
     own CSS prefix answers. */
  static far = typeof document !== 'undefined' && CSS.supports('-moz-appearance', 'none') && !!RIG_SRC && !!HTMLCanvasElement.prototype.transferControlToOffscreen;

  constructor(host, opts) {
    this.host = host;
    this.opts = opts;
    this.keys = opts.keys || GAME_AXES;
    this.dirs = SOCKET_DIR;
    this.want = Object.assign({}, opts.scores);
    this.seated = 0;
    this.at = {}; this.vel = {};
    this.glow = {};
    this.keys.forEach(k => { this.at[k] = this.want[k]; this.vel[k] = 0; this.glow[k] = 0; });
    this.yaw = this.pitch = this.roll = this.rollTo = 0;
    this.gear = this.gearTo = 0; this.gearV = 0; this.rollV = this.trail = 0; this.open = this.openV = this.flick = this.back = 0; this.click = 9; this.time = 0; this.train = 0;
    this.clock = ANIMATE ? 0 : 9; this.kick = 0;
    this.spin = 0; this.wind = 0; this.hand = 0; this.gripped = false; this.since = 9; this.sparks = [];
    this.was = null; this.arc = 0; this.scale = 1; this.slow = 0;
    this.hot = null;
    this.live = false;
    this.gl = this.flat = null;
    this.sheet();
    this.aim(1);
    this.size();
    new ResizeObserver(() => { this.size(); this.draw(); }).observe(host);
    document.fonts.load('800 92px Archivo').then(() => { if (this.gl) this.gl.letters(inkStrip()); this.draw(); });
    // Only spends time while on screen.
    new IntersectionObserver(es => {
      this.live = es[es.length - 1].isIntersecting;
      if (this.live && ANIMATE) runJob(this.job);
      else if (ANIMATE) this.settle();
    }, { rootMargin: '80px' }).observe(host);
    this.job = (dt, now) => this.step(dt, now);
    host._rig = this;
    this.draw();
    Rig.all.push(this);
    this.wake();
  }

  /* A clean canvas. A worker keeps the one it is given, so a new start needs a new one. */
  sheet() {
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    cv.className = 'rig-cv';
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (cv === this.cv) this.lost = true; });
    cv.addEventListener('webglcontextrestored', () => { if (cv === this.cv) { this.gl = null; this.wake(); } });
    if (this.cv) this.cv.remove();
    this.cv = cv;
  }
  again() { this.gl = null; this.sheet(); this.wake(); }

  /* The drawing side: on the page where the browser compiles in the background, in a worker where it does not,
     and on the page after all if the worker will not start (a page opened straight from disk). */
  async side() {
    if (Rig.far) {
      let far;
      try { far = new RigFar(this.cv, this); await far.ready; return far; } catch (e) {
        if (far) far.end();
        if (far && e.message !== 'no worker') throw e;
        Rig.far = false;
        this.sheet();
      }
    }
    const gl = new RigGL(this.cv);
    await gl.ready;
    return gl;
  }

  /* Gets the drawing side ready: after the page has painted, one machine at a time, never holding a frame.
     The geometry is built first, in slices: on a reload the card is still clearing away the page before, and
     a context asked for then holds everything up until it has. Until the machine is up its space stays
     empty, and its own arrival starts from the beginning when it is. One that is off screen also waits for
     a quiet moment, and the next waits until the card has finished with this one. */
  async wake() {
    if (Rig.far) await this.near();
    Rig.line = (Rig.line || PAINTED).then(async () => {
      if (this.flat || this.gl) return;
      Rig.making++;
      try {
        if (Rig.none || !window.WebGL2RenderingContext) throw new Error('no webgl2');
        const box = this.host.getBoundingClientRect();
        if ((box.bottom < 0 || box.top > innerHeight) && window.requestIdleCallback) await new Promise(go => requestIdleCallback(go, { timeout: 600 }));
        this.model = await (MODELS[this.keys] || (MODELS[this.keys] = sliced(buildRig(this.keys))));
        const gl = await this.side();
        if (gl.dead()) return;
        gl.load(this.model.data, inkStrip());
        await new Promise(setTimeout);   // a breath between the big steps, so each fits inside a frame or two
        this.gl = gl; this.lost = false;
        this.host.append(this.cv);
        this.size();
        this.draw();
        await gl.idle();
        this.up = true;
      } catch (e) {
        // No 3D here: a picture of the machine stands in, for every one still waiting.
        if (e.message !== 'no webgl2') console.error(e);
        Rig.none = true;
        document.documentElement.classList.add('no-3d');
        Rig.all.forEach(r => { if (!r.gl && !r.flat) r.still(); });
      } finally { Rig.making--; }
    });
  }
  /* In Firefox every machine shares one drawing queue, so making the next one stalls the one on screen. There a
     machine off screen waits until the page moves and it is within a screen of being seen. */
  near() {
    return new Promise(go => {
      const look = () => {
        const b = this.host.getBoundingClientRect(), room = scrollY > 8 ? innerHeight : 0;
        if (b.bottom < -room || b.top > innerHeight + room) return;
        removeEventListener('scroll', look); removeEventListener('resize', look);
        go();
      };
      addEventListener('scroll', look, { passive: true }); addEventListener('resize', look);
      look();
    });
  }

  size() {
    const r = this.host.getBoundingClientRect();
    this.w = r.width; this.h = r.height;
    this.fit();
    if (!r.width || !this.gl) return;
    // Never under 1.5, or the thin bright edges crawl as it tilts.
    const d = Math.min(Math.max(devicePixelRatio || 1, 1.5), 2, 1700 / Math.max(r.width, r.height)) * this.scale;
    this.gl.size(Math.round(r.width * d), Math.round(r.height * d));
  }

  /* The view pulls back as the blades open, so the points never leave the frame. */
  fit() { this.unit = Math.min(this.w, this.h) / 2 / ((this.opts.fit || 2.04) + 0.7 * this.back); }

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
    if (slam) { this.kick = 1; this.flick = 0.22; this.gearTo += Math.PI / 3; this.click = 9; }
    if (this.live) runJob(this.job);
  }

  /* Rolls an axis round to face right and lights its arm. */
  face(k) {
    this.hot = k;
    let d = (-Math.atan2(this.dirs[k][1], this.dirs[k][0]) - this.rollTo) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    this.rollTo += d;
    this.click = 9;
    if (!ANIMATE) { this.roll = this.rollTo; this.glow = { h: 0, u: 0, n: 0, t: 0 }; this.glow[k] = 1; this.draw(); }
  }

  /* Let it rip. It winds back, lets go, wobbles wider as it slows, and locks square.
     turns is signed: a flick sets how many and which way. */
  rip(turns) {
    if (!ANIMATE || MOTION.paused || this.spin || this.flat) return;
    this.turns = typeof turns === 'number' ? turns : 5;
    this.lasts = 1.7 + Math.abs(this.turns) * 0.24;
    this.from = this.hand;
    this.wind = typeof turns === 'number' ? 0 : 0.24;
    this.spin = 0.0001;
    this.kick = 0.6;
    if (this.live) runJob(this.job);
  }

  /* Off screen nothing runs, so finish whatever was under way or it comes back frozen halfway. */
  settle() {
    this.spin = this.wind = this.hand = this.kick = this.flick = 0;
    this.open = this.openV = this.back = this.rollV = this.trail = 0;
    this.roll = this.rollTo;
    this.sparks = [];
    this.fit();
  }

  /* Hold it and throw it. A click with no movement spins it too, unless tap is false. */
  grab(area, inside, tap = true) {
    let on = null;
    const angle = e => { const r = this.host.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    area.addEventListener('pointerdown', e => {
      if (e.button || !ANIMATE || MOTION.paused || this.spin || e.target.closest('a, button') || !inside(e)) return;
      on = { id: e.pointerId, a: angle(e), t: e.timeStamp, v: 0, x: e.clientX, y: e.clientY, moved: false };
    });
    // A release can go missing (let go outside the window), and nobody scrolls and holds: both let go.
    const release = () => { if (on) { on = null; this.gripped = false; area.classList.remove('gripping'); } };
    addEventListener('wheel', release, { passive: true });
    addEventListener('blur', release);
    addEventListener('pointermove', e => {
      if (!on || e.pointerId !== on.id) return;
      if (!e.buttons) { release(); return; }
      if (!on.moved && Math.hypot(e.clientX - on.x, e.clientY - on.y) < 7) return;
      if (!on.moved) { on.moved = this.gripped = true; on.a = angle(e); on.t = e.timeStamp; area.classList.add('gripping'); getSelection().removeAllRanges(); }
      const a = angle(e), d = Math.atan2(Math.sin(a - on.a), Math.cos(a - on.a)), dt = Math.max(1, e.timeStamp - on.t) / 1000;
      this.hand += d;
      on.v = mix(on.v, d / dt, Math.min(1, dt * 25));
      on.a = a; on.t = e.timeStamp;
    }, { passive: true });
    const drop = e => {
      if (!on || e.pointerId !== on.id) return;
      const v = e.timeStamp - on.t > 90 ? 0 : on.v, was = on;
      on = null;
      this.gripped = false;
      area.classList.remove('gripping');
      if (!was.moved) { if (tap && e.type === 'pointerup') this.rip(); return; }
      this.hand = Math.atan2(Math.sin(this.hand), Math.cos(this.hand));
      if (Math.abs(v) > 2.5 && e.type === 'pointerup') this.rip(Math.sign(v) * Math.min(9, Math.max(1, Math.round(Math.abs(v) * 0.36))));
    };
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
  }

  step(dt) {
    if (!this.live) return false;
    const f = r => 1 - Math.pow(r, dt);
    // A machine that cannot keep up gets fewer pixels, not fewer frames.
    this.slow = this.gl && !Rig.making && (dt > 0.026 || this.gl.late) ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow > 45 && this.scale > 0.5) { this.scale *= 0.75; this.slow = 0; this.size(); }
    // The arrival waits for the drawing side, so it is seen from its first frame.
    if (this.up) this.clock += dt;
    this.since += dt;
    if (!MOTION.paused) { this.time += dt; this.click -= dt; }
    // The blades move on by one side now and then, never while the machine itself is turning.
    if (this.click < 0 && !this.spin && Math.abs(this.rollV) < 0.05) { this.gearTo += Math.PI / 3; this.click = 11; }
    this.gearV += ((this.gearTo - this.gear) * 30 - this.gearV * 11) * dt;
    this.gear += this.gearV * dt;
    // The wheels idle slowly, and a changing score drives them.
    let push = this.kick * 3;
    this.keys.forEach(k => { push += this.vel[k] * 0.12; });
    this.train += dt * (push + (MOTION.paused ? 0 : 0.5));
    if (this.wind > 0) this.wind -= dt;
    else if (this.spin) {
      this.spin += dt / this.lasts;
      if (this.spin >= 1) { this.spin = 0; this.hand = 0; this.kick = 0.8; this.since = 0; this.strike(); }
    } else if (!this.gripped) this.hand *= Math.pow(0.002, dt);
    // The blades: they lift a little with any turn. On a spin they are held in while it winds back, thrown out as it lets go, snapped home before it locks.
    this.flick = Math.max(0, this.flick - dt);
    const out = this.spin ? (this.wind <= 0 && this.spin < 0.74 ? 1 : 0) : Math.max(this.flick ? 0.5 : 0, Math.min(0.35, Math.abs(this.rollV) * 0.18));
    this.openV += ((out - this.open) * 210 - this.openV * 20) * dt;
    this.open = Math.max(0, this.open + this.openV * dt);
    // Pulls back with the blades and eases in after them, so a closing point is never cut off.
    this.back = Math.max(this.open * this.open, this.back * Math.pow(0.02, dt));
    this.fit();
    this.sparks = this.sparks.filter(s => { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.pow(0.03, dt); s.vy *= Math.pow(0.03, dt); return s.t < s.life; });
    this.kick = Math.max(0, this.kick - dt * 1.7);
    // Eases in as well as out, so a turn never starts with a jerk.
    this.rollV += ((this.rollTo - this.roll) * 26 - this.rollV * 10.2) * dt;
    this.roll += this.rollV * dt;
    // The blades are heavy: they trail a turn by a few degrees and catch up, and never run backwards.
    this.trail += (this.rollV - this.trail * 15) * dt;
    this.aim(f(0.03));
    this.keys.forEach(k => {
      // A stiff spring, so a new score lands with a small overshoot.
      this.vel[k] += ((this.want[k] - this.at[k]) * 190 - this.vel[k] * 17) * dt;
      this.at[k] += this.vel[k] * dt;
      // Comes to a dead stop, so a machine at rest has nothing to rebuild.
      if (Math.abs(this.want[k] - this.at[k]) < 1e-4 && Math.abs(this.vel[k]) < 1e-3) { this.at[k] = this.want[k]; this.vel[k] = 0; }
      this.glow[k] += ((this.hot === k ? 1 : 0) - this.glow[k]) * f(0.002);
    });
    this.draw(dt);
  }

  /* Sparks off the rim as it locks: few, small, and gone in half a second. */
  strike() {
    const way = Math.sign(this.turns);
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * TAU, v = 1.2 + Math.random() * 2.6, lean = way * (0.9 + Math.random() * 0.5);
      this.sparks.push({ x: Math.cos(a) * 1.5, y: Math.sin(a) * 1.5, vx: Math.cos(a + lean) * v, vy: Math.sin(a + lean) * v, t: 0, life: 0.2 + Math.random() * 0.35 });
    }
  }

  /* Rig space to the page. */
  place(x, y, z) {
    const R = this.R, X = R[0] * x + R[3] * y + R[6] * z, Y = R[1] * x + R[4] * y + R[7] * z, Z = R[2] * x + R[5] * y + R[8] * z, s = CAM / (CAM - Z);
    return [this.w / 2 + X * s * this.unit, this.h / 2 + Y * s * this.unit, X, Y, Z, s];
  }

  /* A point: a glass lamp in a stepped steel bezel, held by three claws, on a carriage that rides its rail. */
  knob(i, s) {
    const id = i + ':' + s, all = this.knobs || (this.knobs = {});
    if (all[id]) return all[id];
    const m = new Mesh(), [x, y] = this.dirs[SOCKETS[i]], a = Math.atan2(y, x), lathe = (path, n, tone) => m.sweep(path.map(p => [0, 0, p[0], p[1] * s]), n, { group: 0, tone });
    m.plate(turn(soft(box(s * 1.2, s * 1.2 + 0.075, -0.026, 0.026), 0.008), a), -0.085, -0.035, 0.007, { group: 0, tone: T.gun });
    lathe([[-0.04, 1.62], [0.074, 1.62], [0.082, 1.52], [0.088, 1.52], [0.088, 1.36], [0.104, 1.34], [0.11, 1.26], [0.11, 1.12], [0.092, 1.04]], 28, T.steel);
    lathe([[0.092, 1.1], [0.092, 0.9]], 28, T.deep);
    lathe(Array.from({ length: 7 }, (_, q) => { const t = q / 6 * Math.PI / 2; return [0.09 + Math.sin(t) * s * 0.62, Math.cos(t)]; }), 24, T.point);
    [0, 1, 2].forEach(q => m.plate(turn(soft([[s * 0.86, -s * 0.13], [s * 1.5, -s * 0.24], [s * 1.5, s * 0.24], [s * 0.86, s * 0.13]], s * 0.08), a + q * TAU / 3 + Math.PI / 3), 0.085, 0.112 + s * 0.22, 0.008, { group: 0, tone: T.gun }));
    return all[id] = new Float32Array(m.v);
  }

  /* What changes with the score: the white plate, its points, and any sparks in the air. */
  body(grow) {
    const key = this.sparks.length ? '' : [grow, this.held].concat(this.keys.map(k => this.at[k])).join();
    if (key && this.made && this.made.key === key) return this.made;
    // An axis with no chip has no score, so the plate only just wraps the hub on that side.
    const m = new Mesh(), N = 6, o = { group: 0, tone: T.white }, has = k => this.keys.includes(k);
    const r = SOCKETS.map(k => (has(k) ? Math.max(0.03, this.at[k] / 10) : 0.13) * grow);
    const tip = r.map((v, i) => this.dirs[SOCKETS[i]].map(d => d * v)), lip = r.map((v, i) => this.dirs[SOCKETS[i]].map(d => d * Math.max(0.01, v - 0.035)));
    const nrm = edges(tip), tri = (a, b, c, n, e) => [a, b, c].forEach((p, i) => m.put(p, n[i] || n[0], o, 0, 0, e));
    // A dark tray under it, so the white has an edge to sit in.
    m.plate(inset(tip, nrm, -0.017), -0.03, 0.022, 0.008, { group: 0, tone: T.gun });
    // The shell steps up once on the way to the hub, with a dark joint between the two layers.
    const quad = (a, b, c, d, n, e, tone) => { o.tone = tone; tri(a, b, c, [n], e); tri(a, c, d, [n], e); o.tone = T.white; };
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, a = lip[i].concat(0.1), b = lip[j].concat(0.1), at = (p, f, up) => [p[0] * f, p[1] * f, 0.27 - 0.17 * f + up];
      const u = [a[0], a[1], a[2] - 0.27], v = [b[0], b[1], b[2] - 0.27];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) * Math.sign(n[2]) || 1;
      n = n.map(q => q / l);
      const s = nrm[i], A = tip[i].concat(0.07), B = tip[j].concat(0.07), A0 = tip[i].concat(-0.01), B0 = tip[j].concat(-0.01), w = [s[0] * 0.75, s[1] * 0.75, 0.66], side = [s[0], s[1], 0];
      quad(at(a, 0.6, 0), at(b, 0.6, 0), b, a, n, 0, T.white);
      quad(at(a, 0.572, -0.012), at(b, 0.572, -0.012), at(b, 0.6, -0.012), at(a, 0.6, -0.012), n, 0, T.deep);
      quad(at(a, 0.6, -0.012), at(b, 0.6, -0.012), at(b, 0.6, 0), at(a, 0.6, 0), side, 0, T.deep);
      quad(at(a, 0.572, -0.012), at(b, 0.572, -0.012), at(b, 0.572, 0.012), at(a, 0.572, 0.012), side, 0, T.white);
      quad(at(a, 0.55, 0.02), at(b, 0.55, 0.02), at(b, 0.572, 0.012), at(a, 0.572, 0.012), w, 1, T.white);
      tri([0, 0, 0.29], at(a, 0.55, 0.02), at(b, 0.55, 0.02), [n], 0);
      tri(a, b, B, [n, n, w], 1); tri(a, B, A, [n, w, w], 1);
      tri(A, B, B0, [side], 0); tri(A, B0, A0, [side], 0);
    }
    // The hub cap: a turned steel ring round a dark well.
    const k = grow * 0.74, cap = (path, tone) => m.sweep(path.map(p => [0, 0, p[0], p[1] * k]), 28, { group: 0, tone });
    cap([[0.2, 0.082], [0.292, 0.082], [0.3, 0.075], [0.3, 0.058], [0.282, 0.054]], T.steel);
    cap([[0.282, 0.056], [0.282, 0.03]], T.deep); cap([[0.28, 0.034], [0.296, 0.031], [0.302, 0.02], [0.302, 0]], T.steel);
    const lamps = [], knobs = [];
    SOCKETS.forEach((k, i) => {
      if (!has(k)) return;
      knobs.push([this.knob(i, this.held === k ? 0.1 : this.opts.handles ? 0.078 : 0.04), tip[i]]);
      lamps.push(tip[i][0], tip[i][1], 0.19, grow);
    });
    while (lamps.length < 24) lamps.push(0, 0, 0, 0);
    this.sparks.forEach(s => {
      const l = Math.hypot(s.vx, s.vy) || 1, x = s.vx / l, y = s.vy / l, k = 0.05 * l * 0.6 + 0.02, w = 0.007;
      const q = [[s.x + x * k, s.y + y * k], [s.x - y * w, s.y + x * w], [s.x - x * k, s.y - y * k], [s.x + y * w, s.y - x * w]];
      [0, 1, 2, 0, 2, 3].forEach(i => m.put([q[i][0], q[i][1], 0.12], [0, 0, 1], { group: 0, tone: T.spark }, 1 - s.t / s.life, 0));
    });
    // Each point is a ready-made piece, copied in and moved to its corner.
    const data = new Float32Array(m.v.length + knobs.reduce((n, q) => n + q[0].length, 0));
    data.set(m.v);
    let at = m.v.length;
    knobs.forEach(([made, p]) => {
      data.set(made, at);
      for (const end = at + made.length; at < end; at += STRIDE) { data[at] += p[0]; data[at + 1] += p[1]; }
    });
    return this.made = { key, data, lamps };
  }

  draw(dt) {
    if (!this.w) return;
    // The throw: ease is how much of it is done, and the wobble widens until it locks.
    const s = this.spin, ease = 1 - Math.pow(1 - s, 2.3);
    let extra = this.hand;
    if (s) {
      const back = this.wind > 0 ? Math.sin((1 - this.wind / 0.24) * Math.PI / 2) : 1, hold = this.from - (this.from ? 0 : 0.42 * back);
      extra = hold + (this.turns * TAU - hold) * ease;
    }
    const wob = s ? 0.85 * Math.pow(s, 2.6) * Math.sqrt(1 - s) : 0, ring = Math.exp(-this.since * 9);
    const yaw = this.yaw + Math.cos(s * 44) * wob * 0.8, pitch = this.pitch + Math.sin(s * 44) * wob * 0.8 + ring * Math.sin(this.since * 34) * 0.07;
    const roll = this.roll + extra + ring * Math.sin(this.since * 40) * 0.05 * Math.sign(this.turns || 1);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    this.cr = cr; this.sr = sr;
    // Columns: where the rig's own x, y and z point once it is rolled and tilted.
    const col = (X, Y, Z) => { const z = -X * sy + Z * cy; return [X * cy + Z * sy, Y * cp - z * sp, Y * sp + z * cp]; };
    this.R = [].concat(col(cr, sr, 0), col(-sr, cr, 0), col(0, 0, 1));
    if (this.flat) { this.plate(); return; }
    if (!this.gl || this.lost) return;
    // Blur is the turn made while a slow shutter would be open.
    if (dt) this.arc = this.was === null ? 0 : Math.max(-1.1, Math.min(1.1, (roll - this.was) / dt * 0.03));
    else this.arc = 0;
    this.was = roll;

    let L = [PTR.x * 1.1, PTR.y * 1.1 - 0.35, 0.95];
    const ll = Math.hypot(...L); L = L.map(q => q / ll);
    const ul = Math.hypot(L[2], L[0]), U = [L[2] / ul, 0, -L[0] / ul], W = [L[1] * U[2] - L[2] * U[1], L[2] * U[0] - L[0] * U[2], L[0] * U[1] - L[1] * U[0]];
    const S = [];
    for (let c = 0; c < 3; c++) [U, W, L].forEach(a => S.push(a[0] * this.R[c * 3] + a[1] * this.R[c * 3 + 1] + a[2] * this.R[c * 3 + 2]));

    const kick = Math.sin(this.kick * Math.PI) * 0.2, G = new Float32Array(GROUPS * 4);
    const wheels = meshed(this.train);
    const chip = [0, 0, 0, 0, 0, 0];
    this.model.groups.forEach((g, i) => {
      if (g.chip === undefined) return;
      // Falls faster and faster, then stops dead in the socket.
      const t = clamp01((this.clock - g.delay) / 0.3);
      chip[g.chip] = t < 1 ? 0 : outExpo(clamp01((this.clock - g.delay - 0.3) / 0.35));
      G[i * 4 + 2] = (1 - t * t) * 1.5 + kick * 0.9 + (this.glow[SOCKETS[g.chip]] || 0) * 0.05;
      G[i * 4 + 3] = t;
    });
    this.model.groups.forEach((g, i) => {
      if (g.chip !== undefined) return;
      const come = outExpo(clamp01((this.clock - g.delay) / 0.75)), push = (1 - come) * 1.5;
      // The armour breathes a little at rest and jumps open on a slam or when its axis is lit.
      const gap = g.slip ? 0.006 + 0.006 * Math.sin(this.time * 1.1 + g.beat) + kick * 0.3 + (g.axis === undefined ? 0 : (this.glow[SOCKETS[g.axis]] || 0) * 0.045 + (1 - chip[g.axis]) * 0.035) : 0;
      G[i * 4] = g.out[0] * push + (gap ? g.slip[0] * gap : 0);
      G[i * 4 + 1] = g.out[1] * push + (gap ? g.slip[1] * gap : 0);
      G[i * 4 + 2] = come > 0 ? (1 - come) * 0.9 + kick * (g.gear ? 0.15 : g.slip ? 0.5 : 0) : 0;
      G[i * 4 + 3] = come * (g.gear ? -1 : 1);
    });
    // The outer edge rests square with the housing and clicks round one side at a time.
    const body = this.body(outExpo(clamp01((this.clock - 0.75) / 0.8)));
    const z = 0.06, H = [cy, sy * sp, sy * cp / CAM, 0, cp, -sp / CAM, z * sy, -z * cy * sp, 1 - z * cy * cp / CAM];
    const tint = [], glow = [];
    for (let i = 0; i < 6; i++) { const k = SOCKETS[i]; glow.push(this.glow[k] || 0); RIG_TINT[k].forEach(v => tint.push(Math.pow(v / 255, 2.2))); }
    this.gl.draw({
      groups: G, gear: this.gear - this.trail, open: -this.open * SWING, R: this.R, S, L, roll, body: body.data, pts: body.lamps, glow, chip, wheels, tint, H, Hi: invert(H), arc: this.arc,
      ptr: [PTR.x, PTR.y], dim: this.opts.dim || 1, fan: this.open,
      heat: outExpo(clamp01((this.clock - 0.85) / 0.9)) * (1 + 0.35 * this.kick),
      view: [this.unit * 2 / this.w, this.unit * 2 / this.h],
    });
  }

  /* Where 3D will not run: a picture of the real machine (tools/make-stills.cjs) with the score drawn over it. */
  still() {
    this.flat = document.createElement('div');
    this.flat.className = 'rig-flat';
    this.flat.innerHTML = '<img alt="" src="assets/still-' + this.host.id + '.webp"><svg aria-hidden="true" focusable="false"></svg>';
    this.host.append(this.flat);
    this.draw();
  }
  /* The white plate as the picture's camera would see it: six facets, each lit by the way it faces. */
  plate() {
    const [yaw, pitch] = this.opts.base || [0, 0], cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const turned = (X, Y, Z) => { const z = -X * sy + Z * cy; return [X * cy + Z * sy, Y * cp - z * sp, Y * sp + z * cp]; };
    this.R = [].concat(turned(1, 0, 0), turned(0, 1, 0), turned(0, 0, 1));
    this.back = 0; this.fit();
    const key = [this.w, this.h, this.held, this.hot].concat(this.keys.map(k => this.at[k].toFixed(2))).join();
    if (this.pose === key) return;
    this.pose = key;
    const put = (x, y, z) => this.place(x, y, z).slice(0, 2).map(v => v.toFixed(1)).join(' '), poly = (pts, fill) => '<path d="M' + pts.map(p => put(...p)).join('L') + 'Z" fill="' + fill + '"/>';
    const has = k => this.keys.includes(k), at = SOCKETS.map(k => { const r = has(k) ? Math.max(0.03, this.at[k] / 10) : 0.13; return this.dirs[k].map(d => d * r); });
    const lamp = [0.42, -0.62, 0.66], dim = this.opts.dim ? 0.86 : 1;
    const grey = (a, b, c, add) => {
      const u = a.map((v, i) => v - c[i]), v = b.map((q, i) => q - c[i]);
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) * Math.sign(n[2]) || 1; n = n.map(q => q / l);
      const t = turned(...n), k = Math.max(0, t[0] * lamp[0] + t[1] * lamp[1] + t[2] * lamp[2]);
      const g = Math.min(252, (148 + 112 * k + add) * dim);
      return 'rgb(' + [g * 0.965, g * 0.98, g].map(Math.round).join() + ')';
    };
    const ring = (f, up) => at.map(p => [p[0] * f, p[1] * f, 0.27 - 0.17 * f + up]);
    const lip = ring(1, 0), step = ring(0.58, 0), top = ring(0.56, 0.02), hub = [0, 0, 0.29], u = this.unit;
    let s = '<g style="filter:drop-shadow(0 ' + (u * 0.03).toFixed(1) + 'px ' + (u * 0.05).toFixed(1) + 'px rgba(0,0,0,.75))">' + poly(at.map(p => [p[0] * 1.03, p[1] * 1.03, -0.01]), '#1b2233');
    const pair = (i, f) => { const j = (i + 1) % 6; return f(i, j); };
    for (let i = 0; i < 6; i++) s += pair(i, (a, b) => poly([lip[a], lip[b], step[b], step[a]], grey(lip[a], lip[b], step[a], 0)));
    s += poly(step, '#2a3142');
    for (let i = 0; i < 6; i++) s += pair(i, (a, b) => poly([top[a], top[b], hub], grey(top[a], top[b], hub, 10)));
    s += '</g>';
    const spot = (p, r, fill) => { const c = this.place(...p); return '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="' + (r * u).toFixed(1) + '" fill="' + fill + '"/>'; };
    s += spot([0, 0, 0.3], 0.055, '#8d97aa') + spot([0, 0, 0.3], 0.036, '#1b2233') + spot([0, 0, 0.3], 0.018, '#aab4c6');
    SOCKETS.forEach((k, i) => {
      if (!has(k)) return;
      const r = this.held === k ? 0.1 : this.opts.handles ? 0.078 : 0.04, p = [at[i][0], at[i][1], 0.12];
      s += spot(p, r * 1.5, '#39435a') + spot(p, r * 1.18, '#0d1220') + spot(p, r, this.opts.dim ? '#c46a2c' : '#ff8c42') + spot([p[0] - r * 0.25, p[1] - r * 0.3, 0.12], r * 0.36, 'rgba(255,236,214,.75)');
      // The axis being talked about: its badge takes its colour.
      if (this.hot === k) {
        const d = this.dirs[k], six = Array.from({ length: 6 }, (_, n) => [d[0] * 1.32 + Math.cos((n / 6 - 0.25) * TAU) * 0.15, d[1] * 1.32 + Math.sin((n / 6 - 0.25) * TAU) * 0.15, 0.17]), c = this.place(d[0] * 1.32, d[1] * 1.32, 0.17);
        s += poly(six, 'rgb(' + RIG_TINT[k].join() + ')') + '<text x="' + c[0].toFixed(1) + '" y="' + (c[1] + u * 0.066).toFixed(1) + '" font-size="' + (u * 0.185).toFixed(1) + '">' + k.toUpperCase() + '</text>';
      }
    });
    const svg = this.flat.lastChild;
    svg.setAttribute('viewBox', '0 0 ' + this.w + ' ' + this.h);
    svg.innerHTML = s;
  }

  /* Is this spot out on the rim, past where a score of 10 sits? */
  onRim(clientX, clientY) {
    const b = this.host.getBoundingClientRect(), o = this.place(0, 0, 0);
    return Math.hypot(clientX - b.left - o[0], clientY - b.top - o[1]) > this.unit * 1.12;
  }

  /* The axis nearest a point on the page, and the score that point stands for on axis k. */
  read(clientX, clientY, k) {
    const b = this.host.getBoundingClientRect(), o = this.place(0, 0, 0);
    const x = clientX - b.left - o[0], y = clientY - b.top - o[1];
    const along = key => {
      const e = this.place(this.dirs[key][0], this.dirs[key][1], 0), ax = e[0] - o[0], ay = e[1] - o[1];
      return (x * ax + y * ay) / (ax * ax + ay * ay);
    };
    const key = k || this.keys.reduce((a, c2) => (along(c2) > along(a) ? c2 : a));
    return { key, score: Math.min(10, Math.max(1, Math.round(along(key) * 10))) };
  }
}

function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, t = 1 / (a * A + b * B + c * C);
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v * t);
}
