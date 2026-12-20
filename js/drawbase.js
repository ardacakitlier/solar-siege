'use strict';
// How the Star Base looks: its ship on the way, the unfolding, five levels with their lights, the shield and the great gun. Extends Renderer.
(function (UG) {
  const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, SE = 0.689, LEAN = 0.5;
  // the heading at which flySpot finds places on the base, which is drawn slightly turned
  const VA = Math.atan2(Math.sin(LEAN) * SE, Math.cos(LEAN));
  const FRAMES = 36, GUN = [0, 36, 4.4], YARD = [49, 0, 5], DOME = [-48, 0, 6];
  // where the new part of each level goes up, in model units
  const NEW = [null, null, [[17.4, 14.6, 4], [-17.4, 14.6, 4], [22.6, -7, 4], [-22.6, -7, 4]], [[43, 8, 6], [43, -8, 6], [57, 8, 6], [57, -8, 6], [50, 0, 4]], [[-48, 0, 6], [-42, 5, 2], [-54, -4, 2], [10.5, 25, 5], [-10.5, 25, 5], [25, 10, 5], [-25, -10, 5]], [[0, 36, 3], [13, 31, 5], [-13, 31, 5], [8, 40, 1], [-8, 40, 1]]];
  const PADS = [[31.5, 0, 3], [-31.5, 0, 3]];
  UG.BASE_VA = VA;

  Object.assign(UG.Renderer.prototype, {
    baseK(z, mine) { return Math.max(z * 0.6, Math.min(mine ? 0.34 : 0.26, z * 1.6)); },

    drawBases(ox, oy, z, now, seen) {
      const g = this.game, ctx = this.ctx;
      for (const b of g.bases) {
        if (b.dead) continue;
        const [ax, ay] = this.at(b), x = ox + ax * z, y = oy + ay * z, p = g.players[b.owner], mine = b.owner === g.human, k = this.baseK(z, mine), u = k / z;
        const open = this.card === b;
        if (mine && b.state === 'go') {
          const tx = ox + b.px * z, ty = oy + b.py * z;
          ctx.strokeStyle = UG.rgbStr(p.rgb, 0.5); ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
          this.circle(tx, ty, 24 * k * (1 + 0.06 * Math.sin(now / 200)), UG.rgbStr(p.rgb, 0.8), 2, [8, 6]);
        }
        if (open && b.level > 1) this.circle(x, y, UG.BASE.range * z, 'rgba(255,190,110,0.5)', 1.5, [9, 8]);
        if (open && b.level > 4) this.circle(x, y, UG.LASER.base.range * z, 'rgba(110,215,255,0.45)', 2, [14, 10]);
        if (!seen(x, y, 70 * k + 20)) continue;
        if (b.state === 'go') this.drawArk(b, x, y, ax, ay, k, z, now, p);
        else if (!b.level) this.drawOpening(b, x, y, ax, ay, k, u, now, p);
        else this.drawStanding(b, x, y, ax, ay, k, z, now, p);
        // whose it is
        if (!mine && k > 0.6) { const s = p.name + ' · ' + UG.t('lv_short', { n: b.level }), Y = y - 40 * k; ctx.font = `800 ${Math.round(UG.clamp(8 * k, 11, 17))}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#0b0c16'; ctx.strokeText(s, x, Y); ctx.fillStyle = UG.rgbStr(p.rgb.map(v => Math.round(v * 0.6 + 100))); ctx.fillText(s, x, Y); }
        // hull and shield
        const top = UG.BASE.shield[b.level], w = 46 * k + 16, by = y + (b.level > 4 ? 40 : 30) * k + 6;
        if (b.hull < b.max || (top && b.shield < top)) {
          this.hullBar(x, by, w, b.hull / b.max);
          if (top) { ctx.fillStyle = '#07080e'; ctx.fillRect(x - w / 2 - 1, by - 6, w + 2, 4); ctx.fillStyle = '#6fd4ff'; ctx.fillRect(x - w / 2, by - 5, w * b.shield / top, 2); }
        }
        if (b.busy) { const f = 1 - b.busy / b.busyMax, Y = by + 8; ctx.fillStyle = '#07080e'; ctx.fillRect(x - w / 2 - 1, Y, w + 2, 6); ctx.fillStyle = '#ffd45e'; ctx.fillRect(x - w / 2, Y + 1, w * f, 4); }
      }
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
    },

    drawArk(b, x, y, ax, ay, k, z, now, p) {
      const a = this.turn(b, b.a), K = k * 1.25;
      this.trail(b, ax, ay, 8 * K, '#ff8a3a', z, now, 16);
      this.flyer('ark', 0, p.color, x, y, a, K, 'fire', now);
      this.hurt(b, 'ark', a, x, y, K, z, now);
      if ((now / 800) % 1 < 0.14) { const s = this.flySpot(a, K, [-18, 0, 13]); this.glowAt(x + s[0], y + s[1], 6 * K, '255,80,70', 1); }
    },

    // The ship stops, light runs over it, and the base comes out of it piece by piece.
    drawOpening(b, x, y, ax, ay, k, u, now, p) {
      const ctx = this.ctx, T = b.busyMax, f = UG.clamp(1 - (b.busy - this.alpha) / T, 0, 1), f1 = UG.clamp((f - 0.06) / 0.86, 0, 1) * (FRAMES - 1), i = Math.floor(f1), q = f1 - i, often = ms => Math.random() < this.dt / ms;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      if (!b.lit) { b.lit = now; this.flare(ax, ay, 46 * u, '190,235,255', 900); this.flare(ax, ay, 52 * u, '160,225,255', 1100, true); b.va = b.va == null ? b.a : b.va; }
      const fade = UG.clamp(f / 0.07, 0, 1);
      if (fade < 1) { ctx.globalAlpha = 1 - fade; this.flyer('ark', 0, p.color, x, y, b.va, k * 1.25, null, now); ctx.globalAlpha = fade; }
      this.stamp('bopen' + i + '_0', p.color, x, y, k);
      if (q > 0.02 && i < FRAMES - 1) { ctx.globalAlpha = fade * q; this.stamp('bopen' + (i + 1) + '_0', p.color, x, y, k); }
      ctx.globalAlpha = 1;
      if (fade < 1) this.glowAt(x, y, 40 * k * (1 - fade * 0.5), '170,230,255', 1 - fade);
      // sparks fly wherever a part is moving: first the ring, then the arms, then the wings
      const ring = 11.5 + 10.5 * UG.clamp((f - 0.16) / 0.42, 0, 1), spot = f < 0.25 ? [rand(-5, 5), -15, rand(2, 12)] : f < 0.62 ? [Math.cos(now) * ring, Math.sin(now * 1.7) * ring, 3] : f < 0.82 ? [(Math.random() < 0.5 ? -1 : 1) * rand(16, 30), rand(-3, 3), 3] : [(Math.random() < 0.5 ? -1 : 1) * rand(17, 31), -17.6 + rand(-5, 5), 1];
      if (f < 0.95 && often(38)) this.weld(ax, ay, this.flySpot(VA, u, spot), u, 3);
    },

    // welding: a blue-white flash and a few falling sparks. s: where, counted from the middle
    weld(ax, ay, s, u, n) {
      this.flare(ax + s[0], ay + s[1], rand(3, 6) * u, '170,225,255', 90);
      for (let i = 0; i < n; i++) this.emit(ax + s[0], ay + s[1], { vx: rand(-0.018, 0.018) * u * 2, vy: rand(-0.026, 0.006) * u * 2, life: rand(260, 560), s: rand(0.4, 0.8) * u, c: Math.random() < 0.5 ? '#ffffff' : '#ffd27a', glow: true, drag: 0.002 });
    },

    drawStanding(b, x, y, ax, ay, k, z, now, p) {
      const ctx = this.ctx, g = this.game, lv = b.level, u = k / z, t = now / 1000, at = q => { const s = this.flySpot(VA, k, q); return [x + s[0], y + s[1]]; }, often = ms => Math.random() < this.dt / ms, near = k > 0.55;
      b.va = VA;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      // a hint of the owner's colour behind it, so that it is easy to spot from far away
      this.glowAt(x, y, (z < 0.8 ? 46 : 34) * k + 6, p.rgb.join(','), z < 0.8 ? 0.5 : 0.16);
      this.stamp('base' + (lv - 1) + '_0', p.color, x, y, k);
      if (b.busy && lv < UG.BASE.max) {
        // the next part: a pale plan first, filled from below while sparks fly
        const n = 'base' + lv + '_0', f = UG.clamp(1 - (b.busy - this.alpha) / b.busyMax, 0, 1), im = this.frame(n, p.color), top = im.oy / im.s, h = im.height / im.s, cut = h * (0.04 + 0.96 * f), list = NEW[lv + 1];
        ctx.globalAlpha = 0.26 + 0.07 * Math.sin(now / 160); this.stamp(n, p.color, x, y, k);
        ctx.globalAlpha = 1; this.stamp(n, p.color, x, y, k, [-64, top + h - cut, 130, cut]);
        if (often(70)) { const s = list[Math.random() * list.length | 0]; this.weld(ax, ay, this.flySpot(VA, u, [s[0] + rand(-2.5, 2.5), s[1] + rand(-2.5, 2.5), s[2]]), u, 3); }
      }
      // the great gun is lowered onto its platform last
      if (b.busy && lv === 4) { const f = 1 - b.busy / b.busyMax; if (f > 0.65) { ctx.globalAlpha = (f - 0.65) / 0.35; this.drawGreat(b, at, ax, ay, k, z, now, p); ctx.globalAlpha = 1; } }
      if (b.grew && !b.shown) b.shown = b.grew;
      if (b.shown !== b.grew) { b.shown = b.grew; this.flare(ax, ay, 62 * u, '255,226,150', 900, true); this.flare(ax, ay, 50 * u, '255,236,190', 500); }

      // lights: the mast, the landing pads, and shuttles on their way between them
      if ((t * 0.8 + b.id) % 1 < 0.16) { const s = at([-2.6, -15.6, 20]); this.glowAt(s[0], s[1], 5 * k, '255,80,70', 1); }
      if (near) {
        PADS.forEach((q, i) => { const a = (Math.floor(t * 5) + i * 3) % 6 / 6 * TAU, s = at([q[0] + Math.cos(a) * 5.8, q[1] + Math.sin(a) * 5.8, 3]); this.glowAt(s[0], s[1], 3 * k, '150,235,255', 0.9); });
        for (let i = 0; i < 3; i++) {
          const f = (t * 0.07 + i / 3 + b.id * 0.13) % 1, a = f * TAU + i, r = 30 + 9 * Math.sin(f * TAU * 2 + i * 2), s = at([Math.cos(a) * r, Math.sin(a) * r, 11 + 3 * Math.sin(a * 2)]);
          this.glowAt(s[0], s[1], 3.4 * k, i ? '255,226,160' : '150,230,255', 0.8); ctx.fillStyle = '#ffffff'; ctx.fillRect(s[0] - 0.4 * k, s[1] - 0.4 * k, 0.8 * k, 0.8 * k);
        }
      }
      if (lv > 2 && near && Math.sin(t * 1.7 + b.id) > 0.35 && often(60)) this.weld(ax, ay, this.flySpot(VA, u, [YARD[0] + rand(-6, 3), rand(-3, 3), YARD[2]]), u, 1);
      if (lv > 4) this.drawGreat(b, at, ax, ay, k, z, now, p);
      if (lv > 3) this.drawBubble(b, x, y, at, k, now, near);
      const hit = b.bubble; b.bubble = 0; this.hurt(b, 'base', VA, x, y, k, z, now); b.bubble = hit;
      // a ship that is being looked after here gets a thin beam of light
      if (near) for (const s of g.fleet) if (!s.dead && s.state === 'back' && s.hull < s.max && Math.hypot(s.x - b.x, s.y - b.y) < 24 && !g.hostile(s.owner, b.owner)) { const [X, Y] = this.at(s), q = at([0, 0, 12]); ctx.strokeStyle = `rgba(120,255,190,${0.35 + 0.25 * Math.sin(now / 90)})`; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(x + (X - ax) * z, y + (Y - ay) * z); ctx.stroke(); }
    },

    // ---------- level 4: a shield over the whole base ----------
    drawBubble(b, x, y, at, k, now, near) {
      const ctx = this.ctx, full = b.shield / UG.BASE.shield[b.level], hit = b.bubble ? UG.clamp(1 - (now - b.bubble) / 520, 0, 1) : 0, c = at(DOME);
      this.glowAt(c[0], c[1], (9 + 1.5 * Math.sin(now / 260)) * k, '90,205,255', 0.15 + 0.5 * full);
      if (full <= 0) return;
      const R = 63 * k, a = (0.1 + 0.05 * Math.sin(now / 700) + hit * 0.6) * (0.4 + 0.6 * full);
      ctx.save(); ctx.translate(x, y - 2 * k); ctx.scale(1, 0.72);
      const gr = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R);
      gr.addColorStop(0, 'rgba(80,190,255,0)'); gr.addColorStop(0.86, `rgba(90,205,255,${a * 0.7})`); gr.addColorStop(1, `rgba(190,240,255,${Math.min(1, a * 1.9)})`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      if (near) { ctx.strokeStyle = `rgba(200,244,255,${0.25 + hit * 0.6})`; ctx.lineWidth = 1.4 * k; const q = now / 1500; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, R, q + i * TAU / 3, q + i * TAU / 3 + 0.5); ctx.stroke(); } }
      ctx.restore(); ctx.lineWidth = 1;
    },

    // ---------- level 5: the great gun ----------
    drawGreat(b, at, ax, ay, k, z, now, p) {
      const g = this.game, zap = g.zaps.find(q => q.gun === b), foe = b.foe && !b.foe.o.dead ? b.foe.o : null, s = at(GUN), [gx, gy] = [ax + (s[0] - at([0, 0, 0])[0]) / z, ay + (s[1] - at([0, 0, 0])[1]) / z];
      const T = b.tur || (b.tur = { va: 0.5 }), a = this.turn(T, zap ? Math.atan2(zap.ty - gy, zap.tx - gx) : foe ? Math.atan2(foe.y - gy, foe.x - gx) : 0.9 + Math.sin(now / 9000 + b.id) * 1.3), tip = this.flySpot(a, k, UG.ATLAS.at.fly.bgun.tip), ready = g.tick >= (b.ready || 0);
      b.muz = [gx + tip[0] / z, gy + tip[1] / z];
      if (ready) this.glowAt(s[0], s[1], (13 + 1.5 * Math.sin(now / 200)) * k, '90,205,255', 0.5);
      this.flyer('bgun', 0, p.color, s[0], s[1], a, k);
      if (ready && k > 0.55) this.glowAt(s[0] + tip[0], s[1] + tip[1], 4 * k, '150,235,255', 0.5 + 0.3 * Math.sin(now / 200));
    },

    // It bursts from the core into wedges like a broken plate, with the same torn, glowing edges as the ships.
    breakBase(w, color) {
      const c = this.frame('base' + w.n + '_0', color), s = c.s, n = 6, C = [-c.ox, -c.oy - 2 * s], far = (c.width + c.height) / s, out = [], a0 = rand(0, 1), rays = [];
      for (let i = 0; i < n; i++) { const a = a0 + (i + rand(-0.22, 0.22)) / n * TAU, p = []; for (let d = 0; d < far; d += 2.1) { const q = d ? rand(-1.7, 1.7) : 0; p.push([C[0] + (Math.cos(a) * d - Math.sin(a) * q) * s, C[1] + (Math.sin(a) * d + Math.cos(a) * q) * SE * s]); } p.a = a; rays.push(p); }
      const path = (x, p, go) => p.forEach(([X, Y], i) => (i || go ? x.lineTo(X, Y) : x.moveTo(X, Y))), cv = () => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; return [o, o.getContext('2d')]; };
      for (let i = 0; i < n; i++) {
        const A = rays[i], B = rays[(i + 1) % n], m = (A.a + B.a + (i === n - 1 ? TAU : 0)) / 2, [im, x] = cv(), [hot, y] = cv();
        x.beginPath(); path(x, A); x.lineTo(C[0] + Math.cos(m) * far * 2 * s, C[1] + Math.sin(m) * far * 2 * s); path(x, B.slice().reverse(), true); x.fill(); x.globalCompositeOperation = 'source-in'; x.drawImage(c, 0, 0);
        x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(14,12,18,0.28)'; x.fillRect(0, 0, c.width, c.height); x.lineJoin = y.lineJoin = 'round';
        for (const [q, a] of [[8, 0.25], [4.6, 0.35], [2.2, 0.55]]) for (const p of [A, B]) { x.lineWidth = q * s; x.strokeStyle = `rgba(9,7,8,${a})`; x.beginPath(); path(x, p); x.stroke(); }
        for (const [q, k] of [[2.2, 'rgba(255,70,10,0.45)'], [1, '#ff8a2a'], [0.4, '#ffe6a0']]) for (const p of [A, B]) { y.lineWidth = q * s; y.strokeStyle = k; y.beginPath(); path(y, p); y.stroke(); }
        y.globalCompositeOperation = 'destination-in'; y.drawImage(im, 0, 0);
        const ux = Math.cos(m), uy = Math.sin(m) * SE, r = 20;
        out.push({ im, hot, s, at: [ux * r, uy * r], px: C[0] + ux * r * s, py: C[1] + uy * r * s, go: [ux * rand(11, 19), uy * rand(11, 19)], spin: rand(0.1, 0.42) * (Math.random() < 0.5 ? -1 : 1), tear: [-ux * 12, -uy * 12] });
      }
      out.turn = 0; return out;
    },

    // ---------- placing one ----------
    drawBaseTool(o, ox, oy, z, now) {
      const g = this.game, ctx = this.ctx, h = g.players[g.human], x = ox + o.x * z, y = oy + o.y * z, bad = g.baseSpot(o.x, o.y), k = this.baseK(z, true), c = bad ? '255,90,90' : '110,235,160', from = g.nearest(g.stationsOf(h), o.x, o.y);
      if (from) { ctx.strokeStyle = `rgba(${c},0.6)`; ctx.setLineDash([7, 7]); ctx.lineDashOffset = -now / 40; ctx.beginPath(); ctx.moveTo(ox + from.x * z, oy + from.y * z); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
      ctx.globalAlpha = bad ? 0.3 : 0.65; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      this.stamp('base0_0', bad ? '#c04040' : h.color, x, y, k); ctx.globalAlpha = 1;
      this.circle(x, y, 40 * k + 4, `rgba(${c},${0.6 + 0.35 * Math.sin(now / 150)})`, 2.5, [10, 7]);
    }
  });
})(window.UG);
