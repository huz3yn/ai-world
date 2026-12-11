/* sim.js — the world, its tribes, their towns and their people. Fixed-step, independent of rendering. */
(function (G) {
'use strict';
const AW = G.AW;
const { DAY, GROW } = AW;

const TRIBE_DEFS = [
  { key: 'strong', name: 'Qaya qəbiləsi', trait: 'Güclülər', color: '#ef7a4f', body: '#f2b9a2' },
  { key: 'smart', name: 'Bayquş qəbiləsi', trait: 'Ağıllılar', color: '#a58dff', body: '#cfc3ff' },
  { key: 'fast', name: 'Ceyran qəbiləsi', trait: 'Sürətlilər', color: '#e9c63c', body: '#f4e39a' },
];
const NAMES = ['Aysel', 'Tural', 'Nərmin', 'Elvin', 'Ləman', 'Orxan', 'Günay', 'Kənan', 'Səbinə', 'Ruslan', 'Aynur', 'Elçin', 'Fidan', 'Murad', 'Lalə',
  'Rəşad', 'Nigar', 'Vüsal', 'Sevinc', 'Emin', 'Aytən', 'Cavid', 'Ülviyyə', 'Samir', 'Könül', 'Fərid', 'Aygün', 'Nihad', 'Gülnar', 'Toğrul', 'İlahə',
  'Anar', 'Şəbnəm', 'Ramil', 'Zəhra', 'Elnur', 'Xədicə', 'Tərlan', 'Mələk', 'Babək', 'Sona', 'Coşqun', 'Arzu', 'Qorxmaz', 'Nərgiz', 'Polad', 'Turan',
  'Ayla', 'Ceyhun', 'Ülkər', 'Bəhruz', 'Dilarə', 'Səməd', 'Gülay', 'Azər', 'Pərvin', 'Yusif', 'Mehriban', 'Ilqar', 'Aysu', 'Rauf', 'Dəniz', 'Oqtay'];
const TOWN_NAMES = ['Bulaq', 'Yurd', 'Dərə', 'Təpə', 'Oba', 'Qala', 'Yaylaq', 'Çeşmə', 'Qışlaq', 'Göyçə', 'Ağtala', 'Sarıyer', 'Daşlı', 'Söyüdlü',
  'Çinarlı', 'Qumlu', 'Gölkənar', 'Meşəli', 'Duzdağ', 'Kürdə', 'Ulubağ', 'Gəncə', 'Ərkən', 'Tülkülü'];
const anyTown = (t, f) => { for (const c of t.towns) if (c.pop > 0 && f(c)) return true; return false; };
const liveTowns = (t) => t.towns.filter((c) => c.pop > 0).length;
// development stages: the first ones are read from what a tribe has learned, the later ones from how it lives
const LADDER = [
  ['Oyanış', () => true],
  ['Toplayıcı', (L) => { for (const st of L.acts.values()) if (st.type === 'eat' && st.okN && st.d[0] > 0) return true; return false; }],
  ['İlk ixtira', (L) => L.recipeFor.size > 0],
  ['Alət ustası', (L) => L.itemSet.has('axe') || L.itemSet.has('spear') || L.itemSet.has('pickaxe')],
  ['Od sahibi', (L) => L.creates.has('o:FIRE')],
  ['Aşpaz', (L) => L.itemSet.has('cookedmeat') || L.itemSet.has('cookedfish')],
  ['Dulusçu', (L) => L.itemSet.has('pot')],
  ['Ev sahibi', (L) => L.creates.has('o:HUT')],
  ['Dənizçi', (L) => !!L.crossed],
  ['Mis dövrü', (L) => L.itemSet.has('ingot')],
  ['Əkinçi', (L) => !!(L.grows && L.grows.size)],
  ['Çörəkçi', (L) => L.itemSet.has('bread')],
  ['Kənd', (L, t) => anyTown(t, (c) => c.pop >= 20 && c.huts + c.houses >= 4)],
  ['Bənna', (L) => L.creates.has('o:HOUSE')],
  ['Qəsəbə', (L, t) => anyTown(t, (c) => c.pop >= 32 && c.houses >= 3 && c.wells >= 1)],
  ['Yeni məskən', (L, t) => liveTowns(t) >= 2],
  ['Şəhər', (L, t) => anyTown(t, (c) => c.pop >= 50 && c.houses >= 6 && c.wells >= 1)],
  ['Dövlət', (L, t) => liveTowns(t) >= 3 && t.alive >= 90 && anyTown(t, (c) => c.pop >= 50 && c.houses >= 6)],
];
const MAX_TRIBE = 120, MAX_ALL = 330; // keeps the browser fast enough
const HUT_BEDS = 3, HOUSE_BEDS = 6;
const baseBeds = () => AW.TUNE.beds;

class Sim {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.journal = []; this.journalVersion = 0;
    this.world = new AW.World(this.seed);
    const w = this.world, r = AW.rng(this.seed ^ 0x7a11be);
    this.rnd = r;
    this.bodies = []; this.minds = []; this.history = []; this.histStep = 600;
    this.townNames = 0;
    // which tribe gets which home site changes from world to world
    const order = [0, 1, 2]; for (let k = 2; k > 0; k--) { const j = Math.floor(r() * (k + 1)); const t = order[k]; order[k] = order[j]; order[j] = t; }
    this.tribes = TRIBE_DEFS.map((d, k) => {
      const t = {
        id: k, key: d.key, name: d.name, trait: d.trait, color: d.color, body: d.body, settled: false, towns: [], lastColony: 0,
        lore: new AW.Lore(w.W, w.H), alive: 0, kids: 0, born: 0, deaths: 0, start: 0, stage: 0, huts: 0, houses: 0, wells: 0, score: 0, extinct: false, reached: [0],
      };
      t.camp = this.newTown(t, w.sites[order[k]].x, w.sites[order[k]].y); // the first town, later the capital
      return t;
    });
    this.usedNames = new Set();
    w.bodies = this.bodies;
    for (const t of this.tribes) {
      const cnt = 8 + Math.floor(r() * 3);
      t.start = cnt;
      for (let k = 0; k < cnt; k++) {
        const p = w.freeNear(t.camp.x + Math.floor(r() * 5) - 2, t.camp.y + Math.floor(r() * 5) - 2);
        this.addPerson(t, p.x, p.y, Math.floor(DAY * (4 + r() * 12)), 0);
      }
      this.log('birth', t.name + ' ' + cnt + ' nəfərlə dünyaya göz açdı. Heç nə bilmirlər.', t.id);
    }
    w.bodies = this.bodies;
    this.count(); this.score();
  }
  newTown(t, x, y) {
    const c = { id: t.towns.length, tribe: t.id, name: TOWN_NAMES[this.townNames++ % TOWN_NAMES.length], x, y, founded: this.world.time, pop: 0, kids: 0, beds: baseBeds(), huts: 0, houses: 0, wells: 0 };
    t.towns.push(c);
    return c;
  }
  pickName() {
    const r = this.rnd;
    for (let k = 0; k < 20; k++) { const nm = NAMES[Math.floor(r() * NAMES.length)]; if (!this.usedNames.has(nm)) { this.usedNames.add(nm); return nm; } }
    return NAMES[Math.floor(r() * NAMES.length)] + ' ' + (this.usedNames.size + 1);
  }
  addPerson(t, x, y, ageTicks, town) {
    const w = this.world, b = w.makeBody(x, y, t.id, t.key, this.pickName(), ageTicks);
    b.town = town;
    this.bodies.push(b);
    const m = new AW.Mind(this, b, t.lore, t.towns[town]);
    this.minds.push(m);
    return m;
  }
  log(type, text, tribe) {
    const w = this.world;
    this.journal.push({ t: w ? w.time : 0, day: w ? w.day() : 1, type, text, tribe: tribe === undefined ? -1 : tribe });
    if (this.journal.length > 700) this.journal.splice(0, 100);
    this.journalVersion++;
  }
  step(n) {
    n = n || 1;
    const w = this.world;
    for (let i = 0; i < n; i++) {
      const ms = this.minds;
      for (let k = 0; k < ms.length; k++) ms[k].tick();
      w.tick(this.bodies);
      this.life();
    }
    if (w.fx.length > 60) w.fx.splice(0, w.fx.length - 60);
  }
  // deaths, growing up, births, new towns, the score race
  life() {
    const w = this.world, tm = w.time;
    let gone = false;
    for (let k = this.bodies.length - 1; k >= 0; k--) {
      const b = this.bodies[k], t = this.tribes[b.tribe];
      if (b.grewUp) { b.grewUp = false; if (this.bodies.length < 60) this.log('see', b.name + ' böyüdü, artıq yetkindir', t.id); }
      if (b.alive) continue;
      t.deaths++; gone = true;
      if (b.diedAt.cause === 'aclıq') { const c = t.towns[b.town] || t.camp; c.hungry = this.world.time; } // a town that starves has no room for more mouths for a while
      this.log('death', b.name + ' öldü (' + b.diedAt.cause + '), ' + Math.max(1, Math.round(b.diedAt.age / DAY)) + ' günlük idi', t.id);
      this.bodies.splice(k, 1);
    }
    if (gone) this.minds = this.minds.filter((m) => m.b.alive);
    if (tm % 60 === 0) this.count();
    if (tm % 300 === 0) for (const t of this.tribes) this.births(t);
    if (tm % 300 === 150) this.score();
    if (tm % 1200 === 600) for (const t of this.tribes) this.colony(t);
    if (tm % this.histStep === 0) {
      this.history.push({ t: tm, s: this.tribes.map((t) => t.score) });
      if (this.history.length > 400) { this.history = this.history.filter((_, i) => i % 2 === 0); this.histStep *= 2; }
    }
  }
  count() {
    for (const t of this.tribes) { t.alive = 0; t.kids = 0; for (const c of t.towns) { c.pop = 0; c.kids = 0; } }
    for (const b of this.bodies) { const t = this.tribes[b.tribe], c = t.towns[b.town] || t.towns[0]; t.alive++; c.pop++; if (b.child) { t.kids++; c.kids++; } }
    for (const t of this.tribes) if (!t.alive && !t.extinct) { t.extinct = true; t.extinctDay = this.world.day(); this.log('death', t.name + ' tükəndi. Heç kim qalmadı.', t.id); }
  }
  // a child is born where there is a free bed and the parents are fed
  births(t) {
    if (t.extinct || t.alive >= MAX_TRIBE || this.bodies.length >= MAX_ALL) return;
    const w = this.world, tm = w.time, r = this.rnd;
    const adults = this.bodies.filter((b) => b.tribe === t.id && !b.child && b.alive);
    if (adults.length < 2) return;
    let made = 0;
    for (const b of adults) {
      const c = t.towns[b.town] || t.camp;
      if (c.pop >= c.beds || (c.hungry && tm - c.hungry < DAY * 1.5)) continue;
      if (tm - b.lastBirth < DAY * 2.5 || b.n[0] < 50 || b.n[1] < 50 || b.n[4] < 60 || tm - b.born > b.life * 0.8) continue;
      if (!adults.some((o) => o !== b && Math.max(Math.abs(o.x - b.x), Math.abs(o.y - b.y)) <= 3)) continue;
      const home = w.structNear(b.x, b.y);
      if (r() > (home === 'HOUSE' ? 0.35 : home === 'HUT' ? 0.3 : 0.1)) continue;
      const p = w.freeNear(b.x, b.y);
      const m = this.addPerson(t, p.x, p.y, 0, c.id);
      m.b.n = [80, 80, 90, 60, 100];
      b.lastBirth = tm; t.born++; c.pop++;
      if (this.bodies.length < 80 || r() < 0.25) this.log('birth', b.name + ' övlad dünyaya gətirdi: ' + m.b.name + (home === 'HOUSE' ? ' (evdə)' : home === 'HUT' ? ' (daxmada)' : '') + ', ' + c.name, t.id);
      this.count();
      if (++made >= 2 || t.alive >= MAX_TRIBE) return;
    }
  }
  // a crowded town sends a group off to settle a good place the tribe has seen
  colony(t) {
    if (t.extinct || !t.lore.creates.has('o:HUT') || liveTowns(t) >= 6 || this.world.time - t.lastColony < DAY * 2) return;
    const w = this.world, W = w.W;
    let from = null;
    for (const c of t.towns) if (c.pop >= 28 && (c.pop >= c.beds - 1 || c.pop >= 70) && (!from || c.pop > from.pop)) from = c;
    if (!from) return;
    let site = null; for (let relax = 0; relax <= 3 && !site; relax++) site = this.findSite(t, from, relax);
    if (!site) return;
    const town = this.newTown(t, site.x, site.y);
    const mates = this.bodies.filter((b) => b.tribe === t.id && b.town === from.id && b.alive);
    const adults = mates.filter((b) => !b.child), kids = mates.filter((b) => b.child);
    const go = Math.min(30, Math.max(8, Math.floor(from.pop * 0.3)));
    let moved = 0;
    const take = (b) => { b.town = town.id; const m = this.minds.find((x) => x.b === b); if (m) { m.camp = town; m.step = null; m.busy = 0; m.frontier = -1; } moved++; };
    for (let k = adults.length - 1; k >= 0 && moved < go; k -= 2) take(adults[k]);
    for (let k = 0, kn = 0; k < kids.length && kn < Math.ceil(go / 3); k += 2, kn++) take(kids[k]);
    t.lastColony = w.time;
    this.count();
    this.log('build', t.name + ': ' + moved + ' nəfər ' + from.name + ' məskənindən köçüb yeni yurd saldı — ' + town.name, t.id);
  }
  findSite(t, from, relax) { // relax 0..3: a crowded tribe settles for less ideal land
    const r = relax || 0;
    const w = this.world, W = w.W, H = w.H, ex = t.lore.explored, T = AW.T;
    const land = this.landOf(from);
    let best = null, bs = -1e9;
    for (let y = 6; y < H - 6; y += 3) for (let x = 6; x < W - 6; x += 3) {
      const i = y * W + x, tt = w.terr[i];
      if (!ex[i] || (tt !== T.GRASS && tt !== T.FOREST) || land[i] !== 1) continue; // only places the tribe has seen and can walk to
      const df = Math.max(Math.abs(x - from.x), Math.abs(y - from.y));
      if (df < 24 - r * 3 || df > 80 + r * 10) continue;
      let near = 1e9;
      for (const o of this.tribes) for (const c of o.towns) if (c.pop > 0 || o === t) near = Math.min(near, Math.max(Math.abs(x - c.x), Math.abs(y - c.y)));
      if (near < 22 - r * 3) continue;
      if (!w.nearTerr(x, y, T.LAKE, 6 + r * 3) || !w.nearTerr(x, y, T.FOREST, 8 + r * 3) || w.nearTerr(x, y, T.TUNDRA, 10 - r * 3) || w.nearTerr(x, y, T.DESERT, 6 - r * 2)) continue;
      const s = -df * 0.5 + Math.min(near, 40) * 0.3;
      if (s > bs) { bs = s; best = { x, y }; }
    }
    return best;
  }
  landOf(c) { // walkable land connected to a town (cached per call site; cheap enough once a game-day)
    const w = this.world, W = w.W, H = w.H, n = W * H, m = new Uint8Array(n), q = [c.y * W + c.x];
    m[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, y = (i - x) / W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx; if (m[j] || !AW.TERR[w.terr[j]].walk) continue;
        m[j] = 1; q.push(j);
      }
    }
    return m;
  }
  score() {
    const w = this.world, O = AW.O;
    for (const t of this.tribes) { t.huts = 0; t.houses = 0; t.wells = 0; t.fires = 0; for (const c of t.towns) { c.huts = 0; c.houses = 0; c.wells = 0; } }
    for (const [i, id] of w.owner) {
      const o = w.obj[i], t = this.tribes[id];
      if (o !== O.HUT && o !== O.HOUSE && o !== O.WELL) { if (o === O.FIRE) t.fires++; continue; }
      const x = i % w.W, y = Math.floor(i / w.W);
      let tc = null, bd = 13; // a building belongs to the nearest town of its tribe
      for (const c of t.towns) { const d = Math.max(Math.abs(c.x - x), Math.abs(c.y - y)); if (d < bd) { bd = d; tc = c; } }
      if (o === O.HUT) t.huts++; else if (o === O.HOUSE) t.houses++; else t.wells++;
      if (!tc) continue;
      if (o === O.HUT) tc.huts++; else if (o === O.HOUSE) tc.houses++; else tc.wells++;
    }
    for (const t of this.tribes) {
      for (const c of t.towns) c.beds = baseBeds() + c.huts * HUT_BEDS + c.houses * HOUSE_BEDS;
      const L = t.lore;
      let st = 0; for (let k = 0; k < LADDER.length; k++) if (t.reached[k] || LADDER[k][1](L, t)) st = k;
      for (let k = 1; k < LADDER.length; k++) if (!t.reached[k] && LADDER[k][1](L, t)) { t.reached[k] = w.time; if (k > t.stage) this.log('build', t.name + ' yeni pilləyə çatdı: ' + LADDER[k][0], t.id); }
      t.stage = Math.max(t.stage, st);
      let rec = 0; for (const v of L.recipes.values()) if (v) rec++;
      t.recipes = rec;
      if (!t.settled && t.huts) {
        t.settled = true;
        let bi = -1, bd = 1e9; // the first camp moves to its first hut
        for (const [i, id] of w.owner) if (id === t.id && w.obj[i] === O.HUT) { const d = Math.max(Math.abs(i % w.W - t.camp.x), Math.abs(Math.floor(i / w.W) - t.camp.y)); if (d < bd) { bd = d; bi = i; } }
        if (bi >= 0 && bd <= 14) { t.camp.x = bi % w.W; t.camp.y = Math.floor(bi / w.W); }
        this.log('build', t.name + ' məskən saldı: ilk daxma quruldu', t.id);
      }
      t.score = Math.round(L.stats.discoveries * 0.5 + rec * 3 + t.stage * 10 + t.alive + liveTowns(t) * 15 + t.huts + t.houses * 2 + t.towns.reduce((s, c) => s + Math.min(c.wells, 2), 0) * 3); // a town needs a well or two, not dozens
    }
  }
  // after loading a save: rebuild what is derived and re-link the minds
  relink() {
    const w = this.world;
    w.bodies = this.bodies; w.fx = []; w.terrDirty = [];
    w.fires = new Set(); for (let i = 0; i < w.obj.length; i++) { const o = w.obj[i]; if (o === AW.O.FIRE || o === AW.O.FURNACE_LIT || o === AW.O.HUT || o === AW.O.HOUSE) w.fires.add(i); }
    w.animalSpots();
    for (const t of this.tribes) t.lore.rebuild();
    for (const m of this.minds) {
      const t = this.tribes[m.b.tribe];
      m.sim = this; m.w = w; m.L = t.lore; m.camp = t.towns[m.b.town] || t.camp; m.link();
      m.step = null; m.busy = 0; m.pending = null; m.visEnts = []; m.b.sleeping = false; m.frontier = -1;
      m.perceive(true);
    }
    this.count();
  }
}
AW.Sim = Sim; AW.LADDER = LADDER; AW.TRIBE_DEFS = TRIBE_DEFS;
})(typeof window !== 'undefined' ? window : globalThis);
