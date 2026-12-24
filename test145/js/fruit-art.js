"use strict";

// Each fruit is a cluster of native pixels with its own high light. The
// harvest tile still owns the entire crown, including the contact shadow.
const FruitArt = (() => {
  function finish(source, key, index, A) {
    // THE BRAMBLE is drawn, not grown here: its file IS the native picture, two pixels a world pixel
    if (key.startsWith('bramble-')) return typeof MineralArt === 'undefined' ? source : MineralArt.stamp(source, source);
    const bush = key === 'berry-s', mature = key === 'orchard-l';
    if (!bush && !mature && key !== 'orchard-s') return source;
    if (!A.grove || typeof MineralArt === 'undefined' || !MineralArt.brush) return source;
    const w = bush ? 34 : mature ? 52 : 26, h = bush ? 24 : mature ? 62 : 34;
    const q = MineralArt.brush(w,h), { dot, line } = q, mx = w >> 1;
    const leaf = bush ? A.brier : A.grove, fruit = bush ? A.berry : A.apple;
    const r = ART.rng(index * 727 + w * 954), jitter = n => Math.floor(r()*(2*n+1))-n;
    const lean = jitter(mature ? 4 : 2), foot = h-3;
    if (!bush) {
      const fork = foot - (mature ? 14 : 9), thick = mature ? 6 : 4;
      // Splayed buttresses and two pruned limbs, visible below the canopy.
      for (const side of [-1,1]) {
        line(mx-1, foot-4,mx+side*thick,foot-1,A.ink[1],2);
        line(mx-1, fork+6,mx+side*(w>>2),fork-6,A.ink[0],3);
        line(mx-1, fork+6,mx+side*(w>>2),fork-6,A.wood[3]);
      }
      for (let y = fork-5; y <= foot; y++) {
        const t = (y-fork+5)/(foot-fork+5), x = mx+Math.round((1-t)*lean*.6+Math.sin(t*6));
        const f = Math.round(Math.max(0,(t-.75)*10));
        for(let i=0;i<thick;i++) dot(x+i-(thick>>1),y,i===0||i===thick-1 ? A.ink[0] :
          i===1 ? A.wood[y%7===1 ? 2 : 4] : i===2 ? A.wood[2] : A.wood[0]);
        if(f) line(x-1,y,x-f-2,y,A.wood[2]);
      }
    }
    function tuft(x,y,rx,ry,shade) {
      const phase = r()*6.28;
      for(let j=-ry;j<=ry;j++)for(let i=-rx;i<=rx;i++) {
        const a=i/rx,b=j/ry,d=a*a+b*b+.095*Math.sin(phase+i*.83)*Math.cos(j*.72);
        if(d>1.03)continue;
        let v=3.4-b*1.75-a*1.05+shade+.32*Math.sin(i+j*.73);
        if(d>.74)v-=1.2;
        if(b>.52)v-=.7;
        if(d>.95&&b>0)v=0;
        dot(x+i,y+j,leaf[Math.max(0,Math.min(6,Math.floor(v)))]);
      }
      // Small pairs of leaves along the sunlit lip break the even arcs.
      for(let i=0;i<rx;i++) {
        const dx=jitter(rx-2),dy=jitter(ry-2);
        const u=x+dx,v=y+dy;
        if(dx*dx/(rx*rx)+dy*dy/(ry*ry)>.78)continue;
        const c=Math.max(2,Math.min(6,Math.round(4.8+shade-dy/ry-dx/rx)));
        line(u,v,u+1,v-1,leaf[c]);dot(u-1,v,leaf[c-1]);
        dot(u+1,v+1,leaf[c-2]);
      }
    }
    function cluster(x,y) {
      const bead = (x,y,s) => {
        for(let j=-s;j<=s;j++)for(let i=-s;i<=s;i++){
          const d=i*i+j*j;
          if(d>s*s+s)continue;
          const k=j+i;
          dot(x+i,y+j,fruit[k>s*.64?0:k<-.75*s?2:1]);
        }
        dot(x-1,y-1,bush?A.red[3]:fruit[3]);
      };
      if(bush) { bead(x-1,y,1);bead(x+2,y-1,1);bead(x+1,y+2,1); }
      else {
        line(x,y-3,x+1,y-4,A.wood[0]);
        line(x+1,y-3,x+3,y-4,leaf[5]);
        bead(x,y,2); dot(x,y-2,fruit[0]);
      }
    }
    if(mature){
      const side = index%3-1;
      tuft(25,24,20,17,-1);
      tuft(13,31+side,11,11,-.5); tuft(39,31-side,11,11,-1);
      tuft(25+lean,33,12,10,0);
      tuft(39,20-side*3,10,10,0);
      tuft(13,18+side*3,10,11,.25);
      tuft(26+lean,12,13,10,.65);
      tuft(22+lean,22,10,8,.55);
      for(const [x,y] of [[23+lean,9],[10,21+side*3],[37,19-side*2],[14,33],[28,30],[42,35]]) cluster(x+jitter(2),y+jitter(2));
    } else if(bush) {
      tuft(17+lean,10,10,8,.15);
      tuft(24,14,8,6,-.25);tuft(9,14,8,6,.25);tuft(17,16,7,5,-.5);
      for(const [x,y] of [[8,13],[16+lean,7],[25,13],[16,16]])cluster(x+jitter(2),y+jitter(1));
    } else {
      tuft(8,15,6,7,-.25);tuft(17,15,7,7,-.5);tuft(mx+lean,9,8,7,.5);
      cluster(11+jitter(2),8);cluster(17,16);cluster(7,16);
    }
    const native=q.finish(),g=native.getContext('2d');
    g.globalCompositeOperation='destination-over';
    const fill=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
    ART.dropShadow(fill,mx+1,h-3,Math.floor(w*.42));
    for(let j=-2;j<=2;j++) {
      const half=Math.floor(w*(bush ? .41 : .35)*(1-j*j*.15));
      fill(mx+2-half,h-3+j,2*half,1,ART.STYLE.SHADOW);
    }
    g.globalCompositeOperation='source-over';
    return MineralArt.stamp(native,source);
  }

  /* THE BERRY PATCH IS A THICKET (operator, on the trailer map: "Our berry bushes are pretty bland now, can you
     generate a higher quality, higher pixel count berry bush that looks better and fits within the world"). It was three
     smooth domes of 34x24 in a black outline, laid the same way on every tile, beside a wood of leaf clumps lit
     yellow-green over teal. The bramble (assets/terrain/trees/bramble-{s,m,l}-*.png, PixelLab on the wood's own leaf
     colours) is a drawn bush in the wood's language: l a mound as wide as its tile with arching canes, m a low
     sprawling thicket, s a young one. Never mirrored: its sun stands upper left. */
  const BRAMBLE = [
    // one row a layout: [size, middle x, foot y] in native pixels, the tile 64 x 64
    [['l',29,50],['s',46,62]], [['m',32,40],['l',34,63]], [['l',34,46],['s',18,61]],
    [['s',20,31],['m',32,59]], [['l',31,58]], [['s',45,30],['l',28,59]],
    [['m',32,36],['m',31,62]], [['l',36,48],['m',31,63]], [['m',31,34],['s',19,46],['l',35,63]],
    [['l',32,45],['m',32,63]], [['m',32,54]], [['l',30,52],['s',45,63]],
  ];
  const THICK = [[['m',32,24],['l',30,44],['m',33,62]], [['l',32,38],['s',16,50],['l',34,62]], [['m',32,26],['m',31,46],['l',32,63]]];
  const CORE = [['m',32,16],['l',30,28],['s',12,34],['s',52,36],['l',34,46],['s',14,54],['l',30,64],['s',53,63]];
  const drawn = size => (Assets._muted('bramble-' + size) || []).filter(c => c._native && !c._cfFlip);
  function thicket(p, seed, level) {
    const art = { s: drawn('s'), m: drawn('m'), l: drawn('l') };
    if (!art.s.length || !art.m.length || !art.l.length) return false;
    const r = ART.rng(seed * 7711 + 23), jit = n => Math.floor(r() * (2 * n + 1)) - n;
    // the set's seeds step by 47, so the layouts and the pieces are dealt round in turn, never rolled
    const k = Math.floor(seed / 47), plan = level === 2 ? CORE : level ? THICK[(k >> 1) % THICK.length] : BRAMBLE[(k >> 1) % BRAMBLE.length];
    const high = document.createElement('canvas'); high.width = high.height = 64;
    const g = high.getContext('2d'); g.imageSmoothingEnabled = false;
    plan.forEach(([size, x, foot], i) => {
      const set = art[size], c = set[((k >> 1) + i * 3) % set.length]._native, w = c.width, h = c.height;
      foot = Math.min(63, Math.max(level === 2 ? 0 : h, foot + jit(1)));
      const ax = Math.max(0, Math.min(64 - w, x + jit(3) - (w >> 1)));
      // the wood's shadow: a soft pool under it, thrown a little south-east
      for (let j = -3; j <= 3; j++) {
        const half = Math.round(w * .43 * Math.sqrt(1 - j * j / 12));
        g.fillStyle = 'rgba(10,26,30,' + (Math.abs(j) < 2 ? .34 : .2) + ')';
        const a = Math.max(0, ax + (w >> 1) + 2 - half), y = foot - 2 + j;
        if (y < 64) g.fillRect(a, y, Math.min(64, a + 2 * half) - a, 1);
      }
      g.drawImage(c, ax, foot - h);
    });
    p.g.canvas._native = high;
    if (!shrink(p.g, high)) p.g.drawImage(high, 0, 0, 32, 32);
    return true;
  }
  /* DOWN TO THE MAP'S OWN PIXEL. Taking every other pixel dropped half the berries and left the leaves a scatter, so
     each world pixel is one of its own four: a berry where two of them are berry, else the one of middle light. */
  function shrink(g, high) {
    let d; try { d = high.getContext('2d').getImageData(0, 0, 64, 64).data; } catch (e) { return false; }
    const out = g.createImageData(32, 32), o = out.data;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const four = [0, 4, 256, 260].map(q => (y * 128 + x * 2) * 4 + q), solid = four.filter(q => d[q + 3] > 200);
      const red = solid.filter(q => d[q] > d[q + 1] + 60), from = red.length > 1 ? red : solid.length > 1 ? solid : four;
      const lum = q => d[q] * 3 + d[q + 1] * 6 + d[q + 2];
      from.sort((a, b) => lum(a) - lum(b));
      const q = from[from.length >> 1], t = (y * 32 + x) * 4;
      for (let c = 0; c < 4; c++) o[t + c] = d[q + c];
    }
    g.putImageData(out, 0, 0);
    return true;
  }

  function tile(p,style,seed,level) {
    if (style === 'berry' && typeof Assets !== 'undefined' && Assets._muted && thicket(p, seed, level)) return true;
    if (typeof Assets === 'undefined' || !Assets.treePiece || !Assets._hasStyle(style)) return false;
    const r=ART.rng(seed*7711+23), bush=style==='berry', core=level===2;
    const high=document.createElement('canvas'); high.width=high.height=64;
    const g=high.getContext('2d'), pieces=[], mirror=r()<.5;
    const jitter=n=>Math.floor(r()*(2*n+1))-n;
    function plant(x,y,grown=false) {
      const c=Assets.treePiece(style,grown?8:4,(r()*0x7fffffff)>>>0);
      if(!c)return;
      const w=c.width*2,h=c.height*2;
      pieces.push({c,x:Math.max(0,Math.min(64-w,(mirror?64-x:x)-(w>>1))),y:Math.max(h,Math.min(64,y)),w,h});
    }
    if(bush) {
      const turn=jitter(5);
      plant(20+jitter(4),28+turn); plant(45+jitter(4),30-turn);
      if(level)plant(16,50+jitter(3));
      plant(35+jitter(9),53+jitter(6));
      if(core){plant(48,59);plant(31,38);}
    } else {
      if(core || level && r()<.5)plant(50,35);
      plant(28+jitter(2),63,true);
      if(core || r()<.42)plant(51,57+jitter(4));
    }
    if(!pieces.length)return false;
    pieces.sort((a,b)=>a.y-b.y);
    g.imageSmoothingEnabled=false;
    for(const {c,x,y,w,h} of pieces)g.drawImage(c._native||c,x,y-h,w,h);
    p.g.canvas._native=high;
    p.g.drawImage(high,0,0,32,32);
    return true;
  }
  return {finish,tile};
})();
