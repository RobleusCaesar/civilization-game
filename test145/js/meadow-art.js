"use strict";
/* Wildland ground cover. Distinct shapes for warm seed heads, low bracken,
   clover, daisies and spikes of purple meadow sage. Built at world resolution,
   cached once, and painted only in the terrain bake. No simulation RNG. */
const MeadowArt = (() => {
  const P = ART.PALETTE;
  const mix = (a, b, t) => 'rgb(' + [1, 3, 5].map(i =>
    Math.round(parseInt(a.slice(i, i + 2), 16) * (1-t) + parseInt(b.slice(i, i + 2), 16) * t)).join(',') + ')';
  const shade = ART.STYLE.SHADOW, soil = P.grass[0];
  const greens = [
    [P.leaf[1], P.grass[3], mix(P.grass[4], P.bloom[2], .34), mix(P.grass[4], P.bloom[2], .72)],
    [P.grass[1], mix(P.grass[3], P.thatch[2], .20), mix(P.grass[4], P.thatch[3], .54), mix(P.bone[2],P.bloom[2],.45)],
    [P.leaf[1], P.leaf[4], mix(P.grass[4], P.bone[2], .33), mix(P.grass[4],P.bloom[2],.56)]
  ];
  const sage = [mix(P.blue[1], P.bloom[0], .45), mix(P.blue[3], P.bloom[1], .55), mix(P.blue[3],P.bloom[3],.65)];
  const pool = {};
  function sprig(kind, n) {
    const seed = ART.rng(1231 + n * 677), c = document.createElement('canvas');
    const flower = kind === 'sage' || kind === 'daisy', low = kind === 'clover';
    c.width = low ? 11 : 19; c.height = low ? 7 : flower ? 16 : 14;
    const g = c.getContext('2d'), mx = c.width >> 1, base = c.height - 2;
    const colors = greens[kind === 'straw' ? 1 : n % 3];
    const dot = (x,y,col,w=1,h=1) => { g.fillStyle = col; g.fillRect(mx+x,base-y,w,h); };
    const blades = low ? 4 : 7 + n % 4;
    const growth = .70 + seed() * .44, lean = n%5-2;
    for(let j=0;j<blades;j++) {
      const spread = j/(blades-1)*2-1, sign = spread < 0 ? -1 : 1;
      const h = low ? 1+Math.floor(seed()*3) : Math.round(growth*(1-Math.abs(spread)*.48)*(6+seed()*4));
      const w = low ? 4 : 5 + seed()*2, foot = seed()*3|0;
      for(let i=0;i<=h;i++) {
        const t=i/h, x=Math.round(spread*(2+(w-2)*t*t)+lean*t*.7), y=i+foot;
        if(i===0) {
          dot(x+1,y-1,shade,2);
          dot(x,y,soil);
        }
        else {
          if(i<h && !low) dot(x+sign,y,colors[0]);
          const tier = i===h ? (j+n)%3===0 ? 3 : 2 : t>.75 ? 2 : t>.35 ? 1 : 0;
          dot(x,y,colors[tier]);
          if(kind==='fern' && i>1 && i%2===0) {
            dot(x+sign,y,colors[1]); dot(x+2*sign,y+1,colors[2]);
          } else if(low && i===h) dot(x-1,y,colors[1],2);
          else if(kind==='straw' && i===h && j%2) dot(x+sign,y+1,P.bloom[2]);
        }
      }
    }
    if(flower) for(let k=-1;k<(n%3===0?1:2);k++) {
      const x=k*(3+(seed()*3|0))+lean, h=7+(seed()*5|0)+(k?0:2);
      for(let y=2;y<=h;y++) dot(Math.round(x*y/h),y,y>5?colors[2]:colors[1]);
      if(kind==='daisy') {
        const petal = n%2 ? P.bloom[3] : '#e4d36a';
        dot(x-1,h-1,P.bone[1],2); dot(x-1,h,petal,3);
        dot(x,h+1,petal); dot(x,h,n%2 ? P.bloom[2] : '#b58032');
      } else {
        for(let j=0;j<4;j++) {
          const dx=x+(j%2?0:-1);
          dot(dx,h-3+j,sage[0],2); dot(dx,h-3+j,sage[j===3?2:1]);
        }
        dot(x,h+1,sage[2]);
      }
    }
    return c;
  }
  for(const kind of ['sage','daisy','straw','fern','clover','grass'])
    pool[kind]=Array.from({length:9},(_,n)=>sprig(kind,n));
  function scatter(g, R, tx, ty, terr, lush) {
    const TL=CFG.TILE, x=tx*TL, y=ty*TL;
    const r=ART.rng(1+Math.floor(R._lh(tx,ty,1413)*2147483645));
    let edge=false, bank=false;
    for(const [dx,dy] of NEIGH8) {
      const k=terr[(ty+dy)*CFG.W+tx+dx];
      if(k===T.FOREST || k===T.FERTILE || k===T.HILLS || k===T.GOLDORE) edge=true;
      if(k===T.MOAT || k===T.WATER) bank=true;
    }
    const dry=typeof Tiers!=='undefined' && Tiers.aridAt(ty*CFG.W+tx)>.45;
    if(r()>(dry ? .20 : edge ? .76 : bank ? .63 : .12+Math.max(0,lush-.36)*1.25)) return;
    const many=r()<(edge ? .67 : .43), flowers=!dry && r()<(edge ? .27 : .20);
    const pick=r(), main=dry?'straw':flowers?(pick<.32?'sage':'daisy'):pick<.28?'grass':pick<.64?'straw':pick<.86?'fern':'clover';
    const px=2+Math.floor((TL-4)*r()), py=3+Math.floor((TL-3)*r());
    const stamp=(kind,cx,cy)=>{
      const a=pool[kind][r()*9|0], ox=x+cx-(a.width>>1), oy=y+cy-a.height;
      // Allow tufts to straddle the grid within an open meadow.
      for(let j=Math.floor(oy/TL);j<=Math.floor((oy+a.height-1)/TL);j++)
        for(let i=Math.floor(ox/TL);i<=Math.floor((ox+a.width-1)/TL);i++) {
          if(i===tx && j===ty) continue;
          const k=j*CFG.W+i;
          if(!MapGen.onBoard(i,j) || terr[k]!==T.GRASS || Bld.at(i,j) ||
              G.wearLevel(i,j)>=2 || S.map.burnt?.[k]!=null || R.craterPit(i,j)) return;
        }
      g.drawImage(a,ox,oy);
    };
    if(many) stamp('clover',px+(r()>.5?8:-8),py-(r()*10|0));
    stamp(main,px,py);
    if(many && !bank) stamp(r()<.47?'clover':'grass',px+(px>TL/2?-10:10),py+(r()*10|0));
  }
  function roots(g, x, y, width, r) {
    if(r()<.12) return;
    const side=r()<.5?-1:1;
    const kind=r()<.32?'clover':r()<.65?'fern':'grass';
    const a=pool[kind][r()*9|0];
    g.drawImage(a,x+side*Math.round(width*.24)-(a.width>>1),y+2-a.height);
    if(width>30 && r()<.6) g.drawImage(pool.clover[r()*9|0],x-side*8-5,y-4);
  }
  return {scatter,roots};
})();
