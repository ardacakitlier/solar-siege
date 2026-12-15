'use strict';
// Pixel globe renderer: orthographic projection into a low-res buffer, scaled up without smoothing.
(function (UG) {
  const PS = 2; // CSS pixels per art pixel
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const L = (() => { const v = [-0.62, 0.40, 0.68]; const n = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / n); })();
  const WATER = [[44, 108, 160], [34, 88, 140], [27, 72, 122], [22, 60, 106], [18, 50, 92], [15, 42, 80]];

  // 9x9 pixel icons
  const ICONS = {
    capital: ['....#....', '...###...', '#########', '.#######.', '..#####..', '..##.##..', '.##...##.', '.#.....#.', '.........'],
    mineE: ['....#....', '...###...', '...#.#...', '..#####..', '..#.#.#..', '.###.###.', '.#..#..#.', '##.###.##', '#########'],
    mineM: ['..#####..', '.#######.', '##..##.##', '#..##...#', '..##.....', '.##......', '##.......', '#........', '.........'],
    mineR: ['.........', '..#####..', '.#.#.#.#.', '#########', '.##.#.##.', '..#.#.#..', '...###...', '....#....', '.........'],
    solar: ['....#....', '.#..#..#.', '..#####..', '..#####..', '#########', '..#####..', '..#####..', '.#..#..#.', '....#....'],
    partsF: ['.......#.', '.......#.', '.......#.', '#..#..###', '##.##.###', '#########', '#.#.#.#.#', '#########', '#########'],
    chipF: ['..#.#.#..', '..#.#.#..', '#########', '..#...#..', '###.#.###', '..#...#..', '#########', '..#.#.#..', '..#.#.#..'],
    fuelF: ['....#....', '....##...', '...###...', '..#####..', '.###.###.', '.##...##.', '.##...##.', '..##.##..', '...###...'],
    city: ['......###', '......#.#', '......###', '###...#.#', '#.#...###', '#########', '#.##.##.#', '#########', '#########'],
    energy: ['.....##..', '....##...', '...##....', '..######.', '....##...', '...##....', '..##.....', '.##......', '.........'],
    metal: ['.........', '.........', '..#####..', '..#####..', '.#######.', '.#######.', '#########', '#########', '.........'],
    rare: ['.........', '..#####..', '.#.#.#.#.', '#########', '.##.#.##.', '..#.#.#..', '...###...', '....#....', '.........'],
    parts: ['....#....', '.#.###.#.', '..#####..', '.###.###.', '###...###', '.###.###.', '..#####..', '.#.###.#.', '....#....'],
    chips: ['..#.#.#..', '.........', '#.#####.#', '..#...#..', '#.#.#.#.#', '..#...#..', '#.#####.#', '.........', '..#.#.#..'],
    fuel: ['....#....', '....##...', '...###...', '..#####..', '.###.###.', '.##...##.', '.##...##.', '..##.##..', '...###...'],
    credits: ['..#####..', '.#.....#.', '#...#...#', '#..###..#', '#..#....#', '#...##..#', '#..###..#', '.#..#..#.', '..#####..'],
    happy: ['..#####..', '.#.....#.', '#..#.#..#', '#..#.#..#', '#.......#', '#.#...#.#', '#..###..#', '.#.....#.', '..#####..'],
    sad: ['..#####..', '.#.....#.', '#..#.#..#', '#..#.#..#', '#.......#', '#..###..#', '#.#...#.#', '.#.....#.', '..#####..']
  };
  const PLANE = ['...#...', '...#...', '..###..', '#######', '...#...', '..###..', '.......'];
  const SHIP = ['..........', '.....##...', '..##.##...', '..##.###..', '##########', '.########.', '..######..', '..........'];
  UG.ICONS = ICONS;

  // Small icon image for HTML buttons
  UG.iconDataURL = function (type, color) {
    const bm = ICONS[type];
    const c = document.createElement('canvas');
    c.width = 11; c.height = 11;
    const x = c.getContext('2d');
    x.fillStyle = color || '#e8ecff';
    for (let r = 0; r < 9; r++) for (let k = 0; k < 9; k++) if (bm[r][k] === '#') x.fillRect(1 + k, 1 + r, 1, 1);
    return c.toDataURL();
  };

  // point between two unit vectors (spherical), t in 0..1
  function slerp(w, a, b, t) {
    const d = UG.clamp(w.dot(a, b), -1, 1), om = Math.acos(d), so = Math.sin(om);
    if (so < 1e-6) return [w.vx[a], w.vy[a], w.vz[a]];
    const fa = Math.sin((1 - t) * om) / so, fb = Math.sin(t * om) / so;
    return [w.vx[a] * fa + w.vx[b] * fb, w.vy[a] * fa + w.vy[b] * fb, w.vz[a] * fa + w.vz[b] * fb];
  }

  class Renderer {
    constructor(canvas, world) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.w = world;
      this.sim = null;
      this.lon0 = 30 * Math.PI / 180;
      this.lat0 = 22 * Math.PI / 180;
      this.zoom = 1;
      this.anim = null;
      this.autoRotate = true;
      this.clouds = true;
      this.hoverCell = -1;
      this.hoverState = 0; this.selState = 0; this.focusPower = 0;
      this.clock = 0; // game days, drives the ships and planes
      this.art = document.createElement('canvas');
      this.actx = this.art.getContext('2d');
      this.cellColor = new Uint32Array(world.N);
      this.iconCache = new Map();
      this.computeBaseColors();
      this.refreshAll();
      this.resize();
    }

    setSim(sim) {
      this.sim = sim;
      this.refreshAll();
    }

    computeBaseColors() {
      const w = this.w, N = w.N;
      const bc = this.baseRGB = new Uint8Array(N * 3);
      const pal = UG.BIOME_INFO.map(b => UG.hexToRgb(b.color));
      for (let i = 0; i < N; i++) {
        let c, f;
        if (w.land[i]) { c = pal[w.biome[i]]; f = 0.9 + (w.noise[i] / 255) * 0.18; }
        else { c = WATER[Math.min(6, w.shallow[i]) - 1]; f = 0.97 + (w.noise[i] / 255) * 0.06; }
        bc[i * 3] = Math.min(255, c[0] * f);
        bc[i * 3 + 1] = Math.min(255, c[1] * f);
        bc[i * 3 + 2] = Math.min(255, c[2] * f);
      }
    }

    updateCell(i) {
      const bc = this.baseRGB, w = this.w;
      let r = bc[i * 3], g = bc[i * 3 + 1], b = bc[i * 3 + 2];
      const o = w.powerOf[i];
      if (o) {
        const pc = this.powerRGB[o], nb = w.nb, k = i * 4, st = w.stateOf[i];
        let edge = 0;
        for (let d = 0; d < 4; d++) {
          const j = nb[k + d];
          if (j < 0 || w.stateOf[j] === st) continue;
          if (w.powerOf[j] !== o) { edge = 2; break; }
          if (d === 1 || d === 2) edge = 1; // one cell thick between two states of the same power
        }
        const m = edge === 2 ? 0.92 : 0.56;
        r = r * (1 - m) + pc[0] * m; g = g * (1 - m) + pc[1] * m; b = b * (1 - m) + pc[2] * m;
        if (edge === 1) { r *= 0.62; g *= 0.62; b *= 0.62; }
      }
      this.cellColor[i] = ((255 << 24) | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)) >>> 0;
    }

    refreshAll() {
      this.powerRGB = UG.POWERS.map(p => p && UG.hexToRgb(p.color));
      for (let i = 0; i < this.w.N; i++) this.updateCell(i);
    }

    resize() {
      const dpr = this.dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = this.cw = window.innerWidth, ch = this.ch = window.innerHeight;
      this.cv.width = Math.round(cw * dpr);
      this.cv.height = Math.round(ch * dpr);
      this.cv.style.width = cw + 'px';
      this.cv.style.height = ch + 'px';
      const aw = this.aw = Math.ceil(cw / PS), ah = this.ah = Math.ceil(ch / PS);
      this.art.width = aw; this.art.height = ah;
      this.img = this.actx.createImageData(aw, ah);
      this.buf32 = new Uint32Array(this.img.data.buffer);
      const n = aw * ah;
      this.pixIdx = new Int32Array(n);
      this.pixCell = new Int32Array(n);
      this.pixShade = new Uint16Array(n);
      this.pixRim = new Uint8Array(n);
      this.baseR = Math.min(aw, ah) * 0.40;
      this.buildBackground();
      this.buildMoon();
      this.projKey = null;
      this.projDirty = true;
    }

    buildBackground() {
      const aw = this.aw, ah = this.ah;
      const c = this.bg = document.createElement('canvas');
      c.width = aw; c.height = ah;
      const x = c.getContext('2d');
      const img = x.createImageData(aw, ah);
      const d = new Uint32Array(img.data.buffer);
      const rng = new UG.RNG(777);
      for (let y = 0; y < ah; y++) {
        const t = y / ah;
        const base = ((255 << 24) | ((14 + t * 8) << 16) | ((7 + t * 3) << 8) | (5 + t * 2)) >>> 0;
        for (let k = 0; k < aw; k++) d[y * aw + k] = base;
      }
      const stars = Math.floor(aw * ah / 160);
      for (let s = 0; s < stars; s++) {
        const px = rng.int(aw), py = rng.int(ah);
        const v = 90 + rng.int(166);
        const tint = rng.next();
        const r = tint < 0.15 ? v : Math.round(v * 0.85), g = Math.round(v * 0.9), b = tint > 0.8 ? Math.round(v * 0.7) : v;
        d[py * aw + px] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
        if (rng.next() < 0.05 && px > 0 && px < aw - 1 && py > 0 && py < ah - 1) {
          const dim = ((255 << 24) | ((b >> 1) << 16) | ((g >> 1) << 8) | (r >> 1)) >>> 0;
          d[py * aw + px - 1] = dim; d[py * aw + px + 1] = dim; d[(py - 1) * aw + px] = dim; d[(py + 1) * aw + px] = dim;
        }
      }
      // The Sun, off to the left, with a dithered glow
      const sx = aw * 0.03, sy = ah * 0.2, sr = ah * 0.07;
      for (let y = Math.max(0, Math.floor(sy - sr * 4)); y < Math.min(ah, sy + sr * 4); y++) {
        for (let k = 0; k < Math.min(aw, sx + sr * 4); k++) {
          const dist = Math.hypot(k - sx, y - sy) / sr;
          const i = y * aw + k;
          if (dist <= 1) {
            const e = dist > 0.85 ? 0 : 1;
            d[i] = e ? 0xff9ef6ff : 0xff4fd8ff;
          } else if (dist < 4) {
            const a = Math.pow(1 - (dist - 1) / 3, 2.2) * 0.55;
            if (a > BAYER[(y & 3) * 4 + (k & 3)] * 0.55) {
              const cur = d[i];
              const r = cur & 255, g = (cur >> 8) & 255, b = (cur >> 16) & 255;
              const nr = Math.min(255, r + 120 * a + 30), ng = Math.min(255, g + 80 * a + 15), nbb = Math.min(255, b + 20 * a);
              d[i] = ((255 << 24) | ((nbb | 0) << 16) | ((ng | 0) << 8) | (nr | 0)) >>> 0;
            }
          }
        }
      }
      x.putImageData(img, 0, 0);
    }

    buildMoon() {
      const r = Math.max(4, Math.round(this.baseR * 0.16));
      const s = 2 * r + 1;
      const c = this.moon = document.createElement('canvas');
      c.width = s; c.height = s;
      const x = c.getContext('2d');
      const img = x.createImageData(s, s);
      const d = new Uint32Array(img.data.buffer);
      const craters = [[-0.3, -0.2, 0.25], [0.35, 0.3, 0.18], [0.1, -0.5, 0.12], [-0.2, 0.45, 0.15]];
      for (let y = 0; y < s; y++) {
        for (let k = 0; k < s; k++) {
          const nx = (k - r) / (r + 0.5), ny = -(y - r) / (r + 0.5);
          const r2 = nx * nx + ny * ny;
          if (r2 > 1) continue;
          const z = Math.sqrt(1 - r2);
          let br = 0.25 + 0.85 * Math.max(0, nx * L[0] + ny * L[1] + z * L[2]);
          for (const cr of craters) if (Math.hypot(nx - cr[0], ny - cr[1]) < cr[2]) br *= 0.78;
          br = Math.floor(br * 6 + BAYER[(y & 3) * 4 + (k & 3)]) / 6;
          const v = Math.min(255, Math.round(170 * br));
          d[y * s + k] = ((255 << 24) | (Math.round(v * 1.02) << 16) | (v << 8) | v) >>> 0;
        }
      }
      x.putImageData(img, 0, 0);
    }

    // ---------- view ----------
    get R() { return this.baseR * this.zoom; }
    get Rcss() { return this.baseR * this.zoom * PS; }
    get cellPx() { return this.Rcss * this.w.cellRad; }

    rotateBy(dx, dy) {
      const k = 1 / this.Rcss;
      this.lon0 -= dx * k;
      this.lat0 = UG.clamp(this.lat0 + dy * k, -1.4, 1.4);
      this.anim = null;
      this.projDirty = true;
    }

    zoomBy(f, sx, sy) {
      const nz = UG.clamp(this.zoom * f, 0.7, 9);
      if (nz === this.zoom) return;
      if (f > 1 && sx != null) {
        const c = this.screenToCell(sx, sy);
        if (c >= 0) {
          const t = 1 - 1 / f;
          const w = this.w;
          const cx = Math.cos(this.lat0) * Math.cos(this.lon0), cy = Math.cos(this.lat0) * Math.sin(this.lon0), cz = Math.sin(this.lat0);
          const vx = cx + (w.vx[c] - cx) * t, vy = cy + (w.vy[c] - cy) * t, vz = cz + (w.vz[c] - cz) * t;
          const n = Math.hypot(vx, vy, vz);
          this.lat0 = UG.clamp(Math.asin(vz / n), -1.4, 1.4);
          this.lon0 = Math.atan2(vy, vx);
        }
      }
      this.zoom = nz;
      this.anim = null;
      this.projDirty = true;
    }

    centerOn(cell, zoom) {
      if (cell < 0) return;
      let lon = this.w.lonOf(cell);
      const lat = this.w.latOf(cell);
      while (lon - this.lon0 > Math.PI) lon -= 2 * Math.PI;
      while (lon - this.lon0 < -Math.PI) lon += 2 * Math.PI;
      this.anim = { t: 0, lon0: this.lon0, lat0: this.lat0, z0: this.zoom, lon, lat: UG.clamp(lat, -1.4, 1.4), z: zoom || this.zoom };
    }

    basis() {
      const sl = Math.sin(this.lon0), cl = Math.cos(this.lon0), sp = Math.sin(this.lat0), cp = Math.cos(this.lat0);
      return { cx: cp * cl, cy: cp * sl, cz: sp, ex: -sl, ey: cl, ez: 0, nx: -sp * cl, ny: -sp * sl, nz: cp };
    }

    // world unit vector -> screen CSS px; z<0 means far side
    project(vx, vy, vz, B) {
      B = B || this.basis();
      const x = vx * B.ex + vy * B.ey + vz * B.ez;
      const y = vx * B.nx + vy * B.ny + vz * B.nz;
      const z = vx * B.cx + vy * B.cy + vz * B.cz;
      const Rc = this.Rcss;
      return { x: this.aw * PS / 2 + x * Rc, y: this.ah * PS / 2 - y * Rc, z };
    }
    projectCell(c, B) { return this.project(this.w.vx[c], this.w.vy[c], this.w.vz[c], B); }

    screenToCell(sx, sy) {
      const R = this.R;
      const nx = (sx / PS - this.aw / 2) / R, ny = -(sy / PS - this.ah / 2) / R;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) return -1;
      const z = Math.sqrt(1 - r2);
      const sp = Math.sin(this.lat0), cp = Math.cos(this.lat0);
      const lat = Math.asin(UG.clamp(z * sp + ny * cp, -1, 1));
      const lon = this.lon0 + Math.atan2(nx, z * cp - ny * sp);
      return this.w.cellAt(lat, lon);
    }

    rebuildProjection() {
      this.projDirty = false;
      const aw = this.aw, ah = this.ah, R = this.R, cx = aw / 2, cy = ah / 2;
      const sp = Math.sin(this.lat0), cp = Math.cos(this.lat0), lon0 = this.lon0;
      const W = this.w.W, H = this.w.H, TWO_PI = 2 * Math.PI;
      // Spinning around the poles only shifts longitude: reuse rows and offsets, skip the trig.
      const key = this.lat0 + '|' + this.zoom + '|' + aw + '|' + ah;
      if (key === this.projKey) {
        const n = this.pixCount, rowBase = this.pixRow, dl = this.pixDl, pixCell = this.pixCell;
        for (let k = 0; k < n; k++) {
          let u = (lon0 + dl[k]) / TWO_PI + 0.5;
          u -= Math.floor(u);
          let gx = (u * W) | 0; if (gx >= W) gx = W - 1;
          pixCell[k] = rowBase[k] + gx;
        }
        return;
      }
      this.projKey = key;
      if (!this.pixRow || this.pixRow.length !== this.pixIdx.length) {
        this.pixRow = new Int32Array(this.pixIdx.length);
        this.pixDl = new Float32Array(this.pixIdx.length);
      }
      const pixRow = this.pixRow, pixDl = this.pixDl;
      const buf = this.buf32;
      buf.fill(0);
      const ring = 0.07, outer = (1 + ring) * (1 + ring);
      const Rr = R * (1 + ring);
      const y0 = Math.max(0, Math.floor(cy - Rr)), y1 = Math.min(ah, Math.ceil(cy + Rr));
      const x0 = Math.max(0, Math.floor(cx - Rr)), x1 = Math.min(aw, Math.ceil(cx + Rr));
      const pixIdx = this.pixIdx, pixCell = this.pixCell, pixShade = this.pixShade, pixRim = this.pixRim;
      let k = 0;
      for (let y = y0; y < y1; y++) {
        const ny = -((y + 0.5) - cy) / R;
        const ny2 = ny * ny;
        for (let x = x0; x < x1; x++) {
          const nx = ((x + 0.5) - cx) / R;
          const r2 = nx * nx + ny2;
          const bay = BAYER[((y & 3) << 2) | (x & 3)];
          if (r2 <= 1) {
            const z = Math.sqrt(1 - r2);
            const lat = Math.asin(z * sp + ny * cp);
            const dl = Math.atan2(nx, z * cp - ny * sp);
            let u = (lon0 + dl) / TWO_PI + 0.5;
            u -= Math.floor(u);
            let gx = (u * W) | 0; if (gx >= W) gx = W - 1;
            let gy = ((0.5 - lat / Math.PI) * H) | 0; if (gy < 0) gy = 0; else if (gy >= H) gy = H - 1;
            pixIdx[k] = y * aw + x;
            pixRow[k] = gy * W;
            pixDl[k] = dl;
            pixCell[k] = gy * W + gx;
            const d = nx * L[0] + ny * L[1] + z * L[2];
            const br = 0.24 + 0.86 * Math.max(0, d) + 0.06 * z;
            const q = Math.min(1.08, Math.floor(br * 7 + bay) / 7);
            pixShade[k] = Math.max(48, Math.round(q * 256));
            const rim = Math.pow(1 - z, 3);
            pixRim[k] = Math.min(200, Math.round(rim * 230 * (0.4 + 0.6 * Math.max(0, d + 0.3))));
            k++;
          } else if (r2 <= outer) {
            const t = (Math.sqrt(r2) - 1) / ring;
            const lit = Math.max(0, nx * L[0] + ny * L[1] + 0.3);
            const a = Math.pow(1 - t, 2) * (0.35 + 0.6 * lit);
            if (a > bay * 0.9) {
              const al = Math.min(255, Math.round(a * 255));
              buf[y * aw + x] = ((al << 24) | (255 << 16) | (175 << 8) | 105) >>> 0;
            }
          }
        }
      }
      this.pixCount = k;
    }

    paintGlobe(now) {
      const n = this.pixCount, idx = this.pixIdx, cells = this.pixCell, sh = this.pixShade, rim = this.pixRim;
      const buf = this.buf32, cc = this.cellColor, w = this.w, W = w.W;
      const clouds = this.clouds ? w.cloud : null;
      const shift = Math.floor(now * 0.0004) % W;
      const so = w.stateOf, po = w.powerOf, hs = this.hoverState, ss = this.selState, fp = this.focusPower;
      const rowOf = w.rowOf, colOf = w.colOf;
      for (let k = 0; k < n; k++) {
        const c = cells[k];
        const col = cc[c];
        let r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
        if (hs && so[c] === hs) { r += (255 - r) >> 3; g += (255 - g) >> 3; b += (255 - b) >> 3; }
        if (ss && so[c] === ss) { r += (255 - r) >> 2; g += (255 - g) >> 2; b += (255 - b) >> 2; }
        if (fp && po[c] && po[c] !== fp) { r = (r * 140) >> 8; g = (g * 140) >> 8; b = (b * 140) >> 8; }
        if (clouds) {
          const a = clouds[rowOf[c] * W + ((colOf[c] + shift) % W)];
          if (a) { r += ((238 - r) * a) >> 8; g += ((242 - g) * a) >> 8; b += ((250 - b) * a) >> 8; }
        }
        const s = sh[k];
        r = (r * s) >> 8; g = (g * s) >> 8; b = (b * s) >> 8;
        if (r > 255) r = 255; if (g > 255) g = 255; if (b > 255) b = 255;
        const rm = rim[k];
        if (rm) { r += ((110 - r) * rm) >> 8; g += ((175 - g) * rm) >> 8; b += ((255 - b) * rm) >> 8; }
        buf[idx[k]] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
      }
      this.actx.putImageData(this.img, 0, 0);
    }

    // ---------- frame ----------
    frame(now, dt) {
      if (this.anim) {
        const a = this.anim;
        a.t = Math.min(1, a.t + dt / 0.6);
        const e = a.t < 0.5 ? 2 * a.t * a.t : 1 - Math.pow(-2 * a.t + 2, 2) / 2;
        this.lon0 = a.lon0 + (a.lon - a.lon0) * e;
        this.lat0 = a.lat0 + (a.lat - a.lat0) * e;
        this.zoom = a.z0 + (a.z - a.z0) * e;
        this.projDirty = true;
        if (a.t >= 1) this.anim = null;
      }
      if (this.autoRotate) { this.lon0 += dt * 0.06; this.projDirty = true; }
      if (this.projDirty) this.rebuildProjection();
      this.paintGlobe(now);

      const ctx = this.ctx, dpr = this.dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const W = this.aw * PS * dpr, H = this.ah * PS * dpr;
      ctx.drawImage(this.bg, 0, 0, W, H);
      // The Moon always passes behind Earth so it never hides territory.
      const moonPos = this.moonPos(now);
      if (moonPos) this.drawMoon(moonPos);
      ctx.drawImage(this.art, 0, 0, W, H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.drawOverlays(now);
    }

    moonPos(now) {
      if (this.zoom > 1.6) return null;
      const a = now * 0.00005;
      const R = this.R;
      return {
        x: (this.aw / 2 + Math.cos(a) * R * 1.75) * PS,
        y: (this.ah / 2 + Math.sin(a) * R * 0.22 - R * 0.12) * PS,
        behind: Math.sin(a) < 0
      };
    }

    drawMoon(p) {
      const s = this.moon.width * PS;
      this.ctx.drawImage(this.moon, (p.x - s / 2) * this.dpr, (p.y - s / 2) * this.dpr, s * this.dpr, s * this.dpr);
    }

    iconCanvas(type, rgb, u, ghost) {
      const key = type + '|' + rgb.join(',') + '|' + u + '|' + (ghost ? 1 : 0);
      let c = this.iconCache.get(key);
      if (c) return c;
      const bm = ICONS[type], size = 9 * u + 2 * u + 2;
      c = document.createElement('canvas');
      c.width = size; c.height = size;
      const x = c.getContext('2d');
      x.fillStyle = UG.rgbStr(rgb);
      x.fillRect(0, 0, size, size);
      x.fillStyle = ghost ? 'rgba(8,10,22,0.6)' : '#0a0d1c';
      x.fillRect(1, 1, size - 2, size - 2);
      x.fillStyle = ghost ? 'rgba(255,255,255,0.75)' : '#f4f6ff';
      for (let r = 0; r < 9; r++) for (let k = 0; k < 9; k++) if (bm[r][k] === '#') x.fillRect(1 + u + k * u, 1 + u + r * u, u, u);
      this.iconCache.set(key, c);
      return c;
    }

    // small sprites (plane, cargo ship) in a player's colour
    spriteCanvas(kind, rgb, u) {
      const key = 'sp|' + kind + '|' + rgb.join(',') + '|' + u;
      let c = this.iconCache.get(key);
      if (c) return c;
      const bm = kind === 'plane' ? PLANE : SHIP;
      const n = bm.length, m = bm[0].length;
      c = document.createElement('canvas');
      c.width = m * u + 2; c.height = n * u + 2;
      const x = c.getContext('2d');
      // dark outline first, then the colour
      x.fillStyle = 'rgba(5,7,16,0.9)';
      for (let r = 0; r < n; r++) for (let k = 0; k < m; k++) if (bm[r][k] === '#') x.fillRect(k * u, r * u, u + 2, u + 2);
      x.fillStyle = UG.rgbStr(rgb.map(v => Math.min(255, v + 40)));
      for (let r = 0; r < n; r++) for (let k = 0; k < m; k++) if (bm[r][k] === '#') x.fillRect(1 + k * u, 1 + r * u, u, u);
      this.iconCache.set(key, c);
      return c;
    }

    drawSprite(sp, x, y, ang, flip) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      if (ang) ctx.rotate(ang);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
      ctx.restore();
    }

    // screen position of a point given as a 3D unit vector (times h for altitude)
    projV(v, B, h) { return this.project(v[0] * (h || 1), v[1] * (h || 1), v[2] * (h || 1), B); }

    // Ships and planes between the powers. Every trade deal adds ships, friendly powers also fly and sail on their own.
    drawTraffic(B, u) {
      const sim = this.sim, w = this.w, t = this.clock;
      const lanes = new Map();
      const add = (a, b, n, mine) => { const k = a < b ? a * 8 + b : b * 8 + a; const l = lanes.get(k) || { a: Math.min(a, b), b: Math.max(a, b), n: 0, mine: false }; l.n += n; l.mine = l.mine || mine; lanes.set(k, l); };
      for (let a = 1; a < 8; a++) for (let b = a + 1; b < 8; b++) if (!sim || sim.rel[a][b] > 0) add(a, b, 1, false);
      if (sim) for (const d of sim.deals) add(d.a, d.b, 2, d.a === sim.human || d.b === sim.human);
      for (const l of lanes.values()) {
        const path = UG.seaRoute(w, l.a, l.b);
        if (path) {
          const n = Math.min(6, l.n), trip = path.length / 9; // days for one crossing
          for (let k = 0; k < n; k++) {
            const x = (t / trip + k * 2 / n + l.a * 0.37 + l.b * 0.71) % 2, back = x > 1;
            const f = (back ? 2 - x : x) * (path.length - 1), i = Math.floor(f), j = Math.min(path.length - 1, i + 1), q = f - i;
            const v = [0, 1, 2].map(m => path[i][m] + (path[j][m] - path[i][m]) * q);
            const p = this.projV(v, B);
            if (p.z < 0.06) continue;
            const ahead = this.projV(path[UG.clamp(i + (back ? -3 : 3), 0, path.length - 1)], B);
            const sp = this.spriteCanvas('ship', this.powerRGB[k % 2 ? l.a : l.b], l.mine ? u + 1 : Math.max(1, u));
            this.drawSprite(sp, p.x, p.y, 0, ahead.x < p.x);
          }
        }
        // passenger and cargo flights between the capitals
        if (!sim || sim.rel[l.a][l.b] > 5) {
          const a = UG.STATES[UG.CAPITAL[l.a]].cell, b = UG.STATES[UG.CAPITAL[l.b]].cell;
          const far = Math.acos(UG.clamp(w.dot(a, b), -1, 1)) / w.cellRad, trip = far / 26;
          const x = (t / trip + l.a * 0.53 + l.b * 0.29) % 2.6;
          if (x < 2 && Math.abs(x - 1) > 0.04) {
            const back = x > 1, f = back ? 2 - x : x, h = 1 + 0.045 * Math.sin(Math.PI * f);
            const p = this.projV(slerp(w, a, b, f), B, h), p2 = this.projV(slerp(w, a, b, UG.clamp(f + (back ? -0.02 : 0.02), 0, 1)), B, h);
            if (p.z > 0.06) this.drawSprite(this.spriteCanvas('plane', this.powerRGB[back ? l.b : l.a], u + 1), p.x, p.y, Math.atan2(p2.y - p.y, p2.x - p.x) + Math.PI / 2);
          }
        }
      }
    }

    drawOverlays(now) {
      const ctx = this.ctx, sim = this.sim, B = this.basis();
      const cellPx = this.cellPx, u = UG.clamp(Math.floor(cellPx / 5), 1, 3);
      this.drawTraffic(B, u);
      // buildings: your own always as icons, the others as dots until you zoom in
      if (sim) {
        for (let s = 1; s < UG.STATES.length; s++) {
          const S = UG.STATES[s], list = sim.states[s].b;
          const p0 = this.projectCell(S.cell, B);
          if (p0.z < -0.1) continue;
          const icons = S.power === sim.human || cellPx > 8 || s === this.selState;
          list.forEach((b, i) => {
            const p = this.projectCell(S.spots[i] || S.cell, B);
            if (p.z < 0.08) return;
            const x = Math.round(p.x), y = Math.round(p.y);
            if (!icons) {
              ctx.fillStyle = 'rgba(5,7,16,0.85)'; ctx.fillRect(x - 2, y - 2, 5, 5);
              ctx.fillStyle = '#e8ecff'; ctx.fillRect(x - 1, y - 1, 3, 3);
              return;
            }
            const ic = this.iconCanvas(b.type, this.powerRGB[S.power], Math.max(1, Math.min(u, 2)), !b.lvl || b.stall > 0);
            const ix = Math.round(x - ic.width / 2), iy = Math.round(y - ic.height / 2);
            ctx.drawImage(ic, ix, iy);
            if (b.job) {
              ctx.fillStyle = '#0a0d1c'; ctx.fillRect(ix, iy + ic.height + 1, ic.width, 3);
              ctx.fillStyle = '#7cff9b'; ctx.fillRect(ix, iy + ic.height + 1, Math.round(ic.width * (1 - b.job / b.total)), 3);
            }
          });
        }
      }
      // capitals and names
      for (let p = 1; p < 8; p++) {
        const S = UG.STATES[UG.CAPITAL[p]], q = this.projectCell(S.cell, B);
        if (q.z < 0.12 || !this.names) continue;
        const ic = this.iconCanvas('capital', this.powerRGB[p], Math.max(1, Math.min(u, 2)), false);
        ctx.drawImage(ic, Math.round(q.x - ic.width / 2), Math.round(q.y - ic.height / 2));
        const size = UG.clamp(cellPx * 3.2, 12, 20);
        this.text(UG.L(UG.POWERS[p].name), q.x, q.y - ic.height / 2 - size * 0.8, size, sim && p === sim.human ? '#ffffff' : '#dfe5ff', true);
      }
      if (cellPx > 6.5 || this.selState) {
        for (let s = 1; s < UG.STATES.length; s++) {
          if (cellPx <= 6.5 && s !== this.selState) continue;
          const S = UG.STATES[s], q = this.projectCell(S.cell, B);
          if (q.z < 0.25) continue;
          this.text(UG.L(S.name), q.x, q.y + 15 + u * 5, s === this.selState ? 13 : 11, s === this.selState ? '#ffe082' : '#c9d3ff', s === this.selState);
        }
      }
    }

    text(s, x, y, size, color, bold) {
      const ctx = this.ctx;
      ctx.font = (bold ? 'bold ' : '') + Math.round(size) + 'px Consolas, "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, size / 4);
      ctx.strokeStyle = 'rgba(5,7,16,0.9)';
      ctx.lineJoin = 'round';
      ctx.strokeText(s, Math.round(x), Math.round(y));
      ctx.fillStyle = color;
      ctx.fillText(s, Math.round(x), Math.round(y));
    }
  }
  UG.Renderer = Renderer;
  UG.PS = PS;
})(window.UG);
