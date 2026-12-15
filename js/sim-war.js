'use strict';
// Combat: land attacks along borders, landing ships, missiles and the missile shield.
(function (UG) {
  const C = UG.C;
  const S = UG.Sim.prototype;
  const fail = reason => ({ ok: false, reason });

  // ---------- attack cost ----------
  S.fortMult = function (c, owner) {
    const p = this.players[owner];
    if (!p.defStructs.length) return 1;
    const w = this.w;
    const fortCos = Math.cos(C.FORT_RADIUS * w.cellRad), capCos = Math.cos(C.CAPITAL_RADIUS * w.cellRad);
    const fm = p.tech.fortification ? 3 : C.FORT_MULT;
    let m = 1;
    for (const s of p.defStructs) {
      const d = w.dot(s.cell, c);
      if (s.type === 'fort' && d >= fortCos) return fm;
      if (s.type === 'capital' && d >= capCos) m = C.CAPITAL_MULT;
    }
    return m;
  };

  // Far from your cities, barracks, forts, ports and airports every step costs more.
  S.supplyMult = function (P, c, base) {
    const d = this.supplyDist(P, c, base);
    const free = C.SUPPLY_FREE * (P.tech.supplyNet ? 2 : 1);
    return d <= free ? 1 : Math.min(3, 1 + (d - free) / C.SUPPLY_SLOPE);
  };

  S.isBombed = function (c, target) {
    const w = this.w;
    for (const z of this.bombed) if (z.owner === target && w.dot(z.cell, c) >= z.cos) return true;
    return false;
  };

  S.cellCost = function (c, P, target, base) {
    const w = this.w, ar = w.area[c], tc = w.tcost[c], T = P.tech;
    // big empires are war-weary: every step costs them more
    const doc = (T.infantry ? 0.85 : 1) * (T.armor ? 0.9 : 1) * (1 + P.unrest * 0.8);
    const sup = this.supplyMult(P, c, base);
    if (target === 0) return C.NEUTRAL_COST * ar * tc * doc * sup;
    const d = this.players[target];
    const dens = d.troops / Math.max(1, d.area);
    let defM = (d.tech.fortification ? 1.3 : 1) * this.fortMult(c, target);
    if (this.bombed.length && this.isBombed(c, target)) defM *= 0.5;
    return (C.ENEMY_BASE * ar * tc + C.ENEMY_DENS * dens * ar * defM) * doc * sup;
  };

  // How many cells this many troops would take from `target` near `cell` (rough guess for the UI).
  S.estimateCells = function (pid, cell, troops) {
    const P = this.players[pid], tgt = this.owner[cell];
    const c = this.cellCost(cell, P, tgt);
    return c > 0 ? Math.floor(troops / c) : 0;
  };

  // ---------- commands ----------
  // How the player's troops would reach a cell: 'land', 'boat' or null.
  S.routeTo = function (pid, cell) {
    if (cell < 0 || !this.w.land[cell]) return null;
    const tgt = this.owner[cell];
    if (tgt === pid) return null;
    return this.regionTouches(cell, tgt, pid) ? 'land' : 'boat';
  };

  S.cmdAttack = function (pid, cell, troops, forceBoat) {
    const p = this.players[pid];
    if (!p || !p.alive) return fail('noTroops');
    if (cell < 0 || !this.w.land[cell]) return fail('notLand');
    const tgt = this.owner[cell];
    if (tgt === pid) return fail('own');
    if (tgt > 0 && this.protectionLeft > 0) return fail('protected');
    troops = Math.floor(Math.min(troops, p.troops));
    if (troops < 1) return fail('noTroops');
    if (!forceBoat && this.regionTouches(cell, tgt, pid)) {
      const a = this.startAttack(pid, tgt, troops);
      return a ? { ok: true, kind: 'land' } : fail('noFrontier');
    }
    return this.sendBoat(pid, cell, troops);
  };

  // Does the connected piece of `tgt` land that contains `cell` touch player `pid`?
  S.regionTouches = function (cell, tgt, pid) {
    const w = this.w, own = this.owner, nb = w.nb, land = w.land;
    const g = w.newGen(), st = w.stamp, q = w.queue;
    let h = 0, t = 0;
    q[t++] = cell; st[cell] = g;
    while (h < t) {
      const c = q[h++];
      const b = c * 4;
      for (let d = 0; d < 4; d++) {
        const j = nb[b + d];
        if (j < 0) continue;
        if (own[j] === pid) return true;
        if (st[j] === g || !land[j] || own[j] !== tgt) continue;
        st[j] = g;
        q[t++] = j;
      }
      if (t > 60000) return !!(this.adj && (tgt === 0 ? this.adjN[pid] : this.adj[pid * this.players.length + tgt]));
    }
    return false;
  };

  S.startAttack = function (pid, tgt, troops, base) {
    const p = this.players[pid];
    troops = Math.min(troops, p.troops);
    if (troops < 1) return null;
    if (tgt > 0 && (this.protectionLeft > 0 || !this.players[tgt].alive)) return null;
    let a = this.attacks.find(x => !x.done && x.attacker === pid && x.target === tgt);
    if (a) {
      p.troops -= troops; a.troops += troops;
      if (base != null && base >= 0) a.base = base;
      return a;
    }
    a = { id: this.nextAttackId++, attacker: pid, target: tgt, troops, acc: 0, cand: [], est: 3, done: false, base: base != null ? base : -1 };
    this.scanFrontier(a);
    if (!a.cand.length) return null;
    p.troops -= troops;
    this.attacks.push(a);
    if (tgt > 0) {
      const T = this.players[tgt];
      T.lastAttackedBy[pid] = this.time;
      if (tgt === 1 && (T.notified[pid] || -99) < this.time - 15) {
        T.notified[pid] = this.time;
        this.feed('evAttacked', { name: UG.playerName(p) }, 'bad');
      }
    }
    return a;
  };

  S.scanFrontier = function (a) {
    const w = this.w, own = this.owner, nb = w.nb, land = w.land, N = w.N;
    const me = a.attacker, tgt = a.target;
    const cand = a.cand;
    cand.length = 0;
    for (let i = 0; i < N; i++) {
      if (own[i] !== tgt || !land[i]) continue;
      const b = i * 4;
      if (own[nb[b + 1]] === me || own[nb[b + 3]] === me ||
          (nb[b] >= 0 && own[nb[b]] === me) || (nb[b + 2] >= 0 && own[nb[b + 2]] === me)) cand.push(i);
    }
    if (cand.length) {
      const P = this.players[me];
      let sum = 0, k = 0;
      for (let q = 0; q < cand.length && q < 30; q++) { sum += this.cellCost(cand[(q * 7919) % cand.length], P, tgt, a.base); k++; }
      a.est = Math.max(0.3, sum / k);
    }
  };

  function countOwned(own, nb, c, me) {
    const b = c * 4;
    let s = 0;
    if (own[nb[b + 1]] === me) s++;
    if (own[nb[b + 3]] === me) s++;
    if (nb[b] >= 0 && own[nb[b]] === me) s++;
    if (nb[b + 2] >= 0 && own[nb[b + 2]] === me) s++;
    return s;
  }

  // Tournament pick: 3 random frontier cells, keep the one most surrounded by us (blobby growth).
  S.pickCand = function (a) {
    const cand = a.cand, own = this.owner, land = this.w.land, nb = this.w.nb, rng = this.rng;
    let best = -1, bestScore = -1;
    for (let k = 0; k < 3 && cand.length;) {
      const idx = rng.int(cand.length);
      const c = cand[idx];
      if (own[c] !== a.target || !land[c]) { cand[idx] = cand[cand.length - 1]; cand.pop(); continue; }
      const s = countOwned(own, nb, c, a.attacker);
      if (!s) { cand[idx] = cand[cand.length - 1]; cand.pop(); continue; }
      k++;
      const sc = s + rng.next() * 0.9;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    return best;
  };

  S.stepAttack = function (a) {
    const P = this.players[a.attacker];
    if (!P.alive) { a.done = true; return; }
    if (a.target > 0 && !this.players[a.target].alive) { this.endAttack(a); return; }
    let rate = (C.RATE_BASE + a.troops / (a.est * C.RATE_DIV)) * (P.tech.armor ? 1.5 : 1);
    const cap = a.target === 0 ? C.RATE_MAX_N : C.RATE_MAX_P * (P.tech.armor ? 1.5 : 1);
    if (rate > cap) rate = cap;
    a.acc += rate;
    let n = Math.floor(a.acc);
    a.acc -= n;
    const own = this.owner, nb = this.w.nb, land = this.w.land;
    const D = a.target > 0 ? this.players[a.target] : null;
    let rescanned = false;
    while (n-- > 0) {
      let c = this.pickCand(a);
      if (c < 0) {
        if (rescanned) { this.endAttack(a); return; }
        this.scanFrontier(a);
        rescanned = true;
        c = this.pickCand(a);
        if (c < 0) { this.endAttack(a); return; }
      }
      const cost = this.cellCost(c, P, a.target, a.base);
      if (a.troops < cost) { this.endAttack(a); return; }
      a.troops -= cost;
      a.est = a.est * 0.9 + cost * 0.1;
      if (D) {
        const dens = D.troops / Math.max(1, D.area);
        D.troops -= Math.min(D.troops, C.DEF_LOSS * dens * this.w.area[c]);
      }
      this.setOwner(c, a.attacker);
      const b = c * 4;
      for (let d = 0; d < 4; d++) {
        const j = nb[b + d];
        if (j >= 0 && own[j] === a.target && land[j]) a.cand.push(j);
      }
      if (a.cand.length > 40000) this.scanFrontier(a);
    }
  };

  S.endAttack = function (a) {
    if (a.done) return;
    a.done = true;
    const P = this.players[a.attacker];
    if (P.alive) P.troops += a.troops;
    a.troops = 0;
    a.cand = [];
  };

  S.cmdCancelAttack = function (pid, id) {
    const a = this.attacks.find(x => x.id === id && x.attacker === pid);
    if (a) this.endAttack(a);
  };

  // ---------- landing ships ----------
  S.maxBoats = function (p) { return C.MAX_BOATS + p.count.port * C.PORT_BOATS + (p.tech.navy ? 2 : 0); };

  S.sendBoat = function (pid, cell, troops) {
    const p = this.players[pid];
    let mine = 0;
    for (const b of this.boats) if (b.owner === pid) mine++;
    if (mine >= this.maxBoats(p)) return fail('maxBoats');
    const tgt = this.owner[cell];
    if (tgt > 0 && this.protectionLeft > 0) return fail('protected');
    const landing = this.findLanding(cell, tgt);
    if (landing < 0) return fail('noLanding');
    const path = this.waterPath(landing, pid);
    if (!path) return fail('noRoute');
    troops = Math.min(troops, p.troops);
    if (troops < 1) return fail('noTroops');
    p.troops -= troops;
    this.boats.push({ id: this.nextBoatId++, owner: pid, target: tgt, troops, path, pos: 0, landing });
    if (tgt > 0) {
      this.players[tgt].lastAttackedBy[pid] = this.time;
      if (tgt === 1) this.feed('evBoatIncoming', { name: UG.playerName(p) }, 'bad');
    }
    return { ok: true, kind: 'boat' };
  };

  S.findLanding = function (cell, tgt) {
    const w = this.w;
    if (w.coast[cell]) return cell;
    const own = this.owner, nb = w.nb, land = w.land;
    const g = w.newGen(), st = w.stamp, q = w.queue;
    let h = 0, t = 0;
    q[t++] = cell; st[cell] = g;
    while (h < t && t < 30000) {
      const c = q[h++];
      if (w.coast[c]) return c;
      const b = c * 4;
      for (let d = 0; d < 4; d++) {
        const j = nb[b + d];
        if (j < 0 || st[j] === g || !land[j] || own[j] !== tgt) continue;
        st[j] = g;
        q[t++] = j;
      }
    }
    return -1;
  };

  // Water BFS from a landing beach back to water touching land of `pid` (or touching `fromCell` if given).
  // Returns cells ordered from the start coast to the landing beach.
  S.waterPath = function (landing, pid, fromCell) {
    const w = this.w, own = this.owner, nb = w.nb, land = w.land;
    const g = w.newGen(), st = w.stamp, q = w.queue, par = this.parent;
    let h = 0, t = 0;
    const lb = landing * 4;
    for (let d = 0; d < 4; d++) {
      const j = nb[lb + d];
      if (j >= 0 && !land[j] && st[j] !== g) { st[j] = g; par[j] = -1; q[t++] = j; }
    }
    let goal = -1;
    while (h < t) {
      const c = q[h++];
      const b = c * 4;
      for (let d = 0; d < 4; d++) {
        const j = nb[b + d];
        if (j < 0 || !land[j]) continue;
        if (fromCell != null ? j === fromCell : own[j] === pid) { goal = c; break; }
      }
      if (goal >= 0) break;
      for (let d = 0; d < 4; d++) {
        const j = nb[b + d];
        if (j < 0 || land[j] || st[j] === g) continue;
        st[j] = g; par[j] = c; q[t++] = j;
      }
    }
    if (goal < 0) return null;
    const path = [];
    if (fromCell != null) path.push(fromCell);
    for (let c = goal; c !== -1; c = par[c]) path.push(c);
    path.push(landing);
    return path;
  };

  S.stepBoats = function () {
    for (const b of this.boats) {
      const P = this.players[b.owner];
      if (!P.alive) { b.done = true; continue; }
      b.pos += C.BOAT_SPEED * (P.tech.navy ? 1.5 : 1);
      if (b.pos >= b.path.length - 1) { b.done = true; this.landBoat(b); }
    }
    this.boats = this.boats.filter(b => !b.done);
  };

  // Put troops ashore at cell L (ships and paratroopers both use this).
  S.landTroops = function (pid, L, troops, costMult) {
    const P = this.players[pid];
    const cur = this.owner[L];
    if (cur === pid) {
      P.troops += troops;
      return 'home';
    }
    if (cur > 0 && (this.protectionLeft > 0 || !this.players[cur].alive)) { P.troops += troops; return 'home'; }
    const cost = this.cellCost(L, P, cur, L) * costMult;
    if (troops < cost) return 'failed';
    troops -= cost;
    if (cur > 0) {
      const D = this.players[cur];
      const dens = D.troops / Math.max(1, D.area);
      D.troops -= Math.min(D.troops, C.DEF_LOSS * dens * this.w.area[L]);
    }
    this.setOwner(L, pid);
    P.troops += troops;
    this.startAttack(pid, cur, troops, L);
    return 'landed';
  };

  S.landBoat = function (b) {
    const P = this.players[b.owner];
    if (this.owner[b.landing] === b.owner) {
      P.troops += b.troops;
      if (b.target !== b.owner) this.startAttack(b.owner, b.target, b.troops, b.landing);
      return;
    }
    const r = this.landTroops(b.owner, b.landing, b.troops, 1.3 * (P.tech.navy ? 0.7 : 1));
    if (b.owner === 1) {
      if (r === 'failed') this.feed('evBoatFailed', null, 'bad');
      else if (r === 'landed') this.feed('evLanded', null, 'good');
    }
  };

  // ---------- missiles ----------
  S.missileRadius = function (p) { return C.MISSILE_RADIUS * (p.tech.ballistic ? 1.5 : 1); };

  S.cmdMissile = function (pid, cell) {
    const p = this.players[pid];
    if (!p || !p.alive) return fail('noSilo');
    if (!p.tech.rocketry) return fail('needRocketry');
    if (this.protectionLeft > 0) return fail('protected');
    if (!p.silos.length) return fail('noSilo');
    if (cell < 0) return fail('noTarget');
    const tgt = this.owner[cell];
    if (tgt === 0 || tgt === pid) return fail('noTarget');
    const silo = p.silos.find(s => s.cd <= 0);
    if (!silo) return fail('siloCooldown');
    if (p.credits < C.MISSILE_COST) return fail('noCredits');
    p.credits -= C.MISSILE_COST;
    silo.cd = C.MISSILE_COOLDOWN * (p.tech.ballistic ? 0.7 : 1);
    const ang = Math.acos(UG.clamp(this.w.dot(silo.cell, cell), -1, 1));
    this.missiles.push({ owner: pid, from: silo.cell, to: cell, t: 0, dur: 2 + 6 * ang / Math.PI, r: this.missileRadius(p) });
    const T = this.players[tgt];
    T.lastAttackedBy[pid] = this.time;
    if (tgt === 1) this.feed('evMissileIncoming', { name: UG.playerName(p) }, 'bad');
    return { ok: true };
  };

  // Shields of the defender near `cell` try to shoot the missile down in its last stretch.
  S.shieldChance = function (defender, cell) {
    const d = this.players[defender];
    if (!d || !d.shields.length) return 0;
    const w = this.w, cos = Math.cos(C.SHIELD_RADIUS * w.cellRad);
    const per = (d.tech.satellites ? 0.85 : C.SHIELD_CHANCE) * d.power;
    let miss = 1;
    for (const s of d.shields) if (w.dot(s.cell, cell) >= cos) miss *= 1 - per;
    return 1 - miss;
  };

  S.stepMissiles = function (dt) {
    for (const m of this.missiles) {
      m.t += dt;
      if (!m.checked && m.t >= m.dur * 0.8) {
        m.checked = true;
        const def = this.owner[m.to];
        const ch = def ? this.shieldChance(def, m.to) : 0;
        if (ch > 0 && this.rng.next() < ch) {
          m.done = true;
          this.explosions.push({ cell: m.to, t0: this.time, kind: 'intercept', frac: m.t / m.dur, from: m.from });
          if (def === 1) this.feed('evShieldSaved', null, 'good');
          if (m.owner === 1) this.feed('evMissileIntercepted', null, 'bad');
          continue;
        }
      }
      if (m.t >= m.dur) { m.done = true; this.impact(m); }
    }
    this.missiles = this.missiles.filter(m => !m.done);
    this.explosions = this.explosions.filter(e => this.time - e.t0 < 2);
  };

  S.impact = function (m) {
    const w = this.w;
    this.explosions.push({ cell: m.to, t0: this.time, kind: 'missile', r: m.r || C.MISSILE_RADIUS });
    let hitHuman = false;
    w.forRadius(m.to, (m.r || C.MISSILE_RADIUS) * w.cellRad, c => {
      if (!this.scorch[c]) this.scorchList.push(c);
      this.scorch[c] = 255;
      this.markDirty(c);
      const o = this.owner[c];
      if (o === 0 || o === m.owner || !w.land[c]) return;
      const sid = this.structAt[c];
      if (sid >= 0) {
        const s = this.structs.get(sid);
        if (s && s.type === 'capital') return;
        if (s) this.removeStruct(s);
      }
      const d = this.players[o];
      const dens = d.troops / Math.max(1, d.area);
      d.troops -= Math.min(d.troops, dens * w.area[c]);
      if (o === 1) hitHuman = true;
      this.setOwner(c, 0);
    });
    if (m.owner === 1) this.feed('evMissileHit', null, 'good');
    else if (hitHuman) this.feed('evMissileHitYou', null, 'bad');
  };
})(window.UG);
