/* EVERYBODY HAS ROOM (build 292).

   The operator: "When multiple warships are created, they occupy a single space,
   they should be arrayed slightly, so you can see how many you have. They should
   never be arrayed on a single spot. Same goes with villagers building something,
   they should never occupy the same spot, unless there is literally no where else
   to stand."

   A dock launched every hull onto the nearest tile of its quay, a fleet's order set
   two to a tile as a war party's does, and nothing ever parted ships at rest
   (Units.separateIdle passes hulls over). A crew all walked to one tile, eased half
   a tile apart, and the step up to the wall (R.workLean) drew them together again.

     HULLS      launched, rallied, ordered one by one or as a fleet, at the guns, or
                loaded from an old save in one heap: never on one spot, never ashore
     BUILDERS   each on a tile of his own beside the works, and drawn apart; shared
                only when there is no other tile in reach; never led across a wall

     node tests/elbow-room.mjs      # exits non-zero on any regression */

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 500, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('file://' + join(root, 'index.html'), { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1000);

const out = await p.evaluate(() => {
  const res = {}, fails = [];
  const ck = (n, ok, info) => { res[n] = ok ? 'PASS' + (info ? ' — ' + info : '') : 'FAIL ' + (info || ''); if (!ok) fails.push(n); };
  const idx = (x, y) => MapGen.idx(x, y);
  // a meadow round the hall, a lake to its south
  const fresh = (seed) => {
    G.newGame(seed, 'moderate', 'medium');
    // the hall moved to where there is room for the lake
    const tc = Bld.tcOf('P'); tc.x = 24; tc.y = 18;
    S.buildings = S.buildings.filter(o => o === tc || Math.hypot(o.x - 24, o.y - 18) > 22); Bld._block = null; S.relic = S.relic2 = null;
    Screens._demo = false; Screens.show('playing'); S.paused = true;
    Combat.scanT = 0; Units.herdClock = 0;
    S.units = []; S.buildings = S.buildings.filter(o => o === tc || o.owner !== 'P');
    for (let y = tc.y - 7; y <= tc.y + 12; y++) for (let x = tc.x - 9; x <= tc.x + 10; x++) if (MapGen.onBoard(x, y)) {
      const i = idx(x, y); S.map.terrain[i] = S.map.seenTerrain[i] = y >= tc.y + 5 ? T.WATER : T.GRASS; S.map.resAmount[i] = 0; if (S.map.elev) S.map.elev[i] = 0; }
    Bld._block = null; S.map.explored.fill(1); G.freeVis = true; G.updateVisibility();
    S.res = { food: 1e5, wood: 1e5, stone: 1e5, gold: 1e5 };
    return tc;
  };
  const run = s => { for (let k = 0; k < s * 30; k++) Units.update(1 / 30); };
  const gap = (us, at = u => u) => { let m = 1e9; for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) { const a = at(us[i]), z = at(us[j]); m = Math.min(m, Math.hypot(a.x - z.x, a.y - z.y)); } return m; };
  const wet = us => us.every(u => Path.passable(u.x | 0, u.y | 0, 'P', 'water'));
  const dockAt = tc => { const d = Bld.place('P', 'dock', tc.x, tc.y + 5, { free: true, instant: true }); d.level = 3; Bld._block = null; return d; };
  const launch = (d, kind) => Bld.releaseTrained(d, kind, Bld.spawnSpot(d, kind));

  /* ---- HULLS ---- */
  {
    let tc = fresh('er1'), d = dockAt(tc);
    const five = [0, 1, 2, 3, 4].map(() => launch(d, 'fireship')), at0 = gap(five);
    run(4);
    ck('eachWarshipIsLaunchedOnItsOwnWater', at0 >= 1 && gap(five) >= 0.84 && wet(five), `closest ${at0.toFixed(2)}, settled ${gap(five).toFixed(2)} tiles`);

    tc = fresh('er2'); d = dockAt(tc); d.rally = { x: tc.x + 4, y: tc.y + 9 };
    const r = [0, 1, 2, 3].map(() => { const u = launch(d, 'bombard'); run(1); return u; }); run(14);
    ck('aRallyLinesThemUp', r.every(u => !u.task) && gap(r) >= 0.84 && wet(r) && r.every(u => Math.hypot(u.x - tc.x - 4.5, u.y - tc.y - 9.5) < 2.5), `closest ${gap(r).toFixed(2)}`);

    Units.groupMove(r.map(u => u.id), tc.x - 4, tc.y + 9);
    const ends = new Set(r.map(u => u.task.x + ',' + u.task.y)); run(20);
    ck('aFleetTakesATileAShip', ends.size === 4 && gap(r) >= 0.84 && wet(r), `${ends.size} berths, closest ${gap(r).toFixed(2)}`);

    for (const u of r) Units.moveTo(u, tc.x + 3, tc.y + 8);
    run(20);
    ck('orderedOneByOneToOneSpotTheyStillPart', gap(r) >= 0.84 && wet(r) && r.some(u => (u.x | 0) === tc.x + 3 && (u.y | 0) === tc.y + 8), `closest ${gap(r).toFixed(2)}`);

    for (const u of r) { u.x = tc.x + 0.5; u.y = tc.y + 9.5; u.task = null; u.path = null; }
    const heap = gap(r); run(8);
    ck('anOldSavesHeapOfShipsDriftsApart', heap === 0 && gap(r) >= 0.8 && wet(r), `from ${heap} to ${gap(r).toFixed(2)}`);

    // at the guns: a foe's house on the shore, three ships at it from one spot
    const foe = Bld.place('A', 'house', tc.x - 1, tc.y + 3, { free: true, instant: true }); foe.hp = foe.maxhp = 1e6; S.peace = false; Bld._block = null;
    const w = [0, 1, 2].map(() => Units.spawn('fireship', 'P', tc.x - 1, tc.y + 10));
    S.units = w; for (const u of w) Units.orderAttackBuilding(u, foe);
    for (let k = 0; k < 14 * 30; k++) { Units.update(1 / 30); Combat.update(1 / 30); }
    const h0 = foe.hp; for (let k = 0; k < 4 * 30; k++) { Units.update(1 / 30); Combat.update(1 / 30); }
    ck('atTheGunsTheyStandApartAndStillFire', gap(w) >= 0.6 && wet(w) && foe.hp < h0 && w.every(u => u.tBld === foe.id), `closest ${gap(w).toFixed(2)}, ${(h0 - foe.hp).toFixed(0)} dealt in 4 s`);

    // the last ship in a one-tile basin has nowhere to go, and stays afloat
    tc = fresh('er3');
    for (let y = tc.y + 5; y <= tc.y + 12; y++) for (let x = tc.x - 9; x <= tc.x + 10; x++) if (MapGen.onBoard(x, y) && !(x === tc.x && y === tc.y + 8)) S.map.terrain[idx(x, y)] = T.GRASS;
    Bld._block = null;
    const two = [0, 1].map(() => Units.spawn('fireship', 'P', tc.x, tc.y + 8)); run(3);
    ck('neverAshoreForTheSakeOfRoom', wet(two), `closest ${gap(two).toFixed(2)}`);
  }

  /* ---- BUILDERS ---- */
  const crew = (key, n, dx = 5, dy = 0) => {
    const tc = fresh('er-' + key + n);
    const site = Bld.place('P', key, tc.x + dx, tc.y + dy, { free: true, noAutoAssign: true });
    const us = []; for (let i = 0; i < n; i++) { const u = Units.spawn('villager', 'P', tc.x, tc.y + 3); Units.assignBuild(u, site); us.push(u); }
    site.construction = 999; const c0 = site.construction; run(9);
    const drawn = u => R.workLean(u) || u;
    return { site, us, tiles: new Set(us.map(u => (u.x | 0) + ',' + (u.y | 0))).size, gap: gap(us), drawn: gap(us, drawn),
      near: us.every(u => Math.hypot(Bld.cx(site) - u.x, Bld.cy(site) - u.y) <= 1.55 + Bld.reach(site) + 1e-6), still: us.every(u => !Units.moving(u)), work: c0 - site.construction,
      out: us.every(u => !Bld.covers(site, u.x | 0, u.y | 0)) };
  };
  for (const [key, n] of [['house', 2], ['house', 5], ['barracks', 4], ['barracks', 8], ['tower', 3]]) {
    const c = crew(key, n);
    ck(`${n}BuildersOnA_${key}_EachHaveAPlace`, c.tiles === n && c.drawn >= 0.6 && c.near && c.still && c.out && c.work > 0,
      `${c.tiles} tiles, drawn ${c.drawn.toFixed(2)} apart at the closest`);
  }
  {
    // a lone builder works from where he came up, as ever
    const c = crew('house', 1);
    ck('aLoneBuilderIsLeftAlone', !c.us[0].task.at && c.still && c.near, JSON.stringify(c.us[0].task));

    // one tile of ground in reach: they share it, a little apart
    const tc = fresh('er-pocket'), sx = tc.x + 5, sy = tc.y;
    const site = Bld.place('P', 'house', sx, sy, { free: true, noAutoAssign: true });
    const us = [0, 1, 2].map(() => { const u = Units.spawn('villager', 'P', sx - 1, sy); Units.assignBuild(u, site); return u; });
    for (let y = sy - 2; y <= sy + 2; y++) for (let x = sx - 2; x <= sx + 2; x++) if (!(x === sx - 1 && y === sy) && !(x === sx && y === sy)) S.map.terrain[idx(x, y)] = T.WATER;
    Bld._block = null; site.construction = 999; run(6);
    ck('withNowhereElseTheyShareAndStillStandApart', us.every(u => (u.x | 0) === sx - 1 && (u.y | 0) === sy) && gap(us) >= 0.18 && site.construction < 999, `closest ${gap(us).toFixed(2)}`);

    // a wall across a neck of land: nobody is led to the far side of it
    const t2 = fresh('er-wall'), wx = t2.x + 5;
    for (let y = t2.y - 7; y <= t2.y + 4; y++) for (let x = wx - 1; x <= wx + 3; x++) if (Math.abs(y - t2.y) > 1 && MapGen.onBoard(x, y)) S.map.terrain[idx(x, y)] = T.WATER;
    Bld._block = null;
    const walls = [-1, 0, 1].map(k => Bld.place('P', 'wall', wx, t2.y + k, { free: true, noAutoAssign: true }));
    const men = [0, 1, 2].map(() => { const u = Units.spawn('villager', 'P', t2.x, t2.y + 3); Units.assignBuild(u, walls[1]); return u; });
    walls[1].construction = 999; run(9);
    ck('nobodyIsLedAcrossAWall', men.every(u => u.x < wx) && new Set(men.map(u => (u.x | 0) + ',' + (u.y | 0))).size === 3, men.map(u => (u.x - wx).toFixed(1) + ',' + (u.y - t2.y).toFixed(1)).join('  '));
  }
  return { res, fails };
});
for (const [k, v] of Object.entries(out.res)) console.log(k + ': ' + v);
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 3)); out.fails.push('errors'); }
await b.close();
console.log(out.fails.length ? `\n${out.fails.length} FAILURE(S): ${out.fails.join(', ')}` : '\neverybody has room');
process.exit(out.fails.length ? 1 : 0);
