'use strict';
// Bots play by the same rules as the player. Harder bots think faster and choose better; they do not cheat.
(function (UG) {
  const C = UG.C;
  // humanGrace: seconds after protection ends before this bot will attack you.
  // missileAfter: game seconds before missiles are allowed.
  const DIFF = {
    easy: { interval: 3.5, frac: 0.25, k: 2.2, humanBias: 0.35, humanGrace: 600, missiles: false, planes: false, build: 0.5, maxAtk: 1, gang: false },
    normal: { interval: 2.2, frac: 0.40, k: 1.5, humanBias: 0.9, humanGrace: 180, missiles: true, missileAfter: 1500, planes: true, build: 0.8, maxAtk: 2, gang: true },
    hard: { interval: 1.3, frac: 0.55, k: 1.15, humanBias: 1.05, humanGrace: 0, missiles: true, missileAfter: 600, planes: true, build: 1.0, maxAtk: 3, gang: true }
  };
  const PERSONA = {
    expander: {
      army: 0.30, aggr: 0.8,
      build: ['city', 'factory', 'university', 'city', 'barracks', 'port', 'factory', 'fort', 'airport'],
      tech: ['infantry', 'automation', 'smartCities', 'navy', 'conscription', 'aviation', 'nuclear', 'armor', 'supplyNet', 'globalTrade',
        'rocketry', 'missileDefense', 'jets', 'fortification', 'airborne', 'ballistic', 'satellites', 'fusion', 'stealth', 'spaceProgram']
    },
    aggressor: {
      army: 0.45, aggr: 1.3,
      build: ['barracks', 'factory', 'city', 'university', 'barracks', 'airport', 'fort', 'silo', 'port'],
      tech: ['infantry', 'armor', 'conscription', 'aviation', 'automation', 'rocketry', 'jets', 'airborne', 'supplyNet', 'ballistic',
        'nuclear', 'smartCities', 'missileDefense', 'fortification', 'navy', 'stealth', 'globalTrade', 'satellites', 'fusion', 'spaceProgram']
    },
    builder: {
      army: 0.22, aggr: 0.6,
      build: ['factory', 'plant', 'university', 'city', 'factory', 'port', 'city', 'fort', 'airport', 'shield'],
      tech: ['automation', 'smartCities', 'nuclear', 'globalTrade', 'infantry', 'rocketry', 'missileDefense', 'aviation', 'fusion', 'satellites',
        'conscription', 'fortification', 'navy', 'jets', 'armor', 'spaceProgram', 'supplyNet', 'ballistic', 'airborne', 'stealth']
    },
    turtle: {
      army: 0.32, aggr: 0.5,
      build: ['fort', 'city', 'factory', 'university', 'fort', 'barracks', 'shield', 'airport', 'port'],
      tech: ['infantry', 'conscription', 'fortification', 'automation', 'smartCities', 'rocketry', 'missileDefense', 'nuclear', 'aviation', 'satellites',
        'armor', 'supplyNet', 'navy', 'jets', 'globalTrade', 'fusion', 'ballistic', 'airborne', 'stealth', 'spaceProgram']
    }
  };
  UG.PERSONAS = Object.keys(PERSONA);
  UG.AI_DIFF = DIFF;

  function init(sim, p) {
    p.ai = { next: 1 + sim.rng.next() * 2, boatCd: 5 + sim.rng.next() * 10, buildIdx: 0, airCd: 0 };
    const P = PERSONA[p.persona] || PERSONA.expander;
    p.army = P.army;
  }

  const diffOf = sim => DIFF[sim.settings.difficulty] || DIFF.normal;
  const canMissile = (sim, D) => D.missiles && sim.time >= D.missileAfter;

  function think(sim, p) {
    const D = diffOf(sim);
    const P = PERSONA[p.persona] || PERSONA.expander;
    const rng = sim.rng;
    p.ai.next = sim.time + D.interval * (0.7 + 0.6 * rng.next());
    if (!sim.adj) return;
    const me = p.id;

    let threat = 0;
    for (const a of sim.attacks) if (a.target === me) threat += a.troops;
    for (const b of sim.boats) if (b.target === me) threat += b.troops;

    let army = P.army;
    if (threat > p.troops * 0.5) army = Math.min(0.55, army + 0.12);
    sim.setArmy(me, army);

    if (!p.research && !p.queue.length) {
      for (const key of P.tech) {
        const st = sim.techState(p, key);
        if (st !== 'open') continue;
        if ((key === 'rocketry' || key === 'ballistic') && !D.missiles) continue;
        if ((key === 'aviation' || key === 'airborne' || key === 'jets' || key === 'stealth') && !D.planes) continue;
        if (p.credits >= UG.TECHS[key].cost * 1.3) sim.cmdResearch(me, key);
        break;
      }
    }
    if (rng.next() < D.build) tryBuild(sim, p, P, D);
    if (D.planes) tryAir(sim, p, D);
    if (canMissile(sim, D)) tryMissile(sim, p);
    decideAttack(sim, p, P, D, threat);
  }

  // ---------- building ----------
  function nextBuild(sim, p, P, D) {
    const ca = p.countAll, c = p.count;
    // keep the lights on first
    if (p.energyUse + 2 > p.energyProd && ca.plant === c.plant) return 'plant';
    if (!ca.university && ca.factory >= 1) return 'university';
    const order = P.build;
    for (let k = 0; k < order.length; k++) {
      const type = order[(p.ai.buildIdx + k) % order.length];
      const S = UG.STRUCTS[type];
      if (S.req && !p.tech[S.req]) continue;
      if (type === 'silo' && !canMissile(sim, D)) continue;
      if (type === 'shield' && !enemySilos(sim, p)) continue;
      if (type === 'port' && !sim.coastN[p.id]) continue;
      p.ai.buildIdx = (p.ai.buildIdx + k + 1) % order.length;
      return type;
    }
    return null;
  }

  function enemySilos(sim, p) {
    for (let id = 1; id < sim.players.length; id++) {
      const q = sim.players[id];
      if (id !== p.id && q.alive && q.silos.length) return true;
    }
    return false;
  }

  function tryBuild(sim, p, P, D) {
    const type = nextBuild(sim, p, P, D);
    if (!type || p.credits < sim.structCost(p, type)) return;
    const cell = findBuildCell(sim, p, type);
    if (cell >= 0) sim.cmdBuild(p.id, type, cell);
  }

  // Some cells of the player's land: a walk out from the capital plus random picks across the map.
  function ownedSample(sim, p) {
    const w = sim.w, own = sim.owner, out = [], nb = w.nb;
    const cap = sim.structs.get(p.capitalId);
    const start = cap ? cap.cell : p.labelCell;
    if (start >= 0 && own[start] === p.id) {
      const g = w.newGen(), st = w.stamp, q = w.queue;
      let h = 0, t = 0;
      q[t++] = start; st[start] = g;
      while (h < t && t < 2000) {
        const c = q[h++];
        if (h % 4 === 0) out.push(c);
        const b = c * 4;
        for (let d = 0; d < 4; d++) {
          const j = nb[b + d];
          if (j < 0 || st[j] === g || own[j] !== p.id) continue;
          st[j] = g; q[t++] = j;
        }
      }
    }
    for (let t = 0; t < 1500; t++) { const c = sim.rng.int(w.N); if (own[c] === p.id) out.push(c); }
    return out;
  }

  function nearEnemy(sim, p, c) {
    const nb = sim.w.nb, own = sim.owner;
    let s = 0;
    for (let d = 0; d < 4; d++) {
      const j = nb[c * 4 + d];
      if (j < 0) continue;
      for (let e = 0; e < 4; e++) {
        const k = nb[j * 4 + e];
        if (k >= 0 && own[k] > 0 && own[k] !== p.id) s++;
      }
    }
    return s;
  }

  function findBuildCell(sim, p, type) {
    const pool = ownedSample(sim, p);
    if (!pool.length) return -1;
    const spread = type === 'city' || type === 'barracks' || type === 'airport' || type === 'port';
    let best = -1, bestScore = -1e9, tries = 0;
    for (let k = 0; k < 400 && tries < 40; k++) {
      const c = pool[sim.rng.int(pool.length)];
      if (sim.canPlace(p, type, c)) continue;
      tries++;
      let sc = sim.rng.next();
      if (spread) sc += Math.min(40, sim.supplyDist(p, c)) / 8;
      if (type === 'fort') sc += nearEnemy(sim, p, c) * 2;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    return best;
  }

  // ---------- planes ----------
  function tryAir(sim, p, D) {
    if (p.planes < 2 || !p.airports.length || sim.protectionLeft > 0 || sim.time < p.ai.airCd) return;
    if (sim.rng.next() > 0.35) return;
    const a = sim.attacks.find(x => x.attacker === p.id && x.target > 0 && x.cand.length);
    if (!a) return;
    if (a.target === 1 && sim.time < C.PROTECTION + D.humanGrace) return;
    const cell = a.cand[sim.rng.int(a.cand.length)];
    p.ai.airCd = sim.time + 12;
    if (p.tech.airborne && sim.rng.next() < 0.25 && p.troops > 2000) {
      sim.cmdAir(p.id, 'para', cell, Math.ceil(p.planes * 0.6), p.troops * 0.15);
    } else {
      sim.cmdAir(p.id, 'bomb', cell, Math.ceil(p.planes * 0.6), 0);
    }
  }

  // ---------- missiles ----------
  function tryMissile(sim, p) {
    if (sim.protectionLeft > 0 || !p.silos.length || p.credits < C.MISSILE_COST + 15000) return;
    if (!p.silos.some(s => s.cd <= 0) || sim.rng.next() > 0.3) return;
    const n = sim.players.length;
    let best = 0, bestT = -1;
    for (let q = 1; q < n; q++) {
      if (q === p.id || !sim.players[q].alive || !sim.adj[p.id * n + q]) continue;
      const tr = sim.players[q].troops;
      if (tr > bestT) { bestT = tr; best = q; }
    }
    if (!best) return;
    if (best === 1 && sim.time < C.PROTECTION + diffOf(sim).humanGrace) return;
    let cell = -1;
    for (const s of sim.structs.values()) {
      if (s.owner === best && s.type !== 'capital' && sim.rng.next() < 0.5) { cell = s.cell; break; }
    }
    if (cell < 0) cell = sim.players[best].labelCell;
    if (cell >= 0) sim.cmdMissile(p.id, cell);
  }

  // ---------- attacking ----------
  function decideAttack(sim, p, P, D, threat) {
    const me = p.id, n = sim.players.length, rng = sim.rng;
    const avail = p.troops;
    if (avail < 30) return;
    let mine = 0;
    for (const a of sim.attacks) if (a.attacker === me) mine++;
    const sendable = avail * (threat > 0 ? 0.55 : 0.8);

    if (sim.adjN[me] > 0) {
      const hasN = sim.attacks.some(a => a.attacker === me && a.target === 0);
      if (!hasN || avail > p.cap * 0.05) {
        sim.startAttack(me, 0, Math.floor(sendable * D.frac * (0.8 + 0.4 * rng.next())));
      }
      if (sim.protectionLeft > 0 || rng.next() > 0.2 * P.aggr) return;
    } else if (sim.protectionLeft > 0) {
      maybeBoat(sim, p, sendable, true, D);
      return;
    }
    if (mine >= D.maxAtk) return;

    // whoever runs away with the map becomes everyone's target
    const total = sim.w.totalLandArea;
    let leader = 0, ls = 0;
    for (let q = 1; q < n; q++) {
      const Q = sim.players[q];
      if (Q.alive && Q.area / total > ls) { ls = Q.area / total; leader = q; }
    }
    const gang = ls > 0.2 && leader !== me ? leader : 0;

    let best = 0, bestScore = 0;
    for (let q = 1; q < n; q++) {
      if (q === me || !sim.adj[me * n + q]) continue;
      const Q = sim.players[q];
      if (!Q.alive) continue;
      if (q === 1 && sim.time < C.PROTECTION + D.humanGrace) continue;
      // roughly how many cells this attack would take, judged by the target's troops per area
      const dens = Q.troops / Math.max(1, Q.area);
      const perCell = (C.ENEMY_BASE * 0.75 + C.ENEMY_DENS * dens * 0.75 * (Q.tech.fortification ? 1.3 : 1)) * (1 + p.unrest * 0.8);
      const gain = (sendable * D.frac) / perCell;
      const risk = Q.troops > p.troops * 2 ? 0.6 : 1; // a much stronger target may strike back
      let score = gain / (25 * D.k) * P.aggr * risk;
      const t = p.lastAttackedBy[q];
      if (t && sim.time - t < 60) score *= 1.5;
      if (q === 1) score *= D.humanBias;
      if (gang && (q !== 1 || D.gang)) score *= q === gang ? 2.2 : 0.7;
      if (p.rebelOf === q || Q.rebelOf === me) score *= 1.6;
      score *= 0.85 + 0.3 * rng.next();
      if (score > bestScore) { bestScore = score; best = q; }
    }
    if (best && bestScore > 1) {
      sim.startAttack(me, best, Math.floor(sendable * D.frac));
      return;
    }
    if (sim.adjN[me] === 0) maybeBoat(sim, p, sendable, false, D);
  }

  function maybeBoat(sim, p, sendable, neutralOnly, D) {
    if (sim.time < p.ai.boatCd) return;
    p.ai.boatCd = sim.time + 15 + sim.rng.next() * 15;
    if (!sim.coastN || !sim.coastN[p.id] || sendable < 100) return;
    let mine = 0;
    for (const b of sim.boats) if (b.owner === p.id) mine++;
    if (mine >= Math.min(2, sim.maxBoats(p))) return;
    const w = sim.w;
    let best = -1, bestD = -2;
    for (let t = 0; t < 600; t++) {
      const c = sim.rng.int(w.N);
      if (!w.land[c] || w.habit[c] < 0.2) continue;
      const o = sim.owner[c];
      if (o === p.id) continue;
      if (o !== 0) {
        if (neutralOnly || sim.protectionLeft > 0) continue;
        if (o === 1 && sim.time < C.PROTECTION + D.humanGrace) continue;
        if (sim.players[o].troops > sendable * 0.8) continue;
      }
      const d = w.vx[c] * p.cx + w.vy[c] * p.cy + w.vz[c] * p.cz;
      if (d > bestD) { bestD = d; best = c; }
    }
    if (best >= 0) sim.sendBoat(p.id, best, Math.floor(sendable * 0.6));
  }

  UG.AI = { init, think };
})(window.UG);
