// Headless fast-forward test: node test/headless.js [seed] [ticks] [chunk] [--journal]
const path = require('path');
for (const f of ['world', 'agent', 'sim']) require(path.join(__dirname, '..', 'js', f + '.js'));
const AW = globalThis.AW;
const seed = parseInt(process.argv[2] || '1', 10), ticks = parseInt(process.argv[3] || '60000', 10), chunk = parseInt(process.argv[4] || '10000', 10);
const sim = new AW.Sim(seed), w = sim.world;
const t0 = Date.now(); let tp = t0;
const line = (t) => t.name.split(' ')[0].padEnd(7) + ' pop=' + String(t.alive).padStart(2) + '(' + t.kids + 'k) b=' + t.born + ' d=' + t.deaths +
  ' st=' + AW.LADDER[t.stage][0].padEnd(11) + ' rec=' + t.recipes + ' disc=' + t.lore.stats.discoveries + ' huts=' + t.huts + ' sc=' + t.score +
  (t.extinct ? ' EXTINCT d' + t.extinctDay : '');
const reached = (t) => t.reached.map((v, k) => (k ? AW.LADDER[k][0].slice(0, 6) + '=' + (v ? (v / AW.DAY).toFixed(1) : '-') : '')).filter(Boolean).join(' ');
for (let t = 0; t < ticks; t += chunk) {
  sim.step(chunk);
  for (const b of sim.bodies) for (let k = 0; k < 5; k++) if (!isFinite(b.n[k])) throw new Error('NaN');
  console.log('t=' + (t + chunk) + ' day=' + w.day() + ' ' + (Date.now() - tp) + 'ms people=' + sim.bodies.length);
  tp = Date.now();
}
for (const t of sim.tribes) { console.log('  ' + line(t)); console.log('     reached(day): ' + reached(t)); }
console.log('ms/1000:', ((Date.now() - t0) / ticks * 1000).toFixed(0), 'seed', seed);
if (process.argv.includes('--journal')) for (const j of sim.journal.slice(-60)) console.log('d' + j.day, j.tribe, j.type, j.text);
