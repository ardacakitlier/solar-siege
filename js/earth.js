'use strict';
// Builds the Earth land mask and biomes on the lat/lon grid.
(function (UG) {
  const B = UG.BIOME = { WATER: 0, GRASS: 1, FOREST: 2, JUNGLE: 3, SAVANNA: 4, DESERT: 5, TUNDRA: 6, TAIGA: 7, MOUNTAIN: 8, ICE: 9 };
  UG.BIOME_INFO = [
    { key: 'water', habit: 0, cost: 1, color: '#1b4a80' },
    { key: 'grass', habit: 1.0, cost: 1.0, color: '#6aa84f' },
    { key: 'forest', habit: 0.8, cost: 1.3, color: '#3f7f3a' },
    { key: 'jungle', habit: 0.6, cost: 1.5, color: '#2d6b33' },
    { key: 'savanna', habit: 0.7, cost: 1.0, color: '#b3a650' },
    { key: 'desert', habit: 0.25, cost: 1.15, color: '#dcc283' },
    { key: 'tundra', habit: 0.25, cost: 1.2, color: '#9aa58a' },
    { key: 'taiga', habit: 0.45, cost: 1.3, color: '#4a7560' },
    { key: 'mountain', habit: 0.3, cost: 2.0, color: '#8c8173' },
    { key: 'ice', habit: 0.05, cost: 1.6, color: '#e4edf3' }
  ];

  // Scanline fill of one polygon (even-odd), with longitude wrap-around. Returns cells set.
  function rasterize(poly, W, H, mask, val) {
    const n = poly.length;
    const xs = new Float64Array(n), ys = new Float64Array(n);
    let ymin = Infinity, ymax = -Infinity;
    for (let k = 0; k < n; k++) {
      xs[k] = (poly[k][0] + 180) / 360 * W;
      ys[k] = (90 - poly[k][1]) / 180 * H;
      if (ys[k] < ymin) ymin = ys[k];
      if (ys[k] > ymax) ymax = ys[k];
    }
    const r0 = Math.max(0, Math.floor(ymin - 1)), r1 = Math.min(H - 1, Math.ceil(ymax + 1));
    const inter = [];
    let count = 0;
    for (let row = r0; row <= r1; row++) {
      const yc = row + 0.5;
      inter.length = 0;
      for (let k = 0, j = n - 1; k < n; j = k++) {
        const ya = ys[j], yb = ys[k];
        if ((ya <= yc && yb > yc) || (yb <= yc && ya > yc)) {
          const t = (yc - ya) / (yb - ya);
          inter.push(xs[j] + t * (xs[k] - xs[j]));
        }
      }
      inter.sort((a, b) => a - b);
      for (let q = 0; q + 1 < inter.length; q += 2) {
        const c0 = Math.ceil(inter[q] - 0.5), c1 = Math.floor(inter[q + 1] - 0.5);
        for (let c = c0; c <= c1; c++) {
          const x = ((c % W) + W) % W;
          mask[row * W + x] = val;
          count++;
        }
      }
    }
    return count;
  }

  function centroidCell(poly, W, H) {
    let sx = 0, sy = 0;
    for (const p of poly) { sx += p[0]; sy += p[1]; }
    sx /= poly.length; sy /= poly.length;
    const x = ((Math.floor((sx + 180) / 360 * W) % W) + W) % W;
    const y = UG.clamp(Math.floor((90 - sy) / 180 * H), 0, H - 1);
    return y * W + x;
  }

  UG.buildEarth = function (W, H, seed) {
    const D = UG.EARTH_DATA;
    const N = W * H;
    const land = new Uint8Array(N);
    for (const p of D.LAND) {
      const n = rasterize(p, W, H, land, 1);
      if (n === 0 && p.island) land[centroidCell(p, W, H)] = 1;
    }
    for (const p of D.WATER) rasterize(p, W, H, land, 0);

    // Fill one-cell pinholes of water fully surrounded by land.
    for (let y = 1; y < H - 1; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (land[i]) continue;
        if (land[i - W] && land[i + W] && land[y * W + (x + 1) % W] && land[y * W + (x + W - 1) % W]) land[i] = 1;
      }
    }

    const desert = new Uint8Array(N), mount = new Uint8Array(N), icecap = new Uint8Array(N);
    for (const p of D.DESERTS) rasterize(p, W, H, desert, 1);
    for (const p of D.MOUNTAINS) rasterize(p, W, H, mount, 1);
    rasterize(D.GREENLAND, W, H, icecap, 1);

    // Noise for variety, ranked so thresholds are percentages of land.
    const n1 = new Float32Array(N), n2 = new Float32Array(N);
    for (let y = 0; y < H; y++) {
      const lat = (90 - (y + 0.5) * 180 / H) * Math.PI / 180;
      const cl = Math.cos(lat), sl = Math.sin(lat);
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!land[i]) continue;
        const lon = (-180 + (x + 0.5) * 360 / W) * Math.PI / 180;
        const vx = cl * Math.cos(lon), vy = cl * Math.sin(lon), vz = sl;
        n1[i] = UG.fbm3(vx * 3.2 + 11, vy * 3.2, vz * 3.2, seed, 4);
        n2[i] = UG.fbm3(vx * 9, vy * 9 + 5, vz * 9, seed + 77, 3);
      }
    }
    const u1 = UG.rankNormalize(n1, land), u2 = UG.rankNormalize(n2, land);

    const biome = new Uint8Array(N);
    const inBox = (lon, lat, a, b, c, d) => lon >= a && lon <= b && lat >= c && lat <= d;
    for (let y = 0; y < H; y++) {
      const lat = 90 - (y + 0.5) * 180 / H;
      const a = Math.abs(lat);
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!land[i]) continue;
        const lon = -180 + (x + 0.5) * 360 / W;
        const r1 = u1[i], r2 = u2[i];
        let coastal = false;
        if (y > 0 && !land[i - W]) coastal = true;
        if (y < H - 1 && !land[i + W]) coastal = true;
        if (!land[y * W + (x + 1) % W] || !land[y * W + (x + W - 1) % W]) coastal = true;
        let b;
        if (lat < -60) b = B.ICE;
        else if (icecap[i]) b = (coastal && a < 72) ? B.TUNDRA : B.ICE;
        else if (a >= 76) b = B.ICE;
        else if (a >= 68) b = r1 > 0.8 ? B.ICE : B.TUNDRA;
        else if (mount[i] && r2 > 0.2) b = B.MOUNTAIN;
        else if (desert[i] && r2 > 0.12) b = B.DESERT;
        else if (lat >= 60) b = r1 > 0.55 ? B.TUNDRA : B.TAIGA;
        else if (lat >= 50) b = r1 > 0.75 ? B.FOREST : B.TAIGA;
        else if (lat <= -50) b = r1 > 0.6 ? B.TUNDRA : B.GRASS;
        else if (a >= 23) {
          if (inBox(lon, lat, -106, -95, 30, 50)) b = r1 > 0.85 ? B.FOREST : B.GRASS;
          else if (inBox(lon, lat, 30, 100, 40, 52)) b = r1 > 0.8 ? B.FOREST : B.GRASS;
          else if (inBox(lon, lat, -92, -65, 28, 50)) b = r1 > 0.3 ? B.FOREST : B.GRASS;
          else b = r1 > 0.5 ? B.FOREST : B.GRASS;
        } else if (a >= 10) {
          if (inBox(lon, lat, 92, 125, 0, 23)) b = r1 > 0.35 ? B.JUNGLE : B.FOREST;
          else if (inBox(lon, lat, -100, -60, 0, 23)) b = r1 > 0.45 ? B.JUNGLE : B.FOREST;
          else b = r1 > 0.7 ? B.FOREST : B.SAVANNA;
        } else {
          if (inBox(lon, lat, 33, 52, -12, 10)) b = r1 > 0.8 ? B.FOREST : B.SAVANNA;
          else b = r1 > 0.15 ? B.JUNGLE : B.SAVANNA;
        }
        biome[i] = b;
      }
    }
    return { land, biome };
  };
})(window.UG);
