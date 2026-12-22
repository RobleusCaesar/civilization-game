/* WILDERNESS RELICS CONTRACT (js/relics.js) — the works of a vanished
   people hidden in the wild, found by exploring, purely additive. Thirty,
   ten each big, medium and small (build 242): a large or extra-large board
   hides one big and one small, the smallest board one medium.

   1. THE MAP IS UNTOUCHED: tile data is bit-identical with relics on and
      off, and placement itself writes nothing — pinned the same way the
      formation tracer is.
   2. DETERMINISTIC: the same seed hides the same relic in the same place,
      and placement draws NOTHING from the run's RNG (cards deal the same).
   3. DISCOVERY grants exactly once — rolled in the reward table's range
      (gold on its own smaller scale), granted at the first honest fog
      reveal, never under the dev x-ray (G.freeVis), never in the title
      demo, and never again after a save/reload round-trip.
   4. THE AI IS BLIND: its world-model reads (land reach, assault probe) are
      identical with the relic present and absent.
   5. MANNERS: deep wilderness, off the edge margin, never on or beside a
      resource node, base terrain per def.
   6. A 404 falls back to the procedural placeholder; the relic draws only
      once explored, and marks the minimap only once found.
   7. THE THIRTY: ten of each size, each with its art on disk at its true
      size (footprint width × 128, taller than its footprint as the thing
      really is), every kind of find paying what it says (goods, people, a
      herd, a boat, a blessing, a chart, a vision), on one draw.

   Run after touching js/relics.js, G.newGame's relic call, the
   updateVisibility discovery hook, Assets.setRelicArt, or the ?dev=1
   relic routing.

     node tests/relics.mjs      # exits non-zero on any regression */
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

  // ---- 1. the map is untouched ----
  {
    Screens._demo = false;
    G.newGame('rq1', 'moderate', 'large');
    const withRelic = S.map.terrain.slice();
    // a relic that IS a mountain (the Twin Kings) raises its own footprint: those tiles alone may differ
    const raised = new Set();
    for (const r of [S.relic, S.relic2]) if (r && Relics.DEFS[r.key].raise)
      for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) raised.add(MapGen.idx(r.x + dx, r.y + dy));
    const cardsWith = JSON.stringify(S.draft && S.draft.player && S.draft.player.cards);
    Relics.MAX_PER_MAP = 0;
    G.newGame('rq1', 'moderate', 'large');
    const withoutRelic = S.map.terrain.slice();
    const cardsWithout = JSON.stringify(S.draft && S.draft.player && S.draft.player.cards);
    Relics.MAX_PER_MAP = 1;
    let same = withRelic.length === withoutRelic.length;
    for (let i = 0; same && i < withRelic.length; i++)
      if (withRelic[i] !== withoutRelic[i] && !(raised.has(i) && withRelic[i] === T.MOUNTAIN)) same = false;
    ck('tileDataIsBitIdenticalOnAndOff', same, withRelic.length + ' tiles compared' + (raised.size ? ', ' + raised.size + ' raised as mountain' : ''));
    ck('andNoRelicExistsWhenTunedOff', true, '');   // (asserted properly below — MAX 0 leaves S.relic null)
    ck('theRunsOwnRngIsUntouched', cardsWith === cardsWithout,
      'the card deal is the canary for a stray draw');
    // placement itself writes nothing: re-run it on the standing map
    const before = S.map.terrain.slice();
    Relics.place();
    const raised2 = new Set();
    for (const r of [S.relic, S.relic2]) if (r && Relics.DEFS[r.key].raise)
      for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) raised2.add(MapGen.idx(r.x + dx, r.y + dy));
    let same2 = true;
    for (let i = 0; i < before.length; i++)
      if (before[i] !== S.map.terrain[i] && !(raised2.has(i) && S.map.terrain[i] === T.MOUNTAIN)) { same2 = false; break; }
    ck('placementWritesNothing', same2, 'but a raised mountain under its own relic');
  }

  // ---- 2. deterministic from the seed ----
  {
    G.newGame('rq2', 'moderate', 'large');
    const a = S.relic && `${S.relic.key}@${S.relic.x},${S.relic.y}`;
    G.newGame('rq2', 'moderate', 'large');
    const b2 = S.relic && `${S.relic.key}@${S.relic.x},${S.relic.y}`;
    ck('theSameSeedHidesTheSameRelic', !!a && a === b2, a || 'no relic on rq2');
    Relics.MAX_PER_MAP = 0;
    G.newGame('rq2', 'moderate', 'large');
    ck('tunedToZeroPlacesNothing', S.relic === null, '');
    Relics.MAX_PER_MAP = 1;
  }

  // ---- 3. discovery: once, in range, honest, persistent ----
  {
    // find a seed whose relic pays GOLD too, so both scales are exercised
    let goldSeed = null;
    for (let i = 0; i < 40 && !goldSeed; i++) {
      G.newGame('rg' + i, 'moderate', 'large');
      if ([S.relic, S.relic2].some(r => r && Relics.DEFS[r.key].give.res && Relics.DEFS[r.key].give.res.gold)) goldSeed = 'rg' + i;
    }
    // a world whose main relic's find holds GOODS (most do; some hold people)
    let gSeed = 'rq3';
    for (let i = 0; i < 40; i++) {
      G.newGame('rq3' + (i ? '-' + i : ''), 'moderate', 'large');
      const g0 = S.relic && Relics.DEFS[S.relic.key].give;
      if (g0 && g0.res && !g0.bless && !g0.units) { gSeed = 'rq3' + (i ? '-' + i : ''); break; }
    }
    G.newGame(gSeed, 'moderate', 'large');
    S.relic2 = null;
    Screens._demo = false; Screens.show('playing'); S.paused = true;
    // finish the draft the way a real game does — an unfinished one is
    // auto-resolved by loadJSON (Cards.pick applies the origin's own grant),
    // which would read as a phantom resource jump across the reload below
    if (S.draft && !S.draft.done && window.Cards) Cards.pick(0);
    const r = S.relic;
    ck('aRelicToFind', !!r, r ? r.key : 'rq3 rolled none — pick another seed');
    const def = Relics.DEFS[r.key], good = Object.keys(def.give.res)[0], range = def.give.res[good];
    // the dev x-ray is not exploration
    G.freeVis = true; G.updateVisibility();
    ck('theXRayFindsNothing', !r.found, '');
    G.freeVis = false;
    // …an honest reveal is
    const u = S.units.find(z => z.owner === 'P' && Units.isVillager(z));
    u.x = r.x + 0.5; u.y = r.y + 0.5; u.task = null; u.path = null;
    const before = S.res[good];
    G.updateVisibility();
    ck('theFirstRevealGrantsOnce', r.found > 0 && S.res[good] === before + r.amount,
      `+${r.amount} ${good}`);
    ck('theRollLandsInItsRange', r.amount >= range[0] && r.amount <= range[1],
      `${r.amount} in [${range[0]}, ${range[1]}]`);
    ck('goldKeepsItsOwnSmallerScale',
      Relics.REWARD.gold[1] < Relics.REWARD.stone[0] + Relics.REWARD.stone[1] - Relics.REWARD.gold[1] &&
      Relics.REWARD.gold[0] === 20 && Relics.REWARD.gold[1] === 60 && Relics.REWARD.stone[1] === 150,
      `gold [${Relics.REWARD.gold}] vs stone [${Relics.REWARD.stone}]` + (goldSeed ? ` (gold relic on ${goldSeed})` : ''));
    // a second reveal pass grants nothing more
    const after = S.res[good];
    G.updateVisibility();
    ck('aSecondLookPaysNothing', S.res[good] === after, '');
    // …and neither does a reload
    const json = G.saveJSON();
    G.loadJSON(json);
    G.updateVisibility();
    ck('theFindRidesInTheSave', S.relic.found === r.found && S.relic.amount === r.amount &&
      S.res[good] === after, '');
    ck('andStaysTappableForever', Relics.hitAt(S.relic.x, S.relic.y) === true, '');
    ck('theChronicleNamesTheFind', S.log.some(l => l.msg.indexOf(def.name) >= 0), '');
  }

  // ---- 4. the AI is blind to it ----
  {
    G.newGame('rq3', 'moderate', 'large');
    Screens._demo = false; S.paused = true;
    // the standing test idiom: the AI knows the player's hall and is committed
    const ptc = Bld.tcOf('P');
    S.ai.knownB = S.ai.knownB || {};
    S.ai.knownB[MapGen.idx(ptc.x, ptc.y)] = { key: 'tc', level: ptc.level, owner: 'P', x: ptc.x, y: ptc.y, seen: S.day };
    S.ai.posture = 'PUSH';
    const read = AI.assess();
    /* a relic is walled ground now (build 275), so the AI walks round it as it
       walks round a house: its ground differs by the relic's own walls and
       nothing else — no ground beyond them is lost to it */
    Bld._block = null;
    const walls = new Set(Relics.solidTiles());
    const reachWith = AI.aiLandReach().slice();
    const ctxWith = JSON.stringify(AI.probeAssault(read));
    const saved = S.relic, saved2 = S.relic2;
    S.relic = null; S.relic2 = null; Bld._block = null;
    const reachWithout = AI.aiLandReach().slice();
    const ctxWithout = JSON.stringify(AI.probeAssault(read));
    S.relic = saved; S.relic2 = saved2; Bld._block = null;
    let same = reachWith.length === reachWithout.length, off = 0;
    for (let i = 0; same && i < reachWith.length; i++) if (reachWith[i] !== reachWithout[i]) { if (walls.has(i)) off++; else same = false; }
    ck('theAisGroundIsUnchanged', same, 'land reach the same but the relic\'s own ' + off + ' walled tiles');
    ck('theAisWarReadIsUnchanged', ctxWith === ctxWithout, '');
  }

  // ---- 5. manners, across a sweep ----
  {
    const NODE = { [T.FOREST]: 1, [T.HILLS]: 1, [T.FERTILE]: 1, [T.GOLDORE]: 1 };
    let placed = 0, none = 0, bad = '';
    const keys = {};
    for (let i = 0; i < 14; i++) {
      G.newGame('rs' + i, i % 2 ? 'hard' : 'moderate', i % 3 ? 'large' : 'xlarge');
      if (!S.relic) { none++; continue; }
      placed++;
      /* NO WALLED RELIC CUTS THE MAP (build 275): every tile a hand could walk
         to from the hall's doorstep with the relics gone, it still can, but
         the relics' own walls */
      {
        const walls = new Set(Relics.solidTiles());
        const doors = Units.homeSteps ? Units.homeSteps('P') : [{ x: S.map.spawns.player.x, y: S.map.spawns.player.y + 2 }];
        Bld._block = null;
        const withR = Path.reachFrom(doors, false, 'P');
        const sv = [S.relic, S.relic2]; S.relic = null; S.relic2 = null; Bld._block = null;
        const without = Path.reachFrom(doors, false, 'P');
        S.relic = sv[0]; S.relic2 = sv[1]; Bld._block = null;
        const inR = (m, i) => m && (m.has ? m.has(i) : m[i]);
        for (let k = 0; k < CFG.W * CFG.H; k++)
          if (inR(without, k) && !inR(withR, k) && !walls.has(k)) { bad = bad || `rs${i} a relic cuts the map at ${k % CFG.W},${(k / CFG.W) | 0}`; break; }
      }
      for (const r of [S.relic, S.relic2]) { if (!r) continue;
      keys[r.key] = (keys[r.key] || 0) + 1;
      const d = Relics.DEFS[r.key];
      const P0 = S.map.spawns.player, A0 = S.map.spawns.ai;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      const deepMin = Relics.DEEP[d.tier][Relics.DEEP[d.tier].length - 1] * Math.min(1, CFG.W / 55);
      if (Math.hypot(cx - P0.x, cy - P0.y) < deepMin || Math.hypot(cx - A0.x, cy - A0.y) < deepMin)
        bad = bad || `rs${i} ${r.key} on a doorstep`;
      if (r.x < 3 || r.y < 3 || r.x + r.w > CFG.W - 3 || r.y + r.h > CFG.H - 3 || r.y - Relics.riseTiles(d) < 1)
        bad = bad || `rs${i} ${r.key} on the rim`;
      for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) {
        const v = S.map.terrain[MapGen.idx(r.x + dx, r.y + dy)];
        const cols = d.raise && d.raise.cols ? d.raise.cols : [0, r.w];
        if (d.raise && dx >= cols[0] && dx < cols[1]) { if (v !== T.MOUNTAIN) bad = bad || `rs${i} ${r.key} not raised as mountain`; continue; }
        if (d.base === 'span') {
          const end = dx === 0 || dx === r.w - 1;
          if (end ? v !== T.GRASS : (v !== T.GRASS && v !== T.WATER)) bad = bad || `rs${i} ${r.key} not across water`;
          continue;
        }
        const baseT = d.base === 'water' || (d.base === 'shore' && dy === r.h - 1) ? T.WATER : T.GRASS;
        if (v !== baseT) bad = bad || `rs${i} ${r.key} off its ground`;
      }
      // a monument cut into a mountain has the mountain at its back
      if (d.backTo) {
        let m = 0;
        for (let dy = 1; dy <= d.backTo.rows; dy++) for (let dx = 0; dx < r.w; dx++)
          if (S.map.terrain[MapGen.idx(r.x + dx, r.y - dy)] === d.backTo.t) m++;
        if (d.backTo.n && m < d.backTo.n) bad = bad || `rs${i} ${r.key} with no mountain at its back`;
      }
      for (let dy = d.backTo ? 0 : -1; dy <= r.h; dy++) for (let dx = -1; dx <= r.w; dx++) {
        const nx = r.x + dx, ny = r.y + dy;
        if (MapGen.inB(nx, ny) && NODE[S.map.terrain[MapGen.idx(nx, ny)]])
          bad = bad || `rs${i} ${r.key} crowding a resource node`;
      }
      }
    }
    const dist = Object.entries(keys).map(([k, n]) => `${k}:${n}`).join(' ');
    ck('everyPlacedRelicKeepsItsManners', bad === '', bad || `${placed} placed, ${none} maps kept their secret — ${dist}`);
    ck('mostMapsHideOne', placed >= 10, `${placed}/14`);
  }

  // ---- 6. art: the 404 placeholder, the fog gate, the minimap pip ----
  // Hand art now SHIPS for some relics, and on file:// a loaded PNG is
  // TAINTED — drawing it would poison every getImageData below. This
  // section is about the 404 path and the draw gates, so the hand art is
  // stashed away for its duration: the placeholder path is what's pinned.
  {
    G.newGame('rq3', 'moderate', 'large');
    Screens._demo = false; S.paused = true;
    const savedArt = Assets.relicArt;
    Assets.relicArt = {};
    const r = S.relic;
    const ph = Relics.art(r.key);
    ck('a404StandsAPlaceholderUp', ph instanceof HTMLCanvasElement && ph.width === r.w * 32,
      ph.width + 'x' + ph.height + ' procedural stand-in');
    const px = (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 10) n++; return n;
    };
    const scratch = document.createElement('canvas');
    scratch.width = scratch.height = 256;
    const sg = scratch.getContext('2d');
    sg.translate(-r.x * CFG.TILE + 32, -r.y * CFG.TILE + 32);
    Relics.draw(sg);
    ck('unexploredGroundShowsNothing', px(scratch) === 0, 'the fog keeps its secret');
    for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++)
      S.map.explored[MapGen.idx(r.x + dx, r.y + dy)] = 1;
    Relics.draw(sg);
    ck('exploredGroundShowsTheRelic', px(scratch) > 200, px(scratch) + ' px drawn');
    // the minimap pip waits for the FIND, then stands forever
    const mini = document.createElement('canvas'); mini.width = mini.height = CFG.W * 2;
    const mg = mini.getContext('2d');
    Relics.drawMini(mg);
    ck('noPipBeforeTheFind', px(mini) === 0, '');
    r.found = 12; r.amount = 77;
    Relics.drawMini(mg);
    ck('aFoundRelicMarksTheMinimap', px(mini) > 0, '');
    // …and the ?dev=1 router knows the convention (footprint must match the def)
    const d = Relics.DEFS[r.key];
    ck('theDevRouterKnowsRelicFilenames',
      (DevArt.parseName(`relic-${d.w}x${d.h}-${r.key}-a.png`) || {}).kind === 'relic' &&
      DevArt.parseName(`relic-${d.w + 1}x${d.h}-${r.key}-a.png`) === null &&
      DevArt.parseName('relic-2x2-atlantis-a.png') === null, '');
    Assets.relicArt = savedArt;
    // …and where hand art DID ship, the loader holds it at the footprint width
    const shipped = Object.keys(Assets.relicArt || {});
    ck('shippedRelicArtKeepsItsFootprint',
      shipped.every(k => Assets.relicArt[k].width === Relics.DEFS[k].w * Assets.FORMATION_PX),
      shipped.length ? shipped.join(', ') : 'no relic art shipped yet');
  }

  // ---- 7. the thirty: sizes, boards, every kind of find ----
  {
    // a FORM (the aqueduct cut out of a range, either way round) is the
    // relic it is a form of, never a thirty-first
    const all = Object.values(Relics.DEFS), defs = all.filter(d => !d.form), by = t => defs.filter(d => d.tier === t).length;
    ck('thirtyRelicsTenOfEachSize', defs.length === 30 && by('big') === 10 && by('medium') === 10 && by('small') === 10,
      `${defs.length}: ${by('big')} big, ${by('medium')} medium, ${by('small')} small`);
    ck('everyRelicSaysWhatItHolds', all.every(d => d.give && Object.keys(d.give).length && d.flavor && d.flavor.length > 60), '');
    let bigOk = 0, bigN = 0, apartOk = true, kinds = {};
    for (let i = 0; i < 8; i++) {
      G.newGame('rb' + i, 'moderate', i % 2 ? 'large' : 'xlarge');
      bigN++;
      if (S.relic && Relics.DEFS[S.relic.key].tier === 'big' && S.relic2 && Relics.DEFS[S.relic2.key].tier === 'small') bigOk++;
      if (S.relic && S.relic2 && Math.hypot(S.relic.x - S.relic2.x, S.relic.y - S.relic2.y) < Relics.APART - 6) apartOk = false;
      if (S.relic) kinds[S.relic.key] = 1;
    }
    ck('aBigBoardHidesABigAndASmall', bigOk >= 7 && apartOk, `${bigOk}/${bigN}, ${Object.keys(kinds).length} kinds of big`);
    let medOk = 0;
    for (let i = 0; i < 8; i++) {
      G.newGame('rm' + i, 'moderate', 'medium');
      if (S.relic && Relics.DEFS[S.relic.key].tier !== 'big' && !S.relic2) medOk++;
    }
    ck('theSmallestBoardHidesOneMedium', medOk >= 7, `${medOk}/8`);
    // every kind of find, granted on the same ground of one world
    G.newGame('rq3', 'moderate', 'large');
    Screens._demo = false; S.paused = true;
    if (S.draft && !S.draft.done && window.Cards) Cards.pick(0);
    const tc0 = Bld.tcOf('P');
    const spot = MapGen.findNear(tc0.x + 6, tc0.y + 6, 12, (x, y) => S.map.terrain[MapGen.idx(x, y)] === T.GRASS && Path.passable(x, y, 'P') && !Bld.at(x, y));
    const water = (() => { for (let r = 1; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = spot.x + dx, y = spot.y + dy;
      if (MapGen.onBoard(x, y) && S.map.terrain[MapGen.idx(x, y)] === T.WATER) return { x, y }; } return null; })();
    const bad = [];
    const count = (kind, owner) => S.units.filter(u => u.kind === kind && u.owner === owner).length;
    for (const d of all) {
      const at = (d.give.boat && water) ? { x: water.x, y: water.y } : spot;
      const r = { key: d.key, x: at.x, y: at.y, w: d.w, h: d.h, found: 0, amount: 0 };
      const res0 = Object.assign({}, S.res), u0 = {};
      for (const g of (d.give.units || [])) u0[g.kind] = count(g.kind, 'P');
      const h0 = d.give.herd ? count(d.give.herd.kind, 'W') : 0, b0 = d.give.boat ? count(d.give.boat, 'P') : 0;
      if (d.give.chart || d.give.vision) S.map.explored.fill(0);   // each chart on fresh dark
      const ex0 = S.map.explored.reduce((a, v) => a + v, 0);
      const rng0 = S.rngState;
      Relics.grant(r, Math.random);
      if (!r.found) bad.push(d.key + ' not found');
      if (S.rngState !== rng0) bad.push(d.key + ' drew the run\'s RNG on a card\'s roll');
      for (const good of Object.keys(d.give.res || {})) {
        const [lo, hi] = d.give.res[good], got = S.res[good] - res0[good];
        if (!(got >= lo && got <= hi) && !(d.give.bless && good === 'gold')) bad.push(`${d.key} ${good} +${got} not in [${lo},${hi}]`);
      }
      for (const g of (d.give.units || [])) if (count(g.kind, 'P') - u0[g.kind] !== g.n) bad.push(`${d.key} ${g.kind} ${count(g.kind, 'P') - u0[g.kind]}/${g.n}`);
      if (d.give.herd && count(d.give.herd.kind, 'W') - h0 !== d.give.herd.n) bad.push(`${d.key} herd ${count(d.give.herd.kind, 'W') - h0}`);
      if (d.give.boat && water && count(d.give.boat, 'P') - b0 !== 1) bad.push(`${d.key} boat`);
      if (d.give.chart && S.map.explored.reduce((a, v) => a + v, 0) <= ex0) bad.push(`${d.key} charted nothing`);
      if (d.give.bless && d.give.bless.days && !Deck.timed(d.give.bless.id)) bad.push(`${d.key} no ${d.give.bless.id}`);
      if (d.give.bless && d.give.bless.charges && !((Deck.run().charges || {})[d.give.bless.id] > 0)) bad.push(`${d.key} no charges`);
      if (d.give.vision) { const tc = Bld.tcOf('A'); if (tc && !S.map.explored[MapGen.idx(tc.x, tc.y)]) bad.push(`${d.key} saw no hall`); }
      if (!r.got) bad.push(d.key + ' says nothing');
    }
    ck('everyKindOfFindPaysWhatItSays', bad.length === 0, bad.slice(0, 6).join('; ') || `${all.length} finds, water ${water ? 'near' : 'none'}`);
    // on foot the find draws ONE number of the run's and no more
    const d = Relics.DEFS.lostcity, r = { key: 'lostcity', x: spot.x, y: spot.y, w: d.w, h: d.h, found: 0, amount: 0 };
    const st0 = S.rngState; G.rand(); const st1 = S.rngState; S.rngState = st0;
    Relics.grant(r);
    ck('onFootTheFindDrawsOneNumber', S.rngState === st1, '');
    // …and the art is fetched for the relics a world hides, never at boot
    ck('theArtIsAskedForTheRelicsAWorldHides', !!(Assets._relicAsked && Assets._relicAsked[S.relic && S.relic.key]), '');
  }

  return { res, fails };
});

// ---- the land a relic stands in: painted a slice a frame, the same either way ----
{
  const g = await p.evaluate(async () => {
    const res = {}, fails = [];
    const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
    Screens._demo = false;
    G.newGame('rq-ground', 'moderate', 'xlarge');
    // ---- a relic that IS a mountain raises its footprint, and the kit leaves it the rock ----
    {
      const dk = Relics.DEFS.sentinels;
      let sp = null;
      for (const deep of [16, 10, 6, 2]) { sp = Relics._site(dk, mulberry32(11), deep, null); if (sp) break; }
      ck('theTwinKingsFindAPlace', !!sp, '');
      if (sp) {
        const before = S.map.terrain.slice();
        S.relic = { key: 'sentinels', x: sp.x, y: sp.y, w: dk.w, h: dk.h, found: 0, amount: 0 }; S.relic2 = null;
        Relics.raiseGround(S.relic, S.map);
        let raisedAll = true, other = 0;
        for (let i = 0; i < before.length; i++) {
          const x = i % CFG.W, y = (i / CFG.W) | 0, inF = x >= sp.x && x < sp.x + dk.w && y >= sp.y && y < sp.y + dk.h;
          if (inF && (S.map.terrain[i] !== T.MOUNTAIN || S.map.seenTerrain[i] !== T.MOUNTAIN || Path.passable(x, y, 'P'))) raisedAll = false;
          if (!inF && S.map.terrain[i] !== before[i]) other++;
        }
        ck('theKingsStandOnMountainNobodyWalksThrough', raisedAll && other === 0, other + ' other tiles moved');
        Relics.wantArt();
        for (let i = 0; i < 100 && !(Assets.relicArt.sentinels && Assets.relicArt.sentinels.width); i++) await new Promise(r => setTimeout(r, 100));
        const mt = R.mtnTerr(), k0 = MapGen.idx(sp.x, sp.y);
        ck('andTheMountainKitLeavesThemTheRock', mt[k0] !== T.MOUNTAIN && S.map.terrain[k0] === T.MOUNTAIN, '');
      }
      // and the aqueduct stands across water wherever it is seated
      const da = Relics.DEFS.aqueduct;
      let ok = 0, tried = 0, seated = 0;
      for (let s2 = 0; s2 < 12; s2++) {   // (four boards in ten hold a crossing: six was a thin look)
        G.newGame('rq-span' + s2, 'moderate', 'xlarge'); tried++;
        let at = null;
        for (const deep of [16, 10, 6, 2]) { at = Relics._site(da, mulberry32(5 + s2), deep, null); if (at) break; }
        if (!at) continue;
        seated++;
        const wt = (a, b) => S.map.terrain[MapGen.idx(a, b)] === T.WATER;
        let through = 0;
        for (let dx = 1; dx < da.w - 1; dx++)
          if (wt(at.x + dx, at.y) && wt(at.x + dx, at.y + 1) && (wt(at.x + dx, at.y - 1) || wt(at.x + dx, at.y + 2))) through++;
        const ends = [0, da.w - 1].every(dx => [0, 1].every(dy => S.map.terrain[MapGen.idx(at.x + dx, at.y + dy)] === T.GRASS));
        if (through >= 2 && ends) ok++;
      }
      ck('theAqueductStridesAcrossWater', seated >= 2 && ok === seated, ok + ' crossings of ' + seated + ' seated, ' + tried + ' worlds');
      /* …or is cut out of a range (operator, build 245: "how does the water
         get up there… butted up against other mountains"): its tunnel's
         columns are raised mountain, its arcade walled ground on the meadow,
         and the range it comes out of touches the raised rock */
      let mSeat = 0, mOk = 0, mWhy = '';
      for (let s2 = 0; s2 < 16 && mSeat < 3; s2++) {
        G.newGame('rq-mtn' + s2, 'moderate', s2 % 2 ? 'large' : 'xlarge');
        for (const key of ['aqueductm', 'aqueducte']) {
          const dm = Relics.DEFS[key];
          let at = null;
          for (const deep of [16, 10, 6, 2]) { at = Relics._site(dm, mulberry32(9 + s2), deep, null); if (at) break; }
          if (!at) continue;
          mSeat++;
          const before = S.map.terrain.slice(), [c0, c1] = dm.raise.cols;
          S.relic = { key, x: at.x, y: at.y, w: dm.w, h: dm.h, found: 0, amount: 0 }; S.relic2 = null;
          const raised = Relics.raiseGround(S.relic, S.map); Bld._block = null;
          let ok = raised, touch = 0;
          for (let dy = 0; dy < dm.h; dy++) for (let dx = 0; dx < dm.w; dx++) {
            const x = at.x + dx, y = at.y + dy, t = S.map.terrain[MapGen.idx(x, y)], inM = dx >= c0 && dx < c1;
            if (inM ? t !== T.MOUNTAIN : (t !== T.GRASS || Bld.blockAt(x, y) !== 4 || Bld.tileFree(x, y))) ok = false;
            if (Path.passable(x, y, 'P')) ok = false;
          }
          // the range: mountain that was there before, beside or behind the raised columns
          const mt = (a, b) => MapGen.inB(a, b) && before[MapGen.idx(a, b)] === T.MOUNTAIN;
          for (let dx = c0; dx < c1; dx++) { if (mt(at.x + dx, at.y - 1)) touch++; if (mt(at.x + dx, at.y)) touch++; }
          for (let dy = 0; dy < dm.h; dy++) if (mt(c0 > 0 ? at.x + c1 : at.x - 1, at.y + dy)) touch++;
          if (ok && touch >= dm.raise.back) mOk++; else mWhy = key + '@' + at.x + ',' + at.y + ' raised ' + raised + ' touch ' + touch;
          S.relic = null; Bld._block = null;
          break;
        }
      }
      ck('theMountainAqueductIsCutOutOfARange', mSeat >= 2 && mOk === mSeat, mWhy || (mOk + ' of ' + mSeat + ' seated'));
      G.newGame('rq-ground', 'moderate', 'xlarge');
    }
    const key = 'lostcity', d = Relics.DEFS[key];
    let spot = null;
    for (const deep of [16, 10, 6, 2]) { spot = Relics._site(d, mulberry32(7), deep, null); if (spot) break; }
    S.relic = { key, x: spot.x, y: spot.y, w: d.w, h: d.h, found: 1, amount: 0 }; S.relic2 = null;
    Relics.wantArt();
    for (let i = 0; i < 100 && !(Assets.relicArt[key] && Assets.relicArt[key].width); i++) await new Promise(r => setTimeout(r, 100));
    const v = Relics._view(S.relic, true);
    ck('aBigRelicsArtLands', !!v, '');
    if (!v) return { res, fails };
    /* ---- ITS STREETS ARE WALKED, ITS HOUSES ARE WALLS ---- */
    {
      Bld._block = null;
      const open = new Set(d.walk.map(([a, b]) => a + ',' + b));
      let walls = 0, wrong = [];
      for (let dy = 0; dy < d.h; dy++) for (let dx = 0; dx < d.w; dx++) {
        const x = spot.x + dx, y = spot.y + dy, o = open.has(dx + ',' + dy);
        if (o ? !Path.passable(x, y, 'P') : (Path.passable(x, y, 'P') || Bld.tileFree(x, y))) wrong.push(dx + ',' + dy);
        if (!o) walls++;
      }
      ck('theLostCitysStreetsAreWalkedAndItsHousesAreWalls', !wrong.length && walls === d.w * d.h - d.walk.length, wrong.join(' ') || walls + ' walled');
      // the street runs west to east, and down through the south gate (asked from the
      // street itself: a seat whose ring vouches for nothing is now one no wall of it cuts,
      // so the ground just past its west end may be a wood)
      const from = [{ x: spot.x, y: spot.y + 1 }];
      const reach = Path.reachFrom ? Path.reachFrom(from, false, 'P') : null;
      const has = (x, y) => reach && (reach.has ? reach.has(MapGen.idx(x, y)) : reach[MapGen.idx(x, y)]);
      ck('andTheStreetRunsThroughTheSouthGate', !!reach && has(spot.x + d.w - 1, spot.y + 1) && has(spot.x + 4, spot.y + d.h - 1) && !has(spot.x + 1, spot.y + 3),
        reach ? '' : 'no reach flood');
    }
    /* ---- AND A MAN IN THE SOUTH GATE IS UNDER ITS ARCH ---- */
    {
      const TL = CFG.TILE;
      for (let dy = 0; dy < d.h; dy++) for (let dx = 0; dx < d.w; dx++) S.map.explored[MapGen.idx(spot.x + dx, spot.y + dy)] = 1;
      const c = document.createElement('canvas'); c.width = 900; c.height = 700;
      const g = c.getContext('2d');
      const draw = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(1, 0, 0, 1, -spot.x * TL + 40, -(spot.y - 2) * TL); Relics.draw(g); };
      draw();
      // in the passage (between rows 3 and 4 of the street), and well south of the gate
      const man = { x: spot.x + 4.5, y: spot.y + 3.85, kind: 'villager', owner: 'P' };
      const far = { x: spot.x + 4.5, y: spot.y + 5.5, kind: 'villager', owner: 'P' };
      const behind = { x: spot.x + 4.5, y: spot.y + 3.5, kind: 'villager', owner: 'P' };
      const inPass = Relics.occlude(g, man), south = Relics.occlude(g, far), back = Relics.occlude(g, behind);
      // the passage itself is cut open: the front laid over him leaves its middle clear
      const f = Relics._fr && Relics._fr[0];
      let clear = false;
      if (f) {
        const q = f.cv.getContext('2d'), mid = q.getImageData(f.cv.width / 2 | 0, f.cv.height - 30, 1, 1).data, lintel = q.getImageData(f.cv.width / 2 | 0, 40, 1, 1).data;
        clear = mid[3] === 0 && lintel[3] === 255;
      }
      ck('aManInTheSouthGateWalksUnderItsArch', inPass === 1 && back === 1 && south === 0 && clear, `in ${inPass} behind ${back} south ${south} passage clear ${clear}`);
    }
    const bytes = gr => [gr.under, gr.front].map(c => c ? c.width + 'x' + c.height + ':' + c._ox + ',' + c._oy + ':' + Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data).reduce((h, x) => (h * 31 + x) | 0, 7) : 'none').join('|');
    Relics._gc = {}; Relics._jobs = {};
    const whole = Relics.ground(S.relic, v, true);
    const a = bytes(whole);
    Relics._gc = {}; Relics._jobs = {};
    let steps = 0, gr = null;
    while (!gr && steps < 2000) { Relics._spent = 0; gr = Relics.ground(S.relic, v); steps++; }
    ck('itsLandIsPaintedASliceAFrame', !!gr && steps > 3, steps + ' frames at ' + Relics.BUDGET_MS + ' ms');
    ck('andTheSlicesPaintWhatOneGoWould', !!gr && bytes(gr) === a, '');
    const W = Math.ceil((d.w + 14) * CFG.TILE * 2);
    ck('andEachLayerIsCutToWhatItHolds', whole.under && whole.under.width < W && (!whole.front || whole.front.width < whole.under.width), whole.under && (whole.under.width + ' / ' + W));
    const t0 = performance.now(); for (let i = 0; i < 50; i++) Relics.ground(S.relic, v);
    ck('andAPaintedRelicCostsNothingAFrame', (performance.now() - t0) / 50 < 0.5, ((performance.now() - t0) / 50).toFixed(3) + ' ms');
    /* ---- EVERY RELIC IS WALLED GROUND (operator, build 275: "you should have
       to work around these structures like all the other buildings. You
       shouldn't be able to walk on top of them") — its land tiles but its
       streets, never its water ---- */
    {
      const wrong = [];
      let seated = 0;
      for (const def of Object.values(Relics.DEFS)) {
        let sp = null;
        for (const deep of [16, 10, 6, 2, 0]) { sp = Relics._site(def, mulberry32(5), deep, null); if (sp) break; }
        if (!sp) continue;
        seated++;
        S.relic = { key: def.key, x: sp.x, y: sp.y, w: def.w, h: def.h, found: 0, amount: 0 }; S.relic2 = null;
        Bld._block = null;
        const open = new Set((def.walk || []).map(([a, b]) => a + ',' + b));
        for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
          const x = sp.x + dx, y = sp.y + dy, t = S.map.terrain[MapGen.idx(x, y)];
          if (t === T.WATER || t === T.MOAT) { if (Relics.solidAt(x, y)) wrong.push(def.key + ' water ' + dx + ',' + dy); continue; }
          if (open.has(dx + ',' + dy)) { if (!Path.passable(x, y, 'P')) wrong.push(def.key + ' street ' + dx + ',' + dy); continue; }
          if (Path.passable(x, y, 'P') || Path.passable(x, y, 'A') || Bld.tileFree(x, y)) wrong.push(def.key + ' ' + dx + ',' + dy);
        }
      }
      ck('everyRelicIsWalledGroundButItsStreets', !wrong.length && seated >= 25, wrong.slice(0, 6).join('; ') || seated + ' kinds seated');
    }
    /* ---- THE GATE OF KINGS IS WALKED THROUGH ITS ARCH (build 275) ---- */
    {
      const gd = Relics.DEFS.kingsgate;
      let sp = null;
      for (const deep of [16, 10, 6, 2, 0]) { sp = Relics._site(gd, mulberry32(11), deep, null); if (sp) break; }
      S.relic = { key: 'kingsgate', x: sp.x, y: sp.y, w: gd.w, h: gd.h, found: 1, amount: 0 }; S.relic2 = null;
      Bld._block = null;
      const row = dy => { let o = ''; for (let dx = 0; dx < gd.w; dx++) o += Path.passable(sp.x + dx, sp.y + dy, 'P') ? '.' : '#'; return o; };
      const reach = Path.reachFrom([{ x: sp.x + 3, y: sp.y + 1 }], false, 'P');
      const has = (x, y) => reach && (reach.has ? reach.has(MapGen.idx(x, y)) : reach[MapGen.idx(x, y)]);
      ck('theGateOfKingsIsWalkedThroughItsArchAlone', row(0) === '###.###' && row(1) === '###.###' && has(sp.x + 3, sp.y),
        row(0) + ' / ' + row(1));
      Relics.wantArt();
      for (let i = 0; i < 100 && !(Assets.relicArt.kingsgate && Assets.relicArt.kingsgate.width); i++) await new Promise(r => setTimeout(r, 100));
      const gv = Relics._view(S.relic, true);
      for (let dy = 0; dy < gd.h; dy++) for (let dx = 0; dx < gd.w; dx++) S.map.explored[MapGen.idx(sp.x + dx, sp.y + dy)] = 1;
      const TL = CFG.TILE, c = document.createElement('canvas'); c.width = 600; c.height = 500;
      const q = c.getContext('2d');
      q.setTransform(1, 0, 0, 1, -sp.x * TL + 40, -(sp.y - 3) * TL); Relics.draw(q);
      const man = dy => ({ x: sp.x + 3.5, y: sp.y + dy, kind: 'villager', owner: 'P' });
      // under the arch (row 0), in front of it (the rubble of row 1, and south of it), and behind it
      const under = Relics.occlude(q, man(0.5)), front = Relics.occlude(q, man(1.6)), south = Relics.occlude(q, man(2.5)), behind = Relics.occlude(q, man(-0.4));
      const f = Relics._fr && Relics._fr[0];
      let clear = false;
      if (f) {
        const fq = f.cv.getContext('2d');
        // the passage is cut out of the front, its arch is not
        const mid = fq.getImageData(f.cv.width * 0.54 | 0, f.cv.height - 20, 1, 1).data, wall = fq.getImageData(f.cv.width * 0.54 | 0, 150, 1, 1).data;
        clear = mid[3] === 0 && wall[3] === 255;
      }
      ck('andAManUnderItsArchIsDrawnUnderIt', !!gv && under === 1 && behind === 1 && front === 0 && south === 0 && clear,
        `under ${under} behind ${behind} front ${front} south ${south} passage clear ${clear}`);
    }
    /* ---- THE OLD ROAD LIES ON THE GROUND (build 282 — operator: "Soldiers were
       also appearing behind the old road. Also this old road is too big, should be
       slightly smaller and more faded"): nothing of it is laid after the people, a
       shrine's top still is (the control), and it is laid fainter than its art ---- */
    {
      const TL = CFG.TILE, lay = async key => {
        const d = Relics.DEFS[key]; let sp = null;
        for (const deep of [16, 10, 6, 2, 0]) { sp = Relics._site(d, mulberry32(7), deep, null); if (sp) break; }
        S.relic = { key, x: sp.x, y: sp.y, w: d.w, h: d.h, found: 1, amount: 0 }; S.relic2 = null; Bld._block = null; Relics.wantArt();
        for (let i = 0; i < 100 && !(Assets.relicArt[key] && Assets.relicArt[key].width); i++) await new Promise(r => setTimeout(r, 100));
        for (let dx = 0; dx < d.w; dx++) for (let dy = 0; dy < d.h; dy++) S.map.explored[MapGen.idx(sp.x + dx, sp.y + dy)] = 1;
        const v = Relics._view(S.relic, true); Relics.ground(S.relic, v, true);
        const c = document.createElement('canvas'); c.width = (d.w + 4) * TL; c.height = 6 * TL;
        const q = c.getContext('2d', { willReadFrequently: true }), px = () => q.getImageData(0, 0, c.width, c.height).data;
        const ground = () => { q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = '#5a8a3a'; q.fillRect(0, 0, c.width, c.height); q.setTransform(1, 0, 0, 1, -(sp.x - 2) * TL, -(sp.y - 4) * TL); };
        const off = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) n += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return n; };
        ground(); const bare = px(); Relics.draw(q); const laid = px(); Relics.drawUpper(q, Infinity); const after = px();
        const was = d.fade; d.fade = 1; ground(); Relics.draw(q); const whole = px(); if (was == null) delete d.fade; else d.fade = was;
        return { over: off(laid, after), mark: off(bare, laid), whole: off(bare, whole), rises: v.y < S.relic.y * TL };
      };
      const road = await lay('trackway'), stone = await lay('shrine'), d = Relics.DEFS.trackway;
      ck('nobodyIsBehindTheOldRoad', road.rises && road.over === 0 && stone.over > 0, `laid after the people: the road ${road.over}, a shrine's top ${stone.over}`);
      ck('andItIsSmallerAndFaded', d.w === 3 && d.h === 1 && road.mark > 0 && road.mark < road.whole * 0.75, `${d.w}x${d.h}, ${Math.round(100 * road.mark / road.whole)}% of its art's own strength`);
    }
    return { res, fails };
  });
  Object.assign(out.res, g.res); out.fails.push(...g.fails);
}

// ---- the art on disk: every relic, its true size ----
{
  const fs = await import('node:fs');
  const defs = await (async () => {
    const src = fs.readFileSync(join(root, 'js/relics.js'), 'utf8');
    const re = /(\w+): \{ key: '(\w+)', tier: '(\w+)',[^}]*?w: (\d+), h: (\d+)/g; const o = []; let m;
    while ((m = re.exec(src))) o.push({ key: m[2], tier: m[3], w: +m[4], h: +m[5] });
    return o;
  })();
  const rise = (() => {
    const src = fs.readFileSync(join(root, 'js/relics.js'), 'utf8');
    const m = /RISE: \{([^}]*)\}/.exec(src), o = {};
    if (m) for (const [, k, n] of m[1].matchAll(/(\w+): (\d+)/g)) o[k] = +n;
    return o;
  })();
  const bad = [];
  for (const d of defs) {
    const f = join(root, `assets/features/relic/relic-${d.w}x${d.h}-${d.key}-a.png`);
    if (!fs.existsSync(f)) { bad.push(d.key + ' missing'); continue; }
    const buf = fs.readFileSync(f), w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    if (w !== d.w * 128) bad.push(`${d.key} ${w} wide`);
    // a big relic stands up out of the land — but one that lies ON it (RISE 0:
    // a henge seen from above, a burned floor, a drowned street) is its footprint's height
    if (d.tier === 'big' && (rise[d.key] || 0) > 0 && h <= d.h * 128) bad.push(`${d.key} no taller than its footprint`);
    if (h > (d.h + (rise[d.key] || 0) + 1) * 128) bad.push(`${d.key} ${h} tall, past its rise`);
  }
  const forms = (fs.readFileSync(join(root, 'js/relics.js'), 'utf8').match(/\{ key: '\w+', tier: '\w+', form: '/g) || []).length;
  const n = defs.length - forms;
  out.res.everyRelicShipsItsArtAtTrueSize = (bad.length || n !== 30 ? 'FAIL — ' : 'PASS — ') + (bad.join('; ') || n + ' relics and ' + forms + ' forms');
  if (bad.length || n !== 30) out.fails.push('everyRelicShipsItsArtAtTrueSize');
}
for (const [k, v] of Object.entries(out.res)) console.log((v.startsWith('PASS') ? ' ' : '✗') + ' ' + k + ': ' + v);
const hard = errs.filter(e => !/supabase|fetch|TUNNEL|net::|429/.test(e));
if (hard.length) console.log('PAGE ERRORS:', hard.slice(0, 4));
await b.close();
if (out.fails.length || hard.length) { console.log('FAILURES: ' + (out.fails.join(', ') || 'pageerrors')); process.exit(1); }
console.log('ALL RELIC CHECKS PASS');
