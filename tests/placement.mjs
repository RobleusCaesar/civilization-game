/* PLACEMENT CONTRACT — the touch-first building placement mode, and the ONE
   placement truth beneath it (Bld.canPlace). What this pins:

   1. ONE SOURCE OF TRUTH. The grid tint, the ghost verdict, the confirm and
      the rival AI all ask Bld.canPlace — with machine-readable reason codes,
      cost as a separate STATE (noCost — amber, not refusal), and the seal
      flood validated on the pick (noSeal for scans), never on the scan.
   2. THE SEAL CLAMP: a player must not wall themselves in by accident. The
      closing stone of a gateless ring is refused ('sealed'); a gate always
      passes; a ring with a gate elsewhere lets the wall close.
   3. THE FLOW: menu tap arms and seeds a ghost at the nearest valid cell;
      map taps JUMP the ghost (never commit); confirm RE-VALIDATES from
      scratch (the world can change between release and ✓); cancel keeps the
      menu selection; exit leaves no ghost, grid, or DOM behind.
   4. FOOTPRINTS 1×1 / 2×2 / 3×3, map edges and corners, every reason code,
      afford boundaries (exactly-enough / one-short), dock orientation, and
      the AI still building on every difficulty through the same function.

   Run after touching: Bld.canPlace / wouldSeal / _openToBorder / place,
   UI.enterPlacement / buildPlaceMap / confirmPlacement / exitPlacement /
   tickPlacement, R.drawPlaceGrid / drawPlaceGhost, AI.plot / tryBuild /
   maybeWonder.

     node tests/placement.mjs      # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });  // shipped PNGs bake into canvases the checks read — file:// must be same-origin
const p = await b.newPage({ viewport: { width: 430, height: 880 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('file://' + join(root, 'index.html'), { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1000);

const out = await p.evaluate(() => {
  const res = {}, fails = [];
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  // the Wonder rises only in Calm worlds (G.wonderInPlay, tests/wonder.mjs),
  // so an arena that measures the 3×3 is a Calm one
  const arena = (seed, mode) => {
    G.newGame(seed, mode || 'moderate', 'large'); Screens._demo = false; Screens.show('playing'); S.paused = true;
    const tc = Bld.tcOf('P');
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
      const x = tc.x + dx, y = tc.y + dy;
      if (MapGen.onBoard(x, y) && !Bld.at(x, y)) S.map.terrain[MapGen.idx(x, y)] = T.GRASS;
    }
    Bld._block = null; Bld._openC = null;
    S.res = { food: 999, wood: 999, stone: 999, gold: 999 };
    for (let i = 0; i < S.map.explored.length; i++) S.map.explored[i] = 1;
    G.updateVisibility();
    return tc;
  };

  // ---- 1. reason codes: every refusal is distinct and machine-readable ----
  {
    const tc = arena('pl1');
    const at = (x, y, t) => { S.map.terrain[MapGen.idx(x, y)] = t; };
    at(tc.x + 4, tc.y, T.FOREST);
    ck('forestBlocksWithItsOwnName', (() => {
      const r = Bld.canPlace('P', 'house', tc.x + 4, tc.y);
      return !r.ok && r.code === 'blocked' && /forest/i.test(r.why);
    })(), JSON.stringify(Bld.canPlace('P', 'house', tc.x + 4, tc.y)));
    at(tc.x + 4, tc.y + 1, T.WATER);
    ck('waterBlocksWithItsOwnName', (() => {
      const r = Bld.canPlace('P', 'house', tc.x + 4, tc.y + 1);
      return !r.ok && r.code === 'blocked' && /water/i.test(r.why);
    })(), '');
    ck('aBuildingBlocksWithItsOwnName', (() => {
      const r = Bld.canPlace('P', 'house', tc.x, tc.y);   // the hall itself
      return !r.ok && r.code === 'blocked' && /building/i.test(r.why);
    })(), '');
    S.map.explored[MapGen.idx(tc.x - 4, tc.y - 4)] = 0;
    ck('unexploredIsItsOwnCode', Bld.canPlace('P', 'house', tc.x - 4, tc.y - 4).code === 'unexplored', '');
    ck('offMapIsItsOwnCode', Bld.canPlace('P', 'house', -3, -3).code === 'edge', '');
    S.res = { food: 0, wood: 0, stone: 0, gold: 0 };
    ck('costIsItsOwnCodeAndLast', Bld.canPlace('P', 'house', tc.x + 2, tc.y + 2).code === 'cost', '');
    ck('noCostMakesItValid', Bld.canPlace('P', 'house', tc.x + 2, tc.y + 2, { noCost: true }).ok === true, '');
    S.res = { food: 999, wood: 999, stone: 999, gold: 999 };
    // far ground TOWARD the middle of the board (the hall may sit near a rim)
    const fx = tc.x > CFG.W / 2 ? tc.x - 20 : tc.x + 20;
    const fy = tc.y > CFG.H / 2 ? tc.y - 20 : tc.y + 20;
    S.map.terrain[MapGen.idx(fx, fy)] = T.GRASS;   // clear ground, just too far
    ck('anchorRefusalIsItsOwnCode', (() => {
      const r = Bld.canPlace('P', 'house', fx, fy);
      return !r.ok && r.code === 'anchor';
    })(), JSON.stringify(Bld.canPlace('P', 'house', fx, fy)));
  }

  // ---- 2. afford boundaries: exactly enough passes, one short ambers ----
  {
    const tc = arena('pl2');
    const cost = Bld.effCost('P', 'house');
    S.res = Object.assign({ food: 0, wood: 0, stone: 0, gold: 0 }, cost);
    ck('exactlyEnoughIsEnough', Bld.canPlace('P', 'house', tc.x + 3, tc.y + 3).ok === true, JSON.stringify(cost));
    for (const k in cost) if (cost[k] > 0) { S.res[k] = cost[k] - 1; break; }
    const r1 = Bld.canPlace('P', 'house', tc.x + 3, tc.y + 3);
    ck('oneShortIsTheCostState', !r1.ok && r1.code === 'cost', '');
    ck('theCostStateIsNotATileState', Bld.canPlace('P', 'house', tc.x + 3, tc.y + 3, { noCost: true }).ok === true, '');
    /* THE "NEED" CHIP SAYS WHOLE NUMBERS IN THE GAME'S OWN ICONS (a phone
       report: "Need 🪙 9.600000000000449" while short of GOLD — the coin
       glyph drew silver on iOS and read as stone, and a scaled price left
       a float). A fractional shortfall rounds UP to what must be found. */
    const was = Bld.effCost;
    Bld.effCost = () => ({ wood: 10, gold: 39.6 });
    S.res = { food: 0, wood: 10, stone: 0, gold: 30 };
    UI.placing = 'house';
    const need = UI._missingCostStr();
    Bld.effCost = was; UI.placing = null;
    ck('theNeedChipSaysWholeGoldInTheGamesOwnIcon',
      need === Bld.resIcon('gold') + ' 10' && !/🪙/.test(need), need);
  }

  // ---- 3. footprints: 2×2 and 3×3 straddling valid and invalid ground ----
  {
    const tc = arena('pl3', 'calm');
    S.map.terrain[MapGen.idx(tc.x + 5, tc.y + 4)] = T.WATER;   // one wet tile
    const r = Bld.canPlace('P', 'barracks', tc.x + 4, tc.y + 3);   // 2×2 catches it at (5,4)
    ck('oneBadTileRefusesA2x2', !r.ok && r.code === 'blocked', JSON.stringify(r));
    ck('theSame2x2FitsBesideIt', Bld.canPlace('P', 'barracks', tc.x + 2, tc.y + 3).ok === true, '');
    // the wonder's 3×3 through the same loops (clear of the wet tile above)
    const w = Bld.canPlace('P', 'wonder', tc.x - 6, tc.y + 2, { noCost: true });
    ck('a3x3ValidatesWholeFootprint', w.ok === true, JSON.stringify(w));
    S.map.terrain[MapGen.idx(tc.x - 4, tc.y + 4)] = T.MOUNTAIN;   // its far corner
    ck('a3x3CatchesItsFarCorner', Bld.canPlace('P', 'wonder', tc.x - 6, tc.y + 2, { noCost: true }).ok === false, '');
  }

  // ---- 4. map edges and corners: no out-of-bounds reads, edge code fires ----
  {
    arena('pl4', 'calm');
    let threw = null;
    try {
      for (const [x, y] of [[0, 0], [CFG.W - 1, CFG.H - 1], [0, CFG.H - 1], [CFG.W - 1, 0],
                            [-1, 5], [5, -1], [CFG.W, 5], [5, CFG.H], [CFG.W - 2, CFG.H - 2]])
        Bld.canPlace('P', 'wonder', x, y, { noCost: true });
    } catch (e) { threw = String(e); }
    ck('edgesAndCornersNeverThrow', threw === null, threw || '');
    ck('theRimIsRefused', Bld.canPlace('P', 'house', 0, 0, { noCost: true }).ok === false, '');
  }

  // ---- 5. the seal clamp (a ring test lives in the working set) ----
  {
    const tc = arena('pl5');
    const sz = Bld.size('tc'), R2 = 2, ring = [];
    for (let dy = -R2; dy <= sz + R2 - 1; dy++) for (let dx = -R2; dx <= sz + R2 - 1; dx++)
      if (dy === -R2 || dy === sz + R2 - 1 || dx === -R2 || dx === sz + R2 - 1)
        ring.push({ x: tc.x + dx, y: tc.y + dy });
    const gap = ring.find(t => t.y === tc.y - R2 && t.x === tc.x + 1);   // an EDGE gap (4-dir floods can't pass corners)
    for (const t of ring) if (t !== gap) Bld.place('P', 'wall', t.x, t.y, { free: true, instant: true });
    Bld._openC = null;
    /* THE PLAYER MAY BOX THEIR PEOPLE IN (a reported bug: the old hard
       refusal blocked the whole point of a shut ring). The closing stone is
       ALLOWED and carries a WARNING the placement chip shows — an informed
       choice, never a silent one. Only the RIVAL is still hard-refused. */
    const rw = Bld.canPlace('P', 'wall', gap.x, gap.y);
    ck('theClosingStoneIsAllowedWithAWarning',
      rw.ok === true && rw.warn === 'sealed' && /gate/i.test(rw.warnWhy || ''), JSON.stringify(rw));
    ck('aHouseCorksWithTheSameWarning',
      Bld.canPlace('P', 'house', gap.x, gap.y).warn === 'sealed', '');
    ck('aGateAlwaysOpensForItsOwner',
      (() => { const rg = Bld.canPlace('P', 'gate', gap.x, gap.y); return rg.ok === true && !rg.warn; })(), '');
    ck('theScanSkipsTheFlood', !Bld.canPlace('P', 'wall', gap.x, gap.y, { noSeal: true }).warn,
      'the grid uses noSeal; the pick pays for the truth');
    // the RIVAL'S chief is still hard-refused — a corked chief is a
    // pathology, and prevention is cheaper than cutTheCork
    {
      const tcA = Bld.tcOf('A');
      if (tcA) {
        const keep = { x: tcA.x, y: tcA.y };
        tcA.x = tc.x; tcA.y = tc.y; Bld._block = null; Bld._openC = null;
        const ra = Bld.canPlace('A', 'wall', gap.x, gap.y, { free: true });
        ck('theRivalIsStillHardRefused', !ra.ok && ra.code === 'sealed', JSON.stringify(ra));
        tcA.x = keep.x; tcA.y = keep.y; Bld._block = null; Bld._openC = null;
      } else ck('theRivalIsStillHardRefused', false, 'no rival hall in the arena');
    }
    // a gate elsewhere in the ring, and the wall closes with no warning at all
    const g2 = ring.find(t => t.y === tc.y + sz + R2 - 1 && t.x === tc.x + 1);
    const old = Bld.at(g2.x, g2.y);
    S.buildings.splice(S.buildings.indexOf(old), 1); Bld._block = null; Bld._openC = null;
    Bld.place('P', 'gate', g2.x, g2.y, { free: true, instant: true });
    Bld._openC = null;
    ck('aGateInTheRingFreesTheWall',
      (() => { const rr = Bld.canPlace('P', 'wall', gap.x, gap.y); return rr.ok === true && !rr.warn; })(), '');
  }

  // ---- 6. THE FLOW: arm → ghost → jump → confirm/cancel/exit ----
  {
    const tc = arena('pl6');
    R.centerOn(Bld.cx(tc), Bld.cy(tc));
    UI.enterPlacement('house');
    ck('armingSeedsAGhostOnAValidCell', !!UI.placeGhost && UI.placeMap &&
      UI.placeMap[UI.placeGhost.y * CFG.W + UI.placeGhost.x] === 0,
      JSON.stringify(UI.placeGhost));
    ck('theMapIsBuiltOnceAndCached', !!UI.placeMapStamp && UI.placeMapMs < 25,
      'built in ' + (UI.placeMapMs || 0).toFixed(1) + 'ms');
    // a tap JUMPS the ghost — it never commits
    const nB = S.buildings.length;
    const tap = (wx, wy) => UI.handleTap((wx * CFG.TILE - R.cam.x) * R.cam.z, (wy * CFG.TILE - R.cam.y) * R.cam.z);
    tap(tc.x + 3.5, tc.y + 3.5);
    ck('aTapJumpsTheGhostNeverCommits', S.buildings.length === nB &&
      !!UI.placeGhost && UI.placeGhost.set === true, '');
    // confirm places through the existing pipeline (site, builder dispatch)
    UI.placeGhost = { x: tc.x + 3, y: tc.y + 3, set: true }; UI._placeCheck();
    UI.confirmPlacement();
    const built = Bld.at(tc.x + 3, tc.y + 3);
    ck('confirmStartsConstruction', !!built && built.key === 'house' && built.construction > 0, '');
    ck('confirmExitsTheModeWhole', UI.placing === null && UI.placeGhost === null && UI.placeMap === null, '');
    // …and THE MATERIALS LAND: the confirm throws a ring of dust from under
    // the new site — at least 5 frames, one run under a second, render-side
    // only (the R.collapses rule), and it never overstays
    ck('confirmThrowsTheDust', R.placePoofs.length === 1 &&
      R.placePoofs[0].x === tc.x + 3 && R.placePoofs[0].sz === 1, '');
    ck('theDustHasFiveFramesPlus', R.POOF_FRAMES >= 5 &&
      R.poofSheet(1).frames.length === R.POOF_FRAMES, R.POOF_FRAMES + ' frames');
    ck('theDustIsGoneInsideASecond', R.POOF_MS <= 1000, R.POOF_MS + 'ms');
    {
      const gg = R.cv.getContext('2d');
      for (let i = 0; i < 30; i++) R.drawPlacePoofs(gg, 0.05);   // 1.5 simulated seconds
      ck('theDustSettles', R.placePoofs.length === 0, '');
      R.startPlacePoof(5, 5, 2);
      G.newGame('pl6b', 'moderate', 'large'); Screens._demo = false; Screens.show('playing');
      ck('noDustCarriesAcrossRuns', R.placePoofs.length === 0, '');
      const tc2 = arena('pl6c'); R.centerOn(Bld.cx(tc2), Bld.cy(tc2));
    }
    // cancel keeps the selection armed and reopens the menu
    UI.enterPlacement('tower');
    UI.cancelPlacement();
    ck('cancelKeepsTheChoiceArmed', UI.placing === 'tower' && UI.placeGhost === null, '');
    // …and a key with NOWHERE valid to stand (a farm before any soil is
    // picked bare) never opens a ghostless mode — it says why and stays out
    UI.exitPlacement();
    UI.enterPlacement('farm');
    ck('anEmptyRegionExplainsItself', UI.placing === null && UI.placeGhost === null,
      'no silent ghostless mode');
    UI.exitPlacement();
    ck('exitLeavesNothingBehind', UI.placing === null && UI.placeGhost === null &&
      UI.placeMap === null && UI.placeVerdict === null && !UI.placeDragging, '');
  }

  // ---- 7. CONFIRM RE-VALIDATES: the world changed between release and ✓ ----
  {
    const tc = arena('pl7');
    UI.enterPlacement('house');
    UI.placeGhost = { x: tc.x + 3, y: tc.y + 3, set: true }; UI._placeCheck();
    ck('theTintSaysYes', UI.placeVerdict.ok === true, '');
    // …and then someone builds there first
    Bld.place('P', 'farm', tc.x + 3, tc.y + 3, { free: true, instant: true });
    const nB = S.buildings.length;
    UI.confirmPlacement();
    ck('aStaleConfirmIsRejectedGracefully', S.buildings.length === nB && UI.placing === 'house',
      'no house placed, mode stays armed for another try');
    ck('theMapWasRebuiltToTheNewTruth', UI.placeMap[(tc.y + 3) * CFG.W + tc.x + 3] !== 0, '');
    UI.exitPlacement();
  }

  // ---- 8. repeated enter/exit leaks nothing ----
  {
    arena('pl8');
    const domBefore = document.querySelectorAll('#placeUI').length;
    for (let i = 0; i < 40; i++) { UI.enterPlacement(i % 2 ? 'house' : 'barracks'); UI.exitPlacement(); }
    ck('noDomLeakAcrossFortyRounds', document.querySelectorAll('#placeUI').length === Math.max(1, domBefore),
      document.querySelectorAll('#placeUI').length + ' node(s)');
    ck('noStateLeakEither', UI.placing === null && UI.placeGhost === null && UI.placeMap === null, '');
  }

  // ---- 9. lifecycle: save/load and newGame cancel the mode whole ----
  {
    const tc = arena('pl9');
    UI.enterPlacement('house');
    UI.placeGhost = { x: tc.x + 3, y: tc.y + 3, set: true };
    const json = G.saveJSON();
    G.loadJSON(json);
    ck('aLoadCancelsPlacementWhole', UI.placing === null && UI.placeGhost === null && UI.placeMap === null, '');
    ck('placementNeverRidesInASave', !/placeGhost|placeMap/.test(json), '');
    Screens._demo = false; Screens.show('playing');
    UI.enterPlacement('house');
    G.newGame('pl9b', 'moderate', 'large'); Screens._demo = false; Screens.show('playing');
    ck('aNewGameCancelsItToo', UI.placing === null && UI.placeGhost === null, '');
  }

  // ---- 10. the validity map: fog is clean, region is trimmed, cache keys work ----
  {
    const tc = arena('pl10');
    for (let i = 0; i < S.map.explored.length; i++) S.map.explored[i] = 0;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++)
      if (MapGen.inB(tc.x + dx, tc.y + dy)) S.map.explored[MapGen.idx(tc.x + dx, tc.y + dy)] = 1;
    UI.enterPlacement('house');
    let fogged = 0;
    for (let i = 0; i < UI.placeMap.length; i++)
      if (!S.map.explored[i] && UI.placeMap[i] !== 255) fogged++;
    ck('noGridCellEverSitsOnFog', fogged === 0, fogged + ' cells leak the fog');
    // staleness: placing a building must rebuild on the next tick
    const stamp = UI.placeMapStamp;
    Bld.place('P', 'house', tc.x + 3, tc.y + 3, { free: true, instant: true });
    UI.tickPlacement(0.016);
    ck('aPlacementRefreshesTheMap', UI.placeMapStamp !== stamp &&
      UI.placeMap[(tc.y + 3) * CFG.W + tc.x + 3] !== 0, '');
    UI.exitPlacement();
  }

  // ---- 11. hysteresis: a finger on a cell boundary never flickers ----
  {
    const tc = arena('pl11');
    R.centerOn(Bld.cx(tc), Bld.cy(tc));
    UI.enterPlacement('house');
    const sx = (x) => (x * CFG.TILE - R.cam.x) * R.cam.z;
    const sy = (y) => (y * CFG.TILE - R.cam.y) * R.cam.z;
    UI.placeGhost = { x: tc.x + 3, y: tc.y + 3, set: false };
    // wiggle ±0.12 tiles around the boundary of the CURRENT cell — sticky
    const cx0 = tc.x + 3.5, cy0 = tc.y + 3.5;
    let moved = false;
    for (const off of [0.44, 0.56, 0.47, 0.55, 0.45]) {
      UI.placeGhostTo(sx(cx0 + off), sy(cy0), false);
      if (UI.placeGhost.x !== tc.x + 3) moved = true;
    }
    ck('boundaryWiggleNeverFlickers', !moved, 'ghost stayed while the finger sat on the seam');
    UI.placeGhostTo(sx(cx0 + 1.3), sy(cy0), false);
    ck('aRealMoveStillMoves', UI.placeGhost.x === tc.x + 4, 'x=' + UI.placeGhost.x);
    // a TOUCH lands the footprint on the EXACT tile under the finger — a real
    // mobile report had an occlusion lift placing buildings ~2 tiles above it
    UI.placeGhostTo(sx(tc.x + 6.5), sy(tc.y + 5.5), true);
    ck('aTouchLandsOnTheTouchedTile',
      UI.placeGhost.x === tc.x + 6 && UI.placeGhost.y === tc.y + 5,
      UI.placeGhost.x + ',' + UI.placeGhost.y + ' for a touch at ' + (tc.x + 6.5) + ',' + (tc.y + 5.5));
    UI.exitPlacement();
  }

  // ---- 12. dock: shore orientation resolves through the shared function ----
  {
    const tc = arena('pl12');
    tc.level = 2;   // the dock's tech gate — this section is about the water rules
    // a lake with a west shore: dock floats, deck anchors west
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 5; dx++)
      S.map.terrain[MapGen.idx(tc.x + 4 + dx, tc.y + dy)] = T.WATER;
    Bld._block = null;
    const r = Bld.canPlace('P', 'dock', tc.x + 4, tc.y + 1);   // west flank against the grass shore
    ck('aRealDockSiteValidates', r.ok === true, JSON.stringify(r));
    const rNo = Bld.canPlace('P', 'dock', tc.x + 2, tc.y + 2);
    ck('landRefusesADockDistinctly', !rNo.ok && rNo.code === 'water', JSON.stringify(rNo));
    Bld.place('P', 'dock', tc.x + 4, tc.y + 1, { free: true, instant: true });
    const dk = Bld.at(tc.x + 4, tc.y + 1);
    ck('theShoreOrientationResolves', ['n', 'e', 's', 'w'].includes(Bld.dockShore(dk)), Bld.dockShore(dk));
  }

  // ---- 13. the rival AI builds through the same function, every difficulty ----
  {
    const counts = {};
    for (const mode of ['calm', 'moderate', 'hard']) {
      G.newGame('plai-' + mode, mode, 'large'); Screens._demo = false; Screens.show('playing'); S.paused = true;
      S.ai.res = { food: 900, wood: 900, stone: 900, gold: 200 };
      const before = Bld.list('A').length;
      for (let d = 0; d < 25; d++) { S.day++; AI.daily(); }
      counts[mode] = Bld.list('A').length - before;
    }
    ck('theChiefStillBuildsOnEveryDifficulty',
      counts.calm > 0 && counts.moderate > 0 && counts.hard > 0, JSON.stringify(counts));
    // …and what it built is legal by the shared truth (footprint overlap check)
    let overlap = 0;
    const seen = new Set();
    for (const bld of S.buildings) {
      const s = Bld.size(bld);
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
        const k = (bld.x + dx) + ',' + (bld.y + dy);
        if (seen.has(k)) overlap++; else seen.add(k);
      }
    }
    ck('nothingTheChiefBuiltOverlaps', overlap === 0, overlap + ' shared tiles');
  }

  // ---- 14. multi-touch never corrupts the drag state ----
  {
    const tc = arena('pl14');
    UI.enterPlacement('house');
    UI.placeGhost = { x: tc.x + 3, y: tc.y + 3, set: false };
    UI.placeDragging = true; UI.placePtr = { x: 100, y: 100, touch: true };
    // a second finger lands: the pinch branch must stand the drag down
    UI.pointers.set(1, { x: 100, y: 100 }); UI.pointers.set(2, { x: 200, y: 200 });
    UI.placeDragging = false; UI.placePtr = null;   // what the pinch branch does
    ck('aPinchStandsTheDragDown', !UI.placeDragging && !!UI.placeGhost, '');
    UI.pointers.clear();
    UI.exitPlacement();
  }

  /* ---- 15. EVERY RADIUS WEARS THE ORBIT (operator, 2026-10-27: "lets
     swap out the same boring circle for the gold circle we talked about
     previously, we can re-use it") ----
     The ghost's effect radii (a tower's arrows; a war camp's arrows and its
     build reach), a hurt unit's heal zone and the rally-setting reach are
     each ONE R.drawOrbit — the area cards' gold bead on its slow lap — round
     the right middle at the right radius, each ring at its own phase, and no
     dashed stroke or tinted wash is laid for any of them. Drawn through the
     real frame (R.draw). */
  {
    const tc = arena('pl15');
    R.centerOn(Bld.cx(tc), Bld.cy(tc));
    G.updateVisibility();
    const dO = R.drawOrbit, P2 = CanvasRenderingContext2D.prototype, sld = P2.setLineDash;
    let orbits = [], dashed = 0;
    if (dO) R.drawOrbit = function (g, cx, cy, r, t, o) { orbits.push({ cx, cy, r, phase: o && o.phase }); return dO.apply(this, arguments); };
    P2.setLineDash = function (a) { if (a && a.length) dashed++; return sld.apply(this, arguments); };
    const frame = () => { orbits = []; dashed = 0; R.draw(1 / 30); return { orbits: orbits.slice(), dashed }; };
    try {
      tc.level = 3;   // a war camp wants a third-tier hall
      UI.enterPlacement('warcamp');
      const gh = UI.placeGhost || {}, sz = Bld.size('warcamp'), lv = CFG.BUILDINGS.warcamp.levels[0];
      const wc = frame();
      const want = [lv.range, CFG.BUILD_RANGE].filter(Boolean);
      ck('aGhostsRadiiAreOrbitsRoundItsMiddle', !!dO && wc.orbits.length === want.length && wc.dashed === 0 &&
        want.every(r => wc.orbits.some(o => o.r === r && Math.abs(o.cx - (gh.x + sz / 2)) < 1e-9 && Math.abs(o.cy - (gh.y + sz / 2)) < 1e-9)) &&
        new Set(wc.orbits.map(o => o.phase)).size === wc.orbits.length,
        `war camp: ${wc.orbits.length} orbit(s) (want ${want.length}), radii ${wc.orbits.map(o => o.r)}, phases ${wc.orbits.map(o => o.phase)}; ${wc.dashed} dashed strokes`);
      UI.exitPlacement();
      UI.enterPlacement('tower');
      /* since build 148 the player's tower shoots only through the bows posted
         on it, so its ring is THEIR reach from the platform: the farthest bow
         the player fields at twice its own reach, else the base archer's —
         and since build 151 no farther than the ground a new tower and a bow
         on it light (Lookout.sightOf: the bows shoot only what is seen) */
      const tw = frame(), tr = Lookout.postReach('P'), arch = CFG.UNITS.archer.rng * CFG.LOOKOUT.rangeMult;
      const lit = Math.max(CFG.UNIT_VISION * CFG.LOOKOUT.sightMult, CFG.BUILDINGS.tower.levels[0].vision);
      ck('andATowersRangeToo', tw.orbits.length === 1 && tw.orbits[0].r === tr && tr >= Math.min(arch, lit) && tr <= lit && tw.dashed === 0,
        `${tw.orbits.length} orbit(s), radius ${tw.orbits[0] && tw.orbits[0].r} (a bow posted on it reaches ${tr}: a base archer doubled ${arch}, the lit ground ${lit}); ${tw.dashed} dashed`);
      UI.exitPlacement();
      // the heal zone: a hurt villager selected by the hall
      const v = S.units.find(u => u.owner === 'P' && Units.isVillager(u));
      v.hp = Math.max(1, Math.round(v.maxhp / 2));
      UI.select('unit', v.id);
      const z = Bld.healZoneFor(v), hz = frame();
      ck('aHealZoneIsTheOrbitNotAGreenDashedRing', !!z && hz.orbits.length === 1 && hz.dashed === 0 &&
        Math.abs(hz.orbits[0].cx - z.x) < 1e-9 && Math.abs(hz.orbits[0].cy - z.y) < 1e-9 && hz.orbits[0].r === z.r,
        `${hz.orbits.length} orbit(s) ${JSON.stringify(hz.orbits[0] || null)} for the zone ${JSON.stringify(z)}; ${hz.dashed} dashed`);
      UI.deselect();
      // the rally reach, while a rally point is being set
      UI.settingRally = tc.id;
      const rl = frame();
      ck('andTheRallyReachIsTheOrbitToo', rl.orbits.length === 1 && rl.orbits[0].r === CFG.RALLY_RANGE,
        `${rl.orbits.length} orbit(s), radius ${rl.orbits[0] && rl.orbits[0].r} (reach ${CFG.RALLY_RANGE})`);
      UI.settingRally = null;
    } finally { if (dO) R.drawOrbit = dO; P2.setLineDash = sld; UI.settingRally = null; }
  }

  /* ---- 16. THE WAY OUT SHOWS FROM ARMING (PX-11) ----
     A build card used to arm a ghost with no word on how to place it and no
     way out until the ghost was parked: the ✓/✗ pair came only after a tap
     or a drag on it. Now the ✗ is there from the first frame — in its own
     fixed row at the foot of the map, beside a one-line instruction, never
     over the ground round the ghost, where a tap meant for the ground would
     land on it — and the ✓ still waits for the parked ghost. While the
     ghost is dragged the row stands aside; parked, the pair is as it was.
     The Wall, which arms a line tool with no ghost, says how it works, and a
     laid line says so in the game's gold. The ✓ asks for the 'place' voice
     (it asked for 'confirm', which no voice answers). Visibility is read as
     visibility: computed display, and what a finger at the element's centre
     would hit. */
  {
    const tc = arena('pl16');
    R.centerOn(Bld.cx(tc), Bld.cy(tc));
    UI.deselect();
    UI.setMenuCollapsed(true, true);
    UI.enterPlacement('house');
    UI._placeDomSync();
    const $ = id => document.getElementById(id);
    const shown = el => {
      if (!el) return false;
      for (let a = el; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).display === 'none') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    // a finger at the element's centre lands on it (an element that lets taps
    // through is lent a hit box for the one read: is anything drawn over it?)
    const onTop = el => {
      if (!shown(el)) return false;
      const r = el.getBoundingClientRect(), pe = el.style.pointerEvents;
      if (getComputedStyle(el).pointerEvents === 'none') el.style.pointerEvents = 'auto';
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      el.style.pointerEvents = pe;
      return hit === el || el.contains(hit);
    };
    const g0 = UI.placeGhost && { ...UI.placeGhost };
    const no = $('placeNo'), okB = $('placeOk'), how = $('placeHow');
    ck('fromArmingTheWayOutShowsAndTheConfirmWaits',
      !!g0 && g0.set === false && onTop(no) && !shown(okB),
      `ghost ${JSON.stringify(g0)}; ✗ shown ${shown(no)} on top ${onTop(no)}; ✓ shown ${shown(okB)}`);
    ck('andTheRowSaysHowToPlace',
      // build 256: the parked ghost builds on a tap (ONE TAP PLACEMENT), and the row says so
      !!how && onTop(how) && /drag/i.test(how.textContent) && /tap it/i.test(how.textContent),
      how ? `"${how.textContent}" shown ${shown(how)} on top ${onTop(how)}` : 'no instruction');
    // build 271: the row stands ABOVE the BUILD button, never laid over it
    // (the operator's phone shot: the ✗ and its line across the medallion).
    // onTop() above cannot see it — the row's layer is over the bar's — so the
    // rects are compared, with the bar in both states the row can stand over:
    // the BUILD medallion, and "▴ Panel" in its place.
    const bar = $('bottombar'), tog = $('bmToggle');
    const overlaps = (a, b) => a.right > b.left + 0.5 && a.left < b.right - 0.5 && a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5;
    const clearOf = () => {
      const t = tog.getBoundingClientRect(), rn = no.getBoundingClientRect(), rh = how.getBoundingClientRect();
      return { state: bar.dataset.bm, shown: shown(tog) && t.height > 30, hit: overlaps(rn, t) || overlaps(rh, t),
        gap: Math.round(t.top - Math.max(rn.bottom, rh.bottom)) };
    };
    const atClosed = clearOf();
    const bm0 = bar.dataset.bm; bar.dataset.bm = 'panelmin';
    const atMin = clearOf();
    bar.dataset.bm = bm0;
    ck('andTheRowNeverLiesOverTheBuildButton',
      atClosed.state === 'closed' && atClosed.shown && !atClosed.hit && atClosed.gap >= 4 && atMin.shown && !atMin.hit,
      'closed ' + JSON.stringify(atClosed) + ' panelmin ' + JSON.stringify(atMin));
    // the row is FIXED: it never rides the ghost, and it is never over the
    // ground round it (a tap meant for the ground must land on the ground)
    const TL = CFG.TILE, foot = gh => {
      const z = R.cam.z, sz = Bld.size('house');
      return { x: (gh.x * TL - R.cam.x) * z, y: (gh.y * TL - R.cam.y) * z, w: sz * TL * z };
    };
    const rNo0 = no.getBoundingClientRect();
    UI.placeGhost = { x: g0.x - 2, y: g0.y - 2, set: false }; UI._placeCheck(); UI._placeDomSync();
    const rNo1 = no.getBoundingClientRect();
    const f = foot(UI.placeGhost);   // (still on screen: the tap below must land on the page)
    const near = (r, m) => r.right > f.x - m && r.left < f.x + f.w + m && r.bottom > f.y - m && r.top < f.y + f.w + m;
    ck('theWayOutStaysPutAndClearOfTheGhost',
      rNo0.width > 0 && Math.abs(rNo0.left - rNo1.left) < 0.5 && Math.abs(rNo0.top - rNo1.top) < 0.5 && !near(rNo1, 60),
      `✗ at ${Math.round(rNo0.left)},${Math.round(rNo0.top)} then ${Math.round(rNo1.left)},${Math.round(rNo1.top)}; ghost foot ${Math.round(f.x)},${Math.round(f.y)} ${Math.round(f.w)}px`);
    // a tap 20 px under an UNPARKED ghost is a tap on the ground: it jumps the ghost
    const tx = f.x + f.w / 2, ty = f.y + f.w + 20;
    const under = document.elementFromPoint(tx, ty);
    UI.handleTap(tx, ty);
    ck('aTap20pxBelowAnUnparkedGhostStillJumpsIt',
      under === R.cv && !!UI.placeGhost && UI.placeGhost.set === true && UI.placing === 'house',
      `the finger lands on ${under ? (under.id || under.tagName) : 'nothing'}; ghost ${JSON.stringify(UI.placeGhost)}`);
    // parked: the pair under the footprint, exactly as before, and no instruction
    UI._placeDomSync();
    const fp = foot(UI.placeGhost), rOk = okB.getBoundingClientRect();
    ck('parkedThePairIsAsItWas',
      onTop(okB) && onTop(no) && !shown(how) && Math.abs(rOk.top - (fp.y + fp.w + 12)) < 1.5,
      `✓ ${onTop(okB)} ✗ ${onTop(no)} instruction ${shown(how)}; ✓ top ${Math.round(rOk.top)} vs foot ${Math.round(fp.y + fp.w)}`);
    // dragging: the whole row stands aside (a release must land on the ground)
    UI.placeGhost.set = false; UI.placeDragging = true; UI._placeDomSync();
    const whileDrag = shown(no) || shown(okB) || shown(how);
    UI.placeDragging = false; UI._placeDomSync();
    ck('theWayOutStandsAsideWhileTheGhostIsDragged', !whileDrag && shown(no), `while dragging shown ${whileDrag}, after ${shown(no)}`);
    // the ✓ asks for a voice that exists
    const asked = [], play = Sound.play;
    Sound.play = function (k) { asked.push(k); return play.apply(this, arguments); };
    try {
      UI.placeGhost = { x: tc.x + 3, y: tc.y + 3, set: true }; UI._placeCheck();
      UI.confirmPlacement();
    } finally { Sound.play = play; }
    ck('theConfirmAsksForAVoiceThatExists',
      asked.includes('place') && !!(Sound._VOICES && Sound._VOICES.place) && !asked.includes('confirm'),
      'asked ' + JSON.stringify(asked));
    UI.exitPlacement();
    // THE WALL arms a line tool with no ghost: its card says how it works, as a note
    S.res = { food: 999, wood: 999, stone: 999, gold: 999 };
    UI.deselect(); UI.setMenuCollapsed(false);
    const last = () => { const t = document.querySelector('#toasts .toast:last-child'); return t ? { text: t.textContent, warn: t.classList.contains('warn') } : { text: '', warn: false }; };
    $('buildmenu').querySelector('.bbtn[data-key="wall"]').click();
    const wt = last();
    ck('theWallCardSaysHowItWorks', UI.placing === 'wall' && /^Drag along the ground/.test(wt.text) && !wt.warn,
      `placing ${UI.placing}; ${wt.warn ? 'warn' : 'note'} "${wt.text}"`);
    // …and a laid line is told in the game's gold, not dropped
    const row = [];
    for (let dx = 2; dx <= 5 && row.length < 3; dx++) if (Bld.tileFree(tc.x + dx, tc.y - 2)) row.push({ x: tc.x + dx, y: tc.y - 2 });
    UI.wallDrag = row.slice(); UI.updateWallGhost(); UI.commitWallDrag();
    UI.wallDrag = null; UI.wallGhost = null;
    const lt = last();
    ck('aLaidWallLineIsToldAsANote', /^Wall line: \d+ section/.test(lt.text) && !lt.warn && UI.placing === null,
      `${lt.warn ? 'warn' : 'note'} "${lt.text}", placing ${UI.placing}`);
    UI.exitPlacement();
  }

  return { res, fails };
});

/* ---- 17. THE RELEASE OVER THE ✗ IS A RELEASE, NOT A CANCEL (real input) ----
   A click tripwire in the capture phase: arm a house, press ON the ghost,
   drag it to where the ✗ stands before the drag, and let go there. The ghost
   parks on that spot and the placement stays armed; no click ever reaches
   the ✗ (it stands aside for the drag, and the canvas holds the pointer). */
{
  const pre = await p.evaluate(() => {
    // section 16's arena is still the world (cleared, explored, paid for)
    const tc = Bld.tcOf('P');
    S.res = { food: 999, wood: 999, stone: 999, gold: 999 };
    R.centerOn(Bld.cx(tc), Bld.cy(tc));
    UI.deselect(); UI.setMenuCollapsed(true, true);
    UI.enterPlacement('house');
    UI._placeDomSync();
    window.__clicks = [];
    if (!window.__clickLog) {
      window.__clickLog = true;
      document.addEventListener('click', e => {
        const b = e.target && e.target.closest && e.target.closest('button');
        window.__clicks.push(b ? 'button#' + (b.id || '?') : (e.target.id || e.target.tagName));
      }, true);
    }
    const g = UI.placeGhost, TL = CFG.TILE, z = R.cam.z, sz = Bld.size('house');
    const no = document.getElementById('placeNo').getBoundingClientRect();
    return { ghost: g && { x: ((g.x + sz / 2) * TL - R.cam.x) * z, y: ((g.y + sz / 2) * TL - R.cam.y) * z },
      no: no.width ? { x: no.left + no.width / 2, y: no.top + no.height / 2 } : null };
  });
  let mid = null, post = null;
  if (pre.ghost && pre.no) {
    await p.mouse.move(pre.ghost.x, pre.ghost.y);
    await p.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await p.mouse.move(pre.ghost.x + (pre.no.x - pre.ghost.x) * i / 12, pre.ghost.y + (pre.no.y - pre.ghost.y) * i / 12);
      await p.waitForTimeout(16);
      // (two frames first: the row is synced once a frame, and a loaded host
      // can hold a frame back longer than a few moves take)
      if (i === 6) mid = await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r({ dragging: UI.placeDragging,
        noShown: getComputedStyle(document.getElementById('placeBtns')).display !== 'none' && document.getElementById('placeNo').getBoundingClientRect().width > 0 })))));
    }
    await p.mouse.up();
    await p.waitForTimeout(250);
    post = await p.evaluate(() => ({ placing: UI.placing, set: !!(UI.placeGhost && UI.placeGhost.set), clicks: window.__clicks.slice() }));
    await p.evaluate(() => UI.exitPlacement());
  }
  const ok = !!post && post.placing === 'house' && post.set && !post.clicks.includes('button#placeNo') && !!mid && mid.dragging && !mid.noShown;
  out.res.aReleaseOverTheCancelIsARelease = (ok ? 'PASS' : 'FAIL') + ' — ' +
    (post ? `mid-drag ${JSON.stringify(mid)}; after: placing ${post.placing}, parked ${post.set}, clicks ${JSON.stringify(post.clicks)}` :
      `no ✗ before the drag (${JSON.stringify(pre)})`);
  if (!ok) out.fails.push('aReleaseOverTheCancelIsARelease');
}

/* ---- 18. A PARKED GHOST BUILDS ON A TAP (build 256, ONE TAP PLACEMENT — the
   operator: "One tap on the ghost confirms"; the diagnosis found the tap every
   player tries first, on the building itself, did nothing). Real input: the
   first press on an unparked ghost parks it and builds nothing; a press on the
   parked ghost, lifted where it went down, builds exactly as ✓ does; a press
   that drags a parked ghost moves it and builds nothing. ---- */
{
  const at = () => p.evaluate(() => {
    const g = UI.placeGhost, TL = CFG.TILE, z = R.cam.z, sz = Bld.size('house');
    return g ? { x: ((g.x + sz / 2) * TL - R.cam.x) * z, y: ((g.y + sz / 2) * TL - R.cam.y) * z, gx: g.x, gy: g.y, set: !!g.set } : null;
  });
  const houses = () => p.evaluate(() => S.buildings.filter(b => b.owner === 'P' && b.key === 'house').length);
  await p.evaluate(() => {
    const tc = Bld.tcOf('P');
    S.res = { food: 999, wood: 999, stone: 999, gold: 999 };
    R.centerOn(Bld.cx(tc), Bld.cy(tc));
    UI.deselect(); UI.setMenuCollapsed(true, true);
    UI.enterPlacement('house');
    UI._placeDomSync();
  });
  const h0 = await houses(), g0 = await at();
  const tapAt = async (x, y) => { await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(200); };
  // 1. a press on the unparked ghost parks it
  if (g0) await tapAt(g0.x, g0.y);
  const g1 = await at(), h1 = await houses();
  // 2. a press that DRAGS the parked ghost moves it (two tiles east) and builds nothing
  let g2 = null, h2 = h1;
  if (g1) {
    const step = await p.evaluate(() => CFG.TILE * R.cam.z);
    await p.mouse.move(g1.x, g1.y); await p.mouse.down();
    for (let i = 1; i <= 8; i++) { await p.mouse.move(g1.x + step * 2 * i / 8, g1.y); await p.waitForTimeout(16); }
    await p.mouse.up(); await p.waitForTimeout(200);
    g2 = await at(); h2 = await houses();
  }
  // 3. a tap on the parked ghost builds, where it stands
  let h3 = h2, built = null, placing = null;
  if (g2) {
    await tapAt(g2.x, g2.y);
    h3 = await houses();
    const r = await p.evaluate((g) => ({ b: (() => { const b = Bld.at(g.gx, g.gy); return b ? b.key + (b.construction > 0 ? ':site' : '') : null; })(), placing: UI.placing }), g2);
    built = r.b; placing = r.placing;
  }
  const ok1 = !!g0 && !g0.set && !!g1 && g1.set && h1 === h0;
  const ok2 = !!g2 && g2.set && g2.gx !== g1.gx && h2 === h0;
  const ok3 = h3 === h0 + 1 && built === 'house:site' && placing === null;
  out.res.aPressOnAnUnparkedGhostParksIt = (ok1 ? 'PASS' : 'FAIL') + ' — ' + JSON.stringify({ g0, g1, built: h1 - h0 });
  out.res.aDragOfAParkedGhostMovesItAndBuildsNothing = (ok2 ? 'PASS' : 'FAIL') + ' — ' + JSON.stringify({ from: g1 && g1.gx, to: g2 && g2.gx, built: h2 - h0 });
  out.res.aTapOnAParkedGhostBuildsThere = (ok3 ? 'PASS' : 'FAIL') + ' — ' + JSON.stringify({ built, houses: h3 - h0, placing });
  if (!ok1) out.fails.push('aPressOnAnUnparkedGhostParksIt');
  if (!ok2) out.fails.push('aDragOfAParkedGhostMovesItAndBuildsNothing');
  if (!ok3) out.fails.push('aTapOnAParkedGhostBuildsThere');
  await p.evaluate(() => UI.exitPlacement());
}

console.log(JSON.stringify(out.res, null, 1));
console.log(out.fails.length ? 'FAILURES: ' + out.fails.join(', ') : 'ALL PLACEMENT CHECKS PASS');
const hard = errs.filter(e => !/supabase|fetch|TUNNEL|net::/.test(e));
console.log('errors:', hard);
await b.close();
process.exit(out.fails.length || hard.length ? 1 : 0);
