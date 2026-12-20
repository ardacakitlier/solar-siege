'use strict';
// Battles between ships: shells that really fly, ships that circle each other, and wrecks worth collecting. Extends Game.
(function (UG) {
  const RANGE = 85, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // What each ship fires. every: ticks between salvos, n: shells in one, gap: ticks from shell to shell,
  // part: how much of the ship's damage (which is meant for 30 ticks) one salvo does, v: speed
  UG.GUNS = {
    starship: [{ k: 'bolt', every: 10, n: 2, gap: 0, part: 1 / 3, v: 13 }],
    destroyer: [{ k: 'shell', every: 30, n: 5, gap: 1, part: 1, v: 9 }],
    superd: [{ k: 'shell', every: 30, n: 6, gap: 1, part: 0.5, v: 9 }, { k: 'main', every: 60, n: 1, gap: 0, part: 1, v: 7 }],
    drone: [{ k: 'pulse', every: 30, n: 3, gap: 2, part: 1, v: 13 }]
  };
  // a wreck pays this share of what the ship costs at first
  UG.SALVAGE = 0.2;
  const PICK = 13, LOOK = 110, BOOM = { drone: 5, starship: 10, barge: 12, destroyer: 15, superd: 24, pdest: 30, hub: 30, base: 34, ark: 18, cargo: 8, drop: 7, miner: 6 };
  // the big ones burn for a moment before they break apart
  const FUSE = { destroyer: 6, superd: 12, pdest: 14, hub: 8, base: 18, ark: 8 };

  Object.assign(UG.Game.prototype, {
    initBattle() { this.shells = []; this.hits = []; this.wrecks = []; },

    // How a ship moves around its foe: where to, how fast, and where its nose points.
    dance(s, f, d) {
      const o = f.o, at = Math.atan2(o.y - s.y, o.x - s.x), way = s.id % 2 ? 1 : -1, wide = f.kind === 'war' && !UG.UNIT[o.key] ? 18 : 0;
      const ring = (r, turn, pace) => { const b = at + Math.PI + way * turn; return [o.x + Math.cos(b) * r, o.y + Math.sin(b) * r, pace]; };
      s.a = at;
      if (d > RANGE * 0.85 + wide) return [o.x, o.y, 1];
      // the flagship comes closer and keeps its great gun on the foe
      if (s.key === 'superd') return d > 56 + wide ? [o.x, o.y, 0.6] : ring(56 + wide, 0.12, 0.25);
      // a destroyer shows its side, so that all turrets can fire
      if (s.key === 'destroyer') { s.a = at + way * 1.2; return ring(52 + wide, 0.3, 0.45); }
      return ring(40 + wide + 11 * Math.sin(this.tick * 0.06 + s.id), 0.5, s.key === 'drone' ? 0.8 : 0.65);
    },
    shoot(s, f) {
      const G = UG.GUNS[s.key === 'base' && s.level > 4 ? 'base5' : s.key];
      if (!G) return;
      if (!s.guns) s.guns = G.map((q, i) => this.tick + (s.id * 3 + i * 7) % 10);
      G.forEach((q, i) => {
        if (this.tick < s.guns[i]) return;
        s.guns[i] = this.tick + q.every;
        for (let j = 0; j < q.n; j++) this.shells.push({ k: q.k, by: s, owner: s.owner, o: f.o, kind: f.kind, dmg: s.dmg * (1 + s.rank * 0.2) * q.part / q.n, v: q.v, i: j, wait: j * q.gap, x: s.x, y: s.y, d: 0, far: 1, dead: false });
      });
    },
    stepShells() {
      for (const q of this.shells) {
        if (q.wait > 0) { if (q.by.dead) q.dead = true; q.x = q.by.x; q.y = q.by.y; q.ox = null; if (--q.wait) continue; }
        const o = q.o, d = dist(q, o);
        if (o.dead || q.dead) { q.dead = true; continue; }
        if (!q.d) q.far = Math.max(1, d);
        if (d <= q.v) { q.dead = true; this.strike(q); continue; }
        q.x += (o.x - q.x) / d * q.v; q.y += (o.y - q.y) / d * q.v; q.d += q.v;
      }
      this.shells = this.shells.filter(q => !q.dead);
      if (this.tick % 10 === 0) this.hits = this.hits.filter(h => this.tick - h.t < 10);
    },
    // A shell arrives.
    strike(q) {
      const o = q.o, s = q.by, p = this.players[q.owner], me = this.human;
      // a shield of the target's side softens the hit
      const cover = q.kind === 'war' && (o.shield > 0 || (o.key !== 'barge' && this.covered(o)));
      this.hits.push({ x: o.x, y: o.y, o, q, cover, t: this.tick });
      if (q.kind === 'trade') {
        this.sink(o, q);
        this.pay(p, o.value);
        if (q.owner === me) { this.floats.push({ x: o.x, y: o.y, n: o.value, t: this.tick }); this.events.push({ k: 'gotTrader', c: o.value }); }
        if (o.owner === me) this.events.push({ k: 'lostTrader', x: p.name });
        return;
      }
      if (q.kind === 'drop') {
        this.sink(o, q);
        this.kill(s);
        if (q.owner === me) this.events.push({ k: 'shotDrop', x: this.players[o.from].name });
        if (o.from === me) this.events.push({ k: 'lostDrop', x: p.name });
        return;
      }
      const dmg = q.dmg * (cover ? 0.7 : 1);
      o.hull -= o.key === 'base' ? this.soak(o, dmg) : dmg;
      if (o.hull > 0) return;
      this.sink(o, q);
      this.kill(s);
      if (o.key === 'drone') return;
      if (o.key === 'base') { if (q.owner === me || o.owner === me) this.events.push({ k: o.owner === me ? 'lostBase' : 'sankBase', x: o.owner === me ? p.name : this.players[o.owner].name }); return; }
      if (q.owner === me) this.events.push({ k: 'sank', s: o.key, x: this.players[o.owner].name });
      if (o.owner === me) this.events.push({ k: 'lostShip', s: o.key, x: p.name });
    },
    // The end of a ship: an explosion and a wreck. q: the shell that did it, if any.
    sink(o, q) {
      o.dead = true;
      const key = o.key === 'dyson' ? 'hub' : o.key === 'base' ? (o.level ? 'base' : 'ark') : o.key || (o.home ? 'miner' : o.from && o.troops ? 'drop' : 'cargo'), u = UG.UNIT[key] || (key === 'pdest' ? UG.SPACE.pdest : null), fuse = FUSE[key] || 0;
      this.booms.push({ x: o.x, y: o.y, r: BOOM[key] || 10, t: this.tick + fuse, key: 'ship' });
      if (key === 'drone') return;
      const push = q ? Math.atan2(o.y - q.y, o.x - q.x) : 0, v = q ? 0.14 : 0, value = o.paid || u ? Math.round((o.paid || u.price[0]) * UG.SALVAGE) : 0;
      const a = key === 'cargo' ? Math.atan2(o.to.y - o.y, o.to.x - o.x) : key === 'drop' ? Math.atan2(o.ty - o.y, o.tx - o.x) : o.a || 0;
      this.wrecks.push({ id: this.nextId++, key, n: key === 'cargo' ? o.id % 3 : key === 'base' ? o.level - 1 : 0, owner: key === 'drop' ? o.from : o.owner, x: o.x, y: o.y, vx: Math.cos(push) * v + (o.mx || 0) * 0.3, vy: Math.sin(push) * v + (o.my || 0) * 0.3, a, value, t: this.tick, fuse, life: value ? 1200 : 260, got: 0, dead: false });
      // old empty hulls go first when there are too many
      if (this.wrecks.length > 70) { const i = this.wrecks.findIndex(w => !w.value); this.wrecks.splice(Math.max(0, i), 1); }
    },
    // The wreck an idle ship should fetch, if one lies near its post.
    salvage(s) {
      if (s.key === 'drone') return null;
      if ((this.tick + s.id) % 10 === 0) {
        s.haul = null; let best = LOOK;
        for (const w of this.wrecks) {
          if (!w.value || w.got || this.tick - w.t < w.fuse + 15 || (w.for && w.for !== s && !w.for.dead && w.for.haul === w)) continue;
          const d = Math.hypot(w.x - s.px, w.y - s.py); if (d < best) { best = d; s.haul = w; }
        }
        if (s.haul) s.haul.for = s;
      }
      return s.haul && !s.haul.got && !s.haul.dead ? s.haul : null;
    },
    stepWrecks() {
      for (const w of this.wrecks) {
        w.x += w.vx; w.y += w.vy; w.vx *= 0.985; w.vy *= 0.985;
        if (this.tick - w.t > w.life || (w.got && this.tick - w.got > 8)) { w.dead = true; continue; }
        for (const h of this.holes) { const d = dist(h, w); if (d < 9) w.dead = true; else if (d < UG.HOLE_PULL) { const v = 7 * (1 - d / (UG.HOLE_PULL + 20)); w.x += (h.x - w.x) / d * v; w.y += (h.y - w.y) / d * v; } }
        if (!w.value || w.got || w.dead || this.tick - w.t < w.fuse + 15) continue;
        // the first warship to pass takes what is left
        const s = this.fleet.find(s => !s.dead && s.key !== 'drone' && dist(s, w) < PICK);
        if (!s) continue;
        w.got = this.tick; w.by = s;
        this.pay(this.players[s.owner], w.value);
        if (s.owner === this.human) { this.floats.push({ x: w.x, y: w.y, n: w.value, t: this.tick, gold: true }); this.events.push({ k: 'gotWreck', c: w.value }); }
      }
      this.wrecks = this.wrecks.filter(w => !w.dead);
    }
  });
})(window.UG);
