'use strict';
// The world economy. One step is one day; a month has 30 days. All state is plain data, so saving is JSON.
(function (UG) {
  const GK = UG.GOOD_KEYS, G = UG.GOODS, B = UG.BUILDS;
  const D = 1 / 30;
  const C = UG.C = {
    TAX: 26, TAX_MUL: [0.7, 1, 1.35], TAX_HAPPY: [12, 0, -15],
    NEED: 1.6, UPKEEP: 9, FEE: 0.08, RICH: [0, 0.7, 1, 1.35], SUN: [0.4, 0.75, 1, 1.25],
    DEPLETE: 0.007, FLOOR: 0.2, HAPPY: 55, CRISIS_HAPPY: 22, CRISIS_MONTHS: 4, DEALS: 4, BROKE: 0.5,
    GROWTH: { energy: 0.004, metal: 0.004, rare: 0.004, parts: 0.009, chips: 0.016, fuel: 0.014 },
    PUBLIC: 0.62, PUBLIC_GROWTH: 0.014, COST: 1.5, LEVEL_COST: 0.75
  };
  const zero = () => { const o = {}; for (const k of GK) o[k] = 0; return o; };
  const mod = (p, k) => { const m = UG.POWERS[p].mods[k]; return m == null ? 1 : m; };
  const ok = extra => Object.assign({ ok: true }, extra);
  const no = why => ({ ok: false, why });

  class Sim {
    constructor(o) {
      if (o.save) { Object.assign(this, o.save); this.rng = new UG.RNG(1); this.rng.s = o.save.rngS; this.listeners = []; return; }
      this.seed = o.seed; this.human = o.power || 0;
      this.rng = new UG.RNG(o.seed ^ 0x51f15e); this.listeners = [];
      this.day = 0; this.phase = 'play'; this.lastEvent = 0; this.nextId = 1;
      this.deals = []; this.offers = []; this.events = []; this.news = []; this.paper = null; this.seen = {};
      this.volume = 0; this.leader = 0;
      this.market = { price: {}, hist: {}, D0: {}, S0: {} };
      for (const g of GK) { this.market.price[g] = G[g].base; this.market.hist[g] = [G[g].base]; }
      this.rel = UG.POWERS.map(() => new Array(8).fill(0));
      for (const [a, b, v] of UG.START_REL) this.rel[a][b] = this.rel[b][a] = v;
      this.states = UG.STATES.map(S => {
        if (!S) return null;
        const list = [];
        for (const t in S.start) list.push({ type: t, lvl: S.start[t], job: 0, total: 0, stall: 0 });
        return { left: { energy: 1, metal: 1, rare: 1 }, b: list };
      });
      this.powers = UG.POWERS.map(P => {
        if (!P) return null;
        const human = P.id === this.human;
        const p = { id: P.id, human, credits: P.credits, stock: zero(), rate: zero(), make: zero(), use: zero(), auto: {}, happy: 55, tax: 1,
          crisis: 0, mood: [], short: 0, boost: 0, inc: {}, net: 0, score: 0, fails: 0 };
        for (const g of GK) p.auto[g] = { buy: !human || g === 'energy', sell: !human, keep: { energy: 40, metal: 40, rare: 20, parts: 20, chips: 10, fuel: 10 }[g] };
        Object.assign(p.stock, { energy: 60, metal: 45, rare: 30, parts: 30, chips: 16, fuel: 16 });
        return p;
      });
      // balance the outside world so that prices start calm
      for (let i = 1; i < 8; i++) this.produce(this.powers[i], 0);
      for (const g of GK) {
        let net = 0;
        for (let i = 1; i < 8; i++) net += this.powers[i].rate[g];
        const s0 = this.market.S0[g] = G[g].depth * 0.16;
        this.market.D0[g] = Math.max(s0 * 0.4, s0 + net * 0.85);
      }
      for (let i = 1; i < 8; i++) this.powers[i].score = this.scoreOf(this.powers[i]);
      this.addNews('n_start', {}, 9, true);
    }

    on(fn) { this.listeners.push(fn); }
    emit(t, d) { for (const f of this.listeners) f(t, d); }
    get month() { return Math.floor(this.day / 30); }
    me() { return this.powers[this.human]; }
    statesOf(pid) { const out = []; for (let s = 1; s < UG.STATES.length; s++) if (UG.STATES[s].power === pid) out.push(s); return out; }

    toSave() {
      const o = {};
      for (const k of Object.keys(this)) if (k !== 'listeners' && k !== 'rng') o[k] = this[k];
      o.rngS = this.rng.s;
      return o;
    }

    // ---------- production ----------
    pop(pid) { let t = 0; for (const s of this.statesOf(pid)) t += UG.STATES[s].pop; return Math.pow(t, 0.35); }
    need(pid) { return C.NEED * this.pop(pid) * mod(pid, 'need') * (0.6 + 0.4 * UG.POWERS[pid].wealth); }

    // What one building makes and uses per month at full speed.
    output(sid, b, lvl) {
      const S = UG.STATES[sid], T = B[b.type], pid = S.power, p = this.powers[pid], st = this.states[sid];
      let f = lvl == null ? b.lvl : lvl;
      const out = { make: {}, use: {}, credits: (T.credits || 0) * f, lvl: f };
      let eff = 0.85 + 0.3 * p.happy / 100;
      if (T.dep) eff *= C.RICH[S.rich[T.dep]] * st.left[T.dep];
      if (T.sun) eff *= C.SUN[S.sun];
      if (T.factory) eff *= mod(pid, 'factory') * (p.boost > 0 ? 1.15 : 1);
      for (const g in T.make) {
        const own = T.factory ? mod(pid, g) : mod(pid, b.type);
        out.make[g] = T.make[g] * f * eff * own;
      }
      const input = T.factory ? mod(pid, 'input') : 1;
      for (const g in T.use) out.use[g] = T.use[g] * f * input;
      return out;
    }

    // One day of work (dt = 1/30), or a dry run that only fills in the monthly rates (dt = 0).
    produce(p, dt) {
      const pid = p.id, make = zero(), use = zero();
      let city = 0, lvls = 0, cityLvls = 0;
      const want = this.need(pid);
      use.energy += want;
      if (dt) {
        const got = Math.min(p.stock.energy, want * dt);
        p.stock.energy -= got;
        p.short += (1 - got / (want * dt) - p.short) * 0.12;
      }
      const run = [];
      for (const s of this.statesOf(pid)) for (const b of this.states[s].b) if (b.lvl) run.push([s, b]);
      run.sort((x, y) => (B[x[1].type].factory ? 1 : 0) - (B[y[1].type].factory ? 1 : 0));
      for (const [s, b] of run) {
        const T = B[b.type];
        lvls += b.lvl;
        if (b.stall > 0) continue;
        const o = this.output(s, b);
        let k = 1;
        if (dt) for (const g in o.use) k = Math.min(k, p.stock[g] / Math.max(1e-6, o.use[g] * dt));
        k = UG.clamp(k, 0, 1);
        b.run = k;
        for (const g in o.use) { use[g] += o.use[g]; if (dt) p.stock[g] -= o.use[g] * dt * k; }
        for (const g in o.make) { make[g] += o.make[g] * k; if (dt) p.stock[g] += o.make[g] * dt * k; }
        city += o.credits; if (b.type === 'city') cityLvls += b.lvl;
        if (T.dep && dt) {
          const st = this.states[s], fl = UG.POWERS[pid].floor || C.FLOOR, was = st.left[T.dep];
          st.left[T.dep] = Math.max(fl, was - C.DEPLETE * b.lvl * k * dt * mod(pid, 'deplete') / mod(pid, 'deposit'));
          for (const mark of [0.6, 0.4, fl + 0.005]) if (was > mark && st.left[T.dep] <= mark) this.addNews(mark > 0.5 ? 'n_dep1' : mark > fl + 0.01 ? 'n_dep2' : 'n_dep3', { S: 's:' + s, G: 'g:' + T.dep, P: 'p:' + pid }, mark > 0.5 ? 4 : 5);
        }
      }
      for (const g of GK) { p.make[g] = make[g]; p.use[g] = use[g]; p.rate[g] = make[g] - use[g]; }
      const P = UG.POWERS[pid], years = Math.floor(this.day / 360);
      const inc = p.inc;
      inc.tax = C.TAX * this.pop(pid) * P.wealth * C.TAX_MUL[p.tax] * mod(pid, 'tax') * (0.75 + 0.5 * p.happy / 100) * (P.youth ? Math.pow(1 + P.youth, years) : 1);
      inc.city = city;
      // salaries, schools, army: people expect a little more every month, so standing still means falling behind
      inc.public = -C.TAX * this.pop(pid) * P.wealth * C.PUBLIC * (1 + C.PUBLIC_GROWTH * this.day / 30);
      inc.upkeep = -C.UPKEEP * lvls * mod(pid, 'upkeep');
      inc.debt = P.debt && this.month < 24 ? -P.debt : 0;
      inc.interest = p.credits < 0 ? p.credits * 0.02 : 0;
      inc.exchange = P.exchange ? (this.lastVolume || 0) * P.exchange : 0;
      p.cityLvls = cityLvls;
      let sum = 0; for (const k in inc) if (k !== 'trade' && k !== 'deals') sum += inc[k];
      p.net = sum;
      if (dt) p.credits += sum * dt;
    }

    // ---------- market ----------
    fee(p) { return C.FEE * mod(p.id, 'fee'); }
    // Cost of buying (q > 0) or income from selling (q < 0) right now, counting how the trade itself moves the price.
    quote(p, g, q) {
      const P0 = this.market.price[g], d = G[g].depth;
      const raw = Math.abs(P0 * d * (Math.exp(q / d) - 1));
      if (q > 0) return raw * (1 + this.fee(p));
      const card = g === 'energy' ? UG.POWERS[p.id].energyCard || 1 : 1;
      return raw * (1 - this.fee(p)) * card;
    }
    trade(p, g, q) {
      if (!q) return 0;
      const v = this.quote(p, g, q);
      this.market.price[g] *= Math.exp(q / G[g].depth);
      p.stock[g] += q;
      p.credits += q > 0 ? -v : v;
      p.tradeM = (p.tradeM || 0) + (q > 0 ? -v : v);
      this.volume += v;
      return v;
    }
    cmdTrade(pid, g, q) {
      const p = this.powers[pid];
      if (q < 0) { q = -Math.min(-q, p.stock[g]); if (q > -0.5) return no('noStock'); }
      else if (this.quote(p, g, q) > p.credits) return no('noCredits');
      const v = this.trade(p, g, q);
      return ok({ v, q });
    }
    autoTrade(p) {
      const limit = -this.debtLimit(p) * 0.6;
      for (const g of GK) {
        const a = p.auto[g], have = p.stock[g], flow = p.rate[g];
        if (a.buy && have < a.keep) {
          const q = Math.min(a.keep - have, Math.max(1, -flow * D * 2, a.keep * 0.1));
          if (p.credits - this.quote(p, g, q) > limit) this.trade(p, g, q);
        } else if (a.sell && have > a.keep * 1.1) this.trade(p, g, -Math.min(have - a.keep, Math.max(1, flow * D * 2, (have - a.keep) * 0.08)));
      }
    }
    stepMarket() {
      const M = this.market;
      for (const g of GK) {
        const x = M.price[g] / G[g].base;
        const net = M.D0[g] * Math.pow(1 + C.GROWTH[g], this.day / 30) * Math.pow(x, -0.7) - M.S0[g] * Math.pow(x, 0.5);
        M.price[g] = UG.clamp(M.price[g] * Math.exp(net * D / G[g].depth), G[g].base * 0.3, G[g].base * 8);
      }
    }

    // ---------- building ----------
    buildCost(pid, type, lvl) {
      const T = B[type], p = this.powers[pid], k = 1 + C.LEVEL_COST * lvl;
      const credits = Math.round(T.cost * C.COST * k * mod(pid, 'build') * (T.dep ? mod(pid, 'mineCost') : 1) / 5) * 5;
      const parts = Math.round(T.parts * k);
      const missing = Math.max(0, Math.ceil(parts - p.stock.parts));
      return { credits, parts, missing, total: credits + (missing ? this.quote(p, 'parts', missing) : 0), days: Math.round(T.months * 30 * mod(pid, 'time')) };
    }
    canBuild(sid, type) {
      const S = UG.STATES[sid], T = B[type], st = this.states[sid];
      if (st.b.length >= S.slots) return 'full';
      if (T.dep && !S.rich[T.dep]) return 'noDeposit';
      return null;
    }
    pay(pid, cost) {
      const p = this.powers[pid];
      if (p.credits < cost.total) return false;
      if (cost.missing) this.trade(p, 'parts', cost.missing);
      p.stock.parts -= cost.parts; p.credits -= cost.credits;
      return true;
    }
    cmdBuild(sid, type) {
      const pid = UG.STATES[sid].power, e = this.canBuild(sid, type);
      if (e) return no(e);
      const cost = this.buildCost(pid, type, 0);
      if (!this.pay(pid, cost)) return no('noCredits');
      this.states[sid].b.push({ type, lvl: 0, job: cost.days, total: cost.days, stall: 0 });
      return ok();
    }
    cmdUpgrade(sid, i) {
      const pid = UG.STATES[sid].power, b = this.states[sid].b[i];
      if (!b || b.job) return no('busy');
      if (b.lvl >= UG.MAX_LEVEL) return no('maxLevel');
      const cost = this.buildCost(pid, b.type, b.lvl);
      if (!this.pay(pid, cost)) return no('noCredits');
      b.job = b.total = cost.days;
      return ok();
    }
    cmdDemolish(sid, i) { this.states[sid].b.splice(i, 1); return ok(); }

    // ---------- trade deals ----------
    // give/get: {g: good or 'credits', q: per month}. `from` gives `give` and receives `get`.
    dealLimit(pid) { return C.DEALS + (UG.POWERS[pid].deals || 0); }
    dealCount(pid) { return this.deals.filter(d => d.a === pid || d.b === pid).length; }
    worth(p, x, incoming) {
      if (x.g === 'credits') return x.q;
      const f = p.rate[x.g], v = x.q * this.market.price[x.g];
      if (incoming) return v * (f < -1 ? 1.2 : f > 2 ? 0.75 : 0.95);
      return v * (f > 2 ? 0.85 : f < -1 ? 1.35 : 1.05);
    }
    // How `to` sees the offer: {ok, why, ratio}. ratio 1 = fair.
    judge(from, to, give, get) {
      const rel = this.rel[from][to], T = this.powers[to];
      if (rel < -50) return { ok: false, why: 'cold', ratio: 0 };
      if (this.dealCount(to) >= this.dealLimit(to)) return { ok: false, why: 'theyFull', ratio: 0 };
      if (give.g === get.g) return { ok: false, why: 'same', ratio: 0 };
      if (get.g !== 'credits' && T.rate[get.g] < get.q * 0.4 && T.stock[get.g] < get.q * 3) return { ok: false, why: 'cannot', ratio: 0 };
      if (get.g === 'credits' && T.net + T.credits / 12 < get.q) return { ok: false, why: 'cannot', ratio: 0 };
      const ratio = this.worth(T, give, true) * mod(from, 'offer') / Math.max(1, this.worth(T, get, false));
      const bar = 1 - rel * 0.0015;
      return { ok: ratio >= bar, why: ratio >= bar ? 'yes' : 'value', ratio: ratio / bar };
    }
    sign(a, b, give, get, months) {
      this.deals.push({ id: this.nextId++, a, b, give, get, left: months, months, miss: 0 });
      this.addRel(a, b, 3);
      this.addNews('n_deal', { A: 'p:' + a, B: 'p:' + b, X: give.g === 'credits' ? 'credits' : 'g:' + give.g, Y: get.g === 'credits' ? 'credits' : 'g:' + get.g }, a === this.human || b === this.human ? 4 : 2);
    }
    cmdOffer(to, give, get, months) {
      const me = this.human;
      if (this.dealCount(me) >= this.dealLimit(me)) return no('full');
      if (!(give.q > 0) || !(get.q > 0)) return no('amount');
      const j = this.judge(me, to, give, get);
      if (!j.ok) return no(j.why);
      this.sign(me, to, give, get, months);
      return ok();
    }
    cmdAccept(id) {
      const o = this.offers.find(x => x.id === id);
      if (!o) return no('gone');
      if (this.dealCount(this.human) >= this.dealLimit(this.human)) return no('full');
      this.offers = this.offers.filter(x => x !== o);
      this.sign(o.a, o.b, o.give, o.get, o.months);
      return ok();
    }
    cmdRefuse(id) { this.offers = this.offers.filter(x => x.id !== id); }
    cmdCancelDeal(id) {
      const d = this.deals.find(x => x.id === id);
      if (d) this.breakDeal(d, this.human);
    }
    breakDeal(d, who) {
      this.deals = this.deals.filter(x => x !== d);
      const other = d.a === who ? d.b : d.a;
      this.addRel(who, other, -16);
      this.addNews('n_dealBreak', { A: 'p:' + who, B: 'p:' + other }, 5, who === this.human || other === this.human);
    }
    runDeals() {
      for (const d of this.deals.slice()) {
        const A = this.powers[d.a], Bp = this.powers[d.b];
        const has = (p, x) => x.g === 'credits' ? p.credits >= x.q : p.stock[x.g] >= x.q - 0.01;
        const lateA = !has(A, d.give), lateB = !has(Bp, d.get);
        if (lateA || lateB) {
          const who = lateA ? d.a : d.b, other = lateA ? d.b : d.a;
          d.miss++;
          this.addRel(who, other, -5);
          if (d.miss >= 2) { this.breakDeal(d, who); continue; }
          if (who === this.human || other === this.human) this.emit('toast', { key: who === this.human ? 'dealLateMe' : 'dealLateThem', p: { P: 'p:' + other }, bad: true });
        } else {
          const move = (from, to, x) => {
            if (x.g === 'credits') { from.credits -= x.q; to.credits += x.q; } else { from.stock[x.g] -= x.q; to.stock[x.g] += x.q; }
            this.volume += x.g === 'credits' ? x.q : x.q * this.market.price[x.g];
          };
          move(A, Bp, d.give); move(Bp, A, d.get);
          d.miss = 0;
          this.addRel(d.a, d.b, 1);
        }
        if (--d.left <= 0) {
          this.deals = this.deals.filter(x => x !== d);
          this.addRel(d.a, d.b, 4);
          if (d.a === this.human || d.b === this.human) this.emit('toast', { key: 'dealDone', p: { P: 'p:' + (d.a === this.human ? d.b : d.a) } });
        }
      }
    }
    // what a good's deals bring to or take from the player each month
    dealFlow(pid, g) {
      let t = 0;
      for (const d of this.deals) {
        if (d.a === pid) { if (d.give.g === g) t -= d.give.q; if (d.get.g === g) t += d.get.q; }
        if (d.b === pid) { if (d.give.g === g) t += d.give.q; if (d.get.g === g) t -= d.get.q; }
      }
      return t;
    }
    addRel(a, b, v) {
      if (v > 0) v *= Math.max(mod(a, 'relGain'), mod(b, 'relGain'));
      this.rel[a][b] = this.rel[b][a] = UG.clamp(this.rel[a][b] + v, -100, 100);
    }

    // ---------- mood, crisis, defeat ----------
    debtLimit(p) { return 600 + 2 * Math.max(0, p.inc.tax || 0); }
    happyParts(p) {
      const m = UG.POWERS[p.id].mods;
      return { base: C.HAPPY + (m.happy || 0), tax: C.TAX_HAPPY[p.tax], city: Math.min(14, (p.cityLvls || 0) * 2),
        short: -45 * p.short * (m.shortAnger || 1), debt: p.credits < 0 ? -8 : 0, events: p.mood.reduce((s, x) => s + x.v * x.left / x.total, 0) };
    }
    monthMood(p) {
      const h = this.happyParts(p);
      let t = 0; for (const k in h) t += h[k];
      p.happy = UG.clamp(p.happy + (UG.clamp(t, 0, 100) - p.happy) * 0.25, 0, 100);
      for (const x of p.mood) x.left--;
      p.mood = p.mood.filter(x => x.left > 0);
      if (p.boost > 0) p.boost--;
      const broke = p.credits < -this.debtLimit(p) * C.BROKE;
      const bad = p.happy < C.CRISIS_HAPPY || broke;
      const max = C.CRISIS_MONTHS + (UG.POWERS[p.id].patience || 0);
      if (bad) {
        if (!p.crisis) this.addNews('n_crisis', { P: 'p:' + p.id }, 6, true);
        p.crisis++;
        if (p.crisis > max) {
          if (p.human) { this.phase = 'over'; this.emit('over', { why: broke ? 'debt' : 'mood' }); }
          else { // a rival gets a new government and starts over, weaker
            this.addNews('n_fall', { P: 'p:' + p.id }, 8, true);
            p.happy = 50; p.mood = []; p.credits = Math.max(900, p.credits); p.crisis = 0; p.fails++;
            for (let q = 1; q < 8; q++) if (q !== p.id) this.rel[p.id][q] = this.rel[q][p.id] = this.rel[p.id][q] * 0.5;
          }
        } else if (p.human) this.emit('toast', { key: 'crisisLeft', p: { n: max - p.crisis + 1 }, bad: true });
      } else if (p.crisis) {
        p.crisis = 0;
        if (p.human) this.emit('toast', { key: 'crisisOver' });
      }
    }

    // ---------- crises ----------
    rollEvent(pid) {
      const p = this.powers[pid], rng = this.rng, keys = Object.keys(UG.EVENTS);
      for (let t = 0; t < 8; t++) {
        const key = rng.pick(keys), E = UG.EVENTS[key];
        if (E.mood && p.happy > 42) continue;
        if (p.lastKey === key) continue;
        const e = { key, pid };
        if (E.state) {
          const list = [];
          for (const s of this.statesOf(pid)) {
            if (E.state === 'any') list.push([s]);
            for (const b of this.states[s].b) if (E.state === 'mine' && B[b.type].dep && b.lvl && !b.stall) list.push([s]);
            if (E.state === 'dep') for (const g of UG.RAW) if (UG.STATES[s].rich[g] && this.states[s].left[g] < 0.8) list.push([s, g]);
          }
          if (!list.length) continue;
          const pick = rng.pick(list);
          e.S = pick[0]; e.G = pick[1];
        }
        if (E.power) {
          const list = [];
          for (let q = 1; q < 8; q++) if (q !== pid && (key === 'border' ? this.rel[pid][q] < 20 : this.rel[pid][q] > -30)) list.push(q);
          if (!list.length) continue;
          e.P = rng.pick(list);
        }
        p.lastKey = key;
        return e;
      }
      return null;
    }
    canChoose(e, i) {
      const fx = UG.EVENTS[e.key].opts[i].fx, p = this.powers[e.pid];
      if (fx.credits < 0 && p.credits < -fx.credits) return false;
      for (const g of GK) if (fx[g] < 0 && p.stock[g] < -fx[g] && g !== 'rare') return false;
      return true;
    }
    choose(e, i) {
      const fx = UG.EVENTS[e.key].opts[i].fx, p = this.powers[e.pid];
      for (const k in fx) {
        const v = fx[k];
        if (k === 'credits') p.credits += v;
        else if (GK.includes(k)) p.stock[k] = Math.max(0, p.stock[k] + v);
        else if (k === 'happy') { p.mood.push({ v, left: 12, total: 12 }); p.happy = UG.clamp(p.happy + v * 0.5, 0, 100); }
        else if (k === 'relP') this.addRel(e.pid, e.P, v);
        else if (k === 'relAll') { for (let q = 1; q < 8; q++) if (q !== e.pid) this.addRel(e.pid, q, v); }
        else if (k === 'stall') { const b = this.states[e.S].b.filter(x => x.lvl && (e.key !== 'strike' || B[x.type].dep))[0]; if (b) b.stall = v * 30; }
        else if (k === 'deposit') this.states[e.S].left[e.G] = Math.min(1, this.states[e.S].left[e.G] + v);
        else if (k === 'boost') p.boost = v;
      }
      if (e.pid === this.human) this.events.shift();
    }

    // ---------- news ----------
    addNews(key, p, w, now) {
      // the last day of a month still belongs to that month
      const n = { m: Math.max(0, Math.floor((this.day - 1) / 30)), d: this.day, key, p: p || {}, w, now: !!now };
      this.news.push(n);
      if (this.news.length > 160) this.news.splice(0, this.news.length - 160);
      if (now) this.emit('breaking', n);
    }
    printPaper() {
      const m = this.month - 1;
      const M = this.market;
      for (const g of GK) {
        const h = M.hist[g], a = h[h.length - 1], b = M.price[g];
        if (Math.abs(b / a - 1) > 0.1) this.news.push({ m, d: this.day, key: b > a ? 'n_up' : 'n_down', p: { G: 'g:' + g, n: Math.round(Math.abs(b / a - 1) * 100) }, w: Math.abs(b / a - 1) > 0.2 ? 5 : 3 });
        h.push(b); if (h.length > 37) h.shift();
      }
      const fact = ['n_sp1', 'n_sp2', 'n_sp3', 'n_sp4', 'n_sp5', 'n_sp6'][Math.floor(m / 5)];
      if (m % 5 === 2 && fact) this.news.push({ m, d: this.day, key: fact, p: {}, w: 4 });
      const list = this.news.filter(n => n.m === m).sort((x, y) => y.w - x.w);
      const top = [], kinds = {};
      for (const n of list) { if ((kinds[n.key] = (kinds[n.key] || 0) + 1) > 2) continue; top.push(n); if (top.length >= 4) break; }
      // quiet month: fill the page with a look at the markets and the ranking
      if (top.length < 3) {
        let g0 = null, big = 0;
        for (const g of GK) { const h = M.hist[g], c = h.length > 1 ? h[h.length - 1] / h[h.length - 2] - 1 : 0; if (Math.abs(c) > Math.abs(big) && Math.abs(c) <= 0.1) { big = c; g0 = g; } }
        if (g0 && Math.abs(big) > 0.015) top.push({ m, d: this.day, key: big > 0 ? 'n_upS' : 'n_downS', p: { G: 'g:' + g0, n: Math.round(Math.abs(big) * 100) }, w: 1 });
        if (top.length < 3 && this.leader) top.push({ m, d: this.day, key: 'n_top', p: { P: 'p:' + this.leader }, w: 1 });
      }
      this.paper = { m, list: top };
      if (top.length) this.emit('paper', this.paper);
    }

    // ---------- time ----------
    scoreOf(p) {
      let v = (p.inc.tax || 0) + (p.inc.city || 0), st = 0;
      for (const g of GK) { v += p.rate[g] * G[g].base + (g === 'energy' ? this.need(p.id) * G.energy.base : 0); st += p.stock[g] * G[g].base; }
      return Math.max(1, Math.round(v + Math.max(0, p.credits) * 0.03 + st * 0.03));
    }
    ranking() { return this.powers.slice(1).sort((a, b) => b.score - a.score); }

    tick() {
      if (this.phase !== 'play') return;
      this.day++;
      for (let i = 1; i < 8; i++) {
        const p = this.powers[i];
        this.produce(p, D);
        this.autoTrade(p);
        for (const s of this.statesOf(i)) for (const b of this.states[s].b) {
          if (b.stall > 0) b.stall--;
          if (b.job > 0 && --b.job === 0) {
            b.lvl++;
            if (p.human) this.emit('toast', { key: 'built', p: { B: 'b:' + b.type, S: 's:' + s, n: b.lvl } });
            else if (b.lvl >= 3) this.addNews('n_build', { P: 'p:' + i, S: 's:' + s, B: 'b:' + b.type }, 2 + b.lvl / 2);
          }
        }
      }
      this.stepMarket();
      if (this.day % 30 === 0) { this.monthEnd(); if (this.phase === 'play') this.emit('month'); }
    }

    monthEnd() {
      const rng = this.rng;
      this.runDeals();
      this.lastVolume = this.volume; this.volume = 0;
      for (let i = 1; i < 8; i++) {
        const p = this.powers[i];
        p.inc.trade = p.tradeM || 0; p.tradeM = 0;
        this.monthMood(p);
        if (this.phase !== 'play') return;
        p.score = this.scoreOf(p);
      }
      if (this.human) {
        const p = this.me(), out = GK.filter(g => p.use[g] > 0.5 && p.stock[g] < 1);
        if (out.length) this.emit('toast', { key: 'lack', p: { G: 'g:' + out[0] }, bad: true });
      }
      for (const [a, b, v] of UG.START_REL) this.addRel(a, b, UG.clamp((v - this.rel[a][b]) * 0.02, -0.5, 0.5));
      const top = this.ranking()[0].id;
      if (this.leader && top !== this.leader) this.addNews('n_lead', { P: 'p:' + top }, 7, true);
      this.leader = top;
      this.offers = this.offers.filter(o => --o.ttl > 0);
      for (let i = 1; i < 8; i++) if (!this.powers[i].human) UG.rivalMonth(this, this.powers[i]);
      if (this.human && !this.events.length && this.month - this.lastEvent >= 2 && rng.next() < 0.45) {
        const e = this.rollEvent(this.human);
        if (e) { this.lastEvent = this.month; this.events.push(e); this.emit('event', e); }
      }
      this.printPaper();
    }
  }
  UG.Sim = Sim;

  // ---------- rivals: same rules, they decide once a month ----------
  UG.rivalMonth = function (sim, p) {
    const rng = sim.rng, pid = p.id, price = sim.market.price;
    if (p.happy < 36 || p.crisis) p.tax = 0;
    else if (p.happy > 62 || (p.credits < 0 && p.happy > 42)) p.tax = 2;
    else p.tax = 1;
    for (const g of GK) p.auto[g].keep = Math.max(G[g].raw ? 25 : 12, p.use[g] * 1.6);

    // crises hit rivals too
    if (rng.next() < 0.16) {
      const e = sim.rollEvent(pid);
      if (e) {
        const n = UG.EVENTS[e.key].opts.length;
        let i = rng.int(n);
        if (!sim.canChoose(e, i)) i = n - 1;
        if (sim.canChoose(e, i)) {
          sim.choose(e, i);
          if (['strike', 'quake', 'find', 'protest'].includes(e.key)) sim.addNews('n_' + e.key, { P: 'p:' + pid, S: e.S ? 's:' + e.S : '', G: e.G ? 'g:' + e.G : '' }, e.key === 'quake' ? 5 : 3);
        }
      }
    }

    // build whatever pays back fastest at today's prices
    let jobs = 0;
    for (const s of sim.statesOf(pid)) for (const b of sim.states[s].b) if (b.job) jobs++;
    if (jobs < (p.credits > 4000 ? 4 : 2) && p.credits > 350) {
      let best = null, bs = 0;
      const val = o => { let v = o.credits; for (const g in o.make) v += o.make[g] * price[g] * 0.92; for (const g in o.use) v -= o.use[g] * price[g] * 1.05; return v; };
      const look = (s, type, lvl, i) => {
        const cost = sim.buildCost(pid, type, lvl);
        if (p.credits < cost.total + 120) return;
        const gain = val(sim.output(s, { type, lvl: 1 }, 1)) - C.UPKEEP * mod(pid, 'upkeep') + (type === 'city' && p.happy < 48 ? 45 : 0);
        let sc = gain / cost.total * (0.75 + 0.5 * rng.next());
        for (const g in B[type].make) if (p.rate[g] < -2) sc *= 1.25;
        if (sc > bs) { bs = sc; best = [s, type, i]; }
      };
      for (const s of sim.statesOf(pid)) {
        for (const t of UG.BUILD_KEYS) if (!sim.canBuild(s, t)) look(s, t, 0, -1);
        sim.states[s].b.forEach((b, i) => { if (!b.job && b.lvl && b.lvl < UG.MAX_LEVEL) look(s, b.type, b.lvl, i); });
      }
      if (best && bs > 0.04) { if (best[2] < 0) sim.cmdBuild(best[0], best[1]); else sim.cmdUpgrade(best[0], best[2]); }
    }

    // look for a trade partner
    if (rng.next() < 0.42 && sim.dealCount(pid) < sim.dealLimit(pid)) {
      const q = 1 + rng.int(7);
      if (q === pid || sim.rel[pid][q] < -35) return;
      const Q = sim.powers[q];
      const want = GK.filter(g => p.rate[g] < -2 && Q.rate[g] > 2), have = GK.filter(g => p.rate[g] > 3);
      if (!want.length) return;
      const g = rng.pick(want), n = Math.max(2, Math.round(Math.min(-p.rate[g], Q.rate[g]) * 0.6));
      const swap = have.length && rng.next() < 0.5 ? rng.pick(have) : 'credits';
      const value = n * price[g] * (1.04 + 0.1 * rng.next());
      const give = { g: swap, q: swap === 'credits' ? Math.round(value / 5) * 5 : Math.max(1, Math.round(value / price[swap])) };
      if (swap !== 'credits' && give.q > p.rate[swap] * 0.9) return;
      const get = { g, q: n }, months = 6 + 6 * rng.int(3);
      if (!(give.q > 0)) return;
      if (Q.human) {
        if (sim.offers.length < 4 && !sim.offers.some(o => o.a === pid)) { sim.offers.push({ id: sim.nextId++, a: pid, b: q, give, get, months, ttl: 3 }); sim.emit('toast', { key: 'newOffer', p: { P: 'p:' + pid } }); }
      } else if (sim.judge(pid, q, give, get).ok) sim.sign(pid, q, give, get, months);
    }
  };
})(window.UG);
