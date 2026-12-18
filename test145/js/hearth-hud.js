// The town's carved fittings. Rasterise once at boot, independent of the simulation.
// The same stamp serves the stock counter and every price on a building card.
(() => {
  'use strict';
  const root = document.documentElement.style;
  function plate(w,h,paint) {
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    const g=c.getContext('2d');
    function dot(x,y,col,a=1,b=1){ g.fillStyle='#'+col; g.fillRect(x|0,y|0,a,b); }
    function oval(x,y,r,s,col){
      for(let j=-s;j<=s;j++){
        const d=Math.round(r*Math.sqrt(1-j*j/(s+.35)**2));
        dot(x-d,y+j,col,d*2+1);
      }
    }
    function line(x,y,X,Y,col,w=1){
      const n=Math.max(1,Math.abs(X-x),Math.abs(Y-y));
      for(let i=0;i<=n;i++) dot(Math.round(x+(X-x)*i/n),Math.round(y+(Y-y)*i/n),col,w,w);
    }
    paint(dot,oval,line);
    return c.toDataURL();
  }
  const set=(name,url)=>root.setProperty('--'+name,'url("'+url+'")');
  const ink='21161b', shadow='47262a', bronze='945127', brass='e59a39', gold='ffce5c', lit='fff4bb';
  function good(key,paint) {
    const url=plate(32,32,paint);
    const image=document.querySelector('#topbar [data-ic="'+key+'"]');
    if(image)image.src=url;
    set('store-'+key,url);
  }
  good('food',(p,o,l)=>{
    l(18,13,26,5,ink,4);l(18,13,26,5,'d5a275',3);
    for(const [x,y] of [[26,4],[29,7]]){o(x,y,3,3,ink);o(x,y,2,2,'f5d9a6');p(x-1,y-1,lit,2)}
    for(let i=9;i>=0;i--)o(11+i,20-i,10-(i>>1),10-(i>>1),ink);
    for(let i=9;i>=0;i--)o(11+i,20-i,9-(i>>1),9-(i>>1),i>7?bronze:'90322b');
    l(9,12,19,7,'fa934d',3); l(15,11,19,9,'ffee8e',2);
    o(11,19,9,8,'de6337');o(10,18,8,7,'ffd17e');o(10,18,7,6,'ac292b');
    o(9,17,6,4,'e4442f');l(4,17,7,14,'ff9463',2);o(12,19,3,2,'ffdfa1');p(12,19,'bc6041',2);p(6,24,lit,5);
  });
  good('wood',(p,o,l)=>{
    for(const [x,y] of [[7,22],[17,24],[12,15]]){
      for(let i=10;i>=0;i--)o(x+i,y-i,5,5,ink);
      for(let i=10;i>0;i--)o(x+i,y-i,4,4,'844020');
      l(x-2,y-3,x+8,y-13,'d78332',3);l(x-2,y-3,x+7,y-12,'ffbf4c');
      l(x+4,y,x+11,y-7,'4d2420',2);l(x+4,y-3,x+10,y-9,'bc6728');
      o(x,y,5,5,ink);o(x,y,4,4,brass);o(x-1,y-1,3,3,'ffdb87');o(x,y,2,2,'b26325');p(x-1,y-1,gold,2,2);p(x-2,y-3,lit,3)
    }
  });
  for(const key of ['stone','gold'])good(key,(p,o,l)=>{
    const metal=key==='gold';
    const [base,edge,mid,face,shine,glow]=metal?['84371d','c4661d','f79916','ffd832','fff28a','ffffdf']:['343045','505060','777d89','a5a9a7','d9d9c9','fff1d1'];
    for(const [x,y,s] of [[15,11,8],[22,20,8],[8,22,7]]){
      o(x,y,s,s-1,ink);o(x,y,s-1,s-2,base);
      p(x-s+2,y-3,edge,s+4,6);p(x-s+2,y,mid,s-1,4);
      p(x-s+2,y-3,face,s+2,4);p(x-4,y-5,shine,8,4);
      p(x-3,y-6,shine,5);p(x-4,y-5,glow,4,2);p(x-6,y-3,shine,2,2);
      l(x+4,y-3,x+1,y+1,mid,2);p(x+5,y-2,edge,1,4);p(x-4,y+1,shine,2);p(x-1,y+3,edge,2);
      if(metal){p(x+1,y-4,glow,2);p(x-5,y-1,glow,2)}
    }
    if(metal){p(26,3,lit,1,7);p(23,6,lit,7);p(25,5,lit,3,3);p(17,25,gold,3,3)}
  });
  good('pop',(p,o,l)=>{
    for(const [x,y,hair,cloth] of [[22,11,'6b3225','c45930'],[10,14,'46212a','328995']]){
      o(x,y+11,9,6,ink);o(x,y+11,8,5,cloth);p(x-6,y+9,'edbf64',3,2);l(x+4,y+8,x+1,y+12,'e8b764');
      o(x,y,8,9,ink);o(x,y,7,8,hair);o(x,y+2,5,5,'ba6839');o(x-1,y+1,4,4,'ffbc72');o(x-2,y,3,3,'ffdf96');
      p(x-5,y-4,hair,9,3);p(x-5,y-5,'bf7032',4,2);p(x-3,y+1,ink,1,2);p(x+2,y+1,ink,1,2);p(x-1,y+4,shadow,2);
    }
  });
  // Inlaid laurel sprigs, stock separators and a repeating plank grain.
  set('sprig',plate(58,20,(p,o,l)=>{
    l(0,13,56,8,ink,2);l(0,12,56,7,'bc7525');
    for(let j=0;j<5;j++){
      const x=j*10+6,y=11-(j|0);
      for(const side of [-1,1]){
        l(x,y,x-6,y+5*side,'734528',3);
        l(x,y,x-6,y+5*side,'cb8934',2);l(x-3,y+side*3,x-6,y+5*side,'ffe48c');
      }
    }
    o(53,8,3,3,bronze);o(53,8,2,2,gold);p(52,7,lit,2);
  }));
  set('gem',plate(54,16,(p,o,l)=>{
    for(let i=0;i<25;i++)for(const x of [i,53-i]){
      const h=i<5?0:i<15?1:2; p(x,7-h,ink,1,3+h*2);p(x,7-h,'3e8c64',1,h+1);p(x,8,'16433b',1,h+1)
    }
    for(let i=0;i<=6;i++)for(const y of [8-i,8+i]){
      p(20+i,y,ink,15-i*2);if(i<6)p(21+i,y,y<8?gold:bronze,13-i*2);
      if(i<4)p(23+i,y,'ab631c',9-i*2);
    }
    p(26,6,lit,3,3);p(27,5,gold);p(27,9,brass,1,2);
  }));
  set('walnut',plate(320,64,(p)=>{
    let n=114,rnd=()=>((n=Math.imul(1664525,n)+1013904223>>>0)>>>8)/16777216;
    for(let y=0;y<64;y++)p(0,y,['301b12','352014','392116','412719'][rnd()*4|0],320);
    for(let i=0;i<270;i++){
      let x=rnd()*320|0,y=rnd()*64|0;const c=['271611','432819','50301c','352015','261412'][rnd()*5|0];
      for(let j=0,m=rnd()*80;j<m;j++){if(rnd()<.08)y+=rnd()<.5?1:-1;p((x+j)%320,y&63,c)}
    }
  }));
})();
