'use strict';
window.UG = window.UG || {};
(function (UG) {
  UG.VERSION = '0.3.0';

  // Deterministic RNG (mulberry32). State is a single int, easy to save.
  class RNG {
    constructor(seed) { this.s = (seed | 0) || 0x1234567; }
    next() {
      const a = (this.s = (this.s + 0x6D2B79F5) | 0);
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    int(n) { return Math.floor(this.next() * n); }
    range(a, b) { return a + this.next() * (b - a); }
    pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
    chance(p) { return this.next() < p; }
  }
  UG.RNG = RNG;

  // 3D value noise, sampled on the unit sphere so there is no seam.
  function hash3(x, y, z, s) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(s, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  const smooth = t => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  function vnoise3(x, y, z, s) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = smooth(x - xi), v = smooth(y - yi), w = smooth(z - zi);
    const a = lerp(hash3(xi, yi, zi, s), hash3(xi + 1, yi, zi, s), u);
    const b = lerp(hash3(xi, yi + 1, zi, s), hash3(xi + 1, yi + 1, zi, s), u);
    const c = lerp(hash3(xi, yi, zi + 1, s), hash3(xi + 1, yi, zi + 1, s), u);
    const d = lerp(hash3(xi, yi + 1, zi + 1, s), hash3(xi + 1, yi + 1, zi + 1, s), u);
    return lerp(lerp(a, b, v), lerp(c, d, v), w);
  }
  UG.fbm3 = function (x, y, z, seed, oct) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
      sum += amp * vnoise3(x * f, y * f, z * f, seed + o * 1013);
      norm += amp; amp *= 0.5; f *= 2.03;
    }
    return sum / norm;
  };
  UG.hash3 = hash3;

  // Turn noise values into ranks 0..1 over the masked cells, so thresholds mean percentages.
  UG.rankNormalize = function (vals, mask) {
    const idx = [];
    for (let i = 0; i < vals.length; i++) if (mask[i]) idx.push(i);
    idx.sort((a, b) => vals[a] - vals[b]);
    const out = new Float32Array(vals.length);
    const n = idx.length;
    for (let k = 0; k < n; k++) out[idx[k]] = n > 1 ? k / (n - 1) : 0.5;
    return out;
  };

  UG.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  UG.fmt = function (n) {
    if (!isFinite(n)) return '0';
    const neg = n < 0;
    n = Math.abs(n);
    let s;
    if (n < 1000) s = String(Math.floor(n));
    else {
      const units = UG.lang === 'tr' ? ['K', 'M', 'Mr', 'T'] : ['K', 'M', 'B', 'T'];
      let u = -1;
      while (n >= 1000 && u < units.length - 1) { n /= 1000; u++; }
      s = (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : n.toFixed(0)) + units[u];
      if (UG.lang === 'tr') s = s.replace('.', ',');
    }
    return (neg ? '-' : '') + s;
  };
  UG.fmtPct = function (v, d) {
    let s = (v * 100).toFixed(d == null ? 1 : d);
    if (UG.lang === 'tr') { s = s.replace('.', ','); return '%' + s; }
    return s + '%';
  };
  UG.fmtTime = function (sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  };

  UG.bytesToB64 = function (u8) {
    let s = '';
    const CH = 0x8000;
    for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return btoa(s);
  };
  UG.b64ToBytes = function (b64) {
    const s = atob(b64);
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  };

  UG.hexToRgb = h => [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)];
  UG.rgbStr = (c, a) => (a == null ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`);
  UG.escape = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  UG.PLAYER_COLORS = [
    '#e53935', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#00acc1', '#d81b60', '#7cb342',
    '#3949ab', '#f4511e', '#00897b', '#c0ca33', '#5e35b1', '#ffb300', '#1e88e5', '#a1887f',
    '#ec407a', '#26a69a', '#9ccc65', '#ab47bc', '#ff7043', '#29b6f6', '#d4e157', '#ef5350',
    '#66bb6a', '#ffa726', '#7e57c2', '#26c6da', '#8d6e63', '#bdbdbd', '#ff80ab', '#4fc3f7'
  ];
  // First one is the default. Light blue is last on purpose: on a blue-ocean map it reads like water.
  UG.HUMAN_COLORS = ['#ff3d00', '#c6ff00', '#43a047', '#fdd835', '#ab47bc', '#fb8c00', '#ec407a', '#26a69a', '#f5f5f5', '#4fc3f7'];
  UG.colorDist = (a, b) => { const x = UG.hexToRgb(a), y = UG.hexToRgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

  UG.store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
})(window.UG);
