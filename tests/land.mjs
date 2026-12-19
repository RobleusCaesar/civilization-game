/* LAND CONTRACT — how the ground LOOKS, and the rules that keep it honest
   (architecture + tunables: CLAUDE.md "A living ground", ART_PLAN.md).

   1. DETERMINISM. The whole layer is seeded from S.seed — never Math.random,
      never S.rngState (a draw from the run's RNG would re-deal every roll
      after it). Same seed must mean the same land on a fresh load AND after
      a save/load round trip.

   2. INVALIDATION IS EXACT. Autotiled edges read a tile's neighbours and the
      decal scatter overhangs tile borders, so a terrain change is never
      confined to one tile. An incremental repaint must produce EXACTLY what
      a full rebake would — byte for byte, with no stale seam.

   3. SUPPLIED ART GETS THE SAME TREATMENT. A dropped-in assets/terrain/
      grass.png must still receive the tone layer and the decals, or the day
      someone adds custom ground art the whole layer silently flattens.

   4. DECALS ARE DECORATION. They never land on a building's footprint.

   5. IT ALL BAKES. Nothing here may cost the frame loop anything; a terrain
      edit must stay far under a frame.

   6. THE GROUND MAY NOT SPEAK THE RESOURCE LANGUAGE. gold / fire / berry are
      what the player scans for; a two-pixel decal in one of those ramps is a
      promise the ground cannot keep.

   7. THE COAST IS TRACED, NOT TILED — and it is a DRAWING of the water, never
      a DEFINITION of it. Passability, dock siting, dock orientation, fishing,
      naval movement and shallowness all still read the tile grid, and none of
      them may notice that the painted waterline left it.

   8. AND THE ROCK FIELD IS SCATTERED, NOT TILED. Stone is blitted in world
      space from a lattice that ignores the grid, so a deposit's outline
      wanders — and none of it may reach the rules, or move a pixel an
      incremental repaint would not also move. EVERY deposit tile shows
      stone of its own: a tile a villager can be ordered to quarry and
      cannot see is a lie about the map, whatever it does for the texture.

   9. AND THE BLACK BEYOND THE BOARD STAYS BLACK. The outer ring is off-map
      void: nothing is passable there and nothing is drawn there, at any
      camera, at any moment. MapGen.onBoard declares where the rules end and
      R.boardPx where the picture does.

   Run after touching: R.boardPx / onBoardPx / clipBoard / foamChunks /
   drawLivingWater / wavePick, R.landTone / groundTint / cornerShade / landDecals /
   drawDecal / terrainEdges / paintWater / paintGround / rockMass / rockScree /
   denseEdge / waterRegions / chaikin / roughen / buildShoreLayer / blitShore /
   waterKey / rebuildTerrain / drawTileAt / drawTilesAt /
   clipTiles, Sprites.tree, Sprites.rockStamp and the forest/fertile sets, or
   the LAND constants.

     node tests/land.mjs      # exits non-zero on any regression */
let pw;
try { pw = (await import('playwright')).default ?? await import('playwright'); }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
import { writeFileSync, mkdirSync, unlinkSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(root, 'assets/terrain');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });

// this suite's fixture seeds were tuned against the pre-variant generator;
// classic regenerates those worlds byte-identically (map.js FORCE_VARIANT note)
const classicWorlds = (pg) => pg.addInitScript(() => { window.__CLASSIC_WORLDS = 1; });
const page = async () => {
  const p = await b.newPage({ viewport: { width: 600, height: 500 } });
  p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 200)));
  await classicWorlds(p);
  /* the CLASSIC painters are the rollback renderer and this suite measures their pixels;
     a played world wears V4 by default (tests/terrain-v4.mjs holds that), so the page is
     asked for the classic ground explicitly */
  await p.goto('file://' + join(root, 'index.html') + '?terrain=classic');
  await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 20000 });
  // the title's demo world holds its bake for the art (R.holdBake); the
  // checks that read the demo's map want it baked, as it always was
  await p.evaluate(() => { if (window.R && R.ensureTerrain) { R.holdBake = false; R.ensureTerrain(); } });
  return p;
};
const boot = `Boot.force(); G.newGame('verify7','moderate','xlarge');
  Screens._demo=false; Screens.show('playing'); S.paused=true;
  for (let i=0;i<S.map.explored.length;i++){S.map.explored[i]=1; if(S.map.seenTerrain)S.map.seenTerrain[i]=S.map.terrain[i];}
  R.rebuildTerrain();`;

const res = {}, fails = [];
const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };

// ---- 1. determinism across a full reload, and through save/load ----
{
  const sig = async (extra) => {
    const p = await page();
    const v = await p.evaluate(new Function(boot + (extra || '') + `
      const c=R.terrainCache, g=c.getContext('2d');
      const d=g.getImageData(0,0,Math.min(900,c.width),Math.min(900,c.height)).data;
      let h=0x811c9dc5; for(let i=0;i<d.length;i+=7){h^=d[i];h=Math.imul(h,0x01000193);}
      return (h>>>0).toString(16);`));
    await p.close(); return v;
  };
  const a = await sig(), b2 = await sig();
  ck('sameSeedSameLandOnReload', a === b2, a + ' vs ' + b2);
  const viaSave = await sig(`G.loadJSON(G.saveJSON());
     for (let i=0;i<S.map.explored.length;i++){S.map.explored[i]=1; if(S.map.seenTerrain)S.map.seenTerrain[i]=S.map.terrain[i];}
     R.rebuildTerrain();`);
  ck('andThroughSaveAndLoad', viaSave === a, viaSave + ' vs ' + a);
}

// ---- 2. a terrain edit repaints its whole ring, leaving no stale seam ----
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const c=R.terrainCache, g=c.getContext('2d'), TL=CFG.TILE;
    // a grass tile with all-grass neighbours, well inside the map
    let at=null;
    for(let y=6;y<CFG.H-6&&!at;y++) for(let x=6;x<CFG.W-6&&!at;x++){
      let ok=S.map.terrain[MapGen.idx(x,y)]===T.GRASS;
      for(const[ox,oy]of NEIGH8) if(S.map.terrain[MapGen.idx(x+ox,y+oy)]!==T.GRASS) ok=false;
      if(ok) at={x,y};
    }
    const box=()=>g.getImageData((at.x-1)*TL,(at.y-1)*TL,3*TL,3*TL).data;
    const before=Array.from(box());
    // dig it out, exactly as a sapper would, then repaint through the normal path
    S.map.terrain[MapGen.idx(at.x,at.y)]=T.TRENCH;
    if(S.map.seenTerrain) S.map.seenTerrain[MapGen.idx(at.x,at.y)]=T.TRENCH;
    R.drawTileAt(at.x,at.y);
    const after=Array.from(box());
    // and what a FULL rebake would have produced for the same state
    R.rebuildTerrain();
    const truth=Array.from(box());
    let diffIncr=0, diffTruth=0;
    for(let i=0;i<after.length;i+=4){ if(after[i]!==before[i]) diffIncr++; if(after[i]!==truth[i]) diffTruth++; }
    return { changed: diffIncr, vsFullRebake: diffTruth, at: at.x+','+at.y };`));
  ck('aTerrainEditRepaintsItsRing', v.changed > 200, v.changed + ' px changed in the 3x3');
  ck('andMatchesAFullRebakeExactly', v.vsFullRebake === 0,
    v.vsFullRebake ? v.vsFullRebake + ' px of stale seam' : 'incremental == full');
  await p.close();
}

// ---- 3. dropped-in grass art still receives noise, shade and decals ----
{
  const p0 = await b.newPage({ viewport: { width: 200, height: 200 } });
  const url = await p0.evaluate(() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 32, 32);
    return c.toDataURL('image/png');
  });
  mkdirSync(DIR, { recursive: true });
  writeFileSync(`${DIR}/grass.png`, Buffer.from(url.split(',')[1], 'base64'));
  await p0.close();

  const p = await page();
  const v = await p.evaluate(new Function(`Boot.force(); G.newGame('verify7','moderate','xlarge');
    Screens._demo=false; Screens.show('playing'); S.paused=true;
    for (let i=0;i<S.map.explored.length;i++){S.map.explored[i]=1; if(S.map.seenTerrain)S.map.seenTerrain[i]=S.map.terrain[i];}
    return new Promise(r=>setTimeout(()=>{
      R.rebuildTerrain();
      const c=R.terrainCache,g=c.getContext('2d'),TL=CFG.TILE;
      const means=[]; let nonGrey=0, sampled=0;
      for(let y=3;y<CFG.H-3;y++) for(let x=3;x<CFG.W-3;x++){
        let open=S.map.terrain[MapGen.idx(x,y)]===T.GRASS;
        for(const[ox,oy]of NEIGH8) if(S.map.terrain[MapGen.idx(x+ox,y+oy)]!==T.GRASS) open=false;
        if(!open) continue;
        const d=g.getImageData(x*TL+6,y*TL+6,TL-12,TL-12).data;
        let s=0,n=0;
        for(let i=0;i<d.length;i+=4){ s+=d[i+1]; n++; sampled++;
          if(Math.abs(d[i]-d[i+1])>14||Math.abs(d[i+1]-d[i+2])>14) nonGrey++; }
        means.push(s/n);
      }
      const m=means.reduce((a,b)=>a+b,0)/means.length;
      const sd=Math.sqrt(means.reduce((a,b)=>a+(b-m)*(b-m),0)/means.length);
      r({ hasArt: Assets.hasTerrainArt(T.GRASS), tiles: means.length,
          toneSd:+sd.toFixed(2), colouredPct:+(100*nonGrey/sampled).toFixed(2) });
    },1200));`));
  ck('droppedGrassArtIsUsed', v.hasArt, 'terrain override loaded');
  ck('andStillGetsTheToneLayer', v.toneSd > 0.6, 'across-tile sd ' + v.toneSd + ' on flat grey art');
  ck('andStillGetsDecals', v.colouredPct > 0.05,
    v.colouredPct + '% of the floor is non-grey (decals on flat grey art)');
  await p.close();
  unlinkSync(`${DIR}/grass.png`);
}

// ---- 4. decals never land on a building footprint ----
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const b=S.buildings.find(x=>x.owner==='P');
    if(!b) return {skip:true};
    const sz=Bld.size(b), TL=CFG.TILE;
    let drew=0; const real=R.drawDecal.bind(R);
    R.drawDecal=(...a)=>{drew++;return real(...a);};
    const g=R.terrainCache.getContext('2d');
    for(let j=0;j<sz;j++) for(let i=0;i<sz;i++) R.landDecals(g,b.x+i,b.y+j,S.map.terrain);
    R.drawDecal=real;
    return { onFootprint: drew, key:b.key, sz };`));
  ck('noDecalsOnABuildingFootprint', v.skip || v.onFootprint === 0,
    v.skip ? 'no player building' : v.onFootprint + ' decals on ' + v.key);
  await p.close();
}

// ---- 5. perf: bake time for the largest map, and the frame loop untouched ----
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const runs=[]; for(let k=0;k<5;k++){const t=performance.now();R.rebuildTerrain();runs.push(performance.now()-t);}
    runs.sort((a,b)=>a-b);
    /* THE FRAMES ARE TIMED ONCE THE NEW WORLD'S OWN JOBS ARE DONE (build 278): a world's first
       frames also measure its footings (3 ms a frame, a step up to ~8) and paint its relics' land
       (4 ms a frame), and where their biggest steps landed decided the second-worst of 40 — build
       277 read 11.6-18.5 here over six pages and the design port 12.6-31.6, the same spread (CI:
       16.4-18.7 on the port). Those jobs have their own checks (tests/footing.mjs, relics.mjs);
       this one asks whether the BAKE stays out of the frame loop, so both queues are drained
       first and the bake's own deferred raster paid (a 1x1 read of each layer, as the edit check
       below does). A bake left IN the frame loop still lands in every frame timed here. */
    for (let k=0;k<600 && ((typeof Footing!=='undefined' && (Footing._q.length || Footing._job)) || (typeof Relics!=='undefined' && Relics._jobs && Object.keys(Relics._jobs).length));k++){ if (typeof Footing!=='undefined' && Footing.flush) Footing.flush(); G.frame(performance.now()); }
    for (const c of [R.terrainCache, R.shoreLayer]) if (c && c.getContext) c.getContext('2d').getImageData(0,0,1,1);
    const ft=[]; for(let k=0;k<40;k++){const t=performance.now();G.frame(performance.now());ft.push(performance.now()-t);}
    ft.sort((a,b)=>a-b);
    /* edits in batches of 20 through the real path, each batch followed by
       a 1x1 getImageData so the DEFERRED RASTER is paid inside the timing.
       Headless Chromium records canvas work and rasterizes later, in
       flushes of ~35ms every dozen-odd edits: an un-flushed single edit
       measures the flush cadence, not the cost, and this check flipped on
       whether 10 or 11 flushes landed among 200 edits (LAND_REFRESH Phase
       1 added ~100 rects to a water edit and tipped it). Raster included,
       a mixed water-and-grass edit on this patch is ~2.5ms flat. */
    const g0=R.terrainCache.getContext('2d');
    const one=[]; for(let b2=0;b2<10;b2++){const t=performance.now();for(let k=0;k<20;k++){const kk=b2*20+k;R.drawTileAt(20+(kk%9),20+((kk/9)|0)%9);}g0.getImageData(0,0,1,1);one.push((performance.now()-t)/20);}
    one.sort((a,b)=>a-b);
    return { bakeMed:+runs[2].toFixed(1), bakeMax:+runs[4].toFixed(1),
             frameMed:+ft[20].toFixed(2), frameP95:+ft[38].toFixed(2),
             editMed:+one[5].toFixed(2), editP95:+one[9].toFixed(2), tiles:CFG.W*CFG.H };`));
  Object.assign(res, { _perf: v });
  ck('theBakeStaysOffTheFrameLoop', v.frameP95 < 16, 'frame p95 ' + v.frameP95 + 'ms');
  ck('andATerrainEditIsCheap', v.editP95 < 8, '3x3 repaint, raster included: worst batch ' + v.editP95 + 'ms per edit');
  await p.close();
}

/* ---- 6. NOTHING WITH A TRUNK GROWS IN OPEN GRASS ----
   Depth is meant to come from the tone layer and the shading at forest
   edges, not from object count. Open ground therefore carries flat,
   ground-level decals ONLY; ferns and leaf litter are an undergrowth fringe
   and may appear only on a tile that actually touches forest. Measured by
   watching every decal the map draws and where it landed. */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const terr=S.map.terrain, g=R.terrainCache.getContext('2d');
    const bad=[], foliageOffFringe=[]; let open=0, fringe=0;
    const realDraw=R.drawDecal.bind(R), realLand=R.landDecals.bind(R);
    /* OPEN MEADOW means open: no wood, no water, no crag anywhere around it.
       Reeds by a lake and scree below a crag are context decals and belong
       where they are — the rule under test is about bare grassland. */
    let wood=0, near=0;
    R.landDecals=(gg,x,y,t)=>{
      wood=0; near=0;
      for(const[ox,oy]of NEIGH8){const nx=x+ox,ny=y+oy;
        if(!MapGen.inB(nx,ny)) continue;
        const v=t[MapGen.idx(nx,ny)];
        if(v===T.FOREST){wood++;near++;}
        else if(v===T.WATER||v===T.MOAT||v===T.HILLS||v===T.MOUNTAIN||v===T.PEBBLES||v===T.STUMPS) near++;
      }
      return realLand(gg,x,y,t);
    };
    R.drawDecal=(gg,dx,dy,kind,px,rnd)=>{
      if(wood>=1) fringe++;
      else if(near===0){
        open++;
        if(!R.DECAL_OPEN.has(kind) && bad.length<6) bad.push(kind);
      }
      if(R.DECAL_FOLIAGE.has(kind) && wood===0 && foliageOffFringe.length<6) foliageOffFringe.push(kind);
      return realDraw(gg,dx,dy,kind,px,rnd);
    };
    for(let y=0;y<CFG.H;y++) for(let x=0;x<CFG.W;x++) R.landDecals(g,x,y,terr);
    R.drawDecal=realDraw; R.landDecals=realLand;
    return { open, fringe, bad, foliageOffFringe, density: LAND.DECAL_DENSITY };`));
  ck('onlyFlatThingsGrowInOpenGrass', v.bad.length === 0,
    v.bad.length ? 'found ' + v.bad.join('/') + ' out in the meadow' : v.open + ' open-ground decals, all flat kinds');
  ck('andFoliageKeepsToTheForestFringe', v.foliageOffFringe.length === 0,
    v.foliageOffFringe.length ? v.foliageOffFringe.join('/') + ' with no forest neighbour'
      : v.fringe + ' fringe decals beside real wood');
  ck('andTheScatterHasOneDial', v.density > 0 && v.density <= 1, 'LAND.DECAL_DENSITY = ' + v.density);
  await p.close();
}

// ---- 7. the tone steps must NOT land on tile boundaries ----
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const TL=CFG.TILE,g=R.terrainCache.getContext('2d');
    let gx=4,gy=4,best=-1;
    for(let y=4;y<CFG.H-10;y++) for(let x=4;x<CFG.W-10;x++){
      let n=0; for(let j=0;j<6;j++) for(let i=0;i<6;i++) if(S.map.terrain[MapGen.idx(x+i,y+j)]===T.GRASS) n++;
      if(n>best){best=n;gx=x;gy=y;}
    }
    const d=g.getImageData(gx*TL,gy*TL,6*TL,6*TL).data;
    const col=(cx)=>{let s=0;for(let yy=0;yy<6*TL;yy++){const i=(yy*6*TL+cx)*4;s+=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];}return s/(6*TL);};
    let e=0,en=0,m=0,mn=0;
    for(let t=1;t<6;t++){e+=col(t*TL)+col(t*TL-1);en+=2;}
    for(let t=0;t<6;t++){m+=col(t*TL+16);mn++;}
    return { bias:+Math.abs(e/en-m/mn).toFixed(3), pure:best };`));
  ck('theToneStepsDoNotDrawTheGrid', v.bias < 1.2,
    'tile-edge vs interior luminance differs by ' + v.bias);
  await p.close();
}

/* ---- 7a. A WOOD IS NOT ONE STAMP REPEATED ----------------------------
   At a crown of ten to sixteen pixels the eye files SILHOUETTE first and
   colour a distant second, so a forest of one shaded disc in three greens
   is a forest of one tree. The kinds must differ in OUTLINE, which is what
   this measures — on the alpha mask, with colour thrown away. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const N=Sprites.TREE_KINDS.length, W=40, H=44, RR=6;
    const mask=(k)=>{
      const c=document.createElement('canvas'); c.width=W; c.height=H;
      const g=c.getContext('2d');
      Sprites._treeProbe((x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h);}, 20, 24, RR, k);
      const d=g.getImageData(0,0,W,H).data, m=new Uint8Array(W*H);
      let x0=W,y0=H,x1=-1,y1=-1,n=0;
      for(let i=0;i<m.length;i++) if(d[i*4+3]>128){ m[i]=1; n++;
        const x=i%W,y=(i/W)|0; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
      return { m, n, w:x1-x0+1, h:y1-y0+1, aspect:+((x1-x0+1)/(y1-y0+1)).toFixed(2) };
    };
    const ms=[]; for(let k=0;k<N;k++) ms.push(mask(k));
    const pairs=[];
    for(let a=0;a<N;a++) for(let b2=a+1;b2<N;b2++){
      let diff=0, both=0;
      for(let i=0;i<ms[a].m.length;i++){ const A=ms[a].m[i],B=ms[b2].m[i];
        if(A!==B) diff++; if(A||B) both++; }
      pairs.push({ a:Sprites.TREE_KINDS[a], b:Sprites.TREE_KINDS[b2], pct:+(100*diff/both).toFixed(1) });
    }
    // …and the shipped sets must genuinely differ tile to tile, not just
    // in theory: measure how much canopy each sparse tile carries.
    const set=Sprites.terrain[T.FOREST], cov=[];
    for(const img of set){
      const c=document.createElement('canvas'); c.width=c.height=32;
      const g=c.getContext('2d'); g.drawImage(img,0,0);
      const d=g.getImageData(0,0,32,32).data; let n=0;
      for(let i=3;i<d.length;i+=4) if(d[i]>128) n++;
      cov.push(n/1024);
    }
    const mean=cov.reduce((a,b2)=>a+b2,0)/cov.length;
    const sd=Math.sqrt(cov.reduce((a,b2)=>a+(b2-mean)*(b2-mean),0)/cov.length);
    return { kinds:Sprites.TREE_KINDS, pairs, aspects:ms.map(m=>m.aspect),
             worstPair:pairs.reduce((a,b2)=>a.pct<b2.pct?a:b2),
             setN:set.length, covSd:+sd.toFixed(3), covMean:+mean.toFixed(3) };`));
  ck('aWoodIsGrownFromSeveralTrees', v.kinds.length >= 4, v.kinds.join('/'));
  ck('andNoTwoOfThemShareASilhouette', v.worstPair.pct >= 20,
    'closest pair ' + v.worstPair.a + '/' + v.worstPair.b + ' differ over '
    + v.worstPair.pct + '% of the union of their masks (aspects '
    + v.aspects.join(', ') + ')');
  ck('andTheShippedTilesAreNotOneTile', v.covSd > 0.02,
    v.setN + ' fringe tiles, canopy coverage mean ' + v.covMean + ' sd ' + v.covSd);
  await p.close();
}

/* ---- 7b. THE GROUND MAY NOT SPEAK THE RESOURCE LANGUAGE ---------------
   `gold` is the seam, the resource bar and the +gold float; `fire` is a
   building burning, the only unprompted alarm in the game; `berry` is forage
   worth walking to. Ground texture in one of those ramps is a two-pixel
   promise the ground cannot keep.

   The audit covers EVERY ground-layer surface — decals, the core scatter and
   every terrain sprite — because the collisions found by eye were spread
   across all three: a wheat sheaf as bright as brass, orchard fruit in the
   FIRE ramp, a felled stump's cut face 20 units from gold, and bright yellow
   flowers on the one rare meadow tile.

   A colour that MEANS what it looks like is not a collision, so a surface may
   wear a ramp it genuinely is: the gold seam is allowed to look like gold and
   a berry bush is allowed to look like a berry. Those are the only two
   exemptions, and each is named — anything else wearing a reserved colour is
   a false promise. Measured on the DRAWN PIXELS, so a colour arrived at some
   other way is still caught. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const AP=ART.PALETTE;
    const hex=(r,g2,b)=>'#'+[r,g2,b].map(v=>v.toString(16).padStart(2,'0')).join('');
    const rgb=(h)=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
    const banned=[];
    for (const k of R.DECAL_RESERVED) AP[k].forEach((h,i)=>banned.push([k,h,rgb(h),i]));
    // the surface genuinely IS the thing its colour claims
    const TRUTHFUL={ 'coreScatter:GOLDORE':['gold'], 'terrain:GOLDORE':['gold'],
                     'terrain:FERTILE':['berry'] };
    const seenPx=(draw,w,h)=>{
      const c=document.createElement('canvas'); c.width=w; c.height=h;
      const g=c.getContext('2d'); draw(g);
      const d=g.getImageData(0,0,w,h).data, s=new Set();
      for(let i=0;i<d.length;i+=4) if(d[i+3]>200) s.add(hex(d[i],d[i+1],d[i+2]));
      return s;
    };
    const bad=[], ok=[];
    const check=(what,set)=>{
      const allow=TRUTHFUL[what]||[];
      // a colour that IS a member of a ramp this surface may wear is
      // legitimate, and how near it happens to sit to some OTHER ramp is then
      // beside the point — gold[2] is 26 from fire[2] because the palette's
      // two accent ramps neighbour each other, and a gold seam still has to
      // look like gold. The near test exists to catch a surface reaching for
      // a signal colour it has no right to, not to relitigate the palette.
      const owned = new Set();
      for (const ramp of allow) for (const h of AP[ramp]) owned.add(h);
      for(const h of set){ if (owned.has(h)) { ok.push(what+' '+h); continue; }
        const [r0,g0,b0]=rgb(h);
        for(const [ramp,bh,[br,bg,bb],idx] of banned){
          const d=Math.abs(r0-br)+Math.abs(g0-bg)+Math.abs(b0-bb);
          // the DARKEST step of every ramp is exempt from the near test: a
          // ramp's index 0 is its shadow, and every shadow in this palette is
          // the same dark earthy brown. What the eye reads is the bright end.
          const hit = d===0 || (idx>0 && d<=40);
          if(!hit) continue;
          (allow.includes(ramp) ? ok : bad).push(what+' '+h+' ~ '+ramp+'['+bh+'] d='+d);
        }
      }
    };
    for(const kind of [...R.DECAL_OPEN, ...R.DECAL_FOLIAGE, 'reed','damp'])
      check('decal:'+kind, seenPx(g=>{ let s=1;const rnd=()=>{s=(s*1103515245+12345)>>>0;return s/4294967296;};
        for(let k=0;k<24;k++) R.drawDecal(g,8,8,kind,2,rnd); },64,64));
    for(const t of [T.FERTILE,T.PEBBLES,T.GOLDORE]){
      const name=Object.keys(T).find(k=>T[k]===t);
      check('coreScatter:'+name, seenPx(g=>{
        const terr=new Array(CFG.W*CFG.H).fill(t);
        g.translate(-4*CFG.TILE,-4*CFG.TILE);
        for(let k=0;k<40;k++) R.coreScatter(g,4,4,terr,t);
      }, CFG.TILE, CFG.TILE));
    }
    for(const key in T){ const t=T[key];
      for(const set of [Sprites.terrain[t],(Sprites.terrainMed||{})[t],
                        (Sprites.terrainFull||{})[t],(Sprites.terrainRare||{})[t]]){
        if(!set) continue;
        for(const img of set) check('terrain:'+key, seenPx(g=>g.drawImage(img,0,0), img.width, img.height));
      }
    }
    const uniq=a=>[...new Set(a)];
    return { bad:uniq(bad), truthful:uniq(ok).length, reserved:R.DECAL_RESERVED };`));
  ck('noGroundSurfaceMakesAFalsePromise', v.bad.length === 0,
    v.bad.length ? v.bad.slice(0, 8).join('; ')
      : 'nothing in ' + v.reserved.join('/') + ' outside the ' + v.truthful
        + ' places the surface genuinely is that resource');
  await p.close();
}

/* ---- 8. THE TRACED SHORELINE -----------------------------------------
   A coastline drawn per-tile can only ever turn at 45 degrees, however
   pretty the band on each tile is. So the water is flooded into REGIONS,
   each region's boundary traced as a closed polygon, smoothed ABOVE tile
   scale (Chaikin) and then displaced BELOW it (noise) — and every band
   (shelf, foam, beach, shoal) is offset from that curve.

   The load-bearing rule is that this is a DRAWING OF the water, never a
   DEFINITION of it. Tile data is what passability, dock siting, dock
   orientation, fishing and naval movement read, and none of them may
   notice that the painted waterline no longer follows the grid. ---- */
const seaBoot = `Boot.force(); G.newGame('scenes1','moderate','xlarge');
  Screens._demo=false; Screens.show('playing'); S.paused=true;
  for (let i=0;i<S.map.explored.length;i++){S.map.explored[i]=1; if(S.map.seenTerrain)S.map.seenTerrain[i]=S.map.terrain[i];}
  R.rebuildTerrain();`;
{
  const p = await page();
  const v = await p.evaluate(new Function(seaBoot + `
    /* A STAIRCASE IS BEARINGS LOCKED TO MULTIPLES OF 45 DEGREES. Tile edges
       are axis-aligned by construction, so the untraced loops answer ~100%;
       an unbiased scatter of bearings would answer 8*12/360 = 27%. Some
       lock is HONEST — a coast that really does run east-west should read
       axis-aligned — so the bar is the distance from the raw control, not
       from 27. Measured on ~1-tile chords: shorter and it measures the
       noise, longer and it measures the bay. */
    const near45 = (a) => { const d=Math.abs(((a*180/Math.PI)%45+45)%45); return Math.min(d,45-d)<=6; };
    const scan = () => {
      let lock=0,n=0;
      for (const reg of R.waterRegions()) for (const loop of reg.loops) {
        const m=loop.length; if(m<40) continue;
        let per=0; for(let i=0;i<m;i++){const a=loop[i],c=loop[(i+1)%m];per+=Math.hypot(c[0]-a[0],c[1]-a[1]);}
        const step=Math.max(1,Math.round(m/per));
        for(let i=0;i<m;i+=step){const a=loop[i],c=loop[(i+step)%m];
          if(near45(Math.atan2(c[1]-a[1],c[0]-a[0]))) lock++; n++;}
      }
      return { pct:+(100*lock/n).toFixed(1), n };
    };
    const traced = scan();
    const sm=LAND.SHORE_SMOOTH, nz=LAND.SHORE_NOISE;
    LAND.SHORE_SMOOTH=0; LAND.SHORE_NOISE=0; R._shoreKey='';
    const raw = scan();
    LAND.SHORE_SMOOTH=sm; LAND.SHORE_NOISE=nz; R._shoreKey=''; R.waterRegions();
    return { traced, raw, regions:R.waterRegions().length };`));
  ck('theCoastIsTracedNotTiled', v.raw.pct > 90 && v.traced.pct < 60,
    v.traced.pct + '% of ' + v.traced.n + ' chords lock to a 45-degree step, against '
    + v.raw.pct + '% for the untraced tile loops');
  ck('andEveryBodyOfWaterGetsATracedOutline', v.regions >= 2, v.regions + ' regions traced');
  await p.close();
}
{
  /* THE TILE GRID STILL DECIDES EVERYTHING. Two halves: the tracer must not
     WRITE to any map array, and every rule that reads the map must answer
     the same with the drawn coast present as without it. */
  const p = await page();
  const v = await p.evaluate(new Function(seaBoot + `
    const sig = () => {
      const m=S.map, parts=[];
      for (const k of ['terrain','seenTerrain','explored','reclaimed','seenB'])
        if (m[k]) { let h=0x811c9dc5; for(let i=0;i<m[k].length;i++){h^=m[k][i];h=Math.imul(h,0x01000193);} parts.push(k+':'+(h>>>0)); }
      parts.push('fishBack:'+JSON.stringify(m.fishBack||{}));
      parts.push('bld:'+S.buildings.length+'/'+S.units.length);
      return parts.join('|');
    };
    // every water-adjacent answer the game actually asks, before and after
    const answers = () => {
      const out=[];
      for (let y=1;y<CFG.H-1;y++) for (let x=1;x<CFG.W-1;x++) {
        const t=S.map.terrain[MapGen.idx(x,y)];
        if (t!==T.WATER && t!==T.MOAT) continue;
        out.push(Bld.dockSiteOk(x,y,'P').code||'ok');
        out.push(Path.passable(x,y,'P')?1:0);
        out.push(Path.passable(x,y,'P',true)?1:0);
        out.push(Units.canFish?(Units.canFish(x,y)?1:0):0);
        out.push(MapGen.shallowWater(x,y)?1:0);
      }
      // and the ORIENTATION of a real dock, which is chosen from the shore
      const d=S.buildings.find(b=>b.key==='dock');
      out.push(d?Bld.dockShore(d):'none');
      return out.join(',');
    };
    const before = { sig: sig(), ans: answers() };
    R.waterRegions(); R.buildShoreLayer(); R.rebuildTerrain(); R.drawTileAt(4,4);
    const after = { sig: sig(), ans: answers() };
    // …and identical again with the drawn coast suppressed entirely
    const sm=LAND.SHORE_SMOOTH,nz=LAND.SHORE_NOISE,sa=LAND.SHELF_ALPHA,mx=LAND.SAND_MAX;
    LAND.SHELF_ALPHA=0; LAND.SAND_MAX=0; R._shoreKey=''; R.rebuildTerrain();
    const bare = { sig: sig(), ans: answers() };
    LAND.SHORE_SMOOTH=sm;LAND.SHORE_NOISE=nz;LAND.SHELF_ALPHA=sa;LAND.SAND_MAX=mx;
    R._shoreKey=''; R.rebuildTerrain();
    return { wrote: before.sig!==after.sig, moved: before.ans!==after.ans,
             movedBare: before.ans!==bare.ans, n: before.ans.length };`));
  ck('theTracerNeverWritesToTheMap', !v.wrote, 'map arrays unchanged across trace + bake');
  ck('andTheTileGridStillDecidesEverything', !v.moved && !v.movedBare,
    'dock siting, dock facing, land/naval passability, fishing and shallowness '
    + 'all identical with the drawn coast and without it (' + v.n + ' chars of answers)');
  await p.close();
}
{
  // regions are seeded land like everything else, and RE-TRACED ONLY when the
  // water itself moves — an ordinary edit must cost one blit, never a trace.
  const p = await page();
  const v = await p.evaluate(new Function(seaBoot + `
    const key = (rs) => rs.map(r=>r.id+':'+r.cells.length+':'+r.loops.map(l=>
      l.length+'@'+l[0][0].toFixed(3)+','+l[0][1].toFixed(3)).join(';')).join('|');
    const a = key(R.waterRegions());
    G.loadJSON(G.saveJSON());
    for (let i=0;i<S.map.explored.length;i++){S.map.explored[i]=1; if(S.map.seenTerrain)S.map.seenTerrain[i]=S.map.terrain[i];}
    R._shoreKey=''; const b2 = key(R.waterRegions());
    // an ordinary terrain edit (fell a stand) must not move the water key…
    const k0 = R.waterKey();
    let fx=-1,fy=-1;
    for(let y=3;y<CFG.H-3&&fx<0;y++)for(let x=3;x<CFG.W-3;x++)
      if(S.map.terrain[MapGen.idx(x,y)]===T.FOREST){fx=x;fy=y;break;}
    S.map.terrain[MapGen.idx(fx,fy)]=T.STUMPS; S.map.seenTerrain[MapGen.idx(fx,fy)]=T.STUMPS;
    const kFell = R.waterKey();
    // …but flooding one does
    S.map.terrain[MapGen.idx(fx,fy)]=T.MOAT; S.map.seenTerrain[MapGen.idx(fx,fy)]=T.MOAT;
    const kFlood = R.waterKey();
    return { stable: a===b2, fellSame: k0===kFell, floodDiff: k0!==kFlood };`));
  ck('theSameSeedTracesTheSameCoast', v.stable, 'region ids, cells and loops survive a save/load');
  ck('andOnlyWaterMovingReTracesIt', v.fellSame && v.floodDiff,
    'felling a stand leaves the water key alone; flooding a tile changes it');
  await p.close();
}

/* ---- 9. THE ROCK MASS IS A DRAWING, AND THE STREAM IS GONE -----------
   The stone field is scattered in WORLD space now (R.rockMass), not stamped
   per tile, so a boulder crosses tile borders freely and the deposit's
   outline wanders. None of that may reach the rules: a hill is exactly as
   passable, as buildable and as dockable as it was when it was three sprite
   sets.

   THE DECORATIVE STREAM WAS REMOVED, and this pins that it stays removed.
   It was measured at play zoom and only 10.8% of its pixels were bluer than
   they were green — mean (54,81,46) against real water's (39,88,118) — so it
   did not read as water at all; and every run on the reference seed sprang
   out of a rock field, because the source hunt scored high ground and high
   ground is where the crags are. The dilemma is structural rather than a
   tuning failure: subtle enough to be honest is an olive smear, and vivid
   enough to read as water is a lie about a tile nobody can fish, bridge or
   sail. This codebase already refuses to let the ground speak a resource's
   language when it is not that resource (noGroundSurfaceMakesAFalsePromise);
   a whole watercourse that is not water is the same fault, larger. ---- */
const wetBoot = `Boot.force(); G.newGame('verify7','moderate','xlarge');
  Screens._demo=false; Screens.show('playing'); S.paused=true;
  for (let i=0;i<S.map.explored.length;i++){S.map.explored[i]=1; if(S.map.seenTerrain)S.map.seenTerrain[i]=S.map.terrain[i];}
  R.rebuildTerrain();`;
{
  const p = await page();
  const v = await p.evaluate(new Function(wetBoot + `
    const W=CFG.W, H=CFG.H;
    // every tile a rock can reach: the deposits and two rings around them
    const on = new Set();
    for (let y=1;y<H-1;y++) for (let x=1;x<W-1;x++) {
      if (S.map.terrain[y*W+x] !== T.HILLS) continue;
      for (let oy=-2;oy<=2;oy++) for (let ox=-2;ox<=2;ox++) {
        const nx=x+ox, ny=y+oy;
        if (nx>0 && ny>0 && nx<W-1 && ny<H-1) on.add(ny*W+nx);
      }
    }
    const tiles = [...on].map(k => [k % W, (k / W) | 0]);
    const sig = () => {
      const m = S.map, parts = [];
      for (const k of ['terrain','seenTerrain','explored','reclaimed','seenB'])
        if (m[k]) { let h=0x811c9dc5; for(let i=0;i<m[k].length;i++){h^=m[k][i];h=Math.imul(h,0x01000193);} parts.push(k+':'+(h>>>0)); }
      return parts.join('|');
    };
    const answers = () => tiles.map(([x,y]) => [
      Path.passable(x,y,'P') ? 1 : 0,                    // land movement
      Path.passable(x,y,'P',true) ? 1 : 0,               // naval
      Path.passable(x,y,'A') ? 1 : 0,                    // …for the rival too
      Bld.dockSiteOk(x,y,'P').code || 'ok',              // dock siting
      Bld.tileFree ? (Bld.tileFree(x,y) ? 1 : 0) : 0,    // buildable ground
      Bld.canPlace('P','house',x,y,{noCost:1}).code || 'ok',
      Units.canFish ? (Units.canFish(x,y) ? 1 : 0) : 0,  // fishing
      MapGen.shallowWater(x,y) ? 1 : 0,
      Terraform && Terraform.bridgeable ? (Terraform.bridgeable(x,y) ? 1 : 0) : 0,
      Terraform && Terraform.diggable ? (Terraform.diggable(x,y) ? 1 : 0) : 0,
    ].join(',')).join(';');
    const before = { sig: sig(), ans: answers() };
    const rm = R.rockMass, rs = R.rockScree, os = R.oreSlabs, oa = R.oreStoneAt;
    R.rockMass = () => {}; R.rockScree = () => {}; R.oreSlabs = () => {}; R.oreStoneAt = () => null; R.rebuildTerrain();
    const off = { sig: sig(), ans: answers() };
    R.rockMass = rm; R.rockScree = rs; R.oreSlabs = os; R.oreStoneAt = oa; R.rebuildTerrain();
    // …and the stream is gone, machinery and tunables together
    const streamApi = ['streams','drawStreams','chaikinOpen','roughenOpen'].filter(k => typeof R[k] === 'function');
    const streamDials = Object.keys(LAND).filter(k => k.startsWith('STREAM'));
    return { tiles: tiles.length, wrote: before.sig !== off.sig, moved: before.ans !== off.ans,
             streamApi, streamDials };`));
  ck('theRockMassWritesToNoMapArray', !v.wrote, 'every map array identical');
  ck('andTheRockMassChangesNoRule', !v.moved,
    'land/naval/rival passability, dock siting, buildable ground, house placement, '
    + 'fishing, shallowness, bridgeability and diggability all identical over '
    + v.tiles + ' tiles with the stone drawn and with it off');
  ck('andTheDecorativeStreamIsGone', v.streamApi.length === 0 && v.streamDials.length === 0,
    v.streamApi.concat(v.streamDials).join(', ') || 'no stream drawing, no stream dials');
  await p.close();
}

/* ---- 9b. STONE READS AS STONE, AND ITS OUTLINE IS NOT THE TILE GRID ---
   The reported fault: rock fields read as pale rounded lumps of near-uniform
   value — bread rolls, not stone you would quarry — inside a region whose
   edge was a staircase of squares.

   Both halves are measured on the RENDERED MAP, and what counts as "rock" is
   established by DIFFING two bakes, one with R.rockMass stubbed out. That is
   (The deposit is drawn BY THE WOOD now — forestStampBand hands its stones
   to _stampForest so they y-sort in among the trees — with R.oreSlabs left
   as the fallback for a world with no tree catalog. R.oreStoneAt is the one
   entry point both go through, so THAT is what has to be stubbed; stubbing
   the drawer alone leaves the stones on the map and the diff measures
   nothing at all.)
   exact where a colour test is not: a deposit stands on the same painted
   grass floor as everything else, and half the map's other decoration is
   grey too. ---- */
{
  const p = await page();
  /* THE SHIPPED ART IS WHAT IS MEASURED. The ore is drawn from its authored
     pile art once that decodes (procedural stamps before), and the mountain
     rock this section compares it against is the drawn kit once THAT
     decodes (the extrusion before) — so without this wait the brightness
     check below read whichever mix won the load race: ore 117 on one run,
     121 on the next, same code. Wait for the art itself, bounded. */
  await p.waitForFunction(() => window.Assets && Assets.allArtReady && Assets.allArtReady()
    && Assets.mtnKitReady && Assets.mtnKitReady(), null, { timeout: 90000 });
  const v = await p.evaluate(new Function(wetBoot + `
    const W=CFG.W, H=CFG.H, TL=CFG.TILE, d=R.hillField();
    const px = W*TL;
    const g = R.terrainCache.getContext('2d');
    const on = g.getImageData(0,0,px,px).data;
    const rm = R.rockMass, rs = R.rockScree, os = R.oreSlabs, oa = R.oreStoneAt;
    R.rockMass=()=>{}; R.rockScree=()=>{}; R.oreSlabs=()=>{}; R.oreStoneAt=()=>null; R.rebuildTerrain();
    const off = R.terrainCache.getContext('2d').getImageData(0,0,px,px).data;
    R.rockMass=rm; R.rockScree=rs; R.oreSlabs=os; R.oreStoneAt=oa; R.rebuildTerrain();
    const isRock = (x,y) => { const i=(y*px+x)*4;
      return on[i]!==off[i] || on[i+1]!==off[i+1] || on[i+2]!==off[i+2]; };
    // 1. THE CORE IS SOLID — no bare ground left showing through its heart
    const cover = {};
    for (let ty=1;ty<H-1;ty++) for (let tx=1;tx<W-1;tx++) {
      const dep = d[ty*W+tx]; if (!dep) continue;
      let n=0; for (let j2=0;j2<TL;j2++) for (let i2=0;i2<TL;i2++) if (isRock(tx*TL+i2, ty*TL+j2)) n++;
      const k = Math.min(dep,3);
      (cover[k]=cover[k]||{n:0,cov:0}); cover[k].n++; cover[k].cov += n/(TL*TL);
    }
    for (const k in cover) cover[k].cov = +(cover[k].cov/cover[k].n).toFixed(3);
    // 2. THE OUTLINE IS NOT THE GRID. Walk the left silhouette of the biggest
    //    deposit row by row: a tile-quantized edge holds the same x for a
    //    whole tile at a time, so the longest constant run gives it away.
    let bx=0, by=0, best=-1;
    for (let y=5;y<H-5;y++) for (let x=5;x<W-5;x++) {
      let c=0; for (let oy=-3;oy<=3;oy++) for (let ox=-3;ox<=3;ox++) if (S.map.terrain[(y+oy)*W+x+ox]===T.HILLS) c++;
      if (c>best){best=c;bx=x;by=y;}
    }
    const edge = [];
    for (let r=(by-4)*TL; r<(by+4)*TL; r++) {
      for (let c=(bx-6)*TL; c<(bx+6)*TL; c++)
        if (isRock(c,r)) { edge.push(c); break; }
    }
    let run=1, longest=1;
    for (let i=1;i<edge.length;i++) { if (edge[i]===edge[i-1]) { run++; if (run>longest) longest=run; } else run=1; }
    // 3. FIVE SILHOUETTES, THREE RAMPS, and real value contrast in the mass
    const kinds = Sprites.ROCK_KINDS, pals = Sprites.STONE_PALS;
    const lum = (r,gg,bb) => 0.299*r + 0.587*gg + 0.114*bb;
    let lo=999, hi=-1, n=0, sum=0, warm=0;
    // sparse stone is measured across the deposit's HEART — the same 7x7 the
    // outline walk uses — not on its one centre tile, which at a stone per
    // five-odd tiles is as often bare as not and read back as NaN
    for (let y=(by-3)*TL; y<(by+4)*TL; y++) for (let x=(bx-3)*TL; x<(bx+4)*TL; x++) {
      if (!isRock(x,y)) continue;
      const i=(y*px+x)*4, l=lum(on[i],on[i+1],on[i+2]);
      if (l<lo) lo=l; if (l>hi) hi=l; sum+=l; n++; warm += on[i] - on[i+2];
    }
    const mask = (k) => {
      const st = Sprites.rockStamp(k, 10, 0, 1);
      const c2 = document.createElement('canvas'); c2.width=st.width; c2.height=st.height;
      const g2 = c2.getContext('2d'); g2.drawImage(st,0,0);
      const dd = g2.getImageData(0,0,st.width,st.height).data;
      const m=[]; for (let i=3;i<dd.length;i+=4) m.push(dd[i]>128?1:0);
      return m;
    };
    const ms=[]; for (let k=0;k<kinds;k++) ms.push(mask(k));
    let closest=1, pair='';
    for (let a=0;a<kinds;a++) for (let b2=a+1;b2<kinds;b2++) {
      let uni=0, diff=0;
      for (let i=0;i<Math.min(ms[a].length,ms[b2].length);i++) {
        if (ms[a][i]||ms[b2][i]) uni++;
        if (ms[a][i]!==ms[b2][i]) diff++;
      }
      const f = uni ? diff/uni : 0; if (f<closest){closest=f; pair=a+'/'+b2;}
    }
    // …and the MOUNTAIN rock, for the brightness comparison ore must win
    R.mtnStrips();                              // the layer builds lazily now
    let mMean = null, mWarm = 0;
    /* THE ROCK THE PLAYER ACTUALLY SEES, over every mountain on the map.
       This used to prefer the procedural extrusion's composite and fall back
       to whichever drawn region came first — and since the extrusion is no
       longer drawn beside the kit (tests/mountain.mjs), the reference is the
       drawn kit's rock, averaged over all of it rather than one region. */
    if (R._mtnArt && R._mtnArt.length) {
      let ms = 0, mn = 0;
      for (const a of R._mtnArt) {
        const dd2 = a.c.getContext('2d').getImageData(0, 0, a.c.width, a.c.height).data;
        for (let i = 0; i < dd2.length; i += 8) {
          if (dd2[i + 3] < 250) continue;
          ms += lum(dd2[i], dd2[i + 1], dd2[i + 2]); mn++; mWarm += dd2[i] - dd2[i + 2];
        }
      }
      if (mn) { mMean = ms / mn; mWarm /= mn; }
    }
    return { cover, longest, kinds, pals, pair, closest:+closest.toFixed(3),
             range:+(hi-lo).toFixed(1), mean:+(sum/n).toFixed(1),
             mMean: mMean == null ? null : +mMean.toFixed(1), at:[bx,by],
             warm: +(warm/Math.max(1,n)).toFixed(1), mWarm: +mWarm.toFixed(1),
             slabMode: !!(Assets._muted && (Assets._muted('stone-l') || []).length) };`));
  const core = v.cover['3'] || v.cover['2'];
  /* SCATTERED STONE, NOT A PAVED SHEET. The boulder field packs its heart to
     a solid heap (>= 96%). The DRAWN deposit does the opposite, on the
     referee's ruling: one stone to a tile at most, never two overlapping,
     sprinkled rather than laid. What is pinned is that a deposit shows stone
     at all and that it never closes into a sheet — the look that was
     rejected twice. */
  ck('aDepositIsScatteredStoneNotAPavedSheet',
    // sparse stone is measured across the DEPOSIT, not on one sampled tile:
    // at one stone per five-odd tiles the sampled core is as often bare as not
    (function () {
      const cs = [1, 2, 3].map(k => v.cover[k] && v.cover[k].cov).filter(c => c != null);
      if (!cs.length) return false;
      return v.slabMode ? (Math.max.apply(null, cs) > 0.02 && Math.max.apply(null, cs) < 0.80)
        : (core && core.cov >= 0.96);
    })(),
    'depth 1/2/3 tiles are ' + [1,2,3].map(k => v.cover[k] ? Math.round(v.cover[k].cov*100)+'%' : '-').join(' / ')
    + (v.slabMode ? ' stone — scattered, never paved (slab mode)' : ' stone — packed at the core, thinning at the fringe'));
  ck('andItsOutlineIsNotTheTileGrid', v.longest < 12,
    "the longest straight run down the deposit's silhouette is " + v.longest
    + 'px, against the 32px a tile-quantized edge gives');
  ck('andRockIsBuiltOfFiveFormsInThreeStones', v.kinds >= 5 && v.pals >= 3 && v.closest > 0.25,
    v.kinds + ' silhouettes (closest pair ' + v.pair + ' differs over ' + Math.round(v.closest*100)
    + '% of the union of their masks), ' + v.pals + ' stone ramps');
  /* Part B flipped this check's premise ON PURPOSE: the deposit is no longer
     "stone that reads as stone" — that language (angular, near-black
     crevices) moved to the MOUNTAINS, and ore now reads as TREASURE: round,
     bright, clean-outlined. So the bar is brightness and form, not a dark
     crevice: the deposit must sit clearly LIGHTER than the mountain rock
     (that contrast is what says "resource, not wall" at a glance) and still
     span real values from outline to highlight.
     THE MARGIN IS 15, NOT 25 (operator's call, day-94 mountain pass). The
     25 was set against the procedural extrusion's rock (~88) and against
     whichever ore art had decoded by the time the page measured — this
     check never waited for art, and the procedural ore stand-in reads 121
     where the SHIPPED ore reads 115. Measured honestly (the wait above),
     the shipped ore sat 21 over the drawn kit's rock (94) before the fill
     pass and 16 over it after (99): the 25 was already red for what ships
     and passed only by the race. The operator chose to re-baseline against
     the rock the player actually sees rather than repaint the ore — at a
     glance ore is told from mountain mainly by FORM (round boulders and a
     quarried facet against sharp dark crags), with brightness a supporting
     cue, and 15 keeps that cue from quietly disappearing. */
  /* BUILD 278 (the design port, which the operator called "very strong"):
     the ore was redrawn as cool slate-and-quartz stones and the mountain
     kit in warm sandstone, so the deposit is now told from the rock by its
     COLOUR as well as its form, at about the rock's own brightness (105 to
     its 108). Either cue holds the check: lighter by 15 as before, or no
     darker than the rock less 10 and colder by 25 or more (red less blue,
     averaged: the ore reads blue-grey, the range tan). */
  const oreCold = v.mMean != null && v.mean >= v.mMean - 10 && v.mWarm - v.warm >= 25;
  ck('andOreOutshinesTheMountainRock',
    v.range >= 70 && ((v.mean >= 115 && (v.mMean == null || v.mean > v.mMean + 15)) || oreCold),
    'ore core mean ' + v.mean + ' (span ' + v.range + ', warmth ' + v.warm + ') against mountain rock mean ' + v.mMean + ' (warmth ' + v.mWarm + ')');
  await p.close();
}

/* ---- 9c. EVERY DEPOSIT TILE SHOWS ITS OWN STONE ---------------------
   The report, twice: a villager "quarrying stone" on bare meadow — the
   second time with a photograph, "it's not clear that it's chopping
   stone… it should be right on the stone tile like all of the other
   villagers".

   The first fix made the contest run among deposit tiles in rounds
   (R._oreCarries) and held the sprinkle ruling and the readability rule
   apart with "no deposit tile further than a TILE from a stone". That
   bound cannot do the job. An order is given on ONE tile, the miner
   stands at ITS edge, and a stone on the tile next door is a stone the
   miner is not touching — and the bound is structurally incapable of
   more, since an independent set in the 8-neighbour grid tops out near a
   quarter of the tiles. Measured on five real worlds before this change:
   41-60% of deposit tiles carried a stone, so about half of every quarry
   order put a villager in grass.

   So coverage is TOTAL and the two rulings are held apart by SIZE: a peak
   carries the authored pile, every tile between the peaks carries two or
   three loose boulders at about a third the mass. What is pinned here is
   all three halves — every deposit tile carries something, no two PILES
   touch (the sprinkle ruling, alive and now measured where it applies),
   and the loose stone is genuinely the lesser of the two. Measured
   through R.oreStoneAt, the one entry point the wood and the fallback
   drawer both go through, after the stone catalog has landed — with no
   catalog every deposit is invisible, and that is a failure here, not a
   pass. ---- */
{
  const p = await page();
  await p.evaluate(new Function(boot));
  await p.waitForFunction(() => window.Assets && Assets.slabStage && (Assets.slabStage(0) || []).length > 0, null, { timeout: 30000 }).catch(() => {});
  const v = await p.evaluate(() => {
    const W = CFG.W, H = CFG.H, t = S.map.terrain;
    const pile = new Uint8Array(W * H);
    /* MASS and the INK BOX, both read off the drawable's own alpha. The
       canvas is not the measure of either: a loose stamp is a full tile
       wide with its boulders inset, so a canvas-edge test would call a
       stone that is comfortably inside its tile an overhang. */
    const inkOf = (c) => {
      const g2 = document.createElement('canvas'); g2.width = c.width; g2.height = c.height;
      const cx = g2.getContext('2d'); cx.drawImage(c, 0, 0);
      const d = cx.getImageData(0, 0, c.width, c.height).data;
      let n = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      for (let yy = 0; yy < c.height; yy++) for (let xx = 0; xx < c.width; xx++) {
        if (d[(yy * c.width + xx) * 4 + 3] <= 40) continue;
        n++; if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
      }
      return { n, x0, x1, y0, y1 };
    };
    let dep = 0, bare = 0, piles = 0, loose = 0, pileMass = 0, looseMass = 0, outside = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (t[y * W + x] !== T.HILLS) continue; dep++;
      const st = R.oreStoneAt(x, y, t);
      if (!st) { bare++; continue; }
      const ink = inkOf(st.stone);
      if (st.pile) { pile[y * W + x] = 1; piles++; pileMass += ink.n; }
      else { loose++; looseMass += ink.n; }
      /* …and every stone's INK stays on the tile it belongs to, give or take
         the couple of pixels of jitter oreStoneAt documents for the pile. */
      const TL = CFG.TILE, SL = 2;
      const l = st.wx - (st.stone.width >> 1) + ink.x0, r = st.wx - (st.stone.width >> 1) + ink.x1;
      const tp = st.wy - st.stone.height + ink.y0, bt = st.wy - st.stone.height + ink.y1;
      if (l < x * TL - SL || r > (x + 1) * TL - 1 + SL
        || tp < y * TL - SL || bt > (y + 1) * TL - 1 + SL) outside++;
    }
    let touch = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!pile[y * W + x]) continue;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const x2 = x + ox, y2 = y + oy;
        if (x2 >= 0 && y2 >= 0 && x2 < W && y2 < H && pile[y2 * W + x2]) touch++;
      }
    }
    return { dep, bare, piles, loose, touch: touch / 2, outside, rounds: R.ORE_ROUNDS,
             pileAvg: piles ? Math.round(pileMass / piles) : 0,
             looseAvg: loose ? Math.round(looseMass / loose) : 0 };
  });
  const say = v.dep + ' deposit tiles: ' + v.piles + ' piles + ' + v.loose + ' loose, ' + v.bare
    + ' bare, ' + v.touch + ' touching pile pairs, ' + v.outside + ' stones off their own tile '
    + '(mass: pile ' + v.pileAvg + 'px, loose ' + v.looseAvg + 'px, ' + v.rounds + ' rounds)';
  ck('everyDepositTileShowsItsOwnStone', v.dep > 0 && v.bare === 0 && v.piles > 0 && v.loose > 0, say);
  ck('andNoTwoPilesTouch', v.dep > 0 && v.touch === 0, say);
  ck('andTheLooseStoneIsTheLesserOfTheTwo',
    v.looseAvg > 0 && v.looseAvg < v.pileAvg * 0.6 && v.outside === 0, say);
  await p.close();
}

/* ---- 9d. THE SMALL STONES ARE THE PILES' OWN STONE --------------------
   Build 189 — the operator, with a phone shot of a deposit: the small ones
   "stand out and look poorer / lower quality relative to the other ore…
   Increase the pixel counts… make sure the coloring and the outlines are
   balanced". The loose stone between the piles was procedural: two lumps
   four or five pixels across in the warm ore ramp with no real rim, and
   the chips round the deposit tan specks of the same ramp — a second,
   poorer stone beside the drawn grey granite. The loose stone is now a
   drawn kit of its own ('stone-s'), made the way the piles were (drawn at
   twice the size, brought down by averaging, every colour onto the piles'
   palette, the darkest of the rim onto their ink). Pinned here, each half
   by measurement, never by eye:
     - every loose tile wears a piece of that kit (the stand-in only while
       it has not landed), with about twice the old stamp's pixels;
     - every pixel of the kit is a colour of the piles;
     - its rim is as dark, for its size, as theirs: the share of rim pixels
       that are near-black within 0.15 of the piles' own (the old stamps
       had none, a stone drawn small and outlined in black has nine in ten);
     - no two touching loose tiles wear the same rock;
     - the chips round a deposit are drawn in the piles' ramp alone. ---- */
{
  const p = await page();
  await p.evaluate(new Function(boot));
  await p.waitForFunction(() => window.Assets && Assets.slabStage && (Assets.slabStage(0) || []).length > 0
    && (Assets.slabStage(0, 'stone-s') || []).length >= 12, null, { timeout: 30000 }).catch(() => {});
  const v = await p.evaluate(() => {
    const W = CFG.W, H = CFG.H, TL = CFG.TILE, t = S.map.terrain;
    const kit = Assets._muted('stone-s') || [], piles = Assets._muted('stone-l') || [];
    const read = (c) => {
      const g2 = document.createElement('canvas'); g2.width = c.width; g2.height = c.height;
      const cx = g2.getContext('2d'); cx.drawImage(c, 0, 0);
      return cx.getImageData(0, 0, c.width, c.height).data;
    };
    const hex = (d, o) => '#' + [d[o], d[o + 1], d[o + 2]].map(n => n.toString(16).padStart(2, '0')).join('');
    const lum = (d, o) => 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
    // the rim: an opaque pixel with a clear 4-neighbour; dark: under luminance 30
    const rim = (c) => {
      const d = read(c), w = c.width, h = c.height;
      const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] >= 128;
      let n = 0, dark = 0, ink = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!op(x, y)) continue; ink++;
        if (op(x - 1, y) && op(x + 1, y) && op(x, y - 1) && op(x, y + 1)) continue;
        n++; if (lum(d, (y * w + x) * 4) < 30) dark++;
      }
      return { n, dark, ink };
    };
    const pal = new Set();
    for (const c of piles) { const d = read(c); for (let o = 0; o < d.length; o += 4) if (d[o + 3] >= 128) pal.add(hex(d, o)); }
    let pr = 0, pd = 0, pi = 0, kr = 0, kd = 0, ki = 0, offPal = 0;
    for (const c of piles) { const r = rim(c); pr += r.n; pd += r.dark; pi += r.ink; }
    for (const c of kit) {
      const r = rim(c); kr += r.n; kd += r.dark; ki += r.ink;
      const d = read(c); for (let o = 0; o < d.length; o += 4) if (d[o + 3] >= 128 && !pal.has(hex(d, o))) offPal++;
    }
    // the deposit's own tiles: which rock each loose tile wears
    const piece = new Int16Array(W * H).fill(-1);
    let loose = 0, fromKit = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (t[y * W + x] !== T.HILLS) continue;
      const st = R.oreStoneAt(x, y, t);
      if (!st || st.pile) continue;
      loose++;
      const i = kit.indexOf(st.stone);
      if (i >= 0) { fromKit++; piece[y * W + x] = i >> 1; }
    }
    let pairs = 0, twins = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = piece[y * W + x]; if (a < 0) continue;
      for (const [ox, oy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const x2 = x + ox, y2 = y + oy;
        if (x2 < 0 || y2 < 0 || x2 >= W || y2 >= H) continue;
        const b2 = piece[y2 * W + x2]; if (b2 < 0) continue;
        pairs++; if (a === b2) twins++;
      }
    }
    // the chips round a deposit, each scree tile drawn alone onto clear ground
    const ramp = new Set(R.SCREE_RAMP.map(s => s.toLowerCase()));
    const sc = document.createElement('canvas'); sc.width = TL; sc.height = TL;
    const g = sc.getContext('2d');
    let screeTiles = 0, screePx = 0, screeOff = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (t[y * W + x] === T.HILLS) continue;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, TL, TL);
      g.setTransform(1, 0, 0, 1, -x * TL, -y * TL);
      R.rockScree(g, x, y, t);
      g.setTransform(1, 0, 0, 1, 0, 0);
      const d = g.getImageData(0, 0, TL, TL).data;
      let any = 0;
      for (let o = 0; o < d.length; o += 4) if (d[o + 3]) { any = 1; screePx++; if (!ramp.has(hex(d, o))) screeOff++; }
      screeTiles += any;
    }
    const rampInPiles = R.SCREE_RAMP.every(s => pal.has(s.toLowerCase()));
    return { kit: kit.length, loose, fromKit, pileDark: pd / pr, kitDark: kd / (kr || 1),
      kitInk: ki / (kit.length || 1), pileInk: pi / (piles.length || 1), offPal,
      pairs, twins, screeTiles, screePx, screeOff, rampInPiles };
  });
  const f2 = (n) => Math.round(n * 100) / 100;
  ck('theSmallStonesAreDrawnFromTheirOwnKit',
    v.kit >= 12 && v.loose > 0 && v.fromKit === v.loose && v.kitInk >= 180,
    v.kit + ' kit stamps; ' + v.fromKit + ' of ' + v.loose + ' loose tiles wear one; ' + Math.round(v.kitInk) + 'px each (the procedural stamp ~125)');
  ck('inThePilesOwnColours', v.kit > 0 && v.offPal === 0, v.offPal + ' kit pixels in a colour the piles do not wear');
  ck('withARimAsDarkForItsSizeAsTheirs', v.kit > 0 && Math.abs(v.kitDark - v.pileDark) <= 0.15,
    'near-black share of the rim: kit ' + f2(v.kitDark) + ', piles ' + f2(v.pileDark));
  ck('noTwoTouchingLooseTilesWearOneRock', v.pairs > 0 && v.twins === 0,
    v.twins + ' of ' + v.pairs + ' touching pairs of loose tiles share a rock');
  ck('andTheChipsRoundADepositAreItsStone', v.screeTiles > 0 && v.screeOff === 0 && v.rampInPiles,
    v.screePx + 'px of chips on ' + v.screeTiles + ' tiles, ' + v.screeOff + ' off the piles\' ramp; ramp in the piles: ' + v.rampInPiles);
  await p.close();
}

/* ---- 10. HILLS ARE STILL ORDINARY GROUND -----------------------------
   The elevation hints are a DRAWING. A hill must stay exactly as passable
   and as buildable as it was before anything was shaded on it. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(wetBoot + `
    const W=CFG.W, tiles=[];
    for (let y=1;y<CFG.H-1;y++) for (let x=1;x<CFG.W-1;x++)
      if (S.map.terrain[y*W+x] === T.HILLS) tiles.push([x,y]);
    const answers = () => tiles.map(([x,y]) => [
      Path.passable(x,y,'P')?1:0, Path.passable(x,y,'A')?1:0,
      Bld.tileFree ? (Bld.tileFree(x,y)?1:0) : 0,
      Bld.canPlace('P','house',x,y,{noCost:1}).code || 'ok',
    ].join(',')).join(';');
    const before = answers();
    const rel = R.hillRelief, sh = R.hillShadow;
    R.hillRelief=()=>{}; R.hillShadow=()=>{}; R.rebuildTerrain();
    const after = answers();
    R.hillRelief=rel; R.hillShadow=sh; R.rebuildTerrain();
    // …and the shading must actually be doing something
    const d = R.hillHeight();
    let deep=0; for (const [x,y] of tiles) if (d[y*W+x] > 1) deep++;
    return { n: tiles.length, same: before === after, deep, max: R._hillMax };`));
  ck('hillsAreStillOrdinaryGround', v.same,
    v.n + ' hill tiles: passability and buildability identical with the relief and without');
  ck('andTheHillFieldIsRealDepth', v.max >= 2 && v.deep > 0,
    'depth field runs to ' + v.max + ', ' + v.deep + ' tiles more than one deep');
  await p.close();
}

/* ---- 10b. A DEPOSIT LIES ON THE MEADOW (operator ruling, audit ORE-01..04)
   Three passes made every ore deposit read as stones on a raised bed: the
   blocked cue laid a dark tile-stepped slab under the stones, hillRelief a
   pale rim across the deposit's north edge, and hillShadow a hard dark band
   on the meadow to its south. All three date from when HILLS meant raised
   ground; HILLS is the ore deposit now, and the stones are the cue. Measured
   as a DIFF on the baked map: the same world baked with its deposits and
   with those tiles turned to grass, counting GROUND pixels (green-dominant,
   so the stones and their scree drop out) the deposit darkened by 6+
   luminance. Before the ruling, on three worlds: 14-24% of the ground under
   the deposits and 1.2-1.7% of the ring round them; after, 2.5-5.9% (the
   stones' own one-row contact) and 0.1-0.3%. The blocked cue moved to the
   MOUNTAIN branch, where kit rock that leaves a tile bare used to show plain
   meadow on ground nobody can walk onto (audit MTN-03): pinned here as every
   mountain tile shaded and no deposit tile shaded. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const W = CFG.W, H = CFG.H, TL = CFG.TILE, terr = S.map.terrain;
    while (R.tickBake && R.tickBake(1e9)) {}
    const hills = []; for (let i = 0; i < W * H; i++) if (terr[i] === T.HILLS) hills.push(i);
    const isH = new Set(hills), ring = new Set();
    for (const i of hills) { const x = i % W, y = (i / W) | 0;
      for (let oy = -1; oy <= 2; oy++) for (let ox = -1; ox <= 1; ox++) { const j = (y + oy) * W + x + ox; if (!isH.has(j) && terr[j] === T.GRASS) ring.add(j); } }
    const grab = () => R.terrainCache.getContext('2d').getImageData(0, 0, W * TL, H * TL).data;
    // which tiles take the blocked cue, counted on the real bake
    const bs = R.blockShade, shaded = { m: 0, h: 0 };
    R.blockShade = function (g, x, y, tr) { const t = tr[y * W + x]; if (t === T.MOUNTAIN) shaded.m++; if (t === T.HILLS) shaded.h++; return bs.apply(this, arguments); };
    R.rebuildTerrain(); while (R.tickBake && R.tickBake(1e9)) {}
    R.blockShade = bs;
    let mtn = 0; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if ((S.map.seenTerrain || terr)[y * W + x] === T.MOUNTAIN) mtn++;
    const withD = grab();
    const save = hills.map(i => terr[i]);
    for (const i of hills) { terr[i] = T.GRASS; if (S.map.seenTerrain) S.map.seenTerrain[i] = T.GRASS; }
    R.rebuildTerrain(); while (R.tickBake && R.tickBake(1e9)) {}
    const noD = grab();
    hills.forEach((i, k) => { terr[i] = save[k]; if (S.map.seenTerrain) S.map.seenTerrain[i] = save[k]; });
    R.rebuildTerrain(); while (R.tickBake && R.tickBake(1e9)) {}
    const count = (tiles) => { let dark = 0, n = 0;
      for (const i of tiles) { const tx = i % W, ty = (i / W) | 0;
        for (let py = 0; py < TL; py++) for (let px = 0; px < TL; px++) {
          const o = ((ty * TL + py) * W * TL + tx * TL + px) * 4;
          const r = withD[o], g = withD[o + 1], b = withD[o + 2];
          if (!(g > r && g > b)) continue;
          n++;
          if ((noD[o] + noD[o + 1] + noD[o + 2]) / 3 - (r + g + b) / 3 >= 6) dark++;
        } }
      return dark / Math.max(1, n); };
    return { deposits: hills.length, under: count(hills), ring: count(ring), shaded, mtn };`));
  const pc = (x) => (100 * x).toFixed(1) + '%';
  /* (build 278: the design port's stones throw a contact shadow each and shed a few dark pebbles round the
     deposit, 7.4-8.1% of the ground under it and 0.9% of the ring on this world between runs; the plinth this
     check was written against read 14-24% and 1.2-1.7%) */
  ck('aDepositLiesOnTheMeadow', v.deposits > 10 && v.under < 0.10 && v.ring < 0.011,
    v.deposits + ' deposit tiles: ' + pc(v.under) + ' of the ground under them and ' + pc(v.ring) +
    ' of the ring round them darkened by the deposit (before the ruling 14-24% and 1.2-1.7%)');
  ck('theBlockedCueRunsUnderMountainsNotOre', v.mtn > 5 && v.shaded.m === v.mtn && v.shaded.h === 0,
    v.shaded.m + ' of ' + v.mtn + ' mountain tiles take the cue, ' + v.shaded.h + ' deposit tiles do');
  await p.close();
}

/* ---- 11. LEGIBILITY: BLOCKED GROUND MUST ANNOUNCE ITSELF --------------
   The governing rule of the readability pass: a player must be able to tell
   passable ground from impassable resource terrain instantly, without
   looking closely. That is a GAMEPLAY property, not a taste one, so it is
   measured rather than eyeballed — coverage of the tile by the resource, and
   how far the tile's pixels sit from bare decorated grass. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(wetBoot + `
    const TL = 32;
    const lum = (r,g2,b) => 0.299*r + 0.587*g2 + 0.114*b;
    /* MEASURED ON THE RENDERED MAP, and COVERAGE IS A DIFF. The rock mass has
       no tile sprite any more — R.rockMass scatters stamps in world space —
       so asking Sprites.terrainFull[T.HILLS] would measure something the
       player never sees. And a colour test cannot stand in for the sprite's
       old alpha: a wood's canopy is as green as the grass it stands on, so
       "not grass-coloured" scores a dense forest at zero.

       So the map is baked twice, once with every resource's own drawing
       suppressed, and a pixel counts as occupied when the two differ. That is
       exact for all three, and it reads the same bake the player is looking
       at — blocked-ground shade and all. */
    const W = CFG.W, H = CFG.H, px = W*TL;
    /* AND THE PATCHES ARE PLANTED, not hunted for. The reference map has 24
       forest tiles on it and not one 3x3 block of them, so "find a core tile
       of this terrain" quietly measured nothing — which is exactly how the
       old sprite-sheet version of this check hid the fact that it was never
       looking at the map at all. A 5x5 patch of each kind is laid on open
       grass and the map baked around it, which is the real pipeline and is
       the same on every seed. */
    const spots = [];
    for (let y=6;y<H-7;y++) { if (spots.length>=3) break;
      for (let x=6;x<W-7;x++) {
        if (spots.length>=3) break;
        if (spots.some(s2 => Math.abs(s2[0]-x) < 10 && Math.abs(s2[1]-y) < 10)) continue;
        let clear = true;
        for (let oy=-3;oy<=3&&clear;oy++) for (let ox=-3;ox<=3;ox++)
          if (S.map.terrain[(y+oy)*W+x+ox] !== T.GRASS || (Bld.at && Bld.at(x+ox,y+oy))) { clear = false; break; }
        if (clear) spots.push([x,y]);
      }
    }
    if (spots.length < 3) return { tooCrowded: spots.length };
    const kindAt = {};
    ['FOREST','HILLS','FERTILE'].forEach((n2,i) => {
      const [x,y] = spots[i]; kindAt[n2] = [x,y];
      for (let oy=-2;oy<=2;oy++) for (let ox=-2;ox<=2;ox++) {
        S.map.terrain[(y+oy)*W+x+ox] = T[n2];
        if (S.map.seenTerrain) S.map.seenTerrain[(y+oy)*W+x+ox] = T[n2];
      }
    });
    R.rebuildTerrain();
    const on = R.terrainCache.getContext('2d').getImageData(0,0,px,px).data;
    const blank = (() => { const c=document.createElement('canvas'); c.width=c.height=TL; return [c]; })();
    const keep = {}, rm = R.rockMass, rs = R.rockScree, os = R.oreSlabs, oa = R.oreStoneAt;
    for (const t of [T.FOREST, T.FERTILE]) {
      keep[t] = [Sprites.terrain[t], Sprites.terrainMed[t], Sprites.terrainFull[t], Sprites.terrainRare[t]];
      Sprites.terrain[t] = Sprites.terrainMed[t] = Sprites.terrainFull[t] = Sprites.terrainRare[t] = blank;
    }
    // …and the world-space stamps go dark the same way: with a catalog
    // installed the trees come from forestStampBand, not the tile sets
    const fsb = R.forestStampBand, fsn = R.forestStampsNear;
    R.forestStampBand = () => {}; R.forestStampsNear = () => {};
    R.rockMass=()=>{}; R.rockScree=()=>{}; R.oreSlabs=()=>{}; R.oreStoneAt=()=>null; R.rebuildTerrain();
    const off = R.terrainCache.getContext('2d').getImageData(0,0,px,px).data;
    for (const t of [T.FOREST, T.FERTILE]) {
      [Sprites.terrain[t], Sprites.terrainMed[t], Sprites.terrainFull[t], Sprites.terrainRare[t]] = keep[t];
    }
    R.rockMass=rm; R.rockScree=rs; R.oreSlabs=os; R.oreStoneAt=oa;
    R.forestStampBand = fsb; R.forestStampsNear = fsn;
    const sample = (n2) => {
      const at = kindAt[n2];
      if (!at) return { cov: 0, farPct: 0, meanDelta: 0, missing: 1 };
      const base = lum(...['1','3','5'].map(k=>parseInt(ART.PALETTE.grass[2].slice(+k,+k+2),16)));
      let cov = 0, far = 0, sum = 0;
      for (let j=0;j<TL;j++) for (let i2=0;i2<TL;i2++) {
        const k = ((at[1]*TL+j)*px + at[0]*TL+i2)*4;
        if (on[k]!==off[k] || on[k+1]!==off[k+1] || on[k+2]!==off[k+2]) cov++;
        const dl = Math.abs(lum(on[k],on[k+1],on[k+2]) - base);
        sum += dl; if (dl > 18) far++;
      }
      return { cov: cov/(TL*TL), farPct: far/(TL*TL), meanDelta: sum/(TL*TL) };
    };
    // a DECORATED open-grass tile, the thing blocked ground must out-shout
    const meadow = (() => {
      const c = document.createElement('canvas'); c.width = c.height = TL;
      const g = c.getContext('2d');
      g.fillStyle = ART.PALETTE.grass[2]; g.fillRect(0,0,TL,TL);
      /* a REALISTIC tile, not a stress test: the live scatter never puts more
         than LAND.DECAL_MAX decals on one tile, and packing two dozen in
         measures a density the player never sees. */
      let s2 = 99; const rnd = () => { s2=(s2*1103515245+12345)>>>0; return s2/4294967296; };
      const kinds = [...R.DECAL_OPEN];
      for (let i=0;i<LAND.DECAL_MAX;i++)
        R.drawDecal(g, 3 + rnd()*24, 3 + rnd()*24, kinds[(rnd()*kinds.length)|0], 2, rnd);
      const d = g.getImageData(0,0,TL,TL).data;
      const base = lum(...['1','3','5'].map(k=>parseInt(ART.PALETTE.grass[2].slice(+k,+k+2),16)));
      let far = 0, sum = 0;
      for (let i=0;i<d.length;i+=4){ const dl = Math.abs(lum(d[i],d[i+1],d[i+2]) - base);
        sum += dl; if (dl > 18) far++; }
      return { farPct: far/(TL*TL), meanDelta: sum/(TL*TL) };
    })();
    /* A DEPOSIT IS EXEMPT (the referee's ruling). This rule exists so that
       ground which blocks cannot read as walkable meadow, and a wood and a
       crop are walls of timber and stalk that genuinely fill their tile. A
       stone deposit is scattered rock with grass between — the referee chose
       that picture over a paved sheet, having rejected the sheet twice and
       every ground fill tried under it. It is the one blocked terrain the
       floor does not hold, and it is named here rather than quietly dropped
       so the exemption is a decision on the record and not an oversight. */
    const names = ['FOREST','FERTILE'];
    const blocked = names.map(n => Object.assign({ n }, sample(n)));
    // …and the cue itself must be DERIVED from the movement rule, not a list
    const cue = [];
    for (const key in T) {
      const t = T[key];
      const c = document.createElement('canvas'); c.width = c.height = TL;
      const g = c.getContext('2d');
      const terr = new Array(CFG.W*CFG.H).fill(t);
      g.translate(-5*TL, -5*TL);
      R.blockShade(g, 5, 5, terr);
      // getImageData ignores the transform — read where the PIXELS are
      const d = g.getImageData(0,0,TL,TL).data;
      let n2 = 0; for (let i=3;i<d.length;i+=4) if (d[i] > 0) n2++;
      cue.push({ key, shaded: n2 > 0, blocks: Path.blocksLand(t) });
    }
    return { blocked, meadow, cueMismatch: cue.filter(c2 => c2.shaded !== c2.blocks).map(c2=>c2.key) };`));
  const worst = v.blocked.reduce((a, b2) => a.cov < b2.cov ? a : b2);
  ck('impassableGroundIsVisiblyOccupied', worst.cov >= 0.80,
    v.blocked.map(b2 => b2.n + ' ' + Math.round(b2.cov*100) + '%').join(', ')
    + ' of the tile covered at the core');
  const quietest = v.blocked.reduce((a, b2) => a.meanDelta < b2.meanDelta ? a : b2);
  ck('andOutShoutsDecoratedGrass', quietest.meanDelta > v.meadow.meanDelta * 3,
    'quietest blocked terrain (' + quietest.n + ') sits ' + quietest.meanDelta.toFixed(1)
    + ' from bare grass; a fully decorated meadow tile only ' + v.meadow.meanDelta.toFixed(1));
  ck('andDecorationStaysBackground', v.meadow.farPct < 0.10,
    Math.round(v.meadow.farPct*100) + '% of a decorated meadow tile reads as anything but grass');
  ck('theBlockedCueIsDerivedFromTheMovementRule', v.cueMismatch.length === 0,
    v.cueMismatch.length ? 'disagrees on ' + v.cueMismatch.join(', ')
      : 'R.blockShade fires exactly where Path.blocksLand says a unit cannot walk');
  await p.close();
}

/* ---- 12. A FLOODED MOAT IS PART OF THE WATER IT CAME FROM -------------
   A sapper's channel that reaches a lake JOINS it, and must read as one
   continuous body: no beach running down the middle, and the same blue at
   both ends. Two things had to be true for that and neither was.

   The picture is drawn from a SETTLED state — floodMoats converts its whole
   connected channel and repaints once, where it used to convert and repaint
   tile by tile, so a tile could be painted while the ditch three along was
   still dry and nothing ever came back to it. And when the water MOVES the
   repaint covers the affected region's whole shore, because a band is offset
   from a curve and several things about that curve are properties of the
   loop, not of a point.

   And a MOAT IS A CUT: a ditch a sapper dug and let the water into, whose
   banks are spade-cut earth. It raises no shore of its own — the full
   beach/foam/shelf treatment along one put a rim of sand down both sides
   of the channel, and where the channel met the lake it fed out of, that
   rim read as a shoreline barring an open passage.

   The check that actually catches all of it: after digging and flooding,
   the incrementally-repainted cache must equal a full rebake, byte for
   byte. The sand is measured BEFORE and AFTER over the whole channel
   neighbourhood — the dig may not ADD a grain anywhere (the lake's own
   beach beside it is legitimate and pre-existing), and the channel proper
   must carry none at all. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(wetBoot + `
    const W=CFG.W, H=CFG.H, TL=CFG.TILE;
    const wet=(x,y)=>{const t=S.map.terrain[y*W+x];return t===T.WATER||t===T.MOAT;};
    // a lake edge with a clear run of dry land leading away from it
    let sx=-1,sy=-1;
    for(let y=6;y<H-10&&sx<0;y++)for(let x=6;x<W-14;x++){
      if(!wet(x,y)) continue;
      let ok=true; for(let k=1;k<=8;k++) if(S.map.terrain[y*W+x+k]!==T.GRASS){ok=false;break;}
      if(ok){sx=x;sy=y;break;}
    }
    if(sx<0) return {skip:true};
    const sand=ART.PALETTE.bone[2];
    const sr=parseInt(sand.slice(1,3),16), sg=parseInt(sand.slice(3,5),16), sb=parseInt(sand.slice(5,7),16);
    const g2=R.terrainCache.getContext('2d');
    const sandAt=(x,y)=>{const d=g2.getImageData(x*TL,y*TL,TL,TL).data;let c=0;
      for(let i=0;i<d.length;i+=4) if(Math.abs(d[i]-sr)+Math.abs(d[i+1]-sg)+Math.abs(d[i+2]-sb)<30) c++;
      return c;};
    /* The sweep starts at the tile PAST the mouth. The lake's own tile keeps
       its own shore and that shore is re-derived when the channel joins the
       region — the loop is a different loop, so the roughening lands a few
       pixels elsewhere along it. That is the coast being one traced curve,
       not a beach appearing; what must not happen is sand arriving along
       the CHANNEL. */
    const sweep=()=>{const o=[];for(let k=1;k<=9;k++)for(let dy=-1;dy<=1;dy++)o.push(sandAt(sx+k,sy+dy));return o;};
    const pre=sweep();
    // dig and flood exactly as a sapper does (updateTile gates on visibility)
    const vis=G.visibleAt; G.visibleAt=()=>true;
    for(let k=1;k<=8;k++){ S.map.terrain[sy*W+sx+k]=T.TRENCH; R.updateTile(sx+k,sy); }
    Terraform.floodMoats(sx+1,sy);
    G.visibleAt=vis;
    const post=sweep();
    let added=0; for(let i=0;i<pre.length;i++) added+=Math.max(0,post[i]-pre[i]);
    // the channel proper — its own tiles, past the lake mouth — carries none
    let inChannel=0; for(let k=2;k<=8;k++) inChannel+=sandAt(sx+k,sy);
    const inc=R.terrainCache.getContext('2d').getImageData(0,0,W*TL,H*TL).data;
    R.rebuildTerrain();
    const full=R.terrainCache.getContext('2d').getImageData(0,0,W*TL,H*TL).data;
    let stale=0;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      let d=0;
      for(let j=0;j<TL;j+=2)for(let i=0;i<TL;i+=2){
        const k=((y*TL+j)*W*TL+(x*TL+i))*4;
        if(inc[k]!==full[k]||inc[k+1]!==full[k+1]||inc[k+2]!==full[k+2]) d++;
      }
      if(d>4) stale++;
    }
    // …and the channel really is part of the lake now
    let moats=0; for(let i=0;i<S.map.terrain.length;i++) if(S.map.terrain[i]===T.MOAT) moats++;
    const regionOf=(x,y)=>R.waterRegions().findIndex(rg=>rg.cells.includes(y*W+x));
    const joined = regionOf(sx+4,sy) >= 0 && regionOf(sx+4,sy) === regionOf(sx,sy);
    return { stale, moats, joined, added, inChannel, at:[sx,sy] };`));
  ck('aFloodedMoatJoinsTheWaterItCameFrom', v.skip || (v.moats > 0 && v.joined),
    v.skip ? 'no lake with a dry run beside it' : v.moats + ' moat tiles, one region with the lake');
  /* `added` tolerates a HANDFUL of moved pixels: joining the channel makes a
     different loop, and the two-octave roughening (the straight-shore
     sawtooth fix) lets that re-deal reach a little further along the lake's
     own beach than the excluded mouth tile. That is the coast being one
     traced curve; what stays absolute is the channel itself carrying NO
     sand. */
  ck('andNoBeachRunsDownTheMiddleOfIt', v.skip || (v.added <= 8 && v.inChannel === 0),
    v.skip ? 'skipped' : 'the dig moved ' + v.added + ' sand pixels along the lake shore; the channel itself carries '
      + v.inChannel);
  ck('andDiggingItLeavesNoStaleShore', v.skip || v.stale === 0,
    v.skip ? 'skipped' : v.stale + ' tiles differ from a full rebake after the dig');
  await p.close();
}

/* ---- 12b. THE CACHE NEVER DRIFTS FROM THE BAKE ------------------------
   The day-108 lakeland report: after ~100 days of felling, depleting and
   building along the shores, every lake had curdled into opaque pale
   platforms with hard tile seams and comb-fold "planks" — while a reload
   looked perfect, because a reload rebakes. The shore bands are TRANSLUCENT,
   so any repaint that composites them over ground it did not just reset
   stacks the ribbons a step darker, forever; the wide band re-blit that
   compensated for decal restamps was exactly such a composite. The rules
   that close the class (all in drawTileAt / drawTilesAt / paintGround /
   hillsDirty): RESET ONCE, COMPOSITE ONCE — every pass paints clipped to the
   ground the same call erased; drawTile is box-exact (the grass blade used
   to write 2px into the tile below); a hills/pebbles membership change
   repaints its whole cluster (the rock scatter and relief are properties of
   the cluster's field, hillsDirty beside waterDirty); and the ground reset
   reaches ±2 with decals restamped from ±3, because a decal's look depends
   on terrain within one tile of its anchor and its paint reaches under one
   tile past it — a fern whose forest burned used to orphan its overhang one
   ring out where nothing ever erased it. The check is the disease's own
   shape: hammer every shore-adjacent land tile twice, then fell forest and
   quarry hills through the real updateTile path, and demand the cache equal
   a fresh rebake BYTE FOR BYTE. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const W=CFG.W,H=CFG.H,TL=CFG.TILE;
    const wet=t=>t===T.WATER||t===T.MOAT;
    const terr=S.map.terrain;
    // 1. the session hammer: repaint every land tile within 2 of water, twice
    const shore=[];
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
      if(wet(terr[y*W+x]))continue;
      let near=false;
      for(let oy=-2;oy<=2&&!near;oy++)for(let ox=-2;ox<=2;ox++){const nx=x+ox,ny=y+oy;
        if(nx>=0&&ny>=0&&nx<W&&ny<H&&wet(terr[ny*W+nx])){near=true;break;}}
      if(near)shore.push([x,y]);
    }
    for(let r=0;r<2;r++)for(const [x,y] of shore)R.drawTileAt(x,y);
    // 2. real terrain changes through the real path: fell forest (the fern
    //    orphan), quarry hills (the cluster field), deplete fertile
    const vis=G.visibleAt; G.visibleAt=()=>true;
    let flipped=0;
    const flip=(from,to,n)=>{let c=0;
      for(let i=0;i<W*H&&c<n;i++)if(terr[i]===from){terr[i]=to;R.updateTile(i%W,(i/W)|0);c++;flipped++;}};
    flip(T.FOREST,T.STUMPS,3); flip(T.HILLS,T.PEBBLES,3); flip(T.FERTILE,T.BARREN,3);
    G.visibleAt=vis;
    const inc=R.terrainCache.getContext('2d').getImageData(0,0,W*TL,H*TL).data;
    R.rebuildTerrain();
    const full=R.terrainCache.getContext('2d').getImageData(0,0,W*TL,H*TL).data;
    let bad=0;
    for(let k=0;k<inc.length;k+=4)
      if(inc[k]!==full[k]||inc[k+1]!==full[k+1]||inc[k+2]!==full[k+2])bad++;
    return {shore:shore.length,flipped,bad};`));
  ck('aSessionOfRepaintsNeverCurdlesTheWater', v.bad === 0,
    v.shore + ' shore tiles hammered twice, ' + v.flipped + ' terrain flips — '
      + v.bad + ' pixels drift from a fresh rebake');
  await p.close();
}

/* ---- 12. CALM WATER (a reported screenshot: "messy water… fake"). Three
   artifacts, three rules. THE SWELL DRAWS CRESTS ONLY: the navy trough
   pixels (water[0]) chained along the sine bands into diagonal SCRATCHES —
   open water may carry light crests and glints, never the darkest step.
   THE SHELF HAS NO DARK SPOKES: where the roughened base loop zigzags at
   point scale, a deep offset ring FOLDS, the fold cancels the nonzero
   winding, and an unpainted radial sliver is punched through every stacked
   ribbon at once — a comb of dark hairlines fanning out from the shore.
   The spokes themselves are pinned in 12b below, on the shelf's own
   alpha and with a control that must fail. (The depth
   field is also slower and quieter over water — blobs at the land's
   frequency read as dirt smudges — but that is tuning, not a contract.) ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    // the spoke pin is about the SHELF's folded rings: the shore shadow's
    // dithered levels (Overhaul 2.3) are darker cells by design, so the
    // geometry is measured with the shadow off
    LAND.SHORE_SHADOW = 0; R.rebakeAll(); while (R.tickBake(1e9)) {}
    const W = CFG.W, TL = CFG.TILE, terr = S.map.terrain;
    const g = R.terrainCache.getContext('2d');
    const rgb = (h) => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
    const W0 = rgb(ART.PALETTE.water[0]);
    // deep water only: no land within 2 tiles, so shoals/kelp/shore bands are out
    let trough = 0, deepTiles = 0;
    for (let y = 3; y < CFG.H - 3; y++) for (let x = 3; x < CFG.W - 3; x++) {
      if (terr[y * W + x] !== T.WATER) continue;
      let deep = true;
      for (let oy = -2; oy <= 2 && deep; oy++) for (let ox = -2; ox <= 2; ox++)
        if (terr[(y + oy) * W + x + ox] !== T.WATER) { deep = false; break; }
      if (!deep) continue;
      deepTiles++;
      const d = g.getImageData(x * TL, y * TL, TL, TL).data;
      for (let i = 0; i < d.length; i += 4)
        if (d[i] === W0[0] && d[i+1] === W0[1] && d[i+2] === W0[2]) trough++;
    }
    return { trough, deepTiles };`));
  ck('openWaterCarriesNoNavyTroughs', v.deepTiles > 10 && v.trough === 0,
    v.trough + ' water[0] pixels over ' + v.deepTiles + ' deep tiles — the swell draws crests only');
  await p.close();
}

/* ---- 12b. THE SHELF HAS NO SPOKES — measured on the shelf itself, with a
   control that must fail (audit GND-01). The pin that stood here sampled every
   second loop point at one reach against a 14-luminance bar and PASSED with
   the relax step deleted outright (16 of 2,752 against a limit of 28), while
   a dark spoke ran across the shelf on about half of all shore tiles. Two
   lessons. Measure the layer that has the fault — a sliver is a dip in the
   SHELF's alpha, so it is read off R.shoreLayer against the same layer
   rebuilt with the shelf switched off, which isolates exactly the shelf's
   pixels whatever the water, decals or terrain under it do. And a pin is
   only as good as its control: the same detector is run on the shelf as it
   was built before the fix — deep offsets on the per-point normals of the
   roughened curve, folds pinched onto the base — and must find the comb
   there, or it is not looking. Three worlds; the bar is spoke TILES per
   hundred shore tiles (a tile counts at six sliver pixels): before the fix
   39-71 on the reference worlds, after it 0-4. ---- */
{
  const p = await page();
  const v = await p.evaluate(`(() => {
    const scan = () => {
      R._layerKey = ''; R.buildShoreLayer();
      const Lc = R.shoreLayer, W = Lc.width, H = Lc.height, TW = CFG.W, terr = S.map.terrain;
      const d = Lc.getContext('2d').getImageData(0, 0, W, H).data.slice();
      const oA = LAND.SHELF_ALPHA; LAND.SHELF_ALPHA = 0; R.buildShoreLayer();
      const z = Lc.getContext('2d').getImageData(0, 0, W, H).data; LAND.SHELF_ALPHA = oA; R.buildShoreLayer();
      const n0 = (x, y) => z[(y * W + x) * 4 + 3] === 0, a = (x, y) => d[(y * W + x) * 4 + 3];
      const tl = new Map();
      for (let y = 40; y < H - 40; y++) for (let x = 40; x < W - 40; x++) {
        if (terr[((y / 32) | 0) * TW + ((x / 32) | 0)] !== T.WATER) continue;
        if (!n0(x, y) || !n0(x - 3, y) || !n0(x + 3, y) || !n0(x, y - 3) || !n0(x, y + 3)) continue;
        const c = a(x, y), lr = Math.min(a(x - 3, y), a(x + 3, y)), ud = Math.min(a(x, y - 3), a(x, y + 3));
        if ((lr > 25 && c < lr - 12) || (ud > 25 && c < ud - 12)) { const k = ((y / 32) | 0) * TW + ((x / 32) | 0); tl.set(k, (tl.get(k) || 0) + 1); }
      }
      let shore = 0;
      for (let y = 1; y < CFG.H - 1; y++) for (let x = 1; x < TW - 1; x++) if (terr[y * TW + x] === T.WATER)
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = terr[(y + oy) * TW + x + ox]; if (u !== T.WATER && u !== T.MOAT) { shore++; break; } }
      return { spokes: [...tl.values()].filter(c => c >= 6).length, shore };
    };
    // the shelf as it was built before the fix — a control the detector must catch
    const src = R.buildShoreLayer.toString();
    const ctlSrc = src.replace('maxd > 0.25 ? wideNormals() : nrm', 'nrm')
      .replace('if (!nBad || nBad === n) return o;',
        '{ for (let i = 0; i < n; i++) if (bad[i]) o[i] = [loop[i][0] + (o[i][0] - loop[i][0]) * 0.12, loop[i][1] + (o[i][1] - loop[i][1]) * 0.12]; return o; }');
    const shipped = R.buildShoreLayer;
    let control = null;
    try { if (ctlSrc !== src && ctlSrc.split('wideNormals() : nrm').length === 1) control = (0, eval)('({' + ctlSrc + '})').buildShoreLayer; } catch (e) {}
    const out = [];
    for (const [seed, size] of [['214351749', 'medium'], ['298195716', 'medium'], ['55', 'medium']]) {
      Boot.force(); Screens._demo = false; G.newGame(seed, 'moderate', size);
      Screens._demo = false; Screens.show('playing'); S.paused = true;
      for (let i = 0; i < S.map.explored.length; i++) { S.map.explored[i] = 1; if (S.map.seenTerrain) S.map.seenTerrain[i] = S.map.terrain[i]; }
      R.rebuildTerrain();
      const now = scan();
      let ctl = null;
      if (control) { R.buildShoreLayer = control; try { ctl = scan(); } finally { R.buildShoreLayer = shipped; R._layerKey = ''; } }
      out.push({ seed, shore: now.shore, now: +(100 * now.spokes / Math.max(1, now.shore)).toFixed(1),
        ctl: ctl && +(100 * ctl.spokes / Math.max(1, ctl.shore)).toFixed(1) });
    }
    return { out, control: !!control };
  })()`);
  const SPOKES_MAX = 8;          // per 100 shore tiles; measured 0-4 with the fix, 39-71 without
  ck('andTheShelfHasNoDarkSpokes', v.out.every(w => w.shore > 40 && w.now <= SPOKES_MAX),
    v.out.map(w => w.seed + ': ' + w.now + ' per 100 shore tiles (of ' + w.shore + ')').join(', ') + ' — limit ' + SPOKES_MAX);
  ck('andTheSpokeProbeCanSeeTheComb', v.control && v.out.every(w => w.ctl != null && w.ctl >= SPOKES_MAX * 3),
    v.control ? 'the pre-fix shelf reads ' + v.out.map(w => w.ctl).join(' / ') + ' per 100 (must be >= ' + (SPOKES_MAX * 3) + ')'
      : 'could not rebuild the pre-fix shelf from R.buildShoreLayer — update the control with the fix');
  await p.close();
}

/* ---- 13. A SLICED BAKE IS THE SAME BAKE ----
   Founding a run marks the terrain bake DUE (R.deferBake) and pays it a slice
   at a time behind the draft screen, so the Begin press answers in the frame
   it happens in instead of freezing for most of a second. That is only sound
   while the sliced path and the all-at-once path paint the SAME PICTURE — and
   they do by construction, because both walk the one list R._bakeSteps
   returns. This is the check that keeps it that way: any future step that
   carries state between phases, or a band whose order stops mattering, shows
   up here as a difference and nowhere else. Byte for byte, like every other
   invalidation rule in this file. */
{
  const p = await page();
  const v = await p.evaluate(new Function(`
    const hash = () => { const c = R.terrainCache, g = c.getContext('2d');
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let h = 0x811c9dc5; for (let i = 0; i < d.length; i += 3) { h ^= d[i]; h = Math.imul(h, 0x01000193); }
      return (h >>> 0).toString(16); };
    Boot.force(); Screens._demo = false;
    // the all-at-once bake every other caller takes
    G.newGame('sliced1', 'moderate', 'large');
    Screens.show('playing'); S.paused = true;
    R.rebuildTerrain();
    const whole = hash();
    // …and the same world founded with the bake deferred, run out in slices
    R.deferBake = true; G.newGame('sliced1', 'moderate', 'large'); R.deferBake = false;
    const due = R._bakeDue, cacheHeld = !R.terrainCache;
    let slices = 0;
    while (R.tickBake(4)) { slices++; if (slices > 5000) break; }
    const sliced = hash();
    // …and a run that never ticks: draw() must still refuse to show a world
    // it has not finished painting (ensureTerrain, forced on the play screen)
    R.deferBake = true; G.newGame('sliced1', 'moderate', 'large'); R.deferBake = false;
    R.ensureTerrain();
    const forced = hash();
    return { whole, sliced, forced, due, cacheHeld, slices, steps: R._bakeSteps().length,
             planLeft: !!R._bake, dueLeft: R._bakeDue };`));
  ck('foundingARunMarksTheBakeDue', v.due && v.cacheHeld,
    'deferBake must leave it DUE and paint nothing — due ' + v.due + ', cache held ' + v.cacheHeld);
  /* The plan must genuinely DIVIDE. The step count is the structural half
     (bands of BAKE_ROWS rows across four passes, plus the one-off caches);
     the slice count is the measured half, and it is deliberately a loose
     bound — how many steps fit in 4ms is a fact about the machine, not about
     the code. A plan that collapsed back into one lump fails both. */
  ck('andThePlanReallyDivides', v.steps > 40 && v.slices > 3,
    v.steps + ' steps, ' + v.slices + ' slices at a 4ms budget');
  ck('aSlicedBakeIsTheSameBake', v.sliced === v.whole,
    'sliced ' + v.sliced + ' vs whole ' + v.whole);
  ck('andForcingItWholeIsTooCarries', v.forced === v.whole,
    'ensureTerrain ' + v.forced + ' vs whole ' + v.whole);
  ck('andTheBakeIsFinishedWhenItSaysSo', !v.planLeft && !v.dueLeft, '');
  await p.close();
}

/* ---- 15. A SPADEFUL DOES NOT FREEZE THE FRAME (R.tickRepaint) ----
   Reported: "I'm getting major game freezes… it always happens with the
   sapper." A dug tile that reaches water makes a new traced loop, so the whole
   region's shore is repainted (see waterDirty) — measured at ~300ms per tile
   on a desktop, seconds on a phone, once per tile of a trench LINE. The near
   ground is painted at once and the far tail drains over the following frames.
   This pins the cost, and that the tail really does finish. */
{
  const digRun = async () => {
    const p2 = await b.newPage({ viewport: { width: 430, height: 880 } });
    await classicWorlds(p2);
    await p2.goto('file://' + join(root, 'index.html') + '?terrain=classic', { waitUntil: 'domcontentloaded' });
    await p2.waitForTimeout(900);
    const v = await p2.evaluate(() => {
      G.newGame('freeze1', 'moderate', 'large');
      Screens._demo = false; Screens.show('playing'); S.paused = true;
      G.freeVis = true; G.updateVisibility(); R.rebuildTerrain();
      const W = CFG.W, H = CFG.H, idx = MapGen.idx, terr = S.map.terrain;
      // a grass tile on a big lake's shore with room to dig inland
      let start = null, bestN = 0;
      for (let y = 3; y < H - 8; y++) for (let x = 3; x < W - 8; x++) {
        const i = idx(x, y); if (terr[i] !== T.GRASS) continue;
        let nw = 0;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
          if (terr[idx(x + ox, y + oy)] === T.WATER) nw++;
        if (!nw) continue;
        let ok = true;
        for (let k = 1; k <= 4; k++) if (terr[idx(x, y + k)] !== T.GRASS) { ok = false; break; }
        if (ok && nw > bestN) { bestN = nw; start = { x, y }; }
      }
      if (!start) return { skip: true };
      /* WARM FIRST. This is a one-shot measurement on a page that has just
         baked, so timed cold it includes the JIT compiling the whole repaint
         path inside the window — and it read 105 / 143 / 117 / 143ms on one
         quiet host, straddling the gate on the same code. Repainting a few
         dozen inland tiles first (far from any water, so nothing traces) warms
         the same paths the dig uses; the gate is then the sliced tail it exists
         to pin, not the compiler. */
      const inland = [];
      for (let y = 3; y < H - 3 && inland.length < 40; y++) for (let x = 3; x < W - 3 && inland.length < 40; x++) {
        if (terr[idx(x, y)] !== T.GRASS) continue;
        let wet = false;
        for (let oy = -4; oy <= 4 && !wet; oy++) for (let ox = -4; ox <= 4 && !wet; ox++) {
          const t = terr[idx(x + ox, y + oy)]; if (t === T.WATER || t === T.MOAT) wet = true;
        }
        if (!wet) inland.push([x, y]);
      }
      for (let k = 0; k < 3; k++) for (const [x, y] of inland) R.drawTileAt(x, y);
      while (R.tickRepaint && R.tickRepaint(1e9)) {}
      const t0 = performance.now();
      Terraform.dig(start.x, start.y);
      const digMs = performance.now() - t0;
      const queued = (R._repaintQ || []).length;
      // the tail drains under a budget, and it ENDS
      let slices = 0;
      while (R.tickRepaint(4) && slices < 400) slices++;
      return { skip: false, digMs, queued, slices, left: (R._repaintQ || []).length,
        flooded: S.map.terrain[idx(start.x, start.y)] === T.MOAT };
    });
    await p2.close();
    return v;
  };
  /* ONE HONEST RETRY (§18's rule): an absolute millisecond figure on a
     shared host reads 90-149ms across runs of identical code, against a
     140 gate. A sliced tail that regressed reads high on BOTH pages; a page
     that met a busy moment does not. */
  let v = await digRun();
  if (!v.skip && !(v.digMs < 140)) { const w = await digRun(); if (!w.skip) v = Object.assign({}, v, { digMs: Math.min(v.digMs, w.digMs), digRetried: [v.digMs, w.digMs] }); }
  if (v.skip) ck('aSpadefulDoesNotFreezeTheFrame', true, 'no lakeside dig site on this map — skipped');
  else {
    ck('aSpadefulDoesNotFreezeTheFrame', v.digMs < 140,
      'one dug tile cost ' + v.digMs.toFixed(0) + 'ms (was ~300ms before the tail was sliced)' +
      (v.digRetried ? '; retried: ' + v.digRetried.map(x => x.toFixed(0)).join(' / ') : ''));
    ck('andTheFarShoreIsQueuedNotPainted', !v.flooded || v.queued > 0,
      v.queued + ' tiles queued for the following frames');
    ck('andTheTailActuallyFinishes', v.left === 0,
      v.slices + ' slices, ' + v.left + ' tiles left');
  }
}

/* ---- 16. THE GROUND CAME BACK BLACK (R.cacheState / cacheReturned) ----
   Reported with a day-107 screenshot: every building and unit drawn, the whole
   map behind them empty. Nothing in the game clears the terrain cache — iOS
   Safari PURGES CANVAS BACKING STORES under memory pressure, most often while
   the tab is in the background, and hands back a canvas with its size and no
   pixels. So the loss is detected and the layers rebuilt.

   Served over HTTP on an ephemeral port, because a canvas that has had a PNG
   drawn into it from file:// is TAINTED and getImageData throws — which is
   also why cacheState has a third answer, and why 'unknown' must be treated
   as lost when the player comes back to the tab. */
{
  const dir = root;
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png',
    '.webp': 'image/webp', '.jpg': 'image/jpeg', '.css': 'text/css', '.json': 'application/json',
    '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  const srv = createServer(async (rq, rs) => {
    try {
      const u = decodeURIComponent(rq.url.split('?')[0]);
      const f = join(dir, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
      if (!f.startsWith(dir)) { rs.writeHead(403); rs.end(); return; }
      const body = await readFile(f);
      const ext = f.slice(f.lastIndexOf('.'));
      rs.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream' });
      rs.end(body);
    } catch (e) { rs.writeHead(404); rs.end(); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const p3 = await b.newPage({ viewport: { width: 430, height: 880 } });
  await classicWorlds(p3);
  await p3.goto('http://127.0.0.1:' + port + '/index.html?terrain=classic', { waitUntil: 'domcontentloaded' });
  await p3.waitForTimeout(1200);
  const R_MIN_GUESS = 1500;
  const v = await p3.evaluate(() => {
    G.newGame('purge1', 'moderate', 'large');
    Screens._demo = false; Screens.show('playing'); S.paused = true;
    R.rebuildTerrain();
    // how much of a band across the middle of the screen is ground, not void
    const groundPct = () => {
      R.draw();
      const d = R.cv.getContext('2d').getImageData(0, (R.cv.height * 0.45) | 0, R.cv.width, 60).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4)
        if (d[i] > 24 || d[i + 1] > 24 || d[i + 2] > 24) lit++;
      return +(lit / (d.length / 4) * 100).toFixed(1);
    };
    const before = groundPct(), healthy = R.cacheState();
    // exactly what iOS does: the canvas object lives, its pixels are gone
    for (const cv of [R.terrainCache, R.shoreLayer])
      if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    const afterPurge = groundPct(), state = R.cacheState();
    const revived = R.cacheReturned();          // what returning to the tab does
    return { before, healthy, afterPurge, state, revived, after: groundPct(),
      idle: R.cacheReturned() };                // a healthy cache must not rebake again
  });
  ck('aHealthyGroundReadsHealthy', v.healthy === 'ok' && v.before > 90,
    v.healthy + ', ' + v.before + '% ground');
  ck('aPurgedCanvasIsTheBlackMap', v.afterPurge < v.before - 40,
    v.before + '% -> ' + v.afterPurge + '% ground');
  ck('andItIsSeenForWhatItIs', v.state === 'lost', 'cacheState ' + v.state);
  ck('comingBackRebuildsTheGround', v.revived && v.after > 90,
    'revived ' + v.revived + ', ' + v.after + '% ground');
  ck('andAHealthyCacheIsLeftAlone', v.idle === false,
    'a needless rebake on every return is its own hitch');

  /* AND THE WATCHDOG MUST NOT BECOME THE DISEASE. Losing the ground is not
     always a one-off — a big fight is exactly when the renderer allocates the
     most new canvases, which is exactly when a phone is most likely to take
     some back. Un-paced, the revive rebaked 19 times in 20 seconds and pulled
     a DESKTOP down to 20fps. Each revive now at least doubles the wait before
     the next one. */
  const v2 = await p3.evaluate(async () => {
    G.newGame('purge2', 'moderate', 'large');
    Screens._demo = false; Screens.show('playing'); S.paused = true;
    R.rebuildTerrain();
    R._reviveAt = 0; R._reviveGap = 0; R._cacheCheckAt = 0;
    let rebakes = 0;
    const rb = R.rebuildTerrain;
    R.rebuildTerrain = function (...a) { rebakes++; return rb.apply(this, a); };
    // an OS that keeps taking the pixels back, and a heartbeat that keeps looking
    let now = 1e6;
    for (let i = 0; i < 40; i++) {
      for (const cv of [R.terrainCache, R.shoreLayer])
        if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      now += 700;                       // …0.7s apart, for 28 seconds
      R._cacheCheckAt = 0;              // the heartbeat is due every time
      R.watchCache(now);
    }
    R.rebuildTerrain = rb;
    return { rebakes, gap: R._reviveGap };
  });
  ck('aPurgeStormIsNotARebakeTreadmill', v2.rebakes <= 8,
    v2.rebakes + ' rebakes over 28s of relentless purging (was 40 un-paced)');
  ck('andTheWaitBacksOff', v2.gap > R_MIN_GUESS,
    'backoff reached ' + v2.gap + 'ms');

  /* THE BURNT WOOD REPAINTS AS IT REBAKES (the dry summer, R.burntGround /
     R.snagAt): a burning stand leaves the bake, the snags it leaves stand in
     it, smoulder to cold, topple at their hashed days, and the ash heals —
     and at every one of those turns the incrementally repainted cache must
     equal a fresh rebake byte for byte. Snags overhang their tile like any
     crown, so this is the same ±2-ring rule every other terrain change obeys. */
  const v3 = await p3.evaluate(async () => {
    let site = null;
    for (let i = 0; i < 80 && !site; i++) { G.newGame('burnt-' + i, 'moderate', 'medium'); site = G.fireSite(); }
    if (!site) return { site: null };
    Screens._demo = false; Screens.show('playing'); S.paused = true; G.freeVis = true; G.updateVisibility();
    Assets.wantFx('wildfire');
    await new Promise(r => { const t0 = performance.now(); const w = () => (Assets.fxFrames('char-dome-l-a') && Assets.fxFrames('char-dome-s-a')) || performance.now() - t0 > 15000 ? r() : setTimeout(w, 100); w(); });
    R.rebuildTerrain();
    S.day = 70;
    S.wildfire = { avail: true, day: 70, warned: true, phase: null, burning: {}, burnt: 0, t: 0, spreadT: 0, wind: G.fireWindOf(S.seed), done: false };
    const snap = () => R.terrainCache.getContext('2d').getImageData(0, 0, R.terrainCache.width, R.terrainCache.height).data;
    const diff = () => { const a = snap(); R.rebuildTerrain(); const b2 = snap(); let d = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b2[i] || a[i + 1] !== b2[i + 1] || a[i + 2] !== b2[i + 2]) d++; return d; };
    const res = { art: !!Assets.fxFrames('char-dome-l-a') };
    G.fireDaily();
    for (let i = 0; i < 40; i++) G.fireTick(0.25);
    res.midFire = diff();
    for (let i = 0; i < 4000 && !S.wildfire.done; i++) G.fireTick(0.25);
    res.afterFire = diff();
    const C = CFG.WILDFIRE, at = [C.smoulderDays, C.snagDays - 2, C.snagDays, C.snagDays + 2, C.charDays, C.charDays + 6, C.ashDays];
    let worst = 0;
    for (let d = 1; d <= C.ashDays; d++) { S.day = 70 + d - 1; G.dayTick(); if (at.includes(d)) worst = Math.max(worst, diff()); }
    res.stages = worst; res.left = Object.keys(S.map.burnt || {}).length;
    return res;
  });
  ck('theBurntWoodRepaintsAsItRebakes', v3.art && v3.midFire === 0 && v3.afterFire === 0 && v3.stages === 0 && v3.left === 0,
    JSON.stringify(v3));
  await p3.close();
  await new Promise(r => srv.close(r));
}

/* ---- 17. FORMATIONS: multi-tile drawn artwork over terrain regions ------
   (js/formations.js, loaded via Assets.setFormationArt — ART_PLAN.md). The
   system is PURELY VISUAL and derived: no map array is written, placement
   is a pure function of (map seed, region signature, catalog), an edit
   re-solves only its own region, and a missing catalog leaves the
   procedural path byte-identical. Pieces here are stand-in canvases
   injected the way a decoded PNG is (the art-pipeline pattern), on a
   PLANTED pebbles region — planted, not hunted for, per section 11's rule.
   Mountains route through the strip layer instead; 17g pins that seam. */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const W = CFG.W, res = {};
    // -- stand-in pieces: solid 2x2 (64px overhang), L-shaped 2x2, 2x1 skirt, 1x1
    const mkP = (w, h, col, hole, over) => {
      const c = document.createElement('canvas');
      c.width = w * 128; c.height = h * 128 + (over || 0);
      const g = c.getContext('2d');
      g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
      if (hole) g.clearRect(hole[0] * 128, (over || 0) + hole[1] * 128, 128, 128);
      return c;
    };
    Assets.setFormationArt('pebbles', 'pebbles-2x2-blob-a', mkP(2, 2, '#ff00c8', null, 64), null);
    Assets.setFormationArt('pebbles', 'pebbles-2x2-blob-b', mkP(2, 2, '#c800ff', [1, 0]), null);
    Assets.setFormationArt('pebbles', 'pebbles-2x1-skirt-a', mkP(2, 1, '#00c8ff'), null);
    Assets.setFormationArt('pebbles', 'pebbles-1x1-crag-a', mkP(1, 1, '#c8ff00'), null);
    res.lMask = Formations.catalogs[T.PEBBLES]['pebbles-2x2-blob-b'].maskN;   // the alpha hole = 3 cells

    // -- plant TWO pebbles regions well apart (section 11's planting rule)
    const spots = [];
    for (let y = 6; y < CFG.H - 12 && spots.length < 2; y++) for (let x = 6; x < W - 12 && spots.length < 2; x++) {
      let ok = true;
      for (let oy = -1; oy < 7 && ok; oy++) for (let ox = -1; ox < 8 && ok; ox++)
        if (S.map.terrain[(y + oy) * W + x + ox] !== T.GRASS || Bld.at(x + ox, y + oy)) ok = false;
      if (ok && spots.every(s => Math.hypot(s.x - x, s.y - y) > 14)) spots.push({ x, y });
    }
    if (spots.length < 2) return { skip: 'no room to plant two regions' };
    const vis = G.visibleAt; G.visibleAt = () => true;
    const plant = (s, tail) => {
      for (let oy = 0; oy < 4; oy++) for (let ox = 0; ox < 4; ox++) {
        S.map.terrain[(s.y + oy) * W + s.x + ox] = T.PEBBLES;
        R.updateTile(s.x + ox, s.y + oy);
      }
      if (tail) for (const [ox, oy] of [[4, 1], [5, 1]]) {
        S.map.terrain[(s.y + oy) * W + s.x + ox] = T.PEBBLES;
        R.updateTile(s.x + ox, s.y + oy);
      }
    };
    plant(spots[0], true); plant(spots[1], false);
    G.visibleAt = vis;

    const regionAt = (s) => Formations.regionsFor(T.PEBBLES).find(r => r.set.has(s.y * W + s.x));
    const rA = regionAt(spots[0]), rB = regionAt(spots[1]);
    if (!rA || !rB) return { skip: 'planted regions not found' };
    const sA = Formations.solve(rA), sB = Formations.solve(rB);

    // -- 17a coverage + no-spill (data level: masks land only on region tiles)
    res.coveredPlusHoles = sA.covered.size + sA.holes.length === rA.area &&
                           sB.covered.size + sB.holes.length === rB.area;
    res.fullCover = sA.holes.length === 0 && sB.holes.length === 0;
    let spill = 0;
    for (const [r, s] of [[rA, sA], [rB, sB]])
      for (const pl of s.placements)
        for (const [dx, dy] of pl.piece.maskCells)
          if (!r.set.has((pl.ty + dy) * W + pl.tx + dx)) spill++;
    res.spill = spill;
    // the composed canvas stays inside bbox + the capped overhang band
    const rec = Formations.regionCanvas(rA, sA);
    res.canvasBounded = rec.x === rA.box[0] * 32 &&
      rec.c.width === (rA.box[2] - rA.box[0] + 1) * 32 &&
      rec.y === rA.box[1] * 32 - Math.ceil(1.5 * 32) &&
      rec.c.height === (rA.box[3] - rA.box[1] + 1) * 32 + Math.ceil(1.5 * 32);

    // -- 17b determinism: same signature, same placements, across cache drops
    const key = (s) => s.placements.map(pl => pl.stem + '@' + pl.tx + ',' + pl.ty).join('|');
    const kA = key(sA);
    Formations._solutions = new Map(); Formations._canvases = new Map();
    res.deterministic = key(Formations.solve(regionAt(spots[0]))) === kA;

    // -- 17c tile-data invariance: solving + drawing writes NO map array and
    // flips NO rule answer; the terrain cache itself is byte-untouched
    const sig = () => {
      let h = 0x811c9dc5;
      const mix = (x2) => { h ^= (x2 == null ? 251 : x2 & 255); h = Math.imul(h, 0x01000193); };
      for (const f of ['terrain', 'seenTerrain', 'explored']) for (const x2 of (S.map[f] || [])) mix(x2);
      for (const k2 of Object.keys(S.map.reclaimed || {}).sort()) mix(+k2);
      return h >>> 0;
    };
    const answers = () => {
      const out = [];
      for (const r of [rA, rB]) for (const k of r.cells) {
        const x2 = k % W, y2 = (k / W) | 0;
        out.push(Path.passable(x2, y2, 'P'), Path.passable(x2, y2, 'P', 'naval'),
          Bld.tileFree(x2, y2), Bld.canPlace('P', 'house', x2, y2, { noCost: 1 }).code);
      }
      return out.join(',');
    };
    const cacheHash = () => {
      const d = R.terrainCache.getContext('2d')
        .getImageData(rA.box[0] * 32 - 16, rA.box[1] * 32 - 16, 6 * 32, 6 * 32).data;
      let h = 0x811c9dc5;
      for (let i = 0; i < d.length; i += 5) { h ^= d[i]; h = Math.imul(h, 0x01000193); }
      return h >>> 0;
    };
    const before = { sig: sig(), ans: answers(), cache: cacheHash() };
    R.draw(1 / 60);                                     // layer really draws
    const cats = Formations.catalogs;
    Formations.catalogs = {}; R.rebuildTerrain(); R.draw(1 / 60);
    const off = { sig: sig(), ans: answers(), cache: cacheHash() };
    Formations.catalogs = cats; R.rebuildTerrain();
    res.mapUntouched = before.sig === off.sig;
    res.rulesUntouched = before.ans === off.ans;
    res.cacheUntouched = before.cache === off.cache && before.cache === cacheHash();

    // -- 17d single-region re-solve: an edit in A re-solves A alone, under
    // budget; B keeps its exact solution OBJECT (never re-shuffled)
    const sB1 = Formations.solve(regionAt(spots[1]));
    G.visibleAt = () => true;
    S.map.terrain[spots[0].y * W + spots[0].x] = T.GRASS;
    R.updateTile(spots[0].x, spots[0].y);
    G.visibleAt = vis;
    const rA2 = Formations.regionsFor(T.PEBBLES).find(r => r.set.has((spots[0].y + 1) * W + spots[0].x));
    res.editChangedSig = rA2 && rA2.sig !== rA.sig;
    const t0 = performance.now();
    const sA2 = Formations.solve(rA2);
    const resolveMs = performance.now() - t0;
    res.resolveUnderBudget = resolveMs < 5;
    res._resolveMs = resolveMs.toFixed(2);
    res.resolveCovers = sA2.holes.length === 0;
    res.neighbourUntouched = Formations.solve(regionAt(spots[1])) === sB1;

    // -- 17e absence degrades to procedural, exactly
    Assets.removeFormationArt('pebbles', 'pebbles-2x2-blob-a');
    Assets.removeFormationArt('pebbles', 'pebbles-2x2-blob-b');
    Assets.removeFormationArt('pebbles', 'pebbles-2x1-skirt-a');
    Assets.removeFormationArt('pebbles', 'pebbles-1x1-crag-a');
    res.emptyCatalogInert = !Formations.any();
    R.rebuildTerrain(); R.draw(1 / 60);
    res.noErrorsAfterRemoval = true;
    return res;
  `));
  if (v.skip) {
    ck('formationsSkipped', true, v.skip);
  } else {
    ck('anAlphaHoleShrinksTheMask', v.lMask === 3, 'L-piece maskN=' + v.lMask);
    ck('everyRegionTileIsCoveredOrprocedural', v.coveredPlusHoles, '');
    ck('aFullCatalogLeavesNoHoles', v.fullCover, '');
    ck('noPieceSpillsOffItsRegion', v.spill === 0, v.spill + ' mask cells astray');
    ck('theRegionCanvasIsBboxPlusOverhang', v.canvasBounded, '');
    ck('theSameSeedPacksTheSamePieces', v.deterministic, '');
    ck('formationsWriteToNoMapArray', v.mapUntouched, '');
    ck('andFlipNoRuleAnswer', v.rulesUntouched, '');
    ck('andNeverTouchTheTerrainCache', v.cacheUntouched, '');
    ck('anEditReSolvesItsOwnRegionOnly', v.editChangedSig && v.neighbourUntouched,
      'sig moved, neighbour solution object kept');
    ck('andTheReSolveIsUnderBudget', v.resolveUnderBudget, v._resolveMs + 'ms (budget 5)');
    ck('andStillCoversTheNewShape', v.resolveCovers, '');
    ck('anEmptyCatalogIsInert', v.emptyCatalogInert && v.noErrorsAfterRemoval, '');
  }
  await p.close();
}

/* ---- 17g. the MOUNTAIN consumer: formation pieces ride the strip layer —
   full occlusion kept — and a region the solver cannot fully cover keeps
   the whole procedural extrusion (the 'region' policy: one object, never a
   mix). scenes1 xlarge is the range-heavy fixture mountain.mjs uses. */
{
  const p = await page();
  const v = await p.evaluate(new Function(`
    Boot.force(); G.newGame('scenes1','moderate','xlarge');
    Screens._demo=false; Screens.show('playing'); S.paused=true;
    for (let i=0;i<S.map.explored.length;i++){S.map.explored[i]=1; if(S.map.seenTerrain)S.map.seenTerrain[i]=S.map.terrain[i];}
    R.rebuildTerrain();
    const res = {};
    res.proceduralStrips = R.mtnStrips().length;
    const mkP = (w, h, col, over) => {
      const c = document.createElement('canvas');
      c.width = w * 128; c.height = h * 128 + (over || 0);
      const g = c.getContext('2d');
      g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
      return c;
    };
    Assets.setFormationArt('mountain', 'mountain-2x2-peak-a', mkP(2, 2, '#666a75', 128), null);
    Assets.setFormationArt('mountain', 'mountain-2x1-skirt-a', mkP(2, 1, '#4b4f5a'), null);
    Assets.setFormationArt('mountain', 'mountain-1x2-ridge-a', mkP(1, 2, '#5a5f6a', 64), null);
    Assets.setFormationArt('mountain', 'mountain-1x1-crag-a', mkP(1, 1, '#83899a', 32), null);
    const strips = R.mtnStrips();
    res.allFormation = R._mtnArt.length > 0 && R._mtnArt.every(a => a.kind === 'formation');
    res.stripCount = strips.length;
    let sorted = true;
    for (let i = 1; i < strips.length; i++) if (strips[i].row < strips[i - 1].row) sorted = false;
    res.sorted = sorted;
    // cover is exactly the mountain cells — formations never spill onto
    // walkable ground, so the occluded-walkable set is empty
    res.coverExact = R._mtnCover.reduce((a, v2) => a + v2, 0) ===
                     R.mtnRegions().reduce((a, r) => a + r.cells.length, 0);
    res.occEmpty = R._mtnOcc.size === 0;
    // without the 1x1 some regions cannot fully cover -> those whole regions
    // revert to the next drawer; nothing renders half-and-half. The next
    // drawer is the DRAWN KIT ('chain') wherever it is installed — the
    // extrusion is its no-art fallback only (tests/mountain.mjs,
    // andTheProceduralExtrusionIsNeverDrawnBesideTheKit)
    Assets.removeFormationArt('mountain', 'mountain-1x1-crag-a');
    R.mtnStrips();
    const kinds = new Set(R._mtnArt.map(a => a.kind || 'region'));
    res.mixedIsPerRegion = kinds.has('formation') && (kinds.has('region') || kinds.has('outcrop') || kinds.has('chain'))
      && (!R.mtnKitOn() || !kinds.has('region'));
    // full removal -> the procedural layer returns whole
    Assets.removeFormationArt('mountain', 'mountain-2x2-peak-a');
    Assets.removeFormationArt('mountain', 'mountain-2x1-skirt-a');
    Assets.removeFormationArt('mountain', 'mountain-1x2-ridge-a');
    res.proceduralReturns = R.mtnStrips().length === res.proceduralStrips;
    return res;
  `));
  ck('mountainFormationsRideTheStripLayer', v.allFormation && v.stripCount > 0 && v.sorted,
    v.stripCount + ' strips, sorted by ground row');
  ck('theCoverIsExactlyTheMountain', v.coverExact && v.occEmpty,
    'no spill, no occluded-walkable tiles');
  ck('aRegionIsFormationOrProceduralNeverBoth', v.mixedIsPerRegion, '');
  ck('removingTheCatalogRestoresTheExtrusion', v.proceduralReturns, '');
  await p.close();
}

/* ---- 18. THE PERF GATES (LAND_REFRESH.md) ----
   The hard ceilings every beautification phase is held to: the FIRST bake
   on the worst map we have (scenes1 xlarge, mountain-heavy) and on the
   standard xlarge fixture; a terrain edit through the real repaint path;
   the world pass of one frame at default zoom; and the static rule that
   nothing in R.draw's own body creates a canvas or reads pixels back.
   The bench (js/dev.js) is what tunes against these; this is what stops
   a tuning session from shipping a regression.

   HOW THE EDIT IS MEASURED, AND WHY THE OLD WAY COULD NOT FAIL.
   performance.now() is clamped — 0.1ms in headless Chromium, 1ms in
   WebKit — so timing ONE drawTileAt answers 0.6 or 0.7 and nothing between.
   And the old 9x9 patch at (20,20) on verify7 was half grass, half water:
   an open-ground edit is ~0.8ms here, an edit within two tiles of water is
   2–4ms (paintWaterIn clips to the whole map's water outline), and a
   per-call MEDIAN only ever saw the cheap half. With a 4x "CI multiplier"
   stacked on top, the gate had never been able to trip on merit.

   NOW: two NAMED workloads, each a 7x7 patch whose composition is asserted
   so a generator change fails loudly instead of silently re-baselining —
   open grass with no water within 8 tiles, and a shore patch of 15–34 water
   tiles. Each is timed as WHOLE BATCHES of 49 edits (mean per edit) after
   two warm-up batches, and the statistic is the MIN over 9 batches, which
   is the one that repeats: ±3% on grass, ±7% on the shore across fresh
   pages on the baseline machine. Machine noise is filtered the honest way
   — a failing gate is re-measured ONCE on a fresh page and the better run
   counts; a real regression fails both. Run it on a quiet machine.
   AND THE GATE IS A RATIO, NOT A MILLISECOND COUNT (2026-09-20): both edit
   numbers are divided by a reference workload this file owns and times on
   the same page, so the gate follows the code rather than the hardware.
   The argument, the CPU-throttling evidence and how to re-baseline are at
   the EDIT constants themselves; the absolute milliseconds are still
   measured and still reported, they are simply not what fails the build. These are RECORDING
   costs — headless Chromium defers canvas raster — which is what the
   baseline measured too; §5 measures the same edits with the raster paid
   (a forced flush per batch), and §19 does the same for the frame's water.

   BASELINE, 2026-09-01: AMD Ryzen 7 7730U @ 2.0GHz (16 threads), 15.4GB,
   Windows 11 Home; Node 24.14.0; Playwright 1.62.1 headless Chromium 151.
   In THIS suite, at this point in the run (the harness state is part of
   the measurement — a cold standalone page reads ~8% lower): grass
   0.89–0.92ms, shore 2.27–2.33ms over three runs; standalone fresh pages
   read grass 0.82–0.84ms, shore 2.12–2.28ms. The gate is the in-suite
   worst + 10%. The nearest Safari proxy that runs here — Playwright WebKit
   26.5 on the same machine, a software-rasterised Canvas 2D — measured
   grass 1.1–1.5ms and shore 3.0–3.1ms; a data point, not a gate. The real
   target is the phone in hand, and the bench's "edit ms" button runs this
   exact measurement there (DevArt.benchEditCost), which is how the number
   gets re-baselined against the truth. */
{
  /* THE WORLD PASS'S CEILING IS A BACKSTOP (the smoothness gate, after build
     207). It was LAND_REFRESH's own 1.5 ms, set on this 4-core sandbox, where
     the pass reads 0.7-1.0 ms p95; GitHub's slower runners read 1.50 at the
     line on unchanged render code (Contracts runs 345 and 348, both reads of
     the retry), so the bar failed on the hardware, not on the diff. The cost
     of drawing a frame of the town is now judged by tools/perf-gate.mjs,
     against the reference build on the same machine (the fastest of 24
     batches of draws, held past +25% and 0.05 ms), and this ceiling only
     catches a frame grown past anything a machine explains. */
  const LIVE = { bakeMs: 1300, frameP95: 2.5 };
  /* SHORE, RE-BASELINED 2026-09-04 FOR THE DERIVED REPAINT RING. A repaint
     used to reset ±2 around every changed tile; it now resets what the
     change can actually reach (R.groundRing): ±3 when a wood stands within
     two tiles (the walkable setback in forestLayoutAt reads two tiles out
     and a crown reaches one past its tree) and ±4 when a deposit stands
     within three (a stone is placed by a two-round contest among deposit
     tiles, R._oreCarries, so its art can move with ground three tiles
     away). Open ground keeps ±2 and its baseline. This shore patch is the
     expensive case on purpose: forest within two of 37 of its 49 tiles and
     deposit within three of 14, so most of its edits reset 49 or 81 tiles
     where they reset 25 — measured in-suite 2.86ms at the old ring and
     5.14ms at the derived one on the same machine and day. The gate is
     that + 10%; the phone's "edit ms" button is still the truth. */
  /* THE EDIT GATES ARE RELATIVE (2026-09-20). What they were is a lesson:
     absolute milliseconds, calibrated once on the author's laptop, so every
     slower machine read them as a regression that wasn't one — this sandbox
     measured grass 1.09 against a 1.01 gate and shore 5.95 against 5.65 with
     the repaint path untouched, and PROVED it by reading the same numbers on
     a clean checkout. A gate that fails on the hardware instead of on the
     diff teaches everyone to ignore it, which is worse than having none.
     So the gate is now a RATIO against a reference workload measured on the
     SAME page, in the same harness state, through the same clamped clock —
     originally 200 sprite blits into a clipped tile-sized box plus 50,000
     rounds of integer hashing per unit, now the TWIN described at the end
     of this block, timed by the identical statistic (min over 9 means of
     49, two warm-ups). The reference is owned by this
     file and calls NOTHING in render.js, which is the whole point: a
     machine that is slow moves both numbers and the ratio holds, while a
     repaint that gets slower moves only the numerator and the gate trips.
     The mix is deliberate — blits alone track canvas recording, hashing
     alone tracks the JS engine, and a repaint is both.
     MEASURED, same machine, CDP CPU throttling as the stand-in for slower
     hardware (scratchpad/refcal3.mjs): at 1x/2x/4x the absolute edits moved
     1.10 -> 2.46 -> 5.01ms (grass) and 5.98 -> 13.28 -> 27.63ms (shore) —
     4.5x, which is exactly what used to fail — while the ratios held at
     0.94 / 0.94 / 0.94 and 5.11 / 5.09 / 5.20. Over four fresh pages the
     ratios spread 0.90-0.98 and 4.93-5.23; the gate is that worst + 10%,
     the same convention the absolute gates used. The reference is read
     TWICE, before and after the edits, and the mean is the denominator —
     it drifts about 4% across a page's life and averaging halves that.
     The absolutes are still measured and still REPORTED in _perfGates,
     because they are what the phone actually pays; they are simply no
     longer what fails the build. Re-baseline by running this file on a
     quiet machine and reading the printed ratio.
     AND IT STILL HAS TEETH, which is the other half of the claim and was
     measured the same way (scratchpad/gate-teeth.mjs: wrap R.drawTileAt
     with a hash loop of a known cost and read the ratio back). Grass, at a
     1.17ms reference: clean 0.94x, +10% 1.04x PASS, +19% 1.12x FAIL, +55%
     1.46x FAIL. Shore: clean 5.09x, +10% 5.61x PASS, +19% 5.96x FAIL. A
     gate with 10% headroom passes a 10% regression and fails a 19% one,
     which is what 10% headroom means — if you want it tighter, tighten the
     multiplier and expect the retry to earn its keep.
     AND THE REFERENCE MUST BE A TWIN OF THE WORK IT DIVIDES (2026-09-21).
     The first different host these ratios met — the sandbox rebooted onto
     another CPU (a virtualised Xeon @ 2.80GHz with AVX-512, the same
     Chromium 1194 build) — read grass 1.11-1.13x and shore 5.57-5.84x on
     code that had not changed: three commits, e2e0491 / ac9a502 / a898c88,
     inside run noise of each other and over the 1.08 / 5.75 gates. The
     previous host's transcript had the OLD reference at 1.16-1.19ms and
     this host read it at 1.16-1.19ms too — while the grass edit went from
     1.09-1.13ms to 1.30-1.32 and the shore from 5.92-5.99 to 6.6-6.8. The
     reference had not moved because it did not CONTAIN what got slower.
     Wrapping CanvasRenderingContext2D.prototype to count what a repaint
     records: the grass edit is 1,222 fillRect calls per tile (82% of them
     16px or smaller, the colour set per call), 2.6 drawImage calls and
     0.52ms of JavaScript out of 1.32; the shore edit 3,399 fills for 74% of
     its time. The old reference was 0.65ms of ALU hashing and 0.49ms of
     200 sprite blits. Stubbing each family and reading both hosts: small
     fills about +16% here, the repaint's memory-bound JavaScript about
     +20%, hashing and blits unchanged — one story fits every measured
     pair, and it says a reference that shares no operation family with its
     numerator cannot follow it across hardware, whatever its total is.
     So the reference is a TWIN of the repaint's histogram now (REF, and
     refUnit below): small and medium fills with the colour set per call, a
     few sprite blits, a clipped rect, DEPENDENT reads through a 4MB table
     for the memory-bound JavaScript and a short hash loop, into a canvas
     the size of an xlarge terrain cache. Over four fresh pages on this
     host the ratios spread 1.40-1.42 (grass) and 7.17-7.35 (shore) —
     tighter than the old reference's 0.90-0.98. In-suite, INTERLEAVED
     (see refBatch below), two runs read grass 1.66 / 1.76 and shore
     7.91 / 7.90 against references of 0.83 / 0.82ms whose own halves sat
     0.83-0.85 and 0.82-0.90 — the shore ratio to a tenth of a percent, the
     grass one 6% apart, and that 6% is the grass EDIT (1.39 / 1.45ms),
     not the reference. The gate is the worst of those + 10% as before,
     and the teeth are unchanged by construction: the twin calls nothing
     in render.js, so a wrapped drawTileAt moves only the numerator. It is ONE host's measurement. The next host is the real
     test, and if it reads outside the band the thing to re-examine is the
     twin's COMPOSITION against a fresh histogram — never the baseline
     alone. Re-baseline by running this file on a quiet machine and reading
     the printed ratio. */
  // the TWIN's op mix (see the block above): small and medium fills with the
  // colour set per call, a few sprite blits, dependent table reads and a
  // short hash loop — the repaint's own histogram, scaled
  const REF = { fills: 1000, fillMed: 200, blits: 3, reads: 40000, hash: 6000 };
  const EDIT = { grassRel: 1.94, shoreRel: 8.7 };  // worst of two in-suite runs (1.66/1.76, 7.91/7.90) + 10% — see the block above
  const GRASS_AT = [12, 16], SHORE_AT = [41, 8];  // the two 7x7 workloads on verify7 xlarge
  const measure = async () => {
    const p = await page();
    /* LET THE ART LAND FIRST. These gates time the REPAINT path, and page()
       only waits for the title — so every image still on the wire decodes
       on top of the measurement. It was always a confound (a founded world
       asks for hundreds of unit strips); eight new work-site PNGs are what
       finally pushed the shore edit through its gate. Proven, same machine,
       same minute, same code: shore 5.13ms with those eight files absent,
       5.99ms with them present, 5.07ms at HEAD — the repaint path never
       moved, the decoder simply arrived. Waiting on whenIdle() costs the
       test a second and makes the number mean what the gate says it does. */
    await p.evaluate(() => (window.Assets && Assets.whenIdle) ? Assets.whenIdle() : null);
    const v = await p.evaluate(new Function(`
    const out = {};
    try {
      const bakeOf = (seed) => {
        G.newGame(seed, 'moderate', 'xlarge'); Screens._demo = false; Screens.show('playing'); S.paused = true;
        G.freeVis = true; G.updateVisibility();
        // the FIRST bake, cold: every derived key dropped, then the whole plan
        R.terrainCache = null;
        const t0 = performance.now();
        R.rebakeAll();
        while (R.tickBake(1e9)) {} while (R.tickRepaint && R.tickRepaint(1e9)) {}
        return performance.now() - t0;
      };
      out.bakeWorst = bakeOf('scenes1');
      out.bakeStd = bakeOf('verify7');
      // the two edit workloads, through the real path, on the standard map
      const W = CFG.W, H = CFG.H, terr = S.map.terrain;
      const patch = (x0, y0) => { let grass = 0, water = 0; for (let dy = 0; dy < 7; dy++) for (let dx = 0; dx < 7; dx++) { const t = terr[(y0 + dy) * W + x0 + dx]; if (t === T.GRASS) grass++; if (t === T.WATER) water++; } return { grass, water }; };
      const nearWater = (cx, cy, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < W && y < H && terr[y * W + x] === T.WATER) return true; } return false; };
      out.grassPatch = patch(${GRASS_AT[0]}, ${GRASS_AT[1]}); out.grassNearWater = nearWater(${GRASS_AT[0] + 3}, ${GRASS_AT[1] + 3}, 8);
      out.shorePatch = patch(${SHORE_AT[0]}, ${SHORE_AT[1]});
      const batch = (x0, y0) => { const t = performance.now(); for (let dy = 0; dy < 7; dy++) for (let dx = 0; dx < 7; dx++) R.drawTileAt(x0 + dx, y0 + dy); return (performance.now() - t) / 49; };
      /* THE REFERENCE the two edit gates are measured AGAINST — a TWIN of the
         repaint's own work (see the block above the constants). REF.fills
         small fills and REF.fillMed medium ones, the fill colour set per
         call from a short palette as paintGround and the decals set theirs;
         REF.blits sprite blits; a clipped rect around the lot; and for the
         JavaScript REF.reads DEPENDENT reads through a 256KB table (the
         terrain array, the tone lattices and the decal tables a repaint
         reads are all small — its JavaScript is arithmetic over small tables
         and per-cell branching, never bulk memory, and a DRAM-bound walk
         tried first was the noisiest thing on a shared host) plus a short
         hash loop. ONE unit per measurement, so nothing is allocated between
         readings. It calls nothing in render.js on purpose, so a slower host
         moves it in step with the edits while a slower repaint moves only
         the edits. Timed by the identical statistic, and INTERLEAVED with
         the edit batches below, so the clock's clamp and the host's drift
         land the same way on both. */
      const REF = ${JSON.stringify(REF)};
      const refUnit = () => {
        const c = document.createElement('canvas'); c.width = c.height = 1024;
        const g = c.getContext('2d');
        const sp = document.createElement('canvas'); sp.width = sp.height = 96;
        const sg = sp.getContext('2d');
        for (let i = 0; i < 96; i++) { sg.fillStyle = (i & 1) ? '#3a5a20' : '#2e4a18'; sg.fillRect(0, i, 96, 1); }
        const MASK = (1 << 16) - 1, TAB = new Int32Array(1 << 16);
        for (let i = 0; i <= MASK; i++) TAB[i] = (Math.imul(i, 2654435761) >>> 12) & MASK;
        const cols = ['#4a6a28', '#3f5e22', '#557530', '#2e4a18', '#5a7a34', '#44642a'];
        let n = 0; out._refSink = 0;
        return () => {
          n++;
          let idx = (n * 7919) & MASK, acc = 0;
          for (let k = 0; k < REF.reads; k++) { idx = (TAB[idx] + k) & MASK; acc += idx & 7; }
          let h = (n * 374761393) | 0;
          for (let k = 0; k < REF.hash; k++) { h = (h ^ (h >>> 15)) * 2246822519 | 0; acc += (h & 1023) / 1024; }
          out._refSink += acc;                       // a sink the optimiser cannot fold away
          const x = (n * 37 * 32) % 832, y = (n * 53 * 32) % 832;
          g.save(); g.beginPath(); g.rect(x, y, 160, 160); g.clip();
          for (let k = 0; k < REF.fills; k++) { g.fillStyle = cols[k % 6]; g.fillRect(x + (k % 40) * 4, y + ((k / 40) | 0) % 40 * 4, 2 + (k & 1), 2 + ((k >> 1) & 1)); }
          for (let k = 0; k < REF.fillMed; k++) { g.fillStyle = cols[(k + 3) % 6]; g.fillRect(x + (k % 12) * 12, y + ((k / 12) | 0) % 12 * 12, 8 + (k & 3), 8 + ((k >> 2) & 3)); }
          for (let k = 0; k < REF.blits; k++) g.drawImage(sp, x + k * 30, y + k * 20);
          g.restore();
        };
      };
      const one = refUnit();
      const refBatch = () => { const t = performance.now(); for (let i = 0; i < 49; i++) one(); return (performance.now() - t) / 49; };
      /* INTERLEAVED, NOT BLOCKED. Read as three blocks (reference, edits,
         reference) the ratio moved 12% between two runs on a quiet host — a
         drift that hit one block and not the others — because the min of a
         series only rejects noise WITHIN its own stretch of time. Batches
         now alternate reference / grass / shore nine times over, so whatever
         the host does during the measurement it does to all three series
         alike, and each series' min is read from the same seconds. Same
         counts as before: two warm-ups each, nine measured. */
      refBatch(); refBatch(); batch(${GRASS_AT[0]}, ${GRASS_AT[1]}); batch(${GRASS_AT[0]}, ${GRASS_AT[1]});
      batch(${SHORE_AT[0]}, ${SHORE_AT[1]}); batch(${SHORE_AT[0]}, ${SHORE_AT[1]});
      let mR = Infinity, mG = Infinity, mS = Infinity; const refSeries = [];
      for (let k = 0; k < 9; k++) {
        const r = refBatch(); refSeries.push(r); mR = Math.min(mR, r);
        mG = Math.min(mG, batch(${GRASS_AT[0]}, ${GRASS_AT[1]}));
        mS = Math.min(mS, batch(${SHORE_AT[0]}, ${SHORE_AT[1]}));
      }
      out.editGrass = mG; out.editShore = mS; out.refMs = mR;
      out.refPair = [Math.min(...refSeries.slice(0, 5)), Math.min(...refSeries.slice(5))];   // the two halves, for the record
      out.relGrass = out.editGrass / out.refMs;
      out.relShore = out.editShore / out.refMs;
      // the world pass at default zoom, framed on the town
      R.cam.z = 1.5; const tc = Bld.tcOf('P'); if (tc) R.centerOn(tc.x + 0.5, tc.y + 0.5);
      R.draw(0.016);                                // fog and any lazy layer settle first
      /* …and the JIT with them: the gate is the STEADY-STATE frame, and the
         first sixty frames after a cold bake are not that — measured on one
         machine at p95 1.8–2.3ms across the first sixty, 0.8–1.0ms by the
         third sixty, same code. Warm untimed, then time. */
      for (let k = 0; k < 120; k++) R.draw(0.016);
      const ft = [];
      for (let k = 0; k < 60; k++) { const t = performance.now(); R.draw(0.016); ft.push(performance.now() - t); }
      ft.sort((a, b) => a - b);
      out.frameMed = ft[30]; out.frameP95 = ft[57];
      out.err = G.lastFrameError ? String(G.lastFrameError) : '';
    } catch (e) { out.thrown = String(e); }
    return out;`));
    await p.close();
    return v;
  };
  let v = await measure();
  const editsOk = (w) => !w.thrown && w.relGrass < EDIT.grassRel && w.relShore < EDIT.shoreRel;
  /* …and the absolute frame bar earns the same retry: read in-suite it has
     ranged 0.7-2.2ms p95 on identical code against its 1.5 ceiling (a busy
     moment, not a slower frame). A real regression reads high on both pages. */
  const frameOk = (w) => !w.thrown && w.frameP95 < LIVE.frameP95;
  if (!editsOk(v) || !frameOk(v)) {               // one honest retry against machine noise
    const w = await measure();
    if (!w.thrown) v = Object.assign({}, w, { relGrass: Math.min(v.relGrass ?? Infinity, w.relGrass), relShore: Math.min(v.relShore ?? Infinity, w.relShore),
      editGrass: Math.min(v.editGrass ?? Infinity, w.editGrass), editShore: Math.min(v.editShore ?? Infinity, w.editShore),
      bakeWorst: Math.min(v.bakeWorst ?? Infinity, w.bakeWorst), frameP95: Math.min(v.frameP95 ?? Infinity, w.frameP95), retried: true });
  }
  const f1 = (n) => (n == null ? '?' : (+n).toFixed(2));
  Object.assign(res, { _perfGates: { bakeWorstMs: f1(v.bakeWorst), bakeStdMs: f1(v.bakeStd),
    editGrassMs: f1(v.editGrass), editShoreMs: f1(v.editShore), refMs: f1(v.refMs),
    editGrassRel: f1(v.relGrass), editShoreRel: f1(v.relShore), frameMedMs: f1(v.frameMed), frameP95Ms: f1(v.frameP95),
    live: LIVE, edit: EDIT, ref: REF, retried: !!v.retried } });
  ck('theFirstBakeStaysUnderTheCeiling', !v.thrown && v.bakeWorst < LIVE.bakeMs,
    v.thrown || (f1(v.bakeWorst) + 'ms worst map (ceiling ' + LIVE.bakeMs + 'ms), ' + f1(v.bakeStd) + 'ms standard'));
  ck('theEditWorkloadsAreWhatTheyClaim', !v.thrown && v.grassPatch && v.grassPatch.grass === 49 && !v.grassNearWater
    && v.shorePatch && v.shorePatch.water >= 15 && v.shorePatch.water <= 34,
    v.thrown || ('grass patch ' + JSON.stringify(v.grassPatch) + (v.grassNearWater ? ' NEAR WATER' : '') + ', shore patch ' + JSON.stringify(v.shorePatch)));
  const rel = (r, ms, gate) => f1(r) + 'x the reference (gate ' + gate + 'x = worst baseline + 10%) — ' +
    f1(ms) + 'ms per edit against a ' + f1(v.refMs) + 'ms reference on THIS machine';
  ck('anOpenGroundEditStaysWithinTenPercent', !v.thrown && v.relGrass < EDIT.grassRel,
    v.thrown || rel(v.relGrass, v.editGrass, EDIT.grassRel));
  ck('aShoreEditStaysWithinTenPercent', !v.thrown && v.relShore < EDIT.shoreRel,
    v.thrown || rel(v.relShore, v.editShore, EDIT.shoreRel));
  /* The reference must land in a sane band, or the ratio means nothing: a
     reference that failed to build (0) would pass every gate by dividing
     into infinity, and one that got descheduled mid-measure would fail them
     all. The band is wide on purpose — it is a smoke test for the
     instrument, not a performance gate; a genuinely slow machine is the
     case this whole scheme exists to let through. */
  ck('andTheReferenceItselfIsSane', !v.thrown && v.refMs > 0.05 && v.refMs < 60 &&
    Math.max(...(v.refPair || [1, 1])) / Math.min(...(v.refPair || [1, 1])) < 1.35,
    v.thrown || ('reference ' + f1(v.refMs) + 'ms, the two readings ' + (v.refPair || []).map(f1).join(' / ')));
  ck('theWorldPassFrameStaysCheap', !v.thrown && v.frameP95 < LIVE.frameP95,
    v.thrown || (f1(v.frameP95) + 'ms p95 (ceiling ' + LIVE.frameP95 + 'ms)'));
  ck('andTheFrameLoopStaysClean', !v.thrown && !v.err, v.thrown || v.err);
  // the static rule: R.draw's own body — and the living-water pass it hands
  // the frame to — may not create a canvas or read pixels
  const src = readFileSync(join(root, 'js/render.js'), 'utf8');
  const d0 = src.indexOf('\n  draw(dt) {'), d1 = src.indexOf('this.drawMini(); }', d0);
  const w0 = src.indexOf('\n  drawLivingWater(g, dt) {'), w1 = src.indexOf('\n  draw(dt) {', w0);
  const body = (d0 >= 0 && d1 > d0 ? src.slice(d0, d1) : '') + (w0 >= 0 && w1 > w0 ? src.slice(w0, w1) : '');
  ck('nothingInTheFrameLoopMakesACanvasOrReadsPixels',
    body.length > 1000 && w0 >= 0 && !/createElement\('canvas'\)|getImageData\(/.test(body),
    body.length > 1000 && w0 >= 0 ? '' : 'could not isolate R.draw / R.drawLivingWater');
}

/* ---- 19. THE BASIN AND THE LIVING WATER (LAND_REFRESH Phase 1) ----
   1a: the body is banded from a baked distance-to-land field — land is 0,
   the first water tile is one tile (16 sixteenths), nothing exceeds the
   cap, and a MOAT is pinned shallow. NO BAND EDGE MAY FOLLOW THE TILE
   GRID: of every band change between horizontally adjacent 4px cells over
   the water, the share that lands exactly on a tile boundary must be
   about one cell in eight — the grid's own share — not most of them.
   DEPTH_AMP 0 must be the old flat body: no basin navy, no turquoise
   anywhere. 1e: with narrow inlets carved into the shores, not one
   shelf-coloured pixel of the shore layer may lie outside the traced
   water body. 1b–1d: the frame's water work, measured in isolation on the
   town view at default zoom — the living-water pass timed on its own, and
   the delta of all three motion features against the same frames with
   them dialled off — must fit LAND_REFRESH's 0.4ms; the fish gating
   expression is pinned verbatim, because shoal-often / open-water-rare is
   the fishing tell and it may not drift. ---- */
{
  const p = await page();
  /* LET THE ART LAND FIRST (the rule §18 learned): the wave checks below
     read Assets.waterFx.waves, and "absent art means no wave" — so a page
     whose wave strips are still decoding when this evaluate begins rolls
     NOTHING and reports 0 over 40 epochs. In isolation the strips are in by
     the title; eight minutes into the suite, in a browser carrying a dozen
     spent xlarge worlds, they are not. The wave frames are world-tier art,
     and one synchronous evaluate can never see a decode that lands after
     it starts. */
  await p.evaluate(() => (window.Assets && Assets.whenWorldIdle) ? Assets.whenWorldIdle() : null);
  const lwFn = new Function(boot + `
    const out = {};
    try {
      const W = CFG.W, H = CFG.H, TL = CFG.TILE, terr = S.map.terrain;
      const wet = t => t === T.WATER || t === T.MOAT;
      // ---- the field ----
      // the step pins below are about the QUANTIZED machinery: hold fade 0
      if (LAND.WATER_FADE) { LAND.WATER_FADE = 0; R.rebakeAll(); while (R.tickBake(1e9)) {} }
      const D = R.waterDepth();
      out.len = D.length; out.max = Math.max.apply(null, Array.from(D)); out.cap16 = LAND.DEPTH_CAP * 16;
      out.edges = Array.from(R._deepEdges).map(e => +e.toFixed(2)); out.depthMax = R._depthMax;
      // land-adjacent water stays inside the shore steps however the
      // bathymetry warps it — a beach still reads as a beach
      let bad = 0, shoreOk = 0, shoreN = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (!wet(terr[i])) { if (D[i] !== 0) bad++; continue; }
        const touches = !wet(terr[i - 1]) || !wet(terr[i + 1]) || !wet(terr[i - W]) || !wet(terr[i + W]);
        if (touches) { shoreN++; if (D[i] >= 8 && D[i] <= LAND.DEEP_SHORE_END * 16) shoreOk++; }
        if (D[i] > LAND.DEPTH_CAP * 16) bad++;
      }
      out.bad = bad; out.shoreOk = shoreOk; out.shoreN = shoreN;
      // a moat is pinned shallow: flood one tile beside a lake and re-derive
      let mi = -1;
      for (let i = W + 1; i < W * (H - 1) - 1 && mi < 0; i++) if (terr[i] === T.GRASS && terr[i + 1] === T.WATER && terr[i - 1] === T.GRASS && terr[i - W] === T.GRASS && terr[i + W] === T.GRASS) mi = i;
      if (mi >= 0) { const was = terr[mi]; terr[mi] = T.MOAT; if (S.map.seenTerrain) S.map.seenTerrain[mi] = T.MOAT; out.moatD = R.waterDepth()[mi]; terr[mi] = was; if (S.map.seenTerrain) S.map.seenTerrain[mi] = was; R.waterDepth(); }
      // ---- no band edge on the grid ----
      const g = R.terrainCache.getContext('2d');
      const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const cols = R._deepCols().fill.map(hex), NC = cols.length;
      const img = g.getImageData(0, 0, W * TL, H * TL).data, RW = W * TL;
      const bandAt = (px, py) => { const o = (py * RW + px) * 4; for (let b = 0; b < NC; b++) if (img[o] === cols[b][0] && img[o + 1] === cols[b][1] && img[o + 2] === cols[b][2]) return b; return -1; };
      let changes = 0, onGrid = 0, bandsSeen = new Set();
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
        const i = y * W + x;
        if (!wet(terr[i]) || !wet(terr[i - 1])) continue;
        for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
          const px = x * TL + cx * 4 + 2, py = y * TL + cy * 4 + 2;
          const b1 = bandAt(px, py), b0 = bandAt(px - 4, py);
          if (b1 >= 0) bandsSeen.add(b1);
          if (b1 < 0 || b0 < 0 || b1 === b0) continue;
          changes++; if (cx === 0) onGrid++;
        }
      }
      out.changes = changes; out.onGrid = onGrid; out.bands = [...bandsSeen].sort();
      // ---- AMP 0 is the flat body ----
      const ampWas = LAND.DEPTH_AMP; LAND.DEPTH_AMP = 0; R.rebakeAll(); while (R.tickBake(1e9)) {}
      const flat = g.getImageData(0, 0, W * TL, H * TL).data;
      const DR = ART.PALETTE.deep, probe = [hex(DR[0]), hex(DR[2]), hex(DR[5]), hex(DR[DR.length - 1])];
      let tinted = 0;
      for (let o = 0; o < flat.length; o += 16)
        for (const c of probe) if (flat[o] === c[0] && flat[o + 1] === c[1] && flat[o + 2] === c[2]) { tinted++; break; }
      out.tintedAtZero = tinted;
      LAND.DEPTH_AMP = ampWas; R.rebakeAll(); while (R.tickBake(1e9)) {}
      // ---- the bay pin: carve inlets, rebake, count shelf outside the body ----
      let carved = 0;
      for (let y = 6; y < H - 6 && carved < 6; y += 3) for (let x = 6; x < W - 6 && carved < 6; x += 5) {
        if (terr[y * W + x] !== T.WATER) continue;
        let ok = true;
        for (let k = 1; k <= 3 && ok; k++) for (let dx = -1; dx <= 1; dx++) if (terr[(y - k) * W + x + dx] !== T.GRASS) ok = false;
        if (!ok) continue;
        for (let k = 1; k <= 3; k++) { terr[(y - k) * W + x] = T.WATER; if (S.map.seenTerrain) S.map.seenTerrain[(y - k) * W + x] = T.WATER; }
        carved++;
      }
      out.carved = carved;
      R.rebakeAll(); while (R.tickBake(1e9)) {}
      const L = R.shoreLayer, lg = L.getContext('2d'); lg.setTransform(1, 0, 0, 1, 0, 0);
      const path = R.waterBodyPath(), sd = lg.getImageData(0, 0, L.width, L.height).data;
      let outside = 0, shelfPx = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (wet(terr[y * W + x])) continue;
        for (let py = 0; py < TL; py++) for (let px = 0; px < TL; px++) {
          const X = x * TL + px, Y = y * TL + py, o = (Y * L.width + X) * 4;
          if (!(sd[o] === 126 && sd[o + 1] === 192 && sd[o + 2] === 216 && sd[o + 3] > 0)) continue;
          shelfPx++;
          if (!lg.isPointInPath(path, X + 0.5, Y + 0.5)) outside++;
        }
      }
      out.shelfPxOnLand = shelfPx; out.shelfOutside = outside;
      // ---- the frame work, isolated: the living-water pass alone, WITH ITS
      // RASTER. Headless Chromium defers rasterization, so a recorded time is
      // not a cost (the first dashed-stroke cut recorded 0.02ms and cost 0.34);
      // every call here is followed by a 1x1 getImageData that forces the
      // flush, and the flush alone is subtracted. Town view at default zoom,
      // golden hour; then the water view for the record. ----
      R.cam.z = 1.5; const tc = Bld.tcOf('P'); if (tc) R.centerOn(tc.x + 0.5, tc.y + 0.5);
      G.freeVis = true; G.updateVisibility();
      S.day = 11; S.dayT = 0.16 * CFG.DAY_MS;              // dayF 10.16, the warm peak
      R.draw(0.016);
      const fg = R.g, zz = R.cam.z * R.dpr;
      const setT = () => fg.setTransform(zz, 0, 0, zz, -R.cam.x * zz, -R.cam.y * zz);
      const flush = () => { fg.setTransform(1, 0, 0, 1, 0, 0); fg.getImageData(0, 0, 1, 1); setT(); };
      const passMs = (n) => { setT(); R.drawLivingWater(fg, 0.016); flush(); const t = performance.now(); for (let k = 0; k < n; k++) { R.drawLivingWater(fg, 0.016); flush(); } return (performance.now() - t) / n; };
      const flushMs = (n) => { flush(); const t = performance.now(); for (let k = 0; k < n; k++) flush(); return (performance.now() - t) / n; };
      const base = Math.min(flushMs(40), flushMs(40));
      /* THE REFERENCE this pass is gated against (the rule §18's EDIT gates
         set out, applied to the one budget here that is a wall-clock cost) —
         a TWIN of the pass's own work: WREF.fills one-pixel fills (the foam
         line), WREF.blits rotated 84px sprite blits (the crests) and a
         WREF.line-point polyline (the roll's guide), at the pass's own alpha,
         and it pays RASTER exactly as passMs does — same flush, same
         subtraction — because a recording-only reference would track a
         different cost than the thing it divides into. It calls nothing in
         render.js, so a slower host moves both and the ratio holds while a
         slower water pass moves only the numerator. */
      const WREF = { fills: 320, blits: 6, line: 120 };
      const refPass = (() => {
        const sp = document.createElement('canvas'); sp.width = sp.height = 84;
        const sg = sp.getContext('2d');
        for (let i = 0; i < 84; i++) { sg.fillStyle = (i & 1) ? 'rgba(235,244,248,0.6)' : 'rgba(120,170,200,0.3)'; sg.fillRect(0, i, 84, 1); }
        let n = 0;
        const one = () => {
          n++;
          const ox = R.cam.x, oy = R.cam.y;
          fg.fillStyle = 'rgba(235,244,248,0.55)';
          for (let k = 0; k < WREF.fills; k++) fg.fillRect(ox + (k * 37 + n) % 380, oy + (k * 53 + n * 3) % 300, 1, 1);
          fg.save(); fg.globalAlpha = 0.5;
          for (let k = 0; k < WREF.blits; k++) { fg.save(); fg.translate(ox + 60 + k * 50, oy + 80 + (k & 1) * 90); fg.rotate(0.3 + k * 0.7); fg.drawImage(sp, -42, -42); fg.restore(); }
          fg.restore();
          fg.beginPath(); fg.moveTo(ox + 10, oy + 40);
          for (let k = 1; k < WREF.line; k++) fg.lineTo(ox + 10 + k * 3, oy + 40 + ((k * 7919) % 17));
          fg.strokeStyle = 'rgba(235,244,248,0.3)'; fg.lineWidth = 1; fg.stroke();
        };
        return (cnt) => { one(); flush(); const t = performance.now();
          for (let k = 0; k < cnt; k++) { one(); flush(); } return (performance.now() - t) / cnt - base; };
      })();
      const was = { sa: LAND.SURF_ALPHA, ha: LAND.SHIM_ALPHA, fl: LAND.FOAM_LINE, wa: LAND.WAVE_ALPHA, t: LAND.FISH_TIME, s: LAND.SPARKLE_GOLD, r: LAND.RIPPLE };
      LAND.SURF_ALPHA = 0; LAND.SHIM_ALPHA = 0; LAND.FOAM_LINE = 0; LAND.WAVE_ALPHA = 0; LAND.FISH_TIME = 0; LAND.SPARKLE_GOLD = 1; LAND.RIPPLE = 0;
      const off = Math.min(passMs(60), passMs(60)) - base;
      LAND.SURF_ALPHA = was.sa; LAND.SHIM_ALPHA = was.ha; LAND.FOAM_LINE = was.fl; LAND.WAVE_ALPHA = was.wa; LAND.FISH_TIME = was.t; LAND.SPARKLE_GOLD = was.s; LAND.RIPPLE = was.r;
      // measure INSIDE a wave window (wt 0.2 → ~2.2 of WAVE_TIME 2.8 across the
      // runs), with the pick recomputed for THIS viewport — the default-motion
      // number must include an active roll or it is not the default's cost
      R.fishClock = LAND.WAVE_EVERY * 3 + 0.2; R._waveEpoch = -1;
      R._prof = { foam: 0, tiles: 0, scroll: 0, frames: 0 };
      /* PAIRED, NOT MIN-OVER-MIN (the W0 follow-up — the gate flickered red
         on a busy machine). Each block times the pass and then its reference
         back to back, and the block's verdict is THEIR RATIO: whatever the
         host did in those few milliseconds it did to both halves of the
         pair. The gate reads the MEDIAN of 24 such ratios. The old statistic
         took the min of each series separately, so one lucky quiet block for
         the reference and an unlucky one for the pass moved the answer by
         the whole spread between them; a median of pairs is moved only by a
         slowdown that persists, which is what a regression is. Each block
         starts at its own point of the wave roll (the schedule is fixed, so
         run-to-run the same phases are sampled) and every block stays inside
         the 2.8s roll: start 0.2 + up to 1.98, plus 9 frames of 0.016. */
      let mOn = Infinity, mRef = Infinity; const ratios = [];
      for (let k = 0; k < 24; k++) {
        R.fishClock = LAND.WAVE_EVERY * 3 + 0.2 + (k % 12) * 0.18; R._waveEpoch = -1;
        const a = passMs(8) - base, r = refPass(8);
        mOn = Math.min(mOn, a); mRef = Math.min(mRef, r); ratios.push(a / r);
      }
      ratios.sort((a, b2) => a - b2);
      const on = mOn;
      const pr = R._prof; R._prof = null;
      out.waterRefMs = mRef;
      out.livingRel = (ratios[11] + ratios[12]) / 2;
      out.livingRelSpread = [ratios[2], ratios[21]];
      out.flushMs = base; out.frameOff = off; out.frameOn = on; out.newWork = on - off;
      out.foamMs = pr.foam / pr.frames; out.tilesMs = pr.tiles / pr.frames; out.scrollMs = pr.scroll / pr.frames; out.livingMs = on;
      // …and framed on the water, where the shore is dense: reported, not gated at 0.4
      R.centerOn(41 + 3.5, 8 + 3.5); R.draw(0.016);
      R.fishClock = LAND.WAVE_EVERY * 5 + 0.2; R._waveEpoch = -1;
      const onW = Math.min(passMs(60), passMs(60)) - base;
      out.waterFrame = onW; out.waterLivingMs = onW; out.waveInWaterFrame = !!R._wavePick;
      setT();
      /* A FEW FISH, STAGGERED, ON THE WATER WORTH FISHING. Thirty fish
         leaping in lockstep on the same 2.4s clock was the reported
         silliness, and the first fix over-corrected to a single leap per
         thirty seconds picked from the WHOLE map — so the chosen water was
         almost never the water on screen and the referee reported the fish
         had gone. The map now shows up to FISH_N leaps per FISH_EVERY
         seconds, drawn from the fishing water in view, each on its own
         offset inside the epoch so no two share a frame. What is pinned is
         unchanged in substance: never every eligible tile, never in
         lockstep, always a shoal whose stock is a real share of the best
         one’s, and rotating between them. Walk the epochs and check.
         (R._fishPick became R._fishPicks when the count went above one.) */
      const spots = R.fishSpots();
      out.spots = spots.length;
      const seen = {}; let offShoal = 0, poor = 0, tooMany = 0, sameFrame = 0;
      const resA = S.map.resAmount;
      let best = 0;
      for (let i = 0; i < resA.length; i++) if (MapGen.shoal(i % CFG.W, (i / CFG.W) | 0) && resA[i] > best) best = resA[i];
      for (let e = 0; e < 30; e++) {
        R.fishClock = e * LAND.FISH_EVERY + 0.2; R._fishEpoch = -1;
        R.draw(0);
        const picks = R._fishPicks || [];
        if (picks.length > (LAND.FISH_N | 0)) tooMany++;
        const offs = {};
        for (const pk of picks) {
          seen[pk[0] + ',' + pk[1]] = 1;
          if (!MapGen.shoal(pk[0], pk[1])) offShoal++;
          if (resA[pk[1] * CFG.W + pk[0]] < best * LAND.FISH_STOCK) poor++;
          const key = pk[2].toFixed(3);
          if (offs[key]) sameFrame++; offs[key] = 1;
        }
      }
      out.distinctPicks = Object.keys(seen).length;
      out.offShoal = offShoal; out.poor = poor; out.tooMany = tooMany; out.sameFrame = sameFrame;
      out.noLockstep = !/hf % 5 < 2|hf % 31 === 0/.test(R.drawLivingWater.toString());
      /* A WAVE IS AN EVENT, PARALLEL TO ITS SHORE. Walk the wave epochs the
         way the fish epochs are walked: every pick must lie on beach (land
         behind it never water, moat, mountain or hills; water in front of it
         always open water — i.e. the crest's PUSH axis is the shore normal),
         picks must rotate along the shore, and a roll is at most three short
         crests, never a coastline. */
      const wseen = {}; let wbad = 0, wsegs = 0, wsplit = 0, wover = 0, wrolls = 0;
      for (let e = 0; e < 40; e++) {
        R.fishClock = e * LAND.WAVE_EVERY + 0.2; R._waveEpoch = -1;
        R.draw(0);
        const wp = R._wavePick;
        if (!wp) continue;
        wrolls++;
        if (wp.segs.length > 3) wover++;
        if (wp.segs.length > 1) wsplit++;
        for (const sg of wp.segs) {
          wsegs++;
          wseen[Math.round(sg.x / 16) + ',' + Math.round(sg.y / 16)] = 1;
          const lx = (sg.x + sg.nx * 10) / TL | 0, ly = (sg.y + sg.ny * 10) / TL | 0;
          const lt = S.map.terrain[ly * CFG.W + lx];
          if (lt === T.WATER || lt === T.MOAT || lt === T.MOUNTAIN || lt === T.HILLS) wbad++;
          const wx2 = (sg.x - sg.nx * 10) / TL | 0, wy2 = (sg.y - sg.ny * 10) / TL | 0;
          if (S.map.terrain[wy2 * CFG.W + wx2] !== T.WATER) wbad++;
        }
      }
      out.waveRolls = wrolls; out.waveSegs = wsegs; out.waveBad = wbad;
      out.waveDistinct = Object.keys(wseen).length; out.waveSplits = wsplit; out.waveOversize = wover;
      /* THE LAND CLAMP, CHECKED AGAINST THE PIXELS. For a handful of epochs
         the frame is drawn twice at the same clock — wave off, wave on — and
         every pixel the wave changed must sit on a wet tile or on the DRAWN
         beach: shoreLayer painted there, and painted warm (sand, bone, lip
         are r>b; the shelf blue and wet rock are not). This reads the real
         bake, not the clamp's own geometry, so a clip that admits one grass
         or tree pixel fails here. */
      const LS = R.shoreLayer, Ld = LS.getContext('2d').getImageData(0, 0, LS.width, LS.height).data;
      const cw = R.cv.width, ch = R.cv.height, zd = R.cam.z * R.dpr;
      let wavePx = 0, dryPx = 0, clampedEpochs = 0;
      out.drySamples = [];
      const wasWA = LAND.WAVE_ALPHA, wasPaused = S.paused;
      S.paused = true;                         // and the scan stays inside the
      for (let e = 2; e < 26 && clampedEpochs < 6; e += 3) {   // roll's own box, so
        R.fishClock = e * LAND.WAVE_EVERY + 1.1; R._waveEpoch = -1e9;   // nothing else
        /* …and the WALL CLOCK stands still across the pair: smoke, critters
           and sparkle drift on performance.now even with the sim paused, and
           on a loaded host the gap between the two draws grew long enough
           for a passing critter to leave a few grass-coloured pixels in the
           diff — read as foam on dry land (8 px, once, under a full sweep) */
        const pnow = performance.now, tFix = pnow.call(performance);
        performance.now = () => tFix;
        let A;
        try {
          LAND.WAVE_ALPHA = 0; R.draw(0);                               // that animates
          A = R.g.getImageData(0, 0, cw, ch).data;                      // pollutes the diff
          LAND.WAVE_ALPHA = wasWA; R._waveEpoch = -1e9; R.draw(0);
        } finally { performance.now = pnow; LAND.WAVE_ALPHA = wasWA; }
        const wp2 = R._wavePick;
        if (!wp2) continue;
        const B = R.g.getImageData(0, 0, cw, ch).data;
        clampedEpochs++;
        const MK = R._waveMaskC, Md = MK ? MK.getContext('2d').getImageData(0, 0, MK.width, MK.height).data : null;
        const SC = R._waveScratchC, Sd = SC ? SC.getContext('2d').getImageData(0, 0, SC.width, SC.height).data : null;
        let sx0 = 1e9, sy0 = 1e9, sx1 = -1e9, sy1 = -1e9;
        for (const sg of wp2.segs) {
          sx0 = Math.min(sx0, sg.x - 56); sx1 = Math.max(sx1, sg.x + 56);
          sy0 = Math.min(sy0, sg.y - 56); sy1 = Math.max(sy1, sg.y + 56);
        }
        const py0 = Math.max(0, Math.floor((sy0 - R.cam.y) * zd)), py1 = Math.min(ch - 1, Math.ceil((sy1 - R.cam.y) * zd));
        const px0 = Math.max(0, Math.floor((sx0 - R.cam.x) * zd)), px1 = Math.min(cw - 1, Math.ceil((sx1 - R.cam.x) * zd));
        for (let py = py0; py <= py1; py++) for (let px2 = px0; px2 <= px1; px2++) {
          const o = (py * cw + px2) * 4;
          /* foam at WAVE_ALPHA moves a pixel by tens per channel; the ±1
             antialiasing flutter of wall-clock decor (chimney smoke drifts
             on real time even with the sim paused) is not the wave */
          if (Math.abs(A[o] - B[o]) + Math.abs(A[o + 1] - B[o + 1]) + Math.abs(A[o + 2] - B[o + 2]) < 8) continue;
          wavePx++;
          const wx2 = R.cam.x + px2 / zd, wy2 = R.cam.y + py / zd;
          /* the 3x3 world-px neighbourhood: a canvas pixel's footprint at
             this zoom is under a world pixel, and the nearest-neighbour
             blit can snap the clamp's edge by one — so a changed pixel
             passes if ANY neighbour within a world pixel is wet or drawn
             sand. Real escapes are whole crest chunks, pixels deep. */
          let ok2 = false;
          for (let dy2 = -1; dy2 <= 1 && !ok2; dy2++) for (let dx2 = -1; dx2 <= 1 && !ok2; dx2++) {
            const nx2 = (wx2 | 0) + dx2, ny2 = (wy2 | 0) + dy2;
            const tv2 = S.map.terrain[((ny2 / CFG.TILE) | 0) * CFG.W + ((nx2 / CFG.TILE) | 0)];
            if (tv2 === T.WATER || tv2 === T.MOAT) { ok2 = true; break; }
            const lo2 = (ny2 * LS.width + nx2) * 4;
            if (Ld[lo2 + 3] > 0 && Ld[lo2] > Ld[lo2 + 2]) { ok2 = true; break; }
          }
          if (ok2) continue;
          const tv = S.map.terrain[((wy2 / CFG.TILE) | 0) * CFG.W + ((wx2 / CFG.TILE) | 0)];
          const lo = ((wy2 | 0) * LS.width + (wx2 | 0)) * 4;
          dryPx++;
          if (out.drySamples.length < 10) {
            const mxx = (wx2 - wp2.mx0) | 0, myy = (wy2 - wp2.my0) | 0;
            const mA = (Md && mxx >= 0 && myy >= 0 && mxx < MK.width && myy < MK.height)
              ? Md[(myy * MK.width + mxx) * 4 + 3] : -1;
            const sA = (Sd && mxx >= 0 && myy >= 0 && mxx < SC.width && myy < SC.height)
              ? Sd[(myy * SC.width + mxx) * 4 + 3] : -1;
            out.drySamples.push({ e, w: [+wx2.toFixed(1), +wy2.toFixed(1)], t: tv, maskA: mA, scrA: sA,
              box: [wp2.mx0, wp2.my0, wp2.mw, wp2.mh],
              seg: [Math.round(wp2.segs[0].x), Math.round(wp2.segs[0].y), wp2.segs.length],
              shore: [Ld[lo], Ld[lo + 1], Ld[lo + 2], Ld[lo + 3]],
              a: [A[o], A[o + 1], A[o + 2]], b: [B[o], B[o + 1], B[o + 2]] });
          }
        }
      }
      S.paused = wasPaused;
      out.wavePx = wavePx; out.dryPx = dryPx; out.clampedEpochs = clampedEpochs;
      out.err = G.lastFrameError ? String(G.lastFrameError) : '';
    } catch (e) { out.thrown = String(e && e.stack || e); }
    return out;`);
  let v = await p.evaluate(lwFn);
  await p.close();
  /* ONE HONEST RETRY, the edit gates' rule (§18): a reading over the gate
     earns a second page, and the lower of the two stands. A real regression
     reads high both times; a page that met a storm does not. */
  /* the gate: the IN-SUITE WORST of four runs of this statistic on a quiet
     host (0.428 / 0.441 / 0.444 / 0.428, 2026-10-01) + 10%, the edit gates'
     rule. A real slowdown of the pass moves only the numerator and reads
     high on BOTH pages. Measured with a wrapper adding one-pixel fills to
     the pass: +79 fills (~11% more work) read 0.483 and passed, which is
     what ten percent of headroom means; +240 fills (~35%) read 0.602 on
     both pages and failed. */
  const WATER_REL = 0.49;
  if (!v.thrown && !(v.livingRel < WATER_REL)) {
    const p2 = await page();
    await p2.evaluate(() => (window.Assets && Assets.whenWorldIdle) ? Assets.whenWorldIdle() : null);
    const w = await p2.evaluate(lwFn);
    await p2.close();
    if (!w.thrown) v = Object.assign({}, v, { livingRel: Math.min(v.livingRel, w.livingRel), livingRetried: [v.livingRel, w.livingRel] });
  }
  const f2 = (n) => (n == null ? '?' : (+n).toFixed(3));
  ck('theDepthFieldIsDistanceToLand', !v.thrown && v.bad === 0 && v.shoreN > 50 && v.shoreOk === v.shoreN && v.max <= v.cap16,
    v.thrown || (v.shoreOk + '/' + v.shoreN + ' shore tiles inside the shore steps, max ' + v.max + '/16 (cap ' + v.cap16 + '), ' + v.bad + ' bad cells'));
  ck('andAMoatIsPinnedShallow', !v.thrown && v.moatD === 16, v.thrown || ('moat depth ' + v.moatD + '/16'));
  ck('theStepEdgesAreFittedToTheMap', !v.thrown && v.edges && v.edges.length === LAND_STEPS(v) - 1 && v.edges.every((e, i) => i === 0 || e > v.edges[i - 1])
    && v.edges[v.edges.length - 1] <= v.depthMax && v.edges[v.edges.length - 1] >= Math.min(v.depthMax, 4) - 1e-6,
    v.thrown || ('edges ' + JSON.stringify(v.edges) + ' for a deepest tile of ' + (v.depthMax || 0).toFixed(2)));
  ck('noStepEdgeFollowsTheTileGrid', !v.thrown && v.changes > 200 && v.onGrid <= v.changes * 0.25,
    v.thrown || (v.onGrid + ' of ' + v.changes + ' step changes on a tile boundary (the grid share is 1 in 8)'));
  ck('theRampShowsItsSteps', !v.thrown && v.bands.length >= 14,
    v.thrown || (v.bands.length + ' distinct steps painted of ' + LAND_STEPS(v) + ': ' + JSON.stringify(v.bands)));
  ck('ampZeroIsTheFlatBody', !v.thrown && v.tintedAtZero === 0, v.thrown || (v.tintedAtZero + ' ramp-coloured pixels at DEPTH_AMP 0'));
  ck('noShelfLeavesTheWaterOnAConcaveBay', !v.thrown && v.carved >= 1 && v.shelfOutside === 0,
    v.thrown || (v.shelfOutside + ' shelf pixels outside the body with ' + v.carved + ' inlets carved (' + v.shelfPxOnLand + ' on land-tile pixels inside it)'));
  /* THE BUDGET IS A RATIO NOW, AND IT MOVED — because the measurement
     changed under it, not the renderer. At 65fd88e this read 0.22ms and the
     ceiling was 0.4; the neighbouring check reported 0 WAVE ROLLS OVER 40
     EPOCHS in the same run, which is the tell: the wave strips had not
     decoded when the evaluate began, so drawLivingWater was being timed
     with no waves to draw. Once the asset probe order changed (the boot
     pass put terrain first and let world art settle) the strips are in by
     the time this runs — 40 rolls of 40 — and the pass pays its real cost,
     0.372-0.416ms in-suite over six runs. A 0.4 ceiling sits INSIDE that
     band, which is why it failed about one run in four. The honest number
     is the one with the art present; the gate is the worst of those + 10%,
     expressed against the same kind of reference §18 uses so it follows the
     code and not the hardware. The water-view figure stays a record only.
     In-suite the ratio is also the STEADIER statistic, which is the second
     reason to gate on it: over three runs it read 0.336 / 0.337 / 0.345
     (2.7% apart) while the milliseconds it divides read 0.374 / 0.377 /
     0.394 (5.3%) against a reference of 1.109-1.142ms.
     AND THEN THE SAME FAULT A THIRD TIME (2026-09-21, the §18 story in
     full): the blit-only reference here — its 4,000 hash rounds cost 0.03ms
     of its 1.14 — read 1.14ms on both hosts while the pass went from
     0.395ms to 0.45-0.47 on the new one, so the ratio read 0.388-0.409
     against a 0.38 gate on code that had not changed. The pass is 315
     one-pixel fills, seven rotated crests and 0.014ms of JavaScript, and a
     sprite blit at alpha is none of those. The reference is a twin of that
     histogram now (WREF, refPass above), flushed as the pass is, and read
     INTERLEAVED with it (eight blocks of fifteen frames each, alternating):
     four fresh pages on this host read 0.379-0.394, two in-suite runs
     0.402 / 0.386 against references of 1.004 / 0.988ms. The gate is the
     in-suite worst + 10%, as before.
     AND THEN THE STATISTIC (the W0 follow-up, 2026-10-01): the twin still
     matches the pass (per frame ~315 one-pixel fills, 3-6 blits, one
     stroke against WREF's 320 / 6 / 1), but in-suite the ratio had crept to
     0.43 against the 0.44 gate and flickered red on a busy host. The
     min-of-each-series ratio was the weak part — one lucky block for the
     reference and an unlucky one for the pass moved it by their whole
     spread. Each block's verdict is now the RATIO OF ITS OWN PAIR (pass then
     reference, back to back), the gate reads the median of 24 of them, a
     failing reading earns one retry on a fresh page (§18's rule), and the
     gate is the new statistic's in-suite worst + 10% (0.428 / 0.441 /
     0.444 / 0.428 → 0.49). */
  ck('theLivingWaterFitsItsBudget', !v.thrown && v.livingRel < WATER_REL,
    v.thrown || (f2(v.livingRel) + 'x the reference (gate ' + WATER_REL + 'x, median of 24 paired blocks' +
      (v.livingRetried ? ', retried: ' + v.livingRetried.map(f2).join(' / ') : '') + '); the whole living-water pass, raster included: ' + f2(v.livingMs) + 'ms on the town view at z1.5 golden hour against a ' + f2(v.waterRefMs) + 'ms reference (was ' + f2(v.frameOff) + 'ms before 1b–1d: delta ' + f2(v.newWork) + 'ms; recorded foam ' + f2(v.foamMs) + ' + tiles ' + f2(v.tilesMs) + '); ' + f2(v.waterLivingMs) + 'ms on the water view; a flush alone ' + f2(v.flushMs) + 'ms'));
  ck('aFewFishStaggeredOnTheWaterWorthFishing',
    !v.thrown && v.noLockstep && v.spots > 1 && v.distinctPicks > 1 && v.offShoal === 0 && v.poor === 0
      && v.tooMany === 0 && v.sameFrame === 0 && !v.err,
    v.thrown || v.err || (v.spots + ' spots worth fishing, ' + v.distinctPicks + ' different ones chosen over 30 leaps, ' +
      v.offShoal + ' off a shoal, ' + v.poor + ' below the stock floor, ' + v.tooMany + ' epochs over the FISH_N cap, ' +
      v.sameFrame + ' sharing a frame'));
  ck('aWaveRollsOnItsBeachParallelAndRare',
    !v.thrown && v.waveRolls > 10 && v.waveBad === 0 && v.waveOversize === 0 && v.waveDistinct > 4 && v.waveInWaterFrame === true && !v.err,
    v.thrown || v.err || (v.waveRolls + ' rolls over 40 epochs (' + v.waveSegs + ' crests, ' + v.waveSplits +
      ' split on curves), ' + v.waveDistinct + ' distinct stretches, ' + v.waveBad +
      ' with rock/moat behind or no open water in front; wave live in the water-view budget frame: ' + v.waveInWaterFrame));
  ck('andNoFoamPixelEscapesTheBeach',
    !v.thrown && v.clampedEpochs >= 3 && v.wavePx > 200 && v.dryPx === 0 && !v.err,
    v.thrown || v.err || (v.wavePx + ' wave pixels over ' + v.clampedEpochs +
      ' rolls diffed against the same frame without the wave; ' + v.dryPx +
      ' landed past the drawn beach (grass, trees or rock)' +
      (v.dryPx ? ' — first offenders ' + JSON.stringify(v.drySamples) : '')));
  Object.assign(res, { _water: { livingPassRel: f2(v.livingRel), waterRefMs: f2(v.waterRefMs), livingPassMs: f2(v.livingMs), livingPassBeforeMs: f2(v.frameOff), motionDeltaMs: f2(v.newWork),
    recordedFoamMs: f2(v.foamMs), recordedTilesMs: f2(v.tilesMs), waterViewPassMs: f2(v.waterLivingMs), flushMs: f2(v.flushMs) } });
}
function LAND_STEPS(v) { return 16; }

/* ---- 19b. A FROZEN FRAME IS A STILL FRAME ----
   The foam pairs above compare two draws at one clock, which holds only if
   nothing in the draw rolls dice per CALL. A wandering critter re-rolled its
   heading on every draw while its turn window was open, so at dt 0 the
   second draw could face it the other way: CI run 218 (build 165) read 9
   "foam" pixels on dry grass at (1424, 316), the same pair's own scan box,
   once, alone, and a critter planted there failed the pairs half the time on
   build 164 as on 165. The heading is re-rolled once per window now. Plant
   one in its window at that pixel, answer Math.random 0.1 for one draw and
   0.9 for the next: not one byte may move. The control: the same frame with
   no critter in it differs, so the probe can see him.
   AND THE BUTTERFLY AND THE FLOCK (build 180's branch sweep: resource-front's
   two draws at one clock differed by 14-288 pixels over a forager, crowd and
   alone): both added their bob to their position once a CALL, not once a
   second, so at dt 0 each draw moved them (and at 120 Hz they bobbed twice as
   fast as at 60), and the butterfly re-rolled its heading on every draw of
   its turn window. The bob is a speed times dt now and the heading turns once
   a window. Planted beside the fox, a butterfly in its window and a flock:
   not one byte moves, and each of the three is seen on its own. */
{
  const p = await page();
  await p.evaluate(() => (window.Assets && Assets.whenWorldIdle) ? Assets.whenWorldIdle() : null);
  const v = await p.evaluate(new Function(boot + `
    const out = {};
    try {
      R.centerOn(41 + 3.5, 8 + 3.5);
      for (let k = 0; k < 12; k++) R.draw(0.016);          // the lazy work settles first
      const fox = () => ({ kind: 'critter', sub: 'fox', x: 44.5, y: 9.95, homeX: 44, homeY: 8, vx: 0.3, vy: 0,
        t: 2, ttl: 6, ph: (Math.PI / 2 + 2 * Math.PI) / 3.1 - 2, face: 1, state: 'wander' });   // sin = 1: in the window
      const fly = () => ({ kind: 'fly', x: 42.6, y: 10.7, vx: 0.2, vy: 0.1, t: 2, ttl: 10,
        ph: (Math.PI / 2 + 2 * Math.PI) / 2.3 - 2, col: '#e8d070' });                          // in its turn window
      const flock = () => ({ kind: 'flock', x: 46.2, y: 11.6, dir: 1, vx: 1.5, vy: 0.1, t: 2, ttl: 7, ph: -1, n: 4 });
      R.ambientT = 1e9; R.smokeT = 1e9;                     // nothing new is spawned
      /* AND A FOOTING FINISHED IN A FRAME IS DRAWN WHOLE IN IT (build 207): the
         footings are measured a step at a time now, and the frame that finished
         one laid its hedge (F.back / F.front) but not its ground (laid before
         the step ran) — CI's runner, slow enough to leave a step for the frozen
         draws, read 11,281 bytes moved. Every footing is left to measure here, so
         the first frozen draw finishes them on any machine. */
      if (window.Footing && Footing._c) { Footing._c.clear(); Footing._q.length = 0; Footing._qs.clear(); Footing._job = null; }
      const pnow = performance.now, tFix = pnow.call(performance), mr = Math.random;
      const grab = () => R.g.getImageData(0, 0, R.cv.width, R.cv.height).data;
      const diff = (X, Y) => { let n = 0; for (let i = 0; i < X.length; i++) if (X[i] !== Y[i]) n++; return n; };
      performance.now = () => tFix;
      let A, B, E, F = {};
      try {
        R.ambient = [fox(), fly(), flock()];
        Math.random = () => 0.1; R.draw(0); A = grab();
        Math.random = () => 0.9; R.draw(0); B = grab();
        R.ambient = []; R.draw(0); E = grab();
        for (const [k, mk] of [['fox', fox], ['fly', fly], ['flock', flock]]) { R.ambient = [mk()]; R.draw(0); F[k] = diff(grab(), E); }
        R.ambient = [];
      } finally { performance.now = pnow; Math.random = mr; }
      out.moved = diff(A, B); out.seen = diff(A, E); out.each = F;
    } catch (e) { out.thrown = String(e && e.stack || e); }
    return out;`));
  await p.close();
  ck('aFrozenFrameIsAStillFrame', !v.thrown && v.seen > 0 && v.moved === 0 && v.each && v.each.fox > 0 && v.each.fly > 0 && v.each.flock > 0,
    v.thrown || (v.moved + ' bytes moved between two draws at one clock with a wandering critter and a butterfly in their ' +
      'turn windows and a flock overhead (Math.random 0.1, then 0.9); they are ' + v.seen + ' bytes of the frame (fox ' +
      v.each.fox + ', butterfly ' + v.each.fly + ', flock ' + v.each.flock + ')'));
}

/* ---- 21. THE RAMP, THE BATHYMETRY AND THE SANDBARS ----
   The ramp is EVEN, which is the whole reason it was rebuilt in OKLab:
   adjacent steps differ by roughly equal LIGHTNESS. Bunch the steps and
   the eye reads the few big jumps as bands and ignores the rest — which
   is exactly how the first cut of this ramp failed, sixteen steps that
   read as four. water[1] and water[2] must still land ON the ramp so
   every other water reference in the world matches it, and nothing in it
   may be lighter than its own shallow end (near-white belongs to the
   glints, not the body).

   The floor is a LANDFORM, not a contour map of the coast: the warp must
   actually move most of the water off the plain distance, come out
   identical on a second derive, and still leave land-adjacent water
   inside the shore steps so a beach reads as a beach. And every gameplay
   shoal rides a bar cut INTO the field, never painted over it. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const out = {};
    try {
      // ---- R1: the ramp, measured in OKLab on the shipped hexes ----
      const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
      const okL = (hx) => {
        const r = lin(parseInt(hx.slice(1, 3), 16) / 255), g2 = lin(parseInt(hx.slice(3, 5), 16) / 255), b = lin(parseInt(hx.slice(5, 7), 16) / 255);
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g2 + 0.0514459929 * b);
        const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g2 + 0.1073969566 * b);
        const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g2 + 0.6299787005 * b);
        return 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      };
      const DR = ART.PALETTE.deep, Ls = DR.map(okL), dd = [];
      for (let i = 1; i < Ls.length; i++) dd.push(Ls[i - 1] - Ls[i]);
      out.n = DR.length;
      out.minD = Math.min.apply(null, dd); out.maxD = Math.max.apply(null, dd);
      out.ratio = out.maxD / out.minD;
      out.monotone = dd.every(x => x > 0);
      out.w1 = DR.indexOf(ART.PALETTE.water[1]); out.w2 = DR.indexOf(ART.PALETTE.water[2]);
      out.shallowestIsLightest = Ls.every(l => l <= Ls[0] + 1e-9);
      // ---- R2: the bathymetry ----
      const W = CFG.W, H = CFG.H, terr = S.map.terrain, wet = t => t === T.WATER || t === T.MOAT;
      const snap = () => { R._depthKey = ''; return Array.from(R.waterDepth()); };
      const shipped = snap(), again = snap();
      out.deterministic = shipped.every((x, i) => x === again[i]);
      const sv = LAND.SLOPE_VAR, ba = LAND.BAR_AMP, sb = LAND.SHOAL_BAR;
      // the shipped field is the PLAIN distance: the warp is off in
      // production (it read as blotches) and the size-aware banding carries
      // the variation instead. The dials must still work when turned up.
      LAND.SLOPE_VAR = 0.55; LAND.BAR_AMP = 0.9;
      const warped = snap();
      LAND.SLOPE_VAR = sv; LAND.BAR_AMP = ba; LAND.SHOAL_BAR = 0;
      const noBar = snap();                       // shipped, bars off
      LAND.SHOAL_BAR = sb;
      const bars = snap();                        // …and the shipped field again
      let water = 0, moved = 0;
      for (let i = 0; i < bars.length; i++) { if (!wet(terr[i])) continue; water++; if (Math.abs(warped[i] - shipped[i]) >= 8) moved++; }
      out.water = water; out.movedPct = Math.round(moved * 1000 / Math.max(1, water)) / 10;
      out.shippedIsFlat = LAND.SLOPE_VAR === 0 && LAND.BAR_AMP === 0;
      // ---- R3: the sandbars ----
      let shoals = 0, barred = 0, cells = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (MapGen.shoal(x, y)) { shoals++; if (bars[i] < noBar[i] || bars[i] <= 8) barred++; }
        if (wet(terr[i]) && bars[i] < noBar[i]) cells++;
      }
      out.shoals = shoals; out.barred = barred; out.barCells = cells;
    } catch (e) { out.thrown = String(e && e.stack || e); }
    return out;`));
  await p.close();
  ck('theRampIsPerceptuallyEven', !v.thrown && v.n >= 15 && v.ratio <= 1.5 && v.monotone && v.shallowestIsLightest,
    v.thrown || (v.n + ' steps, lightness delta ' + (v.minD || 0).toFixed(4) + '–' + (v.maxD || 0).toFixed(4) +
      ', max/min ' + (v.ratio || 0).toFixed(2) + ' (pin ≤ 1.5)'));
  ck('andTheWorldsOtherBluesLandOnIt', !v.thrown && v.w1 >= 0 && v.w2 >= 0,
    v.thrown || ('water[1] at step ' + v.w1 + ', water[2] at step ' + v.w2));
  ck('theWarpDialsStillWorkThoughTheyShipOff', !v.thrown && v.movedPct >= 25 && v.deterministic && v.shippedIsFlat,
    v.thrown || (v.movedPct + '% of ' + v.water + ' water cells move when SLOPE_VAR/BAR_AMP are turned up' +
      (v.deterministic ? ', identical on a second derive' : ', NOT DETERMINISTIC') +
      (v.shippedIsFlat ? '; the shipped field is the plain distance' : '; SHIPPED FIELD IS WARPED')));

  ck('everyShoalRidesASandbar', !v.thrown && v.shoals > 5 && v.barred === v.shoals && v.barCells >= v.shoals * 3,
    v.thrown || (v.barred + '/' + v.shoals + ' shoals shallowed, ' + v.barCells + ' cells raised by the bars'));
}

/* ---- 21b. THE FADE'S THREE MODES (rule 5 as amended twice) ----
   Steps is the byte-pinned incumbent (every other water check runs on it).
   SMOOTH must actually fade — many more distinct body colours than the
   ramp has steps — and DITHER must fade while staying QUANTIZED: lots of
   mixing, yet every body pixel still one of the sixteen ramp colours.
   All three bake without error and swap live through the bench dial. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(boot + `
    const out = {};
    try {
      const W = CFG.W, H = CFG.H, TL = CFG.TILE, terr = S.map.terrain;
      const wet = t => t === T.WATER || t === T.MOAT;
      const g = () => R.terrainCache.getContext('2d');
      const countBody = () => {
        const gg = g(), seen = new Set(); let cells = 0;
        for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
          const i = y * W + x;
          // interior by the painter's own rule (all EIGHT neighbours wet):
          // a diagonal-shore tile is painted under the body clip, and the
          // grass floor showing past the traced line is not body colour
          let interior = wet(terr[i]);
          for (let oy = -1; oy <= 1 && interior; oy++) for (let ox = -1; ox <= 1; ox++)
            if (!wet(terr[i + oy * W + ox])) { interior = false; break; }
          if (!interior) continue;
          cells++;
          const d = gg.getImageData(x * TL + 4, y * TL + 4, 1, 1).data;
          seen.add(d[0] + ',' + d[1] + ',' + d[2]);
          const d2 = gg.getImageData(x * TL + 20, y * TL + 12, 1, 1).data;
          seen.add(d2[0] + ',' + d2[1] + ',' + d2[2]);
        }
        return { seen, cells };
      };
      const bake = (mode) => { LAND.WATER_FADE = mode; R.rebakeAll(); while (R.tickBake(1e9)) {} return countBody(); };
      const sm = bake(2); out.smoothColours = sm.seen.size; out.cells = sm.cells;
      const di = bake(1); out.ditherColours = di.seen.size;
      const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)].join(',');
      const ramp = new Set(R._deepCols().fill.map(hex));
      let off = 0; for (const c of di.seen) if (!ramp.has(c)) off++;
      out.ditherOffRamp = off;
      bake(0);
      out.err = G.lastFrameError ? String(G.lastFrameError).slice(0, 200) : '';
    } catch (e) { out.thrown = String(e && e.message || e).slice(0, 300); }
    return out;`));
  await p.close();
  ck('theSmoothFadeActuallyFades', !v.thrown && v.cells > 40 && v.smoothColours > 40 && !v.err,
    v.thrown || v.err || (v.smoothColours + ' distinct body colours over ' + v.cells + ' interior water cells (the ramp itself has 16)'));
  ck('andTheWideDitherFadesWhileStayingQuantized', !v.thrown && v.ditherColours >= 8 && v.ditherColours <= 16 && v.ditherOffRamp === 0,
    v.thrown || (v.ditherColours + ' body colours, ' + v.ditherOffRamp + ' off the ramp'));
}

/* ---- 20. THE DEEP RAMP ACROSS MAP SIZES (the Overhaul, Part 0) ----
   The deep steps are fitted per MAP, never per region: the darkest step
   must actually be painted in the largest body on every map size, and a
   small pond — three or four tiles of water — must still show at least
   three steps, because the shore steps are absolute. Both are measured
   from the baked cache, not from the field. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(`
    const out = { sizes: {} };
    try {
      const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const DR = ART.PALETTE.deep.map(hex), NC = DR.length;
      for (const [seed, size] of [['verify7', 'medium'], ['verify7', 'large'], ['verify7', 'xlarge'], ['scenes1', 'large'], ['pond1', 'xlarge']]) {
        Boot.force(); LAND.WATER_FADE = 0; G.newGame(seed, 'moderate', size); Screens._demo = false; Screens.show('playing'); S.paused = true;
        for (let i = 0; i < S.map.explored.length; i++) { S.map.explored[i] = 1; if (S.map.seenTerrain) S.map.seenTerrain[i] = S.map.terrain[i]; }
        R.rebakeAll(); while (R.tickBake(1e9)) {}
        const W = CFG.W, H = CFG.H, TL = CFG.TILE, terr = S.map.terrain, wet = t => t === T.WATER || t === T.MOAT;
        const g = R.terrainCache.getContext('2d'), img = g.getImageData(0, 0, W * TL, H * TL).data, RW = W * TL;
        const stepAt = (px, py) => { const o = (py * RW + px) * 4; for (let b = 0; b < NC; b++) if (img[o] === DR[b][0] && img[o + 1] === DR[b][1] && img[o + 2] === DR[b][2]) return b; return -1; };
        const seen = new Set(); let heart = 0;
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { if (!wet(terr[y * W + x])) continue;
          for (let cy = 2; cy < TL; cy += 4) for (let cx = 2; cx < TL; cx += 4) { const b = stepAt(x * TL + cx, y * TL + cy); if (b >= 0) seen.add(b); if (b === NC - 1) heart++; } }
        // the smallest region of three or more cells: how many steps does it show?
        const regs = R.waterRegions().filter(r => r.cells.length >= 3).sort((a, b) => a.cells.length - b.cells.length);
        let pondSteps = null, pondN = 0;
        if (regs.length) { const ps = new Set(); for (const c of regs[0].cells) { const x = c % W, y = (c / W) | 0; for (let cy = 2; cy < TL; cy += 4) for (let cx = 2; cx < TL; cx += 4) { const b = stepAt(x * TL + cx, y * TL + cy); if (b >= 0) ps.add(b); } } pondSteps = ps.size; pondN = regs[0].cells.length; }
        out.sizes[seed + '/' + size] = { dims: W + 'x' + H, deepest: +R._depthMax.toFixed(2), steps: seen.size, heartPx: heart, pondCells: pondN, pondSteps };
      }
    } catch (e) { out.thrown = String(e && e.stack || e); }
    return out;`));
  await p.close();
  const S2 = v.sizes || {};
  const every = Object.values(S2);
  ck('theHeartAppearsInTheLargestBodyOnEverySize', !v.thrown && every.length === 5 && every.every(s => s.heartPx > 0 && s.steps >= 12),
    v.thrown || Object.entries(S2).map(([k, s]) => k + ': ' + s.steps + ' steps, heart ' + s.heartPx + ' cells, deepest ' + s.deepest).join('; '));
  ck('andASmallPondStillShowsItsShoreSteps', !v.thrown && every.length === 5 && every.every(s => s.pondSteps == null || s.pondSteps >= 3),
    v.thrown || Object.entries(S2).map(([k, s]) => k + ': pond of ' + s.pondCells + ' cells shows ' + s.pondSteps + ' steps').join('; '));
}

/* ---- 22. A MISSING PALETTE RAMP MAY NOT KILL THE BAKE ----
   Reported from a real phone on a day-90 save: no trees, rocks, berries or
   gold anywhere, black unpainted tiles, chrome smeared at the edges. The
   cause was not the art — it was a browser holding a CACHED OLDER
   js/artstyle.js beside a fresh js/render.js (the script tags carried no
   version, so the two files cache independently). paintWater read
   ART.PALETTE.deep bare, threw a TypeError inside the terrain bake, and a
   bake that throws dies mid-plan: every step after the water — the cover,
   the rocks, the decals, the shore — never ran.

   So: a missing ramp degrades to the flat body this code drew before the
   ramp existed. One layer stands down; the map still paints. index.html
   versions its script tags now as well, but a renderer that dies on a
   missing palette entry is a fault in its own right. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(`
    const out = {};
    try {
      Boot.force();
      delete ART.PALETTE.deep;                 // the stale artstyle.js
      R._deepC = null;
      G.newGame('scenes1', 'moderate', 'large');
      Screens._demo = false; Screens.show('playing'); S.paused = true;
      for (let i = 0; i < S.map.explored.length; i++) { S.map.explored[i] = 1; if (S.map.seenTerrain) S.map.seenTerrain[i] = S.map.terrain[i]; }
      R.terrainCache = null;
      R.rebakeAll(); while (R.tickBake(1e9)) {}
      out.baked = true;
      const W = CFG.W, H = CFG.H, TL = CFG.TILE, terr = S.map.terrain;
      const c = R.terrainCache, g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data;
      let unpainted = 0, painted = 0, forest = 0, flat = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const o = ((y * TL + 16) * c.width + x * TL + 16) * 4;
        if (d[o + 3] === 0 || (d[o] < 20 && d[o + 1] < 20 && d[o + 2] < 20)) unpainted++; else painted++;
        if (terr[y * W + x] !== T.FOREST || forest >= 24) continue;
        forest++;
        let varied = 0;
        for (let py = 4; py < TL - 4; py += 5) for (let px = 4; px < TL - 4; px += 5) {
          const o2 = ((y * TL + py) * c.width + x * TL + px) * 4;
          if (Math.abs(d[o2] - d[o]) > 8 || Math.abs(d[o2 + 1] - d[o + 1]) > 8) varied++;
        }
        if (!varied) flat++;
      }
      out.unpainted = unpainted; out.painted = painted; out.forest = forest; out.flatForest = flat;
      R.cam.z = 1.5; const tc = Bld.tcOf('P'); if (tc) R.centerOn(tc.x + 0.5, tc.y + 0.5);
      R.draw(0.016); out.drew = true;
      out.err = G.lastFrameError ? String(G.lastFrameError).slice(0, 200) : '';
    } catch (e) { out.thrown = String(e && e.message || e).slice(0, 300); }
    return out;`));
  await p.close();
  ck('aStalePaletteDegradesInsteadOfKillingTheBake',
    !v.thrown && v.baked && v.drew && v.unpainted === 0 && v.painted > 500 && v.forest > 5 && v.flatForest === 0 && !v.err,
    v.thrown || (v.painted + ' tiles painted, ' + v.unpainted + ' unpainted, ' + v.forest + ' forest tiles checked with ' +
      v.flatForest + ' missing their trees' + (v.err ? ' — frame error ' + v.err : '')));
}

/* ---- 23. NOTHING IS DRAWN IN THE BLACK ----
   Reported from a real day-17 phone game, with a photograph: a dashed grey
   line standing in the off-map void to the left of the map. It was the base
   waterline — white foam at a low alpha over #0d0b08 reads as exactly that
   dash — drawn along the traced coast where the coast runs out onto the rim.

   The outer ring of tiles is off-map void. MapGen.onBoard says where the
   RULES end and R.boardPx where the PICTURE does, and the two halves of the
   promise are measured here together:

     • nothing is PASSABLE out there, for any owner, in either domain;
     • and nothing is DRAWN out there, at any camera, at any moment.

   The second half is the one that keeps breaking, because the layers that
   break it are the ones drawn from GEOMETRY rather than from tiles — a
   traced loop runs wherever the water does, and a clamp to 1…W-2 has nothing
   to clamp. Three of them were live when this was written: the foam line and
   its wave roll (both cut to R.boardPx now), the ambient birds and critters
   (culled on onBoard, never inB — inB INCLUDES the rim — and clipped besides,
   since a flock trails wings past its own tile), and the water sparkle, whose
   offset came out of a SIGNED shift of an unsigned hash and so could place
   itself a tile ABOVE its own water.

   The last check is the control: one monkey-patch of R.boardPx widens every
   guard at once, and the void must light up. Without it a silent failure of
   the probe itself — a camera that never sees the rim, a world with no coast
   on it — would read as a pass forever. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(`
    const out = { rows: [], control: null, thrown: '' };
    // every bright pixel in the four off-board bands, over a walk of the rim
    // at several zooms and several seconds of animation. The band stops one
    // pixel short of the boundary: at a fractional zoom that pixel straddles
    // the board edge and carries honest board content.
    const sweep = () => {
      const TL = CFG.TILE, W = CFG.W, H = CFG.H, cv = R.cv, g = R.g;
      let worst = 0, where = '';
      const cams = [[1.5, H / 2], [W - 2.5, H / 2], [W / 2, 1.5], [W / 2, H - 2.5]];
      for (const [cx, cy] of cams) for (const z of [1.7, 1.0]) {
        R.cam.z = z; R.centerOn(cx, cy);
        const Z = R.cam.z * R.dpr;
        const bands = [[0, 0, Math.floor((TL - R.cam.x) * Z) - 1, cv.height],
                       [Math.ceil(((W - 1) * TL - R.cam.x) * Z) + 1, 0, cv.width, cv.height],
                       [0, 0, cv.width, Math.floor((TL - R.cam.y) * Z) - 1],
                       [0, Math.ceil(((H - 1) * TL - R.cam.y) * Z) + 1, cv.width, cv.height]]
          .map(q => [Math.max(0, q[0]), Math.max(0, q[1]), Math.min(cv.width, q[2]), Math.min(cv.height, q[3])])
          .filter(q => q[2] > q[0] && q[3] > q[1]);
        if (!bands.length) continue;
        for (let step = 0; step < 12; step++) {
          R.draw(step === 0 ? 0.016 : 1.7);
          for (const q of bands) {
            const d = g.getImageData(q[0], q[1], q[2] - q[0], q[3] - q[1]).data;
            let n = 0;
            for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) n++;
            if (n > worst) { worst = n; where = 'cam(' + cx.toFixed(0) + ',' + cy.toFixed(0) + ') z' + z + ' t' + step; }
          }
        }
      }
      return { worst, where };
    };
    const arm = (seed, size) => {
      Boot.force(); G.newGame(seed, 'moderate', size);
      Screens._demo = false; Screens.show('playing'); S.paused = true;
      S.day = 5; S.dayT = 0;                       // mid-day: the dusk tint never lifts the void
      for (let i = 0; i < S.map.explored.length; i++) { S.map.explored[i] = 1; if (S.map.seenTerrain) S.map.seenTerrain[i] = S.map.terrain[i]; }
      G.updateVisibility(); if (G.vis) G.vis.fill(1);   // the living water only draws where it is SEEN
      R.rebakeAll(); while (R.tickBake(1e9)) {}
    };
    try {
      for (const w of [['verify7', 'xlarge'], ['scenes1', 'large'], ['void1', 'medium']]) {
        arm(w[0], w[1]);
        const TL = CFG.TILE, W = CFG.W, H = CFG.H;
        let rimWet = 0, openRim = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (x !== 0 && y !== 0 && x !== W - 1 && y !== H - 1) continue;
          const t = S.map.terrain[y * W + x];
          if (t === T.WATER || t === T.MOAT) rimWet++;
          for (const o of ['P', 'A', 'R', 'W']) for (const dm of ['land', 'water'])
            if (Path.passable(x, y, o, dm)) openRim++;
        }
        const sw = sweep();
        out.rows.push({ world: w[0] + '/' + w[1], kind: S.map.landform + '/' + S.map.variant,
                        dims: W + 'x' + H, rimWet, openRim, bright: sw.worst, where: sw.where });
      }
      // THE CONTROL: widen the board and every guard stands down at once
      arm('scenes1', 'large');
      const real = R.boardPx;
      R.boardPx = () => ({ x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 });
      R._foamKey = '';                              // the foam geometry is cached by water key
      out.control = sweep().worst;
      R.boardPx = real; R._foamKey = '';
    } catch (e) { out.thrown = String(e && e.stack || e).slice(0, 400); }
    return out;`));
  await p.close();
  const rows = v.rows || [], say = rows.map(r => r.world + ' (' + r.kind + ', ' + r.rimWet + ' wet rim tiles): '
    + r.bright + ' bright px' + (r.where ? ' @' + r.where : '') + ', ' + r.openRim + ' passable rim states').join('; ');
  ck('theBlackBeyondTheBoardIsNeverPassable',
    !v.thrown && rows.length === 3 && rows.every(r => r.openRim === 0), v.thrown || say);
  ck('andNothingIsEverDrawnOutThere',
    !v.thrown && rows.length === 3 && rows.every(r => r.bright === 0), v.thrown || say);
  ck('andTheProbeCanActuallySeeALeak',
    !v.thrown && v.control > 0, v.thrown || ('control run painted ' + v.control + ' px in the void'));
}

/* ---- 23b. …AND NOT A CARCASS EITHER ----
   Seen in a recording of the Animal Strife: two wolves killed on the last
   row of the map, their carcasses and blood hanging half a tile over the
   black below it. A corpse lies where the beast FELL — a float anywhere in
   its tile — and the pass drew a TL box round that point with no board
   clip, the same geometry-drawn shape every earlier leak had. A dark pool
   on #0d0b08 never trips the bright-pixel probe above, so this one
   measures CHANGE instead: each edge is drawn twice at a frozen clock, with
   its corpses and without, and any pixel of the off-board band that differs
   is a carcass in the void. The control widens R.boardPx (the clip's own
   source) and must see them. ---- */
{
  const p = await page();
  const v = await p.evaluate(new Function(`
    const out = { leak: -1, control: -1, onBoard: -1, thrown: '' };
    try {
      Boot.force(); G.newGame('void1', 'moderate', 'medium');
      Screens._demo = false; Screens.show('playing'); S.paused = true;
      S.day = 5; S.dayT = 0;
      for (let i = 0; i < S.map.explored.length; i++) { S.map.explored[i] = 1; if (S.map.seenTerrain) S.map.seenTerrain[i] = S.map.terrain[i]; }
      G.updateVisibility(); if (G.vis) G.vis.fill(1);
      R.rebakeAll(); while (R.tickBake(1e9)) {}
      const TL = CFG.TILE, W = CFG.W, H = CFG.H, cv = R.cv, g = R.g;
      // two beasts per edge, each fallen at the outer lip of its own tile
      const fallen = [];
      for (const k of ['wolf', 'bear']) {
        const o = k === 'wolf' ? -3 : 3;
        fallen.push({ x: W / 2 + o, y: H - 2 + 0.97, kind: k, day: S.day },
                    { x: W / 2 + o, y: 1.03, kind: k, day: S.day },
                    { x: 1.03, y: H / 2 + o, kind: k, day: S.day },
                    { x: W - 2 + 0.97, y: H / 2 + o, kind: k, day: S.day });
      }
      const realNow = performance.now.bind(performance), t0 = realNow();
      const measure = () => {
        let leak = 0, onBoard = 0;
        const cams = [[W / 2, H - 2.5], [W / 2, 1.5], [1.5, H / 2], [W - 2.5, H / 2]];
        for (const [cx, cy] of cams) for (const z of [1.7, 2.4]) {
          R.cam.z = z; R.centerOn(cx, cy);
          const Z = R.cam.z * R.dpr;
          const bx0 = Math.floor((TL - R.cam.x) * Z) - 1, by0 = Math.floor((TL - R.cam.y) * Z) - 1;
          const bx1 = Math.ceil(((W - 1) * TL - R.cam.x) * Z) + 1, by1 = Math.ceil(((H - 1) * TL - R.cam.y) * Z) + 1;
          const shot = (corpses) => { S.corpses = corpses; R.draw(0); return g.getImageData(0, 0, cv.width, cv.height).data; };
          const a = shot(fallen.map(c => Object.assign({}, c))), b = shot([]);
          for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
            const i = (y * cv.width + x) * 4;
            if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) continue;
            const off = x < bx0 || x > bx1 || y < by0 || y > by1;
            if (off) leak++; else onBoard++;
          }
        }
        return { leak, onBoard };
      };
      performance.now = () => t0;                  // the pair is one moment
      try {
        const m = measure(); out.leak = m.leak; out.onBoard = m.onBoard;
        const real = R.boardPx;
        R.boardPx = () => ({ x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 });
        out.control = measure().leak;
        R.boardPx = real;
      } finally { performance.now = realNow; }
    } catch (e) { out.thrown = String(e && e.stack || e).slice(0, 400); }
    return out;`));
  await p.close();
  ck('noCarcassLiesInTheBlack',
    !v.thrown && v.leak === 0 && v.onBoard > 0,
    v.thrown || (v.leak + ' carcass px off the board, ' + v.onBoard + ' on it'));
  ck('andTheCarcassProbeCanSeeOne',
    !v.thrown && v.control > 0, v.thrown || ('control run left ' + v.control + ' carcass px in the void'));
}

console.log(JSON.stringify(res, null, 1));
console.log(fails.length ? 'FAILURES: ' + fails.join(', ') : 'ALL LAND CHECKS PASS');
await b.close();
process.exit(fails.length ? 1 : 0);
