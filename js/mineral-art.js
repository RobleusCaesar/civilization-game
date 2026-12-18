"use strict";
/* Pieces are painted directly into the 32-pixel terrain grid. Each slot of
   the old left/right pairs gets its own carving, lit from the upper left.
   No draw-time processing. Keep both the original catalog keys and anchors. */
const MineralArt = (() => {
  // Read the planes from fissure to sun. The quarry shares its six core
  // values with R.SCREE_RAMP. Letters are inclusions, slate or native gold.
  const quarry = ['#14100a','#26282c','#364050','#4b4e55','#546879',
    '#6f7579','#a2a7a6','#999d9c','#e4d5b5','#d5d6cc',
    '#263041','#405265','#887e67','#c4ab7b','#ffebbb','#fff8da'];
  const vein = ['#211b20','#302733','#403545','#524148','#695252',
    '#85695c','#967966','#b09275','#c0a484','#dbc9a1',
    '#693817','#b6681c','#ee971e','#ffbf17','#ffe45b','#fff9cd'];
  const cleft = [
    '.......22222',
    '.....2299997222',
    '...2288fe8775542',
    '..2888e6654a67842',
    '.28ffed6544777642',
    '.26679eedc3566432',
    '26655dbcdee4433231',
    '2486542cd5543224431',
    '2468775465432444431',
    '2656544664332442321',
    '2464323553223432221',
    '2544bdcc4332332211',
    '2544ec434322222110',
    '.243c443222221100',
    '.23234322110000',
    '..123222100',
    '...11000'
  ];
  const crag = [
    '.....22222',
    '....2899962',
    '...289e87642',
    '..28ffd64332',
    '.28fecce54a42',
    '.275543dc4a32',
    '28654b444ca32',
    '2657eb444d4322',
    '244ec3332de652',
    '24db334422cc432',
    '25c344323222211',
    '24334323a243321',
    '232422432343211',
    '25434432222211',
    '233243222221100',
    '1243222111100',
    '.132211000',
    '..1000'
  ];
  const seam = [
    '...........2222',
    '........22299862',
    '.....222887777752',
    '...22889ee77655542',
    '..289ffeecc5543352',
    '.2856dd543beefed442',
    '2665454456777ccb432',
    '2567656799654322221',
    '256678875443332221',
    '24465543432ca3221',
    '25333444cde432110',
    '24554cde43222100',
    '.233bb43322100',
    '.13342221100',
    '..1211000'
  ];
  const shelf = [
    '....22222....222',
    '...29997622228772',
    '..2898fe7656576642',
    '.28887deece8766542',
    '28867542bdfed6665432',
    '298cdddee6523bcee6542',
    '265544665865422bcc431',
    '243444566765444321221',
    '256544432444333222111',
    '24433322233232222100',
    '133344443322222110',
    '.122222321111100',
    '..1111000'
  ];
  const ridge = [
    '..........222',
    '.........29982',
    '.......228ff72',
    '......2867de542',
    '....228677dc332',
    '...286976cdb232',
    '..286865edb43212',
    '..28635fc3354321',
    '.28654dcc3343221',
    '26654ec344322221',
    '2866db344453221',
    '244cb4434322110',
    '24334433322100',
    '134432222110',
    '.132211100',
    '..1100'
  ];
  const bowl = [
    '.....222222',
    '...2288999722',
    '..289998887642',
    '.2876cd7665442',
    '.2dcccefec45642',
    '2888bcdffecdd52',
    '265866cccbb54421',
    '2468866667654421',
    '2455556544443321',
    '25334cd55433321',
    '24322b433432221',
    '12343333222110',
    '.122222211100',
    '...11000'
  ];
  const wedge = [
    '..22222',
    '.28ffe822',
    '2877de57722',
    '29865cd78662',
    '26676ed5688c2',
    '2444577dbcdca2',
    '2453565ceec221',
    '24324654222221',
    '2333433443211',
    '1244322321100',
    '.132222110',
    '..111100'
  ];
  const tooth = [
    '....2222',
    '...28ff72',
    '..2876ed2',
    '..26deb42',
    '.28ec3432',
    '286c442321',
    '2544334221',
    '2443443211',
    '232342221',
    '123322110',
    '.121100'
  ];
  const chip = [
    '.....222',
    '...229872',
    '..289dfe62',
    '.286dcb442',
    '288c665321',
    '254444221',
    '24332211',
    '1222110',
    '.1000'
  ];
  const flake = [
    '....2222',
    '..22988622',
    '.28eedd7662',
    '266c6544432',
    '24433332211',
    '1222211100',
    '.1000'
  ];
  const chiplet = [
    '..222',
    '.29ed2',
    '26dc321',
    '243211',
    '12100'
  ];
  const grit = [
    '.2772',
    '24531',
    '1310'
  ];

  const granite = [
    '......222222',
    '....229ffe9822',
    '...298767fe8982',
    '..2878ee6dd68862',
    '.297dffc4657defe2',
    '.289dcb5668eedc52',
    '26685668876344422',
    '28776688654334221',
    '26666655543844321',
    '26446554434543321',
    '24554435433422321',
    '24583434322232221',
    '.244332222332211',
    '.12333234222110',
    '..122332211000',
    '...1111000'
  ];
  const horn = [
    '.......222222',
    '.....228ffed822',
    '....298ecbdd8862',
    '..22987ee55467652',
    '.289efee565eddd642',
    '.286dc7556dfec5452',
    '2987788665ecb445321',
    '2886cd7cdde65544421',
    '265cec4665544432221',
    '254b43334433224321',
    '246443354333343221',
    '24444332232222211',
    '.123322223222110',
    '..112222111100',
    '....111000'
  ];
  const cap = [
    '....22222',
    '..22999862',
    '.2887cded62',
    '29feedffc642',
    '286cdccb5522',
    '269865576431',
    '256556454321',
    '254433243221',
    '246543233211',
    '13433222110',
    '.122221100',
    '..11000'
  ];
  const flint = [
    '....22222',
    '..229987622',
    '.2897ee97662',
    '2876dffe5542',
    '2657ccbd6742',
    '2865443543421',
    '2665553243221',
    '2455443233211',
    '244323342221',
    '.12333422110',
    '..12221100',
    '...1100'
  ];

  // Each entry is laid in stacking order, from the high back to the near
  // foot. Negative offsets count in from the far edge (-1 is flush).
  const stamps = { A:cleft, B:crag, C:seam, D:shelf, E:ridge, F:bowl,
    G:wedge, H:tooth, I:chip, J:flake, K:chiplet, L:grit, Q:granite, X:horn, Y:cap, Z:flint };
  const widths = Object.fromEntries(Object.entries(stamps)
    .map(([k,rows]) => [k,Math.max(...rows.map(r => r.length))]));
  const piles = [
    // Full: stepped strata, ridge, twins, broad cap, and split crowns.
    'A 3 0 E -1 3 H 0 9 G 8 -1 L -3 -2',
    'B 14 0 C 0 4 H -1 10 J 12 -1 K 4 -3',
    'E 0 0 B 15 2 F 5 -1 K -1 -3 L 0 -2',
    'C -4 0 G 0 4 D -1 -2 K 2 -1 L 10 -3',
    'A -2 0 F 0 5 I -1 -4 J 8 -1 L 3 -2',
    'D 0 1 H -2 0 C -1 -2 I 3 -1 K -10 -2',
    'B 1 0 F -1 4 G 8 -1 K 0 -3 L -3 -4',
    'E 9 0 G -1 8 F 0 7 J 13 -1 K 3 -1',
    // Worked: openings in the crown, lower shelves and loose teeth.
    'B 5 0 H -1 5 H 0 7 C -4 -1 K -1 -4',
    'H 1 1 E 10 0 I -1 9 D 0 -2 L -4 -1',
    'G -8 0 F 0 4 G -1 9 K 4 -1 I 11 -1',
    'C 2 0 H -1 3 I 0 -4 H 10 -1 J -1 -2',
    'H 7 0 H -4 2 D -1 8 G 0 -2 K -9 -1',
    'G 0 3 E -1 0 F 9 -1 L -1 -5 K 0 -1',
    'H -9 0 G 0 3 I -1 7 H 21 -1 J 7 -2',
    'I 1 4 F -6 0 C 0 -3 I -1 -1 L 10 -1',
    // Nearly quarried: broken plates and scree, with gaps down to turf.
    'G 0 1 J -2 3 I 2 -1 F -1 -3 L 13 -2',
    'H -5 2 I 6 0 G 0 -3 K 15 -4 J -1 -1',
    'I 2 3 G -1 0 J 0 -2 L 11 -5 I 13 -1',
    'F 4 0 I -1 3 H 0 -1 J -6 -2 L -1 -5',
    'G 3 3 H -1 6 K 0 -3 I 10 -2 L -5 -1',
    'H 10 2 K -1 5 J 0 -6 I -3 -1 K 6 -1',
    'I 0 5 E 11 0 I -1 -1 K 8 -2 L 0 -4',
    'H 16 0 G 0 4 J -1 -6 I 10 -1 K 1 -1'
  ];
  // A second family surfaces in the same wear stages. The paler bedded
  // granite sits in rounded domes with broken chips along the foothill.
  const granitePiles = [
    'Q 0 0 F -1 3 Y 9 -1 L -4 -2',
    'X -1 0 G 0 6 Z 12 -1 K -1 -3',
    'Z 1 2 Q -2 0 Y 6 -1 I -1 -4',
    'Q 6 0 H 0 10 Y -1 -4 J 11 -1',
    'B 0 2 Y -1 5 Q 7 -1 K -2 -1',
    'Y 2 0 X -1 3 I 0 -3 G 9 -1',
    'C -1 0 F 0 3 Z -3 -1 J 6 -1',
    'Q -1 2 H 1 0 F 4 -1 K -1 -2',
    'Q -6 0 I 0 5 Y 3 -1 K -1 -5 J -7 -2',
    'E 0 3 Y -4 0 Z -1 -2 J 5 -1',
    'X 4 0 Y 0 -3 H -1 -4 K 13 -1',
    'I 0 3 Z 11 0 F -1 -1 J 4 -4 L 1 -1',
    'Y 2 0 E -3 3 Y 10 -1 K 0 -3 L -1 -3',
    'Q 0 0 H -2 4 Z 10 -1 K 1 -3',
    'Z -1 2 C 3 0 K 0 -4 Y 11 -1 L -2 -2',
    'H 9 0 I 0 6 Q -1 -3 J 4 -1',
    'I 4 1 Z -2 4 Y 0 -1 K 15 -4 L -1 -1',
    'J 0 1 Q 12 0 I 2 -3 J -1 -1 K 11 -1',
    'Y 0 4 H 17 0 K 0 -2 Z -1 -1',
    'I -1 3 Z 8 0 J 0 -3 K 14 -2 I -2 -1',
    'G 0 3 Y -2 1 I -8 -1 L 0 -1 K 7 -2',
    'Y 2 0 I 18 2 K 0 -6 Z 6 -1 J -1 -3',
    'I 2 5 Y -7 0 J -1 -5 K 1 -1 I 12 -1',
    'Z 3 4 H -2 3 K 0 -1 J 13 -3 L -1 -1'
  ];

  const loose = [
    'F 0 0 H -1 -1', 'C -1 0 J 0 -1', 'H 0 0 G -1 -1',
    'C 0 0 K -1 -1', 'D 0 0 I 4 -1', 'E -1 0 I 0 -1',
    'G 0 0 I -1 -1 K 5 -1', 'H -2 1 I 0 2 J 5 -1',
    'I 0 0 F -1 -1', 'H 0 0 H -1 0 K 6 -1', 'E 0 0 J -1 -1',
    'F -1 0 K 0 3 I 2 -1'
  ];
  const gold = [
    'Q 0 0 H -1 -1', 'H 0 2 F -1 0 J 6 -1',
    'X 0 0 K -1 -1', 'Z 0 0 I -1 1 J 6 -1',
    'C -1 0 H 0 -1', 'I 0 1 Q -1 -1 K 1 -1',
    'F 0 0 J -1 -1', 'G -1 0 H 0 1 K 7 -1',
    'E -1 0 H 0 -1', 'H 1 0 I -1 0 J 7 -1',
    'G 1 0 H -1 -1 I 4 -1', 'C 0 0 L -1 -5 K -2 -1',
    'I -1 2 Q 0 -1 K -4 -1', 'D -1 0 K 0 -2 L 12 -1',
    'Y 0 0 Z -1 -1 L 4 -1', 'F -2 0 I 0 -1',
    'X 3 0 K 0 -3 I -1 -1', 'H 0 1 F -1 -1',
    'C 3 0 K 0 -1 I -1 -1', 'I -1 0 H 0 0 G 5 -1',
    'D 0 1 H -1 -1', 'Q -1 0 J 0 -1 L -1 -1',
    'F 0 1 H -1 0 K 11 -1', 'Z 0 0 Y -1 0 J 8 -1'
  ];

  // Native gold also breaks through the cooler, upright faces. Preserve
  // the host outline and leave a dark lip under each mineral pocket.
  const pockets = [
    ['.fee.','efddc','dcbba','aa21.'],
    ['..efc','efdc2','cbba.','21...'],
    ['.fe.', 'eddc','cba2'],
    ['efc..','bcdee','.2cba','..aa.']
  ];
  const exposure = [
    [3,8,0, 10,6,2], [13,7,1], [5,9,2, 11,7,1], [3,6,1, 16,4,2],
    [12,7,0], [10,8,3, 15,6,2], [4,7,1, 10,6,2], [12,6,2, 2,5,3],
    [14,8,1], [4,5,0, 16,3,3], [3,5,2], [8,6,3, 3,8,2],
    [4,9,1, 10,7,2], [8,7,3, 14,6,2], [13,8,1, 2,5,2], [11,7,0],
    [7,7,1], [11,8,1, 18,6,2], [7,6,2], [3,4,1, 11,8,2],
    [6,8,3], [11,8,0, 17,5,2], [4,7,3, 16,5,2], [2,6,2, 15,6,1]
  ];

  function paint(plot, spec, w, h, pal) {
    const pieces = spec.split(' ');
    for (let i = 0; i < pieces.length; i += 3) {
      const id = pieces[i], rows = stamps[id];
      const x = +pieces[i + 1], y = +pieces[i + 2];
      const left = x < 0 ? w - widths[id] + x + 1 : x;
      const top = y < 0 ? h - rows.length + y + 1 : y;
      rows.forEach((row, j) => {
        for (let k = 0; k < row.length; k++) {
          if (row[k] === '.') continue;
          const u = left + k, v = top + j;
          if (u >= 0 && u < w && v >= 0 && v < h)
            plot(u, v, pal[parseInt(row[k],16)]);
        }
      });
    }
  }

  function finish(c, key, index) {
    const set = key === 'gold-l' ? gold : key === 'stone-s' ? loose : piles;
    const slot = index % set.length;
    const piece = draw(c, set[slot], set === gold ? vein : quarry, slot);
    if (set === piles) piece._granite = draw(c, granitePiles[slot], quarry);
    return piece;
  }

  function draw(c, spec, palette, slot) {
    const art = document.createElement('canvas');
    art.width = c.width; art.height = c.height;
    art._cfName = c._cfName; art._cfFlip = c._cfFlip;
    const g = art.getContext('2d'), {width:w,height:h} = art;
    const f = (x,y,s) => { g.fillStyle = s; g.fillRect(x,y,1,1); };
    paint(f, spec, w, h, palette);
    if (palette === vein) {
      const hits = exposure[slot];
      g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < hits.length; i += 3) {
        const rows = pockets[hits[i+2]];
        rows.forEach((row,y) => {
          for (let x = 0; x < row.length; x++)
            if (row[x] !== '.') f(hits[i] + x,hits[i+1] + y,vein[parseInt(row[x],16)]);
        });
      }
    }
    // The contact shade follows each individual rock's lower rim,
    // preserving windows of exposed grass between worked stones.
    g.globalCompositeOperation = 'destination-over';
    paint((x,y) => {
      if (x+1 < w && y+1 < h) f(x+1,y+1,'#20172575');
    }, spec, w, h, palette);
    g.globalCompositeOperation = 'source-over';
    return art;
  }

  function pile(slabs, h) {
    // Fold the higher coordinate bits into the choice. A regular stride
    // across a deposit otherwise repeats the same few stones.
    const k = Math.imul(h ^ (h >>> 13), 0x85ebca6b) >>> 0;
    const art = slabs[(k >>> 1) % slabs.length];
    return (k & 1) && art._granite ? art._granite : art;
  }

  function quartz(f, cx, cy, variant) {
    const specs = ['K 0 1','K 1 2','L 3 0 K 0 2','K 2 0 L 0 4'];
    paint((x,y,s) => f(cx-4+x,cy-3+y,1,1,s),
      specs[variant % specs.length],9,7,vein);
  }

  return {finish,quartz,pile};
})();
