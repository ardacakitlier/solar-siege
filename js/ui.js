'use strict';
// Screens and panels. Panels are redrawn as HTML a few times a second, only when something changed;
// buttons carry data-act and are handled on pointerdown, so a redraw can never swallow a click.
(function (UG) {
  const $ = id => document.getElementById(id);
  const t = (k, p) => UG.t(k, p), L = x => UG.L(x), esc = UG.escape, fmt = UG.fmt;
  const GK = UG.GOOD_KEYS;
  const icons = {};
  const icon = (k, c, cls) => {
    const col = c || (UG.GOODS[k] ? UG.GOODS[k].color : k === 'credits' ? '#ffe082' : '#e8ecff');
    const src = icons[k + col] || (icons[k + col] = UG.iconDataURL(k, col));
    return `<img class="pix ${cls || ''}" src="${src}" alt="">`;
  };
  const n1 = v => { const a = Math.abs(v); if (a >= 1000) return fmt(v); let s = a < 10 ? v.toFixed(1) : String(Math.round(v)); if (s === '-0.0') s = '0.0'; return UG.lang === 'tr' ? s.replace('.', ',') : s; };
  const sg = v => (v > 0.04 ? '+' : '') + n1(v);
  const cls = v => (v > 0.04 ? 'up' : v < -0.04 ? 'down' : '');
  const sw = p => `<i class="sw" style="background:${UG.POWERS[p].color}"></i>`;
  const btn = (act, label, o) => { o = o || {}; return `<button class="${o.c || ''}${o.on ? ' on' : ''}" data-act="${act}"${o.off ? ' disabled' : ''}${o.tip ? ` data-tip="${esc(o.tip)}"` : ''}>${label}</button>`; };
  const relCls = v => (v >= 20 ? 'up' : v <= -20 ? 'down' : '');
  const amount = (g, q) => `${icon(g)}${fmt(q)} ${esc(UG.lower(g === 'credits' ? t('credits') : L(UG.GOODS[g].name)))}`;

  const UI = UG.UI = {
    G: null, panel: null, state: 0, sure: null, pick: 1, cache: {}, paperT: 0,
    deal: { to: 0, give: { g: 'credits', q: 100 }, get: { g: 'metal', q: 10 }, months: 12 },

    init(G) {
      this.G = G;
      UG.drawTitle($('title-canvas'));
      addEventListener('resize', () => UG.drawTitle($('title-canvas')));
      document.addEventListener('pointerdown', e => {
        const b = e.target.closest && e.target.closest('[data-act]');
        if (!b || b.disabled || e.button) return;
        e.preventDefault();
        const a = b.dataset.act.split(' ');
        if (a[0] !== 'demolish') this.sure = null;
        this.act(a);
        this.update(true);
      });
      document.addEventListener('pointermove', e => {
        const b = e.target.closest && e.target.closest('[data-tip]');
        const tip = $('uitip');
        if (!b) { tip.classList.add('hidden'); return; }
        tip.textContent = b.dataset.tip;
        tip.classList.remove('hidden');
        const w = tip.offsetWidth, h = tip.offsetHeight;
        tip.style.left = UG.clamp(e.clientX - w / 2, 4, innerWidth - w - 4) + 'px';
        tip.style.top = (e.clientY + 22 + h > innerHeight ? e.clientY - h - 12 : e.clientY + 18) + 'px';
      });
      $('file-input').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) G.openFile(f); };
      this.relabel();
    },

    set(id, html) { if (this.cache[id] !== html) { this.cache[id] = html; $(id).innerHTML = html; } },
    relabel() { UG.applyLang(); this.cache = {}; $('m-ver').textContent = t('version', { v: UG.VERSION }); $('m-cont').classList.toggle('hidden', !G().hasSave()); if (this.screen === 'scr-pick') this.drawPick(); this.drawPause(); if (this.G.sim) { this.drawEvent(); if (!$('paper').classList.contains('hidden')) this.showPaper(this.G.sim.paper); } },
    show(id) { this.screen = id; if (this.G.renderer) this.G.renderer.names = id !== 'scr-main'; document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id)); $('hud').classList.toggle('hidden', !this.G.sim || id === 'scr-pick' || id === 'scr-main'); },

    // ---------- every button in the game ----------
    act(a) {
      const G = this.G, sim = G.sim, D = this.deal;
      const say = r => { if (r && !r.ok) this.toast(UG.has('e_' + r.why) ? t('e_' + r.why) : t('v_' + r.why, { n: 0 }), true); return r && r.ok; };
      switch (a[0]) {
        case 'new': this.show('scr-pick'); this.choose(this.pick); break;
        case 'cont': G.load(); break;
        case 'file': $('file-input').click(); break;
        case 'lang': UG.setLang(a[1]); this.relabel(); break;
        case 'menu': G.toMenu(); break;
        case 'pick': this.choose(+a[1]); break;
        case 'start': G.newGame(this.pick); break;
        case 'speed': G.setSpeed(+a[1]); break;
        case 'pause': G.pauseMenu(true); break;
        case 'resume': G.pauseMenu(false); break;
        case 'save': if (G.save()) this.toast(t('saved')); break;
        case 'export': G.exportFile(); break;
        case 'clouds': G.renderer.clouds = !G.renderer.clouds; UG.store.set('uzaygenci.clouds', G.renderer.clouds ? '1' : '0'); this.drawPause(); break;
        case 'panel': this.openPanel(a[1]); break;
        case 'close': this.openPanel(null); break;
        case 'closeState': this.selectState(0); break;
        case 'closePaper': $('paper').classList.add('hidden'); break;
        case 'goto': this.selectState(+a[1]); G.renderer.centerOn(UG.STATES[+a[1]].cell); break;
        case 'power': D.to = +a[1]; if (D.to === sim.human) { this.openPanel('country', true); break; } this.openPanel('deals', true); G.renderer.centerOn(UG.STATES[UG.CAPITAL[D.to]].cell); break;
        case 'tax': sim.me().tax = +a[1]; break;
        case 'build': say(sim.cmdBuild(this.state, a[1])); break;
        case 'upgrade': say(sim.cmdUpgrade(this.state, +a[1])); break;
        case 'demolish': if (this.sure === a[1]) { sim.cmdDemolish(this.state, +a[1]); this.sure = null; } else this.sure = a[1]; break;
        case 'trade': say(sim.cmdTrade(sim.human, a[1], a[2] === 'all' ? -sim.me().stock[a[1]] : +a[2])); break;
        case 'auto': { const x = sim.me().auto[a[1]]; x[a[2]] = !x[a[2]]; break; }
        case 'keep': { const x = sim.me().auto[a[1]]; x.keep = UG.clamp(x.keep + +a[2], 0, 990); break; }
        case 'accept': if (say(sim.cmdAccept(+a[1]))) this.toast(t('signed', { P: 'p:' + this.lastOffer[+a[1]] })); break;
        case 'refuse': sim.cmdRefuse(+a[1]); break;
        case 'break': sim.cmdCancelDeal(+a[1]); break;
        case 'dto': D.to = +a[1]; break;
        case 'dgood': D[a[1]].g = a[2]; D[a[1]].q = a[2] === 'credits' ? 100 : 10; break;
        case 'dqty': D[a[1]].q = UG.clamp(D[a[1]].q + +a[2] * (D[a[1]].g === 'credits' ? 10 : 1), D[a[1]].g === 'credits' ? 10 : 1, D[a[1]].g === 'credits' ? 5000 : 500); break;
        case 'dmonths': D.months = +a[1]; break;
        case 'fair': this.bestOffer(); break;
        case 'offer': if (say(sim.cmdOffer(D.to, Object.assign({}, D.give), Object.assign({}, D.get), D.months))) this.toast(t('signed', { P: 'p:' + D.to })); break;
        case 'opt': if (sim.events.length && sim.canChoose(sim.events[0], +a[1])) { sim.choose(sim.events[0], +a[1]); this.drawEvent(); } break;
      }
    },

    // the most you can ask for while they still say yes
    bestOffer() {
      const sim = this.G.sim, D = this.deal, step = D.get.g === 'credits' ? 5 : 1;
      let best = 0;
      for (let q = step; q <= (step === 5 ? 5000 : 500); q += step) { const j = sim.judge(sim.human, D.to, D.give, { g: D.get.g, q }); if (j.ok) best = q; else if (j.why === 'value' || j.why === 'cannot') break; else break; }
      if (best) D.get.q = best;
    },

    // ---------- choosing a power ----------
    choose(p) {
      this.pick = p;
      this.G.renderer.focusPower = p;
      const S = UG.STATES[UG.CAPITAL[p]];
      this.G.renderer.autoRotate = false;
      this.G.renderer.centerOn(S.cell, 1);
      this.drawPick();
    },
    drawPick() {
      this.set('pick-list', UG.POWERS.slice(1).map(P => `<button class="pw${P.id === this.pick ? ' on' : ''}" data-act="pick ${P.id}" style="--c:${P.color}">${sw(P.id)}<span><b>${esc(L(P.name))}</b><small>${esc(L(P.region))}</small></span><em class="h${P.hard}">${t('hard' + P.hard)}</em></button>`).join(''));
      const P = UG.POWERS[this.pick], states = UG.STATES.filter(s => s && s.power === P.id);
      const tr = list => list.map(x => `<li>${esc(L(x))}${x[2] ? ` <i class="tag">${t('laterTag')}</i>` : ''}</li>`).join('');
      const dep = g => { const v = states.reduce((s, x) => s + [0, 0.7, 1, 1.35][x.rich[g]], 0) * (P.mods.deposit || 1); return Math.min(100, v / 11 * 100); };
      const rel = UG.START_REL.filter(r => r[0] === P.id || r[1] === P.id).map(r => [r[0] === P.id ? r[1] : r[0], r[2]]).sort((a, b) => b[1] - a[1]);
      this.set('pick-info', `<h2 style="color:${P.color}">${esc(L(P.name))}</h2><div class="sub">${esc(L(P.region))} · ${t('hard' + P.hard)}</div><p>${esc(L(P.about))}</p>
        <h4>${t('pros')}</h4><ul class="pros">${tr(P.pros)}</ul><h4>${t('cons')}</h4><ul class="cons">${tr(P.cons)}</ul>
        <h4>${t('special')}</h4><div class="special"><b>${esc(UG.lang === 'tr' ? P.special[0] : P.special[1])}</b>${esc(UG.lang === 'tr' ? P.special[2] : P.special[3])}</div>
        <div class="two"><div><h4>${t('startWith')}</h4><div class="kv"><span>${t('treasury')}</span><b>${icon('credits')}${fmt(P.credits)}</b></div>${UG.RAW.map(g => `<div class="kv"><span>${esc(L(UG.GOODS[g].name))}</span><span class="meter"><i style="width:${dep(g).toFixed(0)}%;background:${UG.GOODS[g].color}"></i></span></div>`).join('')}</div>
        <div><h4>${t('relations')}</h4>${rel.map(([q, v]) => `<div class="kv"><span>${sw(q)}${esc(L(UG.POWERS[q].name))}</span><b class="${relCls(v)}">${v > 0 ? '+' : ''}${v}</b></div>`).join('')}</div></div>
        <small class="note">${t('laterNote')}</small>
        <button class="primary big" data-act="start">${esc(t('startAs', { P: 'p:' + P.id }))}</button>`);
    },

    // ---------- in game ----------
    enter() {
      this.panel = null; this.state = 0; this.cache = {}; this.lastOffer = {}; this.bestRank = 7;
      const me = this.G.sim.human;
      this.deal.to = me === 1 ? 3 : 1;
      $('paper').classList.add('hidden'); $('breaking').classList.add('hidden'); $('toasts').innerHTML = '';
      this.show(null);
      this.openPanel(null);
      this.drawEvent();
      this.update(true);
    },
    openPanel(p, keep) {
      this.panel = !keep && this.panel === p ? null : p;
      $('panel').classList.toggle('hidden', !this.panel);
      $('state').classList.toggle('hidden', !this.state || !!this.panel);
      this.cache.panel = null;
    },
    selectState(s) {
      this.state = s; this.sure = null;
      if (s && this.panel) this.openPanel(null);
      this.G.renderer.selState = s;
      $('state').classList.toggle('hidden', !s);
      this.cache.state = null;
    },

    update() {
      const G = this.G, sim = G.sim;
      if (!sim) return;
      const me = sim.me(), p = me.id;
      const rank = sim.ranking().indexOf(me) + 1;
      this.bestRank = Math.min(this.bestRank, rank);
      this.set('t-who', `${sw(p)}<b>${esc(L(UG.POWERS[p].name))}</b><span>${UG.dateOf(sim.day)}</span>`);
      this.set('t-speed', [0, 1, 2, 4, 8].map(s => btn('speed ' + s, s ? s + 'x' : '❚❚', { on: G.speed === s })).join(''));
      let h = `<button class="res" data-act="panel country" data-tip="${esc(t('tipCredits'))}">${icon('credits')}<b class="${me.credits < 0 ? 'down' : ''}">${fmt(me.credits)}</b><small class="${cls(me.net + sim.dealFlow(p, 'credits'))}">${sg(me.net + sim.dealFlow(p, 'credits'))}${t('perMonth')}</small></button>`;
      for (const g of GK) { const f = me.rate[g] + sim.dealFlow(p, g); h += `<button class="res" data-act="panel market" data-tip="${esc(t('tipGood', { g: L(UG.GOODS[g].name) }))}">${icon(g)}<b class="${me.use[g] > 0.5 && me.stock[g] < 1 ? 'down' : ''}">${fmt(me.stock[g])}</b><small class="${cls(f)}">${sg(f)}</small></button>`; }
      h += `<button class="res" data-act="panel country" data-tip="${esc(t('tipMood'))}">${icon(me.happy < 40 ? 'sad' : 'happy', me.happy < 30 ? '#ff6b6b' : me.happy < 48 ? '#ffd54f' : '#7cff9b')}<b>${Math.round(me.happy)}</b><small>${t('mood')}</small></button>`;
      this.set('t-res', h);
      this.set('rank', `<h4>${t('ranking')}</h4>` + sim.ranking().map((x, i) => `<button class="row${x.id === p ? ' me' : ''}" data-act="power ${x.id}" data-tip="${esc(t('tipScore'))}"><span class="no">${i + 1}</span>${sw(x.id)}<span class="nm">${esc(L(UG.POWERS[x.id].name))}</span>${x.crisis ? '<span class="down">!</span>' : ''}<span class="rel ${x.id === p ? '' : relCls(sim.rel[p][x.id])}">${x.id === p ? t('you') : (sim.rel[p][x.id] > 0 ? '+' : '') + Math.round(sim.rel[p][x.id])}</span><b>${fmt(x.score)}</b></button>`).join(''));
      const badge = sim.offers.length ? `<em>${sim.offers.length}</em>` : '';
      this.set('tabs', [['country', 'tCountry', 'capital'], ['market', 'tMarket', 'credits'], ['deals', 'tDeals', 'parts'], ['news', 'tNews', 'chips']].map(([k, n, i], j) => btn('panel ' + k, `${icon(i, '#e8ecff')}<span>${t(n)}</span><small>${j + 1}</small>${k === 'deals' ? badge : ''}`, { on: this.panel === k })).join('') + btn('pause', `<span>${t('menu')}</span>`));
      const max = UG.C.CRISIS_MONTHS + (UG.POWERS[p].patience || 0);
      $('crisis').classList.toggle('hidden', !me.crisis || sim.phase !== 'play');
      if (me.crisis) this.set('crisis', `<b>${t('crisisBar')}</b> ${esc(t('crisisLeft', { n: max - me.crisis + 1 }))}`);
      $('t-paused').classList.toggle('hidden', G.speed !== 0);
      if (this.state) this.drawState();
      if (this.panel) this.set('panel', this['p_' + this.panel]());
      if (this.paperT && Date.now() > this.paperT) { this.paperT = 0; $('paper').classList.add('hidden'); }
      if (this.breakT && Date.now() > this.breakT) { this.breakT = 0; $('breaking').classList.add('hidden'); }
    },

    flowText(o) {
      let s = '';
      if (o.credits) s += `<span class="up">+${n1(o.credits)}${icon('credits')}</span>`;
      for (const g in o.make) s += `<span class="up">+${n1(o.make[g])}${icon(g)}</span>`;
      for (const g in o.use) s += `<span class="down">-${n1(o.use[g])}${icon(g)}</span>`;
      return s;
    },
    worth(o, lvl) {
      const M = this.G.sim.market.price, me = this.G.sim.human;
      let v = o.credits - UG.C.UPKEEP * lvl * (UG.POWERS[me].mods.upkeep || 1);
      for (const g in o.make) v += o.make[g] * M[g];
      for (const g in o.use) v -= o.use[g] * M[g];
      return v;
    },

    drawState() {
      const sim = this.G.sim, s = this.state, S = UG.STATES[s], st = sim.states[s], mine = S.power === sim.human;
      let h = `<header>${sw(S.power)}<span><b>${esc(L(S.name))}</b><small>${esc(L(UG.POWERS[S.power].name))} · ${t('people', { n: S.pop })}</small></span>${btn('closeState', '✕')}</header>`;
      h += `<h4 data-tip="${esc(t('depTip'))}">${t('deposits')}</h4>` + UG.RAW.map(g => { const r = S.rich[g], v = st.left[g]; return `<div class="dep${r ? '' : ' none'}">${icon(g)}<span>${esc(L(UG.GOODS[g].name))}</span><small>${t('r' + r)}</small>${r ? `<span class="meter"><i style="width:${(v * 100).toFixed(0)}%;background:${v > 0.6 ? '#7cff9b' : v > 0.35 ? '#ffd54f' : '#ff6b6b'}"></i></span><b>${UG.fmtPct(v, 0)}</b>` : ''}</div>`; }).join('');
      h += `<h4>${t('buildings')} <small>${t('slots', { a: st.b.length, b: S.slots })}</small></h4>`;
      st.b.forEach((b, i) => {
        const o = sim.output(s, b), next = b.lvl && b.lvl < UG.MAX_LEVEL && !b.job ? sim.buildCost(S.power, b.type, b.lvl) : null;
        const note = b.job ? `<small class="wait">${t(b.lvl ? 'upgrading' : 'building')} ${UG.fmtPct(1 - b.job / b.total, 0)}</small>` : b.stall > 0 ? `<small class="down">${t('stalled')}</small>` : b.run < 0.95 ? `<small class="down">${t('slow', { n: Math.round(b.run * 100) })}</small>` : '';
        h += `<div class="bld">${icon(b.type)}<div><b>${esc(L(UG.BUILDS[b.type].name))}</b> <small>${t('level', { n: b.lvl })}</small> ${note}<div class="flow">${b.lvl ? this.flowText(o) : ''}</div></div>`;
        if (mine) h += `<div class="acts">${next ? btn('upgrade ' + i, `${t('upgrade')}<small>${fmt(next.total)}</small>`, { c: next.total > sim.me().credits ? 'poor' : 'good', tip: t('costLine', { c: next.credits, p: next.parts, m: n1(next.days / 30) }) + (next.missing ? ' ' + t('buysParts', { n: next.missing }) : '') }) : ''}${btn('demolish ' + i, this.sure === String(i) ? t('sure') : t('demolish'), { c: 'dim' })}</div>`;
        h += '</div>';
      });
      if (mine && st.b.length < S.slots) {
        h += `<h4>${t('buildNew')}</h4>`;
        const list = UG.BUILD_KEYS.filter(k => !sim.canBuild(s, k)).map(k => { const c = sim.buildCost(S.power, k, 0), o = sim.output(s, { type: k, lvl: 1 }, 1); return { k, c, o, v: this.worth(o, 1) }; }).sort((x, y) => y.v - x.v);
        for (const { k, c, o, v } of list) h += `<button class="new${c.total > sim.me().credits ? ' poor' : ''}" data-act="build ${k}" data-tip="${esc(L(UG.BUILDS[k].desc) + ' ' + t('costLine', { c: c.credits, p: c.parts, m: n1(c.days / 30) }) + (c.missing ? '. ' + t('buysParts', { n: c.missing }) : ''))}">${icon(k)}<span><b>${esc(L(UG.BUILDS[k].name))}</b><span class="flow">${this.flowText(o)}</span></span><span class="cost">${fmt(c.total)}${icon('credits')}<small class="${cls(v)}">≈ ${sg(v)}${t('perMonth')}</small></span></button>`;
      } else if (mine) h += `<small class="note">${t('noSlot')}</small>`;
      if (!mine) h += btn('power ' + S.power, t('makeDeal'), { c: 'primary big' });
      this.set('state', h);
    },

    head(k) { return `<header><b>${t(k)}</b>${btn('close', '✕')}</header>`; },

    p_country() {
      const sim = this.G.sim, me = sim.me(), P = UG.POWERS[me.id];
      let h = this.head('tCountry') + `<div class="cols"><div><h4>${t('budget')}</h4>`;
      const inc = Object.assign({}, me.inc); delete inc.trade;
      const deals = sim.dealFlow(me.id, 'credits');
      for (const k in inc) if (Math.abs(inc[k]) > 0.05) h += `<div class="kv"${k === 'public' ? ` data-tip="${esc(t('publicTip'))}"` : ''}><span>${t('i_' + k)}</span><b class="${cls(inc[k])}">${sg(inc[k])}</b></div>`;
      if (deals) h += `<div class="kv"><span>${t('i_deals')}</span><b class="${cls(deals)}">${sg(deals)}</b></div>`;
      h += `<div class="kv sum"><span>${t('total')}</span><b class="${cls(me.net + deals)}">${sg(me.net + deals)}</b></div><div class="kv"><span>${t('i_trade')}</span><b class="${cls(me.inc.trade || 0)}">${sg(me.inc.trade || 0)}</b></div>`;
      h += `<h4>${t('taxT')}</h4><div class="btns">${[0, 1, 2].map(i => btn('tax ' + i, t('tax' + i), { on: me.tax === i, tip: t(`tax${i}d`) })).join('')}</div></div><div><h4>${t('moodT')}</h4>`;
      const m = sim.happyParts(me); let sum = 0;
      for (const k in m) { sum += m[k]; if (Math.abs(m[k]) > 0.4) h += `<div class="kv"><span>${t('m_' + k)}</span><b class="${k === 'base' ? '' : cls(m[k])}">${k === 'base' ? Math.round(m[k]) : sg(m[k])}</b></div>`; }
      h += `<div class="kv sum"><span>${t('heading')}</span><b>${Math.round(UG.clamp(sum, 0, 100))}</b></div><span class="meter big"><i style="width:${me.happy.toFixed(0)}%;background:${me.happy < 30 ? '#ff6b6b' : me.happy < 48 ? '#ffd54f' : '#7cff9b'}"></i><u style="left:${UG.C.CRISIS_HAPPY}%"></u></span></div></div>`;
      h += `<h4>${t('states')}</h4><div class="grid">` + sim.statesOf(me.id).map(s => { const S = UG.STATES[s], st = sim.states[s], free = S.slots - st.b.length; return `<button data-act="goto ${s}"><b>${esc(L(S.name))}</b><span>${st.b.map(b => icon(b.type, b.lvl ? '#e8ecff' : '#6b7bb8')).join('')}</span>${free ? `<small class="up">${t('freeSlots', { n: free })}</small>` : ''}</button>`; }).join('') + '</div>';
      return h + `<small class="note">${esc(t('rule', { d: fmt(sim.debtLimit(me) * UG.C.BROKE), n: UG.C.CRISIS_MONTHS + (P.patience || 0) }))}</small>`;
    },

    spark(g) {
      const h = this.G.sim.market.hist[g].concat(this.G.sim.market.price[g]), lo = Math.min(...h), hi = Math.max(...h), n = h.length;
      const pts = h.map((v, i) => `${(i / Math.max(1, n - 1) * 88 + 1).toFixed(1)},${(22 - (hi > lo ? (v - lo) / (hi - lo) : 0.5) * 20).toFixed(1)}`).join(' ');
      return `<svg width="90" height="24"><polyline points="${pts}" fill="none" stroke="${UG.GOODS[g].color}" stroke-width="2"/></svg>`;
    },
    p_market() {
      const sim = this.G.sim, me = sim.me(), M = sim.market;
      let h = this.head('tMarket') + `<div class="market"><div class="hd"><span>${t('good')}</span><span>${t('price')}</span><span></span><span>${t('stock')}</span><span>${t('flow')}</span><span>${t('sell')}</span><span>${t('buy')}</span><span>${t('auto')}</span></div>`;
      for (const g of GK) {
        const hist = M.hist[g], old = hist[Math.max(0, hist.length - 1)], ch = M.price[g] / old - 1, a = me.auto[g], have = me.stock[g], f = me.rate[g] + sim.dealFlow(me.id, g);
        const q = UG.GOODS[g].raw ? [10, 50] : [5, 20];
        const s = x => btn(`trade ${g} -${x}`, x, { off: have < 1, tip: t('tipSell', { q: Math.round(Math.min(x, have)), v: Math.round(sim.quote(me, g, -Math.min(x, have))) }) });
        const b = x => { const v = sim.quote(me, g, x); return btn(`trade ${g} ${x}`, x, { off: v > me.credits, tip: t('tipBuy', { q: x, v: Math.round(v) }) }); };
        h += `<div class="ln"><span class="gn">${icon(g)}<b>${esc(L(UG.GOODS[g].name))}</b></span><span class="pr"><b>${n1(M.price[g])}</b><small class="${cls(ch * 10)}">${ch >= 0 ? '▲' : '▼'} ${UG.fmtPct(Math.abs(ch), 0)}</small></span><span>${this.spark(g)}</span><b>${fmt(have)}</b><b class="${cls(f)}">${sg(f)}</b>` +
          `<span class="btns">${s(q[0])}${s(q[1])}${btn(`trade ${g} all`, t('all'), { off: have < 1, tip: t('tipSell', { q: Math.round(have), v: Math.round(sim.quote(me, g, -have)) }) })}</span><span class="btns">${b(q[0])}${b(q[1])}</span>` +
          `<span class="auto">${btn(`auto ${g} buy`, t('autoBuy'), { on: a.buy })}${btn(`auto ${g} sell`, t('autoSell'), { on: a.sell })}<span class="keep" data-tip="${esc(t('keep'))}">${btn(`keep ${g} -10`, '−')}<b>${a.keep}</b>${btn(`keep ${g} 10`, '+')}</span></span></div>`;
      }
      return h + `</div><small class="note">${esc(t('marketNote', { f: UG.fmtPct(sim.fee(me), 0) }))}</small>`;
    },

    p_deals() {
      const sim = this.G.sim, me = sim.human, D = this.deal;
      let h = this.head('tDeals') + `<h4>${t('offers')}</h4>`;
      for (const o of sim.offers) {
        this.lastOffer[o.id] = o.a;
        h += `<div class="deal">${sw(o.a)}<span><b>${esc(L(UG.POWERS[o.a].name))}</b><br>${t('youGet')}: ${amount(o.give.g, o.give.q)} · ${t('youGive')}: ${amount(o.get.g, o.get.q)} <small>${t('perMonth')} · ${o.months} ${t('month')}</small></span><span class="btns">${btn('accept ' + o.id, t('accept'), { c: 'primary' })}${btn('refuse ' + o.id, t('refuse'))}</span></div>`;
      }
      if (!sim.offers.length) h += `<small class="note">${t('noOffers')}</small>`;
      h += `<h4>${t('active', { a: sim.dealCount(me), b: sim.dealLimit(me) })}</h4>`;
      let any = false;
      for (const d of sim.deals) {
        if (d.a !== me && d.b !== me) continue;
        any = true;
        const o = d.a === me ? d.b : d.a, give = d.a === me ? d.give : d.get, get = d.a === me ? d.get : d.give;
        h += `<div class="deal">${sw(o)}<span><b>${esc(L(UG.POWERS[o].name))}</b><br>${t('youGive')}: ${amount(give.g, give.q)} · ${t('youGet')}: ${amount(get.g, get.q)} <small>${t('left', { n: d.left })}</small></span><span class="btns">${btn('break ' + d.id, t('cancel'), { c: 'dim', tip: t('cancelTip') })}</span></div>`;
      }
      if (!any) h += `<small class="note">${t('noDeals')}</small>`;
      h += `<h4>${t('newDeal')}</h4><div class="btns who">${UG.POWERS.slice(1).filter(P => P.id !== me).map(P => btn('dto ' + P.id, `${sw(P.id)}${esc(L(P.name))} <small class="${relCls(sim.rel[me][P.id])}">${sim.rel[me][P.id] > 0 ? '+' : ''}${Math.round(sim.rel[me][P.id])}</small>`, { on: D.to === P.id })).join('')}</div>`;
      const T = sim.powers[D.to], names = f => GK.filter(f).map(g => icon(g) + esc(UG.lower(L(UG.GOODS[g].name)))).join(' ') || t('nothing');
      h += `<div class="need"><span>${t('extra')}: ${names(g => T.rate[g] > 2)}</span><span>${t('lacks')}: ${names(g => T.rate[g] < -2)}</span></div><div class="cols">`;
      for (const side of ['give', 'get']) {
        const x = D[side], big = x.g === 'credits';
        h += `<div><h4>${t(side === 'give' ? 'youGive' : 'youGet')}</h4><div class="goods">${['credits'].concat(GK).map(g => btn(`dgood ${side} ${g}`, icon(g), { on: x.g === g, tip: g === 'credits' ? t('credits') : L(UG.GOODS[g].name) })).join('')}</div><div class="btns qty">${btn(`dqty ${side} -10`, '−−')}${btn(`dqty ${side} -1`, '−')}<b>${fmt(x.q)} <small>${esc(UG.lower(big ? t('credits') : L(UG.GOODS[x.g].name)))}${t('perMonth')}</small></b>${btn(`dqty ${side} 1`, '+')}${btn(`dqty ${side} 10`, '++')}</div></div>`;
      }
      const j = sim.judge(me, D.to, D.give, D.get), full = sim.dealCount(me) >= sim.dealLimit(me);
      h += `</div><div class="btns">${t('duration')}: ${[6, 12, 24].map(n => btn('dmonths ' + n, `${n} ${t('month')}`, { on: D.months === n })).join('')}</div>`;
      h += `<div class="verdict ${j.ok ? 'up' : 'down'}">${esc(t('v_' + j.why, { n: Math.round(j.ratio * 100) }))}</div><div class="btns">${btn('fair', t('fair'))}${btn('offer', t('sendOffer'), { c: 'primary', off: !j.ok || full })}</div>`;
      return h + `<small class="note">${esc(t('dealNote'))}</small>`;
    },

    headline(n) { return esc(t(n.key, n.p)); },
    p_news() {
      const sim = this.G.sim;
      let h = this.head('newsT'), last = null;
      const list = sim.news.filter(n => n.w >= 2).slice().reverse().slice(0, 70);
      for (const n of list) {
        if (n.m !== last) { h += `<h4>${UG.dateOf(n.m * 30, true)}</h4>`; last = n.m; }
        h += `<div class="news${n.w >= 6 ? ' big' : ''}">${n.now ? `<em>${t('breaking')}</em> ` : ''}${this.headline(n)}</div>`;
      }
      return h + (list.length ? '' : `<small class="note">${t('noNews')}</small>`);
    },

    showPaper(p) {
      const el = $('paper');
      el.innerHTML = `<header><b>${t('newsT')}</b><small>${UG.dateOf(p.m * 30, true)}</small>${btn('closePaper', '✕')}</header>` + p.list.map((n, i) => `<div class="${i ? '' : 'lead'}">${this.headline(n)}</div>`).join('') + `<button class="more" data-act="panel news">${t('newspaper')}</button>`;
      el.classList.remove('hidden');
      this.paperT = Date.now() + 16000;
    },
    showBreaking(n) {
      $('breaking').innerHTML = `<b>${t('breaking')}</b> ${this.headline(n)}`;
      $('breaking').classList.remove('hidden');
      this.breakT = Date.now() + 7000;
    },
    toast(text, bad) {
      const el = document.createElement('div');
      el.className = bad ? 'bad' : '';
      el.textContent = text;
      const box = $('toasts');
      box.appendChild(el);
      while (box.children.length > 4) box.removeChild(box.firstChild);
      setTimeout(() => el.remove(), 6500);
    },

    drawEvent() {
      const sim = this.G.sim, e = sim && sim.events[0];
      $('event').classList.toggle('hidden', !e);
      if (!e) return;
      const E = UG.EVENTS[e.key], p = { S: e.S ? 's:' + e.S : '', P: e.P ? 'p:' + e.P : '', G: e.G ? 'g:' + e.G : '' };
      const chip = (txt, v) => `<span class="${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${txt}</span>`;
      const fx = f => {
        const out = [];
        for (const k in f) {
          const v = f[k], s = (v > 0 ? '+' : '') + v;
          if (k === 'credits' || UG.GOODS[k]) out.push(chip(`${s} ${icon(k)}`, v));
          else if (k === 'happy') out.push(chip(`${t('fx_happy')} ${s}`, v));
          else if (k === 'relP') out.push(chip(`${esc(t('fx_relP', p))} ${s}`, v));
          else if (k === 'relAll') out.push(chip(`${t('fx_relAll')} ${s}`, v));
          else if (k === 'stall') out.push(chip(t('fx_stall', { n: v }), -1));
          else if (k === 'deposit') out.push(chip(t('fx_deposit', { n: Math.round(v * 100) }), 1));
          else if (k === 'boost') out.push(chip(t('fx_boost', { n: v }), 1));
        }
        return out.join('') || chip(t('fx_none'), 0);
      };
      $('event-box').innerHTML = `<h2>${esc(UG.fill(L(E.title), p))}</h2><p>${esc(UG.fill(L(E.text), p))}</p>` + E.opts.map((o, i) => `<button class="opt" data-act="opt ${i}"${sim.canChoose(e, i) ? '' : ' disabled'}><b>${esc(L(o.t))}</b><span class="fx">${fx(o.fx)}</span></button>`).join('');
    },

    drawPause() { const c = $('p-clouds'); if (c && this.G.renderer) c.textContent = t('clouds') + ': ' + t(this.G.renderer.clouds ? 'on' : 'off'); },
    showOver(d) {
      const sim = this.G.sim, me = sim.me();
      $('o-why').textContent = t('over_' + d.why, { P: 'p:' + me.id });
      $('o-stats').innerHTML = `<div class="kv"><span>${t('lasted')}</span><b>${sim.month} ${t('month')}</b></div><div class="kv"><span>${t('bestRank')}</span><b>${this.bestRank}.</b></div><div class="kv"><span>${t('lastScore')}</span><b>${fmt(me.score)}</b></div>`;
      this.show('scr-over');
    },

    hover(cell, x, y) {
      const el = $('tooltip'), G = this.G, w = G.world;
      if (cell < 0) { el.classList.add('hidden'); return; }
      const s = w.stateOf[cell];
      let h;
      if (s) {
        const S = UG.STATES[s], sim = G.sim;
        h = `<b>${sw(S.power)}${esc(L(S.name))}</b><small>${esc(L(UG.POWERS[S.power].name))}</small><div>${UG.RAW.filter(g => S.rich[g]).map(g => `${icon(g)}${t('r' + S.rich[g])}${sim ? ' ' + UG.fmtPct(sim.states[s].left[g], 0) : ''}`).join(' · ')}</div>`;
      } else h = w.polar[cell] ? `<b>${t('polar')}</b><small>${t('polarNote')}</small>` : `<small>${t('ocean')}</small>`;
      this.set('tooltip', h);
      el.classList.remove('hidden');
      el.style.left = Math.min(x + 16, innerWidth - el.offsetWidth - 6) + 'px';
      el.style.top = Math.min(y + 16, innerHeight - el.offsetHeight - 6) + 'px';
    }
  };
  function G() { return UG.Game; }
})(window.UG);
