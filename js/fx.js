'use strict';
// Movement and effects: a gliding camera, sparks, smoke, trails, living buildings, explosions. Extends Renderer.
(function (UG) {
  const FONT = 'Rubik, "Segoe UI", Tahoma, sans-serif';
  const rand = (a, b) => a + Math.random() * (b - a);
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const MAXP = 1400;

  // A soft ball of smoke in one colour, for particles that have grown large.
  const PUFF = {};
  function puff(c) {
    if (PUFF[c]) return PUFF[c];
    const im = document.createElement('canvas'), x = im.getContext('2d'); im.width = im.height = 48;
    const blob = (px, py, r, a) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 48, 48); };
    blob(24, 25, 19, 0.75); blob(16, 19, 12, 0.6); blob(32, 18, 13, 0.6); blob(30, 31, 12, 0.5); blob(17, 31, 11, 0.5);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = c; x.fillRect(0, 0, 48, 48);
    return (PUFF[c] = im);
  }

  Object.assign(UG.Renderer.prototype, {
    initFx() {
      this.parts = [];
      this.flashes = [];
      this.zt = 0; this.zp = null; this.glide = null; this.vel = null;
      this.shake = 0;
      this.last = 0; this.dt = 16;
    },

    // ---------- camera ----------
    zoomAt(sx, sy, f) {
      this.glide = null;
      this.zt = UG.clamp((this.zt || this.cam.z) * f, this.minZoom(), 14);
      this.zp = [sx, sy];
    },
    glideTo(x, y, z, ms) {
      const c = this.cam;
      this.zt = 0; this.vel = null;
      this.glide = { x0: c.x, y0: c.y, z0: Math.log(c.z), x, y, z: Math.log(z), t: 0, ms: ms || 650 };
    },
    stopCam() { this.glide = null; this.zt = 0; this.vel = null; },
    stepCam(dt) {
      const c = this.cam, g = this.glide;
      if (g) {
        g.t = Math.min(1, g.t + dt / g.ms);
        const e = ease(g.t), z = Math.exp(g.z0 + (g.z - g.z0) * e);
        // while zooming, the middle moves so that the target comes in on a straight line
        const k = Math.abs(g.z - g.z0) < 0.01 ? e : (1 / Math.exp(g.z0) - 1 / z) / (1 / Math.exp(g.z0) - 1 / Math.exp(g.z));
        c.z = z; c.x = g.x0 + (g.x - g.x0) * k; c.y = g.y0 + (g.y - g.y0) * k;
        if (g.t >= 1) this.glide = null;
        return;
      }
      if (this.zt && Math.abs(this.zt / c.z - 1) > 0.002) {
        const [sx, sy] = this.zp, [x, y] = this.toSpace(sx, sy);
        c.z *= Math.pow(this.zt / c.z, 1 - Math.exp(-dt / 65));
        c.x = x - (sx - this.cv.width / 2) / c.z;
        c.y = y - (sy - this.cv.height / 2) / c.z;
      } else this.zt = 0;
      if (this.vel) {
        c.x += this.vel[0] * dt; c.y += this.vel[1] * dt;
        const k = Math.exp(-dt / 170);
        this.vel[0] *= k; this.vel[1] *= k;
        if (Math.hypot(...this.vel) * c.z < 0.01) this.vel = null;
      }
      this.clampCam();
    },

    // ---------- particles ----------
    // Everything is in space units. glow: adds light instead of covering.
    emit(x, y, o) {
      if (this.parts.length >= MAXP) return;
      this.parts.push({ x, y, vx: o.vx || 0, vy: o.vy || 0, t: 0, life: o.life || 600, s: o.s || 1, grow: o.grow || 0, c: o.c || '#fff', glow: !!o.glow, a: o.a || 1, drag: o.drag || 0, min: o.min || 1 });
    },
    burst(x, y, n, o) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, v = rand(0.25, 1) * (o.v || 0.02);
        this.emit(x, y, Object.assign({}, o, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: (o.life || 500) * rand(0.6, 1.2), s: (o.s || 1) * rand(0.6, 1.3), c: Array.isArray(o.c) ? o.c[Math.floor(Math.random() * o.c.length)] : o.c }));
      }
    },
    beginFrame(now) {
      const dt = this.last ? Math.max(0, Math.min(60, now - this.last)) : 16;
      this.last = now; this.dt = dt;
      for (const p of this.parts) {
        p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.s += p.grow * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      }
      if (this.parts.length) this.parts = this.parts.filter(p => p.t < p.life && p.s > 0);
      if (this.shake > 0.05) this.shake *= Math.exp(-dt / 240); else this.shake = 0;
    },
    drawParts(ox, oy, z, W, H) {
      const ctx = this.ctx;
      for (const glow of [false, true]) {
        if (glow) ctx.globalCompositeOperation = 'lighter';
        for (const p of this.parts) {
          if (p.glow !== glow) continue;
          const x = ox + p.x * z, y = oy + p.y * z, s = Math.max(p.min, p.s * z);
          if (x < -s || y < -s || x > W + s || y > H + s) continue;
          const f = p.t / p.life;
          ctx.globalAlpha = p.a * (f < 0.12 ? f / 0.12 : 1 - (f - 0.12) / 0.88);
          ctx.fillStyle = p.c;
          // big sparks are soft balls of light, small ones stay pixels
          if (glow && s > 5) { const r = s * 0.9; ctx.drawImage(puff(p.c), x - r, y - r, r * 2, r * 2); continue; }
          if (!glow && s > 5) { const r = s * 0.95; ctx.drawImage(puff(p.c), x - r, y - r, r * 2, r * 2); continue; }
          ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), Math.ceil(s), Math.ceil(s));
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    },

    // ---------- land changing hands ----------
    // Called for every tile that just got a new owner.
    flashTile(t, now) { if (this.flashes.length < 4200) this.flashes.push([t, now + Math.random() * 60]); },
    drawFlashes(ox, oy, z, W, H, now) {
      const ctx = this.ctx, S = this.game.sys, LIFE = 520, q = Math.ceil(z) + 0.5;
      if (!this.flashes.length) return;
      this.flashes = this.flashes.filter(f => now - f[1] < LIFE);
      if (z < 0.7) return;
      ctx.globalCompositeOperation = 'lighter';
      for (const [t, at] of this.flashes) {
        const f = Math.max(0, (now - at) / LIFE), [tx, ty] = UG.tileXY(S, t), x = ox + (tx - 0.5) * z, y = oy + (ty - 0.5) * z;
        if (x < -q || y < -q || x > W || y > H) continue;
        const o = this.game.owner[t], p = o && this.game.players[o];
        ctx.globalAlpha = (1 - f) * (1 - f) * (p && p.kind === 'raider' ? 0.28 : 0.62);
        ctx.fillStyle = f < 0.3 ? '#fff2d0' : p ? p.color : '#888';
        ctx.fillRect(x, y, q, q);
        if (p && p.kind !== 'raider' && f < 0.1 && Math.random() < 0.02) this.emit(tx, ty, { vx: rand(-0.006, 0.006), vy: rand(-0.014, -0.004), life: 500, s: 0.7, c: '#ffd27a', glow: true });
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    },
    // Troop numbers that ride along the front of the human's attacks and the attacks on them.
    drawFronts(ox, oy, z, W, H, now) {
      const g = this.game, ctx = this.ctx, me = g.human;
      if (z < 0.6) return;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const k = 1 - Math.exp(-this.dt / 260);
      for (const a of g.attacks) {
        if (a.dead || a.lt == null || (a.from !== me && a.to !== me)) continue;
        const [tx, ty] = UG.tileXY(g.sys, a.lt);
        if (a.rx == null || Math.hypot(a.rx - tx, a.ry - ty) > 160) { a.rx = tx; a.ry = ty; }
        a.rx += (tx - a.rx) * k; a.ry += (ty - a.ry) * k;
        const x = ox + a.rx * z, y = oy + a.ry * z, mine = a.from === me, s = 15 + Math.sin(now / 160) * 0.8;
        if (x < 0 || y < 0 || x > W || y > H) continue;
        const txt = UG.fmt(a.troops), c = mine ? (a.to ? '#7fd4ff' : '#8ff0b0') : '#ff7a70';
        ctx.font = `800 ${s.toFixed(1)}px ${FONT}`;
        const w = ctx.measureText(txt).width, ik = 17 / 512;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,8,16,0.9)'; ctx.fillStyle = c;
        ctx.strokeText(txt, x + 10, y); ctx.fillText(txt, x + 10, y);
        ctx.save(); ctx.translate(x - w / 2 - 12, y - 9); ctx.scale(ik, ik); ctx.lineWidth = 110; ctx.stroke(this.swords); ctx.fill(this.swords); ctx.restore();
      }
      ctx.lineWidth = 1;
    },

    // ---------- ships ----------
    // Turns a ship's picture smoothly toward where it is heading.
    turn(s, a) {
      if (s.va == null) { s.va = a; return a; }
      let d = a - s.va;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      s.va += d * Math.min(1, this.dt / 130);
      return s.va;
    },
    // A glowing wake behind a ship, remembered from where it has been.
    trail(s, x, y, w, color, z, now, len) {
      const ctx = this.ctx, tr = s.tr || (s.tr = []);
      if (!s.trAt || now - s.trAt > 45) { s.trAt = now; tr.push([x, y]); if (tr.length > (len || 12)) tr.shift(); }
      if (tr.length < 2 || z < 0.4) return;
      const ox = this.ox, oy = this.oy;
      // one smooth ribbon that narrows and fades towards its end: a wide glow with a hot thread inside
      const p = tr.map(([a, b]) => [ox + a * z, oy + b * z]), n = p.length; p[n - 1] = [ox + x * z, oy + y * z];
      if (Math.hypot(p[n - 1][0] - p[0][0], p[n - 1][1] - p[0][1]) < 2) return;
      const gr = (a, m) => { const g = ctx.createLinearGradient(...p[0], ...p[n - 1]); g.addColorStop(0, color + '00'); g.addColorStop(0.6, color + m); g.addColorStop(1, color + a); return g; };
      const ribbon = q => {
        const l = [], r = [];
        p.forEach(([a, b], i) => { const [c, d] = p[Math.max(0, i - 1)], [e, f] = p[Math.min(n - 1, i + 1)], L = Math.hypot(e - c, f - d) || 1, h = Math.max(0.4, w * q * (0.15 + 0.85 * i / (n - 1)) * Math.min(1, 0.25 + (n - 1 - i) * 0.4)) / 2; l.push([a - (f - d) / L * h, b + (e - c) / L * h]); r.unshift([a + (f - d) / L * h, b - (e - c) / L * h]); });
        ctx.beginPath(); l.concat(r).forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.fill();
      };
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = gr('40', '18'); ribbon(1.1); ctx.fillStyle = gr('70', '30'); ribbon(0.6); ctx.fillStyle = gr('b0', '50'); ribbon(0.26);
      ctx.globalCompositeOperation = 'source-over';
    },
    wound(s, x, y) {
      if (s.hull > s.max * 0.5 || Math.random() > this.dt / 130) return;
      const hot = Math.random() < 0.35;
      this.emit(x + rand(-2, 2), y + rand(-2, 2), { vx: rand(-0.004, 0.004), vy: rand(-0.012, -0.004), life: hot ? 500 : 900, s: hot ? 0.5 : 1.2, grow: hot ? 0 : 0.002, c: hot ? '#ffae4a' : '#5a5660', a: hot ? 1 : 0.6, glow: hot });
    },

    // ---------- missiles ----------
    // Each kind flies in its own way: a quick dart, a heavy rocket in fire and smoke, an orb that bends light.
    drawMissile(m, f, ox, oy, z, now, seen) {
      const ctx = this.ctx, [ax, ay] = this.at(m), x = ox + ax * z, y = oy + ay * z, dt = this.dt, back = [-Math.cos(m.a), -Math.sin(m.a)];
      const near = seen(x, y, 60), often = ms => near && Math.random() < dt / ms;
      if (!m.lit) {
        m.lit = true;
        if (this.fresh && m.key !== 'meteor') {
          const big = m.key === 'hydrogen', hole = m.key === 'blackhole';
          this.burst(m.sx, m.sy, big ? 34 : 16, { v: big ? 0.03 : 0.02, life: big ? 1500 : 900, s: big ? 2 : 1.2, grow: 0.002, c: hole ? ['#7a3cff', '#c79aff', '#3a1a80'] : ['#d9dbe4', '#a9acb8', '#7f828f'], a: 0.6, drag: 0.003 });
          this.burst(m.sx, m.sy, big ? 24 : 12, { v: 0.04, life: 420, s: 0.9, c: hole ? ['#e6ccff', '#b070ff'] : ['#fff3c0', '#ffb040'], glow: true, drag: 0.003 });
        }
      }
      if (m.key === 'meteor') {
        this.trail(m, ax, ay, 9 * Math.max(0.7, z * 0.6), '#ff8a3a', z, now, 18);
        if (often(45)) this.emit(ax, ay, { vx: back[0] * 0.01 + rand(-0.006, 0.006), vy: back[1] * 0.01 + rand(-0.006, 0.006), life: 700, s: 1.1, c: '#ffb45a', glow: true });
        if (!near) return;
        const s = UG.clamp(z * 11, 9, 46);
        ctx.save(); ctx.translate(x, y); ctx.rotate(now / 400 + m.id); this.crisp(1);
        ctx.drawImage(this.art.rocks, m.rock * 24, 0, 24, 24, -s / 2, -s / 2, s, s); ctx.restore();
        return;
      }
      if (m.key === 'atomic') {
        this.trail(m, ax, ay, 3.2 * Math.max(0.8, z * 0.6), '#a9dcff', z, now, 16);
        if (often(50)) this.emit(ax + back[0] * 5, ay + back[1] * 5, { vx: rand(-0.002, 0.002), vy: rand(-0.002, 0.002), life: 900, s: 0.8, grow: 0.0012, c: '#e6ecf7', a: 0.5 });
        if (near) this.flyer('atomic', 0, '', x, y, m.a, Math.max(UG.clamp(z * 0.62, 0.9, 2.1), Math.min(3.2, z * 0.25)), 'fire', now);
        return;
      }
      if (m.key === 'hydrogen') {
        this.trail(m, ax, ay, 12 * UG.clamp(z * 0.6, 0.7, 2.6), '#ff5a1c', z, now, 26);
        if (often(26)) this.emit(ax + back[0] * 12 + rand(-2, 2), ay + back[1] * 12 + rand(-2, 2), { vx: back[0] * 0.008 + rand(-0.004, 0.004), vy: back[1] * 0.008 + rand(-0.004, 0.004), life: 2200, s: 2.4, grow: 0.0028, c: Math.random() < 0.4 ? '#4a4650' : '#77727e', a: 0.55 });
        if (often(34)) this.emit(ax + back[0] * 12, ay + back[1] * 12, { vx: back[0] * 0.03 + rand(-0.012, 0.012), vy: back[1] * 0.03 + rand(-0.012, 0.012), life: 520, s: 1.3, c: Math.random() < 0.5 ? '#ffd27a' : '#ff8a2a', glow: true });
        if (!near) return;
        const k = UG.clamp(z * 1.05, 1.6, 3.7), nose = this.flySpot(m.a, k, UG.ATLAS.at.fly.hydrogen.tip), on = Math.sin(now / 90) > 0;
        this.flyer('hydrogen', 0, '', x, y, m.a, k, 'fire', now);
        // the warning light on its nose
        if (on) {
          const lx = x + nose[0], ly = y + nose[1], R = 11 * k, gr = ctx.createRadialGradient(lx, ly, 0, lx, ly, R);
          gr.addColorStop(0, 'rgba(255,120,100,0.95)'); gr.addColorStop(0.3, 'rgba(255,50,40,0.45)'); gr.addColorStop(1, 'rgba(255,20,20,0)');
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.fillRect(lx - R, ly - R, R * 2, R * 2); ctx.globalCompositeOperation = 'source-over';
        }
        return;
      }
      // the seed of a black hole: no rocket at all
      this.trail(m, ax, ay, 9 * Math.max(0.7, z * 0.6), '#8a3cff', z, now, 30);
      if (often(22)) { const a = Math.random() * 6.283, d = rand(9, 17), v = -d / 420; this.emit(ax + Math.cos(a) * d, ay + Math.sin(a) * d, { vx: Math.cos(a + 0.9) * v, vy: Math.sin(a + 0.9) * v, life: 420, s: 0.8, c: Math.random() < 0.5 ? '#d9b0ff' : '#9a55ff', glow: true }); }
      if (!near) return;
      const r = UG.clamp(z * 4.2, 6, 17) * (1 + 0.06 * Math.sin(now / 70)), G = r * 3.6, gr = ctx.createRadialGradient(x, y, r * 0.5, x, y, G);
      gr.addColorStop(0, 'rgba(190,120,255,0.95)'); gr.addColorStop(0.35, 'rgba(130,50,255,0.4)'); gr.addColorStop(1, 'rgba(80,10,200,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.fillRect(x - G, y - G, G * 2, G * 2); ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(x, y);
      for (let i = 0; i < 3; i++) {
        ctx.rotate(now / (260 + i * 90) * (i % 2 ? -1 : 1));
        ctx.strokeStyle = ['#f3e2ff', '#c48bff', '#8a4dff'][i]; ctx.lineWidth = Math.max(1.5, r * 0.22); ctx.globalAlpha = 0.9 - i * 0.2;
        ctx.beginPath(); ctx.ellipse(0, 0, r * (1.5 + i * 0.35), r * (0.55 + i * 0.1), 0, 0, 4.4); ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
      this.circle(x, y, r * 0.85, '#ffffff', Math.max(1.5, r * 0.16), null, '#050208');
    },
    // Dust streams towards a black hole from as far as it can drag ships.
    holeDust(h) {
      if (h.age > 62) return;
      for (let i = 0; i < 3; i++) {
        if (Math.random() > this.dt / 16) continue;
        const a = Math.random() * 6.283, d = rand(h.r + 20, UG.HOLE_PULL), v = -d / 900, c = Math.cos(a), q = Math.sin(a);
        this.emit(h.x + c * d, h.y + q * d, { vx: c * v - q * v * 0.55, vy: q * v + c * v * 0.55, life: 760, s: 0.9, c: ['#c79aff', '#8a5cff', '#f0dcff', '#6a3ad0'][i + (Math.random() < 0.5 ? 1 : 0)], glow: true });
      }
    },

    // ---------- buildings ----------
    // Pops in when placed, bounces at every new level. Returns the scale to draw it with.
    popScale(s, now) {
      if (s.seen == null) { s.seen = this.fresh ? now : now - 9e5; s.seenLv = s.level; }
      if (s.seenLv !== s.level) { if (s.level > s.seenLv) { s.upAt = now; this.burst(s.x, s.y, 22, { v: 0.03, life: 650, s: 1, c: ['#ffe08a', '#fff', '#8ff0b0'], glow: true, drag: 0.003 }); } s.seenLv = s.level; }
      let k = 1;
      const a = (now - s.seen) / 420, b = s.upAt ? (now - s.upAt) / 480 : 2;
      if (a < 1) k = 1 + Math.sin(a * Math.PI * 1.5) * Math.exp(-a * 2.2) * 0.9 - (1 - Math.min(1, a * 3));
      if (b < 1) k *= 1 + Math.sin(b * Math.PI) * 0.35;
      return Math.max(0.05, k);
    },
    // What moves on a finished building. x, y: its middle on screen. q: its size there.
    liven(s, x, y, q, now, color, z) {
      const ctx = this.ctx, g = this.game, t = now / 1000 + s.id;
      if (s.upAt && now - s.upAt < 700) { const f = (now - s.upAt) / 700; this.circle(x, y, q * (0.5 + f * 1.1), `rgba(255,224,138,${1 - f})`, 3); }
      if (s.busy) {
        if (Math.random() < this.dt / 260) this.emit(s.x + rand(-2, 2), s.y + rand(-2, 2), { vx: rand(-0.01, 0.01), vy: rand(-0.02, -0.005), life: 420, s: 0.6, c: '#ffd27a', glow: true });
        this.ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([q * 0.22, q * 0.16]); ctx.lineDashOffset = -now / 30;
        ctx.beginPath(); ctx.arc(x, y, q * 0.66, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.lineWidth = 1;
      }
      if (!s.level || q < 18) return;
      switch (s.key) {
        case 'factory':
          if (Math.random() < this.dt / 420) this.emit(s.x + rand(-1, 2) * q / 34 / Math.max(1, z) * 3, s.y - q * 0.4 / z, { vx: 0.0035, vy: -0.009, life: 1700, s: q * 0.14 / z, grow: q * 0.00012 / z, c: Math.random() < 0.5 ? '#c9ccd8' : '#9a9eb0', a: 0.6 });
          break;
        case 'station': case 'miner':
          // arms that turn around the hub
          ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, q * 0.07);
          for (let i = 0; i < 3; i++) { const a = t * 0.9 + i * 2.094; ctx.beginPath(); ctx.arc(x, y, q * 0.62, a, a + 1.1); ctx.stroke(); }
          ctx.lineWidth = 1;
          if (s.got && g.tick - s.got < 12 && Math.random() < 0.4) this.burst(s.x, s.y, 3, { v: 0.02, life: 600, s: 0.9, c: ['#ffd86b', '#b3a594'], glow: false });
          break;
        case 'mdefense': {
          const a = t * 2.2, gr = ctx.createConicGradient ? ctx.createConicGradient(a, x, y) : null;
          if (!gr) break;
          gr.addColorStop(0, 'rgba(140,235,255,0.75)'); gr.addColorStop(0.22, 'rgba(140,235,255,0)'); gr.addColorStop(1, 'rgba(140,235,255,0)');
          ctx.strokeStyle = gr; ctx.lineWidth = q * 0.16; ctx.beginPath(); ctx.arc(x, y, q * 0.62, 0, 7); ctx.stroke(); ctx.lineWidth = 1;
          break;
        }
        case 'silo':
          if (g.ready(s) && now % 1100 < 550) { ctx.globalCompositeOperation = 'lighter'; this.circle(x, y - q * 0.42, q * 0.1, 'rgba(255,90,70,0.9)', 1, null, '#ff5d4a'); ctx.globalCompositeOperation = 'source-over'; }
          break;
        case 'colony':
          for (let i = 0; i < 4; i++) if (Math.sin(t * 1.3 + i * 2.4) > 0.2) { ctx.fillStyle = 'rgba(255,226,140,0.95)'; ctx.fillRect(x + (i - 1.5) * q * 0.15 - 1, y + q * 0.2, 2, 2); }
          break;
        case 'defense': { const f = (t * 0.45) % 1; this.circle(x, y, q * (0.5 + f * 0.6), UG.rgbStr(UG.hexToRgb(color), 0.5 * (1 - f)), 2); break; }
        case 'laser': if (g.tick >= (s.ready || 0)) this.circle(x, y, q * (0.6 + 0.05 * Math.sin(now / 140)), 'rgba(255,90,80,0.8)', 2); break;
      }
    },

    // ---------- explosions ----------
    boom(b, ox, oy, z, now) {
      const x = ox + b.x * z, y = oy + b.y * z, R = b.r * z, ctx = this.ctx;
      if (b.at == null) {
        b.at = now;
        const near = x > -R * 2 && y > -R * 2 && x < this.cv.width + R * 2 && y < this.cv.height + R * 2;
        if (near && !b.shield && !b.warp) {
          const n = Math.round(UG.clamp(b.r * 1.6, 8, 60)), v = 0.012 + b.r * 0.0011;
          if (b.dust) this.burst(b.x, b.y, 16, { v: 0.016, life: 900, s: 1.8, grow: 0.0015, c: ['#b9ab97', '#8d8272', '#d8ccb6'], a: 0.6, drag: 0.003 });
          else {
            this.burst(b.x, b.y, n, { v: v * 1.7, life: b.nuke ? 1500 : 650, s: 0.7 + b.r * 0.03, c: ['#fff3c0', '#ffc24a', '#ff7a2a'], glow: true, drag: 0.0018 });
            this.burst(b.x, b.y, Math.round(n * 0.7), { v: v * 0.55, life: b.nuke ? 3600 : 1300, s: 1 + b.r * 0.12, grow: 0.0012 + b.r * 0.00006, c: ['#3c3a44', '#55525e', '#2a2830', '#6b5a50'], a: 0.6, drag: 0.0012 });
          }
          if (b.nuke) this.shake = Math.max(this.shake, UG.clamp(R * 0.06, 2, 16)); else if (b.r > 11) this.shake = Math.max(this.shake, UG.clamp(R * 0.05, 0, 5));
        }
      }
      const life = b.nuke ? 2600 : b.dust ? 500 : 620, f = (now - b.at) / life;
      if (f >= 1 || x < -R * 2.5 || y < -R * 2.5 || x > this.cv.width + R * 2.5 || y > this.cv.height + R * 2.5) return;
      if (b.shield || b.warp) {
        const c = b.warp ? '190,140,255' : '190,235,255';
        for (const k of [0, 0.25]) if (f > k) { const q = (f - k) / (1 - k); this.circle(x, y, R * (0.4 + q * 2.4), `rgba(${c},${1 - q})`, 3, null, `rgba(${c},${0.3 * (1 - q)})`); }
        return;
      }
      if (b.dust) { this.circle(x, y, R * (0.5 + f * 2), `rgba(230,215,190,${0.7 * (1 - f)})`, 3); return; }
      // a wash of light over everything near
      ctx.globalCompositeOperation = 'lighter';
      const L = R * (b.nuke ? 2.6 : 2.2), li = (1 - f) * (1 - f), gr = ctx.createRadialGradient(x, y, 0, x, y, L);
      gr.addColorStop(0, `rgba(255,236,190,${0.95 * li})`); gr.addColorStop(0.3, `rgba(255,150,50,${0.6 * li})`); gr.addColorStop(1, 'rgba(255,70,10,0)');
      ctx.fillStyle = gr; ctx.fillRect(x - L, y - L, L * 2, L * 2);
      ctx.globalCompositeOperation = 'source-over';
      // the fireball: clumps on a coarse grid that swell, redden and go dark
      const q = Math.max(2, Math.min(9, R / 15)), n = b.nuke ? 90 : 20, up = b.nuke ? f * R * 0.3 : 0;
      for (let i = 0; i < n; i++) {
        const a = rnd(i, 1) * 6.283 + f * 0.6, far = Math.sqrt(rnd(i, 2)), grow = 1 - Math.pow(1 - Math.min(1, f * 2.8), 3), d = far * R * grow, age = f * 1.3 - far * 0.2 + rnd(i, 4) * 0.14;
        const s = R * (0.17 + rnd(i, 3) * 0.2) * (f < 0.18 ? f / 0.18 : 1 - (f - 0.18) * 0.7);
        if (age > 1 || s < 1) continue;
        ctx.globalAlpha = Math.max(0, Math.min(1, 1.6 * (1 - age)));
        ctx.fillStyle = b.key === 'hydrogen' && age < 0.46 ? (age < 0.16 ? '#ffffff' : age < 0.3 ? '#bdeaff' : '#6db4ff') : age < 0.14 ? '#fffbe6' : age < 0.28 ? '#ffe07a' : age < 0.44 ? '#ff9a2e' : age < 0.6 ? '#d9481c' : age < 0.78 ? '#5b4038' : '#2f2c36';
        const px = Math.round((x + Math.cos(a) * d - s / 2) / q) * q, py = Math.round((y + Math.sin(a) * d - s / 2 - up) / q) * q, w = Math.max(q, Math.round(s / q) * q);
        ctx.fillRect(px, py + q, w, Math.max(q, w - q * 2)); ctx.fillRect(px + q, py, Math.max(q, w - q * 2), w);
      }
      ctx.globalAlpha = 1;
      if (b.nuke && f < 0.13) this.circle(x, y, R * (0.6 + f * 6), 'rgba(255,255,255,0)', 1, null, `rgba(255,255,248,${0.95 * (1 - f / 0.13)})`);
      const ring = (k, w, c) => { const e = Math.min(1, f * k); if (e < 1) this.circle(x, y, R * (0.3 + (1 - Math.pow(1 - e, 2)) * 1.9), `rgba(${c},${0.85 * (1 - e)})`, w); };
      ring(2.2, b.nuke ? 7 : 3, '255,240,205');
      if (b.nuke) ring(1.25, 4, '255,170,90');
      if (b.key === 'hydrogen') { ring(1.6, 10, '150,215,255'); ring(0.9, 3, '190,230,255'); }
    }
  });
})(window.UG);
