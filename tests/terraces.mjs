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

  /* ---- 2, 3, 4: generation over every landform ---- */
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
            if (v !== T.CLIFF && v !== T.RAMP && v !== T.WATER && v !== T.MOUNTAIN && v !== T.MOAT)
              for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) { const j = i + dy * W + dx, u = t[j]; if (u !== T.CLIFF && u !== T.RAMP && u !== T.WATER && u !== T.MOUNTAIN && u !== T.MOAT && e[j] !== e[i] && MapGen.onBoard(x + dx, y + dy)) levelLeak++; }
          }
          const seats = [a.player, a.ai].filter(Boolean);
          for (const s of seats) for (let dy = -7; dy <= 8; dy++) for (let dx = -7; dx <= 8; dx++) {
            const x = s.x + dx, y = s.y + dy; if (!MapGen.onBoard(x, y)) continue;
            if (Math.hypot(x + 0.5 - (s.x + 1), y + 0.5 - (s.y + 1)) > Tiers.SEAT_R - 1.5) continue;
            const v = t[y * W + x]; if (v === T.CLIFF || v === T.RAMP || e[y * W + x]) seatCliff++;
          }
          Object.assign(w, { wetHigh, pit, seatCliff, cliffNoLow, levelLeak, missing: reachAll(t, W, H, seats), cliffs: st.cliff, ramps: st.ramp });
          if (wetHigh || pit || seatCliff || levelLeak || w.missing) out.bad.push(w);
        }
        out.worlds.push(w);
      }
    }
    return out;
  });
  const T_ = g.worlds.filter(w => w.tiered);
  ck('aWorldIsDeterministicFromItsSeed', g.worlds.every(w => w.same), g.worlds.filter(w => !w.same).map(w => w.seed).join(',') || g.worlds.length + ' worlds generated twice, identical');
  ck('mostWorldsAreTerraced', T_.length >= g.worlds.length * 0.8, T_.length + ' of ' + g.worlds.length + ' tiered');
  const byLf = {};
  for (const w of T_) (byLf[w.lf] = byLf[w.lf] || []).push(w.flat);
  const flatLine = Object.entries(byLf).map(([k, a]) => k + ' ' + (a.reduce((s, v) => s + v, 0) / a.length * 100).toFixed(1) + '% (min ' + (Math.min(...a) * 100).toFixed(1) + ')').join(', ');
  ck('theFlatBuildableLandIsTheLargeMajority', T_.every(w => w.flat >= 0.82), flatLine);
  ck('waterAlwaysSitsLowest', T_.every(w => w.wetHigh === 0), g.bad.filter(w => w.wetHigh).map(w => w.seed).join(',') || 'every water tile on the base tier');
  ck('aMountainIsNeverInAPit', T_.every(w => w.pit === 0), g.bad.filter(w => w.pit).map(w => w.seed + ':' + w.pit).join(',') || 'every mountain at the highest tier beside it');
  ck('everySeatIsKeptFlat', T_.every(w => w.seatCliff === 0), g.bad.filter(w => w.seatCliff).map(w => w.seed + ':' + w.seatCliff).join(',') || 'no cliff, ramp or raised tile within ' + (9 - 1.5) + ' of a hall');
  ck('noTwoLevelsTouchWithoutACliffOrRamp', T_.every(w => w.levelLeak === 0), g.bad.filter(w => w.levelLeak).map(w => w.seed + ':' + w.levelLeak).join(',') || 'every step is a cliff or a ramp');
  ck('everyTierIsReachableThroughItsRamps', T_.every(w => w.missing === 0), g.bad.filter(w => w.missing).map(w => w.seed + ':' + w.missing).join(',') || 'every tier of each seat\'s land mass walked to from the seat');
  ck('andEveryTierEdgeHasARamp', T_.every(w => w.ramps > 0 || w.cliffs === 0), T_.filter(w => !w.ramps).map(w => w.seed).join(',') || 'ramps on every terraced world');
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
  ck('aFootprintAcrossTwoLevelsIsRefused', !r.across.ok && r.across.code === 'tier', JSON.stringify(r.across));
  ck('roadsAndWornPathsGoUpARamp', r.roadGround === true && r.wear === true, 'road ground ' + r.roadGround + ', wearable ' + r.wear);
  ck('theSaveCarriesTheElevation', r.saveIsDigits && r.loaded.same && r.loaded.tiered && r.loaded.typed && r.loaded.again, JSON.stringify(r.loaded));
  ck('andAnOlderSaveLoadsFlat', r.old.flat && r.old.tiered === false, JSON.stringify(r.old));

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
    o.tint = (() => { const W = CFG.W, e = S.map.elev, t = S.map.terrain; let i0 = -1, iM = -1;
      for (let i = 0; i < t.length; i++) { const x = i % W, y = (i / W) | 0; if (!MapGen.onBoard(x, y) || Tiers._prep().busy[i]) continue;
        if (i0 < 0 && e[i] === 1 && t[i] === T.GRASS) i0 = i; if (iM < 0 && e[i] >= 1 && t[i] === T.MOUNTAIN) iM = i; }
      const a = i => { if (i < 0) return -1; const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.translate(-(i % W) * 32, -((i / W) | 0) * 32); Tiers.paint(g, i % W, (i / W) | 0); return g.getImageData(16, 16, 1, 1).data[3]; };
      return { tier1: a(i0), mtn: a(iM) }; })();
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
  ck('eachTierIsAStepLighterButNeverAMountain', q.tint.tier1 > 0 && q.tint.mtn <= 0, JSON.stringify(q.tint));
  await ctx.close();
}

console.log(JSON.stringify(res, null, 1));
const bad = errs.filter(e => !/supabase|fetch|TUNNEL|net::|tainted/i.test(e));
if (bad.length) { console.log('page errors:', bad.slice(0, 5)); fails.push('pageErrors'); }
console.log(fails.length ? 'FAILURES: ' + fails.join(', ') : 'ALL TERRACE CHECKS PASS');
await b.close();
process.exit(fails.length ? 1 : 0);
