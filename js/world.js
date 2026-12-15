'use strict';
// The planet grid: geometry, neighbours, terrain values and BFS helpers.
(function (UG) {
  class World {
    constructor(seed) {
      const W = 512, H = 256, N = W * H;
      this.W = W; this.H = H; this.N = N; this.seed = seed;
      this.cellRad = Math.PI / H; // angular size of one cell
      const e = UG.buildEarth(W, H, seed);
      const land = this.land = e.land, biome = this.biome = e.biome;
      const vx = this.vx = new Float32Array(N), vy = this.vy = new Float32Array(N), vz = this.vz = new Float32Array(N);
      const area = this.area = new Float32Array(N);
      const habit = this.habit = new Float32Array(N), tcost = this.tcost = new Float32Array(N);
      const rowOf = this.rowOf = new Uint16Array(N), colOf = this.colOf = new Uint16Array(N);
      const nb = this.nb = new Int32Array(N * 4);
      let totalLand = 0;
      for (let y = 0; y < H; y++) {
        const lat = (90 - (y + 0.5) * 180 / H) * Math.PI / 180;
        const cl = Math.cos(lat), sl = Math.sin(lat);
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          const lon = (-180 + (x + 0.5) * 360 / W) * Math.PI / 180;
          vx[i] = cl * Math.cos(lon); vy[i] = cl * Math.sin(lon); vz[i] = sl;
          area[i] = cl; rowOf[i] = y; colOf[i] = x;
          const b = i * 4;
          nb[b] = y > 0 ? i - W : -1;
          nb[b + 1] = y * W + ((x + 1) % W);
          nb[b + 2] = y < H - 1 ? i + W : -1;
          nb[b + 3] = y * W + ((x + W - 1) % W);
          if (land[i]) {
            const info = UG.BIOME_INFO[biome[i]];
            habit[i] = info.habit; tcost[i] = info.cost;
            totalLand += cl;
          }
        }
      }
      this.totalLandArea = totalLand;

      // Coast flags and water depth (distance from land, 1..6)
      const coast = this.coast = new Uint8Array(N);
      const shallow = this.shallow = new Uint8Array(N);
      const q = new Int32Array(N);
      let qh = 0, qt = 0;
      for (let i = 0; i < N; i++) {
        const b = i * 4;
        for (let d = 0; d < 4; d++) {
          const j = nb[b + d];
          if (j < 0 || land[j] === land[i]) continue;
          if (land[i]) coast[i] = 1;
          else if (!shallow[i]) { shallow[i] = 1; q[qt++] = i; }
        }
      }
      while (qh < qt) {
        const c = q[qh++];
        if (shallow[c] >= 6) continue;
        const b = c * 4;
        for (let d = 0; d < 4; d++) {
          const j = nb[b + d];
          if (j >= 0 && !land[j] && !shallow[j]) { shallow[j] = shallow[c] + 1; q[qt++] = j; }
        }
      }
      for (let i = 0; i < N; i++) if (!land[i] && !shallow[i]) shallow[i] = 6;

      // Land masses (connected components) — bots only spawn on big ones
      const comp = this.comp = new Int32Array(N).fill(-1);
      const compSize = this.compSize = [];
      for (let s = 0; s < N; s++) {
        if (!land[s] || comp[s] >= 0) continue;
        const id = compSize.length;
        let h = 0, t = 0;
        q[t++] = s; comp[s] = id;
        while (h < t) {
          const c = q[h++];
          const b = c * 4;
          for (let d = 0; d < 4; d++) {
            const j = nb[b + d];
            if (j >= 0 && land[j] && comp[j] < 0) { comp[j] = id; q[t++] = j; }
          }
        }
        compSize.push(t);
      }

      // Per-cell shading noise and a static cloud map (drifted when drawn)
      const noise = this.noise = new Uint8Array(N);
      const cloud = this.cloud = new Uint8Array(N);
      const rng = new UG.RNG(seed ^ 0x5bd1e995);
      for (let i = 0; i < N; i++) {
        noise[i] = rng.int(256);
        const n = UG.fbm3(vx[i] * 2.2 + 3, vy[i] * 2.2, vz[i] * 4.5, seed + 999, 4);
        const c = UG.clamp((n - 0.54) * 5, 0, 1);
        cloud[i] = Math.round(c * 150);
      }

      this.stamp = new Uint32Array(N);
      this.gen = 0;
      this.queue = new Int32Array(N);
    }

    newGen() {
      this.gen++;
      if (this.gen > 4000000000) { this.stamp.fill(0); this.gen = 1; }
      return this.gen;
    }

    cellAt(latRad, lonRad) {
      let u = lonRad / (2 * Math.PI) + 0.5;
      u -= Math.floor(u);
      const x = Math.min(this.W - 1, Math.floor(u * this.W));
      const y = UG.clamp(Math.floor((0.5 - latRad / Math.PI) * this.H), 0, this.H - 1);
      return y * this.W + x;
    }

    latOf(i) { return (90 - (this.rowOf[i] + 0.5) * 180 / this.H) * Math.PI / 180; }
    lonOf(i) { return (-180 + (this.colOf[i] + 0.5) * 360 / this.W) * Math.PI / 180; }

    dot(a, b) { return this.vx[a] * this.vx[b] + this.vy[a] * this.vy[b] + this.vz[a] * this.vz[b]; }

    // All cells within an angular radius of center. Collects first, then calls cb (safe for nested BFS).
    forRadius(center, rad, cb) {
      const cosR = Math.cos(rad);
      const g = this.newGen();
      const st = this.stamp, q = this.queue, nb = this.nb, vx = this.vx, vy = this.vy, vz = this.vz;
      const cx = vx[center], cy = vy[center], cz = vz[center];
      let h = 0, t = 0;
      q[t++] = center; st[center] = g;
      while (h < t) {
        const c = q[h++];
        const b = c * 4;
        for (let d = 0; d < 4; d++) {
          const j = nb[b + d];
          if (j < 0 || st[j] === g) continue;
          st[j] = g;
          if (vx[j] * cx + vy[j] * cy + vz[j] * cz >= cosR) q[t++] = j;
        }
      }
      const out = Array.from(q.subarray(0, t));
      for (const c of out) cb(c);
      return out.length;
    }
  }
  UG.World = World;
})(window.UG);
