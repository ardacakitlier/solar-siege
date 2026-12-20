'use strict';
// Slow orbits: planets circle the sun, moons circle their planet, and whatever is near them is carried along. Extends Game and Renderer.
(function (UG) {
  // All planets share one slow turn (radians per tick, a round in 26 minutes, the pace of the asteroid belt).
  // On top of it each one runs ahead and falls back by its own `sway`, so neighbours drift closer and apart but never touch.
  const TURN = 0.0004, SWAY = 0.6, D2R = Math.PI / 180, NEAR = 45;
  // Moons move at about this many units per tick, the inner ones a little faster.
  const MOON = 0.25;

  const angle = (w, T) => {
    const a = w.ang * D2R;
    if (w.parent) return a + T * MOON * Math.sqrt(150 / w.orbit) / w.orbit;
    if (!w.sway) return a + T * TURN * 3; // Mercury has its lane to itself
    const s = w.sway * D2R;
    return a + T * TURN + (w.orbit < 1000 ? s : -s) * Math.sin(T * TURN * SWAY / s);
  };

  Object.assign(UG.Game.prototype, {
    initOrbit(on) {
      const S = this.sys;
      this.orbits = !!on;
      this.orbT = this.orbAt = this.seenT = 0;
      this.tc = this.ts = 0;
      for (const w of S.worlds) {
        w.up = w.parent ? S.byKey[w.parent] : null;
        w.ext = w.r;
        if (w.up) w.up.ext = Math.max(w.up.ext, w.orbit + w.r);
        this.placeWorld(w, 0);
        w.mx = w.my = 0; w.vx = w.cx; w.vy = w.cy;
      }
    },
    placeWorld(w, T) {
      const a = angle(w, T);
      w.pcx = w.up ? w.up.cx : 0; w.pcy = w.up ? w.up.cy : 0;
      w.cx = w.pcx + Math.cos(a) * w.orbit; w.cy = w.pcy + Math.sin(a) * w.orbit;
    },
    // The world whose neighbourhood holds a point: close to one, else inside a planet's ring of moons, else -1 for open space.
    zoneOf(x, y) {
      let best = -1, bd = NEAR, sys = -1;
      for (const w of this.sys.worlds) {
        const d = Math.hypot(x - w.cx, y - w.cy);
        if (d - w.r < bd) { bd = d - w.r; best = w.id; } else if (!w.up && d < w.ext + 30) sys = w.id;
      }
      return best < 0 ? sys : best;
    },
    // How far a point in zone z was carried by the last move. Open space turns with the planets.
    flow(x, y, z) {
      if (z == null) z = this.zoneOf(x, y);
      if (z >= 0) { const w = this.sys.worlds[z]; return [w.mx, w.my]; }
      return [x * this.tc - y * this.ts, x * this.ts + y * this.tc];
    },
    turned(from, to) { const a = (to - from) * TURN; this.tc = Math.cos(a) - 1; this.ts = Math.sin(a); },
    // Puts the worlds where they are at time T and moves along everything that stands on them or is aimed at them.
    orbitTo(T) {
      const W = this.sys.worlds;
      if (T === this.orbAt) return false;
      this.turned(this.orbAt, T);
      this.orbAt = T;
      for (const w of W) { const x = w.cx, y = w.cy; this.placeWorld(w, T); w.mx = w.cx - x; w.my = w.cy - y; }
      for (const l of [this.structs, this.sats]) for (const s of l) { s.x += W[s.w].mx; s.y += W[s.w].my; }
      for (const s of this.ships) { const w = W[this.sys.worldOf[s.dest]]; s.tx += w.mx; s.ty += w.my; }
      for (const q of this.zaps) { q.tx += W[q.w].mx; q.ty += W[q.w].my; }
      for (const m of this.missiles) {
        if (m.w >= 0) { m.tx += W[m.w].mx; m.ty += W[m.w].my; } else this.ride(m, 'tx', 'ty', 'zt');
        if (m.key === 'meteor') { m.sx += W[m.w].mx; m.sy += W[m.w].my; } else this.ride(m, 'sx', 'sy', 'zs');
      }
      for (const l of [this.holes, this.booms, this.floats, this.hits]) for (const o of l) this.ride(o, 'x', 'y', 'zo');
      for (const l of [this.shots, this.beams]) for (const o of l) { if (!o.flare) this.ride(o, 'x', 'y', 'zo'); this.ride(o, 'tx', 'ty', 'zt'); }
      return true;
    },
    // Carries one point of o; its zone is looked up once and kept under `key`.
    ride(o, a, b, key) {
      if (o[key] === undefined) o[key] = this.zoneOf(o[a], o[b]);
      const f = this.flow(o[a], o[b], o[key]);
      o[a] += f[0]; o[b] += f[1];
    },
    // One tick of orbiting. Ships are carried too, so that flying feels the same whether the worlds move or not.
    stepOrbit() {
      this.orbitTo(this.orbT);
      if (!this.orbits) return;
      this.orbitTo(++this.orbT);
      const W = this.sys.worlds, look = (o, i) => (this.tick + (o.id || i)) % 8 === 0;
      for (const l of [this.ships, this.traders, this.fleet, this.miners, this.shells, this.wrecks]) l.forEach((o, i) => {
        if (look(o, i)) o.zo = o.zp = undefined;
        this.ride(o, 'x', 'y', 'zo');
        if (o.px != null && l === this.fleet) this.ride(o, 'px', 'py', 'zp');
      });
      for (const d of this.doom) { const f = d.state === 'go' ? this.flow(d.x, d.y) : [W[d.w].mx, W[d.w].my]; d.x += f[0]; d.y += f[1]; }
      for (const m of this.missiles) m.len = Math.max(1, Math.hypot(m.tx - m.sx, m.ty - m.sy));
    }
  });

  if (UG.Renderer) Object.assign(UG.Renderer.prototype, {
    // Called before every picture: the worlds glide between two ticks, and the camera stays with the world it looks at.
    // Seen from far away the map stands still and the planets move over it. Returns how far the camera was carried.
    follow(g) {
      g.orbitTo(g.orbits && g.tick ? g.orbT - 1 + this.alpha : g.orbT);
      if (g.orbAt === g.seenT) return null;
      g.turned(g.seenT, g.orbAt);
      g.seenT = g.orbAt;
      for (const w of g.sys.worlds) { w.mx = w.cx - w.vx; w.my = w.cy - w.vy; w.vx = w.cx; w.vy = w.cy; }
      const c = this.cam, G = this.glide, hold = z => UG.clamp((z - 0.35) / 0.4, 0, 1), f = g.flow(c.x, c.y), k = hold(c.z);
      // smoke and trails hang in the same space
      for (const p of this.parts) { p.x += f[0]; p.y += f[1]; }
      this.rode[0] += f[0]; this.rode[1] += f[1];
      if (this.ping) { const q = g.flow(this.ping.x, this.ping.y); this.ping.x += q[0]; this.ping.y += q[1]; }
      const by = [f[0] * k, f[1] * k];
      if (G) { const q = g.flow(G.x, G.y), n = hold(Math.exp(G.z)); G.x += q[0] * n; G.y += q[1] * n; G.x0 += q[0] * n; G.y0 += q[1] * n; by[0] = q[0] * n; by[1] = q[1] * n; }
      c.x += by[0]; c.y += by[1];
      return by;
    }
  });
})(window.UG);
