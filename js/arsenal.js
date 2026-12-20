'use strict';
// The ten late tools that open as an empire grows, plus the two disasters. Extends Game.
(function (UG) {
  const K = 1000, M = 1e6;
  // share: the part of all land you must once have held for it to open. The basic ten are always open.
  UG.UNLOCK = { reinforce: 0.015, shield: 0.025, miner: 0.04, barge: 0.055, laser: 0.07, base: 0.08, blackhole: 0.09, superd: 0.11, orbital: 0.13, dyson: 0.16, pdest: 0.2 };
  UG.UNLOCK_ORDER = Object.keys(UG.UNLOCK);

  UG.STRUCT.shield = { price: [M, 2 * M, 3 * M], time: 80, levels: true, max: 3 };
  UG.STRUCT.miner = { price: [150 * K, 300 * K, 600 * K, M], time: 50, levels: true, edge: true };
  UG.STRUCT.laser = { price: [6 * M], time: 100, levels: false, one: true };
  UG.STRUCT.station.edge = true;
  UG.UNIT.barge = { price: [2 * M], hull: 3000, dmg: 0, speed: 3 };
  UG.UNIT.superd = { price: [15 * M], hull: 12000, dmg: 750, speed: 2 };
  UG.UNIT.drone = { price: [0], hull: 250, dmg: 80, speed: 5.4 };
  UG.NUKE.blackhole = { price: [10 * M], outer: 40, inner: 40, speed: 6 };
  UG.HOLE_PULL = 170;
  UG.NUKE.meteor = { price: [0], outer: 8, inner: 5, speed: 9 };
  // things without a place on the ground
  UG.SPACE = { orbital: { price: [12 * M], time: 100 }, dyson: { price: [15 * M], time: 150, hull: 6000 }, pdest: { price: [50 * M], hull: 20000 }, reinforce: { price: [500 * K] } };
  // a laser shot in ticks: gathering power, the beam, cooling down
  UG.ZAP = { charge: 7, beam: 8, cool: 12 };
  UG.LASER = { laser: { range: 800, reload: 150 }, orbital: { range: Infinity, reload: 200 } };
  UG.DYSON_PAY = 70 * K;
  UG.MINER_PAY = 40 * K;
  UG.BARGE_RANGE = 60;
  UG.BELT_R = 790;
  UG.shieldRange = lv => 45 + lv * 15;
  const ROCKS = 46, WANDER = 7, OUT = 1950, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(UG.Game.prototype, {
    initArsenal() {
      this.miners = [];
      this.sats = [];
      this.dysons = [];
      this.holes = [];
      this.doom = [];
      this.beams = [];
      this.zaps = [];
      this.cracks = new Map();
      this.rocks = [];
      for (let i = 0; i < ROCKS; i++) this.addRock(false);
      this.disaster = null;
      this.nextDisaster = 0;
      this.bigNext = 0;
    },
    // Free mode: the human never waits, never runs out, and opens everything.
    easy(pid) { return this.free && pid === this.human; },
    callDisaster(k) {
      if (this.disaster) return false;
      const h = this.human;
      this.disaster = k === 'meteor' ? { k, at: this.tick + 30, left: 12, aim: [h, h] } : { k, at: this.tick + 30, left: 50 };
      this.events.push({ k: 'disaster', n: k });
      return true;
    },
    // Hands a whole world to the human, buildings and all.
    giveWorld(w) {
      const wd = this.sys.worlds[w], h = this.human, said = this.events.length;
      for (let i = 0; i < wd.D * wd.D; i++) { const t = wd.base + i; if (this.sys.solid[t] && this.owner[t] !== h) this.setOwner(t, h); }
      this.events.length = said; // a gift needs no list of who was pushed out
      this.players[h].troops = this.cap(this.players[h]);
    },
    unlocked(p, key) { return this.easy(p.id) || !UG.UNLOCK[key] || p.peak >= UG.UNLOCK[key]; },
    grow(p) {
      const before = p.peak, now = this.share(p);
      if (now <= before) return;
      p.peak = now;
      if (p.id === this.human) for (const k of UG.UNLOCK_ORDER) if (before < UG.UNLOCK[k] && now >= UG.UNLOCK[k]) this.events.push({ k: 'unlock', s: k });
    },

    // ---------- shields ----------
    // A working shield of someone else that covers a point on world w. lv: the least level that will do.
    shieldAt(w, x, y, by, lv) {
      for (const s of this.structs) {
        if (s.dead || s.key !== 'shield' || s.w !== w || s.level < (lv || 1) || (by && (s.owner === by || this.allied(s.owner, by)))) continue;
        if (Math.hypot(s.x - x, s.y - y) <= UG.shieldRange(s.level)) return s;
      }
      return null;
    },
    absorb(s, x, y) {
      s.flash = this.tick;
      this.booms.push({ x, y, r: 5, t: this.tick, shield: true });
    },

    // ---------- lasers ----------
    // The human's or a bot's weapon of this kind, if it is built: a turret or a satellite.
    gunOf(p, key) {
      return key === 'base' ? this.baseOf(p, 5) : key === 'laser' ? p.own.find(s => s.key === 'laser' && s.level) : this.sats.find(s => !s.dead && s.owner === p.id && !s.busy);
    },
    gunWait(p, key) { const g = this.gunOf(p, key); return g ? Math.max(0, (g.ready || 0) - this.tick) : Infinity; },
    fireLaser(pid, key, t) {
      const p = this.players[pid], g = this.gunOf(p, key), o = this.owner[t];
      if (!g) return 'not_built';
      if (this.gunWait(p, key)) return 'reloading_gun';
      if (o === pid) return 'own_target';
      const S = this.sys, [tx, ty] = UG.tileXY(S, t), w = S.worldOf[t], wd = S.worlds[w];
      if (Math.hypot(g.x - tx, g.y - ty) > UG.LASER[key].range) return 'range';
      if (o && this.allied(pid, o)) this.breakAlly(pid, o);
      this.provoke(pid, o);
      g.ready = this.tick + (this.easy(pid) ? 8 : UG.LASER[key].reload);
      // the turret's beam cuts across the target, the satellite's stays on it and widens
      const spots = key === 'orbital' ? [[0, 0, 5], [0, 0, 7], [0, 0, 9], [0, 0, 10]] : key === 'base' ? [[0, 0, 6], [0, 0, 10], [0, 0, 13], [0, 0, 15]] : [], a = this.rng.next() * 6.28, bend = (this.rng.next() - 0.5) * 8;
      if (key === 'laser') for (let i = -3; i <= 3; i++) { const u = i * 4.4, v = bend * (i * i / 9 - 0.3) * (i ? 1 : 0); spots.push([Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v, i ? 3 : 4]); }
      this.zaps.push({ gun: g, key, by: pid, w, tx, ty, t0: this.tick, spots, i: 0 });
      if (o === this.human && pid !== this.human) this.events.push({ k: 'laserHit', x: p.name, s: key });
      return g;
    },
    stepZaps() {
      const Z = UG.ZAP;
      for (const q of this.zaps) {
        const age = this.tick - q.t0 - Z.charge;
        if (q.i >= q.spots.length || age < 0) { if (age < 0 && (q.gun.dead || q.gun.owner !== q.by)) q.dead = true; continue; }
        if (q.i > age * q.spots.length / Z.beam) continue;
        const [dx, dy, r] = q.spots[q.i++], x = q.tx + dx, y = q.ty + dy, wd = this.sys.worlds[q.w], s = this.shieldAt(q.w, x, y, q.by);
        if (s) this.absorb(s, x, y);
        else { this.blast(wd, Math.round(x - wd.cx + wd.r), Math.round(y - wd.cy + wd.r), r, r, q.by); this.booms.push({ x, y, r: r * 1.3, t: this.tick }); }
        if (q.i === q.spots.length && q.by === this.human) this.events.push({ k: 'laserDone', s: q.key });
      }
      this.zaps = this.zaps.filter(q => !q.dead && this.tick - q.t0 < Z.charge + Z.beam + Z.cool);
    },

    // ---------- things in space ----------
    // Puts an orbital laser over world w, or a Dyson sphere around the sun.
    buildSpace(pid, key, w) {
      const p = this.players[pid], d = UG.SPACE[key];
      if (!this.unlocked(p, key)) return 'locked';
      if (this.countOf(p, key)) return 'one_only';
      if (key === 'orbital' && !p.pw[w]) return 'not_own';
      const price = this.priceOf(p, key);
      if (p.credits < price) return 'poor';
      p.credits -= price;
      const o = { id: this.nextId++, key, owner: pid, w, a: this.rng.next() * 6.28, x: 0, y: 0, busy: this.easy(pid) ? 8 : d.time, busyMax: this.easy(pid) ? 8 : d.time, hull: d.hull || 1, max: d.hull || 1, dead: false };
      (key === 'orbital' ? this.sats : this.dysons).push(o);
      this.moveSpace();
      return o;
    },
    moveSpace() {
      for (const s of this.sats) {
        const w = this.sys.worlds[s.w];
        s.a += 0.004;
        s.x = w.cx + Math.cos(s.a) * (w.r + 17); s.y = w.cy + Math.sin(s.a) * (w.r + 17);
      }
      this.dysons.forEach((s, i) => { s.a += 0.0025; const r = UG.SUN_R + 34 + (i % 3) * 13; s.ring = r; s.x = Math.cos(s.a) * r; s.y = Math.sin(s.a) * r; });
    },
    stepSpace() {
      this.moveSpace();
      this.stepZaps();
      for (const s of this.sats) if (!s.dead && !this.players[s.owner].pw[s.w]) { s.dead = true; if (s.owner === this.human) this.events.push({ k: 'lost', s: 'orbital' }); }
      for (const s of [...this.sats, ...this.dysons]) {
        if (s.dead) continue;
        const p = this.players[s.owner];
        if (!p.alive) { s.dead = true; continue; }
        if (s.busy) { if (!--s.busy && s.owner === this.human) this.events.push({ k: 'built', s: s.key, n: 1 }); } else if (s.key === 'dyson') this.pay(p, UG.DYSON_PAY / UG.TICKS_PER_SEC);
      }
      if (this.tick % 10) return;
      this.sats = this.sats.filter(s => !s.dead);
      this.dysons = this.dysons.filter(s => !s.dead);
      this.beams = this.beams.filter(b => this.tick - b.t < 12);
    },

    // ---------- reinforcements ----------
    reinforceWait(p) { return Math.max(0, p.reinf - this.tick); },
    reinforce(pid) {
      const p = this.players[pid];
      if (!this.unlocked(p, 'reinforce')) return 'locked';
      if (this.reinforceWait(p)) return 'reloading_gun';
      const price = this.priceOf(p, 'reinforce'), cap = this.cap(p);
      if (p.troops >= cap * 0.98) return 'full';
      if (p.credits < price) return 'poor';
      p.credits -= price;
      p.troops = Math.min(cap, p.troops + cap * 0.2);
      p.reinf = this.tick + (this.easy(pid) ? 5 : 300);
      return p;
    },

    // ---------- asteroids and miners ----------
    // out: a wanderer from beyond the map, worth more. near: an angle in the belt to appear at.
    addRock(out, near) {
      const r = this.rng, a = near == null ? r.next() * 6.283 : near + (r.next() - 0.5) * 0.5;
      const o = { id: this.nextId++, x: 0, y: 0, vx: 0, vy: 0, a, d: UG.BELT_R + (r.next() - 0.5) * 90, out, k: r.int(8), size: 8 + r.next() * 5, gold: r.next() < (out ? 0.35 : 0.06), by: 0, gone: false };
      if (out) {
        // in from the dark on a line that passes somewhere near the middle
        const to = r.next() * 6.283, q = 250 + r.next() * 1000, v = 1.1 + r.next() * 1.1;
        o.x = Math.cos(a) * OUT; o.y = Math.sin(a) * OUT; o.size += 4;
        const dx = Math.cos(to) * q - o.x, dy = Math.sin(to) * q - o.y, l = Math.hypot(dx, dy);
        o.vx = dx / l * v; o.vy = dy / l * v;
      } else { o.x = Math.cos(a) * o.d; o.y = Math.sin(a) * o.d; }
      o.value = UG.MINER_PAY * (o.gold ? 4 : 1) * (out ? 1.5 : 1);
      this.rocks.push(o);
      return o;
    },
    stepRocks() {
      let belt = 0, out = 0;
      for (const o of this.rocks) {
        if (o.out) { out++; o.x += o.vx; o.y += o.vy; if (!o.by && Math.hypot(o.x, o.y) > OUT + 20) o.gone = true; } else { belt++; o.a += 0.0004; o.x = Math.cos(o.a) * o.d; o.y = Math.sin(o.a) * o.d; }
      }
      if (this.tick % 12 === 0 && belt < ROCKS) this.addRock(false);
      if (this.tick % 70 === 0 && out < WANDER) this.addRock(true);
      if (this.tick % 10 === 0) this.rocks = this.rocks.filter(o => !o.gone);
    },
    // The closest free rock, with richer ones counted as closer. If others took them all, one turns up in the belt.
    findRock(s) {
      let best = null, bs = Infinity;
      for (const o of this.rocks) {
        if (o.by || o.gone) continue;
        const v = dist(s, o) / Math.sqrt(o.value / UG.MINER_PAY);
        if (v < bs) { bs = v; best = o; }
      }
      return best || this.addRock(false, Math.atan2(s.y, s.x));
    },
    sendMiner(s) {
      let n = 0;
      for (const m of this.miners) if (!m.dead && m.owner === s.owner) n++;
      if (n >= 14) return;
      const o = this.findRock(s);
      o.by = this.nextId;
      this.miners.push({ id: this.nextId++, owner: s.owner, home: s, x: s.x, y: s.y, a: 0, tx: o.x, ty: o.y, rock: o, back: false, wait: 0, value: 5 * K, dead: false });
    },
    stepMiners() {
      this.stepRocks();
      for (const m of this.miners) {
        if (m.dead) { if (!m.back && m.rock.by === m.id) m.rock.by = 0; continue; }
        if (m.home.dead || m.home.owner !== m.owner) { m.dead = true; if (!m.back) m.rock.by = 0; continue; }
        if (m.wait) {
          // latched on: drifts along with the rock while cutting it loose
          m.x = m.rock.x + m.gx; m.y = m.rock.y + m.gy;
          if (++m.wait > 20) { m.back = true; m.value = m.rock.value; m.rock.gone = true; m.wait = 0; }
          continue;
        }
        if (!m.back) { m.tx = m.rock.x; m.ty = m.rock.y; } else { m.tx = m.home.x; m.ty = m.home.y; }
        const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy), v = m.back ? 4.5 : 6, stop = m.back ? v : 11;
        m.a = Math.atan2(dy, dx);
        if (d > stop) { m.x += dx / d * Math.min(v, d - stop + 0.5); m.y += dy / d * Math.min(v, d - stop + 0.5); continue; }
        if (!m.back) { m.wait = 1; m.gx = m.x - m.rock.x; m.gy = m.y - m.rock.y; continue; }
        m.dead = true;
        this.pay(this.players[m.owner], m.value);
        m.home.got = this.tick;
        if (m.owner === this.human) this.floats.push({ x: m.x, y: m.y, n: m.value, t: this.tick, gold: m.rock.gold });
      }
      if (this.tick % 10 === 0) this.miners = this.miners.filter(m => !m.dead);
    },

    // ---------- black holes ----------
    // One can open on land or in open space. It eats the land of every world it touches.
    openHole(m) {
      let s = null;
      for (const w of this.sys.worlds) if (!s && Math.hypot(w.cx - m.tx, w.cy - m.ty) < w.r + UG.NUKE.blackhole.outer) s = this.shieldAt(w.id, m.tx, m.ty, m.owner, 3);
      if (s) { this.absorb(s, m.tx, m.ty); if (s.owner === this.human) this.events.push({ k: 'nukeStopped' }); else if (m.owner === this.human) this.events.push({ k: 'nukeLost', x: this.players[s.owner].name }); return; }
      this.holes.push({ x: m.tx, y: m.ty, by: m.owner, r: 2, age: 0, hurt: false, ate: 0 });
      if (m.owner === this.human) this.events.push({ k: 'nukeDone', n: 'blackhole' });
    },
    stepHoles() {
      const R = UG.NUKE.blackhole.outer, PULL = UG.HOLE_PULL;
      for (const h of this.holes) {
        h.age++;
        if (h.age <= 60) {
          const r = h.r = 2 + (R - 2) * h.age / 60, q = Math.round(r);
          if (h.age % 4 === 0) {
            for (const w of this.sys.worlds) {
              if (Math.hypot(w.cx - h.x, w.cy - h.y) > w.r + r + 1) continue;
              const hurt = this.blast(w, Math.round(h.x - w.cx + w.r), Math.round(h.y - w.cy + w.r), q, q, h.by, true);
              if (hurt.has(this.human) && h.by !== this.human && !h.hurt) { h.hurt = true; this.events.push({ k: 'nukeHit', x: this.nameOf(h.by) }); }
            }
          }
        } else h.r = R * Math.max(0, 1 - (h.age - 60) / 25);
        // everything that flies near is dragged in
        for (const l of [this.fleet, this.traders, this.ships, this.miners]) {
          for (const s of l) {
            if (s.dead) continue;
            const dx = h.x - s.x, dy = h.y - s.y, d = Math.hypot(dx, dy);
            if (d > PULL) continue;
            if (d < 9) {
              s.dead = true;
              if (UG.UNIT[s.key]) { if (s.owner === this.human) this.events.push({ k: 'lostShip', s: s.key, x: this.nameOf(h.by) }); else h.ate++; }
              continue;
            }
            const v = 7 * (1 - d / (PULL + 20));
            s.x += dx / d * v; s.y += dy / d * v;
          }
        }
        // free asteroids as well
        for (const o of this.rocks) {
          if (o.by || o.gone) continue;
          const dx = h.x - o.x, dy = h.y - o.y, d = Math.hypot(dx, dy);
          if (d > PULL) continue;
          if (d < 12) { o.gone = true; continue; }
          const v = 9 * (1 - d / (PULL + 20));
          o.x += dx / d * v; o.y += dy / d * v;
          if (!o.out) { o.a = Math.atan2(o.y, o.x); o.d = Math.hypot(o.x, o.y); }
        }
        // the giants are too heavy to drag, so it tears at them instead
        for (const o of [...this.dysons, ...this.doom, ...this.bases]) {
          if (o.dead || Math.hypot(h.x - o.x, h.y - o.y) > h.r + 25) continue;
          o.hull -= 320;
          if (o.hull <= 0) { o.dead = true; this.booms.push({ x: o.x, y: o.y, r: 26, t: this.tick }); if (o.owner !== this.human) h.ate++; }
        }
        if (h.age === 85 && h.by === this.human && h.ate) this.events.push({ k: 'holeAte', n: h.ate });
      }
      this.holes = this.holes.filter(h => h.age < 85);
    },

    // ---------- the planet destroyer ----------
    launchDoom(pid, w) {
      const p = this.players[pid], st = this.portsOf(p, 3), wd = this.sys.worlds[w];
      if (!this.unlocked(p, 'pdest')) return 'locked';
      if (!st.length) return 'need_station';
      if (!this.easy(pid) && this.doom.some(d => !d.dead && d.owner === pid)) return 'one_only';
      const price = this.priceOf(p, 'pdest');
      if (p.credits < price) return 'poor';
      p.credits -= price;
      const at = this.nearest(st, wd.cx, wd.cy);
      const d = { id: this.nextId++, key: 'pdest', owner: pid, w, x: at.x, y: at.y, a: 0, hull: UG.SPACE.pdest.hull, max: UG.SPACE.pdest.hull, state: 'go', t0: 0, dead: false };
      this.doom.push(d);
      const h = this.players[this.human];
      if (h && pid !== h.id) this.events.push({ k: h.pw[w] ? 'doomMe' : 'doomSeen', x: p.name, w });
      return d;
    },
    stepDoom() {
      for (const d of this.doom) {
        if (d.dead) continue;
        const wd = this.sys.worlds[d.w], dx = wd.cx - d.x, dy = wd.cy - d.y, far = Math.hypot(dx, dy), stop = wd.r + 80;
        if (!this.players[d.owner].alive) { d.dead = true; continue; }
        d.a = Math.atan2(dy, dx);
        if (d.state === 'go') {
          if (far > stop + 3) { d.x += dx / far * 3; d.y += dy / far * 3; } else if (far < stop - 3) { d.x -= dx / (far || 1) * 3; d.y -= dy / (far || 1) * 3; } else { d.state = 'charge'; d.t0 = this.tick; this.events.push({ k: 'doomCharge', w: d.w, x: this.nameOf(d.owner), mine: d.owner === this.human }); }
          continue;
        }
        const age = this.tick - d.t0;
        if (d.state === 'charge') { if (age >= (this.easy(d.owner) ? 40 : 120)) { d.state = 'fire'; d.t0 = this.tick; this.events.push({ k: 'doomFire', w: d.w }); } continue; }
        // 120 warheads in six seconds; only shielded land is spared
        if (age < 60) {
          const r = Math.max(3, Math.round(wd.r * 0.11));
          for (let i = 0; i < 2; i++) {
            const t = this.randomTile(wd), [x, y] = UG.tileXY(this.sys, t), s = this.shieldAt(d.w, x, y), loc = t - wd.base, cx = loc % wd.D;
            if (s) { this.absorb(s, x, y); continue; }
            this.blast(wd, cx, (loc - cx) / wd.D, r, Math.round(r * 0.7), d.owner);
            this.booms.push({ x, y, r: r * 1.1, t: this.tick });
          }
        } else if (age === 60) this.cracks.set(d.w, this.tick);
        else if (age > 90) { d.dead = true; this.booms.push({ x: d.x, y: d.y, r: 20, t: this.tick, warp: true }); }
      }
      if (this.tick % 10 === 0) this.doom = this.doom.filter(d => !d.dead);
      if (this.tick % 50 === 0) for (const [w, t] of this.cracks) if (this.tick - t > 3000) this.cracks.delete(w);
    },

    // ---------- disasters ----------
    stepDisaster() {
      if (this.free && !this.disaster) return; // in free mode they come at the push of a button
      const gap = { relaxed: 2600, standard: 2000, brutal: 1500 }[this.opt.difficulty] || 2000, D = this.disaster;
      if (!this.nextDisaster) this.nextDisaster = this.protectEnd + gap * 0.6;
      if (!D) {
        if (this.tick < this.nextDisaster) return;
        this.nextDisaster = this.tick + gap + this.rng.int(700);
        if (this.rng.next() < 0.55) {
          const live = this.players.filter(p => p && p.alive && p.kind !== 'raider');
          if (!live.length) return;
          const army = live.reduce((a, b) => (b.troops > a.troops ? b : a)), rich = live.reduce((a, b) => (b.credits > a.credits ? b : a));
          this.disaster = { k: 'meteor', at: this.tick + 100, left: 12, aim: [army.id, rich.id] };
        } else this.disaster = { k: 'flare', at: this.tick + 120, left: 50 };
        this.events.push({ k: 'disaster', n: this.disaster.k });
        return;
      }
      if (this.tick < D.at) return;
      if (D.left > 0 && D.k === 'meteor' && this.tick % 3 === 0) {
        const p = this.players[D.aim[D.left % 2]];
        D.left--;
        const t = p.alive ? this.randomOwn(p) : -1;
        if (t >= 0) {
          const [tx, ty] = UG.tileXY(this.sys, t), a = this.rng.next() * 6.28, len = 620 + this.rng.next() * 160;
          this.missiles.push({ id: this.nextId++, owner: 0, key: 'meteor', t, w: this.sys.worldOf[t], to: p.id, sx: tx + Math.cos(a) * len, sy: ty + Math.sin(a) * len, tx, ty, len, d: 0, x: tx + Math.cos(a) * len, y: ty + Math.sin(a) * len, a: a + Math.PI, rock: this.rng.int(8), dead: false });
        }
      } else if (D.left > 0 && D.k === 'flare') {
        D.left--;
        let k = this.rng.int(this.sys.total), w = 0;
        while ((k -= this.sys.worlds[w].size) >= 0) w++;
        const wd = this.sys.worlds[w], t = this.randomTile(wd), [x, y] = UG.tileXY(this.sys, t), s = this.shieldAt(w, x, y), loc = t - wd.base, cx = loc % wd.D, a = Math.atan2(y, x);
        this.beams.push({ x: Math.cos(a) * UG.SUN_R, y: Math.sin(a) * UG.SUN_R, tx: x, ty: y, c: '#ffc04a', w: 5, t: this.tick, flare: true });
        if (s) this.absorb(s, x, y);
        else { this.blast(wd, cx, (loc - cx) / wd.D, 4, 3, 0); this.booms.push({ x, y, r: 5, t: this.tick }); }
      }
      if (D.left <= 0 && !this.missiles.some(m => !m.dead && m.key === 'meteor')) this.disaster = null;
    },

    stepArsenal() {
      for (const s of this.structs) if (!s.dead && s.key === 'miner' && s.level && this.tick >= s.next) { s.next = this.tick + Math.round(100 / s.level); this.sendMiner(s); }
      // super destroyers keep five drones around them
      for (const s of this.fleet) {
        if (s.dead) continue;
        if (s.key === 'drone') { if (s.mother.dead) s.dead = true; else { const a = this.tick * 0.03 + s.id * 1.3; s.px = s.mother.x + Math.cos(a) * 24; s.py = s.mother.y + Math.sin(a) * 24; } continue; }
        if (s.key !== 'superd' || this.tick < (s.nextDrone || 0)) continue;
        s.nextDrone = this.tick + 600;
        let n = 0;
        for (const q of this.fleet) if (!q.dead && q.mother === s) n++;
        if (n >= 5) continue;
        const u = UG.UNIT.drone;
        this.fleet.push({ id: this.nextId++, key: 'drone', owner: s.owner, mother: s, x: s.x, y: s.y, px: s.x, py: s.y, a: s.a, hull: u.hull, max: u.hull, dmg: u.dmg, kills: 0, rank: 0, state: 'move', foe: null, dead: false });
      }
      this.stepMiners();
      this.stepSpace();
      this.stepHoles();
      this.stepDoom();
      this.stepDisaster();
      if (this.tick % 10 === 0) for (const p of this.players) if (p && p.alive) this.grow(p);
    },
    nameOf(id) { return this.players[id] ? this.players[id].name : ''; },

    // ---------- bots ----------
    aiWants(p, T, n) {
      const c = p.credits, w = [['miner', T > 5000 ? Math.min(4, T / 8000) : 0], ['shield', T > 8000 ? Math.min(3, T / 14000) : 0], ['laser', c > 8 * M ? 1 : 0], ['orbital', c > 16 * M ? 1 : 0], ['dyson', c > 20 * M ? 1 : 0],
        ['barge', c > 8 * M && n('starship') > 1 ? 1 : 0], ['superd', c > 25 * M ? 1 : 0]];
      return w.filter(x => this.unlocked(p, x[0]));
    },
    // May this bot use something heavy on the human right now?
    mayHitHuman(p) {
      const d = this.diff;
      return !this.protectedNow() && this.tick > this.protectEnd + 1200 && this.tick - (this.nukedHuman || -9999) > 900 / d.bias;
    },
    aiArms(p) {
      const d = this.diff, h = this.players[this.human], r = this.rng;
      if (p.troops < this.cap(p) * 0.45 && p.credits > 3 * M && !this.reinforceWait(p)) this.reinforce(p.id);
      const pick = heavy => {
        const foes = this.players.filter(q => q && q.alive && q.id !== p.id && q.kind !== 'raider' && q.own.length && !this.allied(p.id, q.id) && (q !== h || (this.mayHitHuman(p) && (!heavy || (d !== UG.DIFF.relaxed && (d === UG.DIFF.brutal || this.share(h) > 0.22))))));
        if (!foes.length) return null;
        const lead = this.players[this.leader];
        return lead && foes.includes(lead) && r.next() < 0.6 ? lead : r.pick(foes);
      };
      this.aiBase(p);
      for (const key of ['laser', 'orbital', 'base']) {
        if (this.gunWait(p, key) || r.next() > 0.12 * d.aggro) continue;
        const q = pick(false);
        if (!q) continue;
        const near = key === 'orbital' ? q.own : q.own.filter(s => dist(s, this.gunOf(p, key)) < UG.LASER[key].range);
        if (near.length && typeof this.fireLaser(p.id, key, r.pick(near).t) === 'object' && q === h) this.nukedHuman = this.tick;
      }
      if (this.tick < this.bigNext) return;
      if (p.credits > 60 * M && this.unlocked(p, 'pdest') && r.next() < 0.03 * d.aggro) {
        const q = pick(true);
        if (!q) return;
        const w = this.homeOf(q);
        if (p.pw[w] > this.sys.worlds[w].size * 0.15 || (h && h.pw[w] > this.sys.worlds[w].size * 0.1 && q !== h)) return;
        if (typeof this.launchDoom(p.id, w) === 'object') { this.bigNext = this.tick + 2400; if (q === h) this.nukedHuman = this.tick; }
      } else if (p.credits > 18 * M && this.unlocked(p, 'blackhole') && this.silosReady(p) && r.next() < 0.03 * d.aggro) {
        const q = pick(true);
        if (q && typeof this.launchNuke(p.id, 'blackhole', r.pick(q.own).t) === 'object') { this.bigNext = this.tick + 500; if (q === h) this.nukedHuman = this.tick; }
      }
    }
  });
})(window.UG);
