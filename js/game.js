'use strict';
// The match: factions, troops, attacks, dropships and the bots. Display units throughout.
// build.js, fleet.js and arsenal.js add structures, trade, alliances, warships, missiles and the late tools.
(function (UG) {
  const TICK = UG.TICKS_PER_SEC = 10;
  UG.WIN_SHARE = 0.8;
  const TN_COST = [6, 8, 11];        // troops per unclaimed tile, by terrain
  const TER_MULT = [1, 1.25, 1.6];   // how much harder each terrain is to take from someone
  const TER_SPEED = [1, 1.35, 1.8];  // how much of an attack's tick budget a tile uses
  const SHIP_SPEED = 7;              // space units per tick
  UG.MAX_SHIPS = 3;
  UG.HUMAN_COLOR = '#b05ae0';

  UG.DIFF = {
    // cool: ticks an empire waits before attacking the human again
    relaxed: { protect: 300, grow: 0.8, aggro: 0.5, bias: 0.5, cool: 600 },
    standard: { protect: 180, grow: 1, aggro: 1, bias: 1, cool: 300 },
    brutal: { protect: 120, grow: 1.2, aggro: 1.5, bias: 2, cool: 100 }
  };

  const EMPIRE_NAMES = ['Voyager', 'Pioneer', 'Apollo', 'Juno', 'Cassini', 'Hubble', 'Kepler', 'Galileo', 'Huygens', 'Rosetta', 'Viking', 'Mariner', 'Vostok', 'Soyuz', 'Artemis', 'Gemini', 'Orion', 'Vega', 'Sirius', 'Rigel', 'Polaris', 'Altair', 'Lyra', 'Antares'];
  const EMPIRE_SUFFIX = ['Union', 'League', 'Republic', 'Federation', 'Order', 'Collective', 'Alliance', 'Assembly', 'Commonwealth'];
  const EMPIRE_COLORS = ['#e53935', '#43a047', '#fdd835', '#fb8c00', '#00acc1', '#d81b60', '#7cb342', '#3949ab', '#f4511e', '#00897b', '#c0ca33', '#1e88e5', '#ec407a', '#26a69a', '#ffb300', '#5c6bc0'];
  const RAIDER_A = ['Rust', 'Ash', 'Dust', 'Iron', 'Grim', 'Pale', 'Red', 'Hollow', 'Silent', 'Broken', 'Stray', 'Feral', 'Cold', 'Static', 'Burnt', 'Scrap', 'Lone', 'Night', 'Copper', 'Void'];
  const RAIDER_B = ['Hawks', 'Moths', 'Drifters', 'Crows', 'Vipers', 'Rats', 'Lanterns', 'Raiders', 'Scavengers', 'Ghosts', 'Rovers', 'Nomads', 'Pirates', 'Mongrels', 'Vultures', 'Beetles', 'Owls', 'Sparrows', 'Shrikes', 'Gulls'];

  function hsl(h, s, l) {
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
    return '#' + [f(0), f(8), f(4)].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  // Min-heap of tiles by priority, for an attack's front line.
  class Heap {
    constructor() { this.p = new Float64Array(64); this.v = new Int32Array(64); this.size = 0; }
    push(v, p) {
      if (this.size === this.v.length) {
        const np = new Float64Array(this.size * 2), nv = new Int32Array(this.size * 2);
        np.set(this.p); nv.set(this.v); this.p = np; this.v = nv;
      }
      let i = this.size++;
      while (i > 0) {
        const j = (i - 1) >> 1;
        if (this.p[j] <= p) break;
        this.p[i] = this.p[j]; this.v[i] = this.v[j]; i = j;
      }
      this.p[i] = p; this.v[i] = v;
    }
    pop() {
      const top = this.v[0], n = --this.size;
      if (n > 0) {
        const p = this.p[n], v = this.v[n];
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= n) break;
          if (c + 1 < n && this.p[c + 1] < this.p[c]) c++;
          if (this.p[c] >= p) break;
          this.p[i] = this.p[c]; this.v[i] = this.v[c]; i = c;
        }
        this.p[i] = p; this.v[i] = v;
      }
      return top;
    }
  }

  class Game {
    constructor(opt) {
      this.opt = opt;
      this.diff = UG.DIFF[opt.difficulty] || UG.DIFF.standard;
      const S = this.sys = opt.system;
      this.W = S.worlds.length;
      this.owner = new Uint16Array(S.N);
      this.players = [null];
      this.attacks = [];
      this.ships = [];
      this.spawns = [];
      this.nextId = 1;
      this.tick = 0;
      this.phase = 'spawn';
      this.human = 0;
      this.protectEnd = 0;
      this.leader = 0;
      this.winner = 0;
      this.events = [];
      this.dirty = [];
      this.rng = new UG.RNG(opt.seed || 1);
      this.free = !!opt.free;  // free mode, see arsenal.js
      this.calm = this.free;   // rivals leave the human alone
      this.hitBy = 0;          // who set off the blast that is clearing land right now
      this.initBuild();
      this.initFleet();
      this.initArsenal();
      this.initBase();
      this.initOrbit();
      this.spawnAI();
    }

    // ---------- factions ----------
    addPlayer(kind, name, color) {
      const W = this.W;
      const p = {
        id: this.players.length, kind, name, color, rgb: UG.hexToRgb(color),
        troops: 2500, credits: 0, tiles: 0, alive: true,
        pw: new Int32Array(W), sx: new Float64Array(W), sy: new Float64Array(W), bb: new Int16Array(W * 4),
        next: 0, killedBy: 0, diedAt: 0, hitHuman: -99999
      };
      for (let w = 0; w < W; w++) p.bb.set([32767, 32767, -1, -1], w * 4);
      this.initPlayerBuild(p);
      this.players.push(p);
      return p;
    }

    cap(p) {
      const c = 10000 + 200 * Math.pow(p.tiles, 0.6);
      return p.kind === 'raider' ? c * 0.5 : c + p.cols * UG.COLONY_CAP;
    }
    growth(p) {
      let r = (10 + Math.pow(Math.max(0, p.troops) * 10, 0.73) / 4) * (1 - p.troops / this.cap(p));
      if (p.kind === 'raider') r *= 0.5;
      else if (p.kind === 'empire' && r > 0) r *= this.diff.grow;
      return r;
    }
    share(p) { return p.tiles / this.sys.total; }

    setOwner(t, id) {
      const S = this.sys, old = this.owner[t];
      if (old === id) return;
      const w = S.worldOf[t], wd = S.worlds[w], loc = t - wd.base, lx = loc % wd.D, ly = (loc - lx) / wd.D;
      if (old) {
        const q = this.players[old];
        q.tiles--; q.pw[w]--; q.sx[w] -= lx; q.sy[w] -= ly;
      }
      this.owner[t] = id;
      if (id) {
        const p = this.players[id], b = p.bb, o = w * 4;
        p.tiles++; p.pw[w]++; p.sx[w] += lx; p.sy[w] += ly;
        if (lx < b[o]) b[o] = lx;
        if (ly < b[o + 1]) b[o + 1] = ly;
        if (lx > b[o + 2]) b[o + 2] = lx;
        if (ly > b[o + 3]) b[o + 3] = ly;
      }
      if (id) this.fallout[t] = 0;
      this.dirty.push(t);
      const st = this.structAt.get(t);
      if (st) this.structLost(st, id);
      if (old && this.phase !== 'spawn') {
        const q = this.players[old];
        if (q.tiles === 0 && q.alive) this.eliminate(q, id || this.hitBy);
      }
    }

    eliminate(q, by) {
      q.alive = false; q.diedAt = this.tick; q.killedBy = by; q.troops = 0;
      for (const a of this.attacks) if (a.from === q.id) a.dead = true;
      for (const s of this.ships) if (s.from === q.id) s.dead = true;
      for (const s of this.fleet) if (s.owner === q.id) s.dead = true;
      const p = by ? this.players[by] : null;
      const loot = Math.floor(q.credits);
      if (p) p.credits += loot;
      q.credits = 0;
      if (q.id === this.human) this.events.push({ k: 'dead', by });
      else if (by && by === this.human) this.events.push({ k: 'conquered', x: q.name, c: loot });
      else if (q.kind === 'empire') this.events.push({ k: 'fell', x: q.name, y: p ? p.name : '' });
    }

    // ---------- spawning ----------
    randomTile(w) {
      for (let k = 0; k < 200; k++) {
        const t = w.base + this.rng.int(w.D) * w.D + this.rng.int(w.D);
        if (this.sys.solid[t]) return t;
      }
      return w.base + w.r * w.D + w.r;
    }
    claimBlob(p, t, rad) {
      const S = this.sys, w = S.worlds[S.worldOf[t]], loc = t - w.base, cx = loc % w.D, cy = (loc - cx) / w.D;
      const out = [];
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy > rad * rad + rad * 0.5) continue;
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= w.D || y >= w.D) continue;
          const tt = w.base + y * w.D + x;
          if (S.solid[tt] && !this.owner[tt]) { this.setOwner(tt, p.id); out.push(tt); }
        }
      }
      return out;
    }
    findSpot(w, minDist) {
      for (let k = 0; k < 80; k++) {
        const t = this.randomTile(w);
        if (this.owner[t]) continue;
        const [x, y] = UG.tileXY(this.sys, t);
        let ok = true;
        for (const s of this.spawns) if (s.w === w.id && (s.x - x) ** 2 + (s.y - y) ** 2 < minDist * minDist) { ok = false; break; }
        if (ok) return t;
      }
      return -1;
    }
    spawnAI() {
      const S = this.sys, rng = this.rng;
      const names = EMPIRE_NAMES.slice(), cols = EMPIRE_COLORS.slice();
      for (let i = names.length - 1; i > 0; i--) { const j = rng.int(i + 1); [names[i], names[j]] = [names[j], names[i]]; }
      let e = 0;
      for (const w of S.worlds) {
        for (let k = Math.round(w.size / 18000); k > 0; k--) {
          const t = this.findSpot(w, 36);
          if (t < 0) continue;
          const p = this.addPlayer('empire', names[e % names.length] + ' ' + rng.pick(EMPIRE_SUFFIX), cols[e % cols.length]);
          e++;
          this.claimBlob(p, t, 4);
          const [x, y] = UG.tileXY(S, t);
          this.spawns.push({ w: w.id, x, y });
        }
      }
      const used = {};
      for (const w of S.worlds) {
        for (let k = Math.round(w.size / 1700); k > 0; k--) {
          const t = this.findSpot(w, 11);
          if (t < 0) continue;
          let name = rng.pick(RAIDER_A) + ' ' + rng.pick(RAIDER_B);
          used[name] = (used[name] || 0) + 1;
          if (used[name] > 1) name += ' ' + used[name];
          const p = this.addPlayer('raider', name, hsl(rng.int(360), 0.1 + rng.next() * 0.12, 0.58 + rng.next() * 0.14));
          p.troops = 1500 + rng.int(1500);
          this.claimBlob(p, t, 3);
          const [x, y] = UG.tileXY(S, t);
          this.spawns.push({ w: w.id, x, y });
        }
      }
      for (const p of this.players) if (p) p.next = rng.int(30);
    }
    // How crowded a starting spot is: factions within 40 units on the same world.
    crowd(t) {
      const S = this.sys, w = S.worldOf[t], [x, y] = UG.tileXY(S, t);
      let n = 0;
      for (const s of this.spawns) if (s.w === w && !s.human && (s.x - x) ** 2 + (s.y - y) ** 2 < 1600) n++;
      return n;
    }
    // Places (or moves) the human's base. The match starts with start().
    deploy(t, name) {
      if (t < 0 || this.owner[t]) return false;
      let h = this.players[this.human];
      if (!h) { h = this.addPlayer('human', name, UG.HUMAN_COLOR); this.human = h.id; }
      for (const tt of this.humanSpawn || []) if (this.owner[tt] === h.id) this.setOwner(tt, 0);
      this.humanSpawn = this.claimBlob(h, t, 4);
      return true;
    }
    start() {
      this.phase = 'play';
      this.protectEnd = this.tick + this.diff.protect * TICK;
    }
    protectedNow() { return this.calm || this.tick < this.protectEnd; }

    // ---------- borders ----------
    // Who touches p, as counts of border tiles: m by owner, mw by owner*64+world. rim = tiles on an orbit edge.
    contacts(id, perWorld) {
      const S = this.sys, own = this.owner, nbr = S.nbr, p = this.players[id];
      const m = new Map(), mw = perWorld ? new Map() : null;
      let rim = 0;
      for (let w = 0; w < this.W; w++) {
        if (!p.pw[w]) continue;
        const wd = S.worlds[w], D = wd.D, b = p.bb, o = w * 4;
        for (let y = b[o + 1]; y <= b[o + 3]; y++) {
          let t = wd.base + y * D + b[o];
          for (let x = b[o]; x <= b[o + 2]; x++, t++) {
            if (own[t] !== id) continue;
            for (let k = 0; k < 4; k++) {
              const nb = nbr[t * 4 + k];
              if (nb < 0) { rim++; continue; }
              const q = own[nb];
              if (q === id) continue;
              m.set(q, (m.get(q) || 0) + 1);
              if (mw) mw.set(q * 64 + w, (mw.get(q * 64 + w) || 0) + 1);
            }
          }
        }
      }
      return { m, mw, rim };
    }

    // ---------- attacks ----------
    attackOf(from, to) {
      for (const a of this.attacks) if (!a.dead && a.from === from && a.to === to) return a;
      return null;
    }
    // Lower goes first: tiles near our middle on that world, with noise, and tiles we half surround.
    // Growing by distance keeps territories round instead of diamond shaped.
    prio(a, t) {
      const S = this.sys, nbr = S.nbr, own = this.owner, w = S.worldOf[t], wd = S.worlds[w], p = this.players[a.from];
      let c = 0;
      for (let k = 0; k < 4; k++) { const nb = nbr[t * 4 + k]; if (nb >= 0 && own[nb] === a.from) c++; }
      const n = p.pw[w] || 1, loc = t - wd.base, lx = loc % wd.D, ly = (loc - lx) / wd.D;
      return Math.hypot(lx - p.sx[w] / n, ly - p.sy[w] / n) + this.rng.next() * 3 - c * 1.2;
    }
    scanFront(a) {
      const S = this.sys, own = this.owner, nbr = S.nbr, p = this.players[a.from], q = a.to ? this.players[a.to] : null;
      for (let w = 0; w < this.W; w++) {
        if (!p.pw[w] || (q && !q.pw[w])) continue;
        const wd = S.worlds[w], D = wd.D, b = p.bb, o = w * 4;
        for (let y = b[o + 1]; y <= b[o + 3]; y++) {
          let t = wd.base + y * D + b[o];
          for (let x = b[o]; x <= b[o + 2]; x++, t++) {
            if (own[t] !== a.from) continue;
            for (let k = 0; k < 4; k++) {
              const nb = nbr[t * 4 + k];
              if (nb >= 0 && own[nb] === a.to) a.heap.push(nb, this.prio(a, nb));
            }
          }
        }
      }
    }
    // Sends troops from p's home pool against `to` (0 = unclaimed land). Returns the attack or null.
    launchAttack(from, to, troops) {
      const p = this.players[from];
      if (!p || !p.alive || from === to) return null;
      troops = Math.min(troops, p.troops);
      if (troops < 1) return null;
      const q = to ? this.players[to] : null;
      if (q && (!q.alive || this.allied(from, to))) return null;
      p.troops -= troops;
      const back = to ? this.attackOf(to, from) : null;
      if (back) {
        const m = Math.min(back.troops, troops);
        back.troops -= m; troops -= m;
        if (back.troops < 1) back.dead = true;
        if (troops < 1) return null;
      }
      let a = this.attackOf(from, to);
      if (a) { a.troops += troops; this.scanFront(a); return a; }
      a = { id: this.nextId++, from, to, troops, heap: new Heap(), wave: 0, dead: false };
      this.scanFront(a);
      if (!a.heap.size) { p.troops += troops; return null; }
      this.attacks.push(a);
      if (to && to === this.human) this.events.push({ k: 'attacked', x: p.name, n: troops });
      this.provoke(from, to);
      return a;
    }
    retreat(id) {
      const a = this.attacks.find(x => x.id === id && !x.dead);
      if (!a) return;
      this.players[a.from].troops += a.troops;
      a.troops = 0; a.dead = true;
    }
    // Is tile t within reach of one of q's defense posts?
    guarded(q, t) {
      const w = this.sys.worldOf[t], wd = this.sys.worlds[w], loc = t - wd.base, lx = loc % wd.D, x = wd.cx - wd.r + lx, y = wd.cy - wd.r + (loc - lx) / wd.D;
      for (const s of q.posts) if (s.w === w && (s.x - x) ** 2 + (s.y - y) ** 2 <= UG.DEFENSE_RANGE * UG.DEFENSE_RANGE) return true;
      return false;
    }
    stepAttack(a) {
      const P = this.players, att = P[a.from];
      if (!att.alive) { a.dead = true; return; }
      const def = a.to ? P[a.to] : null;
      if (def && !def.alive) { att.troops += a.troops; a.dead = true; return; }
      const S = this.sys, own = this.owner, nbr = S.nbr, ter = S.terrain;
      const size = Math.min(a.heap.size, 6000);
      let pts = def
        ? (0.8 + size * 0.03) * UG.clamp(0.35 + 0.65 * a.troops / Math.max(1, def.troops), 0.35, 1.8)
        : 1 + size * 0.05;
      while (pts > 0 && a.heap.size) {
        const t = a.heap.pop();
        if (own[t] !== a.to) continue;
        let adj = false;
        for (let k = 0; k < 4; k++) { const nb = nbr[t * 4 + k]; if (nb >= 0 && own[nb] === a.from) { adj = true; break; } }
        if (!adj) continue;
        const tr = ter[t];
        let cost = TN_COST[tr], loss = 0, slow = TER_SPEED[tr];
        if (def) {
          loss = def.troops / Math.max(1, def.tiles);
          cost = (3 + loss * 1.35) * TER_MULT[tr];
          if (def.posts.length && this.guarded(def, t)) { cost *= 5; slow *= 3; }
          if (this.tick < def.traitor) cost *= 0.6;
        }
        if (this.fallout[t]) { cost *= 3; slow *= 2; }
        if (a.troops < cost) { a.heap.size = 0; break; }
        a.troops -= cost;
        if (def) def.troops = Math.max(0, def.troops - loss);
        this.setOwner(t, a.from);
        a.lt = t;
        pts -= slow;
        for (let k = 0; k < 4; k++) {
          const nb = nbr[t * 4 + k];
          if (nb >= 0 && own[nb] === a.to) a.heap.push(nb, this.prio(a, nb));
        }
      }
      a.wave++;
      if (!a.heap.size || (def && !def.alive)) { att.troops += a.troops; a.troops = 0; a.dead = true; }
    }

    // ---------- dropships ----------
    shipsOf(id) { let n = 0; for (const s of this.ships) if (!s.dead && s.from === id) n++; return n; }
    // Rim tile of p nearest to a space point, or -1 when p holds no orbit edge.
    launchSpot(id, x, y) {
      const S = this.sys, p = this.players[id];
      let best = -1, bd = Infinity;
      for (let w = 0; w < this.W; w++) {
        if (!p.pw[w]) continue;
        for (const t of S.worlds[w].rim) {
          if (this.owner[t] !== id) continue;
          const [tx, ty] = UG.tileXY(S, t), d = (tx - x) ** 2 + (ty - y) ** 2;
          if (d < bd) { bd = d; best = t; }
        }
      }
      return best;
    }
    landingSpot(target) {
      const S = this.sys, w = S.worlds[S.worldOf[target]], [x, y] = UG.tileXY(S, target);
      let best = -1, bd = Infinity;
      for (const t of w.rim) {
        const [tx, ty] = UG.tileXY(S, t), d = (tx - x) ** 2 + (ty - y) ** 2;
        if (d < bd) { bd = d; best = t; }
      }
      return best;
    }
    // Returns the ship, or an error key: 'max', 'few', 'rim'.
    launchShip(from, target, troops) {
      const p = this.players[from], S = this.sys;
      if (this.shipsOf(from) >= UG.MAX_SHIPS) return 'max';
      troops = Math.min(troops, p.troops);
      if (troops < 50) return 'few';
      const dest = this.landingSpot(target), [dx, dy] = UG.tileXY(S, dest);
      const src = this.launchSpot(from, dx, dy), base = this.baseOf(p, 1);
      if (src < 0 && !base) return 'rim';
      p.troops -= troops;
      // from the edge of the own land, or from the Star Base when that is closer
      let [sx, sy] = src < 0 ? [base.x, base.y] : UG.tileXY(S, src);
      if (base && Math.hypot(base.x - dx, base.y - dy) < Math.hypot(sx - dx, sy - dy)) { sx = base.x; sy = base.y; }
      const s = { id: this.nextId++, from, troops, x: sx, y: sy, dest, tx: dx, ty: dy, to: this.owner[dest], dead: false };
      this.ships.push(s);
      if (s.to && s.to === this.human) this.events.push({ k: 'shipIncoming', x: p.name });
      if (!s.to || !this.allied(from, s.to)) this.provoke(from, s.to);
      return s;
    }
    land(s) {
      const p = this.players[s.from];
      if (!p.alive) return;
      const o = this.owner[s.dest];
      if (o === s.from || (o && this.allied(s.from, o))) { p.troops += s.troops; return; }
      const q = o ? this.players[o] : null, tr = this.sys.terrain[s.dest];
      let troops = s.troops;
      if (q) {
        const d = q.troops / Math.max(1, q.tiles);
        troops -= (3 + d * 1.35) * TER_MULT[tr] * (this.guarded(q, s.dest) ? 5 : 1);
        q.troops = Math.max(0, q.troops - d);
      } else troops -= TN_COST[tr];
      if (troops <= 0) return;
      this.setOwner(s.dest, s.from);
      this.booms.push({ x: s.tx, y: s.ty, r: 7, t: this.tick, dust: true });
      if (o === this.human) this.events.push({ k: 'shipLanded', x: p.name });
      if (s.from === this.human) this.events.push({ k: 'myShipLanded', x: q ? q.name : '' });
      p.troops += troops;
      if (!q || q.alive) this.launchAttack(s.from, o, troops);
    }
    stepShips() {
      for (const s of this.ships) {
        if (s.dead) continue;
        const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy);
        if (d <= SHIP_SPEED) { s.dead = true; this.land(s); }
        else { s.x += dx / d * SHIP_SPEED; s.y += dy / d * SHIP_SPEED; }
      }
    }

    // ---------- bots ----------
    homeOf(p) { let b = 0; for (let w = 1; w < this.W; w++) if (p.pw[w] > p.pw[b]) b = w; return b; }
    thinkRaider(p) {
      if (p.troops < this.cap(p) * 0.3) return;
      const { m } = this.contacts(p.id);
      if (m.get(0) && !this.attackOf(p.id, 0)) { this.launchAttack(p.id, 0, p.troops * 0.5); return; }
      if (this.rng.next() > 0.3 * this.diff.aggro) return;
      let best = 0, bs = 0;
      for (const [o, c] of m) {
        if (!o) continue;
        const q = this.players[o];
        if (q.kind === 'empire' || q.troops > p.troops * 0.9 || (this.calm && o === this.human)) continue;
        const s = c * p.troops / (q.troops + 300);
        if (s > bs) { bs = s; best = o; }
      }
      if (best && !this.attackOf(p.id, best)) this.launchAttack(p.id, best, p.troops * 0.45);
    }
    thinkEmpire(p) {
      const cap = this.cap(p), d = this.diff;
      if (p.troops < cap * 0.25) return;
      const { m, rim } = this.contacts(p.id);
      this.aiDiplomacy(p, m);
      if (m.get(0) && !this.attackOf(p.id, 0)) { this.launchAttack(p.id, 0, p.troops * 0.45); return; }
      if (p.troops < cap * 0.5) return;
      const pct = 0.3 + 0.15 * d.aggro;
      let best = 0, bs = 0;
      for (const [o, c] of m) {
        if (!o || this.attackOf(p.id, o) || this.allied(p.id, o)) continue;
        const q = this.players[o];
        if (q.kind === 'human' && (this.protectedNow() || this.tick - p.hitHuman < d.cool)) continue;
        if (p.troops * pct < q.troops * (q.kind === 'raider' ? 0.4 : 0.8)) continue;
        let s = Math.sqrt(c) * p.troops / (q.troops + 1000);
        s *= q.kind === 'raider' ? 2.2 : q.kind === 'human' ? 0.45 * d.bias : 0.45;
        if (s > bs) { bs = s; best = o; }
      }
      if (best && bs > 1 / d.aggro) {
        if (best === this.human) p.hitHuman = this.tick;
        this.launchAttack(p.id, best, p.troops * pct);
        return;
      }
      if ((rim || this.baseOf(p, 1)) && this.rng.next() < 0.25 * d.aggro) this.aiShip(p, pct);
    }
    aiShip(p, pct) {
      if (this.shipsOf(p.id)) return;
      const S = this.sys, home = S.worlds[this.homeOf(p)];
      let best = -1, bs = 0;
      for (let k = 0; k < 40; k++) {
        const w = S.worlds[this.rng.int(this.W)], t = this.randomTile(w), o = this.owner[t];
        if (o === p.id || (o && this.allied(p.id, o))) continue;
        const q = o ? this.players[o] : null;
        if (q && q.kind === 'human' && (this.protectedNow() || this.tick - p.hitHuman < this.diff.cool)) continue;
        let s = 1 / (1 + Math.hypot(w.cx - home.cx, w.cy - home.cy) / 800);
        if (!q) s *= 3;
        else {
          const dens = q.troops / Math.max(1, q.tiles);
          s *= p.troops * pct / (dens * 60 + 1000) * (q.kind === 'raider' ? 1.5 : q.kind === 'human' ? this.diff.bias : 0.6);
        }
        if (s > bs) { bs = s; best = t; }
      }
      if (best < 0) return;
      if (this.owner[best] === this.human) p.hitHuman = this.tick;
      this.launchShip(p.id, best, p.troops * pct);
    }

    // ---------- the tick ----------
    step() {
      if (this.phase !== 'play') return;
      this.tick++;
      this.stepOrbit();
      for (let i = 1; i < this.players.length; i++) {
        const p = this.players[i];
        if (!p.alive) continue;
        p.troops = Math.max(0, p.troops + this.growth(p) / TICK);
        p.credits += 1000 / TICK;
      }
      if (this.free && this.human && this.players[this.human].alive) { const h = this.players[this.human]; h.credits = 1e9; h.peak = 1; }
      this.stepBuild();
      this.stepFleet();
      this.stepBases();
      this.stepShells();
      this.stepWrecks();
      this.stepMissiles();
      this.stepArsenal();
      for (const a of this.attacks) if (!a.dead) this.stepAttack(a);
      this.stepShips();
      for (let i = 1; i < this.players.length; i++) {
        const p = this.players[i];
        if (!p.alive || p.kind === 'human' || this.tick < p.next) continue;
        p.next = this.tick + (p.kind === 'empire' ? 14 + this.rng.int(14) : 22 + this.rng.int(30));
        if (p.kind === 'raider') { this.thinkRaider(p); continue; }
        this.thinkEmpire(p);
        if (this.tick >= p.nextBuild) { p.nextBuild = this.tick + Math.round((24 + this.rng.int(26)) / this.diff.aggro); this.aiBuild(p); }
        this.aiFleet(p);
        this.aiNuke(p);
        this.aiArms(p);
      }
      this.attacks = this.attacks.filter(a => !a.dead);
      if (this.tick % 20 === 0) this.ships = this.ships.filter(s => !s.dead);
      if (this.tick % 10 === 0) this.checkWin();
    }
    ranking() {
      return this.players.filter(p => p && p.alive).sort((a, b) => b.tiles - a.tiles);
    }
    checkWin() {
      const over = !this.free;
      let lead = null;
      for (const p of this.players) if (p && p.alive && (!lead || p.tiles > lead.tiles)) lead = p;
      this.leader = lead ? lead.id : 0;
      if (over && lead && lead.tiles >= this.sys.total * UG.WIN_SHARE) {
        this.phase = 'over';
        this.winner = lead.id;
        this.events.push({ k: 'win', id: lead.id });
      }
    }
  }
  UG.Game = Game;
})(window.UG);
