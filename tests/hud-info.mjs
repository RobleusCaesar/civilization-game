/* HUD-INFO CONTRACT — the top bar's numbers tell the truth and explain
   themselves, and a hand that runs out of work says so.

   Four faults, measured on build 126/127 by the sprint's Gate 1 audit:
     1. THE FOOD RATE WAS ONLY THE UPKEEP (PX-19). Beside the larder the HUD
        printed "−N/d" — what the village EATS, in an element named rFoodNet —
        so in ordinary early play the larder rose while the bar said it was
        falling: the sign agreed with the real day 0 times in 60.
     2. THE NUMBERS EXPLAINED NOTHING (PX-18). Not one of the seven chips (the
        four goods, the food rate, the tribe, the day) answered a tap or a
        click, none carried a name, and at 320–390 px a five-figure larder and
        its rate spilled out of the food chip.
     3. A SPENT TILE WAS SILENT (PX-08). When the tile a villager gathers runs
        out the hand stands idle, and the line that said so was logged with no
        level — written to the chronicle, shown nowhere: 0 of 4–5 exhaustions
        a world reached the screen.
     4. THREE FALSE LINES (PX-56): the Guide said hungry villagers down tools
        (soldiers desert; villagers never do), Settings said the music is no
        recording (it is four recorded tunes), and a war party of axemen was
        "3 Axemans".

   And on build 153 the operator asked for a cleaner bar (build 154): "move
   the population stat to the same row as the other resources… remove the
   food icon that tells you how much food is being consumed. But show it if
   clicked by a player in the existing note… Remove excess empty space on
   that row and try to balance out population stat and all resources…
   higher numbers… decimals and 'k'"; then "we still have to show the food
   stat, we just hide the addition of the food being consumed".

   The rules this pins:
     - The food rate is the NET: what the town is set to bring in a day
       (UI.incomePerDay — every hand sent to gather or fish at the rate
       Units.workReport gives it at work, every finished work by the
       expression Bld.dailyProduction pays) less Units.foodUpkeep('P').
       Since build 154 it rides the food chip's NOTE ("Food 1,401: +35 a
       day…", U+2212 for a fall), never the bar; the bar's number turns red
       when the store will run dry within UI.LOW_DAYS at the smoothed rate
       (smoothed over about half a game day, so a step between two tiles
       never flips it), and in a famine as before — a falling larder with
       weeks in it stays plain — and the note says when it runs out. Judged
       against the REAL larder, day by day.
     - ONE ROW: the four goods and the people are five chips on the first
       row, of one width while they fit (a longer number takes its room, the
       rest share), never spilling at 320, 360 or 390 with the widest numbers
       the game prints; a number past 9,999 shortens DOWN to 12.4k / 123k /
       1.2M (UI.fmtRes) and the note says it exactly (UI.fmtFull).
     - That sum walks the units once and builds the homestead map once, and
       gives exactly what the helpers give asked one by one (PERF-01).
     - A tap or a click on any chip answers with a note in the rules' own
       numbers; the chips and the ⏸ / ☰ buttons carry a title and a name; no
       two of the top bar's tap targets overlap, the saved armies' banners on
       its second row included.
     - The first spent tile of a world (and the first fished-out shoal) is a
       NOTE on the screen naming what ran out; after it, at most one such
       note every five game days. Every line still goes to the chronicle.
     - The Guide, Settings and the war-party title say what is true.

   Run this after touching UI.refresh's food cue, UI.incomePerDay /
   handRate / chipNote / idleNote / fmtRes / fmtFull / foodLow, the #topbar
   chips' markup or CSS, the
   spent-tile lines in Units.update, or the Guide / Settings copy.

     node tests/hud-info.mjs      # exits non-zero on any regression        */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const res = {}, fails = [];
const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
const __r1 = v => Math.round(v * 10) / 10;
// a note's daily total, read in node (the page has its own, __h.total)
const __h_total = s => { const m = /^(?:\w+ [\d,]+: )?([+−±])([\d.]+)(?: food)? a day/.exec(s || ''); return m ? (m[1] === '−' ? -1 : m[1] === '±' ? 0 : 1) * +m[2] : NaN; };

/* ---- 0. the source: the Guide's famine rule (the copy is markup) ---- */
{
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const a = html.indexOf('<h3>Feed the tribe</h3>'), b = a >= 0 ? html.indexOf('</section>', a) : -1;
  const page = a >= 0 && b > a ? html.slice(a, b).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ') : '';
  ck('theGuideTellsTheFamineTruth', !!page && !/down tools/i.test(page) && /soldiers desert/i.test(page) && /villagers keep working/i.test(page),
    page ? `"${page.slice(0, 160).trim()}…"` : 'no Feed the tribe page');
}

const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
// a returning device: the card announcement and the two-roads modal already seen
await p.addInitScript(() => { try { localStorage.setItem('neo-cards-intro', '1'); localStorage.setItem('neo-victory-seen', '1'); } catch (e) {} });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errs.push('console: ' + m.text()); });
await p.goto('file://' + join(root, 'index.html'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 60000 });
await p.waitForTimeout(500);

// helpers installed once in the page
await p.evaluate(() => {
  const TL = () => CFG.TILE;
  window.__h = {
    // the seeded clocks a sim that drives Units/Combat directly needs (CLAUDE.md's three lines)
    seed(n) { let a = n >>> 0; Math.random = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; Combat.scanT = 0; Units.herdClock = 0; },
    fresh(seed, mode) {
      CFG.W = CFG.H = CFG.SIZES.medium;
      G.newGame(seed, mode || 'calm', 'medium'); Screens._demo = false; Screens.show('playing'); S.paused = true;
      UI.deselect(); if (UI.exitPlacement) UI.exitPlacement();
      __h.clear();
      return Bld.tcOf('P');
    },
    clear() { document.getElementById('toasts').innerHTML = ''; UI._toastAt = {}; },
    // SEEN, by visibility: displayed, sized, and the topmost thing at its own
    // centre (the toast column takes no pointer events, so the probe lends it some)
    seen(el) {
      if (!el || !el.isConnected) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.style.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      const box = document.getElementById('toasts');
      const pe = box.style.pointerEvents;
      box.style.pointerEvents = 'auto'; el.style.pointerEvents = 'auto';
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      box.style.pointerEvents = pe; el.style.pointerEvents = '';
      return !!hit && (hit === el || el.contains(hit));
    },
    shown(re) { return [...document.querySelectorAll('#toasts .toast')].filter(n => re.test(n.textContent) && __h.seen(n)); },
    vills() { return S.units.filter(u => u.owner === 'P' && Units.isVillager(u)); },
    near(terr, from, taken) {
      let best = null, bd = 1e9;
      for (let y = 1; y < CFG.H - 1; y++) for (let x = 1; x < CFG.W - 1; x++) {
        const i = y * CFG.W + x;
        if (S.map.terrain[i] !== terr || (taken && taken.has(i)) || !(S.map.resAmount[i] > 1)) continue;
        const d = (x - from.x) ** 2 + (y - from.y) ** 2;
        if (d < bd) { bd = d; best = { x, y, i }; }
      }
      if (best && taken) taken.add(best.i);
      return best;
    },
    // a hand put to work and STOOD at its spot (so the panel's own work line pays it)
    workAt(u, t) {
      if (!Units.assignGather(u, t.x, t.y)) return false;
      u.x = u.task.stx; u.y = u.task.sty; u.path = null;
      return true;
    },
    // a free 1×1 spot (and its east neighbour, for a broadside pair) near the hall
    freePair(tc) {
      for (let r = 3; r < 16; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tc.x + dx, y = tc.y + dy;
        if ([0, 1].every(k => MapGen.onBoard(x + k, y) && Bld.tileFree(x + k, y) && Path.passable(x + k, y, 'P'))) return { x, y };
      }
      return null;
    },
    // a finished work with its own hands on it (Bld.place free+instant validates nothing)
    station(key, x, y, hands) {
      const bb = Bld.place('P', key, x, y, { free: true, instant: true }); Bld._block = null;
      for (let k = 0; k < hands; k++) {
        const v = Units.spawn('villager', 'P', x, y);
        v.x = x + 0.5; v.y = y + 0.5; v.task = { type: 'work', id: bb.id }; v.path = null;
      }
      return bb;
    },
    // the water a boat can work: a stocked tile, anywhere (the rate asks no road)
    water() {
      for (let i = 0; i < S.map.terrain.length; i++)
        if (S.map.terrain[i] === T.WATER && S.map.resAmount[i] > 5 && MapGen.onBoard(i % CFG.W, (i / CFG.W) | 0)) return { x: i % CFG.W, y: (i / CFG.W) | 0 };
      return null;
    },
    // what Bld.dailyProduction would pay the player at the turn of the day — measured, then given back
    lump() {
      const r0 = Object.assign({}, S.res);
      Bld.dailyProduction('P');
      const out = {};
      for (const k of ['food', 'wood', 'stone', 'gold']) out[k] = S.res[k] - r0[k];
      S.res = r0;
      return out;
    },
    // the hands' rates, straight off the panel's work line
    handSum(res, boats) {
      let n = 0;
      for (const u of S.units) {
        if (u.owner !== 'P' || !u.task || !['gather', 'fish', 'shorefish'].includes(u.task.type)) continue;
        if (!!boats === Units.isVillager(u)) continue;
        const w = Units.workReport(u);
        if (w && w.rate && w.rate.res === res) n += w.rate.n;
      }
      return n;
    },
    r1: v => Math.round(v * 10) / 10,
    // "label 12.5" pairs out of a note's list
    parts(s) {
      const m = /Coming in: (.*?)\.(?: |$)/.exec(s);
      const out = {};
      if (!m) return out;
      for (const bit of m[1].split(/, | and (?=[a-z ]+ \d)/)) {
        const q = /^(.*?) ([\d.]+)$/.exec(bit.trim());
        if (q) out[q[1]] = +q[2];
      }
      return out;
    },
    // the note's daily total ("Stone 76: nothing comes in" is an income of 0)
    total(s) { const m = /^(?:\w+ [\d,]+: )?([+−±])([\d.]+)(?: food)? a day/.exec(s); return m ? (m[1] === '−' ? -1 : m[1] === '±' ? 0 : 1) * +m[2] : /^\w+ [\d,]+: nothing comes in/.test(s) ? 0 : NaN; },
    // the bar as the player sees it (build 154): the food number, its red,
    // and whether any rate is still printed anywhere in the top bar
    bar() {
      const el = document.getElementById('rFood');
      const txt = document.getElementById('topbar').textContent;
      return { num: el.textContent, low: el.classList.contains('low'), net: UI.chipNote('food') || '',
        rate: !!document.getElementById('rFoodNet') || /\/d\b|a day/.test(txt) };
    },
    // the SMOOTHED net the red rides on, as the food chip's accessible name says it
    smoothed() {
      const a = document.querySelector('#topbar [data-chip="food"]').getAttribute('aria-label') || '';
      const m = /, ([+−±])(\d+) a day$/.exec(a);
      return { t: a.replace(/^Food [^,]*, /, ''), n: m ? (m[1] === '−' ? -1 : m[1] === '+' ? 1 : 0) * +m[2] : NaN };
    },
  };
});

/* ---- 1. THE FOOD RATE IS THE NET (PX-19), on a constructed town ---- */
const town = await p.evaluate(() => {
  const out = {};
  const tc = __h.fresh('hud-town', 'moderate');
  G.freeVis = true; G.updateVisibility();
  while (__h.vills().length < 5) Units.spawn('villager', 'P', tc.x + 2, tc.y + 2);
  const taken = new Set(), v = __h.vills();
  // two on food, two on wood, one on stone — each STOOD at work
  const plan = [T.FERTILE, T.FERTILE, T.FOREST, T.FOREST, T.HILLS];
  out.hands = plan.map((terr, k) => { const t = __h.near(terr, tc, taken); return !!t && __h.workAt(v[k], t); });
  // a farm bonded to the house broadside-on (the homestead), worked by two
  const fp = __h.freePair(tc);
  const farm = __h.station('farm', fp.x, fp.y, 2);
  Bld.place('P', 'house', fp.x + 1, fp.y, { free: true, instant: true }); Bld._block = null;
  out.bonded = Bld.homesteadMult(farm) > 1;
  // a lumber camp, a quarry and a gold mine, one hand each
  for (const key of ['lumber', 'quarry', 'mine']) { const q = __h.freePair(tc); __h.station(key, q.x, q.y, 1); }
  // a fishing boat at its nets
  const w = __h.water();
  if (w) { const bt = Units.spawn('fishboat', 'P', w.x, w.y); bt.x = w.x + 0.5; bt.y = w.y + 0.5; bt.task = { type: 'fish', x: w.x, y: w.y }; bt.path = null; }
  out.boat = !!w;
  // the town stands like this for days: the smoothed rate has settled
  UI.refreshT = 0; UI.refresh(0.25);
  S.day += 10;
  UI.refreshT = 0; UI.refresh(0.25);
  const L = __h.lump(), eat = Units.foodUpkeep('P');
  const handsF = __h.handSum('food'), boatsF = __h.handSum('food', true);
  out.exact = handsF + boatsF + L.food - eat;
  out.expect = Math.round(out.exact);
  out.parts = { hands: __h.r1(handsF), boats: __h.r1(boatsF), works: __h.r1(L.food), eat };
  out.bar = __h.bar();
  out.barNum = UI.fmtRes(S.res.food);
  // the notes, read through the chips' own door
  const note = k => (UI.chipNote ? UI.chipNote(k) : '') || '';
  out.notes = { food: note('food'), wood: note('wood'), stone: note('stone'), gold: note('gold'), pop: note('pop'), day: note('day') };
  const P = __h.parts;
  const nf = P(out.notes.food), nw = P(out.notes.wood), ns = P(out.notes.stone), ng = P(out.notes.gold);
  const sum = o => Object.values(o).reduce((a, c) => a + c, 0);
  const eatM = /Eaten: ([\d.]+)\./.exec(out.notes.food);
  const pop = /Population (\d+) of (\d+)/.exec(out.notes.pop);
  const day = /Day (\d+)\. A day lasts ([\d.]+) seconds/.exec(out.notes.day);
  const tcb = Bld.tcOf('P');
  const hallGold = Bld.lv(tcb).out.gold * G.modeCfg().output;
  out.checks = {
    foodStored: out.notes.food.startsWith('Food ' + (UI.fmtFull ? UI.fmtFull(S.res.food) : S.res.food) + ': '),
    foodHands: nf.gatherers === __h.r1(handsF),
    foodBoats: !out.boat || nf.boats === __h.r1(boatsF),
    foodWorks: Math.abs(sum(nf) - (nf.gatherers || 0) - (nf.boats || 0) - L.food) < 0.15,
    foodEat: !!eatM && +eatM[1] === __h.r1(eat),
    foodNet: Math.abs(__h.total(out.notes.food) - (handsF + boatsF + L.food - eat)) < 0.15,
    woodHands: nw.woodcutters === __h.r1(__h.handSum('wood')),
    woodWorks: Math.abs(sum(nw) - (nw.woodcutters || 0) - L.wood) < 0.15,
    woodNet: Math.abs(__h.total(out.notes.wood) - (__h.handSum('wood') + L.wood)) < 0.15,
    stoneHands: ns.stonecutters === __h.r1(__h.handSum('stone')),
    stoneWorks: Math.abs(sum(ns) - (ns.stonecutters || 0) - L.stone) < 0.15,
    stoneNet: Math.abs(__h.total(out.notes.stone) - (__h.handSum('stone') + L.stone)) < 0.15,
    goldHall: ng['the hall'] === __h.r1(hallGold),
    goldAll: Math.abs(sum(ng) - L.gold) < 0.15 && Math.abs(__h.total(out.notes.gold) - L.gold) < 0.15,
    pop: !!pop && +pop[1] === Units.popUsed('P') && +pop[2] === Bld.popCap('P'),
    day: !!day && +day[1] === S.day && +day[2] === CFG.DAY_MS / 1000,
  };
  // a hand still WALKING to its tile is counted at the rate it earns there:
  // the estimate on the way equals the panel's own line once it stands at work
  const walker = __h.vills().find(u => u.task && u.task.type === 'gather' && u.task.res === 'wood');
  if (walker && UI.handRate) {
    const t = walker.task; walker.x = tc.x + 0.5; walker.y = tc.y + 2.5;
    const onWay = UI.handRate(walker);
    walker.x = t.stx; walker.y = t.sty;
    const atWork = Units.workReport(walker).rate;
    out.walk = { onWay: onWay && __h.r1(onWay.n), atWork: atWork && __h.r1(atWork.n) };
  } else out.walk = null;
  // the room note asks only what can be done: a house below the hall's ceiling,
  // a storey at it, and nothing at all from a hall at its last storey
  if (UI.chipNote) {
    const keep = { cap: Bld.popCap, used: Units.popUsed, lv: tc.level };
    const room = (lv, used, cap) => { tc.level = lv; Units.popUsed = () => used; Bld.popCap = () => cap; return UI.chipNote('pop'); };
    try {
      out.pop = { house: room(1, 10, 10), storey: room(1, CFG.TC_POP_CAP[0], CFG.TC_POP_CAP[0]),
        top: room(CFG.TC_POP_CAP.length, CFG.TC_POP_CAP[CFG.TC_POP_CAP.length - 1], CFG.TC_POP_CAP[CFG.TC_POP_CAP.length - 1]), room: room(1, 7, 10) };
    } finally { Bld.popCap = keep.cap; Units.popUsed = keep.used; tc.level = keep.lv; }
  }
  // a falling store reads red only when it will run DRY within LOW_DAYS; the famine red as before
  for (const u of __h.vills()) if (u.task && u.task.type === 'gather' && u.task.res === 'food') u.task = null;
  for (const bb of S.buildings) if (bb.owner === 'P' && (bb.key === 'farm' || bb.key === 'lodge')) bb.upgrading = 1;
  S.units = S.units.filter(u => u.kind !== 'fishboat');
  S.day += 10; UI.refreshT = 0; UI.refresh(0.25);
  const fall = UI.incomePerDay('food').total - Units.foodUpkeep('P');
  out.fall = __h.r1(fall);
  S.res.food = Math.max(1, Math.round(-fall * 2.5)); UI.refreshT = 0; UI.refresh(0.25);
  out.dry = Object.assign(__h.bar(), { food: S.res.food, days: Math.floor(S.res.food / -fall) });
  S.res.food = Math.round(-fall * 40); UI.refreshT = 0; UI.refresh(0.25);
  out.weeks = Object.assign(__h.bar(), { food: S.res.food });
  for (const bb of S.buildings) if (bb.owner === 'P' && (bb.key === 'farm' || bb.key === 'lodge')) bb.upgrading = 0;
  S.res.food = 40; S.day += 10; UI.refreshT = 0; UI.refresh(0.25);
  out.rising = __h.bar();
  S._famineWarned = true; UI.refreshT = 0; UI.refresh(0.25);
  out.famine = __h.bar();
  S._famineWarned = false;
  return out;
});
ck('theFoodNoteCarriesTheNet', town.hands.every(Boolean) && town.bonded && Math.abs(__h_total(town.notes.food) - town.exact) < 0.15,
  `"${town.notes.food.slice(0, 60)}…", the rules say ${town.expect >= 0 ? '+' : '−'}${Math.abs(town.expect)} a day (gatherers ${town.parts.hands}, boats ${town.parts.boats}, works ${town.parts.works} with a homestead bond, eaten ${town.parts.eat})`);
ck('andTheBarCarriesTheNumberAlone', !town.bar.rate && town.bar.num === town.barNum,
  `the food chip reads "${town.bar.num}"${town.bar.rate ? ' — and a RATE is still printed in the bar' : ', no rate anywhere in the bar'}`);
ck('andItKeepsItsGlyphs', /: −[\d.]+ a day\./.test(town.dry.net) && !/: -/.test(town.dry.net) && /: \+[\d.]+ a day\./.test(town.rising.net),
  `falling "${town.dry.net.slice(0, 40)}…", rising "${town.rising.net.slice(0, 40)}…" — U+2212 for a fall`);
ck('aFallingLarderReadsRedOnlyWhenItRunsDry', town.fall < 0 && town.dry.low && !town.weeks.low && !town.rising.low,
  `falling ${town.fall} a day: ${town.dry.food} in store (${town.dry.days} days) ${town.dry.low ? 'red' : 'NOT red'}; ${town.weeks.food} in store ${town.weeks.low ? 'RED' : 'plain'}; rising ${town.rising.low ? 'RED' : 'plain'}`);
ck('andTheNoteSaysWhenItRunsOut', new RegExp('runs out in about ' + town.dry.days + ' days?\\.').test(town.dry.net) && !/runs out/.test(town.rising.net),
  `"${(town.dry.net.match(/At this rate[^.]*\./) || ['no line'])[0]}"`);
ck('theFamineRedStillShows', town.famine.low, `with the famine warned the number is ${town.famine.low ? 'red' : 'NOT red'}`);
const failed = Object.entries(town.checks).filter(([, v]) => !v).map(([k]) => k);
ck('everyNumberInEachNoteIsTheRulesOwn', !failed.length,
  failed.length ? 'wrong: ' + failed.join(', ') + ' — ' + JSON.stringify(town.notes).slice(0, 400)
    : `food "${town.notes.food}" | gold "${town.notes.gold}" | "${town.notes.pop}" | "${town.notes.day}"`);
ck('theRoomNoteAsksOnlyWhatCanBeDone', !!town.pop && /build a house/.test(town.pop.house) && /raise it a level/.test(town.pop.storey) &&
  !/raise it|build a house/.test(town.pop.top) && /3 more can be trained/.test(town.pop.room),
  town.pop ? `full under the ceiling: "${town.pop.house}" | at the ceiling: "${town.pop.storey}" | at the last storey: "${town.pop.top}"` : 'no note');
ck('aHandOnItsWayCountsAtItsWorkRate', !!town.walk && town.walk.onWay != null && town.walk.onWay === town.walk.atWork,
  town.walk ? `on the way ${town.walk.onWay}, at work ${town.walk.atWork}` : 'no way to ask (UI.handRate missing)');

/* ---- 1b. THE NET IS SUMMED IN ONE PASS (the build 128 review, PERF-01) ----
   UI.refresh asks UI.incomePerDay four times a second. Asked per station, the
   crew count was a full walk of S.units and the bond a whole homestead-map
   rebuild (every house against every farm) — per FARM — so the sum grew with
   the cube of a farming town. It now builds the map once and hands every
   station its own crew; the totals must be exactly what the helpers give
   asked one by one. */
const pass = await p.evaluate(() => {
  const tc = __h.fresh('hud-pass', 'moderate');
  G.freeVis = true; G.updateVisibility();
  // six farms with a house broadside-on, two lone farms, a crew on every other station
  for (let k = 0; k < 6; k++) {
    const fp = __h.freePair(tc); if (!fp) break;
    __h.station('farm', fp.x, fp.y, 2);
    Bld.place('P', 'house', fp.x + 1, fp.y, { free: true, instant: true }); Bld._block = null;
  }
  for (let k = 0; k < 2; k++) { const fp = __h.freePair(tc); if (fp) __h.station('farm', fp.x, fp.y, 1); }
  for (const key of ['lumber', 'quarry', 'mine']) { const q = __h.freePair(tc); if (q) __h.station(key, q.x, q.y, 2); }
  const out = { bonded: S.buildings.filter(b => b.owner === 'P' && b.key === 'farm' && Bld.homesteadMult(b) > 1).length };
  const keep = { map: Bld.homesteadMap, act: Bld.workersActive, mult: Bld.homesteadMult };
  let maps = 0, bare = 0;
  Bld.homesteadMap = function () { maps++; return keep.map.apply(this, arguments); };
  Bld.workersActive = function (b, list) { if (!list) bare++; return keep.act.apply(this, arguments); };
  try { UI.incomePerDay('food'); } finally { Bld.homesteadMap = keep.map; Bld.workersActive = keep.act; }
  out.maps = maps; out.bare = bare;
  // the same four sums, every helper asked on its own (no shared map, no crew list)
  const goods = ['food', 'wood', 'stone', 'gold'];
  out.quick = goods.map(r => UI.incomePerDay(r).total);
  Bld.homesteadMult = function (b) { return keep.mult.call(this, b); };
  Bld.workersActive = function (b) { return keep.act.call(this, b); };
  try { out.slow = goods.map(r => UI.incomePerDay(r).total); }
  finally { Bld.homesteadMult = keep.mult; Bld.workersActive = keep.act; }
  return out;
});
ck('theFoodNetIsSummedInOnePass', pass.bonded >= 3 && pass.maps <= 1 && pass.bare === 0,
  `${pass.bonded} bonded farms: one food sum built ${pass.maps} homestead map(s) and walked every unit for ${pass.bare} station(s) (at most 1, and none)`);
ck('andItSumsWhatTheHelpersSumOneByOne', pass.quick.length === 4 && pass.quick.every((v, i) => Math.abs(v - pass.slow[i]) < 1e-9) && pass.quick[0] > 0,
  `food/wood/stone/gold ${pass.quick.map(__r1).join(' / ')}, asked one by one ${pass.slow.map(__r1).join(' / ')}`);

/* ---- 2. EVERY CHIP ANSWERS A TAP (PX-18), by real input and by visibility ---- */
await p.evaluate(() => { __h.fresh('hud-taps', 'moderate'); S.paused = true; UI.refreshT = 0; UI.refresh(0.25); });
await p.waitForTimeout(250);
const CHIPS = [['food', '#rFood', /^Food [\d,]+: [+−±][\d.]+ a day\./], ['wood', '#rWood', /^Wood [\d,]+: /],
  ['stone', '#rStone', /^Stone [\d,]+: /], ['gold', '#rGold', /^Gold [\d,]+: /], ['population', '#rPopChip', /^Population \d+ of \d+/], ['day', '#rDay', /^Day \d+\./]];
const taps = [];
for (const [name, sel, re] of CHIPS) {
  const box = await p.evaluate(sel => {
    __h.clear();
    const el = document.querySelector(sel); if (!el) return null;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, top: !!hit && (hit === el || el.contains(hit) || hit.contains(el)), shown: getComputedStyle(el).display !== 'none' && r.width > 0 };
  }, sel);
  if (!box) { taps.push(`${name}: missing`); continue; }
  await p.mouse.click(box.x, box.y);
  await p.waitForTimeout(120);
  const got = await p.evaluate(src => __h.shown(new RegExp(src)).map(n => n.textContent), re.source);
  taps.push(`${name}: ${box.shown && box.top ? '' : 'NOT ON TOP — '}${got.length ? '"' + got[0].slice(0, 70) + '…"' : 'NOTHING'}`);
  if (!(box.shown && box.top && got.length)) taps[taps.length - 1] = '✗ ' + taps[taps.length - 1];
}
ck('everyChipAnswersATap', taps.every(t => !t.startsWith('✗') && !t.endsWith('missing')), taps.join(' | '));
// a click leaves no focus on the chip (Enter in placement never also opens a note);
// a chip the keyboard reached answers Enter
const keys = await p.evaluate(() => ({ focusLeft: document.activeElement && document.activeElement.closest && !!document.activeElement.closest('#topbar [data-chip]') }));
await p.evaluate(() => { __h.clear(); document.getElementById('rDay').focus(); });
await p.keyboard.press('Enter');
await p.waitForTimeout(120);
keys.enter = await p.evaluate(() => __h.shown(/^Day \d+\./).length);
await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
ck('theKeyboardReachesTheChipsAndAClickLeavesNoFocus', !keys.focusLeft && keys.enter === 1,
  `after the clicks the focus ${keys.focusLeft ? 'STAYED on a chip' : 'is not on a chip'}; Enter on the focused day: ${keys.enter} note`);

/* ---- 3. THE CHIPS AND THE BUTTONS CARRY A NAME (PX-18) ---- */
const names = await p.evaluate(() => ['#topbar .trow:first-child .res:nth-child(1)', '#topbar .trow:first-child .res:nth-child(2)',
  '#topbar .trow:first-child .res:nth-child(3)', '#topbar .trow:first-child .res:nth-child(4)', '#topbar .trow:first-child .res:nth-child(5)', '#rDay', '#mapBtn', '#btnMenu']
  .map(s => { const el = document.querySelector(s); return { s, title: el && el.getAttribute('title'), aria: el && el.getAttribute('aria-label') }; }));
const unnamed = names.filter(n => !n.title || !n.aria);
ck('theChipsAndButtonsCarryNames', !unnamed.length,
  unnamed.length ? 'no title or name: ' + unnamed.map(n => n.s).join(', ') : names.map(n => `"${n.aria}"`).join(', '));

/* ---- 4. ONE ROW OF FIVE, AND NO CHIP SPILLS ON A PHONE (PX-18; build 154) ----
   The four goods and the people share the first row. With the widest
   numbers the game prints (fmtRes keeps every one to five characters) no
   chip spills, none is cut by the row and every number stands whole inside
   its own chip; with ordinary numbers the five are one width. */
const fit = [];
for (const w of [320, 360, 390]) {
  await p.setViewportSize({ width: w, height: 800 });
  await p.waitForTimeout(250);
  fit.push(await p.evaluate(w => {
    const row = document.querySelector('#topbar .trow');
    const chips = [...row.querySelectorAll('.res')];
    const orig = UI.refresh; UI.refresh = () => {};
    const bad = [];
    const set = (id, v) => { document.getElementById(id).textContent = v; };
    let even = null;
    try {
      for (const [food, wood, stone, gold, pop] of [['368', '75', '40', '12', '7/10'], ['9,999', '9,999', '9,999', '9,999', '60/60'],
        ['99.9k', '123k', '9,999', '1.2M', '64/60'], ['12.4k', '99.9k', '999k', '9.9M', '60/60']]) {
        set('rFood', food); set('rWood', wood); set('rStone', stone); set('rGold', gold); set('rPop', pop);
        const rr = row.getBoundingClientRect();
        const tops = new Set(chips.map(c => Math.round(c.getBoundingClientRect().top)));
        const over = chips.some(c => c.scrollWidth > c.clientWidth + 1) || row.scrollWidth > row.clientWidth + 1;
        const clipped = chips.some(c => { const q = c.getBoundingClientRect(); return q.right > rr.right + 0.5 || q.left < rr.left - 0.5; });
        const cut = chips.some(c => { const q = c.querySelector('span').getBoundingClientRect(), cq = c.getBoundingClientRect(); return q.right > cq.right - 1 || q.left < cq.left + 1; });
        if (chips.length !== 5 || tops.size !== 1 || over || clipped || cut) bad.push(`${food}/${wood}/${stone}/${gold}/${pop}`);
        if (even == null) { const ws = chips.map(c => c.getBoundingClientRect().width); even = Math.max(...ws) - Math.min(...ws); }
      }
    } finally { UI.refresh = orig; }
    return { w, bad, even: Math.round(even * 10) / 10, five: chips.length };
  }, w));
}
await p.setViewportSize({ width: 390, height: 844 });
ck('theGoodsAndThePeopleShareOneRow', fit.every(f => f.five === 5), fit.map(f => `${f.w}: ${f.five} chips on the first row`).join('; '));
ck('noChipSpillsOnAPhone', fit.every(f => !f.bad.length), fit.map(f => `${f.w}: ${f.bad.length ? 'SPILLS ' + f.bad.join(', ') : 'fits'}`).join('; '));
ck('andTheFiveAreOneWidth', fit.every(f => f.even <= 1.5), fit.map(f => `${f.w}: widths within ${f.even}px`).join('; '));

/* ---- 4b. A NUMBER SHORTENS DOWN, NEVER UP, AND THE NOTE SAYS IT ALL (build 154) ---- */
const nums = await p.evaluate(() => {
  const cases = [[0, '0'], [7.9, '7'], [1954, '1,954'], [9999, '9,999'], [10000, '10k'], [12450, '12.4k'], [12499, '12.4k'], [99999, '99.9k'],
    [100000, '100k'], [123456, '123k'], [999999, '999k'], [1000000, '1M'], [1250000, '1.2M'], [9999999, '9.9M']];
  const bad = cases.filter(([n, want]) => UI.fmtRes(n) !== want).map(([n, want]) => `${n} → "${UI.fmtRes(n)}" (want "${want}")`);
  const long = [0, 9999, 99999, 123456, 999999, 9999999, 123456789].filter(n => UI.fmtRes(n).length > 5).map(n => UI.fmtRes(n));
  __h.fresh('hud-nums', 'moderate');
  S.res.wood = 12450;
  const wood = (UI.chipNote('wood') || '').split(':')[0];
  return { bad, long, wood, full: UI.fmtFull(1234567) };
});
ck('aNumberShortensDownNeverUp', !nums.bad.length && !nums.long.length,
  nums.bad.length ? nums.bad.join('; ') : nums.long.length ? 'too long: ' + nums.long.join(', ') : '9,999 stays exact (with its comma), 12,450 is 12.4k, 123,456 is 123k, 1,250,000 is 1.2M — five characters at most');
ck('andTheNoteSaysTheWholeNumber', nums.wood === 'Wood 12,450' && nums.full === '1,234,567', `"${nums.wood}", ${nums.full}`);

/* ---- 5. NO TWO TAP TARGETS IN THE TOP BAR OVERLAP (a G/matrix-style probe:
   each target's EFFECTIVE hit box, by elementFromPoint on a 1px grid, so a
   ::after extension counts) ---- */
const hits = [];
await p.evaluate(() => {
  const tc = __h.fresh('hud-hits', 'moderate');
  const mk = (k, n) => { const ids = []; for (let i = 0; i < n; i++) ids.push(Units.spawn(k, 'P', tc.x + 3 + i, tc.y + 3).id); return ids; };
  for (const [k, n] of [['defender', 2], ['archer', 2], ['defender', 1]]) UI.saveArmy(mk(k, n));
  UI.tickArmies(); UI.refreshT = 0; UI.refresh(0.25);
});
for (const w of [320, 390]) {
  await p.setViewportSize({ width: w, height: 800 });
  await p.waitForTimeout(250);
  hits.push(await p.evaluate(w => {
    const bar = document.getElementById('topbar');
    const els = [...bar.querySelectorAll('.res, #rDay, button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).display !== 'none'; });
    const boxes = els.map(e => {
      const r = e.getBoundingClientRect();
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let y = Math.max(0, r.top - 12); y <= r.bottom + 12; y++) for (let x = Math.max(0, r.left - 12); x <= Math.min(innerWidth - 1, r.right + 12); x++) {
        const h = document.elementFromPoint(x, y);
        if (h && (h === e || e.contains(h))) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      }
      return { id: e.id || e.className, x0, y0, x1, y1 };
    });
    const ov = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], c = boxes[j];
      const ix = Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0) + 1, iy = Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0) + 1;
      if (ix > 2 && iy > 2) ov.push(`${a.id}×${c.id} ${ix}×${iy}`);
    }
    return { w, n: boxes.length, ov, armies: document.querySelectorAll('#armyBar button').length };
  }, w));
}
await p.setViewportSize({ width: 390, height: 844 });
ck('noTwoTopBarTargetsOverlap', hits.every(h => !h.ov.length && h.armies === 3), hits.map(h => `${h.w}: ${h.n} targets (${h.armies} army banners), ${h.ov.length ? 'OVERLAP ' + h.ov.join(', ') : 'none overlap'}`).join('; '));

/* ---- 6. A SPENT TILE SAYS SO, ON SCREEN — ONCE, THEN ONE A FIVE DAYS (PX-08) ---- */
const idle = await p.evaluate(() => {
  const out = {};
  const tc = __h.fresh('hud-idle', 'calm');
  G.freeVis = true; G.updateVisibility();
  const taken = new Set();
  while (__h.vills().length < 4) Units.spawn('villager', 'P', tc.x + 2, tc.y + 2);
  const [v1, v2, v3] = __h.vills();
  const spend = (u, terr) => {
    const t = __h.near(terr, tc, taken);
    if (!t || !__h.workAt(u, t)) return null;
    S.map.resAmount[t.i] = 0.002;
    for (let k = 0; k < 10 && u.task; k++) Units.update(0.1);
    return !u.task;
  };
  const re = /felled|quarried out|soil here is spent|fished out/;
  out.first = spend(v1, T.FOREST);
  out.firstShown = __h.shown(/forest here is felled.*idle/).length;
  // half a game day on, another tile runs out: kept for the chronicle, not shown
  __h.clear(); S.dayT += CFG.DAY_MS / 2; if (S.dayT >= CFG.DAY_MS) { S.dayT -= CFG.DAY_MS; S.day++; }
  out.second = spend(v2, T.HILLS);
  out.secondShown = __h.shown(re).length;
  out.secondLogged = S.log.some(l => /stone here is quarried out.*villager idle/.test(l.msg));
  // five game days after the first, the next one is news again
  __h.clear(); S.day += 5;
  out.third = spend(v3, T.FERTILE);
  out.thirdShown = __h.shown(/soil here is spent.*idle/).length;
  out.note = [...document.querySelectorAll('#toasts .toast')].some(n => re.test(n.textContent) && !n.classList.contains('warn'));
  // a fished-out shoal, in a world of its own
  __h.fresh('hud-shoal', 'calm');
  let shoal = null;
  for (let y = 2; y < CFG.H - 2 && !shoal; y++) for (let x = 2; x < CFG.W - 2 && !shoal; x++) {
    if (S.map.terrain[MapGen.idx(x, y)] !== T.WATER) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const sx = x + dx, sy = y + dy;
      if (MapGen.onBoard(sx, sy) && Path.passable(sx, sy, 'P')) { shoal = { x, y, sx, sy }; break; }
    }
  }
  out.shoal = !!shoal;
  if (shoal) {
    S.map.resAmount[MapGen.idx(shoal.x, shoal.y)] = 0.0005;
    const f = Units.spawn('villager', 'P', shoal.sx, shoal.sy);
    f.x = shoal.sx + 0.5; f.y = shoal.sy + 0.5;
    f.task = { type: 'shorefish', x: shoal.x, y: shoal.y, sx: shoal.sx, sy: shoal.sy };
    for (let k = 0; k < 30 && f.task; k++) Units.update(0.1);
    out.shoalIdle = !f.task;
    out.shoalShown = __h.shown(/shoal is fished out.*idle/).length;
  }
  return out;
});
ck('aSpentTileSaysSoOnScreen', idle.first && idle.firstShown === 1 && idle.note,
  `first spent tile: ${idle.firstShown} visible note${idle.firstShown === 1 ? '' : 's'}${idle.note ? ' (a note, not a warning)' : ''}`);
ck('andTheNextWaitsFiveDays', idle.second && idle.secondShown === 0 && idle.secondLogged && idle.third && idle.thirdShown === 1,
  `half a day later: ${idle.secondShown} shown (in the chronicle: ${idle.secondLogged}); five days on: ${idle.thirdShown} shown`);
ck('aFishedOutShoalSaysSoToo', idle.shoal && idle.shoalIdle && idle.shoalShown === 1, idle.shoal ? `${idle.shoalShown} visible note` : 'no shoal on the map');

/* ---- 7. THE RATES AGAINST THE REAL STORES (PX-19 / PX-18 amendments):
   a town run day by day in the real sim, the HUD sampled 4× a second. Each
   day the smoothed food net — the one the bar's red rides on, said in the
   food chip's name since build 154 took it off the bar — and each note's
   income are judged against what the stores really did that day; over the
   run, the magnitude against the real mean; and the smoothed sign may change
   no more often than the larder's real daily direction, or the red flickers. Three economies that rise — two hands on
   food, a homestead farm, two hands under a Harvest Festival — and one that
   falls. A hand whose tile runs out stands idle for a moment before it is
   sent on, as a player's would. ---- */
const runs = [];
for (const kind of ['hands', 'homestead', 'festival', 'none']) {
  runs.push(await p.evaluate(async ([kind, days]) => {
    __h.seed(4242);
    // (a world with stone enough by the hall for the whole run: where the third
    // tile stood 27 tiles off, two of the twenty days were the walk to it and the
    // note's rate was read against the road — build 287 re-dealt every world)
    let tc = null;
    for (let k = 0; k < 12; k++) {
      tc = __h.fresh('hud-sim-' + kind + (k || ''), 'calm');
      let n = 0;
      for (let y = 1; y < CFG.H - 1; y++) for (let x = 1; x < CFG.W - 1; x++)
        if (S.map.terrain[MapGen.idx(x, y)] === T.HILLS && Math.hypot(x - tc.x, y - tc.y) <= 10) n++;
      if (n >= 6) break;
    }
    while (__h.vills().length < 5) Units.spawn('villager', 'P', tc.x + 2, tc.y + 2);
    const taken = new Set(), kindOf = {}, idleAt = {};
    const plan = kind === 'none' ? [T.FOREST, T.FOREST, T.HILLS, T.FOREST, T.HILLS]
      : kind === 'homestead' ? [T.FOREST, T.FOREST, T.HILLS, T.FOREST, T.HILLS]
      : [T.FERTILE, T.FERTILE, T.FOREST, T.FOREST, T.HILLS];
    __h.vills().forEach((u, k) => { kindOf[u.id] = plan[k % plan.length]; const t = __h.near(kindOf[u.id], tc, taken); if (t) Units.assignGather(u, t.x, t.y); });
    if (kind === 'homestead') {
      const fp = __h.freePair(tc);
      const farm = __h.station('farm', fp.x, fp.y, 2);
      Bld.place('P', 'house', fp.x + 1, fp.y, { free: true, instant: true }); Bld._block = null;
      if (!(Bld.homesteadMult(farm) > 1)) return { kind, error: 'no bond' };
    }
    if (kind === 'festival') {
      const c = Deck.col(); c.counts.harvest_festival = (c.counts.harvest_festival || 0) + 1; Deck.saveCol && Deck.saveCol();
      const r = Deck.play('harvest_festival');
      if (!r.ok) return { kind, error: 'festival refused: ' + r.why };
    }
    const step = dt => {
      S.dayT += dt * 1000; S.playtime = (S.playtime || 0) + dt;
      while (S.dayT >= CFG.DAY_MS) { S.dayT -= CFG.DAY_MS; G.dayTick(); if (S.over) return; }
      Bld.update(dt * 1000 / CFG.DAY_MS); Units.update(dt); Combat.update(dt);
      G.visT -= dt; if (G.visT <= 0) { G.visT = 0.35; G.updateVisibility(); }
      // a hand whose tile ran out stands idle a moment, then is sent on (a player's reaction)
      const now = S.day + S.dayT / CFG.DAY_MS;
      for (const u of S.units) {
        if (u.owner !== 'P' || !Units.isVillager(u) || u.task || kindOf[u.id] == null) continue;
        if (idleAt[u.id] == null) { idleAt[u.id] = now; continue; }
        if (now - idleAt[u.id] < 0.15) continue;
        delete idleAt[u.id];
        const t = __h.near(kindOf[u.id], u, taken); if (t) Units.assignGather(u, t.x, t.y);
      }
    };
    const sgn = v => v > 0.5 ? 1 : v < -0.5 ? -1 : 0;
    const sample = () => { UI.refreshT = 0; UI.refresh(0.25); return __h.smoothed(); };
    const rows = [], signs = [];
    const R = ['food', 'wood', 'stone', 'gold'];
    // one day for the town to settle into its work, then the measured days
    for (let d = -1; d < days && !S.over; d++) {
      const s0 = sample();
      const start = S.day, r0 = Object.assign({}, S.res);
      const notes = {};
      for (const k of ['wood', 'stone', 'gold']) notes[k] = UI.chipNote ? __h.total(UI.chipNote(k)) : NaN;
      let g = 0;
      while (S.day === start && g++ < 400) { step(0.125); if (g % 2 === 0) signs.push(Math.sign(sample().n)); }
      if (d < 0) { signs.length = 0; continue; }
      const delta = {}; for (const k of R) delta[k] = S.res[k] - r0[k];
      rows.push({ day: start, printed: s0.n, t: s0.t, notes, delta });
    }
    const real = rows.map(r => sgn(r.delta.food));
    const changes = a => a.reduce((n, v, i) => n + (i && v !== a[i - 1] ? 1 : 0), 0);
    const agree = res => rows.filter(r => (res === 'food' ? Math.sign(r.printed) : sgn(r.notes[res])) === sgn(r.delta[res])).length;
    const mean = a => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
    const mag = res => {
      const pr = mean(rows.map(r => res === 'food' ? r.printed : r.notes[res])), rl = mean(rows.map(r => r.delta[res]));
      return { pr: Math.round(pr * 10) / 10, rl: Math.round(rl * 10) / 10, err: Math.abs(rl) > 0.5 ? Math.abs(pr - rl) / Math.abs(rl) : Math.abs(pr - rl) };
    };
    return { kind, n: rows.length, agree: { food: agree('food'), wood: agree('wood'), stone: agree('stone'), gold: agree('gold') },
      mag: { food: mag('food'), wood: mag('wood'), stone: mag('stone'), gold: mag('gold') },
      printedChanges: changes(signs), realChanges: changes(real), samples: signs.length,
      sample: rows.slice(0, 6).map(r => `d${r.day} ${r.t}→${r.delta.food >= 0 ? '+' : ''}${Math.round(r.delta.food)}`).join(' ') };
  }, [kind, kind === 'none' ? 10 : 20]));
}
const errRuns = runs.filter(r => r.error);
const rise = runs.filter(r => !r.error && r.kind !== 'none'), fall = runs.find(r => r.kind === 'none');
const tot = rise.reduce((n, r) => n + r.n, 0), ag = rise.reduce((n, r) => n + r.agree.food, 0);
ck('theFoodSignIsTheLarders', !errRuns.length && tot >= 60 && ag >= tot * 57 / 60 && fall && fall.agree.food === fall.n,
  errRuns.length ? errRuns.map(r => r.kind + ': ' + r.error).join('; ')
    : `${ag}/${tot} rising days agree (hands, homestead, festival), ${fall.agree.food}/${fall.n} falling days; ${rise.map(r => r.kind + ' ' + r.sample.split(' ').slice(0, 3).join(' ')).join(' | ')}`);
ck('andItsSizeIsTheLarders', !errRuns.length && runs.every(r => r.mag.food.err <= 0.15),
  runs.map(r => `${r.kind} smoothed ${r.mag.food.pr} vs real ${r.mag.food.rl}`).join('; '));
ck('theSmoothedSignNeverFlickers', !errRuns.length && runs.every(r => r.printedChanges <= r.realChanges),
  runs.map(r => `${r.kind}: ${r.printedChanges} sign changes in ${r.samples} samples, the larder's direction changed ${r.realChanges} times`).join('; '));
{
  const incomes = ['wood', 'stone', 'gold'].map(k => {
    const all = runs.filter(r => !r.error);
    const n = all.reduce((s, r) => s + r.n, 0), a = all.reduce((s, r) => s + r.agree[k], 0);
    const worst = Math.max(...all.map(r => r.mag[k].err));
    return { k, n, a, worst, ok: a >= n * 57 / 60 && worst <= 0.15, eg: all.map(r => `${r.mag[k].pr}/${r.mag[k].rl}`).join(' ') };
  });
  ck('eachNoteIncomeIsTheStores', !errRuns.length && incomes.every(i => i.ok),
    incomes.map(i => `${i.k} ${i.a}/${i.n} days, worst ${(100 * i.worst).toFixed(0)}% (printed/real ${i.eg})`).join('; '));
}

/* ---- 8. THE WORDS ARE TRUE (PX-56) ---- */
const words = await p.evaluate(async () => {
  const out = {};
  // the war party's title: men, not mans
  const tc = __h.fresh('hud-words', 'moderate');
  const ids = [];
  for (const [k, n] of [['axeman', 3], ['longbow', 2], ['defender', 1], ['archer', 2]])
    for (let i = 0; i < n; i++) ids.push(Units.spawn(k, 'P', tc.x + 3, tc.y + 3).id);
  out.party = UI.groupComposition(ids);
  // the Settings page's music line, as the page shows it
  Screens.show('settings');
  await new Promise(z => setTimeout(z, 300));
  if (window.SettingsPage && SettingsPage.open) SettingsPage.open('audio');
  await new Promise(z => setTimeout(z, 300));
  const pane = document.querySelector('.sxPane') || document.getElementById('scrSettings');
  out.music = pane ? pane.innerText.replace(/\s+/g, ' ') : '';
  Screens.show('playing');
  return out;
});
ck('aWarPartyOfAxemenIsAxemen', /3 Axemen/.test(words.party) && /2 Longbowmen/.test(words.party) && /1 Defender(?!s)/.test(words.party) && /2 Archers/.test(words.party) && !/mans\b/.test(words.party),
  `"${words.party}"`);
ck('theSettingsMusicLineIsTrue', !!words.music && !/not a recording/i.test(words.music) && /four recorded tunes/i.test(words.music),
  (/[^.]*(recording|recorded|music is)[^.]*\./i.exec(words.music) || ['(no music line)'])[0].trim());

ck('noPageErrors', errs.length === 0, errs.slice(0, 3).join(' | '));
for (const [k, v] of Object.entries(res)) console.log((v.startsWith('PASS') ? ' ' : '✗') + ' ' + k + ': ' + v);
await b.close();
if (fails.length) { console.log(`${fails.length} FAILURE(S) — ${fails.join(', ')}`); process.exit(1); }
console.log('ALL HUD-INFO CHECKS PASS');
