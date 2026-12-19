'use strict';
// Screens and panels. Panels are redrawn as HTML only when their text changes;
// buttons carry data-act and are handled on pointerdown, so a redraw never swallows a click.
(function (UG) {
  const $ = id => document.getElementById(id);
  const esc = UG.escape, fmt = UG.fmt, t = UG.t;
  const pct = v => UG.fmtPct(v, v < 0.1 ? 2 : 1);
  const UI = UG.UI = {};
  let app = null;
  const cache = {};
  function set(id, html) {
    if (cache[id] === html) return;
    cache[id] = html;
    $(id).innerHTML = html;
  }
  const show = (id, on) => $(id).classList.toggle('hidden', !on);

  // 7x7 pixel icons for the bottom bar, turned into images once.
  const ICONS = {
    s_colony: ['...1...', '..111..', '.11111.', '1111111', '1.1.1.1', '1111111', '1111111'],
    s_station: ['1..1..1', '11.1.11', '1111111', '..111..', '1111111', '11.1.11', '1..1..1'],
    s_factory: ['1......', '1..1.1.', '1.11.11', '1111111', '1.1.1.1', '1111111', '1111111'],
    s_defense: ['1111111', '1.....1', '1.111.1', '1.111.1', '.1...1.', '..1.1..', '...1...'],
    s_mdefense: ['...1...', '..111..', '...1...', '.1.1.1.', '.1.1.1.', '1111111', '1.....1'],
    s_silo: ['...1...', '..111..', '..111..', '..111..', '.11111.', '1.111.1', '1111111'],
    s_starship: ['...1...', '..111..', '..111..', '.11111.', '1111111', '1.111.1', '..1.1..'],
    s_destroyer: ['...1...', '..111..', '.1.1.1.', '.11111.', '1111111', '1111111', '11...11'],
    s_atomic: ['..111..', '.11111.', '.11111.', '..111..', '...1...', '.11111.', '1111111'],
    s_hydrogen: ['.11111.', '1111111', '1111111', '.11111.', '..111..', '.11111.', '1111111'],
    star: ['...1...', '...1...', '1111111', '.11111.', '..111..', '.11.11.', '.1...1.']
  };
  const iconUrl = {};
  function makeIcons() {
    for (const k in ICONS) {
      const c = document.createElement('canvas');
      c.width = c.height = 7;
      const x = c.getContext('2d');
      x.fillStyle = '#e9edff';
      ICONS[k].forEach((row, y) => { for (let i = 0; i < 7; i++) if (row[i] === '1') x.fillRect(i, y, 1, 1); });
      iconUrl[k] = c.toDataURL();
    }
  }
  const SLOTS = [
    ['structures', [['s_colony', '100K'], ['s_station', '50K'], ['s_factory', '10K'], ['s_defense', '50K'], ['s_mdefense', '1M'], ['s_silo', '1M']]],
    ['fleet', [['s_starship', '250K'], ['s_destroyer', '5M']]],
    ['weapons', [['s_atomic', '750K'], ['s_hydrogen', '3.5M']]]
  ];

  UI.init = function (a) { app = a; makeIcons(); };
  UI.reset = function () { for (const k in cache) delete cache[k]; };

  // ---------- main menu ----------
  UI.menu = function () {
    const o = app.opts, ds = ['relaxed', 'standard', 'brutal'];
    $('menu').innerHTML = `
      <canvas id="titleCv"></canvas>
      <div class="panel menu-panel">
        <div class="ph">&#9654; ${t('play_solo')}</div>
        <label>${t('your_name')}</label>
        <input id="pname" maxlength="18" placeholder="${esc(t('default_name'))}" value="${esc(o.name)}">
        <label>${t('map')}</label>
        <div class="maps">
          <div class="mapc on"><b>${t('map_sol')}</b><small>${t('map_sol_d')}</small></div>
          <div class="mapc off"><b>${t('map_ac')}</b><small>${t('soon')}</small></div>
        </div>
        <label>${t('difficulty')}</label>
        <div class="seg">${ds.map(k => `<button data-act="diff" data-v="${k}" class="${o.difficulty === k ? 'on' : ''}">${t(k)}</button>`).join('')}</div>
        <p class="desc">${t(o.difficulty + '_d')}</p>
        <button class="big-btn" data-act="start">${t('start')}</button>
        <div class="menu-foot"><button data-act="help">${t('how_to')}</button><button data-act="lang">${UG.lang === 'tr' ? 'English' : 'Türkçe'}</button></div>
      </div>
      <div class="ver">Solar Siege v${UG.VERSION}</div>`;
    UG.drawTitle($('titleCv'));
  };

  // ---------- in-game HUD ----------
  UI.hud = function () {
    const g = app.game, h = g.players[g.human];
    if (!h) return;
    $('langBtn').textContent = UG.lang.toUpperCase();
    $('pauseBtn').innerHTML = app.paused ? '&#9654;' : '&#10074;&#10074;';
    const prot = g.phase === 'play' && g.protectedNow();
    const secs = prot ? (g.protectEnd - g.tick) / UG.TICKS_PER_SEC : g.tick / UG.TICKS_PER_SEC;
    const lead = g.players[g.leader] || h, you = g.share(h), ls = g.share(lead);
    set('topbar', `
      <div class="tb-l"><small class="${prot ? 'green' : ''}">${prot ? '&#9960; ' + t('protected') : t('match_time')}</small><b>${UG.fmtTime(secs)}</b></div>
      <div class="tb-r">
        <div class="tb-row"><small>&#9673; ${t('control')}</small><small class="gold">${t('goal')}</small></div>
        <div class="ctrl"><i class="you" style="width:${(you * 100).toFixed(2)}%"></i><i class="lead" style="left:${(ls * 100).toFixed(2)}%;background:${lead.color}"></i><i class="goal"></i></div>
        <div class="tb-row"><span><i class="dot" style="background:${h.color}"></i>${t('you')} ${pct(you)}</span><span class="gold">&#9819; <i class="dot" style="background:${lead.color}"></i>${esc(lead.name)} ${pct(ls)}</span></div>
      </div>`);
    const rank = g.ranking(), me = rank.findIndex(p => p.id === h.id);
    set('rank', `&#9776; ${me >= 0 ? '#' + (me + 1) : '-'} · ${pct(you)}`);
    if (app.boardOpen) {
      set('board', `<h4>${t('board')}</h4>` + rank.slice(0, 10).map((p, i) =>
        `<div class="brow ${p.id === h.id ? 'me' : ''}"><span>${i + 1}. <i class="dot" style="background:${p.color}"></i>${esc(p.name)}</span><b>${pct(g.share(p))}</b></div>`).join(''));
    }
    show('board', app.boardOpen);
    UI.attacks();
    UI.infoPanel();
    const cap = g.cap(h), rate = h.alive ? g.growth(h) : 0;
    let war = 0;
    for (const a of g.attacks) if (!a.dead && a.from === h.id) war += a.troops;
    for (const s of g.ships) if (!s.dead && s.from === h.id) war += s.troops;
    let n = 1;
    const slots = SLOTS.map(([gk, items]) => `<div class="grp"><small>${t(gk)}</small><div class="row">${items.map(([k, price]) =>
      `<div class="slot" title="${esc(t(k) + ' · ' + t('locked'))}"><small>${(n++) % 10}</small><i class="ico" style="background-image:url(${iconUrl[k]})"></i><b>${price}</b></div>`).join('')}</div></div>`).join('');
    set('bottombar', `
      <div class="bb me"><i class="sw" style="background:${h.color}"></i><div><b>${esc(h.name)}</b><small>${t('of_worlds', { p: pct(you) })}</small></div></div>
      <div class="bb troops"><div class="lbl"><span>${t('troops')}</span><span class="${rate >= 0 ? 'green' : 'red'}">${rate >= 0 ? '+' : '-'}${fmt(Math.abs(rate))}${t('per_s')}</span></div>
        <div class="big">${fmt(h.troops)} <small>/ ${fmt(cap)}</small></div>
        <div class="bar"><i style="width:${Math.min(100, h.troops / cap * 100).toFixed(1)}%"></i></div>
        ${war >= 1 ? `<small class="war">${t('at_war', { n: fmt(war) })}</small>` : ''}</div>
      <div class="bb atk"><div class="lbl"><span>&#9876; ${t('attack')}</span><span class="gold">${Math.round(app.pct * 100)}%</span></div>
        <div class="pcts">${[0.1, 0.25, 0.35, 0.5, 0.75].map(v => `<button data-act="pct" data-v="${v}" class="${app.pct === v ? 'on' : ''}">${Math.round(v * 100)}%</button>`).join('')}</div></div>
      <div class="bb cred"><div class="lbl"><span>${t('credits')}</span><span class="green">+${fmt(h.alive ? 1000 : 0)}${t('per_s')}</span></div><div class="big gold">${fmt(h.credits)}</div></div>
      <div class="bb slots">${slots}<div class="grp"><small>${t('unlocks')}</small><div class="row"><div class="slot arsenal" title="${esc(t('arsenal') + ' · ' + t('locked'))}"><i class="ico" style="background-image:url(${iconUrl.star})"></i><b>${t('arsenal')}</b></div></div></div></div>`);
  };

  UI.attacks = function () {
    const g = app.game, hid = g.human, rows = [];
    let o = 0, i = 0;
    for (const a of g.attacks) {
      if (a.dead) continue;
      if (a.from === hid) {
        o++;
        rows.push(`<div class="arow out"><span>&#9876;</span><span class="nm">${a.to ? esc(g.players[a.to].name) : t('expansion')}</span><b>${fmt(a.troops)}</b><button data-act="retreat" data-id="${a.id}" title="${esc(t('retreat'))}">&#8617;</button></div>`);
      } else if (a.to === hid) {
        i++;
        rows.push(`<div class="arow in"><span class="red">&#9678;</span><span class="nm">${esc(g.players[a.from].name)}</span><b class="red">${fmt(a.troops)}</b><button data-act="showp" data-id="${a.from}" title="${esc(t('focus'))}">&#9673;</button></div>`);
      }
    }
    for (const s of g.ships) {
      if (s.dead) continue;
      const wn = UG.wname(g.sys.worlds[g.sys.worldOf[s.dest]]);
      if (s.from === hid) { o++; rows.push(`<div class="arow"><span>&#10148;</span><span class="nm">${esc(t('ship_to', { x: wn }))}</span><b>${fmt(s.troops)}</b></div>`); }
      else if (s.to === hid) { i++; rows.push(`<div class="arow in"><span class="red">&#10148;</span><span class="nm">${esc(g.players[s.from].name)}</span><b class="red">${fmt(s.troops)}</b></div>`); }
    }
    show('attacks', rows.length > 0);
    if (rows.length) set('attacks', `<div class="ah"><span>&#9876; ${t('attacks')}</span><small class="dim">${t('out_in', { o, i })}</small></div>` + rows.slice(0, 8).join(''));
  };

  UI.infoPanel = function () {
    const g = app.game, p = app.infoId ? g.players[app.infoId] : null;
    show('info', !!p);
    if (!p) return;
    const ws = [];
    for (let w = 0; w < g.W; w++) if (p.pw[w]) ws.push([w, p.pw[w]]);
    ws.sort((a, b) => b[1] - a[1]);
    set('info', `<button class="x" data-act="info-close">&#10005;</button><h4>${t('r_info').toUpperCase()}</h4>
      <div class="tt-h"><i class="dot" style="background:${p.color}"></i><b>${esc(p.name)}</b></div>
      <div class="tt-s">${t('k_' + p.kind)}</div>
      <div class="tt-r"><span>${t('tt_troops')}</span><b>${fmt(p.troops)}</b></div>
      <div class="tt-r"><span>${t('tt_land')}</span><b>${pct(g.share(p))}</b></div>
      <div class="tt-s" style="margin-top:8px">${t('info_worlds')}</div>
      ${ws.slice(0, 8).map(([w, n]) => `<div class="tt-r"><span>${esc(UG.wname(g.sys.worlds[w]))}</span><b>${UG.fmtPct(n / g.sys.worlds[w].size, 0)}</b></div>`).join('')}`);
  };

  // What a left click on tile tt would do for the human.
  UI.actionFor = function (tt) {
    const g = app.game, h = g.players[g.human];
    if (!h || !h.alive || g.phase !== 'play') return { k: 'none' };
    const o = g.owner[tt];
    if (o === g.human) return { k: 'own' };
    const n = h.troops * app.pct, w = g.sys.worldOf[tt];
    if (app.contactsW && app.contactsW.get(o * 64 + w)) return { k: o ? 'attack' : 'expand', n };
    if (app.rim) return { k: 'ship', n };
    return { k: 'norim' };
  };

  // ---------- tooltip ----------
  UI.tip = function (tt, x, y) {
    const g = app.game;
    if (tt < 0 || !g || app.mode !== 'game' || !$('modal').classList.contains('hidden') || !$('ring').classList.contains('hidden')) { show('tip', false); return; }
    const S = g.sys, w = S.worlds[S.worldOf[tt]], o = g.owner[tt], terr = t('t_' + UG.TERRAIN_KEYS[S.terrain[tt]]), wn = esc(UG.wname(w));
    let html = '';
    if (!o || (g.phase === 'spawn' && o === g.human)) {
      html = `<div class="tt-h"><b>${t('unclaimed')}</b></div><div class="tt-s">${terr} · ${wn}</div>`;
      if (g.phase === 'spawn') {
        const n = g.crowd(tt), key = n >= 6 ? 'crowded' : n >= 3 ? 'normal_start' : 'quiet', cl = n >= 6 ? 'red' : n >= 3 ? 'gold' : 'green';
        html += `<div class="tt-r"><span>${t('tt_neigh')}</span><b class="${cl}">${t('nearby', { n })} · ${t(key)}</b></div><div class="tt-a green">&#9678; ${t('place_here')}</div>`;
      }
    } else {
      const p = g.players[o], me = o === g.human;
      const atWar = g.attacks.some(a => !a.dead && ((a.from === o && a.to === g.human) || (a.from === g.human && a.to === o)));
      const tag = me ? `<span class="tag">${t('tag_you')}</span>` : atWar ? `<span class="tag war">${t('tag_war')}</span>` : p.kind === 'empire' ? `<span class="tag neutral">${t('tag_neutral')}</span>` : '';
      html = `<div class="tt-h"><i class="dot" style="background:${p.color}"></i><b>${esc(p.name)}</b>${tag}</div>
        <div class="tt-s">${t('k_' + p.kind)} · ${terr} · ${wn}</div>
        <div class="tt-r"><span>${t('tt_troops')}</span><b>${fmt(p.troops)}</b></div>
        <div class="tt-r"><span>${t('tt_land')}</span><b>${pct(g.share(p))}</b></div>`;
      if (g.phase === 'spawn') html += `<div class="tt-a red">${t('taken')}</div>`;
    }
    if (g.phase === 'play') {
      const a = UI.actionFor(tt);
      if (a.k === 'attack') html += `<div class="tt-a red">&#9876; ${t('click_attack', { n: fmt(a.n) })}</div>`;
      else if (a.k === 'expand') html += `<div class="tt-a green">&#10010; ${t('click_expand', { n: fmt(a.n) })}</div>`;
      else if (a.k === 'ship') html += `<div class="tt-a gold">&#10148; ${t('click_ship', { n: fmt(a.n) })}</div>`;
      else if (a.k === 'own') html += `<div class="tt-a dim">&#9432; ${t('own_land')}</div>`;
      else if (a.k === 'norim') html += `<div class="tt-a dim">${t('need_rim')}</div>`;
      if (a.k !== 'none') html += `<div class="tt-f">${t('right_more')}</div>`;
    }
    set('tip', html);
    show('tip', true);
    const el = $('tip'), bw = el.offsetWidth, bh = el.offsetHeight;
    el.style.left = Math.min(window.innerWidth - bw - 8, x + 18) + 'px';
    el.style.top = Math.min(window.innerHeight - bh - 8, y + 14) + 'px';
  };
  UI.hideTip = () => show('tip', false);

  // ---------- right-click ring ----------
  UI.ring = function (tt, x, y) {
    const g = app.game, o = g.owner[tt], a = UI.actionFor(tt), p = o ? g.players[o] : null;
    const items = [
      { k: 'attack', ic: '&#9876;', x: 0, y: -62, on: a.k === 'attack' || a.k === 'expand' },
      { k: 'ship', ic: '&#10148;', x: 62, y: -14, on: !!app.rim && o !== g.human && g.phase === 'play' },
      { k: 'ally', ic: '&#9775;', x: 40, y: 52, on: false },
      { k: 'focus', ic: '&#9673;', x: -40, y: 52, on: true },
      { k: 'info', ic: '&#9432;', x: -62, y: -14, on: !!p }
    ];
    $('ring').innerHTML = `<div class="ring-bg"></div><div class="ring-title"><span>${esc(p ? p.name : t('unclaimed'))}</span></div>` +
      items.map(it => `<button class="rb ${it.on ? '' : 'off'}" style="left:${it.x}px;top:${it.y}px" data-act="${it.on ? 'ring-' + it.k : 'noop'}" ${it.k === 'ally' ? `title="${esc(t('locked'))}"` : ''}><span>${it.ic}</span><small>${t('r_' + it.k)}</small></button>`).join('') +
      `<button class="rb close" data-act="ring-close">&#10005;</button>`;
    const el = $('ring');
    el.style.left = UG.clamp(x, 120, window.innerWidth - 120) + 'px';
    el.style.top = UG.clamp(y, 140, window.innerHeight - 120) + 'px';
    app.ringTile = tt;
    show('ring', true);
    UI.hideTip();
  };
  UI.closeRing = () => show('ring', false);

  // ---------- messages ----------
  UI.toast = function (text, kind) {
    const box = $('toasts'), el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.textContent = text;
    box.prepend(el);
    while (box.children.length > 5) box.lastChild.remove();
    setTimeout(() => el.classList.add('fade'), 6000);
    setTimeout(() => el.remove(), 7000);
  };
  UI.event = function (e) {
    const g = app.game;
    switch (e.k) {
      case 'conquered': UI.toast(t('e_conquered', { x: e.x, c: fmt(e.c) }), 'good'); break;
      case 'attacked': UI.toast(t('e_attacked', { x: e.x, n: fmt(e.n) }), 'bad'); break;
      case 'shipIncoming': UI.toast(t('e_shipIncoming', { x: e.x }), 'bad'); break;
      case 'shipLanded': UI.toast(t('e_shipLanded', { x: e.x }), 'bad'); break;
      case 'myShipLanded': UI.toast(t('e_myShipLanded'), 'good'); break;
      case 'fell': UI.toast(t('e_fell', { x: e.x, y: e.y }), 'info'); break;
      case 'dead': UI.over('dead', g.players[g.human].killedBy); break;
      case 'win': UI.over(e.id === g.human ? 'win' : 'lost', e.id); break;
    }
  };
  UI.banner = function (html) {
    if (!html) { show('banner', false); return; }
    set('banner', html);
    show('banner', true);
  };
  let bigTimer = 0;
  UI.bigtext = function (title, sub, ms) {
    const el = $('bigtext');
    clearTimeout(bigTimer);
    if (!title) { show('bigtext', false); return; }
    el.innerHTML = `<h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}`;
    el.classList.remove('fade');
    show('bigtext', true);
    if (ms) bigTimer = setTimeout(() => { el.classList.add('fade'); bigTimer = setTimeout(() => show('bigtext', false), 900); }, ms);
  };

  // ---------- modals ----------
  UI.modal = function (html) {
    if (!html) { show('modal', false); app.modal = null; return; }
    $('modal').innerHTML = html;
    show('modal', true);
    UI.hideTip();
  };
  UI.help = function () {
    app.modal = 'help';
    UI.modal(`<div class="panel mbox"><h3>${t('help_t')}</h3><ul>${t('help').map(s => `<li>${esc(s)}</li>`).join('')}</ul>
      <div class="mbtns"><button class="main" data-act="modal-close">${t('close')}</button></div></div>`);
  };
  UI.pauseMenu = function () {
    app.modal = 'pause';
    UI.modal(`<div class="panel mbox"><h3>${t('paused')}</h3>
      <div class="mbtns"><button class="main" data-act="modal-close">${t('resume')}</button><button data-act="again">${t('restart')}</button><button data-act="title">${t('to_title')}</button></div></div>`);
  };
  UI.over = function (kind, id) {
    const g = app.game, p = g.players[id], lead = g.players[g.leader];
    const time = UG.fmtTime(g.tick / UG.TICKS_PER_SEC);
    let title, desc;
    if (kind === 'dead') { title = t('elim_t'); desc = t('elim_d', { x: p ? p.name : '?', t: time }); }
    else if (kind === 'win') { title = t('win_t'); desc = t('win_d', { t: time }); }
    else { title = t('lost_t'); desc = t('lost_d', { x: p.name }); }
    app.modal = 'over';
    UI.modal(`<div class="over ${kind === 'win' ? 'win' : ''}"><h1>${esc(title)}</h1><p>${esc(desc)}</p>
      ${lead && kind === 'dead' ? `<div class="pill">${esc(t('leader', { x: lead.name, p: pct(g.share(lead)) }))}</div>` : ''}
      <div class="mbtns"><button class="main" data-act="again">${t('play_again')}</button>
      ${kind === 'dead' && g.phase === 'play' ? `<button data-act="watch">${t('keep_watching')}</button>` : ''}
      <button data-act="title">${t('to_title')}</button></div></div>`);
  };
})(window.UG);
