"use strict";
/* Game state, main loop, day ticks, win/loss, save/load, boot. */

var S = null;   // the whole game state — plain data, JSON-serializable

const G = {
  lastT: 0,

  // seeded runtime RNG (state lives in S so saves stay coherent)
  rand() {
    S.rngState = (S.rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(S.rngState ^ (S.rngState >>> 15), 1 | S.rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },

  modeCfg() { return CFG.MODES[S && S.mode] || CFG.MODES.moderate; },

  // game-start guarantee: the ground under a founding Town Center is made
  // buildable whatever the map rolled there — both tribes must always stand up
  clearFootprint(x, y, key) {
    const s = Bld.size(key);
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
      const i = MapGen.idx(x + dx, y + dy);
      if (!Bld.tileFree(x + dx, y + dy)) {
        S.map.terrain[i] = T.GRASS;
        if (S.map.resAmount) S.map.resAmount[i] = 0;
        S.map.seenTerrain[i] = T.GRASS;
      }
    }
  },

  /* ---- VARIABLE OPENINGS: the player's start package, rolled per game ----
     Weighted tendencies inside CFG.OPENING's bands — anti-correlated wealth
     (rich in one thing, lean in another), leaning AGAINST the map's scarce
     resource, rare extras, and a hard clamp so no roll is unwinnable. */
  rollStart(gen, mode, sp) {
    const O = CFG.OPENING;
    const keys = ['food', 'wood', 'stone', 'gold'];
    // villagers: band by difficulty, weighted toward the middle
    const [vLo, vHi] = O.villagers[CFG.baseMode(mode)] || O.villagers.moderate;
    let villagers = vLo + Math.round(((G.rand() + G.rand()) / 2) * (vHi - vLo));
    // resources: one axis runs rich, one runs lean — never all-high or all-low
    const rich = keys[(G.rand() * 4) | 0];
    let poor = keys[(G.rand() * 4) | 0];
    while (poor === rich) poor = keys[(G.rand() * 4) | 0];
    const res = {};
    for (const k of keys) {
      const [lo, hi] = O.res[k];
      const t = k === rich ? 0.62 + G.rand() * 0.38
        : k === poor ? G.rand() * 0.35
        : 0.2 + G.rand() * 0.6;
      res[k] = Math.round(lo + t * (hi - lo));
    }
    // lean AGAINST the map: the scarce resource gets a head start back
    if (res[gen.scarce] !== undefined) res[gen.scarce] += O.scarceLean;
    // a profile may start richer (a mode's startResMult) — no draw moves
    const srm = (CFG.MODES[mode] || {}).startResMult;
    if (srm > 0 && srm !== 1) for (const k of keys) res[k] = Math.round(res[k] * srm);
    // a dry start (no water within reach) carries extra food
    let nearWater = false;
    sp = sp || gen.spawns.player;   // ORIGIN CARDS: the rival rolls a package too
    for (let dy = -8; dy <= 8 && !nearWater; dy++) for (let dx = -8; dx <= 8; dx++) {
      const x = sp.x + dx, y = sp.y + dy;
      if (MapGen.inB(x, y) && gen.terrain[MapGen.idx(x, y)] === T.WATER) { nearWater = true; break; }
    }
    if (!nearWater) res.food += O.dryLean;
    // extras: low odds each, almost never two
    const extras = [];
    for (const ex of O.extras) {
      if (G.rand() >= ex.p) continue;
      if (extras.length === 0) extras.push(ex.key);
      else if (extras.length === 1 && G.rand() < 0.2) extras.push(ex.key);
    }
    // CLAMP 1: the scarce pocket must be HARVESTABLE on foot — a flooded open
    // tile sitting next to it (the scarce terrain itself is now impassable, so
    // "reached" means "reachable to stand beside and work"). Else the package
    // carries the difference (a soft nudge, never a dead map).
    const scarceTerr = { wood: T.FOREST, stone: T.HILLS, food: T.FERTILE }[gen.scarce];
    let scarceReached = false;
    {
      const blocks = tt => tt === T.WATER || tt === T.MOUNTAIN ||
        tt === T.FOREST || tt === T.HILLS || tt === T.FERTILE;
      const seen = new Uint8Array(CFG.W * CFG.H);
      const q = [MapGen.idx(sp.x, sp.y)];
      seen[q[0]] = 1;
      let head = 0;
      while (head < q.length && !scarceReached) {
        const cur = q[head++], cx = cur % CFG.W, cy = (cur / CFG.W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (!MapGen.inB(nx, ny)) continue;
          const ni = MapGen.idx(nx, ny);
          const tt = gen.terrain[ni];
          if (tt === scarceTerr) { scarceReached = true; break; }   // adjacent → harvestable
          if (seen[ni] || blocks(tt)) continue;                     // don't flood through obstacles
          seen[ni] = 1; q.push(ni);
        }
      }
      if (!scarceReached) res[gen.scarce] = (res[gen.scarce] || 0) + 60;
    }
    // CLAMP 2: a minimum effective economy — nudge the weakest axis up
    const econOf = () => res.food + res.wood + 0.8 * res.stone + 0.5 * res.gold +
      villagers * 90 + extras.length * 70;
    let nudged = false;
    if (econOf() < O.minEcon) {
      nudged = true;
      if (villagers < vHi) villagers++;
      if (econOf() < O.minEcon) res.food += Math.round(O.minEcon - econOf());
    }
    // arcade: a lean start is worth points at the end (see Score.compute)
    const B = CFG.START_RES;
    const baseline = B.food + B.wood + 0.8 * B.stone + 0.5 * B.gold + CFG.START_VILLAGERS * 90;
    const originBonus = Math.min(300, Math.max(0, Math.round((baseline - econOf()) / 20) * 10));
    // the one-line village origin, so the roll is legible
    const RICH = { food: 'well-fed', wood: 'timber-rich', stone: 'stone-laden', gold: 'gold-heavy' };
    const POOR = { food: 'hungry', wood: 'timber-poor', stone: 'stone-poor', gold: 'penniless' };
    const CREW = villagers <= 1 ? 'A lone family arrives' : villagers === 2 ? 'A small band arrives'
      : villagers >= 4 ? 'A strong caravan arrives' : 'Your people arrive';
    const EXTRA = { defender: ' — an old spearman walks with them', scout: ' — a rider scouts ahead',
      building: ' — earlier settlers left a workplace standing', cache: ' — and the land nearby is unusually rich' };
    const origin = `${CREW} ${RICH[rich]} but ${POOR[poor]}` +
      extras.map(e => EXTRA[e] || '').join('') + '.';
    return { villagers, res, extras, rich, poor, origin, originBonus,
             econ: Math.round(econOf()), nudged, scarceReached, nearWater };
  },

  // a test build's page (CLAUDE.md, THE TEST BUILD): the sandbox's one question
  testPage() {
    return !!(CFG.TEST_PAGE && typeof Backend !== 'undefined' && Backend.testSlot && Backend.testSlot());
  },

  newGame(seed, modeKey, sizeKey, persona, tunic) {
    // nothing painted while the world is being assembled (R.holdTerrain)
    R.holdTerrain();
    /* …and no unit or yard asks for its strips while it is (Assets._wantOk):
       the founding asks for its own world once it is built, below. A frame
       clears it too (G.frame), so a founding that throws never leaves it set. */
    this._founding = true;
    /* THE PROLOGUE'S WORLDS (js/scenarios.js): an authored world rides
       G._scenario for exactly this founding (Scenarios.found). Its rules over
       CFG come off first, whoever founds next — the scenario puts its own
       back below, once S exists. */
    if (window.Scenarios && Scenarios.restore) Scenarios.restore();
    const sc = (window.Scenarios && this._scenario) || null;
    // the crash net's cadence counts from THIS world: a second game in one
    // sitting saved nothing until it passed the last one's day (finished-run-continue §6)
    if (window.Backend) Backend._lastAutosaveDay = 0;
    // a new world is never the old run: its id comes from _enterNow's
    // run_start, or G.end names it (Backend.legacyRunId) — never a leftover
    // from a save loaded before it (tests/telemetry.mjs §5)
    if (window.Backend) Backend.runId = null;
    // …and its errors are its own: the recorder's tally starts again
    // (Feedback.runErrs, read by runReport — the dashboard's error count) —
    // but never for the title's demo world, which is nobody's run: a game
    // left for the menu and Continued keeps its count (tests/telemetry.mjs §6)
    if (!(window.Screens && Screens._demo)) this.resetErrs(null);
    const mode = CFG.MODES[modeKey] ? modeKey : 'moderate';
    const size = CFG.SIZES[sizeKey] ? sizeKey : 'medium';
    CFG.W = CFG.H = CFG.SIZES[size];
    const gen = sc ? Scenarios.gen(sc) : MapGen.generate(seed, mode);
    // village tunic colours — your people vs the rival's, at a glance. The rival
    // always takes a contrasting colour so the two never blur together.
    const pTunic = (Sprites.villager && Sprites.villager[tunic]) ? tunic : 'blue';
    const aTunic = pTunic === 'red' ? 'yellow' : 'red';
    // pre-build both sides' military sprite sets now so the first soldier on
    // screen never causes a mid-game hitch
    if (Sprites.militaryFor) { Sprites.militaryFor(pTunic); Sprites.militaryFor(aTunic); }
    S = {
      seed: String(seed),
      mode,
      sizeKey: size,
      tunic: { P: pTunic, A: aTunic },
      rngState: hashSeed(String(seed)) | 0,
      day: 1, dayT: 0,
      paused: false, over: null,
      played: false,                        // has the playing screen ever shown this world (Screens.show)
      runId: null,                          // analytics: the run_start's id, so a CONTINUED save ends the same run
      scenario: null,                       // THE PROLOGUE: the authored world this run plays (js/scenarios.js), else null
      allow: null,                          // …its build menu (keys shown; hidden, never greyed) — null: the whole menu
      allowNew: null,                       // …and the keys just unlocked, worn as "new" until tapped
      pro: null,                            // …and where the Elder's script stands (js/prologue.js)
      res: Object.assign({}, CFG.START_RES),
      wallLevel: 1,                         // village-wide fortification tier (all walls & gates)
      wonder: null,                         // this run's ANCIENT WONDER key (set by G.setWonder, below)
      nextDeath: 0,                         // the day the next villager goes (tests/mortality.mjs)
      map: {
        W: CFG.W, H: CFG.H,
        terrain: gen.terrain,
        resAmount: gen.resAmount,
        resMax: gen.resMax,                 // what each tile held when the world was made
        fishStocked: true,                  // water tiles carry fish from generation
        // THE TERRACES (js/tiers.js): the tier of every tile (0 the base), and whether
        // this world was founded with them — a flat world carries zeros and false
        elev: typeof Tiers !== 'undefined' ? Tiers.wrap(gen.elev || new Uint8Array(CFG.W * CFG.H)) : (gen.elev || new Uint8Array(CFG.W * CFG.H)),
        tiered: !!gen.elev,
        crags: gen.crags || [],             // the small mountains on the high ground: {k, v, x, y, w, h, rim} (js/crags.js)

        scarce: gen.scarce,
        landform: gen.landform,
        variant: gen.variant,               // the landform's rolled face (MapGen.VARIANTS)
        worldName: gen.worldName,           // "Highlands · Karst" — the draft + pause screens show it
        decay: {},                          // idx -> day the depleted/ruined tile regrows to grass
        fishBack: {},                       // idx -> day a fished-out shoal restocks (tests/fishery.mjs)
        hunted: {},                         // idx -> day an animal fell here (a lodge's ground)
        wear: {},                           // idx -> [distinct days crossed on a work trip, last day] (worn paths)
        workedBy: {},                       // idx -> 'P'|'A' whose hands spent this tile (tests/worked-ground.mjs)
        reclaimed: {},                      // idx -> 1 where a sapper filled water into land (never counts as shore again)
        explored: new Array(CFG.W * CFG.H).fill(0),
        seenTerrain: gen.terrain.slice(),   // what the player last saw, per tile
        seenB: {},                          // last-seen buildings: idx -> {key, level, owner}
        bridge: new Array(CFG.W * CFG.H).fill(0),   // sapper bridges: 1 where a standing bridge crosses water/moat
        spawns: gen.spawns,
      },
      buildings: [], units: [],
      bridges: [],                          // {x,y,owner,hp,maxhp} — attackable crossings (Sapper tier 2)
      barbBands: {},                        // pressing war bands' reinforcements: id → {style,left,x,y,tribe,disp,scale,day} (CFG.BARB_BANDS)
      buildQueue: [],                       // the player's works waiting for a builder, first come first served (Bld.serveQueue)
      ruins: [],                            // what a razed building left, drawn on its rubble: {x,y,sz,c,v,m,day} — a picture only (js/ruins.js)
      ashes: [],                            // burned-down buildings: {x,y,sz,key,lv,day} — unbuildable for CFG.ASH_DAYS (tests/burn-down.mjs)
      corpses: [],                          // fallen game: {x,y,kind,day} — carcass then skeleton, the lodge-ground cue (tests/wild-life.mjs)
      garrison: [],                         // villagers sheltered inside the Town Center
      levy: false,                          // the village under arms (tests/levy.mjs)
      homesteads: {},                       // bonds already CELEBRATED: houseId -> farmId (the bonus itself is derived — tests/homestead.mjs)
      scarce: gen.scarce || null,           // the map's lean resource — both tribes plan around it
      armies: {},                           // saved war parties: slot (1-3) → [unit ids] (see UI.saveArmy)
      reprieveUsed: false,                  // the one-time "two survivors emerge" reprieve (competitive modes)
      breachedP: false,                     // set when the player loses a building to enemy fire — gates the positive specials
      collapse: false,                      // player's clan is finished — barbarians push the hall (Moderate/Hard)
      playtime: 0,                          // unpaused seconds, for save metadata
      // run stats — the raw material of the arcade score (js/score.js)
      stats: { trained: 0, razed: 0, gathered: 0, kills: 0, built: 0,
               walls: 0, upgrades: 0, peakPop: 0, krakenSlain: 0, dragonSeen: 0, originBonus: 0,
               sonsAnswered: 0, cacheDug: 0, winterEndured: 0, plagueEndured: 0, eclipseEndured: 0, wildfireEndured: 0, migrationTaken: 0, starfallClaimed: 0, strifeSeen: 0,
               // THE DEEDS (Deck.deeds — a defeat earns a card for a real fight):
               // what the PLAYER'S OWN HAND did, where the score's tallies credit
               // the world too — a villager's hand-gathering (never a boat an
               // origin card set fishing) and the enemy works the player's own
               // soldiers pulled down (never a camp the rival burned), and the
               // kills their EXPLICIT attack orders made (never a tower's, never
               // a Defend stance's) — plus the DAYS the player gave an order on
               // (G.noteAct): a fight is engagement over time, never one burst
               handGathered: 0, handRazed: 0, handKills: 0, actDays: 0, actDay: 0,
               // THE FIRST MINUTE (PX-49, G.runReport): the play-clock second of
               // the run's first order (G.noteAct) — null until it happens
               firstActS: null },
      nextId: 1,
      wave: { next: CFG.MODES[mode].waveFirst, count: 0, lastDay: 0 },
      // THE CALM TRUCE (tests/calm-peace.mjs): true while neither tribe may
      // auto-engage the other; broken for good by the player's first attack
      peace: !!CFG.MODES[mode].peace,
      peakTown: { P: 0, A: 0 },
      workLost: { P: [], A: [] },  // the ease's loss ledger (G.noteWorkLost)
      eased: { P: false, A: false },             // biggest each town ever stood (G.barbEase)
      ai: null,
      boons: { P: {}, A: {} },   // ORIGIN CARDS: each side's kept-card modifiers
      deck: { played: [], fx: [], charges: {} },   // THE CARD SYSTEM (js/deck.js): cards played this run, live timers, charges
      log: [],
    };
    Bld._block = null;
    this._freshRun = true;   // analytics: this world was founded, not loaded (Screens._enterNow logs it)
    this._marvel = false; clearTimeout(this._marvelT); this._marvelEnd = null;
    clearTimeout(this._fallT); this._fallT = 0; this._fallEnd = null;   // …and a hall's held fall
    this._dying = null;
    this._easeC = null;    // the ease day-cache must not leak across runs (day numbers collide)    // …and no announced death is left pending
    this._easeC = null;    // the ease day-cache must not leak across runs (day numbers collide)
    S.nextDeath = S.day + this.rollDeathGap();   // the first villager's day, rolled now
    // which ANCIENT WONDER this run may raise — hashed off the seed, so it
    // never disturbs the run's own RNG sequence (see G.rollWonder)
    this.setWonder(this.rollWonder(seed).key);
    if (sc) Scenarios.apply(sc.id);   // its rules over CFG, for as long as this world is live
    const p = gen.spawns.player;
    G.clearFootprint(p.x, p.y, 'tc');
    Bld.place('P', 'tc', p.x, p.y, { free: true, instant: true });
    this.reveal(p.x, p.y, 6);
    // VARIABLE OPENINGS: roll the start package (seeded — a seed reproduces it)
    const pk = this.rollStart(gen, mode, gen.spawns.player);
    S.stats.originBonus = pk.originBonus;
    S.origin = pk.origin;
    if (!sc) {
      S.res = pk.res;
      // THE TEST PAGE IS A SANDBOX (CFG.TEST_PAGE): a run founded on a test
      // build starts with plenty of every good, so every storey and upgrade can
      // be tried at once. Never the live site (Backend.testSlot answers no
      // there), never the title's demo world, and no RNG is drawn for it.
      // (Never a prologue world either: it is played as a new player plays it.)
      if (this.testPage() && !(typeof Screens !== 'undefined' && Screens._demo))
        for (const k of ['food', 'wood', 'stone', 'gold']) S.res[k] = Math.max(S.res[k] || 0, CFG.TEST_PAGE.res);
      for (let i = 0; i < pk.villagers; i++)
        Units.spawn('villager', 'P', p.x - 1 + (i % 4), p.y + 2 + (i / 4 | 0));
      for (const ex of pk.extras) this.applyStartExtra(ex, p, gen);
    }
    // the rival rolls its own package (same bands), then ORIGIN CARDS deals
    // both hands: the rival keeps a card at once (the card IS its persona);
    // the player's hand waits in S.draft for the draft screen / Cards.pick
    const pkA = this.rollStart(gen, mode, gen.spawns.ai);
    // an authored world puts down its own people, buildings, animals and
    // relic, and seats the rival itself (Scenarios.populate)
    if (sc) Scenarios.populate(sc, p, pkA);
    else AI.init(gen.spawns.ai, pkA);
    /* A PROFILE MAY SHOW WHERE THE RIVAL LIVES (CFG.MODES.prologue_3
       .revealRival): its hall's ground is charted and the hall remembered,
       so the road to "raze their hall" is on the map from day one */
    if ((CFG.MODES[mode] || {}).revealRival) {
      const rt = Bld.tcOf('A'), rr = CFG.MODES[mode].revealRival;
      if (rt) {
        // a number is the radius charted (game 3 shows the rival's walled town whole); true, the hall's ground
        const rad = typeof rr === 'number' ? rr : 3;
        this.reveal(rt.x + 1, rt.y + 1, rad);
        if (S.map.seenB) for (const b of S.buildings) {
          if (b.owner !== 'A' || (b !== rt && Math.hypot(b.x - rt.x, b.y - rt.y) > rad)) continue;
          S.map.seenB[MapGen.idx(b.x, b.y)] = { key: b.key, level: b.level, owner: b.owner, tribe: b.tribe };
        }
      }
    }
    Cards.deal(pk, pkA, persona);
    // a prologue world that deals no origin cards answers its draft at once
    if (sc && !sc.draft) Scenarios.closeDraft();
    S.opening = { player: pk,
      rival: { villagers: pkA.villagers, res: pkA.res, rich: pkA.rich, poor: pkA.poor,
               econ: pkA.econ, card: S.draft.rival.pick.key } };
    if (window.DEBUG_OPENINGS)
      console.log('[openings]', JSON.stringify(S.opening), '[draft]', JSON.stringify(S.draft));
    /* THE BARBARIAN CAMPS (tests/raider-camps.mjs). MapGen marked the ground;
       the camps themselves go down here as BUILDINGS owned by 'R' — hostile
       to both tribes, and burnable. Each is manned at once, so the wild
       country is dangerous from day one and a lone villager sent across the
       map is a villager sent past somebody's spears. */
    this.plantTribalCamps(gen.spawns.camps || []);
    if (!sc) {
      // …and the wild country hides ONE thing worth stumbling on (js/relics.js —
      // reads the finished map, writes nothing to it, seeded off the map seed)
      if (window.Relics) Relics.place(gen);
      // …and a band within reach of EACH seat, so both sides start with a hunt
      // they could go and make (a lodge needs a killing ground — CFG.START_RESOURCE)
      {
        // the home ground is thin on game (CFG.WILD_HOME): 30% of the band, never none
        const g = (CFG.START_RESOURCE || {}).game || 4, keep = (CFG.WILD_HOME || {}).keep;
        for (const s of [gen.spawns.player, gen.spawns.ai]) Units.seedGameNear(s.x, s.y, g, keep);
      }
      Units.spawnHerd('deer', 8);
      Units.spawnHerd('cow', 8);
    }
    /* SPECIAL EVENTS — one roll for the whole game (CFG.SPECIALS,
       tests/specials.mjs): at most ONE event, `chance` of games get any, and
       the pick is WEIGHTED over the events this map can actually stage
       (G.specialElig — generation facts only, no draws). THE ROLL DRAWS THE
       SAME THREE NUMBERS WHATEVER IT ROLLS: the old roll drew one number for
       "nothing" and three for "something", so every later roll of the run
       (the start package, the cards) re-dealt depending on the outcome — the
       very thing G.rollWonder's comment warns against. The rolled event's own
       machinery arms; everything else stays cold. New events join the pool
       and gate on S.special the same way. */
    {
      const SP = CFG.SPECIALS, KR = CFG.KRAKEN;
      const u0 = G.rand(), u1 = G.rand(), u2 = G.rand();
      // (a prologue world rolls no event: its clock is its lesson's)
      S.special = sc ? null : this.pickSpecial(mode, u0, u1);
      S.specialDay = 0;   // the day the armed event FIRED (G.specialFired) — telemetry
      // the kraken's visit comes DELAY days after the first hull on open water
      S.kraken = { avail: S.special === 'kraken', done: {}, ev: null, launch: 0, day: 0,
                   delay: KR.delayMin + Math.floor(u2 * (KR.delayMax - KR.delayMin + 1)),
                   lore: false, omens: 0, omen: null };
    }
    // the black dragon waits for a dark hour at the player's gates
    S.dragon = { avail: S.special === 'dragon', done: false, ev: null, ash: [], fire: [] };
    // the lost sons ride only when the village's own line has broken
    S.sons = { avail: S.special === 'sons', done: false };
    // a buried hoard surfaces only when the larders scrape empty
    S.cache = { avail: S.special === 'cache', done: false, ev: null };
    S.trainDiscount = 0;   // fast-training charges left (the cache's work songs)
    // the long winter waits for fat granaries; the plague for crowded lanes,
    // and never before its own seed-hashed day
    S.winter = { avail: S.special === 'winter', done: false, days: 0 };
    S.plague = { avail: S.special === 'plague', done: false, until: 0, lifted: true,
                 from: this.plagueFrom(seed) };
    // the dry summer waits for its day, hashed off the seed string
    S.wildfire = { avail: S.special === 'wildfire', day: this.fireDayOf(seed), warned: false,
                   phase: null, burning: {}, burnt: 0, t: 0, spreadT: 0, wind: this.fireWindOf(seed), done: false };
    // the animal strife keeps its own day; the site and the bout are found on the day
    S.strife = { avail: S.special === 'strife', day: this.strifeDayOf(seed), warned: false,
                 phase: null, t: 0, x: -1, y: -1, bout: null, seenT: 0, done: false };
    // the falling star keeps its own night; the site is found on the day
    S.starfall = { avail: S.special === 'starfall', day: this.starfallDayOf(seed, modeKey), warned: false,
                   phase: null, t: 0, x: -1, y: -1, aiSent: false, claimed: null, iron: {}, done: false };
    // the swallowed sun keeps its own day, hashed off the seed string
    S.eclipse = { avail: S.special === 'eclipse', day: this.eclipseDayOf(seed), warned: false,
                  foretold: false, cut: null, phase: null, t: 0, done: false };

    this.freeVis = false;   // every real game starts fogged; the title demo re-enables it
    this.vis = null;
    Units.clampToBoard();   // nobody stands on the impassable map rim
    this.countWearRoads();  // a new world has no roads (the route search's gate)
    this._eclFree = null;   // nobody carries a broken stare into another world
    R.onNewGame();
    if (sc) Scenarios.camera(sc);   // the authored opening view
    this.updateVisibility();
    UI.deselect();
    if (UI.exitPlacement) UI.exitPlacement();   // ghost, grid, ✓/✗ — all of it
    UI.builderFor = null; UI.builderIds = null;
    UI.settingRally = null; UI.rallyRing = null; UI.rallyFlash = null;
    UI._healLog = {};   // real-time heal-spam limit is UI-local — a fresh game must not
                         // inherit a stale cooldown on whatever unit id collides with an old one
    UI._threatAt = -1e9; UI._threatC = null;   // the hall's emergency calls start a world hidden
    if (window.Prologue) Prologue.onWorldChange();   // the Elder's script is this world's (js/prologue.js)
    if (window.Sound) Sound.onWorldChange();        // throttle clocks are per-world, like R's one-shots
    if (window.DeckUI) DeckUI.onWorldChange();      // the deck's sheet, aim and flight (nothing, with cards off)
    { const pb = document.getElementById('btnPause'); if (pb) pb.textContent = '⏸'; }   // (the ⏸ left the bar in build 214)
    // opening notes linger twice as long — there's a lot to take in on day 1
    // (a prologue world's first words are the Elder's — js/prologue.js)
    if (!sc) {
      const LAND = { valley: 'a green valley', lakeland: 'a land of lakes', highlands: 'rugged highlands', islands: 'a chain of islands' };
      this.log(`A new tribe settles ${LAND[gen.landform] || 'the wilds'} (${this.modeCfg().name}). Destroy the rival Town Center to win.`, false, 6400);
      this.log('🏕 ' + S.origin, false, 6400);
      this.log(`Scouts report: ${gen.scarce} is scarce in this valley — claim it before the rival does.`, false, 6400);
      this.log('First barbarian raids expected around day ' + S.wave.next, false, 6400);
    }
    this.warmTribes();
    this.warmFx();
    // villager tier art for both halls, now the tunics are rolled (phase-1:
    // every probe 404s and the procedural cast stands — that is the design)
    if (window.R) { R._vTier = null; R._sTier = null; }
    /* THE DEMO WEARS NO STRIPS (tests/boot.mjs). The title's demo world
       founds at page load and stands behind an OPAQUE painted glen; loading
       its villagers, soldiers and sappers for both tunics was ~800 PNG
       requests and most of a 10MB boot, for people nobody can see — and on a
       phone they stood on the wire in front of the real run's own strips.
       The other shell screens show the demo through a translucent gradient,
       where the procedural cast is the documented fallback. */
    if (!(window.Screens && Screens._demo)) {
      /* THE PLAQUE WAITS ONLY FOR WHAT THE OPENING WORLD SHOWS (tests/boot.mjs
         §6, §8). A phone sat ~16 s on "Preparing the world…" while the
         founding counted every soldier kind of the player's army, both tribes'
         villagers and both sapper sets — art for units nobody had. Counted
         now: the player's people and the kinds standing on the map, and
         whatever any owner shows on ground in sight (G.artShown); everything
         else is fetched behind them in the background tier, first the
         player's own army, then the rival's people under the fog. The keep
         asks for what an origin card plants (Cards.pick). */
      /* AND NOTHING THE WORLD CANNOT SHOW (build 207 — the operator, two games
         back to back: "lots of frozen movements, stutter steps"). The
         background tier used to be both tribes' WHOLE armies and sapper sets,
         ~970 strips installed on the main thread through the first minute of
         every game, and never let go: a second game held a second set in its
         new tunic (285 MB of frames after one game, 405 MB after two). Now the
         last world's dye is let go (Assets.pruneUnitArt), and the background
         asks for what this world HOLDS — the rival's people under the fog, a
         band at its fire — and what each yard can raise (Assets.wantYard). A
         soldier asks for his own strips when he is queued (Bld.train) or
         comes into the world (Units.spawn), a yard when it is laid (Bld.place)
         or raised a storey, a held army card for what it summons. */
      this._founding = false;
      if (Assets.pruneUnitArt) Assets.pruneUnitArt();
      Assets.loadUnitsArt(this.artShown());
      Assets.loadUnitsArt(this.artPresent('A'), true);
      Assets.loadUnitsArt(S.units.filter(u => u.owner !== 'P' && u.owner !== 'A'), true);
      if (Assets.wantYard) for (const b of S.buildings) Assets.wantYard(b, b.level, true);
    }
    this._founding = false;
    // seed the homestead memory QUIETLY: a town that starts or loads already
    // bonded keeps its bonus without celebrating bonds it has had for days
    Bld.syncHomesteads(true);
  },

  /* build the sprite rigs for the peoples actually ON this map, now, while
     the world is being set up — Sprites.barbFor is lazy by design (a map
     that meets two peoples never pays for five), but left fully lazy the
     FIRST SIGHTING of each people built its whole rig inside one frame: a
     visible hitch in the middle of play. The camps carry every resident
     tribe; 'sea' rides along because nine longboat crews in ten are the Sea
     Folk whatever the camps rolled. A band that marches in off the map with
     a sixth look still builds lazily, exactly as before. */
  /* the special event's own art (Assets.wantFx): asked for the day a run is
     dealt the event, never at boot — and a crater already in the land asks
     for its own. Never for the title's demo world (Screens.show re-asks the
     moment a world is actually entered). */
  /* The MONSTERS ask at the front of the wire (Assets.wantFx's 'high'): the
     rolled dragon or kraken, and the beast of any card the player holds
     (Deck.wantArt — only while the cards are on). At the late tier's 'low'
     a phone's cold cache served them behind the whole boot and the act
     opened on the procedural stand-in. */
  warmFx() {
    if (typeof Assets === 'undefined' || !Assets.wantFx || !S) return;
    if (window.Screens && Screens._demo) return;
    if (S.special) Assets.wantFx(S.special, (S.special === 'dragon' || S.special === 'kraken') ? { prio: 'high' } : undefined);
    if (S.starfall && S.starfall.x >= 0) Assets.wantFx('starfall');
    if (window.Deck && Deck.on && Deck.wantArt && Deck.on()) Deck.wantArt();
  },
  warmTribes() {
    if (typeof Sprites === 'undefined' || !Sprites.barbFor) return;
    const want = new Set(['sea']), held = new Set();
    for (const b of S.buildings) if (b.key === 'raidercamp' && b.tribe) held.add(b.tribe);
    for (const u of S.units) if (u.owner === 'R' && u.tribe) held.add(u.tribe);
    for (const t of held) want.add(t);
    for (const t of want) Sprites.barbFor(t);
    /* …and the drawn bands of the peoples this world HOLDS, in the background
       tier (Assets.BARB_ART). Not the Sea Folk's unless they are here: a crew
       asks for its own look when it comes into the world (Assets.wantUnit),
       a long sail before it lands (build 207) */
    if (typeof Assets !== 'undefined' && Assets.loadBarbArt && !(window.Screens && Screens._demo) && held.size)
      Assets.loadBarbArt([...held], true);
  },
  /* WHAT THE OPENING WORLD SHOWS — the units whose strips a founding or a
     load waits for (newGame, loadJSON, Cards.pick). artPresent: every unit
     of one owner the world holds or is about to hold — standing, aboard a
     hull, in a yard's queue or held reserve, sheltered in the hall (a kind
     carried as {kind, owner}). artShown: the player's own, and every unit of
     ANY owner standing on ground the player can see now — fog-honest, so a
     hidden rival is never waited for and its timing tells nothing. */
  artPresent(owner) {
    const out = [];
    for (const u of S.units) {
      if (u.owner === owner) out.push(u);
      if (u.cargo) for (const c of u.cargo) if (c && c.owner === owner) out.push(c);
    }
    for (const b of S.buildings) if (b.owner === owner) {
      for (const q of (b.queue || [])) if (q && q.unit) out.push({ kind: q.unit, owner });
      for (const q of (b.hold || [])) if (q && q.unit) out.push({ kind: q.unit, owner });
    }
    if (owner === 'P' && S.garrison && S.garrison.length) out.push({ kind: 'villager', owner: 'P' });
    return out;
  },
  artShown() {
    const out = this.artPresent('P');
    for (const u of S.units)
      if (u.owner !== 'P' && MapGen.inB(u.x | 0, u.y | 0) && this.visibleAt(u.x | 0, u.y | 0)) out.push(u);
    return out;
  },

  // the rare start extras: a spearman, a scout, a standing workplace, a rich cache
  applyStartExtra(ex, p, gen) {
    // room-checked, like every other spawn (Bld.spawnSpotAt): the old
    // `|| { p.x, p.y + 3 }` was never tested for being walkable, so a hall
    // hemmed in by water or rock started the run with a unit inside it
    const below = Bld.spawnSpotAt('P', ex === 'scout' ? 'rider' : 'defender',
      p.x + 2, p.y + Bld.size('tc'), 8);
    if (below && ex === 'defender') Units.spawn('defender', 'P', below.x, below.y);
    else if (below && ex === 'scout') Units.spawn('rider', 'P', below.x, below.y);
    else if (ex === 'building') {
      const key = gen.scarce === 'wood' ? 'lumber' : gen.scarce === 'stone' ? 'quarry' : 'farm';
      const spot = MapGen.findNear(p.x + 3, p.y + 1, 5, (x, y) => Bld.tileFree(x, y));
      if (spot) Bld.place('P', key, spot.x, spot.y, { free: true, instant: true, noAutoAssign: true });
    } else if (ex === 'cache') {
      const terr = { wood: T.FOREST, stone: T.HILLS, food: T.FERTILE }[gen.scarce] || T.FERTILE;
      const spot = MapGen.findNear(p.x - 3, p.y + 3, 5, (x, y) =>
        S.map.terrain[MapGen.idx(x, y)] === T.GRASS && !Bld.at(x, y));
      if (spot) {
        const i = MapGen.idx(spot.x, spot.y);
        S.map.terrain[i] = terr;
        S.map.resAmount[i] = 170;                  // heavy with fruit / timber / stone
        if (S.map.resMax) S.map.resMax[i] = 170;   // a fresh node starts unworked
        S.map.seenTerrain[i] = terr;
      }
    }
  },

  /* `refusal`: this line is the game saying no to the player's own order (no
     shore to land on, a seam out of reach) — it answers every repeat, as a
     tap's refusal does (UI.toast, tests/feedback.mjs). Everything else is a
     game event and keeps the collapse. */
  log(msg, warn, ms, refusal) {
    S.log.unshift({ day: S.day, msg });
    if (S.log.length > 60) S.log.pop();
    // a journey world speaks with one voice, its guide's (Prologue.quiet):
    // the news is chronicled above, and toasted only when the guide does not say it
    if (S.scenario && window.Prologue && Prologue.quiet && Prologue.quiet(msg, warn, refusal)) return null;
    // game-event notes dedupe (repeat "under attack" spam collapses); the
    // full history always lands in the event log above. Hands back the toast
    // shown, if one was (Bld.releaseTrained folds a burst into one)
    return UI.toast(msg, warn, ms, !refusal);
  },

  /* ENEMY / RAIDER INTEL — telegraphs of the rival's plans (campaigns, war
     camps, marching hosts, harassment sorties) and barbarian sightings.
     Difficulty controls how much of it interrupts play: Calm always warns you,
     Moderate is a coin flip, Hard never does — on Hard the enemy's plans are
     always a surprise (CFG.MODES[mode].foeNoteChance). The event log always
     gets the full entry regardless — a player who goes digging through their
     own history hasn't been handed anything unfair; the surprise is in not
     being PROACTIVELY told.
     This is deliberately separate from "X under attack!" (Combat's own-
     building damage alarm via G.log): that one always fires at every
     difficulty. The fog is over the rival's PLANS, never over your own walls
     actively burning — there's no other alarm for that in the game, so
     silencing it would leave the player with no way to know to react. */
  foeNote(msg, ms) {
    S.log.unshift({ day: S.day, msg });
    if (S.log.length > 60) S.log.pop();
    const chance = this.modeCfg().foeNoteChance;
    // the draw is made whatever is shown (a seed's rolls stay where they were); a journey world's guide keeps the floor
    const show = chance == null || chance >= 1 || this.rand() < chance;
    if (show && !(S.scenario && window.Prologue && Prologue.quiet && Prologue.quiet(msg, true))) UI.toast(msg, true, ms, true);
  },

  /* THE TRUCE BREAKS ONCE (tests/calm-peace.mjs). Called from every player
     attack-order path against the rival, plus the damage safety net — the
     first hostile act ends the peace for the rest of the run (S.peace rides
     in the save, so there is no walking it back). Plain G.log, never
     foeNote: this is the player's own declaration, told at every difficulty. */
  /* THE DAYS A PLAYER GAVE ORDERS ON (Deck.eligible — a defeat earns a card
     for a FIGHT). Deeds count completions, and completions can all be bought
     in the first twenty seconds: lay houses until the wood runs out, queue
     villagers until the food does, then touch nothing and let the hall fall
     (measured: 10 of 12 such Hard runs read 5+ deeds). So the rule also asks
     how many DISTINCT GAME DAYS carried an order of the player's own — the
     worn-paths rule ("count distinct days, never raw counts"). Stamped ONLY
     where the player's own input lands: placing a paid site, training,
     upgrading (buildings.js — paths no automation takes for 'P'), and in
     ui.js wherever a tap, a drag or a panel button actually changes an
     order. Never by a rally point, a horn-less return to work, an origin
     card's boats or a card: none of those is the player playing that day. One stamp a day at most; rides the save in S.stats. */
  noteAct() {
    if (typeof S === 'undefined' || !S || !S.stats || S.over) return;
    if (window.Screens && Screens._demo) return;
    // …and the play clock's second of the run's FIRST order (first_act_s,
    // PX-49), stamped once, before the once-a-day return. A save from before
    // the stamp that had already given orders reads -1 (unknown, loadJSON),
    // never the clock at its next order
    if (S.stats.firstActS == null) S.stats.firstActS = Math.round(S.playtime || 0);
    if (S.stats.actDay === S.day && S.stats.actDays) return;
    S.stats.actDay = S.day;
    S.stats.actDays = (S.stats.actDays || 0) + 1;
  },

  breakPeace() {
    if (!S || !S.peace) return;
    S.peace = false;
    this.log('⚔️ The truce is broken! From this day the rival fights back — warriors, hulls and towers alike.', true);
  },

  reveal(cx, cy, r) {
    // ground a card only charted becomes the tribe's own knowledge when the
    // world reveals it (Deck.eyesGive, js/deckfx-rival.js) — nothing with no card
    const lit = window.Deck && Deck.eyesGive && Deck.litMask && Deck.litMask() ? [] : null;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + r) continue;
      const x = cx + dx, y = cy + dy;
      if (MapGen.inB(x, y) && !S.map.explored[MapGen.idx(x, y)]) {
        S.map.explored[MapGen.idx(x, y)] = 1;
        R.fogDirty = true;
      }
      if (lit && MapGen.inB(x, y)) lit.push(MapGen.idx(x, y));
    }
    if (lit && lit.length) { Deck.eyesGive(lit); R.fogDirty = true; }
  },

  /* ---- three-state fog: black (unexplored), grey (remembered), clear (visible).
     Visibility comes from player buildings and units; while a tile is visible its
     last-seen memory (terrain + buildings) is kept in sync. ---- */
  vis: null,
  visT: 0,
  freeVis: false,   // title-screen demo world: no fog, the whole map on show
  visibleAt(x, y) {
    const i = MapGen.idx(x, y);
    return this.vis ? !!this.vis[i] : !!S.map.explored[i];
  },
  updateVisibility() {
    const W = CFG.W, H = CFG.H;
    if (!this.vis || this.vis.length !== W * H) this.vis = new Uint8Array(W * H);
    else this.vis.fill(0);
    const vis = this.vis, expl = S.map.explored;
    const mark = (cx, cy, r) => {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + r) continue;
        const x = cx + dx, y = cy + dy;
        if (!MapGen.inB(x, y)) continue;
        const i = MapGen.idx(x, y);
        vis[i] = 1;
        if (!expl[i]) { expl[i] = 1; }
      }
    };
    // (v10) the high ground sees a tile farther (Tiers.sightUp; 0 on a flat world)
    // …and a Watchtower up there two, with the bows on its platform
    const hiSight = (x, y, tower) => typeof Tiers !== 'undefined' && Tiers.sightUp ? Tiers.sightUp(x, y, tower) : 0;
    if (this.freeVis) {
      vis.fill(1);
      for (let i = 0; i < expl.length; i++) expl[i] = 1;
    } else {
      // a building lights up the land only once it's FINISHED — while a site
      // goes up the fog stays close, lit by the builder alone (the reward for
      // finishing is the wider view). Upgrades keep their current sight.
      for (const b of S.buildings)
        if (b.owner === 'P' && Bld.done(b))
          mark(b.x, b.y, this.sightIn((Bld.lv(b).vision || 4) +
            // ORIGIN CARDS: the Warden's towers watch farther
            (b.key === 'tower' && window.Cards ? Cards.towerSight('P') : 0) + hiSight(b.x, b.y, b.key === 'tower'), b));
      // a bow up on a tower's platform sees twice as far (js/lookout.js)
      for (const u of S.units)
        if (u.owner === 'P') mark(u.x | 0, u.y | 0, this.sightIn((CFG.UNITS[u.kind].vision || CFG.UNIT_VISION) *
          (u.perch && CFG.LOOKOUT ? CFG.LOOKOUT.sightMult : 1) + hiSight(u.x | 0, u.y | 0, !!u.perch)));
      // ORIGIN CARDS: the Seer's far-seeing eye never closes
      const sn = S.boons && S.boons.P && S.boons.P.seer;
      if (sn) mark(sn.x, sn.y, 3);
      // the kraken took the boats that were the only eyes on that water: the
      // player saw it rise, so they watch it to the end (EVT-05) — the whole
      // beast and every hull in its reach
      const kev = S.kraken && S.kraken.ev;
      if (kev && kev.owner === 'P') mark((kev.bx != null ? kev.bx : kev.x) | 0, (kev.by != null ? kev.by : kev.y) | 0, Math.ceil(CFG.KRAKEN.reach || 3));
      // the animal strife is heard across the valley: its ground is in sight while it rages
      const sf = S.strife;
      if (sf && sf.phase === 'fight') mark(sf.x, sf.y, CFG.STRIFE.watchR);
      /* THE JOURNEY'S SCOUT (js/prologue.js, game 2): the guide says "a scout
         comes", so his road to the wall is in sight while he walks it —
         the lesson is watching the archer shoot him, not a fight in the dark */
      const pw = window.Prologue && Prologue.watch ? Prologue.watch() : null;
      if (pw) for (const w of [].concat(pw)) if (w) mark(w.x | 0, w.y | 0, w.r);
      /* THE CARD-LIT MAP (js/deckfx-rival.js): ground a card put on the map
         is not ground the player's own people have seen — until they do.
         Everything marked above is REAL sight, so it clears the card's mark
         here, before any card's own watch is lit below. */
      if (window.Deck && Deck.eyesClear) Deck.eyesClear(vis);
      /* THE CARD SYSTEM (js/deckfx.js): a strike's ground is watched while it
         lands, or the player would see a star burst over empty grass with the
         enemy it struck hidden under the fog. Ground ALREADY EXPLORED only —
         a card never charts the map, so it never moves the exploration score
         (a card that does chart it — Scout's Fire — marks what it charted as
         card-lit first, which the score never counts). */
      if (window.Deck && Deck.sights && S.deck)
        for (const s of Deck.sights())
          for (let dy = -s.r; dy <= s.r; dy++) for (let dx = -s.r; dx <= s.r; dx++) {
            const x = s.x + dx, y = s.y + dy;
            if (dx * dx + dy * dy <= s.r * s.r + s.r && MapGen.inB(x, y) && expl[MapGen.idx(x, y)]) vis[MapGen.idx(x, y)] = 1;
          }
    }
    // sync last-seen memory on every visible tile
    const liveB = new Map();
    for (const b of S.buildings) {
      const bs = Bld.size(b);
      for (let dy = 0; dy < bs; dy++) for (let dx = 0; dx < bs; dx++)
        liveB.set(MapGen.idx(b.x + dx, b.y + dy), b);
    }
    /* Repaints are COLLECTED and flushed once. A tile's art is computed from
       its neighbours and the decal scatter overhangs tile borders, so every
       change carries a neighbourhood with it — and on a wide fog reveal those
       neighbourhoods overlap almost entirely. Painting each tile as it is
       found repaints the same ground dozens of times; R.drawTilesAt takes the
       union and paints each tile once. */
    const dirty = [];
    for (let i = 0; i < W * H; i++) {
      if (!vis[i]) continue;
      if (S.map.seenTerrain[i] !== S.map.terrain[i]) {
        S.map.seenTerrain[i] = S.map.terrain[i];
        dirty.push([i % W, (i / W) | 0]);
      }
      const b = liveB.get(i);
      if (b && b.key !== 'road') {   // a road going up is remembered as the ground it is, never a ghost
        // the memory ghost lives at the footprint's top-left tile
        const ti = MapGen.idx(b.x, b.y);
        const sb = S.map.seenB[ti];
        if (!sb || sb.key !== b.key || sb.level !== b.level)
          // tribe rides along for a raider camp — a fog ghost of one keeps
          // showing its people's own look (render.js fog-ghost loop), not
          // a generic fallback; undefined for every other building, harmless
          S.map.seenB[ti] = { key: b.key, level: b.level, owner: b.owner, tribe: b.tribe };
        if (i !== ti && S.map.seenB[i]) delete S.map.seenB[i];
      } else if (S.map.seenB[i]) delete S.map.seenB[i];
    }
    R.fogDirty = true;
    if (dirty.length) R.drawTilesAt(dirty);
    // a fog reveal is the one moment a WILDERNESS RELIC can be found
    if (window.Relics) Relics.checkDiscovery();
  },

  // which tunic colour a village wears (defaults keep player blue / rival red)
  tunicOf(owner) {
    return (S && S.tunic && S.tunic[owner]) || (owner === 'A' ? 'red' : 'blue');
  },

  // a freshly depleted or ruined tile greens over after RUIN_DECAY_DAYS, scaled
  // by what it is: felled forest / spent orchard take twice as long to come
  // back, quarried stone three times (rock is slowest of all); ruins as base.
  /* ---- THE FISHERY (tests/fishery.mjs) — fish are the one resource that
     renews on a CLOCK rather than by terrain regrowth: the water never
     changes, only its stock. A shoal fished to nothing comes back after
     CFG.FISH_RETURN_DAYS, at the stock its own water is worth (shallow
     shore water is the leaner half — CFG.FISH_STOCK). ---- */
  fishStockAt(x, y) {
    // a SHOAL comes back at a berry patch's worth, exactly as at generation
    // (one shore tile in nine; the food-scarce map withholds the privilege —
    // reachable fishing counts toward the intended scarcity)
    if (MapGen.shoal(x, y) && S.map.scarce !== 'food') {
      const fr = CFG.RES_AMOUNT[T.FERTILE];
      return Math.round((fr[0] + fr[1]) / 2);
    }
    const r = CFG.RES_AMOUNT[T.WATER];
    const mult = MapGen.shallowWater(x, y) ? CFG.FISH_STOCK.shallow : CFG.FISH_STOCK.deep;
    // food-scarce maps keep lean waters, exactly as at generation
    const lean = S.map.scarce === 'food' ? 0.5 : 1;
    return Math.max(1, Math.round((r[0] + r[1]) / 2 * mult * lean));
  },
  scheduleFishReturn(idx) {
    if (S.map.terrain[idx] !== T.WATER) return;
    if (!S.map.fishBack) S.map.fishBack = {};
    S.map.fishBack[idx] = S.day + CFG.FISH_RETURN_DAYS;
  },

  scheduleRevert(idx) {
    const t = S.map.terrain[idx];
    // ORE NEVER COMES BACK: a quarried seam (PEBBLES) is not on the regrow
    // table, so there is nothing to schedule — the scar stays. Ruins are
    // still scheduled: rubble fades to grass, which is cleanup, not regrowth.
    if (!CFG.REGROW_TO[t] && t !== T.RUIN) return;
    if (!S.map.decay) S.map.decay = {};
    // rubble is CLEANUP and runs on its own short clock; everything else is
    // regrowth, on the base scaled by what it is
    if (t === T.RUIN) { S.map.decay[idx] = S.day + CFG.RUIN_FADE_DAYS; return; }
    const mult = CFG.REGROW_MULT[t] || 1;
    S.map.decay[idx] = S.day + CFG.RUIN_DECAY_DAYS * mult;
  },

  // a tile just became impassable (regrowth) — shove any unit standing on it to
  // the nearest open ground so nothing is ever trapped inside solid terrain
  pushOffBlocked(rx, ry) {
    for (const u of S.units) {
      if ((u.x | 0) !== rx || (u.y | 0) !== ry) continue;
      if (Units.isNaval(u)) continue;   // boats live on water; terrain regrowth is a land thing
      // radius 10, not 6: a whole regrown stand matures on the same decay
      // clock, so the nearest open ground can sit well past 6 tiles — and a
      // shove that silently fails seals the animal inside the wood for good.
      // Day-tick cadence, so the wider search costs nothing that matters.
      const spot = MapGen.findNear(rx, ry, 10, (x, y) => Path.passable(x, y, u.owner) && !Bld.blockAt(x, y));
      if (spot) {
        u.x = spot.x + 0.5; u.y = spot.y + 0.5;
        u.path = null; u.pathI = 0; u.task = null; u.tUnit = 0; u.tBld = 0;
        if (u.anchor) u.anchor = { x: u.x, y: u.y };
      }
    }
  },

  // FOOD UPKEEP — deduct the day's rations. A surplus is fine; running dry is a
  // famine: food clamps to zero and, if it drags on, a soldier deserts each
  // FAMINE_DESERT_DAYS (see Units.desertHungry). Symmetric — the rival eats too,
  // and its economy brain answers a shortfall by building farms (see AI.daily).
  /* NO WAY BACK — the run is decided long before the Town Center actually
     falls, and watching a hall get chipped down over twenty days with nothing
     you can do about it is not a game, it's a wait. When the village can no
     longer feed itself the chief offers the player the choice: strike the
     banner, or stay and watch it burn.

     The three conditions are FACTS about the board, not a guess:
       · no villagers  — nothing left that can gather, build or work a farm
       · food under a villager's price (50) — none can be trained back either
       · no Trading Post — and no way to turn the wood and stone you're sitting
         on into a meal (the post trades any resource for any other, and the
         hall's own gold trickle keeps it fed, so owning one IS a way back)
     Rather than reason about whether some fishing boat might still be working
     a shoal, we MEASURE it: the granary must also have failed to rise for
     DOOM_DAYS running. Anything still producing food shows up as food coming
     in, and the offer is never made. Asked once per run. */
  DOOM_DAYS: 3,
  checkDoom() {
    if (!S || S.over || S.doomShown) return;
    const tc = Bld.tcOf('P');
    const price = ((CFG.BUILDINGS.tc.train || {}).villager || {}).cost;
    const seed = (price && price.food) || 50;
    const post = S.buildings.some(b => b.owner === 'P' && b.key === 'trade' && Bld.done(b) && !b.upgrading);
    const food = S.res.food || 0;
    const spent = !!tc && !post && food < seed &&
      Units.count('P', u => Units.isVillager(u)) === 0 &&
      food <= (S._doomFood != null ? S._doomFood : 1e9);       // …and nothing is coming in
    S._doomFood = food;
    S.doomT = spent ? (S.doomT || 0) + 1 : 0;
    if (S.doomT >= this.DOOM_DAYS && window.Screens) { S.doomShown = true; Screens.show('doomed'); }
  },

  applyFoodUpkeep(owner) {
    const store = owner === 'P' ? S : S.ai;
    if (!store || !store.res) return;
    /* a SCRIPTED rival (its mode's aiOff: the journey's first and third games)
       has no economy to feed anyone — what the map lays down is the whole of
       it, so its garrison neither eats nor deserts before the battle it is for */
    if (owner === 'A' && this.modeCfg().aiOff) return;
    const res = store.res;
    res.food -= Units.foodUpkeep(owner);
    if (res.food >= 0) {
      store._famineT = 0;
      if (owner === 'P' && store._famineWarned) {
        store._famineWarned = false;
        this.log('🌾 The granaries fill again — the village eats its fill.');
      }
      return;
    }
    // the stores are empty
    res.food = 0;
    store._famineT = (store._famineT || 0) + 1;
    if (owner === 'P' && !store._famineWarned) {
      store._famineWarned = true;
      this.log('⚠️ Famine! Food has run out — raise farms, lodges or fishing boats before your soldiers desert.', true);
    }
    if (store._famineT >= (CFG.FAMINE_DESERT_DAYS || 1.5)) {
      store._famineT -= (CFG.FAMINE_DESERT_DAYS || 1.5);
      Units.desertHungry(owner);
    }
  },

  dayTick() {
    // victory and defeat come only through Town Centers falling (see Bld.damage)
    S.day++;
    this.notePeaks();         // how big each town ever got — what "gutted" is measured against
    this.tickRaiderCamps();   // a camp raises another spear when one falls
    this.tickMortality();     // …and every so often a villager simply goes
    /* LIVING land recovers: felled forest and spent orchard/berry soil grow
       back with a lean restock, so a starved player can always grind wood
       and food back — just slowly. ORE DOES NOT (CFG.REGROW_TO): a quarried
       seam stays PEBBLES for good, which makes stone the one finite resource
       on the map. Ruins simply fade to grass. Legacy saves carrying decay
       entries for old quarried tiles are safe: PEBBLES matches no branch
       below, so the entry is simply dropped and the scar stays. */
    if (S.map.decay) {
      const SOURCE = CFG.REGROW_TO;
      const scarceTerr = { wood: T.FOREST, stone: T.HILLS, food: T.FERTILE }[S.map.scarce];
      let regrown = false;
      for (const k in S.map.decay) {
        if (S.day < S.map.decay[k]) continue;
        const i = +k, t = S.map.terrain[i];
        const rx = i % CFG.W, ry = (i / CFG.W) | 0;
        if (SOURCE[t] !== undefined) {
          // regrowth RE-BLOCKS the tile. Never do it under a building (would trap
          // impassable terrain beneath it) — hold it a while longer. And if a unit
          // stands there, push it to the nearest open tile so nothing gets sealed in.
          if (Bld.at(rx, ry)) { S.map.decay[k] = S.day + 20; continue; }
          const src = SOURCE[t];
          const r = CFG.RES_AMOUNT[src];
          let amt = (r[0] + r[1]) / 2 * CFG.REGROW_FRACTION;
          if (src === scarceTerr) amt *= 0.6;      // the scarce resource stays lean
          S.map.terrain[i] = src;
          S.map.resAmount[i] = Math.round(amt);
          if (S.map.resMax) S.map.resMax[i] = Math.round(amt);   // regrowth is a new node, full for its size
          R.updateTile(rx, ry);
          this.pushOffBlocked(rx, ry);
          regrown = true;
        } else if (t === T.RUIN) {
          S.map.terrain[i] = T.GRASS;
          if (S.map.burnt) delete S.map.burnt[k];             // the ash is gone: plain grass again
          R.updateTile(i % CFG.W, (i / CFG.W) | 0);
        }
        if (S.map.workedBy) delete S.map.workedBy[k];   // regrown ground forgets its maker
        delete S.map.decay[k];
      }
      if (regrown && !S.regrowSeen) {
        S.regrowSeen = true;
        this.log('🌱 Felled woods and spent soil recover in time — but a quarried seam never does');
      }
    }
    // THE BURNT WOOD turns on its own days: the embers go out, the char greys
    // to ash, and the grass comes back through it (R.burntGround reads the age)
    if (S.map.burnt && R.repaintBurnt) {
      const C = CFG.WILDFIRE;
      // the snags' standing days are done: in sight, they topple into the ash
      if (R.snagEnd && R.startTreeFall) for (const k in S.map.burnt) {
        const i = +k;
        if (S.day - S.map.burnt[k] === R.snagEnd(i) && S.map.terrain[i] === T.RUIN)
          R.startTreeFall(i % CFG.W, (i / CFG.W) | 0, null, null, true);
      }
      R.repaintBurnt(i => { const age = S.day - S.map.burnt[i];
        return age === C.smoulderDays || age === R.snagEnd(i) || age === C.charDays
          || (age > C.charDays && (age - C.charDays) % 6 === 0); });
    }
    // THE SHOALS RETURN: a fished-out tile restocks after FISH_RETURN_DAYS.
    // The water itself never changed — only what swims in it — so this is its
    // own clock, not the terrain-regrowth table (tests/fishery.mjs).
    if (S.map.fishBack) {
      let back = false;
      for (const k in S.map.fishBack) {
        if (S.day < S.map.fishBack[k]) continue;
        const i = +k, fx = i % CFG.W, fy = (i / CFG.W) | 0;
        // a shoal a sapper filled in is simply gone; so is one already restocked
        if (S.map.terrain[i] === T.WATER && !(S.map.resAmount[i] > 0)) {
          S.map.resAmount[i] = this.fishStockAt(fx, fy);
          if (S.map.resMax) S.map.resMax[i] = S.map.resAmount[i];
          back = true;
        }
        delete S.map.fishBack[k];
      }
      if (back && !S.fishBackSeen) {
        S.fishBackSeen = true;
        this.log('🐟 The shoals return — waters fished out long ago are worth casting in again');
      }
    }
    // ash piles cool: after ASH_DAYS the footprint of a burned building is
    // buildable ground again (the ruined tiles beneath fade on their own clock)
    if (S.ashes && S.ashes.length)
      S.ashes = S.ashes.filter(a => S.day - a.day < CFG.ASH_DAYS);
    if (window.Ruins && Ruins.prune) Ruins.prune();   // healed or built-over rubble lets its remains go
    // fallen game weathers away: meat for CORPSE_DAYS.meat, bone until .bone
    if (S.corpses && S.corpses.length)
      S.corpses = S.corpses.filter(c => S.day - c.day < CFG.CORPSE_DAYS.bone);
    Bld.dailyProduction('P');
    Units.dailySpawns();
    if (window.Cards) Cards.seerWatch();   // ORIGIN CARDS: the Seer's forewarning
    Combat.maybeWave();
    AI.daily();
    // every mouth eats — food is a standing cost, not a one-time price at training
    this.applyFoodUpkeep('P');
    this.applyFoodUpkeep('A');
    this.checkDoom();
    /* arcade tally: the tribe at its greatest — its POPULATION, counted the
       one way the game counts it (Units.popUsed: villagers, soldiers, hulls,
       the souls below deck and in the hall). Every P unit used to count, so a
       card's war-wolves and spectral host scored as if the tribe had grown
       (js/deckfx-army.js) — and so did a sapper, who takes no place either. */
    if (S.stats) {
      const pop = Units.popUsed('P');
      if (pop > (S.stats.peakPop || 0)) S.stats.peakPop = pop;
    }

    this.specialsDaily();
    this.eclipseDaily();
    this.fireDaily();
    this.strifeDaily();
    this.starfallDaily();
    this.wearDaily();

    // the tribe endures — but only so far. If every villager is dead (none on
    // the map, none sheltering, none in training), two survivors step out of the
    // Town Center. On the competitive modes this reprieve comes ONCE: a first
    // wipe is a setback, a second means the clan is genuinely finished. On Calm
    // the hall keeps sending out survivors, so a gentle game never hard-stops.
    {
      const tc = Bld.tcOf('P');
      const m = this.modeCfg();
      const noVills = tc && Bld.done(tc) &&
        !S.units.some(u => u.owner === 'P' && Units.isVillager(u)) &&
        S.garrison.length === 0 &&
        !tc.queue.some(q => q.unit === 'villager');
      const gaveReprieve = noVills && !(m.finishTC && S.reprieveUsed);
      // the reprieve needs REAL ground to put them on — its old fallback was
      // unchecked, so a walled-in hall spent the one-shot rescue standing two
      // villagers inside solid ground (Bld.spawnSpotAt, tests/train-spawn.mjs)
      const rSpot = gaveReprieve && Bld.spawnSpotAt('P', 'villager', tc.x, tc.y + Bld.size(tc), 10);
      if (gaveReprieve && rSpot) {
        for (let i = 0; i < 2; i++) Units.spawn('villager', 'P', rSpot.x, rSpot.y);
        S.reprieveUsed = true;
        this.log('🛖 Two villagers emerge from the Town Center — the tribe endures', true);
      }
      // COLLAPSE: on Moderate/Hard, once the reprieve is spent and the workforce
      // is gone for good, the clan is done. Barbarians hunting the player stop
      // sparing the hall and march to raze it — a clean, timely end instead of a
      // slow bleed-out (see Combat.raiderSeek). Never on Calm, never the rival's,
      // and never on the very tick the reprieve just refilled the village.
      S.collapse = !!(m.finishTC && S.reprieveUsed && noVills && !gaveReprieve);
    }

    // cloud autosave cadence (Backend also drops a local crash-net snapshot);
    // the title demo never saves — it must not clobber a real crash net or slot
    if (window.Backend && Backend.autosaveDays > 0 &&
        !(window.Screens && Screens._demo) &&
        S.day - (Backend._lastAutosaveDay || 0) >= Backend.autosaveDays)
      Backend.autosaveNow('cadence');
  },

  /* ================= THE WILDS EASE OFF A GUTTED TOWN =================
     (tests/raider-camps.mjs)

     Barbarians SEASON a war; they must never decide it. A rival ground down
     to a hall and a field of ash by war bands robs the player of the victory
     they spent two hundred days working toward — you march up expecting the
     fight of the game and find an empty village. The run is only satisfying
     if conquering the enemy is HARD and EARNED; an opponent the wilds already
     killed for you is neither.

     So a tribe that is genuinely on its knees gets a breather: no band takes
     it as a mark (Combat.raiderSeek / spawnWave's disposition roll), and the
     whole wave clock stretches while it rebuilds (spawnWave's gap). The test
     is the town's STATE, not blame — nobody can attribute a burned farm to a
     barbarian rather than a player — so it reads exactly like a chief looking
     at a smoking village and deciding there is nothing left worth taking.

     Deliberately owner-AGNOSTIC: a player being wiped out by the wilds is
     robbed of their game just as surely. The one exception is a COLLAPSED
     player (S.collapse — workforce gone for good on Moderate/Hard), where the
     bands are there to end a lost run cleanly rather than to bleed it.

     `S.peakTown` is what makes "gutted" measurable: how big each town ever
     got, counting FINISHED buildings and never the curtain (a wall line is
     raised and razed constantly and says nothing about whether a village is
     alive). It rides in every save; loadJSON backfills it from the towns as
     they stand, so an old save simply starts its record from today.

     BOTH tests are gated on `minPeak` — the ease is for a town that got
     ESTABLISHED and then fell apart, never for a three-villager opening. A
     player struggling on day six is having a hard game, which is theirs to
     have; a player arriving on day two hundred deserves an enemy. */
  /* lossN-in-lossDays is the LEADING prong (see barbEase); releaseFrac/relVil
     are the latch's release bar. slowStart is the never-took-off prong's
     clock: a RIVAL still below minPeak this deep into the game was strangled
     in its cradle, not out-played. */
  BARB_EASE: { vil: 3, bldFrac: 0.55, minPeak: 6, gapMult: 2,
               lossN: 4, lossDays: 12, releaseFrac: 0.7, relVil: 5,
               slowStart: 40 },
  townSize(owner) {
    return Bld.list(owner).filter(b => Bld.done(b) && b.key !== 'wall' && b.key !== 'gate').length;
  },
  notePeaks() {
    if (!S.peakTown) S.peakTown = { P: 0, A: 0 };
    for (const o of ['P', 'A']) S.peakTown[o] = Math.max(S.peakTown[o] || 0, this.townSize(o));
  },
  /* EVERY FALLEN WORK IS ON THE RECORD (tests/raider-camps.mjs). Stamped from
     Bld.damage's destroy branch for finished non-fortification buildings of
     either tribe — attacker-agnostic, like everything the ease reads, because
     nobody can attribute a burned farm. S.workLost rides in every save. */
  noteWorkLost(owner) {
    if (owner !== 'P' && owner !== 'A') return;
    if (!S.workLost) S.workLost = { P: [], A: [] };
    const l = S.workLost[owner]; l.push(S.day);
    if (l.length > 24) l.splice(0, l.length - 24);
    this._easeC = null;                                 // a loss can flip the ease TODAY
  },
  /* THE EASE LEADS THE COLLAPSE NOW, instead of trailing it. A real day-320
     game (hard, xlarge) was gutted by a nine-strong band over days 299-303
     while both original prongs still read "healthy": eleven works burned in
     five days, and only once the town was ALREADY below the thresholds did
     the wilds stand off — a lagging indicator by construction. Two changes:

     RATE OF LOSS is a prong of its own — lossN finished works inside
     lossDays reads as a town being torn down whoever is doing the tearing,
     and it fires DURING the gutting, not after.

     AND THE EASE LATCHES (S.eased, in every save): once the wilds stand off
     a town they STAY off until it has genuinely recovered — townSize back
     past releaseFrac of peak AND relVil villagers — so a town bouncing on
     the threshold doesn't flicker between hunted and spared. The latch is
     also what makes the per-frame reads cheap: computed at most once per
     day (G._easeC, render-side only, never saved; busted by noteWorkLost so
     a mid-day gutting still flips it the same day). */
  barbEase(owner) {
    if (!S || (owner !== 'P' && owner !== 'A') || !Bld.tcOf(owner)) return false;
    if (owner === 'P' && S.collapse) return false;      // a lost run is ENDED, not nursed
    const c = this._easeC;
    if (c && c.day === S.day && c[owner] != null) return c[owner];
    const E = this.BARB_EASE;
    const peak = (S.peakTown && S.peakTown[owner]) || 0;
    let val = false;
    if (owner === 'A' && peak < E.minPeak && S.day >= E.slowStart) {
      /* NEVER TOOK OFF (a real day-218 game): the minPeak gate assumes a
         young tribe survives its own opening — but a rival seat mauled from
         day 14 on stays BELOW the gate forever and is farmed forever: hire a
         hand, lose the hand, two hundred days of it (peak 4, food broke 201
         days, zero units at the end). A chief this small this late was
         strangled in its cradle, so the wilds decide there is nothing there
         worth taking — until the town finally crosses minPeak, where the
         ordinary established-town rules (and their release bar) take over.
         RIVAL ONLY, deliberately: a player struggling on day fifty is having
         a hard game, which is theirs to have. */
      if (!S.eased) S.eased = { P: false, A: false };
      val = true;
      S.eased[owner] = val;
    } else if (peak >= E.minPeak) {                     // it must have been ESTABLISHED
      if (!S.eased) S.eased = { P: false, A: false };
      const vils = Units.count(owner, u => Units.isVillager(u));
      const size = this.townSize(owner);
      if (S.eased[owner]) {
        // latched: only a real recovery releases it
        val = !(size >= peak * E.releaseFrac && vils >= E.relVil);
      } else {
        const lost = ((S.workLost && S.workLost[owner]) || [])
          .filter(d => S.day - d <= E.lossDays).length;
        val = vils < E.vil || size < peak * E.bldFrac || lost >= E.lossN;
      }
      S.eased[owner] = val;
    }
    const cc = this._easeC && this._easeC.day === S.day ? this._easeC : (this._easeC = { day: S.day });
    cc[owner] = val;
    return val;
  },

  /* the special events' once-a-day beats: the plague passing, the thaw,
     the kraken's launch clock and its rising (tests/specials.mjs) */
  specialsDaily() {
    // the plague passes on its appointed day
    if (S.plague && S.plague.until && !S.plague.lifted && S.day >= S.plague.until) {
      S.plague.lifted = true;
      if (S.stats) S.stats.plagueEndured = 1;
      this.log('🕊 The sickness passes — the village drums for new hands again.');
    }

    // the long winter thaws after a few days — the pall lifts
    if (S.winter && S.winter.days > 0) {
      S.winter.days--;
      if (S.winter.days === 0 && S.stats) S.stats.winterEndured = 1;
      if (S.winter.days === 0) this.log('🌤 The wind turns at last — the thaw comes, and the valley breathes again.');
    }

    /* the kraken stirs (SPECIAL EVENT, tests/specials.mjs): THE PLAYER'S
       alone — it used to spend its one visit on whichever tribe's boat came
       first, and half the time that was a rival boat off-screen. DELAY days
       after the player first puts a HULL on OPEN WATER (G.openWaterAt) it
       rises where their hulls are thickest, and every hull in its reach goes
       down (G.krakenRise). It is FORETOLD: a rumour on its day, then the
       omens (G.krakenOmen) at their shares of the delay, and it never rises
       before CFG.KRAKEN.omens of them have been shown — an omen owed on the
       day of the rise comes first and the rise waits a day. One visit per
       game. No omen and no rise draws the run's RNG (every choice is a hash
       of the seed). */
    if (S.kraken && S.kraken.avail && !S.kraken.ev) {
      const K = S.kraken, KR = CFG.KRAKEN;
      if (K.omens == null) K.omens = 0;
      if (!K.lore && S.day >= this.krakenLoreDay(S.seed)) {
        K.lore = true;
        this.log('🌊 The old fishers say something sleeps under the open water, older than the clan. None of them row past the shallows.', 'note', 7000);
      }
      const onOpen = u => u.owner === 'P' && Units.isNaval(u) && u.hp > 0 && this.openWaterAt(u.x | 0, u.y | 0);
      if (!K.launch) {
        if (S.units.some(onOpen)) { K.launch = S.day; K.day = S.day + (K.delay || 12); }
      } else {
        const at = KR.omenAt || [], n = K.omens;
        // an omen on its share of the delay — and past the rise day only the ones still OWED
        const due = n < at.length && S.day < K.day && S.day >= K.launch + Math.max(1, Math.round((K.delay || 12) * at[n]));
        const owed = S.day >= K.day && n < (KR.omens || 0);
        if (due || owed) this.krakenOmen();
        else if (S.day >= K.day && this.krakenRise()) {
          K.avail = false;                                    // ONE visit per game — the deep is spent
          K.done.P = true;
          this.specialFired();
        }
      }
    }
  },

  // the day the old fishers' rumour is told, hashed off the SEED STRING
  krakenLoreDay(seed) {
    const [a, b] = CFG.KRAKEN.loreDay || [6, 16];
    return a + Math.abs(hashSeed(String(seed == null ? '' : seed) + '::kraken-lore') | 0) % (b - a + 1);
  },
  // a hash in 0..1 of the seed and a word — the deep's choices draw no RNG
  _kh(word) { return (Math.abs(hashSeed(String(S.seed == null ? '' : S.seed) + '::kraken::' + word) | 0) % 100000) / 100000; },

  /* THE OMENS (CFG.KRAKEN.omenAt): told in the chronicle whatever the camera
     sees, and shown on the water where the player is looking (js/beasts.js
     draws S.kraken.omen; it lives `dur` seconds of sim time). In turn:
       0  a SHADOW wider than any boat passes slowly under the open water
       1  RINGS spread on still water by a boat, and the tip of an arm breaks
          the surface and slides back under
       2  a fishing boat is LOST without a trace (the one farthest out, while
          the player has another — rings on the water where it was), or else
          one cuts its nets and FLEES for home
     An omen with no hull to show it by falls back to the shadow. */
  krakenOmen() {
    const K = S.kraken, KR = CFG.KRAKEN, n = K.omens | 0;
    K.omens = n + 1;
    const open = u => Units.isNaval(u) && u.hp > 0 && this.openWaterAt(u.x | 0, u.y | 0);
    const mine = S.units.filter(u => u.owner === 'P' && open(u)).sort((a, b) => a.id - b.id);
    const pick = (list, w) => list.length ? list[Math.floor(this._kh(w + n) * list.length) % list.length] : null;
    const boats = S.units.filter(u => u.owner === 'P' && u.kind === 'fishboat' && u.hp > 0).sort((a, b) => a.id - b.id);
    let kind = n === 0 ? 'shadow' : n === 1 ? 'ripple' : 'boat';
    let at = null;
    if (kind === 'boat') {
      // the one farthest out from the hall: the deep keeps to the deep
      const tc = Bld.tcOf('P');
      const far = u => tc ? Math.hypot(u.x - Bld.cx(tc), u.y - Bld.cy(tc)) : 0;
      const lost = boats.length >= 2 ? boats.filter(open).sort((a, b) => far(b) - far(a) || a.id - b.id)[0] : null;
      if (lost) {
        const x = lost.x, y = lost.y;
        lost.krakenTaken = true;                  // no wreck, no line of its own: it is simply gone
        Units.damage(lost, 99999, 0, 'K');
        this.log('🌊 A fishing boat out on the deep water was there, and then it was not. No wreck, no oars, only rings on still water.', true, 7000);
        K.omen = { n, kind: 'ripple', x, y, t: 0, dur: KR.rippleS, arm: false };
        return;
      }
      const flee = pick(boats.filter(open), 'flee');
      const dock = flee && S.buildings.filter(b => b.owner === 'P' && b.key === 'dock' && !b.construction)
        .sort((a, b) => Math.hypot(Bld.cx(a) - flee.x, Bld.cy(a) - flee.y) - Math.hypot(Bld.cx(b) - flee.x, Bld.cy(b) - flee.y))[0];
      if (flee) {
        if (dock) Units.moveTo(flee, Bld.cx(dock), Bld.cy(dock)); else { flee.task = null; flee.path = null; }
        this.log('🎣 Your fishermen cut their nets and rowed for home. They will not say what touched the hull.', true, 7000);
        K.omen = { n, kind: 'ripple', x: flee.x, y: flee.y, t: 0, dur: KR.rippleS, arm: false };
        return;
      }
      kind = 'ripple';
    }
    const by = pick(mine, 'by');
    if (kind === 'ripple' && by) {
      // a tile or two off the boat, on open water
      const a = this._kh('a' + n) * Math.PI * 2;
      for (const d of [2.2, 1.6, 2.8, 1.2]) {
        const x = by.x + Math.cos(a) * d, y = by.y + Math.sin(a) * d;
        if (this.openWaterAt(x | 0, y | 0) && MapGen.onBoard(x | 0, y | 0)) { at = { x, y }; break; }
      }
      if (!at) at = { x: by.x, y: by.y + 0.6 };
      this.log('🌊 Rings spread across still water by your boat, and something pale broke the surface, then slid back under without a sound.', true, 7000);
      K.omen = { n, kind: 'ripple', x: at.x, y: at.y, t: 0, dur: KR.rippleS, arm: true };
      return;
    }
    // THE SHADOW: under open water by the player's hulls, else the nearest open water to home
    const src = by || pick(mine, 'sh') || (() => { const tc = Bld.tcOf('P'); return tc ? { x: Bld.cx(tc), y: Bld.cy(tc) } : null; })();
    if (src) at = MapGen.findNear(src.x | 0, src.y | 0, 12, (x, y) => MapGen.onBoard(x, y) && this.openWaterAt(x, y));
    if (at) at = { x: at.x + 0.5, y: at.y + 0.5 };
    const ang = this._kh('dir' + n) * Math.PI * 2;
    this.log('🌊 A shadow wider than any boat slid beneath the water, slow and deep, and was gone.' + (mine.length ? ' Your crews fell silent.' : ''), true, 7000);
    K.omen = at ? { n, kind: 'shadow', x: at.x, y: at.y, dx: Math.cos(ang), dy: Math.sin(ang), t: 0, dur: KR.shadowS } : null;
  },

  /* THE RISE (CFG.KRAKEN): where the player's hulls on open water are
     thickest — the one with the most hulls of any owner about it, the lowest
     id on a tie — the body comes up in the most open water within reach of
     it that keeps the most hulls in its reach (G.krakenBodyAt), and every
     hull in that reach, any owner's, is HELD for the rise and taken at the
     slam (G.krakenTake). False when the player has no hull out there. */
  krakenRise() {
    const K = S.kraken, KR = CFG.KRAKEN, reach = KR.reach;
    const open = u => Units.isNaval(u) && u.hp > 0 && this.openWaterAt(u.x | 0, u.y | 0);
    const mine = S.units.filter(u => u.owner === 'P' && open(u));
    if (!mine.length) return false;
    const all = S.units.filter(u => Units.isNaval(u) && u.hp > 0);
    let best = null;
    for (const a of mine) {
      const n = all.filter(o => Math.hypot(o.x - a.x, o.y - a.y) <= reach * 1.5).length;
      if (!best || n > best.n || (n === best.n && a.id < best.a.id)) best = { a, n };
    }
    const body = this.krakenBodyAt(best.a.x, best.a.y, all);
    const held = all.filter(o => Math.hypot(o.x - body.x, o.y - body.y) <= reach);
    for (const h of held) { h.path = null; h.task = null; }
    K.ev = { x: best.a.x, y: best.a.y, bx: body.x, by: body.y, boatId: best.a.id, held: held.map(h => h.id),
             owner: 'P', phase: 'rise', t: 0, slammed: false, took: [] };
    this.log('🐙 THE KRAKEN RISES FROM THE DEEP!', true, 6000);
    return true;
  },
  /* where the body comes up: a little way out from its prey, toward the
     most open water — never on the shore it is reaching across, and never
     hanging off the edge of the world (the art's rules, js/beasts.js, a pure
     function of the terrain, so the sim can stand on it). Every candidate
     middle within 3 tiles is scored by the wet ground under the BODY'S OWN
     WATER (KRAKEN.hull: an ellipse ~6 tiles by 5, its middle a little below
     the frame's), less a little for distance, plus the hulls (`hulls`, any
     owner) it would have in its reach. THE WHOLE DRAWN BODY STANDS ON THE
     BOARD: water is counted only on the board (MapGen.onBoard), and a
     candidate whose drawn box would hang past the board's edge ranks below
     every one that does not. */
  krakenBodyAt(x, y, hulls) {
    const C = CFG.KRAKEN, W = CFG.W, H = CFG.H, [rx, ry, dn] = C.hull, half = C.half;
    const wet = (wx, wy) => MapGen.onBoard(Math.floor(wx), Math.floor(wy)) && this.wetAt(wx, wy);
    let best = null;
    for (let dy = -3; dy <= 3; dy += 0.5) for (let dx = -3; dx <= 3; dx += 0.5) {
      const d = Math.hypot(dx, dy);
      if (d > 3) continue;
      const cx = x + dx, cy = y + dy;
      let n = 0, m = 0;
      for (let oy = -Math.ceil(ry); oy <= Math.ceil(ry); oy += 0.5) for (let ox = -Math.ceil(rx); ox <= Math.ceil(rx); ox += 0.5) {
        if ((ox / rx) * (ox / rx) + (oy / ry) * (oy / ry) > 1) continue;
        m++; if (wet(cx + ox, cy + dn + oy)) n++;
      }
      // the board is tiles 1..W-1 (the rim is off-map void)
      const over = Math.max(0, 1 - (cx - half)) + Math.max(0, cx + half - (W - 1)) +
                   Math.max(0, 1 - (cy - half)) + Math.max(0, cy + half - (H - 1));
      let k = 0;
      if (hulls) for (const u of hulls) if (Math.hypot(u.x - cx, u.y - cy) <= C.reach) k++;
      const sc = n / m - d * 0.04 - (over > 0 ? 2 + over : 0) + k * 0.15;
      if (!best || sc > best.sc) best = { x: cx, y: cy, sc };
    }
    return best ? { x: best.x, y: best.y } : { x, y };
  },
  /* THE TAKE, on the slam: every hull still within reach of the body — and
     every hull held for the rise — goes down, whoever's it is. Each one's
     own death line is the deep's (u.krakenTaken); the chronicle names the
     player's losses. */
  krakenTake(ev) {
    const KR = CFG.KRAKEN, held = new Set(ev.held || []), mine = [], theirs = [];
    for (const u of S.units.slice()) {
      if (!Units.isNaval(u) || u.hp <= 0) continue;
      if (!held.has(u.id) && Math.hypot(u.x - ev.bx, u.y - ev.by) > KR.reach) continue;
      (u.owner === 'P' ? mine : theirs).push(u);
    }
    const took = [];
    for (const u of mine.concat(theirs)) {
      took.push(u.id);
      u.krakenTaken = true;
      Units.damage(u, 99999, 0, 'K');
    }
    ev.took = took;
    const nm = u => ((CFG.UNITS[u.kind] && CFG.UNITS[u.kind].name) || 'boat').toLowerCase();
    const list = a => a.length === 1 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    if (mine.length) this.log('🐙 The kraken drags ' + (mine.length === 1 ? 'your ' + nm(mine[0]) : mine.length + ' of your ships') +
      ' under' + (mine.length > 1 ? ': ' + list(mine.map(nm)) : '') + (theirs.length ? ', and ' + theirs.length + ' more besides' : '') + '!', true, 7000);
    else if (theirs.length) this.log('🐙 The kraken drags ' + theirs.length + ' ship' + (theirs.length === 1 ? '' : 's') + ' under!', true, 6000);
    else this.log('🐙 The kraken lashes the empty water…', true);
  },

  /* THE DRY SUMMER (CFG.WILDFIRE, tests/specials.mjs). The day and the wind
     are hashed off the SEED STRING; the spread draws G.rand (the run's own
     seeded stream, like a combat roll). fireSite is the eligibility AND the
     ignition: the biggest 4-connected wood of standMin+ trees, at its tree
     farthest from any building, provided that is clearB+ tiles — asked of
     the terrain and the buildings as they stand (at the roll, generation
     facts; on the day, the town as it has grown). */
  fireDayOf(seed) {
    const C = CFG.WILDFIRE;
    return C.dayMin + Math.abs(hashSeed(String(seed == null ? '' : seed) + '::fire') | 0) % (C.dayMax - C.dayMin + 1);
  },
  fireWindOf(seed) {
    const a = (Math.abs(hashSeed(String(seed == null ? '' : seed) + '::wind') | 0) % 360) * Math.PI / 180;
    return [Math.cos(a), Math.sin(a)];
  },
  fireSite() {
    const W = CFG.W, H = CFG.H, t = S.map.terrain, C = CFG.WILDFIRE;
    const seen = new Uint8Array(W * H);
    let best = null;
    for (let i0 = 0; i0 < W * H; i0++) {
      if (seen[i0] || t[i0] !== T.FOREST) continue;
      const cells = [i0]; seen[i0] = 1;
      for (let h = 0; h < cells.length; h++) {
        const c = cells[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (!MapGen.onBoard(nx, ny)) continue;
          const j = ny * W + nx;
          if (seen[j] || t[j] !== T.FOREST) continue;
          seen[j] = 1; cells.push(j);
        }
      }
      if (cells.length < C.standMin || (best && cells.length <= best.cells.length)) continue;
      best = { cells };
    }
    if (!best) return null;
    let pick = null, far = -1;
    for (const c of best.cells) {
      const x = c % W, y = (c / W) | 0;
      let d = 1e9;
      for (const b of S.buildings) d = Math.min(d, Math.hypot(x + 0.5 - Bld.cx(b), y + 0.5 - Bld.cy(b)));
      if (d > far) { far = d; pick = { x, y }; }
    }
    return far >= C.clearB ? pick : null;
  },
  fireDaily() {
    const F = S.wildfire, C = CFG.WILDFIRE;
    if (!F || !F.avail || F.done || F.phase) return;
    if (!F.warned && S.day >= F.day - C.warnDays) {
      F.warned = true;
      if (typeof Assets !== 'undefined' && Assets.wantFx) Assets.wantFx('wildfire');   // its art, if not already asked
      this.log('☀️ No rain for weeks — the grass crackles underfoot and the great wood stands tinder-dry.', 'note', 6000);
    }
    if (S.day < F.day) return;
    const site = this.fireSite();
    if (!site) { F.avail = false; F.done = true; return; }   // the town grew into the wood: the summer passes
    F.phase = 'burn'; F.t = 0; F.spreadT = C.spreadS; F.bolt = { x: site.x, y: site.y, t: 0 };
    F.burning[site.y * CFG.W + site.x] = 0;
    F.struck = site.y * CFG.W + site.x;                      // the struck stand goes up at once (R.drawBurningWood)
    if (R.drawTileAt) R.drawTileAt(site.x, site.y);           // a burning stand leaves the bake
    this.specialFired();
    if (R.startle) R.startle(site.x + 0.5, site.y + 0.5, 14);
    this.log('⚡ Lightning finds the great wood — FIRE walks the trees! Fell a firebreak, or let it burn.', true, 8000);
  },
  fireTick(dt) {
    const F = S.wildfire, C = CFG.WILDFIRE, W = CFG.W;
    if (!F || !F.phase) return;
    F.t += dt;
    if (F.bolt) { F.bolt.t += dt; if (F.bolt.t > ((R.FIRE && R.FIRE.boltS) || 0.5)) F.bolt = null; }
    if (F.phase === 'rain') {
      if (F.t >= C.rainS) {
        F.phase = null; F.done = true; F.avail = false;
        if (S.stats) S.stats.wildfireEndured = 1;
        this.log('🌧 The rain comes at last and the fire drowns. The wood will grow back.', 'note', 5000);
      }
      return;
    }
    const bm = CFG.baseMode(S.mode), calm = bm === 'calm', cap = C.cap[bm] || C.cap.moderate;
    const keys = Object.keys(F.burning);
    for (const k of keys) {
      const i = +k;
      F.burning[k] += dt;
      const x = i % W, y = (i / W) | 0;
      // a building beside a burning tree catches (never on Calm; stone never burns)
      if (!calm) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const b = Bld.at(x + dx, y + dy);
        if (b && b.key !== 'wall' && b.key !== 'gate' && b.key !== 'tower' && b.hp > 0) Bld.damage(b, C.bldDps * dt, 'fire');
      }
      if (F.burning[k] >= C.burnS) {
        delete F.burning[k];
        F.burnt++;
        if (S.map.terrain[i] !== T.FOREST) { if (R.drawTileAt) R.drawTileAt(x, y); continue; }   // somebody felled it first
        /* THE BURNT WOOD (operator ruling on the retro gate: "burned out trees
           should not leave stumps… a new design for a burned forest tile,
           almost like a burned down building… it can NOT be used for creating
           a lumber mill after that… its period of being ash, and eventually it
           returns to grass"). The tile is T.RUIN — the game's own scar:
           walkable, no station's worked ground — marked on S.map.burnt with
           the day it burnt (R.burntGround draws it from that) and put on its
           OWN clock back to grass, never the wood's regrowth. */
        S.map.terrain[i] = typeof Tiers !== 'undefined' && Tiers.spent ? Tiers.spent(i, T.RUIN) : T.RUIN; S.map.resAmount[i] = 0;
        if (S.map.terrain[i] !== T.RUIN) { if (R.drawTileAt) R.drawTileAt(x, y); continue; }   // burnt at a hidden step: the rock it stood on
        (S.map.burnt || (S.map.burnt = {}))[i] = S.day;
        if (S.map.workedBy) delete S.map.workedBy[i];
        if (!S.map.decay) S.map.decay = {};
        S.map.decay[i] = S.day + C.ashDays;
        // seen, the burnt wood is painted (its trees still standing as snags,
        // R.snagAt); unseen, the stand comes back into the bake as memory holds
        // it (it left the cache while it burned)
        if (this.visibleAt(x, y)) R.updateTile(x, y); else if (R.drawTileAt) R.drawTileAt(x, y);
      }
    }
    F.spreadT -= dt;
    if (F.spreadT <= 0) {
      F.spreadT = C.spreadS;
      const live = Object.keys(F.burning).length;
      if (live && F.burnt + live < cap) {
        // the fire walks to the unburned tree that lies most DOWNWIND
        let best = -1, bs = -1e9;
        for (const k of Object.keys(F.burning)) {
          const i = +k, x = i % W, y = (i / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!MapGen.onBoard(nx, ny)) continue;
            const j = ny * W + nx;
            if (S.map.terrain[j] !== T.FOREST || F.burning[j] !== undefined) continue;
            const sc = (dx * F.wind[0] + dy * F.wind[1]) / Math.hypot(dx, dy) + this.rand() * 1.2;
            if (sc > bs) { bs = sc; best = j; }
          }
        }
        if (best >= 0) { F.burning[best] = 0; if (R.drawTileAt) R.drawTileAt(best % W, (best / W) | 0); }   // it leaves the bake as it catches
      }
      if (!Object.keys(F.burning).length) { F.phase = 'rain'; F.t = 0; }
    }
  },

  /* ANIMAL STRIFE (CFG.STRIFE, tests/specials.mjs §3d — the operator's
     replacement for the Great Migration). The day is hashed off the SEED
     STRING; the SITE is the wild's own open ground, asked of the terrain and
     the halls (at the roll, generation facts — the eligibility; on the day,
     the towns as they have grown): every tile of an (2·area+1)² square
     passable to a beast, clearHall+ from both halls, off a war band's yard,
     picked by a seed hash among those. The BOUT draws G.rand on the day (a
     combat roll, like the migration's head counts were), by weight. The two
     sides are set down facing each other across the site and marked
     `u.strife` 1 / 2 (riding in the save): Combat.hostileUnits makes the
     two sides enemies — the only other case beside predator and prey where
     the wild fights the wild — and Combat.strifeStep fights it. */
  strifeDayOf(seed) {
    const C = CFG.STRIFE;
    return C.dayMin + Math.abs(hashSeed(String(seed == null ? '' : seed) + '::strife') | 0) % (C.dayMax - C.dayMin + 1);
  },
  strifeSite(seed) {
    const C = CFG.STRIFE, W = CFG.W, H = CFG.H, A = C.area;
    const halls = ['P', 'A'].map(o => Bld.tcOf(o)).filter(Boolean);
    const camps = S.buildings.filter(b => b.key === 'raidercamp' && b.hp > 0);
    const yard = (CFG.RAIDER_CAMPS && CFG.RAIDER_CAMPS.chaseR || 6) + 2;
    const cands = [];
    for (let y = A + 1; y < H - A - 1; y++) for (let x = A + 1; x < W - A - 1; x++) {
      if (halls.some(h => Math.hypot(x + 0.5 - Bld.cx(h), y + 0.5 - Bld.cy(h)) < C.clearHall)) continue;
      if (camps.some(b => Math.hypot(x - b.x, y - b.y) < yard)) continue;
      let open = true;
      for (let dy = -A; dy <= A && open; dy++) for (let dx = -A; dx <= A; dx++)
        if (!MapGen.onBoard(x + dx, y + dy) || !Path.passable(x + dx, y + dy, 'W') || Bld.at(x + dx, y + dy)) { open = false; break; }
      if (open) cands.push(y * W + x);
    }
    if (!cands.length) return null;
    const i = cands[Math.abs(hashSeed(String(seed == null ? '' : seed) + '::strife-site') | 0) % cands.length];
    return { x: i % W, y: (i / W) | 0 };
  },
  // where a spot lies from the player's hall, in the words a herdsman would use
  compassFrom(x, y) {
    const tc = Bld.tcOf('P'); if (!tc) return 'wild';
    const a = Math.atan2(y + 0.5 - Bld.cy(tc), x + 0.5 - Bld.cx(tc));
    return ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  },
  strifeDaily() {
    const F = S.strife, C = CFG.STRIFE;
    if (!F || !F.avail || F.done || F.phase) return;
    if (!F.warned && S.day >= F.day - C.warnDays) {
      F.warned = true;
      const site = this.strifeSite(S.seed);
      this.log('🐺 Howling carries in from the ' + (site ? this.compassFrom(site.x, site.y) : 'wild') +
        ' all night — something out there is spoiling for a fight.', 'note', 6000);
    }
    if (S.day < F.day) return;
    const site = this.strifeSite(S.seed);
    if (!site) { F.avail = false; F.done = true; return; }   // the towns grew over the wild ground
    // the bout, by weight, on the run's own stream
    const keys = Object.keys(C.bouts), tot = keys.reduce((a, k) => a + C.bouts[k].w, 0);
    let r = this.rand() * tot, key = keys[keys.length - 1];
    for (const k of keys) { r -= C.bouts[k].w; if (r < 0) { key = k; break; } }
    const B = C.bouts[key], ax = this.rand() < 0.5 ? 1 : 0;   // they meet across x or across y
    F.phase = 'fight'; F.t = 0; F.x = site.x; F.y = site.y; F.bout = key; F.seenT = 0;
    const set = (side, [kind, lo, hi], sgn) => {
      const n = lo + ((this.rand() * (hi - lo + 1)) | 0), out = [];
      for (let i = 0; i < n; i++) {
        const spread = (i - (n - 1) / 2) * 0.9;
        const px = site.x + 0.5 + (ax ? sgn * 1.7 : spread), py = site.y + 0.5 + (ax ? spread : sgn * 1.7);
        const u = Units.spawn(kind, 'W', px, py); if (!u) continue;
        u.x = px; u.y = py; u.path = null; u.strife = side; u.anchor = { x: site.x + 0.5, y: site.y + 0.5 };
        // no two beasts are the same beast: vigour, and who is quickest off the mark
        u.hp = u.maxhp = Math.round(u.maxhp * (1 - C.vigour + this.rand() * 2 * C.vigour));
        u.cd = this.rand();
        // two packs of one kind wear two coats, so the eye can follow the fight
        if (side === 2 && kind === 'wolf' && B.a[0] === 'wolf') u.coat = 'pale';
        out.push(u);
      }
      return out;
    };
    const A1 = set(1, B.a, -1), A2 = set(2, B.b, 1);
    for (const u of A1) { const t = A2[0]; if (t) u.tUnit = t.id; }
    for (const u of A2) { const t = A1[0]; if (t) u.tUnit = t.id; }
    this.specialFired();
    if (R.startle) R.startle(site.x + 0.5, site.y + 0.5, 10);
    this.log('⚔ ANIMAL STRIFE — ' + B.say + ' are tearing into each other out in the ' +
      this.compassFrom(site.x, site.y) + '! Watch from a distance… or don\'t stumble into it.', true, 8000);
  },
  strifeTick(dt) {
    const F = S.strife, C = CFG.STRIFE;
    if (!F || F.phase !== 'fight') return;
    F.t += dt;
    if (this.visibleAt(F.x, F.y)) {
      F.seenT += dt;
      if (F.seenT >= C.seenS && S.stats && !S.stats.strifeSeen) S.stats.strifeSeen = 1;
    }
    const sides = [0, 0, 0];
    for (const u of S.units) if (u.strife && u.hp > 0) sides[u.strife]++;
    // the one still standing keeps the field; a stalemate breaks off at maxS
    if (sides[1] && sides[2] && F.t < C.maxS) {
      // anyone without a mark takes the nearest of the other side (a fresh
      // kill frees a jaw); Combat.acquire never re-marks a strife fighter
      for (const u of S.units) {
        if (!u.strife || u.tUnit) continue;
        let best = null, bd = 1e9;
        for (const o of S.units) if (o.strife && o.strife !== u.strife && o.hp > 0) {
          const d = Math.hypot(o.x - u.x, o.y - u.y); if (d < bd) { bd = d; best = o; }
        }
        if (best) u.tUnit = best.id;
      }
      return;
    }
    F.phase = null; F.done = true; F.avail = false;
    const left = S.units.filter(u => u.strife);
    for (const u of left) { u.strife = 0; u.tUnit = 0; u.charging = null; u.anchor = { x: u.x, y: u.y }; }
    const kind = left.length ? CFG.UNITS[left[0].kind].name.toLowerCase() : null;
    this.log(left.length
      ? '🐾 The strife is over — ' + (left.length > 1 ? left.length + ' ' + kind + (kind.endsWith('f') ? 'ves' : 's') : 'one ' + kind) +
        ' stand' + (left.length > 1 ? '' : 's') + ' over the dead, bloodied and dangerous.'
      : '🐾 The strife is over. Nothing walked away from it.', 'note', 6000);
  },

  /* STARFALL (CFG.STARFALL, tests/specials.mjs). The night is hashed off the
     SEED STRING onto the 12-day cycle's dark (days 11-12 of a cycle — a star
     wants the night) and the omen hangs in the sky the night before. The
     site is CONTESTED by construction: open 2x2 grass minHall+ from both
     halls, walkable from both doorsteps, with walking distances within
     `fair` of each other; a seed-hashed pick among them. At the roll that is
     a generation fact; on the night, the towns as they stand. Both tribes
     SEE it come down (the player's map is revealed there, the chief's
     ai.seen written) and both may run for it; the rival sends one hand after
     aiDelayS. The first VILLAGER at the crater takes the gold and the
     sky-iron; the two gold seams stay on the map for anyone to claim. */
  starfallDayOf(seed, mode) {
    const C = CFG.STARFALL, calm = CFG.baseMode(mode) === 'calm';
    const lo = calm ? C.calmMin : C.dayMin, hi = calm ? C.calmMax : C.dayMax;
    let d = lo + Math.abs(hashSeed(String(seed == null ? '' : seed) + '::star') | 0) % (hi - lo + 1);
    while ((d - 1) % 12 < 10) d++;
    return d;
  },
  _walkFrom(owner) {
    const W = CFG.W, dist = new Int32Array(W * CFG.H).fill(-1), q = [];
    for (const i of Units.homeSteps(owner)) if (dist[i] < 0) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const c = q[h], x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!MapGen.onBoard(nx, ny)) continue;
        const j = ny * W + nx;
        if (dist[j] >= 0 || !Path.passable(nx, ny, owner)) continue;
        dist[j] = dist[c] + 1; q.push(j);
      }
    }
    return dist;
  },
  starfallSite(seed) {
    const C = CFG.STARFALL, W = CFG.W, H = CFG.H, t = S.map.terrain;
    const pt = Bld.tcOf('P'), at = Bld.tcOf('A');
    if (!pt || !at) return null;
    const dP = this._walkFrom('P'), dA = this._walkFrom('A'), cands = [];
    // never in a war band's yard: the race is between the TOWNS, and a
    // crater among the tenders is a prize nobody's hand survives reaching
    const camps = S.buildings.filter(b => b.key === 'raidercamp');
    const campR = CFG.RAIDER_CAMPS.chaseR + 2;
    for (let y = 1; y < H - 2; y++) for (let x = 1; x < W - 2; x++) {
      let ok = true, wp = 1e9, wa = 1e9;
      for (let dy = 0; dy < 2 && ok; dy++) for (let dx = 0; dx < 2; dx++) {
        const i = (y + dy) * W + x + dx;
        if (t[i] !== T.GRASS || !MapGen.onBoard(x + dx, y + dy) || Bld.at(x + dx, y + dy) || MapGen.mtnShadow(x + dx, y + dy, t)) { ok = false; break; }
        if (dP[i] >= 0) wp = Math.min(wp, dP[i]);
        if (dA[i] >= 0) wa = Math.min(wa, dA[i]);
      }
      if (!ok || wp >= 1e9 || wa >= 1e9) continue;
      if (Math.hypot(x + 1 - Bld.cx(pt), y + 1 - Bld.cy(pt)) < C.minHall) continue;
      if (Math.hypot(x + 1 - Bld.cx(at), y + 1 - Bld.cy(at)) < C.minHall) continue;
      if (Math.abs(wp - wa) > C.fair * Math.max(wp, wa)) continue;
      if (camps.some(c => Math.hypot(x + 1 - Bld.cx(c), y + 1 - Bld.cy(c)) < campR)) continue;
      cands.push({ x, y, wp, wa });
    }
    if (!cands.length) return null;
    return cands[Math.abs(hashSeed(String(seed == null ? '' : seed) + '::star-site') | 0) % cands.length];
  },
  starfallDaily() {
    const F = S.starfall, C = CFG.STARFALL;
    if (!F || !F.avail || F.done || F.phase) return;
    if (!F.warned && S.day >= F.day - C.omenDays) {
      F.warned = true;
      if (typeof Assets !== 'undefined' && Assets.wantFx) Assets.wantFx('starfall');   // its art, if not already asked
      this.log('☄️ A star with a burning tail hangs in the night sky. The elders say it is coming down.', 'note', 6000);
    }
    if (S.day >= F.day) F.phase = 'night';   // it falls once the dark is deep (starfallTick)
  },
  starfallTick(dt) {
    const F = S.starfall, C = CFG.STARFALL;
    if (!F || !F.phase) return;
    if (F.phase === 'night') {
      if (S.day === F.day && S.dayT < CFG.DAY_MS * 0.45) return;
      const site = this.starfallSite(S.seed);
      if (!site) { F.phase = null; F.avail = false; F.done = true; return; }
      F.x = site.x; F.y = site.y; F.phase = 'fall'; F.t = 0;
      this.specialFired();
      return;
    }
    F.t += dt;
    if (F.phase === 'fall') { if (F.t >= C.fallS) this.starfallImpact(); return; }
    // 'down': the rival saw it fall too — one hand runs for it
    if (!F.aiSent && F.t >= C.aiDelayS) {
      F.aiSent = true;
      let v = null, vd = 1e9;
      for (const u of S.units) {
        if (u.owner !== 'A' || u.kind !== 'villager') continue;
        const d = Math.hypot(u.x - F.x - 1, u.y - F.y - 1);
        if (d < vd) { vd = d; v = u; }
      }
      if (v) Units.moveTo(v, F.x, F.y);
    }
    for (const u of S.units) {
      if (u.kind !== 'villager' || (u.owner !== 'P' && u.owner !== 'A')) continue;
      if (Math.abs(u.x - F.x - 1) <= 1.6 && Math.abs(u.y - F.y - 1) <= 1.6) { this.starfallClaim(u.owner); return; }
    }
  },
  starfallImpact() {
    const F = S.starfall, W = CFG.W;
    F.phase = 'down'; F.t = 0;
    // a crater of two seams on the diagonal, the other two cells scorched (they heal)
    const diag = (Math.abs(hashSeed(String(S.seed) + '::star-diag') | 0) & 1) === 0;
    // the rival's memory is written as the Prospector's is: made if it is not there yet
    if (S.ai && (!S.ai.seen || S.ai.seen.length !== W * CFG.H)) S.ai.seen = new Array(W * CFG.H).fill(0);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const x = F.x + dx, y = F.y + dy, i = y * W + x;
      const gold = diag ? dx === dy : dx !== dy;
      S.map.terrain[i] = gold ? T.GOLDORE : T.RUIN; S.map.resAmount[i] = 0;
      if (!gold) this.scheduleRevert(i);
      if (S.ai) S.ai.seen[i] = 1;
      R.updateTile(x, y);
    }
    this.reveal(F.x + 1, F.y + 1, 2);
    if (R.repaintCrater) R.repaintCrater();                   // the scar goes into the ground (R.craterPaint)
    if (window.Sound && Sound.play) Sound.play('impact');
    if (R.startle) R.startle(F.x + 1, F.y + 1, 16);
    if (R.startPlacePoof) { R.startPlacePoof(F.x, F.y, 2); R.startPlacePoof(F.x, F.y, 2, { delay: 260, scale: 0.7 }); }
    this.log('☄️ A STAR FALLS between the two towns! Sky-iron and gold lie in the crater — the first hands there take them.', true, 9000);
  },
  starfallClaim(owner) {
    const F = S.starfall, C = CFG.STARFALL;
    F.phase = null; F.done = true; F.avail = false; F.claimed = owner;
    F.iron = { [owner]: C.iron };
    if (R.repaintCrater) R.repaintCrater();                   // claimed, the crater goes cold
    if (owner === 'P') {
      S.res.gold += C.gold;
      if (S.stats) S.stats.starfallClaimed = 1;
      R.float(F.x + 1, F.y + 0.4, '+' + C.gold + ' gold', '#ffe9a3');
      this.log('☄️ Your people reach the crater first — ' + C.gold + ' gold, and sky-iron for the next ' + C.iron + ' soldiers you raise.', true, 7000);
    } else {
      S.ai.res.gold += C.gold;
      this.log('☄️ The rival tribe reached the fallen star first — its next soldiers will carry sky-iron.', true, 7000);
    }
  },
  // a fresh soldier of a tribe holding sky-iron takes one of its blades
  skyIron(u) {
    const F = S.starfall;
    if (!F || !F.iron || !(F.iron[u.owner] > 0) || !Units.isMilitary(u) || Units.isNaval(u)) return;
    F.iron[u.owner]--; u.atk += 1; u.skyIron = true;
  },

  /* THE SWALLOWED SUN (CFG.ECLIPSE, tests/specials.mjs). Its day is hashed
     off the SEED STRING (never G.rand) and moved forward onto a bright day,
     clear of the 12-day cycle's dusk window — an eclipse at dusk reads as
     the dusk. Who saw it coming is decided by what each tribe HOLDS:
     the Star Circle found, a finished level-3 Watchtower, or the Seer's
     boon for the player; its own level-3 tower for the rival. */
  eclipseDayOf(seed) {
    const C = CFG.ECLIPSE;
    let d = C.dayMin + Math.abs(hashSeed(String(seed == null ? '' : seed) + '::eclipse') | 0) % (C.dayMax - C.dayMin + 1);
    while ((d - 1) % 12 < 2 || (d - 1) % 12 > 7) d++;
    return d;
  },
  eclipseForetold(owner) {
    const l3 = Bld.list(owner).some(b => b.key === 'tower' && b.level >= 3 && Bld.done(b));
    if (owner !== 'P') return l3;
    const star = [S.relic, S.relic2].some(r => r && r.found && r.key === 'starcircle');
    return l3 || !!star || !!(S.boons && S.boons.P && S.boons.P.seer);
  },
  // 0 (bright) … 1 (dark) — the one read for the tint, the vision and the waves
  eclipseDark() {
    const E = S.eclipse, C = CFG.ECLIPSE;
    if (!E || !E.phase) return 0;
    return E.phase === 'dim' ? Math.min(1, E.t / C.dimS) : E.phase === 'dark' ? 1 : Math.max(0, 1 - E.t / C.backS);
  },
  // a sighted thing in the dark sees this far (halls and level-3 towers keep their sight).
  // `owner` is asked by the RIVAL's own vision (AI.updateVision): THE SWALLOWED
  // SUN, the card (js/deckfx-rival.js), darkens their sky alone
  sightIn(r, b, owner) {
    if (this.eclipseDark() < 0.5 &&
        !(owner === 'A' && window.Deck && Deck.sunOver && Deck.sunOver('A'))) return r;
    if (b && (b.key === 'tc' || (b.key === 'tower' && b.level >= 3))) return r;
    return Math.max(1, Math.floor(r * CFG.ECLIPSE.vision + 0.25));   // 3 → 1, 4 → 2, 6 → 3
  },
  eclipseDaily() {
    const E = S.eclipse, C = CFG.ECLIPSE;
    if (!E || !E.avail || E.done || E.phase) return;
    if (!E.warned && S.day >= E.day - C.warnDays && this.eclipseForetold('P')) {
      E.warned = true; E.foretold = true;
      this.log('🌑 The old stones agree: in ' + (E.day - S.day) + ' days the sun will be eaten at noon. Let no one fear it.', 'note', 7000);
    }
    if (S.day < E.day) return;
    E.phase = 'dim'; E.t = 0;
    // a tribe it catches unwarned downs tools for the day (Bld.dailyProduction)
    E.cut = { day: S.day, P: !E.foretold, A: !this.eclipseForetold('A') };
    this.specialFired();
    if (!E.foretold) this.log('🌑 The light is going wrong — something is eating the sun! The village drops its tools and stares.', true, 7000);
    else this.log('🌑 The sun is swallowed, as the stones foretold. The work goes on.', 'note', 6000);
  },
  /* …AND THE PEOPLE STOP AND STARE (operator, on the retro gate: "the enemy
     should pause as well — I could see them still walking in the
     background"). For the whole act — the dimming, the dark and the slow
     return — every unit of a tribe the sky caught UNWARNED (cut[owner])
     stands where it is and looks up: no step, no swing, no task ticks
     (Units.update skips it; R.unitPose holds it in its idle). Three things
     break the stare: a FIGHT (a unit holding a mark — Combat.acquire still
     hands one to a unit the wilds come for, so nobody is cut down gawping),
     the PLAYER'S OWN HAND (a unit the player selects is theirs to command for
     the rest of the act — G._eclFree, a WeakSet: flow state, never in a
     save), and a WARNING (a foretold tribe works on). The WILD stops too, and
     so do the war bands (the operator's "enemy still walking" in the first
     cut's video was the deer): herds stand, an idle wolf holds its ground, a
     band on the march waits — anything already in a fight keeps fighting. */
  _eclFree: null,
  eclipseAwe(u) {
    /* THE SWALLOWED SUN, the card (js/deckfx-rival.js): the dark is over the
       RIVAL alone, and every one of their people not already fighting stands
       and stares. Never the wild, never the war bands, never the player's
       own — their seers warned them. */
    if (u.owner === 'A' && !u.tUnit && !u.tBld && window.Deck && Deck.sunOver && Deck.sunOver('A')) return true;
    const E = S.eclipse;
    if (!E || !E.phase || !E.cut) return false;
    // the two tribes by their warning; the wild and the war bands have none
    if ((u.owner === 'P' || u.owner === 'A') && !E.cut[u.owner]) return false;
    if (u.tUnit || u.tBld) return false;
    if (u.owner === 'P') {
      const fr = this._eclFree || (this._eclFree = new WeakSet());
      if (fr.has(u)) return false;
      const sel = UI.sel;
      if (sel && ((sel.type === 'unit' && sel.id === u.id) || (sel.type === 'group' && sel.ids && sel.ids.includes(u.id)))) {
        fr.add(u); return false;
      }
    }
    return true;
  },
  eclipseTick(dt) {
    const E = S.eclipse, C = CFG.ECLIPSE;
    if (!E || !E.phase) return;
    E.t += dt;
    if (E.phase === 'dim' && E.t >= C.dimS) { E.phase = 'dark'; E.t = 0; if (R.startle) R.startle(); }
    else if (E.phase === 'dark' && E.t >= C.darkS) { E.phase = 'back'; E.t = 0; }
    else if (E.phase === 'back' && E.t >= C.backS) {
      E.phase = null; E.done = true; E.avail = false; this._eclFree = null;
      if (S.stats) S.stats.eclipseEndured = 1;
      this.log('☀️ The sun comes back out of the dark, a sliver at a time.', 'note', 5000);
    }
  },

  /* WORN PATHS (CFG.WEAR, tests/worn-paths.mjs). noteWear is asked by
     Units.update for every unit that changes tile; it keeps only a WORK
     trip (a villager walking with one of CFG.WEAR.tasks) onto open grass,
     the player's always and the rival's only where the player can see it
     — a path worn in the fog would draw the rival's town onto the map. A
     tile is stamped once per day (_wearToday, module state: a reload
     mid-day loses at most that day's stamps), and wearDaily turns the day's
     stamps into distinct-day counts and the counts into levels, repainting
     only the tiles whose level moved. */
  _wearToday: null,
  wearLevelOf(d) { const L = CFG.WEAR.levels; return d >= L[2] ? 3 : d >= L[1] ? 2 : d >= L[0] ? 1 : 0; },
  wearLevel(x, y) {
    if (window.Roads && Roads.on()) return 0;   // built roads replace the worn paths (js/roads.js)
    const w = S.map && S.map.wear; if (!w) return 0;
    const e = w[y * CFG.W + x];
    return e ? this.wearLevelOf(e[0]) : 0;
  },
  noteWear(u, x, y) {
    if (window.Roads && Roads.on()) return;
    if (!Units.isVillager(u) || !u.task || !CFG.WEAR.tasks.includes(u.task.type)) return;
    if (u.owner !== 'P' && !(u.owner === 'A' && this.visibleAt(x, y))) return;
    if (!this.wearable(x, y)) return;
    (this._wearToday || (this._wearToday = new Set())).add(this.wearPull(x, y));
  },
  wearable(x, y) {
    const t = MapGen.onBoard(x, y) ? S.map.terrain[y * CFG.W + x] : -1;
    return (t === T.GRASS || t === T.RAMP) && !Bld.at(x, y);   // a ramp wears like the grass: the road up the terrace
  },
  /* THE ROAD TAKES THE STEP (CFG.WEAR.pull). A foot that lands beside a path
     already walked `pull` more days than its own tile credits the PATH: the
     parallel rut a crowd of slightly different routes would wear never gets
     started, and the road it would have shadowed gets the traffic instead.
     The most-worn wearable neighbour wins — the four beside it before the
     four across its corners, so a tie goes to the nearest ground and the
     pick is deterministic; a tile that is itself the most worn keeps it. */
  _PULL8: [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]],
  wearPull(x, y) {
    const W = S.map.wear, i0 = y * CFG.W + x, own = W && W[i0] ? W[i0][0] : 0;
    if (!W) return i0;
    let best = i0, bc = own + CFG.WEAR.pull - 1;
    for (const [dx, dy] of this._PULL8) {
      const nx = x + dx, ny = y + dy, j = ny * CFG.W + nx, e = W[j];
      if (!e || e[0] <= bc || !this.wearable(nx, ny)) continue;
      best = j; bc = e[0];
    }
    return best;
  },
  /* how many tiles stand at trodden earth or better — the route search asks
     it before paying for a weighted search (Units.wearPrefer); recounted by
     wearDaily and on load, module state, never in a save */
  _wearRoads: 0,
  countWearRoads() {
    if (window.Roads && Roads.on()) return this._wearRoads = 0;
    const W = S.map && S.map.wear, L = CFG.WEAR.levels[CFG.WEAR.fastLv - 1];
    let n = 0;
    if (W) for (const k in W) if (W[k][0] >= L) n++;
    return this._wearRoads = n;
  },
  wearDaily() {
    const W = S.map && S.map.wear; if (!W) return;
    const C = CFG.WEAR, moved = [];
    const today = this._wearToday; this._wearToday = null;
    if (today) for (const i of today) {
      const e = W[i] || (W[i] = [0, 0]), was = this.wearLevelOf(e[0]);
      e[0] = Math.min(C.cap, e[0] + 1); e[1] = S.day;
      if (this.wearLevelOf(e[0]) !== was) moved.push(i);
    }
    // an unused tile drops a level every C.decay days: the town moved on
    for (const k in W) {
      const e = W[k], idle = S.day - e[1];
      if (idle <= 0 || idle % C.decay) continue;
      const was = this.wearLevelOf(e[0]);
      e[0] = was <= 1 ? 0 : C.levels[was - 2];
      if (e[0] <= 0) delete W[k];
      if (this.wearLevelOf(e[0]) !== was) moved.push(+k);
    }
    this.countWearRoads();
    if (moved.length && R.terrainCache) {
      const list = moved.sort((a, b) => a - b).map(i => [i % CFG.W, (i / CFG.W) | 0]);
      if (list.length <= 6) R.drawTilesAt(list);
      else { R.pendRepaint(list); R._repaintQ.sort((a, b) => a[1] - b[1] || a[0] - b[0]); }
    }
  },

  /* THE ONE WEIGHTED PICK (tests/specials.mjs). u0 decides whether the run
     gets an event at all, u1 which — over the pool entries that this mode
     allows AND this map can stage. Pure: same numbers, same world, same key. */
  pickSpecial(mode, u0, u1) {
    const SP = CFG.SPECIALS;
    const keys = Object.keys(SP.pool).filter(k => SP.pool[k].modes.includes(mode) && this.specialElig(k));
    if (!keys.length || u0 >= SP.chance) return null;
    const tot = keys.reduce((a, k) => a + (SP.pool[k].w || 1), 0);
    let r = u1 * tot;
    for (const k of keys) { r -= (SP.pool[k].w || 1); if (r < 0) return k; }
    return keys[keys.length - 1];
  },
  /* NO DEAD ROLLS: can this map ever stage the event? Asked of GENERATION
     FACTS only — terrain and the halls as founded — never of G.rand or of
     anything the run has done, so the pick stays a pure function of the seed. */
  specialElig(key) {
    const def = CFG.SPECIALS.pool[key];
    const test = def && def.elig;
    if (!test) return true;
    if (test === 'openWater') return this.openWaterNearHome('P');
    if (test === 'woodStand') return !!this.fireSite();
    if (test === 'wildGround') return !!this.strifeSite(S.seed);
    if (test === 'contested') return !!this.starfallSite(S.seed);
    return true;
  },
  // open water a hull could be launched onto from home: an open-water tile
  // (G.openWaterAt) within KRAKEN.near of the hall with walkable shore beside
  // it that the village can actually reach
  openWaterNearHome(owner) {
    const tc = Bld.tcOf(owner); if (!tc) return false;
    const home = Units.homeSteps(owner).map(i => ({ x: i % CFG.W, y: (i / CFG.W) | 0 }));
    const reach = Path.reachFrom(home);
    if (!reach) return false;
    const W = CFG.W, H = CFG.H, R = CFG.KRAKEN.near, cx = Bld.cx(tc), cy = Bld.cy(tc);
    for (let y = Math.max(0, (cy - R) | 0); y <= Math.min(H - 1, (cy + R) | 0); y++)
      for (let x = Math.max(0, (cx - R) | 0); x <= Math.min(W - 1, (cx + R) | 0); x++) {
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > R || !this.openWaterAt(x, y)) continue;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + ox, ny = y + oy;
          if (MapGen.inB(nx, ny) && reach[ny * W + nx]) return true;
        }
      }
    return false;
  },
  // the plague's earliest day, hashed off the SEED STRING (never G.rand)
  plagueFrom(seed) {
    const P = CFG.PLAGUE;
    return P.from + Math.abs(hashSeed(String(seed == null ? '' : seed) + '::plague') | 0) % (P.spread + 1);
  },
  // the armed event has happened: remember the day (telemetry's special_day)
  specialFired() { if (!S.specialDay) S.specialDay = S.day || 1; },

  /* WATER BODIES — every WATER tile labelled with its 4-connected body, each
     body with its size and whether it reaches the map's edge. One flood,
     cached per day AND per map (sappers reshape the water; a new world must
     never read the last one's labels — the old edge cache was keyed on the
     day alone, and every world starts on day 1). */
  _waterBodies() {
    const W = CFG.W, H = CFG.H, T_ = S.map.terrain;
    const c = this._wb;
    if (c && c.day === S.day && c.terr === T_ && c.W === W) return c;
    const id = new Int32Array(W * H).fill(-1), size = [], edge = [], q = [];
    for (let s0 = 0; s0 < W * H; s0++) {
      if (T_[s0] !== T.WATER || id[s0] >= 0) continue;
      const b = size.length; let n = 0, e = false;
      id[s0] = b; q.length = 0; q.push(s0);
      for (let h = 0; h < q.length; h++) {
        const i = q[h], x = i % W, y = (i / W) | 0; n++;
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) e = true;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + ox, ny = y + oy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx;
          if (id[j] >= 0 || T_[j] !== T.WATER) continue;
          id[j] = b; q.push(j);
        }
      }
      size.push(n); edge.push(e);
    }
    return (this._wb = { day: S.day, terr: T_, W, id, size, edge });
  },
  // does this water tile's whole BODY of water touch the map's edge? A
  // landlocked lake never reaches the rim.
  waterReachesEdge(sx, sy) {
    const W = CFG.W, H = CFG.H;
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return false;
    const wb = this._waterBodies(), b = wb.id[sy * W + sx];
    return b >= 0 && wb.edge[b];
  },
  // OPEN WATER — where something that lives in the deep can surface: a body
  // that reaches the map's edge, or one big enough to hide it (KRAKEN.bodyMin).
  // A pond is never open water; a great inland lake is.
  openWaterAt(sx, sy) {
    const W = CFG.W, H = CFG.H;
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return false;
    const wb = this._waterBodies(), b = wb.id[sy * W + sx];
    return b >= 0 && (wb.edge[b] || wb.size[b] >= CFG.KRAKEN.bodyMin);
  },
  // any water at all under a point (tiles, fractional) — lake, sea or a
  // flooded moat: where a card's fire may not stand and its debris sinks
  wetAt(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (!MapGen.inB(tx, ty)) return false;
    const t = S.map.terrain[MapGen.idx(tx, ty)];
    return t === T.WATER || t === T.MOAT;
  },

  /* THE KRAKEN'S ACT, on sim time (CFG.KRAKEN's beats): RISE (the whole
     beast comes up out of its own sea), STRIKE (every arm rears and comes
     down — the TAKE lands `slam` into it, G.krakenTake), THRASH (it looms
     over the wreck), SINK. Every hull it held stays held until the slam: an
     order cannot sail one out of its reach. No fleet drives it off; the
     village that lives through it scores the tale (krakenSlain). The omen on
     the water runs its own clock here too. */
  krakenTick(dt) {
    const K = S.kraken;
    if (!K) return;
    if (K.omen) { K.omen.t += dt; if (K.omen.t > (K.omen.dur || 0)) K.omen = null; }
    const ev = K.ev;
    if (!ev) return;
    const C = CFG.KRAKEN;
    if (ev.bx == null) {                       // an act from before the whole beast rose (an older save)
      const b = this.krakenBodyAt(ev.x, ev.y);
      ev.bx = b.x; ev.by = b.y;
      ev.held = ev.boatId >= 0 ? [ev.boatId] : [];
      ev.slammed = ev.phase !== 'rise'; ev.took = ev.took || [];
      if (ev.phase === 'rise') ev.t = Math.min(ev.t, C.rise);
    }
    ev.t += dt;
    const hold = () => { for (const id of ev.held || []) { const u = Units.get(id); if (u) { u.path = null; if (u.task && u.task.type === 'move') u.task = null; } } };
    if (ev.phase === 'rise') {
      hold();
      if (ev.t > C.rise) { ev.phase = 'strike'; ev.t = 0; }
    } else if (ev.phase === 'strike') {
      if (!ev.slammed) hold();
      if (!ev.slammed && ev.t >= C.slam) { ev.slammed = true; this.krakenTake(ev); }
      if (ev.t > C.strike) { ev.phase = 'thrash'; ev.t = 0; }
    } else if (ev.phase === 'thrash') {
      if (ev.t > C.thrash) { ev.phase = 'sink'; ev.t = 0; }
    } else if (ev.phase === 'sink' && ev.t > C.sink) {
      K.ev = null;
      if (ev.owner === 'P' && S.stats) S.stats.krakenSlain = 1;   // the village lived through it: a tale worth 500 points
      if (ev.owner === 'P') this.log('🐙 The kraken sinks back into the deep. The water is still again.', 'note', 6000);
    }
  },

  /* ---- SPECIAL EVENT: the black dragon ----
     It owes the player nothing; it just likes fire. When an enemy army masses
     at the gates and the odds are stacked, it sweeps in from the horizon,
     burns the line to ash, and leaves. Once per game, if the game rolled it
     at all (Moderate/Hard, ~1 in 3.5). */
  maybeDragon() {
    const D = S.dragon;
    if (!D || !D.avail || D.done || D.ev || S.over) return;
    if (S.day < CFG.DRAGON.minDay) return;
    const tc = Bld.tcOf('P');
    if (!tc) return;
    const cx = Bld.cx(tc), cy = Bld.cy(tc);
    // "the army": rival soldiers and barbarian raiders alike
    const foes = S.units.filter(u => (u.owner === 'A' || u.owner === 'R') &&
      (Units.isMilitary(u) || u.owner === 'R') && !Units.isNaval(u) &&
      Math.hypot(u.x - cx, u.y - cy) < CFG.DRAGON.radius);
    if (foes.length < CFG.DRAGON.foesMin) return;
    const mine = S.units.reduce((n, u) => n + (u.owner === 'P' && Units.isMilitary(u) &&
      Math.hypot(u.x - cx, u.y - cy) < CFG.DRAGON.radius + 3 ? 1 : 0), 0);
    if (mine * 2 > foes.length) return;          // only when the hour is dark
    D.done = true;
    this.specialFired();
    const mx = foes.reduce((a, u) => a + u.x, 0) / foes.length;
    const my = foes.reduce((a, u) => a + u.y, 0) / foes.length;
    const fromLeft = mx < CFG.W / 2;
    D.ev = { phase: 'fly', t: 0, x: fromLeft ? -3 : CFG.W + 3, y: my - 5,
             tx: mx, ty: my, dir: fromLeft ? 1 : -1,
             victims: foes.map(u => u.id) };
    this.log('🐉 A vast black shape crests the horizon…', true, 5200);
  },

  /* ---- gate for the POSITIVE specials (Returning Sons, Buried Cache) ----
     Help only comes to a village truly on its knees: the defenses have been
     BREACHED (a building lost to enemy fire), every soldier is gone, and at
     least five real minutes have been played. Before that, no miracles. */
  positiveGate() {
    if ((S.playtime || 0) < 300) return false;                          // 5 minutes of real play
    if (!S.breachedP) return false;                                     // the wall must have failed first
    return !S.units.some(u => u.owner === 'P' && Units.isMilitary(u));  // and nobody left to hold the line
  },

  /* ---- SPECIAL EVENT: the Returning Sons ----
     Years ago, sons and daughters of this village rode out and never wrote
     home. When the line breaks — defenses breached, foes at the hall, not a
     soldier left to hold them — the horn is finally answered: five riders
     appear at the world's edge and ride in, the player's to command. A
     lifeline, not an army. */
  maybeSons() {
    const E = S.sons;
    if (!E || !E.avail || E.done || S.over) return;
    if (S.day < 15 || !this.positiveGate()) return;
    const tc = Bld.tcOf('P'); if (!tc) return;
    const cx = Bld.cx(tc), cy = Bld.cy(tc);
    const foes = S.units.filter(u => (u.owner === 'A' || u.owner === 'R') &&
      (Units.isMilitary(u) || u.owner === 'R') && !Units.isNaval(u) &&
      Math.hypot(u.x - cx, u.y - cy) < 10);
    if (foes.length < 4) return;
    E.done = true; E.avail = false;
    this.specialFired();
    if (S.stats) S.stats.sonsAnswered = 1;
    // they appear at the EDGE of the map, about a fifth of the map out from
    // home, on whatever stretch of the border lies farthest from the foe
    const mx = foes.reduce((a, u) => a + u.x, 0) / foes.length;
    const my = foes.reduce((a, u) => a + u.y, 0) / foes.length;
    const want = Math.max(CFG.W, CFG.H) * 0.2;
    const cands = [];
    const consider = (x, y) => cands.push({
      x, y,
      s: Math.abs(Math.hypot(x - cx, y - cy) - want)                      // ~20% of the map from home…
        + Math.max(0, 16 - Math.hypot(x - mx, y - my)) * 1.5,             // …and never on the foe's side
    });
    for (let x = 1; x < CFG.W - 1; x++) { consider(x, 1); consider(x, CFG.H - 2); }
    for (let y = 2; y < CFG.H - 2; y++) { consider(1, y); consider(CFG.W - 2, y); }
    cands.sort((a, b) => a.s - b.s);
    // the best-scoring stretch of border that actually offers open ground
    // THEY CAN RIDE HOME FROM (EVT-11: three arrivals in ten used to land on
    // a shore or an island no road joins to the hall) — a tight search (r 2)
    // so the arrival stays pressed against the world's edge
    const home = Units.homeSteps('P').map(i => ({ x: i % CFG.W, y: (i / CFG.W) | 0 }));
    const reach = Path.reachFrom(home);
    const ok = (x, y) => Path.passable(x, y, 'P') && !Bld.at(x, y) && (!reach || reach[y * CFG.W + x]);
    let ex = -1, ey = -1;
    for (const c of cands) {
      const spot2 = MapGen.findNear(c.x, c.y, 2, ok);
      if (spot2) { ex = spot2.x; ey = spot2.y; break; }
    }
    // no stretch of the border joins home: they come out of the farthest
    // ground the village can reach on the side away from the foe
    if (ex < 0 && reach) {
      let best = -1;
      for (let i = 0; i < reach.length; i++) {
        if (!reach[i]) continue;
        const x = i % CFG.W, y = (i / CFG.W) | 0;
        if (Bld.at(x, y)) continue;
        const sc = Math.hypot(x - cx, y - cy) + Math.min(16, Math.hypot(x - mx, y - my)) * 1.5;
        if (sc > best) { best = sc; ex = x; ey = y; }
      }
    }
    if (ex < 0) { ex = cx | 0; ey = cy | 0; }
    let n = 0;
    for (let i = 0; i < 5; i++) {
      const spot = MapGen.findNear(ex, ey, 3, ok);
      if (!spot) continue;
      // spawn() centres on the tile: the jitter stays inside it (it used to
      // reach 1.1 tiles down, onto whatever lay south — a shore, a wall)
      const r = Units.spawn('rider', 'P', spot.x + (i % 2) * 0.3 - 0.15, spot.y + (i % 3) * 0.25 - 0.25);
      const home = MapGen.findNear(cx | 0, (cy | 0) + 2, 4, (x, y) => Path.passable(x, y, 'P') && !Bld.at(x, y));
      if (home) Units.moveTo(r, home.x, home.y);
      R.float(spot.x + 0.5, spot.y, '🐎', '#e8c15a');
      n++;
    }
    if (n) this.log('🐎 Hoofbeats on the wind — the horn is answered! Your sons and daughters heed the call for support: ' + n + ' riders appear at the world\u2019s edge and race for home!', true, 8000);
  },

  /* ---- SPECIAL EVENT: the Buried Cache ----
     When the village is scraping the bottom of every basket, an old map
     corner surfaces: a hoard buried a stone's throw from camp, on the side
     away from any foes. A villager must WALK to it and dig — then food,
     timber and stone pour out, along with a dead uncle's legendary work
     songs (the next 5 recruits train in half the time). */
  maybeCache() {
    const E = S.cache;
    if (!E || E.done || S.over) return;
    if (E.ev) return this.cacheClaimCheck();   // buried and waiting for a spade
    if (!E.avail) return;
    if (S.day < 12 || !this.positiveGate()) return;
    /* a basket scraped bare — food OR timber (EVT-V03). It used to demand
       BOTH at the same pulse, on top of the breach and the lost army, and
       in 24 force-armed games it never once came true: a dead slot. */
    if (S.res.food > 60 && S.res.wood > 50) return;
    const tc = Bld.tcOf('P'); if (!tc) return;
    const cx = Bld.cx(tc), cy = Bld.cy(tc);
    // bury it opposite the nearest hostile (or any open side when at peace)
    const foe = Combat.nearestUnit(cx, cy, 30, o => (o.owner === 'A' || o.owner === 'R') && Units.isMilitary(o));
    const ang = foe ? Math.atan2(cy - foe.y, cx - foe.x) : G.rand() * Math.PI * 2;
    let reach = null;
    for (let tries = 0; tries < 14; tries++) {
      const a2 = ang + (G.rand() - 0.5) * 1.2, d = 5 + G.rand() * 3;
      const x = Math.round(cx + Math.cos(a2) * d), y = Math.round(cy + Math.sin(a2) * d);
      if (!MapGen.inB(x, y) || !Path.passable(x, y, 'P') || Bld.at(x, y)) continue;
      // a villager must be able to WALK there and dig (EVT-12)
      if (!reach) reach = Path.reachFrom(Units.homeSteps('P').map(i => ({ x: i % CFG.W, y: (i / CFG.W) | 0 }))) || new Uint8Array(0);
      if (!reach[y * CFG.W + x]) continue;
      E.avail = false; E.ev = { x, y, t: 0 };
      this.specialFired();
      G.reveal(x, y, 2);
      this.log('✨ A weathered map corner pokes from the soil — a hoard lies buried just beyond the huts! Send a villager to dig it up.', true, 7000);
      return;
    }
  },
  cacheClaimCheck() {
    const ev = S.cache.ev; if (!ev) return;
    const digger = S.units.find(u => u.owner === 'P' && Units.isVillager(u) &&
      Math.hypot(u.x - (ev.x + 0.5), u.y - (ev.y + 0.5)) < 0.9);
    if (!digger) return;
    S.cache.ev = null; S.cache.done = true;
    S.res.food += 300; S.res.wood += 300; S.res.stone += 300;
    S.trainDiscount = 5;
    if (S.stats) S.stats.cacheDug = 1;
    R.float(ev.x + 0.5, ev.y, '🍖 🪵 🪨 +300', '#e8c15a');   // icon-first, like every other price
    this.log('🪙 The spade rings on oak — your great-uncle\u2019s lost hoard! Food, timber, stone… and his legendary work songs (next 5 recruits train TWICE as fast).', false, 8000);
  },

  /* ---- SPECIAL EVENT: the Long Winter ----
     It does not strike the desperate — it strikes the COMFORTABLE. When the
     player's granary swells fat, a killing winter falls on the whole valley:
     BOTH villages lose half their food and two of their food-works (farms
     razed, fishing boats crushed in the ice), fairly, from what each side
     actually has. A cold pall hangs over the world for a few days. */
  maybeWinter() {
    const E = S.winter;
    if (!E || !E.avail || E.done || S.over) return;
    if (S.day < 30) return;
    if (S.res.food < 800) return;                       // punishes the boom, never the bust
    E.done = true; E.avail = false; E.days = 3;
    this.specialFired();
    const cull = (owner) => {
      const bag = owner === 'P' ? S.res : S.ai.res;
      bag.food = Math.round(bag.food * 0.5);
      // two food-works fall: farms and fishing boats, whatever they actually have
      const works = [];
      for (const b of Bld.list(owner)) if (b.key === 'farm' && Bld.done(b)) works.push({ farm: b });
      for (const u of S.units) if (u.owner === owner && u.kind === 'fishboat') works.push({ boat: u });
      let lost = 0;
      for (let k = 0; k < 2 && works.length; k++) {
        const w = works.splice((G.rand() * works.length) | 0, 1)[0];
        if (w.farm) { Bld.removeToRuin(w.farm); lost++; }
        else { Units.damage(w.boat, 99999, 0, 'W'); lost++; }
      }
      return lost;
    };
    const pl = cull('P'), al = cull('A');
    this.log('❄️ A wind out of the north that does not stop — the LONG WINTER falls on the valley. Granaries dwindle by half and the fields lie dead under the snow (' + pl + ' of your food-works lost; the rival suffers the same).', true, 8000);
  },

  /* ---- SPECIAL EVENT: the Plague ----
     It comes when the lanes are fullest. At the village's crowded peak, a
     sickness walks hut to hut: FIVE villagers keel over where they stand
     (a visible dying fall, not a number), and no new villagers can be
     trained for 5 days while the village buries and scrubs and grieves. */
  maybePlague() {
    const E = S.plague;
    if (!E || !E.avail || E.done || S.over) return;
    if (S.day < (E.from || CFG.PLAGUE.from)) return;
    const vills = S.units.filter(u => u.owner === 'P' && Units.isVillager(u) && !u.dieT);
    if (vills.length < 7) return;
    if (Units.popUsed('P') < Bld.popCap('P') * 0.85) return;   // strikes the boom, not the bust
    E.done = true; E.avail = false;
    E.until = S.day + 5; E.lifted = false;
    this.specialFired();
    for (let k = 0; k < 5 && vills.length; k++) {
      const v = vills.splice((G.rand() * vills.length) | 0, 1)[0];
      v.dieT = 2.4; v.task = null; v.tUnit = 0; v.tBld = 0; v.path = null;
      R.float(v.x, v.y - 0.6, '☠', '#a5c86a');
    }
    this.log('☠️ A sickness walks hut to hut — five villagers fall where they stand. No new hands will answer the drum for 5 days.', true, 8000);
  },

  dragonTick(dt) {
    const D = S.dragon;
    if (!D) return;
    for (let i = (D.ash || []).length - 1; i >= 0; i--) {   // ash blows away
      D.ash[i].ttl -= dt;
      if (D.ash[i].ttl <= 0) D.ash.splice(i, 1);
    }
    for (let i = (D.fire || []).length - 1; i >= 0; i--) {  // the fire line burns down to embers
      D.fire[i].ttl -= dt;
      if (D.fire[i].ttl <= 0) D.fire.splice(i, 1);
    }
    const ev = D.ev;
    if (!ev) return;
    ev.t += dt;
    if (ev.phase === 'fly') {
      ev.x += ev.dir * 9 * dt;
      ev.y += (ev.ty - ev.y) * Math.min(1, dt * 1.6);
      if ((ev.dir > 0 && ev.x >= ev.tx - 2.5) || (ev.dir < 0 && ev.x <= ev.tx + 2.5)) {
        ev.phase = 'burn'; ev.t = 0; ev.fireT = 0;
        /* DRAGONFIRE, THE CARD (js/deckfx.js): its victims are whoever of the
           enemy stands in the fire as the breath BEGINS, and the buildings it
           reaches catch at once — the event's victims were fixed when it was
           called. Everything after this is the event's own act. */
        if (ev.card && window.Deck && Deck.FX.dragonfire && Deck.FX.dragonfire.breathe) Deck.FX.dragonfire.breathe(ev);
        // (a CARD's breath is longer: nobody it holds walks out of it before it ends)
        const holdS = ev.card && window.Deck && Deck.FX.dragonfire.BURN_S ? Deck.FX.dragonfire.BURN_S + 0.2 : 1.6;
        for (const id of ev.victims) { const u = Units.get(id); if (u) u.burnT = holdS; }
        /* a CARD's breath is logged, not toasted: the flame is on screen, and
           its ash line below says what it did (one play, one toast — and
           never the red alarm, which is for being attacked: js/deckfx.js) */
        this.log(ev.card ? '🐉 Dragonfire! The ground you chose is a wall of flame.'
          : '🐉 The dragon banks and BREATHES — the enemy line is a wall of fire!', ev.card ? false : true, 5200);
      }
    } else if (ev.phase === 'burn') {
      // a CARD's dragon strafes its line slower and longer, so the fire walks
      // it building by building (js/deckfx.js, dragonfire.STRAFE / BURN_S)
      const DFc = ev.card && window.Deck && Deck.FX && Deck.FX.dragonfire;
      const burnS = DFc && DFc.BURN_S ? DFc.BURN_S : 1.7;
      ev.x += ev.dir * (DFc && DFc.STRAFE ? DFc.STRAFE : 3.2) * dt;   // a slow strafe along the line
      // the breath leaves a LINE OF FIRE on the ground beneath the strafe —
      // flames that keep burning after the dragon has moved on
      ev.fireT = (ev.fireT || 0) - dt;
      /* the flames' jitter and the ash's lifetimes are pictures. The rolled
         dragon's act keeps drawing them from the run's RNG exactly as it
         always has; a CARD's dragon draws nothing from it (rule 4 of
         js/deckfx.js — a card never re-deals the rest of the run). */
      const rnd = ev.card ? Math.random : () => this.rand();
      if (ev.fireT <= 0 && (D.fire || (D.fire = [])).length < 60) {
        ev.fireT = 0.09;
        const fp = { x: ev.x + ev.dir * 2.1 + (rnd() - 0.5) * 0.5,
                     y: ev.ty + (rnd() - 0.5) * 0.7,
                     ttl: 4.5 + rnd() * 2.5, seed: (rnd() * 100) | 0 };
        // a CARD's line runs through ground the player chose, which may reach
        // out over a lake: no flame stands on the water
        if (!ev.card || !this.wetAt(fp.x, fp.y)) D.fire.push(fp);
      }
      // a CARD's breath sets each marked building alight as the line of fire
      // reaches it, and the last of them as the breath ends (js/deckfx.js)
      const DF = DFc;
      if (DF && DF.burnTick) DF.burnTick(ev, ev.t > burnS);
      if (ev.t > burnS) {
        for (const id of ev.victims) {
          const u = Units.get(id);
          if (!u) continue;
          const ash = { x: u.x, y: u.y, ttl: 3 + rnd() * 2 };
          if (!ev.card || !Units.isNaval(u)) D.ash.push(ash);   // a burned hull sinks; it leaves no pile on the water
          /* a CARD's fire is the player's own blow, so its dead are KILLS and
             go through the one door every death takes — the credit, the
             chief's dead-ground ledger, every lock and selection on them. The
             event's dragon owes the player nothing and takes its dead off the
             board without a word. */
          if (ev.card) { Units.damage(u, Math.max(1, u.hp), 0, 'P'); continue; }
          S.units.splice(S.units.indexOf(u), 1);
          for (const o of S.units) if (o.tUnit === u.id) o.tUnit = 0;
          if (UI.sel && UI.sel.type === 'unit' && UI.sel.id === u.id) UI.deselect();
        }
        // worth points — and a story; a dragon the PLAYER sent is no gift of the
        // world's, so a card never scores "Saved by the black dragon"
        if (!ev.card) S.stats.dragonSeen = 1;
        ev.phase = 'leave'; ev.t = 0;
        this.log(ev.card ? '🐉 Ash where they stood. The dragon wheels away — it owes you nothing.'
          : '🐉 Where an army stood: piles of ash. It owes you nothing — it just likes fire.', 'note', 6400);
      }
    } else if (ev.phase === 'leave') {
      const DFc = ev.card && window.Deck && Deck.FX && Deck.FX.dragonfire;
      if (DFc && DFc.WHEEL_S) {
        /* a CARD's dragon WHEELS once overhead: on past the line's end as it
           pulls up, then round and back over the burning town the way it
           came — the board's side, never the void — climbing out of the
           view (js/beasts.js draws the climb); gone in WHEEL_S */
        if (!ev.turned && ev.t >= DFc.TURN_S) { ev.turned = true; ev.dir = -ev.dir; }
        ev.x += ev.dir * (ev.turned ? 8 : 5) * dt;
        if (ev.t > DFc.WHEEL_S) D.ev = null;
        return;
      }
      ev.x += ev.dir * 10 * dt;
      ev.y -= dt * 1.4;
      if (ev.x < -4 || ev.x > CFG.W + 4 || (ev.card && Math.abs(ev.x - ev.card.x) > 16)) D.ev = null;
    }
  },

  /* ================= MORTALITY (tests/mortality.mjs) =====================
     Life is short here. Every `deathEvery` days one villager simply goes —
     with a keeling-over animation where they stood, a line in the log saying
     what did for them, and their post left EMPTY. That last part is the point
     of the whole feature: a station you staffed on day forty and forgot about
     will, sooner or later, want a hand put back on it.

     Two deliberate limits. It SLEEPS while the village is on its knees
     (CFG.MORTALITY.floor, 3) — at three hands or fewer every one of them is
     load-bearing, so a death there is not a chore to answer but a punishment
     for having just been raided, and the never-the-last-hand rule falls out
     of the same guard rather than being written twice. And it is player-side
     only: the rival hires its workforce back on a timer of its own, so
     mortality there would be invisible bookkeeping that only re-tunes its
     economy. */
  rollDeathGap() {
    const band = this.modeCfg().deathEvery || (CFG.MORTALITY || {}).every || [25, 40];
    return Math.max(1, Math.round(band[0] + this.rand() * (band[1] - band[0])));
  },
  /* WHAT DID FOR THEM, keyed to what they were DOING (CFG.DEATHS) — the
     station they were stationed at, the resource they were gathering,
     whether they were building or fishing. A woodcutter goes the way a
     woodcutter goes; everyone caught idling or walking draws from `general`. */
  deathCause(u) {
    const D = CFG.DEATHS || {};
    const t = u && u.task;
    let bucket = 'general';
    if (t && t.type === 'work') {
      const b = Bld.get(t.id);
      if (b && D[b.key]) bucket = b.key;
    } else if (t && t.type === 'gather') {
      bucket = { wood: 'gatherWood', stone: 'gatherStone', food: 'gatherFood' }[t.res] || 'general';
    } else if (t && t.type === 'build') bucket = 'build';
    else if (t && t.type === 'shorefish') bucket = 'fish';
    const list = D[bucket] && D[bucket].length ? D[bucket] : (D.general || ['died.']);
    return { bucket, line: list[(this.rand() * list.length) | 0] };
  },
  tickMortality() {
    if (!S || S.over) return;
    // 0 / null / undefined all mean "not rolled yet" — a fresh game, or a
    // pre-mortality save being loaded. Roll it and wait; never fire on the
    // very first tick after a load.
    if (!S.nextDeath) { S.nextDeath = S.day + this.rollDeathGap(); return; }
    if (S.day < S.nextDeath) return;
    const pool = S.units.filter(u => u.owner === 'P' && Units.isVillager(u));
    /* THE DYNAMIC SLEEPS BELOW THE FLOOR, AND THE CLOCK IS RE-ROLLED WHILE IT
       DOES. Pushing the due day forward a token amount is what produced the
       reported frustration: the clock sat overdue through the whole recovery
       and spent itself on the very hand the player had just spent minutes
       earning. A full fresh band means climbing back to four buys a real
       stretch of quiet. max(1, …) keeps never-the-last-hand true even if the
       floor is ever configured away. */
    const floor = Math.max(1, (CFG.MORTALITY || {}).floor || 0);
    if (pool.length <= floor) { S.nextDeath = S.day + this.rollDeathGap(); return; }
    const u = pool[(this.rand() * pool.length) | 0];
    const cause = this.deathCause(u);
    /* THE NEWS COMES FIRST (CFG.MORTALITY.warnMs). The fall itself is a
       second and a half of animation somewhere in a village the player may
       not be looking at, so telling them at the same instant means they read
       the line and look up at nothing. The word goes out, and the villager
       goes over a beat later — long enough to lift your eyes, short enough
       that it still reads as one event. The pending fall lives on G, never in
       a save (same rule as G._marvel): save inside that beat and the villager
       simply survives it, which is a kindness rather than a bug. */
    this._dying = { id: u.id, t: ((CFG.MORTALITY || {}).warnMs || 1000) / 1000 };
    // NEVER foeNote: that is difficulty-gated enemy intel. A death in the
    // village is the player's own news and is told at every difficulty.
    // …and it says WHO (Units.personName, build 211): every line opens on
    // "A villager", and the villager the player knew by name is named there
    const who = Units.personName ? Units.personName(u) : null;
    cause.said = who ? cause.line.replace(/^A villager\b/, who) : cause.line;
    this.log('☠ ' + cause.said, true, 5200);
    S.nextDeath = S.day + this.rollDeathGap();
    return cause;
  },
  // …and the beat later, they go. Driven from the frame loop.
  dyingTick(dt) {
    const d = this._dying;
    if (!d) return;
    d.t -= dt;
    if (d.t > 0) return;
    this._dying = null;
    const u = S.units.find(o => o.id === d.id);
    if (!u) return;                                   // taken by something else first — the news stands
    if (window.R && R.startDeath) R.startDeath(u);    // …keel over where they stood
    Units.despawn(u);                                 // …and their post is empty
  },

  /* ================= BARBARIAN CAMPS (tests/raider-camps.mjs) =============
     A camp is a BUILDING owned by 'R' standing on trampled ground, always
     with a few barbarians about it. That is the whole point: the far country
     is not empty scenery, and a trip out to a distant seam or a fat forest is
     a trip past somebody's spears. Burn the camp and the ground is yours —
     its band stops being replaced and no wave musters there again. */
  /* ===== HUNTING GROUNDS (tests/worked-ground.mjs) =====
     Every other station stands on spent TERRAIN; the Hunter's Lodge has none
     to stand on, because game is not a tile. So the ground itself remembers
     where an animal fell, and a lodge may be raised there and nowhere else.
     The marks are PERMANENT for the run — a game trail is a game trail, and
     an expiring mark would mean hunting a spot twice for one building — and
     they ride in the save (`S.map.hunted`, idx → the day of the kill; an older
     save simply starts its record empty). */
  noteHunt(x, y) {
    if (!S || !S.map || !MapGen.onBoard(x, y)) return;
    if (!S.map.hunted) S.map.hunted = {};
    S.map.hunted[MapGen.idx(x, y)] = S.day;
  },
  huntedAt(x, y) {
    return !!(S && S.map && S.map.hunted && MapGen.onBoard(x, y) &&
      S.map.hunted[MapGen.idx(x, y)] != null);
  },

  /* WHICH PEOPLE (CFG.TRIBES, tests/raider-camps.mjs). Rolled on the SEEDED
     rng so a seed's wild country is the same wild country twice. */
  rollTribe() {
    const list = CFG.TRIBES || [];
    return list.length ? list[(this.rand() * list.length) | 0].key : 'wolf';
  },
  tribeDef(key) {
    return (CFG.TRIBES || []).find(t => t.key === key) || (CFG.TRIBES || [])[0] ||
      { key: 'wolf', name: 'Barbarians' };
  },
  tribeName(key) { return this.tribeDef(key).name; },

  /* ================= EVERY BAND IS ITS OWN FIGHT (CFG.BARB_BANDS) ==========
     tests/barb-bands.mjs. A band is bought from a strength budget in tiers
     (light / mid / heavy, and the beasts of the peoples that keep them),
     drawn as one of its people's FORMS, and fights in one of three STYLES.
     The draw is HASHED off the seed and the band's own key (barbRand) —
     never G.rand — so a band's make-up moves no other roll of the run. */
  barbRand(key) {
    let a = hashSeed(String(S.seed == null ? '' : S.seed) + '::band::' + key) | 0;
    return () => {   // mulberry32
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  _pick(weights, rnd) {
    let tot = 0; for (const k in weights) tot += weights[k];
    let r = rnd() * tot;
    for (const k in weights) { r -= weights[k]; if (r < 0) return k; }
    return Object.keys(weights)[0];
  },
  barbPeople(tribe) {
    const BB = CFG.BARB_BANDS || {};
    return (BB.PEOPLE && BB.PEOPLE[tribe]) || (BB.PEOPLE && BB.PEOPLE.broken) || {};
  },
  /* the band's make-up: { form, style, roles } — roles bought in order, the
     form's `lead` first, then by the form's weights while the budget and the
     cap allow. Heavies and bears wait for `heavyFrom` waves. */
  composeBand(tribe, budget, cap, rnd, waveNo) {
    const BB = CFG.BARB_BANDS, T = BB.TIERS, P = this.barbPeople(tribe);
    const late = waveNo == null || waveNo >= (BB.heavyFrom || 3);
    const okRole = r => T[r] && (late || (r !== 'heavy' && r !== 'bear')) &&
      (!T[r].beast || r === P.beast);
    // a form whose beasts this people does not keep is not theirs to draw
    const forms = {};
    for (const f in (P.forms || { line: 1 })) {
      const F = BB.FORMS[f];
      if (!F) continue;
      if (F.lead && !okRole(F.lead) && T[F.lead] && T[F.lead].beast) continue;
      forms[f] = P.forms[f];
    }
    const form = this._pick(Object.keys(forms).length ? forms : { line: 1 }, rnd);
    const style = this._pick(P.styles || { band: 1 }, rnd);
    const F = BB.FORMS[form] || BB.FORMS.line;
    const roles = [];
    let left = budget, beasts = 0;
    const buy = r => { roles.push(r); left -= T[r].cost; if (T[r].beast) beasts++; };
    if (F.lead && okRole(F.lead) && T[F.lead].cost <= left + 0.01) buy(F.lead);
    while (roles.length < cap) {
      const w = {};
      for (const r in F.mix) {
        if (!okRole(r) || T[r].cost > left + 0.01) continue;
        if (T[r].beast && beasts >= (F.beasts || 0)) continue;
        w[r] = F.mix[r];
      }
      if (!Object.keys(w).length) break;
      buy(this._pick(w, rnd));
    }
    // never a band of beasts alone, never nobody
    if (!roles.some(r => !T[r].beast)) { if (roles.length >= cap) roles.pop(); roles.unshift('light'); }
    return { form, style, roles };
  },
  /* raise one fighter of a tier: the unit's kind, then the tier's figures on
     top of whatever the band's scale already gave it */
  spawnBarb(role, x, y, opts) {
    const T = CFG.BARB_BANDS.TIERS[role] || CFG.BARB_BANDS.TIERS.mid;
    const u = Units.spawn(T.kind, 'R', x, y, opts);
    u.tier = role;
    if (T.hp) { u.maxhp = Math.max(1, Math.round(u.maxhp * T.hp)); u.hp = u.maxhp; }
    if (T.atk) u.atk = Math.max(1, Math.round(u.atk * T.atk));
    if (T.speed) u.speed = +(u.speed * T.speed).toFixed(3);
    if (T.beast) { u.beast = true; u.tribe = (opts && opts.tribe) || u.tribe; }
    return u;
  },
  // the band's make-up in a few words, for the sighting's note: "2 brutes, 3 raiders"
  bandWords(roles) {
    const n = { heavy: 0, raider: 0, wolf: 0, bear: 0 };
    for (const r of roles) n[r === 'light' || r === 'mid' ? 'raider' : r]++;
    const w = [];
    if (n.heavy) w.push(n.heavy + (n.heavy > 1 ? ' brutes' : ' brute'));
    if (n.raider) w.push(n.raider + (n.raider > 1 ? ' raiders' : ' raider'));
    if (n.wolf) w.push(n.wolf + (n.wolf > 1 ? ' wolves' : ' wolf'));
    if (n.bear) w.push(n.bear > 1 ? n.bear + ' bears' : 'a bear');
    return w.join(', ');
  },
  STYLE_WORDS: { harry: 'they strike and run', press: 'they keep coming', band: '' },
  /* HIT AND RUN: a harrier hurt past `harryAt` breaks off and makes for the
     edge of the world — and the band's soft-prey taste lives in raiderSeek */
  bandHurt(u) {
    if (u.style !== 'harry' || u.leaving || u.campId) return;
    if (u.hp >= u.maxhp * (CFG.BARB_BANDS.harryAt || 0.45)) return;
    u.fled = true; u.tUnit = 0; u.tBld = 0; u.path = null;
    Combat.raiderLeave(u);
  },
  /* IT KEEPS COMING: every fall in a pressing band calls a fresh skirmisher up
     from where the band mustered, `reinf` a band (by difficulty) */
  bandLoss(u) {
    const b = u.bandId && S.barbBands && S.barbBands[u.bandId];
    if (!b || b.style !== 'press' || !(b.left > 0)) return;
    if (this.barbEase(b.disp === 'A' ? 'A' : 'P') && b.disp !== 'ALL') return;
    const spot = MapGen.findNear(b.x, b.y, 4, (x, y) => Path.passable(x, y, 'R') && !Bld.at(x, y));
    if (!spot) return;
    b.left--;
    const r = this.spawnBarb('light', spot.x, spot.y, { scale: b.scale || 1, tribe: b.tribe });
    r.hostileTo = b.disp; r.style = 'press'; r.bandId = u.bandId;
    if (b.left === 0 || Math.random() < 0.5)
      this.foeNote('⚔ Another of ' + this.tribeName(b.tribe) + ' comes up to take the fallen one’s place.');
  },

  /* ================= THE PEOPLES KEEP THEIR HOME GROUND =================
     (tests/tribe-traits.mjs.) MapGen seats the camps for spacing and
     fairness; WHICH people takes which fire — and exactly where it burns —
     is settled here, because each people wants its own country:

       sea     the coast — the longboat hauled ashore, stern still wet
       wolf    a carved ALCOVE in the woods — the hunting people in the trees
       flint   under hills and mountain shadow — the stone country
       woad    the fertile meadows — the painted folk of the moors
       broken  camped over a gold seam — looters sitting on wealth

     The RNG contract: exactly one rollTribe() draw per seat, in seat order —
     the same draws the old per-plant rolls consumed — so everything dealt
     before the camps (cards, openings) is untouched; only the PAIRING of
     peoples to seats and the final coordinates move. Assignment is greedy
     best-fit (the coast- and forest-hungry peoples pick first), then each
     camp WALKS toward its ground: a bounded nearest-first flood over
     walkable land from the MapGen seat, taking the first tile that is on
     home ground AND keeps the seat's own manners — never meaningfully
     nearer a town than the seat was (floor 13), never inside another
     camp's chase ground, never in mountain shadow, always with room to
     muster. No fit found = the MapGen seat stands; a map is never failed
     over flavor. The seat list (S.map.spawns.camps — spawnWave's muster
     points) is updated in place to wherever the fire actually burns. */
  plantTribalCamps(sites) {
    const idx = MapGen.idx, terr = S.map.terrain;
    const rolled = sites.map(() => this.rollTribe());
    const FEAT = {
      sea:    t => t === T.WATER,
      flint:  t => t === T.HILLS || t === T.MOUNTAIN,
      wolf:   t => t === T.FOREST,
      woad:   t => t === T.FERTILE,
      broken: t => t === T.GOLDORE,
    };
    const featDist = (x, y, m) => {
      let best = 99;
      for (let dy = -20; dy <= 20; dy++) for (let dx = -20; dx <= 20; dx++) {
        const nx = x + dx, ny = y + dy;
        if (!MapGen.inB(nx, ny) || !m(terr[idx(nx, ny)])) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (d < best) best = d;
      }
      return best;
    };
    const PRIO = { sea: 0, wolf: 1, flint: 2, woad: 3, broken: 4 };
    const order = rolled.map((tr, i) => ({ tr, i }))
      .sort((a, b) => (PRIO[a.tr] != null ? PRIO[a.tr] : 9) - (PRIO[b.tr] != null ? PRIO[b.tr] : 9) || a.i - b.i);
    const seats = sites.map((s, i) => ({ x: s.x, y: s.y, i, taken: false }));
    const finals = [];
    for (const { tr } of order) {
      let best = null, bd = 1e9;
      for (const s of seats) {
        if (s.taken) continue;
        const d = featDist(s.x, s.y, FEAT[tr] || (() => false));
        if (d < bd) { bd = d; best = s; }
      }
      if (!best) break;
      best.taken = true;
      const spot = this.campHomeSpot(best, tr, finals);
      // MapGen stamped the seat's tile T.CAMP — a moved fire un-stamps it
      if ((spot.x !== best.x || spot.y !== best.y) && terr[idx(best.x, best.y)] === T.CAMP)
        terr[idx(best.x, best.y)] = T.GRASS;
      const b = this.plantRaiderCamp(spot.x, spot.y, tr) ||
                this.plantRaiderCamp(best.x, best.y, tr);   // seating refused: the MapGen seat stands
      const fx = b ? b.x : best.x, fy = b ? b.y : best.y;
      // spawnWave's muster list must point at the fire that actually burns
      sites[best.i].x = fx; sites[best.i].y = fy;
      finals.push({ x: fx, y: fy });
    }
  },
  _tileCount(x, y, r, tt) {
    const idx = MapGen.idx, terr = S.map.terrain;
    let n = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (MapGen.inB(nx, ny) && terr[idx(nx, ny)] === tt) n++;
    }
    return n;
  },
  // is (x, y) ON this people's home ground? The sea's reach is the 3x3 yard's
  // own edge (the compound art touches the waterline); the wolves demand a
  // real stand of trees, not a lone sapling.
  campOnHomeGround(x, y, tribe) {
    switch (tribe) {
      case 'sea':    return this._tileCount(x, y, 2, T.WATER) >= 1;
      case 'flint':  return (this._tileCount(x, y, 2, T.HILLS) + this._tileCount(x, y, 2, T.MOUNTAIN)) >= 1;
      case 'wolf':   return this._tileCount(x, y, 2, T.FOREST) >= 5;
      case 'woad':   return this._tileCount(x, y, 2, T.FERTILE) >= 1;
      case 'broken': return this._tileCount(x, y, 3, T.GOLDORE) >= 1;
    }
    return true;
  },
  CAMP_HOME_R: { sea: 20, wolf: 14, flint: 14, woad: 14, broken: 14 },
  campHomeSpot(site, tribe, placed) {
    const idx = MapGen.idx, terr = S.map.terrain;
    if (this.campOnHomeGround(site.x, site.y, tribe) && !this.campFooted(site.x, site.y)) return { x: site.x, y: site.y };
    /* the walk may never carry a fire meaningfully nearer a town than
       MapGen seated it — floored just past chaseR + a town's building ring
       (raider-camps.mjs pins `> 14` across boards), and never binding
       tighter than the seat itself on a map whose tiers relaxed below it */
    const P0 = S.map.spawns.player, A0 = S.map.spawns.ai;
    const needP = Math.min(Math.hypot(site.x - P0.x, site.y - P0.y), 14.2);
    const needA = Math.min(Math.hypot(site.x - A0.x, site.y - A0.y), 14.2);
    const chase = (CFG.RAIDER_CAMPS || {}).chaseR || 7;
    const mannered = (x, y) => (
      Math.hypot(x - P0.x, y - P0.y) >= needP && Math.hypot(x - A0.x, y - A0.y) >= needA &&
      placed.every(p => Math.hypot(x - p.x, y - p.y) > chase) &&
      !MapGen.mtnShadow(x, y, terr) && !this.campFooted(x, y));
    const ok = (x, y) => {
      if (terr[idx(x, y)] !== T.GRASS || !mannered(x, y)) return false;
      let openN = 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        if (MapGen.inB(x + ox, y + oy) && Path.passable(x + ox, y + oy)) openN++;
      return openN >= 3 && this.campOnHomeGround(x, y, tribe);
    };
    const R = this.CAMP_HOME_R[tribe] || 14;
    const seen = new Set([idx(site.x, site.y)]), q = [{ x: site.x, y: site.y }];
    let h = 0;
    while (h < q.length) {
      const c = q[h++];
      if (ok(c.x, c.y)) return c;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = c.x + ox, ny = c.y + oy;
        if (Math.abs(nx - site.x) > R || Math.abs(ny - site.y) > R) continue;
        const i = idx(nx, ny);
        if (!MapGen.inB(nx, ny) || seen.has(i) || !Path.passable(nx, ny)) continue;
        seen.add(i); q.push({ x: nx, y: ny });
      }
    }
    /* THE WOLFSKINS CARVE. No natural clearing sits in the trees, so cut
       one — a pocket in the nearest thick stand, opened onto walkable
       country so the band (and the war party sent to burn it out) can come
       and go. Bounded, and undone when a cut spot fails its manners; a map
       with no woods worth the name just keeps the MapGen seat. */
    if (tribe === 'wolf') {
      const cand = [];
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const x = site.x + dx, y = site.y + dy;
        if (!MapGen.inB(x, y) || terr[idx(x, y)] !== T.FOREST) continue;
        if (this._tileCount(x, y, 2, T.FOREST) < 8) continue;
        if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) =>
          MapGen.inB(x + ox, y + oy) && Path.passable(x + ox, y + oy))) continue;
        cand.push({ x, y, d: Math.max(Math.abs(dx), Math.abs(dy)) });
      }
      cand.sort((a, b) => a.d - b.d);
      for (const c of cand.slice(0, 40)) {
        const undo = [];
        for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = c.x + ox, y = c.y + oy, i = idx(x, y);
          if (MapGen.inB(x, y) && terr[i] === T.FOREST) {
            undo.push([i, S.map.resAmount[i]]);
            terr[i] = T.GRASS; S.map.resAmount[i] = 0;
          }
        }
        if (terr[idx(c.x, c.y)] === T.GRASS && mannered(c.x, c.y) &&
            Path.find(c.x, c.y, site.x, site.y, 'R')) return { x: c.x, y: c.y };
        for (const [i, res] of undo) { terr[i] = T.FOREST; S.map.resAmount[i] = res; }
      }
    }
    return { x: site.x, y: site.y };
  },

  /* A CAMP'S YARD STANDS ON ONE LEVEL, AWAY FROM THE HIGH GROUND'S BACK (build 273 — the operator, with a
     phone shot of a Flintfolk camp against a plateau's back edge: "almost like the building is partially on
     the plateau when in reality it should be far below"). Every tile of the fire's 3x3 yard on the fire's own
     level (a mountain or water aside) and none at the foot of higher ground (Tiers.atFoot). MapGen seats by
     the same rule; this answers for a seat a later pass (a wooded bluff) raised ground beside. */
  campFooted(x, y) {
    const m = S.map;
    if (!m || !m.tiered || !m.elev || typeof Tiers === 'undefined' || !Tiers.atFoot) return false;
    const idx = MapGen.idx, e0 = m.elev[idx(x, y)];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (!MapGen.inB(nx, ny)) continue;
      const v = m.terrain[idx(nx, ny)];
      if (v === T.MOUNTAIN || v === T.WATER || v === T.MOAT) continue;
      if (m.elev[idx(nx, ny)] !== e0 || Tiers.atFoot(nx, ny)) return true;
    }
    return false;
  },
  plantRaiderCamp(x, y, tribe) {
    if (!MapGen.inB(x, y) || Bld.at(x, y)) return null;
    /* ONLY THE FIRE'S OWN TILE IS WORN GROUND (tests/raider-camps.mjs). The
       yard used to stamp a 3×3 ring of T.CAMP, and because that terrain has
       ONE tile variant the ring read as identical brown patches strewn
       around every camp (operator report, day 160) — the compound ART
       carries its own trampled stain now and does the whole job. The razed
       camp still leaves an organic rubble scar: removeToRuin's ring-spill
       throws wreck onto the surrounding grass regardless. */
    S.map.terrain[MapGen.idx(x, y)] = T.CAMP;
    const b = Bld.place('R', 'raidercamp', x, y, { free: true, instant: true });
    if (!b) return null;
    /* A CAMP KEEPS ITS PEOPLE FOR ITS WHOLE LIFE. Everything raised here wears
       this look, so the band at the northern fire is the same band every time
       you come back — and burning the camp out takes those people off the
       board with it. Rides in every save on the building itself. */
    b.tribe = tribe || this.rollTribe();
    // the camp's own quota, rolled once and REMEMBERED: it is what the camp
    // re-mans back up to, so a band you cut down comes back the same size
    b.reman = 0;
    b.quota = this.campQuota();
    b.quota0 = b.quota;   // the rolled size — campTakes may grow quota a little past it, never far
    this.manRaiderCamp(b, b.quota);
    return b;
  },
  // how many tend a camp on this difficulty — rolled per camp from the mode's
  // band, so no two camps are quite the same errand
  campQuota() {
    const band = (this.modeCfg().campGuard) || [1, 3];
    return band[0] + ((this.rand() * (band[1] - band[0] + 1)) | 0);
  },
  campTenders(b) {
    return S.units.filter(u => u.owner === 'R' && u.campId === b.id);
  },
  // put `n` barbarians on a camp — anchored to it, and marked as its tenders
  // so the seek logic keeps them home (Combat.raiderSeek) and the
  // stranded-raider backstop in units.js never melts them away
  manRaiderCamp(b, n) {
    const RC = CFG.RAIDER_CAMPS || {};
    let put = 0;
    for (let i = 0; i < n; i++) {
      /* THE SEA FOLK KEEP HULLS AT ANCHOR (tests/tribe-traits.mjs): every
         third soul a coastal Sea Folk camp raises is a boat on the water
         beside it — a transport first (the sortie's legs, G.seaSortie),
         then a fire warship (the anchorage's teeth) — capped at one of
         each afloat. A sea camp seated inland (no coast within the
         relocation's reach) just raises spears like anybody else. */
      if (b.tribe === 'sea') {
        b.navRot = (b.navRot || 0) + 1;
        const nav = this.campTenders(b).filter(u => Units.isNaval(u));
        if (b.navRot % 3 === 0 && nav.length < 2) {
          const w = MapGen.findNear(b.x, b.y, 3, (sx, sy) =>
            S.map.terrain[MapGen.idx(sx, sy)] === T.WATER && !Bld.at(sx, sy) &&
            Path.passable(sx, sy, null, 'water'));
          if (w) {
            const kind = nav.some(u => Units.isTransport(u)) ? 'fireship' : 'transport';
            const s = Units.spawn(kind, 'R', w.x, w.y);
            s.tribe = b.tribe;   // spawn() only stamps raider/brute — a hull wears its people too
            if (kind === 'transport') s.cargo = [];
            s.hostileTo = 'ALL';
            s.campId = b.id;
            s.anchor = { x: b.x + 0.5, y: b.y + 0.5 };
            put++; continue;
          }
        }
      }
      const spot = MapGen.findNear(b.x, b.y, 3, (sx, sy) =>
        Path.passable(sx, sy, 'R') && !Bld.at(sx, sy));
      if (!spot) break;
      // FLINTFOLK BREED BRUTES (tests/tribe-traits.mjs): the antler-crowned
      // old blood fields the big folk at more than twice the common rate.
      // ONE draw a hand, as ever: under the heavy share it is a brute, and
      // the rest of the same draw splits the small folk into the people's
      // light and mid hands (CFG.BARB_BANDS.PEOPLE)
      const PP = this.barbPeople(b.tribe);
      const bruteP = b.tribe === 'flint' ? (RC.fleshBruteP || 0.6) : (PP.heavy != null ? PP.heavy : 0.25);
      const r = this.rand();
      const role = r < bruteP ? 'heavy'
        : ((r - bruteP) / Math.max(1e-6, 1 - bruteP) < (PP.light != null ? PP.light : 0.5) ? 'light' : 'mid');
      const u = this.spawnBarb(role, spot.x, spot.y, { tribe: b.tribe });
      u.hostileTo = 'ALL';          // a camp band answers to nobody
      u.campId = b.id;
      u.anchor = { x: b.x + 0.5, y: b.y + 0.5 };
      put++;
    }
    this.campBeasts(b);
    return put;
  },
  /* THE PEOPLES WHO KEEP BEASTS keep them at the fire (CFG.BARB_BANDS.PEOPLE
     .campBeasts, by difficulty): the Wolfskins' wolves, the Flintfolk's bear.
     Over and above the camp's quota — a beast is the band's, not a hand —
     topped up whenever the camp mans itself. Draws no G.rand. */
  campBeasts(b) {
    const PP = this.barbPeople(b.tribe);
    if (!PP.beast || !PP.campBeasts) return;
    const mi = ['calm', 'moderate', 'hard'].indexOf(S.mode);
    const want = PP.campBeasts[mi < 0 ? 1 : mi] || 0;
    let have = this.campTenders(b).filter(u => u.beast).length;
    while (have < want) {
      const spot = MapGen.findNear(b.x, b.y, 3, (sx, sy) => Path.passable(sx, sy, 'R') && !Bld.at(sx, sy));
      if (!spot) return;
      const u = this.spawnBarb(PP.beast, spot.x, spot.y, { tribe: b.tribe });
      u.hostileTo = 'ALL'; u.campId = b.id; u.anchor = { x: b.x + 0.5, y: b.y + 0.5 };
      have++;
    }
  },
  /* A CAMP RE-MANS ITSELF. Kill the band and the camp simply raises another
     in a few days — "always tended" has to mean always, or clearing one is a
     free afternoon's work and the ground is won without ever facing the camp
     itself. Called once a day from G.dayTick. */
  tickRaiderCamps() {
    const RC = CFG.RAIDER_CAMPS || {};
    for (const b of Bld.list('R')) {
      if (b.key !== 'raidercamp' || b.construction > 0) continue;
      if (b.quota == null) b.quota = this.campQuota();
      const have = this.campTenders(b).filter(u => !u.beast).length;   // a beast is no hand
      if (have >= b.quota) { b.reman = 0; continue; }
      b.reman = (b.reman || 0) + 1;
      if (b.reman >= (RC.remanDays || 6)) { b.reman = 0; this.manRaiderCamp(b, 1); }
    }
    // a pressing band's call for help lapses once the fight is long over
    if (S.barbBands) for (const id in S.barbBands) if (S.day - (S.barbBands[id].day || 0) > 30) delete S.barbBands[id];
    // …and the Sea Folk look to their boats (checked whether the camp is
    // full or thin — a sortie is about who is READY, not who is missing)
    for (const b of Bld.list('R'))
      if (b.key === 'raidercamp' && !(b.construction > 0) && b.tribe === 'sea') this.seaSortie(b);
  },

  /* ================= THE SEA FOLK SORTIE (tests/tribe-traits.mjs) =========
     A Sea Folk camp does not only guard its fire. Every couple of weeks, if
     a transport swings at anchor and enough of the band stands ready, they
     push the longboat out and take the war TO a town — by water, like the
     crews they are. The launch RELEASES the party (campId cleared): from
     the beach on they are an ordinary loose band under Combat.raiderSeek —
     a sortie is spent strength, not a leashed patrol — and the emptied camp
     re-mans itself over the following days (tickRaiderCamps). One-way by
     design: longboat crews raid until they are done, not until recalled. */
  seaSortie(b) {
    const RC = CFG.RAIDER_CAMPS || {};
    if (!b.sortieDay) { b.sortieDay = S.day + Math.ceil((RC.sortieDays || 12) / 2) + (b.id % 5); return; }
    if (S.day < b.sortieDay) return;
    const tenders = this.campTenders(b);
    const tr = tenders.find(u => Units.isTransport(u) && (!u.cargo || !u.cargo.length) &&
      !(u.task && u.task.type === 'unload'));
    const land = tenders.filter(u => !Units.isNaval(u));
    if (!tr || land.length < (RC.sortieMin || 3)) return;         // not ready — the tide waits
    const tgts = ['P', 'A'].filter(o => !this.barbEase(o)).map(o => Bld.tcOf(o)).filter(Boolean);
    if (!tgts.length) { b.sortieDay = S.day + 6; return; }        // nothing left worth taking today
    const tgt = tgts.sort((p, q) =>
      Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
    const route = Path.find(tr.x | 0, tr.y | 0, tgt.x, tgt.y, 'R', 'water');
    const landing = Combat.pickLanding(
      [{ x: tr.x | 0, y: tr.y | 0 }].concat(route || []), tgt, Combat.openNet());
    if (!landing) { b.sortieDay = S.day + 10; return; }           // a landlocked mark — try again later
    const cap = CFG.UNITS[tr.kind].cap || 5;
    tr.cargo = tr.cargo || [];
    for (const u of land.slice(0, cap)) {
      u.campId = 0; u.task = null; u.path = null; u.tUnit = 0; u.tBld = 0;
      S.units.splice(S.units.indexOf(u), 1);                      // they ride in the hull
      tr.cargo.push(u);
    }
    tr.campId = 0;                                                // the hull is the war party's now
    Units.orderUnload(tr, landing.x, landing.y);
    b.sortieDay = S.day + (RC.sortieDays || 12) + (b.id % 5);
    this.foeNote('⛵ The Sea Folk push their longboat out — a war party is on the water!');
  },

  /* ================= THE PEOPLES TAKE MORE THAN GROUND ====================
     (tests/tribe-traits.mjs.) Two of the five convert instead of merely
     killing — the thing that makes losing a fight to them FEEL different:
       WOADKIN  a villager cut down with no soldier near is not mourned but
                TAKEN — painted, and a new spear stands up at their fire.
       BROKEN   when they finish a soldier and exactly one of yours is left
                standing alone at the fight, that survivor deserts — walks
                into the fog and joins the band that broke their shieldwall.
     Bounded on purpose: a cooldown per camp, a hard cap on how far a band
     grows past its rolled quota, and never while the levy is up (a village
     under arms does not lose people quietly). Called from Units.damage. */
  campTakes(attacker, victim) {
    const RC = CFG.RAIDER_CAMPS || {};
    const b = Bld.get(attacker.campId);
    if (!b || b.key !== 'raidercamp' || b.owner !== 'R' || b.construction > 0) return;
    if (S.levy) return;
    if (S.day - (b.tookDay != null ? b.tookDay : -99) < (RC.takeCooldown || 2)) return;
    if (b.quota0 == null) b.quota0 = b.quota;
    if (b.quota >= b.quota0 + (RC.takeQuotaCap || 3)) return;
    const loneR = RC.loneR || 6;
    const guardsNear = (x, y, r) => S.units.filter(o => o.owner === 'P' &&
      Units.isMilitary(o) && !Units.isNaval(o) && Math.hypot(o.x - x, o.y - y) <= r);
    if (b.tribe === 'woad' && Units.isVillager(victim)) {
      if (guardsNear(victim.x, victim.y, loneR).length) return;
      b.tookDay = S.day; b.quota++;
      this.manRaiderCamp(b, 1);
      // carried off, not killed: no body is left where they were taken
      if (window.BattleFX && BattleFX.forget) BattleFX.forget(victim.id);
      this.log('🌀 A villager is taken — painted, and gone to the Woadkin fire.', true);
      return;
    }
    if (b.tribe === 'broken' && Units.isMilitary(victim) && !Units.isNaval(victim)) {
      const left = guardsNear(victim.x, victim.y, loneR + 2)
        .filter(o => !Units.isSiege(o) && o.kind !== 'ballista');
      if (left.length !== 1) return;
      const d = left[0];
      b.tookDay = S.day; b.quota++;
      d.owner = 'R'; d.tribe = 'broken'; d.campId = b.id; d.hostileTo = 'ALL';
      d.task = null; d.path = null; d.tUnit = 0; d.tBld = 0; d.defend = false;
      d.assault = 0; d.raidObj = null;
      d.anchor = { x: b.x + 0.5, y: b.y + 0.5 };
      if (UI.sel && UI.sel.type === 'unit' && UI.sel.id === d.id) UI.deselect();
      Units.setPath(d, b.x, b.y);
      this.log(`🏳 Your ${CFG.UNITS[d.kind].name} stands alone over the dead — and lays down the banner. The fog takes them to the Broken.`, true);
    }
  },

  /* ================= THE ANCIENT WONDER (tests/wonder.mjs) =================
     The second way to win, and the only one that isn't a war: raise the
     monument and the run is yours. WHICH monument is rolled once per run from
     CFG.WONDERS — but NOT off S.rngState. Consuming a draw from the run's own
     RNG would shift every roll after it (start package, cards, specials), so
     a seed played yesterday would deal a different hand today. The pick is
     hashed straight off the SEED STRING instead: stable per seed, and it
     costs the sequence nothing. */
  rollWonder(seed) {
    const list = CFG.WONDERS;
    const h = Math.abs(hashSeed(String(seed == null ? '' : seed) + '::wonder') | 0);
    return list[h % list.length];
  },
  wonderDef() { return CFG.WONDERS.find(z => z.key === (S && S.wonder)) || CFG.WONDERS[0]; },
  /* THE WONDER IS CALM'S ALONE (tests/wonder.mjs — operator, on a Hard save
     the rival won by monument on day 484: "Should only be possible on
     Calm"). One predicate, for both tribes: the build menu
     (UI.wonderOffered), the placement truth (Bld.canPlace, code 'mode'),
     the rival's own race (AI.maybeWonder, asked before it draws a roll),
     its savings jar, and the load that calls off a site a save carries
     from before. The flag is the mode's wonderMenu, which only Calm sets. */
  wonderInPlay() { const m = this.modeCfg(); return !!(m && m.wonderMenu); },
  // point the single `wonder` building key at this run's monument: its name,
  // its blurb and its artwork. Everything downstream — the build menu, the
  // panel, R.bldSprite, the burn variants — then finds it exactly where it
  // finds every other building's, with no special case anywhere.
  setWonder(key) {
    const w = CFG.WONDERS.find(z => z.key === key) || CFG.WONDERS[0];
    S.wonder = w.key;
    const d = CFG.BUILDINGS.wonder;
    d.name = w.name;
    d.desc = w.blurb + ' Finishing it wins the game.';
    // `Sprites` is a script-level const, NOT a window property (window.Sprites
    // is undefined) — reference it directly or the artwork never swaps
    if (Sprites.useWonder) Sprites.useWonder(w.key);
    return w;
  },
  /* The monument is finished. The player does NOT get snapped to a score
     screen mid-cheer: the valley holds still, the camera settles on the
     thing, and it is left on screen for CFG.WONDER.marvelMs before the run is
     called. The rival finishing one is simply the run lost — the defeat scene
     has its own staging and does not want a pause bolted in front of it. */
  wonderRaised(b) {
    if (!S || S.over) return;
    const w = this.wonderDef();
    if (b.owner !== 'P') {
      this.log(`The rival has raised ${w.name}.`, true);
      // its own cause: a NULL one fails every `cause NOT IN (…)` the server asks
      this.end(false, `The rival raised ${w.name} while your masons idled. The age will remember their name, not yours.`, 'rival_wonder');
      return;
    }
    if (this._marvel) return;
    this._marvel = true;
    S.paused = true;                       // let the valley hold its breath
    this.log(`${w.name} is finished!`, true);
    if (window.R) {
      R.centerOn(Bld.cx(b), Bld.cy(b));
      R.marvel = { x: Bld.cx(b), y: Bld.cy(b), t: 0, name: w.name, blurb: w.blurb };
    }
    /* the held frame is a beat, not a gate: a phone sent home in it (the hide
       handler below) ends the run on the spot, so the win is recorded and
       goes on the board — killed in the beat, the crash net had a finished
       Wonder and no victory, and nothing ever called it again */
    const fin = () => {
      clearTimeout(G._marvelT); G._marvelT = 0; G._marvelEnd = null;
      if (!G._marvel) return;
      G._marvel = false;
      if (window.R) R.marvel = null;
      // cause 'wonder' is what the analytics count as a wonder win (0003 wonder_win_pct) — it went out as plain 'win' until 2026-09-11
      G.end(true, `You raised ${w.name}. ${w.blurb} Long after the last spear has rusted, it will still be standing.`, 'wonder');
    };
    this._marvelEnd = fin;
    this._marvelT = setTimeout(fin, CFG.WONDER.marvelMs);
  },
  _marvel: false,   // render/flow only — never in S, so it can't survive a save

  end(win, msg, cause) {
    if (S.over) return;
    // the cause rides along: the card grant tells a struck banner from a real ending (js/deck.js)
    S.over = { win, msg, cause: cause || null };
    // the title screen's demo world ends quietly — the shell rolls a new one
    if (window.Screens && Screens._demo) return;
    /* A RUN WITH NO ID is named by its lineage before anything reads it — the
       run_end row, the card's grant (Deck.report), the save written after
       the end — by the same rule loadJSON stamps on a pre-0007 save
       (Backend.legacyRunId: a pure function of seed, mode and size), so
       every ending of one save's lineage is ONE run, never a fresh one. */
    try {
      if (!S.runId && window.Backend && Backend.legacyRunId) {
        S.runId = Backend.legacyRunId(S.seed, S.mode, S.sizeKey);
        Backend.runId = S.runId;
      }
    } catch (e) { /* analytics may never break a finished run */ }
    /* THE FINAL SCORE IS FIXED HERE (S.over.score, tests/deck-core.mjs): the
       run_end row carries it and the card's table is chosen on it
       (Deck.report → CFG.CARDS.BIG_LOSS_SCORE), so the two can never be two
       numbers — G.end can run from inside Combat.update, which goes on
       tallying a kill after the row is sent, and an ended save loaded later
       scores afresh. */
    try { if (window.Score && Score.compute) S.over.score = Score.compute(!!win).total || 0; } catch (e) {}
    /* ANALYTICS (Backend.logRunEnd, /analytics.html): how this run ended, how
       far it got and how it was played. Wrapped because a run must end
       cleanly even if every one of these reads is somehow unavailable. */
    try {
      /* …and only a run the player actually ENTERED is a game (S.played,
         stamped by Screens.show('playing')): a hand backed out of at the
         draft, a test's scripted world, a replay's re-founding — none of
         those were played, and none of them belongs on the board. */
      if (window.Backend && Backend.logRunEnd && S.played) {
        Backend.logRunEnd(this.runReport(win ? 'win' : (cause === 'struck_banner' ? 'abandoned' : 'loss'),
          cause || (win ? 'win' : 'unknown'), win));
      }
    } catch (e) { /* analytics may never break a finished run */ }
    S.paused = false;
    // the run is over: its save slot is stamped finished and the crash net
    // cleared — the title's Continue will not walk back into a told story
    if (window.Backend) Backend.finalizeRun();
    /* THE PROLOGUE KEEPS ITS PLACE AND HAS THE LAST WORD (js/prologue.js):
       a won journey game is booked done on the device at once, and the
       Elder's closing line (and, after the first game, the chief's name)
       plays before the end screen — the run is over, only the screen waits */
    if (window.Prologue && Prologue.holdEnd) { let held = false; try { held = Prologue.holdEnd(win, msg, cause); } catch (e) {} if (held) return; }
    /* THE HALL FALLS BEFORE THE CURTAIN (R.startHallFall, tests/hall-fire.mjs):
       a hall the player SEES coming down is the run's last beat, so the end
       screen waits R.HALL_FIRE.holdMs for the camera, the fall, the thud and
       the words. The run is already over — S.over, the score, the row, the
       crash net are all done above — only the screen waits. A beat, never a
       gate: a page hidden in it (the hide handler below) is shown its ending
       at once, and a world replaced in it (a new game, a load) shows none. */
    if (window.R && R.hallFall && R.hallFall.seen && R.HALL_FIRE && !document.hidden &&
        window.Screens && Screens.current === 'playing') {
      // the curtain the run ends on is the one in place NOW (a contract that
      // stands the end screen down for a check is never shown it later)
      const s0 = S, show = UI.showEnd;
      const fin = () => {
        clearTimeout(G._fallT); G._fallT = 0; G._fallEnd = null;
        if (S !== s0 || !S.over) return;
        show.call(UI, win, msg);
      };
      clearTimeout(this._fallT);
      this._fallEnd = fin;
      this._fallT = setTimeout(fin, R.HALL_FIRE.holdMs);
      return;
    }
    UI.showEnd(win, msg);
  },
  _fallEnd: null,   // the held end screen behind a falling hall — flow only, never in S

  /* THE RUN, AS THE DASHBOARD READS IT — one builder shared by every ending
     (G.end) and by the tab closing on a live run (G.noteLeaving), so a
     closed_tab row carries exactly the props a real ending does. */
  runReport(outcome, cause, win) {
    const st = S.stats || {};
    const tc = (typeof Bld !== 'undefined' && Bld.tcOf) ? Bld.tcOf('P') : null;
    let seen = 0, charted = 0;
    const ex = S.map && S.map.explored;
    // ground a CARD put on the map is not ground the tribe explored — the
    // score's own rule (ruling 6, js/score.js); the chart is reported apart
    const lit = window.Deck && Deck.litMask ? Deck.litMask() : null;
    if (ex) { for (let i = 0; i < ex.length; i++) if (ex[i]) { if (lit && lit[i]) charted++; else seen++; } }
    const card = (S.draft && S.draft.done && S.draft.hand && S.draft.pickI != null
      && S.draft.hand[S.draft.pickI]) ? S.draft.hand[S.draft.pickI].key : null;
    /* THE FIRST MINUTE (PX-49, tests/telemetry.mjs §7): when and how this
       world opened in THIS page (Screens._enterNow) — never in the save, so a
       world loaded or entered some other way answers unknown */
    const op = (window.Screens && Screens._opened && Screens._opened.get(S)) || null;
    return {
      outcome, cause,
      mode: S.mode, landform: S.map && S.map.landform, size: S.sizeKey,
      day: S.day, seconds: Math.round(S.playtime || 0),
      tcLevel: (tc && tc.level) || 0, peakPop: st.peakPop || 0,
      // the ending's own fixed score (G.end) — a live run's, provisional, scored now
      score: (S.over && S.over.score != null) ? S.over.score
        : ((window.Score && Score.compute) ? (Score.compute(!!win).total || 0) : 0),
      props: {
        built: st.built || 0, trained: st.trained || 0, kills: st.kills || 0,
        walls: st.walls || 0, upgrades: st.upgrades || 0, razed: st.razed || 0,
        explored: ex && ex.length ? Math.round(100 * seen / ex.length) : 0,
        ...(charted ? { explored_card: Math.round(100 * charted / ex.length) } : {}),
        card, origin: S.origin || null,
        // S.wonder is the run's OFFERED wonder key, not a built flag —
        // "did they raise it" is already carried by cause === 'wonder'
        wonder_key: S.wonder || null,
        // …and S.relic exists from generation; only .found means they got it
        relic_found: !!((S.relic && S.relic.found) || (S.relic2 && S.relic2.found)),
        // THE CARD SYSTEM: what this run played (the dashboard splits every win rate on it)
        cards_played: (S.deck && S.deck.played && S.deck.played.length) || 0,
        cards: (S.deck && S.deck.played) ? S.deck.played.map(p => p.id) : [],
        // …and the DEEDS a defeat is judged on (Deck.deeds), with the two
        // hand-only tallies beside the score's own, so the server can re-run
        // the earn rule from the row alone. Guarded on the method it calls:
        // a cached older deck.js beside this file must stand down, not throw
        deeds: (window.Deck && Deck.deeds) ? Deck.deeds().n : 0,
        // FLOORED, never rounded: the server's floor(hand_gathered / 300) must
        // be exactly the client's (299.6 rounded up read as a deed there only)
        hand_gathered: Math.floor(st.handGathered || 0), hand_razed: st.handRazed || 0,
        hand_kills: st.handKills || 0, act_days: st.actDays || 0,
        // a TEST deck's run (?cards=all) is the tester's, never the players':
        // the dashboard leaves it out of every card split
        cards_test: !!(window.Deck && Deck.on && Deck.isTest && Deck.on() && Deck.isTest()),
        // the special event this run rolled, whether it happened, and when
        // (EVD-V01) — the only way the roll's rate can be read off the board
        special: S.special || null,
        special_fired: !!S.specialDay,
        special_day: S.specialDay || null,
        // THE FIRST MINUTE (PX-49): on every ending, real and closed_tab,
        // null when unknown and never absent. The play clock's second of the
        // run's first order; wall_s BESIDE 'seconds', never replacing it —
        // the run's seconds with this page's share timed by the wall clock
        // while the page is in view (the play clock adds at most 0.1 s a
        // frame, so a slow phone counts short; pauses still count here, so
        // the two bracket the time played); and,
        // for a world this page CONTINUED (which sends no run_start), how long
        // its press waited behind "Preparing the world…"
        first_act_s: (typeof st.firstActS === 'number' && st.firstActS >= 0) ? st.firstActS : null,
        wall_s: (op && Screens._vis) ? Math.round(op.play + Math.max(0, Screens._vis() - op.vis) / 1000) : null,
        resume_prep_ms: op && op.resumeMs != null ? op.resumeMs : null,
        // THE GAME'S OWN ERRORS (build 107; the dashboard's "hit an error"
        // and its list of the commonest): how many faults the recorder caught
        // in this sitting, and the first of them, cut short. Guarded on the
        // method it reads, like every hook: no recorder, no claim either way
        ...((window.Feedback && Feedback.resetRunErrors)
          ? { errors: Feedback.runErrs || 0, ...(Feedback.runErr ? { err: String(Feedback.runErr).slice(0, 160) } : {}) } : {}),
      },
    };
  },

  /* THE TAB CLOSED ON A LIVE RUN (tests/telemetry.mjs §3). Closing the tab
     fires no ending, so 22 of 24 runs used to vanish with no run_end at all.
     Called on pagehide AND a hidden visibilitychange (iOS Safari often skips
     pagehide), it sends a PROVISIONAL ending — outcome 'abandoned', cause
     'closed_tab' — for a run that is live, entered and not the title's demo.
     Backend.logLeaving keeps it to one row per run per day reached, and the
     dashboard (migration 0007) keeps ONE row per run: a real ending always
     beats a closed_tab row, and of several closed_tab rows the latest wins. */
  /* THE ERROR TALLY STARTS AGAIN (Feedback.runErrs, for the run `key`) — and
     so does the frame loop's repeat filter (G._lastErrKey, in G._safe): left
     standing, a fault already seen in an earlier game, or on the title, was
     never counted in this one, so a fault that fires every frame read as a
     clean game forever (tests/telemetry.mjs §6). */
  resetErrs(key) {
    this._lastErrKey = null;
    if (window.Feedback && Feedback.resetRunErrors) Feedback.resetRunErrors(key);
  },

  noteLeaving() {
    try {
      if (typeof S === 'undefined' || !S || !S.map || S.over || !S.played) return;
      if (window.Screens && Screens._demo) return;
      if (!window.Backend || !Backend.logLeaving) return;
      Backend.logLeaving(this.runReport('abandoned', 'closed_tab', false));
    } catch (e) { /* analytics may never be felt in the game */ }
  },

  /* ---------------- save / load ---------------- */
  saveJSON() { S.v = CFG.SAVE_VERSION; return JSON.stringify(S); },
  loadJSON(json) {
    const data = JSON.parse(json);
    if (!data || !data.map || !Array.isArray(data.map.terrain))
      throw new Error('not a Clanfire save file');
    // version gate: anything below the current version flows through the
    // field-backfill migration below (that IS the migration path — every
    // legacy field gets a default), then plays on the current engine
    if ((data.v || 1) > CFG.SAVE_VERSION)
      throw new Error('save is from a newer version of the game');
    // …and only once the file is known good: nothing painted while the world
    // is being assembled (R.holdTerrain). A refused load leaves the running
    // game's cache exactly as it was.
    R.holdTerrain();
    const w = data.map.W || 40, h = data.map.H || 40;
    if (data.map.terrain.length !== w * h)
      throw new Error('not a Clanfire save file');
    CFG.W = w; CFG.H = h;
    // THE PROLOGUE's rules over CFG belong to the world they were made for:
    // off for any load, back on for a prologue save (js/scenarios.js)
    if (window.Scenarios && Scenarios.restore) {
      Scenarios.restore();
      if (data.scenario && Scenarios.def(data.scenario)) Scenarios.apply(data.scenario);
    }
    // …and the crash net's cadence counts from the world just loaded (§6 too)
    if (window.Backend) Backend._lastAutosaveDay = 0;
    // size labels shifted a tier (old small/medium/large → medium/large/xlarge):
    // re-key old saves by their actual map width so the menu reads true
    if (!CFG.SIZES[data.sizeKey] || CFG.SIZES[data.sizeKey] !== w) {
      const match = Object.keys(CFG.SIZES).find(k => CFG.SIZES[k] === w);
      data.sizeKey = match || (w <= 34 ? 'medium' : w <= 45 ? 'large' : 'xlarge');
    }
    if (!data.wallLevel) data.wallLevel = 1;
    if (!data.tunic) data.tunic = { P: 'blue', A: 'red' };   // pre-tunic save: classic blue vs red
    if (!data.map.resAmount) {
      // older save: give surviving resource tiles an average stock
      data.map.resAmount = data.map.terrain.map(t => {
        const r = CFG.RES_AMOUNT[t];
        return r ? Math.round((r[0] + r[1]) / 2) : 0;
      });
    }
    if (!data.map.resMax) {
      // pre-wear save: a tile is taken to be as full as it still is, so it
      // starts uncracked and cracks from here as it is worked
      data.map.resMax = data.map.resAmount.slice();
    }
    if (!data.garrison) data.garrison = [];
    if (data.levy == null) data.levy = false;   // pre-levy saves load at peace with their tools
    // pre-homestead saves: seeded quietly below, so a town that loads already
    // bonded keeps its bonus without throwing confetti for bonds it has had
    // for a hundred days
    if (!data.homesteads) data.homesteads = {};
    if (data.scarce === undefined) data.scarce = null;   // pre-scarce saves: the AI just skips the bias
    if (!data.armies) data.armies = {};   // pre-army saves: no standing banners
    // pre-truce saves: whatever fighting was underway continues — the truce
    // is a NEW-RUN promise, never something a mid-war save wakes up inside
    if (data.peace == null) data.peace = false;
    if (!Array.isArray(data.ashes)) data.ashes = [];
    if (!data.barbBands || typeof data.barbBands !== 'object') data.barbBands = {};   // pre-156: no band remembers its reinforcements
    if (!Array.isArray(data.buildQueue)) data.buildQueue = [];   // pre-240: nothing queued for a builder
    /* pre-242 relics: one a map, ten kinds at their old footprints. Every old
       key is still a relic, now drawn at its true size: the record takes the
       def's footprint (anchored where it lay, kept on the board) and the
       second, small relic is simply absent */
    if (data.relic2 === undefined) data.relic2 = null;
    if (window.Relics && Relics.DEFS) for (const k of ['relic', 'relic2']) {
      const r = data[k];
      if (!r) continue;
      const d = Relics.DEFS[r.key];
      if (!d) { data[k] = null; continue; }
      if (r.w !== d.w || r.h !== d.h) {
        r.w = d.w; r.h = d.h;
        r.x = Math.max(1, Math.min(r.x, CFG.W - 1 - d.w));
        r.y = Math.max(1, Math.min(r.y, CFG.H - 1 - d.h));
      }
      // a relic that is a mountain (build 244) stands on mountain in an older save too, where it can
      if (d.raise && Relics.raiseGround) Relics.raiseGround(r, data.map);
    }
    if (!Array.isArray(data.ruins)) data.ruins = [];   // pre-156 saves: the scorch alone, no drawn remains   // pre-burn saves: no smouldering ground
    // pre-sapper saves: no bridges, and rebuild the fast passability mirror
    if (!Array.isArray(data.bridges)) data.bridges = [];
    if (!Array.isArray(data.map.bridge)) data.map.bridge = new Array(w * h).fill(0);
    for (const br of data.bridges) if (br) {
      data.map.bridge[br.y * w + br.x] = 1;
      if (br.level == null) br.level = 1;                 // pre-level saves: default L1 timber
      if (!br.dir) br.dir = 'h';
      if (br.maxhp == null) br.maxhp = (CFG.BRIDGE.levels[(br.level || 1) - 1] || CFG.BRIDGE.levels[0]).hp;
      if (br.upgrading == null) br.upgrading = 0;   // pre-timer saves: reinforcing used to be instant
      if (br.raised == null) br.raised = false;     // pre-246 saves: no drawbridge on a span — every deck down
    }
    // pre-drawbridge saves: every gate stood open, and always could
    for (const b of data.buildings) if (b && b.key === 'gate' && b.raised == null) b.raised = false;
    /* THE YARD RING GOES BACK TO GRASS. Camps used to stamp a 3×3 T.CAMP
       yard, which read as identical brown patches strewn around every camp
       (one tile variant, pure-function picker). New camps stamp only the
       fire's own tile; a loaded save sweeps the old rings: any worn tile
       beside a LIVING camp that is not the camp's own reverts to grass.
       Rings of camps already razed are untouched — that ground legitimately
       remembers (and rides its own rubble/heal rules). */
    {
      const camps = data.buildings.filter(b => b && b.key === 'raidercamp');
      for (const c of camps) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const yx = c.x + dx, yy = c.y + dy;
          if (yx < 0 || yy < 0 || yx >= w || yy >= h) continue;
          const i = yy * w + yx;
          if (data.map.terrain[i] === T.CAMP) {
            data.map.terrain[i] = T.GRASS;
            if (data.map.seenTerrain && data.map.seenTerrain[i] === T.CAMP)
              data.map.seenTerrain[i] = T.GRASS;
          }
        }
      }
    }
    /* PRE-FOOTPRINT saves: the primary works (barracks, range, stable, siege,
       sapper, trade, warcamp, dock) were 1×1 when these towns were built, and
       their neighbours are packed against them accordingly. Stamp each one
       with the footprint it was RAISED on, not the one its key claims today —
       otherwise every one of them grows a row and a column on load and eats
       whatever was standing there. Grandfathered, never migrated: the town
       loads exactly as it was left, and new construction is 2×2 from here.
       (tests/footprint.mjs measures a real pre-change save for overlaps.) */
    for (const b of data.buildings) if (b && !b.sz) b.sz = Bld.legacySize(b.key);
    /* RETIRED HULLS (the dock's four-vessel roster). The generic Warship and
       the War Transport no longer exist as unit kinds, and a save full of them
       would put `undefined` through every CFG.UNITS[u.kind] lookup in the game
       — a crash on load, not a cosmetic problem. So they are RECREWED, not
       deleted: nobody loses a ship they paid for.
         warship      → fireship   (the surviving fighting hull)
         bigtransport → transport  (which now carries 5 anyway, so the
                                    player's capacity is unchanged)
       Cargo rides along untouched. Training queues are migrated too — a yard
       part-way through building a retired hull finishes its replacement
       instead of stalling on a key that is gone. */
    const RECREW = { warship: 'fireship', bigtransport: 'transport' };
    for (const u of (data.units || [])) if (u && RECREW[u.kind]) u.kind = RECREW[u.kind];
    for (const bd of (data.buildings || []))
      for (const q of (bd && bd.queue) || []) if (q && RECREW[q.unit]) q.unit = RECREW[q.unit];
    if (data.ai && !data.ai.persona) data.ai.persona = 'homesteader';   // pre-persona save: the classic temperament
    if (!data.kraken) data.kraken = { day: { P: 60, A: 90 }, done: {}, ev: null };   // older saves owe the deep a visit too
    if (!data.dragon) data.dragon = { avail: false, done: true, ev: null, ash: [] };  // legacy runs: no dragon this time
    if (!data.dragon.fire) data.dragon.fire = [];
    if (!data.sons) data.sons = { avail: false, done: true };   // legacy: no sons this run
    if (!data.cache) data.cache = { avail: false, done: true, ev: null };
    if (data.breachedP === undefined) data.breachedP = false;
    if (data.trainDiscount === undefined) data.trainDiscount = 0;
    if (!data.winter) data.winter = { avail: false, done: true, days: 0 };
    if (!data.plague) data.plague = { avail: false, done: true, until: 0, lifted: true };
    // legacy saves predate the one-event registry: derive S.special from what
    // the old flags had armed (dragon first — it was the rarer roll)
    if (data.special === undefined) {
      data.special = data.dragon.avail && !data.dragon.done ? 'dragon'
        : (data.kraken.ev || !(data.kraken.done || {}).P) ? 'kraken' : null;
    }
    if (data.kraken.avail === undefined)
      data.kraken.avail = data.special === 'kraken' && !data.kraken.ev;
    // pre-launch-clock saves rolled absolute days per tribe: the visit is the
    // player's now, DELAY days after their first hull on open water
    if (data.kraken.delay === undefined) {
      data.kraken.delay = 12; data.kraken.launch = 0; data.kraken.day = 0;
      if (data.kraken.ev && data.kraken.ev.owner !== 'P') data.kraken.ev = null;
    }
    // a save from before the omens: the rumour told, the omens owed (the rise
    // waits for them — G.specialsDaily), nothing on the water
    if (data.kraken.omens === undefined) { data.kraken.omens = 0; data.kraken.lore = !!data.kraken.launch; data.kraken.omen = null; }
    if (data.plague.from === undefined) data.plague.from = CFG.PLAGUE.from;
    if (!data.wildfire) data.wildfire = { avail: false, done: true, day: 0, warned: false, phase: null, burning: {}, burnt: 0, t: 0, spreadT: 0, wind: [1, 0] };
    /* THE MIGRATION WAS RETIRED for the animal strife (operator, on the
       retro gate). A save that still owes the herds its day owes the strife
       that day instead; one caught mid-crossing lets its beasts go loose. */
    if (!data.strife) {
      const mg = data.migration, owed = mg && mg.avail && !mg.done && !mg.phase;
      data.strife = { avail: !!owed, day: owed ? mg.day : 0, warned: !!(mg && mg.warned), phase: null, t: 0, x: -1, y: -1, bout: null, seenT: 0, done: !owed };
      if (owed && data.special === 'migration') data.special = 'strife';
    }
    delete data.migration;
    for (const u of data.units || []) if (u.migrant) { delete u.migrant; delete u.migrantRe; }
    if (!data.starfall) data.starfall = { avail: false, done: true, day: 0, warned: false, phase: null, t: 0, x: -1, y: -1, aiSent: false, claimed: null, iron: {} };
    if (!data.eclipse) data.eclipse = { avail: false, done: true, day: 0, warned: false, foretold: false, cut: null, phase: null, t: 0 };
    // the day the armed event fired: a pre-stamp save reports it unknown
    if (data.specialDay === undefined) data.specialDay = 0;
    if (!data.origin) data.origin = 'An old tribe, from before the tellers kept count.';
    if (data.ai && !data.ai.opening) data.ai.opening = { bias: null, fired: false, until: 0 };
    /* THE CHIEF'S MAP READ (js/ai.js AI.geo, tests/rival-geo.mjs): what a save
       from before it lacks. Absent means none — no party out by sea, no
       coast tried, no sea war decided yet (the next day's read decides it).
       A soldier's errand (`u.detail`) and the workers' days on the death
       ledger (`deadAt[k].wd`) are read as absent where they are missing. */
    if (data.ai) {
      if (data.ai.seaParty === undefined) data.ai.seaParty = null;
      if (data.ai.seaOnly === undefined) data.ai.seaOnly = false;
      if (data.ai.assaultLane === undefined) data.ai.assaultLane = null;
      if (data.ai.memory && !data.ai.memory.seaTried) data.ai.memory.seaTried = {};
    }
    if (!data.boons) data.boons = { P: {}, A: {} };   // pre-cards save: no boons in play
    if (!data.deck || typeof data.deck !== 'object') data.deck = { played: [], fx: [], charges: {} };   // pre-deck save: nothing played
    if (!data.draft)                                   // pre-cards save: the draft is history
      data.draft = { hand: [], leanKeys: [], rival: { hand: [], pick: null }, intel: 'none', done: true, pickI: null };
    if (!data.playtime) data.playtime = 0;
    if (data.played === undefined) data.played = true;   // a save is a world somebody played
    if (data.scenario === undefined) data.scenario = null;   // THE PROLOGUE (js/scenarios.js)
    if (data.allow === undefined) data.allow = null;
    if (data.allowNew === undefined) data.allowNew = null;
    if (data.pro === undefined) data.pro = null;              // …and where its Elder's script stood
    if (!data.stats) data.stats = {};
    for (const k of ['trained', 'razed', 'gathered', 'kills', 'built', 'walls',
                     'upgrades', 'peakPop', 'krakenSlain', 'dragonSeen', 'originBonus', 'leanIn',
                     'sonsAnswered', 'cacheDug', 'winterEndured', 'plagueEndured', 'eclipseEndured', 'wildfireEndured', 'migrationTaken', 'starfallClaimed', 'strifeSeen'])
      if (!data.stats[k]) data.stats[k] = 0;
    // a save from before the deeds could not tell whose hand it was: the run
    // somebody saved gets the benefit of the doubt (Deck.deeds)
    if (data.stats.handGathered == null) data.stats.handGathered = data.stats.gathered || 0;
    if (data.stats.handRazed == null) data.stats.handRazed = data.stats.razed || 0;
    if (data.stats.handKills == null) data.stats.handKills = 0;
    // …and could not tell on which days orders were given: every day it reached
    if (data.stats.actDays == null) { data.stats.actDays = Math.max(0, data.day | 0); data.stats.actDay = data.day | 0; }
    // …nor when the first order came (first_act_s): a save that has given
    // orders reads unknown (-1), never the clock at its next one; a save that
    // has given none learns its first.
    if (data.stats.firstActS === undefined) data.stats.firstActS = data.stats.actDays ? -1 : null;
    // the old opt-in lesson is gone (build 208): a save from before carries its
    // state and its skip step, which nothing reads now — dropped, never carried on.
    // A save made while its scripted scout was riding carries that rider too
    // (`tutScout`): the lesson steered it and nothing else ever will, so it
    // rides off with the lesson rather than standing frozen at the town's edge
    delete data.tut; delete data.stats.tutSkipAt;
    if (Array.isArray(data.units)) data.units = data.units.filter(u => !(u && u.tutScout));
    if (!data.map.seenTerrain) data.map.seenTerrain = data.map.terrain.slice();
    if (!data.map.seenB) data.map.seenB = {};
    /* THE TERRACES (js/tiers.js): the elevation comes back as it was founded; a save
       from before them is a flat world (zeros, untiered) */
    data.map.elev = typeof Tiers !== 'undefined' ? Tiers.wrap(Tiers.decode(data.map.elev, data.map.terrain.length))
      : new Uint8Array(data.map.terrain.length);
    data.map.tiered = !!data.map.tiered;
    // …and its crags (js/crags.js): a save from before them has none; each one's footprint is already mountain
    if (!Array.isArray(data.map.crags)) data.map.crags = [];
    data.map.crags = data.map.crags.filter(c => c && c.w > 0 && c.h > 0 && Number.isFinite(c.x) && Number.isFinite(c.y));
    if (!data.map.decay) data.map.decay = {};
    // pre-RUIN_FADE saves scheduled rubble on the 60-day regrowth clock; bring
    // any tile that is still rubble onto its own shorter one
    for (const k in data.map.decay) {
      if (data.map.terrain[+k] !== T.RUIN) continue;
      const due = data.day + CFG.RUIN_FADE_DAYS;
      if (data.map.decay[k] > due) data.map.decay[k] = due;
    }
    // pre-wonder saves: derive the run's monument from its own seed, exactly
    // as newGame does, so an old save keeps playing with a stable wonder
    if (!data.wonder) data.wonder = G.rollWonder(data.seed).key;
    if (!data.nextDeath) data.nextDeath = 0;   // pre-mortality saves: rolled on the next dayTick
    if (!data.peakTown) data.peakTown = null;  // pre-ease saves: the record starts today (notePeaks)
    /* PRE-PEOPLES SAVES (CFG.TRIBES): every camp is dealt a people and its own
       standing band takes it, so a loaded old game looks exactly like a new
       one from the next frame. Barbarians with no camp take a roll each. The
       deal is off `data.seed`, not the live rng, so loading a save twice deals
       the same peoples — and never disturbs the run's own roll sequence. */
    {
      let n = 0;
      const pick = () => {
        const list = CFG.TRIBES || [];
        if (!list.length) return 'wolf';
        let h = 0; const s = String(data.seed || '') + '::tribe' + (n++);
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
        return list[Math.abs(h) % list.length].key;
      };
      const byCamp = {};
      for (const b of (data.buildings || []))
        if (b.key === 'raidercamp') byCamp[b.id] = (b.tribe = b.tribe || pick());
      for (const u of (data.units || []))
        if ((u.kind === 'raider' || u.kind === 'brute') && !u.tribe) {
          u.tribe = (u.campId && byCamp[u.campId]) || pick();
          if (u.female == null) u.female = Math.random() < 0.5;
        } else if (u.beast && u.campId && byCamp[u.campId]) u.tribe = byCamp[u.campId];   // a fire's beasts are its people's
    }
    if (!data.map.fishBack) data.map.fishBack = {};   // pre-fishery saves: no shoals on the clock yet
    if (!data.map.hunted) data.map.hunted = {};       // pre-worked-ground saves: the record starts empty
    if (!data.map.burnt) data.map.burnt = {};         // the dry summer's ash ground (pre-ash saves: none)
    if (!data.map.wear) data.map.wear = {};
    if (!data.map.roads) data.map.roads = {};          // pre-road saves: nothing built yet (js/roads.js)           // pre-path saves: the ground has not worn yet
    /* PRE-MAKER saves (tests/worked-ground.mjs): spent ground carries no
       maker's mark yet, so deal one by the only honest guess left — the
       nearer hall, within its working range. The point of the backfill is
       LIVE saves: a rival mid-march toward the player's stumps stands down
       the moment the save loads, instead of only for ground spent from now
       on. Tiles near neither town stay unstamped — wild ground, first come
       first served, exactly as before. */
    if (!data.map.workedBy) {
      data.map.workedBy = {};
      const halls = (data.buildings || []).filter(b => b && b.key === 'tc');
      const DEP = { };
      for (const t of [T.STUMPS, T.PEBBLES, T.BARREN]) DEP[t] = 1;
      const w2 = data.map.W || 40;
      for (let i = 0; i < data.map.terrain.length; i++) {
        if (!DEP[data.map.terrain[i]]) continue;
        const x = i % w2, y = (i / w2) | 0;
        let best = null, bd = 16;   // within a town's real working range only
        for (const h of halls) {
          const d = Math.hypot(x - (h.x + 1), y - (h.y + 1));
          if (d < bd) { bd = d; best = h.owner; }
        }
        if (best) data.map.workedBy[i] = best;
      }
    }
    if (!data.corpses) data.corpses = [];             // pre-corpse saves: no remains on the ground yet
    if (!data.workLost) data.workLost = { P: [], A: [] };   // pre-ease-reshape saves: empty ledger
    if (!data.eased) data.eased = { P: false, A: false };   // …and no latch held
    if (!data.map.reclaimed) data.map.reclaimed = {};
    if (!data.map.fishStocked) {
      // pre-dock save: stock its waters so fishing works after loading
      const fr = CFG.RES_AMOUNT[T.WATER];
      for (let i = 0; i < data.map.terrain.length; i++)
        if (data.map.terrain[i] === T.WATER && !data.map.resAmount[i])
          data.map.resAmount[i] = Math.round((fr[0] + fr[1]) / 2);
      data.map.fishStocked = true;
    }
    S = data;
    // a dock from before build 293 takes its shore off the land, once and for good
    // (Bld.dockShore): whatever has been built beside it since is not asked
    for (const b of S.buildings) if (b && b.key === 'dock') Bld.lockDock(b, true);
    Bld._block = null;
    // the relics this world hides: their pictures, asked now (never at boot)
    if (window.Relics && Relics.wantArt) Relics.wantArt();
    /* analytics: a continued save ends the SAME run it started as — so a
       closed_tab row from the tab it was left in is superseded by the real
       ending that comes later (migration 0007 keeps one row per run_id). A
       pre-stamp save has none: it is NAMED here by its lineage (seed, mode,
       size — Backend.legacyRunId), deterministically, and the name rides
       every later save. A fresh random name per load let one old save be
       finished again and again for a new card each time (tests/deck-sync.mjs
       §11b): one lineage is one run, on the device and on the server. */
    if (window.Backend) {
      if (!S.runId && Backend.legacyRunId) {
        try { S.runId = Backend.legacyRunId(S.seed, S.mode, S.sizeKey); } catch (e) {}
      }
      Backend.runId = S.runId || null;
    }
    /* …and the error tally is the RUN's (Feedback.runKey): a load of the same
       run — a Continue, an earlier save of it — keeps counting, any other run
       starts again. Here, never earlier: a load refused above never touched
       the live game's count. */
    if (window.Feedback && Feedback.resetRunErrors && Feedback.runKey !== (S.runId || null)) this.resetErrs(S.runId || null);
    /* A LOADED WORLD WAS NOT FOUNDED: the title's demo world left _freshRun
       true behind it, and Screens._enterNow read that as a new run — so every
       Continue from the title logged a fresh run_start under a new id, the
       game was counted twice on the dashboard and its earlier sitting read as
       walked away (tests/telemetry.mjs §6). A continued run is the run it was. */
    this._freshRun = false;
    // a save caught mid-draft (belt and braces): the first card is kept
    if (S.draft && !S.draft.done && S.draft.hand && S.draft.hand.length && window.Cards)
      Cards.pick(0);
    // pre-2×2 saves: the Town Center now claims a 2×2 footprint — pull it
    // inside the map, nudge any building the grown footprint swallows, and
    // make the ground under it buildable
    for (const tc of S.buildings.filter(b => b.key === 'tc')) {
      const sz = Bld.size('tc');
      tc.x = Math.max(0, Math.min(tc.x, CFG.W - sz));
      tc.y = Math.max(0, Math.min(tc.y, CFG.H - sz));
      for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) {
        const x = tc.x + dx, y = tc.y + dy, i = MapGen.idx(x, y);
        const other = S.buildings.find(o => o !== tc && Bld.covers(o, x, y));
        if (other) {
          const spot = MapGen.findNear(x, y, 5, (nx, ny) => Bld.tileFree(nx, ny));
          if (spot) { other.x = spot.x; other.y = spot.y; }
          else S.buildings.splice(S.buildings.indexOf(other), 1);
        }
        const t = S.map.terrain[i];
        const buildable = t === T.GRASS || t === T.STUMPS ||
          t === T.PEBBLES || t === T.BARREN || t === T.RUIN;
        if (!buildable) {
          S.map.terrain[i] = T.GRASS;
          if (S.map.resAmount) S.map.resAmount[i] = 0;
          S.map.seenTerrain[i] = T.GRASS;
        }
      }
    }
    Bld._block = null;
    this.setWonder(S.wonder);   // name, blurb and artwork follow the saved roll
    S.paused = true;
    { const pb = document.getElementById('btnPause'); if (pb) pb.textContent = '▶'; }   // (the ⏸ left the bar in build 214)
    UI.deselect();
    if (UI.exitPlacement) UI.exitPlacement();   // a load mid-placement cancels the mode whole
    UI._healLog = {};   // see newGame — a loaded save must not inherit a stale cooldown
    UI._threatAt = -1e9; UI._threatC = null;
    if (window.Prologue) Prologue.onWorldChange();   // a prologue save picks its script up where it was
    if (window.Sound) Sound.onWorldChange();        // throttle clocks are per-world, like R's one-shots
    if (window.DeckUI) DeckUI.onWorldChange();      // a load mid-aim puts the card back, untouched
    this._marvel = false;   // a save loaded mid-marvel is just a save
    this._dying = null;     // …and an announced-but-unfallen villager lives
    this._easeC = null;    // the ease day-cache must not leak across runs (day numbers collide)
    this.freeVis = false;
    this.vis = null;
    Units.clampToBoard();   // pull any unit off the (now impassable) map rim — e.g. a pre-border save
    this.countWearRoads();  // the roads a save carries call its walkers from the first step
    this._eclFree = null;   // a loaded act starts with everyone staring again
    /* A RIVAL WONDER WHERE THE MODE OFFERS NONE IS CALLED OFF (the operator's
       day-484 Hard save: the chief laid one on a build that let it, and the
       run was lost two days later). The works go; what the chief PAID goes
       back to its own stores (never the list price, never the player's);
       its builders are freed; the ground is left as it was found, with no
       ghost of the monument on the player's map. Before R.onNewGame, so the
       ground is painted once, clean. A finished run is a told story and is
       left alone. Draws nothing from G.rand. */
    if (!S.over && !this.wonderInPlay()) {
      for (const b of S.buildings.filter(o => o.owner === 'A' && o.key === 'wonder' && o.construction > 0)) {
        // what the site was PAID (Bld.cancelRefund's rule: `{}` for a free
        // one; the chief's own scaled bill only for a save from before `paid`)
        const paid = b.paid || (!('paid' in b) && Bld.effCost('A', 'wonder')) || {};
        if (S.ai && S.ai.res) for (const k in paid) S.ai.res[k] = (S.ai.res[k] || 0) + (paid[k] || 0);
        Bld.releaseBuilders(b);
        if (S.map.seenB) delete S.map.seenB[MapGen.idx(b.x, b.y)];
        Bld.removeToRuin(b, true);
        this.log('The rival abandoned its Wonder: Wonders rise only in Calm worlds.', 'note');
      }
      if (S.ai && S.ai.goal && S.ai.goal.wonder) S.ai.goal = null;   // and stops saving for one
    }
    R.onNewGame();
    this.updateVisibility();
    this.warmTribes();      // build the resident peoples' rigs here, not on first sighting
    if (window.Ruins && Ruins.warm) Ruins.warm();
    this.warmFx();
    // tier is DERIVED, never stored: a loaded save recomputes from its
    // Town Centers (onNewGame just dropped the cache) and re-asks for art.
    /* A LOAD WAITS ONLY FOR THE KINDS IT HOLDS (tests/boot.mjs §8): it used
       to count both tribes' villagers, both whole armies and both sapper
       sets — a phone Continue always sat out the plaque's 15 s floor. Counted
       now: every kind the player holds, every kind the rival holds but its
       villagers, and anything of any owner on ground in sight (the rival's
       villagers included, then); everything else goes behind, in the
       background tier. */
    // …and nothing it cannot show (build 207, see G.newGame): the last world's
    // dye is let go, and the background is what this world holds and can raise
    this._founding = false;
    if (Assets.pruneUnitArt) Assets.pruneUnitArt();
    Assets.loadUnitsArt(this.artShown());
    Assets.loadUnitsArt(this.artPresent('A').filter(u => u.kind !== 'villager'));
    Assets.loadVillagerArt('P', true); Assets.loadVillagerArt('A', true);
    Assets.loadUnitsArt(S.units.filter(u => u.owner !== 'P' && u.owner !== 'A'), true);
    if (Assets.wantYard) for (const b of S.buildings) Assets.wantYard(b, b.level, true);
    // seed the homestead memory QUIETLY: a town that loads already bonded keeps
    // its bonus without celebrating bonds it has had for a hundred days
    Bld.syncHomesteads(true);
    if (S.over) UI.showEnd(S.over.win, S.over.msg);
  },

  /* ---------------- main loop ---------------- */
  // run one subsystem for the frame, but NEVER let a thrown error escape and
  // kill the animation loop — a single unhandled exception used to leave the
  // game frozen solid (loop dead, only the DOM menu still alive). Each step is
  // isolated so a fault in one (say combat) can't stop the others or rendering;
  // the error is recorded (G.lastFrameError) and logged once so the true cause
  // is diagnosable, and the game keeps running.
  _safe(fn, tag) {
    try { fn(); }
    catch (e) {
      G.lastFrameError = tag + ' — ' + ((e && e.stack) || String(e));
      const key = tag + '|' + String(e);
      if (G._lastErrKey !== key) {
        G._lastErrKey = key;
        try { console.error('[Clanfire] recovered from a ' + tag + ' error (loop continues):', e); } catch (_) {}
        // …and the crash-report ring keeps it (js/feedback.js): a recovered
        // fault never reaches window.onerror, which is exactly why it is lost
        try { if (window.Feedback && Feedback.noteError) Feedback.noteError(tag + ': ' + ((e && e.message) || String(e)), e && e.stack, 'frame'); } catch (_) {}
        if (window.UI && UI.toast) { try { UI.toast('⚠️ Hit a ' + tag + ' glitch but recovered — game continues', true); } catch (_) {} }
      }
    }
  },
  SHELL_DRAW_MS: 130,     // how often the world is repainted behind a shell screen
  SHELL_STILL_MS: 1000,   // …and a paused world (the draft, the pause menu), which does not move
  PREFETCH_MS: 100,       // how often the opening view's ground is asked for while a world waits (TerrainX.prefetch)
  // the title's painted backdrop, decoded and on the page (same file the
  // splash shows, so the cross-fade has no scene change in it)
  titleGlenUp() {
    // the night title (js/titlescreen.js) lifts on ITS picture — the one the
    // splash is wearing — or on the markup's own copy beneath it
    const img = (window.TitleScreen && TitleScreen.live() && TitleScreen.glenImg()) ||
      document.querySelector('#scrTitle .tbg img');
    return !!(img && img.complete && img.naturalWidth > 0);
  },
  /* THE SIM HALF OF A FRAME, as one call (tools/ai-harness.mjs). Everything
     that advances the WORLD by `sdt` simulated seconds lives here, in the
     order the frame has always run it — the day tick, the buildings, the
     units, combat, then the world's own clocks — so a headless harness that
     steps the game calls this and picks up every tick added later without
     being edited. `dt` is the REAL frame time: the fog's refresh cadence has
     always counted that, not the scaled time (the Calm modal's slow motion
     never slowed the fog), and a caller with no real clock passes none and
     gets sdt. What stays in G.frame: the pause/over gate, the slow-motion
     scale, S.playtime (real seconds) and everything drawn or shown. */
  simStep(sdt, dt) {
    if (dt == null) dt = sdt;
    const dtDays = sdt * 1000 / CFG.DAY_MS;
    G._safe(() => {
      S.dayT += sdt * 1000;
      let guard = 0;
      while (S.dayT >= CFG.DAY_MS && guard++ < 4) {
        S.dayT -= CFG.DAY_MS;
        G.dayTick();
        if (!S || S.over) break;
      }
    }, 'day');
    if (S && !S.over) {
      G._safe(() => Bld.update(dtDays), 'buildings');
      G._safe(() => Units.update(sdt), 'units');
      G._safe(() => Combat.update(sdt), 'combat');
      G._safe(() => {
        G.dyingTick(sdt);      // the villager whose death was announced a beat ago
        G.krakenTick(sdt);
        G.eclipseTick(sdt);
        G.fireTick(sdt);
        G.strifeTick(sdt);
        G.starfallTick(sdt);
        G.dragonTick(sdt);
        // the cards' timed effects run on game days, so a pause freezes them (js/deck.js)
        if (S.deck && S.deck.fx && S.deck.fx.length && window.Deck) Deck.tick();
        // …and so does a card's strike in flight (js/deckfx.js: the star falls on sim time)
        if (S.deck && S.deck.strike && window.Deck && Deck.strikeTick) Deck.strikeTick(sdt);
        // …and a card's kraken risen against the rival (js/deckfx-rival.js)
        if (S.deck && S.deck.kraken && window.Deck && Deck.krakenTick) Deck.krakenTick(sdt);
        G.dragonT = (G.dragonT || 0) - sdt;
        if (G.dragonT <= 0) {
          G.dragonT = 1.3;   // the special-event pulse: each maybe* self-gates on its armed state
          G.maybeDragon(); G.maybeSons();
          if (G.maybeCache) G.maybeCache();
          if (G.maybeWinter) G.maybeWinter();
          if (G.maybePlague) G.maybePlague();
        }
        G.visT -= dt;
        if (G.visT <= 0) { G.visT = 0.35; G.updateVisibility(); }
        // the rival sees as it walks, not only at dawn (AI.glance): twice more a day
        { const third = (S.dayT * 3 / CFG.DAY_MS) | 0;
          if (third !== G._glT) { G._glT = third; if (third > 0 && S.ai && AI.glance) AI.glance(); } }
        /* THE PROLOGUE'S GUIDE (js/prologue.js) reads the world on the SIM's
           clock, so the scripted harness (tools/ai-harness.mjs, which never
           runs G.frame) plays it exactly as a player does; its pictures are
           G.frame's (Prologue.frame). Real seconds: a line's reading time is
           a person's. One falsy read outside a prologue world. */
        if (S.scenario && window.Prologue && Prologue.simTick) Prologue.simTick(dt);
        /* G.autosave is GONE, on purpose: it serialized the ENTIRE game
           state (a multi-megabyte JSON.stringify) every 10 real seconds
           into a field nothing ever read — a metronome of frame hitches
           for zero benefit. The real safety nets are Backend.autosaveNow
           (cadence + tab-hide), which drops the local crash snapshot. */
      }, 'world');
    }
  },
  frame(t) {
    const f0 = performance.now(), gap = t - G.lastT;
    // (never backwards: a frame stamped before the clock it is measured from would run every animation in reverse)
    const dt = Math.max(0, Math.min(0.1, gap / 1000 || 0.016));
    G.lastT = t;
    if (G._founding) G._founding = false;   // a founding that threw (G.newGame) never holds the art asks
    if (S && !S.paused && !S.over) {
      /* SLOW MOTION while the first Calm game's victory modal has the floor
         (Screens.showVictoryPaths): the SIM runs at Screens.MODAL_SLOW (×0.2)
         so reading two paragraphs on day one costs the town nothing — render
         and UI below stay on real dt, so the game never looks frozen. A flag,
         never a DOM query per frame; scale 1 (a single multiply) otherwise. */
      const scale = (window.Screens && Screens._modalUp) ? (Screens.MODAL_SLOW || 0.2) : 1;
      const sdt = dt * scale;
      S.playtime = (S.playtime || 0) + dt;
      G.simStep(sdt, dt);
      if (Backend.stepTick) Backend.stepTick();   // the first minute's 30 s / 60 s
    }
    if (S) {
      // a terrain bake left DUE by founding a run is spread over these frames
      // (R.deferBake / R.tickBake) instead of freezing the press that asked
      /* BEHIND THE SPLASH THE THREAD HAS NOTHING ELSE TO DO, so the held
         bake runs in big slices there (a 6ms slice at a throttled phone's
         frame rate stretched a one-second bake over twenty seconds). */
      /* …and behind the title or a reward screen holding the journey's next game
         (Prologue.holding) a bigger slice: those screens animate on the
         compositor, and the bake is what the next press is waiting on */
      G._safe(() => R.tickBake(document.getElementById('splash') ? 40
        : (window.Prologue && Prologue.holding && Prologue.holding() && window.Screens && Screens.current !== 'playing') ? 12 : 6), 'bake');
      // …and the slow TAIL of a terrain repaint (a sapper joining a lake hands
      // drawTilesAt a whole water region) drains here too, so the spadeful
      // that asked for it does not freeze the frame — see R.tickRepaint
      G._safe(() => R.tickRepaint(5), 'repaint');
      // …and watch for the ground having been thrown away under us (iOS purges
      // canvas pixels in the background — R.watchCache)
      G._safe(() => R.watchCache(t), 'cache');
      /* A WORLD NOBODY IS PLAYING IS DRAWN AT A GLANCE RATE, NOT A GAME RATE.
         Every shell screen — title, new game, the draft — sits over the world
         and shows it only through a heavy gradient, and drawing a big map
         costs real milliseconds a frame (measured at 751ms across the ~2s the
         draft was up on an xlarge island map — more than the whole terrain
         bake it was competing with). At a few frames a second the backdrop
         looks the same and the thread is free for the bake and the cards. The
         PLAYING screen is untouched: it draws every frame, as it must. */
      let skip = false;
      if (!(window.Screens && Screens.current === 'playing')) {
        // …and a world still being BAKED is not drawn behind a shell screen at
        // all: there is nothing worth showing through the gradient but a
        // half-painted map, and the frames are wanted for the baking
        if (R._bake || R._bakeDue) skip = true;
        // …and a world the night painting stands in front of (the new-game
        // screen, the draft — Screens.nightUp) is not drawn at all
        else if (window.Screens && Screens.nightUp && Screens.nightUp()) skip = true;
        /* …and a world that is STANDING STILL — a founded run held behind the
           draft, the new-game screen or the pause menu (Screens.show pauses
           it) — has nothing new to show at all, so it is drawn once a second:
           enough to pick up art landing or the bake finishing, and the thread
           goes to the cards and the people's strips (the playtest's laggy
           draft). The title's demo world moves, and keeps the glance rate. */
        /* …timed by the PAGE's clock, never the frame's timestamp: the first
           frame after a long task carries the stamp of the vsync it was due
           on, seconds stale (a 0.9-3.4 s map generation stamped the throttle
           that far in the past), and the next frame drew again at once
           (tests/boot.mjs aStillWorldIsDrawnOnceASecond) */
        else if (performance.now() - (G._shellDrawT || 0) < (S.paused && !(window.Screens && Screens._demo) ? G.SHELL_STILL_MS : G.SHELL_DRAW_MS)) skip = true;
        else G._shellDrawT = performance.now();
      }
      // (before the draw: a step coarser clears the screen, and this draw fills it)
      if (!skip && R.keepPace && window.Screens && Screens.current === 'playing') R.keepPace(performance.now());
      if (!skip) G._safe(() => R.draw(dt), 'render');
      /* THE GROUND IS READY WHEN THE WORLD OPENS (tests/terrain-v4.mjs §12):
         the V4 ground's chunks are asked for from R.draw alone, which does not
         run behind the draft or the plaque, so every world opened on flat
         stand-in ground that popped in square by square. While a world is
         being FOUNDED (its draft) or ENTERED (the plaque — a Continue's
         included) and is not being drawn, the workers are asked for the view
         it will open on: this camera, at the zoom enterGame gives it. Never
         behind the pause menu or Settings — a played world's own view is what
         its draws keep — never for the title's demo, never a draw. Guarded on
         the method, so a cached older terrain.js simply stands down. */
      else if (window.TerrainX && TerrainX.prefetch && TerrainX.on && TerrainX.ready && !S.over && window.Screens &&
               !Screens._demo && (Screens._entering || (S.played === false && (Screens.current === 'draft' ||
                 (Screens.current === 'title' && S.scenario) ||
                 // the journey's next game, founded behind the reward screen (Prologue._armNext)
                 (window.Prologue && Prologue.holding && Prologue.holding())))) &&
               performance.now() - (G._pfT || 0) >= (Screens._entering ? 0 : G.PREFETCH_MS)) {
        // behind the plaque the press is waiting on this ground (enterGame): every frame, and
        // every arrival in; behind the draft the cards are moving, so a glance rate and one
        G._pfT = performance.now();
        G._safe(() => {
          // a journey world opens on its glide: every view of it (Prologue.glideViews, build 207)
          const vs = S.scenario && window.Prologue && Prologue.glideViews && TerrainX.prefetchViews ? Prologue.glideViews() : null;
          if (vs && vs.length) TerrainX.prefetchViews(vs, Screens._entering ? 6 : 0);
          else { const z = R.defaultZoom(); TerrainX.prefetch(R.cam.x + R.viewW() / z / 2, R.cam.y + R.viewH() / z / 2, z, Screens._entering ? 6 : 0); }
        }, 'prefetch');
        // …and the ground under its buildings, measured in the same wait (Footing.warm, build 207)
        if (window.Footing && Footing.warm) G._safe(() => Footing.warm(Screens._entering ? 6 : 2), 'footing');
      }
      /* the title is ready when the GLEN is on screen (tests/boot.mjs): the
         painted backdrop is opaque, so the demo world behind it can bake
         whenever its art lands — waiting for that bake held the splash on a
         phone for the length of every world probe, over a picture that was
         already there. Without the backdrop (no art) the demo IS the title,
         and the old rule stands: baked with the art and drawn. Boot's own
         failsafe still covers a boot that never gets here. */
      if (window.Boot && !Boot.ready && window.Screens && Screens.current === 'title'
          && (G.titleGlenUp() || (!skip && R.terrainCache && !R._bake && !R._bakeDue))) Boot.markReady();
      G._safe(() => UI.refresh(dt), 'ui');
      // THE PROLOGUE's Elder, pulse, hand and goal (js/prologue.js): its
      // pictures every frame, paused or not; one falsy read elsewhere
      if (window.Prologue && Prologue.frame && (S.scenario || Prologue.up)) G._safe(() => Prologue.frame(dt), 'prologue');
      // THE CARD SYSTEM's in-game deck (js/deckui.js): with the switch off this
      // is one falsy read — no DOM, no listeners, nothing built. It runs after
      // UI.refresh on purpose: a resource number counting up holds the bar.
      if (window.Deck && window.DeckUI) G._safe(() => { if (Deck.on()) DeckUI.frame(dt); }, 'deck');
    }
    /* THE BACKGROUND ART GOES IN IN THE TIME A FRAME LEAVES (Assets.frameTick,
       build 207): while a world is played, a strip nobody is waiting for is
       installed here, after the frame's own work and only in what is left of
       it, never in the between-frames slices that took ten milliseconds
       before every frame of a game's first minute */
    if (window.Assets && Assets.frameTick) G._safe(() => Assets.frameTick(performance.now() - f0, gap), 'art');
    requestAnimationFrame(G.frame);
  },
};

window.addEventListener('load', () => {
  R.init();
  UI.init();
  // the gesture listeners that make audio possible at all under autoplay
  // policy; it creates no AudioContext until something actually asks to play
  if (window.Sound) Sound.init();
  if (window.Assets) Assets.init();   // async; image art swaps in as it decodes
  if (window.Backend) {
    Backend.init();   // async; the game never waits on the network
    if (Backend.startSession) Backend.startSession();   // analytics: time on site
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && G._marvel && G._marvelEnd) G._marvelEnd();   // a Wonder's held beat ends now
      if (document.hidden && G._fallEnd) G._fallEnd();                     // …and so does a falling hall's
      if (document.hidden && window.S && !S.over &&
          !(window.Screens && Screens._demo)) Backend.autosaveNow('hide');
    });
    // analytics: where the player LEFT (G.noteLeaving) — both events, since
    // iOS Safari often skips pagehide; Backend.logLeaving dedupes the pair
    document.addEventListener('visibilitychange', () => { if (document.hidden) G.noteLeaving(); });
    window.addEventListener('pagehide', () => G.noteLeaving());
  }
  /* COMING BACK TO THE TAB IS WHEN THE GROUND IS FOUND MISSING (R.watchCache).
     iOS throws canvas pixels away while the game is in the background, so the
     first frame back is the one that must notice — checked here at once rather
     than waiting out the heartbeat, and on pageshow too, which is what fires
     when Safari restores the page from its back/forward cache. Deliberately
     NOT gated on Backend existing: the ground going black has nothing to do
     with saving. */
  {
    const look = () => { if (!document.hidden && window.R && R.cacheReturned) R.cacheReturned(); };
    document.addEventListener('visibilitychange', look);
    window.addEventListener('pageshow', look);
  }
  Screens.init();
  Screens.show('title');   // builds the demo world behind the logo
  /* THE SPLASH LIFTS ONTO A DRAWN TITLE, never onto a gap (tests/boot.mjs).
     Screens.show built the world; the canvas is still blank until a frame
     actually runs, so Boot is told the title is ready from INSIDE the first
     frame — one draw later than the state was made, which is the difference
     between a cross-fade and a flash of empty ground. */
  requestAnimationFrame(t => {
    G.lastT = t;
    requestAnimationFrame(ts => { G.frame(ts); });   // the loop starts; G.frame marks the title ready once its world is drawn
  });
});
