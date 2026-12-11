/* world.js — the world and its HIDDEN rules.
   The agent (agent.js) never reads the rule tables in this file. It only calls
   world.apply / eat / combine / place / wear and observes what comes back. */
(function (G) {
'use strict';
const AW = G.AW = G.AW || {};

/* ---------- deterministic random + noise ---------- */
function rng(seed) { // state lives in f.s so a save can restore it
  const f = function () {
    const a = f.s = (f.s + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.s = seed | 0;
  return f;
}
function hash2(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct) {
  let v = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < oct; i++) { v += vnoise(x * f, y * f, s + i * 101) * amp; tot += amp; amp *= 0.5; f *= 2; }
  return v / tot;
}
AW.rng = rng; AW.hash2 = hash2;

/* ---------- terrain (biomes) ---------- */
const TERR = [
  { id: 'DEEP',     name: 'Dərin okean',  walk: false, water: true, td: 16, tn: 10 },
  { id: 'SEA',      name: 'Dəniz',        walk: false, water: true, td: 18, tn: 12 },
  { id: 'LAKE',     name: 'Göl',          walk: false, water: true, td: 20, tn: 13 },
  { id: 'BEACH',    name: 'Çimərlik',     walk: true,  td: 25, tn: 14 },
  { id: 'GRASS',    name: 'Çəmənlik',     walk: true,  td: 22, tn: 13 },
  { id: 'FOREST',   name: 'Meşə',         walk: true,  td: 20, tn: 13 },
  { id: 'DESERT',   name: 'Səhra',        walk: true,  td: 39, tn: 9 },
  { id: 'SWAMP',    name: 'Bataqlıq',     walk: true,  slow: true, td: 22, tn: 14 },
  { id: 'TUNDRA',   name: 'Qarlı tundra', walk: true,  slow: true, td: -4, tn: -14 },
  { id: 'MOUNTAIN', name: 'Dağ',          walk: true,  slow: true, td: 11, tn: 1 },
  { id: 'PEAK',     name: 'Zirvə',        walk: false, td: -8, tn: -18 },
];
const T = {}; TERR.forEach((t, i) => { T[t.id] = i; });

/* ---------- world objects ---------- */
const OBJ = [
  { id: 'NONE' },
  { id: 'TREE',        name: 'Ağac',            tall: true },
  { id: 'PINE',        name: 'Şam ağacı',       tall: true },
  { id: 'STUMP',       name: 'Kötük yeri', low: true },
  { id: 'BERRY',       name: 'Giləmeyvə kolu', low: true },
  { id: 'BERRY_BARE',  name: 'Boş kol', low: true },
  { id: 'NIGHTSHADE',  name: 'Bənövşəyi kol', low: true },
  { id: 'FROSTBERRY',  name: 'Buz giləsi kolu', low: true },
  { id: 'MUSHROOM',    name: 'Qəhvəyi göbələk', low: true },
  { id: 'TOADSTOOL',   name: 'Qırmızı göbələk', low: true },
  { id: 'STONE',       name: 'Daş', low: true },
  { id: 'FLINT',       name: 'Çaxmaqdaşı', low: true },
  { id: 'BOULDER',     name: 'Qaya' },
  { id: 'ORE',         name: 'Mis damarı' },
  { id: 'COAL',        name: 'Kömür damarı' },
  { id: 'CACTUS',      name: 'Meyvəli kaktus',  tall: true },
  { id: 'CACTUS_BARE', name: 'Kaktus',          tall: true },
  { id: 'REED',        name: 'Qamış', low: true },
  { id: 'TALLGRASS',   name: 'Hündür ot', low: true },
  { id: 'CLAY',        name: 'Gil yatağı' },
  { id: 'DRIFTWOOD',   name: 'Sahil odunu', low: true },
  { id: 'CLAM',        name: 'Balıqqulağı', low: true },
  { id: 'FIRE',        name: 'Ocaq',            struct: true },
  { id: 'ASH',         name: 'Kül', low: true },
  { id: 'HUT',         name: 'Daxma',           struct: true, tall: true },
  { id: 'FURNACE',     name: 'Kürə',            struct: true },
  { id: 'FURNACE_LIT', name: 'Yanan kürə',      struct: true },
  { id: 'SAPLING',     name: 'Tumurcuq', low: true },
  { id: 'GIFT',        name: 'Hədiyyə sandığı', low: true },
  // farming and towns (appended: object ids are saved by index)
  { id: 'WILDWHEAT',   name: 'Yabanı buğda', low: true },
  { id: 'WHEAT',       name: 'Buğda zəmisi', low: true },
  { id: 'HOUSE',       name: 'Kərpic ev',       struct: true, tall: true },
  { id: 'WELL',        name: 'Quyu',            struct: true },
];
const O = {}; OBJ.forEach((o, i) => { O[o.id] = i; });

const ENT = {
  RABBIT: { name: 'Dovşan' },
  FISH:   { name: 'Balıq' },
  WOLF:   { name: 'Canavar' },
};

/* ---------- items ---------- */
const ITEMS = {
  stick: 'Çubuq', stone: 'Daş', flint: 'Çaxmaqdaşı', fiber: 'Lif', berry: 'Giləmeyvə',
  nightberry: 'Bənövşəyi gilə', frostberry: 'Buz giləsi', mushroom: 'Göbələk', toadstool: 'Qırmızı göbələk',
  cactusfruit: 'Kaktus meyvəsi', clam: 'Balıqqulağı', rawmeat: 'Çiy ət', cookedmeat: 'Bişmiş ət',
  rawfish: 'Çiy balıq', cookedfish: 'Bişmiş balıq', hide: 'Dəri', clay: 'Gil', ore: 'Mis filizi',
  coal: 'Kömür', log: 'Kötük', sharpstone: 'İti daş', rope: 'İp', spear: 'Nizə', handle: 'Dəstək',
  axe: 'Daş balta', pickaxe: 'Daş külüng', firekit: 'Ocaq dəsti', rawpot: 'Çiy gil qab', pot: 'Gil qab',
  waterpot: 'Su dolu qab', wall: 'Taxta divar', hutkit: 'Daxma dəsti', raft: 'Sal', furnacekit: 'Kürə dəsti',
  ingot: 'Mis külçə', coppertool: 'Mis balta-külüng', copperspear: 'Mis nizə', clothes: 'Kürk paltar',
  bag: 'Hörmə çanta', grain: 'Buğda dəni', flour: 'Un', bread: 'Çörək', brick: 'Kərpic', housekit: 'Ev dəsti', wellkit: 'Quyu dəsti',
};

/* ---------- HIDDEN RULES ---------- */
// apply rules: RULES[targetKey][tool]. Fields:
//  p: success chance, give: {item: n | [min,max]}, maybe: {item: chance},
//  dn: [fullness, hydration, energy, warmth, health] immediate change,
//  sick: [chance, healthLoss], use: tool is consumed, to: target becomes object id,
//  regrow: [ticks, objectId], charge: true (uses one charge of target), fuel: n, msg
const RULES = {
  'o:TREE': {
    hand: { p: 0.55, give: { stick: 1 } },
    sharpstone: { p: 0.85, give: { stick: [1, 2] } },
    axe: { give: { log: 2, stick: 1 }, to: 'STUMP', regrow: [5000, 'TREE'] },
    coppertool: { give: { log: 3, stick: 2 }, to: 'STUMP', regrow: [5000, 'TREE'] },
  },
  'o:PINE': {
    hand: { p: 0.45, give: { stick: 1 } },
    sharpstone: { p: 0.8, give: { stick: 1 } },
    axe: { give: { log: 2, stick: 1 }, to: 'STUMP', regrow: [6000, 'PINE'] },
    coppertool: { give: { log: 3, stick: 1 }, to: 'STUMP', regrow: [6000, 'PINE'] },
  },
  'o:BERRY': { hand: { give: { berry: [2, 3] }, to: 'BERRY_BARE', regrow: [1500, 'BERRY'] } },
  'o:NIGHTSHADE': { hand: { give: { nightberry: [1, 2] }, to: 'NONE', regrow: [2600, 'NIGHTSHADE'] } },
  'o:FROSTBERRY': { hand: { give: { frostberry: [2, 3] }, to: 'NONE', regrow: [3000, 'FROSTBERRY'] } },
  'o:MUSHROOM': { hand: { give: { mushroom: 1 }, to: 'NONE', regrow: [2000, 'MUSHROOM'] } },
  'o:TOADSTOOL': { hand: { give: { toadstool: 1 }, to: 'NONE', regrow: [2400, 'TOADSTOOL'] } },
  'o:STONE': { hand: { give: { stone: 1 }, to: 'NONE', regrow: [4500, 'STONE'] } },
  'o:FLINT': { hand: { give: { flint: 1 }, to: 'NONE', regrow: [5500, 'FLINT'] } },
  'o:BOULDER': {
    hand: { dn: [0, 0, 0, 0, -1], msg: 'əli ağrıdı' },
    pickaxe: { give: { stone: [1, 2] }, maybe: { flint: 0.35 } },
    coppertool: { give: { stone: [2, 3] }, maybe: { flint: 0.5 } },
  },
  'o:ORE': {
    pickaxe: { give: { ore: 1 }, charge: true, to0: 'BOULDER' },
    coppertool: { give: { ore: [1, 2] }, charge: true, to0: 'BOULDER' },
  },
  'o:COAL': {
    pickaxe: { give: { coal: 1 }, charge: true, to0: 'BOULDER' },
    coppertool: { give: { coal: [1, 2] }, charge: true, to0: 'BOULDER' },
  },
  'o:CACTUS': {
    hand: { give: { cactusfruit: 1 }, dn: [0, 0, 0, 0, -4], to: 'CACTUS_BARE', regrow: [1800, 'CACTUS'], msg: 'tikan batdı' },
    sharpstone: { give: { cactusfruit: [1, 2] }, to: 'CACTUS_BARE', regrow: [1800, 'CACTUS'] },
  },
  'o:CACTUS_BARE': { hand: { dn: [0, 0, 0, 0, -3], msg: 'tikan batdı' } },
  'o:REED': { hand: { give: { fiber: [1, 2] }, to: 'NONE', regrow: [1400, 'REED'] } },
  'o:TALLGRASS': { hand: { give: { fiber: 1 }, to: 'NONE', regrow: [1200, 'TALLGRASS'] } },
  'o:CLAY': { hand: { give: { clay: 1 } } },
  'o:DRIFTWOOD': { hand: { give: { stick: [1, 2] }, to: 'NONE', regrow: [4000, 'DRIFTWOOD'] } },
  'o:CLAM': { hand: { give: { clam: 1 }, to: 'NONE', regrow: [2500, 'CLAM'] } },
  'o:FIRE': {
    hand: { dn: [0, 0, 0, 6, -5], msg: 'əli yandı' },
    rawmeat: { give: { cookedmeat: 1 }, use: true },
    rawfish: { give: { cookedfish: 1 }, use: true },
    rawpot: { give: { pot: 1 }, use: true },
    flour: { give: { bread: 1 }, use: true },
    stick: { use: true, fuel: 350, msg: 'od gücləndi' },
    log: { use: true, fuel: 1000, msg: 'od gücləndi' },
    coal: { use: true, fuel: 1600, msg: 'od gücləndi' },
  },
  'o:FURNACE': {
    coal: { use: true, to: 'FURNACE_LIT', setData: 4, msg: 'kürə alışdı' },
    log: { use: true, to: 'FURNACE_LIT', setData: 2, msg: 'kürə alışdı' },
  },
  'o:FURNACE_LIT': {
    hand: { dn: [0, 0, 0, 6, -5], msg: 'əli yandı' },
    ore: { give: { ingot: 1 }, use: true, charge: true, to0: 'FURNACE' },
    clay: { give: { brick: 2 }, use: true, charge: true, to0: 'FURNACE' },
    flour: { give: { bread: 1 }, use: true },
  },
  'o:GIFT': { hand: { gift: true, to: 'NONE' } },
  'o:WILDWHEAT': { hand: { give: { grain: [1, 2] }, to: 'NONE', regrow: [2200, 'WILDWHEAT'] } },
  'o:WHEAT': {
    hand: { give: { grain: [3, 5] }, to: 'NONE' },
    sharpstone: { give: { grain: [4, 6] }, to: 'NONE' },
    coppertool: { give: { grain: [5, 7] }, to: 'NONE' },
  },
  'o:WELL': {
    hand: { dn: [0, 35, 0, 0, 0], msg: 'quyudan su içdi' },
    pot: { give: { waterpot: 1 }, use: true },
  },
  't:LAKE': {
    hand: { dn: [0, 35, 0, 0, 0], msg: 'su içdi' },
    pot: { give: { waterpot: 1 }, use: true },
  },
  't:SEA': { hand: { dn: [0, -8, 0, 0, -2], msg: 'duzlu su' } },
  't:DEEP': { hand: { dn: [0, -8, 0, 0, -2], msg: 'duzlu su' } },
  't:SWAMP': { hand: { dn: [0, 22, 0, 0, 0], sick: [0.3, 6], msg: 'bulanıq su içdi' } },
  't:TUNDRA': { hand: { dn: [0, 8, 0, -10, 0], msg: 'qar yedi' } },
  'e:RABBIT': {
    hand: { p: 0.12, give: { rawmeat: 1 }, maybe: { hide: 0.7 }, kill: true },
    sharpstone: { p: 0.25, give: { rawmeat: 1 }, maybe: { hide: 0.7 }, kill: true },
    spear: { p: 0.75, give: { rawmeat: 1 }, maybe: { hide: 0.8 }, kill: true },
    copperspear: { p: 0.95, give: { rawmeat: 1, hide: 1 }, kill: true },
  },
  'e:FISH': {
    hand: { p: 0.04, give: { rawfish: 1 }, kill: true },
    spear: { p: 0.5, give: { rawfish: 1 }, kill: true },
    copperspear: { p: 0.8, give: { rawfish: 1 }, kill: true },
  },
  'e:WOLF': {
    hand: { p: 0.03, give: { rawmeat: 2, hide: 1 }, kill: true },
    axe: { p: 0.3, give: { rawmeat: 2, hide: 1 }, kill: true },
    spear: { p: 0.5, give: { rawmeat: 2, hide: 1 }, kill: true },
    copperspear: { p: 0.8, give: { rawmeat: 2, hide: 1 }, kill: true },
  },
};

const EAT = {
  berry: { dn: [7, 1, 0, 0, 0] },
  nightberry: { dn: [2, 0, 0, 0, -14] },
  frostberry: { dn: [10, 2, 0, 0, 3] },
  mushroom: { dn: [10, 0, 0, 0, 0] },
  toadstool: { dn: [1, 0, 0, 0, -24] },
  cactusfruit: { dn: [6, 12, 0, 0, 0] },
  clam: { dn: [8, 0, 0, 0, 0], sick: [0.1, 5] },
  rawmeat: { dn: [20, 0, 0, 0, 0], sick: [0.2, 10] },
  cookedmeat: { dn: [42, 0, 2, 0, 4] },
  rawfish: { dn: [16, 0, 0, 0, 0], sick: [0.1, 6] },
  cookedfish: { dn: [34, 0, 2, 0, 3] },
  waterpot: { dn: [0, 45, 0, 0, 0], back: 'pot' },
  grain: { dn: [4, 0, 0, 0, 0] },
  flour: { dn: [3, -2, 0, 0, 0] },
  bread: { dn: [34, 0, 3, 0, 4] },
  coal: { dn: [0, 0, 0, 0, -3] },
};

const COMBINE = {};
function recipe(a, b, out) { COMBINE[a < b ? a + '+' + b : b + '+' + a] = out; }
recipe('stone', 'stone', 'sharpstone');
recipe('fiber', 'fiber', 'rope');
recipe('stick', 'sharpstone', 'spear');
recipe('stick', 'rope', 'handle');
recipe('handle', 'sharpstone', 'axe');
recipe('handle', 'stone', 'pickaxe');
recipe('stick', 'flint', 'firekit');
recipe('clay', 'clay', 'rawpot');
recipe('log', 'log', 'wall');
recipe('wall', 'rope', 'hutkit');
recipe('log', 'rope', 'raft');
recipe('stone', 'clay', 'furnacekit');
recipe('hide', 'rope', 'clothes');
recipe('fiber', 'rope', 'bag');
recipe('ingot', 'handle', 'coppertool');
recipe('ingot', 'stick', 'copperspear');
recipe('grain', 'grain', 'flour');
recipe('brick', 'wall', 'housekit');
recipe('stone', 'wall', 'wellkit');

const PLACE = {
  firekit: { obj: 'FIRE', data: 900 },
  hutkit: { obj: 'HUT' },
  furnacekit: { obj: 'FURNACE' },
  berry: { obj: 'SAPLING', data: 2400, grow: 'BERRY', soil: ['GRASS', 'FOREST'] },
  frostberry: { obj: 'SAPLING', data: 3000, grow: 'FROSTBERRY', soil: ['TUNDRA'] },
  grain: { obj: 'SAPLING', data: 1700, grow: 'WHEAT', soil: ['GRASS', 'FOREST', 'SWAMP'] },
  housekit: { obj: 'HOUSE' },
  wellkit: { obj: 'WELL', soil: ['GRASS', 'FOREST', 'DESERT', 'SWAMP', 'TUNDRA', 'BEACH'] },
};
const WEAR = { clothes: 'clothes', bag: 'bag' };

const DAY = 2400;
const GROW = DAY * 3;          // a child becomes an adult after three days
// bodily differences between the tribes. hit: chance multiplier when hunting, taken: damage taken,
// carry: extra slots, more: +1 on wood/stone/ore harvested with a tool, move: change of ticks per step
const TRAITS = {
  strong: { hit: 1.5, hitOn: null, taken: 0.55, carry: 5, more: 1, hunger: 1.3, thirst: 1, tire: 1, move: 0 },
  smart:  { hit: 1, hitOn: null, taken: 1.1, carry: 0, more: 0, hunger: 1, thirst: 1, tire: 1, move: 0 },
  fast:   { hit: 1.3, hitOn: { 'e:RABBIT': 1, 'e:FISH': 1 }, taken: 1, carry: 0, more: 0, hunger: 1.05, thirst: 1.2, tire: 1.15, move: -1 },
};
const MORE = { log: 1, stone: 1, ore: 1, coal: 1 };
const NEED_NAMES = ['Toxluq', 'Su', 'Enerji', 'İstilik', 'Sağlamlıq'];

function pairKey(a, b) { return a < b ? a + '+' + b : b + '+' + a; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/* ---------- World ---------- */
class World {
  constructor(seed, W, H) {
    this.seed = seed >>> 0;
    this.W = W || 200; this.H = H || 144;
    const n = this.W * this.H;
    this.terr = new Uint8Array(n);
    this.obj = new Uint8Array(n);
    this.data = new Int32Array(n);
    this.grow = new Map();       // sapling idx -> object id it becomes
    this.ents = [];
    this.time = Math.floor(DAY * 0.06);
    this.regrow = [];            // {t, idx, obj}
    this.fires = new Set();      // idx of FIRE / FURNACE_LIT / HUT (heat sources)
    this.rnd = rng(this.seed ^ 0x51ab3c);
    this.fx = [];                // floating visual events for the renderer
    this.objVersion = 0;
    this.gifts = new Map();      // chest idx -> {item, n}
    this.terrDirty = [];         // tiles whose terrain changed (renderer repaints them)
    this.weather = null;         // {kind: 'cold'|'heat', until}
    this.bolts = 0;
    this.owner = new Map();      // structure idx -> tribe id that built it
    this.bodies = [];            // every living person (set by the sim)
    this.generate();
  }
  idx(x, y) { return y * this.W + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }

  generate() {
    const { W, H, seed: s } = this;
    const n = W * H;
    const el = new Float32Array(n), mo = new Float32Array(n), te = new Float32Array(n), lk = new Float32Array(n);
    let emin = 9, emax = -9, mmin = 9, mmax = -9, lmin = 9, lmax = -9;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const e = fbm(x / 34, y / 34, s, 5), m = fbm(x / 26, y / 26, s + 777, 4), l = fbm(x / 11, y / 11, s + 3333, 3);
      el[i] = e; mo[i] = m; lk[i] = l;
      if (e < emin) emin = e; if (e > emax) emax = e;
      if (m < mmin) mmin = m; if (m > mmax) mmax = m;
      if (l < lmin) lmin = l; if (l > lmax) lmax = l;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const nx = x / (W - 1), ny = y / (H - 1);
      const dx = (nx - 0.5) * 2, dy = (ny - 0.5) * 2;
      const d = Math.sqrt(dx * dx + dy * dy);
      let e = (el[i] - emin) / (emax - emin);
      e = e * 0.78 + 0.37 - Math.pow(d, 2.8) * 0.62;
      const m = (mo[i] - mmin) / (mmax - mmin);
      const l = (lk[i] - lmin) / (lmax - lmin);
      const t = ny * 0.86 + 0.07 + (fbm(x / 30, y / 30, s + 1555, 3) - 0.5) * 0.4 - Math.max(0, e - 0.6) * 0.7;
      let tt;
      if (e < 0.30) tt = T.DEEP;
      else if (e < 0.38) tt = T.SEA;
      else if (e < 0.41) tt = T.BEACH;
      else if (e > 0.83) tt = T.PEAK;
      else if (e > 0.71) tt = T.MOUNTAIN;
      else if (l > 0.80 && e < 0.66) tt = T.LAKE;
      else if (t < 0.27) tt = T.TUNDRA;
      else if (t > 0.66 && m < 0.47) tt = T.DESERT;
      else if (m > 0.70 && e < 0.56) tt = T.SWAMP;
      else if (m > 0.50) tt = T.FOREST;
      else tt = T.GRASS;
      this.terr[i] = tt;
      te[i] = t;
    }
    // objects
    const r = rng(s ^ 0xabcdef);
    const put = (i, id, data) => { this.obj[i] = O[id]; this.data[i] = data || 0; };
    const TABLE = {
      [T.GRASS]: [['TALLGRASS', .06], ['WILDWHEAT', .014], ['BERRY', .022], ['TREE', .03], ['STONE', .014], ['MUSHROOM', .004], ['FLINT', .003]],
      [T.FOREST]: [['TREE', .22], ['BERRY', .028], ['MUSHROOM', .028], ['TOADSTOOL', .014], ['NIGHTSHADE', .012], ['STONE', .01]],
      [T.DESERT]: [['CACTUS', .035], ['FLINT', .012], ['STONE', .015], ['BOULDER', .012], ['ORE', .004]],
      [T.SWAMP]: [['REED', .10], ['CLAY', .03], ['NIGHTSHADE', .025], ['TOADSTOOL', .02], ['MUSHROOM', .012], ['TREE', .05]],
      [T.TUNDRA]: [['PINE', .07], ['FROSTBERRY', .022], ['BOULDER', .015], ['STONE', .012]],
      [T.MOUNTAIN]: [['BOULDER', .07], ['STONE', .05], ['FLINT', .03], ['ORE', .028], ['COAL', .028], ['PINE', .03]],
      [T.BEACH]: [['DRIFTWOOD', .035], ['CLAM', .045], ['STONE', .03], ['FLINT', .01]],
    };
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, tt = this.terr[i];
      if (!TERR[tt].walk) continue;
      // lakeshore gets reeds and clay
      if (this.nearTerr(x, y, T.LAKE, 1)) {
        const q = r();
        if (q < 0.22) { put(i, 'REED'); continue; }
        if (q < 0.30) { put(i, 'CLAY'); continue; }
      }
      const tab = TABLE[tt]; if (!tab) continue;
      let q = r();
      for (const [id, p] of tab) {
        if (q < p) { put(i, id, (id === 'ORE' || id === 'COAL') ? 4 : 0); break; }
        q -= p;
      }
    }
    // the creature must start on the largest landmass (never marooned on an islet)
    const comp = new Int32Array(n); let bigC = 0, bigN = 0, cc = 0; const stack = [];
    for (let i0 = 0; i0 < n; i0++) {
      if (comp[i0] || !TERR[this.terr[i0]].walk) continue;
      cc++; let cnt = 0; comp[i0] = cc; stack.push(i0);
      while (stack.length) { const i = stack.pop(); cnt++; const x = i % W; for (const j of [i - 1, i + 1, i - W, i + W]) { if (j < 0 || j >= n || comp[j] || !TERR[this.terr[j]].walk) continue; if ((j === i - 1 && x === 0) || (j === i + 1 && x === W - 1)) continue; comp[j] = cc; stack.push(j); } }
      if (cnt > bigN) { bigN = cnt; bigC = cc; }
    }
    // three home sites far apart, each with fresh water and wood close by
    const cand = [];
    for (let y = 8; y < H - 8; y += 2) for (let x = 8; x < W - 8; x += 2) {
      const i = y * W + x, tt = this.terr[i];
      if ((tt !== T.GRASS && tt !== T.FOREST) || comp[i] !== bigC) continue;
      if (!this.nearTerr(x, y, T.LAKE, 6) || !(this.nearTerr(x, y, T.FOREST, 8))) continue;
      // a fair start: no frozen tundra or burning desert on the doorstep
      if (this.nearTerr(x, y, T.TUNDRA, 16) || this.nearTerr(x, y, T.DESERT, 10)) continue;
      cand.push(i);
    }
    if (cand.length < 3) for (let y = 8; y < H - 8; y += 2) for (let x = 8; x < W - 8; x += 2) { // relax: water and wood only
      const i = y * W + x, tt = this.terr[i];
      if ((tt === T.GRASS || tt === T.FOREST) && comp[i] === bigC && this.nearTerr(x, y, T.LAKE, 6) && this.nearTerr(x, y, T.FOREST, 8)) cand.push(i);
    }
    if (cand.length < 3) for (let i = 0; i < n; i += 7) if (comp[i] === bigC && this.terr[i] !== T.TUNDRA && this.terr[i] !== T.MOUNTAIN) cand.push(i);
    const dd = (a, b) => Math.max(Math.abs(a % W - b % W), Math.abs(Math.floor(a / W) - Math.floor(b / W)));
    let first = cand[0], fd = 1e9;
    for (const i of cand) { const d = Math.abs(i % W - W / 2) + Math.abs(Math.floor(i / W) - H / 2); if (d < fd) { fd = d; first = i; } }
    const sites = [first];
    while (sites.length < 3) {
      let bi = cand[0], bv = -1;
      for (const i of cand) { let m = 1e9; for (const s2 of sites) m = Math.min(m, dd(i, s2)); m += r() * 3; if (m > bv) { bv = m; bi = i; } }
      sites.push(bi);
    }
    this.sites = sites.map((i) => ({ x: i % W, y: Math.floor(i / W) }));
    for (const s2 of this.sites) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.obj[(s2.y + dy) * W + s2.x + dx] = 0;
    this.spawn = this.sites[0];
    // animals
    this.animalSpots();
    for (let k = 0; k < this.rabbitTarget; k++) this.spawnEnt('RABBIT');
    for (let k = 0; k < this.fishTarget; k++) this.spawnEnt('FISH');
  }
  animalSpots() { // where rabbits and fish can appear (derived from terrain, so not saved)
    const { W, H } = this;
    const land = [], shore = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, tt = this.terr[i];
      if (tt === T.GRASS || tt === T.FOREST) land.push(i);
      if ((tt === T.LAKE || tt === T.SEA) && this.nearWalk(x, y)) shore.push(i);
    }
    this.rabbitLand = land; this.fishWater = shore;
    this.rabbitTarget = Math.max(6, Math.floor(land.length / 110));
    this.fishTarget = Math.max(6, Math.floor(shore.length / 14));
  }
  nearTerr(x, y, tt, rad) {
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const xx = x + dx, yy = y + dy;
      if (this.inb(xx, yy) && this.terr[yy * this.W + xx] === tt) return true;
    }
    return false;
  }
  nearWalk(x, y) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (this.inb(xx, yy) && TERR[this.terr[yy * this.W + xx]].walk) return true;
    }
    return false;
  }
  spawnEnt(kind, nearBody) {
    const r = this.rnd;
    for (let tries = 0; tries < 40; tries++) {
      let i;
      if (kind === 'RABBIT') i = this.rabbitLand[Math.floor(r() * this.rabbitLand.length)];
      else if (kind === 'FISH') i = this.fishWater[Math.floor(r() * this.fishWater.length)];
      else {
        const a = r() * 6.283, d = 11 + r() * 8;
        const x = Math.round(nearBody.x + Math.cos(a) * d), y = Math.round(nearBody.y + Math.sin(a) * d);
        if (!this.inb(x, y)) continue;
        i = y * this.W + x;
        const tt = this.terr[i];
        if (tt !== T.FOREST && tt !== T.TUNDRA && tt !== T.MOUNTAIN) continue;
      }
      if (i === undefined || this.obj[i]) continue;
      { const tr = TERR[this.terr[i]]; if (kind === 'FISH' ? !tr.water : !tr.walk) continue; }
      const x = i % this.W, y = Math.floor(i / this.W);
      if (nearBody && kind !== 'WOLF' && Math.max(Math.abs(x - nearBody.x), Math.abs(y - nearBody.y)) < 9) continue;
      const e = { kind, x, y, px: x, py: y, mt: 0, dead: false, cd: Math.floor(r() * 8), id: (this._eid = (this._eid || 0) + 1) };
      this.ents.push(e);
      return e;
    }
    return null;
  }

  /* ----- time, light, temperature ----- */
  dayFrac() { return (this.time % DAY) / DAY; }
  day() { return Math.floor(this.time / DAY) + 1; }
  light() {
    const f = this.dayFrac();
    if (f < 0.04) return 0.5 + f / 0.08;
    if (f < 0.60) return 1;
    if (f < 0.70) return 1 - (f - 0.60) / 0.10;
    if (f < 0.94) return 0;
    return (f - 0.94) / 0.12;
  }
  isNight() { return this.light() < 0.35; }
  tempAt(x, y) {
    const t = TERR[this.terr[y * this.W + x]], l = this.light();
    let v = t.tn + (t.td - t.tn) * l;
    if (this.weather && this.weather.until > this.time) v += this.weather.kind === 'cold' ? -18 : 15;
    for (let dy = -2; dy <= 2; dy++) { // fires and homes warm the tiles around them
      const yy = y + dy; if (yy < 0 || yy >= this.H) continue;
      for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx; if (xx < 0 || xx >= this.W) continue;
        const o = this.obj[yy * this.W + xx]; if (!o) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (o === O.HUT) v += d <= 1 ? 13 : 0; else if (o === O.HOUSE) v += d <= 1 ? 18 : 4; else if (o === O.FIRE) v += 26; else if (o === O.FURNACE_LIT) v += 15;
      }
    }
    return v;
  }
  structNear(x, y) { // best adjacent structure id for sleeping context
    let best = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy; if (!this.inb(xx, yy)) continue;
      const o = this.obj[yy * this.W + xx];
      if (o === O.HOUSE) return 'HOUSE';
      if (o === O.HUT) best = O.HUT;
      else if (o === O.FIRE && best !== O.HUT) best = O.FIRE;
    }
    return best === O.HUT ? 'HUT' : best ? 'FIRE' : 'open';
  }
  fireNear(x, y, rad) {
    for (const i of this.fires) {
      if (this.obj[i] === O.FURNACE_LIT) continue;
      const fx = i % this.W, fy = Math.floor(i / this.W);
      if (Math.max(Math.abs(fx - x), Math.abs(fy - y)) <= rad) return true;
    }
    return false;
  }

  /* ----- bodies ----- */
  makeBody(x, y, tribe, trait, name, ageTicks) {
    const born = this.time - (ageTicks || 0);
    return {
      id: (this._bid = (this._bid || 0) + 1), name, tribe, trait,
      x, y, px: x, py: y, mvStart: 0, mvDur: 1, face: 1,
      n: [72, 72, 85, 55, 100], inv: new Map(), equip: {}, alive: true, sleeping: false,
      hurtBy: null, cause: '', act: '', actT: 0, born, child: ageTicks < GROW,
      life: Math.floor(DAY * (34 + this.rnd() * 12)), lastBirth: this.time,
    };
  }
  tr(b) { return TRAITS[b.trait] || TRAITS.smart; }
  cap(b) { return b.child ? 5 : (b.equip.bag ? 15 : 10) + this.tr(b).carry; }
  occupied(x, y) { for (const b of this.bodies) if (b.alive && b.x === x && b.y === y) return b; return null; }
  freeNear(x, y) { // a free walkable tile at or around x,y
    for (let rad = 0; rad < 8; rad++) for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const xx = x + dx, yy = y + dy; if (!this.inb(xx, yy)) continue;
      const i = yy * this.W + xx;
      if (!this.obj[i] && TERR[this.terr[i]].walk) return { x: xx, y: yy };
    }
    return { x, y };
  }
  addItem(b, item, cnt) {
    const have = b.inv.get(item) || 0;
    if (!have && b.inv.size >= this.cap(b)) return 0;
    const c = Math.min(cnt, 9 - have);
    if (c > 0) b.inv.set(item, have + c);
    return Math.max(0, c);
  }
  takeItem(b, item, cnt) {
    const have = b.inv.get(item) || 0;
    if (have < cnt) return false;
    if (have === cnt) b.inv.delete(item); else b.inv.set(item, have - cnt);
    return true;
  }
  dropItem(b, item) { b.inv.delete(item); }
  hurt(b, dmg, cause, by) {
    if (!b.alive) return;
    dmg *= this.tr(b).taken * (b.child ? 1.3 : 1);
    b.n[4] -= dmg; b.cause = cause;
    if (by) b.hurtBy = by;
    if (dmg >= 1) this.fx.push({ x: b.x, y: b.y, text: '-' + Math.round(dmg), color: '#ff5d5d', t: this.time });
  }
  canEnter(b, x, y) {
    if (!this.inb(x, y)) return 'terrain';
    const i = y * this.W + x, t = TERR[this.terr[i]];
    if (this.obj[i] && !OBJ[this.obj[i]].low) return 'object'; // bushes, grass, stones: you can step through them
    if (t.walk) return '';
    if (t.water && b.inv.has('raft')) return '';
    return 'terrain';
  }
  tryMove(b, x, y) {
    const why = this.canEnter(b, x, y);
    if (why) return { ok: false, why };
    b.px = b.x; b.py = b.y; b.x = x; b.y = y;
    if (x !== b.px) b.face = x > b.px ? 1 : -1;
    return { ok: true };
  }
  moveTicks(b) {
    const t = TERR[this.terr[b.y * this.W + b.x]];
    const o = this.obj[b.y * this.W + b.x];
    return (t.slow ? 4 : 3) + this.tr(b).move + (b.child ? 1 : 0) + (o && OBJ[o].low ? 1 : 0);
  }
  keyAt(x, y, ent) {
    if (ent) return ent.dead ? '' : 'e:' + ent.kind;
    const i = y * this.W + x, o = this.obj[i];
    return o ? 'o:' + OBJ[o].id : 't:' + TERR[this.terr[i]].id;
  }
  setObj(i, id, data) {
    const old = this.obj[i];
    if (old === O.FIRE || old === O.FURNACE_LIT || old === O.HUT || old === O.HOUSE) this.fires.delete(i);
    if (id !== 'FURNACE_LIT' && id !== 'FURNACE' && id !== 'ASH') this.owner.delete(i);
    this.obj[i] = O[id]; this.data[i] = data || 0;
    if (id === 'FIRE' || id === 'FURNACE_LIT' || id === 'HUT' || id === 'HOUSE') this.fires.add(i);
    this.objVersion++;
  }

  /* ----- the five verbs ----- */
  blank() { return { ok: false, gain: {}, dn: [0, 0, 0, 0, 0], used: false, msg: '' }; }
  roll(v) { return Array.isArray(v) ? v[0] + Math.floor(this.rnd() * (v[1] - v[0] + 1)) : v; }
  give(b, res, item, cnt) {
    const got = this.addItem(b, item, cnt);
    if (got > 0) { res.gain[item] = (res.gain[item] || 0) + got; this.fx.push({ x: b.x, y: b.y, text: '+' + got + ' ' + ITEMS[item], color: '#ffe9a8', t: this.time, item }); }
  }
  needs(b, res, dn, cause) {
    for (let k = 0; k < 5; k++) {
      if (!dn[k]) continue;
      if (k === 4 && dn[k] < 0) this.hurt(b, -dn[k], cause);
      else b.n[k] = clamp(b.n[k] + dn[k], 0, 100);
      res.dn[k] += dn[k];
    }
  }
  apply(b, tool, x, y, ent) {
    const res = this.blank();
    const tx = ent ? ent.x : x, ty = ent ? ent.y : y;
    if (Math.max(Math.abs(tx - b.x), Math.abs(ty - b.y)) > 1) { res.missed = true; return res; }
    if (tool !== 'hand' && !b.inv.has(tool)) { res.stale = true; return res; }
    const key = this.keyAt(tx, ty, ent);
    if (tx !== b.x) b.face = tx > b.x ? 1 : -1;
    const set = RULES[key], rule = set && set[tool];
    if (!rule) return res;
    let p = rule.p;
    if (p !== undefined && ent) { const tr = this.tr(b); if (!tr.hitOn || tr.hitOn[key]) p = Math.min(1, p * tr.hit); }
    if (p !== undefined && this.rnd() > p) { if (ent) res.missed = true; return res; }
    res.ok = true; res.msg = rule.msg || '';
    const i = ty * this.W + tx;
    if (rule.use) { this.takeItem(b, tool, 1); res.used = true; }
    if (rule.give) for (const it in rule.give) this.give(b, res, it, this.roll(rule.give[it]) + (tool !== 'hand' && MORE[it] ? this.tr(b).more : 0));
    if (rule.maybe) for (const it in rule.maybe) if (this.rnd() < rule.maybe[it]) this.give(b, res, it, 1);
    if (rule.dn) this.needs(b, res, rule.dn, 'yaralanma');
    if (rule.sick && this.rnd() < rule.sick[0]) this.needs(b, res, [0, 0, 0, 0, -rule.sick[1]], 'xəstəlik');
    if (rule.gift) { const gf = this.gifts.get(i); if (gf) { this.give(b, res, gf.item, gf.n); this.gifts.delete(i); } }
    if (rule.fuel) this.data[i] = Math.min(4000, this.data[i] + rule.fuel);
    if (rule.kill && ent) { ent.dead = true; }
    if (rule.charge) {
      this.data[i]--;
      if (this.data[i] <= 0 && rule.to0) this.setObj(i, rule.to0);
    }
    if (rule.to) { this.setObj(i, rule.to, rule.setData); res.created = 'o:' + rule.to; } // the thing visibly turned into something else
    if (rule.regrow) this.regrow.push({ t: this.time + rule.regrow[0] + Math.floor(this.rnd() * 300), idx: i, obj: rule.regrow[1] });
    return res;
  }
  eat(b, item) {
    const res = this.blank();
    if (!b.inv.has(item)) { res.stale = true; return res; }
    const rule = EAT[item];
    if (!rule) return res;
    res.ok = true; res.used = true;
    this.takeItem(b, item, 1);
    this.needs(b, res, rule.dn, 'zəhərlənmə');
    if (rule.sick && this.rnd() < rule.sick[0]) this.needs(b, res, [0, 0, 0, 0, -rule.sick[1]], 'zəhərlənmə');
    if (rule.back) this.give(b, res, rule.back, 1);
    return res;
  }
  combine(b, a, c) {
    const res = this.blank();
    const need = a === c ? 2 : 1;
    if ((b.inv.get(a) || 0) < need || (b.inv.get(c) || 0) < 1) { res.stale = true; return res; }
    const out = COMBINE[pairKey(a, c)];
    if (!out) return res;
    this.takeItem(b, a, 1); this.takeItem(b, c, 1);
    res.ok = true; res.used = true;
    const got = this.addItem(b, out, 1);
    if (got) { res.gain[out] = 1; this.fx.push({ x: b.x, y: b.y, text: '★ ' + ITEMS[out], color: '#9dffb0', t: this.time, item: out }); }
    return res;
  }
  place(b, item) {
    const res = this.blank();
    if (!b.inv.has(item)) { res.stale = true; return res; }
    const rule = PLACE[item];
    if (!rule) return res;
    let spot = -1;
    for (let dy = -1; dy <= 1 && spot < 0; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = b.x + dx, y = b.y + dy; if (!this.inb(x, y)) continue;
      const i = y * this.W + x, t = TERR[this.terr[i]];
      if (this.obj[i] || !t.walk || this.occupied(x, y)) continue;
      if (rule.soil && rule.soil.indexOf(t.id) < 0) continue;
      if (OBJ[O[rule.obj]].struct && this.structAround(x, y, OBJ[O[rule.obj]].tall)) continue; // buildings need a lane around them
      spot = i; break;
    }
    if (spot < 0) return res;
    this.takeItem(b, item, 1);
    this.setObj(spot, rule.obj, rule.data);
    if (rule.grow) this.grow.set(spot, rule.grow);
    if (rule.obj !== 'SAPLING') this.owner.set(spot, b.tribe);
    res.ok = true; res.used = true; res.created = 'o:' + rule.obj; res.at = spot;
    return res;
  }
  structAround(x, y, tall) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (!this.inb(xx, yy)) continue;
      const o = this.obj[yy * this.W + xx]; if (o && OBJ[o].struct && (tall || OBJ[o].tall)) return true;
    }
    return false;
  }
  wear(b, item) {
    const res = this.blank();
    if (!b.inv.has(item)) { res.stale = true; return res; }
    const slot = WEAR[item];
    if (!slot || b.equip[slot]) return res;
    this.takeItem(b, item, 1);
    b.equip[slot] = true;
    res.ok = true; res.used = true;
    return res;
  }

  /* ----- the observer's hand: gifts and obstacles from outside the world ----- */
  addEnt(kind, x, y, fierce) {
    const e = { kind, x, y, px: x, py: y, mt: 0, dead: false, cd: 4, id: (this._eid = (this._eid || 0) + 1) };
    if (fierce) e.fierce = this.time + 1600;
    this.ents.push(e);
    return e;
  }
  clearTile(i) { this.gifts.delete(i); this.grow.delete(i); if (this.obj[i]) this.setObj(i, 'NONE'); }
  // returns a short description of what happened, or '' when nothing could be done there
  god(kind, x, y) {
    const p = kind.indexOf(':'), k = p < 0 ? kind : kind.slice(0, p), id = p < 0 ? '' : kind.slice(p + 1);
    const tm = this.time, W = this.W;
    const around = (rad) => this.bodies.filter((b) => b.alive && Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) <= rad);
    switch (k) { // powers that touch the whole world
      case 'cold': this.weather = { kind: 'cold', until: tm + 900 }; return 'dünyaya şaxta göndərdi';
      case 'heat': this.weather = { kind: 'heat', until: tm + 900 }; return 'dünyaya isti dalğa göndərdi';
      case 'night': case 'day': {
        if ((k === 'night') === this.isNight()) return ''; // already that time of day
        const f = this.dayFrac(), target = k === 'night' ? 0.71 : 0.02;
        this.time += Math.floor(((target - f + 1) % 1) * DAY);
        return k === 'night' ? 'gecəni gətirdi' : 'səhəri gətirdi';
      }
    }
    if (!this.inb(x, y)) return '';
    const i = y * W + x, t = TERR[this.terr[i]], onBody = !!this.occupied(x, y);
    switch (k) { // powers aimed at a place
      case 'heal': {
        const B = around(2); if (!B.length) return '';
        for (const b of B) { b.n = [Math.min(100, b.n[0] + 40), Math.min(100, b.n[1] + 40), Math.min(100, b.n[2] + 30), Math.max(b.n[3], 55), 100]; this.fx.push({ x: b.x, y: b.y, text: '✚ şəfa', color: '#9dffb0', t: tm }); }
        return B.length + ' nəfərə şəfa verdi';
      }
      case 'steal': {
        const B = around(2).filter((b) => b.inv.size); if (!B.length) return '';
        for (const b of B) { b.inv.clear(); this.fx.push({ x: b.x, y: b.y, text: 'hər şey itdi', color: '#ff5d5d', t: tm }); }
        return B.length + ' nəfərin əlindəkiləri aldı';
      }
      case 'bloom': {
        for (const r of this.regrow) { const rx = r.idx % W, ry = Math.floor(r.idx / W); if (!r.ash && Math.max(Math.abs(rx - x), Math.abs(ry - y)) <= 16) r.t = 0; }
        this.fx.push({ x, y, text: 'bərəkət', color: '#9dffb0', t: tm });
        return 'ətrafa bərəkət verdi';
      }
      case 'wolves': {
        let made = 0;
        for (let tries = 0; tries < 60 && made < 3; tries++) {
          const a = this.rnd() * 6.283, d = 2 + this.rnd() * 3;
          const wx = Math.round(x + Math.cos(a) * d), wy = Math.round(y + Math.sin(a) * d);
          if (!this.inb(wx, wy)) continue;
          const j = wy * W + wx;
          if (this.obj[j] || !TERR[this.terr[j]].walk || this.occupied(wx, wy)) continue;
          this.addEnt('WOLF', wx, wy, true); made++;
        }
        return made ? 'canavar sürüsü göndərdi' : '';
      }
      case 'obj':
        if (!t.walk || onBody || this.obj[i] === O[id]) return '';
        this.clearTile(i);
        this.setObj(i, id, (id === 'ORE' || id === 'COAL') ? 4 : id === 'FIRE' ? 900 : 0);
        return OBJ[O[id]].name + ' yaratdı';
      case 'gift':
        if (!t.walk || onBody || this.gifts.has(i)) return '';
        this.clearTile(i);
        this.setObj(i, 'GIFT');
        this.gifts.set(i, { item: id, n: EAT[id] ? 3 : 1 });
        return 'sandıq endirdi (içində: ' + ITEMS[id] + ')';
      case 'ent': {
        if (this.obj[i] || onBody) return '';
        if (id === 'FISH' ? !t.water : !t.walk) return '';
        for (const e of this.ents) if (!e.dead && e.x === x && e.y === y) return '';
        this.addEnt(id, x, y, id === 'WOLF');
        return ENT[id].name + ' göndərdi';
      }
      case 'erase': {
        let what = '';
        for (const e of this.ents) if (!e.dead && e.x === x && e.y === y) { e.dead = true; what = ENT[e.kind].name; }
        if (this.obj[i]) { what = OBJ[this.obj[i]].name; this.clearTile(i); }
        return what ? what + ' məhv etdi' : '';
      }
      case 'bolt': {
        this.bolts++;
        this.fx.push({ x, y, text: '⚡', color: '#fff7a8', t: tm });
        for (const e of this.ents) if (!e.dead && e.x === x && e.y === y) e.dead = true;
        const o = this.obj[i];
        if (o) {
          const burns = ['TREE', 'PINE', 'STUMP', 'BERRY', 'BERRY_BARE', 'NIGHTSHADE', 'FROSTBERRY', 'REED', 'TALLGRASS', 'DRIFTWOOD', 'HUT', 'SAPLING', 'CACTUS', 'CACTUS_BARE', 'GIFT', 'WILDWHEAT', 'WHEAT'];
          const wasBurnable = burns.indexOf(OBJ[o].id) >= 0;
          this.clearTile(i);
          if (wasBurnable) this.setObj(i, 'FIRE', 260);
        }
        for (const b of around(1)) this.hurt(b, b.x === x && b.y === y ? 45 : 25, 'ildırım');
        return 'ildırım vurdu';
      }
      case 'terr': {
        const nt = T[id], nw = TERR[nt];
        if (this.terr[i] === nt) return '';
        if (onBody && !nw.walk) return '';
        this.terr[i] = nt; this.terrDirty.push(i);
        if (!nw.walk) this.clearTile(i);
        for (const e of this.ents) if (!e.dead && e.x === x && e.y === y && (e.kind === 'FISH' ? !nw.water : !nw.walk)) e.dead = true;
        return 'torpağı dəyişdi: ' + nw.name;
      }
    }
    return '';
  }

  /* ----- simulation tick: bodies is every person alive ----- */
  tick(bodies) {
    this.bodies = bodies;
    this.time++;
    const tm = this.time;
    for (const b of bodies) if (b.alive) this.tickBody(b);
    // fires burn down, saplings grow
    if (tm % 4 === 0) {
      for (const i of this.fires) if (this.obj[i] === O.FIRE) { this.data[i] -= 4; if (this.data[i] <= 0) { this.setObj(i, 'ASH'); this.regrow.push({ t: tm + 600, idx: i, obj: 'NONE', ash: true }); } }
      if (this.grow.size && tm % 40 === 0) {
        for (const [i, g] of this.grow) {
          if (this.obj[i] !== O.SAPLING) { this.grow.delete(i); continue; }
          this.data[i] -= 40;
          if (this.data[i] <= 0) { this.setObj(i, g); this.grow.delete(i); this.grown = (this.grown || 0) + 1; this.lastGrown = { idx: i, obj: g }; }
        }
      }
    }
    if (tm % 20 === 0 && this.regrow.length) {
      const rg = this.regrow;
      for (let k = rg.length - 1; k >= 0; k--) {
        const r = rg[k];
        if (r.t > tm) continue;
        const occupied = (r.ash ? this.obj[r.idx] !== O.ASH : (this.obj[r.idx] !== 0 && this.obj[r.idx] !== O.STUMP && this.obj[r.idx] !== O.BERRY_BARE && this.obj[r.idx] !== O.CACTUS_BARE));
        if (this.occupied(r.idx % this.W, Math.floor(r.idx / this.W))) { r.t = tm + 100; continue; }
        if (!occupied) this.setObj(r.idx, r.obj);
        rg[k] = rg[rg.length - 1]; rg.pop();
      }
    }
    this.tickEnts(bodies);
  }
  tickBody(b) {
    const n = b.n, sl = b.sleeping ? 0.5 : 1, tr = this.tr(b), kid = b.child ? 0.75 : 1;
    const hot = n[3] > 88;
    n[0] -= 0.022 * sl * tr.hunger * kid;
    n[1] -= 0.035 * sl * (hot ? 2.2 : 1) * tr.thirst * kid;
    const ctx = b.sleeping ? this.structNear(b.x, b.y) : '';
    if (b.sleeping) n[2] += ctx === 'HOUSE' ? 0.26 : ctx === 'HUT' ? 0.20 : ctx === 'FIRE' ? 0.14 : 0.11;
    else n[2] -= 0.022 * tr.tire;
    let tmp = this.tempAt(b.x, b.y) + (b.equip.clothes ? 18 : 0);
    if (b.child && this.bodies) for (const o of this.bodies) { // a child pressed against a grown-up of its own people keeps warm
      if (o !== b && o.alive && !o.child && o.tribe === b.tribe && Math.abs(o.x - b.x) <= 1 && Math.abs(o.y - b.y) <= 1) { tmp += 12; break; }
    }
    b.felt = tmp;
    const wt = clamp(50 + (tmp - 18) * 3, 0, 100);
    n[3] += (wt - n[3]) * 0.012;
    if (n[0] <= 0) { n[0] = 0; this.hurtSlow(b, 0.12, 'aclıq'); }
    if (n[1] <= 0) { n[1] = 0; this.hurtSlow(b, 0.18, 'susuzluq'); }
    if (n[3] < 12) this.hurtSlow(b, 0.10, 'soyuq');
    if (n[2] <= 0) { n[2] = 0; b.collapse = true; }
    const age = this.time - b.born;
    if (age > b.life) this.hurtSlow(b, 0.05, 'qocalıq');
    else if (n[0] > 35 && n[1] > 35 && n[3] > 25) n[4] += 0.025 * (b.sleeping ? (ctx === 'HUT' ? 3 : 2) : 1);
    if (b.child && age >= GROW) { b.child = false; b.grewUp = true; }
    for (let k = 0; k < 5; k++) n[k] = clamp(n[k], 0, 100);
    if (n[4] <= 0) this.die(b);
  }
  hurtSlow(b, d, cause) { b.n[4] -= d; b.cause = cause; }
  die(b) {
    b.alive = false; b.sleeping = false;
    b.diedAt = { x: b.x, y: b.y, cause: b.cause || 'naməlum', age: this.time - b.born, t: this.time };
    this.fx.push({ x: b.x, y: b.y, text: '☠', color: '#ffffff', t: this.time });
  }
  tickEnts(bodies) {
    const tm = this.time, r = this.rnd, ents = this.ents, night = this.isNight();
    const live = bodies.filter((b) => b.alive);
    const nearest = (e, awake) => { let best = null, bd = 1e9; for (const b of live) { if (awake && b.sleeping) continue; const d = Math.max(Math.abs(b.x - e.x), Math.abs(b.y - e.y)); if (d < bd) { bd = d; best = b; } } return best ? { b: best, d: bd } : null; };
    for (let k = ents.length - 1; k >= 0; k--) {
      const e = ents[k];
      if (e.dead) { ents[k] = ents[ents.length - 1]; ents.pop(); continue; }
      if (e.cd > 0) { e.cd--; continue; }
      let mx = 0, my = 0;
      if (e.kind === 'RABBIT') {
        const nb = nearest(e, true);
        if (nb && nb.d <= 2) { const dx = nb.b.x - e.x, dy = nb.b.y - e.y; mx = -Math.sign(dx) || (r() < .5 ? 1 : -1); my = -Math.sign(dy) || (r() < .5 ? 1 : -1); e.cd = 3; }
        else { if (r() < 0.6) { e.cd = 6; continue; } mx = Math.floor(r() * 3) - 1; my = Math.floor(r() * 3) - 1; e.cd = 7; }
      } else if (e.kind === 'FISH') {
        mx = Math.floor(r() * 3) - 1; my = Math.floor(r() * 3) - 1; e.cd = 9;
      } else { // WOLF: hunts the nearest person it can reach
        const wn = night || e.fierce > tm; // wolves sent by the god hunt in daylight too
        let tg = null, td = 1e9;
        for (const b of live) {
          const d = Math.max(Math.abs(b.x - e.x), Math.abs(b.y - e.y));
          if (d >= td || (b.sleeping && this.structNear(b.x, b.y) === 'HUT')) continue;
          td = d; tg = b;
        }
        if (!wn && td > 9) { e.dead = true; continue; }
        const scared = this.fireNear(e.x, e.y, 4) || !wn;
        const dx = tg ? tg.x - e.x : 0, dy = tg ? tg.y - e.y : 0;
        if (scared) { mx = -Math.sign(dx); my = -Math.sign(dy); e.cd = 3; if (!wn && r() < 0.03) e.dead = true; }
        else if (tg && td <= 1) { this.hurt(tg, 7, 'canavar', 'e:WOLF'); e.cd = 9; continue; }
        else if (tg && td <= 7 && !this.fireNear(tg.x, tg.y, 3)) { mx = Math.sign(dx); my = Math.sign(dy); e.cd = 3; }
        else { mx = Math.floor(r() * 3) - 1; my = Math.floor(r() * 3) - 1; e.cd = 6; }
      }
      if (!mx && !my) continue;
      const nx = e.x + mx, ny = e.y + my;
      if (!this.inb(nx, ny)) continue;
      const i = ny * this.W + nx, tt = this.terr[i];
      if (this.obj[i]) continue;
      if (this.occupied(nx, ny)) continue;
      if (e.kind === 'FISH') { if (tt !== T.LAKE && tt !== T.SEA) continue; if (!this.nearWalk(nx, ny)) continue; }
      else if (!TERR[tt].walk) continue;
      else if (e.kind === 'RABBIT' && (tt === T.TUNDRA || tt === T.DESERT || tt === T.MOUNTAIN)) continue;
      e.px = e.x; e.py = e.y; e.x = nx; e.y = ny; e.mt = tm;
    }
    if (tm % 240 === 0) {
      let rb = 0, fs = 0;
      for (const e of ents) { if (e.kind === 'RABBIT') rb++; else if (e.kind === 'FISH') fs++; }
      if (rb < this.rabbitTarget) this.spawnEnt('RABBIT', live[Math.floor(r() * live.length)]);
      if (fs < this.fishTarget) this.spawnEnt('FISH', live[Math.floor(r() * live.length)]);
      // the night hunts every tribe alike: at most two wolves around each group of people
      if (night && live.length) {
        const byTribe = new Map(); for (const b of live) { let a = byTribe.get(b.tribe); if (!a) { a = []; byTribe.set(b.tribe, a); } a.push(b); }
        for (const grp of byTribe.values()) {
          const b0 = grp[Math.floor(r() * grp.length)];
          let wf = 0; for (const e of ents) if (e.kind === 'WOLF' && !e.dead && Math.max(Math.abs(e.x - b0.x), Math.abs(e.y - b0.y)) <= 22) wf++;
          if (wf < 2 && r() < 0.5) this.spawnEnt('WOLF', b0);
        }
      }
    }
  }
}

AW.World = World;
AW.TUNE = AW.TUNE || { urg: 0, beds: 12 }; // balance knobs (tests may change them)
AW.TERR = TERR; AW.T = T; AW.OBJ = OBJ; AW.O = O; AW.ENT = ENT; AW.ITEMS = ITEMS; AW.DAY = DAY;
AW.NEED_NAMES = NEED_NAMES; AW.GROW = GROW; AW.TRAITS_KEYS = Object.keys(TRAITS); AW.pairKey = pairKey; AW.clamp = clamp;
AW.RECIPE_COUNT = Object.keys(COMBINE).length;
// display name for any target key ("o:TREE", "t:LAKE", "e:WOLF") or item id
AW.nameOf = function (k) {
  if (k === 'hand') return 'Əl';
  if (ITEMS[k]) return ITEMS[k];
  const p = k.slice(0, 2), id = k.slice(2);
  if (p === 'o:') return OBJ[O[id]].name;
  if (p === 't:') return TERR[T[id]].name;
  if (p === 'e:') return ENT[id].name;
  return k;
};
})(typeof window !== 'undefined' ? window : globalThis);
