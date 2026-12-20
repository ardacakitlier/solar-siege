'use strict';
// The buildings and the freighter as 3D scenes. Every level adds something new to the site.
const { Model, spot, noise, clamp, YAW } = require('./scene.js');
const TAU = Math.PI * 2, mod = (a, b) => ((a % b) + b) % b, pick = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------- surfaces ----------
const ribs = (a, b, st) => (x, y, z, nx, ny, nz) => (nz > 0.9 ? null : mod(Math.abs(nx) > 0.5 ? y : x, st || 1) < (st || 1) * 0.5 ? a : b);
const sheets = (b, st) => (x, y, z, nx, ny, nz) => (mod(Math.abs(nx) > 0.4 && Math.abs(nz) < 0.9 ? y : x, st) < 0.28 ? b : null);
// walls with rows of windows, some of them lit; dado: what the lowest part is made of
function walls(o) {
  return (x, y, z, nx, ny, nz) => {
    if (nz > 0.5) return o.top || null;
    const u = Math.abs(nx) > 0.5 ? y + 50 : x + 50;
    if (o.dado && z < (o.dz || 1.6)) return mod(z, 0.8) < 0.14 ? 'brick2' : o.dado;
    if (o.band && z > o.h - o.band) return 'team';
    const r = Math.floor((z - o.z0) / o.st), v = mod(z - o.z0, o.st);
    if (z > o.z0 && r < (o.rows || 1) && v < o.wh) { const c = Math.floor(u / o.w), q = mod(u, o.w); if (q < o.w * 0.72 && q > o.w * 0.1) { if (Math.abs(q - o.w * 0.41) < 0.12) return 'iron'; return pick(c + r * 31, Math.abs(nx) > 0.5 ? 2 : 5) < (o.lit == null ? 0.34 : o.lit) ? 'lit' : 'pane'; } }
    return o.ribs ? (mod(u, 0.9) < 0.4 ? o.ribs : null) : null;
  };
}
const stripes = (a, b, st) => (x, y, z, nx, ny, nz) => (mod(x + y + z, st * 2) < st ? a : b);
const rings = (list) => (x, y, z) => { for (const [a, b, m] of list) if (z > a && z < b) return m; };

// ---------- small things that make a place look lived in ----------
function truck(m, x, y, a, c) {
  m.turned(x, y, a, () => {
    m.box(-1.2, 0, 0.7, 4.6, 2.1, 2.5, c || 'white', sheets('steel2', 1.4)); m.box(2.1, 0, 0.7, 1.6, 2, 1.9, 'team', (X, Y, Z, nx, ny, nz) => (nx > 0.5 && Z > 0.9 && Z < 1.6 ? 'pane' : null));
    m.box(0.2, 0, 0.35, 6, 1.7, 0.5, 'dark'); for (const q of [-2.6, -1.4, 2]) for (const s of [-1, 1]) m.rod([q, s * 0.75, 0.5], [q, s * 1.05, 0.5], 0.5, 0.5, 'black');
  });
}
const BOXES = ['red', 'blue', 'orange', 'green', 'white', 'teal'];
function container(m, x, y, z, a, c) { m.turned(x, y, a, () => m.box(0, 0, z, 5.4, 2.2, 2.3, c, (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? (mod(X, 0.9) < 0.2 ? 'dark' : null) : mod(Math.abs(nx) > 0.5 ? Y : X, 0.7) < 0.2 ? 'dark' : null))); }
function lampPost(m, x, y, h) { m.rod([x, y, 0], [x, y, h || 5], 0.14, 0.12, 'iron'); m.box(x + 0.4, y + 0.3, h || 5, 1.1, 0.6, 0.25, 'lamp'); m.lamp(x + 0.5, y + 0.6, (h || 5) - 0.4, '#ffd9a0', 2.6); }
function acUnit(m, x, y, z, s) { m.box(x, y, z, s, s, s * 0.6, 'steel2', (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? (Math.hypot(X, Y) < s * 0.36 ? (Math.hypot(X, Y) < s * 0.1 ? 'iron' : 'dark') : null) : mod(Z, 0.4) < 0.16 ? 'dark' : null)); }
function tank(m, x, y, r, h, o) {
  o = o || {}; m.cyl(x, y, 0, r * 1.08, 0.5, 'concrete2'); m.cyl(x, y, 0.5, r, h, o.m || 'white', r, rings([[h * 0.62, h * 0.82, 'team'], [h * 0.3, h * 0.3 + 0.16, 'iron'], [h * 0.95, h, 'iron']]));
  m.cyl(x, y, h + 0.5, r, r * 0.3, o.m || 'white', r * 0.35); m.cyl(x, y, h + 0.5 + r * 0.3, r * 0.3, 0.5, 'iron');
  // a ladder and a rail
  m.box(x - r * 0.5, y + r * 0.88, 0.5, 0.7, 0.25, h, 'iron', (X, Y, Z) => (mod(Z, 0.6) < 0.2 ? 'steel' : null));
}
function chimney(m, x, y, r, h, top, brick) {
  m.block(x, y, 0, r * 1.7, 1.6, 8, 'concrete2'); m.cyl(x, y, 1.6, r * 1.15, h - 1.6, brick ? 'brick' : 'wall', r * 0.74, brick ? (X, Y, Z) => (Z > h - 4.4 && Z < h - 3.4 ? 'wall' : Z > h - 2.6 ? 'dark' : mod(Z, 0.9) < 0.16 ? 'brick2' : null) : rings([[h - 3.8, h - 2, 'red'], [h - 7.4, h - 5.6, 'red'], [h - 11, h - 9.2, 'red']]));
  m.cyl(x, y, h, r * 0.86, 0.5, 'dark', r * 0.86, (X, Y, Z, nx, ny, nz) => (nz > 0.5 && Math.hypot(X, Y) < r * 0.6 ? 'black' : null));
  m.cyl(x, y, h * 0.6, r * 1.12, 0.3, 'iron'); m.ball(x + r * 0.7, y + r * 0.7, h + 0.3, 0.28, 'rlamp');
  top.push([x, y, h + 0.6]);
}
function heap(m, x, y, r, mat) { m.cyl(x, y, 0, r, r * 0.75, mat, r * 0.12); m.cyl(x + r * 0.8, y + r * 0.35, 0, r * 0.7, r * 0.5, mat, r * 0.1); }
function fence(m, pts) { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.4)); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; m.rod([x, y, 0], [x, y, 1.6], 0.11, 0.11, 'iron'); } for (const z of [0.7, 1.5]) m.rod([...a, z], [...b, z], 0.06, 0.06, 'steel2'); } }
// a worn yard that fades into the ground
function yard(m, x, y, w, d, o) { m.pad(x, y, w + 9, d + 9, 'dirt', Object.assign({ a: 0.62, edge: 6, worn: 7, round: 5 }, o)); }
function road(m, x, y, w, d, o) { m.pad(x, y, w, d, 'asphalt', Object.assign({ edge: 0.7, worn: 0.8, a: 0.95, pat: (u, v) => (w > d ? Math.abs(v) < 0.16 && mod(u, 3) < 1.6 : Math.abs(u) < 0.16 && mod(v, 3) < 1.6) ? 'yellow' : null }, o)); }
const slabs = st => (u, v) => (mod(u + 99, st) < 0.16 || mod(v + 99, st) < 0.16 ? 'concrete2' : null);

// ---------- factory ----------
function workshop(m, x, y, w, d, h, teeth) {
  m.box(x, y, 0, w, d, h, 'wall', walls({ dado: 'brick', dz: 1.8, z0: 2.6, st: 9, wh: 2, w: 2.4, h, band: 1.1 }));
  const tw = w / teeth;
  for (let i = 0; i < teeth; i++) m.tooth(x - w / 2 + tw * (i + 0.5), y, h, tw, d, 3.2, 'roof', (X, Y, Z, nx, ny, nz) => (nx > 0.5 ? (Z < 0.5 || Math.abs(Y) > d / 2 - 0.5 || mod(Y, 1.7) < 0.2 ? 'iron' : pick(Math.floor(Y / 1.7) + i * 7, 3) < 0.3 ? 'lit' : 'pane') : Math.abs(ny) > 0.5 ? 'wall2' : mod(Y, 2) < 0.16 ? 'roof2' : null));
}
function factory(lv) {
  const m = new Model(), top = [], x0 = [-1, -3, -5, -6, -6][lv - 1];
  const W = [30, 36, 42, 48, 54][lv - 1], D = [24, 26, 30, 34, 40][lv - 1], fy = [0, 0, 1, 1, 3][lv - 1];
  yard(m, 0, fy, W, D);
  m.pad(-1, fy + 1, W - 5, D - 6, 'concrete', { edge: 0.8, worn: 2.4, round: 1.5, pat: slabs(4), a: 0.96 });
  road(m, 1, D / 2 + fy - 3.4, W + 6, 4.2);
  const hw = [15, 16, 18, 19, 20][lv - 1], hd = [10, 11, 12, 12, 13][lv - 1], hh = [6, 6.4, 7, 7.4, 8][lv - 1], hx = x0 - 2, hy = -3;
  workshop(m, hx, hy, hw, hd, hh, lv > 2 ? 4 : 3);
  // loading gate with a roof over it, and a truck on its way
  const gx = hx + hw / 2 - 4.5, gy = hy + hd / 2;
  m.box(gx, gy + 0.1, 0, 4.6, 0.6, 4, 'iron', (X, Y, Z, nx, ny) => (ny > 0.5 && Math.abs(X) < 1.9 && Z < 3.4 ? (lv > 1 ? 'lit' : 'dark') : null)); m.box(gx, gy + 1.6, 4.2, 5.6, 3, 0.35, 'team'); m.lamp(gx, gy + 2.4, 3.2, '#ffc46a', 7);
  m.rod([gx - 2.4, gy + 2.8, 0], [gx - 2.4, gy + 2.8, 4.2], 0.14, 0.14, 'iron'); m.rod([gx + 2.4, gy + 2.8, 0], [gx + 2.4, gy + 2.8, 4.2], 0.14, 0.14, 'iron');
  truck(m, gx + 5.5, D / 2 + fy - 3.3, 0, 'white'); lampPost(m, gx - 6, D / 2 + fy - 6.2);
  acUnit(m, hx - hw / 2 + 2, hy + hd / 2 - 1.6, hh + 1.6, 1.6);
  // the office at the corner
  m.box(hx - hw / 2 - 2.6, hy + 2.4, 0, 5, 6.6, 4.4, 'wall2', walls({ z0: 1.4, st: 4, wh: 1.4, w: 1.9, h: 4.4, lit: 0.7 })); m.box(hx - hw / 2 - 2.6, hy + 2.4, 4.4, 5.6, 7.2, 0.5, 'roof'); acUnit(m, hx - hw / 2 - 3, hy + 1.4, 4.9, 1.5);
  const cx = hx + hw / 2 + 2.8;
  chimney(m, cx, hy - 2.6, 1.6, [15, 17, 20, 22, 25][lv - 1], top, true);
  m.pipe([[cx, hy - 2.6, 3.4], [cx - 3, hy - 2.6, 3.4]], 0.7, 'rust');
  heap(m, cx + 3.6, 3, 2, 'ore');
  if (lv >= 2) {
    // tanks joined by pipes
    const tx = cx + 5; tank(m, tx, hy - 3.4, 2.7, 7); tank(m, tx + 5.6, hy - 2.6, 2.3, 5.6);
    m.pipe([[tx, hy - 3.4, 9], [tx, hy - 3.4, 10.4], [tx - 5, hy - 3.4, 10.4]], 0.42, 'copper'); m.pipe([[tx, hy - 1, 1.6], [tx + 5, hy + 0.2, 1.6]], 0.4, 'rust');
    container(m, gx - 10, D / 2 + fy - 8, 0, 0.06, 'blue'); container(m, gx - 10.2, D / 2 + fy - 8, 2.3, 0.02, 'orange');
  }
  if (lv >= 3) {
    // ore bunker fed by a slanted belt
    const bx = cx + 6, by = 6.4;
    m.box(bx, by, 4.2, 5, 5, 5.6, 'steel', (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? 'roof' : Z > 4.6 ? 'team' : mod(Math.abs(nx) > 0.5 ? Y : X, 1) < 0.2 ? 'steel2' : null)); m.ridge(bx, by, 9.8, 5.6, 5.6, 1.6, 'roof');
    for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) m.rod([bx + a, by + b, 0], [bx + a, by + b, 4.4], 0.32, 0.32, 'iron'); m.cyl(bx, by, 2.2, 0.5, 2.2, 'iron', 1.8);
    m.rod([bx - 2.4, by - 1, 8.4], [hx + hw / 2 - 2, hy + 2, hh + 2.4], 0.95, 0.95, 'steel2', (X, Y, Z) => (mod(X, 1.6) < 0.3 ? 'iron' : null)); heap(m, bx + 4.6, by + 2.2, 2.4, 'ore');
  }
  if (lv >= 4) {
    // a cooling tower behind, a second stack and a gantry crane in the yard
    const tx = cx + 12.4, ty = hy - 4;
    m.cyl(tx, ty, 0, 5.6, 1, 'concrete2'); m.cyl(tx, ty, 1, 5.3, 7.4, 'concrete', 3.7, (X, Y, Z) => (Z < 0.9 && mod(Math.atan2(Y, X) * 5, 1.2) < 0.7 ? 'dark' : null)); m.cyl(tx, ty, 8.4, 3.7, 4.6, 'concrete', 4.2, (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? (Math.hypot(X, Y) < 3.6 ? 'black' : null) : Z > 3 && Z < 4.1 ? 'team' : null)); top.push([tx, ty, 13.4, 1]);
    chimney(m, cx - 0.4, hy - 7.4, 1.4, [0, 0, 0, 24, 28][lv - 1], top, false);
    const gx2 = hx - 6, y = D / 2 + fy - 8.6;
    for (const a of [-5, 5]) for (const b of [-2.6, 2.6]) m.rod([gx2 + a, y + b, 0], [gx2 + a * 0.94, y + b * 0.5, 7], 0.3, 0.26, 'yellow');
    m.box(gx2, y, 7, 12.6, 1.1, 1, 'yellow', stripes('yellow', 'dark', 1.1)); m.box(gx2 + 1, y, 6.2, 1.8, 1.8, 0.9, 'iron'); m.rod([gx2 + 1, y, 6.2], [gx2 + 1, y, 4.8], 0.1, 0.1, 'black'); container(m, gx2 + 1, y, 2.5, 0, 'red'); container(m, gx2 - 2.6, y - 0.2, 0, 0, 'green'); container(m, gx2 + 3.2, y + 0.2, 0, 0, 'white');
  }
  let fire = null;
  if (lv >= 5) {
    // the blast furnace: fire behind ribs, molten metal running off in a channel
    const x = cx + 13, y = 7.6;
    m.block(x, y, 0, 6.4, 1.4, 8, 'concrete2'); m.cyl(x, y, 1.4, 4.2, 3, 'iron', 4.6); m.cyl(x, y, 4.4, 3.7, 4.2, 'hot', 3.5, (X, Y, Z) => (Z > 1.4 && Z < 2.6 ? 'molten' : null)); m.cyl(x, y, 8.6, 4.5, 5.4, 'steel', 2.5, rings([[0, 0.6, 'iron'], [2, 3.4, 'team'], [4.8, 5.4, 'iron']]));
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; m.rod([x + Math.cos(a) * 4.3, y + Math.sin(a) * 4.3, 4], [x + Math.cos(a) * 4.2, y + Math.sin(a) * 4.2, 8.8], 0.32, 0.32, 'iron'); }
    m.cyl(x, y, 14, 1.5, 3, 'iron'); m.pipe([[x, y, 17], [x, y, 18.6], [x - 4.4, y - 3, 18.6], [x - 7, y - 8, 12]], 0.9, 'copper'); top.push([x, y, 18.8]);
    m.box(x - 3, y + 6.4, 0, 1.5, 6, 0.7, 'concrete2', (X, Y, Z, nx, ny, nz) => (nz > 0.5 && Math.abs(X) < 0.46 ? 'molten' : null)); m.box(x - 5, y + 9.6, 0, 5.6, 2, 0.8, 'iron', (X, Y, Z, nx, ny, nz) => (nz > 0.5 && Math.abs(Y) < 0.65 ? 'hot' : null));
    m.lamp(x - 1.5, y + 5.4, 5, '#ff7a30', 46); m.lamp(x - 4, y + 9, 2, '#ff8a3a', 12); m.lamp(x + 5.5, y + 1, 6, '#ff7a30', 24);
    fire = [x - 1, y + 4, 6.4];
    truck(m, gx - 8, D / 2 + fy - 3.3, 0, 'orange');
  }
  return { m, top: top.map(t => [...spot(t[0], t[1], t[2]), t[3] || 0]), fire: fire && spot(...fire) };
}

// ---------- missile silo ----------
// each tube: its place on the site
const TUBES = [[[-1, 2.6]], [[-7.4, 2.4], [5, 4.2]], [[-11, 1], [0.2, 4.8], [11, 1.6]], [[-12, -2.2], [-4.6, 6.4], [6, 6.8], [13, -0.6]], [[-14.4, -3], [-8, 7], [2.6, 9], [13, 6], [15.4, -4.4]]];
const TR = 3.9;
// q: how far the doors are open, 0 to 1. full: is there a missile in it
function tube(m, x, y, q, full) {
  m.pad(x, y, 13, 13, 'concrete', { edge: 0.5, worn: 0.7, round: 2.4, pat: (u, v) => { const d = Math.hypot(u, v); return d > 5 && d < 5.6 ? (mod(Math.atan2(v, u) * 5.3, 1.6) < 0.8 ? 'yellow' : 'dark') : mod(u + 99, 3.3) < 0.14 || mod(v + 99, 3.3) < 0.14 ? 'concrete2' : null; } });
  m.block(x, y, 0, TR * 1.22, 1, 12, 'concrete2'); m.cyl(x, y, 1, TR * 1.04, 0.5, 'iron', TR * 1.04, (X, Y, Z, nx, ny, nz) => (nz > 0.5 && Math.hypot(X, Y) < TR * 0.9 ? 'black' : null));
  if (q > 0) {
    // the shaft's lit wall, the missile and the steam round it
    m.cyl(x, y, 1.45, TR * 0.9, 0.1, 'black', TR * 0.9, (X, Y, Z, nx, ny, nz) => (Math.hypot(X, Y) > TR * 0.74 ? 'orange' : 'black'));
    if (full) { const up = 1 + q * 4.4; m.cyl(x, y, 1.5, TR * 0.46, up * 0.5, 'white', TR * 0.46, rings([[up * 0.14, up * 0.24, 'dark']])); m.cyl(x, y, 1.5 + up * 0.5, TR * 0.46, up * 0.22, 'red', TR * 0.4); m.cyl(x, y, 1.5 + up * 0.72, TR * 0.4, up * 0.5, 'white', 0.14); }
    m.lamp(x, y + 1, 2.6, '#ff9a50', 5 * q);
  }
  // two heavy half doors that tip up to the sides, as the viewer sees them
  const cx = Math.cos(-YAW), cy = Math.sin(-YAW), a = q * 1.85;
  for (const s of [-1, 1]) {
    const hx = x + cx * TR * s, hy = y + cy * TR * s, ca = Math.cos(a), sa = Math.sin(a);
    // a half door is a row of bars that gets shorter to its ends
    for (let i = 0; i < 9; i++) {
      const v = (i - 4) / 4.5 * TR * 0.96, len = Math.sqrt(Math.max(0, TR * TR * 0.94 - v * v)), gap = TR - len, ux = -cx * s, uy = -cy * s, vx = -cy, vy = cx;
      const P = (d, lift) => [hx + ux * (d * ca + lift * sa * -1) + vx * v, hy + uy * (d * ca + lift * sa * -1) + vy * v, 1.6 + d * sa + lift * ca];
      const A = P(gap, 0.4), B = P(TR - 0.08, 0.4); m.rod(A, B, TR * 0.128, TR * 0.128, i === 4 ? 'yellow' : i % 4 === 0 ? 'team' : 'steel');
    }
    m.rod([hx - (-cy) * 2, hy - cx * 2, 1.5], [hx + (-cy) * 2, hy + cx * 2, 1.5], 0.5, 0.5, 'iron');
  }
  // the lamp that tells if it is loaded stands at the front
  m.rod([x - 2.6, y + 5.6, 0], [x - 2.6, y + 5.6, 1.5], 0.2, 0.2, 'iron'); m.ball(x - 2.6, y + 5.6, 1.7, 0.42, 'dark');
}
function silo(lv, o) {
  const m = new Model(), q = (o && o.q) || 0, full = !(o && o.empty), T = TUBES[lv - 1], W = [24, 32, 40, 46, 52][lv - 1], D = [26, 28, 30, 34, 38][lv - 1], fy = [-1, -0.5, -1, 1, 1.4][lv - 1], by = [-8, -8.6, -9, -9.4, -9][lv - 1], bx = [2.4, -1, 0, 0.6, 0][lv - 1];
  yard(m, 0, fy, W, D);
  // a service road from tube to tube and out
  for (let i = 0; i < T.length; i++) { const [x, y] = T[i], dx = x - bx, dy = y - by, L = Math.hypot(dx, dy); m.turned((x + bx) / 2, (y + by) / 2, Math.atan2(dy, dx), () => road(m, 0, 0, L, 3.2)); }
  m.turned(bx - 3, by + 2, 0.02, () => road(m, -W / 3, 0, W / 1.6, 3.2));
  T.forEach(([x, y]) => tube(m, x, y, q, full));
  // the command bunker, dug into the ground
  const bw = [8, 9, 11, 12, 13][lv - 1];
  m.pad(bx, by, bw + 5, 10, 'concrete', { edge: 0.5, worn: 1, round: 1 });
  m.taper(bx, by, 0, bw + 3, 8, 2.6, 1.6, 'concrete', (X, Y, Z, nx, ny, nz) => (nz > 0.9 ? 'concrete2' : Z > 1.7 && nz < 0.9 ? 'team' : null)); m.box(bx - 1, by, 2.6, bw - 2, 4.4, 2, 'wall2', walls({ z0: 0.6, st: 3, wh: 0.9, w: 1.7, h: 2, lit: 0.9 })); m.box(bx - 1, by, 4.6, bw - 1.2, 5, 0.4, 'roof');
  m.box(bx + bw / 2 - 1, by + 3.6, 0, 2.6, 1.4, 2.2, 'iron', (X, Y, Z, nx, ny) => (ny > 0.5 && Math.abs(X) < 0.9 ? 'lit' : null));
  // the mast
  const ax = bx + bw / 2 + 1, ah = 9 + lv * 1.6; m.rod([ax, by - 2, 0], [ax, by - 2, ah], 0.34, 0.16, 'steel'); for (let z = 3; z < ah - 1; z += 2.4) m.rod([ax - 0.9, by - 2, z], [ax + 0.9, by - 2, z], 0.12, 0.12, 'steel2'); m.ball(ax, by - 2, ah + 0.2, 0.36, 'rlamp');
  if (lv === 1) truck(m, -7.6, -5.8, 0.1, 'green');
  if (lv >= 2) {
    // a radar dish on the roof
    const rx = bx - 2.6, rz = 5, a = 0.5; m.cyl(rx, by, rz, 0.8, 1.4, 'iron'); m.rod([rx, by, rz + 2.2], [rx - Math.sin(a) * 0.9, by + Math.cos(a) * 0.9, rz + 3], 0.5, 2.6, 'white', (X, Y, Z, nx, ny, nz) => (ny > 0.3 && nz > 0.2 ? 'steel' : null)); m.rod([rx, by, rz + 2.2], [rx - 1.1, by + 2, rz + 4], 0.14, 0.14, 'iron');
    truck(m, bx - bw / 2 - 5.4, by + 2, 0, 'green');
  }
  if (lv >= 3) { const x = bx + bw / 2 + 5.4; for (const i of [0, 1]) { m.rod([x - 2.6, by - 2.4 + i * 3.4, 1.8], [x + 2.6, by - 2.4 + i * 3.4, 1.8], 1.4, 1.4, 'white', (X) => (Math.abs(X) < 0.6 ? 'team' : Math.abs(Math.abs(X) - 1.8) < 0.14 ? 'iron' : null)); for (const s of [-1.6, 1.6]) m.box(x + s, by - 2.4 + i * 3.4, 0, 0.6, 2, 1, 'concrete2'); } m.pipe([[x - 2.6, by + 1, 0.8], [x - 6, by + 4, 0.8]], 0.3, 'copper'); }
  if (lv >= 4) { const x = bx - bw / 2 - 6, y = by - 1.6; m.cyl(x, y, 0, 3, 2.4, 'concrete', 3, (X, Y, Z) => (Z > 1.6 ? 'team' : null)); m.ball(x, y, 4, 3, 'white', (X, Y, Z, nx, ny, nz) => (mod(Math.atan2(Y, X) * 3, 1.5708) < 0.12 || mod(Z, 1.9) < 0.12 ? 'wall2' : null)); lampPost(m, -W / 2 + 3, D / 2 - 5); lampPost(m, W / 2 - 4, D / 2 - 7); }
  if (lv >= 5) {
    // the tower that watches over the field
    const x = bx + 1.6, y = by - 1; m.taper(x, y, 4.6, 5, 4.4, 9, 0.9, 'wall', (X, Y, Z, nx, ny, nz) => (nz > 0.9 ? null : mod(Z, 3) < 0.18 ? 'wall2' : Math.abs(Math.abs(nx) > 0.5 ? Y : X) < 0.35 && mod(Z, 1.5) < 0.8 ? 'lit' : null)); m.block(x, y, 13.6, 3.7, 2.4, 8, 'team', (X, Y, Z, nx, ny, nz) => (nz > 0.9 ? 'roof' : Z > 0.7 && Z < 1.9 ? 'cool' : null)); m.block(x, y, 16, 4, 0.5, 8, 'roof'); m.rod([x, y, 16.5], [x, y, 22], 0.2, 0.1, 'steel'); m.ball(x, y, 22.2, 0.36, 'rlamp'); acUnit(m, x + 1, y + 1, 16.5, 1.4);
    fence(m, [[-W / 2 + 1, D / 2 - 1], [-W / 2 + 1, -2]]); fence(m, [[4, D / 2 + 0.4], [W / 2 - 1, D / 2 - 3], [W / 2 - 1, 4]]);
  }
  return { m, spots: T.map(([x, y]) => ({ c: spot(x, y, 2), lamp: spot(x - 2.6, y + 5.6, 1.8), r: TR })) };
}

// ---------- laser turret ----------
const LEN = 27, UP = 0.36, PIV = 11.6;
function laser(o) {
  const m = new Model(), a = o && o.a;
  yard(m, 0, 1, 34, 32);
  road(m, 12, 13.6, 26, 3.4);
  m.pad(0, 0, 31, 31, 'concrete', { edge: 0.6, worn: 1.4, round: 12, pat: (u, v) => (mod(Math.atan2(v, u) * 8 / Math.PI, 1) < 0.03 ? 'concrete2' : null) });
  // a sunken ring of concrete round the turret
  m.block(0, 0, 0, 12.4, 2, 12, 'concrete', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (Math.hypot(x, y) > 11 ? 'team' : Math.hypot(x, y) > 10.6 ? 'concrete2' : null) : mod(z, 1) < 0.1 ? 'concrete2' : null));
  m.cyl(0, 0, 2, 8.6, 1.4, 'iron', 8.2, (x, y, z, nx, ny, nz) => (nz > 0.5 && mod(Math.atan2(y, x) * 18 / Math.PI, 1) < 0.2 ? 'dark' : null)); m.cyl(0, 0, 3.4, 7.2, 1.2, 'steel2', 6.6);
  // six power cells, joined to the turret by thick cables
  const cells = [];
  for (let i = 0; i < 6; i++) {
    const b = (i + 0.5) / 6 * TAU, x = Math.cos(b) * 14.6, y = Math.sin(b) * 14.6;
    m.block(x, y, 0, 2.5, 0.9, 8, 'concrete2'); m.cyl(x, y, 0.9, 1.5, 4.6, 'dark', 1.5, (X, Y, Z) => (mod(Z, 1.3) < 0.36 ? 'steel' : 'black')); m.cyl(x, y, 5.5, 1.9, 0.9, 'steel', 1.5); m.cyl(x, y, 0.9, 1.9, 0.6, 'steel');
    m.pipe([[x * 0.9, y * 0.9, 0.6], [x * 0.78, y * 0.78, 2.3], [x * 0.56, y * 0.56, 2.6]], 0.42, 'black'); cells.push([spot(x, y, 1.8), spot(x, y, 5)]);
  }
  // the generator house and its transformer
  m.box(-15, -8.6, 0, 8, 6, 5, 'wall', walls({ dado: 'concrete2', dz: 1, z0: 2, st: 5, wh: 1.4, w: 1.8, h: 5, band: 0.8, lit: 0.7 })); m.box(-15, -8.6, 5, 8.6, 6.6, 0.5, 'roof'); acUnit(m, -16.6, -8, 5.5, 2); acUnit(m, -13.4, -8, 5.5, 2); m.pipe([[-11, -8, 1.4], [-8.6, -6, 1.4]], 0.7, 'copper'); truck(m, 15, 13.5, 0, 'white');
  if (a == null) return { m, cells };
  const e = UP, ce = Math.cos(e), se = Math.sin(e);
  m.turned(0, 0, a - YAW, () => {
    m.cyl(0, 0, 4.6, 6, 1.2, 'team', 5.6);
    // the armoured house: two cheeks, the cradle between them, machinery at the back
    for (const s of [-1, 1]) { m.taper(-0.6, s * 4.7, 5.8, 8.4, 2.2, 8.2, 0.7, 'white', (X, Y, Z, nx, ny, nz) => (nz > 0.9 ? 'steel2' : Math.abs(nx) < 0.5 && Z > 1.6 && Z < 2.6 ? 'team' : mod(X + 50, 2.6) < 0.14 ? 'steel2' : null)); m.rod([-0.6, s * 5.6, PIV], [-0.6, s * 6.4, PIV], 1.7, 1.5, 'iron'); }
    m.box(-5.6, 0, 5.6, 4, 7.4, 4.4, 'steel2', (X, Y, Z, nx, ny, nz) => (nx < -0.5 && mod(Z, 0.7) < 0.3 ? 'dark' : null));
    const at = (d, l) => [d * ce - 0.6 - (l || 0) * se, 0, PIV + d * se + (l || 0) * ce], rod = (p, q, r, s, c, pat) => m.rod(at(p), at(q), r, s, c, pat);
    rod(-9, 7, 3.3, 3.3, 'steel'); rod(-10.4, -9, 2.3, 3.2, 'iron'); for (const d of [-7.4, -5.6, -3.8]) rod(d, d + 0.7, 3.7, 3.7, 'iron'); rod(3.4, 5.6, 3.65, 3.65, 'team'); rod(7, 9, 3.3, 2.1, 'iron');
    // the barrel: a glowing core in a cage of rings and rails
    rod(8, LEN - 2, 1.15, 1.15, 'beam'); for (let d = 10; d < LEN - 3; d += 2.6) rod(d, d + 0.9, 2.15 - d * 0.012, 2.15 - d * 0.012, 'steel2');
    for (const s of [-1, 1]) m.rod([8 * ce - 0.6, s * 1.75, PIV + 8 * se], [(LEN - 2) * ce - 0.6, s * 1.6, PIV + (LEN - 2) * se], 0.42, 0.36, 'steel'); m.rod(at(8, 1.9), at(LEN - 2, 1.75), 0.42, 0.36, 'steel');
    rod(LEN - 3, LEN, 2, 2.7, 'white'); rod(LEN, LEN + 0.3, 2.3, 2, 'beam');
    m.pipe([[-5, 2.6, 10], [-2, 2.6, PIV + 4], [3 * ce, 2.2, PIV + 3 * se + 2.9]], 0.4, 'copper');
  });
  return { m, cells };
}
// where the barrel ends and where it turns, as seen on the picture
laser.tip = a => { const r = (LEN + 0.6) * Math.cos(UP) - 0.6, b = a - YAW; return spot(Math.cos(b) * r, Math.sin(b) * r, PIV + (LEN + 0.6) * Math.sin(UP)); };
laser.mid = spot(0, 0, PIV);

// ---------- freighter ----------
const LOADS = [['red', 'orange', 'blue', 'white'], ['teal', 'orange', 'green', 'red'], ['blue', 'white', 'orange', 'teal']];
function freighter(load, a) {
  const m = new Model(), L = LOADS[load];
  m.turned(0, 0, a, () => {
    // engines at the back, a long spine with containers on both sides, the bridge in front
    m.box(-15.4, 0, 1.6, 7, 9, 5.4, 'steel', (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? (Math.abs(Y) < 1.2 ? 'team' : mod(X, 2) < 0.2 ? 'steel2' : null) : Z > 3.4 && Z < 4.4 ? 'team' : mod(X, 2) < 0.2 ? 'steel2' : null));
    m.box(-16, 0, 7, 4, 4.4, 1.6, 'steel2'); acUnit(m, -13, 2.4, 7, 2);
    for (const s of [-1, 1]) { m.rod([-13, s * 6.4, 4.2], [-20, s * 6.4, 4.2], 2.5, 2.2, 'white', (X) => (X > 0 && X < 1.6 ? 'team' : X < -2.6 ? 'iron' : null)); m.rod([-20, s * 6.4, 4.2], [-21.6, s * 6.4, 4.2], 1.6, 2.1, 'iron'); m.rod([-21.6, s * 6.4, 4.2], [-21.8, s * 6.4, 4.2], 1.6, 1.5, 'cool'); m.box(-15, s * 4.8, 3.4, 4, 2, 1.4, 'iron'); }
    m.rod([-19, 0, 4.2], [-21, 0, 4.2], 1.8, 2.3, 'iron'); m.rod([-21, 0, 4.2], [-21.2, 0, 4.2], 1.7, 1.6, 'cool');
    m.box(-1, 0, 2.6, 24, 2.4, 2.4, 'iron', (X, Y, Z, nx, ny, nz) => (mod(X, 2) < 0.4 ? 'dark' : null)); m.box(-1, 0, 1.8, 23, 8.6, 0.8, 'steel2');
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) for (const z of [0, 1]) if (!(z && i === 1 && s === 1 && load === 1)) m.box(-8 + i * 6.9, s * 2.75, 2.7 + z * 2.9, 6.3, 3.1, 2.7, L[(i * 2 + (s + 1) / 2 + z * 3) % 4], (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? (mod(X, 1.2) < 0.22 ? 'dark' : null) : mod(Math.abs(nx) > 0.5 ? Y : X, 0.95) < 0.26 ? 'dark' : null));
    m.box(12.4, 0, 1.8, 3.4, 8, 4.6, 'white', (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? (Math.abs(Y) > 2.6 ? 'team' : null) : Z > 2 && Z < 3 ? 'team' : null)); m.box(13, 0, 6.4, 3.6, 6, 2.2, 'white', (X, Y, Z, nx, ny, nz) => (nz < 0.5 && Z > 0.7 && Z < 1.7 ? (mod(Y + X, 1.1) < 0.2 ? 'iron' : 'cool') : null)); m.taper(17, 0, 1.9, 7, 7, 4, 1.6, 'steel', (X, Y, Z, nx, ny, nz) => (nz > 0.9 && Math.abs(Y) < 0.8 ? 'team' : null));
    m.rod([12, 1.4, 8.6], [11.6, 1.4, 11.4], 0.16, 0.1, 'steel'); m.box(12.6, -1.4, 8.6, 1.4, 1.4, 0.9, 'steel2');
  });
  return { m };
}
module.exports = { factory, silo, laser, freighter, TUBES, kit: { TAU, mod, pick, ribs, sheets, walls, stripes, rings, slabs, truck, container, BOXES, lampPost, acUnit, tank, chimney, heap, fence, yard, road } };
Object.assign(module.exports, require('./sites.js'));
Object.assign(module.exports, require('./ships.js'));
Object.assign(module.exports.FLY, require('./base.js').FLY);
