"use strict";
/* AI rival civilization. Every game the rival chief rolls a personality that
   shapes the whole tribe: what it builds and where, what soldiers it fields,
   whether it walls itself in, how much it loves the water, and how eager it
   is to march on you. No more identical square villages of spearmen. */

const AI = {
  /* Each persona:
     order      — build order (keys from CFG.BUILDINGS; duplicates allowed).
                  Every chief, whatever their temper, raises a barracks and a
                  couple of watchtowers early — basic protection is not a
                  personality trait
     mix        — army composition weights [kind, share]; kinds map to their
                  training building, advanced lines unlock at building L3
     raidPower  — attack when my power > theirs × this (lower = bolder)
     raidDayAdd — shift on the mode's earliest raid day
     raidShare  — fraction of the army that marches
     raidCd     — days between raids
     walls      — build a wall ring (with gates) around town
     dockTC     — TC level needed before it goes to sea (0 = never bothers)
     boats/ships— fishing fleet size / fighting-hull cap divisor of aiArmyCap
     tcDays     — [day for TC2, day for TC3]
     blurb      — what your scouts whisper at first light

     ORIGIN CARDS (js/cards.js) sit on top of these profiles: the rival is
     dealt 3 cards and keeps 1, and the kept card sets BOTH its starting boon
     and its persona (each card's `lean` names one of these profiles — the
     card IS the persona now). The card also sets S.ai.opening = { bias,
     fired: true, until, card }, which drives the early behavior leans in
     daily() ('scout' | 'raid' | 'boom' | 'sea' | 'turtle' | 'spread').
     THE RULE: a new rival temperament is added as a CARD with a `lean`
     (and, if needed, a new persona profile here) — no new wiring. */
  PERSONAS: {
    homesteader: {
      name: 'Homesteader',
      order: ['farm', 'house', 'barracks', 'lumber', 'lodge', 'tower', 'farm', 'house',
              'tower', 'quarry', 'house', 'farm', 'range', 'farm', 'house'],
      mix: [['defender', 0.45], ['archer', 0.3], ['longbow', 0.25]],
      raidPower: 1.7, raidDayAdd: 25, raidShare: 0.5, raidCd: 16,
      walls: false, dockTC: 2, boats: 2, shipDiv: 4, tcDays: [22, 55],
      blurb: 'a patient farmer-chief, slow to anger, rich in grain.',
    },
    warlord: {
      name: 'Warlord',
      order: ['barracks', 'house', 'lumber', 'farm', 'range', 'farm', 'house', 'stable', 'tower',
              'farm', 'barracks', 'house', 'farm', 'house', 'tower', 'siege'],
      mix: [['defender', 0.3], ['axeman', 0.2], ['archer', 0.2], ['rider', 0.2], ['catapult', 0.1]],
      raidPower: 1.1, raidDayAdd: -15, raidShare: 0.7, raidCd: 10,
      walls: false, dockTC: 2, boats: 1, shipDiv: 4, tcDays: [30, 70],
      blurb: 'a warmonger who prizes the spear over the plough.',
    },
    horselord: {
      name: 'Horselord',
      order: ['farm', 'house', 'barracks', 'lumber', 'stable', 'tower', 'farm', 'house',
              'tower', 'farm', 'stable', 'house', 'farm'],
      mix: [['rider', 0.45], ['horsearcher', 0.25], ['defender', 0.15], ['archer', 0.15]],
      raidPower: 1.15, raidDayAdd: -8, raidShare: 0.6, raidCd: 8,
      walls: false, dockTC: 2, boats: 1, shipDiv: 4, tcDays: [26, 62],
      blurb: 'a horselord — swift riders strike and are gone.',
    },
    mariner: {
      name: 'Mariner',
      order: ['farm', 'house', 'barracks', 'lumber', 'tower', 'house', 'farm', 'range',
              'tower', 'house', 'farm'],
      mix: [['archer', 0.35], ['longbow', 0.25], ['defender', 0.4]],
      raidPower: 1.3, raidDayAdd: 5, raidShare: 0.6, raidCd: 14,
      walls: false, dockTC: 1, boats: 3, shipDiv: 3, tcDays: [25, 58],
      blurb: 'a mariner-chief — nets in the shallows, fire and bombards off the coast.',
    },
    mason: {
      name: 'Mason',
      order: ['quarry', 'house', 'barracks', 'lumber', 'tower', 'farm', 'house', 'tower',
              'farm', 'range', 'tower', 'house', 'siege'],
      mix: [['defender', 0.3], ['archer', 0.3], ['longbow', 0.2], ['ballista', 0.1], ['catapult', 0.1]],
      raidPower: 1.9, raidDayAdd: 30, raidShare: 0.5, raidCd: 18,
      walls: true, dockTC: 2, boats: 2, shipDiv: 5, tcDays: [24, 58],
      blurb: 'a cautious mason — stone towers, and walls going up.',
    },
    forager: {
      name: 'Forager',
      order: ['lodge', 'farm', 'barracks', 'lumber', 'house', 'tower', 'quarry', 'farm',
              'house', 'tower', 'lumber', 'quarry', 'farm', 'house', 'range'],
      mix: [['defender', 0.3], ['axeman', 0.15], ['archer', 0.35], ['rider', 0.2]],
      raidPower: 1.4, raidDayAdd: 15, raidShare: 0.6, raidCd: 14,
      walls: false, dockTC: 2, boats: 2, shipDiv: 4, tcDays: [18, 45],
      blurb: 'a hoarder of timber and stone — weak now, but growing fast.',
    },
  },

  persona() { return this.PERSONAS[S.ai && S.ai.persona] || this.PERSONAS.homesteader; },

  /* WHAT THE CHIEF KNOWS HOW TO USE (tests/ai-coverage.mjs) — the ledger the
     adaptation harness reads. Every building in CFG.BUILDINGS and every unit
     in CFG.UNITS is listed here ONCE: either with the routine(s) through
     which the chief comes by it (`by` — real method names on this object,
     at least one of which names the key, or a persona's order/mix does), or
     with `skip` and the reason it is deliberately not the chief's.
     Add a building or a unit to the config and tests/ai-coverage.mjs goes
     red until it has a line here, so "the rival never learned about the new
     thing" is a failing contract on the day the thing is added — not a
     report from a player three builds later. The harness then says which
     listed capabilities no run ever exercised (tools/ai-harness.mjs,
     "declared but never used"). The training lines (which hall, which
     rank) are NOT listed: they are read off the config (AI.lines). */
  KNOWS: {
    buildings: {
      tc:         { by: ['bestBuild'], note: 'founded with the world; its storeys are a savings goal' },
      farm:       { by: ['openingBook', 'growthKey', 'bestBuild'] },
      house:      { by: ['openingBook', 'growthKey', 'bestBuild'] },
      lumber:     { by: ['openingBook', 'growthKey', 'bestBuild'] },
      quarry:     { by: ['openingBook', 'growthKey', 'bestBuild'] },
      lodge:      { by: ['openingBook', 'bestBuild'] },
      tower:      { by: ['openingBook', 'towerSpot', 'bestBuild'] },
      barracks:   { by: ['openingBook', 'growthKey', 'bestBuild'] },
      range:      { by: ['openingBook', 'bestBuild'] },
      stable:     { by: ['openingBook', 'bestBuild'] },
      siege:      { by: ['openingBook', 'bestBuild'] },
      sapper:     { by: ['bestBuild'] },
      dock:       { by: ['bestBuild', '_buildDock'], note: 'scored off the map read (AI.geo)' },
      trade:      { by: ['bestBuild'] },
      warcamp:    { by: ['aiWarCamp'] },
      wall:       { by: ['maybeWalls'] },
      gate:       { by: ['maybeWalls', '_doorIn'] },
      mine:       { by: ['maybeMine', 'plotMine'], note: 'claimed by a villager, never built' },
      wonder:     { by: ['maybeWonder'], note: 'Calm only (G.wonderInPlay)' },
      road:       { skip: 'the road builder and its boosts are the player\'s alone' },
      raidercamp: { skip: 'a barbarian camp belongs to the wilds; the chief burns them (maybePurge)' },
    },
    units: {
      villager:    { by: ['_daily'], note: 'hired through the forage valve, not the queue' },
      sapper:      { by: ['trainForces'] },
      defender:    { by: ['trainArmy'] }, axeman:      { by: ['trainArmy'] }, elite:    { by: ['trainArmy'] },
      archer:      { by: ['trainArmy'] }, longbow:     { by: ['trainArmy'] }, marksman: { by: ['trainArmy'] },
      rider:       { by: ['trainArmy'] }, horsearcher: { by: ['trainArmy'] }, lancer:   { by: ['trainArmy'] },
      catapult:    { by: ['trainArmy', 'trainForces'] },
      ballista:    { by: ['trainArmy'] },
      trebuchet:   { by: ['trainForces'] },
      siegetower:  { by: ['trainForces'] },
      fishboat:    { by: ['trainForces'] }, transport: { by: ['trainForces'] },
      fireship:    { by: ['trainForces'] }, bombard:   { by: ['trainForces'] },
      wolf: { skip: 'a beast of the wild' }, boar: { skip: 'a beast of the wild' }, bear: { skip: 'a beast of the wild' },
      deer: { skip: 'a beast of the wild' }, cow:  { skip: 'a beast of the wild' },
      raider: { skip: 'the barbarians\' fighter' }, brute: { skip: 'the barbarians\' fighter' },
    },
    // mode dials the chief reads with a default of its own (a mode may leave them out)
    optionalDials: ['aiOff', 'aiEarly', 'aiHarass', 'aiHarassLead', 'aiRaidCdMult', 'aiVulnDay', 'aiWonderDay', 'aiGather',
      'aiActions', 'aiRampDays', 'aiVillEvery', 'aiVillCap', 'aiVillPurse', 'aiGuard'],
  },

  init(spawn, pk) {
    /* VARIABLE OPENINGS: the rival opens on its own rolled package (same
       bands as the player's — see G.rollStart). Its persona, opening bias
       and starting boon are set by the ORIGIN CARDS draft (Cards.deal),
       which newGame runs immediately after this. */
    S.ai = {
      res: Object.assign({}, pk ? pk.res : { food: 200, wood: 150, stone: 60, gold: 0 }),
      orderI: 0,
      raidCd: 0,
      persona: 'homesteader',   // provisional — the kept card names the persona
      // LAYER 5: within-game memory — what it has learned about this opponent
      memory: { wallStop: false, wallHit: 0, lastRaidRazed: false },
    };
    G.clearFootprint(spawn.x, spawn.y, 'tc');
    Bld.place('A', 'tc', spawn.x, spawn.y, { free: true, instant: true });
    // the rolled crew walks the lanes — a village that starts lived-in
    const n = Math.min(3, (pk && pk.villagers) || 2);
    for (let i = 0; i < n; i++) {
      const spot = MapGen.findNear(spawn.x + 1, spawn.y + Bld.size('tc'), 4,
        (x, y) => Path.passable(x, y, 'A') && !Bld.at(x, y)) || { x: spawn.x, y: spawn.y + 2 };
      Units.spawn('villager', 'A', spot.x, spot.y);
    }
    /* A HALL THAT IS HELD (the mode's `aiGuard`, Hard's alone): soldiers at the
       door from day one (every fourth a bow), so a card's war band cannot walk
       in before the town has raised a yard. They are the tribe's own from
       then on — fed, posted and marched like any it trains. */
    const m = CFG.MODES[S.mode] || {}, guard = m.aiGuard || 0;
    for (let i = 0; i < guard; i++) {
      const kind = i % 4 === 3 ? 'archer' : 'defender';
      const at = Bld.spawnSpotAt('A', kind, spawn.x, spawn.y + Bld.size('tc'));
      if (at) Units.spawn(kind, 'A', at.x, at.y);
    }
  },

  /* ================= THE WALL LINE — reserved ground ===================
     A BUILDING IS NOT A WALL. A farm has 100 hp where a wall has 300–2600 —
     and, far worse, it does not block movement at all: `Path.passable` stops
     only on wall/gate, so a hut standing in the ring is a doorway an attacker
     strolls through without swinging once. A real game showed exactly that —
     a farm predating the ring, the wall builder stopping either side of it,
     and the whole defence undone by one soft tile.

     Three rules keep the line whole, in priority order:
       1. RESERVE  (prevention) — the intended ring is off-limits to every
          economy/military building from day one, walls and gates excepted.
       2. REPAIR   (`mendWallLine`) — a builder that meets a friendly building
          on the line bulges the wall OUTWARD around it (enclosing it), or, if
          the ground won't take a bulge, moves the building inside and closes
          the tile. It never leaves the building AS the segment.
       3. AUDIT    (`wallAudit`) — the standing line is walked each build cycle
          for soft segments and for holes a razed section left behind; those
          are closed AHEAD of any new frontage.
     `WALL_R` is the single source of truth for where the line runs — it must
     match the radius `maybeWalls` seals (`perimeterGaps(cx, cy, 5)`). */
  WALL_R: 5,
  wallCenter(tc) {
    tc = tc || Bld.tcOf('A');
    if (!tc) return null;
    return { cx: Bld.cx(tc) | 0, cy: Bld.cy(tc) | 0 };
  },
  onWallLine(x, y, tc) {
    const c = this.wallCenter(tc);
    if (!c) return false;
    return Math.max(Math.abs(x - c.cx), Math.abs(y - c.cy)) === this.WALL_R;
  },
  // the ring walked in order, so neighbours in the array are neighbours on the ground
  wallRing(tc) {
    const c = this.wallCenter(tc);
    if (!c) return [];
    const R = this.WALL_R, cx = c.cx, cy = c.cy, ring = [];
    for (let dx = -R; dx <= R; dx++) ring.push([cx + dx, cy - R]);
    for (let dy = -R + 1; dy <= R; dy++) ring.push([cx + R, cy + dy]);
    for (let dx = R - 1; dx >= -R; dx--) ring.push([cx + dx, cy + R]);
    for (let dy = R - 1; dy >= -R + 1; dy--) ring.push([cx - R, cy + dy]);
    return ring;
  },
  isFort(b) { return !!b && (b.key === 'wall' || b.key === 'gate'); },

  /* A RING TILE IS FRONTAGE ONLY IF SOMEBODY COULD STEP ONTO IT FROM OUTSIDE
     (tests/wall-line.mjs §10 — a real day-191 save, with the picture: six
     palisade sections along the SOUTH SHORE OF A POND, the water lapping the
     far side of every one of them, while the whole west side of the ring
     stood open and the player's twenty-strong war party walked in through
     it). perimeterGaps counted every PASSABLE ring tile as a seam, so a
     stretch of ring running along a shore read as open frontage and was
     walled at the same price as the lane an army actually uses — and with
     the old section cap binding (27 of 28), the shore sections were the
     ones that spent it.
     The pathfinder never cuts a corner (Path.canStep: a diagonal step needs
     BOTH orthogonal tiles open), so the only way onto a ring tile from
     outside is through one of its four orthogonal neighbours that lie
     beyond the ring. If none of those is passable, the water (or the wood,
     or the crag) IS the wall there and there is nothing to lay: such a tile
     can only be entered along the ring, from a neighbour that is a door in
     its own right. A read of the chief's own passability, like every other
     ring read — and it heals itself: fell the wood beyond the ring, bridge
     the pond, and the next daily read finds the tile exposed and closes it. */
  ringExposed(x, y, cx, cy, R, owner) {
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, ny = y + oy;
      if (Math.max(Math.abs(nx - cx), Math.abs(ny - cy)) <= R) continue;   // on or inside the ring
      if (MapGen.inB(nx, ny) && Path.passable(nx, ny, owner || 'A')) return true;
    }
    return false;
  },

  /* ---- A SHOOTING GALLERY IS NOT A BUILDING SITE (tests/wall-line.mjs) ----
     A real day-146 game: the player parked two catapults on the far bank of a
     channel and shelled the rival's shoreline tower. The chief rebuilt it
     TWELVE times in seventeen days — each time into the same gallery, because
     `towerSpot` scores a site on what it covers and knows nothing about who
     can shoot it, and its own "reinforce the flank the player keeps hitting"
     bias actively steered it back to the shore. Every rebuild was stone and a
     villager's week handed to an enemy that could never be reached.

     So: ground the chief's own hands cannot walk to, that an enemy CAN stand
     on, is a gun position. Anything of ours inside a siege engine's throw of
     one is in a shooting gallery, and a gallery is not a site. This is not a
     read of hidden state — it is the lie of the land beside its own town,
     which a chief can see perfectly well.

     The radius is DERIVED from the common engine (`catapult.rng`) plus a
     tile's grace, never hand-picked: it is exactly "can a catapult standing
     over there hit this". The trebuchet reaches further, and is deliberately
     NOT the bound — an 8-tile exclusion round every unreachable bank makes a
     narrow map unbuildable. What catches the longer engines is the other half
     of this rule, `burnedGround`: whatever keeps killing our works, we stop
     rebuilding into it. */
  galleryR() { return ((CFG.UNITS.catapult || {}).rng || 5.5) + 1; },
  _gallery: null, _galleryDay: -1, _galleryGen: -1,
  galleryMask() {
    const gen = Bld._blockGen || 0;
    if (this._gallery && this._galleryDay === S.day && this._galleryGen === gen) return this._gallery;
    const W = CFG.W, H = CFG.H, m = new Uint8Array(W * H);
    this._gallery = m; this._galleryDay = S.day; this._galleryGen = gen;
    const reach = this.aiLandReach();
    if (!reach) return m;
    const R = this.galleryR(), R0 = Math.ceil(R), R2 = R * R;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (reach[i]) continue;                      // our own ground — a fair fight
      if (!Path.passable(x, y, 'P')) continue;     // not ground anyone can stand on
      // …a gun could stand here: paint its throw onto OUR ground
      for (let dy = -R0; dy <= R0; dy++) for (let dx = -R0; dx <= R0; dx++) {
        if (dx * dx + dy * dy > R2) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
        const j = ny * W + nx;
        if (reach[j]) m[j] = 1;
      }
    }
    return m;
  },
  inGallery(x, y) {
    if (!MapGen.onBoard(x, y)) return false;
    return !!this.galleryMask()[MapGen.idx(x, y)];
  },

  /* ---- ANSWER THE GUNS (tests/wall-line.mjs) ----
     Refusing to rebuild into a shooting gallery stops the chief FEEDING an
     unanswerable siege. It does not answer it. A tribe being shelled from
     ground it cannot walk to has one strategic problem and it is not "where
     should the next farm go": it must reach out and kill the battery, and
     until it can, everything else waits.

     DETECTION IS FOG-HONEST. It counts only enemy engines the chief can
     actually SEE (`canSee`), standing on ground its own hands cannot walk to,
     within their own weapon's throw of something of ours. That is exactly the
     situation the player creates by parking catapults across a channel, and
     nothing else trips it.

     THE ANSWER IS WHATEVER IT CAN REACH WITH. In order of what the tech tree
     allows: an engine of its own (a trebuchet outranges everything; a catapult
     at least trades at parity), or a WARSHIP if the guns stand on a bank its
     hulls can sail to — which is the answer available long before a Siege
     Workshop, since that wants a level-3 hall. The reaction raises those
     buildings and those units to the top of the day's spending, and stands
     itself down `GUN_MEMORY` days after the last gun is seen, so a chief that
     wins its counter-battery duel goes straight back to attacking. */
  GUN_MEMORY: 12,

  /* the smallest standing guard the engine road may hold the drill down to
     (the stand-down in `daily`, tests/rival-strength.mjs) — below it the
     basic drill resumes whatever the plan, because a town with no spears in
     it is not saving for a workshop, it is waiting to be taken. */
  HOLD_FLOOR: 3,

  /* IS THE DRILL HELD FOR THE ENGINE ROAD? (the stamp in `daily`, read by
     trainArmy / bestBuild / the workshop jar / the raid gate.) A named rule
     rather than an inline block so the contract pins THIS predicate and not
     a copy of it. Every term is the chief's own knowledge: its posture, the
     towers it REMEMBERS at the target, the lesson a fruitless raid taught,
     what stands in its own yard. */
  engineHold(read) {
    const ai = S.ai; if (!ai || !read) return false;
    if (S.peace) return false;
    if (ai.posture !== 'PUSH' && ai.posture !== 'PRESSURE') return false;
    if (!(read.foeTower > 0)) return false;             // nothing to need an engine for
    if (!(ai.memory && ai.memory.towerStop)) return false;   // no raid has come home empty yet
    let guard = 0, engine = false;
    for (const u of S.units) {
      if (u.owner !== 'A' || !Units.isMilitary(u) || Units.isNaval(u)) continue;
      if (Units.isSiege(u) || u.kind === 'ballista') { engine = true; break; }
      guard++;
    }
    if (engine) return false;                           // the tool is already in hand
    return guard >= this.HOLD_FLOOR;                    // …and the town still has a guard on its feet
  },

  seenGuns() {
    /* NOBODY IS SHELLING US DURING A TRUCE (tests/calm-peace.mjs). This read
       drives a strategic reaction — commanding build utilities for the dock,
       the workshop and the hall, engines and hulls trained ahead of the
       wall-breaking quota, and answerTheGuns walking the battery out to
       firing position — off the mere PRESENCE of a player ranged unit on
       ground the chief cannot walk to. At peace that is a Calm player's
       archer standing in their own country, and the chief was rebuilding its
       whole economy around an attack that is not happening, then marching
       engines at a town it is not at war with. The funnel, not a hand-rolled
       owner check: the guns are real again the moment the player strikes. */
    if (!Combat.hostile('A', 'P')) return [];
    const reach = this.aiLandReach();
    const out = [];
    for (const u of S.units) {
      if (u.owner !== 'P' || !Units.isMilitary(u)) continue;
      // a bow on a tower's platform is the town's own wall-top, not a battery
      // parked on ground we cannot walk to (the tower tile is solid ground)
      if (u.perch || u.climb) continue;
      const rng = CFG.UNITS[u.kind].rng || 0;
      if (rng < 4) continue;                       // not a stand-off weapon
      if (!this.canSee(u)) continue;               // never a gun we have not laid eyes on
      const i = MapGen.idx(u.x | 0, u.y | 0);
      if (Units.isNaval(u)) { /* a hull is unreachable by definition */ }
      else if (reach && reach[i]) continue;        // we can walk to it — an ordinary fight
      /* …and is it covering OUR ground? Deliberately not "is it shooting at a
         building right now": the whole complaint is a gun that kills whatever
         we put in front of it, so the moment the last tower falls there is
         nothing standing for it to be aimed at and the chief would decide the
         problem had solved itself. What makes it a gun position is that its
         throw reaches the ground we live on — home ground, so a catapult
         parked beside some remote corner of the reach network is somebody
         else's problem. */
      const tcA = Bld.tcOf('A');
      if (!tcA) continue;
      const HOME = 10;
      let covers = false;
      const R0 = Math.ceil(rng);
      for (let dy = -R0; dy <= R0 && !covers; dy++) for (let dx = -R0; dx <= R0; dx++) {
        if (Math.hypot(dx, dy) > rng) continue;
        const x = (u.x | 0) + dx, y = (u.y | 0) + dy;
        if (!MapGen.onBoard(x, y)) continue;
        if (Math.hypot(x - Bld.cx(tcA), y - Bld.cy(tcA)) > HOME) continue;
        if (reach && !reach[MapGen.idx(x, y)]) continue;
        covers = true; break;
      }
      if (covers) out.push(u);
    }
    return out;
  },
  noteGuns() {
    const ai = S.ai; if (!ai) return null;
    const guns = this.seenGuns();
    if (guns.length) {
      const g = guns[0];
      ai.gunned = { day: S.day, x: Math.round(g.x), y: Math.round(g.y), n: guns.length };
    } else if (ai.gunned && S.day - ai.gunned.day > this.GUN_MEMORY) {
      ai.gunned = null;                            // the guns are gone — back to the plan
    }
    return ai.gunned;
  },
  underBombardment() {
    const g = S.ai && S.ai.gunned;
    return !!(g && S.day - g.day <= this.GUN_MEMORY) && g;
  },
  /* Put whatever we have that can REACH them onto them. Engines are the point
     of the exercise, but a BOMBARD is a gun too, and it can sail to a bank no
     foot of ours can walk to. Each is sent to the FARTHEST tile from which it
     can still hit — standing at the edge of its own range is what keeps it out
     of the reply. */
  answerTheGuns() {
    const g = this.underBombardment();
    if (!g) return false;
    let sent = 0;
    for (const u of S.units) {
      if (u.owner !== 'A') continue;
      const naval = Units.isNaval(u);
      if (!Units.isSiege(u) && u.kind !== 'ballista' && !(naval && CFG.UNITS[u.kind].atk > 0)) continue;
      if (u.task && u.task.type === 'raid') continue;          // already committed to an assault
      const rng = CFG.UNITS[u.kind].rng || 0;
      if (!rng) continue;
      const d = Math.hypot(u.x - g.x, u.y - g.y);
      if (d <= rng && Combat.ridgeClear(u.x, u.y, g.x + 0.5, g.y + 0.5)) { u.task = null; continue; }               // in range already — it fires by itself
      // the farthest firing step we can actually stand on
      let best = null, bd = -1;
      const R0 = Math.ceil(rng);
      for (let dy = -R0; dy <= R0; dy++) for (let dx = -R0; dx <= R0; dx++) {
        const x = g.x + dx, y = g.y + dy;
        if (!MapGen.onBoard(x, y)) continue;
        const dd = Math.hypot(dx, dy);
        if (dd > rng - 0.4) continue;
        if (dd > bd && !Combat.ridgeClear(x + 0.5, y + 0.5, g.x + 0.5, g.y + 0.5)) continue;   // no stone goes over a mountain
        if (!Path.passable(x, y, 'A', naval ? 'water' : Units.domain(u))) continue;
        if (!naval && Bld.at(x, y)) continue;
        if (dd > bd) { bd = dd; best = { x, y }; }
      }
      if (!best) continue;
      u.task = { type: 'move', x: best.x, y: best.y };
      u.anchor = { x: best.x + 0.5, y: best.y + 0.5 };
      Units.setPath(u, best.x, best.y);
      this.detail(u, 'battery', 3);        // held at its firing step while the guns are answered
      sent++;
    }
    return sent > 0;
  },

  /* ---- AND WE DO NOT REBUILD INTO OUR OWN ASHES (same test) ----
     The general backstop, and the one that covers whatever the gallery rule
     cannot measure (a trebuchet outranging it, a bombard's deck, a lane the
     reach flood happens to include). Every rival building DESTROYED stamps
     the ground; two losses on the same spot and the chief stops offering it a
     third. The stamps age out (`LOST_DAYS`), so ground the front has moved
     away from is fair to build on again. Rides in the save on `ai.lostAt`. */
  LOST_N: 2,
  LOST_DAYS: 70,
  noteLoss(x, y) {
    const ai = S.ai; if (!ai) return;
    if (!ai.lostAt) ai.lostAt = {};
    const k = x + ',' + y, e = ai.lostAt[k];
    if (e && S.day - e.day > this.LOST_DAYS) { e.n = 0; }
    ai.lostAt[k] = { n: ((e && e.n) || 0) + 1, day: S.day };
  },
  burnedGround(x, y) {
    const ai = S.ai, lost = ai && ai.lostAt;
    if (!lost) return false;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const e = lost[(x + dx) + ',' + (y + dy)];
      if (e && S.day - e.day <= this.LOST_DAYS) n += e.n;
    }
    return n >= this.LOST_N;
  },

  /* ---- AND THE GROUND REMEMBERS ITS DEAD (tests/raider-camps.mjs) ----
     The burnedGround rule for PEOPLE, and the backstop for every kill zone
     the chief's other reads cannot measure. A real day-136 collapse: the
     rival's gold mine stood 6.3 tiles from a barbarian camp — inside the
     tenders' chase reach, but past a villager's 3-tile sight, so the camp
     never entered ai.seen and campGround (below) never fired. plotMine kept
     offering the chief's own under-crewed mine, maybeMine sent the nearest
     free hand every day, and the tenders killed one villager every ~4 days
     for months — a 50-food re-hire each time, which is exactly why the town
     starved at 0 food while its gold piled up dead. Every rival LAND unit
     lost stamps its tile (Units.damage's death branch); DEAD_N deaths in a
     3x3 inside DEAD_DAYS and the chief stops sending hands to that ground —
     stations, seam claims, field work and prospecting alike. Fog-honest BY
     CONSTRUCTION: the corpse is the tribe's own experience, no hidden state
     is read, and the memory ages out so ground the danger has left is fair
     again. Rides in the save on `ai.deadAt`. */
  DEAD_N: 2,
  DEAD_DAYS: 50,
  noteDeath(x, y, u) {
    const ai = S.ai; if (!ai) return;
    if (!ai.deadAt) ai.deadAt = {};
    const k = (x | 0) + ',' + (y | 0), e = ai.deadAt[k];
    if (e && S.day - e.day > this.DEAD_DAYS) { e.n = 0; e.wd = null; }
    const ne = { n: ((e && e.n) || 0) + 1, day: S.day };
    // the WORKERS' days: which days a villager fell here (the last few) — a
    // raid kills several in an afternoon, a killing ground kills day after day
    let wd = (e && e.wd) || null;
    if (u && Units.isVillager(u)) { wd = (wd || []).filter(d => d !== S.day); wd.push(S.day); wd = wd.slice(-4); }
    if (wd && wd.length) ne.wd = wd;
    ai.deadAt[k] = ne;
    /* …AND THE WORKS IT WAS SENT TO. A hand set upon at a site runs for the
       hall and falls on the way: eleven builders in a row died five tiles
       from the tower site that killed them, so neither the site nor the road
       to it ever read as deadly. The order is the tribe's own knowledge —
       where it SENT the hand — so the ground of the job is marked too. */
    if (u && Units.isVillager(u) && u.task && !this._jobMark) {
      const t = u.task, jb = (t.type === 'build' || t.type === 'work') && t.id ? Bld.get(t.id) : null;
      const jx = jb ? jb.x : (t.x != null ? t.x : null), jy = jb ? jb.y : (t.y != null ? t.y : null);
      if (jx != null && jy != null && (t.type === 'build' || t.type === 'gather' || t.type === 'claim' || t.type === 'work') &&
          Math.max(Math.abs(jx - (x | 0)), Math.abs(jy - (y | 0))) > this.DEAD_R) {
        this._jobMark = true;
        try { this.noteDeath(jx, jy, { kind: u.kind }); } finally { this._jobMark = false; }
      }
    }
  },
  deadGround(x, y, r) {
    const ai = S.ai, dead = ai && ai.deadAt;
    if (!dead) return false;
    r = r || 1;
    let n = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const e = dead[(x + dx) + ',' + (y + dy)];
      if (e && S.day - e.day <= this.DEAD_DAYS) n += e.n;
    }
    return n >= this.DEAD_N;
  },
  /* A WORKS ITS BUILDERS DIE AT IS NOT A WORKS (tests/rival-geo.mjs). The
     ledger above kept hands off deadly ground for stations, seams and field
     work — and the BUILD CREW never asked it. A site laid inside a war
     band's reach (a camp eleven tiles from the hall on a small island, past
     anyone's sight) took the three founding villagers on day two, and then
     every hand the chief hired for 300 days walked out to the same
     foundations and died there: a tribe with a hall, a full purse, and
     nobody alive. A site whose ground has eaten two of our people — within
     DEAD_R of any tile of it, because a builder stands BESIDE the works and
     falls a step or two off — gets no more builders; an unstarted one is
     called off and paid back. A hall is never called off. */
  DEAD_R: 2,
  DEAD_WORK_DAYS: 30, DEAD_WORK_LONG: 90,
  /* villagers fell within `r` of this tile on TWO DIFFERENT DAYS of the last
     month. Days, not bodies: a war band that storms the town kills three
     hands in one afternoon beside the granary and that ground is not
     cursed — builders dying at the same foundations day after day is. */
  deadWork(x, y, r) {
    const dead = S.ai && S.ai.deadAt; if (!dead) return false;
    r = r == null ? this.DEAD_R : r;
    // two different days inside a month — or three inside a season: ground
    // that has killed again and again is remembered longer, or a chief sent
    // a fresh hand down the same road the day the month ran out
    let d0 = -1, long = null;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const e = dead[(x + dx) + ',' + (y + dy)];
      if (!e || !e.wd) continue;
      for (const d of e.wd) {
        const age = S.day - d;
        if (age <= this.DEAD_WORK_DAYS) { if (d0 < 0) d0 = d; else if (d !== d0) return true; }
        if (age <= this.DEAD_WORK_LONG) { (long || (long = new Set())).add(d); if (long.size >= 3) return true; }
      }
    }
    return false;
  },
  /* A ROAD THAT KILLS (tests/rival-geo.mjs). The ledger is about where a hand
     FELL, and a builder falls on the way: one island chief sent eleven
     villagers in a row to a tower site four tiles from where each of them
     died, on the road past a war band's camp it had never laid eyes on.
     Does this walk cross ground that keeps killing workers? */
  deadRoad(route) {
    if (!route || !S.ai || !S.ai.deadAt) return false;
    for (let i = 0; i < route.length; i++) if (this.deadWork(route[i].x, route[i].y, 1)) return true;
    return false;
  },
  deadSite(b) {
    const sz = Bld.size(b);
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++)
      if (this.deadWork(b.x + dx, b.y + dy) || this.campGround(b.x + dx, b.y + dy)) return true;
    return false;
  },
  // how many of our people the ledger has lost in the last `days`, and where (the freshest cluster)
  deadLately(days) {
    const dead = S.ai && S.ai.deadAt; let n = 0, at = null, last = -1;
    if (dead) for (const k in dead) {
      const e = dead[k];
      if (S.day - e.day > days) continue;
      n += e.n;
      if (e.day > last) { last = e.day; const c = k.split(','); at = { x: +c[0], y: +c[1] }; }
    }
    return { n, at };
  },

  /* NOBODY WORKS IN A WAR BAND'S YARD (tests/raider-camps.mjs). A barbarian
     camp's tenders hold the ground around their fire, so a station — or a gold
     seam claim — laid inside it is a hand sent to die, and the chief sends
     another the moment it does: a conveyor that cost one rival town a villager
     every four days for the back half of a 200-day run. Fog-honest, like every
     other read the chief makes: only camps it has actually laid eyes on, and
     only ones still standing (burn the camp and the ground is ordinary again).
     A camp that kills from just past its victims' sight is the hole in this
     read — that is what `deadGround` above exists to close. */
  campGround(x, y) {
    const seen = S.ai && S.ai.seen;
    const cR = (CFG.RAIDER_CAMPS || {}).chaseR || 7;
    for (const b of S.buildings) {
      if (b.owner !== 'R' || b.key !== 'raidercamp') continue;
      if (seen && !seen[MapGen.idx(b.x, b.y)]) continue;
      if (Math.hypot(x - b.x, y - b.y) <= cR + 1) return true;
    }
    return false;
  },

  /* THE GROUND REMEMBERS WHOSE HANDS MADE IT (tests/worked-ground.mjs, from a
     real day-25 CALM save: a rival lumber camp finished 4.5 tiles from the
     player's hall). Worked-out ground is the only ground a station may stand
     on, and early in a run the only spent tiles on the whole map are the
     PLAYER'S — so the chief's 26-tile station scan found them, and the
     foreignHome clamp never fired because it is gated on a KNOWN hall and a
     peaceful chief that never scouts has knownTC null. Its villager then
     marched through the town square it "couldn't see" to build there.

     So every depleted tile is stamped with its maker (S.map.workedBy, written
     where the gather task spends the tile, cleared when the ground regrows,
     backfilled on old saves by the nearer hall) and the chief may only raise
     stations on ground ITS OWN tribe worked out. Foreign-made ground is
     claimable only as a CONQUEST: the maker no longer stands anywhere near it
     (their buildings within HOME_GROUND_R are gone — a truth-read, but one
     that only ever REFUSES more, which hidden state may safely do) AND the
     chief's own eyes have actually seen the ground (ai.seen). A blind chief
     never squats; a victorious one may settle the ground it emptied. */
  groundIsAnothers(x, y) {
    const wb = S.map.workedBy;
    const who = wb && wb[MapGen.idx(x, y)];
    if (!who || who === 'A') return false;
    for (const b of S.buildings)
      if (b.owner === who && Math.hypot(x - Bld.cx(b), y - Bld.cy(b)) <= Bld.HOME_GROUND_R)
        return true;   // the maker still holds their ground
    const seen = S.ai && S.ai.seen;
    return !(seen && seen[MapGen.idx(x, y)]);   // driven off — but only SEEN ground is claimable
  },

  /* find a plot with some character instead of spiral-filling a square:
     terrain-hunters sit beside their bonus terrain, towers push toward the
     player, everything else scatters at a random angle from the hall */
  plot(key) {
    let tc = Bld.tcOf('A');
    if (!tc) return null;
    const isFortKey = (key === 'wall' || key === 'gate');
    // RULE 1 — nothing but the ring itself may be sited on the ring. The centre is
    // resolved ONCE: this predicate runs on every candidate tile of the scan.
    const line = isFortKey ? null : this.wallCenter(tc);   // reserved around the HALL, not a forward camp
    const R = this.WALL_R;
    const offLine = (x, y) => !line || Math.max(Math.abs(x - line.cx), Math.abs(y - line.cy)) !== R;
    // FORWARD STAGING: while pushing, raise military halls around a standing War Camp
    // (the mini-TC of the front) instead of back home, so the assault trains, spawns
    // and mends at the front line rather than a long march away.
    if ((key === 'barracks' || key === 'stable' || key === 'range' || key === 'siege') &&
        (S.ai.posture === 'PUSH' || S.ai.posture === 'PRESSURE')) {
      const camp = Bld.list('A').find(b => b.key === 'warcamp' && Bld.done(b));
      if (camp) tc = camp;
    }
    const P = this.persona();
    /* A STATION HUNTS ITS OWN GROUND (tests/worked-ground.mjs). Worked-out
       tiles are wherever the resource happened to be, which is often outside
       the town's tidy ring — so the scan for a station reaches further than
       the scan for a hut. `canPlace` places it freely once it stands on the
       right ground (and marks it an outpost, so it anchors nothing). */
    const stationKey = Bld.needsWorkedGround(key);
    // …as far as its own work parties walk: a town whose near woods are bare
    // fells a stand out at the edge of its range, and the camp has to be
    // allowed to stand on THAT ground or the wood never comes home at all.
    /* …and a bigger building needs a bigger yard: the primary works are 2×2
       now, so the ring they may settle in grows with the footprint, or a
       walled town simply runs out of places a barracks fits and spills every
       hall outside its own ring (tests/footprint.mjs). */
    const rMax = stationKey ? Math.round(this.WORK_R * 2.4)
      : (P.walls ? 5 : 7) + (Bld.size(key) - 1);
    const isWall = isFortKey;
    /* A SITE THE TOWN CANNOT REACH IS NOT A SITE. Every rival building rises
       under a villager's hammer, so a plot the villagers can't walk to is a
       ghost: construction=full forever, and `have.<key>` reads as owned so the
       building is never attempted anywhere else. A real 400-day game had its
       Sappers' Camp plotted in a sealed pocket between the bay and its own
       west wall — no hand could ever touch it, so the whole sapper corps
       (bridges, breaches) stayed disabled for the rest of the game. Candidates
       must sit in the villagers' own reach network (or right beside it — the
       builder stands adjacent). Walls/gates are exempt: they sit ON the seam
       and are raised from the inside face by design. */
    const reachMask = isFortKey ? null : this.aiLandReach();
    const canWork = (x, y) => {
      if (!reachMask) return true;
      if (reachMask[MapGen.idx(x, y)]) return true;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ox, ny = y + oy;
        if (MapGen.inB(nx, ny) && reachMask[MapGen.idx(nx, ny)]) return true;
      }
      return false;
    };
    /* A HUT IS A BLOCKER NOW (tests/buildings-block.mjs). Since every
       building but the worker plots is solid, an ordinary hut dropped into
       the one gap of a choke corks the town exactly as a wall section can —
       so plot candidates take the same seal clamps the wall line does.
       Guarded by a cheap PINCH prefilter: a tile with three or more open
       orthogonal neighbours can always be walked around, so only genuinely
       tight ground pays for the flood fills. */
    const sealsTown = (x, y) => {
      if (isFortKey) return false;                 // walls have their own clamps, on the seam
      let shut = 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        if (!Path.passable(x + ox, y + oy, 'A')) shut++;
      if (shut < 2) return false;
      return this.wallWouldSeal(tc, x, y) || !!this.corkedGround(tc, { x, y });
    };
    /* ONE TILE OF THE CLAMP IS NOT THE CLAMP (tests/footprint.mjs). Every rule
       below used to be asked of the anchor tile alone, which was exactly right
       while every building but the hall was 1×1. Now the primary works are
       2×2, and asking only the anchor lets three quarters of a barracks sit on
       the reserved wall ring, in a war band's yard, or on twice-burned ground.
       So each clamp is asked of the WHOLE footprint. */
    const FSZ = Bld.size(key);
    const everyTile = (x, y, fn) => {
      for (let dy = 0; dy < FSZ; dy++) for (let dx = 0; dx < FSZ; dx++)
        if (!fn(x + dx, y + dy)) return false;
      return true;
    };
    /* THE SEAL CLAMP IS VALIDATED ON THE PICK, NOT ON THE SCAN. sealsTown
       runs up to four flood fills per tile; asked inside freeTile it ran for
       every candidate that passed the pinch prefilter — on tight coastal
       ground that was HUNDREDS of floods per plot() call, several calls per
       day, and it is the measured 900ms day-tick stutter of a real save.
       The scans below collect candidates cheaply and the seal floods run
       only on the handful actually about to be returned. */
    /* …AND OF THE FOOTPRINT AS ONE BLOCK (tests/rival-geo.mjs). Asked tile by
       tile, a 2x2 hall set across a two-wide lane passed: block any ONE of
       its tiles and the other still lets the town through. The stable went
       up, the lane was shut, and the cure (cutTheCork) — which looked for
       the plug round each building's anchor tile alone — could not find
       it, so it peeled the nearest wall instead, every day, for the rest
       of the game. One question for the whole plot, behind the same cheap
       pinch test: something solid on at least two sides of it. */
    const sealsFoot = (x, y) => {
      if (isFortKey) return false;
      let shut = 0;
      for (let k = 0; k < FSZ; k++) {
        if (!Path.passable(x + k, y - 1, 'A')) shut++;
        if (!Path.passable(x + k, y + FSZ, 'A')) shut++;
        if (!Path.passable(x - 1, y + k, 'A')) shut++;
        if (!Path.passable(x + FSZ, y + k, 'A')) shut++;
      }
      if (shut < 2) return false;
      return this.wallWouldSeal(tc, x, y, FSZ) || !!this.corkedGround(tc, { x, y, sz: FSZ });
    };
    const sealFree = (x, y) => FSZ > 1 ? !sealsFoot(x, y) : !sealsTown(x, y);
    const freeTile = (x, y) => Bld.tileFree(x, y) && Math.hypot(x - tc.x, y - tc.y) >= 2 &&
      offLine(x, y) && !(!isFortKey && this.campGround(x, y)) &&
      // …and never onto ground that has already eaten two of our works. The
      // GALLERY is only a scoring penalty for an ordinary building (see
      // layout) — a town backed against an unreachable bank still has to be
      // built somewhere — but twice-burned ground is a hard refusal.
      !(!isFortKey && this.burnedGround(x, y)) &&
      // …nor ground that has eaten two of our PEOPLE (the day-136 conveyor)
      !(!isFortKey && this.deadGround(x, y)) &&
      // …and never inside somebody else's town, whatever was worked out of it
      !(!isFortKey && Bld.foreignHome('A', x, y));
    const free = (x, y) => everyTile(x, y, freeTile) &&
      // …a station only ever on the ground its own resource was taken from.
      // Anchor-only ON PURPOSE: every station is 1×1, and its `onWorked`
      // terrain is a statement about the tile it stands on, not a 2×2 area.
      Bld.stationGround(key, x, y).ok &&
      // …and only ever on ground ITS OWN hands made (tests/worked-ground.mjs):
      // the maker's mark on spent ground outranks every other clamp here,
      // because foreignHome is gated on a KNOWN hall and a blind chief at
      // peace has never seen one — which is exactly how a real day-25 calm
      // game got a rival lumber camp 4.5 tiles from the player's door
      !this.groundIsAnothers(x, y) &&
      // …and REACHABLE is a `some`, not an `every`: a builder has to be able to
      // stand beside the works, not beside all four corners of them.
      (() => { for (let dy = 0; dy < FSZ; dy++) for (let dx = 0; dx < FSZ; dx++)
                 if (canWork(x + dx, y + dy)) return true;
               return false; })();
    // how many of the 8 neighbours are already built on (crowding) — real buildings
    // want ELBOW ROOM so the town reads as a settlement, not a packed maze
    /* CROWDING IS MEASURED ROUND THE WHOLE FOOTPRINT. Counting the anchor
       tile's eight neighbours reads a 2×2 as if it were a 1×1 sitting in its
       top-left corner — half the building's real frontage never gets looked
       at, and the town packs tight on the side the scan cannot see. */
    const crowd = (x, y) => {
      const sz = Bld.size(key), seen = new Set();
      let n = 0;
      for (let dy = -1; dy <= sz; dy++) for (let dx = -1; dx <= sz; dx++) {
        if (dx >= 0 && dx < sz && dy >= 0 && dy < sz) continue;   // inside our own plot
        const b = Bld.at(x + dx, y + dy);
        if (b && !seen.has(b.id)) { seen.add(b.id); n++; }         // count each neighbour ONCE
      }
      return n;
    };
    const wetAdj = (x, y) => { for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ox, ny = y + oy; if (MapGen.inB(nx, ny)) { const t = S.map.terrain[MapGen.idx(nx, ny)]; if (t === T.WATER || t === T.MOAT) return true; } } return false; };
    // spacing/dryness score for a normal building (walls exempt — they belong on the seam)
    const layout = (x, y, dx, dy) => {
      let s = G.rand() * 0.8;
      if (isWall) return s;
      s -= crowd(x, y) * 1.4;                                          // keep a little air around each hut
      if (wetAdj(x, y)) s -= 3;                                        // stay off the waterline (no huts in the future moat)
      if (this.inGallery(x, y)) s -= 14;                               // shelled from ground we can't reach — settle inland

      s -= Math.abs(Math.hypot(dx, dy) - Math.min(rMax - 0.6, 4)) * 0.35;   // settle on a loose ring, not on top of the hall
      return s;
    };
    // walk a scored candidate list best-first and return the first whose
    // footprint passes the seal floods — capped, so a day where the twelve
    // best spots would all cork the town simply plots nothing (returning
    // null spends nothing; tomorrow the ground has changed)
    const pickSealFree = (cands) => {
      cands.sort((a, b2) => b2.s - a.s);
      for (let i = 0; i < cands.length && i < 12; i++)
        if (sealFree(cands[i].x, cands[i].y)) return { x: cands[i].x, y: cands[i].y };
      return null;
    };
    const d = CFG.BUILDINGS[key];
    if (d && d.near) {
      // hunt the bonus terrain, but still with spacing + off the waterline
      const cands = [];
      for (let dy = -rMax; dy <= rMax; dy++) for (let dx = -rMax; dx <= rMax; dx++) {
        const x = tc.x + dx, y = tc.y + dy;
        if (Math.hypot(dx, dy) > rMax) continue;      // a RADIUS, not a square (see inRange)
        if (!MapGen.inB(x, y) || !free(x, y)) continue;
        let bonus = 0; const r = d.near.radius;
        for (let oy = -r; oy <= r && !bonus; oy++) for (let ox = -r; ox <= r; ox++)
          if (MapGen.inB(x + ox, y + oy) && S.map.terrain[MapGen.idx(x + ox, y + oy)] === d.near.terrain) { bonus = 1; break; }
        cands.push({ x, y, s: bonus * 10 + layout(x, y, dx, dy) });
      }
      const best = pickSealFree(cands);
      if (best) return best;
    }
    if (key === 'tower') { const s = this.towerSpot(tc); if (s && canWork(s.x, s.y)) return s; }
    // score every free tile in the ring for elbow room + dry ground, so the town
    // grows as a spaced-out settlement instead of packing huts wall-to-wall (which
    // is what left a crowded maze the AI then dug moats straight through)
    {
      const cands = [];
      for (let dy = -rMax; dy <= rMax; dy++) for (let dx = -rMax; dx <= rMax; dx++) {
        const x = tc.x + dx, y = tc.y + dy;
        if (Math.hypot(dx, dy) > rMax) continue;      // a RADIUS, not a square (see inRange)
        if (!MapGen.inB(x, y) || !free(x, y)) continue;
        cands.push({ x, y, s: layout(x, y, dx, dy) });
      }
      const best = pickSealFree(cands);
      if (best) return best;
    }
    // crowded town (a full wall ring, a tight peninsula): spill outward rather than
    // stall — but NEVER onto the reserved line. A hut outside the ring is a hut the
    // rival may lose; a hut IN the ring is the ring lost.
    /* The last-ditch spill drops the layout clamps, but it may NEVER drop the
       station-ground one (tests/worked-ground.mjs): a lumber camp offered on
       open grass is a site `canPlace` will refuse anyway, so the chief spends
       its whole build turn on a plot that cannot be laid — and does it again
       tomorrow. No worked ground, no station today; plot returning null spends
       nothing, and `workTheLand` is what makes the ground for tomorrow. */
    /* …and a STATION NEVER SPILLS. Widening the ring is the right answer for a
       hut (the town is crowded, put it one street further out); it is the wrong
       answer for a lumber camp, where "look further for worked ground" is
       exactly the behaviour that walked a villager across the whole board. The
       camp's ring is already as wide as the work parties' own, and past it
       there is nothing to find that should be found. */
    // the spill keeps the seal clamp inline: it only runs when the scored ring
    // found nothing at all, and findNear stops at the first passing tile — the
    // cheap `free` gate runs first, so the floods only price real candidates
    const freeSealed = (x, y) => free(x, y) && sealFree(x, y);
    if (stationKey) return MapGen.findNear(tc.x, tc.y, rMax, freeSealed);
    return MapGen.findNear(tc.x, tc.y, rMax, freeSealed) ||
           MapGen.findNear(tc.x, tc.y, rMax + 4, freeSealed) ||
           MapGen.findNear(tc.x, tc.y, rMax + 8, (x, y) => Bld.tileFree(x, y) && offLine(x, y) &&
             Bld.stationGround(key, x, y).ok);
  },

  /* COVERAGE-AWARE tower placement. The old heuristic dropped every tower on the
     single widest seam — redundant, clustered coverage with whole flanks left
     open. Instead: score candidate tiles by the MARGINAL new coverage they add
     over the towers already standing. A tile that guards an otherwise-uncovered
     approach seam scores high; one whose range merely duplicates an existing
     tower is penalised (and pure duplicates are rejected). Towers spread to
     cover the town's whole frontage instead of piling up. */
  towerSpot(tc) {
    // a tower is NOT a wall segment either — it doesn't block a single step — so
    // the reserved line is off-limits to it too. It guards the line from behind.
    const line = this.wallCenter(), R = this.WALL_R;
    /* …and NEVER into a shooting gallery, nor onto ground that has already
       eaten two of our works. A tower is the most expensive thing the chief
       raises outside its hall, and one sited where an enemy can shell it from
       ground we cannot walk to is a gift, rebuilt for as long as the player
       cares to keep firing. If nothing survives the clamp the chief simply
       raises no tower today and tries again tomorrow — plot returning null
       spends nothing. */
    /* A SITE THE TOWN CANNOT REACH IS NOT A SITE — the same rule `plot` has
       (it re-checks this function's answer with `canWork` and falls through),
       stated here too so towerSpot is correct on its own. Without it, tighten
       the clamps below and the scan happily offers a shoreline across the
       water: ground no villager of ours could ever stand on to raise it. */
    const reachMask = this.aiLandReach();
    const standable = (x, y) => {
      if (!reachMask) return true;
      if (reachMask[MapGen.idx(x, y)]) return true;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        if (MapGen.inB(x + ox, y + oy) && reachMask[MapGen.idx(x + ox, y + oy)]) return true;
      return false;
    };
    const free = (x, y) => Bld.tileFree(x, y) && Math.hypot(x - tc.x, y - tc.y) >= 2 &&
      (!line || Math.max(Math.abs(x - line.cx), Math.abs(y - line.cy)) !== R) &&
      standable(x, y) && !this.inGallery(x, y) && !this.burnedGround(x, y) &&
      // …nor where its builders have already died, or in a war band's yard:
      // a tower is raised by a villager standing in the open for days
      !this.deadWork(x, y) && !this.campGround(x, y);
    const cov = (CFG.BUILDINGS.tower.levels[0].range || 4.5) + 0.6;   // effective guard radius
    const cx = Bld.cx(tc) | 0, cy = Bld.cy(tc) | 0;
    // the approach tiles worth guarding: the open perimeter seams attackers must
    // cross. If terrain seals the town, fall back to a coverage ring.
    let seam = [];
    for (const g of this.perimeterGaps(cx, cy, 5)) for (const t of g.tiles) seam.push(t);
    for (const g of this.perimeterGaps(cx, cy, 7)) for (const t of g.tiles) seam.push(t);
    if (!seam.length)
      for (let a = 0; a < 12; a++) { const ang = a / 12 * Math.PI * 2; seam.push([Math.round(tc.x + Math.cos(ang) * 5), Math.round(tc.y + Math.sin(ang) * 5)]); }
    const towers = Bld.list('A').filter(b => b.key === 'tower').map(b => ({ x: Bld.cx(b), y: Bld.cy(b) }));
    const covered = (sx, sy) => towers.some(t => Math.hypot(sx - t.x, sy - t.y) <= cov);
    // a tower that also covers a WORKING STATION earns its keep twice — and
    // one on the map's scarce resource (or a gold mine) is the town's
    // lifeline, guarded first (judiciously: a score nudge, never a mandate)
    const scarceK = { wood: 'lumber', stone: 'quarry', food: 'farm' }[S.scarce] || null;
    const stations = Bld.list('A').filter(b => Bld.def(b.key).needsWorker && Bld.done(b))
      .map(b => ({ x: Bld.cx(b), y: Bld.cy(b), lean: b.key === scarceK || b.key === 'mine' }));
    const ptc = this.knownPlayerTC();
    let best = null, bs = -1e9;
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
      const x = tc.x + dx, y = tc.y + dy;
      if (!MapGen.inB(x, y) || !free(x, y)) continue;
      let fresh = 0, dupe = 0;
      for (const [sx, sy] of seam) {
        if (Math.hypot(sx - x, sy - y) > cov) continue;
        if (covered(sx, sy)) dupe++; else fresh++;
      }
      if (towers.length && fresh === 0) continue;             // rejects a pure-duplicate tower
      let s = fresh * 3 - dupe * 1.4 - Math.hypot(dx, dy) * 0.12;
      for (const st of stations)
        if (Math.hypot(st.x - x, st.y - y) <= cov) s += st.lean ? 2.2 : 0.7;
      if (ptc && ((x - tc.x) * (ptc.x - tc.x) + (y - tc.y) * (ptc.y - tc.y)) > 0) s += 1.5;  // slight bias to the player-facing frontage
      const hf = S.ai.memory && S.ai.memory.hitFlank;                                         // reinforce the flank the player keeps hitting
      if (hf && ((x - tc.x) * hf.x + (y - tc.y) * hf.y) > 0) s += 2.2;
      s += G.rand() * 0.6;                                    // break ties differently game-to-game
      if (s > bs) { bs = s; best = { x, y }; }
    }
    return best;
  },

  power(owner) {
    let p = 0;
    for (const u of S.units)
      if (u.owner === owner && Units.isMilitary(u))
        p += (u.kind === 'elite' || u.kind === 'lancer' || u.kind === 'marksman' ||
              u.kind === 'catapult' || u.kind === 'ballista') ? 2 : 1;
    for (const b of S.buildings)
      if (b.owner === owner && b.key === 'tower' && Bld.done(b)) p += 1;
    return p;
  },

  /* CHOKEPOINTS — the open seams on a town's perimeter ring. Impassable terrain
     (wood/rock/orchard/water/mountain) already walls most of the ring; the gaps
     are where an attacker gets in. A passable ring tile nobody can STEP ONTO
     from beyond the ring — the stretch along a shore, the alcove under a
     wood — is not a gap either (ringExposed): the water is the wall there.
     Returns each contiguous run of open ring tiles as a seam {tiles, width,
     mid, dir}, sorted widest-first. This is the map's tactical geometry:
     you plug seams, not open ground. */
  perimeterGaps(cx, cy, R) {
    const ring = [];
    for (let dx = -R; dx <= R; dx++) ring.push([cx + dx, cy - R]);
    for (let dy = -R + 1; dy <= R; dy++) ring.push([cx + R, cy + dy]);
    for (let dx = R - 1; dx >= -R; dx--) ring.push([cx + dx, cy + R]);
    for (let dy = R - 1; dy >= -R + 1; dy--) ring.push([cx - R, cy + dy]);
    const n = ring.length;
    const open = ring.map(([x, y]) => MapGen.inB(x, y) && Path.passable(x, y, 'A') && Bld.blockAt(x, y) === 0 &&
      this.ringExposed(x, y, cx, cy, R));
    let start = open.findIndex(o => !o); if (start < 0) start = 0;   // anchor on a closed tile (cyclic)
    const runs = []; let cur = null;
    for (let k = 0; k < n; k++) {
      const idx = (start + k) % n;
      if (open[idx]) { (cur || (cur = { tiles: [] })).tiles.push(ring[idx]); }
      else if (cur) { runs.push(cur); cur = null; }
    }
    if (cur) runs.push(cur);
    return runs.map(r => {
      const mid = r.tiles[r.tiles.length >> 1];
      return { tiles: r.tiles, width: r.tiles.length, mid: { x: mid[0], y: mid[1] },
        dir: { x: Math.sign(mid[0] - cx), y: Math.sign(mid[1] - cy) } };
    }).sort((a, b) => b.width - a.width);
  },

  /* APPROACH LANES into the player's KNOWN town — the open seams an attacker
     can come through, ranked LEAST-DEFENDED first. Defense = remembered towers/
     walls covering that seam PLUS within-game memory of where past raids were
     beaten back (mem.laneDef). This is what lets the chief feint one lane and
     commit to the one the player left open. */
  /* SOFT DOORS — and the mistake cuts both ways. A player hut, farm or tower
     standing in their OWN wall line is worth a fraction of a wall's hp and
     stops not a single step (only wall/gate block movement). The chief keeps
     its own line clean of them (`mendWallLine`); here it looks for the player's.
     A remembered non-fort building with walls on two sides of it is a door. */
  foeSoftDoors() {
    const kb = S.ai.knownB || {}, forts = {}, out = [];
    for (const k in kb) { const b = kb[k]; if (b.key === 'wall' || b.key === 'gate') forts[b.x + ',' + b.y] = 1; }
    for (const k in kb) {
      const b = kb[k];
      if (b.key === 'wall' || b.key === 'gate' || b.key === 'tc') continue;
      // …and it is only a DOOR if you can actually walk through it. Every
      // building but the worker plots is solid now (Bld.solid), so a house
      // embedded in the line is stone to us, not a gap — planning a lane
      // through one would march the host into a wall
      // (tests/buildings-block.mjs).
      if (Bld.solid(b.key)) continue;
      let n = 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]])
        if (forts[(b.x + ox) + ',' + (b.y + oy)]) n++;
      if (n >= 2) out.push(b);
    }
    return out;
  },

  playerLanes() {
    const tc = this.knownPlayerTC(); if (!tc) return [];
    const cx = Math.round(tc.x + Bld.size('tc') / 2), cy = Math.round(tc.y + Bld.size('tc') / 2);
    const gaps = this.perimeterGaps(cx, cy, 6);
    const kb = S.ai.knownB || {}, ld = (S.ai.memory && S.ai.memory.laneDef) || {};
    const doors = this.foeSoftDoors();
    const facing = (b, dir) => {
      const bx = b.x + 0.5 - cx, by = b.y + 0.5 - cy, dist = Math.hypot(bx, by) || 1;
      return dist >= 2 && dist <= 11 && (bx * dir.x + by * dir.y) / dist > 0.45;
    };
    return gaps.map(g => {
      const key = g.dir.x + ',' + g.dir.y;
      let staticDef = 0;
      for (const k in kb) {
        const b = kb[k];
        if (b.key !== 'tower' && b.key !== 'wall' && b.key !== 'gate') continue;
        if (!facing(b, g.dir)) continue;
        staticDef += b.key === 'tower' ? 2 : 1;
      }
      // a door in this stretch is worth more than the sections either side of it
      let door = 0;
      for (const d of doors) if (facing(d, g.dir)) door++;
      return { mid: g.mid, dir: g.dir, width: g.width, key, door,
        def: Math.max(0, staticDef + (ld[key] || 0) * 2 - door * 2.5) };
    }).sort((a, b) => a.def - b.def);
  },

  /* Turtling done right: PLUG THE SEAMS, and actually invest in it. Terrain does
     most of the walling; the chief closes the open gaps on its perimeter. It
     seals the SHORTEST seams first (a narrow gap is cheap to close completely and
     removes a whole attack route), gates the widest seam so its own parties can
     still sortie, and reinforces the flank the player keeps attacking from
     (Layer-5 memory). Wall investment per call scales with threat and posture, so
     a threatened or turtling chief actually fortifies instead of dribbling. */
  /* how much RING this town can actually carry. A ring isn't free once it's up:
     every section has to be paid for again at each wall tier, and the upgrade is
     village-wide. A chief that palisades its whole horizon on a two-farm economy
     can never afford to turn any of it to stone — which is exactly how a real
     game ended with 35 sticks-and-grass sections, no quarry, and a wall tier
     that never moved. So the ring is capped by what the STONE economy can
     maintain: quarries buy you wall. */
  /* RULE 3 — WALK THE LINE. Classify every tile of the intended ring, so the
     chief can tell a wall from a hut standing where a wall should be, and a
     stretch terrain seals from a hole a razed section left behind:
       fort   — our own wall/gate: sealed, and it stops movement
       soft   — any OTHER friendly building: sealed to the eye, open to a boot
       edge   — impassable ground, someone else's building, or passable ground
                nobody can step onto from beyond the ring (ringExposed): sealed
                by nature
       open   — passable and empty: honest frontage, not yet walled
     A `soft` tile the wall has already reached (a fort beside it) is an open
     door and gets fixed first; an `open` tile with forts on BOTH sides is a
     breach in a finished stretch and gets re-closed before any new frontage. */
  wallAudit(tc) {
    tc = tc || Bld.tcOf('A');
    const out = { soft: [], breach: [], forts: 0, open: 0 };
    if (!tc) return out;
    const ring = this.wallRing(tc), n = ring.length, c = this.wallCenter(tc), R = this.WALL_R;
    const cls = ring.map(([x, y]) => {
      if (!MapGen.inB(x, y)) return 'edge';
      const b = Bld.at(x, y);
      if (b) return b.owner !== 'A' ? 'edge' : (this.isFort(b) ? 'fort' : 'soft');
      return Path.passable(x, y, 'A') && this.ringExposed(x, y, c.cx, c.cy, R) ? 'open' : 'edge';
    });
    for (let i = 0; i < n; i++) {
      if (cls[i] === 'fort') out.forts++;
      else if (cls[i] === 'open') out.open++;
      const prev = cls[(i - 1 + n) % n], next = cls[(i + 1) % n];
      if (cls[i] === 'soft') {
        const [x, y] = ring[i];
        // the wall has ARRIVED at this building if it stands beside a section
        out.soft.push({ x, y, b: Bld.at(x, y), reached: prev === 'fort' || next === 'fort' });
      } else if (cls[i] === 'open' && prev === 'fort' && next === 'fort') {
        out.breach.push({ x: ring[i][0], y: ring[i][1] });
      }
    }
    return out;
  },

  /* RULE 2a — the OUTWARD BULGE. The cheapest way past a friendly building on
     the line is to carry the wall one tile around the outside of it, which
     leaves the building safe INSIDE the perimeter. Those tiles are exactly the
     8-neighbours that lie beyond the ring: wall them and the only way to the
     building's tile is from the town side. Returns the tiles still to lay
     (already-walled ones are skipped, so a part-built bulge resumes), or
     `null` when the ground won't take one. */
  _detourTiles(x, y, tc) {
    const c = this.wallCenter(tc);
    if (!c) return null;
    const R = this.WALL_R, out = [];
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + ox, ny = y + oy;
      if (Math.max(Math.abs(nx - c.cx), Math.abs(ny - c.cy)) <= R) continue;   // on or inside the line
      if (!MapGen.inB(nx, ny)) continue;                                       // the map's own edge seals it
      const b = Bld.at(nx, ny);
      if (b) { if (this.isFort(b) && b.owner === 'A') continue; return null; }  // something else stands there
      if (!Path.passable(nx, ny, 'A')) continue;                               // terrain already seals it
      // …and so does ground nobody can step in from: a bulge tile whose
      // orthogonal neighbours beyond the bulge are all impassable is an
      // alcove against the water, not a gap — ringExposed's rule read one
      // ring further out, where the wrapped building and the tile's own
      // bulge-mates are the inside, not the outside
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([px, py]) => {
        const mx = nx + px, my = ny + py;
        if (Math.max(Math.abs(mx - x), Math.abs(my - y)) <= 1) return false;          // the building or a bulge-mate
        if (Math.max(Math.abs(mx - c.cx), Math.abs(my - c.cy)) <= R) return false;     // the ring or inside it
        return MapGen.inB(mx, my) && Path.passable(mx, my, 'A');
      })) continue;
      if (!Bld.canPlace('A', 'wall', nx, ny).ok) return null;                  // open ground we can't build on
      out.push([nx, ny]);
    }
    return out;
  },
  // lay the bulge. Returns the number of sections laid (0 = it was already
  // closed, nothing to do), or null when no bulge is possible here.
  wallDetour(flaw, tc) {
    const tiles = this._detourTiles(flaw.x, flaw.y, tc);
    if (!tiles) return null;
    if (!tiles.length) return 0;
    const unit = CFG.BUILDINGS.wall.levels[0].cost, need = {};
    for (const k in unit) need[k] = unit[k] * tiles.length;
    if (!this.affordFree(need)) return 0;      // save up and bulge in one piece
    let laid = 0;
    for (const [x, y] of tiles) if (Bld.place('A', 'wall', x, y)) laid++;
    return laid;
  },

  /* RULE 2b — MOVE THE WORKS, NOT THE WALL. When the ground won't take a bulge,
     the building comes down and goes back up inside the perimeter, and the tile
     it vacated is walled on the next pass. The works are re-raised at the level
     they held (it is a relocation, not a demolition — the chief loses the days
     of construction, not the investment). The hall, a forward camp and a dock
     are never moved: the first can't be, and the last two can't be re-sited. */
  wallRelocate(flaw, tc) {
    const b = flaw.b, ai = S.ai;
    if (!b || b.key === 'tc' || b.key === 'warcamp' || b.key === 'dock') return false;
    if ((ai.read || {}).underThreat) return false;      // not while it's being stormed
    const spot = this.plot(b.key);                      // plot() already refuses the line
    if (!spot || !Bld.canPlace('A', b.key, spot.x, spot.y).ok) return false;
    const lv = b.level || 1;
    Bld.removeToRuin(b);
    const nb = Bld.place('A', b.key, spot.x, spot.y, { free: true });
    if (nb && lv > 1) {
      const L = CFG.BUILDINGS[b.key].levels[lv - 1];
      nb.level = lv; nb.maxhp = L.hp; nb.hp = Math.max(30, Math.round(L.hp * 0.4));
      nb.construction = L.time;
    }
    return true;
  },

  /* ================= THE TOWN MUST HAVE A WAY OUT =====================
     A wall that seals the town seals the ARMY in. A real game ended with the
     chief behind a complete ring — walls west and south, a lake east, and its
     single gate opening straight onto that lake — with sixty-nine reachable
     tiles, its host stranded, and a lone sapper outside trying to dig a road
     back to a war it could no longer join. Terraform has always run through a
     reachability clamp for exactly this reason; the ring never did.

     `townOut` floods from the hall and answers: can anything walk from here to
     ground beyond the ring? Every wall the chief lays is tested against it
     first, and if the town is already shut, `openTheGate` cuts one. */
  townOut(tc, blockTile, openTile) {
    tc = tc || Bld.tcOf('A');
    /* THE PLAIN QUESTION IS CACHED: townOut(tc) with no counterfactual tiles
       is asked once per wallWouldSeal call and floods every time. Within one
       day tick the world only changes when the chief itself places something
       (which bumps Bld._blockGen), so (day, blockGen) keys it exactly. The
       counterfactual forms (blockTile/openTile) are never cached. */
    if (!blockTile && !openTile) {
      // force the block grid CURRENT before reading the generation — the grid
      // invalidates lazily (_block = null), and a stale gen here answers from
      // before the change (the same trap Bld.deckAt documents)
      if (!Bld._block) Bld.rebuildBlock();
      const gen = Bld._blockGen || 0;
      const c0 = this._townOutC;
      if (c0 && c0.day === S.day && c0.gen === gen && c0.tc === tc.id) return c0.val;
      const val = this._townOutFlood(tc, null, null);
      this._townOutC = { day: S.day, gen, tc: tc.id, val };
      return val;
    }
    return this._townOutFlood(tc, blockTile, openTile);
  },
  _townOutFlood(tc, blockTile, openTile) {
    const c = this.wallCenter(tc); if (!c) return true;
    const W = CFG.W, H = CFG.H, idx = MapGen.idx, R = this.WALL_R;
    const bx = blockTile ? blockTile.x : -1, by = blockTile ? blockTile.y : -1, bs = (blockTile && blockTile.sz) || 1;
    const ox = openTile ? openTile.x : -1, oy = openTile ? openTile.y : -1;
    const mask = new Uint8Array(W * H), q = [];
    // INTENT COUNTS: movement treats a section under construction as open
    // ground (rebuildBlock skips it), but seal-PLANNING must not — two gaps
    // each "still open" while the other's section is being raised would let
    // the last stone be laid and shut the town the day both finish. A wall
    // site (or a foreign gate site) is solid here the moment it is laid.
    const siteSolid = (x, y) => this._siteSolid(Bld.at(x, y));
    // `openTile` asks the counterfactual "…and if we cut THIS section out?"
    const pass = (x, y) => MapGen.inB(x, y) && !(x >= bx && x < bx + bs && y >= by && y < by + bs) &&
      ((x === ox && y === oy) || (Path.passable(x, y, 'A') && !siteSolid(x, y)));
    const seed = (x, y) => { if (pass(x, y)) { const i = idx(x, y); if (!mask[i]) { mask[i] = 1; q.push(i); } } };
    const s = Bld.size('tc');
    for (let dy = -1; dy <= s; dy++) for (let dx = -1; dx <= s; dx++) seed(tc.x + dx, tc.y + dy);
    let h = 0;
    while (h < q.length) {
      const cur = q[h++], cx = cur % W, cy = (cur / W) | 0;
      // the moment we stand clear of the ring the town is open — stop early
      if (Math.max(Math.abs(cx - c.cx), Math.abs(cy - c.cy)) > R) return true;
      seed(cx + 1, cy); seed(cx - 1, cy); seed(cx, cy + 1); seed(cx, cy - 1);
    }
    return false;
  },
  /* INTENT COUNTS, FOR EVERY SOLID WORK (tests/rival-geo.mjs). Planning used
     to count only a WALL site as the stone it will be. A house, a tower or a
     yard going up is walkable until the day it finishes, so two of them
     raised in a town's last two lanes each read the other as open ground and
     both were approved — measured: a karst town shut itself in six times in
     one game and tore a building down each time. Any site that will be
     solid is solid here from the day it is laid; a gate of our own never
     is. */
  _siteSolid(b) {
    return !!(b && b.construction > 0 && (b.key === 'gate' ? b.owner !== 'A' : Bld.solid(b.key)));
  },
  // would walling this tile shut the town in? (cheap: only asked about ring tiles)
  wallWouldSeal(tc, x, y, sz) { return this.townOut(tc) && !this.townOut(tc, { x, y, sz: sz || 1 }); },

  /* THE ARMY MUST BE ABLE TO MARCH (tests/wall-line.mjs, POCKET CORK).
     townOut() polices the RING — a Chebyshev-R escape from the hall. But a
     town backed into a terrain pocket bigger than its ring reads "open" the
     moment the flood clears R, even when a wall line plugging the pocket's
     one pass has sealed the whole army off the map. A real day-208 game: a
     straight 8-section line corked the only pass — no gate anywhere — then
     the build cycles added seven MORE sections and the raiders parked at
     their own wall forever. Ground truth instead: flood the army's ground
     as it is, flood it again pretending our own walls are open — if the
     walls are hiding >= 24 tiles of marchable ground, they are the cork. */
  // 4-dir flood for 'A' from (sx,sy); ignoreOwnForts pretends our wall/gate
  // tiles are open ground; blockIdx (MapGen.idx or -1) is an extra solid tile.
  // INTENT COUNTS in the strict flood: a wall SITE under construction is
  // passable to movement (Bld.rebuildBlock skips it) but solid here — or two
  // half-built sections of the same closing line would vouch for each other
  // and the cork check would approve the seal one stone at a time.
  _reachA(sx, sy, ignoreOwnForts, blockIdx) {
    const W = CFG.W, seen = new Uint8Array(W * CFG.H);
    // `blockIdx`: one tile index, or a Set of them (a 2x2 footprint)
    const blockSet = blockIdx && typeof blockIdx === 'object' ? blockIdx : null;
    if (blockSet) blockIdx = -1;
    let q;
    if (Array.isArray(sx)) {                     // several seeds (tile indices): one flood from all of them
      q = sx.filter(i => i >= 0 && i < seen.length && i !== blockIdx && !(blockSet && blockSet.has(i)) &&
        (ignoreOwnForts || !this._siteSolid(Bld.at(i % W, (i / W) | 0))));
      for (const i of q) seen[i] = 1;
      if (!q.length) return seen;
    } else {
      if (!MapGen.inB(sx, sy)) return seen;
      q = [MapGen.idx(sx, sy)]; seen[q[0]] = 1;
    }
    let head = 0;
    while (head < q.length) {
      const i = q[head++], x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!MapGen.inB(nx, ny)) continue;
        const ni = MapGen.idx(nx, ny);
        if (seen[ni] || ni === blockIdx || (blockSet && blockSet.has(ni))) continue;
        let ok = Path.passable(nx, ny, 'A');
        const bb = ok || ignoreOwnForts ? Bld.at(nx, ny) : null;
        if (ok && !ignoreOwnForts && this._siteSolid(bb)) ok = false;   // a site is the work it will be
        if (!ok && ignoreOwnForts) {
          // "…and if our own works weren't in the way?" Every SOLID own
          // building counts, not just stone: a hut plugs a choke exactly as
          // a wall section does now (Bld.solid — tests/buildings-block.mjs),
          // so a hut-corked town has to be visible here or it is never cured.
          ok = !!(bb && bb.owner === 'A' && Bld.solid(bb.key)) &&
            !Path.blocksLand(S.map.terrain[ni]);
        }
        if (!ok) continue;
        seen[ni] = 1; q.push(ni);
      }
    }
    return seen;
  },
  _townSeed(tc) {
    const s = Bld.size('tc');
    for (let k = -1; k <= s; k++)
      for (const [x, y] of [[tc.x + k, tc.y - 1], [tc.x + k, tc.y + s], [tc.x - 1, tc.y + k], [tc.x + s, tc.y + k]])
        if (Path.passable(x, y, 'A')) return { x, y };
    return null;
  },
  // are our own walls (plus `cand`, if we laid it) corking the army into a
  // pocket? Returns {now, open, gained} when >= 24 tiles of marchable ground
  // (fort tiles themselves excluded) exist only on the far side of our stone.
  /* THE TOWN'S GROUND IS EVERYTHING ITS DOORSTEP REACHES — ALL of the
     doorstep (tests/rival-geo.mjs). The cork read used to flood from ONE
     tile: the first passable square of the hall's ring, in scan order. Where
     that ring is in two parts — a hut built against the hall, a tree grown
     back beside it, the hall itself standing across a forest lane — the one
     tile could be a pocket of a few squares, and then the whole of the
     chief's own country read as "ground corked behind our works". The cure
     (cutTheCork) tore down a building a day to free it: walls, then houses,
     and — it had no rule against it — the Town Center itself, at full
     health, through Bld.removeToRuin, which ends no game. Measured on the
     baseline: 8 of 112 runs finished with the rival's hall gone by its own
     hand and the run still open, an opponent that no longer exists and
     cannot be beaten. Every passable doorstep tile seeds the flood now, so
     ground beside the hall is never "the far side" of the hall. */
  _townSeeds(tc) {
    const s = Bld.size(tc), out = [];
    for (let dy = -1; dy <= s; dy++) for (let dx = -1; dx <= s; dx++) {
      if (dx >= 0 && dx < s && dy >= 0 && dy < s) continue;
      const x = tc.x + dx, y = tc.y + dy;
      if (MapGen.inB(x, y) && Path.passable(x, y, 'A')) out.push(MapGen.idx(x, y));
    }
    return out;
  },
  corkedGround(tc, cand) {
    const seeds = this._townSeeds(tc); if (!seeds.length) return null;
    const seed = { x: seeds[0], y: seeds.length };            // the cache's key for "which doorstep"
    const W = CFG.W;
    // `cand` may carry `sz`: the WHOLE footprint is the stone being asked about
    let blk = cand ? MapGen.idx(cand.x, cand.y) : -1;
    if (cand && cand.sz > 1) {
      blk = new Set();
      for (let dy = 0; dy < cand.sz; dy++) for (let dx = 0; dx < cand.sz; dx++)
        if (MapGen.inB(cand.x + dx, cand.y + dy)) blk.add(MapGen.idx(cand.x + dx, cand.y + dy));
    }
    const now = this._reachA(seeds, 0, false, blk);
    /* `open` and `fortAt` do not depend on the candidate, so per-candidate
       validation reuses them from a (day, blockGen) cache — the same key the
       townOut cache rides on, and for the same reason: inside one day tick
       only the chief's own placements change the answer, and those bump the
       generation. Halves the flood cost of every seal validation. */
    // same trap as the townOut cache: force the lazily-invalidated block grid
    // current, or a stale generation vouches for a stale flood
    if (!Bld._block) Bld.rebuildBlock();
    const gen = Bld._blockGen || 0;
    let cc = this._corkC;
    if (!cc || cc.day !== S.day || cc.gen !== gen || cc.sx !== seed.x || cc.sy !== seed.y) {
      const open = this._reachA(seeds, 0, true, -1);
      // ground our OWN works stand on is not "marchable ground gained" — every
      // solid building's whole footprint, not just wall/gate tiles
      const fortAt = new Uint8Array(W * CFG.H);
      for (const b of S.buildings) {
        if (b.owner !== 'A' || !Bld.solid(b.key)) continue;
        const sz = Bld.size(b);
        for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++)
          if (MapGen.inB(b.x + dx, b.y + dy)) fortAt[MapGen.idx(b.x + dx, b.y + dy)] = 1;
      }
      cc = this._corkC = { day: S.day, gen, sx: seed.x, sy: seed.y, open, fortAt };
    }
    const open = cc.open, fortAt = cc.fortAt;
    let gained = 0;
    for (let i = 0; i < open.length; i++) if (open[i] && !now[i] && !fortAt[i]) gained++;
    if (gained >= 24) return { now, open, fortAt, gained };
    /* …OR OUR OWN PEOPLE ARE IN IT, however small. Sites are walkable while
       they rise, so a line can finish with a woodcutter or a patrol on its
       far side — in a strip between the stone and the sea too small to
       count as "ground" (measured: 1,370 unit-days stood walled out of
       their own town in one island game, behind a wall with no gate on
       that stretch). A pocket holding even one of ours is a cork. */
    if (gained > 0 && !cand) {
      for (const u of S.units) {
        if (u.owner !== 'A' || Units.isNaval(u)) continue;
        const ui = MapGen.idx(u.x | 0, u.y | 0);
        if (open[ui] && !now[ui] && !fortAt[ui]) return { now, open, fortAt, gained, folk: true };
      }
    }
    return null;
  },
  // the cure: raze the own wall section between reached and corked ground that
  // opens the most for the cheapest stone. memory.sealed makes the next build
  // cycle gate the hole; the cork clamp refuses the re-corking stone anyway.
  cutTheCork(tc) {
    const pen = this.corkedGround(tc);
    if (!pen) return false;
    /* what may be torn down to reopen the ground: any own SOLID building
       except a gate (which never bars its owner). Stone is the cheap answer
       and stays strongly preferred, but when the cork is a hut the hut has
       to go — otherwise a town that boxed itself in with houses would sit
       there forever with its army idle (tests/buildings-block.mjs). */
    /* …BUT NEVER THE HALL, AND NOT A TOWN A DAY. The hall is the tribe: it
       cannot be re-sited, and razing it by hand ends the rival without
       ending the run. A monument is the same. And a hut may come down only
       when it is itself the plug (reached ground on one side, corked ground
       on the other) and only now and then — two in forty days — so a read
       that is wrong for any reason costs a building, never the village. The
       PEEL below is for a double line of stone and takes stone alone. */
    const mem = S.ai.memory || (S.ai.memory = {});
    const razedLately = (mem.corkRazed || []).filter(d => S.day - d <= 40).length;
    // a SITE across real ground is simply called off (it is paid back, and the
    // seal clamp refuses the same plot tomorrow); a pocket that only holds a
    // man or two keeps the two-in-forty limit, site or not
    const siteOk = pen.gained >= 24;
    const cutCand = (b) => b.owner === 'A' && b.key !== 'gate' && b.key !== 'tc' && b.key !== 'wonder' &&
      Bld.solid(b.key) && (b.key === 'wall' || (b.construction > 0 && siteOk) || razedLately < 2);
    let best = null, bs = -1e9;
    // every tile orthogonally beside a building's footprint (a 2x2 has eight)
    const around = (b) => {
      const sz = Bld.size(b), out = [];
      for (let k = 0; k < sz; k++) out.push([b.x + k, b.y - 1], [b.x + k, b.y + sz], [b.x - 1, b.y + k], [b.x + sz, b.y + k]);
      return out;
    };
    for (const b of S.buildings) {
      if (!cutCand(b)) continue;
      let inSide = 0, outSide = 0;
      for (const [x, y] of around(b)) {
        if (!MapGen.inB(x, y)) continue;
        const i = MapGen.idx(x, y);
        if (pen.now[i]) inSide++;
        else if (pen.open[i] && !pen.fortAt[i]) outSide++;
      }
      if (!inSide || !outSide) continue;                   // not the cork
      const s = outSide * 2 - (b.level || 1) + G.rand()
        - (b.key === 'wall' ? 0 : 6);                      // raze stone first; a hall is the last resort
      if (s > bs) { bs = s; best = b; }
    }
    /* A PEEL THAT FREES NOTHING STOPS. The peel is for a double line of
       stone, where each cut exposes the next layer; where the plug is
       something else it converged on nothing and took a section a day. If
       the last peel left the corked ground as large as it found it, the
       stone is not the plug: stand down for a month. */
    if (!best && mem.peel && S.day - mem.peel.day <= 3 && pen.gained >= mem.peel.gained - 4) {
      mem.peelStop = S.day + 30; mem.peel = null;
    }
    if (!best && (mem.peelStop || 0) > S.day) return false;
    let peeled = false;
    if (!best) {
      // a DOUBLE line: no single section touches both sides. Peel it — cut the
      // reachable section closest to the corked ground; tomorrow's pass finds
      // the next layer a direct cork and the cut converges.
      peeled = true;
      const corked = [];
      for (let i = 0; i < pen.open.length && corked.length < 200; i++)
        if (pen.open[i] && !pen.now[i] && !pen.fortAt[i]) corked.push([i % CFG.W, (i / CFG.W) | 0]);
      for (const b of S.buildings) {
        if (!cutCand(b) || b.key !== 'wall') continue;
        if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) =>
          MapGen.inB(b.x + ox, b.y + oy) && pen.now[MapGen.idx(b.x + ox, b.y + oy)])) continue;
        let dd = 1e9;
        for (const [cx2, cy2] of corked) dd = Math.min(dd, Math.hypot(b.x - cx2, b.y - cy2));
        const s = -dd - (b.level || 1) * 0.3 + G.rand() * 0.2 - (b.key === 'wall' ? 0 : 6);
        if (s > bs) { bs = s; best = b; }
      }
    }
    if (!best) return false;
    mem.peel = peeled ? { day: S.day, gained: pen.gained } : null;
    if (best.key !== 'wall' && !(best.construction > 0 && siteOk)) (mem.corkRazed || (mem.corkRazed = [])).push(S.day);
    this._doorIn(best);
    mem.sealed = S.day;
    G.foeNote('The rival tears a doorway through its own wall — its host can march again');
    return true;
  },

  /* SELF-HEAL — the town is already shut. Cut a gate on the ring tile with the
     best ground beyond it (never onto water, which is what made the old gate
     useless), preferring a plain wall section over anything else. Saves that
     load in this state dig themselves out on the next build cycle. */
  openTheGate(tc) {
    const c = this.wallCenter(tc); if (!c) return false;
    const R = this.WALL_R;
    let best = null, bs = -1e9;
    for (const [x, y] of this.wallRing(tc)) {
      const b = Bld.at(x, y);
      if (!b || b.owner !== 'A' || !this.isFort(b)) continue;      // only our own sections may be cut
      // how much walkable ground lies BEYOND this section?
      let out = 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ox, ny = y + oy;
        if (Math.max(Math.abs(nx - c.cx), Math.abs(ny - c.cy)) <= R) continue;
        if (MapGen.inB(nx, ny) && Path.passable(nx, ny, 'A') && !Bld.at(nx, ny)) out++;
      }
      if (!out) continue;                                          // a door onto a lake is not a door
      // …and it must actually free the town: a section with no walkable ground
      // on the INSIDE either is a door between two walls. Ask the flood.
      if (!this.townOut(tc, null, { x, y })) continue;
      const s = out * 4 - (b.key === 'gate' ? 6 : 0) + G.rand();   // don't tear out a working gate first
      if (s > bs) { bs = s; best = b; }
    }
    if (!best) return false;
    this._doorIn(best);
    if (S.ai.memory) S.ai.memory.sealed = S.day;
    return true;
  },
  /* A CUT SECTION BECOMES A GATE, THERE AND THEN (tests/rival-geo.mjs). The
     cure used to raze the section and leave a note ("memory.sealed") that
     the next wall pass would gate the hole — a note nothing ever read. The
     hole was a seam, the seam closer walled it, the town was shut again
     and the cure cut it again: stone bought and thrown away in a loop. A
     gate opens for its owner and bars everyone else, so the swap is the
     whole answer in one step — same tile, the line's own tier, no price
     (the stone is already there). Anything but a wall simply comes down. */
  _doorIn(b) {
    const x = b.x, y = b.y, wasWall = b.key === 'wall';
    if (!wasWall && b.construction > 0) {         // a site in the lane is called off, and paid back
      const paid = b.paid || (!('paid' in b) && CFG.BUILDINGS[b.key].levels[0].cost) || {};
      for (const k in paid) S.ai.res[k] = (S.ai.res[k] || 0) + paid[k];
      Bld.removeToRuin(b, true);
      return;
    }
    Bld.removeToRuin(b, wasWall);                 // a swapped section leaves no rubble
    if (wasWall) Bld.place('A', 'gate', x, y, { free: true, instant: true });
  },

  /* RULE 3 (act) — mend before you extend. Runs ahead of the ring cap and the
     re-facing gate, because those exist to stop the ring SPRAWLING, not to
     leave it broken: an attacker only has to find one soft tile. */
  mendWallLine(tc) {
    const ai = S.ai;
    const audit = this.wallAudit(tc);
    if (!audit.forts) return false;                     // no ring yet — nothing to keep whole
    const fix = ai.wallFix || (ai.wallFix = { detour: 0, relocate: 0, breach: 0 });
    for (const f of audit.soft) {
      if (!f.reached) continue;                         // the wall hasn't got here yet
      const laid = this.wallDetour(f, tc);
      if (laid === null) { if (this.wallRelocate(f, tc)) { fix.relocate++; return true; } continue; }
      if (laid > 0) { fix.detour++; return true; }
    }
    for (const h of audit.breach) {
      // a breach under an urgent threat is re-closed from the jar if it must
      // be (affordFort) — a hole in the ring is the one thing a siege exploits
      if (!this.affordFort(CFG.BUILDINGS.wall.levels[0].cost)) break;
      // …but a "breach" that is the town's LAST WAY OUT is a gate, not a hole
      if (this.wallWouldSeal(tc, h.x, h.y) || this.corkedGround(tc, h)) continue;
      if (Bld.canPlace('A', 'wall', h.x, h.y).ok && Bld.place('A', 'wall', h.x, h.y)) { fix.breach++; return true; }
    }
    return false;
  },

  /* THE WAY OUT IS CHECKED EVERY DAY (tests/rival-geo.mjs). The two cures —
     open a gate in a sealed ring, cut the cork of a plugged pocket — lived
     only at the top of maybeWalls, and maybeWalls runs when the WALL
     utility wins the build auction or a seam stands open. A town shut by
     its own huts has no seam and wants no wall: the cure for it was
     unreachable code, and the army stood in its pocket until something
     else happened to ask. One call a day, on floods the day's placement
     clamps already cache. */
  freeTheTown(tc) {
    // the ring's own stone first; what a gate cannot cure (a hut in the one
    // lane, a yard across the causeway) is the cork cutter's — it used to be
    // never asked while any fort stood, and one measured town sat shut for
    // 41 days behind a house with a working gate six tiles away
    if (Bld.forts('A').length && !this.townOut(tc) && this.openTheGate(tc)) return true;
    return this.cutTheCork(tc);
  },
  maybeWalls(tc) {
    const P = this.persona(), ai = S.ai, read = ai.read || {};
    // ALREADY SHUT IN — cut a way out before anything else, and BEFORE the
    // wood gate below: cutting a door costs nothing, and a broke sealed town
    // must still free its army. Two flavours of shut: the RING sealed
    // (townOut), and the POCKET sealed (corkedGround — ring-open by the
    // flood, map-sealed in truth; see the cork notes above).
    /* IT ANSWERS WITH WHAT IT DID (tests/rival-geo.mjs): the number of
       sections laid, cut or mended. It used to return nothing, and its
       caller in bestBuild reported success regardless — so a wall pass that
       laid no stone (the jar, the wood gate, no usable seam) still WON the
       day's build auction and ended it: 23-44% of all build turns in four
       measured games built nothing at all. */
    if (Bld.forts('A').length) {
      if (!this.townOut(tc)) return this.openTheGate(tc) ? 1 : 0;
      if (this.cutTheCork(tc)) return 1;
    }
    if (S.day < 16 || ai.res.wood < 45) return 0;
    // RULES 2+3 — a hole in the standing ring outranks every metre of new frontage
    if (this.mendWallLine(tc)) return 1;
    /* NO CAP ON CLOSING THE RING. There used to be one (wallCap: 12 + 6 per
       hall tier, plus quarries), raised once "so a ring can actually close"
       — and a real day-191 town then spent 27 of its 28 sections with six of
       them laid along a pond and its whole west side open (the picture in
       tests/wall-line.mjs §10). A ring a cap leaves open is a ring nobody
       should have paid for. What paces the stone is the wood gate above, the
       per-call budget and affordFort. */
    /* …AND AN OPEN RING IS CLOSED FIRST (tests/rival-geo.mjs). A rule here
       used to stop ALL new frontage while a third of the standing sections
       were below the hall's tier — and the day the hall reached level 2
       every palisade section was "below tier", so a six-section ring with
       five open seams froze for the rest of the game, waiting on stone the
       savings jar would not release (measured: no rival closed its ring in
       any of four 200-day games). A ring with a seam in it defends nothing
       at any tier, so closing comes first and the rule is gone: re-facing is
       bestBuild's own candidate (Bld.aiRefaceWalls / aiUpgradeWalls), which
       bids for the stone once there is no seam left to close. */
    const cx = Bld.cx(tc) | 0, cy = Bld.cy(tc) | 0;
    const gaps = this.perimeterGaps(cx, cy, 5);
    if (!gaps.length) return 0;                     // terrain already seals the town
    // how many tiles to lay this call — a real budget, not a flat 3. A siege
    // train known to exist doubles the urgency: stone is the only answer to it
    let budget = 3 + (P.walls ? 2 : 0) + (ai.posture === 'DEFEND' ? 2 : 0) + (read.underThreat ? 2 : 0)
      + (read.foeSiegeKnown ? 3 : 0);
    /* THE GATE MUST OPEN ONTO SOMEWHERE. The widest seam's midpoint was taken on
       trust, and a real game gated the one ring tile whose far side was a lake —
       a door into deep water, with the host shut in behind it. Walk the seam for
       a tile that actually has walkable ground beyond the ring, and gate that. */
    // (ringExposed is that same question, and every seam tile answers it now
    // — the walk survives as the gate's own pick within the seam)
    const outFacing = ([x, y]) => this.ringExposed(x, y, cx, cy, 5);
    /* …AND ONTO THE TOWN. A gate whose inward neighbour is a house is a door
       into a wall: the town cannot reach it, so the ring's last stone reads
       as the sealing one and is refused forever — a constructed 40-tile ring
       closed 39 and stood one tile open with its "gate" standing behind a
       hut. The gate tile needs a passable orthogonal neighbour INSIDE the
       ring as well (a corner tile has none — its inward step is a diagonal,
       which the pathfinder refuses between two walls). */
    const inFacing = ([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => {
      const nx = x + ox, ny = y + oy;
      return Math.max(Math.abs(nx - cx), Math.abs(ny - cy)) < 5 && MapGen.inB(nx, ny) && Path.passable(nx, ny, 'A');
    });
    const gateSeam = gaps.find(g => g.tiles.some(t => outFacing(t) && inFacing(t))) || gaps[0];   // widest usable = the sortie lane
    const gateMid = (() => {
      const usable = gateSeam.tiles.filter(t => outFacing(t) && inFacing(t));
      const t = usable.length ? usable[usable.length >> 1] : null;
      return t ? { x: t[0], y: t[1] } : gateSeam.mid;
    })();
    /* ONE GATE, AND IT GOES DOWN FIRST. The gate tile used to be re-picked
       every call as the middle of whatever seam was widest THAT day, and the
       walls went down from the seam's end — so on a long seam the pick
       receded ahead of the laying front call after call and no gate was ever
       reached (a constructed 40-tile ring closed 36 sections with none), while
       on short seams a fresh pick landed a gate on every leftover: three on a
       ten-tile ring. A ring wants ONE sortie lane. So the gate seam lays its
       gate tile first, and once any gate stands (finished or a site) every
       other tile is a wall — the seal clamp below lets the last one close
       because that gate is there. A razed gate is a breach mendWallLine
       refuses to wall (its last-way-out rule), so it comes back as a gate
       through this same pick. */
    let hasGate = Bld.forts('A').some(b => b.key === 'gate');
    // order seams: the flank the player keeps hitting first, then WIDEST first
    // — the big door is the one an army walks through (the day-191 save closed
    // a six-tile shore stretch and left a twelve-tile lane open), and a
    // one-tile seam left for last is a chokepoint the towers can hold
    const hit = (ai.memory && ai.memory.hitFlank) || null;
    const order = gaps.slice().sort((a, b) => {
      const ha = hit ? (a.dir.x === hit.x && a.dir.y === hit.y ? -100 : 0) : 0;
      const hb = hit ? (b.dir.x === hit.x && b.dir.y === hit.y ? -100 : 0) : 0;
      return (ha - a.width) - (hb - b.width);
    });
    let placed = 0;
    for (const g of order) {
      const tiles = (g === gateSeam && !hasGate)
        ? [[gateMid.x, gateMid.y], ...g.tiles.filter(([x, y]) => x !== gateMid.x || y !== gateMid.y)]
        : g.tiles;
      for (const [x, y] of tiles) {
        if (placed >= budget) return placed;
        if (!MapGen.inB(x, y) || Bld.at(x, y)) continue;
        const isGate = !hasGate && x === gateMid.x && y === gateMid.y;
        const key = isGate ? 'gate' : 'wall';
        // NEVER LAY THE STONE THAT SHUTS US IN. A gate is passable, so it can
        // always go up; a wall may not be the last section closing the ring.
        // never lay the CORKING stone: wallWouldSeal polices the ring, the
        // cork check polices the map — a section that would cut the army off
        // from >= 24 tiles of marchable ground is refused (gates exempt: a
        // gate opens for its owner)
        if (!isGate && (this.wallWouldSeal(tc, x, y) || this.corkedGround(tc, { x, y }))) continue;
        // …nor a section on ground that kills the hands sent to raise it
        if (this.deadWork(x, y) || this.campGround(x, y)) continue;
        // THE RING NEVER RAIDS THE WAR CHEST — except when the war is at the
        // door. Walling ran outside the savings reservation, so a chief saving
        // for its next Town Center tier spent the fund on palisade a fistful at
        // a time and never got there (a real game sat at Lv 2 to day 159). But
        // held ABSOLUTE, the same jar killed a town the other way: the day-217
        // save died walless with the fund untouched. affordFort arbitrates —
        // urgent (threatened / DEFEND / siege known) spends the jar, calm saves.
        if (!this.affordFort(CFG.BUILDINGS[key].levels[0].cost, read)) return placed;
        if (!Bld.canPlace('A', key, x, y).ok) continue;
        // a refused placement (the day's hammers are spent) ends the pass: it
        // used to count as a section laid and eat the per-call budget
        if (!Bld.place('A', key, x, y)) return placed;
        if (isGate) hasGate = true;
        placed++;
      }
    }
    return placed;
  },

  // train toward a mix (defaults to the persona's; Layer 3 passes a
  // counter-weighted one); advanced lines come with L3 halls
  /* THE INNER MARKET (CFG.AI_CONVERT, tests/rival-strength.mjs): the
     approved cheat. The chief converts resources internally at the Trading
     Post's own published rates and a caravan-like delay, no building
     required — because the only honest converter wants a level-3 hall, and
     the chief that starves on wood with a gold hoard is exactly the chief
     that can never reach one (the real day-171 save: 7,000 food and 3,500
     gold against 20 wood, for 120 straight days). One exchange in flight at
     a time and lot-sized, so it is a lifeline, not a printing press — the
     stations stay the real economy. It pays for the standing floors first
     and the current savings goal second, with the deepest surplus. */
  autoConvert() {
    const ai = S.ai, C = CFG.AI_CONVERT; if (!C || !ai) return;
    if (ai.convert) {                        // a load in transit arrives first
      ai.convert.t -= 1;
      if (ai.convert.t <= 0) {
        ai.res[ai.convert.need] = (ai.res[ai.convert.need] || 0) + ai.convert.amt;
        ai.convert = null;
      }
      return;
    }
    const want = r => Math.max(C.floor[r] || 0,
      ai.goal && ai.goal.cost ? (ai.goal.cost[r] || 0) : 0);
    let needR = null, worst = 40;            // a token deficit is not worth a caravan
    for (const r of ['wood', 'stone', 'food', 'gold']) {
      const d = want(r) - (ai.res[r] || 0);
      if (d > worst) { worst = d; needR = r; }
    }
    if (!needR) return;
    /* A STARVING TOWN SPENDS ITS GOLD (the retention pass — a survey of 30
       Moderate seeds: 14 rivals sat at ZERO food for 20+ of their first 100
       days with 250–360 gold banked, their villagers dying one by one, and
       never fielded a soldier). The `keep` floor on the paying resource is
       right for a fed town — a conversion must never starve the payer — but
       held at 250 against a hoard of 270 it meant the market could not buy
       a single loaf while the town died. In FAMINE (the need is food and the
       larder is under the urgent line) gold keeps only a purse and the lot
       floor drops, so the first caravan leaves the day the food runs out. */
    const famine = needR === 'food' && (ai.res.food || 0) < (this.FOOD_URGENT || 250) * 0.4;
    const keepOf = r => famine ? (r === 'gold' ? 30 : Math.min(C.keep, 120)) : C.keep;
    const lotFloor = famine ? Math.min(C.lot, 25) : C.lot;
    // the post's own schedule: goods swap at `swap`:1, gold buys at `buy`
    // goods per coin, selling FOR gold pays the deliberately awful gold rate
    const payPer = pay => pay === 'gold' ? 1 / C.buy
      : needR === 'gold' ? 1 / C.goldRate : C.swap;
    let payR = null, most = 0;
    for (const r of ['food', 'gold', 'wood', 'stone']) {
      if (r === needR) continue;
      const spare = (ai.res[r] || 0) - Math.max(keepOf(r), want(r)) - lotFloor * payPer(r);
      if (spare > most) { most = spare; payR = r; }
    }
    if (!payR) return;
    /* the LOT scales with the hoard: a chief on six thousand idle gold trades
       like it means it — the day-171 replay starved on wood at 24/day of
       throughput while the treasury grew past 6,800. Still one load in
       flight, still the post's own rates; half the spare at most, so the
       hoard drains over days, not in one cliff. */
    const per = payPer(payR);
    const spare = (ai.res[payR] || 0) - Math.max(keepOf(payR), want(payR));
    const lot = Math.max(lotFloor, Math.min(C.lotMax || 240, Math.floor(spare / per / 2)));
    ai.res[payR] -= Math.ceil(lot * per);
    ai.convert = { need: needR, pay: payR, amt: lot, t: C.delay };
  },

  trainArmy(m, want, mix) {
    // the engine road has right of way: no basic drill while the workshop
    // bill is being saved for (engines still train via their own blocks)
    if (S.ai.heldForEngines) return false;
    const P = this.persona();
    mix = mix || P.mix;
    // siege-minded chiefs keep a siege battery on top of the standing force
    if (mix.some(([k]) => k === 'catapult')) {
      const ws = S.buildings.find(bb => bb.owner === 'A' && bb.key === 'siege' &&
        Bld.done(bb) && !bb.upgrading && bb.queue.length === 0);
      if (ws) {
        // the endgame payoff: a trebuchet or two once the workshop is fully raised
        if (ws.level >= 3 && Units.count('A', u => u.kind === 'trebuchet') < Math.max(1, Math.floor(want / 10)) &&
          Bld.train(ws, 'trebuchet')) return true;
        const wantCats = Math.max(1, Math.floor(want / 6));
        if (Units.count('A', u => u.kind === 'catapult') < wantCats && Bld.train(ws, 'catapult')) return true;
      }
    }
    const count = Units.count('A', u => Units.isMilitary(u) && !Units.isNaval(u) && !Units.isSiege(u));
    const advN = Units.count('A', u => u.kind === 'elite' || u.kind === 'lancer' || u.kind === 'marksman');
    const vetWant = Math.floor((m.aiEliteShare || 0) * want);
    if (count >= want) {
      /* AT STRENGTH, BUT RAW. Training stopped dead the moment the muster was
         full — so a host raised early out of cheap levies stayed cheap levies
         forever, and veterans only ever appeared to replace a casualty. The
         chief ended games with grown halls, a target of nine veterans, ONE in
         the field and eight hundred gold it had no other use for. Quantity is
         capped; quality is not. While the host is short of its veteran share,
         keep drilling the good troops — that is what the treasury is for. */
      if (advN >= vetWant) return false;
      const L0 = this.lines(), VET = {};
      for (const h of L0.war) VET[h] = L0.top[h];              // each war hall's top rank
      const vh = S.buildings.find(bb => bb.owner === 'A' && VET[bb.key] &&
        bb.level >= 3 && Bld.done(bb) && !bb.upgrading && bb.queue.length === 0);
      if (!vh) return false;
      return Bld.train(vh, VET[vh.key]);
    }
    const roll = G.rand();
    let acc = 0, kind = mix[0][0];
    for (const [k, w] of mix) { acc += w; if (roll < acc + 1e-9) { kind = k; break; } }
    const HALL = this.HALL_OF;
    const hallOf = k => S.buildings.find(bb => bb.owner === 'A' && bb.key === HALL[k] &&
      Bld.done(bb) && !bb.upgrading && bb.queue.length === 0);
    let b = hallOf(kind);
    if (!b) {
      // rolled a unit whose hall isn't up yet — fall back to any open hall
      for (const [k] of mix) { const alt = hallOf(k); if (alt) { kind = k; b = alt; break; } }
      if (!b) return false;
    }
    const ADV = this.lines().adv;                               // basic rank -> its hall's top rank
    const adv = ADV[kind] && b.level >= 3 && S.ai.res.gold >= 25 && advN < vetWant;
    if (Bld.train(b, adv ? ADV[kind] : kind)) return true;
    // rolled a unit the hall can't make yet (still level 1) — drill the basic line
    return Bld.train(b, this.lines().basic[b.key]);
  },

  /* the build order is an OPENING, not a life plan — after it's done the
     town keeps developing forever: more farms, houses, towers, camps and
     halls on a clock, capped only by a sane town size. This is what makes
     the rival still feel like a player at day 150 instead of a museum. */
  growthKey() {
    const have = {};
    let total = 0;
    for (const b of Bld.list('A')) {
      if (b.key === 'wall' || b.key === 'gate') continue;
      have[b.key] = (have[b.key] || 0) + 1;
      total++;
    }
    if (total >= 34) return null;
    /* The backfill used to want a new farm every 45 days but a timber camp or
       quarry only every 80 — backwards for what a war economy actually burns.
       Food piled past ten thousand while wood and stone (every hall tier, wall
       tier, tower and unit) ran at a few dozen. Timber and stone now lead. */
    // THE MAP'S SCARCE RESOURCE LEADS (S.scarce): the station that taps the
    // lean resource is wished for one deeper — decide the scarce resource,
    // mine it, and protect it (towerSpot carries the protecting half)
    const scarceStn = { wood: 'lumber', stone: 'quarry', food: 'farm' }[S.scarce] || null;
    const lean = k => k === scarceStn ? 1 : 0;
    const wish = [
      ['lumber',   1 + lean('lumber') + Math.floor(S.day / 50)],
      ['quarry',   1 + lean('quarry') + Math.floor(S.day / 50)],
      ['farm',     2 + lean('farm') + Math.floor(S.day / 60)],
      ['house',    2 + Math.floor(S.day / 40)],
      ['tower',    2 + Math.floor(S.day / 50)],
      ['barracks', 1 + Math.floor(S.day / 90)],
    ];
    for (const [k, n] of wish) if ((have[k] || 0) < n) return k;
    return null;
  },

  /* THE OPENING BOOK — a human is strong early because the opening is
     REHEARSED. The persona's `order` list is played move by move for the
     first stretch of the game: each entry is placed the day it's affordable;
     an unaffordable entry becomes a SAVINGS GOAL (the reserve stops other
     spending from eating its pot) instead of a shrug; a station the village
     can't crew yet — or an entry with no ground for it — is skipped so the
     book never stalls. Returns true while the book owns construction. */
  openingBook() {
    const ai = S.ai, P = this.persona();
    if (ai.orderI == null) ai.orderI = 0;
    const order = P.order || [];
    if (ai.orderI >= order.length || S.day > 45) {
      if (ai.goal && ai.goal.book) ai.goal = null;
      return false;
    }
    const key = order[ai.orderI];
    // the move may already be MADE — a safety rule (hall bootstrap, dig-out,
    // emergency tower) can build the book's next entry out of turn. The book
    // tracks the town's SHAPE, not its own hammer-blows: when the town already
    // holds as many of this key as the order has asked for so far, the move is
    // done — advance. (This is what un-sticks a book that once sat at move 1
    // forever, saving for a second barracks while the first stood finished.)
    const wantCount = order.slice(0, ai.orderI + 1).filter(k => k === key).length;
    const haveCount = Bld.list('A').filter(b => b.key === key).length;
    if (haveCount >= wantCount) { ai.orderI++; if (ai.goal && ai.goal.book) ai.goal = null; return true; }
    if (CFG.BUILDINGS[key].needsWorker) {
      // no hands free for another station yet — the book flows on
      const pool = Units.count('A', u => Units.isVillager(u));
      let slots = 0;
      for (const b of Bld.list('A')) if (Bld.def(b.key).needsWorker) slots += Bld.maxWorkers(b);
      if (slots >= pool + 1) { ai.orderI++; return true; }
    }
    const cost = CFG.BUILDINGS[key].levels[0].cost;
    if (!Bld.canAfford(cost, ai.res)) {
      if (!ai.goal) ai.goal = { cost, until: S.day + 15, book: true };   // save for the next move
      return true;
    }
    if (ai.acts != null && ai.acts <= 0) return true;   // hands full today — place it tomorrow
    const spot = this.plot(key);
    if (!spot || !Bld.canPlace('A', key, spot.x, spot.y).ok) {
      /* A STATION WAITS FOR ITS GROUND (tests/worked-ground.mjs). "No ground —
         skip the move" is right for a hut (the ring is full, build elsewhere)
         and wrong for a lumber camp: the felled stand it needs does not exist
         YET, and its own woodcutters are out making one right now. Skipping
         would strike the camp off the book for the rest of the game. So the
         book HOLDS for a station — but not forever, or a map with no timber
         within reach deadlocks the whole build order. */
      if (Bld.needsWorkedGround(key)) {
        ai.bookWait = (ai.bookWait || 0) + 1;
        if (ai.bookWait < 8) return true;
      }
      ai.bookWait = 0;
      ai.orderI++; return true;
    }
    ai.bookWait = 0;
    if (Bld.place('A', key, spot.x, spot.y)) { ai.orderI++; if (ai.goal && ai.goal.book) ai.goal = null; }
    return true;
  },

  // afford a cost AND keep the current savings goal intact — big projects
  // (the next Town Center) are saved for like a human would, instead of the
  // treasury forever leaking into huts
  affordFree(cost) {
    const ai = S.ai;
    for (const k in cost) {
      const reserve = (ai.goal && ai.goal.cost[k]) || 0;
      if ((ai.res[k] || 0) - cost[k] < reserve) return false;
    }
    return Bld.canAfford(cost, ai.res);
  },

  /* WHEN THE WAR IS AT THE DOOR, FORTIFY FIRST (tests/wall-line.mjs, from a
     real day-217 save): the chief died with 2,278 gold banked and not one
     wall laid in the whole run — the TC3 savings jar (ai.goal) outranked
     every stone while the player's six catapults ground the town flat.
     Threat at the hall, a DEFEND posture, or the player's siege train KNOWN
     (foeSiegeKnown — seen within 30 days; engines don't evaporate because
     they rolled out of sight) makes fortification URGENT: towers, walls and
     their upgrades may then pay from the jar, because the hall tier the jar
     is saving for is worthless if the town is razed first. */
  fortUrgent(read) {
    read = read || (S.ai && S.ai.read) || {};
    return !!(read.underThreat || read.foeSiegeKnown || (S.ai && S.ai.posture === 'DEFEND'));
  },
  affordFort(cost, read) {
    return this.fortUrgent(read) ? Bld.canAfford(cost, S.ai.res) : this.affordFree(cost);
  },

  /* AND THE JAR NEVER OUTRANKS THE LARDER (the day-136 collapse, tests/
     rival-crossing.mjs): the same fault fortUrgent was written for, starved
     the other way round. At 0 food the chief sat on 274 wood and could not
     build a 60-wood farm — affordFree held the whole pile for the hall's next
     tier while soldiers famine-deserted and every replacement hire ate the
     day's income. (The famine caravan can't help either: the Trading Post
     wants a level-3 hall, unreachable code for exactly the chief that needs
     it.) A HUNGRY chief — food under FOOD_URGENT, the famine caravan's own
     threshold — lets the food works (farm, lodge, dock) pay from the jar,
     because the hall tier the jar is saving for is worthless to a town that
     starves before it stands. */
  FOOD_URGENT: 250,
  foodUrgent() { return !!(S.ai && S.ai.res && (S.ai.res.food || 0) < this.FOOD_URGENT); },

  tryBuild(key, ignoreGoal) {
    // WORKFORCE-AWARE GROWTH: don't sprawl worker stations the village can't
    // crew — a field of empty farms is how a chief LOOKS busy while starving.
    // One slot ahead of the pool is allowed (the next hand trains into it).
    // Safety works (S.ai._free) bypass, so a broke chief can still dig out.
    if (CFG.BUILDINGS[key].needsWorker && !S.ai._free) {
      const pool = Units.count('A', u => Units.isVillager(u));
      let slots = 0;
      for (const b of Bld.list('A')) if (Bld.def(b.key).needsWorker) slots += Bld.maxWorkers(b);
      if (slots >= pool + 1) return false;
    }
    /* …AND NO NEW WORKS WHILE THE LAST ONES STAND UNTOUCHED. A site is paid
       for the day it is laid; a town with no hands to raise them laid twenty
       tower sites in a row (measured), every plank it earned sunk into
       foundations nobody would ever build. One site per hand, and two for a
       town that has lost them all. Stone on the ring is the wall pass's. */
    if (!S.ai._free) {
      const hands = Units.count('A', u => Units.isVillager(u));
      let open = 0;
      for (const b of Bld.list('A')) if (b.construction > 0 && b.key !== 'wall' && b.key !== 'gate') open++;
      if (open >= Math.max(2, hands)) return false;
    }
    const cost = CFG.BUILDINGS[key].levels[0].cost;
    // a starving chief's food works pay from the jar — see foodUrgent above
    const openJar = ignoreGoal ||
      ((key === 'farm' || key === 'lodge' || key === 'dock') && this.foodUrgent());
    if (openJar ? !Bld.canAfford(cost, S.ai.res) : !this.affordFree(cost)) return false;
    const spot = this.plot(key);
    if (!spot || !Bld.canPlace('A', key, spot.x, spot.y).ok) return false;
    return !!Bld.place('A', key, spot.x, spot.y);   // null = out of daily actions
  },

  // FORWARD OPERATING BASE — the rival plants a War Camp out toward the player when
  // it commits to a push, so its assault stages, spawns and mends at the front. It
  // stakes just ONE (the player's cap is 2), sites it on reachable ground near the
  // foe but clear of their tower fire, and won't keep re-staking a lost camp (a long
  // cooldown), so a razed camp is a real setback rather than a resource leak.
  aiWarCamp(read) {
    const ai = S.ai, tc = Bld.tcOf('A');
    if (!tc || tc.level < 3) return;
    if (ai.posture !== 'PUSH' && ai.posture !== 'PRESSURE') return;
    const ptc = read.knownTC || read.anchor; if (!ptc) return;
    if (Bld.list('A').some(b => b.key === 'warcamp')) return;                 // one forward camp is plenty
    if (ai.memory && ai.memory.warCampAt && S.day - ai.memory.warCampAt < 40) return;   // don't re-stake a lost camp too soon
    const def = CFG.BUILDINGS.warcamp;
    if (!this.affordFree(def.levels[0].cost)) return;
    const reach = this.aiLandReach(); if (!reach) return;
    const towers = [], kb = ai.knownB || {};
    for (const k in kb) if (kb[k].key === 'tower') towers.push(kb[k]);
    const nearTower = (x, y) => towers.some(t => Math.hypot(t.x + 0.5 - x, t.y + 0.5 - y) <= 7);
    // the reachable, buildable tile nearest the player that's genuinely FORWARD (out
    // from home) and clear of their towers — a strongpoint to push from
    let best = null, bd = 1e9;
    for (let i = 0; i < reach.length; i++) {
      if (!reach[i]) continue;
      const x = i % CFG.W, y = (i / CFG.W) | 0;
      if (Math.hypot(x - tc.x, y - tc.y) < 10) continue;                      // must be well out from the home hall
      const dP = Math.hypot(x - ptc.x, y - ptc.y);
      if (dP < 8 || dP > 24) continue;                                        // near the foe, not in the wall's teeth
      if (!Bld.tileFree(x, y) || nearTower(x, y)) continue;
      if (dP < bd) { bd = dP; best = { x, y }; }
    }
    // …and only a camp that was really PLACED is announced and cooled down
    // (Bld.place refuses when the day's hammers are spent)
    if (best && Bld.canPlace('A', 'warcamp', best.x, best.y).ok &&
        Bld.place('A', 'warcamp', best.x, best.y)) {
      if (ai.memory) ai.memory.warCampAt = S.day;
      G.foeNote('⚔ The rival throws up a War Camp on your doorstep — a forward base for the assault!');
    }
  },

  /* ===================================================================
     LAYER 1 — PERCEPTION, UNDER FOG OF WAR.  The rival is bound by the
     same fog as the player: it knows ONLY what it has seen. Each day it
     refreshes its own vision (from its buildings and units), remembers the
     player buildings it has laid eyes on (S.ai.knownB, with staleness),
     and writes a world-read from that — currently-visible player units +
     remembered player structures. It cannot read the player's treasury;
     it ESTIMATES the enemy economy from the buildings it has seen. If it
     hasn't found the player at all, it simply doesn't know they're there,
     and must SCOUT (see daily) to learn more. Pure measurement — the only
     side effects are S.ai.read / S.ai.seen / S.ai.knownB.
     =================================================================== */
  ECON_W: { food: 1, wood: 1, stone: 0.8, gold: 0.5 },
  econOf(res) {
    let e = 0; for (const k in this.ECON_W) e += (res[k] || 0) * this.ECON_W[k]; return e;
  },
  // rough worth of a seen player building, for estimating their economy
  VIS_EST: { tc: 130, farm: 40, lodge: 35, lumber: 35, quarry: 35, house: 18,
    tower: 32, barracks: 55, range: 48, stable: 55, siege: 75, dock: 42, trade: 60, wall: 6, gate: 9 },

  // refresh what the rival can see this day, and remember player buildings seen
  updateVision() {
    const W = CFG.W, H = CFG.H, N = W * H;
    if (!this._vis || this._vis.length !== N) this._vis = new Uint8Array(N); else this._vis.fill(0);
    if (!S.ai.seen || S.ai.seen.length !== N) S.ai.seen = new Array(N).fill(0);
    if (!S.ai.knownB) S.ai.knownB = {};
    const vis = this._vis, seen = S.ai.seen;
    const mark = (cx, cy, r) => {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + r) continue;
        const x = cx + dx, y = cy + dy;
        if (!MapGen.inB(x, y)) continue;
        const i = MapGen.idx(x, y); vis[i] = 1; seen[i] = 1;
      }
    };
    // (v10) the high ground sees a tile farther, for this tribe as for the player's (Tiers.sightUp)
    const hiSight = (x, y, tower) => typeof Tiers !== 'undefined' && Tiers.sightUp ? Tiers.sightUp(x, y, tower) : 0;
    for (const b of Bld.list('A')) {
      if (b.key === 'wall' || b.key === 'gate') continue;
      mark(Bld.cx(b) | 0, Bld.cy(b) | 0, Bld.done(b) ? G.sightIn((Bld.lv(b).vision || 4) + hiSight(b.x, b.y, b.key === 'tower'), b, 'A') : 2);
    }
    // the swallowed sun blinds both tribes alike (G.sightIn) — and a card's
    // sun (js/deckfx-rival.js) blinds this tribe alone, hence the owner
    for (const u of S.units) if (u.owner === 'A') mark(u.x | 0, u.y | 0, G.sightIn((CFG.UNITS[u.kind].vision || CFG.UNIT_VISION) + hiSight(u.x | 0, u.y | 0), null, 'A'));
    // remember player buildings we can currently see; forget razed ones we can see are gone
    const kb = S.ai.knownB, liveTL = new Set();
    for (const b of S.buildings) {
      if (b.owner !== 'P') continue;
      const s = Bld.size(b), tl = MapGen.idx(b.x, b.y);
      liveTL.add(tl);
      let visible = false;
      for (let dy = 0; dy < s && !visible; dy++) for (let dx = 0; dx < s; dx++)
        if (vis[MapGen.idx(b.x + dx, b.y + dy)]) { visible = true; break; }
      if (visible) kb[tl] = { key: b.key, level: b.level, owner: 'P', x: b.x, y: b.y, seen: S.day };
    }
    for (const k in kb) if (vis[+k] && !liveTL.has(+k)) delete kb[k];   // seen it, it's gone
  },
  /* THE TRIBE SEES AS IT WALKS (tests/rival-geo.mjs). updateVision runs once a
     day, and a day is long: a rider covers twenty tiles of it and a scout's
     sight is three, so a column sampled at dawn alone saw a disc every
     twenty tiles and rode blind between them — straight past a town
     (measured: 11-21% less ground seen than the same units really passed).
     Twice more each day (G.simStep) whatever is MOVING adds what it can see
     right now to the tribe's memory: the ground (ai.seen) and any player
     building standing on it (ai.knownB). It only ever ADDS. The day's
     `_vis` — what canSee and every "is it in sight now" read ask — is the
     dawn pass's alone, untouched, and nothing is forgotten here. No RNG. */
  glance() {
    const ai = S.ai; if (!ai || !ai.seen || !Bld.tcOf('A')) return;
    if (G.modeCfg().aiOff) return;   // a rival asleep (prologue_1) looks at nothing
    const W = CFG.W, N = W * CFG.H, seen = ai.seen;
    if (!this._gl || this._gl.length !== N) this._gl = new Uint8Array(N); else this._gl.fill(0);
    const got = this._gl; let any = false;
    for (const u of S.units) {
      if (u.owner !== 'A' || !Units.moving(u)) continue;
      const cx = u.x | 0, cy = u.y | 0, r = G.sightIn((CFG.UNITS[u.kind].vision || CFG.UNIT_VISION) + (typeof Tiers !== 'undefined' && Tiers.sightUp ? Tiers.sightUp(cx, cy) : 0), null, 'A');
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + r) continue;
        const x = cx + dx, y = cy + dy;
        if (!MapGen.inB(x, y)) continue;
        const i = y * W + x; got[i] = 1; seen[i] = 1;
      }
      any = true;
    }
    if (!any) return;
    const kb = ai.knownB || (ai.knownB = {});
    for (const b of S.buildings) {
      if (b.owner !== 'P') continue;
      const sz = Bld.size(b);
      let vis = false;
      for (let dy = 0; dy < sz && !vis; dy++) for (let dx = 0; dx < sz; dx++)
        if (got[(b.y + dy) * W + b.x + dx]) { vis = true; break; }
      if (vis) kb[MapGen.idx(b.x, b.y)] = { key: b.key, level: b.level, owner: 'P', x: b.x, y: b.y, seen: S.day };
    }
  },
  canSee(u) {
    if (!this._vis) return false;
    const x = u.x | 0, y = u.y | 0;
    return MapGen.inB(x, y) && !!this._vis[MapGen.idx(x, y)];
  },
  /* THE WAR IS PROVABLY STUCK: a column parked at a crossing inside the last
     20 days, or the blind hunt lane worn down by repeated fruitless marches.
     The evidence the wedge-breaker and the attack anchor both read. */
  warStuck() {
    const ai = S.ai; if (!ai) return false;
    if (ai.stall && S.day - (ai.stall.t || 0) <= 20) return true;
    const ld = ai.memory && ai.memory.laneDef;
    return !!(ld && (ld.hunt || 0) >= 2);
  },
  /* (The old evidence-gated attackAnchor stood here. It is superseded by
     read.anchor in assess() — ANY known player building anchors the war now,
     ungated, which is the rule the whole rewrite runs on: a town is where its
     buildings are, and finding one is not a precondition to fight, it is the
     first day of the war. tests/rival-strength.mjs owns the new behavior;
     tests/rival-crossing.mjs pins the anchor's fog-honesty.) */

  knownPlayerTC() {
    const kb = S.ai.knownB || {};
    for (const k in kb) if (kb[k].key === 'tc') return kb[k];
    return null;
  },

  /* THE TOWN IS SPENT — finish it. A village with no villagers cannot rebuild a
     wall, re-crew a farm, repair the hall or train a single replacement; every
     day after that is just the hall coming down slowly. So the chief stops
     husbanding its host — no reserve, no cadence, no waiting for engines — and
     puts every fighting unit it has on the Town Center.

     This is OBSERVATION, not omniscience. It has to have eyes on the hall this
     moment (`_vis`, the same fog the rest of the brain obeys) and see no
     villager anywhere in that sight. A player who has hands alive somewhere out
     in the fog is not written off — the chief simply hasn't seen them, and the
     usual raid machinery keeps running. */
  foeSpent() {
    if (!this._vis) return false;
    const ptc = this.knownPlayerTC(); if (!ptc) return false;
    const cx = Bld.cx(ptc) | 0, cy = Bld.cy(ptc) | 0;
    if (!MapGen.inB(cx, cy) || !this._vis[MapGen.idx(cx, cy)]) return false;   // no eyes on the hall
    for (const u of S.units) if (u.owner === 'P' && Units.isVillager(u) && this.canSee(u)) return false;
    return true;
  },
  // every hand on the hall. Naval units and siege towers keep their own jobs.
  stormTheHall(ptc) {
    if (S.peace) return 0;                     // the truce holds until the player breaks it
    const tc = Bld.tcOf('P') || ptc; if (!tc) return 0;
    const aim = { type: 'tc', x: tc.x, y: tc.y };
    /* ONLY THOSE WHO CAN WALK THERE MARCH (tests/rival-geo.mjs). The order
       used to draft every soldier the tribe had — and on a map where the
       hall stands across the water that put the whole army on a raid it
       could not walk to: 26 warriors stood at their own shore for 250 days
       (3,643 stuck unit-days in one measured game), and because a soldier
       on a raid is not offered to the hulls, the order also emptied the
       very landing that would have finished the town. With no road, the
       men on the home ground stay free for the fleet and this answers 0 —
       the campaign (and its boats) keeps the day; anyone already ashore on
       the hall's own land goes in at once. */
    const home = this.aiLandReach(), g = this.geo() || {};
    const walk = !!home && this._reachesTown(home, tc);
    const hallMass = g.lab ? g.lab[MapGen.idx(tc.x, tc.y)] : 0;
    let n = 0;
    for (const u of S.units) {
      if (u.owner !== 'A' || !Units.isMilitary(u) || Units.isNaval(u) || u.kind === 'siegetower') continue;
      const ui = MapGen.idx(u.x | 0, u.y | 0);
      const atHome = !home || !!home[ui];
      if (atHome ? !walk : !(g.lab && hallMass > 0 && g.lab[ui] === hallMass)) continue;
      if (u.task && u.task.type === 'raid' && u.raidObj && u.raidObj.type === 'tc' &&
          u.raidObj.x === aim.x && u.raidObj.y === aim.y) { if (atHome) n++; continue; }   // already on it
      u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.tBridge = null;
      u.probe = false; u.feint = false; u.defend = false; u.assault = true;
      u.raidLane = 'finish'; u.raidObj = { type: 'tc', x: aim.x, y: aim.y };
      if (atHome) n++;
    }
    if (n) {
      const ai = S.ai;
      ai.raidN = n; ai.raidDay = S.day; ai.raidExt = 0; ai.raidCd = 0;
      ai.raidObj = { type: 'tc', x: aim.x, y: aim.y, lane: 'finish' };
      ai.raidLane = 'finish'; ai.raidFoeBld = Bld.list('P').length;
    }
    return n;
  },
  /* ================= THE ANCIENT WONDER (tests/wonder.mjs) =================
     A monument going up on the other side of the valley is not a building —
     it is a countdown. The chief cannot out-build it and cannot ignore it, so
     the works OUTRANK every other consideration it has: posture, campaign,
     raid cooldown, all of it. Everything that can march, marches.

     The site is never a secret (Bld.place reveals it to both sides the day the
     ground is broken), so this is fog-honest by construction — the chief is
     not reading hidden state, it is reacting to something it was shown. */
  // the card's swallowed sun is over this tribe: no war band musters (AI.daily)
  sunHush() { return !!(window.Deck && Deck.sunOver && Deck.sunOver('A')); },
  wonderWatch() {
    const ai = S.ai; if (!ai) return false;
    const al = ai.wonderAlarm; if (!al) return false;
    const w = Bld.get(al.id);
    // razed, or finished — either way the alarm is over (if it finished, the
    // run is already decided and nothing here matters)
    if (!w || w.owner !== 'P' || w.key !== 'wonder') { ai.wonderAlarm = null; return false; }
    /* the truce covers the wonder too — a player at peace may raise theirs
       unmolested, and races the chief's own instead. Gated AFTER the retire
       housekeeping above (clearing a dead alarm is bookkeeping, not war);
       the alarm on a LIVE site is KEPT, so if the player later breaks the
       peace the works are known ground and the host comes as it always did. */
    if (S.peace) return false;
    ai.knownB = ai.knownB || {};
    ai.knownB[MapGen.idx(w.x, w.y)] = { key: 'wonder', level: 1, owner: 'P', x: w.x, y: w.y, seen: S.day };
    return this.stormTheWonder(w) > 0;
  },
  // every hand within CFG.WONDER.alarmR onto the works. Naval units and siege
  // towers keep their own jobs, exactly as stormTheHall leaves them.
  stormTheWonder(w) {
    const aim = { type: 'tc', x: w.x, y: w.y };
    let n = 0;
    for (const u of S.units) {
      if (u.owner !== 'A' || !Units.isMilitary(u) || Units.isNaval(u) || u.kind === 'siegetower') continue;
      if (Math.hypot(u.x - Bld.cx(w), u.y - Bld.cy(w)) > CFG.WONDER.alarmR) continue;
      if (u.task && u.task.type === 'raid' && u.raidObj && u.raidObj.type === 'tc' &&
          u.raidObj.x === aim.x && u.raidObj.y === aim.y) { n++; continue; }   // already on it
      u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.tBridge = null;
      u.probe = false; u.feint = false; u.defend = false; u.assault = true;
      u.strat = null; u.siegePost = null;
      u.raidLane = 'wonder'; u.raidObj = { x: aim.x, y: aim.y, type: 'tc' };
      n++;
    }
    if (n) {
      const ai = S.ai;
      ai.raidN = n; ai.raidDay = S.day; ai.raidExt = 0; ai.raidCd = 0;
      ai.raidObj = { type: 'tc', x: aim.x, y: aim.y, lane: 'wonder' };
      ai.raidLane = 'wonder'; ai.raidFoeBld = Bld.list('P').length;
    }
    return n;
  },
  /* The rival may raise one TOO — on CALM, and only on Calm (G.wonderInPlay,
     tests/wonder.mjs: the operator's day-484 Hard game was lost to a rival
     monument the mode never offered). Asked FIRST, before a single roll or
     scan, so off Calm the race costs nothing and draws nothing. On Calm, not
     before the mode's aiWonderDay (330, else CFG.WONDER.aiDay 350): the late
     gate is the point — the peaceful victory should be a race the player can
     plausibly win, not one the chief has been quietly running since day
     one. */
  maybeWonder() {
    if (!G.wonderInPlay()) return false;
    const ai = S.ai; if (!ai) return false;
    // a mode may pull the rival's wonder EARLIER than the global gate — Calm
    // does (aiWonderDay 330), so the peace run's race fits inside a sitting
    const gate = G.modeCfg().aiWonderDay != null ? G.modeCfg().aiWonderDay : (CFG.WONDER.aiDay || 350);
    if (S.day < gate) return false;
    if (Bld.list('A').some(b => b.key === 'wonder')) return false;
    // effCost, not the raw table: the rival pays its scaled bill (aiCostFrac)
    if (!Bld.canAfford(Bld.effCost('A', 'wonder'), ai.res)) return false;
    const spot = this.plotWonder();
    if (!spot) return false;
    // THE ONE PLACEMENT TRUTH (tests/placement.mjs): this was the single AI
    // path that placed without asking canPlace — plotWonder's own scan missed
    // canPlace-only clamps (the gold-seam footprint rule, the seal flood)
    if (!Bld.canPlace('A', 'wonder', spot.x, spot.y).ok) return false;
    return !!Bld.place('A', 'wonder', spot.x, spot.y);
  },
  // a 3×3 of clear ground near the hall that the villagers can actually stand
  // at, and that the wall line has no claim on (AI.plot's rules, footprint-wide)
  plotWonder() {
    const tc = Bld.tcOf('A'); if (!tc) return null;
    const reach = this.aiLandReach();
    const line = this.wallCenter(tc), R = this.WALL_R, SZ = Bld.size('wonder');
    let best = null, bs = -1e9;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
      const x = tc.x + dx, y = tc.y + dy;
      let ok = true;
      for (let oy = 0; oy < SZ && ok; oy++) for (let ox = 0; ox < SZ; ox++) {
        const nx = x + ox, ny = y + oy;
        if (!MapGen.inB(nx, ny) || !Bld.tileFree(nx, ny)) { ok = false; break; }
        if (line && Math.max(Math.abs(nx - line.cx), Math.abs(ny - line.cy)) === R) { ok = false; break; }
      }
      if (!ok) continue;
      // a hand has to be able to STAND at the works or it is a ghost site
      let stand = !reach;
      for (let oy = -1; oy <= SZ && !stand; oy++) for (let ox = -1; ox <= SZ; ox++) {
        const nx = x + ox, ny = y + oy;
        if (MapGen.inB(nx, ny) && reach[MapGen.idx(nx, ny)]) { stand = true; break; }
      }
      if (!stand) continue;
      const s = -Math.hypot(dx, dy) + G.rand() * 0.6;
      if (s > bs) { bs = s; best = { x, y }; }
    }
    return best;
  },

  /* GOLD SEAMS (tests/gold-mine.mjs). The chief wants the map's gold too —
     otherwise every seam is the player's for the taking and "fight to protect
     it" means nothing. It only ever goes for a seam it has actually SCOUTED
     (ai.seen — fog-honest, the same mask scoutTarget reads) and only one its
     own villagers can walk to, since the shaft has to be sunk by hand. Not
     before CFG.GOLD_SEAMS.aiDay: a chief that claimed the gold on day two
     would be racing before the player knew there was a race. */
  maybeMine() {
    const ai = S.ai; if (!ai) return false;
    const GS = CFG.GOLD_SEAMS || {};
    if (S.day < (GS.aiDay || 40)) return false;
    const spot = this.plotMine();
    if (!spot) return false;
    /* A SEAM IS CLAIMED BY HAND, NOT BOUGHT (tests/gold-mine.mjs). The chief
       sends a villager, exactly as the player does — so the works only stand
       up if the walk is actually made, and a raid that kills the miner takes
       the seam back off it. A hand already on its way is left alone. */
    for (const u of S.units)
      if (u.owner === 'A' && u.task && u.task.type === 'claim' &&
          u.task.x === spot.x && u.task.y === spot.y) return false;
    let best = null, bd = 1e9;
    for (const u of S.units) {
      if (u.owner !== 'A' || !Units.isVillager(u)) continue;
      if (u.task && (u.task.type === 'build' || u.task.type === 'claim')) continue;
      const dd = Math.hypot(u.x - spot.x, u.y - spot.y);
      if (dd < bd) { bd = dd; best = u; }
    }
    if (!best) return false;
    /* THE MINER TAKES A SPEAR, LIKE EVERY OTHER PARTY (the day-136 conveyor):
       workTheLand prices an escort into every trip past the safe rings, and
       the mine dispatch — routinely the LONGEST walk the chief ever orders a
       lone 40hp hand to make — bypassed it entirely. Same bargain now: a seam
       inside the rings is claimed as before; past them the hand goes only if
       a spear is free to walk out and stand at the works, and with none to
       spare the claim waits for tomorrow rather than feeding the ground
       another villager. The escort needs no special combat code — standing
       at the seam, its own acquire() takes whatever comes near. */
    if (!this.safeWork(spot.x, spot.y)) {
      const guard = S.units.find(u => u.owner === 'A' && Units.isMilitary(u) &&
        !Units.isNaval(u) && !Units.isSiege(u) && !u.tUnit && !u.tBld &&
        !(u.task && (u.task.type === 'raid' || u.task.type === 'move')));
      if (!guard) return false;
      const post = MapGen.findNear(spot.x, spot.y, 3,
        (gx, gy) => Path.passable(gx, gy, 'A') && !Bld.at(gx, gy));
      if (post) {
        guard.defend = false; guard.tUnit = 0; guard.tBld = 0;
        guard.task = { type: 'move', x: post.x, y: post.y };
        guard.anchor = { x: post.x + 0.5, y: post.y + 0.5 };
        Units.setPath(guard, post.x, post.y);
        this.detail(guard, 'escort', 4);   // the walk out and the claim (see AI.detail)
      }
    }
    return Units.assignMine(best, spot.x, spot.y);
  },
  /* The nearest seam worth walking to: one it has SEEN, one its hands can
     stand at, and one that is either unclaimed or standing UNMANNED — a mine
     whose crew has been cleared off is a prize at whatever level its last
     owner raised it to, so the chief goes and takes it. */
  plotMine() {
    const tc = Bld.tcOf('A'); if (!tc) return null;
    const reach = this.aiLandReach();
    const seen = S.ai.seen || [];
    let best = null, bd = 1e9;
    for (let y = 1; y < CFG.H - 1; y++) for (let x = 1; x < CFG.W - 1; x++) {
      const i = MapGen.idx(x, y);
      if (S.map.terrain[i] !== T.GOLDORE) continue;
      const b = Bld.at(x, y);
      if (b && b.key !== 'mine') continue;                    // something else stands on it
      if (b && !Bld.canClaimSeam('A', x, y).ok) continue;     // still held by hands it must clear first
      if (b && b.owner === 'A' && Bld.workersAssigned(b) >= Bld.maxWorkers(b)) continue;
      if (!seen[i]) continue;                    // never a seam it has not laid eyes on
      if (this.campGround(x, y)) continue;       // …and never one in a war band's yard
      if (this.deadGround(x, y)) continue;       // …nor one its miners keep dying at
      if (reach && !reach[i]) {                  // …and never one no hand of its can stand at
        let side = false;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
          if (MapGen.inB(x + ox, y + oy) && reach[MapGen.idx(x + ox, y + oy)]) { side = true; break; }
        if (!side) continue;
      }
      // an unclaimed seam, or one that can be TAKEN, before one it already works
      const d = Math.hypot(x - tc.x, y - tc.y) + (b && b.owner === 'A' ? 40 : 0);
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best;
  },

  /* ---- THE CHIEF WORKS THE LAND BY HAND (tests/worked-ground.mjs) ----
     The rival's economy used to be entirely abstract: hands were dealt to
     stations in `Bld.dailyProduction` and its villagers never touched a tile,
     which is why they stood about the huts looking idle all game.

     That is no longer merely cosmetic. A station may only be raised on ground
     its own resource was worked out of, and only HAND-GATHERING makes that
     ground — a sapper's clear leaves grass, not stumps. A chief that never
     fells a tree can never raise a lumber camp, so it must go out and work
     like everybody else. This is what keeps the rule owner-agnostic in fact
     and not just in the code.

     It sends its SPARE hands: anything already stationed, building, claiming a
     seam or out prospecting is left alone. They work whatever the town is
     shortest of, nearest first, and the tile they empty is exactly the site
     `plot` will want for the next station — so the two halves feed each other
     without either needing to know about the other. */
  WORK_SPARE: 2,          // hands kept back for hammers and errands
  WORK_R: 11,             // how far from the hall a work party will go
  WORK_FLEE: 7,           // …and how close a hostile has to get before it runs
  WORK_SAFE: 8,           // …and how far the camp's own protection reaches

  /* WHAT "THE SAFETY OF CAMP" ACTUALLY MEANS. Not a feeling and not a threat
     reading — the ground the town can answer for: close by its own hall, or
     under the arrows of a finished tower or war camp. Everything past it is
     open country, and open country is ASSUMED to hold bandits and beasts
     whether or not any have been seen. That assumption is the point: waiting
     for a sighting means the first party out pays for the intelligence. */
  safeRings() {
    const out = [];
    const tc = Bld.tcOf('A');
    if (tc) out.push({ x: Bld.cx(tc), y: Bld.cy(tc), r: this.WORK_SAFE });
    for (const b of Bld.list('A')) {
      if (!Bld.done(b) || (b.key !== 'tower' && b.key !== 'warcamp')) continue;
      out.push({ x: Bld.cx(b), y: Bld.cy(b), r: (Bld.lv(b).range || 4.5) + 1 });
    }
    return out;
  },
  safeWork(x, y, rings) {
    rings = rings || this.safeRings();
    for (const c of rings) if (Math.hypot(x - c.x, y - c.y) <= c.r) return true;
    return false;
  },
  workTheLand(read) {
    const ai = S.ai, tc = Bld.tcOf('A'); if (!ai || !tc) return false;
    /* UNDER ATTACK, THE WORK PARTY TAKES A GUARD WITH IT (tests/worked-ground.mjs).
       Standing the whole workforce down while raiders are about is how a town
       starves; sending it out unescorted is how a town loses its hands. On a
       scarce map the ground worth working is outside the walls, so the answer
       is the one a player reaches for: send spears with them. While the field
       is hot the chief works only as many parties as it has soldiers to walk
       beside — and if it has none to spare, then and only then does it stand
       the work down. */
    const hot = !!(read && read.underThreat);
    const guards = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) &&
      !Units.isNaval(u) && !Units.isSiege(u) && !u.tUnit && !u.tBld &&
      !(u.task && (u.task.type === 'raid' || u.task.type === 'move')));
    if (hot && !guards.length) return false;   // a hot field and no spears: nobody goes out
    const busy = u => u.tUnit || u.tBld || u.scouting || u.prospecting ||
      (u.task && u.task.type !== 'flee');
    const hands = S.units.filter(u => u.owner === 'A' && Units.isVillager(u) && !busy(u));
    /* THE SPARE HANDS SCALE WITH THE TOWN (the retention pass): two kept back
       for hammers is right for a village of eight and fatal for one of
       three — with the rule flat, a rival down to two hands sent NOBODY out,
       made no worked ground, could raise no farm, and starved with food at
       zero for the rest of the run. A small town keeps one; a starving one
       keeps none, because a hand at home with nothing to eat is not a spare. */
    const spare = (ai.res.food || 0) < 30 ? 0 : hands.length <= 3 ? 1 : this.WORK_SPARE;
    if (hands.length <= spare) return false;
    /* WHAT THE TOWN IS SHORT OF — the same reading the crew allocation uses,
       so the hands in the field and the hands at the stations are answering
       the same question. */
    const WANT = { food: 320, wood: 380, stone: 300 };
    const short = (r) => (WANT[r] - (ai.res[r] || 0)) / WANT[r];
    const order = ['wood', 'stone', 'food'].sort((a, b) => short(b) - short(a));
    const reach = this.aiLandReach();
    const cx = Bld.cx(tc), cy = Bld.cy(tc);
    const claimed = new Set();
    for (const u of S.units)
      if (u.owner === 'A' && u.task && u.task.type === 'gather')
        claimed.add(MapGen.idx(u.task.x, u.task.y));
    /* WITHIN A DAY'S WALK OF THE FIRE. Scanning the whole board sent
       woodcutters thirty tiles out into barbarian country after the "nearest"
       stand of whatever the town was shortest of — fifty villagers lost by day
       200 in a passive-player sim, which is the death spiral all over again.
       Worked ground is only worth having if the hands come home.
       …but a town with NO timber inside that walk must go further or do
       without wood, and without wood it builds nothing at all. So the ring
       WIDENS when the near country is bare: a longer, more dangerous walk,
       which is the bargain a real village makes when its woods run out. */
    const rings = this.safeRings();
    const pick = (R0, safeOnly) => {
      let best = null, bd = 1e9, bestRank = 99;
      const y0 = Math.max(1, (cy - R0) | 0), y1 = Math.min(CFG.H - 1, (cy + R0 + 1) | 0);
      const x0 = Math.max(1, (cx - R0) | 0), x1 = Math.min(CFG.W - 1, (cx + R0 + 1) | 0);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = MapGen.idx(x, y);
        const g = CFG.GATHER[S.map.terrain[i]];
        if (!g || !S.map.resAmount[i]) continue;
        if (claimed.has(i)) continue;
        if (this.campGround(x, y)) continue;          // never in a war band's yard
        if (this.deadGround(x, y)) continue;          // …nor where the last hands died
        if (Bld.foreignHome('A', x, y)) continue;     // …nor in the enemy's village
        if (safeOnly && !this.safeWork(x, y, rings)) continue;   // no spear to spare today
        const d = Math.hypot(x - cx, y - cy);
        if (d > R0) continue;
        // …and it has to be a tile a hand of ours can actually stand beside
        if (reach) {
          let side = false;
          for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
            if (MapGen.inB(x + ox, y + oy) && reach[MapGen.idx(x + ox, y + oy)]) { side = true; break; }
          if (!side) continue;
        }
        const rank = order.indexOf(g.res);
        if (rank < bestRank || (rank === bestRank && d < bd)) { bestRank = rank; bd = d; best = { x, y }; }
      }
      return best;
    };
    /* CALL THEM IN WHEN SOMETHING IS COMING. Working ground that lies outside
       the town is the whole point of the rule — and it is also how a workforce
       gets killed one hand at a time. A player answers that by garrisoning or
       by pulling people back; the chief had no notion of it at all, and paid
       43 villagers by day 200 for the privilege. A gatherer with a hostile
       inside WORK_FLEE of it downs tools and runs for the hall; the fields can
       wait, hands cannot be replaced for free. */
    for (const u of S.units) {
      if (u.owner !== 'A' || !Units.isVillager(u)) continue;
      if (!u.task || u.task.type !== 'gather') continue;
      const foe = Combat.nearestUnit(u.x, u.y, this.WORK_FLEE,
        // at PEACE a passing player soldier is a visitor, not a reason to
        // drop the basket and run (the militia's truce-leak lesson)
        o => (o.owner === 'P' && Units.isMilitary(o) && Combat.hostile('A', 'P')) ||
             (o.owner === 'R' && !Units.isTransport(o)));
      if (!foe) continue;
      u.task = { type: 'flee' }; u.tUnit = 0; u.tBld = 0;
      Units.setPath(u, tc.x, tc.y + Bld.size('tc'));
    }
    /* A PARTY THAT LEAVES THE CAMP TAKES A SPEAR — always, not only when the
       chief has noticed something. Bandits and wild animals are a standing
       condition of the open country, so the escort is priced into every trip
       that goes past what the town can cover: no spear free, no work beyond
       the rings, and the hand takes what it can get near home instead. Under
       an actual threat the bar is higher still — every party is escorted, safe
       ground or not, and with no soldiers at all the work stands down. */
    let sent = 0, far = 0, gi = 0;
    for (const u of hands) {
      if (hands.length - sent <= spare) break;   // never strip the town
      if (hot && gi >= guards.length) break;               // no spear to spare, no party goes out
      const spear = gi < guards.length;
      let best = pick(this.WORK_R, !spear);
      if (!best && spear) {
        /* ONE HAND AT A TIME GOES FAR. The wide ring is how a town with bare
           near country still gets its timber, but it is a long walk through
           country nobody is guarding — send the whole workforce down it and
           the losses are the old death spiral again (43 villagers by day 200,
           measured). One party out at a time bounds the bleed while the wood
           still comes home. */
        if (far >= 1) break;
        best = pick(this.WORK_R * 2.4);
        if (best) far++;
      }
      if (!best) break;
      if (!Units.assignGather(u, best.x, best.y)) continue;
      claimed.add(MapGen.idx(best.x, best.y));
      // …and the spear walks out with them, standing at the tile they work.
      // Its own acquire() takes anything that comes near, which is the whole
      // job: the hand keeps chopping while somebody else does the fighting.
      if ((hot || !this.safeWork(best.x, best.y, rings)) && guards[gi]) {
        const g = guards[gi];
        const post = MapGen.findNear(best.x, best.y, 3,
          (gx, gy) => Path.passable(gx, gy, 'A') && !Bld.at(gx, gy));
        if (post) {
          g.defend = false; g.tUnit = 0; g.tBld = 0;
          g.task = { type: 'move', x: post.x, y: post.y };
          g.anchor = { x: post.x + 0.5, y: post.y + 0.5 };
          Units.setPath(g, post.x, post.y);
          this.detail(g, 'escort', 2);     // re-issued every day the party is out
          gi++;
        }
      }
      sent++;
    }
    return sent > 0;
  },

  /* ---- PROSPECTING (tests/gold-mine.mjs) ----
     The chief stops looking at the map the day it finds the player's hall:
     searchTarget's whole job is finding THEM, and the scout retirement pass
     stands every scout down the moment the hall is known. Gold seams are
     scattered far from BOTH towns, so they simply were never seen — measured
     over four 260-day sims the rival had laid eyes on 0 of 5 seams in three of
     them, and plotMine can only ever pick a seam that is on `ai.seen`. So the
     richest income on the board was, in practice, the player's alone.

     A tribe that wants the map's gold goes LOOKING for it. One hand at a time,
     paced like the scout dispatches, only while there is nothing already in
     sight worth claiming, and never into a war band's yard. It stands down the
     moment a seam comes into view — the errand has a purpose, not a duration. */
  PROSPECT_LEGS: 8,
  prospectTarget(u) {
    const tc = Bld.tcOf('A'); if (!tc) return null;
    const seen = S.ai.seen || [];
    const reach = this.aiLandReach();
    let best = null, bs = -1e9;
    for (let t = 0; t < 140; t++) {
      const x = (G.rand() * CFG.W) | 0, y = (G.rand() * CFG.H) | 0;
      const i = MapGen.idx(x, y);
      if (!MapGen.onBoard(x, y) || seen[i] || !Path.passable(x, y, 'A')) continue;
      if (reach && !reach[i]) continue;              // ground no hand of ours can walk to
      if (this.campGround(x, y)) continue;           // a lone prospector is not sent into a camp
      if (this.deadGround(x, y)) continue;           // …nor across a killing field
      // FAR from home, but no further from the walker than it has to be: the
      // errand is to open new country, not to march a villager off the map
      const d = Math.hypot(x - tc.x, y - tc.y);
      const walk = Math.hypot(x - u.x, y - u.y);
      const s = d - walk * 0.55 + G.rand() * 4;
      if (s > bs) { bs = s; best = { x, y }; }
    }
    return best;
  },
  /* ---- THE EXPEDITION AGAINST THE WILDS (tests/raider-camps.mjs) ----
     A camp used to be a standing tax the chief could only route around:
     campGround denies it the surrounding country, its bands bleed the field
     parties, and nothing anywhere ever considered BURNING it — the diagnosed
     day-320 game lost nineteen works to the wilds and never once marched on a
     fire it had seen with its own eyes.

     The MOTIVE is measured, never assumed: works actually lost in the last
     fifteen days (S.workLost, the same ledger the barbarian ease reads), or a
     town already under the ease — and the PLAYER quiet, because a chief under
     real attack has a war already. Fog-honest: only camps its own eyes have
     seen (ai.seen), nearest first. The FORCE is the ordinary raid machinery
     wearing a different objective — task 'raid', lane 'purge', raidObj
     {type:'camp'} — so retreat-when-beaten, the roster bookkeeping and the
     stand-down all come for free; aiRaidSeek's camp branch does the marching
     and the burning. Burning a camp is permanent ground won: it is never
     remanned, and the wave muster filter stops counting it (both existing
     rules). purgeCd keeps a mauled expedition from being re-raised daily. */
  maybePurge(read) {
    const ai = S.ai, tc = Bld.tcOf('A'); if (!ai || !tc) return false;
    if (read && read.underThreat) return false;          // the town's own fight comes first
    if (ai.camp && ai.camp.strat) return false;          // a live siege plan owns the army
    if (ai.raidCd > 0 || (ai.purgeCd || 0) > S.day) return false;
    if (S.units.some(u => u.owner === 'A' && u.task && u.task.type === 'raid')) return false;
    const lost = ((S.workLost && S.workLost.A) || []).filter(d => S.day - d <= 15).length;
    /* …AND ITS DEAD COUNT TOO (tests/rival-geo.mjs). The trigger read only
       burned buildings, and a camp that kills from past its victims' sight
       burns nothing: it eats the hands, one at a time, for a hundred days.
       Two of ours fallen inside a fortnight (the ledger AI.noteDeath keeps)
       is the wilds bleeding the tribe as surely as two razed works. */
    const fallen = this.deadLately(15);
    if (lost < 2 && fallen.n < 2 && !G.barbEase('A')) return false;
    /* …and only a camp its foot can WALK to. Crow-flight nearest is not
       the nearest fire on a map with a lake in the middle: the column was
       sent at a camp across the water, the pathfinder handed back its
       best-effort route (which ends on the wrong shore), and eight spears
       stood at the player's doorstep until the raid broke off — then the
       cooldown re-raised the same dead march. A tile beside the fire must
       lie on the chief's own land reach. */
    const reach = this.aiLandReach();
    const walkable = (b) => {
      if (!reach) return false;
      const sz = Bld.size(b);
      for (let dy = -1; dy <= sz; dy++) for (let dx = -1; dx <= sz; dx++) {
        const x = b.x + dx, y = b.y + dy;
        if (MapGen.inB(x, y) && reach[MapGen.idx(x, y)]) return true;
      }
      return false;
    };
    const seen = ai.seen; let camp = null, cd = 1e9;
    for (const b of S.buildings) {
      if (b.key !== 'raidercamp' || b.owner !== 'R') continue;
      if (!seen || !seen[MapGen.idx(b.x, b.y)]) continue;
      if (!walkable(b)) continue;
      const d = Math.hypot(Bld.cx(b) - Bld.cx(tc), Bld.cy(b) - Bld.cy(tc));
      if (d < cd) { cd = d; camp = b; }
    }
    const host = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) &&
      !Units.isNaval(u) && !Units.isSiege(u) && u.kind !== 'siegetower' &&
      !u.tUnit && !u.tBld && !(u.task && u.task.type) && !this.onDetail(u));
    if (!camp) {
      /* NO FIRE IN SIGHT, AND STILL THEY DIE: the killers stand past
         anything the tribe has seen. An armed SWEEP walks to where the last
         of ours fell and stands there a few days — a detail, not a raid: it
         fights what comes at it and, being there, SEES what lives beyond
         (the camp enters ai.seen through the ordinary vision pass, and the
         next purge has a fire to march on). */
      if (fallen.n < 2 || !fallen.at || host.length < 4) return false;
      const at = fallen.at;
      if (!reach || !reach[MapGen.idx(at.x, at.y)]) return false;
      host.sort((a, b2) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b2.x - at.x, b2.y - at.y));
      for (const u of host.slice(0, Math.min(5, host.length - 1))) {
        u.task = { type: 'move', x: at.x, y: at.y }; u.anchor = { x: at.x + 0.5, y: at.y + 0.5 };
        Units.setPath(u, at.x, at.y); this.detail(u, 'sweep', 3);
      }
      ai.purgeCd = S.day + 8;
      return true;
    }
    if (host.length < 6) return false;                   // enough spears to beat a tended fire AND walk home
    host.sort((a, b2) => Math.hypot(a.x - camp.x, a.y - camp.y) - Math.hypot(b2.x - camp.x, b2.y - camp.y));
    const party = host.slice(0, Math.min(8, host.length));
    for (const u of party) {
      u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.probe = false; u.defend = false;
      u.raidLane = 'purge'; u.raidObj = { type: 'camp', id: camp.id, x: camp.x, y: camp.y };
    }
    ai.raidObj = { type: 'camp', id: camp.id, x: camp.x, y: camp.y };
    ai.raidLane = 'purge'; ai.raidN = party.length; ai.raidDay = S.day; ai.raidExt = 0;
    ai.raidFoeBld = Bld.list('P').length;
    ai.raidCd = 6; ai.purgeCd = S.day + 20;
    G.foeNote('⚔ The rival tribe marches on a barbarian camp — the wilds have bled it enough!');
    return true;
  },

  maybeProspect(read) {
    const ai = S.ai; if (!ai) return false;
    const GS = CFG.GOLD_SEAMS || {};
    if (S.day < (GS.aiDay || 40)) return false;
    if (!Bld.tcOf('A')) return false;
    const sendOn = (u) => {
      const dst = this.prospectTarget(u);
      if (!dst) return false;
      u.tUnit = 0; u.militia = false;
      u.task = { type: 'move', x: dst.x, y: dst.y };
      u.anchor = { x: dst.x + 0.5, y: dst.y + 0.5 };
      Units.setPath(u, dst.x, dst.y);
      u.prospecting = true;
      u.scoutLegs = (u.scoutLegs || 0) + 1;
      return true;
    };
    // …and standing down only drops the WALK. maybeMine runs first and may well
    // have put this very hand on the seam it just found (it is the nearest one
    // to it, being stood right there) — clearing its task outright would cancel
    // the claim the errand existed to make.
    const standDown = (u) => {
      if (u) { u.prospecting = false; if (u.task && u.task.type === 'move') u.task = null; }
      ai.prospectId = 0;
    };
    // a seam already in sight is the end of the errand — the hand goes home and
    // maybeMine claims it in the ordinary way
    const inSight = !!this.plotMine();
    const walker = ai.prospectId ? S.units.find(x => x.id === ai.prospectId) : null;
    if (ai.prospectId && !walker) { ai.prospectId = 0; ai.prospectFail = (ai.prospectFail || 0) + 1; }
    if (walker) {
      if (inSight || (walker.scoutLegs || 0) >= this.PROSPECT_LEGS) { standDown(walker); return false; }
      if (walker.task && walker.task.type === 'move') return true;    // still walking its leg
      // ANY OTHER ORDER means somebody else has claimed this hand (a seam claim,
      // a building site, the militia) — the errand is over, and it is emphatically
      // NOT a cue to overwrite that order with another leg
      if (walker.task) { standDown(walker); return false; }
      if (!sendOn(walker)) standDown(walker);                          // leg done — walk on
      return true;
    }
    if (inSight) return false;
    if (read && read.underThreat) return false;
    // PACED, and a road that eats prospectors is walked less often
    const gap = 10 + Math.min(4, ai.prospectFail || 0) * 8;
    if (S.day - (ai.prospectDay == null ? -99 : ai.prospectDay) < gap) return false;
    // WHO CAN BE SPARED: a horse first (the born scout), then a spare spear,
    // and only then a villager the fields can do without
    const busy = u => u.tUnit || u.tBld || u.scouting || u.prospecting ||
      (u.task && (u.task.type === 'raid' || u.task.type === 'move' ||
                  u.task.type === 'build' || u.task.type === 'claim'));
    const spare = S.units.filter(u => u.owner === 'A' && !Units.isNaval(u) && !busy(u));
    const soldiers = spare.filter(u => Units.isMilitary(u) && !Units.isSiege(u) && u.kind !== 'siegetower');
    const hands = spare.filter(u => Units.isVillager(u));
    const pick = soldiers.find(u => u.kind === 'rider' || u.kind === 'horsearcher')
      || (soldiers.length > 2 ? soldiers[0] : null)
      || (hands.length >= 4 ? hands[hands.length - 1] : null);
    if (!pick) return false;
    pick.scoutLegs = 0;
    if (!sendOn(pick)) return false;
    ai.prospectId = pick.id;
    ai.prospectDay = S.day;
    return true;
  },

  // a far, still-unexplored tile to probe toward (never reads the player's spot)
  scoutTarget() {
    const tc = Bld.tcOf('A'); if (!tc) return null;
    const seen = S.ai.seen || [];
    let best = null, bs = -1;
    for (let t = 0; t < 60; t++) {
      const x = (G.rand() * CFG.W) | 0, y = (G.rand() * CFG.H) | 0;
      if (seen[MapGen.idx(x, y)] || !Path.passable(x, y, 'A')) continue;
      const d = Math.hypot(x - tc.x, y - tc.y);
      if (d > bs) { bs = d; best = { x, y }; }
    }
    return best;
  },

  // where to sweep toward when hunting for a player we've never located. First
  // choice: the farthest REACHABLE-but-unexplored tile — real new ground the
  // column can actually march to (a reachable-but-hidden enemy is found there).
  // If the whole reachable region is already explored, the enemy is walled off
  // or across water: a strong, blind chief stops circling and commits to the
  // player's stronghold, and breachStall carves a path to it on the way in.
  /* WHERE TO LOOK NEXT. A search party needs a target that is (a) real ground
     it can walk to, (b) somewhere it hasn't already looked, and (c) not where
     the OTHER scout is already headed — two riders combing the same meadow is
     one wasted rider. When we've been attacked, the bearing the attackers came
     from is the best lead we have: they walked here from somewhere, so the
     search leans that way instead of spiralling at random. */
  searchTarget(forUnit) {
    const ai = S.ai, tc = Bld.tcOf('A'); if (!tc) return null;
    const seen = ai.seen || [];
    /* THE GROUND THIS SCOUT CAN ACTUALLY WALK (tests/rival-geo.mjs). The
       flood used to be the owner-blind Path.reachFrom from ONE tile below the
       hall: the rival's own gate was a wall to it, and that one tile is
       ground the town is allowed to build on — measured solid (a tower, a
       workshop) in three games of four from day 60 on, where the flood came
       back null, the reach filter below was skipped, and scouts were sent at
       ground no foot could reach. scoutReach is the chief's own passability
       from the whole doorstep — or, for a scout put ashore on another land
       mass, from where that scout stands. */
    const reach = this.scoutReach(forUnit);
    const abroad = this.offHome(forUnit);
    const cx = abroad ? forUnit.x : Bld.cx(tc), cy = abroad ? forUnit.y : Bld.cy(tc);
    // where other search parties are already headed — don't double up
    const taken = [];
    for (const id of (ai.scouts || [])) {
      if (forUnit && id === forUnit.id) continue;
      const u = S.units.find(x => x.id === id);
      if (u && u.task && u.task.type === 'move') taken.push({ x: u.task.x, y: u.task.y });
    }
    // the bearing trouble keeps arriving from (Layer-5 memory)
    const hf = (ai.memory && ai.memory.hitFlank) || null;
    let best = null, bs = -1e9;
    const consider = (x, y) => {
      const i = MapGen.idx(x, y);
      if (seen[i]) return;                                   // already looked here
      if (reach && !reach[i]) return;                        // can't walk there
      if (!Path.passable(x, y, 'A')) return;
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
      let s = d;                                             // far ground first — the enemy isn't next door
      if (hf) s += ((dx / d) * hf.x + (dy / d) * hf.y) * 26;  // …and lean into the bearing they hit us from
      for (const t of taken) s -= Math.max(0, 22 - Math.hypot(x - t.x, y - t.y)) * 2.2;
      if (s > bs) { bs = s; best = { x, y }; }
    };
    for (let y = 1; y < CFG.H - 1; y += 2) for (let x = 1; x < CFG.W - 1; x += 2) consider(x, y);
    if (best) return best;
    // every tile this scout can walk to is already seen — the enemy is across
    // water or behind ground only a sapper opens. That is AI.geo's business
    // (the sea search, the crossing enablers), not a column's.
    return abroad ? null : this.huntTarget();
  },
  // is this land unit standing on ground the town cannot walk to? (put ashore
  // by a hull, or cut off since)
  offHome(u) {
    if (!u || Units.isNaval(u)) return false;
    const home = this.aiLandReach();
    return !!home && !home[MapGen.idx(u.x | 0, u.y | 0)];
  },

  // the ground a search party can walk: the town's own reach, or — for a
  // scout standing on another land mass (put ashore by a hull) — its own
  scoutReach(u) {
    const home = this.aiLandReach();
    if (!u || !home) return home;
    const i = MapGen.idx(u.x | 0, u.y | 0);
    if (home[i]) return home;
    return this._reachA(u.x | 0, u.y | 0, false, -1);
  },

  /* WHERE THE BLIND COLUMN MARCHES: the farthest ground it can WALK to and
     has not yet seen — and nothing else. It used to end, once every walkable
     tile was seen, on `Bld.tcOf('P')`: the player's TRUE hall, read straight
     through the fog (measured: 38 of 39 hunt calls on one island game, 175 of
     175 on another, with knownTC null the whole time). Besides being the one
     thing the chief may never do, it defeated itself — the column marched at
     a point across the water, stalled on its own shore and stood inside its
     own ring, which is the "army idling at its gate" of a real game. With
     nothing left to walk to it now answers null: the land search is OVER,
     and AI.geo's read (home explored, more world beyond the water) hands the
     problem to the fleet (tests/rival-geo.mjs). */
  huntTarget() {
    const ai = S.ai, tc = Bld.tcOf('A'); if (!tc) return null;
    const seen = ai.seen || [];
    const reach = this.aiLandReach();
    let best = null, bs = -1;
    if (reach) {
      for (let i = 0; i < reach.length; i++) {
        if (!reach[i] || seen[i]) continue;
        const x = i % CFG.W, y = (i / CFG.W) | 0;
        const d = Math.hypot(x - tc.x, y - tc.y);
        if (d > bs) { bs = d; best = { x, y }; }
      }
    }
    return best;                                 // reachable frontier, or null: nothing left to walk to
  },

  assess() {
    const ai = S.ai;
    this.updateVision();
    const tc = Bld.tcOf('A');
    const kb = ai.knownB || {};
    const knownTC = this.knownPlayerTC();
    /* THE ANCHOR (tests/rival-strength.mjs): the enemy is where their
       BUILDINGS are — ANY of them. knownTC used to gate the entire offensive
       half of this file, and a real day-171 save showed why that was absurd:
       the chief REMEMBERED nine player buildings — two of them towers less
       than four tiles from the player's hall — and still reported "never
       found them", because none of the nine was the 2x2 hall tile itself.
       The anchor is the remembered player building nearest the cluster's own
       centroid, so it stands INSIDE their town by construction and is
       fog-honest by construction (ai.knownB is the chief's own memory). The
       hall, once genuinely seen, still outranks it — and everything that
       must see the hall itself (stormTheHall) still asks for knownTC. */
    const known = [];
    for (const key in kb) { const b = kb[key]; if (b.owner === 'P') known.push(b); }
    let anchor = knownTC ? { x: knownTC.x, y: knownTC.y, seen: knownTC.seen || 0 } : null;
    if (!anchor && known.length) {
      let sx = 0, sy = 0, seen = 0;
      for (const b of known) { sx += b.x; sy += b.y; seen = Math.max(seen, b.seen || 0); }
      const kcx = sx / known.length, kcy = sy / known.length;
      let bestB = known[0], bd = 1e9;
      for (const b of known) { const d = Math.hypot(b.x - kcx, b.y - kcy); if (d < bd) { bd = d; bestB = b; } }
      anchor = { x: bestB.x, y: bestB.y, seen, est: true };
    }
    const pcx = anchor ? anchor.x + 1 : CFG.W / 2;
    const pcy = anchor ? anchor.y + 1 : CFG.H / 2;
    const prevFoe = (ai.read && ai.read.foePower) || 0;
    const myPower = this.power('A');

    // --- player military we can SEE right now (fog-limited) ---
    let foePower = 0, foeHome = 0, foeAway = 0, foeCav = 0, foeArch = 0, foeSiege = 0, foeMelee = 0;
    for (const u of S.units) {
      if (u.owner !== 'P' || !Units.isMilitary(u) || Units.isNaval(u) || !this.canSee(u)) continue;
      foePower += (u.kind === 'elite' || u.kind === 'lancer' || u.kind === 'marksman' ||
        u.kind === 'catapult' || u.kind === 'ballista') ? 2 : 1;
      if (anchor && Math.hypot(u.x - pcx, u.y - pcy) <= 12) foeHome++; else foeAway++;
      const k = u.kind;
      if (k === 'rider' || k === 'horsearcher' || k === 'lancer') foeCav++;
      else if (k === 'archer' || k === 'longbow' || k === 'marksman') foeArch++;
      else if (Units.isSiege(u) || k === 'ballista') foeSiege++;
      else foeMelee++;
    }

    // --- player buildings we REMEMBER: defenses, weak flank, economy estimate.
    //     Fortifications are counted around the ANCHOR, not the hall: a wall
    //     is a wall wherever their hall turns out to be, and counting only
    //     what stood within 14 of a knownTC that was usually null is exactly
    //     why the chief never once trained an engine (12/12 surveyed seeds) ---
    let foeWall = 0, foeTower = 0, weakFlank = null, foeEconEst = 0;
    for (const b of known) {
      foeEconEst += (this.VIS_EST[b.key] || 12) * (b.level || 1);
      if (anchor && Math.hypot(b.x - anchor.x, b.y - anchor.y) <= 14) {
        if (b.key === 'wall' || b.key === 'gate') foeWall++;
        else if (b.key === 'tower') foeTower += (CFG.BUILDINGS.tower.levels[(b.level || 1) - 1].atk) || 0;
      }
    }
    if (anchor) {
      let worst = 1e9;
      for (let a = 0; a < 8; a++) {
        const ang = a / 8 * Math.PI * 2, dx = Math.cos(ang), dy = Math.sin(ang);
        let def = 0;
        for (const b of known) {
          if (b.key !== 'wall' && b.key !== 'gate' && b.key !== 'tower') continue;
          const bx = (b.x + 0.5) - pcx, by = (b.y + 0.5) - pcy, dist = Math.hypot(bx, by);
          if (dist < 2 || dist > 12) continue;
          if ((bx * dx + by * dy) / dist > 0.45) def += b.key === 'tower' ? 2 : 1;
        }
        if (def < worst) { worst = def; weakFlank = { x: Math.round(pcx + dx * 8), y: Math.round(pcy + dy * 8), dx, dy, def }; }
      }
    }

    // --- exposure: remembered undefended workplaces + VISIBLE isolated gatherers ---
    const exposed = [];
    const knownTowers = known.filter(b => b.key === 'tower');
    const guarded = (x, y) => knownTowers.some(t => Math.hypot(t.x + 0.5 - x, t.y + 0.5 - y) <= 6);
    for (const b of known) {
      if (!(b.key === 'farm' || b.key === 'lodge' || b.key === 'lumber' || b.key === 'quarry')) continue;
      if (!guarded(b.x + 0.5, b.y + 0.5)) exposed.push({ x: b.x + 0.5, y: b.y + 0.5, kind: b.key, bld: true });
    }
    for (const u of S.units) {
      if (u.owner !== 'P' || !Units.isVillager(u) || !this.canSee(u)) continue;
      if (anchor && Math.hypot(u.x - pcx, u.y - pcy) < 8) continue;
      if (S.units.some(s => s.owner === 'P' && Units.isMilitary(s) && this.canSee(s) && Math.hypot(s.x - u.x, s.y - u.y) < 6)) continue;
      exposed.push({ x: u.x, y: u.y, id: u.id, kind: 'villager', villager: true });
    }

    // --- threat at my own hall — I can always see my own ground ---
    let threat = 0;
    if (tc) {
      const mcx = Bld.cx(tc), mcy = Bld.cy(tc);
      for (const u of S.units) {
        if (Units.isNaval(u) || Math.hypot(u.x - mcx, u.y - mcy) > 11) continue;
        // a player soldier only counts as a THREAT when the tribes are at war
        // — at peace it must not flip the chief to DEFEND and stall the race
        if ((u.owner === 'P' && Units.isMilitary(u) && Combat.hostile('A', 'P')) ||
            (u.owner === 'R' && !Units.isTransport(u)))
          threat += (u.kind === 'elite' || u.kind === 'lancer' || u.kind === 'brute') ? 2 : 1;
      }
    }

    const myEcon = this.econOf(ai.res);
    const myBld = Bld.list('A').length;
    const underCon = Bld.list('A').filter(b => !Bld.done(b)).length;
    ai.peakBld = Math.max(ai.peakBld || 0, myBld);

    // --- MY OWN terrain: how many open seams does my town still have, and how
    //     wide is the main one? Fewer/narrower seams = terrain is doing the
    //     walling; the chief only needs to close what's left (see maybeWalls) ---
    const homeGaps = tc ? this.perimeterGaps(Bld.cx(tc) | 0, Bld.cy(tc) | 0, 5) : [];
    const homeExposed = homeGaps.reduce((s, g) => s + g.width, 0);

    // a vulnerability window is only real if we've FOUND the player and can
    // see their home is thin (or their gatherers are out unguarded)
    const foeVuln = !!anchor && ((foePower >= 2 && foeHome * 1.5 < foePower) || exposed.length >= 2);
    // STRIKE WINDOW — timing, read off genuine scouting: intel on the town is
    // fresh AND the army we can SEE is away from home (or home stands nearly
    // empty while their soldiers are known to exist elsewhere). A human hits
    // you the moment your army marches out; now so does the chief. Fog-honest:
    // every term below comes from units currently visible to its own eyes.
    const kFresh = !!anchor && S.day - (anchor.seen || 0) <= 6;
    const strikeWindow = kFresh && foePower >= 2 &&
      (foeAway >= foeHome + 3 || (foeHome === 0 && foeAway >= 2));

    // A SIEGE TRAIN, ONCE SEEN, IS KNOWN (the day-217 save): foeSiegeSeen is
    // this-frame vision, so a catapult that rolled behind a hill un-counted
    // itself and every fortification utility relaxed the same day. Engines
    // don't evaporate — remember the sighting for 30 days, fog-honestly (the
    // memory is of something its own eyes saw).
    if (foeSiege > 0) (ai.memory = ai.memory || {}).siegeSeen = S.day;

    /* --- THE SEA THREAT, read separately. Hulls are excluded from every
       land-power number on purpose (they cannot take ground) — but a SEEN
       armed player hull, or worse a TRANSPORT (an invasion in a box), is a
       fact the coast has to answer: fighting hulls at the yard, hulls on
       Defend off the dock. Fog-honest (canSee only), remembered the same
       GUN_MEMORY days a shore battery is, so a sail that ducks into the fog
       does not un-happen daily. Fishing boats are food, not threat. --- */
    let navalSeen = 0;
    for (const u of S.units) {
      if (u.owner !== 'P' || !Units.isNaval(u) || u.kind === 'fishboat' || !this.canSee(u)) continue;
      navalSeen++;
    }
    if (navalSeen > 0) {
      (ai.memory = ai.memory || {}).navalSeen = S.day;
      ai.memory.navalN = navalSeen;
    }
    const navalThreat =
      !!(ai.memory && ai.memory.navalSeen != null && S.day - ai.memory.navalSeen <= this.GUN_MEMORY);

    ai.read = {
      day: S.day,
      knownTC: knownTC ? { x: knownTC.x, y: knownTC.y, seen: knownTC.seen } : null, scouted: !!knownTC,
      anchor: anchor ? { x: anchor.x, y: anchor.y, seen: anchor.seen || 0, est: !!anchor.est } : null,
      myPower, foePower, powerRatio: myPower / Math.max(1, foePower),
      foeTrend: foePower > prevFoe + 1 ? 1 : foePower < prevFoe - 1 ? -1 : 0,
      foeHome, foeAway, foeVuln, strikeWindow,
      foeWall, foeTower, weakFlank,
      foeCav, foeArch, foeSiege, foeMelee,
      foeCavHeavy: foeCav >= 2 && foeCav >= foeArch && foeCav >= foeMelee,
      foeArchHeavy: foeArch >= 2 && foeArch > foeCav && foeArch >= foeMelee,
      foeSiegeSeen: foeSiege > 0,
      foeSiegeKnown: foeSiege > 0 ||
        !!(ai.memory && ai.memory.siegeSeen != null && S.day - ai.memory.siegeSeen <= 30),
      exposed, softCount: exposed.length,
      myEcon, foeEcon: foeEconEst, econEdge: myEcon - foeEconEst,
      myBld, foeBld: known.length, underCon,
      aheadPower: myPower - foePower, aheadTempo: myBld - known.length,
      threat, underThreat: threat >= 3,
      navalThreat, navalSeen,
      homeGapCount: homeGaps.length, homeGapWidest: homeGaps[0] ? homeGaps[0].width : 0, homeExposed,
      sacked: ai.peakBld >= 5 && myBld < ai.peakBld * 0.5,
    };
    if (window.DEBUG_AI) this._drawRead();
    return ai.read;
  },

  /* ===================================================================
     LAYER 2 — STRATEGIC POSTURE.  The card is the tribe's PERSONALITY;
     posture is its CURRENT PLAN, chosen from the read and allowed to
     change as the game turns. Each persona has a game-plan: a preferred
     posture arc (its identity played well) and an aggression appetite.
     The read can override the arc when the board demands (a boom chief
     getting rushed drops to DEFEND). Hysteresis (minimum dwell times)
     makes the chief COMMIT to a plan instead of flip-flopping.

       EXPAND      — boom economy, minimal army (safe + behind on econ)
       CONSOLIDATE — build army + defenses toward a target (default)
       PRESSURE    — harass exposed targets, deny expansion, retreat
       PUSH        — mass a force and commit to end it
       DEFEND      — rally, wall the flank, turtle (behind / under threat)
       REBUILD     — recover after a sacking
     =================================================================== */
  PLANS: {
    homesteader: { aggression: 0.30, win: 'economy',   arc: [[0, 'EXPAND'], [50, 'CONSOLIDATE'], [120, 'PUSH']] },
    warlord:     { aggression: 0.92, win: 'military',   arc: [[0, 'CONSOLIDATE'], [16, 'PRESSURE'], [38, 'PUSH']] },
    horselord:   { aggression: 0.72, win: 'attrition', harass: true, arc: [[0, 'CONSOLIDATE'], [18, 'PRESSURE']] },
    mariner:     { aggression: 0.52, win: 'naval',      arc: [[0, 'CONSOLIDATE'], [55, 'PRESSURE']] },
    mason:       { aggression: 0.38, win: 'defense',    arc: [[0, 'DEFEND'], [38, 'CONSOLIDATE'], [85, 'PUSH']] },
    forager:     { aggression: 0.48, win: 'timing',     arc: [[0, 'EXPAND'], [38, 'CONSOLIDATE'], [78, 'PUSH']] },
  },
  plan() { return this.PLANS[S.ai && S.ai.persona] || this.PLANS.homesteader; },
  arcPosture(pl, day) { let p = pl.arc[0][1]; for (const [d, post] of pl.arc) if (day >= d) p = post; return p; },

  /* CREATIVITY dial (0..1) — how much the chief varies its execution: feints,
     split forces, unexpected timing, opportunistic plays. Derived from the
     persona (aggressive/harassing chiefs are craftier) and SCALED BY DIFFICULTY
     (Calm plays it straighter, Hard is unpredictable). All variation it drives
     stays inside tactically-sound bounds — this makes behaviour hard to memorise,
     never self-defeating. */
  creativity() {
    const pl = this.plan(), m = G.modeCfg();
    let c = 0.22 + pl.aggression * 0.42 + (pl.harass ? 0.16 : 0);
    c *= 0.55 + 0.5 * (m.aiAggro || 1);   // difficulty: Calm ~0.83×, Hard ~1.15×
    return Math.max(0.05, Math.min(1, c));
  },
  DWELL: { DEFEND: 3, REBUILD: 4, PUSH: 5, PRESSURE: 5, CONSOLIDATE: 6, EXPAND: 7 },

  // soldiers standing near my own hall (my ability to hold a defense)
  _homeGuard() {
    const tc = Bld.tcOf('A'); if (!tc) return 0;
    const cx = Bld.cx(tc), cy = Bld.cy(tc); let g = 0;
    for (const u of S.units)
      if (u.owner === 'A' && Units.isMilitary(u) && !Units.isNaval(u) && Math.hypot(u.x - cx, u.y - cy) <= 11)
        g += (u.kind === 'elite' || u.kind === 'lancer' || u.kind === 'marksman') ? 2 : 1;
    return g;
  },

  choosePosture() {
    const ai = S.ai, r = ai.read, pl = this.plan(), m = G.modeCfg();
    /* THE CALM TRUCE (tests/calm-peace.mjs): a chief at peace never postures
       for war. It rebuilds if sacked, digs in if something is at its hall
       (barbarians are outside the truce and still come), and otherwise
       EXPANDS — all of its appetite goes into the homestead and the wonder
       race. PUSH/PRESSURE are unreachable until the player breaks the peace. */
    if (S.peace) {
      ai.posture = r.sacked ? 'REBUILD'
        : (r.underThreat && r.threat > this._homeGuard()) ? 'DEFEND' : 'EXPAND';
      ai.postureSince = ai.postureSince || S.day;
      return ai.posture;
    }
    // difficulty is APPETITE, not decision quality: it scales how readily the
    // chief commits, never whether it reads the board (which it always does)
    const app = m.aiAggro || 1;
    const aggro = Math.min(1.25, pl.aggression * (0.5 + 0.6 * app));
    let want = this.arcPosture(pl, S.day);          // the persona's game-plan by default
    // --- the read overrides the plan when the board demands ---
    if (r.sacked) want = 'REBUILD';
    else if (r.underThreat && r.threat > this._homeGuard()) want = 'DEFEND';
    else if (r.foeVuln && r.myPower >= 3 && r.powerRatio >= 1.05 - aggro * 0.35)
      want = aggro >= 0.6 ? 'PUSH' : 'PRESSURE';     // a real opening — take it
    else if (r.powerRatio >= 1.7 / app && r.myPower >= 4) want = 'PUSH';   // ahead enough to end it
    else if (r.powerRatio < 0.65 && r.foePower >= 4) want = 'DEFEND'; // clearly behind, dig in
    else if (r.econEdge < -180 && r.threat === 0 && !r.foeVuln && pl.win === 'economy') want = 'EXPAND';
    // you cannot commit to an attack on a town you have not FOUND: with no
    // known enemy home, an attack plan falls back to massing (CONSOLIDATE)
    // while the scouts go looking. DEFEND still holds against what's on us.
    // …but a KNOWN CLUSTER will do once the war is provably stuck — a chief
    // that has watched its hunt columns die at the same waterline for weeks
    // you cannot commit to an attack with NOTHING found — but any known
    // enemy building anchors the war now (read.anchor), so this fallback
    // only holds while the map is genuinely dark
    if (!r.anchor && (want === 'PUSH' || want === 'PRESSURE')) want = 'CONSOLIDATE';
    // --- hysteresis: commit to a plan unless an emergency forces a change ---
    const emergency = (want === 'DEFEND' && r.underThreat) || want === 'REBUILD';
    if (!ai.posture) { ai.posture = want; ai.postureSince = S.day; }
    else if (want !== ai.posture &&
             (emergency || (S.day - (ai.postureSince || 0)) >= (this.DWELL[ai.posture] || 6))) {
      ai.posture = want; ai.postureSince = S.day;
    }
    return ai.posture;
  },

  /* ===================================================================
     LAYER 3 — UTILITY-SCORED ACTIONS.  The old daily pipeline ran ~10
     construction rules in a FIXED ORDER, each firing on a hard edge —
     which read as mechanical. Now the chief enumerates candidate actions
     and scores each as f(posture × read × persona × resources × timing),
     then spends the day on the best. The old safety nets aren't
     pre-empting steps anymore — they're just very high-utility candidates
     that COMPOSE. Utilities are continuous, so behavior shifts smoothly.
     =================================================================== */
  /* THE TRAINING LINES ARE READ OFF THE CONFIG (tests/ai-coverage.mjs). Which
     hall trains a unit, a hall's basic rank and its top one used to be four
     hand-kept tables here (HALL_OF, BASIC, ADV, VET) — so a unit added to a
     hall's `train` list in CFG.BUILDINGS was a unit the chief could never
     roll, drill up to or fall back from until somebody remembered this
     file. They are derived now: a hall's BASIC rank is its first unit with
     no level gate, its TOP rank the one with the highest `reqLevel`, and
     the WAR halls are the ones that train only soldiers who march. */
  lines() {
    const c = this._linesC;
    if (c && c.src === CFG.BUILDINGS) return c;
    const hallOf = {}, basic = {}, top = {}, adv = {}, war = [];
    for (const bk in CFG.BUILDINGS) {
      const tr = CFG.BUILDINGS[bk].train; if (!tr) continue;
      let b = null, t = null, tl = -1, soldiers = true;
      for (const uk in tr) {
        hallOf[uk] = bk;
        const rl = tr[uk].reqLevel || 1;
        if (rl <= 1 && !b) b = uk;
        if (rl > tl) { tl = rl; t = uk; }
        const u = { kind: uk };
        if (!CFG.UNITS[uk] || !Units.isMilitary(u) || Units.isSiege(u) || Units.isNaval(u)) soldiers = false;
      }
      basic[bk] = b; top[bk] = t;
      if (soldiers) { war.push(bk); if (b && t && b !== t) adv[b] = t; }
    }
    return (this._linesC = { src: CFG.BUILDINGS, hallOf, basic, top, adv, war });
  },
  get HALL_OF() { return this.lines().hallOf; },

  // re-weight the army mix toward the hard counters the read calls for
  counterMix(mix, read) {
    // counters key off BOTH the current sighting AND the persistent read of what
    // the player keeps massing (memory) — so the chief counter-builds on the
    // trend, not a single lucky glimpse
    const cav = read.foeCavHeavy || read.foeMassed === 'cav';
    const arch = read.foeArchHeavy || read.foeMassed === 'arch';
    const siege = read.foeSiegeSeen || read.foeMassed === 'siege';
    const out = mix.map(([k, w]) => {
      let x = w;
      if (cav && (k === 'defender' || k === 'archer' || k === 'longbow' || k === 'elite')) x *= 1.9;
      if (arch && (k === 'rider' || k === 'horsearcher' || k === 'lancer')) x *= 1.9;
      if (siege && (k === 'rider' || k === 'horsearcher' || k === 'lancer')) x *= 1.4;
      // …and bows to man the walls the siege read is about to raise — arrows
      // over a parapet are what make the stone cost the attacker something
      if (siege && (k === 'archer' || k === 'longbow' || k === 'marksman')) x *= 1.5;
      return [k, x];
    });
    const tot = out.reduce((a, [, w]) => a + w, 0) || 1;
    return out.map(([k, w]) => [k, w / tot]);
  },

  /* LAYER 5 — LEARN & ADAPT within the match. Folds fresh observations into a
     decaying memory so the chief gets harder to read the longer you play:
       · hitFlank  — the direction the player keeps attacking FROM (reinforce it:
                     towerSpot and maybeWalls bias toward this flank)
       · foeMassed — what the player keeps fielding, over time (counterMix keys
                     off the trend, not one sighting)
       · foeRush   — got hit at home early → a rusher, so fortify sooner
     laneDef / wallStop (Layer 4) already adapt the OFFENSE; this adapts defence
     and production. Everything decays, so stale reads fade. */
  learn(read) {
    const ai = S.ai, tc = Bld.tcOf('A'), mem = ai.memory || (ai.memory = {});
    if (!mem.hitDir) mem.hitDir = {};
    if (!mem.comp) mem.comp = { cav: 0, arch: 0, melee: 0, siege: 0 };
    // where are we being hit? use the last alarm, else the closest hostile at home
    if (tc) {
      const cx = Bld.cx(tc), cy = Bld.cy(tc);
      let src = (ai.alarm && S.day - ai.alarm.day <= 2) ? { x: ai.alarm.x + 0.5, y: ai.alarm.y + 0.5 } : null;
      // peace-gated: a rider trotting past at peace is not "where we are hit"
      if (!src) { let bd = 11; for (const u of S.units) { if (!(u.owner === 'P' && Units.isMilitary(u) && Combat.hostile('A', 'P')) || Units.isNaval(u)) continue; const d = Math.hypot(u.x - cx, u.y - cy); if (d < bd) { bd = d; src = { x: u.x, y: u.y }; } } }
      if (src) {
        const ddx = src.x - cx, ddy = src.y - cy;   // zero out near-axis components so a due-E hit reads {1,0}, not {1,1}
        const dx = Math.abs(ddx) < 1 ? 0 : Math.sign(ddx), dy = Math.abs(ddy) < 1 ? 0 : Math.sign(ddy);
        if (dx || dy) mem.hitDir[dx + ',' + dy] = Math.min(10, (mem.hitDir[dx + ',' + dy] || 0) + 1);
        if (S.day <= 35) mem.foeRush = true;   // attacked at home early → a rusher
      }
    }
    let bk = null, bw = 0.8;
    for (const k in mem.hitDir) { mem.hitDir[k] *= 0.93; if (mem.hitDir[k] > bw) { bw = mem.hitDir[k]; bk = k; } if (mem.hitDir[k] < 0.2) delete mem.hitDir[k]; }
    mem.hitFlank = bk ? { x: +bk.split(',')[0], y: +bk.split(',')[1] } : null;
    // what is the player massing? decaying tally of the seen composition
    mem.comp.cav = mem.comp.cav * 0.9 + read.foeCav;
    mem.comp.arch = mem.comp.arch * 0.9 + read.foeArch;
    mem.comp.melee = mem.comp.melee * 0.9 + read.foeMelee;
    mem.comp.siege = mem.comp.siege * 0.9 + read.foeSiege;
    const dom = Object.entries(mem.comp).sort((a, b) => b[1] - a[1])[0];
    mem.foeMassed = dom && dom[1] >= 1.5 ? dom[0] : null;
    read.foeMassed = mem.foeMassed;   // expose to counterMix / bestBuild this day
    read.foeRush = !!mem.foeRush;
  },

  // the standing-army target, shaped by difficulty AND posture appetite
  armyWant(m, post) {
    // the cap climbs one spear every aiRampDays past day 60. EVERY mode
    // declares it (Moderate 18, the others 12) — it used to be read here
    // with a `|| 12` that no mode ever overrode, so the gentler Moderate
    // ramp this comment promised silently did not exist.
    const cap = Math.min(Math.round((m.aiArmyCap || 8) * 2.5),
      (m.aiArmyCap || 8) + Math.floor(Math.max(0, S.day - 60) / (m.aiRampDays || 12)));
    let want = Math.min(2 + Math.floor(S.day / (m.aiArmyDiv || 8)), cap);
    // BLIND: keep enough spears to send a search party out AND hold the hall —
    // finding the enemy is the gate on every offensive plan, so it outranks
    // even a boom chief's preference for a token guard
    if (!(S.ai.read && S.ai.read.anchor) && S.day >= 10) want = Math.max(want, 4);
    else if (post === 'EXPAND') want = Math.min(want, 4);     // boom: keep a token guard
    else if (post === 'PUSH') want = cap;                     // mass for the kill
    else if (post === 'DEFEND') want = Math.min(cap, want + 2);
    // gentler opening: modes with aiEarly < 1 field a lighter army through the
    // first 100 days, so the young village gets room to breathe before the
    // full-weight pushes begin
    if (S.day < 100 && m.aiEarly) want = Math.max(2, Math.round(want * m.aiEarly));
    return want;
  },

  // SAFETY actions — high utility, allowed to fire on ANY day. They
  // compose with the rest instead of pre-empting a fixed pipeline slot.
  digAndProtect(read) {
    const ai = S.ai, tc = Bld.tcOf('A'), P = this.persona();
    /* SHUT IN BY ITS OWN WALLS — the first safety work of all, and it has to
       live HERE rather than in maybeWalls, because a sealed ring has no open
       seams, `read.homeGapCount` is therefore zero, and the wall utility that
       would have noticed never gets scored. That catch-22 is exactly how a real
       game reached day 214 with the host behind a complete ring and the chief
       still calmly choosing which lake to fill. */
    if (tc && Bld.forts('A').length && !this.townOut(tc) && this.openTheGate(tc)) return true;
    ai.broke = ai.broke || {};
    for (const k of ['wood', 'stone', 'food']) {   // starved for days → dig out now
      ai.broke[k] = ai.res[k] < 40 ? (ai.broke[k] || 0) + 1 : 0;
      if (ai.broke[k] >= 5) {
        const bk = { wood: 'lumber', stone: 'quarry', food: 'farm' }[k];
        // capped: a dig-out is ONE extra station the crews can rotate onto, never
        // an uncrewed field of them (under the crewed economy an empty camp
        // produces nothing while its cost starves whatever we were saving for)
        const have = Bld.list('A').filter(b => b.key === bk).length;
        const pool = Units.count('A', u => Units.isVillager(u));
        if (have < Math.max(2, Math.ceil(pool / 2)) && this.tryBuild(bk, true)) { ai.broke[k] = 0; return true; }
      }
    }
    /* A town needs an ARMY HALL before it fortifies — an army is not a
       personality trait. Past a few days with no hall, build the persona's
       core hall the moment it's affordable. If it ISN'T affordable, SAVE
       for it (a goal reservation walls the pot off from other spending)
       instead of "digging out" a new income building every day — under the
       crewed economy those uncrewed camps produce nothing, and their cost
       ate the very wood the hall needed (the no-army spiral that left a
       Hard chief with 16 quarries, no stable and one soldier at day 60). */
    /* THE FIRST HALL IS THE EYES, not just the spears. Nothing offensive can
       start until the tribe has found its enemy, and a pair of soldiers is what
       does the finding — so the first barracks is wanted EARLY, well before any
       wall or second camp. */
    const ML = ['barracks', 'range', 'stable'];
    const hasHall = S.buildings.some(b => b.owner === 'A' && ML.includes(b.key));
    if (ai.goal && ai.goal.hall && hasHall) ai.goal = null;   // saved up and built — release the reserve
    if (S.day >= 5 && !hasHall) {
      const want = P.mix.map(([k]) => this.HALL_OF[k]).find(h => ML.includes(h)) || 'barracks';
      if (this.tryBuild(want, true)) { if (ai.goal && ai.goal.hall) ai.goal = null; return true; }
      const cost = CFG.BUILDINGS[want].levels[0].cost;
      if (!ai.goal || (!ai.goal.hall && !ai.goal.book))
        ai.goal = { cost, until: S.day + 20, hall: true };
      // at most ONE dig-out toward the blocking resource — then wait and save
      for (const [res, key] of [['wood', 'lumber'], ['stone', 'quarry'], ['food', 'farm']]) {
        if ((cost[res] || 0) > (ai.res[res] || 0)) {
          const have = Bld.list('A').filter(b => b.key === key).length;
          if (have < 2 && this.tryBuild(key, true)) return true;
        }
      }
    }
    // under attack with thin walls → raise a tower now (savings jar be damned)
    if (read.underThreat && Bld.list('A').filter(b => b.key === 'tower').length < 2 + tc.level &&
        this.tryBuild('tower', true)) return true;
    /* THE HOME FLOOR — prudence, not paranoia. A punch can land before the
       scouts see it coming, so the chief keeps a BASELINE of guard-works even
       in peacetime instead of betting everything on the offence (a real game
       was lost with one tower and no walls the moment the player hit back):
       - towers up to the hall's level (one more late-game), coverage-sited;
       - once the town is established, walls close the open seams — paid only
         from a wood SURPLUS and paced every few days, so the army and economy
         are never starved for the ring. */
    const towerFloor = Math.min(4, tc.level + (S.day > 90 ? 1 : 0));
    if (S.day >= 12 && Bld.list('A').filter(b => b.key === 'tower').length < towerFloor &&
        this.tryBuild('tower', true)) return true;
    if (S.day >= 35 && tc.level >= 2 && S.day % 3 === 0 && (ai.res.wood || 0) > 160 &&
        (read.homeGapCount || 0) > 0) return this.maybeWalls(tc) > 0;
    return false;
  },

  /* the connected WATER BODY a tile belongs to (4-connected flood, water +
     moat like the hull's own Path.passable). The sea patrol may only aim at
     water its hull can actually sail (tests/rival-strength.mjs — the first
     patrol deadlocked for 160 days re-picking a lake it could never enter),
     and a dock raised to go LOOKING belongs on the biggest water there is. */
  waterBody(sx, sy) {
    const W = CFG.W, H = CFG.H, terr = S.map.terrain;
    const wet = i => Path.sails(i);
    const start = sy * W + sx;
    if (!wet(start)) return null;
    const mask = new Uint8Array(W * H);
    const q = [start]; mask[start] = 1;
    let head = 0, n = 0;
    while (head < q.length) {
      const i = q[head++]; n++;
      const x = i % W, y = (i / W) | 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ox, ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (!mask[j] && wet(j)) { mask[j] = 1; q.push(j); }
      }
    }
    return { mask, size: n };
  },
  _buildDock() {
    const tc = Bld.tcOf('A');
    if (!Bld.canAfford(CFG.BUILDINGS.dock.levels[0].cost, S.ai.res)) return false;
    /* among the workable shore sites in reach, prefer the one whose water is
       the BIGGEST body — a yard on a pond patrols a pond. Two disciplines the
       codebase already pays for elsewhere: the SEAL FLOOD IS VALIDATED ON THE
       PICK, never on the scan (noSeal here, a full canPlace on the winner —
       the rule AI.pickSealFree follows, and 289 candidates each running the
       clamp is precisely the storm that measured 918ms day ticks); and each
       WATER BODY is flooded once, its size stamped across its own tiles, so a
       coastal scan costs one flood per sea rather than one per candidate. */
    const cands = [];
    const bodySz = new Map();                     // tile idx → its body's size
    const laneBodies = new Set();                 // tiles of the body holding the assault lane
    const laneT = S.ai.assaultLane;
    const laneIdx = laneT ? laneT.y * CFG.W + laneT.x : -1;
    const sizeAt = (nx, ny) => {
      const i = ny * CFG.W + nx;
      if (bodySz.has(i)) return bodySz.get(i);
      const wb = this.waterBody(nx, ny);
      if (!wb) { bodySz.set(i, 0); return 0; }
      const laneHere = laneIdx >= 0 && wb.mask[laneIdx];
      for (let j = 0; j < wb.mask.length; j++) if (wb.mask[j]) {
        bodySz.set(j, wb.size);
        if (laneHere) laneBodies.add(j);
      }
      return wb.size;
    };
    /* …AND ON WATER THAT LEADS SOMEWHERE (AI.geo). The biggest body is not
       always the right one: a yard on the big lake does nothing for a war
       whose enemy is across the strait. A body whose far shore is the known
       enemy's land mass (or, blind, any land of others) outranks size. And
       the scan is no longer a fixed box of eight round the hall: a town a
       dozen tiles inland of its only bay used to find no site at all. It
       looks near first and widens only when the near coast offers nothing. */
    const g = this.geo() || {};
    const leads = (nx, ny) => {
      if (!g.lab) return 0;
      const l = g.lab[ny * CFG.W + nx];
      if (!(l < 0)) return 0;
      if (g.foeMass > 0 && g.seaTouch && g.seaTouch[-l] && g.seaTouch[-l].has(g.foeMass) && g.foeMass !== g.homeMass) return 2;
      return g.seaLeads && g.seaLeads[-l] >= this.GEO.overseasMin ? 1 : 0;
    };
    const scan = (R) => {
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        if (R > 8 && Math.max(Math.abs(dx), Math.abs(dy)) <= 8) continue;      // the near box was already asked
        const x = tc.x + dx, y = tc.y + dy;
        if (!MapGen.inB(x, y)) continue;
        if (!Bld.dockSiteOk(x, y, 'A').ok || this.onWallLine(x, y, tc)) continue;
        if (!Bld.canPlace('A', 'dock', x, y, { noSeal: true }).ok) continue;
        if (this.deadWork(x, y) || this.campGround(x, y)) continue;   // not where its builders die
        let sz = 0, onLane = false, lead = 0;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + ox, ny = y + oy;
          if (MapGen.inB(nx, ny) && S.map.terrain[ny * CFG.W + nx] === T.WATER) {
            sz = Math.max(sz, sizeAt(nx, ny));
            /* the ASSAULT LANE wins over the mere biggest body: a fleet built
               on the wrong sea never reaches the beach (probeAssault stamps
               one lane tile; the dock's flood and the assault's flood were
               never reconciled before, so a yard on a landlocked lake could
               "support" a landing its hulls could not sail to). */
            if (laneBodies.has(ny * CFG.W + nx)) onLane = true;
            lead = Math.max(lead, leads(nx, ny));
          }
        }
        cands.push({ x, y, sc: sz - Math.hypot(dx, dy) * 2 + (onLane ? 5000 : 0) + lead * 2000 });
      }
    };
    scan(8);
    // a sea that matters and no site on the near coast: walk further for it
    if (!cands.some(c => c.sc >= 1500) && (g.seaNeed || 0) >= 0.5) scan(14);
    cands.sort((a, b) => b.sc - a.sc);
    for (const c of cands.slice(0, 8))            // the clamp runs on the pick, a few deep
      if (Bld.canPlace('A', 'dock', c.x, c.y).ok) return !!Bld.place('A', 'dock', c.x, c.y);
    return false;
  },

  // score every construction/upgrade candidate; act on the best affordable one
  /* `minUtil`: only candidates scoring at least this much may run. The opening
     book owns ordinary construction for the first ~45 days, and it used to
     shut this whole auction out for as long — so the things only this
     auction can do (a dock on a water map, the hall tier that gates a
     workshop, a crossing enabler) could not even be CONSIDERED until the
     book closed, whatever the map said. While the book runs, daily() still
     asks, with the bar at COMMANDING (AI.COMMANDING): the book keeps the
     town's shape, and a strategic imperative no longer waits for it. */
  COMMANDING: 85,
  bestBuild(read, minUtil) {
    const ai = S.ai, P = this.persona(), pl = this.plan(), post = ai.posture, tc = Bld.tcOf('A');
    const have = {}; for (const b of Bld.list('A')) have[b.key] = (have[b.key] || 0) + 1;
    const C = [];
    const add = (util, run) => { if (util > 0 && !(minUtil && util < minUtil)) C.push({ util, run }); };
    const g = this.geo() || {};
    const attackPost = post === 'PUSH' || post === 'PRESSURE';

    // SIEGE-CAMPAIGN SUPPORT — the committed plan needs an enabling building; give
    // it a commanding priority so the chief actually tools up for its chosen assault
    // (a workshop for the engines, a dock for the landing, a sappers' camp to breach).
    const camp = ai.camp && ai.camp.strat;
    if (camp === 'IRONBELLY' || camp === 'HIGHREACH') { if (!have.siege && tc.level >= 3) add(95, () => this.tryBuild('siege')); }
    if (camp === 'MUDLARK' && !have.sapper && tc.level >= 2) add(95, () => this.tryBuild('sapper'));

    /* THE DOCK IS SCORED FROM THE MAP (AI.geo, tests/rival-geo.mjs). It used
       to be four separate candidates, each behind a gate of its own: a
       campaign already chosen, a posture already PUSH, "blind and past day
       25" (the one that actually fired — and it vanished the day the first
       player building was seen, so LEARNING where the enemy lived delayed
       the yard from day 46 to day 64 on the same seed), and a generic 14
       points that lost to a house. None of them asked what the map is.
         · the known enemy stands on another land mass   → the fleet IS the war
         · blind, its own land walked out, more world over the water
                                                          → the fleet is the search
         · blind, land across the water, the walk still going → a hedge, as before
         · otherwise a yard is nets for the larder: worth what its water
           and its hunger make it (a mariner's whole plan; a few points to
           a chief on a pond)
       No hall-level gate of its own: the yard's tier gate is the player's
       (Bld.canPlace asks it of 'P' alone), and the blind rule above never
       had one. A town with no coast on water a yard could float in
       (g.coast) never offers the candidate at all. */
    if (!have.dock && g.coast > 0) {
      let du = 0;
      if (camp === 'TIDEWRACK' || g.foeSeaOnly || (ai.seaOnly && attackPost)) du = 95;
      else if (g.seaSearch) du = 92;
      else if (g.blind && S.day >= 25 && g.overseas >= this.GEO.overseasMin) du = 70;
      if (du) add(du, () => this._buildDock());
    }
    // …and the ENGINE ROAD outranks everything but the guns: the workshop
    // (or the hall tier that gates it) is what the held assault is waiting on
    if (ai.heldForEngines) {
      if (!have.siege && tc.level >= 3) add(130, () => this.tryBuild('siege', true));
      if (tc.level < 3 && !tc.upgrading && Bld.canUpgrade(tc).ok)
        add(120, () => { Bld.upgrade(tc); return true; });
    }

    /* ANSWER THE GUNS — the single most commanding thing on this list. Being
       shelled from ground it cannot walk to is a strategic problem with one
       answer: reach out and kill the battery. Until it can, nothing else is
       worth the day's hammer. The tech tree decides WHAT it races for — the
       workshop wants a level-3 hall, so a young town's real answer is a DOCK
       and hulls that can sail to a bank no foot can reach. It stands down
       GUN_MEMORY days after the last gun is seen and goes back to attacking. */
    if (this.underBombardment()) {
      if (!have.siege && tc.level >= 3) add(140, () => this.tryBuild('siege'));
      // …and if the hall is what gates the workshop, the hall IS the answer
      if (tc.level < 3 && !tc.upgrading && Bld.canUpgrade(tc).ok)
        add(120, () => { Bld.upgrade(tc); return true; });
      if (!have.dock && g.coast > 0) add(115, () => this._buildDock());
      const dk = S.buildings.find(b => b.owner === 'A' && b.key === 'dock' && Bld.done(b));
      if (dk && dk.level < 2 && !dk.upgrading && Bld.canUpgrade(dk).ok)
        add(110, () => { Bld.upgrade(dk); return true; });     // the yard has to grow to float a fighting hull
      const wsN = S.buildings.find(b => b.owner === 'A' && b.key === 'siege' && Bld.done(b));
      if (wsN && wsN.level < 3 && !wsN.upgrading && Bld.canUpgrade(wsN).ok)
        add(100, () => { Bld.upgrade(wsN); return true; });     // level 3 is what throws a trebuchet
    }

    /* A SAIL ON THE HORIZON READIES THE COAST. A seen player hull — above
       all a transport — is an invasion telegraphing itself; the yard, and
       the level that floats a fighting hull, are the answer. Below the guns
       (a battery firing NOW outranks a landing that may come), above the
       ordinary auction. Stands down when the naval memory fades. */
    if (read.navalThreat && !this.underBombardment()) {
      if (!have.dock && g.coast > 0) add(85, () => this._buildDock());
      const dkC = S.buildings.find(b => b.owner === 'A' && b.key === 'dock' && Bld.done(b));
      if (dkC && dkC.level < 2 && !dkC.upgrading && Bld.canUpgrade(dkC).ok)
        add(80, () => { Bld.upgrade(dkC); return true; });
    }

    // income buildings — but NOT while raiders are in the yard: a farm started
    // under fire is wood handed to the torch (the day's actions belong to
    // towers, walls and spears until the field is clear)
    const calm = read.underThreat ? 0.2 : 1;
    // IDLE HANDS: villagers with no station to crew are dead weight — the pool
    // grows on a clock whether or not there's work, so a town that stops laying
    // stations quietly pays for hands that produce nothing.
    const pool = Units.count('A', u => Units.isVillager(u));
    let slots = 0;
    for (const b of Bld.list('A')) if (Bld.def(b.key).needsWorker) slots += Bld.maxWorkers(b);
    const idleHands = Math.max(0, pool - slots);
    /* WHAT THE TOWN IS SHORT OF, not a fixed ratio of camps. The old score
       keyed off a stock threshold (below 60 in hand) and a flat penalty per
       existing camp, which is why a rival would run a single quarry for a
       hundred days — stone starved every tower, wall tier and hall upgrade
       while its granary climbed past four thousand food it had no use for.
       Shortfall counts what's being SAVED for as well, so saving for the next
       hall tier is itself a reason to open another quarry. */
    const goalCost = (ai.goal && ai.goal.cost) || {};
    const WANT = { food: 300, wood: 350, stone: 320 };
    const shortfall = (r) => {
      const want = (WANT[r] || 300) + (goalCost[r] || 0);
      return Math.max(-1, Math.min(1.5, (want - (ai.res[r] || 0)) / want));   // >0 short, <0 drowning
    };
    for (const [res, key] of [['wood', 'lumber'], ['stone', 'quarry'], ['food', 'farm']]) {
      let u = 20 - (have[key] || 0) * 5 + shortfall(res) * 46;
      if (post === 'EXPAND') u += 20;
      if (pl.win === 'economy' || pl.win === 'timing') u += 6;
      // NO STATION AT ALL for a resource is a hole in the economy, not a
      // preference — a chief with no quarry simply stops developing.
      if (!have[key] && S.day > 20) u += 45;
      u += Math.min(30, idleHands * 10);            // put the idle hands to work
      add(u * calm, () => this.tryBuild(key));
    }
    add((14 - (have.lodge || 0) * 8 + (P.name === 'Forager' ? 12 : 0)) * calm, () => this.tryBuild('lodge'));

    // military halls for the mix, plus counters the read demands
    const wantHalls = new Set();
    for (const [k] of P.mix) wantHalls.add(this.HALL_OF[k]);
    if (read.foeCavHeavy || read.foeMassed === 'cav') wantHalls.add('range');   // counter the trend, not one glimpse
    if (read.foeArchHeavy || read.foeMassed === 'arch') wantHalls.add('stable');
    /* SIEGE TECH. This used to demand THREE seen wall sections before the chief
       would even consider a workshop — a bar a compact, well-towered town never
       trips, so a mature rival reached day 160 with a full treasury and no
       engine to its name. Any real fortification (a wall line OR standing
       towers) now justifies the workshop once the hall is grown, and a rich
       late-game chief builds one on principle: engines are how you crack a
       town, and having none is why an attack stalls at the gate. */
    const foeFortified = read.foeWall >= 2 || (read.foeTower || 0) > 0 ||
      !!(ai.memory && ai.memory.towerStop && S.day - ai.memory.towerStop <= 40);
    if (tc.level >= 3 && (foeFortified || (S.day > 90 && ai.res.wood > 260 && ai.res.stone > 160)))
      wantHalls.add('siege');
    for (const hall of wantHalls) {
      if (!hall || have[hall]) continue;
      if (hall === 'siege' && tc.level < 3) continue;
      let u = 48;
      if (hall === 'siege' && foeFortified) u += 30;   // a fortified foe makes a workshop worth the wood
      if (post === 'CONSOLIDATE' || post === 'PUSH' || post === 'PRESSURE') u += 28;
      if (hall === 'range' && read.foeCavHeavy) u += 40;   // massed arrows/spears beat horse
      if (hall === 'stable' && read.foeArchHeavy) u += 40; // cavalry closes on archers
      add(u, () => this.tryBuild(hall));
    }

    // tower / walls (defense). Towers now COVER (spread across seams) and walls
    // are a real investment, not a token. Tower utility rises with uncovered
    // frontage so the chief keeps building until its approaches are guarded, then
    // tapers; walls fire for any chief with open seams, heavier when threatened.
    // a safe chief keeps a couple of watchtowers (vision + a deterrent); a
    // threatened one builds toward covering its whole frontage. Coverage-aware
    // placement (towerSpot) means each new tower earns its keep.
    const threatened = read.underThreat || read.foeRush || read.threat > 0 || post === 'DEFEND';
    // THE PLAYER'S SIEGE TRAIN IS THE LOUDEST ALARM THERE IS (the day-217
    // save): six catapults ground a walless town flat while the tower/wall
    // utilities scored like any calm day. foeSiegeKnown (seen within 30 days)
    // now outranks nearly everything — engines are slow, stone is the answer,
    // and the window to raise it is before they roll up. fortUrgent also lets
    // these spend the savings jar (tryBuild's second arg / affordFort).
    const fortNow = this.fortUrgent(read);
    add(18 + (P.walls ? 14 : 0) + (post === 'DEFEND' ? 38 : 0) + (read.underThreat ? 20 : 0) +
        (read.foeRush ? 16 : 0) + (read.foeSiegeKnown ? 40 : 0) +
        (threatened ? Math.min(18, (read.homeExposed || 0) * 1.4) : 0) -
        (have.tower || 0) * 3,
      () => this.tryBuild('tower', fortNow));
    // WALLS scale with THREAT and posture — a wall-persona or a threatened chief
    // fortifies; a safe non-wall chief doesn't burn wood ringing open ground
    // against nobody (that starves the offence against a passive foe).
    // ...and a MATURE town closes its seams whatever the persona — by day 45 an
    // open village is an invitation, and every chief knows it
    if ((S.day >= 18 || read.foeRush) && read.homeGapCount > 0 && (P.walls || threatened || S.day >= 45)) {
      const wu = (P.walls ? 26 : 16) + (post === 'DEFEND' ? 40 : 0) + (read.underThreat ? 30 : 0) +
        (read.foeRush ? 18 : 0) + (read.foeSiegeKnown ? 34 : 0) +
        (threatened ? Math.min(22, read.homeExposed * 2) : 0);
      // the turn is won only by a section actually laid, cut or mended
      add(wu, () => this.maybeWalls(tc) > 0);
    }

    // dock (naval) — and the OTHER crossing enabler for a war stuck at water:
    // boats reach what bridges cannot (a shore with no near bank to span from)
    // …and the everyday yard: nets for the larder. Worth what the water is
    // (g.homeWater — a bay feeds a fleet, a pond one boat) and what the
    // granary lacks; the sea-war cases are scored at the top of this list.
    if (tc.level >= P.dockTC && !have.dock && g.coast > 0)
      add((pl.win === 'naval' ? 55 : 14) + Math.min(14, (g.homeWater || 0) / 14) +
          Math.max(0, shortfall('food')) * 16 +
          (this.warStuck() && attackPost && have.sapper ? 40 : 0),
        () => this._buildDock());

    // sappers' camp — the terraforming corps. A turtling/threatened chief moats
    // its approaches; a wall-persona especially loves it (layers with walls).
    if (tc.level >= 2 && !have.sapper) {
      const nearWater = S.buildings.some(b => b.owner === 'A' && b.key === 'dock') ||
        (read.homeGapCount > 0);   // cheap proxy; the dig routine checks real water adjacency
      // a raid party stuck at a crossing badly wants a bridging corps
      const stalled = ai.stall && S.day - (ai.stall.t || 0) <= 6;
      /* A PUSH CHIEF PARKED AT WATER treats the corps as the day's imperative,
         not one bidder among the huts: without it MUDLARK is unreachable code
         and the army stands at the shore forever (the diagnosed day-320 game
         — the camp candidate kept losing the auction to houses at ~50 vs
         ~55). The boost only exists while the war is provably stuck AND the
         chief is committed to attacking, so a peaceful builder's auction is
         untouched. */
      const mustCross = this.warStuck() && (post === 'PUSH' || post === 'PRESSURE');
      add(8 + (P.walls ? 24 : 0) + (post === 'DEFEND' ? 22 : 0) + (read.underThreat ? 14 : 0) +
          (read.homeExposed > 4 ? 10 : 0) + (nearWater ? 4 : 0) + (stalled ? 26 : 0) +
          (mustCross ? 55 : 0),
        // a war provably stuck at water may raid the TC savings jar for its
        // enablers — the hall can wait a season; the parked army cannot
        () => this.tryBuild('sapper', this.warStuck()));
    }

    // trading post — a late-game coin sink. The rival raises one once it's TC3
    // and sitting on a resource surplus it could turn into gold. Low priority so
    // it never crowds out army or defense; affordFree keeps it from raiding the
    // savings goal (and it's expensive), so it only appears when genuinely rich.
    if (tc.level >= 3 && !have.trade) {
      const surplus = Math.max(ai.res.wood, ai.res.stone, ai.res.food) > 320;
      add(13 + (surplus ? 18 : 0) + (pl.win === 'economy' ? 6 : 0), () => this.tryBuild('trade'));
    }

    /* A SEA WAR GROWS ITS YARD. Fire warships and bombards float only from a
       level-3 dock (CFG.BUILDINGS.dock.train), and the yard's upgrade used to
       be one name in a general queue at 36 points — so an island chief
       fought its whole war with rafts and no escort. When the enemy can only
       be reached by water, the yard's next tier is a war aim. */
    if (have.dock && (g.foeSeaOnly || camp === 'TIDEWRACK')) {
      const dkS = S.buildings.find(b => b.owner === 'A' && b.key === 'dock' && Bld.done(b) && !b.upgrading);
      if (dkS && dkS.level < 3 && Bld.canUpgrade(dkS).ok) add(78, () => { Bld.upgrade(dkS); return true; });
    }

    // houses (AI ignores pop cap — just a lived-in look)
    add((9 + (post === 'EXPAND' ? 5 : 0) - (have.house || 0) * 2) * calm, () => this.tryBuild('house'));

    // Town Center upgrade
    if (tc.level < 3 && !tc.upgrading && Bld.canUpgrade(tc).ok) {
      let u = S.day > P.tcDays[tc.level - 1] ? 66 : 18;
      if (post === 'EXPAND') u += 18;
      if (read.underThreat) u -= 45;
      add(u, () => { Bld.upgrade(tc); return true; });
    }

    // upgrade a standing building (stronger units / stouter defense). A raid party
    // stuck at woods it can't clear (needs a TIER-3 corps) makes upgrading the
    // sapper camp the priority — a bridging corps that can also clear-cut breaks
    // the deadlock.
    // an assault stalled at an obstacle its corps can't yet overcome — woods
    // needing tier 3, or WATER needing tier 2 — makes the sappers' camp the
    // most valuable upgrade on the board: it's the thing unblocking the war
    const stalledClear = ai.stallClearT && S.day - ai.stallClearT <= 6;
    const stalledBridge = ai.stallBridgeT && S.day - ai.stallBridgeT <= 6;
    const ups = Bld.list('A').filter(b => b.key !== 'tc' && Bld.canUpgrade(b).ok);
    // Bld.upgrade pays with a plain canAfford, so it walks straight past the
    // savings jar — while the WONDER goal is set, ordinary upgrades stand
    // down or they eat the monument's stone forever (tests/calm-peace.mjs).
    // The TRADING POST alone is exempt: its upgrade multiplies the caravan
    // throughput that is FILLING the jar, so it pays for itself in the race
    const wj = ai.goal && ai.goal.wonder;
    const ups2 = wj ? ups.filter(b => b.key === 'trade') : ups;
    if (ups2.length) {
      const prio = { barracks: 3, range: 3, stable: 3, siege: 2, tower: 2, dock: 2 };
      // STRONG TOWERS, NOT MORE KINDLING: with the enemy's engines known or
      // the town under threat, re-tiering a standing tower outranks the war
      // halls — an L1 tower is one catapult volley from rubble, an L3 one
      // holds long enough for the garrison to answer
      if (this.fortUrgent(read)) prio.tower = 5;
      ups2.sort((a, b2) => (prio[b2.key] || 1) - (prio[a.key] || 1));
      const sapUp = (stalledClear || stalledBridge) && ups2.find(b => b.key === 'sapper');
      // the hall we're saving for outranks the rest of the queue — that tier is
      // the veteran unlock, and veterans are worth double their number
      const vetHall = ai.goal && ai.goal.vet &&
        ups2.find(b => ['barracks', 'range', 'stable'].includes(b.key) && (b.level || 1) < 3);
      const b = sapUp || vetHall || ups2[0];
      add(24 + (prio[b.key] || 1) * 6 + (post === 'PUSH' ? 18 : 0) - (post === 'EXPAND' ? 10 : 0) +
          (sapUp ? 40 : 0) + (b === vetHall ? 34 : 0),
        () => Bld.upgrade(b));
    }

    // reinforce the WHOLE wall ring a tier (the rival's equivalent of the player's
    // Town-Center wall upgrade). A chief sitting on stone with a flimsy L1 ring and
    // the TC tech to improve it should stiffen the walls — heavily so when it's
    // turtling or under threat, and a wall-persona always values it.
    if (Bld.aiCanUpgradeWalls() && !(ai.goal && ai.goal.wonder)) {
      const wallUp = 22 + (P.walls ? 18 : 0) + (post === 'DEFEND' ? 20 : 0) +
        (read.underThreat ? 22 : 0) + (read.foeSiegeKnown ? 28 : 0);
      add(wallUp, () => Bld.aiUpgradeWalls());
    } else if (tc.level >= 2 && !(ai.goal && ai.goal.wonder) &&
               Bld.forts('A').some(b => (b.level || 1) < Math.min(3, tc.level))) {
      // can't re-face the whole ring in one go (few rivals ever can) — re-face
      // the most exposed stretch instead, so the palisade keeps turning to stone
      const wallUp = 20 + (P.walls ? 16 : 0) + (post === 'DEFEND' ? 18 : 0) +
        (read.underThreat ? 20 : 0) + (read.foeSiegeKnown ? 24 : 0);
      add(wallUp, () => Bld.aiRefaceWalls(4));
    }

    // endless growth backfill
    const gk = this.growthKey();
    if (gk) add(18 * calm, () => this.tryBuild(gk));

    C.sort((a, b) => b.util - a.util);
    for (const a of C) if (a.run()) return true;   // best affordable action wins the day
    return false;
  },

  /* LAYER 4 (planning half) — pick the raid's OBJECTIVE at launch, so the
     party fights as one toward a real aim instead of dribbling at whatever's
     nearest. PRESSURE goes for the juiciest soft target (cripple economy,
     then leave); PUSH marches on the hall — but if the player is walled and
     the chief either remembers a wall-stall (memory) or brings no siege, it
     comes in through the WEAKEST FLANK instead of battering the front gate. */
  chooseRaidObj(read, push) {
    const ai = S.ai, atc = Bld.tcOf('A'), ptc = read.knownTC || read.anchor;   // only what we've found — any building anchors
    const mem = ai.memory || {};
    // only what FEET can reach (AI.walksTo): a column ordered at a mark over
    // the water stands on its own beach. The boats have their own planners.
    const soft = () => {
      let best = null, bd = 1e9;
      for (const e of (read.exposed || [])) {
        if (!this.walksTo(e.x, e.y)) continue;
        const d = atc ? Math.hypot(e.x - atc.x, e.y - atc.y) : 0;
        if (d < bd) { bd = d; best = e; }
      }
      return best ? { type: 'econ', x: Math.round(best.x), y: Math.round(best.y) } : null;
    };
    if (!push) { const e = soft(); if (e) return e; }
    if (ptc && !this.walksTo(ptc.x, ptc.y)) return soft();   // an outpost on our own shore, or nothing
    if (ptc) {
      const carrySiege = S.units.some(u => u.owner === 'A' && u.task && u.task.type === 'raid' && Units.isSiege(u));
      const wf = read.weakFlank;
      const flank = read.foeWall > 0 && wf && (mem.wallStop || !carrySiege);
      return { type: 'tc', x: flank ? wf.x : ptc.x, y: flank ? wf.y : ptc.y, flank: !!flank };
    }
    return null;
  },

  // posture- and counter-weighted training toward the army target, plus navy
  trainForces(m, read) {
    const ai = S.ai, P = this.persona();
    const want = this.armyWant(m, ai.posture);
    const mix = this.counterMix(P.mix, read);
    // drill until the halls refuse (want reached, resources dry, or the day's
    // action budget spent) — a behind chief catches up instead of one-a-day
    for (let drills = 0; drills < 3 && this.trainArmy(m, want, mix); drills++);
    // WALL-BREAKERS: a walled player needs siege to crack, whatever the persona.
    // With a workshop up, keep a catapult (or a trebuchet once L3) on hand so a
    // PUSH doesn't stall poking stone — combat already routes the rest through
    // the gap while the engines batter the wall.
    /* A WORKSHOP THAT NEVER BUILDS AN ENGINE is wasted wood. Engines used to be
       trained only against a wall the chief had already SEEN (foeWall >= 2), so
       a rival could raise a workshop, sit on a full treasury and still march on
       a fortified town with nothing to break it — the exact reason an assault
       stalls at the gate. Once the workshop stands, it keeps a small battery on
       hand: engines are the answer to towers as well as walls. */
    const mem2 = ai.memory || {};
    if (read.foeWall >= 2 || (read.foeTower || 0) > 0 || ai.posture === 'PUSH' || this.fortUrgent(read) ||
        (mem2.towerStop && S.day - mem2.towerStop <= 40)) {
      const ws = S.buildings.find(b => b.owner === 'A' && b.key === 'siege' &&
        Bld.done(b) && !b.upgrading && b.queue.length === 0);
      if (ws) {
        const breakers = Units.count('A', u => u.kind === 'catapult' || u.kind === 'trebuchet');
        // a lone engine only pecks at a fortress — scale the siege TRAIN to how much
        // wall there is to break, and a full PUSH brings one more. So a heavily
        // fortified hall meets three or four engines pounding a segment, not one.
        // fortUrgent counts too: an engine standing home is a DEFENSIVE battery
        // (engines on watch fire by themselves — tests/defend-hold.mjs), so a
        // threatened chief keeps a couple behind its towers.
        const towered = (read.foeTower || 0) > 0 ? 1 : 0;
        const wantBreak = Math.min(4, 1 + Math.floor(read.foeWall / 2) + towered +
          (ai.posture === 'PUSH' ? 1 : 0) + (this.fortUrgent(read) ? 1 : 0));
        if (breakers < wantBreak) {
          if (ws.level >= 3 && ai.res.gold >= 70) Bld.train(ws, 'trebuchet');
          else Bld.train(ws, 'catapult');
        }
      }
    }
    /* COUNTER-BATTERY TRAIN. While the guns are firing, every engine and hull
       the yards can turn out goes to answering them — ahead of the ordinary
       wall-breaking quota above, which is about attacking somebody else's
       fortress and can wait. A trebuchet outranges everything on the board; a
       catapult at least trades at parity; and a BOMBARD SHIP reaches a bank no
       foot of ours can walk to and outranges what stands on it, which on a
       young town is the only answer there is. (This used to train the generic
       warship, which no longer exists — the bombard is the hull that actually
       fits the job, so the reaction is stronger than it was, not weaker.) */
    if (this.underBombardment()) {
      const wsG = S.buildings.find(b => b.owner === 'A' && b.key === 'siege' &&
        Bld.done(b) && !b.upgrading && b.queue.length === 0);
      if (wsG) {
        const guns = Units.count('A', u => Units.isSiege(u) || u.kind === 'ballista');
        if (guns < 3) {
          if (wsG.level >= 3 && ai.res.gold >= 70) Bld.train(wsG, 'trebuchet');
          else Bld.train(wsG, 'catapult');
        }
      }
    }
    /* …and the yard answers a SEEN SAIL the same way it answers the guns:
       fighting hulls in the water before the landing lands. Same cap, same
       honest payment; the engine half above stays bombardment-only (a land
       engine cannot meet a boat). */
    if (this.underBombardment() || read.navalThreat) {
      const dkG = S.buildings.find(b => b.owner === 'A' && b.key === 'dock' &&
        Bld.done(b) && !b.upgrading && b.queue.length === 0);
      if (dkG && dkG.level >= 2) {
        const ships = Units.count('A', u => u.kind === 'bombard' || u.kind === 'fireship');
        /* the bombard is the real answer and needs a level-3 yard; below that
           the fire warship is what the dock can float, and it at least reaches
           the bank. */
        const want = dkG.level >= 3 ? 'bombard' : 'fireship';
        if (ships < 3 && Bld.canAfford(CFG.BUILDINGS.dock.train[want].cost, ai.res))
          Bld.train(dkG, want);
      }
    }

    // keep a sapper or two if the camp is up — the terraforming crew. A war
    // provably stuck at water may raid the TC savings jar for the hands that
    // unstick it (the same bargain the camp itself was built on): a chief that
    // raised the works and then let the jar starve the corps has spent 120 wood
    // on a building that does nothing.
    const camp = S.buildings.find(b => b.owner === 'A' && b.key === 'sapper' && Bld.done(b) && !b.upgrading && b.queue.length === 0);
    if (camp) {
      const have = Units.count('A', u => u.kind === 'sapper');
      const want = (this.persona().walls || ai.posture === 'DEFEND') ? 2 : 1;
      const cost = CFG.BUILDINGS.sapper.train.sapper.cost;
      const pay = this.warStuck() ? Bld.canAfford(cost, ai.res) : this.affordFree(cost);
      if (have < want && pay) Bld.train(camp, 'sapper');
    }
    const dock = S.buildings.find(b => b.owner === 'A' && b.key === 'dock' && Bld.done(b));
    /* WHEN THE SEA IS THE WAR, THE YARD BUILDS FOR THE WAR FIRST (AI.geo,
       tests/rival-geo.mjs). The nets used to come first, always: a fishing
       boat was queued whenever the fleet was under its quota, and the troop
       hulls were asked for further down only if the queue was still empty —
       so a chief whose enemy stood across the strait, or who had walked its
       whole island out without finding anyone, kept its one slipway busy
       with nets. A sea war (the campaign, a foe reachable only by water) or
       a sea SEARCH (blind, the home land walked out, more world over the
       water) lays the troop hull first, and pays for it from the purse the
       way the stuck-war rule already allowed: the hull is the road. */
    const gT = this.geo() || {};
    const campStrat = ai.camp && ai.camp.strat;
    const beachedNow = ai.stall && S.day - (ai.stall.t || 0) <= 6;
    const seaWar = !S.peace && (campStrat === 'TIDEWRACK' || ai.seaOnly || !!gT.foeSeaOnly);
    const seaLook = !S.peace && !seaWar && !!gT.seaSearch;
    // a sea raider keeps a hull for its landings (AI.seaMinded), paid from spare coin only
    const seaRaid = !S.peace && !seaWar && !seaLook && this.seaMinded(read) &&
      (ai.posture === 'PUSH' || ai.posture === 'PRESSURE');
    let hullQueued = false;
    if (dock && !dock.upgrading && dock.queue.length === 0 && (seaWar || seaLook || beachedNow || seaRaid)) {
      const key = 'transport';                       // one troop hull now
      const cap = CFG.UNITS.transport.cap || 5;
      // enough hulls to put a DECISIVE wave ashore in a single crossing rather than
      // trickling three troops at a time into the teeth of the defense: ferry the
      // whole landing force (up to ~10) at once, fleet capped at five hulls. A
      // search needs one.
      const infantry = Units.count('A', u => Units.isMilitary(u) && !Units.isNaval(u) && u.kind !== 'siegetower' && !Units.isSiege(u));
      const wantHulls = seaLook ? 1 : seaRaid ? (infantry >= 10 ? 2 : 1)
        : Math.max(2, Math.min(5, Math.ceil(Math.min(infantry, 10) / cap)));
      const trs = Units.count('A', u => Units.isTransport(u));
      // the hulls ARE the war while the land road is stuck or does not exist —
      // the savings jar must not beach the landing it exists to pay for
      const hullCost = CFG.BUILDINGS.dock.train[key].cost;
      const payHull = (this.warStuck() || seaWar || seaLook) ? Bld.canAfford(hullCost, ai.res) : this.affordFree(hullCost);
      if (trs < wantHulls && payHull && Bld.train(dock, key)) hullQueued = true;
    }
    if (dock && !dock.upgrading && dock.queue.length === 0 && !hullQueued) {
      const boats = Units.count('A', u => u.kind === 'fishboat');
      const ships = Units.count('A', u => u.kind === 'bombard' || u.kind === 'fireship');
      const seaLean = ai.opening && ai.opening.bias === 'sea' && ai.opening.fired && S.day < 45 ? 1 : 0;
      /* the fire warship is the fighting hull; a bombard is a siege engine and
         the chief keeps only a couple, the same restraint it shows with
         trebuchets — a fleet of them could not defend itself. */
      const bombards = Units.count('A', u => u.kind === 'bombard');
      const wantShip = (dock.level >= 3 && bombards < 2 && ai.res.gold >= 60) ? 'bombard' : 'fireship';
      // a sea war wants an escort for its landings: one fighting hull more
      // than the peacetime quota, and paid for like the hulls it guards
      const shipWant = Math.max(1, Math.floor((m.aiArmyCap || 8) / P.shipDiv)) + (seaWar ? 1 : 0);
      const shipCost = CFG.BUILDINGS.dock.train[wantShip].cost;
      if (boats < P.boats + seaLean) Bld.train(dock, 'fishboat');
      else if (dock.level >= 3 && ships < shipWant &&
               (seaWar ? Bld.canAfford(shipCost, ai.res) : this.affordFree(shipCost)))
        Bld.train(dock, wantShip);
    }

    // SIEGE-CAMPAIGN units — the engines the ordinary training never builds:
    // siege towers for an escalade (the troop hulls are laid above, at the yard).
    if (campStrat === 'HIGHREACH') {
      const ws = S.buildings.find(b => b.owner === 'A' && b.key === 'siege' && Bld.done(b) && !b.upgrading && b.queue.length === 0);
      if (ws && ws.level >= 3 && Units.count('A', u => u.kind === 'siegetower') < 2 &&
          this.affordFree(CFG.BUILDINGS.siege.train.siegetower.cost)) Bld.train(ws, 'siegetower');
    }
    // IRONBELLY grinds a wall down with STONE — a lone catapult only pecks at a
    // fortress, so a committed batter wants a real siege TRAIN (three or four
    // engines pounding one segment). The generic wall-breaker rule above tops out
    // at two; here, while the plan is to batter, keep building engines to four.
    if (campStrat === 'IRONBELLY') {
      const ws = S.buildings.find(b => b.owner === 'A' && b.key === 'siege' && Bld.done(b) && !b.upgrading && b.queue.length === 0);
      if (ws) {
        const breakers = Units.count('A', u => u.kind === 'catapult' || u.kind === 'trebuchet');
        const heavy = ws.level >= 3 && ai.res.gold >= 70;
        const key = heavy ? 'trebuchet' : 'catapult';
        if (breakers < 4 && this.affordFree(CFG.BUILDINGS.siege.train[key].cost)) Bld.train(ws, key);
      }
    }
  },

  // send an idle nearby soldier to guard a working sapper (they don't fight back)
  _escort(sapper) {
    if (!sapper.task) return;
    const gx = sapper.task.sx, gy = sapper.task.sy;
    const guard = S.units.find(u => u.owner === 'A' && Units.isMilitary(u) && !Units.isNaval(u) &&
      u.kind !== 'siegetower' && !u.tUnit && !u.tBld &&
      !(u.task && (u.task.type === 'raid' || u.task.type === 'attack')) &&
      Math.hypot(u.x - sapper.x, u.y - sapper.y) < 16);
    if (guard) {
      guard.task = { type: 'move', x: gx, y: gy }; guard.anchor = { x: gx + 0.5, y: gy + 0.5 }; Units.setPath(guard, gx, gy);
      this.detail(guard, 'escort', 3);
    }
  },

  /* A DETAIL OUTLIVES THE DAY'S BLANKET STANCE (tests/rival-geo.mjs). The last
     act of daily() puts every soldier that is not raiding or scouting back in
     the Defend stance — and the escorts, engines and hull screens that
     EARLIER blocks of the same day had just sent out all carry a plain walk
     order, so every one of them was recalled the moment it arrived (measured:
     221 of 221 field escorts re-leashed the same tick; none at its post two
     days later). A soldier on a named errand keeps it until the errand's own
     clock runs out; the dispatcher re-issues it while the need lasts. The
     flag rides in the save with the unit (absent = none). */
  detail(u, kind, days) { u.detail = { kind, until: S.day + (days || 2) }; u.defend = false; },
  onDetail(u) {
    if (!u.detail) return false;
    if (S.day > u.detail.until) { u.detail = null; return false; }
    return true;
  },

  /* Does opening (x,y) actually OPEN anything? Two honest questions, either
     may say yes:
       1. Does the cut tile itself border passable ground the army canNOT
          already reach? Then one cut connects it — a real lane.
       2. If not, the lane must be able to CONTINUE tile by tile: march
          toward the aim, virtually opening each lane tile as we go, and ask
          of every water tile whether a deck could REALLY be laid there —
          the same land-on-opposite-sides rule as Terraform.bridgeCrossing,
          with the lane's already-opened tiles counting as landings, exactly
          as built bridges do. Open water fails (a mid-lake deck has water
          on both far sides, and always will); a strait, a 2-wide neck with
          land beyond, or a tier-3 clear/reclaim chain passes.
     A one-tile inlet at a lake's southern tip fails both — its banks are
     the same shore (walkable around the notch) and the lake beyond has no
     spannable run — which is exactly the "silly bridge" a real game's
     sapper spent days marching to, aimed at water it could never actually
     cross. Every sapper-employment site (the campaign breach scorer, the
     stall-breacher, the offensive line walk) asks this before committing
     the corps to a tile. `reach` is the owner-aware land mask
     (aiLandReach); no mask / no aim → judge nothing, allow. */
  _breachOpens(x, y, aim, reach, tier) {
    if (!reach || !aim) return true;
    if (tier == null) tier = Units.sapperTier('A');
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, ny = y + oy;
      if (MapGen.inB(nx, ny) && Path.passable(nx, ny, 'A') && !reach[MapGen.idx(nx, ny)]) return true;
    }
    const opened = new Set([x + ',' + y]);
    // could this tile serve as a deck's landing, once the lane reaches it?
    const landV = (nx, ny) => {
      if (!MapGen.inB(nx, ny)) return false;
      if (opened.has(nx + ',' + ny)) return true;   // a lane tile we will have opened by then
      const t = S.map.terrain[MapGen.idx(nx, ny)];
      if (t === T.WATER || t === T.MOAT) return !!(S.map.bridge && S.map.bridge[MapGen.idx(nx, ny)]);
      if (Terraform.CLEARABLE[t]) return tier >= 3;   // a landing the corps can clear
      return Path.passable(nx, ny, 'A');
    };
    const spannableV = (nx, ny) => (landV(nx - 1, ny) && landV(nx + 1, ny)) ||
                                   (landV(nx, ny - 1) && landV(nx, ny + 1));
    const dx = aim.x - x, dy = aim.y - y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    for (let s = 1; s <= 8; s++) {
      const nx = Math.round(x + ux * s), ny = Math.round(y + uy * s);
      if (!MapGen.inB(nx, ny)) return false;
      if (Path.passable(nx, ny, 'A')) return !reach[MapGen.idx(nx, ny)];
      const t = S.map.terrain[MapGen.idx(nx, ny)], water = (t === T.WATER || t === T.MOAT);
      if (water && tier >= 2 && spannableV(nx, ny)) { opened.add(nx + ',' + ny); continue; }
      if (water && tier >= 3 && Terraform.isMoundable(nx, ny, 'A')) { opened.add(nx + ',' + ny); continue; }
      if (!water && tier >= 3 && Terraform.isClearable(nx, ny)) { opened.add(nx + ',' + ny); continue; }
      return false;   // a belt the corps has no tool for — that is no lane
    }
    return false;     // eight tiles of barrier toward the aim — that is no lane
  },

  /* OFFENSIVE breach — walk the line from our hall toward the player's and clear
     the first resource wall (tier 3) or bridge the first water (tier 2) that
     blocks it, opening a shorter/surprise attack lane the army then routes
     through. The sapper is escorted (it can't defend itself). */
  offensiveBreach(idle, read) {
    const atc = Bld.tcOf('A'), ptc = read.knownTC || read.anchor; if (!atc || !ptc) return false;
    const tier = Units.sapperTier('A');
    const reach = this.aiLandReach();
    const dx = ptc.x - atc.x, dy = ptc.y - atc.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    for (let s = 3; s < len - 2; s++) {
      const x = Math.round(atc.x + ux * s), y = Math.round(atc.y + uy * s);
      if (!MapGen.inB(x, y)) continue;
      if (!this._breachOpens(x, y, ptc, reach, tier)) continue;   // a cut that opens nothing is no cut
      if (tier >= 3 && Terraform.isClearable(x, y) && Units.assignTerraform(idle, x, y)) { this._escort(idle); return true; }
      if (tier >= 2 && Terraform.bridgeable(x, y) && !Bld.bridgeAt(x, y) && Units.assignTerraform(idle, x, y)) { this._escort(idle); return true; }
      // no plank crossing here? a Lv-3 corps can reclaim a short land-bridge across
      // the near-shore shallows instead (costs stone/wood — only if it can pay)
      if (tier >= 3 && Terraform.isMoundable(x, y, 'A') &&
          (S.map.terrain[MapGen.idx(x, y)] === T.WATER || S.map.terrain[MapGen.idx(x, y)] === T.MOAT) &&
          Bld.canAfford(CFG.TERRAFORM.moundCost, S.ai.res) &&
          Units.assignTerraform(idle, x, y, 'mound')) { this._escort(idle); return true; }
    }
    return false;
  },

  /* A raid party bogged down short of its objective (combat.js records ai.stall
     whenever a party can't reach its aim — a river, a lake, or a belt of forest/
     rock/orchard severs the approach). Rush an idle sapper to BREACH the obstacle
     right where the assault stalled, spanning outward from the stall point toward
     the objective: clear-cut the woods, bridge the water, or reclaim a land-bridge
     across the shallows — whichever blocks the lane first. This is what turns
     "soldiers chilling at the tree line" into "sappers open a gap, army pours in".
     Records ai.stallClearT when the blocker is a resource wall it can't yet cut
     (tier < 3) so the chief invests in a higher-tier engineering corps. */
  breachStall(read) {
    const ai = S.ai, st = ai.stall;
    if (!st || S.day - (st.t || 0) > 3) return false;      // no fresh stall on record
    const tier = Units.sapperTier('A');
    if (tier < 1) return false;                            // no engineering corps at all
    const aim = read.knownTC || read.anchor || st;   // fog-honest: never the true hall
    const reach = this.aiLandReach();
    const dx = aim.x - st.x, dy = aim.y - st.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    // first, learn what's actually blocking the lane so the chief can react even
    // when it can't breach yet (needs a higher-tier corps). Persist the signal on
    // `ai` (not ai.stall, which combat rebuilds each frame) so bestBuild sees it.
    const idle = S.units.find(u => u.owner === 'A' && u.kind === 'sapper' && (!u.task || u.task.type === 'move'));
    for (let s = 0; s <= 8; s++) {
      const x = Math.round(st.x + ux * s), y = Math.round(st.y + uy * s);
      if (!MapGen.inB(x, y)) continue;
      const terr = S.map.terrain[MapGen.idx(x, y)];
      const clearable = Terraform.isClearable(x, y);
      const water = terr === T.WATER || terr === T.MOAT;
      // a blocker only counts (for breaching AND for the tier-investment
      // signals) if cutting it would actually open new ground — an inlet the
      // army can walk around must not draw the corps or the treasury
      if ((clearable || water) && !this._breachOpens(x, y, aim, reach, tier)) continue;
      if (clearable && tier < 3) ai.stallClearT = S.day;              // woods we can't cut yet
      // WATER WE CAN'T SPAN YET. Bridging needs a tier-2 corps; with only a
      // level-1 camp the chief would sit a siege train on the bank for the rest
      // of the game (a real game: ten engines parked across a moat, day 164).
      // Record it so the works get the upgrade that unblocks the assault.
      if (water && tier < 2 && Terraform.bridgeable(x, y) && !Bld.bridgeAt(x, y)) ai.stallBridgeT = S.day;
      if (!idle) continue;                                            // note the blocker, but no sapper to send
      // clear-cut a resource wall (forest / rock / orchard) that blocks the lane
      if (tier >= 3 && clearable && Units.assignTerraform(idle, x, y, 'clear')) { this._escort(idle); return true; }
      // bridge the open water / moat
      if (tier >= 2 && water && Terraform.bridgeable(x, y) && !Bld.bridgeAt(x, y) && Units.assignTerraform(idle, x, y, 'bridge')) { this._escort(idle); return true; }
      // reclaim a short land-bridge across near-shore shallows (costs stone/wood)
      if (tier >= 3 && water && Terraform.isMoundable(x, y, 'A') &&
          Bld.canAfford(CFG.TERRAFORM.moundCost, ai.res) && Units.assignTerraform(idle, x, y, 'mound')) { this._escort(idle); return true; }
    }
    return false;
  },

  /* SAPPER employment — the rival terraforms too. DEFENSIVELY a threatened or
     turtling chief moats its perimeter seams (layering with towers/walls);
     OFFENSIVELY a pusher breaches a resource wall or bridges water to open a lane
     to the player. Its sappers are escorted and the reachability clamp keeps it
     from sealing itself in. Scaled by the creativity dial (Hard terraforms
     cleverly, Calm sparingly). */
  terraform(read) {
    if (!window.Terraform) return;
    const ai = S.ai, tc = Bld.tcOf('A'); if (!tc) return;
    if (Units.sapperTier('A') < 1) return;
    const idle = S.units.find(u => u.owner === 'A' && u.kind === 'sapper' && (!u.task || u.task.type === 'move'));
    if (!idle) return;
    const P = this.persona();
    // OFFENSIVE first when pushing and we've found the player — open a lane in
    if ((ai.posture === 'PUSH' || ai.posture === 'PRESSURE') && read.anchor &&
        Units.sapperTier('A') >= 2 && G.rand() < 0.55 * this.creativity() &&
        this.offensiveBreach(idle, read)) return;
    const defensive = ai.posture === 'DEFEND' || P.walls || read.underThreat || read.homeExposed > 3;
    if (!defensive) return;
    // Calm chiefs terraform sparingly; craft rises with creativity/difficulty
    if (G.rand() > 0.35 + 0.6 * this.creativity()) return;
    const cx = Bld.cx(tc) | 0, cy = Bld.cy(tc) | 0, ptc = this.knownPlayerTC();
    // A Lv-3 corps also raises earth berms on the threatened flank: passable but
    // 4x slower to cross, so an assault crawls through the wall/tower killzone.
    // Quarry-heavy, so only when the treasury can bear it.
    if (Units.sapperTier('A') >= 3 && ptc && Bld.canAfford(CFG.TERRAFORM.moundCost, ai.res) &&
        G.rand() < 0.4 * this.creativity()) {
      const mc = [];
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        const d = Math.hypot(dx, dy); if (d < 2.5 || d > 6) continue;
        const x = cx + dx, y = cy + dy;
        if (!Terraform.isMoundable(x, y, 'A')) continue;
        const terr = S.map.terrain[MapGen.idx(x, y)];
        if (terr === T.WATER || terr === T.MOAT) continue;              // berms on land, not reclamation here
        if ((dx * (ptc.x - cx) + dy * (ptc.y - cy)) <= 0) continue;     // the player-facing side only
        mc.push({ x, y, s: (6 - Math.abs(d - 4) * 0.3) + G.rand() * 0.5 });
      }
      mc.sort((a, b) => b.s - a.s);
      for (let k = 0; k < Math.min(4, mc.length); k++)
        if (Units.assignTerraform(idle, mc[k].x, mc[k].y, 'mound')) { this._escort(idle); return; }
    }
    const dryOK = P.walls || ai.posture === 'DEFEND';   // only turtles bother with dry trenches
    // scan a defensive BAND around town for the best dig — a water-adjacent tile
    // (floods to a moat) beats a dry trench, the player-facing side beats the
    // rear, and the clamp keeps us from sealing ourselves in. Walls sit ON the
    // seams, so the moat layer forms just outside them.
    const cand = [];
    const bldAdj = (x, y) => { for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const bb = Bld.at(x + ox, y + oy); if (bb && bb.owner === 'A') return true; } return false; };
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const d = Math.hypot(dx, dy); if (d < 2.5 || d > 6) continue;
      const x = cx + dx, y = cy + dy;
      if (!Terraform.isDiggable(x, y)) continue;
      // NEVER dig among the huts — a moat/trench that touches a building threads a
      // waterway straight through the town (houses stranded, ugly, impassable). The
      // moat layer belongs on the OUTER perimeter, clear of the built-up ground.
      if (bldAdj(x, y)) continue;
      const water = Terraform.waterAdj(x, y);
      if (!water && !dryOK) continue;
      if (Terraform.digWouldSeal(x, y)) continue;
      let s = (water ? 6 : 1) - Math.abs(d - 4) * 0.3;
      if (ptc && (dx * (ptc.x - cx) + dy * (ptc.y - cy)) > 0) s += 2;   // moat the threatened flank
      s += G.rand() * 0.5;
      cand.push({ x, y, s });
    }
    cand.sort((a, b) => b.s - a.s);
    /* …AND THE DITCH NEVER SHUTS THE TOWN (validated on the pick, a few
       deep). Terraform.digWouldSeal only asks that 24 tiles stay round the
       hall, and never asks at all about a ditch beside water — so a ring of
       trench could close at radius four with the whole town inside it. A
       dug tile is asked the stone's own two questions: does the ring still
       open, and is no marchable ground cut away. */
    for (let k = 0; k < Math.min(6, cand.length); k++) {
      const c = cand[k];
      if (this.wallWouldSeal(tc, c.x, c.y) || this.corkedGround(tc, { x: c.x, y: c.y })) continue;
      if (Units.assignTerraform(idle, c.x, c.y)) { this._escort(idle); return; }
    }
  },

  // debug overlay (window.DEBUG_AI = true): a compact dump of the world read,
  // so QA can see what the chief perceives before any behavior depends on it
  _drawRead() {
    let el = document.getElementById('aiDebug');
    if (!el) {
      el = document.createElement('pre');
      el.id = 'aiDebug';
      el.style.cssText = 'position:fixed;left:6px;top:calc(var(--safe-top) + 92px);z-index:40;' +
        'margin:0;padding:6px 8px;background:rgba(10,8,5,0.82);color:#8fe08f;font:10px/1.35 monospace;' +
        'border:1px solid #3a3324;border-radius:6px;pointer-events:none;white-space:pre;max-width:60vw;';
      document.body.appendChild(el);
    }
    const r = S.ai.read, P = this.persona(), mem = S.ai.memory || {};
    el.textContent = [
      `RIVAL ${P.name}${S.ai.posture ? ' · ' + S.ai.posture : ''}  day ${r.day}`,
      `power  me ${r.myPower} vs ${r.foePower}  ratio ${r.powerRatio.toFixed(2)}  trend ${r.foeTrend > 0 ? '↑' : r.foeTrend < 0 ? '↓' : '–'}`,
      `foe army  home ${r.foeHome} away ${r.foeAway}  ${r.foeVuln ? 'VULN!' : ''}`,
      `foe comp  cav ${r.foeCav} arch ${r.foeArch} melee ${r.foeMelee} siege ${r.foeSiege}` +
        `${r.foeCavHeavy ? ' [CAV]' : ''}${r.foeArchHeavy ? ' [ARCH]' : ''}`,
      `foe def  walls ${r.foeWall} towers ${r.foeTower}  weakFlank def ${r.weakFlank ? r.weakFlank.def : '-'}`,
      `soft targets ${r.softCount}`,
      `econ  me ${r.myEcon | 0} vs ${r.foeEcon | 0}  edge ${r.econEdge | 0}  tempo ${r.aheadTempo}`,
      `home threat ${r.threat}${r.underThreat ? ' UNDER ATTACK' : ''}  building ${r.underCon}`,
      `creativity ${this.creativity().toFixed(2)}  gaps ${r.homeGapCount}(w${r.homeGapWidest})` +
        `${mem && mem.hitFlank ? '  hitFlank ' + mem.hitFlank.x + ',' + mem.hitFlank.y : ''}` +
        `${mem && mem.foeMassed ? '  foeMassed ' + mem.foeMassed : ''}`,
    ].join('\n');
  },

  /* ============================================================================
     SIEGE CAMPAIGN — five named ways to crack a town the army can't just walk into.
     When the chief knows where the player is but its raids can't get in (walled in,
     or cut off by a lake / a belt of woods), it stops flinging bodies at the same
     stone. It PROBES the defenses, PICKS one of five strategies (at random, among
     the ones the ground and its tech actually allow), BUILDS the force that plan
     needs, commits a round or two — and if it fails, ROTATES to a different plan it
     hasn't tried yet. So the assault is intelligent AND never a memorisable script.

       IRONBELLY — a siege train: catapults/trebuchets batter a wall segment open.
       MUDLARK   — engineers bridge the water / clear-cut a NEW land lane in.
       TIDEWRACK — an amphibious landing: transports ferry troops, warships screen.
       HIGHREACH — siege towers roll to the wall and pour infantry over the top.
       WARHORN   — a massed combined-arms rush at the single least-defended seam.
     ========================================================================== */
  CAMPAIGNS: ['IRONBELLY', 'MUDLARK', 'TIDEWRACK', 'HIGHREACH', 'WARHORN'],
  CAMPAIGN_CRY: {
    IRONBELLY: '⚔ The rival wheels up a siege train — stone will answer your walls!',
    MUDLARK:   '⚔ Rival engineers move out to carve a new road to your gates!',
    TIDEWRACK: '⛵ Sails on the water — the rival is mounting a landing on your shore!',
    HIGHREACH: '⚔ Siege towers roll forward — the rival means to come over your walls!',
    WARHORN:   '📯 A warhorn sounds — the rival hurls its whole host at your weakest gate!',
  },

  /* ===================================================================
     THE LIE OF THE LAND — AI.geo(): ONE strategic read of the MAP per day
     tick, for every other block to consume (tests/rival-geo.mjs).

     The chief used to know its own ring, its own reach and nothing else:
     no block could say whether the town stood on an island, how much of
     the world lay across the water, or whether the enemy could be walked
     to at all — so the same build order and the same land search ran on a
     valley and on an archipelago, and the fleet code (which works) sat
     behind gates that only a land war could open.

     EVERYTHING IS DERIVED FROM THE TILES, never from a landform's name —
     so a landform added to the generator tomorrow is read by construction.
     The shape of the land is the chief's own map knowledge (the rule
     aiLandReach, plot and _assaultShore have always followed); what stands
     on it is not: the only enemy fact read here is ai.read's anchor, which
     is the chief's own memory. Explored shares come from ai.seen.

       home          the ground its people can walk today (aiLandReach)
       lab           per tile: > 0 a DRY land mass id, < 0 a WATER body id
       homeMass      the land mass the hall stands on
       seaHome[b]    water bodies its own coast touches (it can launch there)
       massBySea[m]  land masses that one of those seas also touches
       walkMass[m]   land masses its people can set foot on today
       beyond        open ground on its OWN mass it cannot walk to (woods,
                     rock or stone between: a cut or a harvest opens it)
       overseas      open ground on OTHER masses its seas reach
       homeExplored  share of its walkable ground it has seen
       foeLand / foeSea / foeMass   how the known enemy can be reached
       seaNeed 0..1  how much the sea matters to this town, today
       seaSearch     blind, its own land walked out, more world over the
                     water: the search is a FLEET's job now
       foeSeaOnly    the known enemy stands on another land mass

     Cost: two flood labellings of a board of at most 65x65, once per day
     tick and block generation (the aiLandReach cache's rule).
     =================================================================== */
  GEO: { overseasMin: 24, explored: 0.85, exploredLate: 0.6, lateDay: 70 },
  geo() {
    const atc = Bld.tcOf('A'); if (!atc) return null;
    if (this._tick) {
      if (!Bld._block) Bld.rebuildBlock();
      const gen = Bld._blockGen || 0, c = this._geoC;
      if (c && c.tick === this._tick && c.gen === gen && c.tc === atc.id) return c.g;
      const g = this._geoRead(atc);
      this._geoC = { tick: this._tick, gen, tc: atc.id, g };
      return g;
    }
    return this._geoRead(atc);
  },
  _geoRead(atc) {
    const W = CFG.W, H = CFG.H, N = W * H, terr = S.map.terrain, ai = S.ai, seen = ai.seen || [];
    const K = this.GEO;
    // what counts as water is the pathfinder's own declaration (Path.floats):
    // a terrain added to it is read as sea here with no edit to this file
    // (a hull's water: Path.sails leaves out the tiles a low bridge spans)
    const wet = i => Path.sails(i);
    const home = this.aiLandReach();
    // --- label every on-board tile: dry masses (> 0) and water bodies (< 0) ---
    const lab = new Int16Array(N), massSize = [0], seaSize = [0], q = new Int32Array(N);
    const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];
    for (let s0 = 0; s0 < N; s0++) {
      if (lab[s0]) continue;
      const sx = s0 % W, sy = (s0 / W) | 0;
      if (!MapGen.onBoard(sx, sy)) continue;
      const w = wet(s0), id = w ? -seaSize.length : massSize.length;
      let head = 0, tail = 0, n = 0;
      q[tail++] = s0; lab[s0] = id;
      while (head < tail) {
        const i = q[head++], x = i % W, y = (i / W) | 0; n++;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d];
          if (!MapGen.onBoard(nx, ny)) continue;
          const j = ny * W + nx;
          if (lab[j] || wet(j) !== w) continue;
          lab[j] = id; q[tail++] = j;
        }
      }
      if (w) seaSize.push(n); else massSize.push(n);
    }
    const homeMass = lab[MapGen.idx(atc.x, atc.y)] || 0;
    // --- the seas its coast touches (big enough to float a yard), and the land they lead to ---
    const seaHome = new Uint8Array(seaSize.length), massBySea = new Uint8Array(massSize.length);
    let homeN = 0, homeSeen = 0, coast = 0;
    // the land masses its people can set foot on today (its own, and any a
    // bridge or a lowered deck already joins to it)
    const walkMass = new Uint8Array(massSize.length);
    if (home) for (let i = 0; i < N; i++) {
      if (!home[i]) continue;
      homeN++; if (seen[i]) homeSeen++;
      if (lab[i] > 0) walkMass[lab[i]] = 1;
      const x = i % W, y = (i / W) | 0;
      let wetSide = false;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (!MapGen.onBoard(nx, ny)) continue;
        const l = lab[ny * W + nx];
        if (l < 0 && seaSize[-l] >= CFG.DOCK_MIN_WATER) { seaHome[-l] = 1; wetSide = true; }
      }
      if (wetSide) coast++;
    }
    let homeWater = 0;
    for (let b = 1; b < seaSize.length; b++) if (seaHome[b]) homeWater += seaSize[b];
    const seaTouch = [];                       // body id -> Set of the masses its shore touches
    for (let i = 0; i < N; i++) {
      const l = lab[i];
      if (l >= 0 || !seaHome[-l]) continue;
      const x = i % W, y = (i / W) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (!MapGen.onBoard(nx, ny)) continue;
        const m2 = lab[ny * W + nx];
        if (m2 > 0) { massBySea[m2] = 1; (seaTouch[-l] || (seaTouch[-l] = new Set())).add(m2); }
      }
    }
    // --- the rest of the walkable world: behind a cut on its own mass, or over the water ---
    let beyond = 0, overseas = 0, overseasSeen = 0;
    const massOpen = new Int32Array(massSize.length);   // open ground per mass that is NOT ours to walk
    for (let i = 0; i < N; i++) {
      const l = lab[i];
      if (l <= 0 || (home && home[i]) || Path.blocksLand(terr[i])) continue;
      if (Bld.at(i % W, (i / W) | 0)) continue;
      massOpen[l]++;
      if (l === homeMass) beyond++;
      else if (massBySea[l]) { overseas++; if (seen[i]) overseasSeen++; }
    }
    // what each of its seas LEADS to: open ground on other masses (a yard on a
    // pond that touches nothing but its own bank leads nowhere)
    const seaLeads = new Int32Array(seaSize.length);
    for (let b = 1; b < seaSize.length; b++) {
      if (!seaTouch[b]) continue;
      for (const m2 of seaTouch[b]) if (m2 !== homeMass) seaLeads[b] += massOpen[m2];
    }
    // --- how the KNOWN enemy can be reached (the chief's own memory, never the truth) ---
    const read = ai.read || {}, anc = read.knownTC || read.anchor || null;
    let foeLand = false, foeSea = false, foeMass = 0;
    if (anc) {
      foeLand = this._reachesTown(home, anc);
      foeMass = MapGen.inB(anc.x, anc.y) ? lab[MapGen.idx(anc.x, anc.y)] : 0;
      foeSea = foeMass > 0 && !!massBySea[foeMass];
    }
    const blind = !anc;
    const homeExplored = homeN ? homeSeen / homeN : 1;
    const world = homeN + beyond + overseas;
    const seaShare = world ? overseas / world : 0;
    const overseasDark = overseas ? 1 - overseasSeen / overseas : 0;
    // the land search is DONE when (nearly) everything it can walk to is seen —
    // or it has been blind a long while with most of it seen (a pocket nobody
    // can be bothered to walk into must not keep the fleet in harbour forever)
    const landDone = blind && (homeExplored >= K.explored ||
      (S.day >= K.lateDay && homeExplored >= K.exploredLate));
    const seaSearch = landDone && overseas >= K.overseasMin && overseasDark > 0.1;
    const foeSeaOnly = !!anc && !foeLand && foeSea && foeMass !== homeMass;
    let seaNeed = seaShare * 0.6;
    if (anc) seaNeed = foeLand ? Math.min(0.35, seaShare * 0.5) : (foeSea ? 1 : seaNeed);
    else if (seaSearch) seaNeed = Math.max(seaNeed, 0.9);
    else if (overseas >= K.overseasMin && homeExplored >= K.exploredLate) seaNeed = Math.max(seaNeed, 0.55);
    return { home, lab, massSize, seaSize, seaHome, massBySea, seaTouch, seaLeads, massOpen, walkMass,
      homeMass, homeN, homeExplored, coast, homeWater,
      beyond, overseas, overseasSeen, overseasDark, seaShare, seaNeed, blind, landDone, seaSearch,
      foeLand, foeSea, foeMass, foeSeaOnly };
  },

  // owner-aware land reachability from the rival hall (passes ITS OWN gates, unlike
  // the generic Path.reachFrom). The frontier of this mask is where a breach connects.
  /* ONE FLOOD PER DAY TICK. Nine callers asked for this full-map flood up to
     nine times a day and each got its own. Inside daily() the world changes
     only through the chief's own placements and razings, which bump
     Bld._blockGen, so (the tick, the generation) keys it exactly — the rule
     the townOut and cork caches already ride on. Outside daily() (a test, a
     per-frame caller) nothing is cached. The mask is shared: read it, never
     write it. */
  aiLandReach() {
    const atc = Bld.tcOf('A'); if (!atc) return null;
    if (this._tick) {
      if (!Bld._block) Bld.rebuildBlock();        // force the lazy grid current before reading the generation
      const gen = Bld._blockGen || 0, c = this._reachC;
      if (c && c.tick === this._tick && c.gen === gen && c.tc === atc.id) return c.mask;
      const mask = this._landReachFlood(atc);
      this._reachC = { tick: this._tick, gen, tc: atc.id, mask };
      return mask;
    }
    return this._landReachFlood(atc);
  },
  _landReachFlood(atc) {
    const W = CFG.W, H = CFG.H, mask = new Uint8Array(W * H), q = [];
    const seed = (x, y) => { if (MapGen.inB(x, y) && Path.passable(x, y, 'A')) { const i = MapGen.idx(x, y); if (!mask[i]) { mask[i] = 1; q.push(i); } } };
    const s = Bld.size('tc');
    for (let dy = -1; dy <= s; dy++) for (let dx = -1; dx <= s; dx++) seed(atc.x + dx, atc.y + dy);
    let h = 0;
    while (h < q.length) { const c = q[h++], cx = c % W, cy = (c / W) | 0; seed(cx + 1, cy); seed(cx - 1, cy); seed(cx, cy + 1); seed(cx, cy - 1); }
    return mask;
  },
  /* CAN FEET GET THERE AT ALL? (tests/rival-geo.mjs) Every order that marches
     men at a point asked nothing about the water in between: a harassing
     pair sent at a field on the far island stood on its own beach under a
     raid order for six days, was let go, and the next pair was sent the
     day the cooldown ran out — 367 soldier-days of standing still in one
     measured game. The question is the LAND MASS, not the road: a target
     behind the enemy's wall or a wood is still marched at (the walk to the
     obstacle is how a siege starts, and a stall there is what arms the
     sappers); a target no foot can ever stand beside is a job for the
     boats. Unknown ground (no hall, no map read) answers yes. */
  walksTo(x, y) {
    const g = this.geo();
    if (!g || !g.walkMass) return true;
    x = Math.round(x); y = Math.round(y);
    if (!MapGen.inB(x, y)) return false;
    let l = g.lab[MapGen.idx(x, y)];
    if (l <= 0) {          // the point itself is water (a dock, a bridge): any bank beside it will do
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!MapGen.inB(x + dx, y + dy)) continue;
        const l2 = g.lab[MapGen.idx(x + dx, y + dy)];
        if (l2 > 0 && g.walkMass[l2]) return true;
      }
      return false;
    }
    return !!g.walkMass[l];
  },

  // does our land touch the player's hall? (a plain raid can walk in — no campaign needed)
  _reachesTown(reach, ptc) {
    if (!reach || !ptc) return false;
    const s = Bld.size('tc');
    for (let dy = -1; dy <= s; dy++) for (let dx = -1; dx <= s; dx++) { const x = ptc.x + dx, y = ptc.y + dy; if (MapGen.inB(x, y) && reach[MapGen.idx(x, y)]) return true; }
    return false;
  },

  /* IS THE ROAD ACTUALLY OPEN? A wall section knocked down for an afternoon is
     not a road: the player's masons put it back and the next host arrives at
     solid stone again. But `_reachesTown` says yes the moment the section
     falls — so the chief tore down its whole siege plan AND the memory of
     everything it had already tried, every single time it broke one stone.
     Then it re-picked from scratch and did the same thing again. That is the
     "it comes back and starts all over" the ring never recovered from.
     A route now has to HOLD for a few days before it counts as a road.
     Counted once per day, whoever asks first. */
  ROUTE_HOLD: 3,
  routeHolds(reach, ptc) {
    const ai = S.ai;
    if (ai.routeDay !== S.day) {
      ai.routeDay = S.day;
      ai.routeOpen = this._reachesTown(reach || this.aiLandReach(), ptc) ? (ai.routeOpen || 0) + 1 : 0;
    }
    return (ai.routeOpen || 0) >= this.ROUTE_HOLD;
  },

  // study the player's town + the ground to it, so a strategy is chosen on evidence
  probeAssault(read, reach) {
    // the anchor stands in for a never-found hall (tests/rival-crossing.mjs):
    // without it this returned null and campaignSelect could never pick a plan
    const atc = Bld.tcOf('A'), ptc = read.knownTC || read.anchor;
    if (!atc || !ptc) return null;
    reach = reach || this.aiLandReach();
    const W = CFG.W, H = CFG.H, idx = MapGen.idx, tier = Units.sapperTier('A');
    const rc = (x, y) => MapGen.inB(x, y) && reach[idx(x, y)];
    const adjReach = (x, y) => rc(x + 1, y) || rc(x - 1, y) || rc(x, y + 1) || rc(x, y - 1);
    const ctx = { ptc, tier, landToTown: false, meleeWall: null, siegeWall: null, breach: null, shore: null, wallSeam: null, lane: null };
    // only what we've SEEN of their town (fog binds the chief) — this is exactly the
    // recon its scouts/soldiers/villagers have gathered, and it's what the strategy
    // score below reads, so probing a flank literally changes which plan gets picked
    const kb = S.ai.knownB || {}, blds = [], forts = [], towersK = [];
    for (const k in kb) { const b = kb[k]; if (b.owner !== 'P') continue; blds.push(b); if (b.key === 'wall' || b.key === 'gate') forts.push(b); else if (b.key === 'tower') towersK.push(b); }
    const targets = blds.length ? blds : [{ x: ptc.x, y: ptc.y, key: 'tc' }];
    // can our land walk up to (melee/batter) any known structure?
    let bestMelee = null, bmd = 1e9;
    for (const b of targets) {
      const bx = b.x + 0.5, by = b.y + 0.5;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = b.x + dx, y = b.y + dy;
        if (rc(x, y)) { const d = Math.hypot(x + 0.5 - bx, y + 0.5 - by); if (d <= 1.6 && d < bmd) { bmd = d; bestMelee = b; } }
      }
    }
    ctx.landToTown = !!bestMelee;
    ctx.meleeWall = bestMelee && (bestMelee.key === 'wall' || bestMelee.key === 'gate') ? bestMelee : null;
    // can our land stand within siege reach (~8) of a known wall to bombard it?
    let bestSiege = null, bsd = 1e9;
    for (const b of (forts.length ? forts : targets)) {
      for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
        const x = b.x + dx, y = b.y + dy; if (!rc(x, y)) continue;
        const d = Math.hypot(dx, dy); if (d <= 8 && d < bsd) { bsd = d; bestSiege = b; }
      }
    }
    ctx.siegeWall = bestSiege;
    /* MUDLARK: where to open the lane. This used to take the breachable frontier
       tile NEAREST THE HALL, which quietly meant "the tile facing the player,
       whatever it costs to break" — and on a lake shore that is reclamation, ten
       to twenty seconds and 35 stone a tile, when a treeline two tiles further
       round cuts in four seconds for nothing. Cost the work as well as the
       distance: a cheap tool a little further round beats an expensive one
       straight ahead, and the chief digs the road a person would dig.
       ctx.breachCost carries the winner's price so _campScore can read it. */
    if (tier >= 2) {
      const F = CFG.TERRAFORM;
      // a breach under a known tower's arrows is a dead sapper, not a road — the
      // corps is unarmed and 55hp, so a Lv2 tower kills it in four shots while it
      // works. Weigh each candidate by the KNOWN towers covering it (fog-honest:
      // towersK is only what the scouts have actually seen), priced at ~10 tiles
      // of detour per tower — the chief walks around the killzone like a person.
      const twThreat = (x, y) => { let n = 0; for (const t of towersK) if (Math.hypot(t.x - x, t.y - y) <= 7.5) n++; return n; };
      let best = null, bs = 1e9, bestCost = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = idx(x, y); if (reach[i] || Bld.at(x, y) || !adjReach(x, y)) continue;
        const t = S.map.terrain[i], water = (t === T.WATER || t === T.MOAT);
        // what would it actually take to open this tile? (cheapest tool that works)
        let cost = 0;
        if (water && Terraform.bridgeCrossing(x, y, 'A') && !Bld.bridgeAt(x, y)) cost = F.bridge;
        else if (tier >= 3 && Terraform.isClearable(x, y)) cost = F.clear;
        else if (tier >= 3 && water && Terraform.isMoundable(x, y, 'A'))
          cost = Terraform.reclaimDepth(x, y) >= 2 ? F.reclaimDeep : F.reclaim;
        else continue;
        // …and the cut must actually OPEN something: a bridgeable notch whose
        // far bank is the same shore we already stand on is not a lane, however
        // close to the hall it sits (the "silly inlet bridge" of a real game)
        if (!this._breachOpens(x, y, ptc, reach, tier)) continue;
        // distance to the hall still matters — a cheap cut on the far side of the
        // map is no road at all — but it no longer decides the lane on its own
        const score = Math.hypot(x - ptc.x, y - ptc.y) + cost * 0.8 + twThreat(x, y) * 10;
        if (score < bs) { bs = score; best = { x, y, water }; bestCost = cost; }
      }
      ctx.breach = best;
      ctx.breachCost = best ? bestCost : 0;
    }
    const lanes = this.playerLanes();
    ctx.lane = lanes[0] || null;
    ctx.wallSeam = read.weakFlank || (ctx.lane ? ctx.lane.mid : null);
    ctx.shore = this._assaultShore(reach, ptc);

    /* ---- DISCRIMINATING SIGNALS — turn the recon into evidence each strategy is
       scored on, so the plan fits the weakness the chief actually observed:
         · an undefended far shore  → a landing (Tidewrack)
         · a THIN treeline/water gap → one sapper cut opens it (Mudlark)
         · a long, poorly-towered wall → climb over it (Highreach)
         · an open, lightly-held seam → just storm it (Warhorn) ---- */
    const towersNear = (x, y, r) => { let n = 0; for (const t of towersK) if (Math.hypot(t.x + 0.5 - x, t.y + 0.5 - y) <= r) n++; return n; };
    ctx.towers = towersK.length;
    // TIDEWRACK: how exposed is the beach we'd land on? (towers shred a beachhead)
    ctx.shoreTowers = ctx.shore ? towersNear(ctx.shore.land.x + 0.5, ctx.shore.land.y + 0.5, 6) : 0;
    // MUDLARK: how THICK is the barrier at the breach? march from it toward the player
    // and count the impassable tiles — 1 means a single cut pours the army through.
    if (ctx.breach) {
      const dx = ptc.x - ctx.breach.x, dy = ptc.y - ctx.breach.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      let n = 0;
      for (let s = 0; s < 14; s++) { const x = Math.round(ctx.breach.x + ux * s), y = Math.round(ctx.breach.y + uy * s); if (!MapGen.inB(x, y)) break; if (Path.passable(x, y, 'A')) { if (s >= 1) break; else continue; } n++; }
      ctx.breachThick = Math.max(1, n);
    }
    // HIGHREACH / IRONBELLY: how much wall can our land actually reach, and how well
    // is the target segment towered? (a long wall the towers don't cover = climb it)
    let wallLen = 0;
    for (const f of forts) { for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rc(f.x + ox, f.y + oy)) { wallLen++; break; } }
    ctx.wallReachLen = wallLen;
    const twTarget = ctx.meleeWall || ctx.siegeWall;
    ctx.wallTowers = twTarget ? towersNear(twTarget.x + 0.5, twTarget.y + 0.5, 6) : 0;
    // WARHORN: the least-defended OPEN seam (a real gap in the ring), if reachable
    ctx.openSeam = (ctx.lane && ctx.landToTown) ? { width: ctx.lane.width, def: ctx.lane.def } : null;
    // a building embedded in their ring is a door, not a wall — storming beats siege
    ctx.softDoor = (ctx.lane && ctx.lane.door) || 0;
    /* SEA-ONLY WAR (island starts): a known target, no land road to it, and
       no breach a sapper could ever cut — the fleet stops being the grudging
       last resort and becomes the ONLY resort. One flag, read by the
       campaign scores, the grind order, and (mirrored on AI._seaOnly,
       refreshed here daily while the war is on) the dock/transport
       priorities — so the chief tools up to DELIVER an army before it
       stockpiles one it cannot deliver. */
    ctx.seaOnly = !!(ctx.shore && !ctx.landToTown && !ctx.breach);
    /* ON S.ai, NEVER ON THE MODULE: these two were AI._seaOnly / AI._assaultLane
       and outlived the world that set them — an island war's `true` was read on
       day 5 of the next valley game in the same sitting, which built a dock
       and two transports that idled for 220 hull-days (tests/rival-geo.mjs).
       (AI._assaultLane is still mirrored for tests/amphibious.mjs.) */
    S.ai.seaOnly = ctx.seaOnly;
    S.ai.assaultLane = (ctx.shore && ctx.shore.lane) || null;   // _buildDock steers onto this water
    this._assaultLane = S.ai.assaultLane;
    return ctx;
  },

  /* Evidence-based FIT of each strategy to the defenses the chief has scouted — a
     higher score means "this is the smart way in HERE". This is what makes a large
     undefended lake mean a landing, a one-tile treeline mean a sapper cut, and a
     long open wall mean siege towers — instead of a blind dice roll. */
  _campScore(k, ctx) {
    switch (k) {
      case 'MUDLARK': {   // thinner barrier = more decisive; cutting woods is cleaner than a long bridge
        if (!ctx.breach) return 0;
        let s = 13 - (ctx.breachThick || 4) * 3;
        if (!ctx.breach.water) s += 2;
        return Math.max(1, s);
      }
      case 'TIDEWRACK': { // a landing shines against an undefended shore, dies against towers
        if (!ctx.shore) return 0;
        // when the sea is the ONLY road (no land route, nothing to breach)
        // the fleet's fit rises past every land plan's best — towers still bite
        const base = ctx.seaOnly ? 13 : 9;
        /* AN INFANTRY LANDING CANNOT CRACK A FORTRESS (the s11 bench,
           traced: the beach-learning pass found the town's one untowered
           beach, the open-sand read scored the landing past the commitment
           bar, and the chief sat on TIDEWRACK from day 60 to 102 — zero
           hulls, zero rounds — with eight known towers behind the sand).
           A landing party is infantry by construction, so where land roads
           exist it answers for the WHOLE town it would face, not just its
           beach — the same fog-honest tower count every other score reads.
           A sea-only war keeps the unpenalized fit: with no other road the
           fleet is not optional, and the round accountability owns the rest. */
        const fort = ctx.seaOnly ? 0 : Math.min(6, (ctx.towers || 0) * 0.5 + (ctx.wallReachLen ? 1 : 0));
        return Math.max(0.5, base - (ctx.shoreTowers || 0) * 3 - fort);
      }
      case 'HIGHREACH': { // long wall, few towers → pour over the top where nothing shoots
        if (!ctx.meleeWall) return 0;
        return Math.max(0.5, 4 + Math.min(8, ctx.wallReachLen || 1) - (ctx.wallTowers || 0) * 2.5);
      }
      case 'IRONBELLY': { // battering answers ANY wall (engines outrange towers), so it's steady
        if (!ctx.siegeWall) return 0;
        return Math.max(0.5, 6 + Math.min(3, (ctx.wallReachLen || 1) * 0.5) - (ctx.wallTowers || 0) * 0.6);
      }
      case 'WARHORN': {   // a straight rush wants an OPEN, lightly held gap — worst vs a walled town
        if (!ctx.landToTown) return 0;
        // …or a SOFT DOOR: a hut left standing in their wall line is a gap that
        // merely looks shut. Storm it — no engines, no ladders, just go through.
        const door = Math.min(2, ctx.softDoor || 0) * 3;
        const seam = ctx.openSeam;
        if (!seam) return Math.max(0.5, 1.5 + door);
        return Math.max(0.5, 3 + Math.min(5, seam.width) - (seam.def || 0) * 1.5 + door);
      }
    }
    return 0;
  },

  // a sea lane for a landing: navigable water joining OUR coast to the player's.
  // Returns { embark (our shore tile), land (their shore tile) } or null.
  _assaultShore(reach, ptc) {
    const W = CFG.W, H = CFG.H, idx = MapGen.idx;
    const water = (x, y) => MapGen.inB(x, y) && S.map.terrain[idx(x, y)] === T.WATER;
    const rc = (x, y) => MapGen.inB(x, y) && reach[idx(x, y)];
    const seeds = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++)
      if (water(x, y) && (rc(x + 1, y) || rc(x - 1, y) || rc(x, y + 1) || rc(x, y - 1))) seeds.push({ x, y });
    if (!seeds.length) return null;
    const wr = new Uint8Array(W * H), q = [];
    for (const s of seeds) { const i = idx(s.x, s.y); if (!wr[i]) { wr[i] = 1; q.push(i); } }
    let h = 0;
    while (h < q.length) { const c = q[h++], cx = c % W, cy = (c / W) | 0; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + ox, ny = cy + oy; if (water(nx, ny) && !wr[idx(nx, ny)]) { wr[idx(nx, ny)] = 1; q.push(idx(nx, ny)); } } }
    /* every FAR-shore tile the fleet could beach on — not just the closest.
       The closest beach used to be the whole rule, and it made the chief a
       creature of habit: wave after wave onto the same tree-ringed pocket,
       shot flat by the same defenders. Each candidate now answers for
       itself — is there ROOM to move off the sand, has a landing DIED there
       lately, does a KNOWN tower cover it — and the 20-tile leash to the
       hall only holds while an unburned beach remains inside it. When the
       whole near coast has failed, the fleet rounds the island. */
    const cseen = new Uint8Array(W * H), cands = [];
    for (let i = 0; i < wr.length; i++) {
      if (!wr[i]) continue; const x = i % W, y = (i / W) | 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const lx = x + ox, ly = y + oy;
        if (!MapGen.inB(lx, ly) || !Path.passable(lx, ly) || rc(lx, ly)) continue;   // the FAR (player) shore
        const li = idx(lx, ly);
        if (cseen[li]) continue; cseen[li] = 1;
        cands.push({ x: lx, y: ly, d: Math.hypot(lx - ptc.x, ly - ptc.y) });
      }
    }
    if (!cands.length) return null;
    // a beach a KNOWN tower covers ranks behind open sand — probe for the
    // stretch of coast where nothing shoots before running the gauntlet
    const twr = [];
    const kb = (S.ai && S.ai.knownB) || {};
    for (const k in kb) if (kb[k] && kb[k].key === 'tower') twr.push({ x: (+k) % W, y: ((+k) / W) | 0 });
    for (const c of cands) {
      let g = 0; for (const t of twr) if (Math.hypot(t.x - c.x, t.y - c.y) <= 7) g++;
      c.score = c.d + g * 10;
    }
    cands.sort((a, b) => a.score - b.score);
    const room = new Map();
    const roomy = c => { const i = idx(c.x, c.y); if (!room.has(i)) room.set(i, this._beachRoom(c.x, c.y)); return room.get(i) >= this.BEACH_ROOM; };
    const land = cands.find(c => c.d < 20 && roomy(c) && !this._beachBurned(c.x, c.y))   // the front door: near, open, unbloodied
              || cands.find(c => roomy(c) && !this._beachBurned(c.x, c.y))               // every near beach failed — round the island
              || cands.find(c => c.d < 20 && roomy(c))                                   // ALL beaches have failed: retry the least bad
              || cands.find(c => c.d < 20)                                               // a coast of pockets — the old closest-tile rule
              || null;
    if (!land) return null;
    let embark = null;
    for (const s of seeds) for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const lx = s.x + ox, ly = s.y + oy; if (rc(lx, ly)) { embark = { x: lx, y: ly }; break; } }
    // `lane` is one water tile of the assault body — _buildDock steers the
    // yard onto THIS water so the hulls it floats can actually reach the beach
    return { land, embark, lane: seeds[0] };
  },

  /* ROOM OFF THE SAND — flood out from a candidate beach over passable ground,
     capped tight. A tile ringed by trees floods to two or three tiles: a kill
     pocket where the party stands in the surf and dies to whoever walks up.
     Eight connected tiles within four of the beach is enough ground to form
     up and march inland. */
  BEACH_ROOM: 8,
  _beachRoom(x0, y0) {
    const idx = MapGen.idx, seen = new Set([idx(x0, y0)]), q = [[x0, y0]];
    let n = 0;
    while (q.length && n < this.BEACH_ROOM) {
      const [x, y] = q.shift(); n++;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ox, ny = y + oy;
        if (Math.abs(nx - x0) > 4 || Math.abs(ny - y0) > 4) continue;
        if (!MapGen.inB(nx, ny) || !Path.passable(nx, ny)) continue;
        const i = idx(nx, ny);
        if (seen.has(i)) continue;
        seen.add(i); q.push([nx, ny]);
      }
    }
    return n;
  },

  /* THE BEACH SCORECARD — where a landing has already died. A wave that put
     nobody inside and razed nothing has condemned the BEACH, not just the
     plan: the next fleet must not run the same surf into the same spears.
     A burned beach is shunned for BEACH_GRUDGE days — the board changes (a
     tower falls, a garrison marches off), so nothing is written off forever —
     and "the same beach" means anywhere within BEACH_R tiles, so the fleet
     shifts to a genuinely different stretch of coast, not one tile down. */
  BEACH_R: 5,
  BEACH_GRUDGE: 45,
  _noteBeach(b) {
    const mem = S.ai.memory || (S.ai.memory = {});
    const bl = mem.beaches || (mem.beaches = []);
    const e = bl.find(o => Math.max(Math.abs(o.x - b.x), Math.abs(o.y - b.y)) <= this.BEACH_R);
    if (e) { e.n++; e.day = S.day; e.x = b.x; e.y = b.y; }
    else { bl.push({ x: b.x, y: b.y, n: 1, day: S.day }); if (bl.length > 12) bl.shift(); }
  },
  _beachBurned(x, y) {
    const bl = (S.ai.memory && S.ai.memory.beaches) || [];
    return bl.some(e => S.day - e.day < this.BEACH_GRUDGE &&
      Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= this.BEACH_R);
  },

  _campViable(k, ctx, tc) {
    switch (k) {
      case 'IRONBELLY': return !!ctx.siegeWall && (tc.level >= 3 || Units.count('A', u => Units.isSiege(u) && u.kind !== 'siegetower'));
      case 'HIGHREACH': return !!ctx.meleeWall && (tc.level >= 3 || Units.count('A', u => u.kind === 'siegetower'));
      case 'WARHORN':   return ctx.landToTown;
      case 'MUDLARK':   return !!ctx.breach && (tc.level >= 2 || Units.sapperTier('A') >= 1);
      case 'TIDEWRACK': return !!ctx.shore && (tc.level >= 2 || S.buildings.some(b => b.owner === 'A' && b.key === 'dock'));
    }
    return false;
  },

  // a score at/above this means a GENUINE soft spot the chief should exploit; below
  // it, no angle is really open, so it stops shopping and commits to the grind.
  CAMP_OPENING: 7,

  /* THE SCORECARD — punch, block, punch differently. The chief remembers how
     each named plan actually FARED against this particular player: a plan that
     drew blood is worth returning to, a plan that spent two rounds achieving
     nothing sinks down the list. Crucially the memory FADES (~60 days), because
     the board keeps changing — a landing that was hopeless before the dock was
     grown, or a bridge that was impossible at a tier-1 corps, deserves another
     look later. So nothing is ever permanently written off, and nothing is
     repeated forever either. */
  _noteStrat(k, verdict, deep) {
    const mem = S.ai.memory || (S.ai.memory = {});
    const sl = mem.strat || (mem.strat = {});
    const e = sl[k] || (sl[k] = { tries: 0, prog: 0, dry: 0, last: 0 });
    e.tries++; e.last = S.day;
    // the closest this plan has EVER carried the host to their hall — the yardstick
    // "are we getting further in than last time?" is measured against
    if (deep != null && deep < (e.deep != null ? e.deep : 1e9)) e.deep = deep;
    if (verdict === 'BROKE') { e.prog++; e.dry = Math.max(0, e.dry - 1); }
    else if (verdict === 'CLOSER') { /* real ground gained, but not in — neutral */ }
    else e.dry++;
  },

  /* ================= DID WE ACTUALLY GET IN? =========================
     A siege round used to be scored "did we destroy something / knock 10% off
     their fortifications". Walls and gates are ordinary buildings, so razing
     ONE wall section satisfied both at once — which is how a real game went:
     the chief broke a section every round, was wiped out before it could walk
     through, scored itself a winner, and battered the same stone for the rest
     of the game. It never tried the sapper's road because by its own books it
     was succeeding.

     The honest question is PENETRATION: did the host get inside the town?
     That is universal in a way "razed a building" is not —
       · a player with no walls  → raiders reach the hall at once, so plain
         assault reads as working and the chief doesn't invent problems;
       · a walled town           → nothing counts until someone is actually
         through the gap, so one section down and everyone dead is a DRY round;
       · a moat                  → never penetrable by battering, so the plan
         rotates and the bridging road gets its turn.
     `INSIDE_R` is measured from the hall, comfortably inside the R=6 ring
     `playerLanes` treats as the perimeter — reaching the lane mouth is NOT
     getting in. Razing counts too, but only for a NON-fortification building
     in the town core: an outlying farm proves nothing, and a wall section
     least of all. */
  INSIDE_R: 4,

  // sampled every frame from Combat.aiRaidSeek — must stay O(1). camp.aim is the
  // hall's centre, cached at round start so this never walks the building list.
  notePenetration(u) {
    const camp = S.ai && S.ai.camp;
    if (!camp || !camp.rounds || !camp.aim) return;
    const d = Math.max(Math.abs(u.x - camp.aim.x), Math.abs(u.y - camp.aim.y));
    if (d < (camp.deep != null ? camp.deep : 1e9)) camp.deep = d;
    if (d > this.INSIDE_R) return;
    const ids = camp.inIds || (camp.inIds = []);
    if (ids.length < 12 && ids.indexOf(u.id) < 0) ids.push(u.id);   // bounded: it only has to prove "more than one"
  },

  // buildings in the player's TOWN CORE — no walls, no gates, no towers. Razing
  // one of these means we were inside; razing a field hut on the far ridge doesn't.
  _foeCoreCount() {
    const ptc = Bld.tcOf('P'); if (!ptc) return 0;
    const cx = Bld.cx(ptc), cy = Bld.cy(ptc), R = this.INSIDE_R + 2;
    let n = 0;
    for (const b of S.buildings) {
      if (b.owner !== 'P' || b.key === 'wall' || b.key === 'gate' || b.key === 'tower') continue;
      if (Math.max(Math.abs(Bld.cx(b) - cx), Math.abs(Bld.cy(b) - cy)) <= R) n++;
    }
    return n;
  },
  /* A NEW PLAN STARTS FROM A CLEAN SLATE. Only `rounds`/`dry`/`surge` were being
     cleared, so the previous plan's `roundEnd` stayed set — and the idle-dry
     clock is gated on `!camp.roundEnd`, so it could never fire. A real game had
     MUDLARK holding the slot from day 177 to 214 with a stale roundEnd of 161,
     digging away, answerable to nothing. Wipe the whole round record. */
  _campReset(camp) {
    camp.since = S.day; camp.rounds = 0; camp.dry = 0; camp.surge = 0;
    camp.roundEnd = null; camp.pushDay = S.day; camp.evalDay = S.day;
    camp.deep = null; camp.inIds = []; camp.partyIds = []; camp.partyN = 0;
    camp.aim = null; camp.pending = null; camp.mudReach = null;
    camp.beach = null; camp.sailIds = null;
    camp.baseBld = Bld.list('P').length;
  },
  _campLearn(k) {
    const sl = (S.ai.memory && S.ai.memory.strat) || {};
    const e = sl[k]; if (!e) return 0;
    const fade = Math.max(0, 1 - (S.day - (e.last || 0)) / 60);
    return (e.prog * 2.5 - e.dry * 3) * fade;
  },
  // fit to the ground the chief has scouted, PLUS what it has learned trying
  _campFit(k, ctx) { return this._campScore(k, ctx) + this._campLearn(k); },
  // total HP of the player's walls/gates/towers — the grind's progress yardstick, so
  // a siege line steadily chipping stone isn't misjudged as "failing" for not yet
  // razing a whole building.
  _foeFortHp() {
    let hp = 0;
    for (const b of S.buildings) if (b.owner === 'P' && (b.key === 'wall' || b.key === 'gate' || b.key === 'tower')) hp += b.hp || 0;
    return hp;
  },
  // the reliable GRIND when no soft spot exists: batter a reachable wall (siege
  // outranges towers, so it breaks any ring given time); if no wall is even
  // reachable, OPEN a lane first — bridge (Mudlark), then a landing (Tidewrack) —
  // which then makes a wall reachable and Ironbelly takes over. `tried` demotes a
  // fallback that couldn't assemble its force, cycling back to Ironbelly when spent.
  _grindFallback(ctx, tc, best, tried) {
    // an island war grinds by SEA first — battering and bridging assume
    // ground the army can stand on, and there is none on the far shore
    const order = ctx.seaOnly ? ['TIDEWRACK', 'IRONBELLY', 'MUDLARK']
                              : ['IRONBELLY', 'MUDLARK', 'TIDEWRACK'];
    return order.find(k => this._campViable(k, ctx, tc) && tried.indexOf(k) < 0)
        || order.find(k => this._campViable(k, ctx, tc))
        || best;
  },

  // choose (or hold) a siege-campaign strategy when a plain raid can't get in
  campaignSelect(read) {
    // the anchor stands in for a never-found hall once the war is stuck —
    // which is exactly when TIDEWRACK/MUDLARK stop being unreachable code
    const ai = S.ai, ptc = read.knownTC || read.anchor;
    const attack = ai.posture === 'PUSH' || ai.posture === 'PRESSURE';
    ai.camp = ai.camp || { strat: null, since: 0, rounds: 0, tried: [], baseBld: 0, grind: false };
    if (!ptc || !attack) { ai.camp.strat = null; ai.camp.grind = false; return; }
    /* THE ROAD IS CHECKED EVERY DAY, campaign or no campaign. This used to sit
       BELOW the "a live plan is left alone" early return, so while an
       opportunistic plan held the slot the check never ran at all — harmless
       when razing anything ended the plan, fatal once plans are judged on
       getting inside, because then nothing could stand a siege down and the
       chief kept a siege train up against a town it could have walked into. */
    const reach = this.aiLandReach();
    const roadHolds = this.routeHolds(reach, ptc);     // ticks the daily counter
    const openNow = (ai.routeOpen || 0) > 0;           // reachable on today's check
    const wallStalled = !!(ai.memory && ai.memory.wallStop);
    // a road that HOLDS stands down any plan, live or not — no siege train is
    // needed for a town we can march into
    if (roadHolds && !wallStalled) { ai.camp.tried = []; ai.camp.strat = null; ai.camp.grind = false; return; }
    // …and with no plan running, today's plain open route is reason enough not
    // to start one. Only TEARING DOWN a live plan needs the hole to have held.
    if (!ai.camp.strat && openNow && !wallStalled) { ai.camp.tried = []; ai.camp.grind = false; return; }
    /* A LIVE PLAN THAT IS PHYSICALLY BEACHED gets re-opened. An opportunistic
       plan is normally left alone to run its round — but a host bogged on the
       far bank of a moat isn't "in progress", it's stuck, and the answers
       (bridge it, or sail around it) can never be chosen while the old plan
       holds the slot. A real game ended with ten engines parked across a moat
       for a hundred days because WARHORN kept renewing itself. Only land plans
       can be beached this way, and only after the plan has had time to work. */
    const beached = ai.camp.strat && ai.stall && S.day - (ai.stall.t || 0) <= 2 &&
      S.day - (ai.camp.since || 0) >= 8 &&
      ai.camp.strat !== 'MUDLARK' && ai.camp.strat !== 'TIDEWRACK';
    if (ai.camp.strat && !ai.camp.grind && !beached) return;
    if (beached) {
      if (ai.camp.strat && ai.camp.tried.indexOf(ai.camp.strat) < 0) ai.camp.tried.push(ai.camp.strat);
      ai.camp.strat = null;
    }
    const tc = Bld.tcOf('A'); if (!tc) return;
    const ctx = this.probeAssault(read, reach); if (!ctx) return;
    const viable = this.CAMPAIGNS.filter(k => this._campViable(k, ctx, tc));
    let pool = viable.filter(k => ai.camp.tried.indexOf(k) < 0);
    if (!pool.length) {
      /* EVERY PLAN HAS HAD ITS TURN — start the wheel again, but NOT on the plan
         we just walked away from. Wiping `tried` outright meant the chief gave
         up on a strategy and then immediately re-picked the very same one,
         which is how "it rotates" turned into "it rotates back to this". */
      const last = ai.camp.strat || ai.camp.tried[ai.camp.tried.length - 1];
      ai.camp.tried = (last && viable.length > 1) ? [last] : [];
      pool = viable.filter(k => ai.camp.tried.indexOf(k) < 0);
    }
    if (!pool.length) return;                           // nothing the ground allows — fall back to raids
    // EVIDENCE-DRIVEN CHOICE: score every viable plan by fit to the scouted defenses;
    // a light jitter only separates near-ties, so a clearly softer angle always wins.
    let strat = null, best = -1e9;
    for (const k of pool) { const s = this._campFit(k, ctx) + G.rand() * 1.2; if (s > best) { best = s; strat = k; } }
    if (!strat) return;
    // GRIND re-evaluation. While the plan we're grinding can STILL hit its target,
    // we keep battering and only break off for a GENUINE new opening (a different
    // plan that now clears the threshold) — that's what stops it thrashing.
    if (ai.camp.strat && ai.camp.grind) {
      if (this._campViable(ai.camp.strat, ctx, tc)) {
        if (best >= this.CAMP_OPENING && strat !== ai.camp.strat) {
          ai.camp.strat = strat; ai.camp.grind = false; AI._campReset(ai.camp);
          G.foeNote(this.CAMPAIGN_CRY[strat]);
        }
        return;
      }
      // …but the grind's own plan has EVAPORATED — the wall it battered is razed, or
      // the player just moated / forted us off so no wall is reachable to batter at
      // all. Battering nothing is the "chief just sits there" bug: adapt now, and
      // reconsider EVERY plan (even ones we'd shelved) so the best lane we can still
      // force — a sapper cut through the treeline, a bridge, or a landing — is back
      // on the table instead of an impossible siege we can never mount.
      ai.camp.tried = [];
      pool = this.CAMPAIGNS.filter(k => this._campViable(k, ctx, tc));
      if (!pool.length) { ai.camp.strat = null; ai.camp.grind = false; return; }   // truly no way by land or sea → back to raids
      best = -1e9; strat = null;
      for (const k of pool) { const s = this._campFit(k, ctx) + G.rand() * 1.2; if (s > best) { best = s; strat = k; } }
      // fall through to the commit below, which re-picks grind-vs-exploit for the new plan
    }
    // FRESH choice: a real opening → exploit it (rotate on failure); no soft spot
    // anywhere → COMMIT to the reliable grind and stop shopping (never thrash).
    if (best >= this.CAMP_OPENING) { ai.camp.grind = false; }
    else { strat = this._grindFallback(ctx, tc, strat, ai.camp.tried); ai.camp.grind = true; }
    // the fallback can come back empty (nothing the ground allows) — take no plan
    // rather than an undefined one, which used to litter `tried` with blanks and
    // quietly cost the chief a rotation slot
    if (!strat) { ai.camp.strat = null; ai.camp.grind = false; return; }
    ai.camp.strat = strat; this._campReset(ai.camp);
    G.foeNote(this.CAMPAIGN_CRY[strat]);
  },

  // does the chosen campaign have the force it needs to launch its assault yet?
  campaignReady(strat) {
    const cnt = k => Units.count('A', u => u.kind === k);
    const infantry = Units.count('A', u => Units.isMilitary(u) && !Units.isNaval(u) && u.kind !== 'siegetower' && !Units.isSiege(u));
    /* COME BACK HEAVIER. A host annihilated short of the wall doesn't get sent
       again at the same strength — `camp.surge` raises the bar the chief waits
       for, so the next commit is a materially bigger one (and one more engine
       behind it). Two wipes and the plan itself is wrong: campaignLaunch
       rotates rather than surging a third time. */
    const surge = (S.ai.camp && S.ai.camp.surge) || 0;
    const foot = 3 * surge, eng = surge;
    switch (strat) {
      case 'IRONBELLY': return (cnt('catapult') + cnt('trebuchet')) >= 1 + eng && infantry >= 3 + foot;
      case 'HIGHREACH': return cnt('siegetower') >= 1 + eng && infantry >= 4 + foot;
      case 'TIDEWRACK': {
        /* hold until enough hull capacity AND a real landing party have
           gathered, so the crossing puts a decisive wave on the beach
           instead of a doomed trickle. Capacity counts hulls a launch can
           actually USE (idle ones — a hull mid-unload is committed), and
           troops already sitting in an idle hold count toward the party:
           they sail again the moment the launch re-dispatches the hull.
           Counting every hull while the launch demanded empty ones was the
           readiness/launch mismatch that idled a campaign for 40 days. */
        let cap = 0, aboard = 0;
        for (const u of S.units) {
          if (u.owner !== 'A' || !Units.isTransport(u)) continue;
          if (u.task && u.task.type === 'unload') continue;
          cap += Units.cargoCap(u);
          aboard += (u.cargo || []).length;
        }
        return cap >= 5 + foot && (infantry + aboard) >= 5 + foot;
      }
      case 'MUDLARK':   return Units.sapperTier('A') >= 2;
      case 'WARHORN':   return infantry >= 6 + foot;
    }
    return false;
  },

  // EXECUTE the committed campaign when the raid window opens. Returns true when the
  // campaign "owns" the attack this turn — launched, or deliberately HOLDING while it
  // tools up — so the ordinary raid block stands down and the chief commits to its plan.
  campaignLaunch(read, m) {
    const ai = S.ai, camp = ai.camp;
    if (!camp || !camp.strat) return false;
    const strat = camp.strat, ptc = read.knownTC || read.anchor;
    if (!ptc) return false;
    // a held main column commits the moment its feint has had time to work
    if (camp.pending && S.day >= camp.pending.due) { this._commitMain(read); return true; }
    if (camp.pending) return true;                      // still letting the feint pull
    // MUDLARK earns its keep by CARVING LAND, not razing buildings — so credit its
    // progress before any give-up test: while the reachable lane is still growing
    // toward the town, reset the abandon clock so a long belt of woods actually gets
    // cut through instead of the dig being called a failure at a blind 30-day mark.
    if (strat === 'MUDLARK') {
      const rc = this._reachCount(this.aiLandReach());
      if (camp.mudReach == null) camp.mudReach = rc;
      else if (rc > camp.mudReach) { camp.mudReach = rc; camp.since = S.day; }
    }
    /* EVALUATE a finished round. The verdict is PENETRATION, not damage:
         BROKE  — two or more raiders stood inside the town, or a core building
                  (not a wall, not an outlying hut) burned. The way is proven.
         CLOSER — nobody got in, but the host carried further than this plan has
                  ever reached before. Real ground gained; worth another round.
         DRY    — neither. Chipping stone counts HALF a dry round, so a siege
                  line genuinely chewing through a castle gets six rounds while
                  a plan achieving nothing yields the slot after three.
       A grind is no longer exempt from any of this. */
    if (camp.rounds > 0 && camp.roundEnd != null && S.day >= camp.roundEnd) {
      const inN = (camp.inIds || []).length;
      const coreRazed = camp.roundBaseCore != null && this._foeCoreCount() < camp.roundBaseCore;
      const broke = inN >= 2 || coreRazed;
      const best = (((ai.memory || {}).strat || {})[strat] || {}).deep;
      const closer = camp.deep != null && camp.deep <= (best != null ? best : 1e9) - 2;
      const chipped = camp.roundBaseHp != null && this._foeFortHp() < camp.roundBaseHp * 0.9;
      const verdict = broke ? 'BROKE' : (closer ? 'CLOSER' : 'DRY');
      /* ANNIHILATED SHORT OF THE WALL. Losing the whole host without getting in
         is not an argument for sending the same host again. First time, the plan
         keeps its slot but the chief waits for a materially bigger army before it
         commits again (campaignReady reads camp.surge). Second time, the plan is
         wrong for this town whatever the numbers — rotate. */
      let alive = 0;
      for (const id of (camp.partyIds || [])) if (Units.get(id)) alive++;
      const wiped = (camp.partyN || 0) >= 3 && alive <= Math.floor(camp.partyN * 0.3);
      if (wiped && !broke) { camp.surge = (camp.surge || 0) + 1; camp.surgeMax = Math.max(camp.surgeMax || 0, camp.surge); }
      else if (broke) camp.surge = 0;
      this._noteStrat(strat, verdict, camp.deep);    // remember how this plan fared, and how far in
      // a landing that died on the sand condemns the BEACH as well as the
      // plan — the next fleet, this campaign or a later one, lands elsewhere
      if (strat === 'TIDEWRACK' && camp.beach && !broke && (verdict === 'DRY' || wiped)) this._noteBeach(camp.beach);
      // …and whether the door we chose actually let us THROUGH, so the next
      // assault either returns to it or tries a different one (composeAssault)
      if (ai.memory) ai.memory.lastMainWorked = broke;
      camp.dry = (camp.dry || 0) + (broke ? 0 : (closer || chipped) ? 0.5 : 1);
      /* SCORE A ROUND ONCE. The deadline test only asked "is the round over",
         so once it was, EVERY following day re-scored the same round — the
         scorecard showed ten tries for three assaults, and a plan rotated on
         the calendar rather than on its results. Closing the round here means
         the next verdict waits for the next assault. */
      camp.roundEnd = null; camp.evalDay = S.day;
      if (broke) {
        camp.dry = 0;
        // the way is proven: an opportunistic plan stands down having made its
        // point; a grind that is genuinely breaking in keeps at it
        if (!camp.grind) { camp.tried = []; camp.strat = null; return false; }
      } else if (camp.dry >= (camp.grind ? 3 : 2) || (camp.surge || 0) >= 2) {
        /* DRY ROUNDS — ROTATE. A grind used to be exempt from this, and worse,
           razing a single wall section scored as a WIN, so the chief could
           batter the same stone for the whole game and never reach the dry
           test at all. That is the fixation. Now every plan answers for
           whether it got the host INSIDE: enough dry rounds (or two wipes) and
           even a grind yields the slot, is marked tried, and the chief comes
           back through a different door. */
        if (camp.tried.indexOf(strat) < 0) camp.tried.push(strat);
        camp.strat = null; camp.grind = false;
        return false;
      }
      // otherwise: fall through and mount another round of the same plan
    }
    /* A PLAN THAT NEVER ATTACKS IS ALSO FAILING. Rounds are scored on results,
       but a plan can avoid ever being scored simply by never mustering a host —
       and that is not neutral, it is the slot wasted. So idle time accrues dry
       rounds exactly as a repelled assault does, and the same rotation carries
       it off. (A grind this demotes gives way to the next fallback via `tried`,
       Ironbelly → Mudlark → Tidewrack, so a plan it can't build for yields to
       one it can.) Covers "never launched" and "can't muster a second host". */
    if (!camp.roundEnd && S.day - (camp.pushDay || camp.since) > 20) {
      camp.pushDay = S.day;
      camp.dry = (camp.dry || 0) + 1;
      if (camp.dry >= (camp.grind ? 3 : 2)) {
        if (camp.tried.indexOf(strat) < 0) camp.tried.push(strat);
        camp.strat = null; return false;
      }
    }
    /* …AND A PLAN THAT ISN'T ATTACKING DOESN'T OWN THE WAR BAND. Every holding
       path below used to answer "the campaign owns the attack today", which
       silenced the ordinary raid machinery for as long as the plan was tooling
       up, waiting out a cooldown, or carving a lane — a sapper road can take
       fifty days, and the chief spent all of them not fighting. `owns` is the
       one honest answer to that: commit to the plan while it is actually
       moving, and hand the initiative back the moment it isn't. */
    const owns = S.day - (camp.pushDay || camp.since || 0) <= 20;
    // open a fresh round: the yardsticks it will be judged against, and the
    // penetration tally Combat fills in while the host is in the field
    const startRound = () => {
      const foeTc = Bld.tcOf('P');
      camp.rounds++;
      camp.roundBaseBld = Bld.list('P').length;
      camp.roundBaseHp = this._foeFortHp();
      camp.roundBaseCore = this._foeCoreCount();
      camp.roundEnd = S.day + 12;
      camp.pushDay = S.day;                  // the idle clock restarts on every real assault
      camp.aim = foeTc ? { x: Bld.cx(foeTc), y: Bld.cy(foeTc) } : null;   // cached: notePenetration runs per frame
      camp.deep = null; camp.inIds = [];
      /* NAME the host, don't just count it. Comparing army size before and after
         hid every wipe: the halls train replacements all round, so a party that
         died to the last man could leave the army LARGER than it started. Track
         the actual men committed and see how many of them come home.
         The WHOLE host — a two-pronged launch has only the feint in the field on
         day one, with the main column still held back in camp.pending. And the
         men ALREADY IN THE HULLS: a sea launch splices its party into the
         transports' cargo before the round opens, so the raid-task filter
         alone booked an amphibious round at zero men — and a wave annihilated
         on the beach never read as a wipe at all. */
      camp.partyIds = S.units.filter(u => u.owner === 'A' && u.task && u.task.type === 'raid').map(u => u.id)
        .concat((camp.pending && camp.pending.ids) || [])
        .concat(camp.sailIds || []);
      camp.partyN = camp.partyIds.length;
      camp.sailIds = null;
    };
    // MUDLARK — carve the lane a tile a day; when the road finally reaches the town,
    // stand the campaign down so an ordinary raid pours through the new gap.
    if (strat === 'MUDLARK') {
      const reach = this.aiLandReach();
      if (this.routeHolds(reach, ptc)) { camp.tried = []; camp.strat = null; return false; }
      this.breachToPlayer(read, reach);   // the digging goes on either way
      return owns;
    }
    if (ai.raidCd > 0) return owns;
    // TIDEWRACK — put to sea once a hull and a landing party are ready
    if (strat === 'TIDEWRACK') {
      /* MID-ROUND TRIPWIRE: the wave was annihilated on the sand — nobody
         inside, nothing razed, no hull still carrying men — so don't wait
         twelve days for the round to be scored before admitting it. Condemn
         the beach NOW, and the relaunch below already sails for other coast. */
      if (camp.roundEnd != null && camp.beach && (camp.inIds || []).length < 2 &&
          !(camp.roundBaseCore != null && this._foeCoreCount() < camp.roundBaseCore) &&
          !this._beachBurned(camp.beach.x, camp.beach.y) &&
          !S.units.some(u => u.owner === 'A' && Units.isTransport(u) && u.cargo && u.cargo.length)) {
        let alive = 0;
        for (const id of (camp.partyIds || [])) if (Units.get(id)) alive++;
        if ((camp.partyN || 0) >= 3 && alive <= Math.floor(camp.partyN * 0.3)) this._noteBeach(camp.beach);
      }
      if (!this.campaignReady('TIDEWRACK')) return owns && (camp.dry || 0) < 1;
      if (this._launchAmphib(read)) { startRound(); ai.raidDay = S.day; ai.raidFoeBld = Bld.list('P').length; ai.raidCd = Math.max(6, Math.round(this.persona().raidCd)); }
      return true;
    }
    // land assaults — hold while the engines/host gather, then commit at the weak spot
    if (S.units.some(u => u.owner === 'A' && u.task && u.task.type === 'raid' && !u.harass)) return true;
    /* A PLAN THAT HAS ALREADY FAILED ONCE DOESN'T GET TO SILENCE THE WAR BAND
       while it re-arms. The first tool-up is protected — that is the chief
       committing to its plan instead of thrashing — but once a round has come
       back dry (or a wipe has raised the bar it's waiting for), ordinary raids
       resume and keep the pressure on while the siege train gathers. Without
       this the accountability above bought its honesty with tempo. */
    if (!this.campaignReady(strat)) return owns && (camp.dry || 0) < 1;
    if (this._launchCampRaid(read, strat)) startRound();
    return true;
  },

  // commit the relevant host (siege for IRONBELLY, towers for HIGHREACH, everyone for
  // WARHORN) at the softest wall segment, via the ordinary raid machinery
  /* ================= COMBINED ARMS =================
     Which way in, and whether to come two ways at once. The named plan says
     HOW to breach; this says WHERE, and whether the host is strong enough to
     spare a feint that drags defenders off the real door.

     A FULL, UNDIVIDED ATTACK IS OFTEN CORRECT and stays the default — a split
     host is a weaker host, and against a small garrison or a single way in,
     concentration wins. A second prong is only bought when it is genuinely
     affordable and there is something to pull. */
  composeAssault(read, partyN) {
    const ai = S.ai, mem = ai.memory || (ai.memory = {});
    const lanes = this.playerLanes();
    if (!lanes.length) return { main: null, feint: null, feintN: 0, why: 'no lane read' };
    // AIM-POINT ROTATION: least-defended first, but don't walk into the same
    // door twice running unless it actually gave way last time.
    let main = lanes[0];
    if (lanes.length > 1 && mem.lastMainLane === main.key && !mem.lastMainWorked) main = lanes[1];
    const others = lanes.filter(l => l.key !== main.key);
    // Is a feint worth its bodies? Needs a real surplus, a second way in, and
    // defenders worth drawing (an undefended town needs no theatre). The
    // scorecard can also tell us feints simply haven't worked on this player.
    const combo = (mem.combo && mem.combo[main.key]) || null;
    const comboSour = combo && combo.tries >= 2 && combo.pulled === 0;
    /* A FEINT ONLY PAYS IF THERE IS A GARRISON TO DRAW. Towers don't march —
       drawing works on SOLDIERS. Against a thinly-held town the theatre costs
       a third of the host and buys nothing, and one undivided punch lands
       sooner; measured, feinting an unmanned wall pushed a won siege out by
       seventy days. So the second prong is bought only when live defenders are
       actually standing where we mean to hit. */
    const garrison = this._defendersNear(main, 11);
    const worthFeint = partyN >= 10 && others.length > 0 && main.def > 0 && garrison >= 3 && !comboSour;
    if (!worthFeint) return { main, feint: null, feintN: 0,
      why: partyN < 10 ? 'host too small to split' : comboSour ? 'feints not working here'
        : garrison < 3 ? 'no garrison to draw — one full attack' : 'nothing to draw' };
    // the feint goes at the LOUDEST door — the best-defended other lane, since
    // that's where the garrison already is and where a threat reads as real
    const feint = others.slice().sort((a, b) => b.def - a.def)[0];
    const feintN = Math.max(2, Math.min(5, Math.round(partyN * 0.28)));
    return { main, feint, feintN, why: 'two prongs' };
  },
  // did the feint actually drag the garrison off the main door?
  _noteCombo(laneKey, pulled) {
    const mem = S.ai.memory || (S.ai.memory = {});
    const c = mem.combo || (mem.combo = {});
    const e = c[laneKey] || (c[laneKey] = { tries: 0, pulled: 0, last: 0 });
    e.tries++; e.last = S.day; if (pulled) e.pulled++;
  },
  _defendersNear(lane, r) {
    if (!lane) return 0;
    let n = 0;
    for (const u of S.units)
      if (u.owner === 'P' && Units.isMilitary(u) && !Units.isNaval(u) &&
          Math.hypot(u.x - lane.mid.x, u.y - lane.mid.y) <= (r || 9)) n++;
    return n;
  },
  // commit the held main prong once the feint has had time to pull the garrison
  _commitMain(read) {
    const ai = S.ai, camp = ai.camp, pend = camp && camp.pending;
    if (!pend) return false;
    const host = pend.ids.map(id => Units.get(id)).filter(u => u && !(u.task && u.task.type === 'raid'));
    camp.pending = null;
    if (!host.length) return false;
    // score the feint: are more of their soldiers at the feint door than ours?
    const pulled = this._defendersNear(pend.feintLane) > this._defendersNear(pend.mainLane);
    if (pend.feintLane) this._noteCombo(pend.mainLane.key, pulled);
    const stance = this._assaultStance(host, pend.strat);
    for (const u of host) {
      u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.probe = false; u.feint = false;
      u.raidLane = pend.mainLane.key; u.raidObj = null; u.defend = false;
      u.strat = stance; u.siegePost = null;
    }
    ai.raidObj = { type: 'tc', x: pend.x, y: pend.y, lane: pend.mainLane.key };
    ai.raidLane = pend.mainLane.key; ai.raidN = host.length; ai.raidDay = S.day;
    ai.raidFoeBld = Bld.list('P').length;
    if (ai.memory) { ai.memory.wallHit = 0; ai.memory.lastMainLane = pend.mainLane.key; ai.memory.lastMainWorked = false; }
    G.foeNote(pulled ? '⚔ The feint draws them off — the rival’s main column storms the far side!'
                 : '⚔ The rival’s main column commits!');
    return true;
  },

  /* ARMY STRATEGIES (tests/army-strategies.mjs): the rival's assaults fight
     under the same three doctrines the player's do. Engines in the party →
     SIEGE (escorts hold near the guns instead of free-hunting); a storm/lane
     campaign with one hard aim → STRIKE (no opportunistic detours, no
     peeling off when hit); everything else → CHAOS (the raid brain's normal
     take-what-you-can behavior, which IS the chaos priority ladder). */
  _assaultStance(party, strat) {
    if (party.some(u => (Units.isSiege(u) || u.kind === 'ballista') && CFG.UNITS[u.kind].atk > 0)) return 'siege';
    // TIDEWRACK's landing party is infantry by construction (engines never
    // board) — a beachhead lives or dies on the beeline, same as a storm
    if (strat === 'WARHORN' || strat === 'MUDLARK' || strat === 'TIDEWRACK') return 'strike';
    return 'chaos';
  },

  _launchCampRaid(read, strat) {
    const ai = S.ai, ctx = this.probeAssault(read) || {};
    const seam = ctx.wallSeam || (ctx.siegeWall && { x: ctx.siegeWall.x, y: ctx.siegeWall.y }) || read.knownTC || read.anchor;
    const withTowers = strat === 'HIGHREACH';
    const party = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) && !Units.isNaval(u) &&
      (withTowers || u.kind !== 'siegetower') && !(u.task && u.task.type === 'raid'));
    if (party.length < 3) return false;
    const plan = this.composeAssault(read, party.length);
    ai.raidCd = Math.max(4, Math.round(this.persona().raidCd));
    ai.raidFoeBld = Bld.list('P').length;
    if (ai.memory) ai.memory.wallHit = 0;

    /* TWO PRONGS: the feint marches now at the loudest door; the main column is
       held two days so the garrison has time to commit to the wrong side, then
       drives home somewhere else (see _commitMain). Engines never feint — they
       belong with the real attack. */
    if (plan.feint && plan.main) {
      const light = party.filter(u => !Units.isSiege(u) && u.kind !== 'siegetower' && u.kind !== 'ballista');
      const feintParty = light.slice(0, plan.feintN);
      if (feintParty.length >= 2) {
        const rest = party.filter(u => feintParty.indexOf(u) < 0);
        for (const u of feintParty) {
          u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.defend = false;
          u.probe = true; u.feint = true; u.raidLane = plan.feint.key;
          u.raidObj = { type: 'tc', x: plan.feint.mid.x, y: plan.feint.mid.y };
        }
        ai.camp.pending = { strat, ids: rest.map(u => u.id), due: S.day + 2,
          mainLane: plan.main, feintLane: plan.feint, x: plan.main.mid.x, y: plan.main.mid.y };
        ai.raidObj = { type: 'tc', x: plan.feint.mid.x, y: plan.feint.mid.y, lane: plan.feint.key };
        ai.raidLane = plan.feint.key; ai.raidN = feintParty.length; ai.raidDay = S.day;
        G.foeNote('⚔ ' + this.CAMPAIGN_CRY[strat] + ' — riders feint at the near gate!');
        return true;
      }
    }
    // ONE FULL ATTACK — the whole host through the chosen door. The right call
    // whenever the garrison is thin, there's only one way in, or splitting
    // would leave neither prong strong enough to matter.
    const lane = plan.main;
    const aim = lane ? lane.mid : seam;
    const laneKey = (lane && lane.key) || (ctx.lane && ctx.lane.key) || strat;
    const stance = this._assaultStance(party, strat);
    for (const u of party) { u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.probe = false; u.feint = false; u.raidLane = laneKey; u.raidObj = null; u.defend = false; u.strat = stance; u.siegePost = null; }
    ai.raidObj = { type: 'tc', x: aim.x, y: aim.y, lane: laneKey };
    ai.raidLane = laneKey; ai.raidN = party.length; ai.raidDay = S.day;
    if (ai.memory) { ai.memory.lastMainLane = laneKey; ai.memory.lastMainWorked = false; }
    G.foeNote(this.CAMPAIGN_CRY[strat]);
    return true;
  },

  // count of reachable land tiles — MUDLARK's progress yardstick (a growing figure
  // means the lane is being carved), and a cheap connectivity probe elsewhere.
  _reachCount(mask) { if (!mask) return 0; let n = 0; for (let i = 0; i < mask.length; i++) if (mask[i]) n++; return n; },

  // MUDLARK's spade: carve a CONNECTED lane through the barrier toward the player.
  // The old version nibbled a single frontier tile a day and, re-probing next dawn,
  // often drifted to a different tile — so a belt of woods more than one tile deep
  // never actually opened. Now it marches the thin barrier from the frontier tile
  // straight at the town and QUEUES the whole connected run of breachable tiles, so
  // the sapper cuts one lane end-to-end (clear woods / bridge water / mound shallows)
  // and the reachable land genuinely grows through to the far side.
  breachToPlayer(read, reach) {
    const ai = S.ai;
    if (Units.sapperTier('A') < 2) return false;
    const idle = S.units.find(u => u.owner === 'A' && u.kind === 'sapper' && (!u.task || u.task.type === 'move'));
    if (!idle) return false;
    const ctx = this.probeAssault(read, reach);
    const b = ctx && ctx.breach; if (!b) return false;
    const ptc = read.knownTC || read.anchor; if (!ptc) return false;
    const tier = Units.sapperTier('A');
    /* PICK THE CHEAP TOOL WHERE IT WORKS. `bridgeable` only asks "is this
       water" — it does NOT ask whether a deck can actually be laid, which needs
       land on both opposite sides (`bridgeCrossing`). So the planner kept
       calling mid-lake tiles "bridge", the job could never be built, and the
       lane fell through to RECLAMATION: 10-20s a tile and 35 stone + 10 wood
       each, versus 6s and free for a real span. That is how a chief ends up
       filling a lake one wagon at a time beside a crossing it could have
       bridged. Ask the honest question, and the tools sort themselves:
       bridge a span, cut a treeline, and reclaim only where nothing else
       reaches. */
    const modeFor = (x, y) => {
      const t = S.map.terrain[MapGen.idx(x, y)], water = (t === T.WATER || t === T.MOAT);
      if (water && Terraform.bridgeCrossing(x, y, 'A') && !Bld.bridgeAt(x, y)) return 'bridge';
      if (tier >= 3 && Terraform.isClearable(x, y)) return 'clear';
      if (tier >= 3 && water && Terraform.isMoundable(x, y, 'A') && Bld.canAfford(CFG.TERRAFORM.moundCost, ai.res)) return 'mound';
      return null;
    };
    // what a lane really costs, in sapper-seconds — a mound is up to three times
    // a bridge and takes stone the walls want. The chief picks the cheap road.
    const jobCost = (job, x, y) => {
      const F = CFG.TERRAFORM;
      if (job === 'bridge') return F.bridge;
      if (job === 'clear') return F.clear;
      return Terraform.reclaimDepth ? (Terraform.reclaimDepth(x, y) > 1 ? F.reclaimDeep : F.reclaim) : F.reclaim;
    };
    // walk from the frontier tile straight toward the hall, collecting the connected
    // run of tiles we must (and can) breach until open ground opens up on the far side
    const dx = ptc.x - b.x, dy = ptc.y - b.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const line = [], seen = new Set();
    for (let s = 0; s < 8; s++) {
      const x = Math.round(b.x + ux * s), y = Math.round(b.y + uy * s);
      if (!MapGen.inB(x, y)) break;
      const k = x + ',' + y; if (seen.has(k)) continue; seen.add(k);
      if (Path.passable(x, y, 'A')) { if (s >= 1) break; else continue; }   // reached open ground past the barrier
      const mode = modeFor(x, y); if (!mode) break;                          // hit something we can't breach (deep water / mountain) → stop the lane here
      line.push({ x, y, job: mode });
    }
    if (line.length && Units.queueTerraform(idle, line)) { this._escort(idle); return true; }
    // couldn't line up a run (e.g. the frontier tile itself is all we can take): fall
    // back to the single tile so the dig still inches forward
    const mode = modeFor(b.x, b.y);
    if (mode && Units.assignTerraform(idle, b.x, b.y, mode)) { this._escort(idle); return true; }
    return false;
  },

  // TIDEWRACK's landing: load troops into the transports and sail for the player's
  // shore (warships screen). Troops resume the assault the moment they hit the beach.
  _launchAmphib(read, parallel) {
    const ai = S.ai, ptc = read.knownTC || read.anchor, ctx = this.probeAssault(read);
    // the assault's own beach (a shore the army cannot walk to) — or, for a
    // sea RAID on an enemy a road also reaches, a beach picked for the raid
    const land = (ctx && ctx.shore && ctx.shore.land) || (parallel === 'raid' ? this._raidShore(read) : null);
    if (!ptc || !land) return false;
    const idleHull = u => u.owner === 'A' && Units.isTransport(u) && !(u.task && u.task.type === 'unload');
    /* a hull still holding a previous wave sails FIRST — its cargo is a
       landing party already paid for. (The stranded-hold leak: readiness
       counted these troops while the launch refused any non-empty hull, and
       the campaign idled for forty days owning the war band.) */
    const loaded = S.units.filter(u => idleHull(u) && u.cargo && u.cargo.length);
    const transports = S.units.filter(u => idleHull(u) && (!u.cargo || !u.cargo.length));
    if (!transports.length && !loaded.length) return false;
    /* the men who can WALK TO THE YARD: the load is instant (a convention,
       not a march), and it used to take any idle soldier on the map — a
       landing's survivor on the far island was "loaded" from across the
       sea. Those men are already where the war is: they fall in with the
       wave when it lands (below). */
    const homeG = this.aiLandReach();
    const troops = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) && !Units.isNaval(u) &&
      u.kind !== 'siegetower' && !(u.task && u.task.type === 'raid') && !u.perch &&
      (!homeG || homeG[MapGen.idx(u.x | 0, u.y | 0)]));
    const aboard = loaded.reduce((a, tr) => a + tr.cargo.length, 0);
    if (troops.length + aboard < 3) return false;
    // BEACHHEAD OBJECTIVE: a light landing party can't crack a walled hall, but it
    // CAN put the undefended economy behind the shore to the torch — which is how a
    // sea raid actually hurts. Aim for the nearest exposed farm / lodge / camp the
    // scouts have seen; only march on the hall itself if nothing softer is known.
    let obj = { type: 'tc', x: ptc.x, y: ptc.y };
    if (read.exposed && read.exposed.length) {
      let best = null, bd = 1e9;
      for (const e of read.exposed) { const d = Math.hypot(e.x - land.x, e.y - land.y); if (d < bd) { bd = d; best = e; } }
      if (best) obj = { type: best.bld ? 'econ' : 'tc', x: Math.round(best.x), y: Math.round(best.y) };
    }
    let ti = 0, sailed = 0;
    const sailIds = [];   // the men committed to the sea — startRound's ledger
    // re-dispatch the already-loaded hulls to the new beach — their people
    // take the fresh objective on the way over
    for (const tr of loaded) {
      for (const c of tr.cargo) {
        c.raidObj = { type: obj.type, x: obj.x, y: obj.y };
        c.assault = true;
        sailIds.push(c.id);
      }
      Units.orderUnload(tr, land.x, land.y); sailed++;
    }
    for (const tr of transports) {
      const cap = Units.cargoCap(tr); tr.cargo = tr.cargo || [];
      let n = 0;
      while (n < cap && ti < troops.length) {
        const u = troops[ti++];
        u.raidObj = { type: obj.type, x: obj.x, y: obj.y };   // hit the beachhead objective on landing
        u.assault = true;                                     // then cascade on to the next mark
        u.task = null; u.tUnit = 0; u.tBld = 0; u.defend = false;
        S.units.splice(S.units.indexOf(u), 1);            // aboard the hull
        tr.cargo.push(u); sailIds.push(u.id); n++;
      }
      if (n > 0) { Units.orderUnload(tr, land.x, land.y); sailed++; }
      if (ti >= troops.length) break;
    }
    if (!sailed) return false;
    // …and whoever of ours already stands on that shore's land takes the same
    // objective: the last wave's survivors, a search party's lookouts
    {
      const gL = this.geo(), lm = gL && gL.lab ? gL.lab[MapGen.idx(land.x, land.y)] : 0;
      if (lm > 0) for (const u of S.units) {
        if (u.owner !== 'A' || !Units.isMilitary(u) || Units.isNaval(u) || u.kind === 'siegetower') continue;
        if (u.task && u.task.type === 'raid') continue;
        const ui = MapGen.idx(u.x | 0, u.y | 0);
        if ((homeG && homeG[ui]) || gL.lab[ui] !== lm) continue;
        u.raidObj = { type: obj.type, x: obj.x, y: obj.y }; u.assault = true; u.scouting = false;
        u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.defend = false; u.detail = null;
        sailIds.push(u.id);
      }
    }
    /* the fighting-hull screen stands off the landing zone and covers the
       beach. Fireships and bombards — the hulls that exist; the old filter
       asked for a 'warship' kind that was removed, so bombards never
       screened a landing at all. */
    for (const sh of S.units.filter(u => u.owner === 'A' && (u.kind === 'fireship' || u.kind === 'bombard') && !(u.task && u.task.type === 'unload'))) {
      const wspot = MapGen.findNear(land.x, land.y, 6, (x, y) => S.map.terrain[MapGen.idx(x, y)] === T.WATER && !Bld.at(x, y));
      if (wspot) { sh.task = { type: 'move', x: wspot.x, y: wspot.y }; sh.tUnit = 0; sh.tBld = 0; Units.setPath(sh, wspot.x, wspot.y); this.detail(sh, 'screen', 6); }
    }
    // a SECOND FRONT keeps its own orders: the landing party carries per-unit
    // objectives, so it must not overwrite the land assault's bookkeeping
    if (!parallel) {
      ai.raidObj = obj; ai.raidLane = 'TIDEWRACK'; ai.raidN = Math.min(troops.length, ti); ai.raidDay = S.day;
      // the beach this round answers for, and the men who sailed for it
      if (ai.camp) { ai.camp.beach = { x: land.x, y: land.y }; ai.camp.sailIds = sailIds; }
      G.foeNote(this.CAMPAIGN_CRY.TIDEWRACK);
    } else {
      G.foeNote(parallel === 'raid' ? '⛵ Rival sails off your coast — a raiding party is coming ashore!'
        : '⛵ Rival sails slip past the moat — a second force is landing on your shore!');
    }
    return true;
  },

  /* THE SECOND FRONT. The campaign system commits to ONE plan at a time, which
     is usually right — but when the main assault is beached at a moat while a
     dock and loaded hulls sit idle, the sea is a free extra axis. This puts the
     RESERVE (troops not already committed to the land raid) ashore behind the
     ditch while the siege line holds the far bank, so a moat buys time rather
     than immunity. Bounded: only while genuinely stalled, only with hulls to
     spare, and on its own long cooldown so it can't become a boat parade. */
  secondFront(read) {
    const ai = S.ai;
    if (S.peace) return false;                 // no fronts at all while the truce holds
    if (!read.knownTC && !read.anchor) return false;
    const stalled = !!(ai.stall && S.day - (ai.stall.t || 0) <= 6);
    /* …OR THE CHIEF IS A SEA RAIDER (AI.seaMinded, tests/rival-geo.mjs). The
       second front used to exist only for a column parked at a moat. A
       chief whose whole plan is the water — or a crafty one whose land
       raids keep breaking on the same towers — takes the coast with the
       road wide open: a shore is the flank no wall line covers. Slower
       than the stalled case's cadence, and only on the attack. */
    const raider = !stalled && this.seaMinded(read) && (ai.posture === 'PUSH' || ai.posture === 'PRESSURE');
    if (!stalled && !raider) return false;      // the land route is open and the sea is not this chief's road
    if ((ai.seaCd || 0) > 0) { ai.seaCd--; return false; }
    const hulls = S.units.filter(u => u.owner === 'A' && Units.isTransport(u) &&
      !(u.task && u.task.type === 'unload'));               // a loaded idle hull re-sails
    if (!hulls.length) return false;
    const reserve = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) && !Units.isNaval(u) &&
      u.kind !== 'siegetower' && !(u.task && u.task.type === 'raid'));
    if (reserve.length < (raider ? 5 : 3)) return false;                  // don't strip the home guard for a token landing
    if (this._launchAmphib(read, raider ? 'raid' : true)) { ai.seaCd = raider ? 30 : 24; return true; }
    return false;
  },
  /* A SEA RAIDER'S BEACH: on the known enemy's own coast, on a sea our yard
     can sail — as near their exposed works (or the anchor) as a hull can
     get, away from any tower the tribe has seen, with room to step off the
     sand, never a beach a landing already died on, and well clear of our
     own town (a "raid" that lands at home is a ferry ride). Terrain is the
     tribe's map; towers and works come from its memory alone. */
  _raidShore(read) {
    const g = this.geo(), anc = read && (read.knownTC || read.anchor), tc = Bld.tcOf('A');
    if (!g || !anc || !tc) return null;
    const W = CFG.W, H = CFG.H, kb = S.ai.knownB || {};
    const twr = [];
    for (const k in kb) if (kb[k] && kb[k].key === 'tower') twr.push({ x: (+k) % W, y: ((+k) / W) | 0 });
    const aims = (read.exposed && read.exposed.length ? read.exposed : [anc]).map(e => ({ x: e.x, y: e.y }));
    let best = null, bs = 1e9;
    for (let y = Math.max(2, anc.y - 14); y <= Math.min(H - 3, anc.y + 14); y++)
      for (let x = Math.max(2, anc.x - 14); x <= Math.min(W - 3, anc.x + 14); x++) {
        if (!Path.passable(x, y, 'A') || Bld.at(x, y)) continue;
        if (Math.hypot(x - tc.x, y - tc.y) < 14) continue;
        let sea = false;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const l = g.lab[(y + oy) * W + x + ox];
          if (l < 0 && g.seaHome[-l]) { sea = true; break; }
        }
        if (!sea) continue;
        let d = 1e9; for (const a of aims) d = Math.min(d, Math.hypot(a.x - x, a.y - y));
        if (d > 14) continue;
        let guns = 0; for (const t of twr) if (Math.hypot(t.x - x, t.y - y) <= 7) guns++;
        const sc = d + guns * 10;
        if (sc >= bs) continue;
        if (this._beachRoom(x, y) < this.BEACH_ROOM || this._beachBurned(x, y)) continue;
        bs = sc; best = { x, y };
      }
    return best;
  },
  /* does this chief think of the sea as a road to the KNOWN enemy? The
     mariner always does; any chief crafty enough (AI.creativity) does once
     its land raids have been stopped by towers or a wall. Needs a home sea
     that actually touches the enemy's land (AI.geo's foeSea). */
  seaMinded(read) {
    const g = this.geo(); if (!g || !g.foeSea || !read || !read.anchor) return false;
    if (this.plan().win === 'naval') return true;
    const mem = S.ai.memory || {};
    return !!(mem.towerStop || mem.wallStop) && this.creativity() >= 0.5;
  },
  /* THE HURT GO HOME TO MEND (tests/rival-geo.mjs). A rival soldier never
     healed: it fought at whatever it had left until it died, so a chief
     threw away its veterans one wound at a time while the player mended
     theirs at the hall between every fight. Between fights now — nobody
     hostile within reach — a badly hurt soldier walks to the tribe's own
     healing ground (Bld.healZoneFor: the hall's ring, a forward camp, a
     dock for a hull) and is mended there AT THE PLAYER'S OWN PRICE
     (CFG.HEAL_FOOD, scaled by what is missing), from the tribe's own
     granary, never into hunger, and no oftener than a player may
     (CFG.HEAL_LIMIT_N in a real minute is one mend every other day).
     A mode dial (CFG.MODES[m].aiMend) so Calm's chief stays the gentler
     opponent. Units on a raid in contact are left to the raid's own
     retreat rule; a man with no road home (ashore abroad) stays. */
  MEND: { at: 0.4, raidAt: 0.28, keepFood: 150, every: 2 },
  mendTheHurt(read) {
    const ai = S.ai, M = this.MEND;
    if (!G.modeCfg().aiMend) return 0;
    let done = 0;
    for (const u of S.units) {
      if (u.owner !== 'A' || !CFG.HEAL_FOOD[u.kind] || u.spectral) continue;
      if (!Units.isMilitary(u) && u.kind !== 'sapper') continue;
      const frac = u.hp / u.maxhp;
      if (frac >= M.at) { if (u.detail && u.detail.kind === 'mend') u.detail = null; continue; }
      const z = Bld.healZoneFor(u); if (!z) continue;
      const foeNear = Combat.nearestUnit(u.x, u.y, 4, o => Combat.hostileUnits(u, o) && !Units.isVillager(o), u);
      if (Math.hypot(u.x - z.x, u.y - z.y) <= z.r) {
        // on the healing ground: mend, if the granary can spare it and nobody is at our throat
        if (foeNear || S.day - (u.mendDay || -9) < M.every) continue;
        const cost = Math.max(1, Math.ceil((1 - frac) * CFG.HEAL_FOOD[u.kind]));
        if ((ai.res.food || 0) < cost + M.keepFood) continue;
        ai.res.food -= cost; u.hp = u.maxhp; u.mendDay = S.day; u.detail = null; done++;
        continue;
      }
      // out in the field: go home — unless it is in a fight, scouting, or has no road
      if (foeNear || u.tUnit || u.scouting || u.perch || this.onDetail(u)) continue;
      const raiding = u.task && u.task.type === 'raid';
      if (raiding && frac >= M.raidAt) continue;
      if (!Units.isNaval(u) && this.offHome(u)) continue;
      const hx = Math.round(z.x), hy = Math.round(z.y);
      const sp = Units.isNaval(u) ? { x: hx, y: hy }
        : MapGen.findNear(hx, hy, Math.max(2, z.r | 0), (x, y) => Path.passable(x, y, 'A') && !Bld.at(x, y) && Math.hypot(x + 0.5 - z.x, y + 0.5 - z.y) <= z.r - 0.4);
      if (!sp || !Units.setPath(u, sp.x, sp.y)) continue;
      u.task = { type: 'move', x: sp.x, y: sp.y }; u.tUnit = 0; u.tBld = 0; u.raidObj = null; u.assault = false;
      u.anchor = { x: sp.x + 0.5, y: sp.y + 0.5 };
      this.detail(u, 'mend', 4);
    }
    return done;
  },

  /* THE SEARCH GOES BY SEA (tests/rival-geo.mjs). Every attack layer needs an
     anchor — one player building the tribe has laid eyes on — and a chief
     whose enemy lives on another land mass could never get one: its scouts
     walk only their own shore, the patrol hull charts water and sees a
     town only where it stands at the tide line, and the amphibious chain
     (the campaign, the landing, the second front) is gated on the anchor it
     was needed to find. Measured on the baseline: an island chief with a
     level-3 hall, a grown yard, two troop hulls, two bombards and thirty
     soldiers stood blind for 300 days, mounting a "hunt" every eight days
     on its own island.
     So when the land search is spent (AI.geo: blind, the home mass walked
     out, real land over the water) a hull puts a small party ashore on the
     darkest coast it can sail to. They land as SCOUTS — the ordinary scout
     pass walks them over that land mass leg by leg (searchTarget floods
     from where a scout stands) — and what they see reaches knownB like any
     other sighting. A shore that showed nothing is remembered and the next
     party tries another; a party that never reports is a lesson too.
     Never at peace (soldiers on a stranger's beach is how a truce ends),
     only while blind, one party out at a time, and the home guard stays. */
  SEA_PARTY: { n: 3, keep: 2, gap: 12, retry: 60, minLand: 12 },
  seaSearch(read) {
    const ai = S.ai, g = this.geo();
    if (!ai || !g) return false;
    const mem = ai.memory || (ai.memory = {});
    const tried = mem.seaTried || (mem.seaTried = {});
    const sp = ai.seaParty;
    if (sp) {
      const hull = S.units.find(u => u.id === sp.hull);
      const aboard = hull && hull.cargo ? hull.cargo.filter(c => sp.ids.includes(c.id)) : [];
      const ashore = S.units.filter(u => sp.ids.includes(u.id));
      if (!aboard.length && !ashore.length) {
        // lost with all hands — that coast is watched; look elsewhere for a long while
        tried[sp.mass] = S.day; ai.seaLost = (ai.seaLost || 0) + 1; ai.seaParty = null;
      } else if (aboard.length) {
        // still at sea; a hull that gave up its landing is sent again
        if (hull && !(hull.task && hull.task.type === 'unload')) {
          if (S.day - sp.day > 6) { for (const c of aboard) c.scouting = false; ai.seaParty = null; }
          else Units.orderUnload(hull, sp.x, sp.y);
        }
        return true;
      } else {
        if (!sp.landed) sp.landed = S.day;
        if (read.anchor) {
          /* FOUND THEM. The party is the tribe's eyes on that shore now: it
             holds where it stands (a detail, renewed while they live), keeps
             the sighting fresh, and takes the war's objective the day a
             landing comes in beside it. */
          for (const u of ashore) {
            u.scouting = false;
            if (u.task && u.task.type === 'raid') continue;
            if (ai.raidLane === 'TIDEWRACK' && ai.raidObj && S.day - (ai.raidDay || 0) <= 3) {
              u.raidObj = { type: ai.raidObj.type, x: ai.raidObj.x, y: ai.raidObj.y };
              u.assault = true; u.task = { type: 'raid' }; u.defend = false;
            } else this.detail(u, 'lookout', 3);
          }
          return true;
        }
        const looking = ashore.filter(u => u.scouting || (ai.scouts || []).includes(u.id));
        if (!sp.walked) {
          // fresh off the hull: hand them to the scout pass
          if (!ai.scouts) ai.scouts = [];
          for (const u of ashore) {
            u.scouting = true; u.scoutLegs = 0; u.defend = false;
            if (!ai.scouts.includes(u.id)) ai.scouts.push(u.id);
          }
          sp.walked = S.day;
          return true;
        }
        if (looking.length) return true;                 // still walking that land
        // that land is walked out and nobody lives there: remember it, and
        // the party stands a watch on the beach rather than pine for home
        tried[sp.mass] = S.day;
        for (const u of ashore) this.detail(u, 'lookout', 30);
        ai.seaParty = null;
      }
    }
    if (S.peace || read.anchor || !g.seaSearch) return false;
    if (S.day - (ai.seaPartyDay || -99) < this.SEA_PARTY.gap) return false;
    const hull = S.units.find(u => u.owner === 'A' && Units.isTransport(u) &&
      !(u.task && u.task.type === 'unload') && !(u.cargo && u.cargo.length));
    if (!hull) return false;
    const home = g.home;
    const spare = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) && !Units.isNaval(u) &&
      u.kind !== 'siegetower' && !Units.isSiege(u) && !u.scouting && !u.tUnit && !u.tBld && !u.perch &&
      !(u.task && u.task.type === 'raid') && !this.onDetail(u) &&
      home && home[MapGen.idx(u.x | 0, u.y | 0)]);
    const n = Math.min(this.SEA_PARTY.n, Units.cargoCap(hull), spare.length - this.SEA_PARTY.keep);
    if (n < 1) return false;
    const land = this.searchBeach(hull, g, tried);
    if (!land) return false;
    // riders first (the born scouts), then whoever stands nearest the yard
    spare.sort((a, b) => ((b.kind === 'rider' || b.kind === 'horsearcher') - (a.kind === 'rider' || a.kind === 'horsearcher')) ||
      (Math.hypot(a.x - hull.x, a.y - hull.y) - Math.hypot(b.x - hull.x, b.y - hull.y)));
    hull.cargo = hull.cargo || [];
    const ids = [];
    for (const u of spare.slice(0, n)) {
      u.task = null; u.tUnit = 0; u.tBld = 0; u.defend = false; u.raidObj = null; u.assault = false;
      u.scouting = true; u.scoutLegs = 0; u.detail = null;
      S.units.splice(S.units.indexOf(u), 1);              // aboard (the landing's own convention)
      hull.cargo.push(u); ids.push(u.id);
    }
    hull.scouting = false;
    Units.orderUnload(hull, land.x, land.y);
    ai.seaParty = { hull: hull.id, ids, day: S.day, mass: land.mass, x: land.x, y: land.y };
    ai.seaPartyDay = S.day;
    return true;
  },
  /* WHERE A SEARCH PARTY LANDS: a beach on land that is not ours to walk,
     on the hull's own water, with room to stand — the DARKEST such coast
     (most never-seen ground round it), a big land before a rock, a near one
     before a far one, and never a shore a party already vanished at or
     walked out. Terrain is the tribe's map knowledge (the rule aiLandReach
     and the assault shore already keep); what stands on it is not read. */
  searchBeach(hull, g, tried) {
    const W = CFG.W, H = CFG.H, t = S.map.terrain, seen = S.ai.seen;
    const hl = g.lab[(hull.y | 0) * W + (hull.x | 0)];
    if (!(hl < 0)) return null;
    const cands = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x, m = g.lab[i];
      if (!(m > 0) || m === g.homeMass || g.home[i]) continue;
      if ((g.massOpen[m] || 0) < this.SEA_PARTY.minLand) continue;
      if (tried[m] != null && S.day - tried[m] < this.SEA_PARTY.retry) continue;
      if (!Path.passable(x, y, 'A') || Bld.at(x, y)) continue;
      let wet = false;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        if (g.lab[(y + oy) * W + (x + ox)] === hl && t[(y + oy) * W + (x + ox)] === T.WATER) { wet = true; break; }
      if (!wet) continue;
      if (this.campGround(x, y) || this.deadGround(x, y, this.DEAD_R)) continue;
      let dark = 0, room = 0;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const nx = x + dx, ny = y + dy;
        if (!MapGen.onBoard(nx, ny)) continue;
        const ii = ny * W + nx;
        if (g.lab[ii] !== m) continue;
        if (!(seen && seen[ii])) dark++;
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && Path.passable(nx, ny, 'A')) room++;
      }
      if (room < 3) continue;
      const sc = dark * 1.0 + Math.min(40, g.massOpen[m] / 6) - Math.hypot(x - hull.x, y - hull.y) * 0.35 + this.tileNoise(x, y) * 2;
      cands.push({ x, y, mass: m, sc });
    }
    /* …AND THE BEACH LEADS SOMEWHERE (validated on the pick, the seal clamp's
       rule: a flood per candidate is the storm). The mass may hold a hundred
       open tiles and this strip of sand two of them, shut in by a wood: a
       party set down there looked at the trees for 270 days in one measured
       game. The men must be able to walk `minLand` tiles from where they
       step off. */
    cands.sort((p, q) => q.sc - p.sc);
    for (let k = 0; k < cands.length && k < 10; k++)
      if (this._walkRoom(cands[k].x, cands[k].y, this.SEA_PARTY.minLand) >= this.SEA_PARTY.minLand) return cands[k];
    return null;
  },
  // how many tiles its people could walk from here, counted up to `cap`
  _walkRoom(x0, y0, cap) {
    const W = CFG.W, seen = new Set([y0 * W + x0]), q = [x0, y0];
    let n = 0, h = 0;
    while (h < q.length && n < cap) {
      const x = q[h++], y = q[h++]; n++;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ox, ny = y + oy;
        if (!MapGen.onBoard(nx, ny) || seen.has(ny * W + nx) || !Path.passable(nx, ny, 'A')) continue;
        seen.add(ny * W + nx); q.push(nx, ny);
      }
    }
    return n;
  },
  // a steady 0..1 per tile from the world's seed (a tie-break that draws no RNG)
  tileNoise(x, y) {
    if (!this._seedH || this._seedH.seed !== S.seed) {
      let k = 2166136261; const str = String(S.seed);
      for (let i = 0; i < str.length; i++) k = Math.imul(k ^ str.charCodeAt(i), 16777619);
      this._seedH = { seed: S.seed, k: k >>> 0 };
    }
    let h = ((x * 73856093) ^ (y * 19349663) ^ this._seedH.k) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  },

  /* daily() is one TICK: the caches that are only sound while the world
     holds still (aiLandReach, AI.geo) live exactly as long as this call. */
  daily() {
    this._tick = {};
    try { return this._daily(); } finally { this._tick = null; }
  },
  _daily() {
    const ai = S.ai;
    const m = G.modeCfg();
    /* A RIVAL ASLEEP (CFG.MODES.prologue_1.aiOff): the first prologue game
       teaches with nobody else on the map; its rival hall stands dormant in a
       pocket nobody can reach, so the run has a rival to be won against and
       nothing that moves */
    if (m.aiOff) return;
    const P = this.persona();
    this.assess();          // LAYER 1: read the board before deciding anything
    const tc = Bld.tcOf('A');
    if (!tc) return;        // rival destroyed
    this.choosePosture();   // LAYER 2: pick / hold the current plan
    const read = ai.read;
    this.learn(read);       // LAYER 5: fold observations into adaptive memory
    /* THE ENGINE ROAD (tests/rival-strength.mjs): a PUSH held for want of
       engines — towers known at the target, one raid already burnt, none in
       the yard — makes the WORKSHOP the day's whole purpose. The raid gate
       below refuses the doomed charge; this is the other half: the basic
       drill stands down (trainArmy), the workshop candidate turns commanding
       (bestBuild), and the savings jar + inner market fill its bill. Without
       it the treadmill wins forever: three spears a day ate every plank the
       market delivered, and the replayed day-171 save tried the workshop
       nine times in 120 days and could never once afford it.

       BUT THE TOWN IS NEVER LEFT UNGUARDED (AI.HOLD_FLOOR). Measured over
       six seeds of the fortified-town scenario, a hold runs 70-92 days on
       the seeds where it bites — long enough that attrition matters, and on
       one seed the standing army reached ZERO while the chief climbed to
       its workshop. A posture flip does release the hold once the town is
       actually threatened, which is why every one of those seeds still won;
       relying on that is relying on the emergency to arrive in time. So the
       drill stands down only while a real guard is still on its feet. The
       flap this invites is the harmless kind: at the floor it trains one
       spear, re-arms, and goes back to saving — a soldier or two out of the
       workshop bill, never a town standing open. */
    ai.heldForEngines = this.engineHold(read);
    this.campaignSelect(read);   // SIEGE CAMPAIGN: if a plain raid can't get in, commit to a named plan (before we choose what to build, so support can bias it)
    // AN ANCIENT WONDER GOING UP OUTRANKS THE WHOLE PLAN (tests/wonder.mjs) —
    // run before the day's spending, so the alarm cannot be crowded out by a
    // macro-action budget that has already been used on huts.
    if (!this.sunHush()) this.wonderWatch();   // …no war band musters under a card's swallowed sun (sunHush)
    // maybeWonder moved BELOW the acts refill (tests/calm-peace.mjs): laying
    // the site spends a macro action (Bld.place → aiAct), and here it was
    // asking with YESTERDAY'S leftover budget — usually zero, so the day-350
    // gate was a door that never opened in a live game.
    this.maybeMine();            // the map's GOLD SEAMS are contested too (tests/gold-mine.mjs)
    this.maybeProspect(read);    // …and a chief that can see none goes LOOKING
    this.workTheLand(read);      // spare hands FELL, QUARRY and HARVEST (tests/worked-ground.mjs)
    /* BEING SHELLED FROM GROUND WE CANNOT REACH outranks the whole plan — read
       it before the day's spending, so the answer can never be crowded out by
       a macro-action budget already spent on huts (the same reasoning the
       wonder alarm runs on). */
    this.noteGuns();
    this.answerTheGuns();

    // THE DAY'S HANDS: the chief gets a few macro actions per day (mode-scaled).
    // Every construction start / upgrade / training run / caravan spends one
    // (Bld.aiAct), so it does the best-scored few things a human could — the
    // utility layers still decide WHAT, this only decides HOW MUCH per day.
    ai.acts = m.aiActions != null ? m.aiActions : 2;
    // FIRST CALL on the fresh budget: the monument. Anything later in the day
    // can be crowded out by caravans and huts; the endgame plan may not be.
    this.maybeWonder();

    // small base income so the AI never fully stalls (scaled by difficulty).
    // A boom-opening chief works the fields harder in the first minutes.
    // Kept modest — the real income comes from its villager-crewed stations now.
    const op = ai.opening || {};
    const boomMult = op.bias === 'boom' && S.day <= (op.until || 0)
      ? (op.fired ? 1.2 : 1.08) : 1;
    /* A TRIBE WIPED OF ITS WORKERS still has hands. With the crewed economy, a
       chief whose last villager falls has NO income at all — it cannot afford
       the 50 food to hire another, so it sits inert behind its walls forever
       while the player mops up at leisure (a real game ended that way). When
       the fields are empty the whole village turns out to forage: enough to put
       a hand back on a plot in a week or so, never enough to fight from. */
    const relief = Units.count('A', u => Units.isVillager(u)) === 0 && Bld.tcOf('A') ? 4 : 1;
    /* …and a player's BLIGHT (js/deckfx-growth.js) withers the hall's trickle
       too: it is the tribe's production as surely as a farm's is. Exactly 1
       with no card running. (The inner market below is CONVERSION, not
       production — a blight never reaches it.) */
    const blight = window.Deck && Deck.mult ? Deck.mult('produce', 'A', tc) : 1;
    ai.res.food += 2 * m.aiOutput * boomMult * relief * blight;
    ai.res.wood += 2 * m.aiOutput * boomMult * relief * blight;
    ai.res.stone += 1 * m.aiOutput * boomMult * blight;
    ai.res.gold += 3 * m.aiOutput * blight;   // gold has no worker source for the rival — it trickles here
    Bld.dailyProduction('A');
    this.autoConvert();              // the inner market: surplus becomes the bottleneck resource

    /* ---- WORKFORCE FIRST: villagers ARE the rival's economy now (see
       Bld.dailyProduction — each living villager crews one station slot).
       Hiring happens BEFORE any other spending, the way a real player
       protects villager production: the pool grows toward a target that
       rises one hand every aiVillEvery days up to the mode's cap, at most
       one per day, each paid in food. Raiders that cut down its workers
       cut its income exactly like it cuts the player's. ---- */
    const wantV = Math.min(m.aiVillCap || 8, 3 + Math.floor(S.day / (m.aiVillEvery || 12)));
    if (Units.count('A', u => Units.isVillager(u)) < wantV) {
      // skim a little of each day's food into a hiring purse the army can't
      // eat — otherwise daily training drains the pot and the workforce never
      // grows (exactly the trap a sloppy human falls into)
      // (`aiVillPurse` a day: 15 pays for a hand about every third day)
      const put = Math.min(ai.res.food, m.aiVillPurse || 15);
      ai.res.food -= put; ai.purse = (ai.purse || 0) + put;
      if (ai.purse >= 50) {
        /* NO HIRING INTO A KILL ZONE (a real day-156 save): the player left
           two marksmen and a catapult parked at the hall's doorstep, and the
           forage valve fed them a fresh villager every few days — free kills,
           and a recovery that could never start. Enemy soldiers this close to
           the hall are inside its own vision, so the read is fog-honest. With
           NO soldier of its own to screen the new hand, the chief banks the
           purse and waits for the guns to move off; with any screen at all it
           hires as normal — but steps the hand out on the far side of the
           hall from the nearest threat, not blindly into it. */
        const sz2 = Bld.size(tc);
        // the funnel on the P clause (tests/calm-peace.mjs): at peace a
        // player soldier standing near the rival hall is a visitor, not a
        // kill zone, and an unscreened chief that banked its purse over one
        // would stop hiring villagers for the rest of a Calm run — stalling
        // the wonder race the sibling threat read is gated to protect.
        // Barbarians are outside the truce and still stop the hiring.
        const foes = S.units.filter(u => ((u.owner === 'P' && Combat.hostile('A', 'P')) || u.owner === 'R') &&
          !Units.isVillager(u) && !Units.isNaval(u) &&
          Math.hypot(u.x - (tc.x + sz2 / 2), u.y - (tc.y + sz2 / 2)) <= 10);
        const screened = Units.count('A', u => !Units.isVillager(u) && !Units.isNaval(u)) > 0;
        if (!foes.length || screened) {
          let spot = null, best = -1;
          for (let dy = -2; dy <= sz2 + 1; dy++) for (let dx = -2; dx <= sz2 + 1; dx++) {
            const x = tc.x + dx, y = tc.y + dy;
            if (!MapGen.inB(x, y) || !Path.passable(x, y, 'A') || Bld.at(x, y)) continue;
            const dmin = foes.length
              ? Math.min.apply(null, foes.map(u => Math.hypot(u.x - x, u.y - y))) : 99;
            if (dmin > best) { best = dmin; spot = { x, y }; }
          }
          if (spot) { ai.purse -= 50; Units.spawn('villager', 'A', spot.x, spot.y); }
        }
      }
    } else if (ai.purse) { ai.res.food += ai.purse; ai.purse = 0; }   // workforce full — bank the change

    /* ---- BUILD CREWS: no ghost construction. The rival's buildings rise only
       under a villager's hammer, exactly like the player's — every unmanned
       site or upgrade pulls the nearest free villager over (their build sprite
       plays on site). Kill the builder and the work STOPS until another hand
       is hired and walks out. Free to order (micro, not a macro action). ---- */
    {
      const sites = Bld.list('A').filter(b => b.construction > 0 || b.upgrading > 0);
      if (sites.length) {
        const busy = new Set();
        for (const u of S.units) if (u.owner === 'A' && u.task && u.task.type === 'build') busy.add(u.task.id);
        for (const site of sites) {
          if (busy.has(site.id)) continue;
          /* no hand is sent to works that kill their builders (AI.deadSite):
             an unstarted site is called off and its price comes home — the
             utility will re-site it on ground that has not eaten anyone */
          if (site.key !== 'tc' && this.deadSite(site)) {
            if (site.construction > 0 && site.key !== 'wonder') {
              const paid = site.paid || (!('paid' in site) && CFG.BUILDINGS[site.key].levels[0].cost) || {};
              for (const k in paid) ai.res[k] = (ai.res[k] || 0) + paid[k];
              Bld.removeToRuin(site, true);
            }
            continue;
          }
          let best = null, bd = 1e9;
          for (const u of S.units) {
            if (u.owner !== 'A' || !Units.isVillager(u)) continue;
            if (u.task && u.task.type === 'build') continue;
            const dd = Math.hypot(u.x - Bld.cx(site), u.y - Bld.cy(site));
            if (dd < bd) { bd = dd; best = u; }
          }
          if (!best) break;                    // no hands left alive — the works stand idle
          /* CAN THIS HAND ACTUALLY STAND AT THE WORKS? A site the town cannot
             reach (plotted into a sealed pocket by an older save, or the road
             to it razed/dug away since) must not glue a hand to it forever —
             Path.find hands back a best-effort route, so the assignment
             "succeeds" and the villager just stands at the dead end, while the
             site reads as owned and is never re-attempted anywhere else. A
             real game had the Sappers' Camp wedged that way for 50+ days,
             which silently disabled every bridge the chief could have built.
             Three straight days unreachable and an UNSTARTED site is abandoned
             (the materials come home) so the utility can re-site it on real
             ground; an upgrade in the same spot just waits — the building
             itself is finished and standing. */
          const route = Path.find(best.x | 0, best.y | 0, site.x, site.y, 'A');
          // …nor down a road that keeps killing the hands sent along it: the
          // works wait (three days of that and an unstarted site is called
          // off, paid back, to be sited again on ground that can be reached)
          if (site.key !== 'tc' && this.deadRoad(route)) {
            site.deadRd = (site.deadRd || 0) + 1;
            if (site.deadRd >= 3 && site.construction > 0 && site.key !== 'wonder') {
              const paid = site.paid || (!('paid' in site) && CFG.BUILDINGS[site.key].levels[0].cost) || {};
              for (const k in paid) ai.res[k] = (ai.res[k] || 0) + paid[k];
              Bld.removeToRuin(site, true);
            }
            continue;
          }
          const rEnd = route && route.length ? route[route.length - 1] : null;
          const standable = rEnd &&
            Math.hypot(rEnd.x + 0.5 - Bld.cx(site), rEnd.y + 0.5 - Bld.cy(site)) <= 1.55 + Bld.reach(site);
          if (!standable) {
            site.noReach = (site.noReach || 0) + 1;
            if (site.noReach >= 3 && site.construction > 0) {
              const cost = CFG.BUILDINGS[site.key].levels[0].cost;
              for (const k in cost) ai.res[k] = (ai.res[k] || 0) + cost[k];
              Bld.removeToRuin(site);
            }
            continue;
          }
          site.noReach = 0;
          Units.assignBuild(best, site);
          busy.add(site.id);
        }
      }
    }

    // A STARVING chief eats its surplus first: with the granary at the floor
    // and a mountain of goods, the caravan buys FOOD, not gold — an army no
    // one can feed never marches. A real 400-day game sat at 0 food for months
    // on 15,000 wood while its sappers, hulls and landing parties all starved
    // in the training queue; a human player would have traded inside a minute.
    if ((ai.res.food || 0) < 250) {
      for (const b of Bld.list('A')) {
        if (b.key !== 'trade' || !Bld.done(b) || b.upgrading || b.caravan) continue;
        const need = Bld.tradeSpec(b).input;
        let best = null, bestAmt = 0;
        for (const res of CFG.TRADE.goods) {
          if (res === 'gold' || res === 'food') continue;
          const amt = ai.res[res] || 0;
          if (amt >= need + 150 && amt > bestAmt) { bestAmt = amt; best = res; }
        }
        if (best) Bld.startTrade(b, 'food', best);
      }
    }

    /* THE WONDER CARAVANS (tests/calm-peace.mjs): with the monument goal set,
       gold buys the shortfall. STONE is the wall the race runs into — it is
       the map's one finite resource and the seams are long spent by day 300,
       so a peace chief's last leg is a purchasing problem: a 400-day sim
       banked 12k food and 10k gold against 385 stone and never broke ground.
       The buy rate is deliberately awful; a treasury with nothing else to
       buy pays it. Famine (above) still outranks the monument. */
    if (ai.goal && ai.goal.wonder && (ai.res.gold || 0) > 800 && (ai.res.food || 0) >= 250) {
      for (const b of Bld.list('A')) {
        if (b.key !== 'trade' || !Bld.done(b) || b.upgrading || b.caravan) continue;
        let want = null, worst = 0;
        for (const k of ['stone', 'wood', 'food']) {
          const deficit = (ai.goal.cost[k] || 0) - (ai.res[k] || 0);
          if (deficit > worst) { worst = deficit; want = k; }
        }
        if (want) Bld.startTrade(b, want, 'gold');
      }
    }

    // …and a chief sitting on a gold hoard while the woodpile is bare BUYS its
    // way out: gold → wood through the post. The buy rate is deliberately
    // awful, but an awful rate beats a treasury nobody can spend — a real
    // Hard game died in REBUILD with 1,352 gold banked and 66 wood, unable
    // to afford a single hall while gold trickled in uselessly forever.
    if ((ai.res.gold || 0) > 600 && (ai.res.wood || 0) < 200) {
      for (const b of Bld.list('A')) {
        if (b.key !== 'trade' || !Bld.done(b) || b.upgrading || b.caravan) continue;
        Bld.startTrade(b, 'wood', 'gold');
      }
    }

    // run any Trading Posts: send a caravan out with a genuine surplus good,
    // like a player would. Stingy — keeps a reserve, one caravan per post, and
    // doesn't bother once the treasury is already flush with gold.
    if ((ai.res.gold || 0) < 400) {
      for (const b of Bld.list('A')) {
        if (b.key !== 'trade' || !Bld.done(b) || b.upgrading || b.caravan) continue;
        const need = Bld.tradeSpec(b).input;
        let best = null, bestAmt = 0;
        for (const res of CFG.TRADE.goods) {
          if (res === 'gold') continue;                 // the chief sells goods FOR gold, not gold for goods
          const amt = ai.res[res] || 0;
          if (amt >= need + 150 && amt > bestAmt) { bestAmt = amt; best = res; }   // trade only a real surplus
        }
        if (best) Bld.startTrade(b, 'gold', best);
      }
    }

    /* ---- VARIABLE OPENINGS, early behaviors (first minutes only) ---- */
    if (op.bias === 'scout' && op.fired && !op.scoutDone && S.day >= 2) {
      // the horselord's rider rides out to LOOK for the player — eyes under
      // fog, not a homing beacon. It probes toward the far unknown and the
      // memory of where the player was last seen guides later hooves.
      const rider = S.units.find(u => u.owner === 'A' &&
        (u.kind === 'rider' || u.kind === 'horsearcher') && !u.tUnit && !u.tBld);
      const dst = this.knownPlayerTC() || this.scoutTarget();
      if (rider && dst) {
        op.scoutDone = true;
        const spot = MapGen.findNear(dst.x, dst.y, 5, (x, y) => Path.passable(x, y, 'A')) || dst;
        rider.task = { type: 'move', x: spot.x, y: spot.y }; Units.setPath(rider, spot.x, spot.y);
        ai.scoutId = rider.id;
      } else if (S.day > 10) op.scoutDone = true;   // no horse this life — let it go
    }
    if (op.bias === 'turtle' && op.fired && !op.towerDone && S.day <= (op.until || 0)) {
      // the mason raises a watchtower before almost anything else
      if (Bld.list('A').some(b => b.key === 'tower')) op.towerDone = true;
      else if (this.tryBuild('tower')) op.towerDone = true;
    }

    /* ---- repair crews: chip damage must not accumulate forever. Any
       damaged building heals slowly once no enemy stands over it.
       AND YES, THIS IS ONE-SIDED, for the reason Combat.bestFoe is: the
       player can ORDER a repair and a chief cannot be told to. The player's
       own mending is CFG.REPAIR_RATE — half a building's hp for a day of a
       villager's time, ten times this rate — so the trade is fast-but-costs-
       labour against free-but-slow, not a gift. Flagged as an undocumented
       asymmetry in a symmetry audit; it is deliberate, and now it says so. */
    for (const b of Bld.list('A')) {
      if (!Bld.done(b) || b.hp >= b.maxhp) continue;
      const foe = Combat.nearestUnit(Bld.cx(b), Bld.cy(b), 6 + Bld.reach(b),
        o => Combat.hostileToBld(b, o) && !Units.isPassive(o));
      if (!foe) b.hp = Math.min(b.maxhp, b.hp + b.maxhp * 0.05);
    }

    /* ---- the town alarm: when buildings burn, idle soldiers converge on
       the fight instead of holding posts across town, and a tribe caught
       with NO army rushes spears into hands, savings be damned ---- */
    if (ai.alarm && S.day - ai.alarm.day <= 1) {
      for (const u of S.units) {
        if (u.owner !== 'A' || !Units.isMilitary(u) || Units.isNaval(u) || u.kind === 'siegetower') continue;
        if (u.tUnit || u.tBld || (u.task && u.task.type === 'raid')) continue;
        if (Math.hypot(u.x - ai.alarm.x, u.y - ai.alarm.y) <= 4) continue;
        u.task = { type: 'move', x: ai.alarm.x, y: ai.alarm.y };
        u.anchor = { x: ai.alarm.x + 0.5, y: ai.alarm.y + 0.5 };
        Units.setPath(u, ai.alarm.x, ai.alarm.y);
      }
      if (Units.count('A', u => Units.isMilitary(u) && !Units.isNaval(u)) === 0) {
        const hall = S.buildings.find(b => b.owner === 'A' && !b.upgrading && Bld.done(b) &&
          (b.key === 'barracks' || b.key === 'stable' || b.key === 'range'));
        if (hall) {
          const kind = hall.key === 'stable' ? 'rider' : hall.key === 'range' ? 'archer' : 'defender';
          Bld.train(hall, kind); Bld.train(hall, kind);
        }
      }
    }

    /* ---- LAYER 3: utility-scored economy, defense, construction & army.
       (a) reserve the next Town Center's cost so cheap builds don't drain
       the jar (utility still decides WHAT to build with the surplus);
       (b) safety actions may fire any day; (c) on the build cadence, the
       single best-scored construction/upgrade; (d) posture- and
       counter-weighted training plus navy. No fixed order — the choice is
       continuous, so behavior shifts smoothly instead of on cliff edges. ---- */
    if (ai.goal && ai.goal.ws &&
        (S.day > ai.goal.until || Bld.list('A').some(b => b.key === 'siege'))) ai.goal = null;
    if (ai.goal && !ai.goal.ws && ((ai.goal.book || ai.goal.hall || ai.goal.vet || ai.goal.wonder) ? S.day > ai.goal.until
        : (tc.level >= 3 || tc.upgrading || S.day > ai.goal.until))) ai.goal = null;
    /* THE WONDER JAR (tests/calm-peace.mjs): a chief at peace spends wood and
       stone the day they arrive — perpetual upgrades ate every plank, and a
       345-day sim banked 10k food and 10k gold against 45 wood, so the
       monument gate was open and the treasury could never walk through it.
       From 60 days before its wonder gate (late enough that the hall-tier
       goals have had their run — an earlier jar starved TC3 and the food
       economy with it), the peace chief runs the same
       reservation the hall tiers use — it outranks the TC goal (the wonder
       needs no hall, and a peace run's endgame IS the monument). */
    {
      const wGate = G.modeCfg().aiWonderDay != null ? G.modeCfg().aiWonderDay : (CFG.WONDER.aiDay || 350);
      if (S.peace && G.wonderInPlay() && S.day >= wGate - 60 && !Bld.list('A').some(b => b.key === 'wonder')) {
        if (!ai.goal || !ai.goal.wonder)
          ai.goal = { cost: Bld.effCost('A', 'wonder'), until: wGate + 150, wonder: true };
      }
    }
    if (!ai.goal && ai.heldForEngines && tc.level >= 3 &&
        !Bld.list('A').some(b => b.key === 'siege'))
      ai.goal = { cost: CFG.BUILDINGS.siege.levels[0].cost, until: S.day + 25, ws: true };
    if (!ai.goal && tc.level < 3 && !tc.upgrading && S.day > P.tcDays[tc.level - 1])
      ai.goal = { cost: CFG.BUILDINGS.tc.levels[tc.level].cost, until: S.day + 20 };
    /* SAVE FOR THE VETERAN UNLOCK. Champions, lancers and fire archers all
       need their hall at Lv 3, and that tier is a lump (300 wood + 220 stone
       for a barracks) that never gets saved for — so timber dribbled away into
       towers, walls and basic troops while the chief sat on eight hundred gold
       it had no way to spend and fielded ZERO veterans against a target of
       nine. Once there's a real army to upgrade, the next hall tier becomes a
       reservation like the Town Center's, and the treasury stops leaking. */
    if (!ai.goal && tc.level >= 3) {
      const army = Units.count('A', u => Units.isMilitary(u) && !Units.isNaval(u));
      if (army >= 5) {
        const hall = Bld.list('A')
          .filter(b => ['barracks', 'range', 'stable'].includes(b.key) && (b.level || 1) < 3 && Bld.done(b) && !b.upgrading)
          .sort((a, b) => (b.level || 1) - (a.level || 1))[0];   // finish the closest one first
        if (hall) ai.goal = { cost: CFG.BUILDINGS[hall.key].levels[hall.level].cost, until: S.day + 25, vet: true };
      }
    }
    ai._free = true;                              // emergencies don't queue behind the day's chores
    this.freeTheTown(tc);
    const didSafety = this.digAndProtect(read);
    ai._free = false;
    /* ARMY BEFORE BRICKS when the yard is empty: a chief with half (or less)
       of its target force drills FIRST, so the day's resources arm hands
       before they roof houses — no more all-city-no-army mornings. Otherwise
       construction leads and training takes what's left. Safety acting no
       longer swallows the whole day: the action budget is the throughput
       limit, so the best build/upgrade still runs after an emergency. */
    const standing = Units.count('A', u => Units.isMilitary(u) && !Units.isNaval(u) && !Units.isSiege(u));
    const wantNow = this.armyWant(m, ai.posture);
    let armyFirst = standing * 2 < wantNow;
    /* THE WAR CHEST BEATS THE MUSTER ROLL when the army is already parked at a
       shore it cannot cross: the diagnosed day-320 game hired a 30-wood
       defender every single day, so the 60-wood dock and 120-wood sappers'
       camp it needed were never affordable for two hundred days — spears
       queued for an assault that could not physically reach the enemy. While
       the war is stuck and a crossing enabler is both MISSING and short of
       wood, army training yields the day's wood to it. */
    if (armyFirst && this.warStuck()) {
      const have = { dock: S.buildings.some(b => b.owner === 'A' && b.key === 'dock'),
                     sapper: S.buildings.some(b => b.owner === 'A' && b.key === 'sapper') };
      const w = ai.res.wood || 0;
      const needDock = !have.dock && w < ((CFG.BUILDINGS.dock.levels[0].cost.wood || 0) + 20);
      const needSap = !have.sapper && w < ((CFG.BUILDINGS.sapper.levels[0].cost.wood || 0) + 20);
      if (needDock || needSap) armyFirst = false;
    }
    if (armyFirst) this.trainForces(m, read);
    // THE OPENING BOOK: the persona's rehearsed build order, played crisply —
    // while it runs it owns construction (bestBuild dithering starts after)
    const inBook = this.openingBook();
    // …and while the book owns ordinary construction, a COMMANDING candidate
    // (a sea war's dock, the answer to a battery) may still take the day
    if (S.day % (m.aiBuildEvery || 2) === 0) this.bestBuild(read, inBook ? this.COMMANDING : 0);
    if (S.day % 4 === 0) this.aiWarCamp(read);   // occasionally stake a forward base for a push
    if (!armyFirst) this.trainForces(m, read);
    // SAPPERS: first priority is breaching where a raid party is stuck — clear the
    // woods or bridge the water so the assault gets through — then defensive moats
    // and offensive breaches
    this.breachStall(read);
    this.terraform(read);

    /* ---- SCOUTING: the rival is blind beyond its own eyes, so it must go
       LOOK. When it hasn't found the player's town — or its memory of it has
       gone stale — it dispatches a probe toward the far unknown (or toward
       where the player was last seen) to refresh what it knows. It won't
       strip its home guard to do it: a spare rider goes first, else a
       villager, and only a spare soldier if there are several to spare.
       PACED, never a death march: dispatches sit at least 8 days apart, each
       scout that never comes home stretches the wait (the road is clearly
       watched), and after two lost villagers no villager is risked again —
       hands belong on farms and building sites, not a daily parade into the
       player's tower fire. Fresh eyes on the town reset the caution. ---- */
    /* ANY known building ends the emergency: the anchor is what the war
       needs, and "assume the hall is close to what we found" is the design
       (the player's own words). Stale intel still restarts a gentle watch. */
    const kA = read.anchor;
    if (kA && S.day - (kA.seen || 0) <= 2) ai.scoutFail = 0;     // intel refreshed — the road worked
    const blind = !kA;                                           // never laid eyes on ANYTHING of theirs
    const needScout = blind || (S.day - (kA.seen || 0) > 40);
    if (!ai.scouts) ai.scouts = [];
    // retire scouts that died, arrived, or are no longer needed
    ai.scouts = ai.scouts.filter(id => {
      const u = S.units.find(x => x.id === id);
      if (!u) { ai.scoutFail = (ai.scoutFail || 0) + 1; return false; }
      if (!needScout) {                       // FOUND THEM — the search is over
        u.task = null; u.scouting = false;    // fall in as a soldier again
        return false;
      }
      // a scout put ashore by sea has no road home: it walks ITS land out,
      // and what becomes of it afterwards is seaSearch's to say
      if (u.task && u.task.type === 'move') return true;         // still walking its leg
      // leg done and we're still blind: sweep ON to the next unexplored frontier
      // …a party put ashore by sea has a whole land to walk and no second visit
      const maxLegs = Units.isVillager(u) ? 1 : (ai.seaParty && ai.seaParty.ids.includes(u.id) ? 14 : 6);
      if ((u.scoutLegs || 0) >= maxLegs) { u.scouting = false; return false; }
      const nxt = this.searchTarget(u);
      if (!nxt) { u.scouting = false; return false; }
      u.task = { type: 'move', x: nxt.x, y: nxt.y };
      u.anchor = { x: nxt.x + 0.5, y: nxt.y + 0.5 };
      Units.setPath(u, nxt.x, nxt.y);
      u.scoutLegs = (u.scoutLegs || 0) + 1;
      return true;
    });
    ai.scoutId = ai.scouts[0] || 0;                              // legacy field, kept for saves
    /* HOW HARD TO LOOK. Two different problems wear the same word:
         BLIND  — we have never found them. Nothing offensive can happen until
                  we do (every attack layer is gated on knowing their hall), so
                  this is an emergency: send a PAIR, keep them out, and do it
                  even while we are being hit — especially then, since someone
                  is clearly out there and we still don't know where from.
         STALE  — we found them once and the memory has aged. No emergency:
                  the old cautious pacing applies so we don't parade the
                  workforce into their towers for a map update.
       Once their hall is known the search stops dead and those hands go back
       to soldiering — see the retirement pass above. */
    /* Even blind, the road can be lethal — scouts that never come home mean the
       way is watched. Being blind is existential, so the search never stops
       outright, but it backs off hard as parties are lost (5d, then 12, 19, 26…
       up to 40) and stops sending them in pairs. Otherwise a chief with a
       tower-lined approach feeds its whole army down the same path a few at a
       time — which is exactly the death-march this pacing was added to stop. */
    const fails = Math.min(5, ai.scoutFail || 0);
    const wantScouts = blind && S.day >= 8 && fails <= 1 ? 2 : 1;
    // blindness is existential, so the backoff is CAPPED: the old ladder
    // reached 40+ day gaps and a chief went 240 days without an army ever
    // finding the enemy (the day-171 survey) — 18 days is the most patience
    // a blind tribe is allowed
    const gap = blind ? Math.min(5 + fails * 7, 18) : 8 + Math.min(4, ai.scoutFail || 0) * 12;
    const mayLook = needScout && ai.scouts.length < wantScouts &&
      (blind || !read.underThreat) &&
      S.day - (ai.scoutDay == null ? -99 : ai.scoutDay) >= gap;
    if (mayLook) {
      /* WHO CAN BE SPARED. Ordinarily anyone already swinging at something is
         off the list. But a BLIND tribe under attack has every hand drafted
         into the militia (Combat gives them a target the moment the town is
         besieged), so "everyone is busy" became a permanent deadlock: nobody
         could be spared, so it never learned who was hitting it, so it never
         fought back — the punching bag the day-74 game ended as. While blind,
         a body fighting at home can be pulled out and sent to look; knowing
         where the enemy lives is worth more than one extra militiaman. */
      const engaged = u => u.tBld || u.scouting ||
        (u.task && (u.task.type === 'raid' || u.task.type === 'move' || u.task.type === 'build'));
      const busy = u => u.tUnit || engaged(u);
      const spares = S.units.filter(u => u.owner === 'A' && !Units.isNaval(u) &&
        (blind ? !engaged(u) : !busy(u)));
      const soldiers = spares.filter(u => Units.isMilitary(u) && u.kind !== 'siegetower' && !Units.isSiege(u));
      const villagers = spares.filter(u => Units.isVillager(u));
      // a horse is the born scout; otherwise a spear can be spared while blind
      // (a home guard is still kept back), and only then a villager
      const guard = blind ? (fails >= 2 ? 2 : 1) : 3;   // a proven-deadly road doesn't get the home guard too
      const pick = soldiers.find(u => u.kind === 'rider' || u.kind === 'horsearcher')
        || (soldiers.length > guard ? soldiers[0] : null)
        || (((ai.scoutFail || 0) < 2 || blind) && villagers.length >= (blind ? 3 : 4) ? villagers[0] : null);
      const dst = pick ? this.searchTarget(pick) : null;
      if (dst && pick) {
        pick.tUnit = 0; pick.militia = false;   // stood down from the line, sent to look
        pick.task = { type: 'move', x: dst.x, y: dst.y };
        pick.anchor = { x: dst.x + 0.5, y: dst.y + 0.5 };
        Units.setPath(pick, dst.x, dst.y);
        pick.scouting = true; pick.scoutLegs = 1;
        ai.scouts.push(pick.id);
        ai.scoutId = ai.scouts[0];
        ai.scoutDay = S.day;                                     // starts the between-scouts clock
      }
    }

    /* THE SEA LOOKS TOO (tests/rival-strength.mjs): on a water map the land
       search can walk every shore it owns and still be blind — the enemy is
       across the water, and the survey's worst seed proved it: 12 land
       scouts, 61% of the map seen, vision within 2.2 tiles of the player's
       hall — and not one building learned, because everything of theirs
       stands on ground no rival foot can reach. So while the chief is blind
       it keeps a STANDING SEA PATROL, not a single errand: one hull (a
       fishing boat will do — eyes are eyes, and blindness outranks the
       nets), a fresh leg to the farthest unseen water whenever the last one
       ends, and once the water is all charted, a coasting patrol along
       whichever seen water borders the most unseen land — which is exactly
       where a shoreline town comes into view. Blind with a dock and no hull
       at all, it lays a keel. Sightings land in ai.seen/knownB through the
       ordinary vision pass, so the fleet needs no special report-back.

       AND THE BOAT GOES BACK TO ITS NETS. A drafted fishing boat is only
       LENT to the search: the rival's boats are put on the water exactly
       once, the day they are trained (Bld.update's fresh-fishboat branch),
       and nothing in the game re-employs an idle one — so a hull left
       standing off after the enemy is found is a food source lost for the
       rest of the run, and it still counts against the fleet cap, so no
       replacement is ever laid down either. The patrol therefore stands
       down the moment it has done its job. */
    if (read.anchor && ai.seaScoutId) {
      const back = S.units.find(u => u.id === ai.seaScoutId);
      if (back) {
        back.scouting = false;
        if (back.kind === 'fishboat' && !Units.moving(back) && (!back.task || back.task.type === 'move')) {
          back.task = null;
          const fs = MapGen.findNear(back.x | 0, back.y | 0, 8, (x, y) => Units.canFish(x, y));
          if (fs) Units.assignFish(back, fs.x, fs.y);
        }
      }
      ai.seaScoutId = 0;
    }
    if (!read.anchor && S.day >= 10) {
      let hull = S.units.find(u => u.id === ai.seaScoutId);
      if (!hull || !Units.isNaval(hull)) { hull = null; ai.seaScoutId = 0; }
      if (!hull) {
        hull = S.units.find(u => u.owner === 'A' && Units.isNaval(u) && !u.tUnit && !u.tBld &&
          !(u.task && u.task.type === 'move'));
        if (hull) {
          ai.seaScoutId = hull.id;
          if (hull.task && hull.task.type === 'fish') hull.task = null;
        }
      }
      if (!hull && S.day - (ai.seaScoutDay || -99) >= 8) {
        const dk = S.buildings.find(b => b.owner === 'A' && b.key === 'dock' &&
          Bld.done(b) && !b.upgrading && b.queue.length === 0);
        if (dk && Bld.canAfford(CFG.BUILDINGS.dock.train.fishboat.cost, ai.res))
          Bld.train(dk, 'fishboat');
      }
      if (hull && (!hull.task || !Units.moving(hull))) {
        /* legs aim only at water the hull can actually SAIL — its own
           connected body. The first patrol deadlocked for 160 days
           re-picking the farthest unseen lake on the map, which was a lake
           it could never enter: setPath refused every day, and the refusal
           chose nothing different tomorrow. */
        const body = this.waterBody(hull.x | 0, hull.y | 0);
        if (body) {
          let bestW = null, bd2 = -1;
          for (let y2 = 1; y2 < CFG.H - 1; y2 += 2) for (let x2 = 1; x2 < CFG.W - 1; x2 += 2) {
            const i2 = y2 * CFG.W + x2;
            if (!body.mask[i2] || (ai.seen && ai.seen[i2])) continue;
            const d2 = Math.hypot(x2 - hull.x, y2 - hull.y);
            if (d2 > bd2) { bd2 = d2; bestW = { x: x2, y: y2 }; }
          }
          if (!bestW) {
            // its whole sea is charted — coast wherever the water borders the
            // most UNSEEN land: the lane a shoreline town shows itself to
            let bl = null, bs = 0;
            for (let y2 = 1; y2 < CFG.H - 1; y2 += 2) for (let x2 = 1; x2 < CFG.W - 1; x2 += 2) {
              const i2 = y2 * CFG.W + x2;
              if (!body.mask[i2]) continue;
              let dark = 0;
              for (const [ox, oy] of [[1,0],[-1,0],[0,1],[0,-1],[2,0],[-2,0],[0,2],[0,-2]]) {
                const nx = x2 + ox, ny = y2 + oy;
                if (!MapGen.inB(nx, ny)) continue;
                const ii = ny * CFG.W + nx;
                if (S.map.terrain[ii] !== T.WATER && !(ai.seen && ai.seen[ii])) dark++;
              }
              if (dark > bs) { bs = dark; bl = { x: x2, y: y2 }; }
            }
            bestW = bl;
          }
          if (bestW && Units.setPath(hull, bestW.x, bestW.y)) {
            hull.task = { type: 'move', x: bestW.x, y: bestW.y };
            hull.scouting = true;
            ai.seaScoutDay = S.day;
          }
        }
      }
    }

    /* ---- raids: launch when strong, RETREAT when it goes wrong. A party
       cut below a third of its strength (or bogged down for 8+ days) breaks
       off and marches home to fight another day. And a long stalemate makes
       any chief bolder — the power bar to raid decays slowly after day 90,
       so a turtled game still ends in fire and iron. ---- */
    const mem = ai.memory || (ai.memory = { wallStop: false, wallHit: 0 });
    if (!mem.laneDef) mem.laneDef = {};
    const raiders = S.units.filter(u => u.owner === 'A' && u.task && u.task.type === 'raid' && !u.harass);
    if (raiders.length) {
      const tooFew = ai.raidN && raiders.length <= Math.max(1, Math.floor(ai.raidN * 0.35));
      const tooLong = ai.raidDay && S.day - ai.raidDay > 8;
      // NO MERCY AT THE GATES: a party standing over a battered Town Center
      // presses the kill instead of breaking off — a nearly-razed hall is the
      // one prize worth dying for (villagers sheltering inside change nothing).
      // Requires the party actually AT the hall; a beaten party scattered far
      // from it still retreats as usual.
      const ptc = Bld.tcOf('P');
      const killShot = ptc && ptc.hp < ptc.maxhp * 0.35 && raiders.length >= 2 &&
        raiders.some(u => Math.hypot(u.x - Bld.cx(ptc), u.y - Bld.cy(ptc)) < 12);
      if (killShot) {
        ai.raidDay = Math.max(ai.raidDay || 0, S.day - 4);        // hold the break-off clock while the kill is on
        for (const u of raiders)                                   // idle hands swing at the hall itself
          if (!u.tBld && !u.tUnit) Units.orderAttackBuilding(u, ptc);
      } else if (tooFew || tooLong) {
        // LAYER 5: learn from how this raid went. Razing something means the
        // approach worked; stalling on walls means try the flank next time —
        // so the chief never suicides into the same wall twice.
        const razed = Bld.list('P').length < (ai.raidFoeBld || 1e9);
        // PRESS THE ADVANTAGE: a party that's WINNING (razed something, still
        // mostly intact) doesn't march home on a timer — it rolls on to the
        // next mark. A human snowballs a won fight; now so does the chief.
        // Bounded to two extensions so a stalemate still ends in a withdrawal.
        if (!tooFew && razed && raiders.length >= Math.ceil((ai.raidN || 1) * 0.6) && (ai.raidExt || 0) < 2) {
          ai.raidExt = (ai.raidExt || 0) + 1;
          ai.raidDay = S.day;                              // fresh clock for the next push
          ai.raidFoeBld = Bld.list('P').length;            // fresh yardstick — progress must continue
          mem.wallStop = false;
        } else {
          if (razed) { mem.wallStop = false; mem.towerStop = 0; }
          else if ((mem.wallHit || 0) > 0) mem.wallStop = true;
          // TOWERS STOPPED IT: a fruitless raid into remembered tower cover
          // stamps the lesson — trainForces answers with engines for 40 days
          if (!razed && ai.raidObj) {
            const kb2 = ai.knownB || {};
            for (const k2 in kb2) { const b2 = kb2[k2];
              if (b2.owner === 'P' && b2.key === 'tower' &&
                  Math.hypot(b2.x - ai.raidObj.x, b2.y - ai.raidObj.y) <= 9) { mem.towerStop = S.day; break; } }
          }
          // remember which LANE this was: a stalled/beaten push marks its lane as
          // defended (next time commit elsewhere); a productive one softens it
          if (ai.raidLane) {
            const cur = mem.laneDef[ai.raidLane] || 0;
            mem.laneDef[ai.raidLane] = razed ? Math.max(0, cur - 1) : Math.min(6, cur + (tooFew ? 2 : 1));
          }
          for (const k in mem.laneDef) mem.laneDef[k] = Math.max(0, mem.laneDef[k] - 0.15);   // slow decay
          for (const u of raiders) {
            u.task = { type: 'move', x: tc.x, y: tc.y + 2 };
            u.tUnit = 0; u.tBld = 0; u.tBridge = null; u.probe = false; u.raidObj = null;
            u.anchor = { x: tc.x + 0.5, y: tc.y + 2.5 };
            Units.setPath(u, tc.x, tc.y + 2);
          }
          ai.raidN = 0; ai.raidObj = null; ai.raidLane = null; ai.raidExt = 0;
          if (tooFew) G.log('The rival war party breaks off and retreats!');
        }
      }
    } else { ai.raidN = 0; ai.raidObj = null; ai.raidLane = null; }

    if (ai.raidCd > 0) ai.raidCd--;
    // SIEGE CAMPAIGN owns the attack decision when a named plan is live — it launches
    // its tailored assault (siege train / landing / escalade / breach / storm) or
    // deliberately HOLDS while it tools up, so the chief commits instead of throwing
    // an ordinary doomed raid at the same wall. Falls through to normal raids otherwise.
    /* FINISH IT. Once the chief can see the town has no villagers left, there
       is nothing to husband a host for — no counter-attack is coming, no wall
       will be rebuilt, no hand will put out a fire. Everything goes on the
       hall, ahead of the campaign and the raid cadence both, and it is re-issued
       every day so the ordinary break-off timers can't call the host home
       halfway through. This is what turns a twenty-day chip-down into an end. */
    /* NO WAR BAND MUSTERS UNDER A SWALLOWED SUN (the card, js/deckfx-rival.js):
       while the dark is over this tribe every road to a fight stays shut —
       the storm, the campaign and its second front, the ordinary raid, the
       purge, the hunt and the harass sorties. A party already in the field
       is not called home; it stands and stares with everyone else. */
    const hushed = this.sunHush();
    const storming = !hushed && this.foeSpent() && this.stormTheHall(read.knownTC) > 0;
    if (storming) {
      if (!ai.finishLogged) {
        ai.finishLogged = true;
        G.foeNote('🔥 The rival sees your village empty of hands — every warrior turns on the Town Center!');
      }
    } else ai.finishLogged = false;
    // `storming` short-circuits the campaign (nothing left to plan around) and,
    // as an owner of the attack, stands the ordinary raid block down — but the
    // rest of the day still runs, so nothing else the chief does is skipped.
    const campOwns = storming || hushed || this.campaignLaunch(read, m);
    // …and while that plan grinds at the ditch, the reserve can go by sea
    if (!hushed) this.secondFront(read);
    // …and when the walk is spent and the world goes on over the water, a
    // party goes ashore to look (AI.seaSearch)
    if (!hushed) this.seaSearch(read);
    /* ---- COASTAL WATCH. A player sail has been seen (read.navalThreat, the
       GUN_MEMORY-remembered fog-honest sighting): idle fighting hulls take
       the Defend stance and hold the water off the dock — the same
       owner-agnostic garrison rules every soldier plays by — instead of
       drifting while a landing runs in. Stood down when the memory fades,
       so a chief that saw one sail a season ago goes back to fishing wars.
       Transports and fishing boats are never drafted: one is the invasion
       barge, the other is dinner. ---- */
    for (const u of S.units) {
      if (u.owner !== 'A' || !Units.isNaval(u) || u.kind === 'fishboat' || Units.isTransport(u)) continue;
      if (read.navalThreat) {
        if (!u.defend && !u.task) Units.setDefend(u, true);
      } else if (u.defend) {
        Units.setDefend(u, false);
      }
    }
    /* ---- LAYER 2 drives IF we attack; the read drives WHEN. Only the
       attack postures march, and a real opening (foeVuln) beats any day
       timer — so the rival strikes an undefended player on the state of
       the board, not the calendar. PUSH masses a decisive force; PRESSURE
       sends a smaller party to pick off soft targets and retreat. ---- */
    // it can only march on a town it has FOUND, and it sizes the enemy by what
    // it has SEEN (read.foePower), not the true roster — fog binds the chief
    const mine = this.power('A'), theirs = read.foePower;
    const pl = this.plan();
    const attackPosture = ai.posture === 'PUSH' || ai.posture === 'PRESSURE';
    // exploitation appetite (difficulty) sets how much of an edge it needs
    const aggro = Math.min(1.25, pl.aggression * (0.5 + 0.6 * (m.aiAggro || 1)));
    const boldness = Math.max(0.8,
      P.raidPower - aggro * 0.5 - ((read.foeVuln || read.strikeWindow) ? 0.35 : 0) - Math.max(0, S.day - 90) * 0.005);
    // a real opening beats the raid floor at every level — but how EARLY it
    // may (aiVulnDay) is the mode's: a thin town on day 14 is the intended
    // Hard experience and a new player's first game on Moderate
    const dayFloor = (read.foeVuln || read.strikeWindow) ? (m.aiVulnDay || 12) : Math.max(16, m.aiRaidDay + P.raidDayAdd);
    // a SCOUTED strike window cuts the raid clock short: the enemy's army is
    // seen away from home NOW — waiting out a cooldown wastes the moment
    if (read.strikeWindow && attackPosture && ai.raidCd > 1 && mine > theirs) ai.raidCd = 1;
    // TWO-FRONT SPACING: on Hard, the chief won't march while a barbarian wave is
    // imminent or still fresh on the field — piling a rival raid onto a raider
    // wave stacks into an unsurvivable window. It HOLDS (this cycle only), then
    // strikes on the next clear day, so it's no less aggressive, just better
    // timed. A wide-open player (foeVuln) is still too tempting to pass up.
    const waveNear = m.barbSpacing && !read.foeVuln &&
      ((S.wave.next - S.day) <= 3 || (S.day - (S.wave.lastDay || -99)) <= 4);
    if (!campOwns && read.anchor && attackPosture && ai.raidCd <= 0 && !raiders.length && S.day >= dayFloor && mine >= 3 && !waveNear) {
      const troops = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) &&
        !Units.isNaval(u) && u.kind !== 'siegetower' && !(u.task && u.task.type === 'raid'));
      const push = ai.posture === 'PUSH';
      const cr = this.creativity();
      // vary the committed fraction within sound bounds so two games with the
      // same posture don't send the same-sized party every time
      const shareJit = 1 + (G.rand() - 0.5) * 0.5 * cr;
      const share = Math.max(0.4, Math.min(1, (push ? Math.max(0.66, P.raidShare) : Math.min(0.5, P.raidShare)) * shareJit));
      const need = push ? Math.max(4, Math.ceil(theirs * boldness) + 1) : 3;
      let strong = push ? (mine >= 4 && (mine > theirs * boldness || (read.strikeWindow && mine > theirs)))
        : (read.foeVuln || read.strikeWindow || read.softCount > 0 || mine > theirs * boldness);
      /* A BURNT CHIEF BRINGS THE TOOLS OR STAYS HOME (tests/rival-strength.mjs).
         The day-171 replay marched wave after wave of spears into eight
         towers for 120 days and razed NOTHING — the retreat logic pulled
         each party home, the next one walked the same ground. Once towers
         are KNOWN at the target and one raid has already come home
         empty-handed (mem.towerStop), the main assault holds until the
         party can actually crack stone: an engine marches with it, or the
         known guns are gone. Massing and the tech road continue meanwhile
         (armyWant stays PUSH-sized; the workshop chain is what the held
         days buy), and the harass block still bleeds the OUTLYING economy —
         holding the doomed charge is not peace. */
      const towered = (read.foeTower || 0) > 0;
      const burnt = !!mem.towerStop;   // cleared by SUCCESS (a razing raid), not by time
      const hasEngine = troops.some(u => Units.isSiege(u) || u.kind === 'ballista');
      if (push && towered && burnt && !hasEngine) strong = false;
      raidOut: if (strong && troops.length >= need) {
        const party = troops.slice(0, Math.max(need, Math.ceil(troops.length * share)));
        // LAYER 4: pick the main objective. Prefer the LEAST-DEFENDED approach
        // lane (memory + remembered towers) when committing a PUSH.
        const lanes = this.playerLanes().filter(l => this.walksTo(l.mid.x, l.mid.y));
        const mainObj = this.chooseRaidObj(read, push);
        // nothing feet can reach: no column marches (and no cooldown is spent)
        if (!mainObj) break raidOut;
        const mainLane = lanes[0] || null;
        if (push && mainLane && mainObj && mainObj.type === 'tc' && !mainObj.flank) {
          mainObj.x = mainLane.mid.x; mainObj.y = mainLane.mid.y; mainObj.lane = mainLane.key;
        }
        /* MULTI-LANE PROBING (difficulty-scaled). Calm marches one telegraphed
           column. Moderate occasionally peels off a feint down a second lane.
           Hard actively probes 2+ lanes — harass parties on alternate routes to
           find the undefended gap and pull the player's defenders — then the
           main force commits to the lane memory says is softest. Probes are
           small; if they meet a defended lane the retreat logic pulls them
           home (no suicidal dribbles), and that lane is remembered as defended. */
        // feint/split likelihood is driven by CREATIVITY (which scales with
        // difficulty): a straight chief marches one column, a creative one peels
        // off probes on alternate lanes — so the approach isn't memorisable.
        let probes = 0;
        if (lanes.length >= 2) {
          if (m.aiRaidDay <= 32) probes = G.rand() < 0.45 + 0.45 * cr ? 2 : 1;  // hard: mostly splits
          else probes = G.rand() < cr ? (G.rand() < cr * 0.5 ? 2 : 1) : 0;      // others feint when feeling crafty
        }
        const spare = party.length - Math.max(3, need);
        probes = Math.max(0, Math.min(probes, lanes.length - 1, Math.floor(spare / 2)));

        let cut = 0;
        for (let pI = 0; pI < probes; pI++) {
          const lane = lanes[1 + pI];
          const pp = party.slice(cut, cut + 2); cut += 2;
          for (const u of pp) {
            u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.probe = true; u.raidLane = lane.key;
            u.raidObj = { type: 'tc', x: lane.mid.x, y: lane.mid.y };
          }
        }
        const mainForce = party.slice(cut);
        for (const u of mainForce) {
          u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.probe = false;
          u.raidLane = mainLane ? mainLane.key : 'main'; u.raidObj = null;   // shares ai.raidObj
        }
        ai.raidObj = mainObj;
        ai.raidLane = mainLane ? mainLane.key : null;
        ai.raidFoeBld = Bld.list('P').length;
        mem.wallHit = 0;
        // jitter the cooldown so raids don't arrive on a fixed metronome —
        // and the MODE paces it (aiRaidCdMult): a Horselord's every-eight-days
        // riders on Moderate ground a five-spear town down by day 120 in every
        // sim they appeared in
        ai.raidCd = Math.max(3, Math.round((push ? P.raidCd : Math.max(6, P.raidCd - 4)) * (m.aiRaidCdMult || 1) * (1 + (G.rand() - 0.5) * 0.6 * cr)));
        ai.raidN = party.length;
        ai.raidDay = S.day;
        ai.raidExt = 0;
        G.foeNote(push ? (probes ? '⚔ The rival splits its host — probes on the flanks, the main column marching in!'
                             : '⚔ The rival tribe masses and marches on your village!')
          : '⚔ A rival raiding party rides out!');
      }
    }
    /* ---- RECONNAISSANCE IN FORCE: a strong rival that has NEVER found the
       player (blind — no knownTC) must not sit forever on a full army waiting
       for the enemy to come to it. When it's genuinely strong and not itself
       under attack, it marches the bulk of its host out to LOOK — sweeping
       toward the deepest unexplored ground, where the enemy must be. A moving
       column reveals the map as it goes; the moment it sights the player's hall
       (or runs into their army/economy), aiRaidSeek engages it directly, and
       assess() flips the posture to PUSH so the full siege logic commits next
       day. A home guard stays back, and the raid retreat logic still pulls the
       column home if a hunt turns up nothing after several days. ---- */
    // THE EXPEDITION AGAINST THE WILDS comes first: a chief being bled by war
    // bands while the player is quiet takes the war to the camps instead of
    // feeding hands to them piecemeal (tests/raider-camps.mjs). A launched
    // purge occupies the raid roster, so the hunt below waits its turn.
    if (!hushed) this.maybePurge(read);
    // NOT gated on being unthreatened any more: a strong tribe that has never
    // found its enemy must go and look precisely BECAUSE someone is hitting it
    // — but never at PEACE (tests/calm-peace.mjs): a column with no war to
    // hunt for walked into the player's fields on Calm and started one
    if (!S.peace && !read.anchor && ai.raidCd <= 0 && !hushed && !raiders.length &&
        S.day >= Math.max(20, (m.aiRaidDay || 40) - 8)) {
      const host = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) &&
        !Units.isNaval(u) && u.kind !== 'siegetower' && !(u.task && u.task.type === 'raid'));
      if (host.length >= 6 && mine >= 5) {
        // a worn hunt lane stops guessing: march on the known cluster instead
        // of the farthest unseen corner (the stall it records there is what
        // arms the sapper/dock machinery)
        const dest = this.huntTarget();   // pure-blind sweep — a known cluster launches ordinary raids now
        if (dest) {
          const party = host.slice(0, Math.max(6, Math.ceil(host.length * 0.7)));   // leave a home guard
          for (const u of party) {
            u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.probe = false;
            u.raidLane = 'hunt'; u.raidObj = { type: 'tc', x: dest.x, y: dest.y };
          }
          ai.raidObj = { type: 'tc', x: dest.x, y: dest.y };
          ai.raidLane = 'hunt'; ai.raidN = party.length; ai.raidDay = S.day; ai.raidExt = 0;
          ai.raidFoeBld = Bld.list('P').length; mem.wallHit = 0;
          ai.raidCd = Math.max(6, Math.round(P.raidCd));
          G.foeNote('⚔ The rival tribe marches out in force, hunting for your village!');
        }
      }
    }

    /* ---- HARASSMENT: the constant small pressure a human opponent applies.
       Two fast riders slip out at SCOUTED, exposed workers (read.exposed —
       what its own eyes have actually seen), kill what they catch, and come
       home on a short leash: hurt (<40%), out of work, or out of days (6) →
       they break off. It never strips the guard (only fires with 4+ soldiers
       free, takes 2), never blocks the main raid machinery (u.harass parties
       are excluded from its bookkeeping), and rests aiHarass days between
       sorties — Calm never does it at all. The tax on the player is having
       to LOOK UP from their build order, over and over. ---- */
    for (const u of S.units) {
      if (u.owner !== 'A' || !u.harass) continue;
      const hurt = u.hp < (u.maxhp || CFG.UNITS[u.kind].hp) * 0.4;
      const raiding = u.task && u.task.type === 'raid';
      if (!raiding || hurt || S.day > (u.harassUntil || 0)) {
        u.harass = false;
        if (raiding) {
          u.task = { type: 'move', x: tc.x, y: tc.y + 2 };
          u.tUnit = 0; u.tBld = 0; u.probe = false; u.raidObj = null;
          u.anchor = { x: tc.x + 0.5, y: tc.y + 2.5 };
          Units.setPath(u, tc.x, tc.y + 2);
        }
      }
    }
    if (ai.harassCd == null) ai.harassCd = 0;
    if (ai.harassCd > 0) ai.harassCd--;
    // aiHarassLead: how many days BEFORE the raid floor the riders start (16
    // by default; Moderate's is 0 — the sorties bled a new town's gatherers
    // from 11 hands to 3 before its first raid had even arrived)
    if (!hushed && m.aiHarass && !S.peace && read.anchor && ai.harassCd <= 0 && !read.underThreat &&
        ai.posture !== 'DEFEND' && ai.posture !== 'REBUILD' &&
        S.day >= Math.max(16, (m.aiRaidDay || 40) - (m.aiHarassLead != null ? m.aiHarassLead : 16))) {
      // …at workers their feet can reach: a field over the water is the
      // raiding hulls' business (secondFront), never two riders on a beach
      const targets = (read.exposed || []).filter(e => this.walksTo(e.x, e.y));
      if (targets.length) {
        const free = S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) && !Units.isNaval(u) &&
          !Units.isSiege(u) && u.kind !== 'siegetower' && !u.harass && !(u.task && u.task.type === 'raid') &&
          !this.offHome(u) && !u.perch);
        if (free.length >= 4) {
          const fast = free.slice().sort((a, b2) => (CFG.UNITS[b2.kind].speed || 2) - (CFG.UNITS[a.kind].speed || 2)).slice(0, 2);
          const tgt = targets[(G.rand() * targets.length) | 0];
          for (const u of fast) {
            u.task = { type: 'raid' }; u.tUnit = 0; u.tBld = 0; u.defend = false;
            u.probe = true; u.harass = true; u.harassUntil = S.day + 6;
            u.raidLane = 'harass';
            u.raidObj = { type: 'econ', x: Math.round(tgt.x), y: Math.round(tgt.y) };
          }
          ai.harassCd = Math.max(3, Math.round(m.aiHarass * (0.8 + G.rand() * 0.6)));
          if (!ai.harassLogged) { ai.harassLogged = true; G.foeNote('⚔ Rival riders slip out to harry your workers — guard your fields!'); }
        }
      }
    }

    // Home guards hold their perimeter — the rival's Defend stance (Combat.acquire).
    // Only a committed raider marches free; everyone else defends the Town Center,
    // so the garrison can't be lured off across the map (as the player's can't).
    // …nor is a soldier on a DETAIL (an escort at its post, an engine at its
    // firing step — AI.detail): this stamp used to recall them the same day.
    // Fighting hulls are not stamped at all: the coastal watch above owns
    // their stance, and this line put every one of them back on Defend the
    // moment that block had stood them down.
    this.mendTheHurt(read);
    for (const u of S.units) {
      if (u.owner !== 'A' || !Units.isMilitary(u)) continue;
      if (Units.isNaval(u)) { if (this.onDetail(u)) u.defend = false; continue; }
      // …and Defend is the HOME ground's stance: a soldier standing on land
      // the town cannot walk to (a landing's survivor, a search party) would
      // only march to the nearest shore and stare across
      const away = this.offHome(u);
      u.defend = !u.scouting && !(u.task && u.task.type === 'raid') && !this.onDetail(u) && !away;
      /* A LANDING'S SURVIVORS TURN MARAUDER (tests/rival-geo.mjs, AI.maraud
         below). Marked here; ordered once a day by maraud(). Never a search
         party's lookouts — their eyes are worth more than their spears —
         and never at peace. */
      const lookout = ai.seaParty && ai.seaParty.ids && ai.seaParty.ids.indexOf(u.id) >= 0;
      u.marauder = !!(away && !S.peace && !u.scouting && !lookout && !u.perch &&
        !(u.task && u.task.type === 'raid') && !this.onDetail(u));
    }
    this.maraud();
  },

  /* THE MARAUDERS' ORDER OF THE DAY. The hulls are one-way: when a wave's
     objective fell, or its raid was called off, the men left ashore had no
     order and no road home, and stood where they were for the rest of the
     game — 839 soldier-days beside the player's wall in one measured run,
     2,227 in another once they were merely told "attack anything" (the
     nearest building is asked of the crow, and a man shut on a strip of
     beach by a wall cannot fly). So once a day each stranded band is given
     ONE mark its feet can reach: a flood from where it stands, the works
     of the player the tribe has SEEN (ai.knownB, checked against what
     still stands — the truth may refuse, never offer), soft things first,
     a wall or a gate when stone is all there is. Nothing in reach: they
     hold, and the next wave to land on that shore takes them under its
     objective. One bounded flood per band per day. */
  MARAUD_CAP: 900,
  maraud() {
    const ai = S.ai;
    if (S.peace || !ai) return 0;
    const idle = S.units.filter(u => u.owner === 'A' && u.marauder && !u.tUnit && !u.tBld &&
      !(u.task && (u.task.type === 'raid' || u.task.type === 'move')));
    if (!idle.length) return 0;
    const W = CFG.W, kb = ai.knownB || {}, done = new Set();
    const TIER = { farm: 0, house: 0, lumber: 0, quarry: 0, lodge: 0, mine: 0, trade: 0,
      barracks: 1, range: 1, stable: 1, siege: 1, sapper: 1, dock: 1, warcamp: 1, tc: 2, wonder: 0, tower: 3, wall: 4, gate: 4 };
    let sent = 0;
    for (const lead of idle) {
      if (done.has(lead.id)) continue;
      // the ground this band can walk (bounded: a band on the open mainland needs no map of it)
      const seen = new Set([(lead.y | 0) * W + (lead.x | 0)]), q = [lead.x | 0, lead.y | 0];
      for (let h = 0; h < q.length && seen.size < this.MARAUD_CAP; h += 2) {
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = q[h] + ox, ny = q[h + 1] + oy;
          if (!MapGen.onBoard(nx, ny) || seen.has(ny * W + nx) || !Path.passable(nx, ny, 'A')) continue;
          seen.add(ny * W + nx); q.push(nx, ny);
        }
      }
      const band = idle.filter(u => !done.has(u.id) && seen.has((u.y | 0) * W + (u.x | 0)));
      for (const u of band) done.add(u.id);
      let best = null, bs = 1e9;
      for (const b of S.buildings) {
        if (b.owner !== 'P' || !Bld.attackable(b) || !kb[MapGen.idx(b.x, b.y)]) continue;
        const sz = Bld.size(b);
        let touch = false;
        for (let k2 = -1; k2 <= sz && !touch; k2++)
          for (const [x, y] of [[b.x + k2, b.y - 1], [b.x + k2, b.y + sz], [b.x - 1, b.y + k2], [b.x + sz, b.y + k2]])
            if (MapGen.inB(x, y) && seen.has(y * W + x)) { touch = true; break; }
        if (!touch && !(b.construction > 0 && seen.has(b.y * W + b.x))) continue;
        const sc = (TIER[b.key] != null ? TIER[b.key] : 2) * 6 + Math.hypot(Bld.cx(b) - lead.x, Bld.cy(b) - lead.y);
        if (sc < bs) { bs = sc; best = b; }
      }
      if (!best) continue;
      for (const u of band) { Units.orderAttackBuilding(u, best); sent++; }
    }
    return sent;
  },
};
