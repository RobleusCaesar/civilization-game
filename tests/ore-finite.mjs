/* ORE IS FINITE CONTRACT — what grows back, and what never does.

   LIVING land recovers. A felled forest (STUMPS) grows back to FOREST and
   spent orchard/berry soil (BARREN) recovers to FERTILE, both at a lean
   CFG.REGROW_FRACTION stock, so a starved player can always grind wood and
   food back — just slowly.

   ORE DOES NOT. A quarried seam (PEBBLES) is gone for good: the scar stays
   on the map forever, which makes STONE the one genuinely finite resource
   and leaves the late game leaning on the Trading Post for it.

   CFG.REGROW_TO is the single source of truth — G.scheduleRevert refuses to
   even schedule a tile that isn't on it (ruins excepted: rubble fading to
   grass is cleanup, not regrowth), and G.dayTick turns back only what is.
   The rule is invisible for 120+ in-game days, so it can only be caught
   here, never by playing.

   Run this after touching any of:
     config.js — REGROW_TO / REGROW_MULT / DEPLETED / RUIN_DECAY_DAYS
     game.js — scheduleRevert, the decay block in dayTick

     node tests/ore-finite.mjs      # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });  // shipped PNGs bake into canvases the checks read — file:// must be same-origin
const p = await b.newPage({ viewport: { width: 430, height: 880 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errs.push('console: ' + m.text()); });
await p.goto('file://' + join(root, 'index.html'), { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(900);

const out = await p.evaluate(() => {
  const res = {}, fails = [];
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  const idx = MapGen.idx;

  // ---- 1. the table itself: living things only ----
  {
    const T2 = CFG.REGROW_TO;
    ck('regrowTableIsLivingThingsOnly',
      T2[T.STUMPS] === T.FOREST && T2[T.BARREN] === T.FERTILE &&
      T2[T.PEBBLES] === undefined && Object.keys(T2).length === 2,
      'STUMPS→FOREST, BARREN→FERTILE, and nothing else');
    // the depleted table still turns worked-out hills into pebbles — the two
    // tables together are what make ore one-way
    ck('minedHillsBecomePebblesAndStopThere',
      CFG.DEPLETED[T.HILLS] === T.PEBBLES && !CFG.REGROW_TO[T.PEBBLES], '');
    ck('noRegrowClockForOre', CFG.REGROW_MULT[T.PEBBLES] === undefined, '');
  }

  // ---- 2. scheduling: ore is never even put on the clock ----
  {
    G.newGame('ore-a', 'moderate', 'large'); Screens._demo = false; Screens.show('playing'); S.paused = true;
    const spend = (x, y, t) => { S.map.terrain[idx(x, y)] = t; S.map.resAmount[idx(x, y)] = 0; G.scheduleRevert(idx(x, y)); };
    /* FAR FROM BOTH TOWNS. Worked-out ground is the ONE ground a resource
       station may stand on now (tests/worked-ground.mjs), so spent tiles laid
       next to a hall are prime building sites — and regrowth is held under a
       building, which would read here as "the forest never came back". Put the
       scars out in the country where nobody is going to build on them. */
    const ptc0 = Bld.tcOf('P'), atc0 = Bld.tcOf('A');
    let ox = 20, oy = 20, bestD = -1;
    for (let y = 2; y < CFG.H - 6; y++) for (let x = 2; x < CFG.W - 6; x++) {
      const d = Math.min(Math.hypot(x - ptc0.x, y - ptc0.y), Math.hypot(x - atc0.x, y - atc0.y));
      if (d > bestD) { bestD = d; ox = x; oy = y; }
    }
    spend(ox, oy, T.PEBBLES); spend(ox + 1, oy, T.STUMPS); spend(ox + 2, oy, T.BARREN); spend(ox + 3, oy, T.RUIN);
    ck('oreIsNeverScheduled', S.map.decay[idx(ox, oy)] === undefined, '');
    ck('woodSoilAndRuinsAreScheduled',
      S.map.decay[idx(ox + 1, oy)] !== undefined && S.map.decay[idx(ox + 2, oy)] !== undefined &&
      S.map.decay[idx(ox + 3, oy)] !== undefined, '');
    /* RUBBLE RUNS ON ITS OWN, SHORTER CLOCK. Sweeping up a demolished building
       is not the same job as a forest growing back, and a player who tears
       down their own hut should not be looking at the rubble for two months.
       CFG.RUIN_FADE_DAYS is that clock; the regrowth base is untouched. */
    ck('rubbleFadesOnItsOwnClock',
      S.map.decay[idx(ox + 3, oy)] === S.day + CFG.RUIN_FADE_DAYS &&
      CFG.RUIN_FADE_DAYS === 20, `${CFG.RUIN_FADE_DAYS} days`);
    ck('regrowthKeepsTheLongOne',
      S.map.decay[idx(ox + 1, oy)] === S.day + CFG.RUIN_DECAY_DAYS * CFG.REGROW_MULT[T.STUMPS] &&
      S.map.decay[idx(ox + 1, oy)] > S.map.decay[idx(ox + 3, oy)],
      `felled woods ${CFG.RUIN_DECAY_DAYS * CFG.REGROW_MULT[T.STUMPS]} days`);

    // ---- 3. and after a long time, ore is still a scar ----
    /* NOBODY BUILDS DURING THE MEASUREMENT. Since worked-out ground is the only
       ground a station may stand on (tests/worked-ground.mjs), a scar anywhere
       on the board is a building site the chief will eventually walk to — over
       four hundred days it found these, raised camps on them (regrowth is held
       under a building), and lost them to raiders, which read here as "the
       forest never came back". This section measures the terrain CLOCKS, so the
       rival's daily brain stands down for it and comes back after. */
    const aiDaily = AI.daily; AI.daily = () => {};
    for (let i = 0; i < 400; i++) G.dayTick();
    AI.daily = aiDaily;
    ck('oreNeverComesBack', S.map.terrain[idx(ox, oy)] === T.PEBBLES, 'still PEBBLES after 400 days');
    ck('forestStillGrowsBack', S.map.terrain[idx(ox + 1, oy)] === T.FOREST, '');
    ck('orchardSoilStillRecovers', S.map.terrain[idx(ox + 2, oy)] === T.FERTILE, '');
    ck('ruinsStillFadeToGrass', S.map.terrain[idx(ox + 3, oy)] === T.GRASS, '');

    // what does grow back comes back LEAN, not full
    const fresh = CFG.RES_AMOUNT[T.FOREST];
    const got = S.map.resAmount[idx(ox + 1, oy)];
    ck('regrowthIsStillLean', got > 0 && got < fresh[1],
      got + ' vs a fresh ' + fresh[0] + '–' + fresh[1]);
  }

  /* ---- 3b. a DEMOLISHED building's ground greens over on the day ---- */
  {
    G.newGame('ore-d', 'moderate', 'large'); Screens._demo = false; Screens.show('playing'); S.paused = true;
    const tc = Bld.tcOf('P');
    const hx = tc.x + 3, hy = tc.y + 3;
    S.map.terrain[idx(hx, hy)] = T.GRASS; Bld._block = null;
    const h = Bld.place('P', 'house', hx, hy, { free: true });
    Bld.finish(h);
    Bld.demolish(h);
    ck('demolishLeavesRubble', S.map.terrain[idx(hx, hy)] === T.RUIN, 'rubble on the plot');
    for (let i = 0; i < CFG.RUIN_FADE_DAYS - 1; i++) G.dayTick();
    ck('rubbleIsStillThereTheDayBefore', S.map.terrain[idx(hx, hy)] === T.RUIN,
      `day ${CFG.RUIN_FADE_DAYS - 1}`);
    G.dayTick();
    ck('andItIsGrassOnTheTwentiethDay', S.map.terrain[idx(hx, hy)] === T.GRASS,
      `day ${CFG.RUIN_FADE_DAYS}`);
    // an old save that scheduled its rubble on the 60-day clock is brought over
    const save = JSON.parse(G.saveJSON());
    const j = idx(hx, hy);
    save.map.terrain[j] = T.RUIN;
    save.map.decay = save.map.decay || {};
    save.map.decay[j] = save.day + CFG.RUIN_DECAY_DAYS;          // the old 60-day schedule
    save.map.terrain[idx(hx + 2, hy)] = T.STUMPS;
    save.map.decay[idx(hx + 2, hy)] = save.day + CFG.RUIN_DECAY_DAYS * 2;
    G.loadJSON(JSON.stringify(save));
    ck('legacyRubbleIsBroughtOntoTheShortClock',
      S.map.decay[j] === S.day + CFG.RUIN_FADE_DAYS, `due day ${S.map.decay[j]} of ${S.day}`);
    ck('andLegacyRegrowthIsLeftAlone',
      S.map.decay[idx(hx + 2, hy)] === S.day + CFG.RUIN_DECAY_DAYS * 2, 'felled woods keep their long clock');
  }

  // ---- 4. legacy saves: an old pending ore entry must not fire ----
  {
    G.newGame('ore-b', 'moderate', 'large'); S.paused = true;
    // (an open tile, and the chief stood down: in this world the spot is his town's, and he built a house on the scar)
    const o = MapGen.findNear(25, 25, 20, (x, y) => S.map.terrain[idx(x, y)] === T.GRASS && !Bld.at(x, y)), daily = AI.daily;
    S.map.terrain[idx(o.x, o.y)] = T.PEBBLES;
    S.map.decay[idx(o.x, o.y)] = S.day + 1;        // written by a build that still regrew ore
    AI.daily = () => {};
    try { G.dayTick(); G.dayTick(); } finally { AI.daily = daily; }
    ck('legacyOreEntryIsDroppedNotHonoured',
      S.map.terrain[idx(o.x, o.y)] === T.PEBBLES && S.map.decay[idx(o.x, o.y)] === undefined,
      'the scar stays and the stale entry is cleared');
  }

  return { res, fails };
});
console.log(JSON.stringify(out.res, null, 1));
console.log(out.fails.length ? 'FAILURES: ' + out.fails.join(', ') : 'ALL ORE-FINITE CHECKS PASS');
console.log('errors:', errs.filter(e => !/supabase|fetch|TUNNEL|net::/.test(e)));
await b.close();
process.exit(out.fails.length ? 1 : 0);
