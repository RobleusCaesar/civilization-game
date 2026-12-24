/* Wildlife atelier. Positions in native art pixels (two per world pixel).
   Local axes are nose, right shoulder, up. Project articulated parts directly
   to indexed pixel clusters. The depth buffer keeps ears, markings, horns and
   limbs on their proper side as the animal turns. No mirrored strips. */
const Wildlife = (() => {
  'use strict';
  const dirs=['e','se','s','sw','w','nw','n','ne'], TAU=Math.PI*2;
  const {sin,cos,min,max,round,sqrt,abs}=Math;
  const sat=x=>max(0,min(1,x)), ease=x=>(x=sat(x),x*x*(3-2*x));
  const blend=(a,b,t)=>a+(b-a)*t;
  // shoulder height, half stance, barrel width and depth, paw width,
  // brow forward and up, skull size, head breadth, nose reach
  const sizes={deer:[22,10,7.3,7.7,1.65,14,37,5.9,5.5,7],
    cow:[21,11,9.6,10.1,2.55,16,28,7.4,7.7,7],
    wolf:[17,9,6,6.6,2,15,22,6.5,6.6,8],
    boar:[16,10,10,10.6,2.3,15,17,7.6,7.8,9],
    bear:[34,16,15,17.5,4.9,24,39,11.4,11,11]};
  const palette=s=>s.split(' ').map(h=>parseInt(h,16));
  const ink=0x201521, ivory=palette('876246 b38553 e5b672 ffdf99 fff0c6 fffce5'),
    coal=palette('191425 221924 302534 48363b 68544f 94705f'),
    flesh=palette('49252c 823a32 b45941 d77b5b f5a680 ffd69c'),
    horn=palette('4a2e29 7d4f38 b4804b d5a760 f2d38a fff0c2'),
    white=palette('5e4842 90735c c09e7e ebd1a5 ffeabf fffbdc');
  const coats={
    deer:['462129 723324 9b4726 c9652a ea9036 ffc360','392029 662d22 91401e b8602b de893d fbb352','422129 753b29 a35528 d37d35 f5a748 ffd471'],
    cow:['6d4b45 a77960 d6a873 f0d59b ffecc7 ffffe9','502737 82382a a85328 c87130 e79340 ffc774','51434a 796668 ae9582 d3bfa0 eedbbd fff2c9'],
    boar:['331f2b 562a2b 763631 98482d b95f31 e59145','2b1c2a 4d2a31 6d3c34 914f32 b27240 d59660','311e27 502629 76302b ac4526 d56b32 fa9e44'],
    wolf:['222131 343343 485368 6c8190 99a69d dbd7b6','292131 3a3644 535461 7f7d7c aea693 e4c99d','171c30 2a2b3d 3b4155 53667a 8295a0 b8cbc8','635961 978a81 bda993 e4ccac ffe3bd fffbe8'],
    bear:['291926 47252a 63332b 86442c a65d32 d38444','221928 382430 503033 673c33 895239 b87648','34212b 573026 783e28 99592d bd7535 e3a44e']
  };
  for(const k in coats)coats[k]=coats[k].map(palette);
  const stain=palette('301b22 4b2726 69392a 91472b b7612e d28545');
  const frames=new Map(), memory=new WeakMap(), remains=new WeakMap();
  const depth=new Float32Array(96*96), rgb=new Int32Array(depth.length);
  /* THE BEAR WEARS ITS OWN ART (build 292 — the operator: "revert the bear image and
     sprite, the current one looks more like a teddy bear versus our more ferocious
     one"): its shipped strips (assets/units/unit-bear-*, the rear-up strike) and its
     carcass, never the bear drawn here. Its blood still lies as the others' does. */
  const DRAWN={bear:1};
  const has=k=>Object.hasOwn(sizes,k)&&!DRAWN[k];
  const bleeds=k=>Object.hasOwn(sizes,k);
  const BUDGET=3, budget={d:-1,n:0};
  function frame(kind,face,v,pose,n=0,dye='',from=null,soft=false){
    // Continue the exact stride or grazing pose into the first part of a fall.
    // Leave unique transition frames out of the shared walk and idle cache.
    const carry=from && n<8;
    const key=[kind,face,v,pose,n,dye].join('/');
    let cached=!carry&&frames.get(key);
    // LEAST RECENTLY USED, NEVER FIRST IN: evicted in insertion order, three
    // grazing beasts turning through their facings rebuilt ~2,800 frames a
    // minute, every one of them still in use.
    if(cached){frames.delete(key);frames.set(key,cached);return cached;}
    // AT MOST A FEW NEW FRAMES A DRAW: a herd coming into view asks for a
    // frame for every beast at once; the strip keeps showing the frame it
    // showed last (Wildlife's strip getter) until its own is built.
    // One a draw on a device already behind (the water's own measure of it).
    // (only inside a world draw: a sprite asked for anywhere else — a tap, a
    // portrait, a test — is built when asked)
    if(!carry&&soft&&typeof R!=='undefined'&&R._drawing){const d=R._drawN;if(d!==budget.d){budget.d=d;budget.n=0;}if(budget.n>=(typeof TerrainX!=='undefined'&&TerrainX._dgIv>TerrainX.LIFE_SLOW_MS?1:BUDGET))return null;budget.n++;}
    const bear=kind==='bear',cow=kind==='cow',wolf=kind==='wolf',deer=kind==='deer',hog=kind==='boar';
    const [H,A,W,D,paw,fore,high,skull,cheek,nose]=sizes[kind];
    const coat=coats[kind][v]||coats[kind][0], belly=cow&&v!==1?white:ivory;
    const action=carry?from.pose:pose, sample=carry?from.n:n;
    const F=bear?96:64, idle=action==='idle', run=action==='run'||action==='charge', move=run||action==='walk';
    const picked=pose==='picked', bone=pose==='bones', dead=picked||bone||pose==='fresh';
    const die=dead?1:pose==='die'?n/11:0, t=sample/16, wave=TAU*t;
    const weight=carry?1-ease(die/.71):1;
    const turn=(typeof face==='number'?face:dirs.indexOf(face))*TAU/8;
    const cx=cos(turn),cy=sin(turn), V=.42,U=sqrt(1-V*V);
    const ground=F-3-V*(abs(cy)*A+abs(cx)*W*.67)-ease(die/.68)*(abs(cx)*W*.61+abs(cy)*4);
    const drop=ease((die-.08)/.68), roll=ease((die-.30)/.55), flop=sin(Math.PI*ease((die-.74)/.26));
    const flank=v===1?-1:1, C=cos(roll*1.13),T=sin(roll*1.13)*flank;
    const swing=move?weight*sin(wave):0, bounce=weight*(move?(run?sin(wave-.4)*1.55:-cos(wave*2)*.73):idle?sin(wave)*.67:0);
    const attack=action==='fight'?weight*Math.pow(max(0,cos((t-.61)*TAU)),2):0;
    const rear=bear&&action==='fight'?weight*sin(Math.PI*t)**2:0;
    const lunge=attack*(bear?4:2.2);
    const base=blend(H+(bear?1.8:deer?.7:1.2)+bounce-run*weight,W*.87+1,drop)+flop*1.25;
    const inked=F*F;
    // The outline samples one row below the last pixel. Clear that row
    // too so a preceding 96px bear cannot leave ink under a 64px animal.
    depth.fill(-999,0,inked);rgb.fill(0,0,inked+F);
    // Ray/ellipsoid front intersection in the projected local basis.
    // Each part gets six hand-picked tones with tiny broken highlight bands.
    function part(a,b,h,rx,ry,rz,ramp,light=0){
      const X=F/2 + a*cx-b*cy,Y=ground+(a*cy+b*cx)*V-h*U,Z=(a*cy+b*cx)*U+h*V;
      const xw=sqrt((rx*cx)**2+(ry*cy)**2),yh=sqrt(((rx*cy)**2+(ry*cx)**2)*V*V+(rz*U)**2);
      const a2=1/(rx*rx),b2=1/(ry*ry),c2=1/(rz*rz),dz=cy*U,ez=cx*U;
      const inv=1/(dz*dz*a2+ez*ez*b2+V*V*c2);
      const xl=max(1,Math.ceil(X-xw)),xr=min(F-2,X+xw),yb=min(F-2,Y+yh);
      for(let y=max(1,Math.ceil(Y-yh));y<=yb;y++){
        const dy=y-Y, yy=dy*V, cc=-dy*U;
        for(let x=xl;x<=xr;x++){
          const dx=x-X,aa=dx*cx+yy*cy,bb=-dx*cy+yy*cx;
          const mid=-(aa*dz*a2+bb*ez*b2+cc*V*c2)*inv;
          const q=mid*mid+(1-aa*aa*a2-bb*bb*b2-cc*cc*c2)*inv;if(q<0)continue;
          const dist=mid+sqrt(q), i=y*F+x;
          if(depth[i]>=Z+dist)continue;
          depth[i]=Z+dist;
          const na=(aa+dist*dz)*a2,nb=(bb+dist*ez)*b2,nc=(cc+dist*V)*c2;
          const d=(na*(-.53*cx-.09*cy)+nb*(.53*cy-.09*cx)+nc*.87)/sqrt(na*na+nb*nb+nc*nc);
          const grain=(((x*43+y*19+(x>>2)*13)^(y*7))&15)*.018;
          const l=2.41+2.52*d+light+grain;
          rgb[i]=ramp[min(5,max(0,l|0))];
        }
      }
    }
    function ball(a,b,h,r,p,l=0){part(a,b,h,r,r,r,p,l)}
    function rod(x,y,z,X,Y,Z,w,w2,p,l=0){
      const steps=max(1,Math.ceil(Math.hypot(x-X,y-Y,z-Z)/max(.93,min(w,w2)*.84)));
      for(let j=0;j<=steps;j++){
        const r=j/steps; ball(blend(x,X,r),blend(y,Y,r),blend(z,Z,r),blend(w,w2,r),p,l);
      }
    }
    // Shoulder and pelvis drop separately. A running stride has a short
    // planted interval, aerial extension and tighter rear-leg recovery.
    const length=(run?{wolf:36,deer:36,cow:26,bear:45,boar:29}:{wolf:23,deer:24,cow:17,bear:32,boar:18})[kind];
    for(const end of [-1,1])for(const side of [-1,1]){
      const front=end>0, duty=run?.33:.56;
      const phase=(t+(side>0?(run?.13:.5):0)+(front?0:run?.53:.73))%1;
      const step=phase<duty?duty*.5-phase:-duty*.5*cos(Math.PI*(phase-duty)/(1-duty));
      const fold=move&&phase>duty?weight*sin(Math.PI*(phase-duty)/(1-duty)):0;
      const hip=A*end+lunge, track=W*.63*side;
      const jump=front?rear:0;
      const top=base+(front?(rear*14+drop*2):0);
      const bend=(front?-1:1)*(deer?1.5:2.5);
      const ax=hip+weight*move*step*length+jump*8;
      const legS=roll*flank*(H*.82+(front?2:-1))*.97;
      const pad=blend(track,legS+track*.67,roll);
      const ankle=blend(ax,hip+end*(front?6:4)+side*3,drop);
      const foot=blend(paw*.88+fold*(run?7:4)+jump*H*.9,1+paw*.47+flop*2,drop);
      const knee=blend(hip,ankle,.39)+bend+fold*(front?4:-3);
      const joint=blend(top,foot,.52)+fold*1.5;
      const shade=(side*cx+end*cy<0?-.93:-.12);
      const p=bone?white:coat;
      if(!bone)part(hip,track*.84,top-D*.29,W*.56,W*.49,D*.89,p,shade);
      rod(hip,track,top,knee,(pad+track)*.5,joint,bone?1.2:paw*1.75,bone?1.2:paw,p,shade);
      rod(knee,(pad+track)*.5,joint,ankle,pad,foot,bone?1:paw*.9,bone?.85:paw*.69,bone?white:wolf?horn:coat,shade-.75);
      part(ankle+paw*.39,pad,foot,paw*1.37,paw,paw*.89,bone?horn:coal,shade);
    }
    // Rolled frame for the back, markings and tail
    const torso=(a,b,h,x,y,z,p,l=0)=>part(a+lunge,b*C+h*T,base+h*C-b*T,x,y,z,p,l);
    const brush=idle?weight*sin(wave+v)*2.7:swing*1.7;
    if(!bone){
      const long=wolf?13:cow?5:hog?4:3;
      const tip=base+(wolf?-6+(move?4*weight:0):cow?-H*.62:hog?3:4);
      if(!bear){
        rod(-A-W*.65,0,base+3,-A-W*.78-long*.5,brush*.46,base+(wolf?1:cow?-5:4),wolf?3:1.25,wolf?4:1.3,coat);
        rod(-A-W*.78-long*.5,brush*.46,base+(wolf?1:cow?-5:4),-A-W*.78-long,brush+flank*roll*6,max(2,tip),wolf?4:hog?1:2,wolf?1.7:hog?.9:2.1,wolf?coat:deer?white:coal);
      }
      torso(0,0,0,A+W*.66,W,D,coat);
      torso(-A*.86,0,.6,W*.99,W*.95,D*.96,coat);
      torso(A*.71,0,1+rear*7,W*1.15,W*1.04,D*1.1,coat);
      if(deer||wolf)torso(-1,0,-D*.54,A*.9,W*.81,D*.49,belly,-.4);
      if(deer)torso(-A-W*.8,0,1,2.2,4.3,4.5,white);
      if(bear){
        // An arched shoulder and russet ruff break up the long dark back.
        torso(9,0,11+rear*6,13,13,10,coat,.38);
        for(let j=0;j<9;j++) for(const s of [-1,1])
          torso(8+j*1.42,s*(12+sin(j*.53)*1.6),9-j*.7+rear*5,2,2.1,4.2,coat,(j%3)*.61);
      }
      if(bear||hog||wolf){
        const mane=hog?coal:coat;
        for(let j=-6;j<9;j+=2)torso(j,0,D*.88+(j+6)*.19+rear*6,3.6,3.9,1.9+(j%3===0?1.7:0),mane,hog?.3:-.49);
      }
      for(const s of [-1,1]){
        if(cow){
          const patch=v===1?white:stain;
          torso(-9,s*6,4,5.6,4.1,5,patch);torso(-5,s*7,6,4,3,3,patch);
          torso(6,s*7.6,0,4.6,3.4,5.6,patch);
          if(s>0)torso(1,6,6,3.7,3.1,3,patch);
        }
        if(deer)for(let j=0;j<5;j++)torso(-12+j*3,s*(5.9-(j%2)*.85),2+(j%2)*2,1.4,1.32,1.23,ivory,.9);
        if(wolf||bear||hog)for(let j=0;j<5;j++){
          const u=j-2;
          torso(A*.61+u*1.7,W*s*(.92-.03*abs(u)),D*(.45-abs(u)*.16)+rear*5,1.45,1.5,2.6,wolf?white:coat,.4);
        }
      }
    }
    if(bone||picked){
      const bw=bone?W*.75:W*1.09;
      rod(-A,0,base,A,0,base,bear?2:1.5,1.5,white);
      for(let i=-3;i<4;i++){
        const a=i*(bear?4:2.55), peak=base+(bone?2:D*1.35)-abs(i)*.6;
        for(const s of [-1,1]){
          rod(a,0,peak,a+1,s*bw*.78,peak-2,1.25,1,white,.25);
          rod(a+1,s*bw*.78,peak-2,a+1,s*bw,base*.57,1.1,.9,horn);
        }
      }
      if(bone)part(-A,0,base*.85,4,W*.66,3,white);
    }
    const graze=(idle||action==='eat')?weight*(action==='eat'?(.9+.1*sin(wave*2)):ease((-cos(wave)+.38)*.88)):0;
    const look=idle?weight*sin(wave+v)*2.1:0;
    const angle=drop*flank*.38+look*.082,cc=cos(angle),ss=sin(angle);
    const lowered=graze*(deer||cow?high-10:wolf?10:hog?5:7);
    const xh=fore+graze*(deer?2:1)+lunge+run*weight*1.4+rear*(-3);
    const zh=blend(high+(deer?0:1.9)+max(0,-cy)*(hog?6:cow?3.3:bear?8:deer?0:2)-lowered+bounce*.68+(idle?weight*sin(wave+.4):0)-run*weight*(deer?6:2)+rear*16-attack*3,
      cheek*.89+1,ease((die-.23)/.65))+flop*2;
    const yh=look+roll*flank*W*.74;
    const collar=dye?palette('202034 383655 '+dye+' '+dye+' f7c354 fff8bf'):null;
    const P=bone?white:cow&&v!==1?stain:coat;
    if(!bone){
      rod(A,0,base+rear*7,xh,yh,zh,W*.82,skull*.83,coat);
      if(deer||wolf||bear)rod(A+3,0,base+rear*7,xh+1,yh,zh-2,W*.57,skull*.48,wolf?white:deer?ivory:horn,-.42);
      if(collar)part(A+3,0,base+3,2.6,7.4,7.2,collar,.4);
    }
    const head=(a,b,h,x,y,z,p,l=0)=>part(xh+a*cc-b*ss,yh+b*cc+a*ss,zh+h,x,y,z,p,l);
    const muzzle=bone?white:cow||hog?flesh:bear?horn:ivory;
    const down=deer||cow?3+graze*2:hog?2.6:1.7;
    head(0,0,0,skull,cheek,skull,P);
    head(nose*.58,0,-down*.71,skull*.76,cheek*.71,skull*.64,P);
    head(nose,0,-down,skull*.61,cheek*(cow||hog?.78:.53),skull*.44,muzzle);
    head(nose+skull*.43,0,-down+.58,skull*.27,cheek*.4,skull*.25,bone?coal:cow||hog?flesh:coal,.23);
    if(cow||deer)head(2,0,skull*.63,3,2.3,skull*.56,white);
    if(bear||wolf)head(nose*.8,0,-down-1.5-attack*3,skull*.55,cheek*.46,skull*.27,horn);
    for(const s of [-1,1]){
      const twitch=idle&&abs(sample-4-v*2)<.42&&s>0?2.5:0;
      if(!bone){
        if(bear){
          head(-3,s*cheek*.71,skull*.81,4.4,4.6,4.8,coat);
          head(-.4,s*cheek*.8,skull*.82,2.3,2.9,2.9,coal);
        }else{
          const ear=deer?7:cow?3:hog?4:6, side=deer||cow?4:2;
          for(let j=0;j<=6;j++){
            const q=j/6, b=cheek*.64+q*(side+twitch);
            head(-1-q*(run?2+weight*3:2),s*b,skull*.45+q*(ear-twitch-roll*4),2.1-q*1.4,3-q*2.3,2.7-q*1.65,P,-.2);
            if(j>0&&j<5)head(.26-q*(run?2+weight*3:2),s*b,skull*.55+q*(ear-twitch-roll*4),.94,1.54,1.45,hog?flesh:horn);
          }
        }
        if(wolf||bear)head(.4,s*cheek*.72,-skull*.26,skull*.59,cheek*.38,skull*.39,wolf?white:coat);
        if(cow||hog)head(nose+skull*.47,s*cheek*.34,-down+.55,1.22,1.07,1.29,coal);
      }
      const ey=cheek*.765;
      if(!bone&&die<.35)head(skull*.57,s*ey,skull*.24,2.28,1.85,1.7,wolf?ivory:P,.84);
      const shut=die>.34||idle&&abs(sample-13)<.26;
      head(skull*.7,s*ey,skull*.10,bone?2.55:2.11,bone?2.25:1.86,bone?2.56:shut?.74:2.14,coal,-2);
      if(!bone&&!shut)head(skull*.82,s*(ey+.91),skull*.22,1.02,.96,.98,ivory,2);
      if(hog){
        head(7,s*5,-3,2,1.4,2,ivory);
        head(8,s*6,-1,1.5,1.15,2.36,ivory);
        head(9.1,s*6.6,1.7,1.25,1.3,1.8,ivory);
      }
      if(deer||cow){
        // Three racks: paired brow tines, short fork, long sweep.
        const a=xh-1,b=yh+s*cheek*.67,h=zh+skull*.55;
        const h1=deer?(v===1?5:8):3, spread=deer?4:v===1?7:5;
        const bx=a-(run?3+weight*2:3),by=b+s*spread,bh=h+h1-roll*3;
        rod(a,b,h,bx,by,bh,deer?1.6:2.35,1.36,horn);
        rod(bx,by,bh,bx+(deer?2:0),by+s*(cow?1:2),bh+(deer?4:3.5),1.42,.84,ivory);
        if(deer){
          rod(bx,by,bh,bx-4,by+s*2,bh+(v===2?5:3),1.21,.78,horn);
          if(v!==1)rod(a-1,b+s*2,h+4,a+2,b+s*2,h+8,1.22,.86,ivory);
        }
      }
    }
    const canvas=document.createElement('canvas');canvas.width=canvas.height=F;
    const g=canvas.getContext('2d'),im=g.createImageData(F,F),p=im.data;
    for(let i=0;i<inked;i++){
      let c=rgb[i];
      if(!c){
        if(!(rgb[i-1]||rgb[i+1]||rgb[i-F]||rgb[i+F]))continue;
        c=ink;
      }else if(depth[i+F]-depth[i]>4||depth[i-1]-depth[i]>6)c=ink;
      const j=i*4;p[j]=c>>16;p[j+1]=c>>8&255;p[j+2]=c&255;p[j+3]=255;
    }
    g.putImageData(im,0,0);
    if(carry)return canvas;
    // 1,536 frames (~25 MB of 64px canvases): a minute of beasts in view
    // with the camera roaming is ~1,400 first-time frames at 20 idle frames
    if(frames.size>=1536)frames.delete(frames.keys().next().value);
    frames.set(key,canvas);return canvas;
  }
  // A direction and coat own their own lazy strips. Keep just the sampled
  // pixels in the bounded cache, even in a game with many different packs.
  function strip(bank,kind,face,pose,v,dye,count){
    const slot=['wild',pose,v,dye,count].join('-');
    if(bank[slot])return bank[slot];
    const seq=new Array(count);
    seq._wild=true;
    for(let i=0;i<count;i++){
      const n=i*16/count;
      Object.defineProperty(seq,i,{get(){
        const c=frame(kind,face,v,pose,n,dye,null,!!seq._last);
        if(c){seq._last=c;return c;}
        return seq._last;
      }});
    }
    return bank[slot]=seq;
  }
  function variant(u){return u.kind==='wolf'&&u.coat==='pale'?3:((u.id|0)>>>0)%3}
  function sheet(u,ua,face,pose,phase){
    let m=memory.get(u);
    const tick=u.animT||0, goal=dirs.indexOf(face),v=variant(u);
    if(!m){m={t:tick,dir:goal,pose,phase:phase||0};memory.set(u,m)}
    const dt=max(0,tick-m.t);m.t=tick;
    const diff=((goal-m.dir+12)%8)-4;
    // Fast, shortest arc turns. Never step twice when a silhouette or
    // portrait requests the same animal again on the same simulation tick.
    if(abs(diff)<=.55||dt>.3||pose==='fight'||pose==='eat')m.dir=goal;
    else if(dt>0)m.dir=(m.dir+Math.sign(diff)*min(abs(diff),dt*19)+8)%8;
    m.face=dirs[round(m.dir)%8];m.v=v;
    m.dye=u.warWolf&&window.Deck&&Deck.dyeOf?Deck.dyeOf().body.slice(1):'';
    if(pose==='walk'&&(u.spookT>0||u.tUnit||u.tBld||u.strife||u.charging||u.task?.type==='flee'))pose='run';
    const move=pose==='walk'||pose==='charge'||pose==='run';
    if(move){
      const stride=(pose==='walk'?{wolf:23,deer:24,cow:17,bear:32,boar:18}:{wolf:36,deer:36,cow:26,bear:45,boar:29})[u.kind];
      const ds=m.x==null?0:Math.hypot(u.x-m.x,u.y-m.y);
      if(ds<=1)m.phase=(m.phase+ds*CFG.TILE*2/stride)%1;
    }
    m.x=u.x;m.y=u.y;
    // Use the combat clock for an exchange. Peak extension coincides with
    // the existing hit and the next action can take over immediately.
    const lead=pose==='fight'&&u.strife&&Combat.STRIFE_LEAD[u.kind];
    const fps=lead&&Sprites.animFpsStrike[u.kind];
    // 20 idle frames, not 40: the idle bob is under a pixel, and 40 put
    // twice the frames through the cache for no difference on screen
    const count=fps?Math.round(lead*fps/.61):pose==='idle'?20:16;
    const period=pose==='fight'?(u.kind==='bear'?1.23:u.kind==='wolf'?.5:.57):pose==='eat'?1.33:3.3+.29*v;
    m.index=fps?Math.floor(tick*fps)%count:Math.floor((move?m.phase:(tick/period)%1)*count);
    m.pose=pose;m.n=m.index*16/count;
    return strip(ua.dirs[m.face]||ua.dirs[face]||ua.dirs.s,u.kind,m.face,pose,v,m.dye,count);
  }
  function current(u,seq){
    return seq[memory.get(u).index];
  }
  /* THE FALL IS BUILT AS IT IS SHOWN (build 278): its eleven frames are
     carried on from the beast's own stride and never cached, and built all
     at once on the blow that killed it they cost 11-40 ms on a slow phone,
     on every wolf or deer that died in a fight. Each is made the first time
     the fall reaches it, from the pose the beast died in (kept here). */
  function fall(u,img){
    const m=memory.get(u),seq=[img];
    if(!m)return BattleFX.fallSheet(img,'c');
    const at={...m},made=[img];
    for(let n=1;n<12;n++)Object.defineProperty(seq,n,{enumerable:true,get(){
      return made[n]||(made[n]=frame(u.kind,at.face,at.v,'die',n,at.dye,at));
    }});
    return seq;
  }
  function remember(u,c){
    const m=memory.get(u);
    if(m)remains.set(c,{face:m.face,v:m.v});
  }
  function body(c,stage){
    const m=remains.get(c), k=(Math.floor(c.x*47)+Math.floor(c.y*31))>>>0;
    return frame(c.kind,m?.face||dirs[k%8],m?.v??k%3,['fresh','picked','bones'][stage],0);
  }
  // A small stepped pool with an uneven leading edge and a couple of
  // detached drops. Only the fresh surface catches the light.
  const pools = [
    [
      '      11111',
      '  111122222111',
      ' 123333222232211  2',
      ' 1344433332333321',
      '  123333333343321',
      '   1112344543211',
      ' 2    1233321   32',
      '       11112'
    ], [
      '        11111',
      '   111112322211',
      '  123333322233321',
      '  1344333333343321',
      '   123332233355321',
      ' 1234454321112321',
      '  1233321     1  2',
      '    111    32'
    ], [
      '    1111',
      '  1122321111    2',
      '  12333323332111',
      ' 1234433332333321',
      '  123333323344321',
      '  12454332332111',
      '   123321  21   32',
      ' 3   11'
    ]
  ];
  const stains = new Map();
  const spreadWidths = { bear:23, cow:18, boar:16, wolf:14, deer:16 };
  function blood(g, kind, x, y, seed, dry, growth=1) {
    if (growth <= 0) return;
    const v = (seed >>> 0) % 6;
    const key = v + (dry ? 6 : 0);
    let mark = stains.get(key);
    if (!mark) {
      const shades = dry
        ? [null,'#411a20','#5f1c1c','#752323','#892e24','#96412b']
        : [null,'#511421','#80141c','#ab1820','#c72c2b','#fa7154'];
      mark = document.createElement('canvas');
      mark.width = 20; mark.height = 8;
      const ctx = mark.getContext('2d');
      pools[v % 3].forEach((row, j) => {
        for (let i=0; i<row.length; i++) {
          if (row[i] === ' ') continue;
          ctx.fillStyle = shades[row[i]];
          ctx.fillRect(v < 3 ? i : 19 - i, j, 1, 1);
        }
      });
      stains.set(key, mark);
    }
    const spread = (.23 + .77 * ease(growth)) * (dry ? .82 : 1);
    const w = round(spreadWidths[kind] * spread);
    const h = round((kind==='bear' ? 10 : 8) * spread);
    const dx = v < 3 ? -1 : 1;
    g.save();
    g.imageSmoothingEnabled = false;
    g.globalAlpha *= (dry ? .82 : .98) * min(1, growth * 3);
    g.drawImage(mark, round(x + dx * w * .1 - w / 2), round(y - h * .50), w, h);
    g.restore();
  }
  return {has,bleeds,frame,sheet,current,fall,remember,body,blood};
})();
