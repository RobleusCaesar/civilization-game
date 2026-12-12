/* THE TERRACES CONTRACT (js/tiers.js) — the land steps in large flat tiers,
   joined by short impassable cliffs and walkable ramps.

     1. WHO: off on the live game (CFG.TIERS.ON false), on for this device with
        ?tiers=1 (and off again with ?tiers=0, remembered until ?tiers=auto), on
        for the test page. A flat world is the world it always was.
     2. THE MODEL: S.map.elev is one Uint8Array of tiers 0..3, deterministic from
        the seed (its own side stream: the run's roll never moves); a tier's edge
        is a band of T.CLIFF, cut by T.RAMP; every other tile of a tier is flat.
     3. THE GEOLOGY: water always on the base tier; a mountain never in a pit
        (the highest tier beside it); every seat kept flat for SEAT_R tiles; the
        flat buildable share the large majority on every landform.
     4. REACHABLE: every walkable tile of a land mass is reachable from that land
        mass's seat (or its largest region), through the ramps — cliffs alone
        stop a foot, ramps never do.
     5. A BUILDING ON ONE TIER: cliffs and ramps refuse building, and a footprint
        across two levels is refused (code 'tier'); roads and worn paths go up
        ramps.
     6. THE SAVE carries the elevation exactly; the journey's worlds stay flat.
     7. THE PICTURE is box-exact and a pure function of the world (Tiers.paint),
        the minimap knows both new grounds, and the V4 core takes the tier's
        tone only where there are tiers (a flat world's chunks are byte for byte).
     8. V2 (the operator, on build 260: "not always clear… a crack in the ground…
        only 30% of the time and with much clearer rules"): about a third of
        worlds are terraced; the high ground hangs off what lies north of it, so
        its drops face the camera and a north drop is rare; a seat stands on one
        level; a cliff coast refuses a landing and every land mass keeps most of
        its shore a beach; the seat's pass is rolled more often on Calm than on
        Moderate, and least on Hard; a man under a brow shows his top half (the
        rest a quiet silhouette) and nothing is built there; a wooded step felled
        leaves its rock; a ramp is a slope, never the road painter's.
     9. V4 (the operator, on build 262: "increase the frequency … avoid really long
        ridge lines … a plateau under the mountain … small, medium and large"): six
        worlds in ten; plateaus round the mountains and knolls on open ground, small,
        medium and large, none across most of the board; the edge over open ground
        mostly slope, the face the camera sees both, its cliffs in short stretches.

   node tests/terraces.mjs        # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const res = {}, fails = [];
const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
const errs = [];
async function page(q) {
  const ctx = await b.newContext({ viewport: { width: 430, height: 880 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + root + '/index.html?prologue=0' + (q ? '&' + q : ''));
  await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 60000 });
  return { p, ctx };
}

/* ---- 1. who gets them ---- */
{
  const { p, ctx } = await page('');
  const r = await p.evaluate(() => {
    const on = Tiers.on(), cfg = CFG.TIERS.ON;
    CFG.W = CFG.H = CFG.SIZES.large;
    const g = MapGen.generate('terr-off', 'moderate');
    let cr = 0; for (const v of g.terrain) if (v === T.CLIFF || v === T.RAMP) cr++;
    return { on, cfg, elev: !!g.elev, cr };
  });
  ck('theLiveGameIsFlat', r.on === false && r.cfg === false && !r.elev && r.cr === 0, JSON.stringify(r));
  await ctx.close();
}
{
  const { p, ctx } = await page('tiers=1');
  const sw = await p.evaluate(() => {
    const a = Tiers.on(), st = localStorage.getItem('neo-tiers');
    history.replaceState(null, '', location.pathname + '?prologue=0');
    const b = Tiers.on();                                    // remembered
    history.replaceState(null, '', location.pathname + '?prologue=0&tiers=0');
    const c = Tiers.on();
    history.replaceState(null, '', location.pathname + '?prologue=0&tiers=auto');
    const d = Tiers.on(), gone = localStorage.getItem('neo-tiers');
    history.replaceState(null, '', location.pathname + '?prologue=0&tiers=1');
    return { a, st, b, c, d, gone };
  });
  ck('theLinkTurnsThemOnForThisDevice', sw.a && sw.st === '1' && sw.b, JSON.stringify(sw));
  ck('andOffAgainUntilAuto', sw.c === false && sw.d === false && sw.gone === null, JSON.stringify(sw));

  /* ---- 8. every world (v5: "push so that they appear on every map"), under the link ---- */
  const share = await p.evaluate(() => {
    let n = 0, vis = 0;
    for (const size of ['medium', 'large', 'xlarge']) { CFG.W = CFG.H = CFG.SIZES[size];
      for (let s = 0; s < 30; s++) { const g = MapGen.generate('terr-share-' + size + s, ['calm', 'moderate', 'hard'][s % 3]); n++;
        if (g.elev && g.terrain.some(v => v === T.CLIFF || v === T.RAMP)) vis++; } }
    return { n, vis };
  });
  ck('everyWorldIsTerraced', share.vis >= share.n * 0.95, share.vis + ' of ' + share.n + ' worlds show a terrace');

  /* ---- 2, 3, 4: generation over every landform (every world terraced: ?tiers=all) ---- */
  await p.evaluate(() => history.replaceState(null, '', location.pathname + '?prologue=0&tiers=all'));
  const g = await p.evaluate(() => {
    const out = { worlds: [], bad: [] };
    const reachAll = (t, W, H, seats) => {
      // walkable land, 4-connected through Path's rule (cliffs block, ramps pass), per land mass
      const walk = i => { const v = t[i]; return v !== T.WATER && v !== T.MOUNTAIN && v !== T.CLIFF && v !== T.MOAT && v !== T.FOREST && v !== T.HILLS && v !== T.FERTILE; };
      const land = i => { const v = t[i]; return v !== T.WATER && v !== T.MOUNTAIN && v !== T.MOAT; };
      const mass = new Int32Array(W * H).fill(-1); let nm = 0;
      for (let i0 = 0; i0 < W * H; i0++) {
        const x0 = i0 % W, y0 = (i0 / W) | 0; if (mass[i0] >= 0 || !land(i0) || !MapGen.onBoard(x0, y0)) continue;
        const q = [i0]; mass[i0] = nm;
        for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (!MapGen.onBoard(xx, yy)) continue; const j = yy * W + xx; if (mass[j] < 0 && land(j)) { mass[j] = nm; q.push(j); } } }
        nm++;
      }
      // every tile on the seat's land mass that is walkable and touches flat ground of its tier must be reached from the seat
      let missing = 0;
      for (const s of seats) {
        const si = (s.y + 1) * W + s.x + 1, m = mass[si], seen = new Uint8Array(W * H), q = [];
        for (let dy = -3; dy <= 4; dy++) for (let dx = -3; dx <= 4; dx++) { const j = (s.y + dy) * W + s.x + dx; if (walk(j)) { seen[j] = 1; q.push(j); } }
        for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (!MapGen.onBoard(xx, yy)) continue; const j = yy * W + xx; if (!seen[j] && walk(j)) { seen[j] = 1; q.push(j); } } }
        // the flat tiles of every tier region on this land mass
        for (let i = 0; i < W * H; i++) if (mass[i] === m && walk(i) && t[i] !== T.RAMP && !seen[i]) {
          // a tile walled in by trees or rock (not by a cliff) is the resource painters' business, not ours
          const x = i % W, y = (i / W) | 0; let cliffNear = false;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = (y + dy) * W + x + dx; if (j >= 0 && j < W * H && t[j] === T.CLIFF) cliffNear = true; }
          if (cliffNear) missing++;
        }
      }
      return missing;
    };
    for (const size of ['medium', 'large', 'xlarge']) {
      CFG.W = CFG.H = CFG.SIZES[size];
      const W = CFG.W, H = CFG.H;
      for (let s = 0; s < 9; s++) {
        const seed = 'terr-' + size + '-' + s;
        const a = MapGen.generate(seed, 'moderate'), b2 = MapGen.generate(seed, 'moderate');
        const same = a.elev && b2.elev ? a.elev.every((v, i) => v === b2.elev[i]) && a.terrain.every((v, i) => v === b2.terrain[i]) : !a.elev === !b2.elev;
        const st = a.elev ? Tiers.stats(a.terrain, a.elev, W, H) : null;
        const w = { seed, lf: a.landform, v: a.variant, tiered: !!a.elev, same, flat: st ? st.flatPct : 1, per: st ? st.per : null };
        if (a.elev) {
          const t = a.terrain, e = a.elev;
          let wetHigh = 0, pit = 0, seatCliff = 0, cliffNoLow = 0, levelLeak = 0;
          for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
            const i = y * W + x, v = t[i];
            if (v === T.WATER && e[i] !== 0) wetHigh++;
            if (v === T.MOUNTAIN) {
              let hi = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + dy * W + dx, u = t[j]; if (u !== T.MOUNTAIN && u !== T.WATER) hi = Math.max(hi, e[j]); }
              if (e[i] < hi) pit++;
            }
            if (v === T.CLIFF) { let low = false; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (e[j] < e[i] && t[j] !== T.MOUNTAIN) low = true; } if (!low) cliffNoLow++; }
            // two flat walkable tiles side by side on different tiers: a step with no cliff
            // (a step between two woods stays wood, drawn as none: Tiers.settle's rule, never a leak)
            if (v !== T.CLIFF && v !== T.RAMP && v !== T.WATER && v !== T.MOUNTAIN && v !== T.MOAT)
              for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) { const j = i + dy * W + dx, u = t[j]; if (u !== T.CLIFF && u !== T.RAMP && u !== T.WATER && u !== T.MOUNTAIN && u !== T.MOAT && !(v === T.FOREST && u === T.FOREST) && e[j] !== e[i] && MapGen.onBoard(x + dx, y + dy)) levelLeak++; }
          }
          const seats = [a.player, a.ai].filter(Boolean);
          for (const s of seats) { const se = e[(s.y + 1) * W + s.x + 1];
            for (let dy = -7; dy <= 8; dy++) for (let dx = -7; dx <= 8; dx++) {
              const x = s.x + dx, y = s.y + dy; if (!MapGen.onBoard(x, y)) continue;
              if (Math.hypot(x + 0.5 - (s.x + 1), y + 0.5 - (s.y + 1)) > Tiers.SEAT_R - 1.5) continue;
              const v = t[y * W + x]; if (v === T.CLIFF || v === T.RAMP || (v !== T.WATER && v !== T.MOUNTAIN && e[y * W + x] !== se)) seatCliff++;
            } }
          let raised = 0; for (let i = 0; i < W * H; i++) if (e[i] && t[i] !== T.MOUNTAIN && t[i] !== T.WATER && t[i] !== T.CLIFF && t[i] !== T.FOREST) raised++;
          // the drops: a south face (high ground with low open ground south of it, toward the camera) against a north drop (a brow)
          let south = 0, north = 0;
          for (let y = 1; y < H - 2; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, j = i + W;
            const open = v => v !== T.WATER && v !== T.MOUNTAIN && v !== T.CLIFF && v !== T.MOAT && v !== T.RAMP;
            if (t[i] === T.CLIFF && e[j] < e[i] && open(t[j])) south++;
            if (open(t[i]) && t[j] === T.CLIFF && e[j] > e[i]) north++; }
          // a cliff coast and its land mass's beaches
          let cliffShore = 0, beach = 0;
          for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (!MapGen.onBoard(x, y) || t[i] === T.WATER || t[i] === T.MOUNTAIN) continue;
            let wet = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (t[(y + dy) * W + x + dx] === T.WATER) wet = true;
            if (!wet) continue; if (t[i] === T.CLIFF) cliffShore++; else beach++; }
          Object.assign(w, { wetHigh, pit, seatCliff, cliffNoLow, levelLeak, missing: reachAll(t, W, H, seats), cliffs: st.cliff, ramps: st.ramp, south, north, cliffShore, beach, raised });
          if (wetHigh || pit || seatCliff || levelLeak || w.missing) out.bad.push(w);
        }
        out.worlds.push(w);
      }
    }
    return out;
  });
  const T_ = g.worlds.filter(w => w.tiered);
  ck('aWorldIsDeterministicFromItsSeed', g.worlds.every(w => w.same), g.worlds.filter(w => !w.same).map(w => w.seed).join(',') || g.worlds.length + ' worlds generated twice, identical');
  ck('mostWorldsFindAPlaceWhenAskedForAll', T_.length >= g.worlds.length * 0.5, T_.length + ' of ' + g.worlds.length + ' tiered (the rest have no mountain, coast or wood a feature fits)');
  { const S_ = T_.reduce((a, w) => a + w.south, 0), N_ = T_.reduce((a, w) => a + w.north, 0);
    ck('theHighGroundFacesTheCamera', S_ > 40 && N_ <= S_ * 0.2, S_ + ' tiles of south face, ' + N_ + ' of north drop (brows)'); }
  { const cs = T_.filter(w => w.cliffShore > 0), worst = cs.map(w => w.cliffShore / (w.cliffShore + w.beach));
    ck('aCliffCoastLeavesMostOfTheShoreABeach', cs.length > 0 && worst.every(v => v <= 0.5), cs.length + ' worlds with a cliff coast, most cliff ' + (Math.max(0, ...worst) * 100).toFixed(0) + '% of the shore'); }
  const byLf = {};
  for (const w of T_) (byLf[w.lf] = byLf[w.lf] || []).push(w.flat);
  const flatLine = Object.entries(byLf).map(([k, a]) => k + ' ' + (a.reduce((s, v) => s + v, 0) / a.length * 100).toFixed(1) + '% (min ' + (Math.min(...a) * 100).toFixed(1) + ')').join(', ');
  ck('theFlatBuildableLandIsTheLargeMajority', T_.every(w => w.flat >= 0.82), flatLine);
  ck('waterAlwaysSitsLowest', T_.every(w => w.wetHigh === 0), g.bad.filter(w => w.wetHigh).map(w => w.seed).join(',') || 'every water tile on the base tier');
  ck('aMountainIsNeverInAPit', T_.every(w => w.pit === 0), g.bad.filter(w => w.pit).map(w => w.seed + ':' + w.pit).join(',') || 'every mountain at the highest tier beside it');
  ck('everySeatIsKeptFlat', T_.every(w => w.seatCliff === 0), g.bad.filter(w => w.seatCliff).map(w => w.seed + ':' + w.seatCliff).join(',') || 'no cliff or ramp, and one level, within ' + (9 - 1.5) + ' of a hall');
  ck('noTwoLevelsTouchWithoutACliffOrRamp', T_.every(w => w.levelLeak === 0), g.bad.filter(w => w.levelLeak).map(w => w.seed + ':' + w.levelLeak).join(',') || 'every step is a cliff or a ramp');
  ck('everyTierIsReachableThroughItsRamps', T_.every(w => w.missing === 0), g.bad.filter(w => w.missing).map(w => w.seed + ':' + w.missing).join(',') || 'every tier of each seat\'s land mass walked to from the seat');
  ck('andEveryRaisedGroundHasARamp', T_.every(w => w.ramps > 0 || w.raised === 0), T_.filter(w => !w.ramps && w.raised).map(w => w.seed).join(',') || 'a ramp on every world with open high ground (a cliff coast alone raises none)');
  console.log('flat buildable by landform:', flatLine);

  /* ---- 4b. a unit really walks up a ramp, never a cliff; 5. placement, roads, paths; 6. the save ---- */
  const r = await p.evaluate(() => {
    const o = {};
    let seed = null;
    for (let s = 0; s < 30 && !seed; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-u' + s, 'moderate'); if (g.elev && g.terrain.some(v => v === T.RAMP)) seed = 'terr-u' + s; }
    G.newGame(seed, 'moderate', 'large'); Screens._demo = false; S.paused = true;
    const W = CFG.W, H = CFG.H, t = S.map.terrain, e = S.map.elev;
    o.tiered = S.map.tiered && e.some(v => v > 0);
    o.cliffBlocks = []; o.rampPasses = [];
    for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (!MapGen.onBoard(x, y)) continue;
      if (t[i] === T.CLIFF) o.cliffBlocks.push(Path.passable(x, y, 'P') ? 1 : 0);
      if (t[i] === T.RAMP) o.rampPasses.push(Path.passable(x, y, 'P') ? 1 : 0); }
    // a path from a lower tile to an upper one across a ramp goes over the ramp
    const pp = Tiers._prep(); let ri = -1; for (let i = 0; i < W * H; i++) if (pp.rdir[i] && t[i] === T.RAMP) { ri = i; break; }
    const rx = ri % W, ry = (ri / W) | 0, d = pp.rdir[ri], up = [[0, -1], [0, 1], [-1, 0], [1, 0]][d - 1];
    const a0 = [rx - up[0] * 2, ry - up[1] * 2], a1 = [rx + up[0] * 2, ry + up[1] * 2];
    const path = Path.find(a0[0], a0[1], a1[0], a1[1], 'P') || [];
    o.path = { from: e[a0[1] * W + a0[0]], to: e[a1[1] * W + a1[0]], len: path.length, viaRamp: path.some(n => t[(n.y | 0) * W + (n.x | 0)] === T.RAMP || t[n[1] * W + n[0]] === T.RAMP), overCliff: path.some(n => t[(n.y | 0) * W + (n.x | 0)] === T.CLIFF || t[n[1] * W + n[0]] === T.CLIFF) };
    // placement
    let ci = -1; for (let i = 0; i < W * H; i++) if (t[i] === T.CLIFF && MapGen.onBoard(i % W, (i / W) | 0)) { ci = i; break; }
    S.map.explored.fill(1);
    const cOn = Bld.canPlace('P', 'house', ci % W, (ci / W) | 0, { noCost: true, noSeal: true, free: true });
    const rOn = Bld.canPlace('P', 'house', rx, ry, { noCost: true, noSeal: true, free: true });
    o.place = { cliff: cOn.ok, cliffWhy: cOn.why, ramp: rOn.ok, rampWhy: rOn.why };
    // a footprint across two levels (made by hand: the generator never leaves one)
    let fx = -1, fy = -1;
    for (let y = 3; y < H - 4 && fx < 0; y++) for (let x = 3; x < W - 4; x++) { let ok = true; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const j = (y + dy) * W + x + dx; if (t[j] !== T.GRASS || Bld.at(x + dx, y + dy)) ok = false; } if (ok && Bld.canPlace('P', 'barracks', x, y, { noCost: true, noSeal: true, free: true }).ok) { fx = x; fy = y; break; } }
    const keep = e[(fy + 1) * W + fx + 1]; e[(fy + 1) * W + fx + 1] = keep + 1;
    const across = Bld.canPlace('P', 'barracks', fx, fy, { noCost: true, noSeal: true, free: true });
    e[(fy + 1) * W + fx + 1] = keep;
    o.across = { ok: across.ok, code: across.code };
    // roads and worn paths
    o.roadGround = typeof Roads !== 'undefined' && Roads.flat ? Roads.flat(T.RAMP) : null;
    o.wear = G.wearable(rx, ry);
    // the save
    const js = G.saveJSON(), sv = JSON.parse(js);
    o.saveIsDigits = typeof sv.map.elev === 'string' && sv.map.elev.length === W * H && /^[0-3]+$/.test(sv.map.elev);
    const before = Array.from(e).join('');
    G.newGame('terr-other', 'moderate', 'large');
    G.loadJSON(js);
    o.loaded = { same: Array.from(S.map.elev).join('') === before, tiered: S.map.tiered, typed: S.map.elev instanceof Uint8Array, again: typeof JSON.parse(G.saveJSON()).map.elev === 'string' };
    // an older save with no elevation loads flat
    delete sv.map.elev; delete sv.map.tiered;
    G.loadJSON(JSON.stringify(sv));
    o.old = { flat: S.map.elev.every(v => v === 0), tiered: S.map.tiered };
    return o;
  });
  ck('aCliffStopsEveryFoot', r.cliffBlocks.length > 0 && r.cliffBlocks.every(v => !v), r.cliffBlocks.length + ' cliff tiles, ' + r.cliffBlocks.filter(Boolean).length + ' passable');
  ck('aRampNeverDoes', r.rampPasses.length > 0 && r.rampPasses.every(v => v), r.rampPasses.length + ' ramp tiles, ' + r.rampPasses.filter(v => !v).length + ' blocked');
  ck('andAWalkBetweenTiersTakesTheRamp', r.path.len > 0 && r.path.viaRamp && !r.path.overCliff && r.path.from !== r.path.to, JSON.stringify(r.path));
  ck('noBuildingStandsOnACliffOrARamp', !r.place.cliff && !r.place.ramp, JSON.stringify(r.place));
  ck('andTheRefusalSaysItIsTooSteep', /steep/i.test(r.place.cliffWhy) && /steep/i.test(r.place.rampWhy) && /slope/i.test(r.place.rampWhy), JSON.stringify(r.place));
  ck('aFootprintAcrossTwoLevelsIsRefused', !r.across.ok && r.across.code === 'tier', JSON.stringify(r.across));
  ck('roadsAndWornPathsGoUpARamp', r.roadGround === true && r.wear === true, 'road ground ' + r.roadGround + ', wearable ' + r.wear);
  ck('theSaveCarriesTheElevation', r.saveIsDigits && r.loaded.same && r.loaded.tiered && r.loaded.typed && r.loaded.again, JSON.stringify(r.loaded));
  ck('andAnOlderSaveLoadsFlat', r.old.flat && r.old.tiered === false, JSON.stringify(r.old));

  /* ---- 8b. the seat's pass by mode, the brow, a felled step, the ramp's footpath ---- */
  const v2 = await p.evaluate(() => {
    const o = { roll: {}, choked: {} };
    CFG.W = CFG.H = CFG.SIZES.large;
    for (const m of ['calm', 'moderate', 'hard']) { let r = 0, c = 0;
      for (let s = 0; s < 40; s++) { MapGen.generate('terr-ch-' + s, m); const L = Tiers.last; if (L && L.choke) r++; if (L && L.choked) c++; }
      o.roll[m] = r; o.choked[m] = c; }
    // a brow: a world with open low ground directly north of a higher cliff
    let seed = null;
    for (let s = 0; s < 80 && !seed; s++) { const g = MapGen.generate('terr-b' + s, 'calm'); if (!g.elev) continue;
      const W = CFG.W, t = g.terrain, e = g.elev;
      for (let i = W; i < t.length - W; i++) if (t[i] === T.GRASS && t[i + W] === T.CLIFF && e[i + W] > e[i]) { seed = 'terr-b' + s; break; } }
    o.browSeed = seed;
    if (seed) {
      G.newGame(seed, 'calm', 'large'); Screens._demo = false; S.paused = true;
      const W = CFG.W, pp = Tiers._prep(); let bi = -1, cx = -1;
      for (let i = 0; i < W * CFG.H && bi < 0; i++) if (pp.brow[i]) { const b = Tiers.brinkOf(i); if (!b) continue;
        for (let c = 8; c < 24; c++) if (b[c] > 2 && b[c] < 999) { bi = i; cx = c; break; } }
      if (bi >= 0) {
        const x = bi % W, y = (bi / W) | 0, u = Units.spawn('villager', 'P', x, y); u.x = x + (cx + 0.5) / 32; u.y = y + 0.5;
        const B = R.unitBox(u), uy = u.y * 32 + 16 - CFG.SPRITE_LIFT - B, wx = Math.floor(u.x * 32);
        let cut = null; const g = { save() {}, beginPath() {}, moveTo() {}, closePath() {}, clip() {}, restore() {},
          lineTo(px, py) { if (px <= wx && wx < px + 2 && py < 1e5) cut = py; } };
        Tiers.unitClip(g, u, u.x * 32 - B / 2 - 14, u.x * 32 + B / 2 + 14, uy - 48);
        o.brow = { hid: cut == null ? null : +((uy + B - cut) / B).toFixed(2) };
        const pl = Bld.canPlace('P', 'house', x, y, { noCost: true, noSeal: true, free: true });
        o.brow.place = { ok: pl.ok, code: pl.code };
        Units.despawn(u);
      }
    }
    // a wooded step: a raised forest tile beside lower open ground keeps its rock when felled; one on level ground is stumps
    { const stepAt = (t, e, W) => { for (let i = W + 1; i < t.length - W - 1; i++) { if (t[i] !== T.FOREST || !e[i]) continue;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx, v = t[j]; if (v !== T.MOUNTAIN && v !== T.WATER && e[j] < e[i]) return i; } } return -1; };
      for (let s = 0; s < 80; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-w' + s, 'calm'); if (g.elev && stepAt(g.terrain, g.elev, CFG.W) >= 0) { G.newGame('terr-w' + s, 'calm', 'large'); o.stepSeed = 'terr-w' + s; break; } } }
    { const W = CFG.W, t = S.map.terrain, e = S.map.elev; let step = -1, flat = -1;
      for (let i = W + 1; i < t.length - W - 1; i++) { if (t[i] !== T.FOREST) continue; const x = i % W, y = (i / W) | 0; if (!MapGen.onBoard(x, y)) continue;
        let low = false, even = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx, v = t[j]; if (v === T.MOUNTAIN || v === T.WATER) continue; if (e[j] < e[i]) low = true; if (e[j] !== e[i]) even = false; }
        if (low && e[i] > 0 && step < 0) step = i; if (even && flat < 0) flat = i; }
      o.spent = { step: step < 0 ? null : Tiers.spent(step, T.STUMPS) === T.CLIFF, flat: flat < 0 ? null : Tiers.spent(flat, T.STUMPS) === T.STUMPS }; }
    // the ramp is a footpath up a pass: the road painter lays no track on it
    o.rampRoad = TIER.RAMP_ROAD;
    o.rampTrack = (() => { if (typeof Roads === 'undefined' || !Roads.gateRoads) return 'no Roads.gateRoads'; S.map.explored.fill(1);
      const gr = Roads.gateRoads(), t = S.map.terrain; let n = 0; for (const [i] of gr) if (t[i] === T.RAMP) n++; return n; })();
    return o;
  });
  ck('theSeatsPassIsRolledMostOnCalmLeastOnHard', v2.roll.calm > v2.roll.moderate && v2.roll.moderate > v2.roll.hard && v2.choked.calm >= v2.choked.hard,
    'rolled ' + JSON.stringify(v2.roll) + ', laid ' + JSON.stringify(v2.choked) + ' of 40 terraced worlds');
  ck('aManUnderTheBrowShowsHisTopHalf', !!v2.brow && v2.brow.hid != null && v2.brow.hid >= 0.18 && v2.brow.hid <= 0.75, v2.browSeed + ' ' + JSON.stringify(v2.brow));
  ck('andNothingIsBuiltUnderIt', !!v2.brow && v2.brow.place.ok === false && v2.brow.place.code === 'tier', JSON.stringify(v2.brow && v2.brow.place));
  ck('aWoodedStepFelledLeavesItsRock', v2.spent.step === true && v2.spent.flat === true, v2.stepSeed + ' ' + JSON.stringify(v2.spent));
  ck('aRampIsASlopeNotARoad', v2.rampRoad === 0 && v2.rampTrack === 0, 'RAMP_ROAD ' + v2.rampRoad + ', road tiles on ramps ' + v2.rampTrack);

  /* ---- 5c. v3 (operator, scoring v2: "I like this example's wider slope and it reads as a slope. I don't think
     we need the skinny path … make all or some of the edges of the plateau slope like that … not able to build on
     any slopes … more rocky ground and barren, less vegetation") ---- */
  const v3 = await p.evaluate(() => {
    const o = {};
    o.noPath = typeof Tiers._pathAt === 'undefined' && TIER.RAMP_PATH === undefined && TIER.RAMP_ZIG === undefined;
    // the passes: two to four wide; on a world with no seat's pass, some of a plateau's long sides are walkable slopes
    const comps = []; let flanks = 0, flankWorlds = 0, nonChoked = 0, pb = null;
    for (const size of ['medium', 'large', 'xlarge']) { CFG.W = CFG.H = CFG.SIZES[size]; const W = CFG.W, H = CFG.H;
      for (let s = 0; s < 9; s++) { const g = MapGen.generate('terr-' + size + '-' + s, 'moderate'); if (!g.elev) continue; const t = g.terrain;
        if (Tiers.last && !Tiers.last.choked) nonChoked++;
        const seen = new Uint8Array(W * H); let fl = 0;
        for (let i = 0; i < W * H; i++) { if (t[i] !== T.RAMP || seen[i]) continue; const q = [i]; seen[i] = 1; let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
          for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
            for (const d of [1, -1, W, -W]) { const j = c + d; if (t[j] === T.RAMP && !seen[j]) { seen[j] = 1; q.push(j); } } }
          comps.push(q.length); if (y1 - y0 > x1 - x0) fl++;
          // nothing is ever built on a slope
          if (pb === null) { G.newGame('terr-' + size + '-' + s, 'moderate', size); S.map.explored.fill(1); const x = q[0] % W, y = (q[0] / W) | 0; pb = Bld.canPlace('P', 'house', x, y, { noCost: true, noSeal: true, free: true }); CFG.W = CFG.H = CFG.SIZES[size]; }
        }
        flanks += fl; if (fl) flankWorlds++; } }
    o.pass = { n: comps.length, wide: comps.filter(v => v >= 2).length, sizes: comps.sort((a, b) => a - b).join(','), flanks, flankWorlds, nonChoked, place: pb && { ok: pb.ok, code: pb.code } };
    // the high ground is barren: the barren field rides the ground's fields where there are tiers, nothing on the low ground,
    // most at the lip; and the woods and bushes up there are thinned (never the seats' floors)
    { let seed = null; for (let s = 0; s < 60 && !seed; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-t' + s, 'moderate'); if (g.elev && g.elev.filter(v => v > 0).length > 60) seed = 'terr-t' + s; }
      G.newGame(seed, 'moderate', 'large'); const W = CFG.W, H = CFG.H, e = S.map.elev, t = S.map.terrain;
      const tb = Tiers.barrenField(e, t, W, H); let low = 0, lip = [], deep = [];
      // (down a slope the barren ground fades into the low ground's over two tiles: the lip is measured where it
      // drops as rock, and the low ground away from the slopes)
      const rampNear = i => { const x = i % W, y = (i / W) | 0; for (let yy = -3; yy <= 3; yy++) for (let xx = -3; xx <= 3; xx++) { const j = (y + yy) * W + x + xx; if (j >= 0 && j < W * H && t[j] === T.RAMP) return true; } return false; };
      for (let i = 0; i < W * H; i++) { if (!e[i]) { if (tb[i] && !rampNear(i)) low++; continue; } if (t[i] === T.MOUNTAIN || t[i] === T.WATER) continue;
        const x = i % W, y = (i / W) | 0; let d = 99; for (let yy = -6; yy <= 6; yy++) for (let xx = -6; xx <= 6; xx++) { const j = (y + yy) * W + x + xx; if (j < 0 || j >= W * H || t[j] === T.MOUNTAIN || t[j] === T.WATER) continue; if (e[j] < e[i]) d = Math.min(d, Math.max(Math.abs(xx), Math.abs(yy))); }
        if (d === 1) { if (!rampNear(i)) lip.push(tb[i]); } else if (d >= 3 && d < 99) deep.push(tb[i]); }
      const m = a => a.length ? a.reduce((p, v) => p + v, 0) / a.length : -1;
      let inFields = null; if (typeof TerrainX !== 'undefined' && TerrainX.buildFields) { const keep = TerrainX.F; TerrainX.buildFields(); inFields = !!TerrainX.F.tb; const sv = S.map.tiered; S.map.tiered = false; TerrainX.buildFields(); const none = !TerrainX.F.tb; S.map.tiered = sv; TerrainX.F = keep; inFields = inFields && none; }
      o.barren = { seed, low, lip: +m(lip).toFixed(2), deep: +m(deep).toFixed(2), nDeep: deep.length, inFields }; }
    { let up0 = 0, up1 = 0, seatSame = true, worlds = 0; const keep = Tiers.THIN;
      for (let s = 0; s < 40 && worlds < 8; s++) { CFG.W = CFG.H = CFG.SIZES.large; const W = CFG.W;
        Tiers.THIN = 0; const a = MapGen.generate('terr-v' + s, 'moderate'); Tiers.THIN = keep; const b2 = MapGen.generate('terr-v' + s, 'moderate');
        if (!a.elev || !b2.elev) continue; worlds++;
        const veg = v => v === T.FOREST || v === T.FERTILE;
        for (let i = 0; i < W * W; i++) { if (a.elev[i] > 0 && veg(a.terrain[i])) up0++; if (b2.elev[i] > 0 && veg(b2.terrain[i])) up1++; }
        for (const q of [a.player, a.ai].filter(Boolean)) for (let yy = -Tiers.SEAT_R; yy <= Tiers.SEAT_R; yy++) for (let xx = -Tiers.SEAT_R; xx <= Tiers.SEAT_R; xx++) { const j = (q.y + 1 + yy) * W + q.x + 1 + xx; if (j >= 0 && j < W * W && a.terrain[j] !== b2.terrain[j]) seatSame = false; } }
      Tiers.THIN = keep; o.thin = { worlds, unthinned: up0, thinned: up1, seatSame }; }
    // the wash lies under what stands on the ground (a bush keeps its colours) over the V4 ground, over it on the classic
    { const find = (t, e, W, H) => { for (let i = 0; i < t.length; i++) { const x = i % W, y = (i / W) | 0; if (x < 2 || y < 2 || x > W - 3 || y > H - 3 || t[i] !== T.GRASS || e[i] !== 1) continue; let ok = true; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (e[j] !== 1 || t[j] !== T.GRASS) ok = false; } if (ok) return i; } return -1; };
      for (let s = 0; s < 60; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-t' + s, 'moderate'); if (g.elev && find(g.terrain, g.elev, CFG.W, CFG.H) >= 0) { G.newGame('terr-t' + s, 'moderate', 'large'); break; } }
      const W = CFG.W, i = find(S.map.terrain, S.map.elev, W, CFG.H), keep = typeof TerrainX !== 'undefined' ? TerrainX._painted : undefined;
      const run = layer => { if (typeof TerrainX !== 'undefined') TerrainX._painted = layer; Tiers._tile && Tiers._tile.clear();
        const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#ff0000'; g.fillRect(4, 4, 2, 2);
        g.translate(-(i % W) * 32, -((i / W) | 0) * 32); Tiers.paint(g, i % W, (i / W) | 0); const d = g.getImageData(0, 0, 32, 32).data, k = (4 * 32 + 4) * 4;
        return { red: [d[k], d[k + 1], d[k + 2]].join(','), wash: d[(20 * 32 + 20) * 4 + 3] }; };
      o.under = i < 0 ? null : { layer: run(true), classic: run(false) }; if (typeof TerrainX !== 'undefined') TerrainX._painted = keep; Tiers._tile && Tiers._tile.clear(); }
    // the rock's foot and the passes take the tone of the ground they meet: no wash steps at a mountain tile's or a
    // pass's edge beside flat ground (the massif's top tier on a bare foot read as a pale square)
    { let worst = 0, n = 0; const keep = typeof TerrainX !== 'undefined' ? TerrainX._painted : undefined; if (typeof TerrainX !== 'undefined') TerrainX._painted = true;
      for (let s = 0; s < 40 && n < 300; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-m' + s, 'moderate'); if (!g.elev) continue; G.newGame('terr-m' + s, 'moderate', 'large');
        const W = CFG.W, H = CFG.H, t = S.map.terrain, e = S.map.elev, pp = Tiers._prep(); Tiers._tile && Tiers._tile.clear();
        const at = (x, y, px, py) => { const c = document.createElement('canvas'); c.width = c.height = 32; const gg = c.getContext('2d'); gg.translate(-x * 32, -y * 32); Tiers.paint(gg, x, y); return gg.getImageData(px, py, 1, 1).data[3]; };
        for (let y = 2; y < H - 2 && n < 300; y++) for (let x = 2; x < W - 2 && n < 300; x++) { const i = y * W + x; if (t[i] !== T.MOUNTAIN && t[i] !== T.RAMP) continue;
          for (const [dx, dy, ax, ay, bx, by] of [[1, 0, 31, 16, 0, 16], [-1, 0, 0, 16, 31, 16], [0, 1, 16, 31, 16, 0]]) { const j = i + dy * W + dx;
            if (t[j] !== T.GRASS || pp.busy[j]) continue;
            const a = at(x, y, ax, ay), b2 = at(x + dx, y + dy, bx, by); if (a === 255) continue;   // rock drawn there: no wash to see
            n++; worst = Math.max(worst, Math.abs(a - b2)); } } }
      if (typeof TerrainX !== 'undefined') TerrainX._painted = keep; Tiers._tile && Tiers._tile.clear(); o.seam = { n, worst }; }
    return o;
  });
  ck('noFootpathIsDrawnUpAPass', v3.noPath === true, 'the zigzag path and its dials are gone');
  ck('andSomeOfAPlateausSidesAreWalkableSlopes', v3.pass.flanks > 0 && v3.pass.flankWorlds > 0, v3.pass.flanks + ' slopes down a side, on ' + v3.pass.flankWorlds + ' of ' + v3.pass.nonChoked + ' worlds with no seat pass');
  ck('andNothingIsBuiltOnASlope', !!v3.pass.place && v3.pass.place.ok === false, JSON.stringify(v3.pass.place));
  ck('theHighGroundIsBarrenMostAtItsLip', v3.barren.low === 0 && v3.barren.lip > v3.barren.deep && v3.barren.deep > 0 && v3.barren.inFields !== false, JSON.stringify(v3.barren));
  ck('andItsWoodsAndBushesAreThinned', v3.thin.worlds >= 4 && v3.thin.thinned < v3.thin.unthinned * 0.95 && v3.thin.seatSame, JSON.stringify(v3.thin));
  ck('theWashLiesUnderWhatStandsOnTheGround', !!v3.under && v3.under.layer.red === '255,0,0' && v3.under.layer.wash > 0 && v3.under.classic.red !== '255,0,0', JSON.stringify(v3.under));
  ck('theRocksFootAndThePassesMeetTheGroundsTone', v3.seam.n > 20 && v3.seam.worst <= 10, v3.seam.n + ' edges, the widest step in the wash ' + v3.seam.worst + '/255');

  /* ---- 5d. v4 (operator, scoring v3: "Increase the frequency that these plateaus show up, but vary a lot more the
     cliff edges and the slopes. Slopes make a lot more sense on the sides that face the greenery and cliffs make more
     sense in smaller sections, along the water, around mountains … avoid really long ridge lines … a plateau in the
     red area under the mountain … small, medium and large") ---- */
  const v4 = await p.evaluate(() => {
    const o = { sizes: { s: 0, m: 0, l: 0 }, plat: 0, knoll: 0, massifs: 0, onPlat: 0, wide: [], open: { slope: 0, cliff: 0 }, south: { slope: 0, cliff: 0 }, longCliff: 0, runs: [], worlds: 0 };
    for (const size of ['medium', 'large', 'xlarge']) { CFG.W = CFG.H = CFG.SIZES[size]; const W = CFG.W, H = CFG.H, N = W * H;
      for (let s = 0; s < 9; s++) { const g = MapGen.generate('terr-' + size + '-' + s, 'moderate'); if (!g.elev) continue; o.worlds++;
        const L = Tiers.last, t = g.terrain, e = g.elev, wet = v => v === T.WATER || v === T.MOAT, rock = v => v === T.MOUNTAIN;
        for (const k of ['s', 'm', 'l']) o.sizes[k] += L.sizes[k]; o.plat += L.plateau; o.knoll += L.knoll;
        // every raised area is bounded: none runs across most of the board (the scarp is gone)
        const seen = new Uint8Array(N);
        for (let i0 = 0; i0 < N; i0++) { if (seen[i0] || !e[i0] || wet(t[i0]) || rock(t[i0])) continue; const q = [i0]; seen[i0] = 1; let x0 = W, x1 = 0, y0 = H, y1 = 0;
          for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
            for (const d of [1, -1, W, -W]) { const j = c + d; if (j >= 0 && j < N && !seen[j] && e[j] && !wet(t[j]) && !rock(t[j])) { seen[j] = 1; q.push(j); } } }
          if (!L.choked) o.wide.push(+(Math.max(x1 - x0 + 1, y1 - y0 + 1) / W).toFixed(2)); }
        // the mountains that stand on a plateau of their own
        const ms = new Uint8Array(N);
        for (let i0 = 0; i0 < N; i0++) { if (ms[i0] || !rock(t[i0])) continue; const q = [i0]; ms[i0] = 1; let up = false;
          for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx;
              if (rock(t[j])) { if (!ms[j]) { ms[j] = 1; q.push(j); } } else if (!wet(t[j]) && e[j] > 0) up = true; } }
          if (q.length >= 16) { o.massifs++; if (up) o.onPlat++; } }
        // the edge over open ground (no water, rock or wood beside it): its slopes and its cliffs
        const open = new Uint8Array(N);
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (t[i] !== T.CLIFF && t[i] !== T.RAMP) continue; let ok = true;
          for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) { const v = t[i + dy * W + dx]; if (wet(v) || rock(v) || v === T.FOREST || Math.abs(e[i + dy * W + dx] - e[i]) > 1) { ok = false; break; } }
          if (!ok) continue; open[i] = 1; const sl = t[i] === T.RAMP;
          o.open[sl ? 'slope' : 'cliff']++;
          if (e[i + W] < e[i] && t[i + W] !== T.CLIFF && t[i + W] !== T.RAMP) o.south[sl ? 'slope' : 'cliff']++; }
        for (const kind of [T.CLIFF, T.RAMP]) { const sn = new Uint8Array(N);
          for (let i0 = 0; i0 < N; i0++) { if (!open[i0] || t[i0] !== kind || sn[i0]) continue; const q = [i0]; sn[i0] = 1;
            for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
              for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx; if (open[j] && t[j] === kind && !sn[j]) { sn[j] = 1; q.push(j); } } }
            if (kind === T.RAMP) o.runs.push(q.length); else if (!L.choked) o.longCliff = Math.max(o.longCliff, q.length); } } } }
    return o;
  });
  { const b = { small: 0, medium: 0, large: 0 }; for (const n of v4.runs) b[n <= 2 ? 'small' : n <= 5 ? 'medium' : 'large']++;
    ck('plateausComeSmallMediumAndLarge', v4.sizes.s > 0 && v4.sizes.m > 0 && v4.sizes.l > 0, JSON.stringify(v4.sizes) + ': ' + v4.plat + ' round a mountain, ' + v4.knoll + ' knolls on open ground, ' + v4.worlds + ' worlds');
    ck('mostMountainsStandOnAPlateau', v4.massifs > 0 && v4.onPlat >= v4.massifs * 0.6, v4.onPlat + ' of ' + v4.massifs + ' massifs of 16 tiles or more');
    ck('noRidgeRunsAcrossTheLand', v4.wide.every(v => v <= 0.6), 'the widest raised area spans ' + Math.max(0, ...v4.wide) + ' of the board');
    ck('theEdgeOverOpenGroundIsMostlySlope', v4.open.slope > v4.open.cliff && v4.open.cliff > 0, JSON.stringify(v4.open));
    ck('andTheFaceTheCameraSeesMixesBoth', v4.south.cliff >= (v4.south.slope + v4.south.cliff) * 0.25 && v4.south.slope >= (v4.south.slope + v4.south.cliff) * 0.25, JSON.stringify(v4.south));
    ck('itsCliffsComeInShortStretches', v4.longCliff > 0 && v4.longCliff <= 8, 'the longest stretch of cliff over open ground: ' + v4.longCliff + ' tiles');
    ck('slopesComeSmallMediumAndLarge', ['small', 'medium', 'large'].every(k => b[k] >= v4.runs.length * 0.1), JSON.stringify(b)); }

  /* ---- 6b. the journey stays flat; 7. the picture ---- */
  const q = await p.evaluate(() => {
    const o = {};
    Scenarios.found('prologue_2');
    o.journey = { tiered: S.map.tiered, flat: S.map.elev.every(v => v === 0), cr: Array.from(S.map.terrain).filter(v => v === T.CLIFF || v === T.RAMP).length };
    // the painter: box-exact and pure
    let seed = null;
    for (let s = 0; s < 30 && !seed; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-u' + s, 'moderate'); if (g.elev && g.terrain.some(v => v === T.RAMP)) seed = 'terr-u' + s; }
    G.newGame(seed, 'moderate', 'large');
    const W = CFG.W, t = S.map.terrain;
    const tiles = []; for (let i = 0; i < t.length && tiles.length < 40; i++) if ((t[i] === T.CLIFF || t[i] === T.RAMP) && MapGen.onBoard(i % W, (i / W) | 0)) tiles.push(i);
    let outside = 0, inside = 0, impure = 0, stale = 0;
    const shot = (x, y, cold) => { if (cold) Tiers._tile = new Map();
      const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
      g.translate(32 - x * 32, 32 - y * 32); Tiers.paint(g, x, y); return g.getImageData(0, 0, 96, 96).data; };
    const same = (a, b) => { for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false; return true; };
    for (const i of tiles) {
      const x = i % W, y = (i / W) | 0;
      const d = shot(x, y, true);
      for (let py = 0; py < 96; py++) for (let px = 0; px < 96; px++) { const a = d[(py * 96 + px) * 4 + 3]; const inBox = px >= 32 && px < 64 && py >= 32 && py < 64; if (a && !inBox) outside++; if (a && inBox) inside++; }
      // painted cold twice, and once out of the tile cache: all three the same picture
      if (!same(d, shot(x, y, true)) || !same(d, shot(x, y, false))) impure++;
    }
    // the cache follows the ground: a tile below a face turned to mountain (the face goes) and back repaints as a cold paint would
    { const tm = S.map.terrain, sm = S.map.seenTerrain || tm, e = S.map.elev;
      for (const i of tiles) { const x = i % W, y = (i / W) | 0, j = i + W;
        if (tm[i] !== T.CLIFF || e[j] >= e[i] || tm[j] !== T.GRASS) continue;
        const keepT = tm[j], keepS = sm[j]; shot(x, y, false);
        tm[j] = sm[j] = T.MOUNTAIN; const warm = shot(x, y, false), cold = shot(x, y, true);
        tm[j] = keepT; sm[j] = keepS; const back = shot(x, y, false), cold2 = shot(x, y, true);
        if (!same(warm, cold) || !same(back, cold2) || same(warm, back)) stale++;
        break; } }
    o.paint = { tiles: tiles.length, outside, inside, impure, stale };
    // the minimap's colours for both new grounds
    o.mini = R.drawMini.toString().includes('#4a413f');
    // the face wears the drawn rock (js/tiers-rock.js), and its colours are the strip's own
    o.rock = (() => { if (typeof TIER_ROCK === 'undefined') return { has: false }; Tiers._init();
      // a world with a run of faces to paint (the one in hand may hold only a corner of one)
      const nf = (t, e, W) => { let n = 0; for (let i = 0; i < t.length - W; i++) if (t[i] === T.CLIFF && e[i + W] < e[i] && t[i + W] !== T.WATER && t[i + W] !== T.MOUNTAIN) n++; return n; };
      if (nf(S.map.terrain, S.map.elev, CFG.W) < 8) for (let s = 0; s < 60; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-r' + s, 'moderate'); if (g.elev && nf(g.terrain, g.elev, CFG.W) >= 8) { G.newGame('terr-r' + s, 'moderate', 'large'); break; } }
      const pal = new Set(TIER_ROCK.pal), W = CFG.W, t = S.map.terrain, e = S.map.elev; let hit = 0, faces = 0;
      for (let i = 0; i < t.length && faces < 30; i++) { const x = i % W, y = (i / W) | 0;
        if (t[i] !== T.CLIFF || !MapGen.onBoard(x, y) || e[i + W] >= e[i] || t[i + W] === T.WATER || t[i + W] === T.MOUNTAIN) continue; faces++;
        const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.translate(-x * 32, -y * 32); Tiers.paint(g, x, y);
        const d = g.getImageData(0, 0, 32, 32).data; for (let k = 0; k < d.length; k += 4) if (d[k + 3] === 255 && pal.has((d[k] << 16) | (d[k + 1] << 8) | d[k + 2])) hit++; }
      return { has: !!Tiers._tex, faces, hit }; })();
    // the V4 core: the tone field only where there are tiers
    // (off by default — the tone is the cache's wash, stepping at the painter's line — and only where there are tiers)
    o.tz = typeof TerrainX !== 'undefined' && TerrainX.buildFields ? (() => {
      const keep = TerrainX.F, k0 = TIER.CORE_LIFT, k1 = TIER.CORE_DRY;
      TerrainX.buildFields(); const off = !TerrainX.F.tz;
      TIER.CORE_LIFT = 0.1; TerrainX.buildFields(); const has = !!TerrainX.F.tz;
      const sv = S.map.tiered; S.map.tiered = false; TerrainX.buildFields(); const none = !TerrainX.F.tz; S.map.tiered = sv;
      TIER.CORE_LIFT = k0; TIER.CORE_DRY = k1; TerrainX.F = keep; return off && has && none; })() : 'no TerrainX';
    // the wash: each tier's open ground a step lighter, never on a mountain
    o.tint = (() => {
      const find = (t, e, W, H, k) => { const open = j => t[j] !== T.CLIFF && t[j] !== T.RAMP && t[j] !== T.WATER && t[j] !== T.MOUNTAIN;
        for (let i = 0; i < t.length; i++) { const x = i % W, y = (i / W) | 0; if (x < 2 || y < 2 || x > W - 3 || y > H - 3 || t[i] !== T.GRASS || e[i] !== k) continue;
          let even = true; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (e[j] !== k || !open(j)) even = false; }
          if (even) return i; } return -1; };
      for (let s = 0; s < 60; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-t' + s, 'moderate'); if (g.elev && find(g.terrain, g.elev, CFG.W, CFG.H, 1) >= 0) { G.newGame('terr-t' + s, 'moderate', 'large'); break; } }
      const W = CFG.W, e = S.map.elev, t = S.map.terrain, i0 = find(t, e, W, CFG.H, 1), iM = find(t, e, W, CFG.H, 0);
      const a = i => { if (i < 0) return -1; const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.translate(-(i % W) * 32, -((i / W) | 0) * 32); Tiers.paint(g, i % W, (i / W) | 0); return g.getImageData(16, 16, 1, 1).data[3]; };
      return { tier1: a(i0), base: a(iM) }; })();
    return o;
  });
  ck('theJourneysWorldsStayFlat', q.journey.tiered === false && q.journey.flat && q.journey.cr === 0, JSON.stringify(q.journey));
  ck('thePictureStaysInItsOwnTile', q.paint.tiles > 10 && q.paint.inside > 0 && q.paint.outside === 0, JSON.stringify(q.paint));
  ck('andIsAPureFunctionOfTheWorld', q.paint.impure === 0, JSON.stringify(q.paint));
  ck('andTheTileCacheFollowsTheGround', q.paint.stale === 0, JSON.stringify(q.paint));
  ck('theMinimapKnowsCliffsAndRamps', q.mini === true, 'cliff and ramp colours in R.drawMini');
  ck('theFaceWearsTheDrawnRock', q.rock.has && q.rock.faces > 3 && q.rock.hit > 200, JSON.stringify(q.rock));
  { let cur = true; try { execFileSync('node', [join(root, 'tools/cliff-art.mjs'), '--check'], { stdio: 'pipe' }); } catch (e) { cur = false; }
    ck('andTheRockIsTheMastersInstall', cur, 'node tools/cliff-art.mjs --check'); }
  ck('theCoreTakesTheTiersToneOnlyWhereThereAreTiers', q.tz === true, String(q.tz));
  ck('eachTierIsAStepLighterThanTheBase', q.tint.tier1 > 0 && q.tint.base === 0, JSON.stringify(q.tint));
  await ctx.close();
}

console.log(JSON.stringify(res, null, 1));
const bad = errs.filter(e => !/supabase|fetch|TUNNEL|net::|tainted/i.test(e));
if (bad.length) { console.log('page errors:', bad.slice(0, 5)); fails.push('pageErrors'); }
console.log(fails.length ? 'FAILURES: ' + fails.join(', ') : 'ALL TERRACE CHECKS PASS');
await b.close();
process.exit(fails.length ? 1 : 0);
