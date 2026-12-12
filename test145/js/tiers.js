"use strict";
/* THE TERRACES (js/tiers.js, tests/terraces.mjs) — the land's accents: a shelf
   under a mountain, a cliff coast the boats cannot land on, a wooded bluff with
   a hidden clearing, a long scarp with passes through it.

   THE MODEL. A founded world may carry S.map.elev, one Uint8Array of tiers (0
   the base, up to 3), deterministic from the seed (side streams of its own,
   never the run's roll). Height changes only where the terrain says so:
     T.CLIFF  the upper tier's boundary tile wherever a lower tier (or the water)
              touches it, 8 ways round, and the rock of a cliff coast —
              impassable, unbuildable, never terraformed. Because a cliff is a
              TILE, every rule that already asks Path.passable (pathing, floods,
              the rival's reads, the seal checks, a hull's unloading) sees it with
              nothing new; and because the band is 8-connected, Path.canStep's
              corner rule leaves no diagonal leak between tiers.
     T.RAMP   a cliff tile cut into a pass that joins a tier to the one below it —
              walkable, unbuildable, a road may cross it.
   Every other tile of a tier is flat buildable ground, so a building stands on
   one tier by construction (and Bld.canPlace asks it anyway: code 'tier').

   TERRACES V2 (operator, after scoring v1: "it's not always clear that's what
   it's doing … the terrace at the bottom of the photo is the higher one, but
   that's not clear. It seems like a crack in the ground … minimize plateaus in
   the lower section of screen … only 30% of the time and with much clearer rules
   of when to use. Good with mountains, great for cliff side water (which would
   mean ships can't disembark there), good for some hidden forest alcoves … a
   choke point more frequently on calm, less on medium and much less on hard …
   if we do put plateaus in the bottom … it should come up half way on the
   villager"). Five rules came out of it:
     1. A WORLD IS TERRACED ABOUT ONE TIME IN THREE (PROFILE[landform].chance,
        rolled on '::tierroll'): highlands most, valley least. ?tiers=all on the
        device terraces every world (a tester's link).
     2. HIGH GROUND IS HUNG FROM WHAT LIES NORTH OF IT. The camera looks north
        across the board, so it sees a south face and never a north one: a north
        drop reads as a crack. Every raised area is a FEATURE whose north edge is
        a mountain (a shelf under the rock), the board's own edge (a scarp that
        lifts the north country), or the inside of a wood (a bluff) — so its
        visible drops face the camera. A north drop onto open ground is left only
        at a feature's corner, and there it is drawn as a BROW (Tiers.paint) that
        hides a man standing below it from the waist down (Tiers.unitClip).
     3. THE COAST IS A CLIFF WHERE THE SEA HITS IT: an exposed shore facing south
        across open water may be rock (T.CLIFF on the land's own tier) — no hull
        lands there, no hand fishes from it — while every land mass keeps at least
        half its shore a beach and every seat's coast stays a beach.
     4. A WOOD MAY RISE INTO A BLUFF (Tiers.bluffs, after the woods are painted):
        its south edge a face, its sides and back hidden inside the wood, a pass
        cut into the face and a small clearing behind it.
     5. THE PLAYER'S SEAT MAY STAND BEHIND A PASS (CHOKE): on a terraced world the
        roll asks for a shelf or a scarp between the player and the rival — calm
        0.6, moderate 0.3, hard 0.1 — and a scarp always has passes in it.

   THE PICTURE is the renderer's (Tiers.paint, from R.drawTile): a south face of
   the DRAWN ROCK (js/tiers-rock.js, a PixelLab strip made against the shipped
   mountain kit and installed by tools/cliff-art.mjs; the procedural blocks stand
   in without it) under a lit lip with grass hanging over it, a brow where the
   ground drops away north, steep rock on an east or west drop, a shadow cast
   south-east onto the tier below, scree at the foot, a wave-cut shelf and foam
   under a sea cliff — every line wandering in world space, never on the tile
   grid — and each tier a step lighter and drier (a warm wash in the cache, so
   the tone steps exactly at the tier line). A ramp is a mountain pass: a gap in
   the face, rock at its shoulders, a footpath winding up it in switchbacks with
   steps of stone, never a cart track. Every visual is a dial (TIER, the ?dev=1
   Land bench's TIER group). */

const TIER = {
  // --- the face (a south-facing drop: the camera sees it) -------------------
  FACE_H: 25,          // px the face drops, lip to foot (a tile is 32)…
  FACE_VAR: 5,         // …give or take this, wandering along the face (never a ruled ribbon)
  WANDER: 4.2,         // how far the tier line wanders either way (world-space noise, a fine and a broad octave)
  LIP: 2,              // px of lit lip along the top of a face
  OVERHANG: 0.62,      // share of columns where grass and roots hang over the lip
  STRATA: 5,           // px between bedding seams on a face (blocks between them)
  BLOCK: 11,           // px a face's blocks run, give or take half
  CRACKS: 0.12,        // share of blocks split by a dark crack
  ROCK_TEX: 1,         // 1: the face wears the drawn rock (js/tiers-rock.js); 0: the procedural blocks above
  // --- the brow (a north drop: the camera cannot see the face, so the high ground hides what is under it) ---
  BROW_H: 19,          // px the high ground stands over the low tile north of it — a man at the tile's middle shows his top half
  BROW_VAR: 3,         // …give or take this
  BROW_IN: 9,          // px of broken ground on the high side of the brow (stones, tufts: no one walks there)
  BROW_ROCK: 0.16,     // how thick the stones lie along the brow
  // --- the other ways a tier ends -------------------------------------------
  SIDE_W: 15,          // px of rock on an east or west drop (seen side-on: its bedding runs along the edge)…
  SIDE_VAR: 3,         // …give or take this, wandering down the drop (never a ruled strip)
  SIDE_LIT: 0.1,       // a drop facing west catches the sun (the light is from the upper left)…
  SIDE_SHADE: 0.3,     // …one facing east is in its own shade
  RIM_W: 2,            // px of dark lip where the high ground drops north into water
  CREST_W: 3,          // px of broken crest stone just inside that lip
  // --- the tier below --------------------------------------------------------
  SHADOW_X: 9,         // the cast shadow's reach south-east of the plateau (px)
  SHADOW_Y: 15,
  SHADOW_A: 0.34,      // its darkness at the foot (two dithered steps)
  SCREE: 0.55,         // talus density at the foot of a face
  SCREE_W: 9,          // px of talus below the foot
  SHELF_W: 5,          // px of wave-cut rock shelf under a sea cliff
  SEA_TAPER: 13,       // px over which a sea cliff sinks into the beach at the end of its run
  RIM_STONES: 0.3,     // stones weathered off the high ground's lip, strewn on it…
  RIM_SPAN: 22,        // …over this many px inland from the edge, thinning
  // --- slopes: a pass through a face, or a plateau's whole flank — walked, never built on -------
  RAMP_TAPER: 22,      // px over which the rock beside a slope bends down to nothing (the plateau's edge falling to it)
  RAMP_ROAD: 0,        // 1: the road painter's worn track down a slope (js/roads.js)
  RAMP_SHADE: 0.22,    // the slope's own light: shade falling south or east, light falling north or west
  SLOPE_STONES: 0.07,  // stones crumbled down a slope from its lip (thickest at the top and at its shoulders)
  // --- tone (both renderers: a wash in the cache, so it steps at the painter's own tier line) ---
  TINT: 0.09,          // per tier: the ground a little lighter and drier (a warm wash laid in the cache, its
                       // edge the painter's own tier line — so the tone steps exactly where the cliff is)
  // --- the high ground's own ground, in the V4/V5 core (F.tb): rocky and bare, most at its edge ---
  BARREN: 1,           // 1: a plateau's ground is barren (the core dries it, opens bare soil and stone in it)
  BARREN_BASE: 0.35,   // how barren a tier is everywhere…
  BARREN_FADE: 5,      // …and over how many tiles from its edge it eases to that (the edge is the barest)
  BARREN_DRY: 0.6,     // the core: how much drier the grass grows at the barest
  BARREN_GEO: 0.7,     // …and how much more bare soil and stone breaks through
  // --- tone in the V4/V5 core (F.tz): off — the core blends per tile, a soft square at each step
  CORE_LIFT: 0,        // per tier: the grass a little lighter…
  CORE_DRY: 0,         // …and drier (toward the dry grass ramp)
};

const Tiers = {
  KEY: 'neo-tiers',
  SEAT_R: 9,           // tiles kept flat round each seat's hall (one tier, no cliff, no ramp)
  RAMP_EVERY: 11,      // a pass for every this many tiles of face between two tier regions (at least one)
  RAMP_W: [2, 4],      // a pass's width in tiles
  BEND: 1.3,           // tiles a plateau's edge steps either way, every few tiles (its face never runs dead level)
  FLANK: 0.9,         // the share of a plateau's long east or west edges that are slopes (a world with no seat's pass)
  FLANK_MIN: 2,        // tiles an east or west edge runs straight before it may be a slope
  THIN: 0.6,           // the share of woods and bushes a plateau's barest ground loses (js/map.js, Tiers.thin)
  /* WHO GETS THEM. ?tiers=1 / ?tiers=0 choose for this device (remembered until
     ?tiers=auto), ?tiers=all terraces EVERY world that can take them (a tester's
     link); otherwise a test page does and the live game does not (CFG.TIERS.ON /
     TEST). Read when a world is FOUNDED: a loaded world keeps the elevation its
     save carries, whatever this says. */
  state() {
    let q = null, st = null;
    try { q = new URLSearchParams(location.search).get('tiers'); } catch (e) {}
    try {
      if (q === '1' || q === '0' || q === 'all') localStorage.setItem(this.KEY, q);
      else if (q === 'auto') localStorage.removeItem(this.KEY);
      st = localStorage.getItem(this.KEY);
    } catch (e) { st = q === '1' || q === '0' || q === 'all' ? q : null; }
    if (st === 'all') return 'all';
    if (st === '1') return 'on';
    if (st === '0') return 'off';
    const C = (typeof CFG !== 'undefined' && CFG.TIERS) || {};
    if (C.ON) return 'on';
    return C.TEST && typeof Backend !== 'undefined' && Backend.testSlot && Backend.testSlot() ? 'on' : 'off';
  },
  on() { return this.state() !== 'off'; },

  /* THE CHOKE: how often a terraced world puts the player's seat behind a pass —
     a shelf it stands on, or a scarp between it and the rival (rule 5) */
  CHOKE: { calm: 0.85, moderate: 0.35, hard: 0.08 },
  // the roll by board size (measured on 60 worlds a size: 30%, 32% and 40% terraced)
  SIZE_K: { medium: 1.2, large: 0.55, xlarge: 0.8 },
  /* ---- the features, per landform (each variant inherits and leans) ----------
       chance   how often a world of this landform is terraced at all
       max      the highest tier (a second step hugs the rock, or a second scarp)
       shelf    the share of mountains that stand on a shelf; shelfD its depth (tiles)
       coast    how often the exposed shores turn to cliff; coastThr how much of them
       bluff    how often a big wood rises into a bluff
       rise     how often the north country rises behind a scarp (without the choke) */
  PROFILE: {
    valley:    { chance: 0.6,  max: 2, shelf: 0.75, shelfD: [3, 6], coast: 0.35, coastThr: 0.56, bluff: 0.65, rise: 0.12 },
    lakeland:  { chance: 0.5,  max: 1, shelf: 0.6,  shelfD: [3, 5], coast: 0.85, coastThr: 0.5,  bluff: 0.4,  rise: 0 },
    highlands: { chance: 0.62, max: 2, shelf: 0.95, shelfD: [4, 8], coast: 0.5,  coastThr: 0.52, bluff: 0.35, rise: 0.3 },
    islands:   { chance: 0.58, max: 1, shelf: 0.85, shelfD: [3, 5], coast: 0.95, coastThr: 0.44, bluff: 0.25, rise: 0 },
  },
  VARIANT: {
    steppe:      { rise: 0.35, bluff: 0.2 },                     // a cuesta across open country
    greatforest: { bluff: 0.95 },                                // the wood rises in bluffs
    oldcountry:  { rise: 0.2 },
    delta:       { chance: 0.3, coast: 0.25 },                     // nearly flat
    greatlake:   { coast: 0.95, coastThr: 0.46 },                // cliffs along the great lake
    pondlands:   { coast: 0.5 },
    karst:       { shelfD: [3, 6] },
    highpasses:  { shelfD: [5, 9], rise: 0.4 },
    foothills:   { shelfD: [3, 6] },
    fjord:       { coast: 1, coastThr: 0.38 },                   // steep-sided inlets
    archipelago: { coast: 0.85 },
    greatisle:   { coast: 0.95 },
  },
  profile(landform, variant) {
    return Object.assign({}, this.PROFILE[landform] || this.PROFILE.valley, this.VARIANT[variant] || {});
  },

  // a chamfer distance (8 ways, √2 diagonals) to every tile where src[i] is set; Infinity where none
  dist(src, W, H) {
    const d = new Float32Array(W * H).fill(1e9), D = Math.SQRT2;
    for (let i = 0; i < W * H; i++) if (src[i]) d[i] = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) { v = Math.min(v, d[i - W] + 1); if (x > 0) v = Math.min(v, d[i - W - 1] + D); if (x < W - 1) v = Math.min(v, d[i - W + 1] + D); }
      d[i] = v;
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x; let v = d[i];
      if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < H - 1) { v = Math.min(v, d[i + W] + 1); if (x < W - 1) v = Math.min(v, d[i + W + 1] + D); if (x > 0) v = Math.min(v, d[i + W - 1] + D); }
      d[i] = v;
    }
    return d;
  },

  /* ---- the generator's door (MapGen.generate, after the water and the rock,
     before the resources: a resource only ever paints GRASS, so it can never
     sit on a cliff or block a ramp from inside it). Writes T.CLIFF / T.RAMP into
     `t` and returns { elev, plan } — plan.bluff asks the woods' pass to come
     (Tiers.bluffs), plan.choke says the player's seat stands behind a pass — or
     null (a flat world). Draws nothing from the run's roll. */
  make(t, W, H, o) {
    const P = this.profile(o.landform, o.variant);
    const all = this.state() === 'all';
    this.last = null;
    // a bigger board finds a place for its features far more often (medium lays one in about half
    // its rolls, large and xlarge in nearly all), so its roll is cut to keep about a third of worlds terraced
    const sizeK = W >= 60 ? this.SIZE_K.xlarge : W >= 45 ? this.SIZE_K.large : this.SIZE_K.medium;
    if (!all && mulberry32(hashSeed(String(o.seed) + '::tierroll'))() >= P.chance * sizeK) return null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const tt = t.slice();
      const r = this._make(tt, W, H, o, P, attempt);
      if (r) { for (let i = 0; i < W * H; i++) t[i] = tt[i]; return r; }
    }
    // nothing would join up: a terraced world whose woods may still rise
    return { elev: new Uint8Array(W * H), plan: { bluff: P.bluff, choke: false } };
  },
  _make(t, W, H, o, P, attempt) {
    const rnd = mulberry32(hashSeed(String(o.seed) + '::tiers' + (attempt ? attempt : '')));
    const N = W * H, water = new Uint8Array(N), mtn = new Uint8Array(N);
    for (let i = 0; i < N; i++) { water[i] = t[i] === T.WATER ? 1 : 0; mtn[i] = t[i] === T.MOUNTAIN ? 1 : 0; }
    const seats = [o.player, o.ai].filter(Boolean).map(s => ({ x: s.x + 1, y: s.y + 1 }));
    // value noise on a seeded lattice (the side stream: no run draws)
    const salt = (rnd() * 4294967296) >>> 0;
    const lat = (ix, iy, s) => { let k = Math.imul(ix * 374761393 + iy * 668265263 + s * 1442695041, 1) ^ salt; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, s) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = lat(x0, y0, s), b = lat(x0 + 1, y0, s), c = lat(x0, y0 + 1, s), d = lat(x0 + 1, y0 + 1, s);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
    const fbm = (x, y, s) => vn(x, y, s) * 0.62 + vn(x * 2.07, y * 2.07, s + 5) * 0.27 + vn(x * 4.3, y * 4.3, s + 9) * 0.11;
    const ctx = { W, H, N, t, water, mtn, seats, rnd, vn, fbm, landform: o.landform };
    const tier = new Uint8Array(N), fixed = new Uint8Array(N);
    const base = typeof CFG !== 'undefined' && CFG.baseMode ? CFG.baseMode(o.mode) : o.mode;
    const choke = seats.length > 1 && rnd() < (this.CHOKE[base] != null ? this.CHOKE[base] : 0.3);
    let choked = false, feats = 0;
    const dbg = this.last = { massifs: 0, shelf: 0, shelfTry: 0, rise: 0, coast: 0, choke, bluff: 0 };   // what this world laid (the contract and the bench read it)
    // 1. SHELVES under the mountains — the player's seat on one when the choke asks and a mountain stands there for it
    for (const cells of this._massifs(mtn, W, H)) {
      const seatOn = choke && !choked && this._seatUnder(cells, seats[0], ctx) ? seats[0] : null;
      dbg.massifs++;
      if (!seatOn && rnd() >= P.shelf) continue;
      dbg.shelfTry++;
      if (this._shelf(tier, cells, ctx, P, seatOn)) { feats++; dbg.shelf++; if (seatOn) choked = true; }
    }
    // 2. A SCARP lifting the north country — between the seats when the choke asks, north of both otherwise;
    //    a choke the scarp could not make is the player's tongue of high ground
    const between = choke && !choked;
    if (between || rnd() < (P.rise || 0)) {
      if (this._rise(tier, ctx, P, between)) { feats++; dbg.rise = between ? 2 : 1; if (between) choked = true; }
      else if (between && this._tongue(tier, ctx, P, seats[0])) { feats++; dbg.rise = 3; choked = true; }
    }
    // 3. CLIFF COASTS on the exposed shores
    let coastTried = false;
    if (rnd() < (P.coast || 0)) { coastTried = true; if ((dbg.coast = this._coast(fixed, ctx, P))) feats++; }
    // a world rolled for terraces gets one: what the dice passed over, tried in turn
    if (!feats) {
      for (const cells of this._massifs(mtn, W, H)) if (this._shelf(tier, cells, ctx, P, null)) { feats++; dbg.shelf++; break; }
      if (!feats && !coastTried && (dbg.coast = this._coast(fixed, ctx, P))) feats++;
      if (!feats && P.rise > 0 && this._rise(tier, ctx, P, false)) { feats++; dbg.rise = 1; }
    }
    if (!feats) return { elev: new Uint8Array(N), plan: { bluff: P.bluff, choke: false } };
    // each tier cleaned: no spur or neck under three tiles, no plateau or pit too small to live in
    const masks = [];
    let prev = null;
    for (let k = 1; k <= P.max; k++) {
      let m = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (tier[i] >= k && !water[i]) m[i] = 1;
      m = this.clean(m, W, H, mtn, water, 1, k === 1 ? 14 : 10, 18);
      if (prev) for (let i = 0; i < N; i++) m[i] &= prev[i];
      let any = false; for (let i = 0; i < N; i++) if (m[i] && !mtn[i]) { any = true; break; }
      if (!any) break;
      masks.push(m); prev = m;
    }
    for (let i = 0; i < N; i++) { let v = 0; for (const m of masks) if (m[i] && !mtn[i]) v++; tier[i] = water[i] ? 0 : v; }
    this._seatsFlat(tier, ctx);
    this._notch(tier, ctx);
    // the board's rim keeps the tier of the tile inside it (no cliff along the black)
    this._rim(tier, W, H);
    // mountains take the highest tier beside them: they stand on the top, never in a pit
    this._mtnTier(tier, mtn, W, H);
    // cliffs (the coast's rock kept), the pockets a cliff left too narrow to live in, then the passes
    this._fx = fixed;
    try {
      for (let pass = 0; pass < 8; pass++) {
        this._cliffs(t, tier, W, H, water, mtn);
        if (!this._pockets(t, tier, W, H, water, mtn)) break;
      }
      this._cliffs(t, tier, W, H, water, mtn);
      this._notchRock(t, tier, ctx);
      this._re = choked ? this.RAMP_EVERY * 3 : this.RAMP_EVERY; this._flank = !choked;
      if (!this._ramps(t, tier, W, H, water, mtn, rnd, seats)) return null;
    } finally { this._fx = null; this._re = 0; this._flank = false; }
    dbg.choked = choked;
    return { elev: tier, plan: { bluff: P.bluff, choke: choked } };
  },
  // the mountains, each its own massif (4-connected), the biggest first
  _massifs(mtn, W, H) {
    const N = W * H, seen = new Uint8Array(N), out = [];
    for (let i0 = 0; i0 < N; i0++) {
      if (!mtn[i0] || seen[i0]) continue;
      const q = [i0]; seen[i0] = 1;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (mtn[j] && !seen[j]) { seen[j] = 1; q.push(j); } } }
      if (q.length >= 10) out.push(q);
    }
    return out.sort((a, b) => b.length - a.length);
  },
  /* A SHELF UNDER THE ROCK: from the massif's foot in each column, down to a face
     that sweeps along under it — its north edge the mountain, so the only drops a
     shelf has face the camera or run east and west. Stops at the water (a sea
     cliff) and at a seat's clearing; the seat it is built for stands on it. A
     second step hugs the rock where the shelf is deep enough to hold two. */
  _shelf(tier, cells, ctx, P, seat) {
    const { W, H, water, mtn, seats, fbm } = ctx, R = this.SEAT_R;
    const ym = new Int16Array(W).fill(-1); let x0 = W, x1 = -1;
    for (const i of cells) { const x = i % W, y = (i / W) | 0; if (y > ym[x]) ym[x] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    if (x1 - x0 < 3) return false;
    const s = 11 + ((ctx.rnd() * 50) | 0), d0 = P.shelfD[0], d1 = P.shelfD[1];
    const want = new Float32Array(W);
    for (let x = x0; x <= x1; x++) {
      if (ym[x] < 0) continue;
      const e = Math.min(x - x0, x1 - x) + 1;
      want[x] = (d0 + (d1 - d0) * fbm(x / 6, 0.5, s)) * Math.min(1, 0.4 + e / 4);
    }
    // the face line (the rock's foot plus the depth), smoothed: a shelf's edge sweeps, it never steps column by column
    const foot = new Float32Array(W).fill(-1);
    for (let x = x0; x <= x1; x++) {
      if (ym[x] < 0) continue; let a = 0, n = 0;
      for (let k = -2; k <= 2; k++) { const xx = x + k; if (xx < x0 || xx > x1 || ym[xx] < 0) continue; a += ym[xx] + want[xx]; n++; }
      foot[x] = Math.max(ym[x] + Math.min(2, want[x]), a / n);
    }
    // …and then BENT a tile or so either way every few columns (operator, scoring v2: "the bending
    // nature of the plateau conveys" its height): a face that sweeps dead level reads as a wall
    for (let x = x0; x <= x1; x++) if (ym[x] >= 0) foot[x] = Math.max(ym[x] + Math.min(2, want[x]), foot[x] + (fbm(x / 2.8, 7.5, s + 7) - 0.5) * this.BEND * 2);
    // the seat stands on the shelf: its face passes beyond the clearing, easing back to the shelf either side
    if (seat) for (let x = x0; x <= x1; x++) {
      if (ym[x] < 0) continue;
      const dx = Math.abs(x + 0.5 - seat.x), reach = R + 3 - Math.max(0, dx - R) * 0.9;
      if (reach > 0) foot[x] = Math.max(foot[x], seat.y + reach);
    }
    let n = 0, wide = 0, run = 0;
    const laid = [];
    for (let x = x0; x <= x1; x++) {
      if (ym[x] < 0) { run = 0; continue; }
      const yEnd = Math.round(foot[x]); let d = 0, rock = false;
      const col = [];
      for (let y = ym[x] + 1; y <= yEnd && y < H - 1; y++) {
        const i = y * W + x; if (water[i]) break;
        if (mtn[i]) { rock = true; break; }
        let clear = false;
        for (const q of seats) if (q !== seat && Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 2) clear = true;
        if (clear) break;
        d++; col.push(i);
      }
      // a column that runs into more of the rock is a bay between two arms of it, not a ledge in front: left low
      if (rock) { run = 0; continue; }
      for (const i of col) if (!tier[i]) { tier[i] = 1; n++; laid.push(i); }
      // a column counts when the shelf is three deep there and its foot meets open ground (the face shows)
      const fi = (ym[x] + d + 1) * W + x, open = d >= 3 && ym[x] + d + 1 < H - 1 && !water[fi] && !mtn[fi];
      run = open ? run + 1 : 0; if (run > wide) wide = run;
    }
    // a shelf is a ledge to stand on along the rock, never a box under a pinnacle: seven columns of it at the least
    if (wide < 7) { for (const i of laid) tier[i] = 0; return false; }
    if (P.max >= 2) for (let x = x0; x <= x1; x++) {
      if (ym[x] < 0) continue; const deep = Math.round(foot[x]) - ym[x];
      if (deep < 6) continue;
      const d2 = 1 + Math.round(fbm(x / 5, 2.5, s + 3) * Math.min(3, deep - 5));
      for (let y = ym[x] + 1; y <= ym[x] + d2; y++) {
        const i = y * W + x; if (tier[i] !== 1) break;
        let clear = false; for (const q of seats) if (Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 3) clear = true;
        if (clear) break;
        tier[i] = 2;
      }
    }
    return n >= 12;
  },
  // can this massif carry a shelf the seat stands on? (rock over every column of its clearing, ground all the way down)
  _seatUnder(cells, seat, ctx) {
    if (!seat) return false;
    const { W, water } = ctx, R = this.SEAT_R;
    const ym = new Map();
    for (const i of cells) { const x = i % W, y = (i / W) | 0; if (!ym.has(x) || y > ym.get(x)) ym.set(x, y); }
    const sx = Math.floor(seat.x), sy = seat.y;
    for (let x = sx - R - 2; x <= sx + R + 2; x++) {
      if (!ym.has(x)) return false;
      const gap = (sy - R) - ym.get(x);
      if (gap < 1 || gap > 7) return false;
      for (let y = ym.get(x) + 1; y < sy + R + 3; y++) if (water[y * W + x]) return false;
    }
    return true;
  },
  /* THE SEAT'S TONGUE: the north country carried down past a seat on a tongue of
     high ground from the board's north edge — the seat on top, its face toward the
     camera under the town, its sides running north to the rim, a pass or two up.
     A chokepoint with no drop facing away from the camera. Never with water on it
     or under its rim near the seat, never over the other seat's clearing. */
  _tongue(tier, ctx, P, seat) {
    const { W, H, water, seats, fbm, rnd } = ctx, R = this.SEAT_R;
    if (!seat || seat.y > H * 0.55 || ctx.landform === 'islands') return false;
    const s = 131 + ((rnd() * 40) | 0), hw0 = R + 3 + rnd() * 3;
    const other = seats.filter(q => q !== seat);
    const foot = x => seat.y + R + 2.5 + (fbm(x / 6, 2.5, s + 1) - 0.5) * 2.4 + (fbm(x / 2.8, 4.5, s + 2) - 0.5) * this.BEND * 1.6 - Math.max(0, Math.abs(x + 0.5 - seat.x) - R) * 1.1;
    const laid = [];
    let n = 0, bad = false;
    // column by column, north from the face: the tongue runs on to the board's edge, or ends at a lake's
    // south shore in a cliff over the water — never across water, never into the other seat's clearing
    for (let x = 1; x < W - 1 && !bad; x++) {
      const dx = x + 0.5 - seat.x, f = foot(x);
      for (let y = Math.min(H - 2, Math.ceil(f - 0.5) - 1); y >= 1; y--) {
        const hw = hw0 + (fbm(y / 7, 0.5, s) - 0.5) * 4;
        if (Math.abs(dx) > hw || y + 0.5 >= f) continue;
        const i = y * W + x;
        if (water[i]) break;
        if (other.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 2)) { bad = true; break; }
        if (!tier[i]) { tier[i] = 1; n++; laid.push(i); }
      }
    }
    // the seat's own clearing whole, and no shore of the tongue inside it (the seat's docks stand on its ground)
    if (!bad) for (const i of laid) { const x = i % W, y = (i / W) | 0;
      if (Math.hypot(x + 0.5 - seat.x, y + 0.5 - seat.y) > R + 1) continue;
      for (let dy = -1; dy <= 1 && !bad; dy++) for (let dx = -1; dx <= 1; dx++) if (water[(y + dy) * W + x + dx]) { bad = true; break; } }
    if (!bad && !tier[Math.floor(seat.y) * W + Math.floor(seat.x)]) { bad = true; }
    if (bad || n < 60) { for (const i of laid) tier[i] = 0; return false; }
    return true;
  },
  /* A SCARP: one long line across the board with the north country one tier up —
     its edge the board's own, so it shows the camera nothing but its face. It
     never crosses a seat's clearing, and a lake it would close round (a basin no
     shore could reach) stands it down. On the high ground a second scarp may
     follow when no seat stands up there. */
  _rise(tier, ctx, P, between) {
    const { W, H, N, water, mtn, seats, fbm, rnd } = ctx, R = this.SEAT_R;
    // the sea's country is never lifted whole: a raised isle is rock all round its shore, and no hull could land
    if (!seats.length || ctx.landform === 'islands') return false;
    // the line's course before its wander: flat north of both seats, or between them — south of the one that
    // stands up there and north of the other, sloping across the board where the two stand side by side
    const hiSeats = [], loSeats = seats.slice();
    let base, band;
    if (between) {
      if (seats.length < 2) return false;
      const a = seats[0].y <= seats[1].y ? seats[0] : seats[1], b = a === seats[0] ? seats[1] : seats[0];
      hiSeats.push(a); loSeats.splice(loSeats.indexOf(a), 1);
      const ca = a.y + R + 2.5, cb = b.y - R - 2.5, dx = Math.abs(b.x - a.x);
      if (ca > H - 8 || cb < 7) return false;
      if (cb - ca >= 1) { const c0 = ca + (cb - ca) * (0.3 + rnd() * 0.4); base = () => c0; band = cb - ca; }
      else {
        // side by side: the line climbs from under the high seat to over the low one, no steeper than a tile in two
        if (dx < 2 * R + 6 || (ca - cb) / Math.max(1, dx - 2 * R - 4) > 0.55) return false;
        const xa = a.x + (b.x > a.x ? R + 2 : -R - 2), xb = b.x + (b.x > a.x ? -R - 2 : R + 2);
        base = x => { let u = (x - xa) / (xb - xa); u = Math.max(0, Math.min(1, u)); u = u * u * (3 - 2 * u); return ca + (cb - ca) * u; };
        band = 2;
      }
    } else {
      const hi = Math.min(...seats.map(q => q.y)) - R - 3;
      if (hi - 7 < 1) return false;
      const c0 = 7 + (hi - 7) * (0.3 + rnd() * 0.4); base = () => c0; band = hi - 7;
    }
    const s = 71 + ((rnd() * 40) | 0), amp = Math.min(3.5, band / 2 + 1.5);
    const c = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let v = base(x) + amp * (fbm(x / 11, 1.5, s) - 0.5) * 2.2 + (fbm(x / 4.5, 3.5, s + 1) - 0.5) * 1.4 + (fbm(x / 2.8, 6.5, s + 2) - 0.5) * this.BEND * 2;
      for (const q of seats) {
        const dx = Math.abs(x + 0.5 - q.x); if (dx > R + 4) continue;
        const need = Math.sqrt(Math.max(0, (R + 2.5) * (R + 2.5) - dx * dx));
        if (hiSeats.includes(q)) v = Math.max(v, q.y + need); else v = Math.min(v, q.y - need);
      }
      c[x] = v;
    }
    /* a lake wholly on the high ground would sit in a basin of rock no shore could reach: the scarp bends
       north round it (a bay of low ground running up to the lake), and stands down only if that bay would
       cut through the clearing of a seat up there. A lake the line crosses is fine: its north shore is a
       cliff over the water, its south shore a beach. */
    const lab = new Int32Array(N).fill(-1);
    for (let i0 = 0; i0 < N; i0++) {
      if (!water[i0] || lab[i0] >= 0) continue;
      const q = [i0]; lab[i0] = i0; let north = true, xa = W, xb = -1; const bot = new Map();
      for (let h = 0; h < q.length; h++) { const cc = q[h], x = cc % W, y = (cc / W) | 0;
        if (y >= c[x] - 1) north = false;
        if (x < xa) xa = x; if (x > xb) xb = x; if (!bot.has(x) || y > bot.get(x)) bot.set(x, y);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (water[j] && lab[j] < 0) { lab[j] = i0; q.push(j); } } }
      if (!north || q.length < 3) continue;
      // the line bends up into the lake, so its south shore stays a beach and its north shore is a cliff over it
      for (let x = Math.max(0, xa - 5); x <= Math.min(W - 1, xb + 5); x++) {
        const k = Math.min(Math.max(xa, x), xb), out = Math.abs(x - k), b2 = bot.has(k) ? bot.get(k) : 0;
        const to = b2 + 0.4 + Math.max(0, out - 1) * 2.2;
        if (to < c[x]) c[x] = to;
      }
      for (const q2 of hiSeats) for (let x = Math.max(0, Math.floor(q2.x - R - 3)); x <= Math.min(W - 1, q2.x + R + 3); x++) {
        const dx = Math.abs(x + 0.5 - q2.x), need = Math.sqrt(Math.max(0, (R + 2) * (R + 2) - dx * dx));
        if (c[x] < q2.y + need) return false;
      }
    }
    // and no seat's own shore turns to rock: its docks are its way onto the water
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (!water[i]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy, j = yy * W + xx;
        if (water[j] || mtn[j] || yy + 0.5 >= c[xx]) continue;
        if (seats.some(q => Math.hypot(xx + 0.5 - q.x, yy + 0.5 - q.y) < R + 4)) return false; }
    }
    let n = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (y + 0.5 >= c[x]) continue; const i = y * W + x; if (water[i]) continue;
      if (!tier[i]) { tier[i] = 1; n++; }
    }
    if (P.max >= 2 && seats.every(q => q.y > c[Math.min(W - 1, Math.max(0, Math.floor(q.x)))])) {
      const off = 5 + rnd() * 3;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const c2 = c[x] - off + (fbm(x / 9, 5.5, s + 4) - 0.5) * 3;
        if (c2 < 6 || y + 0.5 >= c2) continue;
        const i = y * W + x; if (tier[i] === 1) tier[i] = 2;
      }
    }
    return n >= 20;
  },
  /* THE CLIFF COAST: an exposed shore facing south across open water — the sea's
     own work — is rock on the land's tier, in stretches with beaches between: no
     hull lands on it and no line is cast from it. Never near a seat (its coast is
     its docks), round a corner only beside a stretch already rock, never a lone
     stone, never more than half a land mass's shore, and never cutting a neck of
     land in two. */
  _coast(fixed, ctx, P) {
    const { W, H, N, water, mtn, seats, vn } = ctx, R = this.SEAT_R;
    const land = i => !water[i] && !mtn[i];
    const body = new Int32Array(N).fill(-1), bsz = [];
    for (let i0 = 0; i0 < N; i0++) {
      if (!water[i0] || body[i0] >= 0) continue;
      const id = bsz.length, q = [i0]; body[i0] = id;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (water[j] && body[j] < 0) { body[j] = id; q.push(j); } } }
      bsz.push(q.length);
    }
    const expo = (x, y) => { let w = 0, n = 0;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { if (dx * dx + dy * dy > 17) continue;
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; n++; if (water[yy * W + xx]) w++; }
      return w / n; };
    const far = (x, y) => seats.every(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) >= R + 8);
    const open = j => water[j] && bsz[body[j]] >= 20;
    const mark = new Uint8Array(N), nz = new Float32Array(N);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x;
      if (!land(i) || !open(i + W) || !far(x, y) || expo(x, y) < 0.34) continue;
      nz[i] = vn(x / 9, y / 9, 23);
      if (nz[i] >= P.coastThr) mark[i] = 1;
    }
    // round the corners: a shore facing east or west beside a stretch of rock turns to rock with it
    const add = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x;
      if (mark[i] || !land(i) || !far(x, y) || !(open(i - 1) || open(i + 1)) || water[i - W]) continue;
      let by = false; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (mark[i + dy * W + dx]) by = true;
      if (by && expo(x, y) >= 0.3) add.push(i);
    }
    for (const i of add) { mark[i] = 1; nz[i] = Math.max(nz[i], P.coastThr); }
    // no scrap of rock: a stretch of cliff is three tiles of shore at the least (8-connected)
    { const seen = new Uint8Array(N);
      for (let i0 = 0; i0 < N; i0++) {
        if (!mark[i0] || seen[i0]) continue;
        const q = [i0]; seen[i0] = 1;
        for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx; if (j >= 0 && j < N && mark[j] && !seen[j]) { seen[j] = 1; q.push(j); } } }
        if (q.length < 3) for (const c of q) mark[c] = 0;
      } }
    // land masses: each keeps at least half its shore a beach
    const mass = new Int32Array(N).fill(-1), shore = [], rock = [];
    for (let i0 = 0; i0 < N; i0++) {
      if (water[i0] || mass[i0] >= 0) continue;
      const id = shore.length, q = [i0]; mass[i0] = id; let sh = 0; const rk = [];
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        let wet = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx;
          if (water[j]) { wet = true; continue; }
          if (mass[j] < 0) { mass[j] = id; q.push(j); } }
        if (wet && !mtn[c]) { sh++; if (mark[c]) rk.push(c); }
      }
      shore.push(sh); rock.push(rk);
    }
    for (let id = 0; id < shore.length; id++) {
      const rk = rock[id]; if (rk.length <= shore[id] * 0.5) continue;
      rk.sort((a, b) => nz[a] - nz[b]);
      for (let k = 0; k < rk.length - Math.floor(shore[id] * 0.5); k++) mark[rk[k]] = 0;
    }
    // nothing walkable cut off by the rock: a tile left apart from its land mass's main ground frees the rock round it
    for (let round = 0; round < 6; round++) {
      const lab = new Int32Array(N).fill(-1), size = [];
      for (let i0 = 0; i0 < N; i0++) {
        if (lab[i0] >= 0 || !land(i0) || mark[i0]) continue;
        const id = size.length, q = [i0]; lab[i0] = id;
        for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
            if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const j = yy * W + xx; if (lab[j] < 0 && land(j) && !mark[j]) { lab[j] = id; q.push(j); } } }
        size.push(q.length);
      }
      const big = new Map();
      for (let i = 0; i < N; i++) { const c = lab[i]; if (c < 0) continue; const m = mass[i], b = big.get(m); if (b == null || size[c] > size[b]) big.set(m, c); }
      let freed = 0;
      for (let i = 0; i < N; i++) {
        const c = lab[i]; if (c < 0 || c === big.get(mass[i])) continue;
        const x = i % W, y = (i / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx; if (j >= 0 && j < N && mark[j]) { mark[j] = 0; freed++; } }
      }
      if (!freed) break;
    }
    let n = 0;
    for (let i = 0; i < N; i++) if (mark[i]) { fixed[i] = 1; n++; }
    return n >= 3 ? n : 0;
  },
  // each seat's clearing stands on one level: the level of its own hall
  // a low tile caught between the rock above it and a raised tier below (a shelf's corner the cleaning took
  // off, its bent end column) belongs to the shelf: left low, it is a step facing away from the camera
  _notch(tier, ctx) {
    const { W, H, water, mtn, seats } = ctx, R = this.SEAT_R;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let y = 2; y < H - 2; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x; if (mtn[i] || water[i]) continue;
        const k = tier[i + W]; if (mtn[i + W] || water[i + W] || k <= tier[i]) continue;
        let top = -1;
        for (let d = 1; d <= 2; d++) { const j = i - d * W; if (mtn[j]) { top = d; break; } if (water[j] || tier[j] >= k) break; }
        if (top < 0 || seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 2)) continue;
        for (let d = 0; d < top; d++) tier[i - d * W] = k;
        moved = true;
      }
      if (!moved) break;
    }
  },
  // …and one the pockets pass let down again (too small to live in, so it would be cut off up there)
  // is rock: the shelf's rim carried up to the mountain, so no step faces away under it
  _notchRock(t, tier, ctx) {
    const { W, H, water, mtn, seats } = ctx, R = this.SEAT_R;
    let any = false;
    for (let y = 2; y < H - 2; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (mtn[i] || water[i] || t[i] === T.CLIFF || t[i + W] !== T.CLIFF) continue;
      const k = tier[i + W]; if (k <= tier[i]) continue;
      let top = -1;
      for (let d = 1; d <= 2; d++) { const j = i - d * W; if (mtn[j]) { top = d; break; } if (water[j] || tier[j] >= k || t[j] === T.CLIFF) break; }
      if (top < 0 || seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 2)) continue;
      for (let d = 0; d < top; d++) { tier[i - d * W] = k; t[i - d * W] = T.CLIFF; }
      any = true;
    }
    if (any) this._mtnTier(tier, mtn, W, H);
  },
  _seatsFlat(tier, ctx) {
    const { W, H, water, mtn, seats } = ctx, R = this.SEAT_R;
    for (const q of seats) {
      const k = tier[Math.floor(q.y) * W + Math.floor(q.x)];
      for (let y = Math.floor(q.y - R - 1); y <= q.y + R + 1; y++) for (let x = Math.floor(q.x - R - 1); x <= q.x + R + 1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H || Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) > R) continue;
        const i = y * W + x; if (!water[i] && !mtn[i]) tier[i] = k;
      }
    }
  },
  /* THE WOODED BLUFF (rule 4) — after the woods are painted (MapGen.generate,
     after the glades, before the gold): a big wood's south edge rises a tier. Its
     face is the wood's old edge, rock where the first trees stood; its sides and
     back run hidden among the trees; a pass is cut in the middle of the face and
     a small clearing opens behind it, a berry bush or two at its back. Its own
     side stream ('::bluff'). Returns how many rose. */
  bluffs(t, elev, W, H, o, res) {
    const P = this.profile(o.landform, o.variant), rnd = mulberry32(hashSeed(String(o.seed) + '::bluff'));
    if (!elev || rnd() >= (P.bluff || 0)) return 0;
    const N = W * H, R = this.SEAT_R;
    const seats = [o.player, o.ai].filter(Boolean).map(s => ({ x: s.x + 1, y: s.y + 1 }));
    const pass = v => v !== T.WATER && v !== T.MOAT && v !== T.MOUNTAIN && v !== T.FOREST && v !== T.HILLS && v !== T.FERTILE && v !== T.CLIFF;
    // ground a hand can reach from the player's seat (the pass must open onto it)
    const reach = new Uint8Array(N);
    if (seats[0]) {
      const s0 = Math.floor(seats[0].y) * W + Math.floor(seats[0].x), q = [];
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const j = s0 + dy * W + dx; if (j >= 0 && j < N && pass(t[j]) && !reach[j]) { reach[j] = 1; q.push(j); } }
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (!MapGen.onBoard(xx, yy)) continue; const j = yy * W + xx; if (!reach[j] && pass(t[j])) { reach[j] = 1; q.push(j); } } }
    }
    // away from what the terraces already built
    const near = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (t[i] !== T.CLIFF && t[i] !== T.RAMP && !elev[i]) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) near[yy * W + xx] = 1; } }
    // the woods, the biggest first
    const lab = new Int32Array(N).fill(-1), woods = [];
    for (let i0 = 0; i0 < N; i0++) {
      if (t[i0] !== T.FOREST || lab[i0] >= 0) continue;
      const q = [i0]; lab[i0] = i0;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (t[j] === T.FOREST && lab[j] < 0) { lab[j] = i0; q.push(j); } } }
      if (q.length >= 30) woods.push(q);
    }
    woods.sort((a, b) => b.length - a.length);
    const want = woods.length && woods[0].length >= 140 && (o.variant === 'greatforest' || rnd() < 0.4) ? 2 : 1;
    let made = 0;
    for (const cells of woods) {
      if (made >= want) break;
      // the pass: a tree on the wood's south edge with open meadow below it that a hand can reach, far from the
      // seats, and wood three deep above it and beside it — the bluff is an oval of that wood behind the pass
      const inW = new Set(cells), ys = new Int16Array(W).fill(-1);
      for (const i of cells) { const x = i % W, y = (i / W) | 0; if (y > ys[x]) ys[x] = y; }
      const wood = i => inW.has(i) && !elev[i] && !near[i];
      const cands = [];
      for (let x = 3; x < W - 3; x++) {
        const y = ys[x]; if (y < 6 || y > H - 4) continue; const i = y * W + x;
        if (!wood(i) || !wood(i - 1) || !wood(i + 1) || t[i + W] !== T.GRASS || !reach[i + W]) continue;
        const v2 = t[i + 2 * W]; if (v2 === T.WATER || v2 === T.MOUNTAIN || v2 === T.CLIFF || v2 === T.MOAT) continue;
        if (seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 4)) continue;
        let ok = true;
        for (let k = 1; k <= 4 && ok; k++) for (let dx = -1; dx <= 1; dx++) if (!wood((y - k) * W + x + dx)) { ok = false; break; }
        if (!ok) continue;
        // a face that shows: the edge level a column or two either side
        let lvl = 0; for (let dx = -3; dx <= 3; dx++) if (dx && Math.abs(ys[x + dx] - y) <= 1) lvl++;
        cands.push({ x, y, sc: lvl + rnd() * 2 });
      }
      if (!cands.length) continue;
      cands.sort((p, q) => q.sc - p.sc);
      // the first that hides in its wood: an oval of trees behind the pass, open ground only along its face
      let pick = null;
      for (const cd of cands.slice(0, 16)) {
        const { x: xm, y } = cd;
        const a = 2.7 + rnd() * 1.4, bb = 2.4 + rnd() * 0.8, cy = y - bb + 0.6;
        let reg = new Set();
        for (let yy = y - 7; yy <= y; yy++) for (let x = xm - 6; x <= xm + 6; x++) {
          const i = yy * W + x; if (!wood(i)) continue;
          const u = (x - xm) / a, v = (yy - cy) / bb; if (u * u + v * v <= 1) reg.add(i);
        }
        // keep the part joined to the pass (4-connected)
        const keep = new Set([y * W + xm]), q0 = [y * W + xm];
        for (let h = 0; h < q0.length; h++) { const c = q0[h], x = c % W, yy = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (yy + dy) * W + x + dx; if (reg.has(j) && !keep.has(j)) { keep.add(j); q0.push(j); } } }
        reg = keep;
        // its back and sides hide in the wood: a rim tile (one that meets open ground, so it turns to rock) with
        // low ground north of it would show a step facing away from the camera, so it is left to the wood below,
        // and so on down until every rock of the rim has its own tier behind it
        const isRim = i => { const x = i % W, yy = (i / W) | 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (yy + dy) * W + x + dx; if (!reg.has(j) && t[j] !== T.MOUNTAIN && !this._woody(t[j])) return true; }
          return false; };
        for (let it = 0; it < (this.HIDE_BACK === false ? 0 : 24); it++) {
          let cut = false;
          for (const i of [...reg]) { if (i === y * W + xm || reg.has(i - W) || t[i - W] === T.MOUNTAIN || !isRim(i)) continue; reg.delete(i); cut = true; }
          if (!cut) break;
        }
        if (!reg.has(y * W + xm)) continue;
        const keep2 = new Set([y * W + xm]), q2 = [y * W + xm];
        for (let h = 0; h < q2.length; h++) { const c = q2[h], x = c % W, yy = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (yy + dy) * W + x + dx; if (reg.has(j) && !keep2.has(j)) { keep2.add(j); q2.push(j); } } }
        reg = keep2;
        if (reg.size < 16) continue;
        const inner = i => { const x = i % W, yy = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!reg.has((yy + dy) * W + x + dx)) return false; return true; };
        const p0 = (y - 1) * W + xm, p1 = (y - 2) * W + xm;
        if (!inner(p0) || !inner(p1)) continue;
        // open ground round it anywhere but its own face would show its rock: three tiles at most
        let bare = 0;
        for (const i of reg) { const x = i % W, yy = (i / W) | 0; if (yy >= y - 1) continue;
          let open = false; for (let dy = -1; dy <= 1 && !open; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (yy + dy) * W + x + dx; if (!reg.has(j) && t[j] !== T.MOUNTAIN && !this._woody(t[j])) { open = true; break; } }
          if (open) bare++; }
        if (bare > 5) continue;
        pick = { xm, y, reg, inner, p0, p1 }; break;
      }
      if (!pick) continue;
      const { xm, y, reg, inner, p0, p1 } = pick;
      if (this.last) this.last.bluff++;
      const pocket = [p0, p1], inP = new Set(pocket), size = 4 + ((rnd() * 4) | 0);
      while (pocket.length < size) {
        let pick = -1, ps = -1;
        for (const c of pocket) { const x = c % W, yy = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) { const j = (yy + dy) * W + x + dx; if (inP.has(j) || !reg.has(j) || !inner(j)) continue;
            const sc = rnd() + (dy < 0 ? 0.35 : 0); if (sc > ps) { ps = sc; pick = j; } } }
        if (pick < 0) break; pocket.push(pick); inP.add(pick);
      }
      // it rises: the bluff a tier up, its rim rock, the clearing open, the pass cut
      // (its rim turns to rock only where it meets open ground — settle — so inside the wood the trees stand on)
      for (const i of reg) elev[i] = 1;
      for (const i of reg) { const x = i % W, yy = (i / W) | 0; let rim = false;
        for (let dy = -1; dy <= 1 && !rim; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (yy + dy) * W + x + dx; if (!reg.has(j) && t[j] !== T.MOUNTAIN && !this._woody(t[j])) { rim = true; break; } }
        if (rim) { t[i] = T.CLIFF; if (res) res[i] = 0; } }
      for (const i of pocket) { t[i] = T.GRASS; if (res) res[i] = 0; }
      t[y * W + xm] = T.RAMP; if (res) res[y * W + xm] = 0;
      // a berry bush at the back of the clearing: a find for whoever climbs
      if (pocket.length >= 6) {
        let back = -1; for (const c of pocket) if (c !== p0 && c !== p1 && c % W !== xm && (back < 0 || c < back)) back = c;
        if (back >= 0) { t[back] = T.FERTILE; if (res && CFG.RES_AMOUNT && CFG.RES_AMOUNT[T.FERTILE]) { const r2 = CFG.RES_AMOUNT[T.FERTILE]; res[back] = Math.round(r2[0] + rnd() * (r2[1] - r2[0])); } }
      }
      for (const i of reg) { const x = i % W, yy = (i / W) | 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, y2 = yy + dy; if (xx >= 0 && y2 >= 0 && xx < W && y2 < H) near[y2 * W + xx] = 1; } }
      made++;
    }
    return made;
  },
  _rim(tier, W, H) {
    for (let x = 0; x < W; x++) { tier[x] = tier[W + x]; tier[(H - 1) * W + x] = tier[(H - 2) * W + x]; }
    for (let y = 0; y < H; y++) { tier[y * W] = tier[y * W + 1]; tier[y * W + W - 1] = tier[y * W + W - 2]; }
  },
  _mtnTier(tier, mtn, W, H) {
    const N = W * H;
    for (let i = 0; i < N; i++) if (mtn[i]) tier[i] = 0;
    // flood the highest neighbouring land tier into the rock, a ring at a time
    for (let it = 0; it < 30; it++) {
      let moved = false;
      for (let i = 0; i < N; i++) {
        if (!mtn[i]) continue; const x = i % W, y = (i / W) | 0; let v = tier[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx; if (tier[j] > v) v = tier[j];
        }
        if (v !== tier[i]) { tier[i] = v; moved = true; }
      }
      if (!moved) break;
    }
  },
  // erode a mask by r tiles (mountains and the board's rim count as inside: no erosion off them)
  erode(m, W, H, r, mtn) {
    const N = W * H, out = new Uint8Array(N), src = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; const rim = x === 0 || y === 0 || x === W - 1 || y === H - 1; src[i] = !(m[i] || (mtn && mtn[i]) || rim) ? 1 : 0; }
    const d = this.dist(src, W, H);
    for (let i = 0; i < N; i++) out[i] = m[i] && d[i] > r ? 1 : 0;
    return out;
  },
  // an opening by r (thin spurs and necks go), then small parts go and small holes fill
  clean(m, W, H, mtn, water, r, minArea, holeArea) {
    const N = W * H;
    let e = this.erode(m, W, H, r, mtn);
    // dilate back by r, inside the original mask
    const src = new Uint8Array(N); for (let i = 0; i < N; i++) src[i] = e[i];
    const d = this.dist(src, W, H);
    const o = new Uint8Array(N); for (let i = 0; i < N; i++) o[i] = m[i] && d[i] <= r + 0.01 ? 1 : 0;
    // small parts (4-connected, land only)
    const lab = new Int32Array(N).fill(-1);
    for (let i0 = 0; i0 < N; i0++) {
      if (!o[i0] || lab[i0] >= 0) continue;
      const q = [i0]; lab[i0] = i0;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (o[j] && lab[j] < 0) { lab[j] = i0; q.push(j); } } }
      let land = 0; for (const c of q) if (!mtn[c]) land++;
      if (land < minArea) for (const c of q) o[c] = 0;
    }
    // small holes (land not in the mask, enclosed, not touching water)
    const hl = new Int32Array(N).fill(-1);
    for (let i0 = 0; i0 < N; i0++) {
      if (o[i0] || water[i0] || hl[i0] >= 0) continue;
      const q = [i0]; hl[i0] = i0; let wet = false, edge = false;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        if (x <= 1 || y <= 1 || x >= W - 2 || y >= H - 2) edge = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx;
          if (water[j]) { wet = true; continue; } if (!o[j] && hl[j] < 0) { hl[j] = i0; q.push(j); } } }
      if (!wet && !edge && q.length < holeArea) for (const c of q) o[c] = 1;
    }
    return o;
  },
  // the cliff band: an upper-tier land tile with any lower land or water within its 8 neighbours
  _cliffs(t, tier, W, H, water, mtn) {
    this._rim(tier, W, H);                                   // the rim follows whatever the tiers inside it became
    const fx = this._fx;                                     // the coast's rock stays rock (Tiers._coast)
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (t[i] === T.CLIFF) t[i] = T.GRASS;
      if (water[i] || mtn[i] || t[i] === T.RAMP) continue;
      if (fx && fx[i]) { t[i] = T.CLIFF; continue; }
      const k = tier[i]; if (!k) continue;
      let low = false;
      for (let dy = -1; dy <= 1 && !low; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const xx = x + dx, yy = y + dy;
        if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue;
        const j = yy * W + xx; if (mtn[j]) continue;
        if (tier[j] < k) { low = true; break; }
      }
      if (low) t[i] = T.CLIFF;
    }
  },
  // walkable components (land, not a cliff; a ramp is walkable) — 4-connected
  _comps(t, W, H, water, mtn) {
    const N = W * H, lab = new Int32Array(N).fill(-1), sizes = [];
    for (let i0 = 0; i0 < N; i0++) {
      const x0 = i0 % W, y0 = (i0 / W) | 0;
      if (lab[i0] >= 0 || water[i0] || mtn[i0] || t[i0] === T.CLIFF || !(x0 > 0 && y0 > 0 && x0 < W - 1 && y0 < H - 1)) continue;
      const id = sizes.length, q = [i0]; lab[i0] = id;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const j = yy * W + xx;
          if (lab[j] >= 0 || water[j] || mtn[j] || t[j] === T.CLIFF) continue; lab[j] = id; q.push(j); } }
      sizes.push(q.length);
    }
    return { lab, sizes };
  },
  /* A raised pocket too small to live on goes back down a tier, and the cliffs
     that held it with it; a sunken one comes up. And a cliff with no ground of
     its own tier beside it (a sliver of mask the cleaning left all edge) is no
     cliff of anything: it comes down too. True when something moved. */
  _pockets(t, tier, W, H, water, mtn) {
    const { lab, sizes } = this._comps(t, W, H, water, mtn);
    const N = W * H, set = new Map();
    for (let i = 0; i < N; i++) {
      const c = lab[i]; if (c < 0 || sizes[c] >= 9) continue;
      const x = i % W, y = (i / W) | 0, k = tier[i];
      let up = false, down = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx; if (lab[j] === c || mtn[j]) continue;
        if (tier[j] > k) up = true; else if (tier[j] < k) down = true;
      }
      if (down && k > 0) set.set(i, k - 1);
      else if (up && !water[i]) set.set(i, k + 1);
    }
    // a lowered pocket's own cliffs: those with no ground of their tier outside it
    for (const [i, v] of [...set]) {
      if (v >= tier[i]) continue;
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = (y + dy) * W + x + dx; if (t[j] !== T.CLIFF || tier[j] !== tier[i] || set.has(j)) continue;
        const jx = j % W, jy = (j / W) | 0; let keeps = false;
        for (let ey = -1; ey <= 1 && !keeps; ey++) for (let ex = -1; ex <= 1; ex++) {
          const q = (jy + ey) * W + jx + ex;
          if (q !== j && !set.has(q) && tier[q] === tier[j] && t[q] !== T.CLIFF && !water[q] && !mtn[q]) { keeps = true; break; }
        }
        if (!keeps) set.set(j, tier[j] - 1);
      }
    }
    // orphan cliffs
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.CLIFF || set.has(i)) continue;
      let own = false;
      for (let dy = -1; dy <= 1 && !own; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = (y + dy) * W + x + dx;
        if (j !== i && tier[j] === tier[i] && t[j] !== T.CLIFF && !water[j] && !mtn[j]) { own = true; break; }
      }
      if (!own && tier[i] > 0) set.set(i, tier[i] - 1);
    }
    if (!set.size) return false;
    for (const [i, v] of set) tier[i] = v;
    for (let i = 0; i < N; i++) if (t[i] === T.CLIFF) t[i] = T.GRASS;
    return true;
  },
  /* RAMPS: a cliff tile with its upper tier on one side and the tier below on the
     other, in a straight line, flanked by cliff on both sides — so a ramp is cut
     INTO a run and reads as one. One per RAMP_EVERY cliff tiles between each pair
     of regions (at least one), spread along the run, 1-3 wide; then every region
     of every land mass is joined to its land mass's seat (or largest) region.
     False when one cannot be joined: the caller re-rolls. */
  _ramps(t, tier, W, H, water, mtn, rnd, seats, depth) {
    const N = W * H;
    if ((depth | 0) > 48) return false;
    const walk = (j) => !water[j] && !mtn[j] && t[j] !== T.CLIFF;
    let { lab, sizes } = this._comps(t, W, H, water, mtn);
    const cands = [];
    const DIRS = [[0, -1, 0, 1], [0, 1, 0, -1], [-1, 0, 1, 0], [1, 0, -1, 0]];   // [upper dx,dy, lower dx,dy]
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x; if (t[i] !== T.CLIFF) continue; const k = tier[i];
      for (const [ux, uy, lx, ly] of DIRS) {
        const u = (y + uy) * W + x + ux, l = (y + ly) * W + x + lx;
        if (!walk(u) || !walk(l) || tier[u] !== k || tier[l] !== k - 1) continue;
        // the far approach tiles must be the same tiers too (a ramp leads somewhere)
        const u2 = (y + 2 * uy) * W + x + 2 * ux, l2 = (y + 2 * ly) * W + x + 2 * lx;
        if (!walk(u2) || !walk(l2) || tier[u2] !== k || tier[l2] !== k - 1) continue;
        // flanked across its axis by cliff of the same tier (or the run's end)
        const px = uy ? 1 : 0, py = ux ? 1 : 0;
        const a = (y + py) * W + x + px, b = (y - py) * W + x - px;
        if (!(t[a] === T.CLIFF || t[b] === T.CLIFF)) continue;
        cands.push({ i, x, y, k, ux, uy, up: lab[u], lo: lab[l], v: uy !== 0 });
        break;
      }
    }
    // pick per pair of regions
    const byPair = new Map();
    for (const c of cands) { const key = c.up + ',' + c.lo; if (!byPair.has(key)) byPair.set(key, []); byPair.get(key).push(c); }
    const make = (c) => {
      if (t[c.i] !== T.CLIFF) return 0;
      const [w0, w1] = this.RAMP_W, w = w0 + ((rnd() * (w1 - w0 + 1)) | 0);
      t[c.i] = T.RAMP; let n = 1;
      // widened along the run, a tile to either side in turn (the pass stays centred), onto candidates of the same lie
      const px = c.v ? 1 : 0, py = c.v ? 0 : 1, reach = [0, 0], shut = [false, false];
      for (let step = 0; n < w && step < w * 2 && !(shut[0] && shut[1]); step++) {
        const sd = step & 1, s = sd ? -1 : 1; if (shut[sd]) continue;
        const k2 = reach[sd] + 1, j = (c.y + py * s * k2) * W + c.x + px * s * k2;
        const ok = cands.find(d => d.i === j && d.ux === c.ux && d.uy === c.uy);
        if (!ok || t[j] !== T.CLIFF) { shut[sd] = true; continue; }
        t[j] = T.RAMP; reach[sd] = k2; n++;
      }
      return n;
    };
    for (const [, all] of byPair) {
      if (!all.length) continue;
      // a pass is cut in a face the camera sees (north-south) wherever one will do; east or west only if not
      const ns = all.filter(c => c.v), list = ns.length ? ns : all;
      const want = Math.max(1, Math.round(list.length / (this._re || this.RAMP_EVERY)));
      // spread: the first at random, then the farthest from those already chosen
      const chosen = [list[(rnd() * list.length) | 0]];
      while (chosen.length < want) {
        let best = null, bd = -1;
        for (const c of list) { let d = 1e9; for (const s of chosen) d = Math.min(d, Math.abs(s.x - c.x) + Math.abs(s.y - c.y)); if (d > bd) { bd = d; best = c; } }
        if (!best || bd < 7) break; chosen.push(best);
      }
      for (const c of chosen) make(c);
    }
    /* THE FLANKS (operator: "make all or some of the edges of the plateau slope"): on a world with
       no seat behind a pass, a plateau's long east or west edge is mostly a SLOPE — walked, never
       built on — its two ends left rock so a corner stays a corner. Its front, the face the camera
       sees, stays rock with passes cut in it. */
    if (this._flank) {
      const ew = new Map(); for (const c of cands) if (!c.v && t[c.i] === T.CLIFF) ew.set(c.i, c);
      const seen = new Set();
      for (const c of ew.values()) {
        if (seen.has(c.i)) continue;
        let top = c; for (;;) { const u = ew.get(top.i - W); if (!u || u.ux !== c.ux) break; top = u; }
        const run = []; for (let cur = top; cur && cur.ux === c.ux; cur = ew.get(cur.i + W)) { run.push(cur); seen.add(cur.i); }
        if (run.length < this.FLANK_MIN || rnd() >= this.FLANK) continue;
        const keep = run.length >= 6 ? 1 : 0;
        for (let k = keep; k < run.length - keep; k++) if (t[run[k].i] === T.CLIFF) t[run[k].i] = T.RAMP;
      }
    }
    /* JOINED: walk the regions through the ramps from each land mass's seat (or
       its largest region); any region still alone takes a ramp from a reached
       neighbour, until none is left or none can be — then the world re-rolls. */
    const mass = new Int32Array(N).fill(-1); let nm = 0;
    for (let i0 = 0; i0 < N; i0++) {
      if (mass[i0] >= 0 || water[i0] || mtn[i0]) continue;
      const q = [i0]; mass[i0] = nm;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const j = yy * W + xx;
          if (mass[j] >= 0 || water[j] || mtn[j]) continue; mass[j] = nm; q.push(j); } }
      nm++;
    }
    for (let round = 0; round < 240; round++) {
      ({ lab, sizes } = this._comps(t, W, H, water, mtn));
      const nC = sizes.length, reached = new Uint8Array(nC), adj = Array.from({ length: nC }, () => new Set());
      // regions are already merged through ramps (a ramp is walkable), so a region IS a joined set:
      // what is left is to reach every region of every land mass from one root per mass
      const rootOf = new Map();
      for (const s of seats) { const j = Math.floor(s.y) * W + Math.floor(s.x); if (lab[j] >= 0) rootOf.set(mass[j], lab[j]); }
      const bigByMass = new Map();
      for (let i = 0; i < N; i++) { const c = lab[i]; if (c < 0) continue; const m = mass[i]; const cur = bigByMass.get(m); if (cur == null || sizes[c] > sizes[cur]) bigByMass.set(m, c); }
      for (const [m, c] of bigByMass) if (!rootOf.has(m)) rootOf.set(m, c);
      for (const [, c] of rootOf) reached[c] = 1;
      let lonely = -1;
      for (let c = 0; c < nC; c++) if (!reached[c] && sizes[c] >= 1) { lonely = c; break; }
      if (lonely < 0) return true;
      // a ramp between the lonely region and any other region of its mass (any candidate touching it)
      const opts = cands.filter(c => t[c.i] === T.CLIFF && (lab[(c.y + c.uy) * W + c.x + c.ux] === lonely || lab[(c.y - c.uy) * W + c.x - c.ux] === lonely));
      if (!opts.length) {
        /* no straight cut: a single ramp tile wherever the lonely region meets a
           region one tier off it across one cliff tile (a reached one first) */
        let pick = -1, pr = -1;
        for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
          const i = y * W + x; if (t[i] !== T.CLIFF) continue;
          for (const [dx, dy] of [[0, 1], [1, 0]]) {
            const a = (y - dy) * W + x - dx, b = (y + dy) * W + x + dx;
            if (lab[a] < 0 || lab[b] < 0 || Math.abs(tier[a] - tier[b]) !== 1) continue;
            const other = lab[a] === lonely ? lab[b] : lab[b] === lonely ? lab[a] : -1;
            if (other < 0 || other === lonely) continue;
            const sc = (reached[other] ? 2 : 1);
            if (sc > pr) { pr = sc; pick = i; }
          }
        }
        if (pick >= 0) { t[pick] = T.RAMP; continue; }
        /* a sliver of a few tiles wedged between the rock and the board's edge: the
           mountain takes it (nobody can be stranded on ground no ramp can reach) */
        if (sizes[lonely] <= 4) {
          let hi = 0; for (let i = 0; i < N; i++) if (lab[i] === lonely) { const x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx; if (j >= 0 && j < N && tier[j] > hi) hi = tier[j]; } }
          for (let i = 0; i < N; i++) if (lab[i] === lonely) { t[i] = T.MOUNTAIN; mtn[i] = 1; tier[i] = hi; }
          for (let i = 0; i < N; i++) if (t[i] === T.CLIFF) t[i] = T.GRASS;
          this._cliffs(t, tier, W, H, water, mtn);
          return this._ramps(t, tier, W, H, water, mtn, rnd, seats, (depth | 0) + 1);
        }
        /* none even so: the region joins its neighbours instead — down a tier
           when there is lower ground beside it, up a tier when there is only
           higher (a beach pocket below a plateau becomes part of it) — and its
           cliffs are worked out again */
        let k0 = -1; for (let i = 0; i < N; i++) if (lab[i] === lonely) { k0 = tier[i]; break; }
        let lower = false;
        for (let i = 0; i < N && !lower; i++) {
          if (lab[i] !== lonely) continue; const x = i % W, y = (i / W) | 0;
          for (let dy = -2; dy <= 2 && !lower; dy++) for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx, yy = y + dy; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue;
            const j = yy * W + xx; if (!water[j] && !mtn[j] && tier[j] < k0) { lower = true; break; }
          }
        }
        if (k0 < 0 || (lower && k0 === 0)) return false;
        for (let i = 0; i < N; i++) if (lab[i] === lonely) tier[i] = lower ? k0 - 1 : k0 + 1;
        for (let i = 0; i < N; i++) if (t[i] === T.CLIFF) t[i] = T.GRASS;
        this._cliffs(t, tier, W, H, water, mtn);
        return this._ramps(t, tier, W, H, water, mtn, rnd, seats, (depth | 0) + 1);
      }
      make(opts[(rnd() * opts.length) | 0]);
    }
    return false;
  },

  /* ---- after the generator's later passes (MapGen.generate, before the
     reachability clamp): a resource painted on a ramp's approach would block
     it, so its approaches are cleared; and after the clamp, any land left at a
     tier boundary that is neither cliff nor ramp (a lane carved through, or a
     painter that wrote grass) becomes a ramp — walkable, so no route it made
     is taken away. */
  /* HOW BARREN THE HIGH GROUND IS (one answer for the painter, js/terrain.js F.tb, and the woods
     and bushes, Tiers.thin): BARREN_BASE over a whole tier, rising to 1 at its edge over
     BARREN_FADE tiles (the lip is the barest), a little more a tier higher; 0 on the low ground.
     Distance to the nearest lower tile (not the rock: a mountain is not a drop) by a two-pass
     chamfer. A pure function of the levels and the terrain. */
  barrenField(e, terr, W, H) {
    const N = W * H, tb = new Float32Array(N); let top = 0;
    for (let i = 0; i < N; i++) if (e[i] > top) top = e[i];
    const d = new Float32Array(N), R2 = Math.SQRT2;
    for (let k = 1; k <= top; k++) {
      for (let i = 0; i < N; i++) d[i] = e[i] < k && terr[i] !== T.MOUNTAIN ? 0 : 1e9;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = d[i]; if (!v) continue;
        if (x > 0) v = Math.min(v, d[i - 1] + 1); if (y > 0) { v = Math.min(v, d[i - W] + 1); if (x > 0) v = Math.min(v, d[i - W - 1] + R2); if (x < W - 1) v = Math.min(v, d[i - W + 1] + R2); } d[i] = v; }
      for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = d[i]; if (!v) continue;
        if (x < W - 1) v = Math.min(v, d[i + 1] + 1); if (y < H - 1) { v = Math.min(v, d[i + W] + 1); if (x < W - 1) v = Math.min(v, d[i + W + 1] + R2); if (x > 0) v = Math.min(v, d[i + W - 1] + R2); } d[i] = v; }
      for (let i = 0; i < N; i++) {
        if (e[i] !== k || terr[i] === T.WATER || terr[i] === T.MOAT) continue;
        const f = Math.max(0, Math.min(1, 1 - (d[i] - 1) / Math.max(1, TIER.BARREN_FADE)));
        tb[i] = Math.min(1, (TIER.BARREN_BASE + (1 - TIER.BARREN_BASE) * f * f * (3 - 2 * f)) * (1 + 0.15 * (k - 1)));
      }
    }
    return tb;
  },
  /* LESS GROWS UP THERE (operator: "less vegetation"): before the clamp and the seats' floors
     (js/map.js), a wood or a bush on the high ground is cleared with a chance THIN times how
     barren its ground is — most at the lip, few deep inside — never near a seat (its clearing
     keeps its start), never the map's scarce good, and never more than two in five of a kind on
     the board. Its own side stream. */
  thin(t, elev, W, H, o, res) {
    if (!elev || !TIER.BARREN || !(this.THIN > 0)) return 0;
    const tb = this.barrenField(elev, t, W, H), rnd = mulberry32(hashSeed(String(o.seed) + '::thin'));
    const seats = [o.player, o.ai].filter(Boolean), R = this.SEAT_R + 3, kinds = [T.FOREST, T.FERTILE].filter(k => k !== o.scarce);
    const cap = new Map(); for (const k of kinds) { let n = 0; for (let i = 0; i < W * H; i++) if (t[i] === k) n++; cap.set(k, Math.floor(n * 0.4)); }
    let cut = 0;
    for (let i = 0; i < W * H; i++) {
      const v = t[i]; if (!tb[i] || !cap.has(v)) continue;
      const roll = rnd(); if (roll >= this.THIN * tb[i] || cap.get(v) <= 0) continue;
      const x = i % W, y = (i / W) | 0; if (seats.some(q => Math.hypot(x + 0.5 - (q.x + 1), y + 0.5 - (q.y + 1)) < R)) continue;
      t[i] = T.GRASS; if (res) res[i] = 0; cap.set(v, cap.get(v) - 1); cut++;
    }
    return cut;
  },
  // ground nobody walks that hides a step: the wood (a step under its crowns is never drawn)
  _woody(v) { return v === T.FOREST; },
  /* SPENT AT THE EDGE: a tree felled, a deposit dug or a bush picked on the upper side of a step
     hidden in the wood leaves the rock it stood on, never ground a hand could walk down. */
  spent(i, to) {
    if (typeof S === 'undefined' || !S.map || !S.map.tiered || !S.map.elev) return to;
    const e = S.map.elev, W = CFG.W, H = CFG.H, t = S.map.terrain;
    const ev = typeof e === 'string' ? j => e.charCodeAt(j) - 48 : j => e[j] | 0;
    const k = ev(i); if (!k) return to;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = yy * W + xx, w = t[j]; if (w === T.MOUNTAIN || w === T.WATER || w === T.MOAT) continue;
      if (ev(j) < k) { this._stale = true; return T.CLIFF; }
    }
    return to;
  },
  clearApproaches(t, elev, W, H) {
    const BLK = v => v === T.FOREST || v === T.HILLS || v === T.FERTILE;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.RAMP) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (let s = 1; s <= 2; s++) {
          const xx = x + dx * s, yy = y + dy * s; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) break;
          const j = yy * W + xx; if (t[j] === T.CLIFF || t[j] === T.RAMP) break;
          if (BLK(t[j])) t[j] = T.GRASS;
        }
      }
    }
  },
  settle(t, elev, W, H, carvedM) {
    // a lane the clamp cut through a mountain's foot takes the lowest level of the land beside it
    if (carvedM) {
      const N = W * H, done = new Uint8Array(N);
      for (let pass = 0; pass < 60; pass++) {
        let moved = false;
        for (let i = 0; i < N; i++) {
          if (!carvedM[i] || done[i]) continue; const x = i % W, y = (i / W) | 0; let lo = 99;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const j = yy * W + xx, v = t[j];
            if (v === T.WATER || v === T.MOAT) { lo = 0; continue; }          // a lane along the water is at the water's level
            if (v === T.MOUNTAIN || (carvedM[j] && !done[j])) continue;
            if (elev[j] < lo) lo = elev[j];
          }
          if (lo < 99) { elev[i] = lo; done[i] = 1; moved = true; }
        }
        if (!moved) break;
      }
      for (let i = 0; i < N; i++) if (carvedM[i] && !done[i]) elev[i] = 0;
    }
    // a ramp that joins no lower ground (a lane carved through a cliff coast) is a beach again
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.RAMP) continue;
      let low = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + dy * W + dx, w = t[j]; if (w !== T.WATER && w !== T.MOAT && w !== T.MOUNTAIN && elev[j] < elev[i]) low = true; }
      if (!low) t[i] = T.GRASS;
    }
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, v = t[i];
      if (v === T.WATER || v === T.MOUNTAIN || v === T.CLIFF || v === T.RAMP || v === T.MOAT) continue;
      const k = elev[i]; if (!k) continue;
      let low = false, open = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const j = (y + dy) * W + x + dx, w = t[j];
        if (w === T.MOUNTAIN) continue;
        if (elev[j] < k) { low = true; if (!this._woody(w)) open = true; }
      }
      // a wooded edge over wood stays wood: the trees hide the step, and nobody walks through either
      if (low && this._woody(v) && !open) continue;
      if (low) t[i] = Path.blocksLand(v) ? T.CLIFF : T.RAMP;
    }
  },
  /* THE LAND THAT STAYS FLAT: of every tile a unit could stand on or a work be
     raised on (the board's land, less water and rock), how much is a cliff, a
     ramp, and how much is flat — per tier. The gate's number. */
  stats(t, elev, W, H) {
    let land = 0, cliff = 0, ramp = 0, face = 0, brow = 0, coast = 0; const per = [0, 0, 0, 0];
    const lowLand = v => v !== T.WATER && v !== T.MOAT && v !== T.MOUNTAIN && v !== T.CLIFF && v !== T.RAMP;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, v = t[i]; if (v === T.WATER || v === T.MOUNTAIN || v === T.MOAT) continue;
      land++;
      if (v === T.CLIFF) { cliff++;
        const s = t[i + W]; if (s === T.WATER || s === T.MOAT) coast++; else if (lowLand(s) && elev && elev[i + W] < elev[i]) face++; }
      else if (v === T.RAMP) ramp++; else per[elev ? elev[i] : 0]++;
      // a BROW: open ground with higher ground (not rock) directly south of it — a drop the camera cannot see
      if (elev && lowLand(v) && t[i + W] !== T.MOUNTAIN && t[i + W] !== T.WATER && elev[i + W] > elev[i]) brow++;
    }
    return { land, cliff, ramp, face, brow, coast, flat: land - cliff - ramp, flatPct: land ? (land - cliff - ramp) / land : 1, per };
  },

  /* ---- the save: a digit a tile ('0'-'3'). The typed array carries its own
     toJSON (Tiers.wrap), so G.saveJSON stays a plain JSON.stringify(S) — a
     replacer would be asked of every value in a multi-megabyte state. A copy that
     lost it still loads: decode reads the {"0":…} object a bare typed array makes. */
  wrap(e) { if (e && !e.toJSON) Object.defineProperty(e, 'toJSON', { value() { return Tiers.encode(this); } }); return e; },
  encode(e) { if (!e) return null; let s = ''; for (let i = 0; i < e.length; i++) s += e[i]; return s; },
  decode(s, N) {
    const e = new Uint8Array(N);
    if (typeof s === 'string') for (let i = 0; i < N && i < s.length; i++) e[i] = s.charCodeAt(i) - 48;
    else if (s && typeof s === 'object') for (let i = 0; i < N; i++) e[i] = +s[i] || 0;
    return e;
  },
  at(x, y) { return S && S.map && S.map.elev && MapGen.inB(x, y) ? S.map.elev[y * CFG.W + x] : 0; },
  /* ===================================================================== THE PICTURE
     Tiers.paint(g, x, y) — from R.drawTile, after the tile's own ground: what the
     tiers put on THIS tile's 32x32 box, and nothing outside it (the bake's box rule,
     so a repaint is the rebake). Every line is a function of world pixels: the tier
     edge is the iso-line of a smoothed tile indicator, wandered by a noise texture,
     so a run of cliff tiles is one curve and never the tile grid. */
  ROCK: ['#16100a', '#241c16', '#2f2826', '#3f3635', '#4a413f', '#564a48', '#60524f', '#695a56', '#7f6e65', '#8e7c6b', '#a2927d', '#b9a185'],
  GRASS: ['#284820', '#305625', '#39652a', '#43732e', '#4e8133'],
  EARTH: ['#4d3b28', '#614b33', '#775e40', '#8b704d', '#9f845c', '#b39a70', '#c8b088'],   // the worn track's own dust (js/roads.js)
  FOAM: '#d4e2dc',
  _px: null,
  _rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; },
  _init() {
    if (this._px) return;
    const rgb = a => a.map(h => this._rgb(h));
    this._px = { rock: rgb(this.ROCK), grass: rgb(this.GRASS), earth: rgb(this.EARTH), foam: this._rgb(this.FOAM) };
    // the face's drawn rock (js/tiers-rock.js, the PixelLab strip): its pixels, ready to copy
    this._tex = null;
    try {
      if (typeof TIER_ROCK !== 'undefined' && TIER_ROCK.px && typeof atob === 'function') {
        const R = TIER_ROCK, bin = atob(R.px), t = new Uint8Array(R.w * R.h * 3);
        for (let i = 0; i < R.w * R.h; i++) { const c = R.pal[bin.charCodeAt(i)]; t[i * 3] = c >> 16; t[i * 3 + 1] = (c >> 8) & 255; t[i * 3 + 2] = c & 255; }
        this._tex = { w: R.w, h: R.h, t };
      }
    } catch (e) { this._tex = null; }
    // a smooth 256x256 tiling noise (two octaves of value noise on a 16px and an 8px lattice)
    const N = 256, nz = new Float32Array(N * N), lat = (x, y, s) => { let k = Math.imul((x & 255) * 374761393 + (y & 255) * 668265263 + s * 1442695041, 1) ^ 0x5bd1e995; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, P, s) => { const gx = x / P, gy = y / P, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), m = N / P;
      const a = lat(x0 % m, y0 % m, s), b = lat((x0 + 1) % m, y0 % m, s), c = lat(x0 % m, (y0 + 1) % m, s), d = lat((x0 + 1) % m, (y0 + 1) % m, s);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) nz[y * N + x] = vn(x, y, 16, 1) * 0.7 + vn(x, y, 8, 2) * 0.3;
    this._nz = nz;
    this._img = null; this._scr = null;
  },
  _h(x, y) { let h = Math.imul(x * 374761393 + y * 668265263, 1) ^ 0x2c1b3c6d; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  /* the per-world read. THE PICTURE'S LEVELS (pe): land stands a level over its tier;
     water sits at the land's level (a beach: no drop) except beside a cliff, where it is
     a level under it (a sea cliff). A mountain takes the highest tier beside it
     (Tiers._mtnTier), so its edge never draws a face. Which tiles are near an edge at all,
     which levels they touch, each ramp's way up and its run, and which tiles a brow hangs
     over. Kept per world and per terrain array; a step a felled tree turned to rock asks
     again (Tiers.spent). */
  _prep() {
    const m = S.map, W = CFG.W, H = CFG.H;
    if (this._prepFor === m && this._prepW === W && this._prepT === m.terrain && !this._stale) return this._pp;
    const e = m.elev, t = m.terrain, N = W * H, need = new Uint8Array(N), pe = new Uint8Array(N);
    const cliffN = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (t[i] !== T.CLIFF) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) cliffN[yy * W + xx] = 1; } }
    for (let i = 0; i < N; i++) { const v = t[i]; pe[i] = v === T.WATER || v === T.MOAT ? (cliffN[i] ? 0 : 1) : e[i] + 1; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let lo = 9, hi = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy)), v = pe[yy * W + xx];
        if (v < lo) lo = v; if (v > hi) hi = v;
      }
      if (lo !== hi || hi > 1) need[y * W + x] = (lo << 4) | hi;     // levels lo..hi pass by here (lo === hi: a tier's open ground)
    }
    // each ramp: which way is up (1 north, 2 south, 3 west, 4 east), and the run it is part of
    const rdir = new Uint8Array(N), rA = new Int16Array(N), rB = new Int16Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.RAMP) continue;
      const k = e[i]; let best = 0, bs = -1;
      [[0, -1, 1], [0, 1, 2], [-1, 0, 3], [1, 0, 4]].forEach(([dx, dy, d]) => {
        const u = i + dy * W + dx, l = i - dy * W - dx;
        let sc = (e[u] === k && t[u] !== T.CLIFF && t[u] !== T.RAMP ? 2 : e[u] === k ? 1 : 0) + (e[l] < k ? 2 : 0);
        if (sc > bs) { bs = sc; best = d; }
      });
      rdir[i] = best || 1;
    }
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, d = rdir[i]; if (!d) continue;
      const v = d <= 2, step = v ? 1 : W;
      let a = 0, b = 0;
      while (rdir[i - (a + 1) * step] === d) a++;
      while (rdir[i + (b + 1) * step] === d) b++;
      rA[i] = (v ? x : y) - a; rB[i] = (v ? x : y) + b;
    }
    // the picture only ever lies within a tile of a cliff or a ramp
    const busy = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const v = t[i]; if (v !== T.CLIFF && v !== T.RAMP) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) busy[yy * W + xx] = 1; } }
    const rampNear = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (!rdir[i]) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) rampNear[yy * W + xx] = 1; } }
    /* THE BROW: a tile of open ground with a cliff of higher ground directly south of it —
       the high ground hangs over its southern half (BROW_H), and a man standing there is
       down below it (Tiers.unitClip) */
    const brow = new Uint8Array(N);
    for (let y = 1; y < H - 2; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, s = i + W, v = t[i];
      if (t[s] !== T.CLIFF || pe[s] <= pe[i] || v === T.WATER || v === T.MOAT || v === T.MOUNTAIN || v === T.CLIFF || v === T.RAMP) continue;
      if (this._woody(v)) continue;
      brow[i] = 1;
    }
    this._prepFor = m; this._prepW = W; this._prepT = m.terrain; this._stale = false; this._pe = pe;
    this._bits = [null, null, null, null, null, null]; this._done = [null, null, null, null, null, null];
    this._tile = new Map(); this._brinks = new Map(); this._ver = (this._ver || 0) + 1;
    // a mountain's tone (the tier wash under whatever its rock leaves bare): the ground's levels spread into the
    // range, smooth, so no tile of it carries the massif's top tier beside lower ground
    const mt = new Float32Array(N), isM = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const v = t[i]; if (v === T.MOUNTAIN) { isM[i] = 1; mt[i] = e[i]; } else mt[i] = v === T.WATER || v === T.MOAT ? -1 : e[i]; }
    for (let it = 0; it < 24; it++) for (let i = 0; i < N; i++) {
      if (!isM[i]) continue; const x = i % W, y = (i / W) | 0; let s = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const v = mt[yy * W + xx]; if (v >= 0) { s += v; n++; } }
      if (n) mt[i] = s / n;
    }
    return (this._pp = { need, pe, rdir, rA, rB, busy, rampNear, brow, mt });
  },
  /* "level >= k" at a world pixel, as a bit: each 32x32 block of the world is worked out
     once (the first time a tile near it is painted) and kept for the world, so the many
     tiles that look at the same ground never ask _f twice */
  _in(wx, wy, k) {
    const W = CFG.W, H = CFG.H, PW = W * 32;
    if (wx < 0) wx = 0; else if (wx >= PW) wx = PW - 1;
    if (wy < 0) wy = 0; else if (wy >= H * 32) wy = H * 32 - 1;
    let bits = this._bits[k];
    if (!bits) { bits = this._bits[k] = new Uint8Array((PW * H * 32) >> 3); this._done[k] = new Uint8Array(W * H); }
    const b = (wy >> 5) * W + (wx >> 5);
    if (!this._done[k][b]) this._fill(wx >> 5, wy >> 5, k);
    const q = wy * PW + wx;
    return (bits[q >> 3] >> (q & 7)) & 1;
  },
  _fill(bx, by, k) {
    const W = CFG.W, H = CFG.H, PW = W * 32;
    if (bx < 0 || by < 0 || bx >= W || by >= H) return;
    if (!this._bits[k]) { this._bits[k] = new Uint8Array((PW * H * 32) >> 3); this._done[k] = new Uint8Array(W * H); }
    if (this._done[k][by * W + bx]) return;
    this._done[k][by * W + bx] = 1;
    const bits = this._bits[k], x0 = bx << 5, y0 = by << 5, e = this._pe;
    // a block whose 3x3 of tiles all stand at or above k (or all below) is whole: no pixel to ask
    let up = 0, dn = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.min(W - 1, Math.max(0, bx + dx)), yy = Math.min(H - 1, Math.max(0, by + dy)); if (e[yy * W + xx] >= k) up++; else dn++; }
    if (!up) return;
    if (!dn) { for (let y = 0; y < 32; y++) { const q0 = (y0 + y) * PW + x0; bits.fill(255, q0 >> 3, (q0 + 32) >> 3); } return; }
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (this._f(x0 + x, y0 + y, k) > 0) { const q = (y0 + y) * PW + x0 + x; bits[q >> 3] |= 1 << (q & 7); }
  },
  // the smoothed indicator of "level ≥ k" at a world pixel, wandered; > 0 is inside
  _f(wx, wy, k) {
    const W = CFG.W, H = CFG.H, e = this._pe;
    const u = wx / 32 - 0.5, v = wy / 32 - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const xa = x0 < 0 ? 0 : x0 >= W ? W - 1 : x0, xb = x0 + 1 >= W ? W - 1 : x0 + 1 < 0 ? 0 : x0 + 1;
    const ya = y0 < 0 ? 0 : y0 >= H ? H - 1 : y0, yb = y0 + 1 >= H ? H - 1 : y0 + 1 < 0 ? 0 : y0 + 1;
    const a = e[ya * W + xa] >= k ? 1 : 0, b = e[ya * W + xb] >= k ? 1 : 0, c = e[yb * W + xa] >= k ? 1 : 0, d = e[yb * W + xb] >= k ? 1 : 0;
    const val = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    if (val === 0 || val === 1) return val - 0.5;
    const n = this._nz[((wy & 255) << 8) | (wx & 255)] * 0.45 + this._nz[(((wy >> 2) + 101 & 255) << 8) | ((wx >> 2) + 37 & 255)] * 0.55;
    return val - 0.5 + (n - 0.5) * TIER.WANDER * 0.19;
  },
  _terrAt(wx, wy) { const x = Math.floor(wx / 32), y = Math.floor(wy / 32); return MapGen.inB(x, y) ? (S.map.seenTerrain || S.map.terrain)[y * CFG.W + x] : -1; },
  // a face's height at a world column: it wanders, so the lip is never the foot's twin
  _fh(wx) { return Math.round(TIER.FACE_H + (this._nz[(41 << 8) | ((wx >> 1) & 255)] - 0.5) * 2 * TIER.FACE_VAR); },
  // a brow's height at a world column (how far the high ground hangs over the ground north of it)
  _bh(wx) { return Math.round(TIER.BROW_H + (this._nz[(63 << 8) | ((wx >> 1) & 255)] - 0.5) * 2 * TIER.BROW_VAR); },
  /* the tile on one side of a drop at a world pixel: the pixel's own tile when it stands on
     that side of level k (up: at or above it), else the next tile against the drop's way
     (the tier line wanders a little either side of the tile edge) — its index, or -1 */
  _side(wx, wy, k, up, sx, sy) {
    const W = CFG.W, H = CFG.H, pe = this._pe;
    let x = wx >> 5, y = wy >> 5;
    for (let n = 0; n < 2; n++) {
      if (x < 0 || y < 0 || x >= W || y >= H) return -1;
      const i = y * W + x; if ((pe[i] >= k) === up) return i;
      if (up) { x -= sx; y -= sy; } else { x += sx; y += sy; }
    }
    return -1;
  },
  /* the face's own stone at depth dt below its lip (of a face fh tall), dF above its foot:
     bedded rock in blocks, each block lit along its top and shadowed along its seam, darker
     to the foot (index into ROCK) */
  _stone(wx, dt, dF, fh, bay) {
    const SP = Math.max(3, TIER.STRATA | 0), wave = Math.round((this._nz[(97 << 8) | ((wx >> 2) & 255)] - 0.5) * 7);
    const yy = dt + wave + 64, band = (yy / SP) | 0, rb = yy - band * SP;
    const bw = Math.max(5, Math.round(TIER.BLOCK * (0.5 + this._h(band, 31)))), off = (this._h(band, 37) * bw) | 0;
    const jit = Math.round((this._h(band * 7 + rb, 3) - 0.5) * 2.2);
    const bx = Math.floor((wx + off + jit) / bw), cx = wx + off + jit - bx * bw, hb = this._h(bx, band);
    const merge = this._h(bx * 3 + 1, band + 1) < 0.35;
    let ix = 5 + ((hb * 3.6) | 0) + (dt < fh * 0.3 ? 1 : 0) - (dt > fh * 0.75 ? 1 : 0);
    if (rb === 0) ix += 2;
    else if (rb === SP - 1 && !merge) ix -= 3;
    if (cx === 0 && hb > 0.22) ix = rb === 0 ? 4 : 2;
    else if (cx === 1 && rb !== SP - 1) ix += 1;
    if (hb < TIER.CRACKS && cx > 1 && Math.abs(cx - 2 - (rb >> 1)) < 1) ix = 2;
    if (dF <= 3) ix = Math.min(ix, dF + (dF === 3 ? 2 : 0));
    if (bay > 0.9) ix -= 1;
    return ix < 0 ? 0 : ix > 11 ? 11 : ix;
  },
  // a pebble of the scatter (scree, a brow's broken ground) at a world pixel: an index into ROCK, or -1
  _pebble(wx, wy, dens, salt) {
    const gx = Math.floor((wx + 64) / 4), gy = Math.floor((wy + 64) / 3), hh = this._h(gx * 7 + 3 + salt, gy * 5 + 1);
    if (hh >= dens) return -1;
    const sx = (wx + 64) - gx * 4, sy = (wy + 64) - gy * 3, big = hh < dens * 0.45;
    const inS = sy === 0 ? (sx >= 1 && sx <= 2) : sy === 1 ? (big ? sx <= 3 : sx >= 1 && sx <= 2) : (sx >= 1 && sx <= (big ? 3 : 2));
    if (!inS) return -1;
    return sy === 0 ? 9 + ((hh * 13 | 0) % 2) : sy === 1 ? (sx === 3 ? 5 : 7) : 3;
  },
  // a ramp's tone at each corner of its tile: the mean level of the ground (and the rock's spread tone) round
  // that corner, the passes themselves left out; a corner with nothing but pass round it sits half way down
  _rampCorners(tx, ty, terr) {
    const W = CFG.W, e = S.map.elev, mt = this._pp && this._pp.mt, cv = [], mid = Math.max(0, e[ty * W + tx] - 0.5);
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      let s = 0, n = 0;
      for (const [ax, ay] of [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]]) {
        const xx = tx + ax, yy = ty + ay; if (!MapGen.inB(xx, yy)) continue;
        const j = yy * W + xx, v = terr[j];
        if (v < 0 || v === T.RAMP || v === T.WATER || v === T.MOAT) continue;
        if (v === T.MOUNTAIN) { if (mt) { s += mt[j]; n++; } continue; }
        s += e[j]; n++;
      }
      cv.push(n ? s / n : mid);
    }
    return cv;
  },
  _mtnCorners(tx, ty, terr, land) {
    const W = CFG.W, e = S.map.elev, mt = this._pp && this._pp.mt, cv = [];
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      let s = 0, n = 0;
      for (const [ax, ay] of [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]]) {
        const xx = tx + ax, yy = ty + ay; if (!MapGen.inB(xx, yy)) continue;
        const j = yy * W + xx, v = terr[j];
        if (land(v)) { s += e[j]; n++; } else if (v === T.MOUNTAIN && mt) { s += mt[j]; n++; }
      }
      cv.push(n ? s / n : -1);
    }
    const known = cv.filter(v => v >= 0);
    const fb = known.length ? known.reduce((a, b) => a + b, 0) / known.length : e[ty * W + tx];
    for (let q = 0; q < 4; q++) if (cv[q] < 0) cv[q] = fb;
    return cv;
  },
  _mtnTone(g, tx, ty, terr, land, layer) {
    const TL = 32, cv = this._mtnCorners(tx, ty, terr, land);
    if (cv.every(v => v <= 0)) return;
    const x0 = tx * TL, y0 = ty * TL;
    if (cv.every(v => v === cv[0])) {
      g.fillStyle = 'rgba(255,248,214,' + (TIER.TINT * cv[0]).toFixed(3) + ')';
      if (layer) { g.save(); g.globalCompositeOperation = 'destination-over'; g.fillRect(x0, y0, TL, TL); g.restore(); }
      else g.fillRect(x0, y0, TL, TL);
      return;
    }
    if (!this._mtc) { this._mtc = document.createElement('canvas'); this._mtc.width = this._mtc.height = TL; this._mtg = this._mtc.getContext('2d'); this._mti = this._mtg.createImageData(TL, TL); }
    const D = this._mti.data;
    for (let y = 0; y < TL; y++) for (let x = 0; x < TL; x++) {
      const u = (x + 0.5) / TL, v = (y + 0.5) / TL, k = (cv[0] * (1 - u) + cv[1] * u) * (1 - v) + (cv[2] * (1 - u) + cv[3] * u) * v, o = (y * TL + x) * 4;
      D[o] = 255; D[o + 1] = 248; D[o + 2] = 214; D[o + 3] = Math.max(0, Math.min(255, Math.round(TIER.TINT * k * 255)));
    }
    this._mtg.putImageData(this._mti, 0, 0);
    g.save(); if (layer) g.globalCompositeOperation = 'destination-over'; g.drawImage(this._mtc, x0, y0); g.restore();
  },
  paint(g, tx, ty) {
    if (!S || !S.map || !S.map.tiered || !S.map.elev) return;
    if (!MapGen.onBoard(tx, ty)) return;
    this._init();
    const pp = this._prep(), W = CFG.W, ti = ty * W + tx, code = pp.need[ti];
    if (!code) return;
    const lo = code >> 4, hi = code & 15, TL = 32, x0 = tx * TL, y0 = ty * TL;
    const terr = S.map.seenTerrain || S.map.terrain;
    const isMtn = v => v === T.MOUNTAIN, isWet = v => v === T.WATER || v === T.MOAT, land = v => v >= 0 && !isWet(v) && !isMtn(v);
    /* THE TONE LIES ON THE GROUND, NEVER ON WHAT STANDS ON IT: over the V4/V5 ground the cache
       is a layer of things (bushes, stones, the decals) over transparency, so the wash goes in
       UNDER them (destination-over) — a berry bush on a plateau keeps its own colours, and no
       tile's edge shows in a stand of them. The classic cache is opaque ground: there it is laid
       over, as ever. */
    const layer = typeof TerrainX !== 'undefined' && !!TerrainX._painted;
    if (lo === hi || !pp.busy[ti]) {            // a tier's open ground: only its tone
      const k = S.map.elev[ti];
      // a mountain tile takes the tone of the ground it meets, not its massif's: the range wears the highest
      // tier that touches it anywhere, and where the kit leaves its foot bare a tier-2 wash beside tier-1 ground
      // is a pale square (each corner the mean of the land round it, blended across the tile)
      if (isMtn(terr[ti]) && TIER.TINT > 0) { this._mtnTone(g, tx, ty, terr, land, layer); return; }
      if (k && TIER.TINT > 0 && terr[ti] >= 0 && !isWet(terr[ti])) {
        g.fillStyle = 'rgba(255,248,214,' + (TIER.TINT * k).toFixed(3) + ')';
        if (layer) { g.save(); g.globalCompositeOperation = 'destination-over'; g.fillRect(x0, y0, TL, TL); g.restore(); }
        else g.fillRect(x0, y0, TL, TL);
      }
      return;
    }
    if (!this._img) { this._scr = document.createElement('canvas'); this._scr.width = this._scr.height = TL; this._sg = this._scr.getContext('2d'); this._img = this._sg.createImageData(TL, TL); }
    /* A BUSY TILE IS PAINTED ONCE: its picture is a pure function of the levels (fixed for the
       world), the dials, and what each tile of its 3x3 is (no pass reaches further than a
       tile), so it is kept and blitted again until one of those moves */
    let sig = (this._roadTrack() ? 1 : 0) + (layer ? 2 : 0), dk = 0;
    for (const kk in TIER) { const v = TIER[kk]; if (typeof v === 'number') dk = (Math.imul(dk, 31) + Math.round(v * 1000)) | 0; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = tx + dx, yy = ty + dy, v = MapGen.inB(xx, yy) ? terr[yy * W + xx] : -1;
      sig = Math.imul(sig, 7) + (v === T.MOUNTAIN ? 1 : isWet(v) ? 2 : v === T.CLIFF ? 3 : v === T.RAMP ? 4 : this._woody(v) ? 5 : 0) | 0;
    }
    const C = this._tile || (this._tile = new Map()), hit = C.get(ti);
    if (hit && hit.s === sig && hit.v === this._ver && hit.k === dk) { this._blit(g, x0, y0, hit.u, hit.d); return; }
    const D = this._img.data; D.fill(0);
    const TM = this._tm || (this._tm = new Uint8Array(TL * TL)); TM.fill(0);   // pixels that are only the tier's tone
    const FHX = (TIER.FACE_H + TIER.FACE_VAR) | 0, BHX = (TIER.BROW_H + TIER.BROW_VAR) | 0, RW = TIER.RIM_W | 0, CW = TIER.CREST_W | 0;
    const UP = Math.max(RW + CW + 3, TIER.BROW_IN + 2, Math.max(TIER.SCREE_W, TIER.SHELF_W + 3, 4) + 2);
    const RM = TIER.RIM_STONES > 0 ? TIER.RIM_SPAN | 0 : 0, DN = Math.max(FHX + RM, BHX + 4) + 3, DU = Math.max(TIER.SCREE_W, TIER.SHELF_W + 3, 4) + 1;
    const P = this._px, IN = (x, y, k) => this._in(x, y, k), pe = pp.pe;
    let any = false;
    // this tile's columns, from UP above its box to DN below it, read out of the world's bits
    const L = TL + UP + DN, ins = [], PW = W * 32, PH = CFG.H * 32;
    for (let k = lo + 1; k <= hi; k++) {
      for (let by = (y0 - UP) >> 5; by <= (y0 + TL + DN) >> 5; by++) this._fill(tx, by, k);
      const a = ins[k] = new Uint8Array(L * TL), bits = this._bits[k];
      for (let cx = 0; cx < TL; cx++) { const wx = x0 + cx;
        for (let r = 0; r < L; r++) { let wy = y0 - UP + r; if (wy < 0) wy = 0; else if (wy >= PH) wy = PH - 1; const q = wy * PW + wx; a[cx * L + r] = (bits[q >> 3] >> (q & 7)) & 1; } }
    }
    const put = (q, c, al) => { const o = q * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = al == null ? 255 : al; TM[q] = 0; };
    const dark = (q, al) => { const o = q * 4; TM[q] = 0; if (D[o + 3] === 255) { D[o] = (D[o] * (1 - al)) | 0; D[o + 1] = (D[o + 1] * (1 - al)) | 0; D[o + 2] = (D[o + 2] * (1 - al)) | 0; return; } D[o] = 8; D[o + 1] = 12; D[o + 2] = 6; D[o + 3] = Math.max(D[o + 3], (al * 255) | 0); };
    const tint = (q, lv) => { if (lv <= 1 || TIER.TINT <= 0) return; const o = q * 4; D[o] = 255; D[o + 1] = 248; D[o + 2] = 214; D[o + 3] = Math.min(255, Math.round(TIER.TINT * 255 * (lv - 1))); TM[q] = 1; };
    const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const rampTile = (wx, wy) => { const x = wx >> 5, y = wy >> 5; return x >= 0 && y >= 0 && x < W && y < CFG.H && pp.rdir[y * W + x] ? y * W + x : -1; };
    // A DROP IS DRAWN WHERE IT IS ROCK: never between two woods (the trees hide the step), into the
    // water only from a cliff, never against a mountain or a pass
    const tOf = i => i < 0 ? -1 : terr[i];
    const dropOK = (iu, il) => {
      const tu = tOf(iu), tl = tOf(il);
      if (tu < 0 || tl < 0 || isMtn(tu) || isMtn(tl) || tu === T.RAMP || tl === T.RAMP) return false;
      if (isWet(tl)) return tu === T.CLIFF;
      return !(this._woody(tu) && this._woody(tl));
    };
    // a sea cliff sinks into the beach at the end of its run
    const seaTaper = (iu, wx) => {
      if (iu < 0) return 1; const x = iu % W, y = (iu / W) | 0; let d = 99;
      for (const sx of [-1, 1]) { const xx = x + sx; if (xx < 0 || xx >= W) continue; const v = terr[y * W + xx];
        if (v === T.CLIFF || isWet(v) || isMtn(v)) continue;
        const e2 = sx < 0 ? wx - x * 32 : (x + 1) * 32 - 1 - wx; if (e2 < d) d = e2; }
      return d >= TIER.SEA_TAPER ? 1 : Math.pow(Math.max(0, d) / TIER.SEA_TAPER, 0.75);
    };
    const here = terr[ti], mcv = isMtn(here) ? this._mtnCorners(tx, ty, terr, land) : null;
    for (let cy = 0; cy < TL; cy++) for (let cx = 0; cx < TL; cx++) {
      const wx = x0 + cx, wy = y0 + cy, q = cy * TL + cx, r = cy + UP, col = cx * L;
      const bay = BY[((wy & 3) << 2) | (wx & 3)] / 16;
      // a ramp owns its tile: nothing else of the tiers is drawn on it
      if (pp.rdir[ti]) { if (!q) this._rcv = this._rampCorners(tx, ty, terr); this._rampPx(D, q, pp, ti, cx, cy, wx, wy, bay, P); continue; }
      // the pixel's own surface: the highest level it is inside
      let kp = lo;
      for (let k = hi; k > lo; k--) if (ins[k][col + r]) { kp = k; break; }
      // a mountain's own tile too: what its rock leaves bare is the ground it meets (its corners' blend, never the massif's tier)
      if (here >= 0 && !isWet(here)) { if (mcv) { if (TIER.TINT > 0) { const u = (cx + 0.5) / TL, v = (cy + 0.5) / TL, k = (mcv[0] * (1 - u) + mcv[1] * u) * (1 - v) + (mcv[2] * (1 - u) + mcv[3] * u) * v; if (k > 0) { const o = q * 4; D[o] = 255; D[o + 1] = 248; D[o + 2] = 214; D[o + 3] = Math.min(255, Math.round(TIER.TINT * 255 * k)); TM[q] = 1; } } } else tint(q, kp); }
      let drawn = false;
      if (kp > lo) {
        const a = ins[kp], dr = this._rampDist(pp, wx, wy), tp = TIER.RAMP_TAPER;
        let fh = dr >= tp ? this._fh(wx) : Math.round(this._fh(wx) * Math.pow(dr / tp, 0.75));
        // FACE: the ground falls away within fh below — a south drop the camera sees, on the cliff's own tile
        let dF = 0, rimD = 99;
        for (let d = 1; d <= FHX + RM; d++) if (!a[col + r + d]) { dF = d; break; }
        if (dF > fh) { if (dF - fh <= RM) { const iu = this._side(wx, wy, kp, true, 0, 1), il = this._side(wx, wy + dF, kp, false, 0, 1); if (dropOK(iu, il) && rampTile(wx, wy + dF) < 0) rimD = dF - fh; } dF = 0; }
        if (dF) {
          const iu = this._side(wx, wy, kp, true, 0, 1), il = this._side(wx, wy + dF, kp, false, 0, 1);
          if (dropOK(iu, il) && rampTile(wx, wy + dF) < 0) {
            if (isWet(tOf(il))) fh = Math.round(fh * seaTaper(iu, wx));
            if (dF <= fh) {
              const dt = fh - dF;
              const hang = this._h(wx, 3) < TIER.OVERHANG ? 1 + ((this._h(wx, 4) * this._h(wx, 8) * 6) | 0) : 0;
              if (dt < hang) put(q, P.grass[Math.max(0, 3 - dt - ((this._h(wx, 5) * 2) | 0))]);
              else if (dt < hang + 4 && this._h(wx, 6) < 0.12) put(q, P.earth[dt - hang < 2 ? 1 : 0]);
              else if (dt < TIER.LIP) put(q, P.rock[dt === 0 ? (bay < 0.6 ? 11 : 10) : 9]);
              else if (this._tex && TIER.ROCK_TEX) {
                const X = this._tex, row = Math.min(X.h - 1, Math.floor((dt - TIER.LIP) * X.h / Math.max(1, fh - TIER.LIP)));
                const xc = ((wx % X.w) + X.w) % X.w, o = (row * X.w + xc) * 3, o4 = q * 4;
                D[o4] = X.t[o]; D[o4 + 1] = X.t[o + 1]; D[o4 + 2] = X.t[o + 2]; D[o4 + 3] = 255;
                if (dF <= 2) dark(q, dF === 1 ? 0.45 : 0.25);                  // its wet or shadowed foot
              }
              else put(q, P.rock[this._stone(wx, dt, dF, fh, bay)]);
              drawn = true;
            }
          }
        }
        // NORTH: the ground falls away just above. Into the water: a thin dark lip, its stone edge lit.
        // Onto open ground: broken ground on the high side — the brow itself hangs over the tile north
        if (!drawn) {
          let dR = 0;
          for (let d = 1; d <= Math.max(RW + 1, TIER.BROW_IN); d++) if (!a[col + r - d]) { dR = d; break; }
          if (dR) {
            const iu = this._side(wx, wy, kp, true, 0, -1), il = this._side(wx, wy - dR, kp, false, 0, -1);
            if (dropOK(iu, il) && rampTile(wx, wy - dR) < 0) {
              if (isWet(tOf(il))) { if (dR <= RW + 1) { put(q, P.rock[dR === 1 ? 1 : dR <= RW ? 3 : (bay < 0.75 ? 8 : 6)]); drawn = true; } }
              else { const pb = this._pebble(wx, wy, TIER.BROW_ROCK * (1 - dR / (TIER.BROW_IN + 1)) * 1.6, 17); if (pb >= 0) { put(q, P.rock[pb]); drawn = true; } }
            }
          }
        }
        /* SIDE: an east or west drop — rock seen side-on, its bedding running down the drop, grass
           hanging over its lip; it catches the sun facing west and stands in its own shade facing
           east, and bends down to nothing beside a slope. On the cliff's own tile: never on ground
           anyone could build on. */
        if (!drawn) {
          let sw = Math.round(TIER.SIDE_W + (this._nz[(53 << 8) | ((wy >> 1) & 255)] - 0.5) * 2 * TIER.SIDE_VAR);
          if (dr < tp) sw = Math.round(sw * Math.pow(dr / tp, 0.75));
          let side = 0, dS = 0;
          for (let d = 1; d <= sw + (RM >> 1); d++) {
            if (cx + d < TL ? !a[(cx + d) * L + r] : !IN(wx + d, wy, kp)) {
              const iu = this._side(wx, wy, kp, true, 1, 0), il = this._side(wx + d, wy, kp, false, 1, 0);
              if (dropOK(iu, il) && rampTile(wx + d, wy) < 0) { side = 1; dS = d; } break; }
            if (cx - d >= 0 ? !a[(cx - d) * L + r] : !IN(wx - d, wy, kp)) {
              const iu = this._side(wx, wy, kp, true, -1, 0), il = this._side(wx - d, wy, kp, false, -1, 0);
              if (dropOK(iu, il) && rampTile(wx - d, wy) < 0) { side = -1; dS = d; } break; }
          }
          if (side && dS > sw) { rimD = Math.min(rimD, (dS - sw) * 2); side = 0; }
          if (side) {
            const dt = sw - dS, hang = this._h(wy, 13) < TIER.OVERHANG ? 1 + ((this._h(wy, 14) * this._h(wy, 18) * 4) | 0) : 0;
            if (dt < hang) put(q, P.grass[Math.max(0, 3 - dt - ((this._h(wy, 15) * 2) | 0))]);
            else if (dt < hang + TIER.LIP) put(q, P.rock[side < 0 ? (bay < 0.6 ? 11 : 10) : (bay < 0.6 ? 9 : 8)]);
            else if (this._tex && TIER.ROCK_TEX) {
              const X = this._tex, span = Math.max(1, sw - hang - TIER.LIP);
              const row = Math.min(X.h - 1, Math.floor((dt - hang - TIER.LIP) * X.h / span));
              const xc = (((wy + ((this._h(wx >> 5, 61) * 97) | 0)) % X.w) + X.w) % X.w, o = (row * X.w + xc) * 3, o4 = q * 4;
              const f = side < 0 ? 1 + TIER.SIDE_LIT : 1 - TIER.SIDE_SHADE;
              D[o4] = Math.min(255, X.t[o] * f) | 0; D[o4 + 1] = Math.min(255, X.t[o + 1] * f) | 0; D[o4 + 2] = Math.min(255, X.t[o + 2] * f) | 0; D[o4 + 3] = 255;
              if (dS <= 2) dark(q, dS === 1 ? 0.4 : 0.2);                      // its foot, in the low ground's shade
            } else {
              const t2 = dS / sw;
              let ix = side > 0 ? 3 + Math.round(t2 * 2) : 6 + Math.round(t2 * 2);
              if (((wy + ((this._h(wx >> 2, 9) * 5) | 0)) % (TIER.STRATA | 0 || 5)) === 0) ix -= 2;
              if (dS === 1) ix = side > 0 ? 1 : 3;
              put(q, P.rock[ix < 0 ? 0 : ix > 11 ? 11 : ix]);
            }
            drawn = true;
          }
        }
        /* THE LIP'S STONES: the high ground near its edge is strewn with what weathers off it,
           thinning inland — under whatever stands there (a bush on the lip keeps its picture) */
        if (!drawn && rimD <= RM && dr >= tp) {
          const pb = this._pebble(wx + 1, wy + 2, TIER.RIM_STONES * (1 - rimD / (RM + 1)), 41);
          if (pb >= 0) { put(q, P.rock[pb]); TM[q] = 1; drawn = true; }
        }
      }
      // the level above, from below: a brow over the ground north of it, or the shadow, the scree and the shelf at a face's foot
      if (!drawn && kp < hi) {
        const k = kp + 1, a = ins[k];
        // THE BROW: the high ground lies within its brow's height to the south — it hangs over this ground
        let dB = 0;
        for (let d = 1; d <= BHX + 4; d++) if (a[col + r + d]) { dB = d; break; }
        if (dB && land(here)) {
          const iu = this._side(wx, wy + dB, k, true, 0, -1), il = this._side(wx, wy, k, false, 0, -1);
          if (dropOK(iu, il) && rampTile(wx, wy + dB) < 0) {
            const dr = this._rampDist(pp, wx, wy + dB), tp = TIER.RAMP_TAPER;
            const bh = dr >= tp ? this._bh(wx) : Math.round(this._bh(wx) * Math.pow(dr / tp, 0.75));
            if (bh > 0 && dB <= bh) {
              if (dB === bh) put(q, P.rock[bay < 0.5 ? 1 : 0]);                              // the brink: the drop's dark edge
              else if (dB === bh - 1) put(q, bay < 0.6 ? P.grass[4] : P.rock[10]);          // its lit lip
              else if (dB === bh - 2 && this._h(wx, 21) < 0.55) put(q, P.grass[3]);       // tufts along it
              else {
                const pb = this._pebble(wx, wy, TIER.BROW_ROCK * (1 - (bh - dB) / (TIER.BROW_IN + 2)) * 1.6, 17);
                if (pb >= 0) put(q, P.rock[pb]); else tint(q, k);                          // the high ground's own tone
              }
              drawn = true;
            } else if (bh > 0 && dB <= bh + 3) {                                            // below the brink, in its shade
              dark(q, dB === bh + 1 ? 0.34 : dB === bh + 2 ? 0.2 : (bay < 0.5 ? 0.1 : 0));
              drawn = true;
            }
          }
        }
        if (!drawn) {
          let dU = 0;
          for (let d = 1; d <= DU; d++) if (d <= r ? a[col + r - d] : IN(wx, wy - d, k)) { dU = d; break; }
          const iu = dU ? this._side(wx, wy - dU, k, true, 0, 1) : -1, il = this._side(wx, wy, k, false, 0, 1);
          const ok = dU && dropOK(iu, il);
          const fromRamp = dU && (rampTile(wx, wy - dU) >= 0 || this._rampDist(pp, wx, wy - dU) < TIER.RAMP_TAPER * 0.7);
          if (ok && !fromRamp) {
            if (isWet(here) && dU <= TIER.SHELF_W + ((this._h(wx, 11) * 3) | 0)) {
              // the wave-cut shelf: wet rock, foam at its outer edge
              if (dU >= TIER.SHELF_W - 1 + ((this._h(wx, 12) * 2) | 0)) { if (this._h(wx >> 1, wy) < 0.6) put(q, P.foam, 200); }
              else put(q, P.rock[dU <= 1 ? 1 : 2 + ((this._h(wx >> 1, wy >> 1) * 3) | 0)]);
              drawn = true;
            } else if (!isWet(here) && dU <= TIER.SCREE_W) {
              const pb = this._pebble(wx, wy, TIER.SCREE * (1 - dU / (TIER.SCREE_W + 1)) * 1.4, 0);
              if (pb >= 0) { put(q, P.rock[pb]); drawn = true; }
            }
          }
          if (!drawn && !isWet(here) || (!drawn && isWet(here) && ok)) {
            // the cast shadow, south-east of the high ground, in two dithered steps
            const sx = TIER.SHADOW_X, sy = TIER.SHADOW_Y;
            const si = this._side(wx - sx, wy - sy, k, true, 0, 1);
            if (IN(wx - sx, wy - sy, k) && dropOK(si, ti) && rampTile(wx - sx, wy - sy) < 0 && !fromRamp) {
              const near = IN(wx - (sx >> 1), wy - (sy >> 1), k);
              dark(q, near ? TIER.SHADOW_A : TIER.SHADOW_A * (bay < 0.5 ? 0.6 : 0.35));
            } else if (ok && dU < 4 && !fromRamp) dark(q, TIER.SHADOW_A * 1.1);   // the contact line at the foot
            else {
              // the foot of an east or west drop: a thin contact shade along it
              for (const sxd of [1, -1]) { let hit = 0;
                for (let d = 1; d <= 3; d++) if (IN(wx + sxd * d, wy, k)) { hit = d; break; }
                if (!hit) continue;
                const iu = this._side(wx + sxd * hit, wy, k, true, -sxd, 0);
                if (dropOK(iu, ti) && rampTile(wx + sxd * hit, wy) < 0) { dark(q, hit === 1 ? 0.4 : hit === 2 ? 0.22 : 0.1); break; }
              }
            }
          }
        }
      }
    }
    for (let o = 3; o < D.length; o += 4) if (D[o]) { any = true; break; }
    // over the V4/V5 ground the tone alone goes under what stands on the tile; the rock, the stones and the shade over it
    let U = null;
    if (any && layer) for (let q = 0; q < TL * TL; q++) if (TM[q]) { if (!U) U = new Uint8ClampedArray(D.length); const o = q * 4; U[o] = D[o]; U[o + 1] = D[o + 1]; U[o + 2] = D[o + 2]; U[o + 3] = D[o + 3]; D[o + 3] = 0; }
    let over = false; if (any) for (let o = 3; o < D.length; o += 4) if (D[o]) { over = true; break; }
    const hd = over ? new Uint8ClampedArray(D) : null;
    C.set(ti, { s: sig, v: this._ver, k: dk, d: hd, u: U });
    this._blit(g, x0, y0, U, hd);
  },
  _blit(g, x0, y0, U, Dd) {
    if (U) { this._img.data.set(U); this._sg.putImageData(this._img, 0, 0); g.save(); g.globalCompositeOperation = 'destination-over'; g.drawImage(this._scr, x0, y0); g.restore(); }
    if (Dd) { this._img.data.set(Dd); this._sg.putImageData(this._img, 0, 0); g.drawImage(this._scr, x0, y0); }
  },
  /* THE BROW OVER A MAN: a man standing on a brow tile is down below the high ground south
     of him, so he is drawn only above its brink (operator: "it should come up half way on
     the villager so you can visually see that they're down below"). The brink is the
     painter's own line (the level's edge, less the brow's height, column by column), kept
     per tile. Answers a clip path to lay over his drawing, or null. */
  brinkOf(i) {
    const pp = this._prep(); if (!pp.brow[i]) return null;
    let b = this._brinks.get(i); if (b) return b;
    this._init();
    const W = CFG.W, x = i % W, y = (i / W) | 0, k = pp.pe[i + W], terr = S.map.terrain;
    b = new Int16Array(32);
    for (let cx = 0; cx < 32; cx++) {
      // the top of the high ground that lies SOUTH (from below, up the run it belongs to — never a
      // mountain's or a wood's high ground bulging in from the north or the side)
      const wx = x * 32 + cx; let yb = 64, d = 63;
      while (d >= 0 && !this._in(wx, y * 32 + d, k)) d--;
      while (d >= 0 && this._in(wx, y * 32 + d, k)) { yb = d; d--; }
      if (yb >= 64 || yb === 0) { b[cx] = 999; continue; }                // none, or high ground the whole way up
      // the painter's own test (dropOK, rampTile): no brow hangs off a mountain, a ramp or a wood onto a wood
      const iu = this._side(wx, y * 32 + yb, k, true, 0, -1), il = this._side(wx, y * 32 + Math.max(0, yb - 1), k, false, 0, -1);
      const tu = iu < 0 ? -1 : terr[iu], tl = il < 0 ? -1 : terr[il], ri = ((y * 32 + yb) >> 5) * W + (wx >> 5);
      if (tu < 0 || tl < 0 || tu === T.MOUNTAIN || tl === T.MOUNTAIN || tu === T.RAMP || tl === T.RAMP || tl === T.WATER || tl === T.MOAT
          || (this._woody(tu) && this._woody(tl)) || pp.rdir[ri]) { b[cx] = 999; continue; }
      const dr = this._rampDist(pp, wx, y * 32 + yb), tp = TIER.RAMP_TAPER;
      const bh = dr >= tp ? this._bh(wx) : Math.round(this._bh(wx) * Math.pow(dr / tp, 0.75));
      b[cx] = bh > 0 ? yb - bh : 999;                    // px below the tile's top where the brink lies
    }
    this._brinks.set(i, b);
    return b;
  },
  // is this tile under a brow (open ground with a cliff of higher ground directly south)?
  browAt(x, y) { if (!S || !S.map || !S.map.tiered || !S.map.elev || !MapGen.inB(x, y)) return false; this._init(); return !!this._prep().brow[y * CFG.W + x]; },
  // hold (optional): the highest the line may cut him
  unitClip(g, u, x0, x1, top, hold) {
    if (!S || !S.map || !S.map.tiered || !S.map.elev || u.naval || (typeof Units !== 'undefined' && Units.isNaval && Units.isNaval(u))) return false;
    const W = CFG.W, tx = Math.floor(u.x), ty = Math.floor(u.y);
    if (!MapGen.inB(tx, ty)) return false;
    // his own tile, or the one he leans out of toward the brow
    let i = ty * W + tx, b = this.brinkOf(i);
    if (!b) return false;
    g.save(); g.beginPath();
    const X0 = Math.floor(x0) - 1, X1 = Math.ceil(x1) + 1;
    g.moveTo(X0, top);
    for (let wx = X0; wx <= X1; wx += 2) {
      const tx2 = wx >> 5, bb = tx2 === tx ? b : this.brinkOf(ty * W + tx2);
      const by = bb ? ty * 32 + bb[((wx % 32) + 32) % 32] : 1e5;
      const cy = Math.min(1e5, hold != null ? Math.max(by, hold) : by);
      g.lineTo(wx, cy); g.lineTo(wx + 2, cy);
    }
    g.lineTo(X1 + 2, top); g.closePath(); g.clip();
    return true;
  },
  /* A SLOPE (operator, scoring v2: "I like this example's wider slope and it reads as a slope.
     I don't think we need the skinny path. I think the bending nature of the plateau conveys
     that … make all or some of the edges of the plateau slope like that … it's important that
     you're not able to build on any slopes"): a pass cut through a face, or a plateau's whole
     flank, is ground falling from one tier to the next — the rock either side bending down to
     nothing (RAMP_TAPER), the slope taking the light by which way it falls, its fall shown a
     faint row at a time, and stones crumbled down from its lip. No path is drawn on it: the
     edge bending down to it says it is the way up. */
  // px from (wx, wy) to the nearest slope tile round its own tile (any of the eight), or 99
  _rampDist(pp, wx, wy) {
    const W = CFG.W, H = CFG.H, ty = wy >> 5, tx = wx >> 5, tp = TIER.RAMP_TAPER;
    if (ty < 0 || ty >= H || tx < 0 || tx >= W || !pp.rampNear[ty * W + tx]) return 99;
    let best = 99;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const x = tx + ox, y = ty + oy; if (x < 0 || y < 0 || x >= W || y >= H || !pp.rdir[y * W + x]) continue;
      const dx = wx < x * 32 ? x * 32 - wx : wx > x * 32 + 31 ? wx - x * 32 - 31 : 0;
      const dy = wy < y * 32 ? y * 32 - wy : wy > y * 32 + 31 ? wy - y * 32 - 31 : 0;
      const d = dx && dy ? Math.hypot(dx, dy) : dx + dy; if (d < best) best = d;
    }
    return best > tp ? 99 : best;
  },
  // the track down a slope is the road painter's (js/roads.js draws it over the cache) when it is on
  _roadTrack() { return !!(TIER.RAMP_ROAD && typeof Roads !== 'undefined' && Roads.on && Roads.on()); },
  // forget everything worked out from the dials (the bench calls it before a re-bake)
  reset() { this._prepFor = null; this._bits = [null, null, null, null, null, null]; this._done = [null, null, null, null, null, null]; this._tile = new Map(); this._brinks = new Map(); this._ver = (this._ver || 0) + 1; },
  _bay(wx, wy) { return [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][((wy & 3) << 2) | (wx & 3)] / 16; },
  _rampPx(D, q, pp, i, cx, cy, wx, wy, bay, P) {
    const o = q * 4, put = c => { D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255; };
    const d = pp.rdir[i], v = d <= 2, rA = pp.rA[i], RWd = (pp.rB[i] - rA + 1) * 32;
    const along = v ? cy : cx, a = (d === 1 || d === 3) ? along / 31 : 1 - along / 31;   // 0 at the top
    const cp = (v ? wx : wy) - rA * 32, edge = Math.min(cp, RWd - 1 - cp);
    const shoulder = Math.max(0, 1 - edge / 14);
    // a boulder or two on its shoulders, where the rock either side was cut back (on a jittered lattice, never a row)
    if (edge < 11) {
      const gx = Math.floor((wx + 51) / 7), gy = Math.floor((wy + 37) / 6), hb = this._h(gx * 13 + 7, gy * 11 + 3);
      if (hb < 0.55 * shoulder + 0.05) {
        const bx = gx * 7 - 51 + 1.5 + this._h(gx, gy + 91) * 3.5, by = gy * 6 - 37 + 1.5 + this._h(gx + 47, gy) * 2.5;
        const rx = 1.6 + this._h(gx + 5, gy + 9) * 1.4, ry = 1.2 + this._h(gx + 9, gy + 5) * 0.9, ex = (wx - bx) / rx, ey = (wy - by) / ry;
        const e2 = ex * ex + ey * ey;
        if (e2 <= 1) { put(P.rock[ey < -0.35 ? (bay < 0.6 ? 10 : 9) : ey < 0.3 ? (ex < 0 ? 7 : 6) : 3]); return; }
        if (ey > 1 && ey < 2.1 && Math.abs(ex) < 0.8) { D[o] = 8; D[o + 1] = 12; D[o + 2] = 6; D[o + 3] = 96; return; }   // its shadow
      }
    }
    // stones crumbled down from the lip: most at the top and on the shoulders
    const pb = this._pebble(wx, wy, TIER.SLOPE_STONES * (0.45 + (1 - a) * 0.8 + shoulder * 1.4), 29);
    if (pb >= 0) { put(P.rock[pb]); return; }
    // the slope's light, fading out toward its sides (no box) and at its two ends
    const side = Math.min(1, edge / 6), ends = Math.pow(Math.sin(Math.PI * Math.max(0.02, Math.min(0.98, a))), 0.8);
    const sh = TIER.RAMP_SHADE * (bay < 0.5 ? 1 : 0.75) * ends * side;
    // the tier's tone graded down the slope, from the top's to the foot's, under the slope's own light
    // (graded over the whole pass from its top row to its foot, its top the ramp's own tier and its foot the one
    // below: the tiles beyond can be the rock or the massif's tier, and a pass two tiles deep must not restart)
    // (blended from the levels of the ground at its four corners, so a pass that turns a corner or runs
    // several tiles deep meets the ground round it with no seam)
    const rc = this._rcv, u = (cx + 0.5) / 32, w = (cy + 0.5) / 32;
    const aT = Math.max(0, Math.min(1, TIER.TINT * ((rc[0] * (1 - u) + rc[1] * u) * (1 - w) + (rc[2] * (1 - u) + rc[3] * u) * w)));
    const dk = d === 1 || d === 3, aS = Math.min(1, dk ? sh : sh * 0.45), cs = dk ? [8, 12, 6] : [255, 244, 200];
    const oa = aS + aT * (1 - aS);
    if (oa <= 0) return;
    D[o] = Math.round((cs[0] * aS + 255 * aT * (1 - aS)) / oa); D[o + 1] = Math.round((cs[1] * aS + 248 * aT * (1 - aS)) / oa);
    D[o + 2] = Math.round((cs[2] * aS + 214 * aT * (1 - aS)) / oa); D[o + 3] = Math.round(oa * 255);
  },
  // the minimap's tint for a tier: lighter the higher
  miniShade(c, k) {
    if (!k) return c;
    const f = 1 + 0.09 * k;
    return '#' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * f)).toString(16).padStart(2, '0')).join('');
  },

  any() { return !!(S && S.map && S.map.elev && S.map.tiered); },
};
window.Tiers = Tiers;
