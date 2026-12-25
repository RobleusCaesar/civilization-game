"use strict";
/* Units: villagers, defenders, wild animals, raiders — spawning, movement, tasks. */

const Units = {
  /* THE ID INDEX. get(id) was a linear find over every unit, and Combat
     asks it for every unit that has a target, every frame — n² in a big
     fight, on the phone's thread. The index is rebuilt once per
     Units.update and every hit is VALIDATED against the array (the unit is
     still where the index remembers it), so a unit spawned or removed since
     the rebuild falls through to the same linear find and is answered
     exactly as before. Outside a frame (a tap, a load) the fallback answers
     too. Nothing about the answer changes; only the time it takes. */
  _idx: new Map(),
  reindex() {
    const m = this._idx; m.clear();
    const a = S.units;
    for (let i = 0; i < a.length; i++) m.set(a[i].id, i);
  },
  get(id) {
    const a = S.units, i = this._idx.get(id);
    if (i !== undefined && i < a.length && a[i].id === id) return a[i];
    return a.find(u => u.id === id);
  },

  spawn(kind, owner, x, y, opts) {
    opts = opts || {};
    x = Math.max(0, Math.min(CFG.W - 1, x));
    y = Math.max(0, Math.min(CFG.H - 1, y));
    const base = CFG.UNITS[kind];
    const scale = opts.scale || 1;
    const u = {
      id: S.nextId++, kind, owner,
      x: x + 0.5, y: y + 0.5,
      hp: Math.round(base.hp * scale), maxhp: Math.round(base.hp * scale),
      atk: Math.round(base.atk * scale), def: base.def, speed: base.speed,
      path: null, pathI: 0,
      task: null,             // {type:'gather'|'move'|'flee'|'raid'|'attackBld', ...}
      tUnit: 0, tBld: 0,      // combat targets (ids)
      anchor: { x: x + 0.5, y: y + 0.5 },
      cd: 0, animT: Math.random() * 10, wanderT: 1 + Math.random() * 3,
      repathT: 0,
    };
    if (kind === 'villager') u.female = Math.random() < 0.5;   // ~50/50 men & women (stays with the unit through saves)
    /* THE FIVE PEOPLES OF THE WILD COUNTRY (tests/raider-camps.mjs). A war
       band belongs to a PEOPLE — wolfskins, flintfolk, the broken, woadkin,
       sea peoples — and wears its look. The tribe is passed in by whoever
       raises the band (a camp hands out its own, kept for the camp's whole
       life); anything spawned without one takes a roll, so no barbarian is
       ever tribeless. Men and women both, like the villages. */
    if (kind === 'raider' || kind === 'brute') {
      u.tribe = opts.tribe || G.rollTribe();
      u.female = Math.random() < 0.5;
    }
    if (window.Cards) Cards.onSpawn(u);   // ORIGIN CARDS: Ironhand toughness
    // STARFALL: the crater's iron goes to the next soldiers RAISED — a unit a
    // card brings (opts.card, js/deckfx.js Deck.summon) keeps the origin
    // card's stamps above but never takes a blade the player's yards earned
    if (S.starfall && !opts.card) G.skyIron(u);
    S.units.push(u);
    /* ITS OWN ART, THE MOMENT IT EXISTS (Assets.wantUnit, build 207): a run no
       longer installs every army up front, so whatever comes into the world —
       a trained soldier, a card's legion, a band off the map — asks for the
       strips it draws with (deduped; a founding asks for its own world) */
    if (window.Assets && Assets.wantUnit) Assets.wantUnit(u);
    return u;
  },

  /* A SOLDIER RISES A RANK (UI.rankBtn, tests/rank-up.mjs — operator, build
     174: "allow the player to upgrade those units… pay a fee and upgrade to
     an axe man… 50% of the build cost for the upgraded unit… immediate…
     archers in the manned towers… greyed out until the military building
     is at the correct level"). The ladders are the three yards' own
     training lines, in order; the rank above is trained at the yard's level
     its `reqLevel` names, and that is the gate: a FINISHED yard of the
     player's at that level or higher. The price is half the rank's own
     training bill, rounded up, paid at once; the soldier stays where he
     stands, keeps his orders, his post on a tower, his health in
     proportion and every stamp he carried (the origin card's, the
     sky-iron, a Veteran's 1.25). The player's alone, never a card's ghost
     or war-wolf; the rival raises no ranks. */
  RANK_YARDS: ['barracks', 'range', 'stable'],
  rankLine(kind) {
    for (const key of this.RANK_YARDS) {
      const line = Object.keys(CFG.BUILDINGS[key].train);
      const i = line.indexOf(kind);
      if (i >= 0) return { yard: key, line, i };
    }
    return null;
  },
  rankNext(u) {
    if (!u || u.owner !== 'P' || u.spectral || u.warWolf) return null;
    const r = this.rankLine(u.kind);
    if (!r || r.i >= r.line.length - 1) return null;
    const to = r.line[r.i + 1], t = CFG.BUILDINGS[r.yard].train[to];
    const cost = {};
    for (const k in t.cost) cost[k] = Math.ceil(t.cost[k] / 2);
    return { to, yard: r.yard, lv: t.reqLevel || 1, cost };
  },
  // the answer the button, its grey and its refusal all read
  rankCheck(u) {
    const n = this.rankNext(u);
    if (!n) return null;
    const yardName = Bld.def(n.yard).name, toName = CFG.UNITS[n.to].name;
    const has = S.buildings.some(b => b.owner === 'P' && b.key === n.yard && !(b.construction > 0) && (b.level || 1) >= n.lv);
    if (!has) return Object.assign(n, { ok: false, code: 'yard',
      why: `${toName} needs a ${yardName} at level ${n.lv}` });
    if (!Bld.canAfford(n.cost)) return Object.assign(n, { ok: false, code: 'cost',
      why: `Upgrading to ${toName} costs ${Bld.costStr(n.cost)}` });
    return Object.assign(n, { ok: true, code: 'ok', why: '' });
  },
  rankUp(u) {
    const c = this.rankCheck(u);
    if (!c || !c.ok) return c;
    Bld.pay(c.cost);
    const base = CFG.UNITS[c.to], frac = u.maxhp > 0 ? u.hp / u.maxhp : 1;
    const probe = { kind: c.to, owner: u.owner, hp: base.hp, maxhp: base.hp, atk: base.atk, def: base.def, speed: base.speed };
    if (window.Cards && Cards.onSpawn) Cards.onSpawn(probe);
    const vet = u.vet || 1;
    u.kind = c.to;
    u.maxhp = Math.round(probe.maxhp * vet); u.hp = Math.max(1, Math.round(frac * u.maxhp));
    u.atk = (probe.atk + (u.skyIron ? 1 : 0)) * vet;
    u.def = probe.def; u.speed = probe.speed;
    // a veteran's standing was of the rank he left: re-stamped, it is gone
    this.clearVeteran(u);
    if (window.Assets && Assets.loadUnitsArt) { try { Assets.loadUnitsArt([u]); } catch (e) { /* the stand-in draws */ } }
    // risen a rank, he springs up in a flash of gold (js/goldfx.js — a picture only)
    if (window.GoldFX && GoldFX.popUnit) GoldFX.popUnit(u, 'rank');
    return c;
  },

  /* VETERANS OF THE FIELD (tests/veterans.mjs — operator, build 209: "if any
     military unit gets into a fight… and gets hurt and then they are either
     brought back to a war camp or to the main town center and they get
     healed… when they're done healing they level up to a veteran… they'll
     still keep whatever their rank is… If they get upgraded to the next
     level… they lose their veteran standing… the veteran level should
     always exist between the two levels of units… so it doesn't massively
     tip the balance"). A soldier of the player's hurt in a fight and healed
     where the land mends (UI's Heal: the hall's ring or beside a War Camp,
     Bld.healZoneFor) comes back a VETERAN OF HIS RANK: CFG.VETERAN more
     health and a harder blow (an engine's stone too, Combat.bldAtkOf), the
     Veterans card's gold pip over his head (R.rankPip), "Veteran Defender"
     on his panel and in the chronicle (nameOf). The bonus is STAMPED like
     every stat (maxhp, atk) and remembered — u.vetOf, the kind he earned it
     as; u.vetHp / u.vetAtk, what it added — so it rides the save and comes
     off exactly. It is a standing OF HIS RANK: a rank-up (rankUp) or the
     card's promotion re-stamps him as the new rank and it is gone, and
     isVeteran asks vetOf === kind, so any path that changes his kind ends
     it. Never twice; never beside the card's own veteran (u.vet, ×1.25,
     which replaces it — Deck.veteran); never a hull (they mend at a dock),
     an unarmed engine, a ghost or a war-wolf; never the rival's (the rival
     raises no ranks either). */
  isVeteran(u) { return !!(u && u.vetOf && u.vetOf === u.kind); },
  veteranOk(u) {
    if (!u || u.owner !== 'P' || u.spectral || u.warWolf || u.vet || this.isVeteran(u)) return false;
    if (!this.isMilitary(u) || this.isNaval(u)) return false;
    const base = CFG.UNITS[u.kind];
    return !!(base && base.atk > 0 && CFG.HEAL_FOOD[u.kind]);
  },
  makeVeteran(u) {
    if (!this.veteranOk(u)) return false;
    const V = CFG.VETERAN || { hp: 0.15, atk: 0.15 };
    const frac = u.maxhp > 0 ? u.hp / u.maxhp : 1;
    const addHp = Math.max(1, Math.round(u.maxhp * V.hp)), addAtk = u.atk * V.atk;
    u.vetOf = u.kind; u.vetHp = addHp; u.vetAtk = addAtk;
    u.maxhp += addHp; u.atk += addAtk;
    u.hp = Math.max(1, Math.round(frac * u.maxhp));
    return true;
  },
  // the standing's stamps taken off exactly (the card's own veteran replaces it)
  unVeteran(u) {
    if (!u || !u.vetOf) return;
    if (this.isVeteran(u)) {
      const frac = u.maxhp > 0 ? u.hp / u.maxhp : 1;
      u.maxhp = Math.max(1, u.maxhp - (u.vetHp || 0)); u.atk -= (u.vetAtk || 0);
      u.hp = Math.max(1, Math.round(frac * u.maxhp));
    }
    this.clearVeteran(u);
  },
  // after a re-stamp (a rank-up, the card's promotion) the stamps are gone already
  clearVeteran(u) { if (u) { delete u.vetOf; delete u.vetHp; delete u.vetAtk; } },
  // an engine's stone is never stamped (Combat.bldAtkOf reads the kind's), so it asks
  vetMult(u) { return this.isVeteran(u) ? 1 + ((CFG.VETERAN || {}).atk || 0) : 1; },
  // the name a unit goes by: a card's own people first (js/deckfx-army.js)
  nameOf(u) {
    const card = window.Deck && Deck.unitName ? Deck.unitName(u) : null;
    if (card) return card;
    const nm = CFG.UNITS[u.kind].name;
    return this.isVeteran(u) ? 'Veteran ' + nm : nm;
  },
  /* A VILLAGER'S OWN NAME (CFG.NAMES, build 211): the player's villagers
     only — never the rival's, a ghost or a soldier — the same every time it
     is asked, through a save and a load, because it is a hash of the world's
     seed and the unit's id: no RNG is drawn and nothing is stored. */
  personName(u) {
    if (!u || u.owner !== 'P' || !this.isVillager(u) || u.spectral) return null;
    const L = CFG.NAMES && CFG.NAMES[u.female ? 'f' : 'm'];
    if (!L || !L.length) return null;
    const sd = String((typeof S !== 'undefined' && S && S.seed != null) ? S.seed : '');
    let h = (2166136261 ^ (u.id | 0)) >>> 0;
    for (let i = 0; i < sd.length; i++) h = Math.imul(h ^ sd.charCodeAt(i), 16777619) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
    return L[((h ^ (h >>> 15)) >>> 0) % L.length];
  },

  isMilitary(u) {
    return u.kind === 'defender' || u.kind === 'axeman' || u.kind === 'elite' ||
           u.kind === 'rider' || u.kind === 'horsearcher' || u.kind === 'lancer' ||
           u.kind === 'archer' || u.kind === 'longbow' || u.kind === 'marksman' ||
           u.kind === 'fireship' || u.kind === 'bombard' ||
           u.kind === 'catapult' || u.kind === 'ballista' || u.kind === 'siegetower' ||
           u.kind === 'trebuchet';
  },
  isSiege(u) { return u.kind === 'catapult' || u.kind === 'siegetower' || u.kind === 'trebuchet'; },
  isVillager(u) { return u.kind === 'villager'; },
  isSapper(u) { return u.kind === 'sapper'; },
  isNaval(u) { return !!CFG.UNITS[u.kind].naval; },
  isTransport(u) { return u.kind === 'transport'; },   // one troop hull now (see CFG.UNITS)
  // a land unit that can ride a transport hull: soldiers and siege, AND villagers
  // (settlers ferried across to a new shore). A boat can't board a boat.
  isBoardable(u) { return !this.isNaval(u) && (this.isMilitary(u) || this.isVillager(u)); },
  // groups up as a fleet: any war/transport hull, but NOT a working fishing boat
  isFleetable(u) { return this.isNaval(u) && u.kind !== 'fishboat'; },
  domain(u) { return CFG.UNITS[u.kind].naval ? 'water' : 'land'; },
  isWild(u) { return u.owner === 'W'; },
  isPassive(u) { return u.kind === 'deer' || u.kind === 'cow'; },
  isRaider(u) { return u.owner === 'R'; },

  /* THE ANCESTORS' HOST (js/deckfx-army.js): a spectral champion (u.spectral)
     takes no place in the population, eats nothing and never deserts — the
     card's own words, "they eat nothing and need no roof". One predicate, so
     the census, the larder and the famine can never disagree about a ghost. */
  mortal(u) { return !u.spectral; },
  popUsed(owner) {
    let n = owner === 'P' && S.garrison ? S.garrison.length : 0;
    for (const u of S.units)
      if (u.owner === owner && this.mortal(u) && (this.isVillager(u) || this.isMilitary(u) ||
          u.kind === 'fishboat' || this.isTransport(u))) {
        n++;
        if (this.isTransport(u) && u.cargo) for (const c of u.cargo) if (this.mortal(c)) n++;   // soldiers below deck still eat
      }
    return n;
  },
  count(owner, pred) {
    let n = 0;
    for (const u of S.units) if (u.owner === owner && (!pred || pred(u))) n++;
    return n;
  },

  // total food eaten PER DAY by everything an owner keeps — villagers, soldiers,
  // ships and the troops riding them (see CFG.FOOD_UPKEEP / G.applyFoodUpkeep).
  foodUpkeep(owner) {
    const U = CFG.FOOD_UPKEEP; if (!U) return 0;
    let f = 0;
    // garrisoned player defenders still eat
    if (owner === 'P' && S.garrison) f += S.garrison.length * U.military;
    for (const u of S.units) {
      if (u.owner !== owner || !this.mortal(u)) continue;
      if (this.isVillager(u) || this.isSapper(u))
        // a levied hand eats at the military rate — the mode's whole price,
        // and why the levy is a stance you hold, not a free upgrade
        f += this.isLevied(u) ? U.military : U.villager;
      else if (u.kind === 'rider' || u.kind === 'horsearcher' || u.kind === 'lancer') f += U.cavalry;
      else if (this.isSiege(u) || u.kind === 'ballista') f += U.siege;
      else if (u.kind === 'fishboat' || this.isTransport(u)) {
        f += U.boat;
        if (u.cargo) for (const c of u.cargo) if (this.mortal(c)) f += U.cargo;   // soldiers below deck still eat
      }
      else if (u.kind === 'fireship' || u.kind === 'bombard') f += U.warship;
      else if (this.isMilitary(u)) f += U.military;
    }
    return f;
  },
  // famine: a soldier walks off in search of food. Villagers NEVER desert — the
  // town must survive to farm its way back — so only fighters (hungriest first:
  // cavalry, then engines, then foot) leave. Field troops go before the garrison.
  desertHungry(owner) {
    const rank = u => (u.kind === 'rider' || u.kind === 'horsearcher' || u.kind === 'lancer') ? 3
                    : (this.isSiege(u) || u.kind === 'ballista') ? 2
                    : this.isMilitary(u) ? 1 : 0;
    let victim = null, best = 0;
    for (const u of S.units) {
      if (u.owner !== owner || !this.mortal(u)) continue;   // a ghost is never hungry
      const r = rank(u);
      if (r > best) { best = r; victim = u; }
    }
    if (victim) {
      const name = CFG.UNITS[victim.kind].name;
      this.despawn(victim);
      if (owner === 'P') G.log(`🥀 A hungry ${name} deserts — there was no food to give.`, true);
      return true;
    }
    // no field soldiers left — a garrisoned defender slips away instead
    if (owner === 'P' && S.garrison && S.garrison.length) {
      S.garrison.pop();
      G.log('🥀 A hungry defender abandons the garrison — the stores are empty.', true);
      return true;
    }
    return false;   // only villagers remain; the town simply tightens its belt
  },
  // cleanly pull a unit off the map (used by desertion)
  despawn(u) {
    const i = S.units.indexOf(u);
    if (i < 0) return;
    S.units.splice(i, 1);
    for (const o of S.units) if (o.tUnit === u.id) { o.tUnit = 0; this.resolveAfterFight(o); }
    if (UI.sel && UI.sel.type === 'unit' && UI.sel.id === u.id) UI.deselect();
  },

  /* ================= BANISHMENT (tests/banish.mjs) =================
     The villager's answer to Scuttle. Late on, a town that has finished
     building has hands it would rather have as spears, and the population cap
     is the only thing standing in the way — so a villager can be sent away for
     good. NOTHING comes back: no food, no wood, not even the training cost.
     The one thing it buys is the place in the population, and that is the
     whole point of the button.

     They LEAVE UNDER THEIR OWN FEET rather than vanishing on the tap, so the
     road is real: a barbarian can cut them down on the way, and the order can
     be called off by giving them any other order before they reach the rim.
     Deliberately villagers only for now — soldiers keep their posts. */
  canBanish(u) { return !!u && u.owner === 'P' && this.isVillager(u); },
  atMapEdge(u) {
    const x = u.x | 0, y = u.y | 0;
    return x <= 1 || y <= 1 || x >= CFG.W - 2 || y >= CFG.H - 2;
  },
  // the nearest walkable tile on the board's outermost usable ring — the black
  // rim itself is off-map void, so "off the map" means row/column 1 or W-2/H-2
  edgeTarget(u) {
    const cand = [];
    const push = (x, y) => { if (MapGen.onBoard(x, y) && Path.passable(x, y, u.owner)) cand.push({ x, y }); };
    for (let x = 1; x < CFG.W - 1; x++) { push(x, 1); push(x, CFG.H - 2); }
    for (let y = 1; y < CFG.H - 1; y++) { push(1, y); push(CFG.W - 2, y); }
    let best = null, bd = 1e9;
    for (const c of cand) {
      const d = Math.hypot(c.x - u.x, c.y - u.y);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  },
  sendToEdge(u) {
    const e = this.edgeTarget(u);
    if (!e) return false;
    if ((u.x | 0) === e.x && (u.y | 0) === e.y) return false;   // already there — leave now
    this.setPath(u, e.x, e.y);
    return this.moving(u);
  },
  banish(u) {
    if (!this.canBanish(u)) return false;
    u.tUnit = 0; u.tBld = 0; u.jobs = null; u.defend = false;
    u.task = { type: 'banish' };
    if (!this.sendToEdge(u) && !this.atMapEdge(u)) {
      // nowhere to walk to (sealed in) — they slip away all the same
      this.leaveTheMap(u);
      return true;
    }
    return true;
  },
  // gone for good: no rubble, no refund, just a place freed in the population
  leaveTheMap(u) {
    R.float(u.x, u.y - 0.6, '👋', '#d8cfae');
    G.log('A villager is banished — they walk out of the valley for good');
    this.despawn(u);
  },

  villagerArmed() {
    return S.buildings.some(b => b.owner === 'P' && b.key === 'lodge' && b.level >= 3 && Bld.done(b));
  },
  /* THE LEVY (tests/levy.mjs): membership is DERIVED, never stamped — S.levy
     is the one bit (in every save), and every stat, upkeep and behavior read
     asks this predicate live. No per-unit flag to set on training, none to
     clear on stand-down, nothing for a save round-trip to lose. */
  isLevied(u) { return !!(S.levy && u.owner === 'P' && this.isVillager(u)); },
  effAtk(u) {
    let atk = u.atk;
    /* WOLFSKIN PACK TACTICS (tests/tribe-traits.mjs): the hunting people
       strike as one animal — with two of the band within packR of the blow
       it lands half again as hard. Scattered, they are just men with
       spears. Counted at the strike (cooldown-gated), so it stays cheap. */
    if (u.owner === 'R' && u.tribe === 'wolf') {
      const RC = CFG.RAIDER_CAMPS || {};
      let pack = 0;
      for (const o of S.units) {
        if (o !== u && o.owner === 'R' && o.tribe === 'wolf' && !this.isNaval(o) &&
            Math.hypot(o.x - u.x, o.y - u.y) <= (RC.packR || 3) && ++pack >= 2) break;
      }
      if (pack >= 2) atk *= (RC.packMult || 1.5);
    }
    if (u.owner === 'P' && this.isVillager(u) && this.villagerArmed()) atk += 4;
    // the levy fights at its own figure — max(), so an armed village's lodge
    // spears (base 2 + 4, above) still count for more, never less
    if (this.isLevied(u)) atk = Math.max(atk, (CFG.LEVY || {}).atk || 5);
    // Watchtower L3 signal fire aura — for the soldiers on the ground round
    // it, never a bow up a tower's platform (build 150 — operator: "Better
    // archers on the ground mean better archers in the tower, regardless of
    // the towers level"): up there a bow strikes CFG.LOOKOUT.atk times his own blow,
    // Lookout.atkMult, and the storey under him adds nothing to it
    if (u.owner === 'P' && this.isMilitary(u) && !u.perch) {
      for (const b of S.buildings)
        if (b.owner === 'P' && b.key === 'tower' && b.level >= 3 && Bld.done(b) &&
            Math.hypot(b.x + 0.5 - u.x, b.y + 0.5 - u.y) < 6) { atk += 2; break; }
    }
    // home turf: fighting near your own Town Center favors the defender (+10%)
    if (u.owner === 'P' || u.owner === 'A') {
      const tc = Bld.tcOf(u.owner);
      if (tc && Math.hypot(Bld.cx(tc) - u.x, Bld.cy(tc) - u.y) <= CFG.HOME_TURF.range + Bld.reach(tc))
        atk *= CFG.HOME_TURF.mult;
    }
    // THE CARD SYSTEM: a live card that changes how hard a tribe strikes (the
    // Swallowed Sun's dark, js/deckfx-rival.js) — 1 with no card running
    if (window.Deck && Deck.mult) atk *= Deck.mult('atk', u.owner, u);
    return atk;
  },
  // a raised tool turns a blow: the levy's def rides on top of the stamped
  // stat, read at the damage formula (the only place def decides anything)
  effDef(u) { return (u.def || 0) + (this.isLevied(u) ? ((CFG.LEVY || {}).def || 1) : 0); },

  /* ---- WHAT AM I DOING, AND WHAT AM I NETTING? (tests/work-report.mjs) ----
     The panel's live line. Everything static about a unit (HP, ATK, DEF) you
     learn once; what it is DOING and what that is worth per day changes all
     the time, and is the thing worth watching. The rates here are computed
     from the SAME constants the gather/production code actually applies —
     mode multiplier, origin-card multipliers, the station's terrain bonus and
     the level-3 hall boost — so the number on the panel is the number going
     into the granary, not a nominal figure from the config table.
     Returns { icon, what, rate, working } — `rate` is null when the job pays
     no resource (building, marching), `working` is false while still walking
     to the job, so "on the way" never claims income it isn't earning yet. */
  dayLen() { return CFG.DAY_MS / 1000; },     // seconds of real time in one in-game day

  /* WHOSE HANDS THESE ARE (the retention pass, tests/moderate-dials.mjs).
     `gather` is the PLAYER's difficulty dial — it is the whole of Hard's
     stated "slower gathering" identity — and `aiOutput` is the rival's, the
     pair production has always branched on (see the modeMult line in the
     work task). Hand-gathering never made that branch: all three income
     paths and both panel readouts multiplied by `gather` whatever the
     gatherer's owner was, so on Hard the RIVAL paid the player's 10% tax on
     every log, every stone and every fish it cut by hand.
     That is not a small thing to get wrong, because AI.workTheLand is
     load-bearing: hand-gathering is the only way the chief makes the worked
     ground its stations must stand on, and stubbing it out leaves the rival
     on one building and a level-1 hall at day 200. Hard was quietly handing
     it a tax the design never wrote down.
     ONE helper, asked by every rate in the game, so the two can never drift
     apart again. `aiGather` is declared for symmetry with `aiOutput` and
     defaults to 1: the rival's difficulty lives on its own dials, not on
     the player's. */
  gatherMode(u) {
    const m = G.modeCfg();
    return (u && u.owner === 'P') ? m.gather : (m.aiGather == null ? 1 : m.aiGather);
  },
  /* A CARD'S RICHER HARVEST IS MORE IN TOTAL, NOT FASTER (the operator's
     ruling, tests/deck-growth.mjs). gatherMode is the PACE — how fast a hand
     strips a tile — and a card that paid through it (as the first cut did)
     only emptied the ground sooner: a stand gave exactly its stock either
     way, and a stone seam, the map's one finite resource, gave not one stone
     more. So a card is a separate factor on the CREDIT alone: every load comes
     home richer (or, for a blighted rival, poorer) while the tile depletes at
     its own rate. Hand gathering, both kinds of fishing, the meat of a kill
     and the panel's work line all ask HERE, so a card can never pay one of
     them and forget another. `ctx` is where the work is done (the gatherer,
     the kill's spot) for a card that reaches only part of the map. Exactly 1
     while no timed card is running. */
  gatherYield(owner, ctx) {
    return window.Deck && Deck.mult ? Deck.mult('gather', owner, ctx) : 1;
  },
  /* THE WORK TICK IS FOG-HONEST (tests/wild-life.mjs §7 — found by the
     five-player playtest with no card running: the rival's gatherers floated
     "+wood"/"+food" out of the unexplored dark, five in 25 seconds). The
     floats are drawn AFTER the fog, and the gather tick was owner-blind (the
     rival hand-gathers too — AI.workTheLand), so every rival woodcutter in
     the black wrote where it was working across the map: exactly what the
     fog exists to hide. A unit's work cue — the "+res" glance-tick
     (R.workFloat) and a sapper's spadefuls and stone dust — is drawn only
     where the PLAYER can see the unit's own tile. The player's own hands
     are never in the fog (their people are where the light comes from), so
     theirs always float; anyone else's floats in sight and never out of it.
     Asked BEFORE the throttle, so a hand first seen is due its tick at once
     (R.workFloat's own rule: a missing entry means "due now"). */
  seenWork(u) {
    return !!u && (u.owner === 'P' || G.visibleAt(u.x | 0, u.y | 0));
  },
  workFloat(u, txt) { return this.seenWork(u) ? R.workFloat(u, txt) : false; },
  // how much faster a work site, upgrade, wall works or bridge works rises
  // under a running card (Deck.buildRate, js/deckfx-growth.js) — 1 with none
  buildRate(b) {
    return window.Deck && Deck.buildRate ? Deck.buildRate(b) : 1;
  },

  workReport(u) {
    if (!u) return null;
    // on a tower's stairs or its platform (js/lookout.js)
    if ((u.perch || u.climb || (u.task && u.task.type === 'mantower')) && window.Lookout) {
      const lr = Lookout.workReport(u);
      if (lr) return lr;
    }
    const t = u.task, at = (x, y) => (u.x | 0) === x && (u.y | 0) === y;
    const mode = G.modeCfg();
    const per = (rate, res) => ({ res, n: rate * this.dayLen() });
    if (u.tUnit) return { icon: '⚔️', what: 'In combat', rate: null, working: true };
    if (u.tBld) return { icon: '⚔️', what: 'Attacking a building', rate: null, working: true };
    if (this.isLevied(u) && !t)
      return { icon: '⚔', what: 'Under arms — the levy', rate: null, working: false };
    if (!t) {
      if (u.stance === 'guard') return { icon: '🛡️', what: 'Defending', rate: null, working: true };
      return { icon: '💤', what: 'Idle', rate: null, working: false };
    }
    if (t.type === 'banish') return { icon: '👋', what: 'Leaving the valley', rate: null, working: false };
    if (t.type === 'gather') {
      const g = CFG.GATHER[S.map.terrain[MapGen.idx(t.x, t.y)]];
      const sx = t.sx == null ? t.x : t.sx, sy = t.sy == null ? t.y : t.sy;
      const on = at(sx, sy);
      const name = { wood: 'Felling timber', stone: 'Quarrying stone', food: 'Harvesting food' };
      const ico = { wood: '🪓', stone: '⛏️', food: '🧺' };
      if (!g) return { icon: '🚶', what: 'Heading out', rate: null, working: false };
      const n = g.rate * this.dayLen() * this.gatherMode(u) * (window.Cards ? Cards.gatherMult(u.owner, g.res) : 1) *
        this.gatherYield(u.owner, u);
      return { icon: ico[g.res] || '🧺', what: on ? name[g.res] : 'Walking to the ' + g.res,
        rate: on ? { res: g.res, n } : null, working: on };
    }
    if (t.type === 'fish' || t.type === 'shorefish') {
      const shore = t.type === 'shorefish';
      const on = shore ? at(t.sx, t.sy) : at(t.x, t.y);
      const n = (shore ? CFG.SHORE_FISH.rate : CFG.FISH.rate) * this.dayLen() * this.gatherMode(u) *
        (window.Cards ? Cards.fishMult(u.owner) : 1) * this.gatherYield(u.owner, u);
      return { icon: '🎣', what: on ? (shore ? 'Line-fishing the shoal' : 'Nets out') : 'Rowing to the shoal',
        rate: on ? { res: 'food', n } : null, working: on };
    }
    if (t.type === 'work') {                       // stationed on a plot
      const b = Bld.get(t.id);
      if (!b) return { icon: '💤', what: 'Idle', rate: null, working: false };
      const nm = Bld.def(b.key).name;
      const on = at(b.x, b.y);
      const out = (Bld.lv(b).out) || {};
      const key = Object.keys(out)[0];
      if (!on) return { icon: '🚶', what: 'Walking to the ' + nm, rate: null, working: false };
      if (b.upgrading > 0) return { icon: '🔨', what: nm + ' — upgrading', rate: null, working: true };
      if (!key) return { icon: '🛠️', what: 'Working the ' + nm, rate: null, working: true };
      const tc = Bld.tcOf(u.owner);
      const tcBoost = tc && tc.level >= 3 && Bld.done(tc) ? 1.1 : 1;
      const modeMult = u.owner === 'P' ? mode.output : (mode.aiOutput || 1);
      // a homestead's share, or else a road's (never both — Bld.roadBoost), as Bld.dailyProduction pays
      const n = out[key] * Bld.nearBonus(b) * tcBoost * modeMult * Bld.homesteadMult(b) * Bld.roadMult(b, 'yield') *
        (window.Cards ? Cards.prodMult(u.owner, b) : 1) *
        (window.Deck && Deck.mult ? Deck.mult('produce', u.owner, b) : 1);   // a card's richer work (Bld.dailyProduction)
      return { icon: '🛠️', what: 'Working the ' + nm, rate: { res: key, n }, working: true };
    }
    if (t.type === 'build') {
      const b = Bld.get(t.id);
      if (!b) return { icon: '💤', what: 'Idle', rate: null, working: false };
      const nm = Bld.def(b.key).name;
      const near = Math.hypot(Bld.cx(b) - u.x, Bld.cy(b) - u.y) <= 1.55 + Bld.reach(b);
      if (!near) return { icon: '🚶', what: 'Walking to the ' + nm, rate: null, working: false };
      // the days left at the pace the works are really going (a card's quicker hands included)
      if (b.construction > 0) return { icon: '🔨', what: 'Raising the ' + nm, rate: null, working: true, left: Bld.siteLeft(b) };
      if (b.upgrading > 0) return { icon: '🔨', what: 'Upgrading the ' + nm, rate: null, working: true, left: b.upgrading / this.buildRate(b) };
      return { icon: '🔧', what: 'Mending the ' + nm, rate: null, working: true,
        pct: Math.round(b.hp / b.maxhp * 100) };
    }
    if (t.type === 'terraform') {
      const nm = { dig: 'Digging a trench', bridge: 'Raising a bridge', clear: 'Clearing the ground',
        mound: 'Raising a mound', bridgeup: 'Reinforcing the bridge' };
      return { icon: '⛏️', what: nm[t.job] || 'Working the ground', rate: null, working: true };
    }
    if (t.type === 'garrison') return { icon: '🛖', what: 'Taking shelter', rate: null, working: false };
    if (t.type === 'board') return { icon: '⚓', what: 'Boarding', rate: null, working: false };
    if (t.type === 'move') return { icon: '🚶', what: 'Marching', rate: null, working: false };
    if (t.type === 'flee') return { icon: '💨', what: 'Fleeing', rate: null, working: false };
    return { icon: '💤', what: 'Idle', rate: null, working: false };
  },

  setPath(u, tx, ty) {
    const p = Path.find(u.x | 0, u.y | 0, tx, ty, u.owner, this.domain(u), this.wearPrefer(u));
    if (p) { u.path = p; u.pathI = 0; }
    return !!p;
  },
  /* THE ROAD CALLS THE WALKER (CFG.WEAR.prefer, tests/worn-paths.mjs): a
     villager on a WORK trip — the trips that wear paths — prices worn ground
     cheaper, so its route bends onto the road its town already walks. The
     same trips that make roads keep to them, which is what keeps a town to a
     few roads instead of a scribble of near-parallel ones. Everyone else
     (soldiers, a plain walk, a hull) keeps the unweighted search, and so does
     a villager while no ground anywhere is worn to trodden earth (G._wearRoads
     — the weighted search is never paid for in a world without roads).
     THE PLAYER'S HANDS ONLY: the rival's wear is recorded only where the
     player can see it (G.noteWear), so a road under the rival's feet would
     make its economy hang on what the player happened to be looking at. */
  wearPrefer(u) {
    // THE ROAD BUILDER (js/roads.js): built roads call every land unit of the player's
    if (window.Roads && Roads.on()) return Roads.count() && u.owner === 'P' && !this.isNaval(u) ? Roads.cost() : null;
    if (!G._wearRoads || u.owner !== 'P' || !this.isVillager(u) || !u.task || !CFG.WEAR.tasks.includes(u.task.type)) return null;
    const P = CFG.WEAR.prefer;
    if (!this._wearCost) {
      this._wearCost = (x, y) => P[G.wearLevel(x, y)] || 1;
      this._wearCost.min = Math.min(...P);
    }
    return this._wearCost;
  },

  /* A HULL HAS WATER OF ITS OWN (build 292, tests/elbow-room.mjs — the operator:
     "When multiple warships are created, they occupy a single space… They should
     never be arrayed on a single spot"). Who holds a tile of water: a hull bound
     there, one at rest on it, a boat at its nets. A dock launches onto free water
     (Bld.spawnSpotAt), a sail order ends on it (hullBerth), a fleet takes a tile a
     hull (formationMove), and any two that come to rest together drift apart
     (separateHulls). `skip`: the hulls being given their places now. */
  hullOn(x, y, skip) {
    for (const o of S.units) {
      if (!this.isNaval(o) || (skip && (skip === o || (skip.has && skip.has(o))))) continue;
      const e = this.moving(o) ? o.path[o.path.length - 1] : null;
      if (e ? e.x === x && e.y === y : (o.x | 0) === x && (o.y | 0) === y) return o;
    }
    return null;
  },
  hullBerth(u, x, y) {
    if (!this.hullOn(x, y, u) || !Path.passable(x, y, u.owner, 'water')) return { x, y };
    let best = null, bd = 1e9;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.hypot(dx, dy);
      if (d >= bd || !Path.passable(x + dx, y + dy, u.owner, 'water') || Bld.at(x + dx, y + dy) || this.hullOn(x + dx, y + dy, u)) continue;
      if (!this.roadTo(u, x + dx, y + dy)) continue;
      bd = d; best = { x: x + dx, y: y + dy };
    }
    return best || { x, y };
  },

  moveTo(u, tx, ty, exact) {
    if (!exact && u.owner === 'P' && this.isNaval(u)) { const w = this.hullBerth(u, tx, ty); tx = w.x; ty = w.y; }
    u.task = { type: 'move', x: tx, y: ty };
    u.tUnit = 0; u.tBld = 0; u.assault = false;   // a plain walk order stands the assault down
    if (u.jobs) u.jobs = null;   // an explicit walk order cancels any queued sapper work
    return this.setPath(u, tx, ty);
  },

  /* ---- DEFEND stance: hold a perimeter around the Town Center / Dock ---- */
  // which units can be told to Defend — every land soldier and every warship
  canDefend(u) { return this.isMilitary(u); },
  // which guard doctrine a defender fights under (CFG.GUARD.holdByClass /
  // chaseByClass): the workshop's engines hold closest and never chase, the
  // ranges' bows a ring further with one step of trail, the barracks' blades
  // the outer watch with two. Warships keep their own dock rules.
  guardClass(u) {
    if (this.isNaval(u)) return 'naval';
    if (this.isSiege(u) || u.kind === 'ballista') return 'siege';
    return CFG.UNITS[u.kind].rng ? 'ranged' : 'melee';
  },
  // the guard post for a defending unit: {x,y, r1 (hold radius), chase (trail
  // allowance while engaged), r2 (sortie/leash)} centred on its own Town
  // Center (land) or nearest Dock (warships). null = no home.
  guardCenter(u) {
    const naval = this.isNaval(u);
    let b = null;
    if (naval) {
      let bd = 1e9;
      for (const o of S.buildings)
        if (o.owner === u.owner && o.key === 'dock' && Bld.done(o)) {
          const d = Math.hypot(Bld.cx(o) - u.x, Bld.cy(o) - u.y);
          if (d < bd) { bd = d; b = o; }
        }
    } else b = Bld.tcOf(u.owner);
    if (!b) return null;
    const G2 = CFG.GUARD, cx = Bld.cx(b), cy = Bld.cy(b);
    let r1, chase;
    if (naval) {
      r1 = G2.navalRadius * (1 + G2.levelStep * ((b.level || 1) - 1));
      chase = 1.8;
    } else {
      // land holds are FIXED per doctrine — no level scaling: a bigger hall
      // doesn't mean the watch stands further from it
      const cls = this.guardClass(u);
      r1 = Math.min((G2.holdByClass && G2.holdByClass[cls]) || G2.radius, G2.maxRadius || 8);
      chase = (G2.chaseByClass && G2.chaseByClass[cls] != null) ? G2.chaseByClass[cls] : 1.8;
      /* THE HARD BOUND (CFG.GUARD.hold / .leash): the doctrine says where a
         guard wants to stand, these say how far it is ever allowed to. The
         trail allowance is what is LEFT of the leash once the ring is spent,
         so hold + chase can never exceed it however the classes are tuned.
         THE PLAYER'S GUARDS ONLY, and for the reason bestFoe is the rival's
         scorer alone: the player commands their own army. A tight ring is
         safe from the ambush it was asked for, and it deliberately cannot
         answer a siege engine standing off past the leash — that is an
         attack order, which a player can give and a chief cannot be told to.
         The rival keeps its own doctrine ring so its garrison still meets
         the guns (Combat.threatOf, tests/defend-hold.mjs). */
      if (u.owner === 'P') {
        if (G2.hold != null) r1 = Math.min(r1, G2.hold);
        if (G2.leash != null) chase = Math.max(0, Math.min(chase, G2.leash - r1));
      }
    }
    return { x: cx, y: cy, r1, chase, r2: r1 + Math.max(1.2, r1 * G2.sortie), naval: !!naval, owner: u.owner };
  },
  /* the max distance a defender may hold from its hall TOWARD a given point.
     REDESIGNED after a real day-148 game ("my soldiers keep ranging out too
     far… out of the range of my towers for support, and getting killed"):
     natural barriers used to stretch the watch — a treeline thirteen tiles
     out counted as "the walls of home", so guards held at it, far past every
     tower, and died piecemeal. A treeline is not a wall. The defended ground
     is now built from the DEFENSES the player actually raised:
       · base — the tight Town Center ring (r1, ~6-8 tiles);
       · a finished own tower / war camp TOWARD the threat extends the watch
         to stand under its arrows (its distance + ~70% of its range), so
         soldiers balance the hall and the batteries that cover them;
       · the own wall line along the ray is a hard CEILING — guards hold
         INSIDE their wall and wait for the breach, never volunteering past
         it. When a section falls the ray stops hitting it, the ceiling
         lifts, and the garrison meets whatever comes through.
     Want soldiers further out than the defenses reach? Turn Defend off —
     that is exactly what the stance toggle means. */
  holdRadius(g, fx, fy) {
    if (g.naval) return g.r1;                       // ships keep their fixed dock radius
    const MAXR = CFG.GUARD.maxNatural || 14;
    const dx = fx - g.x, dy = fy - g.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    let hold = g.r1;
    for (const b of S.buildings) {
      if (b.owner !== g.owner || (b.key !== 'tower' && b.key !== 'warcamp') || !Bld.done(b)) continue;
      const tx = Bld.cx(b) - g.x, ty = Bld.cy(b) - g.y;
      const along = tx * ux + ty * uy;                        // how far out along this ray the battery sits
      if (along < 0.5 || along > MAXR) continue;
      const lv = CFG.BUILDINGS[b.key].levels[(b.level || 1) - 1] || {};
      const rng = lv.range || 4.5;
      // the extension is only real where the lane actually passes UNDER the
      // battery's arrows — a tower far off the ray covers nothing here
      if (Math.abs(tx * uy - ty * ux) > rng + 1) continue;
      hold = Math.max(hold, Math.min(MAXR, along + rng * 0.7));
    }
    // …but never past the player's hard bound: a lane may pull the watch out
    // to the edge of its own tower's cover, and that was still wide enough to
    // be cut off and ambushed. The wall ceiling below may only tighten it
    // further. (Owner-gated for the reason guardCenter gives.)
    if (g.owner === 'P' && CFG.GUARD.hold != null) hold = Math.min(hold, CFG.GUARD.hold);
    // the own wall line caps the hold INSIDE it — walk the ray at half-tiles
    // so a diagonal line can't be stepped over
    for (let s = 1; s <= Math.min(MAXR, hold + 1.5); s += 0.5) {
      const b = Bld.at(Math.round(g.x + ux * s), Math.round(g.y + uy * s));
      if (b && b.owner === g.owner && (b.key === 'wall' || b.key === 'gate') && Bld.done(b))
        return Math.max(1.5, Math.min(hold, s - 0.6));
    }
    return hold;
  },
  // walk back to just inside the perimeter (a 'guard' move task, which acquire()
  // leaves alone until it lands — that's the hysteresis that stops jittering).
  // BACK TO YOUR POST (tests/defend-hold.mjs): a guard remembers where it stood
  // when the fight began (u.guardPost, stamped in Combat.acquire) and returns to
  // THAT spot after the kill or an abandoned chase — not to a generic point on
  // the ring. The post is forgotten on arrival; the next fight stamps a fresh one.
  returnToGuard(u, g) {
    g = g || this.guardCenter(u);
    if (!g) return;
    const p = u.guardPost;
    let tx, ty;
    if (p && Math.hypot(p.x - g.x, p.y - g.y) <= this.holdRadius(g, p.x, p.y) + 0.5) {
      tx = p.x | 0; ty = p.y | 0;
    } else {
      const d = Math.hypot(u.x - g.x, u.y - g.y) || 1, rr = g.r1 * 0.82;
      tx = (g.x + (u.x - g.x) / d * rr) | 0; ty = (g.y + (u.y - g.y) / d * rr) | 0;
    }
    u.tUnit = 0; u.tBld = 0; u.tBridge = null;
    u.task = { type: 'move', x: tx, y: ty, guard: true };
    if (!this.setPath(u, tx, ty)) { u.task = null; u.guardPost = null; }
  },
  // is this soldier standing on ground its Defend stance would actually hold?
  // Past the bound (+ its chase allowance) the stance is meaningless — you
  // don't Defend while attacking the enemy — so the UI hides the button out
  // there (tests/defend-hold.mjs). A unit already IN the stance always keeps
  // its Stand Down button wherever it is.
  inDefendBounds(u) {
    const g = this.guardCenter(u);
    if (!g) return false;
    const d = Math.hypot(u.x - g.x, u.y - g.y);
    return d <= this.holdRadius(g, u.x, u.y) + (g.chase != null ? g.chase : 1.8) + 0.8;
  },
  // a fighter whose lock just cleared resolves to wherever its doctrine says
  // home is: defenders to their guard post, siege-line soldiers to their line
  // post. Used by the death-cleanup sites, which clear attacker locks directly.
  resolveAfterFight(o) {
    if (o.defend) this.returnToGuard(o);
    else if (o.strat === 'siege' && o.siegePost) {
      o.task = { type: 'move', x: o.siegePost.x, y: o.siegePost.y, guard: true };
      this.setPath(o, o.siegePost.x, o.siegePost.y);
    }
    // a card's war-wolf trots home to the hall after every fight, and a
    // ghost of the Ancestors' Host back to its post (js/deckfx-army.js)
    else if ((o.warWolf || (o.spectral && o.den && !o.strat)) && window.Deck && Deck.packHome) Deck.packHome(o);
  },
  // toggle the stance; turning it on pulls a strayed unit back to its perimeter
  setDefend(u, on) {
    if (!this.canDefend(u)) return;
    u.defend = !!on;
    u.strat = null; u.siegePost = null;   // Defend and the assault doctrines are exclusive
    if (on) u.assault = false;   // holding a perimeter ends any standing assault
    if (!on) return;
    const g = this.guardCenter(u);
    if (g && Math.hypot(u.x - g.x, u.y - g.y) > g.r1) this.returnToGuard(u, g);
    else { u.task = null; u.tUnit = 0; u.tBld = 0; u.tBridge = null; u.path = null; }
  },

  // stand on an OPEN tile beside the resource and work it — the wood/rock/
  // orchard tile itself is impassable now, so the villager harvests from the
  // edge (and felling it opens the ground). Returns false if it's fully walled.
  /* WHERE A GATHERER WOULD STAND to work this tile, or null if there is
     nowhere. Split out of assignGather so the UI can ASK the question before
     issuing an order that would only be refused (UI.gatherable) — the two must
     never drift, or the tap layer starts promising work the task layer won't
     take. */
  gatherEdge(u, tx, ty, reach) {
    /* A MINER WORKS FROM THE SIDE, OR FROM BEHIND (the referee’s live-play
       note: “standing at weird angles”). Work turns a villager toward the
       tile it works, and a villager is never shown from behind — so one
       standing SOUTH of a rock turned north to face it, was flipped to
       face the camera instead, and swung a pick at nothing with the stone
       at its back. From east or west the swing is a profile at the rock;
       from the north it faces the camera AND the rock. The south edge is
       taken only when nothing else is open. */
    const mining = S.map.terrain[MapGen.idx(tx, ty)] === T.HILLS;
    let best = null, bd = 1e9;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = tx + ox, y = ty + oy;
      if (!Path.passable(x, y, u.owner) || Bld.at(x, y)) continue;
      if (reach && !reach[MapGen.idx(x, y)]) continue;   // only where these feet can really walk (assignGather)
      // prefer an edge no one else is already working this node from, so a crew
      // spreads around the resource instead of stacking on one side
      const taken = S.units.some(o => o !== u && o.task && o.task.type === 'gather' &&
        o.task.x === tx && o.task.y === ty && o.task.sx === x && o.task.sy === y);
      const dd = Math.hypot(u.x - x, u.y - y) + (taken ? 100 : 0) + (mining && oy === 1 ? 40 : 0);
      if (dd < bd) { bd = dd; best = { x, y }; }
    }
    return best;
  },

  /* NOBODY IS SENT WHERE NO ROAD LEADS (tests/stranded.mjs — the operator, build
     291, with a picture of a villager stood behind a tree: "hit up against the
     tree, got stuck and didn't move"). Path.find answers an unreachable goal with
     the road to the nearest ground it CAN reach, so an order that only asked "is
     there a path" walked its man to the foot of a cliff and let him go there
     without a word. A road counts only when it ends where it was sent. */
  roadTo(u, x, y) {
    const p = Path.find(u.x | 0, u.y | 0, x, y, u.owner, this.domain(u), this.wearPrefer(u));
    const e = p && p[p.length - 1];
    return e && e.x === x && e.y === y ? p : null;
  },
  // every tile these feet can walk to; a yard's stand-in (UI.rallyStub, stood in
  // the middle of its building) asks from the ground round it. null: no answer
  walkReach(u) {
    const x = u.x | 0, y = u.y | 0;
    if (Path.passable(x, y, u.owner)) return Path.reachFrom([{ x, y }], false, u.owner);
    const spots = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) spots.push({ x: x + dx, y: y + dy });
    return Path.reachFrom(spots, false, u.owner);
  },
  /* THE NEAREST TILE OF THE SAME GOOD A HAND CAN REALLY WORK, `ter` the ground it
     was sent to (this tile first, then out to R): somewhere to stand, a free side,
     a road there. The middle of a wood has nowhere to stand, a tree may be felled
     before he arrives, a full one has no side left — and beside each of them
     stands another. null: nothing there these feet can work. */
  GATHER_R: 2,
  gatherNear(u, x, y, ter, R = this.GATHER_R) {
    const g = CFG.GATHER[ter];
    if (!g) return null;
    const reach = this.walkReach(u), lesson = u.owner === 'P' && window.Scenarios && Scenarios.mayGather;
    let best = null, bd = 1e9;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const nx = x + dx, ny = y + dy, d = Math.hypot(dx, dy);
      if (d >= bd || !MapGen.onBoard(nx, ny)) continue;
      const i = MapGen.idx(nx, ny);
      if (S.map.terrain[i] !== ter || !(S.map.resAmount[i] > 0) || Bld.at(nx, ny)) continue;
      if (u.owner === 'P' && !S.map.explored[i]) continue;
      if (lesson && !Scenarios.mayGather(nx, ny)) continue;
      if (!this.gatherRoom(u, nx, ny, reach)) continue;
      bd = d; best = { x: nx, y: ny };
    }
    return best;
  },
  // a gatherer whose tile is gone, or shut off, before he got to it: the next one
  // beside it, three times at most — never stood there with nothing said
  gatherAgain(u, t) {
    const n = (t.n || 0) + 1, k = n < 4 ? this.gatherNear(u, t.x, t.y, t.ter) : null;
    if (!k || !this.assignGather(u, k.x, k.y)) return false;
    u.task.n = n;
    return true;
  },
  // an order given up on the road says so (the player's own; tap rule 4)
  noWay(u, what) {
    u.task = null;
    if (u.owner === 'P') G.log(`No way through to the ${what} — ${this.isVillager(u) ? 'villager idle' : CFG.UNITS[u.kind].name + ' waiting'}`, true, undefined, true);
  },

  assignGather(u, tx, ty) {
    if (this.isLevied(u)) return false;   // under arms — the levy works nothing (tests/levy.mjs)
    // a lesson's own ground (Scenarios.mayGather, game 1): the taps say why (UI.lessonBars)
    if (u.owner === 'P' && window.Scenarios && Scenarios.mayGather && !Scenarios.mayGather(tx, ty)) return false;
    const g = CFG.GATHER[S.map.terrain[MapGen.idx(tx, ty)]];
    if (!g) return false;
    let best = this.gatherEdge(u, tx, ty);
    if (!best) return false;
    /* HOW CLOSE TO STAND. Hard up against the resource is right for a bush
       or a rock, whose art keeps to its own tile: the villager touches what
       it harvests instead of resting in the middle of the tile next door.
       A WOOD IS DIFFERENT. Its crowns are stamped in world space and hang a
       third of a tile past the edge, so a woodcutter eased 0.4 tiles in ends
       up standing ON the canopy rather than beside it — which is exactly
       what it looked like. Against forest the villager rests at the middle
       of the tile it works from, which clears the overhang and still reads
       as standing right next to the trees. */
    const ter = S.map.terrain[MapGen.idx(tx, ty)], STAND = ter === T.FOREST ? 0 : 0.4, was = u.task;
    const at = () => { u.task = {
      type: 'gather', x: tx, y: ty, sx: best.x, sy: best.y, res: g.res, ter,
      stx: best.x + 0.5 + (tx - best.x) * STAND, sty: best.y + 0.5 + (ty - best.y) * STAND,
    }; };
    at();
    let road = this.roadTo(u, best.x, best.y);
    if (!road) {   // the nearest side is shut off: the nearest he can walk to, or no order at all
      const reach = this.walkReach(u);
      best = this.gatherEdge(u, tx, ty, reach);
      if (best) { at(); road = this.roadTo(u, best.x, best.y); }
      if (!road) { u.task = was; return false; }
    }
    u.tUnit = 0; u.tBld = 0;
    u.path = road; u.pathI = 0;
    return true;
  },

  /* Send a villager out to claim (or take over) the gold seam at tx,ty. The
     works are only raised when they get there — see the 'claim' task. The
     miner stands ON the seam, like every other worker plot's crew, so the
     tile itself has to be walkable, which it is by construction (T.GOLDORE is
     in no BLOCK_TERR set, and Bld.solid leaves worker plots open). */
  assignMine(u, tx, ty) {
    if (this.isLevied(u)) return false;   // under arms — the levy works nothing (tests/levy.mjs)
    if (!this.isVillager(u) || !Bld.seamAt(tx, ty)) return false;
    const b = Bld.at(tx, ty);
    if (b && b.key === 'mine' && b.owner === u.owner) {
      // already ours — this is just a normal stationing order
      if (Bld.workersAssigned(b) >= Bld.maxWorkers(b)) return false;
      u.task = { type: 'work', id: b.id }; u.tUnit = 0; u.tBld = 0;
      return this.setPath(u, tx, ty);
    }
    if (!Bld.canClaimSeam(u.owner, tx, ty).ok) return false;
    u.task = { type: 'claim', x: tx, y: ty }; u.tUnit = 0; u.tBld = 0;
    return this.setPath(u, tx, ty);
  },

  // fishing boats harvest fish from stocked water tiles
  // water worth casting in at all: stocked, unbuilt, off the black rim
  fishableTile(tx, ty) {
    if (!MapGen.onBoard(tx, ty)) return false;   // off-map black rim — no fishing there
    const i = MapGen.idx(tx, ty);
    return S.map.terrain[i] === T.WATER && S.map.resAmount[i] > 0 && !Bld.at(tx, ty);
  },
  /* ONE BOAT PER TILE (tests/fishery.mjs). The fish task pins a boat ON its
     tile for as long as it works there, so two boats sent to the same water
     sit hull-in-hull: you cannot see how many you have, and you cannot pick
     one out to give it an order. A tile is CLAIMED by the boat working it,
     by one on its way to it, and by any idle hull parked on it. */
  fisherAt(tx, ty, except) {
    for (const u of S.units) {
      if (u.kind !== 'fishboat' || u === except) continue;
      if (u.task && u.task.type === 'fish') { if (u.task.x === tx && u.task.y === ty) return u; continue; }
      if ((u.x | 0) === tx && (u.y | 0) === ty) return u;      // idling right there
    }
    return null;
  },
  canFish(tx, ty, except) { return this.fishableTile(tx, ty) && !this.fisherAt(tx, ty, except); },
  assignFish(u, tx, ty) {
    if (u.kind !== 'fishboat' || !this.fishableTile(tx, ty)) return false;
    // the water is good but another hull already has it — take the nearest
    // free shoal instead of stacking on top of it (or refusing the order)
    // (…or no hull can get there: water a low bridge spans, tests/bridges.mjs)
    if (this.fisherAt(tx, ty, u) || !Path.passable(tx, ty, u.owner, 'water')) {
      const alt = MapGen.findNear(tx, ty, 4, (x, y) => this.canFish(x, y, u) && Path.passable(x, y, u.owner, 'water'));
      if (!alt) return false;
      tx = alt.x; ty = alt.y;
    }
    u.task = { type: 'fish', x: tx, y: ty };
    u.tUnit = 0; u.tBld = 0;
    return this.setPath(u, tx, ty);
  },

  // villagers can line-fish a shoal from the beach beside it (`edge`: the one
  // side to stand on — a work party shares a shoal's sides out, UI.partyShoreFish)
  assignShoreFish(u, tx, ty, edge) {
    if (this.isLevied(u)) return false;   // under arms — the levy works nothing (tests/levy.mjs)
    if (u.owner === 'P' && window.Scenarios && Scenarios.fishWhy && Scenarios.fishWhy()) return false;   // not a lesson's good
    if (!this.isVillager(u) || !MapGen.shoal(tx, ty) || S.map.resAmount[MapGen.idx(tx, ty)] <= 0)
      return false;
    let best = null, bd = 1e9;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = tx + ox, y = ty + oy;
      if (!Path.passable(x, y, u.owner) || Bld.at(x, y)) continue;
      if (edge && (x !== edge.x || y !== edge.y)) continue;
      const dd = Math.hypot(u.x - x, u.y - y);
      if (dd < bd) { bd = dd; best = { x, y }; }
    }
    if (!best) return false;
    if (!this.roadTo(u, best.x, best.y)) {   // that side is shut off: another, or no order (tests/stranded.mjs)
      const reach = this.walkReach(u); best = null; bd = 1e9;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = tx + ox, y = ty + oy, dd = Math.hypot(u.x - x, u.y - y);
        if (!reach || !MapGen.onBoard(x, y) || !reach[MapGen.idx(x, y)] || Bld.at(x, y) || (edge && (x !== edge.x || y !== edge.y))) continue;
        if (dd < bd) { bd = dd; best = { x, y }; }
      }
      if (!best) return false;
    }
    u.task = { type: 'shorefish', x: tx, y: ty, sx: best.x, sy: best.y };
    u.tUnit = 0; u.tBld = 0;
    return this.setPath(u, best.x, best.y);
  },

  // highest finished Sappers' Camp level for a tribe — gates the tiers
  // (1 trench/moat, 2 bridge, 3 clear)
  sapperTier(owner) {
    let lv = 0;
    for (const b of S.buildings)
      if (b.owner === owner && b.key === 'sapper' && Bld.done(b) && !b.upgrading) lv = Math.max(lv, b.level);
    return lv;
  },
  // which terraform job (if any) a sapper of this tribe can do on a tile
  terraformJob(owner, tx, ty) {
    const tier = this.sapperTier(owner); if (tier < 1) return null;
    // an own bridge with WORKS STANDING ON IT wants the same hands that raised
    // it — and it comes first, since the tile is no longer bridgeable anyway
    if (tier >= 2 && this._bridgeWorks(owner, tx, ty)) return 'bridgeup';
    if (Terraform.isDiggable(tx, ty)) return 'dig';
    if (tier >= 2 && Terraform.bridgeCrossing(tx, ty, owner) && !(Bld.bridgeAt && Bld.bridgeAt(tx, ty))) return 'bridge';
    if (tier >= 3 && Terraform.isClearable(tx, ty)) return 'clear';
    return null;
  },
  // an own bridge here that has been ordered reinforced and is still building?
  _bridgeWorks(owner, tx, ty) {
    const br = Bld.bridgeAt && Bld.bridgeAt(tx, ty);
    return br && br.owner === owner && br.upgrading > 0 ? br : null;
  },
  // can a sapper of this tribe do a SPECIFIC job on this tile? (tier + tile type)
  canTerraform(owner, tx, ty, job) {
    const tier = this.sapperTier(owner); if (tier < 1) return false;
    if (job === 'dig') return Terraform.isDiggable(tx, ty);
    if (job === 'bridge') return tier >= 2 && !!Terraform.bridgeCrossing(tx, ty, owner) && !(Bld.bridgeAt && Bld.bridgeAt(tx, ty));
    if (job === 'bridgeup') return tier >= 2 && !!this._bridgeWorks(owner, tx, ty);
    if (job === 'clear') return tier >= 3 && Terraform.isClearable(tx, ty);
    if (job === 'mound') return tier >= 3 && Terraform.isMoundable(tx, ty, owner);
    return false;
  },
  // the nearest sapper with nothing on: who a fresh set of bridge works calls out
  nearestIdleSapper(x, y, owner) {
    let best = null, bd = 1e9;
    for (const u of S.units) {
      if (u.owner !== (owner || 'P') || u.kind !== 'sapper' || u.task || u.tUnit) continue;
      const d = Math.hypot(u.x - x - 0.5, u.y - y - 0.5);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  },
  // order a sapper to reshape a tile: path to the open edge beside it, then work.
  // forceJob (from a panel tool) picks the job explicitly; else it's auto-detected.
  assignTerraform(u, tx, ty, forceJob) {
    if (u.kind !== 'sapper') return false;
    const job = forceJob ? (this.canTerraform(u.owner, tx, ty, forceJob) ? forceJob : null)
                         : this.terraformJob(u.owner, tx, ty);
    if (!job) return false;
    if (job === 'dig' && Terraform.digWouldSeal(tx, ty)) return false;   // reachability clamp, checked up front too
    const opts = [];
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = tx + ox, y = ty + oy;
      if (!Path.passable(x, y, u.owner) || Bld.at(x, y)) continue;
      opts.push({ x, y, d: Math.hypot(u.x - x, u.y - y) });
    }
    opts.sort((a, b) => a.d - b.d);
    let best = opts[0] || null;
    if (best && job === 'dig' && opts.length > 1) {
      // KEEP A WAY HOME (tests/work-order.mjs): dig standing on the side that
      // still connects to the town once this tile is a trench. The nearest
      // side can be a one-tile pocket between two cuts of the sapper's own
      // line — dig from there and it maroons itself on the wrong bank.
      const steps = this.homeSteps(u.owner);
      if (steps.length) {
        const home = opts.find(o => {
          const R = this._floodReach(o.x, o.y, u.owner, MapGen.idx(tx, ty));
          return steps.some(hi => R[hi]);
        });
        if (home) best = home;
      }
    }
    if (!best) return false;
    // 'bridgeup' is the odd one out: its clock lives on the BRIDGE and counts
    // DAYS, not seconds (see the terraform tick) — the task only mirrors it so
    // the panel has a bar to draw
    const works = job === 'bridgeup' ? this._bridgeWorks(u.owner, tx, ty) : null;
    const time = job === 'dig' ? CFG.TERRAFORM.dig : job === 'bridge' ? CFG.TERRAFORM.bridge
      : job === 'bridgeup' ? (works ? works.upgrading : 1)
      : job === 'mound' ? Terraform.moundTime(tx, ty) : CFG.TERRAFORM.clear;
    const STAND = 0.4;
    u.task = {
      type: 'terraform', job, x: tx, y: ty, sx: best.x, sy: best.y,
      stx: best.x + 0.5 + (tx - best.x) * STAND, sty: best.y + 0.5 + (ty - best.y) * STAND,
      t: time, total: works ? (works.upTotal || time) : time,
    };
    u.tUnit = 0; u.tBld = 0;
    return this.setPath(u, best.x, best.y);
  },

  /* ---------- WORK-ORDER INTELLIGENCE (tests/work-order.mjs) ----------
     A finished wall blocks the tile it stands on; so does a dug trench. A
     worker handed a LINE of such jobs must not take the near one first when
     finishing it would cut them off from the rest — "if I do spot 2 first I
     can't reach spot 1, so spot 1 comes first." pickWorkOrder returns the
     next job to do: the NEAREST one whose completion leaves every other
     pending job still workable. When the near job IS the cut, the pick falls
     past it to the far side — cross first, then work back homeward. */

  /* THE TOWN'S DOORSTEP — the passable tiles touching the hall. "Can I still
     get home?" must never ask for the hall's OWN tile: buildings are solid
     now (Bld.solid), so no flood can ever land inside the Town Center and
     every home check would silently answer "no" forever. Asking for the
     doorstep is the same question with an honest target. */
  homeSteps(owner) {
    const tc = Bld.tcOf(owner);
    if (!tc) return [];
    const sz = Bld.size('tc'), out = [];
    for (let dy = -1; dy <= sz; dy++) for (let dx = -1; dx <= sz; dx++) {
      if (dx >= 0 && dx < sz && dy >= 0 && dy < sz) continue;   // skip the footprint itself
      const x = tc.x + dx, y = tc.y + dy;
      if (MapGen.inB(x, y) && Path.passable(x, y, owner)) out.push(MapGen.idx(x, y));
    }
    return out;
  },

  // 4-dir land flood from (sx,sy) for this owner; blockIdx (a MapGen.idx, or
  // -1) is treated as solid — "what can I still reach once that tile is done?"
  _floodReach(sx, sy, owner, blockIdx) {
    const W = CFG.W;
    const seen = new Uint8Array(W * CFG.H);
    if (!MapGen.inB(sx, sy)) return seen;
    const q = [MapGen.idx(sx, sy)]; seen[q[0]] = 1;
    let head = 0;
    while (head < q.length) {
      const i = q[head++], x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!MapGen.inB(nx, ny)) continue;
        const ni = MapGen.idx(nx, ny);
        if (seen[ni] || ni === blockIdx || !Path.passable(nx, ny, owner)) continue;
        seen[ni] = 1; q.push(ni);
      }
    }
    return seen;
  },
  // tiles a worker could stand on to work a job: the ring around its footprint.
  // Builders reach the diagonal (the 1.55 floor); a sapper digs from the four
  // edges only — j.diag says which.
  _jobStands(j) {
    const s = j.size || 1, out = [];
    for (let dy = -1; dy <= s; dy++) for (let dx = -1; dx <= s; dx++) {
      if (dx > -1 && dy > -1 && dx < s && dy < s) continue;              // the footprint itself
      if (!j.diag && (dx === -1 || dx === s) && (dy === -1 || dy === s)) continue;   // corners
      out.push([j.x + dx, j.y + dy]);
    }
    return out;
  },
  // pending: [{x, y, size?, diag?, blocks?, noStandBld?, ref}] — candidates to
  // do next. protect (default pending): jobs that must STAY workable. Returns
  // the chosen entry, or null when nothing is reachable at all.
  pickWorkOrder(u, pending, protect) {
    protect = protect || pending;
    const R0 = this._floodReach(u.x | 0, u.y | 0, u.owner, -1);
    const standIn = (j, R) => this._jobStands(j).some(([x, y]) =>
      MapGen.inB(x, y) && R[MapGen.idx(x, y)] && !(j.noStandBld && Bld.at(x, y)));
    const cand = [];
    for (const j of pending) {
      let stand = null, bd = 1e9;
      for (const [x, y] of this._jobStands(j)) {
        if (!MapGen.inB(x, y) || !R0[MapGen.idx(x, y)]) continue;
        if (j.noStandBld && Bld.at(x, y)) continue;
        const d = Math.hypot(u.x - (x + 0.5), u.y - (y + 0.5));
        if (d < bd) { bd = d; stand = [x, y]; }
      }
      if (stand) cand.push({ j, d: bd, stand });
    }
    if (!cand.length) return null;
    cand.sort((a, b) => a.d - b.d);
    const live = protect.filter(pj => standIn(pj, R0));   // only guard what's reachable NOW
    let fallback = null, fbCut = 1e9;
    for (const c of cand) {
      if (!c.j.blocks) return c.j;   // finishing it blocks nothing — safe by nature
      // the worker ends this job standing beside it: from there, with the tile
      // now solid, every other live job must still have a stand tile
      const R1 = this._floodReach(c.stand[0], c.stand[1], u.owner, MapGen.idx(c.j.x, c.j.y));
      let cut = 0;
      for (const pj of live) {
        if (pj === c.j || (pj.x === c.j.x && pj.y === c.j.y)) continue;
        if (!standIn(pj, R1)) cut++;
      }
      if (!cut) return c.j;
      if (cut < fbCut) { fbCut = cut; fallback = c.j; }   // every order cuts something — least damage first
    }
    return fallback;
  },

  // WORK QUEUE — a sapper can be handed a whole line of tiles to dig/clear (from
  // a click-drag, like a wall line) and works them one after another. `u.jobs`
  // holds the pending {x,y,job}; `u.task` is the one it's on right now.
  queueTerraform(u, list) {
    if (u.kind !== 'sapper' || !list || !list.length) return 0;
    u.jobs = u.jobs || [];
    const active = u.task && u.task.type === 'terraform' ? u.task : null;
    let added = 0;
    for (const it of list) {
      if (u.jobs.some(j => j.x === it.x && j.y === it.y)) continue;      // already queued
      if (active && active.x === it.x && active.y === it.y) continue;     // already digging it
      u.jobs.push({ x: it.x, y: it.y, job: it.job });
      added++;
    }
    if (added && !active) this.startNextTerraform(u);   // idle sapper: begin at once
    return added;
  },
  // pull the next still-valid job off the queue and start it; clears the task
  // (idle) when nothing workable remains.
  startNextTerraform(u) {
    u.jobs = u.jobs || [];
    while (u.jobs.length) {
      let it;
      if (u.jobs.length > 1 && u.jobs.every(j => j.job === 'dig')) {
        // a trench LINE is order-sensitive: each dug tile blocks the ground
        // it's on, so pick the tile whose completion doesn't wall the sapper
        // off from the rest (pickWorkOrder — tests/work-order.mjs). Bridge /
        // clear / mound lines OPEN ground, and their queue order carries
        // meaning (the AI's breach lanes chain landings; mounds are sorted
        // shore-first) — those stay strictly first-in-first-out.
        const pick = this.pickWorkOrder(u, u.jobs.map(j =>
          ({ x: j.x, y: j.y, blocks: true, noStandBld: true, ref: j })));
        it = pick ? pick.ref : u.jobs[0];
        u.jobs.splice(u.jobs.indexOf(it), 1);
      } else it = u.jobs.shift();
      if (this.canTerraform(u.owner, it.x, it.y, it.job) &&
          !(it.job === 'dig' && Terraform.digWouldSeal(it.x, it.y)) &&
          this.assignTerraform(u, it.x, it.y, it.job)) return true;
      // else the tile was already reshaped / sealed / unreachable — skip it
    }
    u.task = null;
    return false;
  },

  nearestIdleVillager(x, y) {
    let best = null, bd = 1e9;
    for (const u of S.units) {
      if (u.owner !== 'P' || !this.isVillager(u) || this.isLevied(u) || u.task || u.tUnit) continue;   // a levied hand is not idle labor
      const d = Math.hypot(u.x - x - 0.5, u.y - y - 0.5);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  },

  // send a villager to construct or repair a building; frees up when done
  /* NOBODY BUILDS FROM THE WATER (the operator, with the picture: a villager
     sawing at a lakeside site while his own contact shadow sits on the lake).
     A builder is never PATHED onto water — Path.find only ever enqueues
     passable tiles — so one standing there arrived by some other road: a
     shore-fisher eased out to the water line when his shoal ran dry and then
     took the site beside him without needing to take a step, a save made
     before a rule tightened, a tile flooded under him by a sapper. Whatever
     the road, the picture is a lie and the rule is simple: while the work is
     on, stand on ground you could stand on.

     So a builder who finds himself somewhere he could not legally walk is
     moved to the nearest tile he could — one still inside working range of
     the site, which is what makes it a step and not a retreat. SHARING IS
     ALLOWED AND EXPECTED (the operator: "even if they have to share a tile
     with another villager that is also doing the construction"): with water
     on one or two sides of a site the landward tiles are the only ones there
     are, and the crew-ease below already spreads two or three builders
     across a tile they share. A tile nobody is on is still preferred, so a
     crew spreads out when it can and closes up when it cannot.

     Snapped, not walked: he is standing somewhere he could never have walked
     to, so there is no route out to follow. */
  buildStand(u, b) {
    const dom = this.domain(u);
    if (Path.passable(u.x | 0, u.y | 0, u.owner, dom)) return;
    const reach = 1.55 + Bld.reach(b);
    const cx = Bld.cx(b), cy = Bld.cy(b);
    const r = Math.ceil(reach) + 1;
    let best = null, bestKey = null;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = (cx + dx) | 0, y = (cy + dy) | 0;
      if (!MapGen.inB(x, y) || !Path.passable(x, y, u.owner, dom) || Bld.at(x, y)) continue;
      if (Math.hypot(cx - (x + 0.5), cy - (y + 0.5)) > reach) continue;
      // fewest neighbours first, then nearest to where he already is
      const crowd = S.units.reduce((n, o) => n + (o !== u && (o.x | 0) === x && (o.y | 0) === y ? 1 : 0), 0);
      const key = crowd * 1000 + Math.hypot(u.x - (x + 0.5), u.y - (y + 0.5));
      if (bestKey === null || key < bestKey) { bestKey = key; best = { x, y }; }
    }
    if (!best) return;                      // no legal ground in reach — leave him be
    u.x = best.x + 0.5; u.y = best.y + 0.5;
    u.path = null; u.pathI = 0;
  },

  /* EVERY BUILDER HAS A PLACE OF HIS OWN (build 292, tests/elbow-room.mjs — the
     operator: "villagers building something, they should never occupy the same
     spot, unless there is literally no where else to stand"). Every hand walks to
     the same goal and stops on the same tile, and the step up to the wall
     (R.workLean) then drew the crew over each other. With two or more on a site,
     one who shares his tile, or stands on the site itself, takes the nearest free
     tile beside it that he can walk to and works from there (`task.at`, in the
     save). Only when there is none does he share, a half tile apart, as before.
     A lone builder works from wherever he came up. True while he steps over.

     …AND THE PLACE IS ONE HE CAN WORK FROM (build 297 — the operator, with a phone
     shot of a crew at a lumber camp: "Space placement issue for villagers and the
     bottom one was glitching out"). A hand is at the works from 1.55 tiles off, so
     one walking straight up stops in the tile TWO away, and that tile was given him
     as his place: easing to its middle took him out of reach, he walked back in, and
     so on for good (one builder in six, and every corner of a 2x2 or 3x3 likewise).
     A place is a tile of the RING round the works now, and he stands in it where he
     can reach them (crewSpot). A SIDE BEFORE A CORNER, the lone hand too: from a
     corner he swings at the grass beside the wall. (Never for a line of wall, gate or
     road: there the nearest tile keeps him on his own side of it.) */
  crewSpot(b, at) {
    const cx = Bld.cx(b), cy = Bld.cy(b), dx = at.x + 0.5 - cx, dy = at.y + 0.5 - cy;
    const k = Math.min(1, (1.47 + Bld.reach(b)) / (Math.hypot(dx, dy) || 1));
    return { x: cx + dx * k, y: cy + dy * k };
  },
  // which of the ring round the works a tile is: 0 none of it, 1 a side, 2 a corner
  crewRing(b, x, y) {
    const s = Bld.size(b), ox = Math.max(b.x - x, x - b.x - s + 1, 0), oy = Math.max(b.y - y, y - b.y - s + 1, 0);
    return ox > 1 || oy > 1 ? 0 : ox + oy;
  },
  crewPlace(u, b, t) {
    const ux = u.x | 0, uy = u.y | 0;
    // (a place an older save gave him out of reach, or one built on since, is no place)
    if (t.at && !t.at.shared && (!this.crewRing(b, t.at.x, t.at.y) || Bld.at(t.at.x, t.at.y))) t.at = null;
    if (t.at) {
      if (ux === t.at.x && uy === t.at.y) return false;
      if (this.moving(u)) return true;
      if (!t.at.shared && !t.at.re) { t.at.re = 1; if (this.setPath(u, t.at.x, t.at.y)) return true; }
      t.at = { x: ux, y: uy, shared: 1 };   // cut off on the way: he works from here
      return false;
    }
    const others = S.units.filter(o => o !== u && !this.isNaval(o) && !this.isWild(o) && !this.isPassive(o));
    // (those at the works or nearly: one still on the road moves nobody)
    const mates = others.filter(o => o.task && o.task.type === 'build' && o.task.id === b.id &&
      Math.hypot(Bld.cx(b) - o.x, Bld.cy(b) - o.y) <= 2.6 + Bld.reach(b));
    const taken = (x, y) => others.some(o => o.task && o.task.at ? o.task.at.x === x && o.task.at.y === y
      : !this.moving(o) && (o.x | 0) === x && (o.y | 0) === y);
    const line = b.key === 'wall' || b.key === 'gate' || b.key === 'road', sz = Bld.size(b);
    if (!mates.length) {
      if (line || Bld.covers(b, ux, uy)) return false;
      // alone, he is drawn stepped up to the wall (R.workLean): well enough, unless that is a corner or somebody stands there
      const rx = Math.max(b.x - 1, Math.min(b.x + sz, ux)), ry = Math.max(b.y - 1, Math.min(b.y + sz, uy));
      if (this.crewRing(b, rx, ry) === 1 && !taken(rx, ry)) return false;
    }
    const cx = Bld.cx(b), cy = Bld.cy(b), R = Math.ceil(1.55 + Bld.reach(b)) + 1;
    const from = new Map([[ux + ',' + uy, null]]), q = [{ x: ux, y: uy, n: 0 }];
    // the home side first, for a hand who has to step off the site itself
    const tc = Bld.tcOf(u.owner), hx = tc ? Bld.cx(tc) - ux : 0, hy = tc ? Bld.cy(tc) - uy : 0;
    const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort((a, z) => (z[0] * hx + z[1] * hy) - (a[0] * hx + a[1] * hy)).concat([[1, 1], [-1, -1], [1, -1], [-1, 1]]);
    let best = null, cost = 1e9;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      if (c.n >= cost) break;                              // nothing farther can be better
      const ring = this.crewRing(b, c.x, c.y), k = c.n + (ring === 2 && !line ? 3.5 + sz : 0);
      if (ring && k < cost && !Bld.at(c.x, c.y) && !taken(c.x, c.y)) { best = c; cost = k; }
      for (const [ox, oy] of ways) {
        const x = c.x + ox, y = c.y + oy, k = x + ',' + y;
        // round the works, never through them: a hand let across a wall going up was shut out the day it stood
        if (Bld.at(x, y) && !(Bld.covers(b, c.x, c.y) && Bld.covers(b, x, y))) continue;
        if (from.has(k) || Math.abs(x + 0.5 - cx) > R || Math.abs(y + 0.5 - cy) > R || !Path.canStep(c.x, c.y, x, y, u.owner, this.domain(u))) continue;
        from.set(k, c); q.push({ x, y, n: c.n + 1 });
      }
    }
    if (!best) { t.at = { x: ux, y: uy, shared: 1 }; return false; }
    t.at = { x: best.x, y: best.y };
    if (!best.n) return false;
    const path = [];
    for (let k = best; from.get(k.x + ',' + k.y); k = from.get(k.x + ',' + k.y)) path.push({ x: k.x, y: k.y });
    u.path = path.reverse(); u.pathI = 0;
    return true;
  },

  assignBuild(u, b) {
    if (this.isLevied(u)) return false;   // under arms — the levy works nothing (tests/levy.mjs)
    u.task = { type: 'build', id: b.id };
    u.tUnit = 0; u.tBld = 0;
    return this.setPath(u, b.x, b.y);
  },

  // formation move: everyone converges on the clicked tile. Goals are picked by
  // flood-filling walkable ground outward from the click, so every spot is
  // guaranteed reachable and clustered where the player tapped — no unit ever
  // wanders off to a "nearby" tile that's actually across a lake or ridge.
  // Melee take the spots toward the approach front, ranged fill in behind.
  // keep every land unit off the impassable map rim — after loading a save made
  // before the hard border existed, or one that ended a move on the very edge, a
  // unit could be sitting on the outermost ring. Nudge it to the nearest open tile.
  clampToBoard() {
    const W = CFG.W, H = CFG.H;
    for (const u of S.units) {
      const x = u.x | 0, y = u.y | 0;
      if (x > 0 && y > 0 && x < W - 1 && y < H - 1) continue;
      const sx = Math.max(1, Math.min(W - 2, x)), sy = Math.max(1, Math.min(H - 2, y));
      // the outer ring is now off-map void — pull ANY unit off it, boats included
      // (a hull left on the old navigable rim by a pre-lockdown save floats to the
      // nearest real water), onto ground/water it can legally occupy
      const naval = this.isNaval(u), dom = naval ? 'water' : this.domain(u);
      const ok = naval
        ? (px, py) => Path.passable(px, py, u.owner, 'water') && !Bld.at(px, py)
        : (px, py) => Path.passable(px, py, u.owner, dom) && !Bld.at(px, py);
      const spot = MapGen.findNear(sx, sy, 10, ok);
      if (spot) {
        u.x = spot.x + 0.5; u.y = spot.y + 0.5;
        u.path = null; u.pathI = 0;
        if (u.anchor) u.anchor = { x: u.x, y: u.y };
      }
    }
  },

  groupMove(ids, tx, ty) {
    // ships and land troops can't share a formation (different domains), so each
    // half forms up on its own — a fleet spreads over water, a war party over land
    const all = ids.map(id => this.get(id)).filter(Boolean);
    const navy = all.filter(o => this.isNaval(o));
    const land = all.filter(o => !this.isNaval(o));
    if (navy.length) this.formationMove(navy, tx, ty, 'water');
    if (land.length) this.formationMove(land, tx, ty);
  },

  // spread a same-domain group into a block of open tiles around the target, the
  // front ranks (melee) leading. domain 'water' routes ships over water tiles.
  // DENSE RANKS (tests/army-groups.mjs): two units of the same KIND share a
  // tile, so a war party lands as a tight block instead of a sprawl — half the
  // footprint, same melee-front / ranged-behind order.
  // THREE RANKS (operator, build 196: "soldiers in front, archers in the middle
  // and siege engines in the back"): the engines (a catapult, a ballista, a
  // trebuchet, a siege tower) march behind the bows instead of among them.
  formationMove(units, tx, ty, domain) {
    if (!units.length) return;
    const cx = units.reduce((s, u) => s + u.x, 0) / units.length;
    const cy = units.reduce((s, u) => s + u.y, 0) / units.length;
    let dx = tx + 0.5 - cx, dy = ty + 0.5 - cy;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    const start = Path.passable(tx, ty, 'P', domain) ? { x: tx, y: ty }
      : MapGen.findNear(tx, ty, 6, (x, y) => Path.passable(x, y, 'P', domain));
    if (!start) { for (const u of units) this.moveTo(u, tx, ty); return; }
    // melee front, bows behind, engines last — and same kinds adjacent so they pair onto shared tiles
    const rank = u => (this.isSiege(u) || u.kind === 'ballista' ? 2 : CFG.UNITS[u.kind].rng ? 1 : 0);
    const order = units.slice().sort((a, b) => rank(a) - rank(b) ||
      (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
    let needed = 0;
    const afloat = domain === 'water', fleet = afloat ? new Set(units) : null;   // hulls never pair up: a tile each (hullOn)
    for (let i = 0; i < order.length; i++) {
      needed++;
      if (!afloat && order[i + 1] && order[i + 1].kind === order[i].kind) i++;   // this pair shares a tile
    }
    const spots = [];
    const seen = new Set([start.x + ',' + start.y]);
    const q = [start];
    while (q.length && spots.length < needed) {
      const c = q.shift();
      if (!afloat || !this.hullOn(c.x, c.y, fleet)) spots.push(c);
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = c.x + ox, ny = c.y + oy, k = nx + ',' + ny;
        if (seen.has(k) || !Path.passable(nx, ny, 'P', domain)) continue;
        seen.add(k);
        q.push({ x: nx, y: ny });
      }
    }
    // frontmost spots (furthest along the direction of travel) first
    spots.sort((a, b) => (b.x * dx + b.y * dy) - (a.x * dx + a.y * dy));
    if (!spots.length) spots.push(start);
    let si = 0;
    for (let i = 0; i < order.length; i++) {
      const spot = spots[Math.min(si++, spots.length - 1)];
      this.moveTo(order[i], spot.x, spot.y, true);
      if (!afloat && order[i + 1] && order[i + 1].kind === order[i].kind) {
        this.moveTo(order[i + 1], spot.x, spot.y);
        i++;
      }
    }
  },

  /* SIEGE ORDER (tests/army-strategies.mjs) — the army splits by role:
     ARTILLERY (engines with a throw; the ranges' bows stand in when the party
     has no engines) bombards the chosen building; the FOOT LINE posts up
     between the guns and the target and stands its ground; bows and horses
     not on the guns post just behind the line as the reaction force. Nobody
     free-hunts: siegeGuard only engages what comes to the line. */
  /* Who would serve as the guns? Engines first; with none, the ranges' bows
     stand in — never cavalry, who won't stand a battery. This is the ONE
     answer to "can this party lay a siege at all": siegeOrder asks it, and so
     does the group panel's Siege button, so the button can never offer a
     doctrine the order itself would refuse (tests/army-strategies.mjs). */
  siegeArtillery(mem) {
    const isEngine = o => (this.isSiege(o) || o.kind === 'ballista') && CFG.UNITS[o.kind].atk > 0;
    const isCav = o => o.kind === 'rider' || o.kind === 'lancer' || o.kind === 'horsearcher';
    const engines = mem.filter(isEngine);
    return engines.length ? engines : mem.filter(o => !isEngine(o) && !isCav(o) && CFG.UNITS[o.kind].rng);
  },
  siegeOrder(ids, b) {
    const mem = ids.map(id => this.get(id)).filter(o => o && this.isMilitary(o) && !this.isNaval(o));
    if (!mem.length) return false;
    const isEngine = o => (this.isSiege(o) || o.kind === 'ballista') && CFG.UNITS[o.kind].atk > 0;
    const isCav = o => o.kind === 'rider' || o.kind === 'lancer' || o.kind === 'horsearcher';
    const artillery = this.siegeArtillery(mem);
    if (!artillery.length) return false;   // nothing that can lay a siege — caller falls back
    const line = mem.filter(o => !isEngine(o) && !isCav(o) && !CFG.UNITS[o.kind].rng);
    const support = mem.filter(o => artillery.indexOf(o) < 0 && line.indexOf(o) < 0);
    const cx = mem.reduce((s, o) => s + o.x, 0) / mem.length;
    const cy = mem.reduce((s, o) => s + o.y, 0) / mem.length;
    const tx = Bld.cx(b), ty = Bld.cy(b);
    let dx = tx - cx, dy = ty - cy;
    const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    // the guns stand off at their own range; the line holds between guns and
    // target, the reaction force a step behind the line
    const rng = Math.min(...artillery.map(o => CFG.UNITS[o.kind].rng || 3.5));
    const standoff = Math.max(3, rng - 0.5);
    const px = -dy, py = dx;
    const post = (D, k) => {
      const wx = Math.round(tx - dx * D + px * k), wy = Math.round(ty - dy * D + py * k);
      if (Path.passable(wx, wy, mem[0].owner) && !Bld.at(wx, wy)) return { x: wx, y: wy };
      return MapGen.findNear(wx, wy, 3, (x, y) => Path.passable(x, y, mem[0].owner) && !Bld.at(x, y));
    };
    const place = (units, D) => {
      // same dense pairing as formation moves: two of a kind to a tile
      const order = units.slice().sort((a2, b2) => a2.kind < b2.kind ? -1 : a2.kind > b2.kind ? 1 : 0);
      let slot = 0;
      for (let i = 0; i < order.length; i++) {
        const k = (slot % 2 ? 1 : -1) * Math.ceil(slot / 2); slot++;
        const p = post(D, k);
        const pair = order[i + 1] && order[i + 1].kind === order[i].kind ? [order[i], order[i + 1]] : [order[i]];
        for (const o of pair) {
          o.strat = 'siege'; o.defend = false; o.assault = false;
          o.tUnit = 0; o.tBld = 0; o.tBridge = null;
          if (p) {
            o.siegePost = { x: p.x, y: p.y };
            o.task = { type: 'move', x: p.x, y: p.y, guard: true };
            this.setPath(o, p.x, p.y);
          }
        }
        if (pair.length === 2) i++;
      }
    };
    for (const o of artillery) {
      o.strat = 'siege'; o.siegePost = null; o.defend = false; o.assault = false; o.tUnit = 0;
      this.orderAttackBuilding(o, b);
    }
    place(line, Math.max(1.8, standoff - 1.6));
    place(support, Math.max(2.4, standoff - 0.6));
    return true;
  },

  orderAttackBuilding(u, b) {
    // the player's first strike at the rival ends the calm truce (calm-peace)
    if (u.owner === 'P' && b.owner === 'A') G.breakPeace();
    u.task = { type: 'attackBld' };
    u.tBld = b.id; u.tUnit = 0;
    u.anchor = { x: b.x + 0.5, y: b.y + 0.5 };   // the siege line is home now
    this.setPath(u, b.x, b.y);
  },
  // send a unit to hack down a bridge (own or enemy — demolishing your own is a
  // valid defensive move); Combat's tBridge branch does the pathing + damage
  orderAttackBridge(u, br) {
    if (u.owner === 'P' && br.owner === 'A') G.breakPeace();
    u.task = { type: 'attack' }; u.tBridge = { x: br.x, y: br.y }; u.tUnit = 0; u.tBld = 0;
    const s = Combat.tileAdjOpen(br.x, br.y, u.owner); if (s) this.setPath(u, s.x, s.y);
  },

  /* ---- troop transports: board, sail, land ---- */
  cargoCap(tr) { return CFG.UNITS[tr.kind].cap || 0; },
  // soldiers already aboard plus those marching to the pier
  cargoClaimed(tr) {
    let n = (tr.cargo || []).length;
    for (const o of S.units) if (o.task && o.task.type === 'board' && o.task.id === tr.id) n++;
    return n;
  },
  orderBoard(u, tr) {
    if (!this.isTransport(tr) || tr.owner !== u.owner) return false;
    if (this.cargoClaimed(tr) >= this.cargoCap(tr)) return false;
    const spot = MapGen.findNear(tr.x | 0, tr.y | 0, 2, (x, y) => Path.passable(x, y, u.owner));
    if (!spot) return false;   // the hull is out at sea — bring it to shore first
    u.task = { type: 'board', id: tr.id };
    u.tUnit = 0; u.tBld = 0;
    this.setPath(u, spot.x, spot.y);
    return true;
  },
  /* ---- THE RALLY IS AN ORDER IN WAITING (tests/rally.mjs) ----
     Operator, build 158: "when you're building a unit, and you click
     something for Move / Set Rally point, the unit should automatically start
     doing something if they can at the point… If the tower is full, the
     archer just stands at the base… Villagers and soldiers can keep stacking
     as long as it's available… If the item gets full, don't move the rally
     point". `b.rally` is {x, y} and, when it was set ON something, `bid` (a
     building) or `uid` (an own transport). rallyPlan is the ONE answer to
     "what would a fresh unit do there" — the tap's preview and the release
     both ask it, so the toast can never promise what the unit will not do.
     It returns null for a plain walk, else {act, label, room, run}: `room`
     says whether a place is free now (a tower bow, a station hand, an
     untaken edge of the resource, a seat in the hull), `run` gives the order
     and answers whether it took. No room, or a refused order, and the unit
     STANDS BY the target (rallyStand); the rally itself never moves. */
  rallyTarget(rally) {
    if (!rally) return null;
    if (rally.uid) {
      const t = S.units.find(o => o.id === rally.uid);
      return t && t.hp > 0 ? { unit: t } : null;
    }
    if (rally.bid) {
      const b = Bld.get(rally.bid);
      return b && b.hp > 0 ? { bld: b } : null;
    }
    return null;
  },
  // the middle of whatever the rally names, in tiles (the flag and the ring)
  rallyPoint(rally) {
    const t = this.rallyTarget(rally);
    if (t && t.unit) return { x: t.unit.x, y: t.unit.y };
    if (t && t.bld) return { x: Bld.cx(t.bld), y: Bld.cy(t.bld) };
    return { x: rally.x + 0.5, y: rally.y + 0.5 };
  },
  // a resource tile has room while one of its working edges is untaken
  gatherRoom(u, tx, ty, reach) {
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = tx + ox, y = ty + oy;
      if (!Path.passable(x, y, u.owner) || Bld.at(x, y)) continue;
      if (reach && !reach[MapGen.idx(x, y)]) continue;
      if (!S.units.some(o => o !== u && o.task && o.task.type === 'gather' &&
          o.task.x === tx && o.task.y === ty && o.task.sx === x && o.task.sy === y)) return true;
    }
    return false;
  },
  rallyPlan(u, rally) {
    if (!rally || !u) return null;
    const own = u.owner, vill = this.isVillager(u), naval = this.isNaval(u);
    const fighter = this.isMilitary(u) && !naval;
    const t = this.rallyTarget(rally);
    if (t && t.unit) {
      const tr = t.unit;
      if (!this.isTransport(tr) || tr.owner !== own || naval) return null;
      return { act: 'board', label: 'board the ' + CFG.UNITS[tr.kind].name,
        room: this.cargoClaimed(tr) < this.cargoCap(tr), run: () => this.orderBoard(u, tr) };
    }
    if (t && t.bld) {
      const b = t.bld, d = Bld.def(b.key), name = d.name;
      if (b.owner === own) {
        if (window.Lookout && Lookout.isPost(b, own) && Lookout.canMan(u))
          return { act: 'man', label: 'climb the ' + name, room: Lookout.room(b, u) > 0, run: () => Lookout.order(u, b) };
        if (!vill) return null;
        if (b.construction > 0 || b.upgrading > 0 || b.hp < b.maxhp) {
          const fix = !(b.construction > 0) && !(b.upgrading > 0);
          return { act: fix ? 'repair' : 'build', label: (fix ? 'repair the ' : 'build the ') + name,
            room: true, run: () => this.assignBuild(u, b) };
        }
        if (d.needsWorker)
          return { act: 'work', label: 'work the ' + name, room: Bld.workersAssigned(b) < Bld.maxWorkers(b),
            run: () => {
              if (this.isLevied(u)) return false;
              u.task = { type: 'work', id: b.id }; u.tUnit = 0; u.tBld = 0;
              return this.setPath(u, b.x, b.y);
            } };
        return null;
      }
      if (fighter && Bld.foeBld(b, own) && Combat.hostileToBld(b, u))
        return { act: 'attack', label: 'attack the ' + name, room: true,
          run: () => { u.defend = false; u.assault = true; this.orderAttackBuilding(u, b); return true; } };
      return null;
    }
    const x = rally.x, y = rally.y;
    if (!MapGen.onBoard(x, y)) return null;
    const i = MapGen.idx(x, y), ter = S.map.terrain[i];
    if (vill) {
      const lesson = own === 'P' && window.Scenarios && Scenarios.mayGather;   // a lesson's own ground: a rally there stands by it
      /* THE GOOD, NOT THE ONE TREE (tests/stranded.mjs): a rally on the middle of a
         wood, on a tree with every side taken, or on one felled since (`rally.ter`,
         the good it was set on), sends the hand to the nearest of that good beside
         it with a side free and a road to it. The rally itself never moves. */
      const live = CFG.GATHER[ter] && S.map.resAmount[i] > 0;
      const good = live ? ter : CFG.DEPLETED[rally.ter] === ter && !Bld.at(x, y) ? rally.ter : null;
      if (good != null && !(lesson && !Scenarios.mayGather(x, y))) {
        const k = this.gatherNear(u, x, y, good);
        if (k || live) {
          const reach = k ? null : this.walkReach(u);
          const shut = !k && !!reach && ![-2, -1, 0, 1, 2].some(dy => [-2, -1, 0, 1, 2].some(dx => MapGen.onBoard(x + dx, y + dy) &&
            S.map.terrain[MapGen.idx(x + dx, y + dy)] === good && !!this.gatherEdge(u, x + dx, y + dy, reach)));
          return { act: 'gather', label: 'gather ' + CFG.GATHER[good].res, room: !!k, shut, run: () => !!k && this.assignGather(u, k.x, k.y) };
        }
      }
      if (Bld.seamAt(x, y) && !Bld.at(x, y))
        return { act: 'mine', label: 'claim the gold seam', room: Bld.canClaimSeam(own, x, y).ok, run: () => this.assignMine(u, x, y) };
      if (MapGen.shoal(x, y) && S.map.resAmount[i] > 0 && !(lesson && Scenarios.fishWhy && Scenarios.fishWhy()))
        return { act: 'fish', label: 'fish from the shore', room: true, run: () => this.assignShoreFish(u, x, y) };
      return null;
    }
    if (u.kind === 'fishboat' && this.fishableTile(x, y))
      return { act: 'fish', label: 'fish here', room: true, run: () => this.assignFish(u, x, y) };
    return null;
  },
  // the order itself, from Bld.releaseTrained: do the job if there is room,
  // else stand by it. Returns what the unit was set to ('walk' for standing by)
  rallyTo(u, rally) {
    const p = this.rallyPlan(u, rally);
    if (p && p.room && p.run()) return p.act;
    this.rallyStand(u, rally);
    return 'walk';
  },
  // stand BY the target: a tower's door, open ground beside a building or a
  // hull's mooring, or the rallied tile (its edge, when the tile itself is
  // solid — a full wood or rock has no ground on it to stand on)
  rallyStand(u, rally) {
    const t = this.rallyTarget(rally);
    if (this.isNaval(u)) {
      const p = t && t.unit ? { x: t.unit.x | 0, y: t.unit.y | 0 } : { x: rally.x, y: rally.y };
      return this.moveTo(u, p.x, p.y);
    }
    const open = (x, y) => MapGen.onBoard(x, y) && Path.passable(x, y, u.owner) && !Bld.at(x, y);
    let spot = null;
    if (t && t.bld && window.Lookout && Lookout.isPost(t.bld)) spot = Lookout.door(t.bld, u);
    if (!spot && t && t.bld) {
      const b = t.bld, n = Bld.size(b);
      let bd = Infinity;
      for (let yy = b.y - 1; yy <= b.y + n; yy++) for (let xx = b.x - 1; xx <= b.x + n; xx++) {
        if (Bld.covers(b, xx, yy) || !open(xx, yy)) continue;
        const d = Math.hypot(xx + 0.5 - u.x, yy + 0.5 - u.y);
        if (d < bd) { bd = d; spot = { x: xx, y: yy }; }
      }
    }
    if (!spot) {
      const c = t && t.unit ? { x: t.unit.x | 0, y: t.unit.y | 0 } : t && t.bld ? { x: t.bld.x, y: t.bld.y } : { x: rally.x, y: rally.y };
      spot = open(c.x, c.y) ? c : (MapGen.findNear(c.x, c.y, 3, open) || c);
    }
    return this.moveTo(u, spot.x, spot.y);
  },
  // sail to the water beside the marked shore tile, then put everyone ashore
  orderUnload(u, tx, ty) {
    u.task = { type: 'unload', x: tx, y: ty };
    u.tUnit = 0; u.tBld = 0;
    this.setPath(u, tx, ty);   // water-domain path ends at the closest water tile
  },
  // an open LAND tile orthogonally beside a water tile — i.e. the hull is beached
  // against the shore there. null if this water tile isn't touching walkable land.
  _shoreBeside(wx, wy, owner) {
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const lx = wx + ox, ly = wy + oy;
      if (MapGen.inB(lx, ly) && Path.passable(lx, ly, owner) && !Bld.at(lx, ly)) return { x: lx, y: ly };
    }
    return null;
  },
  disembark(u) {
    const cargo = u.cargo || [];
    if (!cargo.length) { u.task = null; return; }
    const hx = u.x | 0, hy = u.y | 0;
    const tries = (u.task && u.task.unloadTries) || 0;
    // TROOPS ONLY LAND WHEN THE HULL TOUCHES SHORE. If we're still out in the
    // water, nose up to the nearest water tile that abuts open land and try again
    // — no more dropping soldiers several tiles out on the surf.
    if (!this._shoreBeside(hx, hy, u.owner)) {
      const dock = MapGen.findNear(hx, hy, 24, (x, y) =>
        S.map.terrain[MapGen.idx(x, y)] === T.WATER && !Bld.at(x, y) && this._shoreBeside(x, y, u.owner));
      if (tries < 10 && dock && !(dock.x === hx && dock.y === hy) && this.setPath(u, dock.x, dock.y)) {
        u.task = { type: 'unload', x: dock.x, y: dock.y, unloadTries: tries + 1 };
        return;   // sail up against the coast, then land
      }
      u.task = null;
      if (u.owner === 'P') G.log('No shore to land on — sail the transport up against the coast', true, undefined, true);
      else if (u.owner === 'R') this.sailOff(u);   // the raid is off — never park a full longboat forever
      /* a RIVAL hull that cannot find the hostile beach brings its people
         HOME instead of anchoring forever with a hold full of soldiers —
         the stranded-hold leak: the troops were out of S.units, still eating
         food, and nothing ever retried a loaded hull. One homing attempt
         (its own fresh unloadTries budget); a hull that cannot even reach
         its own coast waits idle and the next launch re-dispatches it. */
      else if (u.owner === 'A' && !u.homed) {
        const tc = Bld.tcOf('A');
        const home = tc && MapGen.findNear(tc.x, tc.y, 24, (x, y) =>
          S.map.terrain[MapGen.idx(x, y)] === T.WATER && !Bld.at(x, y) && this._shoreBeside(x, y, u.owner));
        if (home && this.setPath(u, home.x, home.y)) {
          u.homed = 1;                          // one homing voyage per stranding
          u.task = { type: 'unload', x: home.x, y: home.y };
        }
      }
      return;
    }
    u.homed = 0;                                // the hull found A shore — the stranding is over
    // beached — put each soldier on its own open shore tile right beside the hull
    // (used-set = no stacking; radius 2 keeps them at the waterline, never far out)
    const used = new Set();
    let landed = 0;
    const place = () => {
      const spot = MapGen.findNear(hx, hy, 2,
        (x, y) => !used.has(x + ',' + y) && Path.passable(x, y, u.owner) && !Bld.at(x, y));
      if (!spot) return false;
      used.add(spot.x + ',' + spot.y);
      const c = cargo.pop();
      c.x = spot.x + 0.5; c.y = spot.y + 0.5;
      c.anchor = { x: c.x, y: c.y };
      c.path = null; c.pathI = 0; c.tUnit = 0; c.tBld = 0; c.cd = 0;
      // a rival landing party resumes its assault the instant it hits the beach (its
      // raidObj was stashed at embarkation) — otherwise it stands idle on the shore
      c.task = (c.owner === 'A' && c.raidObj) ? { type: 'raid' } : null;
      S.units.push(c);
      landed++;
      return true;
    };
    while (cargo.length && place()) { /* land them at the waterline */ }
    // this stretch of beach filled up — coast along to the next landing for the rest
    if (cargo.length) {
      const next = MapGen.findNear(hx, hy, 14, (x, y) =>
        S.map.terrain[MapGen.idx(x, y)] === T.WATER && !Bld.at(x, y) &&
        !(x === hx && y === hy) && this._shoreBeside(x, y, u.owner));
      if (tries < 10 && next && this.setPath(u, next.x, next.y)) {
        u.task = { type: 'unload', x: next.x, y: next.y, unloadTries: tries + 1 };
        if (u.owner === 'P' && landed) G.log(`${landed} ashore — coasting along to land the rest`);
        return;
      }
    }
    u.task = null;
    if (u.owner === 'P' && landed) G.log(`${landed} put ashore`);
    else if (u.owner === 'P' && cargo.length) G.log('No open shore beside the hull — sail closer to land', true, undefined, true);
    // an emptied raider / rival hull has done its job — beach and abandon it
    if ((u.owner === 'R' || u.owner === 'A') && !cargo.length && S.units.includes(u)) S.units.splice(S.units.indexOf(u), 1);
    // a barbarian hull that STILL holds warriors it couldn't land gives up the
    // raid entirely — it must never idle at the coast with a band stuck aboard
    else if (u.owner === 'R' && cargo.length) this.sailOff(u);
  },

  // a barbarian longboat that can't put its warriors ashore abandons the raid:
  // it stands out for the map rim and vanishes there, warriors and all — the
  // same "melt into the wilds" every stranded land raider gets. If not even
  // open water leads off the board, it slips away on the spot; the one thing
  // it never does is float at the coast forever with a full hold.
  sailOff(u) {
    const W = CFG.W, H = CFG.H;
    for (const c of [{ x: u.x | 0, y: 1 }, { x: u.x | 0, y: H - 2 }, { x: 1, y: u.y | 0 }, { x: W - 2, y: u.y | 0 }]) {
      this.setPath(u, c.x, c.y);
      const end = u.path && u.path.length ? u.path[u.path.length - 1] : null;
      if (end && (end.x <= 1 || end.y <= 1 || end.x >= W - 2 || end.y >= H - 2)) {
        u.task = { type: 'sailoff' };
        return;
      }
    }
    if (S.units.includes(u)) S.units.splice(S.units.indexOf(u), 1);
  },

  // advance along path; returns true when path finished
  followPath(u, dt) {
    if (!u.path || u.pathI >= u.path.length) return true;
    const wp = u.path[u.pathI];
    // the ground can change under a walking unit — a sapper digs a moat straight
    // across its route. A precomputed path isn't re-planned, so without this a
    // unit strides onto open water. If the next step is no longer passable (and
    // isn't a bridged crossing, which Path.passable allows), drop the stale path
    // so the unit re-plans from where it stands instead of walking on the water.
    // Pass the unit's DOMAIN so a boat's water waypoints aren't read as blocked.
    if (!Path.passable(wp.x, wp.y, u.owner, this.domain(u))) {
      /* …AND HE FINDS ANOTHER WAY (tests/stranded.mjs). Every job reads "path done"
         as arrived, so a man whose road was cut — a house raised across it, a stand
         grown back — stopped where he was with his order forgotten. One on an errand
         takes a new road to the same place; a fighter chasing a mark re-plans for
         himself, under Combat's own budget. */
      const end = u.path[u.path.length - 1];
      u.path = null; u.pathI = 0;
      return !(u.task && !u.tUnit && !u.tBld && !u.tBridge && this.setPath(u, end.x, end.y));
    }
    const tx = wp.x + 0.5, ty = wp.y + 0.5;
    const dx = tx - u.x, dy = ty - u.y;
    const d = Math.hypot(dx, dy);
    // a raised mound is passable but slow going — crossing one (or stepping onto
    // it) drags every land unit to a quarter speed, friend and foe alike
    let sp = u.speed;
    // a card's riders wheeling round the hall go at a gallop (the walk's own
    // `gallop`: Deck.fanWheel, js/deckfx-army.js) — the task's, so it ends with it
    if (u.task && u.task.gallop) sp *= u.task.gallop;
    if (this.domain(u) !== 'water') {
      const here = S.map.terrain[MapGen.idx(u.x | 0, u.y | 0)];
      const next = S.map.terrain[MapGen.idx(wp.x, wp.y)];
      if (here === T.MOUND || next === T.MOUND) sp *= (CFG.TERRAFORM.moundCross || 0.25);
      // …and a WORN PATH is quicker going for the town that wore it: a
      // player's villager on trodden earth or bare path walks CFG.WEAR.speed
      // as fast (the operator's ruling — the road is worth walking). The
      // player's alone, for wearPrefer's reason: the rival's roads exist only
      // where the player looked, so they are a picture, never a road
      // …and a BUILT ROAD is quicker for every land unit of the player's (js/roads.js)
      else if (window.Roads && Roads.on() && u.owner === 'P' && Roads.at(u.x | 0, u.y | 0)) sp *= CFG.ROADS.speed;
      else if (G._wearRoads && u.owner === 'P' && this.isVillager(u) && G.wearLevel(u.x | 0, u.y | 0) >= CFG.WEAR.fastLv) sp *= CFG.WEAR.speed;
      /* …and A SLOPE is slow going up and a little careful coming down (js/tiers.js, build 267 — operator:
         "speed adjusted for climbing and descending"): on a slope's tile, by the way he walks against its
         way up. A read of the map alone (Tiers.rampUp), for every owner and every walker */
      if (S.map.tiered && typeof Tiers !== 'undefined' && Tiers.rampUp && typeof TIER !== 'undefined') {
        const ud = Tiers.rampUp(u.x | 0, u.y | 0);
        if (ud && d > 0) {
          const dot = ((ud === 4 ? 1 : ud === 3 ? -1 : 0) * dx + (ud === 2 ? 1 : ud === 1 ? -1 : 0) * dy) / d;
          if (dot > 0.3) sp *= TIER.UPHILL; else if (dot < -0.3) sp *= TIER.DOWNHILL;
        }
      }
    }
    const step = sp * dt;
    if (d <= step) {
      u.x = tx; u.y = ty; u.pathI++;
      return u.pathI >= u.path.length;
    }
    u.x += dx / d * step; u.y += dy / d * step;
    return false;
  },

  moving(u) { return u.path && u.pathI < u.path.length; },

  update(dt) {
    this._frame = (this._frame || 0) + 1;          // frame stamp — Combat.repathOk's budget resets on it
    this.reindex();                                // the id index for this frame's lookups (get)
    this.herdClock = (this.herdClock || 0) + dt;   // the shared slow beat every herd breathes to
    for (let i = S.units.length - 1; i >= 0; i--) {
      const u = S.units[i];
      u.animT += dt;
      if (u.cd > 0) u.cd -= dt;
      if (u.burnT) {
        u.burnT = Math.max(0, u.burnT - dt);   // dragonfire clings
        u.path = null;                         // the doomed don't march — they fall where the fire found them
        continue;
      }
      if (u.dieT != null && u.dieT > 0) {      // the plague's slow fall — keel over, then gone
        u.dieT -= dt; u.path = null;
        if (u.dieT <= 0) {
          for (const o of S.units) if (o.tUnit === u.id) { o.tUnit = 0; this.resolveAfterFight(o); }
          if (UI.sel && UI.sel.type === 'unit' && UI.sel.id === u.id) UI.deselect();
          S.units.splice(i, 1);
        }
        continue;
      }
      /* THE TOWER LOOKOUT (js/lookout.js): a bow on a tower's stairs or its
         platform is pinned there — nothing below may walk it about */
      if ((u.perch || u.climb) && window.Lookout) { Lookout.tick(u, dt); continue; }
      // THE SWALLOWED SUN: an unwarned tribe stands and stares (G.eclipseAwe)
      if (G.eclipseAwe(u)) continue;

      /* GROUND-TRUTH RESCUE: the world reshapes under standing feet — a logged
         stump regrows to forest, a sapper's channel floods to a moat — and a
         land unit left ON a tile that now blocks it is wedged for good: it can
         neither strike (its prey sits a hair past reach) nor path away
         (Path.find can never get CLOSER than where it already stands, so it
         re-plans to nowhere every half-second, forever). A real day-22 game
         had a rival defender rooted in regrown trees beside the villager it
         was hunting. Slide it to the nearest open tile — orders intact — and
         let it re-plan from honest ground. */
      // (asks Path.passable outright, so it catches a BUILDING raised over a
      // unit's head exactly as it catches regrown forest — same wedge, same
      // cure; an own gate reads as open to its owner and needs no rescue)
      if (!this.isNaval(u)) {
        // WORN PATHS: a work trip stamps each tile it steps onto (G.noteWear).
        // The last tile rides a WeakMap, never the unit — nothing in a save.
        const wp = this._wearPos || (this._wearPos = new WeakMap());
        const wi = (u.y | 0) * CFG.W + (u.x | 0), was = wp.get(u);
        if (was !== wi) {
          if (was != null && u.path) G.noteWear(u, u.x | 0, u.y | 0);
          wp.set(u, wi);
        }
        if (!Path.passable(u.x | 0, u.y | 0, u.owner)) {
          const spot = MapGen.findNear(u.x | 0, u.y | 0, 3, (x, y) => Path.passable(x, y, u.owner) && !Bld.blockAt(x, y));
          if (spot) {
            u.x = spot.x + 0.5; u.y = spot.y + 0.5; u.path = null; u.pathI = 0;
            // a march in progress re-plans from the new footing (a nulled path
            // reads as "arrived" to the move task, which would eat the order)
            if (u.task && u.task.type === 'move' && u.task.x != null) this.setPath(u, u.task.x, u.task.y);
          }
        }
      } else if (S.map.bridge && S.map.bridge[(u.y | 0) * CFG.W + (u.x | 0)] && !Path.passable(u.x | 0, u.y | 0, u.owner, 'water')) {
        // …and a HULL a low bridge was laid over (a level-1 span has no
        // clearance, tests/bridges.mjs) puts out to the nearest open water
        const spot = MapGen.findNear(u.x | 0, u.y | 0, 3, (x, y) => Path.passable(x, y, u.owner, 'water'));
        if (spot) { u.x = spot.x + 0.5; u.y = spot.y + 0.5; u.path = null; u.pathI = 0; }
      }

      // a siege tower parked against an enemy wall ferries one nearby soldier
      // per second up, over, and down the far side
      if (u.kind === 'siegetower' && !this.moving(u)) {
        u.ladderT = (u.ladderT || 0) - dt;
        if (u.ladderT <= 0) {
          u.ladderT = 1;
          const ux = u.x | 0, uy = u.y | 0;
          for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const wb = Bld.at(ux + ox, uy + oy);
            if (!wb || (wb.key !== 'wall' && wb.key !== 'gate') || wb.owner === u.owner) continue;
            const fx = ux + ox * 2, fy = uy + oy * 2;
            if (!Path.passable(fx, fy, u.owner) || Bld.at(fx, fy)) continue;
            const s = S.units.find(o => o.owner === u.owner && this.isMilitary(o) &&
              !this.isNaval(o) && !this.isSiege(o) && !o.tUnit &&
              Math.hypot(o.x - u.x, o.y - u.y) <= 1.7);
            if (!s) break;
            s.x = fx + 0.5; s.y = fy + 0.5;
            s.path = null; s.pathI = 0; s.task = null;
            s.anchor = { x: s.x, y: s.y };   // the far side is home now — no leash pullback
            if (this.seenWork(u)) R.float(u.x, u.y - 0.8, '⬆ over the top!', '#f0d27a');   // fog-honest (Combat.seenHit)
            break;
          }
        }
      }

      // combat engagement (chasing/attacking) is driven by combat.js
      if (u.tUnit || u.tBld) continue;

      if (this.isWild(u)) {
        this.wildIdle(u, dt); continue;
      }

      // the rival's townsfolk drift between the huts when idle — a village
      // that looks lived-in, and something for raiders to menace
      if (u.owner === 'A' && this.isVillager(u) && !u.task) {
        if (this.moving(u)) { this.followPath(u, dt); continue; }
        const tc = Bld.tcOf('A');
        // THREAT REACTION: a soldier close by sends the villager scurrying home
        // instead of wandering into it — the town pulls back from a raided flank
        // and drifts out again once it's safe (throttled scan, cheap).
        u.fleeT = (u.fleeT || 0) - dt;
        if (u.fleeT <= 0) {
          u.fleeT = 0.4;
          const foe = Combat.nearestUnit(u.x, u.y, 5,
            // the truce gate its own sibling already carries (AI.workTheLand's
            // gather-flee, ai.js): without it a player soldier merely riding
            // past at peace sent the rival's townsfolk scurrying for the hall,
            // which is the militia leak wearing working clothes
            o => (o.owner === 'P' && this.isMilitary(o) && Combat.hostile('A', 'P')) ||
                 (o.owner === 'R' && !this.isTransport(o)));
          if (foe) {
            // behind the nearest soldier first, the hall only when nobody is
            // under arms (fleeSpot) — the same cover rule the flee branch uses
            const spot = this.fleeSpot(u, foe.x, foe.y);
            if (spot && Math.hypot(u.x - spot.x, u.y - spot.y) > 2.5) {
              if (Path.passable(spot.x, spot.y, 'A')) this.setPath(u, spot.x, spot.y);
              u.wanderT = 2 + Math.random() * 2;
              continue;
            }
          }
        }
        u.wanderT -= dt;
        if (u.wanderT <= 0) {
          u.wanderT = 3 + Math.random() * 5;
          if (tc) {
            const tx = tc.x + ((Math.random() * 9) | 0) - 4, ty = tc.y + ((Math.random() * 9) | 0) - 4;
            if (Path.passable(tx, ty, 'A')) this.setPath(u, tx, ty);
          }
        }
        continue;
      }

      // barbarian transports run their landing orders like any other unit;
      // every other barbarian is driven by raiderSeek. Any march it ordered
      // (closing on a target, or trudging off the map when the looting's
      // done) is advanced here — raiders skip normal task processing.
      if ((this.isRaider(u) && !this.isTransport(u) && !(u.task && u.task.type === 'flee')) ||
          (u.owner === 'A' && u.task && u.task.type === 'raid')) {
        Combat.raiderSeek(u);
        if (S.units[i] === u && !u.tUnit && !u.tBld) {
          if (this.moving(u)) { u.stallT = 0; this.followPath(u, dt); }
          // …but a CAMP TENDER standing at its own fire is not stranded — it is
          // doing its job (tests/raider-camps.mjs). Melting those away would
          // empty every camp on the map within a minute of the game starting.
          else if (u.owner === 'R' && !u.campId && (u.stallT = (u.stallT || 0) + dt) > 8) {
            // BACKSTOP: no prey, no path, going nowhere for 8 straight seconds —
            // whatever wedged this raider (marooned on water, a pocket with no
            // exit, a state the seek logic never anticipated), it does not get
            // to stand around glitching forever. The band melts into the wilds.
            S.units.splice(i, 1);
          }
        }
        continue;
      }

      const t = u.task;
      if (!t) continue;
      if (t.type === 'move') {
        if (this.followPath(u, dt)) {
          u.task = null; u.anchor = { x: u.x, y: u.y };
          if (t.guard) u.guardPost = null;   // back at the post — forget it (a fresh fight stamps a new one)
          // a ghost the player walked somewhere keeps THAT ground now (its post,
          // js/deckfx-army.js hostSense) — a walk home is the post already
          if (u.spectral && u.den && !t.home && !t.guard) u.den = { x: u.x | 0, y: u.y | 0 };
        }
      } else if (t.type === 'muster') {
        /* A CARD'S MUSTER (js/deckfx.js Deck.summon): a unit a card brings out
           of the Town Center stands in its own light for a beat — the flash is
           staggered, one after another — and then takes the formation slot it
           was dealt. Sim time, in the unit's task, so a save mid-beat marches
           on after the load. */
        if ((t.wait -= dt) <= 0) {
          // a unit that LANDED on its own slot of the fan (Deck.summonFan,
          // js/deckfx-army.js) holds there for the beat and is then simply
          // free, where it formed — never marched to a heap
          if (t.stay) { u.task = null; u.anchor = { x: u.x, y: u.y }; }
          // …or WHEELS round the hall at a gallop on the ring it was dealt
          // (`via`, tile waypoints) and pulls up on its own place again
          else if (t.via && t.via.length) { u.task = { type: 'move', x: t.x, y: t.y, gallop: t.gallop }; u.path = t.via; u.pathI = 0; }
          else {
            this.moveTo(u, t.x, t.y);
            // a war-wolf's march to its place is the PACK's own walk, not an
            // order: a foe near the hall breaks it off (js/deckfx-army.js packSense)
            if (u.warWolf && u.task && u.task.type === 'move') u.task.home = true;
          }
        }
      } else if (t.type === 'banish') {
        /* BANISHED (tests/banish.mjs): they down tools and walk off the map for
           good. The pop cap is the only thing this gives back — nothing is
           refunded — so it is the villager's answer to Scuttle: a way to make
           room for soldiers late on when the fields no longer need the hands.
           They leave under their own feet, so the walk is real: a barbarian
           can still cut them down on the road, and a banishment can be called
           off by giving them any other order before they reach the edge. */
        // (the roster is walked BACKWARDS, so despawning from inside it is safe)
        if (this.followPath(u, dt) || !this.moving(u)) {
          if (this.atMapEdge(u)) { this.leaveTheMap(u); continue; }
          // the road ended short (the way out was blocked, or the ground
          // reshaped under them) — pick a fresh way off the board
          if (!this.sendToEdge(u)) { this.leaveTheMap(u); continue; }
        }
      } else if (t.type === 'flee') {
        if (this.followPath(u, dt)) u.task = null;
      } else if (t.type === 'gather') {
        // walk to the open tile beside the resource, then harvest it from there
        const sx = t.sx == null ? t.x : t.sx, sy = t.sy == null ? t.y : t.sy;
        if ((u.x | 0) !== sx || (u.y | 0) !== sy) {
          if (this.followPath(u, dt) && !((u.x | 0) === sx && (u.y | 0) === sy)) {
            // path ended but not beside the tile (shut off since) — the next one, or say so
            if (!this.gatherAgain(u, t)) this.noWay(u, t.res);
          }
        } else {
          u.path = null;
          // ease right up to the resource edge so the villager touches what it
          // harvests, instead of resting at the middle of the adjacent tile
          if (t.stx != null) {
            const dx = t.stx - u.x, dy = t.sty - u.y, dd = Math.hypot(dx, dy), step = u.speed * dt;
            if (dd > step) { u.x += dx / dd * step; u.y += dy / dd * step; }
            else { u.x = t.stx; u.y = t.sty; }
          }
          const idx = MapGen.idx(t.x, t.y);
          const terr = S.map.terrain[idx];
          const g = CFG.GATHER[terr];
          if (!g) {   // already felled/cleared by someone: a hand just arrived takes the next one
            if (t.on || u.owner !== 'P' || !this.gatherAgain(u, t)) u.task = null;
            continue;
          }
          t.on = 1;
          /* THE HARVEST GOES TO ITS OWN TRIBE'S STORES (tests/worked-ground.mjs).
             This used to credit S.res flat — the PLAYER's stockpile — because
             only the player ever hand-gathered. The rival works the land by
             hand now (AI.workTheLand), and it has to: worked-out ground is the
             only ground a station may stand on, so a chief that never fells a
             tree could never raise a lumber camp. */
          const store = u.owner === 'P' ? S.res : (S.ai && S.ai.res);
          if (!store) { u.task = null; continue; }
          const before = store[g.res];
          const take = Math.min(S.map.resAmount[idx], g.rate * dt * this.gatherMode(u) *
            (window.Cards ? Cards.gatherMult(u.owner, g.res) : 1));   // ORIGIN CARDS pace
          // the tile gives `take`; a running card makes the load richer, never the
          // tile emptier (gatherYield) — and only the work itself is scored
          store[g.res] += take * this.gatherYield(u.owner, u);
          if (u.owner === 'P' && S.stats) S.stats.gathered += take;
          // a villager's OWN hand at work — the deeds' gathering allowance
          // (Deck.deeds), at the BASE take: no card buys a card, and a running
          // card's richer load is credited apart from the take (gatherYield),
          // so a Harvest Festival makes the larder fuller, never the deeds longer
          if (u.owner === 'P' && S.stats) S.stats.handGathered = (S.stats.handGathered || 0) + take;
          // THE PROLOGUE's Elder notices the first berries and the first log (js/prologue.js)
          if (u.owner === 'P' && S.scenario && window.Prologue && Prologue.onGather) Prologue.onGather(u, g.res, take, t.x, t.y);
          S.map.resAmount[idx] -= take;
          /* A DEPOSIT SHOWS THE WORK. Stone cracks open in thirds as it is
             mined (R.oreWear), so the tile has to be repainted when it
             crosses a third — not only when it is finally spent, which is
             the one repaint the exhaustion branch below already does. The
             stage is compared before and after the bite, so this costs a
             repaint twice in the life of a tile and nothing the rest of the
             time. */
          if (S.map.resMax && S.map.resMax[idx] > 0) {
            const stg = v => Math.min(2, Math.floor((1 - v / S.map.resMax[idx]) * 3));
            if (S.map.resAmount[idx] > 0 && stg(S.map.resAmount[idx] + take) !== stg(S.map.resAmount[idx]))
              R.updateTile(t.x, t.y);
          }
          // an occasional glance-tick, throttled per worker (R.workFloat)
          if ((before | 0) !== (store[g.res] | 0)) this.workFloat(u, '+' + g.res);
          if (S.map.resAmount[idx] <= 0.001) {
            // tile exhausted — it turns to stumps/pebbles/spent soil, which is
            // now PASSABLE (felling the wood opens a new route through it) and,
            // from here on, the ONE kind of ground that station belongs on
            S.map.resAmount[idx] = 0;
            // THE STAND COMES DOWN (tests/tree-fall.mjs). Before the flip —
            // the fall is cut from the tile's own forest art, and a moment
            // later there is no forest there to cut. It goes over away from
            // the hand that felled it.
            if (terr === T.FOREST && window.R && R.startTreeFall) R.startTreeFall(t.x, t.y, u.x, u.y);
            S.map.terrain[idx] = typeof Tiers !== 'undefined' && Tiers.spent ? Tiers.spent(idx, CFG.DEPLETED[terr]) : CFG.DEPLETED[terr];
            // THE GROUND REMEMBERS WHOSE HANDS MADE IT (tests/worked-ground.mjs):
            // spent ground carries its maker's mark, and the rival AI may only
            // raise stations on ground its own tribe worked out (AI.groundIsAnothers)
            (S.map.workedBy || (S.map.workedBy = {}))[idx] = u.owner;
            G.scheduleRevert(idx);
            R.updateTile(t.x, t.y);
            if (u.owner === 'P') {
              const what = terr === T.FOREST ? 'The forest here is felled — a lumber camp may stand on it'
                : terr === T.HILLS ? 'The stone here is quarried out — a quarry may stand on it'
                : 'The soil here is spent — a farm may stand on it';
              // the first spent tile of a world is a note on the screen, then one
              // every few game days (UI.idleNote); the chronicle keeps them all
              const said = G.log(`${what} — villager idle`, UI.idleNote ? UI.idleNote() : undefined);
              // …off the open view, the note carries the way to the idle hand (js/feel.js)
              if (said && typeof Feel !== 'undefined' && Feel.goThere && UI.inOpenBand && !UI.inOpenBand(u.x, u.y)) Feel.goThere(said, u.x, u.y);
            }
            u.task = null;
          }
        }
      } else if (t.type === 'terraform') {
        // walk to the open tile beside the target, then work it over a dig time.
        // The sapper is exposed here — it doesn't fight back; guard it.
        const sx = t.sx, sy = t.sy;
        if ((u.x | 0) !== sx || (u.y | 0) !== sy) {
          if (this.followPath(u, dt) && !((u.x | 0) === sx && (u.y | 0) === sy)) this.startNextTerraform(u);   // couldn't reach — on to the next queued tile
        } else {
          u.path = null;
          if (t.stx != null) {
            const dx = t.stx - u.x, dy = t.sty - u.y, dd = Math.hypot(dx, dy), step = u.speed * dt;
            if (dd > step) { u.x += dx / dd * step; u.y += dy / dd * step; } else { u.x = t.stx; u.y = t.sty; }
          }
          const stillValid = t.job === 'dig' ? Terraform.isDiggable(t.x, t.y)
            : t.job === 'clear' ? Terraform.isClearable(t.x, t.y)
            : t.job === 'mound' ? Terraform.isMoundable(t.x, t.y, u.owner)
            : t.job === 'bridgeup' ? !!this._bridgeWorks(u.owner, t.x, t.y)   // the span (and its works) still stand
            : !(Bld.bridgeAt && Bld.bridgeAt(t.x, t.y)) && !!Terraform.bridgeCrossing(t.x, t.y, u.owner);   // not just "still water" — the span must still land on both sides
          if (!stillValid) { this.startNextTerraform(u); continue; }
          /* REINFORCING A SPAN is a BUILD, so it runs on the building clock:
             DAYS, counted down on the bridge itself rather than on this task.
             Two consequences that are the whole point — the work survives the
             sapper being cut down at the waterline, and a second sapper on the
             same works genuinely halves it, exactly as two builders do. */
          if (t.job === 'bridgeup') {
            const br = this._bridgeWorks(u.owner, t.x, t.y);
            // reinforcing a span IS an upgrade — a card's quicker hands speed it too
            br.upgrading -= dt * 1000 / CFG.DAY_MS * this.buildRate(br);
            t.t = Math.max(0, br.upgrading); t.total = br.upTotal || t.total;
            // stone dust — the jitter is drawn whether or not it is seen, so the fog moves no roll
            if (Math.random() < 0.10) { const jx = u.x + (Math.random() - 0.5); if (this.seenWork(u)) R.float(jx, u.y - 0.4, '·', '#adada2'); }
            if (br.upgrading <= 0) { Bld.finishBridgeUpgrade(br); this.startNextTerraform(u); }
            continue;
          }
          // RAISING A SPAN is construction — a structure its tribe owns and
          // reinforces — so a card's quicker hands raise it faster too, as they
          // do its reinforcing; the earthworks (dig, clear, mound) are not
          t.t -= t.job === 'bridge' ? dt * this.buildRate({ owner: u.owner, key: 'bridge' }) : dt;
          // spadefuls of earth (the jitter drawn seen or not: the fog moves no roll)
          if (Math.random() < 0.16) { const jx = u.x + (Math.random() - 0.5); if (this.seenWork(u)) R.float(jx, u.y - 0.4, '·', '#cdbb90'); }
          if (t.t <= 0) {
            let done = false, moat = false, berm = false, cost = false;
            // SERVICE FEES (tests/sapper-fees.mjs): every job bills per tile —
            // dig/bridge/clear/mound, the deeper the tier the dearer. Checked
            // before the work lands, PAID only when it does: a job that fails
            // (a seal-guarded dig, a fallen-through crossing) charges nothing,
            // and a tribe that can't pay skips the tile with a warning.
            const res = u.owner === 'P' ? S.res : S.ai.res;
            const fee = CFG.TERRAFORM[t.job + 'Cost'];
            if (fee && !Bld.canAfford(fee, res)) cost = true;
            else {
              if (t.job === 'dig') { done = Terraform.dig(t.x, t.y); moat = done && S.map.terrain[MapGen.idx(t.x, t.y)] === T.MOAT; }
              else if (t.job === 'clear') { done = Terraform.clear(t.x, t.y); }
              else if (t.job === 'mound') { done = Terraform.mound(t.x, t.y); berm = done && S.map.terrain[MapGen.idx(t.x, t.y)] === T.MOUND; }
              else if (t.job === 'bridge' && Bld.buildBridge) { done = Bld.buildBridge(u.owner, t.x, t.y); }
              if (done && fee) Bld.pay(fee, res);
            }
            if (u.owner === 'P') {
              if (done) G.log(t.job === 'dig' ? (moat ? 'Your sappers open a moat — the channel floods!' : 'Your sappers dig a trench')
                : t.job === 'clear' ? 'Your sappers breach the ground — a path opens'
                : t.job === 'mound' ? (berm ? 'Your sappers raise an earth mound — slow to cross' : 'Your sappers reclaim solid ground from the water')
                : 'Your sappers raise a bridge');
              else if (cost) UI.toast(`The sappers want paying — ${Bld.costStr(fee)} per tile`, true);
              else if (t.job === 'dig') UI.toast('Can’t dig there — it would seal the town in', true);
              else if (t.job === 'bridge') UI.toast('The crossing fell through — can’t bridge there', true);
            }
            this.startNextTerraform(u);   // tile done — walk the line to the next queued job
          }
        }
      } else if (t.type === 'fish') {
        const onTile = (u.x | 0) === t.x && (u.y | 0) === t.y;
        if (!onTile) {
          if (this.followPath(u, dt) && !((u.x | 0) === t.x && (u.y | 0) === t.y)) u.task = null;
        } else {
          /* AT ANCHOR THE OARS ARE SHIPPED (build 207): a boat already on its
             shoal (an origin's boats are set down on theirs, and a boat can
             slide onto the tile mid-step) never asks followPath again, so the
             one-step path stayed in hand, Units.moving answered yes, and it
             was drawn rowing on the spot for as long as it fished. The beach
             fisher below has always let his path go on arrival. */
          if (u.path) { u.path = null; u.pathI = 0; }
          const idx = MapGen.idx(t.x, t.y);
          if (S.map.terrain[idx] !== T.WATER) { u.task = null; continue; }
          // fish feed whichever tribe cast the nets — the rival runs boats too
          const bag = u.owner === 'P' ? S.res : S.ai.res;
          const before = bag.food;
          const take = Math.min(S.map.resAmount[idx], CFG.FISH.rate * dt * this.gatherMode(u) *
            (window.Cards ? Cards.fishMult(u.owner) : 1));   // ORIGIN CARDS: Riverborn nets
          bag.food += take * this.gatherYield(u.owner, u);   // a card's richer catch (yield, not pace)
          if (u.owner === 'P' && S.stats) S.stats.gathered += take;
          S.map.resAmount[idx] -= take;
          if (u.owner === 'P' && (before | 0) !== (bag.food | 0)) this.workFloat(u, '+food');
          if (S.map.resAmount[idx] <= 0.001) {
            S.map.resAmount[idx] = 0;
            G.scheduleFishReturn(idx);   // the shoal comes back in time
            // drift to the next stocked water tile nearby, or go idle
            const next = MapGen.findNear(t.x, t.y, 4, (x, y) => this.canFish(x, y));
            if (next && this.assignFish(u, next.x, next.y)) continue;
            if (u.owner === 'P') G.log('These waters are fished out — boat idle');
            u.task = null;
          }
        }
      } else if (t.type === 'claim') {
        /* WALK OUT AND TAKE THE SEAM (tests/gold-mine.mjs). The works go up
           only when a hand actually reaches the gold — claiming on the ORDER
           would let a tribe stake every seam on the map from its own doorstep.
           On arrival the claim becomes an ordinary 'work' task, so everything
           downstream (production, the work line, the panel, the pick-swing
           pose) sees the same station every other plot is. */
        if (!Bld.seamAt(t.x, t.y)) { u.task = null; continue; }
        if ((u.x | 0) !== t.x || (u.y | 0) !== t.y) {
          if (this.followPath(u, dt) && !((u.x | 0) === t.x && (u.y | 0) === t.y)) {
            if (u.owner === 'P') G.log('The gold seam cannot be reached', true, undefined, true);
            u.task = null;
          }
        } else {
          u.path = null;
          const b = Bld.claimSeam(u.owner, t.x, t.y);
          if (!b) {                                     // still held — clear them off first
            if (u.owner === 'P') UI.toast(Bld.canClaimSeam(u.owner, t.x, t.y).why, true);
            u.task = null;
          } else if (Bld.workersAssigned(b) >= Bld.maxWorkers(b)) {
            if (u.owner === 'P') UI.toast('The mine is fully crewed', true);
            u.task = null;
          } else {
            u.task = { type: 'work', id: b.id };
          }
        }
      } else if (t.type === 'shorefish') {
        // stand on the beach and work the shoal beside it
        if ((u.x | 0) !== t.sx || (u.y | 0) !== t.sy) {
          if (this.followPath(u, dt) && !((u.x | 0) === t.sx && (u.y | 0) === t.sy)) this.noWay(u, 'shore');
        } else {
          u.path = null;
          // ease right up to the water line — toes at the shoal's edge, so the
          // fisher visibly stands ON the shore instead of a half-tile inland
          const ex = t.sx + 0.5 + (t.x - t.sx) * 0.42;
          const ey = t.sy + 0.5 + (t.y - t.sy) * 0.42;
          u.x += (ex - u.x) * Math.min(1, dt * 4);
          u.y += (ey - u.y) * Math.min(1, dt * 4);
          const idx = MapGen.idx(t.x, t.y);
          if (S.map.terrain[idx] !== T.WATER) { u.task = null; continue; }
          const bag = u.owner === 'P' ? S.res : S.ai.res;
          const before = bag.food;
          const take = Math.min(S.map.resAmount[idx], CFG.SHORE_FISH.rate * dt * this.gatherMode(u) *
            (window.Cards ? Cards.fishMult(u.owner) : 1));   // ORIGIN CARDS: Riverborn lines
          bag.food += take * this.gatherYield(u.owner, u);   // a card's richer catch (yield, not pace)
          if (u.owner === 'P' && S.stats) S.stats.gathered += take;
          // a line cast by hand is the villager's own work (Deck.deeds); a
          // boat's nets are not — an origin card can put one out unasked
          if (u.owner === 'P' && S.stats) S.stats.handGathered = (S.stats.handGathered || 0) + take;
          S.map.resAmount[idx] -= take;
          if (u.owner === 'P' && (before | 0) !== (bag.food | 0)) this.workFloat(u, '+food');
          if (S.map.resAmount[idx] <= 0.001) {
            S.map.resAmount[idx] = 0;
            G.scheduleFishReturn(idx);   // the shoal comes back in time
            if (u.owner === 'P') {
              const said = G.log('This shoal is fished out — villager idle', UI.idleNote ? UI.idleNote() : undefined);
              if (said && typeof Feel !== 'undefined' && Feel.goThere && UI.inOpenBand && !UI.inOpenBand(u.x, u.y)) Feel.goThere(said, u.x, u.y);
            }
            u.task = null;
          }
        }
      } else if (t.type === 'build') {
        // owner-agnostic: the rival's villagers raise their buildings with the
        // same hands (and the same hammer sprite) the player's do
        const b = Bld.get(t.id);
        if (!b || b.owner !== u.owner || (b.construction <= 0 && b.upgrading <= 0 && b.hp >= b.maxhp)) {
          u.task = null;   // done (or site gone) — villager is free again
          Bld.serveQueue(u);   // …and a builder free again takes the next queued works (Bld.serveQueue)
          continue;
        }
        const d = Math.hypot(Bld.cx(b) - u.x, Bld.cy(b) - u.y);
        // 1.55 floor so a DIAGONALLY-adjacent builder (√2 ≈ 1.41 from a 1×1 wall's
        // centre) counts as "at the site" — at 1.25 a villager that could only stand
        // on the diagonal (walls above/below in the line, a river or another wall on
        // the flank) sat right beside the wall and never built it. Matches the same
        // diagonal-reach floor combat uses for battering a wall.
        const own = t.at && !t.at.shared && this.crewRing(b, t.at.x, t.at.y) ? t.at : null;
        // in his own tile, past reach (the far corner of a corner): he comes in to his spot, he does not set out again
        const inIt = own && own.x === (u.x | 0) && own.y === (u.y | 0) && !this.moving(u);
        if (d > 1.55 + Bld.reach(b) && !inIt) {
          if (this.moving(u)) this.followPath(u, dt);
          else if (own && !own.re && this.setPath(u, own.x, own.y)) own.re = 1;
          else if (!this.setPath(u, b.x, b.y)) this.noWay(u, Bld.def(b.key).name);
        } else {
          if (!t.at) { u.path = null; u.pathI = 0; this.buildStand(u, b); }
          const stepping = this.crewPlace(u, b, t);   // his own place on the site; the work goes on meanwhile
          if (stepping) this.followPath(u, dt); else { u.path = null; this.buildStand(u, b); }
          /* A CREW STANDS SIDE BY SIDE, NEVER IN A STACK. Every builder paths
             to the same goal tile, so a two-hand site drew ONE villager and
             the player couldn't count the crew. Same cure as the station's
             two-hand rule above: builders sharing a TILE ease apart to
             sub-tile slots (0.25/0.75 for a pair, evenly between for more,
             alternate rows staggered so three don't read as a picket line).
             Only within the tile they already legally stand on — nobody is
             walked anywhere — and a slot is skipped when taking it would
             carry the builder out of working range of the site (the ease
             would fight the distance check above and jitter). */
          if (t.at && !t.at.shared && !stepping) {   // the middle of his own tile: stopped on its edge he is drawn on his neighbour's
            const at = this.crewSpot(b, t.at);
            u.x += (at.x - u.x) * Math.min(1, dt * 4);
            u.y += (at.y - u.y) * Math.min(1, dt * 4);
          }
          const mates = S.units.filter(o => o !== u && o.task && o.task.type === 'build' &&
            o.task.id === b.id && (o.x | 0) === (u.x | 0) && (o.y | 0) === (u.y | 0));
          if (mates.length && !stepping) {
            const crew = [u, ...mates].sort((a, z) => a.id - z.id);
            const i = crew.indexOf(u), n = crew.length;
            const fx = (u.x | 0) + 0.25 + 0.5 * i / (n - 1);
            const fy = (u.y | 0) + 0.55 + (n > 2 ? ((i % 2) ? 0.14 : -0.1) : 0);
            if (Math.hypot(Bld.cx(b) - fx, Bld.cy(b) - fy) <= 1.55 + Bld.reach(b)) {
              u.x += (fx - u.x) * Math.min(1, dt * 4);
              u.y += (fy - u.y) * Math.min(1, dt * 4);
            }
          }
          const dtDays = dt * 1000 / CFG.DAY_MS;
          /* a running card's quicker hands (Quick Hands, the Golden Age, the
             Age of Marble on the Wonder — Deck.buildRate) speed what RISES —
             construction and upgrades — and never the repair branch below:
             mending is not building. Still only ever the builders' own work,
             so no card finishes anything by itself (a Wonder above all). */
          const rise = dtDays * this.buildRate(b);
          if (b.construction > 0) {
            b.construction -= rise;
            if (b.construction <= 0) {
              Bld.finish(b, u);   // may station the builder as the worker
              if (u.task && u.task.type === 'build') {
                u.task = null;
                // THE BUILDER QUEUE FIRST (Bld.serveQueue): works the player
                // queued wait for the next hand that finishes — but a hand
                // on a wall, gate or road LINE walks the line on first
                const lineWork = b.key === 'wall' || b.key === 'gate' || b.key === 'road';
                if (!lineWork) Bld.serveQueue(u);
                // walk the wall line: continue to a nearby unmanned site — but
                // never one whose finished wall would cut us off from the rest
                // of the line (pickWorkOrder — tests/work-order.mjs). Nearest
                // SAFE site wins; when the near section IS the cut, the pick
                // falls past it and the line closes from the far side back.
                const near = [], line = [];
                if (!u.task) for (const nb of S.buildings) {
                  if (nb.owner !== u.owner || nb.construction <= 0 || Bld.hasWorker(nb)) continue;
                  const dd = Math.hypot(Bld.cx(nb) - u.x, Bld.cy(nb) - u.y);
                  if (dd >= 24) continue;   // guard the whole line, not the whole map
                  const desc = { x: nb.x, y: nb.y, size: Bld.size(nb), diag: true, blocks: nb.key === 'wall', ref: nb };
                  line.push(desc);
                  if (dd < 6) near.push(desc);
                }
                if (near.length && !u.task) {
                  const pick = this.pickWorkOrder(u, near, line);
                  if (pick) this.assignBuild(u, pick.ref);
                }
                if (!u.task) Bld.serveQueue(u);   // the line done, the queue next (Bld.serveQueue)
              }
            }
          } else if (b.upgrading > 0) {
            b.upgrading -= rise;
            if (b.upgrading <= 0) {
              // finishUpgrade sends EVERY hand that downed tools back to its post
              // (Bld.resumeCrew) — with two builders only one of us gets here, and
              // which one shouldn't decide who keeps their job
              Bld.finishUpgrade(b);
              if (u.task && u.task.type === 'build' && u.task.id === b.id) { u.task = null; Bld.serveQueue(u); }
            }
          } else {
            b.hp = Math.min(b.maxhp, b.hp + b.maxhp * CFG.REPAIR_RATE * dtDays);
            if (b.hp >= b.maxhp) { u.task = null; G.log(`${Bld.def(b.key).name} repaired`); Bld.serveQueue(u); }
          }
        }
      } else if (t.type === 'garrison') {
        // heading into the Town Center for shelter
        const tc = Bld.tcOf('P');
        if (!tc) { u.task = null; continue; }
        const d = Math.hypot(Bld.cx(tc) - u.x, Bld.cy(tc) - u.y);
        if (d > 1.4 + Bld.reach(tc)) {
          if (this.moving(u)) this.followPath(u, dt);
          else if (!this.setPath(u, tc.x, tc.y)) this.noWay(u, Bld.def(tc.key).name);
        } else {
          S.garrison.push({ hp: u.hp, maxhp: u.maxhp, post: u.post || null });
          if (UI.sel && UI.sel.type === 'unit' && UI.sel.id === u.id) UI.deselect();
          S.units.splice(i, 1);
        }
      } else if (t.type === 'work') {
        // stationed at a production building — stand ON the plot itself and
        // keep it running (workers idling beside the field just cluttered the ground)
        const b = Bld.get(t.id);
        if (!b || b.owner !== 'P' || !Bld.def(b.key).needsWorker) { u.task = null; continue; }
        if ((u.x | 0) !== b.x || (u.y | 0) !== b.y) {
          if (this.moving(u)) this.followPath(u, dt);
          else if (!this.setPath(u, b.x, b.y)) this.noWay(u, Bld.def(b.key).name);
        } else {
          u.path = null;
          // a two-hand crew shares the plot side by side — at its two sides (build 254,
          // the QA sweep: at 0.25 and 0.75 the pair stood over the station's middle and
          // over each other, the camp's or the quarry's work hidden under two bodies)
          const twin = S.units.find(o => o !== u && o.task && o.task.type === 'work' &&
            o.task.id === b.id && (o.x | 0) === b.x && (o.y | 0) === b.y);
          /* A FARM'S HAND WORKS IT FROM ITS SIDE (build 255 — operator: "what
             looks good with a villager on it"): a lone hand at the middle stood
             over the whole field and faced the camera holding the hoe across
             her like a bar; at its left edge (Units.FARM_HAND) she is drawn in
             profile hoeing INTO the field, and the field shows beside her. */
          const lone = b.key === 'farm' ? this.FARM_HAND : null;
          const tx2 = b.x + (twin ? (twin.x <= b.x + 0.5 ? 0.85 : 0.15) : lone ? lone.x : 0.5);
          u.x += (tx2 - u.x) * Math.min(1, dt * 4);
          u.y += (b.y + (lone ? lone.y : 0.62) - u.y) * Math.min(1, dt * 4);
          /* WHAT THIS HAND IS BRINGING IN. A gatherer out on a forest tile
             floats "+wood" as it works (the gather branch above); a villager
             stationed at a plot used to show nothing at all, even though a
             station's whole job is producing. Same white vanishing text, same
             colour, at about the same cadence — so a miner reads "+gold" the
             way a woodcutter reads "+wood", and gold needs no special
             treatment of its own. Production itself is still the once-a-day
             lump in Bld.dailyProduction; this only SAYS so. */
          const out = Bld.lv(b).out;
          if (out && !b.upgrading) this.workFloat(u, '+' + Object.keys(out)[0]);
        }
      } else if (t.type === 'board') {
        // march to the pier and step aboard the transport
        const tr = this.get(t.id);
        if (!tr || !this.isTransport(tr) || tr.owner !== u.owner) { u.task = null; continue; }
        if (Math.hypot(tr.x - u.x, tr.y - u.y) <= 1.6) {
          if (!tr.cargo) tr.cargo = [];
          if (tr.cargo.length >= this.cargoCap(tr)) { u.task = null; continue; }
          u.task = null; u.path = null; u.pathI = 0; u.tUnit = 0; u.tBld = 0;
          for (const o of S.units) if (o.tUnit === u.id) o.tUnit = 0;
          if (UI.sel && UI.sel.type === 'unit' && UI.sel.id === u.id) UI.deselect();
          tr.cargo.push(u);
          S.units.splice(i, 1);
        } else if (this.moving(u)) {
          this.followPath(u, dt);
        } else if (u.repathT <= 0) {
          // the hull may have drifted — walk to the shore beside where it is now
          u.repathT = 0.8;
          const spot = MapGen.findNear(tr.x | 0, tr.y | 0, 2, (x, y) => Path.passable(x, y, u.owner));
          if (!spot || !this.setPath(u, spot.x, spot.y)) this.noWay(u, CFG.UNITS[tr.kind].name);
        }
      } else if (t.type === 'mantower') {
        // the walk to a tower's door, then the stairs (js/lookout.js)
        if (window.Lookout) Lookout.walk(u, dt); else u.task = null;
      } else if (t.type === 'unload') {
        if (this.moving(u)) { if (this.followPath(u, dt)) this.disembark(u); }
        else this.disembark(u);
      } else if (t.type === 'sailoff') {
        // a defeated longboat stands out to sea; at the rim (or if its route
        // ever runs dry) it is gone — cargo and all
        const done = this.followPath(u, dt);
        if (done || u.x < 2 || u.y < 2 || u.x > CFG.W - 2 || u.y > CFG.H - 2)
          S.units.splice(i, 1);
      } else if (t.type === 'attackBld') {
        // target destroyed while en route
        u.task = null;
      }
    }
    this.separateIdle(dt);
    this.separateHulls(dt);
  },

  /* DE-STACKING: units that come to rest on the exact same tile (a war party sent
     to one spot, a rallied army, defenders converging on the hall) used to pile
     invisibly — a stack of 18 looked like one sprite and only the top unit could
     be tapped, so the rest were unselectable. Resting units now drift a little
     apart until each has elbow room, then STOP: a dead-zone at MINSEP means once
     they're ~half a tile apart nothing pushes, so there's no jitter and no
     frenetic shuffling. Only truly idle land units move — anything with a job
     (walking, gathering, fighting, en route to a post) is left exactly where it is. */
  /* …AND SO DO HULLS, at anchor or at the guns (hullOn): a ship is half again a
     man's box, so two on one spot are one ship to the eye. Each pair at rest drifts
     HULL_ROOM apart, along whatever water there is, a fighter only where his guns
     still reach. A boat at its nets stays on its shoal and the other gives way. */
  HULL_ROOM: 0.85,
  separateHulls(dt) {
    const rest = S.units.filter(u => this.isNaval(u) && !this.moving(u) &&
      (!u.task || u.task.type === 'fish' || u.tUnit || u.tBld));
    if (rest.length < 2) return;
    const step = Math.min(0.06, dt * 0.9), M = this.HULL_ROOM;
    const go = (u, dx, dy) => {
      if (u.task && u.task.type === 'fish') return false;
      const m = u.tUnit ? this.get(u.tUnit) : null, tb = !m && u.tBld ? Bld.get(u.tBld) : null;
      for (const [vx, vy] of [[dx, dy], [dx, 0], [0, dy], [-dy, dx], [dy, -dx]]) {
        const l = Math.hypot(vx, vy);
        if (l < 0.05) continue;
        const x = u.x + vx / l * step, y = u.y + vy / l * step;
        if (!Path.passable(x | 0, y | 0, u.owner, 'water') || Bld.at(x | 0, y | 0)) continue;
        // (or no farther than he stands: a ship stops at the very end of her reach)
        if (m && Math.hypot(m.x - x, m.y - y) > Math.max(Math.max(1.5, CFG.UNITS[u.kind].rng || 0) - 0.05, Math.hypot(m.x - u.x, m.y - u.y))) continue;
        if (tb && Math.hypot(Bld.cx(tb) - x, Bld.cy(tb) - y) > Math.max(Combat.bldReach(u, tb) - 0.05, Math.hypot(Bld.cx(tb) - u.x, Bld.cy(tb) - u.y))) continue;
        u.x = x; u.y = y;
        return true;
      }
      return false;
    };
    for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) {
      const a = rest[i], b = rest[j];
      let dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
      if (d >= M) continue;
      if (d < 1e-3) { const g = ((a.id * 13 + b.id * 7) % 628) / 100; dx = Math.cos(g); dy = Math.sin(g); d = 1; }
      go(a, dx / d, dy / d); go(b, -dx / d, -dy / d);
    }
  },
  separateIdle(dt) {
    const rest = [];
    for (const u of S.units) {
      if (u.tUnit || u.tBld || u.task || this.moving(u)) continue;      // busy or en route
      if (this.isWild(u) || this.isPassive(u) || this.isNaval(u)) continue;   // animals wander; boats sit on water
      rest.push(u);
    }
    const MIN = 0.55, MIN2 = MIN * MIN, MAXSTEP = Math.min(0.09, dt * 2.2);
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i];
      for (let j = i + 1; j < rest.length; j++) {
        const b = rest[j];
        let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 >= MIN2) continue;                                        // far enough — dead zone, no push
        let d = Math.sqrt(d2);
        if (d < 1e-4) {                                                  // perfectly stacked — split on a stable, id-derived heading
          const ang = ((a.id * 13 + b.id * 7) % 628) / 100;
          dx = Math.cos(ang); dy = Math.sin(ang); d = 1;
        }
        const step = Math.min((MIN - d) / 2, MAXSTEP);
        const nx = dx / d * step, ny = dy / d * step;
        this._nudge(a, nx, ny);
        this._nudge(b, -nx, -ny);
      }
    }
  },
  // shift a resting unit by (dx,dy), but never onto a tile it can't stand on
  // (water/wall/resource/the map's hard border) — a de-stack must not strand it
  _nudge(u, dx, dy) {
    const tx = u.x + dx, ty = u.y + dy;
    if (Path.passable(tx | 0, ty | 0, u.owner, this.domain(u))) { u.x = tx; u.y = ty; }
  },

  /* ---- WILD BEHAVIOUR (tests/wild-life.mjs) ----
     Predators roam alone; GRAZERS keep company and bolt TOGETHER. A herd that
     scatters as one — because the panic spreads from whichever animal actually
     saw the wolf — reads as a living wood in a way that a field of
     independently-wandering deer never does.

     And a herd BREATHES. Real cattle and deer draw in close, fan out across the
     feed, and gather again; they never converge on one point and they never
     trail into a single file. So every grazer keeps its own slowly-drifting
     BEARING from the herd's centre and steps to a radius that swings between
     HERD_TIGHT and HERD_LOOSE on one clock shared by every animal on the map
     (Units.herdClock, advanced in update) — the whole group opens and closes
     as a body. The oldest animal in company leads: it picks the feeding ground
     and the centre follows it, which is what walks a herd across a field. */
  HERD_R: 6,        // how far a herd-mate counts as company
  SPOOK_R: 5.5,     // how close a predator (or an armed stranger) gets before they run
  HERD_TIGHT: 1.3,  // how close they draw in at the top of the breath
  HERD_LOOSE: 3.6,  // how far they fan out at the bottom of it
  HERD_BREATH: 22,  // seconds for one gather → spread → gather
  HERD_JOIN: 30,    // how far a separated animal will walk to rejoin its herd
  HERD_DRIFT: 1.2,  // how far past the ring the leader steps — the herd's slow travel
  // where a farm's lone hand stands on her plot (tile fractions): its left
  // edge, a little below the middle — drawn in profile hoeing into the field
  FARM_HAND: { x: 0.24, y: 0.62 },
  HERD_APART: 4,    // the distance different KINDS keep from each other's ground
  TOWN_SHY: 6,      // how close to a town's buildings a HERD will feed — the wild keeps to the periphery
  /* THE WILD KEEPS TO THE PERIPHERY (tests/wild-life.mjs): herds used to
     graze in the village high street, which read as tame cattle rather than
     wild country — and kept the killing grounds (and so the Hunter's Lodge)
     pinned to the town's doorstep. A step target within TOWN_SHY of any
     standing town building (P or A — a barbarian camp is wild country and
     repels nothing) is refused, the same way HERD_APART refuses another
     kind's ground. The rule applies only to an animal IN COMPANY: a lone
     wanderer may still drift through town — that is the "one deer in the
     lane" the map should keep — and a panic still runs wherever it runs. */
  townBldNear(x, y, r) {
    r = r || this.TOWN_SHY;
    for (const b of S.buildings) {
      if (b.owner !== 'P' && b.owner !== 'A') continue;
      if (Math.hypot(Bld.cx(b) - x, Bld.cy(b) - y) < r) return b;
    }
    return null;
  },
  spook(u, tx, ty) { u.spookT = 2.2 + Math.random() * 1.6; u.spookX = tx; u.spookY = ty; },
  /* EVERY ANIMAL KEEPS ITS OWN TILE (the stacked-deer report: three heads
     rounding onto one square read as a rendering glitch, not a herd). A
     step target is refused when another of the SAME KIND already stands
     on it — position, not path-goal, which is cheap and settles within a
     breath — and an animal that finds itself SHARING a tile steps off to
     the nearest open neighbour before doing anything else. Overlap in
     motion (a panic, a crossing) stays legal; standing overlap does not. */
  wildCrowded(u, tx, ty) {
    for (const o of S.units) {
      if (o === u || !this.isWild(o) || o.kind !== u.kind) continue;
      if (Math.abs(o.x - (tx + 0.5)) < 0.75 && Math.abs(o.y - (ty + 0.5)) < 0.75) return o;
    }
    return null;
  },
  wildUnstack(u) {
    let mate = null;
    for (const o of S.units) {
      if (o === u || !this.isWild(o) || o.kind !== u.kind) continue;
      // the ELDER stands its ground; only the junior of a sharing pair moves
      if (Math.hypot(o.x - u.x, o.y - u.y) < 0.5 && o.id < u.id) { mate = o; break; }
    }
    if (!mate) return false;
    const a0 = Math.random() * Math.PI * 2;
    for (let k = 0; k < 8; k++) {
      const aa = a0 + k * (Math.PI / 4);
      const tx = Math.round(u.x + Math.cos(aa) * 1.5), ty = Math.round(u.y + Math.sin(aa) * 1.5);
      if (tx < 1 || ty < 1 || tx >= CFG.W - 1 || ty >= CFG.H - 1) continue;
      if (!Path.passable(tx, ty) || this.wildCrowded(u, tx, ty)) continue;
      if (this.setPath(u, tx, ty)) return true;
    }
    return false;
  },
  wildIdle(u, dt) {
    if (this.isPassive(u)) return this.grazeIdle(u, dt);
    if (this.moving(u)) { u.eating = false; this.followPath(u, dt); return; }
    // a wolf at a kill eats before it wanders (W12) — and its place at the
    // table is its own, so the two-wolves-one-stand rule waits till it's done
    if (u.kind === 'wolf' && !u.strife && this.wolfFeed(u, dt)) return;
    if (this.wildUnstack(u)) return;          // two wolves never share a stand
    u.wanderT -= dt;
    if (u.wanderT <= 0) {
      u.wanderT = 2 + Math.random() * 4;
      // a beast has no business IDLING in the square: standing on town
      // ground it drifts out, and its aimless wander never aims there.
      // A hunt (Combat.acquire) still takes it wherever the prey is.
      // In the swallowed sun's dark the wild forgets its manners and comes
      // close; it still only hunts by its ordinary aggro.
      const tb = G.eclipseDark() >= 0.5 ? null : this.townBldNear(u.x, u.y);
      if (tb) {
        const bx = Bld.cx(tb), by = Bld.cy(tb);
        const d = Math.hypot(u.x - bx, u.y - by) || 1;
        const ox = Math.round(u.x + (u.x - bx) / d * 4), oy = Math.round(u.y + (u.y - by) / d * 4);
        if (Path.passable(ox, oy)) this.setPath(u, ox, oy);
        return;
      }
      const tx = (u.x | 0) + ((Math.random() * 9) | 0) - 4;
      const ty = (u.y | 0) + ((Math.random() * 9) | 0) - 4;
      if (Path.passable(tx, ty) && (G.eclipseDark() >= 0.5 || !this.townBldNear(tx, ty)) &&
          !this.wildCrowded(u, tx, ty)) this.setPath(u, tx, ty);
    }
  },
  /* ---- WOLVES FEED ON THE KILL (W12, tests/wild-life.mjs) ----
     A carcass with meat on it is food: any beast's but another wolf's.
     An idle wolf within CFG.FEED.r walks to a place round it — up to
     `crowd` wolves, each at its own slot `slotR` out, so a pack eats in a
     ring and never in a stack — and eats for `eatS` seconds, every second
     taking a share of `bite` off the carcass (c.eaten 0..1, on the corpse,
     so it rides in the save). Half eaten reads PICKED, eaten through reads
     BONES (R.carcassStage). Then it wanders off sated for `rest`. It is the
     IDLE branch only: Combat.acquire's hunt and every fight come first,
     because wildIdle is only reached by a wolf with no mark. */
  carcassMeat(c) {
    return c.kind !== 'wolf' && S.day - c.day < CFG.CORPSE_DAYS.meat && (c.eaten || 0) < 1;
  },
  feedersAt(c, but) {
    const out = [];
    for (const o of S.units)
      if (o !== but && o.kind === 'wolf' && o.feed && o.feed.x === c.x && o.feed.y === c.y) out.push(o);
    return out;
  },
  endFeed(u, rest) { u.feed = null; u.eating = false; u.eatT = 0; u.feedCd = rest; },
  wolfFeed(u, dt) {
    const F = CFG.FEED;
    if (u.feedCd > 0) u.feedCd -= dt;
    let c = u.feed && S.corpses ? S.corpses.find(k => k.x === u.feed.x && k.y === u.feed.y) : null;
    if (u.feed && (!c || !this.carcassMeat(c))) { this.endFeed(u, F.rest * 0.3); c = null; }
    if (!c) {
      if (u.feedCd > 0 || !S.corpses || !S.corpses.length) return false;
      u.feedScan = (u.feedScan || 0) - dt;
      if (u.feedScan > 0) return false;
      u.feedScan = 1 + Math.random();
      let bd = F.r;
      for (const k of S.corpses) {
        if (!this.carcassMeat(k)) continue;
        const d = Math.hypot(k.x - u.x, k.y - u.y);
        if (d >= bd || this.feedersAt(k, u).length >= F.crowd) continue;
        c = k; bd = d;
      }
      if (!c) return false;
      u.feed = { x: c.x, y: c.y }; u.eatT = 0;
    }
    // my place at the table: the feeders in id order, spread round the kill
    const mates = this.feedersAt(c, u).concat([u]).sort((a, b) => a.id - b.id);
    const n = Math.max(3, mates.length), i = mates.indexOf(u);
    const a = i / n * Math.PI * 2 + ((c.x * 7 + c.y * 13) % 6.283);
    // a slot of its OWN: three wolves on one tile hid the carcass under them
    // and wore the stack badge. The north place sits much closer (northY):
    // a wolf there faces DOWN onto the kill, and at the side places' spacing
    // its muzzle hung a whole body short of the meat (operator, W12 gate) —
    // it may share the kill's tile, which no other wolf does
    const sa = Math.sin(a);
    let sx = c.x + Math.cos(a) * F.slotR, sy = c.y + sa * F.slotR * (sa < 0 ? F.northY : 0.85);
    if (!Path.passable(sx | 0, sy | 0)) { sx = c.x; sy = c.y; }
    const d = Math.hypot(sx - u.x, sy - u.y);
    if (d > 1.2) {
      u.eating = false;
      if (!this.setPath(u, sx | 0, sy | 0)) { this.endFeed(u, F.rest); return false; }
      return true;
    }
    if (d > 0.05) {                          // settle into the slot
      const st = Math.min(d, dt * 1.2);
      u.x += (sx - u.x) / d * st; u.y += (sy - u.y) / d * st;
      u.eating = false; return true;
    }
    u.eating = true;
    u.eatT = (u.eatT || 0) + dt;
    c.eaten = Math.min(1, (c.eaten || 0) + dt * F.bite / F.eatS);
    if (u.eatT >= F.eatS) this.endFeed(u, F.rest);
    return true;
  },
  grazeIdle(u, dt) {
    // already bolting — keep running until the fright wears off. The bolt
    // FANS: each animal jitters its own flee line, so a herd that panics
    // off one tile spreads as it runs instead of landing restacked
    if (u.spookT > 0) {
      u.spookT -= dt;
      if (this.moving(u)) { this.followPath(u, dt); return; }
      /* a blocked flee line TURNS the bolt instead of cancelling it: dead
         away first, then quartering left and right — a cornered animal
         runs along the wall it cannot run through. The old single try
         gave up the whole fright on one bad tile, which left a cow with
         a wood at her back standing still for a wolf (or an axe).
         The quarters come in MIRRORED PAIRS: the list used to end on one
         side's wide quarter (+1.8) with no -1.8 beside it, so when that
         one try's jitter landed in the trees the whole fright was dropped
         — measured at 1 cornering in 40 with the bolt never starting. */
      const ax = u.x - u.spookX, ay = u.y - u.spookY;
      const a0 = Math.atan2(ay, ax);
      for (const off of [0, 0.9, -0.9, 1.8, -1.8, 2.4, -2.4]) {
        const tx = Math.round(u.x + Math.cos(a0 + off) * 6 + (Math.random() - 0.5) * 3);
        const ty = Math.round(u.y + Math.sin(a0 + off) * 6 + (Math.random() - 0.5) * 3);
        if (tx < 1 || ty < 1 || tx >= CFG.W - 1 || ty >= CFG.H - 1) continue;
        if (!Path.passable(tx, ty) || !this.setPath(u, tx, ty)) continue;
        return;
      }
      u.spookT = 0;   // truly nowhere to run — the fright passes on the spot
      return;
    }
    // a look up from the grass every half second: a predator, or anyone armed
    u.lookT = (u.lookT || 0) - dt;
    if (u.lookT <= 0) {
      u.lookT = 0.5;
      let threat = null;
      for (const o of S.units) {
        if (o === u || this.isPassive(o) || this.isNaval(o)) continue;
        const scary = this.isWild(o) || !this.isVillager(o);   // beasts and soldiers, not farmhands
        if (!scary) continue;
        if (Math.hypot(o.x - u.x, o.y - u.y) > this.SPOOK_R) continue;
        threat = o; break;
      }
      if (threat) {
        // PANIC SPREADS — the whole herd goes, not just the one that saw it
        this.spook(u, threat.x, threat.y);
        for (const o of S.units)
          if (o !== u && this.isPassive(o) && Math.hypot(o.x - u.x, o.y - u.y) <= this.HERD_R)
            this.spook(o, threat.x, threat.y);
        return;
      }
    }
    if (this.moving(u)) { this.followPath(u, dt); return; }
    if (this.wildUnstack(u)) return;   // three heads on one square is a glitch, not a herd
    // grazing: short steps on the herd's breath (see the note above)
    u.wanderT -= dt;
    if (u.wanderT > 0) return;
    u.wanderT = 1.6 + Math.random() * 1.8;
    /* A HERD IS ITS OWN KIND (tests/wild-life.mjs). Company, the centre and
       the lead are all measured over the animal's OWN species — a deer band
       and a cattle band that drift together must stay two herds, not merge
       into one mixed blob milling on the same grass. Panic is deliberately
       still cross-kind (a bolting herd startles the neighbours too). */
    let hx = u.x, hy = u.y, n = 0, lead = u;
    for (const o of S.units) {
      if (o === u || !this.isPassive(o) || o.kind !== u.kind) continue;
      if (Math.hypot(o.x - u.x, o.y - u.y) > this.HERD_R * 1.8) continue;   // company reaches
      hx += o.x; hy += o.y; n++;                                            // further than panic does
      if (o.id < lead.id) lead = o;
    }
    // every step is measured from the HERD'S CENTRE, never from the animal's own
    // feet — a bearing off its own position lets the lead animal walk away from
    // its band (and off the map); a bearing off the centre cannot
    let cx = n ? hx / (n + 1) : u.x, cy = n ? hy / (n + 1) : u.y;
    if (!n) {
      // SEPARATED — a bolt, or one wide step, can leave an animal on its own.
      // It makes its way back: without this a straggler roams for good and the
      // herd bleeds a head every time something frightens it
      let best = null, bd = this.HERD_JOIN;
      for (const o of S.units) {
        if (o === u || !this.isPassive(o) || o.kind !== u.kind) continue;   // its OWN herd, never the neighbours'
        const d = Math.hypot(o.x - u.x, o.y - u.y);
        if (d < bd) { bd = d; best = o; }
      }
      if (best) { cx = best.x; cy = best.y; lead = best; }
    }
    const breath = 0.5 - 0.5 * Math.cos((this.herdClock || 0) / this.HERD_BREATH * Math.PI * 2);
    let r = this.HERD_TIGHT + (this.HERD_LOOSE - this.HERD_TIGHT) * breath;
    let a;
    if (lead === u) {
      // the oldest animal in company leads: it takes the leading edge on a
      // heading that only DRIFTS, and the herd's centre is dragged after it
      u.roamA = u.roamA === undefined ? Math.random() * Math.PI * 2
                                      : u.roamA + (Math.random() - 0.5) * 0.5;
      a = u.roamA;
      r = n ? r + this.HERD_DRIFT : 2.2;
    } else {
      if (u.herdA === undefined) u.herdA = Math.random() * Math.PI * 2;
      u.herdA += (Math.random() - 0.5) * 0.9;                    // they trade places as they feed
      a = u.herdA;
    }
    /* ANOTHER KIND'S GROUND IS GIVEN WAY (HERD_APART): a step target inside
       another species' standing room is refused, so two herds feeding the
       same field keep a respectful gap between them. It only steers the STEP
       — nothing is ever teleported — so a crossing or a panic still overlaps
       briefly, which is the "some overlap is okay" the rule intends. */
    const foreigner = (x, y) => {
      for (const o of S.units)
        if (o !== u && this.isPassive(o) && o.kind !== u.kind &&
            Math.hypot(o.x - x, o.y - y) < this.HERD_APART) return o;
      return null;
    };
    // a blocked bearing turns the animal rather than stalling it against a shore
    for (let k = 0; k < 4; k++) {
      const aa = a + k * 1.7;
      const tx = Math.round(cx + Math.cos(aa) * r + (Math.random() - 0.5));
      const ty = Math.round(cy + Math.sin(aa) * r + (Math.random() - 0.5));
      if (tx < 1 || ty < 1 || tx >= CFG.W - 1 || ty >= CFG.H - 1) continue;
      if (foreigner(tx, ty)) continue;
      if (this.wildCrowded(u, tx, ty)) continue;      // a herd-mate's stand is taken
      if (n && this.townBldNear(tx, ty)) continue;    // a herd gives a town its ground (TOWN_SHY)
      if (!Path.passable(tx, ty) || !this.setPath(u, tx, ty)) continue;
      if (lead === u) u.roamA = aa; else u.herdA = aa;
      return;
    }
    /* every bearing lands in the other herd's ground — the two bands are
       standing INTERLEAVED (two drifts collided, or an old save loaded from
       before this rule). Freezing in the mix would hold the tangle forever;
       instead step straight away from the nearest foreigner, and the ordinary
       company pull re-forms each band on its own side over the next breaths. */
    const near = foreigner(u.x, u.y);
    if (near) {
      const d = Math.hypot(u.x - near.x, u.y - near.y) || 1;
      const tx = Math.round(u.x + (u.x - near.x) / d * 2.5);
      const ty = Math.round(u.y + (u.y - near.y) / d * 2.5);
      if (tx >= 1 && ty >= 1 && tx < CFG.W - 1 && ty < CFG.H - 1 && Path.passable(tx, ty))
        this.setPath(u, tx, ty);
      return;
    }
    /* …or the herd is standing ON town ground (a panic ran it in, a new
       building went up under its feet, an old save): every bearing was
       refused by TOWN_SHY, so step straight away from the nearest town
       building — the same escape the interleaved-herds tangle uses — and
       the band walks itself back out to the periphery over the next breaths. */
    const tb = n ? this.townBldNear(u.x, u.y) : null;
    if (tb) {
      const bx = Bld.cx(tb), by = Bld.cy(tb);
      const d = Math.hypot(u.x - bx, u.y - by) || 1;
      const tx = Math.round(u.x + (u.x - bx) / d * 2.5);
      const ty = Math.round(u.y + (u.y - by) / d * 2.5);
      if (tx >= 1 && ty >= 1 && tx < CFG.W - 1 && ty < CFG.H - 1 && Path.passable(tx, ty) &&
          this.setPath(u, tx, ty)) return;
    }
    /* NOTHING pulled — every bearing around the herd centre failed and no
       escape step applied. For a SEPARATED straggler this is the freeze
       that pinned the operator's day-18 cow: her nearest herd-mates stood
       beyond a forest wall, HERD_JOIN snapped the centre onto them, and
       all four bearings re-aimed at the same unreachable ground on every
       roll, forever. An animal that cannot walk to its band grazes where
       it STANDS instead: short steps off its own feet, same manners
       (species gap, taken stands), so a cut-off head keeps living on its
       side of the wall instead of turning to stone against it. */
    for (let k = 0; k < 4; k++) {
      const aa = Math.random() * Math.PI * 2;
      const tx = Math.round(u.x + Math.cos(aa) * 2 + (Math.random() - 0.5));
      const ty = Math.round(u.y + Math.sin(aa) * 2 + (Math.random() - 0.5));
      if (tx < 1 || ty < 1 || tx >= CFG.W - 1 || ty >= CFG.H - 1) continue;
      if (foreigner(tx, ty) || this.wildCrowded(u, tx, ty)) continue;
      if (!Path.passable(tx, ty) || !this.setPath(u, tx, ty)) continue;
      return;
    }
  },

  /* WHERE A FRIGHTENED VILLAGER RUNS (tests/defend-hold.mjs): BEHIND the
     nearest of their own soldiers first — a spear between you and the raider
     is better cover than a long sprint to the hall, and it walks the fight
     into the army instead of scattering the workforce across open ground —
     and the Town Center only when nobody is under arms. The hiding spot is a
     step PAST the soldier on the far side from the threat, so the villager
     genuinely puts the fighter between themselves and it. Shared by the
     damage() flee branches (both tribes) and the rival's idle scurry. */
  /* ============ THE POST A HAND WAS CALLED AWAY FROM ============
     (tests/muster-horn.mjs.) Fleeing a raid, or answering the muster horn,
     is the easy half — every villager in the village drops what they are
     doing in one frame. Putting them BACK was the laborious half: twenty
     hands, tapped one at a time, onto the exact plots and stands they had
     just left. So the interruption REMEMBERS.

     `u.post` is stamped only where work is genuinely interrupted — the flee
     branches below and the horn — and it is deliberately NOT stamped by
     every assign* call: a post recorded at the moment the tools go down IS
     the last real order, so there is nothing to keep in sync and nothing to
     clear when the player gives a fresh one. `rememberPost` refuses to
     overwrite with a flee/garrison task for the same reason — a villager
     frightened twice must still remember the seam it was working.

     The counterpart rule is that BACK TO WORK never yanks anyone off a job:
     it moves only hands that are off duty (idle, fleeing, sheltering), so a
     stale post on a villager the player has since re-tasked is simply never
     read, and the next interruption overwrites it. */
  POST_TASKS: { work: 1, gather: 1, build: 1, fish: 1, shorefish: 1, claim: 1 },
  rememberPost(u) {
    const t = u.task;
    if (!t || !this.POST_TASKS[t.type]) return;
    u.post = { type: t.type, id: t.id, x: t.x, y: t.y };
  },
  // idle, fleeing or sheltering — nobody who is actually working
  // …and a levied hand is UNDER ARMS, not off duty: Back to work must never
  // pull a fighter off the line — the mode stands down first (tests/levy.mjs)
  offDuty(u) { return !this.isLevied(u) && (!u.task || u.task.type === 'flee' || u.task.type === 'garrison'); },
  /* Send them back to it. Every road home is VALIDATED rather than trusted:
     the camp may have burned, the stand may have been felled by somebody
     else, another hand may have taken the last place on the plot. A post
     that no longer exists is not an error — the villager simply stands
     down where they are, which is what an honest "there is no job there
     any more" looks like. */
  returnToPost(u) {
    const p = u.post;
    u.post = null;
    if (!p) return false;
    u.tUnit = 0; u.tBld = 0;
    if (p.type === 'work' || p.type === 'build') {
      const b = Bld.get(p.id);
      if (!b || b.owner !== u.owner) return false;
      if (p.type === 'build') return b.construction > 0 && this.assignBuild(u, b);
      if (b.construction > 0 || !Bld.def(b.key).needsWorker) return false;
      if (Bld.workersAssigned(b) >= Bld.maxWorkers(b)) return false;   // somebody took the place
      u.task = { type: 'work', id: b.id };
      this.setPath(u, b.x, b.y);
      return true;
    }
    if (p.type === 'gather') return this.assignGather(u, p.x, p.y);
    if (p.type === 'claim') return this.assignMine(u, p.x, p.y);
    if (p.type === 'fish') return this.assignFish(u, p.x, p.y);
    if (p.type === 'shorefish') return this.assignShoreFish(u, p.x, p.y);
    return false;
  },
  /* THE MUSTER HORN. One tap and the whole workforce downs tools and runs for
     the hall; one tap and they all go back. The recall is the shelter order
     that already existed — what makes it a LEVER rather than a panic button
     is that the second call is real. Villagers only (soldiers keep their
     posts — the same line Units.canBanish draws), and owner-agnostic in
     shape, though only the player has a horn to sound. */
  /* RAISE THE LEVY (tests/levy.mjs): every villager downs tools where they
     stand and takes up arms. The interruption REMEMBERS (rememberPost, the
     muster horn's own memory), so standing down later hands the whole
     workforce back to Back to work. They do not muster anywhere — they hold
     the ground they are on, and Combat.acquire's levy branch finds them
     their marks inside the town's perimeter. */
  raiseLevy() {
    if (S.levy) return 0;
    let n = 0;
    for (const u of S.units) {
      if (u.owner !== 'P' || !this.isVillager(u)) continue;
      this.rememberPost(u);
      u.task = null; u.path = null; u.tUnit = 0; u.tBld = 0;
      n++;
    }
    if (n) S.levy = true;
    return n;
  },
  // …and stand it down: tools come back out, doctrines and marks drop, and
  // every hand with a remembered post is Back to work's to send
  standDownLevy() {
    S.levy = false;
    let n = 0;
    for (const u of S.units) {
      if (u.owner === 'P' && this.isTransport(u) && u.cargo) {
        // hands below deck carry their doctrine with them — clear it there
        // too, or an unloaded villager fights on under a stance nobody can
        // reach (no panel offers a levied doctrine to a plain villager)
        for (const c of u.cargo) if (c.kind === 'villager') { c.strat = null; c.assault = false; }
      }
      if (u.owner !== 'P' || !this.isVillager(u)) continue;
      u.tUnit = 0; u.tBld = 0; u.strat = null; u.assault = false;
      // BOTH explicit-order types — orderAttackBuilding writes 'attackBld',
      // and leaving it standing marched a stood-down hand on into the enemy
      // town (and left Units.moving() true over a villager going nowhere)
      if (u.task && (u.task.type === 'attack' || u.task.type === 'attackBld')) u.task = null;
      u.path = null; u.pathI = 0;
      n++;
    }
    return n;
  },
  soundHorn(owner) {
    const tc = Bld.tcOf(owner);
    if (!tc) return 0;
    let n = 0;
    for (const u of S.units) {
      if (u.owner !== owner || !this.isVillager(u)) continue;
      this.rememberPost(u);
      u.task = { type: 'garrison' }; u.tUnit = 0; u.tBld = 0;
      this.setPath(u, tc.x, tc.y);
      n++;
    }
    return n;
  },
  backToWork(owner) {
    const tc = Bld.tcOf(owner);
    let out = 0, sent = 0;
    // the sheltered come out FIRST, carrying the post they took inside with
    // them, so the loop below sends them on with everybody else
    if (owner === 'P' && tc && S.garrison && S.garrison.length) {
      for (const gv of S.garrison) {
        const spot = MapGen.findNear(tc.x, tc.y + Bld.size(tc), 4,
          (x, y) => Path.passable(x, y, 'P') && !Bld.at(x, y)) || { x: tc.x, y: tc.y + Bld.size(tc) };
        const v = this.spawn('villager', 'P', spot.x, spot.y);
        v.hp = Math.min(gv.hp, v.maxhp);
        v.post = gv.post || null;
        out++;
      }
      S.garrison = [];
    }
    for (const u of S.units) {
      if (u.owner !== owner || !this.isVillager(u) || !this.offDuty(u)) continue;
      if (this.returnToPost(u)) sent++;
      else if (u.task) { u.task = null; u.path = null; }   // no job to go back to — stand down here
    }
    return { out, sent };
  },
  // how many hands a BACK TO WORK would actually MOVE (the panel's own gate)…
  hornPending(owner) {
    let n = (owner === 'P' && S.garrison) ? S.garrison.length : 0;
    for (const u of S.units)
      if (u.owner === owner && this.isVillager(u) && this.offDuty(u) && u.post) n++;
    return n;
  },
  // …and how many of them have a JOB to go back to, which is what the button
  // gets to promise. A sheltered hand with no post is simply let out.
  hornPosts(owner) {
    let n = 0;
    // under the levy a released hand comes out UNDER ARMS and is not sent to
    // any post — so the label may not promise one (tests/levy.mjs)
    if (owner === 'P' && S.garrison && !S.levy) for (const gv of S.garrison) if (gv.post) n++;
    for (const u of S.units)
      if (u.owner === owner && this.isVillager(u) && this.offDuty(u) && u.post) n++;
    return n;
  },
  FLEE_GUARD_R: 16,   // how far a villager will look for a soldier to shelter behind
  fleeSpot(u, ax, ay) {
    let best = null, bd = this.FLEE_GUARD_R;
    for (const o of S.units) {
      if (o === u || o.owner !== u.owner || !this.isMilitary(o) || this.isNaval(o)) continue;
      const d = Math.hypot(o.x - u.x, o.y - u.y);
      if (d < bd) { bd = d; best = o; }
    }
    if (best) {
      const dx = best.x - (ax == null ? u.x : ax), dy = best.y - (ay == null ? u.y : ay);
      const dd = Math.hypot(dx, dy) || 1;
      const spot = MapGen.findNear(Math.round(best.x + dx / dd * 1.5),
        Math.round(best.y + dy / dd * 1.5), 3, (x, y) => Path.passable(x, y, u.owner));
      if (spot) return spot;
    }
    const tc = Bld.tcOf(u.owner);
    return tc ? { x: tc.x, y: tc.y + Bld.size(tc) } : null;
  },

  damage(u, amt, attackerId, attackerOwner) {
    u.hp -= Math.max(1, amt);
    // the bar shows the bite (R.barBite, a picture: the level the blow took it from)
    if (window.R && R.barBite) R.barBite(u, (u.hp + Math.max(1, amt)) / u.maxhp);
    const attacker = attackerId ? this.get(attackerId) : null;
    /* THE SOUND OF A FIGHT WE ARE IN. Either side of the blow being ours is
       what makes it audible: a scrap between barbarians and the rival across
       the map is not the player's to hear, and would be telling them where it
       was. Throttled hard per kind in Sound (a blow every 0.11s, a voice cap
       over the top), because a twenty-a-side melee lands dozens of these a
       second and the cap is what keeps it a battle rather than a wall of
       noise. A bow sounds different from a blade — that is most of what tells
       you, without looking, what is happening to you. */
    // (the blow's own sound is the SWING's — Combat calls Sound.at as it strikes)
    { // the truce's safety net: any P<->A blood ends it, whatever path landed it
      const ao = attackerOwner || (attacker && attacker.owner);
      // one of ours struck by a foe: the hall's emergency calls come out
      if (u.owner === 'P' && ao && ao !== 'P' && UI.noteStruck) UI.noteStruck();
      if (S.peace && ((ao === 'P' && u.owner === 'A') || (ao === 'A' && u.owner === 'P')))
        G.breakPeace();
    }
    // EVERY BAND IS ITS OWN FIGHT (CFG.BARB_BANDS): a harrier hurt past its
    // nerve breaks off and runs (G.bandHurt)
    if (u.hp > 0 && u.owner === 'R' && u.style === 'harry') G.bandHurt(u);
    // THE BLOW IS SEEN (js/battlefx.js): a white beat over the sprite and a
    // few dark specks off a living thing — a picture, never a write to S
    if (window.BattleFX && BattleFX.onHit) { try { BattleFX.onHit(u, amt, attacker); } catch (e) {} }
    if (u.hp <= 0) {
      try {
        if (typeof Sound !== 'undefined' && Sound.place && Sound.place(u.x, u.y) &&
            (u.owner === 'P' || (attacker && attacker.owner === 'P') || attackerOwner === 'P'))
          Sound.play('die');
      } catch (e) {}
      // a bow killed on a tower's platform falls from it (js/lookout.js)
      if (u.perch && window.Lookout && Lookout.startFall) { try { Lookout.startFall(u); } catch (e) {} }
      // …and a fighter falls where he stood and lies there a while (js/battlefx.js):
      // read off the unit (its facing, its art) BEFORE it leaves the list
      if (window.BattleFX && BattleFX.onDeath) { try { BattleFX.onDeath(u, attacker, attackerOwner); } catch (e) {} }
      S.units.splice(S.units.indexOf(u), 1);
      // …and a pressing band calls the next one up (G.bandLoss)
      if (u.owner === 'R' && u.bandId) G.bandLoss(u);
      /* AN ORDERED KILL (Deck.deeds' fighting allowance): the foe the PLAYER
         sent this soldier at, by their own tap or drag (ui.js stamps the
         order's `on`), falls to it. Never a tower's arrow, a Defend stance or
         an assault's next mark — those kill for a player who gives no order.
         Read BEFORE the cleanup below clears the marks. */
      if (attacker && attacker.owner === 'P' && (u.owner === 'A' || u.owner === 'R') && S.stats &&
          attacker.task && attacker.task.type === 'attack' && attacker.task.on === u.id)
        S.stats.handKills = (S.stats.handKills || 0) + 1;
      // BACK TO YOUR POST: death cleanup clears every attacker's lock directly,
      // so the combat branch's "target gone" return never fires — send each
      // defending hunter home from HERE or it idles at the kill site forever
      for (const o of S.units) if (o.tUnit === u.id) { o.tUnit = 0; this.resolveAfterFight(o); }
      {   // arcade tally: rival and barbarian kills score
        const ko = (attackerId && this.get(attackerId) && this.get(attackerId).owner) || attackerOwner;
        if (ko === 'P' && (u.owner === 'A' || u.owner === 'R') && S.stats)
          S.stats.kills = (S.stats.kills || 0) + 1;
      }
      if (UI.sel && UI.sel.type === 'unit' && UI.sel.id === u.id) UI.deselect();
      /* THE PEOPLES TAKE MORE THAN GROUND (G.campTakes, tests/tribe-traits.mjs):
         a camp-band kill can convert instead of merely thinning the tribe —
         the Woadkin take a villager caught alone, the Broken turn the one
         soldier left standing over the dead. */
      if (attacker && attacker.owner === 'R' && attacker.campId && u.owner === 'P')
        G.campTakes(attacker, u);
      /* THE GROUND REMEMBERS ITS DEAD (tests/raider-camps.mjs): every rival
         LAND unit lost stamps its tile on the chief's own ledger — the
         corpse is the tribe's experience, so the read is fog-honest by
         construction. AI.deadGround is what stops the day-136 conveyor:
         a hand sent every few days to die at ground no other read of the
         chief's could know was a kill zone. */
      if (u.owner === 'A' && !this.isNaval(u)) AI.noteDeath(u.x, u.y, u);
      // a hull the kraken took has already been announced by the deep itself
      // …and a spectral champion (js/deckfx-army.js) goes back to the earth
      // without an alarm: fifteen red "was killed" toasts for a host that was
      // always going to fade would bury every line that matters
      if (u.owner === 'P' && !u.krakenTaken && !u.spectral)
        G.log(`${this.nameOf(u)} was killed`, true);
      if (u.owner === 'P' && this.isTransport(u) && u.cargo && u.cargo.length)
        G.log(`💀 ${u.cargo.length} soldier${u.cargo.length > 1 ? 's' : ''} lost with the hull`, true);
      // any wild animal killed by a tribe yields meat
      if (this.isWild(u)) {
        /* AND THE GROUND REMEMBERS IT (tests/worked-ground.mjs). A Hunter's
           Lodge is the one station with no terrain of its own to stand on —
           game is not a tile, it is a thing that dies somewhere — so the tile
           it fell on becomes a killing ground, and that is where a lodge may
           be raised. Stamped for ANY wild death, a wolf taking a deer
           included: a place where animals die is a hunting ground whoever
           made it so, and it keeps the rule symmetric without asking the
           chief to take its soldiers off to chase deer. */
        G.noteHunt(u.x | 0, u.y | 0);
        /* …and the kill LEAVES A CORPSE (tests/wild-life.mjs): the carcass,
           then its skeleton, stand on the spot for CFG.CORPSE_DAYS — the
           visible record of the hunting ground the lodge rule reads, so
           "where may a lodge stand" is on the GROUND, not in the player's
           memory. In the save (it outlives fifty days); capped so a long
           war of wolves never bloats the file. */
        if (S.corpses) {
          S.corpses.push({ x: u.x, y: u.y, kind: u.kind, day: S.day });
          if (typeof Wildlife !== 'undefined') Wildlife.remember(u, S.corpses[S.corpses.length-1]);
          if (S.corpses.length > 80) S.corpses.shift();
        }
        const owner = (attacker && attacker.owner) || attackerOwner;
        // MEAT BY THE BEAST (tests/wild-life.mjs): CFG.MEAT tiers the take by
        // the animal's size — the bear's old ×3 lives in its own entry now
        const cut = (CFG.MEAT && CFG.MEAT[u.kind] != null) ? CFG.MEAT[u.kind] : CFG.MEAT_DROP;
        const meat = Math.round(cut *
          (window.Cards ? Cards.huntMult(owner) : 1) *   // ORIGIN CARDS: Beastward hunts
          // a card's richer harvest: the hunt is gathering too (gatherYield),
          // asked at the spot the beast fell
          this.gatherYield(owner, { x: u.x, y: u.y, res: 'food' }));
        if (owner === 'P') {
          S.res.food += meat;
          R.float(u.x, u.y - 0.5, '+' + meat + ' food', '#d8e8b0');
        } else if (owner === 'A') S.ai.res.food += meat;
      }
      return;
    }
    // shot by a ship it has no way to answer — break off and retreat inland,
    // out of the warship's reach, instead of standing on the shore taking fire
    if (attacker && this.isNaval(attacker) && !this.isNaval(u) && !CFG.UNITS[u.kind].rng) {
      const d = Math.hypot(u.x - attacker.x, u.y - attacker.y) || 1;
      const reach = (CFG.UNITS[attacker.kind].rng || 4) + 2.5;
      const tx = Math.round(attacker.x + (u.x - attacker.x) / d * reach);
      const ty = Math.round(attacker.y + (u.y - attacker.y) / d * reach);
      const spot = MapGen.findNear(tx, ty, 5, (x, y) => Path.passable(x, y, u.owner));
      if (spot) {
        u.tUnit = 0; u.tBld = 0;
        this.rememberPost(u);
        u.task = { type: 'flee' };
        this.setPath(u, spot.x, spot.y);
        return;
      }
    }
    // retaliation / flee
    if (u.tUnit || u.tBld) return;
    if (this.isPassive(u)) {
      /* game animals bolt away from whatever hurt them — through the SAME
         spook machinery a scented predator trips, and the whole herd goes
         with them. The old branch here was a one-shot setPath dead away
         from the attacker with NO fallback: a cow struck from the open
         side of a treeline computed a flee point in the wood (or off the
         board), findNear returned null, and she stood absorbing hits
         until dead — the operator's frozen-cow report, reproduced tick
         for tick on his own day-18 save. spook() hands the escape to
         grazeIdle's bolt, which re-aims every tick and now turns along
         a blocked wall instead of cancelling. Villagers stay un-scary
         to the LOOK (a farmhand working beside the herd), but a hand
         that draws blood is a threat like any other. */
      const ax = attacker ? attacker.x : u.x + 1, ay = attacker ? attacker.y : u.y;
      this.spook(u, ax, ay);
      for (const o of S.units)
        if (o !== u && this.isPassive(o) && Math.hypot(o.x - u.x, o.y - u.y) <= this.HERD_R)
          this.spook(o, ax, ay);
      return;
    }
    if (!attacker) return;
    if (this.isVillager(u) && u.owner === 'P' && !this.villagerArmed() && !this.isLevied(u)) {
      const spot = this.fleeSpot(u, attacker.x, attacker.y);
      // …and the work they are running from is REMEMBERED (see rememberPost):
      // one "back to work" is what puts a scattered village back on its jobs
      if (spot) { this.rememberPost(u); u.task = { type: 'flee' }; this.setPath(u, spot.x, spot.y); }
    } else if (this.isVillager(u) && u.owner === 'A') {
      // a townsfolk militiaman stands and fights (see Combat.acquire);
      // otherwise the rival's people run for cover when struck (fleeSpot:
      // behind the nearest soldier, the hall only when nobody is under arms)
      if (u.militia) { u.tUnit = attacker.id; }
      else {
        const spot = this.fleeSpot(u, attacker.x, attacker.y);
        if (spot) { this.rememberPost(u); u.task = { type: 'flee' }; this.setPath(u, spot.x, spot.y); }
      }
    } else if (this.isMilitary(u) || this.isWild(u) || this.isVillager(u) || this.isRaider(u) || u.warWolf) {
      // ABSOLUTE FOCUS (tests/army-strategies.mjs): a strike-stance soldier
      // never retaliates — it hits what it was ordered to hit, or waits
      if (u.strat === 'strike') return;
      u.tUnit = attacker.id;   // barbarians hit back no matter whom they came for
      // a card's war-wolf struck fights it out where it stands — never on the
      // home-ground leash of a mark it chose itself (js/deckfx-army.js packLeash)
      if (u.warWolf || u.spectral) { u.packMark = false; u.packFrom = null; }
    }
  },

  // daily upkeep: wildlife spawning
  dailySpawns() {
    const m = G.modeCfg();
    // grazing game animals (harmless, huntable) — kept around in small numbers
    if (this.count('W', u => this.isPassive(u)) < CFG.PASSIVE_MAX - 3 && G.rand() < 0.25)
      this.spawnHerd(G.rand() < 0.5 ? 'deer' : 'cow', 8);
    // predators
    if (S.day < CFG.ANIMALS.graceDays) return;   // early grace period — get established first
    // a lone bear pads out of the deep woods on rare occasion — one at a time,
    // and far more dangerous than any wolf pack
    if (this.count('W', u => u.kind === 'bear') === 0 && G.rand() < m.animalChance * 0.2)
      this.spawnWild('bear', CFG.ANIMALS.minDistTC);
    if (this.count('W', u => !this.isPassive(u)) >= m.animalMax) return;
    if (G.rand() > m.animalChance) return;
    this.spawnWild(G.rand() < 0.6 ? 'wolf' : 'boar', CFG.ANIMALS.minDistTC);
  },

  /* A SPAWN SPOT MUST OPEN ONTO REAL GROUND (the operator's pocketed-cow
     report, seen more than once): a walkable tile sealed in a one- or
     two-tile grass pocket passes every per-tile check and strands the
     animal for the whole run — its own tile is passable, so the rescue
     slide never fires, and every wander path dies at the pocket wall.
     Flood a little room out from the spot before anything is allowed to
     live there. Bounded: stops the moment `need` tiles are proven. */
  wildRoom(x, y, need) {
    if (!Path.passable(x, y)) return false;
    const seen = new Set([x + ',' + y]), q = [[x, y]];
    let found = 1;
    while (q.length && found < need) {
      const [cx, cy] = q.shift();
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + ox, ny = cy + oy, k = nx + ',' + ny;
        if (seen.has(k) || !MapGen.onBoard(nx, ny)) continue;
        seen.add(k);
        if (!Path.passable(nx, ny) || Bld.at(nx, ny)) continue;
        found++; q.push([nx, ny]);
        if (found >= need) return true;
      }
    }
    return found >= need;
  },

  /* CFG.WILD_HOME: is (x, y) on either tribe's home ground, and does this
     tile lose its spawn there? A pure hash of the tile, never G.rand(). */
  homeThinned(x, y) {
    const H = CFG.WILD_HOME; if (!H) return false;
    let home = false;
    for (const o of ['P', 'A']) { const t = Bld.tcOf(o); if (t && Math.hypot(x - t.x - 0.5, y - t.y - 0.5) < H.r) { home = true; break; } }
    if (!home) return false;
    const h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0;
    return (h % 100) >= H.keep * 100;
  },

  spawnWild(kind, minDistTC) {
    this._thinSpot = null;
    const passive = kind === 'deer' || kind === 'cow';
    const tc = Bld.tcOf('P');
    const open = Path.borderReach();   // keep beasts from popping up inside sealed walls
    for (let tries = 0; tries < 40; tries++) {
      const x = (G.rand() * CFG.W) | 0, y = (G.rand() * CFG.H) | 0;
      const t = S.map.terrain[MapGen.idx(x, y)];
      if (t !== T.FOREST && !(passive && t === T.GRASS)) continue;
      if (Bld.at(x, y)) continue;
      if (tc && Math.hypot(x - tc.x, y - tc.y) < minDistTC) continue;
      // the home ground is thin on game (CFG.WILD_HOME) — decided here, applied at the
      // spawn, so every G.rand() draw of the search is exactly what it was
      const thin = this.homeThinned(x, y); this._thinSpot = thin ? { x, y } : null;
      /* THE TREELINE COUNTS AS THE OPEN COUNTRY (a real extinction): the
         sealed-walls gate asked the open net about the spawn tile ITSELF —
         but a predator spawns ON forest, forest is impassable, and the
         border flood never marks an impassable tile. Every wolf, boar and
         bear the daily roll ever granted was refused right here, and the
         wilds went quietly extinct. The beast now spawns ON THE NETTED
         NEIGHBOUR itself — padding out of the trees onto open ground the
         flood has provably reached — never inside the woods. (An earlier
         cut spawned in the trees and trusted the rescue slide to free it,
         but the slide is net-blind and scans north-rows-first: a seal
         tree on a walled town's south flank slid the predator INSIDE the
         walls. Adversarial review caught it before it shipped.) A pocket
         sealed inside walls still fails: none of its ground is in the
         net. */
      if (open && !open[MapGen.idx(x, y)]) {
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([ox, oy]) =>
          MapGen.inB(x + ox, y + oy) && open[MapGen.idx(x + ox, y + oy)] && !Bld.at(x + ox, y + oy));
        if (!nb) continue;
        return thin ? null : this.spawn(kind, 'W', x + nb[0], y + nb[1]);
      }
      /* NO NET TO ASK (borderReach is null on all-water margins — the
         island landforms): prove the ground the hard way instead of
         skipping the gate. The spot itself must be walkable with real
         room behind it, or — a forest candidate, impassable by
         definition — a treeline neighbour must be, and the beast pads
         out onto THAT, never into the woods. This closes the hole that
         dropped island cows into sealed grass pockets (and onto forest
         tiles outright), where they stood for the rest of the run. */
      if (!open) {
        if (this.wildRoom(x, y, 6)) return thin ? null : this.spawn(kind, 'W', x, y);
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([ox, oy]) =>
          MapGen.inB(x + ox, y + oy) && !Bld.at(x + ox, y + oy) && this.wildRoom(x + ox, y + oy, 6));
        if (!nb) continue;
        return thin ? null : this.spawn(kind, 'W', x + nb[0], y + nb[1]);
      }
      return thin ? null : this.spawn(kind, 'W', x, y);
    }
    return null;
  },

  // grazers arrive as a BAND, never as a single beast — a herd is the unit of
  // wildlife here, and grazeIdle's breathing needs company to breathe with
  /* GAME WITHIN REACH OF BOTH SEATS (tests/worked-ground.mjs). A Hunter's
     Lodge stands on ground where an animal fell, so a tribe that never sees a
     deer can never raise one. The world's ordinary herds wander wherever the
     roll puts them; this puts a band near each town on day one so both sides
     start with a hunt they could actually go and make. Seeded rng, so a seed's
     opening is still its own. */
  seedGameNear(x, y, n, keep) {
    // `keep` of the band is really put down (CFG.WILD_HOME); the search runs for
    // all `n`, so its G.rand() draws are exactly what they were
    const real = keep == null ? n : Math.max(1, Math.round(n * keep));
    let put = 0, made = 0;
    // one KIND per band — herds are kind-true now, and a mixed handful would
    // spend its first minute sorting itself into two tiny herds
    const kind = G.rand() < 0.5 ? 'deer' : 'cow';
    for (let tries = 0; tries < 60 && put < n; tries++) {
      const ax = Math.round(x + (G.rand() * 2 - 1) * 9), ay = Math.round(y + (G.rand() * 2 - 1) * 9);
      if (!MapGen.onBoard(ax, ay) || !Path.passable(ax, ay) || Bld.at(ax, ay)) continue;
      if (Math.hypot(ax - x, ay - y) < 4) continue;      // not milling on the doorstep
      // never seeded into a sealed pocket — this site checked ONLY the tile
      // itself, which is where the operator's stranded starting cows came from
      if (!this.wildRoom(ax, ay, 6)) continue;
      if (made < real) { this.spawn(kind, 'W', ax, ay); made++; }
      put++;
    }
    return made;
  },

  spawnHerd(kind, minDistTC) {
    const first = this.spawnWild(kind, minDistTC);
    // a herd thinned off the home ground still makes its draws (seeded streams stay put)
    const at = first || this._thinSpot;
    if (!at) return null;
    const mates = 2 + ((G.rand() * 3) | 0);              // 3–5 head all told
    const open = Path.borderReach();                     // no beast pops up inside a sealed town
    for (let i = 0; i < mates; i++) {
      if (this.count('W', u => this.isPassive(u)) >= CFG.PASSIVE_MAX) break;
      for (let tries = 0; tries < 12; tries++) {
        const x = Math.round(at.x + G.rand() * 5 - 2.5), y = Math.round(at.y + G.rand() * 5 - 2.5);
        if (!Path.passable(x, y) || Bld.at(x, y)) continue;
        if (open && !open[MapGen.idx(x, y)]) continue;
        // net gone (all-water margins): a mate can land in a pocket NEXT
        // to the herd, across a wall of trees — prove its own room too
        if (!open && !this.wildRoom(x, y, 4)) continue;
        if (first && !this.homeThinned(x, y)) this.spawn(kind, 'W', x, y);   // CFG.WILD_HOME
        break;
      }
    }
    return first;
  },
};
