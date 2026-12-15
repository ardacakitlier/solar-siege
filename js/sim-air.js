'use strict';
// Planes: bombing runs, paratroopers, automatic interception, dogfights and shields firing at planes.
// Every fight is rolled with chances, so the same raid can go well or badly.
(function (UG) {
  const C = UG.C;
  const S = UG.Sim.prototype;
  const fail = reason => ({ ok: false, reason });

  S.airRange = function (p) { return C.AIR_RANGE * (p.tech.jets ? 1.5 : 1); };
  S.planeSpeed = function (p) { return C.PLANE_SPEED * (p.tech.jets ? 1.5 : 1); };
  S.airSkill = function (p) { return (p.tech.jets ? 1.25 : 1) * (p.tech.stealth ? 1.4 : 1); };

  // Nearest of the player's airports to a cell, with the distance in cells.
  S.nearestAirport = function (p, cell) {
    const w = this.w;
    let best = null, bd = -2;
    for (const s of p.airports) { const d = w.dot(s.cell, cell); if (d > bd) { bd = d; best = s; } }
    if (!best) return null;
    return { s: best, dist: Math.acos(Math.min(1, bd)) / w.cellRad };
  };

  S.flightTime = function (p, a, b) {
    const cells = Math.acos(UG.clamp(this.w.dot(a, b), -1, 1)) / this.w.cellRad;
    return Math.max(1.5, cells / this.planeSpeed(p));
  };

  S.enemyBoatsNear = function (pid, cell) {
    const cos = Math.cos(C.AIR_RADIUS * this.w.cellRad);
    return this.boats.some(b => b.owner !== pid && this.boatDot(b, cell) >= cos);
  };

  S.boatDot = function (b, cell) {
    const i = Math.min(b.path.length - 1, Math.round(b.pos));
    return this.w.dot(b.path[i], cell);
  };

  // Can `pid` send planes of this kind to `cell`? Returns null or an error reason.
  S.airCheck = function (pid, kind, cell) {
    const p = this.players[pid];
    if (!p || !p.alive) return 'noPlanes';
    if (!p.tech.aviation) return 'needAviation';
    if (kind === 'para' && !p.tech.airborne) return 'needAirborne';
    if (!p.airports.length) return 'noAirport';
    if (cell < 0) return 'noTarget';
    const w = this.w;
    const tgt = w.land[cell] ? this.owner[cell] : 0;
    if (kind === 'para') {
      if (!w.land[cell]) return 'notLand';
      if (tgt === pid) return 'own';
    } else if (tgt === pid || (tgt === 0 && !this.enemyBoatsNear(pid, cell))) return 'noAirTarget';
    if (tgt > 0 && this.protectionLeft > 0) return 'protected';
    const ap = this.nearestAirport(p, cell);
    if (ap.dist > this.airRange(p)) return 'outOfRange';
    if (p.planes < 1) return 'noPlanes';
    return null;
  };

  // planes: how many to send. troops: paratroopers carried (para only).
  S.cmdAir = function (pid, kind, cell, planes, troops) {
    const err = this.airCheck(pid, kind, cell);
    if (err) return fail(err);
    const p = this.players[pid];
    const tgt = this.w.land[cell] ? this.owner[cell] : 0;
    planes = Math.min(Math.floor(planes), p.planes);
    if (planes < 1) return fail('noPlanes');
    if (kind === 'para') {
      troops = Math.floor(Math.min(troops, p.troops, planes * C.PARA_PER_PLANE));
      if (troops < 1) return fail('noTroops');
      p.troops -= troops;
    } else troops = 0;
    p.planes -= planes;
    const ap = this.nearestAirport(p, cell);
    this.launch({ owner: pid, kind, from: ap.s.cell, to: cell, planes, troops, target: tgt });
    if (tgt > 0) {
      const T = this.players[tgt];
      T.lastAttackedBy[pid] = this.time;
      if (tgt === 1) this.feed(kind === 'para' ? 'evParaIncoming' : 'evAirIncoming', { name: UG.playerName(p) }, 'bad');
    }
    return { ok: true };
  };

  S.launch = function (o) {
    const p = this.players[o.owner];
    const m = Object.assign({
      id: this.nextMissionId++, planes0: o.planes, phase: 'out', t: 0, home: o.from,
      foes: {}, kills: 0, lost: 0, downed: 0, destroyed: 0, sunk: 0
    }, o);
    m.dur = this.flightTime(p, o.from, o.to);
    this.missions.push(m);
    return m;
  };

  S.stepAir = function (dt) {
    if (!this.missions.length) return;
    const P = this.players;
    for (const m of this.missions) {
      const p = P[m.owner];
      if (!p.alive) { m.done = true; continue; }
      if (m.planes <= 0) { this.missionOver(m); m.done = true; continue; }
      m.t += dt;
      if (m.phase === 'out' && m.t >= m.dur) this.arrive(m);
      else if (m.phase === 'loiter' && m.t >= C.LOITER) this.goHome(m);
      else if (m.phase === 'back' && m.t >= m.dur) {
        m.done = true;
        if (p.airports.length) p.planes += m.planes;
      }
    }
    if (this.tickN % 10 === 0) this.airSecond();
    this.missions = this.missions.filter(m => !m.done);
  };

  S.arrive = function (m) {
    m.t = 0;
    if (m.kind === 'para') { this.paraDrop(m); this.goHome(m); return; }
    m.phase = 'loiter';
    m.zone = [];
    this.w.forRadius(m.to, C.AIR_RADIUS * this.w.cellRad, c => m.zone.push(c));
    if (m.kind === 'bomb') {
      const tgt = this.owner[m.to];
      if (tgt === 1 && m.owner !== 1) this.feed('evBombedYou', { name: UG.playerName(this.players[m.owner]) }, 'bad');
    }
  };

  S.goHome = function (m) {
    this.missionOver(m);
    const p = this.players[m.owner];
    const ap = this.nearestAirport(p, m.to);
    if (!ap) { m.done = true; return; }
    m.phase = 'back';
    m.t = 0;
    m.from = m.to;
    m.home = ap.s.cell;
    m.dur = this.flightTime(p, m.to, m.home);
  };

  // Tell the player how their raid went (once per mission).
  S.missionOver = function (m) {
    if (m.reported || m.owner !== 1) return;
    m.reported = true;
    const d = Math.round(m.downed);
    if (m.kind === 'para' && m.troops > 0) this.feed('evParaFailed', null, 'bad');
    else if (m.kind === 'bomb') this.feed('evBombDone', { k: UG.fmt(m.kills), s: m.destroyed, b: m.sunk, l: m.lost }, m.lost ? 'warn' : 'good');
    else if (m.kind === 'intercept' && (d || m.lost)) this.feed('evDogfight', { d, l: m.lost }, d >= m.lost ? 'good' : 'warn');
  };

  S.paraDrop = function (m) {
    const troops = m.troops * (m.planes / m.planes0);
    m.troops = 0;
    if (m.planes <= 0) { if (m.owner === 1) this.feed('evParaFailed', null, 'bad'); return; }
    this.explosions.push({ cell: m.to, t0: this.time, kind: 'para' });
    const r = this.landTroops(m.owner, m.to, troops, 1.2);
    if (m.owner === 1) this.feed(r === 'failed' ? 'evParaFailed' : 'evParaLanded', null, r === 'failed' ? 'bad' : 'good');
    else if (r === 'landed' && m.target === 1) this.feed('evParaYou', { name: UG.playerName(this.players[m.owner]) }, 'bad');
  };

  // Rough position of a mission, as the cell it is closest to (for fights).
  S.missionNear = function (m) {
    if (m.phase === 'loiter') return true;
    if (m.phase === 'out') return m.t / m.dur > 0.6;
    return m.t / m.dur < 0.3;
  };

  S.airSecond = function () {
    const P = this.players, w = this.w, rng = this.rng;
    const ms = this.missions;

    // 1. Defenders scramble: idle planes rise to meet raids over their land.
    for (const m of ms) {
      if (m.done || m.kind === 'intercept' || m.phase === 'back') continue;
      const d = w.land[m.to] ? this.owner[m.to] : 0;
      if (!d || d === m.owner || m.foes[d]) continue;
      const D = P[d];
      if (!D.alive || D.planes < 1 || !D.airports.length) continue;
      const ap = this.nearestAirport(D, m.to);
      if (ap.dist > this.airRange(D)) continue;
      const n = Math.ceil(D.planes / 2);
      D.planes -= n;
      m.foes[d] = true;
      this.launch({ owner: d, kind: 'intercept', from: ap.s.cell, to: m.to, planes: n, troops: 0, target: m.owner });
      if (d === 1) this.feed('evScramble', { n }, 'info');
    }

    // 2. Dogfights between hostile planes over the same area.
    const cos2 = Math.cos(2 * C.AIR_RADIUS * w.cellRad);
    const near = ms.filter(m => !m.done && m.planes > 0 && this.missionNear(m));
    if (near.length > 1) {
      // work out all the fire first, then remove the losses, so both sides shoot at the same time
      const fires = near.map(a => {
        const list = [];
        for (const b of near) {
          if (a.owner === b.owner || w.dot(a.to, b.to) < cos2) continue;
          list.push([b, b.planes * 0.25 * this.airSkill(P[b.owner]) / this.airSkill(P[a.owner])]);
        }
        return list;
      });
      near.forEach((m, i) => {
        const total = fires[i].reduce((s, f) => s + f[1], 0);
        if (!total) return;
        let k = Math.floor(total);
        if (rng.next() < total - k) k++;
        k = Math.min(k, m.planes);
        m.planes -= k; m.lost += k;
        for (const [b, f] of fires[i]) b.downed += k * f / total; // credit the shooters
      });
    }

    // 3. Shields shoot at planes overhead.
    const scos = Math.cos(C.SHIELD_RADIUS * w.cellRad);
    for (const m of ms) {
      if (m.done || m.planes <= 0 || m.phase !== 'loiter') continue;
      const own = P[m.owner];
      let shots = 0;
      for (let id = 1; id < P.length; id++) {
        if (id === m.owner || !P[id].alive) continue;
        for (const s of P[id].shields) if (w.dot(s.cell, m.to) >= scos) shots += P[id].power;
      }
      if (!shots) continue;
      const chance = Math.min(0.5, 0.12 * Math.min(2, shots) * (own.tech.stealth ? 0.5 : 1));
      let k = 0;
      for (let i = 0; i < m.planes; i++) if (rng.next() < chance) k++;
      m.planes -= k; m.lost += k;
    }

    // 4. Bombs fall.
    for (const m of ms) {
      if (m.done || m.kind !== 'bomb' || m.phase !== 'loiter' || m.planes <= 0) continue;
      this.bombSecond(m);
    }
  };

  S.bombSecond = function (m) {
    const w = this.w, P = this.players, rng = this.rng, n = m.planes;
    const areaBy = new Map();
    const targets = [];
    for (const c of m.zone) {
      if (!w.land[c]) continue;
      const o = this.owner[c];
      if (o > 0 && o !== m.owner) areaBy.set(o, (areaBy.get(o) || 0) + w.area[c]);
      const sid = this.structAt[c];
      if (sid >= 0) {
        const s = this.structs.get(sid);
        if (s && s.owner !== m.owner && s.type !== 'capital') targets.push(s);
      }
    }
    const zcos = Math.cos(C.AIR_RADIUS * w.cellRad);
    for (const [o, area] of areaBy) {
      const d = P[o];
      const dens = d.troops / Math.max(1, d.area);
      const kill = Math.min(d.troops, dens * area * 0.03 * n);
      d.troops -= kill;
      m.kills += kill;
      d.lastAttackedBy[m.owner] = this.time;
      const z = this.bombed.find(x => x.owner === o && x.cell === m.to);
      if (z) z.until = this.time + C.BOMB_DECAY;
      else this.bombed.push({ owner: o, cell: m.to, cos: zcos, until: this.time + C.BOMB_DECAY });
    }
    for (let k = 0; k < n && targets.length; k++) {
      if (rng.next() >= 0.04) continue;
      const i = rng.int(targets.length);
      const s = targets[i];
      targets.splice(i, 1);
      if (!this.structs.has(s.id)) continue;
      this.removeStruct(s);
      m.destroyed++;
      this.explosions.push({ cell: s.cell, t0: this.time, kind: 'bomb' });
      if (s.owner === 1) this.feed('evStructBombed', { name: UG.t('s_' + s.type) }, 'bad');
    }
    const boats = this.boats.filter(b => b.owner !== m.owner && !b.done && this.boatDot(b, m.to) >= zcos);
    for (let k = 0; k < n && boats.length; k++) {
      if (rng.next() >= 0.25) continue;
      const i = rng.int(boats.length);
      const b = boats[i];
      boats.splice(i, 1);
      b.done = true;
      b.troops = 0;
      m.sunk++;
      if (b.owner === 1) this.feed('evBoatSunk', null, 'bad');
    }
    if (boats.length || m.sunk) this.boats = this.boats.filter(b => !b.done);
    // a few puffs of smoke for the eye
    for (let k = 0; k < Math.min(3, n); k++) {
      const c = m.zone[rng.int(m.zone.length)];
      if (!w.land[c]) continue;
      this.explosions.push({ cell: c, t0: this.time, kind: 'bomb' });
      if (this.scorch[c] < 110) { if (!this.scorch[c]) this.scorchList.push(c); this.scorch[c] = 110; this.markDirty(c); }
    }
  };
})(window.UG);
