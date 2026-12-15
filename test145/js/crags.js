/* THE CRAGS — small mountains on the high ground (terraces v9; operator:
   "create small mountains to go on the plateaus. Could be in the middle; on
   the sides, part of a rock face, etc… They should serve the design of the
   plateau and make it feel a bit more like the plateau is a flat part of a
   mountain, sometimes… Sometimes less is more, these plateaus don't have to
   be crowded").

   A crag is a drawn rock formation standing on a plateau's top: a needle,
   a fin, twin pinnacles, a mossy butte, a double peak, a cluster of rock
   towers — six kinds, twenty-five pictures
   (`assets/terrain/crags/{kind}-{a..f}.png`, PixelLab, at one art pixel a
   world pixel, made with the mountain kit's own piece as the style image;
   the masters in assets/masters/crags/). A balanced rock was drawn and left
   out (on a 1x1 footprint it read as a mushroom), and so was a castle-like
   tower whose battlements read as a ruin.

   THE RULES ARE A MOUNTAIN'S: its footprint is laid as T.MOUNTAIN when the
   world is made (Crags.place, from MapGen.generate, after the tiers settle),
   so nothing walks, builds or digs there and every rule that reads the map
   already knows it; S.map.crags remembers which mountain tiles are crags and
   which picture stands there (every save; an older save has none).
   THE PICTURE IS THE CRAG'S: the mountain kit leaves those tiles to it
   (R.mtnTerr, once its picture has landed), the V4 ground paints them as the
   plateau's own ground with no talus apron (TerrainX.buildFields), and the
   crag is drawn in the unit pass at its own row, so a man behind it is
   behind it (a silhouette when it hides him, R's mountain rule) and a man
   in front is in front. A building or a tree south of it is laid back over
   it (R.redrawFront, R.relayWood). A soft pixel shadow lies under it on the
   ground. With no picture (a 404) the kit dresses the tiles as rock, as it
   dresses any mountain: never an invisible wall.

   WHERE ONE STANDS (Crags.place): on about half the plateaus, never crowded —
   one on a small top, two or three on a big one, the bigger kinds only where
   there is room; on the top's open ground or at its south rim, where the
   wall below runs up into it (part of the rock face); never on a slope's
   approach, a seat's clearing, beside a range, a camp or a seam; never where
   it would cut the ground in two (a flood before and after). The kinds lean
   with the plateau's dryness (Tiers.aridity): a lush top grows mossy buttes
   and double peaks, a dry one needles, fins and towers. A two-row kind may
   stand at the BACK, its upper row over the plateau's north rim (it rises
   out of the rock there). Its own side stream. */
const Crags = {
  ON: true,
  DIR: 'test145/assets/terrain/crags/',
  /* each kind: its footprint (tiles) and how much a lush or a dry top wants it */
  /* (a granite tor was drawn too, and left out: round boulders are the ORE's language on this map — "round and
     lighter is a resource, sharp and dark is a wall") */
  KINDS: {
    spire:   { w: 1, h: 1, n: 4, lush: 0.5, arid: 0.9 },
    fin:     { w: 2, h: 1, n: 4, lush: 0.7, arid: 1.3 },
    twin:    { w: 2, h: 1, n: 4, lush: 0.9, arid: 1.2 },
    butte:   { w: 2, h: 1, n: 6, lush: 1.6, arid: 0.6 },
    dpeak:   { w: 3, h: 2, n: 4, lush: 1.1, arid: 1.0 },
    castle:  { w: 3, h: 2, n: 3, lush: 0.6, arid: 1.4 },
  },
  RIM: 0.45,          // share of crags seated at the top's edge (its wall beside or behind them) before its open ground
  BACK: 0.6,          // share of the big ones (two rows) tried first at the BACK, standing on the north rim
  CHANCE: 0.55,       // a plateau's chance of any crag, before its size and dryness lean it
  SPACING: 4,         // tiles between two crags' footprints (Chebyshev)
  MIN_OPEN: 8,        // the fewest open tiles a top needs before a crag may stand on it
  MID: 12,            // a top this open may take a two-tile crag
  PEAK: 18,           // and this open a three-by-two one (a double peak, a cluster of towers)…
  SHOW: 0.8,          // …tried first this often: a roomy top usually carries its small mountain
  BIG: 30,            // a top this open may take a second crag
  FOOT_DROP: 2,       // px the picture's foot sits above the footprint's edge (its pebbles land inside it)

  /* THE CRAGS OF A NEW WORLD (from MapGen.generate, after Tiers.settle; t and elev are the world's own arrays).
     Writes T.MOUNTAIN on each footprint's open ground and returns [{k, v, x, y, w, h, rim, back}]. A BACK crag's
     first row stands on the plateau's north rim (its CLIFF tiles, which stay cliff): only its second row is taken
     from the top, and its picture rises over the drop behind it — the plateau backing onto a rock. */
  place(t, elev, W, H, o) {
    if (!this.ON || !elev) return [];
    const N = W * H, rnd = mulberry32(hashSeed(String(o.seed) + '::crags'));
    const ar = typeof Tiers !== 'undefined' && Tiers.aridity ? Tiers.aridity(elev, t, W, H, o.seed, o.lf) : null;
    const BLK = v => v === T.WATER || v === T.MOAT || v === T.MOUNTAIN || v === T.FOREST || v === T.HILLS || v === T.FERTILE || v === T.CLIFF;
    const inB = (x, y) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
    const seats = [o.player, o.ai].filter(Boolean), SR = (typeof Tiers !== 'undefined' ? Tiers.SEAT_R : 6) + 3;
    const marks = [].concat(o.camps || [], o.gold || []);
    // the regions: each tier's ground, joined where it is the same tier (its cliffs included, its slopes not)
    const lab = new Int32Array(N).fill(-1), regs = [];
    for (let i0 = 0; i0 < N; i0++) {
      if (lab[i0] >= 0 || !(elev[i0] > 0) || t[i0] === T.WATER || t[i0] === T.MOAT || t[i0] === T.RAMP) continue;
      const k = elev[i0], st = [i0], tiles = []; lab[i0] = regs.length;
      while (st.length) {
        const j = st.pop(); tiles.push(j); const x = j % W, y = (j / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx; if (lab[q] >= 0 || elev[q] !== k || t[q] === T.WATER || t[q] === T.MOAT || t[q] === T.RAMP) continue;
          lab[q] = regs.length; st.push(q);
        }
      }
      let open = 0, mtn = 0, res = 0; for (const j of tiles) { if (!inB(j % W, (j / W) | 0)) continue;   // the rim is no room
        const v = t[j]; if (v === T.GRASS) open++; else if (v === T.MOUNTAIN) mtn++; else if (v === T.FOREST || v === T.HILLS || v === T.FERTILE) res++; }
      regs.push({ k, tiles, open, mtn, res, a: ar ? ar[i0] : 0.5 });
    }
    // can a walker still reach everything it could? (a flood from one side, before and after, on the board alone:
    // the off-map rim is grass underneath, and a flood through it joined ground no foot can join)
    const reach = (s) => {
      const seen = new Uint8Array(N), q = [s]; seen[s] = 1; let n = 0;
      for (let h = 0; h < q.length; h++) { const c = q[h]; n++; const x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          if (!inB(xx, yy)) continue;   // never through the black beyond the board (its rim is grass underneath)
          const j = yy * W + xx; if (seen[j] || BLK(t[j])) continue; seen[j] = 1; q.push(j); } }
      return n;
    };
    const out = [], kinds = Object.keys(this.KINDS);
    // a tile of this top's north rim: its own cliff, with lower ground (or the water) directly north of it
    const backRim = (x, y, k) => { const i = y * W + x; return t[i] === T.CLIFF && elev[i] === k && y > 1 && (elev[i - W] < k || t[i - W] === T.WATER); };
    /* does a kind fit at (x, y) in this mode? 'back': its first row on the north rim; 'rim': on the top's ground
       with its own wall beside it; 'inland': out on the open top, the wall nowhere round it */
    const fits = (k, kd, x, y, mode) => {
      const { w, h } = kd, back = mode === 'back';
      if (x < 2 || y < 3 || x + w > W - 2 || y + h > H - 1 - 4) return false;
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
        const xx = x + dx, yy = y + dy, i = yy * W + xx;
        if (back && dy < h - 1) { if (!backRim(xx, yy, k)) return false; }
        else if (t[i] !== T.GRASS || elev[i] !== k) return false;
      }
      /* the ring round it: the top's own ground (a stand, a deposit or a bush beside it is fine) — never a slope,
         the water, a range, a seam or another level's ground beside it; behind a back crag lies the drop */
      let cliffs = 0;
      for (let dy = -1; dy <= h; dy++) for (let dx = -1; dx <= w; dx++) {
        if (dy >= 0 && dy < h && dx >= 0 && dx < w) continue;
        const xx = x + dx, yy = y + dy; if (!inB(xx, yy)) return false;
        if (back && dy === -1) continue;
        const i = yy * W + xx, v = t[i];
        // a slope may meet it corner to corner (the way up stays open beside it: the flood below asks)
        if (v === T.RAMP && (dx < 0 || dx >= w) && (dy < 0 || dy >= h)) continue;
        if (v === T.RAMP || v === T.WATER || v === T.MOAT || v === T.MOUNTAIN || v === T.GOLDORE || elev[i] !== k) return false;
        if (v === T.CLIFF) { if (back && dy === h) return false; cliffs++; }
      }
      if (mode === 'rim' && cliffs < 2) return false;
      if (mode === 'inland' && cliffs > 0) return false;
      // a tree right in front would hide it
      for (let dx = -1; dx <= w; dx++) { const yy = y + h; if (inB(x + dx, yy) && t[yy * W + x + dx] === T.FOREST) return false; }
      const cx = x + w / 2, cy = y + h / 2;
      if (seats.some(s => Math.hypot(cx - (s.x + 1), cy - (s.y + 1)) < SR)) return false;
      if (marks.some(m => Math.max(Math.abs(m.x - cx), Math.abs(m.y - cy)) < 4 + w / 2)) return false;
      if (out.some(c => x < c.x + c.w + this.SPACING && c.x < x + w + this.SPACING && y < c.y + c.h + this.SPACING && c.y < y + h + this.SPACING)) return false;
      return true;
    };
    // the footprint a crag takes from the top (a back crag's rim row stays the cliff it is)
    const takes = (kd, x, y, back) => { const f = []; for (let dy = back ? kd.h - 1 : 0; dy < kd.h; dy++) for (let dx = 0; dx < kd.w; dx++) f.push((y + dy) * W + x + dx); return f; };
    // seat one crag of this kind on this top, in this mode, if anywhere will take it
    const seat = (r, kn, mode) => {
      const kd = this.KINDS[kn], cands = [];
      for (const i of r.tiles) { const x = i % W, y = (i / W) | 0; if (fits(r.k, kd, x, y, mode)) cands.push({ x, y, u: rnd() }); }
      cands.sort((p1, p2) => p1.u - p2.u);
      for (const c of cands.slice(0, 24)) {
        const ring = []; for (let dy = -1; dy <= kd.h; dy++) for (let dx = -1; dx <= kd.w; dx++) {
          if (dy >= 0 && dy < kd.h && dx >= 0 && dx < kd.w) continue;
          const j = (c.y + dy) * W + c.x + dx; if (inB(c.x + dx, c.y + dy) && !BLK(t[j])) ring.push(j); }
        if (!ring.length) continue;
        const before = reach(ring[0]), foot = takes(kd, c.x, c.y, mode === 'back');
        for (const j of foot) t[j] = T.MOUNTAIN;
        if (reach(ring[0]) === before - foot.length) {
          out.push({ k: kn, v: Math.floor(rnd() * kd.n), x: c.x, y: c.y, w: kd.w, h: kd.h, rim: mode === 'inland' ? 0 : 1, back: mode === 'back' ? 1 : 0 });
          return foot.length;
        }
        for (const j of foot) t[j] = T.GRASS;
      }
      return 0;
    };
    for (const r of regs) {
      if (r.open < this.MIN_OPEN) continue;
      const big = r.open >= this.BIG, mid = r.open >= this.MID;
      /* most tops are small (the wall takes half a plateau's tiles), so one already dressed with a stand, a deposit or
         a bush keeps its ground clear more often than not: less is more */
      let p = this.CHANCE + 0.3 * r.a + (big ? 0.1 : 0) - (r.mtn ? 0.18 : 0);
      if (r.res >= 3 && r.open < 2 * this.BIG) p *= 0.6;
      p = Math.max(0.08, Math.min(0.85, p));
      if (rnd() >= p) continue;
      const want = 1 + (big && rnd() < 0.45 ? 1 : 0) + (r.open >= 3 * this.BIG && rnd() < 0.4 ? 1 : 0);
      // never more than about one tile in six of the top (a back crag takes only its front row)
      let room = Math.max(1, Math.floor(r.open / 6));
      for (let n = 0; n < want && room > 0; n++) {
        // the kinds this top can hold, in a weighted order: the first that finds a place stands (a big one tried first
        // falls back to a smaller)
        const peak = r.open >= this.PEAK;
        const pool = kinds.filter(kn => { const kd = this.KINDS[kn]; return kd.w <= room && (kd.h < 2 || peak) && (kd.w < 2 || mid); });
        const order = [];
        while (pool.length) {
          let tot = 0; const ws = pool.map(kn => { const kd = this.KINDS[kn], v = kd.lush * (1 - r.a) + kd.arid * r.a; tot += v; return v; });
          let pick = rnd() * tot, i = 0; for (; i < pool.length - 1; i++) { pick -= ws[i]; if (pick <= 0) break; }
          order.push(pool.splice(i, 1)[0]);
        }
        // the first crag on a roomy top is, more often than not, one of the small mountains (the rest keep their order)
        if (n === 0 && peak && rnd() < this.SHOW) order.sort((a2, b2) => (this.KINDS[b2].h >= 2) - (this.KINDS[a2].h >= 2));
        let took = 0;
        for (const kn of order) {
          const kd = this.KINDS[kn];
          const modes = kd.h >= 2 ? (rnd() < this.BACK ? ['back', 'rim', 'inland'] : ['rim', 'inland', 'back'])
            : (rnd() < this.RIM ? ['rim', 'inland'] : ['inland', 'rim']);
          for (const m of modes) { took = seat(r, kn, m); if (took) break; }
          if (took) break;
        }
        if (!took) break;
        room -= took;
      }
    }
    if (o.res) for (const c of out) for (let dy = 0; dy < c.h; dy++) for (let dx = 0; dx < c.w; dx++) o.res[(c.y + dy) * W + c.x + dx] = 0;
    return out;
  },

  /* ---------------- the world's crags ---------------- */
  list() { return (typeof S !== 'undefined' && S && S.map && S.map.crags) || []; },
  name(c) { const kd = this.KINDS[c.k]; return c.k + '-' + 'abcdef'[(c.v | 0) % (kd ? kd.n : 4)]; },
  // the crag standing on a tile, if any
  at(x, y) {
    for (const c of this.list()) if (x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h) return c;
    return null;
  },
  // every crag footprint tile (the V4 ground and the kit ask; never the rules — the rules read T.MOUNTAIN)
  mask(W, H) {
    const L = this.list(); if (!L.length) return null;
    const m = new Uint8Array(W * H);
    for (const c of L) for (let dy = 0; dy < c.h; dy++) for (let dx = 0; dx < c.w; dx++) {
      const x = c.x + dx, y = c.y + dy; if (x >= 0 && y >= 0 && x < W && y < H) m[y * W + x] = 1; }
    return m;
  },

  /* ---------------- the pictures ---------------- */
  art: {},
  _asked: {},
  _bad: {},
  // asked for the crags a world holds, once each (never at boot); the kit dresses a crag's tiles until it lands
  want() {
    for (const c of this.list()) {
      const n = this.name(c);
      if (this._asked[n]) continue;
      this._asked[n] = 1;
      const img = new Image();
      // landed: the kit hands its tiles over to the picture (the mountain layer is laid again without them)
      img.onload = () => { this.art[n] = img; this._occK = null; if (typeof R !== 'undefined') R._mtnDirty = true; };
      // no picture: the kit keeps dressing its tiles as rock (never an invisible wall)
      img.onerror = () => { this._bad[n] = 1; };
      // counted with the world's own art (a few small pictures): the plaque waits for them
      if (typeof Assets !== 'undefined' && Assets._track) Assets._track(img, true, false);
      img.src = this.DIR + n + '.png?v=' + ((typeof CFG !== 'undefined' && CFG.ART_V) || 1);
    }
  },
  img(c) { const a = this.art[this.name(c)]; return a && a.width ? a : null; },
  /* the footprints the mountain kit leaves to the crag (R.mtnTerr): every mountain tile of a crag whose picture has
     LANDED. One still on its way, or one that will not load, is dressed by the kit as any mountain is, so a crag's
     tiles are never an invisible wall; the picture's arrival lays the mountain layer again without them */
  mtnHole() {
    let hole = null; const terr = S.map.terrain;
    for (const c of this.list()) {
      if (!this.img(c)) continue;
      for (let dy = 0; dy < c.h; dy++) for (let dx = 0; dx < c.w; dx++) {
        const i = (c.y + dy) * CFG.W + c.x + dx; if (terr[i] === T.MOUNTAIN) (hole || (hole = new Set())).add(i); }
    }
    return hole;
  },
  // where a crag's picture lands, in world px (bottom-centred on its footprint)
  rect(c, img) {
    const TL = CFG.TILE, cx = (c.x + c.w / 2) * TL, foot = (c.y + c.h) * TL - this.FOOT_DROP;
    const x0 = Math.round(cx - img.width / 2), y0 = Math.round(foot - img.height);
    return { x0, y0, x1: x0 + img.width, y1: y0 + img.height, foot };
  },
  _seen(c) {
    const m = S.map, W = CFG.W;
    for (let dy = 0; dy < c.h; dy++) for (let dx = 0; dx < c.w; dx++) if (m.explored[(c.y + dy) * W + c.x + dx]) return true;
    return false;
  },
  /* the top of the picture, column by column (its first opaque row), read once: who stands behind it */
  _prof: new WeakMap(),
  _profile(img) {
    let p = this._prof.get(img);
    if (p !== undefined) return p;
    p = null;
    try {
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      const q = cv.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0);
      const d = q.getImageData(0, 0, img.width, img.height).data;
      p = new Int16Array(img.width).fill(-1);
      for (let x = 0; x < img.width; x++) for (let y = 0; y < img.height; y++) if (d[(y * img.width + x) * 4 + 3] > 127) { p[x] = y; break; }
    } catch (e) { p = null; }                                // a page from disk: the box answers
    this._prof.set(img, p);
    return p;
  },
  /* THE WALKABLE GROUND A CRAG'S PICTURE COVERS (the tiles north of its footprint it rises over far enough to
     hide a man's feet): a man standing there comes back as a silhouette (R.draw's mountain rule) */
  _occK: null,
  occ() {
    const L = this.list(); if (!L.length) return null;
    const key = L.length + ':' + Object.keys(this.art).length;
    if (this._occK === key) return this._occ;
    const W = CFG.W, TL = CFG.TILE, terr = S.map.terrain, set = new Set();
    for (const c of L) {
      const img = this.img(c); if (!img) continue;
      const r = this.rect(c, img), p = this._profile(img);
      for (let ty = Math.floor(r.y0 / TL); ty < c.y; ty++) for (let tx = Math.floor(r.x0 / TL); tx <= Math.floor((r.x1 - 1) / TL); tx++) {
        if (tx < 0 || ty < 0 || tx >= W) continue;
        // how far up into this tile the picture reaches, over the tile's middle half
        let top = 1e9;
        for (let px = tx * TL + 8; px < tx * TL + 24; px++) { const ix = px - r.x0; if (ix < 0 || ix >= img.width) continue; const y = p ? (p[ix] < 0 ? 1e9 : r.y0 + p[ix]) : r.y0; if (y < top) top = y; }
        if ((ty + 1) * TL - top >= 12) { const i = ty * W + tx; if (terr[i] !== T.MOUNTAIN) set.add(i); }
      }
    }
    this._occK = key; this._occ = set;
    return set;
  },
  /* its shadow on the ground: a low pixel ellipse thrown south-east from its foot, drawn under everything */
  _shadow: new WeakMap(),
  _shadowOf(img) {
    let s = this._shadow.get(img);
    if (s) return s;
    const w = Math.max(8, Math.round(img.width * 0.92)), h = Math.max(5, Math.round(Math.min(18, img.width * 0.2)));
    const cv = document.createElement('canvas'); cv.width = w + 8; cv.height = h + 2;
    const q = cv.getContext('2d'); q.fillStyle = '#10140a';
    const cx = cv.width / 2, cy = cv.height / 2, rx = w / 2, ry = h / 2;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const e = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
      if (e > 1) continue;
      // two steps: a darker core, a thinner rim broken on a 2x2 order (hard pixels, never a soft blot)
      if (e > 0.62 && ((x + y) & 1)) continue;
      q.globalAlpha = e < 0.62 ? 0.3 : 0.2; q.fillRect(x, y, 1, 1);
    }
    s = { cv, dx: -cv.width / 2 + 3, dy: -cv.height / 2 - 1 };
    this._shadow.set(img, s);
    return s;
  },
  // the ground pass (after the relics): every seen crag's shadow
  drawGround(g) {
    const L = this.list(); if (!L.length || typeof R === 'undefined') return;
    const v = this._view();
    for (const c of L) {
      const img = this.img(c); if (!img || !this._seen(c)) continue;
      const r = this.rect(c, img); if (r.x1 < v.x0 || r.x0 > v.x1 || r.y1 < v.y0 || r.y0 > v.y1 + 40) continue;
      const s = this._shadowOf(img), cx = (r.x0 + r.x1) / 2;
      g.drawImage(s.cv, Math.round(cx + s.dx), Math.round(r.foot + s.dy));
    }
  },
  _view() {
    const TL = CFG.TILE, z = R.cam.z || 1;
    return { x0: R.cam.x - TL * 2, y0: R.cam.y - TL * 3, x1: R.cam.x + R.viewW() / z + TL * 2, y1: R.cam.y + R.viewH() / z + TL * 3 };
  },
  // the unit pass: the frame's crags in order of their footprint's top row (R.draw)
  begin() {
    const L = this.list(); this._up = []; this._upI = 0;
    if (!L.length || typeof R === 'undefined') return;
    const v = this._view();
    for (const c of L) {
      const img = this.img(c); if (!img || !this._seen(c)) continue;
      const r = this.rect(c, img); if (r.x1 < v.x0 || r.x0 > v.x1 || r.y1 < v.y0 || r.y0 > v.y1) continue;
      this._up.push({ c, img, r, row: c.y });
    }
    this._up.sort((a, b) => a.row - b.row || a.c.x - b.c.x);
  },
  // drawn once the men north of its footprint are drawn (they stand behind it), before those south of it
  flush(g, uptoY) {
    const up = this._up; if (!up) return;
    while (this._upI < up.length && up[this._upI].row <= uptoY) {
      const { c, img, r } = up[this._upI++];
      g.drawImage(img, r.x0, r.y0);
      // what stands in front of it stays in front: a building south of its foot, a tree whose foot is south of it
      if (R.redrawFront) R.redrawFront(g, r, c.y + c.h, false, false);
      if (R.relayWood) R.relayWood(g, r.x0, r.y0, r.x1, r.y1, r.foot + 1);
    }
  },
  reset() { this._up = null; this._upI = 0; this._occK = null; },
};

window.Crags = Crags;
