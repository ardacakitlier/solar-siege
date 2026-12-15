'use strict';
// Save / load: browser storage (autosave) and JSON files (to move a game to another computer).
(function (UG) {
  const KEY = 'uzaygenci.save.v2';
  const VERSION = 2;
  const PFIELDS = ['id', 'name', 'nameParts', 'color', 'isBot', 'persona', 'rebelOf', 'alive', 'spawned', 'eliminatedAt',
    'workers', 'troops', 'credits', 'army', 'tech', 'research', 'queue', 'planes', 'planeProg', 'maxArea'];

  function serialize(sim) {
    const players = [];
    for (let id = 1; id < sim.players.length; id++) {
      const p = sim.players[id];
      const o = {};
      for (const f of PFIELDS) o[f] = p[f];
      // whatever is out in the field comes home in the save
      for (const b of sim.boats) if (b.owner === id) o.troops += b.troops;
      for (const m of sim.missiles) if (m.owner === id) o.credits += UG.C.MISSILE_COST;
      for (const m of sim.missions) if (m.owner === id) { o.planes += m.planes; o.troops += m.troops || 0; }
      o.ai = p.ai ? { buildIdx: p.ai.buildIdx } : null;
      players.push(o);
    }
    return {
      game: 'uzaygenci', v: VERSION, version: UG.VERSION, savedAt: Date.now(),
      settings: sim.settings, time: sim.time, tickN: sim.tickN, phase: sim.phase,
      protectionLeft: sim.protectionLeft, rng: sim.rng.s, won: sim.won,
      players,
      structs: Array.from(sim.structs.values()).map(s => [s.type, s.cell, s.owner, s.built ? 1 : 0, +s.prog.toFixed(3), +s.cd.toFixed(1), s.by]),
      attacks: sim.attacks.filter(a => !a.done).map(a => [a.attacker, a.target, Math.floor(a.troops), a.base]),
      owner: UG.bytesToB64(new Uint8Array(sim.owner.buffer))
    };
  }

  function restore(obj, world) {
    if (!obj || obj.game !== 'uzaygenci') throw new Error('bad save');
    if (obj.v !== VERSION) throw new Error('old save');
    const sim = new UG.Sim(world, obj.settings);
    const bytes = UG.b64ToBytes(obj.owner);
    if (bytes.length !== world.N * 2) throw new Error('bad map');
    sim.owner.set(new Uint16Array(bytes.buffer));
    for (const o of obj.players) {
      const p = UG.newPlayer(o.id, { name: o.name, nameParts: o.nameParts, color: o.color, isBot: o.isBot, persona: o.persona, rebelOf: o.rebelOf });
      if (p.isBot) UG.AI.init(sim, p);
      for (const f of PFIELDS) if (o[f] !== undefined) p[f] = o[f];
      p.tech = Object.assign({}, p.tech, o.tech || {});
      p.queue = o.queue || [];
      p.rgb = UG.hexToRgb(p.color);
      if (p.ai && o.ai) p.ai.buildIdx = o.ai.buildIdx || 0;
      sim.players.push(p);
    }
    sim.recomputeTerritory();
    sim.time = obj.time; sim.tickN = obj.tickN; sim.phase = obj.phase;
    sim.protectionLeft = obj.protectionLeft; sim.rng.s = obj.rng; sim.won = obj.won;
    for (const p of sim.players) if (p && p.ai) p.ai.next = sim.time + 1 + sim.rng.next() * 2;
    for (const s of obj.structs) {
      const st = sim.addStruct(s[2], s[0], s[1], !!s[3], s[6]);
      st.prog = s[4]; st.cd = s[5];
    }
    for (let id = 1; id < sim.players.length; id++) sim.recount(id);
    for (const a of obj.attacks) {
      const P = sim.players[a[0]];
      if (!P || !P.alive) continue;
      P.troops += a[2];
      sim.startAttack(a[0], a[1], a[2], a[3]);
    }
    sim.perSecond();
    // fill in capacity / income for display without advancing time
    for (let id = 1; id < sim.players.length; id++) if (sim.players[id].alive) sim.econ(sim.players[id], 0);
    return sim;
  }

  UG.Save = {
    KEY,
    serialize, restore,
    hasLocal() { return !!UG.store.get(KEY); },
    writeLocal(sim) { return UG.store.set(KEY, JSON.stringify(serialize(sim))); },
    readLocal(world) {
      const s = UG.store.get(KEY);
      if (!s) return null;
      return restore(JSON.parse(s), world);
    },
    exportFile(sim) {
      const blob = new Blob([JSON.stringify(serialize(sim))], { type: 'application/json' });
      const a = document.createElement('a');
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      a.download = `uzay-genci-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
      a.href = URL.createObjectURL(blob);
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    },
    readFile(file, world, cb) {
      const r = new FileReader();
      r.onload = () => {
        try { cb(null, restore(JSON.parse(r.result), world)); } catch (e) { cb(e); }
      };
      r.onerror = () => cb(r.error || new Error('read'));
      r.readAsText(file);
    }
  };
})(window.UG);
