'use strict';
// Sounds and music. Plain audio elements, so it also works when index.html is opened from disk.
(function (UG) {
  // name: [files to pick from, loudness, seconds to keep (0 = all), least ms between two plays]
  // or, for a sound made of several: { gap, l: [[file or '*tune', loudness, speed, delay in ms, seconds to keep], ...] }
  const S = {
    click: [['select_002'], 0.35, 0, 40],
    tool: [['toggle_001'], 0.3, 0, 60],
    cancel: [['back_002'], 0.4, 0, 60],
    error: [['error_004'], 0.4, 0, 150],
    build: [['drop_003'], 0.7, 0, 80],
    built: [['confirmation_001'], 0.28, 0, 250],
    unlock: [['maximize_006'], 0.5, 0, 0],
    unlock2: [['confirmation_002'], 0.45, 0, 0],
    expand: [['drop_004'], 0.55, 0, 120],
    attack: [['jingles_HIT00'], 0.5, 0, 120],
    warn: { gap: 1500, l: [['minimize_005', 0.32, 0.8]] },
    conquer: [['confirmation_004'], 0.35, 0, 700],
    offer: [['question_002'], 0.3, 0, 0],
    ally: [['confirmation_003'], 0.45, 0, 0],
    betray: { gap: 0, l: [['*fall', 0.5]] },
    money: [['glass_006'], 0.1, 0, 700],
    dropship: [['thrusterFire_002'], 0.3, 1.4, 300],
    war: { gap: 0, l: [['*horn', 0.5], ['lowFrequency_explosion_001', 0.35, 0.7]] },
    launchA: { gap: 250, l: [['thrusterFire_004', 0.9, 1.6, 0, 1.5]] },
    launchH: { gap: 400, l: [['thrusterFire_003', 0.85, 0.7, 0, 3.4], ['lowFrequency_explosion_001', 0.45, 0.8]] },
    launchB: { gap: 400, l: [['forceField_003', 0.25, 0.5], ['spaceEngineLow_003', 0.25, 1.4, 100, 2.2]] },
    boomA: { gap: 250, l: [['impactMetal_001', 0.6, 0.5], ['explosionCrunch_000', 0.5, 0.7]] },
    boomH: { gap: 400, l: [['lowFrequency_explosion_000', 0.9, 0.7], ['explosionCrunch_004', 0.7, 0.6], ['explosionCrunch_003', 0.5, 0.5, 380]] },
    shot: [['laserSmall_000', 'laserSmall_001', 'laserSmall_002'], 0.6, 0, 110],
    heavy: [['laserLarge_000', 'laserLarge_001'], 0.4, 0, 150],
    scatter: { gap: 60, l: [['laserSmall_004', 0.45, 0.7]] },
    orbital: [['laserLarge_003'], 0.7, 0, 200],
    gather: { gap: 200, l: [['forceField_003', 0.12, 1.5, 0, 0.8]] },
    zap: { gap: 100, l: [['laserSmall_004', 0.5, 0.6], ['laserLarge_000', 0.22, 0.6, 60], ['laserSmall_004', 0.3, 0.5, 330]] },
    boom: { gap: 120, l: [['lowFrequency_explosion_001', 0.35, 1.4]] },
    bigboom: [['explosionCrunch_003', 'explosionCrunch_004'], 0.55, 0, 200],
    shield: [['forceField_002'], 0.35, 0, 200],
    hole: { gap: 500, l: [['computerNoise_003', 0.25, 0.35, 0, 5], ['lowFrequency_explosion_000', 0.6, 0.6]] },
    nuke: [['lowFrequency_explosion_000'], 1, 0, 300],
    charge: [['spaceEngineLow_003'], 0.28, 4.6, 1000]
  };
  const MUSIC = { menu: ['music-menu', 0.6], match: ['music-match', 0.5], war: ['music-war.mp3', 0.17] };
  // over everything; the sounds were picked by ear at this level
  const LOUD = 0.55;
  const pool = {}, last = {}, place = {};
  const Snd = UG.Snd = { sfx: UG.store.get('solarsiege.sfx') !== '0', musicOn: UG.store.get('solarsiege.music') !== '0', ready: false };
  let track = null, want = 'menu', ctx = null;

  // Browsers only allow sound after the first click or key.
  Snd.wake = function () {
    if (Snd.ready) return;
    Snd.ready = true;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
    Snd.music(want);
  };
  const src = file => (UG.SND_DIR || 'snd/') + file + (file.includes('.') ? '' : '.ogg');
  function voice(file) {
    const list = pool[file] || (pool[file] = []);
    let a = list.find(x => x.ended || x.paused);
    if (!a && list.length < 4) { a = new Audio(src(file)); list.push(a); }
    return a;
  }
  // Starts one file. keep: seconds after which it has faded out, 0 for all of it.
  function start(files, v, rate, keep) {
    const a = voice(Array.isArray(files) ? files[Math.floor(Math.random() * files.length)] : files);
    if (!a) return false;
    clearInterval(a.fade);
    a.currentTime = 0;
    a.volume = Math.min(1, v);
    a.preservesPitch = false;
    a.playbackRate = rate * (0.95 + Math.random() * 0.1);
    a.play().catch(() => {});
    if (keep) {
      const t0 = performance.now(), full = a.volume;
      a.fade = setInterval(() => {
        const f = (performance.now() - t0) / (keep * 1000);
        if (f >= 1) { clearInterval(a.fade); a.pause(); } else a.volume = full * (f < 0.5 ? 1 : 2 - f * 2);
      }, 60);
    }
    return true;
  }
  // Plays a layered sound.
  Snd.layers = function (list, v, rate) {
    for (const [file, vol, speed, delay, keep] of list) {
      const go = () => (file[0] === '*' ? TUNES[file.slice(1)](vol * v) : start(file, vol * v, (speed || 1) * (rate || 1), keep || 0));
      if (delay) setTimeout(go, delay); else go();
    }
  };
  // vol: 0 to 1 on top of the sound's own loudness. rate: speed and pitch.
  Snd.play = function (name, vol, rate) {
    const d = S[name], now = performance.now(), v = vol == null ? 1 : vol;
    if (!Snd.ready || !Snd.sfx || !d || now - (last[name] || -1e9) < (d.l ? d.gap : d[3])) return false;
    if (d.l) { if (v < 0.04) return false; last[name] = now; Snd.layers(d.l, v * LOUD, rate); return true; }
    if (d[1] * v < 0.01 || !start(d[0], d[1] * v * LOUD, rate || 1, d[2])) return false;
    last[name] = now;
    return true;
  };
  // Simple tones made on the spot: [start, frequency, length, loudness, kind]
  function tones(list, k) {
    if (!Snd.ready || !Snd.sfx || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    for (const [at, f, len, v, kind] of list) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = kind || 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * (k || 1), t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + len + 0.05);
    }
  }
  // Brass: rough saw waves through a filter that opens, two players slightly out of tune.
  function brass(list, vol) {
    if (!Snd.ready || !Snd.sfx || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    for (const [at, f, len] of list) {
      const t = ctx.currentTime + at, g = ctx.createGain(), q = ctx.createBiquadFilter();
      q.type = 'lowpass'; q.frequency.setValueAtTime(f * 1.5, t); q.frequency.linearRampToValueAtTime(f * 6, t + 0.14); q.frequency.linearRampToValueAtTime(f * 2, t + len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * 0.3, t + 0.06); g.gain.setValueAtTime(vol * 0.3, t + len * 0.6); g.gain.linearRampToValueAtTime(0, t + len);
      for (const k of [0.996, 1.004, 0.5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * k; o.connect(q); o.start(t); o.stop(t + len + 0.05); }
      q.connect(g); g.connect(ctx.destination);
    }
  }
  const TUNES = {
    horn: v => brass([[0, 147, 0.34], [0.36, 147, 0.2], [0.58, 220, 1.1], [0.58, 147, 1.1]], v),
    chord: v => tones([[0, 523, 1.3, 0.2 * v], [0.05, 659, 1.3, 0.16 * v], [0.1, 784, 1.5, 0.16 * v], [0.16, 1047, 1.6, 0.1 * v]]),
    fall: v => brass([[0, 220, 0.4], [0.42, 208, 0.4], [0.84, 147, 1.2]], v)
  };
  Snd.siren = () => tones([0, 1, 2].flatMap(i => [[i * 0.5, 660, 0.24, 0.09, 'square'], [i * 0.5 + 0.25, 495, 0.24, 0.09, 'square']]), LOUD);
  Snd.win = () => tones([[0, 392, 0.5, 0.16], [0.14, 494, 0.5, 0.16], [0.28, 587, 0.5, 0.16], [0.42, 784, 1.4, 0.2], [0.42, 587, 1.4, 0.1], [0.42, 988, 1.4, 0.08]], LOUD);
  Snd.lose = () => tones([[0, 330, 0.6, 0.16], [0.3, 277, 0.6, 0.16], [0.6, 220, 1.6, 0.18], [0.6, 165, 1.6, 0.12]], LOUD);

  // Switches the background track: 'menu', 'match' or null.
  Snd.music = function (which) {
    want = which;
    if (!Snd.ready) return;
    const on = which && Snd.musicOn;
    if (track && (!on || track.which !== which)) {
      const old = track;
      place[old.which] = old.currentTime;
      track = null;
      const iv = setInterval(() => { old.volume = Math.max(0, old.volume - 0.02); if (old.volume <= 0.01) { old.pause(); clearInterval(iv); } }, 70);
    }
    if (!on || track) return;
    const [file, loud] = MUSIC[which], vol = loud * LOUD, a = new Audio(src(file));
    a.which = which; a.loop = true; a.volume = 0;
    if (which !== 'war' && place[which]) a.currentTime = place[which];
    track = a;
    a.play().catch(() => {});
    const iv = setInterval(() => { if (track !== a || a.volume >= vol - 0.005) { clearInterval(iv); return; } a.volume = Math.min(vol, a.volume + vol / 25); }, 90);
  };
  Snd.toggle = function (what) {
    if (what === 'music') { Snd.musicOn = !Snd.musicOn; UG.store.set('solarsiege.music', Snd.musicOn ? '1' : '0'); Snd.music(want); }
    else { Snd.sfx = !Snd.sfx; UG.store.set('solarsiege.sfx', Snd.sfx ? '1' : '0'); if (Snd.sfx) Snd.play('click'); }
  };

  // How loud something at a place in space should be: full in view, silent far away or far zoomed out.
  function near(ren, x, y) {
    const c = ren.cam, half = Math.max(ren.cv.width, ren.cv.height) / 2 / c.z, d = Math.hypot(x - c.x, y - c.y) / half;
    return UG.clamp(1.35 - d * 0.75, 0, 1) * UG.clamp(0.3 + c.z * 0.5, 0.25, 1);
  }
  // Plays what just happened in the match. Every item is marked, so it sounds once.
  Snd.scan = function (g, ren) {
    for (const b of g.booms) {
      if (b.snd || b.t > g.tick) continue;
      b.snd = true;
      const v = near(ren, b.x, b.y);
      if (b.shield) Snd.play('shield', v);
      else if (b.nuke) Snd.play(b.key === 'hydrogen' ? 'boomH' : 'boomA', Math.max(0.35, v)); else Snd.play(b.r > 11 ? 'bigboom' : 'boom', v, b.r < 6 ? 1.25 : 1);
    }
    for (const s of g.shots) if (!s.snd) { s.snd = true; Snd.play('heavy', near(ren, s.x, s.y)); }
    // one sound for each salvo
    for (const q of g.shells) if (!q.snd && q.wait <= 0) { q.snd = true; if (!q.i) Snd.play(q.k === 'bolt' || q.k === 'pulse' ? 'shot' : 'heavy', near(ren, q.x, q.y) * { bolt: 0.7, pulse: 0.35, shell: 0.8, main: 1 }[q.k], { bolt: 1.1, pulse: 1.5, shell: 1, main: 0.6 }[q.k]); }
    for (const b of g.beams) if (!b.snd) { b.snd = true; Snd.play(b.flare ? 'scatter' : b.w > 6 ? 'orbital' : 'scatter', near(ren, b.tx, b.ty) * (b.flare ? 0.6 : 1), b.flare ? 0.7 : 1); }
    for (const q of g.zaps) {
      const age = g.tick - q.t0, v = Math.max(q.by === g.human ? 0.35 : 0, near(ren, q.tx, q.ty), near(ren, q.gun.x, q.gun.y) * 0.8);
      if (!q.snd) { q.snd = 1; Snd.play('gather', v); }
      if (q.snd === 1 && age >= UG.ZAP.charge) { q.snd = 2; Snd.play(q.key === 'orbital' ? 'orbital' : 'zap', v); }
    }
    for (const h of g.holes) if (!h.snd) { h.snd = true; const v = Math.max(0.3, near(ren, h.x, h.y)); Snd.play('hole', v); }
    for (const m of g.missiles) if (!m.snd) { m.snd = true; const l = { atomic: 'launchA', hydrogen: 'launchH', blackhole: 'launchB' }[m.key]; if (l) Snd.play(l, Math.max(m.owner === g.human ? 0.35 : 0, near(ren, m.x, m.y) * (m.owner === g.human ? 1 : 0.6))); }
    for (const s of g.ships) if (!s.snd) { s.snd = true; if (s.from === g.human) Snd.play('dropship'); }
    for (const f of g.floats) if (!f.snd) { f.snd = true; Snd.play('money', near(ren, f.x, f.y)); }
  };
})(window.UG);
