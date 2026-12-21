// Dock construction shares a 2x2 plot with the finished quay. Work in 128
// design pixels, leaving the shoreline offset and lateral seat to R.dockPic.
const DockWorks = (() => {
  const cache = new WeakMap();
  // Deck edges across the plot, distance out to the last pile, and the
  // boathouse scaffold [left, baseline, width]. West mirrors east.
  const decks = {
    n: [[45, 74, 104], [50, 85, 101, [13, 38, 39]], [41, 76, 117, [4, 43, 38]]],
    s: [[46, 64, 100], [46, 85, 100, [10, 121, 37]], [42, 88, 101, [3, 121, 40]]],
    e: [[47, 76, 115], [45, 89, 98, [81, 48, 40]], [43, 85, 121, [85, 44, 39]]]
  };
  function draw(base, face, tier, stage) {
    const c = document.createElement('canvas');
    c.width = base.width;
    c.height = base.height;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.scale(c.width / 128, c.height / 128);
    const side = face === 'w' ? 'e' : face;
    if (face === 'w') { g.translate(128, 0); g.scale(-1, 1); }
    const [left, right, length, house] = decks[side][tier - 1];
    const point = (across, out) => side === 'n' ? [across, out]
      : side === 's' ? [across, 127 - out] : [127 - out, across];
    const ink = '#2e2029', oak = '#975332', cut = '#f8c67a', sideWood = '#61372e';
    function rect(x, y, width, height, color) {
      g.fillStyle = color;
      g.fillRect(Math.round(x), Math.round(y), width, height);
    }
    function line([x,y], [u,v], color, width = 1, dy = 0) {
      const n = Math.max(1, Math.abs(u - x), Math.abs(v - y));
      const r = width >> 1;
      for (let i = 0; i <= n; i++)
        rect(x + (u - x) * i / n - r, y + (v - y) * i / n - r + dy, width, width, color);
    }
    function timber(a, b) {
      line(a, b, ink, 5);
      line(a, b, oak, 3);
      line(a, b, cut, 1, -1);
    }
    function pile([x, y], height = 12) {
      const top = y - height;
      rect(x - 5, y - 1, 11, 3, '#1b3541');
      rect(x - 4, top, 9, height + 1, ink);
      rect(x - 3, top + 1, 7, height - 1, sideWood);
      rect(x - 3, top + 1, 4, height - 1, oak);
      rect(x - 3, top + 1, 1, height - 2, cut);
      rect(x - 4, top + 4, 9, 4, ink);
      rect(x - 3, top + 5, 7, 1, cut);
      rect(x - 3, top + 7, 6, 1, '#c78544');
      rect(x - 3, top - 1, 7, 4, ink);
      rect(x - 3, top, 7, 2, cut);
      rect(x, top + 1, 3, 1, oak);
    }
    function scaffold(x, y, width, height) {
      const top = y - height, end = x + width;
      for (const u of [x, end]) pile([u,y], height + 4);
      timber([x, y - 4], [end, top]);
      timber([x, top], [end, y - 4]);
      timber([x - 3, top], [end + 3, top]);
      for (const u of [x, end]) {
        rect(u - 3, top - 2, 7, 6, sideWood);
        for (let i = 0; i < 3; i++) rect(u - 3, top - 2 + i*2, 6, 1, cut);
      }
      // The ladder leans up to the working platform.
      for (let i = 0; i <= height; i += 4)
        line([x + 3 + i / 6, top + i], [x + 12 + i / 6, top + i], cut, 2);
      for (const j of [3, 12]) {
        line([x + j, top - 2], [x + j + height / 6, y], ink, 3);
        line([x + j, top - 2], [x + j + height / 6, y], '#d99453');
      }
    }
    if (stage < 2) {
      const start = stage === 0 ? 14 : 49;
      for (const a of [left, right]) timber(point(a, start), point(a, length));
      for (let i = 0; i <= 4; i++) {
        const d = Math.round(start + (length - start) * i / 4);
        timber(point(left, d), point(right, d));
        for (const a of [left, right]) {
          const p = point(a, d);
          if (tier === 3) {
            rect(p[0] - 6, p[1] - 4, 13, 8, ink);
            rect(p[0] - 5, p[1] - 3, 11, 6, '#857065');
            rect(p[0] - 5, p[1] - 3, 10, 3, '#dbc79d');
          }
          pile(p, tier + 9);
        }
      }
    }
    // Reveal the actual deck from the land edge, keeping the boat off the
    // slip until the last stage. No image reads or per-frame compositing.
    g.save();
    if (stage < 2) {
      const depth = stage === 0 ? 23 : Math.round(length * .66);
      g.beginPath();
      if (side === 'e') g.rect(128 - depth, left - 4, depth, right - left + 9);
      else g.rect(left - 4, side === 'n' ? 0 : 128 - depth, right - left + 9, depth);
      g.clip();
    }
    if (face === 'w') { g.translate(128, 0); g.scale(-1, 1); }
    g.drawImage(base, 0, 0, 128, 128);
    g.restore();
    if (stage > 0 && house) scaffold(...house, stage === 1 ? 22 : 31);
    if (stage === 2) {
      if (side === 'e') scaffold(14, right + 4, 29, 25);
      else scaffold(left, side === 'n' ? length : 128 - length + 15, right - left, 25);
    }
    const center = Math.round((left + right) / 2);
    const [x,y] = point(center, stage === 0 ? 17 : stage === 1 ? 40 : 70);
    for (let i = 0; i < 3; i++) {
      const u = x + i * 2 - 3, v = y - i * 4;
      if (tier === 3) {
        rect(u - 7, v - 2, 15, 6, ink);
        rect(u - 6, v - 1, 13, 4, '#a98d76');
        rect(u - 6, v - 1, 12, 2, '#f0d9a9');
      } else timber([u - 8, v], [u + 8, v]);
    }
    return c;
  }
  return {
    face(b, tier, stage, side) {
      const family = Sprites.dockFace && Sprites.dockFace[b.owner === 'A' ? 'A' : 'P'];
      const base = family && family[tier - 1] && family[tier - 1][side];
      if (!base || !base._dockArt) return Sprites.dockBuildFace[side][stage];
      let stages = cache.get(base);
      if (!stages) { stages = []; cache.set(base, stages); }
      return stages[stage] || (stages[stage] = draw(base, side, tier, stage));
    }
  };
})();
