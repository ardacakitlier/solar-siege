'use strict';
// Game controller: owns the loop, input and the link between UI, simulation and renderer.
(function (UG) {
  const WORLD_SEED = 1337;
  const AUTOSAVE_SEC = 60;
  const UI = () => UG.UI;
  const ACTION_MODES = { missile: 1, bomb: 1, para: 1 };

  const G = UG.Game = {
    world: null, renderer: null, sim: null,
    speed: 1, lastSpeed: 1, ratioIdx: 2, sendAbs: null, mode: null,
    acc: 0, last: 0, uiT: 0, autosaveT: 0,
    drag: null, mouse: { x: -1, y: -1 }, keys: new Set(),
    inGame: false, pausedMenu: false, endShown: false,

    init() {
      this.world = new UG.World(WORLD_SEED);
      this.renderer = new UG.Renderer(document.getElementById('game'), this.world);
      const clouds = UG.store.get('uzaygenci.clouds');
      if (clouds === '0') this.renderer.clouds = false;
      UI().init(this);
      this.bindInput();
      window.addEventListener('resize', () => this.renderer.resize());
      requestAnimationFrame(ts => { this.last = ts; this.loop(ts); });
    },

    // ---------- game lifecycle ----------
    attachSim(sim) {
      this.sim = sim;
      sim.on((type, d) => {
        if (type === 'feed') UI().feed(d.key, d.params, d.kind);
        else if (type === 'end') this.onEnd(d);
      });
      this.renderer.setSim(sim);
      this.renderer.autoRotate = false;
      this.mode = null;
      this.sendAbs = null;
      this.acc = 0;
      this.autosaveT = 0;
      this.endShown = sim.phase === 'ended';
      this.inGame = true;
      this.pausedMenu = false;
      UI().enterGame();
    },

    newGame(settings) {
      const sim = new UG.Sim(this.world, settings);
      sim.setupNew();
      this.speed = 1;
      this.attachSim(sim);
      this.renderer.zoom = 1;
      this.renderer.lat0 = 25 * Math.PI / 180;
    },

    continueLocal() {
      try {
        const sim = UG.Save.readLocal(this.world);
        if (!sim) { UI().toast(UG.t('noSave')); return; }
        this.loaded(sim);
      } catch (e) {
        console.error(e);
        UI().toast(UG.t(e && e.message === 'old save' ? 'evOldSave' : 'evLoadFailed'));
      }
    },

    importFile(file) {
      UG.Save.readFile(file, this.world, (err, sim) => {
        if (err) { console.error(err); UI().toast(UG.t(err.message === 'old save' ? 'evOldSave' : 'evLoadFailed')); return; }
        this.loaded(sim);
      });
    },

    loaded(sim) {
      this.speed = 0;
      this.lastSpeed = 1;
      this.attachSim(sim);
      const me = sim.players[1];
      const cap = sim.structs.get(me.capitalId);
      this.renderer.centerOn(cap ? cap.cell : me.labelCell, 1.4);
      UI().feed('evLoaded', null, 'good');
    },

    saveLocal() {
      if (!this.sim) return;
      if (UG.Save.writeLocal(this.sim)) UI().feed('evSaved', null, 'good');
    },
    exportFile() { if (this.sim) UG.Save.exportFile(this.sim); },

    toMenu() {
      if (this.sim && this.sim.phase === 'play') UG.Save.writeLocal(this.sim);
      this.sim = null;
      this.inGame = false;
      this.pausedMenu = false;
      this.mode = null;
      this.renderer.setSim(null);
      this.renderer.autoRotate = true;
      this.renderer.zoom = 1;
      this.renderer.preview = null;
      this.renderer.hoverOwner = 0;
      UI().leaveGame();
      UI().show('scr-main');
    },

    openPause() {
      if (!this.inGame) return;
      this.pausedMenu = true;
      this.hoverDirty = true;
      UI().refreshPause();
      UI().show('scr-pause');
    },
    closePause() {
      this.pausedMenu = false;
      UI().hideScreens();
    },

    onEnd(d) {
      if (this.endShown) return;
      this.endShown = true;
      UG.store.del(UG.Save.KEY);
      this.endData = d;
      setTimeout(() => { UI().showEnd(d); this.mouseOnMap = false; this.hoverDirty = true; }, 600);
    },
    continueAfterEnd() {
      UI().hideScreens();
      if (this.speed === 0) this.speed = 1;
    },

    // ---------- amounts ----------
    setRatio(i) { this.ratioIdx = UG.clamp(i, 0, UG.RATIOS.length - 1); this.sendAbs = null; document.getElementById('b-amount').value = ''; UI().update(); },
    setAbs(n) { this.sendAbs = n != null && n > 0 ? n : null; UI().update(); },
    // troops that a left click (or the info panel by default) sends
    sendAmount() {
      const me = this.sim && this.sim.players[1];
      if (!me) return 0;
      if (this.sendAbs != null) return Math.min(this.sendAbs, Math.floor(me.troops));
      return Math.floor(me.troops * UG.RATIOS[this.ratioIdx]);
    },
    // planes that an air order sends: the same share as the troops
    planeCount() {
      const me = this.sim && this.sim.players[1];
      if (!me || me.planes < 1) return 0;
      const share = this.sendAbs != null ? 0.5 : UG.RATIOS[this.ratioIdx];
      return Math.max(1, Math.min(me.planes, Math.round(me.planes * Math.max(share, 0.25))));
    },
    setArmy(v) { if (this.sim) this.sim.setArmy(1, v); UI().update(); },

    // ---------- commands from UI ----------
    setSpeed(s) {
      if (s === 0 && this.speed !== 0) this.lastSpeed = this.speed;
      this.speed = s;
      UI().update();
    },
    togglePause() { this.setSpeed(this.speed === 0 ? (this.lastSpeed || 1) : 0); },
    selectBuild(type) {
      if (!this.sim || this.sim.phase === 'spawn') return;
      const me = this.sim.players[1];
      if (!me.alive) return;
      if (this.mode && this.mode.type === type) { this.cancelMode(); return; }
      if (type === 'missile') {
        if (!me.tech.rocketry) { UI().error('needRocketry'); return; }
        if (!me.silos.length) { UI().error('noSilo'); return; }
      } else if (type === 'bomb' || type === 'para') {
        if (!me.tech.aviation) { UI().error('needAviation'); return; }
        if (type === 'para' && !me.tech.airborne) { UI().error('needAirborne'); return; }
        if (!me.airports.length) { UI().error('noAirport'); return; }
      } else {
        const S = UG.STRUCTS[type];
        if (S.req && !me.tech[S.req]) { UI().error('needTech', { x: UG.t('tech_' + S.req) }); return; }
      }
      this.mode = { type };
      UI().closeInfo();
      this.updatePreview();
      UI().update();
    },
    cancelMode() { this.mode = null; this.renderer.preview = null; UI().update(); },
    research(key) {
      const r = this.sim.cmdResearch(1, key);
      if (!r.ok) UI().error(r.reason);
      UI().renderResearch(false);
      requestAnimationFrame(() => UI().drawTreeLines());
    },
    cancelAttack(id) { if (this.sim) this.sim.cmdCancelAttack(1, id); UI().update(); },
    toggleClouds() {
      this.renderer.clouds = !this.renderer.clouds;
      UG.store.set('uzaygenci.clouds', this.renderer.clouds ? '1' : '0');
    },

    showError(r) {
      if (r.reason === 'needTech') UI().error('needTech', { x: '' });
      else UI().error(r.reason);
    },

    // Send troops to a cell (land or by ship). Returns true when it went.
    sendTo(cell, troops, forceBoat) {
      const r = this.sim.cmdAttack(1, cell, troops, forceBoat);
      if (!r.ok) { this.showError(r); return false; }
      if (r.kind === 'boat') UI().feed('evBoatSent', null, 'info');
      UI().update();
      return true;
    },

    // Missile, air strike or paratroopers at a cell.
    actAt(kind, cell, troops) {
      const sim = this.sim;
      let r;
      if (kind === 'missile') r = sim.cmdMissile(1, cell);
      else r = sim.cmdAir(1, kind, cell, this.planeCount(), troops != null ? troops : this.sendAmount());
      if (!r.ok) { this.showError(r); return false; }
      UI().update();
      return true;
    },

    clickCell(cell, shift) {
      const sim = this.sim;
      if (!sim) return;
      if (sim.phase === 'spawn') {
        const r = sim.humanSpawn(cell);
        if (!r.ok) UI().error(r.reason);
        else { this.renderer.preview = null; this.renderer.centerOn(cell, 1.6); UI().update(true); }
        return;
      }
      const me = sim.players[1];
      if (!me.alive || cell < 0) return;
      UI().closeInfo();
      if (this.mode) {
        const ty = this.mode.type;
        let ok;
        if (ACTION_MODES[ty]) ok = this.actAt(ty, cell);
        else {
          const r = sim.cmdBuild(1, ty, cell);
          ok = r.ok;
          if (!r.ok) this.showError(r);
        }
        if (ok && !shift) this.mode = null;
        this.updatePreview();
        UI().update();
        return;
      }
      this.sendTo(cell, this.sendAmount(), shift);
    },

    updatePreview() {
      const sim = this.sim, R = this.renderer;
      const cell = R.hoverCell;
      R.hoverOwner = 0;
      if (!sim || cell < 0) { R.preview = this.mode && sim ? { type: this.mode.type, cell: -1 } : null; return; }
      if (sim.phase === 'spawn') {
        R.preview = { type: 'spawn', cell, ok: !!(this.world.land[cell] && sim.owner[cell] === 0) };
        return;
      }
      const me = sim.players[1];
      if (this.mode) {
        const ty = this.mode.type;
        if (ty === 'missile') {
          const o = sim.owner[cell];
          R.preview = { type: 'missile', cell, ok: o > 0 && o !== 1, r: sim.missileRadius(me) };
        } else if (ty === 'bomb' || ty === 'para') {
          R.preview = { type: ty, cell, ok: !sim.airCheck(1, ty, cell) };
        } else {
          R.preview = { type: ty, cell, ok: !sim.canPlace(me, ty, cell) };
        }
        return;
      }
      R.preview = null;
      const o = this.world.land[cell] ? sim.owner[cell] : 0;
      if (o > 0) R.hoverOwner = o;
    },

    // ---------- input ----------
    bindInput() {
      const cv = this.renderer.cv;
      cv.addEventListener('contextmenu', e => e.preventDefault());
      cv.addEventListener('mousedown', e => {
        if (e.button !== 0 && e.button !== 2 && e.button !== 1) return;
        this.drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, button: e.button };
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      });
      window.addEventListener('mousemove', e => {
        this.mouse.x = e.clientX; this.mouse.y = e.clientY;
        this.mouseOnMap = e.target === cv;
        const d = this.drag;
        if (d) {
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) d.moved = true;
          if (d.moved) {
            this.renderer.rotateBy(e.clientX - d.lx, e.clientY - d.ly);
            if (this.renderer.autoRotate) this.renderer.autoRotate = false;
          }
          d.lx = e.clientX; d.ly = e.clientY;
        }
        this.hoverDirty = true;
      });
      window.addEventListener('mouseup', e => {
        const d = this.drag;
        this.drag = null;
        if (!d || d.moved || e.target !== cv) return;
        const cell = this.renderer.screenToCell(e.clientX, e.clientY);
        if (d.button === 0) this.clickCell(cell, e.shiftKey);
        else if (d.button === 2) {
          if (this.mode) this.cancelMode();
          else if (this.inGame && this.sim && this.sim.phase !== 'spawn') UI().openInfo(cell, e.clientX, e.clientY);
        }
      });
      cv.addEventListener('mouseleave', () => { this.renderer.hoverCell = -1; this.hoverDirty = true; });
      cv.addEventListener('wheel', e => {
        e.preventDefault();
        this.renderer.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
        this.hoverDirty = true;
      }, { passive: false });

      window.addEventListener('keydown', e => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') && e.target.type !== 'range') return;
        const code = e.code;
        if (code.startsWith('Arrow')) { this.keys.add(code); e.preventDefault(); return; }
        if (code === 'Escape') {
          if (this.mode) this.cancelMode();
          else if (UI().info) UI().closeInfo();
          else if (UI().researchOpen) UI().toggleResearch(false);
          else if (this.pausedMenu) this.closePause();
          else if (this.inGame && document.getElementById('scr-end').classList.contains('hidden')) this.openPause();
          return;
        }
        if (!this.inGame || this.pausedMenu) return;
        const digit = /^(Digit|Numpad)([0-9])$/.exec(code);
        if (digit) {
          const k = digit[2] === '0' ? 9 : +digit[2] - 1;
          if (UG.BUILD_ORDER[k]) this.selectBuild(UG.BUILD_ORDER[k]);
          return;
        }
        if (code === 'Space') { e.preventDefault(); this.togglePause(); }
        else if (code === 'KeyM') this.selectBuild('missile');
        else if (code === 'KeyB') this.selectBuild('bomb');
        else if (code === 'KeyP') this.selectBuild('para');
        else if (code === 'KeyQ') this.setRatio(this.sendAbs != null ? this.ratioIdx : this.ratioIdx - 1);
        else if (code === 'KeyE') this.setRatio(this.sendAbs != null ? this.ratioIdx : this.ratioIdx + 1);
        else if (code === 'KeyR') UI().toggleResearch();
        else if (code === 'KeyC') {
          const me = this.sim.players[1];
          const cap = this.sim.structs.get(me.capitalId);
          this.renderer.centerOn(cap ? cap.cell : me.labelCell);
        } else if (code === 'Equal' || code === 'NumpadAdd') this.renderer.zoomBy(1.2);
        else if (code === 'Minus' || code === 'NumpadSubtract') this.renderer.zoomBy(1 / 1.2);
      });
      window.addEventListener('keyup', e => this.keys.delete(e.code));
      window.addEventListener('blur', () => { this.keys.clear(); this.drag = null; });
    },

    // ---------- loop ----------
    loop(ts) {
      const dt = Math.min(0.25, (ts - this.last) / 1000);
      this.last = ts;
      const R = this.renderer;

      if (this.keys.size) {
        const sp = 420 * dt;
        let dx = 0, dy = 0;
        if (this.keys.has('ArrowLeft')) dx += sp;
        if (this.keys.has('ArrowRight')) dx -= sp;
        if (this.keys.has('ArrowUp')) dy += sp;
        if (this.keys.has('ArrowDown')) dy -= sp;
        if (dx || dy) { R.rotateBy(dx, dy); this.hoverDirty = true; }
      }

      const sim = this.sim;
      if (sim && !this.pausedMenu && sim.phase !== 'spawn' && this.speed > 0) {
        this.acc += dt * this.speed;
        let n = 0;
        while (this.acc >= UG.DT && n < 16) { sim.tick(); this.acc -= UG.DT; n++; }
        if (n >= 16) this.acc = 0;
        if (sim.phase === 'play') {
          this.autosaveT += dt;
          if (this.autosaveT >= AUTOSAVE_SEC) { this.autosaveT = 0; UG.Save.writeLocal(sim); }
        }
      }

      if (this.hoverDirty || (sim && sim.tickN % 5 === 0)) {
        this.hoverDirty = false;
        // no hover (and no tooltip) while the mouse is over a panel or a menu is open
        const onMap = this.mouse.x >= 0 && this.mouseOnMap && !this.drag && !this.pausedMenu;
        R.hoverCell = onMap ? R.screenToCell(this.mouse.x, this.mouse.y) : -1;
        if (this.inGame) {
          this.updatePreview();
          UI().tooltip(this.mouse.x, this.mouse.y, this.mode ? -1 : R.hoverCell);
        }
      }

      R.frame(ts, dt);

      this.uiT += dt;
      if (this.inGame && this.uiT > 0.25) { this.uiT = 0; UI().update(); }
      requestAnimationFrame(t => this.loop(t));
    }
  };

  window.addEventListener('load', () => G.init());
})(window.UG);
