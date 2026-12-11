# ai-world — project map

Working index for this project. Line numbers are as of 2026-12-10 (tribes version) and drift after edits: grep the symbol name, then use the line as a hint.

## 1. What it is

- 2D pixel-art world with biomes. Three tribes of robots live in it and learn everything from zero. Each tribe starts with 8-10 adults at its own site, has children over time, and settles (huts at camp).
- Tribes differ in one trait each, same for all members:
  - Qaya qəbiləsi = strong (`strong`),
  - Bayquş qəbiləsi = smart (`smart`),
  - Ceyran qəbiləsi = fast (`fast`).
- The question the page answers: which tribe develops further in the same time. It shows a score, a race chart and the day each tribe reached each stage.
- Minds are self-contained learners, not LLMs. They never read the world's rule tables, including the bodily `TRAITS`. They only act and see results.
- Knowledge is per tribe (`Lore`): what one member learns, all members know. Short-lived notes (unreachable tiles, frustration) are per person (`Mind`).
- The user watches, can pick a person to follow, and has god mode (gifts, obstacles).
- The world is saved in localStorage and continues after a reload.
- UI language: Azerbaijani. Font: Handjet (Pixelify Sans has no ə/Ə).
- Plain canvas 2D, classic `<script>` tags, no build step, global namespace `AW`.

## 2. File tree

```
ai-world/
  index.html        260 lines  CSS + DOM + script tags (load order matters)
  PROJECT_MAP.md    this file
  js/
    world.js        904  world, terrain gen, 3 home sites, hidden rule tables, TRAITS, verbs, bodies ticking, god powers
    agent.js        907  WITS, class Lore (tribe knowledge), class Mind (perception, learning, planning, decision, execution)
    sim.js          170  TRIBE_DEFS, LADDER, class Sim: tribes, people, births, deaths, score, history, journal, relink()
    save.js          81  AW.Save.pack / unpack: generic reference-keeping serializer
    render.js       430  sprites (procedural, tinted per tribe), Renderer: terrain, objects, all people, camp flags, fog, night, minimap
    ui.js           241  class UI: tribe cards, selected person, journal (tribe filter), Yarış (race), Bilik, İxtiralar
    main.js         251  boot + save loop, main loop, selection, camera, god panel, pointer
  test/
    headless.js      20  node fast-forward: per-tribe summary and stage-reach days
    godfuzz.js       22  node fuzz: random god powers + save/load every 20k ticks; checks NaN / bad ents / perf
```

- Outside the folder: `../.claude/launch.json` (Desktop\.claude) has config `ai-world`: python http.server, port 5231, dir ai-world.
- Backup of the single-creature version: `Desktop/ai-world-backup-v1/`.
- Script load order: world → agent → sim → save → render → ui → main. Node tests load world, agent, sim (+ save).

## 3. Architecture and data flow

```
main.js frame()  --TPS 10 x speed-->  sim.step(n)
                                        per tick: every live Mind.tick()  perceive -> think -> execute (world verbs)
                                                  world.tick(bodies)     time, regrow, fires, tickBody each, tickEnts
                                                  sim.life()             grow-up, deaths, counts, births, score, history
main.js frame() -> R.draw(frac)   all bodies, flags, fog = union of tribes' explored
                -> ui.fast() ~8/s (selected person, clock, journal), ui.slow() ~1/s (tribe cards, active tab)
save: every 10 s + visibilitychange(hidden) + pagehide -> localStorage[AW.Save.KEY]; boot loads it before #seed-N
god panel -> act() -> world.god(kind, x, y) -> sim.log('god', ...)
```

Hard boundary: a Mind may call only world verbs and read what it perceives. It must not read:
- RULES / EAT / COMBINE / PLACE / WEAR,
- TERR fields like walk/water,
- TRAITS,
- gift contents.

God powers change only the world.

Determinism: seeded `rng` (state in `f.s`, saved) and `hash2`. Same seed and no god actions give the same run. A save/load gives the same run except per-person scratch (`novel`, bans) that is reset.

## 4. world.js index

| line | symbol | notes |
|---|---|---|
| ~9 | `rng(seed)` | mulberry32, state on `f.s`; `AW.rng` |
| 245 | `GROW = DAY*3` | child -> adult |
| 248 | `TRAITS` | hidden body multipliers. strong: hit 1.5, taken 0.55, carry +5, more +1, hunger 1.3. smart: taken 1.1. fast: move -1, hit 1.3 on rabbit/fish, hunger 1.05, thirst 1.2, tire 1.15 |
| 253 | `MORE` | items the strong get +1 of with tools |
| 260 | `class World(seed, W=200, H=144)` | + `owner` Map(struct idx -> tribe), `bodies`, `sites` |
| 287 | `generate()` | biomes; 3 sites (~361): grass/forest, lake ≤6, forest ≤8, no tundra ≤16 / desert ≤10, farthest-point |
| 393 | `animalSpots()` | rabbitLand / fishWater (derived, not saved) |
| 487 | `makeBody(x,y,tribe,trait,name,ageTicks)` | `{id,name,tribe,trait,...,born,child,life,lastBirth}` |
| 497-500 | `tr cap occupied freeNear` | child cap 5 |
| 553 | `setObj` | keeps `owner` |
| 483 | `tempAt(x,y)` | 5×5 scan: FIRE +26, FURNACE_LIT +15, HUT +13 (d≤1), HOUSE +18 (d≤1) / +4 (d=2) |
| 498 | `structNear` | HOUSE > HUT > FIRE > open (sleep context) |
| 561 | `canEnter(b,x,y)` | objects with `low: true` (bushes, grass, stones, wheat…) are walkable; others block |
| 664 | `place(b,item)` | 3×3 spot; skips occupied; a struct needs `structAround` free (tall: no struct next to it; small: no tall next to it); sets owner |
| ~630 | `apply` | rule `to` sets `res.created = 'o:X'` (the agent learns `kindle` from it) |
| 932 | `AW.TUNE` | balance knobs `{urg: 0, beds: 12}`: home urgency mode, base beds per town |
| 673 | `god(kind,x,y)` | tile powers incl. heal/steal (r2), bloom (r16), wolves; instant cold/heat/night/day |
| 769 | `tick(bodies)` | |
| 798 | `tickBody(b)` | trait decay; child next to an adult of its tribe feels +12°; old age past `life` |
| 825 | `die(b)` | no respawn |
| 830 | `tickEnts(bodies)` | nearest body; wolves ≤2 per tribe group |
| 890+ | exports | `World TERR T OBJ O ENT ITEMS DAY NEED_NAMES GROW TRAITS_KEYS pairKey clamp RECIPE_COUNT nameOf` |

Recipes (COMBINE): the 16 old ones + grain+grain=flour, brick+wall=housekit, stone+wall=wellkit.
Farming chain: WILDWHEAT (grass) → grain → plant (SAPLING → WHEAT) → harvest; flour → bread at FIRE or FURNACE_LIT. FURNACE_LIT + clay → brick ×2.
New objects: WILDWHEAT, WHEAT (low), HOUSE (tall struct), WELL (struct, water). New items: grain, flour, bread, brick, housekit, wellkit.

## 5. agent.js index

| line | symbol | notes |
|---|---|---|
| 17 | `WITS` | cognitive: smart view+2, cur 1.5, craft 3, pairs 120, depth 7, think every 24; others view 0, cur 1, craft 5, pairs 50, depth 5, every 36 |
| 31 | `SHARED` | Lore fields that each Mind links to (`link()` 86) |
| 34 | `class Lore(W,H)` | tribe knowledge; mem grid in 12x12 cells; `rebuild()` 62 (mem, byKey, good after load); `indexAct` 66 |
| 72 | `class Mind(sim,b,L,camp)` | per-person: bad, badF, frust, banned, myTries, step, busy, thought, goalId, novel, frontier |
| 104 | `perceive(force)` | full scan when moved or every 16 ticks |
| 34 | Lore extras | `opass` Int8Array(64) learned object passability; `grows` (things seen to grow), `plants` Map(tile→item) shared sprout watch; `kindle` Map('o:X'→[tool,'o:Y']) |
| 196 | `learnApply` | records `kindle` when an apply turns one object into another |
| 290 | `bestSleep()` | best measured sleep place |
| 296 | `bestHome()` | best ROOF (tall) the tribe can build (`creates`), ≥3 samples, better than open×1.2. Drives home building |
| ~296 | `sawGrown(i)` | a planted tile became something → `L.grows`; called by the 48-tick watch and when someone harvests a sown tile |
| ~305 | `astar` | 8-way, diagonal corner-cutting allowed (same as `world.tryMove`; forbidding it trapped people) |
| 397 | `target(key)` | near memory, or place-maker (`creates`), or relight via `kindle` (e.g. cold furnace + log) |
| 416 | `obtain(item)` | backward chaining over sources + recipes |
| 487 | `think()` | 1 danger, 2 eat/drink, 3 direct acts, 4 sleep 551 (roofed people sleep where they are; no walking off to a far bed from camp), 5 warmth, 6 curiosity, 7 tools, home 677 (roofs until camp beds ≥ pop+2), gardening 695, 8 explore |
| 731 | `pickFrontier()` | children stay ≤10 from camp |
| 759 | `tick()` | crowd >90: think every `every*(0.6+crowd/220)`, full perceive every 32 ticks |
| 802 | `execute()` | failed `place` → steps 2-4 tiles aside |

## 6. sim.js

- `TRIBE_DEFS` (7): name, key, trait, color, body.
- `NAMES`, `TOWN_NAMES`, `LADDER` (18 stages, line 21; test `(L, t)`): … Mis dövrü, Əkinçi, Çörəkçi, Kənd (town ≥20, roofs ≥4), Bənna (HOUSE), Qəsəbə (≥32, houses ≥3, well), Yeni məskən (2 towns), Şəhər (≥50, houses ≥6, well), Dövlət (≥3 towns, ≥90 alive, a city).
- `MAX_TRIBE 120`, `MAX_ALL 330` (line 41). Beds per town: `AW.TUNE.beds` + hut×3 + house×6.
- `class Sim(seed)`: `tribes[]`, `bodies[]`, `minds[]`, `journal` (cap 700), `history` (every 600 ticks, `{t, s:[scores]}`).
- Tribe fields: `towns[]` (`{id,name,x,y,founded,pop,kids,beds,huts,houses,wells}`), `camp = towns[0]`, lastColony, lore, alive, kids, born, deaths, stage, huts, houses, wells, recipes, score, extinct, extinctDay, `reached[k]`. Each body has `b.town`.
- Methods:
  - `life()` 114: count every 60, births every 300, score at %300==150, colony at %1200==600.
  - `births(t)` 141: needs a free bed in the parent's town and no starvation death there in the last 1.5 days (`c.hungry`, set in `life()`); 2.5-day gap, food/water ≥50, health ≥60, partner ≤3; chance HOUSE .35 / HUT .3 / else .1; ≤2 per call.
  - `colony(t)` 164: a town with ≥28 sends 30% (8-30) adults + some kids to `findSite(t, from, relax)` 184, tried with relax 0..3 (strict: lake ≤6, forest ≤8, no tundra ≤10 / desert ≤6, 24-80 from mother, ≥22 from any town; each relax step loosens by 3), same land via `landOf`.
  - `score()` 215: assigns roofs/wells to nearest town ≤13, beds, stages, score = disc×0.5 + rec×3 + stage×10 + alive + towns×15 + huts + houses×2 + min(wells,2 per town)×3.
  - `relink()` 247: rebuilds derived state after load.

## 7. save.js

- `pack(sim)` gives a JSON string `{v, root, objs}`. Every object gets an id, so shared refs stay shared.
- Encodings: Map `$m`, Set `$s`, Array `$a`, class instance `$o` (must be on `AW`), typed array `$t` base64, rng function `{$g: state}`.
- Floats are rounded to 3 decimals.
- `SKIP` lists per class the fields not saved:
  - Mind: shared Lore refs, caches, `bad`/`badF`/`frust`/`banned`/`keep`;
  - World: fx, fires, animal lists;
  - Lore: mem, byKey, good, claims.
- `Lore.rebuild()` fills fields an older save lacks (`kindle`, `plants`, `grows`, `opass`). Add new Lore fields there too.
- `unpack(str)` rebuilds instances with `Object.create(AW[cls].prototype)`, then runs `sim.relink()`.
- `VERSION 4`, `KEY 'aiworld.save.v4'`. Bump VERSION when the saved shape changes: old saves are then dropped.
- Size: about 2.0-2.5 M chars (2.47 M at the 330-person cap). Pack and unpack take about 20-50 ms each.

## 8. render.js

- `TRIBE_SPR` (after `AGENT`): per tribe tinted plain/fur sets and a camp `flag`.
- `shade(hex,k)`.
- `Renderer`:
  - `sel` is the selected body.
  - `seen(i)` is true if any tribe has explored tile i.
  - `setSim` reveals the union of all tribes' explored tiles and centres on camp 0.
  - `agentPos(b, frac)`.
- `draw()`:
  - all bodies in view, row-sorted;
  - a flag over every inhabited town;
  - a night light hole per body;
  - children scaled 0.68;
  - an arrow above the selected person.
- `drawMini`: one square per inhabited town (bigger at 20 / 50 people) and body dots in tribe colour.
- Sprites for WILDWHEAT, WHEAT, HOUSE, WELL and items grain, flour, bread, brick, housekit, wellkit.
- `AW.agentPortrait(tribe)`.

## 9. ui.js

- `UI`:
  - `setSim` builds the chips (journal filter, Bilik/İxtiralar tribe picker).
  - `select(b)`.
  - `fast()`: the selected person's needs, thought, inventory, age.
  - `journal()`: a filter by tribe, `jf`.
  - `tribes()`: cards with score bar, ladder pips, people, towns, huts, houses, wells. A click goes to `ui.onTribe`.
  - `race()`: draws `chart()` from `sim.history`, then the stage-reach table (first reach in amber) and the stats table.
  - `know()` / `recipes()`: for tribe `lt`.
- Tabs: journal, race (Yarış), know, recipes, god. Panes have ids `p-<tab>`.

## 10. main.js

- Saving:
  - `saveNow()` writes and shows "Saxlanıb HH:MM", or "Yaddaş yoxdur" / "Saxlanmadı".
  - `loadSaved(hot)` accepts `claude.hot` data or localStorage. A broken save is removed.
- Boot:
  - `use(sim)` sets the world; `start(seed)` makes a new world and saves it.
  - `pick(b, tribe)` chooses whom to follow; a dead person is replaced by a kinsman.
- Loop: `frame()` wraps `tick()` in try/catch: an error pauses the world and shows it in `#saved` instead of freezing silently. `tick()` keeps a 14 ms budget.
- Script tags in index.html carry `?v=N`: bump N on every publish so browsers drop cached old JS (an old cached agent.js once froze a user's game).
- God panel: `POWERS`, `setTool`, `act(kind,x,y)`.
- Mouse:
  - a click on a person selects them;
  - a drag pans the map;
  - with a power selected, a click acts on the world.
- `newWorld()` needs two clicks within 3.5 s ("Köhnə silinsin?"), because it overwrites the save.
- Keys: Space pause, F follow, 1-4 speed, +/- zoom, Esc releases the power.
- Console: `sim`, `AWgod(kind,x,y)`.

## 11. index.html DOM

- `#bar`: title, clock, speeds, `#follow`, `#fog`, zoom, mobile `#tl` "Qəbilələr" / `#tr`, `#seed`, `#newworld`, `#saved`.
- `#left`: `#tribes` (cards), person box (`#portrait #pname #pinfo #needs #slots #worn`).
- `#right`: tabs and panes:
  - `#p-journal` (`#jchips`, `#journal`);
  - `#p-race` (`#racechart`, `#racetbl`);
  - `#p-know` (`#kchips`, `#know`);
  - `#p-recipes` (`#rchips`, `#recipes`);
  - `#p-god` (`#god`).
- Also in `#right`: `#mini`, `#pct`.
- `#voice` (left border in tribe colour), `#godhint`, `#tip`.
- `<meta name="claude:search">` describes three tribes. Keep it true.

## 12. How to change common things

- Tribe trait strength:
  - body: `TRAITS` (world 248);
  - mind: `WITS` (agent 17);
  - colours/names: `TRIBE_DEFS` (sim 7).
- Population and births: `MAX_TRIBE`/`MAX_ALL`, `AW.TUNE.beds`, `births()` (sim). Growing up: `GROW` (world 245). Lifespan: `makeBody` `life`.
- Score formula: `score()` (sim 133), and the hint text in `ui.race()`.
- New ladder stage: `LADDER` (sim 17); `reached` grows automatically.
- Adding a saved field is automatic. A derived or cache field must go in `SKIP` (save.js) and be rebuilt in `relink()`/`Lore.rebuild()`.
- Recipes, objects, foods, terrain, god powers: same places as before (world RULES/EAT/COMBINE, render sprites, main `POWERS`).

## 13. Run and test

- Local preview: `preview_start {name: "ai-world"}` opens http://localhost:5231. A same-hash navigate does not reload, so add `?v=N`.
- `node test/headless.js [seed] [ticks] [chunk] [--journal]`.
  - Baseline at 30k ticks: all tribes 12-14 people, 14-16/16 recipes.
  - Smart usually reaches Mis dövrü first.
  - Speed is ~300-800 ms per 1000 ticks with ~40 people.
- `node test/godfuzz.js [seed] [ticks]`: no NaN, and the last line has `fish on land: 0 rabbits in water: 0`.
- Multi-seed balance: `node test/sum.js seed ticks urg beds` (env `JSDIR` = another js folder, e.g. a snapshot) prints one JSON line (deaths by cause per tribe, stage, towns, houses); `node test/agg.js < results.txt` summarizes. Judge balance changes on 6-8 seeds, one change at a time.
- Perf at ~300 people: ~4.5-5.5 ms per tick (node and browser), so 16×/64× run at about 15×. Line numbers in sections 4-5 are approximate; grep the symbol.
- Removing the localStorage key and then reloading does not give a new world, because pagehide saves again. Use the "Yeni dünya" button.

## 14. Artifact

- Slug `98486a13-33dc-4454-9ec3-5f23d785d417`, url https://claude.ai/artifact/KofTz7rTjrE4TDvUSXC1WE, read `owner`. Last version `1796975764-1326` (freeze fix).
- Republish with `publish_files` (slug + base_version):
  - send `index.html` + `js/*.js`, including `js/save.js`;
  - do not upload test/ or this file.

## 15. History (gedişat)

1. World, single agent from zero, renderer, Azerbaijani UI, behaviour fixes, terrain crossing learning, published.
2. God mode: gifts, chests, obstacles, weather, terraform, godfuzz.
3. Tribes:
   - 3 tribes × 8-10, with traits, children and old age;
   - tribe-shared Lore with claims;
   - camps and huts; score, race chart, stage-reach table;
   - save/load in localStorage;
   - perf work: weighted A*, perceive throttle, mem cells, byKey, think rhythm;
   - fair sites (no tundra/desert nearby), child warmth, no homes built far from camp.
4. Growth to state:
   - walkable low objects + learned passability (people were walled in by bushes → starvation);
   - farming (wild wheat, fields, flour, bread), shared sprout watch;
   - beds/towns/colonies, 18-stage ladder up to Dövlət, MAX 120 per tribe;
   - fixes: sleep ping-pong camp↔far bed, place-fail loop (step aside), home = best buildable roof, relighting furnaces (`kindle`) so bricks/houses happen, A* corner rule (trapped people starved), relaxed colony sites, replanting tries, birth brake after starvation.
   - 8 seeds × 150k ticks (62 days): 0/24 extinct, median ~119 people, most tribes reach Şəhər or Dövlət.

## 16. Known gaps

- God actions make runs non-deterministic.
- Persistence inside the claude.ai artifact frame depends on that frame allowing localStorage. Check `#saved`.
- The sim pauses when the tab is hidden; the browser throttles it.
