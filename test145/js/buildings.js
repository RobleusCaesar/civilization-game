"use strict";
/* Building placement, construction, upgrades, training, daily production. */

const Bld = {
  _block: null,    // transient movement-blocking grid (walls/gates)

  /* ---- WHAT STANDS IN THE WAY (tests/buildings-block.mjs) ----
     A building is SOLID: nobody — player, rival, barbarian or wild animal —
     walks through a hall, a tower or a house; they go around, and a village
     becomes real ground to navigate. The ONLY exceptions are the worker
     PLOTS (farm, hunter's lodge, lumber camp, quarry): their crews stand ON
     the plot itself (the 'work' task in units.js walks the villager onto
     b.x/b.y and holds it there), so those must stay walkable or they could
     never be worked at all. That is why the rule keys off `needsWorker`
     rather than a hand-listed set — the two facts are the same fact. */
  solid(key) { const d = this.def(key); return !!d && !d.needsWorker; },

  rebuildBlock() {
    // bumped on every rebuild — derived answers that depend on where the walls
    // are (Bld.gateOutside) cache against it instead of recomputing per frame
    this._blockGen = (this._blockGen || 0) + 1;
    this._block = new Uint8Array(CFG.W * CFG.H);
    for (const b of S.buildings) {
      // a building still being RAISED isn't solid yet — builders (and anyone
      // else) walk through the gap until the day it finishes. This is what
      // lets a wall line across a choke be built at all: the far sections
      // stay reachable through the unbuilt near ones (tests/work-order.mjs).
      // Planning code that cares about INTENT (seal checks) treats sites as
      // solid separately — AI.townOut, Terraform.digWouldSeal.
      if (b.construction > 0) continue;
      if (b.key === 'wall') this._block[MapGen.idx(b.x, b.y)] = 1;
      // A GATE WITH ITS BRIDGE UP IS A WALL (tests/drawbridge.mjs) — code 1,
      // which blocks EVERYONE, its owner included. That is the whole point of
      // the lever: you shut your own door and take the consequences.
      else if (b.key === 'gate') this._block[MapGen.idx(b.x, b.y)] =
        b.raised ? 1 : (b.owner === 'P' ? 2 : 3);
      else if (this.solid(b.key)) {
        // every tile of the footprint, so the 2×2 Town Center is solid whole
        const sz = this.size(b);
        for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++)
          if (MapGen.inB(b.x + dx, b.y + dy)) this._block[MapGen.idx(b.x + dx, b.y + dy)] = 4;
      }
    }
    // a SOLID RELIC's walled tiles (the Lost City off its streets, the
    // aqueduct's arcade): nobody walks through them (js/relics.js)
    if (window.Relics && Relics.solidTiles && S.map) for (const i of Relics.solidTiles()) if (!this._block[i]) this._block[i] = 4;
  },
  blockAt(x, y) {
    if (!this._block) this.rebuildBlock();
    return this._block[MapGen.idx(x, y)];
  },
  // a WALL or GATE stands here — what the fortification auto-tiling asks, so
  // an ordinary solid building never makes a wall grow a stub toward it
  fortAt(x, y) { const c = this.blockAt(x, y); return c === 1 || c === 2 || c === 3; },

  /* ---- EVERY GATE WORKS (tests/drawbridge.mjs) ----
     The drawbridge began as the third tier's lever, and the playtest verdict
     was that working it is the good part — an immediate hand on the board.
     So every FINISHED gate now opens and closes, each tier with its own
     mechanism: L1 swings its two door leaves outward, L2 raises and drops a
     wood-and-iron portcullis, L3 keeps the drawbridge on chains. `b.raised`
     means the same thing at every tier — THE GATE IS SEALED (block code 1,
     which shuts out the owner too; that is what makes the lever a decision)
     — the mechanism is only what the seal LOOKS like.

     A gate still raising or upgrading has no working door yet. What stays
     the third tier's alone is the DECK: the winch, the chains and the
     gallery to hang them from are exactly what that tier buys, and only a
     drawbridge spans the ditch beyond the gate (canDrawbridge, below). */
  canGateToggle(b) {
    return !!b && b.key === 'gate' &&
      !(b.construction > 0) && !(b.upgrading > 0);
  },
  canDrawbridge(b) {
    return this.canGateToggle(b) && b.level >= 3;
  },
  // does this gate shut with DOORS? Every level-1 gate, and a level-2 gate
  // standing in a north-south line — a gap gate (R.gapGate), whose
  // portcullis would be a line seen edge-on whether up or down, so it hangs
  // two iron-strapped doors instead. The lever and the log say so.
  gateLeaves(b) {
    if (!b || b.key !== 'gate') return false;
    return (b.level || 1) <= 1 || (b.level === 2 && !!(window.R && R.gapGate && R.gapGate(b)));
  },
  bridgeRaised(b) { return !!(b && b.key === 'gate' && b.raised); },

  /* ---- THE DECK IS A CROSSING (tests/drawbridge.mjs) ----
     A drawbridge exists to span the ditch in front of the gate. Lowered, it
     makes the ONE TILE it reaches across walkable — that is the whole point,
     and it is why the deck is a full tile long (Sprites' DB_LEN). Raised, the
     crossing goes with it: the gate's own tile turns to block code 1 and the
     moat beyond it is water again, so nobody passes, friend or foe.

     Deliberately owner-AGNOSTIC. Anyone standing on a lowered deck may walk
     across it; what they cannot do is walk through the gate itself unless it
     is theirs (code 2/3). So lowering the bridge lets your army pour out —
     and lets a raid reach your gate to hammer on it. That is the decision.

     Built lazily against _blockGen rather than inside rebuildBlock, because
     working out which way a gate faces needs the block grid to already exist
     (gateOutside → gateVerticalAt → fortAt) and building it from inside the
     rebuild would recurse. */
  _deck: null,
  _deckGen: -1,
  // the single tile a lowered deck reaches across: one step OUTWARD
  drawbridgeSpan(b) {
    if (!this.canDrawbridge(b)) return null;
    const vert = window.R && R.gateVerticalAt ? R.gateVerticalAt(b.x, b.y) : false;
    const d = this.gateOutside(b);
    const x = b.x + (vert ? d : 0), y = b.y + (vert ? 0 : d);
    return MapGen.onBoard(x, y) ? { x, y } : null;
  },
  rebuildDeck() {
    if (!this._block) this.rebuildBlock();
    this._deck = new Uint8Array(CFG.W * CFG.H);
    for (const b of S.buildings) {
      if (b.key !== 'gate' || b.raised || !this.canDrawbridge(b)) continue;
      const t = this.drawbridgeSpan(b);
      if (t) this._deck[MapGen.idx(t.x, t.y)] = 1;
    }
    this._deckGen = this._blockGen;
  },
  deckAt(x, y) {
    // force the block grid FIRST: _blockGen is bumped inside rebuildBlock, so
    // comparing generations while _block is still null reads a stale deck.
    if (!this._block) this.rebuildBlock();
    if (!this._deck || this._deckGen !== this._blockGen) this.rebuildDeck();
    return this._deck[MapGen.idx(x, y)];
  },

  /* ---- WHICH SIDE OF A GATE IS THE OUTSIDE? (tests/drawbridge.mjs) ----
     A gate opens OUTWARD — a drawbridge dropping into the courtyard, or door
     leaves swinging into it, read as the castle opening backwards. The
     answer used to be a ground flood (barriers, hall side, enclosure), and
     it still guessed wrong on part-built rings the player could see plainly.
     The simple rule replaced it (user direction): OUTWARD IS AWAY FROM THE
     TOWN'S OWN ANCHOR — the HALL, or the nearest own finished WAR CAMP when
     that camp is nearer to the gate than the hall is. A forward gate belongs
     to the war camp that planted it, and its outside faces the enemy, not
     home. Pure geometry along the passage axis; a gate dead level with its
     anchor keeps the old default.

     Returns +1 (south for a gate in an east-west wall, east for one in a
     north-south wall) or -1 (north / west). Owner-agnostic. Cached against
     _blockGen, so a war camp raised later re-aims the gates it should. */
  _outDir: {},
  gateOutside(b) {
    if (!b || b.key !== 'gate') return 1;
    // build the block grid FIRST: gateVerticalAt reads it, and a rebuild
    // bumps the generation — read it after and we would stamp the cache
    // with a number already out of date, recomputing on every call
    if (!this._block) this.rebuildBlock();
    const gen = this._blockGen || 0;
    const c = this._outDir[b.id];
    if (c && c.gen === gen) return c.dir;
    const dir = this._computeOutside(b);
    this._outDir[b.id] = { gen, dir };
    return dir;
  },
  _computeOutside(b) {
    const vert = window.R && R.gateVerticalAt ? R.gateVerticalAt(b.x, b.y) : false;
    const tc = this.tcOf(b.owner);
    let anchor = tc;
    let ad = tc ? Math.hypot(b.x + 0.5 - this.cx(tc), b.y + 0.5 - this.cy(tc)) : 1e9;
    for (const o of S.buildings) {
      if (o.owner !== b.owner || o.key !== 'warcamp' || o.construction > 0) continue;
      const d = Math.hypot(b.x + 0.5 - this.cx(o), b.y + 0.5 - this.cy(o));
      if (d < ad) { ad = d; anchor = o; }
    }
    if (!anchor) return 1;                     // no hall, no camp: the old default
    const delta = vert ? (b.x + 0.5 - this.cx(anchor)) : (b.y + 0.5 - this.cy(anchor));
    return delta >= 0 ? 1 : -1;                // away from the anchor
  },
  toggleDrawbridge(b) {
    if (!this.canGateToggle(b)) return false;
    b.raised = !b.raised;
    this._block = null;
    // shutting the gate on somebody standing in the passage would wedge them
    // in solid ground — they step clear, exactly as a finished building's
    // footprint clears itself
    if (b.raised) this.stepOffFootprint(b);
    if (b.owner === 'P')
      G.log(b.level >= 3
        ? (b.raised ? '⛓ The drawbridge is hauled up — the gate is shut fast'
                    : '⛓ The drawbridge is lowered — the gate stands open')
        : !this.gateLeaves(b)
          ? (b.raised ? '⛓ The portcullis drops — the gate is shut fast'
                      : '⛓ The portcullis is winched up — the gate stands open')
          : (b.raised ? '🚪 The gates are barred shut'
                      : '🚪 The gates swing open'));
    return true;
  },

  /* Anyone standing on a footprint that just turned SOLID steps off it, ties
     broken toward home so a builder finishing a wall under its own feet ends
     on the town side rather than sealed out (tests/work-order.mjs). Shared by
     Bld.finish and the drawbridge, which seals its own tile the same way. */
  stepOffFootprint(b) {
    for (const w of S.units) {
      if (Units.isNaval(w) || !this.covers(b, w.x | 0, w.y | 0)) continue;
      if (Path.passable(w.x | 0, w.y | 0, w.owner)) continue;   // an own gate stays open to its owner
      const tcH = this.tcOf(w.owner);
      let spot = null, sd = 1e9;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = (w.x | 0) + dx, y = (w.y | 0) + dy;
        if ((!dx && !dy) || !Path.passable(x, y, w.owner)) continue;
        const d = Math.hypot(dx, dy) +
          (tcH ? Math.hypot(x + 0.5 - this.cx(tcH), y + 0.5 - this.cy(tcH)) * 0.1 : 0);
        if (d < sd) { sd = d; spot = { x, y }; }
      }
      if (spot) {
        w.x = spot.x + 0.5; w.y = spot.y + 0.5; w.path = null; w.pathI = 0;
        // a march in progress re-plans from the new footing (a nulled path
        // reads as "arrived" to the move task, which would eat the order)
        if (w.task && w.task.type === 'move' && w.task.x != null) Units.setPath(w, w.task.x, w.task.y);
      }
    }
  },

  /* ---- THE SEAM IS CLAIMED, NOT BUILT (tests/gold-mine.mjs) ----
     A gold seam has no button in the build menu. A villager walks out to it
     and the works go up around them for nothing — the price of a seam is the
     journey and holding the ground, not timber.

     And the LEVEL BELONGS TO THE SEAM. Whoever works it inherits whatever it
     has been raised to, so a mine you sank two thousand stone into is a prize
     the rival can take by clearing your miners off it — which is the whole
     point. Ownership therefore flips only when the current holder has NOBODY
     left on it: you cannot walk up and take a manned mine, you have to take
     the ground first.

     Owner-agnostic: the rival claims and loses seams by exactly this call. */
  seamAt(x, y) {
    return MapGen.inB(x, y) && S.map.terrain[MapGen.idx(x, y)] === T.GOLDORE;
  },
  // who is actually working this mine right now, whatever tribe they are
  mineHands(b, owner) {
    return S.units.filter(u => u.task && u.task.type === 'work' && u.task.id === b.id &&
      (owner === undefined || u.owner === owner)).length;
  },
  /* IS ANYBODY ACTUALLY ON THIS PLOT — asked of whichever tribe owns it.
     The player's crews are real units holding a `work` task. The RIVAL'S
     stations are manned by the abstract deal in dailyProduction, which says
     nothing about where anyone STANDS — reading it kept a rival mine "held"
     long after its miners were chased off. So the rival holds a mine only
     while one of its villagers is standing at it: drive them off and the
     seam is anyone's, the way the player's own mine is. */
  crewOn(b) {
    if (!b) return 0;
    if (b.owner !== 'A') return this.workersActive(b);
    const cx = b.x + 0.5, cy = b.y + 0.5;
    return S.units.filter(u => u.owner === 'A' && Units.isVillager(u) &&
      Math.hypot(u.x - cx, u.y - cy) <= 1.5).length;
  },
  // can `owner` put a hand on the works standing here? (null = nothing to take)
  canClaimSeam(owner, x, y) {
    const b = this.at(x, y);
    if (!b || b.key !== 'mine') return { ok: true, why: '' };      // unclaimed seam
    if (b.owner === owner) return { ok: true, why: '' };
    return this.crewOn(b) > 0
      ? { ok: false, why: 'Their miners hold it — clear them off first' }
      : { ok: true, why: '' };
  },
  /* Put `owner` on the seam at x,y and hand back the works. Returns null if
     the tile is not a seam, or if somebody else's hands are still on it. */
  claimSeam(owner, x, y) {
    if (!this.seamAt(x, y)) return null;
    let b = this.at(x, y);
    if (b && b.key !== 'mine') return null;                        // something else stands here
    if (!b) {
      b = this.place(owner, 'mine', x, y, { free: true, instant: true, noAutoAssign: true });
      if (b && owner === 'P') G.log('⛏ Gold seam claimed — the works go up');
      return b;
    }
    if (b.owner === owner) return b;
    if (this.crewOn(b) > 0) return null;                           // still held (crewOn, not the work task — see canClaimSeam)
    // TAKEN OVER, at whatever level it stands: nothing about the works
    // changes but whose banner is over them
    const was = b.owner;
    b.owner = owner;
    b.rally = null;
    this._block = null;
    if (owner === 'P') G.log(`⛏ The Lv ${b.level} gold mine is yours — the seam changes hands`, true);
    else if (was === 'P') G.log('⚠️ The rival has taken your gold mine!', true);
    return b;
  },
  /* THE WORKS ARE NOT A TARGET. A seam changes hands by clearing the miners
     off it, never by razing it — if a raid could level the shaft, the level
     the loser paid for would be destroyed rather than won, and "the level is
     agnostic to the team" would be a lie. Every target-picking path asks
     this, and Bld.damage refuses as a backstop. */
  attackable(b) { return !!b && b.key !== 'mine'; },
  /* IS THIS A TARGET FOR `owner`? Not "does it belong to the rival" — a
     BARBARIAN CAMP is owned by 'R' and is every bit as attackable, which is
     the whole point of making it a building you can pull down
     (tests/raider-camps.mjs). Keying the tap on `owner === 'A'` left a war
     party standing beside a camp being told ABOUT it, with no way to burn it:
     the order simply never issued. Every target tap goes through here now, so
     the two can never drift apart again. */
  foeBld(b, owner) { return !!b && b.owner !== owner && this.attackable(b); },

  def(key) { return CFG.BUILDINGS[key]; },
  // what a new building of this type costs/produces right now — walls and
  // gates are built at the village-wide wall level
  buildSpec(key, owner) {
    const d = CFG.BUILDINGS[key];
    // walls & gates are built at their tribe's village-wide wall tier — the player's
    // S.wallLevel, or the rival's own S.ai.wallLevel (so the AI can reinforce too)
    const lvN = (key === 'wall' || key === 'gate')
      ? ((owner === 'A' ? (S && S.ai && S.ai.wallLevel) : (S && S.wallLevel)) || 1) : 1;
    return { level: lvN, lv: d.levels[lvN - 1] };
  },
  lv(b) { return CFG.BUILDINGS[b.key].levels[b.level - 1]; },
  // the share of the Wonder's days a mode asks (the first game's is shorter; both tribes)
  /* THE WORK IS SHARED (operator, build 283: "shared-work wording"). A site's
     days are one builder's days, and every builder on it works them down
     (Units.update's build branch), so ten raise the 45-day Wonder in under
     five. The words that say so all ask here: the hands on a site, and the
     days its work takes `n` of them (the hands on it now, one at the least). */
  buildersOn(b) {
    let n = 0;
    for (const u of S.units) if (u.owner === b.owner && u.task && u.task.type === 'build' && u.task.id === b.id) n++;
    return n;
  },
  // the days a site has left to run: the Wonder's by its hands, any other's as one builder's work
  siteLeft(b) { return b.key === 'wonder' ? this.sharedDays(b) : b.construction / Units.buildRate(b); },
  sharedDays(b, n) { return b.construction / Units.buildRate(b) / Math.max(1, n == null ? this.buildersOn(b) : n); },
  wonderTimeMult() { const m = (CFG.MODES[S && S.mode] || {}).wonderTime; return m > 0 ? m : 1; },
  get(id) { return S.buildings.find(b => b.id === id); },
  /* ---- footprints: b.x/b.y is the top-left tile; most buildings are 1×1,
     the Town Center claims size×size. All hit-testing, placement and
     distance math flows through these helpers. ---- */
  /* FOOTPRINT — of a STANDING BUILDING, or of a key about to be placed.

     Pass a building and you get the footprint it was RAISED with (`b.sz`);
     pass a key and you get what a new one would claim today. The two are
     normally the same and deliberately may not be: when the primary works grew
     from 1×1 to 2×2, every barracks, range, stable, workshop, sappers' camp,
     trading post, war camp and dock already standing in somebody's save was
     placed on the old footprint, with neighbours packed tight against it. Had
     they all silently claimed a second row and column on load, they would have
     swallowed each other — a loaded town with buildings inside buildings, and
     no way to tell which was meant to be there.

     So an old building is GRANDFATHERED at the size it was built (loadJSON
     stamps LEGACY_SIZE where `sz` is absent) and anything raised from now on
     takes the current one. Non-destructive by construction: nothing moves,
     nothing is deleted, and the town the player left is the town they get
     back. The cost is cosmetic — an old save's barracks stays a small one
     beside a new large one — and it heals as they rebuild.

     Every INSTANCE call site passes the building, never `b.key`; that is the
     whole discipline this rests on (tests/footprint.mjs pins it). */
  size(k) {
    if (k && typeof k === 'object') {
      if (k.sz) return k.sz;
      const d = this.def(k.key); return (d && d.size) || 1;
    }
    const d = this.def(k); return (d && d.size) || 1;
  },
  /* what each key claimed BEFORE the primary works grew — the footprint a
     pre-migration save was written with. Only keys that differ need an entry;
     everything absent was, and still is, 1×1. */
  LEGACY_SIZE: { tc: 2, wonder: 3 },
  legacySize(key) { return this.LEGACY_SIZE[key] || 1; },
  cx(b) { return b.x + this.size(b) / 2; },       // footprint center (world units)
  cy(b) { return b.y + this.size(b) / 2; },
  /* WORK-SITE STAGE (tests/build-stages.mjs): 0, 1 or 2 at exact 1/3
     intervals of the build (or upgrade) time — ground broken, the raising,
     the target standing in scaffold — until the finished building appears. */
  stageOf(b) {
    const up = b.upgrading > 0;
    const total = up ? (b.upgTotal || this.def(b.key).levels[b.level].time || 1)
      : (this.def(b.key).levels[b.level - 1].time || 1);
    const left = up ? b.upgrading : b.construction;
    const prog = Math.max(0, Math.min(0.9999, 1 - left / (total || 1)));
    return Math.min(2, Math.floor(prog * 3));
  },
  reach(b) { return (this.size(b) - 1) * 0.5; },  // extra radius past the 1×1 norm
  covers(b, x, y) {
    const s = this.size(b);
    return x >= b.x && x < b.x + s && y >= b.y && y < b.y + s;
  },
  /* WHICH BUILDING STANDS ON THIS TILE — answered from a per-tile index, never
     by scanning S.buildings. The rival's floods (_reachA, corkedGround,
     maybeWalls, bestBuild) and the fort auto-tiling ask this per TILE, and the
     old linear find paid ~85 footprint tests per question: on a real day-191
     save that was ~80% of a 45-125ms day tick at desktop speed and 180-480ms
     at phone speed (audit PRF-02). The answer is unchanged — the index holds
     the FIRST building in S.buildings order covering each tile, every building
     included (sites, walls and gates too, which rebuildBlock leaves passable).
     It is rebuilt whenever the block grid rebuilds, and also when the list
     itself is swapped or changes length (tests push and filter S.buildings
     directly), so it can never vouch for a stale layout. The block grid is
     forced current BEFORE its generation is read — the cache rule CLAUDE.md
     records for every _blockGen reader. */
  at(x, y) {
    const W = CFG.W, H = CFG.H;
    if (x < 0 || y < 0 || x >= W || y >= H || x !== (x | 0) || y !== (y | 0))
      return S.buildings.find(b => this.covers(b, x, y));
    if (!this._block) this.rebuildBlock();
    const list = S.buildings;
    if (!this._atIdx || this._atGen !== this._blockGen || this._atList !== list ||
        this._atLen !== list.length || this._atW !== W || this._atIdx.length !== W * H) {
      const idx = (this._atIdx && this._atIdx.length === W * H) ? this._atIdx : new Int32Array(W * H);
      idx.fill(0);
      for (let k = 0; k < list.length; k++) {
        const b = list[k], s = this.size(b);
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
          const tx = b.x + dx, ty = b.y + dy;
          if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
          const i = ty * W + tx;
          if (!idx[i]) idx[i] = k + 1;          // first in list order wins, like find()
        }
      }
      this._atIdx = idx; this._atGen = this._blockGen; this._atList = list;
      this._atLen = list.length; this._atW = W; this._atSnap = list.slice();
    }
    const k = this._atIdx[y * W + x];
    if (!k) return undefined;
    const b = this._atSnap[k - 1];
    // belt and braces: a building moved in place without a grid rebuild would
    // be caught here and answered the slow, always-right way
    return (list[k - 1] === b && this.covers(b, x, y)) ? b : S.buildings.find(o => this.covers(o, x, y));
  },

  list(owner) { return S.buildings.filter(b => b.owner === owner); },
  tcOf(owner) { return S.buildings.find(b => b.owner === owner && b.key === 'tc'); },
  done(b) { return !b.construction; },

  /* BRIDGES (Sapper tier 2) — a crossing over a water/moat tile. A standing
     bridge makes the tile passable to land (Path checks S.map.bridge); it has HP
     and is attackable, so destroying it re-severs the crossing. Kept in S.bridges
     with a fast 0/1 mirror in S.map.bridge for the pathfinding hot loop. */
  bridgeAt(x, y) { if (!S.bridges) return null; for (const br of S.bridges) if (br.x === x && br.y === y) return br; return null; },
  buildBridge(owner, x, y) {
    if (!window.Terraform || this.bridgeAt(x, y)) return false;
    const dir = Terraform.bridgeCrossing(x, y, owner);   // must span water land-to-land
    if (!dir) return false;
    const hp = CFG.BRIDGE.levels[0].hp;
    const br = { x, y, owner, level: 1, dir, hp, maxhp: hp };
    (S.bridges || (S.bridges = [])).push(br);
    if (S.map.bridge) S.map.bridge[MapGen.idx(x, y)] = 1;
    this._block = null;                   // the crossing moved: every cache keyed on the grid's generation is stale
    if (window.R && R.updateTile) R.updateTile(x, y);
    return true;
  },

  /* ---- THREE BRIDGES, THREE CLEARANCES (tests/bridges.mjs) ----
     Who may cross a bridge tile is now a property of the BRIDGE, not just of
     "a bridge stands here" (S.map.bridge, the 0/1 mirror every save carries):
       land  — a deck to walk: every level, but a level-3 drawbridge RAISED
               carries nobody (the gate's rule — friend and foe alike)
       hulls — clearance to sail under: L2's arch and L3's high deck, never
               L1's timber laid on piles at the waterline
     A level-3 bridge standing where a level-3 GATE's drawbridge lands (the
     tile in front of the gate, the deck running the same way) is JOINED to
     that gate: one lever. The gate's drawbridge IS the span's deck — lower
     the gate and the crossing opens, raise it and the crossing goes with it —
     so nobody ever has to raise two bridges at one door (bridgeGate).
     Built lazily against _blockGen like the drawbridge deck (bridge changes
     drop the grid so every cache keyed on its generation goes stale), never
     inside rebuildBlock: finding a gate's span reads the grid. A mirror entry
     with no bridge behind it (a test laying S.map.bridge by hand) reads as a
     level-1 span. */
  _brBits: null,
  _brGen: -1,
  bridgeSails(br) { return !!(br && (CFG.BRIDGE.levels[(br.level || 1) - 1] || {}).sail); },
  bridgeLifts(br) { return !!(br && (CFG.BRIDGE.levels[(br.level || 1) - 1] || {}).lift); },
  // the level-3 gate whose drawbridge lands on this level-3 span, if any
  bridgeGate(br) {
    if (!br || !this.bridgeLifts(br)) return null;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const g = this.at(br.x + ox, br.y + oy);
      if (!g || g.key !== 'gate' || g.owner !== br.owner || !this.canDrawbridge(g)) continue;
      const t = this.drawbridgeSpan(g);
      if (!t || t.x !== br.x || t.y !== br.y) continue;
      // the gate's deck runs across its wall: E-W through a north-south wall
      const vert = window.R && R.gateVerticalAt ? R.gateVerticalAt(g.x, g.y) : false;
      if ((vert ? 'h' : 'v') === (br.dir || 'h')) return g;
    }
    return null;
  },
  // is this span's deck up? (a joined span answers to its gate's lever)
  bridgeUp(br) {
    if (!this.bridgeLifts(br)) return false;
    const g = this.bridgeGate(br);
    return g ? !!g.raised : !!br.raised;
  },
  rebuildBridgeBits() {
    if (!this._block) this.rebuildBlock();
    this._brBits = new Uint8Array(CFG.W * CFG.H);
    for (const br of S.bridges || []) {
      if (!br) continue;
      this._brBits[MapGen.idx(br.x, br.y)] = 4 | (this.bridgeUp(br) ? 0 : 1) | (this.bridgeSails(br) ? 2 : 0);
    }
    this._brGen = this._blockGen;
  },
  _brAt(i) {
    if (!this._block) this.rebuildBlock();
    if (!this._brBits || this._brGen !== this._blockGen) this.rebuildBridgeBits();
    return this._brBits[i];
  },
  // a bridge on tile index i carries land units across it
  bridgeLand(i) { const b = this._brAt(i); return b ? !!(b & 1) : true; },
  // a hull may sail under the bridge on tile index i
  bridgeSail(i) { const b = this._brAt(i); return b ? !!(b & 2) : false; },
  canBridgeToggle(br) {
    return !!br && this.bridgeLifts(br) && !(br.upgrading > 0) && !this.bridgeGate(br);
  },
  toggleBridge(br) {
    if (!this.canBridgeToggle(br)) return false;
    br.raised = !br.raised;
    this._block = null;
    // nobody is left standing on a deck that just went up: the ground-truth
    // rescue in Units.update would slide them off next frame, but the lever
    // should answer in the frame it is pulled
    if (br.raised) for (const u of S.units) {
      if (Units.isNaval(u) || (u.x | 0) !== br.x || (u.y | 0) !== br.y) continue;
      const spot = MapGen.findNear(br.x, br.y, 3, (x, y) => Path.passable(x, y, u.owner) && !this.blockAt(x, y));
      if (spot) { u.x = spot.x + 0.5; u.y = spot.y + 0.5; u.path = null; u.pathI = 0; }
    }
    if (br.owner === 'P')
      G.log(br.raised ? '⛓ The bridge is hauled up — nobody crosses, ships sail through'
                      : '⛓ The bridge is lowered — the crossing is open');
    return true;
  },
  /* REINFORCING A SPAN IS A BUILD, NOT A PURCHASE (tests/bridge-resource-shore.mjs).
     It used to be instant: pay, and the timber crossing was a stone arch the
     same frame. It now works exactly like every other upgrade in the game —
     the stone is paid up front, the works stand on the bridge for
     CFG.BRIDGE.levels[lv].time DAYS, and a SAPPER has to be at them the whole
     time, the same hands that raised the level-1 crossing. The clock lives on
     the BRIDGE (br.upgrading / upTotal / upTo), not on the sapper's task, so
     progress survives the sapper being killed mid-span and a second sapper
     genuinely halves the work — the same convention buildings use. */
  canUpgradeBridge(br) {
    return !!br && br.owner === 'P' && !(br.upgrading > 0) && (br.level || 1) < 3 &&
      this.canAfford(CFG.BRIDGE.levels[br.level || 1].cost, S.res);
  },
  orderBridgeUpgrade(br) {
    if (!this.canUpgradeBridge(br)) return false;
    const next = CFG.BRIDGE.levels[br.level];
    this.pay(next.cost, S.res);            // player-only (UI); the AI doesn't upgrade spans
    br.upTo = br.level + 1;
    br.upgrading = br.upTotal = next.time || 2;
    G.noteAct();
    // …and the nearest free sapper walks out to it, the way a laid building
    // site pulls the nearest idle villager (Bld.place)
    const s = Units.nearestIdleSapper(br.x, br.y, 'P');
    if (s && Units.assignTerraform(s, br.x, br.y, 'bridgeup'))
      G.log('Bridge works laid out — a sapper heads over');
    else
      G.log('Bridge works need a sapper — tap one, then the bridge', true, undefined, true);
    if (window.R && R.updateTile) R.updateTile(br.x, br.y);
    return true;
  },
  /* A SPAN'S WORKS CAN BE CALLED OFF like any building's (operator,
     2026-11-04: "roll that out to all buildings for all upgrades"): the
     stone comes back in full, the span stays at the level it stood at, and
     the sapper on it drops the job by itself — its revalidation asks
     _bridgeWorks, which needs the clock running. */
  bridgeUpRefund(br) {
    if (!br || !(br.upgrading > 0)) return {};
    const lv = CFG.BRIDGE.levels[(br.upTo || (br.level || 1) + 1) - 1];
    const out = {}, cost = (lv && lv.cost) || {};
    for (const k in cost) if (cost[k]) out[k] = cost[k];
    return out;
  },
  cancelBridgeUpgrade(br) {
    if (!br || br.owner !== 'P' || !(br.upgrading > 0)) return false;
    const back = this.bridgeUpRefund(br);
    for (const k in back) S.res[k] = (S.res[k] || 0) + back[k];
    br.upgrading = 0; br.upTotal = 0; br.upTo = 0;
    G.log(`Bridge works called off — ${this.costStr(back)} back, still Lv ${br.level || 1}`);
    if (window.R && R.updateTile) R.updateTile(br.x, br.y);
    return true;
  },
  finishBridgeUpgrade(br) {
    br.level = br.upTo || (br.level + 1);
    br.upgrading = 0; br.upTotal = 0; br.upTo = 0;
    br.maxhp = CFG.BRIDGE.levels[br.level - 1].hp;
    br.hp = br.maxhp;   // the finished span is re-plated and whole
    br.raised = false;  // a new drawbridge comes down: the crossing it was stays a crossing
    this._block = null;
    if (br.owner === 'P') G.log('Bridge reinforced — Lv ' + br.level);
    if (window.R && R.updateTile) R.updateTile(br.x, br.y);
    return true;
  },
  damageBridge(br, dmg) { br.hp -= dmg; if (br.hp <= 0) this.removeBridge(br); },
  removeBridge(br) {
    const i = S.bridges ? S.bridges.indexOf(br) : -1; if (i >= 0) S.bridges.splice(i, 1);
    if (S.map.bridge) S.map.bridge[MapGen.idx(br.x, br.y)] = 0;
    this._block = null;
    if (window.R && R.updateTile) R.updateTile(br.x, br.y);
    if (br.owner === 'P') G.log('A bridge is destroyed — the crossing is severed!', true);
  },
  // the healing grounds for a unit — the only place it can be healed. Land units
  // heal at the Town Center (a radius that grows 15% per level). Ships heal at ANY
  // owned Dock — but they must be RIGHT ON it: touching the dock or at most a tile
  // off its edge, not merely somewhere inside a wide radius. More places to mend,
  // but the ship has to come in close. Null if there's no home building to heal at.
  // the hall's own ground: the healing ring drawn round it, which grows with
  // each storey — and the ring the Town Center's emergency calls measure a
  // threat against (UI.townThreat)
  tcRadius(tc) { return CFG.HEAL_RADIUS * Math.pow(1 + CFG.HEAL_RADIUS_STEP, ((tc && tc.level) || 1) - 1); },
  healZoneFor(u) {
    if (Units.isNaval(u)) {
      let best = null, bd = Infinity;                          // nearest owned, finished dock
      for (const b of S.buildings) {
        if (b.owner !== u.owner || b.key !== 'dock' || !this.done(b)) continue;
        const d = Math.hypot(u.x - this.cx(b), u.y - this.cy(b));
        if (d < bd) { bd = d; best = b; }
      }
      // radius measured from the dock's EDGE (reach) so the touch band is the same
      // however big the footprint — no level scaling: closeness is the whole point.
      return best ? { x: this.cx(best), y: this.cy(best), r: this.reach(best) + CFG.HEAL_DOCK_TOUCH } : null;
    }
    // land units mend at the Town Center — or beside a forward War Camp (a field
    // hospital), whichever healing ground is nearer, so troops on campaign can patch
    // up at the front instead of marching all the way home.
    const cands = [];
    const tc = this.tcOf(u.owner);
    if (tc) cands.push({ x: this.cx(tc), y: this.cy(tc), r: this.tcRadius(tc) });
    for (const b of S.buildings)
      if (b.owner === u.owner && b.key === 'warcamp' && this.done(b))
        cands.push({ x: this.cx(b), y: this.cy(b), r: this.reach(b) + CFG.WARCAMP_HEAL });
    if (!cands.length) return null;
    let best = cands[0], bd = Math.hypot(u.x - best.x, u.y - best.y);
    for (const z of cands) { const d = Math.hypot(u.x - z.x, u.y - z.y); if (d < bd) { bd = d; best = z; } }
    return best;
  },
  inHealZone(u) {
    const z = this.healZoneFor(u);
    return !!z && Math.hypot(u.x - z.x, u.y - z.y) <= z.r;
  },

  canAfford(cost, res) {
    res = res || S.res;
    for (const k in cost) if ((res[k] || 0) < cost[k]) return false;
    return true;
  },
  pay(cost, res) {
    res = res || S.res;
    for (const k in cost) res[k] -= cost[k];
  },
  /* every price in the game reads ICON FIRST, then the number (🪵 120 🪨 40) —
     the icon labels the number that follows it, so a multi-resource cost can't
     be misread as "120 wood-and-stone". The resource bar reads the same way.
     Use this for ANY price shown to the player; never hand-format one. */
  RES_ICON: { food: '🍖', wood: '🪵', stone: '🪨', gold: '✨' },
  resIcon(k) { return this.RES_ICON[k] || k; },
  /* what a price is still short of, in words: "123 wood and 5 stone" (the refusal a grey
     Upgrade answers a tap with — operator, build 191: "click on greyed out things and then
     see a notification about what they're missing") */
  shortfall(cost, res) {
    res = res || S.res; const out = [];
    for (const k of ['food', 'wood', 'stone', 'gold']) { const n = Math.ceil((cost[k] || 0) - (res[k] || 0)); if (n > 0) out.push(n + ' ' + k); }
    return out.length > 1 ? out.slice(0, -1).join(', ') + ' and ' + out[out.length - 1] : (out[0] || '');
  },
  costStr(cost) {
    // A NBSP binds each icon to ITS number so a pair can never wrap apart
    // (the old format could drop an icon onto the next line, away from its
    // figure). Pairs are separated by a normal space, which keeps the string
    // exactly as wide as before — the narrow build-menu buttons wrap the
    // longest prices onto a third line if the gap is any wider.
    const parts = [];
    for (const k in cost) parts.push(this.resIcon(k) + ' ' + cost[k]);
    return parts.join(' ') || 'free';
  },

  tileFree(x, y) {
    if (!MapGen.inB(x, y)) return false;
    // the outermost ring is the map's HARD BORDER, rendered as black off-map void
    // (see R.draw). It reads to the player as exterior, so nothing may be built on
    // it — they raise their walls and gates on row 1, the first passable ground,
    // flush against the black. (This is why a gate never lands on an impassable
    // rim tile where no soldier could reach it.)
    if (!MapGen.onBoard(x, y)) return false;
    const t = S.map.terrain[MapGen.idx(x, y)];
    // grass and anything depleted or ruined is fair ground to build on. Fertile
    // soil (orchard/berry ground) is now a standing obstacle — clear it first,
    // or build on the grass beside it (a farm still draws its bonus from nearby)
    // …and a GOLD SEAM is buildable ground too — but only ever for the mine
    // that belongs on it (the onTerrain clamp in canPlace, tests/gold-mine.mjs)
    const buildable = t === T.GRASS ||
      t === T.STUMPS || t === T.PEBBLES || t === T.BARREN || t === T.RUIN || t === T.GOLDORE;
    if (!buildable) return false;
    if (this.at(x, y)) return false;
    if (this.ashAt(x, y)) return false;   // a burned building's footprint stays unbuildable while its ash cools
    if (window.Relics && Relics.solidAt && Relics.solidAt(x, y)) return false;   // a solid relic's walls
    return true;
  },

  // docks stand on open water: the body must be big enough to work, and the
  // pier needs a walkable shore tile beside it so villagers can build/repair it
  /* WHICH SIDE THE LAND IS ON. A dock stands on a 2×2 of open water with a
     walkable shore against one of its flanks — but WHICH flank varies with
     every coastline, and a jetty drawn into the water from the wrong edge is
     the whole reason the old sprite read as a confusing raft. Returns 'n', 'e',
     's' or 'w': the side the shore lies on, i.e. the end the deck is anchored
     at. Cached against _blockGen like the rest of the layout reads, since it
     only changes when the world does.

     Ties are broken N→S→W→E, and a dock with no ground on any flank (its
     shore was dug away later) answers 'n'.

     THE FULLER SHORE WINS (operator, build 170: "docks don't look integrated
     into the land, there's a visible stop of water between the dock and
     land"): a flank that is land along its whole length beats one that touches
     land on a single tile. The jetty is then laid against the land it meets —
     `lat` says which tile of a half-land flank that is (-1 the first, +1 the
     second, 0 both), so the deck lands on ground instead of half on the water
     beside it (R.dockPic).

     AND IT KEEPS THE SHORE IT WAS BUILT ON (operator, build 293: "I built a
     building right next to it and it flipped 90 degrees"). The flank used to
     be asked afresh of what a man can WALK on, every time the block grid
     moved: a house on the bank stopped being shore, a felled wood or a new
     bridge became some, and the jetty swung round to face it. Bld.place
     stamps the answer on the dock (b.shore, b.shoreLat, in every save) and it
     stands for as long as there is any ground left on that flank; only a
     shore dug away to water sends it looking for another. What counts as
     ground is the LAND's own answer (_dockGround), never what stands on it. */
  _dockGround(x, y) {
    return MapGen.inB(x, y) && !Path.blocksLand(S.map.terrain[MapGen.idx(x, y)]);
  },
  // …and the bank it already stands on is any land at all: a wood grown back
  // over the stumps, or a field, is still the shore
  _dockBank(x, y) {
    return MapGen.inB(x, y) && !Path.floats(S.map.terrain[MapGen.idx(x, y)]);
  },
  _dockFlank(b, side, ok) {
    const sz = this.size(b), land = [];
    for (let k = 0; k < sz; k++) {
      const x = side === 'w' ? b.x - 1 : side === 'e' ? b.x + sz : b.x + k;
      const y = side === 'n' ? b.y - 1 : side === 's' ? b.y + sz : b.y + k;
      if (ok(x, y)) land.push(k);
    }
    const n = land.length;
    return { n, lat: !n || n === sz || sz < 2 ? 0 : (land[0] < sz / 2 ? -1 : 1) };
  },
  _dockLook(b, ok) {
    let best = { side: 'n', n: 0, lat: 0 };
    for (const side of ['n', 's', 'w', 'e']) {
      const f = this._dockFlank(b, side, ok);
      if (f.n > best.n) best = { side, n: f.n, lat: f.lat };
    }
    return best;
  },
  // what a dock laid here would face: ground a hand can walk to first (a bank
  // already built over is no way aboard), else whatever ground there is
  _dockFirst(b) {
    const f = this._dockLook(b, (x, y) => this._dockGround(x, y) && Path.passable(x, y, b.owner));
    return f.n ? f : this._dockLook(b, (x, y) => this._dockGround(x, y));
  },
  // the stamp: at the laying (Bld.place), and at the load of a dock from before it
  lockDock(b, loaded) {
    if (!b || b.key !== 'dock' || b.shore) return;
    const f = loaded ? this._dockLook(b, (x, y) => this._dockGround(x, y)) : this._dockFirst(b);
    if (f.n) { b.shore = f.side; b.shoreLat = f.lat; }
  },
  dockShore(b) {
    if (!this._block) this.rebuildBlock();
    if (this._dockGen !== this._blockGen || !this._dockLat) { this._dockGen = this._blockGen; this._dockAt = {}; this._dockLat = {}; }
    const hit = this._dockAt[b.id];
    if (hit) return hit;
    let side, lat;
    const own = b.shore ? this._dockFlank(b, b.shore, (x, y) => this._dockBank(x, y)) : null;
    if (own && own.n) {
      side = b.shore; lat = b.shoreLat || 0;
      if (lat && own.lat === -lat) lat = own.lat;   // the one tile it stood on is water now
    } else {
      const f = b.shore ? this._dockLook(b, (x, y) => this._dockGround(x, y)) : this._dockFirst(b);
      side = f.side; lat = f.lat;
    }
    this._dockAt[b.id] = side;
    this._dockLat[b.id] = lat;
    return side;
  },
  // which way across its shore the jetty sits (see dockShore): -1, 0 or +1
  dockLat(b) { this.dockShore(b); return this._dockLat[b.id] || 0; },

  dockSiteOk(x, y, owner) {
    owner = owner || 'P';
    /* THE WHOLE QUAY HAS TO FLOAT (tests/footprint.mjs). A dock is a primary
       work and stands on a 2×2 of open water now, so checking the anchor tile
       alone would let three quarters of it sit on dry land or inside another
       building. Derived from the def, never hard-coded: change the size and
       this follows. */
    const sz = this.size('dock');
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) {
      const px = x + dx, py = y + dy;
      if (!MapGen.onBoard(px, py))
        return { ok: false, code: 'edge', why: 'Too close to the map edge' };   // the outer ring is off-map black void
      if (!MapGen.inB(px, py) || S.map.terrain[MapGen.idx(px, py)] !== T.WATER || this.at(px, py))
        return { ok: false, code: 'water', why: 'Docks are built on open water' };
    }
    // …and a walkable shore anywhere along the quay's edge, not just beside its
    // anchor tile — a 2×2 dock may touch land on any of its eight flanks
    let shore = false;
    for (let dy = 0; dy < sz && !shore; dy++) for (let dx = 0; dx < sz && !shore; dx++)
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx + ox, ny = y + dy + oy;
        if (nx >= x && nx < x + sz && ny >= y && ny < y + sz) continue;   // inside the quay itself
        if (MapGen.inB(nx, ny) && Path.passable(nx, ny, owner)) { shore = true; break; }
      }
    if (!shore) return { ok: false, code: 'shore', why: 'Needs a walkable shore beside it' };
    // flood the water body up to the required size
    const seen = new Set([x + ',' + y]);
    const q = [{ x, y }];
    let n = 0;
    while (q.length && n < CFG.DOCK_MIN_WATER) {
      const c = q.shift();
      n++;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = c.x + ox, ny = c.y + oy, k = nx + ',' + ny;
        if (seen.has(k) || !MapGen.inB(nx, ny) || S.map.terrain[MapGen.idx(nx, ny)] !== T.WATER) continue;
        seen.add(k);
        q.push({ x: nx, y: ny });
      }
    }
    if (n < CFG.DOCK_MIN_WATER)
      return { ok: false, code: 'water', why: `This water is too small (needs ${CFG.DOCK_MIN_WATER}+ tiles)` };
    return { ok: true };
  },

  // a would-be site whose ONLY anchor is a War Camp (out beyond the home settlement)
  // — used to tag forward outposts, which don't themselves anchor further building.
  _isOutpostSite(owner, key, x, y) {
    const mine = this.list(owner);
    const nearHome = mine.some(b => !b.outpost && b.key !== 'warcamp' &&
      Math.hypot(b.x - x, b.y - y) <= CFG.BUILD_RANGE);
    if (nearHome) return false;
    // a station out on its own worked ground (or a seam) is a CLAIM, not a
    // second town: it stands there, but nothing may be anchored off it —
    // and a far harbor is the same claim on the water's edge
    if (this.needsWorkedGround(key) || key === 'dock') return true;
    return mine.some(b => b.key === 'warcamp' && Math.hypot(b.x - x, b.y - y) <= CFG.BUILD_RANGE);
  },
  // a forward camp shows up on the OTHER side's map — a bet, not a hidden win. A
  // player's camp is remembered by the rival chief; a rival's camp is revealed on
  // the player's map so it can be answered.
  _revealCampToFoe(b) {
    if (b.owner === 'P') {
      if (S.ai) { S.ai.knownB = S.ai.knownB || {}; S.ai.knownB[MapGen.idx(b.x, b.y)] = { key: b.key, level: b.level, owner: 'P', x: b.x, y: b.y, seen: S.day }; }
    } else if (b.owner === 'A') {
      G.reveal(b.x, b.y, this.def(b.key).levels[0].vision || 4);
      if (S.map.seenB) S.map.seenB[MapGen.idx(b.x, b.y)] = { key: b.key, level: b.level, owner: 'A' };
      R.fogDirty = true;
    }
  },

  /* ===== A STATION STANDS ON GROUND THAT WAS WORKED (tests/worked-ground.mjs) =====
     The economic spine of the game. A resource station may only be raised on
     ground its own resource was taken out of: a lumber camp on a stand you
     felled, a quarry on rock you broke, a farm on soil you picked bare, a
     lodge on a killing ground, a mine on a seam. Nowhere else — and pointedly
     never on ordinary grass.

     WHY: without it a village manufactures resources from nothing. Ten lumber
     camps on an empty meadow out-produce any forest, so wood, stone and bread
     stop being things on the map and become things you buy with wood, stone
     and bread. With it, every station is a claim on a real, finite piece of
     ground that had to be found, worked out by hand, and held — which is what
     makes a scarce map bite, sends the village out to explore, and forces it
     to garrison what it works. The gold seam has always played by this rule;
     this is the same rule for everything else.

     DENSITY DOES NOT MATTER, only that the tile is spent: `T.STUMPS`,
     `T.PEBBLES` and `T.BARREN` are what the gather code leaves behind when a
     tile's stock runs out, and a sapper's `clear` leaves GRASS, so clearing is
     no shortcut — the resource has to actually be taken.

     OWNER-AGNOSTIC, and it is `canPlace` that enforces it, so the chief's own
     plotting obeys it through exactly the same call the player's build menu
     makes. Buildings already standing are never re-checked: an older save's
     stations keep their ground. */
  stationGround(key, x, y) {
    const d = this.def(key);
    if (!d) return { ok: true };
    if (d.onWorked != null) {
      /* THE BURNT WOOD (the dry summer) is ash, never a clearing: nothing
         stands there for an axe, and the ground goes back to GRASS, not wood —
         so no camp, ever, and the refusal says why in its own words */
      const bi = MapGen.idx(x, y);
      if (d.onWorked === T.STUMPS && S.map.burnt && S.map.burnt[bi] != null && S.map.terrain[bi] === T.RUIN)
        return { ok: false, why: 'Fire took this wood and left only ash — a lumber camp goes on a stand you felled yourself' };
      if (S.map.terrain[bi] !== d.onWorked)
        return { ok: false, why: d.whyGround || 'That ground was never worked' };
      /* FIRE-KILLED GROUND IS NOBODY'S CLEARING: stumps a pre-burnt-wood save
         still carries from a wildfire (maker's mark 'F') carry no camp until
         they regrow */
      const wb = S.map.workedBy;
      if (wb && wb[MapGen.idx(x, y)] === 'F')
        return { ok: false, why: 'Fire killed this stand, nobody felled it — a camp goes on a stand you cut yourself' };
    }
    if (d.onHunted && !G.huntedAt(x, y))
      return { ok: false, why: d.whyGround || 'No game has ever fallen here' };
    return { ok: true };
  },
  /* WHAT SPENT GROUND IS GOOD FOR (build 259 — the operator: "for someone
     who doesn't understand the game these spots could be confusing. We should
     make spent food, wood and ore tiles clickable letting you know they're
     buildable and by what"). The station whose ground a tile is — read off
     the stations' own `onWorked` / `onHunted`, never a hand-kept list, so a
     station added later answers for its ground by itself — and the words for
     it. Asked of the ground as the PLAYER remembers it (seenTerrain): the
     panel a tap opens (UI.selectGround) and the hover note (js/feel.js). A
     gold seam is the mine's, and has its own tap. */
  GROUND_WORDS: {
    [T.BARREN]: { title: 'Picked-bare ground', was: 'Berry bushes or fruit trees were picked bare here.', back: 'Left alone, they grow back in time.' },
    [T.STUMPS]: { title: 'Felled stand', was: 'Trees were felled here.', back: 'Left alone, the wood grows back in time.' },
    [T.PEBBLES]: { title: 'Broken rock', was: 'Stone was broken out of the ground here.', back: 'Stone never grows back.' },
    hunt: { title: 'Killing ground', was: 'Game was hunted down here.', back: '' },
  },
  _stationOn: null,
  stationFor(t) {
    if (!this._stationOn) {
      const m = {};
      for (const k in CFG.BUILDINGS) { const d = CFG.BUILDINGS[k]; if (d.onWorked != null && m[d.onWorked] == null) m[d.onWorked] = k; if (d.onHunted && !m.hunt) m.hunt = k; }
      this._stationOn = m;
    }
    return this._stationOn[t] || null;
  },
  groundUse(x, y) {
    if (!S || !S.map || !MapGen.onBoard(x, y)) return null;
    const i = MapGen.idx(x, y), t = (S.map.seenTerrain || S.map.terrain)[i];
    let key = this.stationFor(t), words = this.GROUND_WORDS[t];
    // a killing ground answers only while its remains still lie there: past them it
    // is plain grass to the eye, and a tap on grass must stay a tap on grass
    if (!key && t === T.GRASS && G.huntedAt && G.huntedAt(x, y) && S.corpses &&
        S.corpses.some(c => (c.x | 0) === x && (c.y | 0) === y)) { key = this.stationFor('hunt'); words = this.GROUND_WORDS.hunt; }
    if (!key || !words || !CFG.BUILDINGS[key]) return null;
    return { key, t, name: CFG.BUILDINGS[key].name, title: words.title, was: words.was, back: words.back };
  },
  // does this key care where it stands? (the build menu asks, to explain itself)
  needsWorkedGround(key) {
    const d = this.def(key);
    return !!(d && (d.onWorked != null || d.onHunted || d.onTerrain != null));
  },

  /* ---- NOBODY WORKS ANOTHER TRIBE'S YARD (tests/worked-ground.mjs) ----
     Worked-out ground is the only ground a station may stand on, and early in
     a run the only worked ground on the whole map may be the ENEMY'S. A real
     day-33 game had the chief plot a lumber camp on a stump inside the
     player's town — thirty-five tiles from its own hall, five from theirs,
     under three of their towers — and walk a villager the whole way to raise
     it. It was pulled down three days later, which is the giveaway: siting
     works where the other side can trivially burn them is the same class of
     mistake as the shooting gallery.

     The rule is narrow ON PURPOSE. Standing on worked ground is what lets a
     station skip the build-anchor rule (`onItsGround`) — this takes that free
     pass away inside somebody else's home ground, and nothing else. A War
     Camp may still be planted at the enemy's gate, and the military works it
     anchors are still legal: a forward base you must hold is a real siege, a
     lumber camp in their high street is not.

     FOG-HONEST both ways. The player's hall counts against the chief only once
     the chief has actually seen it (`AI.knownPlayerTC`, its own memory), and
     the rival's counts against the player only once its tile is explored — so
     neither refusal can be read as a hint about where the other lives. */
  HOME_GROUND_R: 10,
  foreignHome(owner, x, y) {
    for (const b of S.buildings) {
      if (b.key !== 'tc' || b.owner === owner) continue;
      if (owner === 'A') { if (!AI.knownPlayerTC()) continue; }
      // the player knows the hall: explored (the old read, exactly, with no card
      // ever played) — but a card's map is not the player's own eyes
      // (Deck.eyesKnow, js/deckfx-rival.js: Pathfinder's Map charts every tile)
      else if (window.Deck && Deck.eyesKnow ? !Deck.eyesKnow(b) : (!S.map.explored || !S.map.explored[MapGen.idx(b.x, b.y)])) continue;
      if (Math.hypot(x - this.cx(b), y - this.cy(b)) <= this.HOME_GROUND_R) return true;
    }
    return false;
  },

  /* THE ONE PLACEMENT TRUTH (tests/placement.mjs). Every consumer of "may a
     building stand here" asks THIS function — the placement grid's tinting,
     the ghost, the confirm re-validation, Bld.place itself, and the rival
     AI's plot/tryBuild — so the player and the chief can never disagree
     about what is buildable. Each refusal carries a machine-readable `code`
     beside its human `why`, so the UI can style states differently (amber
     for `cost`, nothing at all for `unexplored`) without string-matching.

     opts:
       noCost  — skip the resource check (the placement grid uses this: an
                 unaffordable spot is a DIFFERENT state from an unbuildable
                 one, and the player may scout ground they are saving for)
       noSeal  — skip the seal flood (the grid tint uses this; the ghost,
                 confirm and the AI's validate-on-pick all keep it — the
                 same validate-on-the-pick-never-the-scan rule AI.plot
                 follows, tests/wall-line.mjs) */
  canPlace(owner, key, x, y, opts) {
    opts = opts || {};
    const d = this.def(key);
    if (!d) return { ok: false, code: 'key', why: '?' };
    /* THE WONDER IS CALM'S ALONE (G.wonderInPlay, tests/wonder.mjs) — for
       EVERY owner, so no path to a monument (the build menu, a card, the
       rival's race, a test that places by hand) can raise one where the
       mode offers none. Asked before the ground: it is not about the tile. */
    if (key === 'wonder' && !G.wonderInPlay())
      return { ok: false, code: 'mode', why: 'The Wonder rises only in Calm worlds.' };
    /* THE PROLOGUE's menu is its lesson (Scenarios.allows): a building it has
       not taught yet cannot be raised by the player any other way either */
    if (owner === 'P' && window.Scenarios && Scenarios.allows && !Scenarios.allows(key))
      return { ok: false, code: 'mode', why: 'Not yet — Mira will show you when.' };
    /* …and where it teaches a building, the building stands on the lesson's
       own site (Scenarios.siteRefusal, game 1 since build 190): the house
       beside the berry bush, the farm on its picked-bare soil — so the two
       bond. Asked before the ground: anywhere else is refused in the
       lesson's words, and the site itself answers every rule below. */
    if (owner === 'P' && window.Scenarios && Scenarios.siteRefusal) {
      const why = Scenarios.siteRefusal(key, x, y);
      if (why) return { ok: false, code: 'lesson', why };
    }
    // a road is ground, not a building: its own rules (js/roads.js)
    if (key === 'road') return window.Roads && Roads.on() ? Roads.canPlace(owner, x, y, opts) : { ok: false, code: 'key', why: '?' };
    if (!MapGen.onBoard(x, y)) return { ok: false, code: 'edge', why: 'Off the map' };
    /* A CARD'S MAP IS NOT THE TRIBE'S EYES (tests/deck-rival.mjs): ground a
       card charted that nobody of the player's has seen is refused like the
       fog — and asked FIRST, before anything below reads the live map, so
       the refusal can never say what stands there (the rival's felled stand,
       a hut hidden beside their hall). Nothing is card-lit until a card is
       played, so with none it asks nothing. */
    if (owner === 'P' && window.Deck && Deck.blindAt) {
      const s = this.size(key);
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++)
        if (Deck.blindAt(x + dx, y + dy)) return { ok: false, code: 'unexplored', why: Deck.EYES_BUILD || 'Unexplored' };
    }
    if (key === 'dock') {
      const site = this.dockSiteOk(x, y, owner);
      if (!site.ok) return site;
    } else {
      // every tile of the footprint must be buildable ground
      const s = this.size(key);
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++)
        if (!this.tileFree(x + dx, y + dy))
          return this.ashAt(x + dx, y + dy)
            ? { ok: false, code: 'ash', why: 'Ashes still smoulder here' }
            : { ok: false, code: 'blocked', why: this._blockedWhy(x + dx, y + dy) };
      /* ONE TIER (js/tiers.js): a building stands on one level of the land, never
         across a cliff or a ramp. The cliffs and ramps are unbuildable tiles already,
         so this is the backstop that says it in words. */
      if (S.map.tiered && S.map.elev) {
        const e0 = S.map.elev[MapGen.idx(x, y)];
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++)
          if (S.map.elev[MapGen.idx(x + dx, y + dy)] !== e0) return { ok: false, code: 'tier', why: 'A building must stand on one level, not across a slope' };
        /* …and never under a brow: the high ground hangs over that ground (Tiers.paint) and
           would stand in front of the roof */
        if (typeof Tiers !== 'undefined' && Tiers.browAt)
          for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++)
            if (Tiers.browAt(x + dx, y + dy)) return { ok: false, code: 'tier', why: 'The high ground overhangs this spot' };
        /* …and never at the foot of the high ground's back or side, where the drop is drawn as a crease
           and the building would read as standing on the top (Tiers.atFoot, build 273). A wall, a gate
           and a road are low and follow the land. */
        if (typeof Tiers !== 'undefined' && Tiers.atFoot && key !== 'wall' && key !== 'gate' && key !== 'road')
          for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++)
            if (Tiers.atFoot(x + dx, y + dy)) return { ok: false, code: 'tier', why: 'Too close to the foot of the high ground' };
      }
      /* A SEAM IS FOR THE MINE, AND THE MINE IS FOR A SEAM (tests/gold-mine.mjs).
         Both halves matter: a mine sited on ordinary grass would be gold from
         nothing, and a house dropped on a seam would spend the map's rarest
         tile on a hut — so the clamp runs in both directions. */
      const seam = S.map.terrain[MapGen.idx(x, y)] === T.GOLDORE;
      if (d.onTerrain === T.GOLDORE && !seam)
        return { ok: false, code: 'needSeam', why: 'A Gold Mine is sunk on a gold seam — go and find one' };
      /* …and a PRIMARY WORK may not pave one over either. The mine is 1×1, so
         its own anchor tile is the whole of it; a 2×2 barracks dropped one
         tile off a seam would bury the map's rarest ground under a hut without
         ever standing on it (tests/footprint.mjs). Whole footprint, both ways. */
      let anySeam = false;
      for (let dy = 0; dy < s && !anySeam; dy++) for (let dx = 0; dx < s; dx++)
        if (S.map.terrain[MapGen.idx(x + dx, y + dy)] === T.GOLDORE) { anySeam = true; break; }
      if (anySeam && d.onTerrain !== T.GOLDORE)
        return { ok: false, code: 'seam', why: 'That is a gold seam — only a Gold Mine belongs there' };
      // …and every OTHER station stands on ground its own resource was worked
      // out of (tests/worked-ground.mjs). Owner-agnostic: the chief obeys it too.
      const gnd = this.stationGround(key, x, y);
      if (!gnd.ok) { gnd.code = gnd.code || 'ground'; return gnd; }
      /* NO ENEMY BUILDING HIDES IN THE MOUNTAIN'S SHADOW (tests/mountain.mjs):
         the extruded rock art covers the tiles just north of a range, and a
         rival or barbarian building seated there is INVISIBLE to the player —
         a reported day-57 game found a camp only by the sliver of tent
         peeking past the ridge. Enemy owners are hard-refused across the
         whole footprint; the PLAYER stays free — they can see their own
         ghost while placing, so hiding a building is a choice, not a trap. */
      if (owner !== 'P') {
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++)
          if (MapGen.mtnShadow(x + dx, y + dy))
            return { ok: false, code: 'shadow', why: 'Hidden behind the mountain' };
      }
    }
    // TC-level gate (player only — the rival's scripted build order sets its own pace)
    if (owner === 'P' && d.reqTC) {
      const tc = this.tcOf('P');
      if (!tc || tc.level < d.reqTC)
        return { ok: false, code: 'reqTC', why: `Needs Town Center Lv ${d.reqTC}` };
    }
    if (owner === 'P') {
      const s = this.size(key);
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++)
        if (!S.map.explored[MapGen.idx(x + dx, y + dy)])
          return { ok: false, code: 'unexplored', why: 'Unexplored' };
    }
    if (d.unique && this.list(owner).some(b => b.key === key)) return { ok: false, code: 'unique', why: 'Already built' };
    // capped structures (War Camp) — only so many forward bases in the field at once
    if (d.max && this.list(owner).filter(b => b.key === key).length >= d.max)
      return { ok: false, code: 'max', why: `Only ${d.max} ${d.name}${d.max > 1 ? 's' : ''} at a time` };
    // ANCHORS & the front line. Fortifications (walls/gates) and the freely-placed
    // War Camp may be raised anywhere explored. Everything else must sit within reach
    // of an ANCHOR: a home building (near the town) or a War Camp (the mini-TC of the
    // front). A forward OUTPOST — a building anchored only by a camp — does NOT itself
    // anchor, so the camp is a linchpin: raze it and the front-line base can't grow.
    const mine = this.list(owner);
    /* A STATION GOES WHERE ITS GROUND IS (tests/worked-ground.mjs). The nearest
       stand of timber may be twelve tiles out; the build-anchor rule would then
       forbid the camp on the very ground you just spent a fortnight felling —
       "I worked this out and now I can't build on it" is the worst possible
       answer. So a station standing on its own proper worked ground is placed
       freely, exactly as the Gold Mine is, and for exactly the same reason:
       being far from home is the whole risk of working a distant seam. It
       ANCHORS NOTHING further (see _isOutpostSite) — you may plant the camp out
       there, but you may not grow a second town around it. */
    /* …EXCEPT IN SOMEBODY ELSE'S YARD (see foreignHome). Only the free PASS is
       withdrawn, never the tile: two halls can sit within ten tiles of each
       other on a small board, and ground that is also beside your own fires is
       still yours to build on — the ordinary anchor rule decides, as it does
       everywhere else. What you may not do is walk across the map and set up
       inside their town because you felled one of their trees. */
    const theirYard = this.foreignHome(owner, x, y);
    const onItsGround = this.needsWorkedGround(key) && this.stationGround(key, x, y).ok && !theirYard;
    /* A DOCK GOES WHERE ITS WATER IS — the station ruling, verbatim: the
       coast may lie far from every anchor, and a player who sent a sapper
       to clear a distant shore only to hear "too far" has hit "I worked
       this out and now I can't build on it" with a different tool (the
       operator's report, day 35). Its site is already proven by
       dockSiteOk above; like a far-flung camp it is a CLAIM, not a
       second town — it anchors nothing (see _isOutpostSite) — and the
       foreign-yard withdrawal applies the same as everywhere else. */
    const onItsWater = key === 'dock' && !theirYard;
    const freePlace = d.freePlace || onItsGround || onItsWater || key === 'wall' || key === 'gate';
    const homeAnchors = mine.filter(b => !b.outpost && b.key !== 'warcamp');
    const nearHome = homeAnchors.some(b => Math.hypot(b.x - x, b.y - y) <= CFG.BUILD_RANGE);
    const nearCamp = mine.some(b => b.key === 'warcamp' && Math.hypot(b.x - x, b.y - y) <= CFG.BUILD_RANGE);
    if (!freePlace && mine.length && !nearHome && !nearCamp)
      return { ok: false, code: 'anchor', why: theirYard && this.needsWorkedGround(key)
        ? 'Another tribe keeps its fires here — fell their woods if you like, but the camp goes up by your own'
        : (mine.some(b => b.key === 'warcamp') || homeAnchors.length ? 'Too far — build by your town or a War Camp' : 'Too far from your buildings') };
    // a forward camp is a MILITARY staging ground — no relocating farms/houses/economy
    // to the front. (Near home, anything goes as normal.)
    if (!freePlace && !nearHome && nearCamp && CFG.STAGING_BUILD.indexOf(key) < 0)
      return { ok: false, code: 'staging', why: 'Only military buildings at a War Camp' };
    /* THE SEAL CHECK (tests/placement.mjs). Gates are exempt — a gate opens
       for its owner — and it only fires when the town is currently OPEN (a
       town already sealed can't be made worse, and razing is the cure).
       Behind the cheap perimeter prefilter, and skippable (noSeal) for the
       grid scan: floods are validated on the PICK, never on the scan — the
       same rule AI.plot's pickSealFree follows.
       FOR THE PLAYER IT IS A WARNING, NEVER A REFUSAL (a reported bug: "the
       game won't let me box my people in — but that's the whole point of
       town gates"). Shutting your own people behind stone is a legitimate
       choice and the placement chip says what it costs; only the RIVAL is
       hard-refused — a corked chief is a pathology, and preventing it is
       cheaper than AI.cutTheCork razing its way back out. */
    let warnSeal = false;
    if (!opts.noSeal && key !== 'gate' && this._sealPinch(key, x, y) && this.wouldSeal(owner, key, x, y)) {
      if (owner !== 'P')
        return { ok: false, code: 'sealed', why: 'That would seal your people in — leave a gap or use a gate' };
      warnSeal = true;
    }
    if (!opts.noCost) {
      const res = owner === 'P' ? S.res : S.ai.res;
      if (!this.canAfford(this.effCost(owner, key), res))
        return { ok: false, code: 'cost', why: 'Not enough resources' };
    }
    return warnSeal
      ? { ok: true, warn: 'sealed', warnWhy: 'This walls your town in — nobody leaves without a gate' }
      : { ok: true };
  },

  // why is this tile not buildable ground? — the distinct label the placement
  // UI shows, derived from what actually stands there
  _blockedWhy(x, y) {
    if (!MapGen.onBoard(x, y)) return 'Off the map';
    const b = this.at(x, y);
    if (b) return 'Blocked by a building';
    const t = S.map.terrain[MapGen.idx(x, y)];
    const N = {
      [T.WATER]: 'Open water', [T.FOREST]: 'Blocked by forest',
      [T.MOUNTAIN]: 'Blocked by rock', [T.FERTILE]: 'Blocked by orchards',
      [T.MOAT]: 'A moat is dug here',
      [T.CLIFF]: 'Too steep to build on: a cliff', [T.RAMP]: 'Too steep to build on: a slope between two levels',
    };
    if (typeof Landforms !== 'undefined' && Landforms.WORDS[t]) return Landforms.WORDS[t].build;
    return N[t] || 'Blocked tile';
  },

  /* the seal PREFILTER: if every tile on the footprint's outer perimeter is
     open walkable ground, the perimeter ring itself connects every approach —
     placing the building cannot disconnect anything, so no flood is owed.
     Only a footprint already butted against something solid can pinch. */
  _sealPinch(key, x, y) {
    const s = this.size(key);
    for (let dy = -1; dy <= s; dy++) for (let dx = -1; dx <= s; dx++) {
      if (dx >= 0 && dx < s && dy >= 0 && dy < s) continue;
      if (!MapGen.inB(x + dx, y + dy) || !Path.passable(x + dx, y + dy)) return true;
    }
    return false;
  },
  /* would this footprint cut the owner's hall doorstep off from the map's
     border ring? Flood owner-aware (own gates pass), wall/gate SITES solid
     (intent counts — tests/work-order.mjs precedent), candidate footprint
     virtually solid; early exit the moment the border band is reached. The
     no-candidate "is the town open today" answer is cached against
     (S.day, _blockGen) — force the lazily-invalidated block grid current
     BEFORE reading the generation (the Bld.deckAt trap). */
  wouldSeal(owner, key, x, y) {
    if (!this._block) this.rebuildBlock();
    const openNow = this._openToBorder(owner, null, null, null, null);
    if (!openNow) return false;                    // already sealed — placing more can't be blamed
    return !this._openToBorder(owner, x, y, this.size(key), key);
  },
  _openToBorder(owner, fx, fy, fs, fkey) {
    const gen = this._blockGen || 0;
    if (fx == null) {
      const c = this._openC;
      if (c && c.day === S.day && c.gen === gen && c.owner === owner) return c.val;
    }
    const W = CFG.W, H = CFG.H;
    const inFoot = (x, y) => fx != null && x >= fx && x < fx + fs && y >= fy && y < fy + fs;
    const seen = new Uint8Array(W * H);
    const q = [];
    const push = (x, y) => {
      if (!MapGen.inB(x, y) || inFoot(x, y)) return;
      const i = MapGen.idx(x, y);
      if (seen[i]) return;
      if (!Path.passable(x, y, owner)) return;
      const b = this.at(x, y);
      if (b && b.construction > 0 && (b.key === 'wall' || (b.key === 'gate' && b.owner !== owner))) return;
      seen[i] = 1; q.push(i);
    };
    for (const i of Units.homeSteps(owner)) push(i % W, (i / W) | 0);
    let open = false, h = 0;
    while (h < q.length) {
      const i = q[h++], x = i % W, y = (i / W) | 0;
      if (x <= 1 || y <= 1 || x >= W - 2 || y >= H - 2) { open = true; break; }
      push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
    }
    /* an EMPTY seed queue reads as NOT OPEN, deliberately, in both forms:
       - candidate form: the footprint smothers the hall's every doorstep —
         that IS the seal, and it must refuse;
       - plain form: the hall has no doorstep at all (or no hall) — openNow
         is then false and wouldSeal short-circuits to "allowed", because a
         town already shut (or gone) can't be made worse by building. */
    if (fx == null) this._openC = { day: S.day, gen, owner, val: open };
    return open;
  },

  // what a placement really costs — ORIGIN CARDS discounts (Mason forts,
  // Nomad first-buildings) apply on top of the base spec
  effCost(owner, key) {
    let cost = this.buildSpec(key, owner).lv.cost;
    /* THE RIVAL'S WONDER BILL IS SCALED THE WAY ITS INCOME IS (CFG.WONDER
       .aiCostFrac, tests/calm-peace.mjs): its whole economy is an
       abstraction paid per living hand at a fraction of player-scale
       income, so at the full 15k-a-resource price the day-350 gate was a
       door that never opened outside a test harness. The player never sees
       the rival's stockpile — only the countdown. */
    if (owner === 'A' && key === 'wonder' && CFG.WONDER.aiCostFrac) {
      const sc = {};
      /* stone weighs a THIRD of the others' fraction: it is the map's one
         finite resource (tests/ore-finite.mjs) and the rival's per-hand
         economy has no late-game stone income at all — its quarry seams are
         spent by day 300 and the gold→goods caravan rate is deliberately
         awful (tests/trade-post.mjs), so a stone bill matched to the other
         resources is a gate that never opens. Measured: a 400-day peace sim
         banked 3.4k wood and 15k gold against 1.5k stone. */
      /* …and FOODLESS: food is the one resource a live town CONSUMES, so the
         chief's granary oscillates with upkeep and hiring and a food term
         made the race land anywhere between day 330 and day 460 across
         sims of the same seed. The tribe's food feeds the builders; the
         monument bill is the durable goods. */
      for (const k in cost)
        sc[k] = k === 'food' ? 0
          : Math.round(cost[k] * CFG.WONDER.aiCostFrac * (k === 'stone' ? 0.35 : 1));
      cost = sc;
    }
    // THE AGE OF MARBLE (js/deckfx-growth.js): the player's Wonder a quarter
    // cheaper for the rest of the run — the one cost point, so the menu, the
    // ghost, the "% saved" line and the payment all read the same price
    // a profile's monument may be a fraction of the price (CFG.MODES.prologue_3.wonderCost)
    if (owner === 'P' && key === 'wonder') {
      // a number for every good, or a share per good ({food, wood, stone, gold})
      const wc = (CFG.MODES[S && S.mode] || {}).wonderCost;
      if (wc) { const sc = {}; for (const k in cost) { const f = typeof wc === 'number' ? wc : (wc[k] != null ? wc[k] : 1); sc[k] = Math.round(cost[k] * f); } cost = sc; }
    }
    if (owner === 'P' && key === 'wonder' && window.Deck && Deck.wonderCost) cost = Deck.wonderCost(cost);
    return window.Cards ? Cards.buildCost(owner, key, cost) : cost;
  },

  // AI ACTION BUDGET — the rival has one pair of hands too. Starting a
  // construction, an upgrade, a training run or a caravan spends one of its few
  // daily macro actions (AI.daily refills S.ai.acts from the mode's aiActions;
  // emergency/safety works run under S.ai._free). Purely a THROUGHPUT limit —
  // the utility scoring still picks the best actions first, so the chief does
  // the two smartest things a day instead of all seven at once, like a human.
  aiAct(owner) {
    if (owner !== 'A' || !S.ai || S.ai.acts == null || S.ai._free) return true;
    if (S.ai.acts <= 0) return false;
    S.ai.acts--; return true;
  },

  place(owner, key, x, y, opts) {
    opts = opts || {};
    if (owner === 'A' && !opts.free && !this.aiAct(owner)) return null;
    const d = this.def(key);
    const spec = this.buildSpec(key, owner);
    const res = owner === 'P' ? S.res : S.ai.res;
    // ORIGIN CARDS: discounts and haste read BEFORE the Nomad charge burns
    const tMult = (window.Cards ? Cards.buildTimeMult(owner) : 1) * (key === 'wonder' ? this.wonderTimeMult() : 1);
    /* WHAT IT ACTUALLY COST, kept on the building. An Origin Card may have
       discounted this site, and a cancelled site hands back what was PAID —
       refunding the list price would mint resources out of nothing. */
    let paid = null;
    if (!opts.free) {
      paid = this.effCost(owner, key);
      this.pay(paid, res);
      if (window.Cards) Cards.notePlaced(owner);
    }
    // is this a FORWARD OUTPOST — a structure whose only anchor is a War Camp, out
    // beyond the home settlement? Such buildings don't themselves anchor further
    // construction, so razing the camp stops the front-line base from growing. The
    // camp itself is never an outpost (it's the anchor).
    const outpost = key !== 'warcamp' && this._isOutpostSite(owner, key, x, y);
    const b = {
      id: S.nextId++, key, owner, x, y, level: spec.level,
      // THE FOOTPRINT IS STAMPED AT PLACEMENT, never re-read from the def (see
      // Bld.size): a building keeps the ground it was raised on for its whole
      // life, so growing a key later can never make somebody's standing town
      // overlap itself. Rides in every save.
      sz: this.size(key),
      // construction sites are fragile until finished
      hp: opts.instant ? spec.lv.hp : this.siteStartHp(spec.lv.hp),
      maxhp: spec.lv.hp,
      construction: opts.instant ? 0 : spec.lv.time * tMult,   // days left
      upgrading: 0, queue: [], cd: 0, outpost,
      /* ALWAYS PRESENT, even when it is empty: `{}` is "this cost nothing",
         and only a building raised before this was recorded has no field at
         all. Leaving it undefined for a free site made the cancel fall
         through to the list price and mint resources out of a gift. */
      paid: paid || {},
    };
    if (key === 'dock') this.lockDock(b);   // it faces this shore for good
    S.buildings.push(b);
    // a yard's ranks are fetched while it rises (Assets.wantYard, build 207)
    if (d.train && window.Assets && Assets.wantYard) Assets.wantYard(b);
    // a building raised on a road takes the ground (js/roads.js)
    if (key !== 'road' && window.Roads && Roads.clearUnder) Roads.clearUnder(x, y, b.sz || 1);
    // a site the PLAYER chose and paid for is an order given today (G.noteAct —
    // a free or instant placement is a start package, an origin card or a card)
    if (owner === 'P' && !opts.free) G.noteAct();
    if (key === 'warcamp') this._revealCampToFoe(b);   // a forward camp shows on the enemy's map
    /* AN ANCIENT WONDER CANNOT BE BUILT IN SECRET (tests/wonder.mjs). Raising
       one is visible for a day's ride: it shows up on the other side's map
       the moment the ground is broken, and it rings the alarm — the chief
       drops whatever plan it was running and marches on the works. That is
       the price of the peaceful victory: you must hold the site. */
    if (key === 'wonder') {
      this._revealCampToFoe(b);
      if (owner === 'P' && S.ai) S.ai.wonderAlarm = { x: b.x, y: b.y, day: S.day, id: b.id };
      if (owner === 'A') G.log('The rival is raising a monument of their own!', true);
      // …said only while it is true: under the Calm truce the chief may not
      // march (AI.wonderWatch), so the warning waits for a war
      else if (!S.peace) G.foeNote(`Word of your great work is carried over the hills — the rival is coming.`);
      // a WONDER'S FOUNDATION played before the ground was broken waits for
      // this moment (js/deckfx-growth.js): the site starts with its stones laid
      if (owner === 'P' && window.Deck && Deck.onWonderLaid) Deck.onWonderLaid(b);
      // …and the 45 days are said as what they are, at the moment it matters
      if (owner === 'P' && b.construction > 0)
        G.log(`Your Wonder is begun. Builders share its ${Math.ceil(this.sharedDays(b, 1))} days of work: ten finish it in about ${Math.ceil(this.sharedDays(b, 10))}.`, 'note');
    }
    this._block = null;
    // fresh construction clears old stumps/rubble — only the new building shows
    const sz = this.size(key);
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) {
      const ti = MapGen.idx(x + dx, y + dy);
      const t0 = S.map.terrain[ti];
      if (t0 === T.STUMPS || t0 === T.PEBBLES || t0 === T.BARREN || t0 === T.RUIN) {
        S.map.terrain[ti] = T.GRASS;
        if (S.map.resAmount) S.map.resAmount[ti] = 0;
        if (S.map.decay) delete S.map.decay[ti];
        R.updateTile(x + dx, y + dy);
      }
    }
    // …and any remains on the plot: raising a lodge OVER the kill site is the
    // whole point of the cue, and bones under a floor are bones cleaned away
    if (S.corpses && S.corpses.length)
      S.corpses = S.corpses.filter(c => (c.x | 0) < x || (c.x | 0) >= x + sz ||
                                        (c.y | 0) < y || (c.y | 0) >= y + sz);
    if (owner === 'P') {
      // a work site reveals nothing while it goes up — only a finished
      // building (or one placed already-built) expands the view
      if (opts.instant) G.reveal(x + (this.size(key) >> 1), y + (this.size(key) >> 1), d.levels[0].vision || 4);
      if (!opts.instant && !opts.noAutoAssign) {
        // a WORK PARTY's Build (UI.builderIds, tests/box-select.mjs): every one
        // of them is pulled off whatever they were doing to raise it
        const crew = (opts.builderIds || []).map(id => S.units.find(u => u.id === id && u.owner === 'P' && Units.isVillager(u))).filter(Boolean);
        let sent = 0;
        for (const u of crew) { Units.assignBuild(u, b); if (u.task && u.task.type === 'build' && u.task.id === b.id) sent++; }
        // an explicitly chosen builder is pulled off whatever it was doing
        let v = !sent && opts.builderId
          ? S.units.find(u => u.id === opts.builderId && u.owner === 'P' && Units.isVillager(u))
          : null;
        if (!v && !sent) v = Units.nearestIdleVillager(x, y);
        if (sent) G.log(`${d.name} site laid out — ${sent > 1 ? sent + ' villagers head' : 'a villager heads'} over`);
        else if (v && Units.assignBuild(v, b)) G.log(`${d.name} site laid out — a villager heads over`);
        else if (S.levy) G.log(`${d.name} site laid out — the levy is under arms; the works wait for the stand-down`, true);
        else G.log(`${d.name} needs a builder — tap a villager, then the site`, true);
      }
    }
    /* REPAINT THE GROUND THE BUILDING NOW STANDS ON. The terrain layer draws
       decoration a footprint is meant to suppress, and until now nothing
       dirtied those tiles unless the TERRAIN under them happened to change
       too, so the suppression only took effect on the next full rebake. */
    if (window.R && R.drawTilesAt) {
      const sz = this.size(key), tiles = [];
      for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) tiles.push([x + dx, y + dy]);
      R.drawTilesAt(tiles);
    }
    /* A building that lands ALREADY FINISHED (opts.instant — the start
       package, an origin card, the rival's own instant works) never goes
       through finish(), so the homestead it may have just made would form
       silently. The bonus is derived either way; this is what makes the
       CELEBRATION fire on both roads (tests/homestead.mjs). */
    if (!b.construction && (key === 'house' || key === 'farm')) this.syncHomesteads();
    // an INSTANT building tames its ground with no ceremony — the kept state
    // is derived, so only the repaint is owed (the flatten fires from finish()
    // alone; a start package or an origin card plants into a world that reads
    // as already lived-in)
    if (!b.construction && window.R && R.tameDirty) R.tameDirty(b);
    return b;
  },

  finish(b, builder) {
    // a finished road leaves the buildings and becomes ground (js/roads.js)
    if (b.key === 'road' && window.Roads && Roads.finish) return Roads.finish(b, builder);
    b.construction = 0;
    b.hp = b.maxhp;
    // the good news, and one of the few sounds that is NOT throttled: a work
    // finishing is a one-off the player has waited days for
    if (b.owner === 'P' && typeof Sound !== 'undefined' && Sound.ui) Sound.ui('complete', this.cx(b), this.cy(b));
    // …and SEEN: it pops into its place in gold the first time it is drawn (js/goldfx.js — a picture only)
    if (b.owner === 'P' && window.GoldFX && GoldFX.popBld) GoldFX.popBld(b, 'build');
    /* A PLAYER GATE IS BORN CLOSED (tests/drawbridge.mjs) — every tier, the
       drawbridge rule generalized: a door nobody chose to open must never be
       a road into the castle, and the first opening runs the ordinary toggle
       path with its block/deck rebuild. Player only: the rival's chief never
       works a door, so a shut gate of its own would seal its army in for
       good. (Upgrades PRESERVE the state the player set — only the L3
       arrival is born up, finishWallUpgrade's own rule, for the deck-grid
       reason documented there.) */
    if (b.key === 'gate' && b.owner === 'P') b.raised = true;
    if (this.solid(b.key)) {
      // the building just became solid (rebuildBlock skips it while raising) —
      // and anyone standing on its footprint steps off, ties broken toward
      // home, so a builder finishing it under its own feet ends on the town
      // side rather than sealed out (tests/work-order.mjs). Every solid
      // building does this now, not just walls: a hall raised over a
      // villager's head would otherwise wedge it (tests/buildings-block.mjs).
      this._block = null;
      this.stepOffFootprint(b);
    }
    if (b.owner === 'P' && S.stats) {   // arcade tally: every raising scores
      if (b.key === 'wall' || b.key === 'gate') S.stats.walls = (S.stats.walls || 0) + 1;
      else S.stats.built = (S.stats.built || 0) + 1;
    }
    if (b.owner === 'P') {
      const lv = this.lv(b);
      G.reveal(b.x, b.y, lv.vision || 4);   // finished at last — the view opens up
      /* NEWS OFF THE OPEN VIEW IS A NOTE (tests/feedback.mjs, PX-17): a work
         finished where the player can see it needs no words, and one finished
         off the view — or under the panel — used to be told only to the event
         log, which a muted player never opens. Never a wall or a gate: a
         dragged line finishes ten sections at a time. */
      const news = b.key !== 'wall' && b.key !== 'gate' && typeof UI !== 'undefined' && UI.inOpenBand &&
        !UI.inOpenBand(this.cx(b), this.cy(b)) ? 'note' : undefined;
      let said = null;
      // production buildings need a hand on deck — the builder stays to work it
      if (this.def(b.key).needsWorker && builder && Units.isVillager(builder)) {
        builder.task = { type: 'work', id: b.id };
        /* THE WHOLE CREW STAYS ON (operator, build 170: "if two villagers are
           building a resource structure for the first time, when they're done
           both should automatically start working"): every other hand of the
           player's still raising this site takes a place on it too, while
           there is room — the finishing builder first, then the others in
           list order. The rival mans its stations by its own daily deal. */
        let crew = 1;
        if (b.owner === 'P') {
          const cap = this.maxWorkers(b);
          for (const u of S.units) {
            if (this.workersAssigned(b) >= cap) break;
            if (u === builder || u.owner !== 'P' || !u.task || u.task.type !== 'build' ||
                u.task.id !== b.id || !Units.isVillager(u)) continue;
            if (Units.isLevied && Units.isLevied(u)) continue;
            u.task = { type: 'work', id: b.id }; u.path = null; crew++;
          }
        }
        said = G.log(`${this.def(b.key).name} complete — ${crew > 1 ? 'its builders stay on to work it' : 'the builder stays on to work it'}`, news);
      } else if (this.def(b.key).needsWorker) {
        said = G.log(`${this.def(b.key).name} complete — needs a villager to work it`, true);
      } else if (this.def(b.key).firstUnit && (b.level || 1) === 1) {
        /* A FINISH THAT HANDS THE PLAYER SOMETHING IS NEWS WHEREVER IT IS
           (tests/train-spawn.mjs): the yard's first soldier is a unit the
           player did not order, so the line says where it came from even on
           the open view — the plain "complete" stays in the log alone there */
        // (with no ground to stand on it waits at the gate, and holdTrained's
        // own warning says so — one line, not two)
        if (this.giftFirst(b))
          said = G.log(`${this.def(b.key).name} complete — its first ${CFG.UNITS[this.def(b.key).firstUnit].name} reports for duty`, 'note');
        else said = G.log(`${this.def(b.key).name} complete`, news);
      } else if (b.key === 'tower' && !(window.Lookout && Lookout.crew && Lookout.crew(b).length) &&
                 !S.units.some(u => u.owner === 'P' && u.perch)) {
        /* AN EMPTY TOWER SAYS WHAT IT NEEDS (operator, build 152: "update the
           tower notes / instructions to let players know they need to create
           archers and station them in the towers for actual defense"): while
           no bow of the player's stands on any tower, a finished one tells
           them how — once they man one, the plain news returns */
        said = G.log(`${this.def(b.key).name} complete — it shoots only with archers on it: select archers, then tap the tower`, 'note');
      } else {
        said = G.log(`${this.def(b.key).name} complete`, news);
      }
      // …and news of a work off the open view carries the way there (js/feel.js)
      this.goNews(said, b);
    }
    /* TAMING ON BUILD (tests/wild-grass.mjs): the wild sward around the new
       building goes down — captured BEFORE the repaint so the flatten lifts
       what actually stood there — and the kept ground bakes in behind it.
       This is the ONE place the animation fires: an instant placement, a
       load and a rebake all show the derived kept state with no ceremony. */
    if (window.R && R.startTaming) R.startTaming(b);
    if (window.R && R.tameDirty) R.tameDirty(b);
    // ORIGIN CARDS: "N free units when you first build X" kickers fire here
    if (window.Cards) Cards.onBuildFinish(b.owner, b);
    // THE SECOND WAY TO WIN: the monument is up, the run is decided
    // (tests/wonder.mjs). Last, so the building is fully finished first.
    if (b.key === 'wonder') G.wonderRaised(b);
    // a finished house or farm may have just made a homestead (or completed
    // the other half of one) — see syncHomesteads
    if (b.key === 'house' || b.key === 'farm') this.syncHomesteads();
    // …and a work finished beside a road starts working the better for it:
    // a small gold twinkle where the road meets it (Bld.roadSparkle)
    if (b.owner === 'P') this.roadSparkle(b);
  },

  /* NEWS OFF THE OPEN VIEW TAKES YOU THERE (js/feel.js, build 212): a line
     about a work of the player's that stands off the view or under the bars
     carries the toast's small ◎, which glides the view to it. A picture and a
     camera: nothing in S. */
  goNews(node, b) {
    if (!node || !b || b.owner !== 'P') return;
    if (typeof UI !== 'undefined' && UI.inOpenBand && UI.inOpenBand(this.cx(b), this.cy(b))) return;
    if (typeof Feel !== 'undefined' && Feel.goThere) Feel.goThere(node, this.cx(b), this.cy(b));
  },
  // any of the OWNER'S villagers currently working this site (construction/upgrade/repair)?
  hasWorker(b) {
    return S.units.some(u => u.owner === b.owner && u.task && u.task.type === 'build' && u.task.id === b.id);
  },

  /* THE BUILDER QUEUE (S.buildQueue, tests/build-queue.mjs — operator,
     build 240: "When there are no free villagers and you click Send Builder,
     create a que and then when a villager is done with construction they
     check to see if there are any other buildings in the que and then they
     go to that building… If a villager is gathering a resource they don't
     check the que… The player doesn't need to see the Que… a little audio
     ding or notification when the Que has been cleared"). The player's
     works alone: a site, an upgrade or a repair whose Send builder found no
     idle hand waits here, first come first served, and only a villager who
     has just FINISHED building, upgrading or mending (Units.update's build
     branch) takes the next one. An entry stays until its work is done — a
     builder pulled off it puts it back in the line, since nobody is on it —
     and the queue emptied by finished work is said once, with a ding. In
     every save (ids; a pre-queue save backfills []). */
  needsBuilder(b) {
    return !!b && b.owner === 'P' && S.buildings.includes(b) &&
      (b.construction > 0 || b.upgrading > 0 || b.hp < b.maxhp);
  },
  queued(b) { return !!b && Array.isArray(S.buildQueue) && S.buildQueue.includes(b.id); },
  enqueue(b) {
    if (!this.needsBuilder(b)) return false;
    if (!Array.isArray(S.buildQueue)) S.buildQueue = [];
    if (!S.buildQueue.includes(b.id)) S.buildQueue.push(b.id);
    return true;
  },
  dequeue(b) {
    if (!b || !Array.isArray(S.buildQueue)) return;
    const i = S.buildQueue.indexOf(b.id);
    if (i >= 0) S.buildQueue.splice(i, 1);
  },
  // a villager who has just finished building, upgrading or mending takes
  // the first queued works nobody is on — never a gatherer, never the rival's
  serveQueue(u) {
    if (!u || u.owner !== 'P' || u.task || !Array.isArray(S.buildQueue) || !S.buildQueue.length) return false;
    if (!Units.isVillager(u) || Units.isLevied(u)) return false;
    for (const id of S.buildQueue) {
      const b = this.get(id);
      if (!this.needsBuilder(b) || this.hasWorker(b)) continue;
      if (Units.assignBuild(u, b) && u.task && u.task.type === 'build') return true;
      u.task = null;   // no road there: leave it for the next hand and try the next works
    }
    return false;
  },
  // once a sim step: works finished (or gone) leave the line; an emptied line is news
  tickQueue() {
    const q = S.buildQueue;
    if (!Array.isArray(q) || !q.length) return;
    let done = false;
    for (let i = q.length - 1; i >= 0; i--) {
      const b = this.get(q[i]);
      if (this.needsBuilder(b)) continue;
      if (b && S.buildings.includes(b)) done = true;   // finished, not razed
      q.splice(i, 1);
    }
    if (!q.length && done) {
      G.log('👷 The builder queue is done — every queued work is finished', 'note');
      if (typeof Sound !== 'undefined' && Sound.play) Sound.play('ding');
    }
  },

  maxWorkers(b) { return this.def(b.key).maxWorkers || 1; },
  // assigned = headed here or on site (caps staffing); active = on site (drives production)
  workersAssigned(b) {
    return S.units.filter(u => u.owner === 'P' && u.task && u.task.type === 'work' &&
      u.task.id === b.id).length;
  },
  // `list` (optional) is a subset of S.units already known to hold every hand
  // that could be on this works — UI.incomePerDay passes each station its own
  // group so a refresh walks the units once, not once per station. The rule
  // is this one predicate either way.
  workersActive(b, list) {
    return (list || S.units).filter(u => u.owner === 'P' && u.task && u.task.type === 'work' &&
      u.task.id === b.id && Math.hypot(u.x - b.x - 0.5, u.y - b.y - 0.5) <= 1.4).length;
  },

  /* ---- THE HALL RISES ON THE TOWN'S SHOULDERS (tests/tc-upgrade.mjs) ----
     A Town Center storey is no longer a thing you simply save up for: it must
     be EARNED by a village that has actually grown around it. Three finished
     buildings at the hall's own level buy the next one — three level-1
     buildings for Lv 2, three level-2 buildings for Lv 3 — so the hall is
     always a step BEHIND the town rather than a step in front of it.

     The requirement keys off the hall's CURRENT level (`b.level`), which is
     what makes one rule serve both tiers. It cannot deadlock: an ordinary
     building may only reach Lv 2 once the hall is Lv 2 (the Town Center gate
     just above), so the sequence is town → hall → town → hall.

     WALLS AND GATES DO NOT COUNT. They have no upgrade of their own — the
     whole curtain is raised at once from the Town Center at a village-wide
     tier — so counting them would let a line of cheap palisade sections buy
     the hall's next storey, which is precisely the shortcut this rule exists
     to close. Owner-agnostic: the rival's chief builds a town before a hall
     on the same terms. */
  TC_SUPPORT: 3,
  /* THE PROLOGUE may ask less of its halls (Scenarios.support): game 1's
     hall rises on ONE finished building, game 2's on three of any storey —
     the rule is the same rule, its numbers the scenario's */
  supportRule(tc) {
    const r = window.Scenarios && Scenarios.support ? Scenarios.support(tc) : null;
    return r || { n: this.TC_SUPPORT, lv: tc.level };
  },
  tcSupport(tc) {
    const lv = this.supportRule(tc).lv;
    return this.list(tc.owner).filter(o =>
      o.key !== 'tc' && o.key !== 'wall' && o.key !== 'gate' &&
      !(o.construction > 0) && o.level >= lv).length;
  },

  /* WHAT THE NEXT STOREY COSTS, the one answer (the check, the payment and
     every price shown ask it): the level's own price, but where the mode
     prices the PLAYER's hall itself (CFG.MODES.calm.hallCost). The rival's hall
     is always the table's. */
  upgradeCost(b) {
    const next = (this.def(b.key).levels || [])[b.level];
    if (b.key === 'tc' && b.owner === 'P') {
      const h = (CFG.MODES[S && S.mode] || {}).hallCost;
      if (next && h && h[b.level + 1]) return h[b.level + 1];
    }
    return next && next.cost;
  },
  canUpgrade(b) {
    const d = this.def(b.key);
    if (b.key === 'wall' || b.key === 'gate')
      return { ok: false, why: 'Walls upgrade together — see the Town Center' };
    if (b.level >= 3) return { ok: false, why: 'Max level' };
    const next = d.levels[b.level];
    if (!next) return { ok: false, why: 'No upgrades' };   // single-tier buildings (War Camp)
    if (b.construction || b.upgrading) return { ok: false, why: 'Busy' };
    if (b.wallUp > 0) return { ok: false, why: 'Reinforcing walls — Town Center busy' };
    if (b.key !== 'tc') {
      const tc = this.tcOf(b.owner);
      if (!tc || tc.level < b.level + 1)
        return { ok: false, why: `Needs Town Center Lv ${b.level + 1}` };
    } else if (this.tcSupport(b) < this.supportRule(b).n) {
      // the hall rises on the town's shoulders, not the other way round
      const sr = this.supportRule(b);
      return { ok: false, why: `Needs ${sr.n} building${sr.n === 1 ? '' : 's'} at Lv ${sr.lv} ` +
        `(have ${this.tcSupport(b)})` };
    }
    const res = b.owner === 'P' ? S.res : S.ai.res;
    const cost = this.upgradeCost(b);
    if (!this.canAfford(cost, res)) return { ok: false, why: 'Not enough resources', short: this.shortfall(cost, res), cost };
    return { ok: true, cost };
  },

  // upgrade time for a building going from its current level to the next. Resource
  // stations (farm/lodge/lumber/quarry) take deliberately longer to level while a
  // villager works it: DOUBLE the base time L1→L2, and DOUBLE AGAIN L2→L3.
  upgradeTime(b) {
    const d = this.def(b.key);
    let t = d.levels[b.level].time;
    if (d.needsWorker) t *= (b.level >= 2 ? 4 : 2);
    return t;
  },
  upgrade(b) {
    const c = this.canUpgrade(b);
    if (!c.ok) return false;
    if (!this.aiAct(b.owner)) return false;
    const d = this.def(b.key);
    this.pay(c.cost, b.owner === 'P' ? S.res : S.ai.res);
    // what this storey was paid for, so calling it off pays back exactly that
    // (one ordered before a price moved, in an older save, was the table's)
    if (b.owner === 'P') b.upgPaid = c.cost;
    b.upgrading = this.upgradeTime(b);
    b.upgTotal = b.upgrading;   // remembered so the progress bar knows the full span
    /* THE NEXT STOREY'S PEOPLE ARE FETCHED WHILE IT RISES (build 207): a hall
       or a sappers' camp going up a level re-dresses its people the moment it
       finishes, so their new look is asked for now, in the background — by
       the day the masons are done it is installed, and nobody turns into the
       procedural stand-in for the seconds a fetch takes. */
    if (window.Assets && Assets.loadVillagerArt && b.key === 'tc' && Assets.VILLAGER_TIER_BY_TC) {
      const t = Assets.VILLAGER_TIER_BY_TC[b.level + 1];
      if (t && Assets._wantOk && Assets._wantOk()) Assets.loadVillagerArt(b.owner, true, t);
    }
    if (window.Assets && Assets.loadSapperArt && b.key === 'sapper' && Assets._wantOk && Assets._wantOk())
      Assets.loadSapperArt(b.owner, true, Math.min(3, b.level + 1));
    if (b.owner === 'P') {
      G.noteAct();   // the player's own order (only the panel upgrades for 'P')
      /* EVERY HAND ON THE SCAFFOLD. Upgrades need a villager on site, same as
         construction — and a station's OWN crew are the obvious hands, since
         production is paused for the whole upgrade anyway (`dailyProduction`
         skips a building that's upgrading). A two-hand camp used to send one
         worker to build and leave the other standing beside it doing nothing
         at all. Now both down tools, both build — every builder on site ticks
         the works, so two hands raise it in half the time — and both go back
         to the seam the moment it's done (see finishUpgrade → resumeCrew). */
      const crew = S.units.filter(u => u.owner === 'P' && u.task &&
        u.task.type === 'work' && u.task.id === b.id);
      let hands = 0;
      for (const w of crew) {
        Units.assignBuild(w, b);        // a hand already on site "paths" nowhere — still a builder
        if (w.task && w.task.type === 'build') { w.task.resumeWork = true; hands++; }
      }
      if (hands) {
        G.log(`${d.name} upgrading to Lv ${b.level + 1} — ` +
          (hands > 1 ? `both hands down tools to build it` : 'the worker downs tools to build it'));
      } else if (this.hasWorker(b)) {
        G.log(`${d.name} upgrading to Lv ${b.level + 1}`);   // someone is already on it
      } else {
        const v = Units.nearestIdleVillager(b.x, b.y);
        if (v) Units.assignBuild(v, b);
        if (v && v.task && v.task.type === 'build') G.log(`${d.name} upgrading to Lv ${b.level + 1} — a villager heads over`);
        else G.log(`${d.name} upgrade needs a builder — tap a villager, then the building`, true);
      }
    }
    return true;
  },

  /* BACK TO THE SEAM — every hand that downed tools to raise this station
     returns to its post, up to the station's crew cap. It lives here rather
     than in the builder's own tick because with two builders only ONE of them
     crosses the finish line; the other would find the works already done and
     simply be let go. Which of them got there first shouldn't decide who keeps
     their job. Returns how many went back. */
  resumeCrew(b) {
    if (b.owner !== 'P' || !this.def(b.key).needsWorker) return 0;
    const cap = this.maxWorkers(b);
    let n = this.workersAssigned(b), back = 0;
    for (const u of S.units) {
      if (u.owner !== 'P' || !u.task || u.task.type !== 'build' || u.task.id !== b.id) continue;
      if (!u.task.resumeWork) continue;
      if (n >= cap) { u.task = null; continue; }
      u.task = { type: 'work', id: b.id }; n++; back++;
    }
    return back;
  },

  /* `byCard`: a level a CARD raised (Enlightenment, js/deckfx-growth.js) —
     the building is every bit as raised, but it scores no "upgrade finished"
     (a card's gift is not the town's feat) and says nothing per building:
     the card says it once, itself, and its own light shows each one rising. */
  finishUpgrade(b, byCard) {
    b.upgrading = 0; delete b.upgPaid;
    b.level++;
    this.resumeCrew(b);
    if (b.owner === 'P' && S.stats && !byCard) S.stats.upgrades = (S.stats.upgrades || 0) + 1;
    const lv = this.lv(b);
    b.maxhp = lv.hp; b.hp = lv.hp;
    /* THE LIVE RE-SKIN (villager tiers): a hall reaching a new level
       re-dresses its people ON THE MAP, this frame — not just new spawns.
       This is the single choke point where a Town Center's level ever
       rises, so the tier cache drops here and the new tier's sheets are
       asked for; every villager resolves the new key on its next draw
       (there is no per-unit sprite cache to invalidate — measured). */
    // (the rival's people, under the fog, are re-dressed in the background tier)
    if (b.key === 'tc') {
      if (window.R) R._vTier = null;
      if (window.Assets && Assets.loadVillagerArt) Assets.loadVillagerArt(b.owner, b.owner !== 'P');
    }
    // …and a Sappers' Camp reaching a new level re-dresses its engineers
    // the same way (the sapper tier reads the owner's best finished camp)
    if (b.key === 'sapper') {
      if (window.R) R._sTier = null;
      if (window.Assets && Assets.loadSapperArt) Assets.loadSapperArt(b.owner, b.owner !== 'P');
    }
    // the look a storey left behind is let go (nobody is drawn in it again)
    if ((b.key === 'tc' || b.key === 'sapper') && window.Assets && Assets.pruneUnitArt) Assets.pruneUnitArt();
    // a yard a storey up asks for the ranks it can now raise (Assets.wantYard, build 207)
    if (window.Assets && Assets.wantYard) Assets.wantYard(b, b.level);
    // (a card's raising charts nothing itself: the taller building's own
    // sight opens the ground on the next visibility pass, as any building's does)
    if (b.owner === 'P' && !byCard) {
      // the new level is news off the open view (a note) and is HEARD, as a
      // finished building is (tests/feedback.mjs, PX-17)
      const news = b.key !== 'wall' && b.key !== 'gate' && typeof UI !== 'undefined' && UI.inOpenBand &&
        !UI.inOpenBand(this.cx(b), this.cy(b)) ? 'note' : undefined;
      // the masons sent the tower's bows down the stairs (Lookout.tick), and
      // nothing sends them back: an empty tower shoots nothing, so it says so
      if (b.key === 'tower' && !(window.Lookout && Lookout.crew && Lookout.crew(b).length))
        this.goNews(G.log(`${this.def(b.key).name} reached Lv ${b.level}! Send archers back up — it shoots only with archers on it`, 'note'), b);
      else this.goNews(G.log(`${this.def(b.key).name} reached Lv ${b.level}!`, news), b);
      if (typeof Sound !== 'undefined' && Sound.ui) Sound.ui('complete', this.cx(b), this.cy(b));
      if (lv.vision) G.reveal(b.x, b.y, lv.vision);
    }
    // a storey raised pops into its place in gold (js/goldfx.js — a card's raising is its own act, and drops it)
    if (b.owner === 'P' && window.GoldFX && GoldFX.popBld) GoldFX.popBld(b, 'up');
    // THE PROLOGUE's goal (js/scenarios.js): a hall reaching the storey its
    // scenario asks for wins the game
    if (b.owner === 'P' && b.key === 'tc' && window.Scenarios && Scenarios.onHall) Scenarios.onHall(b);
  },

  /* training queue: entries { unit, t } (days remaining) */
  // higher-level training buildings hold a longer queue: 3 / 4 / 5
  queueCap(b) { return 2 + b.level; },
  canTrain(b, unitKey) {
    const d = this.def(b.key);
    const spec = d.train && d.train[unitKey];
    if (!spec) return { ok: false, why: '?' };
    if (b.construction) return { ok: false, why: 'Under construction' };
    if (b.upgrading) return { ok: false, why: 'Upgrading — training paused' };
    if (b.wallUp > 0) return { ok: false, why: 'Reinforcing walls — Town Center busy' };
    if (unitKey === 'villager' && b.owner === 'P' && S.plague && S.plague.until && S.day < S.plague.until)
      return { ok: false, why: `Plague — village recovering (${Math.ceil(S.plague.until - S.day)}d)` };
    if (unitKey === 'villager' && b.owner === 'P' && S.plague && S.plague.until && S.day < S.plague.until)
      return { ok: false, why: `Plague — village recovering (${Math.ceil(S.plague.until - S.day)}d)` };
    if (spec.reqLevel && b.level < spec.reqLevel) return { ok: false, why: `Needs Lv ${spec.reqLevel}` };
    if (b.queue.length >= this.queueCap(b)) return { ok: false, why: 'Queue full' };
    if (b.owner === 'P' && Units.popUsed('P') + b.queue.length >= Bld.popCap('P'))
      return { ok: false, why: 'Population cap — build houses', code: 'pop' };
    const res = b.owner === 'P' ? S.res : S.ai.res;
    // ORIGIN CARDS: the Ironhand's soldiers come cheaper
    const cost = window.Cards ? Cards.trainCost(b.owner, unitKey, spec.cost) : spec.cost;
    // the refusal carries the price and what is short of it, so the panel can
    // say it and the top bar can point at it (build 211, js/feel.js)
    if (!this.canAfford(cost, res)) return { ok: false, why: 'Not enough resources', cost, short: this.shortfall(cost, res) };
    return { ok: true, cost };
  },

  /* WHO IS BEING TRAINED, AND HOW FAR ALONG (UI.paintTraining, tests/train-progress.mjs):
     the queue's head, its share done (0..1) off the whole time it was queued
     with — an entry from an older save, or laid by hand, has none, so the
     yard's own time for that kind stands in — and whether the yard has
     stopped for its masons. Read-only: a picture of the queue, never a rule. */
  trainNow(b) {
    const q = b && b.queue && b.queue[0];
    if (!q) return null;
    const spec = ((this.def(b.key) || {}).train || {})[q.unit];
    const T = Math.max(q.T || (spec && spec.time) || 0, q.t, 1e-6);
    return { unit: q.unit, frac: Math.max(0, Math.min(1, 1 - q.t / T)), paused: !!(b.upgrading || b.wallUp > 0) };
  },

  train(b, unitKey) {
    const c = this.canTrain(b, unitKey);
    if (!c.ok) return false;
    if (!this.aiAct(b.owner)) return false;
    const spec = this.def(b.key).train[unitKey];
    this.pay(c.cost, b.owner === 'P' ? S.res : S.ai.res);
    let time = spec.time;
    if (b.owner === 'P' && S.trainDiscount > 0) {   // the cache's work songs: next 5 recruits at half time
      time *= 0.5; S.trainDiscount--;
      if (S.trainDiscount === 0) G.log('🎶 The last work song fades — training returns to its usual pace.');
    }
    b.queue.push({ unit: unitKey, t: time, T: time });   // T: the whole time, for the button's bar
    if (b.owner === 'P') G.noteAct();   // only the player's own tap trains for 'P'
    // his strips while he trains, in the background: he walks out wearing them (Assets.wantUnit, build 207)
    if (window.Assets && Assets.wantUnit) Assets.wantUnit({ kind: unitKey, owner: b.owner, x: b.x, y: b.y }, true);
    return true;
  },

  /* ================= THE HOMESTEAD (tests/homestead.mjs) =================
     A house raised BROADSIDE-ON to a farm bonds the two — the field is worked
     by the folk who sleep beside it, so it gives more, and the house holds one
     more pair of hands. Four rules, and they are the whole feature:

       BROADSIDE ONLY   the footprints must share an EDGE. A corner touch is
                        two neighbours, not one household.
       ONE TO ONE       every building is in at most one bond. No compounding:
                        ringing a farm with houses buys nothing after the first.
       OLDEST WINS      ids rise with placement, so the earliest-standing pair
                        takes the tie — "the bonus goes to the first one built".
       DERIVED          nothing is stored. The bond is computed from the board
                        every time it is asked, so a razed house, a demolished
                        farm or a loaded save can never leave a stale bonus
                        behind. What rides in the save (S.homesteads) is only
                        the memory of which bonds have already been CELEBRATED.

     Owner-agnostic, like the tower's miss chance: the rival's fields feed its
     town by the same rule. Only the celebration is the player's. */

  // do two footprints share an EDGE? (touching at a corner is not broadside)
  broadside(a, b) {
    const as = this.size(a), bs = this.size(b);
    const ax0 = a.x, ax1 = a.x + as - 1, ay0 = a.y, ay1 = a.y + as - 1;
    const bx0 = b.x, bx1 = b.x + bs - 1, by0 = b.y, by1 = b.y + bs - 1;
    const xOver = ax0 <= bx1 && bx0 <= ax1;      // columns overlap
    const yOver = ay0 <= by1 && by0 <= ay1;      // rows overlap
    if (xOver && (by0 === ay1 + 1 || ay0 === by1 + 1)) return true;   // stacked N/S
    if (yOver && (bx0 === ax1 + 1 || ax0 === bx1 + 1)) return true;   // side by side E/W
    return false;
  },

  /* every bond on the board right now: building id -> partner id, both ways.
     Deliberately NOT cached. It is a handful of houses against a handful of
     farms, and the callers (production, the pop cap, the panel) need it to be
     true THIS instant — a razed house must drop its bonus on the frame it
     falls. A cache here would buy nothing measurable and would be one more
     thing that can go stale, which is the failure this whole feature is
     written to avoid. */
  homesteadMap() {
    const houses = [], farms = [];
    for (const b of S.buildings) {
      if (!this.done(b) || b.construction > 0) continue;
      if (b.key === 'house') houses.push(b);
      else if (b.key === 'farm') farms.push(b);
    }
    const pairs = [];
    for (const h of houses) for (const f of farms)
      if (h.owner === f.owner && this.broadside(h, f))
        pairs.push({ h, f, age: Math.max(h.id, f.id) });
    // OLDEST STANDING PAIR FIRST — ids rise with placement, so the pair whose
    // newer half is oldest is the one that has stood together longest
    pairs.sort((p, q) => p.age - q.age || p.h.id - q.h.id);
    const map = {};
    for (const p of pairs) {
      if (map[p.h.id] != null || map[p.f.id] != null) continue;   // already spoken for
      map[p.h.id] = p.f.id; map[p.f.id] = p.h.id;
    }
    return map;
  },
  // `map` (optional) is a homesteadMap() the caller built a moment ago for a
  // whole pass (UI.incomePerDay asks it once per refresh, not once per farm).
  // Still derived, still never kept: the rule above holds.
  homesteadOf(b, map) {
    if (!b || (b.key !== 'house' && b.key !== 'farm')) return null;
    const id = (map || this.homesteadMap())[b.id];
    return id == null ? null : this.get(id);
  },
  isHomestead(b, map) { return !!this.homesteadOf(b, map); },
  // the bonded farm's output multiplier, and the bonded house's extra room
  homesteadMult(b, map) {
    if (b.key !== 'farm' || !this.isHomestead(b, map)) return 1;
    // ORIGIN CARDS: Hearthbond deepens the bond — additive on the base rate,
    // and gone with the bond exactly as the base bonus is (derived, never stored)
    return (CFG.HOMESTEAD.food || 1) + (window.Cards ? Cards.homeAdd(b.owner) : 0);
  },
  homesteadPop(b, map) {
    if (b.key !== 'house' || !this.isHomestead(b, map)) return 0;
    return (CFG.HOMESTEAD.pop || 0) + (window.Cards ? Cards.homePop(b.owner) : 0);
  },

  /* ================= THE ROAD IS WORTH BUILDING TO (tests/roads.mjs §10) =================
     (operator, build 153: "so that roads have value. Any building that
     touches a road gets a 10% boost… If the road disappears the bonus should
     disappear too.") A FINISHED building of the PLAYER's whose footprint
     shares an EDGE with a finished road (Roads.at — a road that only meets a
     corner leads to no door: the homestead's broadside rule) works
     CFG.ROADS.boost better, each kind in its own way, CFG.ROADS.boosts the
     whole audit: a station brings in more ('yield'), a yard trains faster
     ('pace' — the hall's villagers included), the Trading Post's caravans
     come home sooner ('trade'), a fort takes less of every blow ('guard'),
     a house holds one more ('room').

       NOT TWICE    a bonded farm keeps its homestead's share and a bonded
                    house its homestead's villager — the road adds nothing
                    over either (the operator: "shouldn't stack").
       DERIVED      asked of the board every time it is wanted and stored
                    nowhere, the homestead's rule: a road built over, dug or
                    flooded takes its bonus with it on the frame it goes,
                    and a save carries nothing new.
       THE PLAYER'S the roads are theirs (the rival builds none, js/roads.js)
                    — and a road laid up to a rival wall never strengthens it. */
  roadKind(b) {
    if (!b || b.owner !== 'P' || !this.done(b)) return null;
    if (!window.Roads || !Roads.on()) return null;
    return (CFG.ROADS.boosts || {})[b.key] || null;
  },
  // the finished road tiles beside a footprint, EDGE-ON: [{x, y, dx, dy}] —
  // (x, y) the road tile, (dx, dy) the way out of the building toward it
  roadsBeside(b) {
    const out = [], s = this.size(b);
    if (!window.Roads || !Roads.at) return out;
    for (let i = 0; i < s; i++) {
      if (Roads.at(b.x + i, b.y - 1)) out.push({ x: b.x + i, y: b.y - 1, dx: 0, dy: -1 });
      if (Roads.at(b.x + i, b.y + s)) out.push({ x: b.x + i, y: b.y + s, dx: 0, dy: 1 });
      if (Roads.at(b.x - 1, b.y + i)) out.push({ x: b.x - 1, y: b.y + i, dx: -1, dy: 0 });
      if (Roads.at(b.x + s, b.y + i)) out.push({ x: b.x + s, y: b.y + i, dx: 1, dy: 0 });
    }
    return out;
  },
  /* what a road beside it is doing for this building RIGHT NOW: its kind, or
     null. `map` (optional) is a homesteadMap() built a moment ago for a whole
     pass, as homesteadOf takes it — still derived, never kept. */
  roadBoost(b, map) {
    const k = this.roadKind(b);
    if (!k) return null;
    if ((k === 'room' || (k === 'yield' && b.key === 'farm')) && this.isHomestead(b, map)) return null;
    return this.roadsBeside(b).length ? k : null;
  },
  // the factor a road lays on one of this building's effects (1: none) — a
  // kind that is not the building's answers at once, so a blow on a farm never
  // builds the homestead map to learn that a farm has no 'guard'
  roadMult(b, kind, map) {
    if (this.roadKind(b) !== kind) return 1;
    return this.roadBoost(b, map) === kind ? (CFG.ROADS.boost || 1) : 1;
  },
  // a house's extra room on a road (0: none, or the bond's instead)
  roadPop(b, map) {
    return b && b.key === 'house' && this.roadBoost(b, map) === 'room' ? (CFG.ROADS.room || 0) : 0;
  },
  // the gold line a building's panel wears while a road works for it ('' if none)
  roadLine(b) {
    const k = this.roadBoost(b);
    return k ? this.roadWords(b.key, k, b.level) : '';
  },
  // what a road does for a kind, in the words the panel and the placement chip share
  roadWords(key, kind, level) {
    const pct = Math.round(((CFG.ROADS.boost || 1) - 1) * 100) + '%';
    if (kind === 'yield') {
      const lv = this.def(key).levels[Math.max(0, (level || 1) - 1)] || {};
      return `Road +${pct} ${Object.keys(lv.out || {})[0] || 'output'}`;
    }
    if (kind === 'pace') return `Road: trains ${pct} faster`;
    if (kind === 'trade') return `Road: caravans ${pct} faster`;
    if (kind === 'guard') return `Road: ${pct} stronger`;
    const n = CFG.ROADS.room || 0;
    return `Road +${n} villager${n === 1 ? '' : 's'}`;
  },
  /* THE SPARKLE IS EDGE-TRIGGERED, THE BONUS IS NOT (the homestead's rule
     again, with nothing remembered at all). The two moments a road starts
     working for a building are the road reaching it (Roads.finish → `tile`,
     the new road tile: every building beside it for which that tile is its
     ONLY road just gained the boost) and the building finishing beside a
     road (Bld.finish → no tile). A small gold twinkle where the road meets
     the building, nothing big; a bonus that comes back by itself (a bond
     broken, rubble healed under a road) comes back quietly. */
  roadSparkle(b, tile) {
    if (!window.R || !R.startRoadSpark || !this.roadBoost(b)) return;
    const here = this.roadsBeside(b);
    const at = tile ? here.filter(r => r.x === tile.x && r.y === tile.y) : here;
    if (!at.length || (tile && here.length !== at.length)) return;   // another road was already working here
    R.startRoadSpark(at.slice(0, 4).map(r => ({ x: r.x + 0.5 - r.dx * 0.5, y: r.y + 0.5 - r.dy * 0.5 })));
  },
  // a road tile just finished at (x, y): sparkle every building it reached
  roadArrived(x, y) {
    const seen = new Set();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const o = MapGen.onBoard(x + dx, y + dy) && this.at(x + dx, y + dy);
      if (!o || seen.has(o.id)) continue;
      seen.add(o.id);
      this.roadSparkle(o, { x, y });
    }
  },

  /* THE CELEBRATION IS EDGE-TRIGGERED, THE BONUS IS NOT. The bonus is derived
     and always current; this only spots bonds that are NEW since the last look
     so the sparks and the chime fire once, for the player, at the moment the
     second building is finished. Called from finish / removeToRuin / demolish
     — every path by which the set can change — and seeded QUIETLY on newGame
     and load, so a town that arrives already bonded does not throw confetti. */
  syncHomesteads(quiet) {
    if (!S) return;
    const map = this.homesteadMap();
    const was = S.homesteads || {};
    const now = {};
    for (const k in map) {
      const b = this.get(+k);
      if (b && b.key === 'house') now[k] = map[k];      // one entry per bond
    }
    if (!quiet) {
      for (const k in now) {
        if (was[k] === now[k]) continue;                 // this bond is not new
        const h = this.get(+k), f = this.get(now[k]);
        if (!h || !f || h.owner !== 'P') continue;       // the rival keeps its bonus, quietly
        this.celebrateHomestead(h, f);
      }
    }
    S.homesteads = now;
  },
  celebrateHomestead(h, f) {
    /* ONE burst, on the SEAM the two share — the bond is the join, not the two
       buildings, and a burst over each read as two unrelated circles. */
    if (window.R && R.startBondSpark)
      R.startBondSpark((h.x + this.size(h) / 2 + f.x + this.size(f) / 2) / 2,
                       (h.y + this.size(h) / 2 + f.y + this.size(f) / 2) / 2);
    // NOT `window.UI` — UI is a script-level const, so window.UI is undefined
    // and the chime would silently never sound (the window.G / window.Sprites
    // trap, documented in CLAUDE.md). Reference it bare, as units.js does.
    if (typeof UI !== 'undefined' && UI.cue) UI.cue('bond');
    const pct = Math.round(((CFG.HOMESTEAD.food || 1) - 1) * 100);
    G.log(`\u{1F33E} A homestead takes root — folk who sleep beside a field tend it ` +
      `like their own. +${pct}% food, and room for one more.`);
  },

  popCap(owner) {
    let cap = 0, hs = null;
    for (const b of this.list(owner)) {
      if (!this.done(b)) continue;
      cap += this.lv(b).pop || 0;
      // a house's bond, or else its road (never both) — the homestead map
      // built once for the whole count, not once a house
      if (b.key === 'house') { if (!hs) hs = this.homesteadMap(); cap += this.homesteadPop(b, hs) + this.roadPop(b, hs); }
    }
    // the Town Center sets a hard ceiling — houses only help up to it
    const tc = this.tcOf(owner);
    const ceil = tc ? CFG.TC_POP_CAP[tc.level - 1] : CFG.TC_POP_CAP[0];
    return Math.min(cap, ceil);
  },

  nearBonus(b) {
    const d = this.def(b.key);
    if (!d.near) return 1;
    const r = d.near.radius;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = b.x + dx, y = b.y + dy;
      if (MapGen.inB(x, y) && S.map.terrain[MapGen.idx(x, y)] === d.near.terrain) return d.near.mult;
    }
    return 1;
  },

  /* ---- Trading Post: any resource for any other (see CFG.TRADE) ---- */
  tradeSpec(b) { return CFG.TRADE.levels[Math.min(b.level, CFG.TRADE.levels.length) - 1]; },
  /* THE DEAL for one caravan: what it hauls out (`pay` of `payRes`) and what it
     brings back (`get` of `needRes`). Three directions, three rates — see the
     CFG.TRADE note for why `buy` is bounded by `swap`. Returns null for a pair
     that isn't a trade at all (same resource in and out, unknown resource). */
  tradeDeal(b, needRes, payRes) {
    const s = b && b.key === 'trade' && this.tradeSpec(b);
    if (!s || !needRes || !payRes || needRes === payRes) return null;
    if (CFG.TRADE.goods.indexOf(needRes) < 0 || CFG.TRADE.goods.indexOf(payRes) < 0) return null;
    // goods → gold: the old caravan, at the old poor rate
    if (needRes === 'gold') return { pay: s.input, get: Math.floor(s.input * s.gold) };
    // gold → goods: the load is the gold a full caravan of goods would earn
    if (payRes === 'gold') {
      const load = Math.max(1, Math.round(s.input * s.gold));
      return { pay: load, get: Math.floor(load * s.buy) };
    }
    // goods → goods
    return { pay: s.input, get: Math.floor(s.input / s.swap) };
  },
  // can this Trading Post send a caravan out for `needRes`, paying `payRes`?
  canTrade(b, needRes, payRes) {
    if (!b || b.key !== 'trade' || !this.done(b) || b.upgrading) return { ok: false, why: 'Not ready' };
    const deal = this.tradeDeal(b, needRes, payRes);
    if (!deal) return { ok: false, why: 'Not a trade' };
    if (b.caravan) return { ok: false, why: 'A caravan is already out' };
    const bag = b.owner === 'P' ? S.res : S.ai.res;
    if ((bag[payRes] || 0) < deal.pay) return { ok: false, why: `Needs ${deal.pay} ${payRes}` };
    return { ok: true };
  },
  // spend the load now; the goods arrive when the caravan returns (Bld.update)
  startTrade(b, needRes, payRes) {
    if (!this.canTrade(b, needRes, payRes).ok) return false;
    if (!this.aiAct(b.owner)) return false;
    const spec = this.tradeSpec(b), deal = this.tradeDeal(b, needRes, payRes);
    const bag = b.owner === 'P' ? S.res : S.ai.res;
    bag[payRes] -= deal.pay;
    b.caravan = { need: needRes, pay: payRes, cost: deal.pay, amt: deal.get, t: spec.delay, total: spec.delay };
    return true;
  },
  // what a caravan (new shape, or a legacy resource→gold one) is bringing home
  caravanHaul(c) {
    if (!c) return null;
    // legacy saves: { res, gold } — a goods-for-gold run, already paid for
    return { need: c.need || 'gold', pay: c.pay || c.res, amt: c.amt != null ? c.amt : (c.gold || 0) };
  },

  /* WHERE A FRESH UNIT STANDS, AND WHAT HAPPENS WHEN THERE IS NOWHERE
     (tests/train-spawn.mjs). A trained unit used to be dropped at the first
     open tile within THREE of the yard and, failing that, on a HARD-CODED
     `{ b.x, b.y + 1 }` that nothing ever checked — so a yard hemmed in by
     water, a wall line or its own neighbours spawned soldiers INSIDE blocked
     ground, where they stood forever and no order could move them (reported
     from a real day-100 game: a training yard against the shore).

     Two rules replace it. A spawn tile must be REALLY open — passable in the
     unit's own domain, no building on it, and with at least one passable
     neighbour, because a one-tile pocket traps a unit exactly as surely as a
     wall does. And when the whole search comes up empty NOBODY IS SPAWNED:
     the unit is held in reserve (b.hold), the player is told why in as many
     words, and the moment a tile opens the reserve walks out in the order it
     was trained. Nothing is lost and nothing is stuck — the two failure modes
     the old fallback chose between. */
  SPAWN_R: 6,

  spawnRoom(owner, dom, x, y) {
    if (!Path.passable(x, y, owner, dom) || this.at(x, y)) return false;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (Path.passable(x + ox, y + oy, owner, dom)) return true;
    return false;                       // a one-tile pocket is not open ground
  },

  /* the nearest tile to (sx, sy) a unit of `kind` may really be put down on,
     or null when there is none in reach. Shared by every spawn that stands a
     unit next to something: the training yards, the start extras and the
     Town Center's two-survivor reprieve all used to carry their own
     unchecked `|| { x, y + 1 }` fallback. */
  spawnSpotAt(owner, kind, sx, sy, r) {
    const dom = (CFG.UNITS[kind] && CFG.UNITS[kind].naval) ? 'water' : 'land';
    // a hull is launched onto water no other hull holds (Units.hullOn), while there is any in reach
    const free = dom === 'water' && MapGen.findNear(sx, sy, r || this.SPAWN_R,
      (x, y) => this.spawnRoom(owner, dom, x, y) && !Units.hullOn(x, y));
    return free || MapGen.findNear(sx, sy, r || this.SPAWN_R,
      (x, y) => this.spawnRoom(owner, dom, x, y));
  },

  /* …and where a trained unit musters: land units at the yard's DOORSTEP
     (below its footprint), hulls at the quay itself — the two starts the old
     code used, kept. */
  spawnSpot(b, kind) {
    const naval = !!(CFG.UNITS[kind] && CFG.UNITS[kind].naval);
    return this.spawnSpotAt(b.owner, kind, b.x, naval ? b.y : b.y + this.size(b));
  },

  /* THE YARD SENDS ITS FIRST SOLDIER (operator, build 152; CFG.BUILDINGS
     barracks/range `firstUnit`; tests/train-spawn.mjs). A player's Barracks
     or Archery Range finishing at level 1 puts one Defender or archer on its
     doorstep, through the same room-checked spot a trained unit takes (and
     the same reserve when there is none). Asked from Bld.finish alone, so an
     instant placement (a start package, an origin's prebuilt range), an
     upgrade and the rival's yards send nobody. It is a gift, not training:
     no price, no queue, and never counted in S.stats.trained — the deeds and
     the score count what the player ORDERED. It may stand past the
     population cap, as a card's soldier may. Returns the unit, or null when
     it waits at the gate. */
  giftFirst(b) {
    const kind = this.def(b.key).firstUnit;
    if (!kind || b.owner !== 'P' || (b.level || 1) !== 1 || !CFG.UNITS[kind]) return null;
    const spot = this.spawnSpot(b, kind);
    if (!spot) { this.holdTrained(b, { unit: kind, t: 0, gift: true }); return null; }
    return this.releaseTrained(b, kind, spot, true);
  },

  /* put a finished unit on the ground and hand it its first orders —
     `gift` (the yard's first soldier) says nothing of its own and counts as
     no training: Bld.finish has already said where it came from */
  releaseTrained(b, kind, spot, gift) {
    const nu = Units.spawn(kind, b.owner, spot.x, spot.y);
    if (b.owner === 'P' && typeof Sound !== 'undefined') Sound.play('train');
    // out of the yard he pops into existence in gold (js/goldfx.js — a picture only)
    if (b.owner === 'P' && window.GoldFX && GoldFX.popUnit) GoldFX.popUnit(nu, 'train');
    if (b.owner === 'P' && gift) { /* told by the finish line */ }
    else if (b.owner === 'P') {
      /* A UNIT READY OFF THE OPEN VIEW IS A NOTE, one a burst (tests/
         feedback.mjs, PX-17): a yard releasing three inside ten seconds says
         "Barracks: 3 defenders ready" once. The event log keeps its line a
         unit; on the view the log alone, as before. Stamps keyed on S. */
      const name = CFG.UNITS[kind].name;
      if (typeof UI === 'undefined' || !UI.inOpenBand || UI.inOpenBand(this.cx(b), this.cy(b))) G.log(`${name} ready`);
      else {
        const now = performance.now();
        if (!this._readyAt || this._readyAt.s !== S) this._readyAt = { s: S, at: new Map() };
        const r = this._readyAt.at.get(b.id);
        if (r && now - r.t < 10000) {
          r.n++;
          if (r.kind !== kind) r.kind = null;
          G.log(`${name} ready`);
          if (r.el && r.el.isConnected) r.el.remove();
          const many = r.kind ? (/man$/.test(name) ? name.slice(0, -3) + 'men' : name + 's').toLowerCase() : 'units';
          r.el = UI.toast(`${this.def(b.key).name}: ${r.n} ${many} ready`, 'note');
          this.goNews(r.el, b);
        } else { const el = G.log(`${name} ready`, 'note'); this.goNews(el, b); this._readyAt.at.set(b.id, { t: now, n: 1, kind, el }); }
      }
      if (S.stats) S.stats.trained++;
    }
    // the rival's fresh fishing boats put their nets straight out
    if (b.owner === 'A' && nu.kind === 'fishboat') {
      const fs = MapGen.findNear(b.x, b.y, 5, (x, y) => Units.canFish(x, y));
      if (fs) Units.assignFish(nu, fs.x, fs.y);
    }
    // rally point: fresh units head there and take up the work it names —
    // a tower to climb, a hull to board, a station or a site, a resource, a
    // foe's works (Units.rallyPlan, tests/rally.mjs); with no room, or an
    // order refused (a levied hand, a claimed shoal), they stand by it — a
    // rally point always MEANS "go there", and it never moves itself
    if (b.owner === 'P' && b.rally) Units.rallyTo(nu, b.rally);
    return nu;
  },

  /* nowhere to stand: the unit is BUILT and waits at the gate. `b.hold` rides
     in the save with the building; absent means none, so an older save needs
     no migration (the u.post convention). The warning is said ONCE per spell
     of being blocked — it is a standing condition, not an event, and a line
     every few seconds would bury the log it is trying to be seen in. */
  holdTrained(b, item) {
    (b.hold = b.hold || []).push(item);
    if (b.owner === 'P' && !b.holdWarn) {
      b.holdWarn = true;
      // G.log already toasts (see G.log -> UI.toast); `warn` makes it the
      // red one, since this is a thing the player has to go and fix
      G.log(`No open ground to release the ${CFG.UNITS[item.unit].name} — ` +
        `it waits at the ${this.def(b.key).name}. Clear a path beside it.`, true);
    }
  },

  /* the ground opened: the reserve walks out in the order it was trained.
     Units share tiles, so one open tile releases the whole reserve — they can
     each step off it under their own orders. */
  releaseHeld(b) {
    while (b.hold.length) {
      const item = b.hold[0];
      const spot = this.spawnSpot(b, item.unit);
      if (!spot) return;                       // still hemmed in — wait
      b.hold.shift();
      this.releaseTrained(b, item.unit, spot, !!item.gift);
      if (b.owner === 'P' && b.holdWarn && !b.hold.length)
        G.log(`The way is clear — the ${this.def(b.key).name} releases its reserve`);
    }
    b.holdWarn = false;
  },

  /* continuous updates: construction/upgrade progress + training (measured in days) */
  update(dtDays) {
    this.tickQueue();
    for (const b of S.buildings) {
      // a Trading Post caravan is out — count it down and pay out on return
      if (b.caravan) {
        // a road to the post brings its caravans home sooner (Bld.roadBoost)
        b.caravan.t -= dtDays * this.roadMult(b, 'trade');
        if (b.caravan.t <= 0) {
          const bag = b.owner === 'P' ? S.res : S.ai.res;
          const haul = this.caravanHaul(b.caravan);
          bag[haul.need] = (bag[haul.need] || 0) + haul.amt;
          if (b.owner === 'P') {
            G.log(`Caravan returns — +${haul.amt} ${this.resIcon(haul.need)} from the ${this.def(b.key).name}`);
            if (S.stats && haul.need === 'gold') S.stats.traded = (S.stats.traded || 0) + haul.amt;
          }
          b.caravan = null;
        }
      }
      if (b.construction > 0) {
        // EVERY site needs a villager builder on the ground — the rival's crews
        // no longer work off-screen. Its buildings rise under a real hammer
        // (see Units build task + AI.daily's crew dispatcher), so raiders can
        // cut the builder down and stop the work, exactly as happens to the
        // player. Ghost construction was a real fairness complaint.
        continue;
      }
      // village-wide wall reinforcement ties up the Town Center until it's done
      if (b.wallUp > 0) {
        // the masons' works are an upgrade: a card's quicker hands speed them too
        b.wallUp -= dtDays * (window.Deck && Deck.buildRate ? Deck.buildRate(b) : 1);
        if (b.wallUp <= 0) this.finishWallUpgrade(b);
      }
      // anyone finished while the ground outside was blocked waits at the gate
      // — the moment there is somewhere to stand, they come out (see holdTrained)
      if (b.hold && b.hold.length) this.releaseHeld(b);
      if (b.queue.length && !b.upgrading && !(b.wallUp > 0)) {   // level-up / wall works pause the training yard
        // a road to the yard trains it faster — soldiers, villagers, sappers, hulls (Bld.roadBoost)
        b.queue[0].t -= dtDays * this.roadMult(b, 'pace');
        if (b.queue[0].t <= 0) {
          const item = b.queue.shift();
          const spot = this.spawnSpot(b, item.unit);
          if (spot) this.releaseTrained(b, item.unit, spot);
          else this.holdTrained(b, item);
        }
      }
    }
  },

  /* once per day: passive production */
  dailyProduction(owner) {
    const res = owner === 'P' ? S.res : S.ai.res;
    const tc = this.tcOf(owner);
    const tcBoost = tc && tc.level >= 3 && this.done(tc) ? 1.1 : 1;
    let modeMult = owner === 'P' ? G.modeCfg().output : (G.modeCfg().aiOutput || 1);
    // the swallowed sun: a tribe it caught unwarned downed its tools that day
    const ec = S.eclipse && S.eclipse.cut;
    if (ec && ec.day === S.day && ec[owner]) modeMult *= CFG.ECLIPSE.workMult;
    // THE RIVAL'S WORKFORCE IS REAL NOW: its worker buildings no longer run at
    // phantom full crew — they draw hands from its LIVING villagers, one villager
    // one crew slot. Hands are dealt round-robin, one at a time across the
    // stations, so farms, camps and quarries all stay manned in proportion (a
    // human spreads their villagers the same way). Its income curve now
    // resembles a village that trains workers one at a time, and killing its
    // villagers cuts its production exactly like it cuts yours.
    let aiCrew = null;
    if (owner === 'A') {
      // a hand out on a build site isn't at a station — construction costs the
      // rival production attention exactly as it costs the player
      let pool = S.units.reduce((n, u) => n + (u.owner === 'A' && Units.isVillager(u) &&
        !(u.task && u.task.type === 'build') ? 1 : 0), 0);
      aiCrew = {};
      const stations = this.list('A').filter(b =>
        this.done(b) && !b.upgrading && this.def(b.key).needsWorker && this.lv(b).out);
      /* DEMAND-DRIVEN CREWS. Hands used to be dealt round-robin, so the town
         produced a flat mix whatever it actually needed — and a rival would sit
         on ten thousand food with an empty quarry, unable to afford the stone
         for a wall tier, a tower or a workshop. A real player moves people to
         what the town is SHORT of. Each station is scored by the shortfall of
         what it produces (counting what's being saved for), and the scarcer the
         resource the sooner it gets the next hand. Round-robin remains the
         tie-break, so a balanced town still spreads out. */
      const goal = (S.ai && S.ai.goal && S.ai.goal.cost) || {};
      const BASELINE = { food: 260, wood: 300, stone: 260, gold: 120 };
      // a PROJECTION of the stores, credited as each hand is placed, so the
      // next hand sees the town a little less short of what that one will
      // bring in — this is what spreads the crew instead of piling everyone
      // onto whichever resource happens to be lowest today
      const proj = {};
      for (const k in S.ai.res) proj[k] = S.ai.res[k] || 0;
      const shortOf = (k) => {
        const want = (BASELINE[k] || 200) + (goal[k] || 0);
        return Math.max(0, want - (proj[k] || 0)) / Math.max(1, want);   // 0 = flush, 1 = empty
      };
      const stationNeed = (b) => {
        const out = this.lv(b).out || {};
        let n = 0;
        for (const k in out) n = Math.max(n, shortOf(k));
        return n;
      };
      while (pool > 0) {
        const open = stations.filter(b => (aiCrew[b.id] || 0) < this.maxWorkers(b));
        if (!open.length) break;
        // one hand to the neediest station with room; crew size breaks ties, so
        // an empty station is manned before a second hand joins another
        open.sort((a, b2) => (stationNeed(b2) - stationNeed(a)) ||
          ((aiCrew[a.id] || 0) - (aiCrew[b2.id] || 0)));
        const pick = open[0];
        aiCrew[pick.id] = (aiCrew[pick.id] || 0) + 1;
        pool--;
        const out = this.lv(pick).out || {};   // credit a season's worth to the projection
        for (const k in out) proj[k] = (proj[k] || 0) + out[k] * 30;
      }
      /* WHO THE CHIEF PUT WHERE, kept so anything else can ask (Bld.crewOn).
         The deal is the ONLY place the rival's stations are manned, and it
         used to be computed and thrown away inside this function — which
         left every question about the rival's crews with no honest answer
         but the work TASK, and the rival holds no work tasks by design.
         Module state, re-dealt every day, never in a save (R.collapses). */
      this._aiCrew = aiCrew;
    }
    let hs = null;
    for (const b of this.list(owner)) {
      if (!this.done(b) || b.upgrading) continue;
      const out = this.lv(b).out;
      if (!out) continue;
      // worker buildings produce PER VILLAGER: stationed crew for the player,
      // dealt from the living-villager pool for the rival
      let crew = 1;
      if (this.def(b.key).needsWorker) {
        crew = owner === 'P' ? Math.min(this.workersActive(b), this.maxWorkers(b))
                             : (aiCrew[b.id] || 0);
        if (!crew) continue;
      }
      if (b.key === 'farm' && !hs) hs = this.homesteadMap();   // one map for every farm
      /* a road beside a station brings in a tenth more — never on top of a
         homestead's share (Bld.roadBoost); UI.incomePerDay and the work line
         (Units.workReport) say the same expression */
      const mult = crew * this.nearBonus(b) * tcBoost * modeMult * this.homesteadMult(b, hs) * this.roadMult(b, 'yield', hs) *
        (window.Cards ? Cards.prodMult(owner, b) : 1) *   // ORIGIN CARDS: Harvest Lord farms
        /* THE CARD SYSTEM (Deck.mult, js/deckfx.js): a timed card's richer
           (or, on the rival, poorer) work — asked per BUILDING, not folded
           into modeMult beside the eclipse cut, so a card that only reaches
           part of the town (ground near the hall) needs no second hook.
           Exactly 1 while no timed card is running. */
        (window.Deck && Deck.mult ? Deck.mult('produce', owner, b) : 1);
      for (const k in out) res[k] += out[k] * mult;
    }
    if (window.Cards) Cards.dailyExtras(owner, res);      // ORIGIN CARDS: Tradewind trickle
  },

  // remove a building and leave rubble behind (buildable like any depleted tile)
  /* `clean` is for work that was CALLED OFF rather than knocked down: the
     ground is left exactly as it was found, because nothing ever stood on it
     to leave a ruin behind. Everything else — the block cache, the homestead
     bonds, whoever was targeting it, the kept-verge repaint — is identical,
     which is the whole reason this takes a flag instead of a second copy. */
  removeToRuin(b, clean) {
    S.buildings.splice(S.buildings.indexOf(b), 1);
    this._block = null;
    if (b.key === 'house' || b.key === 'farm') this.syncHomesteads();
    const sz = this.size(b);
    let ruined = false;
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) {
      const idx = MapGen.idx(b.x + dx, b.y + dy);
      if (S.map.terrain[idx] === T.WATER) {
        // a broken dock washes away — open water again, no rubble
        R.updateTile(b.x + dx, b.y + dy);
      } else if (S.map.terrain[idx] === T.GOLDORE) {
        /* THE SEAM OUTLIVES THE MINE (tests/gold-mine.mjs). Rubble would erase
           the rarest tile on the map, so a razed mine leaves the gold exactly
           where it was — whoever holds the ground can sink a new shaft, and
           that is precisely what makes a seam worth fighting over rather than
           worth burning. */
        R.updateTile(b.x + dx, b.y + dy);
      } else if (clean) {
        R.updateTile(b.x + dx, b.y + dy);       // called off — clean ground, no rubble
      } else {
        S.map.terrain[idx] = T.RUIN;
        if (S.map.resAmount) S.map.resAmount[idx] = 0;
        G.scheduleRevert(idx);
        R.updateTile(b.x + dx, b.y + dy);
        ruined = true;
      }
    }
    // …and the building's own remains lie on that rubble (js/ruins.js — a picture only)
    if (ruined && window.Ruins && Ruins.note) Ruins.note(b);
    /* A BURNED-OUT CAMP LEAVES RUBBLE, NOT A STAMP (tests/raider-camps.mjs).
       The camp is a 1×1 building sitting in a 3×3 worn YARD (G.plantRaiderCamp
       stamps T.CAMP over the ring), and only the building's own tile became
       ruin — so a razed camp left eight tiles of trodden-earth ground behind
       with nothing standing on them. That ground has exactly ONE tile variant
       and the picker is a pure function of x,y over the variant list, so the
       leftover read as the same brown blob stamped nine times in a grid — the
       more obvious now a standing camp's compound art covers its own yard,
       which means those tiles are only ever SEEN after the burn.
       The yard now falls with the camp: T.RUIN, the game's own rubble (three
       variants — scorched earth, ash drifts, stone clusters, charred beams),
       on the ordinary ruin clock, so the ground still remembers and then
       quietly heals like every other ruin. Only the camp's OWN worn ground is
       touched: water, rock and woods keep whatever they are. */
    if (b.key === 'raidercamp' && !clean) {
      const rubble = (yx, yy) => {
        if (!MapGen.inB(yx, yy)) return;
        const yi = MapGen.idx(yx, yy);
        S.map.terrain[yi] = T.RUIN;
        if (S.map.resAmount) S.map.resAmount[yi] = 0;
        G.scheduleRevert(yi);
        R.updateTile(yx, yy);
      };
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yx = b.x + dx, yy = b.y + dy;
        if (MapGen.inB(yx, yy) && S.map.terrain[MapGen.idx(yx, yy)] === T.CAMP) rubble(yx, yy);
      }
      /* …AND THE SCAR IS NOT A SQUARE. Nine tiles of rubble is a hard brown
         rectangle in open grass — one geometric artifact traded for another.
         A little of the wreck is thrown clear, onto whatever OPEN GRASS the
         ring outside the yard offers, so the ruin ends on a ragged organic
         outline. Which tiles is HASHED off the camp's own id, never rolled:
         it costs the seeded stream nothing and a save reloads the same ruin.
         Grass only — woods, water and rock keep whatever they are. */
      const h = (b.id * 2654435761) >>> 0;
      const ring = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dy)) === 2) ring.push([dx, dy]);
      for (let k = 0; k < ring.length; k++) {
        if (((h >>> (k % 30)) & 7) !== 0) continue;              // ~1 tile in 8
        const yx = b.x + ring[k][0], yy = b.y + ring[k][1];
        if (MapGen.inB(yx, yy) && S.map.terrain[MapGen.idx(yx, yy)] === T.GRASS) rubble(yx, yy);
      }
    }
    for (const u of S.units) if (u.tBld === b.id) u.tBld = 0;
    if (UI.sel && UI.sel.type === 'bld' && UI.sel.id === b.id) UI.deselect();
    // the tended verge dies with its keeper — the kept-ground mask is derived
    // from the standing buildings, so this repaint is where the wild grass
    // grows back over the ground the building used to keep
    if (window.R && R.tameDirty) R.tameDirty(b, true);
  },

  /* ---- BURNING (tests/burn-down.mjs) — how far gone is a damaged building?
     Returns -1 (sound), or the destruction stage: 0 = first third of hp lost
     (small fires), 1 = badly hurt (big fires, scorched dark), 2 = the
     partially-DESTROYED look, fires guttering low. Purely a function of hp,
     so the fire burns until a villager's repair puts it out — the persistent
     "this needs mending" signal.
     Stage 2 is deliberately LATE: the broken-open sprite is the last thing a
     building shows before it comes down, so it waits until only RUIN_AT of
     the hp bar is left. Held at a third (as it once was) a building spent
     most of a long fight looking already ruined, and the moment it actually
     fell read as nothing happening. */
  // what a fresh construction site's hp starts at (fragile until finished) —
  // the single source of truth for place() AND burnPhase below
  siteStartHp(maxhp) { return Math.max(30, Math.round(maxhp * 0.4)); },

  burnPhase(b) {
    const max = b.maxhp || this.def(b.key).levels[b.level - 1].hp;
    // a CONSTRUCTION SITE is fragile BY DESIGN — it starts at a fraction of
    // its finished hp, and building work never raises hp (only finish() does).
    // Burn is measured against what the site was GIVEN, never against the
    // finished building's hp, or every fresh site would read as on fire.
    const base = b.construction > 0 ? this.siteStartHp(max) : max;
    const dmg = 1 - b.hp / base;
    if (dmg <= 0.02) return -1;          // a scratch (or an untouched site) doesn't smoulder
    if (dmg >= CFG.RUIN_AT) return 2;    // the last sliver of hp — broken open
    return dmg < 1 / 3 ? 0 : 1;
  },

  // is a cooling ash pile on this tile? (blocks building, never movement) —
  // and a burnt wood still smoulders for its first days (the dry summer)
  ashAt(x, y) {
    const bt = S.map && S.map.burnt && S.map.burnt[MapGen.idx(x, y)];
    if (bt != null && S.day - bt < CFG.WILDFIRE.smoulderDays) return { x, y, sz: 1, burnt: true };
    if (!S.ashes || !S.ashes.length) return null;
    for (const a of S.ashes)
      if (x >= a.x && x < a.x + a.sz && y >= a.y && y < a.y + a.sz) return a;
    return null;
  },

  /* `cause` 'fire' is THE WILDS' fire (the dry summer), not an attack: it
     burns a building down like any other, ash and all, but it rings no
     alarm, breaches no line (S.breachedP opens the positive specials),
     credits nobody's razed score, stamps no AI loss or barbarian-ease
     ledger — nobody did this, and no ledger may say somebody did.
     It RETURNS what the building actually took, which is what a hit's float
     must say (Combat.hitBuilding): THE CARD SYSTEM may halve a blow on the
     player's works (Stone Skin) or hold the player's hall at its last sliver
     (the Unbreakable Hall) — both asked here, before the one subtraction, so
     an attack and the wilds' fire meet the same rule (js/deckfx-town.js).
     With no card running the blow comes back untouched. */
  damage(b, amt, cause, by) {
    if (!this.attackable(b)) return;   // the seam's works change hands, they never come down
    const wild = cause === 'fire';
    if (b.owner === 'P' && window.Deck && Deck.bldTakes) amt = Deck.bldTakes(b, amt, cause);
    /* a road beside a wall, a gate, a tower or the War Camp makes it a tenth
       stronger: it takes 1/boost of every blow (Bld.roadBoost) — asked here,
       before the one subtraction, so the number returned (and floated by
       Combat.hitBuilding) is the number taken */
    if (b.owner === 'P') { const gd = this.roadMult(b, 'guard'); if (gd > 1) amt /= gd; }
    // a profile's rival hall may come down sooner (CFG.MODES.prologue_3.aiHallTake)
    if (b.owner === 'A' && b.key === 'tc') { const ht = (CFG.MODES[S.mode] || {}).aiHallTake; if (ht > 0) amt *= ht; }
    b.hp -= amt;
    // the bar shows the bite (R.barBite, a picture: the level the blow took it from)
    if (window.R && R.barBite) R.barBite(b, (b.hp + amt) / b.maxhp);
    // ring the rival's town alarm — idle soldiers converge (see AI.daily)
    if (b.owner === 'A' && S.ai && !wild) S.ai.alarm = { x: b.x, y: b.y, day: S.day };
    if (b.hp <= 0) {
      const name = this.def(b.key).name, owner = b.owner, key = b.key, underCon = b.construction > 0;
      // a burned-down building leaves an ASH PILE that blocks building on its
      // footprint for CFG.ASH_DAYS (tests/burn-down.mjs). Walls and gates are
      // exempt — a breached line must stay instantly mendable (the AI's
      // mendWallLine loop and the player's own repairs depend on it) — and a
      // broken dock washes into open water, leaving nothing to smoulder.
      if (key !== 'wall' && key !== 'gate' && key !== 'dock') {
        if (!S.ashes) S.ashes = [];
        S.ashes.push({ x: b.x, y: b.y, sz: this.size(key), key, lv: b.level, day: S.day });
      }
      // a tower's lookout comes down with it (js/lookout.js) — read before
      // anything leaves the list: the fall starts from the platform as drawn
      if (key === 'tower' && window.Lookout) Lookout.towerFalls(b, wild ? undefined : by);
      // a building coming down empties the sky above it (tests/wild-life.mjs)
      if (window.R && R.startle) R.startle(this.cx(b), this.cy(b), 12);
      // …and, if its kind has a collapse registered, TOPPLES on screen. Fired
      // here and not in demolish(): this is the DESTROYED path, the one the
      // player earned. Must run BEFORE removeToRuin — the collapse animation
      // is cut from the building's own sprite, and a mural tower's sprite
      // depends on the wall neighbours that are still standing right now.
      if (window.R && R.startCollapse) R.startCollapse(b);
      // …and the fall throws dust — the placement poof, reused at the other
      // end of the building's life (tests/burn-down.mjs). Not the dock: a
      // broken quay washes into open water, and dust over water reads wrong.
      if (window.R && R.startDestructPoof && key !== 'dock') R.startDestructPoof(b);
      this.removeToRuin(b);
      if (wild) {
        if (owner === 'P' || G.visibleAt(b.x, b.y)) G.log('🔥 ' + (owner === 'P' ? 'Your ' : 'The rival\'s ') + name + ' burned down in the wildfire.', owner === 'P');
        if (owner === 'P' && key === 'tc') G.end(false, 'Your Town Center burned down.', 'tc_destroyed');
        return amt;
      }
      /* the loss ledger the barbarian ease reads (G.noteWorkLost) — finished
         non-fortification works only: a razed wall section is not a town
         coming apart, and a burned work SITE never was a work */
      if ((owner === 'P' || owner === 'A') && key !== 'wall' && key !== 'gate' && !underCon)
        G.noteWorkLost(owner);
      if (owner === 'P') {
        S.breachedP = true;   // the line is broken — positive specials may now answer (G.positiveGate)
        G.log(`${name} destroyed!`, true);
        if (key === 'tc') G.end(false, 'Your Town Center was destroyed.', 'tc_destroyed');
      } else if (owner === 'A') {
        // …and the chief REMEMBERS where it lost this one (tests/wall-line.mjs):
        // twice-burned ground is never offered a third building
        // (AI is a script-level const — `window.AI` is undefined, so it is
        // referenced directly, the same trap G and Sprites carry)
        AI.noteLoss(b.x, b.y);
        G.log(`Rival ${name} destroyed!`);
        if (S.stats) S.stats.razed++;
        if (key === 'tc') G.end(true, 'You razed the rival Town Center. The valley is yours!', 'razed_rival_tc');
      } else if (owner === 'R' && key === 'raidercamp') {
        // the ground is won: no more spears raised here, and no wave musters
        // at it again (tests/raider-camps.mjs). Its band is loose from now on
        // — Combat.raiderSeek drops the post the moment the camp is gone.
        G.log(`A camp of ${G.tribeName(b.tribe)} is burned out — that ground is yours.`, true);
        if (S.stats) S.stats.razed = (S.stats.razed || 0) + 1;
      }
    }
    return amt;
  },

  demolishRefund(b) {
    const d = this.def(b.key);
    const out = {};
    if (b.key === 'wall' || b.key === 'gate') {
      // fortifications refund on their current level only (village-wide upgrades)
      for (const k in d.levels[b.level - 1].cost) {
        const back = Math.floor(d.levels[b.level - 1].cost[k] * CFG.DEMOLISH_REFUND);
        if (back) out[k] = (out[k] || 0) + back;
      }
      return out;
    }
    const paidLevels = b.level + (b.upgrading > 0 ? 1 : 0);
    for (let i = 0; i < paidLevels; i++)
      for (const k in d.levels[i].cost) {
        const back = Math.floor(d.levels[i].cost[k] * CFG.DEMOLISH_REFUND);
        if (back) out[k] = (out[k] || 0) + back;
      }
    return out;
  },

  /* ---- village-wide wall level (walls + gates upgrade together via the TC) ---- */
  forts(owner) {
    owner = owner || 'P';
    return S.buildings.filter(b => b.owner === owner && (b.key === 'wall' || b.key === 'gate'));
  },
  // the rival reinforces its whole ring a tier at once (mirrors the player's, but
  // the chief simply pays and it lands — no multi-day masons animation to track on
  // the AI's hall). Gated by the same TC-tier requirement, so it can't outrun tech.
  aiWallUpgradeCost() {
    const lv = (S.ai.wallLevel || 1), out = {};
    for (const b of this.forts('A')) {
      const cost = CFG.BUILDINGS[b.key].levels[lv].cost;
      for (const k in cost) out[k] = (out[k] || 0) + cost[k];
    }
    return out;
  },
  aiCanUpgradeWalls() {
    const lv = (S.ai.wallLevel || 1);
    if (lv >= 3) return false;
    const tc = this.tcOf('A');
    if (!tc || tc.level < lv + 1) return false;              // needs the next TC tier, like the player
    if (!this.forts('A').length) return false;
    const cost = this.aiWallUpgradeCost();
    if (!this.canAfford(cost, S.ai.res)) return false;
    return cost;
  },
  aiUpgradeWalls() {
    const cost = this.aiCanUpgradeWalls();
    if (!cost) return false;
    if (!this.aiAct('A')) return false;
    this.pay(cost, S.ai.res);
    S.ai.wallLevel = (S.ai.wallLevel || 1) + 1;
    for (const b of this.forts('A')) {
      const lv = CFG.BUILDINGS[b.key].levels[S.ai.wallLevel - 1];
      b.hp = Math.max(1, Math.round(lv.hp * (b.hp / b.maxhp)));
      b.maxhp = lv.hp;
      b.level = S.ai.wallLevel;
    }
    return true;
  },

  /* RE-FACING THE RING, SECTION BY SECTION. Upgrading the whole ring at once is
     the player's move — they pay for every section in one go. A rival that has
     ringed its town can never afford that (thirty sections of dressed stone is
     a fortune), so its wall tier never moved off sticks-and-grass all game.
     A real village re-faces its wall a stretch at a time, starting with the
     side it keeps getting hit from. Returns true if any section was re-faced. */
  aiRefaceWalls(batch) {
    const ai = S.ai, tc = this.tcOf('A');
    if (!tc) return false;
    const target = Math.min(3, tc.level);            // same tech gate as the player
    const forts = this.forts('A').filter(b => (b.level || 1) < target);
    if (!forts.length) return false;
    const hit = (ai.memory && ai.memory.hitFlank) || null;
    const cx = this.cx(tc), cy = this.cy(tc);
    // the threatened flank first, gates before plain wall (a gate is the way in)
    forts.sort((a, b) => {
      const face = (f) => hit ? -((Math.sign(f.x - cx) === hit.x ? 1 : 0) + (Math.sign(f.y - cy) === hit.y ? 1 : 0)) : 0;
      return (face(a) - face(b)) || ((b.key === 'gate' ? 1 : 0) - (a.key === 'gate' ? 1 : 0)) || ((a.level || 1) - (b.level || 1));
    });
    let done = 0;
    for (const b of forts) {
      if (done >= (batch || 4)) break;
      const nextLv = (b.level || 1) + 1;
      const cost = CFG.BUILDINGS[b.key].levels[nextLv - 1].cost;
      if (!this.canAfford(cost, ai.res)) break;
      // never re-face out of the war chest: the hall tier is what unlocks the
      // workshop, the engines and the veteran troops, and it must come first
      let raidsGoal = false;
      for (const k in cost) if (((ai.res[k] || 0) - cost[k]) < ((ai.goal && ai.goal.cost[k]) || 0)) raidsGoal = true;
      if (raidsGoal) break;
      this.pay(cost, ai.res);
      const lv = CFG.BUILDINGS[b.key].levels[nextLv - 1];
      b.hp = Math.max(1, Math.round(lv.hp * (b.hp / b.maxhp)));
      b.maxhp = lv.hp;
      b.level = nextLv;
      done++;
    }
    if (!done) return false;
    // new sections are laid at the tier the ring has actually reached
    let low = 3;
    for (const f of this.forts('A')) low = Math.min(low, f.level || 1);
    ai.wallLevel = low;
    return true;
  },
  wallUpgradeCost() {
    const nextI = (S.wallLevel || 1);          // index of next level
    const out = {};
    for (const b of this.forts()) {
      const cost = CFG.BUILDINGS[b.key].levels[nextI].cost;
      for (const k in cost) out[k] = (out[k] || 0) + cost[k];
    }
    return out;
  },
  canUpgradeWalls() {
    if ((S.wallLevel || 1) >= 3) return { ok: false, why: 'Max level' };
    const tc = this.tcOf('P');
    if (tc && tc.wallUp > 0) return { ok: false, why: 'Walls already reinforcing' };
    if (!this.forts().length) return { ok: false, why: 'No walls built' };
    if (!tc || tc.level < S.wallLevel + 1)
      return { ok: false, why: `Needs Town Center Lv ${S.wallLevel + 1}` };
    const cost = this.wallUpgradeCost();
    if (!this.canAfford(cost)) return { ok: false, why: 'Not enough resources', cost, short: this.shortfall(cost) };
    return { ok: true, cost };
  },
  // village-wide reinforcement isn't instant — the masons work for days while
  // the Town Center manages the effort (no training / no upgrades until done).
  wallUpgradeDays() {
    const i = (S.wallLevel || 1) - 1;
    return (CFG.WALL_UPGRADE_DAYS && CFG.WALL_UPGRADE_DAYS[i]) || 2;
  },
  upgradeWalls() {
    const c = this.canUpgradeWalls();
    if (!c.ok) return false;
    const tc = this.tcOf('P');
    if (!tc) return false;
    this.pay(c.cost, S.res);
    const days = this.wallUpgradeDays();
    tc.wallUp = days;
    tc.wallUpTotal = days;                       // progress bar span
    tc.wallUpTarget = (S.wallLevel || 1) + 1;    // the level being built toward
    tc.wallUpPaid = c.cost;                      // what the masons were paid (a card that finishes the works hands it back)
    G.noteAct();                                 // player-only: the hall's own panel
    G.log(`⚒ Masons set to work — every wall & gate reinforcing to Lv ${tc.wallUpTarget}. The Town Center is busy (${Math.ceil(days)}d).`);
    return true;
  },
  /* THE MASONS CAN BE CALLED OFF TOO: what they were paid comes back
     (tc.wallUpPaid; an older save that never kept the bill gets the list
     price of the tier they were raising — S.wallLevel only moves at the
     finish, so wallUpgradeCost still prices that very tier), every wall and
     gate stays at the level it stands at, and the hall is free again. */
  wallUpRefund(tc) {
    if (!tc || !(tc.wallUp > 0)) return {};
    const cost = tc.wallUpPaid || this.wallUpgradeCost(), out = {};
    for (const k in cost) if (cost[k]) out[k] = cost[k];
    return out;
  },
  cancelWallUpgrade(tc) {
    if (!tc || tc.owner !== 'P' || !(tc.wallUp > 0)) return false;
    const back = this.wallUpRefund(tc);
    for (const k in back) S.res[k] = (S.res[k] || 0) + back[k];
    tc.wallUp = 0; tc.wallUpTotal = 0; tc.wallUpTarget = 0; delete tc.wallUpPaid;
    G.log(`Wall works called off — ${this.costStr(back)} back, walls stay Lv ${S.wallLevel || 1}`);
    return true;
  },
  // `byCard`: a tier a CARD raised (Enlightenment) — no feat scored, no line said
  finishWallUpgrade(tc, byCard) {
    const target = tc.wallUpTarget || (S.wallLevel || 1) + 1;
    tc.wallUp = 0; tc.wallUpTotal = 0; tc.wallUpTarget = 0; delete tc.wallUpPaid;
    S.wallLevel = target;
    if (S.stats && !byCard) S.stats.upgrades = (S.stats.upgrades || 0) + 1;   // village-wide, still one feat
    for (const b of this.forts()) {
      const lv = CFG.BUILDINGS[b.key].levels[S.wallLevel - 1];
      b.hp = Math.max(1, Math.round(lv.hp * (b.hp / b.maxhp)));
      b.maxhp = lv.hp;
      b.level = S.wallLevel;
    }
    /* THE NEW DRAWBRIDGE STARTS UP (tests/drawbridge.mjs). Two reasons, one
       player-reported. Surprise: a deck the player never chose to lower is an
       open road into the castle the moment the tier lands. And staleness: the
       deck grid caches against _blockGen, which a mere level bump never
       moved — so a gate born with its bridge "down" drew a crossing that
       carried nobody until the winch was worked once. Born shut, the first
       lowering IS that first winch-work, through the ordinary toggle path.
       (The block grid is invalidated here regardless — a raised gate blocks
       differently, and the deck grid must re-read the new tier either way.) */
    if (S.wallLevel >= 3) {
      for (const b of this.forts())
        if (b.key === 'gate' && !b.raised && this.canDrawbridge(b)) b.raised = true;
      this._block = null;              // BEFORE the step-off, the toggle's own order —
      for (const b of this.forts())    // stepping off must read the shut gates as solid
        if (this.bridgeRaised(b)) this.stepOffFootprint(b);
    }
    if (!byCard) G.log(`⚒ Every wall and gate reinforced to Lv ${S.wallLevel}!`);
  },

  /* ---- CALLING THE WORKS OFF (tests/build-cancel.mjs) ----

     A player who laid out the wrong building, or started an upgrade they now
     need the stone for, can call it off. This is NOT demolition and does not
     share its refund rate: nothing was ever built, so nothing is lost. Every
     resource comes back IN FULL, the ground is left as clean as it was found,
     and every hand that downed tools goes back to what it was doing.

     A NEW SITE disappears. AN UPGRADE simply stops — b.level is never raised
     until finishUpgrade, so a half-done upgrade has nothing to undo and the
     building is already standing at the level it started from. */
  cancelWork(b) {
    if (!b || b.owner !== 'P') return null;
    if (b.upgrading > 0) return 'upgrade';
    if (b.construction > 0) return 'site';
    return null;
  },
  cancelRefund(b) {
    const kind = this.cancelWork(b);
    if (!kind) return {};
    const d = this.def(b.key);
    const cost = kind === 'upgrade'
      ? (b.upgPaid || (d.levels[b.level] || {}).cost || {})
      // what this site was PAID for — `{}` for a free one, and the list price
      // only for a building raised before the field existed (an older save)
      : (b.paid || (!('paid' in b) && d.levels[Math.max(0, b.level - 1)].cost) || {});
    const out = {};
    for (const k in cost) if (cost[k]) out[k] = cost[k];
    return out;
  },
  /* Everyone who came to build, sent home. The station's own crew are put
     back on the seam FIRST (resumeCrew, the same call finishUpgrade makes),
     so only the hands that came to help are left to let go. */
  releaseBuilders(b) {
    let n = 0;
    for (const u of S.units) {
      if (!u.task || u.task.type !== 'build' || u.task.id !== b.id) continue;
      u.task = null; u.path = null; u.pathI = 0; n++;
    }
    return n;
  },
  cancelBuild(b) {
    const kind = this.cancelWork(b);
    if (!kind) return false;
    const refund = this.cancelRefund(b);
    for (const k in refund) S.res[k] = (S.res[k] || 0) + refund[k];
    const name = this.def(b.key).name, back = this.costStr(refund);
    if (kind === 'upgrade') {
      b.upgrading = 0; b.upgTotal = 0; delete b.upgPaid;
      this.resumeCrew(b);
      this.releaseBuilders(b);
      G.log(`${name} upgrade called off — ${back} back, still Lv ${b.level}`);
    } else {
      this.releaseBuilders(b);
      // word of a monument travels; word that it was abandoned travels too
      if (b.key === 'wonder' && S.ai && S.ai.wonderAlarm && S.ai.wonderAlarm.id === b.id)
        S.ai.wonderAlarm = null;
      this.removeToRuin(b, true);
      G.log(`${name} site called off — ${back} back`);
    }
    return true;
  },

  demolish(b) {
    if (b.owner !== 'P' || b.key === 'tc') return false;   // the Town Center stays
    const refund = this.demolishRefund(b);
    for (const k in refund) S.res[k] += refund[k];
    const name = this.def(b.key).name;
    if (b.key === 'tower' && window.Lookout) Lookout.evict(b);   // its own hands tear it down: the bows come down first
    this.removeToRuin(b);
    G.log(`${name} demolished — recovered ${this.costStr(refund)}`);
    return true;
  },
};
