'use strict';
// Draws what stands on the worlds and flies between them: buildings, lanes, ships, missiles. Extends Renderer.
(function (UG) {
  const FONT = 'Rubik, "Segoe UI", Tahoma, sans-serif';

  // ---------- pixel ships ----------
  // Noses point right. Each list is the lower half, middle row first; the upper half is its mirror.
  // o outline, b hull, l light, d dark, w glass, g metal, c cargo, r red. flames: [row, length]
  const ART = {
    starship: { rows: [
      '..ggbbbbbllwwwlbbbbo',
      '..gddbbbbllwwwlbbo..',
      '..odbbbbbbbbbboo....',
      '...oddbbbboo........',
      '....oddbbo..........',
      '...oddbbo...........',
      '..ogddbboooooo......',
      '..ogddddllllllo.....',
      '...oooooooooo.......'], flames: [[0, 7], [6, 4], [7, 4]] },
    destroyer: { rows: [
      'ggddbbbbbbbllllbbbbbbbbbbbbbbo',
      'ggddbbdbbbllwwwllbbbdbbbbbboo.',
      '.oddbbdbbbllwwwllbbbdbbbboo...',
      '.oddbbbbbbbllllbbbbbbbboo.....',
      'ggddbbbdddbbbbbbbbbboo........',
      'ggddbbbdgdbbbbbbboo...........',
      '.oddbbbdddbbbboo..............',
      '..oddbbbbbooo.................',
      '...ooooooo....................'], flames: [[0, 9], [1, 8], [4, 7], [5, 6]] },
    trader: { rows: [
      'ogbcccbcccbllwo',
      'ogbcccbcccblwwo',
      '.obcccbcccbboo.',
      '..oooooooooo...'], flames: [[0, 4], [1, 3]] },
    atomic: { rows: ['dbbwwwwwwrro', 'obwwwwwwrro.', 'doooooooo...', 'oo..........'], flames: [[0, 7], [1, 4]] },
    hydrogen: { rows: ['dbbwwwyywwwwrrro', 'dbbwwwyywwwwrrro', 'obwwwwyywwwrrro.', 'ddoooooooooooo..', 'doo.............', 'oo..............'], flames: [[0, 10], [1, 8], [2, 4]] }
  };
  UG.SHIP_ART = ART;
  const MISSILES = ['atomic', 'hydrogen', 'blackhole'];
  const cache = {};
  UG.shipSprite = sprite;
  function sprite(key, color, frame) {
    const id = key + color + frame;
    if (cache[id]) return cache[id];
    const a = ART[key], n = a.rows.length, L = a.rows[0].length, F = 10, c = document.createElement('canvas'), x = c.getContext('2d'), c0 = UG.hexToRgb(color);
    c.width = L + F; c.height = n * 2 - 1;
    const tone = (k, w) => UG.rgbStr(c0.map(v => Math.round(Math.min(255, v * k + 255 * w))));
    const missile = MISSILES.includes(key);
    const col = { o: '#0b0c14', b: missile ? '#8a93a8' : tone(0.85, 0), l: tone(0.75, 0.32), d: missile ? '#4a5266' : tone(0.48, 0), w: missile ? '#e9edf7' : '#c9f4ff', g: '#8d95ad', c: '#c79a56', r: '#e23b30', y: '#ffc94d', v: '#9a55ff' };
    a.rows.forEach((row, r) => {
      for (let i = 0; i < L; i++) {
        if (!col[row[i]]) continue;
        x.fillStyle = col[row[i]];
        // the upper half catches a little more light
        x.fillRect(i + F, n - 1 + r, 1, 1);
        if (r) x.fillRect(i + F, n - 1 - r, 1, 1);
      }
    });
    for (const [r, len] of a.flames) {
      const l = Math.max(2, len - (frame ? 2 : 0)), from = F + a.rows[r].search(/[^.]/);
      for (let i = 1; i <= l; i++) {
        x.fillStyle = i < l * 0.4 ? '#fff6c2' : i < l * 0.72 ? '#ffb02e' : '#ff5a1f';
        x.fillRect(from - i, n - 1 + r, 1, 1);
        if (r) x.fillRect(from - i, n - 1 - r, 1, 1);
      }
    }
    return (cache[id] = c);
  }
  // A tiny picture for panels.
  UG.shipIcon = (key, color) => sprite(key, color, 0).toDataURL();

  // ---------- building badges ----------
  const icons = {};
  const iconPath = k => icons[k] || (icons[k] = new Path2D(UG.ICON_PATHS[k]));
  function outline(x, key, s) {
    const c = s / 2, r = s * 0.46;
    x.beginPath();
    if (key === 'factory') {
      for (let i = 0; i < 36; i++) {
        const a = i / 36 * Math.PI * 2, q = r * (i % 4 < 2 ? 1 : 0.86);
        x.lineTo(c + Math.cos(a) * q, c + Math.sin(a) * q);
      }
    } else if (key === 'station' || key === 'miner') x.arc(c, c, r, 0, Math.PI * 2);
    else if (key === 'defense' || key === 'shield') {
      x.moveTo(c - r, c - r); x.lineTo(c + r, c - r); x.lineTo(c + r, c + r * 0.25);
      x.quadraticCurveTo(c + r * 0.8, c + r * 0.8, c, c + r * 1.08);
      x.quadraticCurveTo(c - r * 0.8, c + r * 0.8, c - r, c + r * 0.25);
    } else if (key === 'mdefense' || key === 'laser') for (let i = 0; i < 6; i++) x.lineTo(c + Math.cos(i * Math.PI / 3) * r * 1.06, c + Math.sin(i * Math.PI / 3) * r * 1.06);
    else if (key === 'silo') { x.moveTo(c, c - r * 1.1); x.lineTo(c + r, c - r * 0.35); x.lineTo(c + r, c + r); x.lineTo(c - r, c + r); x.lineTo(c - r, c - r * 0.35); }
    else {
      const q = r * 0.94, k = s * 0.13;
      x.moveTo(c - q + k, c - q); x.arcTo(c + q, c - q, c + q, c + q, k); x.arcTo(c + q, c + q, c - q, c + q, k); x.arcTo(c - q, c + q, c - q, c - q, k); x.arcTo(c - q, c - q, c + q, c - q, k);
    }
    x.closePath();
  }
  function badge(key, color, size, off) {
    const id = 'b' + key + color + size + (off ? 1 : 0);
    if (cache[id]) return cache[id];
    const c = document.createElement('canvas'), x = c.getContext('2d'), c0 = UG.hexToRgb(color), s = size * 2;
    c.width = c.height = s;
    outline(x, key, s);
    x.lineJoin = 'round';
    x.lineWidth = s * 0.1; x.strokeStyle = '#090a12'; x.stroke();
    x.fillStyle = off ? '#8b8f9c' : UG.rgbStr(c0.map(v => Math.round(v * 0.46 + 14)));
    x.fill();
    const g = x.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fill();
    const k = s * (key === 'defense' || key === 'shield' || key === 'silo' ? 0.54 : 0.6) / 512;
    x.translate(s / 2 - 256 * k, s / 2 - 256 * k + (key === 'silo' ? s * 0.05 : key === 'defense' ? -s * 0.03 : 0));
    x.scale(k, k);
    x.fillStyle = off ? '#e2e4ea' : '#ffffff';
    x.fill(iconPath(key));
    return (cache[id] = c);
  }

  // Cheap repeatable noise for explosions.
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

  Object.assign(UG.Renderer.prototype, {
    place(im, x, y, a, k) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(im, -(im.width / 2 + 5) * k, -im.height / 2 * k, im.width * k, im.height * k);
      ctx.restore();
    },
    circle(x, y, r, color, width, dash, fill) {
      const ctx = this.ctx;
      ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (dash) ctx.setLineDash(dash);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
      if (dash) ctx.setLineDash([]);
      ctx.lineWidth = 1;
    },

    drawGround(ox, oy, z, W, H) {
      const ctx = this.ctx, g = this.game;
      const seen = (x, y, m) => x > -m && y > -m && x < W + m && y < H + m;
      if (z < 0.34) {
        for (const s of g.structs) {
          if (s.dead) continue;
          const x = ox + s.x * z, y = oy + s.y * z;
          if (!seen(x, y, 4)) continue;
          ctx.fillStyle = '#0b0c14'; ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
          ctx.fillStyle = g.players[s.owner].color; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
        return;
      }
      if (z > 0.7) {
        for (const p of g.players) {
          if (!p || !p.alive || !p.lanes.length) continue;
          const me = p.id === g.human;
          for (const [a, b] of p.lanes) {
            if (a.dead || b.dead) continue;
            const x0 = ox + a.x * z, y0 = oy + a.y * z, x1 = ox + b.x * z, y1 = oy + b.y * z;
            if (!seen((x0 + x1) / 2, (y0 + y1) / 2, 140 * z)) continue;
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1);
            ctx.lineWidth = Math.max(2.5, z * 1.3); ctx.strokeStyle = me ? 'rgba(244,240,250,0.92)' : 'rgba(235,235,245,0.5)'; ctx.stroke();
            ctx.setLineDash([Math.max(2, z), Math.max(2, z)]);
            ctx.lineWidth = Math.max(1, z * 0.5); ctx.strokeStyle = me ? 'rgba(70,48,92,0.9)' : 'rgba(40,42,60,0.55)'; ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        ctx.lineWidth = 1;
        const q = Math.max(4, z * 2.3);
        for (const c of g.convoys) {
          const [ax, ay] = this.at(c), x = ox + ax * z, y = oy + ay * z;
          if (c.dead || !seen(x, y, 10)) continue;
          const b = c.path[c.i + 1] || c.path[c.i], a = c.path[c.i], flat = Math.abs(y - (oy + a.y * z)) < 0.5 && Math.abs(b.x - a.x) > 1;
          const dx = flat ? Math.sign(b.x - a.x) : 0, dy = flat ? 0 : Math.sign(b.y - a.y);
          for (let i = 0; i < 3; i++) {
            ctx.fillStyle = '#14101f'; ctx.fillRect(x - dx * i * q * 1.1 - q / 2, y - dy * i * q * 1.1 - q / 2, q, q);
            ctx.fillStyle = i ? '#e8c987' : g.players[c.owner].color; ctx.fillRect(x - dx * i * q * 1.1 - q / 2 + 1, y - dy * i * q * 1.1 - q / 2 + 1, q - 2, q - 2);
          }
        }
      }
      const size = Math.round(UG.clamp(z * 12, 11, 34));
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
      for (const s of g.structs) {
        if (s.dead) continue;
        const x = ox + s.x * z, y = oy + s.y * z;
        if (!seen(x, y, 40)) continue;
        const p = g.players[s.owner], im = badge(s.key, p.color, size, !s.level);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(im, x - size / 2, y - size / 2, size, size);
        if (s.busy) {
          const f = 1 - s.busy / s.busyMax, w = size * 1.05, bh = Math.max(3, size * 0.16);
          ctx.fillStyle = '#07080e'; ctx.fillRect(x - w / 2 - 1, y + size * 0.52, w + 2, bh + 2);
          ctx.fillStyle = '#5ee08a'; ctx.fillRect(x - w / 2, y + size * 0.52 + 1, w * f, bh);
        }
        if (s.level > 1 && size >= 16) {
          ctx.font = `800 ${Math.round(size * 0.48)}px ${FONT}`;
          ctx.lineWidth = 3; ctx.strokeStyle = '#090a12'; ctx.strokeText(s.level, x, y - size * 0.56);
          ctx.fillStyle = '#fff'; ctx.fillText(s.level, x, y - size * 0.56);
        }
      }
      ctx.lineWidth = 1;
    },

    drawSky(ox, oy, z, W, H, now) {
      const ctx = this.ctx, g = this.game, fr = (now / 110 | 0) % 2, me = g.human;
      const seen = (x, y, m) => x > -m && y > -m && x < W + m && y < H + m;
      // trade ships, with a thin line to their port for the human's own
      for (const s of g.traders) {
        if (s.dead) continue;
        const [ax, ay] = this.at(s), x = ox + ax * z, y = oy + ay * z, mine = s.owner === me, tx = ox + s.to.x * z, ty = oy + s.to.y * z;
        if (mine && z > 0.25) { ctx.strokeStyle = UG.rgbStr(g.players[s.owner].rgb, 0.28); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); }
        if (!seen(x, y, 20)) continue;
        if (z < 0.5) { ctx.fillStyle = g.players[s.owner].color; ctx.fillRect(x - 1, y - 1, 2, 2); continue; }
        this.place(sprite('trader', g.players[s.owner].color, fr), x, y, Math.atan2(ty - y, tx - x), UG.clamp(z * 0.62, 0.7, 2.2));
      }
      // warships
      for (const s of g.fleet) {
        if (s.dead) continue;
        const [ax, ay] = this.at(s), x = ox + ax * z, y = oy + ay * z, mine = s.owner === me, sel = this.selected && this.selected.has(s.id);
        if (sel) {
          ctx.strokeStyle = 'rgba(110,225,255,0.5)'; ctx.setLineDash([5, 5]);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ox + s.px * z, oy + s.py * z); ctx.stroke(); ctx.setLineDash([]);
        }
        if (!seen(x, y, 60)) continue;
        const k = s.key === 'drone' ? UG.clamp(z * 0.6, 0.6, 2) : UG.clamp(z * 0.72, mine ? 1 : 0.55, 2.6), big = { destroyer: 17, barge: 15, superd: 26, drone: 5 }[s.key] || 12;
        this.place(sprite(s.key, g.players[s.owner].color, fr), x, y, s.a, k);
        if (sel) this.circle(x, y, big * k + 8, '#6ee1ff', 2);
        if (mine || s.hull < s.max) {
          const w = big * 1.9 * k;
          if (sel || s.hull < s.max) {
            ctx.fillStyle = '#07080e'; ctx.fillRect(x - w / 2 - 1, y + big * k + 3, w + 2, 5);
            ctx.fillStyle = s.hull > s.max * 0.5 ? '#5ee08a' : s.hull > s.max * 0.25 ? '#ffb02e' : '#ff5d5d'; ctx.fillRect(x - w / 2, y + big * k + 4, w * s.hull / s.max, 3);
          }
        }
      }
      // shots: a bright bolt that crosses in a fifth of a second
      for (const s of g.shots) {
        if (s.at == null) s.at = now;
        const f = (now - s.at) / 220;
        if (f > 1) continue;
        const x = ox + (s.x + (s.tx - s.x) * f) * z, y = oy + (s.y + (s.ty - s.y) * f) * z, a = Math.atan2(s.ty - s.y, s.tx - s.x), L = (s.big ? 16 : 10) * Math.max(1, z * 0.6);
        ctx.strokeStyle = s.c; ctx.lineWidth = s.big ? 5 : 3.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * L, y - Math.sin(a) * L); ctx.lineTo(x, y); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineCap = 'butt';
      }
      ctx.lineWidth = 1;
      // missiles with their burning trail and the circle they will wipe out
      for (const m of g.missiles) {
        if (m.dead) continue;
        const d = UG.NUKE[m.key], f = Math.min(1, m.d / m.len), mine = m.owner === me, danger = m.to === me;
        if (m.key !== 'meteor' ? mine || danger || z > 0.6 : danger) {
          const r = d.outer * z, pulse = 0.55 + 0.45 * Math.sin(now / 130), tx = ox + m.tx * z, ty = oy + m.ty * z;
          if (seen(tx, ty, r)) this.circle(tx, ty, Math.max(6, r), `rgba(255,80,70,${pulse})`, 2, [6, 5], 'rgba(255,60,50,0.10)');
        }
        for (let i = 1; i <= 16; i++) {
          const q = f - i * 5 / m.len;
          if (q < 0) break;
          const [px, py] = g.arcAt(m, q), s = Math.max(1.5, (m.key === 'atomic' ? 3 : 4.5) * Math.max(0.6, z * 0.5)) * (1 - i / 20);
          ctx.fillStyle = i < 4 ? '#ffe9a0' : i < 8 ? '#ff9a32' : `rgba(150,150,160,${0.6 - i * 0.03})`;
          ctx.fillRect(ox + px * z - s / 2, oy + py * z - s / 2, s, s);
        }
        const [ax, ay] = this.at(m), x = ox + ax * z, y = oy + ay * z;
        if (!seen(x, y, 40)) continue;
        if (m.key === 'meteor') {
          const s = UG.clamp(z * 11, 9, 46);
          ctx.save(); ctx.translate(x, y); ctx.rotate(now / 400 + m.id); this.crisp(1);
          ctx.drawImage(this.art.rocks, m.rock * 24, 0, 24, 24, -s / 2, -s / 2, s, s); ctx.restore();
        } else this.place(sprite(m.key, '#ffffff', fr), x, y, m.a, UG.clamp(z * 0.85, 1.1, 3));
      }
      this.drawArms(ox, oy, z, W, H, now);
      for (const b of g.booms) this.boom(b, ox, oy, z, now);
      // money earned
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if (z > 0.5) for (const f of g.floats) {
        if (f.at == null) f.at = now;
        const q = (now - f.at) / 1500;
        if (q > 1) continue;
        ctx.globalAlpha = 1 - q * q;
        ctx.font = `800 ${Math.round(UG.clamp(z * 5, 11, 20))}px ${FONT}`;
        ctx.lineWidth = 4; ctx.strokeStyle = '#1a1126'; ctx.fillStyle = '#fff3cf';
        const x = ox + f.x * z, y = oy + f.y * z - 14 - q * 22, s = '+' + UG.fmt(f.n);
        ctx.strokeText(s, x, y); ctx.fillText(s, x, y);
      }
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
    },

    // Flash, fireball, then puffs of smoke. Everything snaps to a coarse grid to stay pixelated.
    boom(b, ox, oy, z, now) {
      if (b.at == null) b.at = now;
      const ctx = this.ctx, f = (now - b.at) / (b.nuke ? 2600 : 700);
      if (f >= 1) return;
      const x = ox + b.x * z, y = oy + b.y * z, R = b.r * z, q = Math.max(2, Math.min(10, R / 14));
      if (x < -R * 2 || y < -R * 2 || x > this.cv.width + R * 2 || y > this.cv.height + R * 2) return;
      if (b.shield || b.warp) {
        const c = b.warp ? '190,140,255' : '190,235,255';
        this.circle(x, y, R * (0.5 + f * 2), `rgba(${c},${1 - f})`, 3, null, `rgba(${c},${0.35 * (1 - f)})`);
        return;
      }
      const n = b.nuke ? 70 : 22;
      for (let i = 0; i < n; i++) {
        const a = rnd(i, 1) * Math.PI * 2, far = Math.sqrt(rnd(i, 2)), grow = 1 - Math.pow(1 - Math.min(1, f * 2.6), 3), d = far * R * 1.05 * grow, age = f * 1.25 - far * 0.18 + rnd(i, 4) * 0.12;
        const s = R * (0.16 + rnd(i, 3) * 0.2) * (f < 0.2 ? f * 5 : 1 - (f - 0.2) * 0.8);
        if (age > 1 || s < 1) continue;
        ctx.globalAlpha = Math.max(0, Math.min(1, 1.5 * (1 - age)));
        ctx.fillStyle = age < 0.12 ? '#fffbe6' : age < 0.26 ? '#ffe07a' : age < 0.42 ? '#ff9a2e' : age < 0.58 ? '#d9481c' : age < 0.75 ? '#5b4a48' : '#34323c';
        const px = Math.round((x + Math.cos(a) * d - s / 2) / q) * q, py = Math.round((y + Math.sin(a) * d - s / 2 - (b.nuke ? f * R * 0.22 : 0)) / q) * q, w = Math.max(q, Math.round(s / q) * q);
        ctx.fillRect(px, py + q, w, Math.max(q, w - q * 2)); ctx.fillRect(px + q, py, Math.max(q, w - q * 2), w);
      }
      ctx.globalAlpha = 1;
      if (b.nuke && f < 0.16) this.circle(x, y, R * (0.5 + f * 4), 'rgba(255,255,255,0)', 1, null, `rgba(255,255,245,${0.85 * (1 - f / 0.16)})`);
      if (f < 0.5) this.circle(x, y, R * (0.4 + f * 2.2), `rgba(255,230,170,${0.8 * (1 - f * 2)})`, b.nuke ? 4 : 2);
    },

    // The tool in hand: a ghost building, a ship order or a missile target.
    drawTool(ox, oy, z, now) {
      const o = this.tool, g = this.game, ctx = this.ctx;
      if (this.ping && now - this.ping.at < 900) {
        const f = (now - this.ping.at) / 900, x = ox + this.ping.x * z, y = oy + this.ping.y * z;
        this.circle(x, y, 8 + f * 26, `rgba(110,225,255,${1 - f})`, 3);
        this.circle(x, y, 3, `rgba(110,225,255,${1 - f})`, 2);
      }
      const rangeOf = s => (s.key === 'defense' ? UG.DEFENSE_RANGE : s.key === 'mdefense' ? UG.samRange(Math.max(1, s.level)) : s.key === 'shield' ? UG.shieldRange(Math.max(1, s.level)) : 0);
      const h = g.players[g.human];
      if (!o || !h) {
        // show what the building under the mouse covers
        const s = this.hover >= 0 && g.phase === 'play' ? g.structs.find(q => !q.dead && Math.hypot(q.x - this.hoverX, q.y - this.hoverY) < 4) : null;
        if (s && rangeOf(s)) this.circle(ox + s.x * z, oy + s.y * z, rangeOf(s) * z, UG.rgbStr(g.players[s.owner].rgb, 0.9), 2);
        return;
      }
      if (o.x == null || this.drawArmTool(o, ox, oy, z, now)) return;
      const mx = ox + o.x * z, my = oy + o.y * z;
      if (o.type === 'build') {
        for (const s of h.own) if (s.key === o.key && rangeOf(s)) this.circle(ox + s.x * z, oy + s.y * z, rangeOf(s) * z, 'rgba(255,255,255,0.35)', 1.5, [5, 5]);
        const good = o.plan && !o.plan.why, at = good ? UG.tileXY(g.sys, o.plan.at) : [o.x, o.y], x = ox + at[0] * z, y = oy + at[1] * z, size = Math.round(UG.clamp(z * 12, 20, 34));
        const r = rangeOf({ key: o.key, level: o.plan && o.plan.up ? o.plan.up.level + 1 : 1 });
        if (r) this.circle(x, y, r * z, 'rgba(255,255,255,0.95)', 2.5, null, 'rgba(255,255,255,0.08)');
        ctx.globalAlpha = 0.85;
        ctx.drawImage(badge(o.key, good ? h.color : '#c03030', size, false), x - size / 2, y - size / 2, size, size);
        ctx.globalAlpha = 1;
        this.circle(x, y, size * 0.74, good ? '#5ee08a' : '#ff5d5d', 2.5);
      } else if (o.type === 'ship') {
        this.place(sprite(o.key, h.color, 0), mx, my, -0.6, UG.clamp(z * 0.72, 1.2, 2.6));
        this.circle(mx, my, 34, '#6ee1ff', 2, [6, 5]);
      } else if (o.type === 'nuke') {
        const d = UG.NUKE[o.key], [tx, ty] = o.lock >= 0 ? UG.tileXY(g.sys, o.lock) : [o.x, o.y], x = ox + tx * z, y = oy + ty * z, lock = o.lock >= 0, k = lock ? 0.6 + 0.4 * Math.sin(now / 110) : 0.9;
        this.circle(x, y, d.outer * z, `rgba(255,90,70,${k})`, 2.5, lock ? null : [7, 5], 'rgba(255,70,50,0.12)');
        this.circle(x, y, d.inner * z, `rgba(255,190,90,${k})`, 1.5, null, 'rgba(255,120,40,0.14)');
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.moveTo(x + a * 5, y + b * 5); ctx.lineTo(x + a * 13, y + b * 13); ctx.stroke(); }
        ctx.lineWidth = 1;
      }
    }
  });
})(window.UG);
