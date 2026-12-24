"use strict";
/* Clanfire — static game configuration (stat tables). */

const T = {
  GRASS: 0, FOREST: 1, WATER: 2, HILLS: 3, FERTILE: 4, CAMP: 5,
  STUMPS: 6, PEBBLES: 7, BARREN: 8, RUIN: 9,   // depleted / destroyed variants
  MOUNTAIN: 10,                                 // impassable, unbuildable
  TRENCH: 11,                                   // sapper-dug ditch — blocks land, not ranged fire
  MOAT: 12,                                     // a trench that flooded from a water source — blocks land; open water to boats
  MOUND: 13,                                    // sapper-raised earthwork — passable but 4x slower to cross; or reclaimed land where water was
  GOLDORE: 14,                                  // a GOLD SEAM (tests/gold-mine.mjs) — rare, found by exploring, the only
                                                // ground a Gold Mine may be sunk on. Walkable and buildable, but never
                                                // diggable/clearable/mound-able: a seam cannot be paved over or trenched away
                                                // (the three terraform whitelists in map.js exclude it by construction)
  CLIFF: 15,                                    // THE TERRACES (js/tiers.js): the rock face where one tier drops to the
                                                // next — impassable, unbuildable, never terraformed (no whitelist names it)
  RAMP: 16,                                     // …and the worn slope that joins two tiers — walkable, unbuildable,
                                                // a road may be laid on it (Roads.ground), worn paths take it
  // THE LANDFORMS (js/landforms.js): wild ground that gives nothing and is never built on or
  // reshaped. Feet go round a marsh, a bog and a sinkhole, and walk across a limestone pavement
  MARSH: 17, BOG: 18, PAVE: 19, SINK: 20,
};

const CFG = {
  /* THE TERRAIN RENDERER (js/terrain.js, TERRAIN V4 in CLAUDE.md). V4 paints the
     ground and water of a played world in Web Workers; false is the KILL SWITCH
     back to the classic painters, which stay whole as the rollback renderer. A
     device can also take the classic one with ?terrain=classic (?terrain=v4 undoes it).
     V5 (js/terrain-v5.js, TERRAIN V5 in CLAUDE.md) gives V4's ground a REGION — the
     landscape the world's own landform calls for; false here paints plain V4 again,
     and so does ?biome=v4 on one device (?biome=auto undoes it). */
  TERRAIN: { V4: true, V5: true },
  /* THE TERRACES (js/tiers.js, tests/terraces.mjs): a founded world steps in two or three
     flat tiers joined by short cliffs and ramps. ON for the live game since build 277
     (operator: "Turn on terraces in the live game") and for the test page (TEST);
     an automated browser founds flat worlds unless it asks (Tiers.state), so the
     contracts' fixed worlds stay fixed; ?tiers=1 / ?tiers=0 choose for one device
     (remembered in neo-tiers until ?tiers=auto). A world keeps the elevation it was
     founded with (S.map.elev, in every save); turning this off only changes the NEXT
     world. */
  TIERS: { ON: true, TEST: true },
  // THE GROUND UNDER A BUILDING (js/footing.js): a cast shadow under every building, a trodden yard
  // round the workplaces, a hedge round the homes and towers. A picture only; false (or ?footing=0) stands it down.
  FOOTING: { ON: true },
  SAVE_VERSION: 2,     // bump when the save shape changes; loadJSON migrates older saves
  ART_V: 83,           // cache-buster on every art URL (?v=N) — bump when a PNG in
                       // v40: the desktop glen is the supplied painting
                       // (assets/ui/title-bg-wide.png, re-encoded to webp/jpg).
                       // THE GLEN URLS IN index.html CARRY THIS NUMBER BY HAND
                       // (?v=40 on both <picture> blocks): they are markup, not
                       // Assets URLs, so nothing stamps them at runtime — and
                       // re-encoding under an unchanged filename reaches nobody
                       // who has visited before unless the query moves. Change
                       // one and you must change the other; tests/boot.mjs's
                       // theGlenCarriesTheArtVersion measures that they agree.
                       // v16: the gathering stations — lumber/quarry/lodge l1-l3
                       // as unmanned worked-yard scenes (structure at back,
                       // open stain front-center where the workers stand)
                       // v15: the scale pass — cavalry + catapult + ballista
                       // rebuilt at 96px into the 48 box (the midget fix),
                       // and the l2-f mine pick is single-headed again
                       // v14: the stable ships — 72 cavalry strips (rider/
                       // horsearcher/lancer x idle/walk/fight), ramp-snapped
                       // v13: the siege train ships — 56 engine strips (catapult 16,
                       // ballista 16, trebuchet 16, siegetower 8), pennants keyed
                       // v12: the dock line ships — 88 boat strips (fishboat 24,
                       // transport 16, fireship 24, bombard 24); the bump also
                       // skips any CDN-cached 404 from the pre-art boot probes
                       // v11: the mine-pose rebuild (l3-f all five visible dirs +
                       // four other characters' worst rows) re-uploads villager
                       // strips under the same names.
                       // v10: the woodcutting rebuild — gather strips for l1-m/f,
                       // l3-m/f and l2-f re-upload under the same names (the l3-f
                       // "axe" was authored as a mallet, half the cycles froze on
                       // two poses, and tools hung behind backs and legs).
                       // v9: the L1 woman rebuilt (operator: the first read as male)
                       // — her strips re-upload under the same names, and the bump
                       // also flushes any 404 a browser cached for the -f probes in
                       // the sprint window when only the male files existed.
                       // assets/ is RE-UPLOADED under the same name, so the Pages
                       // CDN stops serving the stale copy. New filenames don't need it.
                       // v2: the de-fringed camp-woad/broken/sea PNGs — regenerated
                       // under the same names, so without the bump every cached
                       // client kept the red-halo originals.
                       // v8: camp sidecar JSONs rescaled 3→2 (the 2×2 camps) —
                       // sidecars ride the same ?v, so cached clients kept 3×3.
  TILE: 32,
  SPRITE_LIFT: 4,      // px a unit sprite draws ABOVE its logical position. Render (render.js)
                       // and tap hit-testing (ui.js) BOTH read this — change it here only,
                       // or taps land below what the player sees. See tests/tap-audit.mjs.
  W: 40,               // current map size — set per game from SIZES
  H: 40,
  SIZES: { medium: 38, large: 50, xlarge: 65 },   // ~25% bigger boards (was 30/40/52)
  DAY_MS: 10000,              // one in-game day
  START_RES: { food: 200, wood: 150, stone: 60, gold: 15 },   // baseline (openings roll around it)
  START_VILLAGERS: 3,                                          // baseline (openings roll around it)

  /* VARIABLE OPENINGS — every game rolls the player's start package from
     these bands (see G.rollStart). Core principle: weighted tendencies
     within bounds, never fixed rules. All rolls use the seeded RNG, so a
     seed reproduces its opening exactly. */
  OPENING: {
    villagers: { calm: [3, 5], moderate: [2, 4], hard: [1, 3] },
    res: { food: [90, 330], wood: [60, 260], stone: [15, 110], gold: [0, 45] },
    scarceLean: 90,      // the package leans AGAINST the map: scarce res gets this much back
    dryLean: 45,         // spawned far from water → a little extra food
    extras: [            // low odds each; almost never more than one
      { key: 'defender', p: 0.10 },
      { key: 'scout',    p: 0.08 },
      { key: 'building', p: 0.08 },
      { key: 'cache',    p: 0.10 },
    ],
    minEcon: 480,        // clamp floor: food + wood + .8*stone + .5*gold + 90/villager
  },
  UNIT_VISION: 3,
  BUILD_RANGE: 8,             // new buildings must be this close to an existing one
  GATHER: {                   // villager gather rate per second, by terrain
    [T.FOREST]:  { res: 'wood',  rate: 0.8 },
    [T.HILLS]:   { res: 'stone', rate: 0.6 },
    [T.FERTILE]: { res: 'food',  rate: 1.0 },
  },
  RES_AMOUNT: {               // starting stock per resource tile [min, max]
    [T.FOREST]:  [80, 140],
    [T.HILLS]:   [70, 130],
    [T.FERTILE]: [80, 140],
    [T.WATER]:   [45, 85],    // fish — before the shallow/deep split below
  },
  /* A FISHERY, NOT A MINE (tests/fishery.mjs). Ordinary water yields less
     than the raw stock above — HALF in the SHALLOWS (water touching land)
     and three quarters in DEEP water, so rowing out is worth more than
     paddling at the edge — and a fished-out tile comes back after
     FISH_RETURN_DAYS. Fish are the one resource that renews on a clock
     rather than by terrain regrowth: the water never changes, only its
     stock. THE SHOAL EXCEPTION (operator direction — shore fish ran out
     too fast): the hash-picked line-fishable SHOALS, now one shore tile in
     nine, carry a BERRY PATCH's stock (RES_AMOUNT[T.FERTILE]) instead of
     the lean shallow cut — fewer good spots, each worth settling by. A
     FOOD-SCARCE map withholds the privilege: reachable fishing counts
     toward the intended scarcity (map.js gen pass + G.fishStockAt). */
  FISH_STOCK: { shallow: 0.5, deep: 0.75 },
  FISH_RETURN_DAYS: 120,
  FISH: { res: 'food', rate: 1.2 },   // fishing-boat harvest per second (12/day — a notch under a Lv1 farm's 15)
  SHORE_FISH: { rate: 1.0 },  // villager line-fishing off the shore — same pace as picking berries;
                              // only works on shoals (one shore tile in nine, where fish jump)
  DOCK_MIN_WATER: 6,          // a dock needs a water body at least this big
  /* TRADING POST exchange — ANY resource for any other, and a stingy relief
     valve in every direction. One caravan at a time; `delay` game-days before
     it returns; `input` is the load it hauls, growing with the post's level so
     a bigger post trades better but demands far more per run.

     Three rates, because the three directions are not the same trade:
       `gold` — goods → GOLD, gold minted per unit hauled. Unchanged and
                deliberately awful: gold stays the hardest thing to acquire.
       `swap` — goods → GOODS, units paid per 1 unit received. A convenience,
                never a free conversion: you lose over half at every level.
       `buy`  — GOLD → goods, units received per gold spent.

     `buy` is capped by arithmetic, not taste: the round trip goods→gold→goods
     is worth `gold * buy` per unit, and that MUST stay under `1 / swap` or
     laundering through gold beats swapping directly and the direct trade
     becomes pointless. L1 0.10*2.0 = 0.20 < 0.25; L2 0.14*2.2 = 0.31 < 0.33;
     L3 0.18*2.4 = 0.43 < 0.45. Raise `buy` and you must lower `swap` with it.

     The gold load is `input * gold` — the very gold a full caravan of goods
     would have earned — so selling 360 stone brings 64 gold and spending 64
     gold brings 140 stone back. Legible, symmetrical, and plainly lossy. */
  TRADE: {
    goods: ['food', 'wood', 'stone', 'gold'],   // every resource, on both sides
    levels: [
      // L1: 80 goods → 8 gold | 80 goods → 20 goods | 8 gold → 16 goods
      { input: 80,  delay: 1.5, gold: 0.10, swap: 4.0, buy: 2.0 },
      // L2: 180 → 25 gold | 180 → 60 goods | 25 gold → 55 goods
      { input: 180, delay: 2.0, gold: 0.14, swap: 3.0, buy: 2.2 },
      // L3: 360 → 64 gold | 360 → 163 goods | 65 gold → 156 goods
      { input: 360, delay: 2.5, gold: 0.18, swap: 2.2, buy: 2.4 },
    ],
  },
  DEPLETED: {                 // what a tile becomes once gathered out
    [T.FOREST]:  T.STUMPS,
    [T.HILLS]:   T.PEBBLES,
    [T.FERTILE]: T.BARREN,
  },
  DEMOLISH_REFUND: 0.4,       // fraction of spent resources returned on demolish
  RUIN_DECAY_DAYS: 60,        // base days before felled forest / spent soil regrow — cleared land stays cleared a good while
  RUIN_FADE_DAYS: 20,         // days before a demolished/razed building's rubble greens over (tests/ore-finite.mjs).
                              // Its OWN clock, not the regrowth base: sweeping up a building site is not the same
                              // job as a forest growing back, and the player should not stare at their own rubble
  ASH_DAYS: 5,                // a burned-down building's ash pile blocks building on its footprint this many days (tests/burn-down.mjs)
  RUIN_AT: 0.9,               // fraction of hp that must be GONE before the broken-open sprite shows (Bld.burnPhase,
                              // tests/burn-down.mjs) — the last look before a building falls, so it waits for the
                              // last tenth of the hp bar rather than arriving two thirds of the way through a fight
  /* WHAT GROWS BACK, and into what — the single source of truth for regrowth
     (G.scheduleRevert schedules only these; G.dayTick turns them back).
     LIVING things return: felled forest and spent orchard/berry soil.
     ORE DOES NOT. A quarried seam is gone for good — worked-out rock stays
     PEBBLES forever, so stone is a genuinely finite resource on the map and
     the late game leans on the Trading Post for it. */
  REGROW_TO: {
    [T.STUMPS]:  T.FOREST,    // felled forest grows back
    [T.BARREN]:  T.FERTILE,   // spent orchard/berry soil recovers
  },
  REGROW_MULT: {              // per-terrain regrowth-time multiplier over the base
    [T.STUMPS]:  2,           // felled forest — twice as slow to grow back
    [T.BARREN]:  2,           // spent orchard/berry soil — twice as slow
  },
  REGROW_FRACTION: 0.5,       // regrown resource tiles come back at half a fresh stock — slow but never zero
  TC_POP_CAP: [20, 40, 60],   // hard population ceiling by Town Center level — houses only help up to this

  /* WALL UPGRADES aren't instant — masons take days, and the Town Center is
     tied up managing the works (no training / no other upgrades) until done.
     Days to raise EVERY wall & gate one level, indexed by current wall level
     (L1→L2, then L2→L3 a little longer). */
  WALL_UPGRADE_DAYS: [2, 3.5],

  /* FOOD UPKEEP — every mouth eats, every day (see Units.foodUpkeep +
     G.applyFoodUpkeep). Food was a constant constraint through all of ancient
     history: an army you can't feed melts away. Per-unit food/day by role;
     when the granary runs dry, soldiers desert (villagers never do — the town
     must survive to farm its way back). Tune here. */
  FOOD_UPKEEP: {
    villager: 1.0,   // villagers & sappers — the working mouths
    military: 1.5,   // foot soldiers & archers
    cavalry: 2.0,    // riders eat for horse and man both
    siege: 1.5,      // engine crews
    boat: 0.5,       // a hull's small crew (fishing boat / transport)
    warship: 1.0,    // a fighting ship's crew (fire warship, bombard)
    cargo: 1.5,      // each soldier riding a transport still eats
  },
  FAMINE_DESERT_DAYS: 1.5,    // days of unbroken famine between desertions

  /* ---- Buildings: 8 types x 3 levels. Level index = level-1. ----
     cost: resources to build/upgrade to this level
     time: build/upgrade time in days
     out: passive production per day
     near: adjacency bonus — output x mult if terrain within radius (0 = on tile) */
  BUILDINGS: {
    tc: {
      name: 'Town Center', unique: true, vision: true,
      size: 2,   // the founding hall — see Bld.size / tests/footprint.mjs
      desc: 'Heart of the village. Trains villagers, stores goods.',
      train: { villager: { cost: { food: 50 }, time: 1 } },
      levels: [
        { cost: {},                                 time: 0, hp: 500,  pop: 5,  out: { gold: 4 }, vision: 6 },
        // the hall is the spine of the run, so its storeys are dear — and they
        // are gated on a town that has actually GROWN (Bld.tcSupport)
        { cost: { wood: 300, stone: 225, gold: 45 },  time: 3, hp: 800,  pop: 8,  out: { gold: 8 }, vision: 7 },
        { cost: { wood: 600, stone: 450, gold: 120 }, time: 4, hp: 1200, pop: 12, out: { gold: 12 }, vision: 8,
          bonus: '+10% production to all buildings' },
      ],
    },
    /* ===== A STATION STANDS ON GROUND THAT WAS WORKED (tests/worked-ground.mjs) =====
       `onWorked` is the terrain a station may be raised on — the SPENT ground
       its own resource leaves behind — and `whyGround` is what the player is
       told when they try to put it anywhere else. Together they are the whole
       of the rule: no station may be raised on ordinary grass, so a village
       cannot conjure infinite wood, stone or bread by stamping camps across an
       empty meadow. It has to go out, find the resource, work it out by hand,
       and hold that ground long enough to raise the works on it.

       The Hunter's Lodge is the one that has no terrain of its own — game is
       not a tile, it is a thing that dies somewhere — so it names a MARK
       instead (`onHunted`, S.map.hunted). See Bld.stationGround.

       `whyNone` is what the CARD says when there is no such ground anywhere
       yet (the first minute of every run, UI.enterPlacement): one short line,
       the work first and the rule after it, told as a note — the first tap
       teaches the rule. `whyGround` stays the refusal on a tile. */
    farm: {
      name: 'Farm', desc: 'Steady food while a villager works it. Stands on soil picked bare; half again beside an orchard or berry patch.', needsWorker: true,
      near: { terrain: T.FERTILE, mult: 1.5, radius: 1 },
      onWorked: T.BARREN,
      whyGround: 'Nothing has ever grown here and nothing plans to start. A farm goes on soil already picked bare — an orchard or a berry patch your people have harvested out.',
      whyNone: 'Harvest an orchard or berry patch bare first — a Farm goes on that soil.',
      levels: [
        { cost: { wood: 60, gold: 5 },     time: 1, hp: 100, out: { food: 15 } },
        { cost: { wood: 120, stone: 40, gold: 10 }, time: 2, hp: 140, out: { food: 30 } },
        { cost: { wood: 240, stone: 100, gold: 25 }, time: 2, hp: 180, out: { food: 50 } },
      ],
    },
    lodge: {
      name: "Hunter's Lodge", desc: 'Food per worker (up to 2). Raised where an animal fell; half again near the woods.', needsWorker: true,
      maxWorkers: 2,
      near: { terrain: T.FOREST, mult: 1.5, radius: 2 },
      onHunted: true,
      whyGround: 'No animal has ever died on this spot. A lodge is raised on a killing ground — go and make one, then come back.',
      whyNone: "Hunt an animal first — a Hunter's Lodge is raised where it fell.",
      levels: [    // out is PER WORKER — a lone hand yields less than raw foraging
        { cost: { wood: 50, gold: 5 },    time: 1, hp: 120, out: { food: 4.5 } },
        { cost: { wood: 100, stone: 30, gold: 10 }, time: 2, hp: 160, out: { food: 9 } },
        { cost: { wood: 200, stone: 80, gold: 25 }, time: 2, hp: 200, out: { food: 14 },
          bonus: 'Villagers armed with spears (+4 attack)' },
      ],
    },
    /* Lumber camp and quarry are deliberately cross-costed and available from
       TC 1: the quarry never costs stone and the camp never costs wood, so a
       map starved of one resource always leaves a road back to it. */
    lumber: {
      name: 'Lumber Camp', desc: 'Wood per worker (up to 2). Built on the stumps of a felled stand; half again beside living woods.', needsWorker: true,
      maxWorkers: 2,
      near: { terrain: T.FOREST, mult: 1.5, radius: 2 },
      onWorked: T.STUMPS,
      whyGround: 'There are no trees on this tile. Your woodcutters would be standing in the grass looking at each other — a lumber camp goes on a stand you have already felled.',
      whyNone: 'Fell some trees first — a Lumber Camp is built on the stumps.',
      levels: [    // out is PER WORKER — a lone hand yields less than chopping forest
        { cost: { stone: 25, gold: 5 },   time: 1, hp: 120, out: { wood: 5 } },
        { cost: { stone: 60, gold: 10 },  time: 2, hp: 160, out: { wood: 10 } },
        { cost: { stone: 130, gold: 25 }, time: 2, hp: 200, out: { wood: 16 } },
      ],
    },
    quarry: {
      name: 'Quarry', desc: 'Stone per worker (up to 2). Stands where rock was broken open; half again beside unbroken stone.', needsWorker: true,
      maxWorkers: 2,
      near: { terrain: T.HILLS, mult: 1.5, radius: 2 },
      onWorked: T.PEBBLES,
      whyGround: 'You could dig here until your grandchildren are old and never strike stone. A quarry goes where the rock has already been broken open.',
      whyNone: 'Break some rock by hand first — a Quarry stands where stone was cut.',
      levels: [    // out is PER WORKER — a lone hand yields less than mining hills
        { cost: { wood: 80, gold: 5 },    time: 1, hp: 120, out: { stone: 3.5 } },
        { cost: { wood: 170, gold: 10 },  time: 2, hp: 170, out: { stone: 7 } },
        { cost: { wood: 320, gold: 25 },  time: 2, hp: 220, out: { stone: 12 } },
      ],
    },
    /* BARBARIAN CAMP (tests/raider-camps.mjs) — the one building neither
       tribe raises. The map puts them down in the wild country, they are
       ALWAYS tended by a few barbarians, and they can be pulled down: a camp
       is a place on the board, so a trip out to the far woods is a trip past
       somebody's spears. Owned by 'R', so it is hostile ground to both tribes.
       No cost and no build time — it is placed, never built. */
    raidercamp: {
      name: 'Barbarian Camp', wild: true,
      desc: 'A barbarian war camp. Its band musters here — burn it out and they lose the ground.',
      levels: [{ cost: {}, time: 0, hp: 420, vision: 5 }],
    },
    /* THE GOLD MINE IS NOT BUILT — IT IS CLAIMED (tests/gold-mine.mjs).
       It is the ONE structure with no button in the build menu (`noMenu`):
       you find a gold seam by exploring, walk a villager out to it, and the
       works go up around them for nothing. What you pay for is the SHAFT —
       levels 2 and 3 are the dearest station upgrades in the game, on the
       station rule (Bld.upgradeTime doubles then quadruples a worker plot's
       time), so L2 is six days of work and L3 sixteen.

       And the level belongs to the SEAM, not to a tribe. Clear the hands off
       a mine and put your own on it and you inherit whatever it has been
       raised to — which is why the works cannot be attacked at all
       (Bld.attackable): the only way to take a seam is to take the ground. */
    mine: {
      // freePlace, like the War Camp: a seam is wherever the map put it, and
      // the anchor rule ("build near your town") would forbid every one of
      // them. Being far from home is the whole risk of the richest income
      // there is — the mine anchors nothing further, so it stays a claim
      // rather than a beachhead.
      name: 'Gold Mine', needsWorker: true, maxWorkers: 2, freePlace: true, noMenu: true,
      onTerrain: T.GOLDORE,
      desc: 'A claimed gold seam. Gold per worker (up to 2) — the richest income there is, and the one you have to go out and hold.',
      levels: [    // out is PER WORKER, like every other station
        // the CLAIM is free: walking out there and holding it is the price
        { cost: {},                                     time: 1, hp: 260, out: { gold: 4 } },
        { cost: { wood: 400, stone: 500, gold: 120 },   time: 3, hp: 420, out: { gold: 9 },
          bonus: 'Deeper shaft — a windlass over the adit' },
        { cost: { wood: 800, stone: 1000, gold: 300 },  time: 4, hp: 600, out: { gold: 16 },
          bonus: 'Full headframe and wash-house — the richest seam works' },
      ],
    },
    // THE ROAD BUILDER (js/roads.js): laid with the wall's line drag, raised by a villager
    // in a third of a wall's time, then it is ground — the site leaves the buildings
    road: {
      name: 'Road', desc: 'A road your people walk faster on, and keep to. A building beside one works 10% better. It improves as your Town Center does.',
      freePlace: true,
      levels: [ { cost: { wood: 10, stone: 5 }, time: 0.33, hp: 40 } ],
    },
    house: {
      name: 'House', desc: 'Room for more people. Broadside-on to a farm it makes a homestead: more food and one more villager.',
      levels: [
        { cost: { wood: 30 },             time: 1, hp: 80,  pop: 4 },
        { cost: { wood: 70 },             time: 1, hp: 110, pop: 7 },
        { cost: { wood: 140, stone: 40 }, time: 2, hp: 140, pop: 10 },
      ],
    },
    tower: {
      // fortifications got a real HP curve (siege engines exist now) — and a
      // matching price curve. L1 stays affordable: it's the early-game shield.
      name: 'Watchtower', desc: 'Shoots only with archers on it: post up to two from the Archery Range and they see twice as far and shoot all it sees.', vision: true,
      levels: [
        { cost: { wood: 45, stone: 45 },              time: 2, hp: 420,  atk: 8,  range: 4.5, vision: 6 },
        { cost: { wood: 110, stone: 130, gold: 10 },  time: 2, hp: 950,  atk: 13, range: 5,   vision: 7 },
        { cost: { wood: 220, stone: 260, gold: 25 },  time: 3, hp: 1900, atk: 19, range: 5.5, vision: 8,
          bonus: 'Signal fire: nearby defenders +2 attack' },
      ],
    },
    siege: {
      name: 'Siege Workshop', reqTC: 3,
      size: 2,   // a PRIMARY work — two tiles on a side (tests/footprint.mjs)
      desc: 'Engines of war — catapults that crush stone, and towers that top walls.',
      train: {
        catapult:   { cost: { wood: 180, stone: 50 }, time: 3 },
        ballista:   { cost: { wood: 160, stone: 30, gold: 25 }, time: 2.5, reqLevel: 2 },
        siegetower: { cost: { wood: 220, stone: 40, gold: 40 }, time: 3.5, reqLevel: 3 },
        trebuchet:  { cost: { wood: 280, stone: 140, gold: 70 }, time: 4.5, reqLevel: 3 },
      },
      levels: [
        { cost: { wood: 200, stone: 80, gold: 30 },   time: 3, hp: 380 },
        { cost: { wood: 300, stone: 160, gold: 50 },  time: 3, hp: 520,
          bonus: 'Unlocks Ballista' },
        { cost: { wood: 450, stone: 280, gold: 80 },  time: 4, hp: 700,
          bonus: 'Unlocks Siege Tower' },
      ],
    },
    barracks: {
      name: 'Barracks', desc: 'Trains defenders to protect the village.',
      size: 2,   // a PRIMARY work — two tiles on a side (tests/footprint.mjs)
      /* THE YARD SENDS ITS FIRST SOLDIER (Bld.giftFirst, tests/train-spawn.mjs
         — operator, build 152: "When a level 1 barracks or archery range is
         built, automatically provide the player with 1 unit… This speeds up
         the players ability to defend themselves"): the player's own, when a
         site of it finishes; never an upgrade, an instant gift or the rival's */
      firstUnit: 'defender',
      train: {
        defender: { cost: { food: 40, wood: 30 }, time: 1 },
        axeman:   { cost: { food: 50, wood: 40, gold: 8 }, time: 1.2, reqLevel: 2 },
        elite:    { cost: { food: 90, wood: 30, gold: 35 }, time: 2.4, reqLevel: 3 },
      },
      levels: [
        { cost: { wood: 100, stone: 50, gold: 15 },  time: 2, hp: 300 },
        { cost: { wood: 180, stone: 120, gold: 30 }, time: 2, hp: 420,
          bonus: 'Unlocks Axeman' },
        { cost: { wood: 300, stone: 220, gold: 50 }, time: 3, hp: 560,
          bonus: 'Unlocks Bronze Champion' },
      ],
    },
    stable: {
      name: 'Horse Stable', desc: 'Trains fast riders to run down raiders.', reqTC: 2,
      size: 2,   // a PRIMARY work — two tiles on a side (tests/footprint.mjs)
      train: {
        rider:  { cost: { food: 60, wood: 20 }, time: 1 },
        horsearcher: { cost: { food: 70, wood: 30, gold: 15 }, time: 1.5, reqLevel: 2 },
        lancer: { cost: { food: 100, gold: 25 }, time: 2, reqLevel: 3 },
      },
      levels: [
        { cost: { wood: 120, stone: 30, gold: 20 },  time: 2, hp: 320 },
        { cost: { wood: 200, stone: 100, gold: 35 }, time: 2, hp: 450,
          bonus: 'Unlocks Horse Archer' },
        { cost: { wood: 320, stone: 200, gold: 40 }, time: 3, hp: 600,
          bonus: 'Unlocks Lancer' },
      ],
    },
    range: {
      // NO HALL GATE (operator, build 152: "make an archery range available at
      // level 1 TC… Since towers no longer shoot on their own, you need to be
      // able to generate archers faster") — the player's towers shoot only
      // through the bows posted on them, so the bows come from day one
      name: 'Archery Range', desc: 'Trains archers who fight from a distance — and man your towers.',
      size: 2,   // a PRIMARY work — two tiles on a side (tests/footprint.mjs)
      firstUnit: 'archer',   // the yard's first soldier (see barracks)
      train: {
        archer:   { cost: { food: 40, wood: 40 }, time: 1 },
        longbow:  { cost: { food: 40, wood: 60, gold: 10 }, time: 1.2, reqLevel: 2 },
        marksman: { cost: { food: 70, wood: 45, gold: 30 }, time: 2.2, reqLevel: 3 },
      },
      levels: [
        { cost: { wood: 90, stone: 20, gold: 15 },   time: 2, hp: 280 },
        { cost: { wood: 160, stone: 80, gold: 30 },  time: 2, hp: 400,
          bonus: 'Unlocks Longbowman' },
        { cost: { wood: 280, stone: 160, gold: 40 }, time: 3, hp: 520,
          bonus: 'Unlocks Fire Archer' },
      ],
    },
    // The terraforming corps. Trains Sappers who reshape the map: dig trenches
    // (they flood into moats beside water), build bridges, and breach resource
    // walls. The building's LEVEL gates the tiers — L1 trenches, L2 bridges,
    // L3 clearing (Bld handles the tier gate in the work order).
    sapper: {
      name: "Sappers' Camp", desc: 'Trains sappers who reshape the land — dig trenches & moats, bridge water, breach resource walls.', reqTC: 2,
      size: 2,   // a PRIMARY work — two tiles on a side (tests/footprint.mjs)
      train: {
        sapper: { cost: { food: 30, wood: 40, gold: 10 }, time: 1.4 },
      },
      levels: [
        { cost: { wood: 120, stone: 60, gold: 15 },  time: 2, hp: 300, bonus: 'Sappers dig trenches & moats' },
        { cost: { wood: 200, stone: 130, gold: 30 }, time: 2, hp: 420, bonus: 'Sappers build bridges over water' },
        { cost: { wood: 320, stone: 220, gold: 50 }, time: 3, hp: 560, bonus: 'Sappers clear resource tiles (open ground)' },
      ],
    },
    // FORWARD OPERATING BASE — the only building you can plant away from your
    // settlement. It anchors military construction around it (a mini Town Center for
    // the front line), looses arrows like a Watchtower, and mends troops that stand
    // beside it. No upgrades, and it falls fast — and it shows up on the enemy's map,
    // so a forward camp is a bet, not a free win. Capped so it can't blanket the map.
    warcamp: {
      name: 'War Camp', reqTC: 3, max: 2, freePlace: true, staging: true,
      size: 2,   // a PRIMARY work — two tiles on a side (tests/footprint.mjs)
      desc: 'Forward base — raise it anywhere you have scouted, then build military structures around it. Shoots arrows, heals nearby soldiers. No upgrades; falls easily; the enemy sees it.',
      levels: [
        { cost: { wood: 350, stone: 250, gold: 150 }, time: 3, hp: 300, atk: 8, range: 4.5, vision: 6 },
      ],
    },
    dock: {
      name: 'Dock', desc: 'Built on open water (6+ tiles). Fishing boats harvest fish; rafts carry soldiers, fire warships hold the coast and bombards break it.',
      size: 2,   // a PRIMARY work — two tiles on a side (tests/footprint.mjs)
      reqTC: 2,   // needs Town Center level 2 before it can be placed
      train: {
        fishboat: { cost: { wood: 40, gold: 5 }, time: 1 },
        transport: { cost: { wood: 90, gold: 20 }, time: 1.8 },
        fireship: { cost: { wood: 110, gold: 35 }, time: 2.5, reqLevel: 2 },   // build 167: cheaper, from the level-2 yard
        bombard:  { cost: { wood: 200, stone: 60, gold: 60 }, time: 3.5, reqLevel: 3 },
      },
      levels: [
        { cost: { wood: 60, gold: 5 },              time: 2, hp: 220, vision: 5 },
        { cost: { wood: 100, stone: 40, gold: 15 }, time: 2, hp: 340, vision: 6,
          bonus: 'Unlocks the Fire Warship' },
        { cost: { wood: 160, stone: 90, gold: 30 }, time: 3, hp: 480, vision: 7,
          bonus: 'Unlocks the Bombard Ship' },
      ],
    },
    /* Trading Post — a late-game relief valve: turn a surplus of food/wood/stone
       into a trickle of gold. Deliberately expensive to raise and stingy to run
       (see CFG.TRADE), so gold stays precious. TC-3 gated. */
    trade: {
      name: 'Trading Post', desc: 'Send caravans out to trade any resource for any other. Costly to run — every exchange loses more than half, and gold stays precious.', reqTC: 3,
      size: 2,   // a PRIMARY work — two tiles on a side (tests/footprint.mjs)
      levels: [
        { cost: { wood: 260, stone: 180, gold: 40 },  time: 3, hp: 300, bonus: 'Trade any resource for any other (small loads, poor rates)' },
        { cost: { wood: 420, stone: 320, gold: 80 },  time: 3, hp: 420, bonus: 'Better rates — but each caravan hauls more' },
        { cost: { wood: 640, stone: 500, gold: 140 }, time: 4, hp: 560, bonus: 'Best rates — largest caravan loads' },
      ],
    },
    /* Wall HP is tuned against soldier dps (defender ≈ 8/s vs buildings):
       L1 falls to a couple of soldiers in ~20s, L2 needs a real party working
       at it, L3 is effectively siege-engine territory (10 soldiers ≈ 30s+).
       Costs rose to match the stronger stone. */
    wall: {
      name: 'Wall', desc: 'Blocks all movement — friend and foe. Enemies must break it.',
      levels: [
        { cost: { wood: 20 },             time: 1, hp: 300 },   // stick-and-grass palisade
        { cost: { stone: 70, gold: 8 },   time: 1, hp: 900 },   // stone wall
        { cost: { stone: 150, gold: 15 }, time: 2, hp: 2600 },  // dressed stone
      ],
    },
    gate: {
      name: 'Town Gate', desc: 'Your people pass through; enemies must break it.',
      levels: [
        { cost: { wood: 55, gold: 12 },              time: 1, hp: 350 },
        { cost: { wood: 80, stone: 70, gold: 25 },   time: 1, hp: 800 },
        { cost: { wood: 130, stone: 150, gold: 50 }, time: 2, hp: 2200 },
      ],
    },
    /* THE ANCIENT WONDER (tests/wonder.mjs) — the second way to win, and the
       only one that isn't a war. ONE building key; WHICH monument it is, is
       rolled once per run into S.wonder from CFG.WONDERS, and its name, blurb
       and sprite all follow that roll (G.setWonder). The biggest footprint in
       the game at 3×3, the last entry in the build menu, and priced so only a
       genuinely enormous economy can reach it. Finishing it wins the run. */
    wonder: {
      name: 'Ancient Wonder', unique: true, vision: true, wonder: true,
      size: 3,   // the only 3×3 in the game — the hall is 2×2, everything else 1×1
      desc: 'A monument for the ages. Finishing it wins the game. Builders share the work: the more you send, the sooner it stands.',
      levels: [
        // 45 days is over four times what the level-3 hall takes, and the hp is
        // the largest on the map by a wide margin — a work site still starts at
        // Bld.siteStartHp (40%), so the works CAN be broken and holding them is
        // the whole tension of the peaceful victory
        /* THE PRICE WAS RE-MEASURED (the retention pass): 15,000 of each was
           never raised in any logged Calm game, and a scripted player that
           grows to 18 hands, upgrades its hall and stations and holds the
           ground ends day 370 with 4–9k wood, 1.5–3.9k stone and 0–10k food
           — while the rival finishes its own at ~376. Stone is the finite
           one (quarry 3.5 a hand a day at L1), so it carries the smallest
           bill. The RIVAL's bill is derived from this (CFG.WONDER.aiCostFrac,
           re-set so its absolute cost is unchanged). */
        { cost: { food: 6000, wood: 6000, stone: 4000, gold: 1500 },
          time: 45, hp: 15000, vision: 9 },
      ],
    },
  },

  /* THE TEN WONDERS. One is rolled per run (seeded, so a seed always raises
     the same monument) — every one is a compact silhouette that reads at 3×3
     in this pixel system: no towers, no sprawling walls, no hanging gardens.
     Adding an eleventh is: an entry here plus a drawing in sprites.js keyed
     by the same `key`. */
  WONDERS: [
    { key: 'henge',    name: 'The Stone Circle',
      blurb: 'A ring of trilithons raised to the turning sky.' },
    { key: 'colossus', name: 'The Bronze Colossus',
      blurb: 'A giant of hammered bronze, spear levelled at the horizon.' },
    { key: 'moai',     name: 'The Great Stone Heads',
      blurb: 'Long-faced guardians cut from the quarry, watching the sea.' },
    { key: 'pyramid',  name: 'The Step Pyramid',
      blurb: 'Terrace upon terrace of dressed stone, a stair climbing to the sun.' },
    { key: 'obelisk',  name: 'The Sun Obelisk',
      blurb: 'One needle of granite, gold-capped, laying its shadow across the valley.' },
    { key: 'temple',   name: 'The Temple of Dawn',
      blurb: 'A colonnade beneath a carved pediment, facing the first light.' },
    { key: 'sphinx',   name: 'The Great Sphinx',
      blurb: 'A crowned lion couchant, keeping a riddle nobody has answered.' },
    { key: 'flame',    name: 'The Eternal Flame',
      blurb: 'A fire altar on a stepped platform that has never once gone out.' },
    { key: 'totems',   name: 'The Ancestor Totems',
      blurb: 'Cedar poles carved with every face the clan remembers.' },
    { key: 'sundial',  name: 'The Great Sundial',
      blurb: 'A stone dial ringed with the marks of the year, keeping time for the ages.' },
  ],
  WONDER: {
    aiDay: 350,        // the rival may not LAY a wonder before this day
    marvelMs: 7000,    // how long the finished monument is left on screen before the win screen
    alarmR: 40,        // how far the chief's whole host is called in from when the works are seen
    /* the RIVAL's wonder bill, as a fraction of the player's. Its whole
       economy is an abstraction paid per living hand at a fraction of
       player-scale income, so at the full 15k-per-resource price the chief
       could never lay one outside a test harness — the day-350 gate was a
       door that never opened. The bill is scaled the way its income is;
       the player never sees the rival's stockpile, only the countdown. */
    // 0.12 of the old 15k bill was 1,800 wood; 0.30 of the 6k bill is the
    // same 1,800 — the rival's clock did not move when the player's did
    aiCostFrac: 0.30,
  },

  UNITS: {
    villager: { name: 'Villager',       hp: 40,  atk: 2,  def: 0, speed: 2.2, aggro: 0 },
    sapper:   { name: 'Sapper',         hp: 55,  atk: 3,  def: 1, speed: 2.2, aggro: 0, sapper: true },  // engineer: lightly defended, reshapes terrain — must be protected while it works
    defender: { name: 'Defender',       hp: 60,  atk: 8,  def: 2, speed: 2.4, aggro: 5 },
    // level-2 unlocks: sharper tools with sharper edges — each trades
    // something real for its specialty
    axeman:   { name: 'Axeman',         hp: 55,  atk: 11, def: 0, speed: 2.3, aggro: 5,   bldMult: 1.6 },  // shock troop, chews buildings; no armor
    longbow:  { name: 'Longbowman',     hp: 40,  atk: 6,  def: 0, speed: 2.2, aggro: 6,   rng: 5, cdMult: 1.4 },  // longest human reach; slow, frail
    horsearcher: { name: 'Horse Archer', hp: 55, atk: 6,  def: 0, speed: 3.4, aggro: 5.5, rng: 3 },  // bow at full gallop; light and pricey
    ballista: { name: 'Ballista',       hp: 140, atk: 18, def: 1, speed: 1.0, aggro: 5.5, rng: 5.5, cdMult: 2.0, proj: 'bolt' },  // unit-killer bolt thrower; crawls
    elite:    { name: 'Bronze Champion', hp: 125, atk: 15, def: 4, speed: 2.3, aggro: 5 },  // bronze-age heavy: sword, round shield, cuirass — the premier defender
    rider:    { name: 'Rider',          hp: 70,  atk: 9,  def: 1, speed: 3.4, aggro: 5 },
    lancer:   { name: 'Lancer',         hp: 110, atk: 13, def: 3, speed: 3.2, aggro: 5 },
    archer:   { name: 'Archer',         hp: 45,  atk: 7,  def: 0, speed: 2.3, aggro: 5.5, rng: 3.5 },
    marksman: { name: 'Fire Archer',    hp: 60,  atk: 11, def: 1, speed: 2.3, aggro: 6,   rng: 5, fire: true },  // flaming arrows: longest human reach, fire-tipped shots
    wolf:     { name: 'Wolf',           hp: 24,  atk: 4,  def: 0, speed: 2.4, aggro: 4 },
    boar:     { name: 'Boar',           hp: 48,  atk: 6,  def: 1, speed: 1.8, aggro: 2 },
    bear:     { name: 'Bear',           hp: 110, atk: 13, def: 2, speed: 2.2, aggro: 3.5 },  // very rare forest terror
    raider:   { name: 'Barbarian',       hp: 50,  atk: 7,  def: 1, speed: 2.3, aggro: 2.5 },
    // the big folk (build 156): much harder to kill and a heavier blow, but a
    // slow walk and a slow swing — one of them is worth two or three of the
    // small ones (CFG.BARB_BANDS)
    brute:    { name: 'Barbarian Brute', hp: 140, atk: 15, def: 2, speed: 1.6, aggro: 2.5, cdMult: 1.35 },
    deer:     { name: 'Deer',           hp: 20,  atk: 0,  def: 0, speed: 2.0, aggro: 0 },
    cow:      { name: 'Wild Cow',       hp: 35,  atk: 0,  def: 0, speed: 1.2, aggro: 0 },
    // naval — these move only on water
    fishboat: { name: 'Fishing Boat',   hp: 35,  atk: 0,  def: 0, speed: 2.4, aggro: 0,   naval: true },
    fireship: { name: 'Fire Warship',   hp: 140, atk: 14, def: 2, speed: 2.6, aggro: 5.5, naval: true, rng: 4.5, fire: true },
    /* ONE troop hull, not two. A 3-cap raft and a 5-cap War Transport were the
       same decision twice — you always wanted the bigger one — so they are
       merged: one Transport Raft carrying 5, available from the first dock, at
       a price between the two it replaces. */
    transport: { name: 'Transport Raft', hp: 110, atk: 0, def: 2, speed: 2.3, aggro: 0, naval: true, cap: 5 },
    /* BOMBARD — the siege engine of the water, and the fourth distinct hull.
       Historically this is a BOMB VESSEL (the French galiote à bombes, Renau
       d'Eliçagaray, first thrown against Algiers in 1682, and the English bomb
       ketches after it): a beamy, slow hull built around one heavy piece
       firing on a high arc, framed to absorb its own recoil, and famously
       hopeless in a ship fight. It exists to break a fortified SHORE.

       So the numbers say exactly that, in the vocabulary the land engines
       already use: bldAtk 190 (between catapult's 110 and trebuchet's 200),
       cdMult 4.0 (the trebuchet's own reload), and rng 7.5 — which must stay
       ABOVE the level-3 Watchtower's 5.5, or the whole point of the ship is
       gone. Against UNITS it is nearly harmless (atk 5) and it dies if caught
       (hp 150, def 1, speed 1.6): a Fire Warship eats it. aggro 0 so it never
       chases; it fires when ordered, and on watch inside its own range. */
    bombard:   { name: 'Bombard Ship',  hp: 150, atk: 5,  def: 1, speed: 1.6, aggro: 0, naval: true,
                 rng: 7.5, vision: 9, cdMult: 4.0, bldAtk: 190, proj: 'stone', projFx: 'blast' },
    // siege engines: slow, deliberate, decisive. The catapult lobs boulders
    // (bldAtk vs structures, cdMult stretches its reload); the siege tower
    // carries no weapon — parked on an enemy wall it ferries one nearby
    // soldier per second over the top.
    catapult:   { name: 'Catapult',    hp: 180, atk: 8, def: 1, speed: 1.0, aggro: 0, rng: 5.5, cdMult: 2.5, bldAtk: 110, proj: 'stone' },
    siegetower: { name: 'Siege Tower', hp: 170, atk: 0, def: 0, speed: 1.0, aggro: 0 },
    // trebuchet: the endgame engine — hurls a flaming counterweight ball the
    // FARTHEST (outranges towers), hits HARDEST vs stone, but crawls and reloads
    // slowest; fragile and pricey, so it's a payoff, not an auto-win.
    // vision 9: its spotters see at least as far as it throws (rng 8) — an
    // engine must never shell ground it can't watch (per-unit `vision`
    // overrides CFG.UNIT_VISION in G.updateVisibility / AI.assess).
    // projFx 'firestorm': the flaming ball flies BIGGER than a fire arrow and
    // its landing leaves a real blaze on the ground (R.impact / R.blazes) —
    // the operator's hero treatment for the Siege Workshop. Damage untouched.
    trebuchet:  { name: 'Trebuchet',   hp: 160, atk: 6, def: 1, speed: 0.85, aggro: 0, rng: 8, vision: 9, cdMult: 4.0, bldAtk: 200, proj: 'flame', fire: true, projFx: 'firestorm' },
  },

  /* SAPPER terraforming — deliberate tactical work, protected by an army. Work
     times are seconds per tile: fast enough to reshape a lane in a fight, slow
     enough that it's an investment (and far slower than a resource depletes by
     gathering, ~120s+, yet clearing here is much FASTER than that — it's demolition,
     not harvest). Tune here. */
  TERRAFORM: {
    dig: 5,          // dig a trench tile
    bridge: 6,       // raise a bridge over water
    clear: 4,        // breach a resource tile → open grass (demolition, not gathering)
    clearYield: 0,   // resource returned when clearing (0 = mobility tool, not an economy exploit)
    /* MOUND (Sappers' Camp Lv 3) — raise an earth berm on open ground (passable
       but 4x slower to cross, friend and foe) or RECLAIM land from water. The one
       terraform that costs resources: quarry-heavy + some wood, so paving is a
       real commitment. Reclamation is deliberately slow and hard-capped so short
       land-bridges are fine but nobody fills an ocean (see Terraform.reclaimDepth):
         • only within `reclaimReach` tiles of the ORIGINAL shoreline
         • the far (deep) tile takes `reclaimDeep`, twice the shallow time
       Deep water stays the domain of transports and warships. */
    mound: 6,          // raise a berm on open land (seconds/tile)
    reclaim: 10,       // fill a shallow water tile (1 from shore)
    reclaimDeep: 20,   // fill the deep tile (2 from shore) — twice as slow
    reclaimReach: 2,   // max tiles from natural land you may reclaim (2 = shallow + one deep)
    /* SERVICE FEES (tests/sapper-fees.mjs) — the sappers' guild works for pay,
       billed PER TILE when the work lands (a failed or skipped tile charges
       nothing). The later the tier that unlocks a tool, the dearer it runs:
       T1 dig is cheap fed spadework, T2 bridge buys timber and pilings, the
       T3 tools cost real material. No gold in any fee — gold-poor tribes
       (the rival included) must still be able to field their engineers. */
    digCost: { food: 10 },                // tier 1 — spadework
    bridgeCost: { wood: 30, stone: 10 },  // tier 2 — timber + pilings
    clearCost: { food: 30, wood: 25 },    // tier 3 — demolition crews
    moundCost: { stone: 35, wood: 10 },   // tier 3, per tile — lots of quarry, some wood
    moundCross: 0.25,  // a unit crosses a mound at 1/4 speed (4x longer)
  },
  /* BRIDGES — a sapper raises a level-1 timber crossing; it can then be upgraded
     to L2/L3, each stouter and costing a bit MORE than the matching tower
     upgrade. Attackable — protect your crossings. `time` is the upgrade's
     build time in DAYS: reinforcing a span is real masonry, and like the
     level-1 crossing it needs a SAPPER standing at the works for the whole of
     it (tests/bridge-resource-shore.mjs). The numbers match the Watchtower's
     stone tiers, the closest thing to it in the game.

     THREE BRIDGES, THREE CLEARANCES (tests/bridges.mjs — operator, build 246:
     "Level 1 bridges shouldn't allow boats to pass underneath, too low and
     basic. Boats can pass under level 2 bridges… Level 3 bridges should be
     draw bridges… similar to a level 3 gate"). `sail`: a hull passes under the
     span. L1 is a timber deck on piles at the waterline (no hull passes), L2 a
     stone arch a hull sails through, L3 stone piers carrying a timber
     DRAWBRIDGE (`lift`): hulls pass under it always, and raised it carries
     nobody across — friend or foe, the gate's rule. */
  BRIDGE: {
    levels: [
      { hp: 220, name: 'Timber Bridge' },                                                               // L1 timber on piles
      { hp: 480, time: 2, cost: { wood: 120, stone: 140, gold: 15 }, sail: true, name: 'Stone Arch Bridge' },   // L2 stone arch
      { hp: 900, time: 3, cost: { wood: 240, stone: 300, gold: 35 }, sail: true, lift: true, name: 'Drawbridge' }, // L3 stone piers, timber drawbridge
    ],
  },

  /* GOLD SEAMS (tests/gold-mine.mjs) — how many T.GOLDORE tiles a map carries,
     scaled with its size, and how far they must sit from either town so gold
     is always something you go and FIND rather than something you start on
     top of. `aiDay` is the earliest the rival will march out and sink one. */
  GOLD_SEAMS: { count: 3, perTile: 0.0008, minFromTown: 10, aiDay: 40 },

  /* MORTALITY (tests/mortality.mjs) — every so often, a villager simply dies.
     Life was short and full of surprises, and mechanically it means a station
     you staffed and forgot about occasionally needs a hand put back on it.
     `deathEvery` is the day band between deaths, per difficulty (Calm waits
     longest, Hard shortest); MORTALITY.every is the fallback for a mode that
     names none. Player-side only: the rival hires its workforce back on a
     timer of its own, so mortality there would be invisible bookkeeping that
     only re-tunes its economy.

     AND IT SLEEPS WHILE THE VILLAGE IS ON ITS KNEES (`floor`). Mortality is
     a chore generator — a plot you staffed on day forty wants a hand back —
     and a chore is only interesting for a village that has hands to spare.
     At three villagers or fewer every one of them is load-bearing, so a
     random death there is not a chore, it is a punishment for having just
     been raided (reported exactly that way: survived an attack down to one
     hand, spent several minutes earning a second, and it died of mushrooms
     the moment it drew breath). The clock is RE-ROLLED while it sleeps, not
     merely held, so a village that claws its way back to four gets a whole
     fresh band before anything can happen — an overdue clock firing on the
     new arrival IS the reported bug. The old never-the-last-hand rule is
     derived from this now rather than written twice: the guard is
     `max(1, floor)`, so a floor of 0 still never takes the last villager. */
  //  warnMs — the beat between the NEWS and the fall, so the player has time
  //           to look up and actually see it happen (G.tickMortality → dyingTick)
  MORTALITY: { every: [25, 40], animMs: 1500, warnMs: 1000, floor: 3 },

  /* THE LEVY (tests/levy.mjs) — the whole village called to arms, the
     player's answer to the rival's townsfolk militia and the last-ditch
     button for a town whose army is gone. One tap at the Town Center and
     every villager downs tools and fights with what they are holding; one
     tap and they stand down, with Back to work waiting to send each hand to
     the exact post it left (the muster horn's own memory).
       atk — a hand with an axe fights at this, whoever they were (the lodge
             L3 armed-village bonus still wins where it is higher: the levy
             never LOWERS anyone)
       def — a jerkin is not armor, but a raised tool turns a blow
     The COST is upkeep, not gold: a levied hand eats at the MILITARY rate
     (CFG.FOOD_UPKEEP.military, 1.5× a villager) for as long as the mode
     holds — keeping the levy up drains the stores, which is what makes it a
     stance and not a free upgrade. Auto-engagement is bounded by
     Combat.MILITIA_RANGE of the hall both ways (the hand AND the foe), the
     same perimeter the rival's militia holds — the levy defends the town,
     it does not range. Explicit orders are the player's business. */
  LEVY: { atk: 5, def: 1 },

  /* THE HOMESTEAD (tests/homestead.mjs). A house raised broadside-on to a farm
     — north, south, east or west, never a corner — bonds the two: the field is
     worked by the folk who sleep beside it. The farm gives `food` more, the
     house holds `pop` more. ONE farm to ONE house: no compounding, and the
     earliest-standing pair wins the tie, so a house between two farms bonds
     with the older field. The bond is DERIVED from the board every time it is
     asked (Bld.homesteadMap), so nothing can go stale — what rides in the save
     is only the memory of which bonds have already been celebrated. */
  HOMESTEAD: {
    food: 1.10,       // the bonded farm's output multiplier
    pop: 1,           // …and the extra villager the bonded house holds
    sparkMs: 800,     // the golden burst, in ms (half a second to a second)
  },

  /* THE RIVAL'S INNER MARKET (tests/rival-strength.mjs) — the approved cheat.
     The old economy could starve on one resource while a hoard of another
     rotted (a real day-171 save: 7,000 food and 3,500 gold against 20 wood,
     for 120 straight days) because the only converter — the Trading Post —
     wants a level-3 hall the starving chief can never reach. Rather than
     forcing the AI through that building, it converts INTERNALLY at the
     post's own published rates and a caravan-like delay: goods swap 3:1 (the
     L2 post), gold buys at the post's buy rate, selling FOR gold pays the
     post's deliberately awful gold rate. One exchange in flight at a time,
     lot-sized, so it is a lifeline, not a printing press — stations remain
     the real economy. Invisible to the player by design. */
  AI_CONVERT: {
    lot: 60,          // goods delivered per exchange (the floor)
    lotMax: 240,      // …scaling with the hoard: deep surplus trades in bulk
    delay: 2.5,       // days in transit (the L3 caravan's own clock)
    swap: 3.0,        // goods paid per good received (the L2 post's rate)
    buy: 2.2,         // goods received per gold paid (the L2 post's rate)
    goldRate: 0.14,   // gold received per good paid (deliberately awful)
    keep: 250,        // never pay a resource down past this
    floor: { food: 200, wood: 160, stone: 120, gold: 0 },   // standing needs
  },

  /* A VILLAGER HAS A NAME (build 211, Units.personName, tests/feel.mjs): the
     player's own hands are people — her name heads her panel, and the news
     of a death says who it was. Picked by a hash of the world's seed and the
     villager's id (never an RNG draw, nothing stored), from the clan's own
     corner of the old world: Gaulish, Gaelic, Brittonic, Norse, Greek and
     Latin names, short enough for a phone's panel. Two can share a name, as
     neighbours in a village do. Never the guide's own (Mira). */
  NAMES: {
    m: ['Aedan', 'Alaric', 'Arlo', 'Bran', 'Brennus', 'Cato', 'Corin', 'Dagan', 'Dorran', 'Emrys',
        'Faolan', 'Fintan', 'Galen', 'Garth', 'Hakon', 'Idris', 'Ivo', 'Jory', 'Kael', 'Leof',
        'Lugh', 'Madoc', 'Marek', 'Niall', 'Odo', 'Oren', 'Pell', 'Rowan', 'Sten', 'Taran',
        'Teague', 'Torin', 'Ulf', 'Varro', 'Wynn', 'Ewan', 'Silvan', 'Bodric', 'Cael', 'Dunstan'],
    f: ['Aila', 'Ailsa', 'Brigid', 'Bryn', 'Cerys', 'Cora', 'Dana', 'Deirdre', 'Eira', 'Elva',
        'Fenna', 'Fia', 'Greer', 'Gwen', 'Halla', 'Ione', 'Isolde', 'Junia', 'Keira', 'Lia',
        'Livia', 'Maeve', 'Morwen', 'Nessa', 'Nia', 'Orla', 'Petra', 'Rhea', 'Rhona', 'Sela',
        'Tamsin', 'Tova', 'Una', 'Vesna', 'Wren', 'Ysolt', 'Bree', 'Edda', 'Thea', 'Senna'],
  },

  /* HOW THEY WENT. Keyed by what the villager was DOING — the station it was
     stationed at, the resource it was gathering, whether it was building or
     fishing — so the news reads like a small story rather than a dice roll.
     `general` covers everyone caught idling, walking or sheltering. Adding a
     new station is one more key here, nothing else. */
  DEATHS: {
    /* Every line is a WHOLE SENTENCE that says a villager died — the log
       prints it as-is behind a skull, so it has to stand on its own and read
       plainly at a glance. Keyed by what they were DOING when it happened.
       House style (the bee line is the model): name the villager, make the
       CAUSE concrete enough to picture, land on a word for dying, and put
       the joke in the middle — never in place of the death. */
    general: [
      'A villager lay down under a hawthorn for a short rest and never got up.',
      'A villager died of a fever nobody could name. The moon was blamed.',
      'A villager has died, having eaten the thing the elders warned about.',
      'A villager lost an argument with a goat on a narrow path, and the fall killed them.',
      'A villager drank from the downstream well twice, and died of the second cup.',
      'A villager was struck dead by lightning while insisting it never strikes twice.',
      'A villager tripped over the dog, went into the doorpost, and did not get up.',
      'A villager went to the healer with a small ache, and died of the cure.',
      'A villager went to see what the noise in the woods was, and was never seen alive again.',
      'A villager died of old age, which in these years means thirty-one.',
      'A villager choked to death on a barley loaf at an otherwise excellent feast.',
      'A villager caught a chill admiring the new walls and was dead within the week.',
      'A villager died of a bite from something small, green and entirely unbothered.',
      'A villager sat on a warm rock to rest and died there. The rock outlasted them.',
      'A villager has died, insisting to the last that the mushrooms were the good sort.',
      'A villager bet they could swim the lake there and back, and drowned winning the first half.',
      'A villager lent out the good blanket the night of the cold snap, and never woke up.',
      'A villager died proving to the children that the old rope swing still held. It did not.',
      'A villager died of the hiccups on the third day, envied quietly by everyone in earshot.',
      'A villager tried to move the standing stone alone, out of principle, and died beneath it.',
    ],
    farm: [
      'A villager was trampled to death by the ox they had just called gentle.',
      'A villager bent to pull one last weed from the barley and died where they stooped.',
      'A villager put a scythe through their own boot; the wound went green and killed them.',
      'A villager was stung to death by every bee in the orchard at more or less once.',
      'A villager napped in the tall barley, and died beneath the one ox team that never saw them.',
      'A villager fell into their own grain pit, and was buried by the barley that followed them.',
    ],
    lumber: [
      'A villager shouted TIMBER, then stepped the way the tree also chose, and was killed by it.',
      'A villager leaned against the one tree already cut halfway through, and died beneath it.',
      'A villager chopped drunk, missed the tree, and died of what the axe found instead.',
      'A villager misjudged which way an elm falls, and was crushed learning otherwise.',
      'A villager stacked the logs on the slope to save walking, and was killed by the savings.',
    ],
    quarry: [
      'A villager was crushed by the very block they had just called a good one.',
      'A villager tested a chisel with their thumb, then a boulder with their head, and died.',
      'A villager died learning that a stone bench can also be a stone ceiling.',
      'A villager was on the wrong side of the wedge when the seam let go, and was killed.',
      'A villager tapped the overhang to ask if it was hollow, and died of the answer.',
    ],
    mine: [
      'A villager went back in for one more nugget and was buried by the roof.',
      'A villager died on the ladder, hauling more gold in one load than their heart could lift.',
      'A villager lit a lamp in a shaft that had waited years for exactly that, and died.',
      'A villager was run down and killed by an ore cart with no brake and firm opinions.',
      'A villager followed the seam past the last prop, and the roof came down. They died rich.',
    ],
    lodge: [
      'A villager was killed by a boar they had described as more of a large pig.',
      'A villager was outrun by dinner, then caught by it, and did not survive the meeting.',
      'A villager mistook a bear\'s den for a berry patch and died correcting the error.',
      'A villager was gored to death mid-sentence, explaining that this one looked friendly.',
      'A villager tracked a wounded stag uphill all day, and met what had wounded it. They died.',
    ],
    gatherWood: [
      'A villager was killed by a dead branch nobody had thought to look up at.',
      'A villager chopped through the limb they were standing on, and died of the drop.',
      'A villager was crushed to death under a bundle of firewood twice their own height.',
      'A villager put an axe into a wasps\' nest on the last blow of the day, and died of it.',
      'A villager tugged at a snagged branch until the dead pine came down with it, and was killed.',
    ],
    gatherStone: [
      'A villager levered out the one rock holding up the others, and died beneath them.',
      'A villager was killed by a chip of flint travelling faster than the eye follows.',
      'A villager pried at the pile the crowbar was bought for, and was buried by the answer.',
      'A villager hauled one stone too many up the scree, and came down crushed beneath the lot.',
      'A villager tripped carrying flint home in their hood, and was killed by their own harvest.',
    ],
    gatherFood: [
      'A villager reached deep into the bramble, met something already living there, and died.',
      'A villager was seen off by a territorial swan and never recovered from the encounter.',
      'A villager sampled the berries very thoroughly before bringing any home, and died.',
      'A villager fell out of the apple tree — the good one — and did not get up again.',
      'A villager raced a bear to the last of the blackberries, and very nearly won. They died.',
    ],
    build: [
      'A villager was under the roof beam at the exact moment the rope was not, and died.',
      'A villager fell to their death from a frame everyone had agreed would hold one more man.',
      'A villager died in — and is now part of — the mortar they mixed a little too well.',
      'A villager hit their thumb with the mallet, sat down heavily, and never rose again.',
      'A villager checked whether the post hole was deep enough, headfirst, and died at the bottom.',
    ],
    fish: [
      'A villager hooked something larger than the shore they stood on, and drowned.',
      'A villager leaned out for the float, kept on leaning, and drowned in four feet of water.',
      'A villager slipped in the shallows, was far too proud to shout, and drowned.',
      'A villager was pulled under and drowned by a pike that had clearly held a grudge.',
      'A villager waded out to prove the sandbar was close, and drowned proving otherwise.',
    ],
  },

  /* BARBARIAN CAMPS (tests/raider-camps.mjs). How many the map carries is the
     size factor times the mode's `campMult`; how many barbarians tend each is
     rolled from the mode's `campGuard` band. A tender that falls is replaced
     after `remanDays`, so a camp is only cleared for good by pulling the camp
     itself down. `guardR` is how far from home a tender will stray. */
  /* WHAT EVERY SEAT IS GUARANTEED (tests/worked-ground.mjs). Since a station
     may only stand on ground its own resource was worked out of, a seat with
     no timber in reach can never raise a lumber camp at all. Both tribes get
     at least `min` workable tiles of every gatherable kind within `r`, and at
     least `game` head of game within reach of a lodge's killing ground. THREE
     is the number because three camps still produce meaningfully — a lean
     start should be hard, not dead. */
  /* WILD FOOD IN SMALL PATCHES (MapGen.scatterForage): a new world's berry
     and apple fields broken into patches of 2-6 tiles, the same food in all.
     It came on with the landforms, which take the big fields' room. */
  FORAGE: { PATCHES: true },
  /* THE LANDFORMS (js/landforms.js, tests/landforms.mjs): marshes, bogs, limestone
     pavements and sinkholes. SHARE is how much of a world's land they may take
     together, HALL how far they keep from either hall */
  LANDFORMS: { ON: true, SHARE: 0.04, HALL: 10 },
  // a fifth more mountain than the painters lay (operator: "increase the appearance of mountains by 20%")
  MOUNTAINS: { MORE: 0.2 },
  START_RESOURCE: { min: 3, r: 14, game: 4 },

  RAIDER_CAMPS: { perArea: 2, min: 2, guardR: 5, remanDays: 6, chaseR: 7,
    /* TRIBE TRAITS (tests/tribe-traits.mjs) — the knobs behind each people's
       one signature habit, so tuning never means hunting magic numbers:
       packR/packMult    Wolfskins strike harder with two of the band beside them
       fleshBruteP       Flintfolk bands breed brutes (vs the 0.25 baseline)
       takeCooldown      days between a camp's conversions (Broken / Woadkin)
       takeQuotaCap      how far above its rolled quota a camp can grow by taking
       loneR             "alone" = no friendly military within this of the victim
       sortieDays        Sea Folk days between longboat sorties (± camp jitter)
       sortieMin         land tenders a sortie needs before it sails */
    packR: 3, packMult: 1.5, fleshBruteP: 0.6,
    takeCooldown: 2, takeQuotaCap: 3, loneR: 6,
    sortieDays: 12, sortieMin: 3 },

  /* EVERY BAND IS ITS OWN FIGHT (tests/barb-bands.mjs — operator, build 156:
     "mix up the experiences when fighting the different barbarian tribes…
     different tiers of speed, damage and strength… different odds that each
     is generated… one group is more likely to attack and run, and another is
     more likely to keep throwing people at you"). A war band is BOUGHT from a
     strength budget, so the same strength comes as five skirmishers or two
     brutes:
       TIERS   what each fighter costs and how it differs from the plain raider
               (hp / atk / speed multipliers on the unit; the brute's own figures
               live on CFG.UNITS.brute). The beasts fight beside their people.
       FORMS   the mixes a band can be drawn as: role weights, an optional `lead`
               bought first, a cap on beasts.
       STYLES  how the band fights: harry (hit and run — a hurt fighter breaks
               off and leaves, soft prey first), press (it keeps coming — every
               fall brings a fresh skirmisher up from the muster, `reinf` a band)
               and band (as before).
       PEOPLE  each people's odds of every form and style, its camp's split of
               light / heavy hands, and its beasts.
     The draw is HASHED off the seed (G.barbRand), never G.rand: a band's make-up
     moves no other roll of the run. Heavies and bears wait for `heavyFrom`
     waves, so the opening is never a lone brute at the door. */
  BARB_BANDS: {
    TIERS: {
      // priced by the square law a melee is fought by (strength ∝ hp × blow
      // rate, numbers count squared), so a budget of 6 buys five light, four
      // mid or two heavy at about the same fighting worth. `box` is the
      // size it is DRAWN at (R.unitBox): a raider's strips stand as tall in
      // their 64px frame as a brute's do in his 80, so drawn at the cast's 32
      // he was the brute's height — the light man is the smallest, the
      // brute (Assets.UNIT_BOX's 40) a head over the plain raider
      light: { kind: 'raider', cost: 1.2, hp: 0.7, atk: 0.8, speed: 1.15, box: 26 },
      mid:   { kind: 'raider', cost: 1.5 },
      heavy: { kind: 'brute',  cost: 3 },
      wolf:  { kind: 'wolf',   cost: 1.2, hp: 1.5, atk: 1.5, beast: true },
      bear:  { kind: 'bear',   cost: 3,   beast: true },
    },
    FORMS: {
      swarm:  { mix: { light: 6, mid: 1 } },                         // many and quick
      line:   { mix: { mid: 5, light: 1, heavy: 1 } },               // the plain war band
      shield: { lead: 'heavy', mix: { light: 2, mid: 2 } },          // one big one, small ones round him
      wall:   { mix: { heavy: 4, mid: 1 } },                         // few and huge
      pack:   { lead: 'wolf', mix: { light: 2, mid: 1, wolf: 3 }, beasts: 3 },   // Wolfskins and their wolves
      beasts: { lead: 'bear', mix: { mid: 2, light: 1, heavy: 1 }, beasts: 1 },  // Flintfolk and their bear
    },
    PEOPLE: {
      wolf:   { forms: { pack: 4, swarm: 2, line: 1, shield: 1 }, styles: { harry: 3, band: 1 },
                light: 0.6, heavy: 0.15, beast: 'wolf', campBeasts: [1, 2, 2] },
      flint:  { forms: { wall: 3, beasts: 3, shield: 2, line: 1 }, styles: { press: 2, band: 2 },
                light: 0.3, heavy: 0.6, beast: 'bear', campBeasts: [1, 1, 1] },
      broken: { forms: { line: 3, shield: 2, wall: 1, swarm: 1 }, styles: { press: 3, band: 1 },
                light: 0.3, heavy: 0.25 },
      woad:   { forms: { swarm: 4, line: 1, shield: 1 }, styles: { harry: 3, band: 1 },
                light: 0.7, heavy: 0.15 },
      sea:    { forms: { shield: 3, line: 2, wall: 1 }, styles: { band: 2, press: 1, harry: 1 },
                light: 0.4, heavy: 0.3 },
    },
    budgetPer: 1.5,     // the old band's n raiders, in mid-tier money
    heavyFrom: 3,       // the wave from which heavies and bears may be bought
    harryAt: 0.45,      // a harrier breaks off below this share of its health
    reinf: [1, 2, 3],   // press: fresh skirmishers a band can call up (calm, moderate, hard)
  },

  /* THE FIVE PEOPLES OF THE WILD COUNTRY (tests/raider-camps.mjs). The wild
     country is not one undifferentiated mass of "barbarians": five distinct
     peoples walk it, each with its own look, its own camp and its own name in
     the log. A camp is DEALT one when the map is made and keeps it for its
     whole life, so the band you meet at the northern fire is the same people
     every time you go back — and burning that camp out takes those people off
     the board. Every entry needs matching art in sprites.js (TRIBE_ART):
     miss one and the unit falls back to the wolfskins. */
  /* Each people also has a HOME GROUND (`haunt` — where its camp seeks to
     stand, G.plantTribalCamps) and one signature HABIT (`trait` — the line
     the camp's panel shows; the mechanics live in tests/tribe-traits.mjs's
     subjects: Units.effAtk, G.manRaiderCamp, G.campTakes, G.seaSortie). */
  TRIBES: [
    { key: 'wolf',   name: 'Wolfskins',    note: 'Pelt-hooded raiders who take the wolf as a war-mask',
      trait: 'Pack tactics — they strike half again as hard side by side, run with wolves, and strike and run.' },
    { key: 'flint',  name: 'Flintfolk',    note: 'Old blood of the stone country, antler-crowned',
      trait: 'Stone-country blood — their bands breed brutes, bring a bear, and keep coming.' },
    { key: 'broken', name: 'the Broken',   note: 'What is left of a third village, still in its ragged mail',
      trait: 'The deserter’s toll — a soldier left standing alone may lay down your banner. They keep coming.' },
    { key: 'woad',   name: 'Woadkin',      note: 'Painted fighters with hair limed white',
      trait: 'The painting — a villager caught alone is taken to their fire. They strike and run.' },
    { key: 'sea',    name: 'the Sea Folk', note: 'Plumed crews off the water, come to take what floats',
      trait: 'Longboat sorties — their war parties come by water.' },
  ],

  MEAT_DROP: 25,               // fallback: food when a wild animal has no MEAT entry
  // the bigger the beast, the deeper the larder — a cow outfeeds a deer, a
  // bear feeds the village, and a wolf is lean eating for the trouble it is.
  // Raised ~3.5x (deer 8→30, cow 15→50, the rest scaled to keep the order):
  // at the old cuts a hunt barely beat a day of foraging, so nobody hunted
  // and the killing grounds a Hunter's Lodge needs were never made.
  MEAT: { deer: 30, wolf: 20, boar: 40, cow: 50, bear: 100 },
  // a kill leaves its mark on the ground (tests/wild-life.mjs): a carcass
  // with meat still on it for `meat` days, then a bleached skeleton until
  // `bone` — the standing visual cue for where a Hunter's Lodge may rise,
  // so the player never has to carry the killing grounds in their head
  // …and it goes in THREE looks (W12, R.carcassStage): fresh, then PICKED
  // (torn open, ribs showing) from `picked` days or once the wolves have
  // eaten half of it, then bones from `meat` days or once they have
  // stripped it clean (c.eaten 1, in the save on the corpse itself)
  CORPSE_DAYS: { picked: 4, meat: 10, bone: 50 },
  /* WOLVES FEED ON THE KILL (W12): an idle wolf that comes within `r` of a
     carcass with meat on it — any beast but another wolf — walks to a
     place at it (`crowd` at a time, set round it `slotR` out) and eats for
     `eatS` seconds, taking `bite` of the carcass each meal, then wanders
     off sated for `rest`. Idle only: a hunt or a fight always comes first. */
  FEED: { r: 7, crowd: 3, eatS: 10, bite: 0.34, rest: 45, slotR: 0.85, northY: 0.3 },
  PASSIVE_MAX: 10,             // grazing animals kept on the map — two herds' worth
                               // (Units.spawnHerd puts them down 3–5 at a time)
  // full-heal cost scales with missing hp. sapper: 30 matches its food line
  // item at training (cost: { food: 30, wood: 40, gold: 10 }) — the same
  // convention as villager/defender/archer, whose heal price is exactly their
  // training food cost. It's fragile and unarmed (hp 55, atk 3) and expensive
  // to lose mid-dig, so it's worth mending like any other unit — it already
  // stood in the same TC healing ground (Bld.healZoneFor treats every
  // non-naval unit alike); this missing price tag alone gated the heal UI off.
  HEAL_FOOD: { villager: 50, defender: 40, elite: 110,
               rider: 60, lancer: 100, archer: 40, marksman: 70,
               fishboat: 30, fireship: 110, bombard: 120,
               transport: 70,
               catapult: 90, siegetower: 80,
               axeman: 45, longbow: 45, horsearcher: 65, ballista: 85,
               sapper: 30,
               // the trebuchet had no price, so it could never be mended — and
               // a Veterans card turns every Catapult into one (js/deckfx-army.js).
               // No engine's price is its training food (they cost none); they
               // sit at 80-90, and the workshop's top tier takes a round 100, as
               // the champions of the other halls sit at the top of theirs
               trebuchet: 100 },

  // units may only be healed on home ground — no patching up in an enemy camp.
  // Land units heal in the town-center grounds; ships heal by a dock. The
  // boundary grows 15% per building level (L2 ×1.15, L3 ×1.15²).
  HEAL_RADIUS: 5,          // tiles from the TC centre at level 1
  HEAL_DOCK_TOUCH: 2,      // ships repair at ANY owned dock, but must be touching it or ≤1 tile off (from the dock's edge)
  HEAL_RADIUS_STEP: 0.15,
  /* VETERANS OF THE FIELD (Units.makeVeteran, tests/veterans.mjs): a soldier
     of the player's hurt in a fight and healed at the hall or a war camp comes
     back a veteran of his rank — this much more health and attack (an engine's
     stone too). Small on purpose: it must sit UNDER the next rank wherever the
     next rank is stronger (a Veteran Defender strikes 9 to the Axeman's 11),
     and stay well under the Veterans card's ×1.25 (js/deckfx-army.js). */
  VETERAN: { hp: 0.15, atk: 0.15 },
  // PER-UNIT HEAL LIMIT — closes the "stand in the TC ring and spam Heal
  // through a live fight" exploit: a unit takes free hits forever if you can
  // just top it off between blows. At most HEAL_LIMIT_N heals per unit in any
  // HEAL_LIMIT_MS real-time window (UI.healLog — wall-clock, not game days:
  // the exploit is spam-clicking in real time during a live fight).
  HEAL_LIMIT_N: 3,
  HEAL_LIMIT_MS: 60000,

  // "group nearby / group fleet" and double-tap-select-same-type both gather units
  // within this radius (tiles) of the tapped one — one grouping sphere for both
  GROUP_R: 6,

  // WAR CAMP: soldiers standing within this many tiles of a forward camp's EDGE are
  // mended (a field hospital: Bld.healZoneFor adds the footprint's reach) — 2, so
  // every tile TOUCHING the camp counts, a man two to a tile off its middle and the
  // corner tiles included (at 1.5 a 2×2 camp's corners fell outside: a soldier
  // standing beside the camp read "near Town Center", build 196), and the only
  // structures you may raise at a forward camp are
  // these military/support ones — no relocating your economy to the front line.
  // The Dock counts as military here: a beachhead needs its warships and
  // transports staged at the front, not a long sail from home.
  WARCAMP_HEAL: 2,
  STAGING_BUILD: ['barracks', 'stable', 'range', 'siege', 'sapper', 'tower', 'wall', 'gate', 'warcamp', 'dock'],

  // barbarian pressure: a spice, not a kingmaker — bands come less often and
  // smaller than they used to, tipping fights without deciding them
  WAVES: { minGap: 14, maxGap: 20, scaleHp: 0.07, scaleAtk: 0.05 },
  ANIMALS: { graceDays: 8, minDistTC: 12, leash: 7 },
  /* THE HOME GROUND IS THIN ON GAME (operator, 2026-11-02: "the animal population
     should be about 30% of what it is today… in the starting areas… the
     undiscovered areas the same"). Within `r` tiles of either tribe's hall a wild
     beast is put down only at `keep` of today's rate (a spawn spot there is kept
     for 3 tiles in 10, by a hash of the tile — no RNG draw), and the band each
     seat is dealt at the start is `keep` of START_RESOURCE.game (never under 1,
     so a lodge's killing ground is still one hunt away). The wild country beyond
     is untouched. Food is meant to press early. */
  WILD_HOME: { r: 16, keep: 0.3 },

  /* Difficulty modes. gather/output scale player income; wave* shape barbarian
     pressure; barbMult scales barbarian hp/atk (1.2 on Hard ≈ rival defenders);
     animal* cap wildlife; aiRaidDay is the rival's earliest attack. */
  /* Arcade scoring (see js/score.js — THE RULE: every new feature feeds a
     line here). Tuned so an average Moderate victory lands 5,000–10,000;
     Calm halves it, Hard nearly doubles it. */
  SCORE: {
    victory: 1500,
    speedBase: 2400, speedPerDay: 14,      // long games bleed the speed bonus dry
    perKill: 9, perRazed: 40,
    perBuilt: 30, perWall: 4, perUpgrade: 70, perTrained: 15,
    perPeakPop: 8, perGathered: 0.15, perExploredPct: 14,
    kraken: 500, dragon: 250,   // (originBonus for hard beginnings is computed at roll time)
    // the other specials: answered, dug, ENDURED — a punishment scores for
    // the village that came through it, as the kraken does (EVD-V02)
    sons: 150, cache: 150, winter: 200, plague: 200, eclipse: 150, wildfire: 150,
    migration: 12, migrationCap: 300, starfall: 300,   // (migration: an old save's herd, per head, capped)
    strife: 150,                // witnessed the animal strife (seen for STRIFE.seenS while it raged)
    leanIn: 120,                // ORIGIN CARDS: kept the card that leans into your roll
    mult: { calm: 0.5, moderate: 1.0, hard: 1.75 },
  },

  /* SPECIAL EVENTS — rare spectacles. A game rolls AT MOST ONE special event,
     and only `chance` of games roll any at all: when something vast finally
     surfaces, it stays special. `pool` maps each event to the modes it can
     appear in; the roll happens once in G.newGame (seeded).
     TO ADD A NEW EVENT: (1) register it here (plus its own tuning const like
     DRAGON below), (2) init its state in G.newGame gated on S.special === key
     (and a legacy default in G.loadJSON), (3) trigger + drive it with a tick
     fn from G.update, (4) give it Sprites.misc.<key> — an ARRAY of frames the
     renderer cycles (4+ frames reads smooth), drawn oversized like the
     kraken/dragon, (5) score it in CFG.SCORE if it's worth points. */
  /* pool: modes each event may appear in, its WEIGHT in the one weighted
     draw (the spectacles — dragon and kraken — are the events players talk
     about, so they carry 3 against everyone else's 1), whether it lands as a
     punishment (`neg`, read by the score's "endured" lines), and `elig`: a
     name in G.specialElig, a test of GENERATION FACTS ONLY (no G.rand, no
     play state) — an event the map can never stage is never rolled, so no
     roll is dead on arrival. The player-helping delights (sons, cache) also
     sit behind G.positiveGate: defenses breached + zero soldiers + 5 real
     minutes played. tests/specials.mjs pins the roll. */
  SPECIALS: {
    chance: 0.45,
    pool: {
      kraken: { modes: ['calm', 'moderate', 'hard'], neg: true, w: 3, elig: 'openWater' },
      dragon: { modes: ['moderate', 'hard'], w: 3 },
      sons:   { modes: ['calm', 'moderate', 'hard'], w: 1 },
      cache:  { modes: ['calm', 'moderate', 'hard'], w: 1 },
      winter: { modes: ['moderate', 'hard'], neg: true, w: 1 },
      plague: { modes: ['moderate', 'hard'], neg: true, w: 1 },
      eclipse: { modes: ['calm', 'moderate', 'hard'], neg: true, w: 1 },
      wildfire: { modes: ['calm', 'moderate', 'hard'], neg: true, w: 1, elig: 'woodStand' },
      strife: { modes: ['calm', 'moderate', 'hard'], w: 1, elig: 'wildGround' },
      starfall: { modes: ['calm', 'moderate', 'hard'], w: 1, elig: 'contested' },
    },
  },
  /* the kraken's visit: rolled DELAY days after the player first puts a
     hull on open water (edge-connected, or a body of `bodyMin`+ tiles), and
     open water must lie within `near` of the hall for the map to stage it.
     THE WHOLE BEAST RISES AND EVERY HULL IN ITS REACH GOES DOWN (operator,
     build 248: "Animate the entire kraken, and have it destroy all ships in
     the vicinity… Target all ships in the vicinity equally"): `reach` tiles
     from the body's middle, any owner, no fleet drives it off. Its beats
     (seconds): it rises, it strikes (every arm comes down `slam` into the
     strike, and that is the take), it looms, it sinks. And it is FORETOLD
     ("add 2-3 hints that a kraken is in the water… set the tone and keep the
     player on edge"): a rumour on `loreDay` (hashed off the seed between the
     two), then an omen at each share of the delay in `omenAt` — a shadow
     passing under the water, a tentacle breaking the surface by a boat, a
     fishing boat fleeing home or lost without a trace — and the beast never
     rises before `omens` of them have been shown. */
  KRAKEN: { delayMin: 10, delayMax: 22, bodyMin: 60, near: 16,
            reach: 4.5, rise: 1.6, strike: 1.5, slam: 0.65, thrash: 1.6, sink: 1.6,
            hull: [3.1, 2.6, 0.5], half: 3.5,
            omenAt: [0.3, 0.6, 0.85], omens: 2, loreDay: [6, 16],
            shadowS: 7, rippleS: 4.5 },
  /* WORN PATHS (tests/worn-paths.mjs): the ground wears where the town's
     WORK walks — a villager on its way to gather, work a plot, build or
     claim a seam — and never where an army marches. A tile counts the
     DISTINCT DAYS such a trip crossed it (raw footsteps would let one
     20-soldier march pave a road while a working town paved nothing);
     `levels` are the day counts for thinned grass / trodden earth / bare
     path, and an unused tile drops a level every `decay` days.
     THE SECOND PASS (operator ruling on the retro gate: "too messy… like a
     kid scribbling with a brown marker — fewer paths, and walking one is
     10% faster"): the thresholds rose (a route must be walked on 8 days to
     show as trodden earth at all — thinned grass is tracked but never
     drawn), a step beside an established path credits the PATH (`pull`:
     a neighbour `pull` days more worn takes the stamp, so a parallel rut
     feeds the road instead of drawing a second one), a work trip PREFERS
     worn ground (`prefer`, a per-level cost multiplier the villager's
     route search pays — the road calls the walker, which is what keeps the
     town to a few roads), a villager on trodden earth or better walks
     `speed` times as fast (`fastLv`), and a path waits twice as long
     (`decay` 50) before it starts to grow back. */
  /* THE ROAD BUILDER (js/roads.js, tests/roads.mjs): built roads replace the worn paths —
     the player's land units walk `speed` as fast on one and price a road step `prefer` in
     their route search. false stands it all down and the worn paths come back. */
  /* …AND A ROAD IS WORTH BUILDING TO (Bld.roadBoost, tests/roads.mjs §10 —
     operator, build 153: "so that roads have value. Any building that
     touches a road gets a 10% boost… Military units produce 10% faster.
     Resource stations produce 10% more. Shouldn't stack for bonded farms
     and houses. Walls and towers are 10% stronger. Sappers produce 10%
     faster, trade caravans return 10% faster, docks produce ships 10%
     quicker… If the road disappears the bonus should disappear too"). A
     finished building of the player's whose footprint shares an EDGE with a
     road works `boost` (1.1) better, each in its own way — `boosts` is the
     whole audit, one line a kind:
       yield  the stations bring in a tenth more
       pace   a yard trains a tenth faster — the hall's villagers included
       trade  the Trading Post's caravans come home a tenth sooner
       guard  walls, gates, towers and the War Camp take a tenth less of every
              blow (the number floated is the number taken)
       room   a house holds `room` (1) more — a tenth of a house is not a
              person, and at the third storey it is exactly a tenth
     A bonded farm or house keeps its homestead's share instead, never both.
     Not the road (it IS the road), the Wonder (finishing it ends the run),
     a barbarian camp or anything of the rival's. */
  ROADS: { ON: true, speed: 1.2, prefer: 0.55, boost: 1.1, room: 1,
    boosts: {
      farm: 'yield', lodge: 'yield', lumber: 'yield', quarry: 'yield', mine: 'yield',
      tc: 'pace', barracks: 'pace', range: 'pace', stable: 'pace', siege: 'pace', sapper: 'pace', dock: 'pace',
      trade: 'trade',
      wall: 'guard', gate: 'guard', tower: 'guard', warcamp: 'guard',
      house: 'room',
    } },
  WEAR: { tasks: ['gather', 'work', 'build', 'claim'], levels: [4, 8, 13], cap: 20, decay: 50,
          pull: 2, prefer: [1, 1, 0.84, 0.76], fastLv: 2, speed: 1.1 },
  /* the plague's earliest day: `from` + a seed-hashed 0..`spread` — the
     crowded-lanes gate is met by nearly every day-25 town, so a fixed day
     made it a scheduled punishment rather than an answer to a boom */
  PLAGUE: { from: 25, spread: 40 },
  /* THE SWALLOWED SUN: a seed-hashed bright day (never in the dusk window)
     between dayMin and dayMax; a real-time act of dimS dim / darkS dark /
     backS return. In the dark both tribes see `vision` as far (the hall
     and a level-3 tower excepted), no war band musters, and the wild
     comes close. Foretold `warnDays` ahead by the Star Circle, a level-3
     Watchtower or the Seer; a tribe it catches unwarned downs tools
     (that day's production × workMult). */
  /* THE DRY SUMMER: on a seed-hashed day lightning finds the biggest wood,
     at a tree `clearB`+ tiles from every building; fire walks tree to tree
     (one new tree every `spreadS` real seconds, biased down a seeded wind),
     each burns `burnS` seconds and leaves BURNT WOOD (below, never stumps),
     until no fuel is left or `cap[mode]` trees have burned; then `rainS` of rain.
     Firebreaks are the game's own rules: only FOREST burns. A building beside
     a burning tree takes `bldDps` hp a second (never walls, gates or towers,
     and never on Calm). `standMin` is the eligibility: no wood that big,
     no dry summer. */
  WILDFIRE: { dayMin: 40, dayMax: 180, warnDays: 2, standMin: 10, clearB: 8, spreadS: 1.5, burnS: 15,
              cap: { calm: 16, moderate: 36, hard: 50 }, bldDps: 2.5, rainS: 10,
              // THE BURNT WOOD: a stand the fire took is ash ground, not stumps —
              // its trees standing as charred snags (smouldering, unbuildable, for
              // smoulderDays; toppling into the ash at snagDays, give or take two
              // by the tile), charred ground to charDays, ash after, and back to
              // GRASS at ashDays (never back to forest, never a lumber camp's)
              smoulderDays: 4, snagDays: 11, charDays: 14, ashDays: 40 },
  /* ANIMAL STRIFE (tests/specials.mjs §3d — the operator's replacement for
     the Great Migration: "two wolf packs going at it, or wolves trying to
     take down a bear… interesting to witness, or frightening to stumble
     across"). On a seed-hashed day a BOUT is drawn (G.rand, on the day, by
     weight) and its two sides are set down in the wild at a site clearHall+
     tiles from both halls; they fight each other first and anyone who comes
     close second. The site is a vision source while it rages (`watchR`),
     `seenS` seconds of it in the player's sight scores `SCORE.strife`, and
     `maxS` ends a stalemate (the survivors break off and roam). Each side
     is [kind, min, max]; balance was measured, not guessed (the contract). */
  STRIFE: { dayMin: 40, dayMax: 150, warnDays: 1, clearHall: 10, area: 2, watchR: 4, seenS: 4, maxS: 75,
            bouts: {
              packs:    { w: 3, a: ['wolf', 2, 3], b: ['wolf', 2, 3], say: 'two wolf packs' },
              bear:     { w: 3, a: ['bear', 1, 1], b: ['wolf', 4, 5], say: 'a bear and a wolf pack' },
              boars:    { w: 2, a: ['boar', 2, 2], b: ['wolf', 3, 4], say: 'boars and wolves' },
              bears:    { w: 1, a: ['bear', 1, 1], b: ['bear', 1, 1], say: 'two great bears' },
              bearboar: { w: 1, a: ['bear', 1, 1], b: ['boar', 3, 3], say: 'a bear and a sounder of boars' },
            },
            // how each fights (Combat.strifeStep): wolves circle between bites,
            // a boar charges head-down, a bear's swipe throws what it hits
            circle: 1.2, chargeMin: 2.2, chargeMax: 7, chargeSpeed: 2.4, chargeDmg: 1.6, chargeCd: 4,
            knock: 0.5, cleave: 0.5, vigour: 0.2, pack: 1, packMax: 2,
            tempo: 1.6 },               // a strife blow comes slower than a raid's: long enough to watch
  /* STARFALL (tests/specials.mjs): a star comes down on a night, on open
     ground minHall+ from both halls whose WALKING distance from each is
     within `fair` of the other — a race, not a gift. The crater is two gold
     seams; the first villager to stand at it brings home `gold` and arms
     the next `iron` soldiers that tribe raises with sky-iron (+1 atk). */
  STARFALL: { dayMin: 60, dayMax: 160, calmMin: 80, calmMax: 220, minHall: 12, fair: 0.2,
              omenDays: 1, fallS: 3.6, aiDelayS: 4, gold: 60, iron: 6 },   // fallS: long enough to watch it cross the sky
  ECLIPSE: { dayMin: 30, dayMax: 200, dimS: 6, darkS: 20, backS: 6, tint: 0.55, vision: 0.5, warnDays: 3, workMult: 0.5 },
  DRAGON: { minDay: 25, foesMin: 6, radius: 9 },

  /* Difficulty gates the rival's APPETITE and SCALE, never its decision
     quality — the perception → posture → utility → tactics brain runs at
     every level (see js/ai.js). aiMend lets the chief's hurt soldiers walk
     home and be mended at the hall for the player's own price (AI.mendTheHurt;
     off on Calm). aiAggro is the exploitation appetite
     (higher = commits to pushes on a smaller edge, all-ins more readily);
     aiOutput/aiArmyCap/aiArmyDiv/aiEliteShare scale its economy and army;
     aiRaidDay is only the non-vulnerability raid floor (a real opening
     beats it at all levels). So Calm is smart-but-gentle, Hard is
     smart-and-ruthless — the difference is aggression and scale, not
     blunders. */
  MODES: {
    calm: {
      name: 'Calm', icon: '🌿', desc: 'Nearly peaceful — the odd wild animal keeps you sharp; raids are rare.',
      gather: 1, output: 1,
      /* THE TRUCE (tests/calm-peace.mjs): a Calm run starts at PEACE with the
         rival — neither tribe's units, hulls or towers auto-engage the other,
         and the chief never postures for war; it expands and races for its
         own Wonder instead (aiWonderDay, earlier than the global gate so the
         race lands inside a sitting's play). The FIRST attack order the
         player gives against the rival breaks the truce for good and Calm
         plays as it always did. Barbarians and wildlife are outside the
         truce entirely — the wilds sign nothing. */
      peace: true, aiWonderDay: 330,
      /* A SHORTER CALM (build 283, the operator's Calm pacing ruling: a win took
         a median of day 197, and most players who left did so on days 10-24).
         Two prices, the PLAYER's alone; the rival's are the tables' own.
         `wonderCost`: the monument at 3,600 food, 3,600 wood, 2,800 stone and
         1,050 gold (Bld.effCost). Saving for it was some 60% of a Calm game.
         The rival's bill is a share of the table's price, so its race does not
         move. `hallCost`: the hall's SECOND storey for 200 wood, 120 stone and
         30 gold (Bld.upgradeCost; the table asks 300 / 225 / 45), stone being
         what a town waited on through those days. The third is the table's.
         Held back until the balance by player has a week of numbers: more
         output. Measured with tools/winrate.mjs (--bot wonder), 20 large
         worlds: the median win day 216 -> 177.5, hall level 2 day 30 -> 24. */
      wonderCost: { food: 0.6, wood: 0.6, stone: 0.7, gold: 0.7 },
      hallCost: { 2: { wood: 200, stone: 120, gold: 30 } },
      // Softened after a playtest read Calm as "a little too hard": the sword
      // arm is dialed well back (later first wave, a much later and smaller
      // rival army that commits reluctantly) while the rival's HOMESTEAD
      // grows richer — more villagers trained sooner, more build actions,
      // full output — so the town you eventually visit is a living farm
      // sprawl, not a war camp.
      // THEN THE TRUCE MADE THE WILDS CALM'S WHOLE SWORD ARM (a QA day-110
      // save with ZERO barbarian contact): the old waveSizeAdd -2 sent a
      // LONE raider for each of the first four waves, 39-56 days apart, and
      // one soft raider crossing an xlarge map dies to anything before the
      // player ever sees it. With the rival at peace, that was a run with no
      // combat in it at all. Bands now muster 2-4 strong (sizeAdd 0, capped
      // at 5 so the late game stays gentle) every ~27-38 days (gapMult 1.9),
      // still at 0.75x stats — light pressure on BOTH tribes, not silence.
      waveFirst: 85, waveGapMult: 1.9, waveSizeAdd: 0, barbMult: 0.75, bandCap: 5,
      campMult: 0.4, campGuard: [2, 3],   // rarer, harder camps: meeting one should hurt
      deathEvery: [34, 52],   // days between villager deaths (tests/mortality.mjs)
      animalMax: 2, animalChance: 0.15, aiRaidDay: 110, aiRampDays: 12,
      aiBuildEvery: 2, aiOutput: 1.0, aiArmyCap: 5, aiArmyDiv: 14, aiEliteShare: 0.1, aiAggro: 0.4, aiMend: false,
      aiVillCap: 12, aiVillEvery: 11, aiActions: 2, aiHarass: 0,   // calm: no harassment parties
      /* the earliest a SCOUTED thin town may be raided. Absent, this read
         the code's default of 12 — Hard's number — so a Calm player who
         broke the truce could be raided from day 12 despite a raid floor of
         110. Every mode declares it now; no mode inherits another's. */
      aiVulnDay: 70,
      foeNoteChance: 1,   // enemy/raider intel toasts (see G.foeNote) — Calm always warns you
      // THE WONDER (tests/wonder.mjs) is Calm's alone, for BOTH tribes: the
      // peaceful mode is the one that needed a way to win without a war, and
      // on the others a monument is a way to lose a war you were winning
      // (the operator's day-484 Hard game). G.wonderInPlay() reads this flag
      // and nothing else — the menu, the placement truth, the rival's race.
      wonderMenu: true,
    },
    moderate: {
      // 🏹 everywhere Moderate is named (picker card, endgame line, boards) —
      // ⚔️ was the title glyph on the trial screen, and 🛡️ already means the
      // Defend stance; the bow is the one war icon nothing else has claimed
      name: 'Moderate', icon: '🏹', desc: 'The intended experience.',
      gather: 1, output: 1, finishTC: true,   // one reprieve, then barbarians finish a collapsed clan
      waveFirst: 52, waveGapMult: 1.5, waveSizeAdd: 0, barbMult: 1,
      campMult: 0.65, campGuard: [2, 4],   // rarer, harder camps: meeting one should hurt
      deathEvery: [25, 40],   // days between villager deaths (tests/mortality.mjs)
      animalMax: 3, animalChance: 0.2, aiRaidDay: 50,
      // army volume dialed back ~20% from the original 9/8 tuning — playtesting
      // read as relentless; the player needs a breath between pushes. aiEarly
      // further trims the standing-army target before day 100 (see AI.armyWant)
      // so the opening 100 days ramp up more gently.
      // Retuned after a day-159 game read as too easy: the rival finished with
      // thousands of food it had no way to spend, because its army target
      // topped out around thirteen. A bigger standing force (and a faster ramp)
      // turns that dead granary into pressure without touching its judgement.
      /* THE RETENTION PASS (measured on a scripted-player harness, 8–16
         seeds per style, 200 days): a Moderate town with no spears by day
         ~50 lost its hall by day ~60 in 75–83% of games; one holding five
         defenders and a tower still lost 50–70%, ground down by raids every
         8–10 days, its gatherers cut down in the field before the first raid
         arrived (11 hands → 3 by day 60). Four dials, each on the thing the
         sims showed: the standing army before day 100 (aiEarly 0.9 → 0.75),
         the raid cadence (aiRaidCdMult 1.35 — a Horselord's raidCd 8 becomes
         ~11), the harassment (12 days apart, from the raid floor rather than
         16 days before it), and the first wave (40 → 52, off the first raid's
         window). aiVulnDay is the earliest a scouted THIN town may be hit:
         Hard keeps the old 12, Moderate waits for day 25. */
      aiBuildEvery: 2, aiOutput: 1.0, aiArmyCap: 10, aiArmyDiv: 8, aiEliteShare: 0.45, aiAggro: 0.95, aiMend: true, aiEarly: 0.75,
      aiRaidCdMult: 1.35, aiVulnDay: 25,
      // days per +1 on the standing-army CAP past day 60 (AI.armyWant). The
      // code has always read a mode dial here and NO mode declared one, so
      // every difficulty ramped at the hard-coded 12 while the comment beside
      // it claimed Moderate ramped slower. Declared, so the lever is real.
      aiRampDays: 18,
      bandCap: 6,   // was an undeclared default sitting in combat.js — calm 5, moderate 6, hard 9
      // HUMANIZED THROUGHPUT (not intelligence): the rival's economy now runs on a
      // real villager workforce (aiVillCap / aiVillEvery — kill its workers, cut its
      // income) and it has one pair of hands: aiActions macro actions per day
      // (build/upgrade/train/caravan each spend one). Strategy layers untouched.
      aiVillCap: 15, aiVillEvery: 10, aiActions: 3,
      aiHarass: 12, aiHarassLead: 0,   // days between two-rider harassment sorties at scouted, exposed workers; from the raid floor, not before it
      foeNoteChance: 0.5,   // enemy/raider intel toasts (see G.foeNote) — half get through
    },
    hard: {
      name: 'Hard', icon: '💀', desc: 'Slower gathering, relentless enemies.',
      // Difficulty lives on the enemy side (more, smarter, better-paced foes),
      // not in stacked player penalties. A single mild gathering tax keeps the
      // "slower gathering" identity without double-dipping production too, and
      // enemy stats are only lightly inflated (1.1×) — the pressure is VOLUME +
      // competence + timing, not stat sponges. barbSpacing keeps a barbarian
      // wave and a rival raid from landing in the same window (see AI.daily).
      // Dialed up a notch after a day-167 Hard win read as too easy: the
      // rival's push mass (cap 13, ramping 2 + day/6) never truly threatened
      // a walled, towered town that teched to elites + engines by day 150.
      // Still VOLUME + tempo, not stat sponges: a bigger standing army that
      // ramps faster, a slightly richer economy to sustain it, and barbarian
      // waves a shade heavier and closer together.
      gather: 0.90, output: 1.0, finishTC: true,   // one reprieve, then barbarians finish a collapsed clan
      waveFirst: 33, waveGapMult: 0.85, waveSizeAdd: 1, barbMult: 1.15, barbSpacing: true, bandCap: 9,
      campMult: 1.0, campGuard: [3, 4],   // rarer, harder camps: meeting one should hurt
      deathEvery: [18, 28],   // days between villager deaths (tests/mortality.mjs)
      /* HARD IS HARD AGAIN (operator, 2026-12-21: "Hard exists for experienced
         players and they beat it 8 of 9 times. Target ~35–45% for a skilled
         player", Hard's dials only). What made it beatable was the rival's
         ECONOMY, never its army cap: at day 60 it kept 6-7 hands, 4-5
         soldiers and a level-1 hall (a food purse of 15 a day hires one hand
         every three days and the wilds kill them as fast), so the army it was
         allowed was never paid for. aiVillPurse, aiVillEvery and aiOutput
         feed it; the cap, the divisor and the ramp give the larger purse
         somewhere to go. Were: aiRampDays 12, aiOutput 1.25, aiArmyCap 15,
         aiArmyDiv 5, aiVillCap 18, aiVillEvery 8, no aiVillPurse (15).
         …AND ITS DOOR STOOD OPEN: a third of the wins came before day 30, a
         card's soldiers walking into a hall one to four men held, which no
         purse can answer. aiGuard soldiers stand there from day one (three
         spears and a bow of four, AI.init); the first raid's day is
         unchanged. Measured with tools/winrate.mjs (terraced worlds, two
         cards a run): 49 of 67 games won before, 80% of those finished; 25
         of 69 after, 43% of those finished. With a guard of two, 55%. */
      animalMax: 4, animalChance: 0.3, aiRaidDay: 32, aiRampDays: 10,
      aiBuildEvery: 1, aiOutput: 2.0, aiArmyCap: 22, aiArmyDiv: 4, aiEliteShare: 0.8, aiAggro: 1.2, aiMend: true,
      aiVillCap: 20, aiVillEvery: 4, aiVillPurse: 30, aiActions: 4, aiHarass: 5, aiVulnDay: 12, aiGuard: 4,
      foeNoteChance: 0,   // enemy/raider intel toasts (see G.foeNote) — none get through: everything a surprise
    },
  },

  ATTACK_COOLDOWN: 1.0,        // seconds between melee hits
  MELEE_RANGE: 1.15,           // tiles
  REPAIR_RATE: 0.5,            // fraction of max hp restored per day of villager work
  HOME_TURF: { range: 10, mult: 1.1 },  // +10% attack near your own Town Center
  RALLY_RANGE: 10,             // max distance for a building's rally point

  /* DEFEND stance (see Units.guardCenter / Combat). A soldier told to Defend
     holds a perimeter around its Town Center (warships around the nearest Dock)
     and won't be lured across the map: it engages only foes that reach the
     perimeter, may sortie `sortie` beyond it to strike, and returns the moment
     its target falls or it's dragged past the second bound. The perimeter grows
     `levelStep` per building level (TC for land, Dock for ships). */
  /* THE TOWER LOOKOUT (js/lookout.js, tests/tower-garrison.mjs). Up to
     `cap` foot bowmen stand on a finished Watchtower's open platform — the
     roofs came off the towers for this. Up there a bow sees `sightMult` and
     reaches `rangeMult` as far — but never past the ground the platform
     lights, and never at anything the player cannot see (build 151,
     Lookout.sightOf / Combat.perchSees) — shoots over walls, and can only
     be answered by bows and engines. Going up or down the stairs inside takes
     `climbS` seconds, out of sight. The rival's bows rank a garrisoned archer
     `preferBonus` tiles nearer than it stands. */
  LOOKOUT: {
    cap: 2,
    kinds: ['archer', 'longbow', 'marksman'],
    climbS: 1,
    rangeMult: 2,
    sightMult: 2,
    preferBonus: 6,
    seekR: 9,          // how far out a raiding column's bows spot a manned tower and go for it
    fallS: 0.75,       // the fall from the platform to the ground
    /* THE PLATFORM MAKES A BOW A BETTER ONE, THE SAME ON EVERY TOWER (build
       150 — operator, on build 149's ladder by storey: "That's way too much of
       a damage boost. How about the archers just do 50% more than what they
       do on the ground? No special damage based on the archer type. Better
       archers on the ground mean better archers in the tower, regardless of
       the towers level. The only benefit to higher towers is that they're
       harder to knock down"): up there a bow strikes `atk` times his own
       ground blow and takes `hurt` of every blow that reaches him
       (Lookout.atkMult / cover) — every kind of bow, every storey. Build 151
       brought both in (operator: "Bring damage down to 25% above normal and
       defense to 25% above normal"): a quarter again his ground blow, and a
       quarter tougher — `hurt` 0.8 is 1/1.25, a man who takes a quarter more
       punishment before he falls. Two base archers still out-shoot the old
       wattle and timber towers' own fire, and come a shade short of the stone
       one's volley, measured against a rival tower (which still fires the old
       way) in tests/tower-garrison.mjs. Build 162 took the blow back to
       the ground's (operator: "reduce archers in the tower to their normal
       on the ground damage. They're too strong right now"): `atk` 1, the
       toughness kept. */
    atk: 1,
    hurt: 0.8,
  },

  /* THE TEST PAGE IS A SANDBOX (CLAUDE.md, THE TEST BUILD — operator, build
     149: "set all resources in the test environment to 2,000 and give the
     full complement of cards … This speeds up testing things at all
     levels"). On a test build (Backend.testSlot: clanfire.online/test145/) a
     run founded there starts with `res` of every good (G.newGame), and the
     deck holds one of every card on every load, kept under storage keys of
     its own so the live game's collection on the same site is never touched
     (deck.js, its foot). The live site never: testSlot answers no there. */
  TEST_PAGE: { res: 2000 },

  GUARD: {
    radius: 6,        // fallback hold radius (land classes below override), tiles
    // LAND HOLDS BY DOCTRINE (tests/defend-hold.mjs): fixed, no level scaling —
    // the whole point of Defend is a TIGHT ring. The workshop's engines stand
    // closest to the hall, the ranges' bows a ring further, the barracks'
    // blades the outer watch. Tower lanes / wall ceilings still apply on top.
    holdByClass: { melee: 5, ranged: 4, siege: 3 },
    // how far past the bound an ENGAGED guard may trail its foe before it's
    // reined home — blades commit a couple of steps, bows one, engines none
    chaseByClass: { melee: 2, ranged: 1, siege: 0 },
    navalRadius: 12,  // base hold radius for warships around a Dock (level 1)
    levelStep: 0.12,  // +12% per building level above 1 (naval only now)
    maxRadius: 8,     // hard cap on the OPEN-GROUND perimeter (no barrier near)
    sortie: 0.12,     // a slim leash past the hold radius before it's reined back in
    // ceiling for tower-lane extensions of the watch (see Units.holdRadius)
    maxNatural: 14,
    /* THE HARD BOUND ON THE DEFENDED RING (tests/defend-hold.mjs). Everything
       above sets where a guard WANTS to stand; these two say how far it is
       ever ALLOWED to, measured from the hall, and nothing may exceed them —
       not the per-class doctrine, not a tower lane, not the trail allowance.
       From a playtest: "too often they get out too wide and then get ambushed
       and killed". A tower lane could stretch the watch most of the way to
       maxNatural, and a blade's own ring plus its trail put it eight tiles
       out on open ground — far enough to be cut off from the rest of the
       garrison, which is exactly how a defence dies piecemeal.
         hold  — no land guard ever STANDS further out than this
         leash — …and never FIGHTS further out than this, chase included
       Raise `hold` and the per-class ordering below reappears underneath it
       (blades outside bows outside engines); at 3 they all share the ring. */
    hold: 3,
    leash: 5,
  },

  /* THE CARD SYSTEM (js/deck.js, tests/deck-*.mjs) — collect, keep, play.
     Every finished game grants a card; a card is kept until it is played and
     then it is gone. The catalog itself lives in js/deck.js; the numbers that
     decide who earns what live here.
     ON is THE KILL SWITCH: false means no button, no screen and no write
     anywhere — the end screens stay exactly as they were. It ships TRUE
     (public since build 106; while it shipped false, `?cards=1` on the URL —
     remembered on the device, `?cards=0` forgets it — turned it on for one
     tester). A new player is dealt STARTER (three cards) and nothing else;
     all 37 come only with the `?cards=all` test link, a test deck that
     syncs, reports and posts nothing. */
  CARDS: {
    ON: true,
    /* THE EARN RULE (operator; Deck.eligible / Deck.deeds): a WIN always
       earns — no minutes, no score. A DEFEAT earns when the player PLAYED,
       counted in DEEDS, the things only their own hand starts: buildings
       raised and finished, units trained, upgrades, enemy works their own
       soldiers razed, and one deed per DEED_GATHER hand-gathered (at most
       DEED_GATHER_CAP). Striking the banner or closing the tab earns nothing.
       LOSS_DEEDS is MEASURED on Hard, the mode where a real effort dies
       fastest: 104 passive runs (all 26 origin cards × 4 seeds, no input,
       razed day 18–260) read 0 deeds every time; a token effort (one house,
       one villager, 12 runs) reads 2; a scripted player who builds, trains
       and gathers reads 6–19 (median 12) after 15 game days — two and a half
       real minutes — and 7–22 (median 14) after 30, the five minutes the
       operator named. 5 sits three clear of the token and under the worst
       active run at either mark. */
    LOSS_DEEDS: 5,
    DEED_GATHER: 300,
    DEED_GATHER_CAP: 3,
    /* …and ordered kills: the foe the player SENT a soldier at, falling to it
       (Units.damage; never a tower's or a Defend stance's kill) — one deed
       per DEED_KILLS, at most DEED_KILL_CAP, so a player who only fought has
       fought, and a passive run still reads 0. */
    DEED_KILLS: 3,
    DEED_KILL_CAP: 2,
    /* AND THE FIGHT HAS TO LAST (G.noteAct): deeds count completions, and a
       burst in the first twenty seconds — houses until the wood ran out,
       villagers until the food did — read 5–10 deeds on 10 of 12 Hard runs
       that then gave no order at all. So a defeat also asks on how many
       DISTINCT GAME DAYS the player gave an order of their own. MEASURED on
       Hard, six origins each: that burst reads 1 day on all 12 runs, razed
       on day 28–228; the scripted player (its builds, its training and its
       taps on the ground) reads 6–7 after 8 game days — seventy real
       seconds — 9–14 after 15 and 17–29 after 30, the operator's five
       minutes. 6 is six times the burst and at or under the shortest real
       fight measured. */
    LOSS_DAYS: 6,
    /* A BIG DEFEAT PAYS BETTER (operator, 2026-10-28, after a 33,000-point
       Hard defeat paid a Gold Nugget: "anything over 20,000 points and bronze
       is the floor and iron is the ceiling"). A defeat that EARNS a card
       (the deeds and days above, unchanged) and whose final score — the
       number on the end screen and on the run_end row, the difficulty
       multiplier IN — reaches this rolls DROPS.bigloss instead of DROPS.loss.
       Migration 0011's card_big_loss_min_score() is the server's twin of this
       number (tests/deck-sync.mjs holds them equal). Out of reach of a short
       game: on Hard it takes a subtotal of ~11,400, on Moderate 20,000, on
       Calm 40,000 — a defeat that outscores an average Hard win. */
    BIG_LOSS_SCORE: 20000,
    /* THE BOARD LIFTS THE CARD (operator, 2026-11-04: "Let's increase the
       odds for a top tier card when you make the leaderboard, especially top
       3"; js/board.js, Deck.lift). A win whose final score would stand in
       the overall world board's top TOP raises each of its reward cards ONE
       tier with chance LIFT; on the podium (top PODIUM) every time. Never
       past the highest tier the run's own table can roll — the server's
       grant_card holds every win to exactly those tiers (0008), so a lift is
       never a card the next reconcile takes back. The place is read off the
       board as last seen (WorldBoard.placeFor); a held win (a test deck, a
       test build, an assisted win the board cannot mark yet) is lifted by
       nothing, because it does not go on the board. ON false: no lift. */
    BOARD: { ON: true, TOP: 10, PODIUM: 3, LIFT: 0.5 },
    // [stone, bronze, iron, imperial, enlight] percentages, approved at Gate 1
    // (bigloss: the operator's ruling above). CARDS ARE ALSO BOUGHT NOW
    // (CFG.GOLD, the store), so the earned ones are rarer (operator, the Gold
    // & Card Store brief: "Mythic drop odds halved across every table. Shift
    // that weight to Stone and Bronze"): Moderate's Mythic 5 → 2.5 and Hard's
    // 25 → 12.5, the half taken split evenly between Stone and Bronze. The
    // other tables never rolled a Mythic and are as approved. Migration
    // 0019 lets the server pay a Moderate win in Stone and a Hard win in Stone
    // or Bronze (tests/deck-sync.mjs holds the two halves equal).
    DROPS: {
      loss:     [85, 15, 0, 0, 0],
      bigloss:  [0, 60, 40, 0, 0],
      calm:     [40, 40, 17, 3, 0],
      moderate: [1.25, 36.25, 40, 20, 2.5],
      hard:     [6.25, 6.25, 30, 45, 12.5],
    },
    // a win before this day is a GREAT victory (a chance at a second card).
    // The server computes the live medians from real wins; these are the
    // offline fallback.
    MEDIAN_DAY: { calm: 160, moderate: 120, hard: 120 },
    /* THE BONUS CARD IS A CHANCE NOW (the same brief: "The bonus second card
       becomes much rarer — halve it at least"): a great victory rolls its
       second card BONUS of the time, where it always did — a little over a
       third. The roll is the drop's own (Math.random), never the run's. */
    BONUS: 0.35,
    PITY: 15,             // wins without an Enlightenment card before one is guaranteed
    STARTER: ['forager_cache', 'fallen_timber', 'willing_hands'],
    QUEUE_MAX: 200,       // offline writes waiting for the cloud
  },

  /* GOLD AND THE STORE (js/gold.js, js/store.js, migration 0019; tests/
     gold.mjs — operator, the Gold & Card Store brief). Every finished game
     that earns a card (Deck.eligible: a win always, a defeat with the deeds
     and days) also earns GOLD: one for every RATE points of the FINAL score
     (the end screen's number, the difficulty multiplier in), never under
     FLOOR (so a defeat still pays) and never over CAP. A journey game's win
     pays its PROLOGUE sum instead, once per game (40, 50 and 60: the journey
     ends on 150, the operator, build 233: "give every player enough coins over
     the first three starting levels to end with 150"). The gold buys cards at the
     main menu's store: a card's price is its tier's (PRICE), or its own
     (CARD_PRICE); a purchase over CONFIRM_OVER asks first. The server is the
     purse (0019's gold_rate(), gold_floor(), gold_cap(), gold_prologue() and
     card_prices — tests/deck-sync.mjs holds every number equal); the device
     keeps a mirror to show it at once.
     CALIBRATED on the score table's own bands (CFG.SCORE: an average
     Moderate win 5,000–10,000, Calm half, Hard nearly double; the
     operator's 33,000-point Hard defeat the high end): a Calm win pays
     ~12–25, a Moderate win ~25–50, a Hard win ~45–100, a defeat that earns
     its card mostly the floor to ~25, and only an epic run (30,000+) meets
     the cap. The dashboard's Gold section reads the real figures.
     TEST is the purse the test page (and the ?cards=all test deck) holds.
     SELL (build 225, the Marketplace — operator: "Sell should go for 20%
     less than the buy rate"): the trader buys a held card back at SELL of
     its price, rounded (Gold.sellPrice; 0020's card_sell_pct() is the
     record's twin, held equal by tests/gold.mjs). */
  GOLD: {
    ON: true,
    RATE: 200,
    FLOOR: 10,
    CAP: 150,
    PROLOGUE: { 1: 40, 2: 50, 3: 60 },
    PRICE: { stone: 40, bronze: 100, iron: 200, imperial: 500, enlight: 800 },
    CARD_PRICE: { dragonfire: 1000 },
    CONFIRM_OVER: 200,
    SELL: 0.8,
    TEST: 3000,
  },
};

/* ================= THE PROLOGUE (js/scenarios.js, js/prologue.js) =================
   A brand-new device plays THREE hand-designed games in order before the
   full game opens (operator, the Prologue brief: "short, beautiful, obvious,
   and ends in a win"). Each is a MODE KEY built FROM Calm — every dial the
   game, the rival and the tables read is Calm's unless the profile names it
   here, so a new Calm dial is the profile's for free (tests/ai-coverage.mjs
   holds every mode to the chief's dials). `base` is the mode it plays as
   wherever a table is keyed by difficulty (CFG.baseMode); `hidden` keeps it
   off every menu and every picture keyed by mode; `prologue` is the game's
   number. Runs are tagged mode 'prologue_N' in telemetry (migration 0018)
   and kept off the world board (Screens.boardHold). The WORLD is authored
   (Scenarios.DEFS: map, placements, allowed buildings, rules, win), never
   rolled; these dials are what the authored world cannot say.
     1  THE FIRST FIRE   — nothing threatens: no rival in reach (aiOff), no
                           raiders, no deaths, no predators, no events
     2  THE GROWING CLAN — the rival lives and explores at peace; still no
                           raiders, deaths or predators
     3  THE RECKONING    — a pitched battle: the rival's walled town is the
                           map's, scripted (aiOff), at war from the start */
const PROLOGUE_QUIET = { waveFirst: 1e9, barbMult: 0, campMult: 0, deathEvery: [1e9, 1e9],
  animalMax: 0, animalChance: 0, aiHarass: 0,
  wonderCost: null, hallCost: null };   // Calm's own prices are not the lessons': a journey hall costs what Scenarios.RULES says
CFG.MODES.prologue_1 = Object.assign({}, CFG.MODES.calm, PROLOGUE_QUIET, {
  name: 'The First Fire', base: 'calm', hidden: true, prologue: 1,
  /* output: game 1's stations (and the farm, and the hall's gold) work two and a
     half times the full game's level-1 pace, so a lumber camp's hand outworks a
     woodcutter there, as Mira says it does (build 193: "the stations will allow
     them to collect resources much faster") — in the full game a level-1 station
     only matches one and pulls ahead with its storeys */
  aiOff: true, gather: 1.25, output: 2.5,
});
CFG.MODES.prologue_2 = Object.assign({}, CFG.MODES.calm, PROLOGUE_QUIET, {
  name: 'The Growing Clan', base: 'calm', hidden: true, prologue: 2,
  gather: 1.2, aiWonderDay: 1e9, revealRival: false,
});
/* 3  THE RECKONING (build 196: "create a pitched battle between the two
   villages, but set it up in the way where the player is set up for Success …
   knock down walls attack the buildings and then ultimately destroy the town
   center"): the rival's walled town is the MAP's (its hall, palisade, towers
   and garrison — Scenarios.populate), it builds and trains nothing more
   (aiOff: a scripted rival, its garrison sallying out on cue — Prologue.sally),
   and the war is on from the first morning (no truce). No wilds, no deaths, no
   events: the battle is the lesson. The clan's grown stations work at a
   level-3 town's pace (output). revealRival charts its town's ground (a radius
   of 9) and remembers every work of it in sight there. */
CFG.MODES.prologue_3 = Object.assign({}, CFG.MODES.calm, PROLOGUE_QUIET, {
  name: 'The Reckoning', base: 'calm', hidden: true, prologue: 3,
  aiOff: true, peace: false, revealRival: 9, gather: 1.25, output: 1.5,
});
CFG.PROLOGUE = {
  ON: true,
  GAMES: 3,
  // the card each game's win pays, once per player, ever (migration 0018's grant_prologue)
  CARD: { 1: 'bronze', 2: 'iron', 3: 'imperial' },
  /* …and the card itself where a game names one (operator, build 191: "For game 1, make
     Master Builder the default card. It fits perfectly with the Level 2 hall being built,
     and honestly it's a helpful card for future first games"): of that game's tier, so
     0018's grant_prologue takes it as it takes any; game 2's card lesson plays it.
     Game 2's win pays Iron Legion (build 196), and game 3's battle plays it:
     six champions march out of the hall to join the army */
  PICK: { 1: 'master_builders', 2: 'iron_legion' },
  /* THE ORIGINS GAME 3 DEALS (three of these six): easy to read, each changes
     the opening where the player can see it on day one — and since build 196
     game 3 is a pitched battle, so four are a war chief's: Warlord (more
     spears now), Horselord (a rider, far sight, swifter horse — and a free
     rider when the stable the lesson raises stands), Ironhand (cheaper,
     tougher soldiers), Bowyer (another range and its archers); Homesteader
     and Refugee Host (more hands at once) keep an economy card in the hand */
  ORIGINS: ['warlord', 'horselord', 'ironhand', 'bowyer', 'homesteader', 'refugeehost'],
};
// the mode a table keyed by difficulty reads for a profile (Calm for the first game)
CFG.baseMode = m => (CFG.MODES[m] && CFG.MODES[m].base) || m;
