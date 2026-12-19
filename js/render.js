'use strict';
// Draws space, the sun, the worlds and their territories on one canvas.
(function (UG) {
  const FONT = 'Rubik, "Segoe UI", Tahoma, sans-serif';
  const packA = (r, g, b, a) => ((a << 24) | (b << 16) | (g << 8) | (r | 0)) >>> 0;
  const ART = {};

  // Loads every picture in img/. Resolves once all are ready.
  UG.loadArt = function () {
    const load = (k, src) => new Promise((ok, bad) => {
      const im = new Image();
      im.onload = () => { ART[k] = im; ok(); };
      im.onerror = () => bad(new Error('Missing picture: ' + src));
      im.src = src;
    });
    const list = UG.BODIES.map(b => load(b.key, `img/worlds/${b.key}.png`));
    for (const k of ['sun0', 'sun1', 'sun2', 'sun3', 'sun4', 'sun5', 'ring-back', 'ring-front', 'rocks']) list.push(load(k, `img/${k}.png`));
    if (document.fonts) list.push(document.fonts.load('800 20px Rubik').catch(() => null));
    return Promise.all(list).then(() => {
      // the rocks once more, dipped in gold
      const r = ART.rocks, c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = r.width; c.height = r.height;
      x.drawImage(r, 0, 0);
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(255,178,20,0.55)'; x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.35; x.drawImage(r, 0, 0);
      ART.gold = c;
    });
  };

  function makeBelt() {
    const rng = new UG.RNG(77), out = [];
    for (let i = 0; i < 620; i++) {
      out.push({ a: rng.next() * Math.PI * 2, r: 738 + (rng.next() + rng.next()) * 52, s: 2.5 + Math.pow(rng.next(), 3) * 10, k: rng.int(8), v: 0.6 + rng.next() * 0.8, w: (rng.next() - 0.5) * 0.0005 });
    }
    return out;
  }

  // The dropship, nose to the right. o outline, b hull, l light, d dark, w glass, g metal
  const SHIP = [
    '.oooo...........',
    '.oggdoo.........',
    '..odbbboo.......',
    '.oodbllbboo.....',
    'ogddbblllbbboo..',
    'oggdbbbllwwwbboo',
    'oggdbbbbbwwwbbbo',
    'ogddbbbbbbbbbbo.',
    '.ooddbbbbbboo...',
    '..oddbbboo......',
    '.oggdoo.........',
    '.oooo...........'
  ];
  const shipCache = {};
  function shipSprite(color, frame) {
    const key = color + frame;
    if (shipCache[key]) return shipCache[key];
    const c = document.createElement('canvas'), x = c.getContext('2d'), c0 = UG.hexToRgb(color), F = 7;
    c.width = SHIP[0].length + F; c.height = SHIP.length;
    const tone = (k, w) => UG.rgbStr(c0.map(v => Math.round(Math.min(255, v * k + 255 * w))));
    const col = { o: '#0b0c14', b: tone(0.85, 0), l: tone(0.75, 0.3), d: tone(0.5, 0), w: '#c9f4ff', g: '#8d95ad' };
    SHIP.forEach((row, y) => { for (let i = 0; i < row.length; i++) if (col[row[i]]) { x.fillStyle = col[row[i]]; x.fillRect(i + F, y, 1, 1); } });
    for (const [y, len] of [[1, 3], [5, 6], [6, 6], [10, 3]]) {
      const n = len - (frame ? 1 : 0) * (y > 4 && y < 7 ? 2 : 1), at = F + (y === 1 || y === 10 ? 1 : 0);
      for (let i = 1; i <= n; i++) { x.fillStyle = i < n * 0.4 ? '#fff6c2' : i < n * 0.75 ? '#ffb02e' : '#ff5a1f'; x.fillRect(at - i, y, 1, 1); }
    }
    return (shipCache[key] = c);
  }

  const GLOW = { earth: '110,190,255', venus: '255,225,160', titan: '255,185,90', uranus: '170,245,255', neptune: '90,150,255', mars: '255,140,90' };
  const crown = new Path2D(UG.ICON_PATHS.crown);

  class Renderer {
    constructor(cv) {
      this.cv = cv;
      this.ctx = cv.getContext('2d');
      this.cam = { x: 0, y: 0, z: 0.1 };
      this.game = null;
      this.belt = makeBelt();
      this.art = ART;
      this.hover = -1;
      this.hoverX = this.hoverY = 0;
      this.marker = -1;
      this.selected = new Set();
      this.tool = null;
      this.ping = null;
      this.alpha = 1;
      this.labels = true;
      this.swords = new Path2D(UG.ICON_PATHS.attack);
      this.initFx();
      this.resize();
    }
    resize() {
      this.cv.width = window.innerWidth;
      this.cv.height = window.innerHeight;
      const s = document.createElement('canvas');
      s.width = this.cv.width; s.height = this.cv.height;
      const c = s.getContext('2d'), rng = new UG.RNG(5);
      c.fillStyle = '#05060c';
      c.fillRect(0, 0, s.width, s.height);
      const tint = ['255,255,255', '200,215,255', '255,232,205'];
      for (let i = 0; i < (s.width * s.height) / 1500; i++) {
        const x = rng.int(s.width), y = rng.int(s.height), a = 0.15 + Math.pow(rng.next(), 3) * 0.8, t = rng.pick(tint);
        c.fillStyle = `rgba(${t},${a})`;
        c.fillRect(x, y, 1, 1);
        if (rng.next() < 0.035) {
          c.fillRect(x, y, 2, 2);
          c.fillStyle = `rgba(${t},${a * 0.45})`;
          c.fillRect(x - 2, y, 6, 2); c.fillRect(x, y - 2, 2, 6);
        }
      }
      this.stars = s;
    }

    // Each world has a finished picture, a territory layer with one pixel per tile, and the two combined.
    setGame(g) {
      this.game = g;
      this.initFx();
      this.fresh = false;
      const S = g.sys;
      this.wc = S.worlds.map(w => {
        const f = UG.artScale(w.r), land = document.createElement('canvas'), out = document.createElement('canvas');
        land.width = land.height = w.D;
        out.width = out.height = w.D * f;
        const lx = land.getContext('2d'), img = lx.createImageData(w.D, w.D);
        return { f, land, lx, img, px: new Uint32Array(img.data.buffer), c: out, ctx: out.getContext('2d'), dirty: true };
      });
      for (const w of S.worlds) {
        const wc = this.wc[w.id];
        for (let i = 0; i < w.D * w.D; i++) if (S.solid[w.base + i]) wc.px[i] = this.colorOf(w.base + i);
      }
      g.dirty.length = 0;
    }
    prepPlayer(p) {
      const c = p.rgb, raider = p.kind === 'raider';
      const up = (k, w) => c.map(v => Math.round(Math.min(255, v * k + 255 * w)));
      p.fill = raider ? c.map((v, i) => Math.round(v * 0.45 + [214, 205, 192][i] * 0.55)) : c;
      p.fillA = raider ? 105 : 140;
      p.edge = raider ? [186, 178, 166] : up(0.86, 0.1);
      p.ink = raider ? 'rgba(228,221,208,0.92)' : UG.rgbStr(up(0.7, 0.28));
    }
    colorOf(t) {
      const g = this.game, S = g.sys, o = g.owner[t];
      if (!o) {
        // irradiated ground glows in patches
        if (!g.fallout[t]) return 0;
        let k = Math.imul(t ^ (t >>> 7), 0x9E3779B1);
        k = Math.imul(k ^ (k >>> 15), 0x85EBCA6B) >>> 27;
        return k < 9 ? packA(16, 30, 18, 165) : k < 20 ? packA(38, 84, 30, 150) : k < 29 ? packA(74, 168, 44, 150) : packA(176, 255, 96, 215);
      }
      const p = g.players[o];
      if (!p.edge) this.prepPlayer(p);
      for (let k = 0; k < 4; k++) {
        const nb = S.nbr[t * 4 + k];
        if (nb >= 0 && g.owner[nb] !== o) return packA(p.edge[0], p.edge[1], p.edge[2], 245);
      }
      return packA(p.fill[0], p.fill[1], p.fill[2], p.fillA);
    }
    flush() {
      const g = this.game;
      if (!g || !g.dirty.length) return;
      const S = g.sys, d = g.dirty;
      for (let i = 0; i < d.length; i++) {
        const t = d[i], now = this.last;
        this.paint(t);
        if (g.owner[t] && g.phase === 'play') this.flashTile(t, now);
        for (let k = 0; k < 4; k++) { const nb = S.nbr[t * 4 + k]; if (nb >= 0) this.paint(nb); }
      }
      d.length = 0;
    }
    paint(t) {
      const S = this.game.sys, w = S.worlds[S.worldOf[t]], wc = this.wc[w.id];
      wc.px[t - w.base] = this.colorOf(t);
      wc.dirty = true;
    }
    compose(w, wc) {
      const x = wc.ctx, n = wc.c.width;
      wc.lx.putImageData(wc.img, 0, 0);
      x.globalCompositeOperation = 'copy';
      x.drawImage(ART[w.key], 0, 0);
      x.globalCompositeOperation = 'source-atop';
      x.imageSmoothingEnabled = false;
      x.drawImage(wc.land, 0, 0, n, n);
      wc.dirty = false;
    }

    // The match moves ten times a second; pictures glide between the last two positions.
    keep() {
      const g = this.game;
      for (const l of [g.ships, g.traders, g.fleet, g.missiles, g.convoys, g.miners, g.doom, g.rocks]) for (const s of l) { s.ox = s.x; s.oy = s.y; }
    }
    at(s) { const a = this.alpha; return s.ox == null ? [s.x, s.y] : [s.ox + (s.x - s.ox) * a, s.oy + (s.y - s.oy) * a]; }

    // ---------- camera ----------
    toScreen(x, y) { const c = this.cam; return [this.cv.width / 2 + (x - c.x) * c.z, this.cv.height / 2 + (y - c.y) * c.z]; }
    toSpace(sx, sy) { const c = this.cam; return [c.x + (sx - this.cv.width / 2) / c.z, c.y + (sy - this.cv.height / 2) / c.z]; }
    minZoom() { return Math.min(this.cv.width, this.cv.height) / 4200; }
    clampCam() { const c = this.cam; c.x = UG.clamp(c.x, -2000, 2000); c.y = UG.clamp(c.y, -2000, 2000); }
    // Both views leave room for the bar at the bottom.
    fitAll() {
      this.stopCam();
      this.cam.z = Math.min(this.cv.width, this.cv.height - 90) / 3500;
      this.cam.x = 0; this.cam.y = 45 / this.cam.z;
    }
    // jump: without the glide
    focusWorld(w, fill, jump) {
      const z = UG.clamp(Math.min(this.cv.width, this.cv.height - 60) * (fill || 0.8) / (2 * w.r + 2), this.minZoom(), 14), y = w.cy + 22 / z;
      if (!jump) { this.glideTo(w.cx, y, z); return; }
      this.stopCam();
      this.cam.x = w.cx; this.cam.y = y; this.cam.z = z;
    }
    tileAt(sx, sy) {
      if (!this.game) return -1;
      const [x, y] = this.toSpace(sx, sy);
      return UG.tileAtXY(this.game.sys, x, y);
    }

    // ---------- drawing ----------
    // Pixel art stays sharp when enlarged and is smoothed when shrunk, or far planets would sparkle.
    crisp(pxPerDot) {
      this.ctx.imageSmoothingEnabled = pxPerDot < 1;
      this.ctx.imageSmoothingQuality = 'high';
    }
    draw(now) {
      const { ctx, cv, cam } = this, W = cv.width, H = cv.height, z = cam.z;
      this.beginFrame(now);
      ctx.drawImage(this.stars, 0, 0);
      const g = this.game;
      if (!g) return;
      const sk = this.shake, S = g.sys, ox = W / 2 - cam.x * z + (sk ? (Math.random() - 0.5) * sk * 2 : 0), oy = H / 2 - cam.y * z + (sk ? (Math.random() - 0.5) * sk * 2 : 0);
      this.ox = ox; this.oy = oy;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(160,176,235,0.11)';
      for (const w of S.worlds) {
        ctx.beginPath();
        ctx.arc(ox + w.pcx * z, oy + w.pcy * z, w.orbit * z, 0, Math.PI * 2);
        ctx.stroke();
      }
      this.drawBelt(ox, oy, z, W, H, now);
      // the sun, with a slow pulse in its glow
      const sr = UG.SUN_R * z, reach = sr * (3 + Math.sin(now / 1700) * 0.12);
      if (ox + reach > 0 && oy + reach > 0 && ox - reach < W && oy - reach < H) {
        const glow = ctx.createRadialGradient(ox, oy, sr * 0.8, ox, oy, reach);
        glow.addColorStop(0, 'rgba(255,140,40,0.42)');
        glow.addColorStop(0.35, 'rgba(255,90,20,0.14)');
        glow.addColorStop(1, 'rgba(255,60,10,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(ox - reach, oy - reach, reach * 2, reach * 2);
        const half = UG.SUN_R + UG.SUN_PAD + 0.5;
        this.crisp(z);
        // flames and loops move: each frame melts into the next
        const fr = now / 420, f0 = Math.floor(fr) % 6;
        ctx.drawImage(ART['sun' + f0], ox - half * z, oy - half * z, half * 2 * z, half * 2 * z);
        ctx.globalAlpha = fr % 1;
        ctx.drawImage(ART['sun' + (f0 + 1) % 6], ox - half * z, oy - half * z, half * 2 * z, half * 2 * z);
        ctx.globalAlpha = 1;
      }
      for (const w of S.worlds) {
        const cx = ox + w.cx * z, cy = oy + w.cy * z, rr = (w.r + 0.5) * z, far = w.rings ? rr * 2.35 : rr * 1.15;
        if (cx + far < 0 || cy + far < 0 || cx - far > W || cy - far > H) continue;
        const wc = this.wc[w.id];
        if (wc.dirty) this.compose(w, wc);
        if (GLOW[w.key]) {
          const a = ctx.createRadialGradient(cx, cy, rr * 0.96, cx, cy, rr * 1.07);
          a.addColorStop(0, `rgba(${GLOW[w.key]},0.5)`);
          a.addColorStop(1, `rgba(${GLOW[w.key]},0)`);
          ctx.fillStyle = a;
          ctx.beginPath(); ctx.arc(cx, cy, rr * 1.07, 0, Math.PI * 2); ctx.fill();
        }
        if (w.rings) this.ring('ring-back', cx, cy, z, 1);
        this.crisp(z / wc.f);
        ctx.drawImage(wc.c, cx - rr, cy - rr, rr * 2, rr * 2);
        // where the rings cross the planet they fade when zoomed in, so the land under them stays readable
        if (w.rings) {
          for (const inside of [false, true]) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, rr, 0, Math.PI * 2);
            if (!inside) ctx.rect(0, 0, W, H);
            ctx.clip('evenodd');
            this.ring('ring-front', cx, cy, z, inside ? UG.clamp(1.25 - z * 0.45, 0.3, 1) : 1);
            ctx.restore();
          }
        }
      }
      this.drawFlashes(ox, oy, z, W, H, now);
      this.drawDomes(ox, oy, z, W, H, now);
      this.drawGround(ox, oy, z, W, H, now);
      if (this.labels) { this.drawLabels(ox, oy, z, W, H); this.drawWorldNames(ox, oy, z, W, H); }
      this.drawShips(ox, oy, z, now);
      this.drawSky(ox, oy, z, W, H, now);
      this.drawParts(ox, oy, z, W, H);
      this.drawFronts(ox, oy, z, W, H, now);
      this.drawTool(ox, oy, z, now);
      this.fresh = true;
      if (this.hover >= 0 && z >= 3) {
        const [x, y] = UG.tileXY(S, this.hover);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.strokeRect(ox + (x - 0.5) * z, oy + (y - 0.5) * z, z, z);
      }
      if (this.marker >= 0) {
        const [x, y] = UG.tileXY(S, this.marker), k = 0.5 + 0.5 * Math.sin(now / 160);
        ctx.strokeStyle = `rgba(230,190,255,${0.55 + 0.45 * k})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ox + x * z, oy + y * z, Math.max(12, 7 * z) + k * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    }
    ring(key, cx, cy, z, alpha) {
      const im = ART[key], s = im.width * z;
      this.crisp(z);
      this.ctx.globalAlpha = alpha;
      this.ctx.drawImage(im, cx - s / 2, cy - s / 2, s, s);
      this.ctx.globalAlpha = 1;
    }
    drawBelt(ox, oy, z, W, H, now) {
      const ctx = this.ctx;
      ctx.fillStyle = 'rgba(170,158,142,0.7)';
      this.crisp(z * 0.4);
      for (const r of this.belt) {
        const a = r.a + now * 1.6e-6 * r.v, x = ox + Math.cos(a) * r.r * z, y = oy + Math.sin(a) * r.r * z, s = r.s * z;
        if (x < -s || y < -s || x > W + s || y > H + s) continue;
        if (s < 3) { const d = s > 1.4 ? 2 : 1; ctx.fillRect(x | 0, y | 0, d, d); }
        else this.rock(r.k, false, x, y, s, r.a + now * r.w);
      }
    }
    rock(k, gold, x, y, s, a) {
      const ctx = this.ctx;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.drawImage(gold ? ART.gold : ART.rocks, k * 24, 0, 24, 24, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    drawShips(ox, oy, z, now) {
      const ctx = this.ctx, g = this.game;
      for (const s of g.ships) {
        if (s.dead) continue;
        const p = g.players[s.from], [ax, ay] = this.at(s), x = ox + ax * z, y = oy + ay * z, tx = ox + s.tx * z, ty = oy + s.ty * z, mine = s.from === g.human;
        ctx.strokeStyle = UG.rgbStr(p.rgb, mine ? 0.75 : 0.35);
        ctx.lineWidth = mine ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
        this.trail(s, ax, ay, 5 * Math.max(1, z * 0.7), '#ff9a4a', z, now, 16);
        const im = shipSprite(p.color, (now / 110 | 0) % 2), k = UG.clamp(z * 0.9, mine ? 2 : 1.4, 3.2);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(ty - y, tx - x));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(im, -(im.width / 2 + 3) * k, -im.height / 2 * k, im.width * k, im.height * k);
        ctx.restore();
      }
      ctx.lineWidth = 1;
    }
    drawLabels(ox, oy, z, W, H) {
      const ctx = this.ctx, g = this.game, S = g.sys;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const p of g.players) {
        if (!p || !p.alive) continue;
        if (!p.edge) this.prepPlayer(p);
        const me = p.id === g.human;
        for (let w = 0; w < g.W; w++) {
          const n = p.pw[w], wd = S.worlds[w];
          if (!n || wd.r * z < 45) continue;
          // sized so the name fits across the land it names
          const span = Math.sqrt(n) * z, size = Math.min(30, span * 0.27, span * 2.1 / Math.max(4, p.name.length));
          if (size < (me ? 5 : p.kind === 'raider' ? 7.5 : 6.5)) continue;
          const x = ox + (wd.cx - wd.r + p.sx[w] / n) * z, y = oy + (wd.cy - wd.r + p.sy[w] / n) * z;
          if (x < -200 || y < -50 || x > W + 200 || y > H + 50) continue;
          const fs = Math.max(me ? 10 : 8, size), num = Math.max(8, fs * 0.62);
          ctx.strokeStyle = p.ink;
          ctx.fillStyle = p.kind === 'raider' ? '#4b4a52' : me ? '#12061d' : '#1d2029';
          ctx.font = `800 ${fs.toFixed(1)}px ${FONT}`;
          ctx.lineWidth = Math.max(2, fs * 0.22);
          ctx.strokeText(p.name, x, y);
          ctx.fillText(p.name, x, y);
          if (fs >= 8.5) {
            const txt = UG.fmt(p.troops);
            ctx.font = `700 ${num.toFixed(1)}px ${FONT}`;
            ctx.lineWidth = Math.max(2, num * 0.24);
            ctx.strokeText(txt, x, y + fs * 0.92);
            ctx.fillText(txt, x, y + fs * 0.92);
          }
          if (p.id === g.leader && fs >= 10) {
            const k = fs * 1.05 / 512;
            ctx.save();
            ctx.translate(x - 256 * k, y - fs * 1.62);
            ctx.scale(k, k);
            ctx.fillStyle = '#ffc94d'; ctx.strokeStyle = '#3c2600'; ctx.lineWidth = 60;
            ctx.stroke(crown); ctx.fill(crown);
            ctx.restore();
          }
        }
      }
      ctx.lineWidth = 1;
    }
    drawWorldNames(ox, oy, z, W, H) {
      const ctx = this.ctx, S = this.game.sys;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `500 12px ${FONT}`;
      for (const w of S.worlds) {
        const rr = w.r * z;
        // moons are named once there is room for it
        if (rr > 45 || (w.parent && z < 0.4)) continue;
        const x = ox + w.cx * z, y = oy + w.cy * z + rr + 5;
        if (x < -50 || y < -20 || x > W + 50 || y > H + 20) continue;
        ctx.fillStyle = 'rgba(205,216,255,0.62)';
        ctx.fillText(UG.wname(w), x, y);
      }
    }
  }
  UG.Renderer = Renderer;
})(window.UG);
