/* MOUNTAIN CONTRACT — a mountain is an OBJECT, not a grid of tiles
   (architecture: CLAUDE.md "Mountains are objects, not tiles"; ART_PLAN.md).

   Every previous attempt at mountains failed for an architectural reason
   rather than an artistic one: they were drawn tile by tile, and a mountain is
   the only terrain in the game with real HEIGHT, which a top-down tile grid
   has nowhere to put. So each contiguous mountain area is now one object with
   a traced, fractured outline and an internal height field.

   What that buys has to be paid for in honesty, and these are the payments:

   1. THE REGIONS AND THE FIELD ARE CORRECT. 4-connected flood, every mountain
      cell in exactly one region, and a distance transform that really is the
      distance to the nearest non-mountain cell.

   2. SIZE CLASSES ARE DERIVED. A one-cell area is not drawn as a mountain —
      that is a large part of why this used to look wrong.

   3. THE SILHOUETTE IS NOT THE TILE GRID, and it is DETERMINISTIC: the same
      seed draws the same mountain, on a fresh bake and after a save/load.

   4. IT NEVER LEAVES ITS OWN GROUND SIDEWAYS OR SOUTH BY MORE THAN
      MTN.OUT_MAX — and NORTH only by the extrusion's lift (bounded by
      PAD_UP), because that is where the cliff face and the peaks rise. The
      art may sit off the lattice; it may not wander a tile into a meadow.

   5. GAMEPLAY TRUTH IS TILE-BASED AND UNTOUCHED. Passability, buildability,
      dock siting and fishing answer exactly the same with the mountains drawn
      and with them switched off — including on every tile the art reaches
      across.

     node tests/mountain.mjs      # exits non-zero on any regression */
let pw;
try { pw = (await import('playwright')).default ?? await import('playwright'); }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = async () => {
  const p = await b.newPage({ viewport: { width: 600, height: 500 } });
  p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)));
  await p.goto('file://' + join(root, 'index.html'));
  await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 20000 });
  /* THE KIT IS WHAT SHIPS, SO THE KIT IS WHAT IS MEASURED. This used to
     return as soon as the title was up, and the drawn kit decodes after
     that — so each check measured whichever of the kit or the no-art
     extrusion won the race on that page. Wait for the art itself (the
     telemetry.mjs lesson: a condition, never a timer), bounded. */
  await p.waitForFunction(() => window.Assets && Assets.allArtReady && Assets.allArtReady()
    && Assets.mtnKitReady && Assets.mtnKitReady(), null, { timeout: 90000 });
  return p;
};
/* a seed whose xlarge map actually HAS ranges — most do not, and a contract
   that quietly measures an empty set is worse than no contract */
const boot = `Boot.force(); G.newGame('scenes1','moderate','xlarge');
  Screens._demo=false; Screens.show('playing'); S.paused=true;
  for (let i=0;i<S.map.explored.length;i++){S.map.explored[i]=1; if(S.map.seenTerrain)S.map.seenTerrain[i]=S.map.terrain[i];}
  R.rebuildTerrain();`;
const res = {}, fails = [];
const ck = (name, ok, info) => { res[name] = (ok ? 'PASS' : 'FAIL') + (info ? ' — ' + info : ''); if (!ok) fails.push(name); };

/* ---- 1. REGIONS AND THE HEIGHT FIELD --------------------------------- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const W=CFG.W, H=CFG.H, terr=S.map.terrain;
    const regs = R.mtnRegions();
    // every mountain cell in exactly one region, and no cell twice
    const seen = new Map();
    let dupes = 0, alien = 0;
    for (const r of regs) for (const k of r.cells) {
      if (seen.has(k)) dupes++; seen.set(k, r.id);
      if (terr[k] !== T.MOUNTAIN) alien++;
    }
    let total = 0; for (let i=0;i<W*H;i++) if (terr[i]===T.MOUNTAIN) total++;
    // …and the flood really is 4-CONNECTED: two cells sharing an edge share a region
    let split = 0;
    for (const [k, id] of seen) {
      const x=k%W, y=(k/W)|0;
      for (const [ox,oy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const j=(y+oy)*W+(x+ox);
        if (x+ox<0||y+oy<0||x+ox>=W||y+oy>=H) continue;
        if (terr[j]===T.MOUNTAIN && seen.get(j)!==id) split++;
      }
    }
    // THE DISTANCE TRANSFORM, checked against an independent brute force over
    // a sample of cells: d is the true Chebyshev distance to the nearest
    // in-bounds non-mountain cell, and 0 everywhere else
    const d = R.mtnHeight();
    let bad = 0, checked = 0, maxD = 0; const badEx = [];
    for (let i=0;i<W*H;i++) {
      if (terr[i] !== T.MOUNTAIN) { if (d[i] !== 0) bad++; continue; }
      if (d[i] > maxD) maxD = d[i];
      if (i % 7) continue;                       // sample — the brute force is O(r^2) each
      checked++;
      const x=i%W, y=(i/W)|0;
      let want = 99;
      for (let rr=1; rr<=8 && want===99; rr++)
        for (let oy=-rr; oy<=rr && want===99; oy++) for (let ox=-rr; ox<=rr; ox++) {
          if (Math.max(Math.abs(ox),Math.abs(oy)) !== rr) continue;
          const nx=x+ox, ny=y+oy;
          /* OFF THE MAP COUNTS AS MOUNTAIN — the convention the field is built
             on, so a range running into the border stays tall and reads as
             continuing past it rather than tapering into a black rim. */
          if (nx<0||ny<0||nx>=W||ny>=H) continue;
          if (terr[ny*W+nx] !== T.MOUNTAIN) { want = rr; break; }
        }
      if (d[i] !== want) { bad++; if (badEx.length < 6) badEx.push([x, y, d[i], want]); }
    }
    // SIZE CLASSES are derived from the cell count, not hand-assigned
    const wrong = regs.filter(r => {
      const n = r.cells.length;
      const want = n <= MTN.CLS_OUTCROP ? 0 : n <= MTN.CLS_CRAG ? 1 : n <= MTN.CLS_MOUNTAIN ? 2 : 3;
      return r.cls !== want;
    }).length;
    return { regions: regs.length, cells: seen.size, total, dupes, alien, split,
             fieldBad: bad, badEx, checked, maxD, wrong,
             classes: regs.reduce((a,r)=>{a[r.cls]=(a[r.cls]||0)+1;return a;},{}) };`));
  ck('everyMountainCellBelongsToExactlyOneRegion',
    v.regions > 0 && v.cells === v.total && v.dupes === 0 && v.alien === 0 && v.split === 0,
    v.regions + ' regions over ' + v.cells + '/' + v.total + ' cells, 4-connected');
  ck('theDistanceTransformIsTheHeightField', v.fieldBad === 0 && v.maxD >= 2,
    v.checked + ' cells checked against a brute-force search, depth runs to ' + v.maxD
    + (v.fieldBad ? ' — ' + v.fieldBad + ' disagree, e.g. ' + JSON.stringify(v.badEx) : ''));
  ck('andSizeClassesAreDerivedFromTheCellCount', v.wrong === 0,
    'outcrop/crag/mountain/range = ' + [0,1,2,3].map(c=>v.classes[c]||0).join('/'));
  await p.close();
}

/* ---- 2. THE SILHOUETTE ------------------------------------------------ */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const regs = R.mtnRegions();
    const big = regs.reduce((a,b2)=>a.cells.length>b2.cells.length?a:b2);
    /* THE RAW TRACE IS THE CONTROL. A tile loop is all right angles by
       construction, so "how much of this outline is axis-aligned" answers
       100% for it — and whatever the fractured loop answers is the distance
       travelled off the grid. */
    const raw = R.floodTrace((x,y)=>{
      const W=CFG.W,H=CFG.H;
      return x>=0&&y>=0&&x<W&&y<H&&S.map.terrain[y*W+x]===T.MOUNTAIN;
    }).reduce((a,b2)=>a.cells.length>b2.cells.length?a:b2).loops[0];
    const measure = (loop) => {
      let axis=0, tot=0, sum=0;
      for (let i=0;i<loop.length;i++) {
        const a=loop[i], b2=loop[(i+1)%loop.length];
        const dx=Math.abs(b2[0]-a[0]), dy=Math.abs(b2[1]-a[1]);
        sum += Math.hypot(dx,dy); tot++;
        if (dx<0.02||dy<0.02) axis++;
      }
      return { axis: axis/tot, seg: sum/tot, n: tot };
    };
    const m = measure(big.loops[0]), c = measure(raw);
    /* …and it never leaves its own ground EXCEPT NORTH: sample the drawn
       art and check every opaque pixel (the translucent cast shadow is
       excluded by the alpha threshold — a shadow is not rock). A pixel may
       sit north of the footprint by up to the extrusion's headroom, provided
       real footprint lies within PAD_UP tiles directly below it, give or
       take OUT_MAX of sideways slack — that is the lifted plateau. Anything
       else must be within OUT_MAX of the tiles, as in phase 2. */
    R.mtnStrips();
    const outside = R.mtnOutsideFn();
    const TL = CFG.TILE, W2 = CFG.W, H2 = CFG.H, terr2 = S.map.terrain;
    const liftOk = (wx, wy) => {
      const ty = Math.floor(wy);
      for (const tx of [Math.floor(wx - MTN.OUT_MAX), Math.floor(wx), Math.floor(wx + MTN.OUT_MAX)]) {
        if (tx < 0 || tx >= W2) continue;
        for (let k = 0; k <= MTN.PAD_UP; k++) {
          const y2 = ty + k;
          if (y2 < 0 || y2 >= H2) continue;
          if (terr2[y2 * W2 + tx] === T.MOUNTAIN) return true;
        }
      }
      return false;
    };
    let far = 0, opaque = 0, worst = 0, lifted = 0;
    for (const a of R._mtnArt) {
      const g2 = a.c.getContext('2d');
      const d = g2.getImageData(0,0,a.c.width,a.c.height).data;
      for (let j=0;j<a.c.height;j+=2) for (let i=0;i<a.c.width;i+=2) {
        if (d[(j*a.c.width+i)*4+3] < 128) continue;
        opaque++;
        const wx = (a.x+i+0.5)/TL, wy = (a.y+j+0.5)/TL;
        const o = outside(wx, wy);
        if (o <= MTN.OUT_MAX + 0.02) continue;
        if (liftOk(wx, wy)) { lifted++; continue; }
        if (o > worst) worst = o;
        far++;
      }
    }
    // …and every region really was LIFTED: its art must stand north of its
    // own footprint's top edge by at least a real face's worth (A0.2's
    // minimum made measurable) — outcrops are ground objects and exempt
    let unlifted = 0;
    for (const a of R._mtnArt) {
      if (a.kind !== 'region') continue;
      const g2 = a.c.getContext('2d');
      const d = g2.getImageData(0,0,a.c.width,a.c.height).data;
      let topArt = -1;
      for (let j=0;j<a.c.height && topArt<0;j++) for (let i=0;i<a.c.width;i++)
        if (d[(j*a.c.width+i)*4+3] >= 250) { topArt = j; break; }
      const footTop = a.box[1]*TL - a.y;
      if (topArt < 0 || footTop - topArt < MTN.LIFT_MIN * 0.4 * TL) unlifted++;
    }
    return { m, c, far, opaque, lifted, unlifted, worst: +worst.toFixed(3) };`));
  ck('theSilhouetteIsNotTheTileGrid', v.m.axis < 0.30 && v.m.seg < 1,
    Math.round(v.m.axis*100) + '% of the outline locks to an axis against '
    + Math.round(v.c.axis*100) + '% for the raw tile trace; mean segment '
    + v.m.seg.toFixed(2) + ' tiles over ' + v.m.n + ' vertices');
  ck('andItNeverLeavesItsOwnGroundExceptNorth', v.far === 0,
    v.opaque + ' sampled rock pixels: ' + v.lifted + ' lifted north over their own footprint, '
    + 'none loose (worst stray ' + v.worst + ' tiles)');
  ck('andEveryRegionGetsARealFace', v.unlifted === 0,
    'every drawn region stands at least the minimum lift north of its footprint');
  await p.close();
}

/* ---- 3. DETERMINISM --------------------------------------------------- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const sig = () => R.mtnRegions().map(r =>
      r.id + ':' + r.cls + ':' + r.cells.length + ':' + r.maxD + ':' +
      r.loops.map(l => l.length + '/' + l.slice(0, 40).map(q => q[0].toFixed(3) + ',' + q[1].toFixed(3)).join(' ')).join('|')
    ).join(';');
    const a = sig();
    // a fresh trace of the same map
    R._mtnKey = ''; R._mtn = null;
    const b2 = sig();
    // …and through a save/load round trip
    const save = G.saveJSON();
    G.newGame('someOtherSeed','moderate','medium');
    G.loadJSON(save);
    R._mtnKey = ''; R._mtn = null;
    const c = sig();
    return { same: a === b2, survives: a === c, len: a.length };`));
  ck('theSameSeedDrawsTheSameMountain', v.same,
    'region ids, classes, depths and every traced vertex identical on a re-trace ('
    + v.len + ' chars of signature)');
  ck('andItSurvivesASaveLoad', v.survives, 'the outline comes back byte for byte');
  await p.close();
}

/* ---- 4. GAMEPLAY TRUTH IS TILE-BASED --------------------------------- */
/* ---- THE KIT DRESSES THE RANGE (the operator's day-44 save: a villager
   stopped by "nothing", which was seven rows of mountain drawn as meadow).
   The kit's peak cap was shared across the ranks and spent by the deep
   ones, so the range's southern edge got no pieces; held here on a
   highland world through the layer's own record of where rock landed
   (R._mtnShow, KIT_SHOW_MIN of a tile), against a floor per world set
   from what the kit honestly reaches there: the broken regime measured
   25% on the save's world and 42% on mtn40; the repaired planner reaches
   82% and 69%, and the pieces are five tiles wide, so a narrow or
   diagonal range keeps a share of cells no piece can stand on.
   …AND NOW NO CELL IS BARE AT ALL (the operator's day-94 save, which
   retired the referee's 2026-09-05 ruling that let such cells show as
   meadow): a coastal range there was dressed on 4 of its 29 tiles and a
   war party stood against a wall that was not drawn. R.mtnFillPlan dresses
   every tile the chain could not reach, from the same kit, cut ragged to
   the rock so it lies in neither direction — so the floor below is now
   ZERO bare tiles on every world, ranges and outcrops alike, and the
   procedural extrusion is never drawn while the kit is installed. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(`
    const out = {};
    for (const seed of ['591760987', 'mtn40', 'scenes1']) {
      G.newGame(seed, 'moderate', 'large'); Screens._demo = false; Screens.show('playing'); S.paused = true;
      for (let i = 0; i < S.map.explored.length; i++) { S.map.explored[i] = 1; if (S.map.seenTerrain) S.map.seenTerrain[i] = S.map.terrain[i]; }
      R.rebuildTerrain(); R._mtnDirty = true; R.mtnStrips();
      const W = CFG.W, t = S.map.terrain, show = R._mtnShow;
      let cells = 0, bare = 0, outcrop = 0, worst = 1;
      for (const r of R.mtnRegions()) {
        const shown = r.cells.filter(k => show && show[k]).length;
        cells += r.cells.length;
        if (r.cls === 0) { outcrop += r.cells.length - shown; continue; }
        bare += r.cells.length - shown;
        if (r.cls === 3 && shown / r.cells.length < worst) worst = shown / r.cells.length;
      }
      const kinds = [...new Set(R._mtnArt.map(a => a.kind))];
      out[seed] = { world: S.map.worldName, cells, bare, outcrop, worst: +worst.toFixed(3), kinds };
    }
    return out;`));
  const FLOOR = { '591760987': 0.70, 'mtn40': 0.60 };   // scenes1/large carries no class-3 range: reported, not gated
  const bad = Object.entries(v).filter(([sd, r]) => FLOOR[sd] != null && r.worst < FLOOR[sd]);
  ck('theKitDressesTheRange', bad.length === 0 && Object.values(v).some(r => r.cells > 100),
    Object.entries(v).map(([sd, r]) => sd + ' (' + r.world + '): ' + r.cells + ' mountain cells, worst range '
      + Math.round(r.worst * 100) + '% dressed').join('; '));
  ck('noMountainTileIsAnInvisibleWall', Object.values(v).every(r => r.bare === 0 && r.outcrop === 0),
    Object.entries(v).map(([sd, r]) => sd + ': ' + r.bare + ' range + ' + r.outcrop + ' outcrop tiles bare').join('; '));
  ck('andTheProceduralExtrusionIsNeverDrawnBesideTheKit', Object.values(v).every(r => !r.kinds.includes('region')),
    Object.entries(v).map(([sd, r]) => sd + ': ' + r.kinds.join('/')).join('; '));
  await p.close();
}
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const W=CFG.W, H=CFG.H;
    /* every tile the art can REACH — the footprint plus the pad it may
       overhang — because those are exactly the tiles where a player might
       wonder whether the picture has changed the rules */
    const on = new Set();
    for (let y=1;y<H-1;y++) for (let x=1;x<W-1;x++) {
      if (S.map.terrain[y*W+x] !== T.MOUNTAIN) continue;
      for (let oy=-MTN.PAD_UP; oy<=MTN.PAD_DOWN; oy++) for (let ox=-MTN.PAD_SIDE-1; ox<=MTN.PAD_SIDE+1; ox++) {
        const nx=x+ox, ny=y+oy;
        if (nx>0 && ny>0 && nx<W-1 && ny<H-1) on.add(ny*W+nx);
      }
    }
    const tiles = [...on].map(k => [k % W, (k / W) | 0]);
    const answers = () => tiles.map(([x,y]) => [
      Path.passable(x,y,'P') ? 1 : 0,
      Path.passable(x,y,'P',true) ? 1 : 0,
      Path.passable(x,y,'A') ? 1 : 0,
      Bld.dockSiteOk(x,y,'P').code || 'ok',
      Bld.tileFree ? (Bld.tileFree(x,y) ? 1 : 0) : 0,
      Bld.canPlace('P','house',x,y,{noCost:1}).code || 'ok',
      Units.canFish ? (Units.canFish(x,y) ? 1 : 0) : 0,
    ].join(',')).join(';');
    const sigMap = () => {
      const m = S.map, parts = [];
      for (const k of ['terrain','seenTerrain','explored','reclaimed','seenB'])
        if (m[k]) { let h=0x811c9dc5; for(let i=0;i<m[k].length;i++){h^=m[k][i];h=Math.imul(h,0x01000193);} parts.push(k+':'+(h>>>0)); }
      return parts.join('|');
    };
    R.mtnStrips();                                   // build the layer, so cover exists to measure
    const before = { ans: answers(), sig: sigMap() };
    const bm = R.mtnStrips, bo = R.buildMtnLayer;
    R.mtnStrips = () => []; R.buildMtnLayer = () => {}; R.rebuildTerrain();
    const off = { ans: answers(), sig: sigMap() };
    R.mtnStrips = bm; R.buildMtnLayer = bo; R.rebuildTerrain();
    /* …and EVERY walkable tile under the art is still walkable. The overhang
       covers ground a unit may stand on, which is the whole bargain: the
       picture leaves the footprint, the rules never do. */
    let covered = 0, blockedWrong = 0; const ex = [];
    for (const [x,y] of tiles) {
      if (S.map.terrain[y*W+x] === T.MOUNTAIN) continue;
      if (!R._mtnCover || !R._mtnCover[y*W+x]) continue;
      covered++;
      if (Path.blocksLand(S.map.terrain[y*W+x])) continue;   // water, wood, crag — blocked on its own account
      if (Bld.at && Bld.at(x,y)) continue;                   // …and a building is a building
      if (!Path.passable(x,y,'P')) { blockedWrong++; if (ex.length < 6) ex.push([x,y,S.map.terrain[y*W+x]]); }
    }
    return { tiles: tiles.length, moved: before.ans !== off.ans, wrote: before.sig !== off.sig,
             covered, blockedWrong, ex };`));
  ck('mountainArtChangesNoRule', !v.moved && !v.wrote,
    'land/naval/rival passability, dock siting, buildable ground, house placement and '
    + 'fishing all identical over ' + v.tiles + ' tiles with the mountains drawn and with them off');
  ck('andEveryTileUnderTheOverhangStaysWalkable', v.blockedWrong === 0,
    v.covered + ' non-mountain tiles lie under the art; every one of them that is '
    + 'ordinary ground is still passable'
    + (v.blockedWrong ? ' — except ' + v.blockedWrong + ', e.g. ' + JSON.stringify(v.ex) : ''));
  await p.close();
}

/* ---- 5. OCCLUSION IS REAL, AND SO IS THE WAY BACK --------------------
   The extrusion buys a depth cue: a unit north of a ridge is HIDDEN by the
   lifted art (strips drawn after it in the frame), and comes back as a
   low-alpha silhouette so it stays selectable. Measured on the actual frame:
   with a unit parked on an occluded tile, the drawn frame must differ from
   the same frame without the unit (the silhouette painted something), and by
   clearly less than an unoccluded unit would (most of the sprite is behind
   rock). ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const W = CFG.W, TL = CFG.TILE;
    /* THE WORLD IS WHICHEVER HAS A TILE TO MEASURE. With the kit grounded
       on its own footprint the overhang over walkable ground is a sliver
       by design; the boot world may have no walkable tile mostly behind
       rock, and a check that skips forever measures nothing. Several
       worlds are tried, the first with a mostly-hidden tile is measured,
       and only when none has one is the skip honest. */
    const worlds = [null, ['mtn40', 'large'], ['591760987', 'large'], ['scenes1', 'large'], ['high2', 'large']];
    let k = null, best = 0, picked = 'boot';
    for (const wsel of worlds) {
      if (wsel) {
        G.newGame(wsel[0], 'moderate', wsel[1]); Screens._demo = false; Screens.show('playing'); S.paused = true;
        for (let i = 0; i < S.map.explored.length; i++) { S.map.explored[i] = 1; if (S.map.seenTerrain) S.map.seenTerrain[i] = S.map.terrain[i]; }
        R.rebuildTerrain();
      }
      R.mtnStrips();
      if (!R._mtnOcc || !R._mtnOcc.size) continue;
      const hits0 = R._mtnHits || new Map();
      const cs = [...R._mtnOcc].filter(k2 => Path.passable(k2 % W, (k2 / W) | 0, 'P'));
      const sc = k2 => (hits0.get(k2) || 0) + (hits0.get(k2 - W) || 0);
      cs.sort((a, b2) => sc(b2) - sc(a));
      if (cs.length && sc(cs[0]) > best) best = sc(cs[0]);
      if (cs.length && sc(cs[0]) >= 2 * TL * TL * 0.6) { k = cs[0]; picked = wsel ? wsel.join('/') : 'boot'; break; }
    }
    if (k == null) return { skip: true, why: 'no walkable tile mostly behind rock on any of ' + worlds.length + ' worlds (best ' + Math.round(100 * best / (2 * TL * TL)) + '%)' };
    /* an occluded walkable tile — the most occluded of them — and an open
       control tile far from any art. The check's premise is a unit MOSTLY
       behind rock; the first tile in set order was as often one the art
       covered by half, where a sprite standing a tile tall is half in the
       open and the measure is a coin toss (found when the kit's coverage
       change reshuffled the set). The rock over the tile and over the tile
       north of it, where the sprite's head stands, picks the tile. */
    const ox = k % W + 0.5, oy = ((k / W) | 0) + 0.5;
    let cx = 0, cy = 0;
    for (let y = 2; y < CFG.H - 2 && !cx; y++) for (let x = 2; x < W - 2; x++)
      if (S.map.terrain[y * W + x] === T.GRASS && !R._mtnCover[y * W + x]
        && Path.passable(x, y, 'P')) { cx = x + 0.5; cy = y + 0.5; break; }
    const u = S.units.find(u2 => u2.owner === 'P');
    const visWas = G.visibleAt; G.visibleAt = () => true;
    const box = (x, y) => {
      const z = R.cam.z * R.dpr;
      return [Math.round((x * TL - TL / 2 - R.cam.x) * z), Math.round((y * TL - TL - R.cam.y) * z),
        Math.round(TL * z), Math.round(TL * 1.4 * z)];
    };
    const grab = (bx) => R.cv.getContext('2d').getImageData(
      Math.max(0, bx[0]), Math.max(0, bx[1]), bx[2], bx[3]).data;
    // the same sprite frame in every shot: one timestamp, so the clock
    // advances once and the idle animation holds still for the comparison
    const T0 = performance.now();
    const shot = (x, y, withUnit) => {
      u.x = withUnit ? x : -99; u.y = withUnit ? y : -99;
      R.centerOn(x, y); R.clampCam(); G.frame(T0);
      return grab(box(x, y));
    };
    const diff = (a, b2) => { let n = 0; for (let i = 0; i < a.length; i += 4)
      if (Math.abs(a[i] - b2[i]) + Math.abs(a[i + 1] - b2[i + 1]) + Math.abs(a[i + 2] - b2[i + 2]) > 12) n++;
      return n; };
    const ux = u.x, uy = u.y;
    const occWith = shot(ox, oy, true), occWithout = shot(ox, oy, false);
    const openWith = shot(cx, cy, true), openWithout = shot(cx, cy, false);
    u.x = ux; u.y = uy; G.visibleAt = visWas;
    const occD = diff(occWith, occWithout), openD = diff(openWith, openWithout);
    return { occD, openD, occTiles: R._mtnOcc.size, picked };`));
  ck('aUnitBehindTheCliffIsHiddenButNotLost', v.skip || (v.occD > 0 && v.occD < v.openD),
    v.skip ? (v.why || 'no occluded walkable ground on this seed')
      : v.occTiles + ' occluded tiles on ' + v.picked + '; the silhouette repaints ' + v.occD
      + ' px where the full sprite would repaint ' + v.openD);
  await p.close();
}

/* ---- NO ENEMY BUILDING HIDES IN THE MOUNTAIN'S SHADOW ------------------
   The extruded rock art covers up to ~two tiles of walkable ground NORTH of
   a mountain (buildings draw before the occlusion strips), and a reported
   day-57 game found a barbarian camp only by the sliver of tent peeking
   past the ridge. MapGen.mtnShadow is the ONE declaration; Bld.canPlace
   hard-refuses enemy owners across the footprint (code 'shadow'), the camp
   seating clamps on it un-relaxably, and the gold-seam scatter skips it.
   The PLAYER stays free: they can see their own placement ghost, so hiding
   a building is a choice, not a trap. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const W = CFG.W, terr = S.map.terrain;
    // carve a clean fixture: a 3-wide mountain wall with open grass around it
    const mx = 20, my = 20;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++)
      if (!Bld.at(mx + dx, my + dy)) terr[MapGen.idx(mx + dx, my + dy)] = T.GRASS;
    for (let dx = -1; dx <= 1; dx++) terr[MapGen.idx(mx + dx, my)] = T.MOUNTAIN;
    S.map.explored.fill(1);
    if (S.map.seenTerrain) for (let i = 0; i < terr.length; i++) S.map.seenTerrain[i] = terr[i];
    Bld._block = null;
    const shadow1 = MapGen.mtnShadow(mx, my - 1);   // one tile north — covered
    const shadow2 = MapGen.mtnShadow(mx, my - 2);   // two north — still covered
    const clear3 = MapGen.mtnShadow(mx, my - 3);    // three north — clear
    const south = MapGen.mtnShadow(mx, my + 1);     // south of the rock — in plain view
    const aiTry = Bld.canPlace('A', 'house', mx, my - 1);
    const pTry = Bld.canPlace('P', 'house', mx, my - 1);
    // generation honours it: mountain-bearing seeds seat no camp or seam in shadow
    let bad = 0, checked = 0;
    // 250355541/calm/medium is the reported day-9 map: its primary seam pass
    // finds only one seam, so it exercises the RELAXATION path — which is
    // exactly where the shadow clamp was once missing
    for (const [sd, md, sz] of [['mtn2', 'hard', 'xlarge'], ['scenes1', 'hard', 'xlarge'],
        ['omega', 'hard', 'xlarge'], ['k1', 'hard', 'xlarge'], ['250355541', 'calm', 'medium']]) {
      G.newGame(sd, md, sz);
      const t2 = S.map.terrain;
      /* seams by terrain; camps by their ANCHORS (spawns.camps) — the worn
         3×3 yard also carries T.CAMP now, and a ring tile brushing a shadow
         hides nothing: the clamp's promise is about the camp BUILDING. */
      for (let y2 = 1; y2 < CFG.H - 1; y2++) for (let x2 = 1; x2 < CFG.W - 1; x2++) {
        if (t2[MapGen.idx(x2, y2)] !== T.GOLDORE) continue;
        checked++;
        if (MapGen.mtnShadow(x2, y2, t2)) bad++;
      }
      for (const c of (S.map.spawns.camps || [])) {
        checked++;
        if (MapGen.mtnShadow(c.x, c.y, t2)) bad++;
      }
    }
    return { shadow1, shadow2, clear3, south,
      aiCode: aiTry.code || 'ok', pOk: pTry.ok !== false || pTry.code !== 'shadow',
      bad, checked };`));
  ck('theShadowIsTheTwoTilesNorth',
    v.shadow1 === true && v.shadow2 === true && v.clear3 === false && v.south === false,
    'covered at 1-2 north of the rock, clear at 3 and to the south');
  ck('anEnemyBuildingIsRefusedThere', v.aiCode === 'shadow', 'canPlace code ' + v.aiCode);
  ck('thePlayerStaysFree', v.pOk === true,
    'the player can see their own ghost — hiding is a choice, not a trap');
  ck('andGenerationSeatsNothingInIt', v.checked > 10 && v.bad === 0,
    v.bad + ' of ' + v.checked + ' camps/seams in shadow across four mountain seeds');
  await p.close();
}

/* ---- A TOWER AT THE FOOT OF A MOUNTAIN STANDS IN FRONT OF IT (build 168 —
   operator, with a screenshot: "Towers built at the base of mountains go
   under the mountains"). A drawn kit piece is ONE strip whose row is the
   piece's southernmost foot, so a piece that also dresses rock running
   further south BESIDE a tower carried the tower's own row, and the strip's
   redraw (minFoot = row + 1) left the tower — and the archers on it — under
   the rock. fd15 (medium) at (7, 14) is such a spot, found by scanning: a
   strip tagged row >= 14 lays rock on the tower's own art. R.frontOfRock is
   the rule: no mountain below a building in its own columns (within the
   lift's reach) means any rock over it came from the north. ---- */
{
  const p = await page();
  const v = await p.evaluate(() => {
    Boot.force(); G.newGame('fd15', 'moderate', 'medium', 'highlands');
    Screens._demo = false; Screens.show('playing'); S.paused = true; G.freeVis = true; G.updateVisibility();
    const x = 7, y = 14, TL = CFG.TILE;
    const t = Bld.place('P', 'tower', x, y, { free: true, instant: true });
    R.cam.z = 2; R.cam.x = (x + 0.5) * TL - R.viewW() / 2 / R.cam.z; R.cam.y = y * TL - R.viewH() / 2 / R.cam.z;
    R._mtnDirty = true; R.draw(0);                       // fills R._bPos, the pass's own order
    const spr = R.wornSprite(t), ar = R.artRect(spr, x * TL, y * TL, TL, TL);
    const scratch = document.createElement('canvas').getContext('2d');
    let covering = 0, redrawn = 0, oldRule = 0;
    for (const st of R.mtnStrips() || []) {
      if (st.row < y) continue;
      const ix0 = Math.max(0, Math.floor(ar.x - st.x)), iy0 = Math.max(0, Math.floor(ar.y - st.y));
      const ix1 = Math.min(st.c.width, Math.ceil(ar.x + ar.w - st.x)), iy1 = Math.min(st.c.height, Math.ceil(ar.y + ar.h - st.y));
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      const d = st.c.getContext('2d').getImageData(ix0, iy0, ix1 - ix0, iy1 - iy0).data; let n = 0;
      for (let k = 3; k < d.length; k += 4) if (d[k] > 128) n++;
      if (n < 40) continue;
      covering++;
      const clip = { x0: st.x, y0: st.y, x1: st.x + st.c.width, y1: st.y + st.c.height };
      oldRule += R.redrawFront(scratch, clip, st.row + 1, false) > 0 ? 1 : 0;
      redrawn += R.redrawFront(scratch, clip, st.row + 1, false, true) > 0 ? 1 : 0;
    }
    // a building in the mountain's SHADOW (rock directly south of it) is still behind
    const W = CFG.W, terr = S.map.seenTerrain || S.map.terrain;
    let shadowB = null;
    for (let yy = 2; yy < CFG.H - 3 && !shadowB; yy++) for (let xx = 2; xx < W - 2; xx++)
      if (terr[yy * W + xx] !== T.MOUNTAIN && terr[(yy + 1) * W + xx] === T.MOUNTAIN) { shadowB = { x: xx, y: yy, sz: 1, key: 'tower' }; break; }
    return { covering, redrawn, oldRule, front: R.frontOfRock(t), shadow: shadowB ? R.frontOfRock(shadowB) : null };
  });
  ck('aTowerAtAMountainsFootStandsInFrontOfIt', v.covering > 0 && v.redrawn === v.covering && v.front === true,
    v.covering + ' rock strip(s) tagged at or south of the tower lie on its art; redrawn over ' + v.redrawn);
  ck('andTheProbeSeesTheOldFault', v.covering > 0 && v.oldRule === 0,
    'the old row rule redrew it under ' + v.oldRule + ' of them (it must be 0, or this probe proves nothing)');
  ck('andABuildingInTheShadowStaysBehind', v.shadow === false,
    'rock directly south of it — the lift really does stand in front');
  await p.close();
}

/* ---- …AND SO DO ITS PEOPLE (build 282 — operator: "Villagers appear behind
   quarries, please make sure villagers are always on top"). The strips are
   drawn after everyone north of their row, and the buildings in front of the
   rock again after the strip: a quarry at a mountain's foot was painted back
   over its own crew. Every site at the foot of this world's mountains with no
   rock below it takes a quarry and its two hands (painted magenta), and the
   crew must show as whole as with the rock switched off; with R.heldForRock
   stood down the probe must see them go. ---- */
{
  const p = await page();
  const v = await p.evaluate(() => {
    Boot.force(); G.newGame('fd15', 'moderate', 'medium', 'highlands');
    Screens._demo = false; Screens.show('playing'); S.paused = true; G.freeVis = true; S.units = [];
    G.reveal(CFG.W >> 1, CFG.H >> 1, 99); G.updateVisibility();
    UI.setMenuCollapsed(true, true); UI.setMiniCollapsed(true);
    const TL = CFG.TILE, W = CFG.W, c = document.getElementById('c'), terr = S.map.terrain;
    const real = R.unitSprite, inks = new Map(); let ink = null;
    R.unitSprite = function (u) {
      const im = real.call(this, u), col = ink && ink(u); if (!im || !col) return im;
      const by = inks.get(im) || inks.set(im, {}).get(im); if (by[col]) return by[col];
      const q = document.createElement('canvas'); q.width = im.width; q.height = im.height; const g = q.getContext('2d');
      g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, q.width, q.height);
      for (const k in im) if (k.startsWith('_cf')) q[k] = im[k];
      return (by[col] = q);
    };
    const count = () => { R.draw(0); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let m = 0, y = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] > 200) m++; else if (d[i] < 60 && d[i + 1] > 200 && d[i + 2] > 200) y++; } return { m, y }; };
    const strips = R.mtnStrips, held = R.heldForRock, noRock = () => { R.mtnStrips = () => []; const n = count(); R.mtnStrips = strips; return n; };
    const man = (x, y, t) => { const u = Units.spawn('villager', 'P', x, y); u.x = x; u.y = y; u.animT = 0; u.female = false; u.task = t || null; return u; };
    const lay = (k, x, y) => { const i = y * W + x, was = terr[i]; terr[i] = T.GRASS; const b = Bld.place('P', k, x, y, { free: true, instant: true, noAutoAssign: true }); b.construction = 0; b.level = 2; Bld._block = null;
      R.cam.z = 2; R.cam.x = (x + 0.5) * TL - R.viewW() / 2 / R.cam.z; R.cam.y = (y + 0.5) * TL - R.viewH() / 2 / R.cam.z; R.clampCam(); return () => { S.units = []; S.buildings = S.buildings.filter(o => o !== b); terr[i] = was; Bld._block = null; }; };
    const out = { sites: 0, least: 1, oldHidden: 0, oldLeast: 1, crowd: null }; let spot = null;
    ink = () => '#ff00ff';
    for (let y = 3; y < CFG.H - 4; y++) for (let x = 3; x < W - 4; x++) {
      const t0 = terr[y * W + x]; if ([T.MOUNTAIN, T.WATER, T.FOREST].includes(t0) || Bld.at(x, y)) continue;
      let near = false; for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) if (terr[(y + dy) * W + x + dx] === T.MOUNTAIN) near = true;
      if (!near || R.rockBelow(x, x + 1, y + 1)) continue;
      const off = lay('quarry', x, y); const q = S.buildings[S.buildings.length - 1];
      man(x + 0.15, y + 0.62, { type: 'work', id: q.id }); man(x + 0.85, y + 0.62, { type: 'work', id: q.id });
      const base = noRock().m, now = count().m / base;
      R.heldForRock = () => null; const old = count().m / base; R.heldForRock = held;
      out.sites++; out.least = Math.min(out.least, now); out.oldLeast = Math.min(out.oldLeast, old); if (old < 0.8) { out.oldHidden++; spot = spot || [x, y]; }
      off();
    }
    /* a crowd keeps its order: a man a step south of a held one stays in front of him */
    if (spot) {
      const [x, y] = spot, off = lay('quarry', x, y), a = man(x + 0.5, y + 0.62), b = man(x + 0.5, y + 1.05);
      ink = u => (u === a ? '#ff00ff' : '#00ffff');
      const both = count().y; S.units = [b]; const alone = count().y; out.crowd = { both, alone }; off();
    }
    return out;
  });
  ck('aQuarrysCrewStandsInFrontOfTheRockAndTheQuarry', v.sites > 5 && v.least > 0.95,
    v.sites + ' sites at the mountains\' feet; the least of a crew showing ' + Math.round(v.least * 100) + '%');
  ck('andTheProbeSeesThemGo', v.oldHidden > 0 && v.oldLeast < 0.8,
    'drawn by their row alone, ' + v.oldHidden + ' crews were covered (down to ' + Math.round(v.oldLeast * 100) + '%)');
  ck('andACrowdKeepsItsOrder', !!v.crowd && v.crowd.alone > 100 && v.crowd.both >= v.crowd.alone * 0.99, JSON.stringify(v.crowd));
  await p.close();
}

/* ---- A QUARRY IS A CUT IN THE GROUND: nobody is ever behind it. A man on the
   row north of one keeps every pixel; a house still stands in front of his. ---- */
{
  const p = await page();
  const v = await p.evaluate(() => {
    Boot.force(); G.newGame('fd15', 'moderate', 'medium', 'highlands');
    Screens._demo = false; Screens.show('playing'); S.paused = true; G.freeVis = true; S.units = []; UI.setMenuCollapsed(true, true); UI.setMiniCollapsed(true);
    const t = Bld.tcOf('P'), x = t.x, y = t.y + 4, TL = CFG.TILE, W = CFG.W, c = document.getElementById('c');
    for (let yy = y - 3; yy <= y + 3; yy++) for (let xx = x - 3; xx <= x + 3; xx++) if (MapGen.onBoard(xx, yy) && !Bld.at(xx, yy)) S.map.terrain[yy * W + xx] = T.GRASS;
    G.reveal(x, y, 10); G.updateVisibility(); const strips = R.mtnStrips; R.mtnStrips = () => [];
    const real = R.unitSprite, seen = new Map();
    R.unitSprite = function (u) { const im = real.call(this, u); if (!im) return im; if (seen.has(im)) return seen.get(im); const q = document.createElement('canvas'); q.width = im.width; q.height = im.height; const g = q.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ff00ff'; g.fillRect(0, 0, q.width, q.height); for (const k in im) if (k.startsWith('_cf')) q[k] = im[k]; seen.set(im, q); return q; };
    const count = () => { R.draw(0); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let m = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] > 200) m++; return m; };
    R.cam.z = 2; R.cam.x = (x + 0.5) * TL - R.viewW() / 4; R.cam.y = y * TL - R.viewH() / 4; R.clampCam();
    const u = Units.spawn('villager', 'P', x + 0.5, y - 0.03); u.x = x + 0.5; u.y = y - 0.03; u.animT = 0; u.task = null;
    const base = count(), out = {};
    for (const k of ['quarry', 'house']) for (const lv of [1, 2, 3]) { const b = Bld.place('P', k, x, y, { free: true, instant: true, noAutoAssign: true }); b.construction = 0; b.level = lv; Bld._block = null; out[k + lv] = +(count() / base).toFixed(3); S.buildings = S.buildings.filter(o => o !== b); Bld._block = null; }
    return out;
  });
  ck('aQuarryNeverCoversAnybody', [1, 2, 3].every(l => v['quarry' + l] >= 0.99), JSON.stringify(v));
  ck('andAHouseStillStandsInFront', [1, 2, 3].every(l => v['house' + l] < 0.95), '');
  await p.close();
}

/* A NARROW WAY PAST A MOUNTAIN IS SEEN (R.mtnNeck, MTN.NECK / NORTH_LIP — operator, build 290,
   with a picture of a shore path behind a range: "Characters can walk under / around this
   mountain, which seems like a glitch"). Where the way between the rock and the sea, a cliff or
   another range is three tiles or less, the rock rises over no more than a man's shins of it;
   the open ground behind a range keeps its peaks. The control stands the rule down. */
{
  const p = await page();
  const v = await p.evaluate(() => {
    Boot.force(); Screens._demo = false; G.frame = () => {};
    const TL = 32, look = () => {
      const W = CFG.W, H = CFG.H, t = S.map.terrain, c = document.createElement('canvas'); c.width = W * TL; c.height = H * TL;
      const g = c.getContext('2d', { willReadFrequently: true });
      R._mtnDirty = true; R._mtnLayerKey = null; R._mtnArt = null;
      for (const s of R.mtnStrips()) g.drawImage(s.c, s.x, s.y);
      const d = g.getImageData(0, 0, W * TL, H * TL).data; let ways = 0, hid = 0, most = 0, bare = 0;
      const cov = (x, y) => { let n = 0; for (let yy = 0; yy < TL; yy++) for (let xx = 0; xx < TL; xx++) if (d[((y * TL + yy) * W * TL + x * TL + xx) * 4 + 3] >= 200) n++; return n / (TL * TL); };
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (t[y * W + x] === T.MOUNTAIN) { if (cov(x, y) < 0.1) bare++; continue; }
        if (!rule(x, y) || !Path.passable(x, y, 'P')) continue;
        const k = cov(x, y); ways++; if (k > 0.5) hid++; if (k > most) most = k;
      }
      return { ways, hid, most: +most.toFixed(2), bare };
    };
    const rule = (x, y) => own.call(R, x, y), own = R._mtnNeck;
    const now = { ways: 0, hid: 0, most: 0, bare: 0 }, old = { ways: 0, hid: 0, most: 0, bare: 0 };
    const add = (a, o) => { a.ways += o.ways; a.hid += o.hid; a.bare += o.bare; a.most = Math.max(a.most, o.most); };
    for (const s of ['mtn7', 'mtn13', 'mtn19', 'mtn21', 'mtn28', 'mtn5']) {
      G.newGame(s, 'moderate', 'medium'); S.paused = true;
      for (let i = 0; i < S.map.terrain.length; i++) { S.map.explored[i] = 1; S.map.seenTerrain[i] = S.map.terrain[i]; }
      add(now, look()); R._mtnNeck = () => false; add(old, look()); R._mtnNeck = own;
    }
    return { now, old };
  });
  ck('aNarrowWayPastAMountainIsSeen', v.now.ways > 40 && v.now.hid === 0, JSON.stringify(v.now));
  ck('andNoRockIsLeftBareForIt', v.now.bare <= v.old.bare, `${v.now.bare} bare against ${v.old.bare}`);
  ck('andTheProbeSeesTheWaysItUsedToHide', v.old.hid > 5, JSON.stringify(v.old));
  await p.close();
}

console.log(JSON.stringify(res, null, 1));
console.log(fails.length ? 'FAILURES: ' + fails.join(', ') : 'ALL MOUNTAIN CHECKS PASS');
await b.close();
process.exit(fails.length ? 1 : 0);
