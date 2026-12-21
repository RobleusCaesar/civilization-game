/* THE CRAGS — rock that stands on the high ground (terraces v9, refined in v10).

   v9 (operator: "create small mountains to go on the plateaus… They should
   serve the design of the plateau and make it feel a bit more like the
   plateau is a flat part of a mountain, sometimes… Sometimes less is more")
   drew twenty-five pictures in six kinds. v10 (operator: "some of the new
   mountain formations… look like sprites placed on top of the plateau rather
   than natural extensions of the terrain… Remove generic or visually weak
   variants… Integrate asset bases into the ground using matching rock
   material, ground transitions, contact shadows, and occasional surrounding
   scree… Plateaus should have geographical identity") KEPT SEVEN and cut the
   rest: the needles, the fins and the twin cones were one cone drawn again and
   again (on a small top they read as an icon on a map), four of the buttes
   were boxes with rounded corners, and one cluster of towers stacked blocks
   like a cairn. What stands now:
     butte   a flat-topped remnant of the plateau's own rock, its top mossy
             (lichened on a dry top) — the plateau left standing (2x1)
     castle  a cluster of rock towers, the bedrock fractured along its joints
             (3x2)
     dpeak   a double peak: a spur of the range beside it (3x2), only on a
             plateau that stands against a range
   (`assets/terrain/crags/{kind}-{pic}.png`, PixelLab, one art pixel a world
   pixel; the masters in assets/masters/crags/.)

   THE RULES ARE A MOUNTAIN'S: its footprint is laid as T.MOUNTAIN when the
   world is made (Crags.place, from MapGen.generate, after the tiers settle),
   so nothing walks, builds or digs there and every rule that reads the map
   already knows it; S.map.crags remembers which mountain tiles are crags and
   which picture stands there (every save; an older save's retired kinds are
   dressed by the kit as rock). The mountain kit leaves those tiles to the
   picture once it has landed (R.mtnTerr); the crag is drawn in the unit pass
   at its own row, so a man behind it is behind it (a silhouette when it hides
   him) and a man in front is in front; a building or a tree south of it is
   laid back over it (R.redrawFront, R.relayWood).

   IT IS THE WORLD'S OWN ROCK, GROWING OUT OF THE GROUND (Crags.look): a butte
   and a tower are recoloured onto the cliffs' own ramp in the world's stone
   (Tiers.ROCK through Tiers._geoCol — the granite, the sandstone, the
   limestone or the slate its walls are cut from), a double peak keeps the
   range's own colours (it IS the range); the black ink round the picture is
   taken back to the rock's own dark (lit side a step lighter, its foot gone);
   its moss dries to lichen on a dry top; the grass tufts the art carried at
   its foot are taken away. The ground round its foot is painted at the
   cliffs' own density (one cell a world pixel): worn stony earth thinning
   raggedly into the grass, the talus fallen off it in the scree's own
   pebbles (Tiers._pebble, the cliffs' scree), a contact shade where it meets
   the ground, and its shadow cast south-east the way the cliffs cast theirs —
   each pixel of it thrown by its height, in the cliffs' colour and strength
   (an ellipse under it was the sticker the operator saw). A few stones and
   tufts lie over its foot in front. A picture only: no tile, path, save or
   RNG (every choice a hash of the place), only on the top's own open ground,
   re-read when the ground round it changes.

   WHERE ONE STANDS (Crags.place) FOLLOWS THE PLATEAU'S GEOLOGY
   (Tiers.character): against a range, a spur of it (a double peak touching
   the range) or its fractured bedrock (towers), with talus to quarry at its
   foot; on a dry top, towers or a butte, often with stone at the foot; on a
   coast, a weathered butte at the rim; on a grassland top, rarely anything —
   a butte now and then. Never crowded: one crag on a top roomy enough for it
   (a two-tile crag on 14 open tiles, a big one on 20), a second only on a
   big top and never of the same kind; no picture twice in a world while
   another of its kind is unused, no two of a kind within CLUSTER tiles; never
   on a slope's approach, a seat's clearing, a camp or a seam; never where it
   would cut the ground in two (a flood before and after, on the board alone).
   Its own side stream. */
const Crags = {
  ON: true,
  DIR: 'test145/assets/terrain/crags/',
  /* each kind: its footprint (tiles), the pictures kept, whose rock it wears ('cliff': the world's walls, recoloured;
     'kit': the range's own), and how much each plateau geology wants it */
  KINDS: {
    butte:  { w: 2, h: 1, pics: ['a', 'b'], rock: 'cliff', moss: 1, want: { grass: 1, coast: 1.5, dry: 0.7 } },
    castle: { w: 3, h: 2, pics: ['b', 'c'], rock: 'cliff', want: { grass: 0.2, coast: 0.5, dry: 1.6, mountain: 1.1 } },
    dpeak:  { w: 3, h: 2, pics: ['a', 'b', 'd'], rock: 'kit', spur: 1, want: { mountain: 1.8 } },
  },
  // a plateau's chance of a crag, by its geology (before its room leans it)
  CHANCE: { grass: 0.3, coast: 0.5, dry: 0.62, mountain: 0.75 },
  // and of talus to quarry at a crag's foot (a stone deposit, the formation's own), by geology
  DEPOSIT: { grass: 0, coast: 0.15, dry: 0.5, mountain: 0.65 },
  RIM: 0.45,          // share of crags seated at the top's edge (its wall beside or behind them) before its open ground
  BACK: 0.6,          // share of the big ones (two rows) tried first at the BACK, standing on the north rim
  SPACING: 4,         // tiles between two crags' footprints (Chebyshev)
  CLUSTER: 14,        // …and between two of one kind
  MID: 14,            // a top this open may take a two-tile crag
  PEAK: 20,           // and this open a three-by-two one
  BIG: 60,            // a top this open may take a second crag (of another kind)
  FOOT_DROP: 2,       // px the picture's foot sits above the footprint's edge (its pebbles land inside it)

  /* THE CRAGS OF A NEW WORLD (from MapGen.generate, after Tiers.settle; t and elev are the world's own arrays).
     Writes T.MOUNTAIN on each footprint's open ground (and T.HILLS on its foot's deposit, stocked in o.res) and
     returns [{k, v, x, y, w, h, rim, back, spur}]. A BACK crag's first row stands on the plateau's north rim (its
     CLIFF tiles, which stay cliff): only its second row is taken from the top, and its picture rises over the drop
     behind it — the plateau backing onto a rock. A SPUR stands against the range itself. */
  place(t, elev, W, H, o) {
    if (!this.ON || !elev) return [];
    const N = W * H, rnd = mulberry32(hashSeed(String(o.seed) + '::crags'));
    const ch = typeof Tiers !== 'undefined' && Tiers.character ? Tiers.character(elev, t, W, H, o.seed, o.lf) : null;
    const BLK = v => v === T.WATER || v === T.MOAT || v === T.MOUNTAIN || v === T.FOREST || v === T.HILLS || v === T.FERTILE || v === T.CLIFF;
    const inB = (x, y) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
    const seats = [o.player, o.ai].filter(Boolean), SR = (typeof Tiers !== 'undefined' ? Tiers.SEAT_R : 6) + 3;
    const marks = [].concat(o.camps || [], o.gold || []);
    // a slope's way up kept clear (two tiles): a deposit never lies on it
    const nearR = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (t[i] !== T.RAMP) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) nearR[yy * W + xx] = 1; } }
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
      let open = 0, hills = 0; for (const j of tiles) { if (!inB(j % W, (j / W) | 0)) continue;   // the rim is no room
        const v = t[j]; if (v === T.GRASS) open++; else if (v === T.HILLS) hills++; }
      const geo = ch && typeof Tiers !== 'undefined' ? Tiers.CHAR_NAMES[ch[i0]] || 'grass' : 'grass';
      regs.push({ k, tiles, open, hills, geo });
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
    const out = [], used = {};
    // a tile of this top's north rim: its own cliff, with lower ground (or the water) directly north of it
    const backRim = (x, y, k) => { const i = y * W + x; return t[i] === T.CLIFF && elev[i] === k && y > 1 && (elev[i - W] < k || t[i - W] === T.WATER); };
    /* does a kind fit at (x, y) in this mode? 'back': its first row on the north rim; 'rim': on the top's ground
       with its own wall beside it; 'spur': against the range (its tiles beside it); 'inland': out on the open top,
       the wall nowhere round it */
    const fits = (kn, kd, x, y, mode, k) => {
      const { w, h } = kd, back = mode === 'back', spur = mode === 'spur';
      if (x < 2 || y < 3 || x + w > W - 2 || y + h > H - 1 - 4) return false;
      /* a SPUR rises out of the range's own edge: its upper row may take in the range's tiles (they stay rock: the
         spur is drawn there instead of the kit), its front row stands on the top's open ground */
      let inRange = 0;
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
        const xx = x + dx, yy = y + dy, i = yy * W + xx;
        if (back && dy < h - 1) { if (!backRim(xx, yy, k)) return false; }
        else if (spur && dy < h - 1 && t[i] === T.MOUNTAIN && !out.some(c => xx >= c.x && xx < c.x + c.w && yy >= c.y && yy < c.y + c.h)) inRange++;
        else if (t[i] !== T.GRASS || elev[i] !== k) return false;
      }
      /* the ring round it: the top's own ground (a stand, a deposit or a bush beside it is fine) — never a slope,
         the water, a seam or another level's ground beside it; a range only for a spur; behind a back crag lies the
         drop */
      let cliffs = 0, mtns = 0;
      for (let dy = -1; dy <= h; dy++) for (let dx = -1; dx <= w; dx++) {
        if (dy >= 0 && dy < h && dx >= 0 && dx < w) continue;
        const xx = x + dx, yy = y + dy; if (!inB(xx, yy)) return false;
        if (back && dy === -1) continue;
        const i = yy * W + xx, v = t[i];
        // a slope may meet it corner to corner (the way up stays open beside it: the flood below asks)
        if (v === T.RAMP && (dx < 0 || dx >= w) && (dy < 0 || dy >= h)) continue;
        if (v === T.MOUNTAIN && mode === 'spur') { mtns++; continue; }
        if (v === T.RAMP || v === T.WATER || v === T.MOAT || v === T.MOUNTAIN || v === T.GOLDORE || elev[i] !== k) return false;
        if (v === T.CLIFF) { if (back && dy === h) return false; cliffs++; }
      }
      if (mode === 'rim' && cliffs < 2) return false;
      if (mode === 'inland' && cliffs > 0) return false;
      if (spur && inRange + mtns < 2) return false;
      // a tree right in front would hide it
      for (let dx = -1; dx <= w; dx++) { const yy = y + h; if (inB(x + dx, yy) && t[yy * W + x + dx] === T.FOREST) return false; }
      const cx = x + w / 2, cy = y + h / 2;
      if (seats.some(s => Math.hypot(cx - (s.x + 1), cy - (s.y + 1)) < SR)) return false;
      if (marks.some(m => Math.max(Math.abs(m.x - cx), Math.abs(m.y - cy)) < 4 + w / 2)) return false;
      if (out.some(c => x < c.x + c.w + this.SPACING && c.x < x + w + this.SPACING && y < c.y + c.h + this.SPACING && c.y < y + h + this.SPACING)) return false;
      // no two of one kind close together (the eye files a repeat as a stamp)
      if (out.some(c => c.k === kn && Math.max(Math.abs(c.x + c.w / 2 - cx), Math.abs(c.y + c.h / 2 - cy)) < this.CLUSTER)) return false;
      return true;
    };
    // the footprint a crag takes from the top (a back crag's rim row stays the cliff it is, a spur's range stays rock)
    const takes = (kd, x, y, back) => { const f = []; for (let dy = back ? kd.h - 1 : 0; dy < kd.h; dy++) for (let dx = 0; dx < kd.w; dx++) { const i = (y + dy) * W + x + dx; if (t[i] === T.GRASS) f.push(i); } return f; };
    // a picture of the kind: the one this world has used least (a picture twice only once its kind's others are out)
    const picOf = (kn) => {
      const kd = this.KINDS[kn], n = kd.pics.length; let best = 0, bu = 1e9;
      for (let q = 0, s = Math.floor(rnd() * n); q < n; q++) { const v = (s + q) % n, u = used[kn + v] || 0; if (u < bu) { bu = u; best = v; } }
      used[kn + best] = (used[kn + best] || 0) + 1;
      return best;
    };
    /* THE TALUS AT ITS FOOT (o.res, the stocks): on a dry or a mountain top a formation often has stone lying at
       its foot to quarry — two or three tiles of a deposit on the open ground beside its footprint, the downhill
       (south and east) side first; never on a slope's way up or a seat's clearing, never cutting the ground in two,
       never the map's scarce good */
    const deposit = (c, r) => {
      if (!o.res || o.scarce === T.HILLS || r.hills >= 3) return 0;
      const p = this.DEPOSIT[r.geo] || 0; if (!(rnd() < p)) return 0;
      const cand = [];
      for (let dy = -1; dy <= c.h; dy++) for (let dx = -1; dx <= c.w; dx++) {
        if (dy >= 0 && dy < c.h && dx >= 0 && dx < c.w) continue;
        const x = c.x + dx, y = c.y + dy, i = y * W + x; if (!inB(x, y) || t[i] !== T.GRASS || elev[i] !== r.k || nearR[i]) continue;
        if (seats.some(s => Math.hypot(x + 0.5 - (s.x + 1), y + 0.5 - (s.y + 1)) < SR)) continue;
        cand.push({ i, u: rnd() + (dy >= c.h ? 0 : 0.6) + (dx < 0 ? 0.35 : 0) });   // the south and east first
      }
      cand.sort((a, b) => a.u - b.u);
      const want = 2 + (rnd() < 0.4 ? 1 : 0), range = CFG.RES_AMOUNT[T.HILLS];
      let laid = 0;
      for (const q of cand) {
        if (laid >= want) break;
        const x = q.i % W, y = (q.i / W) | 0, side = [];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + dy) * W + x + dx; if (inB(x + dx, y + dy) && !BLK(t[j])) side.push(j); }
        if (!side.length) continue;
        const before = reach(side[0]);
        t[q.i] = T.HILLS;
        if (reach(side[0]) !== before - 1) { t[q.i] = T.GRASS; continue; }
        // a fringe deposit's stock (the density rule: a few tiles are a thin deposit)
        o.res[q.i] = Math.round((range[0] + rnd() * (range[1] - range[0])) * 0.6);
        laid++;
      }
      return laid;
    };
    // seat one crag of this kind on this top, in this mode, if anywhere will take it
    const seat = (r, kn, mode) => {
      const kd = this.KINDS[kn], cands = [];
      for (const i of r.tiles) { const x = i % W, y = (i / W) | 0; if (fits(kn, kd, x, y, mode, r.k)) cands.push({ x, y, u: rnd() }); }
      cands.sort((p1, p2) => p1.u - p2.u);
      for (const c of cands.slice(0, 24)) {
        const ring = []; for (let dy = -1; dy <= kd.h; dy++) for (let dx = -1; dx <= kd.w; dx++) {
          if (dy >= 0 && dy < kd.h && dx >= 0 && dx < kd.w) continue;
          const j = (c.y + dy) * W + c.x + dx; if (inB(c.x + dx, c.y + dy) && !BLK(t[j])) ring.push(j); }
        if (!ring.length) continue;
        const before = reach(ring[0]), foot = takes(kd, c.x, c.y, mode === 'back');
        for (const j of foot) t[j] = T.MOUNTAIN;
        if (reach(ring[0]) === before - foot.length) {
          const cr = { k: kn, v: picOf(kn), x: c.x, y: c.y, w: kd.w, h: kd.h, rim: mode === 'inland' ? 0 : 1, back: mode === 'back' ? 1 : 0, spur: mode === 'spur' ? 1 : 0 };
          out.push(cr);
          if (o.res) for (const j of foot) o.res[j] = 0;
          deposit(cr, r);
          return foot.length;
        }
        for (const j of foot) t[j] = T.GRASS;
      }
      return 0;
    };
    const kinds = Object.keys(this.KINDS);
    for (const r of regs) {
      if (r.open < this.MID) continue;
      // the plateau's own geology says whether it carries a crag at all, and which (a roomier top a little more often)
      let p = (this.CHANCE[r.geo] || 0.3) + (r.open >= this.BIG ? 0.08 : 0);
      p = Math.max(0.05, Math.min(0.9, p));
      if (rnd() >= p) continue;
      const want = 1 + (r.open >= this.BIG && rnd() < 0.3 ? 1 : 0);
      const had = [];
      for (let n = 0; n < want; n++) {
        // the kinds this top can hold and its geology wants, in a weighted order: the first that finds a place stands
        const pool = kinds.filter(kn => { const kd = this.KINDS[kn]; return (kd.want[r.geo] || 0) > 0 && had.indexOf(kn) < 0 && r.open >= (kd.h >= 2 && !kd.spur ? this.PEAK : this.MID); });
        const order = [];
        while (pool.length) {
          let tot = 0; const ws = pool.map(kn => { const v = this.KINDS[kn].want[r.geo]; tot += v; return v; });
          let pick = rnd() * tot, i = 0; for (; i < pool.length - 1; i++) { pick -= ws[i]; if (pick <= 0) break; }
          order.push(pool.splice(i, 1)[0]);
        }
        let took = 0;
        for (const kn of order) {
          const kd = this.KINDS[kn];
          // a double peak stands against its range; a big one else at the back or the rim; a butte at the rim on a
          // coast (the weathered edge), else where it falls
          const modes = kn === 'dpeak' ? ['spur', 'back', 'rim', 'inland']
            : kd.h >= 2 ? (rnd() < this.BACK ? ['back', 'rim', 'inland'] : ['rim', 'inland', 'back'])
            : (r.geo === 'coast' || rnd() < this.RIM ? ['rim', 'inland'] : ['inland', 'rim']);
          for (const m of modes) { took = seat(r, kn, m); if (took) break; }
          if (took) { had.push(kn); break; }
        }
        if (!took) break;
      }
    }
    return out;
  },

  /* ---------------- the world's crags ---------------- */
  list() { return (typeof S !== 'undefined' && S && S.map && S.map.crags) || []; },
  // a picture's name: its kind and the picture kept (an older save's retired kind keeps its old name, which has no
  // picture any more: the kit dresses its tiles as rock)
  name(c) { const kd = this.KINDS[c.k]; return c.k + '-' + (kd ? kd.pics[(c.v | 0) % kd.pics.length] : 'abcdef'[(c.v | 0) % 4]); },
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

  /* ---------------- (v10) THE LOOK: THE WORLD'S ROCK, GROWING OUT OF THE GROUND ---------------- */
  LOOK: {
    ROCK_K: 0.92,      // a butte's or a tower's rock luminance laid onto the cliffs' ramp: L * K + B…
    ROCK_B: 0,         // (the art was drawn a little lighter than the walls; this seats it among them)
    RIM_LIT: 0.7,      // the ink on its lit side (north and west) taken to this share of the rock inside it
    RIM_DARK: 0.5,     // …on its shaded side
    APRON: 19,         // px the worn stony ground reaches out from its foot
    EARTH: 0.82,       // how much of that ground is bared at its foot (it thins raggedly to nothing at its reach)
    SCREE: 0.78,        // the talus's density at its foot (the cliffs' own pebbles)
    AO: 0.34,          // the contact shade where it meets the ground
    SHADOW_X: 0.5,     // its cast shadow, per px of height: as far east…
    SHADOW_Y: 0.2,     // …and south (the cliffs' south-east light)
    SHADOW_A: 0.42,    // its darkness (the cliffs' colour; a hard edge and one dithered step)
    TUFTS: 0.22,       // tufts of grass grown up over its foot in front
  },
  _looks: new Map(),
  _picC: new Map(),
  _px: null,
  _canRead: true,
  // the cliffs' ramp, in the world's stone, and its luminances (for a luminance read back onto it)
  _ramp() {
    const G = typeof Tiers !== 'undefined' && Tiers.geo ? Tiers.geo().name : 'granite';
    if (this._px && this._px.geo === G) return this._px;
    Tiers._init();
    const cols = Tiers._px.rock.map(c => Tiers._geoCol(c)), lum = cols.map(c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11);
    const grass = Tiers._px.grass, earth = Tiers._px.earth;
    // the worn ground at a crag's foot: the world's rock dust mixed into the earth
    const soil = [0, 1, 2, 3].map(k => { const a = cols[6 + k], b = earth[3 + k]; return [0, 1, 2].map(j => Math.round(a[j] * 0.5 + b[j] * 0.5)); });
    this._px = { geo: G, cols, lum, grass, soil };
    return this._px;
  },
  _rampAt(P, L) {
    const lum = P.lum, cols = P.cols, n = lum.length;
    if (L <= lum[0]) return cols[0];
    if (L >= lum[n - 1]) return cols[n - 1];
    let i = 1; while (i < n - 1 && lum[i] < L) i++;
    const f = (L - lum[i - 1]) / Math.max(1, lum[i] - lum[i - 1]), a = cols[i - 1], b = cols[i];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  },
  // how dry the top under a crag is painted (0 lush … 1 the dry ramp)
  _dryOf(c) {
    if (typeof Tiers === 'undefined') return 0;
    const i = (c.y + c.h - 1) * CFG.W + c.x, g = Tiers.dryLookAt ? Tiers.dryLookAt(i) : null;
    return g != null ? g : (Tiers.aridAt ? Tiers.aridAt(i) : 0);
  },
  /* the picture as it stands in this world: recoloured onto the world's rock (a 'kit' kind keeps the range's own),
     its moss dried by the top's dryness, its ink taken back to the rock's own dark, the grass the art carried at its
     foot taken away. Kept per picture, stone and dryness; the plain picture on a page that cannot read pixels */
  _pic(c, img) {
    const kd = this.KINDS[c.k]; if (!kd) return img;
    const P = this._ramp(), dryQ = Math.round(Math.min(1, Math.max(0, this._dryOf(c))) * 4) / 4;
    const key = this.name(c) + '|' + P.geo + '|' + dryQ;
    let pc = this._picC.get(key);
    if (pc !== undefined) return pc || img;
    pc = null;
    try {
      const w = img.width, h = img.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const q = cv.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0);
      const id = q.getImageData(0, 0, w, h), d = id.data, src = new Uint8ClampedArray(d);
      const L = this.LOOK, op = j => src[j * 4 + 3] > 127;
      const lumOf = (buf, j) => buf[j * 4] * 0.3 + buf[j * 4 + 1] * 0.59 + buf[j * 4 + 2] * 0.11;
      const green = j => { const r = src[j * 4], g = src[j * 4 + 1], b = src[j * 4 + 2]; return g > r + 6 && g >= b - 2; };
      // the lowest opaque row of each column (its foot), for the grass at its foot
      const foot = new Int16Array(w).fill(-1);
      for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (op(y * w + x)) { foot[x] = y; break; }
      const trans = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !op(y * w + x);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const j = y * w + x, o4 = j * 4; if (!op(j)) { d[o4 + 3] = 0; continue; }
        d[o4 + 3] = 255;
        let r = src[o4], g = src[o4 + 1], b = src[o4 + 2];
        if (green(j)) {
          // the art's grass at the foot (a green pixel open to the air in the picture's lowest third): taken away —
          // the ground's own tufts are laid over the foot instead
          if (y > h * 0.66 && (trans(x, y + 1) || trans(x - 1, y) || trans(x + 1, y) || trans(x, y - 1)) && y >= foot[x] - 3) { d[o4 + 3] = 0; continue; }
          // moss on a dry top dries to lichen and dust
          if (kd.moss && dryQ > 0) { const Lm = lumOf(src, j), f = Math.min(1, dryQ * 1.1); r += (Lm * 1.12 + 14 - r) * f; g += (Lm * 1.02 + 8 - g) * f; b += (Lm * 0.72 - b) * f; }
        } else if (kd.rock === 'cliff') {
          const c2 = this._rampAt(P, lumOf(src, j) * L.ROCK_K + L.ROCK_B); r = c2[0]; g = c2[1]; b = c2[2];
        }
        d[o4] = r; d[o4 + 1] = g; d[o4 + 2] = b;
      }
      /* THE INK: a dark pixel open to the air takes the rock inside it, darkened — a step lighter on the lit side
         (north and west), darker on the shade side; at its foot it is the ground's contact shade's to take */
      const res = new Uint8ClampedArray(d), opR = (x, y) => x >= 0 && y >= 0 && x < w && y < h && res[(y * w + x) * 4 + 3] > 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const j = y * w + x, o4 = j * 4; if (!res[o4 + 3] || lumOf(res, j) > 52) continue;
        const up = !opR(x, y - 1), dn = !opR(x, y + 1), lf = !opR(x - 1, y), rt = !opR(x + 1, y);
        if (!(up || dn || lf || rt)) continue;
        // the rock inside it: the neighbour away from the air
        const ix = rt && !lf ? x - 1 : lf && !rt ? x + 1 : x, iy = dn && !up ? y - 1 : up && !dn ? y + 1 : y;
        if ((ix === x && iy === y) || !opR(ix, iy)) continue;
        const k = (iy * w + ix) * 4;
        const f = dn && y >= foot[x] - 1 ? 0.62 : (up || lf) ? L.RIM_LIT : L.RIM_DARK;
        d[o4] = res[k] * f; d[o4 + 1] = res[k + 1] * f; d[o4 + 2] = res[k + 2] * f;
      }
      HighlandArt.crag(d, w, h, foot, P.geo, dryQ);
      q.putImageData(id, 0, 0);
      pc = cv;
    } catch (e) { pc = null; this._canRead = false; }
    this._picC.set(key, pc);
    return pc || img;
  },
  // the ground under a crag that its foot may paint: the top's own open ground (and its own footprint), never a
  // wood, a deposit, the water, a wall or another level (its shadow also on a deposit or a berry patch)
  _openAt(c, tx, ty, k, forShade) {
    if (!MapGen.onBoard(tx, ty)) return false;
    const i = ty * CFG.W + tx, v = S.map.terrain[i];
    if ((S.map.elev[i] | 0) !== k) return false;
    if (v === T.CLIFF) return 3;                 // the rim: its top's own pixels only (the painter's inner line)
    if (v === T.MOUNTAIN) return tx >= c.x && tx < c.x + c.w && ty >= c.y && ty < c.y + c.h;
    if (v === T.GRASS || v === T.STUMPS || v === T.BARREN || v === T.PEBBLES || v === T.RUIN) return !(typeof Bld !== 'undefined' && Bld.at && Bld.at(tx, ty));
    return !!forShade && (v === T.HILLS || v === T.FERTILE || v === T.GOLDORE);
  },
  /* the ground layers of one crag: `under` (drawn in the ground pass) and `front` (laid over its foot after it).
     Kept per crag; the ground round it is asked again once a second, and a change of kind repaints it */
  look(c) {
    const img = this.img(c); if (!img) return null;
    const pic = this._pic(c, img), r = this.rect(c, pic), TL = CFG.TILE;
    const key = c.x + ',' + c.y + ',' + c.k + ',' + c.v;
    const L0 = this._looks.get(key), now = performance.now();
    if (L0 && L0.pic === pic && now - L0.at < 1000) return L0;
    const k = S.map.elev[(c.y + c.h - 1) * CFG.W + c.x] | 0;
    const tx0 = Math.floor((r.x0 - 12) / TL), tx1 = Math.floor((r.x1 + 30) / TL), ty0 = c.y - 1, ty1 = Math.floor((r.foot + 26) / TL);
    let sig = '';
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) sig += this._openAt(c, tx, ty, k, false) ? '1' : this._openAt(c, tx, ty, k, true) ? '2' : '0';
    if (L0 && L0.pic === pic && L0.sig === sig) { L0.at = now; return L0; }
    let lk = null;
    if (pic !== img) { try { lk = this._paintGround(c, pic, r, k); } catch (e) { lk = null; } }
    const out = { pic, sig, at: now, under: lk && lk.under, front: lk && lk.front, ox: lk ? lk.ox : 0, oy: lk ? lk.oy : 0, painted: !!lk };
    this._looks.set(key, out);
    return out;
  },
  _paintGround(c, pic, r, k) {
    const LK = this.LOOK, P = this._ramp(), TL = CFG.TILE;
    const ox = r.x0 - 21, oy = r.y0 + Math.round((r.foot - r.y0) * 0.35), W = (r.x1 + 30) - ox, H = (r.foot + 26) - oy;
    if (W <= 0 || H <= 0 || W * H > 4e5) return null;
    const pw = pic.width, ph = pic.height;
    const a = pic.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, pw, ph).data;
    const opP = (x, y) => x >= 0 && y >= 0 && x < pw && y < ph && a[(y * pw + x) * 4 + 3] > 0;
    // the picture on this grid, and where each column meets the ground
    const dx0 = r.x0 - ox, dy0 = r.y0 - oy, op = new Uint8Array(W * H), footW = new Int32Array(W).fill(-1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (opP(x - dx0, y - dy0)) op[y * W + x] = 1;
    const footP = new Int16Array(pw).fill(-1);
    for (let x = 0; x < pw; x++) for (let y = ph - 1; y >= 0; y--) if (opP(x, y)) { footP[x] = y; break; }
    for (let x = 0; x < W; x++) { const px = x - dx0; if (px >= 0 && px < pw && footP[px] >= 0) footW[x] = footP[px] + dy0; }
    // the ground each cell lies on (read once per tile)
    const tW = Math.ceil(W / TL) + 2, tH = Math.ceil(H / TL) + 2, tX0 = Math.floor(ox / TL), tY0 = Math.floor(oy / TL);
    const OG = new Uint8Array(tW * tH);
    for (let ty = 0; ty < tH; ty++) for (let tx = 0; tx < tW; tx++) { const o = this._openAt(c, tX0 + tx, tY0 + ty, k, false); OG[ty * tW + tx] = o === 3 ? 3 : o ? 1 : this._openAt(c, tX0 + tx, tY0 + ty, k, true) ? 2 : 0; }
    // a rim tile under its foot: the top runs over part of it to the crest the painter draws (its inner line), and the
    // worn ground follows that line rather than stopping square on the tile's edge
    const inKey = k + 17; if (Tiers._prep) Tiers._prep();
    const gnd = (x, y) => {
      const tx = Math.floor((ox + x) / TL) - tX0, ty = Math.floor((oy + y) / TL) - tY0;
      const o = tx < 0 || ty < 0 || tx >= tW || ty >= tH ? 0 : OG[ty * tW + tx];
      return o === 3 ? (Tiers._in(ox + x, oy + y, inKey) ? 1 : 0) : o;
    };
    // distance from the foot: breadth first from the picture's lowest rows (its part on the ground)
    const band = Math.max(6, Math.round(ph * 0.28)), Rm = LK.APRON, D = new Int16Array(W * H).fill(32767), qu = new Int32Array(W * H);
    let qn = 0;
    for (let x = 0; x < W; x++) { const f = footW[x]; if (f < 0) continue; for (let y = Math.max(0, f - band); y <= f && y < H; y++) if (op[y * W + x]) { D[y * W + x] = 0; qu[qn++] = y * W + x; } }
    for (let qi = 0; qi < qn; qi++) {
      const q = qu[qi], d = D[q] + 1; if (d > Rm + 2) continue;
      const x = q % W, y = (q / W) | 0;
      for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) {
        const nx = x + ddx, ny = y + ddy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (D[n] !== 32767) continue; D[n] = d; qu[qn++] = n;
      }
    }
    const U = new Uint8ClampedArray(W * H * 4), F = new Uint8ClampedArray(W * H * 4);
    const put = (buf, q, col, al) => {
      const i = q * 4, A = al == null ? 1 : al;
      if (A >= 1 || !buf[i + 3]) { buf[i] = col[0]; buf[i + 1] = col[1]; buf[i + 2] = col[2]; buf[i + 3] = Math.round(Math.min(1, A) * 255); return; }
      const ba = buf[i + 3] / 255, na = A + ba * (1 - A);
      for (let j = 0; j < 3; j++) buf[i + j] = Math.round((col[j] * A + buf[i + j] * ba * (1 - A)) / na);
      buf[i + 3] = Math.round(na * 255);
    };
    const hh = (x, y, s) => Tiers._h(x * 7 + s * 131 + c.x * 977, y * 13 + s + c.y * 613);
    const nz = (x, y, s) => Tiers._nz[((((oy + y + s * 37) >> 1) & 255) << 8) | (((ox + x + s * 53) >> 1) & 255)];
    const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const dith = (x, y) => (BAY[((y >> 1) & 3) * 4 + ((x >> 1) & 3)] + 0.5) / 16 * 0.55 + hh(x >> 1, y >> 1, 7) * 0.45;
    /* 1. ITS SHADOW, cast south-east as the cliffs cast theirs: each pixel of it thrown by its height above its
       column's foot (the light from the north-west, high) */
    const SH = new Uint8Array(W * H);
    for (let x = 0; x < W; x++) {
      const f = footW[x]; if (f < 0) continue;
      for (let y = 0; y <= f; y++) {
        if (!op[y * W + x]) continue;
        const hgt = f - y, sx = x + Math.round(hgt * LK.SHADOW_X), sy = f + Math.round(hgt * LK.SHADOW_Y);
        for (let e = 0; e <= 1; e++) { const xx = sx + e; if (xx >= 0 && xx < W && sy >= 0 && sy < H) SH[sy * W + xx] = 1; }
      }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = y * W + x; if (!SH[q] || op[q] || !gnd(x, y)) continue;
      // the edge of the shadow (a cell with lit ground beside it) one dithered step lighter
      const edge = x === 0 || x === W - 1 || !SH[q + 1] || !SH[q - 1] || (y + 1 < H && !SH[q + W]) || (y > 0 && !SH[q - W]);
      put(U, q, [16, 20, 34], edge ? LK.SHADOW_A * (dith(x, y) < 0.5 ? 0.72 : 0.42) : LK.SHADOW_A);
    }
    /* 2. THE WORN GROUND AND THE TALUS: stony earth bared at its foot thinning raggedly into the grass, the scree
       fallen off it (the cliffs' own pebbles) thicker at its foot and on its downhill side */
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = y * W + x; if (op[q]) continue;
      if (gnd(x, y) !== 1) continue;
      const d = D[q]; if (d > Rm) continue;
      const t = d / Rm, below = footW[x] >= 0 && y > footW[x];
      const dens = Math.pow(1 - t, 1.5) * (0.35 + 0.85 * nz(x, y, 3)) * LK.EARTH * (below ? 1 : 0.7);
      if (dens > .04) {
        const dust = P.soil[Math.min(3, Math.floor(nz(x, y, 5) * 3.4 + (1 - t) * .6))];
        put(U, q, dust, Math.min(.9, dens * (1.25 + .5 * dith(x, y))));
      }
      const pb = Tiers._pebble(ox + x, oy + y, LK.SCREE * Math.pow(1 - t, 1.3) * (below ? 1.15 : 0.75), 29);
      if (pb >= 0) put(U, q, P.cols[pb]);
      // the contact shade where it meets the ground
      if (d <= 2) put(U, q, [10, 8, 6], LK.AO * (d <= 1 ? 1 : 0.5));
    }
    /* 3. IN FRONT OF ITS FOOT: a few stones and tufts of grass grown up over its edge (the hard line where a picture
       meets the ground is broken) */
    for (let x = 0; x < W; x++) {
      const f = footW[x]; if (f < 0 || f + 1 >= H || gnd(x, f + 1) !== 1) continue;
      if (hh(x, 7, 61) < .095) {
        const shape=hh(x, 5, 7)<.5 ? HighlandArt.slab : HighlandArt.shard;
        HighlandArt.stamp(shape, x-4, f-2, P.cols, (xx,yy,col) => {
          if(xx>=0 && yy>=0 && xx<W && yy<H && gnd(xx,yy)===1) put(F,yy*W+xx,col);
        });
      }
      if (hh(x, 0, 41) < LK.TUFTS) {
        const ht = 2 + ((hh(x, 1, 43) * 3) | 0), col = P.grass[1 + ((hh(x, 2, 47) * 3) | 0)];
        for (let e = 0; e < ht; e++) { const yy = f + 1 - e; if (yy >= 0) put(F, yy * W + x, col); }
        put(F, (f + 1) * W + x, P.grass[0]);
      } else if (hh(x, 3, 53) < LK.SCREE * 0.35) {
        const pb = 5 + ((hh(x, 4, 59) * 5) | 0), yy = f + ((hh(x, 5, 61) * 2) | 0);
        if (yy < H) put(F, yy * W + x, P.cols[pb]);
      }
    }
    const mk = (buf) => {
      let any = false; for (let i = 3; i < buf.length; i += 4) if (buf[i]) { any = true; break; }
      if (!any) return null;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      cv.getContext('2d').putImageData(new ImageData(buf, W, H), 0, 0);
      return cv;
    };
    return { under: mk(U), front: mk(F), ox, oy };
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
  /* a page that cannot read the picture's pixels (a page from disk): the old soft shadow under it, a low pixel
     ellipse thrown south-east from its foot */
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
      if (e > 0.62 && ((x + y) & 1)) continue;
      q.globalAlpha = e < 0.62 ? 0.3 : 0.2; q.fillRect(x, y, 1, 1);
    }
    s = { cv, dx: -cv.width / 2 + 3, dy: -cv.height / 2 - 1 };
    this._shadow.set(img, s);
    return s;
  },
  // the ground pass (after the relics): every seen crag's ground — its worn foot, its talus and its shadow
  drawGround(g) {
    const L = this.list(); if (!L.length || typeof R === 'undefined') return;
    const v = this._view();
    for (const c of L) {
      const img = this.img(c); if (!img || !this._seen(c)) continue;
      const r = this.rect(c, img); if (r.x1 + 30 < v.x0 || r.x0 - 12 > v.x1 || r.y1 < v.y0 || r.y0 > v.y1 + 40) continue;
      const lk = this.look(c);
      if (lk && lk.painted) {
        if (!lk.under) continue;
        g.drawImage(lk.under, lk.ox, lk.oy);
        // a crown rising over this ground from a tree in front stays over it (the layers drawn after the cache)
        if (R.relayWood) R.relayWood(g, lk.ox, lk.oy, lk.ox + lk.under.width, lk.oy + lk.under.height, lk.oy);
      } else {
        const s = this._shadowOf(img), cx = (r.x0 + r.x1) / 2;
        g.drawImage(s.cv, Math.round(cx + s.dx), Math.round(r.foot + s.dy));
      }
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
      const lk = this.look(c), pic = lk ? lk.pic : img;
      g.drawImage(pic, r.x0, r.y0);
      if (lk && lk.front) g.drawImage(lk.front, lk.ox, lk.oy);
      // what stands in front of it stays in front: a building south of its foot, a tree whose foot is south of it
      if (R.redrawFront) R.redrawFront(g, r, c.y + c.h, false, false);
      if (R.relayWood) R.relayWood(g, r.x0, r.y0, r.x1, r.y1, r.foot + 1);
    }
  },
  reset() { this._up = null; this._upI = 0; this._occK = null; this._looks.clear(); },
};

window.Crags = Crags;
