"use strict";
/* The harvest piece retains its catalogue bounds and foot. Apple canopies
   fit inside their own tile and the harvest pose still follows the tile key. */
const FruitArt = (() => {
  const tree = [
    '...66..5.', '.5745554.', '465344332', '.34322232',
    '233223121', '12111101.', '.00.0.0..'
  ];
  const wide = [
    '....55...', '.6654.44.', '543354332', '434323222',
    '22322211.', '1211101..', '.0.0.0...'
  ];
  const sprays = [
    ['..56....','.674354.','45344342','34232312','1221121.','.01001..'],
    ['.66..54.','45435332','34323422','.3232121','..12111.','..00..0.'],
    ['....66..','.554344.','46352342','43223331','2231211.','.1000.0.']
  ];
  const root = [
    'xx.....xx','xbx...xax','.xax.xbxx','..xbxcax.','...xcay..',
    '...xbay..','...xcax..','..xcbayx.','xbyaxxybx'
  ];
  const leaf = ['..55..','.64343','432432','232231','12111.','.000..'];
  const apple = ['.4.', 'Ppd', 'prd', '.d.'];
  const bud = ['pr', 'rd'];
  const twins = ['pr..', 'rd.P', '..rd'];
  const wood = {x:'#211923', y:'#522d26', a:'#7f4325', b:'#c47734', c:'#f2ac4c'};
  // Shady bramble leaves and rosy fruit differ from the lighter, warmer
  // apple trees. Keep the hue and values in the game's forage family.
  const appleRamps = [
    '112423 17372c 25512d 497430 80a135 bbd044 f5e363 fff79e',
    '112523 1f4029 33552c 5d7b32 93aa27 d2d642 f8e558 fff6a4',
    '13272a 173c2d 225635 4b843a 8aae3e bfd44b e9e76b fff895'
  ];
  const brambleRamps = [
    '10252a 163e35 21533a 397539 63a047 9bbb45 d1d55b f3e779',
    '112630 123c35 175738 347945 63a046 96c647 d9df63 fcef84',
    '10282a 153a32 23583a 477b35 75a741 a1cb42 d5de57 f6ee7c'
  ];
  const ripe = {d:'#771d22',r:'#d22b16',p:'#ff6331',P:'#ffcf69'};
  const wild = {d:'#7c1934',r:'#c92543',p:'#ff5464',P:'#ffa56e'};

  function finish(source, key, index) {
    const bush=key==='berry-s', big=key==='orchard-l';
    if (!(bush || big || key==='orchard-s')) return source;
    const w=source.width,h=source.height,mx=w>>1, id=index>>1, flip=index&1;
    const c=document.createElement('canvas');
    c.width=w; c.height=h; c._cfName=source._cfName; c._cfFlip=source._cfFlip;
    const g=c.getContext('2d');
    const colors=(bush?brambleRamps:appleRamps)[id%3].split(' ').map(s=>'#'+s);
    const palette={...colors,...wood,...(bush?wild:ripe)};
    // Reflect the branch positions only. Each fruit keeps its lit face
    // pointing to the north-west, even on a reflected bough.
    function stamp(rows,x,y,tone=0) {
      if(flip)x=w-x-rows[0].length;
      for(let j=0;j<rows.length;j++)for(let i=0;i<rows[j].length;i++){
        const a=rows[j][i];
        if(a==='.')continue;
        const b=+a>=2 ? Math.max(1,Math.min(7,+a+tone)) : a;
        g.fillStyle=palette[b];
        g.fillRect(x+i,y+j,1,1);
      }
    }
    if(big) {
      const left=id%3, right=(id>>1)%3, top=id%4-1;
      const low=h-14;
      stamp(root,mx-4,h-9);
      stamp(wide,w-9,low,-2); stamp(tree,0,low-1,-1);
      stamp(tree,mx-4,low+1,-2);
      stamp(tree,w-10,2+right,flip?0:-1);
      stamp(left===2?wide:tree,1,2+left,flip?-1:0);
      stamp(tree,mx-5+top,0);
      stamp(sprays[right],w-8,low-1,flip?0:-1);
      stamp(sprays[left],0,low-2,flip?-1:0);
      stamp(wide,mx-5+right,low-3,0);
      stamp(leaf,mx-4+top,1,1);
      stamp(apple,mx-4+top,2);
      stamp(apple,w-6,3+right);
      stamp(apple,2,low-1+left);
      stamp(apple,mx-1,low+right-1);
      if(id%3!==1)stamp(bud,w-5,low+2);
      if(id%4===0)stamp(bud,6+top,low+3);
    } else if (bush) {
      const high=id%3, wing=id%2, off=(id%5)+1;
      stamp(sprays[high],off,0);
      stamp(sprays[(id+1)%3],0,h-7+wing,flip?-1:0);
      stamp(sprays[(id+2)%3],w-8,h-7+(1-wing),flip?0:-1);
      stamp(leaf,4,h-6,-1);
      stamp(bud,off+2,1+wing);
      stamp(twins,2+wing,h-4);
      stamp(bud,w-4-wing,h-6+high);
      if(high===2)stamp(bud,7,h-4);
    } else {
      stamp(['x...x','.xbax','.xba.','.xca.','xaybx'],mx-2,h-5);
      stamp(sprays[id%3],1,0);
      stamp(leaf,w-6,h-9,-1);
      stamp(leaf,0,h-9);
      stamp(bud,3+id%3,1);
      stamp(bud,1+(id&1),h-6);
      if(id%3!==1)stamp(bud,w-4,h-7+(id&1));
    }
    return c;
  }

  // Compose behind-to-front so a trunk can never cut through the tree in
  // front of it. Keep each crown inside the harvest tile.
  function tile(p, style, seed, level, ap) {
    if (typeof Assets === 'undefined' || !Assets.treePiece || !Assets._hasStyle(style)) return false;
    const r = ART.rng(seed * 7711 + 23), bush = style === 'berry', core = level === 2;
    const jitter = n => Math.floor(r() * (2 * n + 1)) - n;
    const pieces = [], g = p.g, left = r() < 0.5;
    function place(x, y, grown = false) {
      const c = Assets.treePiece(style, grown ? 8 : 4, (r() * 0x7fffffff) >>> 0);
      if (!c) return;
      x = (left ? x : 32 - x) - (c.width >> 1);
      y -= c.height;
      x = Math.max(0, Math.min(32 - c.width, x));
      y = Math.max(0, Math.min(32 - c.height, y));
      pieces.push({ c, x, y, foot: y + c.height });
    }
    if (bush) {
      // Loose, offset arcs leave skylight between the berry sprays.
      const turn = jitter(5), drift = jitter(3);
      place(9 + jitter(3), 12 + turn);
      place(22 + jitter(4), 14 - turn);
      place(13 + jitter(6), 25 + drift);
      if (core || r() < (level ? .57 : .25)) place(24 + jitter(3), 26 - drift);
      if (core && r() < .24) place(15 + jitter(4), 18 + jitter(4));
      if (core && r() < .28) place(8 + jitter(3), 30 + jitter(2));
    } else {
      // A mature fruit tree and its younger neighbours. The harvest pose
      // follows the tile's original even/odd key regardless of the layout.
      const x = 13 + jitter(1), up = jitter(1);
      place(x, 26 + up, true);
      place(26 + jitter(1), 15 - up + jitter(1));
      if (r() < (level ? .64 : .25)) place(26 + jitter(1), 28 + jitter(1));
      if (level && up > 0) place(6 + jitter(1), 11 + jitter(1));
    }
    if (!pieces.length) return false;
    pieces.sort((a, b) => a.foot - b.foot);
    // Low runners and a spreading pool of dappled shade. Compact only
    // towards the centre of a stand. Leave green between crowns and keep
    // the trunks visible down to their roots even in a full orchard.
    for (const { c, x, foot } of pieces) {
      const cx = x + (c.width >> 1), w = (c.width * 0.53) | 0;
      const depth = core ? 4 : 3;
      // A quiet edge of leaf litter under the skirt of an orchard.
      if (!bush && c.width>12) {
        for(let i=0;i<8;i++) {
          const xx=cx+jitter(w), yy=foot+jitter(2);
          p.f(xx,yy,3,1,ap.grass[0]);
          p.f(xx-1,yy-1,2,1,i%3 ? ap.grass[2] : ap.thatch[1]);
        }
      }
      for (let y = -depth; y <= depth; y++) {
        const span = Math.round(w * (1.25 - 0.7 * y * y / (depth * depth)));
        p.f(cx - span + 2 + jitter(1), foot + y - 2, 2 * span + jitter(2), 1, ART.STYLE.SHADOW);
      }
      p.f(cx - w + 1, foot - 2, w * 2, 2, ART.STYLE.SHADOW);
      p.f(cx - w + 3, foot, w * 2 - 3, 1, ART.STYLE.SHADOW);
      for (let i = 0; i < (core ? 2 : 1); i++) {
        const tx = cx + jitter(w), ty = foot + jitter(3);
        p.f(tx, ty - 1, 3, 1, ap.leaf[0]);
        p.f(tx - 1, ty - 2, 1, 1, ap.leaf[4]);
        p.f(tx + 1, ty - 3, 1, 2, ap.grass[4]);
      }
    }
    for (const { c, x, y } of pieces) g.drawImage(c, x, y);
    return true;
  }
  return { finish, tile };
})();
