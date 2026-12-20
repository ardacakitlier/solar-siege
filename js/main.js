'use strict';
// Game controller: the loop, input and screen flow.
(function (UG) {
  const $ = id => document.getElementById(id);
  const UI = UG.UI, t = UG.t;
  const app = UG.app = {
    game: null, ren: null, mode: 'menu', pct: 0.25, paused: false, modal: null,
    opts: { difficulty: UG.store.get('solarsiege.diff') || 'standard', name: UG.store.get('solarsiege.name') || '', free: UG.store.get('solarsiege.free') === '1' },
    speed: 1, card: null, cardSure: false,
    deployAt: 0, contactsW: null, rim: 0, infoId: 0, boardOpen: false, ringTile: -1, mouse: null, wasProt: false, tool: null, slotHover: null
  };
  if (!UG.DIFF[app.opts.difficulty]) app.opts.difficulty = 'standard';
  let sys = null;
  const show = (id, on) => $(id).classList.toggle('hidden', !on);

  async function boot() {
    try { await UG.loadArt(); } catch (e) { $('loading').textContent = e.message; return; }
    app.ren = new UG.Renderer($('view'));
    UI.init(app);
    sys = UG.buildSystem(1234);
    $('loading').remove();
    toMenu();
    requestAnimationFrame(frame);
  }

  function toMenu() {
    app.mode = 'menu';
    app.paused = false;
    app.game = new UG.Game({ system: sys, difficulty: 'standard', seed: 99 });
    app.ren.setGame(app.game);
    app.ren.labels = false;
    app.ren.marker = -1;
    app.ren.hover = -1;
    app.ren.fitAll();
    UI.modal(null); UI.closeRing(); UI.banner(null); UI.bigtext(null); UI.hideTip();
    show('hud', false); show('menu', true); show('shade', true);
    UG.Snd.music('menu');
    UI.menu();
  }

  function startMatch() {
    const inp = $('pname');
    if (inp) app.opts.name = inp.value.trim().slice(0, 18);
    UG.store.set('solarsiege.name', app.opts.name);
    UG.store.set('solarsiege.diff', app.opts.difficulty);
    UG.store.set('solarsiege.free', app.opts.free ? '1' : '0');
    app.game = new UG.Game({ system: sys, difficulty: app.opts.difficulty, free: app.opts.free, seed: (Date.now() % 1000000007) | 0 });
    app.ren.setGame(app.game);
    app.ren.labels = true;
    app.ren.marker = -1;
    app.ren.fitAll();
    Object.assign(app, { mode: 'game', deployAt: 0, pct: 0.25, paused: false, infoId: 0, boardOpen: false, contactsW: null, rim: 0, wasProt: false, slotHover: null, speed: 1, card: null });
    show('free', false); show('bcard', false);
    setTool(null);
    app.ren.selected.clear();
    UI.reset();
    UI.modal(null); UI.closeRing(); UI.bigtext(null);
    show('menu', false); show('shade', false); show('hud', false);
    UG.Snd.music('match');
    UI.banner(`<div><b>${t('choose_t')}</b><small>${t('choose_d')}</small></div>`);
  }

  function begin() {
    const g = app.game;
    g.start();
    if (g.free) g.giveWorld(g.sys.worldOf[app.ren.marker]);
    app.deployAt = 0;
    app.ren.marker = -1;
    app.wasProt = !g.free;
    UI.banner(null);
    show('hud', true);
    UI.hud();
    UI.bigtext(t(g.free ? 'fr_t' : 'war_t'), t(g.free ? 'm_free_d' : 'war_d'), g.free ? 4200 : 2600);
    scan();
  }

  function scan() {
    const g = app.game, h = g.players[g.human];
    if (!h || !h.alive) { app.contactsW = null; app.rim = app.port = 0; return; }
    const c = g.contacts(h.id, true);
    app.contactsW = c.mw;
    app.rim = c.rim;
    app.port = c.rim || g.baseOf(h, 1); // dropships can start from here
  }

  // ---------- the loop ----------
  let last = performance.now(), acc = 0, hudT = 0;
  function frame(now) {
    requestAnimationFrame(frame); // asked for first, so one bad frame can never stop the game
    const dt = Math.min(250, now - last);
    last = now;
    const g = app.game;
    if (app.mode === 'game') {
      if (g.phase === 'spawn' && app.deployAt) {
        const left = Math.ceil((app.deployAt - now) / 1000);
        if (left <= 0) begin();
        else UI.banner(`<div class="count">${left}</div><div><b>${t('deploy_t', { n: left })}</b><small>${t('deploy_d')}</small></div>`);
      }
      if (g.phase === 'play' && !app.paused && app.modal !== 'pause' && app.modal !== 'help') {
        acc += dt * app.speed;
        let n = 0;
        while (acc >= 100 && n < 6 * app.speed) {
          app.ren.keep();
          g.step();
          acc -= 100;
          n++;
          if (g.tick % 5 === 0) scan();
        }
        if (n >= 6 * app.speed) acc = 0;
        if (app.wasProt && !g.protectedNow()) { app.wasProt = false; UI.toast(t('e_protect_over'), 'bad'); }
      }
      if (g.events.length) {
        const evs = g.events.splice(0);
        for (const e of evs) UI.event(e);
      }
      app.ren.alpha = g.phase === 'play' ? Math.min(1, acc / 100) : 1;
      const rode = app.ren.follow(g);
      if (rode) {
        if (down) { down.cx += rode[0]; down.cy += rode[1]; }
        // the ground moved under the pointer, so aim again
        if (app.mouse) { const o = app.tool; [app.ren.hoverX, app.ren.hoverY] = app.ren.toSpace(app.mouse[0], app.mouse[1]); if (o) { o.x = app.ren.hoverX; o.y = app.ren.hoverY; } }
        if (app.tool && app.tool.at) { const o = app.tool; if (o.lock >= 0) o.at = UG.tileXY(g.sys, o.lock); else { const f = g.flow(...o.at); o.at = [o.at[0] + f[0], o.at[1] + f[1]]; } }
      }
      if (!down) app.ren.stepCam(dt);
      if (app.card) UI.placeCard();
      if (g.phase !== 'spawn') UG.Snd.scan(g, app.ren);
      if (g.phase === 'play') UG.Snd.music(g.fighting() ? 'war' : 'match');
      if (now - hudT > 200 && g.phase !== 'spawn') {
        hudT = now;
        UI.hud();
        if (app.slotHover) UI.slotTip();
        else if (app.mouse) hover(false);
      }
    } else if (app.mode === 'menu') {
      const c = app.ren.cam, wide = cv.width > 900;
      c.z = Math.min(cv.width, cv.height * 1.5) / 1250;
      c.x = (wide ? -cv.width * 0.17 / c.z : 0) + 60 + Math.sin(now / 24000) * 120;
      c.y = 130 + Math.cos(now / 19000) * 90;
    }
    if (app.mode !== 'game') app.ren.alpha = 1;
    app.ren.flush();
    app.ren.draw(now);
  }

  // ---------- input ----------
  const cv = $('view');
  let down = null, flick = null;
  function hover(move) {
    if (!app.mouse || app.mode !== 'game') return;
    const tt = app.ren.tileAt(app.mouse[0], app.mouse[1]);
    app.ren.hover = tt;
    [app.ren.hoverX, app.ren.hoverY] = app.ren.toSpace(app.mouse[0], app.mouse[1]);
    const o = app.tool;
    if (o) {
      o.x = app.ren.hoverX; o.y = app.ren.hoverY;
      if (o.type === 'build') o.plan = app.game.plan(app.game.players[app.game.human], o.key, tt);
      if (move) UI.toolBanner();
    }
    if (down && down.moved) { UI.hideTip(); return; }
    UI.tip(tt, app.mouse[0], app.mouse[1]);
  }
  cv.addEventListener('pointerdown', e => {
    UI.closeRing();
    if (e.button !== 0) return;
    app.ren.stopCam();
    flick = null;
    down = { x: e.clientX, y: e.clientY, moved: false, cx: app.ren.cam.x, cy: app.ren.cam.y };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    app.mouse = [e.clientX, e.clientY];
    if (down && app.mode === 'game') {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && dx * dx + dy * dy > 30) down.moved = true;
      if (down.moved) {
        const c = app.ren.cam;
        const nx = down.cx - dx / c.z, ny = down.cy - dy / c.z, tm = performance.now();
        // remember the speed of the hand, so the map coasts a little after letting go
        if (flick) { const q = Math.max(1, tm - flick.t), k = Math.min(1, q / 50); flick.vx += ((nx - c.x) / q - flick.vx) * k; flick.vy += ((ny - c.y) / q - flick.vy) * k; flick.t = tm; } else flick = { vx: 0, vy: 0, t: tm };
        c.x = nx;
        c.y = ny;
        app.ren.clampCam();
      }
    }
    hover(true);
  });
  cv.addEventListener('pointerup', e => {
    if (down && down.moved && flick && performance.now() - flick.t < 60) app.ren.vel = [flick.vx, flick.vy];
    if (down && !down.moved && e.button === 0) click(e.clientX, e.clientY, e.shiftKey);
    down = null;
  });
  cv.addEventListener('pointerleave', () => { app.mouse = null; app.ren.hover = -1; UI.hideTip(); });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    if (app.mode !== 'game') return;
    app.ren.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
    hover(true);
  }, { passive: false });
  cv.addEventListener('contextmenu', e => {
    e.preventDefault();
    const g = app.game;
    if (app.mode !== 'game' || g.phase !== 'play' || app.modal) return;
    if (app.tool) { setTool(null); return; }
    const tt = app.ren.tileAt(e.clientX, e.clientY), sel = app.ren.selected, mine = g.fleetOf(g.human);
    if (sel.size || (tt < 0 && mine.length)) { orderShips(sel.size ? [...sel] : mine.map(q => q.id), e.clientX, e.clientY); return; }
    if (tt >= 0) UI.ring(tt, e.clientX, e.clientY);
  });

  function click(x, y, shift) {
    const g = app.game;
    if (app.mode !== 'game' || app.modal) return;
    const tt = app.ren.tileAt(x, y);
    if (g.phase === 'spawn') {
      if (tt >= 0 && g.deploy(tt, app.opts.name || t('default_name'))) {
        app.ren.marker = tt;
        app.deployAt = performance.now() + 3000;
        UG.Snd.play('build');
        const w = g.sys.worlds[g.sys.worldOf[tt]];
        if (app.ren.cam.z * w.r < Math.min(cv.width, cv.height) * 0.25) app.ren.focusWorld(w, 0.8);
        hover(true);
      }
      return;
    }
    if (g.phase !== 'play') return;
    if (app.tool) { useTool(tt, x, y, shift); return; }
    const hit = shipAt(x, y), sel = app.ren.selected;
    if (hit) { if (sel.has(hit.id)) sel.delete(hit.id); else sel.add(hit.id); UI.hud(); return; }
    if (sel.size) { orderShips([...sel], x, y); return; }
    // a click on one of your own buildings opens its card
    const [cx, cy] = app.ren.toSpace(x, y), reach = Math.max(3.5, 16 / app.ren.cam.z);
    let b = null, bd = reach;
    for (const s of g.players[g.human].own) { const d = Math.hypot(s.x - cx, s.y - cy); if (d < bd) { bd = d; b = s; } }
    const own = !b && g.baseOf(g.players[g.human]);
    if (own && Math.hypot(own.x - cx, own.y - cy) < Math.max(16, 22 / app.ren.cam.z)) b = own;
    if (b) { UG.Snd.play('click'); UI.openCard(b); return; }
    UI.closeCard();
    if (tt >= 0) act(tt, 'auto');
  }

  // ---------- tools: building, buying ships, aiming missiles ----------
  function setTool(key) {
    if (!key || (app.tool && app.tool.key === key)) app.tool = null;
    else app.tool = { type: UI.toolType(key), key, lock: -1, x: null, y: null, plan: null };
    if (app.ren) { app.ren.tool = app.tool; if (app.tool) { app.ren.selected.clear(); UI.closeCard(); } }
    if (app.mode === 'game' && app.game.phase === 'play') { UI.hideTip(); UI.hud(); }
  }
  function pickTool(key) {
    const g = app.game, h = g.players[g.human];
    if (app.mode !== 'game' || g.phase !== 'play' || !h || !h.alive || app.modal) return;
    const why = UI.blocked(key);
    if (why && !(app.tool && app.tool.key === key)) { UG.Snd.play('error'); UI.toast(t('s_' + key) + ': ' + t('w_' + why), 'info'); return; }
    // the base in the making: show it and its card
    const own = key === 'base' && g.baseOf(h);
    if (own && own.level < 5) { UG.Snd.play('click'); setTool(null); app.ren.glideTo(own.x, own.y, Math.max(app.ren.cam.z, 1.6)); UI.openCard(own); return; }
    if (key === 'reinforce') { if (typeof g.reinforce(h.id) === 'object') UG.Snd.play('attack'); UI.hud(); return; }
    UG.Snd.play(app.tool && app.tool.key === key ? 'cancel' : 'tool');
    setTool(key);
    // the sphere goes around the sun, so bring the sun into view
    if (app.tool && app.tool.type === 'sun') app.ren.glideTo(0, 0, Math.min(cv.width, cv.height) / 620);
  }
  function useTool(tt, x, y, shift) {
    const g = app.game, o = app.tool, [sx, sy] = app.ren.toSpace(x, y);
    let r;
    if (o.type === 'build') r = g.build(g.human, o.key, tt);
    else if (o.type === 'ship') {
      r = g.buyShip(g.human, o.key, sx, sy);
      if (typeof r === 'object') { app.ren.ping = { x: sx, y: sy, at: performance.now() }; UI.toast(t('e_bought', { s: t('s_' + o.key) }), 'good'); }
    } else if (o.type === 'gun') { if (tt < 0) return; r = g.fireLaser(g.human, o.key, tt); }
    else if (o.type === 'orbit') { if (tt < 0) return; r = g.buildSpace(g.human, 'orbital', g.sys.worldOf[tt]); }
    else if (o.type === 'claim') { if (tt < 0) return; const w = g.sys.worldOf[tt]; g.giveWorld(w); scan(); UI.toast(t('fr_got', { w: UG.wname(g.sys.worlds[w]) }), 'good'); r = g; }
    else if (o.type === 'spot') r = g.buildBase(g.human, sx, sy);
    else if (o.type === 'sun') { if (Math.hypot(sx, sy) > UG.SUN_R + 60) return; r = g.buildSpace(g.human, 'dyson', 0); }
    else if (o.type === 'doom') {
      if (tt < 0) return;
      const w = g.sys.worldOf[tt];
      if (o.lock !== w) { o.lock = w; UG.Snd.play('tool'); UI.toolBanner(); return; }
      r = g.launchDoom(g.human, w);
    } else {
      // first click aims, the second one on the same spot launches; a black hole may open anywhere
      const hole = o.key === 'blackhole';
      if (tt < 0 && !hole) return;
      if (o.lock === -1 || Math.hypot(o.at[0] - sx, o.at[1] - sy) > Math.max(6, 14 / app.ren.cam.z)) {
        if (tt >= 0 && g.owner[tt] === g.human && !hole) UI.toast(t('w_own_target'), 'info');
        else { o.lock = tt < 0 ? -2 : tt; o.at = tt < 0 ? [sx, sy] : UG.tileXY(g.sys, tt); UG.Snd.play('tool'); UI.toolBanner(); }
        return;
      }
      r = g.launchNuke(g.human, o.key, Math.max(-1, o.lock), o.at);
    }
    if (typeof r === 'string') { UG.Snd.play('error'); UI.toast(t('w_' + r), 'info'); return; }
    if (o.type !== 'nuke' && o.type !== 'gun') UG.Snd.play('build');
    // Shift keeps the tool in hand for another one
    if (shift && !UI.blocked(o.key)) { o.lock = -1; hover(true); UI.hud(); } else setTool(null);
  }
  function shipAt(x, y) {
    const g = app.game;
    let best = null, bd = 15;
    for (const s of g.fleetOf(g.human)) {
      const [sx, sy] = app.ren.toScreen(s.x, s.y), d = Math.hypot(sx - x, sy - y);
      if (d < Math.max(bd, 0) && d < Math.max(15, 13 * app.ren.cam.z * 0.7)) { bd = d; best = s; }
    }
    return best;
  }
  function orderShips(ids, x, y) {
    const g = app.game, [sx, sy] = app.ren.toSpace(x, y), n = g.sendShips(ids, sx, sy);
    if (!n) return;
    app.ren.ping = { x: sx, y: sy, at: performance.now() };
    app.ren.selected.clear();
    UG.Snd.play('tool');
    UI.toast(t('e_sent', { n }), 'good');
    UI.hud();
  }

  // how: 'auto' (attack if we border it on that world, else dropship), 'attack' or 'ship'
  function act(tt, how) {
    const g = app.game, h = g.players[g.human];
    if (!h || !h.alive) return;
    const o = g.owner[tt];
    if (o === g.human) return;
    if (o && g.allied(g.human, o)) { UI.toast(t('your_ally'), 'info'); return; }
    const w = g.sys.worldOf[tt], troops = h.troops * app.pct;
    const borders = app.contactsW && app.contactsW.get(o * 64 + w);
    if (how !== 'ship' && borders) {
      if (!g.launchAttack(g.human, o, troops)) UI.toast(t('e_few'), 'info');
      else { UG.Snd.play(o ? 'attack' : 'expand'); const [px, py] = UG.tileXY(g.sys, tt); app.ren.ping = { x: px, y: py, at: performance.now(), c: o ? '255,110,95' : '130,240,160' }; }
      scan();
      UI.hud();
      return;
    }
    if (how === 'attack') { UI.toast(t('e_noborder'), 'info'); return; }
    const r = g.launchShip(g.human, tt, troops);
    if (typeof r === 'string') UI.toast(t('e_' + r, { n: UG.MAX_SHIPS }), 'info');
    else { const [px, py] = UG.tileXY(g.sys, tt); app.ren.ping = { x: px, y: py, at: performance.now(), c: '255,205,100' }; }
    UI.hud();
  }

  function togglePause() {
    if (app.mode !== 'game' || app.game.phase !== 'play') return;
    app.paused = !app.paused;
    if (app.paused) UI.bigtext(t('paused'));
    else UI.bigtext(null);
    UI.hud();
  }
  // Selects every ship, or none if all were selected.
  function pickShips() {
    const g = app.game, sel = app.ren.selected;
    if (app.mode !== 'game' || !g.human) return;
    const list = g.fleetOf(g.human), all = sel.size === list.length;
    setTool(null);
    sel.clear();
    if (!all) for (const s of list) sel.add(s.id);
    UI.hud();
  }
  function focusHome() {
    const g = app.game, h = g.players[g.human];
    if (!h || !h.alive) return;
    app.ren.focusWorld(g.sys.worlds[g.homeOf(h)], 0.8);
  }

  window.addEventListener('keydown', e => {
    UG.Snd.wake();
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter' && app.mode === 'menu') startMatch(); return; }
    const c = app.ren.cam, step = 0.6 / c.z, push = (vx, vy) => { const v = app.ren.vel || [0, 0]; app.ren.glide = null; app.ren.vel = [vx || v[0], vy || v[1]]; };
    const letter = /^Key([A-Z])$/.exec(e.code), late = letter && UI.LETTERS[letter[1]];
    if (late && app.mode === 'game' && app.game.human && app.game.unlocked(app.game.players[app.game.human], late)) { pickTool(late); return; }
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (digit && app.mode === 'game') { pickTool(UI.KEYS[(+digit[1] + 9) % 10]); return; }
    switch (e.code) {
      case 'Space': e.preventDefault(); togglePause(); break;
      case 'Escape':
        if (app.tool) setTool(null);
        else if (app.card) UI.closeCard();
        else if (app.ren.selected.size) { app.ren.selected.clear(); UI.hud(); }
        else if (!$('ring').classList.contains('hidden')) UI.closeRing();
        else if (app.modal && app.modal !== 'over') UI.modal(null);
        else if (app.mode === 'game' && !app.modal) UI.pauseMenu();
        break;
      case 'KeyH': focusHome(); break;
      case 'KeyF': pickShips(); break;
      case 'Equal': case 'NumpadAdd': app.ren.zoomAt(cv.width / 2, cv.height / 2, 1.25); break;
      case 'Minus': case 'NumpadSubtract': app.ren.zoomAt(cv.width / 2, cv.height / 2, 0.8); break;
      case 'KeyW': case 'ArrowUp': push(0, -step); break;
      case 'KeyS': case 'ArrowDown': push(0, step); break;
      case 'KeyA': case 'ArrowLeft': push(-step, 0); break;
      case 'KeyD': case 'ArrowRight': push(step, 0); break;
    }
    app.ren.clampCam();
  });
  window.addEventListener('resize', () => app.ren.resize());

  // The bar's buttons explain themselves while the mouse is over them.
  document.addEventListener('pointermove', e => {
    const el = e.target.closest && e.target.closest('[data-slot]'), k = el ? el.dataset.slot : null;
    if (k === app.slotHover) return;
    app.slotHover = k;
    if (k) UI.slotTip(); else UI.hideTip();
  });

  // Buttons anywhere in the page.
  document.addEventListener('pointerdown', e => {
    UG.Snd.wake();
    const el = e.target.closest('[data-act]');
    if (!el) return;
    if (el.dataset.act !== 'tool' && el.dataset.act !== 'noop') UG.Snd.play('click');
    const act0 = el.dataset.act, v = el.dataset.v, id = +el.dataset.id;
    const g = app.game;
    switch (act0) {
      case 'diff': case 'mode': { const inp = $('pname'); if (inp) app.opts.name = inp.value; if (act0 === 'diff') app.opts.difficulty = v; else app.opts.free = !!v; UI.menu(); break; }
      case 'card-close': UI.closeCard(); break;
      case 'card-up': {
        const s = app.card, h = g.players[g.human], why = g.canRaise(s), r = why || (s.key === 'base' ? g.raiseBase(h.id) : g.build(h.id, s.key, s.t));
        if (typeof r === 'string') { UG.Snd.play('error'); UI.toast(t('w_' + r), 'info'); } else UG.Snd.play('build');
        app.cardSure = false; UI.hud(); break;
      }
      case 'card-del': if (!app.cardSure) { app.cardSure = true; UI.card(); } else { const s = app.card; UI.closeCard(); app.ren.burst(s.x, s.y, 26, { v: 0.03, life: 900, s: 1.4, c: ['#8d8272', '#5a5660', '#c9ccd8'], drag: 0.003 }); g.remove(g.human, s); UG.Snd.play('boom'); UI.hud(); } break;
      case 'fr-claim': setTool(app.tool && app.tool.type === 'claim' ? null : 'claim'); break;
      case 'fr-calm': g.calm = !g.calm; if (!g.calm) g.protectEnd = 0; UI.hud(); break;
      case 'fr-dis': g.callDisaster(v); UI.hud(); break;
      case 'fr-speed': app.speed = +v; UI.hud(); break;
      case 'start': startMatch(); break;
      case 'help': UI.help(); break;
      case 'lang':
        UG.setLang(UG.lang === 'tr' ? 'en' : 'tr');
        UI.reset();
        if (app.mode === 'menu') { const inp = $('pname'); if (inp) app.opts.name = inp.value; UI.menu(); }
        else UI.hud();
        break;
      case 'pause': togglePause(); break;
      case 'sfx': case 'music': UG.Snd.toggle(act0); if (app.mode === 'menu') { const inp = $('pname'); if (inp) app.opts.name = inp.value; UI.menu(); } else UI.hud(); break;
      case 'pause-menu': if (app.mode === 'game') UI.pauseMenu(); break;
      case 'modal-close': UI.modal(null); break;
      case 'again': startMatch(); break;
      case 'watch': UI.modal(null); break;
      case 'title': toMenu(); break;
      case 'pct': app.pct = +v; UI.hud(); break;
      case 'board': app.boardOpen = !app.boardOpen; UI.hud(); break;
      case 'retreat': g.retreat(id); UI.hud(); break;
      case 'tool': pickTool(v); break;
      case 'ships-all': pickShips(); break;
      case 'ship-pick': { const sel = app.ren.selected; setTool(null); if (sel.has(id)) sel.delete(id); else sel.add(id); UI.hud(); break; }
      case 'offer-yes': g.answer(true); UI.hud(); break;
      case 'offer-no': g.answer(false); UI.hud(); break;
      case 'ring-fleet': { UI.closeRing(); const [x, y] = app.ren.toScreen(...UG.tileXY(g.sys, app.ringTile)); orderShips(g.fleetOf(g.human).map(q => q.id), x, y); break; }
      case 'ring-ally': {
        UI.closeRing();
        const o = g.owner[app.ringTile], q = g.players[o];
        if (!q) break;
        if (g.allied(g.human, o)) g.breakAlly(g.human, o);
        else { const r = g.propose(o); if (r !== 'yes') UI.toast(t('e_' + r, { x: q.name }), 'info'); }
        UI.hud();
        break;
      }
      case 'showp': { const p = g.players[id]; if (p && p.alive) app.ren.focusWorld(g.sys.worlds[g.homeOf(p)], 0.8); break; }
      case 'info-close': app.infoId = 0; UI.hud(); break;
      case 'ring-attack': UI.closeRing(); act(app.ringTile, 'attack'); break;
      case 'ring-ship': UI.closeRing(); act(app.ringTile, 'ship'); break;
      case 'ring-focus': UI.closeRing(); app.ren.focusWorld(g.sys.worlds[g.sys.worldOf[app.ringTile]], 0.8); break;
      case 'ring-info': UI.closeRing(); app.infoId = g.owner[app.ringTile]; UI.hud(); break;
      case 'ring-close': UI.closeRing(); break;
      default: return;
    }
    e.preventDefault();
  });

  boot();
})(window.UG);
