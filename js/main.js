'use strict';
// Game controller: the loop, input, saving.
(function (UG) {
  const KEY = 'uzaygenci.save.v3', DAY_SEC = 2; // one day lasts two seconds, so a month takes a minute at 1x
  const UI = UG.UI;
  const G = UG.Game = {
    world: null, renderer: null, sim: null, speed: 1, last: 0, lastSpeed: 1, acc: 0, uiT: 0, menuOpen: false,
    drag: null, mouse: { x: -1, y: -1, map: false }, keys: new Set(),

    init() {
      this.world = new UG.World(1337);
      UG.buildRegions(this.world);
      this.renderer = new UG.Renderer(document.getElementById('game'), this.world);
      if (UG.store.get('uzaygenci.clouds') === '0') this.renderer.clouds = false;
      UI.init(this);
      this.bind();
      UI.show('scr-main');
      addEventListener('resize', () => this.renderer.resize());
      requestAnimationFrame(ts => { this.last = ts; this.loop(ts); });
    },

    // ---------- lifecycle ----------
    attach(sim, speed) {
      this.sim = sim; this.acc = 0; this.menuOpen = false;
      this.speed = speed; this.lastSpeed = 1;
      sim.on((type, d) => {
        if (type === 'toast') UI.toast(UG.t(d.key, d.p), d.bad);
        else if (type === 'breaking') UI.showBreaking(d);
        else if (type === 'paper') UI.showPaper(d);
        else if (type === 'event') UI.drawEvent();
        else if (type === 'month') this.save();
        else if (type === 'over') { UG.store.del(KEY); UI.showOver(d); }
      });
      const R = this.renderer;
      R.setSim(sim); R.autoRotate = false; R.focusPower = 0; R.selState = 0;
      R.centerOn(UG.STATES[UG.CAPITAL[sim.human]].cell, 1.5);
      UI.enter();
    },
    newGame(power) {
      const sim = new UG.Sim({ seed: (Math.random() * 2147483647) | 0, power });
      this.attach(sim, 1);
      UI.showBreaking(sim.news[0]);
    },
    toMenu() {
      if (this.sim && this.sim.phase === 'play') this.save();
      this.sim = null; this.menuOpen = false;
      const R = this.renderer;
      R.setSim(null); R.autoRotate = true; R.focusPower = 0; R.selState = 0; R.hoverState = 0; R.zoom = 1; R.projDirty = true;
      UI.show('scr-main'); UI.relabel();
    },
    pauseMenu(on) { if (!this.sim || this.sim.phase !== 'play') return; this.menuOpen = on; UI.show(on ? 'scr-pause' : null); },
    setSpeed(s) { if (s === 0 && this.speed) this.lastSpeed = this.speed; this.speed = s; },

    // ---------- saving ----------
    hasSave() { return !!UG.store.get(KEY); },
    pack() { return JSON.stringify({ game: 'uzaygenci', v: 3, at: Date.now(), sim: this.sim.toSave() }); },
    save() { return !!this.sim && UG.store.set(KEY, this.pack()); },
    unpack(text) {
      let o;
      try { o = JSON.parse(text); } catch (e) { o = null; }
      if (!o || o.game !== 'uzaygenci') { UI.toast(UG.t('loadBad'), true); return; }
      if (o.v !== 3) { UI.toast(UG.t('loadOld'), true); return; }
      this.attach(new UG.Sim({ save: o.sim }), 0);
    },
    load() { const s = UG.store.get(KEY); if (s) this.unpack(s); },
    exportFile() {
      const a = document.createElement('a'), d = this.sim;
      a.href = URL.createObjectURL(new Blob([this.pack()], { type: 'application/json' }));
      a.download = `uzay-genci-${2030 + Math.floor(d.month / 12)}-${String(d.month % 12 + 1).padStart(2, '0')}.json`;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    },
    openFile(f) { const r = new FileReader(); r.onload = () => this.unpack(r.result); r.readAsText(f); },

    // ---------- input ----------
    bind() {
      const R = this.renderer, cv = R.cv;
      cv.addEventListener('contextmenu', e => e.preventDefault());
      cv.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false }; });
      addEventListener('pointermove', e => {
        this.mouse = { x: e.clientX, y: e.clientY, map: e.target === cv };
        const d = this.drag;
        if (!d) return;
        if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) d.moved = true;
        if (d.moved) { R.rotateBy(e.clientX - d.lx, e.clientY - d.ly); R.autoRotate = false; }
        d.lx = e.clientX; d.ly = e.clientY;
      });
      addEventListener('pointerup', e => {
        const d = this.drag; this.drag = null;
        if (!d || d.moved || e.target !== cv) return;
        const c = R.screenToCell(e.clientX, e.clientY), s = c >= 0 ? this.world.stateOf[c] : 0;
        if (UI.screen === 'scr-pick') { if (s) UI.choose(UG.STATES[s].power); } else if (this.sim && !this.menuOpen) { UI.selectState(s); UI.update(); }
      });
      cv.addEventListener('wheel', e => { e.preventDefault(); R.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
      addEventListener('keydown', e => {
        const k = e.code;
        if (k.startsWith('Arrow')) { this.keys.add(k); e.preventDefault(); return; }
        if (k === 'Escape') {
          if (UI.screen === 'scr-pick') this.toMenu();
          else if (this.menuOpen) this.pauseMenu(false);
          else if (UI.panel) UI.openPanel(null);
          else if (UI.state) UI.selectState(0);
          else this.pauseMenu(true);
          return;
        }
        if (!this.sim || this.menuOpen || this.sim.phase !== 'play') return;
        const list = [0, 1, 2, 4, 8], tab = { Digit1: 'country', Digit2: 'market', Digit3: 'deals', Digit4: 'news' }[k];
        if (tab) UI.openPanel(tab);
        else if (k === 'Space') { e.preventDefault(); this.setSpeed(this.speed ? 0 : this.lastSpeed); }
        else if (k === 'Equal' || k === 'NumpadAdd') this.setSpeed(list[Math.min(4, list.indexOf(this.speed) + 1)]);
        else if (k === 'Minus' || k === 'NumpadSubtract') this.setSpeed(list[Math.max(0, list.indexOf(this.speed) - 1)]);
        else if (k === 'KeyC') R.centerOn(UG.STATES[UG.CAPITAL[this.sim.human]].cell, 1.5);
        UI.update();
      });
      addEventListener('keyup', e => this.keys.delete(e.code));
      addEventListener('blur', () => { this.keys.clear(); this.drag = null; });
    },

    // ---------- loop ----------
    loop(ts) {
      const dt = Math.min(0.25, (ts - this.last) / 1000);
      this.last = ts;
      const R = this.renderer, sim = this.sim;
      if (this.keys.size) {
        const v = 420 * dt, on = k => (this.keys.has(k) ? v : 0);
        R.rotateBy(on('ArrowLeft') - on('ArrowRight'), on('ArrowUp') - on('ArrowDown'));
      }
      const run = sim && !this.menuOpen && sim.phase === 'play' && !sim.events.length ? this.speed : 0;
      if (run) {
        this.acc += dt * run / DAY_SEC;
        while (this.acc >= 1 && sim.phase === 'play' && !sim.events.length) { sim.tick(); this.acc -= 1; }
        if (sim.events.length) this.acc = 0;
      }
      if (sim) R.clock = sim.day + this.acc; else R.clock += dt * 0.5;
      const c = this.mouse.map && !this.drag && UI.screen !== 'scr-main' && !this.menuOpen ? R.screenToCell(this.mouse.x, this.mouse.y) : -1;
      R.hoverState = c >= 0 ? this.world.stateOf[c] : 0;
      UI.hover(c, this.mouse.x, this.mouse.y);
      R.frame(ts, dt);
      this.uiT += dt;
      if (this.uiT > 0.25) { this.uiT = 0; UI.update(); }
      requestAnimationFrame(x => this.loop(x));
    }
  };
  addEventListener('load', () => G.init());
})(window.UG);
