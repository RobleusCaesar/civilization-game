"use strict";
// Tree paintings use the catalogue's box, foot, mirror and fire key. The
// drawing is cached for a stand, independent of camera and simulation RNG.
const HearthTrees = (() => {
  const cache = new WeakMap();
  const ramps = [
    '13282e 15362c 1e4a2c 305f28 467a25 6b9020 8eb127 bcc62b e4d339 fbf05a',
    '112b2b 193e2d 215230 336627 507735 779f2c a4be33 d2d846 f1ed63 fdf88a',
    '212635 293731 3e4924 5d5922 7a7025 a28528 cca12e efba41 ffdb66 fff697',
    '102833 0f3437 154638 20583a 307344 458b46 68a64e 94be5a bdd869 e3ec8a',
    '10282f 102d33 14383c 185043 256448 317c42 599846 91be46 bfd454 f6f370',
    '102532 133244 153d4b 175859 246c59 33816c 49997b 85b477 add582 e0ed9f',
    '11262c 15342e 1d422c 275035 386620 507a28 739135 a5ac30 d7d848 faea68',
    '282029 432737 5c372c 804228 a45e2d dc8d36 ffcb64',
    '242432 4a3f42 76645a 918570 cab18b ead9aa ffeec3',
  ].map(s => s.split(' ').map(c => parseInt(c,16)));

  // The same ramps as one 32-bit word a colour, in the byte order this device
  // keeps an ImageData in: a tree is some ten thousand dots, and four byte
  // writes and a clamp call each were most of what a forest cost to open.
  const little = new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
  const ink = ramps.map(q => Uint32Array.from(q, c => little
    ? ((255<<24)|((c&255)<<16)|(c&0xff00)|(c>>16))>>>0
    : ((c<<8)|255)>>>0));

  // The crown plans describe load-bearing branches from back to front.
  // Coordinates are percentages of the original piece, trunk centred at 50.
  const crowns = {
    oak: [[49,49,30,20],[74,43,25,18],[22,48,22,16],[24,32,21,15],[52,34,24,18],[42,52,16,13],[66,23,21,15],[39,17,24,17]],
    broom: [[50,46,27,18],[21,51,20,19],[77,44,22,20],[68,28,25,16],[30,27,21,18],[45,43,22,14],[46,17,19,17]],
    beech: [[50,49,27,20],[71,48,24,22],[26,44,24,21],[74,34,25,16],[28,31,24,17],[48,30,23,17],[57,14,24,14],[34,13,16,10]],
    elm: [[49,42,32,19],[74,43,23,16],[19,44,19,14],[64,29,28,18],[29,28,25,18],[59,14,21,14],[35,12,16,11],[47,29,19,13]],
    poplar: [[43,48,32,21],[70,53,26,18],[23,41,22,14],[61,35,26,21],[34,26,23,16],[57,17,21,17],[31,15,16,9]],
    birch: [[74,49,25,20],[18,50,18,16],[60,33,30,16],[28,39,21,18],[45,24,20,16],[77,24,14,13],[52,13,18,13]],
    linden: [[49,47,28,19],[78,50,19,19],[26,42,24,20],[75,30,20,21],[39,26,20,18],[51,45,21,15],[52,15,20,15],[23,20,13,12]],
    willow: [[48,51,30,16],[81,46,18,23],[23,38,21,26],[62,36,19,22],[76,29,15,16],[38,27,25,19],[56,16,23,16]],
    fan: [[54,42,24,17],[75,38,24,16],[19,49,19,16],[29,34,22,17],[70,23,18,14],[39,18,21,13],[57,12,15,12],[49,32,18,11]],
    fork: [[42,45,21,16],[76,43,23,21],[22,42,21,17],[69,27,26,18],[24,31,17,14],[52,15,21,15],[42,23,15,13]],
    wings: [[46,42,29,15],[79,50,20,18],[20,49,20,16],[74,31,21,17],[46,30,26,14],[24,36,17,13],[53,15,18,15],[37,20,15,10]],
    wind: [[36,42,22,15],[21,53,21,14],[76,41,22,15],[32,30,19,13],[76,23,20,17],[54,27,21,15],[62,13,16,13]],
    arch: [[51,46,20,18],[81,43,19,14],[22,54,22,15],[63,35,21,14],[43,28,21,19],[35,44,18,12],[75,20,19,18],[57,12,14,12]],
    broken: [[77,53,21,15],[24,52,20,17],[62,36,24,17],[29,41,19,14],[69,20,21,14],[38,18,20,17],[52,12,13,12]],
    pear: [[48,52,29,18],[77,50,22,20],[22,44,20,19],[67,34,27,19],[38,30,25,19],[55,15,20,15],[43,43,18,14]],
    stag: [[80,54,18,14],[24,50,23,14],[61,32,15,14],[33,26,17,11],[72,25,15,11],[50,13,23,13],[32,43,17,9]],
    forked: [[45,48,15,15],[79,48,21,14],[20,44,20,10],[56,21,22,14],[39,28,17,12],[72,12,16,12]],
    windswept: [[18,59,17,11],[39,49,15,12],[77,42,20,13],[53,39,18,13],[42,24,21,13],[66,12,21,12],[84,21,14,11]],
    coppice: [[58,49,23,18],[23,44,23,21],[79,43,20,17],[64,29,21,18],[37,21,20,19],[24,34,16,12],[51,14,16,14]]
  };
  const plans = {
    dome:['oak','broom','stag','linden','coppice','forked','pear','wind','elm','willow','windswept','broken'],
    wide:['forked','wings','oak','elm','wind','willow','arch','stag','beech'],
    tall:['poplar','pear','linden','broom','birch','coppice'],
    birch:['birch','poplar','fork','broken','pear','willow'],
    lobed:['wings','stag','broken','beech','windswept','forked'],
    lean:['wind','arch','windswept','forked','arch','windswept'],
    fir:[], conifer:[]
  };
  // Paired numbers give a branch tier's height and spread. Some firs sweep
  // low, others leave large gaps between the horizontal boughs of a cedar.
  const pines = [
    [21,25, 34,42, 47,57, 61,74, 73,92, 86,100],
    [26,34, 44,60, 58,76, 71,100, 85,86],
    [24,33, 38,47, 54,71, 66,88, 83,100],
    [21,28, 37,58, 54,86, 66,100, 77,74],
    [17,24, 28,40, 40,54, 52,66, 64,84, 74,92, 88,100],
    [24,29, 43,56, 62,87, 79,100],
    [21,31, 34,61, 52,81, 69,100, 84,86],
    [21,25, 34,49, 52,70, 65,79, 82,100],
    [25,38, 41,65, 56,80, 73,100, 85,86],
    [20,37, 32,56, 43,74, 65,100, 76,82],
    [26,37, 40,59, 56,72, 71,90, 85,100],
    [19,31, 31,49, 47,79, 64,89, 80,100]
  ];
  // The tree's pixels, a pure function of the piece and its variant.
  function make(source,style,letter,variant) {
    const w=source.width, h=source.height, mx=w>>1;
    const img=new ImageData(w,h), a=img.data;
    const a32=new Uint32Array(a.buffer);   // a whole pixel a write (the ramps' INK is packed to match)
    const mirror=source._cfFlip?-1:1, pine=!plans[style].length, white=style==='birch';
    const id=letter*3+variant;
    const palette=pine ? [4,5,6,4,4,5,6,4,5,4,5,6][id%12] :
      white ? [1,2,1,0][id%4] : [0,1,3,0,3,2,1,0,3,2,0,1][id%12];
    const r=ART.rng(131+w*31+h*197+id*73979);
    const round=Math.round, clamp=(t,b)=>Math.min(b,Math.max(0,t));
    const own=ink[palette], top=own.length-1;
    function dot(x,y,n,p) {
      x=Math.floor(x+.5); y=Math.floor(y+.5);   // Math.round, without the call
      if(x<0||y<0||x>=w||y>=h) return;
      n|=0;
      if(p===undefined) a32[y*w+x]=own[n<0?0:n>top?top:n];
      else { const q=ink[p], t=q.length-1; a32[y*w+x]=q[n<0?0:n>t?t:n]; }
    }
    function wood(x,y,tx,ty,radius,lit) {
      const steps=Math.ceil(Math.max(Math.abs(tx-x),Math.abs(ty-y)));
      for(let j=0;j<=steps;j++){
        const t=j/(steps||1), xx=x+(tx-x)*t, yy=y+(ty-y)*t;
        const rad=Math.max(0,round(radius*(1-t*.44)));
        for(let u=-rad;u<=rad;u++){
          const b=u===-rad?0:u===rad?1:u===-rad+1?lit:u===0?3:2;
          dot(xx+u,yy,b,white?8:7);
        }
      }
    }
    const slant=mirror*(style==='lean'?.105:(r()-.5)*.19);
    const trunk=pine ? .046 : white?.054:.084;
    const bend=mx+slant*w, forkY=h*(.65+r()*.08);
    if(!pine) {
      for(const [x,y] of crowns[plans[style][id%plans[style].length]].slice(0,5)){
        const px=mx+mirror*(x-50)*w*.01, py=h*y*.01;
        const jx=bend+(px-bend)*.55, jy=forkY+(py-forkY)*.37;
        wood(bend,forkY+1,jx,jy,1+w*.027,4);
        wood(jx,jy,px,py,1+w*.016,3);
      }
    }
    for(let y=h-1;y>=round(h*(pine?.05:.47));y--) {
      const t=clamp((h-1-y)/(h-forkY),1);
      const cx=mx+slant*w*t+mirror*Math.sin(t*5)*(pine?.4:1.1);
      const rad=Math.max(1,round(w*trunk*(1.04-t*.35)+Math.max(0,y-h+5)*.53));
      for(let x=-rad;x<=rad;x++) {
        const k=(x+rad)/(2*rad);
        let tone=x===-rad||x===rad?0:k<.4?5:k<.57?4:k<.76?2:1;
        if(t>.68||y===h-1) tone--;
        if(white && r()<.15) tone-=2;
        if(r()<.13)tone++;
        dot(cx+x,y,tone,white?8:7);
      }
    }
    for(const side of [-1,1]){
      const span=round(w*trunk*((pine?1.7:2.25)+r()));
      wood(mx+side,h-5,mx+side*span,h-1-(r()>.5?1:0),1.4,side===-1?5:4);
    }
    // Broken clusters maintain broad shadow masses at native play zoom.
    if(!pine) {
      const name=plans[style][id%plans[style].length];
      const pendulous=name==='willow'||white;
      const shape=crowns[name];
      for (let i=0; i<shape.length; i++) {
        const [x,y,u,v]=shape[i], cx=round(mx+mirror*(x-50)*.0097*w+(r()-.5)*1.8);
        const cy=round(y*h*.0095+(r()-.5)*1.6);
        const rx=round(w*u*.0096), ry=round(h*v*.0087);
        const bright=(.55-cx/w)*2.5+(.46-cy/h)*5.85+(r()-.45)*1.6;
        const edge=Array.from({length:18},()=>r()*.22-.11);
        for(let py=-ry-1;py<=ry+1;py++)for(let px=-rx-1;px<=rx+1;px++) {
          const nx=px/rx,ny=py/ry;
          const d=nx*nx+ny*ny;
          if(d>1.25)continue;
          const j=9+Math.floor(Math.atan2(ny,nx)*2.82);
          const cut=1+edge[j]*1.6+r()*.14;
          if(d>cut) continue;
          const light=3.24+bright-ny*3.2-nx*1.6-d*1.9;
          dot(cx+px,cy+py,light);
        }
        // Tops are laid in stepped strokes, with a dark underside and a
        // few separate highlights. The side in shade stays almost solid.
        for(let j=0;j<rx*ry*.34;j++){
          const nx=r()*1.88-.94,ny=r()*1.8-.94,d=nx*nx+ny*ny;
          if(d>1)continue;
          const px=round(cx+nx*rx),py=round(cy+ny*ry);
          const tone=round(5.16+bright-ny*3.64-nx*1.85-d*.91+(r()-.5)*2.1);
          dot(px-1,py+1,tone-4); dot(px,py+1,tone-4);
          dot(px,py,tone);dot(px+1,py,tone);
          if(r()<.62){dot(px-1,py,tone-1);dot(px-2,py+1,tone-1);}
          if(r()<.36){
            dot(px,py-1,tone+1);dot(px+1,py-1,tone);
            if(tone>6)dot(px+2,py,tone-1);
          }
        }
        for(let n=0;n<rx*.7;n++) {
          const nx=r()*1.92-.96, len=1+(r()*(pendulous?ry*.86:2.75)|0);
          const px=round(cx+nx*rx),py=round(cy+Math.sqrt(1-nx*nx)*ry)-1;
          const tone=1+bright-nx*1.2+r();
          for(let j=0;j<len;j++) {
            dot(px,py+j,tone);if(j%3===1) dot(px-1,py+j,tone+1);
          }
        }
      }
    } else {
      const profile=pines[(id+(style==='fir'?2:0))%pines.length];
      const sweep=[.24,.52,.37,.64,.34,.64,.45,.19,.24,.74,.41,.31][id%12];
      const offset=mx+round(slant*w);
      for(let t=profile.length-2;t>=0;t-=2) {
        const top=t?round(profile[t-2]*.01*h*.95)-1:0;
        const end=round(profile[t]*.01*h),len=end-top;
        const cx=round(mx+(offset-mx)*(1-end/h)), rad=(mx-1)*profile[t+1]*.01*(t===0?.53:1);
        const bright=2.64-end/h*3.94;
        const hem=Array.from({length:w},()=>r());
        for(let side of [1,-1]) {
          const wide=rad*(.72+r()*.34),lift=.1+sweep*.45+r()*.18;
          const sun=side<0?1.35:-.85;
          for(let j=0;j<=wide;j++) {
            const s=j/wide, x=cx+side*j;
            const peak=top+len*(1-lift)*Math.pow(s,.76);
            const bot=end-len*lift*s*s+hem[j]*(h>42?2:1);
            for(let y=round(peak);y<=round(bot);y++) {
              const d=(y-peak)/(bot-peak+1);
              dot(x,y,3.3+sun+bright-d*5.2-hem[j]*.84-(s<.12?.65:0));
            }
          }
          // Needle tips run in arcs under each arm, with two-tone ends.
          for(let j=0;j<wide*.73;j++) {
            const k=r()*.93,s=wide*k;
            const x=round(cx+side*s), y=round(top+len*(1-lift)*Math.pow(k,.78));
            const dx=Math.max(2,round((1-k)*wide*.68)), dy=round((1-k)*len*(.48+r()*.26));
            const light=4.7+sun+bright+r()*1.55;
            const steps=Math.max(dx,dy);
            for(let i=0;i<=steps;i++) {
              const u=i/steps,px=round(x+side*dx*u),py=round(y+dy*(u*1.35-u*u*.38));
              dot(px,py+1,light-3.5-u); dot(px,py,light-u);
              if(i%3===2)dot(px+side,py+1,light-u-.5);
            }
          }
        }
        for(let k=0;k<5;k++) {
          const dx=(k-2)*.16*rad,x=cx+dx;
          const y=top+len*(.2+r()*.25+Math.abs(k-2)*.09);
          const l=round(len*(.42+r()*.23)),sun=4.15+bright+(k<=2?1:0)+r();
          for(let i=0;i<l;i++){
            const xx=round(x+dx*i/l*.59);
            dot(xx+1,y+i,sun-2.3); dot(xx,y+i,sun-i/l*2);
            if(i%3===2)dot(xx-1,y+i,sun-i/l);
          }
        }
        // Fine twigs and sunlit branch tips on the windward edge.
        for(let side of [-1,1])for(let j=0;j<rad*.51;j++){
          const s=.24+.65*r(),x=round(cx+side*s*rad),y=round(top+len*(.74-sweep*.55)*s);
          const n=side===-1?8.4+bright+r():4.9+bright+r();
          dot(x,y,n);dot(x+side,y,n-.3);dot(x+side*2,y+1,n-.7);dot(x,y+1,n-1.5);dot(x+side,y+1,n-1);
          if(t>0 && r()<.7){dot(x+side*2,y,n-1.8);dot(x+side*3,y,n-.5);}
        }
      }
      for(let j=0;j<h*.17;j++) {
        dot(offset,j,9-j*.22);
        if(j>1)dot(offset+1,j,5-j*.2);
        if(j%3===2){dot(offset-1,j,9);dot(offset-2,j+1,8);dot(offset-1,j+1,8);}
      }
    }
    // Darkest ink is reserved for edges facing away from the light.
    for(let y=h-2;y>=1;y--)for(let x=w-1;x>=1;x--){
      const i=(y*w+x)*4;
      if(!a[i+3]&&(a[i+3-w*4]||a[i-1]))dot(x,y,0);
    }
    // A narrow young spruce shows just the heartwood and two root tips
    // below the skirt. The taller pines keep their full root flare.
    if (pine && w <= 21 && h <= 29) {
      const from = (h-1)*w*4;
      a.fill(0, from);
      for (let dx=-2; dx<=2; dx++) dot(mx+dx, h-1, [0,4,3,1,0][dx+2], 7);
    }
    return img;
  }
  /* THE BASE PICTURE IS PAINTED ONLY WHEN SOMETHING READS IT. Every tree the
     world lays is this one recoloured (MeadowArt.canopy, then the hue coat),
     and making a canvas and uploading to it was over half of what a tree cost
     to open a world with, for a picture nobody saw. `_cfPx` hands its pixels
     to the recolour with no canvas between; `fill` lays them on the canvas for
     the few that ask it for its alpha (R._treeArt: a man behind a tree). */
  function fill(c) {
    if(c && c._cfPx && !c._cfFull) { c.getContext('2d').putImageData(c._cfPx(),0,0); c._cfFull=true; }
    return c;
  }
  function paint(source,t) {
    if(!source || !source._cfName) return source;
    let group=cache.get(source);
    const variant=((Math.imul(t.wx,73856093)^Math.imul(t.wy,19349663))>>>0)%3;
    if(group && group[variant])return group[variant];
    const style=source._cfName.split('-')[0];
    if(!plans[style]) return source;
    const letter=source._cfName.charCodeAt(source._cfName.length-1)-97;
    if(!group)cache.set(source,group=[]);
    const c=document.createElement('canvas');
    c.width=source.width; c.height=source.height; c._cfName=source._cfName; c._cfFlip=source._cfFlip;
    c._cfHit=source; // Preserve the original click mask separately from the new outline.
    c._cfPx=()=>make(source,style,letter,variant);
    return group[variant]=c;
  }

  // Forest orders use the original silhouettes from the 275w5 undergrowth
  // catalogue. Each entry contains the width and a bit per pixel, left
  // to right from the low bit of each scanline. No second image fetch.
  const footprints = {
    "bloom-s-a": [24,31744,261632,14679808,16777214,16777214,16777214,8388606,4194302,4194302,4194298,8388604,16777214,16777215,16777215,16777215,16777215,6160221],
    "bloom-s-b": [24,63488,130048,2096640,4194040,8388606,16777214,16777214,16777214,12582910,4194302,8388606,16777214,16777215,16777215,16777215,16777215,6160221],
    "bloom-s-c": [15,992,2032,16382,32766,32766,32766,32767,32767,32767,32767,12285],
    "bush-s-a": [15,496,1016,2044,16380,32764,32766,32766,32767,32767,32767,32767,12285],
    "bush-s-b": [15,1984,4064,8176,8176,16368,32760,32764,32766,32767,32767,32767,32767,12285],
    "bush-s-c": [15,992,2032,4088,4088,16380,32766,32766,32766,32767,32767,32767,32767,12285],
    "dead-s-a": [21,8192,28672,28672,14350,14364,30840,1603824,1850816,933312,475008,262016,262016,65280,32560,16240,16352,16320,16256,16128,16128,32640,32640,32640,32640,65472,131040,118240],
    "dead-s-b": [19,2048,7424,8064,8064,401280,466816,237440,122752,65408,65408,32640,16304,16368,8160,8128,8064,8064,8064,8064,16320,16320,16320,32736,65520,59120],
    "dryg-s-a": [19,4096,14336,15360,400384,461872,232560,117872,50912,59104,30656,423884,491484,262136,262128,131059,393207,327678,458748,524287,524286,131068,131064,65528],
    "dryg-s-b": [19,48,2160,3184,52960,59104,30694,489420,245724,131064,131056,65523,458751,524287,262138,262143,262142,131068,65532,65528],
    "dryg-s-c": [19,3072,35840,50800,59104,30432,30694,489422,245724,131064,131058,393207,524287,131068,65531,262142,262142,131068,131064,65528],
    "dryg-s-d": [19,4096,14336,15360,408576,461872,232560,117872,50912,59104,30658,423884,491484,262136,262131,131063,131071,65534,524284,262143,262143,131070,131068,65528],
    "fallen-s-a": [25,393216,8323100,16777214,33554431,33554431,33554431,33554430,33554431,33554431,16777215,8388606],
    "fallen-s-b": [25,1022,8388606,16777215,16777215,16777214,16777212,8387584],
    "fallen-s-c": [19,32,96,32972,49660,25080,259040,524160,262136,65534,258878,511500,196608],
    "fallen-s-d": [19,8192,12288,6144,105472,261144,131000,32752,262140,523326,232460,1536],
    "fern-s-a": [17,6240,4064,16368,16368,32760,65528,32764,65532,32764,131071,114683,4032,4032,1984,1920],
    "fern-s-b": [17,6240,4064,16368,16368,32760,65528,32764,65532,32764,131071,114683,2016,4032,1984,1920],
    "fernd-s-a": [15,1632,28662,16382,32766,16382,16382,32766,14304,2016,960],
    "fernd-s-b": [15,7224,4088,16380,16380,8188,16380,16380,8188,2016,992,960],
    "fernd-s-c": [19,6528,32736,65504,32752,65520,65520,294899,524287,491511,8128,3968,3840],
    "rock-s-a": [15,992,4080,8184,8184,16376,16380,32764,32766,32766,16380,8184,448],
    "rock-s-b": [15,4032,8176,16376,16380,16380,32766,32766,16380,4088,992],
    "rock-s-c": [16,960,8184,16380,32766,32766,65535,65535,65535,16382,1008],
    "rock-s-d": [16,480,2040,8188,16382,32767,65535,65535,65534,32764,1000],
    "sapling-s-a": [17,768,1920,4088,4088,4088,65532,65532,32766,65535,131071,131071,131071,65532,32764,30076,10204,896,768,768,896,4032,640],
    "sapling-s-b": [16,448,2000,4088,4088,16376,32764,32766,8191,16383,32767,65533,65532,49150,32767,12287,12287,8154,3474,384,384,384,960,2016],
    "sapling-s-c": [18,7680,16256,8160,65520,131056,262128,262140,262140,262140,131064,262128,130276,122638,7999,447,511,238,96,224,480,448,992,448],
    "shroom-s-a": [24,992,2040,4092,2039806,4169727,8376319,16761855,16762878,8357872,4182000,4194288,8388600,8388604,8388600,4194300,917496,81856],
    "shroom-s-b": [24,992,4088,2039804,4169726,8376319,16761855,16762879,8357886,4182000,4194288,8388600,8388604,8388600,4194300,917496,81792],
    "shroom-s-c": [23,496,1020,2046,4094,2068479,4179967,8381439,8381438,8381432,4179960,2093051,2097150,4194300,4194302,4194302,2097150,458744,40928],
    "shroom-s-d": [24,2032,4092,8190,2039806,4165631,8374271,16761342,16744928,8324032,998336,3112896,8388568,8388604,8388600,4194300,917496,81856],
    "shroom-s-e": [24,2032,4092,8190,2039806,4165631,8374271,16761342,16744928,8324032,984000,3111872,8388568,8388604,8388600,4194300,917496,81856],
    "thorn-s-a": [17,512,768,268,1804,8472,12560,12436,70808,101048,35504,19939,11750,10184,29616,7136,4032,16368,32760,8160],
    "thorn-s-b": [18,256,512,1544,1176,9392,8992,25424,13206,203164,39864,57264,20327,20046,126616,30704,16352,8128,16368,32760,8160],
    "thorn-s-c": [20,2048,1024,1080,72312,40688,61376,59335,123807,25502,144376,145328,933872,434150,233436,126904,61424,32736,16320,32736,65520,16320],
    "thorn-s-d": [19,512,512,196864,233872,233656,45280,28896,30923,408014,236959,109979,520123,53234,59383,63454,16382,8177,4064,16368,32760,8160]
  };
  function keepFootprint(source) {
    const rows = footprints[source._cfName];
    if (!rows || rows[0] !== source.width || rows.length !== source.height + 1) return;
    const c = document.createElement('canvas');
    c.width = source.width; c.height = source.height;
    const g = c.getContext('2d');
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        if (!(rows[y + 1] & (1 << x))) continue;
        let n = 1; while (x + n < c.width && rows[y + 1] & (1 << (x + n))) n++;   // a run a call, never a pixel
        g.fillRect(source._cfFlip ? c.width - x - n : x, y, n, 1);
        x += n - 1;
      }
    }
    source._cfHit = c;
  }
  return {paint, fill, keepFootprint};
})();
