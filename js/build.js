'use strict';
// Structures, supply lanes with convoys, trade ships and alliances. Extends Game.
(function (UG) {
  const K = 1000, M = 1e6;
  // price: by how many levels you already own; the last one repeats. time: ticks to build.
  UG.STRUCT = {
    colony: { price: [100 * K, 250 * K, 500 * K, M], time: 40, levels: true },
    station: { price: [50 * K, 100 * K, 250 * K, 500 * K, M], time: 50, levels: true },
    factory: { price: [10 * K, 25 * K, 50 * K, 100 * K, 250 * K, 500 * K, M], time: 30, levels: true },
    defense: { price: [50 * K, 100 * K, 250 * K], time: 40, levels: false },
    mdefense: { price: [M, 2 * M, 3 * M], time: 80, levels: true },
    silo: { price: [M], time: 80, levels: true }
  };
  UG.UNIT = {
    starship: { price: [250 * K, 500 * K, 750 * K, M], hull: 1000, dmg: 250, speed: 3.4 },
    destroyer: { price: [5 * M], hull: 5000, dmg: 500, speed: 2.5 }
  };
  // outer and inner are radii in tiles: all inside the inner one is wiped out
  UG.NUKE = {
    atomic: { price: [750 * K], outer: 14, inner: 5, speed: 9 },
    hydrogen: { price: [3.5 * M], outer: 48, inner: 38, speed: 7 }
  };
  UG.MAX_LEVEL = 5;
  UG.COLONY_CAP = 25 * K;
  UG.DEFENSE_RANGE = 30;
  UG.CONVOY_PAY = 11 * K;
  UG.ALLY_TICKS = 3000;
  const GAP = 5, MERGE = 3.5, LANE = 130;
  UG.LANE = LANE;
  UG.samRange = lv => 60 + lv * 10;

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(UG.Game.prototype, {
    initBuild() {
      this.structs = [];
      this.structAt = new Map();
      this.convoys = [];
      this.traders = [];
      this.floats = [];
      this.offer = null;
      this.fallout = new Uint8Array(this.sys.N);
      this.blasts = [];
    },
    initPlayerBuild(p) {
      Object.assign(p, { n: {}, cols: 0, posts: [], own: [], lanes: [], netDirty: false, earn: 0, income: 1000, allies: new Map(), traitor: -1, shy: -1, nextBuild: 0, peak: 0, reinf: 0 });
    },
    pay(p, amount) { p.credits += amount; p.earn += amount; },

    // ---------- structures ----------
    countOf(p, key) {
      if (key === 'base') return this.baseOf(p) ? 1 : 0;
      if (key === 'orbital' || key === 'dyson') { let n = 0; for (const s of key === 'orbital' ? this.sats : this.dysons) if (!s.dead && s.owner === p.id) n++; return n; }
      if (UG.UNIT[key]) { let n = 0; for (const s of this.fleet) if (!s.dead && s.owner === p.id && s.key === key) n++; return n; }
      return p.n[key] || 0;
    },
    priceOf(p, key) {
      if (key === 'base') { const b = this.baseOf(p); return UG.SPACE.base.price[b ? UG.clamp(b.level, 1, 4) : 0]; }
      const d = UG.STRUCT[key] || UG.UNIT[key] || UG.NUKE[key] || UG.SPACE[key], i = UG.STRUCT[key] || UG.UNIT[key] ? this.countOf(p, key) : 0;
      return d.price[Math.min(i, d.price.length - 1)];
    },
    recount(p) {
      p.n = {}; p.cols = 0; p.posts = []; p.own = []; p.netDirty = true;
      for (const s of this.structs) {
        if (s.dead || s.owner !== p.id) continue;
        p.own.push(s);
        p.n[s.key] = (p.n[s.key] || 0) + s.level + (s.busy ? 1 : 0);
        if (s.key === 'colony') p.cols += s.level;
        if (s.key === 'defense' && s.level) p.posts.push(s);
      }
    },
    // Where a click on tile t would build: { at, up } or { why }. up = the structure that gets a level.
    // Clicks that are a little off are moved to the closest spot that works.
    plan(p, key, t) {
      const kind = UG.STRUCT[key], S = this.sys;
      if (!this.unlocked(p, key)) return { why: 'locked' };
      if (t < 0) return { why: 'not_own' };
      const w = S.worldOf[t], wd = S.worlds[w], [x, y] = UG.tileXY(S, t), mine = p.own.filter(s => s.w === w);
      // right on top of one of the same kind: raise its level
      let up = null, ud = MERGE;
      if (kind.levels) for (const s of mine) { const d = Math.hypot(s.x - x, s.y - y); if (s.key === key && d <= ud) { ud = d; up = s; } }
      if (up) return this.canRaise(up) ? { why: this.canRaise(up) } : { at: up.t, up };
      if (kind.one && this.countOf(p, key)) return { why: 'one_only' };
      const free = (tx, ty) => { for (const s of mine) if (Math.hypot(s.x - tx, s.y - ty) < GAP) return false; return true; };
      if (!p.pw[w]) return { why: 'not_own' };
      let best = -1, bd = Infinity;
      if (kind.edge) {
        for (const r of wd.rim) {
          if (this.owner[r] !== p.id) continue;
          const [rx, ry] = UG.tileXY(S, r), d = (rx - x) ** 2 + (ry - y) ** 2;
          if (d < bd && free(rx, ry)) { bd = d; best = r; }
        }
        return best < 0 ? { why: 'edge' } : { at: best };
      }
      if (this.owner[t] === p.id && free(x, y)) return { at: t };
      const loc = t - wd.base, cx = loc % wd.D, cy = (loc - cx) / wd.D, R = 11;
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          const d = dx * dx + dy * dy, nx = cx + dx, ny = cy + dy;
          if (d >= bd || d > R * R || nx < 0 || ny < 0 || nx >= wd.D || ny >= wd.D) continue;
          const q = wd.base + ny * wd.D + nx;
          if (this.owner[q] === p.id && free(x + dx, y + dy)) { bd = d; best = q; }
        }
      }
      return best >= 0 ? { at: best } : { why: this.owner[t] === p.id ? 'close' : 'not_own' };
    },
    // What stops this structure from gaining a level, or null.
    canRaise(s) {
      if (s.key === 'base') return s.state === 'go' || s.busy ? 'busy' : s.level >= UG.BASE.max ? 'max_level' : null;
      const kind = UG.STRUCT[s.key];
      if (!kind.levels) return 'no_levels';
      if (s.busy) return 'busy';
      return s.level >= (kind.max || UG.MAX_LEVEL) ? 'max_level' : null;
    },
    // Takes down one of your own structures. Nothing is paid back.
    remove(pid, s) { if (s && !s.dead && s.owner === pid && s.key === 'base') { s.dead = true; this.booms.push({ x: s.x, y: s.y, r: 18, t: this.tick, key: 'ship' }); return true; } if (s && !s.dead && s.owner === pid) { this.destroyStruct(s); return true; } return false; },
    // Returns the structure, or an error key.
    build(pid, key, t) {
      const p = this.players[pid];
      if (!p || !p.alive) return 'not_own';
      const pl = this.plan(p, key, t);
      if (pl.why) return pl.why;
      const price = this.priceOf(p, key);
      if (p.credits < price) return 'poor';
      p.credits -= price;
      let s = pl.up;
      if (!s) {
        const [x, y] = UG.tileXY(this.sys, pl.at);
        s = { id: this.nextId++, key, owner: pid, t: pl.at, w: this.sys.worldOf[pl.at], x, y, level: 0, busy: 0, busyMax: 1, next: 0, load: [], dead: false };
        this.structs.push(s);
        this.structAt.set(s.t, s);
      }
      s.busy = s.busyMax = this.easy(pid) ? 8 : UG.STRUCT[key].time;
      this.recount(p);
      return s;
    },
    destroyStruct(s) {
      if (s.dead) return;
      s.dead = true;
      this.structAt.delete(s.t);
      this.recount(this.players[s.owner]);
    },
    // Land changed hands: finished structures go to the new owner, the rest are lost.
    structLost(s, to) {
      const q = this.players[s.owner], p = to ? this.players[to] : null, me = this.human;
      if (!p || s.busy && !s.level || s.key === 'defense') {
        this.destroyStruct(s);
        if (q.id === me) this.events.push({ k: 'lost', s: s.key });
        return;
      }
      s.owner = to; s.busy = 0; s.load = [];
      this.recount(q); this.recount(p);
      if (q.id === me) this.events.push({ k: 'captured', s: s.key, x: p.name });
      else if (to === me) this.events.push({ k: 'capture', s: s.key, x: q.name });
    },
    ready(s) { let n = 0; for (let i = 0; i < s.level; i++) if ((s.load[i] || 0) <= this.tick) n++; return n; },
    useCharge(s) { for (let i = 0; i < s.level; i++) if ((s.load[i] || 0) <= this.tick) { s.load[i] = this.tick + (this.easy(s.owner) ? 8 : 90); return true; } return false; },

    // ---------- supply lanes ----------
    // Joins colonies, stations and factories of one world into the shortest net; nets without a factory stay idle.
    buildLanes(p) {
      p.netDirty = false;
      p.lanes = [];
      const byWorld = {};
      for (const s of p.own) {
        s.links = [];
        if (s.level && (s.key === 'colony' || s.key === 'station' || s.key === 'factory')) (byWorld[s.w] = byWorld[s.w] || []).push(s);
      }
      for (const w in byWorld) {
        const left = byWorld[w].slice();
        while (left.length) {
          const net = [left.pop()], edges = [];
          for (;;) {
            let bi = -1, ba = null, bd = LANE;
            for (let i = 0; i < left.length; i++) for (const a of net) { const d = dist(a, left[i]); if (d < bd) { bd = d; bi = i; ba = a; } }
            if (bi < 0) break;
            const b = left.splice(bi, 1)[0];
            net.push(b);
            edges.push([ba, b]);
          }
          if (!net.some(s => s.key === 'factory')) continue;
          for (const [a, b] of edges) { a.links.push(b); b.links.push(a); p.lanes.push([a, b]); }
        }
      }
    },
    sendConvoy(f) {
      const from = new Map([[f, null]]), q = [f], ends = [];
      for (let i = 0; i < q.length; i++) {
        for (const b of q[i].links || []) if (!from.has(b)) { from.set(b, q[i]); q.push(b); if (b.key !== 'factory') ends.push(b); }
      }
      if (!ends.length) return;
      const path = [];
      for (let n = this.rng.pick(ends); n; n = from.get(n)) path.unshift(n);
      this.convoys.push({ owner: f.owner, path, i: 0, d: 0, x: f.x, y: f.y, dead: false });
    },
    stepConvoys() {
      for (const c of this.convoys) {
        if (c.dead) continue;
        const a = c.path[c.i], b = c.path[c.i + 1];
        if (a.dead || b.dead || b.owner !== c.owner) { c.dead = true; continue; }
        c.d += 1.9;
        // lanes run sideways first, then up or down
        const lx = Math.abs(b.x - a.x), ly = Math.abs(b.y - a.y);
        if (c.d < lx) { c.x = a.x + Math.sign(b.x - a.x) * c.d; c.y = a.y; }
        else { c.x = b.x; c.y = a.y + Math.sign(b.y - a.y) * Math.min(ly, c.d - lx); }
        if (c.d < lx + ly) continue;
        c.d = 0;
        c.i++;
        if (b.key !== 'factory') {
          this.pay(this.players[c.owner], UG.CONVOY_PAY);
          if (c.owner === this.human) this.floats.push({ x: b.x, y: b.y, n: UG.CONVOY_PAY, t: this.tick });
        }
        if (c.i >= c.path.length - 1) c.dead = true;
      }
    },

    // ---------- trade ----------
    atWar(a, b) { return !!(this.attackOf(a, b) || this.attackOf(b, a)); },
    sendTrader(s) {
      let pick = null, n = 0;
      for (const o of this.structs) {
        if (o.dead || o.key !== 'station' || !o.level || o.owner === s.owner || this.atWar(s.owner, o.owner)) continue;
        const weight = o.level * (this.allied(s.owner, o.owner) ? 3 : 1);
        n += weight;
        if (this.rng.next() * n < weight) pick = o;
      }
      if (!pick) return;
      this.traders.push({ id: this.nextId++, owner: s.owner, from: s, to: pick, x: s.x, y: s.y, value: Math.round(10 * K + dist(s, pick) * 28), dead: false });
    },
    stepTraders() {
      for (const s of this.traders) {
        if (s.dead) continue;
        if (s.to.dead || !this.players[s.owner].alive) { s.dead = true; continue; }
        const dx = s.to.x - s.x, dy = s.to.y - s.y, d = Math.hypot(dx, dy);
        if (d > 4) { s.x += dx / d * 4; s.y += dy / d * 4; continue; }
        s.dead = true;
        this.pay(this.players[s.owner], s.value);
        if (s.to.owner !== s.owner) this.pay(this.players[s.to.owner], s.value);
        if (s.owner === this.human || s.to.owner === this.human) this.floats.push({ x: s.to.x, y: s.to.y, n: s.value, t: this.tick });
      }
    },

    // ---------- alliances ----------
    allied(a, b) { const p = this.players[a]; return !!p && p.allies.has(b); },
    ally(a, b) {
      const p = this.players[a], q = this.players[b], until = this.tick + UG.ALLY_TICKS;
      p.allies.set(b, until); q.allies.set(a, until);
      for (const x of this.attacks) {
        if (x.dead || !((x.from === a && x.to === b) || (x.from === b && x.to === a))) continue;
        this.players[x.from].troops += x.troops;
        x.troops = 0; x.dead = true;
      }
      this.events.push({ k: 'ally', a, b });
    },
    breakAlly(a, b) {
      if (!this.allied(a, b)) return;
      const p = this.players[a];
      p.allies.delete(b); this.players[b].allies.delete(a);
      p.traitor = this.tick + 300;
      p.shy = this.tick + 1800;
      // the betrayal is the news, so the war that follows needs no second banner
      if (a === this.human || b === this.human) this.fights.set(a === this.human ? b : a, this.tick);
      this.events.push({ k: 'betray', a, b });
    },
    // The human asks an empire. Returns 'yes', 'no', or 'wait' when asked again too soon.
    propose(to) {
      const h = this.players[this.human], q = this.players[to];
      if (!h || !q || !q.alive || q.kind !== 'empire') return 'no';
      if (this.tick < (q.asked || 0)) return 'wait';
      q.asked = this.tick + 300;
      const strong = h.troops + h.cols * 5000 > q.troops * 0.45, big = this.share(q) > 0.35 || this.share(h) > 0.45;
      if (this.tick < h.shy || q.allies.size >= 2 || big || !strong || this.rng.next() < 0.12 * this.diff.aggro) return 'no';
      this.ally(h.id, to);
      return 'yes';
    },
    answer(yes) {
      const o = this.offer;
      this.offer = null;
      if (!o || !yes || !this.players[o.from].alive) return;
      this.ally(this.human, o.from);
    },
    stepAllies() {
      if (this.offer && (this.tick > this.offer.until || !this.players[this.offer.from].alive)) this.offer = null;
      for (const p of this.players) {
        if (!p || !p.allies.size) continue;
        for (const [id, until] of p.allies) {
          if (this.players[id].alive && p.alive && this.tick < until) continue;
          p.allies.delete(id);
          this.players[id].allies.delete(p.id);
          if (p.alive && this.players[id].alive && (id === this.human || p.id === this.human)) this.events.push({ k: 'allyEnd', x: this.players[id === this.human ? p.id : id].name });
        }
      }
    },
    aiDiplomacy(p, m) {
      if (p.allies.size >= 2 || this.share(p) > 0.3 || this.rng.next() > 0.02) return;
      const h = this.players[this.human];
      if (h && h.alive && !this.offer && m.get(h.id) && !this.allied(p.id, h.id) && !this.atWar(p.id, h.id) && this.tick > h.shy && this.rng.next() < 0.5) {
        this.offer = { from: p.id, until: this.tick + 200 };
        return;
      }
      for (const [o] of m) {
        const q = o ? this.players[o] : null;
        if (!q || q.kind !== 'empire' || q.allies.size >= 2 || this.allied(p.id, o) || this.atWar(p.id, o) || this.share(q) > 0.3) continue;
        this.ally(p.id, o);
        return;
      }
    },

    // ---------- every tick ----------
    stepBuild() {
      const tk = this.tick;
      for (const s of this.structs) {
        if (s.dead) continue;
        const p = this.players[s.owner];
        if (s.busy) {
          if (--s.busy) continue;
          s.level++;
          s.next = tk + 20;
          this.recount(p);
          if (s.owner === this.human) this.events.push({ k: 'built', s: s.key, n: s.level });
        }
        if (s.key === 'station' && tk >= s.next) { s.next = tk + Math.round((95 + this.rng.int(30)) / s.level); this.sendTrader(s); }
        else if (s.key === 'factory' && tk >= s.next) { s.next = tk + Math.round(85 / s.level); if (p.netDirty) this.buildLanes(p); this.sendConvoy(s); }
      }
      this.stepConvoys();
      this.stepTraders();
      if (tk % 10) return;
      this.structs = this.structs.filter(s => !s.dead);
      this.convoys = this.convoys.filter(s => !s.dead);
      this.traders = this.traders.filter(s => !s.dead);
      this.floats = this.floats.filter(f => tk - f.t < 20);
      for (const p of this.players) {
        if (!p) continue;
        if (p.netDirty) this.buildLanes(p);
        p.income = p.income * 0.88 + (1000 + p.earn) * 0.12;
        p.earn = 0;
      }
      this.stepAllies();
      for (const b of this.blasts) if (tk > b.until) for (const t of b.tiles) if (this.fallout[t] === b.mark) { this.fallout[t] = 0; this.dirty.push(t); }
      this.blasts = this.blasts.filter(b => tk <= b.until);
    },

    // ---------- bots ----------
    randomOwn(p, rim) {
      const S = this.sys;
      let k = this.rng.int(p.tiles), w = 0;
      while (w < this.W - 1 && (k -= p.pw[w]) >= 0) w++;
      const wd = S.worlds[w], b = p.bb, o = w * 4;
      if (!p.pw[w]) return -1;
      for (let i = 0; i < 40; i++) {
        const t = rim ? this.rng.pick(wd.rim) : wd.base + (b[o + 1] + this.rng.int(b[o + 3] - b[o + 1] + 1)) * wd.D + b[o] + this.rng.int(b[o + 2] - b[o] + 1);
        if (this.owner[t] === p.id) return t;
      }
      return -1;
    },
    aiBuild(p) {
      const T = p.tiles, n = k => this.countOf(p, k), lv = n('station') * 2;
      // [what, how many are wanted]; the one furthest behind goes first
      const want = [['factory', Math.min(8, 1 + T / 3500)], ['colony', Math.min(22, 1 + T / 1500)], ['station', Math.min(10, T / 2600)], ['defense', Math.min(9, T / 4200)],
        ['silo', T > 6000 ? Math.min(3, T / 15000 + 0.6) : 0], ['mdefense', T > 7000 ? Math.min(4, T / 14000) : 0], ['starship', Math.min(lv, 4, T / 6500)], ['destroyer', p.credits > 9 * M ? Math.min(lv, 1) : 0]];
      let best = null, bs = 1;
      want.push(...this.aiWants(p, T, n));
      for (const [k, w] of want) { const r = n(k) / Math.max(0.01, w); if (w >= 1 && r < bs) { bs = r; best = k; } }
      if (!best || p.credits < this.priceOf(p, best)) return;
      for (let i = 0; i < 6; i++) {
        const old = UG.STRUCT[best] && UG.STRUCT[best].levels && i < 3 && this.rng.next() < 0.45 ? p.own.filter(s => s.key === best && !this.canRaise(s)) : [];
        const t = old.length ? this.rng.pick(old).t : this.randomOwn(p, !!(UG.STRUCT[best] && UG.STRUCT[best].edge));
        if (t < 0) continue;
        if (UG.SPACE[best]) { this.buildSpace(p.id, best, this.sys.worldOf[t]); return; }
        if (UG.UNIT[best]) { const [x, y] = UG.tileXY(this.sys, t); this.buyShip(p.id, best, x, y); return; }
        if (typeof this.build(p.id, best, t) === 'object') return;
      }
    }
  });
})(window.UG);
