"use strict";

// Quarried stone and the lode. Coordinates below are native pixels, two
// per world pixel. The small canvas keeps the original catalogue contract.
const MineralArt = (() => {
  const colours = new Map();
  function brush(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d'), image = g.createImageData(w, h);
    const data = new Uint32Array(image.data.buffer);
    function dot(x, y, col) {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      let v = colours.get(col);
      if (v === undefined) {
        const rgb = parseInt(col.slice(1), 16);
        v = (255 << 24) | (rgb >> 16) | (rgb & 65280) | ((rgb & 255) << 16);
        colours.set(col, v);
      }
      data[y * w + x] = v;
    }
    function line(x, y, u, v, col, size = 1) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x - u), Math.abs(y - v))));
      for (let i = 0; i <= n; i++) for (let a = 0; a < size; a++) for (let b = 0; b < size; b++)
        dot(x + (u - x) * i / n + a, y + (v - y) * i / n + b, col);
    }
    function finish() {
      g.putImageData(image, 0, 0);
      return ART.outline(c, 1);
    }
    return { dot, line, finish };
  }

  function stamp(native, source) {
    const c = document.createElement('canvas');
    c.width = native.width / 2; c.height = native.height / 2;
    c._native = native;
    if (source) { c._cfName = source._cfName; c._cfFlip = source._cfFlip; }
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(native, 0, 0, c.width, c.height);
    return c;
  }

  // Bounding boxes for the rear shoulder, cleaved top and loose foreground
  // cobbles. The three banks are fresh, worked, and nearly exhausted.
  const beds = [
    [[18,2,32,29],[4,13,26,25],[35,16,26,23],[15,26,26,19]],
    [[3,11,22,24],[19,1,29,33],[44,19,17,21],[14,25,30,19]],
    [[15,6,37,26],[2,18,29,23],[37,20,24,20],[20,31,18,14]],
    [[6,5,30,32],[29,10,26,26],[4,27,20,16],[25,23,29,22]],
    [[6,11,33,27],[35,17,24,21],[20,28,25,16]],
    [[9,13,22,22],[26,6,27,31],[3,28,18,13],[35,30,22,14]],
    [[4,15,39,24],[35,11,22,22],[22,31,26,13]],
    [[14,8,24,28],[32,13,26,23],[5,29,18,13],[24,28,22,16]],
    [[9,17,30,22],[35,21,19,18],[21,31,17,13]],
    [[5,22,27,19],[26,13,24,23],[38,29,17,14]],
    [[12,15,35,23],[5,32,15,11],[31,30,23,13]],
    [[21,16,30,24],[6,26,22,15],[31,32,17,12]]
  ];
  const loose = [
    [[2,7,21,19],[16,2,25,22],[20,17,15,10]],
    [[2,3,27,23],[24,9,18,17],[12,17,14,11]],
    [[7,2,30,23],[2,13,16,14],[29,12,13,13]],
    [[3,6,33,21],[24,2,17,18],[31,20,9,7]],
    [[2,2,23,23],[17,11,25,16],[29,5,11,10]],
    [[13,2,27,23],[2,9,19,17],[21,16,17,11]]
  ];
  const ledges = [
    [[3,8,23,19],[15,1,29,25],[25,19,17,11]],
    [[4,4,27,22],[28,9,17,17],[10,19,17,11]],
    [[2,11,16,14],[12,3,32,24],[7,20,19,9]],
    [[3,8,40,20],[27,3,14,16],[5,21,12,8]],
    [[7,3,24,23],[25,10,20,17],[12,21,21,9]],
    [[4,13,22,14],[20,2,21,24],[32,19,13,9]]
  ];

  function piece(src, key, index, granite) {
    const A = ART.PALETTE, gold = key === 'gold-l', small = key === 'stone-s';
    const w = src.width * 2, h = src.height * 2;
    const q = brush(w, h), rand = ART.rng(1731 + index * 943 + (granite ? 53 : 0));
    const stone = A.scree || A.granite, metal = A.electrum || A.gold;
    const palette = gold ? [A.ink[0], ...A.lode] : stone;
    const bank = gold ? ledges : small ? loose : beds;
    const id = index >> 1, forms = bank[(id + (granite ? 2 : 0)) % bank.length];
    for (let j = 0; j < forms.length; j++) {
      const [x, y, dx, dy] = forms[j], x0 = index & 1 ? w - dx - x : x;
      const k = rand() * 6.28, slant = rand() * .64 - .32;
      const cut = rand() * .48 - .24, split = (j + id) % 3;
      // Rounded, weathered facets. Break the contour into unequal shoulders
      // and put the light on the same side even on the opposite layout.
      for (let row = 0; row < dy; row++) {
        const b = (row + .5) * 2 / dy - 1;
        const shelf = Math.sin(row * .69 + k) * .048;
        for (let col = 0; col < dx; col++) {
          const a = (col + .5) * 2 / dx - 1 - b * slant * .33;
          const dist = a*a + b*b + .3 * Math.abs(a*b) + .12 * Math.sin(4*a + k) * b + shelf;
          if (dist > 1.06) continue;
          let tone = b < -.25 + a * slant + shelf ? 5 : a < -.4 - b * .3 ? 4 : a > .37 + cut - b * .21 ? 2 : 3;
          if (a + b > .78 || b > .62 + shelf) tone--;
          if (a + b < -.78 && dist < .82) tone = 5;
          if (dist > .84) tone = (a + b < -.15 ? 3 : 1);
          const seam = b + a * (split === 1 ? -.83 : .52) + .26 + Math.abs(a + cut) * .4 + shelf;
          if (Math.abs(seam) < .08 && a < .48 && a > -.69) tone -= 2;
          else if (seam > .075 && seam < .2 && a < .3) tone++;
          if (dist > .96) tone = 0;
          const speck = rand();
          let colour = palette[Math.max(0, Math.min(5, tone))];
          if (tone > 1 && dist < .8) {
            if (speck < .055) colour = palette[tone - 1];
            else if (!gold && tone >= 5 && (speck > .81 || a + b < -.89)) colour = A.peak[5];
            else if (!gold && speck > .76 && tone === 3) colour = A.slate[3];
            else if (!gold && granite && tone >= 4 && a + b < -.25) colour = A.ore[tone - 1];
          }
          // A mineral vein follows the bedding, with pinched sections between
          // nuggets. Two dark lips keep it legible on a light host face.
          if (gold && dist < .83 && dx > 14) {
            const path = (split === 1 ? a : b) + .22 + (split === 1 ? b : a) * .41 +
              .12 * Math.sin((split === 1 ? b : a) * 6 + k);
            const radius = .11 + .105 * (1 + Math.cos((a - b) * 8 + k));
            if (Math.abs(path) < radius + .11) {
              colour = metal[Math.abs(path) > radius ? 0 : path < -.12 ? 5 :
                path < -.02 ? 4 : path < .1 ? (speck > .28 ? 3 : 4) : speck > .52 ? 2 : 1];
            }
          }
          q.dot(x0 + col, y + row, colour || palette[2]);
        }
      }
    }
    const c = q.finish(), g = c.getContext('2d');
    g.globalCompositeOperation = 'destination-over';
    const shade=(x,y,width,height,s) => { g.fillStyle=s;g.fillRect(x,y,width,height); };
    // A single translucent contact across the whole loose cluster.
    // Overlapping stone shadows would leave a dark opaque seam.
    if (small) {
      shade(4,h-4,w-8,2,ART.STYLE.SHADOW);
      shade(8,h-2,w-16,1,ART.STYLE.SHADOW);
    } else for(const [x,y,dx,dy] of forms){
      const cx=(index&1 ? w-x-dx : x)+(dx>>1)+1;
      ART.dropShadow(shade,cx,y+dy-1,Math.round(dx*.72));
      shade(cx-(dx>>2),y+dy,dx>>1,1,ART.STYLE.SHADOW);
    }
    g.globalCompositeOperation = 'source-over';
    return stamp(c, src);
  }
  function finish(c, key, index) {
    const p = piece(c, key, index, false);
    if (key === 'stone-l') p._granite = piece(c, key, index, true);
    return p;
  }
  function pile(slabs, h) {
    const k = Math.imul(h ^ (h >>> 13), 0x85ebca6b) >>> 0;
    const art = slabs[(k >>> 1) % slabs.length];
    return (k & 1) && art._granite ? art._granite : art;
  }
  return { finish, pile, brush, stamp };
})();
