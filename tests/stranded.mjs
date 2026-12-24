/* NOBODY IS LEFT STANDING (build 292).

   The operator, with a picture of a new villager stood behind a tree: "I told
   the villager on the right to go to the [tree] (and used the rally point from
   the TC to indicate where to go), and the villager hit up against the tree, got
   stuck and didn't move… Try to find out what happened, what failed and fix for
   all these types of bugs moving forward."

   What had happened: the rally was tapped on the tree's CROWN, which rises over
   the open ground behind its trunk, and the rally alone never asked UI.treeTap.
   It was set on that ground; she walked round behind the tree and stood there.
   A sweep of real worlds then found four more ways to the same picture, and this
   file holds all of them shut:

     THE CROWN        every point of a drawn tree, tapped for a rally, is its tree
     THE GOOD         a rally on the middle of a wood, on a tree with every side
                      taken or on one felled since sends the hand to the nearest
                      of that good with a side free
     THE ROAD         no order is taken that no road leads to; the player is told
     A ROAD CUT       a man whose way is built across finds another to the same work
     A GOOD GONE      a hand whose tree is felled before he gets there takes the next
     GIVEN UP ALOUD   a job that cannot be reached after all says so

   The sweep is the guard for whatever comes next: every resource a hall can rally
   to, on real worlds, must end in a road to a working side of it, or in words.

   And the bear wears its own shipped art again ("the current one looks more like a
   teddy bear versus our more ferocious one").

     node tests/stranded.mjs      # exits non-zero on any regression */

import http from 'node:http';
import { readFile } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.css': 'text/css' };
// over http: a page from disk cannot read a picture's pixels, and a crown is its pixels
const srv = http.createServer((q, a) => readFile(join(root, decodeURIComponent(q.url.split('?')[0])), (e, d) => {
  if (e) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type': MIME[extname(q.url.split('?')[0])] || 'application/octet-stream' }); a.end(d);
}));
await new Promise(r => srv.listen(0, r));
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 500, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto(`http://localhost:${srv.address().port}/index.html?tiers=1`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => { try { return !!(R.terrainCache && R._stampMode() && Assets.artReady()); } catch (e) { return false; } }, null, { timeout: 60000 });

const out = await p.evaluate(async () => {
  const res = {}, fails = [];
  const ck = (n, ok, info) => { res[n] = ok ? 'PASS' + (info ? ' — ' + info : '') : 'FAIL ' + (info || ''); if (!ok) fails.push(n); };
  const TL = CFG.TILE, idx = (x, y) => MapGen.idx(x, y);
  const set = (x, y, t, amt) => { const i = idx(x, y); S.map.terrain[i] = S.map.seenTerrain[i] = t; S.map.resAmount[i] = amt || 0; if (S.map.resMax) S.map.resMax[i] = amt || 0; Bld._block = null; };
  const start = (seed, mode, size) => {
    Screens._demo = false; G.newGame(seed, mode, size); Screens.show('playing'); S.paused = true;
    G.freeVis = true; G.updateVisibility(); Combat.scanT = 0; Units.herdClock = 0;
    return Bld.tcOf('P');
  };
  const fresh = seed => {   // a flat meadow round the hall
    const tc = start(seed, 'calm', 'medium');
    S.units = []; S.corpses = [];
    for (let y = tc.y - 8; y <= tc.y + 9; y++) for (let x = tc.x - 8; x <= tc.x + 9; x++) if (MapGen.onBoard(x, y)) { set(x, y, T.GRASS); if (S.map.elev) S.map.elev[idx(x, y)] = 0; }
    S.buildings = S.buildings.filter(o => o === tc || o.owner !== 'P'); Bld._block = null;
    S.map.explored.fill(1); G.updateVisibility();
    return tc;
  };
  const release = tc => Bld.releaseTrained(tc, 'villager', { x: tc.x + 1, y: tc.y + 3 });
  const run = (sec, stop) => { for (let k = 0; k < sec * 30; k++) { Units.update(1 / 30); if (stop && stop()) return k / 30; } return sec; };
  const toast = () => [...document.querySelectorAll('#toasts > *')].map(e => e.textContent).join(' | ');
  const hush = () => { document.getElementById('toasts').innerHTML = ''; UI._toastAt = {}; };

  /* ---- 1. THE CROWN IS ITS TREE ---- */
  {
    const tc = fresh('st1');
    let pts = 0, over = 0, miss = 0, old = 0, last = null, rim = 0, rimMiss = 0;
    // (a tree stands anywhere on its tile: thirty places, so some stand at its back and rise highest)
    for (let n = 0; n < 30; n++) {
      const fx = tc.x - 7 + (n % 6) * 3, fy = tc.y + 4 + (n / 6 | 0);
      if (!MapGen.onBoard(fx, fy)) continue;
      set(fx, fy, T.FOREST, 80);
      let top = null;
      for (let wy = fy - 1.2; wy < fy + 1; wy += 1 / 16) for (let wx = fx - 1; wx < fx + 2; wx += 1 / 16) {
        const t = R.treeTileAt(wx * TL, wy * TL);
        if (!t || t.x !== fx || t.y !== fy) continue;
        pts++;
        const tile = { x: Math.floor(wx), y: Math.floor(wy) };
        if (!top) top = [wx, wy];
        if (tile.x === fx && tile.y === fy) continue;
        over++;
        const r = UI.rallyPick(tc, tile, wx, wy);
        if (r.x !== fx || r.y !== fy) miss++;
        // the control: what the snap alone made of it, before build 292
        const sn = UI.snapNear(wx, wy, (x, y) => x === fx && y === fy);
        if (!sn) { old++; last = { fx, fy, wx, wy, tile }; }
      }
      if (top) {   // a finger just over its top leaf
        const [wx, wy] = [top[0], top[1] - 0.12], r = UI.rallyPick(tc, { x: Math.floor(wx), y: Math.floor(wy) }, wx, wy);
        rim++; if (r.x !== fx || r.y !== fy) rimMiss++;
      }
      set(fx, fy, T.GRASS);
    }
    ck('andAFingerJustOverItsTopLeafToo', rim > 20 && rimMiss === 0, rimMiss + ' of ' + rim + ' missed');
    if (last) set(last.fx, last.fy, T.FOREST, 80);
    ck('everyPointOfATreeRalliesToTheTree', over > 100 && miss === 0, `${over} of ${pts} points stand over open ground, ${miss} missed`);
    ck('andTheProbeSeesTheTapsThatMissedIt', old > 0, old + ' points the old rally put on the grass behind');
    if (last) {
      tc.rally = UI.rallyPick(tc, last.tile, last.wx, last.wy);
      const u = release(tc);
      run(25, () => u.task && u.task.on);
      ck('andTheNewVillagerFellsIt', u.task && u.task.type === 'gather' && u.task.on && S.map.resAmount[idx(last.fx, last.fy)] < 80,
        JSON.stringify(u.task) + ' wood ' + S.map.resAmount[idx(last.fx, last.fy)].toFixed(1));
    }
  }

  /* ---- 2. THE GOOD, NOT THE ONE TREE ---- */
  {
    const tc = fresh('st2'), cx = tc.x - 5, cy = tc.y + 5;
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) set(x, y, T.FOREST, 80);
    tc.rally = { x: cx, y: cy };
    const pv = UI.rallyPreview(tc, tc.rally);
    const u = release(tc);
    ck('aRallyOnTheMiddleOfAWoodWorksItsEdge', pv && pv.act === 'gather' && pv.room && u.task && u.task.type === 'gather' &&
      Math.max(Math.abs(u.task.x - cx), Math.abs(u.task.y - cy)) === 1, JSON.stringify({ pv, t: u.task }));
    ck('andTheRallyNeverMoves', tc.rally.x === cx && tc.rally.y === cy, JSON.stringify(tc.rally));

    // two trees side by side: the fifth hand and the sixth take the second one
    const tc2 = fresh('st2b'), fx = tc2.x - 5, fy = tc2.y + 5;
    set(fx, fy, T.FOREST, 80); set(fx + 2, fy, T.FOREST, 80);
    tc2.rally = { x: fx, y: fy };
    const all = [0, 1, 2, 3, 4, 5].map(() => release(tc2));
    ck('aFullTreeSendsThemToTheNextOne', all.every(v => v.task && v.task.type === 'gather') && all.filter(v => v.task.x === fx + 2).length === 2,
      all.map(v => v.task && v.task.type + '@' + (v.task.x - fx)).join(' '));

    // felled since: the good the rally was set on
    S.units = [];
    tc2.rally = { x: fx, y: fy, ter: T.FOREST }; set(fx, fy, T.STUMPS);
    const v = release(tc2);
    ck('aTreeFelledSinceSendsThemToTheNextOne', v.task && v.task.type === 'gather' && v.task.x === fx + 2, JSON.stringify(v.task));
    set(fx + 2, fy, T.STUMPS); S.units = [];
    const z = release(tc2);
    ck('andWithNoneLeftTheyWalkThere', z.task && z.task.type === 'move', JSON.stringify(z.task));
  }

  /* ---- 3. A GOOD GONE BEFORE HE GETS THERE, AND A ROAD CUT ---- */
  {
    const tc = fresh('st3'), fx = tc.x - 6, fy = tc.y + 6;
    set(fx, fy, T.FOREST, 80); set(fx, fy + 2, T.FOREST, 80);
    const u = Units.spawn('villager', 'P', tc.x + 3, tc.y + 6);
    Units.assignGather(u, fx, fy); run(1);
    set(fx, fy, T.STUMPS);
    run(20, () => u.task && u.task.on);
    ck('aHandWhoseTreeIsGoneTakesTheNext', u.task && u.task.on && u.task.y === fy + 2, JSON.stringify(u.task));

    // a row of solid buildings raised across his way, a gap at one end
    for (const o of ['gather', 'move', 'work']) {
      const t2 = fresh('st3' + o), y0 = t2.y + 5, gx = t2.x, gy = t2.y + 8;
      if (o === 'gather') set(gx, gy, T.FOREST, 80);
      if (o === 'work') { set(gx, gy, T.STUMPS); }
      const camp = o === 'work' ? Bld.place('P', 'lumber', gx, gy, { free: true, instant: true }) : null;
      const m = Units.spawn('villager', 'P', t2.x, t2.y + 3);
      if (o === 'gather') Units.assignGather(m, gx, gy);
      else if (o === 'move') Units.moveTo(m, gx, gy);
      else { m.task = { type: 'work', id: camp.id }; Units.setPath(m, gx, gy); }
      for (let x = t2.x - 4; x <= t2.x + 4; x++) Bld.place('P', 'house', x, y0, { free: true, instant: true });
      Bld._block = null;
      const cut = m.path.some(q => !Path.passable(q.x, q.y, 'P'));
      run(25, () => o === 'move' ? !m.task : o === 'gather' ? m.task && m.task.on : (m.x | 0) === gx && (m.y | 0) === gy);
      const there = o === 'gather' ? m.task && m.task.on : (m.x | 0) === gx && (m.y | 0) === gy;
      ck('aRoadCutUnderA_' + o + '_IsWalkedRound', cut && !!there, `cut ${cut}, at ${(m.x - gx).toFixed(1)},${(m.y - gy).toFixed(1)} ${JSON.stringify(m.task)}`);
    }
  }

  /* ---- 4. NO ROAD: NO ORDER, AND WORDS ---- */
  {
    const tc = fresh('st4'), ix = tc.x + 5, iy = tc.y + 6;
    for (let y = iy - 2; y <= iy + 2; y++) for (let x = ix - 2; x <= ix + 2; x++) if (MapGen.onBoard(x, y)) set(x, y, Math.max(Math.abs(x - ix), Math.abs(y - iy)) === 2 ? T.WATER : T.GRASS);
    set(ix, iy, T.FOREST, 80);
    const u = Units.spawn('villager', 'P', tc.x - 3, tc.y + 5);
    ck('anOrderNoRoadLeadsToIsRefused', Units.assignGather(u, ix, iy) === false && !u.task, JSON.stringify(u.task));
    ck('andTheReasonIsTheRoad', /No way through/.test(UI.whyNoGather(u, ix, iy)), UI.whyNoGather(u, ix, iy));
    const pv = UI.rallyPreview(tc, { x: ix, y: iy });
    ck('theRallySaysThereIsNoWayYet', pv && pv.act === 'gather' && !pv.room && pv.shut === true, JSON.stringify(pv));
    hush(); UI.settingRally = tc.id;
    UI.handleTap(((ix + 0.5) * TL - R.cam.x) * R.cam.z, ((iy + 0.5) * TL - R.cam.y) * R.cam.z);
    ck('inTheRallysOwnToast', /once there is a way to it/.test(toast()), toast());

    // an island site: the hand sent to raise it says why he stands idle
    const site = Bld.place('P', 'house', ix + 1, iy + 1, { free: true });
    hush(); Units.assignBuild(u, site); run(20, () => !u.task);
    ck('aJobThatCannotBeReachedSaysSo', !u.task && /No way through to the House/.test(toast()), toast() + ' ' + JSON.stringify(u.task));

    // one side shut off: the side with a road, however much nearer the other looks
    const t2 = fresh('st4b'), fx = t2.x + 4, fy = t2.y + 6;
    set(fx, fy, T.FOREST, 80);
    for (const [dx, dy] of [[-2, 0], [-1, -1], [-1, 1]]) set(fx + dx, fy + dy, T.WATER);
    const v = Units.spawn('villager', 'P', fx - 4, fy);
    const crow = Units.gatherEdge(v, fx, fy), ok = Units.assignGather(v, fx, fy);
    run(20, () => v.task && v.task.on);
    ck('aSideShutOffIsPassedOverForOneHeCanReach', crow.x === fx - 1 && ok && v.task && v.task.on && v.task.sx !== fx - 1, JSON.stringify({ crow, t: v.task }));
  }

  /* ---- 5. THE SWEEP: EVERY GOOD A HALL CAN RALLY TO, ON REAL WORLDS ---- */
  {
    let tiles = 0, sent = 0, said = 0, was = 0; const bad = [];
    for (let n = 0; n < 9; n++) {
      const tc = start('sweep' + n, ['calm', 'moderate', 'hard'][n % 3], ['medium', 'large', 'medium'][n % 3]), RR = CFG.RALLY_RANGE;
      S.units = S.units.filter(o => o.owner !== 'P'); S.map.explored.fill(1);
      const sp = Bld.spawnSpotAt(tc, 'villager') || { x: tc.x, y: tc.y + 2 };
      const u = Units.spawn('villager', 'P', sp.x, sp.y), x0 = u.x, y0 = u.y;
      for (let y = 1; y < CFG.H - 1; y++) for (let x = 1; x < CFG.W - 1; x++) {
        if (Math.hypot(x - tc.x, y - tc.y) > RR || !CFG.GATHER[S.map.terrain[idx(x, y)]] || !(S.map.resAmount[idx(x, y)] > 0)) continue;
        tiles++; u.x = x0; u.y = y0; u.task = null; u.path = null; u.pathI = 0;
        const e = Units.gatherEdge(u, x, y);
        if (!e || !Units.roadTo(u, e.x, e.y)) was++;            // what the old order walked to, and stopped
        const pv = UI.rallyPreview(tc, { x, y }), act = Units.rallyTo(u, { x, y }), t = u.task;   // (asked first: his own claim would fill a one-sided tile)
        if (act === 'gather') {
          const end = u.path[u.path.length - 1], to = Math.abs(t.sx - t.x) + Math.abs(t.sy - t.y) === 1;
          if (end.x === t.sx && end.y === t.sy && to && CFG.GATHER[S.map.terrain[idx(t.x, t.y)]] && pv && pv.room) sent++; else bad.push([n, x, y, 'road']);
        } else if (pv && pv.act === 'gather' && !pv.room) said++;   // the rally's own toast says there is no way (or no room)
        else bad.push([n, x, y, act]);
      }
    }
    ck('everyGoodAHallCanRallyToIsWorkedOrSpokenFor', tiles > 200 && !bad.length && sent + said === tiles, `${tiles} tiles on 9 worlds: ${sent} worked, ${said} told no; ${JSON.stringify(bad.slice(0, 4))}`);
    ck('andTheProbeSeesTheOnesThatStrandedThem', was > 20, was + ' the old order would have left him standing');
  }

  /* ---- 6. THE BEAR IN ITS OWN ART ---- */
  {
    const tc = fresh('st6');
    const bear = Units.spawn('bear', 'W', tc.x + 4, tc.y + 5), wolf = Units.spawn('wolf', 'W', tc.x - 4, tc.y + 5);
    for (let k = 0; k < 150; k++) { const a = Assets.unitArt.bear, w = Assets.unitArt.wolf; if (a && a.dirs.s && a.dirs.s.idle && a.dirs.e && a.dirs.e.fight && w && w.dirs.s && w.dirs.s.idle && Assets.carcass && Assets.carcass.bear) break; await new Promise(r => setTimeout(r, 100)); }
    const fr = R.sheetFrames(bear), cur = R.unitSprite(bear), wf = R.sheetFrames(wolf);
    ck('theBearWearsItsShippedStrips', !!fr && !fr._wild && !!cur && cur.width === 96 && Object.values(Assets.unitArt.bear.dirs).some(d => Object.values(d).includes(fr)), `wild ${fr && fr._wild}, ${cur && cur.width}px`);
    ck('andTheOthersAreAsTheyWere', !!wf && wf._wild === true, 'wolf ' + (wf && wf._wild));
    ck('andItsCarcassIsItsOwn', !Wildlife.has('bear') && Wildlife.bleeds('bear') && !!(Assets.carcass && Assets.carcass.bear && Assets.carcass.bear.length === 3), '');
  }
  return { res, fails };
});
for (const [k, v] of Object.entries(out.res)) console.log(k + ': ' + v);
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 3)); out.fails.push('errors'); }
await b.close(); srv.close();
console.log(out.fails.length ? `\n${out.fails.length} FAILURE(S): ${out.fails.join(', ')}` : '\nnobody is left standing');
process.exit(out.fails.length ? 1 : 0);
