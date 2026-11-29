/* ================= WILDERNESS RELICS (tests/relics.mjs) =================
   The works of a vanished people, finer and far greater than anything the
   player can raise, half-swallowed by the land and hidden deep in the wild
   country. The player stumbles on one while exploring, takes what it holds
   (goods, people who lived in its shadow, soldiers, a herd, a boat, a
   vision, or a card's blessing cast on the spot), and can tap it ever after
   to read what it is.

   THIRTY, IN THREE SIZES (operator, build 242: "expand to 30. Maybe 10 big,
   10 medium, and 10 small. Big maps can have a big and small item; a small
   map might only have a medium item inside it… There should be some awe and
   wonder"). A BIG relic is a monument many tiles across and several stories
   high (the aqueduct's three tiers of arches stand four villagers tall); a
   MEDIUM one a ruin of a few tiles; a SMALL one a single stone, a well, a
   sword. A large or extra-large board hides one big and one small; the
   smallest board one medium (falling back a size where no ground fits).
   The main relic is S.relic, the small second S.relic2 — every older reader
   of S.relic (the cards' map, the journey, the eclipse foretelling) keeps
   working on the main one.

   TRUE SCALE. A relic's art is as wide as its footprint (128 art px a tile)
   and as TALL as the thing really is: it rises above its footprint, bottom-
   anchored. What rises above the footprint is drawn in the unit pass like a
   mountain strip (Relics.drawUpper, from R.draw), so anyone standing NORTH
   of the footprint is behind it and anyone on it or south of it in front.

   PURELY ADDITIVE, BY CONSTRUCTION. Placement only READS the map; nothing
   here writes a tile, blocks a path, claims buildability or touches fog
   logic. Tile data is bit-identical with relics on and off (pinned). If no
   valid site exists, no relic is placed and the map is never re-rolled.

   DISCOVERY fires the first time the player's own fog reveal uncovers any
   footprint tile (G.updateVisibility calls checkDiscovery). The reward is
   rolled at that moment on ONE draw (the run's G.rand on foot, or the
   roll a card passes — Scout's Fire passes Math.random, since no card draws
   the run's RNG), granted once, and the record rides in the save. A dev
   x-ray (G.freeVis) and the title demo are not exploration.

   THE AI IS BLIND TO IT. A relic is not a building and not a unit; nothing
   in ai.js can see it (verified by the contract).

   ART: assets/features/relic/relic-{W}x{H}-{key}-a.png, the footprint in the
   filename, width W×128; fetched only for the relics a world hides
   (Relics.wantArt), never at boot. A 404 falls back to the procedural
   placeholder below — never an error, never a broken map. */
const Relics = {
  MAX_PER_MAP: 1,      // 0 disables placement entirely (the contract's off switch)
  EDGE_MARGIN: 3,      // never inside this ring of the map edge
  DEEP_R: 20,          // "deep wilderness": this far from both halls, relaxing by tier
  /* how deep each size must lie, tried in turn: a monument wants the wild
     country, but a 50-tile board has less of it */
  DEEP: { big: [20, 16, 13], medium: [20, 15, 12], small: [18, 13, 10] },
  APART: 14,           // the small second relic keeps this far from the main one
  /* THE WINDFALL, per resource, by size. Gold keeps its own smaller scale
     (a hall's level-2 line is 45 gold). */
  REWARD: { food: [50, 150], wood: [50, 150], stone: [50, 150], gold: [20, 60] },

  /* THE THIRTY. `tier` big | medium | small; `land` the landforms it may hide
     in (null = any); `base` the ground its footprint stands on; `need` a hard
     adjacency, `wish` a soft one; `give` what the find holds:
       res    {good: [lo, hi]}          goods (one roll spreads over them)
       units  [{kind, n}]               the player's, out of the ruins
       herd   {kind, n}                 wild beasts gathered round it
       boat   kind                      a hull of the player's on the nearest water
       bless  {id, days} | {id, charges} a card's blessing, cast on the spot
       chart  r                         the land round it charted (the view from it)
       vision 'rival'                   the rival's hall and town seen, once
     `res` (the first good) is kept for older readers. Flavor is the panel's
     text — plain, a little haunted, and it never says who built these. */
  DEFS: {
    /* ---------------- BIG ---------------- */
    aqueduct: { key: 'aqueduct', tier: 'big', name: 'The Broken Aqueduct', land: null, res: 'stone', w: 7, h: 2,
      base: 'grass', wish: { ts: [2], r: 4 },
      give: { res: { stone: [300, 450] } },
      flavor: 'Three tiers of arches stride across the land, dressed stone finer than any mason alive could shape, taller than four men stood on each other’s shoulders. One span has fallen. Water still threads along the top, patiently, to a city that is no longer anywhere.' },
    fallen: { key: 'fallen', tier: 'big', name: 'The Fallen Colossus', land: null, res: 'stone', w: 6, h: 3,
      base: 'grass',
      give: { res: { stone: [220, 320], gold: [50, 90] } },
      flavor: 'Two stone legs still stand on their pedestal, broken at the knee. The crowned head lies in the turf a spear-throw away, staring at the sky. Whoever it watched over, it is not watching now.' },
    sentinels: { key: 'sentinels', tier: 'big', name: 'The Twin Kings', land: null, res: 'gold', w: 6, h: 2,
      base: 'grass',
      give: { units: [{ kind: 'elite', n: 3 }] },
      flavor: 'Two kings of stone, each as tall as a tower, one with a hand raised in warning. Three warriors camp at their feet and have for years, keeping a watch nobody asked of them. They will keep it for you now.' },
    lostcity: { key: 'lostcity', tier: 'big', name: 'The Lost City', land: null, res: 'stone', w: 8, h: 5,
      base: 'grass',
      give: { units: [{ kind: 'villager', n: 4 }], res: { stone: [150, 250] } },
      flavor: 'Streets, walls, a temple with half its dome. Trees grow in the houses and the fountain is full of leaves. A few families live among the ruins, gleaning, and they come gladly to a hall with a fire in it.' },
    amphitheater: { key: 'amphitheater', tier: 'big', name: 'The Silent Arena', land: null, res: 'stone', w: 7, h: 3,
      base: 'grass',
      give: { units: [{ kind: 'axeman', n: 4 }] },
      flavor: 'Tier upon tier of stone seats round a floor of grass. Whatever was fought here drew a crowd of thousands. Four fighters train on the sand still, for no one, and they would rather fight for someone.' },
    acropolis: { key: 'acropolis', tier: 'big', name: 'The Fallen Acropolis', land: null, res: 'food', w: 6, h: 3,
      base: 'grass',
      give: { bless: { id: 'golden_age', days: 20 }, res: { food: [150, 250] } },
      flavor: 'A temple of white columns on its stepped hill, its roof long gone and olive trees growing in the hall. Stand among the columns and something of the old plenty seems to come back with you.' },
    starcircle: { key: 'starcircle', tier: 'big', name: 'The Great Henge', land: null, res: 'gold', w: 5, h: 4,
      base: 'grass', wish: { ts: [3, 10], r: 4 },
      give: { res: { gold: [80, 130] } },
      flavor: 'A ring of standing stones, each the height of three men, older than the hills’ own names. On the longest day the shadows still fall exactly where they were meant to. Your seers learn to read the sky from it.' },
    dragonbones: { key: 'dragonbones', tier: 'big', name: 'The Dragon’s Grave', land: null, res: 'gold', w: 7, h: 3,
      base: 'grass',
      give: { res: { gold: [150, 240] } },
      flavor: 'A skull the size of a house, a spine that runs off into the grass, ribs that arch higher than a roof. The ground under it is still black. What it slept on was never carried away.' },
    leviathan: { key: 'leviathan', tier: 'big', name: 'The Leviathan Fall', land: null, res: 'food', w: 6, h: 2,
      base: 'grass', need: { ts: [2], r: 1 },
      give: { res: { food: [320, 480] } },
      flavor: 'A whale’s ribs arch out of the sand, bleached and picked clean, tall as a raised hall. The sea gave this up long before your people came, and the shallows round it teem with the fish that fed on it.' },
    kingsgate: { key: 'kingsgate', tier: 'big', name: 'The Gate of Kings', land: null, res: 'stone', w: 6, h: 2,
      base: 'grass',
      give: { bless: { id: 'master_builders', charges: 3 }, res: { stone: [120, 200] } },
      flavor: 'Two towers and the broken arch between them, a gate to a city that is gone. Its stones were laid by masters. Your masons walk home from it with their heads full of how it was done.' },

    /* ---------------- MEDIUM ---------------- */
    lonetower: { key: 'lonetower', tier: 'medium', name: 'The Lone Tower', land: null, res: 'stone', w: 2, h: 2,
      base: 'grass', wish: { ts: [3, 10], r: 3 },
      give: { chart: 14, res: { stone: [80, 140] } },
      flavor: 'A round tower, roofless, its stair spiraling up to open sky. From the top a watcher can see three days’ walk in any direction — and now your scouts have.' },
    ghostharbor: { key: 'ghostharbor', tier: 'medium', name: 'The Ghost Harbor', land: null, res: 'wood', w: 4, h: 2,
      base: 'grass', need: { ts: [2], r: 1 }, boatNear: 3,
      give: { boat: 'transport', res: { wood: [150, 250] } },
      flavor: 'A stone breakwater curves out into the water, the mooring rings still set fast. One boat lies sound in the old boathouse, as if someone meant to come back for it.' },
    drowned: { key: 'drowned', tier: 'medium', name: 'The Drowned Village', land: null, res: 'wood', w: 3, h: 2,
      base: 'water', shoreBeside: true, boatNear: 2,
      give: { boat: 'fishboat', res: { wood: [150, 240] } },
      flavor: 'Rows of black pilings break the surface in lines too straight for nature. One roof ridge still shows above the water. Nobody left in a hurry — the doors were shut, and one boat was left tied up.' },
    burnedhall: { key: 'burnedhall', tier: 'medium', name: 'The Burned Hall', land: null, res: 'wood', w: 3, h: 3,
      base: 'grass',
      give: { units: [{ kind: 'villager', n: 2 }] },
      flavor: 'A great house, reduced to a ring of charred posts round a hearthstone swept clean by the wind. Two of the people who lived here never left. They are glad of a new fire.' },
    buriedking: { key: 'buriedking', tier: 'medium', name: 'The Buried King', land: null, res: 'stone', w: 3, h: 2,
      base: 'grass',
      give: { res: { stone: [140, 220], gold: [30, 60] } },
      flavor: 'A marble king rises from the earth to his chest, one arm lifted, as if he were climbing out of his grave. The earth has had him for an age. The face is calm.' },
    springtemple: { key: 'springtemple', tier: 'medium', name: 'The Temple of the Spring', land: null, res: 'food', w: 3, h: 3,
      base: 'grass',
      give: { bless: { id: 'harvest_festival', days: 12 }, res: { food: [80, 140] } },
      flavor: 'A ring of slender columns round a spring that has never once run dry. Flowers grow in the cracks of its floor. Those who drink from it go home and find the fields kinder.' },
    barrow: { key: 'barrow', tier: 'medium', name: 'The Barrow of Kings', land: null, res: 'gold', w: 3, h: 2,
      base: 'grass',
      give: { units: [{ kind: 'defender', n: 3 }], res: { gold: [20, 40] } },
      flavor: 'A long grassy mound with a doorway of great stones. The bronze laid in with its kings was too good to leave in the dark: three of your people come out armed with it.' },
    cyclopean: { key: 'cyclopean', tier: 'medium', name: 'The Cyclopean Wall', land: null, res: 'stone', w: 4, h: 2,
      base: 'grass', wish: { ts: [10], r: 3 },
      give: { res: { stone: [280, 380] } },
      flavor: 'A wall runs over the ground, every block larger than a house, fitted without mortar so closely a knife finds no seam. Two stone lions guard a gate that leads nowhere.' },
    trackway: { key: 'trackway', tier: 'medium', name: 'The Bog Trackway', land: null, res: 'gold', w: 4, h: 1,
      base: 'grass', need: { ts: [2], r: 2 },
      give: { res: { gold: [60, 100] } },
      flavor: 'A timber road runs dead level across the mire, its joinery still tight. Beside it lie the offerings paid for safe crossing: shields, cups, a bronze cauldron. None of them were ever collected.' },
    fold: { key: 'fold', tier: 'medium', name: 'The Shepherd King’s Fold', land: null, res: 'food', w: 3, h: 2,
      base: 'grass',
      give: { herd: { kind: 'cow', n: 5 } },
      flavor: 'A great fold of dry stone, a carved ram on its gatepost. The wild cattle of the hills still come down to it at dusk, as if someone will be there to count them.' },

    /* ---------------- SMALL ---------------- */
    milestone: { key: 'milestone', tier: 'small', name: 'The Old Milestone', land: null, res: 'stone', w: 1, h: 1,
      base: 'grass',
      give: { chart: 10 },
      flavor: 'A carved stone post on a road that is no longer there. Its letters count the miles to a city whose name nobody can read. Its arrows still point true: your scouts follow them and see far.' },
    shrine: { key: 'shrine', tier: 'small', name: 'The Wayside Shrine', land: null, res: 'food', w: 1, h: 1,
      base: 'grass',
      give: { res: { food: [100, 170] } },
      flavor: 'A little stone shrine to a goddess with a sheaf in her arms. Someone still leaves offerings here — fresh bread, every time. Nobody has ever seen who.' },
    hoard: { key: 'hoard', tier: 'small', name: 'The Buried Hoard', land: null, res: 'gold', w: 1, h: 1,
      base: 'grass',
      give: { res: { gold: [50, 90] } },
      flavor: 'A cracked clay urn, turned up by roots, spilling coins with a stranger’s face on them. Buried in a hurry by someone who meant to come back.' },
    sword: { key: 'sword', tier: 'small', name: 'The Sword in the Stone', land: null, res: 'gold', w: 1, h: 1,
      base: 'grass',
      give: { units: [{ kind: 'elite', n: 1 }] },
      flavor: 'A sword driven to the hilt into a block of stone, bright as the day it was forged. Many tried it. The one who drew it walks home beside you, sword in hand.' },
    menhir: { key: 'menhir', tier: 'small', name: 'The Carved Menhir', land: null, res: 'stone', w: 1, h: 1,
      base: 'grass',
      give: { bless: { id: 'quick_hands', days: 6 }, res: { stone: [60, 100] } },
      flavor: 'A single standing stone, three times a man’s height, covered in spirals that seem to turn if you watch them. Those who touch it go home and work as if they had twice the hands.' },
    stonehead: { key: 'stonehead', tier: 'small', name: 'The Stone Head', land: null, res: 'stone', w: 2, h: 1,
      base: 'grass',
      give: { res: { stone: [120, 180] } },
      flavor: 'A great carved head, sunk to the chin in the turf, a helmeted face with blank eyes. The rest of the statue is somewhere underneath.' },
    well: { key: 'well', tier: 'small', name: 'The Old Well', land: null, res: 'food', w: 1, h: 1,
      base: 'grass',
      give: { units: [{ kind: 'villager', n: 1 }], res: { food: [60, 100] } },
      flavor: 'A mossy stone well with a rotted bucket, the water still sweet. A girl was drawing from it when your people came. She has nowhere else to be.' },
    chariot: { key: 'chariot', tier: 'small', name: 'The Bronze Chariot', land: null, res: 'gold', w: 2, h: 1,
      base: 'grass',
      give: { units: [{ kind: 'rider', n: 2 }] },
      flavor: 'A war chariot of bronze, green with age, overturned where it fell. The horses that pulled it are bones; their wild descendants graze nearby, and two of them let themselves be ridden.' },
    cairn: { key: 'cairn', tier: 'small', name: 'The Hunter’s Cairn', land: null, res: 'food', w: 1, h: 1,
      base: 'grass',
      give: { herd: { kind: 'deer', n: 4 } },
      flavor: 'A heap of stones crowned with antlers, the old hunters’ thanks to the herds. The deer still come to it. Tread softly and you will find them.' },
    tripod: { key: 'tripod', tier: 'small', name: 'The Oracle’s Tripod', land: null, res: 'gold', w: 1, h: 1,
      base: 'grass',
      give: { vision: 'rival' },
      flavor: 'A bronze tripod over a crack in the earth, breathing a thin smoke. Look into it and you see a hall that is not yours, its people at their work, as clear as day.' },
  },

  // the map's relics, the main one first
  list() { return [S.relic, S.relic2].filter(Boolean); },

  /* ---------------- placement (G.newGame, after the camps) ----------------
     Seeded off the MAP SEED through its own hash — zero draws from the run's
     RNG, so a relic on or off can never shift a card deal — and every probe
     comes from that one stream, so a seed always hides the same relics in
     the same places. */
  place(gen) {
    S.relic = null; S.relic2 = null;
    if (this.MAX_PER_MAP < 1) return null;
    const rng = mulberry32(hashSeed(String(S.seed == null ? '' : S.seed) + '::relic'));
    const land = (S.map && S.map.landform) || (gen && gen.landform) || null;
    const big = CFG.W >= 50;
    const main = this._pick(big ? ['big', 'medium', 'small'] : ['medium', 'small'], rng, land, null);
    if (main) S.relic = main;
    if (big && main) {
      const second = this._pick(['small'], rng, land, main);
      if (second) S.relic2 = second;
    }
    this.wantArt();
    return S.relic;
  },
  _pick(tiers, rng, land, away) {
    /* the order the kinds are tried in is a HASH of the seed and the kind,
       not a shuffle off the stream: the first few draws of seeds that differ
       by a letter came out alike, and three kinds won most of the worlds.
       The deep rings shrink with a smaller board (a 38-tile world has little
       ground twenty tiles from both halls, and only a lake's drowned village
       could ever be that far out). */
    const sd = String(S.seed == null ? '' : S.seed), f = Math.min(1, CFG.W / 55);
    for (const tier of tiers) {
      const pool = Object.values(this.DEFS).filter(d => d.tier === tier && (!d.land || d.land.indexOf(land) >= 0) &&
        (!away || d.key !== away.key));
      const ord = {};
      for (const d of pool) ord[d.key] = mulberry32(hashSeed(sd + '::relic::' + d.key) ^ 0x9e3779b9)();
      pool.sort((a, b) => ord[a.key] - ord[b.key]);
      for (const deep0 of this.DEEP[tier]) {
        const deep = deep0 * f;
        for (const def of pool) {
          const spot = this._site(def, rng, deep, away);
          if (spot) return { key: def.key, x: spot.x, y: spot.y, w: def.w, h: def.h, found: 0, amount: 0 };
        }
      }
    }
    return null;   // no worthy ground — this map simply keeps its secret elsewhere
  },
  _site(def, rng, deep, away) {
    const W = CFG.W, H = CFG.H, M = this.EDGE_MARGIN;
    const spanX = W - 2 * M - def.w, spanY = H - 2 * M - def.h;
    if (spanX < 1 || spanY < 1) return null;
    let best = null, bs = -1;
    for (let t = 0; t < 400; t++) {
      const x = M + ((rng() * spanX) | 0), y = M + ((rng() * spanY) | 0);
      if (away && Math.hypot(x + def.w / 2 - away.x - away.w / 2, y + def.h / 2 - away.y - away.h / 2) < this.APART) continue;
      const s = this._score(def, x, y, deep);
      if (s > bs) { bs = s; best = { x, y }; }
    }
    return bs >= 0 ? best : null;
  },
  // -1 = the ground refuses; otherwise a score (soft wishes + depth)
  _score(def, x, y, deep) {
    const terr = S.map.terrain, idx = MapGen.idx;
    const P0 = S.map.spawns.player, A0 = S.map.spawns.ai;
    const cx = x + def.w / 2, cy = y + def.h / 2;
    if (Math.hypot(cx - P0.x, cy - P0.y) < deep || Math.hypot(cx - A0.x, cy - A0.y) < deep) return -1;
    const baseT = def.base === 'water' ? T.WATER : T.GRASS;
    for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
      if (terr[idx(x + dx, y + dy)] !== baseT) return -1;
    }
    /* never on or beside a RESOURCE NODE — a relic must not read as claiming
       (or crowding) anything harvestable, and it never sits where a gold
       seam's works would rise around it */
    const NODE = { [T.FOREST]: 1, [T.HILLS]: 1, [T.FERTILE]: 1, [T.GOLDORE]: 1 };
    for (let dy = -1; dy <= def.h; dy++) for (let dx = -1; dx <= def.w; dx++) {
      const nx = x + dx, ny = y + dy;
      if (MapGen.inB(nx, ny) && NODE[terr[idx(nx, ny)]]) return -1;
    }
    /* …nor in a war band's yard, nor where a building stands */
    for (const b of S.buildings) {
      const sz = Bld.size(b);
      if (b.x < x + def.w + 2 && b.x + sz > x - 2 && b.y < y + def.h + 2 && b.y + sz > y - 2) return -1;
    }
    /* …and a tall relic never stands where its art would hang off the board:
       the rows above its footprint, as high as it rises, are on the board */
    const rise = this.riseTiles(def);
    if (y - rise < 1) return -1;
    const within = (ts, r) => {
      for (let dy = -r; dy < def.h + r; dy++) for (let dx = -r; dx < def.w + r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (MapGen.inB(nx, ny) && ts.indexOf(terr[idx(nx, ny)]) >= 0) return true;
      }
      return false;
    };
    if (def.need && !within(def.need.ts, def.need.r)) return -1;
    if (def.shoreBeside) {   // the drowned village stands off a real shore
      let land = false;
      for (let dy = -1; dy <= def.h && !land; dy++) for (let dx = -1; dx <= def.w; dx++) {
        const nx = x + dx, ny = y + dy;
        if (MapGen.inB(nx, ny) && terr[idx(nx, ny)] === T.GRASS) { land = true; break; }
      }
      if (!land) return -1;
    }
    /* never squatting a CHOKE: a land relic wants broadly open ground around
       it, so it can't visually sit astride the one narrow pass (it blocks
       nothing either way — this is about how the map reads) */
    if (def.base !== 'water') {
      let open = 0, all = 0;
      const R0 = 2;
      for (let dy = -R0; dy < def.h + R0; dy++) for (let dx = -R0; dx < def.w + R0; dx++) {
        const nx = x + dx, ny = y + dy;
        all++;
        if (MapGen.inB(nx, ny) && Path.passable(nx, ny)) open++;
      }
      if (open < all * 0.62) return -1;
    }
    let s = Math.min(Math.hypot(cx - P0.x, cy - P0.y), Math.hypot(cx - A0.x, cy - A0.y)) * 0.1;
    if (def.wish && within(def.wish.ts, def.wish.r)) s += 10;
    return s;
  },
  // how many tiles a relic's art rises above its footprint (from its art, else its size)
  /* measured off the shipped art (its height in tiles over the footprint,
     rounded up) — placement runs before any picture is fetched */
  RISE: { aqueduct: 3, fallen: 2, sentinels: 4, lostcity: 2, amphitheater: 2, acropolis: 2,
    starcircle: 1, dragonbones: 1, leviathan: 1, kingsgate: 4, lonetower: 2, ghostharbor: 2,
    drowned: 0, burnedhall: 0, buriedking: 1, springtemple: 1, barrow: 1, cyclopean: 1,
    trackway: 1, fold: 1, milestone: 0, shrine: 1, hoard: 0, sword: 1, menhir: 2,
    stonehead: 1, well: 1, chariot: 1, cairn: 1, tripod: 1 },
  riseTiles(def) {
    const img = window.Assets && Assets.relicArt && Assets.relicArt[def.key];
    const art = img && img.width ? Math.max(0, Math.ceil(def.w * img.height / img.width - def.h - 0.001)) : 0;
    return Math.max(art, this.RISE[def.key] || 0);
  },
  // ask for the art of the relics this world hides (never at boot)
  wantArt() {
    if (!window.Assets || !Assets.wantRelic) return;
    for (const r of this.list()) Assets.wantRelic(r.key);
  },

  /* ---------------- discovery (G.updateVisibility) ----------------
     The reward is rolled on ONE draw: the run's RNG (G.rand) — the find of
     a hand that walked there — or the `roll` a card's light passes (Scout's
     Fire charting a ring the relic lies in, js/deckfx-rival.js), which is
     Math.random: NO CARD DRAWS THE RUN'S RNG. Everything else the find does
     (where a soldier steps out, which way a deer faces) draws no RNG of the
     run's at all. */
  checkDiscovery(roll) {
    if (this.MAX_PER_MAP < 1) return;
    if (window.Screens && Screens._demo) return;      // the title demo does not go treasure-hunting
    if (G.freeVis) return;                            // a dev x-ray is not exploration
    for (const r of this.list()) {
      if (r.found) continue;
      /* a relic placed with `sight` (a journey world, whose map opens revealed —
         Scenarios.populate) is found when one of the clan SEES it, not when its
         tile is merely charted */
      const expl = r.sight ? (G.vis || []) : S.map.explored, idx = MapGen.idx;
      let seen = false;
      for (let dy = 0; dy < r.h && !seen; dy++) for (let dx = 0; dx < r.w; dx++)
        if (expl[idx(r.x + dx, r.y + dy)]) { seen = true; break; }
      if (seen) this.grant(r, roll);
    }
  },
  grant(r, roll) {
    const def = this.DEFS[r.key] || {};
    const give = def.give || { res: { [def.res || 'stone']: this.REWARD[def.res] || [50, 150] } };
    const u = roll ? roll() : G.rand();
    const got = [];
    let first = 0;
    r.found = S.day || 1;
    // a card's blessing, cast on the spot — where cards are not, its goods instead
    let blessed = false;
    if (give.bless) blessed = this._bless(give.bless, got);
    // goods: one roll, spread over the goods it holds
    const res = Object.assign({}, give.res || {});
    if (give.bless && !blessed && !Object.keys(res).length) res.gold = [40, 80];
    let k = 0;
    for (const good of Object.keys(res)) {
      const [lo, hi] = res[good];
      const amt = lo + Math.floor(((u + k * 0.6180339) % 1) * (hi - lo + 1));
      S.res[good] = (S.res[good] || 0) + amt;
      if (!k) first = amt;
      got.push('+' + amt + ' ' + good);
      k++;
    }
    r.amount = first;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    if (give.units) for (const g of give.units) {
      const n = this._spawn(g.kind, 'P', g.n, cx, cy);
      if (n) got.push(n + ' ' + (n === 1 ? (CFG.UNITS[g.kind].name || g.kind).toLowerCase() : this._plural(g.kind)) + ' join you');
    }
    if (give.herd) {
      const n = this._spawn(give.herd.kind, 'W', give.herd.n, cx, cy);
      if (n) got.push('a herd of ' + n + ' ' + this._plural(give.herd.kind) + ' nearby');
    }
    if (give.boat) {
      const n = this._boat(give.boat, r);
      if (n) got.push('a ' + (CFG.UNITS[give.boat].name || give.boat).toLowerCase() + ' of your own');
    }
    if (give.chart) {
      if (G.reveal) G.reveal(Math.round(cx), Math.round(cy), give.chart);
      got.push('the land round it charted');
    }
    if (give.vision === 'rival') {
      const tc = Bld.tcOf && Bld.tcOf('A');
      if (tc && G.reveal) {
        G.reveal(Math.round(Bld.cx(tc)), Math.round(Bld.cy(tc)), 7);
        got.push('a vision of the rival’s hall');
      } else { S.res.gold = (S.res.gold || 0) + 50; got.push('+50 gold'); }
    }
    r.got = got.join(', ');
    if (window.R && R.startBondSpark) {
      R.startBondSpark(cx - 0.5, cy - 0.5);
      if (got.length) R.float(cx, cy - 0.6, got[0], '#ffe9a3');
    }
    // a journey world's guide says the find herself (Prologue's 'relic' aside): one voice
    const said = `✨ ${def.name} — ${r.got || 'found'}`;
    if (typeof UI !== 'undefined' && UI.toast && !(window.Prologue && Prologue.quiet && Prologue.quiet(said))) UI.toast(said, 'note', 7000);
    G.log(`✨ ${def.name} found — ${r.got || 'its secret kept'}`, true);
  },
  _plural(kind) {
    const nm = ((CFG.UNITS[kind] && CFG.UNITS[kind].name) || kind).toLowerCase();
    if (typeof UI !== 'undefined' && UI.plural) return UI.plural(nm).toLowerCase();
    return /s$/.test(nm) ? nm : nm + 's';
  },
  // out of the ruins, one to a tile on open ground near the relic
  _spawn(kind, owner, n, cx, cy) {
    if (!CFG.UNITS[kind] || typeof Units === 'undefined' || !Units.spawn) return 0;
    const taken = new Set();
    let made = 0;
    for (let i = 0; i < n; i++) {
      const spot = MapGen.findNear(Math.round(cx), Math.round(cy + 0.5), 7, (x, y) =>
        !taken.has(x + ',' + y) && MapGen.onBoard(x, y) && Path.passable(x, y, owner) && !Bld.at(x, y));
      if (!spot) break;
      taken.add(spot.x + ',' + spot.y);
      const u = Units.spawn(kind, owner, spot.x, spot.y, owner === 'P' ? { card: true } : {});
      if (u) made++;
    }
    return made;
  },
  // a hull of the player's, on the nearest water that floats it
  _boat(kind, r) {
    if (!CFG.UNITS[kind] || typeof Units === 'undefined' || !Units.spawn) return 0;
    const spot = MapGen.findNear(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2), 8, (x, y) =>
      MapGen.onBoard(x, y) && Path.passable(x, y, 'P', 'water') && !Bld.at(x, y));
    if (!spot) return 0;
    return Units.spawn(kind, 'P', spot.x, spot.y, { card: true }) ? 1 : 0;
  },
  // a card's blessing, cast at the find: a timed card's run, or charges in hand
  _bless(b, got) {
    try {
      if (!window.Deck || !Deck.on || !Deck.on() || !Deck.card || !Deck.card(b.id)) return false;
      const name = Deck.card(b.id).name || b.id;
      if (b.charges) {
        const run = Deck.run();
        run.charges[b.id] = (run.charges[b.id] | 0) + b.charges;
        const fx = Deck.FX && Deck.FX[b.id];
        if (fx && fx.syncTab) fx.syncTab(true);
        got.push(name + ' ×' + b.charges);
        return true;
      }
      if (!Deck.addTimed) return false;
      Deck.addTimed(b.id, b.days);
      got.push(name + ' for ' + b.days + ' days');
      return true;
    } catch (e) { return false; }
  },

  // is a FOUND relic under this tile? (the inspect tap — never before discovery)
  hitAt(x, y) { return this.which(x, y) >= 0; },
  which(x, y) {
    const L = [S.relic, S.relic2];
    for (let i = 0; i < 2; i++) {
      const r = L[i];
      if (r && r.found && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
    }
    return -1;
  },
  at(i) { return i === 1 ? S.relic2 : S.relic; },

  /* ---------------- rendering (render.js hooks) ---------------- */
  art(key) {
    const hand = window.Assets && Assets.relicArt && Assets.relicArt[key];
    return hand || this._placeholder(this.DEFS[key]);
  },
  _ph: {},
  /* the 404 stand-in: worked pale stones half-sunk in a ragged patch of old
     ground, lichen creeping back over them. Drawn once per relic at the
     world's own 32px-per-tile density; hand art replaces it file by file. */
  _placeholder(def) {
    if (!def) return document.createElement('canvas');
    if (this._ph[def.key]) return this._ph[def.key];
    const s = 32, c = document.createElement('canvas');
    c.width = def.w * s; c.height = def.h * s;
    const q = c.getContext('2d');
    // MASK TO POSITIVE: hashSeed can exceed 2^31, and ART.rng's `seed|0`
    // would wrap it negative — a Park-Miller stream below zero paints nothing
    const rr = ART.rng((hashSeed(def.key + '::ph') & 0x7fffffff) || 1);
    for (let i = 0; i < def.w * def.h * 34; i++) {
      const a = rr() * Math.PI * 2, d = Math.pow(rr(), 0.55);
      const px = c.width / 2 + Math.cos(a) * d * (c.width * 0.46);
      const py = c.height / 2 + Math.sin(a) * d * (c.height * 0.40);
      q.globalAlpha = 0.5 - d * 0.3;
      q.fillStyle = rr() < 0.5 ? '#4a3c26' : '#5c4a2e';
      q.fillRect(px | 0, py | 0, 2, 1);
    }
    q.globalAlpha = 1;
    const ST = ART.PALETTE.stone, GR = ART.PALETTE.grass;
    const n = def.w * def.h * 3 + 3;
    for (let i = 0; i < n; i++) {
      const bw = 4 + ((rr() * 6) | 0), bh = 3 + ((rr() * 3) | 0);
      const px = 2 + ((rr() * (c.width - bw - 4)) | 0);
      const py = 2 + ((rr() * (c.height - bh - 4)) | 0);
      q.fillStyle = '#241d15'; q.fillRect(px - 1, py + 1, bw + 2, bh + 1);
      q.fillStyle = ST[2]; q.fillRect(px, py, bw, bh);
      q.fillStyle = ST[3]; q.fillRect(px, py, bw, 1);
      q.fillStyle = ST[1]; q.fillRect(px, py + bh - 1, bw, 1);
      if (rr() < 0.6) { q.fillStyle = GR[2]; q.fillRect(px + ((rr() * bw) | 0), py + ((rr() * bh) | 0), 2, 1); }
    }
    this._ph[def.key] = c;
    return c;
  },
  // where a relic's art lands in the world, and whether the player knows it is there
  _view(r) {
    const TL = CFG.TILE, expl = S.map.explored, idx = MapGen.idx;
    let anyE = false, anyV = false;
    for (let dy = 0; dy < r.h; dy++) for (let dx = 0; dx < r.w; dx++) {
      const i = idx(r.x + dx, r.y + dy);
      if (expl[i]) anyE = true;
      if (G.vis && G.vis[i]) anyV = true;
    }
    if (!anyE) return null;
    const img = this.art(r.key);
    if (!img || !img.width) return null;
    const dw = r.w * TL, dh = dw * (img.height / img.width);
    return { img, x: r.x * TL, y: (r.y + r.h) * TL - dh, w: dw, h: dh, top: r.y * TL, vis: anyV };
  },
  _blit(g, v, y0, y1) {
    // the source rows that land between world y0 and y1
    const sy0 = Math.max(0, (y0 - v.y) / v.h * v.img.height), sy1 = Math.min(v.img.height, (y1 - v.y) / v.h * v.img.height);
    if (sy1 <= sy0) return;
    if (!v.vis) g.globalAlpha = 0.6;   // remembered, not watched — ghosted like a building
    g.drawImage(v.img, 0, sy0, v.img.width, sy1 - sy0, v.x, v.y + sy0 / v.img.height * v.h, v.w, (sy1 - sy0) / v.img.height * v.h);
    g.globalAlpha = 1;
  },
  /* drawn after the terrain cache + formation layer, before buildings: the
     part of a relic standing ON its footprint lies in the land under
     everything that moves. Fog does the rest — remembered ground dims it,
     unexplored ground has nothing drawn at all. */
  draw(g) {
    if (this.MAX_PER_MAP < 1) return;
    this._up = [];
    for (const r of this.list()) {
      const v = this._view(r);
      if (!v) continue;
      this._blit(g, v, v.top, v.y + v.h);
      if (v.y < v.top) this._up.push({ v, row: r.y });
    }
    this._up.sort((a, b) => a.row - b.row);
    this._upI = 0;
  },
  /* …and what RISES above the footprint is drawn in the unit pass, like a
     mountain strip: once the units north of its footprint are drawn (they
     stand behind it), before those on it or south of it. R.draw calls this
     with each unit's feet, then with Infinity. */
  drawUpper(g, uptoY) {
    const up = this._up;
    if (!up) return;
    while (this._upI < up.length && up[this._upI].row <= uptoY) {
      const { v } = up[this._upI++];
      this._blit(g, v, v.y, v.top);
    }
  },
  // a discovered relic is a LANDMARK: a small gold pip on the minimap
  drawMini(g) {
    for (const r of this.list()) {
      if (!r.found) continue;
      g.fillStyle = '#ffe9a3';
      g.fillRect(r.x * 2 - 1, r.y * 2 - 1, 4, 4);
      g.fillStyle = '#b98a2e';
      g.fillRect(r.x * 2, r.y * 2, 2, 2);
    }
  },
};

// classic-script global, same deal as every other module here
window.Relics = Relics;
