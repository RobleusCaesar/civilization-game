"use strict";
/* Forage is baked at the same resolution as the tree catalog. Each piece
   keeps its original box and foot. The fruit is drawn at its final size,
   so a small apple still has a lit cheek at a one-pixel zoom. */
const FruitArt = (() => {
  // A sunlit sprig, the scalloped edge of a bough, and a young shoot.
  // The shaded pocket below each tier is where the apples hang.
  const bough = [
    '...1411..', '.1564561.', '165454431', '144541322',
    '341342321', '012323101', '.010100..'
  ];
  const spray = [
    '..142.1.', '.1654511', '15444341', '14324221', '01321101', '.100.0..'
  ];
  const shoot = ['.142..', '154531', '143321', '022120', '.01.0.'];
  const fork = [
    'xx.....xx', 'xbx...xax', '.xax.xbxx', '..xbxcax.', '...xbay..',
    '...xcax..', '...xbay..', '..xcbaax.', 'xbaaxxybx'
  ];
  const apple = ['.4.', 'Ppd', 'rrd', '.d.'];
  const bud = ['pr', 'rd'];
  const bunch = ['pr..', 'rd.p', '..rd'];

  // Mix a few fixed, hard palette steps. The low thickets catch a cooler
  // reflected light than the warm, yellow-green crowns over them.
  function swatches(ap, bush, variant) {
    const mix = (a, b, t) => {
      const rgb = [1, 3, 5].map(i => Math.round((1 - t) * parseInt(a.slice(i, i + 2), 16)
        + t * parseInt(b.slice(i, i + 2), 16)));
      return 'rgb(' + rgb.join(',') + ')';
    };
    const L = ap.leaf, shade = bush ? ap.teal[0] : L[1];
    const sun = mix(ap.grass[4], ap.bloom[2], 0.42 + 0.16 * (variant % 3));
    return {
      0: mix(ap.ink[0], L[0], 0.52), 1: mix(L[0], shade, 0.24),
      2: mix(shade, L[0], 0.36), 3: mix(L[3], shade, 0.24),
      4: mix(L[4], ap.thatch[3], bush ? 0.17 : 0.24),
      5: sun, 6: mix(ap.bloom[2], ap.bone[2], 0.28),
      x: ap.ink[0], y: ap.wood[0], a: ap.hide[1], b: ap.hide[3], c: ap.skin[2],
      d: mix(ap.berry[0], ap.red[0], 0.35), r: '#ca2931',
      p: '#fc6542', P: mix(ap.berry[2], ap.skin[3], 0.55)
    };
  }

  function finish(source, key, index, ap) {
    const bush = key === 'berry-s', big = key === 'orchard-l';
    if (!(bush || big || key === 'orchard-s')) return source;
    const w = source.width, h = source.height, mx = w >> 1;
    const id = index >> 1, flip = !!(index & 1);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c._cfName = source._cfName; c._cfFlip = source._cfFlip;
    const g = c.getContext('2d'), palette = swatches(ap, bush, id);
    // Mirror the branching, never the sunlight.
    function stamp(rows, x, y, light = 0) {
      if (flip) x = w - x - rows[0].length;
      for (let j = 0; j < rows.length; j++) {
        const row = rows[j];
        for (let i = 0; i < row.length; i++) {
          const k = row[i];
          if (k === '.') continue;
          const tone = light && k >= '2' && k <= '6' ? Math.min(6, +k + light) : k;
          g.fillStyle = palette[tone];
          g.fillRect(x + i, y + j, 1, 1);
        }
      }
    }
    if (big) {
      const base = h - 8, high = id % 3, off = id % 2;
      stamp(fork, mx - 4, h - 9);
      stamp(bough, mx - 5, base - 6, -2);
      stamp(bough, 0, base - 7 - off, -1);
      stamp(bough, w - 9, base - 7, -2);
      stamp(bough, 1, 2 + high);
      stamp(bough, w - 10, 3 + off, -1);
      stamp(bough, mx - 5 + high, 0);
      stamp(spray, 0, base - 7 - off, flip ? -1 : 0);
      stamp(spray, w - 8, base - 7 + off, flip ? 0 : -1);
      stamp(spray, mx - 4 + off, base - 8);
      stamp(spray, 2 + off, 1 + high, 1);
      stamp(shoot, mx - 1 + high, off, 1);
      stamp(shoot, mx - 3 + off, base - 5, -2);
      stamp(apple, mx - 3 + high, 3 + off);
      stamp(apple, 2 + off, 4 + high);
      stamp(apple, w - 6 - off, 4 + (id % 3));
      stamp(apple, mx - 2 + off, base - 5);
      stamp(bud, w - 5, base - 4 + off);
      if (high !== 2) stamp(bud, 3, base - 4);
    } else if (bush) {
      const offset = 2 + id % 3;
      stamp(spray, offset, 0);
      stamp(spray, 0, h - 7, flip ? -1 : 0);
      stamp(spray, w - 8, h - 7, flip ? 0 : -1);
      stamp(shoot, w - 6, h - 5, -2);
      stamp(shoot, 1, h - 5, -2);
      stamp(shoot, offset + 1, h - 6, -1);
      stamp(bud, offset + 1, 2 + (id % 2));
      stamp(bunch, 2, h - 4);
      stamp(bud, w - 5 + (id & 1), h - 6);
      if (id % 3 === 1) stamp(bud, w - 6, h - 3);
    } else {
      stamp(['x...x', '.xbax', '.xba.', '.xca.', 'xaybx'], mx - 2, h - 5);
      stamp(spray, 1, 0);
      stamp(shoot, w - 6, h - 8, -1);
      stamp(shoot, 0, h - 8);
      stamp(bud, 3 + id % 3, 1);
      stamp(bud, 1 + (id & 1), h - 6);
      stamp(bud, w - 4, h - 7 + (id & 1));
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
      if (core && r() < .35) place(15 + jitter(4), 18 + jitter(4));
      if (core && r() < .47) place(8 + jitter(3), 30 + jitter(2));
    } else {
      // A mature fruit tree and its younger neighbours. The harvest pose
      // follows the tile's original even/odd key regardless of the layout.
      const x = 14 + jitter(5), up = jitter(4);
      place(x, 26 + up, true);
      place(25 + jitter(3), 17 - up + jitter(2));
      if (r() < (level ? .64 : .25)) place(24 + jitter(3), 28 + jitter(3));
      if (level && (up > 0 || core)) place(6 + jitter(2), 11 + jitter(2));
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
      for (let i = 0; i < (core ? 4 : 2); i++) {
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
