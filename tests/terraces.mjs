/* THE TERRACES CONTRACT (js/tiers.js) — the land steps in large flat tiers,
   joined by short impassable cliffs and walkable ramps.

     1. WHO: on in the live game since build 277 (CFG.TIERS.ON) for a person's
        browser, flat for an automated one unless it asks; on for this device with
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
    10. V7 (the operator, on build 266: "Did we get rid of all rocky edges? That was
        working okay … the grassy slopes helped to mix things up … I've tried several
        games and can't find any plateaus"): a plateau's edge is ROCK with slopes cut
        into it as runs; no straight stretch longer than CLIFF_MAX stands without a
        pass; the face the camera sees is mostly rock and two tiles tall in most
        worlds; no brow (nothing of the high ground is drawn over the ground north
        of it, so no man is cut off and the ground there builds); a plateau stands
        near most towns and the phone's opening view shows it, the hall always whole
        on the screen; a flat world opens where it always did.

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
  // a person's browser: the live game founds terraced worlds (build 277)
  const ctx = await b.newContext({ viewport: { width: 430, height: 880 } });
  await ctx.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true }); } catch (e) {} });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + root + '/index.html?prologue=0');
  await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 60000 });
  const r = await p.evaluate(() => {
    const on = Tiers.on(), cfg = CFG.TIERS.ON, bot = navigator.webdriver;
    CFG.W = CFG.H = CFG.SIZES.large;
    let vis = 0;
    for (let s = 0; s < 6; s++) { const g = MapGen.generate('terr-live-' + s, 'moderate'); if (g.elev && g.terrain.some(v => v === T.CLIFF || v === T.RAMP)) vis++; }
    return { on, cfg, bot, vis };
  });
  ck('theLiveGameIsTerraced', r.on === true && r.cfg === true && r.bot === false && r.vis >= 5, JSON.stringify(r));
  await ctx.close();
}
{
  const { p, ctx } = await page('');
  const r = await p.evaluate(() => {
    const on = Tiers.on(), cfg = CFG.TIERS.ON;
    CFG.W = CFG.H = CFG.SIZES.large;
    const g = MapGen.generate('terr-off', 'moderate');
    let cr = 0; for (const v of g.terrain) if (v === T.CLIFF || v === T.RAMP) cr++;
    return { on, cfg, elev: !!g.elev, cr };
  });
  // an automated browser founds the flat world its seed always made, unless it asks
  ck('butAnAutomatedBrowserIsFlatUnlessItAsks', r.on === false && r.cfg === true && !r.elev && r.cr === 0, JSON.stringify(r));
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
      // (a wood, a deposit or a bush is cleared in time — the generator lays the tiers before them, and its joining
      // (Tiers._joined) walks through them; what the tiers must never do is wall ground in with cliffs)
      const walk = i => { const v = t[i]; return v !== T.WATER && v !== T.MOUNTAIN && v !== T.CLIFF && v !== T.MOAT; };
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
          const seats = [a.spawns.player, a.spawns.ai].filter(Boolean);
          // (a seat on a mesa of its own keeps the flat top the mesa leaves it — Tiers.last.seatFlat, at least 4.8 tiles)
          const L0 = Tiers.last;
          for (const s of seats) { const se = e[(s.y + 1) * W + s.x + 1], fr = s === a.spawns.player && L0.choked && L0.seatFlat ? Math.min(Tiers.SEAT_R, L0.seatFlat) : Tiers.SEAT_R;
            if (s === a.spawns.player && L0.choked && L0.seatFlat) w.seatFlat = +L0.seatFlat.toFixed(2);
            for (let dy = -7; dy <= 8; dy++) for (let dx = -7; dx <= 8; dx++) {
              const x = s.x + dx, y = s.y + dy; if (!MapGen.onBoard(x, y)) continue;
              if (Math.hypot(x + 0.5 - (s.x + 1), y + 0.5 - (s.y + 1)) > fr - 1.5) continue;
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
    // v7: a knoll is a mesa with rock all round, so north drops are many — but the face the camera sees still outnumbers
    // them (and stands two tiles tall: theFaceTheCameraSeesStandsTwoTilesTall), and a north drop is drawn as its crest
    ck('theHighGroundFacesTheCamera', S_ > 40 && S_ > N_, S_ + ' tiles of south face, ' + N_ + ' of north drop'); }
  { const cs = T_.filter(w => w.cliffShore > 0), worst = cs.map(w => w.cliffShore / (w.cliffShore + w.beach));
    ck('aCliffCoastLeavesMostOfTheShoreABeach', cs.length > 0 && worst.every(v => v <= 0.5), cs.length + ' worlds with a cliff coast, most cliff ' + (Math.max(0, ...worst) * 100).toFixed(0) + '% of the shore'); }
  const byLf = {};
  for (const w of T_) (byLf[w.lf] = byLf[w.lf] || []).push(w.flat);
  const flatLine = Object.entries(byLf).map(([k, a]) => k + ' ' + (a.reduce((s, v) => s + v, 0) / a.length * 100).toFixed(1) + '% (min ' + (Math.min(...a) * 100).toFixed(1) + ')').join(', ');
  ck('theFlatBuildableLandIsTheLargeMajority', T_.every(w => w.flat >= 0.82), flatLine);
  ck('waterAlwaysSitsLowest', T_.every(w => w.wetHigh === 0), g.bad.filter(w => w.wetHigh).map(w => w.seed).join(',') || 'every water tile on the base tier');
  ck('aMountainIsNeverInAPit', T_.every(w => w.pit === 0), g.bad.filter(w => w.pit).map(w => w.seed + ':' + w.pit).join(',') || 'every mountain at the highest tier beside it');
  { const fl = T_.filter(w => w.seatFlat).map(w => w.seatFlat);
    ck('everySeatIsKeptFlat', T_.every(w => w.seatCliff === 0) && fl.every(v => v >= 4.7), (g.bad.filter(w => w.seatCliff).map(w => w.seed + ':' + w.seatCliff).join(',') || 'no cliff or ramp, and one level, within ' + (6 - 1.5) + ' of a hall') + (fl.length ? '; a mesa seat\'s flat top ' + fl.join(', ') + ' tiles' : '')); }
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
    // a man on a slope's tile walks slower up it and a little slower down it, and at his pace across it or on
    // the flat (Units.followPath, the real step): one step of 0.1 s toward a tile each way, the distance measured
    const passable = (x, y) => MapGen.onBoard(x, y) && Path.passable(x, y, 'P');
    let si = -1, lat = null;
    for (let i = 0; i < W * H && si < 0; i++) {
      if (t[i] !== T.RAMP || !pp.rdir[i]) continue;
      const x = i % W, y = (i / W) | 0, u2 = [[0, -1], [0, 1], [-1, 0], [1, 0]][pp.rdir[i] - 1];
      if (!passable(x + u2[0], y + u2[1]) || !passable(x - u2[0], y - u2[1])) continue;
      for (const s of [[u2[1], u2[0]], [-u2[1], -u2[0]]]) if (passable(x + s[0], y + s[1])) { lat = s; si = i; break; }
    }
    let fi = -1; for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (t[i] === T.GRASS && passable(x, y) && passable(x + 1, y) && !Tiers.rampUp(x, y)) { fi = i; break; } }
    const stepTo = (x, y, tx, ty) => { const u = { kind: 'villager', owner: 'P', speed: 1, x: x + 0.5, y: y + 0.5, path: [{ x: tx, y: ty }], pathI: 0 };
      Units.followPath(u, 0.1); return +(Math.hypot(u.x - x - 0.5, u.y - y - 0.5) / 0.1).toFixed(3); };
    o.pace = null;
    if (si >= 0 && fi >= 0) { const x = si % W, y = (si / W) | 0, u2 = [[0, -1], [0, 1], [-1, 0], [1, 0]][pp.rdir[si] - 1], fx0 = fi % W, fy0 = (fi / W) | 0;
      o.pace = { up: stepTo(x, y, x + u2[0], y + u2[1]), down: stepTo(x, y, x - u2[0], y - u2[1]), across: stepTo(x, y, x + lat[0], y + lat[1]),
        flat: stepTo(fx0, fy0, fx0 + 1, fy0), UPHILL: TIER.UPHILL, DOWNHILL: TIER.DOWNHILL }; }
    // a man at the foot of a wall the camera sees walks round it to the top — never across the rock
    o.round = null;
    for (let i = W; i < W * (H - 2) && !o.round; i++) {
      if (t[i] !== T.CLIFF || !passable(i % W, ((i / W) | 0) + 1) || e[i + W] >= e[i]) continue;
      let j = i; while (j - W >= 0 && t[j - W] === T.CLIFF) j -= W; j -= W;
      if (j < 0 || e[j] !== e[i] || !passable(j % W, (j / W) | 0)) continue;
      const bx = i % W, by = ((i / W) | 0) + 1, ux = j % W, uy = (j / W) | 0;
      const pth = Path.find(bx, by, ux, uy, 'P') || [];
      const at = n => (n.y != null ? (n.y | 0) * W + (n.x | 0) : n[1] * W + n[0]);
      o.round = { len: pth.length, straight: by - uy, overCliff: pth.some(n => t[at(n)] === T.CLIFF), viaRamp: pth.some(n => t[at(n)] === T.RAMP) };
    }
    // a house goes up on a plateau's top like on any ground, and stands on its own level (the town's reach set aside:
    // with no building of the player's standing the anchor rule asks nothing, so only the ground answers)
    let ti = -1, why = {};
    const keepB = S.buildings; S.buildings = keepB.filter(b => b.owner !== 'P'); Bld._block = null;
    for (let i = 0; i < W * H && ti < 0; i++) { const x = i % W, y = (i / W) | 0; if (e[i] < 1 || t[i] !== T.GRASS || !MapGen.onBoard(x, y)) continue;
      let flat = true; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx; if (e[j] !== e[i] || t[j] === T.CLIFF || t[j] === T.RAMP) flat = false; }
      if (flat) { S.map.explored.fill(1); const cp = Bld.canPlace('P', 'house', x, y, { noCost: true, noSeal: true, free: true }); if (cp.ok) ti = i; else why[cp.code] = (why[cp.code] || 0) + 1; } }
    S.buildings = keepB; Bld._block = null;
    o.top = ti >= 0 ? { level: e[ti] } : { refused: why };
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
  {
    const pc = r.pace, near = (a, b) => Math.abs(a - b) < 0.02;
    ck('aManIsSlowGoingUpASlopeAndCarefulComingDown', !!pc && near(pc.up, pc.flat * pc.UPHILL) && near(pc.down, pc.flat * pc.DOWNHILL)
      && near(pc.across, pc.flat) && pc.up < pc.down && pc.down < pc.flat, JSON.stringify(pc));
    const rd = r.round;
    ck('andWalksRoundAWallToTheTop', !!rd && rd.len > 0 && !rd.overCliff && rd.viaRamp && rd.len > rd.straight + 1, JSON.stringify(rd));
    ck('aPlateausTopBuildsLikeAnyGround', !!r.top && r.top.level >= 1, JSON.stringify(r.top));
  }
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
    // NO BROW (v7): nothing of the high ground is drawn over the ground north of it — no man is cut off there, and
    // the ground directly north of a higher cliff builds like any other (its refusal, if any, is never 'tier')
    let seed = null;
    for (let s = 0; s < 80 && !seed; s++) { const g = MapGen.generate('terr-b' + s, 'calm'); if (!g.elev) continue;
      const W = CFG.W, t = g.terrain, e = g.elev;
      for (let i = W; i < t.length - W; i++) if (t[i] === T.GRASS && t[i + W] === T.CLIFF && e[i + W] > e[i]) { seed = 'terr-b' + s; break; } }
    o.browSeed = seed;
    if (seed) {
      G.newGame(seed, 'calm', 'large'); Screens._demo = false; S.paused = true; S.map.explored.fill(1);
      const W = CFG.W, t = S.map.terrain, e = S.map.elev; let bi = -1;
      for (let i = W; i < t.length - W && bi < 0; i++) if (t[i] === T.GRASS && t[i + W] === T.CLIFF && e[i + W] > e[i] && !Bld.at(i % W, (i / W) | 0)) bi = i;
      const x = bi % W, y = (bi / W) | 0, u = Units.spawn('villager', 'P', x, y); u.x = x + 0.5; u.y = y + 0.5;
      const g = { save() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, clip() {}, restore() {} };
      const pl = Bld.canPlace('P', 'house', x, y, { noCost: true, noSeal: true, free: true });
      // (build 273) a row farther north, off the foot of the high ground, builds like any other
      let fy = y - 1; while (fy > 1 && Tiers.atFoot(x, fy)) fy--;
      const pl2 = Bld.canPlace('P', 'house', x, fy, { noCost: true, noSeal: true, free: true });
      o.brow = { clip: Tiers.unitClip(g, u, 0, 64, 0), brink: Tiers.brinkOf(bi), browAt: Tiers.browAt(x, y),
        place: { ok: pl.ok, code: pl.code, why: pl.why }, beyond: { ok: pl2.ok, code: pl2.code, dy: y - fy } };
      Units.despawn(u);
    }
    // a wooded step: a raised forest tile beside lower open ground keeps its rock when felled; one on level ground is stumps
    // (v8: a step on the board — the check below counts none in the off-map rim, so neither may the pick)
    { const stepAt = (t, e, W) => { for (let i = W + 1; i < t.length - W - 1; i++) { if (t[i] !== T.FOREST || !e[i] || !MapGen.onBoard(i % W, (i / W) | 0)) continue;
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
  ck('noManIsCutOffNorthOfTheHighGround', !!v2.brow && v2.brow.clip === false && v2.brow.brink === null && v2.brow.browAt === false, v2.browSeed + ' ' + JSON.stringify(v2.brow));
  // (build 273, the operator: a building against the high ground's back "should be far below") the ground at the
  // foot of a higher cliff refuses a building in its own words; the ground past it builds like any other
  ck('theGroundAtItsFootRefusesABuildingAndTheGroundBeyondDoesNot',
    !!v2.brow && v2.brow.place.code === 'tier' && /foot of the high ground/.test(v2.brow.place.why || '') && v2.brow.beyond.code !== 'tier',
    JSON.stringify(v2.brow && { place: v2.brow.place, beyond: v2.brow.beyond }));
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
    { let up0 = 0, up1 = 0, stood = 0, felled = 0, seatSame = true, worlds = 0; const keep = Tiers.THIN;
      for (let s = 0; s < 80 && worlds < 24; s++) { CFG.W = CFG.H = CFG.SIZES.large; const W = CFG.W;
        // (what the thinning itself takes is read inside it: the start's floors plant afterwards, on draws of their own,
        // so the two worlds' surrounds can differ by a replanted bush the thinning never touched)
        const thin0 = Tiers.thin; let took = [];
        Tiers.THIN = 0; const a = MapGen.generate('terr-v' + s, 'moderate'); Tiers.THIN = keep;
        Tiers.thin = function (t, e, W2, H2, o2, res) { const pre = t.slice(), n = thin0.call(this, t, e, W2, H2, o2, res); took = [];
          for (let i = 0; i < t.length; i++) { if (e[i] > 0 && (pre[i] === T.FOREST || pre[i] === T.FERTILE)) stood++; if (pre[i] !== t[i]) took.push(i); } felled += took.length; return n; };
        let b2; try { b2 = MapGen.generate('terr-v' + s, 'moderate'); } finally { Tiers.thin = thin0; }
        if (!a.elev || !b2.elev) continue; worlds++;
        const veg = v => v === T.FOREST || v === T.FERTILE;
        // (counted where the thinning applies: the seats' surrounds keep their woods — a knoll by the town stands in
        // them — and the start's floors replant there)
        const far = i => [a.spawns.player, a.spawns.ai].filter(Boolean).every(q => Math.hypot(i % W + 0.5 - (q.x + 1), ((i / W) | 0) + 0.5 - (q.y + 1)) > 14);
        for (let i = 0; i < W * W; i++) { if (!far(i)) continue; if (a.elev[i] > 0 && veg(a.terrain[i])) up0++; if (b2.elev[i] > 0 && veg(b2.terrain[i])) up1++; }
        for (const i of took) if ([b2.spawns.player, b2.spawns.ai].filter(Boolean).some(q => Math.hypot(i % W + 0.5 - (q.x + 1), ((i / W) | 0) + 0.5 - (q.y + 1)) < Tiers.SEAT_R + 2)) seatSame = false; }
      Tiers.THIN = keep; o.thin = { worlds, unthinned: up0, thinned: up1, stood, felled, seatSame }; }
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
    { let worst = 0, n = 0, over10 = 0; const keep = typeof TerrainX !== 'undefined' ? TerrainX._painted : undefined; if (typeof TerrainX !== 'undefined') TerrainX._painted = true;
      for (let s = 0; s < 40 && n < 300; s++) { CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('terr-m' + s, 'moderate'); if (!g.elev) continue; G.newGame('terr-m' + s, 'moderate', 'large');
        const W = CFG.W, H = CFG.H, t = S.map.terrain, e = S.map.elev, pp = Tiers._prep(); Tiers._tile && Tiers._tile.clear();
        /* the wash's mean along the shared edge (build 278: the design port's wash carries gravel flecks pixel by
           pixel, so one pixel either side read the texture as a step; a step is the whole edge's tone moving) —
           255 when rock is drawn anywhere on that edge */
        const at = (x, y, px, py) => { const c = document.createElement('canvas'); c.width = c.height = 32; const gg = c.getContext('2d'); gg.translate(-x * 32, -y * 32); Tiers.paint(gg, x, y);
          const d = py === 16 ? gg.getImageData(px, 0, 1, 32).data : gg.getImageData(0, py, 32, 1).data; let s = 0;
          for (let k = 3; k < d.length; k += 4) { if (d[k] === 255) return 255; s += d[k]; } return s / 32; };
        for (let y = 2; y < H - 2 && n < 300; y++) for (let x = 2; x < W - 2 && n < 300; x++) { const i = y * W + x; if (t[i] !== T.MOUNTAIN && t[i] !== T.RAMP) continue;
          for (const [dx, dy, ax, ay, bx, by] of [[1, 0, 31, 16, 0, 16], [-1, 0, 0, 16, 31, 16], [0, 1, 16, 31, 16, 0]]) { const j = i + dy * W + dx;
            if (t[j] !== T.GRASS || pp.busy[j]) continue;
            const a = at(x, y, ax, ay), b2 = at(x + dx, y + dy, bx, by); if (a === 255) continue;   // rock drawn there: no wash to see
            n++; worst = Math.max(worst, Math.abs(a - b2)); if (Math.abs(a - b2) > 10) over10++; } } }
      if (typeof TerrainX !== 'undefined') TerrainX._painted = keep; Tiers._tile && Tiers._tile.clear(); o.seam = { n, worst, over10 }; }
    return o;
  });
  ck('noFootpathIsDrawnUpAPass', v3.noPath === true, 'the zigzag path and its dials are gone');
  ck('andSomeOfAPlateausSidesAreWalkableSlopes', v3.pass.flanks > 0 && v3.pass.flankWorlds > 0, v3.pass.flanks + ' slopes down a side, on ' + v3.pass.flankWorlds + ' of ' + v3.pass.nonChoked + ' worlds with no seat pass');
  ck('andNothingIsBuiltOnASlope', !!v3.pass.place && v3.pass.place.ok === false, JSON.stringify(v3.pass.place));
  ck('theHighGroundIsBarrenMostAtItsLip', v3.barren.low === 0 && v3.barren.lip > v3.barren.deep && v3.barren.deep > 0 && v3.barren.inFields !== false, JSON.stringify(v3.barren));
  // (the share is read where the thinning acts: the berry patches laid after it keep a world's food to the unit, so a
  // bush it took from the high ground may be planted again there, build 287)
  ck('andItsWoodsAndBushesAreThinned', v3.thin.worlds >= 4 && v3.thin.thinned < v3.thin.unthinned && v3.thin.felled > v3.thin.stood * 0.05 && v3.thin.seatSame, JSON.stringify(v3.thin));
  ck('theWashLiesUnderWhatStandsOnTheGround', !!v3.under && v3.under.layer.red === '255,0,0' && v3.under.layer.wash > 0 && v3.under.classic.red !== '255,0,0', JSON.stringify(v3.under));
  /* (build 278: measured as the edge's mean, the design port's scree wash at a mountain's foot steps one edge in
     301 to 12.8 and the next to 7.3; a pale square read 60 and more) */
  ck('theRocksFootAndThePassesMeetTheGroundsTone', v3.seam.n > 20 && v3.seam.worst <= 16 && v3.seam.over10 * 100 <= v3.seam.n,
    v3.seam.n + ' edges, the widest step in the wash ' + v3.seam.worst.toFixed(1) + '/255, ' + v3.seam.over10 + ' over 10');

  /* ---- 5d. v4 (operator, scoring v3: "Increase the frequency that these plateaus show up, but vary a lot more the
     cliff edges and the slopes. Slopes make a lot more sense on the sides that face the greenery and cliffs make more
     sense in smaller sections, along the water, around mountains … avoid really long ridge lines … a plateau in the
     red area under the mountain … small, medium and large") ---- */
  const v4 = await p.evaluate(() => {
    const o = { sizes: { s: 0, m: 0, l: 0 }, plat: 0, knoll: 0, massifs: 0, onPlat: 0, wide: [], open: { slope: 0, cliff: 0 }, south: { slope: 0, cliff: 0 }, longCliff: 0, runs: [], worlds: 0, straight: [], bare: [] };
    for (const size of ['medium', 'large', 'xlarge']) { CFG.W = CFG.H = CFG.SIZES[size]; const W = CFG.W, H = CFG.H, N = W * H;
      for (let s = 0; s < 9; s++) { const g = MapGen.generate('terr-' + size + '-' + s, 'moderate'); if (!g.elev) continue; o.worlds++;
        const L = Tiers.last, t = g.terrain, e = g.elev, wet = v => v === T.WATER || v === T.MOAT, rock = v => v === T.MOUNTAIN;
        for (const k of ['s', 'm', 'l']) o.sizes[k] += L.sizes[k]; o.plat += L.plateau; o.knoll += L.knoll;
        // every raised area is bounded: none runs across most of the board (the scarp is gone). (v8: measured on the
        // board — the off-map rim copies the tier inside it, a mountain's too, and a flood through the black joined two
        // plateaus the land itself keeps apart)
        const seen = new Uint8Array(N), on = j => MapGen.onBoard(j % W, (j / W) | 0);
        for (let i0 = 0; i0 < N; i0++) { if (seen[i0] || !e[i0] || wet(t[i0]) || rock(t[i0]) || !on(i0)) continue; const q = [i0]; seen[i0] = 1; let x0 = W, x1 = 0, y0 = H, y1 = 0;
          for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
            for (const d of [1, -1, W, -W]) { const j = c + d; if ((d === 1 && x === W - 1) || (d === -1 && x === 0)) continue; if (j >= 0 && j < N && !seen[j] && e[j] && !wet(t[j]) && !rock(t[j]) && on(j)) { seen[j] = 1; q.push(j); } } }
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
        // v7: a straight stretch of edge (each tile falling the same orthogonal way onto open ground, its own tier open
        // behind it, land all round — Tiers._edges' own reading) longer than CLIFF_MAX holds a slope
        { const LOW = [null, [0, 1], [0, -1], [1, 0], [-1, 0]];
          const openT = (j, k) => !wet(t[j]) && !rock(t[j]) && e[j] === k && t[j] !== T.CLIFF && t[j] !== T.RAMP;
          const dirOf = i => { if (t[i] !== T.CLIFF && t[i] !== T.RAMP) return 0; const k = e[i]; if (!k) return 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (j === i || rock(t[j])) continue; if (wet(t[j]) || e[j] < k - 1) return 0; }
            let d = 0, n = 0; for (let dd = 1; dd <= 4; dd++) { const [lx, ly] = LOW[dd], l = i + ly * W + lx, u = i - ly * W - lx; if (openT(l, k - 1) && openT(u, k)) { d = dd; n++; } }
            return n === 1 ? d : 0; };
          const dir = new Uint8Array(N); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) dir[y * W + x] = dirOf(y * W + x);
          const dn = new Uint8Array(N);
          for (let i0 = 0; i0 < N; i0++) { const d = dir[i0]; if (!d || dn[i0]) continue; const step = d <= 2 ? 1 : W;
            let s0 = i0; while (dir[s0 - step] === d && !dn[s0 - step]) s0 -= step;
            let L = 0, ramp = false; for (let j = s0; dir[j] === d && !dn[j]; j += step) { dn[j] = 1; L++; if (t[j] === T.RAMP) ramp = true; }
            o.straight.push(L); if (L > Tiers.CLIFF_MAX && !ramp) o.bare.push(L); } }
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
    // v7 (operator: "Did we get rid of all rocky edges? That was working okay … the grassy slopes helped to mix things up"):
    // the edge over open ground is rock with slopes cut into it, the face the camera sees mostly rock, and no long
    // straight stretch stands without a pass
    const tot = v4.open.slope + v4.open.cliff, sTot = v4.south.slope + v4.south.cliff;
    ck('theEdgeOverOpenGroundIsRockWithSlopesCutIn', v4.open.cliff > v4.open.slope && v4.open.slope >= tot * 0.06, JSON.stringify(v4.open) + ' (' + (v4.open.slope / Math.max(1, tot) * 100).toFixed(0) + '% slope)');
    ck('andTheFaceTheCameraSeesIsMostlyRock', v4.south.cliff >= sTot * 0.6 && v4.south.slope > 0, JSON.stringify(v4.south));
    ck('noLongStraightStretchStandsWithoutAPass', v4.straight.length > 20 && v4.bare.length === 0, v4.straight.length + ' straight stretches, the longest ' + Math.max(0, ...v4.straight) + (v4.bare.length ? ', BARE: ' + v4.bare.join(',') : ', every one past ' + 12 + ' cut by a slope'));
    // (a lone tile is a pass Tiers._ramps cut on a bend to join two regions, where the run could not widen)
    ck('andASlopeIsMostlyARunNotALoneTile', v4.runs.length > 10 && v4.runs.filter(n => n >= 2).length >= v4.runs.length * 0.6, JSON.stringify(b) + ' of ' + v4.runs.length + ' slopes, ' + v4.runs.filter(n => n < 2).length + ' a lone tile'); }

  /* ---- 5e. v7 (operator, on build 266: "I've tried several games and can't find any plateaus"): a plateau near the
     town, the phone's opening view on it (the hall always whole on the screen), the face the camera sees two tiles
     tall; a flat world opens where it always did ---- */
  const v7 = await p.evaluate(() => {
    const o = { worlds: 0, near: 0, view: 0, deep: 0, deepWorlds: 0, flatNull: null, hallKept: true, lost: [] };
    for (const size of ['medium', 'large']) for (let s = 0; s < 12; s++) {
      CFG.W = CFG.H = CFG.SIZES[size]; const m = ['calm', 'moderate', 'hard'][s % 3];
      G.newGame('terr-near-' + size + s, m, size);
      if (!S.map.tiered) continue; o.worlds++;
      const W = CFG.W, H = CFG.H, t = S.map.terrain, e = S.map.elev, tc = Bld.tcOf('P'), hx = tc.x + 1, hy = tc.y + 1, he = e[tc.y * W + tc.x];
      let best = 99, dn = 0;
      for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0, v = t[i];
        if (v !== T.WATER && v !== T.MOAT && v !== T.MOUNTAIN && e[i] !== he) best = Math.min(best, Math.hypot(x + 0.5 - hx, y + 0.5 - hy));
        if (v === T.CLIFF && y + 2 < H && t[i + W] === T.CLIFF && e[i + 2 * W] < e[i] && t[i + 2 * W] !== T.CLIFF && t[i + 2 * W] !== T.MOUNTAIN && t[i + 2 * W] !== T.WATER) dn++; }
      if (best <= 12) o.near++;
      if (dn > 0) { o.deep += dn; o.deepWorlds++; }
      // the phone's opening view (430 x 932 at the zoom it opens at, 1.7; the bars 108 and 170 px): what it shows
      // (the minimap's box, as the stylesheet puts it on a phone, covers the view's top right: nothing under it is seen)
      const MM = { x0: 430 - 9 - 106, y0: 104, x1: 430, y1: 216 };
      const sh = Tiers.openingShift(tc, 1.7, 430, 932, 108, 170, MM);
      const VW = 430 / 1.7 / 32, VH = 932 / 1.7 / 32, T0 = 108 / 1.7 / 32, VB = (932 - 278) / 1.7 / 32;
      const cx = tc.x + 0.5 + (sh ? sh.dx : 0), cy = tc.y + 0.5 + (sh ? sh.dy : 0), x0 = cx - VW / 2, x1 = cx + VW / 2, y0 = cy - VH / 2 + T0, y1 = y0 + VB;
      const under = (x, y) => { const qx = (x - x0) * 54.4, qy = (y - (cy - VH / 2)) * 54.4; return qx > MM.x0 && qx < MM.x1 && qy > MM.y0 && qy < MM.y1; };
      let n = 0; for (let i = 0; i < W * H; i++) { const x = i % W + 0.5, y = ((i / W) | 0) + 0.5; if ((t[i] === T.CLIFF || t[i] === T.RAMP) && x > x0 && x < x1 && y > y0 && y < y1 && !under(x, y)) n++; }
      if (under(tc.x + 1, tc.y + 1)) { o.hallKept = false; o.lost.push(size + s + ':minimap'); }
      if (n >= 4) o.view++;
      if (tc.x < x0 + 0.5 || tc.x + 2 > x1 - 0.5 || tc.y < y0 + 0.5 || tc.y + 2 > y1 - 0.5) { o.hallKept = false; o.lost.push(size + s); }
    }
    // a world with no terraces opens on its hall, as it always did
    { const sv = S.map.tiered; S.map.tiered = false; o.flatNull = Tiers.openingShift(Bld.tcOf('P'), 1.7, 430, 932, 108, 170) === null; S.map.tiered = sv; }
    return o;
  });
  ck('aPlateauStandsNearMostTowns', v7.worlds >= 18 && v7.near >= v7.worlds * 0.7, v7.near + ' of ' + v7.worlds + ' terraced worlds have raised ground within 12 tiles of the hall');
  ck('andThePhonesOpeningViewShowsIt', v7.view >= v7.worlds * 0.45 && v7.hallKept, v7.view + ' of ' + v7.worlds + ' opening views show its rock, ' + (v7.hallKept ? 'the hall always whole on the screen' : 'A HALL LEFT THE SCREEN: ' + v7.lost.join(',')));
  ck('aFlatWorldOpensWhereItAlwaysDid', v7.flatNull === true, String(v7.flatNull));
  ck('theFaceTheCameraSeesStandsTwoTilesTall', v7.deepWorlds >= v7.worlds * 0.4, v7.deep + ' face tiles two deep, on ' + v7.deepWorlds + ' of ' + v7.worlds + ' worlds');

  /* ---- 5f. v7b (operator, on v7's first look: the rock ring read as a stone wall, a small plateau showed no wall at
     all, its slopes stood in tile-shaped patches): an edge the camera cannot look into is the top running out to
     the drop; every plateau keeps the wall the camera sees, on the board, with no stub of it beside a pass; a slope
     is one smooth surface ---- */
  const v7b = await p.evaluate(() => {
    const o = { worlds: 0, regions: 0, faceless: [], south: 0, stubs: 0, edge: null, smooth: null };
    const isW = v => v === T.WATER || v === T.MOAT;
    for (const size of ['medium', 'large']) for (let s = 0; s < 12; s++) {
      CFG.W = CFG.H = CFG.SIZES[size]; const m = ['calm', 'moderate', 'hard'][s % 3];
      const g = MapGen.generate('terr-wall-' + size + s, m); if (!g.elev) continue; o.worlds++;
      const W = CFG.W, H = CFG.H, t = g.terrain, e = g.elev;
      const face = i => t[i] === T.CLIFF && !isW(t[i]) && (isW(t[i + W]) || (t[i + W] !== T.CLIFF && t[i + W] !== T.MOUNTAIN && e[i + W] < e[i]));
      // every plateau of any size (its ground and its ring, 4-connected, the mountains left out) shows its wall
      const lab = new Int32Array(W * H).fill(-1); let nl = 0;
      for (let i0 = 0; i0 < W * H; i0++) {
        if (lab[i0] >= 0 || !e[i0] || t[i0] === T.MOUNTAIN || isW(t[i0])) continue;
        const q = [i0]; lab[i0] = nl; let faces = 0, n = 0, wooded = 0;
        for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; n++; if (face(c)) faces++; if (t[c] === T.FOREST) wooded++;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const j = yy * W + xx; if (lab[j] >= 0 || !e[j] || t[j] === T.MOUNTAIN || isW(t[j]) || e[j] < 1) continue; lab[j] = nl; q.push(j); } }
        // where it could show one at all: its tiles with lower open ground or the water below them (a plateau whose
        // south is the range itself has its wall in the rock — the mountain is drawn there)
        let room = 0; for (const c of q) { const sj = c + W; if (sj >= W * H || lab[sj] === nl) continue; if (isW(t[sj]) || (t[sj] !== T.MOUNTAIN && t[sj] !== T.CLIFF && e[sj] < e[c])) room++; }
        // (a bluff hides in its wood by design: its face is the pass and the wood's edge)
        const bluff = (Tiers.last && Tiers.last.bluffAt || []).some(i => lab[i] === nl);
        nl++;
        // (a wood's high ground shows its wall only where the wood leaves it open: its face is the wood's edge)
        if (n >= 20 && wooded < n * 0.4 && room >= 3 && !bluff) { o.regions++; if (faces < 3) o.faceless.push(size + s + ':' + n + '/' + faces); }
      }
      // nothing raised along the board's south edge but a mountain's own tier (a wall laid off the board never shows)
      for (let y = H - Tiers.SOUTH_ROOM; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (e[i] && t[i] !== T.MOUNTAIN && !isW(t[i]) && !(e[i - W] && t[i - W] === T.MOUNTAIN)) o.south++; }
      // no stub of a wall over land (a tile or two of face) between a pass and the wall's end (a sea cliff runs on into
      // the water beside a pass down to its beach)
      const landFace = i => face(i) && !isW(t[i + W]);
      for (let y = 2; y < H - 2; y++) { let x = 2; while (x < W - 2) { const i = y * W + x; if (!landFace(i)) { x++; continue; } const a = i - 1; let L = 0; while (x < W - 2 && landFace(y * W + x) && e[y * W + x] === e[i]) { L++; x++; } const b = y * W + x;
        if (L <= 2 && ((t[a] === T.RAMP && e[a] === e[i]) || (t[b] === T.RAMP && e[b] === e[i]))) o.stubs++; } }
    }
    // an edge the camera cannot look into: a side's or a north rim's tile painted mostly as the top, its rock a strip at the
    // drop (the control: the ring's rock seen from above, TIER.EDGE_THIN 0)
    { let found = null;
      for (let s = 0; s < 30 && !found; s++) { CFG.W = CFG.H = CFG.SIZES.large; G.newGame('terr-edge-' + s, 'moderate', 'large'); if (!S.map.tiered) continue;
        const W = CFG.W, H = CFG.H, t = S.map.terrain, e = S.map.elev;
        const pick = test => { for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const i = y * W + x; if (test(i, x, y)) return [x, y]; } return null; };
        const open = (j, k) => t[j] !== T.CLIFF && t[j] !== T.RAMP && t[j] !== T.MOUNTAIN && !isW(t[j]) && e[j] === k;
        const side = pick(i => t[i] === T.CLIFF && t[i - W] === T.CLIFF && t[i + W] === T.CLIFF && open(i - 1, e[i]) && open(i + 1, e[i] - 1) && open(i - 2, e[i]) && open(i + 2, e[i] - 1));
        const north = pick(i => t[i] === T.CLIFF && t[i - 1] === T.CLIFF && t[i + 1] === T.CLIFF && open(i + W, e[i]) && open(i - W, e[i] - 1) && open(i + 2 * W, e[i]) && open(i - 2 * W, e[i] - 1));
        if (side && north) found = { side, north };
      }
      const rockShare = (xy, thin) => { const keep = TIER.EDGE_THIN; TIER.EDGE_THIN = thin; Tiers.reset();
        const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.translate(-xy[0] * 32, -xy[1] * 32); Tiers.paint(g, xy[0], xy[1]);
        const d = g.getImageData(0, 0, 32, 32).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] >= 250) n++;
        TIER.EDGE_THIN = keep; Tiers.reset(); return +(n / 1024).toFixed(2); };
      if (found) o.edge = { side: rockShare(found.side, 1), north: rockShare(found.north, 1), sideOld: rockShare(found.side, 0), northOld: rockShare(found.north, 0) };
    }
    // a slope is one smooth surface: across a tile's edge inside a slope its light steps no more than it does inside a
    // tile (the control: the run-by-run light, the field taken away)
    { let res = null;
      for (let s = 0; s < 40 && !res; s++) { CFG.W = CFG.H = CFG.SIZES.large; G.newGame('terr-slope-' + s, 'moderate', 'large'); if (!S.map.tiered) continue;
        const W = CFG.W, H = CFG.H, t = S.map.terrain; let ramps = 0; for (let i = 0; i < W * H; i++) if (t[i] === T.RAMP) ramps++; if (ramps < 12) continue;
        const measure = () => { Tiers._tile && Tiers._tile.clear(); const jumps = { edge: [], inner: [] };
          for (let i = 0; i < W * H; i++) { if (t[i] !== T.RAMP) continue; const x = i % W, y = (i / W) | 0; if (x < 2 || y < 2 || x > W - 3 || y > H - 3) continue;
            if (t[i + 1] !== T.RAMP && t[i + W] !== T.RAMP) continue;
            const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
            for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.save(); g.translate(-x * 32, -y * 32); Tiers.paint(g, x + dx, y + dy); g.restore(); }
            const d = g.getImageData(0, 0, 64, 64).data, L = (px, py) => { const k = (py * 64 + px) * 4, a = d[k + 3] / 255; return (0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2]) * a; };
            const rampAt = (px, py) => t[(y + (py >> 5)) * W + x + (px >> 5)] === T.RAMP;
            for (let py = 4; py < 60; py++) for (let px = 1; px < 64; px++) { if (!rampAt(px, py) || !rampAt(px - 1, py)) continue; const j = Math.abs(L(px, py) - L(px - 1, py)); (px === 32 ? jumps.edge : jumps.inner).push(j); }
            for (let px = 4; px < 60; px++) for (let py = 1; py < 64; py++) { if (!rampAt(px, py) || !rampAt(px, py - 1)) continue; const j = Math.abs(L(px, py) - L(px, py - 1)); (py === 32 ? jumps.edge : jumps.inner).push(j); }
          }
          const p90 = a => { a.sort((u, v) => u - v); return a.length ? +a[Math.floor(a.length * 0.9)].toFixed(1) : 0; };
          return { edge: p90(jumps.edge), inner: p90(jumps.inner), n: jumps.edge.length }; };
        // (measured where the run-by-run light stood in tile-shaped patches: the probe must see them there; and the
        // surface itself, its terracettes and stepped light set aside — their grain is not a seam, but it would hide one)
        const kT = TIER.TERRACE_N, kS = TIER.SLOPE_STEP; TIER.TERRACE_N = 0; TIER.SLOPE_STEP = 0;
        const pp = Tiers._prep(), keep = pp.hf; pp.hf = null; const old = measure(); pp.hf = keep; Tiers._tile && Tiers._tile.clear();
        if (old.n < 40 || !(old.edge > old.inner * 2 + 1.5)) { TIER.TERRACE_N = kT; TIER.SLOPE_STEP = kS; continue; }
        const now = measure(); TIER.TERRACE_N = kT; TIER.SLOPE_STEP = kS; Tiers._tile && Tiers._tile.clear(); res = { now, old, seed: 'terr-slope-' + s };
      }
      o.smooth = res;
    }
    return o;
  });
  console.log('v7b', JSON.stringify(v7b));
  ck('everyPlateauShowsTheWallTheCameraSees', v7b.regions >= 20 && v7b.faceless.length <= Math.max(1, v7b.regions * 0.05), v7b.regions + ' plateaus, ' + (v7b.faceless.length ? 'without a wall: ' + v7b.faceless.join(',') : 'every one with its wall'));
  ck('andItsWallIsNeverLaidOffTheBoard', v7b.south === 0, v7b.south + ' raised tiles in the board\'s last ' + 4 + ' rows');
  ck('andNoStubOfItStandsBesideAPass', v7b.stubs === 0, v7b.stubs + ' stubs');
  ck('anEdgeTheCameraCannotLookIntoIsTheTopRunningToTheDrop', !!v7b.edge && v7b.edge.side < 0.45 && v7b.edge.north < 0.35 && v7b.edge.sideOld > 0.7 && v7b.edge.northOld > 0.7, JSON.stringify(v7b.edge));
  ck('aSlopeIsOneSmoothSurface', !!v7b.smooth && v7b.smooth.now.edge <= v7b.smooth.now.inner * 2 + 1.5, JSON.stringify(v7b.smooth));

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
      // (v7 shades the face down its height, joints it and tints it to the world's geology, so its colours are no
      // longer the strip's own: the check is that the face is the drawn rock's — it changes with the drawn rock off)
      const W = CFG.W, t = S.map.terrain, e = S.map.elev; let hit = 0, faces = 0; const keep = TIER.ROCK_TEX;
      const paint = (x, y) => { Tiers._tile && Tiers._tile.clear(); const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.translate(-x * 32, -y * 32); Tiers.paint(g, x, y); return g.getImageData(0, 0, 32, 32).data; };
      for (let i = 0; i < t.length && faces < 30; i++) { const x = i % W, y = (i / W) | 0;
        if (t[i] !== T.CLIFF || !MapGen.onBoard(x, y) || e[i + W] >= e[i] || t[i + W] === T.WATER || t[i + W] === T.MOUNTAIN) continue; faces++;
        TIER.ROCK_TEX = 1; const on = paint(x, y); TIER.ROCK_TEX = 0; const off = paint(x, y); TIER.ROCK_TEX = keep;
        for (let k = 0; k < on.length; k += 4) if (on[k + 3] === 255 && off[k + 3] === 255 && (on[k] !== off[k] || on[k + 1] !== off[k + 1] || on[k + 2] !== off[k + 2])) hit++; }
      TIER.ROCK_TEX = keep; Tiers._tile && Tiers._tile.clear();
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

/* ---- 9. v9 (the operator's day-7 game): the high ground is not the sappers', the crags and the dressing are
   "sometimes, not always", the woods follow the ground they stand on, and a ring never lays the terraces' wash twice ---- */
{
  const { p, ctx } = await page('tiers=all');
  const gen = await p.evaluate(() => {
    const o = { plat: 0, dressed: 0, bare: 0, withCrag: 0, crags: 0, badFoot: [], badSeat: [], cut: [], kinds: {} };
    for (const size of ['medium', 'large', 'xlarge']) { CFG.W = CFG.H = CFG.SIZES[size];
      for (let s = 0; s < 24; s++) {   // (one crag to about three worlds: thirty worlds was a thin look, build 287)
        const seed = 'terr-v9-' + size + s, g = MapGen.generate(seed, ['calm', 'moderate', 'hard'][s % 3]); if (!g.elev) continue;
        const W = CFG.W, H = CFG.H, t = g.terrain, e = g.elev, cs = g.crags || [], cm = new Set();
        o.crags += cs.length;
        for (const c of cs) {
          o.kinds[c.k] = (o.kinds[c.k] || 0) + 1;
          for (let dy = 0; dy < c.h; dy++) for (let dx = 0; dx < c.w; dx++) {
            const i = (c.y + dy) * W + c.x + dx; cm.add(i);
            // its footprint is a mountain on the high ground (a crag at the back stands its upper row over the rim)
            if ((!c.back || dy === c.h - 1) && (t[i] !== T.MOUNTAIN || !(e[i] > 0))) o.badFoot.push(seed + ':' + c.k + '@' + (c.x + dx) + ',' + (c.y + dy));
            for (const st of [g.spawns.player, g.spawns.ai]) if (st && Math.hypot(c.x + dx + 0.5 - (st.x + 1), c.y + dy + 0.5 - (st.y + 1)) < Tiers.SEAT_R + 1) o.badSeat.push(seed + ':' + c.k);
          }
        }
        // never cutting the ground in two: the walkable land joins up the same with the crags as without them
        const comps = (block) => { const lab = new Int32Array(W * H).fill(-1); let n = 0;
          const walk = i => { const v = t[i]; return !block.has(i) && v !== T.WATER && v !== T.MOAT && v !== T.MOUNTAIN && v !== T.CLIFF && v !== T.FOREST && v !== T.HILLS && v !== T.FERTILE; };
          for (let i0 = 0; i0 < W * H; i0++) { if (lab[i0] >= 0 || !walk(i0) || !MapGen.onBoard(i0 % W, (i0 / W) | 0)) continue; let size = 0; const st = [i0]; lab[i0] = 1;
            while (st.length) { const j = st.pop(); size++; const x = j % W, y = (j / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (!MapGen.onBoard(xx, yy)) continue; const k = yy * W + xx; if (lab[k] < 0 && walk(k)) { lab[k] = 1; st.push(k); } } } if (size > 1) n++; }   // (one tile shut behind a bush is no half of the ground)
          return n; };
        const keepT = new Map(); for (const i of cm) { keepT.set(i, t[i]); t[i] = T.GRASS; }
        const without = comps(new Set()); for (const [i, v] of keepT) t[i] = v; const withC = comps(new Set());
        if (withC !== without) o.cut.push(seed + ' ' + without + '→' + withC);
        // the plateaus: what stands on them
        const lab = new Int32Array(W * H).fill(-1);
        for (let i0 = 0; i0 < W * H; i0++) { if (lab[i0] >= 0 || !(e[i0] > 0) || t[i0] === T.WATER || t[i0] === T.RAMP) continue;
          const st = [i0], tiles = []; lab[i0] = i0;
          while (st.length) { const j = st.pop(); tiles.push(j); const x = j % W, y = (j / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const k = yy * W + xx; if (lab[k] >= 0 || e[k] !== e[i0] || t[k] === T.WATER || t[k] === T.RAMP) continue; lab[k] = i0; st.push(k); } }
          if (tiles.filter(j => t[j] === T.GRASS).length < 8) continue;
          o.plat++; const d = tiles.some(j => t[j] === T.FOREST || t[j] === T.HILLS || t[j] === T.FERTILE), c = tiles.some(j => cm.has(j));
          if (d) o.dressed++; if (c) o.withCrag++; if (!c && !d) o.bare++; }
      } }
    return o;
  });
  ck('aCragStandsOnTheHighGroundAsAMountain', gen.crags > 10 && gen.badFoot.length === 0, gen.crags + ' crags; ' + JSON.stringify(gen.badFoot.slice(0, 4)));
  ck('andNeverInASeatsClearing', gen.badSeat.length === 0, JSON.stringify(gen.badSeat.slice(0, 4)));
  ck('andNeverCutsTheGroundInTwo', gen.cut.length === 0, JSON.stringify(gen.cut.slice(0, 4)));
  ck('cragsAndDressingSometimesNotAlways', gen.plat > 20 && gen.withCrag >= gen.plat * 0.15 && gen.withCrag <= gen.plat * 0.75 && gen.dressed >= gen.plat * 0.35 && gen.bare >= gen.plat * 0.05,
    JSON.stringify({ plat: gen.plat, withCrag: gen.withCrag, dressed: gen.dressed, bare: gen.bare, kinds: gen.kinds }));
  { const fs = await import('fs'); const miss = [];
    // (v10) the kept pictures only: each kind names its own (the generic cones, fins and twins were cut)
    const kinds = await p.evaluate(() => Object.entries(Crags.KINDS).map(([k, d]) => [k, d.pics]));
    for (const [k, pics] of kinds) for (const v of pics) { const f = join(root, 'assets/terrain/crags', k + '-' + v + '.png'); if (!fs.existsSync(f)) miss.push(k + '-' + v); }
    const dir = fs.readdirSync(join(root, 'assets/terrain/crags')).filter(f => f.endsWith('.png'));
    const named = new Set(kinds.flatMap(([k, pics]) => pics.map(v => k + '-' + v + '.png')));
    const stray = dir.filter(f => !named.has(f));
    ck('everyCragHasItsPictureOnDisk', miss.length === 0 && kinds.length >= 3 && stray.length === 0,
      kinds.map(([k, pics]) => k + '×' + pics.length).join(' ') + (miss.length ? ' missing ' + miss.join(',') : '') + (stray.length ? ' unused ' + stray.join(',') : '')); }

  /* ---- (v10) THE GEOLOGY DECIDES (operator, v10: "Plateaus should have geographical identity, not simply randomized
     decorations"): each crag on a top its kind wants (never a butte at the rock's foot, a double peak only there), no
     two of a kind crowding, a dry top's finds stone more than wood and a grassy top's wood more than stone, and the
     dry and coastal tops' woods thinner than a grassy top's ---- */
  const geo = await p.evaluate(() => {
    const o = { crags: 0, wrong: [], crowd: [], byCh: {}, deps: 0 };
    for (const size of ['medium', 'large', 'xlarge']) { CFG.W = CFG.H = CFG.SIZES[size];
      for (let s = 0; s < 90; s++) {   // (a wood is a clump: what a dry top holds is steady only over a few hundred worlds)
        const seed = 'terr-v10-' + size + s, g = MapGen.generate(seed, ['calm', 'moderate', 'hard'][s % 3]); if (!g.elev) continue;
        const W = CFG.W, H = CFG.H, t = g.terrain, e = g.elev, cs = g.crags || [], sk = new Uint8Array(W * H);
        for (const c of cs) for (let dy = 0; dy < c.h; dy++) for (let dx = 0; dx < c.w; dx++) sk[(c.y + dy) * W + c.x + dx] = 1;
        const ch = Tiers.character(e, t, W, H, seed, g.landform + ':' + g.variant, sk);
        for (const c of cs) {
          o.crags++;
          const gname = Tiers.CHAR_NAMES[ch[(c.y + c.h - 1) * W + c.x]], kd = Crags.KINDS[c.k];
          if (!kd || !(kd.want[gname] > 0)) o.wrong.push(seed + ':' + c.k + ' on ' + gname);
          for (const d of cs) if (d !== c && d.k === c.k && Math.hypot(d.x - c.x, d.y - c.y) < Crags.CLUSTER) o.crowd.push(seed + ':' + c.k);
          let dep = 0; for (let dy = -1; dy <= c.h; dy++) for (let dx = -1; dx <= c.w; dx++) { const j = (c.y + dy) * W + c.x + dx; if (t[j] === T.HILLS) dep++; } if (dep) o.deps++;
        }
        // what each character's tops hold, tile for tile
        for (let i = 0; i < W * H; i++) { if (!(e[i] > 0) || sk[i]) continue; const n = Tiers.CHAR_NAMES[ch[i]]; if (!n) continue;
          const b = o.byCh[n] || (o.byCh[n] = { tiles: 0, wood: 0, stone: 0, food: 0 }); b.tiles++;
          if (t[i] === T.FOREST) b.wood++; else if (t[i] === T.HILLS) b.stone++; else if (t[i] === T.FERTILE) b.food++; }
      } }
    return o;
  });
  const bc = geo.byCh, share = (n, k) => bc[n] && bc[n].tiles ? bc[n][k] / bc[n].tiles : 0;
  ck('eachCragStandsOnTheGeologyItsKindWants', geo.crags > 10 && geo.wrong.length === 0 && geo.crowd.length === 0,
    geo.crags + ' crags; ' + JSON.stringify({ wrong: geo.wrong.slice(0, 4), crowd: geo.crowd.slice(0, 4) }));
  ck('andSomeLayStoneAtTheirFoot', geo.deps > 0 && geo.deps < geo.crags, geo.deps + ' of ' + geo.crags);
  ck('aDryTopHoldsStoneAndFewTreesAGrassyTopItsWood',
    share('dry', 'stone') / Math.max(1e-6, share('dry', 'wood')) > share('grass', 'stone') / Math.max(1e-6, share('grass', 'wood')) && share('dry', 'wood') < share('grass', 'wood'),
    JSON.stringify(bc));

  /* ---- (build 273) NOTHING STANDS AT THE FOOT OF THE HIGH GROUND'S BACK (the operator, with a phone shot of a
     camp against a plateau's back edge: "almost like the building is partially on the plateau when in reality it
     should be far below"): no camp's yard and no relic at the foot of higher ground beside it or south of it
     (Tiers.atFoot), a building refused there in its own words, a wall not. On the build before, 11 of 51 camps and
     6 of 36 relics on 24 worlds stood there. ---- */
  const foot = await p.evaluate(() => {
    const o = { worlds: 0, camps: 0, campsAt: [], relics: 0, relicsAt: [], footTiles: 0, land: 0, refused: 0, wordsOk: 0, wallTier: 0, allowedAt: 0 };
    Screens._demo = false;
    for (let s = 0; s < 12; s++) {
      const seed = 'foot' + s, size = ['medium', 'large'][s % 2];
      G.newGame(seed, ['calm', 'moderate', 'hard'][s % 3], size);
      const m = S.map, W = CFG.W, H = CFG.H;
      if (!m.tiered || !m.elev) continue;
      o.worlds++;
      for (const b of S.buildings) if (b.key === 'raidercamp') { o.camps++; if (G.campFooted(b.x, b.y)) o.campsAt.push(seed + '@' + b.x + ',' + b.y); }
      for (const r of [S.relic, S.relic2]) if (r) {
        o.relics++;
        let at = false; for (let dy = 0; dy < (r.h || 1); dy++) for (let dx = 0; dx < (r.w || 1); dx++) if (Tiers.atFoot(r.x + dx, r.y + dy)) at = true;
        if (at) o.relicsAt.push(seed + ':' + r.key);
      }
      const tc = Bld.tcOf('P');
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const v = m.terrain[y * W + x];
        if (v !== T.GRASS) continue;
        o.land++;
        const at = Tiers.atFoot(x, y);
        if (at) o.footTiles++;
        if (Math.hypot(x - tc.x, y - tc.y) > 9) continue;
        const r = Bld.canPlace('P', 'house', x, y, { noCost: true, noSeal: true });
        if (at) {
          if (!r.ok) o.refused++; else o.allowedAt++;
          if (!r.ok && r.code === 'tier' && /foot of the high ground/.test(r.why)) o.wordsOk++;
          const wl = Bld.canPlace('P', 'wall', x, y, { noCost: true, noSeal: true });
          if (!wl.ok && wl.code === 'tier') o.wallTier++;
        }
      }
    }
    return o;
  });
  ck('noCampOrRelicStandsAtTheFootOfTheHighGround',
    foot.worlds >= 8 && foot.camps > 10 && foot.campsAt.length === 0 && foot.relics > 4 && foot.relicsAt.length === 0,
    JSON.stringify({ worlds: foot.worlds, camps: foot.camps, campsAt: foot.campsAt.slice(0, 4), relics: foot.relics, relicsAt: foot.relicsAt.slice(0, 4) }));
  ck('andNoBuildingIsRaisedThereButAWallMayBe',
    foot.footTiles > 20 && foot.allowedAt === 0 && foot.wordsOk > 0 && foot.wallTier === 0 && foot.footTiles / foot.land < 0.08,
    JSON.stringify({ footTiles: foot.footTiles, land: foot.land, share: +(foot.footTiles / foot.land).toFixed(3), refusedNearHall: foot.refused, inItsWords: foot.wordsOk, allowed: foot.allowedAt, wallRefused: foot.wallTier }));

  // a played world: the sappers, the save, the kit's hole, the woods and the ring
  await p.evaluate(() => { CFG.W = CFG.H = CFG.SIZES.large; let seed = null;
    for (let s = 0; s < 60 && !seed; s++) { const g = MapGen.generate('terr-v9p' + s, 'moderate'); if (g.elev && g.crags && g.crags.length && g.terrain.some((v, i) => v === T.FOREST && g.elev[i] > 0)) seed = 'terr-v9p' + s; }
    window.__v9seed = seed; Screens._demo = false; G.newGame(seed, 'moderate', 'large'); S.paused = true; Screens.show('playing'); });
  await p.waitForFunction(() => typeof TerrainX !== 'undefined' && TerrainX.ready && Tiers._gd && Tiers._gd.map === S.map, null, { timeout: 90000 }).catch(() => {});
  await p.waitForFunction(() => Assets.allArtReady && Assets.allArtReady(), null, { timeout: 90000, polling: 500 }).catch(() => {});
  const w = await p.evaluate(() => {
    const W = CFG.W, H = CFG.H, e = S.map.elev, t = S.map.terrain, o = { seed: window.__v9seed };
    // THE HIGH GROUND IS NOT THE SAPPERS': no trench, clearing or mound on any raised tile; the low ground still theirs
    let hi = 0, hiOk = 0, lo = 0;
    for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (!MapGen.onBoard(x, y)) continue;
      if (e[i] > 0) { hi++; if (Terraform.isDiggable(x, y) || Terraform.isClearable(x, y) || Terraform.isMoundable(x, y, 'P')) hiOk++; }
      else if (Terraform.isDiggable(x, y) || Terraform.isMoundable(x, y, 'P')) lo++; }
    o.sap = { hi, hiOk, lo, why: Terraform.HIGH_WHY };
    // the crags ride the save
    const before = JSON.stringify(S.map.crags), js = G.saveJSON(); G.loadJSON(js); o.save = { n: S.map.crags.length, same: JSON.stringify(S.map.crags) === before };
    // the kit leaves a crag's tiles to its picture once it has landed, and dresses them while it has not
    const hole = Crags.mtnHole(), c0 = S.map.crags[0], n0 = Crags.name(c0), keep = Crags.art[n0];
    const tilesOf = c => { const out = []; for (let dy = 0; dy < c.h; dy++) for (let dx = 0; dx < c.w; dx++) { const i = (c.y + dy) * W + c.x + dx; if (t[i] === T.MOUNTAIN) out.push(i); } return out; };
    delete Crags.art[n0]; const hole2 = Crags.mtnHole(); Crags.art[n0] = keep;
    o.hole = { landed: !!keep, inWhenLanded: tilesOf(c0).every(i => hole && hole.has(i)), outWhenNot: tilesOf(c0).every(i => !(hole2 && hole2.has(i))) };
    // (v10) A CRAG GROWS OUT OF ITS GROUND: in the world's own rock (its picture recoloured), its foot painted into the
    // ground round it (worn stony earth, scree, its shadow), never a sprite with its own base
    o.look = S.map.crags.map(c => { const lk = Crags.look(c); if (!lk) return 'none';
      const img = Crags.img(c); let n = 0; if (lk.under) { const d = lk.under.getContext('2d').getImageData(0, 0, lk.under.width, lk.under.height).data; for (let k = 3; k < d.length; k += 4) if (d[k]) n++; }
      return (lk.pic !== img ? 'r' : '-') + (lk.painted ? 'p' : '-') + (n > 200 ? 'g' : '-'); });
    // …and the painter draws the top under it, so a crag at a rim stands on an unbroken lip (its tiles read as the
    // plateau's ground while a tile is painted, and are a mountain again the moment it is done)
    const c1 = S.map.crags[0], j1 = (c1.y + c1.h - 1) * W + c1.x, sw = Tiers._cragSwap(S.map.terrain), mid = S.map.terrain[j1];
    Tiers._cragBack(S.map.terrain, sw); o.swap = { during: mid === T.GRASS, after: S.map.terrain[j1] === T.MOUNTAIN };
    // THE HIGH GROUND SEES FARTHER: a man on a plateau lights more of the fog than the same man on the low ground
    let hiT = -1, loT = -1;
    for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (x < 8 || y < 8 || x >= W - 8 || y >= H - 8 || t[i] !== T.GRASS) continue;
      if (e[i] > 0 && hiT < 0 && Tiers.sightUp(x, y) > 0) hiT = i; if (!(e[i] > 0) && loT < 0) loT = i; }
    const saveU = S.units, fv = G.freeVis, ex = Array.from(S.map.explored); G.freeVis = false;
    const lit = i => { S.units = [{ id: 99999, owner: 'P', kind: 'archer', x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5, hp: 1, maxhp: 1 }];
      const sb = S.buildings; S.buildings = []; G.updateVisibility(); S.buildings = sb; let n = 0; for (let k = 0; k < W * H; k++) if (G.visibleAt(k % W, (k / W) | 0)) n++; return n; };
    o.sight = { hi: hiT >= 0 ? lit(hiT) : -1, lo: loT >= 0 ? lit(loT) : -1, up: hiT >= 0 ? Tiers.sightUp(hiT % W, (hiT / W) | 0) : -1, flatUp: loT >= 0 ? Tiers.sightUp(loT % W, (loT / W) | 0) : -1 };
    S.units = saveU; G.freeVis = fv; for (let k = 0; k < ex.length; k++) S.map.explored[k] = ex[k]; G.updateVisibility();
    return o;
  });
  ck('sappersCannotReshapeTheHighGround', w.sap.hi > 20 && w.sap.hiOk === 0 && w.sap.lo > 20 && /high ground/.test(w.sap.why), JSON.stringify(w.sap));
  ck('theCragsRideTheSave', w.save.n > 0 && w.save.same, JSON.stringify(w.save));
  ck('theKitDressesACragUntilItsPictureLands', w.hole.landed && w.hole.inWhenLanded && w.hole.outWhenNot, JSON.stringify(w.hole));
  ck('aCragGrowsOutOfItsGround', w.look.length > 0 && w.look.every(x => x === 'rpg'), JSON.stringify(w.look));
  ck('andThePainterDrawsTheTopUnderIt', w.swap.during && w.swap.after, JSON.stringify(w.swap));
  ck('theHighGroundSeesFarther', w.sight.up > 0 && w.sight.flatUp === 0 && w.sight.hi > w.sight.lo, JSON.stringify(w.sight));
  // the reload made a new world object: wait for its ground once more
  await p.waitForFunction(() => typeof TerrainX !== 'undefined' && TerrainX.ready && Tiers._gd && Tiers._gd.map === S.map, null, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(300);
  const g2 = await p.evaluate(() => {
    const W = CFG.W, H = CFG.H, e = S.map.elev, t = S.map.terrain, o = {};
    // THE WOOD FOLLOWS THE GROUND IT STANDS ON: the dry wood exactly where the painted ground reads dry
    const [lo, hi] = TIER.DRY_WOOD; let n = 0, wrong = [];
    for (let i = 0; i < W * H; i++) { if (!(e[i] > 0) || t[i] !== T.FOREST) continue; n++; const d = Tiers.dryLookAt(i), b = R.forestBiomeAt(i % W, (i / W) | 0);
      if (d == null || (d > hi && b !== 'arid') || (d <= lo && b === 'arid')) wrong.push(i + ':' + d + ':' + b); }
    o.wood = { n, wrong: wrong.slice(0, 4), wn: wrong.length };
    // (v10) A PLATEAU'S WOOD IS ONE WOOD: never a lush tree in the same raised area as a dead one
    const reg = new Map(); for (let i = 0; i < W * H; i++) { if (!(e[i] > 0) || t[i] !== T.FOREST) continue; const wd = Tiers.woodAt(i); if (!wd) continue;
      const b = R.forestBiomeAt(i % W, (i / W) | 0), s2 = reg.get(wd) || new Set(); s2.add(b); reg.set(wd, s2); }
    o.flora = [...reg.values()].map(s2 => [...s2].sort().join('+'));
    // …and the cache the first bake made, repainted where the woods changed kind, is a rebake's to the byte
    const c = R.terrainCache, a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data.slice();
    R.rebuildTerrain(); const c2 = R.terrainCache, bb = c2.getContext('2d').getImageData(0, 0, c2.width, c2.height).data;
    let diff = 0; for (let k = 0; k < a.length; k++) if (a[k] !== bb[k]) diff++;
    o.rebake = diff;
    // A RING NEVER LAYS THE TERRACES' WASH TWICE (R.relayCache): what stands goes back over it, the translucent paint does not
    const C = R.terrainCache, q = document.createElement('canvas'); q.width = q.height = 256; const qg = q.getContext('2d');
    let best = -1; for (let i = 0; i < W * H; i++) if (e[i] > 0 && t[i] === T.GRASS) { best = i; break; }
    const sx = Math.max(0, (best % W) * CFG.TILE - 96), sy = Math.max(0, ((best / W) | 0) * CFG.TILE - 96);
    qg.translate(-sx, -sy); R.relayCache(qg, sx, sy, 256, 256); qg.setTransform(1, 0, 0, 1, 0, 0);
    const src = C.getContext('2d').getImageData(sx, sy, 256, 256).data, out = qg.getImageData(0, 0, 256, 256).data;
    let solid = 0, solidKept = 0, faint = 0, faintGone = 0;
    for (let k = 3; k < src.length; k += 4) { if (src[k] === 255) { solid++; if (out[k] === 255) solidKept++; } else if (src[k] > 0 && src[k] <= 80) { faint++; if (out[k] <= 2) faintGone++; } }
    o.ring = { solid, solidKept, faint, faintGone };
    return o;
  });
  ck('theWoodFollowsTheGroundItStandsOn', g2.wood.n > 0 && g2.wood.wn === 0, JSON.stringify(g2.wood));
  ck('aPlateausWoodIsOneWood', g2.flora.length > 0 && g2.flora.every(f => !(f.includes('arid') && f.includes('temperate'))), JSON.stringify(g2.flora));
  ck('andTheWoodsRepaintAsTheyRebake', g2.rebake === 0, g2.rebake + ' bytes differ');
  ck('aRingNeverLaysTheTerracesWashTwice', g2.ring.solid > 50 && g2.ring.solidKept === g2.ring.solid && g2.ring.faint > 50 && g2.ring.faintGone === g2.ring.faint, JSON.stringify(g2.ring));
  await ctx.close();
}

console.log(JSON.stringify(res, null, 1));
const bad = errs.filter(e => !/supabase|fetch|TUNNEL|net::|tainted/i.test(e));
if (bad.length) { console.log('page errors:', bad.slice(0, 5)); fails.push('pageErrors'); }
console.log(fails.length ? 'FAILURES: ' + fails.join(', ') : 'ALL TERRACE CHECKS PASS');
await b.close();
process.exit(fails.length ? 1 : 0);
