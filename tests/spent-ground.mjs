/* SPENT GROUND: A PATCH IN THE MEADOW THAT SAYS WHAT MAY STAND ON IT
   (build 259 — the operator, on game 1's picked bushes: "Spent berry /
   orchard plots are important signifiers for building, but the squares are
   unnatural. Please come up with something more natural and in-world
   feeling without losing the potential building signifier… for someone who
   doesn't understand the game these spots could be confusing. We should
   make spent food, wood and ore tiles clickable letting you know they're
   buildable and by what. We may also want to give a slight nod visually
   that they're buildable").

   The rules this file pins:

     A PATCH, NEVER A SQUARE   picked-bare soil is drawn as the round scars
                               of the bushes that stood there (R.spentSoil,
                               R._spentDiscs): a lone tile is a blot that
                               never reaches its tile's edge, a picked stand
                               is one patch, and no earth lies on a tile that
                               is not spent soil — so no tile's box ever cuts
                               it. A pure function of the ground round it:
                               the repainted cache is the rebake.
     IT IS STILL A FLOOR       a man standing on it is never buried in it
                               (R.floorAt, tests/resource-front.mjs).
     A TAP SAYS WHAT IT IS     with nothing in hand, a tap on picked-bare
                               soil, a felled stand, broken rock or a
                               killing ground whose remains still lie there
                               opens its panel: what the ground is, the
                               station that may stand there, and a Build
                               button that sets it out on that very tile,
                               parked, a tap from built. A station not yet
                               taught, or ground in another tribe's yard,
                               says why and offers nothing.
     A UNIT IN HAND STILL     the tap contract's rule 2: a villager in hand
       TAKES AN ORDER         walks there.
     ONE STAKE A PATCH        each patch where its station could stand now,
                               with none of it standing there yet, wears one
                               stake of the clan's dye (R.claimStakes); none
                               for a station not yet taught.
     THE MOUSE READS IT TOO   the hover note says what the panel says.

   Run after touching: R.spentSoil / _spentDiscs / SPENT / floorAt /
   claimStakes / drawClaimStakes, Bld.groundUse / stationFor / GROUND_WORDS,
   UI.selectGround / groundOffer / groundBuild / handleTap's last branch,
   Feel._groundInfo.

     node tests/spent-ground.mjs      # exits non-zero on any regression */

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 430, height: 880 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('file://' + join(root, 'index.html') + '?prologue=0', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => typeof R !== 'undefined' && typeof G !== 'undefined' && typeof Screens !== 'undefined' && Screens.current === 'title', null, { timeout: 60000, polling: 100 }).catch(() => {});
await p.waitForTimeout(600);

const out = await p.evaluate(() => {
  const res = {}, fails = [];
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  const W = () => CFG.W, TL = CFG.TILE;

  // a played world with a clear meadow beside the hall
  Screens._demo = false;
  G.newGame('spent-ground-7', 'moderate', 'medium');
  Screens.show('playing'); S.paused = true; S.played = true;
  G.freeVis = true; G.updateVisibility();
  S.res = { food: 9999, wood: 9999, stone: 9999, gold: 9999 };
  const tc = Bld.tcOf('P');
  const ox = tc.x + 4, oy = tc.y + 4, AW = 9, AH = 8;
  const setT = (x, y, t) => { const i = MapGen.idx(x, y); S.map.terrain[i] = t; S.map.seenTerrain[i] = t; S.map.explored[i] = 1; if (t !== T.FERTILE) S.map.resAmount[i] = 0; };
  for (let dy = -2; dy < AH + 2; dy++) for (let dx = -2; dx < AW + 2; dx++) {
    const x = ox + dx, y = oy + dy;
    if (!MapGen.onBoard(x, y)) continue;
    const bAt = Bld.at(x, y);
    if (bAt && bAt.key !== 'tc') Bld.removeToRuin(bAt, true);
    setT(x, y, T.GRASS);
  }
  S.corpses = [];
  S.units = S.units.filter(u => !(u.x >= ox - 2 && u.x < ox + AW + 2 && u.y >= oy - 2 && u.y < oy + AH + 2));
  Bld._block = null;
  R.rebuildTerrain();
  const ctx = R.terrainCache.getContext('2d');
  const grab = (x, y, w, h) => ctx.getImageData(x * TL, y * TL, w * TL, h * TL).data;
  // the pixels a patch changed against the same ground as meadow
  const diff = (a, b2) => { const m = new Uint8Array(a.length / 4); for (let k = 0; k < m.length; k++) { const j = k * 4; if (a[j] !== b2[j] || a[j + 1] !== b2[j + 1] || a[j + 2] !== b2[j + 2] || a[j + 3] !== b2[j + 3]) m[k] = 1; } return m; };

  /* ---- 1. A PATCH, NEVER A SQUARE ---- */
  {
    const x = ox + 1, y = oy + 1;
    const g0 = grab(x - 1, y - 1, 3, 3);
    setT(x, y, T.BARREN); R.drawTileAt(x, y);
    const g1 = grab(x - 1, y - 1, 3, 3);
    const m = diff(g0, g1), WW = 3 * TL;
    let inTile = 0, ring = 0, outside = 0;
    for (let j = 0; j < 3 * TL; j++) for (let i = 0; i < WW; i++) {
      if (!m[j * WW + i]) continue;
      const inside = i >= TL && i < 2 * TL && j >= TL && j < 2 * TL;
      if (!inside) { outside++; continue; }
      inTile++;
      if (i === TL || i === 2 * TL - 1 || j === TL || j === 2 * TL - 1) ring++;
    }
    const share = inTile / (TL * TL);
    ck('aPickedBareTileIsAPatchNotASquare', share > 0.2 && share < 0.8, `the patch covers ${(share * 100).toFixed(0)}% of its tile`);
    ck('andItNeverReachesItsTilesEdge', ring === 0, `${ring} pixels on the tile's outermost ring`);
    ck('andNothingOfItLiesOnTheMeadowBeside', outside === 0, `${outside} pixels changed off the tile`);
    // the control: the old furrowed square, drawn through the same tile, must touch its edge
    const real = R.spentSoil;
    R.spentSoil = function (g) { g.drawImage(Sprites.terrain[T.BARREN][0], x * TL, y * TL); };
    let ringC = 0;
    try {
      R.drawTileAt(x, y);
      const mc = diff(g0, grab(x - 1, y - 1, 3, 3));
      for (let j = TL; j < 2 * TL; j++) for (let i = TL; i < 2 * TL; i++)
        if (mc[j * WW + i] && (i === TL || i === 2 * TL - 1 || j === TL || j === 2 * TL - 1)) ringC++;
    } finally { R.spentSoil = real; }
    ck('andTheProbeCanSeeASquare', ringC > 60, `the old square puts ${ringC} pixels on the ring`);
    setT(x, y, T.GRASS); R.drawTileAt(x, y);
  }
  /* a picked stand: three in a row and one below — one patch, its seams carried across */
  {
    const tiles = [[ox + 1, oy + 4], [ox + 2, oy + 4], [ox + 3, oy + 4], [ox + 2, oy + 5]];
    const g0 = grab(ox, oy + 3, 5, 4);
    for (const [x, y] of tiles) setT(x, y, T.BARREN);
    for (const [x, y] of tiles) R.drawTileAt(x, y);
    const g1 = grab(ox, oy + 3, 5, 4);
    const m = diff(g0, g1), WW = 5 * TL, HH = 4 * TL;
    // its largest 4-connected run of changed pixels
    const seen = new Uint8Array(m.length); let best = 0, all = 0;
    for (let k = 0; k < m.length; k++) {
      if (!m[k]) continue; all++;
      if (seen[k]) continue;
      let n = 0; const st = [k]; seen[k] = 1;
      while (st.length) {
        const c = st.pop(); n++;
        const cx = c % WW, cy = (c / WW) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= WW || ny >= HH) continue;
          const nk = ny * WW + nx;
          if (m[nk] && !seen[nk]) { seen[nk] = 1; st.push(nk); }
        }
      }
      best = Math.max(best, n);
    }
    ck('andAPickedStandIsOnePatch', all > 0 && best / all > 0.9, `${best} of ${all} changed pixels in one patch`);
    // nothing on a tile that is not spent soil
    let off = 0;
    for (let j = 0; j < HH; j++) for (let i = 0; i < WW; i++) {
      if (!m[j * WW + i]) continue;
      const tx = ox + Math.floor(i / TL), ty = oy + 3 + Math.floor(j / TL);
      if (!tiles.some(([x, y]) => x === tx && y === ty)) off++;
    }
    ck('andNoEarthLiesOnGroundThatIsNotSpent', off === 0, `${off} pixels on tiles that are not spent soil`);
    // its seams: earth across each shared edge
    const across = (i0, j0, i1, j1) => { let n = 0; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) n += m[j * WW + i]; return n; };
    const e1 = across(2 * TL - 1, TL, 2 * TL + 1, 2 * TL), e2 = across(3 * TL - 1, TL, 3 * TL + 1, 2 * TL), e3 = across(2 * TL, 2 * TL - 1, 3 * TL, 2 * TL + 1);
    ck('andItsSeamsAreCarriedAcross', e1 > 8 && e2 > 8 && e3 > 8, `earth across the seams ${e1}, ${e2}, ${e3}`);
    // THE CACHE IS THE REBAKE: the incremental repaints equal a whole bake
    const inc = grab(ox - 2, oy - 2, AW + 4, AH + 4);
    R.rebuildTerrain();
    const full = R.terrainCache.getContext('2d').getImageData((ox - 2) * TL, (oy - 2) * TL, (AW + 4) * TL, (AH + 4) * TL).data;
    let d = 0; for (let k = 0; k < inc.length; k++) if (inc[k] !== full[k]) d++;
    ck('andTheRepaintedCacheIsTheRebake', d === 0, `${d} bytes differ`);
    ck('itIsStillAFloor', R.floorAt(ox + 2, oy + 4, (ox + 2) * TL + 10, (ox + 2) * TL + 20) === true);
  }

  /* ---- 2. A TAP SAYS WHAT IT IS ---- */
  const tapAt = (x, y) => { const z = R.cam.z; UI.handleTap(((x + 0.5) * TL - R.cam.x) * z, ((y + 0.5) * TL - R.cam.y) * z); };
  R.cam.z = 1.5; R.centerOn(ox + 4, oy + 4);
  const panelText = () => { const el = document.getElementById('panel'); return el && el.classList.contains('show') ? el.textContent.replace(/\s+/g, ' ') : ''; };
  {
    setT(ox + 6, oy + 1, T.STUMPS); setT(ox + 7, oy + 6, T.PEBBLES);
    R.drawTileAt(ox + 6, oy + 1); R.drawTileAt(ox + 7, oy + 6);
    const want = [[ox + 2, oy + 4, 'Picked-bare ground', 'Farm'], [ox + 6, oy + 1, 'Felled stand', 'Lumber Camp'], [ox + 7, oy + 6, 'Broken rock', 'Quarry']];
    const got = [];
    for (const [x, y, title, name] of want) {
      UI.deselect(); tapAt(x, y);
      const t = panelText(), btn = document.querySelector('#panel [data-act="gbuild"]');
      got.push({ sel: UI.sel && UI.sel.type, ok: !!(UI.sel && UI.sel.type === 'ground' && t.includes(title) && t.includes(name) && btn && btn.textContent.includes(name)), t: t.slice(0, 120) });
    }
    ck('aTapOnSpentGroundSaysWhatMayStandThere', got.every(g => g.ok), JSON.stringify(got));
    // the station's own picture in its corner
    const ic = document.getElementById('pIcon');
    ck('andShowsThatStationsPicture', !!(ic && ic._cfIcon && ic._cfIcon === UI.menuIconSprite('quarry')), '');
  }
  {
    UI.deselect(); tapAt(ox + 2, oy + 4);
    const btn = document.querySelector('#panel [data-act="gbuild"]');
    if (btn) btn.click();
    const placing = { key: UI.placing, ghost: UI.placeGhost && { x: UI.placeGhost.x, y: UI.placeGhost.y, set: UI.placeGhost.set } };
    ck('andItsBuildSetsTheStationOutOnThatVeryTile', placing.key === 'farm' && placing.ghost && placing.ghost.x === ox + 2 && placing.ghost.y === oy + 4 && placing.ghost.set, JSON.stringify(placing));
    UI.confirmPlacement();
    const farm = Bld.at(ox + 2, oy + 4);
    ck('andATapOnItBuildsIt', !!(farm && farm.key === 'farm' && farm.owner === 'P'), JSON.stringify(farm && { key: farm.key, owner: farm.owner }));
    ck('andThePlacementIsNotCountedAsAJourneySuggestion', !!(UI.lastPlace && UI.lastPlace.ground && !UI.lastPlace.sug), JSON.stringify(UI.lastPlace));
  }
  {
    // a killing ground answers only while its remains still lie there
    const x = ox + 5, y = oy + 3;
    G.noteHunt(x, y);
    UI.deselect(); tapAt(x, y);
    const bare = UI.sel ? UI.sel.type : null;
    S.corpses.push({ x: x + 0.5, y: y + 0.5, kind: 'deer', day: S.day });
    UI.deselect(); tapAt(x, y);
    const withRemains = UI.sel ? UI.sel.type : null, t = panelText();
    ck('aKillingGroundAnswersOnlyWhileItsRemainsLie', bare === null && withRemains === 'ground' && t.includes('Killing ground') && t.includes('Lodge'), `bare ${bare}, with remains ${withRemains}: ${t.slice(0, 80)}`);
    S.corpses = [];
  }
  {
    // a unit in hand takes the tap as an order (the tap contract's rule 2)
    const v = Units.spawn('villager', 'P', ox + 0.5, oy + 7.5);
    v.task = null; v.path = null;
    UI.select('unit', v.id);
    tapAt(ox + 7, oy + 6);
    ck('withAVillagerInHandATapIsStillAnOrder', UI.sel && UI.sel.type === 'unit' && !!(v.task || v.path), JSON.stringify({ sel: UI.sel, task: v.task && v.task.type, path: !!v.path }));
    UI.deselect();
  }
  {
    // a station not yet taught says so and offers nothing; nor is its ground staked
    const was = Scenarios.allows;
    Scenarios.allows = k => k !== 'quarry';
    try {
      UI.deselect(); tapAt(ox + 7, oy + 6);
      const t = panelText(), btn = document.querySelector('#panel [data-act="gbuild"]');
      ck('aStationNotYetTaughtSaysSoAndOffersNothing', !btn && /later in the journey/.test(t), t.slice(0, 160));
      R._stakes = null;
      ck('andItsGroundWearsNoStake', !R.claimStakes(true).some(s => s.key === 'quarry'), JSON.stringify(R.claimStakes()));
    } finally { Scenarios.allows = was; R._stakes = null; UI.deselect(); }
  }
  {
    // another tribe's yard: said, and nothing offered
    const ra = Bld.tcOf('A');
    let spot = null;
    for (let d = 2; d < 8 && !spot; d++) for (let dy = -d; dy <= d && !spot; dy++) for (let dx = -d; dx <= d && !spot; dx++) {
      const x = ra.x + dx, y = ra.y + dy;
      if (MapGen.onBoard(x, y) && !Bld.at(x, y) && Path.passable(x, y, 'P') && S.map.terrain[MapGen.idx(x, y)] === T.GRASS) spot = [x, y];
    }
    const [x, y] = spot;
    const keep = S.map.terrain[MapGen.idx(x, y)];
    setT(x, y, T.STUMPS);
    const off = UI.groundOffer('lumber', x, y);
    ck('groundInAnotherTribesYardSaysWhyAndOffersNothing', !off.ok && !!off.why, JSON.stringify(off));
    setT(x, y, keep);
  }

  /* ---- 3. ONE STAKE A PATCH ---- */
  {
    R._stakes = null;
    const inArena = s => s.x >= ox && s.x < ox + AW && s.y >= oy && s.y < oy + AH;
    // the farm now stands on the stand: its patch is spoken for; the felled grove and the broken rock are not
    let st = R.claimStakes(true).filter(inArena);
    const keys = st.map(s => s.key).sort();
    ck('eachPatchItsStationCouldStandOnWearsOneStake', keys.join() === 'lumber,quarry', JSON.stringify(st));
    // a second patch of picked soil, apart from the farm: one stake more
    setT(ox + 7, oy + 1, T.BARREN); R.drawTileAt(ox + 7, oy + 1);
    R._stakes = null; st = R.claimStakes(true).filter(inArena);
    ck('andAPatchWhoseStationStandsBesideItWearsNone', st.filter(s => s.key === 'farm').length === 1 && st.some(s => s.key === 'farm' && s.x === ox + 7 && s.y === oy + 1), JSON.stringify(st));
    // the stake is drawn where it stands, and nowhere else
    const s0 = st.find(s => s.key === 'quarry');
    R.cam.z = 1.5; R.centerOn(s0.x + 0.5, s0.y + 0.5);
    const c = document.getElementById('c'), g2 = c.getContext('2d');
    const nw = performance.now; performance.now = () => 5e6;
    let a, b2;
    try { R.draw(0); a = g2.getImageData(0, 0, c.width, c.height).data; const real = R.drawClaimStakes; R.drawClaimStakes = () => {}; try { R.draw(0); } finally { R.drawClaimStakes = real; } b2 = g2.getImageData(0, 0, c.width, c.height).data; }
    finally { performance.now = nw; }
    let n = 0, far = 0; const dpr = c.width / c.clientWidth, z = R.cam.z;
    const at = R.claimStakes().map(s => ({ x: ((s.x + 0.5) * TL - R.cam.x) * z * dpr, y: ((s.y + 0.5) * TL - R.cam.y) * z * dpr }));
    for (let k = 0; k < a.length; k += 4) if (a[k] !== b2[k] || a[k + 1] !== b2[k + 1] || a[k + 2] !== b2[k + 2]) {
      n++; const px = (k / 4) % c.width, py = ((k / 4) / c.width) | 0;
      if (!at.some(q => Math.abs(px - q.x) <= TL * z * dpr && Math.abs(py - q.y) <= TL * z * dpr)) far++;
    }
    ck('andTheStakeIsDrawnOnItsPatchAndNowhereElse', n > 30 && far === 0, `${n} pixels drawn, ${far} away from its tile`);
  }

  /* ---- 4. THE MOUSE READS IT TOO ---- */
  {
    const info = Feel._groundInfo(ox + 6, oy + 1);
    ck('theHoverNoteSaysWhatThePanelSays', !!(info && info.title === 'Felled stand' && /Lumber Camp can stand here/.test(info.sub)), JSON.stringify(info));
  }
  return { res, fails };
});

for (const [k, v] of Object.entries(out.res)) console.log(k.padEnd(62), v);
if (errs.length) console.log('PAGE ERRORS:', errs.slice(0, 4).join('\n'));
await b.close();
if (out.fails.length || errs.length) { console.log(`\n${out.fails.length} FAILURE(S) — ${out.fails.join(', ')}`); process.exit(1); }
console.log('\nALL PASS');
