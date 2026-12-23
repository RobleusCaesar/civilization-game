/* THE HIGH GROUND SHOOTS DOWN AND SEES FARTHER (Tiers.shotMult / onHigh / heightAt / sightUp,
   Combat.highShot, UI.highAtk — operator, build 289: "When ranged military units are on a
   plateau (archers, horse archers, and siege), if they shoot at people off the plateau, turn
   their arrows or material they're shooting red, and increase hit points by 25% against the
   units down below. This goes the same for the enemy village if they're on a plateau shooting
   down at you … update the ranged units attack statistics in their menu … All units on
   plateaus should be able to see an extra tile further. Towers should be able to see two").

     1. THE RULE   a shot off a plateau's top at anything standing lower (the low ground, a man
        on the slope, water) lands a quarter harder; never level, never uphill, never from the
        slope; a flat world answers 1 everywhere.
     2. EVERY SHOOTER   each ranged kind (bow, horse archer, engine), of either tribe, at a man
        and at works, and the rival's own tower: the blow is exactly round(blow × 1.25), its
        shot and its number are red; a blade beside the edge strikes his ordinary blow.
     3. THE PANEL   the boost stands beside the ATK while he stands up there, and goes when he
        walks down, with no tap; the party's line counts who has it; a blade never reads it.
     4. THE SIGHT   a man up there lights a tile more, a tower (and a bow on it) two, for both
        tribes; the bow's reach follows what he sees, inside his own doubled reach.
     5. THE PICTURE   the arrow, the stone and the burning ball are drawn red.

   The ground is raised by hand on a flat world, so no seed decides what is measured.

     node tests/high-ground.mjs      # exits non-zero on any regression */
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
  const res = {}, fails = [];
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  const J = JSON.stringify;
  let sd = 11; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  Screens._demo = null;
  G.newGame('high-ground', 'moderate', 'medium');
  Screens.current = 'playing';
  S.peace = false; S.paused = true;
  const W = CFG.W, H = CFG.H;
  // a field of grass, raised in its north half: rows Y0..Y0+3 the plateau, a slope tile, the rest low
  const X0 = 10, Y0 = 12, N = 16;
  S.units.length = 0; S.buildings = S.buildings.filter(o => o.key === 'tc'); S.corpses = []; if (S.relic) S.relic = null;
  for (let y = Y0 - 4; y < Y0 + 14; y++) for (let x = X0 - 4; x < X0 + N; x++) { const i = y * W + x; if (Bld.at(x, y)) continue; S.map.terrain[i] = S.map.seenTerrain[i] = T.GRASS; S.map.resAmount[i] = 0; }
  const flat = Tiers.shotMult(X0 + 1.5, Y0 + 1.5, X0 + 1.5, Y0 + 6.5);
  S.map.tiered = true; S.map.elev = new Uint8Array(W * H);
  for (let y = Y0; y < Y0 + 4; y++) for (let x = X0; x < X0 + 10; x++) S.map.elev[y * W + x] = 1;
  const ramp = (Y0 + 3) * W + X0 + 9, wet = (Y0 + 5) * W + X0 + 9;
  S.map.terrain[ramp] = T.RAMP; S.map.terrain[wet] = T.WATER;
  Bld._block = null; Bld.rebuildBlock();
  G.freeVis = true; G.updateVisibility();
  const U = CFG.UNITS, Q = Tiers.HIGH_SHOT;

  /* ---- 1. THE RULE ---- */
  const top = [X0 + 2.5, Y0 + 2.5], low = [X0 + 2.5, Y0 + 5.5], sl = [X0 + 9.5, Y0 + 3.5], wa = [X0 + 9.5, Y0 + 5.5], m = (a, c) => Tiers.shotMult(a[0], a[1], c[0], c[1]);
  const rule = { flat, down: m(top, low), slope: m(top, sl), water: m(top, wa), level: m(top, [X0 + 4.5, Y0 + 1.5]), up: m(low, top), fromSlope: m(sl, low), lowLow: m(low, [X0 + 4.5, Y0 + 6.5]) };
  ck('aShotOffAPlateauLandsAQuarterHarder', Q === 1.25 && rule.down === Q && rule.slope === Q && rule.water === Q, J(rule));
  ck('neverLevelUphillFromTheSlopeOrOnAFlatWorld', [rule.flat, rule.level, rule.up, rule.fromSlope, rule.lowLow].every(v => v === 1), J(rule));

  /* ---- 2. EVERY SHOOTER ---- */
  const mk = (k, o, at) => { const u = Units.spawn(k, o, at[0] | 0, at[1] | 0); u.x = at[0]; u.y = at[1]; u.task = null; u.path = null; u.tUnit = 0; u.tBld = 0; u.anchor = { x: u.x, y: u.y }; return u; };
  const g0 = G.rand; G.rand = () => 0.99;              // nobody fumbles
  const clear = () => { S.units.length = 0; Combat.shots.length = 0; Combat.projectiles.length = 0; R.floats.length = 0; };
  const run = () => { Combat.scanT = 99; Combat.update(0.001); const sh = Combat.shots.map(s => !!s.hi).concat(Combat.projectiles.map(q => !!q.hi)); for (let i = 0; i < 20; i++) { Combat.scanT = 99; for (const u of S.units) u.cd = 9; Combat.update(0.05); } return sh; };
  // the same two men, the same distance: once with the shooter on the plateau, once with the ground flat under him
  const duel = (kind, own, bld) => {
    const one = high => {
      clear();
      const el = S.map.elev; if (!high) S.map.elev = new Uint8Array(W * H);
      const foe = own === 'P' ? 'A' : 'P', d = Math.min(3, (U[kind].rng || 1) * 0.95), a = [X0 + 2.5, Y0 + 3.5], u = mk(kind, own, a);
      u.cd = 0; let hp0, hp1, tgt, bb = null;
      if (bld) { bb = Bld.place(foe, 'house', X0 + 2, Y0 + 5, { free: true, instant: true }); bb.hp = bb.maxhp = 9999; u.tBld = bb.id; hp0 = bb.hp; }
      else { tgt = mk('elite', foe, [a[0], a[1] + d]); tgt.hp = tgt.maxhp = 9999; tgt.cd = 9; u.tUnit = tgt.id; hp0 = tgt.hp; }
      const hi = run(); hp1 = bb ? bb.hp : tgt.hp;
      const col = R.floats.map(f => f.col), n = hp0 - hp1;
      if (bb) { S.buildings = S.buildings.filter(o => o !== bb); Bld._block = null; Bld.rebuildBlock(); }
      S.map.elev = el;
      return { n, hi, red: col.includes(Combat.HIGH_COL) };
    };
    return { kind, own, bld: !!bld, a: one(true), f: one(false) };
  };
  const kinds = Object.keys(U).filter(k => U[k].rng && !Units.isNaval({ kind: k }) && k !== 'villager' && ['archer', 'longbow', 'marksman', 'horsearcher', 'ballista', 'catapult', 'trebuchet'].includes(k));
  const rows = [];
  for (const k of kinds) for (const o of ['P', 'A']) { rows.push(duel(k, o, false)); rows.push(duel(k, o, true)); }
  const bad = rows.filter(r => {
    const ratio = r.a.n / r.f.n;
    // a whole-number blow: within half a point of a quarter more (the fraction is rounded once, on the blow)
    // — and never less than a point, so a small blow is seen to grow too
    return !(r.f.n > 0 && Math.abs(ratio * r.f.n - r.f.n * Q) <= 0.5 * Q + 0.5 + 1e-9 && r.a.n > r.f.n && r.a.hi.length && r.a.hi.every(Boolean) && !r.f.hi.some(Boolean) && r.a.red && !r.f.red);
  });
  ck('everyRangedKindHitsAQuarterHarderFromUpThere', kinds.length >= 6 && !bad.length, bad.length ? J(bad.slice(0, 3)) : rows.filter(r => r.own === 'P').map(r => `${r.kind}${r.bld ? '→works' : ''} ${r.f.n}→${r.a.n}`).join(', '));
  const eng = rows.find(r => r.kind === 'catapult' && r.bld && r.own === 'P');
  ck('andAnEnginesStoneIntoWorksBelow', eng.a.n === Math.round(U.catapult.bldAtk * Q) && eng.f.n === U.catapult.bldAtk, J(eng));
  const theirs = rows.filter(r => r.own === 'A');
  ck('andTheRivalsShotsTheSame', theirs.length >= 12 && theirs.every(r => r.a.n > r.f.n && !bad.includes(r)), theirs.map(r => `${r.kind}${r.bld ? '→works' : ''} ${r.f.n}→${r.a.n}`).join(', '));
  const blade = duel('axeman', 'P', false);
  ck('aBladeAtTheEdgeStrikesHisOrdinaryBlow', blade.a.n > 0 && blade.a.n === blade.f.n && !blade.a.red, J(blade));
  // the rival's own tower, on the top and on the flat
  const tow = high => {
    clear(); const el = S.map.elev; if (!high) S.map.elev = new Uint8Array(W * H);
    const tw = Bld.place('A', 'tower', X0 + 5, Y0 + 3, { free: true, instant: true }); tw.level = 2; tw.cd = 0;
    const v = mk('elite', 'P', [X0 + 5.5, Y0 + 6.5]); v.hp = v.maxhp = 9999; v.cd = 9;
    Combat.scanT = 99; Combat.update(0.001);
    const r = { n: 9999 - v.hp, hi: Combat.shots.map(s => !!s.hi), red: R.floats.some(f => f.col === Combat.HIGH_COL) };
    S.buildings = S.buildings.filter(o => o !== tw); Bld._block = null; Bld.rebuildBlock(); S.map.elev = el; return r;
  };
  const th = tow(true), tf = tow(false);
  ck('andTheRivalsTowerOnAPlateauToo', tf.n > 0 && Math.abs(th.n - tf.n * Q) <= 0.5 && th.hi[0] === true && th.red && !tf.hi[0] && !tf.red, J({ th, tf }));
  G.rand = g0;

  /* ---- 3. THE PANEL ---- */
  clear();
  const ar = mk('archer', 'P', top), ax = mk('axeman', 'P', [X0 + 3.5, Y0 + 2.5]), ct = mk('catapult', 'P', [X0 + 4.5, Y0 + 2.5]);
  const sub = () => document.querySelector('#panel .phead .psub').textContent;
  UI.select('unit', ar.id); const up = sub();
  ar.x = low[0]; ar.y = low[1]; UI.refreshPanel(); const down = sub();
  ar.x = top[0]; ar.y = top[1]; UI.refreshPanel(); const back = sub();
  UI.select('unit', ax.id); const bl = sub();
  UI.sel = { type: 'group', ids: [ar.id, ax.id, ct.id] }; UI.renderPanel(); const grp = sub();
  ck('thePanelReadsTheBoostBesideTheATK', /ATK \d+ \+25% high ground/.test(up) && !/25%/.test(down) && /\+25%/.test(back), J({ up, down, back }));
  ck('neverForABladeAndThePartyCountsWhoHasIt', !/25%/.test(bl) && /2 on high ground: \+25% ATK/.test(grp), J({ bl, grp }));
  UI.deselect();

  /* ---- 4. THE SIGHT ---- */
  G.freeVis = false;
  const reach = () => { S.map.explored.fill(0); G.updateVisibility(); let r = 0; for (let x = X0 + 2; x < W; x++) { if (!G.visibleAt(x, Y0 + 2)) break; r = x - (X0 + 2); } return r; };
  const tcs = S.buildings; const eye = (mkIt, high) => { S.units.length = 0; S.buildings = []; Bld._block = null; const el = S.map.elev; if (!high) S.map.elev = new Uint8Array(W * H); mkIt(); const n = reach(); S.map.elev = el; return n; };
  const man = () => mk('defender', 'P', [X0 + 2.5, Y0 + 2.5]);
  const twr = () => { const t = Bld.place('P', 'tower', X0 + 2, Y0 + 2, { free: true, instant: true }); return t; };
  const bow = () => { const t = twr(), u = mk('longbow', 'P', [X0 + 2.5, Y0 + 2.5]); u.perch = t.id; window._bow = u; };
  const see = { man: [eye(man, true), eye(man, false)], tower: [eye(twr, true), eye(twr, false)], bow: [eye(bow, true), 0] };
  const rH = (bow(), 0);
  const reachHi = (S.units.length = 0, S.buildings = [], bow(), Combat.reachOf(window._bow));
  const el1 = S.map.elev; S.map.elev = new Uint8Array(W * H); see.bow[1] = eye(bow, false); S.units.length = 0; S.buildings = []; bow(); const reachLo = Combat.reachOf(window._bow); S.map.elev = el1; void rH;
  ck('aManUpThereSeesATileFartherAndATowerTwo', see.man[0] - see.man[1] === 1 && see.tower[0] - see.tower[1] === 2 && see.bow[0] - see.bow[1] === 2, J(see));
  ck('andTheTowersBowShootsWhatItSeesInsideHisOwnReach', reachHi === Math.min(U.longbow.rng * CFG.LOOKOUT.rangeMult, reachLo + 2) && reachHi > reachLo, J({ reachHi, reachLo }));
  S.units.length = 0; S.buildings = tcs; Bld._block = null;
  // the rival's eyes by the same rule
  const seesA = high => { const el = S.map.elev; if (!high) S.map.elev = new Uint8Array(W * H); S.units.length = 0; S.buildings = tcs.filter(o => o.owner === 'A'); const t = Bld.place('A', 'tower', X0 + 2, Y0 + 2, { free: true, instant: true }); void t;
    AI.updateVision(); let r = 0; for (let x = X0 + 2; x < W; x++) { if (!AI.canSee({ x: x + 0.5, y: Y0 + 2.5 })) break; r = x - (X0 + 2); } S.map.elev = el; return r; };
  let sa = null; try { sa = [seesA(true), seesA(false)]; } catch (e) { sa = String(e); }
  ck('andTheRivalsTowerSeesTwoFartherAsWell', Array.isArray(sa) && sa[0] - sa[1] === 2, J(sa));
  S.units.length = 0; S.buildings = tcs; Bld._block = null; Bld.rebuildBlock();

  /* ---- 5. THE PICTURE ---- */
  G.freeVis = true; G.updateVisibility(); clear();
  const c = document.getElementById('c'), g = c.getContext('2d'), nw = performance.now;
  R.cam.z = 2; R.centerOn(X0 + 4.5, Y0 + 5);
  performance.now = () => 5e6;
  const reds = put => {
    const shot = () => { R.draw(0); return g.getImageData(0, 0, c.width, c.height).data.slice(); };
    Combat.shots.length = 0; Combat.projectiles.length = 0; shot(); const a = shot(); put(); const q = shot();
    let red = 0, ch = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== q[i] || a[i + 1] !== q[i + 1] || a[i + 2] !== q[i + 2]) { ch++; if (q[i] > 110 && q[i] > q[i + 1] * 2 && q[i] > q[i + 2] * 2) red++; }
    Combat.shots.length = 0; Combat.projectiles.length = 0; return { ch, red, share: +(red / Math.max(1, ch)).toFixed(2) };
  };
  const arr = hi => () => Combat.shots.push({ x1: X0 + 4.5, y1: Y0 + 3, x2: X0 + 4.5, y2: Y0 + 7, t: 0.12, t0: 0.24, fire: false, hi });
  const prj = (kind, fx, hi) => () => Combat.projectiles.push({ kind, fx, hi, tgt: {}, owner: 'P', x1: X0 + 4.5, y1: Y0 + 3, x2: X0 + 4.5, y2: Y0 + 8, t: 0.3, dur: 0.6, arc: 1 });
  let pic; try {
    pic = { arrow: [reds(arr(true)), reds(arr(false))], stone: [reds(prj('stone', null, true)), reds(prj('stone', null, false))], ball: [reds(prj('flame', 'firestorm', true)), reds(prj('flame', 'firestorm', false))], bolt: [reds(prj('bolt', null, true)), reds(prj('bolt', null, false))] };
  } finally { performance.now = nw; }
  ck('itsArrowStoneBallAndBoltAreDrawnRed', ['arrow', 'stone', 'bolt'].every(k => pic[k][0].red >= 12 && pic[k][0].share >= 0.35 && pic[k][1].share < 0.1) && pic.ball[0].red >= 60 && pic.ball[0].share > pic.ball[1].share + 0.15, J(pic));
  return { res, fails };
});
console.log(JSON.stringify(out.res, null, 1));
const bad = errs.filter(e => !/supabase|fetch|TUNNEL|net::|tainted/i.test(e));
if (bad.length) { console.log('page errors:', bad.slice(0, 5)); out.fails.push('pageErrors'); }
console.log(out.fails.length ? 'FAILURES: ' + out.fails.join(', ') : 'ALL HIGH-GROUND CHECKS PASS');
await b.close();
process.exit(out.fails.length ? 1 : 0);
