/* save.js — turns the whole simulation into one string and back, so a reload continues the same world.
   Generic: walks objects, keeps shared references shared (a tribe's knowledge is one object for all its members),
   stores typed arrays as base64 and random generators by their state. Derived data is rebuilt by Sim.relink(). */
(function (G) {
'use strict';
const AW = G.AW;
const VERSION = 4;
// fields that are rebuilt after loading (or only live while running)
const SKIP = {
  Mind: { sim: 1, w: 1, L: 1, camp: 1, wit: 1, nearCache: 1, obCache: 1, obStack: 1, step: 1, pending: 1, visEnts: 1, explored: 1, newExplored: 1, memKey: 1, memBlock: 1,
    keys: 1, keyId: 1, mem: 1, targets: 1, entMem: 1, acts: 1, recipes: 1, recipeFor: 1, sources: 1, creates: 1, items: 1, itemSet: 1, useful: 1, wearable: 1,
    pass: 1, danger: 1, temp: 1, seenTerr: 1, ctxSeen: 1, stats: 1, claims: 1, byKey: 1,
    bad: 1, badF: 1, frust: 1, banned: 1, keep: 1 }, // short-lived per-person notes: start fresh after a load
  World: { fx: 1, terrDirty: 1, bodies: 1, fires: 1, rabbitLand: 1, fishWater: 1 },
  Lore: { mem: 1, byKey: 1, good: 1, newExplored: 1, claims: 1 },
  Sim: {},
};
const TYPED = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
function b64(u8) {
  if (typeof Buffer !== 'undefined') return Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString('base64');
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(str) {
  if (typeof Buffer !== 'undefined') { const b = Buffer.from(str, 'base64'); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength).slice(); }
  const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u;
}
function classOf(o) { const c = o.constructor && o.constructor.name; return c && AW[c] === o.constructor ? c : ''; }

function pack(root) {
  const ids = new Map(), objs = [];
  const enc = (v) => {
    if (v === null || typeof v !== 'object') {
      if (typeof v === 'function') return typeof v.s === 'number' ? { $g: v.s } : null;
      if (typeof v === 'number') { if (!isFinite(v)) return { $n: String(v) }; if (!Number.isInteger(v)) return Math.round(v * 1000) / 1000; }
      return v === undefined ? null : v;
    }
    if (ArrayBuffer.isView(v)) return { $t: v.constructor.name, b: b64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    const known = ids.get(v); if (known !== undefined) return { $r: known };
    const id = objs.length; ids.set(v, id); objs.push(null);
    if (v instanceof Map) { const a = []; for (const [k, x] of v) a.push([enc(k), enc(x)]); objs[id] = { $m: a }; }
    else if (v instanceof Set) { const a = []; for (const x of v) a.push(enc(x)); objs[id] = { $s: a }; }
    else if (Array.isArray(v)) objs[id] = { $a: v.map(enc) };
    else {
      const cls = classOf(v), skip = SKIP[cls] || {}, f = {};
      for (const k of Object.keys(v)) { if (skip[k]) continue; const x = v[k]; if (x === undefined) continue; f[k] = enc(x); }
      objs[id] = { $o: cls, f };
    }
    return { $r: id };
  };
  const r = enc(root);
  return JSON.stringify({ v: VERSION, root: r, objs });
}
function unpack(str) {
  const d = JSON.parse(str);
  if (!d || d.v !== VERSION) throw new Error('save version');
  const shells = d.objs.map((o) => o.$m ? new Map() : o.$s ? new Set() : o.$a ? [] : (o.$o ? Object.create(AW[o.$o].prototype) : {}));
  const dec = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (v.$r !== undefined) return shells[v.$r];
    if (v.$g !== undefined) { const f = AW.rng(0); f.s = v.$g; return f; }
    if (v.$n !== undefined) return Number(v.$n);
    if (v.$t) { const u = unb64(v.b), T = TYPED[v.$t]; return new T(u.buffer, 0, u.byteLength / T.BYTES_PER_ELEMENT); }
    return v;
  };
  d.objs.forEach((o, i) => {
    const s = shells[i];
    if (o.$m) for (const [k, x] of o.$m) s.set(dec(k), dec(x));
    else if (o.$s) for (const x of o.$s) s.add(dec(x));
    else if (o.$a) for (const x of o.$a) s.push(dec(x));
    else for (const k in o.f) s[k] = dec(o.f[k]);
  });
  const sim = dec(d.root);
  if (!(sim instanceof AW.Sim)) throw new Error('save root');
  for (const t of sim.tribes) { t.lore.newExplored = []; t.lore.claims = new Map(); }
  for (const m of sim.minds) { m.bad = new Map(); m.badF = new Map(); m.frust = new Map(); m.banned = new Map(); m.keep = new Set(); }
  sim.relink();
  return sim;
}
AW.Save = { pack, unpack, VERSION, KEY: 'aiworld.save.v' + VERSION };
})(typeof window !== 'undefined' ? window : globalThis);
