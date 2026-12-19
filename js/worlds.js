'use strict';
// The solar system: bodies, their tile grids, terrain and pixel textures.
(function (UG) {
  // r: radius in tiles. orbit: distance from the parent's centre in space units. ang: degrees.
  // pal: colours from dark to light, used by the texture. Parents come before their moons.
  const BODIES = [
    { key: 'mercury', tr: 'Merkür', en: 'Mercury', r: 48, orbit: 200, ang: 205, style: 'rocky', craters: 45, pal: ['#55504c', '#7d766f', '#a69f96', '#cfc8bf'] },
    { key: 'venus', tr: 'Venüs', en: 'Venus', r: 72, orbit: 320, ang: 330, style: 'swirl', pal: ['#a87a3e', '#cfa766', '#e8d09c', '#f8ecc8'] },
    { key: 'earth', tr: 'Dünya', en: 'Earth', r: 80, orbit: 470, ang: 120, style: 'earth' },
    { key: 'moon', tr: 'Ay', en: 'Moon', r: 36, parent: 'earth', orbit: 130, ang: 140, style: 'rocky', craters: 30, maria: true, pal: ['#4a4a4d', '#737377', '#9f9fa3', '#cbcbcf'] },
    { key: 'mars', tr: 'Mars', en: 'Mars', r: 60, orbit: 640, ang: 35, style: 'mars', pal: ['#6e2814', '#9c4020', '#c56634', '#e39a68'] },
    { key: 'phobos', tr: 'Phobos', en: 'Phobos', r: 12, parent: 'mars', orbit: 85, ang: 250, style: 'rocky', craters: 5, pal: ['#4e4540', '#6f645c', '#918479', '#b0a396'] },
    { key: 'deimos', tr: 'Deimos', en: 'Deimos', r: 9, parent: 'mars', orbit: 110, ang: 120, style: 'rocky', craters: 3, pal: ['#544b44', '#786d63', '#9b8e82', '#bcae9f'] },
    { key: 'vesta', tr: 'Vesta', en: 'Vesta', r: 18, orbit: 770, ang: 160, style: 'rocky', craters: 10, pal: ['#5c5246', '#7f7363', '#a29482', '#c4b6a2'] },
    { key: 'ceres', tr: 'Ceres', en: 'Ceres', r: 26, orbit: 810, ang: 255, style: 'rocky', craters: 18, pal: ['#4f4f52', '#6f6f73', '#919196', '#b4b4b8'] },
    { key: 'jupiter', tr: 'Jüpiter', en: 'Jupiter', r: 150, orbit: 1060, ang: 300, style: 'gas', spot: true, pal: ['#7a4a2a', '#a8693e', '#cf9a68', '#e9c79c', '#f6e6cc'] },
    { key: 'io', tr: 'Io', en: 'Io', r: 32, parent: 'jupiter', orbit: 200, ang: 250, style: 'volcanic', pal: ['#8a6a1c', '#c8a636', '#e6d466', '#f4ecaa'] },
    { key: 'europa', tr: 'Europa', en: 'Europa', r: 30, parent: 'jupiter', orbit: 248, ang: 330, style: 'cracked', pal: ['#9a6a48', '#d6cab6', '#ebe4d7', '#f8f5ef'] },
    { key: 'ganymede', tr: 'Ganymede', en: 'Ganymede', r: 44, parent: 'jupiter', orbit: 300, ang: 290, style: 'rocky', craters: 25, pal: ['#585048', '#7f7468', '#a69a8b', '#cbc1b3'] },
    { key: 'callisto', tr: 'Callisto', en: 'Callisto', r: 40, parent: 'jupiter', orbit: 360, ang: 10, style: 'rocky', craters: 40, pal: ['#342f2a', '#544b42', '#766b5e', '#9b8f80'] },
    { key: 'saturn', tr: 'Satürn', en: 'Saturn', r: 128, orbit: 1500, ang: 70, style: 'gas', rings: true, pal: ['#9c7b4e', '#bf9e6c', '#dbc290', '#eedcb4', '#f8eed6'] },
    { key: 'enceladus', tr: 'Enceladus', en: 'Enceladus', r: 16, parent: 'saturn', orbit: 285, ang: 30, style: 'cracked', pal: ['#7fa3bb', '#d7e1e7', '#ecf2f5', '#ffffff'] },
    { key: 'rhea', tr: 'Rhea', en: 'Rhea', r: 24, parent: 'saturn', orbit: 330, ang: 110, style: 'rocky', craters: 15, pal: ['#8e9398', '#b0b5ba', '#cfd3d7', '#eceff1'] },
    { key: 'titan', tr: 'Titan', en: 'Titan', r: 44, parent: 'saturn', orbit: 400, ang: 60, style: 'haze', pal: ['#8a561c', '#ad762c', '#cc9642', '#e2b76a'] },
    { key: 'uranus', tr: 'Uranüs', en: 'Uranus', r: 96, orbit: 1850, ang: 190, style: 'ice', pal: ['#4aa6b3', '#66c0cb', '#8ad6dc', '#b6ebee'] },
    { key: 'miranda', tr: 'Miranda', en: 'Miranda', r: 14, parent: 'uranus', orbit: 140, ang: 150, style: 'rocky', craters: 6, pal: ['#7a7a7e', '#9c9ca0', '#bdbdc1', '#dcdce0'] },
    { key: 'titania', tr: 'Titania', en: 'Titania', r: 24, parent: 'uranus', orbit: 180, ang: 230, style: 'rocky', craters: 14, pal: ['#6e6a6a', '#928d8c', '#b4afad', '#d4cfcc'] },
    { key: 'neptune', tr: 'Neptün', en: 'Neptune', r: 94, orbit: 2150, ang: 335, style: 'ice', spot: true, pal: ['#183a9c', '#2853c4', '#4677e0', '#7fa3f0'] },
    { key: 'triton', tr: 'Triton', en: 'Triton', r: 32, parent: 'neptune', orbit: 170, ang: 300, style: 'rocky', craters: 8, pal: ['#8a7672', '#b49f98', '#d6c3bb', '#efe4de'] },
    { key: 'pluto', tr: 'Plüton', en: 'Pluto', r: 34, orbit: 2400, ang: 100, style: 'pluto', pal: ['#5e4332', '#94705a', '#c9ab8c', '#efe2cf'] },
    { key: 'charon', tr: 'Charon', en: 'Charon', r: 22, parent: 'pluto', orbit: 72, ang: 60, style: 'rocky', craters: 10, pal: ['#4f4c4d', '#747071', '#9b9696', '#c3bebd'] },
    { key: 'makemake', tr: 'Makemake', en: 'Makemake', r: 22, orbit: 2500, ang: 160, style: 'rocky', craters: 6, pal: ['#6e3c2a', '#9a5e45', '#c28767', '#e2b498'] },
    { key: 'haumea', tr: 'Haumea', en: 'Haumea', r: 22, orbit: 2560, ang: 250, style: 'ice', pal: ['#b8bcc0', '#d4d8db', '#eaedef', '#ffffff'] },
    { key: 'eris', tr: 'Eris', en: 'Eris', r: 30, orbit: 2650, ang: 20, style: 'rocky', craters: 8, pal: ['#a9adb0', '#c8cbcd', '#e1e3e4', '#f6f7f7'] }
  ];
  UG.SUN_R = 105;
  UG.TERRAIN_KEYS = ['plains', 'highland', 'mountain'];

  const pack = (r, g, b) => ((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
  UG.pack = pack;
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
    const tex = new Uint32Array(N);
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
    const S = { worlds, byKey, N, solid, terrain, worldOf, nbr, tex, total };
    const earth = UG.buildEarth(512, 256, seed);
    for (const w of worlds) paintWorld(S, w, seed, earth);
    return S;
  };

  const TER_SHADE = [1, 0.95, 1.07];
  const BIOME_TERRAIN = [0, 1, 1, 1, 0, 0, 1, 1, 2, 1];

  function paintWorld(S, w, seed, earth) {
    const { r, D, base } = w;
    const ws = seed + w.id * 7919;
    const pal = (w.pal || []).map(UG.hexToRgb);
    const n = D * D;
    const U = new Float32Array(n), V = new Float32Array(n), Z = new Float32Array(n);
    const elev = new Float32Array(n), mask = new Uint8Array(n), crat = new Int8Array(n);
    const rng = new UG.RNG(ws);
    const craters = [];
    for (let k = 0; k < (w.craters || 0); k++) {
      const a = rng.next() * Math.PI * 2, d = Math.sqrt(rng.next()) * 0.95;
      craters.push([Math.cos(a) * d, Math.sin(a) * d, 0.05 + Math.pow(rng.next(), 2.2) * 0.28]);
    }
    for (let i = 0; i < n; i++) {
      if (!S.solid[base + i]) continue;
      const x = i % D, y = (i - x) / D;
      mask[i] = 1;
      const u = (x - r) / (r + 0.5), v = (y - r) / (r + 0.5);
      const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
      U[i] = u; V[i] = v; Z[i] = z;
      let e = UG.fbm3(u * 2.4 + 5, v * 2.4, z * 2.4, ws, 4);
      for (const c of craters) {
        const d = Math.hypot(u - c[0], v - c[1]) / c[2];
        if (d < 0.8) crat[i] = -1;
        else if (d < 1.05) { crat[i] = 1; e += 0.25; }
      }
      elev[i] = e;
    }
    const er = UG.rankNormalize(elev, mask);
    for (let i = 0; i < n; i++) {
      if (!mask[i]) continue;
      const t = base + i, u = U[i], v = V[i], z = Z[i], e = er[i];
      let ter = e < 0.55 ? 0 : e < 0.84 ? 1 : 2;
      let c;
      if (w.style === 'earth') {
        const res = earthColor(u, v, z, ws, earth);
        c = res[0]; ter = res[1];
      } else {
        c = styleColor(w, pal, u, v, z, e, crat[i], ws);
      }
      S.terrain[t] = ter;
      const sh = (z > 0.5 ? 1 : z > 0.25 ? 0.89 : 0.78) * (w.style === 'earth' ? 1 : TER_SHADE[ter]);
      S.tex[t] = pack(Math.min(255, c[0] * sh), Math.min(255, c[1] * sh), Math.min(255, c[2] * sh));
    }
  }

  const pick = (pal, i) => pal[Math.max(0, Math.min(pal.length - 1, i | 0))];

  function styleColor(w, pal, u, v, z, e, cr, ws) {
    switch (w.style) {
      case 'rocky': {
        let i = e < 0.3 ? 1 : e < 0.75 ? 2 : 3;
        if (w.maria && UG.fbm3(u * 1.4 + 9, v * 1.4, z * 1.4, ws + 5, 3) < 0.4) i -= 1;
        if (cr === -1) i -= 1; else if (cr === 1) i += 1;
        return pick(pal, i);
      }
      case 'gas': {
        if (w.spot) {
          const dx = (u - 0.3) / 0.2, dy = (v - 0.3) / 0.11, d = dx * dx + dy * dy;
          if (d < 1) return d < 0.45 ? [184, 80, 46] : [212, 128, 84];
        }
        const tb = UG.fbm3(u * 3, v * 3, z * 3, ws + 11, 4);
        const s = v * (w.r > 140 ? 7.5 : 6) + (tb - 0.5) * 2.4;
        return pick(pal, Math.floor((Math.sin(s * Math.PI) * 0.5 + 0.5) * pal.length * 0.999));
      }
      case 'ice': {
        if (w.spot) {
          const dx = (u + 0.28) / 0.17, dy = (v - 0.22) / 0.1;
          if (dx * dx + dy * dy < 1) return pal[0];
        }
        const tb = UG.fbm3(u * 2.5, v * 2.5, z * 2.5, ws + 3, 3);
        if (tb > 0.66) return pal[3];
        const s = v * 2.2 + (tb - 0.5) * 1.4;
        return pick(pal, 1 + Math.floor((Math.sin(s * Math.PI) * 0.5 + 0.5) * 2.999));
      }
      case 'swirl': {
        const q = UG.fbm3(u * 2, v * 2, z * 2, ws + 1, 3);
        const tb = UG.fbm3(u * 3 + q * 3, v * 3 - q * 2, z * 3, ws + 2, 4);
        return pick(pal, Math.floor((tb - 0.3) / 0.4 * 4));
      }
      case 'mars': {
        if (Math.abs(v) > 0.84 + (UG.fbm3(u * 6, v * 6, z * 6, ws + 7, 2) - 0.5) * 0.2) return [240, 234, 228];
        let i = e < 0.25 ? 0 : e < 0.6 ? 1 : e < 0.88 ? 2 : 3;
        if (UG.fbm3(u * 1.6 + 3, v * 1.6, z * 1.6, ws + 5, 3) < 0.4) i -= 1;
        return pick(pal, i);
      }
      case 'volcanic': {
        const s = UG.fbm3(u * 9, v * 9, z * 9, ws + 4, 2);
        if (s > 0.71) return pal[0];
        if (s > 0.67) return [190, 72, 30];
        return pick(pal, e < 0.5 ? 2 : 3);
      }
      case 'cracked': {
        const c1 = UG.fbm3(u * 5 + 1, v * 5, z * 5, ws + 6, 3), c2 = UG.fbm3(u * 8, v * 8 + 2, z * 8, ws + 8, 2);
        if (Math.abs(c1 - 0.5) < 0.018 || Math.abs(c2 - 0.5) < 0.012) return pal[0];
        return pick(pal, e < 0.4 ? 1 : e < 0.8 ? 2 : 3);
      }
      case 'haze': {
        const tb = UG.fbm3(u * 2, v * 2, z * 2, ws, 3);
        return pick(pal, Math.floor(((v + (tb - 0.5) * 0.8) * 0.5 + 0.5) * 3.99));
      }
      case 'pluto': {
        const dx = (u - 0.18) / 0.34, dy = (v - 0.2) / 0.3;
        if (dx * dx + dy * dy < 1) return pal[3];
        return pick(pal, e < 0.35 ? 0 : e < 0.75 ? 1 : 2);
      }
    }
    return pal[1];
  }

  // Earth seen from above the Atlantic, using the land map from earth.js.
  const LAT0 = 12 * D2R, LON0 = -28 * D2R;
  function earthColor(u, v, z, ws, earth) {
    const X = u, Y = -v, rho = Math.hypot(X, Y);
    let lat = LAT0, lon = LON0;
    if (rho > 1e-6) {
      const c = Math.asin(Math.min(1, rho)), sc = Math.sin(c);
      lat = Math.asin(Math.max(-1, Math.min(1, z * Math.sin(LAT0) + Y * sc * Math.cos(LAT0) / rho)));
      lon = LON0 + Math.atan2(X * sc, rho * z * Math.cos(LAT0) - Y * sc * Math.sin(LAT0));
    }
    let lo = lon / D2R;
    lo = ((lo + 180) % 360 + 360) % 360;
    const gx = Math.min(511, Math.floor(lo / 360 * 512));
    const gy = Math.max(0, Math.min(255, Math.floor((90 - lat / D2R) / 180 * 256)));
    const cell = gy * 512 + gx;
    let col, ter = 0;
    if (earth.land[cell]) {
      const b = earth.biome[cell];
      col = UG.hexToRgb(UG.BIOME_INFO[b].color);
      ter = BIOME_TERRAIN[b];
    } else {
      col = UG.fbm3(u * 3, v * 3, z * 3, ws + 2, 3) > 0.55 ? [36, 92, 168] : [27, 74, 140];
    }
    const cl = UG.fbm3(u * 3.2 + 20, v * 5, z * 3.2, ws + 9, 4);
    if (cl > 0.65) col = [col[0] + (245 - col[0]) * 0.7, col[1] + (248 - col[1]) * 0.7, col[2] + (252 - col[2]) * 0.7];
    return [col, ter];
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
