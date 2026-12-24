// Run from the root with node tests/crisp-landscape.mjs.
// Check the actual installed sprites, including the opposite layouts.
// A doubled or smoothed 1x letter grid is not native 2x artwork.
import assert from 'node:assert/strict';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const { chromium } = pw;

const browser=await chromium.launch({args:['--allow-file-access-from-files']});
try {
  const p=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,r=>r.abort());
  await p.goto(new URL('../index.html?tiers=1',import.meta.url).href,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.Screens && Screens.current==='title',null,{timeout:60000});
  const counts=await p.evaluate(async()=>{
    await Assets.whenTreesIdle();
    await Assets.whenIdle(); // Coalesced forest, gold and orchard tile install
    Boot.force();
    G.newGame('2011','moderate','medium');
    Screens.show('playing');
    S.paused=true;
    await Assets.whenIdle();
    R.rebuildTerrain();
    const result={};
    function inspect(key,canvas,w,h,density=2) {
      const width=w*density,height=h*density;
      if(!canvas || canvas.width!==width || canvas.height!==height) throw Error(key+' wrong density or footprint');
      const data=new Uint32Array(canvas.getContext('2d').getImageData(0,0,width,height).data.buffer);
      let detail=0, pixels=0;
      for(let y=0;y+1<height;y+=2) for(let x=0;x+1<width;x+=2) {
        const i=y*width+x, j=i+width;
        if(!(data[i]|data[i+1]|data[j]|data[j+1]))continue;
        pixels++;
        if(data[i]!==data[i+1] || data[i]!==data[j] || data[i]!==data[j+1])detail++;
      }
      if(!pixels || detail/pixels<.13)throw Error(key+' has too few independent samples '+detail+'/'+pixels);
      result[key]=(result[key]||0)+1;
    }
    // Wood stays at its shipped native 1x floor until crowns and all
    // matching fire, felling and occlusion states can move together.
    for(const [key,n] of Object.entries(Assets.treeCounts)){
      if(!/^(dome|conifer|wide|tall|lobed|lean|birch|fir)-/.test(key))continue;
      const trees=Assets._muted(key);
      if(!trees || trees.length<n)throw Error('Incomplete wood catalogue '+key);
      for(const c of trees)inspect('wood',c,c.width,c.height,1);
    }
    for(const key of ['stone-l','stone-s','gold-l','berry-s','bramble-s','bramble-m','bramble-l','orchard-l','orchard-s']){
      const a=Assets._muted(key);
      if(!a || a.length<12)throw Error('Missing catalogue '+key);
      for(const c of a){
        inspect(key,c._native,c.width,c.height);
        if(c._granite)inspect(key,c._granite._native,c.width,c.height);
        if(key==='orchard-l' && c.height<=28)throw Error('Mature trees should stand above the picker');
      }
    }
    for(const [key,list] of Object.entries({gold:Sprites.terrain[T.GOLDORE],fruit:Sprites.terrain[T.FERTILE],
      orchard:Sprites.terrainMed[T.FERTILE],core:Sprites.terrainFull[T.FERTILE],pebbles:Sprites.terrain[T.PEBBLES]}))
      for(const c of list)inspect(key,c._native,32,32);
    // The berry patch is the drawn thicket: dealt round, so no two of its layouts are one picture.
    const patches=Sprites.terrain[T.FERTILE].filter((_,i)=>i&1).map(c=>c._native.toDataURL());
    if(patches.length!==12 || new Set(patches).size!==12)throw Error('Berry patches repeat');
    for(const c of Sprites.terrain[T.FERTILE].filter((_,i)=>i&1)){
      const d=c.getContext('2d').getImageData(0,0,32,32).data; let red=0;
      for(let k=0;k<d.length;k+=4)if(d[k+3]&&d[k]>d[k+1]+60)red++;
      if(red<8)throw Error('Berries lost at the map\'s own size: '+red);
    }
    for(const key of ['wonderBuild1','wonderBuild2','wonderScaffold'])inspect(key,Sprites.misc[key],96,96);
    const saved=S.map.seenTerrain;
    // Keep fogged depletion from reading through to the live tile.
    const mem=S.map.seenTerrain=S.map.terrain.slice();
    for(let y=1;y<12;y++)for(let x=1;x<12;x++)mem[y*CFG.W+x]=T.GRASS;
    mem[5*CFG.W+5]=T.FERTILE;
    const tile=NearLand.paint(4,4);
    if(!tile || tile.canvas.width!==256)throw Error('Close view did not paint the remembered resource');
    NearLand.cache.set(257,tile); NearLand.invalidate(5,5);
    mem[5*CFG.W+5]=T.GRASS;
    if(NearLand.cache.has(257) || NearLand.paint(4,4))throw Error('Stale resource after harvest');
    S.map.seenTerrain=saved;
    if(R.terrainCache.width!==32*CFG.W || NearLand.max*256*256*4>8388608)throw Error('Map cache budget exceeded');
    return result;
  });
  assert.deepEqual(errors,[]);
  console.log('Native pixels and edit checks passed',counts);
} finally {await browser.close();}
