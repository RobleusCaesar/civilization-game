/* BLACK SHIPS — the Iron card that raises a level-2 Dock and brings two Fire
   Warships to its quay (js/deckfx-army.js Deck.FX.black_ships, js/deck.js's
   catalog, supabase/migrations/0021_card_black_ships.sql — operator, build
   247: "Create an iron card that is a level two dock with two fire ships
   that comes with it").

   Every number is measured on ground the test builds (a flat, charted world
   with one lake carved where the check wants it), so no seed can flatter it.

   1. THE CARD        Iron, Army, its words say the dock, the two warships
                      and that their crews eat and count
   2. THE REFUSALS    no hall, no water within its 14 tiles, water the player
                      has not seen, a pond too small or with no shore, water
                      in the rival's yard — each keeps the card and says why
   3. THE DOCK        stands on the nearest site to the hall that every rule
                      of Bld.canPlace but the hall's level accepts, finished
                      and free at level 2 with level 2's health, the hall at
                      level 1 (the card is the door; an ordinary dock there is
                      still refused for the hall's level)
   4. THE SHIPS       two Fire Warships of the player's, each on its own water
                      tile beside the quay, the card's people (no sky-iron),
                      eating like warships and counting against the people
   5. A GIFT          no deed, no order day, nothing paid, no draw of the
                      run's RNG
   6. THE MOMENT      the play lands on the water; the dock rises through its
                      stages, each hull unseen (and untappable) until its own
                      beam, and the show draws every frame without a fault

     node tests/black-ships.mjs      # exits non-zero on any regression */

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const ctx = await b.newContext({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errs.push('console: ' + m.text()); });
await p.goto('file://' + join(root, 'index.html'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.Deck && window.Screens && Screens.current === 'title', null, { timeout: 120000 });

const res = {}, fails = [];
const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };

await p.evaluate(() => {
  Boot.force(); Screens._demo = false;
  window.requestAnimationFrame = () => 0;   // the test drives the sim and the picture itself
  window.__bs = {
    // a fresh run, the switch on, a hand of Black Ships, a flat charted world
    // with only the two halls on it (the player's at 8,8, level 1)
    fresh() {
      CFG.CARDS.ON = true;
      G.newGame('black-ships', 'moderate', 'medium');
      S.paused = true;
      Deck._col = null; Deck._del(Deck.KEY);
      Deck._add('black_ships', 9);
      const W = CFG.W, H = CFG.H;
      for (let i = 0; i < W * H; i++) { S.map.terrain[i] = T.GRASS; S.map.explored[i] = 1; S.map.resAmount[i] = 0; }
      S.units = []; S.buildings = S.buildings.filter(z => z.key === 'tc');
      const P = Bld.tcOf('P'), A = Bld.tcOf('A');
      P.x = 8; P.y = 8; P.level = 1; A.x = W - 6; A.y = H - 6;
      Bld._block = null; Bld._blockGen++;
      R.summons = []; R.cardShows = []; R._unborn = null;
      Deck.FX.black_ships._memo = null;
      return S;
    },
    // a w×h lake with its top-left at (x, y)
    lake(x, y, w, h) {
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) S.map.terrain[MapGen.idx(x + dx, y + dy)] = T.WATER;
      Bld._block = null; Bld._blockGen++;
      Deck.FX.black_ships._memo = null;
    },
    play() {
      const ids0 = new Set(S.units.map(u => u.id)), b0 = new Set(S.buildings.map(z => z.id));
      const r = Deck.play('black_ships');
      return { r, units: S.units.filter(u => !ids0.has(u.id)), blds: S.buildings.filter(z => !b0.has(z.id)) };
    },
  };
});

/* ================= 1. THE CARD ================= */
{
  const c = await p.evaluate(() => Object.assign({}, Deck.card('black_ships'), { built: !!Deck.FX.black_ships, n: Deck.CATALOG.length }));
  ck('blackShipsIsAnIronArmyCard', c.tier === 'iron' && c.cat === 'army' && c.target === 'none' && c.built && c.name === 'Black Ships',
    `${c.name}: ${c.tier} ${c.cat}, plays ${c.target}`);
  ck('andItsWordsSayWhatItGives', /level 2 Dock/.test(c.text) && /two Fire Warships/.test(c.text) && /no level 2 hall needed/.test(c.text) &&
    /eat like soldiers and count against your population/.test(c.text), c.text);
}

/* ================= 2. THE REFUSALS ================= */
{
  const r = await p.evaluate(() => {
    const out = {}, keep = () => Deck.count('black_ships');
    const tryIt = () => { const n0 = keep(), t = __bs.play(); return { ok: t.r.ok, why: t.r.why, kept: keep() === n0, blds: t.blds.length, units: t.units.length }; };
    // no water at all
    __bs.fresh();
    out.dry = tryIt();
    // a lake too far: its nearest quay middle 15+ tiles from the hall's middle
    __bs.fresh(); __bs.lake(30, 8, 5, 5);
    out.far = tryIt();
    // a lake near the hall the player has never seen
    __bs.fresh(); __bs.lake(14, 8, 5, 5);
    for (let dy = -1; dy < 6; dy++) for (let dx = -1; dx < 6; dx++) S.map.explored[MapGen.idx(14 + dx, 8 + dy)] = 0;
    out.dark = tryIt();
    // a pond too small for a dock (the record's DOCK_MIN_WATER)
    __bs.fresh(); __bs.lake(14, 8, 2, 2);
    out.pond = tryIt();
    // the hall gone
    __bs.fresh(); __bs.lake(14, 8, 5, 5);
    S.buildings = S.buildings.filter(z => !(z.key === 'tc' && z.owner === 'P')); Bld._block = null; Bld._blockGen++;
    out.noHall = tryIt();
    // the can() the sheet reads says the same before any play
    __bs.fresh();
    out.can = Deck.canPlay('black_ships');
    return out;
  });
  const W = 'No open water for a dock within 14 tiles of your Town Center.';
  const kept = k => r[k].ok === false && r[k].kept && !r[k].blds && !r[k].units;
  ck('withNoWaterTheCardIsKeptAndSaysWhy', kept('dry') && r.dry.why === W, JSON.stringify(r.dry));
  ck('waterPastItsReachIsNoWater', kept('far') && r.far.why === W, JSON.stringify(r.far));
  ck('waterThePlayerHasNotSeenIsNoWater', kept('dark') && r.dark.why === W, JSON.stringify(r.dark));
  ck('aPondTooSmallForADockIsNoWater', kept('pond') && r.pond.why === W, JSON.stringify(r.pond));
  ck('withNoHallTheCardIsKept', kept('noHall') && /Town Center/.test(r.noHall.why), JSON.stringify(r.noHall));
  ck('andTheSheetSaysItBeforeThePlay', r.can.ok === false && r.can.why === W, JSON.stringify(r.can));
}

/* ================= 3–5. THE DOCK, THE SHIPS, A GIFT ================= */
{
  const r = await p.evaluate(() => {
    const out = {};
    __bs.fresh();
    // two lakes: one east of the hall (nearer), one far south (farther)
    __bs.lake(13, 7, 6, 6);
    __bs.lake(6, 19, 6, 5);
    const tc = Bld.tcOf('P');
    out.hallLv = tc.level;
    // what a player could raise there: refused for the hall's level alone
    out.plain = Bld.canPlace('P', 'dock', 13, 7, { noCost: true });
    const res0 = JSON.stringify(S.res), rng0 = S.rngState, deeds0 = JSON.stringify(Deck.deeds(S.stats)), days0 = JSON.stringify(S.stats.actDays || []);
    const built0 = S.stats.built | 0, pop0 = Units.popUsed('P'), food0 = Units.foodUpkeep('P');
    const t = __bs.play();
    out.ok = t.r.ok; out.msg = t.r.msg; out.why = t.r.why;
    const d = t.blds[0];
    out.blds = t.blds.length;
    out.dock = d ? { key: d.key, owner: d.owner, x: d.x, y: d.y, level: d.level, hp: d.hp, maxhp: d.maxhp, construction: d.construction, paid: JSON.stringify(d.paid) } : null;
    out.l2hp = Bld.def('dock').levels[1].hp;
    // the nearest legal site: no other site that canPlace (hall level aside) accepts lies nearer the hall
    const hx = Bld.cx(tc), hy = Bld.cy(tc), dd = d ? Math.hypot(d.x + 1 - hx, d.y + 1 - hy) : 99;
    out.nearest = !!d;
    if (d) {
      const keep = S.buildings; S.buildings = S.buildings.filter(z => z.id !== d.id); Bld._block = null; Bld._blockGen++;
      for (let y = 0; y < CFG.H; y++) for (let x = 0; x < CFG.W; x++) {
        if (S.map.terrain[MapGen.idx(x, y)] !== T.WATER) continue;
        const dist = Math.hypot(x + 1 - hx, y + 1 - hy);
        if (dist >= dd - 1e-9) continue;
        if (Deck.FX.black_ships.siteOk(x, y)) { out.nearest = false; out.nearer = [x, y]; break; }
      }
      S.buildings = keep; Bld._block = null; Bld._blockGen++;
    }
    out.onLake1 = !!d && d.x >= 13 && d.x + 1 <= 18 && d.y >= 7 && d.y + 1 <= 12;
    out.ships = t.units.map(u => ({ kind: u.kind, owner: u.owner, x: u.x, y: u.y, water: S.map.terrain[MapGen.idx(Math.floor(u.x), Math.floor(u.y))] === T.WATER,
      onQuay: !!d && Math.floor(u.x) >= d.x && Math.floor(u.x) < d.x + 2 && Math.floor(u.y) >= d.y && Math.floor(u.y) < d.y + 2,
      near: d ? Math.hypot(u.x - (d.x + 1), u.y - (d.y + 1)) : 99 }));
    out.tiles = new Set(t.units.map(u => Math.floor(u.x) + ',' + Math.floor(u.y))).size;
    out.pop = Units.popUsed('P') - pop0;
    out.food = Units.foodUpkeep('P') - food0;
    out.warship = CFG.FOOD_UPKEEP.warship;
    out.res = JSON.stringify(S.res) === res0;
    out.rng = S.rngState === rng0;
    out.deeds = JSON.stringify(Deck.deeds(S.stats)) === deeds0;
    out.days = JSON.stringify(S.stats.actDays || []) === days0;
    out.built = (S.stats.built | 0) === built0;
    out.played = S.deck.played.some(e => e.id === 'black_ships');
    // a second card: another dock on the next nearest water, two more hulls
    Deck.FX.black_ships._memo = null;
    const t2 = __bs.play();
    out.second = { ok: t2.r.ok, blds: t2.blds.length, units: t2.units.length, apart: !!(t2.blds[0] && d && (t2.blds[0].x !== d.x || t2.blds[0].y !== d.y)) };
    return out;
  });
  ck('blackShipsPlays', r.ok, r.ok ? r.msg : r.why);
  ck('aLevel2DockStandsFinishedAndFree', r.blds === 1 && r.dock && r.dock.key === 'dock' && r.dock.owner === 'P' && r.dock.level === 2 &&
    r.dock.construction === 0 && r.dock.hp === r.l2hp && r.dock.maxhp === r.l2hp && r.dock.paid === '{}',
    JSON.stringify(r.dock));
  ck('andTheCardIsTheDoorPastTheHallsLevel', r.hallLv === 1 && r.plain.ok === false && r.plain.code === 'reqTC',
    `hall Lv ${r.hallLv}; an ordinary dock there: ${r.plain.code}`);
  ck('onTheNearestWaterADockCanStandOn', r.nearest && r.onLake1, r.nearer ? 'nearer site at ' + r.nearer : `at ${r.dock && r.dock.x},${r.dock && r.dock.y}`);
  ck('twoFireWarshipsRideAtItsQuay', r.ships.length === 2 && r.ships.every(s => s.kind === 'fireship' && s.owner === 'P' && s.water && !s.onQuay && s.near <= 7) && r.tiles === 2,
    JSON.stringify(r.ships));
  ck('theirCrewsEatAndCount', r.pop === 2 && Math.abs(r.food - 2 * r.warship) < 1e-9, `+${r.pop} people, +${r.food} food a day`);
  ck('aGiftIsNoDeedAndCostsNothing', r.res && r.deeds && r.days && r.built && r.played, JSON.stringify({ res: r.res, deeds: r.deeds, days: r.days, built: r.built }));
  ck('andDrawsNothingFromTheRunsDice', r.rng, 'S.rngState unchanged');
  ck('aSecondCardRaisesASecondHarbour', r.second.ok && r.second.blds === 1 && r.second.units === 2 && r.second.apart, JSON.stringify(r.second));
}

/* ================= 2b. ANOTHER TRIBE'S YARD ================= */
{
  const r = await p.evaluate(() => {
    __bs.fresh();
    const A = Bld.tcOf('A'), P = Bld.tcOf('P');
    // the rival's hall moved near the player's; the only lake in its yard,
    // within the card's reach of the player's hall but past BUILD_RANGE of
    // every building of the player's (canPlace: no free pass in their yard)
    A.x = 26; A.y = 8; Bld._block = null; Bld._blockGen++;
    __bs.lake(19, 6, 5, 5);
    const n0 = Deck.count('black_ships'), t = __bs.play();
    const far = Math.hypot(19 - P.x, 6 - P.y) > CFG.BUILD_RANGE, reach = Math.hypot(19 + 1 - Bld.cx(P), 7 + 1 - Bld.cy(P)) <= 14;
    // …and the same lake beside a house of the player's is theirs to build on, as canPlace says
    const h = Bld.place('P', 'house', 16, 4, { free: true, instant: true }); Bld._block = null; Bld._blockGen++; Deck.FX.black_ships._memo = null;
    const t2 = __bs.play();
    return { ok: t.r.ok, why: t.r.why, kept: Deck.count('black_ships') === n0 - (t2.r.ok ? 1 : 0), yard: Bld.foreignHome('P', 19, 7), far, reach,
      beside: t2.r.ok, house: !!h };
  });
  ck('waterInTheRivalsYardIsNotTheirs', r.yard && r.far && r.reach && r.ok === false && r.kept, JSON.stringify(r));
  ck('unlessItLiesBesideTheirOwnWorks', r.house && r.beside, JSON.stringify(r));
}

/* ================= 6. THE MOMENT ================= */
{
  const r = await p.evaluate(() => {
    __bs.fresh(); __bs.lake(13, 7, 6, 6);
    Screens.show('playing'); S.paused = false;
    R.resize && R.resize();
    const d0 = Deck.FX.black_ships.dest();
    const t = __bs.play(), d = t.blds[0];
    // the frame loop's sim redraws the sight map every step; the test drives it by hand
    G.updateVisibility();
    const out = { dest: d0 && d ? Math.abs(d0.x - (d.x + 1)) + Math.abs(d0.y - (d.y + 1)) : 99, at: Deck.FX.black_ships.at };
    R.centerOn(d.x + 1, d.y + 1);
    const ships = t.units;
    out.hidden0 = ships.map(u => R.unitHidden(u));
    out.tap0 = ships.map(u => R.unitHit(u, u.x * CFG.TILE, u.y * CFG.TILE) === Infinity);
    const show = R.cardShows.find(s => s.id === 'black_ships');
    out.show = !!show && show.bid === d.id && show.units.length === 2;
    // the show at every stage: the rise (veiled), the hulls' drops, the end
    let veils = 0, frames = 0;
    const realVeil = R.cardVeil.bind(R);
    R.cardVeil = function (g, bb, bx, by, bw) { const v = realVeil(g, bb, bx, by, bw); if (v && bb.id === d.id) veils++; return v; };
    for (let k = 0; k < 40; k++) { R.draw(0.07); frames++; }
    R.cardVeil = realVeil;
    out.veils = veils; out.frames = frames;
    out.hidden1 = ships.map(u => R.unitHidden(u));
    out.done = !R.cardShows.some(s => s.id === 'black_ships');
    return out;
  });
  ck('thePlayLandsOnTheWater', r.dest < 1e-9 && r.at === 'tc', `dest off by ${r.dest}`);
  ck('theDockRisesThroughItsStages', r.show && r.veils > 0, `${r.veils} veiled frames of ${r.frames}`);
  ck('eachHullIsUnseenUntilItsBeam', r.hidden0.every(Boolean) && r.tap0.every(Boolean) && r.hidden1.every(h => !h),
    `before ${r.hidden0}, untappable ${r.tap0}, after ${r.hidden1}`);
  ck('andTheShowEnds', r.done, 'the show is over after 2.8 s');
}

ck('noPageErrors', errs.length === 0, errs.slice(0, 3).join(' | ') || 'none');

await b.close();
for (const [k, v] of Object.entries(res)) console.log(k.padEnd(44), v);
if (fails.length) { console.log(`\n${fails.length} FAILURE(S) — ${fails.join(', ')}`); process.exit(1); }
console.log('\nALL PASS');
