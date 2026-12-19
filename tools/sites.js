'use strict';
// Colony, space port, defense post, missile defense, shield generator and asteroid mine. Every level adds to the same site.
const { Model, spot, noise } = require('./scene.js');
const { TAU, mod, pick, walls, stripes, rings, slabs, truck, container, lampPost, acUnit, tank, chimney, heap, fence, yard, road } = require('./buildings.js').kit;
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };

// a square beam from a to b, w wide, h thick
function beam(m, a, b, w, h, mt, pat) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), n = d.map(v => v / L), s = norm([-n[1], n[0], 0]), u = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]], c = a.map((v, i) => (v + b[i]) / 2), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const pl = []; for (const [v, r] of [[n, L / 2], [s, w / 2], [u, h / 2]]) for (const g of [1, -1]) pl.push([v[0] * g, v[1] * g, v[2] * g, dot(v, c) * g + r]);
  return m.solid(pl, c, Math.hypot(L, w, h) / 2 + 0.01, mt, pat, c[2]);
}
// a flat shape with a slanted rim: points anticlockwise as seen from above, q: how far the top draws in
function prism(m, pts, z, h, mt, q, pat) {
  const c = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length, z + h / 2], pl = [[0, 0, 1, z + h], [0, 0, -1, -z]];
  let R = 0;
  pts.forEach((p, i) => { const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - p[0], b[1] - p[1]), n = norm([(b[1] - p[1]) / l * h, -(b[0] - p[0]) / l * h, q || 0]); pl.push([...n, n[0] * p[0] + n[1] * p[1] + n[2] * z]); R = Math.max(R, Math.hypot(p[0] - c[0], p[1] - c[1])); });
  return m.solid(pl, c, Math.hypot(R, h / 2) + 0.01, mt, pat, z);
}

// ---------- colony ----------
function tree(m, x, y, s) { m.rod([x, y, 0], [x, y, 1.2 * s], 0.22 * s, 0.16 * s, 'rust'); m.ball(x, y, 1.9 * s, 1.1 * s, 'leaf'); m.ball(x + 0.5 * s, y + 0.3 * s, 2.5 * s, 0.75 * s, 'leaf2'); }
function house(m, x, y, a, w, d, roof) {
  m.turned(x, y, a, () => { m.box(0, 0, 0, w, d, 2.6, 'wall', walls({ z0: 0.9, st: 4, wh: 1, w: 1.7, h: 2.6, lit: 0.55 })); m.ridge(0, 0, 2.6, w + 0.8, d + 0.9, 1.9, roof || 'team', (X, Y, Z, nx) => (Math.abs(nx) > 0.5 ? 'wall2' : mod(Z, 0.5) < 0.1 ? (roof ? 'roof2' : 'team2') : null)); m.box(-w * 0.25, -d * 0.2, 3.6, 0.7, 0.7, 1.5, 'brick'); m.box(w * 0.12, d / 2 + 0.05, 0, 0.9, 0.2, 1.7, 'iron'); });
}
function flats(m, x, y, w, d, h, o) {
  o = o || {}; m.box(x, y, 0, w + 0.8, d + 0.8, 0.7, 'concrete2');
  m.box(x, y, 0.7, w, d, h, o.m || 'wall', walls({ z0: 0.9, st: 2, rows: 30, wh: 1.15, w: 1.7, h, band: 0.9, lit: o.lit || 0.4 }));
  m.box(x, y, h + 0.7, w + 0.3, d + 0.3, 0.35, 'roof'); acUnit(m, x - w * 0.2, y - d * 0.15, h + 1, 1.5); m.box(x + w * 0.25, y, h + 1, 1.6, 1.8, 1.2, 'wall2');
}
function dome(m, x, y, r) {
  m.block(x, y, 0, r * 1.14, 0.9, 16, 'concrete2'); m.cyl(x, y, 0.9, r * 1.03, 0.5, 'team');
  m.ball(x, y, 1, r, 'glass', (X, Y, Z, nx, ny, nz) => { const a = Math.atan2(Y, X), e = Math.asin(Math.max(-1, Math.min(1, nz))); if (mod(a, TAU / 12) < 0.05 + 0.05 * nz || mod(e, 0.36) < 0.045) return 'white'; const n = noise(X * 0.8 + 9, Y * 0.8 + 3, 4); return nz < 0.85 && n > 0.55 ? 'leaf' : n > 0.42 ? 'leaf2' : null; });
  m.ball(x, y, r + 1, 0.5, 'white'); m.lamp(x, y + r * 1.2, 2, '#bff0d0', 5);
}
function colony(lv) {
  const m = new Model(), red = [], [cx, cy, W, D] = [[0, 3, 26, 22], [0, 0, 28, 28], [-2, 0, 40, 28], [-2, -3, 42, 36], [-1, -2, 50, 40]][lv - 1];
  yard(m, cx, cy, W, D); m.pad(cx, cy + 0.5, W - 4, D - 5, 'concrete', { edge: 1, worn: 2.6, round: 3, a: 0.9, pat: slabs(3) });
  road(m, cx, 10.6, W + 5, 3.4); m.turned(1.8, 1, Math.PI / 2, () => road(m, 0, 0, 20, 2.4));
  for (const [x, y, w, d] of [[-9, 6.4, 5, 2], [6, 2.8, 4, 2], [-4, -5, 8, 2]]) m.pad(x, y, w, d, 'leaf', { edge: 0.5, worn: 0.8, round: 0.8 });
  house(m, -7, 1.2, 0.05, 5, 4); house(m, -2.2, -1.6, 1.55, 4.4, 3.6); house(m, 6.4, -0.4, 0.04, 5.2, 4); house(m, -3.4, 6, 0, 4.8, 3.6);
  // a glasshouse full of green
  m.box(8, 5.8, 0, 8.6, 4.4, 0.5, 'concrete2'); m.rod([4, 5.8, 0.5], [12, 5.8, 0.5], 2, 2, 'glass', (X, Y, Z, nx) => (Math.abs(nx) > 0.9 ? 'wall2' : mod(X, 1.4) < 0.16 ? 'white' : noise(X * 1.1, Y * 1.1 + 5, 2) > 0.48 ? 'leaf' : null));
  // the water tower
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.rod([-11 + a * 1.2, -3 + b * 1.2, 0], [-11 + a, -3 + b, 5.4], 0.2, 0.2, 'iron');
  m.cyl(-11, -3, 5.4, 2, 2.8, 'white', 2, rings([[0.9, 1.9, 'team']])); m.cyl(-11, -3, 8.2, 2.2, 1.2, 'roof', 0.1);
  tree(m, -10, 6.2, 1); tree(m, -8, 6.6, 0.8); tree(m, 4.3, 2.8, 0.9); tree(m, 12.4, 2.6, 0.9); lampPost(m, -0.8, 8.4, 4); truck(m, -9, 10.6, 0, 'white');
  if (lv >= 2) { flats(m, -3, -9.4, 8, 5, 9); flats(m, 7.6, -8, 6.4, 5.4, 7, { m: 'wall2' }); tree(m, 2.6, -5, 1); tree(m, 11.6, -4, 1); }
  if (lv >= 3) { dome(m, -16, 0, 5.6); house(m, 14, 6, 0.04, 4.6, 4, 'brick'); house(m, 14.2, 0.8, 0, 4.6, 3.8); tree(m, -17, 7.6, 1); tree(m, -14.4, 7.9, 0.8); lampPost(m, -12, 8.4, 4); }
  if (lv >= 4) { flats(m, -11.4, -13, 6.6, 6, 17, { lit: 0.5 }); flats(m, 5, -16, 7, 5.6, 13, { m: 'steel2', lit: 0.5 }); m.rod([-11, -13.4, 18.8], [-11, -13.4, 24], 0.2, 0.08, 'steel'); red.push([-11, -13.4, 24]); truck(m, 11, 10.6, 0, 'orange'); }
  if (lv >= 5) {
    // the tall one, glass up to the crown
    const x = 15.6, y = -11.6, sk = (X, Y, Z, nx, ny, nz) => { if (nz > 0.8) return null; const u = Math.abs(nx) > 0.5 ? Y : X; if (mod(Z, 1.7) < 0.35) return 'steel2'; if (mod(u + 30, 1.5) < 0.16) return 'steel'; return pick(Math.floor(u / 1.5) + Math.floor(Z / 1.7) * 17, Math.abs(nx) > 0.5 ? 3 : 8) < 0.3 ? 'lit' : 'pane'; };
    m.box(x, y, 0, 10, 10, 1.4, 'concrete2'); m.taper(x, y, 1.4, 8, 8, 15, 0.5, 'steel', sk); m.box(x, y, 16.4, 7.4, 7.4, 0.9, 'team'); m.taper(x, y, 17.3, 6, 6, 8, 0.6, 'steel', sk); m.box(x, y, 25.3, 5.2, 5.2, 0.8, 'team'); m.taper(x, y, 26.1, 3.6, 3.6, 3, 1.2, 'steel'); m.rod([x, y, 29], [x, y, 35], 0.24, 0.08, 'steel'); red.push([x, y, 35]);
    // a landing pad beside the dome
    m.block(-19.6, -10, 0, 3.9, 1.2, 8, 'concrete', (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? (Math.hypot(X, Y) > 2.9 && Math.hypot(X, Y) < 3.4 ? 'yellow' : (Math.abs(Math.abs(X) - 0.9) < 0.25 && Math.abs(Y) < 1.5) || (Math.abs(Y) < 0.25 && Math.abs(X) < 0.9) ? 'team' : null) : null));
    tree(m, 19, 2, 1.1); tree(m, 20.4, 5, 0.9);
  }
  for (const r of red) m.ball(...r, 0.36, 'rlamp');
  // the street, for the little cars
  return { m, red: red.map(r => spot(...r)), street: [spot(cx - W / 2 - 1, 11.7, 0.2), spot(cx + W / 2 + 1, 11.7, 0.2)] };
}

// ---------- space port ----------
// a round landing pad; returns where its lamps are
function landing(m, x, y, r) {
  m.block(x, y, 0, r * 1.08, 1, 8, 'concrete2'); m.block(x, y, 1, r, 0.4, 8, 'concrete', (X, Y, Z, nx, ny, nz) => { if (nz < 0.5) return 'team'; const d = Math.hypot(X, Y); return d > r * 0.74 && d < r * 0.86 ? 'team' : d < r * 0.5 && d > r * 0.44 ? 'yellow' : mod(X + 90, 2.6) < 0.12 || mod(Y + 90, 2.6) < 0.12 ? 'concrete2' : null; });
  const L = []; for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, X = x + Math.cos(a) * r * 0.93, Y = y + Math.sin(a) * r * 0.93; m.ball(X, Y, 1.5, 0.3, 'dark'); L.push(spot(X, Y, 1.6)); }
  return L;
}
function shuttle(m, x, y, z, a, s) {
  m.turned(x, y, a, () => {
    m.rod([-3.6 * s, 0, z + 1.5 * s], [2.4 * s, 0, z + 1.5 * s], 1.3 * s, 1.2 * s, 'white', X => (X > 1.6 * s ? 'team' : null)); m.rod([2.4 * s, 0, z + 1.5 * s], [4.8 * s, 0, z + 1.1 * s], 1.2 * s, 0.3 * s, 'white'); m.box(2.1 * s, 0, z + 2.2 * s, 1.2 * s, 1.3 * s, 0.6 * s, 'pane');
    for (const g of [-1, 1]) { prism(m, g > 0 ? [[-3.4 * s, 1 * s], [1.2 * s, 1 * s], [-1.8 * s, 4.2 * s], [-3.4 * s, 4.2 * s]] : [[-3.4 * s, -4.2 * s], [-1.8 * s, -4.2 * s], [1.2 * s, -1 * s], [-3.4 * s, -1 * s]], z + 1 * s, 0.4 * s, 'team'); m.rod([-4.5 * s, g * 0.8 * s, z + 1.5 * s], [-3.4 * s, g * 0.8 * s, z + 1.5 * s], 0.75 * s, 0.6 * s, 'iron'); m.rod([-1.6 * s, g * s, z], [-1.6 * s, g * 0.9 * s, z + s], 0.14 * s, 0.14 * s, 'iron'); }
    m.rod([2 * s, 0, z], [2 * s, 0, z + s], 0.14 * s, 0.14 * s, 'iron'); m.box(-3 * s, 0, z + 2.4 * s, 1.5 * s, 0.35 * s, 1.9 * s, 'team');
  });
}
function station(lv) {
  const m = new Model(), [cx, cy, W, D] = [[0, 0, 28, 24], [1.5, 1, 32, 27], [-2, -1, 42, 32], [-4.6, 0, 48, 34], [-2, -1, 56, 36]][lv - 1], red = [], weld = [];
  yard(m, cx, cy, W, D); m.pad(cx, cy + 0.5, W - 4, D - 5, 'concrete', { edge: 0.8, worn: 2.4, round: 2, a: 0.95, pat: slabs(4) });
  const lamps = [landing(m, -5, 4.4, 6.6)]; shuttle(m, -5, 4.4, 1.4, 0.5, 1.15);
  // the terminal: a long glass front under a wide roof
  m.box(5, -4.6, 0, 13, 6, 4, 'wall', walls({ dado: 'concrete2', dz: 0.8, z0: 1, st: 5, wh: 2.2, w: 1.5, h: 4, lit: 0.65 })); m.box(5, -4.2, 4, 14.4, 7.6, 0.6, 'team'); m.box(5, -4.6, 4.6, 12, 5, 0.5, 'roof'); acUnit(m, 2.4, -5, 5.1, 1.7); acUnit(m, 7.4, -5, 5.1, 1.7);
  // the control tower
  const tx = -5.4, ty = -8; m.cyl(tx, ty, 0, 2.3, 0.8, 'concrete2'); m.cyl(tx, ty, 0.8, 1.6, 9.4, 'wall', 1.25, (X, Y, Z) => (mod(Z, 2.4) < 0.16 ? 'wall2' : null)); m.block(tx, ty, 10.2, 2.1, 0.8, 8, 'team'); m.block(tx, ty, 11, 2.7, 1.8, 8, 'pane', (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? null : mod(Math.atan2(Y, X) * 8 / TAU, 1) < 0.08 ? 'white' : 'lit')); m.block(tx, ty, 12.8, 3, 0.5, 8, 'roof'); m.rod([tx, ty, 13.3], [tx, ty, 17], 0.16, 0.08, 'steel'); red.push([tx, ty, 17]);
  lampPost(m, 4, 3.4, 4.4);
  if (lv >= 2) { lamps.push(landing(m, 10, 7, 5)); container(m, 2.6, 9.6, 0, 0.1, 'orange'); container(m, 2.8, 9.6, 2.3, 0.04, 'blue'); container(m, 2.2, 12.4, 0, 0.1, 'white'); truck(m, 14.4, -0.4, 1.57, 'white'); }
  if (lv >= 3) {
    // the hangar: a round roof over a lit hall
    const x = -15.4, y = -6; m.box(x, y, 0, 11, 13, 1.8, 'concrete2'); m.rod([x, y - 6.5, 1.6], [x, y + 6.4, 1.6], 5.5, 5.5, 'steel2', (X, Y, Z, nx, ny) => (ny > 0.9 ? (mod(X + 50, 1.9) < 0.22 || mod(Z + 50, 2.4) < 0.2 ? 'iron' : Math.hypot(X, Z - 5.5) > 4.9 ? 'team' : 'lit') : mod(Y + 50, 5.4) < 1.2 ? 'team' : mod(Y + 50, 1.8) < 0.2 ? 'steel' : null)); m.lamp(x, y + 9, 3, '#ffcf8a', 16);
    shuttle(m, x + 0.2, 6.4, 0, 1.57, 0.8); tank(m, 14.4, -9.6, 2.2, 5); tank(m, 14.6, -4.6, 2, 4.4);
  }
  if (lv >= 4) {
    // the yard where warships are built
    const x = -18, y = 9.6; m.pad(x, y, 18, 7.4, 'asphalt', { edge: 0.5 });
    prism(m, [[x - 7, y - 1.8], [x + 3, y - 1.8], [x + 7.6, y], [x + 3, y + 1.8], [x - 7, y + 1.8]], 1.4, 1.7, 'steel', 0.6, X => (X > 1.4 ? 'iron' : mod(X, 1.7) < 0.14 ? 'dark' : null)); m.box(x - 3.4, y, 3.1, 4, 2, 1.1, 'team'); for (const q of [-5, 0, 4]) m.box(x + q, y, 0, 0.8, 3, 1.5, 'iron');
    for (const q of [-6, 2.4]) { for (const g of [-1, 1]) m.rod([x + q, y + g * 3.4, 0], [x + q, y + g * 3.2, 6.6], 0.34, 0.3, 'yellow'); m.box(x + q, y, 6.6, 1, 7.6, 0.8, 'yellow', stripes('yellow', 'dark', 0.8)); m.rod([x + q, y + 0.6, 4.4], [x + q, y + 0.6, 6.6], 0.09, 0.09, 'black'); weld.push([x + q + 2.4, y + 1.6, 3]); }
  }
  if (lv >= 5) {
    // a rocket on its stand beside the launch tower
    const x = 19.6, y = -2.4; m.block(x, y, 0, 4.8, 1.2, 8, 'concrete2', (X, Y, Z, nx, ny, nz) => (nz > 0.5 && Math.hypot(X, Y) < 2.4 ? 'black' : null)); m.cyl(x, y, 1.6, 1.7, 11, 'white', 1.7, rings([[1.4, 2.6, 'team'], [6.6, 7, 'dark'], [9, 10.4, 'team']])); m.cyl(x, y, 12.6, 1.7, 3.6, 'white', 0.2); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.6, X = x + Math.cos(a) * 2.2, Y = y + Math.sin(a) * 2.2; m.cyl(X, Y, 1.4, 0.75, 6, 'steel', 0.7); m.cyl(X, Y, 7.4, 0.7, 1.4, 'red', 0.1); }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.rod([x + a * 1.1, y - 5 + b * 1.1, 0], [x + a * 1.1, y - 5 + b * 1.1, 16], 0.2, 0.2, 'red'); for (let z = 2; z < 16; z += 2) m.box(x, y - 5, z, 2.6, 2.6, 0.24, 'iron'); m.box(x, y - 3.2, 10, 1, 3, 0.5, 'yellow'); m.rod([x, y - 5, 16], [x, y - 5, 19], 0.14, 0.08, 'steel'); red.push([x, y - 5, 19]);
  }
  for (const r of red) m.ball(...r, 0.36, 'rlamp');
  return { m, red: red.map(r => spot(...r)), lamps, weld: weld.map(r => spot(...r)) };
}

// ---------- defense post ----------
function gun(m, x, y, z, a, s, two) {
  m.turned(x, y, a, () => { m.cyl(0, 0, z, 2.1 * s, 0.7 * s, 'iron'); prism(m, [[2 * s, -s], [2 * s, s], [0.4 * s, 1.9 * s], [-2.2 * s, 1.6 * s], [-2.2 * s, -1.6 * s], [0.4 * s, -1.9 * s]], z + 0.7 * s, 1.7 * s, 'team', 0.5 * s, (X, Y, Z, nx, ny, nz) => (nz > 0.9 && Math.abs(Y) < 0.75 * s ? 'steel2' : nz < 0.9 && Z < 0.5 * s ? 'iron' : null)); for (const g of two ? [-0.7, 0.7] : [0]) { m.rod([1.6 * s, g * s, z + 1.5 * s], [6 * s, g * s, z + 2.1 * s], 0.34 * s, 0.28 * s, 'steel2'); m.rod([5.7 * s, g * s, z + 2.06 * s], [6.6 * s, g * s, z + 2.18 * s], 0.46 * s, 0.46 * s, 'iron'); } m.box(-s, 0, z + 2.4 * s, 1.1 * s, 1.1 * s, 0.4 * s, 'iron'); });
}
function tankUnit(m, x, y, a) { m.turned(x, y, a, () => { for (const g of [-1, 1]) m.box(0, g * 1.35, 0.1, 5.4, 0.9, 1.1, 'dark', X => (mod(X, 0.7) < 0.25 ? 'iron' : null)); m.taper(0, 0, 0.6, 5, 2.6, 1.1, 0.4, 'armor'); }); gun(m, x, y, 1.7, a + 0.3, 0.62); }
function defense() {
  const m = new Model(), R = 11.4;
  yard(m, 0, 1, 34, 30, { round: 12 }); m.pad(0, 0, 25, 25, 'concrete', { edge: 0.8, worn: 1.6, round: 11, pat: slabs(3) }); road(m, 6, 14, 24, 3.2);
  // eight stretches of wall with teeth, and a tower at every second corner
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * TAU; m.turned(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93, a + Math.PI / 2, () => {
      if (i === 1) { for (const g of [-1, 1]) m.box(g * 3.2, 0, 0, 1.8, 2.2, 4, 'concrete'); m.box(0, 0, 3.2, 5, 1.6, 0.9, 'yellow', stripes('yellow', 'dark', 0.9)); return; }
      m.taper(0, 0, 0, 8.8, 2.6, 2.8, 0.5, 'concrete', (X, Y, Z, nx, ny, nz) => (nz < 0.5 && Z > 1.5 && Z < 2.2 ? 'team' : mod(X, 2.2) < 0.1 ? 'concrete2' : null)); for (let q = -3; q <= 3; q += 2) m.box(q, -0.5, 2.8, 1.1, 0.8, 0.9, 'concrete2');
    });
    if (i % 2 === 0) { const b = i / 8 * TAU + 0.02, x = Math.cos(b) * R, y = Math.sin(b) * R; m.block(x, y, 0, 2.5, 4.4, 8, 'concrete'); m.block(x, y, 4.4, 2.8, 0.6, 8, 'team'); gun(m, x, y, 5, b, 0.62); }
  }
  // the bunker in the middle with the heavy gun
  m.block(0, 0, 0, 6.4, 2.4, 8, 'concrete2', (X, Y, Z, nx, ny, nz) => (nz < 0.5 && Z > 1.1 && Z < 1.7 && mod(Math.atan2(Y, X) * 8 / TAU, 1) < 0.7 ? 'lit' : null)); m.block(0, 0, 2.4, 5, 1.6, 8, 'concrete'); gun(m, 0, 0, 4, 0.25, 1.5, true);
  m.rod([-5, -3.6, 0], [-5, -3.6, 12], 0.16, 0.1, 'steel'); m.box(-3.4, -3.6, 9.6, 3, 0.16, 1.9, 'team');
  // sandbags, tank traps and a tank on guard outside
  for (let i = 0; i < 7; i++) m.ball(-14 + i * 1.05, 10.6 + i * 0.5, 0.4, 0.72, 'sand'); for (let i = 0; i < 6; i++) m.ball(-13.4 + i * 1.05, 10.9 + i * 0.5, 1.1, 0.66, 'sand');
  for (const [x, y] of [[14.6, -5], [15.8, -0.6], [15.4, 4]]) for (const [a, b] of [[1, 0.4], [-0.5, 1], [-0.5, -1]]) m.rod([x - a, y - b, 0], [x + a, y + b, 1.9], 0.22, 0.22, 'rust');
  tankUnit(m, 3, 14.2, 0.1); truck(m, 12.4, 14, 0, 'green');
  return { m, lamp: spot(-2, 2, 8), red: [] };
}

// ---------- missile defense ----------
const PODS = [[[0, 5.4]], [[-6, 4.6], [5.4, 6]], [[-10, 3.4], [0, 6.6], [10, 4.4]], [[-13, 1], [-4.8, 7], [5, 7.4], [13.4, 1.6]], [[-16, -1.4], [-9.4, 6.4], [0, 9], [9.6, 7], [16, -0.6]]];
function pod(m, x, y, a) {
  m.pad(x, y, 8.4, 8.4, 'concrete', { edge: 0.5, round: 2, pat: (u, v) => (Math.max(Math.abs(u), Math.abs(v)) > 3.5 && mod(u + v + 60, 1.6) < 0.8 ? 'yellow' : null) });
  m.turned(x, y, a, () => {
    m.box(-0.4, 0, 0.5, 6.2, 2.6, 0.9, 'armor'); for (const q of [-2.6, -0.8, 1.4]) for (const g of [-1, 1]) m.rod([q, g * 0.9, 0.55], [q, g * 1.4, 0.55], 0.55, 0.55, 'black'); for (const g of [-1, 1]) for (const q of [-3, 2]) m.rod([q, g * 1.2, 0.9], [q, g * 2.5, 0.1], 0.18, 0.28, 'iron');
    m.cyl(-0.6, 0, 1.4, 1.3, 0.6, 'iron');
    // a box of four tubes looking up and out
    const A = [-2.6, 0, 2.2], B = [2, 0, 6.4], n = [4.6 / 6.23, 0, 4.2 / 6.23], u = [-n[2], 0, n[0]]; beam(m, A, B, 3.2, 3, 'white', (X, Y, Z) => { const d = X * n[0] + Z * n[2]; return d > 1.4 && d < 2.2 ? 'team' : d < -2 ? 'iron' : Math.abs(Y) < 0.1 ? 'wall2' : null; });
    for (const g of [-0.78, 0.78]) for (const h of [-0.72, 0.72]) { const c = [B[0] + u[0] * h, g, B[2] + u[2] * h], P = d => [c[0] + n[0] * d, c[1], c[2] + n[2] * d]; m.rod(P(-0.5), P(0.14), 0.6, 0.6, 'dark'); m.rod(P(0), P(0.7), 0.42, 0.06, 'red'); }
    m.rod([0.6, 0, 1.6], [0.4, 0, 4], 0.4, 0.3, 'steel');
  });
}
function mdefense(lv) {
  const m = new Model(), P = PODS[lv - 1], W = [24, 28, 34, 42, 48][lv - 1], D = [26, 28, 30, 32, 35][lv - 1], fy = [-1, -0.6, -0.6, -0.8, 0.6][lv - 1], red = [];
  yard(m, 0, fy, W, D); m.pad(0, -6, 18, 10, 'concrete', { edge: 0.7, worn: 1.4, round: 1.4, pat: slabs(3) });
  for (const [x, y] of P) m.turned(x / 2, (y - 6) / 2, Math.atan2(y + 6, x), () => road(m, 0, 0, Math.hypot(x, y + 6), 2.6)); m.turned(-W / 4 - 3, -6, 0, () => road(m, 0, 0, W / 2, 2.8));
  P.forEach(([x, y]) => pod(m, x, y, 0.5 - x * 0.035));
  // the command post
  m.taper(2.4, -6.6, 0, 9, 6, 2.6, 0.9, 'concrete', (X, Y, Z, nx, ny, nz) => (nz < 0.9 && Z > 1.5 && Z < 2.1 ? 'team' : null)); m.box(2.4, -6.6, 2.6, 5.6, 3.4, 1.6, 'wall2', walls({ z0: 0.5, st: 3, wh: 0.7, w: 1.4, h: 1.6, lit: 0.9 })); m.box(2.4, -6.6, 4.2, 6.2, 4, 0.4, 'roof');
  // the search radar on its post
  const rx = -5.6, ry = -7.4, rh = 4 + lv; m.block(rx, ry, 0, 2.2, 1, 8, 'concrete2'); m.cyl(rx, ry, 1, 0.8, rh, 'steel2', 0.6); m.box(rx, ry, rh + 1, 1.8, 1.8, 0.8, 'iron'); beam(m, [rx - 2.9, ry - 1.4, rh + 3], [rx + 2.9, ry + 1.4, rh + 3], 0.5, 2.2, 'steel', (X, Y, Z) => (Math.abs(Z) > 0.85 ? 'team' : mod(X, 0.8) < 0.2 ? 'iron' : null)); red.push([rx, ry, rh + 4.6]);
  if (lv >= 2) { truck(m, -10, -6, 0, 'green'); acUnit(m, 3.4, -6.6, 4.6, 1.5); }
  if (lv >= 3) { const x = 10.6, y = -8; m.box(x, y, 0, 6.4, 5, 2, 'concrete2'); prism(m, [[x - 2.8, y - 2.2], [x + 2.8, y - 2.2], [x + 2.8, y + 2.2], [x - 2.8, y + 2.2]], 2, 6, 'wall', 1.6, (X, Y, Z, nx, ny, nz) => (ny > 0.5 && Math.abs(X) < 1.7 && Z > 0.9 && Z < 5 ? (mod(X, 0.7) < 0.12 || mod(Z, 0.7) < 0.12 ? 'iron' : 'dark') : nz > 0.9 ? 'team' : null)); }
  if (lv >= 4) { const x = -14, y = -10; m.cyl(x, y, 0, 2.8, 2, 'concrete'); m.ball(x, y, 3.8, 2.9, 'white', (X, Y, Z) => (mod(Math.atan2(Y, X) * 3, 1.5708) < 0.12 || mod(Z, 1.8) < 0.12 ? 'wall2' : null)); m.cyl(x, y, 1.6, 3, 0.6, 'team'); }
  if (lv >= 5) { const x = 2, y = -12.6; m.taper(x, y, 0, 6, 5, 13, 1.1, 'wall', (X, Y, Z, nx, ny, nz) => (nz < 0.9 && mod(Z, 3) < 0.16 ? 'wall2' : null)); m.block(x, y, 13, 3.6, 3.6, 4, 'steel2', (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? 'roof' : Z > 0.5 && Z < 3.1 ? (mod(X + Y, 0.7) < 0.12 || mod(Z, 0.7) < 0.12 ? 'iron' : 'dark') : 'team')); m.rod([x, y, 16.6], [x, y, 21], 0.18, 0.08, 'steel'); red.push([x, y, 21]); fence(m, [[-W / 2 + 1, 2], [-W / 2 + 1, -6]]); fence(m, [[W / 2 - 1, 2], [W / 2 - 1, -6]]); }
  for (const r of red) m.ball(...r, 0.34, 'rlamp');
  return { m, red: red.map(r => spot(...r)), pods: P.map(([x, y]) => ({ c: spot(x + 1.6, y + 0.8, 6.4), lamp: spot(x - 1.5, y + 3.6, 1) })) };
}

// ---------- shield generator ----------
function shield(lv) {
  const m = new Model(), R = [10.4, 12.6, 15][lv - 1], N = [4, 6, 8][lv - 1], H = [10, 13, 16.4][lv - 1], tips = [];
  yard(m, 0, 1, R * 2 + 8, R * 2 + 6, { round: 12 }); m.pad(0, 0, R * 2 + 5, R * 2 + 5, 'concrete', { edge: 0.8, worn: 1.6, round: R + 2, pat: slabs(3) }); road(m, R * 0.6, R + 3.4, R * 1.6, 3); truck(m, R * 0.8, R + 3.4, 0, 'white');
  m.block(0, 0, 0, R, 1.3, 16, 'concrete2', (X, Y, Z, nx, ny, nz) => { const d = Math.hypot(X, Y); return nz < 0.5 ? null : d > R * 0.86 ? 'team' : d > R * 0.7 && d < R * 0.755 ? 'cool' : mod(Math.atan2(Y, X) * 16 / TAU, 1) < 0.06 ? 'iron' : null; });
  m.block(0, 0, 1.3, R * 0.56, 1.2, 12, 'steel2', (X, Y, Z, nx, ny, nz) => (nz > 0.5 && mod(Math.atan2(Y, X) * 12 / TAU, 1) < 0.12 ? 'dark' : null));
  // the column: coils that get narrower, light between them
  m.cyl(0, 0, 2.5, R * 0.2, H - 4, 'cool', R * 0.1); for (let i = 0, z = 2.6; z < H - 2.4; i++, z += 1.7) m.cyl(0, 0, z, R * (0.34 - i * 0.026), 0.95, i % 3 === 1 ? 'team' : 'steel', R * (0.32 - i * 0.026));
  m.cyl(0, 0, H - 1.9, 1.2, 1, 'iron', 2); m.ball(0, 0, H + 1.2, 2.2 + lv * 0.3, 'cool');
  // arms that lean in over it
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) / N * TAU, c = Math.cos(a), s = Math.sin(a), P = (d, z) => [c * d, s * d, z], h = H * 0.86;
    m.turned(c * R * 0.9, s * R * 0.9, a, () => m.box(0, 0, 0, 3, 2.6, 2.6, 'concrete', (X, Y, Z) => (Z > 1.7 ? 'team' : null)));
    m.pipe([P(R * 0.9, 2.4), P(R * 0.98, h * 0.5), P(R * 0.8, h * 0.84), P(R * 0.5, h)], 0.72, 'white'); m.rod(P(R * 0.5, h), P(R * 0.4, h + 0.2), 0.85, 0.4, 'iron'); m.ball(...P(R * 0.38, h + 0.2), 0.55, 'cool'); m.ball(...P(R * 0.98, h * 0.5), 1, 'team'); tips.push(P(R * 0.38, h + 0.2));
  }
  m.lamp(0, 0, H + 4.6, '#8fe4ff', 30); m.lamp(0, R * 0.7, 3, '#8fe4ff', 10);
  for (let i = 0; i < lv; i++) { const a = 3.6 + i * 0.42, x = Math.cos(a) * (R + 4), y = Math.sin(a) * (R + 4); m.box(x, y, 0, 4, 3.4, 3.2, 'wall', walls({ z0: 1.1, st: 4, wh: 1, w: 1.5, h: 3.2, band: 0.6, lit: 0.8 })); acUnit(m, x, y, 3.2, 1.7); }
  return { m, core: spot(0, 0, H + 1.2), tips: tips.map(t => spot(...t)), red: [] };
}

// ---------- asteroid mine ----------
function boulder(m, x, y, z, r, gold) {
  const pat = (X, Y, Z) => { const n = noise(X * 1.1 + 4, Y * 1.1, Z * 1.1 + 8); return n > 0.66 ? (gold ? 'gold' : 'copper') : n < 0.34 ? 'rock2' : null; };
  m.ball(x, y, z + r * 0.9, r, 'rock', pat); for (let i = 0; i < 6; i++) { const a = i * 1.05 + r, e = (i % 3 - 1) * 0.6; m.ball(x + Math.cos(a) * Math.cos(e) * r * 0.5, y + Math.sin(a) * Math.cos(e) * r * 0.5, z + r * 0.9 + Math.sin(e) * r * 0.5, r * (0.62 + 0.1 * (i % 2)), 'rock', pat); }
}
// the frame that holds a rock while it is cut up
function cradle(m, x, y, r, gold) {
  m.block(x, y, 0, r * 1.7, 0.9, 8, 'concrete2', (X, Y, Z, nx, ny, nz) => (nz > 0.5 && Math.hypot(X, Y) > r * 1.36 ? (mod(Math.atan2(Y, X) * 20 / TAU, 1) < 0.5 ? 'yellow' : 'dark') : null)); boulder(m, x, y, 0.9, r, gold);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); m.pipe([[x + c * r * 1.45, y + s * r * 1.45, 0.9], [x + c * r * 1.6, y + s * r * 1.6, r * 1.3], [x + c * r * 1.02, y + s * r * 1.02, r * 1.75]], 0.42, 'yellow'); m.ball(x + c * r * 1.02, y + s * r * 1.02, r * 1.75, 0.6, 'iron'); }
}
function digger(m, x, y, z, a, s) {
  m.turned(x, y, a, () => { m.box(-0.8 * s, 0, z + 0.7 * s, 5 * s, 3 * s, 2 * s, 'yellow', X => (mod(X, 1.4 * s) < 0.2 * s ? 'dark' : null)); m.box(2.4 * s, 0, z + 0.9 * s, 1.8 * s, 2.4 * s, 1.7 * s, 'team', (X, Y, Z, nx) => (nx > 0.5 && Z > 0.6 * s ? 'pane' : null)); for (const g of [-1, 1]) { m.pipe([[2.8 * s, g * 1.4 * s, z + 1.2 * s], [5 * s, g * 2 * s, z + 1.2 * s], [6.6 * s, g * 0.8 * s, z + s]], 0.3 * s, 'iron'); m.rod([-4.4 * s, g * s, z + 1.7 * s], [-3 * s, g * s, z + 1.7 * s], 0.8 * s, 0.65 * s, 'iron'); m.rod([-s, g * 1.6 * s, z], [-s, g * 1.4 * s, z + 0.8 * s], 0.16 * s, 0.2 * s, 'iron'); } });
}
function miner(lv) {
  const m = new Model(), [cx, cy, W, D] = [[0, 0, 30, 24], [1, 0, 34, 25], [1, -2, 38, 30], [2.6, -2, 42, 31], [-1, -1, 52, 34]][lv - 1], top = [], red = [], cut = [[-8.6, -1.6, 7.4]];
  yard(m, cx, cy, W, D); m.pad(cx, cy + 0.5, W - 4, D - 5, 'dirt', { edge: 1.4, worn: 2, round: 3, a: 0.85 }); m.pad(1, 3, W * 0.6, 12, 'concrete', { edge: 0.8, worn: 2.4, round: 1.6, a: 0.9, pat: slabs(3) });
  road(m, cx, D / 2 + cy - 2.6, W + 5, 3.4); truck(m, -6, D / 2 + cy - 2.6, 0, 'yellow');
  cradle(m, -8.6, -1.6, 3.8); const lamps = [landing(m, 7.2, 4, 5)]; digger(m, 7.2, 4, 1.4, 0.4, 0.95);
  // the sorting hall, standing on stilts over its heaps
  const x = 2, y = -6.6; for (const a of [-3, 0, 3]) for (const b of [-1.8, 1.8]) m.rod([x + a, y + b, 0], [x + a, y + b, 3.2], 0.3, 0.3, 'iron'); m.box(x, y, 3.2, 7.6, 5, 4.2, 'steel', (X, Y, Z, nx, ny, nz) => (nz < 0.5 ? (Z > 3 ? 'team' : mod(Math.abs(nx) > 0.5 ? Y : X, 0.9) < 0.2 ? 'steel2' : Z > 1.2 && Z < 2 && mod(X + 20, 2) < 1 ? 'lit' : null) : 'roof')); m.ridge(x, y, 7.4, 8.2, 5.6, 1.6, 'roof');
  heap(m, x - 1, y + 0.6, 1.9, 'ore'); beam(m, [-5.6, -2.6, 1.4], [x - 3, y + 0.4, 6.4], 1.4, 0.7, 'iron', (X, Y, Z, nx, ny, nz) => (nz > 0.5 ? (noise(X * 2, Y * 2, 3) > 0.5 ? 'rock' : 'dark') : null)); lampPost(m, -2, 6.4, 4.4);
  if (lv >= 2) { for (const a of [11, 15.6]) { m.cyl(a, -6.6, 1.6, 2.1, 6, 'steel', 2.1, rings([[4, 5.2, 'team'], [1.9, 2.1, 'iron'], [3, 3.2, 'iron']])); m.cyl(a, -6.6, 7.6, 2.2, 1.3, 'roof', 0.5); m.cyl(a, -6.6, 0.4, 0.5, 1.2, 'iron', 2.1); for (const g of [-1.6, 1.6]) m.rod([a + g, -5.4, 0], [a + g, -5.4, 2], 0.22, 0.22, 'iron'); } beam(m, [x + 3.6, y, 7], [11, -6.6, 9], 1.2, 0.7, 'iron'); }
  if (lv >= 3) { heap(m, -15, 5.6, 2.8, 'ore'); heap(m, -11.4, 6.4, 2, 'rock'); m.turned(-14, -8.6, 0.2, () => { for (const g of [-1, 1]) m.box(0, g * 1.6, 0, 5, 1, 1.2, 'dark'); m.box(-0.4, 0, 1.2, 4.2, 3.4, 2.2, 'yellow'); m.box(0.8, 1, 3.4, 1.6, 1.4, 1.5, 'pane'); }); m.rod([-13.4, -8.4, 3.4], [-7.4, -8.6, 8], 0.5, 0.4, 'yellow'); m.rod([-7.4, -8.6, 8], [-5.4, -7.4, 3], 0.4, 0.34, 'yellow'); m.box(-5.2, -7.2, 1.6, 1.8, 1.8, 1.5, 'iron'); }
  if (lv >= 4) { const a = 12.4, b = -12.4; m.box(a, b, 0, 9, 6, 5, 'wall', walls({ dado: 'brick', dz: 1.5, z0: 2.2, st: 6, wh: 1.4, w: 2, h: 5, band: 0.8, lit: 0.6 })); m.ridge(a, b, 5, 9.8, 6.8, 2, 'roof'); chimney(m, a - 7, b - 1, 1.2, 16, top, true); m.box(19.4, 2.4, 0, 3.6, 2.6, 0.5, 'iron'); for (let i = 0; i < 6; i++) m.box(18.4 + (i % 3) * 1.1, 1.9 + (i / 3 | 0), 0.5, 0.9, 0.7, 0.5, 'gold'); for (let i = 0; i < 2; i++) m.box(18.9 + i * 1.1, 2.4, 1, 0.9, 0.7, 0.5, 'gold'); m.lamp(a, b + 5, 3, '#ffcf8a', 8); }
  if (lv >= 5) { cradle(m, -20.4, -2, 3.6, true); cut.push([-20.4, -2, 7]); const a = -17, b = -11; for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.rod([a + u * 1.8, b + v * 1.8, 0], [a + u * 0.4, b + v * 0.4, 13], 0.26, 0.2, 'red'); for (const z of [3, 6, 9]) m.box(a, b, z, 3.4 - z * 0.2, 3.4 - z * 0.2, 0.24, 'iron'); m.cyl(a, b, 13, 1, 0.8, 'team'); red.push([a, b, 14.4]); lamps.push(landing(m, 18.4, 8.4, 4)); }
  for (const r of red) m.ball(...r, 0.34, 'rlamp');
  return { m, red: red.map(r => spot(...r)), lamps, top: top.map(t => [...spot(t[0], t[1], t[2]), 0]), cut: cut.map(c => spot(...c)) };
}
module.exports = { colony, station, defense, mdefense, shield, miner, parts: { beam, prism, gun } };
