/* NOTHING IS SHOT OVER A MOUNTAIN (Combat.ridgeClear / shotClear / shotClearBld / shotStep —
   operator, build 290, archers on a plateau's tower striking men behind a range: "I don't
   think the game sees the mountain as something in the way, but it the world it should be.
   Archers, siege, horse archers etc. shouldn't be able to shoot over mountains").

     1. THE LINE     rock between two men closes it, both ways and on the diagonal; a clipped
        corner does not, nor rock beside it, nor a blade's reach round the end of it.
     2. EVERY SHOOTER   each ranged kind of either tribe, at a man and at works, across a ridge
        it cannot get round: not a scratch — and the same shot with the ridge gone lands. The
        rival's tower, a War Camp and a bow on the player's own tower alike.
     3. HE GOES ROUND   an ordered bow (and an engine sent at works) walks to clear ground and
        shoots from there; no shot of the fight ever crosses the rock.
     4. OR SAYS WHY   a mark only a shot over the mountain could reach: the player's order ends
        in words; one with clear ground somewhere is shot from there, though no road leads to it.
     5. A BLADE NEVER ASKS   his mark behind the rock is still his.

   The ground is laid by hand on a flat world, so no seed decides what is measured.

     node tests/ridge-shots.mjs      # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 430, height: 880 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('file://' + join(root, 'index.html') + '?prologue=0', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => typeof G !== 'undefined' && typeof Screens !== 'undefined' && Screens.current === 'title', null, { timeout: 60000, polling: 100 });

const out = await p.evaluate(() => {
  const res = {}, fails = [], J = JSON.stringify;
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  let sd = 11; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  Screens._demo = null; G.newGame('ridge-shots', 'moderate', 'medium'); Screens.current = 'playing';
  S.peace = false; S.paused = true; AI.daily = () => {}; AI.glance = () => {};
  const W = CFG.W, X0 = 8, Y0 = 8, NX = 24, NY = 18, RX = 20;
  S.units.length = 0; S.corpses = []; if (S.relic) S.relic = null; S.relic2 = null;
  S.buildings = S.buildings.filter(o => o.key === 'tc');
  // the halls out of the way, so nothing here is measured against them
  const halls = S.buildings.slice(); halls.forEach((h, i) => { h.x = 2 + i * 4; h.y = 2; });
  const lay = (f) => {
    for (let y = Y0; y < Y0 + NY; y++) for (let x = X0; x < X0 + NX; x++) { const i = y * W + x; S.map.terrain[i] = S.map.seenTerrain[i] = f(x, y); S.map.resAmount[i] = 0; }
    Bld._block = null; Bld.rebuildBlock();
  };
  S.map.elev = null; S.map.tiered = false;
  // the arena is ringed with water, so there is no way out of it and no way round but the one it lays
  const rim = (x, y) => x === X0 || y === Y0 || x === X0 + NX - 1 || y === Y0 + NY - 1;
  const ridge = (x, y) => rim(x, y) ? T.WATER : x === RX ? T.MOUNTAIN : T.GRASS;
  const open = (x, y) => rim(x, y) ? T.WATER : T.GRASS;
  const gap = (x, y) => rim(x, y) ? T.WATER : x === RX && y < Y0 + NY - 4 ? T.MOUNTAIN : T.GRASS;
  G.freeVis = true; G.updateVisibility();
  const U = CFG.UNITS, cy = Y0 + 7;

  /* ---- 1. THE LINE ---- */
  lay(ridge);
  const L = (ax, ay, bx, by) => Combat.ridgeClear(ax, ay, bx, by);
  ck('rockBetweenThemClosesTheLineBothWays', !L(RX - 2.5, cy + .5, RX + 3.5, cy + .5) && !L(RX + 3.5, cy + .5, RX - 2.5, cy + .5) && !L(RX - 2, cy, RX + 3, cy + 4), '');
  ck('andRockBesideItDoesNot', L(RX - .5, cy + .5, RX - .5, cy + 6.5) && L(RX + 1.2, cy, RX + 4, cy + 3), '');
  lay((x, y) => rim(x, y) ? T.WATER : x === RX && y === cy ? T.MOUNTAIN : T.GRASS);
  ck('aClippedCornerIsAShot', L(RX - 1.5, cy - .2, RX + 2.5, cy + .2 - .3) && L(RX - 1, cy + .8, RX + .8, cy - 1) , 'a lone crag');
  ck('andTwoMenRoundTheEndOfItFight', L(RX - .1, cy + .2, RX + .5, cy - .5), '');
  lay((x, y) => rim(x, y) ? T.WATER : x + y === RX + cy ? T.MOUNTAIN : T.GRASS);
  let leak = 0, asked = 0;
  for (let k = 0; k < 60; k++) for (const s of [-1.6, 0, 1.6]) { const t = k / 10 - 3, mx = RX + .5 + t, my = cy + .5 - t; asked++; if (L(mx - 2.5 - s, my - 2.5 + s, mx + 2.5 + s, my + 2.5 - s)) leak++; }
  ck('aDiagonalRangeHasNoPinholes', leak === 0, `${leak} of ${asked} shots across it got through`);

  /* ---- 2. EVERY SHOOTER ---- */
  const g0 = G.rand; G.rand = () => 0.99;
  const mk = (k, o, x, y) => { const u = Units.spawn(k, o, x | 0, y | 0); u.x = x; u.y = y; u.task = null; u.path = null; u.tUnit = 0; u.tBld = 0; u.anchor = { x, y }; return u; };
  const wipe = () => { S.units.length = 0; S.buildings = halls.slice(); Bld._block = null; Bld.rebuildBlock(); Combat.shots.length = 0; Combat.projectiles.length = 0; R.floats.length = 0; };
  let crossed = 0, loosed = 0;
  const push0 = Combat.shots.push;
  Combat.shots.push = function (s) { loosed++; if (!Combat.ridgeClear(s.x1, s.y1 + .3, s.x2, s.y2)) crossed++; return push0.call(this, s); };
  const launch0 = Combat.launch;
  Combat.launch = function (u, x, y, ...a) { loosed++; if (!Combat.ridgeClear(u.x, u.y, x, y)) crossed++; return launch0.call(this, u, x, y, ...a); };
  const run = (s) => { for (let i = 0; i < s * 10; i++) { Units.update(.1); Combat.update(.1); } };
  const kinds = Object.keys(U).filter(k => U[k].rng && U[k].atk > 0);
  const fire = (kind, own, bld, ground) => {
    wipe(); lay(ground);
    const foe = own === 'P' ? 'A' : 'P', nav = !!U[kind].naval, x = RX - .5;
    const u = mk(kind, own, x, cy + .5);
    if (nav) { const i = cy * W + (x | 0); S.map.terrain[i] = T.WATER; u.speed = 0; }
    u.speed = 0;                                     // the shot from HERE is what is measured
    let t;
    if (bld) { t = Bld.place(foe, 'house', RX + 1, cy, { free: true, instant: true }); u.tBld = t.id; u.task = { type: 'attackBld' }; }
    else { t = mk('villager', foe, RX + 1.6, cy + .5); t.speed = 0; t.hp = t.maxhp = 5000; u.tUnit = t.id; u.task = { type: 'attack', on: t.id }; }
    if (bld) t.hp = t.maxhp = 50000;
    const h = t.hp; run(7); return h - t.hp;
  };
  const over = [], dumb = [];
  for (const k of kinds) for (const o of ['P', 'A']) for (const w of [false, true]) {
    const a = fire(k, o, w, ridge), c = fire(k, o, w, open);
    if (a !== 0) over.push(k + o + (w ? ' at works' : ''));
    if (!(c > 0)) dumb.push(k + o + (w ? ' at works' : ''));
  }
  ck('noShooterOfEitherTribeStrikesOverARidge', over.length === 0, `${kinds.length} kinds; ${over.join(', ') || 'none got through'}`);
  ck('andWithTheRidgeGoneEveryOneLands', dumb.length === 0, dumb.join(', ') || kinds.join(' '));
  const works = (key, own, ground) => {
    wipe(); lay(ground);
    const t = Bld.place(own, key, RX - (key === 'tower' ? 1 : 2), cy, { free: true, instant: true });
    const v = mk('villager', own === 'P' ? 'A' : 'P', RX + 1.6, cy + .5); v.speed = 0; v.hp = v.maxhp = 5000;
    run(5); return 5000 - v.hp;
  };
  const wk = { towerR: works('tower', 'A', ridge), towerO: works('tower', 'A', open), campR: works('warcamp', 'P', ridge), campO: works('warcamp', 'P', open) };
  ck('norATowerOrAWarCamp', wk.towerR === 0 && wk.campR === 0 && wk.towerO > 0 && wk.campO > 0, J(wk));
  const perch = (ground, order) => {
    wipe(); lay(ground);
    const t = Bld.place('P', 'tower', RX - 2, cy, { free: true, instant: true });
    const a = mk('archer', 'P', RX - 1.5, cy + .5); a.perch = t.id; a.perchSlot = 0;
    const v = mk('defender', 'A', RX + 2.5, cy + .5); v.speed = 0; v.hp = v.maxhp = 5000;
    if (order) { a.tUnit = v.id; a.task = { type: 'attack', on: v.id }; }
    let marked = 0; for (let i = 0; i < 50; i++) { Units.update(.1); Combat.update(.1); if (a.tUnit) marked++; }
    return { hurt: 5000 - v.hp, marked, up: a.perch === t.id };
  };
  const pr = perch(ridge), po = perch(open), pd = perch(ridge, true);
  ck('norABowOnATowerWhoStaysAndMarksNobodyBehindIt', pr.hurt === 0 && pr.marked === 0 && pr.up && po.hurt > 0, J({ ridge: pr, open: po }));
  ck('andAnOrderAcrossItTakesTheStairsDown', pd.hurt === 0 && !pd.up, J(pd));

  /* ---- 3. HE GOES ROUND ---- */
  crossed = loosed = 0;
  const round = {};
  for (const k of ['archer', 'horsearcher', 'catapult', 'ballista']) {
    wipe(); lay(gap);
    const u = mk(k, 'P', RX - 1.5, cy + .5); let t;
    if (k === 'catapult') { t = Bld.place('A', 'house', RX + 2, cy, { free: true, instant: true }); t.hp = t.maxhp = 50000; Units.orderAttackBuilding(u, t); }
    else { t = mk('villager', 'A', RX + 2.5, cy + .5); t.speed = 0; t.hp = t.maxhp = 5000; u.tUnit = t.id; u.task = { type: 'attack', on: t.id }; }
    const h = t.hp; run(k === 'archer' || k === 'horsearcher' ? 14 : 26); round[k] = Math.round(h - t.hp);
  }
  ck('anOrderedShooterWalksRoundAndShoots', Object.values(round).every(v => v > 0), J(round));
  ck('andNoShotOfItCrossedTheRock', loosed > 8 && crossed === 0, `${crossed} of ${loosed} shots`);

  /* ---- 4. OR SAYS WHY ---- */
  const said = []; const log0 = G.log; G.log = function (m, ...a) { said.push(m); return log0.call(this, m, ...a); };
  wipe(); lay(ridge);
  let u = mk('archer', 'P', RX - 1.5, cy + .5), t = mk('villager', 'A', RX + 1.5, cy + .5); t.speed = 0; t.hp = t.maxhp = 5000;
  u.tUnit = t.id; u.task = { type: 'attack', on: t.id }; run(6);
  ck('aMarkOnlyTheMountainHidesIsGivenUpInWords', !u.tUnit && !u.task && t.hp === 5000 && said.filter(m => /mountain/i.test(m)).length === 1, J(said.slice(-3)));
  said.length = 0; wipe(); lay(ridge);
  u = mk('catapult', 'P', RX - 1.5, cy + .5); t = Bld.place('A', 'house', RX + 2, cy, { free: true, instant: true }); const hb = t.hp;
  Units.orderAttackBuilding(u, t); run(10);
  ck('andSoAreWorks', !u.tBld && t.hp === hb && said.filter(m => /mountain/i.test(m)).length === 1, J(said.slice(-3)));
  G.log = log0;
  // an island of a mark: no road to it at all, the near bank straight across from it behind the rock, clear bank further down
  crossed = loosed = 0;
  const strait = (x, y) => rim(x, y) || x === RX + 1 || x === RX + 3 || (x === RX + 2 && y !== cy) ? T.WATER : x === RX && Math.abs(y - cy) < 2 ? T.MOUNTAIN : T.GRASS;
  wipe(); lay(strait);
  u = mk('longbow', 'P', RX - 1.5, cy + .5); t = mk('villager', 'A', RX + 2.5, cy + .5); t.speed = 0; t.hp = t.maxhp = 5000;
  u.tUnit = t.id; u.task = { type: 'attack', on: t.id }; run(12);
  ck('clearGroundIsFoundThoughNoRoadLeadsToTheMark', t.hp < 5000 && crossed === 0, `hurt ${5000 - t.hp}, from ${u.x.toFixed(1)},${u.y.toFixed(1)}`);

  /* ---- 5. A BLADE NEVER ASKS ---- */
  wipe(); lay(gap);
  u = mk('defender', 'P', RX - 1.5, cy + .5); t = mk('villager', 'A', RX + 1.5, cy + .5); t.speed = 0;
  ck('aBladesMarkBehindTheRockIsStillHis', Combat.sees(u, t) === true && Combat.shotClear(u, t) === true && Combat.sees(mk('archer', 'P', RX - 1.5, cy + .5), t) === false, '');
  G.rand = g0;
  return { res, fails };
});
console.log(JSON.stringify(out.res, null, 1));
if (errs.length) console.log('PAGE ERRORS', errs.slice(0, 5));
await b.close();
const bad = out.fails.length + errs.length;
console.log(bad ? `FAILED: ${out.fails.join(', ') || 'page errors'}` : 'all ridge-shots checks pass');
process.exit(bad ? 1 : 0);
