'use strict';
// Screens and panels. Panels are redrawn as HTML only when their text changes;
// buttons carry data-act and are handled on pointerdown, so a redraw never swallows a click.
(function (UG) {
  const $ = id => document.getElementById(id);
  const esc = UG.escape, fmt = UG.fmt, t = UG.t, icon = UG.icon;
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

  const SLOTS = [
    ['structures', ['colony', 'station', 'factory', 'defense', 'mdefense', 'silo', 'miner', 'shield', 'laser', 'base', 'orbital', 'dyson']],
    ['fleet', ['starship', 'destroyer', 'reinforce', 'barge', 'superd']],
    ['weapons', ['atomic', 'hydrogen', 'blackhole', 'pdest']]
  ];
  UI.ALL = SLOTS.flatMap(x => x[1]);
  // number keys for the basic ten, letters for what opens later
  UI.KEYS = UI.ALL.filter(k => !UG.UNLOCK[k]);
  UI.LETTERS = Object.fromEntries(UG.UNLOCK_ORDER.filter(k => k !== 'base').map((k, i) => ['QERTYUIOPL'[i], k]));
  UI.LETTERS.B = 'base';
  const hotkey = k => (UG.UNLOCK[k] ? Object.keys(UI.LETTERS).find(c => UI.LETTERS[c] === k) : (UI.KEYS.indexOf(k) + 1) % 10);

  // What every level of a structure is worth: rows of [label, value at level lv].
  const secs = v => t('s_n', { n: UG.lang === 'tr' ? v.toFixed(1).replace('.', ',').replace(',0', '') : v.toFixed(1).replace('.0', '') });
  UI.levels = k => ({
    colony: [['l_cap', lv => '+' + fmt(UG.COLONY_CAP * lv).replace(/[.,]0+K/, 'K')]],
    station: [['l_trade', lv => secs(11 / lv)], ['l_slots', lv => lv * 2], ['l_repair', lv => lv * 50]],
    factory: [['l_convoy', lv => secs(8.5 / lv)]],
    mdefense: [['l_shots', lv => lv], ['l_range', lv => UG.samRange(lv)]],
    silo: [['l_missiles', lv => lv]],
    miner: [['l_ship', lv => secs(10 / lv)]],
    shield: [['l_dome', lv => UG.shieldRange(lv)], ['l_hole', lv => (lv >= 3 ? '✓' : '–')]]
  }[k] || null);
  function levelTable(k, now) {
    const rows = UI.levels(k), max = UG.STRUCT[k].max || UG.MAX_LEVEL, lv = [...Array(max)].map((_, i) => i + 1);
    if (!rows) return `<div class="tt-f">${t('one_level')}</div>`;
    const td = (v, i) => `<td class="${i === now ? 'cur' : ''}">${v}</td>`;
    return `<table class="lvt"><tr><th>${t('lv_head')}</th>${lv.map(i => td(i, i)).join('')}</tr>${rows.map(([l, f]) => `<tr><th>${t(l)}</th>${lv.map(i => td(f(i), i)).join('')}</tr>`).join('')}</table>`;
  }

  UI.init = function (a) { app = a; };
  UI.reset = function () { for (const k in cache) delete cache[k]; };

  // ---------- main menu ----------
  UI.menu = function () {
    const o = app.opts, ds = ['relaxed', 'standard', 'brutal'];
    $('menu').innerHTML = `
      <h1 class="title"><span>SOLAR</span><span>SIEGE</span></h1>
      <div class="panel menu-panel">
        <div class="ph">${icon('globe')} ${t('play_solo')}</div>
        <label>${t('your_name')}</label>
        <input id="pname" maxlength="18" placeholder="${esc(t('default_name'))}" value="${esc(o.name)}">
        <label>${t('map')}</label>
        <div class="maps">
          <div class="mapc on"><b>${t('map_sol')}</b><small>${t('map_sol_d')}</small></div>
          <div class="mapc off"><b>${t('map_ac')}</b><small>${t('soon')}</small></div>
        </div>
        <label>${t('mode')}</label>
        <div class="seg"><button data-act="mode" data-v="" class="${o.free ? '' : 'on'}">${t('m_normal')}</button><button data-act="mode" data-v="1" class="${o.free ? 'on free' : ''}">${t('m_free')}</button></div>
        <label>${t('difficulty')}</label>
        <div class="seg">${ds.map(k => `<button data-act="diff" data-v="${k}" class="${o.difficulty === k ? 'on' : ''}">${t(k)}</button>`).join('')}</div>
        <p class="desc">${t(o.free ? 'm_free_d' : o.difficulty + '_d')}</p>
        <button class="big-btn" data-act="start">${t('start')}</button>
        <div class="menu-foot"><button data-act="help">${t('how_to')}</button><button data-act="lang">${UG.lang === 'tr' ? 'English' : 'Türkçe'}</button><button class="sq" data-act="sfx" title="${t('sound')}">${icon(UG.Snd.sfx ? 'speaker' : 'mute')}</button><button class="sq ${UG.Snd.musicOn ? '' : 'off'}" data-act="music" title="${t('music')}">${icon('music')}</button></div>
      </div>
      <div class="ver">Solar Siege v${UG.VERSION}</div>`;
  };

  // ---------- in-game HUD ----------
  UI.hud = function () {
    const g = app.game, h = g.players[g.human];
    if (!h) return;
    $('langBtn').textContent = UG.lang.toUpperCase();
    $('pauseBtn').innerHTML = app.paused ? '&#9654;' : '&#10074;&#10074;';
    const prot = g.phase === 'play' && !g.calm && g.protectedNow();
    const secs = prot ? (g.protectEnd - g.tick) / UG.TICKS_PER_SEC : g.tick / UG.TICKS_PER_SEC;
    const lead = g.players[g.leader] || h, you = g.share(h), ls = g.share(lead);
    set('topbar', `
      <div class="tb-l"><small class="${prot ? 'green' : ''}">${prot ? icon('guard') + ' ' + t('protected') : t('match_time')}</small><b>${UG.fmtTime(secs)}</b></div>
      <div class="tb-r">
        <div class="tb-row"><small>${icon('globe')} ${t('control')}</small><small class="gold">${t('goal')}</small></div>
        <div class="ctrl"><i class="you" style="width:${(you * 100).toFixed(2)}%"></i><i class="lead" style="left:${(ls * 100).toFixed(2)}%;background:${lead.color}"></i><i class="goal"></i></div>
        <div class="tb-row"><span><i class="dot" style="background:${h.color}"></i>${t('you')} ${pct(you)}</span><span class="gold">${icon('crown')} <i class="dot" style="background:${lead.color}"></i><em>${esc(lead.name)}</em>&nbsp;${pct(ls)}</span></div>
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
    UI.fleetPanel();
    UI.offerPanel();
    UI.toolBanner();
    UI.disasterCard();
    UI.freePanel();
    UI.card();
    $('sfxBtn').innerHTML = icon(UG.Snd.sfx ? 'speaker' : 'mute');
    if (!$('musicBtn').firstChild) $('musicBtn').innerHTML = icon('music');
    $('musicBtn').classList.toggle('off', !UG.Snd.musicOn);
    const cap = g.cap(h), rate = h.alive ? g.growth(h) : 0;
    let war = 0;
    for (const a of g.attacks) if (!a.dead && a.from === h.id) war += a.troops;
    for (const s of g.ships) if (!s.dead && s.from === h.id) war += s.troops;
    // what is open, plus a single locked button that shows what comes next
    const next = UG.UNLOCK_ORDER.find(k => !g.unlocked(h, k));
    let shown = 0;
    const slots = SLOTS.map(([gk, keys]) => {
      const list = keys.filter(k => g.unlocked(h, k) || k === next);
      shown += list.length;
      return `<div class="grp"><small>${t(gk)}</small><div class="row">${list.map(k => (k === next ? UI.lockedSlot(k) : UI.slot(k))).join('')}</div></div>`;
    }).join('');
    UI.fitBar(shown);
    set('bottombar', `
      <div class="bb me"><i class="sw" style="background:${h.color}"></i><div><b>${esc(h.name)}</b><small>${t('of_worlds', { p: pct(you) })}</small></div></div>
      <div class="bb troops"><div class="lbl"><span>${icon('troops')} ${t('troops')}</span><span class="${rate >= 0 ? 'green' : 'red'}">${rate >= 0 ? '+' : '-'}${fmt(Math.abs(rate))}${t('per_s')}</span></div>
        <div class="big">${fmt(h.troops)} <small>/ ${fmt(cap)}</small></div>
        <div class="bar"><i style="width:${Math.min(100, h.troops / cap * 100).toFixed(1)}%"></i></div>
        ${war >= 1 ? `<small class="war">${t('at_war', { n: fmt(war) })}</small>` : ''}</div>
      <div class="bb atk"><div class="lbl"><span>${icon('attack')} ${t('attack')}</span><span class="gold">${Math.round(app.pct * 100)}%</span></div>
        <div class="pcts">${[0.1, 0.25, 0.35, 0.5, 0.75].map(v => `<button data-act="pct" data-v="${v}" class="${app.pct === v ? 'on' : ''}">${Math.round(v * 100)}%</button>`).join('')}</div></div>
      <div class="bb cred"><div class="lbl"><span>${icon('credits')} ${t('credits')}</span><span class="green">+${fmt(h.alive ? h.income : 0)}${t('per_s')}</span></div><div class="big gold">${g.easy(h.id) ? '∞' : fmt(h.credits)}</div></div>
      <div class="bb slots">${slots}</div>`);
  };

  UI.attacks = function () {
    const g = app.game, hid = g.human, rows = [];
    let o = 0, i = 0;
    for (const a of g.attacks) {
      if (a.dead) continue;
      if (a.from === hid) {
        o++;
        rows.push(`<div class="arow out">${icon(a.to ? 'attack' : 'globe')}<span class="nm">${a.to ? esc(g.players[a.to].name) : t('expansion')}</span><b>${fmt(a.troops)}</b><button data-act="retreat" data-id="${a.id}" title="${esc(t('retreat'))}">${icon('retreat')}</button></div>`);
      } else if (a.to === hid) {
        i++;
        rows.push(`<div class="arow in">${icon('attack', 'red')}<span class="nm">${esc(g.players[a.from].name)}</span><b class="red">${fmt(a.troops)}</b><button data-act="showp" data-id="${a.from}" title="${esc(t('focus'))}">${icon('focus')}</button></div>`);
      }
    }
    for (const s of g.ships) {
      if (s.dead) continue;
      const wn = UG.wname(g.sys.worlds[g.sys.worldOf[s.dest]]);
      if (s.from === hid) { o++; rows.push(`<div class="arow">${icon('ship')}<span class="nm">${esc(t('ship_to', { x: wn }))}</span><b>${fmt(s.troops)}</b></div>`); }
      else if (s.to === hid) { i++; rows.push(`<div class="arow in">${icon('ship', 'red')}<span class="nm">${esc(g.players[s.from].name)}</span><b class="red">${fmt(s.troops)}</b></div>`); }
    }
    for (const m of g.missiles) {
      // meteors have no owner and their own card
      if (m.dead || !m.owner || (m.owner !== hid && m.to !== hid)) continue;
      const mine = m.owner === hid, left = Math.ceil((m.len - m.d) / UG.NUKE[m.key].speed / UG.TICKS_PER_SEC);
      if (mine) o++; else i++;
      rows.unshift(`<div class="arow ${mine ? '' : 'in'}">${icon(m.key, mine ? 'gold' : 'red')}<span class="nm">${esc(mine ? t('s_' + m.key) : g.players[m.owner].name)}</span><b class="${mine ? '' : 'red'}">${left} sn</b></div>`.replace(' sn<', UG.lang === 'tr' ? ' sn<' : ' s<'));
    }
    show('attacks', rows.length > 0);
    if (rows.length) set('attacks', `<div class="ah"><span>${icon('attack')} ${t('attacks')}</span><small class="dim">${t('out_in', { o, i })}</small></div>` + rows.slice(0, 8).join(''));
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
      ${p.own.length ? `<div class="chips">${UI.ALL.filter(k => !UG.NUKE[k] && k !== 'pdest' && k !== 'reinforce' && g.countOf(p, k)).map(k => `<span title="${esc(t('s_' + k))}">${icon(k)}${g.countOf(p, k)}</span>`).join('')}</div>` : ''}
      <div class="tt-s" style="margin-top:8px">${t('info_worlds')}</div>
      ${ws.slice(0, 8).map(([w, n]) => `<div class="tt-r"><span>${esc(UG.wname(g.sys.worlds[w]))}</span><b>${UG.fmtPct(n / g.sys.worlds[w].size, 0)}</b></div>`).join('')}`);
  };

  // What a left click on tile tt would do for the human.
  UI.actionFor = function (tt) {
    const g = app.game, h = g.players[g.human];
    if (!h || !h.alive || g.phase !== 'play') return { k: 'none' };
    const o = g.owner[tt];
    if (o === g.human) return { k: 'own' };
    if (o && g.allied(g.human, o)) return { k: 'ally' };
    const n = h.troops * app.pct, w = g.sys.worldOf[tt];
    if (app.contactsW && app.contactsW.get(o * 64 + w)) return { k: o ? 'attack' : 'expand', n };
    if (app.port) return { k: 'ship', n };
    return { k: 'norim' };
  };

  // ---------- tooltip ----------
  UI.tip = function (tt, x, y) {
    const g = app.game;
    if (tt < 0 || !g || app.mode !== 'game' || app.tool || app.card || app.slotHover || !$('modal').classList.contains('hidden') || !$('ring').classList.contains('hidden')) { show('tip', false); return; }
    const S = g.sys, w = S.worlds[S.worldOf[tt]], o = g.owner[tt], terr = t('t_' + UG.TERRAIN_KEYS[S.terrain[tt]]), wn = esc(UG.wname(w));
    let html = '';
    if (!o || (g.phase === 'spawn' && o === g.human)) {
      html = `<div class="tt-h"><b>${t('unclaimed')}</b></div><div class="tt-s">${terr} · ${wn}</div>`;
      if (g.phase === 'spawn') {
        const n = g.crowd(tt), key = n >= 6 ? 'crowded' : n >= 3 ? 'normal_start' : 'quiet', cl = n >= 6 ? 'red' : n >= 3 ? 'gold' : 'green';
        html += `<div class="tt-r"><span>${t('tt_neigh')}</span><b class="${cl}">${t('nearby', { n })} · ${t(key)}</b></div><div class="tt-a green">${icon('focus')} ${t('place_here')}</div>`;
      }
    } else {
      const p = g.players[o], me = o === g.human;
      const atWar = g.attacks.some(a => !a.dead && ((a.from === o && a.to === g.human) || (a.from === g.human && a.to === o)));
      const tag = me ? `<span class="tag">${t('tag_you')}</span>` : g.allied(g.human, o) ? `<span class="tag ally">${t('tag_ally')}</span>` : atWar ? `<span class="tag war">${t('tag_war')}</span>` : p.kind === 'empire' ? `<span class="tag neutral">${t('tag_neutral')}</span>` : '';
      html = `<div class="tt-h"><i class="dot" style="background:${p.color}"></i><b>${esc(p.name)}</b>${tag}</div>
        <div class="tt-s">${t('k_' + p.kind)} · ${terr} · ${wn}</div>
        <div class="tt-r"><span>${t('tt_troops')}</span><b>${fmt(p.troops)}</b></div>
        <div class="tt-r"><span>${t('tt_land')}</span><b>${pct(g.share(p))}</b></div>`;
      const st = g.structs.find(q => !q.dead && q.owner === o && Math.hypot(q.x - app.ren.hoverX, q.y - app.ren.hoverY) < 4);
      if (st) html += `<div class="tt-b">${icon(st.key)}<b>${t('s_' + st.key)}</b><span>${st.busy ? t('building') : UG.STRUCT[st.key].levels ? t('of_level', { n: st.level }) : ''}</span></div>`;
      if (g.phase === 'spawn') html += `<div class="tt-a red">${t('taken')}</div>`;
    }
    if (g.phase === 'play') {
      const a = UI.actionFor(tt);
      if (a.k === 'attack') html += `<div class="tt-a red">${icon('attack')} ${t('click_attack', { n: fmt(a.n) })}</div>`;
      else if (a.k === 'expand') html += `<div class="tt-a green">${icon('globe')} ${t('click_expand', { n: fmt(a.n) })}</div>`;
      else if (a.k === 'ship') html += `<div class="tt-a gold">${icon('ship')} ${t('click_ship', { n: fmt(a.n) })}</div>`;
      else if (a.k === 'own') html += `<div class="tt-a dim">${icon('info')} ${t('own_land')}</div>`;
      else if (a.k === 'ally') html += `<div class="tt-a green">${icon('ally')} ${t('your_ally')}</div>`;
      else if (a.k === 'norim') html += `<div class="tt-a dim">${t('need_rim')}</div>`;
      if (a.k !== 'none') html += `<div class="tt-f">${t('right_more')}</div>`;
    }
    set('tip', html);
    $('tip').classList.remove('wide');
    show('tip', true);
    const el = $('tip'), bw = el.offsetWidth, bh = el.offsetHeight;
    el.style.left = Math.min(window.innerWidth - bw - 8, x + 18) + 'px';
    el.style.top = Math.min(window.innerHeight - bh - 8, y + 14) + 'px';
  };
  UI.hideTip = () => show('tip', false);

  // ---------- right-click ring ----------
  UI.ring = function (tt, x, y) {
    const g = app.game, o = g.owner[tt], a = UI.actionFor(tt), p = o ? g.players[o] : null;
    const friend = p && g.allied(g.human, o), play = g.phase === 'play', me = g.players[g.human], at = d => [Math.round(Math.cos(d * Math.PI / 180) * 66), Math.round(Math.sin(d * Math.PI / 180) * 62)];
    const items = [
      { k: 'attack', d: -90, on: a.k === 'attack' || a.k === 'expand' },
      { k: 'ship', d: -30, on: !!app.port && o !== g.human && play && !friend },
      { k: 'fleet', d: 30, on: play && g.fleetOf(g.human).length > 0, ic: 'starship' },
      { k: 'ally', d: 90, on: play && me && me.alive && !!p && p.kind === 'empire', name: friend ? 'break' : 'ally' },
      { k: 'focus', d: 150, on: true },
      { k: 'info', d: 210, on: !!p }
    ];
    $('ring').innerHTML = `<div class="ring-bg"></div><div class="ring-title"><span>${esc(p ? p.name : t('unclaimed'))}</span></div>` +
      items.map(it => `<button class="rb ${it.on ? '' : 'off'}" style="left:${at(it.d)[0]}px;top:${at(it.d)[1]}px" data-act="${it.on ? 'ring-' + it.k : 'noop'}">${icon(it.ic || it.k)}<small>${t('r_' + (it.name || it.k))}</small></button>`).join('') +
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
  // Some messages would flood the screen, so each kind waits this many ms before it may show again.
  const GAP = { laserHit: 2000, doomSeen: 4000, lostTrader: 20000, nukeSeen: 15000, ally: 9000, shipBack: 6000, lost: 900, captured: 900, capture: 900, shotDrop: 5000, gotWreck: 3000, nukeIn: 2500, fell: 1500, baseSeen: 4000 };
  const lastAt = {};
  UI.event = function (e) {
    const g = app.game, me = g.human, name = id => (g.players[id] ? g.players[id].name : '');
    const mine = e.a === me || e.b === me, now = performance.now();
    if (GAP[e.k] && !mine) {
      if (now - (lastAt[e.k] || -1e9) < GAP[e.k]) return;
      lastAt[e.k] = now;
    }
    const sn = e.s ? t('s_' + e.s) : '', wn = w => UG.wname(g.sys.worlds[w]);
    const say = (k, kind, v) => UI.toast(t('e_' + k, Object.assign({ x: e.x, y: e.y, s: sn }, v)), kind);
    const sound = { conquered: 'conquer', attacked: 'warn', shipIncoming: 'warn', captured: 'warn', capture: 'build', built: 'built', nukeHit: 'warn', laserHit: 'warn', baseHit: 'warn' }[e.k];
    if (sound) UG.Snd.play(sound);
    switch (e.k) {
      case 'unlock': UI.unlocked(e.s); break;
      case 'disaster': UG.Snd.siren(); break;
      case 'war': UI.news({ k: e.b === me ? 'war' : 'warMe', foe: e.b === me ? e.a : e.b }); break;
      case 'holeAte': say('holeAte', 'good', { n: e.n }); break;
      case 'laserHit': say('laserHit', 'bad'); break;
      case 'doomMe': case 'doomSeen': say(e.k, e.k === 'doomMe' ? 'bad' : 'info', { w: wn(e.w) }); if (e.k === 'doomMe') UG.Snd.siren(); break;
      case 'doomCharge': UG.Snd.play('charge'); if (e.mine || g.players[me].pw[e.w]) UI.alert(icon('pdest') + ' ' + esc(t('e_doomCharge', { w: wn(e.w) }))); break;
      case 'doomFire': say('doomFire', 'info', { w: wn(e.w) }); UG.Snd.play('nuke'); break;
      case 'conquered': case 'gotWreck': say(e.k, 'good', { c: fmt(e.c) }); break;
      case 'attacked': say('attacked', 'bad', { n: fmt(e.n) }); break;
      case 'shipIncoming': case 'shipLanded': case 'captured': case 'lost': case 'lostShip': case 'lostDrop': case 'lostTrader': case 'nukeLost': case 'nukeHit': case 'baseHit': case 'lostBase': say(e.k, 'bad'); break;
      case 'myShipLanded': case 'capture': case 'sank': case 'shotDrop': case 'nukeStopped': case 'nukeDone': case 'sankBase': say(e.k, 'good'); break;
      case 'fell': case 'shipBack': case 'nukeSeen': case 'allyEnd': case 'baseSeen': say(e.k, 'info'); break;
      case 'built': if (e.s === 'base') { UI.toast(t('e_baseUp', { n: e.n, b: t('bl_' + e.n) }), 'good'); break; } if (e.n > 1) say('builtUp', 'good', { n: e.n }); else say('built', 'good'); break;
      case 'ally': if (mine) UI.news({ k: 'ally', foe: e.a === me ? e.b : e.a }); else say('ally2', 'info', { x: name(e.a), y: name(e.b) }); break;
      case 'betray': if (mine) UI.news({ k: e.a === me ? 'betray' : 'betrayed', foe: e.a === me ? e.b : e.a }); break;
      case 'nukeIn': UG.Snd.siren(); UI.alert(icon(e.n) + ' ' + esc(t('e_nukeIn', { x: e.x }))); break;
      case 'dead': UG.Snd.lose(); UI.over('dead', g.players[me].killedBy); break;
      case 'win': UG.Snd[e.id === me ? 'win' : 'lose'](); UI.over(e.id === me ? 'win' : 'lost', e.id); break;
    }
  };
  // ---------- news: wars and alliances ----------
  // A strip near the top for a few seconds, one after another, so the match is never interrupted.
  const news = [];
  let telling = false;
  const disc = p => `<i class="disc" style="background:${p.color}"><svg viewBox="0 0 512 512"><path d="${UG.ICON_PATHS.crown}"/></svg></i>`;
  UI.news = function (n) { if (news.length < 3) news.push(n); if (!telling) tell(); };
  UI.clearNews = function () { news.length = 0; };
  function tell() {
    const n = news.shift(), el = $('news');
    telling = !!n;
    if (!n) { show('news', false); return; }
    const g = app.game, me = g.players[g.human], foe = g.players[n.foe];
    if (!me || !foe) { tell(); return; }
    const big = foe.name.toUpperCase(), v = { x: big };
    const sub = n.k === 'ally' ? t('n_ally_d', { x: foe.name }) : n.k === 'betrayed' || n.k === 'betray' ? t('n_' + n.k + '_d', { x: foe.name }) : `${t('n_troops')} ${fmt(foe.troops)} · ${t('n_land')} ${UG.fmtPct(g.share(foe), 1)}`;
    el.className = n.k;
    el.innerHTML = `${disc(n.k === 'war' || n.k === 'betrayed' ? foe : me)}<span class="clash">${icon(n.k === 'ally' ? 'ally' : 'attack')}</span>${disc(n.k === 'war' || n.k === 'betrayed' ? me : foe)}<div><b>${esc(t('n_' + n.k, v))}</b><small>${esc(sub)}</small></div>`;
    el.style.setProperty('--foe', foe.color);
    UG.Snd.play(n.k === 'ally' ? 'ally' : n.k === 'betrayed' ? 'betray' : 'war');
    // being attacked also lights up the edges of the screen
    if (n.k === 'war' || n.k === 'betrayed') { const f = $('edge'); f.className = ''; void f.offsetWidth; f.className = 'on'; }
    const ms = n.k === 'ally' ? 4600 : 3200;
    setTimeout(() => el.classList.add('out'), ms - 350);
    setTimeout(tell, ms);
  }
  // A card for every tool that opens, one after another.
  const queue = [];
  let showing = false;
  UI.unlocked = function (k) { queue.push(k); if (!showing) nextCard(); };
  function nextCard() {
    const k = queue.shift();
    showing = !!k;
    show('unlock', showing);
    if (!k) return;
    (app.fresh = app.fresh || {})[k] = performance.now() + 9000;
    $('unlock').innerHTML = `<div class="uic">${icon(k)}</div><div><small>${t('new_t')}</small><b>${t('s_' + k)}</b><p>${t('d_' + k)}</p></div>`;
    UG.Snd.play('unlock'); setTimeout(() => UG.Snd.play('unlock2'), 230);
    setTimeout(nextCard, 5200);
  }
  UI.disasterCard = function () {
    const g = app.game, D = g.disaster;
    show('disaster', !!D);
    if (!D) return;
    const soon = g.tick < D.at, n = soon ? Math.ceil((D.at - g.tick) / 10) : D.left;
    $('disaster').className = 'panel ' + D.k;
    set('disaster', `<div class="dic">${icon(D.k)}</div><div class="dtx"><small>${t(soon ? 'dis_soon' : 'dis_now')}</small><b>${t('dis_' + D.k)}</b><span>${t('dis_' + D.k + '_d')}</span></div><div class="dn"><b>${n}</b><small>${t(soon ? 'sec' : 'left_n')}</small></div>`);
  };
  let alertTimer = 0;
  UI.alert = function (html) {
    $('alert').innerHTML = html;
    show('alert', true);
    clearTimeout(alertTimer);
    alertTimer = setTimeout(() => show('alert', false), 4500);
  };

  // ---------- the bar's buttons ----------
  // What still stands between the human and buying this: an error key, or null.
  UI.blocked = function (k) {
    const g = app.game, h = g.players[g.human];
    if (!g.unlocked(h, k)) return 'locked';
    if (UG.STRUCT[k] && UG.STRUCT[k].edge && !app.rim) return 'rim';
    if (k === 'laser' || k === 'orbital') { if (g.gunOf(h, k)) return g.gunWait(h, k) ? 'reloading_gun' : null; if (g.countOf(h, k)) return 'busy'; }
    if (k === 'dyson' && g.countOf(h, k)) return 'one_only';
    if (k === 'base') { if (g.countOf(h, k)) return g.gunOf(h, k) && g.gunWait(h, k) ? 'reloading_gun' : null; if (!g.stationsOf(h).length) return 'need_station'; }
    if (k === 'reinforce') { if (g.reinforceWait(h)) return 'reloading_gun'; if (h.troops >= g.cap(h) * 0.98) return 'full'; }
    if (k === 'pdest') { if (!g.stationsOf(h).length) return 'need_station'; if (!g.easy(h.id) && g.doom.some(d => !d.dead && d.owner === h.id)) return 'one_only'; }
    if (UG.UNIT[k]) { if (!g.portsOf(h, 3).length) return 'need_station'; if (!g.easy(h.id) && g.fleetOf(h.id).length >= g.fleetCap(h)) return 'fleet_full'; }
    if (UG.NUKE[k]) { if (!h.own.some(s => s.key === 'silo' && s.level)) return 'need_silo'; if (!g.silosReady(h)) return 'reloading'; }
    return h.credits < g.priceOf(h, k) ? 'poor' : null;
  };
  const short = n => fmt(n).replace(/[.,]0+(?=\D|$)/, '').replace(/([.,]\d)0(?=\D)/, '$1');
  UI.slot = function (k) {
    const g = app.game, h = g.players[g.human], n = UG.NUKE[k] || k === 'pdest' || k === 'reinforce' ? 0 : g.countOf(h, k), why = UI.blocked(k), ready = UG.NUKE[k] ? g.silosReady(h) : 0;
    const own = k === 'base' && g.baseOf(h), gun = (k === 'laser' || k === 'orbital' || (own && own.level > 4)) && n, wait = gun && g.gunOf(h, k) ? g.gunWait(h, k) : k === 'reinforce' ? g.reinforceWait(h) : 0;
    const cls = why === 'poor' ? 'poor' : why ? 'lock' : gun ? 'can gun' : 'can', on = app.tool && app.tool.key === k ? ' on' : '', fresh = app.fresh && app.fresh[k] > performance.now() ? ' fresh' : '';
    const label = wait ? Math.ceil(wait / 10) + (UG.lang === 'tr' ? ' sn' : ' s') : gun ? (why ? '...' : t('fire')) : own ? (own.level ? t('lv_short', { n: own.level }) : '...') : k === 'dyson' && n ? '+70K' : g.easy(h.id) ? '∞' : short(g.priceOf(h, k));
    return `<div class="slot ${cls}${on}${fresh}" data-slot="${k}" data-act="tool" data-v="${k}"><small>${hotkey(k)}</small>${n ? `<em>×${n}</em>` : ''}${ready ? `<u>●${ready}</u>` : ''}${icon(k)}<b>${label}</b></div>`;
  };
  UI.lockedSlot = k => `<div class="slot next" data-slot="${k}">${icon(k, 'ghost')}${icon('lock', 'pad')}<b>${UG.fmtPct(UG.UNLOCK[k], 1).replace(/[.,]0(?=%|$)/, '')}</b></div>`;
  // Gives the buttons a row of their own when they no longer fit beside the numbers.
  UI.fitBar = function (n) {
    const w = window.innerWidth, one = w > 1420 ? 52 : 44, tall = n * one + 90 + (w > 1250 ? 690 : 520) > w - 20;
    document.body.classList.toggle('tall', tall);
    const bar = Math.min(w - 20, Math.max(660, n * 52 + 110));
    $('bottombar').style.width = tall ? bar + 'px' : '';
    // shrink the buttons rather than let them run off a small window; a very narrow one gets a second row
    const fit = k => Math.floor((bar - 40) / k) - 4, two = tall && fit(n + 0.7) < 32;
    document.body.classList.toggle('two', two);
    if (two) $('bottombar').style.width = w - 20 + 'px';
    $('bottombar').style.setProperty('--slot', tall ? UG.clamp(two ? Math.floor((w - 50) / Math.max(8, Math.ceil(n * 0.56))) - 4 : fit(n + 0.7), 24, 48) + 'px' : w > 1420 ? '48px' : '40px');
  };
  UI.slotTip = function () {
    const k = app.slotHover, g = app.game, el = k && document.querySelector(`[data-slot="${k}"]`), h = g && g.players[g.human];
    if (!el || !h || app.mode !== 'game') return;
    const row = (a, b, c) => `<div class="tt-r"><span>${a}</span><b class="${c || ''}">${b}</b></div>`;
    let html;
    if (!g.unlocked(h, k)) {
      html = `<div class="tt-h"><b>${t('s_' + k)}</b><span class="tag neutral">${t('next_t')}</span></div><div class="tt-d">${t('d_' + k)}</div>
        <div class="prog"><i style="width:${Math.min(100, h.peak / UG.UNLOCK[k] * 100).toFixed(0)}%"></i></div><div class="tt-a gold">${t('opens_at', { p: UG.fmtPct(UG.UNLOCK[k], 1) })}</div>`;
    } else {
      const price = g.priceOf(h, k), why = UI.blocked(k), d = UG.NUKE[k], own = k === 'base' && g.baseOf(h), gun = (k === 'laser' || k === 'orbital' || own) && g.countOf(h, k);
      html = `<div class="tt-h"><b>${t('s_' + k)}</b><span class="tag neutral">${hotkey(k)}</span></div>`;
      if (!gun && !(k === 'dyson' && why === 'one_only')) html += row(t('cost'), fmt(price) + ' ' + t('credits_l'), 'gold');
      if (d) html += row(t('blast'), t('tiles_n', { a: d.outer, b: d.inner })) + (g.silosReady(h) ? row(t('s_silo'), t('ready_n', { n: g.silosReady(h) }), 'green') : '');
      else if (UG.UNIT[k] || UG.STRUCT[k]) html += row(t('owned'), UG.UNIT[k] ? `${g.countOf(h, k)} (${g.fleetOf(h.id).length}/${g.fleetCap(h)})` : g.countOf(h, k));
      if (why === 'poor' && h.income > 0) html += row(t('afford_in'), UG.fmtTime(Math.ceil((price - h.credits) / h.income)), 'red');
      html += `<div class="tt-d">${t('d_' + k)}</div>`;
      const list = (UG.STRUCT[k] || UG.UNIT[k] || { price: [] }).price;
      if (UG.STRUCT[k]) html += levelTable(k);
      if (k === 'base') html += UI.ladder(own ? own.level : 0);
      if (UG.STRUCT[k] && UI.levels(k)) html += `<div class="tt-f">${t('raise_tip')}</div>`;
      if (list.length > 1 && !g.easy(h.id)) html += `<div class="tt-f">${t('price_path')}: ${list.map(short).join(' → ')}</div>`;
      if (why === 'poor') html += `<div class="tt-a red">${t('need_more', { n: fmt(price - h.credits) })}</div>`;
      else if (why) html += `<div class="tt-a red">${t('w_' + why)}</div>`;
      else if (k !== 'reinforce') html += `<div class="tt-a blue">${t(own && own.level < 5 ? 'b_open' : 'b_' + UI.toolType(k).replace('nuke', 'aim'))}</div>`;
    }
    set('tip', html);
    $('tip').classList.add('wide');
    show('tip', true);
    const r = el.getBoundingClientRect(), box = $('tip');
    box.style.left = UG.clamp(r.left + r.width / 2 - box.offsetWidth / 2, 8, window.innerWidth - box.offsetWidth - 8) + 'px';
    box.style.top = Math.max(8, r.top - box.offsetHeight - 14) + 'px';
  };

  UI.toolType = function (k) {
    if (k === 'claim') return 'claim';
    const g = app.game, h = g.players[g.human];
    if ((k === 'laser' || k === 'orbital' || k === 'base') && g.gunOf(h, k)) return 'gun';
    return { base: 'spot', orbital: 'orbit', dyson: 'sun', pdest: 'doom' }[k] || (UG.STRUCT[k] ? 'build' : UG.UNIT[k] ? 'ship' : 'nuke');
  };

  // What the tool in hand expects next, shown above the bar.
  UI.toolBanner = function () {
    const o = app.tool, n = app.ren.selected.size;
    let text = '', cls = '';
    if (o && o.type === 'build') { const pl = o.plan; text = pl && pl.why ? t('w_' + pl.why) : pl && pl.up ? t('b_up', { n: pl.up.level + 1 }) : t('b_build'); cls = pl && pl.why ? 'red' : 'green'; }
    else if (o && o.type === 'ship') { text = t('b_ship'); cls = 'blue'; }
    else if (o && o.type === 'doom') { text = o.lock >= 0 ? t('b_doom2') : t('b_doom'); cls = o.lock >= 0 ? 'red' : 'gold'; }
    else if (o && o.type === 'spot') { const bad = o.x != null && app.game.baseSpot(o.x, o.y); text = t(bad ? 'w_' + bad : 'b_spot'); cls = bad ? 'red' : 'green'; }
    else if (o && o.type !== 'nuke') { text = t('b_' + o.type); cls = 'gold'; }
    else if (o) {
      const hole = o.key === 'blackhole', mine = hole && o.lock >= 0 && app.game.owner[o.lock] === app.game.human;
      text = t(o.lock === -1 ? (hole ? 'b_aim_hole' : 'b_aim') : mine ? 'b_fire_own' : 'b_fire'); cls = o.lock === -1 ? 'gold' : 'red';
    }
    else if (n) { text = t('b_sel', { n }); cls = 'blue'; }
    show('toolbar', !!text);
    if (text) set('toolbar', `${o ? icon(o.key === 'claim' ? 'globe' : o.key) : icon('starship')}<b class="${cls}">${esc(text)}</b><small>${t('b_cancel')}</small>`);
  };

  // ---------- the card of one of your own buildings ----------
  // What each level of the Star Base brings, the ones already there ticked off.
  UI.ladder = lv => `<div class="ladder">${[1, 2, 3, 4, 5].map(i => `<div class="${i <= lv ? 'on' : i === lv + 1 ? 'next' : ''}"><i>${i <= lv ? '&#10003;' : i}</i><span><b>${t('bl_' + i)}</b> ${t('bl_' + i + 'd')}</span></div>`).join('')}</div>`;
  UI.openCard = function (s) { app.card = app.ren.card = s; app.cardSure = false; UI.card(); UI.placeCard(); UI.hideTip(); };
  UI.closeCard = function () { app.card = null; if (app.ren) app.ren.card = null; show('bcard', false); };
  UI.card = function () {
    const s = app.card, g = app.game, h = g.players[g.human];
    if (!s) return;
    if (s.dead || !h || s.owner !== h.id) { UI.closeCard(); return; }
    const base = s.key === 'base', kind = base ? UG.BASE : UG.STRUCT[s.key], rows = base ? [] : UI.levels(s.key), lv = s.level, stop = g.canRaise(s), price = g.priceOf(h, s.key), poor = !g.easy(h.id) && h.credits < price, max = kind.max || UG.MAX_LEVEL;
    const now = rows && lv ? rows.map(([l, f]) => `<div class="tt-r"><span>${t(l)}</span><b>${f(lv)}${lv < max ? ` <i>→</i> <em>${f(lv + 1)}</em>` : ''}</b></div>`).join('') : '';
    set('bcard', `<button class="x" data-act="card-close">&#10005;</button>
      <div class="tt-h">${icon(s.key)}<b>${t('s_' + s.key)}</b></div>
      ${rows ? `<div class="pips">${[...Array(max)].map((_, i) => `<i class="${i < lv ? 'on' : i === lv && s.busy ? 'busy' : ''}"></i>`).join('')}<small>${s.busy ? t('building') : t('of_level', { n: lv })}</small></div>` : s.busy ? `<div class="tt-s">${t('building')}</div>` : ''}
      ${base ? `<div class="tt-r"><span>${t('l_hull')}</span><b>${fmt(Math.round(s.hull))} / ${fmt(s.max)}</b></div>${s.level > 3 ? `<div class="tt-r"><span>${t('bl_4')}</span><b>${fmt(Math.round(s.shield))} / ${fmt(UG.BASE.shield[s.level])}</b></div>` : ''}${UI.ladder(lv)}` : `<div class="tt-d">${t('d_' + s.key)}</div>${now}`}
      <div class="cbtns">${base && lv > 4 ? `<button class="up ${g.gunWait(h, 'base') ? 'no' : ''}" data-act="tool" data-v="base">${icon('base')} ${g.gunWait(h, 'base') ? Math.ceil(g.gunWait(h, 'base') / 10) + ' s' : t('fire')}</button>` : rows ? `<button class="up ${stop || poor ? 'no' : ''}" data-act="card-up">${stop === 'max_level' ? t('at_max') : stop === 'busy' ? t('building') : `${t('raise')} · ${g.easy(h.id) ? '∞' : short(price)}`}</button>` : ''}
        <button class="del" data-act="card-del">${app.cardSure ? t('sure') : t('remove')}</button></div>`);
    show('bcard', true);
  };
  UI.placeCard = function () {
    const s = app.card, el = $('bcard');
    if (!s) return;
    const [x, y] = app.ren.toScreen(s.x, s.y), w = el.offsetWidth, hh = el.offsetHeight, off = s.key === 'base' ? Math.min(230, 20 + 62 * app.ren.baseK(app.ren.cam.z, true)) : 34, side = x + off + w < window.innerWidth - 8 ? x + off : x - off - w;
    el.style.left = UG.clamp(side, 8, Math.max(8, window.innerWidth - w - 8)) + 'px';
    el.style.top = UG.clamp(y - hh / 2, 64, Math.max(64, window.innerHeight - hh - 120)) + 'px';
  };
  // ---------- free mode ----------
  UI.freePanel = function () {
    const g = app.game;
    show('free', g.free && g.phase === 'play');
    if (!g.free) return;
    set('free', `<h4>${t('fr_t')}</h4><button data-act="fr-claim" class="${app.tool && app.tool.type === 'claim' ? 'on' : ''}">${icon('globe')} ${t('fr_claim')}</button>
      <button data-act="fr-calm" class="${g.calm ? '' : 'hot'}">${icon(g.calm ? 'guard' : 'attack')} ${t(g.calm ? 'fr_calm' : 'fr_angry')}</button>
      <button data-act="fr-dis" data-v="meteor">${icon('meteor')} ${t('dis_meteor').toLocaleLowerCase(UG.lang).replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toLocaleUpperCase(UG.lang))}</button>
      <button data-act="fr-dis" data-v="flare">${icon('flare')} ${t('dis_flare').toLocaleLowerCase(UG.lang).replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toLocaleUpperCase(UG.lang))}</button>
      <div class="spd"><span>${t('fr_speed')}</span>${[1, 2, 4].map(v => `<button data-act="fr-speed" data-v="${v}" class="${app.speed === v ? 'on' : ''}">${v}x</button>`).join('')}</div>`);
  };

  // ---------- ships and offers ----------
  UI.fleetPanel = function () {
    const g = app.game, list = g.fleetOf(g.human), sel = app.ren.selected;
    for (const id of sel) if (!list.some(s => s.id === id)) sel.delete(id);
    show('fleet', list.length > 0);
    if (!list.length) return;
    set('fleet', `<div class="ah"><span title="${esc(t('fleet_tip'))}">${icon('starship')} ${t('fleet_t')} ${list.length}/${g.fleetCap(g.players[g.human])}</span><button data-act="ships-all">${sel.size === list.length ? t('none') : t('all')}</button></div>` +
      list.map(s => `<div class="frow ${sel.has(s.id) ? 'on' : ''}" data-act="ship-pick" data-id="${s.id}" title="${esc(t('s_' + s.key) + (s.rank ? ' · ' + t('rank_n', { n: s.rank }) : ''))}">${icon(s.key)}<span class="stars">${'★'.repeat(s.rank)}</span>
        <i class="hull"><i style="width:${Math.round(s.hull / s.max * 100)}%;background:${s.hull > s.max * 0.5 ? '#5ee08a' : s.hull > s.max * 0.25 ? '#ffb02e' : '#ff5d5d'}"></i></i><small class="${s.state === 'fight' ? 'red' : ''}">${t('st_' + s.state)}</small></div>`).join(''));
  };
  UI.offerPanel = function () {
    const g = app.game, o = g.offer;
    show('offer', !!o);
    if (o && app.offerSeen !== o) { app.offerSeen = o; UG.Snd.play('offer'); }
    if (o) set('offer', `<div>${icon('ally')} <b>${esc(t('offer_t', { x: g.players[o.from].name }))}</b></div><div class="obtns"><button class="yes" data-act="offer-yes">${t('accept')}</button><button data-act="offer-no">${t('decline')} (${Math.max(0, Math.ceil((o.until - g.tick) / 10))})</button></div>`);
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
    if (kind === 'dead') { title = t('elim_t'); desc = t('elim_d', { x: p ? p.name : t('disaster'), t: time }); }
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
