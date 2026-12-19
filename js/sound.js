'use strict';
// Sounds and music. Plain audio elements, so it also works when index.html is opened from disk.
(function (UG) {
  // name: [files to pick from, loudness, seconds to keep (0 = all), least ms between two plays]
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
    attack: [['switch_003'], 0.6, 0, 120],
    warn: [['error_007'], 0.35, 0, 1500],
    conquer: [['confirmation_004'], 0.35, 0, 700],
    offer: [['question_002'], 0.3, 0, 0],
    ally: [['confirmation_003'], 0.45, 0, 0],
    betray: [['error_006'], 0.6, 0, 0],
    money: [['glass_003'], 0.07, 0, 700],
    dropship: [['thrusterFire_002'], 0.3, 1.4, 300],
    launch: [['thrusterFire_003'], 0.45, 2.6, 300],
    shot: [['laserSmall_000', 'laserSmall_001', 'laserSmall_002'], 0.6, 0, 110],
    heavy: [['laserLarge_000', 'laserLarge_001'], 0.4, 0, 150],
    scatter: [['laserRetro_004'], 0.4, 0, 60],
    orbital: [['laserLarge_003'], 0.7, 0, 200],
    boom: [['explosionCrunch_000', 'explosionCrunch_002'], 0.35, 0, 120],
    bigboom: [['explosionCrunch_003', 'explosionCrunch_004'], 0.55, 0, 200],
    nuke: [['lowFrequency_explosion_000'], 1, 0, 300],
    quake: [['lowFrequency_explosion_001'], 0.8, 0, 300],
    shield: [['forceField_002'], 0.35, 0, 200],
    hole: [['forceField_001'], 0.45, 0, 500],
    charge: [['spaceEngineLow_003'], 0.28, 4.6, 1000]
  };
  const MUSIC = { menu: ['music-menu', 0.6], match: ['music-match', 0.5] };
  const pool = {}, last = {};
  const Snd = UG.Snd = { sfx: UG.store.get('solarsiege.sfx') !== '0', musicOn: UG.store.get('solarsiege.music') !== '0', ready: false };
  let track = null, want = 'menu', ctx = null;

  // Browsers only allow sound after the first click or key.
  Snd.wake = function () {
    if (Snd.ready) return;
    Snd.ready = true;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
    Snd.music(want);
  };
  function voice(file) {
    const list = pool[file] || (pool[file] = []);
    let a = list.find(x => x.ended || x.paused);
    if (!a && list.length < 4) { a = new Audio('snd/' + file + '.ogg'); list.push(a); }
    return a;
  }
  // vol: 0 to 1 on top of the sound's own loudness. rate: speed and pitch.
  Snd.play = function (name, vol, rate) {
    const d = S[name], now = performance.now();
    if (!Snd.ready || !Snd.sfx || !d || now - (last[name] || -1e9) < d[3]) return false;
    const v = d[1] * (vol == null ? 1 : vol);
    if (v < 0.01) return false;
    const a = voice(d[0][Math.floor(Math.random() * d[0].length)]);
    if (!a) return false;
    last[name] = now;
    clearInterval(a.fade);
    a.currentTime = 0;
    a.volume = Math.min(1, v);
    a.preservesPitch = false;
    a.playbackRate = (rate || 1) * (0.95 + Math.random() * 0.1);
    a.play().catch(() => {});
    if (d[2]) {
      const t0 = now, full = a.volume;
      a.fade = setInterval(() => {
        const f = (performance.now() - t0) / (d[2] * 1000);
        if (f >= 1) { clearInterval(a.fade); a.pause(); } else a.volume = full * (f < 0.5 ? 1 : 2 - f * 2);
      }, 60);
    }
    return true;
  };
  // Simple tones made on the spot: [start, frequency, length, loudness, kind]
  function tones(list) {
    if (!Snd.ready || !Snd.sfx || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    for (const [at, f, len, v, kind] of list) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = kind || 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + len + 0.05);
    }
  }
  Snd.siren = () => tones([0, 1, 2].flatMap(i => [[i * 0.5, 660, 0.24, 0.09, 'square'], [i * 0.5 + 0.25, 495, 0.24, 0.09, 'square']]));
  Snd.win = () => tones([[0, 392, 0.5, 0.16], [0.14, 494, 0.5, 0.16], [0.28, 587, 0.5, 0.16], [0.42, 784, 1.4, 0.2], [0.42, 587, 1.4, 0.1], [0.42, 988, 1.4, 0.08]]);
  Snd.lose = () => tones([[0, 330, 0.6, 0.16], [0.3, 277, 0.6, 0.16], [0.6, 220, 1.6, 0.18], [0.6, 165, 1.6, 0.12]]);

  // Switches the background track: 'menu', 'match' or null.
  Snd.music = function (which) {
    want = which;
    if (!Snd.ready) return;
    const on = which && Snd.musicOn;
    if (track && (!on || track.which !== which)) {
      const old = track;
      track = null;
      const iv = setInterval(() => { old.volume = Math.max(0, old.volume - 0.03); if (old.volume <= 0.01) { old.pause(); clearInterval(iv); } }, 70);
    }
    if (!on || track) return;
    const [file, vol] = MUSIC[which], a = new Audio('snd/' + file + '.ogg');
    a.which = which; a.loop = true; a.volume = 0;
    track = a;
    a.play().catch(() => {});
    const iv = setInterval(() => { if (track !== a || a.volume >= vol - 0.02) { clearInterval(iv); return; } a.volume = Math.min(vol, a.volume + 0.02); }, 90);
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
      if (b.snd) continue;
      b.snd = true;
      const v = near(ren, b.x, b.y);
      if (b.shield) Snd.play('shield', v);
      else if (b.nuke) { Snd.play('nuke', Math.max(0.35, v)); Snd.play('bigboom', v); } else Snd.play(b.r > 11 ? 'bigboom' : 'boom', v, b.r < 6 ? 1.25 : 1);
    }
    for (const s of g.shots) if (!s.snd) { s.snd = true; Snd.play(s.big ? 'heavy' : 'shot', near(ren, s.x, s.y) * (s.k === 'drone' ? 0.4 : 1), s.k === 'drone' ? 1.5 : 1); }
    for (const b of g.beams) if (!b.snd) { b.snd = true; Snd.play(b.flare ? 'scatter' : b.w > 6 ? 'orbital' : 'scatter', near(ren, b.tx, b.ty) * (b.flare ? 0.6 : 1), b.flare ? 0.7 : 1); }
    for (const h of g.holes) if (!h.snd) { h.snd = true; const v = Math.max(0.3, near(ren, h.x, h.y)); Snd.play('hole', v, 0.5); Snd.play('quake', v, 0.6); }
    for (const m of g.missiles) if (!m.snd) { m.snd = true; if (m.key !== 'meteor') Snd.play('launch', near(ren, m.x, m.y) * (m.owner === g.human ? 1 : 0.6), m.key === 'atomic' ? 1.1 : 0.85); }
    for (const s of g.ships) if (!s.snd) { s.snd = true; if (s.from === g.human) Snd.play('dropship'); }
    for (const f of g.floats) if (!f.snd) { f.snd = true; Snd.play('money', near(ren, f.x, f.y)); }
  };
})(window.UG);
