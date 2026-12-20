'use strict';
// The solar system: bodies, their tile grids and terrain.
(function (UG) {
  // r: radius in tiles. orbit: distance from the parent's centre in space units. ang: degrees.
  // sway: how many degrees a planet may run ahead of or behind the others (see orbit.js); checked so that no two systems ever touch.
  // Parents come before their moons.
  const BODIES = [
    { key: 'mercury', tr: 'Merkür', en: 'Mercury', r: 48, orbit: 196, ang: 205 },
    { key: 'venus', tr: 'Venüs', en: 'Venus', r: 72, orbit: 332, ang: 330, sway: 34 },
    { key: 'earth', tr: 'Dünya', en: 'Earth', r: 80, orbit: 470, ang: 120, sway: 29.5 },
    { key: 'moon', tr: 'Ay', en: 'Moon', r: 36, parent: 'earth', orbit: 130, ang: 140 },
    { key: 'mars', tr: 'Mars', en: 'Mars', r: 60, orbit: 640, ang: 35, sway: 29.5 },
    { key: 'phobos', tr: 'Phobos', en: 'Phobos', r: 12, parent: 'mars', orbit: 85, ang: 250 },
    { key: 'deimos', tr: 'Deimos', en: 'Deimos', r: 9, parent: 'mars', orbit: 110, ang: 120 },
    { key: 'vesta', tr: 'Vesta', en: 'Vesta', r: 18, orbit: 770, ang: 160, sway: 34 },
    { key: 'ceres', tr: 'Ceres', en: 'Ceres', r: 26, orbit: 810, ang: 255, sway: 9 },
    { key: 'jupiter', tr: 'Jüpiter', en: 'Jupiter', r: 150, orbit: 1060, ang: 300, sway: 9 },
    { key: 'io', tr: 'Io', en: 'Io', r: 32, parent: 'jupiter', orbit: 190, ang: 250 },
    { key: 'europa', tr: 'Europa', en: 'Europa', r: 30, parent: 'jupiter', orbit: 254, ang: 330 },
    { key: 'ganymede', tr: 'Ganymede', en: 'Ganymede', r: 44, parent: 'jupiter', orbit: 330, ang: 290 },
    { key: 'callisto', tr: 'Callisto', en: 'Callisto', r: 40, parent: 'jupiter', orbit: 416, ang: 10 },
    { key: 'saturn', tr: 'Satürn', en: 'Saturn', r: 128, orbit: 1330, ang: 65, sway: 16.5, rings: true },
    { key: 'enceladus', tr: 'Enceladus', en: 'Enceladus', r: 16, parent: 'saturn', orbit: 285, ang: 30 },
    { key: 'rhea', tr: 'Rhea', en: 'Rhea', r: 24, parent: 'saturn', orbit: 330, ang: 110 },
    { key: 'titan', tr: 'Titan', en: 'Titan', r: 44, parent: 'saturn', orbit: 400, ang: 60 },
    { key: 'uranus', tr: 'Uranüs', en: 'Uranus', r: 96, orbit: 1230, ang: 185, sway: 34 },
    { key: 'miranda', tr: 'Miranda', en: 'Miranda', r: 14, parent: 'uranus', orbit: 140, ang: 150 },
    { key: 'titania', tr: 'Titania', en: 'Titania', r: 24, parent: 'uranus', orbit: 180, ang: 230 },
    { key: 'neptune', tr: 'Neptün', en: 'Neptune', r: 94, orbit: 1500, ang: 345, sway: 12.5 },
    { key: 'triton', tr: 'Triton', en: 'Triton', r: 32, parent: 'neptune', orbit: 170, ang: 300 },
    { key: 'pluto', tr: 'Plüton', en: 'Pluto', r: 34, orbit: 1560, ang: 120, sway: 13 },
    { key: 'charon', tr: 'Charon', en: 'Charon', r: 22, parent: 'pluto', orbit: 72, ang: 60 },
    { key: 'makemake', tr: 'Makemake', en: 'Makemake', r: 22, orbit: 1640, ang: 150, sway: 13 },
    { key: 'haumea', tr: 'Haumea', en: 'Haumea', r: 22, orbit: 1600, ang: 235, sway: 34 },
    { key: 'eris', tr: 'Eris', en: 'Eris', r: 30, orbit: 1700, ang: 20, sway: 16 }
  ];
  UG.BODIES = BODIES;
  UG.SUN_R = 105;
  UG.SUN_PAD = 56;
  // Picture pixels per tile: small worlds get finer pictures than their tile grid.
  UG.artScale = r => (r >= 90 ? 1 : r >= 40 ? 2 : r >= 22 ? 3 : 4);
  UG.TERRAIN_KEYS = ['plains', 'highland', 'mountain'];

  const D2R = Math.PI / 180;

  // Builds the tile grids. A world is a (2r+1) square; only the disc inside is land.
  UG.buildSystem = function (seed) {
    const byKey = {};
    const worlds = BODIES.map((b, id) => (byKey[b.key] = Object.assign({ id }, b)));
    let N = 0;
    for (const w of worlds) {
      const p = w.parent ? byKey[w.parent] : { cx: 0, cy: 0 };
      w.pcx = p.cx; w.pcy = p.cy;
      w.cx = p.cx + Math.cos(w.ang * D2R) * w.orbit;
      w.cy = p.cy + Math.sin(w.ang * D2R) * w.orbit;
      w.D = 2 * w.r + 1;
      w.base = N;
      N += w.D * w.D;
    }
    const solid = new Uint8Array(N), terrain = new Uint8Array(N), worldOf = new Uint8Array(N);
    const nbr = new Int32Array(N * 4).fill(-1);
    let total = 0;
    for (const w of worlds) {
      const { r, D, base } = w;
      const lim = r * r + r * 0.8;
      let cnt = 0;
      for (let y = 0; y < D; y++) {
        for (let x = 0; x < D; x++) {
          const t = base + y * D + x;
          worldOf[t] = w.id;
          if ((x - r) * (x - r) + (y - r) * (y - r) <= lim) { solid[t] = 1; cnt++; }
        }
      }
      w.size = cnt;
      total += cnt;
      const rim = [];
      for (let y = 0; y < D; y++) {
        for (let x = 0; x < D; x++) {
          const t = base + y * D + x;
          if (!solid[t]) continue;
          const o = t * 4;
          if (x > 0 && solid[t - 1]) nbr[o] = t - 1;
          if (x < D - 1 && solid[t + 1]) nbr[o + 1] = t + 1;
          if (y > 0 && solid[t - D]) nbr[o + 2] = t - D;
          if (y < D - 1 && solid[t + D]) nbr[o + 3] = t + D;
          if (nbr[o] < 0 || nbr[o + 1] < 0 || nbr[o + 2] < 0 || nbr[o + 3] < 0) rim.push(t);
        }
      }
      w.rim = Int32Array.from(rim);
    }
    const S = { worlds, byKey, N, solid, terrain, worldOf, nbr, total };
    for (const w of worlds) raiseTerrain(S, w, seed);
    return S;
  };

  // Plains, highland and mountains from noise: about 55%, 29% and 16% of every world.
  function raiseTerrain(S, w, seed) {
    const { r, D, base } = w, n = D * D, ws = seed + w.id * 7919;
    const elev = new Float32Array(n), mask = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (!S.solid[base + i]) continue;
      const x = i % D, y = (i - x) / D, u = (x - r) / (r + 0.5), v = (y - r) / (r + 0.5);
      mask[i] = 1;
      elev[i] = UG.fbm3(u * 2.4 + 5, v * 2.4, Math.sqrt(Math.max(0, 1 - u * u - v * v)) * 2.4, ws, 4);
    }
    const rank = UG.rankNormalize(elev, mask);
    for (let i = 0; i < n; i++) if (mask[i]) S.terrain[base + i] = rank[i] < 0.55 ? 0 : rank[i] < 0.84 ? 1 : 2;
  }

  // Space position of a tile's centre.
  UG.tileXY = function (S, t) {
    const w = S.worlds[S.worldOf[t]], loc = t - w.base, lx = loc % w.D;
    return [w.cx - w.r + lx, w.cy - w.r + (loc - lx) / w.D];
  };
  // Tile under a space position, or -1.
  UG.tileAtXY = function (S, x, y) {
    for (const w of S.worlds) {
      const dx = x - w.cx, dy = y - w.cy;
      if (dx * dx + dy * dy > (w.r + 1) * (w.r + 1)) continue;
      const lx = Math.round(dx) + w.r, ly = Math.round(dy) + w.r;
      if (lx < 0 || ly < 0 || lx >= w.D || ly >= w.D) return -1;
      const t = w.base + ly * w.D + lx;
      return S.solid[t] ? t : -1;
    }
    return -1;
  };
  UG.wname = w => w[UG.lang] || w.en;
})(window.UG);
