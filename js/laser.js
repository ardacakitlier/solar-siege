'use strict';
// The laser shot: power gathers at the muzzle, one thick beam burns its way over the target, then it cools down. Extends Renderer.
(function (UG) {
  const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  const LOOK = { laser: { c: '255,52,24', l: '255,150,90', d: '190,14,6', w: 7, spark: ['#fff2c8', '#ffb060', '#ff6a30'] }, orbital: { c: '150,80,255', l: '205,160,255', d: '64,14,170', w: 15, spark: ['#ffffff', '#d9b4ff', '#9a5cff'] }, base: { c: '40,170,255', l: '150,228,255', d: '8,60,170', w: 11, spark: ['#ffffff', '#a8ecff', '#4cc4ff'] } };

  Object.assign(UG.Renderer.prototype, {
    glowAt(x, y, r, c, a) {
      if (r < 1 || a <= 0) return;
      const ctx = this.ctx, g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(0.35, `rgba(${c},${a * 0.45})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
    },
    // One beam of light from end to end. p: how strong, 0 to 1.
    ray(x0, y0, x1, y1, w, o, p, now) {
      const ctx = this.ctx, L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, beat = 1 + 0.1 * Math.sin(now / 23) + 0.07 * Math.sin(now / 9.7);
      const line = (width, color) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); };
      ctx.save(); ctx.lineCap = 'round';
      // deep colour first, so that it also shows on bright ground
      line(w * 4.6 * p * beat, `rgba(${o.d},${0.14 * p})`); line(w * 3.1 * p * beat, `rgba(${o.d},${0.3 * p})`); line(w * 2 * p * beat, `rgba(${o.c},${0.9 * p})`);
      ctx.globalCompositeOperation = 'lighter'; line(w * 6.5 * p * beat, `rgba(${o.c},${0.1 * p})`);
      // two strands of energy wound round it
      const n = Math.min(260, Math.ceil(L / 5));
      for (const s of [0, Math.PI]) {
        ctx.beginPath();
        for (let i = 0; i <= n; i++) { const d = L * i / n, a = Math.sin(d / (w * 2.4) - now / 38 + s) * w * 0.85 * p * Math.min(1, i / 6, (n - i) / 6 + 0.2); ctx.lineTo(x0 + ux * d - uy * a, y0 + uy * d + ux * a); }
        ctx.lineWidth = Math.max(0.8, w * 0.15); ctx.strokeStyle = `rgba(${o.l},${0.6 * p})`; ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over'; line(w * 0.95 * p * beat, `rgba(${o.l},${0.95 * p})`); line(w * 0.46 * p, `rgba(255,255,255,${p})`);
      // bright knots that race to the target
      ctx.setLineDash([w * 1.6, w * 9]); ctx.lineDashOffset = -now * 1.6; line(w * 0.8 * p, `rgba(255,250,240,${0.85 * p})`); ctx.setLineDash([]); ctx.globalCompositeOperation = 'lighter';
      // now and then a spark jumps beside it
      if (Math.random() < 0.6) { const at = rand(0, L * 0.85); let d = at, a = 0; ctx.beginPath(); ctx.moveTo(x0 + ux * d, y0 + uy * d); for (let i = 0; i < 6; i++) { d = Math.min(L, d + rand(w, w * 3)); a = i === 5 ? 0 : rand(-2.4, 2.4) * w; ctx.lineTo(x0 + ux * d - uy * a, y0 + uy * d + ux * a); } ctx.lineWidth = Math.max(1, w * 0.16); ctx.strokeStyle = `rgba(${o.l},${0.8 * p})`; ctx.stroke(); }
      ctx.restore(); ctx.lineWidth = 1;
    },
    // Where the beam of a shot stands at f, 0 to 1, of its way.
    zapSpot(q, f) { const n = q.spots.length - 1, i = Math.min(n, Math.max(0, f * n)), a = q.spots[Math.floor(i)], b = q.spots[Math.min(n, Math.floor(i) + 1)], t = i - Math.floor(i); return [q.tx + a[0] + (b[0] - a[0]) * t, q.ty + a[1] + (b[1] - a[1]) * t]; },
    // Which part of a shot we are in: charging up to 1, then the beam up to 2, then cooling up to 3.
    zapPhase(q) { const Z = UG.ZAP, T = Math.max(0, this.game.tick - q.t0 - 1 + this.alpha); return T < Z.charge ? T / Z.charge : T < Z.charge + Z.beam ? 1 + (T - Z.charge) / Z.beam : 2 + Math.min(1, (T - Z.charge - Z.beam) / Z.cool); },

    drawZap(q, ox, oy, z, now) {
      const ctx = this.ctx, o = LOOK[q.key], [mx, my] = q.gun.muz || [q.gun.x, q.gun.y], x0 = ox + mx * z, y0 = oy + my * z, k = UG.clamp(z * 0.34, 0.55, 2.4), w = o.w * k * 0.62, f = this.zapPhase(q), often = ms => Math.random() < this.dt / ms, u = k / z;
      // the burning track, hot where the beam has just been
      if (f > 1 && q.key !== 'orbital') {
        const done = Math.min(1, f - 1), age = Math.max(0, f - 2);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (let i = 0; i < 24; i++) {
          const a = i / 24, b = (i + 1) / 24; if (a >= done) break;
          const cool = (done - a) * 0.45 + age, v = 1 - cool; if (v <= 0) continue;
          const [ax, ay] = this.zapSpot(q, a), [bx, by] = this.zapSpot(q, Math.min(b, done));
          ctx.beginPath(); ctx.moveTo(ox + ax * z, oy + ay * z); ctx.lineTo(ox + bx * z, oy + by * z);
          ctx.lineWidth = 5.4 * k * (0.5 + v * 0.5); ctx.strokeStyle = `rgba(255,70,20,${0.45 * v})`; ctx.stroke(); ctx.lineWidth = 2 * k * v; ctx.strokeStyle = `rgba(255,${Math.round(120 + 120 * v)},${Math.round(60 + 140 * v)},${v})`; ctx.stroke();
        }
        ctx.restore(); ctx.lineWidth = 1;
      }
      if (f < 1) {
        // gathering power: light runs into the muzzle and a thin line marks the target
        const [tx, ty] = this.zapSpot(q, 0);
        if (often(9)) for (let i = 0; i < 2; i++) { const a = Math.random() * TAU, d = rand(9, 22) * u, t = rand(180, 320); this.emit(mx + Math.cos(a) * d, my + Math.sin(a) * d, { vx: -Math.cos(a) * d / t, vy: -Math.sin(a) * d / t, life: t, s: 1.1 * u, c: o.spark[Math.random() * 3 | 0], glow: true }); }
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ox + tx * z, oy + ty * z); ctx.lineWidth = Math.max(1, k * 0.7); ctx.strokeStyle = `rgba(${o.c},${(0.15 + 0.6 * f) * (Math.sin(now / 28) > -0.3 ? 1 : 0.4)})`; ctx.stroke(); ctx.restore();
        this.glowAt(x0, y0, (5 + 26 * f * f) * k, o.c, 0.4 + 0.6 * f); this.glowAt(x0, y0, (2 + 9 * f) * k, '255,255,255', f);
        for (let i = 0; i < 2; i++) { const r = 1 - ((f * 2.2 + i / 2) % 1); this.circle(x0, y0, r * 20 * k, `rgba(${o.l},${(1 - r) * 0.8 * f})`, 1.5); }
        return;
      }
      if (f < 2) {
        const b = f - 1, p = Math.min(1, b * 9, (1 - b) * 5 + 0.15), [tx, ty] = this.zapSpot(q, b), x1 = ox + tx * z, y1 = oy + ty * z, a = Math.atan2(y1 - y0, x1 - x0);
        this.ray(x0, y0, x1, y1, w, o, p, now);
        // the muzzle flares and throws a cross of light
        this.glowAt(x0, y0, 30 * k * p, o.c, 0.9); this.glowAt(x0, y0, 12 * k * p, '255,255,255', 1);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x0, y0); ctx.rotate(a); ctx.fillStyle = `rgba(${o.l},${0.7 * p})`;
        for (const [l, t] of [[3.4 * k, 11 * k * rand(0.8, 1.15)], [2.2 * k, 7 * k]]) { ctx.beginPath(); ctx.ellipse(0, 0, l * 0.5, t, 0, 0, TAU); ctx.fill(); } ctx.restore();
        // where it hits
        const R = (q.key === 'orbital' ? 30 : 19) * k * p * rand(0.9, 1.12);
        this.glowAt(x1, y1, R * 1.7, o.c, 0.95); this.glowAt(x1, y1, R * 0.75, '255,255,255', 1);
        const back = a + Math.PI;
        if (often(8)) for (let i = 0; i < 4; i++) { const s = back + rand(-1.3, 1.3), v = rand(0.02, 0.085); this.emit(tx, ty, { vx: Math.cos(s) * v, vy: Math.sin(s) * v, life: rand(260, 720), s: rand(0.5, 1.1), c: o.spark[Math.random() * 3 | 0], glow: true, drag: 0.004 }); }
        if (often(34)) this.emit(tx + rand(-1.5, 1.5), ty + rand(-1.5, 1.5), { vx: rand(-0.003, 0.003), vy: rand(-0.012, -0.004), life: 1700, s: 1.6, grow: 0.002, c: Math.random() < 0.5 ? '#3a343a' : '#5d5358', a: 0.55 });
        if (!q.kick) { q.kick = now; this.burst(mx, my, 16, { v: 0.05 * u * 5, life: 380, s: 1.4 * u, c: o.spark, glow: true, drag: 0.004 }); }
        if (this.fresh) this.shake = Math.max(this.shake, q.key === 'orbital' ? 3 : 1.6);
        if (q.key === 'orbital') { const r = (b * 3) % 1; this.circle(x1, y1, r * 12 * z, `rgba(${o.l},${0.8 * (1 - r)})`, 2.5); }
        return;
      }
      // cooling down: the muzzle glows and steams
      const c = 3 - f; if (c <= 0) return;
      this.glowAt(x0, y0, 10 * k, '255,120,50', 0.7 * c * c);
      if (often(60)) this.emit(mx + rand(-1, 1) * u, my + rand(-1, 1) * u, { vx: rand(-0.002, 0.002) * u * 4, vy: -0.006 * u * 4, life: 1100, s: 1.5 * u, grow: 0.0018 * u, c: '#dfe3ec', a: 0.45 * c });
    }
  });
})(window.UG);
