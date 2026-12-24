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

   TERRACES V7 (operator, on build 266: "I've tried several games and can't find any plateaus … Did
   we get rid of all rocky edges? That was working okay, in parts … the grassy slopes helped to mix
   things up … the grassy slopes just look like water logged grass. The shadows aren't clear enough"):
   rule 2 reads this way now — a plateau's edge over open ground is MOSTLY ROCK, its slopes mixed in
   (the south face the camera sees a slope about one time in three, a north drop a little more, a side
   least), and a knoll stands close to the seat on most worlds (NEAR), so the first screen shows one.

   THE PICTURE is the renderer's (Tiers.paint, from R.drawTile), and since v7 it is drawn from a
   TRACED line, never per tile: a south face of the DRAWN ROCK (js/tiers-rock.js, a PixelLab strip
   made against the shipped mountain kit and installed by tools/cliff-art.mjs; the procedural blocks
   stand in without it) filling the cliff tile, under a lit lip with grass hanging over it; a band of
   rock seen from above on an east or west drop; the crest's broken rock along a north drop; a hard
   shadow cast south-east onto the tier below; talus at the foot — and each tier a step lighter (a
   warm wash in the cache, so the tone steps exactly at the line). A slope is a worn way down through
   the rock. Every visual is a dial (TIER, the ?dev=1 Land bench's TIER group). */

const TIER = {
  /* --- the ring's rock: everything between a level's OUTER line (where the ground drops) and its INNER line
     (where a man can stand) is rock, so its width and a face's height are the ring's own — one tile, two on a
     tall wall (Tiers._deepen) — and each line wanders on noise of its own ---------------------------------- */
  WANDER: 2.5,         // px each traced line wanders either way along its normal (the painter's own noise)
  LINE_SMOOTH: 2,      // tiles a traced edge is eased over each way (a one-tile staircase reads as the slant it is)
  LEDGE_AT: 0.48,      // where a tall wall's ledge runs (a share of its rock, from the lip), wandering a few px
  OVERHANG: 0.6,       // share of columns where the top's grass hangs a px or two over the lip
  FACE_LIGHT: 0.1,     // the face lit at its top and darker toward its foot
  STRATA: 5,           // px between bedding seams in the procedural stone (the stand-in for the drawn rock)
  BLOCK: 11,           // px its blocks run, give or take half
  CRACKS: 0.12,        // share of blocks split by a dark crack
  ROCK_TEX: 1,         // 1: the faces and bands wear the drawn rock (js/tiers-rock.js); 0: the procedural stone
  /* v5 (operator, scoring v4: "layered cliff faces with natural rock strata, shading, and subtle erosion… greater
     geological variety between maps. Less is more") */
  GEO: -1,             // the world's rock: -1 by the seed; 0 granite, 1 sandstone, 2 limestone, 3 slate
  STRATA_W: 6,         // px a face's bedded layers run, give or take a third (each its own shade)
  GULLY: 1,            // erosion: how often a dark rain gully runs down a face (scaled by the rock)
  JOINT: 1,            // the face's vertical joints (its columns), how strongly they show…
  JOINT_SP: 13,        // …and how many px apart
  FACE_SHADE: 0.88,    // a face turned from the sun stands a step darker than the rock lying in it above
  LEDGE: 0.08,         // grass on the face's ledges (a band's top) — a few tufts, never a hedge
  /* v8 (operator, v8: "cliff faces … exposed bedrock beneath the landmass, not constructed retaining walls … vary
     cliff-face height, thickness, rock formations, and exposed geological layers … eliminate repetitive horizontal
     contour lines and obvious procedural patterns") */
  BEDROCK: 1,          // 1: faces and sides are bedrock between its joints (Tiers._bedrock, _rockIx); 0: v7's courses of the drawn rock
  JOINT_W: 15,         // px across a joint's noise cell: the rock's masses between its cracks run about twice this wide…
  JOINT_H: 58,         // …and its cells this far down (the joints run down the face, wandering)
  JOINT_WANDER: 18,    // px a joint meanders sideways as it runs down
  RELIEF_J: 1,         // how strongly a mass between joints turns its sides to the light
  RELIEF_B: 2.2,       // how strongly the broad buttresses and recesses do
  RELIEF_F: 0.7,       // …and the finer joints between them
  CRACK: 0.5,          // share of the joints' run that is an open crack (the rest only a turn of the light)
  STRATA_K: 1,         // how often sedimentary rock shows a parting of its beds (the world's geology scales it)
  BED_H: 13,           // px deep a bed of that rock runs
  LIP_BITE: 0.32,      // the share of a face's height its lip is worn back at most, in broad saddles (the top's grass comes down there)
  TALUS: 13,           // px of scree heaped at a face's foot at most (most under a saddle)
  STREAK: 0.18,        // share of 9 px runs of a face with a dark stain run down from the lip
  LICHEN: 0.19,         // share of facets with lichen on them (a little greener)
  SIDE_VARY: 5,        // px an east or west drop's strip of face swells and narrows along its run (v9: 8 → 5, more even)
  // --- the other edges, seen from above (the ring's rock: what cannot be walked looks like rock) ---
  EDGE_THIN: 1,        // 1: an edge the camera cannot look into is the top running out to the drop (a strip of face at a side,
                       // a lit rim and a crease at a north drop: Tiers._edgePx); 0: the ring's rock seen from above (v7)
  SIDE_FACE: 13,       // px of an east or west drop's face (seen nearly edge-on: a strip of rock at the drop)… (v9: 10 → 13, a wall you can see)
  SIDE_LIT: 0.12,      // …a side facing west catches the sun (the light is from the upper left)…
  SIDE_SHADE: 0.26,    // …one facing east stands in its own shade
  SIDE_SHADE_K: 0.45,  // (v8) …of which the bedrock strip takes this share (as dark as a south face, never a black crack)
  NORTH_LIT: 0.14,     // the crest along a north drop (the camera cannot see that face) faces the sun
  /* (v9) EVERY EDGE THAT CANNOT BE CLIMBED SHOWS ITS ROCK (the operator, on v8: "There should be a visible plateau wall
     if you can't climb … the back where the design isn't uniform and consistent"): the back of a plateau is a rim of
     bedrock along the whole drop — its top in the sun, a dark crease where it falls away — never a faint shade that
     comes and goes; and where an edge meets a slope its rock TAPERS into it (a face shortening over a heap of talus, a
     side's strip and the rim narrowing to nothing) instead of stopping in a cut */
  CREST_DROP: 1,       // (v9) 1: a crest only where its drop is rock, never where the nearest drop is a side's that is not
  NORTH_BAND: 7,       // px of rock along a north drop (its width wandering by NORTH_VARY)…
  NORTH_VARY: 3,
  TAPER: 30,           // px from a slope over which a wall, a side's strip or the rim tapers into it…
  TAPER_MIN: 0.12,     // …a face keeping this share of its height at the slope's edge, the rest heaped talus
  TAPER_TALUS: 0.55,   // the talus heaped below a tapered face (the stones' density at the wall's new foot)
  CREST_LIT: 0.1,      // the ring's rock seen from above (behind a face, a side or a crest): in the sun, lighter than a face
  LIP_A: 0.4,          // the top's lit edge: a px of light along the grass where the rock begins
  // --- the tier below --------------------------------------------------------
  SHADOW_X: 10,        // the cast shadow's reach south-east of the plateau (px)…
  SHADOW_Y: 16,
  SHADOW_X2: 19,       // …and a tall wall's (its shadow as long as it is high)
  SHADOW_Y2: 30,
  SHADOW_A: 0.5,       // its darkness (a hard edge and one dithered step)
  SHADOW_W: 0.14,       // (v8) its darkness on the water at its deepest (soft, fading out over the water)
  AO: 0.42,            // the contact shade in the two px at a face's foot
  SCREE: 0.42,         // talus at the foot of a face (thicker under a gully)…
  SCREE_W: 12,          // …over this many px below the foot
  RIM_STONES: 0.04,    // stones weathered off the edge, strewn on the top near it…
  RIM_SPAN: 10,        // …over this many px inland, thinning
  // --- slopes: a worn way through the rock — walked, never built on ---------------------
  RAMP_TOE: 8,         // px a slope runs on onto the low ground below it (rounding off at its ends)
  SLOPE_Z: 40,         // px a tier stands for the slopes' light (Tiers._field: steeper reads darker or brighter)
  SLOPE_EASE: 2,       // passes of easing at a slope's brow and toe (each about a cell, 8 px)
  SLOPE_FADE: 3,       // (v8) cells (8 px) past the pass its light and bend fade out over (never a smudge on the ground)
  SLOPE_BEND: 0.05,    // the bend (per cell) at which the brow's light and the toe's shade are at their fullest
  SLOPE_STEP: 0.035,   // (v7c; v8 finer — the coarser steps stood as bands across a slope) the slope's light in steps this far apart (an ordered dither between): never a smooth stain
  TERRACE_N: 0,        // (v8: none — they read as contour lines) terracettes (the ledges a grassy slope wears along its contours) per level of rise; 0 none
  TERRACE_W: 0.13,     // …each riser's share of the gap between two
  TERRACE_A: 0.2,      // …their darkness (the lit lip above at half that)
  RAMP_SHADE: 0.34,    // a slope falling south or east in its own shade (a deeper, warmer green — never a cool grey:
                       // that read as wet ground)…
  RAMP_LIT: 0.18,      // …one falling north or west in the light (both most down its steep middle) — (v9) in a warm
                       // sunlit green (RAMP_LIT_C), never the cream wash that read as a pale haze on the grass
  RAMP_LIT_C: [214, 230, 132],
  RAMP_BROW: 0.12,     // the slope's brow (its convex top) catching the light…
  RAMP_FOOT: 0.2,      // …and its foot (the concave toe) in shade
  RAMP_MARGIN: 14,     // px a pass's ground reaches into the shoulders beside it (the rock's ragged end decides)
  RAMP_TRACK: 0,       // a worn way down a pass's middle (0: none — the earth read as a mud patch)
  RAMP_STONES: 0.16,   // stones crumbled from the rock beside a pass, strewn along its margins and toward its foot
  RAMP_STEP: 6,        // px between a slope's terracettes (the little steps grazing wears across a grassy bank)…
  RAMP_TERR: 0,        // …and how strongly they show (0: none — dashed across a pass they read as a crossing)
  RAMP_GRAVEL: 0.08,   // stones toward a slope's foot
  RAMP_ROAD: 0,        // 1: the road painter's worn track down a slope (js/roads.js)
  UPHILL: 0.72,        // a man's pace walking up a slope's tile (Units.followPath)…
  DOWNHILL: 0.9,       // …and coming down it
  // --- tone (both renderers: a wash in the cache, so it steps at the painter's own tier line) ---
  TINT: 0.15,         // per tier: the ground a little lighter (v8: faint, and patchy — TINT_PATCH — so a top is the land's own grass)
  TINT_PATCH: 0.46,     // how much the tint swells and fades over the top (in broad patches a few tiles across)
  APRON_UP: 2.4,       // on raised ground a mountain's talus apron reads this many times as far away (it stays at the range's foot)
  // --- the high ground's own ground, in the V4/V5 core (F.tb): rocky and bare, most at its edge ---
  BARREN: 1,           // 1: a plateau's ground is barren (the core dries it, opens bare soil and stone in it)
  BARREN_BASE: 0.04,   // how barren a tier is everywhere…
  BARREN_FADE: 2.5,    // …and over how many tiles from its edge it eases to that (the edge is the barest)
  BARREN_DRY: 0.3,    // the core: how much drier the grass grows at the barest…
  BARREN_CAP: 0.22,
  DRY_WOOD: [0.25, 0.5],   // (v9) the dry wood from this far toward the dry ramp, wholly past the second (noteGround)   // …but never more than this much further toward the dry grass than the land round it (v9)
  TOP_STEP: 0.04,     // (v9, V5) a top's moisture is held to the low ground's round it, less this step…
  TOP_ARID: 0.1,      // …and this much more on the driest plateau (Tiers.aridity): a step drier, never a biome apart
  BARREN_GEO: 0.05,    // …and how much more bare soil and stone breaks through
  // --- tone in the V4/V5 core (F.tz): off — the core blends per tile, a soft square at each step
  CORE_LIFT: 0,        // per tier: the grass a little lighter…
  CORE_DRY: 0,         // …and drier (toward the dry grass ramp)
};

const Tiers = {
  KEY: 'neo-tiers',
  SEAT_R: 6,           // tiles kept flat round each seat's hall (one tier, no cliff, no ramp) — v7: 6 (9 put every
                       // plateau past the first screen; at 6 the knoll north of the town shows its wall at the top of a
                       // phone's opening view, the hall's clearing still a dozen tiles across)
  RAMP_EVERY: 11,      // a pass for every this many tiles of face between two tier regions (at least one)
  RAMP_W: [2, 4],      // a pass's width in tiles
  BEND: 1.3,           // tiles a plateau's edge steps either way, every few tiles (its face never runs dead level)
  KNOLL_WARP: 1.1,     // (v8) how far a knoll's outline is pushed about by a slow field, as a share of its radius
  GNAW: 1.6,           // (v8) bays gnawed into a medium feature's edge (fewer on a small one, more on a large)…
  GNAW_D: 3.4,         // …each about this many tiles deep…
  GNAW_W: 1.75,        // …and this many tiles either side of its line at its mouth, narrowing as it goes in
  SPAN_MAX: 0.55,      // (v8) a plateau round a mountain spans at most this share of the board (laid again smaller past it)
  /* THE EDGE (v7): the chance a straight stretch of a plateau's edge (three tiles or more over open ground) has
     a slope of two to four tiles cut into it, by the way it falls: s the face the camera sees (mostly a wall),
     n a drop facing north, side one facing east or west (operator, scoring v3: "slopes make a lot more sense on
     the sides that face the greenery and cliffs make more sense in smaller sections, along the water, around
     mountains") */
  EDGE: { s: 0.35, n: 0.8, side: 0.6 },   // (v8: more slopes on the sides and backs — the walls broken by gradual ground)
  EDGE_LEAN: [1, 1.35, 1, 0.7, 0.75],   // (v10) EDGE's chances times this, by the top's geology: -, grass, dry, coast, mountain
  CLIFF_MAX: 12,       // tiles a stretch of rock over open ground runs before a slope is always cut in it
  FACE_CUT: 8,         // (v7b) the shortest stretch of the face the camera sees that a slope is ever cut into
  SOUTH_ROOM: 4,       // (v7b) rows kept low along the board's south edge: a plateau's face is never laid off the board
  DEEP: 1,             // 1: the face the camera sees stands two tiles tall (Tiers._deepen)
  THIN: 0.15,          // the share of woods and bushes a plateau's barest ground loses (js/map.js, Tiers.thin)
  THIN_FLOOR: 0.5,    // (v8) …and at least this share of it anywhere up there: the barren look is faint now, the vegetation still restrained
  THIN_DRY: 3,         // (v10) …times this on a dry top (Tiers.character): a few struggling trees, never a busy stand
  THIN_COAST: 1.8,     // …and this on a windswept coast
  /* (v10) THE HIGH GROUND SEES FARTHER (operator, v10: "Strategic elevated positions and sightlines, where compatible
     with existing combat systems"; the proposal's lowest-risk rule): a unit or a finished building standing on raised
     ground (never a slope) lights HIGH_SIGHT more tiles of the fog round it — both tribes alike (G.updateVisibility,
     AI.updateVision and its glance). A flat world answers 0 everywhere. A WATCHTOWER UP THERE SEES HIGH_TOWER
     (build 289 — the operator: "All units on plateaus should be able to see an extra tile further.
     Towers should be able to see two tiles further"), and so do the bows on its platform; what
     they see they may shoot, inside their own doubled reach (Lookout.sightOf's rule). */
  HIGH_SIGHT: 1,
  HIGH_TOWER: 2,
  sightUp(x, y, tower) { const n = tower ? this.HIGH_TOWER : this.HIGH_SIGHT; return n > 0 && this.onHigh(x, y) ? n : 0; },
  // standing on a plateau's top: raised ground, never the slope up to it
  onHigh(x, y) { const h = this.heightAt(x, y); return h > 0 && h === Math.floor(h); },
  /* how high the ground stands under a point, in tiers: a slope half a tier under the top it
     climbs to, water and a flat world 0 */
  heightAt(x, y) {
    if (typeof S === 'undefined' || !S || !S.map || !S.map.tiered || !S.map.elev) return 0;
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= CFG.W || y >= CFG.H) return 0;
    const i = y * CFG.W + x, e = S.map.elev, k = typeof e === 'string' ? e.charCodeAt(i) - 48 : e[i], t = S.map.terrain[i];
    if (!(k > 0) || t === T.WATER || t === T.MOAT) return 0;
    return t === T.RAMP ? k - 0.5 : k;
  },
  /* THE HIGH GROUND SHOOTS DOWN (build 289 — the operator: "When ranged military units are on a
     plateau (archers, horse archers, and siege), if they shoot at people off the plateau, turn
     their arrows or material they're shooting red, and increase hit points by 25% against the
     units down below. This goes the same for the enemy village"): a shot loosed from a plateau's
     top at anything standing lower — a man, a hull, a wall, a man still climbing the slope —
     lands HIGH_SHOT of its blow, whoever looses it: a bow, a rider's, an engine, the rival's
     tower. Combat.highShot asks it where every shot is loosed; the picture reads the shot's `hi`.
     Never level with the top, never up at it, never from the slope. */
  HIGH_SHOT: 1.25,
  shotMult(x1, y1, x2, y2) { return this.HIGH_SHOT > 1 && this.onHigh(x1, y1) && this.heightAt(x2, y2) < this.heightAt(x1, y1) ? this.HIGH_SHOT : 1; },
  /* WHO GETS THEM. ?tiers=1 / ?tiers=0 choose for this device (remembered until
     ?tiers=auto), ?tiers=all terraces EVERY world that can take them (a tester's
     link); otherwise the live game does (CFG.TIERS.ON, build 277) and so does a test
     page (TEST). AN AUTOMATED BROWSER ASKS (navigator.webdriver, the journey's rule):
     off the test page it founds flat worlds unless a link above chose, so every
     contract that measures a fixed seed's world measures the world it was written
     against. Read when a world is FOUNDED: a loaded world keeps the elevation its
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
    let bot = false;
    try { bot = !!navigator.webdriver; } catch (e) {}
    if (C.ON && !bot) return 'on';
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
  NEAR: { calm: 1, moderate: 1, hard: 1 },     // v7: every world tries for a knoll by the town (none showed, and nobody found one)
  MESA_DRY: 8,           // tiles of dry ground a seat needs round it to stand on a mesa (its flat top reaches this, less a beach and a
                         // slope: 3.2) — v7: 8, so the top holds a ring of the town round its hall (5.5 left a top of 2.3 tiles)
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
    const ctx = { W, H, N, t, water, mtn, seats, rnd, vn, fbm, landform: o.landform, seed: o.seed, lf: (o.landform || 'valley') + ':' + (o.variant || 'classic') };
    const tier = new Uint8Array(N);
    const base = typeof CFG !== 'undefined' && CFG.baseMode ? CFG.baseMode(o.mode) : o.mode;
    // the later attempts lay less (a world whose passes would not join tries something simpler)
    const lean = attempt >= 3;
    ctx.lean = lean;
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
    dbg.unpinched = this._unpinch(tier, ctx);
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
      // a pocket the pass raised beside a mountain lifts the rock with it (never a mountain in a pit)
      this._mtnTier(tier, mtn, W, H);
      this._cliffs(t, tier, W, H, water, mtn);
      this._notchRock(t, tier, ctx);
      this._edges(t, tier, ctx, choked ? this._seatRim(t, tier, ctx) : null);
      this._re = choked ? this.RAMP_EVERY * 3 : this.RAMP_EVERY;
      if (!this._ramps(t, tier, W, H, water, mtn, rnd, seats)) { dbg.fail = 'ramps'; return null; }
      dbg.deep = this._deepen(t, tier, ctx);
      dbg.stubs = this._noStubs(t, tier, ctx);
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
  /* (v8) A PLATEAU IS ERODED, NOT CUT OUT (operator, the v8 brief: "irregular, naturally eroded plateau outlines rather
     than geometric or rectangular shapes"): once a feature is laid, the water that carved it has its say — a few
     re-entrant bays gnawed into its edge, each a tongue of low ground a few tiles deep, narrowing and wandering as it
     goes in (a short wall at its head, its sides the slopes down into it), mostly on the sides the camera sees. Never
     into a seat's clearing, never leaving the feature in pieces or without its core (a bay that would is not cut).
     cells: the feature's tiles at level lvl; returns the tiles cut (they drop to lvl - 1) */
  _gnaw(tier, cells, ctx, lvl, n) {
    const { W, H, N, rnd, seats } = ctx, R = this.SEAT_R, cutAll = [];
    if (!n || cells.length < 30) return cutAll;
    const inF = new Uint8Array(N); for (const i of cells) inF[i] = 1;
    let live = cells.slice();
    const core0 = this._core(cells, ctx), coreMin = Math.max(14, Math.round(core0 * 0.66));
    if (core0 < 26) return cutAll;                                 // a small feature keeps its shape (a bay would leave it all edge)
    for (let k = 0, bit = 0; k < n * 5 && bit < n; k++) {
      let cx = 0, cy = 0; for (const i of live) { cx += i % W; cy += (i / W) | 0; } cx = cx / live.length + 0.5; cy = cy / live.length + 0.5;
      const edge = live.filter(i => !inF[i - 1] || !inF[i + 1] || !inF[i - W] || !inF[i + W]);
      if (!edge.length) break;
      const m = edge[(rnd() * edge.length) | 0], mx = m % W + 0.5, my = ((m / W) | 0) + 0.5;
      let dx = cx - mx, dy = cy - my; const dl = Math.hypot(dx, dy); if (dl < 3.2) continue;
      dx /= dl; dy /= dl;
      if (dy > 0.55 && rnd() < 0.8) continue;                     // seldom from the north (a bay there hides behind the top)
      const a0 = (rnd() - 0.5) * 0.9, ca = Math.cos(a0), sa = Math.sin(a0), ux = dx * ca - dy * sa, uy = dx * sa + dy * ca;
      const depth = Math.min(dl * 0.42, this.GNAW_D * (0.6 + rnd() * 0.8)), w0 = this.GNAW_W * (0.85 + rnd() * 0.4), ph = rnd() * 6.28;
      const cut = new Set();
      for (let st = -1.2; st <= depth; st += 0.35) {
        const lat = Math.sin(ph + st * 0.85) * 0.6, px = mx + ux * st - uy * lat, py = my + uy * st + ux * lat;
        const w = Math.max(1.2, w0 * (1 - 0.4 * Math.max(0, st) / Math.max(1, depth)));
        for (let y = Math.floor(py - w - 1); y <= Math.ceil(py + w + 1); y++) for (let x = Math.floor(px - w - 1); x <= Math.ceil(px + w + 1); x++) {
          if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const j = y * W + x;
          if (!inF[j] || Math.hypot(x + 0.5 - px, y + 0.5 - py) > w) continue;
          if (seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 1.2)) continue;
          cut.add(j);
        }
      }
      if (cut.size < 5) continue;
      // what is left must hold together and keep its core: the largest piece (4-connected) carries on, crumbs go too
      const rest = live.filter(i => !cut.has(i)), m2 = new Uint8Array(N); for (const i of rest) m2[i] = 1;
      const lab = new Int32Array(N).fill(-1); let best = -1, bestN = 0;
      for (const i0 of rest) { if (lab[i0] >= 0) continue; const q = [i0]; lab[i0] = i0;
        for (let h = 0; h < q.length; h++) { const c = q[h]; for (const j of [c - 1, c + 1, c - W, c + W]) if (m2[j] && lab[j] < 0) { lab[j] = i0; q.push(j); } }
        if (q.length > bestN) { bestN = q.length; best = i0; } }
      if (bestN < rest.length * 0.9) continue;
      let kept = rest.filter(i => lab[i] === best);
      // no spur left between two bays too thin to stand on (its rock rims would meet: a line of rock) — what an
      // opening a little wider than the cleaning's takes away goes with the bay
      { const mk = new Uint8Array(N); for (const i of kept) mk[i] = 1; const e = this.erode(mk, W, H, 2.1, ctx.mtn), d = this.dist(e, W, H); kept = kept.filter(i => d[i] <= 2.11); }
      if (kept.length < 24 || this._core(kept, ctx) < coreMin) continue;
      for (const i of live) if (!kept.includes(i)) { inF[i] = 0; tier[i] = lvl - 1; cutAll.push(i); }
      live = kept; bit++;
    }
    if (this.last) { this.last.gnawed = (this.last.gnawed || 0) + cutAll.length; this.last.bays = (this.last.bays || 0) + (cutAll.length ? 1 : 0); }
    return cutAll;
  },
  /* A PLATEAU ROUND THE ROCK: every tile within its reach of the massif, the reach
     full to the south (the face the camera sees), a little less beside it and none
     north (a rim there was all edge: a line of rock behind the range), wandering on a slow field and
     bent a tile or so either way. Never on the water (its shore is then a cliff
     over it), never in a seat's clearing, never over ground another feature took;
     only what joins the rock is kept. A large one carries a second step against
     its rock where the world allows two. */
  // how many bays a feature of size sz has gnawed into it (a few, never none on a big one)
  _gnawN(sz, ctx) { const r = ctx.rnd(), b = this.GNAW; return sz === 's' ? 0 : Math.max(0, Math.round(b * (sz === 'm' ? 1 : 1.6) + (r - 0.5) * 1.2)); },
  /* (v8) TWO PLATEAUS STAND APART: a feature is laid two tiles clear of the high ground laid before it, so two never
     touch — touching, they fused into one area (a ridge across the land) or met at a corner (a junction of rock with
     no drop to draw, a square slab seen from above). Between them a valley a man can walk. */
  _nearHigh(tier, ctx, r) {
    const { W, H, N } = ctx, out = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (!tier[i]) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) out[yy * W + xx] = 1; } }
    for (let i = 0; i < N; i++) if (tier[i]) out[i] = 0;
    return out;
  },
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
      let got = this._plateauAt(tier, own, d, x0, x1, y0, y1, top, bot, r, s, ctx, P, sz);
      // (v8) never across most of a small board: a plateau that spans more than half of it is laid again smaller
      for (let shrink = 0; got && shrink < 3 && this._span(got, W) > this.SPAN_MAX; shrink++) {
        for (const i of got) tier[i] = 0;
        got = this._plateauAt(tier, own, d, x0, x1, y0, y1, top, bot, r * Math.pow(0.78, shrink + 1), s, ctx, P, sz);
      }
      if (got && this._span(got, W) > this.SPAN_MAX) { for (const i of got) tier[i] = 0; got = null; }
      if (got) return true;
    }
    return false;
  },
  _span(cells, W) { let x0 = W, x1 = 0, y0 = W, y1 = 0; for (const i of cells) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return Math.max(x1 - x0 + 1, y1 - y0 + 1) / W; },
  _plateauAt(tier, own, d, x0, x1, y0, y1, top, bot, r, s, ctx, P, sz) {
    const { W, H, N, water, mtn, seats, fbm } = ctx, R = this.SEAT_R;
    const M = Math.ceil(r * 1.5) + 2, reachAt = new Float32Array(N), laid = [], apart = this._nearHigh(tier, ctx, 2);
    for (let y = Math.max(1, y0 - M); y <= Math.min(H - 1 - this.SOUTH_ROOM, y1 + M); y++) for (let x = Math.max(1, x0 - M); x <= Math.min(W - 2, x1 + M); x++) {
      const i = y * W + x; if (water[i] || mtn[i] || tier[i] || apart[i] || d[i] > r * 1.5 + 1) continue;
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
    if (n < 16 || this._core(kept, ctx) < 10) { for (const i of kept) tier[i] = 0; return null; }
    for (const i of this._gnaw(tier, kept, ctx, 1, this._gnawN(sz, ctx))) keep[i] = 0;
    if (sz === 'l' && P.max >= 2) for (const i of laid) {
      if (!keep[i] || d[i] > reachAt[i] * 0.42) continue; const x = i % W, y = (i / W) | 0;
      // a step of its own inside the first, never straight down to the low ground (a double drop is a wall)
      let ring = true; for (let dy = -2; dy <= 2 && ring; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * W + dx; if (!mtn[j] && !keep[j]) { ring = false; break; } }
      if (!ring) continue;
      if (seats.some(q2 => Math.hypot(x + 0.5 - q2.x, y + 0.5 - q2.y) < R + 3)) continue;
      tier[i] = 2;
    }
    return laid.filter(i => tier[i]);
  },
  /* A KNOLL: a mesa on open ground — an oval, turned any way, its outline wandering
     — clear of the rock, of other high ground, of a seat's clearing, and touching
     the water at no more than a few tiles. A large one may carry a second step. */
  _knoll(tier, ctx, P, sz, near, relax) {
    const { W, H, N, water, mtn, seats, fbm, rnd } = ctx, R = this.SEAT_R;
    const [r0, r1] = this.SIZES[sz], rk = r0 + (r1 - r0) * rnd() + 0.8, s = 61 + ((rnd() * 60) | 0);
    let clipR = R + 0.6;
    for (let tr = 0; tr < (near ? 72 : 30); tr++) {
      const M = rk * 1.4 + 3;
      let cx = M + rnd() * (W - 2 * M), cy = M + rnd() * (H - 2 * M);
      const a = rk * (0.85 + 0.45 * rnd()), b = rk * (0.6 + 0.35 * rnd()), th = rnd() * Math.PI, co = Math.cos(th), si = Math.sin(th);
      /* close to a seat: just past its clearing, by construction (v7: its nearest edge R + 0.6..1.8 from the hall —
         the old look kept a band 2.6 tiles past the knoll out of the clearing, and 53 worlds in 57 found no spot), at
         first to the north (its wall, the face the camera sees, then looks at the town and stands at the top of a
         phone's opening view), then round the compass toward the south, a turn at a time — a town near the top of
         the map finds its knoll to a side within a few tries — and it may stop at a shore (lake and island towns) */
      if (near) {
        const NEAR_DIRS = [Math.PI, 0.45, -0.45, Math.PI - 0.45, Math.PI + 0.45, 0.9, -0.9, Math.PI - 0.9, Math.PI + 0.9, 1.4, -1.4], t2 = tr - 12;
        const an = tr < 12 ? -Math.PI / 2 + (rnd() - 0.5) * 0.9
          : -Math.PI / 2 + (t2 < 30 ? NEAR_DIRS[t2 % NEAR_DIRS.length] + (rnd() - 0.5) * 0.5 : rnd() * Math.PI * 2);
        const ux = -Math.cos(an), uy = -Math.sin(an);                       // from the knoll's middle toward the town
        const sup = Math.hypot(a * (ux * co + uy * si), b * (-ux * si + uy * co));   // how far its rim reaches that way
        // north or south of the hall it may come a tile nearer (a phone held upright sees seven tiles across but
        // twelve up and down: a knoll to the side of the town was never on the opening screen)
        clipR = Math.abs(Math.sin(an)) > 0.64 && tr < 60 && !ctx.lean ? R - 0.4 : R + 0.6;
        const dd = clipR + sup * 1.08 + rnd() * 0.8;
        cx = near.x + Math.cos(an) * dd; cy = near.y + Math.sin(an) * dd;
        // it may run up to the board's rim (the rim keeps no cliff along the black) — the open knolls' margin of
        // 9-11 tiles turned away every knoll north of a town near the top of the map
        const M2 = rk * 0.55 + 2;
        if (cx < M2 || cy < M2 || cx > W - M2 || cy > H - M2) continue;
      } else if (cx < M || cy < M) return false;
      const cells = []; let ok = true, wet = 0, clip = 0;
      for (let y = Math.max(1, Math.floor(cy - M)); y <= Math.min(H - 1 - this.SOUTH_ROOM, Math.ceil(cy + M)) && ok; y++) for (let x = Math.max(1, Math.floor(cx - M)); x <= Math.min(W - 2, Math.ceil(cx + M)); x++) {
        // (v8) its outline warped by a slow field (lobes and hollows, never an oval drawn with a compass)
        const wa = rk * this.KNOLL_WARP, dx = x + 0.5 - cx + (fbm(x / 3.4, y / 3.4, s + 7) - 0.5) * wa, dy = y + 0.5 - cy + (fbm(x / 3.4, y / 3.4, s + 11) - 0.5) * wa;
        const u = (dx * co + dy * si) / a, v = (-dx * si + dy * co) / b;
        const qd = Math.sqrt(u * u + v * v), lim = 1 + (fbm(x / 3, y / 3, s) - 0.5) * 0.7 + (fbm(x / 1.8, y / 1.8, s + 3) - 0.5) * this.BEND / rk;
        if (qd > lim + 2.6 / rk) continue;
        const i = y * W + x;
        // the band round it keeps off the rock, other high ground and every seat's clearing (the near seat's own
        // clearing only for the knoll itself: its band is the open ground at the clearing's edge)
        if (near && mtn[i]) continue;   // the near knoll may lean on a mountain (it takes the knoll's top: Tiers._mtnTier)
        if (mtn[i] || tier[i] || seats.some(q => q !== near && Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + (relax ? 1.2 : 3))) { ok = false; break; }
        if (qd > lim) continue;
        // the near knoll stops at the clearing's edge (a few of its cells cut there, never the knoll refused)
        if (near && Math.hypot(x + 0.5 - near.x, y + 0.5 - near.y) < clipR) { clip++; continue; }
        if (water[i]) { wet++; continue; }
        if (water[i - 1] || water[i + 1] || water[i - W] || water[i + W]) continue;   // a beach under it
        cells.push({ i, qd: qd / lim });
      }
      if (!ok || wet > (relax ? 40 : near ? 30 : 6) || clip > cells.length * 0.2 || cells.length < 18 || this._core(cells.map(c => c.i), ctx) < 10) continue;
      for (const c of cells) tier[c.i] = 1;
      this._gnaw(tier, cells.map(c => c.i), ctx, 1, this._gnawN(sz, ctx));
      if (sz === 'l' && P.max >= 2 && rnd() < 0.55) for (const c of cells) if (c.qd < 0.45 && tier[c.i] === 1) tier[c.i] = 2;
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
    // (v7b) its face — the wall the camera sees, the whole look of a town on high ground — must stand on the board
    if (seat.y + R + 3 > H - this.SOUTH_ROOM) return false;
    const wsrc = new Uint8Array(N); for (let i = 0; i < N; i++) wsrc[i] = water[i];
    const wd = this.dist(wsrc, W, H);
    const other = seats.filter(q => q !== seat), r = R + 2.5 + rnd() * 2.5, s = 141 + ((rnd() * 40) | 0);
    const M = Math.ceil(r + 3), laid = [];
    for (let y = Math.max(1, Math.floor(seat.y - M)); y <= Math.min(H - 2, seat.y + M); y++) for (let x = Math.max(1, Math.floor(seat.x - M)); x <= Math.min(W - 2, seat.x + M); x++) {
      const i = y * W + x, dd = Math.hypot(x + 0.5 - seat.x, y + 0.5 - seat.y);
      const reach = r + (fbm(x / 4.5, y / 4.5, s) - 0.5) * 3.2 + (fbm(x / 2.2, y / 2.2, s + 2) - 0.5) * this.BEND;
      // (v8) it stands back from the water by a wandering margin (a ruled distance from the shore drew a straight wall)
      if (dd > reach || water[i] || wd[i] < 2 + 1.8 * fbm(x / 2.4, y / 2.4, s + 9) || y > H - 1 - this.SOUTH_ROOM) continue;   // a beach under it (its docks' way onto the water)
      if (other.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < R + 3)) { for (const j of laid) tier[j] = 0; return false; }
      if (!mtn[i] && !tier[i]) { tier[i] = 1; laid.push(i); }
    }
    if (laid.length < 60) { for (const j of laid) tier[j] = 0; return false; }
    this._gnaw(tier, laid, ctx, 1, this._gnawN('m', ctx));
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
      // (v7b) the water south of it most of all: the bluff's cliff then faces the camera (a cliff facing north is a line)
      cands.push({ i, x, y, wx, wy, sc: ex + rnd() * 0.25 + (wy > 0 ? 0.4 : wy < 0 ? -0.3 : 0) });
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
      const cells = []; let bad = false; const apart = this._nearHigh(tier, ctx, 2);
      for (let y = Math.max(2, Math.floor(oy - 7)); y <= Math.min(H - 1 - this.SOUTH_ROOM, oy + 7) && !bad; y++) for (let x = Math.max(2, Math.floor(ox - 7)); x <= Math.min(W - 3, ox + 7); x++) {
        const dx = x + 0.5 - ox, dy = y + 0.5 - oy, u = dx * -ny + dy * nx, v = dx * nx + dy * ny;     // along the shore, inland
        const lim = 1 + (fbm(x / 2.6, y / 2.6, s) - 0.5) * 0.7;
        if ((u / ax) * (u / ax) + (Math.max(v, -0.5) / ay) * (Math.max(v, -0.5) / ay) > lim * lim) continue;
        const i = y * W + x; if (water[i]) continue;
        if (mtn[i] || tier[i] || apart[i]) { bad = true; break; }
        cells.push(i);
      }
      if (bad || cells.length < 16 || this._core(cells, ctx) < 10) continue;
      for (const i of cells) tier[i] = 1;
      placed.push(c); n++;
    }
    return n;
  },
  // each seat's clearing stands on one level: the level of its own hall
  /* (v8) NO PLATEAU FOLDS BACK ON ITSELF AT A LONE CORNER, AND NO CRACK RUNS INTO IT: a low tile with ground of one
     plateau on two opposite sides of it (north and south, east and west, or across a diagonal) is a gap one tile
     wide — a slot no man could use that the camera reads as a crack, or two lobes of one plateau meeting at a corner,
     whose junction is a cliff tile with no drop in any direction it can be drawn toward (a slab of rock seen from
     above, square on the grid). It is raised to that plateau's level. Only one-tile features move (a convex outline
     has no low tile between two of its own; a wide bay keeps its floor), and never between two plateaus (filling it
     would join them, and a ridge would grow across the land). Never water, a mountain, the rim or a seat's
     clearing. */
  _unpinch(tier, ctx) {
    const { W, H, N, water, mtn, seats } = ctx, R = this.SEAT_R;
    const OPP = [[1, 0], [0, 1], [1, 1], [1, -1]];
    let n = 0, top = 0; for (let i = 0; i < N; i++) if (tier[i] > top) top = tier[i];
    // (a gap inside one plateau — its own notch, its corners meeting — never two plateaus joined: a raised area stays
    // the size it was laid, so no ridge grows across the land)
    const labels = () => { const L = []; for (let k = 1; k <= top; k++) { const lab = new Int32Array(N).fill(-1);
      for (let i0 = 0; i0 < N; i0++) { if (lab[i0] >= 0 || tier[i0] < k || water[i0] || mtn[i0]) continue; const q = [i0]; lab[i0] = i0;
        for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx;
            if (lab[j] < 0 && tier[j] >= k && !water[j] && !mtn[j]) { lab[j] = i0; q.push(j); } } } }
      L[k] = lab; } return L; };
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      const L = labels();
      for (let y = 2; y < H - Math.max(2, this.SOUTH_ROOM); y++) for (let x = 2; x < W - 2; x++) {
        const i = y * W + x; if (water[i] || mtn[i]) continue;
        const k = tier[i]; let to = 0;
        for (const [dx, dy] of OPP) {
          const a = i + dy * W + dx, b = i - dy * W - dx;
          if (water[a] || water[b] || mtn[a] || mtn[b]) continue;
          const lv = Math.min(tier[a], tier[b]);
          if (lv > k && lv > to && L[lv][a] === L[lv][b]) to = lv;
        }
        // …and only where every raised tile round it is of that plateau (filling it joins nothing)
        if (to) { let lab0 = -2; for (let dy = -1; dy <= 1 && to; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const j = i + dy * W + dx;
          if (water[j] || mtn[j] || tier[j] < to) continue; const l = L[to][j]; if (lab0 === -2) lab0 = l; else if (l !== lab0) { to = 0; break; } } }
        if (!to || seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < (q.flat || R) + 1.5)) continue;
        tier[i] = to; moved = true; n++;
      }
      if (!moved) break;
    }
    return n;
  },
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
        // (v8) its face on the board, like every plateau's: the pass never in the last SOUTH_ROOM rows
        const y = ys[x]; if (y < 6 || y > H - 1 - this.SOUTH_ROOM) continue; const i = y * W + x;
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
      if (this.last) { this.last.bluff++; (this.last.bluffAt = this.last.bluffAt || []).push(y * W + xm); }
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
  /* THE EDGE (v7, build 267 — operator: "Did we get rid of all rocky edges? That was working okay … the
     grassy slopes helped to mix things up"): a plateau's edge over open ground is ROCK, and a slope is
     cut into it as a RUN — two to four tiles of one straight stretch of edge falling one way, rock left
     standing at both its shoulders — never a tile here and there (a staircase of single slopes along a
     bending edge read as dirt blobs). A straight stretch is a row of edge tiles each falling the same
     orthogonal way onto open low ground, its own tier open behind it; a bend, a corner or a drop by the
     water, the rock or two tiers is always rock. A stretch of three or more takes a slope with a chance
     by the way it falls (EDGE: least on the face the camera sees, most facing north), a long one maybe
     two, and one past CLIFF_MAX always one. The seat's mesa (keep) keeps its rock but for a north drop:
     its passes are Tiers._ramps'. Tiers._ramps then joins whatever is still apart. */
  _edges(t, tier, ctx, keep) {
    const { W, H, N, water, mtn, rnd } = ctx, fx = this._fx, E = this.EDGE;
    const land = j => !water[j] && !mtn[j] && t[j] !== T.MOAT;
    const open = (j, k) => land(j) && tier[j] === k && t[j] !== T.CLIFF && t[j] !== T.RAMP;
    // the way a straight edge tile falls: 1 south, 2 north, 3 east, 4 west (0: a bend, a corner, or forced rock)
    const LOW = [null, [0, 1], [0, -1], [1, 0], [-1, 0]];
    const dirOf = i => {
      if (t[i] !== T.CLIFF || (fx && fx[i])) return 0;
      const k = tier[i]; if (!k) return 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = i + dy * W + dx; if (j === i || mtn[j]) continue;
        if (!land(j) || tier[j] < k - 1) return 0;            // water or a double drop beside it: rock
      }
      let d = 0, n = 0;
      for (let dd = 1; dd <= 4; dd++) {
        const [lx, ly] = LOW[dd], l = i + ly * W + lx, u = i - ly * W - lx;
        if (open(l, k - 1) && open(u, k)) { d = dd; n++; }
      }
      return n === 1 ? d : 0;
    };
    const dir = new Uint8Array(N);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) dir[y * W + x] = dirOf(y * W + x);
    // (v10) the plateau's geology leans the choice (operator, v10: "Grassland plateaus: … softer cliff transitions";
    // a coast's and the rock's foot's edges stay rockier): EDGE_LEAN by its character (Tiers.character)
    const chs = this.character(tier, t, W, H, ctx.seed, ctx.lf), lean = j => this.EDGE_LEAN[chs[j]] || 1;
    const done = new Uint8Array(N);
    for (let i0 = 0; i0 < N; i0++) {
      const d = dir[i0]; if (!d || done[i0]) continue;
      const step = d <= 2 ? 1 : W;
      let s0 = i0; while (dir[s0 - step] === d && !done[s0 - step]) s0 -= step;
      const run = []; for (let j = s0; dir[j] === d && !done[j]; j += step) { run.push(j); done[j] = 1; }
      const L = run.length;
      if (L < 3) continue;
      if (keep && run.some(j => keep[j]) && d !== 2) continue;
      const p = Math.min(0.95, (d === 1 ? E.s : d === 2 ? E.n : E.side) * lean(run[L >> 1]));
      // (v7b) the face the camera sees is what says a plateau stands up: a slope is cut in it only where it runs long,
      // and a good stretch of wall is left at both its shoulders (a short wall cut up reads as a few loose stones)
      if (d === 1 && L < this.FACE_CUT) { const rr = rnd(); if (rr >= 0) continue; }
      const SH = d === 1 ? 3 : 1;
      let want = (rnd() < p ? 1 : 0) + (L >= 11 && rnd() < p ? 1 : 0);
      if (!want && L > this.CLIFF_MAX) want = 1;
      const used = new Uint8Array(L);
      for (let c = 0; c < want; c++) {
        let w = 2 + ((rnd() * 3) | 0); w = Math.min(w, L - 2 * SH);
        if (w < 2) { if (d !== 1 && L >= 3) w = Math.min(2, L - 1); else break; }
        const room = L - w - (L - w >= 2 * SH ? 2 * SH : 0);    // rock left at both shoulders where it fits
        if (room < 0) break;
        let pos = (L - w >= 2 * SH ? SH : 0) + ((rnd() * (room + 1)) | 0), tries = 0;
        while (tries++ < L && [...Array(w).keys()].some(q => used[pos + q] || (pos + q - 1 >= 0 && used[pos + q - 1]) || used[pos + q + 1])) pos = (pos + 1) % Math.max(1, L - w + 1);
        if ([...Array(w).keys()].some(q => used[pos + q])) break;
        for (let q = 0; q < w; q++) { used[pos + q] = 1; t[run[pos + q]] = T.RAMP; }
      }
    }
  },
  /* TALL WALLS (v7): the face the camera sees stands TWO tiles tall — the tile behind a south face's
     rock becomes rock too, so the wall can rise twice a man's height (a one-tile face read as a slab on
     the grass). Laid after the passes: a south face's rock (a cliff over lower land or over the water)
     takes the open tile behind it when another open tile of its tier lies behind that, and a slope cut in
     the face (falling south, open ground behind it) runs two tiles deep with it. Never in a seat's
     clearing, never beside another slope's ground; a short scrap (one tile) stays as it is. If any of it
     would leave ground nobody can walk to, none of it is laid. */
  _deepen(t, tier, ctx) {
    const { W, H, N, water, mtn, seats } = ctx, R = this.SEAT_R;
    if (!this.DEEP) return 0;
    const open = (j, k) => !water[j] && !mtn[j] && tier[j] === k && t[j] !== T.CLIFF && t[j] !== T.RAMP && t[j] !== T.MOAT;
    const lowUnder = i => { const s = i + W; return water[s] || t[s] === T.MOAT || (!mtn[s] && tier[s] < tier[i]); };
    const nearSeat = (x, y) => seats.some(q => Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) < (q.flat || R) + 1.5);
    const rampNear = j => t[j - 1] === T.RAMP || t[j + 1] === T.RAMP || t[j - W] === T.RAMP;
    const set = [];
    for (let y = 3; y < H - 2; y++) {
      let x = 2;
      while (x < W - 2) {
        const i0 = y * W + x, k = tier[i0];
        const edge = i => tier[i] === k && k >= 1 && lowUnder(i) && (t[i] === T.CLIFF || (t[i] === T.RAMP && open(i - W, k)));
        if (!edge(i0)) { x++; continue; }
        const seg = []; while (x < W - 2 && edge(y * W + x)) { seg.push(y * W + x); x++; }
        const add = [];
        for (const i of seg) {
          const n = i - W, nx = n % W, ny = (n / W) | 0;
          if (!open(n, k) || !open(n - W, k) || nearSeat(nx, ny)) continue;
          if (t[i] === T.CLIFF && rampNear(n)) continue;
          add.push([n, t[i] === T.RAMP ? T.RAMP : T.CLIFF]);
        }
        if (add.filter(a => a[1] === T.CLIFF).length >= 2) for (const a of add) set.push(a);
      }
    }
    if (!set.length) return 0;
    const old = set.map(([n]) => [n, t[n]]);
    for (const [n, v] of set) t[n] = v;
    if (!this._joined(t, tier, W, H, water, mtn, seats)) { for (const [n, v] of old) t[n] = v; return -1; }
    return set.length;
  },
  /* where a pass goes in a south face (v7b): the run of face it is cut into (the cliff tiles of its row and tier with
     lower open ground below), and the span of the pass's own candidates in it that leaves no shoulder of one or two
     tiles — flush with an end where it can be, the width asked first, then narrower, then wider; null when the run
     is too short to keep a wall (the caller cuts it as it always did) */
  _faceSpan(t, tier, c, cands, w, W, water, mtn) {
    const y = c.y, k = c.k, row = y * W;
    const face = x => { const i = row + x, s = i + W; return t[i] === T.CLIFF && tier[i] === k && !water[s] && !mtn[s] && t[s] !== T.CLIFF && t[s] !== T.MOAT && tier[s] < k; };
    let r0 = c.x, r1 = c.x; while (r0 - 1 >= 1 && face(r0 - 1)) r0--; while (r1 + 1 < W - 1 && face(r1 + 1)) r1++;
    const own = new Set(); for (const d of cands) if (d.y === y && d.ux === c.ux && d.uy === c.uy && d.x >= r0 && d.x <= r1 && t[d.i] === T.CLIFF) own.add(d.x);
    // a tile of the pass needs the ground above it its own tier (the way up); one tile with both approaches clear will do
    const up = x => { const u = row - W + x; return !water[u] && !mtn[u] && t[u] !== T.CLIFF && t[u] !== T.MOAT && tier[u] === k; };
    // a shoulder that runs on into the rock (the mountain, or a cliff standing on it) is the rock's foot, never a pillar
    const ok = (s, x) => s === 0 || s >= 3 || this._rockFoot(t, row + x, W, mtn);
    const [w0, w1] = this.RAMP_W, order = [w]; for (let v = w - 1; v >= 2; v--) order.push(v); for (let v = w + 1; v <= w1; v++) order.push(v);
    for (const v of order) {
      let best = null, bs = 1e9;
      for (let p = r0; p + v - 1 <= r1; p++) {
        let all = true, any = false; for (let x = p; x < p + v; x++) { if (!up(x)) { all = false; break; } if (own.has(x)) any = true; }
        if (!all || !any) continue;
        const s0 = p - r0, s1 = r1 - (p + v - 1); if (!ok(s0, r0 - 1) || !ok(s1, r1 + 1)) continue;
        if (s0 + s1 > 0 && s0 + s1 < 3) continue;
        const sc = (s0 === 0 || s1 === 0 ? 0 : 4) + Math.abs(p + (v - 1) / 2 - c.x) * 0.5;
        if (sc < bs) { bs = sc; best = p; }
      }
      if (best != null) { const out = []; for (let x = best; x < best + v; x++) out.push(row + x); return out; }
    }
    return null;
  },
  // the rock's own foot: a mountain tile, or a cliff standing on one (the wall runs on into the range there)
  _rockFoot(t, i, W, mtn) { return !!(mtn[i] || (t[i] === T.CLIFF && mtn[i + W])); },
  /* NO PILLAR (v7b): a face of one or two tiles left between a pass and the end of its wall reads as a standing stone
     once the edges the camera cannot look into are drawn thin (Tiers._edgePx) — the pass takes it, and the tile behind
     it where the wall was raised two tiles tall. Only ever rock made slope, so nothing a man could reach is cut off. */
  _noStubs(t, tier, ctx) {
    const { W, H, water, mtn } = ctx;
    let n = 0;
    /* each pass reads the wall as it stood when the pass began, so a stub made slope never makes its neighbour a stub
       within a pass; the tile behind a stub taken with it can leave the end of its own row standing beside the new
       slope, and a second pass takes that (three at most: the chain only climbs a wall two tiles deep) */
    for (let pass = 0; pass < 3; pass++) {
    const t0 = t.slice(), n0 = n;
    const lowOpen = i => { const s = i + W; return !water[s] && !mtn[s] && t0[s] !== T.MOAT && t0[s] !== T.CLIFF && tier[s] < tier[i]; };
    const face = i => t0[i] === T.CLIFF && tier[i] >= 1 && lowOpen(i);
    for (let y = 2; y < H - 2; y++) {
      let x = 2;
      while (x < W - 2) {
        const i0 = y * W + x; if (!face(i0)) { x++; continue; }
        const k = tier[i0], seg = [];
        while (x < W - 2 && face(y * W + x) && tier[y * W + x] === k) { seg.push(y * W + x); x++; }
        if (seg.length > 2) continue;
        const a = seg[0] - 1, b = seg[seg.length - 1] + 1;
        const ra = t0[a] === T.RAMP && tier[a] === k, rb = t0[b] === T.RAMP && tier[b] === k;
        if (!ra && !rb) continue;
        // a wall that runs on into the rock is the rock's foot, not a pillar (between two passes it is one)
        if (!(ra && rb) && this._rockFoot(t0, ra ? b : a, W, mtn)) continue;
        for (const i of seg) {
          t[i] = T.RAMP; n++;
          const nb = i - W; if (t[nb] === T.CLIFF && tier[nb] === k && t[nb - W] !== T.CLIFF && !water[nb - W] && !mtn[nb - W]) t[nb] = T.RAMP;
        }
      }
    }
    if (n === n0) break;
    }
    return n;
  },
  // every walkable region of every land mass reached from its seat's region (or its largest)
  _joined(t, tier, W, H, water, mtn, seats) {
    const N = W * H, { lab, sizes } = this._comps(t, W, H, water, mtn);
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
    const root = new Map();
    for (const s of seats) { const j = Math.floor(s.y) * W + Math.floor(s.x); if (lab[j] >= 0) root.set(mass[j], lab[j]); }
    const big = new Map();
    for (let i = 0; i < N; i++) { const c = lab[i]; if (c < 0) continue; const m = mass[i], cur = big.get(m); if (cur == null || sizes[c] > sizes[cur]) big.set(m, c); }
    for (const [m, c] of big) if (!root.has(m)) root.set(m, c);
    const ok = new Uint8Array(sizes.length); for (const [, c] of root) ok[c] = 1;
    for (let c = 0; c < sizes.length; c++) if (!ok[c]) return false;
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
      // (v7b) cut into the face the camera sees, a pass stands flush with an end of its wall or leaves three tiles of
      // it either side: a shoulder of one or two would read as a pillar beside it (Tiers._noStubs would take it)
      if (c.uy === -1) { const span = this._faceSpan(t, tier, c, cands, w, W, water, mtn); if (span) { for (const j of span) t[j] = T.RAMP; return span.length; } }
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
      // (v7b) a pass is cut where the edge is drawn thin — a drop facing north, east or west — wherever one will do,
      // and in the face the camera sees only if nowhere else joins the two (that wall is what shows the plateau)
      const side = all.filter(c => !(c.uy === -1)), list = side.length ? side : all;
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
      // (v7b) a side or the back before the face the camera sees, as above
      const o2 = opts.filter(c => c.uy !== -1), pickFrom = o2.length ? o2 : opts;
      make(pickFrom[(rnd() * pickFrom.length) | 0]);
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
  /* (v9) EACH PLATEAU ITS OWN CHARACTER (the operator: "Lush green plateau, lush trees. Arid rocks, withered and
     struggling trees … fit the foliage to the ground style"): every stretch of high ground (its tiles joined side by
     side) is given a dryness 0..1 off the seed and its own first tile — a lush top, an ordinary one, a dry, stony one —
     leaning the way the land does (DRY_BIAS: the steppe, the islands' garrigue and the karst drier, the Tuscan and the
     Carpathian green). A pure function of the levels, the seed and the landform: the generator (Tiers.thin) and the
     ground (barrenField, the core) and the woods (aridAt) all read the same plateau the same way. 0 on the low ground. */
  DRY_BIAS: { steppe: 0.62, med: 0.55, karst: 0.55, tuscan: 0.36, carpathian: 0.26 },
  aridity(e, terr, W, H, seed, lf) {
    const N = W * H, ev = typeof e === 'string' ? j => e.charCodeAt(j) - 48 : j => e[j] | 0;
    if (seed == null && typeof S !== 'undefined' && S) seed = S.seed;
    if (!lf && typeof S !== 'undefined' && S && S.map) lf = (S.map.landform || 'valley') + ':' + (S.map.variant || 'classic');
    const c = this._aridC;
    // (v10) keyed on what it reads, not only the arrays (the generator raises ground in the same arrays between asks)
    let ck = 0; for (let i = 0; i < N; i++) { const v = terr[i]; ck = (Math.imul(ck, 31) + ev(i) * 4 + (v === T.WATER || v === T.MOAT ? 2 : 0)) | 0; }
    if (c && c.e === e && c.ck === ck && c.seed === String(seed) && c.lf === lf && c.W === W && c.H === H && c.t === terr) return c.out;
    const reg = typeof TerrainV5 !== 'undefined' && TerrainV5.AUTO ? TerrainV5.AUTO[lf] : null;
    const bias = this.DRY_BIAS[reg] != null ? this.DRY_BIAS[reg] : 0.4;
    const out = new Float32Array(N), lab = new Int32Array(N).fill(-1), st = [];
    for (let i0 = 0; i0 < N; i0++) {
      if (lab[i0] >= 0 || !(ev(i0) > 0) || terr[i0] === T.WATER || terr[i0] === T.MOAT) continue;
      // the region's dryness: its own roll round the land's lean
      const u = mulberry32(hashSeed(String(seed) + '::arid::' + i0))();
      const a = Math.max(0, Math.min(1, bias + (u - 0.5) * 1.15));
      const tiles = []; lab[i0] = i0; st.push(i0);
      while (st.length) {
        const j = st.pop(); tiles.push(j); const x = j % W, y = (j / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const k = yy * W + xx; if (lab[k] >= 0 || !(ev(k) > 0) || terr[k] === T.WATER || terr[k] === T.MOAT) continue;
          lab[k] = i0; st.push(k);
        }
      }
      for (const j of tiles) out[j] = a;
    }
    this._aridC = { ck, e, seed: String(seed), lf, W, H, t: terr, out };
    return out;
  },
  /* (v10) A PLATEAU'S GEOLOGY (operator, the v10 brief: "Plateaus should have geographical identity, not simply
     randomized decorations… Coastal plateaus: exposed weathered rock, eroded edges, occasional coastal vegetation. Dry
     inland plateaus: sandstone formations, sparse scrub, dead trees, exposed soil. Mountain-adjacent plateaus:
     fractured bedrock, rocky outcroppings, scree and smaller extensions of nearby mountain formations. Grassland
     plateaus: more vegetation, isolated boulders, softer cliff transitions"). Every stretch of high ground (the regions
     aridity reads) is ONE of four, by what it stands against, in this order: MOUNTAIN (it holds or touches a range —
     CHAR_MTN tiles of it), COAST (its edge meets the water along CHAR_COAST tiles, a share of its size), DRY (its
     dryness is DRY_AT or more) or GRASS. The generator's dressing and crags, the edges and the woods all read the same
     answer. A crag's own footprint is never the range it stands against (`skip`, the crags' mask). A pure function of
     the levels, the terrain, the seed and the landform; 0 on the low ground. */
  CHAR: { grass: 1, dry: 2, coast: 3, mountain: 4 },
  CHAR_NAMES: ['', 'grass', 'dry', 'coast', 'mountain'],
  CHAR_MTN: 3,
  CHAR_COAST: 4,
  DRY_AT: 0.55,
  character(e, terr, W, H, seed, lf, skip) {
    const N = W * H, ev = typeof e === 'string' ? j => e.charCodeAt(j) - 48 : j => e[j] | 0;
    const c = this._charC, sk = skip ? skip.length + ':' + skip.reduce((s, v, j) => v ? s + j : s, 0) : '';
    // what it reads, summed: the levels and where the rock and the water lie (the generator raises and lays ground in
    // the same arrays between two asks — an identity key answered a later ask from the earlier ground)
    let ck = 0; for (let i = 0; i < N; i++) { const v = terr[i]; ck = (Math.imul(ck, 31) + ev(i) * 4 + (v === T.MOUNTAIN ? 1 : v === T.WATER || v === T.MOAT ? 2 : 0)) | 0; }
    if (c && c.e === e && c.t === terr && c.ck === ck && c.seed === String(seed) && c.lf === lf && c.W === W && c.H === H && c.sk === sk) return c.out;
    const ar = this.aridity(e, terr, W, H, seed, lf), out = new Uint8Array(N), lab = new Int32Array(N).fill(-1), st = [];
    const isM = j => terr[j] === T.MOUNTAIN && !(skip && skip[j]);
    for (let i0 = 0; i0 < N; i0++) {
      if (lab[i0] >= 0 || !(ev(i0) > 0) || terr[i0] === T.WATER || terr[i0] === T.MOAT) continue;
      const tiles = []; lab[i0] = i0; st.push(i0);
      let mtn = 0, coast = 0;
      while (st.length) {
        const j = st.pop(); tiles.push(j); const x = j % W, y = (j / W) | 0;
        let nm = isM(j), nw = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const k = yy * W + xx;
          if (isM(k)) nm = true;
          if ((!dx || !dy) && (terr[k] === T.WATER || terr[k] === T.MOAT)) nw = true;
          if ((dx && dy) || lab[k] >= 0 || !(ev(k) > 0) || terr[k] === T.WATER || terr[k] === T.MOAT) continue;
          lab[k] = i0; st.push(k);
        }
        if (nm) mtn++;
        if (nw) coast++;
      }
      const ch = mtn >= this.CHAR_MTN ? 4 : coast >= this.CHAR_COAST && coast >= tiles.length * 0.06 ? 3
        : (ar ? ar[i0] : 0) >= this.DRY_AT ? 2 : 1;
      for (const j of tiles) out[j] = ch;
    }
    this._charC = { e, t: terr, ck, seed: String(seed), lf, W, H, sk, out };
    return out;
  },
  // the geology of the high ground at tile i ('' on the low ground): the live world's answer (the crags' footprints
  // never counting as the range they stand against)
  charAt(i) {
    if (typeof S === 'undefined' || !S || !S.map || !S.map.tiered || !S.map.elev) return '';
    const L = S.map.crags || [], lv = this._charLive;
    // read once a world (and again only when its crags change): asked per forest tile by the woods
    if (!lv || lv.map !== S.map || lv.n !== L.length || lv.elev !== S.map.elev) {
      const sk = typeof Crags !== 'undefined' && Crags.mask ? Crags.mask(CFG.W, CFG.H) : null;
      const lf = (S.map.landform || 'valley') + ':' + (S.map.variant || 'classic');
      this._charLive = { map: S.map, n: L.length, elev: S.map.elev, out: this.character(S.map.elev, S.map.terrain, CFG.W, CFG.H, S.seed, lf, sk) };
    }
    const c = this._charLive.out;
    return c ? this.CHAR_NAMES[c[i]] || '' : '';
  },
  // the dryness of the ground at tile i (0 on the low ground; the woods and the dressing read it)
  aridAt(i) {
    if (typeof S === 'undefined' || !S || !S.map || !S.map.tiered || !S.map.elev) return 0;
    // read once a world (asked per tile by the woods and the crags)
    const L = this._aridLive;
    if (!L || L.map !== S.map || L.elev !== S.map.elev) this._aridLive = { map: S.map, elev: S.map.elev, out: this.aridity(S.map.elev, S.map.terrain, CFG.W, CFG.H) };
    const a = this._aridLive.out;
    return a ? a[i] || 0 : 0;
  },
  /* (v9) THE WOOD FOLLOWS THE GROUND IT STANDS ON (the operator: "if the ground looks more arid, the trees should
     look more scraggly, withered, bare, dead, broken … fit the foliage to the ground style. Lush green plateau, lush
     trees"): the plateau's own dryness (aridity) leans its ground, but how the ground LOOKS is the V5 painter's —
     the land's own moisture, the woods' and the berries' green, the barren drying and its cap — and a dry roll in a
     wet land still paints a green top. So once a world's V5 fields are known (TerrainV5.fields) each raised tile is
     read the way the core will colour it: how far its grass has gone toward the dry ramp (tD, the core's own blend,
     its cap included). R.forestBiomeAt takes the dry wood where that reads dry (TIER.DRY_WOOD), and the woods the
     first bake gave another kind are repainted. Read ONCE a world: an edit's moisture never flips a tree, so the
     cache is always what a rebake would draw. Without the V5 ground (the classic painters, V4) aridity decides. */
  _gd: null,
  noteGround(F, P, W, H) {
    if (typeof S === 'undefined' || !S || !S.map || !S.map.tiered || !S.map.elev || !F || !F.m5 || !P) return;
    if (this._gd && this._gd.map === S.map) return;
    const N = W * H, e = S.map.elev, terr = S.map.terrain, m5 = F.m5, bD = 0.16;
    if (m5.length !== N) return;
    const tb = this.barrenField(e, terr, W, H), d = new Float32Array(N), cap = TIER.BARREN_CAP, dry = TIER.BARREN_DRY;
    const sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
    for (let i = 0; i < N; i++) {
      if (!(e[i] > 0)) continue;
      const m = m5[i], dB = tb[i] * dry;
      let tD = sm((P.dryT + bD - m + dB) / (2 * bD));
      if (dB > 0 && cap < 1) { const t0 = sm((P.dryT + bD - m) / (2 * bD)); if (tD > t0 + cap) tD = t0 + cap; }
      d[i] = tD;
    }
    const canR = typeof R !== 'undefined' && R.forestBiomeAt, before = [];
    if (canR) for (let i = 0; i < N; i++) if (e[i] > 0 && terr[i] === T.FOREST) before.push([i, R.forestBiomeAt(i % W, (i / W) | 0)]);
    this._gd = { map: S.map, d };
    if (!canR) return;
    R._treeLay = null;   // the kept layouts were laid out by the plateau's own dryness
    const changed = [];
    for (const [i, b0] of before) if (R.forestBiomeAt(i % W, (i / W) | 0) !== b0) changed.push([i % W, (i / W) | 0]);
    if (changed.length && R.terrainCache && R.drawTilesAt) R.drawTilesAt(changed);
  },
  /* (v10) A PLATEAU'S WOOD IS THE PLATEAU'S (operator, v10: "Some dead-tree clusters look overly busy and
     disconnected"): the woods of one raised area wear one flora — read off its geology (Tiers.character) and the mean of
     how dry its ground is painted (dryLookAt, else its dryness) — never a hash tile by tile that set a dead tree beside
     a lush one. Kept per world and per painted ground: { ch, dry } for a raised tile, null on the low ground */
  woodAt(i) {
    if (typeof S === 'undefined' || !S || !S.map || !S.map.tiered || !S.map.elev) return null;
    const gd = this._gd && this._gd.map === S.map ? this._gd : null, n = (S.map.crags || []).length, c = this._woodC;
    if (!c || c.map !== S.map || c.gd !== gd || c.n !== n || c.elev !== S.map.elev) {
      const W = CFG.W, H = CFG.H, N = W * H, e = S.map.elev, t = S.map.terrain, lab = new Int32Array(N).fill(-1), reg = [];
      for (let i0 = 0; i0 < N; i0++) {
        if (lab[i0] >= 0 || !(e[i0] > 0) || t[i0] === T.WATER || t[i0] === T.MOAT) continue;
        const r = reg.length, st = [i0]; lab[i0] = r; let sum = 0, cnt = 0;
        while (st.length) {
          const j = st.pop(), x = j % W, y = (j / W) | 0;
          const d = gd ? gd.d[j] : (this.aridAt ? this.aridAt(j) : 0); sum += d; cnt++;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const q = yy * W + xx; if (lab[q] >= 0 || !(e[q] > 0) || t[q] === T.WATER || t[q] === T.MOAT) continue; lab[q] = r; st.push(q); }
        }
        reg.push({ ch: this.charAt(i0), dry: cnt ? sum / cnt : 0 });
      }
      this._woodC = { map: S.map, gd, n, elev: S.map.elev, lab, reg };
    }
    const r = this._woodC.lab[i]; return r >= 0 ? this._woodC.reg[r] : null;
  },
  // how dry the ground at tile i is painted (0 lush … 1 the dry ramp), or null before the V5 ground is known
  dryLookAt(i) { const g = this._gd; return g && typeof S !== 'undefined' && S && g.map === S.map ? g.d[i] : null; },
  barrenField(e, terr, W, H, seed, lf) {
    const N = W * H, tb = new Float32Array(N); let top = 0;
    const ar = this.aridity(e, terr, W, H, seed, lf);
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
        const b0 = (TIER.BARREN_BASE + (1 - TIER.BARREN_BASE) * f * f * (3 - 2 * f)) * (1 + 0.15 * (k - 1));
        // (v9) a lush plateau barely dries at its lip; a dry one is dry all over, barest at its lip
        const a = ar ? ar[i] : 0.5;
        tb[i] = Math.min(1, b0 * (0.25 + 1.5 * a) + Math.max(0, a - 0.45) * 0.9);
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
  /* …AND WHERE IT LIES, TO THE PIXEL (v7d — a field eased between tile centres puts each step of the core's ground
     on a tile's edge: a cliff tile's low ground beyond a drop that wanders into the tile wore the top's dry grass, cut
     off down the tile line, the one straight edge in a curving cliff): the barren field at S samples a tile, each the
     tier the painter's own outer lines put it on — that tier's barren value on high ground, nothing on the low
     ground — then eased once (a 3x3 mean) so the core's ground steps along the drawn drop. Round a slope the tile
     field is blended in (it fades down the slope already). Kept, and on an edit worked out again only round the tiles
     whose barren value moved: the same numbers a fresh field would give. */
  barrenFine(tb, e, terr, W, H, S) {
    const pp = this._prep(), FW = W * S, FH = H * S, N = W * H, step = 32 / S;
    const c = this._bfC, full = !c || c.pp !== pp || c.W !== W || c.H !== H || c.S !== S || c.terr !== terr.length || c.ver !== this._ver;
    let raw, f, todo = null;
    if (full) {
      raw = new Float32Array(FW * FH); f = new Float32Array(FW * FH);
      // how near a slope each tile is (a chamfer, tiles), for the blend
      const rd = new Float32Array(N).fill(1e9), R2 = Math.SQRT2;
      for (let i = 0; i < N; i++) if (terr[i] === T.RAMP) rd[i] = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = rd[i]; if (!v) continue; if (x > 0) v = Math.min(v, rd[i - 1] + 1); if (y > 0) { v = Math.min(v, rd[i - W] + 1); if (x > 0) v = Math.min(v, rd[i - W - 1] + R2); if (x < W - 1) v = Math.min(v, rd[i - W + 1] + R2); } rd[i] = v; }
      for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = rd[i]; if (!v) continue; if (x < W - 1) v = Math.min(v, rd[i + 1] + 1); if (y < H - 1) { v = Math.min(v, rd[i + W] + 1); if (x < W - 1) v = Math.min(v, rd[i + W + 1] + R2); if (x > 0) v = Math.min(v, rd[i + W - 1] + R2); } rd[i] = v; }
      let maxK = 0; for (let i = 0; i < N; i++) if (e[i] > maxK) maxK = e[i];
      this._bfC = { pp, W, H, S, terr: terr.length, ver: this._ver, tb: Float32Array.from(tb), raw, f, rd, maxK };
    } else {
      raw = c.raw; f = c.f;
      for (let i = 0; i < N; i++) if (Math.abs(c.tb[i] - tb[i]) > 1e-6) { (todo = todo || new Uint8Array(N))[i] = 1; c.tb[i] = tb[i]; }
      if (!todo) return Float32Array.from(f);
    }
    const C = this._bfC, rd = C.rd, maxK = C.maxK;
    // a tile field read between tile centres, as the core reads one
    const bil = (A, u, v) => { const x = u - 0.5, y = v - 0.5, x0 = Math.max(0, Math.min(W - 2, Math.floor(x))), y0 = Math.max(0, Math.min(H - 2, Math.floor(y))), fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0)), i = y0 * W + x0;
      return (A[i] * (1 - fx) + A[i + 1] * fx) * (1 - fy) + (A[i + W] * (1 - fx) + A[i + W + 1] * fx) * fy; };
    const rawAt = (cx, cy) => {
      const wx = (cx + 0.5) * step, wy = (cy + 0.5) * step, u = wx / 32, v = wy / 32, tx = u | 0, ty = v | 0, ti = ty * W + tx;
      // the slope's blend: the tile field within a tile of a slope, easing to the drawn tier over the next one and a half
      const wb = Math.max(0, Math.min(1, (2.5 - bil(rd, u, v)) / 1.5));
      let geo = 0;
      const tv = terr[ti];
      if (wb < 1 && tv !== T.WATER && tv !== T.MOAT) {
        let lv = 0; for (let k = maxK; k >= 1; k--) if (this._in(wx | 0, wy | 0, k + 1)) { lv = k; break; }
        if (lv) {
          if (e[ti] === lv) geo = tb[ti];
          else for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = tx + dx, yy = ty + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (e[j] === lv && tb[j] > geo) geo = tb[j]; }
        }
      }
      return wb > 0 ? geo * (1 - wb) + bil(tb, u, v) * wb : geo;
    };
    // the cells to work out: all of them, or those of the tiles whose value moved and the tiles round them
    let x0 = 0, y0 = 0, x1 = FW - 1, y1 = FH - 1, mark = null;
    if (todo) {
      mark = new Uint8Array(N); x0 = 1e9; y0 = 1e9; x1 = -1; y1 = -1;
      for (let i = 0; i < N; i++) { if (!todo[i]) continue; const x = i % W, y = (i / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; mark[yy * W + xx] = 1; x0 = Math.min(x0, xx * S); y0 = Math.min(y0, yy * S); x1 = Math.max(x1, xx * S + S - 1); y1 = Math.max(y1, yy * S + S - 1); } }
    }
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { if (mark && !mark[((cy / S) | 0) * W + ((cx / S) | 0)]) continue; raw[cy * FW + cx] = rawAt(cx, cy); }
    // eased once (a 3x3 mean), so the core's steps follow the drop and never the sample grid
    const ex0 = Math.max(0, x0 - 1), ey0 = Math.max(0, y0 - 1), ex1 = Math.min(FW - 1, x1 + 1), ey1 = Math.min(FH - 1, y1 + 1);
    for (let cy = ey0; cy <= ey1; cy++) for (let cx = ex0; cx <= ex1; cx++) { let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) { const yy = cy + dy; if (yy < 0 || yy >= FH) continue; for (let dx = -1; dx <= 1; dx++) { const xx = cx + dx; if (xx < 0 || xx >= FW) continue; s += raw[yy * FW + xx]; n++; } }
      f[cy * FW + cx] = s / n; }
    return Float32Array.from(f);
  },
  /* LESS GROWS UP THERE (operator: "less vegetation"): before the clamp and the seats' floors
     (js/map.js), a wood or a bush on the high ground is cleared with a chance THIN times how
     barren its ground is — most at the lip, few deep inside — never near a seat (its clearing
     keeps its start), never the map's scarce good, and never more than two in five of a kind on
     the board. Its own side stream. */
  thin(t, elev, W, H, o, res) {
    if (!elev || !TIER.BARREN || !(this.THIN > 0)) return 0;
    const tb = this.barrenField(elev, t, W, H, o.seed, o.lf), rnd = mulberry32(hashSeed(String(o.seed) + '::thin'));
    // (v10) a dry top keeps a few struggling trees, never a stand; a windswept coast a little more than that
    const ch = this.character(elev, t, W, H, o.seed, o.lf), byCh = [1, 1, this.THIN_DRY, this.THIN_COAST, 1];
    const seats = [o.player, o.ai].filter(Boolean), R = this.SEAT_R + 3, kinds = [T.FOREST, T.FERTILE].filter(k => k !== o.scarce);
    const cap = new Map(); for (const k of kinds) { let n = 0; for (let i = 0; i < W * H; i++) if (t[i] === k) n++; cap.set(k, Math.floor(n * 0.4)); }
    let cut = 0;
    for (let i = 0; i < W * H; i++) {
      const v = t[i]; if (!elev[i] || !cap.has(v)) continue;
      const roll = rnd(); if (roll >= this.THIN * Math.max(tb[i], this.THIN_FLOOR) * (byCh[ch[i]] || 1) || cap.get(v) <= 0) continue;
      const x = i % W, y = (i / W) | 0; if (seats.some(q => Math.hypot(x + 0.5 - (q.x + 1), y + 0.5 - (q.y + 1)) < R)) continue;
      t[i] = T.GRASS; if (res) res[i] = 0; cap.set(v, cap.get(v) - 1); cut++;
    }
    return cut;
  },
  /* (v9) THE HIGH GROUND IS WORTH CLIMBING (operator: "the plateaus are a bit boring. Add, but not always, and not
     uniform, some things to the plateau. Even a few trees, or ore deposits… authentic and interesting to explore, but
     also strategically valuable too"): after the thinning, about half the plateaus are given one small find — a copse,
     a patch of berry bushes or a deposit of stone — and a big top sometimes two. Which, by the top's dryness
     (Tiers.aridity): a lush top a copse or berries, a dry one stone and a few hardy trees (R.forestBiomeAt dresses a
     dry top's wood in its own withered flora). A compact patch grown cell by cell on the top's open ground, a tile in
     from its rim, clear of a slope's approach and a seat's clearing, never the map's scarce good, never cutting the
     top in two (a flood before and after). Before the clamp and the stocks, so every tile is stocked like any other.
     Its own side stream. */
  DRESS: 0.45,
  DRESS_KINDS: [
    { t: 'FOREST', lush: 3, dry: 1.1, n: [3, 7], nd: [2, 4] },
    { t: 'FERTILE', lush: 1.6, dry: 0.3, n: [2, 4], nd: [2, 3] },
    { t: 'HILLS', lush: 0.9, dry: 2.8, n: [2, 4], nd: [2, 5] },
  ],
  /* (v10) WHAT A PLATEAU HOLDS IS ITS GEOLOGY'S (operator, v10: "Plateaus should have geographical identity, not
     simply randomized decorations … Coastal plateaus: exposed weathered rock … occasional coastal vegetation. Dry
     inland plateaus: sandstone formations, sparse scrub, dead trees, exposed soil. Mountain-adjacent plateaus:
     fractured bedrock, rocky outcroppings, scree … Grassland plateaus: more vegetation, isolated boulders"): by the
     top's character (Tiers.character), how often it holds a find and what — [weight, [least, most] tiles]. A grassy
     top a copse, berries or one lone boulder of stone; a dry top stone and a few struggling trees; a coast a little
     windswept wood or rock; the rock's own foot stone and a few pines (its crags lay more stone at their feet). */
  DRESS_BY: {
    grass:    { p: 0.55, FOREST: [3, [3, 7]], FERTILE: [1.8, [2, 4]], HILLS: [0.8, [1, 1]] },
    dry:      { p: 0.5,  FOREST: [0.7, [2, 3]], FERTILE: [0.12, [2, 2]], HILLS: [2.6, [2, 5]] },
    coast:    { p: 0.4,  FOREST: [1.3, [2, 4]], FERTILE: [0.5, [2, 3]], HILLS: [1.1, [2, 3]] },
    mountain: { p: 0.45, FOREST: [1.4, [2, 4]], FERTILE: [0.1, [2, 2]], HILLS: [2.4, [2, 4]] },
  },
  dress(t, elev, W, H, o) {
    if (!elev || !(this.DRESS > 0)) return 0;
    const N = W * H, rnd = mulberry32(hashSeed(String(o.seed) + '::dress'));
    const ch = this.character(elev, t, W, H, o.seed, o.lf);
    const BLK = v => v === T.WATER || v === T.MOAT || v === T.MOUNTAIN || v === T.FOREST || v === T.HILLS || v === T.FERTILE || v === T.CLIFF;
    const seats = [o.player, o.ai].filter(Boolean), SR = this.SEAT_R + 3;
    // a slope's way up kept clear (two tiles), and a tile of the top's own ground round every cell of the patch
    const nearR = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (t[i] !== T.RAMP) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) nearR[yy * W + xx] = 1; } }
    const ok = (i, k) => {
      if (t[i] !== T.GRASS || elev[i] !== k || nearR[i]) return false;
      const x = i % W, y = (i / W) | 0; if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) return false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx, v = t[j];
        if (elev[j] !== k || v === T.CLIFF || v === T.RAMP || v === T.WATER || v === T.MOAT || v === T.MOUNTAIN || v === T.GOLDORE) return false; }
      return !seats.some(q => Math.hypot(x + 0.5 - (q.x + 1), y + 0.5 - (q.y + 1)) < SR);
    };
    // (on the board alone: the off-map rim is grass underneath, and a flood through it joins ground no foot can)
    const reach = (s0) => {
      const seen = new Uint8Array(N), q = [s0]; seen[s0] = 1;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue;
          const j = yy * W + xx; if (seen[j] || BLK(t[j])) continue; seen[j] = 1; q.push(j); } }
      return q.length;
    };
    const lab = new Int32Array(N).fill(-1); let made = 0;
    for (let i0 = 0; i0 < N; i0++) {
      if (lab[i0] >= 0 || !(elev[i0] > 0) || t[i0] === T.WATER || t[i0] === T.MOAT || t[i0] === T.RAMP) continue;
      const k = elev[i0], st = [i0], tiles = []; lab[i0] = i0;
      while (st.length) { const j = st.pop(); tiles.push(j); const x = j % W, y = (j / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx; if (lab[q] >= 0 || elev[q] !== k || t[q] === T.WATER || t[q] === T.MOAT || t[q] === T.RAMP) continue; lab[q] = i0; st.push(q); } }
      const open = tiles.filter(j => t[j] === T.GRASS && MapGen.onBoard(j % W, (j / W) | 0)).length;   // the rim is no room
      const by = this.DRESS_BY[this.CHAR_NAMES[ch[i0]] || 'grass'] || this.DRESS_BY.grass;
      if (open < 12 || rnd() >= this.DRESS * by.p / 0.45) continue;
      const want = 1 + (open >= 90 && rnd() < 0.45 ? 1 : 0);
      for (let n = 0; n < want; n++) {
        const kinds = this.DRESS_KINDS.filter(d => T[d.t] !== o.scarce && by[d.t]);
        if (!kinds.length) break;
        let tot = 0; const ws = kinds.map(d => { const w = by[d.t][0]; tot += w; return w; });
        let r = rnd() * tot, d = kinds[0]; for (let q = 0; q < kinds.length; q++) { r -= ws[q]; if (r <= 0) { d = kinds[q]; break; } }
        const [lo, hi] = by[d.t][1], size = lo + Math.floor(rnd() * (hi - lo + 1)), tv = T[d.t];
        const seeds = tiles.filter(j => ok(j, k));
        for (let tries = 0; tries < 6 && seeds.length; tries++) {
          const s0 = seeds.splice(Math.floor(rnd() * seeds.length), 1)[0];
          const patch = [s0], inP = new Set(patch);
          while (patch.length < size) {
            const fr = [];
            for (const j of patch) { const x = j % W, y = (j / W) | 0;
              for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (y + dy) * W + x + dx; if (!inP.has(q) && ok(q, k) && !fr.includes(q)) fr.push(q); } }
            if (!fr.length) break;
            const q = fr[Math.floor(rnd() * fr.length)]; patch.push(q); inP.add(q);
          }
          if (patch.length < lo) continue;
          // a walker beside it still reaches all it did
          const side = []; for (const j of patch) { const x = j % W, y = (j / W) | 0;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (y + dy) * W + x + dx; if (!inP.has(q) && !BLK(t[q])) side.push(q); } }
          if (!side.length) continue;
          const before = reach(side[0]);
          for (const j of patch) t[j] = tv;
          if (reach(side[0]) === before - patch.length) { made++; break; }
          for (const j of patch) t[j] = T.GRASS;
        }
      }
    }
    return made;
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
    /* a ramp that joins no lower ground (a lane carved through a cliff coast) is a beach again — but the
       upper half of a slope two tiles deep (Tiers._deepen) joins it through its lower half */
    const joins = new Uint8Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.RAMP) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + dy * W + dx, w = t[j]; if (w !== T.WATER && w !== T.MOAT && w !== T.MOUNTAIN && elev[j] < elev[i]) joins[i] = 1; }
    }
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.RAMP || joins[i]) continue;
      let via = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + dy * W + dx; if (t[j] === T.RAMP && joins[j] && elev[j] === elev[i]) via = true; }
      if (!via) t[i] = T.GRASS;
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
    // (v7b) a lane the clamp cut through a wall left a slope a tile or two wide in it: the stubs of wall beside it
    // join it, as the generator's own passes do (Tiers._noStubs)
    const N2 = W * H, water = new Uint8Array(N2), mtn = new Uint8Array(N2);
    for (let i = 0; i < N2; i++) { water[i] = t[i] === T.WATER || t[i] === T.MOAT ? 1 : 0; mtn[i] = t[i] === T.MOUNTAIN ? 1 : 0; }
    this._noStubs(t, elev, { W, H, water, mtn });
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
  /* ===================================================================== THE PICTURE (v7)
     Tiers.paint(g, x, y) — from R.drawTile, after the tile's own ground: what the tiers put on
     THIS tile's 32x32 box, and nothing outside it (the bake's box rule, so a repaint is the
     rebake). THE TIER LINE IS TRACED: each level's region is flooded and traced (R.floodTrace),
     smoothed above the tile scale (R.chaikin) and wandered a little below it (TIER.WANDER, the
     painter's own noise), then filled by scanline — one crisp curve round every plateau, never
     the tile grid, the same in every tile that looks at it.

     WHAT CANNOT BE WALKED LOOKS LIKE ROCK (build 267 — operator, on build 266: "Did we get rid
     of all rocky edges? That was working okay … the grassy slopes just look like water logged
     grass. The shadows aren't clear enough that they're raised plateaus"). A tier's edge is its
     cliff ring, and every edge is drawn INSIDE it: a rock FACE the camera looks at where it drops
     south (the cliff tile is the wall), a band of rock seen from above on an east or west drop
     (lit facing west, in shade facing east), the crest's broken rock along a north drop. Nothing
     of the high ground is drawn over the ground below it, so no man is ever cut off and no
     ground looks walkable that is not. The high ground is a step lighter and its edge lit; it
     throws a hard shadow south-east onto the ground below; talus lies at the foot of a face; and
     a slope is a worn way down through the rock — grass at its top, its toe and its sides, bare
     earth and gravel down its steep middle, in the light falling north or west and in its own
     shade falling south or east, the rock beside it throwing its shade onto its margin. */
  ROCK: ['#161822', '#24212a', '#302c35', '#413943', '#534852', '#635860', '#786961', '#907e6b', '#aa9379', '#bca584', '#d1bb96', '#e8d3a9'],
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
  /* the per-world read. THE PICTURE'S LEVELS (pe): land stands a level over its tier; water sits
     at the land's level (a beach: no drop) except beside a cliff, where it is a level under it (a
     sea cliff). A mountain takes the highest tier beside it (Tiers._mtnTier), so its edge never
     draws a face. Which tiles are near an edge at all and which levels they touch, each slope's
     way up and the run it is part of. Kept per world and per terrain array; a step a felled tree
     turned to rock asks again (Tiers.spent). */
  _prep() {
    /* (v9) the painter's own tables first: the traced lines wander on its noise (_rough), and the V4 ground asks for
       the lines (barrenFine) before the first tile of a founded world is painted — with no noise the trace threw, and the
       throw stood the whole V4 ground down for the session */
    this._init();
    const m = S.map, W = CFG.W, H = CFG.H;
    if (this._prepFor === m && this._prepW === W && this._prepT === m.terrain && this._prepE === m.elev && !this._stale) return this._pp;
    const sw = this._cragSwap(m.terrain);
    try { return this._prepBuild(m, W, H); } finally { this._cragBack(m.terrain, sw); }
  },
  _prepBuild(m, W, H) {
    const e = m.elev, t = m.terrain, N = W * H, need = new Uint8Array(N), pe = new Uint8Array(N);
    /* (v8) ALL WATER LIES AT ONE LEVEL, BELOW EVERY SHORE: water beside a cliff used to be a level lower than the rest
       of its lake (so a cliff at the low ground's own tier had somewhere to drop to), which ran a false step through the
       water round every cliff tile — and the cliffs' shadow pass shaded it: a dark crescent round a lone rock at the
       shore, tile-stepped dark bands along a wall. An ordinary shore draws no drop all the same (_dropOK: into the water
       only from a cliff) */
    let maxK = 0;
    for (let i = 0; i < N; i++) { const v = t[i]; pe[i] = v === T.WATER || v === T.MOAT ? 0 : e[i] + 1; if (pe[i] > maxK) maxK = pe[i]; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let lo = 9, hi = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy)), v = pe[yy * W + xx];
        if (v < lo) lo = v; if (v > hi) hi = v;
      }
      if (lo !== hi || hi > 1) need[y * W + x] = (lo << 4) | hi;     // levels lo..hi pass by here (lo === hi: a tier's open ground)
    }
    // each slope: which way is up (1 north, 2 south, 3 west, 4 east), and the run it is part of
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
    // how far along its fall line each slope tile lies (0 at its foot) and how long that line is (a slope cut in a
    // tall wall runs two tiles deep)
    const rD = new Uint8Array(N), rL = new Uint8Array(N), FALL = [0, W, -W, 1, -1];
    for (let i = 0; i < N; i++) { const d = rdir[i]; if (!d) continue; const f = FALL[d];
      let b = 0, a = 0; while (b < 4 && rdir[i + (b + 1) * f] === d) b++; while (a < 4 && rdir[i - (a + 1) * f] === d) a++;
      rD[i] = b; rL[i] = a + b + 1; }
    // a TALL wall's rock (its two tiles): the shadow it casts is as long as it is high
    const tallC = new Uint8Array(N);
    const faceLow = j => { const s = j + W, w = t[s]; return t[j] === T.CLIFF && (w === T.WATER || w === T.MOAT || (w !== T.MOUNTAIN && w !== T.CLIFF && e[s] < e[j])); };
    for (let i = W + 1; i < N - 2 * W - 1; i++) {
      if (t[i] !== T.CLIFF || t[i + W] !== T.CLIFF || e[i + W] !== e[i]) continue;
      const j = i + W; if (!faceLow(j)) continue;
      // (v7b) a wall, never a side's last tile over the low ground: the face and the rock behind it run on beside it
      // (a side's end marked tall threw the long shadow in steps along the side)
      const on = d => faceLow(j + d) && e[j + d] === e[j] && t[i + d] === T.CLIFF && e[i + d] === e[i];
      if (!on(-1) && !on(1)) continue;
      tallC[i] = 1; tallC[j] = 1;
    }
    // (v7d) the wall's height for its shadow, a row either side of it too: read between tile centres it eases along the
    // wall and up a side that meets it, where the shadow's length would otherwise jump at a tile's edge (_tallAt)
    const tallS = new Uint8Array(N);
    for (let i = 0; i < N; i++) tallS[i] = tallC[i] | (i >= W ? tallC[i - W] : 0) | (i + W < N ? tallC[i + W] : 0);
    /* (v7e) A MOUNTAIN ON THE HIGH GROUND CASTS THE STEP'S SHADOW TOO: where a range stands at the plateau's edge over
       lower ground (a wall running into the rock, a range rising out of a shelf) its foot throws the long shadow a tall
       wall throws — before, the wall's shadow stopped dead in a vertical cut where the wall met the mountain. mtnUp: a
       mountain tile with lower open ground beside it to the south or east, where its shadow can be seen */
    const mtnUp = new Uint8Array(N), tallSh = new Uint8Array(N);
    const cliffNear = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && t[yy * W + xx] === T.CLIFF) return true; } return false; };
    for (let i = W; i < N - W; i++) {
      if (t[i] !== T.MOUNTAIN || !e[i]) continue;
      const x = i % W, y = (i / W) | 0; if (x < 1 || x >= W - 1 || !cliffNear(x, y)) continue;
      for (const j of [i + 1, i + W, i + W + 1, i + W - 1, i - W + 1]) { const v = t[j]; if (v !== T.MOUNTAIN && (v === T.WATER || v === T.MOAT || e[j] < e[i])) { mtnUp[i] = 1; tallSh[i] = 1; break; } }
    }
    for (let i = 0; i < N; i++) tallSh[i] |= tallS[i];
    // the picture only ever lies within a tile of a cliff or a slope — and a cliff's cast shadow up to two tiles south-east
    // of it (a tall wall's reaches 30 px past its foot; cut where the painted tiles stopped, it ended in a square notch)
    const busy = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const v = t[i]; if (v !== T.CLIFF && v !== T.RAMP && !mtnUp[i]) continue; const x = i % W, y = (i / W) | 0, r2 = v === T.RAMP ? 1 : 2;
      for (let dy = -1; dy <= r2; dy++) for (let dx = -1; dx <= r2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) busy[yy * W + xx] = 1; } }
    this._prepFor = m; this._prepW = W; this._prepT = m.terrain; this._prepE = m.elev; this._stale = false; this._pe = pe;
    this._bits = []; this._done = []; this._rows = [];
    this._tile = new Map(); this._ver = (this._ver || 0) + 1;
    // a mountain's tone (the tier wash under whatever its rock leaves bare): the ground's levels spread into the
    // range, smooth, so no tile of it carries the massif's top tier beside lower ground
    const mt = new Float32Array(N), isM = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const v = t[i]; if (v === T.MOUNTAIN) { isM[i] = 1; mt[i] = e[i]; } else mt[i] = v === T.WATER || v === T.MOAT ? -1 : e[i]; }
    for (let it = 0; it < 24; it++) for (let i = 0; i < N; i++) {
      if (!isM[i]) continue; const x = i % W, y = (i / W) | 0; let s = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const v = mt[yy * W + xx]; if (v >= 0) { s += v; n++; } }
      if (n) mt[i] = s / n;
    }
    const hf = this._field(t, e, pe, rdir, tallC, W, H);
    return (this._pp = { need, pe, rdir, rA, rB, rD, rL, tallC, tallS, tallSh, mtnUp, busy, mt, maxK, hf });
  },
  /* THE SLOPES' SURFACE (v7b — the run-by-run slope stood in tile-shaped patches wherever a pass was not one clean
     strip: two tiles deep beside one, run ends, a corner): ONE smooth height over every pass, worked out once per world
     on a grid of 8 px cells. The levels round a pass are held (the top at its own, the ground below at its own; a side's
     or a north rim's tile at the top's height, so a pass's sides rise to the top), a face's rock is left out (the pass
     runs straight down past it), and the pass's cells are relaxed between them — each the mean of its neighbours, the
     smoothest surface that meets them, whatever the pass's shape. Then the pass and the tiles above and below it are
     eased a cell or two (a rounded brow and toe), and each cell keeps its height, its light (the north-west sun on its
     slope) and its bend (a brow convex, a toe concave). Read through _hfAt, bilinear: no tile edge anywhere in it. */
  _field(t, e, pe, rdir, tallC, W, H) {
    const N = W * H; let any = false; for (let i = 0; i < N; i++) if (rdir[i]) { any = true; break; }
    if (!any) return null;
    const CS = 8, K = 32 / CS, GW = W * K, GH = H * K, GN = GW * GH;
    const hv = new Float32Array(GN), md = new Uint8Array(GN), zn = new Uint8Array(GN);   // md: 0 held, 1 free, 2 left out
    const isW = v => v === T.WATER || v === T.MOAT;
    const faceT = i => { if (t[i] !== T.CLIFF) return false; if (tallC[i]) return true; const s = i + W; if (s >= N) return false; const v = t[s]; return isW(v) || (v !== T.CLIFF && v !== T.MOUNTAIN && e[s] < e[i]); };
    // the zone: each pass and the tiles above and below it along its fall line (its brow and its toe) — never the
    // tiles beside it, where a held edge and the ground below it would ease into a slope that is not there
    const zoneT = new Uint8Array(N), UPD = [0, -W, W, -1, 1];
    for (let i = 0; i < N; i++) {
      const d = rdir[i]; if (!d) continue; zoneT[i] = 1;
      for (const j of [i + UPD[d], i - UPD[d]]) if (j >= 0 && j < N && t[j] !== T.CLIFF && !zoneT[j]) zoneT[j] = 2;
    }
    for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
      const i = ty * W + tx, v = t[i], m = v === T.RAMP ? 1 : isW(v) || faceT(i) ? 2 : 0, h0 = v === T.RAMP ? pe[i] - 0.5 : pe[i];
      for (let cy = 0; cy < K; cy++) { const o = (ty * K + cy) * GW + tx * K; for (let cx = 0; cx < K; cx++) { hv[o + cx] = h0; md[o + cx] = m; zn[o + cx] = zoneT[i] && m !== 2 ? 1 : 0; } }
    }
    // the pass relaxed (over-relaxed Gauss-Seidel: the mean of its neighbours that are not left out)
    const free = []; for (let c = 0; c < GN; c++) if (md[c] === 1) free.push(c);
    const nb = (c, out) => { const x = c % GW; let s = 0, n = 0;
      if (x > 0 && md[c - 1] !== 2) { s += hv[c - 1]; n++; } if (x < GW - 1 && md[c + 1] !== 2) { s += hv[c + 1]; n++; }
      if (c >= GW && md[c - GW] !== 2) { s += hv[c - GW]; n++; } if (c < GN - GW && md[c + GW] !== 2) { s += hv[c + GW]; n++; }
      return n ? s / n : out; };
    for (let it = 0; it < 90; it++) for (let f = 0; f < free.length; f++) { const c = free[f], v = hv[c]; hv[c] = v + 1.85 * (nb(c, v) - v); }
    // the brow and the toe eased: the zone's cells (the pass and the tiles round it) blurred among themselves
    const zc = []; for (let c = 0; c < GN; c++) if (zn[c]) zc.push(c);
    const tmp = new Float32Array(zc.length);
    for (let pass = 0; pass < Math.max(0, TIER.SLOPE_EASE | 0); pass++) {
      for (let z = 0; z < zc.length; z++) { const c = zc[z], x = c % GW; let s = hv[c] * 2, n = 2;
        if (x > 0 && zn[c - 1]) { s += hv[c - 1]; n++; } if (x < GW - 1 && zn[c + 1]) { s += hv[c + 1]; n++; }
        if (c >= GW && zn[c - GW]) { s += hv[c - GW]; n++; } if (c < GN - GW && zn[c + GW]) { s += hv[c + GW]; n++; }
        tmp[z] = s / n; }
      for (let z = 0; z < zc.length; z++) hv[zc[z]] = tmp[z];
    }
    // its light and its bend, per cell of the zone (a face's cells beside it take their neighbours', so a pass's margin
    // reads on unbroken into the rock's ragged end)
    const lt = new Float32Array(GN), cv = new Float32Array(GN), gm = new Float32Array(GN), Z = TIER.SLOPE_Z, L = [-0.45, -0.6, 0.66], Ll = Math.hypot(L[0], L[1], L[2]);
    const lx = L[0] / Ll, ly = L[1] / Ll, lz = L[2] / Ll;
    const ok = c => c >= 0 && c < GN && md[c] !== 2;
    // (a neighbour off the zone and not part of the pass counts as this cell: a held edge beside the zone adds no slope)
    const okz = c => ok(c) && (zn[c] || md[c] === 1);
    for (const c of zc) {
      const x = c % GW, l = x > 0 && okz(c - 1) ? c - 1 : c, r = x < GW - 1 && okz(c + 1) ? c + 1 : c, u = okz(c - GW) ? c - GW : c, d = okz(c + GW) ? c + GW : c;
      const gx = (r - l) ? (hv[r] - hv[l]) / ((r - l) * CS) : 0, gy = (d - u) ? (hv[d] - hv[u]) / (((d - u) / GW) * CS) : 0;
      const nx = -Z * gx, ny = -Z * gy, nl = Math.hypot(nx, ny, 1);
      lt[c] = (nx * lx + ny * ly + lz) / nl - lz;
      cv[c] = (hv[l] + hv[r] + hv[u] + hv[d] - 4 * hv[c]);
      gm[c] = Math.hypot(gx, gy);
    }
    /* (v8) PAST THE PASS ITS LIGHT FADES within SLOPE_FADE cells: the eased surface runs a whole tile on over its brow
       and its toe, and the slope's shade lay there on the low ground as a dark smudge (its brow's light as a pale streak
       on the top) — a hillside's shading belongs to the hillside */
    { const FD = Math.max(1, TIER.SLOPE_FADE | 0), dist = new Uint8Array(GN).fill(255), qd = [];
      for (let c = 0; c < GN; c++) if (md[c] === 1) { dist[c] = 0; qd.push(c); }
      for (let h = 0; h < qd.length; h++) { const c = qd[h], x = c % GW, dc = dist[c] + 1; if (dc > FD) continue;
        for (const j of [x > 0 ? c - 1 : -1, x < GW - 1 ? c + 1 : -1, c - GW, c + GW]) if (j >= 0 && j < GN && dist[j] > dc) { dist[j] = dc; qd.push(j); } }
      for (const c of zc) if (md[c] !== 1) { const f = Math.max(0, 1 - dist[c] / (FD + 1)); lt[c] *= f; cv[c] *= f; gm[c] *= f; }
    }
    /* (v7c) the ground beside the zone (a pass's flanks along its run) takes a fading share of its light and bend, three
       cells out (0.6, 0.35, 0.15), so the slope's shading never stops on a tile's edge in a ruled line */
    { const fade = [0.6, 0.35, 0.15];
      for (let ring = 0; ring < fade.length; ring++) {
        const put = [];
        for (let c = 0; c < GN; c++) {
          if (zn[c] || md[c] !== 0) continue; const x = c % GW; let n = 0, a = 0, b = 0, g = 0;
          for (const j of [x > 0 ? c - 1 : -1, x < GW - 1 ? c + 1 : -1, c - GW, c + GW]) if (j >= 0 && j < GN && zn[j] && (ring ? zn[j] === 10 + ring - 1 : (zn[j] === 1))) { n++; a += lt[j]; b += cv[j]; g += gm[j]; }
          if (n) put.push([c, a / n, b / n, g / n]);
        }
        const k = ring ? fade[ring] / fade[ring - 1] : fade[0];
        for (const [c, a, b, g] of put) { lt[c] = a * k; cv[c] = b * k; gm[c] = g * k; zn[c] = 10 + ring; }
      }
    }
    // the cells left out beside the zone (a face's rock, the water) take their neighbours' values, two cells deep
    for (let ring = 0; ring < 2; ring++) {
      const put = [];
      for (let c = 0; c < GN; c++) {
        if (md[c] !== 2 || zn[c]) continue; const x = c % GW; let n = 0, h = 0, a = 0, b = 0, g = 0;
        for (const j of [x > 0 ? c - 1 : -1, x < GW - 1 ? c + 1 : -1, c - GW, c + GW]) if (j >= 0 && j < GN && zn[j]) { n++; h += hv[j]; a += lt[j]; b += cv[j]; g += gm[j]; }
        if (n) put.push([c, h / n, a / n, b / n, g / n]);
      }
      for (const [c, h, a, b, g] of put) { hv[c] = h; lt[c] = a; cv[c] = b; gm[c] = g; zn[c] = 2; }
    }
    return { CS, GW, GH, hv, lt, cv, gm, zn };
  },
  // the slopes' surface at a world pixel: { h, lt, cv } bilinear between the four cells round it, or null off it
  _hfAt(hf, wx, wy) {
    const CS = hf.CS, u = wx / CS - 0.5, v = wy / CS - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
    const GW = hf.GW, GH = hf.GH, X0 = x0 < 0 ? 0 : x0 >= GW ? GW - 1 : x0, X1 = x0 + 1 < 0 ? 0 : x0 + 1 >= GW ? GW - 1 : x0 + 1;
    const Y0 = y0 < 0 ? 0 : y0 >= GH ? GH - 1 : y0, Y1 = y0 + 1 < 0 ? 0 : y0 + 1 >= GH ? GH - 1 : y0 + 1;
    const a = Y0 * GW + X0, b = Y0 * GW + X1, c = Y1 * GW + X0, d = Y1 * GW + X1, zn = hf.zn;
    if (!zn[a] && !zn[b] && !zn[c] && !zn[d]) return null;
    const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
    // (a cell off the zone counts as flat ground: no light, no bend)
    const za = zn[a] ? 1 : 0, zb = zn[b] ? 1 : 0, zc = zn[c] ? 1 : 0, zd = zn[d] ? 1 : 0;
    return { h: hf.hv[a] * w0 + hf.hv[b] * w1 + hf.hv[c] * w2 + hf.hv[d] * w3,
      lt: hf.lt[a] * w0 * za + hf.lt[b] * w1 * zb + hf.lt[c] * w2 * zc + hf.lt[d] * w3 * zd,
      cv: hf.cv[a] * w0 * za + hf.cv[b] * w1 * zb + hf.cv[c] * w2 * zc + hf.cv[d] * w3 * zd,
      g: hf.gm[a] * w0 * za + hf.gm[b] * w1 * zb + hf.gm[c] * w2 * zc + hf.gm[d] * w3 * zd };
  },
  /* THE TIER LINES: for each level k two curves — the OUTER line round everything at or above k (where the
     ground drops), and the INNER line round the ground a man can stand on up there (k's tiles less its cliff
     ring; a slope is walked, so it stands inside). Between the two lies the ring's ROCK, so what cannot be
     walked is exactly what looks like rock, and neither curve is the tile grid: each region is traced
     (R.floodTrace), smoothed over the lattice (three Chaikin passes — a corner rounds, a staircase sweeps) and
     wandered TIER.WANDER px along its normal on the painter's own noise (the two lines on noise of their own,
     so the rock between them never runs as a ruled ribbon), then cut into scanline crossings: per world pixel
     row, the sorted x of every place the line crosses that row's middle. Keys: k the outer line, k + 16 the
     inner. Worked out once per world. */
  _inside(i, key) {
    if (key < 16) return this._pe[i] >= key;
    return this._pe[i] >= key - 16 && S.map.terrain[i] !== T.CLIFF;
  },
  _rowsFor(key) {
    if (this._rows[key]) return this._rows[key];
    const W = CFG.W, H = CFG.H, PH = H * 32, rows = new Array(PH);
    const regions = R.floodTrace((x, y) => x >= 0 && y >= 0 && x < W && y < H && this._inside(y * W + x, key));
    const salt = key >= 16 ? 113 : 0;
    for (const rg of regions) for (const loop0 of rg.loops) {
      const loop = this._rough(R.chaikin(this._smooth(loop0, TIER.LINE_SMOOTH | 0), 3), salt), n = loop.length;
      for (let i = 0; i < n; i++) {
        const a = loop[i], b = loop[(i + 1) % n], ya = a[1], yb = b[1];
        if (ya === yb) continue;
        const lo = Math.min(ya, yb), hi = Math.max(ya, yb);
        for (let r = Math.ceil(lo - 0.5); r + 0.5 < hi; r++) {
          if (r < 0 || r >= PH) continue;
          const f = (r + 0.5 - ya) / (yb - ya), x = a[0] + (b[0] - a[0]) * f;
          (rows[r] || (rows[r] = [])).push(x);
        }
      }
    }
    for (let r = 0; r < PH; r++) if (rows[r]) rows[r].sort((p, q) => p - q);
    return (this._rows[key] = rows);
  },
  /* a traced loop (a point at every tile corner) eased over r tiles of its length either way: a staircase of
     one-tile steps (a diagonal edge) becomes the slant it is, never a row of little walls each facing south */
  _smooth(pts, r) {
    const n = pts.length; if (r < 1 || n < 2 * r + 3) return pts;
    // each corner moves at most a third of a tile (a staircase's corners stand 0.35 tile off its slant): enough to
    // straighten a diagonal, never to fill a notch a man can walk into — the rock must lie where the cliff is
    const out = new Array(n), m = 2 * r + 1, CAP = 0.36;
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0; for (let j = -r; j <= r; j++) { const p = pts[(i + j + n) % n]; x += p[0]; y += p[1]; }
      const p = pts[i]; let dx = x / m - p[0], dy = y / m - p[1]; const l = Math.hypot(dx, dy);
      if (l > CAP) { dx *= CAP / l; dy *= CAP / l; }
      out[i] = [p[0] + dx, p[1] + dy];
    }
    return out;
  },
  // a smoothed loop (tile units) to world px, each point pushed along its normal by the noise
  _rough(pts, salt) {
    const n = pts.length, out = new Array(n), A = TIER.WANDER, so = (salt | 0) & 255;
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], p = pts[i];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
      const X = p[0] * 32, Y = p[1] * 32, d = (this._nz[((((Y | 0) + so) & 255) << 8) | ((X | 0) & 255)] - 0.5) * 2 * A;
      out[i] = [X + nx * d, Y + ny * d];
    }
    return out;
  },
  /* inside a line's region at a world pixel, as a bit: each 32x32 block of the world is worked out once (the
     first time a tile near it is painted) from the line's crossings, and kept for the world */
  _in(wx, wy, key) {
    const W = CFG.W, H = CFG.H, PW = W * 32;
    if (wx < 0) wx = 0; else if (wx >= PW) wx = PW - 1;
    if (wy < 0) wy = 0; else if (wy >= H * 32) wy = H * 32 - 1;
    if (!this._bits[key]) { this._bits[key] = new Uint8Array((PW * H * 32) >> 3); this._done[key] = new Uint8Array(W * H); }
    const b = (wy >> 5) * W + (wx >> 5);
    if (!this._done[key][b]) this._fill(wx >> 5, wy >> 5, key);
    const q = wy * PW + wx;
    return (this._bits[key][q >> 3] >> (q & 7)) & 1;
  },
  _fill(bx, by, key) {
    const W = CFG.W, H = CFG.H, PW = W * 32;
    if (bx < 0 || by < 0 || bx >= W || by >= H) return;
    if (!this._bits[key]) { this._bits[key] = new Uint8Array((PW * H * 32) >> 3); this._done[key] = new Uint8Array(W * H); }
    if (this._done[key][by * W + bx]) return;
    const bits = this._bits[key], x0 = bx << 5, y0 = by << 5;
    // a block whose 3x3 of tiles are all inside (or all outside) is whole: the line never comes within a tile of it
    // (it strays a quarter tile at most from the lattice)
    let up = 0, dn = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.min(W - 1, Math.max(0, bx + dx)), yy = Math.min(H - 1, Math.max(0, by + dy)); if (this._inside(yy * W + xx, key)) up++; else dn++; }
    if (!up) { this._done[key][by * W + bx] = 1; return; }
    if (!dn) { for (let y = 0; y < 32; y++) { const q0 = (y0 + y) * PW + x0; bits.fill(255, q0 >> 3, (q0 + 32) >> 3); } this._done[key][by * W + bx] = 1; return; }
    /* (v9) the block is marked worked out only once it IS: a trace that threw left it marked and empty for the rest of
       the world (its ground read as the low ground, every wall beside it gone) — now it is asked again next time */
    let rows;
    try { rows = this._rowsFor(key); } catch (e) { this.fault(e, bx, by); return; }
    this._done[key][by * W + bx] = 1;
    for (let y = 0; y < 32; y++) {
      const cr = rows[y0 + y]; if (!cr) continue;
      let j = 0, ins = false;
      for (let x = 0; x < 32; x++) {
        const xc = x0 + x + 0.5;
        while (j < cr.length && cr[j] < xc) { ins = !ins; j++; }
        if (ins) { const q = (y0 + y) * PW + x0 + x; bits[q >> 3] |= 1 << (q & 7); }
      }
    }
  },
  _terrAt(wx, wy) { const x = Math.floor(wx / 32), y = Math.floor(wy / 32); return MapGen.inB(x, y) ? (S.map.seenTerrain || S.map.terrain)[y * CFG.W + x] : -1; },
  /* how tall the wall is at a world pixel (1: a wall two tiles high, 0: one tile), eased between tile centres both ways
     (smoothstepped) over the wall's rows and a row either side — its height changes over a tile, never at a tile's edge */
  _tallAt(pp, wx, wy, arr) {
    const W = CFG.W, H = CFG.H, A = arr || pp.tallS || pp.tallC;
    const fx = wx / 32 - 0.5, fy = wy / 32 - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy);
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : A[y * W + x];
    const a = fx - x0, b = fy - y0, sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b);
    const t0 = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sa, t1 = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sa;
    return t0 + (t1 - t0) * sb;
  },
  // px of the top's grass hanging over a face's lip, or a band's inner edge, at a world coordinate
  _hang(a) { return this._h(a, 3) < TIER.OVERHANG ? 1 + ((this._h(a, 4) * this._h(a, 8) * 2.4) | 0) : 0; },
  // a rain gully down the face at this column (the face's own test: _faceFx)
  _gully(wx) { const G = this.geo(); return this._h(wx >> 1, 641) < G.gully * TIER.GULLY; },
  /* the tile on one side of a drop at a world pixel: the pixel's own tile when it stands on
     that side of level k (up: at or above it), else the next tile against the drop's way
     (the tier line wanders a little either side of the tile edge) — its index, or -1 */
  _side(wx, wy, k, up, sx, sy, tries) {
    const W = CFG.W, H = CFG.H, pe = this._pe;
    let x = wx >> 5, y = wy >> 5;
    for (let n = 0; n < (tries || 2); n++) {
      if (x < 0 || y < 0 || x >= W || y >= H) return -1;
      const i = y * W + x; if ((pe[i] >= k) === up) return i;
      if (up) { x -= sx; y -= sy; } else { x += sx; y += sy; }
    }
    return -1;
  },
  /* A DROP IS DRAWN WHERE IT IS ROCK: between two tiles the line passes between (iu above, il below),
     never against a mountain (its own art stands there) or a slope, into the water only from a cliff,
     and never between two woods (the trees hide the step) */
  _dropOK(iu, il, terr) {
    if (iu < 0 || il < 0) return false;
    const tu = terr[iu], tl = terr[il];
    if (tu < 0 || tl < 0 || tu === T.MOUNTAIN || tl === T.MOUNTAIN || tu === T.RAMP || tl === T.RAMP) return false;
    if (tl === T.WATER || tl === T.MOAT) return tu === T.CLIFF;
    return !(this._woody(tu) && this._woody(tl));
  },
  // the slopes whose ground could reach a tile (its own and the eight round it)
  _rampsNear(pp, tx, ty) {
    const W = CFG.W, H = CFG.H, out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx, y = ty + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = y * W + x; if (pp.rdir[i]) out.push(i);
    }
    return out;
  },
  /* A SLOPE'S GROUND at a world pixel, or null: its own tile and a toe of TIER.RAMP_TOE px run on onto the
     low ground below it (rounding off at the run's ends). s: how far up it is (0 the toe's end, 1 the top),
     lat: px across the run from its low-numbered end (wR wide), t: how far into the toe (0 on the tile),
     wallA / wallB: rock stands at that end of the run. The one geometry the picture and a man's climb share. */
  _incl(pp, list, wx, wy, k, terr) {
    const W = CFG.W, TOE = TIER.RAMP_TOE;
    for (const i of list) {
      if (k != null && pp.pe[i] !== k) continue;
      const d = pp.rdir[i], rx = i % W, ry = (i / W) | 0, a = pp.rA[i], bb = pp.rB[i], vert = d <= 2;
      const rd = pp.rD ? pp.rD[i] : 0, rl = pp.rL ? pp.rL[i] || 1 : 1, T2 = rl * 32 + TOE, foot = rd === 0;
      const wR = (bb - a + 1) * 32;
      let lat, s, t;
      const MG = TIER.RAMP_MARGIN;                // the run's end tiles reach a margin into the shoulders beside it
      if (vert) {
        if (wx < rx * 32 - (rx === a ? MG : 0) || wx >= rx * 32 + 32 + (rx === bb ? MG : 0)) continue;
        lat = wx - a * 32;
        const inT = wy >= ry * 32 && wy < ry * 32 + 32;
        if (d === 1) { const yb = (ry + rd) * 32 + 32; if (!inT && !(foot && wy >= yb && wy < yb + TOE)) continue; s = (yb + TOE - wy - 0.5) / T2; t = wy >= yb ? (wy - yb + 1) / TOE : 0; }
        else { const yt = (ry - rd) * 32; if (!inT && !(foot && wy < yt && wy >= yt - TOE)) continue; s = (wy - (yt - TOE) + 0.5) / T2; t = wy < yt ? (yt - wy) / TOE : 0; }
      } else {
        if (wy < ry * 32 - (ry === a ? MG : 0) || wy >= ry * 32 + 32 + (ry === bb ? MG : 0)) continue;
        lat = wy - a * 32;
        const inT = wx >= rx * 32 && wx < rx * 32 + 32;
        if (d === 3) { const xr = (rx + rd) * 32 + 32; if (!inT && !(foot && wx >= xr && wx < xr + TOE)) continue; s = (xr + TOE - wx - 0.5) / T2; t = wx >= xr ? (wx - xr + 1) / TOE : 0; }
        else { const xl = (rx - rd) * 32; if (!inT && !(foot && wx < xl && wx >= xl - TOE)) continue; s = (wx - (xl - TOE) + 0.5) / T2; t = wx < xl ? (xl - wx) / TOE : 0; }
      }
      if (t > 0) { const ins = t * t * Math.min(14, wR * 0.3); if (lat < ins || lat > wR - 1 - ins) continue; }
      let wallA = false, wallB = false;
      if (terr) {
        const ea = vert ? ry * W + a - 1 : (a - 1) * W + rx, eb = vert ? ry * W + bb + 1 : (bb + 1) * W + rx;
        wallA = ea >= 0 && terr[ea] === T.CLIFF; wallB = eb < terr.length && terr[eb] === T.CLIFF;
      }
      const m = lat < 0 ? -lat : lat > wR - 1 ? lat - (wR - 1) : 0;    // px into a shoulder beside the run (its margin)
      return { s: s < 0 ? 0 : s > 1 ? 1 : s, lat, wR, d, t, wallA, wallB, k: pp.pe[i], len: T2, m };
    }
    return null;
  },
  /* the tile's window onto level k: its columns from UP px above the tile to DN below (one px either side),
     and its rows (one px above and below) from SWX px left of it to SWX right — each with the run length to
     the next change of side along it, so "how far below is the drop" is a read, never a walk */
  _win(k, x0, y0, VC, VR, UP, HC, HR, SWX) {
    const PW = CFG.W * 32, PH = CFG.H * 32;
    for (let by = (y0 - UP) >> 5; by <= (y0 + VR - UP) >> 5; by++) for (let bx = (x0 - SWX) >> 5; bx <= (x0 + 32 + SWX) >> 5; bx++) this._fill(bx, by, k);
    const bits = this._bits[k];
    const rd = (wx, wy) => { if (wx < 0) wx = 0; else if (wx >= PW) wx = PW - 1; if (wy < 0) wy = 0; else if (wy >= PH) wy = PH - 1; const q = wy * PW + wx; return (bits[q >> 3] >> (q & 7)) & 1; };
    const B = this._wb || (this._wb = []), sz = VC * VR + HC * HR;
    let w = B[k]; if (!w || w.sz !== sz) w = B[k] = { sz, v: new Uint8Array(VC * VR), dDn: new Uint8Array(VC * VR), dUp: new Uint8Array(VC * VR), h: new Uint8Array(HC * HR), dRt: new Uint8Array(HC * HR), dLt: new Uint8Array(HC * HR) };
    const { v, dDn, dUp, h, dRt, dLt } = w;
    for (let c = 0; c < VC; c++) {
      const wx = x0 - 1 + c, o = c * VR;
      for (let r = 0; r < VR; r++) v[o + r] = rd(wx, y0 - UP + r);
      dDn[o + VR - 1] = 255;
      for (let r = VR - 2; r >= 0; r--) dDn[o + r] = v[o + r] !== v[o + r + 1] ? 1 : Math.min(255, dDn[o + r + 1] + 1);
      dUp[o] = 255;
      for (let r = 1; r < VR; r++) dUp[o + r] = v[o + r] !== v[o + r - 1] ? 1 : Math.min(255, dUp[o + r - 1] + 1);
    }
    for (let r = 0; r < HR; r++) {
      const wy = y0 - 1 + r, o = r * HC;
      for (let c = 0; c < HC; c++) h[o + c] = rd(x0 - SWX + c, wy);
      dRt[o + HC - 1] = 255;
      for (let c = HC - 2; c >= 0; c--) dRt[o + c] = h[o + c] !== h[o + c + 1] ? 1 : Math.min(255, dRt[o + c + 1] + 1);
      dLt[o] = 255;
      for (let c = 1; c < HC; c++) dLt[o + c] = h[o + c] !== h[o + c - 1] ? 1 : Math.min(255, dLt[o + c - 1] + 1);
    }
    return w;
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
    // vertical JOINTS (the wall's columns): a dark crack every few px wandering down it, its right lip lit, most of
    // them broken here and there — what makes a band of rock read as a wall standing up
    const JS = Math.max(6, TIER.JOINT_SP | 0), jx = along + Math.round((this._nz[(((dt >> 2) & 255) << 8) | 91] - 0.5) * 3);
    const jc = Math.floor(jx / JS), jo = jx - jc * JS;
    if (TIER.JOINT > 0 && this._h(jc, 917) < 0.75 && this._h(jc, 919 + (dt >> 3)) > 0.22) {
      if (jo === 0) f *= 1 - 0.38 * TIER.JOINT; else if (jo === 1) f *= 1 + 0.12 * TIER.JOINT;
    }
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
  _mtnCorners(tx, ty, terr, land) {
    const W = CFG.W, e = S.map.elev, mt = this._pp && this._pp.mt, cv = [];
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      // a corner the open ground touches takes that ground's own level (the foot meets it with no step in the wash —
      // the spread field mixed in left a step at every foot, steeper the stronger the tint); the range's own corners
      // take the spread field
      let s = 0, n = 0, sm = 0, nm = 0;
      for (const [ax, ay] of [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]]) {
        const xx = tx + ax, yy = ty + ay; if (!MapGen.inB(xx, yy)) continue;
        const j = yy * W + xx, v = terr[j];
        if (land(v)) { s += e[j]; n++; } else if (v === T.MOUNTAIN && mt) { sm += mt[j]; nm++; }
      }
      cv.push(n ? s / n : nm ? sm / nm : -1);
    }
    const known = cv.filter(v => v >= 0);
    const fb = known.length ? known.reduce((a, b) => a + b, 0) / known.length : e[ty * W + tx];
    for (let q = 0; q < 4; q++) if (cv[q] < 0) cv[q] = fb;
    return cv;
  },
  _mtnTone(g, tx, ty, terr, land, layer) {
    const cv = this._mtnCorners(tx, ty, terr, land);
    if (cv.every(v => v <= 0)) return;
    this._toneTile(g, tx, ty, cv, layer);
  },
  /* (v8) A TOP'S TONE, PATCHY (operator, the v8 brief: "avoid uniform green rectangles or abrupt color/texture
     changes"): the tier's faint lift swells and fades over broad patches a few tiles across (_tintPatch, one smooth
     field of the world, the busy tiles' own), so a plateau's top is the land's own grass, a little lighter here and
     there — never a flat light rectangle. cv: the level at the tile's four corners (all alike on open ground) */
  // (v8) the tint in broad patches a few tiles across (and a little grain in them): where a patch thins the top is the
  // meadow's own grass, where it swells a little paler — the top never one even sheet of a lighter green
  _tintPatch(wx, wy) { return Math.max(0, 1 + TIER.TINT_PATCH * ((this._nzS(wx, wy, 88, 71) - 0.5) * 1.7 + (this._nzS(wx, wy, 6, 73) - 0.5) * 0.5)); },
  /* (v9) WEBKIT CAN HAND BACK A STALE COPY OF A CANVAS AFTER putImageData (WebKit bugs 229986 and 222341: the copy a
     canvas keeps for drawing it as a source is not renewed by a put, only by a draw): drawn as a source, the reused
     scratch could lay the tile painted before it on the next tile — a run of one picture tile after tile, the wall
     missing. A nominal draw after every put renews it (PixiJS's workaround: a rect of no width, so it draws nothing). */
  _fresh(c) { c.fillStyle = 'rgba(0,0,0,0)'; c.fillRect(0, 0, 0, 1); },
  /* (v9) A FAULT IN THE PAINTER IS NOTED, NEVER THROWN ON: a throw inside the bake left the rest of the world unpainted,
     and one in the V4 ground's own read (barrenFine) stood that ground down for the session. Noted in the error ring
     (a few times at most), the tile left as the ground under it. */
  _faults: 0,
  fault(e, bx, by) {
    if (this._faults++ >= 4) return;
    try { if (typeof Feedback !== 'undefined' && Feedback.noteError) Feedback.noteError('Tiers: ' + ((e && e.message) || e), e && e.stack, 'tiers.js ' + bx + ',' + by); } catch (_) {}
    try { console.warn('Tiers: painter fault at', bx, by, e); } catch (_) {}
  },
  _toneTile(g, tx, ty, cv, layer) {
    const TL = 32, x0 = tx * TL, y0 = ty * TL;
    if (!this._mtc) { this._mtc = document.createElement('canvas'); this._mtc.width = this._mtc.height = TL; this._mtg = this._mtc.getContext('2d', { willReadFrequently: true }); this._mti = this._mtg.createImageData(TL, TL); }
    const D = this._mti.data, flat = cv[0] === cv[1] && cv[1] === cv[2] && cv[2] === cv[3];
    for (let y = 0; y < TL; y++) for (let x = 0; x < TL; x++) {
      const u = (x + 0.5) / TL, v = (y + 0.5) / TL, k = flat ? cv[0] : (cv[0] * (1 - u) + cv[1] * u) * (1 - v) + (cv[2] * (1 - u) + cv[3] * u) * v, o = (y * TL + x) * 4;
      HighlandArt.mantle(D, o, x0 + x, y0 + y, TIER.TINT * k * this._tintPatch(x0 + x, y0 + y));
    }
    this._mtg.putImageData(this._mti, 0, 0); this._fresh(this._mtg);
    g.save(); if (layer) g.globalCompositeOperation = 'destination-over'; g.drawImage(this._mtc, x0, y0); g.restore();
  },
  /* (v10) A CRAG STANDS ON THE TOP'S OWN GROUND: to the rules its footprint is a mountain, but to this painter it is
     the plateau it rises from — a mountain tile draws no rim (its drop is the range's own art), so a crag at a
     plateau's edge left the lip under it a flat box cut out of the crest. While a tile (or the tables) is painted the
     crag's tiles read as grass and are put back the moment it is done: a crag's own tiles, never a range tile a spur
     crag's upper row leans on (its lower row only) */
  _cragSwap(arr) {
    const L = typeof Crags !== 'undefined' && Crags.list ? Crags.list() : null;
    if (!L || !L.length || !arr) return null;
    const W = CFG.W, out = [];
    for (const c of L) for (let dy = c.spur ? c.h - 1 : 0; dy < c.h; dy++) for (let dx = 0; dx < c.w; dx++) {
      const j = (c.y + dy) * W + c.x + dx; if (arr[j] === T.MOUNTAIN) { out.push(j); arr[j] = T.GRASS; }
    }
    return out.length ? out : null;
  },
  _cragBack(arr, sw) { if (sw) for (const j of sw) arr[j] = T.MOUNTAIN; },
  /* THE TERRACES IN VIEW FIRST (build 277, R.tickBake): while a sliced bake runs, a cliff tile (a busy
     tile with two levels in it) outside `_defer` — the opening view and DEFER_M tiles round it — is left
     for later; deferDone hands the list to R.queueTiers. Its own tone-only neighbours still paint. */
  DEFER_M: 2,
  deferFrom(v) {
    const M = this.DEFER_M;
    this._defer = { x0: Math.floor(v.x0) - M, y0: Math.floor(v.y0) - M, x1: Math.ceil(v.x1) + M, y1: Math.ceil(v.y1) + M };
    this._later = [];
  },
  deferDone() { const L = this._later; this._defer = null; this._later = null; return L; },
  paint(g, tx, ty) {
    if (!S || !S.map || !S.map.tiered || !S.map.elev) return;
    if (!MapGen.onBoard(tx, ty)) return;
    const d = this._defer;
    if (d && (tx < d.x0 || tx > d.x1 || ty < d.y0 || ty > d.y1)) {
      const pp = this._prep(), code = pp && pp.need[ty * CFG.W + tx];
      if (code && pp.busy[ty * CFG.W + tx] && (code >> 4) !== (code & 15)) { this._later.push([tx, ty]); return; }
    }
    const arr = S.map.seenTerrain || S.map.terrain, sw = this._cragSwap(arr);
    try { this._paint(g, tx, ty); } finally { this._cragBack(arr, sw); }
  },
  _paint(g, tx, ty) {
    this._init();
    const pp = this._prep(), W = CFG.W, ti = ty * W + tx, code = pp.need[ti];
    if (!code) return;
    const lo = code >> 4, hi = code & 15, TL = 32, x0 = tx * TL, y0 = ty * TL;
    const terr = S.map.seenTerrain || S.map.terrain;
    const isMtn = v => v === T.MOUNTAIN, isWet = v => v === T.WATER || v === T.MOAT, land = v => v >= 0 && !isWet(v) && !isMtn(v);
    /* THE TONE LIES ON THE GROUND, NEVER ON WHAT STANDS ON IT: over the V4/V5 ground the cache is a layer
       of things (bushes, stones, the decals) over transparency, so the wash goes in UNDER them
       (destination-over) — a berry bush on a plateau keeps its own colours, and no tile's edge shows in a
       stand of them. The classic cache is opaque ground: there it is laid over, as ever. */
    const layer = typeof TerrainX !== 'undefined' && !!TerrainX._painted;
    if (lo === hi || !pp.busy[ti]) {            // a tier's open ground: only its tone
      const k = S.map.elev[ti];
      // a mountain tile takes the tone of the ground it meets, not its massif's
      if (isMtn(terr[ti]) && TIER.TINT > 0) { this._mtnTone(g, tx, ty, terr, land, layer); return; }
      if (k && TIER.TINT > 0 && terr[ti] >= 0 && !isWet(terr[ti])) this._toneTile(g, tx, ty, [k, k, k, k], layer);
      return;
    }
    // (v9) the scratch is a CPU canvas (willReadFrequently): a put lands in its own memory, never a GPU surface a draw
    // could read before the put arrived (WebKit bug 222341), and _fresh renews its copy after every put
    if (!this._img) { this._scr = document.createElement('canvas'); this._scr.width = this._scr.height = TL; this._sg = this._scr.getContext('2d', { willReadFrequently: true }); this._img = this._sg.createImageData(TL, TL); }
    /* A BUSY TILE IS PAINTED ONCE: its picture is a pure function of the levels (fixed for the world), the
       dials, and what each tile of its 5x5 is (no pass reaches further than a tile), so it is kept and
       blitted again until one of those moves */
    let sig = layer ? 2 : 0, dk = 0;
    for (const kk in TIER) { const v = TIER[kk]; if (typeof v === 'number') dk = (Math.imul(dk, 31) + Math.round(v * 1000)) | 0; }
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = tx + dx, yy = ty + dy, v = MapGen.inB(xx, yy) ? terr[yy * W + xx] : -1;
      sig = Math.imul(sig, 7) + (v === T.MOUNTAIN ? 1 : isWet(v) ? 2 : v === T.CLIFF ? 3 : v === T.RAMP ? 4 : this._woody(v) ? 5 : 0) | 0;
    }
    const C = this._tile || (this._tile = new Map()), hit = C.get(ti);
    if (hit && hit.s === sig && hit.v === this._ver && hit.k === dk) { this._blit(g, x0, y0, hit.u, hit.d); return; }
    const D = this._img.data; D.fill(0);
    const TM = this._tm || (this._tm = new Uint8Array(TL * TL)); TM.fill(0);   // pixels that are only the tier's tone
    const P = this._px, pe = pp.pe;
    // ---- the windows onto each level passing by: its outer line (where the ground drops) and its inner (where a man can stand) ----
    const SCR = Math.ceil(TIER.SCREE_W * 1.6) + 2, UP = 70, DN = 70, SWX = 40;
    const VC = TL + 2, VR = TL + UP + DN, HC = TL + 2 * SWX, HR = TL + 2;
    const lvO = [], lvI = [];
    for (let k = lo + 1; k <= hi; k++) { lvO[k] = this._win(k, x0, y0, VC, VR, UP, HC, HR, SWX); lvI[k] = this._win(k + 16, x0, y0, VC, VR, UP, HC, HR, SWX); }
    const VI = (cx, cy) => (cx + 1) * VR + cy + UP, HI = (cx, cy) => (cy + 1) * HC + cx + SWX;
    /* ---- 1. what each pixel IS (the tile and a px round it): the top of a level, the ring's rock, or a slope.
       The rock between the two lines is drawn by the way its drop faces: a FACE where the ground falls below it
       (the camera looks at the wall — as tall as the ring is deep), a SIDE band where it falls east or west, a
       CREST where it falls north (the camera cannot see that face; it sees the broken rock along the top) ---- */
    const NW2 = TL + 2, CN = NW2 * NW2;
    const cls = this._cls || (this._cls = new Uint8Array(CN)), kv = this._kv || (this._kv = new Uint8Array(CN));
    const sty = this._sty || (this._sty = new Uint8Array(CN)), pa = this._pa || (this._pa = new Uint8Array(CN));
    const pb = this._pb || (this._pb = new Uint8Array(CN)), pc = this._pc || (this._pc = new Uint8Array(CN));
    const incs = this._incs || (this._incs = new Array(CN));
    const rl = this._rampsNear(pp, tx, ty);
    /* (v9) how near a slope of level k a pixel is, as a share of TIER.TAPER (1: past it) — the edges taper into a pass */
    const TPW = Math.max(1, TIER.TAPER || 0), rr = [];
    if (TIER.TAPER > 0) for (const i of rl) rr.push([(i % W) * 32, ((i / W) | 0) * 32, pp.pe[i]]);
    const taperK = (wx, wy, k) => {
      let best = TPW;
      for (const r of rr) {
        if (r[2] !== k) continue;
        const dx = wx < r[0] ? r[0] - wx : wx > r[0] + 31 ? wx - r[0] - 31 : 0, dy = wy < r[1] ? r[1] - wy : wy > r[1] + 31 ? wy - r[1] - 31 : 0;
        const dd = Math.sqrt(dx * dx + dy * dy); if (dd < best) best = dd;
      }
      return best / TPW;
    };
    this._taperK = taperK;
    for (let cy = -1; cy <= TL; cy++) for (let cx = -1; cx <= TL; cx++) {
      const wx = x0 + cx, wy = y0 + cy, q2 = (cy + 1) * NW2 + cx + 1;
      let c = 0, kk = lo; incs[q2] = null;
      /* (v8) A MOUNTAIN'S OWN GROUND HAS NO RIM: a massif stands on the highest tier beside it, so one that straddles a
         plateau's edge is a level above the low ground on its far side — and the ring drew a crest along the rock's own
         foot there, lit pixels in the wash that stepped against the meadow. Its drop is its own art; its ground takes
         only the tone. */
      if (wx >= 0 && wy >= 0 && wx < W * TL && isMtn(terr[(wy >> 5) * W + (wx >> 5)])) { cls[q2] = 0; kv[q2] = lo; continue; }
      for (let k = hi; k > lo; k--) {
        // the rock's own lines first (the ring ends at a pass where its traced line rounds it off — never on the tile's
        // edge), then a slope's ground (its tile, a margin into the shoulders, its toe), then the top of k
        const O = lvO[k], vi = VI(cx, cy), inO = O.v[vi], I = lvI[k], inI = inO && I.v[vi];
        // (on a pass's own tile the slope always wins: the smoothed inner line sags across a pass and would close it)
        const own = (wy >> 5) * W + (wx >> 5), onRamp = wx >= 0 && wy >= 0 && terr[own] === T.RAMP;
        if (rl.length) {
          const inc = this._incl(pp, rl, wx, wy, k, terr);
          // beside the run the rock ends raggedly: the pass bites a few px into it, more here, less there
          if (inc && (onRamp || !(inO && !inI) || (inc.m > 0 && inc.m < 2 + this._nz[(((((inc.d <= 2 ? wy : wx) >> 1) & 255)) << 8) | 151] * 12))) { c = 2; kk = k; incs[q2] = inc; break; }
        }
        if (!inO) continue;
        kk = k;
        if (inI) break;                                    // the top of k
        c = 1;
        const ho = HI(cx, cy);
        const ddO = O.dDn[vi], duO = O.dUp[vi], drO = O.dRt[ho], dlO = O.dLt[ho];
        const duI = I.dUp[vi], ddI = I.dDn[vi], drI = I.dRt[ho], dlI = I.dLt[ho];
        const hs = Math.min(drO, dlO);
        let st = 3, a = duO, b = Math.min(255, duO + ddI - 1), cc = 0;                // a crest, unless…
        /* …the ground falls below it: a face. (v7d) As tall as the wall is high (FH: a tile, or two where it was
           deepened, eased along its run), and at a corner it keeps that height out to within a third of it of the
           side's drop (a steep bevel down to the corner, 3 px of height a px) — cut off on the diagonal where a side
           drop came nearer, its top bowed down at both ends and a short wall read as a boulder */
        if (ddO <= duO && ddO <= 68) {
          const FH = 34 + 32 * this._tallAt(pp, wx, wy + ddO - 1);
          if (ddO <= FH && ddO <= 3 * hs + 6) {
            const iu = this._side(wx, wy, k, true, 0, 1), il = this._side(wx, wy + ddO, k, false, 0, 1, 3);   // (a tall wall's foot can lie two tiles above the ground below it)
            if (this._dropOK(iu, il, terr)) { st = 0; a = ddO; b = Math.min(72, Math.min(Math.round(FH), duI + ddO - 1)); cc = Math.max(0, Math.min(duI, Math.round(FH) - ddO + 1) - 1); }
          }
        }
        /* (v7e) …or the wall runs on into a mountain: its foot stands on the range's rock, not the low ground (no drop to
           draw there), so its face is carried on down to the mountain's top edge, where the range's drawn rock covers its
           foot — before, that stretch of the ring was drawn as rock seen from above, a flat slab meeting the face on a
           tile's edge */
        if (st === 3) {
          const fy = this._mtnFoot(wx, wy, terr, k);
          // (only where the top runs on above it: a plateau's north rim with the range south of it keeps its crest)
          if (fy > wy && duO > fy - wy) {
            const dd = fy - wy, FH = 34 + 32 * this._tallAt(pp, wx, fy - 1);
            if (dd <= FH && dd <= 68) { st = 0; a = dd; b = Math.min(72, Math.min(Math.round(FH), duI + dd - 1)); cc = Math.max(0, Math.min(duI, Math.round(FH) - dd + 1) - 1); }
          }
        }
        let sideNo = false;
        if (st === 3 && hs < duO && hs <= 64) {                 // …or to one side: a side band
          const east = drO < dlO, iu = this._side(wx, wy, k, true, east ? 1 : -1, 0), il = this._side(wx + (east ? drO : -dlO), wy, k, false, east ? 1 : -1, 0);
          if (this._dropOK(iu, il, terr)) { st = east ? 1 : 2; a = hs; b = Math.min(255, (east ? drO + dlI : dlO + drI) - 1); }
          else sideNo = true;                                    // the nearest drop is to the side, and it is no rock
        }
        /* (v7f) …or no drop in sight at all: the smoothed line ran over a pocket of low ground (a tile of grass between a
           wall and a mountain), or the drop lies past the window (a diagonal edge, a wall's end). The tile decides — before,
           such a pixel was rock seen from above, and it stood as a pale column at a wall's end, a slab over the pocket and a
           loose shard on the top, each cut off on a tile's edge where the next tile's window saw the drop */
        if (st === 3 && duO >= 250 && wx >= 0 && wy >= 0 && own < terr.length) {
          if (pe[own] < k) { kk = lo; c = 0; continue; }          // low ground the line was smoothed over: not this level's
          if (terr[own] !== T.CLIFF && terr[own] !== T.MOUNTAIN) { c = 0; break; }   // the top's own ground (a range keeps its rock: its art leaves its foot bare in places)
          const fy = this._tileFoot(wx, wy, terr, k);             // a wall's own rock: its face, down to the ground below it
          if (fy > wy) {
            const dd = fy - wy, FH = 34 + 32 * this._tallAt(pp, wx, fy - 1);
            if (dd <= FH && dd <= 68) { st = 0; a = dd; b = Math.min(72, Math.min(Math.round(FH), duI + dd - 1)); cc = Math.max(0, Math.min(duI, Math.round(FH) - dd + 1) - 1); }
          }
          /* (v8) …and a wall tile with no face to show — a wall turning on the diagonal is cliff two tiles deep (the
             rule is 8-connected), and the upper tile's drop lies past the face drawn on the tile below it — is the top
             running out to that face's crest: drawn as rock it lay on the top as a pale slab cut on the tile's edges */
          if (st === 3 && TIER.BEDROCK) { c = 0; break; }
        }
        /* (v9) …and a crest only where its drop is one a crest is drawn for (the rock's own rule, _dropOK), and never
           where the nearest drop is a side's that is no rock: every water paints a level below the land, so the low
           ground's own shore is a level line too, and where it ran on from a sea cliff's end the side check refused it
           (an ordinary shore) and it fell through to a crest — a strip of the plateau's rim rock along a grassy shore, the
           "?" in the operator's first screenshot, read as a ramp */
        if (st === 3 && TIER.BEDROCK && duO < 250 && TIER.CREST_DROP) {
          if (sideNo) { c = 0; break; }
          const iu = this._side(wx, wy, k, true, 0, -1), il = this._side(wx, wy - duO, k, false, 0, -1, 3);
          if (!this._dropOK(iu, il, terr)) { c = 0; break; }
        }
        sty[q2] = st; pa[q2] = Math.max(1, Math.min(255, a)); pb[q2] = Math.max(2, b); pc[q2] = cc;
        break;
      }
      cls[q2] = c; kv[q2] = kk;
    }
    // ---- 2. the tile's own pixels painted ----
    const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const here = terr[ti], wetHere = isWet(here), mcv = isMtn(here) ? this._mtnCorners(tx, ty, terr, land) : null;
    /* (v8) LAND AND WATER MEET WHERE THE WATERLINE IS DRAWN, never on a tile's edge: a pixel is water by the water's own
       traced outline (the one the water renderer fills), so a shore tile's shade and tone change at the drawn shore —
       deciding by the tile put a ruled square of land shadow on the water and of water shadow on the grass */
    let WT = null;
    for (let dy = -1; dy <= 1 && !WT; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = tx + dx, yy = ty + dy; if (MapGen.inB(xx, yy) && isWet(terr[yy * W + xx])) { WT = this._wetTile(x0, y0); break; } }
    const wet = q => WT ? WT[q] === 1 : wetHere;
    const put = (q, c) => { const o = q * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255; TM[q] = 0; };
    const ov = (q, r, gg, b, a) => {                // a colour laid over the pixel (alpha a)
      if (!(a > 0.003)) return;
      const o = q * 4, da = D[o + 3] / 255;
      if (!da) { D[o] = r; D[o + 1] = gg; D[o + 2] = b; D[o + 3] = Math.round(a * 255); return; }
      const oa = a + da * (1 - a), w2 = da * (1 - a);
      D[o] = (r * a + D[o] * w2) / oa; D[o + 1] = (gg * a + D[o + 1] * w2) / oa; D[o + 2] = (b * a + D[o + 2] * w2) / oa; D[o + 3] = oa * 255;
    };
    const mul = (q, f) => { const o = q * 4; D[o] = Math.min(255, D[o] * f); D[o + 1] = Math.min(255, D[o + 1] * f); D[o + 2] = Math.min(255, D[o + 2] * f); };
    const patch = (cx, cy) => this._tintPatch(x0 + cx, y0 + cy);
    const tone = (q, a) => { if (wet(q) || !(a > 0)) return; HighlandArt.mantle(D, q * 4, x0 + q % TL, y0 + Math.floor(q / TL), a); TM[q] = 1; };
    const hf = pp.hf;
    const topTone = (q, cx, cy, k) => {
      const pt = patch(cx, cy);
      if (mcv) { const u = (cx + 0.5) / TL, v = (cy + 0.5) / TL, m = (mcv[0] * (1 - u) + mcv[1] * u) * (1 - v) + (mcv[2] * (1 - u) + mcv[3] * u) * v; tone(q, TIER.TINT * m * pt); return; }
      // by a slope (its brow, its toe, its sides) the ground takes the slopes' surface: its height's tone and its light
      if (hf) { const f = this._hfAt(hf, x0 + cx, y0 + cy); if (f) { tone(q, TIER.TINT * Math.max(0, f.h - 1) * pt); this._slopeLight(q, f, ov, x0 + cx, y0 + cy); if (!wet(q)) TM[q] = 1; return; } }
      if (k > 1) tone(q, TIER.TINT * (k - 1) * pt);
    };
    const lit = (q, a) => ov(q, 255, 250, 206, a);           // light laid on the ground (kept under what stands there)
    /* (v9) THE TALUS UNDER A TAPERED WALL: the low ground below the wall's risen foot (its own tone, in the wall's
       shadow as the ground beyond it is), strewn with the stones fallen from the wall — thick and dark at the new foot,
       thinning down to where the old foot stood (dd px below the new foot, of h; dF0 px above the old foot) */
    const talus = (q, cx, cy, wx, wy, k, dd, h, dF0) => {
      const fy = wy + dF0, kl = fy >= 0 && fy < CFG.H * TL ? pe[(fy >> 5) * W + (wx >> 5)] : k - 1;
      topTone(q, cx, cy, Math.min(k - 1, kl));
      const tn = this._tallAt(pp, wx - TIER.SHADOW_X2, wy - TIER.SHADOW_Y2, pp.tallSh);
      const sx = Math.round(TIER.SHADOW_X + (TIER.SHADOW_X2 - TIER.SHADOW_X) * tn), sy = Math.round(TIER.SHADOW_Y + (TIER.SHADOW_Y2 - TIER.SHADOW_Y) * tn);
      if (this._in(wx - sx, wy - sy, k)) {
        const ci = this._side(wx - sx, wy - sy, k, true, 1, 1), ct = ci >= 0 ? terr[ci] : -1;
        if (ct >= 0 && ct !== T.RAMP) { const rf = this._rampFade(wx - sx, wy - sy, terr); if (rf > 0) { ov(q, 16, 20, 34, TIER.SHADOW_A * rf); TM[q] = 0; } }
      }
      const f = 1 - dd / (h + 1);
      if (dd <= 3) { ov(q, 10, 8, 6, TIER.AO * (dd === 0 ? 1 : dd === 1 ? 0.6 : dd === 2 ? 0.32 : 0.16)); TM[q] = 0; }
      const pb = this._pebble(wx, wy * 3 + 11, TIER.TAPER_TALUS * (0.3 + 0.7 * f), 13);
      if (pb >= 0) put(q, this._geoCol(P.rock[pb]));
    };
    this._ovf = ov;
    const tex = (q, along, row, f) => {                        // the drawn rock (or the procedural stone) at a row of it
      const X = this._tex, o4 = q * 4;
      if (X && TIER.ROCK_TEX) { const r = ((row % X.h) + X.h) % X.h, xc = ((along % X.w) + X.w) % X.w, o3 = (r * X.w + xc) * 3; D[o4] = Math.min(255, X.t[o3] * f); D[o4 + 1] = Math.min(255, X.t[o3 + 1] * f); D[o4 + 2] = Math.min(255, X.t[o3 + 2] * f); }
      else { const c = P.rock[this._stone(along, row, 9, 30, 0.5)]; D[o4] = Math.min(255, c[0] * f); D[o4 + 1] = Math.min(255, c[1] * f); D[o4 + 2] = Math.min(255, c[2] * f); }
      D[o4 + 3] = 255; TM[q] = 0;
    };
    for (let cy = 0; cy < TL; cy++) for (let cx = 0; cx < TL; cx++) {
      const wx = x0 + cx, wy = y0 + cy, q = cy * TL + cx, q2 = (cy + 1) * NW2 + cx + 1;
      const bay = BY[((wy & 3) << 2) | (wx & 3)] / 16, c = cls[q2], k = kv[q2];
      /* A SLOPE: the grass going down between its levels */
      if (c === 2) { this._inclPx(q, incs[q2], wx, wy, bay, P, ov, put, tone, TM, mul, tex); continue; }
      /* THE RING'S ROCK */
      if (c === 1) {
        const st = sty[q2];
        if (st === 0) {
          /* A FACE (the camera looks at the wall): as tall as the ring is deep — one tile, or two where the wall
             was deepened (two courses of rock with a ledge between) */
          let dF = pa[q2], fh = pb[q2], dt = pc[q2];
          const hang = this._hang(wx);
          /* (v9) NEAR A SLOPE THE WALL TAPERS: its foot rises toward its lip over TIER.TAPER px and the talus fallen from
             it is heaped below (the low ground under the stones) — a wall never stops in a cut beside a pass */
          if (TIER.TAPER > 0 && rr.length) {
            const tp = taperK(wx, wy, k);
            if (tp < 1) {
              const e = tp * tp * (3 - 2 * tp), fhT = Math.max(3, Math.round(fh * (TIER.TAPER_MIN + (1 - TIER.TAPER_MIN) * e)));
              if (dt >= fhT) { talus(q, cx, cy, wx, wy, k, dt - fhT, Math.max(1, fh - fhT), pa[q2]); continue; }
              dF = Math.max(1, fhT - dt); fh = fhT;
            }
          }
          if (TIER.BEDROCK) {
            // (v8) bedrock: facets fixed in the world, its lip worn back in saddles, scree heaped at its foot
            const r = this._bedrock(q, wx, wy, dt, fh, dF, bay, P, put);
            if (r) { topTone(q, cx, cy, k); if (r === 2) lit(q, TIER.LIP_A); continue; }
            mul(q, TIER.FACE_SHADE * (1 + TIER.FACE_LIGHT * (1 - 2 * dt / fh)));
          } else if (dt < hang) {                                   // the top's grass hangs over the lip
            topTone(q, cx, cy, k);
            if (dt === hang - 1) lit(q, TIER.LIP_A);
            continue;
          } else if (dt === hang) put(q, this._geoCol(P.rock[1]));                       // the shade under the overhang
          else if (dt === hang + 1) put(q, this._geoCol(P.rock[bay < 0.5 ? 9 : 8]));   // the rock's lit lip
          else {
            const X = this._tex, body = Math.max(2, fh - hang - 2), r0 = dt - hang - 2;
            let band = 0, rr = r0, bh = body, ledge = 0;
            if (fh > 44) {
              const mid = Math.round(body * TIER.LEDGE_AT + (this._nz[(47 << 8) | ((wx >> 2) & 255)] - 0.5) * 6);
              if (r0 === mid) ledge = 1; else if (r0 === mid + 1) ledge = 2;
              else if (r0 > mid + 1) { band = 1; rr = r0 - mid - 2; bh = Math.max(2, body - mid - 2); } else bh = Math.max(2, mid);
            }
            if (ledge === 1) {
              if (this._h(wx >> 1, 97) < TIER.LEDGE * 3) put(q, P.grass[2 + ((this._h(wx, 98) * 2) | 0)]);
              else put(q, this._geoCol(P.rock[bay < 0.5 ? 9 : 8]));
            } else if (ledge === 2) put(q, this._geoCol(P.rock[2]));
            else {
              const row = X ? Math.min(X.h - 1, Math.floor(rr * X.h / bh)) : dt;
              if (X && TIER.ROCK_TEX) tex(q, wx + band * 37, row, band ? 0.92 : 1);
              else put(q, P.rock[this._stone(wx + band * 37, dt, dF, fh, bay)]);
              this._faceFx(D, q, wx, dt, fh, P);
            }
            mul(q, TIER.FACE_SHADE * (1 + TIER.FACE_LIGHT * (1 - 2 * dt / fh)));   // in its own shade, lit at its top, darker to its foot
            if (dF <= 2) mul(q, dF === 1 ? 0.55 : 0.76);                         // its foot, wet or in its own shade
          }
          // where the face stops (a slope, a side) it turns its corner: toward the light at its west end, away at its east
          const cl = cls[q2 - 1] === 1 && sty[q2 - 1] === 0, cr = cls[q2 + 1] === 1 && sty[q2 + 1] === 0;
          if (!cl || !cr) mul(q, !cl && !cr ? 0.72 : !cr ? 0.66 : 1.14);
          continue;
        }
        this._tpNow = TIER.TAPER > 0 && rr.length ? taperK(wx, wy, k) : 1;
        if (st === 1 || st === 2) { this._bandPx(q, pa[q2], pb[q2], wx, wy, wy, st === 1 ? -TIER.SIDE_SHADE : TIER.SIDE_LIT, bay, P, put, tex, lit, mul, () => topTone(q, cx, cy, k), true); continue; }
        this._bandPx(q, pa[q2], pb[q2], wx, wy, wx, TIER.NORTH_LIT, bay, P, put, tex, lit, mul, () => topTone(q, cx, cy, k), false);
        continue;
      }
      /* THE TOP OF LEVEL k (or the low ground): its tone, its lit lip over the rock, stones weathered off its edge */
      topTone(q, cx, cy, k);
      if (k > lo) {
        const I = lvI[k], vi = VI(cx, cy), ho = HI(cx, cy);
        if (!TIER.BEDROCK && cls[q2 + NW2] === 1 && sty[q2 + NW2] === 0 && !this._hang(wx)) lit(q, TIER.LIP_A);
        const near = Math.min(I.dDn[vi], I.dUp[vi], I.dRt[ho], I.dLt[ho]);
        if (near > 1 && near <= TIER.RIM_SPAN && !wet(q)) {
          const pb2 = this._pebble(wx + 1, wy + 2, TIER.RIM_STONES * (1 - near / (TIER.RIM_SPAN + 1)), 41);
          if (pb2 >= 0) put(q, this._geoCol(P.rock[pb2]));
        }
      }
      /* WHAT THE LEVELS ABOVE THROW ONTO IT: talus and the contact at a face's foot, the cast shadow (as long as the
         wall is high), the contact at the foot of a band or under a crest */
      let wetShade = false; const wetQ = wet(q);
      for (let k2 = hi; k2 > k; k2--) {
        const L2 = lvO[k2], vi = VI(cx, cy), ho = HI(cx, cy);
        const du = L2.dUp[vi];                                 // px up to the high ground
        if (du <= SCR && !wetQ) {
          const iu = this._side(wx, wy - du, k2, true, 0, 1), il = this._side(wx, wy, k2, false, 0, 1);
          if (this._dropOK(iu, il, terr)) {
            const gul = this._gully(wx) || this._gully(wx - 2) || this._gully(wx + 2), sw2 = TIER.SCREE_W * (gul ? 1.6 : 1);
            if (du <= sw2) {
              const wash = (1 - du / sw2) * this._vn2(wx, wy, 9, 6, 63);
              ov(q, 124, 92, 62, .57 * wash);
              const pbb = this._pebble(wx, wy, TIER.SCREE * (1 - du / (sw2 + 1)) * (gul ? 1.7 : 1.2), 0); if (pbb >= 0) put(q, this._geoCol(P.rock[pbb])); }
            if (du <= 4) { ov(q, 10, 8, 6, TIER.AO * (du === 1 ? 1 : du === 2 ? 0.6 : du === 3 ? 0.32 : 0.16)); TM[q] = 0; }
          }
        }
        /* (v7d) the shadow as long as the wall is high, and where a tall wall turns short its shadow shortens along
           the wall over a tile (the wall's height eased between tile centres, _tallAt) — a step in a shadow on a tile's
           edge read as the grid. Then one test of where the light is blocked. */
        if (wetQ) {
          /* (v8) ON THE WATER the shadow is soft and lies once: the light is read at a few points along its way (so the
             shade fades out over the water instead of stopping on a hard edge), cast only by a cliff or the high ground
             (an ordinary bank throws none), and only by the highest level that throws it (the water is one level, not
             two below a plateau's top) */
          if (!wetShade) {
            const tn = this._tallAt(pp, wx - TIER.SHADOW_X2, wy - TIER.SHADOW_Y2, pp.tallSh);
            const sx = TIER.SHADOW_X + (TIER.SHADOW_X2 - TIER.SHADOW_X) * tn, sy = TIER.SHADOW_Y + (TIER.SHADOW_Y2 - TIER.SHADOW_Y) * tn;
            let cov = 0, ci = -1;
            for (let j = 0; j < 4; j++) {
              const f = 0.42 + 0.27 * j + 0.27 * bay, px_ = Math.round(wx - sx * f), py_ = Math.round(wy - sy * f);
              if (!this._in(px_, py_, k2)) continue;
              const c2 = this._side(px_, py_, k2, true, 1, 1); if (c2 < 0) continue;
              const ct = terr[c2]; if (ct === T.RAMP || isMtn(ct) || (k2 === 1 && ct !== T.CLIFF)) continue;
              cov++; ci = c2;
            }
            if (cov) {
              const rf = this._rampFade(wx - Math.round(sx), wy - Math.round(sy), terr);
              if (rf > 0) { ov(q, 12, 30, 52, TIER.SHADOW_W * (cov / 4) * rf); TM[q] = 0; wetShade = true; }
            }
          }
        } else {
          const tn = this._tallAt(pp, wx - TIER.SHADOW_X2, wy - TIER.SHADOW_Y2, pp.tallSh);
          const sx = Math.round(TIER.SHADOW_X + (TIER.SHADOW_X2 - TIER.SHADOW_X) * tn), sy = Math.round(TIER.SHADOW_Y + (TIER.SHADOW_Y2 - TIER.SHADOW_Y) * tn);
          if (!this._in(wx - sx, wy - sy, k2)) { /* in the light */ } else {
          const ci = this._side(wx - sx, wy - sy, k2, true, 1, 1), ct = ci >= 0 ? terr[ci] : -1;
          if (ct >= 0 && ct !== T.RAMP && !isMtn(here) && !(this._woody(ct) && this._woody(here))) {
            // (a slope casts none, and beside one the wall's shadow thins out over a few px — never a ruled end; (v7e) a
            // mountain's foot carries a wall's shadow on under it, fading out within a tile and a half of the wall: the
            // range's drawn rock is ragged where its tiles are straight, so its own edge throws none)
            const rf = this._rampFade(wx - sx, wy - sy, terr) * (isMtn(ct) ? this._wallFade(wx - sx, wy - sy, terr) : 1);
            if (rf > 0) {
              const edge = !this._in(wx - sx + 2, wy - sy + 2, k2);
              ov(q, 16, 20, 34, (edge ? TIER.SHADOW_A * (bay < 0.5 ? 0.72 : 0.42) : TIER.SHADOW_A) * rf);
              TM[q] = 0;
            }
          }
          }
        }
        const dl2 = L2.dLt[ho], dr2 = L2.dRt[ho], dd2 = L2.dDn[vi];
        // (v8) scree fallen from a side's strip of face lies at its foot, thinning out over a few px (the edge's own
        // rubble — never a clean line drawn along the land)
        if (TIER.BEDROCK && !wetQ && (dl2 <= 6 || dr2 <= 6)) {
          const dS = Math.min(dl2, dr2), iu = dl2 <= dr2 ? this._side(wx - dl2, wy, k2, true, 1, 0) : this._side(wx + dr2, wy, k2, true, -1, 0);
          if (this._dropOK(iu, ti, terr)) { const pbb = this._pebble(wx, wy * 2 + 7, TIER.SCREE * (1 - dS / 7) * 1.1, 5); if (pbb >= 0) put(q, this._geoCol(P.rock[pbb])); }
        }
        if (dl2 <= 2) { const iu = this._side(wx - dl2, wy, k2, true, 1, 0); if (this._dropOK(iu, ti, terr)) { ov(q, 10, 8, 6, dl2 === 1 ? 0.4 : 0.18); TM[q] = 0; } }
        else if (dr2 <= 2) { const iu = this._side(wx + dr2, wy, k2, true, -1, 0); if (this._dropOK(iu, ti, terr)) { ov(q, 10, 8, 6, dr2 === 1 ? 0.3 : 0.12); TM[q] = 0; } }
        if (dd2 <= 2) { const iu = this._side(wx, wy + dd2, k2, true, 0, -1); if (this._dropOK(iu, ti, terr)) { ov(q, 10, 8, 6, dd2 === 1 ? 0.34 : 0.14); TM[q] = 0; } }
      }
    }
    let any = false;
    for (let o = 3; o < D.length; o += 4) if (D[o]) { any = true; break; }
    // over the V4/V5 ground the tone alone goes under what stands on the tile; the rock, the stones and the shade over it
    let U = null;
    if (any && layer) for (let q = 0; q < TL * TL; q++) if (TM[q]) { if (!U) U = new Uint8ClampedArray(D.length); const o = q * 4; U[o] = D[o]; U[o + 1] = D[o + 1]; U[o + 2] = D[o + 2]; U[o + 3] = D[o + 3]; D[o + 3] = 0; }
    let over = false; if (any) for (let o = 3; o < D.length; o += 4) if (D[o]) { over = true; break; }
    const hd = over ? new Uint8ClampedArray(D) : null;
    C.set(ti, { s: sig, v: this._ver, k: dk, d: hd, u: U });
    this._blit(g, x0, y0, U, hd);
  },
  /* A BAND OF ROCK at a drop seen from above (an east or west side, a north crest): d px in from the drop (1 at
     the drop itself), w wide (to the inner line); along runs with the edge. At an east or west drop a narrow strip of
     the face, seen nearly edge-on (TIER.SIDE_FACE: the drawn rock bedded along the edge, in its own light); at a
     north drop the crest's lit lip (it faces the sun). Behind either, to the inner line, the rock seen from above in
     the sun (the drawn rock as it lies, never laid sideways — sideways across a wide ring its pale rows read as
     stripes), the top's grass hanging over its inner edge with a shade under it. */
  /* (v8) THE CLIFF IS BEDROCK, NOT MASONRY (operator, the v8 brief: "Cliff faces should resemble exposed bedrock
     rather than constructed retaining walls … Eliminate repetitive horizontal contour lines and obvious procedural
     patterns"). Rock weathers along its JOINTS: the face is rounded masses of rock between cracks that run down it,
     wandering, forking and dying out — never a grid of blocks (it read as a wall: v7's courses, a column a joint, a
     paving of cells). The joints are the mid-line of a slow noise drawn out down the face (_rockIx), so they are
     continuous curves that meander and merge as real joint sets do; each mass swells between its joints and turns its
     side to the upper-left sun (lit) or away (shade) in pixel art's hard steps; broad buttresses and recesses lie under
     them. A joint is an open crack only where its own mask allows (the rest only a turn of the light). Sedimentary rock
     shows a parting of its beds here and there, tilted and wandering, never a ruled line along the face. The rock is
     the world's, fixed in world pixels, so a face turning its corner into a side runs on in the same rock. A face's
     height wanders: its lip worn back in broad saddles where the top's grass comes down over it (_lipBite), scree
     heaped at its foot under them; lichen on the rock here and there, a tuft on a parting. */
  // a smooth noise of the world (the 256-texel table sampled bilinearly at 1/s of a texel a px: features 16·s px)
  _nzS(x, y, s, salt) {
    const N = this._nz, fx = x / s + ((salt * 37) & 255), fy = y / s + ((salt * 91) & 255), x0 = Math.floor(fx), y0 = Math.floor(fy);
    const ax = fx - x0, ay = fy - y0, a = ((y0 & 255) << 8), b = (((y0 + 1) & 255) << 8), c0 = x0 & 255, c1 = (x0 + 1) & 255;
    return (N[a | c0] * (1 - ax) + N[a | c1] * ax) * (1 - ay) + (N[b | c0] * (1 - ax) + N[b | c1] * ax) * ay;
  },
  // value noise on a lattice cw x ch px, never repeating (hashed lattice, smoothstep between)
  _vn2(x, y, cw, ch, salt) {
    const gx = x / cw, gy = y / ch, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), r0 = y0 * 131 + salt, r1 = r0 + 131;
    const a = this._h(x0, r0), b = this._h(x0 + 1, r0), c = this._h(x0, r1), d = this._h(x0 + 1, r1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  },
  _rk: { crack: 0, part: 0, lich: 0 },
  // the rock's palette step at a pixel of a face or a side: fy is how far down the face it is (0 at the lip)
  _rockIx(wx, wy, fy) {
    const G = this.geo(), rk = this._rk, JW = TIER.JOINT_W, JH = TIER.JOINT_H;
    // the joints meander as they run down (a slow sideways wander)
    const mx = wx + (this._vn2(wx, wy, 44, 36, 901) - 0.5) * TIER.JOINT_WANDER;
    const jm = 2 * this._vn2(mx - 1, wy, JW, JH, 903) - 1, j0 = 2 * this._vn2(mx, wy, JW, JH, 903) - 1, j1 = 2 * this._vn2(mx + 1, wy, JW, JH, 903) - 1;
    // the mass between two joints swells away from them: its side toward the sun lit, the other in shade
    const gH = Math.abs(j1) - Math.abs(jm);
    // broad buttresses and recesses under the joints
    const B = this._vn2(wx, wy, 76, 150, 907), gB = this._vn2(wx + 3, wy, 76, 150, 907) - this._vn2(wx - 3, wy, 76, 150, 907);
    // a finer set of joints between them (shorter, shallower: the rock's grain at the scale of a hand)
    const nx = wx + (this._vn2(wx, wy, 18, 20, 927) - 0.5) * 8;
    const km = 2 * this._vn2(nx - 1, wy, 7, 21, 929) - 1, k0 = 2 * this._vn2(nx, wy, 7, 21, 929) - 1, k1 = 2 * this._vn2(nx + 1, wy, 7, 21, 929) - 1;
    const L = gH * TIER.RELIEF_J + gB * TIER.RELIEF_B + (Math.abs(k1) - Math.abs(km)) * TIER.RELIEF_F;
    let ix = 6 + (L > 0.15 ? 2 : L > 0.045 ? 1 : L < -0.15 ? -2 : L < -0.045 ? -1 : 0) + (B > 0.64 ? 1 : B < 0.34 ? -1 : 0);
    if (fy < 0.2) ix += 1; else if (fy > 0.78) ix -= 1;                    // the top of the face in the light, its foot in shade
    // the joint itself: px to its line; an open crack where its own mask allows, else only its shaded wall
    const dj = Math.abs(j0) / (Math.abs(j1 - jm) * 0.5 + 1e-3);
    rk.crack = 0;
    if (dj < 0.85 && this._vn2(wx, wy, 26, 30, 911) > 1 - TIER.CRACK) { ix = Math.min(ix, dj < 0.45 ? 1 : 2); rk.crack = 1; }
    else if (dj < 1.7 && L < 0) ix -= 1;
    else if (Math.abs(k0) / (Math.abs(k1 - km) * 0.5 + 1e-3) < 0.6 && this._vn2(wx, wy, 12, 16, 933) > 1 - TIER.CRACK * 0.6) ix = Math.min(ix, 3);   // a fine crack
    // the bedding of sedimentary rock: a parting here and there, tilted and wandering, a step darker; a ledge above it
    rk.part = 0;
    const sk = G.strata / 0.18 * TIER.STRATA_K;
    if (sk > 0 && !rk.crack) {
      const by = wy + (this._vn2(wx, 3, 130, 1e6, 913) - 0.5) * 36 + wx * (this._vn2(wx, 5, 260, 1e6, 915) - 0.5) * 0.36;
      const b0 = 2 * this._vn2(wx, by, 110, TIER.BED_H * 2, 917) - 1, b1 = 2 * this._vn2(wx, by + 1, 110, TIER.BED_H * 2, 917) - 1;
      const db = Math.abs(b0) / (Math.abs(b1 - b0) + 1e-3);
      if (db < 0.75 && this._vn2(wx, wy, 34, 46, 919) < 0.38 * sk) { ix -= 1; rk.part = b1 > b0 ? 1 : 2; }
    }
    // the drawn rock's grain, a step either way (its pits, its knobs), set off joint cell by joint cell
    const X = this._tex;
    if (X && TIER.ROCK_TEX) {
      const cell = Math.floor(mx / JW), ox = (this._h(cell, 843) * X.w) | 0, oy = (this._h(cell, 845) * X.h) | 0;
      const rr = ((Math.floor(wy * 0.8) + oy) % X.h + X.h) % X.h, xx = ((wx + ox) % X.w + X.w) % X.w, o3 = (rr * X.w + xx) * 3;
      const Lt = X.t[o3] * 0.3 + X.t[o3 + 1] * 0.59 + X.t[o3 + 2] * 0.11;
      ix += Lt < 52 ? -1 : Lt > 146 ? 1 : 0;
    }
    // Broken strata carry around the corners into the narrow side walls.
    if (!rk.crack) {
      const delta = HighlandArt.bed(wx, wy, G.strata * 4.4);
      ix += delta;
      if (delta === -2) rk.part = 2;
    }
    rk.lich = this._vn2(wx, wy, 20, 16, 921) > 1 - TIER.LICHEN ? 1 : 0;
    return ix;
  },
  // how far a face's lip is worn back at wx (px): broad saddles a few tiles apart, ragged at the px
  _lipBite(wx, fh) {
    const n = this._nzS(wx, 11, 6, 3), b = n > 0.45 ? (n - 0.45) / 0.55 : 0, s = b * b * (3 - 2 * b);
    return Math.round(fh * TIER.LIP_BITE * s + (this._nzS(wx, 23, 1.5, 5) - 0.5) * 3) + (this._h(wx >> 1, 847) < 0.3 ? 1 : 0);
  },
  /* (v8) A PIXEL OF A FACE as bedrock. dt: px below the lip line, fh: the face's height, dF: px above its foot.
     Returns 1 where the top's grass comes down over it (2 on its lit edge), else 0 with the rock put */
  _bedrock(q, wx, wy, dt, fh, dF, bay, P, put) {
    const bite = Math.max(0, this._lipBite(wx, fh)), hang = this._hang(wx) + bite;
    if (dt < hang) return dt === hang - 1 ? 2 : 1;
    if (dt === hang) { put(q, this._geoCol(P.rock[1 + (bay > 0.8 ? 1 : 0)])); return 0; }      // the shade under the lip
    // scree heaped at its foot: deepest under a saddle (what the lip lost lies below it)
    const tn = this._nzS(wx, 31, 2, 9), tal = Math.round(TIER.TALUS * (0.35 * tn * tn + 0.65 * Math.min(1, bite / Math.max(4, fh * 0.2)) * tn) + (this._nzS(wx, 37, 0.5, 13) - 0.5) * 2.5);
    if (dF <= tal && dt > hang + 3) {
      const pb = this._pebble(wx, wy * 2 + 400, 0.9, 61);
      put(q, this._geoCol(P.rock[pb >= 0 ? Math.min(10, pb + 1) : dF >= tal - 1 ? 6 : 3 + ((this._h(wx, wy) * 3) | 0)]));
      return 0;
    }
    const r = dt - hang, fy = r / Math.max(8, fh - hang);
    let ix = this._rockIx(wx, wy, fy);
    if (r <= 3 && this._vn2(wx, wy, 7, 4, 37) > .68 && r < 2 + this._h(wx, 77)*2) {
      put(q, P.grass[r === 1 ? 4 : 1]); return 0;
    }
    // Turf tumbles in short mats over sheltered shelves. Leave lit ledges
    // between sections to separate the walkable top from the vertical face.
    if (r <= 8) {
      const curl = this._vn2(wx+3,wy,12,7,713) * 11 - 4 + this._h(wx,176)*2;
      if (r < curl) {
        const lit = r <= 2 && this._h(wx,95) > .25;
        put(q, P.grass[lit ? 4 : r>curl-1.2 ? 0 : r>3 ? 1 : 2]); return 0;
      }
      if (r < curl + 1) ix -= 3;
    }
    if (r === 1) ix += 3;
    if (r > 3 && r < fh-5 && ix>2) {
      const ledge = this._vn2(wx,wy,19,8,857);
      const shelf = r - (6 + (this._h(wx>>4,138)*9|0) + (this._h(wx>>2,504)*2|0));
      if (ledge>.42 && shelf===0) ix+=3;
      if (ledge>.45 && shelf===1) ix-=2;
    }                                                   // the lip's edge in the sun
    // a dark stain run down from the lip, here and there
    const sc = Math.floor(wx / 9), sh = this._h(sc, 849);
    if (sh < TIER.STREAK && Math.abs(wx - (sc * 9 + 2 + sh * 14)) < 1.2 && r < fh * (0.3 + sh * 1.6)) ix -= 1;
    if (dF <= 3) ix -= 4 - dF;                                              // its foot, in its own shade
    if (bay > 0.94) ix -= 1; else if (bay < 0.04) ix += 1;
    const rk = this._rk;
    // a tuft on a parting's ledge, now and then (never a hedge)
    if (rk.part === 1 && r > 3 && this._vn2(wx, wy, 9, 7, 925) > 1 - TIER.LEDGE && this._h(wx, wy + 851) < 0.6) { put(q, P.grass[2 + ((this._h(wx, 853) * 2) | 0)]); return 0; }
    const c = this._geoCol(P.rock[ix < 0 ? 0 : ix > 11 ? 11 : ix]);
    // lichen on the rock: a little greener there
    if (rk.lich && fy < 0.7) { const g = P.grass[2]; put(q, [c[0] * 0.78 + g[0] * 0.22, c[1] * 0.78 + g[1] * 0.22, c[2] * 0.78 + g[2] * 0.22]); }
    else put(q, c);
    return 0;
  },
  _bandPx(q, d, w, wx, wy, along, light, bay, P, put, tex, lit, mul, top, side) {
    const hb = this._hang(along + 997), inner = w >= 250 ? 999 : w - hb;    // the inner line out of sight: rock all the way
    if (d >= 250) {                                                          // the drop out of sight too
      // (v8) the same bedrock as the faces, its top in the sun (the drawn rock laid flat read as a slab on the grass)
      if (TIER.BEDROCK) { const ix = this._rockIx(wx, wy, 0.1) + 1; put(q, this._geoCol(P.rock[ix < 0 ? 0 : ix > 11 ? 11 : ix])); return; }
      const fl = this._flat(wx, wy); tex(q, fl[0], fl[1], 1 + TIER.CREST_LIT); this._geoTint(this._img.data, q, 1); return;
    }
    if (TIER.EDGE_THIN) return this._edgePx(q, d, wx, wy, along, light, bay, P, put, tex, lit, mul, top, side);
    if (d > inner) { top(); if (d === inner + 1) lit(q, TIER.LIP_A); return; }
    if (d === inner) { put(q, this._geoCol(P.rock[2])); return; }
    if (d === 1) { put(q, this._geoCol(P.rock[bay < 0.5 ? 2 : 1])); return; }
    const SF = Math.max(3, TIER.SIDE_FACE | 0), D = this._img.data;
    if (side && d <= SF + 1 && d < inner - 1) {
      tex(q, along, (SF + 1 - d) + 4, 1 + light);
      this._faceFx(D, q, along, SF + 1 - d, SF + 2, P);
      if (d === 2) mul(q, 0.78);
      return;
    }
    const fl = this._flat(wx, wy);
    if (!side && d <= 3) { tex(q, fl[0], fl[1], 1 + light * (d === 2 ? 1.6 : 1)); this._geoTint(D, q, 1); return; }
    tex(q, fl[0], fl[1], 1 + TIER.CREST_LIT);
    this._geoTint(D, q, d === inner - 1 ? 1.12 : side && d <= SF + 3 ? 0.9 : 1);
  },
  /* AN EDGE THE CAMERA CANNOT LOOK INTO (v7b — operator, on v7's first stills: the rock ring "looks like a stone
     wall", and the first brief: "North-facing drops show as a thin dark lip only"). Seen from the south and above, a
     plateau shows its wall only where it faces the camera; its other edges are the TOP running out to the drop.
     At an east or west drop: the top's grass to within a few px of the drop, then the face seen nearly edge-on — a
     strip of the drawn rock bedded along the edge, its width wandering, lit facing west, in its own shade facing
     east, a dark foot at the drop. At a north drop: the top to the edge, its rim catching the sun (the light is from
     the upper left), a dark crease where the far face falls away, a stone or two broken out of the rim. d px in from
     the drop (1 at the drop itself); along runs with the edge. */
  _edgePx(q, d, wx, wy, along, light, bay, P, put, tex, lit, mul, top, side) {
    const D = this._img.data;
    if (side && TIER.BEDROCK) {
      /* (v8) the side's strip of face is the same bedrock as the faces (the facets are the world's, so a face turning
         its corner into a side runs on in the same rock): its width wanders in broad swells and small bulges, never a
         strip of one width all along the edge (it read as a kerb); its lip crumbles at the px, its foot is the
         crease where it meets the low ground */
      const SF = Math.max(3, TIER.SIDE_FACE | 0);
      // its width: broad swells, a buttress jutting now and then, small bulges at the px
      const bn = this._nzS(along, 47, 1.4, 69), bulge = bn > 0.62 ? (bn - 0.62) / 0.38 * TIER.SIDE_VARY : 0;
      let sw = Math.max(3, Math.round(SF + (this._nzS(along, 41, 2.5, 61) - 0.5) * TIER.SIDE_VARY + bulge + (this._nzS(along, 43, 0.6, 67) - 0.5) * 3));
      // (v9) beside a pass the strip narrows to nothing (the rock tapers into the slope, never a cut)
      const tpS = this._tpNow == null ? 1 : this._tpNow;
      if (tpS < 1) { const e = tpS * tpS * (3 - 2 * tpS); sw = Math.round(sw * e); if (sw < 1) { top(); return; } }
      if (d > sw) { top(); if (d === sw + 1) lit(q, TIER.LIP_A); else if (d === sw + 2) lit(q, TIER.LIP_A * 0.45); return; }
      // the lip crumbles: the top's grass comes over it in tufts
      if (d === sw && this._h(along >> 1, 857) < 0.45 || d === sw - 1 && this._h(along >> 1, 861) < 0.16) { top(); lit(q, TIER.LIP_A); return; }
      // (lit facing west; facing east in the shade a south face stands in, never darker: a near-black strip read as a
      // crack in the ground, not the edge of a step)
      let ix = this._rockIx(wx, wy, 1 - d / (sw + 1)) + (light > 0 ? 1 : 0);
      if (d === sw || d === sw - 1 && light > 0) ix += 1;                     // the lip's edge
      if (d === 1) ix -= 2; else if (d === 2) ix -= 1;                         // the crease at its foot
      put(q, this._geoCol(P.rock[ix < 0 ? 0 : ix > 11 ? 11 : ix]));
      mul(q, 1 + (light > 0 ? light : light * TIER.SIDE_SHADE_K));
      return;
    }
    if (side) {
      const SF = Math.max(3, TIER.SIDE_FACE | 0), sw = SF + Math.round((this._nz[(((along >> 2) & 255) << 8) | 61] - 0.5) * 5);
      if (d > sw) { top(); if (d === sw + 1) lit(q, TIER.LIP_A); else if (d === sw + 2) lit(q, TIER.LIP_A * 0.45); return; }
      if (d === 1) { put(q, this._geoCol(P.rock[1])); return; }                           // its foot, in the crease
      if (d === sw) { put(q, this._geoCol(P.rock[light > 0 ? 9 : 7])); return; }          // its lip: the top's edge in the light
      tex(q, along, (sw + 1 - d) + 4, 1 + light);
      this._faceFx(D, q, along, sw + 1 - d, sw + 2, P);
      if (d === 2) mul(q, 0.7);
      return;
    }
    // a north drop: a crease, the lit rim, a stone or two broken out of it; the top beyond
    if (TIER.BEDROCK && this._ovf && TIER.NORTH_BAND > 0) {
      /* (v9) THE BACK IS A RIM OF ROCK, ALL ALONG IT (the operator: "There should be a visible plateau wall if you can't
         climb … the back where the design isn't uniform and consistent"): a band of the same bedrock as the faces along
         the whole drop, its width wandering a little (never a kerb of one width), its top in the sun (the light is from the
         north-west), a dark crease where it falls away, the top's grass coming over its inner edge in tufts; beside a
         pass it narrows to nothing */
      const tpN = this._tpNow == null ? 1 : this._tpNow;
      let nb = Math.max(3, Math.round(TIER.NORTH_BAND + (this._nzS(along, 37, 2.2, 89) - 0.5) * 2 * TIER.NORTH_VARY + (this._nzS(along, 39, 0.7, 91) - 0.5) * 2));
      if (tpN < 1) { const e = tpN * tpN * (3 - 2 * tpN); nb = Math.round(nb * e); }
      if (d > nb) { top(); if (d === nb + 1) lit(q, TIER.LIP_A * 0.8); else if (d === nb + 2) lit(q, TIER.LIP_A * 0.35); return; }
      if (d === nb && nb > 3 && this._h(along >> 1, 871) < 0.38) { top(); lit(q, TIER.LIP_A); return; }   // a tuft over the lip
      let ix = this._rockIx(wx, wy, 1 - d / (nb + 1)) + 2;
      if (d === 1) ix -= 6; else if (d === 2) ix -= 3; else if (d === nb) ix += 1;
      put(q, this._geoCol(P.rock[ix < 0 ? 0 : ix > 11 ? 11 : ix]));
      return;
    }
    if (TIER.BEDROCK && this._ovf) {
      /* (v8) the brink as the ground's own edge: a shade where the far face falls away, soft and broken (by a tuft, a
         stretch where the grass runs right over), the rim catching the sun, now and then a stone broken out of it —
         never a dark rule drawn round the plateau (it read as a kerb) */
      const ov = this._ovf, ci = Math.floor((along + this._h(along >> 4, 859) * 6) / 14), brk = this._h(ci, 731) < 0.28;
      top();
      if (d === 1) ov(q, 16, 14, 10, brk ? 0.22 : 0.5);
      else if (d === 2) ov(q, 16, 14, 10, brk ? 0.1 : 0.26 + (bay > 0.5 ? 0.08 : 0));
      else if (d <= 4) lit(q, TIER.LIP_A * (d === 3 ? 0.85 : 0.4));
      return;
    }
    if (d === 1) { put(q, this._geoCol(P.rock[1])); return; }
    if (d === 2) { put(q, this._geoCol(P.rock[3])); return; }
    if (d === 3) { put(q, this._geoCol(P.rock[bay < 0.5 ? 9 : 8])); return; }
    if (d <= 6) {
      const rb = this._nz[(((along >> 2) & 255) << 8) | 77];
      if (d <= 3 + Math.round(rb * rb * 4)) { const fl = this._flat(wx, wy); tex(q, fl[0], fl[1], 1 + TIER.NORTH_LIT); this._geoTint(D, q, 1); if (d === 3 + Math.round(rb * rb * 4)) mul(q, 0.8); return; }
    }
    top(); if (d <= 7) lit(q, TIER.LIP_A * (d <= 5 ? 1 : 0.5));
  },
  /* the drawn rock's row for rock seen from above at world row wy: its middle rows mirrored back and forth (the strip
     is a face — its foot rows are dark, and tiled straight down they stood as a dark bar every 38 px) */
  _flat(wx, wy) {
    /* the strip's middle 26 rows tiled down, each band of them set off sideways by its own amount and the seam between
       bands wandering (mirrored, a diagonal band of rock wore a herringbone down its middle) — returns [x, row] */
    const wv = wy + Math.round((this._nz[(((wx >> 3) & 255) << 8) | 113] - 0.5) * 22), b = Math.floor(wv / 26);
    return [wx + 53 + ((this._h(b, 557) * 101) | 0), 6 + (wv - b * 26)];
  },
  // the world's rock tint on a rock pixel already laid (the faces' own: _faceFx), times f
  _geoTint(D, q, f) {
    const o = q * 4, G = this.geo();
    for (let c = 0; c < 3; c++) { const v = D[o + c] * f * G.mul[c] + G.add[c]; D[o + c] = v < 0 ? 0 : v > 255 ? 255 : v; }
  },
  /* A SLOPE'S PIXEL: grass going down between its levels — never a worn stripe of earth (it read as a dirt blob),
     never a cool grey wash (that read as wet ground), never a shade laid beside its shoulders (it stood apart from
     the rock as a stripe). The tone steps from the low ground's to the top's down its fall line; its own light turns
     it from the sun (falling south or east: a deeper, warmer green) or toward it (falling north or west: a lightly
     sunlit one), most down its steep middle; its brow catches a soft rounded light and its toe lies in a shade that
     is gone again at the toe's own end; every light of it fades out into the shoulders at the run's ends, so the
     pass has no hard edge anywhere — the rock either side of it is what draws its outline. A few stones gather
     toward its foot and along its margins. */
  _inclPx(q, inc, wx, wy, bay, P, ov, put, tone, TM, mul, tex) {
    const s = inc.s, d = inc.d, bell = 4 * s * (1 - s), k = inc.k, lat = inc.lat, wR = inc.wR, vert = d <= 2;
    const fall = vert ? wy : wx, across = vert ? wx : wy;
    // (no shade of the shoulders on it: a shoulder's rock is drawn with its own light, and a shade laid beside it
    // stood apart from the rock as a dark stripe on the slope)
    // the slopes' surface (Tiers._field) when there is one: its height's tone, its light, its brow and its toe —
    // continuous across every tile and every shape of pass
    const hf = this._pp && this._pp.hf, fv = hf ? this._hfAt(hf, wx, wy) : null;
    if (fv) { tone(q, TIER.TINT * Math.max(0, fv.h - 1) * this._tintPatch(wx, wy)); TM[q] = 0; this._slopeLight(q, fv, ov, wx, wy, true); }
    else { tone(q, TIER.TINT * Math.max(0, k - 2 + s) * this._tintPatch(wx, wy)); TM[q] = 0; }
    // nothing at the brow (s = 1: the top's own ground, so no line where the slope begins), most down its steep middle,
    // easing out onto the low ground below
    // and every light of it fades out into the shoulders at the run's ends (no hard edge where the margin stops)
    const endF = inc.m > 0 ? Math.max(0, 1 - inc.m / Math.max(1, TIER.RAMP_MARGIN)) : 1;
    /* (build 278: the design port's worn track down the middle of a pass is left off. It was laid from each row's
       own run, so it jumped where two rows of slope met — tests/terraces.mjs aSlopeIsOneSmoothSurface read 47 at the
       tile edges against 17 inside them — and a path up a slope is what the operator ruled out at terraces v3) */
    if (fv) return this._slopeBits(q, inc, wx, wy, bay, P, put, s, lat, wR);
    const mid = bell * (s < 0.5 ? Math.min(1, s / 0.5 + 0.35) : 1) * endF;
    if (d === 1 || d === 3) ov(q, 40, 46, 16, TIER.RAMP_SHADE * mid);
    else ov(q, 255, 250, 222, TIER.RAMP_LIT * mid);
    if (inc.t === 0) {                                    // the brow: a soft rounded light, never a drawn line
      const bw = (this._nz[(((across >> 3) & 255) << 8) | 37] - 0.5) * 0.1, br = 1 - Math.abs(s - 0.84 - bw) / 0.13;
      if (br > 0) ov(q, 255, 250, 222, TIER.RAMP_BROW * br * br * endF);
    }
    // the foot: a shade in the concave toe, gone again at the toe's own end (a shade at the very end drew a line)
    const fs = s < 0.07 ? s / 0.07 : Math.max(0, 1 - (s - 0.07) / 0.17);
    if (fs > 0) ov(q, 26, 36, 10, TIER.RAMP_FOOT * fs * endF);
    /* THE WORN WAY: feet keep to the pass's middle, and down its fall line the grass is worn to the earth — a track
       wandering a little, wider at the steep middle, fading out at the brow and onto the low ground, grass tufts
       standing at its edges and stones in it */
    if (TIER.RAMP_TRACK > 0 && inc.m === 0) {
      const nzA = this._nz[(((fall >> 3) & 255) << 8) | 163], nzB = this._nz[(((fall >> 2) & 255) << 8) | 171];
      const cL = wR * (0.5 + (nzA - 0.5) * 0.34), hw = Math.max(6, wR * (0.16 + 0.08 * bell) + (nzB - 0.5) * 6);
      const fade = Math.min(1, (1 - s) / 0.12) * (inc.t > 0 ? Math.max(0, 1 - inc.t * 1.2) : 1);
      const e = Math.abs(lat - cL) / hw;                             // 0 down its middle, 1 at its edge
      if (e < 1.25 && fade > 0) {
        const edge = e > 0.78, tuft = this._h(wx >> 1, wy >> 1) < 0.28;
        if (e < 1 && !(edge && (bay > fade * (1.25 - e) * 1.6 || tuft))) {
          const n3 = this._nz[(((wy >> 1) & 255) << 8) | ((wx >> 1) & 255)], ci = 2 + ((n3 * 2.4 + (1 - e) * 0.8) | 0);
          const c = P.earth[Math.min(5, ci)];
          ov(q, c[0], c[1], c[2], TIER.RAMP_TRACK * fade * (edge ? 0.7 : 1));
          if (this._h(wx, wy * 3 + 7) < 0.035 * fade) put(q, this._geoCol(P.rock[7 + ((this._h(wx + 1, wy) * 3) | 0)]));   // a stone in the way
        } else if (edge && tuft && fade > 0.3) { const g = P.grass[3 + ((this._h(wx, wy) * 2) | 0)]; ov(q, g[0], g[1], g[2], 0.55 * fade); }
      }
    }
    const SP = Math.max(3, TIER.RAMP_STEP | 0);
    if (inc.t === 0 && TIER.RAMP_TERR > 0 && vert) {
      const wob = Math.round((this._nz[(((across >> 2) & 255) << 8) | ((fall >> 3) & 255)] - 0.5) * 3.2);
      const f2 = fall + wob, ph = ((f2 % SP) + SP) % SP, step = Math.floor(f2 / SP);
      if (this._h(across >> 2, step + 977) > 0.4) {                       // a step broken here and there
        const litPh = d === 1 ? SP - 1 : 1;
        if (ph === 0) ov(q, 34, 30, 24, TIER.RAMP_TERR * (0.55 + 0.45 * bell));
        else if (ph === litPh) ov(q, 255, 246, 206, TIER.RAMP_TERR * 0.5 * (0.55 + 0.45 * bell));
      }
    }
    // stones: crumbled from the shoulders along its margins (thickest by the rock), and gathered toward its foot
    const nearWall = Math.min(inc.wallA ? Math.max(0, lat) : 99, inc.wallB ? Math.max(0, wR - 1 - lat) : 99);
    const sd = TIER.RAMP_GRAVEL * (1 - s) * (inc.t > 0 ? 0.6 : 1) + (nearWall < 12 ? TIER.RAMP_STONES * (1 - nearWall / 12) * (0.5 + 0.5 * (1 - s)) : 0);
    const pb = this._pebble(wx, wy, sd, 23);
    if (pb >= 0) put(q, this._geoCol(P.rock[Math.min(11, pb + 1)]));
  },
  /* (v7e) the top edge (world y) of a mountain standing under a wall's rock in this column — down through the pixel's
     own tile and at most two cliff tiles — or -1. Only a mountain no higher than the wall, and only under a cliff tile */
  _mtnFoot(wx, wy, terr, k) {
    const W = CFG.W, H = CFG.H, x = wx >> 5, e = S.map.elev; let y = wy >> 5, cl = false;
    if (x < 0 || x >= W) return -1;
    for (let n = 0; n < 3 && y < H; n++, y++) {
      if (y < 0) continue;
      const v = terr[y * W + x];
      // (v8: a range on lower ground only — one on the wall's own level stands on the top, and a face carried down to
      // it stood as a block of rock cut square on the tile's edges between the top and the mountain)
      if (v === T.MOUNTAIN) return cl && e[y * W + x] + 1 < k ? y * 32 : -1;
      if (v === T.CLIFF) { cl = true; continue; }
      if (n > 0) return -1;
    }
    return -1;
  },
  /* (v7f) a wall tile's foot by its tiles: down through its own rock (two tiles of it at most) to the first lower ground
     a drop is drawn into — that tile's top edge, or -1 (stays inside the 5x5 a busy tile's picture is keyed on) */
  /* (v8) the water as the water renderer draws it — R.waterBodyPath (the traced outline the V4 core's coast and the
     classic water fill both come from), rasterised one 256 px block at a time and only for the blocks the painter asks
     about, a byte a world pixel; a tile's 32x32 of it handed back (null: no water there). Kept per world and per water */
  _wetTile(x0, y0) {
    const key = typeof R !== 'undefined' && R.waterKey ? R.waterKey() : 0;
    if (this._wetK !== key || this._wetFor !== S.map) { this._wetK = key; this._wetFor = S.map; this._wetB = new Map(); }
    const B = 256, bx = x0 >> 8, by = y0 >> 8, k = bx + ',' + by;
    let blk = this._wetB.get(k);
    if (blk === undefined) {
      blk = null;
      try {
        const path = R.waterBodyPath();
        const c = this._wetC || (this._wetC = document.createElement('canvas')); c.width = B; c.height = B;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, B, B); g.setTransform(1, 0, 0, 1, -bx * B, -by * B); g.fillStyle = '#fff'; g.fill(path);
        const a = g.getImageData(0, 0, B, B).data; let any = false; const m = new Uint8Array(B * B);
        for (let i = 0; i < B * B; i++) if (a[i * 4 + 3] > 127) { m[i] = 1; any = true; }
        blk = any ? m : null;
      } catch (e) { blk = null; }
      this._wetB.set(k, blk);
    }
    if (!blk) return null;
    const out = new Uint8Array(1024), ox = x0 & 255, oy = y0 & 255;
    for (let y = 0; y < 32; y++) out.set(blk.subarray((oy + y) * B + ox, (oy + y) * B + ox + 32), y * 32);
    return out;
  },
  _tileFoot(wx, wy, terr, k) {
    const W = CFG.W, H = CFG.H, x = wx >> 5, pe = this._pe; let y = wy >> 5, last = -1;
    if (x < 0 || x >= W) return -1;
    for (let n = 0; n < 3 && y < H; n++, y++) {
      if (y < 0) continue;
      const i = y * W + x;
      if (terr[i] === T.CLIFF && pe[i] >= k) { last = i; continue; }
      return last >= 0 && pe[i] < k && this._dropOK(last, i, terr) ? y * 32 : -1;
    }
    return -1;
  },
  // (v7e) on a mountain's foot: how near a wall's rock a point stands — 1 within 12 px of a cliff tile, nothing past 44
  _wallFade(px, py, terr) {
    const W = CFG.W, H = CFG.H, tx = px >> 5, ty = py >> 5; let d = 99;
    for (let yy = ty - 2; yy <= ty + 2; yy++) for (let xx = tx - 2; xx <= tx + 2; xx++) {
      if (xx < 0 || yy < 0 || xx >= W || yy >= H || terr[yy * W + xx] !== T.CLIFF) continue;
      const ddx = Math.max(xx * 32 - px, 0, px - (xx * 32 + 31)), ddy = Math.max(yy * 32 - py, 0, py - (yy * 32 + 31));
      d = Math.min(d, Math.hypot(ddx, ddy));
    }
    return d <= 12 ? 1 : d >= 44 ? 0 : 1 - (d - 12) / 32;
  },
  // how far a point stands from a slope's tile, as a share of the few px over which a wall's shadow gives way to it
  _rampFade(px, py, terr) {
    const W = CFG.W, tx = px >> 5, ty = py >> 5; if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= CFG.H - 1) return 1;
    if (terr[ty * W + tx] === T.RAMP) return 0;
    const fx = px - tx * 32, fy = py - ty * 32, R = 12; let d = 99;
    if (terr[ty * W + tx - 1] === T.RAMP) d = Math.min(d, fx); if (terr[ty * W + tx + 1] === T.RAMP) d = Math.min(d, 31 - fx);
    if (terr[(ty - 1) * W + tx] === T.RAMP) d = Math.min(d, fy); if (terr[(ty + 1) * W + tx] === T.RAMP) d = Math.min(d, 31 - fy);
    return d >= R ? 1 : (d + 0.5) / R;
  },
  // the slopes' light at a pixel: turned from the north-west sun a deeper, warmer green, toward it a soft light (as
  // steep as it is), its convex brow catching the light and its concave toe in shade
  _slopeLight(q, f, ov, wx, wy, onPass) {
    /* (v7c) the light in hard steps, an ordered dither at the seam between two (on pixel ground a smooth gradient
       reads as a stain on the grass — "water logged" — where steps read as the slope's planes catching the sun) */
    const bay = this._bay(wx, wy), S = TIER.SLOPE_STEP;
    const qz = a => { if (!(S > 0) || !(a > 0)) return a; const v = a / S, fl = Math.floor(v); return (fl + (v - fl > bay ? 1 : 0)) * S; };
    const rel = f.lt;
    const LC = TIER.RAMP_LIT_C || [255, 250, 222];
    if (rel < -0.002) ov(q, 30, 44, 18, qz(TIER.RAMP_SHADE * Math.min(1.6, -rel / 0.42)));
    else if (rel > 0.002) ov(q, LC[0], LC[1], LC[2], qz(TIER.RAMP_LIT * Math.min(1.6, rel / 0.22)));
    const b = f.cv / Math.max(0.005, TIER.SLOPE_BEND);
    if (b < -0.02) ov(q, LC[0], LC[1], LC[2], qz(TIER.RAMP_BROW * Math.min(1, -b)));
    else if (b > 0.02) ov(q, 26, 36, 10, qz(TIER.RAMP_FOOT * Math.min(1, b)));
    /* TERRACETTES: a grassy hillside's own grain — the little ledges trodden along its contours — each a dark riser
       under a lit lip, wandering and broken, strongest down the steep middle and none on the flat (they follow the
       surface's contours, so they curve with the pass whatever its shape) */
    const n = TIER.TERRACE_N;
    if (onPass && n > 0 && f.g > 0) {
      const steep = Math.max(0, Math.min(1, (f.g * 32 - 0.3) / 0.5));
      if (steep > 0) {
        const nz = this._nz, w1 = nz[(((wy >> 1) & 255) << 8) | ((wx >> 1) & 255)], w2 = nz[((((wy * 3 + 31) >> 3) & 255) << 8) | (((wx * 3 + 77) >> 3) & 255)];
        if (w2 > 0.4) {
          const sv = f.h * n + (w1 - 0.5) * 0.9, fr = sv - Math.floor(sv), Wd = TIER.TERRACE_W;
          if (fr < Wd) ov(q, 30, 36, 12, TIER.TERRACE_A * steep);
          else if (fr < Wd * 2) ov(q, 255, 250, 222, TIER.TERRACE_A * 0.55 * steep);
        }
      }
    }
  },
  // the stones on a slope: crumbled from the rock beside it along its margins, gathered toward its foot
  _slopeBits(q, inc, wx, wy, bay, P, put, s, lat, wR) {
    const nearWall = Math.min(inc.wallA ? Math.max(0, lat) : 99, inc.wallB ? Math.max(0, wR - 1 - lat) : 99);
    const sd = TIER.RAMP_GRAVEL * (1 - s) * (inc.t > 0 ? 0.6 : 1) + (nearWall < 12 ? TIER.RAMP_STONES * (1 - nearWall / 12) * (0.5 + 0.5 * (1 - s)) : 0);
    const pb = this._pebble(wx, wy, sd, 23);
    if (pb >= 0) put(q, this._geoCol(P.rock[Math.min(11, pb + 1)]));
  },
  _blit(g, x0, y0, U, Dd) {
    if (U) { this._img.data.set(U); this._sg.putImageData(this._img, 0, 0); this._fresh(this._sg); g.save(); g.globalCompositeOperation = 'destination-over'; g.drawImage(this._scr, x0, y0); g.restore(); }
    if (Dd) { this._img.data.set(Dd); this._sg.putImageData(this._img, 0, 0); this._fresh(this._sg); g.drawImage(this._scr, x0, y0); }
  },
  /* NO BROW (build 267): nothing of the high ground is drawn over the ground north of it — the crest's rock
     lies inside the cliff ring — so no man is ever cut off and no ground looks like the top that is not.
     The three asks stay for their callers (js/buildings.js, R.draw's unit pass) and answer nothing. */
  brinkOf(i) { return null; },
  browAt(x, y) { return false; },
  unitClip(g, u, x0, x1, top, hold) { return false; },
  /* AT THE FOOT OF THE HIGH GROUND (build 273 — the operator, with a phone shot of a barbarian camp
     standing against a plateau's back edge: "The perspective looks wrong putting this building right next to
     the plateau, almost like the building is partially on the plateau when in reality it should be far below").
     A tile of lower land with higher land beside it (east or west) or south of it (south-west, south,
     south-east): the drop between them faces away from the camera and is drawn as a crease or a strip of the
     side's rock, so a building whose foot stands there reads as standing on the top. Nothing is built there
     (Bld.canPlace, code 'tier'; a wall, a gate and a road are low and follow the land), no camp is seated
     there (MapGen, G.campHomeSpot) and no relic (Relics._score). Higher ground NORTH of a tile is its south
     face, the wall the camera sees: a building stands in front of it, as it should. A mountain is not high
     ground here (its own picture stands in front of what is behind it), nor is water. False on a flat world;
     the generator passes its own arrays (S.map is the last world's then). */
  FOOT: [[-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
  atFoot(x, y, elev, terr, W, H) {
    if (!elev) {
      if (typeof S === 'undefined' || !S || !S.map || !S.map.tiered || !S.map.elev) return false;
      elev = S.map.elev; terr = S.map.terrain; W = CFG.W; H = CFG.H;
    }
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const i = y * W + x, e = elev[i], ti = terr[i];
    if (ti === T.WATER || ti === T.MOAT) return false;
    for (const [dx, dy] of this.FOOT) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx, v = terr[j];
      if (elev[j] > e && v !== T.MOUNTAIN && v !== T.WATER && v !== T.MOAT) return true;
    }
    return false;
  },
  /* THE OPENING VIEW SHOWS THE HIGH GROUND (v7 — operator: "I've tried several games and can't find any
     plateaus"): the near knoll stands just past the seat's clearing, which on a phone held upright is just
     under the top bar or past the screen's side. A world with raised ground near home opens with the camera
     nudged toward it — at most 4 tiles up, 5 down and 3 across, the hall kept whole on the screen with a
     margin and clear of the minimap — on the shift that shows the most of its rock (a face the camera sees
     counting double; nothing under the minimap counts), the smallest of equals. Nothing to show, or a world
     with no terraces: null (the old view, on the hall). z, vw and vh are the zoom and the view in CSS px, top
     and bot what the bars cover, hide the minimap's box in the view's CSS px (or null). */
  openingShift(tc, z, vw, vh, top, bot, hide) {
    if (!tc || !S || !S.map || !S.map.tiered || !S.map.elev || !(z > 0)) return null;
    const W = CFG.W, H = CFG.H, t = S.map.terrain, e = S.map.elev, TL = CFG.TILE;
    const VW = vw / z / TL, VH = vh / z / TL, T0 = top / z / TL, VB = (vh - top - bot) / z / TL;
    if (!(VW > 2) || !(VB > 2)) return null;
    const hx = tc.x + 0.5, hy = tc.y + 0.5, sz = Bld.size(tc), M = 0.75;
    const pts = [];
    for (let y = Math.max(1, Math.floor(hy - VH - 4)); y < Math.min(H - 1, Math.ceil(hy + VH + 4)); y++)
      for (let x = Math.max(1, Math.floor(hx - VW - 3)); x < Math.min(W - 1, Math.ceil(hx + VW + 3)); x++) {
        const i = y * W + x, c = t[i];
        if (c !== T.CLIFF && c !== T.RAMP) continue;
        const s2 = i + W, face = c === T.CLIFF && y + 1 < H && t[s2] !== T.CLIFF && e[s2] < e[i];
        pts.push(x + 0.5, y + 0.5, face ? 2 : 1);
      }
    if (!pts.length) return null;
    let best = null, bs = 0;
    const PX = z * TL, hd = hide && hide.x1 > hide.x0 ? hide : null;
    for (let sy = -4; sy <= 5; sy += 0.5) for (let sx = -3; sx <= 3; sx += 0.5) {
      const cx = hx + sx, cy = hy + sy, x0 = cx - VW / 2, x1 = cx + VW / 2, y0 = cy - VH / 2 + T0, y1 = y0 + VB;
      if (tc.x < x0 + M || tc.x + sz > x1 - M || tc.y < y0 + M || tc.y + sz > y1 - M) continue;
      if (hd) { const ax = (tc.x - x0) * PX, ay = (tc.y - (cy - VH / 2)) * PX, bx = ax + sz * PX, by = ay + sz * PX; if (bx > hd.x0 && ax < hd.x1 && by > hd.y0 && ay < hd.y1) continue; }
      let sc = 0;
      for (let k = 0; k < pts.length; k += 3) {
        const px = pts[k], py = pts[k + 1]; if (!(px > x0 && px < x1 && py > y0 && py < y1)) continue;
        // (what the minimap covers is not seen)
        if (hd) { const qx = (px - x0) * PX, qy = (py - (cy - VH / 2)) * PX; if (qx > hd.x0 && qx < hd.x1 && qy > hd.y0 && qy < hd.y1) continue; }
        sc += pts[k + 2];
      }
      sc -= 0.01 * (Math.abs(sx) + Math.abs(sy));
      if (sc > bs) { bs = sc; best = { dx: sx, dy: sy }; }
    }
    if (!best || bs < 4 || (best.dx === 0 && best.dy === 0)) return null;
    return best;
  },
  /* THE SLOPE UNDER A MAN'S FEET (R.climbPose): on a slope's ground (Tiers._incl — its tile and its toe) the
     way up, in levels a tile (east, south): a slope rises a level over its tile and its toe. null off one. */
  slopeAt(x, y) {
    if (!S || !S.map || !S.map.tiered || !S.map.elev) return null;
    const tx = Math.floor(x), ty = Math.floor(y); if (!MapGen.inB(tx, ty)) return null;
    const pp = this._prep(), list = this._rampsNear(pp, tx, ty); if (!list.length) return null;
    const inc = this._incl(pp, list, Math.floor(x * 32), Math.floor(y * 32), null, null); if (!inc) return null;
    const gr = 32 / (inc.len || 32 + TIER.RAMP_TOE), d = inc.d;
    return { gx: d === 3 ? -gr : d === 4 ? gr : 0, gy: d === 1 ? -gr : d === 2 ? gr : 0, s: inc.s };
  },
  /* THE WAY UP A SLOPE'S TILE for the sim (Units.followPath: slow going up, a little careful coming down):
     1 north, 2 south, 3 west, 4 east, or 0 off a slope — a read of the map alone, never of the picture */
  rampUp(x, y) {
    if (!S || !S.map || !S.map.tiered || !S.map.elev || !MapGen.inB(x, y)) return 0;
    const i = y * CFG.W + x; if (S.map.terrain[i] !== T.RAMP) return 0;
    return this._prep().rdir[i] || 0;
  },
  // the track down a slope is the road painter's (js/roads.js draws it over the cache) when it is on
  _roadTrack() { return !!(TIER.RAMP_ROAD && typeof Roads !== 'undefined' && Roads.on && Roads.on()); },
  // forget everything worked out from the dials (the bench calls it before a re-bake)
  reset() { this._prepFor = null; this._bits = []; this._done = []; this._rows = []; this._tile = new Map(); this._ver = (this._ver || 0) + 1; },
  _bay(wx, wy) { return [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][((wy & 3) << 2) | (wx & 3)] / 16; },
  // the minimap's tint for a tier: lighter the higher
  miniShade(c, k) {
    if (!k) return c;
    const f = 1 + 0.09 * k;
    return '#' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * f)).toString(16).padStart(2, '0')).join('');
  },

  any() { return !!(S && S.map && S.map.elev && S.map.tiered); },
};
window.Tiers = Tiers;
