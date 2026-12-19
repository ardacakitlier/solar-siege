'use strict';
// Renders the pictures of buildings, ships and missiles: node tools/make.js [names]
// With names (factory, ships, ...) only those are made again. Writes img/*.png and js/atlas.js.
// Every picture comes in two parts: the colours, and the parts that take the owner's colour.
const { Worker, isMainThread, parentPort } = require('worker_threads'), os = require('os'), fs = require('fs'), path = require('path');
const T = require('./scene.js'), B = require('./buildings.js'), S = 3, DIRS = 32, TAU = Math.PI * 2;
// kind: the letter its pictures start with, how many levels, the frame
const SITE = {
  factory: ['f', 5, { w: 78, h: 68, ax: 37, ay: 42 }], silo: ['s', 5, { w: 72, h: 60, ax: 35, ay: 37 }], laser: ['l', 1, { w: 76, h: 66, ax: 37, ay: 41 }],
  colony: ['h', 5, { w: 78, h: 72, ax: 39, ay: 46 }], station: ['p', 5, { w: 80, h: 66, ax: 40, ay: 40 }], defense: ['d', 1, { w: 56, h: 50, ax: 27, ay: 29 }],
  mdefense: ['a', 5, { w: 72, h: 64, ax: 35, ay: 41 }], shield: ['g', 3, { w: 62, h: 60, ax: 30, ay: 37 }], miner: ['m', 5, { w: 78, h: 62, ax: 39, ay: 38 }]
};
// name, picture file, what to build, the frame it is laid over
const jobs = [];
for (const k in SITE) {
  const [c, n, box] = SITE[k]; if (k === 'laser') continue;
  for (let l = 1; l <= n; l++) { const j = { sheet: k, n: c + l, a: [l, {}], k, box }; jobs.push(j); if (k === 'silo') { [0.35, 0.7, 1].forEach((q, i) => jobs.push(Object.assign({}, j, { n: 's' + l + 'o' + (i + 1), a: [l, { q }], on: 's' + l }))); jobs.push(Object.assign({}, j, { n: 's' + l + 'e', a: [l, { q: 1, empty: true }], on: 's' + l })); } }
}
jobs.push({ sheet: 'laser', k: 'laser', n: 'l', a: [{}], box: SITE.laser[2] }); for (let i = 0; i < DIRS; i++) jobs.push({ sheet: 'laser', k: 'laser', n: 'l' + i, a: [{ a: i / DIRS * TAU }], on: 'l', box: SITE.laser[2] });
for (const k in B.FLY) { const f = B.FLY[k]; for (let v = 0; v < (f.n || 1); v++) for (let i = 0; i < f.dirs; i++) jobs.push({ sheet: f.sheet, k, fly: true, n: k + v + '_' + i, a: [i / f.dirs * TAU - (f.ground ? 0 : T.YAW), v], s: f.s, box: Object.assign({ fly: !f.ground }, f.ground ? { yaw: 0 } : null, f.box) }); }
const build = j => (j.fly ? B.FLY[j.k].make(...j.a) : B[j.k](...j.a));

if (!isMainThread) {
  parentPort.on('message', i => { if (i < 0) process.exit(0); const j = jobs[i], r = T.render(build(j).m, Object.assign({ s: j.s || S, ss: 4, ao: 5 }, j.box)); parentPort.postMessage({ i, w: r.w, h: r.h, base: r.base, team: r.team }); });
} else {
  const only = process.argv.slice(2), area = j => j.box.w * j.box.h * (j.s || S) ** 2;
  // the big ones first, so that the last worker does not hold up the rest
  const todo = jobs.map((j, i) => i).filter(i => !only.length || only.includes(jobs[i].sheet)).sort((a, b) => area(jobs[b]) - area(jobs[a])), got = {}, n = Math.min(Math.max(2, os.cpus().length - 4), todo.length), t0 = Date.now();
  let next = 0, left = todo.length;
  for (let k = 0; k < n; k++) { const w = new Worker(__filename); const go = () => (next < todo.length ? w.postMessage(todo[next++]) : w.postMessage(-1)); w.on('message', r => { got[jobs[r.i].n] = Object.assign(r, { j: jobs[r.i] }); go(); if (!--left) pack(); }); w.on('error', e => { console.error(e); process.exit(1); }); go(); }
  // keeps only what differs from the frame below, with the see-through parts worked out so that both together give the new picture
  function over(a, b) {
    const N = a.w * a.h, base = new Uint8ClampedArray(N * 4), team = new Uint8ClampedArray(N * 4);
    for (let o = 0; o < N * 4; o += 4) {
      let d = 0; for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(a.base[o + c] - b.base[o + c]), Math.abs(a.team[o + c] - b.team[o + c]));
      if (d < 5) continue;
      const A = a.base[o + 3] / 255, Q = b.base[o + 3] / 255, n = Q > 0.996 ? 1 : Math.max(0, (A - Q) / (1 - Q));
      if (n < 0.01) continue;
      for (let c = 0; c < 3; c++) base[o + c] = n === 1 ? a.base[o + c] : (a.base[o + c] * A - b.base[o + c] * Q * (1 - n)) / n;
      base[o + 3] = n * 255; for (let c = 0; c < 4; c++) team[o + c] = a.team[o + c];
    }
    return { w: a.w, h: a.h, base, team, j: a.j };
  }
  function trim(p, px) { let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (px[(y * p.w + x) * 4 + 3] > 3) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? [0, 0, 1, 1] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1]; }
  const round = v => (Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, round(q)])) : typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  function pack() {
    const file = path.join(__dirname, '../js/atlas.js'), old = only.length && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8').match(/ATLAS = (\{.*\});/s)[1]) : {};
    const out = { s: S, dirs: DIRS, img: [], f: {}, at: { fly: {} } }, sheets = [...new Set(jobs.map(j => j.sheet))], names = new Set(jobs.map(j => j.n)); out.img = sheets;
    for (const n in old.f || {}) if (names.has(n)) out.f[n] = old.f[n];
    for (const k of sheets) {
      if (only.length && !only.includes(k)) continue;
      const list = []; for (const n in got) { let p = got[n]; if (p.j.sheet !== k) continue; delete out.f[n]; if (p.j.on) p = over(p, got[p.j.on]); for (const [q, px] of [['b', p.base], ['t', p.team]]) list.push({ n, q, p, px, r: trim(p, px) }); }
      list.sort((a, b) => b.r[3] - a.r[3]); const W = 1600; let x = 0, y = 0, h = 0;
      for (const e of list) { if (x + e.r[2] + 1 > W) { x = 0; y += h + 1; h = 0; } e.x = x; e.y = y; x += e.r[2] + 1; h = Math.max(h, e.r[3]); }
      const Hh = y + h, px = Buffer.alloc(W * Hh * 4);
      for (const e of list) {
        for (let j = 0; j < e.r[3]; j++) for (let i = 0; i < e.r[2]; i++) { const s = ((e.r[1] + j) * e.p.w + e.r[0] + i) * 4, d = ((e.y + j) * W + e.x + i) * 4; if (e.px[s + 3] < 4) continue; for (let c = 0; c < 4; c++) px[d + c] = e.px[s + c]; }
        const z = e.p.j, q = z.s || S, f = out.f[e.n] || (out.f[e.n] = { i: k }); if (z.s) f.s = z.s; f[e.q] = [e.x, e.y, e.r[2], e.r[3], Math.round(e.r[0] - z.box.ax * q), Math.round(e.r[1] - z.box.ay * q)];
      }
      const to = path.join(__dirname, '../img/' + k + '.png'); T.png(to, W, Hh, px); console.log(k, W + 'x' + Hh, (fs.statSync(to).size / 1024 | 0) + ' KB');
    }
    // where smoke, lamps and beams belong, in model units from the foot
    const at = out.at;
    for (const k in SITE) { if (k === 'laser') continue; at[k] = []; for (let l = 1; l <= SITE[k][1]; l++) { const r = B[k](l); delete r.m; at[k].push(round(r)); } }
    at.laser = { cells: round(B.laser({}).cells), mid: round(B.laser.mid), tip: Array.from({ length: DIRS }, (_, i) => round(B.laser.tip(i / DIRS * TAU))) };
    for (const k in B.FLY) { const f = B.FLY[k]; at.fly[k] = { dirs: f.dirs, n: f.n || 1, len: f.len, eng: f.eng, tip: f.tip || [f.len / 2, 0, 3] }; }
    fs.writeFileSync(file, "'use strict';\n// Made by tools/make.js: where each picture lies in img/*.png.\n(window.UG = window.UG || {}).ATLAS = " + JSON.stringify(out) + ';\n');
    console.log('done in', ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
}
