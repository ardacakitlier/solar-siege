'use strict';
// Game controller: the loop, input and screen flow.
(function (UG) {
  const $ = id => document.getElementById(id);
  const UI = UG.UI, t = UG.t;
  const app = UG.app = {
    game: null, ren: null, mode: 'menu', pct: 0.25, paused: false, modal: null,
    opts: { difficulty: UG.store.get('solarsiege.diff') || 'standard', name: UG.store.get('solarsiege.name') || '' },
    deployAt: 0, contactsW: null, rim: 0, infoId: 0, boardOpen: false, ringTile: -1, mouse: null, wasProt: false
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
    UI.menu();
  }

  function startMatch() {
    const inp = $('pname');
    if (inp) app.opts.name = inp.value.trim().slice(0, 18);
    UG.store.set('solarsiege.name', app.opts.name);
    UG.store.set('solarsiege.diff', app.opts.difficulty);
    app.game = new UG.Game({ system: sys, difficulty: app.opts.difficulty, seed: (Date.now() % 1000000007) | 0 });
    app.ren.setGame(app.game);
    app.ren.labels = true;
    app.ren.marker = -1;
    app.ren.fitAll();
    Object.assign(app, { mode: 'game', deployAt: 0, pct: 0.25, paused: false, infoId: 0, boardOpen: false, contactsW: null, rim: 0, wasProt: false });
    UI.reset();
    UI.modal(null); UI.closeRing(); UI.bigtext(null);
    show('menu', false); show('shade', false); show('hud', false);
    UI.banner(`<div><b>${t('choose_t')}</b><small>${t('choose_d')}</small></div>`);
  }

  function begin() {
    const g = app.game;
    g.start();
    app.deployAt = 0;
    app.ren.marker = -1;
    app.wasProt = true;
    UI.banner(null);
    show('hud', true);
    UI.hud();
    UI.bigtext(t('war_t'), t('war_d'), 2600);
    scan();
  }

  function scan() {
    const g = app.game, h = g.players[g.human];
    if (!h || !h.alive) { app.contactsW = null; app.rim = 0; return; }
    const c = g.contacts(h.id, true);
    app.contactsW = c.mw;
    app.rim = c.rim;
  }

  // ---------- the loop ----------
  let last = performance.now(), acc = 0, hudT = 0;
  function frame(now) {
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
        acc += dt;
        let n = 0;
        while (acc >= 100 && n < 6) {
          g.step();
          acc -= 100;
          n++;
          if (g.tick % 5 === 0) scan();
        }
        if (n === 6) acc = 0;
        if (app.wasProt && !g.protectedNow()) { app.wasProt = false; UI.toast(t('e_protect_over'), 'bad'); }
      }
      if (g.events.length) {
        const evs = g.events.splice(0);
        for (const e of evs) UI.event(e);
      }
      if (now - hudT > 200 && g.phase !== 'spawn') {
        hudT = now;
        UI.hud();
        if (app.mouse) hover(false);
      }
    } else if (app.mode === 'menu') {
      const c = app.ren.cam, wide = cv.width > 900;
      c.z = Math.min(cv.width, cv.height * 1.5) / 1250;
      c.x = (wide ? -cv.width * 0.17 / c.z : 0) + 60 + Math.sin(now / 24000) * 120;
      c.y = 130 + Math.cos(now / 19000) * 90;
    }
    app.ren.flush();
    app.ren.draw(now);
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  const cv = $('view');
  let down = null;
  function hover(move) {
    if (!app.mouse || app.mode !== 'game') return;
    const tt = app.ren.tileAt(app.mouse[0], app.mouse[1]);
    app.ren.hover = tt;
    if (down && down.moved) { UI.hideTip(); return; }
    UI.tip(tt, app.mouse[0], app.mouse[1]);
  }
  cv.addEventListener('pointerdown', e => {
    UI.closeRing();
    if (e.button !== 0) return;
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
        c.x = down.cx - dx / c.z;
        c.y = down.cy - dy / c.z;
        app.ren.clampCam();
      }
    }
    hover(true);
  });
  cv.addEventListener('pointerup', e => {
    if (down && !down.moved && e.button === 0) click(e.clientX, e.clientY);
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
    const tt = app.ren.tileAt(e.clientX, e.clientY);
    if (tt >= 0) UI.ring(tt, e.clientX, e.clientY);
  });

  function click(x, y) {
    const g = app.game;
    if (app.mode !== 'game' || app.modal) return;
    const tt = app.ren.tileAt(x, y);
    if (g.phase === 'spawn') {
      if (tt >= 0 && g.deploy(tt, app.opts.name || t('default_name'))) {
        app.ren.marker = tt;
        app.deployAt = performance.now() + 3000;
        const w = g.sys.worlds[g.sys.worldOf[tt]];
        if (app.ren.cam.z * w.r < Math.min(cv.width, cv.height) * 0.25) app.ren.focusWorld(w, 0.8);
        hover(true);
      }
      return;
    }
    if (tt >= 0 && g.phase === 'play') act(tt, 'auto');
  }

  // how: 'auto' (attack if we border it on that world, else dropship), 'attack' or 'ship'
  function act(tt, how) {
    const g = app.game, h = g.players[g.human];
    if (!h || !h.alive) return;
    const o = g.owner[tt];
    if (o === g.human) return;
    const w = g.sys.worldOf[tt], troops = h.troops * app.pct;
    const borders = app.contactsW && app.contactsW.get(o * 64 + w);
    if (how !== 'ship' && borders) {
      if (!g.launchAttack(g.human, o, troops)) UI.toast(t('e_few'), 'info');
      scan();
      UI.hud();
      return;
    }
    if (how === 'attack') { UI.toast(t('e_noborder'), 'info'); return; }
    const r = g.launchShip(g.human, tt, troops);
    if (typeof r === 'string') UI.toast(t('e_' + r, { n: UG.MAX_SHIPS }), 'info');
    UI.hud();
  }

  function togglePause() {
    if (app.mode !== 'game' || app.game.phase !== 'play') return;
    app.paused = !app.paused;
    if (app.paused) UI.bigtext(t('paused'));
    else UI.bigtext(null);
    UI.hud();
  }
  function focusHome() {
    const g = app.game, h = g.players[g.human];
    if (!h || !h.alive) return;
    app.ren.focusWorld(g.sys.worlds[g.homeOf(h)], 0.8);
  }

  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter' && app.mode === 'menu') startMatch(); return; }
    const c = app.ren.cam, step = 90 / c.z;
    switch (e.code) {
      case 'Space': e.preventDefault(); togglePause(); break;
      case 'Escape':
        if (!$('ring').classList.contains('hidden')) UI.closeRing();
        else if (app.modal && app.modal !== 'over') UI.modal(null);
        else if (app.mode === 'game' && !app.modal) UI.pauseMenu();
        break;
      case 'KeyH': focusHome(); break;
      case 'Equal': case 'NumpadAdd': app.ren.zoomAt(cv.width / 2, cv.height / 2, 1.25); break;
      case 'Minus': case 'NumpadSubtract': app.ren.zoomAt(cv.width / 2, cv.height / 2, 0.8); break;
      case 'KeyW': case 'ArrowUp': c.y -= step; break;
      case 'KeyS': case 'ArrowDown': c.y += step; break;
      case 'KeyA': case 'ArrowLeft': c.x -= step; break;
      case 'KeyD': case 'ArrowRight': c.x += step; break;
    }
    app.ren.clampCam();
  });
  window.addEventListener('resize', () => app.ren.resize());

  // Buttons anywhere in the page.
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act0 = el.dataset.act, v = el.dataset.v, id = +el.dataset.id;
    const g = app.game;
    switch (act0) {
      case 'diff': app.opts.difficulty = v; UI.menu(); break;
      case 'start': startMatch(); break;
      case 'help': UI.help(); break;
      case 'lang':
        UG.setLang(UG.lang === 'tr' ? 'en' : 'tr');
        UI.reset();
        if (app.mode === 'menu') { const inp = $('pname'); if (inp) app.opts.name = inp.value; UI.menu(); }
        else UI.hud();
        break;
      case 'pause': togglePause(); break;
      case 'pause-menu': if (app.mode === 'game') UI.pauseMenu(); break;
      case 'modal-close': UI.modal(null); break;
      case 'again': startMatch(); break;
      case 'watch': UI.modal(null); break;
      case 'title': toMenu(); break;
      case 'pct': app.pct = +v; UI.hud(); break;
      case 'board': app.boardOpen = !app.boardOpen; UI.hud(); break;
      case 'retreat': g.retreat(id); UI.hud(); break;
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
