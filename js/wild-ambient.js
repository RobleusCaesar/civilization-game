"use strict";
/* The meadow's non-interactive wildlife. Half-world-pixel stamps, each kept
   in a canvas of its own once drawn. Angles are projected from the direction of travel. Nothing here
   advances a clock, consumes game randomness or changes an actor. */
const WildAmbient = (() => {
  const P=ART.PALETTE, ink=P.ink[0], cream=P.bone[2], white=P.bloom[3], tau=2*Math.PI;
  const coats=[
    [P.bone[0],P.bone[1],cream,white], [P.hide[2],P.hide[3],P.skin[2],cream],
    [P.hide[0],P.fire[0],P.fire[1],P.skin[3]], [P.hide[0],P.skin[0],P.fire[1],P.gold[2]],
    [P.hide[0],P.skin[0],P.skin[1],P.skin[3]], [P.hide[0],P.fire[0],P.skin[2],P.fire[2]]
  ];
  // One shared scratchpad; no more than 960 quadrupeds, 12 moths,
  // 16 bird poses and 168 leap cells. Each gets a stable stamp key.
  /* ONE SMALL CANVAS A STAMP, NEVER ONE SHEET (the port's measurement): a
     single 1024x1184 atlas was drawn into each time a new pose was first met,
     and the next draw from it re-uploaded the whole sheet — ~65 ms on a
     desktop, a quarter of a second on a slowed phone, every time a bird, a
     fish or a critter showed a pose for the first time. A stamp of its own
     uploads its 32x32 alone. */
  const stamps=[], pad=document.createElement('canvas');
  const side=32;
  pad.width=pad.height=side;
  const brush=pad.getContext('2d',{willReadFrequently:true});
  function reset(){
    brush.clearRect(0,0,side,side);pad._cfOutlined=false;
  }
  function dot(x,y,c,w=1,h=1) {
    brush.fillStyle=c;brush.fillRect(16+Math.round(x),16+Math.round(y),w,h);
  }
  function oval(x,y,w,h,c){
    for(let j=-h;j<=h;j++){
      const r=Math.round(w*Math.sqrt(1-(j/(h+.2))**2));
      dot(x-r,y+j,c,r*2+1);
    }
  }
  function line(x,y,X,Y,c,w=1){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(X-x),Math.abs(Y-y))));
    for(let i=0;i<=n;i++)dot(x+(X-x)*i/n,y+(Y-y)*i/n,c,w,w);
  }
  function keep(key){
    ART.outline(pad);
    const c=document.createElement('canvas');c.width=c.height=side;
    c.getContext('2d').drawImage(pad,0,0);
    stamps[key]=c;
  }
  function show(g,key,x,y,s=16) {
    const c=stamps[key];if(c)g.drawImage(c,0,0,side,side,x-s/2,y-s/2,s,s);
  }
  function mass(x,y,w,h,c){
    oval(x,y,w,h,c[0]);oval(x,y-1,w,h-1,c[1]);oval(x-.5,y-1,w-1,h-1,c[2]);
    dot(x-w+1,y-h+1,c[3],Math.max(2,w));
  }
  function paintCritter(key,sub,coat,dir,pose) {
    reset();
    const fox=sub==='fox', hare=sub==='rabbit', back=dir>=5;
    const front=dir===2||dir===6;
    const ang=dir*tau/8, fx=Math.cos(ang),fy=Math.sin(ang);
    // Forward and lateral axes of the ground plane, foreshortened in y.
    const x=(a,b=0)=>a*fx-b*fy, y=(a,b=0)=>(a*fy+b*fx)*.64;
    const run=pose>=12, idle=pose<4, n=idle ? pose : (pose-4)%8;
    const wave=Math.sin(n*tau/8), lift=idle ? 0 : Math.max(0,wave);
    const roll=idle ? Number(n===2) : run ? lift*1.4 : 0;
    const c=coats[(fox?2:hare?0:4)+coat], reach=fox ? 3.2:1.9;
    const tx=x(-reach),ty=y(-reach)+1, nx=x(reach),ny=y(reach)-1;
    const tailTip=()=> {
      if(hare) {
        oval(x(-3.7),y(-3.7),1,1,cream);
        dot(x(-3.7)-1,y(-3.7)-1,white,2);
      } else if(fox){
        const bend=Math.cos(n*tau/8)*1.6;
        for(let j=0;j<8;j++){
          const r=reach+j, u=x(-r,bend*j/6),v=y(-r,bend*j/6)-Math.sin(j*.5)*2+roll;
          const size=j<2||j>5?1:2;
          oval(u,v,size,size,j>=6?cream:c[1]);
          dot(u-1,v-size,j>=6?white:c[2],2);
        }
      } else {
        // The curled plume uncurls and trails the squirrel at full stretch.
        const q=run ? .46 : 1;
        const sweep=fx*.8+fy*.74;
        for(let j=0;j<10;j++){
          const t=j/9, u=x(-2)-(1+3.2*Math.sin(t*2.9))*sweep-t*fx*3*(1-q);
          const v=y(-2)+2-9*q*t+wave*t;
          oval(u,v,j>2?2:1,2,c[0]);oval(u-.5,v-1,1,1,c[2]);dot(u-1,v-2,c[3],2);
        }
        line(tx-sweep*3,ty-4*q,tx-sweep*3,ty-8*q,c[2],2);
      }
    };
    if(!back)tailTip();
    for(const limb of [-1,1])for(const flank of [-1,1]){
      const p=idle ? 0 : fox&&!run ? -wave*limb*flank : (limb<0?-wave:wave) + flank*.24;
      const stride=p*(run?2.45:1.35);
      const shoulder=limb*reach*.76, hip=x(shoulder,flank*1.2),ankle=x(shoulder+stride,flank*1.25);
      const ground=y(shoulder+stride,flank*1.25)+4-(p>.25?1:0);
      line(hip,y(shoulder,flank*1.2),ankle,ground-1,c[0],2);
      dot(ankle,ground,fox?ink:cream,2);
    }
    function head(){
      const xx=nx+fx*.8,yy=ny-1-(idle&&n===1?1:0)+roll;
      const ear=hare ? 4:fox ? 3:2;
      for(const s of [-1,1]){
        const u=xx+s*1.8, v=yy-ear-1;
        const tip=u+s*.6-fx*(run&&hare ? 2:0);
        line(u,yy-1,tip,v,c[0],2);line(u,yy-1,tip,v,hare?P.red[3]:c[2]);
        dot(tip,v-(idle&&n===3&&s<0?1:0),fox?ink:c[2],1,2);
      }
      mass(xx,yy,fox||front?3:2,2,c);
      if(!back){
        const snout=xx+fx*(fox?3.3:2.1),nose=yy+1+fy*1.25;
        dot(snout-1,nose,cream,3,2);dot(snout+fx,nose,ink,1,1);
        const eyeX=xx+fx*1.3;
        if(Math.abs(fx)<.1){
          dot(xx-2,yy,ink,1,2);dot(xx+2,yy,ink,1,2);
        }else dot(eyeX-.4,yy-.6,ink,2,2);
      }
    }
    if(back)head();
    mass(nx*.53,ny+1,fox?3:2,2,c);
    mass(tx*.7,ty,front ? (fox?4:3) : fox?3:2,fox?2:3,c);
    if(!back)head();else tailTip();
    keep(key);
  }
  function critter(g,a,ax,ay) {
    const yaw=a.vx||a.vy ? Math.atan2(a.vy,a.vx) : a.face<0 ? Math.PI:0;
    const dir=(Math.round(yaw*8/tau)+8)&7;
    const walk=a.state==='wander', run=a.state==='flee';
    const clock=(a.t+a.ph)*7, up=Math.sin(clock);
    const rest=walk&&up<=0;
    const n=rest ? Math.floor(a.t*7+a.ph)&3 : walk ?
      Math.floor(clock*8/Math.PI)&7 : Math.floor((a.t+a.ph)*(run?44:18))&7;
    const pose=(rest?0:run?12:4)+n;
    const sub=a.sub==='rabbit'?0:a.sub==='fox'?1:2, coat=Math.abs(Math.floor(a.ph*7))&1;
    const key=((sub*2+coat)*8+dir)*20+pose;
    if(!stamps[key])paintCritter(key,a.sub,coat,dir,pose);
    const hop=walk ? Math.max(0,up)*(sub===1?.7:2) : (run?1.2:.5)*(1-Math.cos(n*tau/8))*.7;
    const w=sub===1?7:4;
    g.fillStyle=ART.STYLE.SHADOW;g.fillRect(ax-w/2,ay+2,w,1);
    show(g,key,ax,ay-hop);
  }
  function flock(g,a,ax,ay){
    for(let k=0;k<a.n;k++){
      const bx=ax-a.dir*k*4.5, by=ay+(k?((k&1)?1:-1)*((k+1)>>1)*3:0)-k*1.2;
      const phase=Math.floor((a.t*9+k*1.3)*8/tau)&7, key=960+(a.dir<0?8:0)+phase;
      if(!stamps[key]){
        reset();
        const flap=Math.sin(phase*tau/8);
        // Banking swifts, with a pointed head and a split tail.
        for(const s of [-1,1]){
          const v=-1-flap*1.4;
          line(0,0,s*3,v,P.water[0],2);
          line(s*3,v,s*5-a.dir,v-flap*1.45,ink);
          line(s*2,v,s*4,v-1,P.peak[3]);
        }
        dot(-2,0,P.peak[2],4,2);dot(a.dir*2,0,cream,2);
        dot(-a.dir*3,2,ink,2);
        keep(key);
      }
      show(g,key,bx,by);
    }
  }
  function butterfly(g,a,ax,ay) {
    const v=Math.max(0,P.bloom.indexOf(a.col))%3, phase=Math.floor((1+Math.sin((a.t+a.ph)*10))*1.99);
    const key=976+v*4+phase;
    if(!stamps[key]){
      reset();
      for(const s of [-1,1]){
        const x=s*(phase+1);
        line(0,1,x,-1,a.col,2);
        dot(x,-1,P.bloom[3],1,2);dot(x*.62,2,P.gold[2],2,2);
      }
      dot(0,0,ink,1,4);keep(key);
    }
    show(g,key,ax,ay);
  }
  function fish(g,x,y,h,t,big) {
    const k=Math.min(13,Math.floor(t*14)), dir=h&1 ? 1:-1, variant=(h>>>13)%3;
    const key=988+((big?2:0)+(dir>0?1:0))*42+variant*14+k;
    if(!stamps[key]){
      reset();
      const angle=(k/13-.5)*2.25, dx=Math.cos(angle)*dir, dy=Math.sin(angle);
      const length=big?11:9, size=big?4:3;
      const light=[P.teal[2],P.fire[2],P.blue[3]][variant];
      const shade=[P.teal[0],P.fire[0],P.water[1]][variant];
      for(let j=0;j<=1;j++)for(let i=-length;i<=length;i++){
        const s=i/length, bend=s*s*4+Math.sin(k*.91)*Math.max(0,-s)*3;
        const u=i*dx-bend*dy*dir,v=i*dy+bend*dx*dir-2;
        if(!j && i===-length){
          for(const a of [-1,1])line(u,v,u-3*dx+a*dy*3,v-3*dy-a*dx*3,light,2);
        }
        const r=Math.max(1,Math.round(size*(1-(s-.21)**2)));
        if (!j) oval(u,v,r,r,shade);
        else if (i>-length+1 && i<length) {
          oval(u,v,Math.max(0,r-1),Math.max(0,r-1),light);
          dot(u-(r-1)*dy*dir,v+(r-1)*dx*dir,cream,2);
          if (i>-5 && i<6 && !(i%3))dot(u+dy*dir,v-dx*dir,white,2);
          if (i===1)line(u,v,u+5*dy*dir,v-5*dx*dir,shade,2);
        }
      }
      const hx=length*dx*.76,hy=length*dy*.76;
      oval(hx,hy,2,2,cream);dot(hx-.7,hy-1,ink,2,2);
      keep(key);
    }
    show(g,key,x,y,big?CFG.TILE*LAND.FISH_SIZE:16);
  }
  return {critter,flock,butterfly,fish};
})();
