'use strict';
// Warships and missiles. Extends Game.
(function (UG) {
  const SIGHT = 120, RANGE = 85, RELOAD = 30;
  UG.FLEET_MAX = 12;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(UG.Game.prototype, {
    initFleet() {
      this.fights = new Map(); // empire: the last tick it and the human exchanged blows
      this.fleet = [];
      this.shots = [];
      this.missiles = [];
      this.booms = [];
    },

    // ---------- warships ----------
    stationsOf(p) { return p.own.filter(s => s.key === 'station' && s.level); },
    // Two ships for every station level, up to a dozen.
    fleetCap(p) { let n = 0; for (const s of this.stationsOf(p)) n += s.level * 2; return Math.min(UG.FLEET_MAX, n); },
    // Drones belong to their carrier and take no slot.
    fleetOf(id) { return this.fleet.filter(s => !s.dead && s.owner === id && s.key !== 'drone'); },
    nearest(list, x, y) { let b = null, bd = Infinity; for (const s of list) { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; b = s; } } return b; },
    // Buys a ship at the station nearest to (x, y) and sends it there. Returns the ship or an error key.
    buyShip(pid, key, x, y) {
      const p = this.players[pid], u = UG.UNIT[key], st = this.stationsOf(p);
      if (!this.unlocked(p, key)) return 'locked';
      if (!st.length) return 'need_station';
      if (!this.easy(pid) && this.fleetOf(pid).length >= this.fleetCap(p)) return 'fleet_full';
      const price = this.priceOf(p, key);
      if (p.credits < price) return 'poor';
      p.credits -= price;
      const at = this.nearest(st, x, y);
      const s = { id: this.nextId++, key, owner: pid, x: at.x, y: at.y, px: x, py: y, a: 0, hull: u.hull, max: u.hull, dmg: u.dmg, reload: 0, kills: 0, rank: 0, state: 'move', foe: null, dead: false };
      this.fleet.push(s);
      return s;
    },
    sendShips(ids, x, y) {
      const list = this.fleet.filter(s => !s.dead && ids.includes(s.id));
      list.forEach((s, i) => {
        // a loose ring, so they do not sit on top of each other
        const a = i * 2.4, r = i ? 10 + 6 * Math.sqrt(i) : 0;
        s.px = x + Math.cos(a) * r; s.py = y + Math.sin(a) * r;
        s.state = 'move'; s.foe = null;
      });
      return list.length;
    },
    hostile(a, b) {
      if (a === b || this.allied(a, b)) return false;
      const h = this.human;
      if (a !== h && b !== h) return true;
      // free mode with peaceful rivals: they only shoot back
      if (this.free && this.calm) return a === h;
      // on Relaxed, bot ships leave the human alone unless the two are at war
      return !this.protectedNow() && (a === h || this.diff !== UG.DIFF.relaxed || this.atWar(a, b));
    },
    findFoe(s) {
      if (!s.dmg) return null;
      let best = null, bs = Infinity;
      const look = (list, kind, reach, bonus) => {
        for (const o of list) {
          const id = kind === 'drop' ? o.from : o.owner;
          if (o.dead || !this.hostile(s.owner, id) || (o.to && o.to.owner === s.owner)) continue;
          const d = dist(s, o);
          if (d < reach && d - bonus < bs) { bs = d - bonus; best = { o, kind }; }
        }
      };
      look(this.fleet, 'war', SIGHT, 60);
      look(this.ships, 'drop', SIGHT, 80);
      look(this.traders, 'trade', SIGHT * 0.75, 0);
      look(this.miners, 'trade', SIGHT * 0.75, 0);
      look(this.dysons, 'war', SIGHT, 20);
      look(this.doom, 'war', SIGHT * 1.5, 120);
      return best;
    },
    stepFleet() {
      const tk = this.tick;
      for (const s of this.fleet) {
        if (s.dead) continue;
        const p = this.players[s.owner];
        if (!p.alive) { s.dead = true; continue; }
        let gx = s.px, gy = s.py;
        if (s.state !== 'back' && s.key !== 'drone' && s.hull < s.max * 0.35 && this.stationsOf(p).length) { s.state = 'back'; s.foe = null; if (s.owner === this.human) this.events.push({ k: 'shipBack', s: s.key }); }
        if (s.state === 'back') {
          const st = this.nearest(this.stationsOf(p), s.x, s.y);
          if (!st) s.state = 'move';
          else {
            gx = st.x; gy = st.y;
            if (dist(s, st) < 8) { s.hull = Math.min(s.max, s.hull + 5 * st.level); if (s.hull >= s.max) s.state = 'move'; }
          }
        } else {
          if ((tk + s.id) % 5 === 0) s.foe = this.findFoe(s);
          const f = s.foe;
          if (f && !f.o.dead && dist(f.o, { x: s.px, y: s.py }) < SIGHT * 1.6) {
            const d = dist(s, f.o);
            s.state = 'fight';
            if (d > RANGE * 0.6) { gx = f.o.x; gy = f.o.y; } else { gx = s.x; gy = s.y; }
            s.a = Math.atan2(f.o.y - s.y, f.o.x - s.x);
            if (d < RANGE && tk >= s.reload) { s.reload = tk + RELOAD; this.fire(s, f); }
          } else {
            s.foe = null;
            if (dist(s, { x: s.px, y: s.py }) < 5) {
              // on patrol: slow circles around the post
              s.state = 'idle';
              const a = tk * 0.02 + s.id;
              gx = s.px + Math.cos(a) * 9; gy = s.py + Math.sin(a) * 9;
            } else if (s.state !== 'idle') s.state = 'move';
            else { const a = tk * 0.02 + s.id; gx = s.px + Math.cos(a) * 9; gy = s.py + Math.sin(a) * 9; }
          }
        }
        const dx = gx - s.x, dy = gy - s.y, d = Math.hypot(dx, dy);
        if (d > 0.5) {
          const v = Math.min(d, s.state === 'idle' ? 0.35 : UG.UNIT[s.key].speed);
          s.x += dx / d * v; s.y += dy / d * v;
          if (s.state !== 'fight') s.a = Math.atan2(dy, dx);
        }
      }
      if (tk % 10 === 0) { this.fleet = this.fleet.filter(s => !s.dead); this.shots = this.shots.filter(s => tk - s.t < 12); this.booms = this.booms.filter(b => tk - b.t < 40); }
    },
    fire(s, f) {
      const o = f.o, me = this.human, p = this.players[s.owner];
      this.shots.push({ x: s.x, y: s.y, tx: o.x, ty: o.y, t: this.tick, c: p.color, big: s.key === 'destroyer' || s.key === 'superd', k: s.key });
      if (f.kind === 'trade') {
        o.dead = true;
        this.pay(p, o.value);
        if (s.owner === me) { this.floats.push({ x: o.x, y: o.y, n: o.value, t: this.tick }); this.events.push({ k: 'gotTrader', c: o.value }); }
        if (o.owner === me) this.events.push({ k: 'lostTrader', x: p.name });
        return;
      }
      if (f.kind === 'drop') {
        o.dead = true;
        this.booms.push({ x: o.x, y: o.y, r: 6, t: this.tick });
        this.kill(s);
        if (s.owner === me) this.events.push({ k: 'shotDrop', x: this.players[o.from].name });
        if (o.from === me) this.events.push({ k: 'lostDrop', x: p.name });
        return;
      }
      // a shield barge of the target's side softens the hit
      const cover = o.key !== 'barge' && this.fleet.some(b => !b.dead && b.key === 'barge' && (b.owner === o.owner || this.allied(b.owner, o.owner)) && dist(b, o) < UG.BARGE_RANGE);
      o.hull -= s.dmg * (1 + s.rank * 0.2) * (cover ? 0.7 : 1);
      if (o.hull > 0) return;
      o.dead = true;
      this.booms.push({ x: o.x, y: o.y, r: o.key === 'drone' ? 5 : o.key === 'pdest' || o.key === 'dyson' ? 30 : 12, t: this.tick });
      this.kill(s);
      if (o.key === 'drone') return;
      if (s.owner === me) this.events.push({ k: 'sank', s: o.key, x: this.players[o.owner].name });
      if (o.owner === me) this.events.push({ k: 'lostShip', s: o.key, x: p.name });
    },
    // Two kills per rank, three ranks at most: more damage and more hull.
    kill(s) {
      if (++s.kills % 2 || s.rank >= 3) return;
      s.rank++;
      s.max = Math.round(UG.UNIT[s.key].hull * (1 + s.rank * 0.2));
      s.hull = Math.min(s.max, s.hull + s.max * 0.2);
    },

    // ---------- wars of the human ----------
    // Called at every blow. The first one after a long quiet opens a war, and both sides hear of it.
    provoke(a, b) {
      if (!a || !b || a === b || (a !== this.human && b !== this.human)) return;
      const foe = a === this.human ? b : a, last = this.fights.get(foe);
      if (this.players[foe].kind !== 'empire') return;
      this.fights.set(foe, this.tick);
      if (last == null || this.tick - last > 900) this.events.push({ k: 'war', a, b });
    },
    // True while the human is fighting an empire, and a little after.
    fighting() {
      for (const [id, at] of this.fights) if (this.tick - at < 250 && this.players[id].alive) return true;
      return false;
    },
    stepWars() {
      const h = this.human;
      if (h && this.tick % 10 === 0) for (const a of this.attacks) if (!a.dead && a.to && (a.from === h || a.to === h)) this.provoke(a.from, a.to);
    },

    // ---------- missiles ----------
    silosReady(p) { let n = 0; for (const s of p.own) if (s.key === 'silo') n += this.ready(s); return n; },
    // Returns the missile, or an error key. at: a spot in open space (t is -1 then), for black holes only.
    launchNuke(pid, key, t, at) {
      const p = this.players[pid], d = UG.NUKE[key], hole = key === 'blackhole', space = t < 0;
      if (space && !(hole && at)) return 'no_land';
      if (!this.unlocked(p, key)) return 'locked';
      const silos = p.own.filter(s => s.key === 'silo' && s.level);
      if (!silos.length) return 'need_silo';
      const armed = silos.filter(s => this.ready(s));
      if (!armed.length) return 'reloading';
      const price = d.price[0], o = space ? 0 : this.owner[t];
      if (p.credits < price) return 'poor';
      if (o === pid && !hole) return 'own_target';
      p.credits -= price;
      const [tx, ty] = space ? at : UG.tileXY(this.sys, t), s = this.nearest(armed, tx, ty);
      this.useCharge(s);
      if (o && this.allied(pid, o)) this.breakAlly(pid, o);
      const len = Math.max(1, Math.hypot(tx - s.x, ty - s.y));
      const m = { id: this.nextId++, owner: pid, key, t, w: space ? -1 : this.sys.worldOf[t], to: o, sx: s.x, sy: s.y, tx, ty, len, d: 0, x: s.x, y: s.y, a: 0, dead: false };
      this.missiles.push(m);
      this.provoke(pid, o);
      const hit = o === this.human || (this.human && this.nukeHits(m, this.human));
      if (hit && pid !== this.human) this.events.push({ k: 'nukeIn', x: p.name, n: key });
      else if (pid !== this.human && key !== 'atomic') this.events.push({ k: 'nukeSeen', x: p.name, s: key });
      return m;
    },
    nukeHits(m, id) {
      for (const s of this.players[id].own) if ((s.w === m.w || m.key === 'blackhole') && Math.hypot(s.x - m.tx, s.y - m.ty) < UG.NUKE[m.key].outer) return true;
      return false;
    },
    // Where the missile is after flying a share f of the way: a shallow arc.
    arcAt(m, f) {
      const h = m.key === 'meteor' ? 0 : Math.sin(Math.PI * f) * Math.min(120, m.len * 0.16), nx = (m.ty - m.sy) / m.len, ny = -(m.tx - m.sx) / m.len, side = ny > 0 ? -1 : 1;
      return [m.sx + (m.tx - m.sx) * f + nx * h * side, m.sy + (m.ty - m.sy) * f + ny * h * side];
    },
    stepMissiles() {
      this.stepWars();
      for (const m of this.missiles) {
        if (m.dead) continue;
        m.d += UG.NUKE[m.key].speed;
        const f = Math.min(1, m.d / m.len), [x, y] = this.arcAt(m, f);
        m.a = Math.atan2(y - m.y, x - m.x);
        m.x = x; m.y = y;
        if (m.len - m.d < 130 && this.intercept(m)) continue;
        if (f >= 1) { m.dead = true; if (m.key === 'blackhole') this.openHole(m); else this.explode(m); }
      }
      if (this.tick % 10 === 0) this.missiles = this.missiles.filter(m => !m.dead);
    },
    intercept(m) {
      if (m.key === 'blackhole') return false;
      for (const s of this.structs) {
        if (s.dead || s.key !== 'mdefense' || s.w !== m.w || !s.level || s.owner === m.owner || this.allied(s.owner, m.owner)) continue;
        if (Math.hypot(s.x - m.tx, s.y - m.ty) > UG.samRange(s.level) || !this.useCharge(s)) continue;
        m.dead = true;
        this.shots.push({ x: s.x, y: s.y, tx: m.x, ty: m.y, t: this.tick, c: '#9fe8ff', big: true });
        this.booms.push({ x: m.x, y: m.y, r: 9, t: this.tick });
        if (s.owner === this.human) this.events.push({ k: 'nukeStopped' });
        else if (m.owner === this.human) this.events.push({ k: 'nukeLost', x: this.players[s.owner].name });
        return true;
      }
      return false;
    },
    // Clears the land within `outer` tiles of a spot: everything inside `inner`, then less and less.
    // Returns how many tiles each faction lost. clean: leaves no radiation.
    blast(w, cx, cy, outer, inner, by, clean) {
      const S = this.sys, mark = 1 + this.nextId++ % 250, tiles = [], hurt = new Map(), X = w.cx - w.r + cx, Y = w.cy - w.r + cy;
      this.hitBy = by;
      for (const s of this.structs) {
        if (s.dead || s.w !== w.id || Math.hypot(s.x - X, s.y - Y) > Math.max(inner, outer * 0.85) + 1) continue;
        if (s.owner === this.human) this.events.push({ k: 'lost', s: s.key });
        this.destroyStruct(s);
      }
      for (let y = Math.max(0, cy - outer); y <= Math.min(w.D - 1, cy + outer); y++) {
        for (let x = Math.max(0, cx - outer); x <= Math.min(w.D - 1, cx + outer); x++) {
          const t = w.base + y * w.D + x, r = Math.hypot(x - cx, y - cy);
          if (!S.solid[t] || r > outer || (r > inner && this.rng.next() < 0.35 + 0.65 * (r - inner) / (outer - inner))) continue;
          const o = this.owner[t];
          if (o) {
            const q = this.players[o], loss = q.troops / Math.max(1, q.tiles) * 1.5;
            q.troops = Math.max(0, q.troops - loss);
            hurt.set(o, (hurt.get(o) || 0) + 1);
          }
          if (!clean) { this.fallout[t] = mark; tiles.push(t); }
          if (o) this.setOwner(t, 0); else if (!clean) this.dirty.push(t);
        }
      }
      this.hitBy = 0;
      if (tiles.length) this.blasts.push({ mark, tiles, until: this.tick + 900 });
      return hurt;
    },
    explode(m) {
      const d = UG.NUKE[m.key], w = this.sys.worlds[m.w], loc = m.t - w.base, cx = loc % w.D;
      const hurt = this.blast(w, cx, (loc - cx) / w.D, d.outer, d.inner, m.owner);
      this.booms.push({ x: m.tx, y: m.ty, r: d.outer, t: this.tick, nuke: m.key !== 'meteor', key: m.key });
      if (hurt.has(this.human) && m.owner && m.owner !== this.human) this.events.push({ k: 'nukeHit', x: this.players[m.owner].name });
      if (m.owner === this.human) this.events.push({ k: 'nukeDone', n: m.key });
    },

    // ---------- bots ----------
    aiFleet(p) {
      const mine = this.fleetOf(p.id);
      if (!mine.length || this.rng.next() > 0.06) return;
      // guard a random station of their own, now and then hunt near someone else's
      const own = this.stationsOf(p), raid = this.rng.next() < 0.3 * this.diff.aggro;
      // a planet destroyer on its way, or a rival's Dyson sphere, is worth a trip
      const doom = this.doom.find(d => !d.dead && this.hostile(p.id, d.owner) && p.pw[d.w]), sphere = raid && this.dysons.find(d => !d.dead && this.hostile(p.id, d.owner) && d.owner !== this.human);
      if (doom || (sphere && this.rng.next() < 0.4)) { const o = doom || sphere; this.sendShips(mine.map(s => s.id), o.x, o.y); return; }
      const pool = raid ? this.structs.filter(s => !s.dead && s.key === 'station' && s.level && this.hostile(p.id, s.owner)) : own;
      if (!pool.length) return;
      const at = this.rng.pick(pool), w = this.sys.worlds[at.w], a = Math.atan2(at.y - w.cy, at.x - w.cx);
      this.sendShips(mine.map(s => s.id), at.x + Math.cos(a) * 30, at.y + Math.sin(a) * 30);
    },
    aiNuke(p) {
      const d = this.diff;
      if (p.credits < 1.1e6 || this.rng.next() > 0.035 * d.aggro || !this.silosReady(p)) return;
      const h = this.players[this.human], lead = this.players[this.leader];
      const foes = this.players.filter(q => q && q.alive && q.id !== p.id && q.kind !== 'raider' && q.own.length && !this.allied(p.id, q.id) &&
        (q !== h || (!this.protectedNow() && this.tick > this.protectEnd + 1200 && this.tick - (this.nukedHuman || -9999) > 900 / d.bias)));
      if (!foes.length) return;
      let q = this.rng.pick(foes);
      if (lead && foes.includes(lead) && this.rng.next() < 0.5) q = lead;
      const key = p.credits > 5e6 && this.rng.next() < 0.35 ? 'hydrogen' : 'atomic';
      for (let i = 0; i < 5; i++) {
        const s = this.rng.pick(q.own);
        const covered = this.structs.some(o => !o.dead && o.key === 'mdefense' && o.level && o.w === s.w && o.owner !== p.id && Math.hypot(o.x - s.x, o.y - s.y) < UG.samRange(o.level));
        if (covered && this.rng.next() < 0.8) continue;
        if (typeof this.launchNuke(p.id, key, s.t) === 'object' && q === h) this.nukedHuman = this.tick;
        return;
      }
    }
  });
})(window.UG);
