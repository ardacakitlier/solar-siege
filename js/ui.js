'use strict';
// DOM interface: menus, HUD, research tree, right-click info panel, feed and tooltips.
(function (UG) {
  const $ = id => document.getElementById(id);
  const t = (k, p) => UG.t(k, p);
  const esc = s => UG.escape(s);
  const fmt = v => UG.fmt(v);
  UG.RATIOS = [0.10, 0.25, 0.35, 0.50, 0.75, 1.00];
  const SPEEDS = [0, 1, 2, 4, 8];
  const BUILD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  const ACTIONS = [['missile', 'M'], ['bomb', 'B'], ['para', 'P']];
  const SHOW_STRUCTS = ['capital', 'city', 'factory', 'plant', 'university', 'barracks', 'fort', 'port', 'airport', 'silo', 'shield'];

  // "5000", "5k", "5,5k", "1.2m", "5.000" (Turkish thousands) -> number
  UG.parseAmount = function (s) {
    s = String(s || '').trim().toLowerCase().replace(/\s/g, '');
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    const m = s.match(/^(\d+(?:\.\d+)?)([km]?)$/);
    if (!m) return null;
    let v = parseFloat(m[1]);
    if (m[2] === 'k') v *= 1e3; else if (m[2] === 'm') v *= 1e6;
    return Math.floor(v);
  };

  // 5x7 pixel glyphs for the title (rows 0-1 reserved for the dot on İ)
  const GLYPHS = {
    U: ['1...1', '1...1', '1...1', '1...1', '1...1', '1...1', '.111.'],
    Z: ['11111', '....1', '...1.', '..1..', '.1...', '1....', '11111'],
    A: ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
    Y: ['1...1', '1...1', '.1.1.', '..1..', '..1..', '..1..', '..1..'],
    G: ['.111.', '1...1', '1....', '1.111', '1...1', '1...1', '.111.'],
    E: ['11111', '1....', '1....', '1111.', '1....', '1....', '11111'],
    N: ['1...1', '11..1', '1.1.1', '1..11', '1...1', '1...1', '1...1'],
    C: ['.111.', '1...1', '1....', '1....', '1....', '1...1', '.111.'],
    'İ': ['.111.', '..1..', '..1..', '..1..', '..1..', '..1..', '.111.'],
    ' ': ['...', '...', '...', '...', '...', '...', '...']
  };

  function drawTitle() {
    const text = 'UZAY GENCİ';
    let w = 0;
    for (const ch of text) w += GLYPHS[ch][0].length + 1;
    const H = 7 + 2 + 2;
    const cv = $('title-canvas');
    cv.width = w + 1; cv.height = H + 1;
    const x = cv.getContext('2d');
    const grad = ['#fff59d', '#ffe082', '#ffd54f', '#ffca28', '#ffb300', '#ffa000', '#ff8f00', '#ff6f00', '#f4511e'];
    const plot = (px, py, col) => { x.fillStyle = col; x.fillRect(px, py, 1, 1); };
    for (const pass of [0, 1]) {
      let ox = 0;
      for (const ch of text) {
        const g = GLYPHS[ch];
        const draw = (gx, gy) => {
          if (pass === 0) plot(ox + gx + 1, gy + 1, '#3a1300');
          else plot(ox + gx, gy, grad[Math.min(grad.length - 1, gy)]);
        };
        for (let r = 0; r < 7; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '1') draw(c, r + 2);
        if (ch === 'İ') draw(2, 0);
        ox += g[0].length + 1;
      }
    }
    const scale = Math.max(4, Math.min(9, Math.floor(window.innerWidth / (w * 1.6))));
    cv.style.width = (cv.width * scale) + 'px';
    cv.style.height = (cv.height * scale) + 'px';
  }

  const UI = {
    G: null,
    setup: null,
    researchOpen: false,
    info: null,
    toastTimer: 0,
    tipTarget: null,

    init(G) {
      this.G = G;
      drawTitle();
      window.addEventListener('resize', () => { drawTitle(); if (this.researchOpen) this.drawTreeLines(); });
      $('m-ver').textContent = t('version', { v: UG.VERSION });

      // main menu
      $('m-new').onclick = () => this.showSetup();
      $('m-continue').onclick = () => G.continueLocal();
      $('m-import').onclick = () => $('file-input').click();
      document.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => this.setLang(b.dataset.lang); });
      $('file-input').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) G.importFile(f); };

      // setup
      let saved = {};
      try { saved = JSON.parse(UG.store.get('uzaygenci.setup') || '{}') || {}; } catch (e) { saved = {}; }
      this.setup = {
        name: saved.name || '', color: saved.color || UG.HUMAN_COLORS[0], bots: saved.bots || 16,
        difficulty: saved.difficulty || 'normal', victory: saved.victory || 'endless'
      };
      $('s-back').onclick = () => this.show('scr-main');
      $('s-start').onclick = () => {
        const s = this.setup;
        s.name = $('s-name').value.trim().slice(0, 22);
        UG.store.set('uzaygenci.setup', JSON.stringify(s));
        G.newGame({
          seed: (Math.random() * 2147483647) | 0, botCount: s.bots, difficulty: s.difficulty, victory: s.victory,
          playerName: s.name || t('defaultName'), playerColor: s.color
        });
      };
      $('s-bots').oninput = e => { this.setup.bots = +e.target.value; $('s-bots-val').textContent = e.target.value; };

      // bottom bar: how much to send
      UG.RATIOS.forEach((r, k) => {
        const b = document.createElement('button');
        b.textContent = Math.round(r * 100) + '%';
        b.onclick = () => G.setRatio(k);
        $('b-ratio').appendChild(b);
      });
      const amt = $('b-amount');
      amt.oninput = () => G.setAbs(UG.parseAmount(amt.value));
      amt.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') amt.blur(); };
      $('b-army').oninput = e => G.setArmy(+e.target.value / 100);

      // buildings and actions
      UG.BUILD_ORDER.forEach((type, k) => {
        const b = document.createElement('button');
        b.dataset.type = type;
        b.innerHTML = `<span class="k">${BUILD_KEYS[k]}</span><img class="pix" src="${UG.iconDataURL(type)}" alt=""><span class="c"></span>`;
        b.onclick = () => G.selectBuild(type);
        $('b-build').appendChild(b);
      });
      ACTIONS.forEach(([type, key]) => {
        const b = document.createElement('button');
        b.dataset.type = type;
        b.innerHTML = `<span class="k">${key}</span><img class="pix" src="${UG.iconDataURL(type, '#ffb3a7')}" alt=""><span class="c"></span>`;
        b.onclick = () => G.selectBuild(type);
        $('b-act').appendChild(b);
      });
      SPEEDS.forEach(s => {
        const b = document.createElement('button');
        b.textContent = s === 0 ? '❚❚' : s + 'x';
        b.dataset.speed = s;
        b.onclick = () => G.setSpeed(s);
        $('b-speed').appendChild(b);
      });
      $('btn-research').onclick = () => this.toggleResearch();
      $('rt-close').onclick = () => this.toggleResearch(false);
      $('rt-tree').addEventListener('click', e => { const n = e.target.closest('.tn'); if (n) G.research(n.dataset.tech); });
      $('btn-menu').onclick = () => G.openPause();
      $('attacks').addEventListener('click', e => {
        const id = e.target.dataset && e.target.dataset.cancel;
        if (id) G.cancelAttack(+id);
      });
      const pi = $('panel-info');
      pi.addEventListener('click', e => this.onInfoClick(e));
      pi.addEventListener('input', e => {
        if (e.target.id === 'i-amount' && this.info) { this.info.abs = UG.parseAmount(e.target.value); this.info.pct = null; this.updateInfo(); }
      });
      pi.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') this.closeInfo(); if (e.key === 'Enter') this.infoAction('go'); });

      // hover tips for HUD parts
      document.addEventListener('mouseover', e => this.onTipOver(e));

      // pause
      $('p-resume').onclick = () => G.closePause();
      $('p-save').onclick = () => G.saveLocal();
      $('p-load').onclick = () => G.continueLocal();
      $('p-export').onclick = () => G.exportFile();
      $('p-import').onclick = () => $('file-input').click();
      $('p-clouds').onclick = () => { G.toggleClouds(); this.refreshPause(); };
      $('p-lang').onclick = () => { this.setLang(UG.lang === 'tr' ? 'en' : 'tr'); this.refreshPause(); };
      $('p-menu').onclick = () => { if (confirm(t('confirmMenu'))) G.toMenu(); };

      // end
      $('e-continue').onclick = () => G.continueAfterEnd();
      $('e-new').onclick = () => this.showSetup();
      $('e-menu').onclick = () => G.toMenu();

      UG.applyI18n();
      this.refreshMain();
    },

    setLang(l) {
      UG.setLang(l);
      $('m-ver').textContent = t('version', { v: UG.VERSION });
      if (!$('scr-setup').classList.contains('hidden')) this.renderSetup();
      if (this.researchOpen) this.renderResearch(true);
      if (this.info) this.renderInfo();
      this.update(true);
    },

    show(id) {
      document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id));
      this.hideTip();
      if (id === 'scr-main') this.refreshMain();
    },
    hideScreens() { document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden')); },

    refreshMain() {
      $('m-continue').classList.toggle('hidden', !UG.Save.hasLocal());
    },

    showSetup() {
      this.renderSetup();
      this.show('scr-setup');
      $('s-name').value = this.setup.name;
      $('s-name').placeholder = t('defaultName');
    },

    renderSetup() {
      const s = this.setup;
      const sw = $('s-colors');
      sw.innerHTML = '';
      UG.HUMAN_COLORS.forEach(c => {
        const b = document.createElement('button');
        b.style.background = c;
        b.className = c === s.color ? 'on' : '';
        b.onclick = () => { s.color = c; this.renderSetup(); };
        sw.appendChild(b);
      });
      $('s-bots').value = s.bots;
      $('s-bots-val').textContent = s.bots;
      const mk = (el, list, key, pre) => {
        el.innerHTML = '';
        list.forEach(v => {
          const b = document.createElement('button');
          b.textContent = t(pre + v);
          b.className = s[key] === v ? 'on' : '';
          b.onclick = () => { s[key] = v; this.renderSetup(); };
          el.appendChild(b);
        });
      };
      mk($('s-diff'), ['easy', 'normal', 'hard'], 'difficulty', 'diff_');
      mk($('s-vic'), ['endless', 'domination', 'eliminate'], 'victory', 'vic_');
      $('s-diff-desc').textContent = t('diffDesc_' + s.difficulty);
      $('s-vic-desc').textContent = t('vicDesc_' + s.victory);
    },

    enterGame() {
      this.hideScreens();
      $('hud').classList.remove('hidden');
      this.toggleResearch(false);
      this.closeInfo();
      $('feed').innerHTML = '';
      $('b-amount').value = '';
      this.update(true);
    },
    leaveGame() {
      $('hud').classList.add('hidden');
      $('tooltip').classList.add('hidden');
      this.hideTip();
      this.toggleResearch(false);
      this.closeInfo();
    },

    refreshPause() {
      $('p-clouds').textContent = t('clouds') + ': ' + t(this.G.renderer.clouds ? 'on' : 'off');
      $('p-lang').textContent = t('language') + ': ' + UG.lang.toUpperCase();
    },

    // ---------- feed / toast ----------
    feed(key, params, kind) {
      const el = document.createElement('div');
      el.className = 'msg ' + (kind || 'info');
      el.textContent = t(key, params);
      const f = $('feed');
      f.insertBefore(el, f.firstChild);
      while (f.children.length > 6) f.removeChild(f.lastChild);
      setTimeout(() => el.classList.add('fade'), 10000);
      setTimeout(() => el.remove(), 10700);
    },
    toast(text) {
      const el = $('toast');
      el.textContent = text;
      el.classList.remove('hidden');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
    },
    error(reason, params) { this.toast(t('err_' + reason, params)); },

    // ---------- hover tips ----------
    onTipOver(e) {
      const el = e.target.closest ? e.target.closest('[data-tip], #b-build button, #b-act button') : null;
      if (el === this.tipTarget) return;
      this.tipTarget = el;
      if (!el) { this.hideTip(); return; }
      this.showTip(el);
    },
    hideTip() { $('uitip').classList.add('hidden'); this.tipTarget = null; },
    showTip(el) {
      const tip = $('uitip');
      tip.innerHTML = el.dataset.type ? this.buildTip(el.dataset.type) : `<div>${esc(t(el.dataset.tip))}</div>`;
      tip.classList.remove('hidden');
      const r = el.getBoundingClientRect();
      const bw = tip.offsetWidth, bh = tip.offsetHeight;
      const x = UG.clamp(r.left + r.width / 2 - bw / 2, 4, window.innerWidth - bw - 4);
      let y = r.top - bh - 8;
      if (y < 4) y = r.bottom + 8;
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    },
    buildTip(type) {
      const sim = this.G.sim, me = sim && sim.players[1];
      let h = `<div class="h">${esc(t('s_' + type))}</div><div>${esc(t('sd_' + type))}</div>`;
      if (!me) return h;
      const need = key => `<div class="warn">${esc(t('needs', { x: t('tech_' + key) }))}</div>`;
      if (UG.STRUCTS[type]) {
        const S = UG.STRUCTS[type];
        h += `<div><span class="l">${t('costL')}:</span> ${fmt(sim.structCost(me, type))} · <span class="l">${t('timeL')}:</span> ${S.time} ${t('sec')}</div>`;
        if (S.req && !me.tech[S.req]) h += need(S.req);
      } else if (type === 'missile') {
        h += `<div><span class="l">${t('costL')}:</span> ${fmt(UG.C.MISSILE_COST)}</div>`;
        if (!me.tech.rocketry) h += need('rocketry');
      } else if (type === 'bomb' && !me.tech.aviation) h += need('aviation');
      else if (type === 'para' && !me.tech.airborne) h += need('airborne');
      return h;
    },

    // ---------- research tree ----------
    toggleResearch(open) {
      this.researchOpen = open == null ? !this.researchOpen : open;
      $('panel-research').classList.toggle('hidden', !this.researchOpen);
      $('btn-research').classList.toggle('on', this.researchOpen);
      if (this.researchOpen) { this.closeInfo(); this.renderResearch(true); }
    },

    renderResearch(full) {
      const sim = this.G.sim;
      if (!sim) return;
      const p = sim.players[1];
      const tree = $('rt-tree');
      if (full || !tree.firstChild) {
        let h = '';
        for (const br of UG.BRANCHES) {
          const keys = UG.TECH_KEYS.filter(k => UG.TECHS[k].br === br);
          h += `<div class="rt-col"><h4>${esc(t('br_' + br))}</h4>`;
          for (let r = 0; r < 4; r++) {
            h += '<div class="rt-row">';
            for (let c = 0; c < 2; c++) {
              const key = keys.find(k => UG.TECHS[k].row === r && UG.TECHS[k].col === c);
              h += key ? `<div class="tn" data-tech="${key}"><span class="qn"></span><div class="nm">${esc(t('tech_' + key))}</div>` +
                `<div class="ds">${esc(t('td_' + key))}</div><div class="stl req"></div>` +
                `<div class="ft"><span>${fmt(UG.TECHS[key].cost)}</span><span class="sc">⚗ ${fmt(UG.TECHS[key].work)}</span></div>` +
                `<div class="stl lab"></div><div class="bar"><i></i></div></div>` : '<div></div>';
            }
            h += '</div>';
          }
          h += '</div>';
        }
        tree.innerHTML = h;
        requestAnimationFrame(() => this.drawTreeLines());
      }
      // live parts
      let st = `<span>${esc(t('sciRate', { n: p.science.toFixed(1) }))}</span>`;
      if (p.research) {
        const r = p.research;
        const left = p.science > 0 ? Math.ceil((r.work - r.prog) / p.science) : 0;
        st += `<span>${esc(t('researching', { name: t('tech_' + r.key) }))}</span><div class="progress"><i style="width:${Math.min(100, r.prog / r.work * 100).toFixed(1)}%"></i></div><span>${left ? UG.fmtTime(left) : '…'}</span>`;
      } else st += `<span>${esc(t('noResearch'))}</span>`;
      $('rt-status').innerHTML = st;
      $('rt-queue').innerHTML = esc(t('queueL')) + ': ' + (p.queue.length ? p.queue.map((k, i) => `<b>${i + 1}. ${esc(t('tech_' + k))}</b>`).join(' → ') : esc(t('queueEmpty')));
      tree.querySelectorAll('.tn').forEach(n => {
        const key = n.dataset.tech, T = UG.TECHS[key];
        const s = sim.techState(p, key);
        const poor = (s === 'open' || s === 'locked') && p.credits < T.cost;
        n.className = 'tn ' + s + (poor ? ' poor' : '');
        let label = t('st_' + s);
        if (s === 'open' && p.research) label = t('st_openQ');
        n.querySelector('.lab').textContent = label;
        n.querySelector('.req').textContent = s === 'locked' ? t('reqL', { x: T.req.filter(r => !p.tech[r]).map(r => t('tech_' + r)).join(', ') }) : '';
        n.querySelector('.qn').textContent = s === 'queued' ? p.queue.indexOf(key) + 1 : '';
        n.querySelector('.ft').style.display = s === 'done' ? 'none' : '';
        n.querySelector('.bar').style.display = s === 'active' ? '' : 'none';
        if (s === 'active') n.querySelector('.bar i').style.width = Math.min(100, p.research.prog / p.research.work * 100).toFixed(1) + '%';
      });
    },

    drawTreeLines() {
      const sim = this.G.sim;
      if (!sim || !this.researchOpen) return;
      const p = sim.players[1];
      const svg = $('rt-lines'), tree = $('rt-tree');
      const tb = tree.getBoundingClientRect();
      svg.setAttribute('width', tree.scrollWidth);
      svg.setAttribute('height', tree.scrollHeight);
      let s = '';
      for (const key of UG.TECH_KEYS) {
        const T = UG.TECHS[key];
        if (!T.req) continue;
        const a = tree.querySelector(`[data-tech="${key}"]`);
        for (const r of T.req) {
          const b = tree.querySelector(`[data-tech="${r}"]`);
          if (!a || !b) continue;
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          const x1 = rb.left + rb.width / 2 - tb.left, y1 = rb.bottom - tb.top;
          const x2 = ra.left + ra.width / 2 - tb.left, y2 = ra.top - tb.top;
          const my = (y1 + y2) / 2;
          s += `<path d="M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}" stroke="${p.tech[r] ? '#3f9e55' : '#3a4a8a'}" stroke-width="2" fill="none"/>`;
        }
      }
      svg.innerHTML = s;
    },

    // ---------- right-click info panel ----------
    openInfo(cell, mx, my) {
      if (cell < 0) { this.closeInfo(); return; }
      this.toggleResearch(false);
      this.info = { cell, mx, my, pct: null, abs: null };
      this.renderInfo();
    },
    closeInfo() { this.info = null; $('panel-info').classList.add('hidden'); },

    infoAmount() {
      const sim = this.G.sim, me = sim.players[1], I = this.info;
      if (I.abs != null) return Math.min(I.abs, Math.floor(me.troops));
      if (I.pct != null) return Math.floor(me.troops * I.pct);
      return this.G.sendAmount();
    },

    renderInfo() {
      const I = this.info, sim = this.G.sim;
      if (!I || !sim) return;
      const w = sim.w, c = I.cell, me = sim.players[1];
      const land = !!w.land[c];
      const o = land ? sim.owner[c] : 0;
      const P = o ? sim.players[o] : null;
      I.owner = o;
      let h = '';
      const sw = `<span class="sw" style="background:${P ? P.color : land ? '#555' : '#1b4a80'}"></span>`;
      h += `<h3>${sw}<span>${esc(land ? UG.playerName(P) : t('ocean'))}${o === 1 ? ' (' + esc(t('you')) + ')' : ''}</span><button class="x" data-act="close">✕</button></h3>`;
      if (land) {
        const b = UG.BIOME_INFO[w.biome[c]];
        const size = w.compSize[w.comp[c]];
        h += `<div class="sec">${esc(t('info_region'))}</div><div class="kv">` +
          `<span>${esc(t(size >= 2000 ? 'info_continent' : 'info_island'))}</span><span>${fmt(size)} ${esc(t('cellsU'))}</span>` +
          `<span>${esc(t('biome_' + b.key))}</span><span>${esc(t('tipHabit'))} ${UG.fmtPct(b.habit, 0)}</span>` +
          `<span>${esc(t('tipCost'))}</span><span>×${b.cost}</span></div>`;
      }
      if (P && o !== 1) {
        h += `<div class="sec">${esc(t('info_owner'))}</div><div class="kv">` +
          `<span>${esc(t('tipTroops'))}</span><span id="i-tr"></span><span>${esc(t('tipLand'))}</span><span id="i-land"></span>` +
          `<span>${esc(t('info_pop'))}</span><span id="i-pop"></span><span>${esc(t('info_planes'))}</span><span id="i-pl"></span></div>` +
          `<div id="i-tags"></div><div class="icons" id="i-structs"></div>`;
      }
      if (o === 1) {
        h += `<div class="sec">${esc(t('info_supply'))}</div><div id="i-link"></div><div class="note" id="i-held"></div><div class="note" id="i-sd"></div>`;
      }
      if (land && o !== 1) {
        h += `<div class="sec">${esc(t('info_send'))}</div><div class="note" id="i-route"></div>` +
          `<div class="sendrow">${[0.1, 0.25, 0.5, 0.75, 1].map(v => `<button data-act="pct" data-v="${v}">${Math.round(v * 100)}%</button>`).join('')}` +
          `<input id="i-amount" type="text" inputmode="numeric" autocomplete="off" placeholder="5000"></div>` +
          `<div class="est" id="i-est"></div>` +
          `<div class="acts"><button class="primary" data-act="go" id="i-go"></button>` +
          `<button data-act="bomb" id="i-bomb"></button><button data-act="para" id="i-para"></button><button data-act="missile" id="i-missile"></button></div>`;
      } else if (!land) {
        h += `<div class="acts"><button data-act="bomb" id="i-bomb"></button></div>`;
      }
      const el = $('panel-info');
      el.innerHTML = h;
      el.classList.remove('hidden');
      this.updateInfo();
      // place it next to the click, away from the screen edges and the bottom bar
      const bw = el.offsetWidth, bh = el.offsetHeight;
      const bottomTop = $('bottom').getBoundingClientRect().top;
      let x = I.mx + 14, y = I.my - 20;
      if (x + bw > window.innerWidth - 6) x = I.mx - bw - 14;
      y = UG.clamp(y, 6, Math.max(6, bottomTop - bh - 6));
      el.style.left = Math.max(6, x) + 'px';
      el.style.top = y + 'px';
    },

    updateInfo() {
      const I = this.info, G = this.G, sim = G.sim;
      if (!I || !sim) return;
      const w = sim.w, c = I.cell, me = sim.players[1];
      const land = !!w.land[c];
      const o = land ? sim.owner[c] : 0;
      if (o !== I.owner) { this.renderInfo(); return; }
      const P = o ? sim.players[o] : null;
      const set = (id, v) => { const e = $(id); if (e) e.textContent = v; };
      if (P && o !== 1) {
        set('i-tr', fmt(P.troops));
        set('i-land', UG.fmtPct(P.area / w.totalLandArea));
        set('i-pop', fmt(sim.totalPop(P)));
        set('i-pl', P.planes + (P.planesOut ? ' (+' + P.planesOut + ')' : ''));
        let tags = '';
        if (sim.attacks.some(a => a.attacker === o && a.target === 1)) tags += `<span class="tag">${esc(t('info_attackingYou'))}</span>`;
        if (sim.attacks.some(a => a.attacker === 1 && a.target === o)) tags += `<span class="tag mine">${esc(t('info_youAttack'))}</span>`;
        if (P.rebelOf) tags += `<span class="tag mine">${esc(t('info_rebelOf', { name: UG.playerName(sim.players[P.rebelOf]) }))}</span>`;
        if (P.unrest > 0.01) tags += `<span class="tag">${esc(t('info_unrest'))} ${UG.fmtPct(Math.min(1, P.unrest / 2), 0)}</span>`;
        $('i-tags').innerHTML = tags;
        $('i-structs').innerHTML = SHOW_STRUCTS.filter(s => P.count[s]).map(s =>
          `<span title="${esc(t('s_' + s))}"><img src="${UG.iconDataURL(s)}" alt="">${P.count[s]}</span>`).join('');
      }
      if (o === 1) {
        const comp = w.comp[c];
        const info = me.comps.find(x => x.comp === comp);
        const link = info ? info.link : 'home';
        $('i-link').innerHTML = `<span class="${link === 'none' ? 'bad' : 'ok'}">${esc(t('link_' + link))}</span>`;
        set('i-held', t('info_yourLand', { n: fmt(info ? info.cells : 0) }));
        set('i-sd', t('info_supplyDist', { n: Math.round(sim.supplyDist(me, c)) }));
      }
      if (land && o !== 1) {
        const route = sim.protectionLeft > 0 && o > 0 ? 'none' : sim.routeTo(1, c) || 'none';
        set('i-route', t('info_route_' + route));
        const n = this.infoAmount();
        set('i-est', n > 0 ? t('info_estimate', { n: fmt(sim.estimateCells(1, c, n * (route === 'boat' ? 0.77 : 1))) }) : '');
        const go = $('i-go');
        go.textContent = (route === 'boat' ? '⛵ ' : '') + t('info_go') + ' · ' + fmt(n);
        go.disabled = route === 'none' || n < 1;
        document.querySelectorAll('#panel-info [data-act="pct"]').forEach(b => b.classList.toggle('on', I.abs == null && I.pct === +b.dataset.v));
      }
      const bomb = $('i-bomb');
      if (bomb) {
        const err = sim.airCheck(1, 'bomb', c);
        const n = G.planeCount();
        bomb.textContent = '✈ ' + t('info_bomb', { n });
        bomb.disabled = !!err;
        bomb.title = err ? t('err_' + err) : '';
      }
      const para = $('i-para');
      if (para) {
        const err = sim.airCheck(1, 'para', c);
        const n = G.planeCount();
        para.textContent = '🪂 ' + t('info_para', { n });
        para.disabled = !!err;
        para.title = err ? t('err_' + err) : '';
        para.classList.toggle('hidden', !me.tech.aviation);
      }
      const ms = $('i-missile');
      if (ms) {
        ms.textContent = '🚀 ' + t('info_missile') + ' · ' + fmt(UG.C.MISSILE_COST);
        ms.disabled = !me.silos.length || !o || sim.protectionLeft > 0;
        ms.classList.toggle('hidden', !me.tech.rocketry);
      }
    },

    onInfoClick(e) {
      const b = e.target.closest('button');
      if (!b || !this.info) return;
      const act = b.dataset.act;
      if (act === 'close') return this.closeInfo();
      if (act === 'pct') {
        this.info.pct = +b.dataset.v; this.info.abs = null;
        const inp = $('i-amount'); if (inp) inp.value = '';
        this.updateInfo();
        return;
      }
      this.infoAction(act);
    },

    infoAction(act) {
      const I = this.info, G = this.G;
      if (!I) return;
      let ok = false;
      if (act === 'go') ok = G.sendTo(I.cell, this.infoAmount());
      else if (act === 'bomb' || act === 'para' || act === 'missile') ok = G.actAt(act, I.cell, this.infoAmount());
      if (ok) this.closeInfo();
      else this.updateInfo();
    },

    // ---------- HUD ----------
    update(force) {
      const G = this.G, sim = G.sim;
      if (!sim) return;
      const me = sim.players[1], total = sim.w.totalLandArea;
      $('clock').textContent = UG.fmtTime(sim.time);
      $('paused-label').classList.toggle('hidden', G.speed !== 0);
      const spawn = sim.phase === 'spawn';
      $('spawn-hint').classList.toggle('hidden', !spawn);
      $('protect').classList.toggle('hidden', spawn || sim.protectionLeft <= 0);
      $('protect-time').textContent = UG.fmtTime(Math.ceil(sim.protectionLeft));
      const dom = sim.settings.victory === 'domination';
      $('control-goal').textContent = dom ? t('goal', { p: UG.fmtPct(0.8, 0) }) : '';
      $('control-mark').classList.toggle('hidden', !dom);
      $('control-fill').style.width = (me.area / total * 100).toFixed(2) + '%';
      $('control-fill').style.background = me.color;
      let leader = null;
      for (let id = 2; id < sim.players.length; id++) {
        const p = sim.players[id];
        if (p.alive && (!leader || p.area > leader.area)) leader = p;
      }
      $('control-leader').style.left = leader ? 'calc(' + (leader.area / total * 100).toFixed(2) + '% - 1px)' : '-10px';
      $('control-leader').style.background = leader ? leader.color : 'transparent';

      const k = UG.kardashev(me);
      $('kardashev').innerHTML = `<span>${t('kardashev')}</span><span class="bar"><i style="width:${Math.min(100, k * 100).toFixed(1)}%"></i></span><span class="k">${k.toFixed(3)}</span>`;

      // leaderboard
      const list = sim.players.slice(1).filter(p => p.spawned).sort((a, b) => (b.alive - a.alive) || (b.area - a.area));
      let h = `<h4>${t('leaderboard')}</h4>`;
      const top = list.slice(0, 8);
      if (!top.includes(me) && me.spawned) top.push(me);
      for (const p of top) {
        h += `<div class="row${p.id === 1 ? ' me' : ''}${p.alive ? '' : ' dead'}"><span class="sw" style="background:${p.color}"></span>` +
          `<span class="nm">${esc(UG.playerName(p))}${p.id === 1 ? ' (' + t('you') + ')' : ''}</span>` +
          `<span class="pc">${UG.fmtPct(p.area / total)}</span><span class="tr">${fmt(p.troops)}</span></div>`;
      }
      $('leaderboard').innerHTML = h;

      // stats
      $('b-name').innerHTML = `<span class="sw" style="background:${me.color}"></span>${esc(UG.playerName(me))}`;
      $('b-share').textContent = UG.fmtPct(me.area / total, 2);
      const pop = sim.totalPop(me);
      $('b-pop').textContent = fmt(pop) + ' / ' + fmt(me.cap);
      const pr = $('b-pop-rate');
      if (me.unrest > 0.01) { pr.textContent = t('unrest', { p: UG.fmtPct(Math.min(1, me.unrest / 2), 0) }); pr.className = 'bad'; }
      else { pr.textContent = (me.growth >= 0 ? '+' : '') + fmt(me.growth) + t('perSec'); pr.className = ''; }
      $('b-troops').textContent = fmt(me.troops);
      $('b-troops-rate').textContent = me.field >= 1 ? t('inField', { n: fmt(me.field) }) : (me.train >= 0 ? '+' : '') + fmt(me.train) + t('perSec');
      $('b-credits').textContent = fmt(me.credits);
      $('b-income').textContent = '+' + fmt(me.income) + t('perSec');
      $('b-sci').textContent = me.science.toFixed(1) + t('perSec');
      $('b-sci-sub').textContent = me.research ? Math.floor(me.research.prog / me.research.work * 100) + '% ' + t('tech_' + me.research.key) : '—';
      $('b-energy').textContent = fmt(me.energyProd) + ' / ' + fmt(me.energyUse);
      const es = $('b-energy-sub');
      es.textContent = me.power < 1 ? '⚡ ' + UG.fmtPct(me.power, 0) : '⚡ OK';
      es.className = me.power < 1 ? 'bad' : '';
      $('b-planes').textContent = me.planes + ' / ' + me.planeCap;
      $('b-planes-sub').textContent = me.planesOut ? '✈ ' + me.planesOut : me.planeCap && me.planes < me.planeCap ? Math.floor(me.planeProg * 100) + '%' : '';

      // send amount and army share
      $('b-send-n').textContent = '→ ' + fmt(G.sendAmount());
      $('b-ratio').querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', G.sendAbs == null && i === G.ratioIdx));
      $('b-amount').classList.toggle('on', G.sendAbs != null);
      const army = $('b-army');
      if (document.activeElement !== army) army.value = Math.round(me.army * 100);
      $('b-army-v').textContent = UG.fmtPct(me.army, 0);
      $('b-speed').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.speed === G.speed));

      $('b-build').querySelectorAll('button').forEach(b => {
        const type = b.dataset.type, S = UG.STRUCTS[type];
        const cost = sim.structCost(me, type);
        const locked = !!(S.req && !me.tech[S.req]);
        b.querySelector('.c').textContent = locked ? '🔒' : fmt(cost);
        b.classList.toggle('locked', locked);
        b.classList.toggle('poor', locked || me.credits < cost);
        b.classList.toggle('on', !!(G.mode && G.mode.type === type));
      });
      $('b-act').querySelectorAll('button').forEach(b => {
        const type = b.dataset.type;
        let label, locked;
        if (type === 'missile') { locked = !me.tech.rocketry; label = locked ? '🔒' : me.silos.length ? fmt(UG.C.MISSILE_COST) : '0'; }
        else if (type === 'bomb') { locked = !me.tech.aviation; label = locked ? '🔒' : '✈' + me.planes; }
        else { locked = !me.tech.airborne; label = locked ? '🔒' : '✈' + me.planes; }
        b.querySelector('.c').textContent = label;
        b.classList.toggle('locked', locked);
        b.classList.toggle('poor', locked || (type === 'missile' ? !me.silos.length : me.planes < 1));
        b.classList.toggle('on', !!(G.mode && G.mode.type === type));
      });

      // attacks, ships and planes in flight
      let ah = '';
      for (const a of sim.attacks) {
        if (a.attacker === 1) {
          const T = a.target ? sim.players[a.target] : null;
          ah += `<div class="atk"><span class="sw" style="background:${T ? T.color : '#666'}"></span>→ ${esc(UG.playerName(T))} <b>${fmt(a.troops)}</b><button data-cancel="${a.id}" title="✕">✕</button></div>`;
        } else if (a.target === 1) {
          const A = sim.players[a.attacker];
          ah += `<div class="atk incoming"><span class="sw" style="background:${A.color}"></span>${esc(UG.playerName(A))} → <b>${fmt(a.troops)}</b></div>`;
        }
      }
      for (const b of sim.boats) {
        if (b.owner === 1) ah += `<div class="atk">⛵ → ${esc(UG.playerName(b.target ? sim.players[b.target] : null))} <b>${fmt(b.troops)}</b></div>`;
        else if (b.target === 1) ah += `<div class="atk incoming">⛵ ${esc(UG.playerName(sim.players[b.owner]))} → <b>${fmt(b.troops)}</b></div>`;
      }
      for (const m of sim.missions) {
        const icon = m.kind === 'para' ? '🪂' : '✈';
        if (m.owner === 1 && m.kind !== 'intercept') ah += `<div class="atk">${icon} ${m.planes} → ${esc(UG.playerName(m.target ? sim.players[m.target] : null))}</div>`;
        else if (m.target === 1 && m.kind !== 'intercept' && m.phase !== 'back') ah += `<div class="atk incoming">${icon} ${esc(UG.playerName(sim.players[m.owner]))} · ${m.planes}</div>`;
      }
      $('attacks').innerHTML = ah;

      // mode hint
      const mh = $('mode-hint');
      if (G.mode) {
        const ty = G.mode.type;
        let s;
        if (ty === 'missile') s = t('modeMissile');
        else if (ty === 'bomb') s = t('modeBomb', { n: G.planeCount() });
        else if (ty === 'para') s = t('modePara', { n: G.planeCount(), t: fmt(Math.min(G.sendAmount(), G.planeCount() * UG.C.PARA_PER_PLANE)) });
        else s = t('modeBuild', { name: t('s_' + ty), desc: t('sd_' + ty) });
        mh.textContent = s;
        mh.classList.remove('hidden');
      } else mh.classList.add('hidden');

      if (this.researchOpen) this.renderResearch(false);
      if (this.info) this.updateInfo();
      if (this.tipTarget && this.tipTarget.dataset.type) this.showTip(this.tipTarget);
    },

    // map hover
    tooltip(mx, my, cell) {
      const el = $('tooltip');
      const sim = this.G.sim;
      if (cell < 0 || !sim || this.G.drag) { el.classList.add('hidden'); return; }
      const w = sim.w;
      let h;
      if (!w.land[cell]) h = `<div class="l">${t('ocean')}</div>`;
      else {
        const o = sim.owner[cell];
        const P = o ? sim.players[o] : null;
        h = `<div class="h"><span class="sw" style="background:${P ? P.color : '#555'}"></span>${esc(UG.playerName(P))}${o === 1 ? ' (' + t('you') + ')' : ''}</div>`;
        if (P) h += `<div><span class="l">${t('tipTroops')}:</span> ${fmt(P.troops)} · <span class="l">${t('tipLand')}:</span> ${UG.fmtPct(P.area / w.totalLandArea)}</div>`;
        const b = UG.BIOME_INFO[w.biome[cell]];
        h += `<div><span class="l">${t('biome_' + b.key)}</span> · ${t('tipHabit')} ${UG.fmtPct(b.habit, 0)} · ${t('tipCost')} ×${b.cost}</div>`;
        const sid = sim.structAt[cell];
        if (sid >= 0) {
          const s = sim.structs.get(sid);
          if (s) h += `<div>${esc(t('s_' + s.type))}${s.built ? '' : ' (' + t('underConstruction') + ')'}</div>`;
        }
      }
      h += `<div class="hint">${t('rightClickHint')}</div>`;
      el.innerHTML = h;
      el.classList.remove('hidden');
      const bw = el.offsetWidth, bh = el.offsetHeight;
      let x = mx + 16, y = my + 16;
      if (x + bw > window.innerWidth - 4) x = mx - bw - 12;
      if (y + bh > window.innerHeight - 4) y = my - bh - 12;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
    },

    showEnd(d) {
      const sim = this.G.sim;
      const me = sim.players[1];
      const tl = $('e-title');
      tl.textContent = d.won ? t('victoryT') : t('defeatT');
      tl.className = d.won ? 'win' : 'lose';
      $('e-why').textContent = t('why_' + d.why, { name: d.who ? UG.playerName(d.who) : '' });
      const total = sim.w.totalLandArea;
      $('e-stats').innerHTML =
        `<span>${t('statTime')}</span><b>${UG.fmtTime(sim.time)}</b>` +
        `<span>${t('statMaxLand')}</span><b>${UG.fmtPct(me.maxArea / total)}</b>` +
        `<span>${t('statLand')}</span><b>${UG.fmtPct(me.area / total)}</b>`;
      $('e-continue').textContent = me.alive ? t('keepPlaying') : t('keepWatching');
      this.show('scr-end');
    }
  };
  UG.UI = UI;
})(window.UG);
