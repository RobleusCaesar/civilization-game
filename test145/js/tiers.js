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

   TERRACES V4 (operator, scoring v3: "Increase the frequency … vary a lot more the
   cliff edges and the slopes … cliffs … in smaller sections, along the water, around
   mountains … avoid really long ridge lines … a plateau … under the mountain … small,
   medium and large"): rules 1, 2 and 5 above read this way now —
     1. SIX WORLDS IN TEN are terraced.
     2. HIGH GROUND IS A PLATEAU ROUND A MOUNTAIN or a KNOLL on open ground, small,
        medium or large, never a line across the board; its edge over open ground is
        cut into slopes and short stretches of cliff (Tiers._edges), every drop facing
        north a slope, so no crack faces the camera.
     5. THE SEAT'S PASS is a MESA of the seat's own, its rim rock with a pass or two.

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
  FACE_H: 27,          // px the face drops, lip to foot (a tile is 32)…
  FACE_VAR: 5,         // …give or take this, wandering along the face (never a ruled ribbon)
  WANDER: 6,         // how far the tier line wanders either way (world-space noise, a fine and a broad octave)
  LIP: 2,              // px of lit lip along the top of a face
  OVERHANG: 0.62,      // share of columns where grass and roots hang over the lip
  STRATA: 5,           // px between bedding seams on a face (blocks between them)
  BLOCK: 11,           // px a face's blocks run, give or take half
  CRACKS: 0.12,        // share of blocks split by a dark crack
  ROCK_TEX: 1,         // 1: the face wears the drawn rock (js/tiers-rock.js); 0: the procedural blocks above
  /* v5 (operator, scoring v4: "layered cliff faces with natural rock strata, shading, and subtle erosion… selective
     boulders, shrubs, wildflowers… greater geological variety between maps. Less is more") */
  GEO: -1,             // the world's rock: -1 by the seed; 0 granite, 1 sandstone, 2 limestone, 3 slate
  STRATA_W: 6,         // px a face's bedded layers run, give or take a third (each its own shade)
  GULLY: 1,            // erosion: how often a dark rain gully runs down a face (scaled by the rock)
  LEDGE: 0.08,         // grass on the face's ledges (a band's top) — a few tufts, never a hedge
  SHRUBS: 0.16,        // shrubs along a drop's lip and at its foot (of the lattice's places)
  FLOWERS: 0.05,       // wildflowers in the grass at the lip and the foot (pale, never a resource's colour)
  // --- the brow (a north drop: the camera cannot see the face, so the high ground hides what is under it) ---
  BROW_H: 19,          // px the high ground stands over the low tile north of it — a man at the tile's middle shows his top half
  BROW_VAR: 3,         // …give or take this
  BROW_IN: 9,          // px of broken ground on the high side of the brow (stones, tufts: no one walks there)
  BROW_ROCK: 0.16,     // how thick the stones lie along the brow
  // --- the other ways a tier ends -------------------------------------------
  SIDE_W: 22,          // px of rock on an east or west drop (seen side-on: its bedding runs along the edge)…
  SIDE_VAR: 4,         // …give or take this, wandering down the drop (never a ruled strip)
  SIDE_LIT: 0.1,       // a drop facing west catches the sun (the light is from the upper left)…
  SIDE_SHADE: 0.3,     // …one facing east is in its own shade
  RIM_W: 2,            // px of dark lip where the high ground drops north into water
  CREST_W: 3,          // px of broken crest stone just inside that lip
  // --- the tier below --------------------------------------------------------
  SHADOW_X: 11,        // the cast shadow's reach south-east of the plateau (px)
  SHADOW_Y: 20,
  SHADOW_A: 0.36,      // its darkness at the foot (three dithered steps, softest at its far edge)
  SCREE: 0.42,         // talus density at the foot of a face
  SCREE_W: 9,          // px of talus below the foot
  SHELF_W: 5,          // px of wave-cut rock shelf under a sea cliff
  SEA_TAPER: 13,       // px over which a sea cliff sinks into the beach at the end of its run
  RIM_STONES: 0.05,     // stones weathered off the high ground's lip, strewn on it…
  RIM_SPAN: 22,        // …over this many px inland from the edge, thinning
  // --- slopes: a pass through a face, or a plateau's whole flank — walked, never built on -------
  RAMP_TAPER: 22,      // px over which the rock beside a slope bends down to nothing (the plateau's edge falling to it)
  RAMP_ROAD: 0,        // 1: the road painter's worn track down a slope (js/roads.js)
  RAMP_SHADE: 0.34,    // the slope's own light: shade falling south or east, light falling north or west
  CREST: 0.55,         // the slope's brow lit and its toe shaded, by how sharply the surface bends there
  SLOPE_SPAN: 12,      // the slope's light is read across this many world px of the smoothed surface each way
  // A BANK (Tiers._bankPx): the high ground's edge where it is not a rock face — a slope, and an east or west drop
  BANK_IN: 0.22,       // the bank lies where the surface is between this and 1 - this of the way down a step
  BANK_WANDER: 0.26,   // how far the bank's outline wanders (in levels of the surface: about ±8 px on a slope)
  BANK_LIP: 2.5,       // px of lit lip along the bank's brow
  BANK_LIT: 0.36,      // the lip's light (and a sunward bank's)
  BANK_SHADE: 0.24,
  BANK_BODY: 0.1,      // every bank's own shade (the ground turned away from the flat), more toward its foot     // a bank facing away from the sun, and its foot
  BANK_TOE: 3,         // px of shade along the bank's foot
  HACH: 0.8,           // share of the contour's places that carry a hachure down the bank
  HACH_SP: 4,          // px between hachures along the contour
  HACH_A: 0.32,        // a hachure's darkness  // stones crumbled down a slope from its lip (thickest at the top and at its shoulders)
  // --- tone (both renderers: a wash in the cache, so it steps at the painter's own tier line) ---
  TINT: 0.09,          // per tier: the ground a little lighter and drier (a warm wash laid in the cache, its
                       // edge the painter's own tier line — so the tone steps exactly where the cliff is)
  // --- the high ground's own ground, in the V4/V5 core (F.tb): rocky and bare, most at its edge ---
  BARREN: 1,           // 1: a plateau's ground is barren (the core dries it, opens bare soil and stone in it)
  BARREN_BASE: 0.12,   // how barren a tier is everywhere…
  BARREN_FADE: 5,      // …and over how many tiles from its edge it eases to that (the edge is the barest)
  BARREN_DRY: 0.28,    // the core: how much drier the grass grows at the barest
  BARREN_GEO: 0.08,    // …and how much more bare soil and stone breaks through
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
  /* THE EDGE (v4, operator: "slopes make a lot more sense on the sides that face the greenery and cliffs
     make more sense in smaller sections, along the water, around mountains"): a plateau's edge over open
     ground is cut into slopes and short stretches of cliff by a world-space field — a slope where the field
     rises over its threshold, lower (more slope) on a side and always facing north (a drop the camera cannot
     see reads as a crack), higher on the face the camera sees; at the water, against the rock and over a
     double drop it is always cliff (but for a drop facing north, which is a slope even against the rock) */
  EDGE: { s: 0.56, side: 0.4, n: -1, vary: 0.34, keep: 0.22 },
  CLIFF_MAX: 6,        // tiles a stretch of cliff over open ground runs before a slope breaks it…
  SLOPE_MAX: 1e9,      // …and a stretch of slope the camera sees before a little rock breaks it (off since v6: a
                       // short rock between two slopes tapered to a few boulders — the "random rock formations")
  THIN: 0.12,           // the share of woods and bushes a plateau's barest ground loses (js/map.js, Tiers.thin)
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

  /* THE SEAT ON HIGH GROUND (operator, scoring v4: "1 in 4 calm maps the TC should be on the
     plateau to help with defensibility"): how often a world TRIES to put the player's seat on a
     mesa of its own, its rim rock with a pass or two (rule 5). A mesa needs dry ground round the
     clearing, so not every try finds a place; these are set so about a quarter of Calm worlds
     stand on one (tests/terraces.mjs measures it). */
  CHOKE: { calm: 0.7, moderate: 0.3, hard: 0.08 },
  // …and how often, when it does not, a knoll is laid close to the seat (a height to hold or build up on)
  NEAR: { calm: 0.85, moderate: 0.35, hard: 0.2 },
  MESA_DRY: 5.5,         // tiles of dry ground a seat needs round it to stand on a mesa (its flat top reaches this, less a beach and a slope)
  // the sizes a plateau comes in: its reach from the rock it hugs (or a knoll's radius) in tiles
  SIZES: { s: [2.8, 3.8], m: [4, 5.4], l: [5.8, 7.8] },
  /* ---- the features, per landform (each variant inherits and leans) ----------
       EVERY world rises somewhere (operator, scoring v4: "let's push so that they appear
       on every map. Could be multiple, could be one")
       max      the highest tier (a large plateau carries a second step against its rock)
       plat     the share of mountains that stand on a plateau of their own
       sizeW    how often a plateau or knoll is small, medium or large
       knolls   knolls on open ground, per 2500 tiles of board
       sea      sea bluffs — a headland raised over the water, its seaward side cliff — per 2500
       bluff    how often a big wood rises into a bluff */
  PROFILE: {
    valley:    { max: 2, plat: 0.9,  sizeW: [0.35, 0.4, 0.25], knolls: 1.3, sea: 0.4, bluff: 0.65 },
    lakeland:  { max: 1, plat: 0.8,  sizeW: [0.45, 0.4, 0.15], knolls: 0.9, sea: 1.1, bluff: 0.4 },
    highlands: { max: 2, plat: 1,    sizeW: [0.25, 0.4, 0.35], knolls: 1.5, sea: 0.6, bluff: 0.35 },
    islands:   { max: 1, plat: 0.9,  sizeW: [0.4, 0.45, 0.15], knolls: 0.8, sea: 1.6, bluff: 0.25 },
  },
  VARIANT: {
    steppe:      { knolls: 2.2, bluff: 0.2 },                      // mesas across open country
    greatforest: { bluff: 0.95, knolls: 0.6 },                     // the wood rises in bluffs
    oldcountry:  { knolls: 1.8 },
    delta:       { knolls: 0.7, sea: 0.5, sizeW: [0.6, 0.35, 0.05] }, // low and small
    greatlake:   { sea: 1.6 },                                      // bluffs along the great lake
    pondlands:   { sea: 0.7 },
    karst:       { knolls: 2, sizeW: [0.5, 0.35, 0.15] },          // many small hills
    highpasses:  { sizeW: [0.15, 0.35, 0.5] },                     // big plateaus under big rock
    foothills:   { knolls: 2.2, sizeW: [0.4, 0.4, 0.2] },
    fjord:       { sea: 2.2 },                                      // steep-sided inlets
    archipelago: { sea: 1.8 },
    greatisle:   { sea: 1.6, knolls: 1.2 },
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
    this.last = null;
    for (let attempt = 0; attempt < 6; attempt++) {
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
    const tier = new Uint8Array(N);
    const base = typeof CFG !== 'undefined' && CFG.baseMode ? CFG.baseMode(o.mode) : o.mode;
    // the later attempts lay less (a world whose passes would not join tries something simpler)
    const lean = attempt >= 3;
    const choke = !lean && seats.length > 1 && rnd() < (this.CHOKE[base] != null ? this.CHOKE[base] : 0.25);
    let choked = false, feats = 0;
    const dbg = this.last = { massifs: 0, plateau: 0, knoll: 0, sea: 0, near: 0, choke, bluff: 0, sizes: { s: 0, m: 0, l: 0 } };   // what this world laid (the contract and the bench read it)
    const size = () => { const w = P.sizeW || [0.35, 0.4, 0.25], r = rnd() * (w[0] + w[1] + w[2]); return r < w[0] ? 's' : r < w[0] + w[1] ? 'm' : 'l'; };
    // 0. THE SEAT'S MESA when the choke asks: its clearing on high ground of its own, a pass or two up
    if (choke) { dbg.mesaTry = 1; if (this._mesa(tier, ctx, seats[0])) { feats++; choked = true; dbg.mesa = 1; dbg.seatFlat = seats[0].flat; } }
    // …or a knoll close by it (operator, scoring v4: "increase the probability that one is close to the starting TC")
    if (!choked && seats.length && rnd() < (this.NEAR[base] != null ? this.NEAR[base] : 0.3)) {
      const sz = rnd() < 0.5 ? 'm' : size();
      if (this._knoll(tier, ctx, P, sz, seats[0])) { feats++; dbg.near++; dbg.knoll++; dbg.sizes[sz]++; }
    }
    // 1. A PLATEAU ROUND EACH MOUNTAIN (operator, scoring v3: "putting a plateau … under the mountain … would give
    //    scale, defensibility"): bounded by its rock, never a line across the board; small, medium or large
    for (const cells of this._massifs(mtn, W, H)) {
      dbg.massifs++;
      if (rnd() >= (P.plat || 0) * (lean ? 0.5 : 1)) continue;
      const sz = cells.length < 16 ? (rnd() < 0.7 ? 's' : 'm') : size();
      if (this._plateau(tier, cells, ctx, P, sz)) { feats++; dbg.plateau++; dbg.sizes[sz]++; }
    }
    // 2. KNOLLS on the open ground: a few mesas of their own, mostly slopes round them
    const nk = Math.floor((P.knolls || 0) * (lean ? 0.5 : 1) * N / 2500 + rnd());
    for (let k = 0; k < nk; k++) { const sz = size(); if (this._knoll(tier, ctx, P, sz)) { feats++; dbg.knoll++; dbg.sizes[sz]++; } }
    // 3. SEA BLUFFS: a headland raised over the open water, cliff to the sea, slopes inland
    const ns = Math.floor((P.sea || 0) * (lean ? 0.5 : 1) * N / 2500 + rnd());
    if (ns) { const n = this._seaBluffs(tier, ctx, P, ns); if (n) { feats++; dbg.sea = n; } }
    // EVERY WORLD RISES SOMEWHERE: what the dice passed over, tried in turn (and on the last tries, when what was
    // laid would not stand, more of it)
    if (!feats || attempt >= 4) {
      let got = 0;
      for (const cells of this._massifs(mtn, W, H)) if (this._plateau(tier, cells, ctx, P, 'm')) { got++; dbg.plateau++; dbg.sizes.m++; break; }
      for (let k = 0; k < 6 && !got; k++) if (this._knoll(tier, ctx, P, k < 3 ? 'm' : 's')) { got++; dbg.knoll++; dbg.sizes[k < 3 ? 'm' : 's']++; }
      if (!got && (dbg.sea = this._seaBluffs(tier, ctx, P, 2))) got++;
      // a tight world (a fjord's fingers of land): a knoll that may stand by the water, a bluff nearer a seat
      for (let k = 0; k < 8 && (!got || (attempt >= 4 && k < 2)); k++) if (this._knoll(tier, ctx, P, k < 3 ? 'm' : k < 6 ? 's' : 'l', null, true)) { got++; dbg.knoll++; }
      if (!got && (dbg.sea = this._seaBluffs(tier, ctx, P, 3, true))) got++;
      feats += got;
    }
    if (!feats) return attempt < 5 ? null : { elev: new Uint8Array(N), plan: { bluff: P.bluff, choke: false } };
    // each tier cleaned: no spur or neck under three tiles (a strip any thinner is all edge — a line of rock, never a
    // plateau), no plateau or pit too small to live in
    const masks = [];
    let prev = null;
    for (let k = 1; k <= P.max; k++) {
      let m = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (tier[i] >= k && !water[i]) m[i] = 1;
      m = this.clean(m, W, H, mtn, water, 1.5, k === 1 ? 16 : 12, 18);
      if (prev) for (let i = 0; i < N; i++) m[i] &= prev[i];
      let any = false; for (let i = 0; i < N; i++) if (m[i] && !mtn[i]) { any = true; break; }
      if (!any) break;
      masks.push(m); prev = m;
    }
    if (!masks.length) { dbg.fail = 'clean'; return attempt < 5 ? null : { elev: new Uint8Array(N), plan: { bluff: P.bluff, choke: false } }; }
    if (false) return attempt < 5 ? null : { elev: new Uint8Array(N), plan: { bluff: P.bluff, choke: false } };
    for (let i = 0; i < N; i++) { let v = 0; for (const m of masks) if (m[i] && !mtn[i]) v++; tier[i] = water[i] ? 0 : v; }
    this._seatsFlat(tier, ctx);
    this._notch(tier, ctx);
    // the board's rim keeps the tier of the tile inside it (no cliff along the black)
    this._rim(tier, W, H);
    // mountains take the highest tier beside them: they stand on the top, never in a pit
    this._mtnTier(tier, mtn, W, H);
    // cliffs, the pockets a cliff left too narrow to live in, then the passes
    try {
      for (let pass = 0; pass < 8; pass++) {
        this._cliffs(t, tier, W, H, water, mtn);
        if (!this._pockets(t, tier, W, H, water, mtn)) break;
      }
      this._cliffs(t, tier, W, H, water, mtn);
      this._notchRock(t, tier, ctx);
      this._edges(t, tier, ctx, choked ? this._seatRim(t, tier, ctx) : null);
      this._re = choked ? this.RAMP_EVERY * 3 : this.RAMP_EVERY;
      if (!this._ramps(t, tier, W, H, water, mtn, rnd, seats)) { dbg.fail = 'ramps'; return null; }
    } finally { this._re = 0; this._wd = null; }
    let raised = false; for (let i = 0; i < N; i++) if (tier[i] && !mtn[i]) { raised = true; break; }
    if (!raised) { dbg.fail = 'gone'; if (attempt < 5) return null; }
    dbg.choked = choked;
    return { elev: tier, plan: { bluff: P.bluff, choke: choked } };
  },
  // how much of a feature has a core (ground more than a tile and a half from its edge): a feature
  // without one is all edge — a line of rock the cleaning takes away — so it is grown or let go
  _core(cells, ctx) {
    const { W, H, N, mtn } = ctx, m = new Uint8Array(N); for (const i of cells) m[i] = 1;
    const e = this.erode(m, W, H, 1.5, mtn); let n = 0; for (const i of cells) if (e[i]) n++; return n;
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
      if (q.length >= 6) out.push(q);
    }
    return out.sort((a, b) => b.length - a.length);
  },
  /* A PLATEAU ROUND THE ROCK: every tile within its reach of the massif, the reach
     full to the south (the face the camera sees), a little less beside it and none
     north (a rim there was all edge: a line of rock behind the range), wandering on a slow field and
     bent a tile or so either way. Never on the water (its shore is then a cliff
     over it), never in a seat's clearing, never over ground another feature took;
     only what joins the rock is kept. A large one carries a second step against
     its rock where the world allows two. */
  _plateau(tier, cells, ctx, P, sz) {
    const { W, H, N, water, mtn, seats, fbm, rnd } = ctx, R = this.SEAT_R;
    const own = new Uint8Array(N), top = new Int16Array(W).fill(-1), bot = new Int16Array(W).fill(-1);
    let x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (const i of cells) { own[i] = 1; const x = i % W, y = (i / W) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (top[x] < 0 || y < top[x]) top[x] = y; if (y > bot[x]) bot[x] = y; }
    const d = this.dist(own, W, H), [r0, r1] = this.SIZES[sz], s = 11 + ((rnd() * 60) | 0);
    let r = r0 + (r1 - r0) * rnd();
    for (let grow = 0; grow < 3; grow++, r *= 1.3) {
      const got = this._plateauAt(tier, own, d, x0, x1, y0, y1, top, bot, r, s, ctx, P, sz);
      if (got) return true;
    }
    return false;
  },
  _plateauAt(tier, own, d, x0, x1, y0, y1, top, bot, r, s, ctx, P, sz) {
    const { W, H, N, water, mtn, seats, fbm } = ctx, R = this.SEAT_R;
    const M = Math.ceil(r * 1.5) + 2, reachAt = new Float32Array(N), laid = [];
    for (let y = Math.max(1, y0 - M); y <= Math.min(H - 2, y1 + M); y++) for (let x = Math.max(1, x0 - M); x <= Math.min(W - 2, x1 + M); x++) {
      const i = y * W + x; if (water[i] || mtn[i] || tier[i] || d[i] > r * 1.5 + 1) continue;
      if (water[i - 1] || water[i + 1] || water[i - W] || water[i + W] || water[i - W - 1] || water[i - W + 1] || water[i + W - 1] || water[i + W + 1]) continue;   // a beach under it: its edge there is a slope or a short cliff, never a wall along the shore
      if (seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 2)) continue;
      const cx = Math.max(x0, Math.min(x1, x)), tp = top[cx] >= 0 ? top[cx] : y0, bt = bot[cx] >= 0 ? bot[cx] : y1;
      const k = y > bt ? 1 : y < tp ? 0 : 0.8;   // nothing north of the rock: a strip there was all edge, a line
      const reach = r * k * (0.72 + 0.56 * fbm(x / 3.6, y / 3.6, s)) + (fbm(x / 2.2, y / 2.2, s + 5) - 0.5) * this.BEND;
      if (d[i] <= reach) { tier[i] = 1; laid.push(i); reachAt[i] = reach; }
    }
    // only what joins the rock (4-connected)
    const keep = new Uint8Array(N), q = [];
    for (const i of laid) { const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (own[(y + dy) * W + x + dx]) { keep[i] = 1; q.push(i); break; } }
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + dy) * W + x + dx; if (tier[j] === 1 && reachAt[j] && !keep[j]) { keep[j] = 1; q.push(j); } } }
    let n = 0; const kept = []; for (const i of laid) if (keep[i]) { n++; kept.push(i); } else tier[i] = 0;
    if (n < 16 || this._core(kept, ctx) < 10) { for (const i of kept) tier[i] = 0; return false; }
    if (sz === 'l' && P.max >= 2) for (const i of laid) {
      if (!keep[i] || d[i] > reachAt[i] * 0.42) continue; const x = i % W, y = (i / W) | 0;
      // a step of its own inside the first, never straight down to the low ground (a double drop is a wall)
      let ring = true; for (let dy = -2; dy <= 2 && ring; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * W + dx; if (!mtn[j] && !keep[j]) { ring = false; break; } }
      if (!ring) continue;
      if (seats.some(q2 => Math.hypot(x + 0.5 - q2.x, y + 0.5 - q2.y) < R + 3)) continue;
      tier[i] = 2;
    }
    return true;
  },
  /* A KNOLL: a mesa on open ground — an oval, turned any way, its outline wandering
     — clear of the rock, of other high ground, of a seat's clearing, and touching
     the water at no more than a few tiles. A large one may carry a second step. */
  _knoll(tier, ctx, P, sz, near, relax) {
    const { W, H, N, water, mtn, seats, fbm, rnd } = ctx, R = this.SEAT_R;
    const [r0, r1] = this.SIZES[sz], rk = r0 + (r1 - r0) * rnd() + 0.8, s = 61 + ((rnd() * 60) | 0);
    for (let tr = 0; tr < (near ? 60 : 30); tr++) {
      const M = rk * 1.4 + 3;
      let cx = M + rnd() * (W - 2 * M), cy = M + rnd() * (H - 2 * M);
      // close to a seat: just past its clearing, at any bearing (a height to hold or build up on)
      if (near) { const an = rnd() * Math.PI * 2, dd = R + 3 + rk * 1.15 + 0.5 + rnd() * 6; cx = near.x + Math.cos(an) * dd; cy = near.y + Math.sin(an) * dd;
        if (cx < M || cy < M || cx > W - M || cy > H - M) continue; }
      if (cx < M || cy < M) return false;
      const a = rk * (0.85 + 0.45 * rnd()), b = rk * (0.6 + 0.35 * rnd()), th = rnd() * Math.PI, co = Math.cos(th), si = Math.sin(th);
      const cells = []; let ok = true, wet = 0;
      for (let y = Math.max(1, Math.floor(cy - M)); y <= Math.min(H - 2, Math.ceil(cy + M)) && ok; y++) for (let x = Math.max(1, Math.floor(cx - M)); x <= Math.min(W - 2, Math.ceil(cx + M)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = (dx * co + dy * si) / a, v = (-dx * si + dy * co) / b;
        const qd = Math.sqrt(u * u + v * v), lim = 1 + (fbm(x / 3, y / 3, s) - 0.5) * 0.55 + (fbm(x / 1.8, y / 1.8, s + 3) - 0.5) * this.BEND / rk;
        if (qd > lim + 2.6 / rk) continue;
        const i = y * W + x;
        if (mtn[i] || tier[i] || seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + (relax ? 1.5 : 3))) { ok = false; break; }
        if (qd > lim) continue;
        if (water[i]) { wet++; continue; }
        if (water[i - 1] || water[i + 1] || water[i - W] || water[i + W]) continue;   // a beach under it
        cells.push({ i, qd: qd / lim });
      }
      if (!ok || wet > (relax ? 40 : 6) || cells.length < 18 || this._core(cells.map(c => c.i), ctx) < 10) continue;
      for (const c of cells) tier[c.i] = 1;
      if (sz === 'l' && P.max >= 2 && rnd() < 0.55) for (const c of cells) if (c.qd < 0.45) tier[c.i] = 2;
      return true;
    }
    return false;
  },
  /* THE SEAT'S MESA (rule 5): the player's clearing on high ground of its own, a
     round of it wandering a few tiles past the clearing, its rim rock with a pass or
     two (Tiers._seatRim keeps the slopes off it). Never on a seat with water near
     its clearing (its docks are its way onto the water), never into the other seat's. */
  _mesa(tier, ctx, seat) {
    const { W, H, N, water, mtn, seats, fbm, rnd } = ctx, R = this.SEAT_R;
    if (!seat) return false;
    // a seat keeps its water close (its docks, its fish): the mesa stands back from it, a beach and a slope
    // under it, and the town's own clearing is the flat top short of that edge
    let dW = 99;
    for (let i = 0; i < N; i++) if (water[i]) { const d = Math.hypot(i % W + 0.5 - seat.x, ((i / W) | 0) + 0.5 - seat.y); if (d < dW) dW = d; }
    if (dW < this.MESA_DRY) return false;
    const wsrc = new Uint8Array(N); for (let i = 0; i < N; i++) wsrc[i] = water[i];
    const wd = this.dist(wsrc, W, H);
    const other = seats.filter(q => q !== seat), r = R + 2.5 + rnd() * 2.5, s = 141 + ((rnd() * 40) | 0);
    const M = Math.ceil(r + 3), laid = [];
    for (let y = Math.max(1, Math.floor(seat.y - M)); y <= Math.min(H - 2, seat.y + M); y++) for (let x = Math.max(1, Math.floor(seat.x - M)); x <= Math.min(W - 2, seat.x + M); x++) {
      const i = y * W + x, dd = Math.hypot(x + 0.5 - seat.x, y + 0.5 - seat.y);
      const reach = r + (fbm(x / 4.5, y / 4.5, s) - 0.5) * 3.2 + (fbm(x / 2.2, y / 2.2, s + 2) - 0.5) * this.BEND;
      if (dd > reach || water[i] || wd[i] < 2) continue;                        // a beach under it (its docks' way onto the water)
      if (other.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 3)) { for (const j of laid) tier[j] = 0; return false; }
      if (!mtn[i] && !tier[i]) { tier[i] = 1; laid.push(i); }
    }
    if (laid.length < 60) { for (const j of laid) tier[j] = 0; return false; }
    seat.flat = Math.min(R, dW - 3.2);
    this._wd = wd;
    return true;
  },
  // the seat's mesa as it came out (land of the high ground joined to the player's seat): its edge keeps its rock
  _seatRim(t, tier, ctx) {
    const { W, H, N, water, mtn, seats } = ctx, s = seats[0]; if (!s) return null;
    const i0 = Math.floor(s.y) * W + Math.floor(s.x); if (!tier[i0]) return null;
    const m = new Uint8Array(N), q = [i0]; m[i0] = 1;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue;
        const j = yy * W + xx; if (m[j] || water[j] || mtn[j] || tier[j] < 1) continue; m[j] = 1; q.push(j); } }
    // the side facing its own water is the town's way down to the shore: no extra rock there
    const wd = this._wd; if (wd) for (let i = 0; i < N; i++) if (m[i] && wd[i] < 4.5) m[i] = 0;
    return m;
  },
  /* SEA BLUFFS (operator, scoring v4: "Could be small like a water cliff side"): a stretch of
     exposed shore — the open water's own work — raised a tier as a headland of its own, a few
     tiles along the shore and a few inland, its outline wandering. Its seaward side is a cliff
     (no hull lands on it, no line is cast from it), its landward side mostly slopes. Each is
     small; they keep apart, never near a seat (its coast is its docks), and a land mass keeps
     most of its shore a beach. Returns how many rose. */
  _seaBluffs(tier, ctx, P, want, relax) {
    const { W, H, N, water, mtn, seats, fbm, rnd } = ctx, R = this.SEAT_R;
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
    // the shore a bluff may stand on: land beside open water, exposed (a headland, a bay's mouth), far from a seat
    const cands = [];
    for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
      const i = y * W + x; if (!land(i) || tier[i]) continue;
      let wx = 0, wy = 0, open = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + dy * W + dx; if (water[j]) { wx += dx; wy += dy; if (bsz[body[j]] >= 24) open = true; } }
      if (!open || (!wx && !wy)) continue;
      if (seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + (relax ? 3 : 7))) continue;
      const ex = expo(x, y); if (ex < (relax ? 0.2 : 0.3)) continue;
      cands.push({ i, x, y, wx, wy, sc: ex + rnd() * 0.25 });
    }
    cands.sort((a, b) => b.sc - a.sc);
    const placed = []; let n = 0;
    for (const c of cands) {
      if (n >= want) break;
      if (placed.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 11)) continue;
      // its axis along the shore; it reaches inland from the waterline
      const L = Math.hypot(c.wx, c.wy), nx = -c.wx / L, ny = -c.wy / L;     // inland
      const ax = 2.6 + rnd() * 1.6, ay = 3.2 + rnd() * 1.6, s = 211 + ((rnd() * 80) | 0);
      const ox = c.x + 0.5 + nx * (ay * 0.35), oy = c.y + 0.5 + ny * (ay * 0.35);
      const cells = []; let bad = false;
      for (let y = Math.max(2, Math.floor(oy - 7)); y <= Math.min(H - 3, oy + 7) && !bad; y++) for (let x = Math.max(2, Math.floor(ox - 7)); x <= Math.min(W - 3, ox + 7); x++) {
        const dx = x + 0.5 - ox, dy = y + 0.5 - oy, u = dx * -ny + dy * nx, v = dx * nx + dy * ny;     // along the shore, inland
        const lim = 1 + (fbm(x / 2.6, y / 2.6, s) - 0.5) * 0.7;
        if ((u / ax) * (u / ax) + (Math.max(v, -0.5) / ay) * (Math.max(v, -0.5) / ay) > lim * lim) continue;
        const i = y * W + x; if (water[i]) continue;
        if (mtn[i] || tier[i]) { bad = true; break; }
        cells.push(i);
      }
      if (bad || cells.length < 16 || this._core(cells, ctx) < 10) continue;
      for (const i of cells) tier[i] = 1;
      placed.push(c); n++;
    }
    return n;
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
      const k = tier[Math.floor(q.y) * W + Math.floor(q.x)], Rq = q.flat || R;
      for (let y = Math.floor(q.y - Rq - 1); y <= q.y + Rq + 1; y++) for (let x = Math.floor(q.x - Rq - 1); x <= q.x + Rq + 1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H || Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) > Rq) continue;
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
  /* THE EDGE (v4): every cliff tile of a plateau's edge over open ground is a slope or a
     cliff by a field in world space (two octaves, a slow third leaning a whole plateau
     cliffier or gentler), its threshold lowest facing north, low on a side, highest on
     the face the camera sees — so a plateau is mostly slopes toward the greenery and its
     cliffs come in short stretches. Always cliff: at the water, against the rock, over a
     drop of two tiers, on the coast's rock and the seat's mesa (keep). Then no lone stone
     between two slopes, a corner a slope only between two, and no stretch of cliff over
     open ground longer than CLIFF_MAX: a slope of one to three tiles breaks it. */
  _edges(t, tier, ctx, keep) {
    const { W, H, N, water, mtn, vn, rnd } = ctx, fx = this._fx, E = this.EDGE;
    const salt = 300 + ((rnd() * 500) | 0);
    const field = (x, y) => 0.52 * vn(x / 2.4, y / 2.4, salt) + 0.48 * vn(x / 6, y / 6, salt + 7) + (vn(x / 15, y / 15, salt + 13) - 0.5) * E.vary;
    const land = j => !water[j] && !mtn[j] && t[j] !== T.MOAT;
    const cand = new Uint8Array(N), ori = new Uint8Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.CLIFF || (fx && fx[i])) continue;
      const k = tier[i]; let forced = false, rock = false;
      for (let dy = -1; dy <= 1 && !forced; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = i + dy * W + dx; if (j === i) continue;
        if (mtn[j]) { rock = true; continue; }
        if (!land(j) || tier[j] < k - 1) { forced = true; break; }
      }
      if (forced) continue;
      const low = j => land(j) && tier[j] === k - 1 && t[j] !== T.CLIFF;
      // which way it falls: toward the lower ground round it (a corner of the plateau falls two ways at once)
      let fy = 0, orthLow = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue;
        const j = i + dy * W + dx; if (!low(j)) continue; fy += dy * (dx && dy ? 0.7 : 1); if (!dx || !dy) orthLow = true; }
      // 3 north (the camera cannot see its face: always a slope, even against the rock), 1 south, 2 a side;
      // 4 a corner with lower ground only across its corner (a slope only between slopes)
      let o = fy < -0.3 ? 3 : fy > 0.3 ? 1 : 2;
      if (!orthLow) o = fy < -0.3 ? 3 : 4;
      if (rock && o !== 3) continue;
      cand[i] = 1; ori[i] = o;
    }
    for (let i = 0; i < N; i++) if (cand[i] && ori[i] < 4) {
      if (keep && keep[i] && ori[i] !== 3) continue;   // the seat's mesa keeps its rock (the straight-face rule trims it)
      const x = i % W, y = (i / W) | 0, th = (ori[i] === 1 ? E.s : ori[i] === 2 ? E.side : E.n) + (keep && keep[i] ? E.keep : 0);
      if (field(x, y) > th) t[i] = T.RAMP;
    }
    const orth = i => [i - W, i + W, i - 1, i + 1];
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {
      if (!cand[i] || t[i] !== T.CLIFF) continue;
      let r = 0, c = 0; for (const j of orth(i)) { if (t[j] === T.RAMP) r++; else if (t[j] === T.CLIFF) c++; }
      // a corner joins two slopes (one, where it drops north); a lone stone between two slopes goes too
      const k = tier[i], nlow = land(i - W) && tier[i - W] < k;
      if ((r >= 2 && (ori[i] === 4 || c === 0)) || (r >= 1 && ori[i] === 4 && nlow)) t[i] = T.RAMP;
    }
    // no flake of rock: a stretch of one or two cliff tiles over open ground with slope at both ends is slope too
    { const seen = new Uint8Array(N);
      for (let i0 = 0; i0 < N; i0++) {
        if (!cand[i0] || t[i0] !== T.CLIFF || seen[i0]) continue;
        const run = [i0]; seen[i0] = 1; let forcedNb = false;
        for (let h = 0; h < run.length; h++) { const c = run[h], x = c % W, y = (c / W) | 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx;
            if (t[j] === T.CLIFF && !seen[j]) { if (cand[j]) { seen[j] = 1; run.push(j); } else forcedNb = true; } } }
        if (run.length <= 2 && !forcedNb && !(keep && run.some(j => keep[j]))) for (const j of run) if (ori[j] < 4) t[j] = T.RAMP;
      } }
    // a face is a FACE: rock over open ground stands only in a straight stretch of three or more along its own line
    // (a row facing south, a column facing a side); a staircase of single stones along a bending edge reads as
    // stray lines, so what is shorter turns to slope (the water's, the rock's and the kept rim's are left alone)
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {
      if (!cand[i] || t[i] !== T.CLIFF || ori[i] >= 3) continue;
      // a side face is seen edge-on, a thin line down the land: over open ground a side is slope (the mesa keeps its)
      if (ori[i] === 2 && !(keep && keep[i])) { t[i] = T.RAMP; continue; }
      const st = ori[i] === 1 ? 1 : W, ok = j => t[j] === T.CLIFF && (!cand[j] || ori[j] === ori[i] || ori[j] === 4);
      let n = 1, a = i - st, b = i + st;
      while (ok(a) && n < 3) { n++; a -= st; }
      while (ok(b) && n < 3) { n++; b += st; }
      if (n < 3) t[i] = T.RAMP;
    }
    // …and a corner step on its own (a staircase down a diagonal edge) is no face either: unless it closes a row of
    // rock (a run of three with it), it is slope too — a diagonal of lone stones read as rocks strewn on the grass
    for (let i = 0; i < N; i++) {
      if (!cand[i] || t[i] !== T.CLIFF || ori[i] !== 4 || (keep && keep[i])) continue;
      let n = 1, a = i - 1, b = i + 1;
      while (t[a] === T.CLIFF && n < 3) { n++; a--; }
      while (t[b] === T.CLIFF && n < 3) { n++; b++; }
      if (n < 3) t[i] = T.RAMP;
    }
    // and no endless slope where the camera sees it: a stretch of slope facing south or a side past SLOPE_MAX
    // keeps a short stretch of rock (two or three tiles) somewhere along it — slopes come small, medium and large
    for (let it = 0; it < 200; it++) {
      const lab = new Int32Array(N).fill(-1); let cut = false;
      for (let i0 = 0; i0 < N && !cut; i0++) {
        if (!cand[i0] || (ori[i0] !== 1 && ori[i0] !== 2) || t[i0] !== T.RAMP || lab[i0] >= 0) continue;
        const run = [i0]; lab[i0] = i0;
        for (let h = 0; h < run.length; h++) { const c = run[h], x = c % W, y = (c / W) | 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx;
            if (cand[j] && (ori[j] === 1 || ori[j] === 2) && t[j] === T.RAMP && lab[j] < 0) { lab[j] = i0; run.push(j); } } }
        if (run.length <= this.SLOPE_MAX) continue;
        const far = src => { const dd = new Map([[src, 0]]), q = [src]; let last = src;
          for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; last = c;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx; if (lab[j] === i0 && !dd.has(j)) { dd.set(j, dd.get(c) + 1); q.push(j); } } }
          return { last, dd }; };
        // the rock goes where the slope runs straight along a row facing south: three tiles of one face, or none
        let put = false;
        for (const j of run) { if (put || ori[j] !== 1) continue;
          if (ori[j + 1] === 1 && ori[j + 2] === 1 && lab[j + 1] === i0 && lab[j + 2] === i0 && t[j + 1] === T.RAMP && t[j + 2] === T.RAMP && rnd() < 0.5) { t[j] = t[j + 1] = t[j + 2] = T.CLIFF; put = true; } }
        for (const j of run) lab[j] = -2;
        cut = true;
      }
      if (!cut) break;
    }
    // no long wall over open ground: a stretch past CLIFF_MAX is broken by a slope
    for (let it = 0; it < 400; it++) {
      const lab = new Int32Array(N).fill(-1); let cut = false;
      for (let i0 = 0; i0 < N && !cut; i0++) {
        if (!cand[i0] || t[i0] !== T.CLIFF || lab[i0] >= 0) continue;
        const run = [i0]; lab[i0] = i0;
        for (let h = 0; h < run.length; h++) { const c = run[h], x = c % W, y = (c / W) | 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx;
            if (cand[j] && t[j] === T.CLIFF && lab[j] < 0) { lab[j] = i0; run.push(j); } } }
        if (run.length <= (keep && run.some(j => keep[j]) ? this.CLIFF_MAX + 4 : this.CLIFF_MAX)) continue;
        // from one end of the run: the tiles a little way along it become a slope of one to three
        const far = src => { const dd = new Map([[src, 0]]), q = [src]; let last = src;
          for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; last = c;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx; if (lab[j] === i0 && !dd.has(j)) { dd.set(j, dd.get(c) + 1); q.push(j); } } }
          return { last, dd }; };
        const A = far(far(run[0]).last).last, { dd } = far(A);
        const at = 2 + ((rnd() * (this.CLIFF_MAX - 2)) | 0), w = 1 + ((rnd() * 3) | 0);
        for (let off = 0; off < this.CLIFF_MAX && !cut; off++) {
          const hit = run.filter(j => ori[j] < 4 && dd.get(j) >= at + off && dd.get(j) < at + off + w);
          if (hit.length) { for (const j of hit) t[j] = T.RAMP; cut = true; }
        }
        if (!cut) for (const j of run) cand[j] = 0;   // a run with no tile that can fall either way: leave it
        cut = true;
      }
      if (!cut) break;
    }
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
    for (const [key, all] of byPair) {
      // two regions the edge's slopes already join need no pass cut between them
      if (!all.length || key.split(',')[0] === key.split(',')[1]) continue;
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
    /* …and down a slope it fades into the low ground's over two tiles (a box blur round the slopes alone):
       a slope has no rock over its edge to hide where the barren ground stops, and a step by tile reads as the grid */
    let near = null;
    for (let i = 0; i < N; i++) { if (terr[i] !== T.RAMP) continue; if (!near) near = new Uint8Array(N); const x = i % W, y = (i / W) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) near[yy * W + xx] = 1; } }
    if (near) for (let pass = 0; pass < 2; pass++) {
      const src = tb.slice();
      for (let i = 0; i < N; i++) { if (!near[i] || terr[i] === T.WATER || terr[i] === T.MOAT || terr[i] === T.MOUNTAIN) continue; const x = i % W, y = (i / W) | 0; let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx, v = terr[j];
          if (v === T.WATER || v === T.MOAT || v === T.MOUNTAIN) continue; s += src[j]; n++; }
        if (n) tb[i] = s / n; }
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
    // the slope's light reaches two tiles round a slope (its surface is smoothed over two), so those are painted too
    const lightNear = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (!rdir[i]) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) { lightNear[yy * W + xx] = 1; busy[yy * W + xx] = 1; } } }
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
    // the slope's surface: a height per tile (a slope half way between its levels, the rock its spread tone), read
    // smoothly between tile centres — one surface over a slope and the ground round it, never a tile's box
    const hs = new Float32Array(N);
    for (let i = 0; i < N; i++) { const v = t[i]; hs[i] = v === T.MOUNTAIN ? mt[i] : v === T.RAMP ? e[i] - 0.5 : v === T.WATER || v === T.MOAT ? Math.max(0, pe[i] - 1) : e[i]; }
    // the same surface smoothed twice (a 1-2-1 tent each way): its slope is read off this, so the light runs on
    // across a tile's middle (a smoothstep read of the raw field is flat at every tile's middle: stripes)
    const hb = new Float32Array(N), tmp = new Float32Array(N);
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? hb : hs;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, l = x ? i - 1 : i, r = x < W - 1 ? i + 1 : i; tmp[i] = (src[l] + 2 * src[i] + src[r]) * 0.25; }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, u = y ? i - W : i, d = y < H - 1 ? i + W : i; hb[i] = (tmp[u] + 2 * tmp[i] + tmp[d]) * 0.25; }
    }
    // …and once (h1): the bank's own outline is read off this, a narrower band than the light's
    const h1 = new Float32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, l = x ? i - 1 : i, r = x < W - 1 ? i + 1 : i; tmp[i] = (hs[l] + 2 * hs[i] + hs[r]) * 0.25; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, u = y ? i - W : i, d = y < H - 1 ? i + W : i; h1[i] = (tmp[u] + 2 * tmp[i] + tmp[d]) * 0.25; }
    return (this._pp = { need, pe, rdir, rA, rB, busy, rampNear, lightNear, brow, mt, hs, hb, h1 });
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
  // a pebble of the scatter (scree, a brow's broken ground) at a world pixel: an index into ROCK, or -1. Each sits at
  // its own place in a 5x4 cell (never a grid of dots), a few of them bigger
  _pebble(wx, wy, dens, salt) {
    const X = wx + 64, Y = wy + 64, gx = Math.floor(X / 5), gy = Math.floor(Y / 4), hh = this._h(gx * 7 + 3 + salt, gy * 5 + 1);
    if (hh >= dens) return -1;
    const big = hh < dens * 0.35, ox = (this._h(gx + 31, gy * 3 + salt) * (big ? 1 : 2.5)) | 0, oy = (this._h(gx * 5 + salt, gy + 17) * 1.5) | 0;
    const sx = X - gx * 5 - ox, sy = Y - gy * 4 - oy;
    if (sx < 0 || sy < 0) return -1;
    const inS = sy === 0 ? (sx >= 1 && sx <= (big ? 2 : 1)) : sy === 1 ? (big ? sx <= 3 : sx <= 2) : sy === 2 && big ? (sx >= 1 && sx <= 3) : false;
    if (!inS) return -1;
    return sy === 0 ? 9 + ((hh * 13 | 0) % 2) : sy === 1 ? (sx >= 2 ? 5 : 7) : 3;
  },
  /* THE WORLD'S ROCK: each world's cliffs are of one stone, chosen by its seed — grey granite, warm banded sandstone,
     pale jointed limestone, dark cool slate — kept close to the mountains' own colours, so the land is one land */
  GEOS: [
    { name: 'granite',   mul: [1, 1, 1],          add: [0, 0, 0],     strata: 0.09, gully: 0.06 },
    { name: 'sandstone', mul: [1.05, 0.99, 0.91],  add: [4, 2, -2],    strata: 0.18, gully: 0.045 },
    { name: 'limestone', mul: [1.03, 1.03, 1.0],  add: [12, 11, 9],   strata: 0.11, gully: 0.09 },
    { name: 'slate',     mul: [0.9, 0.93, 0.99],  add: [-4, -2, 3],   strata: 0.13, gully: 0.06 },
  ],
  geo() {
    const g = TIER.GEO | 0;
    if (g >= 0 && g < this.GEOS.length) return this.GEOS[g];
    const sd = (S && S.seed != null) ? String(S.seed) : '0';
    if (this._geoFor !== sd) { let h = 2166136261; for (let i = 0; i < sd.length; i++) h = Math.imul(h ^ sd.charCodeAt(i), 16777619); this._geoFor = sd; this._geoI = (h >>> 0) % this.GEOS.length; }
    return this.GEOS[this._geoI];
  },
  /* a face pixel already laid in D (the drawn rock, or the procedural stone) made the world's rock: bedded in layers
     of their own shade (a lit lip at each band's top, a shadowed undercut at its foot), cut here and there by a rain
     gully running down from part way up, a tuft of grass on a ledge — and tinted the world's stone. dt: px below the
     lip, fh: the face's height, along: the world coordinate the bedding runs along */
  _faceFx(D, q, along, dt, fh, P) {
    const o = q * 4, G = this.geo();
    let r = D[o], g = D[o + 1], b = D[o + 2];
    const SW = Math.max(3, TIER.STRATA_W | 0), wave = (this._nz[(71 << 8) | ((along >> 2) & 255)] - 0.5) * 6;
    const yy = dt + wave + 64, band = Math.floor(yy / SW), w = SW + (((this._h(band, 813) - 0.5) * SW * 0.66) | 0);
    const rb = Math.floor(yy - band * SW);
    const bf = 1 + (this._h(band, (along >> 5) + 3) - 0.5) * 2 * G.strata;
    let f = bf;
    if (rb === 0) f *= 1.09; else if (rb >= w - 1) f *= 0.86;
    // a rain gully: a dark runnel down the face from part way up, a lit lip beside it
    const gc = along >> 1, gh = this._h(gc, 641);
    if (gh < G.gully * TIER.GULLY && dt > fh * (0.2 + this._h(gc, 643) * 0.35)) f *= 0.74;
    else if (this._h(gc - 1, 641) < G.gully * TIER.GULLY && dt > fh * (0.2 + this._h(gc - 1, 643) * 0.35)) f *= 1.08;
    // a tuft on a ledge: grass on a band's top, a few px wide
    if (rb === 0 && dt > 5 && dt < fh - 6 && this._h(along >> 2, band * 7 + 1) < TIER.LEDGE) { const c = P.grass[2 + ((this._h(along, band) * 2) | 0)]; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; return; }
    if (rb === 1 && dt > 5 && dt < fh - 6 && this._h(along >> 2, band * 7 + 1) < TIER.LEDGE) { const c = P.grass[1]; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; return; }
    r = r * f * G.mul[0] + G.add[0]; g = g * f * G.mul[1] + G.add[1]; b = b * f * G.mul[2] + G.add[2];
    D[o] = r < 0 ? 0 : r > 255 ? 255 : r; D[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g; D[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  },
  // the world's rock on a single ROCK colour (scree, the lip, a boulder): the same tint the faces wear
  _geoCol(c) {
    const G = this.geo(); if (G.name === 'granite') return c;
    return [Math.max(0, Math.min(255, c[0] * G.mul[0] + G.add[0])), Math.max(0, Math.min(255, c[1] * G.mul[1] + G.add[1])), Math.max(0, Math.min(255, c[2] * G.mul[2] + G.add[2]))];
  },
  /* a shrub of the edge (a low bush, never a tree or a berry bush: it bears nothing and blocks nothing) at a world
     pixel, its place in a 13x11 cell: a colour, or null. Dark at its rim and foot, lit to the north-west */
  _shrub(wx, wy, dens, salt) {
    const X = wx + 128, Y = wy + 128, gx = Math.floor(X / 13), gy = Math.floor(Y / 11), hh = this._h(gx * 11 + salt, gy * 13 + 5);
    if (hh >= dens) return null;
    const cx = gx * 13 + 3 + this._h(gx + 9, gy + salt) * 7, cy = gy * 11 + 3 + this._h(gx + salt, gy + 21) * 5;
    const rx = 2.6 + this._h(gx, gy + 77) * 1.6, ry = rx * 0.72, dx = (X + 0.5 - cx) / rx, dy = (Y + 0.5 - cy) / ry, e = dx * dx + dy * dy;
    const G = this._px.grass;
    if (e > 1) { if (dy > 0.6 && dy < 1.7 && Math.abs(dx) < 0.85) return 'sh'; return null; }   // its shadow on the ground
    const lit = dx + dy;
    if (e > 0.62 && lit > -0.2) return G[0];
    if (lit < -0.75) return G[4];
    if (lit < -0.15) return G[3];
    return ((X ^ Y) & 1) && lit < 0.4 ? G[2] : G[1];
  },
  // a wildflower (a single pale petal over the grass: cream or lilac, never a berry's or the gold's colour)
  _flower(wx, wy, dens, salt) {
    const gx = Math.floor((wx + 64) / 3), gy = Math.floor((wy + 64) / 3), hh = this._h(gx * 17 + salt, gy * 3 + 11);
    if (hh >= dens) return null;
    const ox = (this._h(gx, gy + salt) * 3) | 0, oy = (this._h(gx + salt, gy) * 3) | 0;
    if (wx + 64 - gx * 3 !== ox || wy + 64 - gy * 3 !== oy) return null;
    return hh < dens * 0.5 ? [226, 218, 186] : [184, 168, 206];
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
    // (a bank is read off a surface smoothed over the tiles round it: a slope's tile and the ground beside one look two out)
    const SR = pp.lightNear[ti] ? 2 : 1;
    for (let dy = -SR; dy <= SR; dy++) for (let dx = -SR; dx <= SR; dx++) {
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
    // open ground beside a slope takes its tone from the same corner levels the slope does: one surface, no seam
    const rcf = pp.lightNear[ti] && !pp.rdir[ti] && here !== T.CLIFF && (land(here) || isMtn(here)) ? true : null;
    let faceN = 0;
    for (let cy = 0; cy < TL; cy++) for (let cx = 0; cx < TL; cx++) {
      const wx = x0 + cx, wy = y0 + cy, q = cy * TL + cx, r = cy + UP, col = cx * L;
      const bay = BY[((wy & 3) << 2) | (wx & 3)] / 16;
      // a ramp owns its tile: nothing else of the tiers is drawn on it
      if (pp.rdir[ti]) { const r2 = this._slopePx(D, q * 4, wx, wy, bay, P); TM[q] = r2 === 'tone' ? 1 : 0; continue; }
      // the pixel's own surface: the highest level it is inside
      let kp = lo;
      for (let k = hi; k > lo; k--) if (ins[k][col + r]) { kp = k; break; }
      // a mountain's own tile too: what its rock leaves bare is the ground it meets (its corners' blend, never the massif's tier)
      if (rcf) { const r2 = this._slopePx(D, q * 4, wx, wy, bay, P); TM[q] = r2 === 'tone' ? 1 : 0; if (r2 === true) continue; }
      else if (here >= 0 && !isWet(here)) { if (mcv) { if (TIER.TINT > 0) { const u = (cx + 0.5) / TL, v = (cy + 0.5) / TL, k = (mcv[0] * (1 - u) + mcv[1] * u) * (1 - v) + (mcv[2] * (1 - u) + mcv[3] * u) * v; if (k > 0) { const o = q * 4; D[o] = 255; D[o + 1] = 248; D[o + 2] = 214; D[o + 3] = Math.min(255, Math.round(TIER.TINT * 255 * k)); TM[q] = 1; } } } else tint(q, kp); }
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
              else if (dt < TIER.LIP) put(q, this._geoCol(P.rock[dt === 0 ? (bay < 0.6 ? 11 : 10) : 9]));
              else if (this._tex && TIER.ROCK_TEX) {
                const X = this._tex, row = Math.min(X.h - 1, Math.floor((dt - TIER.LIP) * X.h / Math.max(1, fh - TIER.LIP)));
                const xc = ((wx % X.w) + X.w) % X.w, o = (row * X.w + xc) * 3, o4 = q * 4;
                D[o4] = X.t[o]; D[o4 + 1] = X.t[o + 1]; D[o4 + 2] = X.t[o + 2]; D[o4 + 3] = 255;
                this._faceFx(D, q, wx, dt, fh, P);
                if (dF <= 2) dark(q, dF === 1 ? 0.45 : 0.25);                  // its wet or shadowed foot
              }
              else { put(q, P.rock[this._stone(wx, dt, dF, fh, bay)]); this._faceFx(D, q, wx, dt, fh, P); }
              drawn = true; if (dt >= TIER.LIP) faceN++;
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
              if (isWet(tOf(il))) { if (dR <= RW + 1) { put(q, this._geoCol(P.rock[dR === 1 ? 1 : dR <= RW ? 3 : (bay < 0.75 ? 8 : 6)])); drawn = true; } }
              else { const pb = this._pebble(wx, wy, TIER.BROW_ROCK * (1 - dR / (TIER.BROW_IN + 1)) * 1.6, 17); if (pb >= 0) { put(q, this._geoCol(P.rock[pb])); drawn = true; } }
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
            // an east or west drop is a rocky bank, the plateau's own edge seen side-on (never a standing slab)
            this._bankLv = kp - Math.min(1, (sw - dS + 1) / sw);
            this._bankW = sw; this._bankTop = sw - dS; this._bankFoot = dS - 1;
            this._bankPx(D, q * 4, Math.max(0, Math.min(1, 1 - (dS - 1) / sw)), side > 0 ? -1 : 1, 0, wx, wy, bay, P, 1);
            TM[q] = 0;
            drawn = true; faceN++;
          }
        }
        /* THE LIP'S STONES: the high ground near its edge is strewn with what weathers off it,
           thinning inland — under whatever stands there (a bush on the lip keeps its picture) */
        if (!drawn && rimD <= RM && dr >= tp) {
          // a shrub or two on the lip (where the grass holds on), a wildflower, then the stones weathered off it
          const sb = rimD >= 2 && rimD <= RM * 0.75 ? this._shrub(wx, wy, TIER.SHRUBS * (1 - rimD / (RM + 1)), 53) : null;
          if (sb === 'sh') { dark(q, 0.28); TM[q] = 1; drawn = true; }
          else if (sb) { put(q, sb); TM[q] = 1; drawn = true; }
          else {
            const fl = this._flower(wx, wy, TIER.FLOWERS * (1 - rimD / (RM + 1)), 57);
            if (fl) { put(q, fl); TM[q] = 1; drawn = true; }
            else { const pb = this._pebble(wx + 1, wy + 2, TIER.RIM_STONES * (1 - rimD / (RM + 1)), 41);
              if (pb >= 0) { put(q, this._geoCol(P.rock[pb])); TM[q] = 1; drawn = true; } }
          }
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
            } else if (!isWet(here) && dU <= DU) {
              // the talus at the foot (a boulder or two among it), a shrub rooted in it, a flower where it thins
              const sb = dU >= 3 ? this._shrub(wx, wy, TIER.SHRUBS * 0.8, 59) : null;
              if (sb === 'sh') { dark(q, 0.3); drawn = true; }
              else if (sb) { put(q, sb); drawn = true; }
              else if (dU <= TIER.SCREE_W) {
                const pb = this._pebble(wx, wy, TIER.SCREE * (1 - dU / (TIER.SCREE_W + 1)) * 1.4, 0);
                if (pb >= 0) { put(q, this._geoCol(P.rock[pb])); drawn = true; }
              }
              if (!drawn && dU > 4) { const fl = this._flower(wx, wy, TIER.FLOWERS, 61); if (fl) { put(q, fl); drawn = true; } }
            }
          }
          if (!drawn && !isWet(here) || (!drawn && isWet(here) && ok)) {
            // the cast shadow, south-east of the high ground, in two dithered steps
            const sx = TIER.SHADOW_X, sy = TIER.SHADOW_Y;
            const si = this._side(wx - sx, wy - sy, k, true, 0, 1);
            if (IN(wx - sx, wy - sy, k) && dropOK(si, ti) && rampTile(wx - sx, wy - sy) < 0 && !fromRamp) {
              const near = IN(wx - (sx >> 2), wy - (sy >> 2), k), mid = near || IN(wx - (sx >> 1), wy - (sy >> 1), k);
              dark(q, near ? TIER.SHADOW_A : mid ? TIER.SHADOW_A * (bay < 0.5 ? 0.72 : 0.58) : TIER.SHADOW_A * (bay < 0.5 ? 0.42 : 0.24));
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
    // A CLIFF THAT SHOWS NO FACE (a slope's shoulder, a corner the rock bends round) still stops every foot: it
    // wears an outcrop of the world's rock — a few boulders on its tile — so no rock is ever drawn as open ground
    // …but only where the tile meets no lower ground of its own: a cliff over a drop (its face may hang below its
    // tile's middle, or a sea cliff's be cut short by the shore) is the top of that drop, never a row of boulders
    if (here === T.CLIFF && faceN < 40) {
      let drop = false;
      for (const j of [ti + W, ti - 1, ti + 1, ti - W]) { const v = terr[j];
        if (v >= 0 && v !== T.RAMP && v !== T.MOUNTAIN && v !== T.CLIFF && pe[j] < pe[ti]) { drop = true; break; } }
      if (!drop) this._outcrop(D, TM, tx, ty, P);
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
  _rampPx(D, q, i, cx, wx, wy, bay, P) { return this._slopePx(D, q * 4, wx, wy, bay, P); },
  /* A SLOPE IS READ OFF THE ONE SMOOTHED SURFACE (hb), never its tile: the level at the pixel, its fraction between
     two tiers the place on the bank (the bank lies where the surface is between BANK_IN and 1 - BANK_IN of the way
     down), the surface's gradient its facing. The same on a slope's tile and on the ground two tiles round it, so the
     bank's outline is a smooth contour that curves round the slope's ends, never a tile's staircase. */
  _slopePx(D, o, wx, wy, bay, P) {
    const h = this._hS(wx, wy, 2) + (this._n2(wx, wy) - 0.5) * TIER.BANK_WANDER, G = 4;
    const gx = (this._hS(wx + G, wy, 2) - this._hS(wx - G, wy, 2)), gy = (this._hS(wx, wy + G, 2) - this._hS(wx, wy - G, 2));
    const top = Math.ceil(h - 1e-4), fr = top - h, BI = TIER.BANK_IN;
    this._bankLv = h;
    if (top > 0 && fr > BI && fr < 1 - BI && Math.hypot(gx, gy) > 0.02)
      { const gp = Math.hypot(gx, gy) / (2 * G); this._bankTop = (fr - BI) / gp; this._bankFoot = (1 - BI - fr) / gp; this._bankW = (1 - 2 * BI) / gp;
        return this._bankPx(D, o, (fr - BI) / (1 - 2 * BI), gx, gy, wx, wy, bay, P, 0); }
    if (TIER.TINT <= 0 || h <= 0) return false;
    D[o] = 255; D[o + 1] = 248; D[o + 2] = 214; D[o + 3] = Math.min(255, Math.round(TIER.TINT * 255 * h));
    return 'tone';
  },
  /* A BANK: the edge of the high ground where it is not a rock face the camera looks at — a walkable slope, and
     an east or west drop (build 266 — operator: the plateau's edges "just look like random rock formations").
     One continuous embankment round the plateau, laid OVER the ground in translucent strokes so the ground's own
     grass shows through: a lit lip along its brow, the bank in its own light (facing the sun in the north-west lit,
     facing away in shade), short hachures running down it on a lattice along the contour (an old map's way of
     drawing a slope, never a row of stones), a shade at its foot. `rocky` (an east or west CLIFF) carries grey
     scree streaks in the hachures and a little more shade: the same bank, too steep to climb. */
  _bankPx(D, o, s, gx, gy, wx, wy, bay, P, rocky) {
    const gl = Math.hypot(gx, gy) || 1, nx = gx / gl, ny = gy / gl;     // uphill
    const lt = (nx + ny) * 0.7071;                                       // >0 faces the sun (rises to the south-east)
    const along = wx * -ny + wy * nx;                                    // the contour's own coordinate
    const sp = TIER.HACH_SP, k = Math.floor(along / sp), fr = along - k * sp;
    const s0 = 0.1 + this._h(k, 77) * 0.22, s1 = 0.5 + this._h(k, 79) * 0.38;
    let c = null, a = 0;
    const dTop = this._bankTop != null ? this._bankTop : s * 24, dFoot = this._bankFoot != null ? this._bankFoot : (1 - s) * 24;
    this._bankTop = this._bankFoot = null;
    if (dTop < TIER.BANK_LIP) { c = [226, 234, 158]; a = TIER.BANK_LIT * (dTop < TIER.BANK_LIP * 0.5 ? 1 : 0.55); }
    else if (fr < 1 && s > s0 && s < s1 && this._h(k, 83) < TIER.HACH && this._bankW < 56) { c = rocky ? [70, 64, 58] : [12, 26, 8]; a = TIER.HACH_A * (rocky ? 1.25 : 1) * (lt < 0 ? 1 : 0.65); }
    else if (dFoot < TIER.BANK_TOE) { c = [8, 14, 6]; a = TIER.BANK_SHADE * (dFoot < TIER.BANK_TOE * 0.5 ? 1 : (bay < 0.5 ? 0.7 : 0.45)); }
    else {
      const sh = TIER.BANK_BODY * (0.6 + 0.4 * s) + (lt < 0 ? TIER.BANK_SHADE * Math.min(1, -lt * 1.4) * (0.55 + 0.45 * s) : 0);
      const li = lt > 0 ? TIER.BANK_LIT * 0.55 * Math.min(1, lt * 1.4) * (1 - s) : 0;
      if (sh > li) { c = [8, 14, 6]; a = sh; } else if (li > 0) { c = [250, 244, 196]; a = li; }
      if (rocky && this._h(Math.floor(wx / 2), Math.floor(wy / 2) + 311) < 0.06) { const pc = this._geoCol(P.rock[5 + ((this._h(wx, wy + 5) * 4) | 0)]); c = pc; a = 0.85; }
    }
    // the tier's tone under it, graded from the top's to the foot's
    const aT = Math.max(0, Math.min(1, TIER.TINT * this._bankLv));
    if (!c) c = [255, 248, 214], a = 0;
    const oa = a + aT * (1 - a);
    if (oa <= 0.004) return false;
    D[o] = Math.round((c[0] * a + 255 * aT * (1 - a)) / oa); D[o + 1] = Math.round((c[1] * a + 248 * aT * (1 - a)) / oa);
    D[o + 2] = Math.round((c[2] * a + 214 * aT * (1 - a)) / oa); D[o + 3] = Math.round(oa * 255);
    return true;
  },
  /* THE SLOPE UNDER A MAN'S FEET (R.climbPose): the once-smoothed surface's gradient at a tile point, in levels a
     tile (east, south) — 0 on a tier's flat, about 0.5-1 on a bank. Asked only of a world already painted. */
  slopeAt(x, y) {
    if (!S || !S.map || !S.map.tiered || !this._pp || this._prepFor !== S.map || !this._pp.h1) return null;
    const wx = x * 32, wy = y * 32, G = 8;
    return { gx: (this._hS(wx + G, wy, 2) - this._hS(wx - G, wy, 2)) * 32 / (2 * G), gy: (this._hS(wx, wy + G, 2) - this._hS(wx, wy - G, 2)) * 32 / (2 * G) };
  },
  // a smooth 2D value noise (two octaves, 0..1) in world px: the bank's outline wanders on it
  _n2(wx, wy) {
    const o = (S, k) => { const u = wx / S, v = wy / S, x0 = Math.floor(u), y0 = Math.floor(v); let fx = u - x0, fy = v - y0;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const a = this._h(x0 + k, y0), b = this._h(x0 + 1 + k, y0), c = this._h(x0 + k, y0 + 1), d = this._h(x0 + 1 + k, y0 + 1);
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; };
    return o(26, 401) * 0.7 + o(9, 733) * 0.3;
  },
  _hS(wx, wy, lin) {
    const W = CFG.W, H = CFG.H, hs = lin === 2 ? this._pp.h1 : lin ? this._pp.hb : this._pp.hs, u = wx / 32 - 0.5, v = wy / 32 - 0.5, x0 = Math.floor(u), y0 = Math.floor(v);
    let fx = u - x0, fy = v - y0; if (!lin) { fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); }
    const xa = x0 < 0 ? 0 : x0 >= W ? W - 1 : x0, xb = x0 + 1 >= W ? W - 1 : x0 + 1 < 0 ? 0 : x0 + 1, ya = y0 < 0 ? 0 : y0 >= H ? H - 1 : y0, yb = y0 + 1 >= H ? H - 1 : y0 + 1 < 0 ? 0 : y0 + 1;
    const a = hs[ya * W + xa], b = hs[ya * W + xb], c = hs[yb * W + xa], d = hs[yb * W + xb];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  },
  /* THE SLOPE'S LIGHT, from the one surface (Tiers._hS): its gradient against the sun in the north-west — facing away
     it stands in its own shade, facing the sun it is lit, the more the steeper — and the tier's tone over it graded
     from the top's to the foot's. Laid on a slope and on the ground round it alike, so no tile's edge shows. */
  _slopeLight(D, o, wx, wy, bay) {
    const h0 = this._hS(wx, wy), G = TIER.SLOPE_SPAN, gx = (this._hS(wx + G, wy, 1) - this._hS(wx - G, wy, 1)) * 16 / G, gy = (this._hS(wx, wy + G, 1) - this._hS(wx, wy - G, 1)) * 16 / G;
    // the bend of the surface: a brow is convex (lit, the grass at its lip dried), a toe concave (damp, in shade)
    const hc = this._hS(wx, wy, 1), lap = (this._hS(wx + G, wy, 1) + this._hS(wx - G, wy, 1) + this._hS(wx, wy + G, 1) + this._hS(wx, wy - G, 1) - 4 * hc) * 4;
    const lt = -(gx + gy) * 0.7071 + lap * TIER.CREST, dk = lt > 0;
    const sh = TIER.RAMP_SHADE * (bay < 0.5 ? 1 : 0.8) * Math.min(1, Math.abs(lt) * 2.2);
    const aT = Math.max(0, Math.min(1, TIER.TINT * h0));
    const aS = Math.min(1, dk ? sh : sh * 0.5), cs = dk ? [8, 12, 6] : [255, 244, 200];
    const oa = aS + aT * (1 - aS);
    if (oa <= 0.004) return false;
    D[o] = Math.round((cs[0] * aS + 255 * aT * (1 - aS)) / oa); D[o + 1] = Math.round((cs[1] * aS + 248 * aT * (1 - aS)) / oa);
    D[o + 2] = Math.round((cs[2] * aS + 214 * aT * (1 - aS)) / oa); D[o + 3] = Math.round(oa * 255);
    return true;
  },
  /* an outcrop on a tile: three to five boulders of the world's rock on a jittered ring about its middle, each lit
     from the north-west with a dark rim and a soft shadow to the south-east, a tuft at the foot of one */
  _outcrop(D, TM, tx, ty, P) {
    const n = 3 + ((this._h(tx * 5 + 1, ty * 7 + 3) * 3) | 0), B = [];
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2 + this._h(tx + k, ty * 3) * 1.4, rr = k === 0 ? 0 : 5 + this._h(tx * 3, ty + k) * 6;
      const rx = (k === 0 ? 6.5 : 4) + this._h(tx + 11 * k, ty + 3) * 2.5, ry = rx * (0.62 + this._h(tx, ty + 17 * k) * 0.22);
      B.push({ x: 16 + Math.cos(a) * rr, y: 17 + Math.sin(a) * rr * 0.8, rx, ry });
    }
    B.sort((a, b) => (a.y + a.ry) - (b.y + b.ry));
    for (let cy = 0; cy < 32; cy++) for (let cx = 0; cx < 32; cx++) {
      const q = cy * 32 + cx, o = q * 4; let col = null, sh = 0;
      for (const b of B) {
        const dx = (cx + 0.5 - b.x) / b.rx, dy = (cy + 0.5 - b.y) / b.ry, e = dx * dx + dy * dy;
        if (e <= 1) { const lit = dx + dy; col = this._geoCol(P.rock[e > 0.7 && lit > 0 ? 2 : lit < -0.8 ? 10 : lit < -0.2 ? 8 : lit < 0.5 ? 6 : 4]); sh = 0; }
        else { const sx = (cx + 0.5 - b.x - 2) / b.rx, sy = (cy + 0.5 - b.y - 2.5) / (b.ry * 0.8); if (sx * sx + sy * sy <= 1 && !col) sh = Math.max(sh, 0.3); }
      }
      if (col) { D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = 255; TM[q] = 0; }
      else if (sh) { if (D[o + 3] === 255) { D[o] *= 1 - sh; D[o + 1] *= 1 - sh; D[o + 2] *= 1 - sh; } else { D[o] = 8; D[o + 1] = 12; D[o + 2] = 6; D[o + 3] = Math.max(D[o + 3], (sh * 255) | 0); TM[q] = 0; } }
    }
  },
  // a slope's lit brow (the light laid over the tier's tone)
  _rampLit(D, o, a, t) {
    const aT = Math.max(0, Math.min(1, t)), oa = a + aT * (1 - a); if (oa <= 0) return;
    D[o] = Math.round((255 * a + 255 * aT * (1 - a)) / oa); D[o + 1] = Math.round((244 * a + 248 * aT * (1 - a)) / oa);
    D[o + 2] = Math.round((200 * a + 214 * aT * (1 - a)) / oa); D[o + 3] = Math.round(oa * 255);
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
