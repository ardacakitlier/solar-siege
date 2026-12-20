'use strict';
// Everything that flies, plus the convoys on the roads. Noses point along x. Each one is rendered from many sides.
const { Model, noise } = require('./scene.js');
const B = require('./buildings.js'), { TAU, mod, pick, stripes, rings } = B.kit, { beam, prism } = B.parts;

// the same part on both sides: fn(g) with g = 1 and -1
const both = fn => { fn(1); fn(-1); };
// points of a left side shape, mirrored for the right side and kept anticlockwise
const side = (pts, g) => (g > 0 ? pts : pts.map(([x, y]) => [x, -y]).reverse());
// hull plates with thin seams, some of them darker
const plates = (a, b, st, o) => (x, y, z, nx, ny, nz) => { const r = o && o(x, y, z, nx, ny, nz); if (r) return r; return mod(x + 100, st) < 0.13 || (nz > 0.5 && mod(y + 100, st * 0.8) < 0.11) ? b : pick(Math.floor((x + 100) / st) + Math.floor((y + 100) / st / 0.8) * 13, 4) < 0.2 ? b : a; };
function engine(m, x, y, z, r, L, hot) { m.rod([x + L, y, z], [x, y, z], r * 0.86, r, 'steel2', X => (mod(X, 1.3) < 0.3 ? 'iron' : null)); m.rod([x, y, z], [x - r * 0.7, y, z], r * 0.8, r * 1.02, 'iron'); m.rod([x - r * 0.7, y, z], [x - r * 0.76, y, z], r * 0.84, r * 0.8, hot || 'hot'); }
function turret(m, x, y, z, a, s) { m.turned(x, y, a, () => { m.cyl(0, 0, z, 1.2 * s, 0.4 * s, 'iron'); m.taper(-0.1 * s, 0, z + 0.4 * s, 2.3 * s, 2 * s, 0.9 * s, 0.35 * s, 'steel'); both(g => m.rod([0.8 * s, g * 0.45 * s, z + 0.85 * s], [3.2 * s, g * 0.45 * s, z + 1 * s], 0.2 * s, 0.17 * s, 'iron')); }); }

// ---------- warships ----------
function starship(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    prism(m, [[13, -0.5], [13, 0.5], [5, 2.7], [-9, 3.4], [-11, 2.2], [-11, -2.2], [-9, -3.4], [5, -2.7]], 2, 2.6, 'white', 1, plates('white', 'steel2', 2.6, (x, y, z, nx, ny, nz) => (x > 8.4 ? 'team' : nz > 0.9 && Math.abs(y) < 0.75 ? 'team' : null)));
    both(g => {
      prism(m, side([[3.4, 2.8], [-4, 10.4], [-8.6, 10.8], [-7.6, 3]], g), 2.6, 0.9, 'team', 0.3, (x, y) => (mod(x * 0.75 + y * g * 0.65 + 60, 3.2) < 0.3 ? 'team2' : null));
      m.rod([-8.6, g * 10.2, 3.1], [1.4, g * 10.2, 3.1], 0.75, 0.5, 'steel2'); m.rod([1.4, g * 10.2, 3.1], [4.6, g * 10.2, 3.1], 0.26, 0.22, 'iron'); m.box(-7.6, g * 2.3, 4.2, 3.4, 0.4, 2.5, 'team'); engine(m, -11, g * 1.6, 3.4, 1.35, 4);
      m.box(1.6, g * 2.7, 3, 4.4, 0.9, 1, 'iron');
    });
    m.taper(2.4, 0, 4.4, 5.6, 2.5, 1.5, 0.6, 'cool', (x, y, z, nx, ny, nz) => (nz > 0.9 ? 'pane' : mod(x, 1.5) < 0.2 ? 'iron' : 'pane')); m.box(-4.4, 0, 4.4, 5.4, 2, 1, 'steel2'); m.rod([-4, 0, 5.2], [-4, 0, 7.4], 0.14, 0.08, 'steel');
  });
  return { m };
}
function destroyer(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    prism(m, [[21, -0.8], [21, 0.8], [12, 3.8], [-9, 5.4], [-18, 4.4], [-18, -4.4], [-9, -5.4], [12, -3.8]], 1.6, 3.4, 'steel', 1.3, plates('steel', 'steel2', 3, (x, y, z, nx, ny, nz) => (nz < 0.9 && z > 1.7 && z < 2.5 ? (mod(x, 1.3) < 0.6 && x < 6 ? 'lit' : 'team') : x > 15 ? 'team' : null)));
    prism(m, [[10, -1.6], [10, 1.6], [-4, 3.4], [-15, 3.2], [-15, -3.2], [-4, -3.4]], 5, 1.5, 'team', 0.7, (x, y, z, nx, ny, nz) => (nz > 0.9 && mod(x + 60, 3.4) < 0.25 ? 'team2' : null));
    // the bridge, with masts
    m.box(-6, 0, 6.5, 6, 4, 2, 'white', (x, y, z, nx, ny, nz) => (nz < 0.5 && z > 0.8 && z < 1.5 ? (mod(Math.abs(nx) > 0.5 ? y : x, 0.8) < 0.16 ? 'iron' : 'lit') : null)); m.box(-5.6, 0, 8.5, 3.6, 5.4, 1.1, 'white', (x, y, z, nx) => (nx > 0.5 && z > 0.3 && z < 0.9 ? 'cool' : null)); m.box(-6.6, 0, 9.6, 1.8, 1.8, 0.7, 'team'); m.rod([-7, 0, 10], [-7, 0, 14], 0.2, 0.08, 'steel'); beam(m, [-7, -1.4, 12.4], [-7, 1.4, 12.4], 0.3, 0.6, 'steel2');
    turret(m, 5.6, 0, 6.5, 0.12, 1.35); turret(m, 0.4, 0, 6.5, -0.1, 1.35); turret(m, -12, 0, 6.5, 2.9, 1.2);
    both(g => {
      prism(m, side([[-3, 5], [-8, 9.4], [-16, 9.8], [-15, 4.6]], g), 2.2, 1.2, 'steel2', 0.3, (x, y, z, nx, ny, nz) => (nz > 0.9 && Math.abs(y) < 0.7 ? 'team' : null)); engine(m, -17.6, g * 8.4, 2.8, 1.8, 8); engine(m, -19, g * 2.1, 3.3, 1.7, 3); m.box(9, g * 3.4, 3, 5, 0.9, 1.2, 'dark', x => (mod(x, 1.1) < 0.6 ? 'red' : null));
      turret(m, -1, g * 4.1, 4.9, g * 0.7, 0.75);
    });
  });
  return { m };
}
// the shield barge: a round ship with a burning ring
function barge(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    m.block(0, 0, 1.6, 11.4, 1.4, 16, 'steel2'); m.cyl(0, 0, 3, 11, 1.4, 'steel', 8.4, (x, y, z, nx, ny, nz) => (nz > 0.2 && mod(Math.atan2(y, x) * 8 / TAU + 0.25, 1) < 0.5 ? 'team' : mod(Math.atan2(y, x) * 24 / TAU, 1) < 0.08 ? 'steel2' : null));
    m.cyl(0, 0, 4.4, 8, 0.6, 'iron', 8); m.cyl(0, 0, 5, 7, 0.5, 'cool', 6.6); m.cyl(0, 0, 5.5, 5.6, 1, 'white', 4.6, (x, y) => (mod(Math.atan2(y, x) * 12 / TAU, 1) < 0.1 ? 'steel2' : null)); m.ball(0, 0, 6, 3.4, 'cool', (x, y, z, nx, ny, nz) => (mod(Math.atan2(y, x) * 8 / TAU, 1) < 0.1 || Math.abs(nz - 0.45) < 0.06 ? 'white' : null));
    for (let i = 0; i < 6; i++) { const b = (i + 0.5) / 6 * TAU, c = Math.cos(b), s = Math.sin(b); m.pipe([[c * 10, s * 10, 3.6], [c * 10.4, s * 10.4, 6.2], [c * 8.4, s * 8.4, 8]], 0.5, 'white'); m.ball(c * 8.2, s * 8.2, 8.1, 0.7, 'cool'); }
    m.box(11, 0, 1.8, 4, 4.4, 2, 'white', (x, y, z, nx, ny, nz) => (nx > 0.5 && z > 0.8 && z < 1.6 ? 'cool' : nz > 0.5 ? 'team' : null)); both(g => engine(m, -12.6, g * 3.4, 2.8, 1.6, 4));
  });
  return { m };
}
// the flagship: two prows with the great gun between them, a city of decks behind
function superd(a) {
  const m = new Model(), lights = (x, y, z, nx, ny, nz) => (nz < 0.9 && mod(z, 1.5) > 0.5 && mod(z, 1.5) < 1 && pick(Math.floor((x + y) / 0.9 + 200), Math.floor(z / 1.5)) < 0.4 ? 'lit' : null);
  m.turned(0, 0, a, () => {
    prism(m, [[10, -9], [10, 9], [-4, 13.4], [-25, 15.4], [-29, 12], [-29, -12], [-25, -15.4], [-4, -13.4]], 1.4, 4.2, 'steel', 1.8, plates('steel', 'steel2', 3.6, lights));
    both(g => {
      prism(m, side([[33, 4.4], [31, 6.6], [10, 10.4], [4, 10.4], [4, 3.2], [10, 3]], g), 1.6, 3.8, 'steel', 1, plates('steel', 'steel2', 3.2, (x, y, z, nx, ny, nz) => (x > 10.4 ? 'team' : lights(x, y, z, nx, ny, nz)))); prism(m, side([[24, 4.8], [23, 6.6], [4, 9], [4, 4.4]], g), 5.4, 0.8, 'team', 0.5);
      prism(m, side([[2, 7.4], [-12, 12], [-24, 13], [-26, 8], [2, 5]], g), 5.6, 1.5, 'team', 0.8, (x, y, z, nx, ny, nz) => (nz > 0.9 && mod(x + 90, 4) < 0.3 ? 'team2' : null));
      for (const [x, y] of [[0, 8], [-9, 10], [-18, 10.8]]) turret(m, x, g * y, 7.1, g * 0.35, 1.3); for (const x of [17, 9]) turret(m, x, g * 6.6, 6.2, g * 0.2, 1.1);
      engine(m, -29.6, g * 4.8, 3.6, 2.4, 3); engine(m, -28.6, g * 10.2, 3.4, 2, 3); m.box(-12, g * 14.2, 2.4, 9, 1.4, 2, 'dark', (x, y, z, nx, ny) => (Math.abs(ny) > 0.5 ? (mod(x, 2.2) < 0.2 ? 'iron' : 'lit') : null));
    });
    // the great gun
    m.rod([-4, 0, 4], [24, 0, 4], 2.2, 1.7, 'steel2', x => (mod(x + 60, 4) < 1 ? 'iron' : null)); m.rod([24, 0, 4], [28, 0, 4], 2.1, 2.4, 'white'); m.rod([28, 0, 4], [28.3, 0, 4], 2, 1.7, 'hot'); for (const x of [8, 14, 20]) m.rod([x, 0, 4], [x + 0.9, 0, 4], 2.5, 2.5, 'hot');
    // decks and the bridge
    m.taper(-15, 0, 5.6, 19, 10, 3, 0.9, 'steel2', lights); m.taper(-17, 0, 8.6, 13, 7.6, 2.8, 0.7, 'white', lights); m.box(-18, 0, 11.4, 6, 4.4, 2, 'steel2', lights); m.box(-17.4, 0, 13.4, 4, 9.6, 1.9, 'white', (x, y, z, nx, ny, nz) => (nx > 0.5 && z > 0.6 && z < 1.4 ? (mod(y, 1.1) < 0.2 ? 'iron' : 'cool') : nz > 0.5 && Math.abs(y) > 3 ? 'team' : null));
    m.rod([-19, 0, 15.2], [-19, 0, 20], 0.3, 0.1, 'steel'); both(g => { m.rod([-19, g * 3, 15.2], [-19, g * 3, 17.6], 0.2, 0.1, 'steel'); m.ball(-9, g * 2.6, 8.8, 1.2, 'white'); }); engine(m, -30, 0, 3.6, 2.8, 3);
  });
  return { m };
}
function drone(a) {
  const m = new Model();
  m.turned(0, 0, a, () => { m.rod([-2.4, 0, 2.4], [2.4, 0, 2.4], 1.2, 0.9, 'white', x => (mod(x, 1.6) < 0.2 ? 'steel2' : null)); m.ball(2.4, 0, 2.4, 0.95, 'cool'); both(g => { prism(m, side([[1.4, 0.8], [-0.6, 4.4], [-3, 4.8], [-2.4, 0.8]], g), 2.1, 0.6, 'team', 0.2); m.rod([-1.6, g * 4.3, 2.4], [2, g * 4.3, 2.4], 0.34, 0.24, 'iron'); }); m.box(-1.6, 0, 3.2, 1.6, 0.4, 1.3, 'team'); engine(m, -3, 0, 2.4, 1, 1.4, 'cool'); });
  return { m };
}
function digship(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    m.box(-1.6, 0, 1.6, 10, 5.4, 3.6, 'yellow', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (mod(x, 2.4) < 0.3 ? 'dark' : null) : z > 2.5 ? 'team' : z < 0.7 ? (mod(x + y, 1.6) < 0.8 ? 'dark' : null) : null)); m.box(-2.6, 0, 5.2, 6, 3.6, 1, 'iron', (x, y, z, nx, ny, nz) => (nz > 0.5 ? (noise(x * 1.6, y * 1.6, 2) > 0.5 ? 'ore' : 'rock') : null));
    m.taper(4.8, 0, 1.8, 3.6, 4.6, 4.2, 0.7, 'team', (x, y, z, nx, ny, nz) => (nx > 0.4 && z > 1.5 && z < 3.5 ? 'cool' : nz > 0.9 ? 'team2' : null));
    both(g => { m.pipe([[5, g * 2.7, 2.4], [9.4, g * 4, 2.4], [12.4, g * 1.8, 2.2]], 0.55, 'steel'); m.ball(9.4, g * 4, 2.4, 0.95, 'iron'); m.rod([12.4, g * 1.8, 2.2], [13.8, g * 0.9, 2.1], 0.5, 0.12, 'iron'); engine(m, -8, g * 3.2, 2.8, 1.5, 4); m.box(-2, g * 3.1, 2.2, 5, 1, 1.6, 'steel2'); });
    m.rod([1.6, 0, 5.2], [1.6, 0, 7.4], 0.16, 0.1, 'steel'); m.ball(1.6, 0, 7.5, 0.34, 'rlamp');
  });
  return { m };
}
// the planet destroyer: a fortress that carries a forked gun
function pdest(a) {
  const m = new Model(), lights = (x, y, z, nx, ny, nz) => (nz < 0.9 && mod(z, 2) > 0.6 && mod(z, 2) < 1.2 && pick(Math.floor((x - y) / 1.1 + 200), Math.floor(z / 2)) < 0.36 ? 'lit' : null);
  m.turned(0, 0, a, () => {
    prism(m, [[4, -14], [4, 14], [-8, 21], [-28, 21], [-38, 13], [-38, -13], [-28, -21], [-8, -21]], 0, 6, 'steel', 2, plates('steel', 'steel2', 4.4, lights)); prism(m, [[0, -11], [0, 11], [-9, 16.4], [-27, 16.4], [-34, 10], [-34, -10], [-27, -16.4], [-9, -16.4]], 6, 2.4, 'team', 1.2, (x, y, z, nx, ny, nz) => (nz > 0.9 && (mod(x + 90, 5) < 0.3 || mod(y + 90, 5) < 0.3) ? 'team2' : null));
    // the forge in the middle
    m.cyl(-17, 0, 8.4, 10, 1.6, 'iron', 9.4); m.cyl(-17, 0, 10, 8.4, 0.4, 'hot', 8.2); m.cyl(-17, 0, 10.3, 7, 2.4, 'steel2', 5.4, (x, y) => (mod(Math.atan2(y, x) * 12 / TAU, 1) < 0.14 ? 'dark' : null)); m.ball(-17, 0, 12.4, 4.6, 'hot', (x, y, z, nx, ny, nz) => (mod(Math.atan2(y, x) * 6 / TAU, 1) < 0.12 || Math.abs(nz - 0.4) < 0.07 ? 'iron' : nz > 0.75 ? 'molten' : null));
    // the fork: two long jaws lined with coils
    both(g => {
      prism(m, side([[42, 4.6], [41, 7], [20, 12.4], [0, 14], [0, 5.4], [18, 4.8]], g), 1, 6.4, 'steel', 1.6, plates('steel', 'steel2', 4, (x, y, z, nx, ny, nz) => (x > 13.5 ? 'team' : lights(x, y, z, nx, ny, nz)))); prism(m, side([[30, 6.4], [28, 8.4], [2, 12], [2, 7.4]], g), 7.4, 1.2, 'team', 0.6); for (const x of [8, 15, 22, 29, 36]) m.box(x, g * (4.8 - (x > 30 ? 0.4 : 0)), 2, 2.2, 1.4, 4.4, 'hot');
      for (const [x, y] of [[-6, 16], [-18, 18.6], [-29, 16]]) turret(m, x, g * y, y > 16.4 ? 6 : 8.4, g * 0.5, 1.9); m.taper(-30, g * 8, 8.4, 5, 5, 7, 0.8, 'white', lights); m.box(-30, g * 8, 15.4, 4.4, 4.4, 0.8, 'team'); m.rod([-30, g * 8, 16], [-30, g * 8, 21], 0.3, 0.1, 'steel'); engine(m, -38.4, g * 6.6, 4, 3, 3); engine(m, -36.4, g * 13.4, 3.6, 2.4, 3);
      m.pipe([[-8, g * 5, 10], [-1, g * 6.4, 10.4], [5, g * 8, 8.4]], 0.9, 'copper');
    });
    m.rod([-6, 0, 4], [12, 0, 4], 3, 2, 'steel2', x => (mod(x + 50, 3) < 0.8 ? 'iron' : null)); m.rod([12, 0, 4], [13.6, 0, 4], 2.4, 1.2, 'molten'); engine(m, -39, 0, 4, 3.2, 3);
  });
  return { m };
}

// ---------- in orbit ----------
// the troop carrier: a stout hull, a cockpit in front, four engines on stubby wings and hatches for the soldiers
function dropship(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    prism(m, [[8, -2.2], [8, 2.2], [6, 3.6], [-8, 3.6], [-9, 2.8], [-9, -2.8], [-8, -3.6], [6, -3.6]], 1, 4.2, 'white', 0.8, plates('white', 'steel2', 2.4, (x, y, z, nx, ny, nz) => (nz > 0.5 ? (Math.abs(y) < 1.5 && x < 4 ? 'team' : null) : Math.abs(ny) > 0.5 && z > 1.6 && z < 4 && mod(x + 30, 3.4) < 1.9 && x < 4.6 ? (mod(x + 30, 3.4) < 0.25 || z > 3.7 || z < 1.9 ? 'iron' : 'yellow') : null)));
    prism(m, [[11.6, -1], [11.6, 1], [8, 2.2], [8, -2.2]], 1.2, 2.6, 'team', 0.6); m.box(6.4, 0, 5, 3, 3.6, 1.5, 'glass', (x, y) => (Math.abs(y) < 0.18 ? 'white' : null));
    both(g => {
      m.box(0, g * 5, 2.6, 11, 3.4, 0.7, 'team', (x, y, z, nx, ny, nz) => (Math.abs(y) > 6.3 ? 'white' : nz > 0.5 && mod(x + 30, 2.6) < 0.16 ? 'steel2' : null));
      m.rod([5.4, g * 7, 3], [1, g * 7, 3], 1.1, 1.6, 'steel', x => (mod(x + 30, 1.5) < 0.3 ? 'iron' : null)); m.rod([1, g * 7, 3], [0, g * 7, 3], 1.6, 1.3, 'iron');
      engine(m, -9.2, g * 1.9, 3.2, 1.5, 3); engine(m, -6.6, g * 7, 3, 1.6, 5); m.box(-7.4, g * 2.8, 5, 2.6, 0.5, 2.6, 'team'); m.rod([2, g * 2.6, 5.4], [5.4, g * 2.6, 5.6], 0.3, 0.2, 'iron');
    });
    m.cyl(-3.4, 0, 5.2, 0.5, 1.4, 'steel'); m.ball(-3.4, 0, 5.8, 0.9, 'red');
  });
  return { m };
}
function sat(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    m.box(-1.6, 0, 1, 5.4, 4, 4, 'gold', (x, y, z, nx, ny, nz) => (mod(x + 30, 1.7) < 0.16 || mod(y + z + 30, 1.5) < 0.1 ? 'ore' : null)); m.box(-1.6, 0, 5, 3, 2.4, 0.8, 'team');
    both(g => { m.rod([-1.6, g * 2, 3], [-1.6, g * 4, 3], 0.3, 0.3, 'steel'); m.box(-1.6, g * 9, 2.8, 4.8, 10, 0.4, 'cell', (x, y, z, nx, ny, nz) => (Math.abs(x) > 2.2 || mod(y + 40, 3.3) < 0.2 ? 'white' : mod(x + 40, 1.15) < 0.1 ? 'steel2' : null)); });
    m.rod([1, 0, 3], [8, 0, 3], 1.3, 1, 'white', x => (mod(x + 30, 2) < 0.4 ? 'iron' : null)); m.rod([8, 0, 3], [9.4, 0, 3], 1.1, 1.6, 'team'); m.rod([9.4, 0, 3], [9.6, 0, 3], 1.4, 1.1, 'beam'); m.rod([-4.4, 0, 3], [-5.4, 0, 3], 0.5, 2, 'white');
  });
  return { m };
}
// one panel of the Dyson belt, its face towards the sun (against x)
// the round station in the middle of the Dyson sphere: a ring with spokes and a lit core
function hub(a) {
  const m = new Model(), n = 16, p = (i, r, z) => [Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r, z];
  m.turned(0, 0, a, () => {
    for (let i = 0; i < n; i++) { m.rod(p(i, 10, 3), p(i + 1, 10, 3), 1.5, 1.5, i % 4 < 2 ? 'team' : 'white'); m.ball(...p(i, 10, 3), 1.6, 'steel'); if (i % 2) m.ball(...p(i, 10.3, 4.4), 0.45, 'cool'); }
    for (let i = 0; i < 4; i++) { const b = p(i * 4 + 2, 1, 3), c = p(i * 4 + 2, 9.4, 3); m.rod(b, c, 0.8, 0.8, 'steel'); }
    m.cyl(0, 0, 0.4, 4, 5, 'white', 3.6, (x, y, z) => (mod(z, 1.6) < 0.22 ? 'steel2' : z > 3 && z < 3.9 && mod(Math.atan2(y, x) * 16 / TAU, 1) < 0.6 ? 'lit' : null)); m.ball(0, 0, 5.6, 2.9, 'cool', (x, y, z, nx, ny, nz) => (mod(Math.atan2(y, x) * 8 / TAU, 1) < 0.1 ? 'white' : null)); m.rod([0, 0, 8], [0, 0, 12], 0.25, 0.12, 'steel');
  });
  return { m };
}
function sail(a) {
  const m = new Model();
  m.turned(0, 0, a, () => { beam(m, [-1.4, -7.4, 3], [-1.4, 7.4, 3], 0.6, 6, 'cell', (x, y, z, nx) => (Math.abs(z) > 2.6 || Math.abs(y) > 7 || Math.abs(y) < 0.25 ? 'white' : mod(y + 40, 1.8) < 0.14 || mod(z + 40, 1.8) < 0.14 ? 'gold' : null)); m.box(0.4, 0, 1.4, 2.6, 3.4, 3.2, 'team'); m.rod([1.6, 0, 3], [3.2, 0, 3], 1, 0.6, 'iron'); both(g => m.rod([0, 0, 3], [-1, g * 6, 3], 0.25, 0.25, 'steel')); });
  return { m };
}

// ---------- missiles ----------
// a flat fin standing out from the body at turn b, from x0 to x1 at its foot, swept back at its tip
function fin(m, z, b, x0, x1, r0, r1, sweep, th, mt) {
  const c = Math.cos(b), s = Math.sin(b), h = r1 - r0, l = Math.hypot(h, sweep), L2 = Math.hypot(h, sweep * 0.45), rm = (r0 + r1) / 2;
  m.solid([[0, -s, c, c * z + th / 2], [0, s, -c, -c * z + th / 2], [0, c, s, s * z + r1], [0, -c, -s, -s * z - r0], [h / l, sweep / l * c, sweep / l * s, (h * x1 + sweep * (s * z + r0)) / l], [-h / L2, -sweep * 0.45 / L2 * c, -sweep * 0.45 / L2 * s, (-h * x0 - sweep * 0.45 * (s * z + r0)) / L2]], [(x0 + x1) / 2 - sweep / 2, c * rm, z + s * rm], Math.hypot(x1 - x0 + sweep, h, th), mt);
}
function atomic(a) {
  const m = new Model();
  m.turned(0, 0, a, () => { m.rod([-6, 0, 2.4], [4, 0, 2.4], 1.35, 1.35, 'white', x => (x > 3 && x < 4 ? 'dark' : x > -2 && x < -0.8 ? 'red' : x < -4 ? 'steel2' : null)); m.rod([4, 0, 2.4], [8.4, 0, 2.4], 1.35, 0.1, 'yellow'); for (let i = 0; i < 4; i++) { const b = i * TAU / 4 + 0.78; fin(m, 2.4, b, -6.4, -2.6, 1.1, 3.2, 2, 0.36, 'matte'); } engine(m, -6.6, 0, 2.4, 1.1, 0.8); });
  return { m };
}
function hydrogen(a) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    m.rod([-9, 0, 4], [6, 0, 4], 3.3, 3.3, 'white', (x, y, z) => (x > 4.6 && x < 6.6 ? 'dark' : x > 2 && x < 4 ? (mod(Math.atan2(y, z - 3.3) * 10 / TAU, 1) < 0.5 ? 'yellow' : 'dark') : x < -5.4 ? 'steel2' : mod(x + 40, 2.6) < 0.14 ? 'steel2' : null)); m.rod([6, 0, 4], [10, 0, 4], 3.3, 2.5, 'red'); m.ball(10, 0, 4, 2.5, 'red'); m.rod([11.6, 0, 4], [14.6, 0, 4], 0.4, 0.15, 'steel');
    for (let i = 0; i < 4; i++) { const b = i * TAU / 4 + 0.78, c = Math.cos(b), s = Math.sin(b); fin(m, 4, b, -10.4, -4, 2.9, 7, 3.4, 0.7, 'matte'); m.rod([-10, c * 3.1, 4 + s * 3.1], [-3, c * 3.1, 4 + s * 3.1], 0.7, 0.5, 'steel2'); } engine(m, -10.6, 0, 4, 2.7, 2);
  });
  return { m };
}

// ---------- convoys ----------
function convoy(a, part) {
  const m = new Model();
  m.turned(0, 0, a, () => {
    for (const q of [-2.8, -1.4, 2.4]) both(g => m.rod([q, g * 1.2, 0.8], [q, g * 1.7, 0.8], 0.8, 0.8, 'black')); m.box(0, 0, 0.8, 8, 2.6, 0.7, 'dark');
    if (!part) { m.box(2.2, 0, 1.4, 3.4, 3.2, 3, 'team', (x, y, z, nx, ny, nz) => (nx > 0.5 && z > 1.3 && z < 2.5 ? 'pane' : Math.abs(ny) > 0.5 && z > 1.4 && z < 2.4 && x > -0.4 && x < 1.2 ? 'pane' : null)); m.box(-1.8, 0, 1.4, 4.2, 3, 2, 'steel2', stripes('steel2', 'iron', 0.6)); both(g => { m.box(4, g * 1.1, 1.6, 0.2, 0.6, 0.5, 'lamp'); m.rod([0.2, g * 1.2, 2], [0.2, g * 1.2, 5.2], 0.2, 0.2, 'steel'); }); } else m.box(0, 0, 1.5, 7.4, 3.2, 2.9, part === 1 ? 'orange' : 'blue', (x, y, z, nx, ny, nz) => (mod(Math.abs(nx) > 0.5 ? y : x, 1) < 0.24 ? 'dark' : nz > 0.5 && Math.abs(x) < 0.8 ? 'team' : null));
  });
  return { m };
}

const circle = (r, up) => ({ w: r * 2 + 2, h: r * 1.4 + up + 2, ax: r + 1, ay: r * 0.7 + up + 0.5 });
// make(a, v): v counts the variants. eng: where flames come out: x, y, z, width. sheet: the picture file it goes into
const FLY = {
  cargo: { make: (a, v) => B.freighter(v, a), box: { w: 50, h: 46, ax: 25, ay: 25 }, dirs: 32, n: 3, len: 43, eng: [[-21.6, 0, 4.2, 1.7], [-21.6, 6.4, 4.2, 1.7], [-21.6, -6.4, 4.2, 1.7]], sheet: 'cargo' },
  starship: { make: starship, box: circle(15, 7), dirs: 32, len: 26, eng: [[-12, 1.6, 3.4, 1.35], [-12, -1.6, 3.4, 1.35]], sheet: 'ships' },
  destroyer: { make: destroyer, box: circle(22.5, 11), dirs: 32, len: 41, eng: [[-20.4, 2.1, 3.3, 1.7], [-20.4, -2.1, 3.3, 1.7], [-19, 8.4, 2.8, 1.8], [-19, -8.4, 2.8, 1.8]], sheet: 'ships' },
  barge: { make: barge, box: circle(15, 8), dirs: 16, len: 27, eng: [[-13.8, 3.4, 2.8, 1.6], [-13.8, -3.4, 2.8, 1.6]], sheet: 'ships' },
  drone: { make: drone, box: circle(6, 4), dirs: 16, len: 8, eng: [[-3.8, 0, 2.4, 0.9]], sheet: 'ships' },
  drop: { make: dropship, box: circle(13.5, 8), dirs: 32, len: 22, eng: [[-10.2, 1.9, 3.2, 1.4], [-10.2, -1.9, 3.2, 1.4], [-7.6, 7, 3, 1.5], [-7.6, -7, 3, 1.5]], sheet: 'ships' },
  miner: { make: digship, box: circle(14.5, 7), dirs: 32, len: 23, eng: [[-9, 3.2, 2.8, 1.5], [-9, -3.2, 2.8, 1.5]], sheet: 'ships' },
  superd: { make: superd, box: circle(35, 14), dirs: 24, len: 64, eng: [[-32.4, 0, 3.6, 2.8], [-31.6, 4.8, 3.6, 2.4], [-31.6, -4.8, 3.6, 2.4], [-30, 10.2, 3.4, 2], [-30, -10.2, 3.4, 2]], sheet: 'capital' },
  pdest: { make: pdest, box: circle(44, 15), dirs: 16, len: 84, eng: [[-41.4, 0, 4, 3.2], [-40.6, 6.6, 4, 3], [-40.6, -6.6, 4, 3], [-38, 13.4, 3.6, 2.4], [-38, -13.4, 3.6, 2.4]], tip: [38, 0, 4], sheet: 'capital' },
  sat: { make: sat, box: circle(15.5, 5), dirs: 32, len: 15, eng: [], sheet: 'small' },
  hub: { make: hub, box: circle(13, 13), dirs: 8, len: 23, eng: [], s: 5, sheet: 'small' },
  sail: { make: sail, box: circle(9.5, 6), dirs: 32, len: 8, eng: [], s: 6, sheet: 'small' },
  atomic: { make: atomic, box: circle(9.5, 4), dirs: 32, len: 16, eng: [[-7.4, 0, 2.4, 1.1]], sheet: 'small' },
  hydrogen: { make: hydrogen, box: circle(16, 9), dirs: 32, len: 26, eng: [[-12.4, 0, 4, 2.7]], tip: [14, 0, 4], sheet: 'small' },
  convoy: { make: convoy, box: { w: 16, h: 14, ax: 8, ay: 9 }, dirs: 4, n: 3, len: 8, eng: [], ground: true, sheet: 'small' }
};
module.exports = { FLY, bits: { both, side, plates, engine, turret } };
