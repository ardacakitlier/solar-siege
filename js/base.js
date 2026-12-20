'use strict';
// The Star Base: a ship flies to a spot in open space, unfolds there and grows through five levels. Extends Game.
(function (UG) {
  const M = 1e6, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // All lists go by level; 0 is the ship on its way.
  // 1: dropships start here and ships are repaired, 2: turrets, 3: a shipyard, 4: a shield, 5: the great gun
  UG.BASE = { max: 5, time: 120, speed: 3, range: 120, slots: 4, hull: [4000, 6000, 8000, 11000, 14000, 18000], dmg: [0, 0, 600, 800, 1000, 1400], shield: [0, 0, 0, 0, 5000, 7000] };
  UG.SPACE.base = { price: [8 * M, 4 * M, 6 * M, 8 * M, 12 * M] };
  UG.LASER.base = { range: 380, reload: 250 };
  const SHELL = { k: 'shell', every: 30, n: 4, gap: 3, part: 1, v: 10 };
  UG.GUNS.base = [SHELL];
  UG.GUNS.base5 = [SHELL, { k: 'main', every: 80, n: 1, gap: 0, part: 1.5, v: 8 }];

  Object.assign(UG.Game.prototype, {
    initBase() { this.bases = []; },
    // This player's base, if it has reached level lv.
    baseOf(p, lv) { return this.bases.find(b => !b.dead && b.owner === p.id && b.level >= (lv || 0)); },
    // Where ships can dock: the space stations, and a base of level lv or more.
    portsOf(p, lv) { const l = this.stationsOf(p), b = this.baseOf(p, lv || 1); if (b) l.push(b); return l; },
    // Why a base cannot stand at (x, y), or null.
    baseSpot(x, y) {
      const r = Math.hypot(x, y);
      if (r < UG.SUN_R + 110 || r > 1950 || this.sys.worlds.some(w => Math.hypot(w.cx - x, w.cy - y) < w.r + 42) || this.bases.some(b => !b.dead && Math.hypot(b.px - x, b.py - y) < 90)) return 'base_spot';
      return null;
    },
    // Returns the base, or an error key.
    buildBase(pid, x, y) {
      const p = this.players[pid], st = this.stationsOf(p);
      if (!this.unlocked(p, 'base')) return 'locked';
      if (this.baseOf(p)) return 'one_only';
      if (!st.length) return 'need_station';
      const bad = this.baseSpot(x, y), price = this.priceOf(p, 'base');
      if (bad) return bad;
      if (p.credits < price) return 'poor';
      p.credits -= price;
      const at = this.nearest(st, x, y), hull = UG.BASE.hull[0];
      const b = { id: this.nextId++, key: 'base', owner: pid, x: at.x, y: at.y, px: x, py: y, a: Math.atan2(y - at.y, x - at.x), level: 0, state: 'go', busy: 0, busyMax: 1, hull, max: hull, shield: 0, dmg: 0, rank: 0, kills: 0, paid: price, foe: null, dead: false };
      this.bases.push(b);
      if (pid !== this.human) this.events.push({ k: 'baseSeen', x: p.name });
      return b;
    },
    // Starts the next level. Returns the base, or an error key.
    raiseBase(pid) {
      const p = this.players[pid], b = this.baseOf(p);
      if (!b) return 'not_built';
      const why = this.canRaise(b), price = this.priceOf(p, 'base');
      if (why) return why;
      if (p.credits < price) return 'poor';
      p.credits -= price;
      b.paid += price;
      b.busy = b.busyMax = this.easy(pid) ? 30 : UG.BASE.time;
      return b;
    },
    stepBases() {
      const B = UG.BASE, tk = this.tick;
      for (const b of this.bases) {
        if (b.dead) continue;
        if (!this.players[b.owner].alive) { this.sink(b); continue; }
        b.mx = b.my = 0;
        if (b.state === 'go') {
          const dx = b.px - b.x, dy = b.py - b.y, d = Math.hypot(dx, dy), v = Math.min(d, B.speed);
          if (d > 0.5) { b.a = Math.atan2(dy, dx); b.mx = dx / d * v; b.my = dy / d * v; b.x += b.mx; b.y += b.my; continue; }
          b.state = 'on';
          b.busy = b.busyMax = this.easy(b.owner) ? 40 : B.time;
          continue;
        }
        // a moon on its way round gently pushes it aside
        for (const w of this.sys.worlds) { const dx = b.x - w.cx, dy = b.y - w.cy, d = Math.hypot(dx, dy), q = w.r + 38; if (d < q && d > 0) { b.x = b.px = w.cx + dx / d * q; b.y = b.py = w.cy + dy / d * q; } }
        if (b.busy && !--b.busy) {
          b.level++;
          const max = B.hull[b.level];
          b.hull += max - b.max; b.max = max; b.dmg = B.dmg[b.level]; b.shield = B.shield[b.level]; b.guns = null; b.grew = tk;
          if (b.owner === this.human) this.events.push({ k: 'built', s: 'base', n: b.level });
        }
        // left in peace for a while, it mends itself and its shield fills up again
        if (tk % 10 === 0 && tk - (b.hitAt || -999) > 100) { b.hull = Math.min(b.max, b.hull + 60); b.shield = Math.min(B.shield[b.level], b.shield + 250); }
        if (!b.dmg) continue;
        if ((tk + b.id) % 5 === 0) b.foe = this.findFoe(b);
        if (b.foe && !b.foe.o.dead && dist(b, b.foe.o) < B.range) this.shoot(b, b.foe);
      }
      if (tk % 10 === 0) this.bases = this.bases.filter(b => !b.dead);
    },
    // A shield barge or a base with a shield on the side of o, close enough to help.
    covered(o) {
      const friend = b => !b.dead && (b.owner === o.owner || this.allied(b.owner, o.owner));
      return this.fleet.some(b => b.key === 'barge' && friend(b) && dist(b, o) < UG.BARGE_RANGE) || this.bases.some(b => b !== o && b.shield > 0 && friend(b) && dist(b, o) < UG.BASE.range);
    },
    // What is left of a hit after the base's own shield took its part.
    soak(o, dmg) {
      o.hitAt = this.tick;
      if (o.owner === this.human && this.tick - (o.told || -999) > 300) { o.told = this.tick; this.events.push({ k: 'baseHit' }); }
      const a = Math.min(o.shield, dmg);
      o.shield -= a;
      return dmg - a;
    },

    // ---------- bots ----------
    aiBase(p) {
      const b = this.baseOf(p), r = this.rng, d = this.diff;
      if (b) { if (!this.canRaise(b) && p.credits > this.priceOf(p, 'base') * 1.7 && r.next() < 0.06 * d.aggro) this.raiseBase(p.id); return; }
      if (p.credits < 14 * M || !this.unlocked(p, 'base') || r.next() > 0.04 * d.aggro || this.bases.length >= 6) return;
      const w = this.sys.worlds[this.homeOf(p)];
      for (let i = 0; i < 8; i++) {
        const a = r.next() * 6.283, l = w.r + 48 + r.next() * 110, x = w.cx + Math.cos(a) * l, y = w.cy + Math.sin(a) * l;
        if (typeof this.buildBase(p.id, x, y) === 'object') return;
      }
    }
  });
})(window.UG);
