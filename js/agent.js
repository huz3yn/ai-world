/* agent.js — the minds. Nobody starts with knowledge of the world's rules.
   Innate: senses (nearby tiles), five drives (hunger, thirst, fatigue, cold, pain),
   primitive verbs (move, use hand/item on something, eat, combine, place, wear, sleep), memory, curiosity.
   Everything else — what is edible, what is poison, where water is, every recipe, every tool —
   is learned by trying and recording what happened.
   A tribe shares one body of knowledge (Lore): what one member learns, all know, and children inherit it.
   Each person keeps their own goals, path and frustrations (Mind). */
(function (G) {
'use strict';
const AW = G.AW;
const { TERR, OBJ, O, nameOf, pairKey, clamp } = AW;

const NEED_K = [1, 1.25, 0.7, 0.8, 2.2];
const DECAY = [0.022, 0.035, 0.022, 0, 0];
const BASE_CUR = 4.0; // curiosity strength
// how each tribe thinks: view = extra sight, cur = curiosity, craft = ticks to combine, pairs = pair ideas per thought, depth = plan depth
const WITS = {
  smart: { view: 2, cur: 1.5, craft: 3, pairs: 120, depth: 7, every: 24 },
  strong: { view: 0, cur: 1, craft: 5, pairs: 50, depth: 5, every: 36 },
  fast: { view: 0, cur: 1, craft: 5, pairs: 50, depth: 5, every: 36 },
};
function Wf(i, v) { // wellbeing of need i at level v
  v = v < 0 ? 0 : v > 100 ? 100 : v;
  const d = 1 - v / 100;
  return -NEED_K[i] * d * d * 50 - (v < 14 ? (14 - v) * NEED_K[i] * 0.9 : 0);
}
function cheb(ax, ay, bx, by) { return Math.max(Math.abs(ax - bx), Math.abs(ay - by)); }
const NEED_WORD = ['Acdır', 'Susuzdur', 'Yorğundur', 'Üşüyür', 'Yaralıdır'];

// what a tribe knows together
const SHARED = ['explored', 'newExplored', 'memKey', 'memBlock', 'keys', 'keyId', 'mem', 'targets', 'entMem', 'acts', 'recipes', 'recipeFor',
  'sources', 'creates', 'kindle', 'items', 'itemSet', 'useful', 'wearable', 'pass', 'danger', 'temp', 'seenTerr', 'ctxSeen', 'stats', 'claims', 'byKey'];
const CS = 12; // memory is bucketed in CS×CS cells so "where is the nearest X" looks only nearby
class Lore {
  constructor(W, H) {
    const n = W * H;
    this.explored = new Uint8Array(n); this.exploredCount = 0;
    this.newExplored = [];                 // consumed by the renderer (fog)
    this.memKey = new Int16Array(n).fill(-1);
    this.memBlock = new Uint8Array(n);     // object kind last seen on each tile (0 = none)
    this.opass = new Int8Array(64);        // per object kind: 1 walked through it, -1 it blocked the way, 0 not tried
    this.W = W; this.cw = Math.ceil(W / CS); this.ch = Math.ceil(H / CS);
    this.keys = []; this.keyId = new Map(); this.mem = []; // key id -> Map(cell -> Set(idx)), rebuilt from memKey on load
    this.targets = [];                     // known target keys
    this.entMem = new Map();               // 'e:KIND' -> [idx]
    this.acts = new Map();                 // learned outcome statistics
    this.byKey = new Map();                // target key -> Map(tool -> apply stats), derived
    this.recipes = new Map();              // 'a+b' -> result | ''
    this.recipeFor = new Map();            // item -> [a, b]
    this.sources = new Map();              // item -> Set(actKey)
    this.creates = new Map();              // 'o:X' -> item that makes it when placed
    this.kindle = new Map();               // 'o:X' -> [tool, 'o:Y']: using tool on Y turned it into X
    this.items = []; this.itemSet = new Set();
    this.useful = new Set(); this.wearable = new Set();
    this.pass = new Map(); this.danger = new Map(); this.temp = new Map();
    this.seenTerr = new Set(); this.ctxSeen = new Set();
    this.stats = { tries: 0, discoveries: 0, crafted: 0 };
    this.claims = new Map();               // experiment id -> {by, until}: who is already trying it
    this.crossed = false; this.knowsGrow = ''; this.grows = new Set(); // things it has seen grow after planting
    this.plants = new Map();               // tile -> item a member planted there and nobody has yet seen grow
  }
  cell(i) { const x = i % this.W, y = (i - x) / this.W; return ((y / CS) | 0) * this.cw + ((x / CS) | 0); }
  memAdd(id, i) { const c = this.cell(i), g = this.mem[id]; let s = g.get(c); if (!s) { s = new Set(); g.set(c, s); } s.add(i); }
  memDel(id, i) { const g = this.mem[id], c = this.cell(i), s = g.get(c); if (s) { s.delete(i); if (!s.size) g.delete(c); } }
  rebuild() {
    // a world saved by an older build may lack fields added since: give them their empty start
    if (!this.kindle) this.kindle = new Map();
    if (!this.plants) this.plants = new Map();
    if (!this.grows) this.grows = new Set();
    if (!this.opass) this.opass = new Int8Array(64);
    this.mem = this.keys.map(() => new Map()); const mk = this.memKey; for (let i = 0; i < mk.length; i++) if (mk[i] >= 0) this.memAdd(mk[i], i);
    this.byKey = new Map(); for (const st of this.acts.values()) if (st.type === 'apply') this.indexAct(st);
  }
  indexAct(st) { let m = this.byKey.get(st.key); if (!m) { m = new Map(); this.byKey.set(st.key, m); } m.set(st.tool, st); }
}
// one A* scratch for every mind (single-threaded)
const SCR = { n: 0 };
function scratch(n) { if (SCR.n !== n) { SCR.n = n; SCR.g = new Float32Array(n); SCR.from = new Int32Array(n); SCR.stamp = new Uint32Array(n); SCR.closed = new Uint32Array(n); SCR.no = 0; SCR.heap = []; } return SCR; }

class Mind {
  constructor(sim, b, L, camp) {
    this.sim = sim; this.w = sim.world; this.b = b; this.L = L; this.camp = camp;
    this.rnd = AW.rng((sim.seed * 7 + 13 + b.id * 7919) >>> 0);
    this.link();
    // per person: what is unreachable depends on where one stands
    this.bad = new Map(); this.badF = new Map(); this.frust = new Map(); this.banned = new Map(); this.rep = 0; this.repTries = 0; this.myTries = 0;
    this.step = null; this.busy = 0; this.pending = null;
    this.thought = 'Gözlərini açır…'; this.goalId = ''; this.keep = new Set();
    this.lastThink = -Math.floor(this.rnd() * 18); this.novel = 0; this.frontier = -1; this.curPair = null;
    this.pairCursor = Math.floor(this.rnd() * 997);
    this.visEnts = [];
    this.perceive(true);
  }
  link() { for (const k of SHARED) this[k] = this.L[k]; this.wit = WITS[this.b.trait] || WITS.strong; }
  get exploredCount() { return this.L.exploredCount; } set exploredCount(v) { this.L.exploredCount = v; }
  get crossed() { return this.L.crossed; } set crossed(v) { this.L.crossed = v; }
  get knowsGrow() { return this.L.knowsGrow; } set knowsGrow(v) { this.L.knowsGrow = v; }

  /* ---------- journal ---------- */
  note(type, text) {
    if (type === 'discover' || type === 'invent' || type === 'build' || type === 'warn') text = this.b.name + ': ' + text;
    this.sim.log(type, text, this.b.tribe);
    if (type === 'discover' || type === 'invent' || type === 'build') this.stats.discoveries++;
  }

  /* ---------- perception & memory ---------- */
  kid(key) {
    let id = this.keyId.get(key);
    if (id === undefined) { id = this.keys.length; this.keys.push(key); this.keyId.set(key, id); this.mem.push(new Map()); this.targets.push(key); }
    return id;
  }
  perceive(force) {
    const w = this.w, b = this.b, W = w.W, H = w.H;
    if (!force && (w.time + b.id) % 4) return;
    const night = w.isNight();
    const r = (night ? (w.fireNear(b.x, b.y, 3) ? 6 : 4) : 7) + this.wit.view - (b.child ? 2 : 0);
    this.viewR = r;
    const moved = force || b.x !== this.px0 || b.y !== this.py0 || r !== this.pr0 || w.time - this.pt0 >= (this.sim.bodies.length > 90 ? 32 : 16);
    if (moved) { this.px0 = b.x; this.py0 = b.y; this.pr0 = r; this.pt0 = w.time; }
    if (moved) for (let dy = -r; dy <= r; dy++) {
      const y = b.y + dy; if (y < 0 || y >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const x = b.x + dx; if (x < 0 || x >= W) continue;
        const i = y * W + x;
        const tt = w.terr[i], o = w.obj[i];
        if (!this.explored[i]) {
          this.explored[i] = 1; this.exploredCount++; this.novel++; this.newExplored.push(i);
          if (!this.seenTerr.has(tt)) { this.seenTerr.add(tt); this.note('discover', 'Yeni biom gördü: ' + TERR[tt].name); }
        }
        let id;
        if (o) {
          const key = 'o:' + OBJ[o].id;
          id = this.keyId.get(key);
          if (id === undefined) { id = this.kid(key); this.note('see', 'İlk dəfə gördü: ' + OBJ[o].name); }
        } else {
          const t = TERR[tt];
          const store = t.walk ? ((x * 7 + y * 13) % 5 === 0) : (t.water && w.nearWalk(x, y));
          id = store ? this.kid('t:' + t.id) : -2;
        }
        this.memBlock[i] = o;
        const old = this.memKey[i];
        if (old !== id) {
          if (old >= 0) this.L.memDel(old, i);
          if (id >= 0) this.L.memAdd(id, i);
          this.memKey[i] = id;
        }
      }
    }
    // creatures
    const vis = this.visEnts; vis.length = 0;
    for (const e of w.ents) {
      if (e.dead || cheb(e.x, e.y, b.x, b.y) > r) continue;
      vis.push(e);
      const key = 'e:' + e.kind;
      if (!this.keyId.has(key)) { this.kid(key); this.note('see', 'İlk dəfə gördü: ' + nameOf(key)); }
      let m = this.entMem.get(key); if (!m) { m = []; this.entMem.set(key, m); }
      const i = e.y * W + e.x;
      if (m.indexOf(i) < 0) { m.push(i); if (m.length > 6) m.shift(); }
    }
    if (w.time % 16 === 0) for (const [key, m] of this.entMem) {
      for (let k = m.length - 1; k >= 0; k--) {
        const x = m[k] % W, y = Math.floor(m[k] / W);
        if (cheb(x, y, b.x, b.y) > r - 1) continue;
        let found = false;
        for (const e of vis) if ('e:' + e.kind === key && cheb(e.x, e.y, x, y) <= 2) { found = true; break; }
        if (!found) m.splice(k, 1);
      }
    }
    // felt temperature by context (innate sense of warm/cold)
    if (w.time % 8 === 0) {
      const t = w.tempAt(b.x, b.y), ph = night ? 'n' : 'd';
      this.addTemp('t:' + TERR[w.terr[b.y * W + b.x]].id + '|' + ph, t);
      const sn = w.structNear(b.x, b.y);
      if (sn !== 'open') { this.addTemp('o:' + sn, t); this.ctxSeen.add(sn); }
    }
    this.novel *= 0.9988;
  }
  addTemp(k, t) { let s = this.temp.get(k); if (!s) { s = { n: 0, s: 0 }; this.temp.set(k, s); } if (s.n < 400) { s.n++; s.s += t; } else { s.s += (t - s.s / s.n); } }

  /* ---------- learning from outcomes ---------- */
  knowItem(it) { if (!this.itemSet.has(it)) { this.itemSet.add(it); this.items.push(it); return true; } return false; }
  stat(ak, type, tool, key) {
    let st = this.acts.get(ak);
    if (!st) { st = { n: 0, okN: 0, d: [0, 0, 0, 0, 0], y: {}, type, tool, key, used: 0 }; this.acts.set(ak, st); if (type === 'apply') this.L.indexAct(st); }
    return st;
  }
  learn(st, r) {
    st.n++; this.stats.tries++; this.myTries++;
    if (r.ok) st.okN++;
    if (r.used) st.used++;
    for (let k = 0; k < 5; k++) st.d[k] += r.dn[k];
    const fresh = [];
    for (const it in r.gain) {
      if (!st.y[it]) { st.y[it] = 0; fresh.push(it); }
      st.y[it] += r.gain[it];
      this.knowItem(it);
    }
    return fresh;
  }
  itemList(g) { return Object.keys(g).map(nameOf).join(', '); }
  learnApply(tool, key, r) {
    const ak = 'apply|' + tool + '|' + key;
    const st = this.stat(ak, 'apply', tool, key);
    const firstOk = r.ok && st.okN === 0;
    const fresh = this.learn(st, r);
    if (r.ok && r.created && r.created !== key && r.created !== 'o:NONE' && !this.kindle.has(r.created) && key[0] === 'o') this.kindle.set(r.created, [tool, key]);
    for (const it of fresh) {
      let s = this.sources.get(it); if (!s) { s = new Set(); this.sources.set(it, s); }
      s.add(ak);
    }
    if (fresh.length) {
      const what = fresh.map(nameOf).join(', ');
      if (tool === 'hand') this.note('discover', 'Öyrəndi: ' + nameOf(key) + ' → ' + what);
      else this.note('discover', 'Öyrəndi: ' + nameOf(tool) + ' ilə ' + nameOf(key) + ' → ' + what);
      if (tool !== 'hand' && !r.used) this.useful.add(tool);
    } else if (firstOk) {
      const dn = r.dn;
      if (dn[1] > 0) this.note('discover', 'Öyrəndi: ' + nameOf(key) + ' susuzluğu yatırır');
      else if (dn[4] < 0 || dn[1] < 0) this.note('warn', 'Ağrılı dərs: ' + nameOf(key) + (r.msg ? ' — ' + r.msg : ' zərər verir'));
      else if (r.msg) this.note('discover', 'Öyrəndi: ' + nameOf(tool) + ' + ' + nameOf(key) + ' — ' + r.msg);
    }
    return st;
  }
  learnEat(item, r) {
    const st = this.stat('eat|' + item, 'eat', item, '');
    const first = st.n === 0;
    this.learn(st, r);
    if (first) {
      const dn = r.dn;
      if (!r.ok) this.thought = nameOf(item) + ' yeyilmir…';
      else if (dn[4] < -6) this.note('warn', 'ZƏHƏR! ' + nameOf(item) + ' sağlamlığa ziyandır');
      else if (dn[0] > 0 && dn[1] > 3) this.note('discover', 'Öyrəndi: ' + nameOf(item) + ' həm doyurur, həm susuzluğu yatırır');
      else if (dn[0] > 0) this.note('discover', 'Öyrəndi: ' + nameOf(item) + ' yeməlidir (toxluq +' + Math.round(dn[0]) + ')');
      else if (dn[1] > 0) this.note('discover', 'Öyrəndi: ' + nameOf(item) + ' susuzluğu yatırır');
      else if (dn[4] < 0) this.note('warn', nameOf(item) + ' yemək pis fikir idi');
    } else if (r.dn[4] < -4 && st.d[4] / st.n < -1 && !st.warned) { st.warned = true; this.note('warn', nameOf(item) + ' bəzən xəstələndirir'); }
  }
  learnCombine(a, c, r) {
    const pk = pairKey(a, c);
    this.stats.tries++; this.myTries++;
    if (!r.ok) { this.recipes.set(pk, ''); return; }
    const out = Object.keys(r.gain)[0] || '';
    const first = !this.recipes.get(pk);
    this.recipes.set(pk, out);
    if (out) {
      this.knowItem(out);
      if (!this.recipeFor.has(out)) this.recipeFor.set(out, a < c ? [a, c] : [c, a]);
      if (first) { this.stats.crafted++; this.note('invent', 'İXTİRA: ' + nameOf(a) + ' + ' + nameOf(c) + ' → ' + nameOf(out)); }
    }
  }
  learnPlace(item, r) {
    const st = this.stat('place|' + item, 'place', item, '');
    const first = st.okN === 0;
    this.learn(st, r);
    if (r.ok && r.created) {
      if (!this.creates.has(r.created)) this.creates.set(r.created, item);
      if (first) this.note('build', 'QURDU: ' + nameOf(item) + ' yerə qoyuldu → ' + nameOf(r.created));
    }
  }
  learnWear(item, r) {
    const st = this.stat('wear|' + item, 'wear', item, '');
    const first = st.okN === 0;
    this.learn(st, r);
    if (r.ok) { this.wearable.add(item); if (first) this.note('build', 'Geyindi: ' + nameOf(item)); }
  }
  // Terrain that stopped it is retried only when it holds something it did not hold at any failure there.
  // If it then gets through, those new things are remembered as what makes the crossing possible.
  learnPass(tt, ok) {
    let s = this.pass.get(tt); if (!s) { s = { ok: 0, fail: 0, failItems: new Set(), en: null }; this.pass.set(tt, s); }
    const inv = this.b.inv;
    if (ok) {
      if (s.fail >= 2) {
        if (!s.en) {
          let cand = []; for (const it of inv.keys()) if (!s.failItems.has(it)) cand.push(it);
          const known = this.crossingItems(), same = cand.filter((it) => known.has(it)); // it already crossed something else with one of these
          if (same.length) cand = same;
          s.en = new Set(cand);
          if (cand.length) { this.crossed = true; this.note('discover', 'Öyrəndi: ' + cand.map(nameOf).join(' / ') + ' əlində olanda ' + TERR[tt].name + ' keçilir!'); }
        } else if (s.en.size > 1) { for (const it of Array.from(s.en)) if (!inv.has(it)) s.en.delete(it); }
      }
      s.ok++;
    } else {
      s.fail++;
      for (const it of inv.keys()) { s.failItems.add(it); if (s.en) s.en.delete(it); }
      if (s.fail === 2 && !s.ok) this.thought = TERR[tt].name + ' keçilməzdir…';
    }
  }
  canPass(tt) {
    const s = this.pass.get(tt);
    if (!s || s.fail < 2) return true;
    for (const it of this.b.inv.keys()) if (!s.failItems.has(it)) return true;
    return false;
  }
  crossingItems() { const out = new Set(); for (const s of this.pass.values()) if (s.en) for (const it of s.en) out.add(it); return out; }
  bestSleep() { // the sleeping place it has measured to be best, if clearly better than open ground
    const so = this.acts.get('sleep|open'); if (!so || !so.n) return null;
    let best = null, bv = so.d[2] / so.n * 1.2;
    for (const c of this.ctxSeen) { const s = this.acts.get('sleep|' + c); if (s && s.n && s.d[2] / s.n > bv) { bv = s.d[2] / s.n; best = c; } }
    return best;
  }
  sawGrown(i) { // a sprout a member planted has become something
    const P = this.L.plants, it = P.get(i), o = this.w.obj[i];
    if (!it || !o || o === O.SAPLING) return;
    P.delete(i); if (this.L.grows.has(it)) return;
    this.L.grows.add(it); if (!this.knowsGrow) this.knowsGrow = it;
    this.note('discover', 'Öyrəndi: əkilən ' + nameOf(it) + ' böyüyüb ' + OBJ[o].name.toLowerCase() + ' olur — ƏKİNÇİLİK!');
  }
  bestHome() { // the best roof it knows how to build itself (a roof gives the tribe room to grow)
    const so = this.acts.get('sleep|open'); if (!so || !so.n) return null;
    let best = null, bv = so.d[2] / so.n * 1.2;
    for (const c of this.ctxSeen) { if (!this.creates.has('o:' + c) || !OBJ[O[c]].tall) continue; const s = this.acts.get('sleep|' + c); if (s && s.n >= 3 && s.d[2] / s.n > bv) { bv = s.d[2] / s.n; best = c; } }
    return best;
  }

  /* ---------- pathfinding over what it remembers ---------- */
  astar(sx, sy, tx, ty, range) {
    const w = this.w, W = w.W, H = w.H, n = W * H;
    const S = scratch(n), g = S.g, from = S.from, stamp = S.stamp, closed = S.closed;
    const no = ++S.no;
    const heap = S.heap; heap.length = 0;
    const passT = []; for (let k = 0; k < TERR.length; k++) passT[k] = this.canPass(k);
    const terr = w.terr, expl = this.explored, blk = this.memBlock, op = this.L.opass;
    const stand = (i) => expl[i] ? ((!blk[i] || op[blk[i]] >= 0) && passT[terr[i]]) : true; // untried things: worth a try
    const push = (i, f) => { let k = heap.length; heap.push(i, f); k >>= 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p * 2 + 1] <= heap[k * 2 + 1]) break; const a = heap[p * 2], b2 = heap[p * 2 + 1]; heap[p * 2] = heap[k * 2]; heap[p * 2 + 1] = heap[k * 2 + 1]; heap[k * 2] = a; heap[k * 2 + 1] = b2; k = p; } };
    const pop = () => { const top = heap[0]; const lf = heap.pop(), li = heap.pop(); const m = heap.length >> 1; if (m > 0) { heap[0] = li; heap[1] = lf; let k = 0; for (;;) { let c = k * 2 + 1; if (c >= m) break; if (c + 1 < m && heap[(c + 1) * 2 + 1] < heap[c * 2 + 1]) c++; if (heap[k * 2 + 1] <= heap[c * 2 + 1]) break; const a = heap[k * 2], b2 = heap[k * 2 + 1]; heap[k * 2] = heap[c * 2]; heap[k * 2 + 1] = heap[c * 2 + 1]; heap[c * 2] = a; heap[c * 2 + 1] = b2; k = c; } } return top; };
    const s = sy * W + sx;
    g[s] = 0; stamp[s] = no; from[s] = -1;
    push(s, cheb(sx, sy, tx, ty) * 1.6);
    let exp = 0, goal = -1;
    while (heap.length) {
      const i = pop();
      if (closed[i] === no) continue;
      closed[i] = no;
      const x = i % W, y = (i - x) / W;
      if (cheb(x, y, tx, ty) <= range) { goal = i; break; }
      if (++exp > 5000) break;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (closed[j] === no || !stand(j)) continue;
        let c = (dx && dy) ? 1.41 : 1;
        if (!expl[j]) c *= 1.3; else { if (TERR[terr[j]].slow) c *= 1.5; if (blk[j]) c += op[blk[j]] > 0 ? 0.6 : 2; }
        const ng = g[i] + c;
        if (stamp[j] === no && g[j] <= ng) continue;
        g[j] = ng; stamp[j] = no; from[j] = i;
        push(j, ng + cheb(nx, ny, tx, ty) * 1.6); // weighted: a little longer paths, far fewer nodes
      }
    }
    if (goal < 0) return null;
    const path = [];
    for (let i = goal; i !== s && i >= 0; i = from[i]) path.push(i);
    path.reverse();
    return path;
  }

  /* ---------- finding things it remembers ---------- */
  near(key) {
    const c = this.nearCache.get(key);
    if (c !== undefined) return c;
    const b = this.b, W = this.w.W, tm = this.w.time;
    let best = null;
    if (key[0] === 'e') {
      let bd = 1e9;
      if (this.frust.get(key) > tm) { this.nearCache.set(key, null); return null; } // gave up on this prey for a while
      for (const e of this.visEnts) if ('e:' + e.kind === key) { const d = cheb(e.x, e.y, b.x, b.y); if (d < bd) { bd = d; best = { x: e.x, y: e.y, d, ent: e }; } }
      if (!best) { const m = this.entMem.get(key); if (m) for (const i of m) { const x = i % W, y = (i - x) / W, d = cheb(x, y, b.x, b.y); if (d < bd) { bd = d; best = { x, y, d, guess: true }; } } }
    } else {
      const id = this.keyId.get(key);
      if (id !== undefined) {
        let bd = 1e9, bi = -1;
        const L = this.L, g = this.mem[id], cx = (b.x / CS) | 0, cy = (b.y / CS) | 0, R = g.size < 24 ? -1 : Math.max(L.cw, L.ch);
        if (R < 0) { // few cells hold this: visit them nearest first
          const cs = [];
          for (const c of g.keys()) { const d = Math.max(Math.abs(c % L.cw - cx), Math.abs(((c / L.cw) | 0) - cy)); cs.push(d * 1000 + cs.length); cs[cs.length - 1] = [d, c]; }
          cs.sort((p, q) => p[0] - q[0]);
          for (const [dc, c] of cs) {
            if ((dc - 1) * CS > bd) break;
            for (const i of g.get(c)) {
              const x = i % W, d = Math.max(Math.abs(x - b.x), Math.abs(((i - x) / W) - b.y));
              if (d < bd) { if (this.bad.size) { const bt = this.bad.get(i); if (bt !== undefined) { if (bt > tm) continue; this.bad.delete(i); } } bd = d; bi = i; }
            }
          }
        }
        for (let r = 0; r <= R; r++) { // rings of cells outward until nothing closer can exist
          if ((r - 1) * CS > bd) break;
          for (let yy = cy - r; yy <= cy + r; yy++) {
            if (yy < 0 || yy >= L.ch) continue;
            const edge = yy === cy - r || yy === cy + r;
            for (let xx = cx - r; xx <= cx + r; xx += (edge || r === 0) ? 1 : 2 * r) {
              if (xx < 0 || xx >= L.cw) continue;
              const set = g.get(yy * L.cw + xx); if (!set) continue;
              for (const i of set) {
                const x = i % W, d = Math.max(Math.abs(x - b.x), Math.abs(((i - x) / W) - b.y));
                if (d < bd) { if (this.bad.size) { const bt = this.bad.get(i); if (bt !== undefined) { if (bt > tm) continue; this.bad.delete(i); } } bd = d; bi = i; }
              }
            }
          }
        }
        if (bi >= 0) best = { x: bi % W, y: Math.floor(bi / W), d: bd };
      }
    }
    this.nearCache.set(key, best);
    return best;
  }
  // where can I find (or how can I make) a thing of this kind?
  target(key, depth) {
    const nr = this.near(key);
    let best = nr ? { cost: nr.d * 2.3, x: nr.x, y: nr.y, ent: nr.ent, guess: nr.guess, step: null } : null;
    const maker = this.creates.get(key);
    if (maker && (!best || best.cost > 30)) {
      const p = this.obtain(maker, 1, depth + 1);
      if (p && (!best || p.cost + 6 < best.cost)) best = { cost: p.cost + 6, make: true, step: p.step || { op: 'place', item: maker } };
    }
    const kd = this.kindle.get(key); // e.g. light a cold furnace again
    if (kd && (!best || best.cost > 30) && depth < this.wit.depth && !this.obStack.has(key)) {
      this.obStack.add(key);
      const tp = kd[0] === 'hand' ? { cost: 0, step: null } : this.obtain(kd[0], 1, depth + 1);
      const tg = tp && this.target(kd[1], depth + 1);
      this.obStack.delete(key);
      if (tg) { const cost = tp.cost + tg.cost + 5; if (!best || cost < best.cost) best = { cost, x: tg.x, y: tg.y, make: true, step: tp.step || tg.step || { op: 'apply', tool: kd[0], key: kd[1], x: tg.x, y: tg.y, ent: tg.ent } }; }
    }
    return best;
  }
  // backward-chaining over LEARNED knowledge: how would I get this item, and what would it cost?
  obtain(item, count, depth) {
    count = count || 1; depth = depth || 0;
    const inv = this.b.inv, have = inv.get(item) || 0;
    if (have >= count) return { cost: 0, step: null };
    const ck = item + '#' + count;
    const cached = this.obCache.get(ck);
    if (cached) return cached;
    if (depth > this.wit.depth || this.obStack.has(item)) return null;
    this.obStack.add(item);
    const need = count - have;
    let best = null;
    const src = this.sources.get(item);
    if (src) for (const ak of src) {
      const st = this.acts.get(ak);
      const rate = (st.y[item] || 0) / st.n;
      if (rate < 0.03) continue;
      let tc = 0, tstep = null;
      const uses = st.used > 0 ? Math.ceil(need / Math.max(rate, 0.2)) : 1;
      if (st.tool !== 'hand' && (inv.get(st.tool) || 0) < 1) {
        const tp = this.obtain(st.tool, uses, depth + 1);
        if (!tp) continue;
        tc = tp.cost; tstep = tp.step;
      }
      const tg = this.target(st.key, depth);
      if (!tg) continue;
      const cost = tc + tg.cost + 4 * need / Math.min(rate, 2);
      if (!best || cost < best.cost) {
        best = { cost, step: tstep || tg.step || { op: 'apply', tool: st.tool, key: st.key, x: tg.x, y: tg.y, ent: tg.ent, guess: tg.guess } };
      }
    }
    const rc = this.recipeFor.get(item);
    if (rc) {
      const a = rc[0], c = rc[1];
      const pa = this.obtain(a, a === c ? 2 : 1, depth + 1);
      const pb = pa ? (a === c ? pa : this.obtain(c, 1, depth + 1)) : null;
      if (pa && pb) {
        const cost = (pa.cost + (a === c ? 0 : pb.cost) + 5) * need;
        if (!best || cost < best.cost) best = { cost, step: pa.step || pb.step || { op: 'combine', a, b: c } };
      }
    }
    this.obStack.delete(item);
    if (best) this.obCache.set(ck, best);
    return best;
  }
  closure(item, set, depth) { // everything involved in making an item (so it doesn't throw the parts away)
    if (depth > 4 || set.has(item)) return;
    set.add(item);
    const rc = this.recipeFor.get(item);
    if (rc) { this.closure(rc[0], set, depth + 1); this.closure(rc[1], set, depth + 1); }
    const src = this.sources.get(item);
    if (src) for (const ak of src) { const st = this.acts.get(ak); if (st.tool !== 'hand') this.closure(st.tool, set, depth + 1); }
  }

  /* ---------- valuing outcomes against the drives ---------- */
  benefit(d, n, cost) {
    const now = this.b.n; let s = 0;
    for (let i = 0; i < 5; i++) {
      const di = d[i] / n; if (!di) continue;
      const v = Math.max(0, now[i] - DECAY[i] * cost);
      s += Wf(i, v + di) - Wf(i, now[i]);
    }
    return s;
  }
  benefitAt(d, n, level) { // how good would this be if I were in need?
    let s = 0;
    for (let i = 0; i < 5; i++) { const di = d[i] / n; if (!di) continue; const v = i === 4 ? 70 : level; s += Wf(i, v + di) - Wf(i, v); }
    return s;
  }
  mainNeed(d) { let bi = 0, bv = -1; for (let i = 0; i < 5; i++) if (d[i] > bv) { bv = d[i]; bi = i; } return bi; }

  /* ---------- deciding what to do ---------- */
  think() {
    const w = this.w, b = this.b, n = b.n, inv = b.inv, tm = w.time;
    this.lastThink = tm;
    this.nearCache = new Map(); this.obCache = new Map(); this.obStack = new Set();
    const C = [];
    const add = (score, id, step, text, keep) => {
      if (!step || !(score > -1e8)) return;
      if (this.banned.size) { const bt = this.banned.get(id); if (bt !== undefined) { if (bt > tm) return; this.banned.delete(id); } }
      const cl = this.claims.get(id); if (cl && cl.by !== b.id && cl.until > tm) score -= 3; // someone else is already on it
      C.push({ score: score + (id === this.goalId ? 1.3 : 0) + this.rnd() * 0.25, id, step, text, keep });
    };
    const solved = [false, false, false, false, false];
    const CUR = BASE_CUR * this.wit.cur;
    const camp = this.camp, night = w.isNight();
    const campD = (this.bad.get(camp.y * w.W + camp.x) > tm) ? 0 : cheb(b.x, b.y, camp.x, camp.y); // camp unreachable for now: live where it is

    // 1. danger
    for (const e of this.visEnts) {
      const key = 'e:' + e.kind, dg = this.danger.get(key) || 0;
      if (dg < 6) continue;
      const d = cheb(e.x, e.y, b.x, b.y);
      if (d > 6) continue;
      let fight = null;
      if (n[4] > 45 && !b.child) for (const it of inv.keys()) { const st = this.acts.get('apply|' + it + '|' + key); if (st && st.n && st.okN / st.n >= 0.3) fight = it; }
      if (fight) add(34 - d, 'fight', { op: 'apply', tool: fight, key, x: e.x, y: e.y, ent: e }, nameOf(key) + ' ilə döyüşür (' + nameOf(fight) + ')');
      else add(30 - d * 3, 'flee', { op: 'flee', ent: e }, 'TƏHLÜKƏ! ' + nameOf(key) + 'dan qaçır');
    }

    // 2. things it has learned are good to eat/drink
    for (const it of this.items) {
      const st = this.acts.get('eat|' + it);
      if (!st || !st.n || !st.okN) continue;
      const have = inv.get(it) || 0;
      const pot = this.benefitAt(st.d, st.n, 45);
      if (pot <= 0.5) continue;
      const mn = this.mainNeed(st.d);
      if (have) { solved[mn] = true; add(this.benefit(st.d, st.n, 0), 'eat:' + it, { op: 'eat', item: it }, NEED_WORD[mn] + ' → ' + nameOf(it) + (mn === 1 ? ' içir' : ' yeyir')); }
      if (have < 3) {
        const p = this.obtain(it, have + 1, 0);
        if (p && p.step) {
          solved[mn] = true;
          const est = p.cost * 1.7 + 12;
          let sc = have ? -1e9 : this.benefit(st.d, st.n, est) * 0.92 - est * 0.012;
          const stock = Math.min(pot, 9) * 0.36 / (1 + p.cost / 45) / (1 + have * 0.6);
          const txt = sc >= stock ? NEED_WORD[mn] + ' → ' + nameOf(it) + ' dalınca gedir' : 'Ehtiyat üçün ' + nameOf(it) + ' toplayır';
          add(Math.max(sc, stock), 'get:' + it, p.step, txt, it);
        }
      }
    }

    // 3. direct actions it has learned help a need (e.g. drinking from a lake)
    let bestCur = null, bestCurS = -1;
    const L = this.L;
    if (!L.good || tm - L.goodT > 120 || L.goodN !== this.acts.size) { L.good = []; L.goodT = tm; L.goodN = this.acts.size; for (const st of this.acts.values()) if (st.type === 'apply' && st.okN) L.good.push(st); }
    for (const st of L.good) {
      const d = st.d; if (d[0] <= 0 && d[1] <= 0 && d[2] <= 0 && d[3] <= 0 && d[4] <= 0) continue;
      if (this.benefitAt(d, st.n, 45) <= 0.5) continue;
      if (st.tool !== 'hand' && !inv.has(st.tool)) continue;
      const tg = this.target(st.key, 0); if (!tg) continue;
      const mn = this.mainNeed(d); solved[mn] = true;
      const sc = this.benefit(d, st.n, tg.cost) - tg.cost * 0.012;
      add(sc, 'do:' + st.tool + st.key, tg.step || { op: 'apply', tool: st.tool, key: st.key, x: tg.x, y: tg.y, ent: tg.ent }, NEED_WORD[mn] + ' → ' + nameOf(st.key) + ' tərəfə gedir');
    }

    // 4. sleep
    {
      const ctx = w.structNear(b.x, b.y);
      const st = this.acts.get('sleep|' + ctx);
      if (!st || !st.n) add(CUR * (n[2] < 55 ? 1.2 : 0.4) + (n[2] < 25 ? 8 : 0), 'sleep', { op: 'sleep' }, 'Maraq: yatmağı sınayır');
      else {
        solved[2] = true;
        const ss = this.benefit(st.d, st.n, 0) * 1.6 - (this.visEnts.some(e => (this.danger.get('e:' + e.kind) || 0) > 6) ? 20 : 0);
        if (campD > 6 && n[2] > 18 && (ctx === 'open' || ctx === 'FIRE')) { // the tribe sleeps together at its camp (under a roof anywhere is fine)
          add(ss - 3, 'sleep', { op: 'sleep' }, NEED_WORD[2] + ' → yatır');
          add(ss - 0.2, 'camp', { op: 'wait', x: camp.x, y: camp.y, r: 3, ticks: 1 }, NEED_WORD[2] + ' → yatmaq üçün düşərgəyə qayıdır');
        } else add(ss, 'sleep', { op: 'sleep' }, NEED_WORD[2] + ' → yatır' + (ctx === 'HOUSE' ? ' (evdə)' : ctx === 'HUT' ? ' (daxmada)' : ctx === 'FIRE' ? ' (od başında)' : ''));
      }
      if (night && campD > 10 && n[2] > 30) add(2.4, 'camp', { op: 'wait', x: camp.x, y: camp.y, r: 3, ticks: 1 }, 'Gecə düşür → düşərgəyə qayıdır');
      for (const c of this.ctxSeen) {
        if (c === ctx) continue;
        const s2 = this.acts.get('sleep|' + c);
        const tg = this.target('o:' + c, 0); if (!tg) continue;
        if (tg.make && campD > 7 && c === this.bestHome()) continue; // a home is built at the camp, not wherever night falls
        if (!tg.make && cheb(tg.x, tg.y, camp.x, camp.y) > 8 && campD <= 8) continue; // from camp, do not walk off to a far bed
        if (!s2 || !s2.n) { if (n[2] < 60 && !tg.make) add(CUR * 0.5 / (1 + tg.cost / 60), 'gosleep:' + c, { op: 'wait', x: tg.x, y: tg.y, r: 1, ticks: 1 }, 'Maraq: ' + nameOf('o:' + c) + ' yanında yatmağı sınamaq istəyir'); }
        else if (n[2] < 55) {
          const base = st && st.n ? this.benefit(st.d, st.n, 0) : 0;
          const sc = this.benefit(s2.d, s2.n, tg.cost) * 1.6 - tg.cost * 0.02;
          if (sc > base * 1.6 + 0.3) add(sc, 'gosleep:' + c, tg.step || { op: 'wait', x: tg.x, y: tg.y, r: 1, ticks: 1 }, NEED_WORD[2] + ' → yatmaq üçün ' + nameOf('o:' + c) + ' tərəfə gedir');
        }
      }
    }

    // 5. warmth — go where it has felt warm before
    if (n[3] < 28) {
      const felt = w.tempAt(b.x, b.y), ph = w.isNight() ? 'n' : 'd';
      for (const [k, s] of this.temp) {
        const avg = s.s / s.n; if (avg < felt + 6) continue;
        let key = k, tg = null;
        if (k[0] === 't') { if (k.slice(-1) !== ph) continue; key = k.slice(0, -2); tg = this.near(key); if (tg) tg = { cost: tg.d * 2.3, x: tg.x, y: tg.y }; }
        else tg = this.target(key, 0);
        if (!tg) continue;
        if (tg.make && campD > 7 && key === 'o:' + this.bestHome()) continue;
        const wt = clamp(50 + (avg + ((b.felt === undefined ? felt : b.felt) - felt) - 18) * 3, 0, 100);
        const gain = Wf(3, n[3] + (wt - n[3]) * 0.6) - Wf(3, n[3]);
        solved[3] = true;
        add(gain * 0.9 - tg.cost * 0.02, 'warm:' + key, tg.step || { op: 'wait', x: tg.x, y: tg.y, r: k[0] === 't' ? 0 : 1, ticks: 40 }, NEED_WORD[3] + ' → isinmək üçün ' + nameOf(key) + ' tərəfə gedir');
      }
    }

    // 6. curiosity
    const invKeys = Array.from(inv.keys());
    {
      // 6a. try combining what it holds
      const un = [];
      for (let i = 0; i < invKeys.length; i++) for (let j = i; j < invKeys.length; j++) {
        if (i === j && inv.get(invKeys[i]) < 2) continue;
        if (!this.recipes.has(pairKey(invKeys[i], invKeys[j]))) un.push([invKeys[i], invKeys[j]]);
      }
      if (un.length) { const p = un[Math.floor(this.rnd() * un.length)]; add(CUR * 1.1, 'cmb', { op: 'combine', a: p[0], b: p[1] }, 'Maraq: ' + nameOf(p[0]) + ' + ' + nameOf(p[1]) + ' birləşdirir', p[0]); }
      // 6b. gather material to test an untried pair
      const its = this.items, L = its.length;
      if (L) {
        const tryPair = (a, c, sticky) => {
          const pk = pairKey(a, c); if (this.recipes.has(pk)) return false;
          const pa = this.obtain(a, a === c ? 2 : 1, 0); if (!pa) return false;
          const pb = a === c ? pa : this.obtain(c, 1, 0); if (!pb) return false;
          const cost = pa.cost + (a === c ? 0 : pb.cost);
          const step = pa.step || pb.step; if (!step) return false;
          add(CUR * 0.8 / (1 + cost / 55), 'pair:' + pk, step, 'Maraq: ' + nameOf(a) + ' + ' + nameOf(c) + ' sınamaq üçün material toplayır', [a, c]);
          if (!sticky) this.curPair = [a, c];
          return true;
        };
        if (!(this.curPair && tryPair(this.curPair[0], this.curPair[1], true))) {
          this.curPair = null;
          // walk systematically through every pair of known things (newest first), so nothing is skipped forever
          const total = L * L;
          for (let k = 0; k < this.wit.pairs; k++) {
            const q = (this.pairCursor = ((this.pairCursor || 0) + 1) % total);
            const i = L - 1 - Math.floor(q / L), j = q % L;
            if (j > i) continue;
            if (tryPair(its[i], its[j], false)) break;
          }
        }
      }
      // 6c. use hand / held items on things it does not understand yet
      const tools = ['hand'].concat(invKeys);
      const desp = (!solved[1] && n[1] < 64) || (!solved[0] && n[0] < 64);
      for (const key of this.targets) {
        const isE = key[0] === 'e', km = this.byKey.get(key);
        let tg;
        for (const tool of tools) {
          const st = km && km.get(tool);
          const nt = st ? st.n : 0;
          if (st && st.okN) continue;
          const lim = tool === 'hand' ? 3 : (isE ? 2 : 1);
          if (nt >= lim) continue;
          if (tg === undefined) tg = this.near(key) || null;
          if (!tg) break;
          if (isE && (this.danger.get(key) || 0) > 6 && n[4] < 70) continue;
          const sc = CUR * (tool === 'hand' ? 1.05 : 0.8) / (1 + nt) / (1 + tg.d / 22) - (isE && tg.guess ? 1 : 0) + (desp && tool === 'hand' && !isE ? 7 / (1 + tg.d / 40) : 0);
          if (sc > bestCurS) { bestCurS = sc; bestCur = { tool, key, tg }; }
        }
      }
      if (bestCur) {
        const { tool, key, tg } = bestCur;
        add(bestCurS, 'cur:' + tool + key, { op: 'apply', tool, key, x: tg.x, y: tg.y, ent: tg.ent, guess: tg.guess },
          tool === 'hand' ? 'Maraq: ' + nameOf(key) + ' nədir? Əl vurub yoxlayır' : 'Maraq: ' + nameOf(tool) + ' ilə ' + nameOf(key) + ' üzərində sınaq', tool);
      }
      // 6d-f. taste, place, wear unknown things
      const noFood = !solved[0] && n[0] < 60;
      for (const it of invKeys) {
        if (!this.acts.has('eat|' + it)) add(CUR * 1.0 + (noFood ? 10 : 0), 'taste:' + it, { op: 'eat', item: it }, 'Maraq: ' + nameOf(it) + ' dadına baxır', it);
        else if (!this.acts.has('place|' + it) || (!this.L.grows.has(it) && this.acts.get('place|' + it).okN && this.acts.get('place|' + it).n < 4)) add(CUR * 0.6, 'place:' + it, { op: 'place', item: it }, 'Maraq: ' + nameOf(it) + ' yerə qoymağı sınayır', it);
        else if (!this.acts.has('wear|' + it)) add(CUR * 0.5, 'wear:' + it, { op: 'wear', item: it }, 'Maraq: ' + nameOf(it) + ' geyinməyi sınayır', it);
      }
    }

    // 7. keep the tools that proved useful
    for (const t of this.useful) {
      if (inv.has(t)) continue;
      const p = this.obtain(t, 1, 0);
      if (p && p.step) add(3.2 / (1 + p.cost / 90), 'tool:' + t, p.step, 'Faydalı alət lazımdır: ' + nameOf(t) + ' düzəldir', t);
    }
    for (const t of this.wearable) {
      const slot = t; if (b.equip[slot]) continue;
      if (inv.has(t)) { add(6, 'wear:' + t, { op: 'wear', item: t }, nameOf(t) + ' geyinir'); continue; }
      const p = this.obtain(t, 1, 0);
      if (p && p.step) add(3.2 / (1 + p.cost / 90), 'tool:' + t, p.step, nameOf(t) + ' yenidən düzəltmək istəyir', t);
    }
    // a home: once it knows sleeping in a hut is better, it wants one nearby
    {
      const home = this.bestHome();
      if (home && !b.child) {
        const maker = this.creates.get('o:' + home), oid = O[home];
        let have = 0; for (const [i, t] of w.owner) if (t === b.tribe && w.obj[i] === oid && cheb(i % w.W, Math.floor(i / w.W), camp.x, camp.y) <= 10) have++;
        // more homes while the camp has fewer beds than people (the tribe counts its own people and roofs)
        const roof = OBJ[oid].tall, byBeds = roof && this.camp.beds !== undefined; // a roof shelters people; a fire does not add room
        const want = byBeds ? (this.camp.pop + 2 > this.camp.beds ? have + 1 : 0) : Math.ceil((this.camp.pop || this.sim.tribes[b.tribe].alive) / 4);
        if (maker && have < want && have < 24) {
          const p = this.obtain(maker, 1, 0);
          let step = p && (p.step || { op: 'place', item: maker });
          if (step && step.op === 'place' && campD > 4) step = { op: 'wait', x: camp.x, y: camp.y, r: 3, ticks: 1 };
          const U = AW.TUNE.urg, fine = n[0] > 45 && n[1] > 45 && n[2] > 30;
          const crowded = byBeds && U && (U === 1 || fine) ? clamp(this.camp.pop + 2 - this.camp.beds, 0, 6) : 0; // the fuller the camp, the more urgent a new roof
          if (step) add((2.8 + crowded * 1.3) / (1 + p.cost / 160), 'home', step, have ? 'Düşərgədə daha bir ' + nameOf('o:' + home) + ' qurmaq istəyir' : 'Düşərgədə ' + nameOf('o:' + home) + ' qurmaq istəyir → məskən salır', maker);
        }
      }
      // gardening: it saw planted berries grow
      // fields go in a ring around the camp, leaving its middle free for homes
      if (this.L.grows.size && !(this.noPlantUntil > tm) && campD >= 3 && campD <= 9) for (const it of this.L.grows) {
        const have = inv.get(it) || 0; if (have < 3) continue;
        const st = this.acts.get('eat|' + it), worth = st && st.n ? Math.max(0, st.d[0] / st.n) : 0;
        add(2.2 + Math.min(worth, 10) * 0.08 + (this.camp.pop > 20 ? 0.8 : 0), 'plant', { op: 'place', item: it }, 'Düşərgənin yanında ' + nameOf(it) + ' əkir');
      }
    }

    // 8. explore the unknown
    {
      const restless = clamp(1 - this.novel / 260, 0, 1);
      let sc = CUR * (0.28 + 0.72 * restless);
      let why = 'Naməlum əraziləri kəşf edir';
      if (!solved[0] && n[0] < 62) { sc = Math.max(sc, CUR + 4); why = 'Acdır, yemək tanımır → axtarışa çıxır'; }
      if (!solved[1] && n[1] < 62) { sc = Math.max(sc, CUR + 4); why = 'Susuzdur, su tanımır → axtarışa çıxır'; }
      if (!solved[3] && n[3] < 22) { sc = Math.max(sc, CUR + 3); why = 'Üşüyür, isti yer axtarır'; }
      const f = this.pickFrontier();
      if (f >= 0) add(sc, 'explore', { op: 'goto', x: f % w.W, y: Math.floor(f / w.W), explore: true }, why);
    }

    if (!C.length) { this.step = { op: 'idle', ticks: 6 }; this.thought = 'Ətrafa baxır…'; this.goalId = 'idle'; return; }
    let best = C[0];
    for (const c of C) if (c.score > best.score) best = c;
    const s = best.step, o = this.step;
    this.keep.clear();
    if (best.keep) { if (Array.isArray(best.keep)) for (const k of best.keep) this.closure(k, this.keep, 0); else this.closure(best.keep, this.keep, 0); }
    if (s.tool && s.tool !== 'hand') this.keep.add(s.tool);
    if (s.item) this.keep.add(s.item); if (s.a) { this.keep.add(s.a); this.keep.add(s.b); }
    if (best.id === this.goalId && this.myTries === this.repTries && best.id !== 'explore' && best.id !== 'sleep' && best.id !== 'camp') { if (++this.rep > 40) { this.banned.set(best.id, tm + 900); this.rep = 0; if (this.curPair && best.id.slice(0, 5) === 'pair:') { this.recipes.has(best.id.slice(5)) || (this.curPair = null); } } } else { this.rep = 0; this.repTries = this.myTries; }
    if (/^(cur:|pair:|cmb|taste:|place:|wear:)/.test(best.id)) this.claims.set(best.id, { by: b.id, until: tm + 240 });
    if (tm % 600 < 18 && this.claims.size > 60) for (const [k, c] of this.claims) if (c.until < tm) this.claims.delete(k);
    this.goalId = best.id; this.thought = best.text || this.thought; this.score = best.score;
    if (o && o.op === s.op && o.x === s.x && o.y === s.y && o.key === s.key && o.tool === s.tool && o.ent === s.ent && o.item === s.item) return; // keep path
    this.step = s;
  }
  pickFrontier() {
    const w = this.w, W = w.W, H = w.H, b = this.b, tm = w.time;
    const camp = this.camp, lim = b.child ? 10 : 1e9;
    const ok = (i) => i >= 0 && !this.explored[i] && !(this.badF.get(i) > tm) && cheb(i % W, Math.floor(i / W), camp.x, camp.y) <= lim;
    if (ok(this.frontier)) return this.frontier;
    let best = -1, bs = 1e9;
    for (let rad = 12; rad <= 96 && best < 0; rad *= 2) {
      for (let k = 0; k < 70; k++) {
        const x = Math.round(b.x + (this.rnd() * 2 - 1) * rad), y = Math.round(b.y + (this.rnd() * 2 - 1) * rad);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = y * W + x;
        if (!ok(i)) continue;
        let edge = false;
        for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx;
          if (this.explored[j] && (!this.memBlock[j] || this.L.opass[this.memBlock[j]] >= 0) && this.canPass(w.terr[j])) { edge = true; break; }
        }
        if (!edge) continue;
        const sc = cheb(x, y, b.x, b.y) + cheb(x, y, camp.x, camp.y) * 0.6 + this.rnd() * 10;
        if (sc < bs) { bs = sc; best = i; }
      }
    }
    this.frontier = best;
    return best;
  }

  /* ---------- acting ---------- */
  tick() {
    const w = this.w, b = this.b;
    if (!b.alive) { this.step = null; this.pending = null; this.busy = 0; this.thought = 'Öldü'; return; }
    this.perceive(false);
    if (b.hurtBy) {
      const k = b.hurtBy; b.hurtBy = null;
      const d0 = this.danger.get(k) || 0;
      this.danger.set(k, d0 + 7);
      if (d0 < 6 && d0 + 7 >= 6) this.note('warn', 'Ağrılı dərs: ' + nameOf(k) + ' təhlükəlidir!');
      if (b.sleeping) { b.sleeping = false; this.busy = 0; this.pending = null; this.step = null; }
    }
    if (b.collapse) { b.collapse = false; if (!b.sleeping) { this.busy = 0; this.pending = null; this.step = { op: 'sleep', forced: true }; this.thought = 'Taqətdən düşdü, yerə yıxılıb yatır'; this.goalId = 'sleep'; } }
    if (this.busy > 0) { if (--this.busy === 0 && this.pending) { const f = this.pending; this.pending = null; f(); } return; }
    let alarm = false;
    if (this.step && this.step.op !== 'flee' && this.goalId !== 'fight' && this.danger.size) for (const e of this.visEnts) if ((this.danger.get('e:' + e.kind) || 0) >= 6 && cheb(e.x, e.y, b.x, b.y) <= 5) { alarm = true; break; }
    // in a crowded world everyone reconsiders a little less often (keeps the simulation fast)
    const crowd = this.sim.bodies.length, every = crowd > 90 ? this.wit.every * (0.6 + crowd / 220) : this.wit.every;
    if (!this.step || alarm || w.time - this.lastThink >= every) this.think();
    this.execute();
  }
  wait(ticks, act, fn) { this.busy = ticks; this.pending = fn; this.b.act = act; this.b.actT = this.w.time; }
  makeRoom(slots) {
    const b = this.b, inv = b.inv, cap = this.w.cap(b);
    let guard = 0;
    const cross = this.crossingItems(), ps = this.pass.get(this.w.terr[b.y * this.w.W + b.x]), afloat = !!(ps && ps.fail >= 2);
    while (inv.size > cap - slots && guard++ < 6) {
      let worst = null, ws = 1e9;
      for (const it of inv.keys()) {
        if (this.keep.has(it)) continue;
        let v = this.rnd();
        if (this.useful.has(it) || this.wearable.has(it)) v += 60;
        const st = this.acts.get('eat|' + it);
        if (st && st.okN) { const p = this.benefitAt(st.d, st.n, 45); v += p > 0 ? 20 + p : -5; }
        if (!st) v += 6;
        if (this.creates.size) for (const m of this.creates.values()) if (m === it) v += 40;
        if (cross.has(it)) { if (afloat) continue; v += 70; }
        for (const [pk, out] of this.recipes) if (out && pk.indexOf(it) >= 0) { v += 8; break; }
        if (v < ws) { ws = v; worst = it; }
      }
      if (!worst) break;
      this.w.dropItem(b, worst);
    }
  }
  execute() {
    const w = this.w, b = this.b, s = this.step;
    if (!s) return;
    b.sleeping = false;
    switch (s.op) {
      case 'idle': this.step = null; this.wait(s.ticks, '', null); break;
      case 'apply': {
        let tx = s.x, ty = s.y;
        if (s.ent) { if (s.ent.dead) { this.step = null; return; } tx = s.ent.x; ty = s.ent.y; s.age = (s.age || 0) + 1; if (s.age > 70) { this.frust.set(s.key, w.time + 500); this.step = null; return; } }
        const d = cheb(b.x, b.y, tx, ty);
        if (d <= 1) {
          if (s.guess) { // arrived where a creature was last seen; it is gone
            const m = this.entMem.get(s.key); if (m) { const k = m.indexOf(s.y * w.W + s.x); if (k >= 0) m.splice(k, 1); }
            if (!this.visEnts.some(e => 'e:' + e.kind === s.key)) this.frust.set(s.key, w.time + 300);
            this.step = null; return;
          }
          const key = w.keyAt(tx, ty, s.ent);
          if (key !== s.key) { this.step = null; return; }
          this.makeRoom(2);
          this.wait(3, 'use', () => {
            const ent = s.ent, ex = ent ? ent.x : tx, ey = ent ? ent.y : ty;
            if (w.keyAt(ex, ey, ent) !== s.key) { this.step = null; return; }
            if (!ent) this.sawGrown(ey * w.W + ex); // harvesting a field a member sowed: it grew!
            const r = w.apply(b, s.tool, ex, ey, ent);
            if (r.stale) { this.step = null; return; }
            if (r.missed && ent && cheb(b.x, b.y, ent.x, ent.y) > 1) { s.misses = (s.misses || 0) + 1; if (s.misses < 4) return; this.frust.set(s.key, w.time + 400); }
            this.learnApply(s.tool, s.key, r);
            this.step = null;
          });
        } else this.moveToward(tx, ty, 1, s);
        break;
      }
      case 'goto': {
        const i = s.y * w.W + s.x;
        if (this.explored[i] || cheb(b.x, b.y, s.x, s.y) <= 1) { this.step = null; if (s.explore) this.frontier = -1; return; }
        this.moveToward(s.x, s.y, 1, s);
        break;
      }
      case 'wait': {
        if (cheb(b.x, b.y, s.x, s.y) <= s.r) { this.step = null; this.wait(s.ticks, '', null); }
        else this.moveToward(s.x, s.y, Math.max(1, s.r), s);
        break;
      }
      case 'flee': {
        const e = s.ent; let bx = 0, by = 0, bs = -1e9;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const x = b.x + dx, y = b.y + dy;
          if (w.canEnter(b, x, y)) continue;
          const sc = cheb(x, y, e.x, e.y) * 2 + this.rnd();
          if (sc > bs) { bs = sc; bx = dx; by = dy; }
        }
        this.step = null;
        if (bx || by) { const r = w.tryMove(b, b.x + bx, b.y + by); if (r.ok) { b.mvStart = w.time; b.mvDur = 3; this.wait(2, 'walk', null); } }
        else this.wait(2, '', null);
        break;
      }
      case 'eat':
        this.step = null;
        this.wait(3, 'eat', () => { const r = w.eat(b, s.item); if (!r.stale) this.learnEat(s.item, r); });
        break;
      case 'combine':
        this.step = null; this.makeRoom(1);
        this.wait(this.wit.craft, 'craft', () => { const r = w.combine(b, s.a, s.b); if (!r.stale) this.learnCombine(s.a, s.b, r); });
        break;
      case 'place':
        this.step = null;
        this.wait(4, 'craft', () => { const r = w.place(b, s.item); if (!r.stale) { this.learnPlace(s.item, r); if (r.ok && r.created === 'o:SAPLING') { this.planted = { idx: r.at, item: s.item }; if (!this.L.grows.has(s.item) && this.L.plants.size < 40) { this.L.plants.set(r.at, s.item); if (AW.STATS) AW.STATS.planted++; } } if (this.goalId === 'plant') this.noPlantUntil = w.time + (r.ok ? 500 : 4000);
            if (!r.ok && !this.step) { // no room here: step a few tiles aside before trying again
              const a = this.rnd() * 6.283, d = 2 + Math.floor(this.rnd() * 3);
              this.step = { op: 'wait', x: clamp(Math.round(b.x + Math.cos(a) * d), 0, w.W - 1), y: clamp(Math.round(b.y + Math.sin(a) * d), 0, w.H - 1), r: 0, ticks: 1 };
            } } });
        break;
      case 'wear':
        this.step = null;
        this.wait(3, 'craft', () => { const r = w.wear(b, s.item); if (!r.stale) this.learnWear(s.item, r); });
        break;
      case 'sleep': {
        const ctx = w.structNear(b.x, b.y);
        const before = b.n.slice();
        b.sleeping = true; this.step = null;
                this.wait(60, 'sleep', () => {
          b.sleeping = false;
          const dn = [0, 0, b.n[2] - before[2], 0, Math.min(0, b.n[4] - before[4]) + Math.max(0, b.n[4] - before[4]) * 0.5];
          const st = this.stat('sleep|' + ctx, 'sleep', '', '');
          const first = st.n === 0;
          this.learn(st, { ok: true, dn, gain: {}, used: false });
          if (first) this.note('discover', ctx === 'open' ? 'Öyrəndi: yatmaq yorğunluğu aparır' : 'Öyrəndi: ' + nameOf('o:' + ctx) + ' yanında yatmaq daha yaxşıdır?');
          if (ctx !== 'open' && st.n === 3 && this.bestSleep() === ctx) this.note('discover', nameOf('o:' + ctx) + ' yanını özünə yatacaq yer seçdi');
        });
        break;
      }
    }
    // planted berries: did it watch them grow?
    // anyone of the tribe passing a sprout a member planted may see what became of it
    const P = this.L.plants;
    if (P.size && (w.time + b.id) % 48 === 0) for (const [i, it] of P) {
      if (this.L.grows.has(it)) { P.delete(i); continue; }
      const o = w.obj[i]; if (o === O.SAPLING) continue;
      if (!o) { P.delete(i); if (AW.STATS) AW.STATS.plantLost++; continue; }
      if (cheb(i % w.W, Math.floor(i / w.W), b.x, b.y) > this.viewR) continue;
      this.sawGrown(i);
    }
    if (this.planted && w.time % 32 === 0) {
      const i = this.planted.idx, o = w.obj[i], it = this.planted.item;
      if (this.L.grows.has(it)) this.planted = null;
      else if (o !== O.SAPLING) {
        if (o && cheb(i % w.W, Math.floor(i / w.W), b.x, b.y) <= this.viewR) { // it watched the sprout become something
          this.L.grows.add(it); if (!this.knowsGrow) this.knowsGrow = it;
          this.note('discover', 'Öyrəndi: əkilən ' + nameOf(it) + ' böyüyüb ' + OBJ[o].name.toLowerCase() + ' olur — ƏKİNÇİLİK!');
          this.planted = null;
        } else if (!o) this.planted = null;
      }
    }
  }
  moveToward(tx, ty, range, s) {
    const w = this.w, b = this.b, W = w.W;
    const ti = ty * W + tx;
    if (!s.path || s.pathFor !== ti || s.pi >= s.path.length) {
      if (s.ent && s.path && s.pi < s.path.length && (s.repath = (s.repath || 0) + 1) % 3) { /* keep chasing along old path */ }
      else {
        s.path = this.astar(b.x, b.y, tx, ty, range); s.pi = 0; s.pathFor = ti;
        if (!s.path || !s.path.length) { this.giveUp(s, ti); return; }
      }
    }
    const ni = s.path[s.pi], nx = ni % W, ny = (ni - nx) / W;
    if (cheb(nx, ny, b.x, b.y) !== 1) { s.path = null; return; }
    const tt = w.terr[ni];
    const r = w.tryMove(b, nx, ny);
    if (r.ok) {
      this.learnPass(tt, true);
      if (this.memBlock[ni] && !this.L.opass[this.memBlock[ni]]) this.L.opass[this.memBlock[ni]] = 1;
      s.pi++; s.fails = 0;
      const dur = w.moveTicks(b);
      b.mvStart = w.time; b.mvDur = dur; b.act = 'walk';
      this.busy = dur - 1; this.pending = null;
      if (this.busy === 0) this.busy = 0;
    } else {
      if (r.why === 'terrain') this.learnPass(tt, false);
      else { const k = w.obj[ni]; if (k) { this.memBlock[ni] = k; this.L.opass[k] = -1; } } // it is in the way: that kind of thing blocks
      s.path = null;
      if ((s.fails = (s.fails || 0) + 1) > 5) this.giveUp(s, ti);
    }
  }
  giveUp(s, ti) {
    const tm = this.w.time, W = this.w.W;
    this.bad.set(ti, tm + 3000);
    if (s.explore) { const x0 = ti % W, y0 = Math.floor(ti / W); for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = x0 + dx, y = y0 + dy; if (this.w.inb(x, y)) this.badF.set(y * W + x, tm + 4000); } this.frontier = -1; }
    if (s.key && s.key[0] === 'e') { this.frust.set(s.key, tm + 600); const m = this.entMem.get(s.key); if (m) { const k = m.indexOf(ti); if (k >= 0) m.splice(k, 1); } }
    if (this.curPair && this.goalId.slice(0, 5) === 'pair:') this.curPair = null;
    this.step = null;
  }
}

AW.Mind = Mind; AW.Lore = Lore;
})(typeof window !== 'undefined' ? window : globalThis);
