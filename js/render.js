'use strict';
// Draws space, the sun, the worlds and their territories on one canvas.
(function (UG) {
  const pack = UG.pack;

  function makeSun() {
    const R = UG.SUN_R, F = 16, size = 2 * (R + F) + 1, c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d'), img = ctx.createImageData(size, size), px = new Uint32Array(img.data.buffer);
    const pal = ['#b33000', '#e65100', '#ff8f00', '#ffb300', '#ffd54f', '#fff3c4'].map(UG.hexToRgb);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - R - F, dy = y - R - F, d = Math.hypot(dx, dy);
        let col = null;
        if (d <= R) {
          const n = UG.fbm3(dx * 0.045, dy * 0.045, 0.5, 99, 3);
          const v = (1 - d / R) * 0.75 + (n - 0.5) * 1.1 + 0.25;
          col = pal[Math.max(1, Math.min(5, Math.floor(v * 5)))];
        } else if (d < R + F) {
          const a = Math.atan2(dy, dx), f = UG.fbm3(Math.cos(a) * 4, Math.sin(a) * 4, 0, 7, 3);
          if (d - R < (f - 0.42) * 70) col = d - R < (f - 0.42) * 35 ? pal[1] : pal[0];
        }
        if (col) px[y * size + x] = pack(col[0], col[1], col[2]);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function makeBelt() {
    const rng = new UG.RNG(77), out = [];
    for (let i = 0; i < 800; i++) {
      const a = rng.next() * Math.PI * 2, r = 745 + (rng.next() + rng.next()) * 48;
      const g = 110 + rng.int(70);
      out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, s: 1 + rng.next() * 3, c: `rgb(${g},${g - 8},${g - 16})` });
    }
    return out;
  }

  class Renderer {
    constructor(cv) {
      this.cv = cv;
      this.ctx = cv.getContext('2d');
      this.cam = { x: 0, y: 0, z: 0.1 };
      this.game = null;
      this.sun = makeSun();
      this.belt = makeBelt();
      this.hover = -1;
      this.marker = -1;
      this.labels = true;
      this.resize();
    }
    resize() {
      const dpr = 1;
      this.cv.width = Math.floor(window.innerWidth * dpr);
      this.cv.height = Math.floor(window.innerHeight * dpr);
      const s = document.createElement('canvas');
      s.width = this.cv.width; s.height = this.cv.height;
      const c = s.getContext('2d'), rng = new UG.RNG(5);
      for (let i = 0; i < (s.width * s.height) / 2600; i++) {
        const b = 90 + rng.int(160);
        c.fillStyle = `rgb(${b},${b},${Math.min(255, b + 20)})`;
        c.fillRect(rng.int(s.width), rng.int(s.height), rng.next() < 0.12 ? 2 : 1, rng.next() < 0.12 ? 2 : 1);
      }
      this.stars = s;
    }
    setGame(g) {
      this.game = g;
      this.wc = g.sys.worlds.map(w => {
        const c = document.createElement('canvas');
        c.width = c.height = w.D;
        const ctx = c.getContext('2d'), img = ctx.createImageData(w.D, w.D);
        return { c, ctx, img, px: new Uint32Array(img.data.buffer), dirty: true };
      });
      for (const p of g.players) if (p) this.prepPlayer(p);
      const S = g.sys;
      for (const w of S.worlds) {
        const wc = this.wc[w.id];
        for (let i = 0; i < w.D * w.D; i++) if (S.solid[w.base + i]) wc.px[i] = this.colorOf(w.base + i);
      }
      g.dirty.length = 0;
    }
    prepPlayer(p) {
      const c = p.rgb;
      p.edge = p.kind === 'raider' ? [214, 206, 194] : [Math.min(255, c[0] * 0.75 + 64), Math.min(255, c[1] * 0.75 + 64), Math.min(255, c[2] * 0.75 + 64)];
      p.fill = p.kind === 'raider' ? 0.34 : 0.5;
    }
    colorOf(t) {
      const g = this.game, S = g.sys, o = g.owner[t], base = S.tex[t];
      if (!o) return base;
      const p = g.players[o];
      if (!p.edge) this.prepPlayer(p);
      let border = false;
      for (let k = 0; k < 4; k++) {
        const nb = S.nbr[t * 4 + k];
        if (nb >= 0 && g.owner[nb] !== o) { border = true; break; }
      }
      const c = border ? p.edge : p.rgb, a = border ? 0.92 : p.fill;
      const r = base & 255, gg = (base >>> 8) & 255, b = (base >>> 16) & 255;
      return pack(r + (c[0] - r) * a, gg + (c[1] - gg) * a, b + (c[2] - b) * a);
    }
    flush() {
      const g = this.game;
      if (!g || !g.dirty.length) return;
      const S = g.sys, d = g.dirty;
      for (let i = 0; i < d.length; i++) {
        const t = d[i];
        this.paint(t);
        for (let k = 0; k < 4; k++) { const nb = S.nbr[t * 4 + k]; if (nb >= 0) this.paint(nb); }
      }
      d.length = 0;
    }
    paint(t) {
      const S = this.game.sys, w = S.worlds[S.worldOf[t]], wc = this.wc[w.id];
      wc.px[t - w.base] = this.colorOf(t);
      wc.dirty = true;
    }

    // ---------- camera ----------
    toScreen(x, y) { const c = this.cam; return [this.cv.width / 2 + (x - c.x) * c.z, this.cv.height / 2 + (y - c.y) * c.z]; }
    toSpace(sx, sy) { const c = this.cam; return [c.x + (sx - this.cv.width / 2) / c.z, c.y + (sy - this.cv.height / 2) / c.z]; }
    minZoom() { return Math.min(this.cv.width, this.cv.height) / 6400; }
    zoomAt(sx, sy, f) {
      const [x, y] = this.toSpace(sx, sy);
      const c = this.cam;
      c.z = UG.clamp(c.z * f, this.minZoom(), 14);
      c.x = x - (sx - this.cv.width / 2) / c.z;
      c.y = y - (sy - this.cv.height / 2) / c.z;
      this.clampCam();
    }
    clampCam() { const c = this.cam; c.x = UG.clamp(c.x, -3000, 3000); c.y = UG.clamp(c.y, -3000, 3000); }
    fitAll() { this.cam.x = 0; this.cam.y = 0; this.cam.z = Math.min(this.cv.width, this.cv.height) / 5500; }
    focusWorld(w, fill) {
      this.cam.x = w.cx; this.cam.y = w.cy;
      this.cam.z = UG.clamp(Math.min(this.cv.width, this.cv.height) * (fill || 0.8) / (2 * w.r + 2), this.minZoom(), 14);
    }
    focusTile(t, z) {
      const [x, y] = UG.tileXY(this.game.sys, t);
      this.cam.x = x; this.cam.y = y;
      if (z) this.cam.z = z;
    }
    tileAt(sx, sy) {
      if (!this.game) return -1;
      const [x, y] = this.toSpace(sx, sy);
      return UG.tileAtXY(this.game.sys, x, y);
    }

    // ---------- drawing ----------
    draw(now) {
      const { ctx, cv, cam } = this, W = cv.width, H = cv.height, z = cam.z;
      ctx.fillStyle = '#04050a';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(this.stars, 0, 0);
      const g = this.game;
      if (!g) return;
      const S = g.sys, ox = W / 2 - cam.x * z, oy = H / 2 - cam.y * z;
      for (const w of S.worlds) {
        if (!w.dirty && !this.wc[w.id].dirty) continue;
        const wc = this.wc[w.id];
        wc.ctx.putImageData(wc.img, 0, 0);
        wc.dirty = false;
      }
      // orbits and the belt
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(190,200,255,0.07)';
      for (const w of S.worlds) {
        ctx.beginPath();
        ctx.arc(ox + w.pcx * z, oy + w.pcy * z, w.orbit * z, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const r of this.belt) {
        const s = Math.max(1, r.s * z);
        ctx.fillStyle = r.c;
        ctx.fillRect(ox + r.x * z, oy + r.y * z, s, s);
      }
      // the sun
      const sr = UG.SUN_R * z, sx0 = ox, sy0 = oy;
      const glow = ctx.createRadialGradient(sx0, sy0, sr * 0.6, sx0, sy0, sr * 2.6);
      glow.addColorStop(0, 'rgba(255,170,60,0.35)');
      glow.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx0 - sr * 2.6, sy0 - sr * 2.6, sr * 5.2, sr * 5.2);
      ctx.imageSmoothingEnabled = false;
      const half = this.sun.width / 2;
      ctx.drawImage(this.sun, sx0 - half * z, sy0 - half * z, this.sun.width * z, this.sun.height * z);
      // worlds
      for (const w of S.worlds) {
        const cx = ox + w.cx * z, cy = oy + w.cy * z, rr = (w.r + 0.5) * z;
        const reach = w.rings ? rr * 2.3 : rr;
        if (cx + reach < 0 || cy + reach < 0 || cx - reach > W || cy - reach > H) continue;
        if (w.rings) this.ring(cx, cy, w.r * z, true);
        ctx.drawImage(this.wc[w.id].c, ox + (w.cx - w.r - 0.5) * z, oy + (w.cy - w.r - 0.5) * z, w.D * z, w.D * z);
        if (w.rings) this.ring(cx, cy, w.r * z, false);
      }
      this.drawShips(ox, oy, z, now);
      if (this.labels) this.drawLabels(ox, oy, z, W, H);
      this.drawWorldNames(ox, oy, z, W, H);
      if (this.hover >= 0 && z >= 3) {
        const [x, y] = UG.tileXY(S, this.hover);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.strokeRect(ox + (x - 0.5) * z, oy + (y - 0.5) * z, z, z);
      }
      if (this.marker >= 0) {
        const [x, y] = UG.tileXY(S, this.marker);
        const k = 0.5 + 0.5 * Math.sin(now / 160);
        ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.5 * k})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ox + x * z, oy + y * z, Math.max(10, 6 * z) + k * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    }
    ring(cx, cy, r, back) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.35);
      const a0 = back ? Math.PI : 0, a1 = back ? Math.PI * 2 : Math.PI;
      // the half in front of the planet fades when zoomed in, so the land under it stays readable
      const k = back ? 1 : UG.clamp(1.2 - this.cam.z * 0.6, 0.3, 1);
      const bands = [[1.32, 1.55, [196, 170, 126, 0.55]], [1.58, 1.9, [224, 200, 150, 0.8]], [1.95, 2.15, [190, 164, 120, 0.6]]];
      for (const [i, o, c] of bands) {
        ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${c[3] * k})`;
        ctx.lineWidth = Math.max(1, (o - i) * r);
        ctx.beginPath();
        ctx.ellipse(0, 0, (i + o) / 2 * r, (i + o) / 2 * r * 0.3, 0, a0, a1);
        ctx.stroke();
      }
      ctx.restore();
      ctx.lineWidth = 1;
    }
    drawShips(ox, oy, z, now) {
      const ctx = this.ctx, g = this.game;
      for (const s of g.ships) {
        if (s.dead) continue;
        const p = g.players[s.from], x = ox + s.x * z, y = oy + s.y * z, tx = ox + s.tx * z, ty = oy + s.ty * z;
        ctx.strokeStyle = s.from === g.human ? 'rgba(220,170,255,0.35)' : 'rgba(255,255,255,0.12)';
        ctx.setLineDash([4, 6]);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.setLineDash([]);
        const a = Math.atan2(ty - y, tx - x), k = Math.max(7, Math.min(14, 4 * z));
        ctx.save();
        ctx.translate(x, y); ctx.rotate(a);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#000';
        ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(-k * 0.7, k * 0.6); ctx.lineTo(-k * 0.35, 0); ctx.lineTo(-k * 0.7, -k * 0.6); ctx.closePath();
        ctx.fill(); ctx.stroke();
        if ((now / 90 | 0) % 2) { ctx.fillStyle = '#ffcf66'; ctx.fillRect(-k * 0.9, -1, 3, 2); }
        ctx.restore();
      }
    }
    drawLabels(ox, oy, z, W, H) {
      const ctx = this.ctx, g = this.game, S = g.sys;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const p of g.players) {
        if (!p || !p.alive) continue;
        for (let w = 0; w < g.W; w++) {
          const n = p.pw[w];
          if (!n) continue;
          const wd = S.worlds[w];
          if (wd.r * z < 45) continue;
          const size = Math.min(34, Math.sqrt(n) * z * 0.3);
          if (size < 8) continue;
          const x = ox + (wd.cx - wd.r + p.sx[w] / n) * z, y = oy + (wd.cy - wd.r + p.sy[w] / n) * z;
          if (x < -200 || y < -50 || x > W + 200 || y > H + 50) continue;
          const me = p.id === g.human;
          ctx.font = `bold ${Math.round(size)}px "Segoe UI", Tahoma, sans-serif`;
          ctx.lineWidth = Math.max(2, size / 5);
          ctx.strokeStyle = 'rgba(0,0,0,0.65)';
          ctx.fillStyle = me ? '#f3dcff' : p.kind === 'raider' ? 'rgba(255,255,255,0.78)' : '#ffffff';
          ctx.strokeText(p.name, x, y);
          ctx.fillText(p.name, x, y);
          if (size >= 10) {
            const s2 = Math.round(size * 0.62);
            ctx.font = `bold ${s2}px "Segoe UI", Tahoma, sans-serif`;
            ctx.lineWidth = Math.max(2, s2 / 5);
            const txt = UG.fmt(p.troops);
            ctx.strokeText(txt, x, y + size * 0.85);
            ctx.fillText(txt, x, y + size * 0.85);
          }
        }
      }
    }
    drawWorldNames(ox, oy, z, W, H) {
      const ctx = this.ctx, S = this.game.sys;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '12px "Segoe UI", Tahoma, sans-serif';
      for (const w of S.worlds) {
        const rr = w.r * z;
        if (rr > 45) continue;
        if (w.r < 20 && z < 0.15) continue;
        const x = ox + w.cx * z, y = oy + w.cy * z + rr + 4;
        if (x < -50 || y < -20 || x > W + 50 || y > H + 20) continue;
        ctx.fillStyle = 'rgba(210,220,255,0.55)';
        ctx.fillText(UG.wname(w), x, y);
      }
    }
  }
  UG.Renderer = Renderer;
})(window.UG);
