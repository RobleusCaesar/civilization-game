"use strict";
// World-space colours. The ground painter supplies the region and moisture.
// Cache leaf colours and small brush marks, never touch simulation random state.
const MeadowArt = (() => {
  const profiles = {
    tuscan:     { light: [255,224,97],  shade: [35,66,32], petal: '#eba579' },
    karst:      { light: [214,218,149], shade: [28,65,53], petal: '#c1afd5' },
    carpathian: { light: [224,241,128], shade: [16,64,57], petal: '#ddd5f0' },
    steppe:     { light: [255,209,95],  shade: [72,75,32], petal: '#ede3ba' },
    med:        { light: [228,228,159], shade: [30,78,69], petal: '#bfa1e3' }
  };
  const region = () => window.TerrainX?._v5 || 'tuscan';
  const painted = new WeakMap(), scratch = document.createElement('canvas');
  function canopy(art) {
    const key = region();
    let variants = painted.get(art);
    if (!variants) painted.set(art, variants = {});
    if (variants[key]) return variants[key];
    const name = art._cfName || '';
    if (!/^(dome|birch|wide|tall|sapling|lean|lobed|fir|conifer|bush|fern|fernd|bloom)-/.test(name))
      return variants[key] = art;
    const w = art.width, h = art.height, small = /^(bush|fernd?|bloom)-/.test(name);
    let img = null;
    if (art._cfPx && !small) img = art._cfPx();   // a HearthTrees piece hands its pixels over: no canvas is read back
    else try {
      scratch.width = w; scratch.height = h;      // sized afresh, so it is clear
      const g = scratch.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = false;
      // Low understory, anchored at the same foot within its catalogue box.
      if (small) g.drawImage(art, Math.round(w*.12), Math.round(h*.29),
        w-2*Math.round(w*.12), h-Math.round(h*.29));
      else g.drawImage(art,0,0);
      img = g.getImageData(0,0,w,h);
    } catch (_) { return variants[key] = art; }
    const d = img.data, p = profiles[key];
    for (let i=0;i<d.length;i+=4) {
      if (!d[i+3] || d[i+1] < d[i] || d[i+1] < 38) continue;
      const t = Math.max(0,Math.min(1,(d[i+1]-60)/155));
      const strength = small ? .46 : .16 + .14*t;
      for (let j=0;j<3;j++) {
        const tone = p.shade[j] + (p.light[j]-p.shade[j])*t;
        d[i+j] += (tone-d[i+j])*strength;
      }
    }
    // Short broken sprays follow an existing lit bough. Only paint leaf
    // pixels inside the original silhouette, keeping forks and roots open.
    if (!small) {
      const rng = ART.rng(w*139+h*91+name.charCodeAt(name.length-1));
      const needle = /^(conifer|fir)-/.test(name);
      const sprig = needle ? [[0,0],[1,1],[2,1],[-1,1],[-2,2]]
        : [[0,0],[1,0],[-1,1],[-2,1],[1,2],[2,1]];
      const leaf = i => d[i+3] && d[i+1]>d[i]*.93 && d[i+1]>88;
      for (let j=0;j<w*h/15;j++) {
        const x=2+(rng()*(w-4)|0), y=rng()*(h*.7)|0, k=(y*w+x)*4;
        if (!leaf(k) || d[k+1] < (needle ? 104 : 143)) continue;
        for (const [dx,dy] of sprig) {
          const i=k+4*(dy*w+dx);
          if (!leaf(i)) continue;
          const f=(dy===0 ? .56 : .26)*(.65+rng()*.5)*(needle ? .58 : 1);
          for (let ch=0;ch<3;ch++) d[i+ch]+=(p.light[ch]+14-d[i+ch])*f;
        }
      }
    }
    // Its canvas is filled only for a tree that wears no hue coat (HearthTrees.fill);
    // the rest take these pixels straight into the coat's own (R.treeHue).
    const c = document.createElement('canvas');
    c.width = w; c.height = h; c._cfName = name; c._cfFlip = art._cfFlip;
    c._cfPx = () => img;
    return variants[key] = c;
  }

  // Short horizontal flecks overlap like turf seen from above. Leave the
  // centre of the meadow open, with small drifts along its sheltered edges.
  const marks = new Map();
  function patch(key,zone,n) {
    const id = key+zone+n;
    if (marks.has(id)) return marks.get(id);
    const c = document.createElement('canvas');
    c.width=19; c.height=10;
    const g=c.getContext('2d'), r=ART.rng(931+n*7919);
    const profile=profiles[key], dry=zone==='dry', wet=zone==='lush';
    const ramp=window.TerrainV5?.BIOMES[key][zone] || ART.PALETTE.grass;
    const ink=(x,y,color,opacity,w=1)=>{
      g.fillStyle=color; g.globalAlpha=opacity; g.fillRect(x,y,w,1);
    };
    for (let i=0;i<15;i++) {
      const x=1+Math.floor((r()+r())*8), y=3+Math.floor((r()+r())*3);
      ink(x,y,ramp[1],.32,2+(r()*2|0));
      ink(x-1,y-1,ramp[7]||ramp[4],.29,1+(r()*3|0));
    }
    const bloom = !dry && n%6===0;
    for (let j=0;j<(n%3)+2;j++) {
      const x=4+(r()*11|0), y=6+(r()*3|0), s=r()<.5?-1:1;
      const h=bloom?4+(r()*2|0):1+(r()*(wet?4:3)|0);
      ink(x,y,ramp[0],.52,2);
      for(let i=1;i<h;i++) ink(x,y-i,ramp[3],.86);
      ink(x+s,y-h,ramp[8]||ramp[4],.84,2);
      if (bloom) {
        ink(x+s,y-h-1,profile.petal,.96,2);
        ink(x+s,y-h-2,'#fff6dc',.89);
      }
    }
    marks.set(id,c);
    return c;
  }
  function scatter(g,R,tx,ty,terr,clump) {
    const i=ty*CFG.W+tx, key=region(), F=window.TerrainX?.F;
    const moisture=F?.m5?.[i] ?? .5, P=window.TerrainV5?.BIOMES[key];
    const zone=moisture<(P?.dryT ?? .4)?'dry':moisture>(P?.lushT ?? .7)?'lush':'mid';
    const r=ART.rng(1+Math.floor(R._lh(tx,ty,1413)*2147483645));
    const edge=NEIGH8.some(([dx,dy])=>{
      const t=terr[i+dy*CFG.W+dx];
      return t===T.FOREST || t===T.FERTILE || t===T.HILLS || t===T.GOLDORE;
    });
    if (r()>(edge ? .69 : .09+Math.max(0,clump-.37)*.95) || F?.g5?.[i]>.59) return;
    const TL=CFG.TILE, x=tx*TL, y=ty*TL;
    const cx=3+(r()*(TL-6)|0), cy=3+(r()*(TL-6)|0);
    const count=1+(r()<(edge ? .43 : .2)?1:0);
    for(let k=0;k<count;k++) {
      const a=patch(key,zone,r()*24|0);
      const ox=x+cx-9+k*(cx>TL/2?-10:10), oy=y+cy-5+k*(r()*15-7|0);
      let clear=true;
      for(let j=Math.floor(oy/TL);j<=Math.floor((oy+a.height-1)/TL);j++)
        for(let u=Math.floor(ox/TL);u<=Math.floor((ox+a.width-1)/TL);u++) {
          if(u===tx && j===ty) continue;
          const v=j*CFG.W+u;
          if(!MapGen.onBoard(u,j) || terr[v]!==T.GRASS || Bld.at(u,j) ||
             G.wearLevel(u,j)>=2 || S.map.burnt?.[v]!=null || R.craterPit(u,j)) clear=false;
        }
      if(clear) g.drawImage(a,ox,oy);
    }
  }
  function roots(g,x,y,width,r) {
    // Small fallen leaves settle in the lee of the trunk. Keep all marks
    // inside the same vertical band as the contact shadow.
    const key=region(), palette=window.TerrainV5?.BIOMES[key];
    if (palette && width>=22) {
      const spread=Math.min(20,Math.floor(width*.48));
      const offset=(r()-.5)*spread;
      for(let i=0;i<16;i++) {
        const dx=Math.round(offset+(r()+r()-1)*spread);
        const dy=Math.round((r()+r()-1)*3);
        g.fillStyle='rgba(39,34,18,.24)';
        g.fillRect(x+dx,y+dy,3,1);
        if(i%3===0) {
          g.fillStyle=i%2 ? palette.dry[4] : palette.mid[6];
          g.fillRect(x+dx,y+dy-1,2,1);
        }
      }
    }
    if(r()<.34) return;
    const a=patch(region(),'mid',1+(r()*5|0));
    g.drawImage(a,x+(r()<.5?-1:1)*Math.round(width*.24)-9,y-6);
  }
  return {scatter,roots,canopy};
})();
