'use strict';
// The Star Base in its five levels, the ship that carries it, and its great gun. Every level adds a new part to the same base.
const { Model, noise } = require('./scene.js');
const B = require('./buildings.js'), { TAU, mod, pick } = B.kit, { beam, prism } = B.parts, { both, plates, engine, turret } = require('./ships.js').bits;

// the base is seen from the same corner as the buildings
const LEAN = 0.5;
const ang = (x, y) => Math.atan2(y, x) / TAU;
const on = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
const windows = (st, rows, k) => (x, y, z, nx, ny, nz) => (nz < 0.8 && mod(z, rows) > rows * 0.35 && mod(z, rows) < rows * 0.75 && pick(Math.floor((x + y * 1.3) / st + 300), Math.floor(z / rows) + 40) < (k || 0.5) ? 'lit' : null);

// a round landing pad on an arm
function pad(m, x, y, r) {
  const c = Math.cos(m.turn), s = Math.sin(m.turn);
  m.cyl(x, y, 0.4, r * 0.8, 1.6, 'steel2', r); m.cyl(x, y, 2, r, 0.7, 'dark', r, (X, Y, Z, nx, ny, nz) => { const d = Math.hypot(X, Y); if (nz < 0.5) return 'yellow'; if (d > r * 0.86) return mod(ang(X, Y) * 16, 1) < 0.5 ? 'yellow' : 'dark'; if (d > r * 0.6 && d < r * 0.72) return 'team'; const u = Math.abs(X * c + Y * s), v = Math.abs(Y * c - X * s); return (u > r * 0.18 && u < r * 0.32 && v < r * 0.38) || (u < r * 0.2 && v < r * 0.08) ? 'white' : null; });
  for (let i = 0; i < 6; i++) m.ball(...on(i / 6 * TAU, r * 0.97, 2.8).map((v, j) => v + [x, y, 0][j]), 0.35, i % 2 ? 'cool' : 'lit');
}
// a wing of solar panels, its long side along x
function wing(m, x, y, g, f) { const L = 15 * f; m.rod([x - g * 3, y, 1], [x + g * (1 + L), y, 1], 0.5, 0.4, 'steel'); both(q => m.box(x + g * (1.1 + L / 2), y + q * 3.4, 0.8, L, 5.6, 0.35, 'cell', (X, Y, Z, nx, ny, nz) => (nz < 0.5 || Math.abs(X) > L / 2 - 0.3 || Math.abs(Y) > 2.6 ? 'white' : mod(X + 60, 2.4) < 0.22 || mod(Y + 60.65, 1.3) < 0.14 ? 'steel2' : null))); }
function arm(m, x0, x1, w) { const c = (x0 + x1) / 2; m.box(c, 0, 0, Math.abs(x1 - x0), w, 2.4, 'steel', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (Math.abs(y) < w * 0.16 ? 'team' : mod(x + 60, 2.6) < 0.2 ? 'steel2' : null) : mod(x + 60, 1.8) < 0.8 && z > 0.9 && z < 1.6 ? 'lit' : null)); }

// f: how far it has unfolded, 0 to 1. The bridge rises first, then the ring slides out of the core, then the arms with the pads, then the solar wings.
function base(a, v, f) {
  const m = new Model(), lv = v + 1, ease = (p, q) => { const t = Math.max(0, Math.min(1, ((f == null ? 1 : f) - p) / (q - p))); return t * t * (3 - 2 * t); };
  const up = ease(0, 0.3), ring = 11.5 + 10.5 * ease(0.12, 0.6), reach = ease(0.45, 0.85), sun = ease(0.65, 1), down = 13 * (up - 1);
  m.turned(0, 0, a + LEAN, () => {
    // ---------- 1: the core, a garden under glass, a ring of homes ----------
    m.cyl(0, 0, -12, 4, 4, 'iron', 7); m.cyl(0, 0, -8, 8, 8, 'steel2', 14, windows(1.1, 2)); m.ball(0, 0, -12, 3, 'cool');
    m.block(0, 0, 0, 14.6, 3.2, 20, 'steel', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (mod(ang(x, y) * 10, 1) < 0.06 ? 'steel2' : Math.hypot(x, y) > 12.4 ? 'team' : null) : z > 1 && z < 2 && mod(ang(x, y) * 60, 1) < 0.6 ? 'lit' : null));
    m.cyl(0, 0, 3.2, 10.6, 1, 'white', 10, (x, y) => (mod(ang(x, y) * 20, 1) < 0.1 ? 'steel2' : null));
    // the garden: a little green world with a lake, under ribs of glass
    m.ball(0, 0, 2.4, 9, 'glass', (x, y, z, nx, ny, nz) => { const e = Math.asin(Math.max(-1, Math.min(1, nz))); if (mod(ang(x, y) * 10, 1) < 0.05 + 0.06 * nz || mod(e, 0.42) < 0.035) return 'white'; const n = noise(x * 0.42 + 9, y * 0.42 + 3, 4); return n > 0.52 ? (noise(x * 1.2, y * 1.2, 7) > 0.5 ? 'leaf' : 'leaf2') : n > 0.36 ? 'leaf2' : null; });
    m.ball(0, 0, 11.4, 0.6, 'white');
    for (let i = 0; i < 36; i++) { const p = on(i / 36 * TAU, ring, 1.4), q = on((i + 1) / 36 * TAU, ring, 1.4), t = (i + 0.5) / 36 * TAU + m.turn; m.rod(p, q, 2.1, 2.1, i % 6 < 2 ? 'team' : 'white', (x, y, z) => { const u = y * Math.cos(t) - x * Math.sin(t) + 1.92; return mod(u, 1.28) < 0.62 && z > 1.75 && z < 2.5 ? 'lit' : u < 0.2 ? 'steel2' : null; }); }
    for (let i = 0; i < 6; i++) { const b = (i + 0.5) / 6 * TAU; if (ring > 15) beam(m, on(b, 13, 1.4), on(b, ring - 1.6, 1.4), 1.6, 1.6, 'steel2'); }
    // the bridge, behind the garden
    m.box(0, -15, down * 0.3, 11, 7, 4.4, 'steel', windows(0.9, 1.5, 0.6)); m.taper(0, -15.4, 4.4 + down, 8, 5.4, 6.4, 0.8, 'white', windows(0.8, 1.5, 0.5)); m.box(0, -15, 10.8 + down, 9.6, 4.6, 2, 'white', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (Math.abs(x) > 3.6 ? 'team' : null) : z > 0.5 && z < 1.6 ? (mod(x + y + 40, 1.1) < 0.16 ? 'iron' : 'cool') : null));
    m.box(0, -15.6, 12.8 + down, 5, 2.8, 0.9, 'team'); m.rod([-2.6, -15.6, 13 + down], [-2.6, -15.6, 20 + down], 0.3, 0.1, 'steel'); m.ball(-2.6, -15.6, 20 + down, 0.45, 'rlamp'); m.rod([2.4, -15.6, 13.6 + down], [2.4, -15.6, 15.4 + down], 0.3, 0.3, 'steel'); m.rod([2.4, -15.2, 15.6 + down], [2.4, -13.6, 16.6 + down], 0.4, 2.3, 'white');
    if (reach > 0.05) both(g => { arm(m, g * 14, g * (14 + 14 * reach), 4.6); pad(m, g * (17.5 + 14 * reach), 0, 6); }); if (sun > 0.05) both(g => wing(m, g * 15.6, -17.6, g, sun));
    // ---------- 2: four turrets around the ring ----------
    if (lv > 1) for (const [x, y, b] of [[17.4, 14.6, 0.7], [-17.4, 14.6, 2.45], [22.6, -7, -0.35], [-22.6, -7, 3.5]]) { m.cyl(x, y, 0, 4, 4.4, 'steel2', 3.6, (X, Y, Z) => (Z > 3 && Z < 3.9 ? 'team' : null)); m.cyl(x, y, 4.4, 3.2, 0.5, 'iron'); turret(m, x, y, 4.8, b, 2); }
    // ---------- 3: the shipyard on the right, with a ship on the slip ----------
    if (lv > 2) {
      beam(m, [36, 0, 1.2], [42, 0, 1.2], 4, 2, 'steel2'); m.box(50, 0, -0.6, 19, 17, 1.2, 'dark', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (mod(x + 60, 3) < 0.2 || mod(y + 60, 3) < 0.2 ? 'iron' : null) : 'yellow'));
      both(g => { m.box(50, g * 8, 0.6, 19, 1.8, 2, 'yellow', (x, y, z, nx, ny, nz) => (nz > 0.5 ? null : mod(x + z, 2) < 1 ? 'dark' : null)); for (const x of [42, 50, 58]) { m.box(x, g * 8, 2.6, 1.3, 1.3, 8, 'steel', (X, Y, Z) => (mod(Z, 1.6) < 0.3 ? 'iron' : null)); m.ball(x, g * 8, 11.4, 0.45, 'lit'); } beam(m, [41.4, g * 8, 10.4], [58.6, g * 8, 10.4], 1.1, 1.1, 'yellow'); });
      beam(m, [45.6, -8.6, 11.4], [45.6, 8.6, 11.4], 1.8, 1.2, 'orange'); m.box(45.6, -1.4, 9.4, 2.2, 2.2, 1.6, 'iron'); m.rod([45.6, -1.4, 9.4], [45.6, -1.4, 5.6], 0.14, 0.14, 'black');
      // a starship, half of its plates still missing
      prism(m, [[58.4, -0.6], [58.4, 0.6], [53, 2.8], [43.6, 3.2], [42.4, 2], [42.4, -2], [43.6, -3.2], [53, -2.8]], 1.6, 2.4, 'white', 0.8, (x, y, z, nx, ny, nz) => (x > 5.6 ? 'team' : x < 0.6 && mod(x, 1.5) < 0.9 && nz > 0.3 ? 'dark' : mod(x, 2.6) < 0.16 ? 'steel2' : null)); both(g => prism(m, (g > 0 ? [[50, 3], [46, 6.4], [43, 6.6], [43.4, 3]] : [[43.4, -3], [43, -6.6], [46, -6.4], [50, -3]]), 2, 0.7, 'team', 0.2)); m.ball(47, 1.6, 4.4, 0.6, 'hot');
    }
    // ---------- 4: shield towers, and their generator on the left ----------
    if (lv > 3) {
      for (let i = 0; i < 8; i++) { const b = (i + 0.5) / 8 * TAU + 0.02, p = on(b, 27.4, 0), w = mod(b, TAU); if (Math.abs(Math.sin(b)) < 0.2 || (w > 4.1 && w < 5.3)) continue; beam(m, on(b, 23, 1.4), on(b, 27.4, 1.4), 1.6, 1.4, 'steel2'); m.cyl(p[0], p[1], 0, 1.7, 2, 'iron', 1.5); m.cyl(p[0], p[1], 2, 1.2, 4.6, 'white', 0.7, (x, y, z) => (mod(z, 1.5) < 0.6 ? 'cool' : null)); m.ball(p[0], p[1], 7.8, 1.5, 'cool'); }
      beam(m, [-37, 0, 1.2], [-42, 0, 1.2], 4, 2, 'steel2'); m.block(-48, 0, -1, 8.4, 2.4, 12, 'steel', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (Math.hypot(x, y) > 7 ? 'team' : null) : mod(ang(x, y) * 24, 1) < 0.5 ? 'cool' : null)); m.cyl(-48, 0, 1.4, 6, 1.2, 'iron', 5.4);
      m.ball(-48, 0, 5.4, 4.8, 'cool', (x, y, z, nx, ny, nz) => (mod(ang(nx, ny) * 8, 1) < 0.14 || Math.abs(nz - 0.1) < 0.07 || Math.abs(nz - 0.62) < 0.05 ? 'white' : null));
      for (let i = 0; i < 4; i++) { const b = (i + 0.5) / 4 * TAU, c = Math.cos(b), s = Math.sin(b); m.pipe([[-48 + c * 7, s * 7, 1.4], [-48 + c * 7.4, s * 7.4, 6.4], [-48 + c * 4.6, s * 4.6, 10.6]], 0.7, 'white'); m.ball(-48 + c * 4.4, s * 4.4, 10.8, 0.9, 'cool'); }
    }
    // ---------- 5: the platform of the great gun in front, fed by two reactors ----------
    if (lv > 4) {
      beam(m, [0, 23, 1], [0, 29, 1], 7, 2.6, 'steel2'); m.block(0, 36, -2, 10.4, 4.4, 12, 'steel', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (Math.hypot(x, y) > 9 ? 'team' : mod(ang(x, y) * 12, 1) < 0.07 ? 'steel2' : null) : z > 2 && z < 3.2 && mod(ang(x, y) * 36, 1) < 0.55 ? 'lit' : null)); m.cyl(0, 36, 2.4, 7.4, 1.6, 'iron', 6.8); m.cyl(0, 36, 4, 6.4, 0.4, 'cool', 6.2);
      both(g => { m.cyl(g * 13, 31, -1, 4, 3, 'steel2', 3.8); m.cyl(g * 13, 31, 2, 3, 5, 'hot', 3, (x, y, z) => (mod(z, 1.7) < 0.75 || mod(ang(x, y) * 8, 1) < 0.16 ? 'iron' : null)); m.cyl(g * 13, 31, 7, 3.6, 1, 'white', 2.6); m.pipe([[g * 11, 29, 1], [g * 8, 26, 1.6], [g * 6, 24, 1.6]], 0.8, 'copper'); m.pipe([[g * 10, 32.4, 3], [g * 8.4, 33.6, 3], [g * 6.4, 34.6, 3]], 0.9, 'copper'); });
    }
  });
  return { m };
}

// the great gun alone: it turns on its platform
function bgun(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    m.block(-1, 0, 0, 5.4, 2, 10, 'steel2'); prism(m, [[6, -3.4], [6, 3.4], [-4, 5.2], [-9, 4.4], [-9, -4.4], [-4, -5.2]], 1.6, 5, 'steel', 1.2, plates('steel', 'steel2', 2.6, (x, y, z, nx, ny, nz) => (nz > 0.9 && Math.abs(y) < 1.4 ? 'team' : null)));
    both(g => { m.box(-2, g * 4.6, 2.4, 7, 1, 2.6, 'team'); m.box(15, g * 2.1, 3.6, 18, 0.9, 2.4, 'steel', x => (mod(x, 3) < 0.4 ? 'iron' : null)); });
    m.rod([4, 0, 4.8], [25, 0, 4.8], 2, 1.5, 'steel2', x => (mod(x + 60, 3.4) < 0.9 ? 'iron' : null)); for (const x of [9, 14, 19]) m.rod([x, 0, 4.8], [x + 1.1, 0, 4.8], 2.5, 2.5, 'cool'); m.rod([25, 0, 4.8], [28, 0, 4.8], 2, 2.6, 'white'); m.rod([28, 0, 4.8], [28.3, 0, 4.8], 2.1, 1.8, 'cool');
    m.cyl(-6, 0, 6.6, 2.2, 1.8, 'iron', 1.8); m.cyl(-6, 0, 8.2, 1.4, 0.4, 'hot');
  });
  return { m };
}

// the ship that carries the folded base: the garden in the middle, everything else packed around it
function ark(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    prism(m, [[26, -3], [26, 3], [18, 8], [-18, 9.4], [-24, 7], [-24, -7], [-18, -9.4], [18, -8]], 0, 4.4, 'steel', 1.4, plates('steel', 'steel2', 3.4, (x, y, z, nx, ny, nz) => (x > 19 ? 'team' : nz < 0.8 && z > 1.4 && z < 2.4 && mod(x, 1.4) < 0.7 ? 'lit' : null)));
    // folded ring and solar wings along both sides
    both(g => {
      for (let i = 0; i < 4; i++) m.rod([-16 + i * 8, g * 10.6, 2.6], [-9.4 + i * 8, g * 10.6, 2.6], 2.1, 2.1, i % 2 ? 'team' : 'white', (x, y, z) => (mod(x, 1.2) < 0.6 && z > 3 && z < 3.8 ? 'lit' : null)); for (const x of [-12, 0, 11]) beam(m, [x, g * 7, 2.4], [x, g * 10.6, 2.4], 1.4, 1.4, 'iron');
      m.box(-8, g * 5.4, 4.4, 18, 2.6, 2.4, 'cell', (x, y, z, nx, ny, nz) => (mod(x + 60, 2.4) < 0.24 || mod(z, 0.8) < 0.14 ? 'white' : null)); engine(m, -25, g * 4.4, 2.6, 2.6, 4); engine(m, -22, g * 10.6, 2.6, 2, 5);
    });
    m.cyl(4, 0, 4.2, 8, 1.2, 'white', 7.4); m.ball(4, 0, 3.6, 6.8, 'glass', (x, y, z, nx, ny, nz) => { if (mod(ang(nx, ny) * 8, 1) < 0.06 + 0.06 * nz) return 'white'; const n = noise(x * 0.5 + 9, y * 0.5 + 3, 4); return n > 0.46 ? 'leaf' : n > 0.36 ? 'leaf2' : null; });
    m.box(17, 0, 4.4, 5.4, 7, 2.6, 'white', (x, y, z, nx, ny, nz) => (nz < 0.5 && z > 5.2 && z < 6.4 ? (mod(y + x, 1.2) < 0.2 ? 'iron' : 'cool') : nz > 0.5 ? 'team' : null)); m.box(-18, 0, 4.4, 6, 7, 4, 'steel2', windows(0.9, 1.4)); m.rod([-18, 0, 8.4], [-18, 0, 13], 0.3, 0.1, 'steel'); m.ball(-18, 0, 13, 0.4, 'rlamp'); engine(m, -25.4, 0, 2.8, 2.8, 4);
  });
  return { m };
}

const FLY = {
  ark: { make: ark, box: { w: 56, h: 50, ax: 28, ay: 29 }, dirs: 24, len: 50, eng: [[-27, 4.4, 2.6, 2.4], [-27, -4.4, 2.6, 2.4], [-27.4, 0, 2.8, 2.6], [-24, 10.6, 2.6, 1.8], [-24, -10.6, 2.6, 1.8]], sheet: 'base' },
  base: { make: base, box: { w: 124, h: 92, ax: 60, ay: 45 }, dirs: 1, n: 5, len: 70, eng: [], s: 5, sheet: 'base' },
  // the pictures of the base unfolding
  bopen: { make: (a, v) => base(a, 0, v / 35), box: { w: 88, h: 64, ax: 44, ay: 35 }, dirs: 1, n: 36, len: 70, eng: [], s: 3.6, sheet: 'base' },
  bgun: { make: bgun, box: { w: 62, h: 52, ax: 31, ay: 29 }, dirs: 32, len: 36, eng: [], tip: [28.3, 0, 4.8], sheet: 'base' }
};
module.exports = { FLY };
