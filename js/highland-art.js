"use strict";
/* Bedrock and weathering at world-pixel resolution. Only the colour
   changes on the sorted mountain strips. Their alpha, bounds, row and
   the simulation's rock coverage all remain the kit's. */
const HighlandArt = (() => {
  const clamp = t => Math.max(0, Math.min(1,t));
  const hash = (x,y) => {
    let h = Math.imul(x,0x1f123bb5) ^ Math.imul(y,0x4cf5ad43);
    h = Math.imul(h ^ (h >>> 16),0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const rgb = s => s.split(' ').map(v => [0,2,4].map(j => parseInt(v.slice(j,j+2),16)));
  const rock = {
    granite: rgb('202028 2d2b34 393944 494851 5c5960 726b6c 88807b 9d9386 b5a894 cec0a5 e4d7b8 f9ebce'),
    slate: rgb('191e2a 252b39 303745 3d4756 4c5966 616f7a 768692 909ea1 aeb8b5 c7cfc4 e0dfc8 fbf2d4'),
    limestone: rgb('23232a 323038 434047 545157 686569 807b77 979388 b1a993 cac2a8 e0d7b7 efe6c8 fff5dc'),
    sandstone: rgb('241f29 342a34 46363c 584345 71544c 886657 a07a61 b78f70 cea67f e3bf94 f0d3a6 fce8c2')
  };
  const moss = rgb('242d22 344124 45532a 606d35 828e43 a8ac55 c5bf71');
  const gravel = rgb('373033 4c4140 67574b 87735c a58d6b bda57b');
  function set(d,o,c) { d[o]=c[0]; d[o+1]=c[1]; d[o+2]=c[2]; }
  function mix(d,o,c,t) {
    for(let j=0;j<3;j++) d[o+j] += (c[j]-d[o+j])*t;
  }
  // Cliff beds tilt and pinch out. Coordinates run through adjacent
  // pieces so a ledge can continue from a ridge into its neighbour.
  function bed(x,y,sediment) {
    const u = x + (y>>2), j = (u+((y+13)>>3))>>4;
    const dip = y + (x>>3) + (x>>5) + ((x+2*y)>>5) + ((x+y+((x>>4)&3))>>4);
    const b = Math.floor(dip/13), rem = dip-b*13;
    const f = hash(j,b+310);
    if (rem===0 && f<sediment) return -2;
    if (rem===12 && f<sediment) return 1;
    const joint = u + (y>>3) + (b*3);
    if ((joint&15)===0 && f>.69) return -1;
    return hash(u>>3,dip>>2)>.8 ? 1 : 0;
  }

  function range(strips,bx,by,w,h,terr) {
    const P=rock[Tiers.geo().name] || rock.granite;
    const sediment=Tiers.geo().strata*3.4;
    const owner=new Uint16Array(w*h), val=new Uint8Array(w*h);
    const buffers=[];
    // Read the visible surface in precisely the order a villager sees it.
    for(const st of strips) {
      const g=st.c.getContext('2d'), sw=st.c.width, sh=st.c.height;
      let im;
      try { im=st.px || g.getImageData(0,0,sw,sh); } catch (_) { return null; }   // the painter hands its pixels over: no canvas read back
      buffers.push({st,g,im});
      const d=im.data;
      for(let y=0;y<sh;y++) {
        let i=(st.y-by+y)*w+st.x-bx;
        for(let x=0;x<sw;x++,i++) {
          const o=(y*sw+x)*4;
          if(d[o+3]<128) continue;
          owner[i]=buffers.length;
          val[i]=(d[o]*3+d[o+1]*6+d[o+2])*.1;
        }
      }
    }
    // Distance above the visible foot, independent of the individual
    // sprite bottoms. Buried feet lose their ink and share a shaded saddle.
    const rise=new Uint8Array(w*h);
    for(let i=w*h-1;i>=0;i--) if(owner[i]) rise[i]=Math.min(255,1+(rise[i+w]||0));
    for(let z=0;z<buffers.length;z++) {
      const {st,g,im}=buffers[z], d=im.data, sw=im.width, sh=im.height;
      const depth=hash(st.x,st.y);
      const ribs=new Int16Array(sw);
      for(let x=0;x<sw;x++) ribs[x]=Math.round(4*Math.sin((st.x+x)*.083)+2*Math.sin((st.x+x)*.25));
      for(let y=0;y<sh;y++) for(let x=0;x<sw;x++) {
        const o=(y*sw+x)*4, X=x+st.x, Y=y+st.y, i=(Y-by)*w+X-bx;
        if(d[o+3]<128 || owner[i]!==z+1) continue;
        const v=val[i], f=rise[i], t=y/sh;
        const left=owner[i-1], right=owner[i+1], up=owner[i-w], down=owner[i+w];
        const join=left&&right&&up&&down&&(left!==z+1||right!==z+1||up!==z+1||down!==z+1);
        const ridge=!up || !left;
        const grain=hash(X,Y), slope=bed(X,Y+ribs[x],sediment);
        const cover=hash((X+(Y>>1))>>3,Y>>2);
        if(d[o+1]>d[o]+6 && d[o+1]>d[o+2]) {
          set(d,o,moss[Math.min(6, Math.floor(v/23)+(cover>.77?1:0))]);
          continue;
        }
        // Preserve the large planes and cuts, with light falling across
        // the top left shoulder and reflected sky light on the right.
        let l=v;
        if(join && v<70) {
          const adjacent=(val[i-w]+val[i+w]+val[i-1]+val[i+1])*.25;
          l=Math.max(l,adjacent*(t>.54 ? .94 : .69));
        }
        let tone=(l-32)*.055+1.05 + (depth-.5)*1.7 + (1-t)*1.45;
        tone+=slope*(l>75 ? .74 : .38);
        if(grain>.958) tone+=.78;
        const side=val[i-1]-val[i+1];
        if(l>120 && (side < -31 || val[i-w]<v-39)) tone+=1.3;
        if(l<100 && side>39) tone-=.82;
        if(ridge && f>8 && v<65) tone=1.5+depth;
        if(join && down!==z+1 && t>.5) tone-=.45;
        const base=clamp(1-f/(10+cover*10));
        // Edge light on chipped shoulders, occlusion below projecting beds.
        // Share the broken bedding and green shelves across adjoining fragments.
        if (l>115 && slope>.35 && val[i+w]<l-18) tone+=1.15;
        if (l<108 && up && val[i-w]>l+26) tone-=.85;
        tone-=base*1.85;
        set(d,o,P[Math.min(11,Math.max(0,Math.floor(tone)))]);
        // Moss follows cracks and fans of scree, not a horizontal stripe.
        if ((t>.38 || f<26) && l<146) {
          // Fold a little vegetation into sheltered seams, keeping
          // the upper rock exposed. Shared coordinates cross sprite joins.
          const pocket=Tiers._vn2(X+Y*.38,Y,17,9,1207);
          if (pocket>.46) {
            const sun = val[i-w]<l-14 || ridge;
            const amt = Math.min(.94,(pocket-.46)*2.2);
            mix(d,o,moss[Math.min(6,(l/29+grain+(sun?1.4:0))|0)],amt);
          }
        }
        if(f<22 && t>.36) {
          const wedge=f+4*grain+ribs[x];
          if(wedge<4+cover*9 && cover>.32)
            mix(d,o,moss[Math.min(5,Math.floor(l/37)+1)],.36+cover*.48);
          else if(f<7) mix(d,o,gravel[Math.min(5,l/34|0)],.5);
        }
      }
      g.putImageData(im,0,0);
      st.px=null;
    }
    return apron(bx,by,w,h,rise,terr,P);
  }
  // Broken rock faces. A shallow, brightly lit upper plane and a short
  // southeast face keep fragments in the same perspective as the wall.
  const slab=['...9998...','..a99874..','.87765532.','4654433221','.3222111..'];
  const shard=['..89..','.9754.','465321','.3221.'];
  function stamp(shape,x,y,palette,plot) {
    for(let j=0;j<shape.length;j++) for(let i=0;i<shape[j].length;i++) {
      const v=shape[j][i];
      if (v!=='.') plot(x+i,y+j,palette[parseInt(v,16)],235);
    }
  }
  // An apron lies below units and only on open land. Use the combined
  // silhouette to avoid one shadow for every piece of a range.
  function apron(bx,by,w,h,rise,terr,P) {
    const c=document.createElement('canvas'); c.width=w+32; c.height=h+20;
    const g=c.getContext('2d'), img=g.createImageData(c.width,c.height), d=img.data;
    const TL=CFG.TILE, W=CFG.W;
    function lay(x,y,col,a) {
      const tx=Math.floor((x+bx)/TL), ty=Math.floor((y+by)/TL);
      if(!MapGen.onBoard(tx,ty)) return;
      const t=terr[ty*W+tx];
      if(t!==T.MOUNTAIN && t!==T.GRASS && t!==T.BARREN && t!==T.STUMPS) return;
      if(x>=0 && x<w && y<h && rise[y*w+x]) return;
      const o=(y*c.width+x+16)*4;
      if(d[o+3]>a) return;
      set(d,o,col); d[o+3]=a;
    }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const i=y*w+x;
      if(rise[i]!==1) continue;
      const X=x+bx,Y=y+by;
      const span=6+Math.floor(10*hash(X>>3,Y>>3));
      for(let k=1;k<=span;k++) {
        const v=hash(X,Y+k), fade=1-k/span;
        lay(x,y+k,gravel[v*4|0],(100+v*98)*fade);
        lay(x+(k>>1),y+k,P[0],120*fade*fade);
      }
      if (hash(X+11,Y)>.935 && rise[i-w*6]) {
        const chip = hash(X+2,Y)>.48 ? slab : shard;
        stamp(chip,x-4,y+1,P,lay);
      }
      if(hash(X,Y)>.75) {
        const dy=1+(hash(Y,X)*9|0), len=1+(hash(X,Y+7)*4|0);
        for(let a=0;a<len;a++) {
          lay(x+a,y+dy+1,P[1],184);
          lay(x+a,y+dy,P[a===len-1?4:7],219);
          if(len>2&&a<len-1) lay(x+a,y+dy-1,P[9],215);
        }
      }
    }
    g.putImageData(img,0,0);
    return {c,x:bx-16,y:by};
  }
  function ground(g,art,view) {
    if(!art) return;
    for(const r of art) {
      const a=r.apron;
      if(!a || a.x>view.x1*CFG.TILE || a.y>view.y1*CFG.TILE ||
         a.x+a.c.width<view.x0*CFG.TILE || a.y+a.c.height<view.y0*CFG.TILE) continue;
      g.drawImage(a.c,a.x,a.y);
    }
  }

  // The upper grassland has wind-scoured patches, scattered flakes and
  // low ochre grass. Both the flat and the traced edge use these coordinates.
  function mantle(d,o,x,y,a) {
    const wind=Tiers._vn2(x+y*.45,y,72,42,143);
    const chips=Tiers._vn2(x+y*.47,y,13,6,151);
    const dust=clamp((wind+.38*chips-.63)*2.2);
    const fleck=hash(x,y);
    const bare=dust>.51 && chips+fleck*.16>.73;
    const c=bare ? gravel[fleck>.76 ? 5 : 4] : dust>.38 ? [203,164,90] : [224,206,132];
    set(d,o,c);
    d[o+3]=Math.min(220,Math.round(255*a*(1.2+dust*.75+(bare?1.68:0))));
  }

  // Soften the pass from the centre out. Short oblique marks follow
  // the incline, across its full width even on a multi-tile pass.
  function pass(q,inc,x,y,ov) {
    if(inc.m>0) return;
    const s=inc.s, across=inc.lat, width=inc.wR, along=inc.d<=2?y:x;
    const bend=Tiers._vn2(along,42,23,12,39)-.5;
    const center=width*(.5+bend*.19);
    const r=Math.min(19,width*.33);
    const grain=Tiers._vn2(x,y,5,4,295);
    const dist=Math.abs(across-center)/(r*(.7+grain*.62));
    const f=clamp(5*s)*clamp(6*(1-s));
    if(dist<1.22) {
      const a=clamp((1.22-dist)*1.5)*f;
      const peb=hash(x,y);
      const c=grain>.66 ? [200,169,110] : [165,132,81];
      ov(q,c[0],c[1],c[2],a*(.34+peb*.2));
      const lip=(along+Math.floor(across*.21)+Math.floor(bend*8)+Math.floor(grain*3))&7;
      if(grain>.59 && lip<2) {
        if(!lip) ov(q,248,216,148,.32*a);
        else ov(q,73,55,44,.36*a);
      }
    }
    const shoulder=Math.min(across,width-across);
    if(shoulder<7 && grain>.59) ov(q,84,65,45,.27*(1-shoulder/7)*f);
  }
  function crag(d,w,h,foot,geo,dry) {
    const P=rock[geo] || rock.granite;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const o=4*(y*w+x);
      if(!d[o+3]) continue;
      const v=(d[o]*3+d[o+1]*6+d[o+2])*.1;
      const drop=foot[x]-y, grain=hash(x,y), plane=hash((x+(y>>2))>>2,y>>2);
      if(d[o+1]>d[o]+7 && d[o+1]>d[o+2]) {
        const k=Math.min(6,Math.floor(v/25+plane+grain*.64));
        set(d,o,moss[k]);
        if(dry>.2 || plane>.74) mix(d,o,gravel[Math.min(5,k)],.24+dry*.44);
        continue;
      }
      const shelf=bed(x,y,.44);
      const level=Math.floor(v*.051+.48+(1-y/h)*1.3+shelf*.68);
      set(d,o,P[Math.max(0,Math.min(11,level))]);
      if(drop<12) {
        const edge=clamp(1-drop/12)*(.61+.34*grain);
        mix(d,o,plane>.66 && dry<.65 ? moss[2] : gravel[Math.min(5,v/36|0)],edge);
      }
    }
  }
  return {range,ground,bed,mantle,pass,crag,stamp,slab,shard};

})();
