'use strict';
// How battles look: shells and their hits, burning hulls, ships that break apart, and wrecks. Extends Renderer.
(function (UG) {
  const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, SE = 0.689, CE = 0.725;
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  // where the shells leave each ship, in model units
  const GUN = {
    starship: { bolt: [[4.6, 10.2, 3.1], [4.6, -10.2, 3.1]] }, drone: { pulse: [[2, 4.3, 2.4], [2, -4.3, 2.4]] },
    destroyer: { shell: [[8.5, 0, 8], [-1, 4.1, 6], [3.5, 0, 8], [-1, -4.1, 6], [-13, 0, 8]] },
    superd: { shell: [[17, 6.6, 8], [0, 8, 9], [-9, 10, 9], [17, -6.6, 8], [0, -8, 9], [-9, -10, 9]], main: [[28.5, 0, 4]] },
    base: { shell: [[17.4, 14.6, 8], [22.6, -7, 8], [-17.4, 14.6, 8], [-22.6, -7, 8]] }
  };
  // into how many pieces each ship breaks
  const PIECES = { starship: 2, barge: 3, destroyer: 3, superd: 4, pdest: 4, cargo: 3, drop: 2, miner: 2, hub: 3, base: 5, ark: 3 };
  const lenOf = key => UG.ATLAS.at.fly[key].len;

  Object.assign(UG.Renderer.prototype, {
    // A flash that is gone in a moment. ring: a wave runs outwards instead.
    flare(x, y, r, c, life, ring) { (this.flares || (this.flares = [])).push({ x, y, r, c, life: life || 130, at: this.last, ring }); },
    // a streak of light: colour outside, white inside
    streak(x, y, a, L, w, c) {
      const ctx = this.ctx, X = x - Math.cos(a) * L, Y = y - Math.sin(a) * L, g = ctx.createLinearGradient(X, Y, x, y), line = (q, s) => { ctx.lineWidth = q; ctx.strokeStyle = s; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(x, y); ctx.stroke(); };
      g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(1, `rgba(${c},1)`);
      ctx.lineCap = 'round'; line(w * 1.3, g); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.28; line(w * 2.8, g); ctx.globalAlpha = 1;
      const h = ctx.createLinearGradient(X, Y, x, y); h.addColorStop(0.35, 'rgba(255,255,255,0)'); h.addColorStop(1, 'rgba(255,255,255,0.95)'); line(w * 0.55, h);
      ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt'; ctx.lineWidth = 1;
    },
    drawBattle(ox, oy, z, now, seen) {
      const ctx = this.ctx, g = this.game, K = UG.clamp(z * 0.4, 0.75, 2.2), u = K / z;
      for (const q of g.shells) {
        if (q.wait > 0 || q.o.dead) continue;
        const s = q.by, [ax, ay] = this.at(q), [tx, ty] = this.at(q.o);
        if (!seen(ox + ax * z, oy + ay * z, 60)) continue;
        if (!q.from) {
          // out of the muzzle, towards a spot on the hull
          const key = q.o.key && UG.ATLAS.at.fly[q.o.key] ? q.o.key : 'starship', L = lenOf(key) * this.shipK(key, z, q.o.owner === g.human) / z, b = q.o.va == null ? q.o.a || 0 : q.o.va, w = rand(-0.34, 0.34);
          const list = (GUN[s.key] || GUN.starship)[q.k] || [[0, 0, 3]], at = this.flySpot(s.va == null ? s.a : s.va, this.shipK(s.key, z, s.owner === g.human), list[q.i % list.length]);
          q.from = s.key === 'base' && q.k === 'main' && s.muz ? [s.muz[0] - s.x, s.muz[1] - s.y] : [at[0] / z, at[1] / z]; q.to = [Math.cos(b) * L * w, Math.sin(b) * L * w - L * 0.06];
          const big = q.k === 'main', hot = q.k === 'shell' || big;
          this.flare(ax + q.from[0], ay + q.from[1], (big ? 26 : hot ? 11 : 7) * u, hot ? '255,200,120' : g.players[q.owner].rgb.join(','), big ? 320 : 110);
          if (hot) this.burst(ax + q.from[0], ay + q.from[1], big ? 10 : 2, { v: 0.02 * u, life: 600, s: (big ? 2.2 : 1.1) * u, grow: 0.002 * u, c: ['#c9c6cc', '#8f8c96'], a: 0.4, drag: 0.004 });
        }
        const f = UG.clamp((q.d - q.v * (1 - this.alpha)) / q.far, 0, 1), x = ax + q.from[0] * (1 - f) + q.to[0] * f, y = ay + q.from[1] * (1 - f) + q.to[1] * f, X = ox + x * z, Y = oy + y * z;
        const a = q.last ? Math.atan2(y - q.last[1], x - q.last[0]) : Math.atan2(ty + q.to[1] - y, tx + q.to[0] - x);
        if (!q.last || Math.hypot(x - q.last[0], y - q.last[1]) * z > 1) { q.last = [x, y]; q.dir = a; }
        const d = q.dir == null ? a : q.dir;
        if (q.k === 'bolt') this.streak(X, Y, d, 20 * K, 1.7 * K, g.players[q.owner].rgb.map(v => Math.round(v * 0.7 + 76)).join(','));
        else if (q.k === 'pulse') this.streak(X, Y, d, 7 * K, 1.7 * K, '110,225,255');
        else if (q.k === 'shell') {
          this.streak(X, Y, d, 9 * K, 2.6 * K, '255,150,50'); this.glowAt(X, Y, 7 * K, '255,190,90', 0.8);
          if (Math.random() < this.dt / 38) this.emit(x, y, { vx: rand(-0.001, 0.001), vy: rand(-0.001, 0.001), life: 620, s: 0.8 * u, grow: 0.0012 * u, c: '#9c99a4', a: 0.32 });
        } else {
          // the ball of fire from the great gun
          this.trail(q, x, y, 12 * K, '#ff6a1c', z, now, 9);
          this.glowAt(X, Y, (20 + 2 * Math.sin(now / 30)) * K, '255,110,30', 0.9); this.glowAt(X, Y, 8 * K, '255,240,210', 1);
          if (Math.random() < this.dt / 22) this.emit(x, y, { vx: rand(-0.012, 0.012) * u, vy: rand(-0.012, 0.012) * u, life: 420, s: 0.9 * u, c: Math.random() < 0.5 ? '#ffd27a' : '#ff8a2a', glow: true });
        }
      }
      for (const h of g.hits) if (!h.at) {
        h.at = now; const q = h.q, t = q.to || [0, 0], x = h.x + t[0], y = h.y + t[1], big = q.k === 'main', hot = big || q.k === 'shell';
        if (!seen(ox + x * z, oy + y * z, 60)) continue;
        if (h.cover) { h.o.bubble = now; this.flare(x, y, 9 * u, '120,220,255', 160); this.burst(x, y, 4, { v: 0.05 * u, life: 260, s: 0.6 * u, c: ['#dff6ff', '#7fdcff'], glow: true, drag: 0.004 }); continue; }
        this.flare(x, y, (big ? 46 : hot ? 15 : 9) * u, big ? '255,150,60' : '255,205,130', big ? 380 : 150);
        if (big) { this.flare(x, y, 44 * u, '255,190,120', 420, true); this.shake = Math.max(this.shake, UG.clamp(z * 0.5, 0, 3)); }
        this.burst(x, y, big ? 26 : hot ? 7 : 4, { v: (big ? 0.13 : 0.08) * u, life: big ? 700 : 380, s: 0.8 * u, c: ['#fffbe0', '#ffc45a', '#ff8a3a'], glow: true, drag: 0.004 });
        if (hot) this.burst(x, y, big ? 12 : 3, { v: 0.03 * u, life: 900, s: (big ? 2.4 : 1.3) * u, grow: 0.002 * u, c: ['#4a4750', '#6b6670'], a: 0.5, drag: 0.003 });
      }
      // interceptors on their way to a missile
      for (const s of g.shots) {
        if (s.at == null) s.at = now;
        const f = (now - s.at) / 260; if (f > 1) continue;
        const x = s.x + (s.tx - s.x) * f, y = s.y + (s.ty - s.y) * f, a = Math.atan2(s.ty - s.y, s.tx - s.x);
        if (!seen(ox + x * z, oy + y * z, 60)) continue;
        this.emit(x, y, { vx: rand(-0.002, 0.002), vy: rand(-0.002, 0.002), life: 900, s: 1.2 * u, grow: 0.002 * u, c: '#d4d6de', a: 0.5 });
        this.streak(ox + x * z, oy + y * z, a, 24 * K, 2.6 * K, '255,170,80'); this.flyer('atomic', 0, '', ox + x * z, oy + y * z, a, 0.75 * K, null, now);
      }
      if (!this.flares) return;
      this.flares = this.flares.filter(f => now - f.at < f.life);
      for (const f of this.flares) {
        const q = (now - f.at) / f.life, X = ox + f.x * z, Y = oy + f.y * z;
        if (f.ring) this.circle(X, Y, f.r * z * (1 - (1 - q) * (1 - q)), `rgba(${f.c},${0.8 * (1 - q)})`, Math.max(1, 4 * K * (1 - q))); else this.glowAt(X, Y, f.r * z * (0.7 + 0.5 * q), f.c, 1 - q);
      }
    },

    // A ship goes up: a white flash, balls of fire that roll out and turn to smoke.
    shipBoom(b, ox, oy, z, now) {
      const x = ox + b.x * z, y = oy + b.y * z, u = this.shipScale(z) / z * b.r / 10;
      if (b.at == null) {
        b.at = now;
        if (x < -200 || y < -200 || x > this.cv.width + 200 || y > this.cv.height + 200) return;
        this.burst(b.x, b.y, Math.round(10 + b.r), { v: 0.035 * u, life: 620, s: 7 * u, grow: 0.006 * u, c: ['#ffd98a', '#ff9a3a', '#ff6a1c', '#fff0c0'], a: 0.85, glow: true, drag: 0.004 });
        this.burst(b.x, b.y, Math.round(8 + b.r * 0.8), { v: 0.022 * u, life: 1700, s: 4 * u, grow: 0.0022 * u, c: ['#3a3740', '#4d4954', '#2b2930', '#63554e'], a: 0.42, drag: 0.003 });
        this.burst(b.x, b.y, Math.round(8 + b.r), { v: 0.15 * u, life: 750, s: 0.9 * u, c: ['#fffbe0', '#ffc45a', '#ff8a3a'], glow: true, drag: 0.0025 });
        if (b.r > 11) this.shake = Math.max(this.shake, UG.clamp(b.r * z * 0.03, 0, 6));
      }
      const f = (now - b.at) / 520; if (f >= 1) return;
      const R = 22 * u * z, q = (1 - f) * (1 - f);
      this.glowAt(x, y, R * (1.6 + f), '255,130,50', 0.75 * q); this.glowAt(x, y, R * (0.7 + 0.4 * f), '255,240,210', Math.max(0, 1 - f * 2.2));
    },

    // ---------- damage ----------
    // Burns, smoke and flames on a hull, more of them the less of it is left.
    hurt(s, key, a, x, y, k, z, now) {
      const ctx = this.ctx, F = lenOf(key), u = k / z;
      if (s.bubble && now - s.bubble < 420) {
        const q = (now - s.bubble) / 420, R = F * k * 0.6, gr = ctx.createRadialGradient(x, y, R * 0.55, x, y, R);
        gr.addColorStop(0, 'rgba(90,200,255,0)'); gr.addColorStop(0.85, `rgba(110,215,255,${0.4 * (1 - q)})`); gr.addColorStop(1, `rgba(220,246,255,${0.8 * (1 - q)})`);
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
      }
      const f = s.hull / s.max;
      if (f >= 0.82) return;
      const size = F > 50 ? 1.7 : F > 35 ? 1.35 : 1, n = Math.ceil((0.82 - f) * 4) + (F > 35 ? 1 : 0) + (F > 50 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const [dx, dy] = this.flySpot(a, k, [(rnd(s.id, i) - 0.5) * F * 0.6, (rnd(s.id, i + 9) - 0.5) * F * 0.17, F > 35 ? 6 : 4.4]), X = x + dx, Y = y + dy, r = (1.5 + rnd(s.id, i + 20)) * k * size;
        const gr = ctx.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, 'rgba(10,8,9,0.92)'); gr.addColorStop(0.55, 'rgba(18,14,14,0.6)'); gr.addColorStop(1, 'rgba(20,16,16,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.75, 0, 0, TAU); ctx.fill();
        const on = (ms) => Math.random() < this.dt / ms, px = s.x + dx / z, py = s.y + dy / z;
        if (f < 0.6) this.glowAt(X, Y, r * 1.5, '255,110,30', 0.4 + 0.3 * Math.sin(now / 70 + i * 3));
        if (on(f < 0.5 ? 130 : 260)) this.emit(px, py, { vx: rand(-0.006, 0.006) * u, vy: rand(-0.016, -0.006) * u, life: 1300, s: 1.1 * u * size, grow: 0.0016 * u * size, c: f < 0.4 ? '#3b3840' : '#77737e', a: 0.5 });
        if (f < 0.5 && on(85)) this.emit(px, py, { vx: rand(-0.01, 0.01) * u, vy: rand(-0.03, -0.01) * u, life: 380, s: rand(0.6, 1.2) * u * size, c: Math.random() < 0.5 ? '#ffc45a' : '#ff7a2a', glow: true });
      }
      if (f < 0.3 && Math.random() < this.dt / 800) this.pop(s.x, s.y, F, a, u);
    },
    // a small explosion somewhere on a hull of length F
    pop(x, y, F, a, u) {
      const w = rand(-0.4, 0.4) * F * u, X = x + Math.cos(a) * w, Y = y + Math.sin(a) * w - 2 * u;
      this.flare(X, Y, 13 * u, '255,180,90', 220);
      this.burst(X, Y, 8, { v: 0.06 * u, life: 460, s: 1 * u, c: ['#fff3c0', '#ffb040', '#ff7a2a'], glow: true, drag: 0.004 });
      this.burst(X, Y, 3, { v: 0.02 * u, life: 1000, s: 1.8 * u, grow: 0.002 * u, c: ['#3b3840', '#5a5660'], a: 0.5, drag: 0.003 });
    },

    // ---------- wrecks ----------
    // Cuts the picture of a ship into pieces with torn, glowing edges.
    breakUp(w, color) {
      const [i, e, turn] = this.facing(w.key, w.a), c = this.frame(w.key + w.n + '_' + i, color), s = c.s, n = PIECES[w.key] || 2, F = lenOf(w.key);
      const ax = [Math.cos(e), Math.sin(e) * SE], side = [-Math.sin(e), Math.cos(e) * SE], C = [-c.ox, -c.oy - 3.5 * CE * s], far = (c.width + c.height) / s, edges = [];
      for (let j = 0; j <= n; j++) {
        const end = j === 0 || j === n, d = end ? (j ? far : -far) : (j / n - 0.5) * F * 0.86 + rand(-0.05, 0.05) * F, p = [];
        for (let t = -far; t <= far; t += end ? far : 1.7) { const q = d + (end ? 0 : rand(-1.5, 1.5)); p.push([C[0] + (ax[0] * q + side[0] * t) * s, C[1] + (ax[1] * q + side[1] * t) * s]); }
        p.d = d; edges.push(p);
      }
      const out = [], path = (x, p, go) => p.forEach(([X, Y], i) => (i || go ? x.lineTo(X, Y) : x.moveTo(X, Y)));
      for (let j = 0; j < n; j++) {
        const A = edges[j], B = edges[j + 1], cv = () => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; return [o, o.getContext('2d')]; }, [im, x] = cv(), [hot, y] = cv(), cuts = [A, B].filter((p, q) => (q ? j < n - 1 : j > 0));
        x.beginPath(); path(x, A); path(x, B.slice().reverse(), true); x.fill(); x.globalCompositeOperation = 'source-in'; x.drawImage(c, 0, 0);
        x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(14,12,18,0.3)'; x.fillRect(0, 0, c.width, c.height); x.lineJoin = y.lineJoin = 'round';
        // soot, thicker towards the tear
        for (const [q, a] of [[9, 0.3], [5.5, 0.4], [2.8, 0.6]]) for (const p of cuts) { x.lineWidth = q * s; x.strokeStyle = `rgba(9,7,8,${a})`; x.beginPath(); path(x, p); x.stroke(); }
        for (const [q, k] of [[2.4, 'rgba(255,70,10,0.45)'], [1.1, '#ff8a2a'], [0.45, '#ffe6a0']]) for (const p of cuts) { y.lineWidth = q * s; y.strokeStyle = k; y.beginPath(); path(y, p); y.stroke(); }
        y.globalCompositeOperation = 'destination-in'; y.drawImage(im, 0, 0);
        const lo = j ? A.d : -F / 2, hi = j < n - 1 ? B.d : F / 2, mid = (lo + hi) / 2, torn = j ? (j < n - 1 ? (Math.random() < 0.5 ? lo : hi) : lo) : hi, push = mid / F * 2, b = rand(-1, 1);
        out.push({ im, hot, s, at: [ax[0] * mid, ax[1] * mid], px: C[0] + ax[0] * mid * s, py: C[1] + ax[1] * mid * s, go: [(ax[0] * push + side[0] * b * 0.5) * F * 0.42, (ax[1] * push + side[1] * b * 0.5) * F * 0.42], spin: rand(0.25, 0.8) * (Math.random() < 0.5 ? -1 : 1), tear: [ax[0] * (torn - mid), ax[1] * (torn - mid)] });
      }
      out.turn = turn; return out;
    },
    drawWreck(w, ox, oy, z, now, seen) {
      const ctx = this.ctx, g = this.game, p = g.players[w.owner], [ax, ay] = this.at(w), x = ox + ax * z, y = oy + ay * z, k = this.shipK(w.key, z, w.owner === g.human), F = lenOf(w.key), u = k / z;
      if (!seen(x, y, F * k + 20)) return;
      const T = (g.tick - 1 + this.alpha - w.t - w.fuse) / 10, color = p ? p.color : '#888888';
      if (T < 0 && w.fuse) {
        // the last moments: it shakes and burns along the hull
        if (Math.random() < this.dt / 75) this.pop(ax, ay, F, w.a, u);
        this.flyer(w.key, w.n, color, x + rand(-1, 1) * k * 0.5, y + rand(-1, 1) * k * 0.5, w.a, k, null, now); this.glowAt(x, y, F * k * 0.5, '255,120,40', 0.35 + 0.25 * Math.sin(now / 45));
        return;
      }
      if (!w.parts) {
        w.parts = w.key === 'base' ? this.breakBase(w, color) : this.breakUp(w, color);
        if (T < 1.5) {
          this.flare(ax, ay, F * u * 1.5, '255,190,110', 420); this.flare(ax, ay, F * u * 1.5, '255,215,170', 620, true);
          this.burst(ax, ay, Math.round(8 + F * 0.5), { v: 0.09 * u, life: 1900, s: 0.9 * u, c: [color, '#c9ccd2', '#6d7178', '#33353b'], drag: 0.0016 });
          this.burst(ax, ay, Math.round(6 + F * 0.4), { v: 0.15 * u, life: 800, s: 0.8 * u, c: ['#fff3c0', '#ffb040', '#ff7a2a'], glow: true, drag: 0.002 });
        }
      }
      const t = Math.max(0, T), got = w.got ? Math.min(1, (g.tick - 1 + this.alpha - w.got) / 8) : 0, alpha = Math.min(1, (w.t + w.life - g.tick) / 25) * (1 - got * got), open = 1 - Math.exp(-t / 1.5), heat = UG.clamp(1 - t / 16, 0, 1), c = Math.cos(w.parts.turn), q = Math.sin(w.parts.turn), by = w.got ? this.at(w.by) : null;
      if (alpha <= 0) return;
      // something in there glitters: it can be collected
      if (w.value && !w.got) { this.glowAt(x, y, F * k * 0.75, '255,200,80', 0.16 + 0.1 * Math.sin(now / 380 + w.id)); if (z < 1.4) { ctx.fillStyle = '#ffd45e'; ctx.fillRect(x - 1.5, y - F * k * 0.45 - 4, 3, 3); } if (Math.random() < this.dt / 170) this.emit(ax + rand(-0.4, 0.4) * F * u, ay + rand(-0.25, 0.25) * F * u, { life: 520, s: 0.7 * u, min: 2, c: '#fff0a8', glow: true }); }
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      for (const o of w.parts) {
        let X = o.at[0] + o.go[0] * (open + t * 0.012), Y = o.at[1] + o.go[1] * (open + t * 0.012);
        [X, Y] = [X * c - Y * q, X * q + Y * c];
        const a = o.spin * (1 - Math.exp(-t / 5)) * 1.1 + o.spin * t * 0.03, sx = x + X * k + (by ? (ox + by[0] * z - x - X * k) * got : 0), sy = y + Y * k - 3.5 * CE * k + (by ? (oy + by[1] * z - y - Y * k) * got : 0), m = k / o.s * (1 - got * 0.7);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(w.parts.turn + a); ctx.globalAlpha = alpha; ctx.drawImage(o.im, -o.px * m, -o.py * m, o.im.width * m, o.im.height * m);
        if (heat) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * heat * (0.75 + 0.25 * Math.sin(now / 90 + o.px)); ctx.drawImage(o.hot, -o.px * m, -o.py * m, o.im.width * m, o.im.height * m); }
        ctx.restore();
        // it keeps burning where it was torn
        if (t < 15 && !w.got) {
          const b = w.parts.turn + a, ex = (sx - ox + (o.tear[0] * Math.cos(b) - o.tear[1] * Math.sin(b)) * k) / z, ey = (sy - oy + (o.tear[0] * Math.sin(b) + o.tear[1] * Math.cos(b)) * k) / z, z1 = F > 35 ? 1.5 : 1;
          if (t < 8 && Math.random() < this.dt / 60 * (1 - t / 8)) this.emit(ex, ey, { vx: rand(-0.012, 0.012) * u, vy: rand(-0.026, -0.006) * u, life: 420, s: rand(0.7, 1.5) * u * z1, c: Math.random() < 0.5 ? '#ffc45a' : '#ff7a2a', glow: true });
          if (Math.random() < this.dt / 170 * (1 - t / 15)) this.emit(ex, ey, { vx: rand(-0.005, 0.005) * u, vy: rand(-0.014, -0.004) * u, life: 1700, s: 1.2 * u * z1, grow: 0.0018 * u * z1, c: Math.random() < 0.5 ? '#3b3840' : '#5e5a64', a: 0.45 });
        }
      }
      if (w.got && Math.random() < this.dt / 18) this.emit(ax + (by[0] - ax) * got + rand(-4, 4) * u, ay + (by[1] - ay) * got + rand(-4, 4) * u, { life: 420, s: 0.8 * u, min: 2, c: '#ffd86b', glow: true });
      ctx.globalAlpha = 1;
    }
  });
})(window.UG);
