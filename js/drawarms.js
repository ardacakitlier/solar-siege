'use strict';
// Draws the late tools: shields, beams, Dyson spheres, black holes, the planet destroyer, meteors. Extends Renderer.
(function (UG) {
  const ART = UG.SHIP_ART, sprite = UG.shipSprite;
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

  // Builds a ship from a function: cell(x, y) gives a colour letter for the lower half, or '.'.
  // The dark outline is added by itself wherever a filled cell touches an empty one.
  function shape(L, H, cell, flames) {
    const at = (x, y) => (x < 0 || x >= L || Math.abs(y) >= H ? '.' : cell(x, Math.abs(y))), rows = [];
    for (let y = 0; y < H; y++) {
      let r = '';
      for (let x = 0; x < L; x++) {
        const c = at(x, y);
        r += c === '.' ? '.' : at(x - 1, y) === '.' || at(x + 1, y) === '.' || at(x, y + 1) === '.' || at(x, y - 1) === '.' ? 'o' : c;
      }
      rows.push(r);
    }
    return { rows, flames };
  }
  ART.drone = { rows: ['gbllwbo', 'odbbbo.', 'ogbo...', '.oo....'], flames: [[0, 5]] };
  ART.miner = { rows: ['ogcccbllwo..', 'ogcccbbwwoo.', '.odccbbbo.go', '..ooooooo.go', '.........go.'], flames: [[0, 5], [1, 3]] };
  ART.barge = shape(27, 10, (x, y) => {
    const d = Math.hypot((x - 13) / 13.5, y / 9.2);
    if (d > 1) return x < 4 && y < 4 ? 'g' : '.';
    if (d > 0.82) return 'l';
    if (d > 0.7) return 'd';
    const r = Math.hypot(x - 14, y);
    return r < 2.6 ? 'w' : r < 3.8 ? 'g' : r < 5 ? 'd' : Math.abs(Math.atan2(y, x - 14) * 4 % 1.57) < 0.35 ? 'd' : 'b';
  }, [[1, 5], [3, 4]]);
  ART.superd = shape(50, 16, (x, y) => {
    const hull = x < 6 ? 7 : x < 26 ? 7 + (x - 6) * 0.4 : x < 34 ? 15 - (x - 26) * 1.1 : 6.2 - (x - 34) * 0.36;
    if (y > hull) return '.';
    if (x < 4) return y % 4 < 3 ? 'g' : 'd';
    if (x > 26 && x < 33 && y < 3) return 'w';
    if (x > 10 && x < 22 && y > 5 && y < 8) return x % 3 ? 'd' : 'l';
    if (y < 1.5 || (x > 8 && Math.abs(y - hull * 0.62) < 0.9)) return 'l';
    return (x * 7 + y * 3) % 11 === 0 || y > hull - 1.8 ? 'd' : 'b';
  }, [[0, 9], [1, 8], [4, 7], [5, 7]]);
  // a fortress with a forked cannon
  ART.pdest = shape(70, 22, (x, y) => {
    if (x >= 40) {
      if (y > 5 && y < 12 - (x - 40) * 0.09) return (x % 6 < 2 ? 'r' : y < 7.5 ? 'l' : 'b');
      return '.';
    }
    const hull = x < 8 ? 10 + x * 0.6 : x < 26 ? 15 + (x - 8) * 0.34 : 21 - (x - 26) * 0.62;
    if (y > hull) return '.';
    const r = Math.hypot(x - 26, y);
    if (r < 3.4) return 'y';
    if (r < 6) return 'r';
    if (r < 8) return 'd';
    if (x < 5) return y % 5 < 3 ? 'g' : 'd';
    if (y > hull - 2.4) return 'd';
    if ((x + y * 2) % 9 === 0) return 'd';
    return y < 2 || (x + 40 - y) % 13 === 0 ? 'l' : 'b';
  }, [[0, 10], [1, 10], [5, 8], [6, 8], [9, 6]]);
  ART.sat = { rows: ['.......ogwgo.......', 'oooooo.ogbgo.oooooo', 'ollllo.obybo.ollllo', 'oddddoooobooooddddo', '.......ooo.........'.slice(0, 19)], flames: [] };
// the two bombs: a slim dart and a fat, finned monster
  ART.atomic = { rows: ['gdbwwwwwwdyyyo', 'odbbbbbbbdyyo.', 'dboooooooooo..', 'doo...........'], flames: [[0, 8], [1, 5]] };
  ART.hydrogen = shape(30, 9, (x, y) => {
    if (x < 7 && y > 4.4) return y < 8.6 - x * 0.5 ? (y > 7 ? 'r' : 'b') : '.';
    const r = x < 3 ? 3.6 : x < 20 ? 5.4 : 5.4 * Math.sqrt(Math.max(0, 1 - ((x - 20) / 10) ** 2));
    if (y > r) return '.';
    if (x < 3) return 'g';
    if (x > 21) return y < 1.6 ? 'y' : 'r';
    if (x === 20 || x === 21 || x === 9 || x === 10) return (x + Math.round(y)) % 4 < 2 ? 'y' : 'd';
    return y < 2 ? 'w' : y < 4 ? 'b' : 'd';
  }, [[0, 10], [1, 10], [2, 8], [3, 6]]);

  // Honeycomb for shield domes, tinted by the owner's colour.
  const combs = {};
  function comb(ctx, color) {
    if (combs[color]) return combs[color];
    const c = document.createElement('canvas'), a = 7, w = a * 3, h = Math.round(a * Math.sqrt(3)), x = c.getContext('2d');
    c.width = w * 2; c.height = h * 2;
    x.scale(2, 2);
    x.strokeStyle = color; x.lineWidth = 1;
    x.beginPath();
    for (const [px, py] of [[a, h / 2], [a * 2.5, 0], [a * 2.5, h], [-a / 2, 0], [-a / 2, h]]) {
      for (let i = 0; i <= 6; i++) { const q = i * Math.PI / 3; x[i ? 'lineTo' : 'moveTo'](px + Math.cos(q) * a, py + Math.sin(q) * a); }
    }
    x.stroke();
    return (combs[color] = ctx.createPattern(c, 'repeat'));
  }

  // Glowing fractures for a world that was hit by the planet destroyer.
  const broken = {};
  function fractures(w) {
    if (broken[w.key]) return broken[w.key];
    const f = UG.artScale(w.r), S = w.D * f, c = document.createElement('canvas'), x = c.getContext('2d'), rng = new UG.RNG(w.id * 91 + 7), dots = [];
    c.width = c.height = S;
    const walk = (px, py, a, len, fat) => {
      for (let i = 0; i < len; i++) {
        a += (rng.next() - 0.5) * 0.9;
        px += Math.cos(a) * 2; py += Math.sin(a) * 2;
        dots.push([px, py, Math.max(1, fat * (1 - i / len * 0.7))]);
        if (fat > 1.4 && rng.next() < 0.03) walk(px, py, a + (rng.next() < 0.5 ? 1 : -1) * 0.9, len * 0.35, fat * 0.6);
      }
    };
    const k = S / 200;
    for (let i = 0; i < 9; i++) walk(S / 2 + (rng.next() - 0.5) * S * 0.2, S / 2 + (rng.next() - 0.5) * S * 0.2, i * 0.7 + rng.next() * 0.5, S * 0.3, 2.6 * k);
    for (const [grow, col] of [[2.6 * k, '#1a0d0c'], [1.1 * k, '#b8360f'], [0.2, '#ff8a1e'], [-0.9 * k, '#ffe39a']]) {
      x.fillStyle = col;
      for (const [px, py, q] of dots) { const s = Math.round(q + grow); if (s > 0) x.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s); }
    }
    x.globalCompositeOperation = 'destination-in';
    x.beginPath(); x.arc(S / 2, S / 2, (w.r + 0.3) * f, 0, 7); x.fill();
    return (broken[w.key] = c);
  }

  Object.assign(UG.Renderer.prototype, {
    // Over the land but under the buildings.
    drawDomes(ox, oy, z, W, H, now) {
      const ctx = this.ctx, g = this.game;
      for (const [w, at] of g.cracks) {
        const wd = g.sys.worlds[w], x = ox + wd.cx * z, y = oy + wd.cy * z, rr = (wd.r + 0.5) * z, left = 1 - (g.tick - at) / 3000;
        if (x + rr * 1.4 < 0 || y + rr * 1.4 < 0 || x - rr * 1.4 > W || y - rr * 1.4 > H || left <= 0) continue;
        ctx.globalAlpha = Math.min(1, left * 1.6) * (0.85 + 0.15 * Math.sin(now / 260));
        this.crisp(z / UG.artScale(wd.r));
        ctx.drawImage(fractures(wd), x - rr, y - rr, rr * 2, rr * 2);
        // pieces of crust still drift around it
        ctx.globalAlpha = Math.min(1, left * 2);
        for (let i = 0; i < 34; i++) {
          const a = rnd(i, 1) * 6.28 + now * 2e-5 * (0.5 + rnd(i, 5)), d = rr * (1.04 + rnd(i, 2) * 0.28), s = rr * (0.02 + rnd(i, 3) * 0.05);
          if (s > 1.5) ctx.drawImage(this.art.rocks, (i % 8) * 24, 0, 24, 24, x + Math.cos(a) * d - s, y + Math.sin(a) * d - s, s * 2, s * 2);
        }
        ctx.globalAlpha = 1;
      }
      if (z < 0.5) return;
      for (const s of g.structs) {
        if (s.dead || s.key !== 'shield' || !s.level) continue;
        const r = UG.shieldRange(s.level) * z, x = ox + s.x * z, y = oy + s.y * z;
        if (x + r < 0 || y + r < 0 || x - r > W || y - r > H) continue;
        const p = g.players[s.owner], wd = g.sys.worlds[s.w], hit = s.flash && g.tick - s.flash < 8;
        ctx.save();
        // the dome never reaches past its own world
        ctx.beginPath(); ctx.arc(ox + wd.cx * z, oy + wd.cy * z, (wd.r + 1) * z, 0, 7); ctx.clip();
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
        ctx.fillStyle = UG.rgbStr(p.rgb.map(v => Math.round(v * 0.5 + 128)), hit ? 0.4 : 0.1);
        ctx.fill();
        const pat = comb(ctx, '#e8f4ff'), k = Math.max(0.35, z * 0.32);
        pat.setTransform(new DOMMatrix([k, 0, 0, k, x, y]));
        ctx.globalAlpha = hit ? 0.95 : 0.3 + 0.07 * Math.sin(now / 600);
        ctx.fillStyle = pat; ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(225,242,255,0.75)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
      }
      ctx.lineWidth = 1;
    },

    drawArms(ox, oy, z, W, H, now) {
      const ctx = this.ctx, g = this.game, me = g.human, fr = (now / 110 | 0) % 2;
      const seen = (x, y, m) => x > -m && y > -m && x < W + m && y < H + m;
      // Dyson spheres: a turning belt of panels around the sun
      for (const s of g.dysons) {
        if (s.dead || !s.ring) continue;
        const p = g.players[s.owner], R = s.ring * z, n = 26, done = s.busy ? n * (1 - s.busy / s.busyMax) : n;
        if (ox + R < -40 || oy + R < -40 || ox - R > W + 40 || oy - R > H + 40) continue;
        ctx.strokeStyle = UG.rgbStr(p.rgb, 0.45); ctx.lineWidth = Math.max(1, z * 0.8);
        ctx.beginPath(); ctx.arc(ox, oy, R, 0, 7); ctx.stroke();
        for (let i = 0; i < done; i++) {
          const a = s.a + i / n * Math.PI * 2, w = Math.max(2, 9 * z), h = Math.max(2, 15 * z);
          ctx.save(); ctx.translate(ox + Math.cos(a) * R, oy + Math.sin(a) * R); ctx.rotate(a);
          ctx.fillStyle = '#0b0c14'; ctx.fillRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2);
          ctx.fillStyle = UG.rgbStr(p.rgb.map(v => Math.round(v * 0.6 + 20))); ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.fillStyle = 'rgba(255,226,140,0.85)'; ctx.fillRect(-w / 2, -h / 2, Math.max(1, w * 0.35), h);
          ctx.restore();
        }
        const x = ox + s.x * z, y = oy + s.y * z;
        if (z > 0.4) { this.circle(x, y, 7 * z, '#0b0c14', 2, null, p.color); if (s.hull < s.max) this.hullBar(x, y + 11 * z, 34 * Math.max(0.6, z * 0.5), s.hull / s.max); }
      }
      // orbital lasers
      for (const s of g.sats) {
        if (s.dead) continue;
        const x = ox + s.x * z, y = oy + s.y * z, p = g.players[s.owner];
        if (!seen(x, y, 40)) continue;
        if (s.owner === me || z > 1) { const w = g.sys.worlds[s.w]; ctx.strokeStyle = UG.rgbStr(p.rgb, 0.22); ctx.beginPath(); ctx.arc(ox + w.cx * z, oy + w.cy * z, (w.r + 17) * z, 0, 7); ctx.stroke(); }
        ctx.globalAlpha = s.busy ? 0.45 : 1;
        this.place(sprite('sat', p.color, 0), x, y, s.a + Math.PI / 2, UG.clamp(z * 0.7, 0.8, 2.6));
        ctx.globalAlpha = 1;
        if (!s.busy && s.owner === me && g.tick >= (s.ready || 0)) this.circle(x, y, 4 + Math.sin(now / 200) * 1.5, 'rgba(200,130,255,0.9)', 2);
      }
      // asteroids that can be mined; golden ones twinkle
      this.crisp(1);
      for (const o of g.rocks) {
        if (o.gone) continue;
        const [ax, ay] = this.at(o), x = ox + ax * z, y = oy + ay * z, s = o.size * z;
        if (!seen(x, y, 30)) continue;
        if (s < 4) { ctx.fillStyle = o.gold ? '#ffd45e' : '#d6c8b2'; ctx.fillRect(x - 1, y - 1, 3, 3); } else this.rock(o.k, o.gold, x, y, s, o.id + now * (o.out ? 0.0006 : 0.00025));
        if (o.gold && Math.random() < this.dt / 260) this.emit(ax + (Math.random() - 0.5) * o.size, ay + (Math.random() - 0.5) * o.size, { life: 450, s: 0.7, min: 2, c: '#fff0a8', glow: true });
        if (o.out && z > 0.4 && Math.random() < this.dt / 90) this.emit(ax, ay, { vx: -o.vx * 0.002, vy: -o.vy * 0.002, life: 1500, s: o.size * 0.25, c: '#9db4d8', a: 0.4 });
      }
      // miners fly out to a rock, cut it loose and tow it home
      for (const m of g.miners) {
        if (m.dead) continue;
        const [ax, ay] = this.at(m), x = ox + ax * z, y = oy + ay * z, p = g.players[m.owner], mine = m.owner === me, o = m.rock, a = this.turn(m, m.a), k = UG.clamp(z * 0.66, mine ? 1 : 0.7, 2.3);
        if (mine && z > 0.22) { ctx.strokeStyle = UG.rgbStr(p.rgb, 0.35); ctx.setLineDash([3, 7]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ox + m.tx * z, oy + m.ty * z); ctx.stroke(); ctx.setLineDash([]); }
        if (!seen(x, y, 60)) continue;
        if (z < 0.3 && !mine) { ctx.fillStyle = p.color; ctx.fillRect(x - 1, y - 1, 2, 2); continue; }
        if (m.wait) {
          const [rx, ry] = this.at(o), X = ox + rx * z, Y = oy + ry * z, f = 0.6 + 0.4 * Math.sin(now / 40);
          ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(90,235,255,${0.4 * f})`; ctx.lineWidth = 6 * Math.max(0.7, z * 0.4); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X, Y); ctx.stroke();
          ctx.strokeStyle = '#eaffff'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.lineCap = 'butt'; ctx.lineWidth = 1;
          if (Math.random() < 0.6) this.burst(rx, ry, 2, { v: 0.03, life: 420, s: 0.9, c: ['#bff6ff', '#ffd27a', '#b3a594'], glow: true });
        }
        if (m.back) {
          // the rock swings along behind on its cable
          const gap = o.size * 0.5 + 9, gx = ax - Math.cos(a) * gap, gy = ay - Math.sin(a) * gap;
          m.lx = m.lx == null ? o.x : m.lx + (gx - m.lx) * Math.min(1, this.dt / 110); m.ly = m.ly == null ? o.y : m.ly + (gy - m.ly) * Math.min(1, this.dt / 110);
          const slack = Math.hypot(m.lx - ax, m.ly - ay) / (gap * 1.35);
          if (slack > 1) { m.lx = ax + (m.lx - ax) / slack; m.ly = ay + (m.ly - ay) / slack; }
          const X = ox + m.lx * z, Y = oy + m.ly * z;
          ctx.strokeStyle = 'rgba(190,240,255,0.75)'; ctx.lineWidth = Math.max(1, z * 0.4); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X, Y); ctx.stroke(); ctx.lineWidth = 1;
          this.crisp(1);
          this.rock(o.k, o.gold, X, Y, Math.max(mine ? 8 : 5, o.size * z), o.id + now * 0.0004);
        }
        this.trail(m, ax, ay, 3 * k, '#ffa04a', z, now, 9);
        this.place(sprite('miner', p.color, fr), x, y, a, k);
      }
      for (const d of g.doom) this.drawDoom(d, ox, oy, z, W, H, now, fr);
      for (const h of g.holes) this.drawHole(h, ox, oy, z, now);
      // beams fade within half a second
      for (const b of g.beams) {
        if (b.at == null) b.at = now;
        const f = (now - b.at) / (b.flare ? 620 : 460);
        if (f > 1) continue;
        const x0 = ox + b.x * z, y0 = oy + b.y * z, x1 = ox + b.tx * z, y1 = oy + b.ty * z, k = Math.max(0.7, Math.min(2, z * 0.5));
        ctx.lineCap = 'round';
        ctx.globalAlpha = 1 - f * f;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        ctx.strokeStyle = b.c; ctx.globalAlpha *= 0.35; ctx.lineWidth = b.w * 2.6 * k; ctx.stroke();
        ctx.globalAlpha = 1 - f * f; ctx.lineWidth = b.w * k; ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, b.w * 0.35 * k); ctx.stroke();
        this.circle(x1, y1, (4 + f * 10) * Math.max(1, z * 0.7), b.c, 2, null, `rgba(255,255,255,${0.6 * (1 - f)})`);
        ctx.globalAlpha = 1; ctx.lineCap = 'butt';
      }
      ctx.lineWidth = 1;
    },
    hullBar(x, y, w, f) {
      const ctx = this.ctx;
      ctx.fillStyle = '#07080e'; ctx.fillRect(x - w / 2 - 1, y, w + 2, 5);
      ctx.fillStyle = f > 0.5 ? '#5ee08a' : f > 0.25 ? '#ffb02e' : '#ff5d5d'; ctx.fillRect(x - w / 2, y + 1, w * f, 3);
    },

    drawDoom(d, ox, oy, z, W, H, now, fr) {
      if (d.dead) return;
      const ctx = this.ctx, g = this.game, p = g.players[d.owner], wd = g.sys.worlds[d.w], [ax, ay] = this.at(d), x = ox + ax * z, y = oy + ay * z, wx = ox + wd.cx * z, wy = oy + wd.cy * z, k = UG.clamp(z * 1.25, 0.9, 5);
      const pulse = 0.5 + 0.5 * Math.sin(now / 140), tip = [x + Math.cos(d.a) * 34 * k, y + Math.sin(d.a) * 34 * k];
      if (d.state !== 'fire') this.circle(wx, wy, (wd.r + 7) * z + 4, `rgba(255,70,60,${0.35 + 0.6 * pulse})`, 3, [12, 8]);
      if (d.state === 'fire' && g.tick - d.t0 < 62) {
        const w = (wd.r * 0.32) * z * (0.85 + 0.15 * Math.sin(now / 30));
        ctx.lineCap = 'round';
        for (const [c, q] of [['rgba(255,60,40,0.35)', 1.7], ['#ff4a30', 1], ['#ffd0a0', 0.55], ['#ffffff', 0.28]]) { ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, w * q); ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(wx, wy); ctx.stroke(); }
        ctx.lineCap = 'butt'; ctx.lineWidth = 1;
        this.circle(wx, wy, w * 1.3, 'rgba(255,220,180,0.9)', 2, null, 'rgba(255,240,220,0.7)');
      }
      this.place(sprite('pdest', p.color, fr), x, y, d.a, k);
      if (d.state === 'charge') {
        const f = Math.min(1, (g.tick - d.t0) / 120), q = 14 * k * f;
        this.circle(tip[0], tip[1], q * (1.2 + 0.2 * pulse), 'rgba(255,80,50,0.8)', 2, null, 'rgba(255,60,40,0.35)');
        this.circle(tip[0], tip[1], q * 0.6, '#ffd9b0', 1, null, '#fff3e0');
        for (let i = 0; i < 14; i++) { const a = rnd(i, 3) * 6.28, t = (now / 700 + rnd(i, 4)) % 1, r = (1 - t) * 34 * k; ctx.fillStyle = '#ff9a6a'; ctx.fillRect(tip[0] + Math.cos(a) * r, tip[1] + Math.sin(a) * r, 2, 2); }
      }
      if (d.hull < d.max) this.hullBar(x, y + 26 * k, 70 * k, d.hull / d.max);
    },

    // A dark core, a thin ring of bent light and matter spiralling in, all on a coarse grid.
    drawHole(h, ox, oy, z, now) {
      this.holeDust(h);
      const ctx = this.ctx, x = ox + h.x * z, y = oy + h.y * z, R = h.r * z;
      if (R < 2 || x < -R * 3 || y < -R * 3 || x > this.cv.width + R * 3 || y > this.cv.height + R * 3) return;
      const q = Math.max(2, Math.min(7, R / 18));
      const gl = ctx.createRadialGradient(x, y, R * 0.4, x, y, R * 1.9);
      gl.addColorStop(0, 'rgba(150,80,255,0.65)'); gl.addColorStop(0.5, 'rgba(110,40,220,0.25)'); gl.addColorStop(1, 'rgba(80,20,180,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, R * 1.9, 0, 7); ctx.fill();
      for (let i = 0; i < 260; i++) {
        const t = (now / (1500 + rnd(i, 2) * 1500) + rnd(i, 1)) % 1, d = R * (0.62 + (1 - t) * (1 - t) * 1.25), a = rnd(i, 3) * 6.28 + t * 7 + now / 900;
        ctx.fillStyle = t > 0.8 ? '#fff4ff' : t > 0.55 ? '#e0a8ff' : t > 0.3 ? '#a45cff' : '#5a2bb0';
        ctx.globalAlpha = 0.35 + t * 0.65;
        const s = q * (0.8 + rnd(i, 5) * 0.9);
        ctx.fillRect(Math.round((x + Math.cos(a) * d) / q) * q, Math.round((y + Math.sin(a) * d * 0.94) / q) * q, s, s);
      }
      ctx.globalAlpha = 1;
      this.circle(x, y, R * 0.62, '#f6e6ff', Math.max(2, R * 0.05), null, '#020104');
    },

    // Aiming help for the new tools. Returns true when it drew one.
    drawArmTool(o, ox, oy, z, now) {
      const g = this.game, ctx = this.ctx, h = g.players[g.human], pulse = 0.6 + 0.4 * Math.sin(now / 150);
      const x = ox + o.x * z, y = oy + o.y * z;
      const over = () => (o.type === 'doom' && o.lock >= 0 ? g.sys.worlds[o.lock] : null) || g.sys.worlds.find(w => Math.hypot(w.cx - o.x, w.cy - o.y) <= w.r + 3);
      if (o.type === 'gun') {
        const gun = g.gunOf(h, o.key), far = gun && Math.hypot(gun.x - o.x, gun.y - o.y) > UG.LASER[o.key].range, c = far ? '150,150,160' : o.key === 'laser' ? '255,80,70' : '200,130,255';
        if (gun) {
          ctx.strokeStyle = `rgba(${c},0.5)`; ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.moveTo(ox + gun.x * z, oy + gun.y * z); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
          if (o.key === 'laser') this.circle(ox + gun.x * z, oy + gun.y * z, UG.LASER.laser.range * z, 'rgba(255,90,80,0.35)', 2, [10, 8]);
        }
        this.circle(x, y, (o.key === 'laser' ? 15 : 10) * z, `rgba(${c},${pulse})`, 2.5, null, `rgba(${c},0.15)`);
        return true;
      }
      if (o.type === 'orbit' || o.type === 'doom' || o.type === 'claim') {
        const w = over(), ok = w && (o.type !== 'orbit' || h.pw[w.id]), c = o.type === 'doom' ? '255,70,60' : ok ? '110,235,160' : '255,90,90';
        if (w) this.circle(ox + w.cx * z, oy + w.cy * z, (w.r + (o.type === 'doom' ? 7 : 17)) * z + 3, `rgba(${c},${pulse})`, 4, o.type === 'doom' ? [14, 8] : null, o.type === 'doom' ? 'rgba(255,50,40,0.14)' : null);
        this.circle(x, y, 9, '#fff', 2);
        return true;
      }
      if (o.type === 'sun') {
        this.circle(ox, oy, (UG.SUN_R + 34) * z, `rgba(255,205,90,${pulse})`, 4, [14, 8]);
        return true;
      }
      return false;
    }
  });
})(window.UG);
