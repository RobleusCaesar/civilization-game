"use strict";
/* The quarry's cut faces and the gold-bearing host. Paint the inside of the
   loaded pieces once, keeping their exact ink masks, tile origins and wear
   stages. Local coordinates below refer to the catalog, never to world tiles. */
const MineralArt = (() => {
  // 0–5 = the scree's own ink, shadow and silver greys. The quartz lip (6)
  // catches sunlight, the deep planes (7–9) turn blue in the shade.
  const block = [
    '.....111111111....',
    '...11aa5555abb1...',
    '..1aa65555aaaab1..',
    '..56aa55aaa5aaab1.',
    '.65baaaaa5555aaa1.',
    '.566aaa555bb55541.',
    '.a566655566654481.',
    'aa4566666544438871',
    'c44c45654444438871',
    'c44c44444344388871',
    'c44c44444344388771',
    'c44cc4433344388771',
    'c44cc4433334388771',
    'c34cc4433933387721',
    '33394333999387721.',
    '2333993998877721..',
    '.23889998777221...',
    '..122277221111....',
    '....1111100.......',
    '.......0..........'
  ];
  const bench = [
    '......111111......',
    '....1155555511....',
    '...15665555aab1...',
    '..16aaaa5aaaabb1..',
    '.15aaaaa5aaaaab11.',
    '.5baaaa5555aa5481.',
    '156ba5556665548811',
    '156655654444448771',
    '15c666444444338771',
    '14c4c5444443388771',
    '14c444444443388771',
    '14cc45444443388771',
    '1ccc44334443387721',
    '133443333333387221',
    '13343339933338721.',
    '.193333388337721..',
    '..1993388877211...',
    '...1222222111.....',
    '....1111100.......',
    '.......0..........'
  ];
  const split = [
    '....111..11111....',
    '...15551156aa51...',
    '..155aa51155aa41..',
    '.15aaaa51155aaa1..',
    '.5565aaa315566581.',
    '156655aa511455881.',
    '15666555b124438781',
    '154446654214387721',
    '1c4444443224387721',
    '1c4444433321387721',
    '1c4444333332138721',
    '1c4444388831338721',
    '1c4444338829337721',
    '134444338827387221',
    '13333333871238721.',
    '.133393387113721..',
    '.1888933711111....',
    '..122221111.......',
    '....111110........',
    '......0...........'
  ];
  const flank = [
    '....11111....',
    '..11aaa551...',
    '.15a655aaa1..',
    '.56aaaa55581.',
    '165566665481.',
    '156655443481.',
    '1c65444434871',
    '1c44444333871',
    '1c44444338771',
    '1344333338771',
    '133398338721.',
    '.1899777211..',
    '..1221111....',
    '....00.......'
  ];
  const chip = [
    '...1111....',
    '..156551...',
    '.1565aaa1..',
    '.5aaaa5581.',
    '1566555481.',
    '1c456643871',
    '1c444433871',
    '13444333871',
    '.133398721.',
    '..1221111..',
    '....00.....'
  ];
  const pebble = [
    '..1111..',
    '.156551.',
    '.5aaaa1.',
    '15665481',
    '14444371',
    '13443371',
    '.137221.',
    '..1111..'
  ];

  // Back to front. Each box encloses one stone in the corresponding piece.
  // The centre four letters of the large kit are the split, worked faces.
  const large = [
    [[0,0,19,19,block],[17,4,15,16,flank],[8,10,15,13,chip]],
    [[0,0,19,20,bench],[18,5,14,16,flank],[9,12,14,12,chip]],
    [[0,0,18,21,bench],[17,5,15,15,chip],[10,12,14,12,flank]],
    [[0,0,18,19,block],[17,6,15,15,chip],[7,12,15,12,flank]],
    [[0,1,20,21,split],[17,6,15,16,split],[7,13,16,11,flank]],
    [[0,0,19,20,split],[18,5,14,15,flank],[9,13,14,11,split]],
    [[0,0,19,21,split],[17,5,15,16,chip],[10,12,14,12,split]],
    [[0,0,21,22,split],[18,6,14,16,split],[7,13,16,11,chip]],
    [[2,0,18,15,bench],[20,2,10,10,chip],[0,9,12,14,flank],[17,10,15,14,block],[11,20,6,4,pebble]],
    [[0,0,20,20,split],[21,12,11,12,flank],[0,16,9,8,pebble],[10,17,11,7,chip]],
    [[4,3,15,16,block],[18,7,11,11,chip],[11,13,12,10,flank]],
    [[6,0,15,13,bench],[0,7,11,12,chip],[19,5,13,12,flank],[11,14,11,10,split]],
  ];
  const small = [
    [[0,0,14,13,block],[13,3,9,10,chip],[7,8,10,7,pebble]],
    [[0,0,13,14,flank],[12,3,9,11,pebble],[6,8,10,8,chip]],
    [[0,0,13,14,bench],[12,4,9,10,chip],[7,9,10,7,pebble]],
    [[0,0,15,14,block],[10,6,11,9,chip]],
    [[0,0,15,14,bench],[12,5,9,10,flank]],
    [[0,0,14,14,flank],[12,3,10,11,chip],[8,8,9,8,pebble]],
  ];

  function quarry(put, key, index, w, h, AP) {
    const bed = typeof R !== 'undefined' && R.SCREE_RAMP || [AP.ink[0], AP.granite[1], AP.granite[2], AP.granite[3], AP.granite[4], AP.ore[5]];
    const rock = [...bed, AP.bloom[3], AP.crag[3], AP.peak[1], AP.peak[2], AP.bone[2], AP.rock[4], AP.granite[4]];
    const kit = key === 'stone-s' ? small : large;
    const boxes = kit[(index >> 1) % kit.length];
    const flip = index & 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let col = 1;
      for (const [left, top, width, height, art] of boxes) {
        const u = x - (flip ? w - left - width : left), v = y - top;
        if (u < 0 || v < 0 || u >= width || v >= height) continue;
        const row = art[Math.floor((v + 0.5) * art.length / height)];
        const face = row[Math.floor((u + 0.5) * row.length / width)];
        if (face !== '.') col = parseInt(face, 16);
      }
      put(x, y, rock[col]);
    }
  }

  // A low outcrop, with a broad sun-facing table and a short, broken
  // front face. Inclusions cross the ledges in pockets of native gold.
  function seam(put, w, h, index) {
    const palette = ['#1b1921','#322f36','#51454a','#695854','#837167',
      '#92775e','#af9775','#c0ac88','#754222','#b56a23','#e39724',
      '#ffbf32','#ffdd59','#fff3af'];
    const id = index >> 1;
    const rnd = ART.rng(8199 + id * 911);
    const shelf = 5 + id % 3, ridge = 6 + (id * 7 % 9);
    const face = (x, y) => {
      const lip = shelf + Math.floor((x - ridge) * .23);
      if (x < 5 - (y >> 2)) return y < 9 ? 5 : 3;
      if (x > 16 + (y >> 2)) return y < 7 ? 3 : 1;
      if (y < lip) return y < 3 ? 6 : x < ridge ? 5 : 4;
      if (y === lip) return x < ridge ? 7 : 5;
      if (y >= 12 - (x >> 3)) return y === 12 - (x >> 3) ? 4 : 1;
      return x < ridge - (y >> 2) ? 3 : x < ridge + 3 ? 2 : 1;
    };
    const paint = (x,y,k) => {
      if (x >= 0 && y >= 0 && x < w && y < h) put(x,y,palette[k]);
    };
    for (let y=0;y<h;y++) for (let x=0;x<w;x++)
      paint(x,y,face(x,y) - (rnd() < .08 ? 1 : 0));
    const crystal = (x,y,rows) => rows.forEach((row,j) => {
      for (let i=0;i<row.length;i++) if (row[i] !== '.')
        paint(x+i,y+j,parseInt(row[i],16));
    });
    const big = ['..ccc..','.ddbb92','ccbaa82','abba982','.98821.'];
    const small = ['.dc.','cba8','a981'];
    const seamX = 8 + id%4;
    crystal(seamX,3+id%2,big);
    crystal(seamX-4,5+id%3,small);
    crystal(seamX+5,7+id%2,small);
    crystal(3+id%4,h-5,['.cb','a91']);
    crystal(seamX+1,9+id%2,['.cb.','daa8','a981']);
    crystal(seamX+3,6,['.bc','b98']);
    if (id%2) crystal(15,3,['bc','a8']);
  }

  function finish(c, key, index, AP) {
    const w = c.width, h = c.height, g = c.getContext('2d');
    let img;
    try { img = g.getImageData(0, 0, w, h); }
    catch (_) { return c; } // Restricted file origin. Keep the original piece.
    const d = img.data;
    const put = (x, y, hex) => {
      const i = (y * w + x) * 4;
      if (!d[i + 3]) return;
      if (y === h - 1 || !d[i + 4 * w + 3] || x === w - 1 || !d[i + 7]) hex = AP.ink[0];
      else if (!x || !y || !d[i - 4 * w + 3] || !d[i - 1]) hex = key === 'gold-l' ? AP.rock[0] : AP.crag[2];
      const n = parseInt(hex.slice(1), 16);
      d[i] = n >> 16; d[i + 1] = (n >> 8) & 255; d[i + 2] = n & 255;
    };
    if (key === 'gold-l') seam(put, w, h, index);
    else quarry(put, key, index, w, h, AP);
    const art = document.createElement('canvas');
    art.width = w; art.height = h;
    art._cfName = c._cfName; art._cfFlip = c._cfFlip;
    art.getContext('2d').putImageData(img, 0, 0);
    return art;
  }

  // Same nine-by-seven silhouette and foot as the little quartz accent.
  function quartz(f, cx, cy, AP) {
    const pal = [AP.ink[0],AP.granite[1],AP.slate[2],AP.slate[4],AP.ore[5],AP.gold[1],AP.gold[2],AP.gold[3],AP.grass[0]];
    const chip = ['..11111..','..17431..','.1476550.','.1465220.','013523220','.1222210.','.8000008.'];
    chip.forEach((row,y) => {
      for (let x = 0; x < row.length; x++) if (row[x] !== '.') f(cx - 4 + x, cy - 3 + y, 1, 1, pal[row[x]]);
    });
  }
  return { finish, quartz };
})();
