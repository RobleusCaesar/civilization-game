/* THE CALM TRUCE — Calm starts at PEACE with the rival (tests own S.peace):
   neither tribe's units, hulls or towers auto-engage the other, the chief
   never postures for war (it expands and races for its own Wonder), and the
   player's FIRST attack order breaks the truce for good — after which Calm
   plays exactly as it always did. Barbarians and the wilds are outside the
   truce entirely.

   What this pins:
   1. S.peace: true on a fresh Calm run, false on every other mode; rides in
      the save; a pre-truce save backfills FALSE (whatever fighting was under
      way continues — the truce is a new-run promise).
   2. Combat.hostile is the single gate: no P<->A auto-acquisition and no
      tower fire in EITHER direction while the truce holds; barbarians stay
      hostile to both tribes.
   3. Every player attack-order path breaks the peace (unit taps and
      orderAttackBuilding both funnel to G.breakPeace), and the damage
      safety net catches anything that slips past the order sites.
   4. The chief at peace never chooses PUSH/PRESSURE, even on a read that
      would scream for it at war.
   5. The wonder race: the rival's bill is scaled (CFG.WONDER.aiCostFrac —
      its per-hand economy could never pay the player-scale 15k price), Calm
      pulls its gate earlier (MODES.calm.aiWonderDay), the site is revealed
      to the player the day ground is broken, and the #wonderWarn countdown
      banner holds the screen while the works rise.
   7. THE BANNER FITS (operator: "the wonder banner is cut off… Less words,
      make sure it fits in screen"): a few words, wholly on the glass from
      320px to 1280px, clear of the minimap and of every toast — it heads the
      toast column, and the toasts step down below it.
   8. TWO ROADS TO VICTORY (Screens.showVictoryPaths): the first Calm game
      opens on a modal — the rival's hall, this run's own monument with its
      price — once per device (and once a session where storage throws),
      only where the mode offers the Wonder, never on Moderate; it slows the
      world while it has the floor, is shown by _enterNow (never under the
      art plaque) and leaving the game removes it. The Wonder's build card is
      dressed as the goal: gold rim, a victory ribbon, a live "% saved" line,
      never ghosted like an unaffordable hut.
   9. THE RIVAL'S INTEL WAITS TO BE READ (Cards.announceRival, PX-10c):
      never posted while the Calm modal has the floor or the game is not on
      screen, posted once when it is, and dropped — never posted late — for
      another world or past its wait.
   (8 and 9 lived in the old tutorial's suite until it was retired, build 208.)

   Run after touching: Combat.hostile/hostileUnits, G.breakPeace, the attack
   order sites in ui.js/units.js, AI.choosePosture/maybeWonder/wonderWatch,
   Bld.effCost, UI.tickWonderWarn, CFG.MODES.calm, Screens.showVictoryPaths /
   victoryPathsDue / modalUp, UI.refreshMenu's wonder card,
   Cards.announceRival.

     node tests/calm-peace.mjs      # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 900, height: 700 } });
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
await p.goto('file://' + join(root, 'index.html'));
await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 20000 });

const out = await p.evaluate(() => {
  const res = {}, fails = [];
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  const fresh = (mode) => {
    G.newGame('cp-' + mode, mode, 'large');
    Screens._demo = false; Screens.show('playing'); S.paused = true;
    Combat.scanT = 0; Units.herdClock = 0;
    return Bld.tcOf('P');
  };

  // ---- 1. the flag itself ----
  fresh('calm');
  ck('aCalmRunStartsAtPeace', S.peace === true, '');
  fresh('moderate');
  ck('everyOtherModeStartsAtWar', S.peace === false, '');

  // ---- 2. the truce holds BOTH ways, and the wilds sign nothing ----
  {
    fresh('calm');
    S.units = [];
    const pa = Units.spawn('archer', 'P', 20, 20);
    const av = Units.spawn('villager', 'A', 21, 20);
    const aa = Units.spawn('archer', 'A', 24, 20);
    const pv = Units.spawn('villager', 'P', 25, 20);
    Combat.scanT = 0; Combat.acquire();
    ck('nobodyAutoAcquiresAcrossTheTruce',
      !pa.tUnit && !aa.tUnit,
      'P archer holds ' + (pa.tUnit || 'nothing') + ', A archer holds ' + (aa.tUnit || 'nothing'));
    ck('andTheTowersHoldTheirFireBothWays',
      Combat.hostileToBld({ owner: 'P' }, aa) === false &&
      Combat.hostileToBld({ owner: 'A' }, pa) === false,
      'hostileToBld is the tower-fire gate');
    const raider = Units.spawn('raider', 'R', 30, 20);
    raider.hostileTo = 'ALL';   // a wave band; a camp tender defaults to hunting 'P'
    ck('theWildsSignNothing',
      Combat.hostileUnits(pa, raider) === true && Combat.hostileUnits(aa, raider) === true &&
      Combat.hostileUnits(raider, pv) === true,
      'barbarians stay everyone\'s problem');
  }

  // ---- 2b. THE MILITIA LEAK (a real day-4 save): the rival's townsfolk
  //      militia read "player military near the hall" through a hand-rolled
  //      owner check that never asked hostileUnits — so a rider merely riding
  //      past the rival hall at peace raised the militia, the villagers
  //      stabbed it, and the damage net blamed the player for the war.
  //      townUnderSiege and the militia acquire now share Combat.militiaFoe,
  //      whose P case goes through the peace-gated hostile() funnel. ----
  {
    fresh('calm');
    const atc = Bld.tcOf('A');
    const cx = Bld.cx(atc), cy = Bld.cy(atc);
    S.units = S.units.filter(u => !(u.owner === 'A' && Units.isMilitary(u)));
    const rider = Units.spawn('rider', 'P', cx + 2, cy);
    const near = Units.spawn('villager', 'A', cx + 1, cy);
    ck('aVisitingRiderIsNotASiege', Combat.townUnderSiege() === false,
      'a soldier of a tribe we are not at war with is a visitor');
    Combat.scanT = 0; Combat.acquire();
    ck('andRaisesNoMilitia', !near.tUnit && !near.militia,
      'villager holds ' + (near.tUnit || 'nothing'));
    // the same ground at WAR: the militia rises exactly as before
    G.breakPeace();
    ck('atWarTheSameGroundIsASiege', Combat.townUnderSiege() === true, '');
    Combat.acquire();
    ck('andTheTownsfolkTakeUpArms', near.tUnit === rider.id && near.militia === true,
      'war behavior unchanged — four villagers can still drag down a lone attacker');
  }

  // ---- 2c. THE WILDS ARE CALM'S SWORD ARM (a QA day-110 save with zero
  //      barbarian contact): the pre-truce nerf sent a LONE soft raider for
  //      each of the first four waves, 39-56 days apart — one raider crossing
  //      an xlarge map dies to anything before the player ever sees it, and
  //      with the rival at peace that was a run with no combat at all. A calm
  //      wave must muster a real (if small) band, and the next must be weeks
  //      away, not months. ----
  {
    fresh('calm');
    const m = G.modeCfg();
    /* jumping straight to day 85 on a day-1 world trips the cradle-clock
       ease (BARB_EASE.slowStart) and stretches the very gap under test — so
       first make both towns what they would really be by then: established
       past minPeak, with hands alive. The ease must read a healthy world. */
    for (const o of ['P', 'A']) {
      const tc = Bld.tcOf(o);
      for (let i = 0; i < 8; i++) {
        const s = MapGen.findNear(tc.x + 3, tc.y + 3, 14, (x, y) => Bld.tileFree(x, y) && !Bld.at(x, y));
        if (s) Bld.place(o, 'house', s.x, s.y, { free: true, instant: true });
      }
    }
    G.notePeaks(); G._easeC = {};
    S.day = m.waveFirst; S.wave.next = S.day;
    if (G.barbEase('P') || G.barbEase('A')) ck('theEaseReadsAHealthyWorld', false, 'setup left a town eased');
    /* a band is its WARRIORS: one that comes by sea rides in its longboat's
       cargo, off S.units, so counting 'R' units read a seaborne band of
       three as the one hull carrying it (the 35% sea roll is seed luck) */
    const warriors = () => S.units.reduce((n, u) => n + (u.owner !== 'R' ? 0
      : Units.isNaval(u) ? ((u.cargo && u.cargo.length) || 0) : 1), 0);
    const before = warriors();
    Combat.maybeWave();
    const band = warriors() - before;
    ck('aCalmWaveIsABand', band >= 2, band + ' raider(s) mustered — one is invisible');
    ck('andTheNextIsWeeksAway', S.wave.next - S.day <= 40,
      'next wave in ' + (S.wave.next - S.day) + ' days');
    ck('butStillSofterThanModerate',
      (m.barbMult || 1) < 1 && (m.bandCap || 6) <= (CFG.MODES.moderate.bandCap || 6),
      'calm keeps its soft stats and small late-game cap');
  }

  // ---- 3. the first strike ends it, permanently and loudly ----
  {
    fresh('calm');
    S.units = [];
    const sword = Units.spawn('defender', 'P', 20, 20);
    const hut = Bld.list('A').find(x => x.key === 'tc');
    ck('theTruceHoldsUntilTheOrder', S.peace === true, '');
    Units.orderAttackBuilding(sword, hut);
    ck('theFirstStrikeEndsTheTruce', S.peace === false, '');
    ck('andItIsToldPlainly', S.log.some(l => /truce/i.test(l.msg)),
      'plain G.log at every difficulty — the player\'s own declaration');
    ck('andHostilityResumes', Combat.hostile('P', 'A') === true && Combat.hostile('A', 'P') === true, '');
    // save/load keeps the broken state — there is no walking it back
    G.loadJSON(G.saveJSON());
    ck('aBrokenTruceStaysBroken', S.peace === false, '');
  }

  // ---- 3b. the damage safety net (a path that skipped every order site) ----
  {
    fresh('calm');
    S.units = [];
    const pa = Units.spawn('archer', 'P', 20, 20);
    const av = Units.spawn('villager', 'A', 21, 20);
    Units.damage(av, 3, pa.id);
    ck('theDamageNetCatchesStrays', S.peace === false, 'any P<->A blood ends it');
  }

  // ---- 3c. a pre-truce save wakes at war ----
  {
    fresh('calm');
    const j = JSON.parse(G.saveJSON());
    delete j.peace;
    G.loadJSON(JSON.stringify(j));
    ck('aPreTruceSaveWakesAtWar', S.peace === false,
      'the truce is a new-run promise, never something a mid-war save wakes up inside');
    // …while a truce SAVED is a truce KEPT
    fresh('calm');
    G.loadJSON(G.saveJSON());
    ck('aSavedTruceIsAKeptTruce', S.peace === true, '');
  }

  // ---- 4. the chief never postures for war while the truce holds ----
  {
    fresh('calm');
    S.ai.read = Object.assign({}, S.ai.read, {
      sacked: false, underThreat: false, threat: 0,
      foeVuln: true, strikeWindow: true, myPower: 20, foePower: 2, powerRatio: 10,
      knownTC: { x: 5, y: 5, seen: S.day }, econEdge: 500,
    });
    S.ai.posture = null;
    const post = AI.choosePosture();
    ck('theChiefNeverPosturesForWar', post === 'EXPAND',
      'a read screaming PUSH still answers ' + post + ' while the truce holds');
  }

  // ---- 5. the wonder race ----
  {
    const frac = CFG.WONDER.aiCostFrac;
    const full = CFG.BUILDINGS.wonder.levels[0].cost;
    const eff = Bld.effCost('A', 'wonder');
    ck('theRivalsBillIsScaled',
      frac > 0 && frac < 1 && eff.wood === Math.round(full.wood * frac) &&
      eff.gold === Math.round(full.gold * frac) &&
      eff.food === 0 && eff.stone < eff.wood,
      'aiCostFrac ' + frac + ': ' + eff.wood + ' wood against the player\'s ' + full.wood +
      '; foodless (a live town EATS its food) and stone-light (the finite resource)');
    // the player's own price is Calm's (CFG.MODES.calm.wonderCost, build 283), never the rival's share of the table
    const own = Bld.effCost('P', 'wonder'), k = CFG.MODES.calm.wonderCost;
    ck('thePlayerPaysCalmsPriceNotTheRivals', ['food', 'wood', 'stone', 'gold'].every(g => own[g] === Math.round(full[g] * k[g])) && own.food > 0 && own.wood > eff.wood, JSON.stringify(own));

    fresh('calm');
    S.ai.res = { food: 99999, wood: 99999, stone: 99999, gold: 99999 };
    S.ai.acts = 99;
    // clear ground round the rival hall so plotWonder has a 3x3 to take
    const atc = Bld.tcOf('A');
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = atc.x + dx, y = atc.y + dy;
      if (MapGen.inB(x, y) && !Bld.at(x, y)) S.map.terrain[MapGen.idx(x, y)] = T.GRASS;
    }
    Bld._block = null;
    const gate = CFG.MODES.calm.aiWonderDay;
    ck('calmPullsTheGateEarlier', gate != null && gate < (CFG.WONDER.aiDay || 350), 'day ' + gate);
    S.day = gate - 1;
    ck('notADayBeforeTheGate', AI.maybeWonder() === false, '');
    S.day = gate;
    const laid = AI.maybeWonder();
    const w = Bld.list('A').find(x => x.key === 'wonder');
    ck('onTheDayTheGroundIsBroken', laid === true && !!w, '');
    ck('andTheSiteIsRevealedToThePlayer',
      !!w && !!S.map.explored[MapGen.idx(w.x, w.y)] &&
      !!(S.map.seenB && S.map.seenB[MapGen.idx(w.x, w.y)]),
      'Bld.place reveals the works the day the ground is broken');
    ck('andThePeaceHolds', S.peace === true, 'raising a monument is not an attack');
    // the countdown banner: pinned while the works rise, gone when they fall
    document.body.classList.add('ingame');
    UI.tickWonderWarn();
    const el = document.getElementById('wonderWarn');
    const shown = el && el.style.display !== 'none' && /\d+ days? left/.test(el.textContent);
    ck('theCountdownHoldsTheScreen', !!shown, el ? el.textContent : 'no #wonderWarn element');
    Bld.removeToRuin(w);
    UI.tickWonderWarn();
    ck('andRetiresWhenTheWorksFall', el.style.display === 'none', '');
  }

  // ---- 6. THE COLUMN AT PEACE (the retention pass, measured: 2 of 12 Calm
  //         sims had the rival's reconnaissance column — launched at day 102,
  //         no war, no anchor — reach the player's fields, stab the first
  //         villager it met, trip the damage net, and PUSH a town that had
  //         never lifted a spear) ----
  {
    fresh('calm');
    const ptc = Bld.tcOf('P'), atc = Bld.tcOf('A');
    // 6a. no hunt column launches at peace, however strong and blind the chief
    for (let i = 0; i < 8; i++) Units.spawn('defender', 'A', atc.x - 1, atc.y + 2 + (i % 4));
    S.ai.raidCd = 0; S.day = 120; S.ai.acts = 9; S.ai.read = S.ai.read || {}; S.ai.read.anchor = null; S.ai.knownB = {};
    try { AI.daily(); } catch (e) { /* a one-day probe: the launch gate is what we measure */ }
    const hunting = S.units.filter(u => u.owner === 'A' && u.task && u.task.type === 'raid' && u.raidLane === 'hunt').length;
    ck('noReconnaissanceColumnMarchesAtPeace', S.peace === true && hunting === 0, hunting + ' hunters out, peace ' + S.peace);
    // 6b. a raid-tasked column standing beside a player villager at peace picks
    //     NOBODY and walks home — the soft-target picks ask the funnel now
    const raider = Units.spawn('defender', 'A', ptc.x + 4, ptc.y + 1);
    raider.task = { type: 'raid' }; raider.raidLane = 'hunt'; raider.raidObj = { type: 'tc', x: ptc.x, y: ptc.y };
    const vil = Units.spawn('villager', 'P', ptc.x + 5, ptc.y + 1);
    Combat.aiRaidSeek(raider);
    ck('theColumnAtPeaceSeeksNothing', !raider.tUnit && !raider.tBld && !!(raider.task && raider.task.type === 'move'),
      'tUnit ' + raider.tUnit + ' tBld ' + raider.tBld + ' task ' + JSON.stringify(raider.task));
    ck('andTheTruceStillHolds', S.peace === true, '');
    // 6c. the two picks that read `o.owner === 'P'` by hand ask hostileUnits now
    const seekSrc = Combat.aiRaidSeek.toString();
    ck('theSoftPicksAskTheFunnel', !/o\.owner === 'P' && Units\.is(Sapper|Villager)\(o\)/.test(seekSrc) &&
      /this\.hostileUnits\(u, o\) && Units\.isSapper\(o\)/.test(seekSrc) && /this\.hostileUnits\(u, o\) && Units\.isVillager\(o\)/.test(seekSrc), '');
    Units.despawn(raider); Units.despawn(vil);
    // 6d. …and at WAR the same column takes the villager exactly as before
    fresh('moderate');
    const ptc2 = Bld.tcOf('P');
    const r2 = Units.spawn('defender', 'A', ptc2.x + 4, ptc2.y + 1);
    r2.task = { type: 'raid' }; r2.raidLane = 'main'; r2.raidObj = { type: 'tc', x: ptc2.x, y: ptc2.y };
    const v2 = Units.spawn('villager', 'P', ptc2.x + 5, ptc2.y + 1);
    Combat.aiRaidSeek(r2);
    ck('atWarTheColumnStillTakesTheVillager', r2.tUnit === v2.id, 'tUnit ' + r2.tUnit + ' vs ' + v2.id);
  }
  return { res, fails };
});

// ---- 7. THE BANNER FITS, at every width a player brings ----
const ck = (n, ok, i) => { out.res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) out.fails.push(n); };
for (const [w, h] of [[320, 640], [390, 844], [430, 932], [844, 390], [1280, 800]]) {
  await p.setViewportSize({ width: w, height: h });
  const r = await p.evaluate(async () => {
    G.newGame('cp-banner', 'calm', 'large');
    Screens._demo = false; Screens.show('playing'); S.paused = true;
    const atc = Bld.tcOf('A');
    const wk = Bld.place('A', 'wonder', atc.x + 3, atc.y - 1, { free: true, noAutoAssign: true });
    wk.construction = 37;
    document.body.classList.add('ingame');
    UI._toastAt = {};
    for (const m of ['A war band gathers to the north', 'Your scouts sighted a rival camp', 'The rival hall rises a storey'])
      UI.toast(m, 'note');
    UI.tickWonderWarn();
    await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
    UI.tickWonderWarn();
    await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
    const el = document.getElementById('wonderWarn');
    const box = (e) => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; };
    const mini = document.getElementById('miniWrap');
    const toasts = [...document.querySelectorAll('#toasts .toast')].map(box).filter(q => q.w > 0 && q.h > 0);
    const out = {
      text: el.textContent, shown: getComputedStyle(el).display !== 'none', b: box(el),
      vw: innerWidth, vh: innerHeight,
      mini: mini && getComputedStyle(mini).display !== 'none' ? box(mini) : null,
      toasts, lh: parseFloat(getComputedStyle(el).lineHeight) || 16,
    };
    Bld.removeToRuin(wk, true); UI.tickWonderWarn();
    out.after = getComputedStyle(document.body).getPropertyValue('--ww-h').trim();
    return out;
  });
  const hit = (a, c) => a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
  const tag = w + 'x' + h;
  ck('theBannerSaysItInAFewWords@' + tag, r.shown && /^🏛️ Rival's Wonder: \d+ days? left$/.test(r.text) && r.text.split(/\s+/).length <= 6, JSON.stringify(r.text));
  ck('theBannerIsWhollyOnTheGlass@' + tag, r.b.l >= 0 && r.b.r <= r.vw && r.b.t >= 0 && r.b.b <= r.vh,
    `left ${r.b.l.toFixed(1)}, right ${r.b.r.toFixed(1)} of ${r.vw}`);
  ck('theBannerNeverWrapsPastTwoLines@' + tag, r.b.h <= 2 * r.lh + 16, r.b.h.toFixed(1) + 'px tall');
  ck('theBannerClearsTheMinimap@' + tag, !r.mini || !hit(r.b, r.mini), JSON.stringify(r.mini));
  ck('andEveryToastStepsBelowIt@' + tag, r.toasts.length >= 3 && r.toasts.every(t => !hit(r.b, t) && t.t >= r.b.b - 0.5),
    r.toasts.length + ' toasts; first at ' + (r.toasts[0] && r.toasts[0].t.toFixed(1)) + ' under a banner ending ' + r.b.b.toFixed(1));
  ck('andTheyComeBackUpWhenItGoes@' + tag, r.after === '0px', r.after);
}

// ---- 8 + 9. the first Calm game's two roads, and the rival's intel that waits ----
await p.setViewportSize({ width: 390, height: 844 });
const vp = await p.evaluate(async () => {
  const res = {}, fails = [];
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  const fresh = (seed, mode) => {
    G.newGame(seed, mode || 'calm', 'medium');
    Screens._demo = false; Screens.show('playing'); S.paused = true;
    Combat.scanT = 0; Units.herdClock = 0;
  };
  const wipeSeen = () => { try { localStorage.removeItem('neo-victory-seen'); } catch (e) {} };

  // ---- 8. two roads to victory: the Calm modal and the Wonder card ----
  {
    wipeSeen();
    fresh('122', 'moderate');
    ck('noModalOnModerate', Screens.victoryPathsDue() === false && !UI.wonderOffered(), String(UI.wonderOffered()));
    fresh('123', 'calm');
    ck('theFirstCalmGameIsDueAModal', Screens.victoryPathsDue() === true, '');
    const modal = Screens.showVictoryPaths();
    ck('theModalStands', !!document.getElementById('victoryModal') && Screens.modalUp(), '');
    const txt = modal.textContent;
    const wcost = Bld.effCost('P', 'wonder');   // what THIS player pays (Calm's own price)
    ck('itNamesBothRoads', /Town Center/.test(txt) && txt.includes(CFG.BUILDINGS.wonder.name) && txt.includes(String(wcost.wood)) && txt.includes(String(wcost.gold)),
      txt.slice(0, 200));
    const painted = (cv) => { try { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; } catch (e) { return -1; } };
    const arts = Array.from(modal.querySelectorAll('canvas.vpArt'));
    ck('bothRoadsAreDrawn', arts.length === 2 && arts.every(c => painted(c) > 200), arts.map(painted).join('/'));
    ck('itIsStampedSeenWhenShown', localStorage.getItem('neo-victory-seen') === '1', String(localStorage.getItem('neo-victory-seen')));
    ck('andNeverDealtTwice', Screens.victoryPathsDue() === false, '');
    document.getElementById('vpGotIt').click();
    ck('gotItTakesItDown', !Screens.modalUp() && Screens._modalUp === false, '');
    // leaving the game removes it
    wipeSeen();
    Screens.showVictoryPaths();
    Screens.show('paused');
    ck('leavingTheGameRemovesIt', !Screens.modalUp() && Screens._modalUp === false, '');
    Screens.show('playing'); S.paused = true;
    // it is SHOWN by _enterNow (deferred from draftTap), never under the art plaque
    wipeSeen();
    Screens._victoryPathsPending = true;
    G._freshRun = false; Screens._enterNow();
    ck('theModalIsShownWhenTheWorldIs', Screens.modalUp() && Screens._victoryPathsPending === false, '');
    ck('andItSlowsTheWorldWhileItHasTheFloor', Screens._modalUp === true && Screens.MODAL_SLOW > 0 && Screens.MODAL_SLOW < 1 &&
      /Screens\._modalUp/.test(G.frame.toString()) && /MODAL_SLOW/.test(G.frame.toString()), 'MODAL_SLOW ' + Screens.MODAL_SLOW);
    // the price wraps between its pairs; nothing overflows the card at phone width
    {
      const card = document.querySelector('#victoryModal .vpCard'), price = document.querySelector('#victoryModal .vpPrice');
      ck('thePriceWrapsInsideTheCard', !!card && !!price && getComputedStyle(price).whiteSpace !== 'nowrap' && card.scrollWidth <= card.clientWidth + 1,
        card ? card.scrollWidth + '/' + card.clientWidth + ' ' + (price && getComputedStyle(price).whiteSpace) : 'no card');
    }
    // THE WORK IS SHARED, SAID (operator, build 283): the 45 days are one builder's
    {
      const t = document.querySelector('#victoryModal .vpRoads').textContent, dy = CFG.BUILDINGS.wonder.levels[0].time;
      ck('theModalSaysTheWorkIsShared', t.includes('Its ' + dy + ' days of work are shared: ten builders need about ' + Math.ceil(dy / 10)), t.slice(-210));
      ck('andAsksCalmsOwnPrice', ['3600', '2800', '1050'].every(n => document.querySelector('#victoryModal .vpPrice').textContent.replace(/[^0-9 ]/g, ' ').split(/ +/).includes(n)), document.querySelector('#victoryModal .vpPrice').textContent);
    }
    document.getElementById('vpGotIt').click();
    S.paused = true;
    // THE MEMORY HAS A FALLBACK: a storage that THROWS still shows it once a
    // session (never every game), and the games-founded count still steps
    {
      const gi = Storage.prototype.getItem, si = Storage.prototype.setItem, ri = Storage.prototype.removeItem;
      Storage.prototype.getItem = Storage.prototype.setItem = Storage.prototype.removeItem = function () { throw new Error('storage blocked'); };
      Screens._mem = {};
      try {
        fresh('125', 'calm');
        const due = Screens.victoryPathsDue();
        Screens.showVictoryPaths(); Screens.hideVictoryPaths();
        const once = Screens.victoryPathsDue() === false && Screens._mem['neo-victory-seen'] === '1';
        const n0 = Screens.gamesFounded(); Screens.noteGameFounded();
        const steps = Screens.gamesFounded() === n0 + 1;
        ck('aBlockedStorageStillShowsItOnceASession', due && once && steps, JSON.stringify({ due, once, steps }));
      } finally { Storage.prototype.getItem = gi; Storage.prototype.setItem = si; Storage.prototype.removeItem = ri; Screens._mem = {}; }
    }
    // the Wonder card reads as the goal
    fresh('126', 'calm');
    UI.refreshMenu();
    const wb = document.querySelector('.bbtn[data-key="wonder"]');
    ck('theWonderCardIsDressedAsTheGoal', !!wb && wb.classList.contains('wonder') && !!wb.querySelector('.bwin') && !!wb.querySelector('.bprog') && wb.style.display !== 'none',
      wb ? wb.className + ' ' + wb.style.display : 'no card');
    const prog = () => wb.querySelector('.bprog').textContent;
    ck('itSaysHowFarTheTownHasSaved', /^\d+% saved$/.test(prog()), prog());
    ck('andIsNeverGhostedLikeAHut', parseFloat(getComputedStyle(wb).opacity) >= 0.8, getComputedStyle(wb).opacity);
    for (const k in wcost) S.res[k] = wcost[k];
    UI.refreshMenu();
    ck('paidInFullItSaysReady', prog() === 'Ready to raise', prog());
    S.res.wood = Math.floor(wcost.wood / 2);
    UI.refreshMenu();
    ck('theScarcestPileSetsTheFigure', prog() === '50% saved', prog());
    // ground broken: the goods are spent, so the card reports the works, not "0% saved"
    {
      const tc = Bld.tcOf('P'); let site = null;
      for (let r = 3; r <= 12 && !site; r++) for (let dy = -r; dy <= r && !site; dy++) for (let dx = -r; dx <= r && !site; dx++) {
        const x = (tc.x + dx) | 0, y = (tc.y + dy) | 0;
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !MapGen.onBoard(x, y)) continue;
        const c = Bld.canPlace('P', 'wonder', x, y, { noCost: true, noSeal: true });
        if (c && c.ok) site = Bld.place('P', 'wonder', x, y, { free: true });
      }
      UI.refreshMenu();
      /* THE RIVAL IS NOT COMING WHILE THE PEACE HOLDS (build 284): the chief may
         not march on a Wonder under the truce, so the line is said only at war */
      {
        const said = () => S.log.filter(l => /the rival is coming/.test(l.msg)).length;
        const quiet = !!site && S.peace === true && said() === 0;
        S.peace = false;
        const w2 = site && Bld.place('P', 'wonder', site.x, site.y, { free: true });
        const loud = said() === 1;
        if (w2) S.buildings = S.buildings.filter(q => q !== w2);
        S.peace = true; Bld._block = null;
        ck('underTheTruceNobodyIsSaidToBeComing', quiet, JSON.stringify({ peace: S.peace, quiet }));
        ck('andAtWarItIsStillSaid', loud, said());
      }
      ck('onceGroundIsBrokenTheCardReportsTheWorks', !!site && /^Rising — \d+ days$/.test(prog()), site ? prog() : 'no site could be laid');
      /* …by the hands on it: five builders make a fifth of the days, on the card
         and on the panel, and the days are the sim's own (five hands standing at
         the works take five days' work off it in a day) */
      if (site) {
        const crew = k => { for (const u of S.units) if (u.task && u.task.type === 'build' && u.task.id === site.id) u.task = null; const v = []; while (v.length < k) v.push(Units.spawn('villager', 'P', site.x + 1, site.y + 1)); for (const u of v) u.task = { type: 'build', id: site.id }; };
        UI.select('bld', site.id);
        const v0 = () => S.units.find(u => u.task && u.task.type === 'build' && u.task.id === site.id);
        const say = k => { site.construction = 45; crew(k); UI.refreshMenu(); const btn = document.createElement('div'); btn.innerHTML = UI.cancelWorkButton(site); return { card: prog(), sub: UI.panelSub().replace(/<[^>]*>/g, ''), left: btn.querySelector('.cwLeft').textContent, line: k ? Units.workReport(v0()).left : 0 }; };
        const none = say(0), one = say(1), five = say(5);
        const c0 = site.construction, step = 0.05; for (let i = 0; i < CFG.DAY_MS / 1000 / step; i++) Units.update(step);
        const did = c0 - site.construction;
        ck('theCardCountsTheHandsOnIt', none.card === 'Rising — 45 days' && one.card === 'Rising — 45 days' && five.card === 'Rising — 9 days', [none, one, five].map(q => q.card).join(' | '));
        ck('thePanelSaysTheWorkIsShared', /45d of work left \(awaiting builder\)\. Builders share it: ten finish it in 5 days$/.test(none.sub) &&
          /45d of work left\. Builders share it: ten finish it in 5 days$/.test(one.sub) &&
          /45d of work left, shared by 5 builders: about 9 days$/.test(five.sub), [none, one, five].map(q => q.sub).join(' | '));
        ck('andTheCancelButtonAndTheBuildersOwnLineAgree', none.left === '45d' && one.left === '45d' && five.left === '9d' && Math.abs(five.line - 9) < 0.01, [none, one, five].map(q => q.left + '/' + q.line).join(' | '));
        ck('andFiveDoReallyDoFiveDaysInOne', Math.abs(did - 5) < 0.1, did.toFixed(2) + ' days of work in a day');
        /* THE WONDER KEEPS ITS SEND BUILDER (build 284): one hand at the works
           and the button still stands, each tap adds an idle villager, and with
           none idle it refuses in words and queues nothing (the queue mans only
           works nobody is on); an ordinary site's button still goes with the first */
        {
          site.construction = 45; crew(1);
          for (const u of S.units) if (u.owner === 'P' && Units.isVillager(u) && !(u.task && u.task.id === site.id)) u.task = { type: 'work', id: -1 };
          const idle = Units.spawn('villager', 'P', site.x + 1, site.y + 1); idle.task = null; idle.path = null;
          const btn = () => { UI.renderPanel(); return document.querySelector('#panel [data-act="sendworker"]'); };
          const b1 = btn(); if (b1) b1.click();
          const added = Bld.buildersOn(site), b2 = btn();
          UI._toastAt = {}; document.getElementById('toasts').innerHTML = '';
          if (b2) b2.click();
          const said = document.getElementById('toasts').textContent, q = Bld.queued(site);
          ck('theWonderKeepsItsSendBuilder', !!b1 && !!b2 && added === 2 && Bld.buildersOn(site) === 2, JSON.stringify({ b1: !!b1, b2: !!b2, added, now: Bld.buildersOn(site) }));
          ck('andWithNobodyIdleItSaysSoAndQueuesNothing', /No idle villager/.test(said) && !q, JSON.stringify({ said, q }));
          let hut = null; const tc = Bld.tcOf('P');
          for (let r = 2; r <= 9 && !hut; r++) for (let dy = -r; dy <= r && !hut; dy++) for (let dx = -r; dx <= r && !hut; dx++) {
            const x = (tc.x + dx) | 0, y = (tc.y + dy) | 0;
            if (MapGen.onBoard(x, y) && Bld.canPlace('P', 'house', x, y, { noCost: true, noSeal: true }).ok) hut = Bld.place('P', 'house', x, y, { free: true });
          }
          if (hut) { S.units.forEach(u => { if (u.task && u.task.id === hut.id) u.task = null; }); UI.select('bld', hut.id); }
          const h0 = hut && !!btn(); if (hut) idle.task = { type: 'build', id: hut.id };
          ck('butAnOrdinarySitesGoesWithTheFirst', !!hut && h0 && !btn(), JSON.stringify({ hut: !!hut, h0 }));
          UI.select('bld', site.id);
        }
        crew(0);
      }
      if (site) { site.construction = 0; UI.refreshMenu(); }
      ck('andRaisedOnceItStands', !!site && prog() === 'Raised', prog());
    }
    wipeSeen();
  }

  // ---- 9. the rival's intel waits for a screen that can show it (PX-10c) ----
  {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    // a post is waited for as a CONDITION, bounded (the post polls every 250ms
    // and a loaded runner can stretch that past any fixed sleep); an absence
    // is still read after a fixed beat
    const until = async (f, ms) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await sleep(50); };
    const box = document.getElementById('toasts');
    const intel = () => [...box.querySelectorAll('.toast')].filter(el => /Rival origin|Scouts whisper/.test(el.textContent)).length;
    const logged = () => S.log.filter(l => /Rival origin|Scouts whisper/.test(l.msg)).length;
    const wipe = () => { box.innerHTML = ''; UI._toastAt = {}; };
    // the first Calm game opens on the modal — the intel waits it out, then posts once
    {
      wipeSeen(); fresh('200', 'calm'); wipe();
      Screens.showVictoryPaths();
      Cards.announceRival();
      const under = intel();
      await sleep(700);
      const stillUnder = intel();
      document.getElementById('vpGotIt').click();
      await until(() => intel() >= 2, 5000);
      const after = intel(), afterLog = logged();
      await sleep(700);
      ck('theRivalsIntelWaitsForTheModalToGo', under === 0 && stillUnder === 0 && after === 2 && afterLog === 2 && intel() === 2 && logged() === 2,
        JSON.stringify({ under, stillUnder, after, afterLog, later: intel(), laterLog: logged() }));
    }
    // …and never under a shell screen: it waits for the game itself
    {
      wipeSeen(); fresh('202', 'calm'); wipe();
      Screens.show('paused');
      Cards.announceRival();
      const hidden = intel();
      Screens.show('playing'); S.paused = true;
      await until(() => intel() >= 2, 5000);
      ck('itWaitsForTheGameToBeOnScreen', hidden === 0 && intel() === 2, JSON.stringify({ hidden, after: intel() }));
    }
    // …it is this world's news alone: another world taking the glass drops it
    {
      wipeSeen(); fresh('203', 'calm'); wipe();
      Screens.showVictoryPaths();
      Cards.announceRival();
      Screens.hideVictoryPaths();
      fresh('204', 'calm'); wipe();
      await sleep(700);
      ck('anotherWorldNeverWearsIt', intel() === 0 && logged() === 0, JSON.stringify({ toasts: intel(), log: logged() }));
    }
    // …and too late is never: past its wait it is dropped, not posted into a column nobody reads
    {
      const was = Cards.INTEL_WAIT_MS;
      Cards.INTEL_WAIT_MS = 300;
      try {
        wipeSeen(); fresh('205', 'calm'); wipe();
        Screens.showVictoryPaths();
        Cards.announceRival();
        await sleep(800);
        Screens.hideVictoryPaths();
        await sleep(700);
        ck('pastItsWaitTheIntelIsDropped', intel() === 0 && logged() === 0, JSON.stringify({ toasts: intel(), log: logged() }));
      } finally { Cards.INTEL_WAIT_MS = was; }
    }
    Screens.hideVictoryPaths();
    wipe(); wipeSeen();
  }
  return { res, fails };
});
Object.assign(out.res, vp.res); out.fails.push(...vp.fails);

console.log(JSON.stringify(out.res, null, 1));
console.log(out.fails.length ? 'FAILURES: ' + out.fails.join(', ') : 'ALL CALM-PEACE CHECKS PASS');
console.log('errors:', JSON.stringify(errors.slice(0, 4)));
await b.close();
process.exit(out.fails.length || errors.length ? 1 : 0);
