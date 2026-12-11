// Headless fuzz of the god powers: node test/godfuzz.js [seed] [ticks]
const path = require('path');
for (const f of ['world', 'agent', 'sim', 'save']) require(path.join(__dirname, '..', 'js', f + '.js'));
const AW = globalThis.AW;
const seed = parseInt(process.argv[2] || '1', 10), ticks = parseInt(process.argv[3] || '60000', 10);
let sim = new AW.Sim(seed); const r = AW.rng(seed + 99);
const K = ['obj:BERRY', 'obj:TREE', 'obj:BOULDER', 'obj:FIRE', 'obj:ORE', 'obj:TOADSTOOL', 'obj:CACTUS', 'gift:spear', 'gift:cookedmeat', 'gift:raft', 'gift:ingot', 'gift:clothes', 'ent:WOLF', 'ent:RABBIT', 'ent:FISH',
  'terr:LAKE', 'terr:SEA', 'terr:GRASS', 'terr:MOUNTAIN', 'terr:TUNDRA', 'terr:DESERT', 'terr:SWAMP', 'bolt', 'erase', 'heal', 'steal', 'cold', 'heat', 'night', 'day', 'bloom', 'wolves'];
let fired = 0; const t0 = Date.now();
for (let t = 0; t < ticks; t += 250) {
  sim.step(250);
  if (t < ticks * 0.7 && sim.bodies.length) for (let k = 0; k < 3; k++) {
    const b = sim.bodies[Math.floor(r() * sim.bodies.length)], kind = K[Math.floor(r() * K.length)];
    if (sim.world.god(kind, b.x + Math.floor(r() * 13) - 6, b.y + Math.floor(r() * 13) - 6)) fired++;
  }
  if (t % 20000 === 0 && t) sim = AW.Save.unpack(AW.Save.pack(sim)); // reloads in the middle of it all
  for (const b of sim.bodies) for (let k = 0; k < 5; k++) if (!isFinite(b.n[k])) throw new Error('NaN need ' + k);
}
const w = sim.world; let badFish = 0, badRab = 0;
for (const e of w.ents) { const tr = AW.TERR[w.terr[e.y * w.W + e.x]]; if (e.kind === 'FISH' && !tr.water) badFish++; if (e.kind === 'RABBIT' && !tr.walk) badRab++; }
console.log('fired', fired, 'day', w.day(), sim.tribes.map((t) => t.name.split(' ')[0] + ' ' + t.alive + (t.extinct ? ' EXT' : '') + ' rec' + t.recipes).join(', '));
console.log('ms/1000:', ((Date.now() - t0) / ticks * 1000).toFixed(0), 'fish on land:', badFish, 'rabbits in water:', badRab);
