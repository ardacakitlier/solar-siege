'use strict';
// Draws buildings, ships and missiles from the pictures made by tools/make.js, and brings them to life: smoke, lamps, hatches, turning barrels, engine flames.
// Far away the icons take over from the buildings. Extends Renderer.
(function (UG) {
  const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, KEEP = 14e6, SE = 0.689, CE = 0.725;
  const kept = new Map(), A = UG.ATLAS;
  let held = 0;
  // the zoom where icons fade into buildings
  UG.BUILD_ZOOM = [1.5, 1.95];
  // the letter a building's pictures start with, and how many levels there are to see
  const SITE = { factory: ['f', 5], silo: ['s', 5], laser: ['l', 0], colony: ['h', 5], station: ['p', 5], defense: ['d', 1], mdefense: ['a', 5], shield: ['g', 3], miner: ['m', 5] };
  const nameOf = (key, lv) => { const [c, n] = SITE[key]; return n ? c + UG.clamp(lv, 1, n) : c; };
  const scale = z => UG.clamp(z * 0.27, 0.85, 3.6);
  const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  Object.assign(UG.Renderer.prototype, {
    // 0: icons, 1: buildings
    solid(key, z) { return UG.clamp((z - UG.BUILD_ZOOM[0]) / (UG.BUILD_ZOOM[1] - UG.BUILD_ZOOM[0]), 0, 1); },
    // A picture with the owner's colour on it. ox, oy: its corner, seen from the foot.
    frame(n, color) {
      const id = n + color;
      let c = kept.get(id);
      if (c) { kept.delete(id); kept.set(id, c); return c; }
      const f = A.f[n], im = this.art[f.i], [x, y, w, h, ox, oy] = f.b, [tx, ty, tw, th, tox, toy] = f.t;
      c = document.createElement('canvas'); c.width = w; c.height = h; c.ox = ox; c.oy = oy; c.s = f.s || A.s;
      const q = c.getContext('2d'); q.drawImage(im, x, y, w, h, 0, 0, w, h);
      if (tw > 1 && color) {
        const t = document.createElement('canvas'), p = t.getContext('2d'); t.width = tw; t.height = th;
        p.drawImage(im, tx, ty, tw, th, 0, 0, tw, th); p.globalCompositeOperation = 'multiply'; p.fillStyle = color; p.fillRect(0, 0, tw, th);
        p.globalCompositeOperation = 'destination-in'; p.drawImage(im, tx, ty, tw, th, 0, 0, tw, th);
        q.drawImage(t, tox - ox, toy - oy);
      }
      kept.set(id, c); held += w * h;
      // the ones nobody has looked at for longest make room
      while (held > KEEP) { const [k, old] = kept.entries().next().value; held -= old.width * old.height; kept.delete(k); }
      return c;
    },
    // part: only this piece of it, in model units from the foot: left, top, width, height
    stamp(n, color, x, y, k, part) {
      const c = this.frame(n, color), s = c.s, q = k / s, ctx = this.ctx;
      if (!part) { ctx.drawImage(c, x + c.ox * q, y + c.oy * q, c.width * q, c.height * q); return; }
      const l = Math.max(0, part[0] * s - c.ox), t = Math.max(0, part[1] * s - c.oy), r = Math.min(c.width, (part[0] + part[2]) * s - c.ox), b = Math.min(c.height, (part[1] + part[3]) * s - c.oy);
      if (r > l && b > t) ctx.drawImage(c, l, t, r - l, b - t, x + (c.ox + l) * q, y + (c.oy + t) * q, (r - l) * q, (b - t) * q);
    },

    // ---------- things that fly ----------
    // Where point p of a ship shows on the screen when it heads for a, counted from its middle.
    flySpot(a, k, p) { const b = Math.atan2(Math.sin(a) / SE, Math.cos(a)); return [(p[0] * Math.cos(b) - p[1] * Math.sin(b)) * k, ((p[0] * Math.sin(b) + p[1] * Math.cos(b)) * SE - p[2] * CE) * k]; },
    // Which picture fits heading a: its number, the heading it was made for, and how far it still has to be turned.
    facing(key, a) {
      if (A.at.fly[key].dirs === 1) return [0, 0.5, 0]; // the Star Base is drawn from one side only
      const n = A.at.fly[key].dirs, b = Math.atan2(Math.sin(a) / SE, Math.cos(a)), i = ((Math.round(b / TAU * n) % n) + n) % n, e = i / n * TAU, t = a - Math.atan2(Math.sin(e) * SE, Math.cos(e));
      return [i, e, Math.atan2(Math.sin(t), Math.cos(t))];
    },
    // key: which one, v: which variant, a: where it heads on the screen, k: pixels per unit, flame: the colour of its fire
    flyer(key, v, color, x, y, a, k, flame, now) {
      const ctx = this.ctx, F = A.at.fly[key], [i, e, turn] = this.facing(key, a);
      ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
      if (flame && F.eng.length) {
        const dx = -Math.cos(e), dy = -Math.sin(e) * SE, d = Math.hypot(dx, dy) || 1, hot = `rgba(${flame === 'blue' ? '150,230,255' : '255,226,150'},`, mid = `rgba(${flame === 'blue' ? '60,150,255' : '255,130,40'},`;
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (let j = 0; j < F.eng.length; j++) {
          const [px, py, pz, r] = F.eng[j], X = (px * Math.cos(e) - py * Math.sin(e)) * k, Y = ((px * Math.sin(e) + py * Math.cos(e)) * SE - pz * CE) * k, L = r * (8 + 1.6 * Math.sin(now / 55 + j * 2 + x)) * k * (0.35 + 0.65 * d), X1 = X + dx / d * L, Y1 = Y + dy / d * L, g = ctx.createLinearGradient(X, Y, X1, Y1);
          g.addColorStop(0, hot + '0.95)'); g.addColorStop(0.3, mid + '0.55)'); g.addColorStop(1, mid + '0)');
          ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, r * 1.9 * k); ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X1, Y1); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt'; ctx.lineWidth = 1;
      }
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      this.stamp(key + (v || 0) + '_' + i, color, 0, 0, k);
      ctx.restore();
    },
    // pixels per unit for the ships; own ones never get too small to find
    shipScale(z, mine) { return Math.max(UG.clamp(z * 0.5, mine ? 0.72 : 0.42, 1.8), Math.min(3, z * 0.22)); },

    shipK(key, z, mine) {
      if (key === 'cargo') return Math.max(UG.clamp(z * 0.27, 0.5, 2), Math.min(2.6, z * 0.2));
      if (key === 'drop') return Math.max(UG.clamp(z * 0.5, mine ? 1.2 : 0.8, 2), Math.min(3, z * 0.24));
      if (key === 'pdest') return UG.clamp(z * 1.05, 0.75, 4.2);
      if (key === 'hub') return z * 0.95;
      if (key === 'base' || key === 'ark') return this.baseK(z, mine) * (key === 'ark' ? 1.25 : 1);
      return this.shipScale(z, mine) * (key === 'miner' ? 0.8 : 1);
    },

    // ---------- buildings that move ----------
    // How each hatch of a silo stands. A hatch jumps open for a launch and opens slowly while its owner takes aim.
    hatches(s, now) {
      const g = this.game, n = s.level, aim = s.owner === g.human && this.tool && this.tool.type === 'nuke';
      this.fired(s, now, h => { h.q = 1; });
      s.hat.forEach((h, i) => { h.q = UG.clamp((h.q || 0) + (now - h.shot < 1400 || (aim && h.ld <= g.tick) ? 1 : -1) * this.dt / 420, 0, 1); });
      return s.hat.slice(0, n).map(h => (h.q < 0.15 ? '' : h.ld > g.tick && h.q > 0.5 ? 'e' : h.q < 0.5 ? 'o1' : h.q < 0.85 ? 'o2' : 'o3'));
    },
    // Keeps s.hat, one entry for each tube, and marks the ones that have just fired.
    fired(s, now, fn) {
      const g = this.game, n = s.level;
      if (!s.hat || s.hat.length !== n) { const old = s.hat || []; s.hat = Array.from({ length: n }, (_, i) => old[i] || { ld: s.load[i] || 0, shot: -1e9 }); }
      s.hat.forEach((h, i) => { const ld = s.load[i] || 0; if (ld > h.ld && ld > g.tick) { h.shot = now; h.smoke = true; if (fn) fn(h); } h.ld = ld; });
    },
    // Where a laser turret points: at the mouse while aiming, at its shot, or slowly around.
    barrel(s, z, now, k) {
      const g = this.game, d = A.at.laser, n = A.dirs, o = this.tool, zap = g.zaps.find(q => q.gun === s), from = [s.x + d.mid[0] * k / z, s.y + d.mid[1] * k / z];
      if (!this.dirs) this.dirs = d.tip.map(([x, y]) => Math.atan2(y - d.mid[1], x - d.mid[0]));
      const best = a => { let j = 0, e = 9; this.dirs.forEach((q, i) => { const v = near(q, a); if (v < e) { e = v; j = i; } }); return j; };
      if (s.ang == null) { s.ang = (s.id * 7) % n; s.aimAt = -1e9; }
      let want = (s.id * 7 + Math.sin(now / 5200 + s.id) * 7 + n) % n, speed = 0.004;
      if (zap) { const f = this.zapPhase(zap), [x, y] = this.zapSpot(zap, f < 1 ? 0 : Math.min(1, f - 1)); want = best(Math.atan2(y - from[1], x - from[0])); s.mark = want; s.aimAt = now; speed = 0.07; } else if (o && o.type === 'gun' && o.key === 'laser' && o.x != null && s.owner === g.human) { want = best(Math.atan2(o.y - from[1], o.x - from[0])); speed = 0.03; } else if (now - s.aimAt < 4000) { want = s.mark; }
      const off = ((want - s.ang + n * 1.5) % n) - n / 2, step = this.dt * speed;
      s.ang = (s.ang + UG.clamp(off, -step, step) + n) % n;
      const i = Math.round(s.ang) % n, t = d.tip[i];
      s.muz = [s.x + t[0] * k / z, s.y + t[1] * k / z];
      return { i, zap };
    },

    // a: how solid it is, while the icon fades in or out.
    drawBuilding(s, x, y, z, now, p, a) {
      const ctx = this.ctx, g = this.game, lv = Math.max(1, s.level), k0 = scale(z), k = k0 * this.popScale(s, now), u = k / z, gone = (this.hidden === s ? 0.4 : 1) * a, c = p.color, name = nameOf(s.key, lv), gun = s.key === 'laser';
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.globalAlpha = gone;
      if (!s.level) {
        // going up: a pale plan of it, filled from the ground up
        const f = 1 - s.busy / s.busyMax, im = this.frame(name, c), top = im.oy / im.s, h = im.height / im.s, cut = h * (0.06 + 0.94 * f), part = [-50, top + h - cut, 100, cut];
        ctx.globalAlpha = 0.28 * gone; this.stamp(name, c, x, y, k); if (gun) this.stamp('l28', c, x, y, k);
        ctx.globalAlpha = gone; this.stamp(name, c, x, y, k, part); if (gun) this.stamp('l28', c, x, y, k, part);
        if (a > 0.6 && Math.random() < this.dt / 60) this.emit(s.x + rand(-13, 13) * u, s.y + (part[1] + 2) * u, { vx: rand(-0.012, 0.012), vy: rand(-0.02, 0.004), life: 380, s: u, c: Math.random() < 0.5 ? '#fff3c0' : '#ffb040', glow: true });
      } else if (gun) this.drawTurret(s, x, y, z, k, k0, now, c, gone, a);
      else {
        this.stamp(name, c, x, y, k);
        if (s.key === 'silo') {
          const h = this.hatches(s, now), sp = A.at.silo[Math.min(5, lv) - 1].spots;
          if (h.every(q => q === h[0])) { if (h[0]) this.stamp(name + h[0], c, x, y, k); } else sp.map((q, i) => [q, h[i]]).sort((p0, p1) => p0[0].c[1] - p1[0].c[1]).forEach(([q, n]) => { if (n) this.stamp(name + n, c, x, y, k, [q.c[0] - 6.6, q.c[1] - 10, 13.2, 15]); });
        }
      }
      ctx.globalAlpha = 1;
      if (s.upAt && now - s.upAt < 700) { const f = (now - s.upAt) / 700; this.circle(x, y, 26 * k * (0.5 + f * 0.9), `rgba(255,224,138,${1 - f})`, 3); }
      if (a < 0.6) return true;
      if (s.level) {
        if (s.busy && Math.random() < this.dt / 110) this.emit(s.x + rand(-15, 15) * u, s.y - rand(-4, 12) * u, { vx: rand(-0.012, 0.012), vy: rand(-0.022, 0), life: 420, s: u, c: '#ffd27a', glow: true });
        if (!gun) this.liveSite(s, A.at[s.key][Math.min(lv, A.at[s.key].length) - 1], x, y, k, u, now, c);
      }
      if (s.busy) { const f = 1 - s.busy / s.busyMax, w = 30 * k, bh = Math.max(3, 2.4 * k), by = y + 17 * k; ctx.fillStyle = '#07080e'; ctx.fillRect(x - w / 2 - 1, by, w + 2, bh + 2); ctx.fillStyle = '#5ee08a'; ctx.fillRect(x - w / 2, by + 1, w * f, bh); }
      return true;
    },
    drawTurret(s, x, y, z, k, k0, now, c, gone, a) {
      const ctx = this.ctx, g = this.game, L = A.at.laser, { i, zap } = this.barrel(s, z, now, k0), f = zap ? this.zapPhase(zap) : 9, wait = Math.max(0, (s.ready || 0) - g.tick), kick = f >= 1 && f < 2 ? 1.5 + rand(-0.4, 0.4) : 0, v = L.tip[i], d = Math.hypot(v[0] - L.mid[0], v[1] - L.mid[1]) || 1;
      this.stamp('l', c, x, y, k); this.stamp('l' + i, c, x - (v[0] - L.mid[0]) / d * kick * k, y - (v[1] - L.mid[1]) / d * kick * k, k);
      // the power cells: full, pouring into the shot, or filling up again
      const full = f < 1 ? 6 : f < 2 ? 6 * (2 - f) : wait ? 6 * (1 - wait / UG.LASER.laser.reload) : 6;
      L.cells.forEach(([b, e], j) => {
        const q = UG.clamp(full - j, 0, 1); if (q < 0.05 || a < 0.6) return;
        const X = x + b[0] * k, Y = y + b[1] * k, H = (e[1] - b[1]) * q * k, hot = f < 1 ? 0.6 + 0.4 * Math.sin(now / 40 + j) : 0.75 + 0.1 * Math.sin(now / 330 + j);
        ctx.globalAlpha = gone; ctx.lineCap = 'round'; ctx.strokeStyle = '#ff4a2e'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y + H); ctx.stroke(); ctx.strokeStyle = '#ffe1c8'; ctx.lineWidth = 0.8 * k; ctx.stroke(); ctx.lineCap = 'butt'; ctx.lineWidth = 1;
        this.glowAt(X, Y + H / 2, 7 * k, '255,80,50', hot * 0.5);
      });
    },
    // a small lamp with its light
    dot(X, Y, k, c, w) { const ctx = this.ctx; ctx.fillStyle = `rgb(${c})`; ctx.beginPath(); ctx.arc(X, Y, Math.max(0.8, w * k), 0, TAU); ctx.fill(); this.glowAt(X, Y, w * 4 * k, c, 0.6); },
    // What goes on at a finished building. q: the places that matter on this level's picture, in units from its foot.
    liveSite(s, q, x, y, k, u, now, color) {
      const ctx = this.ctx, g = this.game, t = now / 1000 + s.id, often = ms => Math.random() < this.dt / ms, at = p => [x + p[0] * k, y + p[1] * k], big = k > 1.15;
      for (const [X, Y, steam] of q.top || []) if (often(steam ? 150 : 190)) this.emit(s.x + (X + rand(-1, 1) * (steam ? 2.4 : 0.6)) * u, s.y + Y * u, { vx: rand(0.012, 0.02) * u, vy: rand(-0.034, -0.026) * u, life: steam ? 2300 : 2000, s: (steam ? 3 : 1.5) * u, grow: (steam ? 0.0022 : 0.0018) * u, c: steam ? '#f2f4f8' : Math.random() < 0.5 ? '#b9b6b8' : '#8a868c', a: steam ? 0.4 : 0.42 });
      // warning lights on the masts
      if ((t * 0.8) % 1 < 0.3) for (const p of q.red || []) this.glowAt(...at(p), 4.4 * k, '255,70,60', 1);
      // lamps that run round the landing pads
      if (big) for (let j = 0; j < (q.lamps || []).length; j++) { const L = q.lamps[j], i = Math.floor(t * 5 + j * 3) % 8; for (const e of [0, 4]) this.dot(...at(L[(i + e) % 8]), k, '120,255,190', 0.5); }
      if (s.key === 'factory' && q.fire) {
        this.glowAt(...at(q.fire), 17 * k, '255,120,40', 0.34 + 0.1 * Math.sin(t * 5) + 0.06 * Math.sin(t * 17));
        if (often(420)) this.emit(s.x + (q.fire[0] + rand(-3, 1)) * u, s.y + (q.fire[1] + 4) * u, { vx: rand(-0.02, 0.02) * u, vy: rand(-0.05, -0.02) * u, life: 700, s: 0.7 * u, c: '#ffc45a', glow: true });
      } else if (s.key === 'colony') {
        // little cars on the street
        if (big) {
          const [a, b] = q.street.map(at), n = 1 + Math.ceil(s.level / 2), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          for (let i = 0; i < n; i++) {
            const f = (t * (0.07 + i * 0.013) + i * 0.37) % 1;
            ctx.save(); ctx.globalAlpha = Math.min(1, f * 12, (1 - f) * 12); ctx.translate(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - 0.4 * k); ctx.rotate(ang);
            ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-1.1 * k, -0.1 * k, 2.4 * k, 1.1 * k); ctx.fillStyle = ['#e8e6df', '#d8483c', '#f0c64a', '#4aa9d8'][(i + s.id) % 4]; ctx.fillRect(-1.1 * k, -0.6 * k, 2.2 * k, 1.1 * k); ctx.fillStyle = '#1c2530'; ctx.fillRect(-0.1 * k, -0.5 * k, 0.5 * k, 0.9 * k); ctx.fillStyle = '#fff3c4'; ctx.fillRect(1 * k, -0.5 * k, 0.3 * k, 0.9 * k);
            ctx.restore();
          }
        }
      } else if (s.key === 'station') {
        for (const p of q.weld || []) if (Math.sin(t * 2.1 + p[0]) > 0.35) { if (often(70)) this.burst(s.x + p[0] * u, s.y + p[1] * u, 3, { v: 0.03 * u, life: 420, s: 0.6 * u, c: ['#ffffff', '#bfe6ff', '#ffd27a'], glow: true }); this.glowAt(...at(p), rand(4, 9) * k, '170,215,255', 0.7); }
      } else if (s.key === 'defense') {
        // a searchlight that sweeps the land
        if (big) {
          const [X, Y] = at(q.lamp), w = Math.sin(t * 0.35) * 2.4 + s.id, L = 30 * k, e = [X + Math.cos(w) * L, Y + 5 * k + Math.sin(w) * L * SE], gr = ctx.createLinearGradient(X, Y, ...e), nx = -Math.sin(w) * 5 * k, ny = Math.cos(w) * 5 * SE * k;
          gr.addColorStop(0, 'rgba(255,248,214,0.4)'); gr.addColorStop(1, 'rgba(255,248,214,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr;
          ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(e[0] + nx, e[1] + ny); ctx.lineTo(e[0] - nx, e[1] - ny); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; this.glowAt(X, Y, 4 * k, '255,248,214', 0.9);
        }
      } else if (s.key === 'mdefense') {
        this.fired(s, now);
        q.pods.forEach((p, i) => { const h = s.hat[i], on = h.ld <= g.tick; if (h.smoke) { h.smoke = false; this.launchSmoke(s.x + p.c[0] * u, s.y + p.c[1] * u, u * 0.8); } if (on || (now / 260 | 0) % 2) this.dot(...at(p.lamp), k, on ? '125,255,168' : '255,192,74', 0.6); });
      } else if (s.key === 'shield') {
        const hit = s.flash && g.tick - s.flash < 8, [X, Y] = at(q.core);
        this.glowAt(X, Y, (12 + s.level * 2 + 1.6 * Math.sin(t * 3)) * k * (hit ? 1.8 : 1), '110,215,255', hit ? 1 : 0.6);
        // sparks jump from the arms to the core
        if (big) for (let i = 0; i < (hit ? 5 : 1); i++) if (hit || Math.sin(t * 7 + i) > -0.3) {
          const [ax, ay] = at(q.tips[Math.floor(t * 9 + i * 3) % q.tips.length]); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(190,240,255,0.9)'; ctx.lineWidth = Math.max(1, 0.4 * k); ctx.beginPath(); ctx.moveTo(ax, ay);
          for (let j = 1; j < 5; j++) ctx.lineTo(ax + (X - ax) * j / 5 + rand(-1, 1) * k, ay + (Y - ay) * j / 5 + rand(-1, 1) * k); ctx.lineTo(X, Y); ctx.stroke(); ctx.restore();
        }
      } else if (s.key === 'miner') {
        // the rocks are being cut up
        for (const p of q.cut) if (Math.sin(t * 1.3 + p[0]) > -0.2) { const X = p[0] + Math.sin(t * 1.9) * 2, Y = p[1] + 2 + Math.sin(t * 2.7) * 1.4; this.glowAt(x + X * k, y + Y * k, rand(3, 5) * k, '255,170,80', 0.9); if (often(80)) this.burst(s.x + X * u, s.y + Y * u, 2, { v: 0.03 * u, life: 460, s: 0.6 * u, c: ['#fff2c8', '#ffc45a', '#ff8a3a'], glow: true }); }
        if (s.got && g.tick - s.got < 12 && often(40)) this.burst(s.x + q.cut[0][0] * u, s.y + q.cut[0][1] * u, 3, { v: 0.04 * u, life: 700, s: 1.1 * u, c: ['#ffd86b', '#b3a594'] });
      } else if (s.key === 'silo') q.spots.forEach((p, i) => {
        const h = s.hat[i]; if (!h) return;
        const on = h.ld <= g.tick;
        if (h.smoke) { h.smoke = false; this.launchSmoke(s.x + p.c[0] * u, s.y + p.c[1] * u, u); }
        // green: loaded, amber: loading
        if (on || (now / 260 | 0) % 2) this.dot(...at(p.lamp), k, on ? '125,255,168' : '255,192,74', 0.7);
        if (h.q > 0.5 && on) this.glowAt(...at(p.c), 9 * k, '255,130,60', 0.28 + 0.1 * Math.sin(t * 9));
      });
    },
    launchSmoke(x, y, u) {
      this.burst(x, y, 30, { v: 0.1 * u, life: 1700, s: 2.6 * u, grow: 0.0035 * u, c: ['#f0f0f2', '#c8c8ce', '#a3a2aa'], a: 0.6, drag: 0.003 });
      this.burst(x, y, 18, { v: 0.16 * u, life: 420, s: 1.3 * u, c: ['#fff3c0', '#ffb040', '#ff7a2a'], glow: true, drag: 0.003 });
    },
    // The building in hand, before it is placed.
    ghost(key, lv, x, y, z, color) {
      const ctx = this.ctx, k = scale(z);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = 0.8; this.stamp(nameOf(key, lv), color, x, y, k); if (key === 'laser') this.stamp('l28', color, x, y, k); ctx.globalAlpha = 1;
    }
  });
})(window.UG);
