/* BUILDER QUEUE CONTRACT — Send builder with no idle hand puts the works in
   line, and the next villager who FINISHES building, upgrading or mending
   walks to them. Operator, build 240: "When there are no free villagers and
   you click Send Builder, create a que and then when a villager is done with
   construction they check to see if there are any other buildings in the
   que and then they go to that building… If a villager is gathering a
   resource they don't check the que… Make sure there is a visual indicator
   either on the button or the building itself that it's waiting for a
   builder and it's in Que… you should be able to que upgrades, fixes and new
   construction. There should be a little audio ding or notification when
   the Que has been cleared."

     QUEUED, AND SAID   With no idle villager, Send builder (or Repair) puts
                        the works in S.buildQueue; the button stays lit
                        ("Builder queued") and the panel's line says "queued
                        for a builder". A second tap takes it out of line.
     ONLY A BUILDER SERVES IT   A gatherer at work never leaves the wood for
                        the queue; a villager who has just finished a site,
                        an upgrade or a repair takes the first queued works
                        nobody is on, first come first served.
     SITES, UPGRADES AND REPAIRS   all three queue and are served.
     THE END IS NEWS    The queue emptied by finished work says so once (a
                        note) with a ding (Sound.play('ding')); one emptied by
                        hand says nothing.
     THE PLAYER'S ALONE, AND KEPT   the rival never serves it; a save keeps it.

   Run this after touching any of:
     buildings.js — needsBuilder / queued / enqueue / dequeue / serveQueue /
                    tickQueue, update
     units.js — the build branch's finishing paths (site, upgrade, repair, gone)
     ui.js — the 'sendworker' handler, sendBtn / worksRow, waitWord, panelSig

     node tests/build-queue.mjs      # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 430, height: 880 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errs.push('console: ' + m.text()); });
await p.goto('file://' + join(root, 'index.html'), { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(900);

const out = await p.evaluate(() => {
  const res = {}, fails = [];
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  G.newGame('bq1', 'moderate', 'large'); Screens._demo = false; Screens.show('playing'); S.paused = true;
  G.freeVis = true; G.updateVisibility();
  S.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  const tc = Bld.tcOf('P');
  const vills = () => S.units.filter(u => u.owner === 'P' && Units.isVillager(u));
  // a free 1x1 spot near the hall for a house, each distinct
  const used = new Set();
  const spot = () => MapGen.findNear(tc.x + 3, tc.y + 3, 14, (x, y) => !used.has(x + ',' + y) &&
    Bld.canPlace('P', 'house', x, y, { noCost: true }).ok);
  const site = () => {
    const s = spot(); (() => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) used.add((s.x + dx) + ',' + (s.y + dy)); })();
    for (const u of vills()) u.task = u.task || { type: 'gather', x: -1, y: -1 };   // nobody idle while it is laid
    return Bld.place('P', 'house', s.x, s.y, { free: true });
  };
  // every villager busy gathering: a real gather order on the nearest wood
  const busy = () => {
    let n = 0;
    for (const u of vills()) {
      const t = MapGen.findNear(u.x | 0, u.y | 0, 20, (x, y) => S.map.terrain[y * CFG.W + x] === T.FOREST);
      u.task = null;
      if (t && Units.assignGather(u, t.x, t.y)) n++; else u.task = { type: 'gather', x: t ? t.x : 0, y: t ? t.y : 0 };
    }
    return n;
  };
  const tap = (bb) => {
    UI.select('bld', bb.id); UI.renderPanel();
    const btn = document.querySelector('#panel [data-act="sendworker"]');
    if (btn) btn.click();
    return btn;
  };
  const stand = (u, w) => { const t = MapGen.findNear(w.x, w.y, 4, (x, y) => Path.passable(x, y, 'P') && !Bld.at(x, y) &&
    Math.hypot(x + 0.5 - Bld.cx(w), y + 0.5 - Bld.cy(w)) <= 1.5 + Bld.reach(w)); u.path = null; u.x = t.x + 0.5; u.y = t.y + 0.5; };
  const steps = (n, dt = 0.1) => { for (let i = 0; i < n; i++) { Units.update(dt); Bld.update(dt * 1000 / CFG.DAY_MS); } };

  // ---- 1. queued, and said ----
  const A = site(), B = site(), C = site();
  busy();
  const idle0 = Units.nearestIdleVillager(A.x, A.y);
  tap(A);
  UI.renderPanel();
  const btnA = document.querySelector('#panel [data-act="sendworker"]');
  const subA = (document.querySelector('#panel .phead .psub') || {}).textContent || '';
  ck('withNoIdleHandSendBuilderQueuesTheWorks', !idle0 && Bld.queued(A) && S.buildQueue[0] === A.id,
    `idle=${!!idle0} queue=[${S.buildQueue}]`);
  ck('andTheButtonStaysLitSayingSo', !!btnA && btnA.classList.contains('sel') && /queued/i.test(btnA.textContent) && /queued for a builder/.test(subA),
    `button "${btnA && btnA.textContent.trim()}" sel=${btnA && btnA.classList.contains('sel')}; line "${subA.trim().slice(0, 70)}"`);
  tap(A);
  const outAgain = !Bld.queued(A);
  tap(A);
  ck('aSecondTapTakesItOutOfLine', outAgain && Bld.queued(A), `out=${outAgain} back=${Bld.queued(A)}`);
  tap(B); tap(C);
  ck('theLineIsFirstComeFirstServed', S.buildQueue.join() === [A.id, B.id, C.id].join(), `[${S.buildQueue}]`);

  // ---- 2. a gatherer never serves it ----
  steps(40);
  const gathering = vills().filter(u => u.task && u.task.type === 'gather').length;
  ck('aGathererNeverLeavesTheWoodForTheQueue', !Bld.hasWorker(A) && !Bld.hasWorker(B) && gathering === vills().length,
    `${gathering}/${vills().length} still gathering, A has builder=${Bld.hasWorker(A)}`);

  // ---- 3. a builder who finishes takes the first queued works ----
  const D = site();
  const bu = vills()[0];
  bu.task = null; stand(bu, D);
  Units.assignBuild(bu, D);
  D.construction = 0.0005;
  steps(3);
  ck('aBuilderWhoFinishesTakesTheFirstQueuedWorks', D.construction <= 0 && bu.task && bu.task.type === 'build' && bu.task.id === A.id,
    `D done=${D.construction <= 0}; builder now on ${bu.task ? bu.task.type + ' #' + bu.task.id : 'nothing'} (A=#${A.id})`);
  // a second finisher passes A (taken) and takes B
  const bu2 = vills()[1];
  const E = site();
  bu2.task = null; stand(bu2, E);
  Units.assignBuild(bu2, E); E.construction = 0.0005;
  steps(3);
  ck('andTheNextFinisherPassesWorksAlreadyManned', bu2.task && bu2.task.id === B.id, `second builder on #${bu2.task && bu2.task.id} (B=#${B.id})`);

  // ---- 4. an upgrade and a repair queue and are served ----
  // finish A, B and C outright so only the new works are left
  // (C waits for whoever finishes A or B: walk them there and let all three end)
  for (const x of [A, B]) x.construction = 0.0001;
  for (let k = 0; k < 6; k++) {
    for (const u of [bu, bu2]) if (u.task && u.task.type === 'build') { const t = Bld.get(u.task.id); if (t) { stand(u, t); } }
    if (C.construction > 0 && Bld.hasWorker(C)) C.construction = 0.0001;
    steps(2);
  }
  const allDoneABC = [A, B, C].every(x => x.construction <= 0);
  ck('andEveryQueuedSiteIsRaised', allDoneABC, `A ${A.construction} B ${B.construction} C ${C.construction}`);
  return { res, fails };
});

// part two: an upgrade, a repair, the ding, the save, the rival
const out2 = await p.evaluate(() => {
  const res = {}, fails = [];
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  G.newGame('bq2', 'moderate', 'large'); Screens._demo = false; Screens.show('playing'); S.paused = true;
  G.freeVis = true; G.updateVisibility();
  S.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  const tc = Bld.tcOf('P'); tc.level = 2;
  const vills = () => S.units.filter(u => u.owner === 'P' && Units.isVillager(u));
  const used = new Set();
  const spot = () => { const s = MapGen.findNear(tc.x + 3, tc.y + 3, 14, (x, y) => !used.has(x + ',' + y) &&
    Bld.canPlace('P', 'house', x, y, { noCost: true }).ok); (() => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) used.add((s.x + dx) + ',' + (s.y + dy)); })(); return s; };
  const stand = (u, w) => { const t = MapGen.findNear(w.x, w.y, 4, (x, y) => Path.passable(x, y, 'P') && !Bld.at(x, y) &&
    Math.hypot(x + 0.5 - Bld.cx(w), y + 0.5 - Bld.cy(w)) <= 1.5 + Bld.reach(w)); u.path = null; u.x = t.x + 0.5; u.y = t.y + 0.5; };
  const steps = (n, dt = 0.1) => { for (let i = 0; i < n; i++) { Units.update(dt); Bld.update(dt * 1000 / CFG.DAY_MS); } };
  const busy = () => { for (const u of vills()) { u.path = null; u.task = { type: 'gather', x: -5, y: -5 }; } };
  const tap = (bb) => { UI.select('bld', bb.id); UI.renderPanel(); const btn = document.querySelector('#panel [data-act="sendworker"]'); if (btn) btn.click(); return btn; };
  let dings = 0; const play0 = Sound.play.bind(Sound); Sound.play = (k, o) => { if (k === 'ding') dings++; return play0(k, o); };
  const logs = []; const log0 = G.log.bind(G); G.log = (m, ...a) => { logs.push(String(m)); return log0(m, ...a); };

  const s1 = spot(), s2 = spot(), s3 = spot();
  const U = Bld.place('P', 'house', s1.x, s1.y, { free: true, instant: true });
  const R = Bld.place('P', 'house', s2.x, s2.y, { free: true, instant: true });
  busy();
  // an upgrade ordered with nobody free, then queued by its Send builder
  const ordered = Bld.upgrade(U);
  const upBtn = tap(U);
  R.hp = Math.round(R.maxhp / 2);
  const repBtn = tap(R);
  ck('anUpgradeAndARepairQueue', ordered && U.upgrading > 0 && Bld.queued(U) && Bld.queued(R) && !!upBtn && !!repBtn,
    `upgrade ordered=${ordered} queue=[${S.buildQueue}] U=#${U.id} R=#${R.id}; repair button "${repBtn && repBtn.textContent.trim()}"`);
  UI.select('bld', R.id); UI.renderPanel();
  const repLit = document.querySelector('#panel [data-act="sendworker"]');
  ck('andTheRepairButtonSaysItIsQueued', !!repLit && repLit.classList.contains('sel') && /Repair queued/.test(repLit.textContent),
    repLit ? repLit.textContent.trim() : 'no button');

  // the save keeps the line
  const blob = G.saveJSON ? G.saveJSON() : JSON.stringify(S);
  const q0 = S.buildQueue.slice();
  G.loadJSON(typeof blob === 'string' ? blob : JSON.stringify(blob));
  ck('aSaveKeepsTheLine', JSON.stringify(S.buildQueue) === JSON.stringify(q0), `[${q0}] → [${S.buildQueue}]`);
  const U2 = Bld.get(q0[0]), R2 = Bld.get(q0[1]);
  // a site finishes: its builder serves the upgrade, then the repair
  busy();
  const s = spot();
  const F = Bld.place('P', 'house', s.x, s.y, { free: true });
  const bu = vills()[0];
  bu.task = null; stand(bu, F);
  Units.assignBuild(bu, F); F.construction = 0.0005;
  steps(3);
  const tookUp = bu.task && bu.task.id === U2.id;
  stand(bu, U2);
  U2.upgrading = 0.0005;
  steps(3);
  const tookRep = bu.task && bu.task.id === R2.id;
  ck('theUpgradeAndTheRepairAreServedInTurn', tookUp && tookRep && U2.level === 2,
    `after site: #${tookUp ? U2.id : '?'}; after upgrade: on #${bu.task && bu.task.id} (repair #${R2.id}), U level ${U2.level}`);
  const dingsBefore = dings;
  stand(bu, R2);
  R2.hp = R2.maxhp - 0.01;
  steps(4);
  const doneLine = logs.filter(m => /builder queue is done/.test(m)).length;
  ck('theQueueEmptiedByFinishedWorkDingsOnce', R2.hp >= R2.maxhp && !S.buildQueue.length && dings - dingsBefore === 1 && doneLine === 1,
    `queue=[${S.buildQueue}] dings ${dings - dingsBefore}, note ${doneLine}`);

  // one emptied by hand says nothing
  busy();
  const s4 = spot(); const G2 = Bld.place('P', 'house', s4.x, s4.y, { free: true });
  tap(G2);
  const d0 = dings, n0 = logs.filter(m => /builder queue is done/.test(m)).length;
  tap(G2);
  steps(3);
  ck('aQueueEmptiedByHandSaysNothing', !S.buildQueue.length && dings === d0 &&
    logs.filter(m => /builder queue is done/.test(m)).length === n0, `dings +${dings - d0}`);

  // the rival never serves it
  tap(G2);
  const a = S.units.find(u => u.owner === 'A' && Units.isVillager(u));
  if (a) a.task = null;
  const served = a ? Bld.serveQueue(a) : false;
  ck('theRivalNeverServesThePlayersLine', !!a && !served && !(a.task && a.task.id === G2.id), a ? 'rival villager passed' : 'no rival villager');
  // an idle hand at hand: the lit button sends it and the line lets the works go
  const free = vills()[2]; free.task = null; free.tUnit = 0;
  tap(G2);
  ck('withAHandFreeTheLitButtonSendsIt', free.task && free.task.id === G2.id && !Bld.queued(G2),
    `free hand on #${free.task && free.task.id}, still queued=${Bld.queued(G2)}`);
  return { res, fails };
});

console.log(JSON.stringify(Object.assign(out.res, out2.res), null, 1));
const fails = out.fails.concat(out2.fails);
const bad = errs.filter(e => !/supabase|fetch|TUNNEL|net::/.test(e));
console.log(fails.length ? 'FAILURES: ' + fails.join(', ') : 'ALL BUILDER QUEUE CHECKS PASS');
console.log('errors:', bad);
await b.close();
process.exit(fails.length || bad.length ? 1 : 0);
