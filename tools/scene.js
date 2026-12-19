'use strict';
// A small offline 3D renderer for the game's pictures. Runs in Node only, see make.js.
// x points right, y towards the viewer, z up. The sun stands at the upper left.
const zlib = require('zlib'), fs = require('fs');
const EL = 0.76, SE = Math.sin(EL), CE = Math.cos(EL), YAW = 0.5;
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = t => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z);
  const l = (k, m) => mix(mix(hash(X, Y + k, Z + m), hash(X + 1, Y + k, Z + m), a), 0, 0);
  return mix(mix(l(0, 0), l(1, 0), b), mix(l(0, 1), l(1, 1), b), c);
}
const fbm = (x, y, z) => noise(x, y, z) * 0.55 + noise(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.15;

// colour, shine, how patchy it is, light of its own
const MAT = {}, ID = {}, NAMES = [];
function mat(name, hex, o) { MAT[name] = Object.assign({ c: lin(hex), spec: 0.08, gloss: 18, rough: 0.16, grime: 0.35, emit: 0, team: false }, o); ID[name] = NAMES.length; NAMES.push(name); }
mat('concrete', '#a29e95', { rough: 0.22 }); mat('concrete2', '#827f78', { rough: 0.22 }); mat('asphalt', '#46474c', { rough: 0.2 }); mat('dirt', '#6b5140', { rough: 0.4 }); mat('brick', '#8e4b38', { rough: 0.3 }); mat('brick2', '#743a2c', { rough: 0.3 });
mat('steel', '#a9b2ba', { spec: 0.5, gloss: 34 }); mat('steel2', '#88929c', { spec: 0.4, gloss: 30 }); mat('iron', '#565d66', { spec: 0.35 }); mat('dark', '#2b2f36', { spec: 0.2 }); mat('black', '#0c0d10', { spec: 0 }); mat('rust', '#8a5638', { rough: 0.4 }); mat('copper', '#b8733f', { spec: 0.5, gloss: 30 });
mat('wall', '#cfcbc0', { rough: 0.14 }); mat('wall2', '#b1ada3', { rough: 0.14 }); mat('white', '#e6e6e2', { spec: 0.25, grime: 0.2 }); mat('roof', '#5c656f', { spec: 0.2 }); mat('roof2', '#4b535c', { spec: 0.2 });
mat('matte', '#c43a2a', { spec: 0.03 }); mat('yellow', '#e0a01e', { spec: 0.2 }); mat('red', '#c43a2a', { spec: 0.25 }); mat('orange', '#d8702a', { spec: 0.2 }); mat('blue', '#2f6ea8', { spec: 0.2 }); mat('green', '#3f8a58', { spec: 0.2 }); mat('teal', '#2f8f8c', { spec: 0.2 }); mat('sand', '#c9a877', { rough: 0.4 }); mat('ore', '#5f4a3e', { rough: 0.6 });
mat('pane', '#26384a', { spec: 0.9, gloss: 60, grime: 0 }); mat('lit', '#ffc566', { emit: 1.15, grime: 0 }); mat('cool', '#8fe4ff', { emit: 1.5, grime: 0 }); mat('hot', '#ff6a1c', { emit: 2.4, grime: 0 }); mat('molten', '#ffd27a', { emit: 3, grime: 0 }); mat('beam', '#ff3c2c', { emit: 2, grime: 0 }); mat('lamp', '#fff1c8', { emit: 2.6, grime: 0 }); mat('rlamp', '#ff4034', { emit: 2, grime: 0 });
mat('glass', '#7fb6bd', { spec: 1, gloss: 70, grime: 0, rough: 0.05 }); mat('leaf', '#4f8038', { rough: 0.5 }); mat('leaf2', '#3c6a30', { rough: 0.5 }); mat('gold', '#e9b336', { spec: 0.7, gloss: 30 }); mat('rock', '#7d7166', { rough: 0.6 }); mat('rock2', '#5f554d', { rough: 0.6 }); mat('cell', '#1d3a78', { spec: 0.9, gloss: 50, grime: 0 }); mat('armor', '#6f7a68', { spec: 0.2 });
mat('team', '#ffffff', { team: true, spec: 0.22, rough: 0.12, grime: 0.22 }); mat('team2', '#8d8d8d', { team: true, spec: 0.22, rough: 0.12, grime: 0.22 });

class Model {
  constructor() { this.p = []; this.pads = []; this.lamps = []; this.turn = 0; this.px = 0; this.py = 0; }
turned(x, y, a, fn) { const o = [this.turn, this.px, this.py], b = this.at(x, y, 0); this.turn += a; this.px = b[0]; this.py = b[1]; fn(); [this.turn, this.px, this.py] = o; return this; }
  // inside turned() places are counted from its middle
  at(x, y, z) { const c = Math.cos(this.turn), s = Math.sin(this.turn); return [this.px + x * c - y * s, this.py + x * s + y * c, z]; }
  solid(planes, c, r, m, pat, foot) {
    const C = Math.cos(this.turn), S = Math.sin(this.turn), ctr = this.at(...c);
    const pl = planes.map(([nx, ny, nz, d]) => { const X = nx * C - ny * S, Y = nx * S + ny * C, off = d - (nx * c[0] + ny * c[1] + nz * c[2]); return [X, Y, nz, off + X * ctr[0] + Y * ctr[1] + nz * ctr[2]]; });
    this.p.push({ k: 0, pl, raw: planes, c: ctr, R: r, m: ID[m], pat, C, S, z0: foot == null ? c[2] : foot }); return this;
  }
  box(x, y, z, w, d, h, m, pat) { return this.solid([[1, 0, 0, x + w / 2], [-1, 0, 0, w / 2 - x], [0, 1, 0, y + d / 2], [0, -1, 0, d / 2 - y], [0, 0, 1, z + h], [0, 0, -1, -z]], [x, y, z + h / 2], Math.hypot(w, d, h) / 2 + 0.01, m, pat, z); }
  // upright on its right side, sloping down to the left
  tooth(x, y, z, w, d, h, m, pat) { const n = norm([-h, 0, w]); return this.solid([[1, 0, 0, x + w / 2], [0, 1, 0, y + d / 2], [0, -1, 0, d / 2 - y], [0, 0, -1, -z], [n[0], n[1], n[2], n[0] * (x + w / 2) + n[2] * (z + h)]], [x, y, z + h / 2], Math.hypot(w, d, h) / 2 + 0.01, m, pat, z); }
  // a roof with its ridge along x
  ridge(x, y, z, w, d, h, m, pat) { const n = norm([0, h, d / 2]); return this.solid([[1, 0, 0, x + w / 2], [-1, 0, 0, w / 2 - x], [0, 0, -1, -z], [0, n[1], n[2], n[1] * y + n[2] * (z + h)], [0, -n[1], n[2], -n[1] * y + n[2] * (z + h)]], [x, y, z + h / 2], Math.hypot(w, d, h) / 2 + 0.01, m, pat, z); }
  // a block that narrows to the top by q on every side
  taper(x, y, z, w, d, h, q, m, pat) { const s = (a) => norm([h, q])[a], A = s(0), B = s(1); return this.solid([[A, 0, B, A * (x + w / 2) + B * z], [-A, 0, B, A * (w / 2 - x) + B * z], [0, A, B, A * (y + d / 2) + B * z], [0, -A, B, A * (d / 2 - y) + B * z], [0, 0, 1, z + h], [0, 0, -1, -z]], [x, y, z + h / 2], Math.hypot(w, d, h) / 2 + 0.01, m, pat, z); }
  block(x, y, z, r, h, n, m, pat, turn) { const pl = [[0, 0, 1, z + h], [0, 0, -1, -z]]; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2 + (turn || 0), c = Math.cos(a), s = Math.sin(a); pl.push([c, s, 0, c * x + s * y + r * Math.cos(Math.PI / n)]); } return this.solid(pl, [x, y, z + h / 2], Math.hypot(r, h / 2) + 0.01, m, pat, z); }
  rod(a, b, ra, rb, m, pat) { const A = this.at(...a), B = this.at(...b), c = A.map((v, i) => (v + B[i]) / 2); this.p.push({ k: 1, A, B, ra, rb: rb == null ? ra : rb, c, R: Math.hypot(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) / 2, Math.max(ra, rb == null ? ra : rb)) + 0.01, m: ID[m], pat, z0: Math.min(A[2], B[2]) }); return this; }
  cyl(x, y, z, r, h, m, r2, pat) { return this.rod([x, y, z], [x, y, z + h], r, r2 == null ? r : r2, m, pat); }
  ball(x, y, z, r, m, pat) { this.p.push({ k: 2, c: this.at(x, y, z), r, R: r, m: ID[m], pat, z0: z - r }); return this; }
  pipe(pts, r, m) { for (let i = 1; i < pts.length; i++) { this.rod(pts[i - 1], pts[i], r, r, m); if (i < pts.length - 1) this.ball(...pts[i], r * 1.02, m); } return this; }
  // flat paint and paving on the ground, later ones on top: middle, size, material, worn edge, turn
  pad(x, y, w, d, m, o) { const c = this.at(x, y, 0); this.pads.push(Object.assign({ x: c[0], y: c[1], w, d, m, edge: 0.6, a: 1, turn: this.turn, round: 0 }, o)); return this; }
  lamp(x, y, z, c, power) { this.lamps.push({ p: this.at(x, y, z), c: lin(c), w: power }); return this; }
}

const H = { t: 0, x: 0, y: 0, z: 0, p: null, f: 0 };
function trace(ps, ox, oy, oz, dx, dy, dz, max, any) {
  H.t = max; H.p = null;
  for (let n0 = 0; n0 < ps.length; n0++) {
    const p = ps[n0], cx = p.c[0] - ox, cy = p.c[1] - oy, cz = p.c[2] - oz, b = cx * dx + cy * dy + cz * dz, q = cx * cx + cy * cy + cz * cz - b * b;
    if (q > p.R * p.R) continue;
    if (p.k === 0) {
      let tn = -1e9, tf = 1e9, i0 = 0;
      for (let i = 0; i < p.pl.length; i++) {
        const n = p.pl[i], d = n[0] * dx + n[1] * dy + n[2] * dz, s = n[3] - n[0] * ox - n[1] * oy - n[2] * oz;
        if (d > -1e-9 && d < 1e-9) { if (s < 0) { tn = 1e9; break; } continue; }
        const t = s / d;
        if (d < 0) { if (t > tn) { tn = t; i0 = i; } } else if (t < tf) tf = t;
      }
      if (tn > tf || tn < 1e-3 || tn >= H.t) continue;
      H.t = tn; H.p = p; H.f = i0; H.x = p.pl[i0][0]; H.y = p.pl[i0][1]; H.z = p.pl[i0][2];
    } else if (p.k === 2) {
      const h = p.r * p.r - q; if (h < 0) continue;
      const t = b - Math.sqrt(h); if (t < 1e-3 || t >= H.t) continue;
      H.t = t; H.p = p; H.x = (t * dx - cx) / p.r; H.y = (t * dy - cy) / p.r; H.z = (t * dz - cz) / p.r;
    } else {
      const A = p.A, B = p.B, bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], ax = ox - A[0], ay = oy - A[1], az = oz - A[2], ex = ox - B[0], ey = oy - B[1], ez = oz - B[2];
      const m0 = bx * bx + by * by + bz * bz, m1 = ax * bx + ay * by + az * bz, m2 = dx * bx + dy * by + dz * bz, m3 = dx * ax + dy * ay + dz * az, m5 = ax * ax + ay * ay + az * az, m9 = ex * bx + ey * by + ez * bz, il = 1 / Math.sqrt(m0);
      let t = -1, nx = 0, ny = 0, nz = 0;
      if (m1 < 0 && m2 > 0) { const u = -m1 / m2, X = ax + dx * u, Y = ay + dy * u, Z = az + dz * u; if (X * X + Y * Y + Z * Z < p.ra * p.ra) { t = u; nx = -bx * il; ny = -by * il; nz = -bz * il; } }
      else if (m9 > 0 && m2 < 0) { const u = -m9 / m2, X = ex + dx * u, Y = ey + dy * u, Z = ez + dz * u; if (X * X + Y * Y + Z * Z < p.rb * p.rb) { t = u; nx = bx * il; ny = by * il; nz = bz * il; } }
      if (t < 0) {
        const rr = p.ra - p.rb, hy = m0 + rr * rr, k2 = m0 * m0 - m2 * m2 * hy, k1 = m0 * m0 * m3 - m1 * m2 * hy + m0 * p.ra * rr * m2, k0 = m0 * m0 * m5 - m1 * m1 * hy + m0 * p.ra * (rr * m1 * 2 - m0 * p.ra), h = k1 * k1 - k2 * k0;
        if (h < 0) continue;
        const u = (-k1 - Math.sqrt(h)) / k2, y = m1 + u * m2;
        if (y < 0 || y > m0) continue;
        t = u;
        nx = m0 * (m0 * (ax + t * dx) + rr * bx * p.ra) - bx * hy * y; ny = m0 * (m0 * (ay + t * dy) + rr * by * p.ra) - by * hy * y; nz = m0 * (m0 * (az + t * dz) + rr * bz * p.ra) - bz * hy * y;
        const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l;
      }
      if (t < 1e-3 || t >= H.t) continue;
      H.t = t; H.p = p; H.x = nx; H.y = ny; H.z = nz;
    }
    if (any) return true;
  }
  return !!H.p;
}

// Renders a model. o: w, h, ax, ay in model units (ax, ay: where its foot stands), s: pixels per unit, yaw, fly: no ground
function render(model, o) {
  const S = o.s, W = Math.round(o.w * S), Hh = Math.round(o.h * S), yaw = o.yaw == null ? YAW : o.yaw, el = o.el == null ? EL : o.el, se = Math.sin(el), ce = Math.cos(el), N = o.ss || 3, AO = o.ao || 7, ps = model.p;
  const C = Math.cos(-yaw), Sn = Math.sin(-yaw), turn = v => [v[0] * C - v[1] * Sn, v[0] * Sn + v[1] * C, v[2]];
  const D = turn([0, -ce, -se]), U = turn([0, -se, ce]), R = turn([1, 0, 0]), L = turn(norm([-0.62, 0.12, 0.72])), K = turn(norm([0.6, 0.75, 0.35]));
  let T1 = norm([L[1], -L[0], 0]), T2 = [L[1] * T1[2] - L[2] * T1[1], L[2] * T1[0] - L[0] * T1[2], L[0] * T1[1] - L[1] * T1[0]];
  const SUN = [2.5, 2.3, 1.95], SKY = [0.46, 0.54, 0.72], BOUNCE = [0.2, 0.17, 0.15];
  // which parts each bit of the picture, and each bit of the sun's view, can meet
  const cell = 6, gw = Math.ceil(W / cell), gh = Math.ceil(Hh / cell), grid = Array.from({ length: gw * gh }, () => []), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const SG = 64, SC = 3, sg = new Map(), skey = (a, b) => (a + SG) * 1000 + b + SG;
  for (const p of ps) {
    const x = (dot(p.c, R) + o.ax) * S, y = (o.ay - dot(p.c, U)) * S, r = p.R * S + 2;
    for (let j = Math.max(0, Math.floor((y - r) / cell)); j <= Math.min(gh - 1, (y + r) / cell); j++) for (let i = Math.max(0, Math.floor((x - r) / cell)); i <= Math.min(gw - 1, (x + r) / cell); i++) grid[j * gw + i].push(p);
    const a = dot(p.c, T1), b = dot(p.c, T2), q = p.R + 0.6;
    for (let j = Math.floor((b - q) / SC); j <= (b + q) / SC; j++) for (let i = Math.floor((a - q) / SC); i <= (a + q) / SC; i++) { const k = skey(i, j); (sg.get(k) || sg.set(k, []).get(k)).push(p); }
  }
  const none = [], near = [], sunParts = (x, y, z) => sg.get(skey(Math.floor((x * T1[0] + y * T1[1] + z * T1[2]) / SC), Math.floor((x * T2[0] + y * T2[1] + z * T2[2]) / SC))) || none;
  const base = new Float32Array(W * Hh * 4), team = new Float32Array(W * Hh * 2), nrm = new Float32Array(W * Hh * 3), dep = new Float32Array(W * Hh).fill(1e9), glow = new Float32Array(W * Hh * 3);
  let seed = o.seed || 1; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const out = [0, 0, 0];
  // light at a point; returns the part of the sun that reaches it
  function light(x, y, z, nx, ny, nz, m, c) {
    near.length = 0;
    for (const q of ps) { const X = q.c[0] - x, Y = q.c[1] - y, Z = q.c[2] - z, r = q.R + 11; if (X * X + Y * Y + Z * Z < r * r) near.push(q); }
    let open = 0;
    // a frame around the normal
    const ax = Math.abs(nx) > 0.8 ? 0 : 1, ay = ax ? 0 : 1; let ux = ay * nz, uy = -ax * nz, uz = ax * ny - ay * nx; const ul = 1 / Math.hypot(ux, uy, uz); ux *= ul; uy *= ul; uz *= ul;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, r0 = rnd();
    for (let i = 0; i < AO; i++) {
      const r = Math.sqrt((i + rnd()) / AO), f = (i * 0.618 + r0) * 6.2832, a = Math.cos(f) * r, b = Math.sin(f) * r, w = Math.sqrt(Math.max(0, 1 - r * r));
      const dx = ux * a + vx * b + nx * w, dy = uy * a + vy * b + ny * w, dz = uz * a + vz * b + nz * w;
      if (dz < 0.02 && !o.fly) { open += 0.35; continue; }
      open += trace(near, x, y, z, dx, dy, dz, 11, true) ? 0 : 1;
    }
    open /= AO;
    const lx = L[0] + (rnd() - 0.5) * 0.022, ly = L[1] + (rnd() - 0.5) * 0.022, lz = L[2] + (rnd() - 0.5) * 0.022, nl = nx * lx + ny * ly + nz * lz, sun = nl > 0 && !trace(sunParts(x, y, z), x, y, z, lx, ly, lz, 200, true) ? nl : 0;
    const up = 0.55 + 0.45 * nz, fill = Math.max(0, nx * K[0] + ny * K[1] + nz * K[2]) * 0.34;
    for (let i = 0; i < 3; i++) out[i] = SUN[i] * sun + (SKY[i] * up + BOUNCE[i] * (1 - up) + SKY[i] * fill) * (0.12 + 0.88 * open);
    for (const l of model.lamps) { const X = l.p[0] - x, Y = l.p[1] - y, Z = l.p[2] - z, d2 = X * X + Y * Y + Z * Z, d = Math.sqrt(d2), f = Math.max(0, (X * nx + Y * ny + Z * nz) / d) * l.w / (1.5 + d2); if (f > 0.003 && !trace(near, x, y, z, X / d, Y / d, Z / d, d - 0.9, true)) for (let i = 0; i < 3; i++) out[i] += l.c[i] * f; }
    let sp = 0;
    if (m && m.spec && sun) { const hx = lx - D[0], hy = ly - D[1], hz = lz - D[2], hl = Math.hypot(hx, hy, hz); sp = m.spec * Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), m.gloss) * 2.2; }
    return sp;
  }
  function paving(x, y) {
    let a = 0, r = 0, g = 0, b = 0;
    for (const q of model.pads) {
      const c = Math.cos(q.turn), s = Math.sin(q.turn), X = x - q.x, Y = y - q.y, u = X * c + Y * s, v = -X * s + Y * c;
      const dx = Math.abs(u) - q.w / 2 + q.round, dy = Math.abs(v) - q.d / 2 + q.round, d = Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy)) - q.round + (q.worn ? (fbm(x * 0.3, y * 0.3, q.x) - 0.5) * q.worn : 0);
      let k = (1 - smooth(-q.edge, 0, d)) * q.a; if (k <= 0) continue;
      let M = MAT[q.m];
      if (q.pat) { const n = q.pat(u, v); if (n === 0) continue; if (n) M = MAT[n]; }
      const f = 1 + (fbm(x * 0.55, y * 0.55, 3) - 0.5) * 2 * M.rough * 1.6;
      r = mix(r, M.c[0] * f, k); g = mix(g, M.c[1] * f, k); b = mix(b, M.c[2] * f, k); a = a + (1 - a) * k;
    }
    return [a, r, g, b];
  }
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const O = j * W + i, list = grid[Math.floor(j / cell) * gw + Math.floor(i / cell)];
    let r = 0, g = 0, b = 0, a = 0, ta = 0, ts = 0;
    // every pixel has its own dice, so two pictures of one scene only differ where the scene does
    seed = (Math.imul(i + 1, 73856093) ^ Math.imul(j + 1, 19349663)) >>> 0; rnd(); rnd();
    for (let k = 0; k < N * N; k++) {
      const u = (i + (k % N + rnd()) / N) / S - o.ax, v = o.ay - (j + (Math.floor(k / N) + rnd()) / N) / S, ox = R[0] * u + U[0] * v - D[0] * 120, oy = R[1] * u + U[1] * v - D[1] * 120, oz = U[2] * v - D[2] * 120, G = o.fly ? 1e6 : -oz / D[2];
      if (!trace(list, ox, oy, oz, D[0], D[1], D[2], G)) {
        if (o.fly) continue;
        const x = ox + D[0] * G, y = oy + D[1] * G, [pa, pr, pg, pb] = paving(x, y);
        light(x, y, 0.01, 0, 0, 1, null);
        // bare ground keeps only the shadow on it
        const full = SUN[1] * L[2] + SKY[1], dark = clamp(1 - out[1] / full, 0, 1) * 0.72, al = pa + (1 - pa) * dark;
        if (al < 0.004) continue;
        r += pr * out[0] * pa; g += pg * out[1] * pa; b += pb * out[2] * pa; a += al;
        // warm light on bare ground
        continue;
      }
      const t = H.t, p = H.p, nx = H.x, ny = H.y, nz = H.z, f = H.f, x = ox + D[0] * t + nx * 0.015, y = oy + D[1] * t + ny * 0.015, z = oz + D[2] * t + nz * 0.015;
      let name = NAMES[p.m];
      if (p.pat) {
        let q;
        if (p.k === 0) { const X = x - p.c[0], Y = y - p.c[1], w = p.raw[f]; q = p.pat(X * p.C + Y * p.S, -X * p.S + Y * p.C, z - p.z0, w[0], w[1], w[2]); }
        else q = p.pat(x - p.c[0], y - p.c[1], z - p.z0, nx, ny, nz);
        if (q) name = q;
      }
      const m = MAT[name], sp = light(x, y, z, nx, ny, nz, m);
      if (t < dep[O]) { dep[O] = t; nrm[O * 3] = nx; nrm[O * 3 + 1] = ny; nrm[O * 3 + 2] = nz; }
      a++;
      if (m.emit) { const e = m.emit; r += m.c[0] * e; g += m.c[1] * e; b += m.c[2] * e; glow[O * 3] += m.c[0] * e / (N * N); glow[O * 3 + 1] += m.c[1] * e / (N * N); glow[O * 3 + 2] += m.c[2] * e / (N * N); continue; }
      let k1 = 1 + (fbm(x * 0.6, y * 0.6, z * 0.6) - 0.5) * 2 * m.rough * 1.5;
      // dirt gathers low on the walls and runs down them
      if (!o.fly && Math.abs(nz) < 0.6) k1 *= 1 - m.grime * (0.55 * smooth(3.2, 0, z) + 0.35 * smooth(0.5, 0.75, fbm(x * 1.6, y * 1.6, z * 0.16)));
      if (m.team) { const s = (out[0] + out[1] + out[2]) / 3 * m.c[0] * k1; ta++; ts += s; r += m.c[0] * k1 * out[0] * 0.5 + sp; g += m.c[1] * k1 * out[1] * 0.5 + sp; b += m.c[2] * k1 * out[2] * 0.5 + sp; continue; }
      r += m.c[0] * k1 * out[0] + sp; g += m.c[1] * k1 * out[1] + sp; b += m.c[2] * k1 * out[2] + sp;
    }
    const q = 1 / (N * N);
    if (a) { base[O * 4] = r / a; base[O * 4 + 1] = g / a; base[O * 4 + 2] = b / a; base[O * 4 + 3] = a * q; }
    if (ta) { team[O * 2] = ts / ta; team[O * 2 + 1] = ta * q; }
  }
  // lit edges where a top meets a wall, dark lines where one thing stands before another
  const gain = new Float32Array(W * Hh).fill(1);
  for (let j = 1; j < Hh - 1; j++) for (let i = 1; i < W - 1; i++) {
    const O = j * W + i; if (dep[O] > 1e8) continue;
    let k = 1;
    for (const Q of [O + W, O + 1, O - 1, O - W]) {
      const dd = dep[O] - dep[Q];
      if (dep[Q] > 1e8) continue;
      if (dd > 1.6) { k = Math.min(k, 0.62); continue; }
      if (Math.abs(dd) < 0.9) { const c = nrm[O * 3] * nrm[Q * 3] + nrm[O * 3 + 1] * nrm[Q * 3 + 1] + nrm[O * 3 + 2] * nrm[Q * 3 + 2]; if (c < 0.6 && (Q === O + W || Q === O + 1) && nrm[O * 3 + 2] > nrm[Q * 3 + 2] + 0.2) k = Math.max(k, 1.32); }
    }
    gain[O] = k;
  }
  // light spilling from lamps and fire
  const gl = new Float32Array(W * Hh * 3), gr = Math.round(2.4 * S);
  if (glow.some(v => v > 0)) for (let pass = 0, src = glow; pass < 1; pass++) for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const O = (j * W + i) * 3; if (!(src[O] || src[O + 1] || src[O + 2])) continue; for (let y = Math.max(0, j - gr); y <= Math.min(Hh - 1, j + gr); y++) for (let x = Math.max(0, i - gr); x <= Math.min(W - 1, i + gr); x++) { const d = Math.hypot(x - i, y - j) / gr; if (d >= 1) continue; const f = (1 - d) * (1 - d) * 1.1 / (gr * gr), P = (y * W + x) * 3; gl[P] += src[O] * f; gl[P + 1] += src[O + 1] * f; gl[P + 2] += src[O + 2] * f; } }
  const film = v => { v *= 0.78; return Math.pow(clamp((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14), 0, 1), 1 / 2.2) * 255; };
  const A = new Uint8ClampedArray(W * Hh * 4), B = new Uint8ClampedArray(W * Hh * 4);
  for (let O = 0; O < W * Hh; O++) {
    const k = gain[O]; let al = base[O * 4 + 3]; const g0 = gl[O * 3], g1 = gl[O * 3 + 1], g2 = gl[O * 3 + 2], gm = Math.min(0.75, Math.max(g0, g1, g2) * 0.9);
    let r = base[O * 4] * k + g0, g = base[O * 4 + 1] * k + g1, b = base[O * 4 + 2] * k + g2;
    if (gm > 0.01 && al < 1) { const n = al + (1 - al) * gm, w = al / n; r = r * w + g0 / gm * (1 - w); g = g * w + g1 / gm * (1 - w); b = b * w + g2 / gm * (1 - w); al = n; }
    A[O * 4] = film(r); A[O * 4 + 1] = film(g); A[O * 4 + 2] = film(b); A[O * 4 + 3] = al * 255;
    if (team[O * 2 + 1]) { const v = film(team[O * 2] * k * 0.78); B[O * 4] = B[O * 4 + 1] = B[O * 4 + 2] = v; B[O * 4 + 3] = team[O * 2 + 1] * 255; }
  }
  return { w: W, h: Hh, base: A, team: B };
}
const spot = (x, y, z, yaw, el) => { const a = yaw == null ? YAW : yaw, c = Math.cos(a), s = Math.sin(a), e = el == null ? EL : el; return [x * c - y * s, (x * s + y * c) * Math.sin(e) - z * Math.cos(e)]; };

// ---------- PNG ----------
const CT = Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CT[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function png(file, w, h, px) {
  const st = w * 4, raw = Buffer.alloc((st + 1) * h), f = [0, 1, 2, 3, 4].map(() => Buffer.alloc(st));
  for (let y = 0; y < h; y++) {
    let best = 0, low = Infinity;
    for (let t = 0; t < 5; t++) { let sum = 0; for (let i = 0; i < st; i++) { const v = px[y * st + i], a = i > 3 ? px[y * st + i - 4] : 0, b = y ? px[(y - 1) * st + i] : 0, c = y && i > 3 ? px[(y - 1) * st + i - 4] : 0; let q = 0; if (t === 1) q = a; else if (t === 2) q = b; else if (t === 3) q = (a + b) >> 1; else if (t === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); q = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } const d = (v - q) & 255; f[t][i] = d; sum += d < 128 ? d : 256 - d; } if (sum < low) { low = sum; best = t; } }
    raw[y * (st + 1)] = best; f[best].copy(raw, y * (st + 1) + 1);
  }
  const ch = (t, d) => { const l = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]), q = Buffer.alloc(4); l.writeUInt32BE(d.length); q.writeUInt32BE(crc(x)); return Buffer.concat([l, x, q]); }, hd = Buffer.alloc(13);
  hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', hd), ch('IDAT', zlib.deflateSync(raw, { level: 9 })), ch('IEND', Buffer.alloc(0))]));
}
module.exports = { Model, render, spot, png, YAW, EL, noise, fbm, clamp, mix, smooth, MAT };
