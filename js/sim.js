'use strict';
// Game state: players, ownership, economy, energy, structures, research, supply and unrest.
// Land and sea combat live in sim-war.js, planes in sim-air.js.
(function (UG) {
  const DT = UG.DT = 0.1;
  const C = UG.C = {
    // population and money
    GROWTH: 0.014, TRAIN: 0.003, DEMOB: 0.02,
    CREDIT_PER_WORKER: 0.05, FACTORY_INCOME: 120, CAPITAL_INCOME: 40, PORT_TRADE: 150,
    CAP_BASE: 10000, CAP_PER_HAB: 60, CITY_CAP: 12000, BARRACKS_TROOPS: 4000,
    MIN_ARMY: 0.05, MAX_ARMY: 0.6,
    // science and energy
    SCI_CAPITAL: 1, SCI_UNI: 2, ENERGY_CAPITAL: 3, ENERGY_PLANT: 5,
    // land combat
    NEUTRAL_COST: 10, ENEMY_BASE: 6, ENEMY_DENS: 5, DEF_LOSS: 0.9,
    RATE_BASE: 0.3, RATE_DIV: 80, RATE_MAX_N: 3, RATE_MAX_P: 1.0,
    SUPPLY_FREE: 14, SUPPLY_SLOPE: 25,
    FORT_RADIUS: 7, FORT_MULT: 2.2, CAPITAL_RADIUS: 5, CAPITAL_MULT: 1.6,
    // sea
    BOAT_SPEED: 0.6, MAX_BOATS: 2, PORT_BOATS: 2,
    // missiles
    MISSILE_COST: 30000, MISSILE_COOLDOWN: 30, MISSILE_RADIUS: 6,
    SHIELD_RADIUS: 10, SHIELD_CHANCE: 0.7,
    // air
    PLANE_COST: 4000, PLANE_TIME: 15, PLANES_PER_AIRPORT: 4, AIR_RANGE: 32, AIR_RADIUS: 5,
    PLANE_SPEED: 6, LOITER: 6, PARA_PER_PLANE: 800, BOMB_DECAY: 40,
    // flow of the game
    PROTECTION: 360, START_POP: 4000, START_CREDITS: 6000, SPAWN_RADIUS: 3, STRUCT_SPACING: 2.5,
    UNREST_FREE: 0.15, UNREST_K: 3, REBEL_SHARE: 0.18, MAX_PLAYERS: 40
  };

  UG.STRUCTS = {
    capital: { cost: 0, mult: 1, time: 0 },
    city: { cost: 15000, mult: 1.3, time: 20 },
    factory: { cost: 12000, mult: 1.3, time: 20, power: 1 },
    plant: { cost: 10000, mult: 1.3, time: 25 },
    university: { cost: 20000, mult: 1.35, time: 30, power: 1 },
    barracks: { cost: 10000, mult: 1.35, time: 15 },
    fort: { cost: 20000, mult: 1.4, time: 30 },
    port: { cost: 15000, mult: 1.35, time: 25, coast: true },
    airport: { cost: 25000, mult: 1.4, time: 30, power: 1, req: 'aviation' },
    silo: { cost: 60000, mult: 1.5, time: 40, power: 1, req: 'rocketry' },
    shield: { cost: 40000, mult: 1.45, time: 35, power: 1, req: 'missileDefense' }
  };
  UG.BUILD_ORDER = ['city', 'factory', 'plant', 'university', 'barracks', 'fort', 'port', 'airport', 'silo', 'shield'];
  const STRUCT_TYPES = Object.keys(UG.STRUCTS);
  // structures that keep troops supplied around them
  const SUPPLY = { capital: 1, city: 1, barracks: 1, fort: 1, port: 1, airport: 1 };

  // One level each. row/col place them in the research screen; req are prerequisites.
  UG.TECHS = {
    automation: { br: 'econ', row: 0, col: 0, cost: 15000, work: 1200 },
    smartCities: { br: 'econ', row: 1, col: 0, cost: 25000, work: 2100, req: ['automation'] },
    nuclear: { br: 'econ', row: 1, col: 1, cost: 40000, work: 3600, req: ['automation'] },
    globalTrade: { br: 'econ', row: 2, col: 0, cost: 35000, work: 3000, req: ['smartCities'] },
    fusion: { br: 'econ', row: 2, col: 1, cost: 120000, work: 10500, req: ['nuclear'] },
    infantry: { br: 'army', row: 0, col: 0, cost: 12000, work: 1050 },
    conscription: { br: 'army', row: 1, col: 0, cost: 20000, work: 1800, req: ['infantry'] },
    armor: { br: 'army', row: 1, col: 1, cost: 35000, work: 3000, req: ['infantry'] },
    fortification: { br: 'army', row: 2, col: 0, cost: 30000, work: 2700, req: ['conscription'] },
    supplyNet: { br: 'army', row: 2, col: 1, cost: 45000, work: 3900, req: ['armor'] },
    navy: { br: 'air', row: 0, col: 0, cost: 15000, work: 1350 },
    aviation: { br: 'air', row: 0, col: 1, cost: 25000, work: 2100 },
    airborne: { br: 'air', row: 1, col: 0, cost: 40000, work: 3300, req: ['aviation'] },
    jets: { br: 'air', row: 1, col: 1, cost: 45000, work: 3900, req: ['aviation'] },
    stealth: { br: 'air', row: 2, col: 1, cost: 90000, work: 7800, req: ['jets'] },
    rocketry: { br: 'rocket', row: 0, col: 0, cost: 40000, work: 3600 },
    missileDefense: { br: 'rocket', row: 1, col: 0, cost: 35000, work: 3000, req: ['rocketry'] },
    ballistic: { br: 'rocket', row: 1, col: 1, cost: 70000, work: 6000, req: ['rocketry'] },
    satellites: { br: 'rocket', row: 2, col: 0, cost: 60000, work: 5400, req: ['missileDefense'] },
    spaceProgram: { br: 'rocket', row: 3, col: 0, cost: 200000, work: 18000, req: ['satellites'] }
  };
  UG.TECH_KEYS = Object.keys(UG.TECHS);
  UG.BRANCHES = ['econ', 'army', 'air', 'rocket'];
  UG.MAX_QUEUE = 5;

  // Kardashev scale from the real formula K = (log10(P) - 6) / 10, P in watts.
  UG.kardashev = p => {
    const total = p.workers + p.troops + p.field;
    const watts = 2.5e12 * (p.energyProd + total / 5000);
    return Math.max(0, (Math.log10(Math.max(1, watts)) - 6) / 10);
  };

  const emptyCount = () => { const o = {}; for (const k of STRUCT_TYPES) o[k] = 0; return o; };

  UG.newPlayer = function (id, o) {
    const tech = {};
    for (const k of UG.TECH_KEYS) tech[k] = 0;
    return {
      id, name: o.name || '', nameParts: o.nameParts || null,
      color: o.color, rgb: UG.hexToRgb(o.color),
      isBot: !!o.isBot, persona: o.persona || null, rebelOf: o.rebelOf || 0,
      alive: false, spawned: false, eliminatedAt: 0,
      cells: 0, area: 0, hab: 0, effHab: 0, maxArea: 0,
      workers: 0, troops: 0, field: 0,
      credits: 0, income: 0, growth: 0, cap: C.CAP_BASE, train: 0,
      army: 0.3,
      energyProd: 0, energyUse: 0, power: 1, science: 0, unrest: 0,
      tech, research: null, queue: [],
      planes: 0, planesOut: 0, planeProg: 0, planeCap: 0,
      capitalId: 0, count: emptyCount(), countAll: emptyCount(), countOwn: emptyCount(),
      defStructs: [], silos: [], shields: [], airports: [], ports: [], supply: [],
      portComps: new Set(), airComps: new Set(), homeComp: -1, comps: [],
      cx: 0, cy: 0, cz: 0, labelCell: -1,
      lastAttackedBy: {}, notified: {}, warned: {},
      ai: null
    };
  };

  UG.playerName = function (p) {
    if (!p) return UG.t('neutral');
    if (p.nameParts) {
      const L = UG.lang === 'tr' ? 'tr' : 'en';
      return UG.BOT_ADJ[L][p.nameParts[0]] + ' ' + UG.BOT_NOUN[L][p.nameParts[1]];
    }
    return p.name;
  };

  class Sim {
    constructor(world, settings) {
      this.w = world;
      this.settings = settings;
      this.rng = new UG.RNG((settings.seed | 0) ^ 0x9e3779b9);
      const N = world.N;
      this.owner = new Uint16Array(N);
      this.structAt = new Int32Array(N).fill(-1);
      this.scorch = new Uint8Array(N);
      this.scorchList = [];
      this.dirty = [];
      this.dirtyFlag = new Uint8Array(N);
      this.players = [null];
      this.structs = new Map();
      this.nextStructId = 1;
      this.attacks = [];
      this.nextAttackId = 1;
      this.boats = [];
      this.nextBoatId = 1;
      this.missiles = [];
      this.missions = [];
      this.nextMissionId = 1;
      this.bombed = [];
      this.explosions = [];
      this.time = 0;
      this.tickN = 0;
      this.phase = 'spawn';
      this.protectionLeft = C.PROTECTION;
      this.listeners = [];
      this.adj = null; this.adjN = null; this.coastN = null;
      this.parent = new Int32Array(N);
      this.won = null;
    }

    on(fn) { this.listeners.push(fn); }
    emit(type, data) { for (const fn of this.listeners) fn(type, data || {}); }
    feed(key, params, kind) { this.emit('feed', { key, params, kind: kind || 'info' }); }

    // ---------- setup ----------
    setupNew() {
      const s = this.settings, rng = this.rng;
      const human = UG.newPlayer(1, { name: s.playerName || UG.t('defaultName'), color: s.playerColor });
      this.players.push(human);
      // Bots never get a colour close to the player's, so your land always stands out.
      const colors = UG.PLAYER_COLORS.filter(c => UG.colorDist(c, s.playerColor) > 110);
      for (let k = colors.length - 1; k > 0; k--) { const j = rng.int(k + 1); [colors[k], colors[j]] = [colors[j], colors[k]]; }
      for (let k = 0; k < s.botCount; k++) {
        const p = UG.newPlayer(k + 2, {
          isBot: true, color: colors[k % colors.length], nameParts: this.freshName(), persona: rng.pick(UG.PERSONAS)
        });
        this.players.push(p);
        UG.AI.init(this, p);
      }
      this.spawnBots();
      this.perSecond();
    }

    freshName() {
      const used = new Set();
      for (let id = 1; id < this.players.length; id++) { const q = this.players[id]; if (q && q.nameParts) used.add(q.nameParts[0] * 100 + q.nameParts[1]); }
      const nA = UG.BOT_ADJ.en.length, nN = UG.BOT_NOUN.en.length;
      let a, n, tries = 0;
      do { a = this.rng.int(nA); n = this.rng.int(nN); tries++; } while (used.has(a * 100 + n) && tries < 300);
      return [a, n];
    }

    spawnBots() {
      const w = this.w, rng = this.rng;
      const cands = [];
      for (let i = 0; i < w.N; i++) if (w.land[i] && w.habit[i] >= 0.6 && w.compSize[w.comp[i]] >= 300) cands.push(i);
      const placed = [];
      let minDot = Math.cos(0.32);
      for (let id = 2; id < this.players.length; id++) {
        const p = this.players[id];
        for (let tries = 0; tries < 3000; tries++) {
          const c = cands[rng.int(cands.length)];
          if (this.owner[c] !== 0) continue;
          let good = true;
          for (const q of placed) if (w.dot(c, q) > minDot) { good = false; break; }
          if (good) { this.spawnPlayer(p, c); placed.push(c); break; }
          if (tries % 250 === 249) minDot = Math.cos(Math.acos(minDot) * 0.85);
        }
      }
    }

    spawnPlayer(p, cell) {
      const rad = C.SPAWN_RADIUS * this.w.cellRad;
      this.w.forRadius(cell, rad, c => { if (this.w.land[c] && this.owner[c] === 0) this.setOwner(c, p.id); });
      if (this.owner[cell] !== p.id) this.setOwner(cell, p.id);
      p.spawned = true; p.alive = true;
      const pop = C.START_POP;
      p.workers = pop * (1 - p.army); p.troops = pop * p.army;
      p.credits = C.START_CREDITS;
      this.addStruct(p.id, 'capital', cell, true);
      p.cx = this.w.vx[cell]; p.cy = this.w.vy[cell]; p.cz = this.w.vz[cell];
      p.labelCell = cell;
    }

    humanSpawn(cell) {
      if (this.phase !== 'spawn') return { ok: false, reason: 'spawnInvalid' };
      if (cell < 0 || !this.w.land[cell] || this.owner[cell] !== 0) return { ok: false, reason: 'spawnInvalid' };
      const minDot = Math.cos(7 * this.w.cellRad);
      for (const s of this.structs.values()) {
        if (s.type === 'capital' && this.w.dot(s.cell, cell) > minDot) return { ok: false, reason: 'spawnClose' };
      }
      this.spawnPlayer(this.players[1], cell);
      this.phase = 'play';
      this.protectionLeft = C.PROTECTION;
      this.feed('evGameStart', null, 'good');
      this.perSecond();
      return { ok: true };
    }

    // ---------- ownership ----------
    markDirty(i) {
      if (i >= 0 && !this.dirtyFlag[i]) { this.dirtyFlag[i] = 1; this.dirty.push(i); }
    }

    setOwner(i, nw) {
      const old = this.owner[i];
      if (old === nw) return;
      const w = this.w, ar = w.area[i], hb = w.habit[i] * ar;
      if (old > 0) { const p = this.players[old]; p.cells--; p.area -= ar; p.hab -= hb; }
      if (nw > 0) { const p = this.players[nw]; p.cells++; p.area += ar; p.hab += hb; }
      this.owner[i] = nw;
      this.markDirty(i);
      const b = i * 4, nb = w.nb;
      this.markDirty(nb[b]); this.markDirty(nb[b + 1]); this.markDirty(nb[b + 2]); this.markDirty(nb[b + 3]);
      if (this.structAt[i] >= 0) this.onStructCellChange(i, old, nw);
    }

    recomputeTerritory() {
      for (let id = 1; id < this.players.length; id++) { const p = this.players[id]; p.cells = 0; p.area = 0; p.hab = 0; }
      const w = this.w;
      for (let i = 0; i < w.N; i++) {
        const o = this.owner[i];
        if (!o) continue;
        const p = this.players[o];
        p.cells++; p.area += w.area[i]; p.hab += w.habit[i] * w.area[i];
      }
    }

    // ---------- structures ----------
    // `by` is who built it: only your own buildings raise the price of the next one
    addStruct(owner, type, cell, built, by) {
      const s = { id: this.nextStructId++, type, cell, owner, by: by != null ? by : owner, built: !!built, prog: built ? 1 : 0, cd: 0 };
      this.structs.set(s.id, s);
      this.structAt[cell] = s.id;
      if (type === 'capital') this.players[owner].capitalId = s.id;
      this.recount(owner);
      return s;
    }

    removeStruct(s) {
      this.structs.delete(s.id);
      if (this.structAt[s.cell] === s.id) this.structAt[s.cell] = -1;
      const p = this.players[s.owner];
      if (s.type === 'capital' && p && p.capitalId === s.id) p.capitalId = 0;
      this.recount(s.owner);
    }

    recount(pid) {
      const p = this.players[pid];
      if (!p) return;
      const w = this.w, T = p.tech;
      const c = emptyCount(), ca = emptyCount(), own = emptyCount();
      p.defStructs = []; p.silos = []; p.shields = []; p.airports = []; p.ports = []; p.supply = [];
      p.portComps = new Set(); p.airComps = new Set();
      let use = 0;
      for (const s of this.structs.values()) {
        if (s.owner !== pid) continue;
        ca[s.type]++;
        if (s.by === pid) own[s.type]++;
        if (!s.built) continue;
        c[s.type]++;
        use += UG.STRUCTS[s.type].power || 0;
        if (s.type === 'fort' || s.type === 'capital') p.defStructs.push(s);
        if (s.type === 'silo') p.silos.push(s);
        if (s.type === 'shield') p.shields.push(s);
        if (s.type === 'airport') { p.airports.push(s); p.airComps.add(w.comp[s.cell]); }
        if (s.type === 'port') { p.ports.push(s); p.portComps.add(w.comp[s.cell]); }
        if (SUPPLY[s.type]) p.supply.push(s.cell);
      }
      p.count = c; p.countAll = ca; p.countOwn = own;
      const cap = this.structs.get(p.capitalId);
      p.homeComp = cap ? w.comp[cap.cell] : -1;
      let plant = C.ENERGY_PLANT * (T.nuclear ? 2 : 1) * (T.fusion ? 2 : 1);
      p.energyProd = ((p.capitalId ? C.ENERGY_CAPITAL : 0) + c.plant * plant) * (T.spaceProgram ? 1.25 : 1);
      p.energyUse = use;
      p.power = use > 0 ? Math.min(1, p.energyProd / use) : 1;
      p.planeCap = c.airport * C.PLANES_PER_AIRPORT;
    }

    onStructCellChange(i, old, nw) {
      const s = this.structs.get(this.structAt[i]);
      if (!s) return;
      if (nw === 0) {
        this.removeStruct(s);
        if (s.type === 'capital' && old > 0) this.relocateCapital(this.players[old]);
        return;
      }
      if (s.type === 'capital') {
        this.removeStruct(s);
        this.addStruct(nw, 'city', i, true, old);
        const op = this.players[old];
        if (old === 1) this.feed('evCapitalLost', null, 'bad');
        if (nw === 1) this.feed('evCapitalTaken', { name: UG.playerName(op) }, 'good');
        this.relocateCapital(op);
      } else if (old > 0 && this.rng.next() < 0.35) {
        // some buildings do not survive the fighting
        this.removeStruct(s);
      } else {
        s.owner = nw;
        this.recount(old);
        this.recount(nw);
      }
    }

    relocateCapital(p) {
      if (!p || p.cells <= 0 || p.capitalId) return;
      for (const s of this.structs.values()) {
        if (s.owner === p.id && s.type === 'city' && s.built) {
          const cell = s.cell;
          this.removeStruct(s);
          this.addStruct(p.id, 'capital', cell, true);
          return;
        }
      }
      const w = this.w;
      let best = -1, bd = -2;
      for (let i = 0; i < w.N; i++) {
        if (this.owner[i] !== p.id || this.structAt[i] >= 0) continue;
        const d = w.vx[i] * p.cx + w.vy[i] * p.cy + w.vz[i] * p.cz;
        if (d > bd) { bd = d; best = i; }
      }
      if (best >= 0) this.addStruct(p.id, 'capital', best, true);
    }

    structCost(p, type) {
      const S = UG.STRUCTS[type];
      return Math.round(S.cost * Math.pow(S.mult, p.countOwn[type]) / 100) * 100;
    }

    canPlace(p, type, cell) {
      const w = this.w;
      if (cell < 0 || !w.land[cell] || this.owner[cell] !== p.id) return 'notOwned';
      if (this.structAt[cell] >= 0) return 'occupied';
      const S = UG.STRUCTS[type];
      if (S.req && !p.tech[S.req]) return 'needTech';
      if (S.coast && !w.coast[cell]) return 'needCoast';
      const minDot = Math.cos(C.STRUCT_SPACING * w.cellRad);
      for (const s of this.structs.values()) if (w.dot(s.cell, cell) > minDot) return 'tooClose';
      if (p.credits < this.structCost(p, type)) return 'noCredits';
      return null;
    }

    cmdBuild(pid, type, cell) {
      const p = this.players[pid];
      if (!p || !p.alive || !UG.STRUCTS[type] || type === 'capital') return { ok: false, reason: 'notOwned' };
      const err = this.canPlace(p, type, cell);
      if (err) return { ok: false, reason: err };
      p.credits -= this.structCost(p, type);
      this.addStruct(pid, type, cell, false);
      return { ok: true };
    }

    // Distance in cells from a cell to the player's nearest supply point (capital, city, barracks, fort, port, airport).
    supplyDist(p, c, base) {
      const w = this.w;
      let best = -2;
      for (const s of p.supply) { const d = w.dot(s, c); if (d > best) best = d; }
      if (base != null && base >= 0) { const d = w.dot(base, c); if (d > best) best = d; }
      if (best < -1.5) return 999;
      return Math.acos(Math.min(1, best)) / w.cellRad;
    }

    // ---------- research ----------
    techState(p, key) {
      const T = UG.TECHS[key];
      if (p.tech[key]) return 'done';
      if (p.research && p.research.key === key) return 'active';
      if (p.queue.includes(key)) return 'queued';
      if (T.req && T.req.some(r => !p.tech[r])) return 'locked';
      return 'open';
    }

    cmdResearch(pid, key) {
      const p = this.players[pid], T = UG.TECHS[key];
      if (!p || !T) return { ok: false, reason: 'maxed' };
      const st = this.techState(p, key);
      if (st === 'done') return { ok: false, reason: 'maxed' };
      if (st === 'active') return { ok: false, reason: 'busy' };
      if (st === 'queued') { p.queue = p.queue.filter(k => k !== key); return { ok: true, unqueued: true }; }
      if (st === 'locked') {
        // queue the missing prerequisites first, if they are reachable
        const chain = [];
        const add = k => {
          if (p.tech[k] || chain.includes(k) || p.queue.includes(k) || (p.research && p.research.key === k)) return;
          for (const r of UG.TECHS[k].req || []) add(r);
          chain.push(k);
        };
        add(key);
        if (p.queue.length + chain.length > UG.MAX_QUEUE + (p.research ? 0 : 1)) return { ok: false, reason: 'queueFull' };
        p.queue.push(...chain);
        if (!p.research) this.startNextResearch(p);
        return { ok: true, queued: true };
      }
      if (p.research) {
        if (p.queue.length >= UG.MAX_QUEUE) return { ok: false, reason: 'queueFull' };
        p.queue.push(key);
        return { ok: true, queued: true };
      }
      if (p.credits < T.cost) return { ok: false, reason: 'noCredits' };
      p.credits -= T.cost;
      p.research = { key, prog: 0, work: T.work };
      return { ok: true };
    }

    startNextResearch(p) {
      while (!p.research && p.queue.length) {
        const key = p.queue[0], T = UG.TECHS[key];
        if (p.tech[key]) { p.queue.shift(); continue; }
        if (T.req && T.req.some(r => !p.tech[r])) return;
        if (p.credits < T.cost) return; // wait for the money
        p.queue.shift();
        p.credits -= T.cost;
        p.research = { key, prog: 0, work: T.work };
      }
    }

    finishResearch(p) {
      const key = p.research.key;
      p.tech[key] = 1;
      p.research = null;
      this.recount(p.id);
      if (p.id === 1) this.feed('evResearchDone', { name: UG.t('tech_' + key) }, 'good');
      this.startNextResearch(p);
    }

    setArmy(pid, v) {
      const p = this.players[pid];
      if (p) p.army = UG.clamp(v, C.MIN_ARMY, C.MAX_ARMY);
    }

    // ---------- economy ----------
    econ(p, dt) {
      const T = p.tech, cnt = p.count;
      const total = p.workers + p.troops + p.field;
      const cityCap = C.CITY_CAP * (T.smartCities ? 1.5 : 1);
      const calm = 1 / (1 + p.unrest); // unrest slows growth and income and lowers capacity
      const cap = p.cap = ((p.capitalId ? C.CAP_BASE : C.CAP_BASE * 0.5) + p.effHab * C.CAP_PER_HAB + cnt.city * cityCap) / (1 + p.unrest * 0.8);
      let g = C.GROWTH * (T.smartCities ? 1.25 : 1) * total * (1 - total / cap);
      if (g > 0) g *= calm; else g *= 0.5;
      if (total < 50 && g < 5) g = 5; // a tiny colony can always regrow
      p.growth = g;
      p.workers = Math.max(0, p.workers + g * dt);

      const barr = cnt.barracks * C.BARRACKS_TROOPS * (T.conscription ? 1.5 : 1);
      const want = Math.min(total * C.MAX_ARMY, p.army * total + barr);
      const mil = p.troops + p.field;
      const trainMax = C.TRAIN * total * (1 + 0.25 * cnt.barracks) * (T.conscription ? 1.5 : 1);
      let tr = 0;
      if (mil < want) {
        tr = Math.min(want - mil, trainMax * dt, p.workers);
        p.workers -= tr; p.troops += tr;
      } else if (mil > want * 1.02 && p.troops > 0) {
        const d = Math.min(mil - want, C.DEMOB * total * dt, p.troops);
        p.troops -= d; p.workers += d; tr = -d;
      }
      p.train = dt ? tr / dt : 0;
      p.armyWant = want;

      const pw = p.power;
      const inc = (p.workers * C.CREDIT_PER_WORKER * (T.globalTrade ? 1.2 : 1) +
        cnt.factory * C.FACTORY_INCOME * (T.automation ? 1.4 : 1) * pw +
        cnt.port * (T.globalTrade ? C.PORT_TRADE : 0) +
        (p.capitalId ? C.CAPITAL_INCOME : 0)) * calm;
      p.income = inc;
      p.credits += inc * dt;

      const sci = p.science = ((p.capitalId ? C.SCI_CAPITAL : 0) + cnt.university * C.SCI_UNI * pw) * (T.satellites ? 1.3 : 1);
      if (p.research) {
        p.research.prog += sci * dt;
        if (p.research.prog >= p.research.work) this.finishResearch(p);
      }

      // airports build planes while there is room and money
      if (cnt.airport && p.planes + p.planesOut < p.planeCap) {
        p.planeProg += cnt.airport * pw * dt / C.PLANE_TIME;
        if (p.planeProg >= 1) {
          if (p.credits >= C.PLANE_COST) { p.credits -= C.PLANE_COST; p.planes++; p.planeProg -= 1; }
          else p.planeProg = 1;
        }
      } else p.planeProg = 0;
    }

    totalPop(p) { return p.workers + p.troops + p.field; }

    // ---------- main loop ----------
    tick() {
      if (this.phase === 'spawn') return;
      const dt = DT;
      this.time += dt;
      this.tickN++;
      if (this.protectionLeft > 0) {
        this.protectionLeft -= dt;
        if (this.protectionLeft <= 0) { this.protectionLeft = 0; this.feed('evProtectionEnd', null, 'warn'); }
      }
      const P = this.players;
      for (let id = 1; id < P.length; id++) { P[id].field = 0; P[id].planesOut = 0; }
      for (const a of this.attacks) P[a.attacker].field += a.troops;
      for (const b of this.boats) P[b.owner].field += b.troops;
      for (const m of this.missions) { P[m.owner].planesOut += m.planes; P[m.owner].field += m.troops || 0; }

      for (let id = 1; id < P.length; id++) if (P[id].alive) this.econ(P[id], dt);

      for (const s of this.structs.values()) {
        if (s.cd > 0) s.cd -= dt;
        if (!s.built) {
          s.prog += dt / UG.STRUCTS[s.type].time;
          if (s.prog >= 1) {
            s.prog = 1; s.built = true;
            this.recount(s.owner);
            if (s.owner === 1) this.feed('evBuilt', { name: UG.t('s_' + s.type) }, 'good');
          }
        }
      }

      for (const a of this.attacks) if (!a.done) this.stepAttack(a);
      this.attacks = this.attacks.filter(a => !a.done);
      this.stepBoats();
      this.stepMissiles(dt);
      this.stepAir(dt);

      if (this.tickN % 10 === 0) this.perSecond();

      for (let id = 2; id < P.length; id++) {
        const p = P[id];
        if (p.alive && p.ai && this.time >= p.ai.next) UG.AI.think(this, p);
      }
    }

    perSecond() {
      if (this.phase === 'play' && this.protectionLeft <= 0 && this.tickN % 300 === 0) this.checkRebellions();
      const w = this.w, N = w.N, own = this.owner, nb = w.nb, land = w.land, comp = w.comp;
      const P = this.players, n = P.length, nC = w.compSize.length;
      const adj = new Int32Array(n * n), adjN = new Int32Array(n), coastN = new Int32Array(n);
      const sx = new Float64Array(n), sy = new Float64Array(n), sz = new Float64Array(n);
      const habC = new Float32Array(n * nC), cellsC = new Int32Array(n * nC);
      for (let i = 0; i < N; i++) {
        const o = own[i];
        if (!o) continue;
        sx[o] += w.vx[i]; sy[o] += w.vy[i]; sz[o] += w.vz[i];
        const ci = o * nC + comp[i];
        habC[ci] += w.habit[i] * w.area[i]; cellsC[ci]++;
        const b = i * 4;
        for (let k = 0; k < 4; k++) {
          const j = nb[b + k];
          if (j < 0) continue;
          const q = own[j];
          if (q === o) continue;
          if (q === 0) { if (land[j]) adjN[o]++; else coastN[o]++; }
          else if (k === 1 || k === 2) { adj[o * n + q]++; adj[q * n + o]++; }
        }
      }
      this.adj = adj; this.adjN = adjN; this.coastN = coastN;

      const total = w.totalLandArea;
      for (let id = 1; id < n; id++) {
        const p = P[id];
        const L = Math.hypot(sx[id], sy[id], sz[id]);
        if (L > 0) { p.cx = sx[id] / L; p.cy = sy[id] / L; p.cz = sz[id] / L; }
        // land on other land masses counts less unless a port or airport links it home
        const far = p.tech.supplyNet ? 0.75 : 0.5;
        const homePort = p.portComps.has(p.homeComp), homeAir = p.airComps.has(p.homeComp);
        let eff = 0;
        const comps = [];
        for (let c = 0; c < nC; c++) {
          const cells = cellsC[id * nC + c];
          if (!cells) continue;
          const hab = habC[id * nC + c];
          let link = 'none';
          if (c === p.homeComp) link = 'home';
          else if (homePort && p.portComps.has(c)) link = 'sea';
          else if (homeAir && p.airComps.has(c)) link = 'air';
          eff += link === 'none' ? hab * far : hab;
          comps.push({ comp: c, cells, link });
        }
        p.effHab = eff;
        p.comps = comps;
        p.unrest = C.UNREST_K * Math.max(0, p.area / total - C.UNREST_FREE);
        if (id === 1 && p.alive && this.phase === 'play') this.adviseHuman(p);
      }
      const best = new Float64Array(n).fill(-2), bestCell = new Int32Array(n).fill(-1);
      for (let i = 0; i < N; i++) {
        const o = own[i];
        if (!o) continue;
        const p = P[o];
        const d = w.vx[i] * p.cx + w.vy[i] * p.cy + w.vz[i] * p.cz;
        if (d > best[o]) { best[o] = d; bestCell[o] = i; }
      }
      for (let id = 1; id < n; id++) {
        const p = P[id];
        p.labelCell = bestCell[id];
        if (p.area > p.maxArea) p.maxArea = p.area;
        if (p.alive && p.spawned && p.cells <= 0) this.eliminate(p);
        if (p.alive && !p.research && p.queue.length) this.startNextResearch(p);
      }

      for (let k = this.scorchList.length - 1; k >= 0; k--) {
        const c = this.scorchList[k];
        const v = Math.max(0, this.scorch[c] - 8);
        this.scorch[c] = v;
        this.markDirty(c);
        if (!v) { this.scorchList[k] = this.scorchList[this.scorchList.length - 1]; this.scorchList.pop(); }
      }
      if (this.bombed.length) this.bombed = this.bombed.filter(z => z.until > this.time);
      this.checkVictory();
    }

    // One-time hints for the player when something needs attention.
    adviseHuman(p) {
      const once = (key, kind, params) => {
        if (p.warned[key] && this.time - p.warned[key] < 120) return;
        p.warned[key] = this.time;
        this.feed(key, params, kind);
      };
      if (p.power < 1 && p.energyUse > 0) once('evLowPower', 'warn');
      if (p.comps.some(c => c.link === 'none' && c.cells >= 8)) once('evCutOff', 'warn');
      if (p.unrest > 0.15) once('evUnrest', 'warn');
    }

    // Big empires crack: a far-away region may declare independence as a new rival.
    checkRebellions() {
      const total = this.w.totalLandArea;
      const diff = this.settings.difficulty;
      for (let id = 1; id < this.players.length; id++) {
        const p = this.players[id];
        if (!p.alive) continue;
        let thr = C.REBEL_SHARE;
        if (id === 1) thr = diff === 'easy' ? 0.3 : diff === 'normal' ? 0.22 : 0.18;
        const share = p.area / total;
        if (share > thr && this.rng.next() < Math.min(0.6, (share - thr) * 2)) this.rebel(p);
      }
    }

    rebel(p) {
      if (this.players.length >= C.MAX_PLAYERS) return;
      const w = this.w, own = this.owner, rng = this.rng;
      let seed = -1, best = -1, found = 0;
      for (let t = 0; t < 20000 && found < 80; t++) {
        const c = rng.int(w.N);
        if (own[c] !== p.id) continue;
        found++;
        const d = this.supplyDist(p, c);
        if (d > best) { best = d; seed = c; }
      }
      if (seed < 0 || best < 10) return;
      const cap = this.structs.get(p.capitalId);
      const want = UG.clamp(Math.round(p.cells * 0.08), 60, 2500);
      const g = w.newGen(), st = w.stamp, q = w.queue, nb = w.nb;
      let h = 0, t = 0;
      q[t++] = seed; st[seed] = g;
      while (h < t && t < want) {
        const c = q[h++];
        const b = c * 4;
        for (let d = 0; d < 4 && t < want; d++) {
          const j = nb[b + d];
          if (j < 0 || st[j] === g || own[j] !== p.id || (cap && j === cap.cell)) continue;
          st[j] = g; q[t++] = j;
        }
      }
      const region = Array.from(q.subarray(0, t));
      if (region.length < 20) return;
      const usedColors = new Set(this.players.slice(1).filter(x => x.alive).map(x => x.color));
      const free = UG.PLAYER_COLORS.filter(c => !usedColors.has(c) && UG.colorDist(c, this.players[1].color) > 110);
      const color = free.length ? rng.pick(free) : rng.pick(UG.PLAYER_COLORS);
      const id = this.players.length;
      const r = UG.newPlayer(id, { isBot: true, color, nameParts: this.freshName(), persona: rng.pick(UG.PERSONAS), rebelOf: p.id });
      this.players.push(r);
      UG.AI.init(this, r);
      let area = 0, hab = 0;
      for (const c of region) { area += w.area[c]; hab += w.habit[c] * w.area[c]; }
      const dens = p.troops / Math.max(1, p.area);
      const take = Math.min(p.troops * 0.5, dens * area * 2);
      p.troops -= take;
      for (const c of region) this.setOwner(c, id);
      r.spawned = true; r.alive = true;
      r.troops = take + 800;
      r.workers = Math.max(2000, hab * C.CAP_PER_HAB * 0.6);
      r.credits = 15000;
      if (!r.capitalId) {
        let capCell = -1;
        for (const c of region) if (this.structAt[c] < 0) { capCell = c; break; }
        if (capCell >= 0) this.addStruct(id, 'capital', capCell, true);
      }
      r.lastAttackedBy[p.id] = this.time;
      p.lastAttackedBy[id] = this.time;
      if (p.id === 1) this.feed('evRebelYou', { rebel: UG.playerName(r) }, 'bad');
      else this.feed('evRebel', { name: UG.playerName(p), rebel: UG.playerName(r) }, 'info');
    }

    eliminate(p) {
      p.alive = false;
      p.eliminatedAt = this.time;
      for (const a of this.attacks) {
        if (a.attacker === p.id) { a.done = true; a.troops = 0; }
        else if (a.target === p.id && !a.done) this.endAttack(a);
      }
      this.attacks = this.attacks.filter(a => !a.done);
      this.boats = this.boats.filter(b => b.owner !== p.id);
      this.missions = this.missions.filter(m => m.owner !== p.id);
      for (const s of Array.from(this.structs.values())) if (s.owner === p.id) this.removeStruct(s);
      p.troops = p.workers = 0;
      p.planes = 0;
      p.research = null; p.queue = [];
      if (p.id === 1) this.feed('evYouEliminated', null, 'bad');
      else this.feed('evEliminated', { name: UG.playerName(p) }, 'info');
    }

    checkVictory() {
      if (this.phase !== 'play') return;
      const human = this.players[1];
      if (!human.alive) { this.end(false, 'eliminated'); return; }
      const mode = this.settings.victory;
      if (mode === 'domination') {
        const total = this.w.totalLandArea;
        for (let id = 1; id < this.players.length; id++) {
          const p = this.players[id];
          if (p.alive && p.area / total >= 0.8) { this.end(id === 1, id === 1 ? 'domination' : 'botDomination', p); return; }
        }
      } else if (mode === 'eliminate') {
        let bots = 0;
        for (let id = 2; id < this.players.length; id++) if (this.players[id].alive) bots++;
        if (bots === 0) this.end(true, 'eliminate');
      }
    }

    end(won, why, who) {
      this.phase = 'ended';
      this.won = won;
      this.emit('end', { won, why, who });
    }
  }
  UG.Sim = Sim;
})(window.UG);
