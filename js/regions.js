'use strict';
// Splits the land between the 42 states: each one spreads out from its centre over land,
// slower over mountains, so borders come out natural. Polar land stays shared.
(function (UG) {
  UG.buildRegions = function (w) {
    const N = w.N, nb = w.nb, rad = Math.PI / 180;
    const S = UG.STATES, n = S.length;
    const stateOf = w.stateOf = new Uint8Array(N), powerOf = w.powerOf = new Uint8Array(N);
    const polar = w.polar = new Uint8Array(N);
    const big = new Set(S.slice(1).map(s => w.comp[w.cellAt(s.lat * rad, s.lon * rad)]));
    for (let i = 0; i < N; i++) {
      if (!w.land[i]) continue;
      const lat = w.latOf(i) / rad, lon = w.lonOf(i) / rad;
      const greenland = lat > 59 && lon > -58 && lon < -12 && !(lat < 67 && lon > -25);
      if (lat < -60 || greenland || (lat > 73 && !big.has(w.comp[i]))) polar[i] = 1;
    }
    // Dijkstra from every state centre at once
    const dist = new Float32Array(N).fill(1e9);
    const heap = [];
    const push = (d, c) => {
      let i = heap.length; heap.push([d, c]);
      while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= d) break; heap[i] = heap[p]; i = p; heap[i] = [d, c]; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let k = 2 * i + 1;
          if (k >= heap.length) break;
          if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
          if (heap[k][0] >= last[0]) break;
          heap[i] = heap[k]; i = k;
        }
        heap[i] = last;
      }
      return top;
    };
    for (let s = 1; s < n; s++) {
      let c = w.cellAt(S[s].lat * rad, S[s].lon * rad);
      if (!w.land[c]) { // centre fell in water: take the nearest land
        let best = -1, bd = -2;
        for (let i = 0; i < N; i++) if (w.land[i] && !polar[i]) { const d = w.dot(i, c); if (d > bd) { bd = d; best = i; } }
        c = best;
      }
      S[s].cell = c;
      dist[c] = 0; stateOf[c] = s; push(0, c);
    }
    while (heap.length) {
      const [d, c] = pop();
      if (d > dist[c]) continue;
      const cl = w.area[c];
      for (let k = 0; k < 4; k++) {
        const j = nb[c * 4 + k];
        if (j < 0 || !w.land[j] || polar[j]) continue;
        const rough = 0.65 + 0.8 * UG.fbm3(w.vx[j] * 9, w.vy[j] * 9, w.vz[j] * 9, 4242, 2);
        const nd = d + (k & 1 ? cl : 1) * rough * (w.biome[j] === UG.BIOME.MOUNTAIN ? 1.8 : 1);
        if (nd < dist[j]) { dist[j] = nd; stateOf[j] = stateOf[c]; push(nd, j); }
      }
    }
    // islands go to the nearest centre
    for (let i = 0; i < N; i++) {
      if (!w.land[i] || polar[i] || stateOf[i]) continue;
      let best = 1, bd = -2;
      for (let s = 1; s < n; s++) { const d = w.dot(S[s].cell, i); if (d > bd) { bd = d; best = s; } }
      stateOf[i] = best;
    }
    for (let s = 1; s < n; s++) { S[s].cells = 0; S[s].area = 0; }
    for (let i = 0; i < N; i++) {
      const s = stateOf[i];
      if (!s) continue;
      powerOf[i] = S[s].power; S[s].cells++; S[s].area += w.area[i];
    }
    // spots for building icons, spread around each centre
    for (let s = 1; s < n; s++) {
      const spots = [S[s].cell], own = [];
      w.forRadius(S[s].cell, 13 * w.cellRad, c => { if (stateOf[c] === s) own.push(c); });
      while (spots.length <= S[s].slots) {
        let best = -1, bs = -1e9;
        for (const c of own) {
          let near = 9;
          for (const q of spots) near = Math.min(near, w.dot(q, c));
          let m = -2;
          for (const q of spots) m = Math.max(m, w.dot(q, c));
          const gap = Math.acos(Math.min(1, m)) / w.cellRad, far = Math.acos(Math.min(1, w.dot(S[s].cell, c))) / w.cellRad;
          const sc = Math.min(gap, 4.5) * 3 - far;
          if (sc > bs) { bs = sc; best = c; }
        }
        if (best < 0) break;
        spots.push(best);
      }
      S[s].spots = spots.slice(1);
    }
    // the open ocean and one port per power, for trade ships
    const sea = new Int32Array(N).fill(-1);
    let bestSea = -1, bestSize = 0, id = 0;
    const q = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      if (w.land[i] || sea[i] >= 0) continue;
      let h = 0, t = 0;
      q[t++] = i; sea[i] = id;
      while (h < t) { const c = q[h++]; for (let k = 0; k < 4; k++) { const j = nb[c * 4 + k]; if (j >= 0 && !w.land[j] && sea[j] < 0) { sea[j] = id; q[t++] = j; } } }
      if (t > bestSize) { bestSize = t; bestSea = id; }
      id++;
    }
    w.ports = [0];
    for (let p = 1; p < UG.POWERS.length; p++) {
      const cap = S[UG.CAPITAL[p]].cell;
      let best = -1, bd = -2;
      for (let i = 0; i < N; i++) {
        if (powerOf[i] !== p || !w.coast[i] || Math.abs(w.latOf(i)) > 62 * rad) continue;
        let open = -1;
        for (let k = 0; k < 4; k++) { const j = nb[i * 4 + k]; if (j >= 0 && !w.land[j] && sea[j] === bestSea) open = j; }
        if (open < 0) continue;
        const d = w.dot(i, cap);
        if (d > bd) { bd = d; best = open; }
      }
      w.ports.push(best);
    }
    w.routes = new Map();
  };

  // Smoothed sea route between two powers' ports, as a list of unit vectors. Found once, then kept.
  UG.seaRoute = function (w, a, b) {
    if (a > b) { const r = UG.seaRoute(w, b, a); return r && r.slice().reverse(); }
    const key = a + '-' + b;
    if (w.routes.has(key)) return w.routes.get(key);
    const from = w.ports[a], to = w.ports[b], nb = w.nb;
    const prev = new Int32Array(w.N).fill(-1), dist = new Float32Array(w.N).fill(1e9);
    // buckets work as a simple priority queue
    const B = []; const put = (d, c) => { const k = Math.floor(d * 2); (B[k] || (B[k] = [])).push(c); };
    dist[from] = 0; put(0, from);
    for (let k = 0; k < B.length; k++) {
      if (!B[k]) continue;
      for (let h = 0; h < B[k].length; h++) {
        const c = B[k][h];
        if (Math.floor(dist[c] * 2) < k) continue;
        if (c === to) { k = B.length; break; }
        for (let s = 0; s < 4; s++) {
          const j = nb[c * 4 + s];
          if (j < 0 || w.land[j]) continue;
          const ice = Math.abs(w.latOf(j)) > 1.13 ? 4 : 1; // ships avoid polar ice
          const nd = dist[c] + Math.max(0.5, s & 1 ? w.area[c] : 1) * ice;
          if (nd < dist[j] - 1e-4) { dist[j] = nd; prev[j] = c; put(nd, j); }
        }
      }
    }
    let path = null;
    if (dist[to] < 1e9) {
      const raw = [];
      for (let c = to; c >= 0; c = prev[c]) raw.push(c);
      raw.reverse();
      path = raw.map((c, i) => {
        let x = 0, y = 0, z = 0;
        const r = Math.min(4, i, raw.length - 1 - i);
        for (let d = -r; d <= r; d++) { const q = raw[i + d]; x += w.vx[q]; y += w.vy[q]; z += w.vz[q]; }
        const L = Math.hypot(x, y, z) || 1;
        return [x / L, y / L, z / L];
      });
    }
    w.routes.set(key, path);
    return path;
  };
})(window.UG);
