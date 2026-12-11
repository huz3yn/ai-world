/* main.js — boot, saving, main loop, camera, controls, and the observer's "god hand". */
(function (G) {
'use strict';
const AW = G.AW;
const $ = (id) => document.getElementById(id);
const canvas = $('world');
const R = new AW.Renderer(canvas, $('mini'));
const ui = new AW.UI();
const TPS = 10; // world ticks per second at 1×
let sim = null, speed = 1, acc = 0, last = performance.now(), lastFast = 0, lastSlow = 0, sel = null;

/* ---------- saving: the world lives on across reloads ---------- */
const KEY = AW.Save.KEY;
function store() { try { return G.localStorage; } catch (e) { return null; } }
function saveNow() {
  if (!sim) return;
  try {
    const s = AW.Save.pack(sim), st = store();
    if (!st) { $('saved').textContent = 'Yaddaş yoxdur'; return; }
    { st.setItem(KEY, s); const d = new Date(); $('saved').textContent = 'Saxlanıb ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  } catch (e) { $('saved').textContent = 'Saxlanmadı'; }
}
function loadSaved(hot) {
  const s = (hot && hot.save) || (store() && store().getItem(KEY));
  if (!s) return null;
  try { return AW.Save.unpack(s); } catch (e) { try { store().removeItem(KEY); } catch (e2) { /* nothing to clear */ } return null; }
}

function seedFromHash() {
  const mm = /^#seed-(\d{1,9})$/.exec(location.hash);
  return mm ? parseInt(mm[1], 10) : 0;
}
function use(s) {
  sim = s; G.sim = s; acc = 0; broken = false; // for the curious: open the console and inspect sim.tribes
  R.setSim(sim); ui.setSim(sim);
  $('seed').value = String(sim.seed);
  try { history.replaceState(null, '', '#seed-' + sim.seed); } catch (e) { /* sandboxed frame */ }
  pick(null, sim.tribes.find((t) => !t.extinct) ? sim.tribes.find((t) => !t.extinct).id : 0);
  setFollow(true);
}
function start(seed) {
  seed = (seed >>> 0) || (Math.floor(Math.random() * 899999) + 100000);
  use(new AW.Sim(seed));
  saveNow();
}
// choose whom to watch: a given person, or someone of a tribe (nearest its camp)
function pick(b, tribe) {
  if (!b && tribe !== undefined) {
    const t = sim.tribes[tribe]; let bd = 1e9;
    for (const p of sim.bodies) if (p.tribe === tribe) { const d = Math.abs(p.x - t.camp.x) + Math.abs(p.y - t.camp.y) + (p.child ? 50 : 0); if (d < bd) { bd = d; b = p; } }
    if (!b && sim.bodies.length) b = sim.bodies[0]; // that tribe is gone: watch someone else
  }
  sel = b || null; R.sel = sel; ui.select(sel);
}
function setSpeed(s) {
  speed = s;
  document.querySelectorAll('[data-speed]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === s)));
}
function setFollow(on) { R.cam.follow = on; $('follow').setAttribute('aria-pressed', String(on)); }

let broken = false;
function frame(now) {
  try { tick(now); } catch (e) { // never freeze silently: pause and say so
    if (!broken) { broken = true; console.error(e); setSpeed(0); $('saved').textContent = 'Xəta: dünya dayandı. "Yeni dünya" ilə yenidən başla'; }
  }
  requestAnimationFrame(frame);
}
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (sim && !broken) {
    acc += dt * TPS * speed;
    let n = Math.floor(acc);
    if (n > 0) {
      acc -= n;
      const t0 = performance.now();
      while (n > 0) { const k = Math.min(n, 8); sim.step(k); n -= k; if (performance.now() - t0 > 14) { acc = 0; break; } }
    }
    if (sel && !sel.alive && sim.world.time - sel.diedAt.t > 30) pick(null, sel.tribe); // the watched person died: watch a kinsman
    if (sel && !sel.alive && !sim.bodies.length) sel = null;
    R.draw(speed > 0 && speed <= 4 ? acc : 0);
    if (now - lastFast > 120) { lastFast = now; ui.fast(); }
    if (now - lastSlow > 900) { lastSlow = now; ui.slow(); }
  }
}

/* ---------- the god hand: gifts and obstacles ---------- */
const POWERS = [
  { title: 'Hədiyyələr', note: 'Birini seç, sonra xəritədə kliklə və ya sürüşdür.', tools: [
    ['obj:BERRY', 'Giləmeyvə kolu', 'gift'], ['obj:TREE', 'Ağac', 'gift'], ['obj:MUSHROOM', 'Göbələk', 'gift'], ['obj:STONE', 'Daş', 'gift'],
    ['obj:FLINT', 'Çaxmaq-daşı', 'gift'], ['obj:CLAY', 'Gil yatağı', 'gift'], ['obj:ORE', 'Mis damarı', 'gift'], ['obj:FIRE', 'Ocaq', 'gift'],
    ['ent:RABBIT', 'Dovşan', 'gift'], ['terr:LAKE', 'Göl', 'gift'], ['heal', 'Şəfa ver', 'gift'], ['bloom', 'Bərəkət', 'gift']] },
  { title: 'Sandıqda hədiyyə', note: 'Yerə sandıq enir. Onu özləri tapıb açmalıdırlar.', tools: [
    ['gift:cookedmeat', 'Bişmiş ət', 'gift'], ['gift:waterpot', 'Su dolu qab', 'gift'], ['gift:spear', 'Nizə', 'gift'], ['gift:axe', 'Daş balta', 'gift'],
    ['gift:firekit', 'Ocaq dəsti', 'gift'], ['gift:clothes', 'Kürk paltar', 'gift'], ['gift:raft', 'Sal', 'gift'], ['gift:ingot', 'Mis külçə', 'gift']] },
  { title: 'Maneələr', note: 'Birini seç, sonra xəritədə kliklə və ya sürüşdür.', tools: [
    ['ent:WOLF', 'Canavar', 'curse'], ['wolves', 'Canavar sürüsü', 'curse'], ['bolt', 'İldırım', 'curse'], ['erase', 'Məhv et', 'curse'],
    ['steal', 'Yükünü al', 'curse'], ['obj:BOULDER', 'Qaya', 'curse'], ['obj:TOADSTOOL', 'Zəhərli göbələk', 'curse'], ['obj:NIGHTSHADE', 'Zəhərli kol', 'curse'],
    ['terr:SEA', 'Dəniz', 'curse'], ['terr:MOUNTAIN', 'Dağ', 'curse'], ['terr:DESERT', 'Səhra', 'curse'], ['terr:TUNDRA', 'Qar', 'curse']] },
  { title: 'Bütün dünyaya', note: 'Bunlar dərhal baş verir.', instant: true, tools: [
    ['day', 'Səhəri gətir', 'gift'], ['night', 'Gecəni gətir', 'curse'], ['cold', 'Şaxta', 'curse'], ['heat', 'İsti dalğa', 'curse']] },
];
const PAINTS = { obj: 1, terr: 1, erase: 1 }; // powers that keep applying while the pointer is dragged
function spriteKey(kind) {
  const p = kind.indexOf(':'), k = p < 0 ? kind : kind.slice(0, p), id = kind.slice(p + 1);
  return k === 'obj' ? 'o:' + id : k === 'ent' ? 'e:' + id : k === 'terr' ? 't:' + id : k === 'gift' ? id : 'g:' + kind;
}
let tool = null, toolName = '', lastGod = '', lastGodAt = 0;
function buildPowers() {
  let h = '<p class="hint">Sən bu dünyanın tanrısısan. Qəbilələr sənin varlığından xəbərsizdir: nə versən, nə göndərsən, özləri anlamalıdırlar.</p>';
  for (const sec of POWERS) {
    h += `<div class="sub2">${sec.title}</div><p class="hint">${sec.note}</p><div class="powers">`;
    for (const t of sec.tools) h += `<button class="power ${t[2]}" data-kind="${t[0]}" data-name="${t[1].replace('-', '')}" ${sec.instant ? 'data-instant="1"' : 'aria-pressed="false"'}><img alt="" src="${AW.iconURL(spriteKey(t[0]))}"><span>${t[1]}</span></button>`;
    h += '</div>';
  }
  $('god').innerHTML = h;
  $('god').addEventListener('click', (e) => {
    const b = e.target.closest('.power'); if (!b) return;
    if (b.dataset.instant) { act(b.dataset.kind, 0, 0); return; }
    setTool(tool === b.dataset.kind ? null : b.dataset.kind, b.dataset.name);
  });
}
function setTool(kind, name) {
  tool = kind; toolName = name || '';
  document.querySelectorAll('.power[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
  canvas.classList.toggle('aim', !!kind);
  $('godhint').classList.toggle('on', !!kind);
  if (kind) document.body.classList.remove('show-right'); // on a narrow screen the panel covers the map: get it out of the way
  if (kind) { $('godtext').textContent = toolName + ': xəritədə kliklə. Esc buraxır.'; R.ghost = { x: -1, y: -1, spr: AW.spriteFor(spriteKey(kind)) }; }
  else R.ghost = null;
}
function act(kind, x, y) {
  if (!sim) return false;
  const msg = sim.world.god(kind, x, y);
  if (!msg) return false;
  const now = performance.now();
  if (msg !== lastGod || now - lastGodAt > 2500) { sim.log('god', 'Tanrı ' + msg); lastGod = msg; lastGodAt = now; }
  ui.fast();
  return true;
}
function tileAt(e) { const r = canvas.getBoundingClientRect(); return R.screenToTile(e.clientX - r.left, e.clientY - r.top); }
function personAt(t) {
  let best = null, bd = 9;
  for (const b of sim.bodies) { const d = Math.abs(b.x - t.x) + Math.abs(b.y - t.y) * 1.2; if (d < bd && d <= 1.3) { bd = d; best = b; } }
  return best;
}

/* ---------- controls ---------- */
document.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => setSpeed(Number(b.dataset.speed))));
$('follow').addEventListener('click', () => setFollow(!R.cam.follow));
$('fog').addEventListener('click', () => { R.fogOn = !R.fogOn; $('fog').setAttribute('aria-pressed', String(R.fogOn)); });
function zoom(d) { R.cam.zoom = AW.clamp(R.cam.zoom + d, 1, 6); }
$('zin').addEventListener('click', () => zoom(1));
$('zout').addEventListener('click', () => zoom(-1));
// a new world erases the saved one: the button asks once more before it does
let armed = 0;
function newWorld() {
  const btn = $('newworld');
  if (performance.now() - armed > 3500) { armed = performance.now(); btn.classList.add('arm'); btn.textContent = 'Köhnə silinsin?'; setTimeout(() => { if (performance.now() - armed >= 3400) { btn.classList.remove('arm'); btn.textContent = 'Yeni dünya'; } }, 3500); return; }
  armed = 0; btn.classList.remove('arm'); btn.textContent = 'Yeni dünya';
  const v = parseInt($('seed').value, 10);
  start(sim && v === sim.seed ? 0 : v);
}
$('newworld').addEventListener('click', newWorld);
$('seed').addEventListener('keydown', (e) => { if (e.key === 'Enter') newWorld(); });
$('tl').addEventListener('click', () => { document.body.classList.remove('show-right'); document.body.classList.toggle('show-left'); });
$('tr').addEventListener('click', () => { document.body.classList.remove('show-left'); document.body.classList.toggle('show-right'); });
ui.onTribe = (id) => {
  const t = sim.tribes[id];
  pick(null, id);
  if (sel) setFollow(true); else { setFollow(false); R.cam.x = (t.camp.x + 0.5) * AW.TS; R.cam.y = (t.camp.y + 0.5) * AW.TS; }
  document.body.classList.remove('show-left');
};
let lastSpeed = 1;
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { setTool(null); return; }
  if (e.code === 'Space') { e.preventDefault(); if (speed) { lastSpeed = speed; setSpeed(0); } else setSpeed(lastSpeed); }
  else if (e.key === 'f' || e.key === 'F') setFollow(true);
  else if (e.key >= '1' && e.key <= '4') setSpeed([1, 4, 16, 64][Number(e.key) - 1]);
  else if (e.key === '+' || e.key === '=') zoom(1);
  else if (e.key === '-') zoom(-1);
});
// pointer: with a power selected it acts on the world; a click picks a person; a drag moves the camera
let drag = null;
canvas.addEventListener('contextmenu', (e) => { if (tool) { e.preventDefault(); setTool(null); } });
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  if (tool) {
    const t = tileAt(e);
    act(tool, t.x, t.y);
    drag = { god: true, lx: t.x, ly: t.y, paint: !!PAINTS[tool.split(':')[0]] };
    return;
  }
  drag = { x: e.clientX, y: e.clientY, moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (tool && R.ghost) { const t = tileAt(e); R.ghost.x = t.x; R.ghost.y = t.y; }
  if (drag && drag.god) {
    if (!drag.paint || !tool) return;
    const t = tileAt(e);
    if (t.x !== drag.lx || t.y !== drag.ly) { drag.lx = t.x; drag.ly = t.y; act(tool, t.x, t.y); }
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag.moved = true; canvas.classList.add('drag'); setFollow(false);
    R.cam.x -= dx / R.cam.zoom; R.cam.y -= dy / R.cam.zoom; drag.x = e.clientX; drag.y = e.clientY;
    $('tip').style.display = 'none';
    return;
  }
  tip(e);
});
canvas.addEventListener('pointerup', (e) => {
  if (drag && !drag.god && !drag.moved && sim) { const p = personAt(tileAt(e)); if (p) { pick(p); setFollow(true); } }
  drag = null; canvas.classList.remove('drag');
});
canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('drag'); });
canvas.addEventListener('pointerleave', () => { $('tip').style.display = 'none'; if (R.ghost) R.ghost.x = -1; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
$('mini').addEventListener('click', (e) => {
  const r = e.currentTarget.getBoundingClientRect(), w = sim.world;
  setFollow(false);
  R.cam.x = (e.clientX - r.left) / r.width * w.W * AW.TS; R.cam.y = (e.clientY - r.top) / r.height * w.H * AW.TS;
});
function tip(e) {
  const el = $('tip'); if (!sim) return;
  const t = tileAt(e), w = sim.world;
  if (!w.inb(t.x, t.y)) { el.style.display = 'none'; return; }
  const i = t.y * w.W + t.x;
  let s;
  if (R.fogOn && !R.seen(i)) s = 'Hələ heç kim buranı görməyib';
  else {
    s = AW.TERR[w.terr[i]].name;
    if (w.obj[i]) { s += ', ' + AW.OBJ[w.obj[i]].name; const ow = w.owner.get(i); if (ow !== undefined) s += ' (' + sim.tribes[ow].name + ')'; }
    for (const en of w.ents) if (!en.dead && en.x === t.x && en.y === t.y) s += ', ' + AW.ENT[en.kind].name;
    const p = personAt(t); if (p) s += ', ' + p.name + ' (' + sim.tribes[p.tribe].name + ')';
  }
  el.textContent = s; el.style.display = 'block';
  el.style.left = Math.min(innerWidth - 260, e.clientX + 14) + 'px'; el.style.top = (e.clientY + 16) + 'px';
}

/* ---------- boot ---------- */
function boot(hot) {
  buildPowers();
  const saved = loadSaved(hot);
  if (saved) { use(saved); $('saved').textContent = 'Davam edir'; } else start(seedFromHash());
  setInterval(saveNow, 10000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
  addEventListener('pagehide', saveNow);
  if (G.claude && G.claude.hot && G.claude.hot.snapshot) G.claude.hot.snapshot(() => ({ save: sim ? AW.Save.pack(sim) : '' }));
  requestAnimationFrame(frame);
}
G.AWgod = act; // console access: AWgod('bolt', x, y)
if (G.claude && G.claude.hot && G.claude.hot.ready) G.claude.hot.ready(boot); else boot((G.claude && G.claude.hot && G.claude.hot.data) || {});
})(window);
