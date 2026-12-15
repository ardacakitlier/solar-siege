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
    city: ['......###', '......#.#', '......###', '###...#.#', '#.#...###', '#########', '#.##.##.#', '#########', '#########'],
    factory: ['.......#.', '.......#.', '.......#.', '#..#..###', '##.##.###', '#########', '#.#.#.#.#', '#########', '#########'],
    plant: ['.#..#....', '..#..#...', '.#..#....', '..#####..', '...###...', '...###...', '..#####..', '.#######.', '#########'],
    university: ['....#....', '..#####..', '#########', '.........', '.#.#.#.#.', '.#.#.#.#.', '.#.#.#.#.', '#########', '#########'],
    barracks: ['....##...', '....###..', '....#....', '...###...', '..#####..', '.###.###.', '###...###', '##.....##', '#########'],
    fort: ['#.#...#.#', '###...###', '#########', '.#######.', '.##.#.##.', '.#######.', '.###.###.', '.##...##.', '#########'],
    port: ['...###...', '...#.#...', '...###...', '.#######.', '....#....', '#...#...#', '##..#..##', '.##.#.##.', '..#####..'],
    airport: ['....#....', '...###...', '...###...', '.#######.', '#########', '...###...', '...###...', '..#####..', '.........'],
    silo: ['....#....', '...###...', '...###...', '...#.#...', '...###...', '...###...', '..#####..', '.##.#.##.', '.#..#..#.'],
    shield: ['.#######.', '##.....##', '#...#...#', '#..###..#', '#.#####.#', '#..###..#', '.#..#..#.', '..#...#..', '...###...'],
    missile: ['...###...', '..#...#..', '.#..#..#.', '#...#...#', '#.#####.#', '#...#...#', '.#..#..#.', '..#...#..', '...###...'],
    bomb: ['......#..', '.....#.#.', '....#....', '..####...', '.######..', '.######..', '.######..', '..####...', '.........'],
    para: ['..#####..', '.#######.', '#########', '#.......#', '.#.....#.', '..#...#..', '...#.#...', '....#....', '...###...']
  };
  const PLANE = ['...#...', '...#...', '..###..', '#######', '...#...', '..###..', '.......'];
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
      this.hoverOwner = 0;
      this.preview = null; // {type, cell, ok}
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
      this.iconCache.clear();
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
      const bc = this.baseRGB;
      let r = bc[i * 3], g = bc[i * 3 + 1], b = bc[i * 3 + 2];
      const sim = this.sim;
      if (sim) {
        const o = sim.owner[i];
        if (o > 0) {
          const pc = sim.players[o].rgb;
          const nb = this.w.nb, k = i * 4, own = sim.owner;
          let border = false;
          for (let d = 0; d < 4; d++) { const j = nb[k + d]; if (j >= 0 && own[j] !== o) { border = true; break; } }
          if (border) {
            r = r * 0.12 + Math.min(255, pc[0] * 1.1 + 25) * 0.88;
            g = g * 0.12 + Math.min(255, pc[1] * 1.1 + 25) * 0.88;
            b = b * 0.12 + Math.min(255, pc[2] * 1.1 + 25) * 0.88;
          } else {
            r = r * 0.58 + pc[0] * 0.42; g = g * 0.58 + pc[1] * 0.42; b = b * 0.58 + pc[2] * 0.42;
          }
        }
        const sc = sim.scorch[i];
        if (sc) {
          const f = sc / 255 * 0.75;
          r = r * (1 - f) + 30 * f; g = g * (1 - f) + 22 * f; b = b * (1 - f) + 18 * f;
        }
      }
      this.cellColor[i] = ((255 << 24) | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)) >>> 0;
    }

    refreshAll() {
      for (let i = 0; i < this.w.N; i++) this.updateCell(i);
      if (this.sim) { this.sim.dirty.length = 0; this.sim.dirtyFlag.fill(0); }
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
      const own = this.sim ? this.sim.owner : null;
      const ho = this.hoverOwner;
      const rowOf = w.rowOf, colOf = w.colOf;
      for (let k = 0; k < n; k++) {
        const c = cells[k];
        const col = cc[c];
        let r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
        if (ho && own[c] === ho) { r += (255 - r) >> 3; g += (255 - g) >> 3; b += (255 - b) >> 3; }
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
      const sim = this.sim;
      if (sim && sim.dirty.length) {
        const d = sim.dirty, f = sim.dirtyFlag;
        for (let k = 0; k < d.length; k++) { this.updateCell(d[k]); f[d[k]] = 0; }
        d.length = 0;
      }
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
      if (sim) this.drawOverlays(now);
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
      const bm = kind === 'plane' ? PLANE : ['.......', '...#...', '...##..', '...#...', '#######', '.#####.', '.......'];
      const n = bm.length, size = n * u + 2;
      c = document.createElement('canvas');
      c.width = size; c.height = size;
      const x = c.getContext('2d');
      // dark outline first, then the colour
      x.fillStyle = 'rgba(5,7,16,0.9)';
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (bm[r][k] === '#') x.fillRect(k * u, r * u, u + 2, u + 2);
      x.fillStyle = UG.rgbStr(rgb.map(v => Math.min(255, v + 40)));
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (bm[r][k] === '#') x.fillRect(1 + k * u, 1 + r * u, u, u);
      this.iconCache.set(key, c);
      return c;
    }

    drawSprite(sp, x, y, ang) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      if (ang) ctx.rotate(ang);
      ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
      ctx.restore();
    }

    // screen position of a point given as a 3D unit vector (times h for altitude)
    projV(v, B, h) { return this.project(v[0] * (h || 1), v[1] * (h || 1), v[2] * (h || 1), B); }

    // ---------- flows: trade ships, cargo planes, troop columns (eye candy that follows real routes) ----------
    stepFlows(B) {
      const sim = this.sim, w = this.w, now = sim.time;
      if (!this.flows || this.flowSim !== sim) { this.flows = []; this.flowSim = sim; this.routes = new Map(); this.nextFlow = 0; }
      this.flows = this.flows.filter(f => now - f.t0 < f.dur && now >= f.t0 - 0.01);
      if (now < this.nextFlow || this.flows.length > 170) return;
      this.nextFlow = now + 0.35;
      const vis = c => this.projectCell(c, B).z > 0.05;
      const rng = Math.random;
      const factories = new Map();
      for (const st of sim.structs.values()) {
        if (st.type !== 'factory' || !st.built) continue;
        if (!factories.has(st.owner)) factories.set(st.owner, []);
        factories.get(st.owner).push(st);
      }
      // troop columns from supply points to the front of every attack on screen
      for (const a of sim.attacks) {
        if (!a.cand.length || rng() > 0.7) continue;
        const to = a.cand[(rng() * a.cand.length) | 0];
        if (!vis(to)) continue;
        const P = sim.players[a.attacker];
        let from = a.base >= 0 ? a.base : -1, bd = -2;
        for (const s of P.supply) { const d = w.dot(s, to); if (d > bd) { bd = d; from = s; } }
        if (from < 0) continue;
        const cells = Math.acos(UG.clamp(w.dot(from, to), -1, 1)) / w.cellRad;
        this.flows.push({ kind: 'troop', owner: a.attacker, a: from, b: to, t0: now, dur: Math.max(0.6, cells / 9) });
      }
      // trade between ports and airports on different land masses
      for (let id = 1; id < sim.players.length; id++) {
        const P = sim.players[id];
        if (!P.alive || rng() > 0.12) continue;
        if (P.ports.length > 1) {
          const a = P.ports[(rng() * P.ports.length) | 0], b = P.ports[(rng() * P.ports.length) | 0];
          if (a !== b && w.comp[a.cell] !== w.comp[b.cell] && (vis(a.cell) || vis(b.cell))) {
            const key = a.cell + '|' + b.cell;
            let path = this.routes.get(key);
            if (path === undefined) { path = sim.waterPath(b.cell, id, a.cell); this.routes.set(key, path); }
            if (path) this.flows.push({ kind: 'ship', owner: id, path, t0: now, dur: Math.max(3, path.length / 5) });
          }
        }
        if (P.airports.length > 1) {
          const a = P.airports[(rng() * P.airports.length) | 0], b = P.airports[(rng() * P.airports.length) | 0];
          if (a !== b && (vis(a.cell) || vis(b.cell))) {
            const cells = Math.acos(UG.clamp(w.dot(a.cell, b.cell), -1, 1)) / w.cellRad;
            this.flows.push({ kind: 'cargo', owner: id, a: a.cell, b: b.cell, t0: now, dur: Math.max(2, cells / 8) });
          }
        }
        // goods rolling from a factory on screen to the capital
        const fs = factories.get(id);
        if (fs && rng() < 0.5) {
          const cap = sim.structs.get(P.capitalId);
          const f = fs[(rng() * fs.length) | 0];
          if (cap && w.comp[f.cell] === w.comp[cap.cell] && vis(f.cell)) {
            const cells = Math.acos(UG.clamp(w.dot(f.cell, cap.cell), -1, 1)) / w.cellRad;
            this.flows.push({ kind: 'goods', owner: id, a: f.cell, b: cap.cell, t0: now, dur: Math.max(1, cells / 5) });
          }
        }
      }
    }

    drawFlows(B, u) {
      if (!this.flows) return;
      const ctx = this.ctx, sim = this.sim, w = this.w, now = sim.time;
      for (const f of this.flows) {
        const t = UG.clamp((now - f.t0) / f.dur, 0, 1);
        const rgb = sim.players[f.owner].rgb;
        if (f.kind === 'ship') {
          const pos = t * (f.path.length - 1), i0 = Math.floor(pos), i1 = Math.min(f.path.length - 1, i0 + 1), k = pos - i0;
          const c0 = f.path[i0], c1 = f.path[i1];
          const p = this.project(w.vx[c0] + (w.vx[c1] - w.vx[c0]) * k, w.vy[c0] + (w.vy[c1] - w.vy[c0]) * k, w.vz[c0] + (w.vz[c1] - w.vz[c0]) * k, B);
          if (p.z < 0.05) continue;
          this.drawSprite(this.spriteCanvas('ship', rgb, Math.max(1, u - 1)), p.x, p.y, 0);
        } else if (f.kind === 'cargo') {
          const v = slerp(w, f.a, f.b, t), v2 = slerp(w, f.a, f.b, Math.min(1, t + 0.02));
          const h = 1 + 0.05 * Math.sin(Math.PI * t);
          const p = this.projV(v, B, h), p2 = this.projV(v2, B, h);
          if (p.z < 0.05) continue;
          this.drawSprite(this.spriteCanvas('plane', rgb, Math.max(1, u - 1)), p.x, p.y, Math.atan2(p2.y - p.y, p2.x - p.x) + Math.PI / 2);
        } else {
          const p = this.projV(slerp(w, f.a, f.b, t), B);
          if (p.z < 0.05) continue;
          const s = f.kind === 'troop' ? Math.max(2, u + 1) : Math.max(2, u);
          ctx.fillStyle = 'rgba(5,7,16,0.85)';
          ctx.fillRect(Math.round(p.x - s / 2) - 1, Math.round(p.y - s / 2) - 1, s + 2, s + 2);
          ctx.fillStyle = f.kind === 'troop' ? UG.rgbStr(rgb.map(v => Math.min(255, v + 60))) : '#ffe082';
          ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        }
      }
    }

    // ---------- planes on missions ----------
    drawMissions(B, u, now) {
      const sim = this.sim, w = this.w, ctx = this.ctx;
      const C = UG.C;
      const pos = [];
      for (const m of sim.missions) {
        const rgb = sim.players[m.owner].rgb;
        const sp = this.spriteCanvas('plane', rgb, Math.max(1, u));
        const n = Math.min(m.planes, 5);
        if (m.phase === 'loiter') {
          // circle over the target
          const c = m.to;
          const nx = w.vx[c], ny = w.vy[c], nz = w.vz[c];
          let ex = -ny, ey = nx, ez = 0;
          const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
          const fx = ny * ez - nz * ey, fy = nz * ex - nx * ez, fz = nx * ey - ny * ex;
          const rad = C.AIR_RADIUS * 0.55 * w.cellRad;
          for (let k = 0; k < n; k++) {
            const a = now / 900 + m.id * 1.7 + k * 2 * Math.PI / n;
            const ca = Math.cos(a) * rad, sa = Math.sin(a) * rad;
            const v = [nx + ex * ca + fx * sa, ny + ey * ca + fy * sa, nz + ez * ca + fz * sa];
            const p = this.projV(v, B, 1.02);
            if (p.z < 0.05) continue;
            const a2 = a + 0.1, v2 = [nx + ex * Math.cos(a2) * rad + fx * Math.sin(a2) * rad, ny + ey * Math.cos(a2) * rad + fy * Math.sin(a2) * rad, nz + ez * Math.cos(a2) * rad + fz * Math.sin(a2) * rad];
            const p2 = this.projV(v2, B, 1.02);
            this.drawSprite(sp, p.x, p.y, Math.atan2(p2.y - p.y, p2.x - p.x) + Math.PI / 2);
            pos.push({ m, x: p.x, y: p.y });
          }
          // bombs falling
          if (m.kind === 'bomb' && (Math.floor(now / 120) + m.id) % 3 === 0) {
            const p = this.projectCell(m.to, B);
            if (p.z > 0.05) {
              const r = C.AIR_RADIUS * this.cellPx * 0.6;
              ctx.fillStyle = '#ffd54f';
              for (let k = 0; k < 3; k++) ctx.fillRect(Math.round(p.x + (Math.random() - 0.5) * r * 2), Math.round(p.y + (Math.random() - 0.5) * r * 2), 2, 3);
            }
          }
        } else {
          const t = UG.clamp(m.t / m.dur, 0, 1);
          const a = m.phase === 'out' ? m.from : m.from, b = m.phase === 'out' ? m.to : m.home;
          const h = 1 + 0.04 * Math.sin(Math.PI * t);
          for (let k = 0; k < n; k++) {
            const tk = Math.max(0, t - k * 0.015);
            const v = slerp(w, a, b, tk), v2 = slerp(w, a, b, Math.min(1, tk + 0.02));
            const p = this.projV(v, B, h), p2 = this.projV(v2, B, h);
            if (p.z < 0.05) continue;
            const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 5;
            this.drawSprite(sp, p.x + off, p.y + Math.abs(off) * 0.5, Math.atan2(p2.y - p.y, p2.x - p.x) + Math.PI / 2);
            pos.push({ m, x: p.x + off, y: p.y });
          }
        }
        if (m.planes > 0 && (m.owner === 1 || this.zoom > 1.6)) {
          const p = this.projectCell(m.phase === 'loiter' ? m.to : m.to, B);
          if (m.phase === 'loiter' && p.z > 0.05) this.text('✈' + m.planes, p.x, p.y - C.AIR_RADIUS * this.cellPx * 0.75, 10, '#fff');
        }
      }
      // tracers between hostile planes close together
      if (pos.length > 1) {
        ctx.strokeStyle = 'rgba(255,240,180,0.85)';
        ctx.lineWidth = 1;
        for (let i = 0; i < pos.length; i++) {
          for (let j = i + 1; j < pos.length; j++) {
            const a = pos[i], b = pos[j];
            if (a.m.owner === b.m.owner || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 60 || Math.random() > 0.15) continue;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(a.x + (b.x - a.x) * 0.6, a.y + (b.y - a.y) * 0.6);
            ctx.stroke();
          }
        }
      }
    }

    // dashed ring of `rad` cells around a cell
    ring(cell, rad, B, color, dash) {
      const p = this.projectCell(cell, B);
      if (p.z < 0.05) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      if (dash) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad * this.cellPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawOverlays(now) {
      const ctx = this.ctx, sim = this.sim, w = this.w;
      const B = this.basis();
      const cellPx = this.cellPx;
      const u = UG.clamp(Math.floor(cellPx / 4), 1, 3);
      const C = UG.C;

      // structures (zoomed out, other players' buildings shrink to dots so the map stays readable)
      const compact = u === 1;
      for (const s of sim.structs.values()) {
        const p = this.projectCell(s.cell, B);
        if (p.z < 0.08) continue;
        const pl = sim.players[s.owner];
        if (compact && s.owner !== 1 && s.type !== 'capital') {
          const x = Math.round(p.x), y = Math.round(p.y);
          ctx.fillStyle = 'rgba(5,7,16,0.85)';
          ctx.fillRect(x - 2, y - 2, 5, 5);
          ctx.fillStyle = s.built ? '#e8ecff' : '#8796c9';
          ctx.fillRect(x - 1, y - 1, 3, 3);
          continue;
        }
        const ic = this.iconCanvas(s.type, pl.rgb, u, !s.built);
        const x = Math.round(p.x - ic.width / 2), y = Math.round(p.y - ic.height / 2);
        ctx.drawImage(ic, x, y);
        if (!s.built) {
          ctx.fillStyle = '#0a0d1c';
          ctx.fillRect(x, y + ic.height + 1, ic.width, 3);
          ctx.fillStyle = '#7cff9b';
          ctx.fillRect(x, y + ic.height + 1, Math.round(ic.width * s.prog), 3);
        }
      }

      // trade, goods and troop columns
      this.stepFlows(B);
      this.drawFlows(B, u);

      // landing ships
      for (const b of sim.boats) {
        const i0 = Math.min(b.path.length - 1, Math.floor(b.pos)), i1 = Math.min(b.path.length - 1, i0 + 1);
        const t = b.pos - i0, c0 = b.path[i0], c1 = b.path[i1];
        const vx = w.vx[c0] + (w.vx[c1] - w.vx[c0]) * t, vy = w.vy[c0] + (w.vy[c1] - w.vy[c0]) * t, vz = w.vz[c0] + (w.vz[c1] - w.vz[c0]) * t;
        const p = this.project(vx, vy, vz, B);
        if (p.z < 0.05) continue;
        const rgb = sim.players[b.owner].rgb;
        const bu = Math.max(2, u);
        const x = Math.round(p.x), y = Math.round(p.y);
        ctx.fillStyle = '#0a0d1c';
        ctx.fillRect(x - 3 * bu - 1, y - 2 * bu - 1, 6 * bu + 2, 4 * bu + 2);
        ctx.fillStyle = UG.rgbStr(rgb);
        ctx.fillRect(x - 3 * bu, y, 6 * bu, bu);
        ctx.fillRect(x - 2 * bu, y + bu, 4 * bu, bu);
        ctx.fillStyle = '#f4f6ff';
        ctx.fillRect(x - bu, y - 2 * bu, bu, 2 * bu);
        ctx.fillRect(x, y - bu, bu, bu);
        if (this.zoom > 1.4 || b.owner === 1) this.text(UG.fmt(b.troops), x, y - 2 * bu - 6, 10, '#fff');
      }

      // planes
      this.drawMissions(B, u, now);

      // missiles: arc with a little altitude
      for (const m of sim.missiles) {
        const t = m.t / m.dur;
        const pts = 18;
        for (let k = 0; k <= pts; k++) {
          const s = t * k / pts;
          const v = slerp(w, m.from, m.to, s);
          const p = this.projV(v, B, 1 + 0.12 * Math.sin(Math.PI * s));
          if (p.z < 0) continue;
          const head = k === pts;
          ctx.fillStyle = head ? '#ffffff' : `rgba(255,${120 + k * 6},60,${0.25 + 0.75 * k / pts})`;
          const sz = head ? 5 : 3;
          ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
        }
        const tp = this.projectCell(m.to, B);
        if (tp.z > 0 && (Math.floor(now / 250) % 2)) {
          ctx.strokeStyle = '#ff5252';
          ctx.lineWidth = 2;
          const r = (m.r || C.MISSILE_RADIUS) * cellPx;
          ctx.strokeRect(Math.round(tp.x - r), Math.round(tp.y - r), Math.round(2 * r), Math.round(2 * r));
        }
      }

      // explosions, interceptions, bomb puffs, parachutes
      const step = Math.max(2, Math.round(cellPx / 2));
      const blob = (x, y, r, color) => {
        ctx.fillStyle = color;
        for (let yy = -r; yy <= r; yy += step) {
          const half = Math.sqrt(Math.max(0, r * r - yy * yy));
          ctx.fillRect(Math.round(x - half), Math.round(y + yy), Math.round(half * 2), step);
        }
      };
      for (const e of sim.explosions) {
        const age = sim.time - e.t0;
        if (e.kind === 'intercept') {
          const v = slerp(w, e.from, e.cell, e.frac || 0.8);
          const p = this.projV(v, B, 1 + 0.12 * Math.sin(Math.PI * (e.frac || 0.8)));
          if (p.z < 0) continue;
          const k = Math.min(1, age / 1.2);
          blob(p.x, p.y, 4 + 10 * k, `rgba(140,220,255,${0.9 * (1 - k)})`);
          continue;
        }
        const p = this.projectCell(e.cell, B);
        if (p.z < 0) continue;
        if (e.kind === 'bomb') {
          const k = Math.min(1, age / 1.2);
          blob(p.x, p.y, Math.max(3, cellPx * (0.6 + 1.2 * k)), `rgba(255,${Math.round(190 - 120 * k)},70,${0.85 * (1 - k)})`);
        } else if (e.kind === 'para') {
          const k = Math.min(1, age / 2);
          for (let i = 0; i < 3; i++) {
            const x = p.x + (i - 1) * 10, y = p.y - 26 * (1 - k) - 4;
            ctx.fillStyle = 'rgba(244,246,255,' + (1 - k * 0.6) + ')';
            ctx.fillRect(Math.round(x - 4), Math.round(y - 4), 9, 3);
            ctx.fillRect(Math.round(x), Math.round(y + 2), 1, 4);
          }
        } else {
          const k = age / 2;
          blob(p.x, p.y, (e.r || C.MISSILE_RADIUS) * cellPx * (0.35 + 0.8 * k), `rgba(255,${Math.round(200 - 150 * k)},80,${0.75 * (1 - k)})`);
        }
      }

      // labels
      for (let id = 1; id < sim.players.length; id++) {
        const p = sim.players[id];
        if (!p.alive || p.labelCell < 0) continue;
        const pp = this.projectCell(p.labelCell, B);
        if (pp.z < 0.2) continue;
        const fs = Math.min(26, Math.sqrt(p.area) * cellPx * 0.32);
        if (fs < 8 && id !== 1) continue;
        const f = Math.max(9, fs);
        this.text(UG.playerName(p), pp.x, pp.y - f * 0.2, f, id === 1 ? '#ffffff' : '#f0f3ff', true);
        this.text(UG.fmt(p.troops), pp.x, pp.y + f * 0.95, Math.max(8, f * 0.75), '#ffe082');
      }

      // mode helpers: airport ranges, enemy shields, build preview
      const pv = this.preview;
      if (pv) {
        const me = sim.players[1];
        if (pv.type === 'bomb' || pv.type === 'para') {
          for (const s of me.airports) this.ring(s.cell, sim.airRange(me), B, 'rgba(124,255,155,0.45)', true);
        }
        if (pv.type === 'missile' || pv.type === 'bomb') {
          for (let id = 2; id < sim.players.length; id++) for (const s of sim.players[id].shields) this.ring(s.cell, C.SHIELD_RADIUS, B, 'rgba(140,220,255,0.5)', true);
        }
      }
      if (pv && pv.cell >= 0) {
        const p = this.projectCell(pv.cell, B);
        if (p.z > 0) {
          const col = pv.ok ? '#7cff9b' : '#ff6b6b';
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          let r = 0;
          if (pv.type === 'spawn') r = C.SPAWN_RADIUS;
          else if (pv.type === 'fort') r = C.FORT_RADIUS;
          else if (pv.type === 'shield') r = C.SHIELD_RADIUS;
          else if (pv.type === 'missile') r = pv.r || C.MISSILE_RADIUS;
          else if (pv.type === 'bomb' || pv.type === 'para') r = C.AIR_RADIUS;
          if (r) {
            const pulse = 1 + 0.08 * Math.sin(now / 160);
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * cellPx * pulse, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (ICONS[pv.type]) {
            const ic = this.iconCanvas(pv.type, pv.ok ? [124, 255, 155] : [255, 107, 107], u, true);
            ctx.drawImage(ic, Math.round(p.x - ic.width / 2), Math.round(p.y - ic.height / 2));
          }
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
