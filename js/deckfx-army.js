"use strict";
/* THE CARD SYSTEM — ARMY — everything a card summons or raises: Willing Hands, War Band, Hunter's Pack, Iron Legion, Siege Train, Black Ships, Veterans, The Legion Marches, Trebuchet Battery, Ancestors' Host (tests/deck-army.mjs).
   The contract every entry keeps is in js/deckfx.js (the engine) and
   js/deck.js (Deck.play, the one door); a card's own moment in the world
   is its `show` (R.startCardShow, js/render.js).

   Eight of the nine bring people out of the Town Center, and all eight come
   through ONE door, Deck.summon (js/deckfx.js) — the same muster Swift
   Raiders uses: really open ground, one unit to a tile, never a blade of
   Starfall's sky-iron, the card kept with its reason when there is no hall
   or no ground. What each card adds is WHO comes (the kinds and the stamps
   below) and HOW THEY ARRIVE (its show, scaled by its tier). Three of them
   bring people who are not ordinary people, and each of those is a short
   list of rules the game asks by a flag on the unit:

   THE WAR-WOLVES (u.warWolf, Hunter's Pack): a wolf owned by the player is
     the Houndmaster's guard-beast branch (Combat.acquire), which had no leash,
     never struck back and never went home. A war-wolf answers to the HALL:
     it goes for any enemy that comes within PACK.home of the Town Center
     (and within its own nose, PACK.sense), lets a runner IT CHOSE go at
     PACK.leash (u.packMark), and trots back to its own place by the hall
     (u.den — one tile per wolf) after every fight (Units.resolveAfterFight).
     Walked out past home ground by the player it obeys, and when the walk is
     done it goes home: the card says they stay near home. Struck — anywhere,
     on the player's errand too — it fights it out where it stands, and lets
     go only if the fight drags it PACK.leash from where it began (u.packFrom).
     Its march out to its den is its own walk, not an order, so a foe near
     the hall breaks it off. It is not population, eats
     nothing, scores no "greatest tribe" (game.js counts popUsed now), is no
     game (owner 'P' is never wild: no meat, no corpse, no hunting ground),
     and its own soldiers can never mistake it for a foe (same owner). The
     wild sheet is undyed, so it wears a collar of the tribe's dye, painted
     into its own frames (warWolfKey).
   THE SPECTRAL HOST (u.spectral, Ancestors' Host): fifteen Bronze Champions
     that are not people. Units.mortal() keeps them out of the census, the
     larder and the famine (popUsed, foodUpkeep, desertHungry — the cargo of
     a hull included); they take no sky-iron (they are a card's); a heal is
     paid in food and a ghost eats nothing, so the Heal button and its ring
     never offer it; they go back to the earth without fifteen red "was
     killed" toasts. Their kills are kills. A ghost still under the ground is
     not drawn, so it cannot be tapped either (R.unitHidden). When the host's days are done
     EVERY ghost fades — the ones riding a transport too, which no S.units
     pass can see (Units.despawn returns on a unit it cannot find).
   THE VETERANS (u.vet, Veterans): a base or second-rank soldier becomes its
     hall's champion OUTRIGHT (the second ranks are sidegrades — an Axeman has
     less health than the Defender it replaced — and the rival's own ADV map
     already jumps base → champion); a champion or an engine that is not a
     Catapult becomes a veteran, u.vet = 1.25: its health and its attack, and
     an engine's stone with it (combat.js reads u.vet where it reads bldAtk).
     A veteran never stacks: a second card finds it already at the top. The
     soldiers aboard a transport rise with the rest. The rank is worn for
     good: a gold pip over the head for a veteran, a steel one for a soldier
     the card raised to champion (u.ranked; drawRank). A Catapult becomes a
     Trebuchet, which had no heal price (CFG.HEAL_FOOD) — it has one now.

   NO CARD DRAWS THE RUN'S RNG: every roll here is Math.random or a hash of
   the unit's id, and Units.spawn never touches S.rngState. What a card's
   people do afterwards is the game's business. */

/* ---------------- the rules the game asks of a card's people ---------------- */
Object.assign(Deck, {
  /* THE HUNTER'S PACK: 70 health, 10 attack, FAST (a defender walks 2.4) —
     the catalog's numbers, restamped after the spawn because opts.scale
     moves health and attack together. home: how far from the hall's middle
     a foe may come before the pack goes for it; sense: how far a wolf smells
     one; leash: where a chase is let go; pace: how often an idle wolf shifts
     about its place, so a guard-pack looks like one. */
  PACK: { hp: 70, atk: 10, speed: 3.4, home: 10, sense: 7, leash: 13, pace: [4, 9] },
  // the middle of home ground: the hall, or (with no hall) the wolf's own
  // place — and for a ghost of the host, ALWAYS its own post (hostSense)
  packCentre(u) {
    if (u.spectral && u.den) return { x: u.den.x + 0.5, y: u.den.y + 0.5 };
    const tc = Bld.tcOf(u.owner);
    if (tc) return { x: Bld.cx(tc), y: Bld.cy(tc) };
    const d = u.den || { x: u.x | 0, y: u.y | 0 };
    return { x: d.x + 0.5, y: d.y + 0.5 };
  },
  // back to its own place by the hall — after a fight, or a walk out past home
  packHome(u) {
    const d = u.den || { x: u.x | 0, y: u.y | 0 };
    u.tUnit = 0; u.tBld = 0; u.packMark = false; u.packFrom = null;
    if ((u.x | 0) === d.x && (u.y | 0) === d.y) { u.task = null; u.path = null; return; }
    u.task = { type: 'move', x: d.x, y: d.y, home: true };
    if (!Units.setPath(u, d.x, d.y)) { u.task = null; u.path = null; }
  },
  /* asked by Combat.acquire for a war-wolf instead of the guard-beast branch
     (it runs every 0.4s, so it is also where an idle wolf is minded) */
  packSense(u) {
    const P = this.PACK, t = u.task;
    // a walk the PLAYER ordered is carried out to the letter; the pack's own
    // walks (home, or out of its light at the muster) may break off for a foe
    if (t && t.type === 'move' && !t.home) return;
    const h = this.packCentre(u);
    const e = Combat.nearestUnit(u.x, u.y, P.sense,
      o => Combat.hostileUnits(u, o) && !Units.isPassive(o) && Combat.canEngage(u, o) &&
        Math.hypot(o.x - h.x, o.y - h.y) <= P.home);
    // a mark the PACK chose (packMark) is leashed to home ground; a mark it
    // was handed — struck, or set on a foe by the player — is not (packLeash)
    if (e) { u.tUnit = e.id; u.task = null; u.path = null; u.packMark = true; u.packFrom = null; return; }
    if (t || Units.moving(u)) return;
    if (Math.hypot(u.x - h.x, u.y - h.y) > P.home) { this.packHome(u); return; }
    // at home, a guard-pack is never quite still: now and then a wolf shifts
    // about its own place (Math.random — never the run's rng)
    u.paceT = (u.paceT == null ? P.pace[0] : u.paceT) - 0.4;
    if (u.paceT > 0 || !u.den) return;
    u.paceT = P.pace[0] + Math.random() * (P.pace[1] - P.pace[0]);
    const d = u.den, k = (Math.random() * 8) | 0, dx = [1, -1, 0, 0, 1, -1, 1, -1][k], dy = [0, 0, 1, -1, 1, 1, -1, -1][k];
    const back = (u.x | 0) !== d.x || (u.y | 0) !== d.y;
    const tx = back ? d.x : d.x + dx, ty = back ? d.y : d.y + dy;
    if (Path.passable(tx, ty, 'P') && !Bld.at(tx, ty)) { u.task = { type: 'move', x: tx, y: ty, home: true }; if (!Units.setPath(u, tx, ty)) u.task = null; }
  },
  /* THE HOST KEEPS ITS GROUND (playtest g3: "it drifted south-west and let
     the raiders live"). A ghost of the Ancestors' Host was an ordinary
     soldier the moment its rising was done: it chased whatever came near,
     re-anchored wherever each chase ended, and a minute later the host
     stood in a field four screens off while a band burned the farms. Now
     each ghost has a POST (u.den — the place on the fan it rose on) and
     keeps the ground round it the way the war-wolves keep the hall's: any
     foe within PACK.home of the post and its own PACK.sense it goes for, a
     runner it chose is let go at PACK.leash from the post (packLeash, the
     pack's own rule through packCentre), and every fight ends with the
     ghost walking back to its post (Units.resolveAfterFight → packHome).
     The PLAYER moves the post: a ghost walked somewhere keeps THAT ground
     from then on (units.js, a walk's arrival), an ordered attack runs to the
     kill and then goes back to the post, and a stance or doctrine the player
     sets (Defend, Strike, Chaos, Siege) is the player's and takes over
     (false: the ordinary soldier's rules). Asked by Combat.acquire. */
  hostSense(u) {
    if (u.defend || u.strat) return false;
    const P = this.PACK, t = u.task;
    if (t && t.type === 'muster') return true;   // still holding its rank in the rising
    if (t && t.type === 'move' && !t.home) return true;   // a walk the player ordered, carried out
    if (t && t.type !== 'move') return false;
    const h = this.packCentre(u);
    const e = Combat.nearestUnit(u.x, u.y, P.sense,
      o => Combat.hostileUnits(u, o) && !Units.isPassive(o) && Combat.canEngage(u, o) &&
        Math.hypot(o.x - h.x, o.y - h.y) <= P.home);
    if (e) { u.tUnit = e.id; u.task = null; u.path = null; u.packMark = true; u.packFrom = null; return true; }
    if (t || Units.moving(u)) return true;
    if (Math.hypot(u.x - h.x, u.y - h.y) > 1.2) this.packHome(u);
    return true;
  },
  /* asked by Combat.update while a war-wolf holds a mark. Only a chase the
     PACK began itself (u.packMark, stamped in packSense) answers to home
     ground: it is let go at PACK.leash from the hall. A wolf STRUCK fights it
     out wherever it was struck — out on the player's errand too, where a
     home-ground leash dropped the fight on the first tick and turned the
     wolf's back to its attacker (the card says "they fight beside you") — and
     is let go only if the fight drags it PACK.leash from where it began
     (u.packFrom, so a runner can never lead it across the map). An attack the
     player ORDERED runs to the kill. Every way it ends, the wolf comes home. */
  packLeash(u, tgt) {
    if (u.task && u.task.type === 'attack') return false;
    const P = this.PACK;
    if (!u.packMark) {
      if (!u.packFrom) u.packFrom = { x: u.x, y: u.y };
      if (Math.hypot(u.x - u.packFrom.x, u.y - u.packFrom.y) <= P.leash) return false;
    } else {
      const h = this.packCentre(u);
      if (Math.hypot(u.x - h.x, u.y - h.y) <= P.leash && Math.hypot(tgt.x - h.x, tgt.y - h.y) <= P.leash + 1) return false;
    }
    this.packHome(u);
    return true;
  },

  /* THE FORMATION (playtest g2/g3/g4: "summons PILE UP and wander off
     screen"). The muster every card used to share (Deck.summon) put the
     first unit on the doorstep and the rest on the next open tiles round
     it, then marched the lot to ONE spot three tiles out: a War Band stood
     four men in one column, the battery's two trebuchets came to rest 0.14
     tiles apart (six pairs closer than 0.6), the riders and wolves settled
     4-6 tiles off half under the screen's edge, and a Legion played over a
     garrison heaped under the build bar. Now every summoned unit LANDS ON
     ITS OWN SLOT of a fan round the hall and is never marched anywhere:

       THE SIDE   the fan opens on the hall's open side — the side whose
                  slots stand on really open ground the doorstep can walk to
                  (Bld.spawnRoom, Path.reachFrom), ON THE SCREEN between the
                  bars (R.onScreen, which leaves out what the HUD covers) and
                  clear of a standing unit, with the doorstep's own south
                  side first among equals and the north (behind the hall's
                  roof) last;
       THE RANKS  arcs about the hall's middle: the foot in front — two
                  ranks when there are four or more and no bows behind them —
                  then the bows, the horse, the engines; each unit facing
                  OUTWARD (its facing set at draw-time state, R._faceMap);
       THE ROOM   a slot keeps its kind's elbow room from every other slot —
                  FAN.gap: a tile for a man or a wolf, 1.3 for a horse, 1.55
                  for an engine — so no two land within a tile and no two
                  engines within a tile and a half;
       THE HOLD   each one stands where it landed until the whole muster is
                  out and the formation has held its beat (FAN.hold after the
                  last), and then it is simply free: it stays where it
                  formed (the 'muster' task's `stay`, js/units.js).

     A pure function of the ground, the camera and the units standing — no
     RNG of any kind. When the fan runs out of good ground the rest spill to
     the next arc out, and with no arc left at all to the nearest open tiles
     round the doorstep, shared in turn, as the old muster did. */
  FAN: { r0: 2.3, arc: 1.35, gap: { foot: 1.0, bow: 1.0, horse: 1.3, engine: 1.55 }, hold: 1.2, spill: 6 },
  fanClass(kind) {
    if (kind === 'catapult' || kind === 'trebuchet' || kind === 'siegetower' || kind === 'ballista') return 'engine';
    if (kind === 'rider' || kind === 'horsearcher' || kind === 'lancer') return 'horse';
    if (CFG.UNITS[kind] && CFG.UNITS[kind].rng) return 'bow';
    return 'foot';
  },
  // the ranks, front to back: [{cls, kinds}] — the foot split in two when
  // there are enough of them and no bows to stand behind them
  fanRanks(kinds) {
    const by = { foot: [], bow: [], horse: [], engine: [] };
    for (const k of kinds) by[this.fanClass(k)].push(k);
    const ranks = [];
    if (by.foot.length >= 4 && !by.bow.length) {
      const front = Math.ceil(by.foot.length / 2);
      ranks.push({ cls: 'foot', kinds: by.foot.slice(0, front) }, { cls: 'foot', kinds: by.foot.slice(front) });
    } else if (by.foot.length) ranks.push({ cls: 'foot', kinds: by.foot });
    for (const c of ['bow', 'horse', 'engine']) if (by[c].length) ranks.push({ cls: c, kinds: by[c] });
    return ranks;
  },
  /* the plan for one side `a` (radians from due south, +x toward the east):
     every slot {kind, cls, x, y, rank, spill, on} in arrival order — the
     front rank first, each rank from its middle outwards */
  fanSide(tc, kinds, a, ctx) {
    const F = this.FAN, hx = Bld.cx(tc), hy = Bld.cy(tc), sz = Bld.size(tc), W = CFG.W;
    const north = Math.abs(a) > 2.2;
    let R = (sz / 2) * Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) + F.r0 - 1 + (north ? 1.2 : 0) + (ctx.out || 0);
    const taken = [], plan = [];
    // its kind's room from every slot laid (the larger of the two kinds': an
    // engine keeps its tile and a half from a man as well as from an engine)
    const roomOk = (x, y, gap) => taken.every(t => Math.hypot(t.x - x, t.y - y) >= Math.max(gap, t.gap) * 0.98);
    const ok = (x, y, gap) => {
      const tx = Math.floor(x), ty = Math.floor(y);
      if (!MapGen.onBoard(tx, ty) || !Bld.spawnRoom('P', 'land', tx, ty)) return false;
      if (ctx.reach && !ctx.reach[ty * W + tx]) return false;
      // never on the hall's own ground, nor tucked under its roof to the north
      if (x > tc.x - 0.45 && x < tc.x + sz + 0.45 && y > tc.y - 1.3 && y < tc.y + sz + 0.4) return false;
      // clear of whoever already stands there: their kind's room too (strict),
      // and at the least an engine's tile and a half from any engine (always)
      for (const o of ctx.stand) {
        const d = Math.hypot(o.x - x, o.y - y), big = Math.max(gap, o.gap);
        if (ctx.strict ? d < big * 0.95 : (big > 1.4 && d < big * 0.95)) return false;
      }
      return roomOk(x, y, gap);
    };
    const ranks = this.fanRanks(kinds);
    let spill = 0;
    for (let ri = 0; ri < ranks.length; ri++) {
      const rk = ranks[ri], gap = F.gap[rk.cls];
      if (ri) R += Math.max(gap, F.gap[ranks[ri - 1].cls]);
      let todo = rk.kinds.slice(), r = R, guard = 0;
      while (todo.length && guard++ < F.spill) {
        // the arc's step for this kind's room at this radius (a chord, so the
        // straight-line room is what is kept), the rank centred on the side
        const step = 2 * Math.asin(Math.min(1, gap / (2 * r)));
        const fit = Math.max(1, Math.floor((2 * F.arc) / step) + 1);
        const want = Math.min(todo.length, fit);
        // the rank's own places first, centred on the side (an even rank
        // straddles the middle), then every half-step between and beyond
        // them, nearest the middle first — so a place blocked by a tree gives
        // way to the next open spot beside it, never to a heap
        const offs = [];
        for (let k = 0; k <= fit + 1; k++) offs.push((want % 2 ? k : k + 0.5) * step);
        const more = [];
        for (let k = 0; k <= 2 * fit + 4; k++) more.push(k * step / 2);
        more.sort((p, q) => p - q);
        const cand = [];
        let lattice = 0;   // how many of the candidates are the rank's own evenly spaced places
        offs.concat(more).forEach((o, oi) => {
          if (o > F.arc + step * 0.5) return;
          for (const th of [a + o, a - o]) if (!cand.some(c => Math.abs(c - th) < 1e-6)) { cand.push(th); if (oi < offs.length) lattice = cand.length; }
        });
        const got = [], nPrim = lattice;
        for (let ci = 0; ci < cand.length && got.length < want; ci++) {
          const th = cand[ci], x = hx + Math.sin(th) * r, y = hy + Math.cos(th) * r;
          if (!ok(x, y, gap)) continue;
          taken.push({ x, y, gap });
          got.push({ x, y, th, prim: ci < nPrim });
        }
        // the rank reads left to right of its middle: middle first, then out
        got.sort((p, q) => Math.abs(p.th - a) - Math.abs(q.th - a));
        for (const s of got) {
          const kind = todo.shift();
          plan.push({ kind, cls: rk.cls, x: s.x, y: s.y, rank: ri, spill, prim: s.prim, on: !!ctx.on && ctx.on(s.x, s.y, rk.cls) });
        }
        if (todo.length) { r += gap; spill++; }
      }
      for (const kind of todo) plan.push({ kind, cls: rk.cls, x: null, y: null, rank: ri, spill: 99, on: false });
    }
    return plan;
  },
  /* is a slot's WHOLE sprite on the open screen — inside the frame by a
     margin, below the top bar, above the bottom bar (measured off the DOM,
     as the letterbox measures them: R.topReserve/bottomReserve are learned
     lazily) and clear of the minimap? R.onScreen counts a unit half off the
     edge as seen (the army banners' "slightly in frame"), which is exactly
     how the riders came to rest half cut off by the screen's edge. */
  fanView(inset) {
    if (!window.R || !R.cv || !R.cv.width || typeof document === 'undefined') return null;
    const vw = R.viewW(), vh = R.viewH(), rect = id => {
      const el = document.getElementById(id);
      if (!el || el.offsetParent === null || !el.offsetWidth) return null;
      return el.getBoundingClientRect();
    };
    const tb = rect('topbar'), bb = rect('bottombar'), mm = rect('miniWrap');
    let top = Math.max(tb ? tb.bottom : 0, R.topReserve || 0), bot = Math.min(bb ? bb.top : vh, vh - (R.bottomReserve || 0));
    // a cinema cut's bars come in over the open frame (armyFx.CINEMA): its
    // people are stood inside them
    if (inset) { const cut = Math.round((bot - top) * inset); top += cut; bot -= cut; }
    return { vw, vh, top, bot, mm };
  },
  fanOnScreen(V, x, y, cls) {
    const TL = CFG.TILE, z = R.cam.z, B = cls === 'engine' || cls === 'horse' ? 48 : 32, m = 6;
    // the drawn box (R.frameTop): its bottom SPRITE_LIFT above the tile's middle line
    const sx = (x * TL - R.cam.x) * z, foot = (y * TL + TL / 2 - CFG.SPRITE_LIFT - R.cam.y) * z, top = foot - B * z, hw = B * z / 2;
    if (sx - hw < m || sx + hw > V.vw - m || top < V.top + m || foot > V.bot - m) return false;
    if (V.mm && sx + hw > V.mm.left && sx - hw < V.mm.right && top < V.mm.bottom && foot > V.mm.top) return false;
    return true;
  },
  // the whole plan: the best side, scored on what the player will see
  fanPlan(tc, first, kinds, inset) {
    const reach = Path.reachFrom([first]);
    const stand = S.units.filter(o => !Units.isNaval(o)).map(o => ({ x: o.x, y: o.y, gap: this.FAN.gap[this.fanClass(o.kind)] }));
    const V = this.fanView(inset), scr = V ? (x, y, cls) => this.fanOnScreen(V, x, y, cls) : null;
    /* every side, and each a rank or two further out (a garrison already
       standing at the door: the fan forms in front of it, never threaded
       through it), scored: a slot on the open screen counts most, then a slot
       at all, then a slot on its rank's own evenly spaced place; a slot pushed
       out an arc, a side away from the doorstep and the far reach cost */
    let best = null;
    for (const strict of [true, false]) {
      for (const out of [0, 1, 2]) for (const a of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, 3 * Math.PI / 4, -3 * Math.PI / 4, Math.PI]) {
        const plan = this.fanSide(tc, kinds, a, { reach, stand, strict, on: scr, out });
        let sc = -Math.abs(a) * 0.35 - (Math.abs(a) > 2.2 ? 1.5 : 0) - out * 0.25 * plan.length;
        for (const s of plan) sc += s.x == null ? -6 : (s.on ? 3 : 0) + 1 + (s.prim ? 0.5 : 0) - Math.min(3, s.spill) * 0.6;
        if (!best || sc > best.sc + 1e-9) best = { sc, plan, a };
      }
      if (best && best.plan.every(s => s.x != null)) break;
    }
    // with no arc left at all: the nearest open tiles round the doorstep,
    // shared in turn when there are too few (the old muster's last word)
    const plan = best.plan, W = CFG.W, used = new Set(), spots = [];
    for (const s of plan) if (s.x != null) {
      const k = Math.floor(s.y) * W + Math.floor(s.x);
      if (!used.has(k)) { used.add(k); spots.push({ x: Math.floor(s.x), y: Math.floor(s.y) }); }
    }
    let turn = 0;
    for (const s of plan) {
      if (s.x != null) continue;
      const f = MapGen.findNear(first.x, first.y, Bld.SPAWN_R,
        (x, y) => !used.has(y * W + x) && (!reach || !!reach[y * W + x]) && Bld.spawnRoom('P', 'land', x, y));
      const t = f || (spots.length ? spots[turn++ % spots.length] : first);
      if (f) { used.add(f.y * W + f.x); spots.push(f); }
      s.x = t.x + 0.5; s.y = t.y + 0.5;
    }
    plan.side = best.a;
    return plan;
  },
  /* THE MUSTER ON THE FAN: every army card that brings people out of the
     hall (Swift Raiders too) comes through here. The refusals are the old
     muster's own (Deck.summonDoor): no hall, or no open ground beside it, and
     the card is kept in as many words. Units.spawn's card opt keeps the
     origin card's stamps and refuses Starfall's sky-iron, exactly as before.
     `opts`: stamp(u, i) as before; stagger (ms) between ARRIVALS; tone (the
     tier's light); hold (s) after the last arrival before they are free;
     beam: false — the card draws its own arrival (the host rises out of the
     ground); dust: false — no landing dust (the wolves). Returns the units in
     arrival order with each one's arrival beat (`at`, seconds after the play)
     and the moment the hold lets go (`free`). */
  summonFan(list, opts) {
    opts = opts || {};
    const kinds = [];
    for (const g of list) for (let k = 0; k < g.n; k++) kinds.push(g.kind);
    const d = this.summonDoor(kinds[0]);
    if (d.why) return { ok: false, why: d.why };
    const { tc, first } = d, cine = opts.cinema && window.R && R.centerOn && R.cv;
    /* A CINEMA CUT FRAMES ITS SCENE (the Imperial acts): the side is chosen
       with the hall in the middle of the view — no side favoured for where
       the player happened to be looking — inside the bars, and the camera
       then cuts to the hall and the formation together as the bars come in */
    if (cine) R.centerOn(Bld.cx(tc), Bld.cy(tc));
    const plan = this.fanPlan(tc, first, kinds, opts.cinema ? this.armyFx.CINEMA.bar : 0);
    if (cine && plan.length) {
      const sz = Bld.size(tc);
      let x0 = tc.x, x1 = tc.x + sz, y0 = tc.y - 0.5, y1 = tc.y + sz;
      for (const s of plan) { x0 = Math.min(x0, s.x - 0.5); x1 = Math.max(x1, s.x + 0.5); y0 = Math.min(y0, s.y - 1); y1 = Math.max(y1, s.y + 0.5); }
      R.centerOn((x0 + x1) / 2, (y0 + y1) / 2);
    }
    // a wheel ends on a tile's middle (a path's last step): its riders' slots
    // are stood there first, when every one has a tile of its own
    if (opts.wheel && new Set(plan.map(s => Math.floor(s.x) + ',' + Math.floor(s.y))).size === plan.length)
      for (const s of plan) { s.x = Math.floor(s.x) + 0.5; s.y = Math.floor(s.y) + 0.5; }
    // the first lands only once its beam has fallen (BEAM_T.drop)
    const hx = Bld.cx(tc), hy = Bld.cy(tc), stag = (opts.stagger || 0) / 1000,
      lead = opts.lead != null ? opts.lead : (opts.beam === false ? 0 : Deck.armyFx.BEAM_T.drop);
    const units = [], at = [];
    plan.forEach((sl, i) => {
      const u = Units.spawn(sl.kind, 'P', Math.floor(sl.x), Math.floor(sl.y), { card: true });
      u.x = sl.x; u.y = sl.y; u.anchor = { x: sl.x, y: sl.y };
      if (opts.stamp) opts.stamp(u, i);
      // facing OUTWARD from the hall, held until it really moves
      if (window.R && R._faceMap) {
        const oct = ((Math.round(Math.atan2(sl.y - hy, sl.x - hx) / (Math.PI / 4)) % 8) + 8) % 8;
        R._faceMap.set(u, { x: u.x, y: u.y, dir: R.FACE8[oct] });
      }
      units.push(u); at.push(lead + i * stag);
    });
    const free = (at.length ? at[at.length - 1] : 0) + (opts.hold != null ? opts.hold : this.FAN.hold);
    // a WHEEL (Swift Raiders): once the last is down they gallop once round
    // the hall together and pull up on their places — all of them or none
    const wheel = opts.wheel ? this.fanWheel(tc, units, at, opts.wheel) : null;
    units.forEach((u, i) => {
      u.task = wheel ? wheel[i] : { type: 'muster', x: Math.floor(u.x), y: Math.floor(u.y), wait: free, stay: true };
      u.path = null; u.pathI = 0;
      // unseen until its beam lands (the card's show draws the beam itself)
      if (window.R && opts.beam !== false && R.startSummon) R.startSummon(u.x, u.y, at[i] * 1000, u.id, 'none');
      // …and lands in its own dust: soft billows of the earth rolling out from
      // under its feet at the device's own resolution (R.startCardDust —
      // never the place-poof's pixel dust, the operator's ruling)
      if (window.R && R.startCardDust && opts.dust !== false && i < 12)
        R.startCardDust(u.x, u.y, { delay: at[i] * 1000, scale: ({ engine: 1, horse: 0.9 })[this.fanClass(u.kind)] || 0.7 });
    });
    return { ok: true, units, at, free, wheel: !!wheel, go: wheel ? wheel.go : null, tc, first, side: plan.side, x: hx, y: hy };
  },
  /* THE WHEEL (Swift Raiders, playtest g2 #8 / judge g2): the riders used to
     ride straight out to a muster four tiles off and park half under the
     screen's edge. Now they land on their places, and the moment the last is
     down they BURST OUT together and wheel ONCE round the hall at a gallop
     (the task's `gallop`, a multiple of their own pace read by followPath)
     — a carousel, each from its own place round the whole ring and back to
     it — and pull up there. A rider's place is its slot's own tile (a path
     ends on a tile's middle), so the slots are first stood on their tiles'
     middles; a ring the town has built across (more than a short detour
     round a hut), or two riders whose slots share a tile, and nobody wheels:
     they hold on the fan like every other card's people. Returns one
     'muster' task per rider (its `via` the ring, sim state that rides a
     save), or null. */
  WHEEL: { gallop: 2.2, delay: 0.15, steps: 28, detour: 6 },
  fanWheel(tc, units, at, o) {
    const Wh = Object.assign({}, this.WHEEL, o === true ? {} : o), hx = Bld.cx(tc), hy = Bld.cy(tc);
    const tiles = new Set();
    for (const u of units) { const k = Math.floor(u.x) + ',' + Math.floor(u.y); if (tiles.has(k)) return null; tiles.add(k); }
    if (!units.every(u => u.x % 1 === 0.5 && u.y % 1 === 0.5)) return null;   // stood on their tiles' middles (summonFan)
    const go = (at.length ? at[at.length - 1] : 0) + Wh.delay, out = [];
    // the ring clears the hall's corners by a good tile, whatever the slot
    const rMin = Bld.size(tc) / 2 * Math.SQRT2 + 1.1;
    for (const u of units) {
      const slot = { x: Math.floor(u.x), y: Math.floor(u.y) };
      const via = this.wheelPath(tc, slot, Math.max(rMin, Math.hypot(slot.x + 0.5 - hx, slot.y + 0.5 - hy)), Wh);
      if (!via) return null;
      out.push({ type: 'muster', x: slot.x, y: slot.y, wait: go, via, gallop: Wh.gallop });
    }
    out.go = go;
    return out;
  },
  // once round the hall at radius R from `from` back to it, as tile waypoints
  // (Path.find stitches each step round anything standing on the ring)
  wheelPath(tc, from, R, Wh) {
    const hx = Bld.cx(tc), hy = Bld.cy(tc), out = [];
    const a0 = Math.atan2(from.x + 0.5 - hx, from.y + 0.5 - hy);
    let cur = { x: from.x, y: from.y };
    const leg = (tx, ty) => {
      const seg = Path.find(cur.x, cur.y, tx, ty, 'P', 'land');
      if (!seg || !seg.length || seg.length > Wh.detour) return false;
      const end = seg[seg.length - 1];
      if (end.x !== tx || end.y !== ty) return false;
      out.push(...seg); cur = { x: tx, y: ty };
      return true;
    };
    for (let k = 1; k < Wh.steps; k++) {
      const a = a0 - 2 * Math.PI * k / Wh.steps;   // round the hall the sun's way, as the screen sees it
      const tx = Math.floor(hx + Math.sin(a) * R), ty = Math.floor(hy + Math.cos(a) * R);
      if (tx === cur.x && ty === cur.y) continue;
      if (!Path.passable(tx, ty, 'P') || Bld.at(tx, ty)) continue;   // a tree on the ring: ride round it
      if (!leg(tx, ty)) return null;
    }
    if ((cur.x !== from.x || cur.y !== from.y) && !leg(from.x, from.y)) return null;
    return out.length >= Wh.steps / 2 ? out : null;
  },

  /* THE VETERANS */
  VET: 1.25,
  RANK: { defender: 'elite', axeman: 'elite', archer: 'marksman', longbow: 'marksman',
          rider: 'lancer', horsearcher: 'lancer', catapult: 'trebuchet' },
  // every land soldier the player has — the ones riding a hull included
  // ({u, hull}: a soldier below deck is in its transport's cargo, never in S.units).
  // A REAL soldier: the Ancestors' Host's ghosts (u.spectral, Bronze
  // Champions — military by kind) are another card's summons for six days
  // and never rise a rank, nor does a war-wolf; the count Veterans reports
  // is the soldiers it really raised
  landSoldiers() {
    const out = [];
    const real = u => Units.isMilitary(u) && !Units.isNaval(u) && !u.spectral && !u.warWolf;
    for (const u of S.units) {
      if (u.owner !== 'P') continue;
      if (real(u)) out.push({ u, hull: null });
      if (u.cargo && u.cargo.length) for (const c of u.cargo) if (real(c)) out.push({ u: c, hull: u });
    }
    return out;
  },
  /* the new rank's stamps, exactly as Units.spawn would have stamped a fresh
     one — the origin card's Ironhand toughness and Horselord's saddle — the
     health kept in proportion, the sky-iron it already carried kept */
  promote(u, to) {
    const base = CFG.UNITS[to], frac = u.maxhp > 0 ? u.hp / u.maxhp : 1;
    const probe = { kind: to, owner: u.owner, hp: base.hp, maxhp: base.hp, atk: base.atk, def: base.def, speed: base.speed };
    if (window.Cards && Cards.onSpawn) Cards.onSpawn(probe);
    u.kind = to;
    u.ranked = 1;   // raised by the card: one chevron, for good (drawRank)
    u.maxhp = probe.maxhp; u.hp = Math.max(1, Math.round(frac * u.maxhp));
    u.atk = probe.atk + (u.skyIron ? 1 : 0);
    u.def = probe.def; u.speed = probe.speed;
    // a veteran of the field's standing was of the rank he left (Units.isVeteran)
    if (typeof Units !== 'undefined' && Units.clearVeteran) Units.clearVeteran(u);
  },
  veteran(u) {
    // the card's veteran REPLACES a veteran of the field's standing: never both
    if (typeof Units !== 'undefined' && Units.unVeteran) Units.unVeteran(u);
    const frac = u.maxhp > 0 ? u.hp / u.maxhp : 1;
    u.vet = this.VET;
    u.maxhp = Math.round(u.maxhp * this.VET); u.hp = Math.max(1, Math.round(frac * u.maxhp));
    u.atk = u.atk * this.VET;
  },

  /* NAMES AND HINTS for the panel (ui.js) and the casualty line (units.js) */
  unitName(u) {
    if (!u) return null;
    if (u.warWolf) return 'War-wolf';
    if (u.spectral) return 'Spectral ' + CFG.UNITS[u.kind].name;
    if (u.vet) return 'Veteran ' + CFG.UNITS[u.kind].name;
    return null;
  },
  unitHint(u) {
    if (!u || u.owner !== 'P') return null;
    if (u.warWolf) return 'Your war-wolf. It keeps the ground round your Town Center: any enemy that comes near, it goes for, and it trots home after the fight. It needs no roof and eats nothing. Tap an enemy to set it on them.';
    if (u.spectral) return 'One of your ancestors, back for one more fight. It eats nothing, needs no roof and cannot be healed — and when the host’s days are done, it fades.';
    return null;
  },

  /* THE LOOK of a card's people, drawn in R's unit pass in place of the plain
     sprite (render.js). Cheap by construction: one or two drawImage calls
     and a handful of 2px squares; the tinted frame is R.tintOf's cache. */
  drawUnit(g, u, img, x, y, D) {
    if (this._swingUntil) img = this.swingFrame(u) || img;   // an engine set down swings its arm once
    // gold for a veteran, the card's or the field's (Units.isVeteran); steel for a raised champion
    const rank = u.vet || (u.vetOf && typeof Units !== 'undefined' && Units.isVeteran && Units.isVeteran(u)) ? 2 : u.ranked ? 1 : 0;
    if (u.spectral) { this.drawGhost(g, u, img, x, y, D); if (rank) this.drawRank(g, x, y, D, rank, img); return; }
    g.drawImage(img, x, y, D, D);   // (a war-wolf's collar is in its frames: warWolfKey)
    // (a rank the Veterans wave has not reached yet is not worn yet)
    if (rank && !(this._rankAt && this._rankAt.get(u.id) > performance.now())) this.drawRank(g, x, y, D, rank, img);
  },
  _rankAt: null,   // render state: unit id → when its rank lands (performance.now ms)
  /* THE ARM SWINGS ONCE AS IT LANDS (Trebuchet Battery, Siege Train — judge
     g3: "there is no sense of weight"): an engine set down by a card plays
     its own loosing strip (the fight sheet: the counterweight drops, the arm
     whips over) once through, from its first frame, at the unit pass's own
     draw (R's unit pass hands every unit to drawUnit while one is swinging).
     Render state only — a WeakMap keyed by the unit and a count that keeps
     the unit pass's fast path free the rest of the time; never in a save;
     the tap hits the same box (the strip's frames are the walk's size). */
  _swing: new WeakMap(), _swingUntil: 0, SWING_MS: 1100,
  swingAt(u, ms) {
    const t0 = performance.now(), d = ms || this.SWING_MS;
    this._swing.set(u, { t0, ms: d });
    this._swingUntil = Math.max(this._swingUntil, t0 + d);
  },
  // is any engine mid-swing? (the unit pass's one cheap question)
  swinging() { return this._swingUntil > performance.now(); },
  swingFrame(u) {
    const sw = this._swing.get(u);
    if (!sw) return null;
    const el = performance.now() - sw.t0;
    if (el >= sw.ms) { this._swing.delete(u); return null; }
    const ua = window.Assets && Assets.unitArt && (Assets.unitArt[R.unitArtKey(u)] || Assets.unitArt[u.kind]);
    const d = ua && ua.dirs && ua.dirs[R.unitFacing(u)], fr = d && d.fight;
    if (!fr || !fr.length) return null;
    return fr[Math.min(fr.length - 1, Math.floor(el / sw.ms * fr.length))];
  },
  // the player's tribe's dye ({body, accent}), as its tunics wear it
  dyeOf() { return (Sprites.tunicCol || {})[G.tunicOf('P')] || { body: '#3f6d99', accent: '#2c4e70' }; },
  /* THE WAR-WOLF WEARS THE TRIBE'S COLLAR (judge g3: "cyan dots on the
     ground"; the first cut put a dotted ring of dye at its feet, which read
     as a selection marker and pointed at nothing). The collar is ON the
     wolf: a three-pixel band of the tribe's dye — lit, the dye, its shade —
     across the neck, painted into the wolf's own frames on its own pixels
     (source-atop: nothing is drawn where the wolf is not), once per strip,
     cached under its own unitArt key ('wolf-war-<tunic>' — the tunic rides
     in the key, R.unitArtKey's staleness armour) exactly the way
     R.paleWolfKey derives the pale coat. Nothing is authored.
     WHERE THE NECK IS, per view: the collar's middle, its line and its
     length are set on walk frame 0 (COLLAR, in that frame's 64px space),
     and every other frame of every pose finds its own — in a side or
     three-quarter view the head LEADS (the snout is the silhouette's
     extreme along `l`, in its upper 60%, so a striding paw never stands in
     for it — and that holds through a lunge or a leap), and the collar
     keeps its walk-frame offset from the snout; face-on and from behind
     nothing leads, so the head patch `p` is tracked from frame to frame. A
     strip the page may not read (a file:// page taints its canvases) keeps
     the walk frame's anchor for every frame — the collar still sits on the
     neck, if a pixel or two adrift in a leap. */
  COLLAR: {
    s:  { p: [12, 25, 22, 22], c: [23, 45], a: 0, n: 12 },
    n:  { p: [28, 19, 22, 18], c: [39, 34], a: 0, n: 12 },
    se: { l: [1, 0.35], c: [41, 37], a: 80, n: 10 },
    e:  { l: [1, 0], c: [50, 35], a: 90, n: 9 },
    ne: { l: [1, -0.5], c: [51, 30], a: 70, n: 8 },
    nw: { l: [-1, -0.5], c: [34, 36], a: 12, n: 11 },
    w:  { l: [-1, 0], c: [25, 36], a: 90, n: 11 },
    sw: { l: [-1, 0.35], c: [27, 38], a: 100, n: 11 },
  },
  warWolfKey() {
    const src = window.Assets && Assets.unitArt && Assets.unitArt.wolf;
    if (!src || !src.dirs) return 'wolf';
    const tun = G.tunicOf('P'), key = 'wolf-war-' + tun;
    const dst = Assets.unitArt[key] || (Assets.unitArt[key] = { dirs: {} });
    for (const dir in src.dirs) {
      const A = this.COLLAR[dir], sd = src.dirs[dir], w0 = sd.walk && sd.walk[0];
      const d = dst.dirs[dir] || (dst.dirs[dir] = {});
      const stale = Object.keys(sd).filter(pose => !(d[pose] && d[pose]._of === sd[pose]));
      if (!stale.length) continue;
      for (const pose of stale) {
        // no anchor for this view (or no walk to set it on): the plain frames
        if (!A || !w0) { d[pose] = sd[pose].slice(); d[pose]._of = sd[pose]; continue; }
        d[pose] = this.collarStrip(sd[pose], w0, A);
        d[pose]._of = sd[pose];
      }
    }
    return key;
  },
  collarStrip(frames, w0, A) {
    const dye = this.dyeOf(), hex = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16) || 0);
    const body = hex(dye.body), acc = hex(dye.accent), lit = body.map(v => Math.min(255, v + 24));
    const css = c => 'rgb(' + c.join(',') + ')';
    const read = fr => {
      try {
        const c = document.createElement('canvas'); c.width = fr.width; c.height = fr.height;
        const q = c.getContext('2d'); q.drawImage(fr, 0, 0);
        return q.getImageData(0, 0, c.width, c.height);
      } catch (e) { return null; }   // a tainted strip: the walk frame's anchor stands
    };
    const T = read(w0);
    const E0 = T && A.l ? this.snout(T, A.l) : null;
    let tmpl = null;
    if (T && A.p) {
      const [px, py, pw, ph] = A.p; tmpl = [];
      for (let y = py; y < py + ph; y++) for (let x = px; x < px + pw; x++) {
        const i = (y * T.width + x) * 4; tmpl.push([x, y, T.data[i + 3] > 128, (T.data[i] + T.data[i + 1] + T.data[i + 2]) / 3]);
      }
    }
    let sx = 0, sy = 0;
    return frames.map((fr, k) => {
      const W = fr.width, H = fr.height, ox = (W - 64) / 2, oy = H - 64;
      const im = (E0 || tmpl) ? read(fr) : null;
      if (im && E0) {
        // the head leads: the collar keeps its walk-frame offset from the snout
        const E = this.snout(im, A.l);
        if (E) { sx = Math.round(E[0] - E0[0] - ox); sy = Math.round(E[1] - E0[1] - oy); }
      } else if (im && tmpl) {
        // face-on and from behind: the head patch's best match near the last frame's
        const P = im.data, R0 = k === 0 ? 8 : 6;
        let best = 1e9, bx = sx, by = sy;
        for (let dy = sy - R0; dy <= sy + R0; dy++) for (let dx = sx - R0; dx <= sx + R0; dx++) {
          let e = (Math.abs(dx - sx) + Math.abs(dy - sy)) * 0.05;
          for (const [x, y, on, v] of tmpl) {
            const X = x + ox + dx, Y = y + oy + dy, i = (Y * W + X) * 4;
            const on2 = X >= 0 && Y >= 0 && X < W && Y < H && P[i + 3] > 128;
            if (on !== on2) e += 2; else if (on) e += Math.abs(v - (P[i] + P[i + 1] + P[i + 2]) / 3) / 48;
          }
          if (e < best) { best = e; bx = dx; by = dy; }
        }
        sx = bx; sy = by;
      }
      // the band, laid on the wolf's own pixels (source-atop: no read needed)
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const q = c.getContext('2d'); q.imageSmoothingEnabled = false;
      q.drawImage(fr, 0, 0);
      q.globalCompositeOperation = 'source-atop';
      const th = A.a * Math.PI / 180, ux = Math.cos(th), uy = Math.sin(th), vx = -uy, vy = ux;
      const cx = A.c[0] + ox + sx, cy = A.c[1] + oy + sy, done = new Set();
      for (let s = 2; s >= 0; s--) {
        q.fillStyle = css(s === 0 ? lit : s === 1 ? body : acc);
        for (let t = -A.n / 2; t <= A.n / 2; t += 0.5) {
          const x = Math.round(cx + ux * t + vx * (s - 1)), y = Math.round(cy + uy * t + vy * (s - 1)), id = y * W + x;
          if (done.has(id)) continue;
          done.add(id); q.fillRect(x, y, 1, 1);
        }
      }
      return c;
    });
  },
  // the snout: the opaque pixels within 3 of the silhouette's extreme along
  // `l`, in its upper 60% (a striding paw never stands in for the head)
  snout(im, l) {
    const W = im.width, H = im.height, P = im.data;
    let y0 = H, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (P[(y * W + x) * 4 + 3] > 128) { if (y < y0) y0 = y; y1 = y; }
    if (y1 < 0) return null;
    const yMax = y0 + (y1 - y0) * 0.6, pts = [];
    let best = -1e9;
    for (let y = y0; y <= yMax; y++) for (let x = 0; x < W; x++) if (P[(y * W + x) * 4 + 3] > 128) { const dd = x * l[0] + y * l[1]; pts.push([x, y, dd]); if (dd > best) best = dd; }
    let ax = 0, ay = 0, n = 0;
    for (const [x, y, dd] of pts) if (dd >= best - 3) { ax += x; ay += y; n++; }
    return n ? [ax / n, ay / n] : null;
  },
  /* THE RANK A CARD GAVE, WORN FOR GOOD (judge g3: "the promoted army
     looks identical in a crowd" — the first cut's two one-pixel chevrons sat
     inside the helmet and read as nothing). A PIP over the head: a hard
     diamond with a dark rim, gold for a veteran, steel for a soldier the card
     raised to its hall's champion — set on the frame's own head (headTop:
     its first opaque row, measured once per frame) so it rides the walk and
     the stride, a world pixel's gap above the hair. `bright`: the frame its
     rank lands, the diamond white-hot (the Veterans show lays its glint of
     light over the middle this answers). */
  // the pip is the game's own painter (R.rankPip, js/render.js): the field's
  // veterans wear it too, so it moved there in build 209 — these stay as doors
  headTop(img) { return R.headTop(img); },
  drawRank(g, x, y, D, n, img, bright) { return R.rankPip(g, x, y, D, n, img, bright); },
  /* A SOLDIER LIT ON HIS OWN PIXELS (Veterans): the frame drawn on an
     offscreen canvas and the light laid over it source-atop, so it covers
     exactly what he is and nothing round him — every alpha of the frame
     kept — at a step of strength `a` (a wash with his detail still under
     it). Cached per frame, colour and step (the R.tintOf pattern). */
  _flashC: new WeakMap(),
  flashOf(img, col, a) {
    let e = this._flashC.get(img);
    if (!e) { e = {}; this._flashC.set(img, e); }
    const k = col + a;
    if (e[k]) return e[k];
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const q = c.getContext('2d');
    q.imageSmoothingEnabled = false;
    q.drawImage(img, 0, 0);
    q.globalCompositeOperation = 'source-atop'; q.globalAlpha = a; q.fillStyle = col;
    q.fillRect(0, 0, c.width, c.height);
    return (e[k] = c);
  },
  // the flash on a soldier `t` seconds into his rising: one white frame, then
  // a bright wash, then a gold one, each edged in a hard gold line
  flashUnit(g, u, t) {
    const TL = CFG.TILE, img = R.unitSprite(u), B = R.unitBox(u), D = R.frameBox(u, img, B);
    const x = u.x * TL - D / 2, y = R.frameTop(u.y, B, D);
    const [col, a] = t < 0.06 ? ['#ffffff', 1] : t < 0.18 ? ['#ffffff', 0.55] : ['#ffd45e', 0.35];
    // hard pixels whatever the context: a smoothed downscale of the edge
    // would feather the line round him into a soft halo
    const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
    try {
      if (t >= 0.06) { const e = R.tintOf(img, t < 0.18 ? '#ffd45e' : '#c98a24'); for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(e, x + dx, y + dy, D, D); }
      g.drawImage(this.flashOf(img, col, a), x, y, D, D);
    } finally { g.imageSmoothingEnabled = sm; }
  },
  /* THE HOST'S GHOST: AN INKED OUTLINE ROUND A DITHERED BODY (judge g3:
     "ghost soup" — fifteen translucent figures drawn with their light ADDED
     ran together into one pale blob, and the ranks could not be counted).
     A ghost is its OWN picture, composed once per frame (cached, like
     R.tintOf; no pixel is read, so a tainted file:// strip composes the
     same): an OPAQUE line of the night's ink one world pixel round the
     outline — the frame's own line, what keeps every ghost a figure of its
     own in a crowd — and inside it the body in the cold of the dead, the
     frame's own light and shade carried into it (the 'luminosity' blend: the
     helm, the shield and the stride all still read), lifted toward the pale.
     Drawn source-over, nothing added: light added over the meadow is the
     lime this file never draws; and never through an alpha — every pixel of
     a ghost is either there or not. A frame whose blend the browser does
     not know keeps a faint trace of the sprite's detail instead — never its
     colours.
     THE DITHER IS THE DEVICE'S (operator ruling, 2026-10-28: "When
     characters slam down, that feels cool, but the rays are pixelated
     again, let's increase the quality of that as well. higher pixel
     count."): the body used to lose one WORLD pixel in four in an ordered
     2x2, on the art's grid — a 5-6px block on a 3x phone — and fifteen
     ghosts in their beams read as checkered white tiles. The knock-out now
     falls on the canvas's OWN pixels (ghostBlit): a 4x4 ordered (Bayer)
     pattern, one device pixel at a time, laid on the canvas's grid whatever
     the zoom or the ghost's fractional place, so the ground shows through a
     spirit as a fine even screen — translucent to the eye, still no alpha
     and nothing added. The body thins toward its feet (GHOST_KEEP: most of
     it kept at the head, three pixels in five at the feet), a spirit
     trailing into the ground it rose from; the pattern's phase walks every
     half second (the
     shimmer). The INK stays whole — opaque, one world pixel, art like the
     line of the sprite it outlines — and only comes apart, in the same fine
     pattern, while the host gutters or fades (`k`, how much of the ghost
     still stands: a half as it gutters, all of it down to nothing as it
     goes), never a crossfade. */
  GHOST: '#bfe2ff', GHOST_INK: '#141e36', GHOST_BODY: '#7fa8d8',
  // the share of the body kept at the head … at the feet (the ink is whole)
  GHOST_KEEP: [0.86, 0.6],
  // the 4x4 ordered pattern: a cell is knocked out while its rank is under the count
  BAYER4: [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
  _ghostC: new WeakMap(),
  /* the ghost's own picture, at the frame's own resolution and one world
     pixel of margin round it: the BODY (whole — the dither is laid at the
     draw, on the device's pixels), its ink ring beside it on `_ink`
     (the silhouette grown a world pixel, its own inside taken out) */
  ghostOf(img, D) {
    const r = Math.max(1, Math.round(img.width / Math.max(1, D)));   // one world pixel, in the frame's own pixels
    let e = this._ghostC.get(img);
    if (!e) { e = {}; this._ghostC.set(img, e); }
    if (e[r]) return e[r];
    const W = img.width + 2 * r, H = img.height + 2 * r;
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d'); q.imageSmoothingEnabled = false; return [c, q]; };
    // the body, cold, its own shading kept
    const [b, bq] = mk();
    bq.drawImage(R.tintOf(img, this.GHOST_BODY), r, r);
    bq.globalCompositeOperation = 'luminosity';
    if (bq.globalCompositeOperation === 'luminosity') bq.drawImage(img, r, r);
    else { bq.globalCompositeOperation = 'source-atop'; bq.globalAlpha = 0.2; bq.drawImage(img, r, r); bq.globalAlpha = 1; }
    bq.globalCompositeOperation = 'screen'; bq.globalAlpha = 0.5;
    bq.drawImage(R.tintOf(img, this.GHOST), r, r);
    bq.globalAlpha = 1; bq.globalCompositeOperation = 'source-over';
    // the ink: the silhouette grown a world pixel, its own inside taken out
    const [c, q] = mk();
    const ink = R.tintOf(img, this.GHOST_INK);
    for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r]]) q.drawImage(ink, r + dx, r + dy);
    q.globalCompositeOperation = 'destination-out'; q.drawImage(img, r, r); q.globalCompositeOperation = 'source-over';
    b._ink = c; b._r = r;
    return (e[r] = b);
  },
  // the shimmer's step for a ghost now (0..3), its own phase by its id
  ghostPhase(u) { return ((performance.now() / 500 + u.id * 0.37) | 0) & 3; },
  // two scratch canvases the dither is laid in, reused frame to frame and
  // grown as needed (one ghost's box: never a screen-sized canvas)
  _gScr: null,
  _gScratch(i, w, h) {
    const L = this._gScr || (this._gScr = []);
    let c = L[i];
    if (!c) { c = L[i] = document.createElement('canvas'); c.width = c.height = 128; }
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); c._pat = null; }
    /* in ordinary memory (js/pictures.js): everything laid on it is a picture
       kept there, its dither is a repeating tile kept there too — on the chip, a
       pattern whose tile is not stops the page at every one of a ghost's fifty
       strips, and fifteen ghosts were 100 ms of script a frame */
    const q = c.getContext('2d', window.Pictures && Pictures.CPU);
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1;
    q.clearRect(0, 0, w, h);
    return q;
  },
  // a pattern knocking `out` of every 16 pixels out (BAYER4), its phase walked by ph
  _ghostPat(q, out, ph) {
    const P = q.canvas._pat || (q.canvas._pat = {}), key = out + ':' + (ph & 3);
    if (P[key]) return P[key];
    const c = document.createElement('canvas'); c.width = c.height = 4;
    const cq = c.getContext('2d'); cq.fillStyle = '#000';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++)
      if (this.BAYER4[((j + (ph >> 1)) & 3) * 4 + ((i + ph) & 3)] < out) cq.fillRect(i, j, 1, 1);
    return (P[key] = q.createPattern(c, 'repeat'));
  },
  /* knock pixels out of a scratch on the CANVAS's own grid: the scratch's
     (0, 0) is the canvas's (bx, by), so the pattern is shifted by their
     place in the 4x4 — every ghost on the screen shares one grid, wherever
     it stands. `outAt(v)` is how many of 16 go at a share v down the box,
     asked once a band of four rows. */
  _ghostCut(q, bx, by, bw, bh, ph, outAt) {
    const ox = ((bx % 4) + 4) % 4, oy = ((by % 4) + 4) % 4;
    q.globalCompositeOperation = 'destination-out';
    q.setTransform(1, 0, 0, 1, -ox, -oy);
    for (let yy = 0; yy < bh + oy; yy += 4) {
      const out = Math.max(0, Math.min(16, outAt(Math.max(0, Math.min(1, (yy + 2 - oy) / bh)))));
      if (!out) continue;
      q.fillStyle = out >= 16 ? '#000' : this._ghostPat(q, out, ph);
      q.fillRect(0, yy, bw + ox + 4, 4);
    }
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.globalCompositeOperation = 'source-over';
  },
  /* LAY A GHOST'S PICTURE (ghostOf) over the world rect (x, y, w, h) — in
     g's current units — with its dither on the canvas's own pixels: the
     body knocked through in the fine 4x4 (thinning toward its feet), the
     ink whole unless the ghost is going (`k` < 1: how much of it still
     stands, the whole ghost coming apart in the same pattern), `ph` the
     shimmer's step. Composed in a scratch the size of the ghost's box on
     the canvas and laid back 1:1, so every pixel is either there or not.
     A picture with no ink (a stand-in) is laid the same way. */
  ghostBlit(g, comp, x, y, w, h, k, ph) {
    k = k == null ? 1 : Math.max(0, Math.min(1, k));
    if (!comp || !comp.width || k <= 0 || !(w > 0) || !(h > 0)) return;
    const m = g.getTransform ? g.getTransform() : null;
    g.save();
    try {
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      const X0 = m ? m.a * x + m.e : 0, Y0 = m ? m.d * y + m.f : 0, X1 = m ? X0 + m.a * w : 0, Y1 = m ? Y0 + m.d * h : 0;
      const bx = Math.floor(X0), by = Math.floor(Y0), bw = Math.ceil(X1) - bx, bh = Math.ceil(Y1) - by;
      // a transform that turns, or a box past any screen: no grid to lay a
      // pattern on — the picture laid as it is (never seen in the game)
      if (!m || m.b || m.c || !(m.a > 0) || !(m.d > 0) || bw > 2048 || bh > 2048) {
        g.drawImage(comp, x, y, w, h);
        if (comp._ink) g.drawImage(comp._ink, x, y, w, h);
        return;
      }
      const cv = g.canvas, cw = cv ? cv.width : Infinity, ch = cv ? cv.height : Infinity;
      if (bw <= 0 || bh <= 0 || bx >= cw || by >= ch || bx + bw <= 0 || by + bh <= 0) return;
      const sm = g.imageSmoothingEnabled, h0 = this.GHOST_KEEP[0], h1 = this.GHOST_KEEP[1];
      const a = this._gScratch(0, bw, bh);
      a.imageSmoothingEnabled = sm;
      a.drawImage(comp, X0 - bx, Y0 - by, X1 - X0, Y1 - Y0);
      this._ghostCut(a, bx, by, bw, bh, ph | 0, v => Math.round(16 * (1 - k * (h0 + (h1 - h0) * v))));
      if (comp._ink) {
        const b = this._gScratch(1, bw, bh);
        b.imageSmoothingEnabled = sm;
        b.drawImage(comp._ink, X0 - bx, Y0 - by, X1 - X0, Y1 - Y0);
        if (k < 1) this._ghostCut(b, bx, by, bw, bh, ph | 0, () => Math.round(16 * (1 - k)));
        a.drawImage(b.canvas, 0, 0, bw, bh, 0, 0, bw, bh);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(a.canvas, 0, 0, bw, bh, bx, by, bw, bh);
    } finally { g.restore(); }
  },
  drawGhost(g, u, img, x, y, D) {
    const q = this.riseOf(u);
    if (q <= 0) return;
    const now = performance.now() / 1000;
    const left = this.hostLeft();
    const flick = left < 0.6 && ((now * 7 + u.id) % 1) < 0.18;   // the last of its days: it gutters
    const lift = this.ghostLift(u, D, q);
    const comp = this.ghostOf(img, D), rw = (comp._r || 0) * D / img.width;
    g.save();
    try {
      if (q < 1) { g.beginPath(); g.rect(x - D, y - D, D * 3, D * 2); g.clip(); }
      this.ghostBlit(g, comp, x - rw, y + lift - rw, D + 2 * rw, D + 2 * rw, flick ? 0.5 : 1, this.ghostPhase(u));
    } finally { g.restore(); }
  },
  // how far below its standing place a ghost is drawn: still climbing out
  // of the ground, or (risen) bobbing a pixel on its slow breath
  ghostLift(u, D, q, ph) {
    if (q < 1) return Math.round((1 - q) * D * 0.85 / 2) * 2;
    return Math.round(Math.sin((ph != null ? ph : performance.now() / 1000 * 1.6 + u.id * 0.77) * 0.5));
  },
  /* THE GHOST STANDS OUT OF THE DARK, laid over the host's darkened sky:
     the sky layer is drawn after the world, so its dark would dim the very
     ghosts it is there to set off — the show lays their picture back over
     it, on exactly the frame the unit pass drew (the climb cut at the feet
     line included). */
  ghostGlow(g, u, a) {
    const q = this.riseOf(u);
    if (q <= 0 || a <= 0.02) return;
    const TL = CFG.TILE, img = R.unitSprite(u), B = R.unitBox(u), D = R.frameBox(u, img, B);
    // the very picture the unit pass drew, laid again over the dark —
    // opaque, never added (drawGhost)
    this.drawGhost(g, u, img, u.x * TL - D / 2, R.frameTop(u.y, B, D), D);
  },
  // how far a ghost has climbed out of the ground (1: risen, or never rising)
  RISE_S: 0.9,
  riseOf(u) {
    const L = window.R && R.cardShows;
    if (!L || !L.length) return 1;
    for (const s of L) {
      if (s.id !== 'ancestors_host' || s.mode !== 'rise' || !s.rise) continue;
      const d = s.rise[u.id];
      if (d == null) continue;
      return Math.max(0, Math.min(1, (s.t - d) / this.RISE_S));
    }
    return 1;
  },
  // days left on the host, for its guttering (Infinity while none is running)
  hostLeft() {
    const e = this.timed('ancestors_host');
    return e ? e.until - this.now() : Infinity;
  },
});

/* ---------------- THE LOOK: shared strokes for the shows ----------------
   (THE LIGHT IS DRAWN AT THE DEVICE'S OWN RESOLUTION — the operator's ruling,
   2026-10-27, which retired this toolkit's "hard pixels snapped to a 2px
   grid, hard alpha steps, rings made OF dots, never a stroked arc, never a
   soft radial gradient": "When characters slam down, that feels cool, but
   the rays are pixelated again… higher pixel count… make the other parts of
   the games that I've touched on just as good".) Every light an army act
   lays — beams, rings, glints, sparks, the howl, the crack, the dust — is a
   smooth antialiased path or gradient at FRACTIONAL coordinates (the shared
   R.fx* helpers in js/render.js, and the few strokes below built the same
   way), never a fillRect on the art's grain. What stays pixel art is the
   world's art: the units (a ghost's inked dither, a man's own silhouette lit
   in the Veterans' flash, the rank pip he wears for good), the strangers'
   packs and the place-dust (R.poofSheet).
   THE LIGHT IS GOLD, NOT LIME: a helper handed a TONE ('gold', 'bronze',
   'pale', 'steel', 'white' — R.LIGHT.TONE) or a colour ("r,g,b") draws it as
   light — its hue laid on what it falls on (tied to its light, R.FX_TIE),
   then the light itself screened over — so the meadow under it takes the
   tone's colour and never turns lime or olive. World-space helpers take
   tiles × CFG.TILE; the sky helpers take device pixels. Every helper bounds
   its own count, so a show's cost is fixed whatever the town looks like. */
Deck.armyFx = {
  /* (THE PIXEL STEPS ARE GONE — the operator's ruling, 2026-10-27: "When
     characters slam down, that feels cool, but the rays are pixelated
     again, let's increase the quality of that as well. higher pixel
     count." Every light in this toolkit is now drawn by the shared
     device-resolution helpers in js/render.js — R.fxBeam / fxRing / fxGlow
     / fxRays / fxSpark / fxDot — at FRACTIONAL coordinates, never snapped to
     the art's 2px grain, its alpha continuous. A TONE ('gold', 'bronze',
     'steel', 'white', 'pale') is the card's light, its hue tied to its
     light so the meadow under it turns gold or steel and never lime; any
     other colour ("r,g,b") is that colour's own light the same way.) */
  rgba(col, a) { return 'rgba(' + col + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; },
  // (snap() and mark() — the 2px grain and the opaque ink cells — are gone
  // with the last act that asked for them; nothing in an act's light is
  // snapped to the art's grain)
  // a ring of light at radius `rad`, squashed by `sy` (0.5) to lie on the ground
  ring(g, cx, cy, rad, n, col, a, sy) {
    if (a <= 0.02 || rad < 1) return;
    R.fxRing(g, cx, cy, rad, Math.min(1, a), col, { squash: sy || 0.5, css: 1.8 });
  },
  /* a column of light standing on the ground at (cx, foot), `w` wide: the
     card's light as a smooth beam (R.fxBeam), its top faded */
  shaft(g, cx, foot, h, w, col, a) {
    if (a <= 0.02 || h < 2) return;
    R.fxBeam(g, cx, foot, foot - h, w, Math.min(1, a), col, { core: 1.2, fade: 0.2 });
  },
  /* a beam rising OUT of the ground: brightest at the foot, fading as it
     climbs (its top half faded), narrow enough that what stands behind it
     still reads — light coming up from below */
  beam(g, cx, foot, h, w, col, a) {
    if (a <= 0.02 || h < 2) return;
    R.fxBeam(g, cx, foot, foot - h, w, Math.min(1, a), col, { core: 1, fade: 0.6, foot: 0.35 });
  },
  /* a pool of light on the ground — in a colour only: the card's own light
     never pools on the meadow (a warm patch there reads as sand); it lands in
     a ring */
  pool(g, cx, cy, r, col, a) {
    if (a <= 0.02 || R.isTone(col)) return;
    R.fxGlow(g, cx, cy, r, Math.min(1, a), col, { squash: 0.5, soft: 1.4 });
  },
  // a four-point glint, its arms `s` world cells long (2px each, as before)
  glint(g, x, y, s, col, a) {
    if (a <= 0.02) return;
    R.fxSpark(g, x, y, Math.max(2.5, (s * 2 + 1) / R.fxPx(g)), Math.min(1, a), col);
  },
  // motes rising off a point: n of them, each on its own loop by its seed
  motes(g, cx, cy, n, t, seed, col, a, spread, rise) {
    if (a <= 0.02) return;
    R.fxMotes(g, cx, cy, { n, t, seed, rise, spread: spread * 2, a: Math.min(1, a), tone: col, speed: 0.6, size: 1.15 });
  },
  /* A STREAK OF LIGHT from (x0, y0) to (x1, y1): a tapered sliver, `w0`
     half-wide at its tail and `w1` at its round head (caller units), faint
     at the tail and white-hot at the head — a spark's flight. Through
     R.fxLight, so its hue is tied to its light. */
  streak(g, x0, y0, x1, y1, w0, w1, col, a) {
    if (!(a > 0.01)) return;
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    if (L < 1e-3) { R.fxDot(g, x1, y1, w1 / R.fxPx(g), a, col); return; }
    const h = Math.atan2(dy, dx), nx = -dy / L, ny = dx / L;
    R.fxLight(g, Math.min(1, a), col, {
      path: q => {
        q.beginPath();
        q.moveTo(x0 + nx * w0, y0 + ny * w0); q.lineTo(x1 + nx * w1, y1 + ny * w1);
        q.arc(x1, y1, w1, h + Math.PI / 2, h - Math.PI / 2, true);
        q.lineTo(x0 - nx * w0, y0 - ny * w0); q.closePath();
      },
      grad: q => q.createLinearGradient(x0, y0, x1 + dx / L * w1, y1 + dy / L * w1),
      prof: u => u * u, ramp: u => 0.9 * (1 - u), n: 16,
    });
  },
  /* A LINE OF LIGHT along a path (`path(g)` lays it — an arc, a jagged
     seam): `w` wide (caller units), round-capped, inside a soft halo of its
     own, a white-hot thread down its middle; its hue laid first, tied to its
     light and a device pixel past it. Strokes, never cells: the browser
     draws the curve at the screen's own resolution. */
  lineLight(g, path, w, col, a) {
    if (!(a > 0.01) || !(w > 0)) return;
    const T = R.fxTone(col), A = R.fxA(Math.min(1, a)), dv = R.fxDev(g);
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.globalCompositeOperation = 'color';
    if (g.globalCompositeOperation === 'color') {
      g.globalAlpha = Math.min(1, R.FX_TIE * A.l); g.strokeStyle = T.hue;
      g.lineWidth = w * 2.6 + 2.4 * dv; path(g); g.stroke();
    }
    g.globalCompositeOperation = 'screen';
    for (const [k, c, al] of [[2.6, T.ramp[1], 0.22], [1.8, T.ramp[2], 0.4], [1.15, T.ramp[3], 0.7], [0.5, T.hot, 1]]) {
      g.globalAlpha = Math.min(1, A.l * al); g.strokeStyle = c; g.lineWidth = Math.max(0.7 * dv, w * k); path(g); g.stroke();
    }
    g.restore();
  },
  /* DUST kicked up off the ground — a stamp, a gallop — in the earth's own
     browns, soft-edged, at the device's own resolution. It is a puff of
     DUST, not a light: a tone of the earth with no white-hot heart, laid the
     light's way (its hue on what it covers, then its paler body screened
     over), so a puff over the meadow is a dusty tan, never olive. */
  // (its hue a dusty grey-tan: a saturated brown laid on the meadow's own
  // luminance read as MUD wherever the puff thinned — every fading puff a
  // brown blot — and tied harder to its body than a light's, DUST_TIE:
  // where a little of the grass's green shows through a warm hue that is
  // only partly laid, the mix is the olive the meadow must never wear)
  DUST: { hue: '#a39885', faint: '#a39885', ramp: ['#8f7a5c', '#b39c78', '#cdb894', '#ddcdaf'], hot: '#e4d6bb' },
  DUST_TIE: 18,
  // the war-wolves' howl and breath: a cold moon-white (its hue a pale grey,
  // so the meadow under it goes silver, never lime)
  HOWL: { hue: '#c2cad3', faint: '#c2cad3', ramp: ['#98a2ad', '#ccd3db', '#e7ebf0', '#f6f8fa'], hot: '#ffffff' },
  // the ancestors' cold light (the crack, the burst, the fade)
  COLD: { hue: '#9cc4e6', faint: '#8db6da', ramp: ['#6f9cc8', '#a9d2f0', '#d6ecfb', '#eef8ff'], hot: '#ffffff' },
  /* A CLOUD OF DUST, laid all at once: every puff `{x, y, r, a, sq}` — a
     broad body thinning out at its rim, squashed by `sq` to lie along the
     ground — screened as one cloud and its hue laid over the lot, a puff
     shrinking as it thins (never a brown blot). The painter is R.fxDust
     (js/render.js), shared with the dust every card's people land in
     (R.startCardDust); the tone and its tie are this toolkit's DUST. A
     cached older render.js without it stands the dust down, never throws. */
  dustLay(g, list) {
    if (window.R && R.fxDust) R.fxDust(g, list, this.DUST, this.DUST_TIE);
  },
  // a crumb of earth thrown off the ground: a small round clod at its true
  // position, in the earth's own browns (it is earth, not light)
  crumb(g, x, y, r, col) {
    g.fillStyle = col;
    g.beginPath(); g.arc(x, y, Math.max(0.4, r), 0, Math.PI * 2); g.fill();
  },
  // the world point (tiles) on the screen (device px), for the sky layer
  scr(wx, wy) {
    const z = R.cam.z * R.dpr, TL = CFG.TILE;
    return { x: (wx * TL - R.cam.x) * z, y: (wy * TL - R.cam.y) * z, z };
  },
  /* NOTHING IS DRAWN IN THE BLACK, the sky layer included: the board's own
     rectangle on the screen (R.boardPx through the camera), the clip a sky
     effect lays its light inside — the eclipse's stars ask R.onBoardPx for
     the same reason. The letterbox is the one thing drawn outside it: it is
     a frame on the glass, not light in the world. */
  skyClip(g) {
    const b = R.boardPx(), z = R.cam.z * R.dpr;
    const x0 = (b.x0 - R.cam.x) * z, y0 = (b.y0 - R.cam.y) * z;
    g.beginPath(); g.rect(x0, y0, (b.x1 - R.cam.x) * z - x0, (b.y1 - R.cam.y) * z - y0); g.clip();
  },
  // (grain() — the art's 2px grain measured on the screen, which the bars
  // slid by and the motes swayed by — is gone with the last light that
  // asked for it)
  // a flat dark (or a cold flash) over the whole sky layer: the caller clips it
  dim(g, a, col) {
    if (a <= 0.01) return;
    g.fillStyle = this.rgba(col || '6,8,18', a);
    g.fillRect(0, 0, R.cv.width, R.cv.height);
  },
  /* A HELD BEAT'S DARK, eased in and out — never in steps (it stepped a
     sixth, then a twelfth, before the operator's ruling on the effects): the
     day dimmed by `flat` at full and, with `vig`, the edges of the open frame
     closing in smoothly (R.fxVignette, a darkening only). `k` 0..1. Sky
     layer, device px; the caller clips it to the board. */
  shade(g, k, col, flat, vig) {
    k = Math.max(0, Math.min(1, k || 0));
    if (k <= 0.004) return;
    const e = k * k * (3 - 2 * k);
    this.dim(g, (flat || 0) * e, col);
    if (vig && R.fxVignette) R.fxVignette(g, e, { rgb: col, box: R.openBand ? R.openBand() : null, depth: 0.3, max: vig });
  },
  /* THE HELD BEAT is a CINEMA LETTERBOX (judge g3: the first bars were
     thin dark strips with a gilded line along them, and read as a stripe of
     UI stuck to the glass): two plain bars of the shell's own black slide in
     over the open frame — below the status bar, above the build menu, whose
     heights are measured off the DOM (R.topReserve/bottomReserve are learned
     lazily and can still read 0) — CINEMA.bar of it each, in CINEMA.slide
     seconds, on the device's own pixels (a crisp edge on every frame and
     no step coarser than a pixel — it slid in by whole 2px grains, a judder
     at dpr 3, before the operator's ruling on the effects); nothing drawn
     along them, no light rule; and the card's own name stands in the lower
     bar in the menu's lettering — Cinzel caps, gold with an ink edge — as
     the title of the scene, until the bars slide back out and the world is
     the player's again. Only the Imperial and Enlightenment acts are cut
     this way (The Legion Marches, Trebuchet Battery, Ancestors' Host); the
     Iron Legion's half-bars are gone, which leaves the cut a step up the
     tiers. The fan stands its people INSIDE the cut (summonFan's
     `cinema`), so nobody lands under a bar. */
  CINEMA: { bar: 0.12, slide: 0.18, col: '#0d0b08', gold: '#ffd45e', ink: '#0d0b08', px: 15, titlePx: 20 },
  frame() {
    const now = performance.now();
    if (this._frame && now - this._frame.at < 500) return this._frame;
    /* the band every act's dark is fitted to (R.openBand): the bars' own
       edges as they stand, rounded in device pixels. offsetHeight rounds a
       bar to a whole CSS pixel, and the build panel of build 214 stands
       168.75px tall: the lower bar ended half a device pixel short of it,
       a row of map between the cut and the panel. */
    if (R.openBand && R.cv) {
      const b = R.openBand();
      return (this._frame = { at: now, top: b.y0, bot: R.cv.height - b.y1 });
    }
    const dpr = R.dpr || 1, tb = document.getElementById('topbar'), bb = document.getElementById('bottombar');
    const vis = el => el && el.offsetParent !== null ? el.offsetHeight : 0;
    return (this._frame = { at: now, top: (vis(tb) * dpr) || (R.topReserve || 0) * dpr, bot: (vis(bb) * dpr) || (R.bottomReserve || 0) * dpr });
  },
  // how far in the bars are (0..1) at show time `t`: in from `from` over the
  // slide, out from `out` over the slide (seconds, the show's own clock)
  cinemaIn(t, from, out) {
    const C = this.CINEMA, a = Math.min(1, Math.max(0, (t - from) / C.slide)), b = Math.min(1, Math.max(0, (t - out) / C.slide));
    return Math.min(a, 1 - b);
  },
  /* THE CUT'S WORDS ARE EVERY ACT'S WORDS (R.actTitle, the rival acts' one
     lettering): the card's name over its line, gold in two hard tones in a
     hard ink edge, set in the lower bar and sized to it (CINEMA.titlePx at
     most, the subtitle at 13 CSS px or more) — the cut used to letter its
     own flat gold over a round stroke, a third face beside the kraken's and
     the sun's. The card's line rides here because the card says it here,
     not in a toast (the cinema cards narrate: DeckUI._land stands their
     landing toast down).
     AND THE TOASTS STEP BELOW THE TOP BAR while it is in (--dk-cine, read by
     DeckUI's stylesheet on #toasts): a line said mid-act — a soldier lost, a
     raid seen — never sits on the bar the act has drawn across the glass. */
  cinema(g, k, title, sub) {
    if (k <= 0) { this.cineToasts(0); return null; }
    const C = this.CINEMA, W = R.cv.width, H = R.cv.height, f = this.frame();
    const open = Math.max(1, H - f.top - f.bot);
    const e = 1 - (1 - Math.min(1, k)) * (1 - Math.min(1, k));
    const full = Math.round(open * C.bar), h = Math.round(full * e);
    if (h <= 0) { this.cineToasts(0); return null; }
    g.fillStyle = C.col;
    g.fillRect(0, f.top, W, h); g.fillRect(0, H - f.bot - h, W, h);
    const dpr = R.dpr || 1;
    this.cineToasts(h / dpr);
    // the title, once the bars are home: set in the lower bar, centred in it
    if (title && h >= full) {
      const A = R.ACT_TITLE, tp = C.titlePx, est = (tp * 1.24 + 9 + (sub ? (A ? A.subMin : 13) * 1.25 : 0)) * dpr;
      const y = Math.round(H - f.bot - full + Math.max(3 * dpr, (full - est) / 2));
      if (R.actTitle) R.actTitle(g, String(title).toUpperCase(), sub || null, 1, { y, max: tp, sub: A ? A.subMin : 13 });
    }
    return { top: f.top, bot: H - f.bot, h, full };
  },
  _cine: 0,
  _cineAt: 0,
  cineToasts(cssPx) {
    const v = Math.round(cssPx || 0);
    this._cineAt = performance.now();
    if (v === this._cine) return;
    this._cine = v;
    try { document.body.style.setProperty('--dk-cine', v + 'px'); } catch (err) { /* no document: nothing to move */ }
  },
  /* light coming down out of the sky onto a point on the screen: a cone of
     smooth shafts from a point high above it (R.fxRays pointed straight
     down, device px), brightest where they come into the top of the view and
     gone by the ground, cut off at the point itself. `spread` is the cone's
     half-angle in radians. A tone is the card's light, its hue tied to it;
     any other colour ("r,g,b") is that colour's own light the same way. */
  rays(g, sx, sy, n, spin, col, a, spread) {
    if (a <= 0.02 || sy < 0) return;
    const H = R.cv.height, oy = -H * 0.3, sp = spread || 0.21, len = sy - oy;
    g.save();
    g.beginPath(); g.rect(0, 0, R.cv.width, sy); g.clip();
    R.fxRays(g, sx, oy, { n, r0: len * 0.28, r1: len * 1.02, a: Math.min(1, a), tone: col, dir: Math.PI / 2,
      spread: sp * 2 * (n - 1) / Math.max(1, n), w0: len * 0.008, w1: len * 0.024, t: spin, seed: 5, vary: 0.12 });
    g.restore();
  },
  /* dust hanging in the light: motes drifting slowly down inside the cone
     the rays cut (the same geometry), each a soft bead at the device's own
     resolution, a fixed number, positions a pure function of the clock —
     what makes a shaft of light read as air rather than as paint */
  dust(g, sx, sy, t, n, col, a, spread) {
    if (a <= 0.02 || sy < 0) return;
    // (a mote's sway is a few CSS px, at its true place — it was a whole
    // grain of the art, two world px rounded to the device's)
    const H = R.cv.height, oy = -H * 0.3, sp = spread || 0.21, sw = 3 * (R.dpr || 1);
    for (let k = 0; k < n; k++) {
      const h = (k * 0.618034) % 1, h2 = (k * 0.381966 + 0.5) % 1;
      const ph = (t * (0.05 + h2 * 0.06) + h) % 1;
      const y = ph * sy, th = (h2 * 2 - 1) * sp * 0.9 + Math.sin(t * 0.7 + k) * 0.01;
      const x = sx + Math.tan(th) * (y - oy) + Math.sin(t * 1.3 + k * 2.3) * sw;
      const tw = 0.6 + 0.4 * Math.sin(t * 5.2 + k * 2.37);
      R.fxDot(g, x, y, 1.1 + (k % 3) * 0.35, a * tw * (ph < 0.1 ? ph / 0.1 : ph > 0.9 ? (1 - ph) / 0.1 : 1), col);
    }
  },
  /* the ancestors coming home: pale lights falling out of the dark from all
     over the sky and spiralling in to one point, each a soft bead with a
     fine fading trail (a fixed number, positions a pure function of the
     clock) — at the device's own resolution */
  spirits(g, sx, sy, t, n, col, a) {
    if (a <= 0.02) return;
    const W = R.cv.width, H = R.cv.height, dpr = R.dpr || 1, rgb = R._fxRgb(col).join(',');
    g.save();
    g.globalCompositeOperation = 'screen';
    for (let k = 0; k < n; k++) {
      const h = ((k * 0.618034) % 1), life = 1.6 + h * 1.4;
      const ph = ((t + h * 9) / life) % 1;
      const x0 = sx + (h - 0.5) * W * 1.3, y0 = -H * 0.05 - h * H * 0.2;
      const at = q => { const e = q * q; return [x0 + (sx - x0) * e + Math.sin(q * 9 + k) * W * 0.04 * (1 - q), y0 + (sy - y0) * e]; };
      const fa = a * (ph > 0.92 ? (1 - ph) / 0.08 : 1);
      const [hx, hy] = at(ph), [tx, ty] = at(Math.max(0, ph - 0.09));
      const tr = g.createLinearGradient(tx, ty, hx, hy);
      tr.addColorStop(0, 'rgba(' + rgb + ',0)'); tr.addColorStop(1, 'rgba(' + rgb + ',' + (0.55 * fa).toFixed(3) + ')');
      g.strokeStyle = tr; g.lineWidth = (k % 4 ? 1.4 : 2.4) * dpr; g.lineCap = 'round';
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(hx, hy); g.stroke();
    }
    g.restore();
    for (let k = 0; k < n; k++) {
      const h = ((k * 0.618034) % 1), life = 1.6 + h * 1.4;
      const ph = ((t + h * 9) / life) % 1, e = ph * ph;
      const x0 = sx + (h - 0.5) * W * 1.3, y0 = -H * 0.05 - h * H * 0.2;
      const x = x0 + (sx - x0) * e + Math.sin(ph * 9 + k) * W * 0.04 * (1 - ph), y = y0 + (sy - y0) * e;
      R.fxDot(g, x, y, k % 4 ? 1.3 : 2.4, a * (ph > 0.92 ? (1 - ph) / 0.08 : 1), col);
    }
  },
  /* the march shakes the ground: a shake (amp, one number or one per beat;
     0 is a beat felt only in the ears) and a voice (one key, or one per beat,
     null for none) fired once each as p passes its beat — render state on the
     show, never in S. The DRUMS live here and not in the card's opening voice
     because Sound caps the voices sounding at once (MAX_VOICES) and counts a
     note from the moment it is scheduled: a fanfare that booked its whole
     march up front held the cap for four seconds and silenced the landing's
     own chime and the next voice after it. Struck on the beat, every drum
     also lands on the very frame the ground shakes. */
  beats(s, p, at, amp, dur, voice) {
    s.beat = s.beat || 0;
    while (s.beat < at.length && p >= at[s.beat]) {
      const a = Array.isArray(amp) ? amp[s.beat] : amp, v = Array.isArray(voice) ? voice[s.beat] : voice;
      if (a) R.shakeAt(a, dur);
      if (v && typeof Sound !== 'undefined') Sound.play(v);
      s.beat++;
    }
  },
  // is world point (tiles) on screen, with a margin
  near(v, x, y, m) { return x >= v.x0 - m && x <= v.x1 + m && y >= v.y0 - m && y <= v.y1 + m; },

  /* THE BEAM THAT BRINGS EACH ONE (judges g2/g3, playtest g2): the summons
     came down in two beams for five men (four stacked in one column, a
     totem pole), each a pillar with a FLAT TOP 250 device px off the ground,
     the light a translucent hue laid over the meadow that went olive at its
     edges, the hall swallowed by a square-shouldered gold slab, confetti on
     the grass for seconds after — and every tier the same yellow. Now:
       ONE BEAM PER UNIT, on its own beat, running the FULL HEIGHT of the
         view down onto the slot (so it has no top to see), clipped to the
         board like every geometry pass;
       SMOOTH LIGHT AT THE DEVICE'S OWN RESOLUTION (the operator's ruling,
         2026-10-27: "the rays are pixelated again… higher pixel count" — it
         replaced the beams' opaque stepped bands): a soft column of the
         tier's light with a white-hot thread up its heart, its hue tied to
         its light so the meadow in it turns the tier's colour and never
         lime (R.fxBeam), narrowing away in about half a second;
       IT DROPS, then STRIKES: the leading edge falls from the top of the view
         in BEAM_T.drop, and the frame it lands is one white-hot frame — the
         column and a flare at the feet — then a smooth SHOCK RING runs out
         along the ground (R.fxRing) and a few clods are thrown, all gone
         within BEAM_T.ring (no confetti left on the grass after half a second);
       DRAWN IN THE GROUND PASS (a show's 'ground' layer), under every
         building and unit: the hall stands OVER the light, the soldier
         stands in front of his own, and only the foot burst is laid over
         him, for its one frame;
       THE TIER ESCALATES IN THE LIGHT ITSELF: bronze for the Bronze cards,
         steel-white for Iron, gold for Imperial, white-gold for the
         Enlightenment. */
  BEAM: {
    bronze: { ramp: ['#a2582a', '#d98c4e', '#f6c08a'], hot: '#fff0dc', ring: ['#b8642e', '#f6c08a'] },
    steel:  { ramp: ['#7a8ea6', '#b9c8da', '#e6eef8'], hot: '#ffffff', ring: ['#8ea2bc', '#eef4fb'] },
    gold:   { ramp: ['#c88a26', '#f2be4a', '#ffe7a2'], hot: '#fffbea', ring: ['#d89a30', '#ffe7a2'] },
    white:  { ramp: ['#e0c88a', '#f8ecc4', '#fffbf2'], hot: '#ffffff', ring: ['#ead8a4', '#fffbf2'] },
  },
  BEAM_T: { drop: 0.08, life: 0.5, ring: 0.34 },
  // a beam's width at its foot, in tiles (a broad engine wider) — narrow
  // enough that two men side by side keep two beams
  BEAM_W: 0.42,
  /* the arrivals of a show's units (s.units: {id, x, y, d — the beat it
     lands}) in `layer`: 'ground' the columns, the shock rings and the clods;
     'world' the one-frame burst at the feet. `tone` names a BEAM tier (and
     R.LIGHT.TONE's light of the same name); `wide` multiplies the width (an
     engine is a broad thing to set down).
     THE SLAM IS DRAWN AT THE DEVICE'S OWN RESOLUTION (the operator: "When
     characters slam down, that feels cool, but the rays are pixelated
     again… higher pixel count"): each beam a smooth column of the tier's
     light (R.fxBeam — soft across, a white-hot thread up its heart, its hue
     tied to its light so the meadow under it turns the tier's colour and
     never lime), falling out of the top of the view as a bright streak,
     striking white-hot on its first frame, then narrowing away; the shock a
     smooth ring of the same light running out along the ground (R.fxRing)
     with its trailing twin; the clods round crumbs of the earth's own
     browns, thrown at fractional positions. Nothing snapped to the 2px
     grain; the beam still runs the full height of the view (no top to see),
     still lies in the GROUND pass under the hall and the men, and still
     leaves nothing on the grass half a second after it lands. */
  arrive(g, s, layer, tone, wide, opts) {
    const TL = CFG.TILE, T = this.BEAM_T;
    const top = R.viewTiles().y0 * TL - TL;
    s.fl = s.fl || {};
    if (layer === 'world') {
      // the frame it lands: a white-hot flare over the feet (one frame, by
      // the ground pass's own stamp — the same frame the column went white),
      // a glancing edge of light across the ground; a man already standing there (Veterans) is his
      // own flash instead
      if (opts && opts.burst === false) return;
      for (const m of s.units || []) {
        if (s.fl[m.id] !== s.t) continue;
        const u = Units.get(m.id), x = (u ? u.x : m.x) * TL, y = (u ? u.y : m.y) * TL + TL * 0.3, k = this.engine(u) ? 1.5 : 1;
        R.fxGlow(g, x, y - TL * 0.2, TL * 0.62 * k, 1, 'white', { core: 0.45, soft: 1.5 });
        // A brief flare rises from the contact, leaving the face visible.
        this.streak(g, x - 10 * k, y, x + 10 * k, y - 2, .45, 1.6, tone, .86);
      }
      return;
    }
    if (layer !== 'ground') return;
    R.clipBoard(g, () => {
      for (const m of s.units || []) {
        const t = s.t - m.d;
        if (t < -T.drop || t > T.life + 0.1) continue;
        const u = Units.get(m.id), eng = this.engine(u) || (wide && wide > 1);
        const x = (u ? u.x : m.x) * TL, foot = (u ? u.y : m.y) * TL + TL * 0.3;
        const w = TL * this.BEAM_W * (eng ? 1.6 : 1) * (wide || 1);
        if (t < 0) {
          // THE DROP: a bright streak falls out of the top of the view, its
          // head a white-hot point
          const bot = top + (foot - top) * (1 + t / T.drop);
          R.fxBeam(g, x, bot, top, w * 0.5, 1, tone, { core: 1.6 });
          R.fxGlow(g, x, bot, w * 0.9, 1, 'white', { core: 0.5, soft: 1.6 });
          continue;
        }
        // THE STRIKE: its first frame white-hot and broad, then it narrows away
        if (s.fl[m.id] == null) s.fl[m.id] = s.t;
        const first = s.fl[m.id] === s.t, q = t / T.life;
        if (q < 1) {
          const k = 1 - q;
          R.fxBeam(g, x, foot, top, first ? w * 1.3 : w * (0.15 + 0.85 * k * k), first ? 1 : Math.min(1, 0.45 + 0.6 * k), first ? 'white' : tone,
            { core: first ? 2.6 : 0.6 + 1.2 * k, foot: first ? 1 : 0.8 * k });
        }
        // the shock ring along the ground, and its trailing twin
        for (const [lag, sp, aa] of [[0, 1, 1], [0.06, 0.7, 0.75]]) {
          const qq = (t - lag) / T.ring;
          if (qq < 0 || qq >= 1) continue;
          const rx = TL * (0.3 + Math.pow(qq, 0.6) * 1.15 * sp) * (eng ? 1.4 : 1);
          R.fxRing(g, x, foot, rx, aa * (1 - qq * qq), tone, { squash: 0.42, css: 2.8 * (1 - qq * 0.55) });
        }
        if (s.id !== 'black_ships' && !(opts && opts.clods === false)) {
          this.impact(g, x, foot, t, m.id, eng, tone);
        }
        // a few clods thrown off the ground, up and back down: crumbs of the
        // earth's own browns at their true positions
        const qc = t / T.ring;
        if (qc < 1 && !(opts && opts.clods === false)) {
          for (let k = 0; k < 7; k++) {
            const th = k * 0.897 + m.id * 1.3, dd = TL * (0.3 + qc * (0.8 + (k % 3) * 0.2)) * (eng ? 1.3 : 1);
            g.fillStyle = k % 2 ? '#6b5236' : '#8a6c48';
            g.beginPath();
            g.arc(x + Math.cos(th) * dd, foot + Math.sin(th) * dd * 0.42 - Math.sin(qc * Math.PI) * 10, 1.05 + (k % 3) * 0.3, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    });
  },
  // A broken rim of pressure under the boots. A heavy engine kicks
  // larger stones forward, cavalry throw them behind the hooves.
  impact(g, x, y, t, id, heavy, tone) {
    const q = t / (heavy ? .50 : .34);
    if (q < 0 || q >= 1) return;
    const k = 1 - q, extent = heavy ? 34 : 21;
    const col = tone === 'steel' ? '#bfeaff' : tone === 'gold' ? '#ffe794' : '#ffc786';
    g.save();
    g.globalAlpha = k * k * .65;
    g.fillStyle = '#392637';
    g.beginPath(); g.ellipse(x, y, extent * (.4 + .5 * q), extent * (.16 + .19 * q), 0, 0, 6.284); g.fill();
    // Draw all the hot facets together. Short, staggered parabolas keep
    // their upward motion distinct from the outward wave at ground level.
    const count = heavy ? 15 : 9;
    for (let pass = 0; pass < 2; pass++) {
      g.fillStyle = pass ? '#ffffde' : col;
      g.globalAlpha = pass ? k * k : k * .81;
      g.beginPath();
      for (let i = pass; i < count; i += 2) {
        const a = id * 1.83 + i * 2.4, c = Math.cos(a), sn = Math.sin(a);
        const speed = .65 + .13 * ((i * 5 + id) % 4);
        const r = extent * (.24 + speed * q);
        const dx = c * r, dy = sn * r * .42;
        const h = 4 * q * k * (5 + (i % 5) * 2.3) * (heavy ? 1.6 : 1);
        const px = x + dx, py = y + dy - h;
        g.moveTo(px - 1.1, py); g.lineTo(px + .75, py - 1.6 * k);
        g.lineTo(px - dx * .22, py + (1 - 2 * q) * 6.2 * speed);
      }
      g.fill();
    }
    g.restore();
  },

  engine(u) { return !!u && Deck.fanClass(u.kind) === 'engine'; },
  // (ellipseDots — a ring of touching 2px squares, then a flat line in the
  // caller's colour that read as a selection ring — is gone: every ring an
  // act lays is light, R.fxRing)
};

/* ---------------- THE SOUND: synthesized voices for the cards' moments ----------------
   Never an audio file (tests/audio.mjs): every one of these is made of the
   two primitives the game already speaks in (Sound._note, Sound._noise),
   added through the one door's own table so the mute switch, the throttle and
   the voice cap hold for them too. */
if (typeof Sound !== 'undefined' && Sound._VOICES) {
  /* A CARD'S OPENING VOICE BOOKS AT MOST SIX NOTES (ARMY_VOICE_MAX): Sound
     lets ten sound at once and counts each from the moment it is scheduled,
     and the landing's own chime (js/deckui.js, UI.cue — three notes) comes
     right after the card's voice. Anything longer is struck on the show's
     beats (Deck.armyFx.beats), one drum or hoof at a time. */
  Object.assign(Sound.GAP, {
    cardHands: 1.0, cardWarHorn: 1.5, cardHowl: 1.5, cardHoof: 0.12, cardDrum: 0.12,
    cardRumble: 1.5, cardRanks: 1.5, cardFanfare: 2.0, cardHost: 2.5, cardFade: 1.5,
  });
  Object.assign(Sound._VOICES, {
    // strangers at the door: two soft knocks, then a warm rising third
    cardHands(t, v) {
      this._noise({ at: t, hz: 340, to: 200, dur: 0.07, q: 1.2, gain: 0.12 * v });
      this._noise({ at: t, delay: 0.16, hz: 320, to: 190, dur: 0.07, q: 1.2, gain: 0.10 * v });
      [392, 494].forEach((hz, i) => this._note({ at: t, delay: 0.32 + i * 0.12, hz, dur: 0.42, type: 'triangle', gain: 0.09 * v, lp: 1800 }));
    },
    // a war horn: a long low call, a fifth up, back down
    cardWarHorn(t, v) {
      this._note({ at: t, hz: 147, dur: 0.6, type: 'sawtooth', gain: 0.11 * v, lp: 700, atk: 0.07 });
      this._note({ at: t, delay: 0.5, hz: 220, dur: 0.55, type: 'sawtooth', gain: 0.12 * v, lp: 820, atk: 0.06 });
      this._note({ at: t, delay: 1.0, hz: 147, dur: 0.9, type: 'sawtooth', gain: 0.10 * v, lp: 600, atk: 0.08 });
      this._noise({ at: t, delay: 1.0, hz: 120, to: 60, dur: 0.25, q: 0.8, gain: 0.16 * v, filter: 'lowpass' });
    },
    // the pack: two wolves, the second a fifth over and a beat behind
    cardHowl(t, v) {
      for (const [d, k, gn] of [[0, 1, 0.10], [0.35, 1.5, 0.07], [0.8, 1.25, 0.05]]) {
        this._note({ at: t, delay: d, hz: 300 * k, to: 520 * k, dur: 0.45, type: 'sine', gain: gn * v, atk: 0.12 });
        this._note({ at: t, delay: d + 0.42, hz: 520 * k, to: 380 * k, dur: 1.1, type: 'sine', gain: gn * v, atk: 0.02 });
      }
    },
    // a hoof-fall: the pair of muffled thuds one stride of a gallop makes
    // (struck on the show's beats, a stride at a time)
    cardHoof(t, v) {
      this._noise({ at: t, hz: 180, to: 80, dur: 0.07, q: 1, gain: 0.13 * v, filter: 'lowpass' });
      this._noise({ at: t, delay: 0.09, hz: 170, to: 76, dur: 0.07, q: 1, gain: 0.11 * v, filter: 'lowpass' });
    },
    // one deep drum, the ground answering it (struck on the show's beats)
    cardDrum(t, v) {
      this._note({ at: t, hz: 96, to: 44, dur: 0.38, type: 'sine', gain: 0.22 * v });
      this._noise({ at: t, hz: 260, to: 90, dur: 0.16, q: 0.8, gain: 0.12 * v, filter: 'lowpass' });
    },
    // timber and iron rolling: a long low rumble and the creak of an axle
    cardRumble(t, v) {
      this._noise({ at: t, hz: 240, to: 70, dur: 2.2, q: 0.7, gain: 0.22 * v, filter: 'lowpass', rate: 0.45, atk: 0.25 });
      this._note({ at: t, delay: 0.3, hz: 190, to: 150, dur: 0.32, type: 'square', gain: 0.035 * v, lp: 900 });
      this._note({ at: t, delay: 1.1, hz: 175, to: 140, dur: 0.36, type: 'square', gain: 0.03 * v, lp: 800 });
    },
    // the ranks rise: a climbing run, then the chord it was climbing to
    cardRanks(t, v) {
      [494, 587, 784].forEach((hz, i) => this._note({ at: t, delay: i * 0.12, hz, dur: 0.3, type: 'triangle', gain: 0.08 * v }));
      [784, 1175].forEach(hz => this._note({ at: t, delay: 0.42, hz, dur: 1.2, type: 'sine', gain: 0.07 * v, atk: 0.04 }));
      this._note({ at: t, delay: 0.42, hz: 98, dur: 0.9, type: 'sine', gain: 0.18 * v });
    },
    // the legion: a bare brass fifth swelling, then the full chord a fourth
    // higher over a deep bass (the march's drums are struck on the show's
    // beats, Deck.armyFx.beats)
    cardFanfare(t, v) {
      [196, 294].forEach(hz => this._note({ at: t, hz, dur: 0.9, type: 'sawtooth', gain: 0.07 * v, lp: 1100, atk: 0.12 }));
      [262, 330, 392].forEach(hz => this._note({ at: t, delay: 0.75, hz, dur: 1.5, type: 'sawtooth', gain: 0.065 * v, lp: 1300, atk: 0.1 }));
      this._note({ at: t, delay: 0.75, hz: 65, dur: 1.4, type: 'sine', gain: 0.2 * v });
    },
    // the ancestors: a drone from under the ground, a pale choir, a shimmer
    // (the ground's thud under it is the show's first beat: a drum)
    cardHost(t, v) {
      this._note({ at: t, hz: 55, dur: 5.5, type: 'sine', gain: 0.24 * v, atk: 0.8 });
      this._note({ at: t, hz: 82.5, dur: 5.0, type: 'sine', gain: 0.12 * v, atk: 1.0 });
      [440, 659, 880].forEach((hz, i) => this._note({ at: t, delay: 0.6 + i * 0.6, hz, dur: 3.2, type: 'sine', gain: 0.05 * v, atk: 0.9 }));
      this._noise({ at: t, delay: 0.3, hz: 5200, to: 2600, dur: 3.6, q: 0.6, gain: 0.04 * v, atk: 1.0 });
    },
    // the host fades: an airy fall, the choir going home
    cardFade(t, v) {
      this._noise({ at: t, hz: 3800, to: 900, dur: 2.0, q: 0.6, gain: 0.05 * v, atk: 0.3 });
      [880, 659, 523].forEach((hz, i) => this._note({ at: t, delay: i * 0.35, hz, to: hz * 0.98, dur: 1.4, type: 'sine', gain: 0.045 * v, atk: 0.3 }));
    },
  });
}

/* ---------------- THE CARDS ---------------- */
{
  const A = Deck.armyFx, TLs = () => CFG.TILE;
  // Small props are drawn once, at twice their largest world size. Keep
  // color ramps and rim widths independent of zoom and device density.
  const props = new Map();
  function prop(key, w, h, paint) {
    if (props.has(key)) return props.get(key);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const p = c.getContext('2d');
    paint((x, y, a, b, color) => { p.fillStyle = color; p.fillRect(x, y, a, b); });
    props.set(key, c);
    return c;
  }

  // A rolled blanket, leather flap, two bindings, and a brass clasp.
  function satchel(i) {
    return prop('satchel' + i, 22, 24, r => {
      const cloth = [['#254553','#427581','#94cbb4'], ['#733228','#b65332','#ffa959'], ['#524125','#a57334','#ffdc87']][i];
      const ink = '#291926', deep = '#663028', tan = '#b06534', lip = '#ecaa57';
      r(3, 4, 16, 19, ink); r(5, 22, 12, 2, ink); r(1, 10, 20, 10, ink);
      r(4, 8, 14, 13, deep); r(5, 13, 12, 7, tan); r(6, 20, 9, 1, '#8e4426');
      r(5, 7, 12, 8, ink); r(5, 8, 12, 5, '#d6853d'); r(6, 12, 9, 2, tan);
      r(2, 1, 18, 9, ink); r(0, 3, 22, 5, ink); r(4, 0, 14, 1, ink);
      r(2, 3, 18, 5, cloth[0]); r(3, 2, 15, 4, cloth[1]); r(3, 2, 14, 2, cloth[2]);
      r(17, 4, 2, 3, cloth[2]); r(3, 12, 1, 5, tan);
      for (const x of [5, 14]) {
        r(x, 1, 3, 8, deep); r(x, 1, 1, 7, lip); r(x, 15, 2, 6, deep);
      }
      r(9, 11, 4, 7, deep); r(9, 13, 4, 3, '#efe389'); r(10, 14, 2, 1, '#9e5430');
    });
  }

  function trackSteps(g, s, m, u, x, foot) {
    // Only leave prints where the traveller has actually walked. Sampling
    // by distance keeps the spacing the same on fast and slow displays.
    const trail = m.road || (m.road = { x, foot, sign: 1, prints: [] });
    const dx = x - trail.x, dy = foot - trail.foot, len = Math.hypot(dx, dy);
    if (len > 8 && Units.moving(u)) {
      const vx = dx / len, vy = dy / len;
      const turn = trail.sign *= -1;
      trail.prints.push({ x: x - vx * 5 + vy * turn * 2, y: foot - vy * 5 - vx * turn, t: s.t, vx, vy });
      trail.x = x; trail.foot = foot;
    }
    while (trail.prints.length && s.t - trail.prints[0].t > .55) trail.prints.shift();
    if (trail.prints.length === 0) return;
    g.save();
    for (const step of trail.prints) {
      const q = (s.t - step.t) / .55, k = 1 - q;
      g.globalAlpha = .48 * k;
      g.fillStyle = '#583130';
      g.beginPath();
      g.ellipse(step.x, step.y, 2.4, 1.3, Math.atan2(step.vy * .53, step.vx), 0, Math.PI * 2); g.fill();
      g.globalAlpha = k * k * .68;
      g.fillStyle = '#ffcc81';
      g.beginPath();
      g.ellipse(step.x - step.vx * q * 4, step.y - q * 5, 1.4 + q * 3, .9 + q * 2, 0, 0, 6.284); g.fill();
    }
    g.restore();
  }

  // A warm guiding light on the lead traveller, moving on a short arc
  // below the hand. On arrival it dissolves into the welcome at the door.
  function waylight(g, x, y, t, dir, strength) {
    if (strength <= 0) return;
    const lamp = prop('copper', 12, 18, r => {
      r(3, 0, 6, 6, '#372034'); r(4, 2, 4, 3, '#e5a24d'); r(1, 6, 10, 11, '#49222a');
      r(0, 5, 12, 3, '#362030'); r(1, 5, 10, 1, '#ffad49'); r(3, 8, 6, 6, '#fe7a1c');
      r(4, 8, 4, 6, '#ffd04d'); r(4, 10, 3, 4, '#fff8c4'); r(2, 15, 7, 1, '#e59042');
    });
    const px = x + dir * (8 + Math.sin(11 * t) * .85), py = y - 10 + Math.sin(18 * t);
    R.fxGlow(g, px, py, 10 + Math.sin(t * 7), .66 * strength, 'bronze', { core: .22, soft: 1.45 });
    g.save(); g.globalAlpha = strength; g.imageSmoothingEnabled = false;
    g.drawImage(lamp, Math.round(px - 3), Math.round(py - 5), 6, 9);
    g.restore();
  }

  // Two overlapping curves of falling water break into beads at the tips.
  function launchSurf(g, x, y, q, id) {
    const water = '#94e4dc', high = '#f3ffff';
    g.save();
    for (let j = 0; j < 16; j++) {
      const t = q * 1.3 - (j % 4) * .105;
      if (t < 0 || t >= 1) continue;
      const a = j * 2.399 + id, rad = 12 + Math.sqrt(t) * (15 + 3 * (j % 4));
      const dx = Math.cos(a), dy = Math.sin(a) * .43;
      const px = x + rad * dx, py = y + rad * dy;
      const lift = Math.sin(Math.PI * t) * (6 + (j % 5) * 2);
      g.globalAlpha = Math.min(1, (1 - t) * 2.5);
      g.fillStyle = water;
      g.beginPath();
      g.moveTo(px - dx * 8, py - dy * 8);
      g.quadraticCurveTo(px - dx * 5, py - lift * .55, px, py - lift);
      g.quadraticCurveTo(px - dx * 2, py - lift * .2, px + dx * 2, py + 1);
      g.fill();
      g.fillStyle = high;
      g.beginPath(); g.ellipse(px, py - lift, 1.4, 1.9, dx * .6, 0, 6.284); g.fill();
      g.beginPath(); g.ellipse(px + 2 * dx, py, 3.7, 1.1, dy, 0, 6.284); g.fill();
    }
    g.restore();
  }

  // A brief, broken glint travelling along the actual metal, never a
  // screen-sized cross over the soldier's face.
  function steelCatch(g, x, y, q, tone, shield) {
    const f = Math.sin(Math.PI * Math.sqrt(q));
    if (f < .02) return;
    const px = x + (q - .5) * (shield ? 8 : 3);
    const py = y + (q - .5) * (shield ? 3 : -9);
    R.fxGlow(g, px, py, 3.7 + f * 2.4, f * .9, tone, { core: .28, soft: 1.45 });
    A.lineLight(g, c => {
      c.beginPath();
      if (shield) c.ellipse(x, y, 6 + q, 7, -.32, q * 2 - 3.1, q * 2 - .68);
      else { c.moveTo(px - 1.6, py + 4 * f); c.lineTo(px + 1, py - 3.5 * f); }
    }, 1.1, tone, f);
  }

  function salute(g, x, y, q, veteran) {
    if (q < 0 || q >= 1) return;
    const tone = veteran ? 'gold' : 'steel';
    const height = 4 + 9 * (1 - (1 - q) ** 3);
    const k = Math.min(1, 8 * q, (1 - q) * 2.2);
    A.lineLight(g, c => {
      c.beginPath();
      for (let i = 0; i < 2; i++) {
        const py = y - height - i * 3.8;
        c.moveTo(x - 4.7, py + 2.6); c.lineTo(x, py); c.lineTo(x + 4.7, py + 2.6);
      }
    }, 1.25, tone, k);
  }


  const sound = k => { if (typeof Sound !== 'undefined') Sound.play(k); };
  const show = (id, data) => (window.R && R.startCardShow) ? R.startCardShow(id, data) : null;
  // the summoned, as a show carries them: where they stand and when their
  // flash comes (render state only)
  const roster = (r, stag) => r.units.map((u, i) => ({ id: u.id, x: u.x, y: u.y, d: i * (stag || 0) / 1000 }));
  // the units a show follows, live (a unit gone is simply not drawn)
  const live = id => Units.get(id);
  // a muster's common ground: the doorstep's dust-gold ring, the units'
  // glints as each steps out of its light, motes over the door
  const muster = (g, s, p, col, rings, glints) => {
    const TL = TLs(), fx = s.mx * TL, fy = s.my * TL;
    for (let k = 0; k < rings; k++) {
      const q = (p - k * 0.12) / 0.6;
      if (q > 0 && q < 1) A.ring(g, fx, fy, TL * (0.6 + q * (2.2 + k * 0.6)), 22 + k * 6, col, 0.8 * (1 - q));
    }
    if (glints) for (const m of s.units) {
      const q = (s.t - m.d - 0.25) / 0.45;
      if (q <= 0 || q >= 1) continue;
      const u = live(m.id);
      if (!u) continue;
      A.glint(g, u.x * TL + 4, u.y * TL - TL * 0.55, 1 + (q < 0.5 ? 1 : 0), '255,248,220', 1 - q);
    }
  };

  /* the army cards share ONE apply: summon the list, stamp what the card
     stamps, start the show, sound the voice, say it plainly in the log */
  /* the army cards land on the FAN (Deck.summonFan) and hold there; the
     Stone tier's villagers (o.fan unset) keep the old doorstep muster */
  const summonCard = (id, list, o) => {
    const fan = o.fan && Deck.summonFan;
    const r = fan ? Deck.summonFan(list, { stagger: o.stagger, hold: o.hold, beam: o.flash, dust: o.dust, stamp: o.stamp, tone: o.tone, cinema: o.cinema })
      : Deck.summon(list, { stagger: o.stagger, hold: o.hold, together: o.together, flash: o.flash, dust: o.dust, stamp: o.stamp, tone: o.tone });
    if (!r.ok) return r;
    if (o.after) o.after(r);
    for (const k of o.voices || []) sound(k);
    if (o.horn && window.R && R.startHorn) R.startHorn(r.x, r.y);
    if (o.startle && window.R && R.startle) R.startle(r.x, r.y, o.startle);
    const units = fan ? r.units.map((u, i) => ({ id: u.id, x: u.x, y: u.y, d: r.at[i] })) : roster(r, o.stagger);
    // the muster's middle: the fan's own centre, or the old doorstep
    const mid = fan ? { x: units.reduce((a, m) => a + m.x, 0) / units.length, y: units.reduce((a, m) => a + m.y, 0) / units.length }
      : { x: r.first.x + 0.5, y: r.first.y + 0.5 };
    show(id, Object.assign({ x: r.x, y: r.y, mx: mid.x, my: mid.y, units, free: r.free }, o.data || {}));
    Deck.say(o.log(r));
    return { ok: true, x: r.x, y: r.y, units: r.units.map(u => u.id), msg: o.msg ? o.msg(r) : undefined };
  };
  const PLURAL = { villager: 'villagers', defender: 'Defenders', axeman: 'Axemen', elite: 'Bronze Champions',
    marksman: 'Fire Archers', lancer: 'Lancers', trebuchet: 'Trebuchets' };

  Object.assign(Deck.FX, {
    /* STONE — Willing Hands: three villagers at the Town Center. They may
       take the town over its population cap (Units.spawn never checks it);
       training waits until there is room again — the card's own words, true
       at the hall's ceiling (CFG.TC_POP_CAP) too, which "until houses catch
       up" was not.

       THEY WALK UP, AS THE CARD SAYS (the playtest's critics: "the card's
       flavour text says strangers walk up; the play shows them
       materialising" — out of the same cream bars as the goods, two of the
       three walking off overlapped into one sprite). They come out of the
       treeline (or in from the edge of the view) on ground the player knows
       and can walk from (arrival — never across water from the door), in
       single file half a tile apart, packs on their backs, along a short
       dotted path of soft pale beads; and each joins with a small burst of
       gold light at the door (a ring, a spark, motes — smooth, at the
       device's own resolution). With nowhere for them to come from (a hall boxed in), they
       step out of the doorstep as before (summonCard). */
    willing_hands: {
      at: 'tc', KIND: 'villager', N: 3, STAGGER: 170, HOLD: 0.4,
      GAP: 0.24,             // seconds between one stranger setting off and the next (≈ half a tile at their pace)
      FROM: [4.5, 9],        // how far from the hall's middle they come from (tiles)
      can() { return Deck.summonCan(this.KIND); },
      /* where they come from: open ground the player has explored, that the
         door can be walked to from, FROM tiles out — the edge of a wood first
         (out of the trees), then ground on screen, nearest the middle of the
         band; a hash of the tile breaks ties (no RNG is drawn) */
      arrival(tc, door) {
        const W = CFG.W, reach = Path.reachFrom([door]);
        const hx = Bld.cx(tc), hy = Bld.cy(tc), v = R.viewTiles ? R.viewTiles() : null, [d0, d1] = this.FROM;
        let best = null, bs = Infinity;
        for (let y = Math.floor(hy - d1); y <= hy + d1; y++) for (let x = Math.floor(hx - d1); x <= hx + d1; x++) {
          if (!MapGen.onBoard(x, y)) continue;
          const i = y * W + x, d = Math.hypot(x + 0.5 - hx, y + 0.5 - hy);
          if (d < d0 || d > d1 || !reach || !reach[i] || !S.map.explored[i] || !Bld.spawnRoom('P', 'land', x, y)) continue;
          let tree = false;
          for (let dy = -1; dy <= 1 && !tree; dy++) for (let dx = -1; dx <= 1; dx++)
            if (MapGen.inB(x + dx, y + dy) && S.map.terrain[(y + dy) * W + x + dx] === T.FOREST) { tree = true; break; }
          const onS = v && x >= v.x0 + 0.5 && x <= v.x1 - 1.5 && y >= v.y0 + 1.5 && y <= v.y1 - 2;
          const sc = (tree ? 0 : 3) + (onS ? 0 : 5) + Math.abs(d - (d0 + d1) / 2) * 0.5 + ((Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0) / 4294967296 * 0.4;
          if (sc < bs) { bs = sc; best = { x, y }; }
        }
        return best;
      },
      apply() {
        const d = Deck.summonDoor(this.KIND);
        if (d.why) return { ok: false, why: d.why };
        const { tc, first } = d, from = this.arrival(tc, first);
        if (!from) {
          return summonCard('willing_hands', [{ kind: this.KIND, n: this.N }], {
            stagger: this.STAGGER, hold: this.HOLD, voices: ['cardHands'], tone: 'pale',
            log: () => '👥 Three strangers walk up to your Town Center, asking for a roof and a job. They are yours now.',
            msg: () => 'Willing Hands: three strangers at your door, asking for a roof and a job — +3 villagers.',
          });
        }
        // in a short file along the way in, the leader nearest the town
        const hx = Bld.cx(tc), hy = Bld.cy(tc);
        let dx = from.x + 0.5 - hx, dy = from.y + 0.5 - hy;
        const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
        const units = [];
        for (let i = 0; i < this.N; i++) {
          const u = Units.spawn(this.KIND, 'P', from.x, from.y, { card: true });
          const px = from.x + 0.5 + dx * i * 0.3, py = from.y + 0.5 + dy * i * 0.3;
          if (Path.passable(Math.floor(px), Math.floor(py), 'P')) { u.x = px; u.y = py; }
          units.push(u);
        }
        // they stop on their own side of the door, never walked round the hall
        const reach = Path.reachFrom([first]);
        const m = MapGen.findNear(Math.round(first.x + dx * 1.5), Math.round(first.y + dy * 1.5), 3,
          (x, y) => Path.passable(x, y, 'P') && !Bld.at(x, y) && !!reach && !!reach[y * CFG.W + x]) || first;
        Units.formationMove(units, m.x, m.y, 'land');
        units.forEach((u, i) => {
          const t = u.task;
          if (!t || t.type !== 'move') return;
          u.task = { type: 'muster', x: t.x, y: t.y, wait: 0.25 + i * this.GAP };
          u.path = null; u.pathI = 0;
        });
        sound('cardHands');
        show('willing_hands', { x: hx, y: hy, mx: m.x + 0.5, my: m.y + 0.5, fx: from.x + 0.5, fy: from.y + 0.5, walk: true,
          units: units.map((u, i) => ({ id: u.id, x: u.x, y: u.y, d: 0.25 + i * this.GAP })), joined: {} });
        Deck.say('👥 Three strangers walk up to your Town Center, asking for a roof and a job. They are yours now.');
        let wood = false;
        for (let dy = -1; dy <= 1 && !wood; dy++) for (let dx2 = -1; dx2 <= 1; dx2++)
          if (MapGen.inB(from.x + dx2, from.y + dy) && S.map.terrain[(from.y + dy) * CFG.W + from.x + dx2] === T.FOREST) { wood = true; break; }
        return { ok: true, x: hx, y: hy, units: units.map(u => u.id),
          msg: 'Willing Hands: three strangers walk up out of the ' + (wood ? 'trees' : 'fields') + ', asking for a roof and a job — +3 villagers.' };
      },
      packArt() {
        if (!this._pack) {
          const strip = document.createElement('canvas');
          strip.width = 66; strip.height = 24;
          const g = strip.getContext('2d');
          for (let i = 0; i < 3; i++) g.drawImage(satchel(i), i * 22, 0);
          this._pack = strip;
        }
        return this._pack;
      },
      // Packs ride with the shoulders. Footprints fade in the ground pass.
      show: {
        ms: 6500, layers: ['ground', 'world'],
        draw(g, s, p, dt, layer) {
          const TL = CFG.TILE;
          if (!s.walk) {
            // (no way in: they step out of the doorstep's light, as before)
            if (layer !== 'world') return;
            muster(g, s, p, 'steel', 1, true);   // (the 'pale' tone rims olive this small)
            A.motes(g, s.mx * TL, s.my * TL, 6, s.t, 3, 'bronze', 1 - p, 10, TL * 1.2);
            return;
          }
          const lead = s.units.length ? live(s.units[0].id) : null;
          const stand = u => { const lean = R.workLean ? R.workLean(u) : null; return { wx: (lean ? lean.x : u.x) * TL, foot: (lean ? lean.y : u.y) * TL + TL / 2 - CFG.SPRITE_LIFT }; };
          if (layer === 'ground') {
            R.clipBoard(g, () => {
              for (const m of s.units) {
                const u = live(m.id);
                if (!u) continue;
                const { wx, foot } = stand(u);
                trackSteps(g, s, m, u, wx, foot);
              }
              // Light on the doorstep grows as the travellers approach.
              if (lead) {
                const reach = Math.max(0, 1 - Math.hypot(lead.x - s.mx, lead.y - s.my) / 6);
                R.fxGlow(g, s.mx * TL, s.my * TL + 8, 24, reach * Math.min(.68, (1 - p) * 2), 'bronze', { squash: .46, soft: 1.6 });
              }
              // the welcome's ring of gold light, running out round their feet
              for (const m of s.units) {
                const u = live(m.id), j = s.joined[m.id];
                if (!u || j == null) continue;
                const q = (s.t - j) / 0.45;
                if (q < 0 || q >= 1) continue;
                const { wx, foot } = stand(u), e = 1 - (1 - q) * (1 - q), k = 1 - q;
                R.fxRing(g, wx, foot - 1, 5 + e * 13, k, 'gold', { squash: 0.5, css: 2.2 * (0.5 + 0.5 * k) });
              }
            });
            return;
          }
          const guide = s.units[0];
          for (const m of s.units) {
            const u = live(m.id);
            if (!u) continue;
            const joined = s.joined[m.id];
            // at the door they join: the pack is set down, a small burst of gold light
            if (joined == null && Math.hypot(u.x - s.mx, u.y - s.my) < 1.4 && !Units.moving(u)) s.joined[m.id] = s.t;
            const { wx, foot } = stand(u);
            if (s.joined[m.id] == null) {
              // the pack rides on the back — behind the way they walk, at the shoulder
              const prev = s['p' + m.id] || { x: u.x, y: u.y }, mx2 = u.x - prev.x, my2 = u.y - prev.y;
              s['p' + m.id] = { x: u.x, y: u.y };
              const side = Math.abs(mx2) > Math.abs(my2) * 0.6 ? -Math.sign(mx2) : 0, toward = my2 > Math.abs(mx2) * 0.6;
              const pack = this.packArt(), src = (m.id % 3) * 22;
              const step = Units.moving(u) ? Math.round(1.15 * Math.sin(16 * s.t + m.id)) : 0;
              const sx = side || (m.id % 2 ? 1 : -1);
              g.save();
              g.imageSmoothingEnabled = false;
              if (toward) {
                g.drawImage(pack, src, 0, 22, 10, Math.round(wx + sx * 4 - 5), Math.round(foot - 24) + step, 10, 5);
              } else {
                g.drawImage(pack, src, 0, 22, 24, Math.round(wx + side * 5 - 5), Math.round(foot - 21) + step, 10, 11);
              }
              g.restore();
              if (m === guide) waylight(g, wx, foot, s.t, -sx, Math.min(1, s.t * 5, (1 - p) * 4));
            } else {
              // the welcome (its ring is on the ground, above): a spark at
              // its heart that shrinks as it goes, and four motes flung clear
              // — smooth, at the device's own resolution (it was a ring of
              // hard 2px squares over a 4px block)
              const q = (s.t - s.joined[m.id]) / 0.45;
              if (q >= 0 && q < 1) {
                const e = 1 - (1 - q) * (1 - q), k = 1 - q;
                if (m === guide) waylight(g, wx, foot - e * 6, s.t, 1, k * k);
                R.fxSpark(g, wx + (m === guide ? 8 : 1), foot - e * 6 - 10, 3.5, k, 'gold');
                R.fxGlow(g, wx, foot - 7, 6 + 6 * e, k, 'bronze', { soft: 1.4 });
                for (let j = 0; j < 4; j++) {
                  const th = j * 1.571 + 0.785 + m.id * 0.6, rr = 4 + e * 11;
                  R.fxDot(g, wx + Math.cos(th) * rr, foot - 6 + Math.sin(th) * rr * 0.6 - e * 6, 1.3, k, 'gold');
                }
              }
            }
          }
        },
      },
    },

    /* BRONZE — War Band: five of the best infantry the player can field,
       by the best FINISHED Barracks (a hall mid-upgrade still trains at its
       old level, so it still counts at its old level): Defenders at Lv 1 or
       with no Barracks at all, Axemen at Lv 2, Bronze Champions at Lv 3. */
    war_band: {
      at: 'tc', N: 5, STAGGER: 100, HOLD: 1.2, KINDS: ['defender', 'defender', 'axeman', 'elite'],
      kind() {
        let lv = 0;
        for (const b of S.buildings) if (b.owner === 'P' && b.key === 'barracks' && Bld.done(b)) lv = Math.max(lv, b.level || 1);
        return this.KINDS[Math.min(3, lv)];
      },
      can() { return Deck.summonCan(this.kind()); },
      apply() {
        const k = this.kind();
        return summonCard('war_band', [{ kind: k, n: this.N }], {
          fan: true, stagger: this.STAGGER, hold: this.HOLD, voices: ['cardWarHorn'], horn: true, tone: 'bronze',   // the Bronze tier's light
          log: () => '⚔️ The war band: five ' + PLURAL[k] + ' march out of your Town Center.',
          msg: () => 'War Band: five ' + PLURAL[k] + ' march out of your Town Center.',
        });
      },
      // the horn's gold rings go out over the village (R.startHorn); five
      // bronze beams come down one after another, one on each man's place,
      // and the band holds its two ranks facing out before it is free
      show: {
        ms: 2000, layers: ['ground', 'world'],
        draw(g, s, p, dt, layer) {
          A.arrive(g, s, layer, 'bronze');
          if (layer === 'world') spears(g, s, 0.38);
        },
      },
    },

    /* BRONZE — Hunter's Pack: three war-wolves (the rules are on Deck above:
       PACK, packSense, packLeash, packHome; the look is warWolfKey). Each
       one's own place by the hall (u.den) is where its march out ends. */
    hunters_pack: {
      at: 'tc', KIND: 'wolf', N: 3, STAGGER: 120, HOLD: 1.5,
      can() { return Deck.summonCan(this.KIND); },
      apply() {
        const P = Deck.PACK;
        return summonCard('hunters_pack', [{ kind: this.KIND, n: this.N }], {
          fan: true, stagger: this.STAGGER, hold: this.HOLD, voices: ['cardHowl'], startle: 12, dust: false, tone: 'bronze',
          stamp(u) { u.warWolf = true; u.hp = u.maxhp = P.hp; u.atk = P.atk; u.speed = P.speed; },
          after: r => Deck.FX.hunters_pack.dens(r),
          log: () => '🐺 Three war-wolves join you at your Town Center. They keep the ground round the hall.',
        });
      },
      /* EACH WOLF ITS OWN PLACE (u.den): the slot its march out ends on —
         but Units.formationMove packs TWO of a kind to a tile, so the slots
         dealt to three wolves are two tiles, and a pack that rests on its
         dens the whole run read as two wolves. A slot already taken (by a
         packmate, or by someone standing still on it) gives way to the
         nearest open tile the doorstep can walk to, and the wolf's march
         is re-aimed at it. */
      dens(r) {
        const W = CFG.W, taken = new Set(), reach = Path.reachFrom([r.first]);
        const still = new Set();
        for (const o of S.units) if (r.units.indexOf(o) < 0 && !Units.moving(o)) still.add((o.y | 0) * W + (o.x | 0));
        const open = (x, y) => Path.passable(x, y, 'P') && !Bld.at(x, y) && (!reach || !!reach[y * W + x]) && !taken.has(y * W + x);
        for (const u of r.units) {
          const t = u.task;
          let d = t && t.x != null ? { x: t.x, y: t.y } : { x: u.x | 0, y: u.y | 0 };
          if (!open(d.x, d.y) || still.has(d.y * W + d.x)) {
            const f = MapGen.findNear(d.x, d.y, 4, (x, y) => open(x, y) && !still.has(y * W + x)) || MapGen.findNear(d.x, d.y, 4, open);
            if (f) d = f;
          }
          taken.add(d.y * W + d.x);
          u.den = { x: d.x, y: d.y };
          // a wolf that landed on its den holds there; one whose place gave
          // way walks to its den when the hold lets it go
          if (t && t.type === 'muster') { t.x = d.x; t.y = d.y; if ((u.x | 0) !== d.x || (u.y | 0) !== d.y) t.stay = false; }
          else if (t && t.type === 'move' && (t.x !== d.x || t.y !== d.y)) { Units.moveTo(u, d.x, d.y); if (u.task) u.task.home = true; }
        }
      },
      /* AT HEEL: three bronze beams come down at the hall's side, one after
         another, and each wolf lands on its own place IN the beam — at heel,
         facing out, held there for its beat (FAN: hold) — and as it lands it
         HOWLS: two arcs of cold pale light going up off its head, the second
         a beat behind the first, and its breath rising off the muzzle in soft
         puffs — smooth strokes at the device's own resolution (they were
         rows of hard 2px cells, which read as confetti). The
         tribe's dye is worn on the wolf (its collar, Deck.warWolfKey) and
         nowhere on the ground: the first cut's dotted dye rings at its feet
         read as "cyan dots" pointing at nothing. No boots, no dust
         (`dust: false`): the first cut's grey doorstep clouds were the loudest
         thing in the still, and the dash out to a den four tiles off — half
         off the screen — is gone with the march. */
      show: {
        ms: 2200, layers: ['ground', 'world'],
        draw(g, s, p, dt, layer) {
          A.arrive(g, s, layer, 'bronze');
          if (layer !== 'world') return;
          const TL = CFG.TILE;
          for (const m of s.units) {
            const u = live(m.id), hq = (s.t - m.d - 0.15) / 0.6;
            if (!u || hq <= 0 || hq >= 1) continue;
            // the howl: arcs of pale light over the head, widening, climbing
            // and thinning as they go — smooth strokes at the device's own
            // resolution (A.lineLight), never a row of cells
            const B = R.unitBox(u), hx = u.x * TL, hy = R.frameTop(u.y, B, B) + B * 0.3;
            // Cold breath curls above the tilted muzzle and breaks away.
            const wind = Math.sin(u.id * 8.7) > 0 ? 1 : -1;
            A.lineLight(g, path => {
              const r = 3 + hq * 12, up = hy - 4 - hq * 14;
              path.beginPath();
              path.moveTo(hx + wind * 3, hy - 2);
              path.bezierCurveTo(hx + wind * r, up + 6, hx - wind * r * .55, up, hx + wind * 8, up - 4);
            }, 1.3 * (1 - hq) + .4, A.HOWL, .62 * Math.sin(Math.PI * hq));
            for (let w = 0; w < 2; w++) {
              const q = hq * 1.25 - w * 0.3;
              if (q <= 0 || q >= 1) continue;
              const rr = 4 + q * 12, cy = hy - q * 6, k = 1 - q;
              A.lineLight(g, q2 => { q2.beginPath(); q2.ellipse(hx, cy, rr, rr * 0.8, 0, -2.45, -0.69); },
                (1.5 * k + 0.35) * R.fxPx(g), A.HOWL, Math.min(1, k * 1.4));
            }
            // its breath, rising off the muzzle: three soft pale puffs,
            // growing and thinning out as they climb
            for (let k = 0; k < 3; k++) {
              const lift = (hq * 1.3 + k * 0.22) % 1, a = lift < 0.15 ? lift / 0.15 : 1 - (lift - 0.15) / 0.85;
              R.fxGlow(g, u.x * TL + (k - 1) * 3 + lift * 4, u.y * TL - TL * 0.5 - lift * TL * 0.5, 2.2 + lift * 4, 0.7 * a, A.HOWL, { soft: 1.4 });
            }
          }
        },
      },
    },

    /* IRON — Iron Legion: six Bronze Champions. Their arrival is a drum's:
       three deep beats under the horn, the ground answering each. */
    iron_legion: {
      at: 'tc', KIND: 'elite', N: 6, STAGGER: 100, HOLD: 1.2,
      can() { return Deck.summonCan(this.KIND); },
      apply() {
        return summonCard('iron_legion', [{ kind: this.KIND, n: this.N }], {
          fan: true, stagger: this.STAGGER, hold: this.HOLD, voices: ['cardWarHorn'], horn: true,
          log: () => '🛡️ Six Bronze Champions march out of your Town Center.',
        });
      },
      /* THE IRON TIER'S STEP UP from the War Band below it: a SHORT HELD
         BEAT — the day dims a step and a half-letterbox closes in while the
         six come out — and each champion's shield catching the sun IN TURN,
         a big four-point flare and a ring of light round the boss, one after
         another down the line; the steel ring and the drums under it. (The
         first cut was the War Band's muster with a second ring, and read as
         the same card.) */
      show: {
        ms: 2600, layers: ['ground', 'world', 'sky'],
        draw(g, s, p, dt, layer) {
          if (layer === 'sky') {
            // (no bars: the cinema cut is the Imperial tier's — CINEMA)
            const hold = p < 0.06 ? p / 0.06 : p < 0.5 ? 1 : Math.max(0, 1 - (p - 0.5) / 0.2);
            g.save(); A.skyClip(g); A.shade(g, hold, '12,10,8', 1 / 6, 0.3); g.restore();
            return;
          }
          // a drum on every other landing, the ground answering each
          if (layer === 'world') { A.beats(s, s.t, landings(s, 2), 3, 0.22, 'cardDrum'); shields(g, s, 0.4, 'steel'); }
          A.arrive(g, s, layer, 'steel');
        },
      },
    },

    /* IRON — Siege Train: a Catapult and a Ballista — the engines without the
       hall Lv 3 and the Workshop they normally need, which is the card. */
    siege_train: {
      at: 'tc', LIST: [{ kind: 'catapult', n: 1 }, { kind: 'ballista', n: 1 }], STAGGER: 450, HOLD: 1.2,
      can() { return Deck.summonCan('catapult'); },
      apply() {
        return summonCard('siege_train', this.LIST, {
          // the show lays its own (smaller) dust under each engine: the
          // doorstep's boot-dust on top of it buried them
          fan: true, stagger: this.STAGGER, hold: this.HOLD, voices: ['cardRumble'], dust: false,
          log: () => '🪨 A Catapult and a Ballista roll out of your Town Center.',
        });
      },
      // timber and iron: each engine set down hard in its own steel beam —
      // the ground shakes, the dust skids out from under it, sparks fly off
      // the axles — a tile and a half from its fellow
      show: {
        ms: 2600, layers: ['ground', 'world'],
        draw(g, s, p, dt, layer) {
          const TL = CFG.TILE;
          A.arrive(g, s, layer, 'steel');
          if (layer !== 'world') return;
          A.beats(s, s.t, landings(s, 1), 5, 0.4);
          skid(s); swing(s);
          for (const m of s.units) {
            const q = (s.t - m.d) / 0.45;
            if (q <= 0 || q >= 1) continue;
            const cx = m.x * TL, cy = m.y * TL;
            if (q < 0.22) A.glint(g, cx, cy - 4, 4, 'white', 1 - q / 0.22 * 0.5);   // the axle strikes
            // the sparks off the axles: each a hot head on a short tapering
            // streak (A.streak — where it was a moment ago to where it is),
            // flung up and falling back, white-hot, gold and bronze in turn,
            // thinning and fading as they cool. Light at the device's own
            // resolution, its hue under it (cells added over grass went lime)
            const a = q < 0.5 ? 1 : 1 - (q - 0.5) / 0.5, cp = R.fxPx(g);
            const at = (th, sp, qq) => {
              const rr = TL * (0.25 + qq * 1.15 * sp);
              return [cx + Math.cos(th) * rr, cy + Math.sin(th) * rr * 0.5 - qq * 10 + qq * qq * 14];   // flung up, falling back
            };
            for (let k = 0; k < 14; k++) {
              const th = k * 0.4488 + m.id, sp = 0.8 + ((k * 7) % 5) * 0.12;
              const [x, y] = at(th, sp, q), [x0, y0] = at(th, sp, Math.max(0, q - 0.2));
              const tone = k % 3 === 0 ? 'white' : k % 3 === 1 ? 'gold' : 'bronze', w = (k % 2 ? 1.2 : 1.7) * (1 - q * 0.5) * cp;
              A.streak(g, x0, y0, x, y, w * 0.2, w, tone, k % 3 === 0 ? a : 0.85 * a);
            }
          }
        },
      },
    },

    /* IRON — Black Ships (operator, build 247: "an iron card that is a level
       two dock with two fire ships that comes with it"): a Dock raised at
       LEVEL 2 on the open water nearest the hall (RANGE tiles at most, quay
       middle to hall middle), and two Fire Warships at its quay.
       THE CARD IS THE DOOR, as an origin card's gift is: the dock stands
       without the hall's Lv 2 gate (and so the warships without their own
       yard's storey), and nothing else bends — the site is one every other
       rule of Bld.canPlace accepts (open water, a walkable shore, ground the
       player has seen, never another tribe's yard, never a lesson's
       refusal), and the hulls need room at the quay. The dock is placed free
       and instant (a gift: it never passes Bld.finish, so it is no deed and
       scores nothing); the hulls are the card's people (Units.spawn {card}),
       so they eat like warships and count, as the card says.
       THE MOMENT: the play lands on the water (dest); the dock goes up
       through its own three raising stages under the Iron tier's steel light
       (show.veil, Master Builders' stages in js/deckfx-town.js — the dock
       simply stands where that file is not loaded), then each warship drops
       into the water in its own beam (A.arrive), throwing a ring of foam. */
    black_ships: {
      at: 'tc', KIND: 'fireship', N: 2, LEVEL: 2, RANGE: 14,
      RISE: 0.36,             // the share of the show the dock's three stages take
      SHIPS: [0.95, 1.45],    // seconds after the play each hull drops in
      NO_HALL: 'Your Town Center must stand.',
      NO_WATER: 'No open water for a dock within 14 tiles of your Town Center.',
      // up to n tiles of open water a hull may ride on beside a quay at (x, y)
      // — never the quay itself, which is not placed yet when a site is weighed
      berths(x, y, n) {
        const sz = Bld.size('dock'), out = [], W = CFG.W, taken = new Set();
        for (let k = 0; k < n; k++) {
          const s = MapGen.findNear(x, y, Bld.SPAWN_R, (tx, ty) =>
            !(tx >= x && tx < x + sz && ty >= y && ty < y + sz) && !taken.has(ty * W + tx) && Bld.spawnRoom('P', 'water', tx, ty));
          if (!s) break;
          taken.add(s.y * W + s.x); out.push(s);
        }
        return out;
      },
      // Bld.canPlace's own answer, but for the hall's level (the card's door)
      siteOk(x, y) {
        const c = Bld.canPlace('P', 'dock', x, y, { noCost: true, noSeal: true });
        if (!c.ok && c.code !== 'reqTC') return false;
        if (!c.ok) {
          // the gate came before the checks it skipped: ask them here
          const sz = Bld.size('dock');
          for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++)
            if (!S.map.explored[MapGen.idx(x + dx, y + dy)]) return false;
          // in another tribe's yard only beside an anchor of the player's own
          // (canPlace: the dock's free pass withdrawn there, BUILD_RANGE decides)
          if (Bld.foreignHome('P', x, y) && !Bld.list('P').some(z => (z.key === 'warcamp' || !z.outpost) &&
            Math.hypot(z.x - x, z.y - y) <= CFG.BUILD_RANGE)) return false;
        }
        return this.berths(x, y, this.N).length >= this.N;
      },
      // the nearest such site to the hall, nearest first, a row then a column breaking ties
      find() {
        const tc = Bld.tcOf('P');
        if (!tc) return null;
        const hx = Bld.cx(tc), hy = Bld.cy(tc), R0 = this.RANGE, cand = [];
        for (let y = Math.floor(hy - R0 - 1); y <= hy + R0; y++) for (let x = Math.floor(hx - R0 - 1); x <= hx + R0; x++) {
          if (!MapGen.onBoard(x, y) || S.map.terrain[MapGen.idx(x, y)] !== T.WATER) continue;
          const d = Math.hypot(x + 1 - hx, y + 1 - hy);
          if (d <= R0) cand.push({ x, y, d });
        }
        cand.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
        for (const c of cand) if (this.siteOk(c.x, c.y)) return { x: c.x, y: c.y };
        return null;
      },
      // asked every time the sheet is drawn: kept for a second per world and town
      site() {
        const now = typeof performance !== 'undefined' ? performance.now() : 0, k = this._memo;
        if (k && k.S === S && k.gen === Bld._blockGen && now - k.t < 1000) return k.site;
        const site = this.find();
        this._memo = { S, gen: Bld._blockGen, t: now, site };
        return site;
      },
      dest() { const s = this.site(); return s ? { x: s.x + 1, y: s.y + 1 } : null; },
      can() {
        if (!Bld.tcOf('P')) return { ok: false, why: this.NO_HALL };
        return this.site() ? { ok: true } : { ok: false, why: this.NO_WATER };
      },
      apply() {
        if (!Bld.tcOf('P')) return { ok: false, why: this.NO_HALL };
        this._memo = null;
        const s = this.find();
        if (!s) return { ok: false, why: this.NO_WATER };
        const spots = this.berths(s.x, s.y, this.N);
        const b = Bld.place('P', 'dock', s.x, s.y, { free: true, instant: true, noAutoAssign: true });
        if (!b) return { ok: false, why: this.NO_WATER };
        const def = Bld.def('dock'), lv = Math.min(this.LEVEL, def.levels.length), spec = def.levels[lv - 1];
        b.level = lv; b.maxhp = spec.hp; b.hp = spec.hp;
        // the yard's ranks at its new storey are fetched as a raised storey's are (build 207)
        if (window.Assets && Assets.wantYard) Assets.wantYard(b);
        G.reveal(s.x + 1, s.y + 1, spec.vision || 6);
        const units = [];
        spots.forEach((sp, i) => {
          const u = Units.spawn(this.KIND, 'P', sp.x, sp.y, { card: true });
          const d = this.SHIPS[i] != null ? this.SHIPS[i] : this.SHIPS[this.SHIPS.length - 1] + i * 0.5;
          units.push({ id: u.id, x: u.x, y: u.y, d });
          // unseen until its own beam lands (the show draws the beam: tone 'none')
          if (window.R && R.startSummon) R.startSummon(u.x, u.y, d * 1000, u.id, 'none');
        });
        show('black_ships', { bid: b.id, x: s.x + 1, y: s.y + 1, units });
        sound('cardBuild');
        const n = units.length, hulls = n === 1 ? 'a Fire Warship rides' : (n === 2 ? 'two' : n) + ' Fire Warships ride';
        Deck.say('⚓ Black Ships: a level ' + lv + ' Dock stands on the water by your town, and ' + hulls + ' at its quay.');
        return { ok: true, x: s.x + 1, y: s.y + 1, dock: b.id, units: units.map(m => m.id),
          msg: 'Black Ships: a level ' + lv + ' Dock on your nearest water, and ' + hulls + ' at its quay.' };
      },
      show: {
        ms: 2600, layers: ['ground', 'world'],
        // the dock's three raising stages in its own place, as Master Builders raises a building
        veil(g, b, s, p, bx, by, bw) {
          const MB = Deck.FX.master_builders;
          if (!s.bid || p >= this.RISE || !MB || !MB.stage) return false;
          return MB.stage(g, b, Math.min(2, Math.floor(p / (this.RISE / 3))), bx, by, bw);
        },
        draw(g, s, p, dt, layer) {
          const TL = CFG.TILE;
          // the hulls: each in its own steel beam, no clods on the water
          A.arrive(g, s, layer, 'steel', 1.6, { clods: false });
          if (layer !== 'world') return;
          A.beats(s, s.t, s.units.map(m => m.d).concat(s.units.length ? [s.units[s.units.length - 1].d + 0.3] : []), 3, 0.25,
            s.units.map(() => 'splash').concat(['cardWarHorn']));
          const b = Bld.get(s.bid), v = R.viewTiles();
          if (!b || !A.near(v, s.x, s.y, 4)) return;
          const sz = Bld.size(b), mid = s.x * TL, foot = (b.y + sz) * TL, top = b.y * TL - TL * 1.5;
          R.clipBoard(g, () => {
            // the column of the Iron tier's light over the rising dock, slammed
            // down, held over its stages, then drawn in to a thread
            const ST = this.RISE, up = Math.min(1, p / 0.06), down = p < ST + 0.1 ? 1 : Math.max(0, 1 - (p - ST - 0.1) / 0.25);
            if (down > 0) {
              const colTop = top - TL * 3, h = (foot - colTop) * (1 - Math.pow(1 - up, 3));
              R.fxBeam(g, mid, colTop + h, colTop, sz * TL * 0.34 * (0.15 + 0.85 * down), 0.75 * (0.4 + 0.6 * down), 'steel', { core: 1.2, fade: 0.32, foot: up >= 1 ? 0.5 * down : 0 });
            }
            // a ring of the light runs out over the water as the dock stands
            if (p > ST) {
              const q = (p - ST) / (1 - ST);
              if (q < 1) R.fxRing(g, mid, foot - TL * 0.4, sz * TL * (0.55 + q * 0.9), 0.9 * (1 - q), 'steel', { squash: 0.42, css: 2.4 * (1 - q * 0.5) });
            }
            // and each hull throws a ring of white foam as it drops in
            for (const m of s.units) {
              const q = (s.t - m.d) / 0.55;
              if (q < 0 || q >= 1) continue;
              const u = live(m.id), x = (u ? u.x : m.x) * TL, y = (u ? u.y : m.y) * TL + TL * 0.25;
              launchSurf(g, x, y, q, m.id);
              for (const [lag, k] of [[0, 1], [0.18, 0.7]]) {
                const qq = (q - lag) / (1 - lag);
                if (qq > 0 && qq < 1) R.fxRing(g, x, y, TL * (0.35 + qq * 0.9) * k, 0.85 * (1 - qq), 'white', { squash: 0.45, css: 2 * (1 - qq * 0.5) });
              }
            }
          });
        },
      },
    },

    /* IRON — Veterans: every land soldier rises one rank (the rules are on
       Deck above: RANK, promote, veteran). A soldier already a veteran has
       nowhere left to rise; with nobody who can, the card is kept. */
    veterans: {
      /* THE CARD LANDS ON THE ARMY, NOT THE HALL (judge g3): the ring went
         round an empty hall while the soldiers stood sixteen tiles off, and
         the camera was hauled from the army to the hall for a promotion
         nobody could see. It lands on `focus()` — the soldiers in sight if
         any are (their middle is on the screen, so DeckUI._dest leaves the
         camera where it is), else the biggest body of them, which the
         camera is brought to. */
      /* AND THE CLIMAX IS FRAMED (judge g3: "clipped by the left edge and
         the build bar"): an army in sight whose middle sits out at the edge
         of the view between the bars — outside its central half — has the
         camera brought to that middle, so the wave, the beams and the pips
         play in the open; one whose middle is already well in the view is
         left exactly where the player was looking. `still` (the apply's own
         read, after DeckUI._dest has framed it) never moves the camera. */
      at: 'focus',
      focus(still) {
        const all = Deck.landSoldiers().map(({ u, hull }) => hull || u);
        if (!all.length) return null;
        const seen = window.R && R.onScreen ? all.filter(u => R.onScreen(u.x, u.y)) : [];
        let set = seen;
        if (!set.length) {
          // the biggest body of them: the soldier with the most fellows within 6
          let best = all[0], bn = -1;
          for (const a of all) { const n = all.filter(b => Math.hypot(a.x - b.x, a.y - b.y) <= 6).length; if (n > bn) { bn = n; best = a; } }
          set = all.filter(b => Math.hypot(best.x - b.x, best.y - b.y) <= 6);
        }
        const f = { x: set.reduce((s, u) => s + u.x, 0) / set.length, y: set.reduce((s, u) => s + u.y, 0) / set.length };
        const V = !still && seen.length && Deck.fanView ? Deck.fanView() : null;
        if (V) {
          const TL = CFG.TILE, z = R.cam.z, sx = (f.x * TL - R.cam.x) * z, sy = (f.y * TL - R.cam.y) * z, h = V.bot - V.top;
          if (sx < V.vw * 0.25 || sx > V.vw * 0.75 || sy < V.top + h * 0.25 || sy > V.bot - h * 0.25) R.centerOn(f.x, f.y);
        }
        return f;
      },
      can() {
        const all = Deck.landSoldiers();
        if (!all.length) return { ok: false, why: 'You have no land soldier to raise.' };
        if (!all.some(({ u }) => Deck.RANK[u.kind] || !u.vet)) return { ok: false, why: 'Every soldier you have is already a veteran.' };
        return { ok: true };
      },
      apply() {
        const ok = this.can();
        if (!ok.ok) return ok;
        // the wave goes out from the army itself (focus: the soldiers in
        // sight, the camera already on them) — never from an empty hall
        const all = Deck.landSoldiers(), f = this.focus(true) || { x: 0, y: 0 };
        const hx = f.x, hy = f.y;
        let ranks = 0, vets = 0;
        const lit = [];
        for (const { u, hull } of all) {
          const to = Deck.RANK[u.kind];
          if (to) { Deck.promote(u, to); ranks++; }
          else if (!u.vet) { Deck.veteran(u); vets++; }
          else continue;
          const at = hull || u;
          lit.push({ id: u.id, hull: hull ? hull.id : 0, x: at.x, y: at.y, d: 0.12 + Math.min(1.6, Math.hypot(at.x - hx, at.y - hy) * 0.06) });
        }
        // the panel names a kind it no longer has (panelSig does not carry it)
        if (UI.sel) UI.renderPanel();
        sound('cardRanks');
        // (no whole-frame flash: gold laid over the meadow is a yellow-green
        // frame — the beams are the light)
        show('veterans', { x: hx, y: hy, lit, units: lit.map(l => ({ id: l.hull || l.id, x: l.x, y: l.y, d: l.d })) });
        // each one wears its new rank from the moment the wave reaches it
        const now = typeof performance !== 'undefined' ? performance.now() : 0;
        Deck._rankAt = new Map(lit.map(l => [l.id, now + (l.d + 0.1) * 1000]));
        const n = ranks + vets;
        Deck.say('🎖️ ' + n + ' soldier' + (n > 1 ? 's' : '') + ' rise a rank' +
          (ranks ? ' — ' + ranks + ' made champion' + (ranks > 1 ? 's' : '') : '') +
          (vets ? (ranks ? ', ' : ' — ') + vets + ' made veteran' + (vets > 1 ? 's' : '') : '') + '.');
        return { ok: true, x: hx, y: hy, units: lit.map(l => l.id),
          msg: 'Veterans: ' + n + ' soldier' + (n > 1 ? 's' : '') + ' rise a rank.' };
      },
      /* THE RANKS RISE (Iron tier): a shock ring of steel light rolls out
         from the army's middle (smooth, at the device's own resolution); as it reaches each soldier a steel beam comes
         down on him (Deck.armyFx.arrive, the summons' own light, in the
         ground pass under him), and HE FLASHES — his own pixels and no
         others (Deck.flashOf: the sprite drawn, the light laid source-atop
         on an offscreen canvas, every alpha of the frame kept): one white
         frame, then a bright wash with his detail showing through, then a
         gold one, each opaque and edged in a hard gold line — then his new
         rank pip rises off his head and settles where he will wear it for
         good (Deck.drawRank), a smooth star of its light flaring over it.
         The flash and the pip are HIS — his art, kept in hard pixels; the
         wave and the star are light. The first cut laid a translucent tan
         silhouette over a gold glow rectangle: a cut-out pasted on a box. */
      show: {
        ms: 2800, layers: ['ground', 'world'],
        draw(g, s, p, dt, layer) {
          const TL = CFG.TILE, v = R.viewTiles();
          A.arrive(g, s, layer, 'steel', 1, { clods: false, burst: false });
          if (layer !== 'world') return;
          // the wave rolling out from the army's middle: a shock ring of
          // steel light with a fainter twin behind it, thinning as it runs
          // (R.fxRing — smooth, at the device's own resolution)
          for (const [lag, aa] of [[0, 1], [0.1, 0.55]]) {
            const q0 = (s.t - lag) / 0.9;
            if (q0 <= 0 || q0 >= 1) continue;
            const r = TL * (0.6 + q0 * 7);
            R.fxRing(g, s.x * TL, s.y * TL + TL * 0.3, r, aa * (1 - q0 * q0), 'steel', { squash: 0.5, css: 3.2 * (1 - q0 * 0.6) });
          }
          for (const l of s.lit || []) {
            const t = s.t - l.d;
            if (t < 0 || t > 1.2) continue;
            const u = live(l.hull || l.id);
            if (!u || !A.near(v, u.x, u.y, 2) || !G.visibleAt(u.x | 0, u.y | 0)) continue;
            if (!l.hull && t < 0.34) Deck.flashUnit(g, u, t);
            // the rank it will wear for good lands on its head white-hot
            // (the unit pass draws it from then on, in its own colour)
            if (!l.hull && t > 0.1 && t < 0.55) {
              const img = R.unitSprite(u), B = R.unitBox(u), D = R.frameBox(u, img, B), x = u.x * TL - D / 2, y = R.frameTop(u.y, B, D);
              const pip = Deck.drawRank(g, x, y, D, u.vet ? 2 : 1, img, true);
              if (pip) salute(g, pip.x, pip.y, (t - .1) / .45, u.vet);
            }
          }
        },
      },
    },

    /* IMPERIAL — The Legion Marches: twelve of the best — 5 Bronze Champions,
       4 Fire Archers (the Range's top rank, CFG.UNITS.marksman) and 3
       Lancers — stepping out one after another, and then the HELD BEAT: they
       stand in their light under the horn until the last is out, and march
       together, the ground shaking under them. */
    legion_marches: {
      at: 'tc', LIST: [{ kind: 'elite', n: 5 }, { kind: 'marksman', n: 4 }, { kind: 'lancer', n: 3 }], STAGGER: 90, HOLD: 1.4,
      // the cut says it, in its lower bar: no landing toast over the act
      narrates: true, LINE: 'Twelve of your best march out',
      can() { return Deck.summonCan('elite'); },
      apply() {
        return summonCard('legion_marches', this.LIST, {
          fan: true, stagger: this.STAGGER, hold: this.HOLD, voices: ['cardFanfare'], horn: true, startle: 16, cinema: true, data: { line: this.LINE },
          log: () => '🦅 The Legion marches: five Bronze Champions, four Fire Archers and three Lancers leave your Town Center.',
        });
      },
      /* THE HELD BEAT: the day dims and the bars close in; twelve gold beams
         come down one after another, each on its own place in the fan — the
         champions in front, the archers behind them, the lancers last — and
         the legion stands its ranks, stamping in step on the fanfare's drums,
         before the bars open and it is free where it stands. */
      show: {
        ms: 3400, layers: ['ground', 'world', 'sky'],
        draw(g, s, p, dt, layer) {
          if (layer === 'sky') {
            const hold = p < 0.06 ? p / 0.06 : p < 0.72 ? 1 : Math.max(0, 1 - (p - 0.72) / 0.2);
            g.save(); A.skyClip(g); A.shade(g, hold, '10,8,6', 1 / 6, 0.42); g.restore();
            // last: the cut, over the light, until the legion is let go
            A.cinema(g, A.cinemaIn(s.t, 0, s.free || 2.4), Deck.card('legion_marches').name, s.line);
            return;
          }
          A.arrive(g, s, layer, 'gold');
          if (layer !== 'world') return;
          // the first shake as the horn sounds; then the held ranks stamp in
          // step on the fanfare's drums (Sound cardFanfare)
          const st = stampBeats(s, 5, 0.42);
          A.beats(s, s.t, [0.02].concat(st), 4, 0.2, [null].concat(st.map(() => 'cardDrum')));
          spears(g, s, 0.35, 'gold');
          stamp(g, s, st);
        },
      },
    },

    /* IMPERIAL — Trebuchet Battery: two Trebuchets and a Siege Tower — the
       workshop's whole top tier, out of a hall that never built one. They
       come slow and heavy: a beat between each, the ground rolling. */
    trebuchet_battery: {
      at: 'tc', LIST: [{ kind: 'trebuchet', n: 2 }, { kind: 'siegetower', n: 1 }], STAGGER: 450, HOLD: 1.3,
      narrates: true, LINE: 'Two Trebuchets and a Siege Tower roll out',
      can() { return Deck.summonCan('trebuchet'); },
      apply() {
        return summonCard('trebuchet_battery', this.LIST, {
          fan: true, stagger: this.STAGGER, hold: this.HOLD, voices: ['cardFanfare'], horn: true, startle: 14, cinema: true, data: { line: this.LINE },
          log: () => '🏰 Two Trebuchets and a Siege Tower roll out of your Town Center.',
        });
      },
      /* EACH ENGINE IS SET DOWN WITH ITS WEIGHT: a broad gold beam, the
         ground jolting (a hard shake), the dust skidding out from under it,
         and a trebuchet's arm swinging once over as if loosing — the timber's
         rumble under the first landing, a drum under every one after. */
      show: {
        ms: 3400, layers: ['ground', 'world', 'sky'],
        draw(g, s, p, dt, layer) {
          if (layer === 'sky') {
            const hold = p < 0.08 ? p / 0.08 : p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.2);
            g.save(); A.skyClip(g); A.shade(g, hold, '10,8,6', 1 / 6, 0.42); g.restore();
            A.cinema(g, A.cinemaIn(s.t, 0, s.free || 2.3), Deck.card('trebuchet_battery').name, s.line);
            return;
          }
          A.arrive(g, s, layer, 'gold');
          if (layer !== 'world') return;
          const at = landings(s, 1);
          A.beats(s, s.t, [0.02].concat(at), [0].concat(at.map(() => 7)), 0.45, [null].concat(at.map((x, i) => i ? 'cardDrum' : 'cardRumble')));
          skid(s);
          swing(s);
        },
      },
    },

    /* ENLIGHTENMENT — Ancestors' Host: fifteen spectral Bronze Champions for
       the card's 6 days, then they fade (the rules are on Deck above and in
       Units.mortal: no population, no food, no famine, no sky-iron, no heal,
       no alarm when one falls; every one fades at the end, below deck too).
       A second host while one walks lengthens it (Deck.addTimed): the first
       fifteen stay as long as the second. They do not come out of the
       doorstep's gold: they RISE out of the ground, one after another, in a
       column of pale light under a darkened sky (drawGhost, riseOf). */
    ancestors_host: {
      at: 'tc', KIND: 'elite', N: 15, STAGGER: 200, HOLD: 1.4,
      narrates: true,   // the cut says it, in its lower bar
      can() { return Deck.summonCan(this.KIND); },
      apply() {
        const days = Deck.card('ancestors_host').days, was = !!Deck.timed('ancestors_host');
        // they rise on the fan, each from its own ground, and hold their
        // ranks until the last is up (Deck.summonFan; the rise is their beam)
        const r = Deck.summonFan([{ kind: this.KIND, n: this.N }], {
          stagger: this.STAGGER, hold: this.HOLD, lead: 0.25, beam: false, dust: false, cinema: true, stamp(u) { u.spectral = true; } });
        if (!r.ok) return r;
        const e = Deck.addTimed('ancestors_host', days);
        sound('cardHost');
        if (window.R) {
          // the first beat is the hardest blow any army card strikes: the
          // ground itself giving the host up
          // (its cold flash is the show's own, on the board alone: R.flashAt
          // fills the whole glass, the off-map black included)
          if (R.shakeAt) R.shakeAt(10, 1.2);
          if (R.startle) R.startle(r.x, r.y, 18);
        }
        const rise = {};
        // each ghost's POST is the place it rose on (hostSense)
        r.units.forEach((u, i) => { rise[u.id] = r.at[i]; u.den = { x: u.x | 0, y: u.y | 0 }; });
        const mx = r.units.reduce((a, u) => a + u.x, 0) / r.units.length, my = r.units.reduce((a, u) => a + u.y, 0) / r.units.length;
        show('ancestors_host', { mode: 'rise', x: r.x, y: r.y, mx, my, free: r.free,
          units: r.units.map(u => ({ id: u.id, x: u.x, y: u.y, d: rise[u.id] })), rise,
          line: was ? 'Fifteen more rise — the host walks ' + days + ' days longer' : 'Fifteen ancestors rise to fight for ' + days + ' days' });
        Deck.say(was ? '👻 Fifteen more of your ancestors rise at the Town Center — the host walks ' + days + ' days longer.'
          : '👻 Fifteen of your ancestors rise at the Town Center. They will fight for you for ' + days + ' days.');
        return { ok: true, x: r.x, y: r.y, units: r.units.map(u => u.id), until: e.until };
      },
      // the days are done: every ghost goes back, the ones below deck too
      end() {
        const gone = [];
        const v = window.R && R.viewTiles ? R.viewTiles() : null;
        for (const u of S.units.slice()) {
          if (u.owner !== 'P' || !u.spectral) continue;
          if (v && gone.length < 24 && Deck.armyFx.near(v, u.x, u.y, 2) && G.visibleAt(u.x | 0, u.y | 0)) {
            try {
              const img = R.unitSprite(u), B = R.unitBox(u), D = R.frameBox(u, img, B);
              gone.push({ x: u.x, y: u.y, img, D, top: R.frameTop(u.y, B, D), d: gone.length * 0.09 });
            } catch (err) { /* a picture is never worth the expiry */ }
          }
          Units.despawn(u);
        }
        let below = 0;
        for (const tr of S.units) if (tr.cargo && tr.cargo.length) {
          const n0 = tr.cargo.length;
          tr.cargo = tr.cargo.filter(c => !c.spectral);
          below += n0 - tr.cargo.length;
        }
        if (gone.length) { show('ancestors_host', { mode: 'fade', ms: 2800, ghosts: gone }); sound('cardFade'); }
        // a NOTE, never the red alarm: nothing went wrong, the days are done —
        // but it is said on the screen (a plain G.log only reaches the event
        // log, and the host used to go without a word: judge g3)
        G.log('👻 The Ancestors’ Host fades — your ancestors go back to the earth.', 'note', 6000);
        return below;
      },
      /* THE HOST RISES. The sky goes dark and cold and the northern light
         comes out over the hall; the ground shakes once, hard; pale lights
         fall out of the dark and spiral in to the doorstep, where a narrow
         beam stands up out of the ground. Then, one after another, each
         ghost's own ground CRACKS — a jagged seam of light with the glow
         leaking up through it, a ring of cold light drawn in to it — and
         breaks open in a small white-hot burst as the ghost comes up through
         it (all of it smooth light at the device's own resolution), a thin
         thread of light climbing with it and a ring going out when it
         stands. The first cut's column was a flat pale slab 2.2 tiles wide
         over the hall, and its rising ghost a white rectangle. */
      show: {
        ms: 6400, layers: ['world', 'sky'],
        draw(g, s, p, dt, layer) {
          if (s.mode === 'fade') return drawFade(g, s, p, layer);
          if (layer !== 'sky') {
            // the first beat is the apply's own blow (R.shakeAt in apply);
            // then the ground answers as the host comes up through it
            A.beats(s, p, [0.03, 0.2, 0.4, 0.6], [0, 2, 2.5, 3], 0.3, ['cardDrum']);
            return;
          }
          const dk = p < 0.06 ? p / 0.06 : p < 0.78 ? 1 : Math.max(0, 1 - (p - 0.78) / 0.22);
          const h = A.scr(s.mx, s.my);
          g.save(); A.skyClip(g);
          // the day goes out: a cold dark eased in and out (it fell in three
          // hard steps before the operator's ruling), the open frame's edges
          // closing in deepest
          A.shade(g, dk, '6,10,28', 0.55, 0.42);
          // the ground's blow: a cold flash over the board, gone in 0.7 s
          if (s.t < 0.7) { const fk = 1 - s.t / 0.7; A.dim(g, 0.32 * fk * fk, '210,232,255'); }
          /* THE LIGHT IS LAID OVER THE DARK: the sky layer comes after the
             world, so the beam, the cracks, the bursts and the ghosts' own
             glow are drawn here, in the world's own coordinates (the camera,
             shake and all), on top of the dimmed day — drawn in the world
             layer, the dark put out every light it was there to set off */
          const z = R.cam.z * R.dpr;
          g.setTransform(z, 0, 0, z, -R.cam.x * z, -R.cam.y * z);
          hostLight(g, s, p, dk);
          g.setTransform(1, 0, 0, 1, 0, 0);
          A.rays(g, h.x, h.y, 5, s.t * 0.3, '170,235,255', 0.75 * dk, 0.1);
          A.spirits(g, h.x, h.y - 10 * h.z, s.t, 26, '215,240,255', dk * (p < 0.7 ? 1 : 0.5));
          g.restore();
          A.cinema(g, A.cinemaIn(s.t, 0, s.free || 4.4), Deck.card('ancestors_host').name, s.line);
        },
      },
      /* WHILE THE HOST WALKS: pale motes rising off every ghost, soft beads
         of cold light at the device's own resolution (A.motes → R.fxMotes;
         they were hard opaque squares) — culled to the camera and to what is
         in sight, since this
         layer is drawn over the fog. (The ring of cold light that pulsed at
         every ghost's feet is gone: fifteen of them ADDED over the meadow
         were a field of mint rings, and half the "ghost soup".) */
      drawLive(g, e) {
        const TL = CFG.TILE, v = R.viewTiles(), t = performance.now() / 1000;
        g.globalCompositeOperation = 'source-over';
        let n = 0;
        for (const u of S.units) {
          if (!u.spectral || u.owner !== 'P' || n > 40) continue;
          if (!A.near(v, u.x, u.y, 1) || !G.visibleAt(u.x | 0, u.y | 0) || Deck.riseOf(u) < 1) continue;
          n++;
          A.motes(g, u.x * TL, u.y * TL - 4, 3, t * 0.7, u.id, '210,232,255', 0.85, 5, TL * 0.9);
        }
      },
    },
  });

  /* the beats a show strikes on its units' landings: every `every`-th one
     (seconds after the play, as s.t runs) */
  function landings(s, every) {
    return s.units.filter((m, i) => i % (every || 1) === 0).map(m => m.d);
  }
  // `n` drums `gap` apart, starting a beat after the last one has landed
  function stampBeats(s, n, gap) {
    const last = s.units.length ? s.units[s.units.length - 1].d : 0;
    return Array.from({ length: n }, (x, k) => last + 0.18 + k * gap);
  }
  // A narrow moving highlight along each spearhead.
  function spears(g, s, life, tone) {
    const TL = CFG.TILE;
    tone = tone || 'bronze';
    for (const m of s.units) {
      const q = (s.t - m.d - 0.1) / life;
      if (q <= 0 || q >= 1) continue;
      const u = live(m.id);
      if (!u) continue;
      const img = R.unitSprite(u), B = R.unitBox(u), D = R.frameBox(u, img, B);
      const x = u.x * TL + D * 0.22, y = R.frameTop(u.y, B, D) + D * 0.12;
      steelCatch(g, x, y + 4, q, tone, false);
    }
  }

  /* the host's light, in world space over the darkened sky (see the show) */
  function hostLight(g, s, p, dk) {
    const TL = CFG.TILE, fx = s.mx * TL, fy = s.my * TL + 6, v = R.viewTiles();
    const k = p < 0.05 ? p / 0.05 : p < 0.8 ? 1 : Math.max(0, 1 - (p - 0.8) / 0.2);
    // every ghost standing in sight shines through the dark it rose into
    let n = 0;
    for (const m of s.units) {
      const u = live(m.id);
      if (!u || n > 30 || !A.near(v, u.x, u.y, 2) || !G.visibleAt(u.x | 0, u.y | 0)) continue;
      n++;
      Deck.ghostGlow(g, u, (1 / 3) * dk);
    }
    g.save();
    // the beam the host comes up through: under a tile wide, rising out of
    // the ground and thinning as it climbs, so the hall still reads behind it
    A.beam(g, fx, fy, TL * 4.2 * Math.min(1, p * 10), TL * 0.9, '170,225,255', 0.85 * k);
    A.ring(g, fx, fy, TL * 0.62, 16, '210,240,255', 0.85 * k);
    for (let r = 0; r < 3; r++) {
      const q = ((s.t * 0.55 + r / 3) % 1);
      A.ring(g, fx, fy, TL * (0.8 + q * 3.6), 30, '190,232,255', 0.7 * (1 - q) * k);
    }
    // Narrow northern lights spiral into the column in opposing pairs.
    for (let j = 0; j < 2; j++) {
      const th = s.t * 3.8 + j * Math.PI;
      A.lineLight(g, c => {
        c.beginPath();
        for (let i = 0; i <= 30; i++) {
          const v = i / 30, a = th + v * 8;
          const x = fx + Math.cos(a) * (11 + v * 22);
          const y = fy - v * 110 + Math.sin(a) * 6;
          if (i) c.lineTo(x, y); else c.moveTo(x, y);
        }
      }, .95, A.COLD, k * .49);
    }
    A.motes(g, fx, fy, 10, s.t, 7, '220,242,255', k, TL * 0.35, TL * 3.6);
    for (const m of s.units) {
      const q = (s.t - m.d) / Deck.RISE_S;
      if (q <= -0.75 || q >= 1.8) continue;
      const u = live(m.id), x = (u ? u.x : m.x) * TL, y = (u ? u.y : m.y) * TL + TL * 0.3;
      if (q < 0) groundCrack(g, x, y, (q + 0.75) / 0.75, m.id);
      else if (q < 1) {
        if (q < 0.16) burst(g, x, y, q / 0.16);
        A.beam(g, x, y, TL * 1.7 * Math.min(1, q * 3 + 0.25), TL * 0.34, '200,238,255', 0.9 * (1 - q * 0.5));
      } else A.ring(g, x, y, TL * (0.3 + (q - 1) * 1.2), 14, '200,236,255', 0.85 * (1.8 - q) / 0.8);
    }
    g.restore();
  }

  // The same sweep, bent around the boss of each shield.
  function shields(g, s, life, tone) {
    const TL = CFG.TILE;
    tone = tone || 'steel';
    for (const m of s.units) {
      const q = (s.t - m.d - 0.12) / life;
      if (q <= 0 || q >= 1) continue;
      const u = live(m.id);
      if (!u) continue;
      const img = R.unitSprite(u), B = R.unitBox(u), D = R.frameBox(u, img, B);
      const x = u.x * TL + D * 0.16, y = R.frameTop(u.y, B, D) + D * 0.56;
      const e = 1 - (1 - q) * (1 - q);
      if (q < 0.3) R.fxGlow(g, x, y, 7 * (1 - q / 0.3) + 2, 1 - q / 0.3, 'white', { core: 0.5, soft: 1.6 });
      R.fxRing(g, x, y, 4 + e * TL * 0.45, 1 - q, tone, { squash: 0.8, css: 2 * (1 - q * 0.5) });
      steelCatch(g, x, y, q, tone, true);
    }
  }
  /* THE DUST SKIDS OUT from under an engine as it is set down: a short
     streak of dust thrown out behind it along the ground (away from the hall
     — the way it faces), one cloud after another, once a show — the card's
     own smooth dust (R.startCardDust), never the place-poof's pixels */
  function skid(s) {
    if (s.skid || !window.R || !R.startCardDust) return;
    s.skid = 1;
    for (const m of s.units) {
      const u = live(m.id);
      if (!u || !A.engine(u)) continue;
      let dx = m.x - s.x, dy = m.y - s.y;
      const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      for (let k = 0; k < 3; k++)
        R.startCardDust(m.x - dy * (k - 1) * 0.55 + dx * 0.15 * k, m.y + dx * (k - 1) * 0.55 * 0.5 + dy * 0.15 * k,
          { delay: m.d * 1000 + 30 + k * 70, scale: k === 1 ? 1 : 0.7, a: 0.6 });
    }
  }
  /* …and AN ARM SWINGS ONCE as each throwing engine settles (Deck.swingAt:
     a trebuchet's counterweight drops and its arm whips over, a catapult's
     arm kicks up), a beat after it lands, once a show */
  function swing(s) {
    s.sw = s.sw || {};
    for (const m of s.units) {
      if (s.sw[m.id] || s.t - m.d < 0.12) continue;
      s.sw[m.id] = 1;
      const u = live(m.id);
      if (u && (u.kind === 'trebuchet' || u.kind === 'catapult')) Deck.swingAt(u);
    }
  }

  /* A GHOST'S GROUND CRACKS before it rises (c: 0 → 1 as its beat comes):
     a jagged seam of light across its tile, hashed off its id so every
     crack is its own, the glow welling up out of it in a few short tongues,
     and a ring of cold light drawing IN to it — the eye is called to the
     spot a moment before the ghost comes up there. Smooth light at the
     device's own resolution, its hue laid under it. */
  function groundCrack(g, x, y, c, id) {
    const TL = CFG.TILE, n = 7, len = TL * (0.25 + c * 0.6), cp = R.fxPx(g);
    let h = (Math.imul(id + 13, 0x9e3779b1) >>> 0);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const jy = ((h >>> (i * 3)) & 3) - 1.5;
      pts.push([x + (i / (n - 1) - 0.5) * len, y + jy * 1.4]);
    }
    // the light grows as the beat comes (continuously — it stepped in thirds)
    const a = 0.45 + 0.55 * c * c * (3 - 2 * c);
    // the glow welling up out of it: a low soft light over the seam, never
    // a band, never tall, or the crack reads as a fence
    R.fxGlow(g, x, y - 1, len * 0.62, 0.55 * a, A.COLD, { squash: 0.32, soft: 1.5 });
    // the seam itself: one jagged stroke of cold light, round-jointed, at
    // the device's own resolution (A.lineLight — it was 2px cells, step by step)
    A.lineLight(g, q => { q.beginPath(); q.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < n; i++) q.lineTo(pts[i][0], pts[i][1]); },
      Math.max(0.9 * cp, 0.55 + 0.6 * c), A.COLD, a);
    // a few short tongues of it standing proud, rising off the seam
    for (let i = 1; i < n - 1; i++) {
      if (((h >>> (i * 2 + 1)) & 3) === 0) continue;
      const bh = 2 + c * 2.5 + ((h >>> (i * 2)) & 1) * 1.8;
      A.streak(g, pts[i][0], pts[i][1], pts[i][0], pts[i][1] - bh, 0.5 * cp, 0.9 * cp, A.COLD, 0.85 * a);
    }
    A.ring(g, x, y, TL * (0.75 - 0.5 * c), 10, '200,238,255', 0.67 * c, 0.45);
  }
  /* …and BREAKS OPEN: a small burst as the ghost comes up through its
     ground (judge g3: "white blobs" — the first cut's solid white disc was a
     tile wide, fifteen of them in a row; the second a stepped star of 2px
     cells) — a small white-hot heart that shrinks as it goes, a four-point
     star of cold light tapering to points, and eight sparks flung clear on
     short trails, all smooth at the device's own resolution; q (0..1 over
     the burst's few frames) carries the sparks out and the star in */
  function burst(g, x, y, q) {
    const TL = CFG.TILE, cy = y - TL * 0.3, cp = R.fxPx(g);
    q = q || 0;
    const k = 1 - q;
    R.fxGlow(g, x, cy, TL * (0.26 + 0.1 * q), 0.95 * k + 0.05, A.COLD, { core: 0.42 * k + 0.08, soft: 1.7 });
    // A horizontal split widens under the spirit, then closes.
    A.ring(g, x, y, TL * (.16 + q * .46), 18, A.COLD, k, .36);
    const rr = TL * (0.3 + q * 0.3);
    for (let j = 0; j < 8; j++) {
      const th = j / 8 * 6.283 + 0.39, c = Math.cos(th), sn = Math.sin(th) * 0.6;
      A.streak(g, x + c * rr * 0.62, cy + sn * rr * 0.62, x + c * rr, cy + sn * rr, 0.25 * cp, 1.05 * cp, A.COLD, 0.95 * k + 0.05);
    }
  }

  /* THE RANKS STAMP IN STEP: on each drum of the held beat every man's feet
     kick the dust out SIDEWAYS along the ground — three small puffs off
     either heel, the nearest first and biggest, each running out, swelling
     and thinning as it goes, a little forward or back of the line by the
     man's own hash — in the earth's own browns, soft-edged at the device's
     own resolution (A.DUST, laid the light's way so it reads as tan dust
     over the meadow, never olive), gone before the next drum. Never a
     closed ring round him: a ring of touching 2px cells, then a flat brown
     line, then a soft brown band all read as a SELECTION RING (or a ring of
     mud) under every man of the legion. */
  function stamp(g, s, at) {
    const TL = CFG.TILE;
    for (const b0 of at) {
      const q = (s.t - b0) / 0.26;
      if (q <= 0 || q >= 1) continue;
      const e = 1 - (1 - q) * (1 - q), k = 1 - q, cloud = [];
      for (const m of s.units) {
        const u = live(m.id);
        if (!u) continue;
        const x = u.x * TL, y = u.y * TL + TL * 0.34, h = Math.imul(m.id + 7, 0x9e3779b1) >>> 0;
        for (const sd of [-1, 1]) for (let j = 0; j < 3; j++) {
          // (each puff starts a beat after the one nearer the heel)
          const qj = Math.max(0, q * 1.25 - j * 0.12);
          if (qj <= 0) continue;
          const ej = 1 - (1 - Math.min(1, qj)) * (1 - Math.min(1, qj));
          const off = (((h >>> (j * 4 + (sd > 0 ? 2 : 0))) & 7) - 3.5) * 0.45;
          cloud.push({ x: x + sd * TL * (0.14 + ej * (0.18 + 0.13 * j)), y: y + off - ej * (1.5 + j * 0.6),
            r: 2 + ej * (3.4 - 0.5 * j), a: Math.sqrt(k) * (0.9 - 0.18 * j), sq: 0.62 });
        }
      }
      // the whole rank's dust laid as one cloud (A.dustLay)
      A.dustLay(g, cloud);
    }
  }

  /* the host fading: each ghost goes up out of where it stood in its own
     wisp — its frame drawn taller and thinner as it climbs, coming apart in
     its own dither (the ghost's look, a unit's art), shedding motes, inside
     a soft cold glow of its own that thins as it goes — under a brief cold
     dark, eased in and out (it stepped) */
  function drawFade(g, s, p, layer) {
    if (layer === 'sky') {
      g.save(); A.skyClip(g);
      A.shade(g, p < 0.15 ? p / 0.15 : p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3, '10,16,34', 0.18, 0);
      g.restore(); return;
    }
    const TL = CFG.TILE;
    g.save();
    for (const w of s.ghosts) {
      // (one still waiting its turn stands where it stood, whole — the
      // ghosts left S.units all at once, and a gap here was a blink)
      const q = Math.max(0, (s.t - w.d) / 1.8);
      if (q >= 1) continue;
      // it comes apart in its DITHER, never an alpha: whole, then fewer and
      // fewer of its pixels standing — on the canvas's own grid, sixteen
      // steps of the 4x4 (Deck.ghostBlit) — the pattern still walking
      const keep = Math.min(1, (1 - q) / 0.72);
      const stretch = 1 + q * 0.9, squeeze = 1 - q * 0.55, lift = q * TL * 1.8;
      const cx = w.x * TL, foot = w.top + w.D;
      const dw = w.D * squeeze, dh = w.D * stretch;
      // its cold aura, a soft light in the air round the climbing figure,
      // thinning and fading as it goes (light, never the picture's alpha)
      if (s.t >= w.d) R.fxGlow(g, cx, foot - lift - dh * 0.5, dw * 0.75, 0.5 * (1 - q), A.COLD, { squash: 1.5, soft: 1.6 });
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      // the ghost's own picture (Deck.ghostOf), its ink scaled with it
      const comp = Deck.ghostOf(w.img, w.D), rx = (comp._r || 0) * dw / w.img.width, ry = (comp._r || 0) * dh / w.img.height;
      Deck.ghostBlit(g, comp, cx - dw / 2 - rx, foot - dh - lift - ry, dw + 2 * rx, dh + 2 * ry, keep, ((s.t * 2 + w.d * 7) | 0) & 3);
      A.motes(g, cx, foot - lift, 4, s.t, w.x * 7 + w.y, '220,238,255', 1 - q, 6, TL * 1.4);
    }
    g.restore();
  }

  /* SWIFT RAIDERS' moment (the card lives in js/deckfx.js; its look lives
     with the rest of the army's): they come out together and ride — a
     steel-blue ring, the drum of hooves in the ground, dust off every horse */
  /* …now: five steel beams, a rider landing in each on its place by the hall;
     the moment the last is down they BURST OUT and wheel once round the hall
     together at a gallop (Deck.fanWheel), the drum of hooves in the ground
     and a trail of kicked-up dust behind every horse — soft billows of the
     earth's dust with clods thrown up and settling, laid in the ground pass
     under the horses — and pull up on their places. */
  if (Deck.FX.swift_raiders) Deck.FX.swift_raiders.show = {
    ms: 3600, layers: ['ground', 'world'],
    draw(g, s, p, dt, layer) {
      if (s.units) A.arrive(g, s, layer, 'steel');   // the Iron tier's steel light
      if (layer === 'ground') { hoofDust(g, s); return; }
      if (layer !== 'world') return;
      // a gallop: a stride on every beat of the wheel, the ground felt under the first four
      const go = s.go != null ? s.go : 0.2, at = [0, 1, 2, 3, 4, 5, 6].map(k => go + k * 0.34);
      A.beats(s, s.t, at, [2, 2, 2, 1.5, 0, 0, 0], 0.15, 'cardHoof');
    },
  };
  /* THE DUST OFF EVERY HORSE: a few positions behind each galloping rider
     (sampled on the show, render state), each a soft billow of the earth's
     dust (A.dustLay — swelling and thinning as it ages, its hue laid under it,
     so a dusty tan over the meadow and never olive) with a few clods thrown
     up off the hooves and settling (A.crumb, round, at their true places) —
     at the device's own resolution. It was clumps of hard 2px squares,
     which read as pebbles lying in the grass. */
  function hoofDust(g, s) {
    const TL = CFG.TILE, T = s.trail || (s.trail = {});
    for (const id of s.ids || []) {
      const u = live(id), tr = T[id] || (T[id] = []);
      if (u && u.task && u.task.gallop && Units.moving(u) && (!tr.length || s.t - tr[tr.length - 1].t >= 0.05)) tr.push({ x: u.x, y: u.y, t: s.t });
      while (tr.length && s.t - tr[0].t > 0.6) tr.shift();
      R.clipBoard(g, () => {
        // a billow off every hoof-fall that swells, rises and rounds out as
        // it thins — the rider's whole trail laid as one cloud (A.dustLay)
        A.dustLay(g, tr.map(q => {
          const a = s.t - q.t, f = a / 0.6, h = (Math.imul(id * 31 + ((q.t * 100) | 0), 0x9e3779b1) >>> 0);
          return { x: q.x * TL + ((h & 15) - 7.5) * 0.4, y: q.y * TL + TL * 0.3 - a * 9, r: 4 + f * 9,
            a: Math.pow(Math.max(0, 1 - f), 0.8) * (a < 0.06 ? a / 0.06 : 1), sq: 0.6 + 0.3 * f };
        }));
        // Narrow, paired heel strikes appear between the fading hoof clouds.
        g.save();
        g.lineWidth = 1.1; g.strokeStyle = '#54352e';
        for (const q of tr) {
          const beat = Math.floor(q.t * 18);
          if (beat % 3) continue;
          g.globalAlpha = .6 * (1 - (s.t - q.t) / .6);
          g.beginPath();
          g.ellipse(q.x * TL + (beat % 2 ? -4 : 4), q.y * TL + TL * .34, 2.1, 1.25, .22, -.4, 3.8);
          g.stroke();
        }
        g.restore();
        for (const q of tr) {
          const a = s.t - q.t, f = a / 0.6, h = (Math.imul(id * 31 + ((q.t * 100) | 0), 0x9e3779b1) >>> 0);
          const bx = q.x * TL, by = q.y * TL + TL * 0.3;
          const n = a < 0.15 ? 3 : 2;
          for (let k = 0; k < n; k++) {
            const ox = (((h >>> (k * 4)) & 15) - 7.5) * 0.9, oy = (((h >>> (k * 4 + 2)) & 7) - 3.5) * 0.6;
            const hop = Math.sin(Math.min(1, a / 0.4) * Math.PI) * (4 + (k % 2) * 3);
            A.crumb(g, bx + ox, by + oy - hop, (a < 0.2 ? 1.3 : 0.95) * (1 - f * 0.4), k % 2 ? '#7f6646' : '#a6885e');
          }
        }
      });
    }
  }
}
