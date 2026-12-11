/* render.js — procedural pixel art. No image files: every sprite is drawn from rectangles in code. */
(function (G) {
'use strict';
const AW = G.AW;
const { TERR, T, OBJ, O } = AW;
const TS = 16;

const C = {
  k: '#1d1a26', w: '#f4f1e6', g1: '#2f6b34', g2: '#3f8a3a', g3: '#5fae4c', b1: '#5a3d24', b2: '#7a5433', b3: '#a37848',
  s1: '#5f5c63', s2: '#8a878c', s3: '#b3b0b4', r1: '#c23a3a', r2: '#ee6a62', p1: '#6a3fa0', p2: '#a273dc',
  y1: '#d9a53a', y2: '#f6d56a', y0: '#a8842f', o1: '#d9772e', o2: '#f0a060', c1: '#7ec8e8', c2: '#c9ecf8',
  t1: '#2f7a5a', t2: '#49a070', n1: '#2a2a30', cl: '#b0705a', cl2: '#c98a70', cl0: '#8f5646', d1: '#28594a', d2: '#3a7a62',
  f1: '#3a3f4a', f2: '#59606e', pk: '#e0508a', sh: 'rgba(20,16,30,.22)',
};
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function S(w, h, list) {
  const c = cv(w, h), g = c.getContext('2d');
  for (const r of list) { g.fillStyle = C[r[0]] || r[0]; g.fillRect(r[1], r[2], r[3], r[4]); }
  return c;
}
function art(rows, pal) {
  const c = cv(rows[0].length, rows.length), g = c.getContext('2d');
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const p = pal[row[x]]; if (p) { g.fillStyle = p; g.fillRect(x, y, 1, 1); } } });
  return c;
}

/* ---------- sprite definitions ---------- */
const BUSH = [['sh', 2, 13, 12, 2], ['g1', 2, 6, 12, 8], ['g1', 4, 4, 8, 11], ['g2', 3, 6, 9, 6], ['g3', 5, 5, 3, 2], ['g3', 9, 8, 2, 1]];
const dots = (a, b) => [[a, 4, 8, 2, 2], [a, 9, 6, 2, 2], [a, 10, 10, 2, 2], [a, 6, 11, 2, 2], [b, 4, 8, 1, 1], [b, 9, 6, 1, 1], [b, 10, 10, 1, 1], [b, 6, 11, 1, 1]];
const ROCK = [['sh', 2, 14, 12, 2], ['s1', 2, 5, 12, 10], ['s2', 3, 4, 10, 9], ['s3', 4, 4, 5, 2], ['s1', 8, 8, 1, 4], ['s1', 5, 10, 3, 1]];
const STONE = [['sh', 4, 13, 9, 1], ['s1', 5, 9, 7, 5], ['s2', 5, 8, 6, 4], ['s3', 6, 8, 3, 1]];
const FLINT = [['sh', 4, 13, 8, 1], ['f1', 5, 8, 6, 5], ['f1', 7, 6, 3, 2], ['f2', 6, 8, 3, 2], ['c2', 8, 7, 1, 1], ['f2', 9, 10, 1, 2]];
const MUSH = [['sh', 4, 14, 8, 1], ['w', 7, 10, 2, 4], ['b2', 4, 7, 8, 3], ['b2', 5, 6, 6, 1], ['b3', 6, 7, 2, 1]];
const TOAD = [['sh', 4, 14, 8, 1], ['w', 7, 10, 2, 4], ['r1', 4, 7, 8, 3], ['r1', 5, 5, 6, 2], ['w', 6, 6, 1, 1], ['w', 9, 7, 2, 1], ['w', 5, 8, 1, 1]];
const CLAYS = [['sh', 2, 14, 12, 1], ['cl', 3, 9, 10, 5], ['cl2', 4, 8, 7, 3], ['cl0', 3, 13, 10, 1], ['#dba58c', 5, 8, 3, 1]];
const CLAM = [['sh', 4, 13, 8, 1], ['#e8d8e0', 5, 10, 6, 3], ['#f6ecf2', 6, 9, 4, 2], ['#b89aa8', 5, 13, 6, 1], ['#b89aa8', 7, 10, 1, 3], ['#b89aa8', 9, 10, 1, 3]];
const CACT = [['sh', 4, 22, 9, 2], ['t1', 6, 8, 4, 15], ['t2', 7, 8, 1, 15], ['t1', 2, 12, 4, 2], ['t1', 2, 10, 2, 3], ['t1', 10, 14, 4, 2], ['t1', 12, 11, 2, 4], ['t2', 2, 10, 1, 2], ['t2', 12, 11, 1, 3]];
const HUTS = [['sh', 1, 22, 14, 2], ['b2', 2, 12, 12, 10], ['b1', 2, 12, 1, 10], ['b1', 13, 12, 1, 10], ['b1', 5, 12, 1, 10], ['b1', 10, 12, 1, 10], ['k', 7, 16, 3, 6],
  ['y1', 1, 9, 14, 3], ['y1', 2, 7, 12, 2], ['y1', 4, 5, 8, 2], ['y1', 6, 3, 4, 2], ['y0', 1, 11, 14, 1], ['y2', 5, 5, 3, 1], ['y2', 3, 8, 4, 1]];
const FURN = [['sh', 2, 15, 12, 1], ['s1', 3, 5, 10, 11], ['s2', 4, 4, 8, 11], ['s3', 5, 4, 4, 1], ['s1', 9, 1, 3, 4], ['s2', 10, 1, 1, 4]];
const FIREBASE = [['sh', 2, 14, 12, 1], ['s1', 2, 12, 2, 2], ['s1', 12, 12, 2, 2], ['b1', 3, 12, 10, 2], ['b2', 4, 11, 8, 1]];
const STICK = [['b2', 4, 11, 2, 2], ['b2', 6, 9, 2, 2], ['b2', 8, 7, 2, 2], ['b2', 10, 5, 2, 2], ['b3', 11, 4, 2, 1]];
const POT = (c, c0, top) => [[c, 4, 6, 8, 8], [c, 5, 4, 6, 2], [c0, 4, 13, 8, 1], [top, 6, 5, 4, 1], [c0, 4, 6, 1, 7]];

const OBJ_SPR = {
  TREE: [S(16, 24, [['sh', 3, 21, 10, 2], ['b1', 7, 15, 3, 7], ['b2', 8, 15, 1, 7], ['g1', 3, 3, 10, 12], ['g1', 2, 5, 12, 8], ['g1', 5, 1, 6, 14], ['g2', 4, 3, 8, 9], ['g2', 3, 6, 3, 4], ['g3', 5, 3, 4, 3], ['g3', 9, 6, 2, 2], ['g1', 6, 10, 2, 1], ['g1', 10, 9, 1, 2]])],
  PINE: [S(16, 24, [['sh', 3, 22, 10, 2], ['b1', 7, 19, 2, 4], ['d1', 7, 1, 2, 2], ['d1', 6, 3, 4, 3], ['d1', 5, 6, 6, 3], ['d1', 4, 9, 8, 3], ['d1', 3, 12, 10, 3], ['d1', 2, 15, 12, 4],
    ['d2', 7, 3, 1, 2], ['d2', 6, 6, 2, 2], ['d2', 5, 9, 2, 2], ['d2', 4, 12, 2, 2], ['d2', 3, 15, 3, 2], ['w', 7, 1, 2, 1], ['w', 5, 6, 2, 1], ['w', 9, 9, 2, 1], ['w', 3, 12, 2, 1], ['w', 10, 15, 3, 1]])],
  STUMP: [S(16, 16, [['sh', 4, 14, 8, 1], ['b1', 5, 9, 6, 5], ['b3', 5, 8, 6, 2], ['b2', 6, 8, 4, 1], ['b2', 7, 9, 2, 1]])],
  BERRY: [S(16, 16, BUSH.concat(dots('r1', 'r2')))],
  BERRY_BARE: [S(16, 16, BUSH)],
  NIGHTSHADE: [S(16, 16, [['sh', 2, 13, 12, 2], ['d1', 2, 6, 12, 8], ['d1', 4, 4, 8, 11], ['d2', 3, 6, 9, 6], ['t2', 5, 5, 3, 2]].concat(dots('p1', 'p2')))],
  FROSTBERRY: [S(16, 16, [['sh', 2, 13, 12, 2], ['#4a8a8a', 2, 6, 12, 8], ['#4a8a8a', 4, 4, 8, 11], ['#6fb0b0', 3, 6, 9, 6], ['w', 4, 4, 5, 1], ['w', 9, 5, 3, 1]].concat(dots('c1', 'c2')))],
  MUSHROOM: [S(16, 16, MUSH)], TOADSTOOL: [S(16, 16, TOAD)], STONE: [S(16, 16, STONE)], FLINT: [S(16, 16, FLINT)],
  BOULDER: [S(16, 16, ROCK)],
  ORE: [S(16, 16, ROCK.concat([['o1', 5, 6, 2, 2], ['o1', 10, 9, 2, 2], ['o1', 6, 11, 2, 1], ['o2', 5, 6, 1, 1], ['o2', 10, 9, 1, 1], ['o1', 11, 5, 1, 1]]))],
  COAL: [S(16, 16, ROCK.concat([['n1', 5, 6, 2, 2], ['n1', 10, 9, 2, 2], ['n1', 6, 11, 2, 1], ['n1', 11, 5, 2, 1], ['n1', 8, 7, 1, 1]]))],
  CACTUS: [S(16, 24, CACT.concat([['pk', 7, 6, 2, 2], ['pk', 2, 8, 2, 2], ['pk', 12, 9, 2, 2], ['#f48ab4', 7, 6, 1, 1]]))],
  CACTUS_BARE: [S(16, 24, CACT)],
  REED: [S(16, 16, [['g2', 4, 5, 1, 10], ['g2', 7, 3, 1, 12], ['g2', 10, 6, 1, 9], ['g2', 12, 8, 1, 7], ['b2', 4, 3, 1, 3], ['b2', 7, 1, 1, 3], ['b2', 10, 4, 1, 3], ['g3', 5, 9, 1, 6]])],
  TALLGRASS: [S(16, 16, [['g3', 3, 8, 1, 6], ['g3', 5, 6, 1, 8], ['g2', 7, 9, 1, 5], ['g3', 9, 7, 1, 7], ['g2', 11, 8, 1, 6], ['g3', 12, 10, 1, 4], ['y2', 5, 5, 1, 1], ['y2', 9, 6, 1, 1]])],
  CLAY: [S(16, 16, CLAYS)],
  DRIFTWOOD: [S(16, 16, [['sh', 2, 13, 11, 1], ['b3', 2, 10, 11, 2], ['b2', 2, 12, 11, 1], ['b3', 9, 7, 2, 4], ['#c9a878', 3, 10, 4, 1]])],
  CLAM: [S(16, 16, CLAM)],
  FIRE: [S(16, 16, FIREBASE.concat([['r1', 6, 6, 4, 6], ['o1', 5, 8, 6, 4], ['y1', 7, 7, 2, 5], ['y2', 7, 9, 2, 3]])),
         S(16, 16, FIREBASE.concat([['r1', 5, 7, 5, 5], ['o1', 6, 4, 3, 8], ['y1', 6, 8, 3, 4], ['y2', 7, 10, 2, 2], ['o1', 10, 4, 1, 1]]))],
  ASH: [S(16, 16, [['n1', 4, 12, 8, 2], ['s1', 5, 11, 5, 1], ['s2', 7, 12, 2, 1]])],
  HUT: [S(16, 24, HUTS)],
  FURNACE: [S(16, 16, FURN.concat([['k', 6, 10, 4, 4]]))],
  FURNACE_LIT: [S(16, 16, FURN.concat([['o1', 6, 10, 4, 4], ['y2', 7, 11, 2, 3], ['#d8d8d8', 10, 0, 2, 1]])), S(16, 16, FURN.concat([['r1', 6, 10, 4, 4], ['y1', 7, 12, 2, 2], ['#d8d8d8', 11, 0, 2, 1]]))],
  GIFT: [S(16, 16, [['sh', 2, 14, 12, 1], ['b1', 3, 7, 10, 7], ['b2', 4, 8, 8, 5], ['y1', 3, 6, 10, 2], ['y2', 4, 6, 8, 1], ['p2', 7, 6, 2, 8], ['p1', 7, 9, 2, 1], ['y2', 7, 9, 2, 2], ['w', 12, 3, 1, 1], ['w', 2, 4, 1, 1]])],
  SAPLING: [S(16, 16, [['b1', 7, 14, 2, 1], ['g2', 7, 10, 2, 4], ['g3', 5, 9, 3, 2], ['g3', 8, 8, 3, 2]])],
  WILDWHEAT: [S(16, 16, [['g2', 4, 8, 1, 6], ['g2', 8, 6, 1, 8], ['g2', 11, 9, 1, 5], ['y0', 3, 5, 2, 3], ['y0', 7, 3, 2, 3], ['y0', 10, 6, 2, 3], ['y1', 4, 5, 1, 1], ['y1', 8, 3, 1, 1]])],
  WHEAT: [S(16, 16, [['b1', 1, 14, 14, 1], ['y0', 2, 7, 1, 7], ['y0', 5, 6, 1, 8], ['y0', 8, 7, 1, 7], ['y0', 11, 6, 1, 8], ['y0', 14, 7, 1, 7],
    ['y1', 1, 4, 3, 3], ['y1', 4, 3, 3, 3], ['y1', 7, 4, 3, 3], ['y1', 10, 3, 3, 3], ['y1', 13, 4, 2, 3], ['y2', 2, 4, 1, 1], ['y2', 5, 3, 1, 1], ['y2', 8, 4, 1, 1], ['y2', 11, 3, 1, 1]])],
  HOUSE: [S(16, 24, [['sh', 0, 22, 16, 2], ['cl', 1, 11, 14, 11], ['cl0', 1, 14, 14, 1], ['cl0', 1, 18, 14, 1], ['cl0', 4, 11, 1, 3], ['cl0', 10, 15, 1, 3], ['cl0', 6, 19, 1, 3], ['cl0', 12, 19, 1, 3],
    ['k', 6, 15, 4, 7], ['b2', 7, 16, 2, 6], ['c1', 11, 12, 3, 2], ['k', 11, 12, 3, 1],
    ['r1', 0, 8, 16, 3], ['r1', 1, 6, 14, 2], ['r1', 3, 4, 10, 2], ['r1', 5, 2, 6, 2], ['r2', 2, 8, 12, 1], ['r2', 4, 5, 6, 1], ['s1', 11, 1, 2, 4]])],
  WELL: [S(16, 16, [['sh', 2, 14, 12, 1], ['s1', 3, 8, 10, 6], ['s2', 4, 8, 8, 2], ['c1', 5, 9, 6, 1], ['s3', 3, 8, 10, 1], ['b2', 3, 2, 1, 7], ['b2', 12, 2, 1, 7], ['b1', 3, 2, 10, 1], ['y1', 7, 3, 1, 4], ['b3', 6, 6, 3, 2]])],
};
const berry = (a, b) => [[a, 4, 8, 3, 3], [a, 9, 7, 3, 3], [a, 7, 11, 3, 3], [b, 4, 8, 1, 1], [b, 9, 7, 1, 1], [b, 7, 11, 1, 1], ['g2', 7, 5, 2, 2]];
const meat = (a, b) => [[a, 4, 6, 8, 6], [b, 5, 6, 5, 3], ['w', 11, 10, 3, 2], ['w', 13, 9, 1, 4]];
const fish = (a, b) => [[a, 3, 7, 8, 4], [b, 4, 7, 5, 1], [a, 11, 6, 2, 6], ['k', 5, 8, 1, 1]];
const axe = (h, hl) => [['b2', 7, 4, 2, 10], [h, 9, 4, 4, 4], [hl, 9, 4, 3, 1], [h, 4, 5, 3, 2]];
const ITEM_SPR = {
  stick: S(16, 16, STICK), stone: S(16, 16, STONE), flint: S(16, 16, FLINT),
  fiber: S(16, 16, [['g3', 4, 5, 1, 8], ['g3', 6, 4, 1, 9], ['g2', 8, 5, 1, 8], ['g3', 10, 6, 1, 7], ['y1', 3, 9, 9, 1]]),
  berry: S(16, 16, berry('r1', 'r2')), nightberry: S(16, 16, berry('p1', 'p2')), frostberry: S(16, 16, berry('c1', 'c2')),
  mushroom: S(16, 16, MUSH), toadstool: S(16, 16, TOAD),
  cactusfruit: S(16, 16, [['pk', 5, 6, 6, 7], ['#f48ab4', 6, 7, 2, 2], ['g2', 7, 4, 2, 2]]),
  clam: S(16, 16, CLAM), rawmeat: S(16, 16, meat('r1', 'r2')), cookedmeat: S(16, 16, meat('b2', 'b3')),
  rawfish: S(16, 16, fish('#7fb0d0', '#a8d0e8')), cookedfish: S(16, 16, fish('o1', 'o2')),
  hide: S(16, 16, [['b3', 3, 4, 10, 9], ['b2', 3, 4, 2, 2], ['b2', 11, 4, 2, 2], ['b2', 3, 11, 2, 2], ['b2', 11, 11, 2, 2], ['#c9a878', 6, 6, 4, 4]]),
  clay: S(16, 16, CLAYS),
  ore: S(16, 16, [['s2', 4, 6, 8, 7], ['s1', 4, 12, 8, 1], ['o1', 6, 7, 2, 2], ['o1', 9, 10, 2, 2], ['o2', 6, 7, 1, 1]]),
  coal: S(16, 16, [['n1', 4, 6, 8, 7], ['#44444c', 5, 7, 3, 2], ['k', 4, 12, 8, 1]]),
  log: S(16, 16, [['b2', 2, 6, 12, 5], ['b1', 2, 10, 12, 1], ['b3', 2, 6, 2, 5], ['b1', 3, 8, 1, 1]]),
  sharpstone: S(16, 16, [['s2', 7, 4, 2, 2], ['s2', 6, 6, 4, 2], ['s2', 5, 8, 6, 2], ['s1', 4, 10, 8, 2], ['s3', 7, 5, 1, 4]]),
  rope: S(16, 16, [['y1', 4, 5, 8, 2], ['y1', 4, 9, 8, 2], ['y1', 3, 6, 2, 4], ['y1', 11, 6, 2, 4], ['y0', 5, 7, 6, 2], ['y1', 11, 11, 2, 3]]),
  spear: S(16, 16, STICK.concat([['s3', 12, 2, 2, 3], ['s2', 11, 3, 1, 2]])),
  handle: S(16, 16, STICK.concat([['y1', 6, 9, 2, 2], ['y1', 8, 7, 2, 1]])),
  axe: S(16, 16, axe('s2', 's3')),
  pickaxe: S(16, 16, [['b2', 7, 5, 2, 9], ['s2', 3, 3, 10, 2], ['s1', 2, 5, 2, 1], ['s1', 12, 5, 2, 1], ['s3', 5, 3, 4, 1]]),
  firekit: S(16, 16, [['b2', 3, 10, 8, 2], ['b2', 6, 7, 2, 8], ['f1', 10, 4, 3, 3], ['y2', 9, 3, 1, 1], ['y2', 13, 6, 1, 1]]),
  rawpot: S(16, 16, POT('cl', 'cl0', 'k')), pot: S(16, 16, POT('#c9662e', '#9a4a1e', 'k')), waterpot: S(16, 16, POT('#c9662e', '#9a4a1e', '#6fc0e8')),
  wall: S(16, 16, [['b2', 2, 3, 12, 10], ['b1', 5, 3, 1, 10], ['b1', 9, 3, 1, 10], ['b3', 2, 3, 12, 1]]),
  hutkit: S(16, 16, [['b2', 4, 9, 8, 5], ['y1', 3, 6, 10, 3], ['y1', 5, 4, 6, 2], ['k', 7, 11, 2, 3]]),
  raft: S(16, 16, [['b2', 2, 5, 12, 2], ['b3', 2, 8, 12, 2], ['b2', 2, 11, 12, 2], ['y1', 4, 4, 1, 10], ['y1', 11, 4, 1, 10]]),
  furnacekit: S(16, 16, [['s2', 4, 5, 8, 9], ['k', 6, 9, 4, 3], ['s1', 9, 3, 2, 2]]),
  ingot: S(16, 16, [['o1', 3, 8, 10, 4], ['o2', 4, 7, 8, 2], ['#a85a20', 3, 12, 10, 1]]),
  coppertool: S(16, 16, axe('o1', 'o2')),
  copperspear: S(16, 16, STICK.concat([['o2', 12, 2, 2, 3], ['o1', 11, 3, 1, 2]])),
  clothes: S(16, 16, [['b3', 4, 4, 8, 9], ['b3', 2, 4, 2, 5], ['b3', 12, 4, 2, 5], ['#c9a878', 6, 4, 4, 2], ['b2', 4, 12, 8, 1]]),
  bag: S(16, 16, [['y1', 4, 7, 8, 7], ['y0', 4, 13, 8, 1], ['y1', 6, 4, 1, 3], ['y1', 9, 4, 1, 3], ['y1', 6, 3, 4, 1], ['y0', 7, 9, 2, 2]]),
  grain: S(16, 16, [['y0', 5, 4, 2, 3], ['y0', 9, 5, 2, 3], ['y0', 6, 9, 2, 3], ['y0', 10, 10, 2, 3], ['y1', 5, 4, 1, 1], ['y1', 9, 5, 1, 1], ['y1', 6, 9, 1, 1], ['y1', 10, 10, 1, 1]]),
  flour: S(16, 16, [['#e9e2cf', 4, 6, 8, 8], ['#cfc6b0', 4, 13, 8, 1], ['b3', 6, 4, 4, 2], ['w', 6, 7, 3, 2]]),
  bread: S(16, 16, [['b3', 3, 7, 10, 6], ['b2', 3, 12, 10, 1], ['#e0b070', 4, 6, 8, 2], ['b2', 5, 8, 1, 2], ['b2', 8, 8, 1, 2], ['b2', 11, 8, 1, 2]]),
  brick: S(16, 16, [['cl', 3, 6, 10, 6], ['cl0', 3, 11, 10, 1], ['cl2', 3, 6, 10, 1], ['cl0', 8, 6, 1, 3]]),
  housekit: S(16, 16, [['cl', 3, 8, 10, 6], ['k', 7, 10, 2, 4], ['r1', 2, 6, 12, 2], ['r1', 4, 4, 8, 2]]),
  wellkit: S(16, 16, [['s1', 3, 8, 10, 6], ['s2', 4, 8, 8, 2], ['b2', 3, 3, 1, 6], ['b2', 12, 3, 1, 6], ['b1', 3, 3, 10, 1]]),
};
const GOD_SPR = {
  bolt: S(16, 16, [['y2', 8, 1, 3, 5], ['y2', 6, 5, 5, 2], ['y2', 6, 7, 3, 4], ['y1', 5, 10, 3, 3], ['y1', 4, 13, 2, 2]]),
  erase: S(16, 16, [['r1', 3, 3, 2, 2], ['r1', 5, 5, 2, 2], ['r1', 7, 7, 2, 2], ['r1', 9, 9, 2, 2], ['r1', 11, 11, 2, 2], ['r2', 11, 3, 2, 2], ['r2', 9, 5, 2, 2], ['r2', 5, 9, 2, 2], ['r2', 3, 11, 2, 2]]),
  heal: S(16, 16, [['r2', 3, 4, 4, 4], ['r2', 9, 4, 4, 4], ['r2', 2, 5, 12, 4], ['r2', 4, 9, 8, 2], ['r2', 6, 11, 4, 2], ['r2', 7, 13, 2, 1], ['w', 4, 5, 2, 1]]),
  bloom: S(16, 16, [['g2', 7, 9, 2, 6], ['g3', 5, 11, 2, 2], ['g3', 9, 12, 2, 2], ['pk', 6, 2, 4, 2], ['pk', 4, 4, 2, 4], ['pk', 10, 4, 2, 4], ['pk', 6, 8, 4, 1], ['y2', 6, 4, 4, 4]]),
  day: S(16, 16, [['y2', 5, 5, 6, 6], ['y1', 7, 1, 2, 2], ['y1', 7, 13, 2, 2], ['y1', 1, 7, 2, 2], ['y1', 13, 7, 2, 2], ['y1', 3, 3, 1, 1], ['y1', 12, 3, 1, 1], ['y1', 3, 12, 1, 1], ['y1', 12, 12, 1, 1]]),
  night: S(16, 16, [['#c8d2f6', 6, 2, 5, 12], ['#c8d2f6', 4, 4, 8, 8], ['k', 8, 2, 5, 9], ['k', 7, 4, 2, 5], ['w', 12, 3, 1, 1], ['w', 13, 9, 1, 1]]),
  cold: S(16, 16, [['c2', 7, 1, 2, 14], ['c2', 1, 7, 14, 2], ['c1', 4, 4, 2, 2], ['c1', 10, 4, 2, 2], ['c1', 4, 10, 2, 2], ['c1', 10, 10, 2, 2], ['w', 7, 7, 2, 2]]),
  heat: S(16, 16, [['o1', 4, 4, 8, 8], ['o2', 5, 5, 6, 6], ['r1', 7, 0, 2, 3], ['r1', 7, 13, 2, 3], ['r1', 0, 7, 3, 2], ['r1', 13, 7, 3, 2], ['y2', 6, 6, 3, 3]]),
  steal: S(16, 16, [['y1', 4, 7, 8, 7], ['y0', 4, 13, 8, 1], ['y1', 6, 4, 1, 3], ['y1', 9, 4, 1, 3], ['y1', 6, 3, 4, 1], ['r1', 5, 8, 2, 2], ['r1', 7, 10, 2, 2], ['r1', 9, 12, 2, 1], ['r1', 9, 8, 2, 2], ['r1', 5, 12, 2, 1]]),
};
GOD_SPR.wolves = null;
const AGENT_PAL = { k: '#1d1a26', w: '#ece7d8', s: '#b6b0a2', v: '#243240', e: '#6ff0ff', a: '#ffb43a' };
const AGENT_FUR = Object.assign({}, AGENT_PAL, { w: '#a37848', s: '#7a5433' });
const AG_TOP = ['....a.......', '....k.......', '..kkkkkkkk..', '.kwwwwwwwwk.', '.kwvvvvvvwk.', '.kwvevvevwk.', '.kwvvvvvvwk.', '.kwwwwwwwsk.', '..kkkkkkkk..', '..kswwwwsk..', '.kskwwwwksk.', '.kskwwwwksk.', '..kkwwwwkk..'];
const AG_L1 = ['...kskksk...', '...kk..kk...'], AG_L2 = ['..ksk..ksk..', '..kk....kk..'];
function agentSet(pal) { return [art(AG_TOP.concat(AG_L1), pal), art(AG_TOP.concat(AG_L2), pal)]; }
const AGENT = { plain: agentSet(AGENT_PAL), fur: agentSet(AGENT_FUR) };
function shade(hex, k) { const v = parseInt(hex.slice(1), 16); const f = (s) => Math.max(0, Math.min(255, Math.round(((v >> s) & 255) * k))); return 'rgb(' + f(16) + ',' + f(8) + ',' + f(0) + ')'; }
// each tribe wears its own colour: body tint and antenna light
const TRIBE_SPR = AW.TRIBE_DEFS.map((d) => ({
  plain: agentSet(Object.assign({}, AGENT_PAL, { w: d.body, s: shade(d.body, 0.78), a: d.color })),
  fur: agentSet(Object.assign({}, AGENT_FUR, { a: d.color })),
  flag: S(10, 16, [['b1', 1, 2, 2, 14], ['k', 0, 15, 4, 1], [d.color, 3, 2, 7, 5], [shade(d.color, 0.7), 3, 6, 7, 1], ['w', 4, 3, 1, 1]]),
}));
const RABBIT = art(['.k..k.....', '.wk.wk....', '.wk.wk....', 'kwwwwwkk..', 'kwewwwwwk.', 'kwwwwwwwwk', '.kwwkkwwwk', '..kk..kkk.'], { k: '#3a3340', w: '#efe7d6', e: '#1d1a26' });
const WOLF = art(['k.k...........', 'kgkk..........', 'kgggkkkkkkk...', 'kgegggggggggk.', '.kggggggggggkk', '..kgggggggggkk', '..kgkkkkkkgk..', '..kgk....kgk..', '..kk.....kk...'], { k: '#1d1a26', g: '#6d7280', e: '#ffd34a' });
const FISH = art(['..kkk...', '.kbbbk.k', 'kbebbbkk', '.kbbbk.k', '..kkk...'], { k: 'rgba(20,40,70,.7)', b: '#f39a52', e: '#1d1a26' });
const ENT_SPR = { RABBIT, WOLF, FISH };

/* ---------- terrain tiles ---------- */
const TCOL = [
  ['#1f4a7a', '#1b4270', '#27568a'], ['#2f6fa8', '#2a659b', '#3b7fb8'], ['#3f9ad0', '#388dc2', '#62b6e2'],
  ['#e6d59a', '#d6c283', '#f2e4b4'], ['#6fb24a', '#62a242', '#84c25c'], ['#4a8a3c', '#3f7a34', '#579845'],
  ['#e2b866', '#d1a552', '#edc97c'], ['#5a7048', '#4b6140', '#3f6a66'], ['#e8eef2', '#d2dee8', '#ffffff'],
  ['#8d8a86', '#7b7874', '#a19e99'], ['#6a6770', '#57545e', '#f4f6f8'],
];
function terrTile(tt, v) {
  const c = cv(TS, TS), g = c.getContext('2d'), col = TCOL[tt];
  g.fillStyle = col[0]; g.fillRect(0, 0, TS, TS);
  const h = (i) => AW.hash2(i, v * 31 + tt, 977 + tt * 13);
  const n = (tt === T.TUNDRA || tt === T.BEACH || tt === T.DESERT) ? 7 : 10;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(h(i * 3) * 15), y = Math.floor(h(i * 3 + 1) * 15), k = h(i * 3 + 2);
    g.fillStyle = k < 0.55 ? col[1] : col[2];
    if (tt <= T.LAKE) g.fillRect(x, y, 3, 1);
    else if (tt === T.GRASS || tt === T.FOREST) g.fillRect(x, y, 1, 2);
    else if (tt === T.MOUNTAIN || tt === T.PEAK) g.fillRect(x, y, 2 + (k > 0.7 ? 1 : 0), 2);
    else if (tt === T.SWAMP) g.fillRect(x, y, k > 0.7 ? 4 : 2, k > 0.7 ? 2 : 1);
    else g.fillRect(x, y, 1, 1);
  }
  if (tt === T.DESERT) { g.fillStyle = col[1]; g.fillRect(2 + v * 2, 5, 6, 1); g.fillRect(6, 11 - v, 7, 1); }
  if (tt === T.PEAK) { g.fillStyle = col[2]; g.fillRect(3, 2 + v, 9, 4); g.fillRect(5, 6 + v, 6, 2); g.fillStyle = '#d4dfe8'; g.fillRect(4, 5 + v, 3, 1); }
  return c;
}
const MINI = ['#1f4a7a', '#2f6fa8', '#49a4d8', '#e6d59a', '#72b54c', '#3f7f38', '#e2b866', '#56704a', '#eef3f6', '#8d8a86', '#5f5c66'];

class Renderer {
  constructor(canvas, mini) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.mini = mini; this.mctx = mini.getContext('2d');
    this.cam = { x: 0, y: 0, zoom: 3, follow: true };
    this.fogOn = true;
    this.light = cv(8, 8);
    this.tiles = TERR.map((_, tt) => [0, 1, 2, 3].map(v => terrTile(tt, v)));
    this.frame = 0;
  }
  setSim(sim) {
    this.sim = sim; this.sel = null;
    const w = sim.world, W = w.W, H = w.H;
    this.base = cv(W * TS, H * TS);
    this.bctx = this.base.getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) this.paintTile(x, y);
    this.boltSeen = w.bolts;
    this.fog = cv(W, H); this.fogCtx = this.fog.getContext('2d');
    this.fogData = this.fogCtx.createImageData(W, H);
    this.mini.width = W; this.mini.height = H;
    this.miniData = this.mctx.createImageData(W, H);
    const fd = this.fogData.data, md = this.miniData.data;
    for (let i = 0; i < W * H; i++) { fd[i * 4] = 18; fd[i * 4 + 1] = 16; fd[i * 4 + 2] = 28; fd[i * 4 + 3] = 255; md[i * 4] = 30; md[i * 4 + 1] = 27; md[i * 4 + 2] = 44; md[i * 4 + 3] = 255; }
    // the fog lifts wherever any tribe has been
    for (const t of sim.tribes) { const L = t.lore, ex = L.explored; L.newExplored.length = 0; for (let i = 0; i < W * H; i++) if (ex[i]) this.reveal(i); }
    this.fogDirty = true;
    const c0 = sim.tribes[0].camp;
    this.cam.x = (c0.x + 0.5) * TS; this.cam.y = (c0.y + 0.5) * TS;
  }
  seen(i) { for (const t of this.sim.tribes) if (t.lore.explored[i]) return true; return false; }
  paintTile(x, y) { // base tile, then soften its borders: dithering between biomes, foam where water meets land
    const w = this.sim.world, W = w.W, H = w.H, g = this.bctx, tt = w.terr[y * W + x];
    g.drawImage(this.tiles[tt][Math.floor(AW.hash2(x, y, 5) * 4)], x * TS, y * TS);
    const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let k = 0; k < 4; k++) {
      const nx = x + NB[k][0], ny = y + NB[k][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nt = w.terr[ny * W + nx];
      if (nt === tt) continue;
      const water = tt <= T.LAKE, nwater = nt <= T.LAKE;
      if (water && !nwater) {
        g.fillStyle = 'rgba(255,255,255,.55)';
        for (let p = 0; p < TS; p += 1) {
          if (AW.hash2(x * 16 + p, y * 16 + k, 71) < 0.45) continue;
          const d = AW.hash2(p, x + y * 7, 3 + k) < 0.3 ? 1 : 0;
          if (k === 0) g.fillRect(x * TS + TS - 1 - d, y * TS + p, 1, 1); else if (k === 1) g.fillRect(x * TS + d, y * TS + p, 1, 1);
          else if (k === 2) g.fillRect(x * TS + p, y * TS + TS - 1 - d, 1, 1); else g.fillRect(x * TS + p, y * TS + d, 1, 1);
        }
      } else if (nt > tt && !(water || nwater)) {
        g.fillStyle = TCOL[nt][0];
        for (let p = 0; p < TS; p++) {
          const q = AW.hash2(x * 16 + p, y * 16 + k, 19);
          const d = q < 0.45 ? 1 : q < 0.7 ? 2 : q < 0.82 ? 3 : 0;
          if (!d) continue;
          if (k === 0) g.fillRect(x * TS + TS - d, y * TS + p, d, 1); else if (k === 1) g.fillRect(x * TS, y * TS + p, d, 1);
          else if (k === 2) g.fillRect(x * TS + p, y * TS + TS - d, 1, d); else g.fillRect(x * TS + p, y * TS, 1, d);
        }
      }
    }
  }
  reveal(i) {
    const c = MINI[this.sim.world.terr[i]], md = this.miniData.data;
    this.fogData.data[i * 4 + 3] = 0;
    md[i * 4] = parseInt(c.slice(1, 3), 16); md[i * 4 + 1] = parseInt(c.slice(3, 5), 16); md[i * 4 + 2] = parseInt(c.slice(5, 7), 16);
  }
  resize() {
    const c = this.canvas, dpr = Math.min(2, G.devicePixelRatio || 1);
    const w = Math.max(50, Math.floor(c.clientWidth * dpr)), h = Math.max(50, Math.floor(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.dpr = dpr;
  }
  screenToTile(sx, sy) {
    const sc = this.cam.zoom * this.dpr, c = this.canvas;
    const wx = this.cam.x + (sx * this.dpr - c.width / 2) / sc, wy = this.cam.y + (sy * this.dpr - c.height / 2) / sc;
    return { x: Math.floor(wx / TS), y: Math.floor(wy / TS) };
  }
  agentPos(b, frac) {
    const w = this.sim.world;
    const t = AW.clamp((w.time + frac - b.mvStart) / (b.mvDur || 1), 0, 1);
    return { x: b.px + (b.x - b.px) * t, y: b.py + (b.y - b.py) * t, moving: t < 1 };
  }
  draw(frac) {
    const sim = this.sim; if (!sim) return;
    this.resize(); this.frame++;
    const w = sim.world, W = w.W, H = w.H, sel = this.sel;
    const ctx = this.ctx, c = this.canvas, cam = this.cam;
    // newly explored tiles → fog + minimap
    for (const t of sim.tribes) { const ne = t.lore.newExplored; if (ne.length) { for (const i of ne) this.reveal(i); ne.length = 0; this.fogDirty = true; } }
    if (w.terrDirty.length) { // the god reshaped the land
      for (const i of w.terrDirty) { const tx = i % W, ty = (i - tx) / W; for (const d of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.inb(tx + d[0], ty + d[1])) this.paintTile(tx + d[0], ty + d[1]); if (this.seen(i)) this.reveal(i); }
      w.terrDirty.length = 0;
    }
    if (this.fogDirty) { this.fogCtx.putImageData(this.fogData, 0, 0); this.fogDirty = false; }
    const ap = sel && sel.alive ? this.agentPos(sel, frac) : null;
    if (cam.follow && ap) {
      const tx = (ap.x + 0.5) * TS, ty = (ap.y + 0.5) * TS;
      const dx = tx - cam.x, dy = ty - cam.y;
      const nowT = performance.now(), k = 1 - Math.exp(-Math.min(0.25, (nowT - (this.lastT || nowT)) / 1000) * 8);
      this.lastT = nowT;
      if (Math.abs(dx) + Math.abs(dy) > 600) { cam.x = tx; cam.y = ty; } else { cam.x += dx * k; cam.y += dy * k; }
    }
    const sc = cam.zoom * this.dpr;
    const vw = c.width / sc, vh = c.height / sc;
    cam.x = AW.clamp(cam.x, Math.min(vw / 2, W * TS / 2), Math.max(W * TS - vw / 2, W * TS / 2));
    cam.y = AW.clamp(cam.y, Math.min(vh / 2, H * TS / 2), Math.max(H * TS - vh / 2, H * TS / 2));
    const left = Math.round((cam.x - vw / 2) * sc) / sc, top = Math.round((cam.y - vh / 2) * sc) / sc;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#12101c'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(sc, 0, 0, sc, -left * sc, -top * sc);
    ctx.imageSmoothingEnabled = false;
    const x0 = Math.max(0, Math.floor(left / TS)), y0 = Math.max(0, Math.floor(top / TS));
    const x1 = Math.min(W - 1, Math.ceil((left + vw) / TS)), y1 = Math.min(H - 1, Math.ceil((top + vh) / TS) + 1);
    ctx.drawImage(this.base, x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS, x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS);
    // water shimmer
    const ph = Math.floor(performance.now() / 420);
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (w.terr[y * W + x] > T.LAKE) continue;
      const r = AW.hash2(x, y, ph + ((x * 3 + y) % 5));
      if (r < 0.16) ctx.fillRect(x * TS + Math.floor(r * 70), y * TS + 3 + Math.floor(r * 55), 3, 1);
    }
    // creatures by row
    const rows = new Map();
    const putRow = (y, fn) => { const k = Math.round(y); let a = rows.get(k); if (!a) { a = []; rows.set(k, a); } a.push(fn); };
    for (const e of w.ents) {
      if (e.dead || e.x < x0 - 1 || e.x > x1 + 1 || e.y < y0 - 1 || e.y > y1 + 1) continue;
      const t = AW.clamp((w.time + frac - e.mt) / 3, 0, 1);
      const ex = e.px + (e.x - e.px) * t, ey = e.py + (e.y - e.py) * t;
      const spr = ENT_SPR[e.kind];
      putRow(e.y, () => {
        const px = Math.round(ex * TS + (TS - spr.width) / 2), py = Math.round(ey * TS + TS - spr.height - (e.kind === 'FISH' ? 5 : 1));
        if (e.kind === 'FISH') { ctx.globalAlpha = 0.75; ctx.drawImage(spr, px, py); ctx.globalAlpha = 1; return; }
        if (e.x < e.px) { ctx.save(); ctx.translate(px + spr.width, py); ctx.scale(-1, 1); ctx.drawImage(spr, 0, 0); ctx.restore(); } else ctx.drawImage(spr, px, py);
      });
    }
    const pos = new Map();
    for (const b of sim.bodies) {
      if (!b.alive || b.x < x0 - 1 || b.x > x1 + 1 || b.y < y0 - 1 || b.y > y1 + 1) continue;
      const p = this.agentPos(b, frac); pos.set(b, p);
      putRow(Math.ceil(p.y - 0.01), () => this.drawAgent(ctx, p, b, w, b === sel));
    }
    for (const t of sim.tribes) for (const c of t.towns) { // a flag over every inhabited town
      if (!c.pop || c.x < x0 - 1 || c.x > x1 + 1 || c.y < y0 - 1 || c.y > y1 + 1) continue;
      const f = TRIBE_SPR[t.id].flag, o = w.obj[c.y * W + c.x], roof = o && OBJ[o].tall;
      putRow(c.y, () => ctx.drawImage(f, c.x * TS + (roof ? 11 : 3), c.y * TS + TS - f.height - (roof ? 14 : 0)));
    }
    const flick = Math.floor(performance.now() / 160) % 2;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = w.obj[y * W + x]; if (!o) continue;
        const set = OBJ_SPR[OBJ[o].id]; if (!set) continue;
        const spr = set.length > 1 ? set[flick] : set[0];
        ctx.drawImage(spr, x * TS, y * TS + TS - spr.height);
      }
      const a = rows.get(y); if (a) for (const fn of a) fn();
    }
    // fog of war (what the creature has not seen yet)
    if (this.fogOn) { ctx.globalAlpha = 0.9; ctx.drawImage(this.fog, x0, y0, x1 - x0 + 1, y1 - y0 + 1, x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS); ctx.globalAlpha = 1; }
    // night
    const dark = (1 - w.light()) * 0.66;
    if (dark > 0.02) {
      const L = this.light, lw = Math.ceil(vw / 2) + 2, lh = Math.ceil(vh / 2) + 2;
      if (L.width !== lw || L.height !== lh) { L.width = lw; L.height = lh; }
      const lg = L.getContext('2d');
      lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, lw, lh);
      lg.fillStyle = 'rgba(14,16,52,' + dark.toFixed(3) + ')'; lg.fillRect(0, 0, lw, lh);
      lg.globalCompositeOperation = 'destination-out';
      const hole = (wx, wy, r, a) => { const cx = (wx - left) / 2, cy = (wy - top) / 2; const gr = lg.createRadialGradient(cx, cy, 1, cx, cy, r / 2); gr.addColorStop(0, 'rgba(0,0,0,' + a + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = gr; lg.fillRect(cx - r / 2, cy - r / 2, r, r); };
      for (const i of w.fires) { const fx = i % W, fy = Math.floor(i / W); if (w.obj[i] === O.HUT) continue; if (fx < x0 - 6 || fx > x1 + 6 || fy < y0 - 6 || fy > y1 + 6) continue; hole((fx + 0.5) * TS, (fy + 0.5) * TS, 92 + flick * 5, 0.95); }
      for (const p of pos.values()) hole((p.x + 0.5) * TS, (p.y + 0.4) * TS, 46, 0.55);
      ctx.drawImage(L, left, top, lw * 2, lh * 2);
    }
    // where the god's hand is pointing
    const gh = this.ghost;
    if (gh && w.inb(gh.x, gh.y)) {
      const gx = gh.x * TS, gy = gh.y * TS;
      if (gh.spr) { ctx.globalAlpha = 0.72; ctx.drawImage(gh.spr, gx + Math.floor((TS - gh.spr.width) / 2), gy + TS - gh.spr.height); ctx.globalAlpha = 1; }
      ctx.strokeStyle = '#b79cff'; ctx.lineWidth = 1; ctx.strokeRect(gx + 0.5, gy + 0.5, TS - 1, TS - 1);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // weather sent from above, lightning flash
    const wth = w.weather && w.weather.until > w.time ? w.weather.kind : '';
    if (wth) {
      ctx.fillStyle = wth === 'cold' ? 'rgba(190,225,255,.18)' : 'rgba(255,140,50,.14)'; ctx.fillRect(0, 0, c.width, c.height);
      if (wth === 'cold') { ctx.fillStyle = 'rgba(255,255,255,.85)'; const tt = performance.now() * 0.07, sz = Math.max(2, Math.round(2 * this.dpr)); for (let k = 0; k < 70; k++) ctx.fillRect((AW.hash2(k, 1, 9) * c.width + Math.sin(tt * 0.02 + k) * 14) % c.width, (AW.hash2(k, 2, 9) * c.height + tt * (0.6 + AW.hash2(k, 3, 9))) % c.height, sz, sz); }
    }
    if (w.bolts !== this.boltSeen) { this.boltSeen = w.bolts; this.flashT = performance.now(); }
    const fl = 1 - (performance.now() - (this.flashT || -1e9)) / 280;
    if (fl > 0) { ctx.fillStyle = 'rgba(255,255,236,' + (fl * 0.6).toFixed(3) + ')'; ctx.fillRect(0, 0, c.width, c.height); }
    // floating numbers
    ctx.font = '600 ' + Math.round(17 * this.dpr) + 'px "Handjet", system-ui, sans-serif'; ctx.textAlign = 'center';
    let stack = 0;
    for (const f of w.fx) {
      const age = w.time + frac - f.t; if (age > 34 || age < 0) continue;
      const sx = ((f.x + 0.5) * TS - left) * sc, sy = ((f.y) * TS - top) * sc - 10 * this.dpr - age * 1.3 * this.dpr - (stack++ % 3) * 14 * this.dpr;
      ctx.globalAlpha = Math.min(1, (34 - age) / 10);
      ctx.fillStyle = '#12101c'; ctx.fillText(f.text, sx + this.dpr, sy + this.dpr);
      ctx.fillStyle = f.color; ctx.fillText(f.text, sx, sy);
    }
    ctx.globalAlpha = 1;
    if (this.frame % 6 === 0) this.drawMini(left, top, vw, vh);
  }
  drawAgent(ctx, ap, b, w, picked) {
    const ts = TRIBE_SPR[b.tribe] || TRIBE_SPR[0], set = b.equip.clothes ? ts.fur : ts.plain;
    const walking = ap.moving && !b.sleeping;
    const spr = set[walking ? Math.floor((performance.now() + b.id * 37) / 150) % 2 : 0];
    const px = Math.round(ap.x * TS + 2), py = Math.round(ap.y * TS + TS - 16);
    if (picked) { const yy = py - 7 + (Math.floor(performance.now() / 300) % 2); ctx.fillStyle = '#12101c'; ctx.fillRect(px + 3, yy - 1, 7, 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(px + 4, yy, 5, 1); ctx.fillRect(px + 5, yy + 1, 3, 1); ctx.fillRect(px + 6, yy + 2, 1, 1); }
    if (b.child) { // children: a smaller copy of the same body
      ctx.save(); ctx.translate(px + 6, py + 16); ctx.scale(b.face < 0 ? -0.68 : 0.68, 0.68);
      if (b.sleeping) { ctx.rotate(Math.PI / 2 * (b.face < 0 ? -1 : 1)); ctx.drawImage(spr, -6, -12); } else ctx.drawImage(spr, -6, -16);
      ctx.restore(); return;
    }
    const onWater = w.terr[b.y * w.W + b.x] <= T.LAKE;
    if (onWater) ctx.drawImage(ITEM_SPR.raft, px - 2, py + 6);
    else { ctx.fillStyle = 'rgba(20,16,30,.25)'; ctx.fillRect(px + 2, py + 14, 8, 2); }
    if (b.sleeping) {
      ctx.save(); ctx.translate(px + 6, py + 12); ctx.rotate(Math.PI / 2); ctx.drawImage(spr, -8, -6); ctx.restore();
      const z = Math.floor(performance.now() / 500) % 3;
      ctx.fillStyle = '#f4f1e6'; ctx.font = 'bold 7px system-ui'; ctx.textAlign = 'left';
      ctx.fillText('z', px + 12 + z * 2, py + 2 - z * 3);
      return;
    }
    const bob = (b.act === 'use' || b.act === 'craft' || b.act === 'eat') && w.time - b.actT < 5 ? (Math.floor(performance.now() / 110) % 2) : 0;
    ctx.save();
    if (b.face < 0) { ctx.translate(px + 12, py + bob); ctx.scale(-1, 1); } else ctx.translate(px, py + bob);
    ctx.drawImage(spr, 0, 0);
    let tool = null;
    for (const t of ['copperspear', 'spear', 'coppertool', 'axe', 'pickaxe', 'sharpstone']) if (b.inv.has(t)) { tool = t; break; }
    if (tool) ctx.drawImage(ITEM_SPR[tool], 0, 0, 16, 16, 7, 3, 10, 10);
    if (b.equip.bag) { ctx.fillStyle = C.y1; ctx.fillRect(0, 9, 2, 3); ctx.fillStyle = C.y0; ctx.fillRect(0, 12, 2, 1); }
    ctx.restore();
  }
  drawMini(left, top, vw, vh) {
    const sim = this.sim, w = sim.world, g = this.mctx, W = w.W;
    g.putImageData(this.miniData, 0, 0);
    for (const i of w.fires) { if (!this.seen(i)) continue; g.fillStyle = w.obj[i] === O.HUT ? '#f6d56a' : '#ff7a3a'; g.fillRect((i % W) - 1, Math.floor(i / W) - 1, 2, 2); }
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1;
    g.strokeRect(Math.round(left / TS) + 0.5, Math.round(top / TS) + 0.5, Math.round(vw / TS), Math.round(vh / TS));
    for (const t of sim.tribes) for (const c of t.towns) { if (!c.pop) continue; const r = c.pop >= 50 ? 4 : c.pop >= 20 ? 3 : 2; g.fillStyle = '#12101c'; g.fillRect(c.x - r - 1, c.y - r - 1, r * 2 + 3, r * 2 + 3); g.fillStyle = t.color; g.fillRect(c.x - r, c.y - r, r * 2 + 1, r * 2 + 1); }
    for (const b of sim.bodies) { g.fillStyle = sim.tribes[b.tribe].color; g.fillRect(b.x, b.y, 2, 2); }
    const s = this.sel; if (s && s.alive) { g.fillStyle = (this.frame % 60 < 40) ? '#ffffff' : '#12101c'; g.fillRect(s.x - 1, s.y - 1, 4, 1); g.fillRect(s.x - 1, s.y + 2, 4, 1); }
  }
}

AW.agentPortrait = (tribe) => (TRIBE_SPR[tribe] || TRIBE_SPR[0]).plain[0].toDataURL();
AW.Renderer = Renderer; AW.ITEM_SPR = ITEM_SPR; AW.OBJ_SPR = OBJ_SPR; AW.ENT_SPR = ENT_SPR; AW.TS = TS;
AW.spriteFor = function (k) {
  let s = ITEM_SPR[k];
  if (!s && k.slice(0, 2) === 'o:') { const set = OBJ_SPR[k.slice(2)]; s = set && set[0]; }
  if (!s && k.slice(0, 2) === 'e:') s = ENT_SPR[k.slice(2)];
  if (!s && k.slice(0, 2) === 't:') s = terrTile(T[k.slice(2)], 0);
  if (!s && k.slice(0, 2) === 'g:') s = GOD_SPR[k.slice(2)] || ENT_SPR.WOLF;
  return s || null;
};
AW.iconURL = (function () { const cache = {}; return function (k) {
  if (cache[k]) return cache[k];
  const s = AW.spriteFor(k);
  if (!s) return '';
  const c = cv(16, 16), g = c.getContext('2d');
  const sc = Math.min(1, 16 / s.width, 16 / s.height), dw = Math.round(s.width * sc), dh = Math.round(s.height * sc);
  g.imageSmoothingEnabled = false; g.drawImage(s, Math.floor((16 - dw) / 2), 16 - dh - Math.floor((16 - dh) / 4), dw, dh);
  return (cache[k] = c.toDataURL());
}; })();
})(window);
