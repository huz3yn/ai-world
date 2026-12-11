/* ui.js — the observer's panels. Reads the tribes' knowledge; never writes to it. */
(function (G) {
'use strict';
const AW = G.AW;
const { nameOf, ITEMS, LADDER, DAY } = AW;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NEED_COL = ['#f0a060', '#62b6e2', '#f6d56a', '#ee6a62', '#84c25c'];
const NEED_LBL = ['Toxluq', 'Su', 'Enerji', 'İstilik', 'Sağlamlıq'];
const TABS = ['journal', 'race', 'know', 'recipes', 'god'];

class UI {
  constructor() {
    this.tab = 'journal'; this.lt = 0; this.jf = -1; this.sel = null;
    $('needs').innerHTML = NEED_LBL.map((l, i) => `<div class="need" id="need${i}"><span>${l}</span><div class="meter" style="--c:${NEED_COL[i]}"><i></i></div><span class="val">0</span></div>`).join('');
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
    $('tribes').addEventListener('click', (e) => { const b = e.target.closest('.tribe'); if (b && this.onTribe) this.onTribe(Number(b.dataset.t)); });
    for (const id of ['jchips', 'kchips', 'rchips']) $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const v = Number(b.dataset.t);
      if (id === 'jchips') { this.jf = v; this.jv = -1; $('journal').innerHTML = ''; this.journal(); } else { this.lt = v; this.knowSig = ''; this.recSig = ''; this.slow(); }
      this.chips();
    });
  }
  setTab(t) {
    this.tab = t;
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t ? 'true' : 'false'));
    for (const id of TABS) $('p-' + id).hidden = id !== t;
    this.knowSig = ''; this.recSig = ''; this.raceSig = '';
    this.slow();
  }
  setSim(sim) {
    this.sim = sim; this.jv = -1; this.invSig = ''; this.knowSig = ''; this.recSig = ''; this.raceSig = ''; this.tribeSig = '';
    $('journal').innerHTML = '';
    const chip = (t) => `<button data-t="${t.id}" style="--tc:${t.color}"><i></i>${esc(t.name.split(' ')[0])}</button>`;
    $('jchips').innerHTML = '<button data-t="-1">Hamısı</button>' + sim.tribes.map(chip).join('');
    $('kchips').innerHTML = $('rchips').innerHTML = sim.tribes.map(chip).join('');
    this.chips();
    this.fast(); this.slow();
  }
  chips() {
    document.querySelectorAll('#jchips button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.t) === this.jf)));
    document.querySelectorAll('#kchips button, #rchips button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.t) === this.lt)));
  }
  select(b) {
    this.sel = b; this.invSig = '';
    if (b) { this.lt = b.tribe; this.chips(); }
    const p = $('portrait').getContext('2d');
    const img = new Image(); img.onload = () => { p.clearRect(0, 0, 12, 15); p.drawImage(img, 0, 0); }; img.src = AW.agentPortrait(b ? b.tribe : 0);
    this.knowSig = ''; this.recSig = '';
  }
  fast() { // ~8 times a second
    const sim = this.sim, w = sim.world, b = this.sel;
    const f = w.dayFrac(), mins = Math.floor(((f * 24 + 6) % 24) * 60);
    $('day').textContent = 'Gün ' + w.day();
    $('hour').textContent = String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(Math.floor(mins % 60 / 10) * 10).padStart(2, '0');
    $('sky').classList.toggle('night', w.isNight());
    this.journal();
    if (!b) return;
    for (let i = 0; i < 5; i++) {
      const el = $('need' + i), v = Math.round(b.n[i]);
      el.querySelector('i').style.width = v + '%';
      el.querySelector('.val').textContent = v;
      el.classList.toggle('low', v < 25);
    }
    const t = sim.tribes[b.tribe], m = sim.minds.find((x) => x.b === b);
    const th = $('thought'), txt = b.name + ': ' + (b.alive ? (m ? m.thought : '') : 'öldü');
    if (th.textContent !== txt) th.textContent = txt;
    $('voice').classList.toggle('dead', !b.alive);
    $('voice').style.setProperty('--tc', t.color);
    const age = Math.floor((w.time - b.born) / DAY);
    $('pname').textContent = b.name; $('pname').style.color = t.color;
    $('pinfo').textContent = t.name + ', ' + t.trait.toLowerCase() + '. ' + age + ' günlük' + (b.child ? ', uşaq' : '') + (b.alive ? '' : ', öldü');
    let sig = b.id + '|' + w.cap(b) + '|';
    for (const [k, v] of b.inv) sig += k + v + ',';
    sig += Object.keys(b.equip).join();
    if (sig !== this.invSig) {
      this.invSig = sig;
      let h = ''; const cap = w.cap(b); let n = 0;
      for (const [k, v] of b.inv) { h += `<div class="slot" title="${esc(ITEMS[k])}"><img alt="${esc(ITEMS[k])}" src="${AW.iconURL(k)}">${v > 1 ? '<b>' + v + '</b>' : ''}</div>`; n++; }
      for (; n < cap; n++) h += '<div class="slot"></div>';
      $('slots').innerHTML = h;
      const worn = Object.keys(b.equip).map((k) => ITEMS[k]);
      $('worn').textContent = worn.length ? 'Əynində: ' + worn.join(', ') : '';
    }
  }
  entry(j) {
    const d = document.createElement('div'), t = j.tribe >= 0 ? this.sim.tribes[j.tribe] : null;
    d.className = 'entry ' + j.type;
    d.innerHTML = `<time>Gün ${j.day}</time><p>${t ? `<i class="tag" style="--tc:${t.color}" title="${esc(t.name)}"></i>` : ''}${esc(j.text)}</p>`;
    return d;
  }
  journal() {
    const sim = this.sim, J = sim.journal;
    if (this.jv === sim.journalVersion) return;
    const el = $('journal');
    const fresh = this.jv < 0 ? J.length : sim.journalVersion - this.jv;
    this.jv = sim.journalVersion;
    const start = Math.max(0, J.length - Math.min(fresh, J.length));
    const frag = document.createDocumentFragment();
    for (let i = J.length - 1; i >= start; i--) { const j = J[i]; if (this.jf >= 0 && j.tribe !== this.jf && j.tribe !== -1) continue; frag.appendChild(this.entry(j)); }
    el.insertBefore(frag, el.firstChild);
    while (el.childElementCount > 260) el.removeChild(el.lastChild);
  }
  slow() { // ~once a second
    const sim = this.sim; if (!sim) return;
    const w = sim.world;
    this.tribes();
    let seen = 0; const ex = sim.tribes.map((t) => t.lore.explored);
    for (let i = 0; i < w.terr.length; i++) if (ex[0][i] || ex[1][i] || ex[2][i]) seen++;
    $('pct').textContent = Math.round(seen / w.terr.length * 100) + '%';
    if (this.tab === 'race') this.race();
    if (this.tab === 'know') this.know();
    if (this.tab === 'recipes') this.recipes();
  }
  tribes() {
    const sim = this.sim, lead = Math.max(1, ...sim.tribes.map((t) => t.score));
    const sig = sim.tribes.map((t) => [t.score, t.alive, t.kids, t.stage, t.recipes, t.huts, t.houses, t.towns.length, t.deaths, t.extinct].join()).join('|') + (this.sel ? this.sel.tribe : '');
    if (sig === this.tribeSig) return; this.tribeSig = sig;
    $('tribes').innerHTML = sim.tribes.map((t) => {
      const lad = LADDER.map((s, k) => `<i class="${t.reached[k] || k === 0 ? 'on' : ''}" title="${esc(s[0])}"></i>`).join('');
      const nums = t.extinct ? `<span class="bad">Tükəndi, gün ${t.extinctDay}</span>` : `${t.alive} nəfər${t.kids ? ', ' + t.kids + ' uşaq' : ''}, ${t.towns.filter((c) => c.pop).length} məskən. ${t.huts} daxma, ${t.houses} ev, ${t.wells} quyu. ${t.recipes}/${AW.RECIPE_COUNT} ixtira, ${t.deaths} ölüm`;
      return `<button class="tribe${this.sel && this.sel.tribe === t.id ? ' cur' : ''}" data-t="${t.id}" style="--tc:${t.color}">
        <span class="th"><i></i><b>${esc(t.name)}</b><span class="sc">${t.score}</span></span>
        <span class="tr">${esc(t.trait)}. ${esc(LADDER[t.stage][0])}</span>
        <span class="bar"><i style="width:${Math.round(t.score / lead * 100)}%"></i></span>
        <span class="lad">${lad}</span>
        <span class="nums">${nums}</span></button>`;
    }).join('');
  }
  race() {
    const sim = this.sim, T = sim.tribes;
    const sig = sim.history.length + '|' + T.map((t) => t.reached.length + ',' + t.score + ',' + t.alive).join('|');
    if (sig === this.raceSig) return; this.raceSig = sig;
    this.chart();
    // who reached each stage first, in game days
    let h = '<table class="tbl"><thead><tr><th>Pillə</th>' + T.map((t) => `<th style="color:${t.color}">${esc(t.name.split(' ')[0])}</th>`).join('') + '</tr></thead><tbody>';
    for (let k = 1; k < LADDER.length; k++) {
      const ds = T.map((t) => t.reached[k] ? t.reached[k] / DAY : null), best = Math.min(...ds.filter((d) => d !== null));
      h += `<tr><td>${esc(LADDER[k][0])}</td>` + ds.map((d) => `<td class="num${d !== null && d === best ? ' first' : ''}">${d === null ? '—' : 'gün ' + d.toFixed(1)}</td>`).join('') + '</tr>';
    }
    h += '</tbody></table><table class="tbl"><thead><tr><th>Göstərici</th>' + T.map((t) => `<th style="color:${t.color}">${esc(t.name.split(' ')[0])}</th>`).join('') + '</tr></thead><tbody>';
    const W = sim.world.terr.length;
    const rows = [['Xal', (t) => t.score], ['Nəfər', (t) => t.alive], ['Doğulan', (t) => t.born], ['Ölən', (t) => t.deaths], ['İxtira', (t) => t.recipes + '/' + AW.RECIPE_COUNT],
      ['Kəşf', (t) => t.lore.stats.discoveries], ['Sınaq', (t) => t.lore.stats.tries], ['Məskən', (t) => t.towns.filter((c) => c.pop).map((c) => c.name + ' ' + c.pop).join(', ') || '—'], ['Daxma', (t) => t.huts], ['Kərpic ev', (t) => t.houses], ['Quyu', (t) => t.wells], ['Gördüyü ərazi', (t) => Math.round(t.lore.exploredCount / W * 100) + '%']];
    for (const [nm, f] of rows) h += `<tr><td>${nm}</td>` + T.map((t) => `<td class="num">${f(t)}</td>`).join('') + '</tr>';
    h += '</tbody></table><p class="hint">Xal: pillə×10 + ixtira×3 + kəşflər×0.5 + nəfər + məskən×15 + daxma + ev×2 + quyu×3 (məskən başına 2-yə qədər).</p>';
    $('racetbl').innerHTML = h;
  }
  chart() {
    const cv = $('racechart'), sim = this.sim, H0 = sim.history, dpr = Math.min(2, G.devicePixelRatio || 1);
    const Wc = cv.clientWidth, Hc = cv.clientHeight; if (!Wc) return;
    cv.width = Wc * dpr; cv.height = Hc * dpr;
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, Wc, Hc);
    const pts = H0.concat([{ t: sim.world.time, s: sim.tribes.map((t) => t.score) }]);
    const tMax = Math.max(DAY, pts[pts.length - 1].t), sMax = Math.max(10, ...pts.map((p) => Math.max(...p.s)));
    const L = 30, R = 8, Tp = 8, B = 20, pw = Wc - L - R, ph = Hc - Tp - B;
    const X = (t) => L + t / tMax * pw, Y = (s) => Tp + ph - s / sMax * ph;
    g.font = '15px Handjet, sans-serif'; g.fillStyle = '#a79fb8'; g.strokeStyle = 'rgba(167,159,184,.18)'; g.lineWidth = 1;
    const step = Math.max(1, Math.ceil(tMax / DAY / 6));
    g.textAlign = 'center';
    for (let d = 0; d * DAY <= tMax; d += step) { const x = X(d * DAY); g.beginPath(); g.moveTo(x, Tp); g.lineTo(x, Tp + ph); g.stroke(); g.fillText('gün ' + (d + 1), x, Hc - 5); }
    g.textAlign = 'right';
    for (const v of [0, Math.round(sMax / 2), Math.round(sMax)]) { g.fillText(String(v), L - 5, Y(v) + 4); g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(L + pw, Y(v)); g.stroke(); }
    sim.tribes.forEach((t, k) => {
      g.strokeStyle = t.color; g.lineWidth = 2.5; g.beginPath();
      pts.forEach((p, i) => { const x = X(p.t), y = Y(p.s[k]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      g.stroke();
    });
  }
  know() {
    const L = this.sim.tribes[this.lt].lore;
    const sig = this.lt + '|' + L.items.length + '|' + L.acts.size + '|' + L.stats.tries;
    if (sig === this.knowSig) return; this.knowSig = sig;
    let h = '<p class="hint">Qəbilənin öz təcrübəsindən çıxardığı nəticələr. Bir nəfərin öyrəndiyini hamı bilir. Rəqəmlər onların ölçdüyü orta dəyərlərdir.</p>';
    if (!L.items.length && L.targets.length < 2) h += '<p class="hint">Hələ heç nə bilmirlər.</p>';
    if (L.items.length) h += '<div class="sub2">Əşyalar</div>';
    for (let i = L.items.length - 1; i >= 0; i--) {
      const it = L.items[i], parts = [];
      const st = L.acts.get('eat|' + it);
      if (!st) parts.push('dadına baxılmayıb');
      else if (!st.okN) parts.push('yeyilmir');
      else {
        const f = st.d[0] / st.n, hy = st.d[1] / st.n, hp = st.d[4] / st.n;
        if (hp < -4) parts.push(`<span class="bad">zəhərlidir (sağlamlıq ${hp.toFixed(0)})</span>`);
        else {
          if (f > 0.5) parts.push(`<span class="good">toxluq +${f.toFixed(0)}</span>`);
          if (hy > 0.5) parts.push(`<span class="good">su +${hy.toFixed(0)}</span>`);
          if (hp < -0.4) parts.push(`<span class="bad">bəzən xəstələndirir</span>`);
          if (hp > 0.4) parts.push(`<span class="good">sağlamlıq +${hp.toFixed(0)}</span>`);
        }
      }
      if (L.useful.has(it)) parts.push('<span class="tool">faydalı alət</span>');
      if (L.wearable.has(it)) parts.push('<span class="tool">geyilir</span>');
      for (const [obj, maker] of L.creates) if (maker === it) parts.push('<span class="tool">qurulur: ' + esc(nameOf(obj)) + '</span>');
      const rc = L.recipeFor.get(it);
      if (rc) parts.push(esc(nameOf(rc[0]) + ' + ' + nameOf(rc[1])));
      const src = L.sources.get(it);
      if (src) { const names = []; for (const ak of src) { const s = L.acts.get(ak); names.push(nameOf(s.key) + (s.tool !== 'hand' ? ' (' + nameOf(s.tool) + ')' : '')); if (names.length >= 3) break; } parts.push('mənbə: ' + esc(names.join(', '))); }
      h += `<div class="fact"><img alt="" src="${AW.iconURL(it)}"><div><div class="n">${esc(nameOf(it))}</div><div class="d">${parts.join('; ')}</div></div></div>`;
    }
    h += '<div class="sub2">Dünya</div>';
    const by = new Map();
    for (const st of L.acts.values()) {
      if (st.type !== 'apply' || !st.okN) continue;
      let a = by.get(st.key); if (!a) { a = []; by.set(st.key, a); }
      const tool = st.tool === 'hand' ? 'əl' : nameOf(st.tool);
      const ys = Object.keys(st.y).map((k) => nameOf(k));
      let t = '';
      if (ys.length) t = `${esc(tool)} → ${esc(ys.join(', '))} (${Math.round(st.okN / st.n * 100)}%)`;
      else if (st.d[1] / st.n > 1) t = `<span class="good">${esc(tool)}: su +${(st.d[1] / st.n).toFixed(0)}</span>`;
      else if (st.d[4] / st.n < -0.5 || st.d[1] / st.n < -1) t = `<span class="bad">${esc(tool)}: zərər verir</span>`;
      else t = `${esc(tool)}: nəsə dəyişir`;
      a.push(t);
    }
    for (const key of L.targets) {
      const a = by.get(key), dg = L.danger.get(key);
      if (!a && !dg) continue;
      const parts = (a || []).slice(0, 4);
      if (dg) parts.unshift('<span class="bad">təhlükəlidir</span>');
      h += `<div class="fact"><img alt="" src="${AW.iconURL(key)}"><div><div class="n">${esc(nameOf(key))}</div><div class="d">${parts.join('; ')}</div></div></div>`;
    }
    $('know').innerHTML = h;
  }
  recipes() {
    const L = this.sim.tribes[this.lt].lore;
    const sig = this.lt + '|' + L.recipes.size + '|' + L.recipeFor.size;
    if (sig === this.recSig) return; this.recSig = sig;
    let found = 0; const rows = [];
    for (const [pk, out] of L.recipes) { if (!out) continue; found++; const [a, c] = pk.split('+'); rows.push([a, c, out]); }
    let h = `<p class="hint">Dünyada ${AW.RECIPE_COUNT} gizli birləşmə var. Bu qəbilə ${L.recipes.size} cütü sınayıb, ${found} dənəsini tapıb. Heç kim onlara resept deməyib.</p>`;
    if (!found) h += '<p class="hint">Hələ heç nə ixtira etməyiblər.</p>';
    for (let i = rows.length - 1; i >= 0; i--) {
      const [a, c, out] = rows[i];
      h += `<div class="recipe"><img alt="" src="${AW.iconURL(a)}"><span>${esc(nameOf(a))}</span><span class="op">+</span><img alt="" src="${AW.iconURL(c)}"><span>${esc(nameOf(c))}</span><span class="op">=</span><img alt="" src="${AW.iconURL(out)}"><span class="out">${esc(nameOf(out))}</span></div>`;
    }
    $('recipes').innerHTML = h;
  }
}
AW.UI = UI;
})(window);
