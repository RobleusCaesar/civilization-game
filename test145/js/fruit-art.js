"use strict";

// Each fruit is a cluster of native pixels with its own high light. The
// harvest tile still owns the entire crown, including the contact shadow.
const FruitArt = (() => {
  function finish(source, key, index, A) {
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

  function tile(p,style,seed,level) {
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
