'use strict';
// Turns flat planet maps into shaded pixel-art discs: node tools/bake-art.js <rawDir> [world ...]
// rawDir holds each source map as <name>.bgr, 1024x512 raw BGR bytes. The game only needs the PNGs in img/.
// Maps: Solar System Scope (CC BY 4.0) and NASA 3D Resources. See README.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), vm = require('vm');
const root = path.join(__dirname, '..'), raw = process.argv[2], only = process.argv.slice(3);
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
for (const f of ['util.js', 'worlds.js']) vm.runInThisContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), { filename: f });
const UG = globalThis.UG, D2R = Math.PI / 180, SW = 1024, SH = 512;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = h => UG.hexToRgb(h), lumOf = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const maps = {};
const map = n => maps[n] || (maps[n] = fs.readFileSync(path.join(raw, n + '.bgr')));

// ramp: colours by brightness, for grey maps. con: local contrast. sat: saturation. gap: what missing data looks like.
// warp: wobbles the bands of gas planets. alt: map used where data is missing. lon/lat: the side that faces us.
const W = {
  mercury: { src: 'mercury', lon: 60, lat: 8, con: 0.9, ramp: ['#2b2523', '#574d47', '#877a70', '#b7a999', '#e3d8c6'] },
  venus: { src: 'venus_atmosphere', lon: 20, lat: 0, con: 1.5, warp: 0.05, ramp: ['#8a5a2c', '#bd8746', '#dfb571', '#f3d9a2', '#fff4d8'] },
  earth: { src: 'earth_daymap', lon: -42, lat: 14, earth: true },
  moon: { src: 'moon', lon: 8, lat: 4, con: 1.5, ramp: ['#2f3036', '#56575e', '#86868a', '#b5b3b0', '#e4e0d8'] },
  mars: { src: 'mars', lon: 48, lat: 6, con: 0.9, ramp: ['#3a1612', '#7d2c1a', '#bb4e27', '#df7a40', '#f0a56c', '#ffd9b4'] },
  phobos: { src: 'phobos', lon: -60, lat: 5, con: 1.5, ramp: ['#2f2723', '#5c4e45', '#877566', '#b39f8b', '#d9c8b2'] },
  deimos: { src: 'deimos', lon: -100, lat: 0, con: 1.6, ramp: ['#3a302a', '#6a5a4d', '#968270', '#bfa992', '#e0cdb5'] },
  vesta: { src: 'phobos', lon: 100, lat: -20, con: 1.6, ramp: ['#37332f', '#665f57', '#978d80', '#c3b8a7', '#e8dfcf'] },
  ceres: { src: 'ceres_fictional', lon: -60, lat: 5, con: 1.4, ramp: ['#25272c', '#4b4e55', '#777a80', '#a5a7aa', '#dcdcd8'] },
  jupiter: { src: 'jupiter', lon: -72, lat: -4, roll: 9, con: 1.0, sat: 1.5, warp: 0.03, gain: 0.9, warm: 1 },
  io: { src: 'io', lon: 60, lat: 0, con: 1.1, gap: 'black', ramp: ['#42240f', '#a5631b', '#dfae3a', '#f3da76', '#fff8cc'] },
  europa: { src: 'europa', lon: 70, lat: 5, con: 1.5, ramp: ['#6d4631', '#a67a58', '#d3b898', '#eee2d0', '#fffdf6'] },
  ganymede: { src: 'ganymede', lon: -70, lat: 8, con: 1.2, ramp: ['#332b27', '#5f544b', '#8f8172', '#bcae9b', '#ece2d0'] },
  callisto: { src: 'callisto', lon: -25, lat: 15, con: 0.8, gap: 'white', alt: 'mirror', ramp: ['#1f1a18', '#40362f', '#675849', '#978470', '#d8c6ac'] },
  saturn: { src: 'saturn', lon: 0, lat: 8, roll: -14, con: 1.7, warp: 0.03, streak: 0.12, ramp: ['#6b4824', '#a67b45', '#d8b074', '#f1d7a0', '#fff3d2'] },
  enceladus: { src: 'enceladus', lon: 75, lat: 22, con: 1.8, gap: 'white', alt: 'mirror', ramp: ['#5d87a6', '#98bdd2', '#c9dfe9', '#e9f4f8', '#ffffff'] },
  rhea: { src: 'rhea', lon: -80, lat: 10, con: 2.2, ramp: ['#4b4d52', '#777a80', '#a5a8ac', '#d0d2d3', '#f8f8f4'] },
  titan: { src: 'venus_atmosphere', lon: 90, lat: 0, con: 1.2, warp: 0.03, ramp: ['#8f4d10', '#bd701a', '#de962f', '#f1b850', '#fcd884'] },
  uranus: { src: 'uranus', lon: 0, lat: -20, roll: 62, con: 1.2, warp: 0.05, streak: 0.3, ramp: ['#2c8ba6', '#4fb2c6', '#7fd2dc', '#b2ebec', '#e6fcf8'] },
  miranda: { src: 'miranda', lon: 60, lat: -62, con: 1.5, gap: 'black', alt: 'ganymede', ramp: ['#3c3e45', '#686a72', '#9799a0', '#c4c5c9', '#f0f0ee'] },
  titania: { src: 'haumea_fictional', lon: -110, lat: -10, con: 0.9, ramp: ['#3d3536', '#6d6161', '#9d908d', '#c9beb9', '#f1e9e2'] },
  neptune: { src: 'neptune', lon: -28, lat: -6, roll: -20, con: 1.6, warp: 0.04, streak: 0.4, ramp: ['#0c1f86', '#1a3fc0', '#2f6cec', '#5fa1ff', '#d5ecff'] },
  triton: { src: 'eris_fictional', lon: 95, lat: 12, con: 1.1, ramp: ['#6a4f52', '#9c7c7c', '#c9a9a3', '#e8d1c6', '#fff4ea'] },
  pluto: { src: 'pluto', lon: 5, lat: 8, con: 1.2, sat: 0.95 },
  charon: { src: 'charon', lon: 60, lat: 10, con: 1.3, ramp: ['#322d31', '#5e565a', '#8e8484', '#b9afac', '#e6ded8'] },
  makemake: { src: 'makemake_fictional', lon: 40, lat: 5, con: 1.2, sat: 1.2 },
  haumea: { src: 'haumea_fictional', lon: 20, lat: 5, con: 1.2, ramp: ['#5d6674', '#8f9aa8', '#bdc6d0', '#e1e7ec', '#ffffff'] },
  eris: { src: 'eris_fictional', lon: -50, lat: 8, con: 1.2, ramp: ['#4d5a70', '#8290a4', '#b3bfcc', '#dde5ea', '#ffffff'] }
};
const ATMOS = { earth: '#8fd0ff', venus: '#ffe9b8', titan: '#ffc56b', uranus: '#d8ffff', neptune: '#8fc2ff', mars: '#ffb48a' };

function bilinear(buf, lon, lat) {
  let x = ((lon / 360 + 0.5) % 1 + 1) % 1 * SW - 0.5;
  const y = clamp((0.5 - lat / 180) * SH - 0.5, 0, SH - 1.001);
  if (x < 0) x += SW;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, x1 = (x0 + 1) % SW, xa = x0 % SW;
  const o = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const c = 2 - k;
    const a = buf[(y0 * SW + xa) * 3 + c], b = buf[(y0 * SW + x1) * 3 + c], d = buf[((y0 + 1) * SW + xa) * 3 + c], e = buf[((y0 + 1) * SW + x1) * 3 + c];
    o[k] = mix(mix(a, b, fx), mix(d, e, fx), fy);
  }
  return o;
}
// Point on the visible half -> [lon, lat] in degrees.
function project(u, v, cfg) {
  const ro = (cfg.roll || 0) * D2R, cr = Math.cos(ro), sr = Math.sin(ro);
  let X = u * cr + v * sr, Y = -(-u * sr + v * cr);
  const r2 = X * X + Y * Y;
  if (r2 > 0.998) { const k = Math.sqrt(0.998 / r2); X *= k; Y *= k; }
  const Z = Math.sqrt(1 - X * X - Y * Y), la0 = cfg.lat * D2R;
  const y2 = Y * Math.cos(la0) + Z * Math.sin(la0), z2 = Z * Math.cos(la0) - Y * Math.sin(la0);
  let lat = Math.asin(clamp(y2, -1, 1)) / D2R;
  const lon = cfg.lon + Math.atan2(X, z2) / D2R;
  if (cfg.warp) lat += (UG.fbm3(X * 5 + 3, y2 * 9, z2 * 5, 41, 4) - 0.5) * cfg.warp * 360;
  return [lon, clamp(lat, -89.9, 89.9), X, y2, z2];
}
const missing = (c, gap) => (gap === 'black' ? c[0] + c[1] + c[2] < 24 : gap === 'white' ? c[0] > 243 : false);

function blur(a, mask, S, rad) {
  let src = a;
  for (const step of [1, S]) {
    const out = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) {
      if (!mask[i]) continue;
      let s = 0, n = 0;
      for (let k = -rad; k <= rad; k++) {
        const j = i + k * step;
        if (j >= 0 && j < a.length && mask[j] && (step !== 1 || Math.floor(j / S) === Math.floor(i / S))) { s += src[j]; n++; }
      }
      out[i] = s / n;
    }
    src = out;
  }
  return src;
}
function rampAt(ramp, t) {
  const p = clamp(t, 0, 1) * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(p));
  return [0, 1, 2].map(k => mix(ramp[i][k], ramp[i + 1][k], p - i));
}

// k-means palette, so every world ends up with a small set of clean colours.
function quantize(px, mask, K) {
  const ids = [];
  for (let i = 0; i < mask.length; i++) if (mask[i]) ids.push(i);
  const step = Math.max(1, Math.floor(ids.length / 9000)), smp = ids.filter((_, i) => i % step === 0);
  smp.sort((a, b) => lumOf(px[a]) - lumOf(px[b]));
  let pal = [];
  for (let k = 0; k < K; k++) pal.push(px[smp[Math.floor((k + 0.5) / K * smp.length)]].slice());
  const near = c => { let b = 0, bd = 1e9; for (let k = 0; k < pal.length; k++) { const p = pal[k], d = 2 * (c[0] - p[0]) ** 2 + 3 * (c[1] - p[1]) ** 2 + 2 * (c[2] - p[2]) ** 2; if (d < bd) { bd = d; b = k; } } return b; };
  for (let it = 0; it < 9; it++) {
    const s = pal.map(() => [0, 0, 0, 0]);
    for (const i of smp) { const c = px[i], k = s[near(c)]; k[0] += c[0]; k[1] += c[1]; k[2] += c[2]; k[3]++; }
    pal = pal.map((p, k) => (s[k][3] ? [s[k][0] / s[k][3], s[k][1] / s[k][3], s[k][2] / s[k][3]] : p));
  }
  const idx = new Uint8Array(mask.length);
  for (const i of ids) idx[i] = near(px[i]) + 1;
  return { pal: pal.map(p => p.map(v => clamp(Math.round(v), 0, 255))), idx };
}

const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function chunk(type, data) {
  const b = Buffer.concat([Buffer.from(type), data]);
  let c = 0xFFFFFFFF;
  for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE((c ^ 0xFFFFFFFF) >>> 0, 8 + data.length);
  return out;
}
// Palette PNG; index 0 is transparent. alphas: optional alpha per colour.
function writePng(file, w, h, idx, pal, alphas) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 3;
  const rows = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(idx.buffer, idx.byteOffset + y * w, w).copy(rows, y * (w + 1) + 1);
  const all = [[0, 0, 0], ...pal];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(all.flat())),
    chunk('tRNS', Buffer.from([0, ...(alphas || pal.map(() => 255))])), chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

const LIGHT = [-0.55, -0.6, 0.58];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);

function bakeWorld(key, r) {
  const cfg = W[key], f = UG.artScale(r), S = (2 * r + 1) * f, n = S * S, R = (r + 0.5) * f, SS = 3;
  const mask = new Uint8Array(n), px = new Array(n), L = new Float32Array(n), land = new Float32Array(n), cloud = new Float32Array(n);
  const buf = map(cfg.src), alt = cfg.alt && cfg.alt !== 'mirror' ? map(cfg.alt) : null;
  const ramp = cfg.ramp && cfg.ramp.map(hex);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x, dx = x + 0.5 - S / 2, dy = y + 0.5 - S / 2;
      if (dx * dx + dy * dy > R * R) continue;
      mask[i] = 1;
      const acc = [0, 0, 0];
      let ld = 0, cl = 0;
      for (let a = 0; a < SS; a++) {
        for (let b = 0; b < SS; b++) {
          const u = (dx + (a + 0.5) / SS - 0.5) / R, v = (dy + (b + 0.5) / SS - 0.5) / R;
          const [lon, lat, X, Y, Z] = project(u, v, cfg);
          let c = bilinear(buf, lon, lat);
          if (missing(c, cfg.gap)) {
            c = cfg.alt === 'mirror' ? bilinear(buf, lon, -lat) : alt ? bilinear(alt, lon * 1.3, lat) : [150, 120, 60];
            if (missing(c, cfg.gap)) c = bilinear(buf, lon + 120, Math.abs(lat) * 0.6);
            if (missing(c, cfg.gap)) c = [128, 128, 128];
          }
          if (cfg.streak) {
            const k = UG.fbm3(X * 3, Y * 16, Z * 3, 77, 4) - 0.5;
            c = c.map(q => q + k * 255 * cfg.streak);
          }
          if (cfg.earth) {
            if (!(c[2] > c[0] * 1.35 && c[2] > c[1] * 1.12)) ld++;
            cl += lumOf(bilinear(map('earth_clouds'), lon + 35, lat)) / 255;
          }
          acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
        }
      }
      px[i] = acc.map(q => q / (SS * SS));
      land[i] = ld / (SS * SS); cloud[i] = cl / (SS * SS);
      L[i] = lumOf(px[i]);
    }
  }
  // stretch brightness to the full range, then sharpen small features
  const vals = [];
  for (let i = 0; i < n; i++) if (mask[i]) vals.push(L[i]);
  vals.sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * 0.02)], hi = vals[Math.floor(vals.length * 0.985)];
  const soft = blur(L, mask, S, Math.max(2, Math.round(R / 28))), shore = cfg.earth ? blur(land, mask, S, 5) : null;
  const at = ATMOS[key] && hex(ATMOS[key]);
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    const x = i % S, y = (i - x) / S, u = (x + 0.5 - S / 2) / R, v = (y + 0.5 - S / 2) / R, z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
    const t = (L[i] - lo) / Math.max(1, hi - lo) + (L[i] - soft[i]) / Math.max(1, hi - lo) * (cfg.con || 0);
    let c = px[i];
    if (cfg.earth) {
      const nz = UG.fbm3(u * 6, v * 6, z * 6, 12, 4);
      if (land[i] > 0.5) {
        const g = lumOf(c);
        c = c.map((q, k) => (g + (q - g) * 1.75) * 1.28 + (nz - 0.5) * 46 + (k === 1 ? 6 : 0));
        if (shore[i] < 0.62) c = [mix(c[0], 236, 0.45), mix(c[1], 212, 0.45), mix(c[2], 150, 0.45)];
      } else {
        const s = clamp(shore[i] * 2.1 + (nz - 0.5) * 0.7, 0, 1);
        c = [mix(10, 62, s), mix(58, 158, s), mix(176, 240, s)];
      }
      const k = smooth(0.28, 0.6, cloud[i]);
      c = [mix(c[0], 250, k), mix(c[1], 253, k), mix(c[2], 255, k)];
    } else if (ramp) {
      c = rampAt(ramp, 0.06 + t * 0.9);
    } else {
      const g = lumOf(c), want = clamp(24 + t * 214, 8, 252) * (cfg.gain || 1), s = cfg.sat || 1;
      c = c.map(q => Math.max(0, (g + (q - g) * s) * want / Math.max(12, g)));
      if (cfg.warm) { const w = smooth(150, 60, lumOf(c)); c = [c[0] + 26 * (1 - w) * 0.5 + 18, c[1] + 2, c[2] * 0.86 - 6]; }
    }
    // light from the upper left, shadows drift to blue; a little ordered dither between the steps
    const d = u * LIGHT[0] + v * LIGHT[1] + z * LIGHT[2];
    let sh = 0.42 + 0.74 * smooth(-0.4, 1, d);
    sh = Math.round(sh * 13 + BAYER[(y & 3) * 4 + (x & 3)] * 0.45) / 13;
    c = [c[0] * Math.pow(sh, 1.12), c[1] * sh, c[2] * Math.pow(sh, 0.94)];
    if (at) { const k = Math.pow(1 - z, 2.4) * 0.75 * smooth(-0.5, 0.6, d); c = c.map((q, j) => mix(q, at[j], k)); }
    px[i] = c.map(q => clamp(q, 0, 255));
  }
  const q = quantize(px, mask, cfg.earth || key === 'jupiter' ? 56 : 36);
  writePng(path.join(root, 'img', 'worlds', key + '.png'), S, S, q.idx, q.pal);
}

// The sun: the solar map plus flames and loops on its edge, and two dark bands of glow.
const SUN_FRAMES = 6;
function bakeSun(frame) {
  const ph = frame / SUN_FRAMES * Math.PI * 2, wx = Math.cos(ph) * 0.55, wy = Math.sin(ph) * 0.55;
  const R = UG.SUN_R, F = UG.SUN_PAD, S = 2 * (R + F) + 1, n = S * S, mask = new Uint8Array(n), px = new Array(n), glow = new Uint8Array(n);
  const buf = map('sun'), ramp = ['#a82a00', '#e04e00', '#ff7d08', '#ffa31f', '#ffc848', '#ffe78a', '#fffbe0'].map(hex);
  const loops = [[0.7, 15], [2.6, 12], [4.1, 17], [5.5, 11]];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x, dx = x - R - F, dy = y - R - F, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      let c = null;
      const fl = UG.fbm3(Math.cos(a) * 5 + wx, Math.sin(a) * 5 + wy, 0, 7, 4), tip = Math.max(0, (fl - 0.45) * 52 + (UG.fbm3(Math.cos(a) * 22 + wx * 2, Math.sin(a) * 22 + wy * 2, 3, 9, 2) - 0.5) * 12);
      if (d <= R) {
        const [lon, lat] = project(dx / (R + 0.5), dy / (R + 0.5), { lon: 60, lat: 0 });
        const g = lumOf(bilinear(buf, lon, lat)) / 255, e = d / R;
        c = rampAt(ramp, clamp((g - 0.3) * 0.95 + (UG.fbm3(dx * 0.06 + wx * 1.6, dy * 0.06 + wy * 1.6, 1, 55, 3) - 0.5) * 0.5 + 0.42 * (1 - e * e) + 0.16 - smooth(0.9, 1, e) * 0.22, 0, 1));
      } else if (d < R + tip) c = d < R + tip * 0.4 ? ramp[3] : d < R + tip * 0.75 ? ramp[2] : ramp[1];
      if (!c) for (const [la, lr] of loops) {
        const q = Math.hypot(dx - Math.cos(la) * R, dy - Math.sin(la) * R);
        const hop = lr * (0.82 + 0.22 * Math.sin(ph + la * 3));
        if (d > R && q < hop && q > hop - 3) c = q > hop - 1.4 ? ramp[1] : ramp[3];
      }
      if (c) { mask[i] = 1; px[i] = c; continue; }
      const wob = d - R - (UG.fbm3(Math.cos(a) * 9, Math.sin(a) * 9, 2, 23, 3) - 0.5) * 10;
      glow[i] = wob < 14 ? 1 : wob < 30 ? 2 : wob < 50 ? 3 : 0;
    }
  }
  const q = quantize(px, mask, 16), k = q.pal.length;
  for (let i = 0; i < n; i++) if (glow[i]) q.idx[i] = k + glow[i];
  writePng(path.join(root, 'img', `sun${frame}.png`), S, S, q.idx, [...q.pal, [150, 38, 8], [105, 24, 10], [66, 14, 12]], [...q.pal.map(() => 255), 150, 120, 95]);
}

// Saturn's rings as two pictures: the half behind the planet and the half in front.
function bakeRings(r) {
  const S = Math.ceil(r * 4.7), n = S * S, tilt = -0.3, flat = 0.3;
  const bands = [[1.24, 1.5, '#6d5a41', 0.55], [1.5, 1.72, '#c9ab77', 0.92], [1.72, 1.93, '#ecd6a4', 0.96], [1.99, 2.1, '#b99d6e', 0.85], [2.1, 2.24, '#d7bd8b', 0.8]];
  const pal = [], al = [];
  for (const b of bands) for (let k = 0; k < 8; k++) { pal.push(hex(b[2]).map(v => clamp(Math.round(v * (0.7 + k * 0.065)), 0, 255))); al.push(Math.round(b[3] * 255)); }
  for (const half of ['back', 'front']) {
    const idx = new Uint8Array(n);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const dx = x + 0.5 - S / 2, dy = y + 0.5 - S / 2, c = Math.cos(tilt), s = Math.sin(tilt);
        const X = dx * c + dy * s, Y = (-dx * s + dy * c) / flat, d = Math.hypot(X, Y) / r;
        if ((Y > 0) !== (half === 'front')) continue;
        const bi = bands.findIndex(b => d >= b[0] && d < b[1]);
        if (bi < 0) continue;
        const grain = UG.fbm3(d * 46, 0.5, 0.5, 5, 2), side = 0.5 - X / (r * 2.3) * 0.34;
        // the planet's shadow falls across the far half
        const shadow = half === 'back' && Math.abs(X / r - 0.35) < 0.95 && d < 2.3 ? 0.45 : 1;
        idx[y * S + x] = 1 + bi * 8 + clamp(Math.floor(((grain - 0.5) * 1.5 + side) * 8 * shadow), 0, 7);
      }
    }
    writePng(path.join(root, 'img', `ring-${half}.png`), S, S, idx, pal, al);
  }
}

// Eight little rocks for the asteroid belt, side by side.
function bakeRocks() {
  const S = 24, N = 8, n = S * N * S, mask = new Uint8Array(n), px = new Array(n), ramp = ['#2a2522', '#564d46', '#83776b', '#b3a594', '#ded0ba'].map(hex);
  for (let k = 0; k < N; k++) {
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const dx = (x - S / 2 + 0.5) / (S / 2), dy = (y - S / 2 + 0.5) / (S / 2) * (1.1 + (k % 3) * 0.22), a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
        const edge = 0.58 + UG.fbm3(Math.cos(a) * 1.4 + k * 9, Math.sin(a) * 1.4, 0.3, 31, 3) * 0.62 - 0.12;
        if (d > edge) continue;
        const u = dx / edge, v = dy / edge, z = Math.sqrt(Math.max(0, 1 - u * u - v * v)), i = y * S * N + k * S + x;
        const bump = UG.fbm3(dx * 3.4 + k * 5, dy * 3.4, 1, 8, 3) - 0.5, pit = UG.fbm3(dx * 5 + k * 3, dy * 5, 4, 19, 2);
        mask[i] = 1;
        px[i] = rampAt(ramp, 0.42 + (-u * 0.5 - v * 0.55) * 0.5 + z * 0.12 + bump * 1.1 - (pit > 0.62 ? 0.28 : 0));
      }
    }
  }
  const q = quantize(px, mask, 12);
  writePng(path.join(root, 'img', 'rocks.png'), S * N, S, q.idx, q.pal);
}

const t0 = Date.now();
for (const b of UG.BODIES) if (!only.length || only.includes(b.key)) bakeWorld(b.key, b.r);
if (!only.length || only.includes('sun')) for (let i = 0; i < SUN_FRAMES; i++) bakeSun(i);
if (!only.length || only.includes('rings')) bakeRings(UG.BODIES.find(b => b.key === 'saturn').r);
if (!only.length || only.includes('rocks')) bakeRocks();
console.log('baked in', ((Date.now() - t0) / 1000).toFixed(1), 's');
