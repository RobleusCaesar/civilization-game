/* THE PROLOGUE (js/scenarios.js, js/scenario-maps.js built from
   tools/scenarios/*.json, js/prologue.js, CFG.PROLOGUE, CFG.MODES.prologue_N
   — operator, the Prologue brief: "a new device plays three games in order
   … short, beautiful, obvious, and ends in a win. SIMPLE. SIMPLE. SIMPLE.").

     THE WORLDS   js/scenario-maps.js is the build of the JSON as it stands;
                  every mark the Elder points at stands on the ground it
                  names (the berry bush IS a berry bush — R.fertileKindAt),
                  on ground the village walks to; game 1 shows its whole
                  valley and no rival (berries, wood, stone, a house, a road
                  beside the lumber camp, a deer to hunt); game 2 is islands
                  and lakes — a home isle guarded by water, mountains and
                  wood, ground for a barracks, a range, a tower and the
                  three wall sections that close the land bridge (a scout
                  comes out of the wood beyond it, is shot down from the
                  tower, and a section is cut into a gate and opened), a
                  dock on the east shore, a shoal to fish and a far isle
                  with the stone and the gold seam the hall's storey wants;
                  game 3 (the battle) is the clan's grown town across a
                  river from the rival's walled one — the narrows a sapper
                  spans, the field the army musters on, the war camp's
                  ground over the river — and deals three of the six war
                  origins.
     THE TITLE    a fresh device sees one BEGIN (the game's name, N of 3) and
                  a small Skip; New Game, the board, the cards and Load are
                  put away; the next world waits behind the title, and BEGIN
                  opens THAT world.
     THE SCRIPT   each game is won by following the guide alone — real taps
                  at the points the Elder's hand shows, and nothing else —
                  and no line the Elder says runs past fifteen words.
     THE ENDINGS  the Elder has the last word on a hall win, game 1 asks the
                  chief's name (kept as the chief's), each win pays ONE card
                  of its tier, once ever (Bronze, Iron, Imperial), the end
                  screen's doors are the journey's, the win stays off the
                  world board, and a lost game 3 offers to try again.
     THE SKIP     two taps, and the ordinary title is back for good.
     OFF          a veteran device never meets it; an ordinary world carries
                  no scenario and no Elder.

   Run after touching js/prologue.js, js/scenarios.js, js/scenario-maps.js
   (or tools/scenarios/*.json), CFG.PROLOGUE / MODES.prologue_N, the build
   menu's allow list (ui.js), Screens' title / draft / end hooks or
   Deck.prologue.

     node tests/prologue.mjs      # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const res = {}, fails = [], errs = [];
// a name asked twice keeps both answers (a second game's check once overwrote the first's failing detail)
const ck = (n, ok, i) => { if (n in res) { let k = 2; while ((n + ' #' + k) in res) k++; n += ' #' + k; } res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
const W = 390, H = 844;

/* ---- 1. THE MAPS ARE THEIR SOURCES, BUILT ---- */
{
  let ok = true, out = '';
  try { out = execFileSync('node', [join(root, 'tools', 'scenario-maps.mjs'), '--check'], { encoding: 'utf8' }); }
  catch (e) { ok = false; out = String(e.stderr || e.message); }
  ck('theMapsAreTheirSourcesBuilt', ok, out.trim().slice(0, 120));
}

const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
// a page on a device: `done` = the games this device has already won
const page = async (q, done) => {
  const ctx = await b.newContext({ viewport: { width: W, height: H } });
  if (done) await ctx.addInitScript((d) => {
    try { if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('neo-prologue', JSON.stringify({ v: 1, at: Date.now() - 600000, veteran: false, done: d }));
      // a game 1 won is a chief named at its end (section 3 names one "Tester")
      if (d && d[1]) localStorage.setItem('neo-chief', 'Tester');
      sessionStorage.setItem('seeded', '1');
    } } catch (e) {}
  }, done);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + join(root, 'index.html') + (q || ''), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.Screens && Screens.current === 'title' && !document.getElementById('splash'), null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(500);
  return { p, ctx };
};

/* ---- 2. THE WORLDS: every mark on its own ground, within reach ---- */
{
  const { p, ctx } = await page('?prologue=0');
  const r = await p.evaluate(() => {
    const out = {};
    const tn = t => Object.keys(T).find(k => T[k] === t);
    for (const g of [1, 2, 3]) {
      const id = 'prologue_' + g;
      Scenarios.found(id);
      const sc = Scenarios.def(id), m = sc.marks || {}, W = CFG.W;
      // the hall's doorstep (tile indices) → the ground the village walks
      const home = Units.homeSteps('P').map(i => ({ x: i % W, y: (i / W) | 0 }));
      const reach = Path.reachFrom(home) || new Uint8Array(W * CFG.H);
      const has = i => !!reach[i];
      const near = (x, y) => { for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (MapGen.onBoard(xx, yy) && has(yy * W + xx)) return true; } return false; };
      const at = k => m[k] ? { k, t: tn(S.map.terrain[m[k][1] * W + m[k][0]]), x: m[k][0], y: m[k][1], reach: near(m[k][0], m[k][1]) } : null;
      // the ground alone: the lesson unlocks the card when its beat comes (Scenarios.unlock)
      const place = (key, k) => { if (!m[k]) return 'no mark'; Scenarios.unlock(key); const v = Bld.canPlace('P', key, m[k][0], m[k][1], { noCost: true, noSeal: true }); return v && v.ok ? 'ok' : (v && (v.code || v.why)); };
      const o = { scenario: S.scenario, mode: S.mode, marks: {}, rows: SCENARIO_MAPS['prologue_' + g].rows.length, home: home.length };
      // no burned village anywhere in the journey (its old home burned off the map)
      o.ruins = (S.ruins || []).length; o.rubble = 0;
      for (let i = 0; i < S.map.terrain.length; i++) if (S.map.terrain[i] === T.RUIN) o.rubble++;
      for (const k of Object.keys(m)) o.marks[k] = at(k);
      if (g === 1) {
        o.berryKind = m.berries ? R.fertileKindAt(m.berries[0], m.berries[1]) : null;
        o.build0 = Array.isArray(S.allow) ? S.allow.length : -1;
        o.house = place('house', 'houseSite');
        // the whole valley is known; the dormant rival is nowhere the village can see or walk
        let reachable = 0, seen = 0;
        for (let i = 0; i < S.map.terrain.length; i++) if (has(i)) { reachable++; if (S.map.explored[i]) seen++; }
        o.seen = seen / Math.max(1, reachable);
        const rb = S.buildings.filter(x => x.owner === 'A');
        let close = 99;
        for (const x of rb) for (let i = 0; i < S.map.terrain.length; i++) if (has(i)) close = Math.min(close, Math.hypot((i % W) - x.x, ((i / W) | 0) - x.y));
        // the valley is charted, but the dormant rival is never SEEN: not in sight, not remembered
        G.updateVisibility();
        o.rival = { n: rb.length, seen: rb.some(x => { for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const i = (x.y + dy) * W + x.x + dx; if (G.visibleAt(x.x + dx, x.y + dy) || (S.map.seenB && S.map.seenB[i])) return true; } return false; }), close: +close.toFixed(1) };
        o.build = Array.isArray(S.allow) ? S.allow.length : -1;
        /* TRIMMED TO ITS CORE (build 256): game 1 keeps no site and shows no build menu
           (its buildings are set out as ghosts to tap); the road, the hunt and the stations
           moved to game 2's opening (below) */
        o.sites = !!(Scenarios.RULES.prologue_1.strict && Scenarios.RULES.prologue_1.strict.sites);
        o.nomenu = !!Scenarios.RULES.prologue_1.nomenu;
        // the hall's storey, 500 wood and 500 stone (operator, build 195)
        o.hallCost = Scenarios.RULES.prologue_1.tc[2].cost;
        /* THE EASTER EGG (build 210, a playtest: "explored the starter map looking for easter
           eggs"): one of the ten relics lies by the south pond, charted from the first frame but
           found only when one of the clan SEES it; the find pays once and Mira says what it gave */
        const rl = S.relic;
        o.relic = rl ? { key: rl.key, found0: rl.found, sight: !!rl.sight, charted: !!S.map.explored[rl.y * W + rl.x], reach: near(rl.x, rl.y - 1) || near(rl.x + 1, rl.y + rl.h) } : null;
        if (rl) {
          const res = Relics.DEFS[rl.key].res, s0 = S.res[res] || 0, aside = Prologue.ASIDES.find(a => a.id === 'relic');
          o.relic.asideBefore = aside ? !!aside.test.call(Prologue) : null;
          const v = S.units.find(u => u.owner === 'P' && Units.isVillager(u)), vx = v.x, vy = v.y, demo0 = Screens._demo;
          Screens._demo = false;   // the probe's world stands behind the title: the find is a played world's
          v.x = rl.x + 1.5; v.y = rl.y - 1.5; G.updateVisibility();
          o.relic.found = rl.found; o.relic.gain = (S.res[res] || 0) - s0; o.relic.amount = rl.amount;
          G.updateVisibility();
          o.relic.paidOnce = (S.res[res] || 0) - s0 === rl.amount;
          o.relic.aside = aside ? !!aside.test.call(Prologue) : null;
          o.relic.text = aside ? aside.text : '';
          o.relic.words = o.relic.text.split(/\s+/).filter(Boolean).length;
          v.x = vx; v.y = vy; S.res[res] = s0; rl.found = 0; rl.amount = 0; G.updateVisibility();
          Screens._demo = demo0;
        }
      }
      if (g === 2) {
        o.berryKind = m.berries ? R.fertileKindAt(m.berries[0], m.berries[1]) : null;
        o.hall = Bld.tcOf('P') && Bld.tcOf('P').level;
        o.relic = !!S.relic;
        /* GAME 2 OPENS ON WHAT GAME 1 GAVE UP (build 256): the lumber camp on its grove's
           stumps, the quarry on its broken rock, the farm on picked soil beside the first
           house (a homestead), the road DRAGGED along one line from the camp's door past the
           quarry's (every stretch placeable, a road off the line refused until it is down),
           and a deer grazing in sight where a lodge may stand once it falls */
        o.stations = { lumber: place('lumber', 'grove'), quarry: place('quarry', 'rock'), farm: place('farm', 'fieldSite') };
        {
          const f0 = Bld.place('P', 'farm', m.fieldSite[0], m.fieldSite[1], { free: true, instant: true, noAutoAssign: true });
          o.stations.bond = !!f0 && Bld.homesteadMult(f0) > 1;
          S.buildings = S.buildings.filter(b => b !== f0); Bld._block = null;
        }
        const line = Scenarios.pathTiles(['roadFrom', 'roadTo']);
        const verdict = (x, y) => { const v = Bld.canPlace('P', 'road', x, y, { noCost: true, noSeal: true }); return v && v.ok ? 'ok' : (v && (v.code || v.why)); };
        const edge = (t, x0, y0, s) => (t[0] >= x0 && t[0] < x0 + s && (t[1] === y0 - 1 || t[1] === y0 + s)) || (t[1] >= y0 && t[1] < y0 + s && (t[0] === x0 - 1 || t[0] === x0 + s));
        o.road = { n: line.length, tiles: line.map(t => verdict(t[0], t[1])),
          camp: !!m.grove && line.some(t => edge(t, m.grove[0], m.grove[1], 1)),
          quarry: !!m.rock && line.some(t => edge(t, m.rock[0], m.rock[1], 1)) };
        let off = null;
        for (const t of line) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = t[0] + dx, y = t[1] + dy;
          if (!off && S.map.terrain[y * W + x] === T.GRASS && !Bld.at(x, y) && !line.some(q => q[0] === x && q[1] === y)) off = [x, y];
        }
        o.road.off = off ? verdict(off[0], off[1]) : 'no open ground beside the line';
        const laid = line.map(t => Bld.place('P', 'road', t[0], t[1], { free: true, noAutoAssign: true }));
        o.road.offAfter = off ? verdict(off[0], off[1]) : null;
        S.buildings = S.buildings.filter(b => !laid.includes(b)); Bld._block = null;
        G.updateVisibility();
        const deer = S.units.filter(u => u.owner === 'W' && u.kind === 'deer');
        const d0 = m.deer && deer.find(u => Math.hypot(u.x - m.deer[0] - 0.5, u.y - m.deer[1] - 0.5) < 1.5);
        o.deer = { n: deer.length, mark: !!d0, seen: !!(d0 && G.visibleAt(d0.x | 0, d0.y | 0)), reach: !!(d0 && near(d0.x | 0, d0.y | 0)),
          oneBlow: !!(d0 && d0.hp > 0 && d0.hp <= CFG.UNITS.villager.atk && d0.maxhp === d0.hp) };
        if (d0) { G.noteHunt(d0.x | 0, d0.y | 0); o.lodge = place('lodge', 'deer'); }
        /* ISLANDS AND LAKES (operator, build 184): the board's land in pieces
           the sea parts (4-connected, a few tiles or more), lakes the sea
           never reaches (water off the board's edge), and water a large
           share of the playable board */
        const wet = i => S.map.terrain[i] === T.WATER || S.map.terrain[i] === T.MOAT;
        const lab = new Int32Array(W * CFG.H).fill(-1), comps = [];
        for (let y = 1; y < CFG.H - 1; y++) for (let x = 1; x < W - 1; x++) {
          const i0 = y * W + x;
          if (lab[i0] >= 0) continue;
          const w0 = wet(i0), q = [i0], c = { wet: w0, n: 0, edge: false, home: false };
          lab[i0] = comps.length;
          while (q.length) {
            const i = q.pop(), xx = i % W, yy = (i / W) | 0;
            c.n++;
            if (xx <= 1 || yy <= 1 || xx >= W - 2 || yy >= CFG.H - 2) c.edge = true;
            if (has(i)) c.home = true;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = xx + dx, ny = yy + dy, j = ny * W + nx;
              if (!MapGen.onBoard(nx, ny) || lab[j] >= 0 || wet(j) !== w0) continue;
              lab[j] = comps.length; q.push(j);
            }
          }
          comps.push(c);
        }
        let water = 0, board = 0;
        for (let y = 1; y < CFG.H - 1; y++) for (let x = 1; x < W - 1; x++) { board++; if (wet(y * W + x)) water++; }
        o.isles = comps.filter(c => !c.wet && c.n >= 6).length;
        o.lakes = comps.filter(c => c.wet && !c.edge && c.n >= 4).length;
        o.water = +(water / board).toFixed(2);
        // the lessons' ground: the barracks, the range, the tower, a wall on the bridge
        o.barracks = place('barracks', 'barracksSite'); o.range = place('range', 'rangeSite');
        o.tower = place('tower', 'towerSite'); o.wall = place('wall', 'wallSite');
        /* THE BRIDGE CLOSED BY THREE SECTIONS (operator, build 187: "place it and
           then place the wall next to it, and then another wall … Then show an
           enemy coming to scout"): each of the line's tiles takes a wall, the
           scout's wood is the mainland the bridge joins, and the three sections
           standing cut it off from the hall's doorstep */
        const lineT = ['wall1', 'wall2', 'wall3'].map(k => m[k]).filter(Boolean);
        o.line = ['wall1', 'wall2', 'wall3'].map(k => place('wall', k));
        const sfI = m.scoutFrom ? m.scoutFrom[1] * W + m.scoutFrom[0] : -1;
        o.scoutWood = sfI >= 0 && has(sfI) && S.map.terrain[sfI] === T.GRASS;
        for (const [x, y] of lineT) Bld.place('P', 'wall', x, y, { free: true, noAutoAssign: true });
        const shut = Path.reachFrom(home, true);
        o.lineShuts = lineT.length === 3 && sfI >= 0 && !!shut && !shut[sfI];
        /* THE DOCK AND THE ISLE (build 196: "you'll really need to spend some time on teaching
           the player the dock"): the dock's ground on the east shore, a shoal to fish in the
           water it opens on, and the isle the transport lands on — its gold seam and its stone,
           out of reach on foot and one water away by boat; and the guards the nature lines name,
           a mountain and a thick wood (build 196: "using water and mountains as a natural defense") */
        const ti = k => m[k] ? S.map.terrain[m[k][1] * W + m[k][0]] : -1;
        o.dock = place('dock', 'dockSite');
        o.shoal = m.shoal ? { t: tn(ti('shoal')), fish: !!Units.fishableTile(m.shoal[0], m.shoal[1]) } : null;
        o.isle = ['islet', 'isletShore', 'gold', 'stone'].map(k => m[k] ? { k, t: tn(ti(k)), foot: near(m[k][0], m[k][1]) } : { k, t: 'no mark', foot: true });
        const body = new Uint8Array(W * CFG.H), q = [], wetW = i => S.map.terrain[i] === T.WATER;
        if (m.dockSite) for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) {
          const x = m.dockSite[0] + dx, y = m.dockSite[1] + dy, i = y * W + x;
          if (MapGen.onBoard(x, y) && wetW(i) && !body[i]) { body[i] = 1; q.push(i); }
        }
        while (q.length) {
          const i = q.pop(), x = i % W, y = (i / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, j = ny * W + nx; if (MapGen.onBoard(nx, ny) && !body[j] && wetW(j)) { body[j] = 1; q.push(j); } }
        }
        o.sail = { shore: !!(m.isletShore && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => body[(m.isletShore[1] + dy) * W + m.isletShore[0] + dx])),
          shoal: !!(m.shoal && body[m.shoal[1] * W + m.shoal[0]]) };
        o.guards = { mtn: tn(ti('mtn')), woods: tn(ti('woods')) };
        /* A LITTLE STONE AT HOME (build 196): the far isle's deposit is the hall's, but one
           rock at the mountain's foot keeps a player who spent the stores' stone (a road, a
           lumber camp) able to raise the tower — never enough for the hall by itself */
        o.homeStone = m.homeStone ? { t: tn(ti('homeStone')), stock: S.map.resAmount[m.homeStone[1] * W + m.homeStone[0]], foot: near(m.homeStone[0], m.homeStone[1]) } : null;
        o.hallStone = ((Scenarios.RULES.prologue_2.tc || {})[3] || { cost: {} }).cost.stone || 0;
        /* NOTHING GRAZES ON THE SEAM (build 197): a deer put on the far isle wandered over
           the gold seam, and the claim's tap landed on it and sent the villager hunting */
        o.seamBeasts = m.gold ? S.units.filter(u => u.owner === 'W' && Math.hypot(u.x - m.gold[0] - 0.5, u.y - m.gold[1] - 0.5) < 6).length : -1;
      }
      if (g === 3) {
        /* THE RECKONING (build 196: "create a pitched battle between the two villages, but set
           it up in the way where the player is set up for Success"): the clan's grown town on
           the south bank (a third storey, the yards to raise), the river between, its narrows
           the one place a bridge spans, the field and the war camp's ground beyond it, and the
           rival's walled town — a wall, its gate, two towers, a barracks and the hall — each
           where the guide's lines point */
        const ti = k => m[k] ? S.map.terrain[m[k][1] * W + m[k][0]] : -1;
        o.hall = Bld.tcOf('P') && Bld.tcOf('P').level;
        o.workshop = place('siege', 'workshopSite'); o.stable = place('stable', 'stableSite');
        o.hand = (S.draft && S.draft.hand || []).map(c => c.key);
        o.pool = CFG.PROLOGUE.ORIGINS.slice();
        o.rivalSeen = S.buildings.some(x => x.owner === 'A' && x.key === 'tc' && S.map.explored[x.y * W + x.x]);
        const aAt = (k, key) => { if (!m[k]) return 'no mark'; const b = Bld.at(m[k][0], m[k][1]); return !b ? 'nothing' : b.owner === 'A' && b.key === key ? 'ok' : b.owner + ' ' + b.key; };
        o.line = { breach: aAt('breach', 'wall'), gate: aAt('gate', 'gate'), towerW: aAt('towerW', 'tower'), towerE: aAt('towerE', 'tower'), hall: aAt('rivalHall', 'tc') };
        o.yard = S.buildings.some(b => b.owner === 'A' && b.key === 'barracks');
        o.river = { river: tn(ti('river')), narrows: tn(ti('narrows')), span: !!(m.narrows && Terraform.bridgeCrossing(m.narrows[0], m.narrows[1], 'P')),
          muster: !!(m.muster && near(m.muster[0], m.muster[1])), field: !!(m.field && near(m.field[0], m.field[1])), camp: !!(m.campSite && near(m.campSite[0], m.campSite[1])) };
        // …and one bridge at the narrows opens the field to the army's feet
        if (m.narrows) Bld.buildBridge('P', m.narrows[0], m.narrows[1]);
        Bld._block = null;
        const after = Path.reachFrom(home) || new Uint8Array(W * CFG.H);
        o.river.bridged = !!(m.field && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => after[(m.field[1] + dy) * W + m.field[0] + dx]));
        o.camp = place('warcamp', 'campSite');
      }
      out[g] = o;
    }
    return out;
  });
  const g1 = r[1], g2 = r[2], g3 = r[3];
  const markOn = (o, k, terr) => !!(o.marks[k] && o.marks[k].t === terr && o.marks[k].reach);
  ck('eachWorldIsItsOwnScenarioAndMode', [1, 2, 3].every(g => r[g].scenario === 'prologue_' + g && r[g].mode === 'prologue_' + g && r[g].rows === 38 && r[g].home > 0),
    [1, 2, 3].map(g => r[g].scenario + '/' + r[g].mode + ' ' + r[g].rows + ' rows, ' + r[g].home + ' doorstep tiles').join(', '));
  ck('gameOnesBerryBushIsABerryBushWithinReach', markOn(g1, 'berries', 'FERTILE') && g1.berryKind === 'berry', JSON.stringify(g1.marks.berries) + ' ' + g1.berryKind);
  ck('gameOnesWoodAndHouseSiteAreWhereTheGuideSays', markOn(g1, 'forest', 'FOREST') && g1.house === 'ok', JSON.stringify(g1.marks.forest) + ' house ' + g1.house);
  // game 1 teaches all three goods (operator, build 184: "Move wood, food and stone education to level 1")
  ck('andItsGreyRocksAreStoneWithinReach', markOn(g1, 'stone', 'HILLS'), JSON.stringify(g1.marks.stone));
  /* THE OLD HOME BURNED OFF THE MAP (operator, build 183: "it doesn't make sense to
     build a new villager next to the burned out village … Removed all the burned out
     buildings"): no journey world lays ruins or their rubble ground */
  ck('noJourneyWorldOpensBesideABurnedVillage', [1, 2, 3].every(g => r[g].ruins === 0 && r[g].rubble === 0),
    [1, 2, 3].map(g => `game ${g}: ${r[g].ruins} ruins, ${r[g].rubble} rubble tiles`).join('; '));
  ck('gameOneShowsItsWholeValleyAndNoRival', g1.seen >= 0.999 && !g1.rival.seen && g1.rival.close >= 5 && g1.build0 === 0,
    `charted ${(g1.seen * 100).toFixed(1)}%, rival halls ${g1.rival.n} seen ${g1.rival.seen} nearest walkable ${g1.rival.close}, menu ${g1.build0}`);
  /* GAME 2 IS ISLANDS AND LAKES (operator, build 184: "Make the level 2 map totally
     different from the last one. It should be something like islands and lakes") */
  ck('gameTwoIsIslandsAndLakes', g2.isles >= 4 && g2.lakes >= 2 && g2.water >= 0.35,
    `${g2.isles} land masses, ${g2.lakes} lakes, water ${g2.water} of the board`);
  ck('andOpensGrownWithNoRelic', g2.hall === 2 && !g2.relic && markOn(g2, 'berries', 'FERTILE') && g2.berryKind === 'berry',
    `hall ${g2.hall}, relic ${g2.relic}, berries ${JSON.stringify(g2.marks.berries)}, berry ${g2.berryKind}`);
  ck('gameTwosDockStandsOnTheEastShoreBesideAShoal', g2.dock === 'ok' && g2.shoal && g2.shoal.t === 'WATER' && g2.shoal.fish && g2.sail.shoal,
    `dock ${g2.dock}, shoal ${JSON.stringify(g2.shoal)}, in the dock's water ${g2.sail.shoal}`);
  ck('andItsIsleIsReachedOnlyByBoat', g2.isle.every(x => x.t !== 'no mark' && !x.foot) && g2.isle.find(x => x.k === 'gold').t === 'GOLDORE'
    && g2.isle.find(x => x.k === 'stone').t === 'HILLS' && g2.sail.shore, JSON.stringify(g2.isle) + ' shore by boat ' + g2.sail.shore);
  // "Thick woods and berry bushes block the way too": its mark stands on one of the two
  ck('andTheMountainAndTheWoodsItsLinesNameAreThere', g2.guards.mtn === 'MOUNTAIN' && ['FOREST', 'FERTILE'].includes(g2.guards.woods), JSON.stringify(g2.guards));
  ck('andTheHomeIsleKeepsALittleStone', !!g2.homeStone && g2.homeStone.t === 'HILLS' && g2.homeStone.foot && g2.homeStone.stock >= 45 && g2.homeStone.stock < g2.hallStone,
    JSON.stringify(g2.homeStone) + ' (the hall wants ' + g2.hallStone + ')');
  ck('andNothingGrazesOnTheGoldSeam', g2.seamBeasts === 0, `wild beasts within 6 tiles of the seam: ${g2.seamBeasts}`);
  ck('gameTwosLessonsStandWhereTheGuideSays', ['barracks', 'range', 'tower', 'wall'].every(k => g2[k] === 'ok'),
    ['barracks', 'range', 'tower', 'wall'].map(k => k + ' ' + g2[k]).join(', '));
  ck('andItsThreeWallSectionsCloseTheLandBridge', g2.line.every(v => v === 'ok') && g2.scoutWood && g2.lineShuts,
    `sections ${g2.line.join(', ')}; scout's wood on the mainland ${g2.scoutWood}; closed by the three ${g2.lineShuts}`);
  // the road and the hunt moved to game 1 (operator, build 195)
  /* build 199: the road is a dragged LINE joining the camp, the hall and the farm (it was one
     stretch beside the camp, "a single individual road in front of the town center") */
  ck('gameTwosRoadJoinsTheCampAndTheQuarry', g2.road.n >= 3 && g2.road.tiles.every(v => v === 'ok') && g2.road.camp && g2.road.quarry,
    JSON.stringify(g2.road) + ' ' + JSON.stringify([g2.marks.roadFrom, g2.marks.roadTo]));
  ck('andARoadGoesOnlyOnItsLineUntilTheLineIsDown', g2.road.off === 'lesson' && g2.road.offAfter === 'ok', `beside the line: ${g2.road.off}, once it is laid: ${g2.road.offAfter}`);
  ck('andItsStationsStandOnTheGroundItWasWorked', g2.stations.lumber === 'ok' && g2.stations.quarry === 'ok' && g2.stations.farm === 'ok' && g2.stations.bond,
    JSON.stringify(g2.stations));
  ck('andItsDeerGrazesInSightWhereALodgeMayStand', g2.deer.mark && g2.deer.seen && g2.deer.reach && g2.lodge === 'ok', JSON.stringify(g2.deer) + ' lodge ' + g2.lodge);
  /* build 185: at a deer's 20 health a villager's hunt bolted it from blow to
     blow, away from the hunter and so from the hall — three hunts in ten ended
     11+ tiles out, and the lodge with them. The lesson deer falls to the first */
  ck('andFallsToTheFirstBlowWhereItGrazes', g2.deer.oneBlow, JSON.stringify(g2.deer));
  ck('gameOneKeepsNoSiteAndShowsNoBuildMenu', !g1.sites && g1.nomenu, JSON.stringify({ sites: g1.sites, nomenu: g1.nomenu }));
  ck('gameOneHidesARelicThatIsSeenToBeFound', !!g1.relic && g1.relic.key === 'shrine' && g1.relic.sight && g1.relic.charted && g1.relic.reach && !g1.relic.found0 && g1.relic.asideBefore === false
    && g1.relic.found > 0 && g1.relic.gain > 0 && g1.relic.paidOnce, JSON.stringify(g1.relic));
  ck('andMiraSaysWhatItGave', g1.relic && g1.relic.aside === true && /Wayside Shrine/.test(g1.relic.text) && g1.relic.text.includes(String(g1.relic.amount)) && g1.relic.words <= 15,
    g1.relic && g1.relic.text);
  // build 256: priced for four hands gathering by hand (it was 500 wood, 350 food, 500 stone, earned by the stations)
  /* FOOD BUYS HANDS (build 257 — the operator: "Food shouldn't be a requirement for the hall. How
     about using the time to create new villagers and send them to increase the amounts they're
     collecting"): the storey asks wood and stone alone, and the berries pay for the hands */
  ck('andGameOnesHallAsksForWoodAndStoneAlone', g1.hallCost && g1.hallCost.wood === 200 && !g1.hallCost.food && g1.hallCost.stone === 110, JSON.stringify(g1.hallCost));
  ck('gameThreesYardsStandWhereTheGuideSays', g3.hall === 3 && g3.workshop === 'ok' && g3.stable === 'ok' && g3.camp === 'ok',
    `hall ${g3.hall}, workshop ${g3.workshop}, stable ${g3.stable}, war camp ${g3.camp}`);
  ck('andTheirLineIsAWallAGateTwoTowersABarracksAndAHall', Object.values(g3.line).every(v => v === 'ok') && g3.yard, JSON.stringify(g3.line) + ' barracks ' + g3.yard);
  ck('andTheRiverStopsTheMarchUntilABridgeSpansItsNarrows', g3.river.river === 'WATER' && g3.river.narrows === 'WATER' && g3.river.span && g3.river.muster
    && !g3.river.field && !g3.river.camp && g3.river.bridged, JSON.stringify(g3.river));
  ck('gameThreeDealsThreeOfTheSixFriendlyOrigins', g3.hand.length === 3 && g3.hand.every(k => g3.pool.includes(k)) && g3.rivalSeen,
    `${g3.hand.join(', ')} of ${g3.pool.join(', ')}; rival hall shown ${g3.rivalSeen}`);
  /* EVERY LINE IS SHORT: each beat's ask, its waiting-on-goods lines (a hand
     to send, every hand on it), its builders' and its waiting lines, every
     aside, the line that asks a gathering beat again, and the draft's. (The
     praise for a deed rides on the next line only while the two fit —
     Prologue._show — so it is held by the game itself.) */
  /* …with the chief's name in them (build 200): every line that says it is
     measured holding a name of two words */
  const lines = await p.evaluate(() => {
    const out = [], P = Prologue, txt = (t, a) => typeof t === 'function' ? t.call(P, a) : t;
    let was = null; try { was = localStorage.getItem('neo-chief'); localStorage.setItem('neo-chief', 'Rowan Ashford'); } catch (e) {}
    for (const g of [1, 2, 3]) {
      Scenarios.found('prologue_' + g);
      P.onWorldChange();
      for (const bt of P._beats) {
        for (const [k, t] of [['', txt(bt.text)], [':hold', bt.hold && txt(bt.hold, false)], [':holdWait', bt.hold && txt(bt.hold, true)],
          [':hands', txt(bt.handsText)], [':wait', txt(bt.wait)], [':gwait', txt(bt.gwait)], [':praise', txt(bt.praise)]]) if (t || k === '') out.push({ g, id: bt.id + k, t });
      }
      for (const a of P.ASIDES) out.push({ g, id: 'aside:' + a.id, t: txt(a.text) });
      out.push({ g, id: 'gatherLine', t: P.gatherLine() });
      if (P.endLines) P.endLines(g).forEach(([t], i) => out.push({ g, id: 'end' + i, t }));
    }
    out.push({ id: 'draft', t: P.DRAFT_LINE });
    try { if (was == null) localStorage.removeItem('neo-chief'); else localStorage.setItem('neo-chief', was); } catch (e) {}
    return out;
  });
  const long = lines.filter(l => !l.t || String(l.t).split(/\s+/).filter(Boolean).length > 15);
  ck('noLineTheGuideSaysRunsPastFifteenWords', lines.length > 40 && !long.length, long.length ? long.map(l => l.g + ':' + l.id + ' "' + l.t + '"').join('; ') : lines.length + ' lines');
  /* THE CHIEF'S NAME IN HER MOUTH (operator, build 200: "Whatever the player names
     themselves at the end of level one, can we dynamically insert it into this first
     text box in level two as well as maybe sprinkle it throughout a few other places
     in level two and level three"): game 2 opens on it, and a few lines of games 2
     and 3 carry it; with no name chosen she says "chief" as before, never the
     stand-in name she offers in the box, and a name typed with the title on it is
     not hailed twice */
  const named = lines.filter(l => /Chief Rowan Ashford/.test(l.t));
  const hail = await p.evaluate(() => {
    const P = Prologue, at = v => { try { if (v == null) localStorage.removeItem('neo-chief'); else localStorage.setItem('neo-chief', v); } catch (e) {} return [P.hail(), P.hail(true)]; };
    let was = null; try { was = localStorage.getItem('neo-chief'); } catch (e) {}
    const r = { none: at(null), plain: at('Ada'), titled: at('chief Rob'), spaced: at('  Ada   Lovelace ') };
    at(was);
    return r;
  });
  ck('gameTwoOpensOnTheChiefsName', named.some(l => l.g === 2 && l.id === 'welcome' && /^Welcome back, Chief Rowan Ashford\./.test(l.t)), named.map(l => l.g + ':' + l.id).join(', '));
  ck('andAFewLinesOfGamesTwoAndThreeCarryIt', named.filter(l => l.g === 2).length >= 3 && named.filter(l => l.g === 3).length >= 3 && !named.some(l => l.g === 1),
    named.map(l => l.g + ':' + l.id + ' "' + l.t + '"').join('; '));
  /* SHE NAMES THE GOOD THAT IS SHORT (operator, build 202, on game 3's bridge:
     "it needs more wood but actually what you need is more Stone … whenever
     you're short a RESOURCE, the notification from Mira should be intelligent
     about what RESOURCE you're short of"): every held beat of the three games,
     each good of its own price short in turn and the rest plentiful, is held
     (its price is what gates it) and its first sentence names THAT good and no
     other — gold included, which no hand gathers */
  const short = await p.evaluate(() => {
    const P = Prologue, bad = [], GOODS = { food: /berr(y|ies)|\bfood\b/i, wood: /\bwood|timber|\btrees?\b/i, stone: /\bstone|\brocks?\b/i, gold: /\bgold\b/i };
    let n = 0;
    for (const g of [1, 2, 3]) {
      Scenarios.found('prologue_' + g); P.onWorldChange();
      P._beats.forEach((bt, i) => {
        if (!bt.hold) return;
        S.pro.i = i;
        const cost = P.goalCost(bt) || {};
        for (const r of ['food', 'wood', 'stone', 'gold']) {
          if (!cost[r]) continue;
          S.res = { food: 99999, wood: 99999, stone: 99999, gold: 99999 }; S.res[r] = Math.max(0, cost[r] - 1); P._needS = null;
          const line = typeof bt.hold === 'function' ? bt.hold.call(P, false) : bt.hold;
          const first = String(line).split(/(?<=[.!?])\s+/)[0] || '', hits = Object.keys(GOODS).filter(k => GOODS[k].test(first));
          const held = bt.when ? !bt.when.call(P) : true;
          n++;
          if (!held || hits.length !== 1 || hits[0] !== r) bad.push(g + ':' + bt.id + ' short of ' + r + (held ? '' : ' (not held)') + ' → "' + line + '"');
        }
      });
    }
    return { n, bad };
  });
  ck('heldLinesNameTheGoodThatIsShort', short.n > 40 && !short.bad.length, short.bad.join('; ') || short.n + ' shortfalls named');
  ck('andWithNoNameSheSaysChief', JSON.stringify(hail) === JSON.stringify({ none: ['chief', 'Chief'], plain: ['Chief Ada', 'Chief Ada'], titled: ['Chief Rob', 'Chief Rob'], spaced: ['Chief Ada Lovelace', 'Chief Ada Lovelace'] }),
    JSON.stringify(hail));
  /* HER FACES (operator, build 181: "a younger woman … double or triple the
     number of images … more diversity in the character"): nine faces of one
     woman, each a 256px picture on disk (her 128px master doubled), hard
     pixels only, and every face a line asks for is one of them */
  const fc = await p.evaluate(() => {
    const P = Prologue, want = new Set(['neutral', 'pleased', 'proud', 'excited', 'thinking', 'point']);
    for (const g of [1, 2, 3]) {
      Scenarios.found('prologue_' + g); P.onWorldChange();
      for (const bt of P._beats) for (const f of [bt.face, bt.holdFace, bt.waitFace]) if (f) want.add(f);
    }
    for (const a of P.ASIDES) if (a.face) want.add(a.face);
    const dom = P._dom();
    return { name: P.NAME, faces: P.FACES, want: [...want], label: dom.elder.getAttribute('aria-label'), shown: dom.root.querySelector('.peName').textContent };
  });
  const png = f => {
    const b = readFileSync(join(root, f));
    if (b.readUInt32BE(12) !== 0x49484452) return { err: 'not a PNG' };
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20), ct = b[25];
    let soft = 0, trns = null;
    for (let o = 8; o < b.length - 8;) {
      const n = b.readUInt32BE(o), t = b.toString('ascii', o + 4, o + 8);
      if (t === 'tRNS') { trns = b.subarray(o + 8, o + 8 + n); for (const v of trns) if (v !== 0 && v !== 255) soft++; }
      o += 12 + n;
    }
    return { w, h, ct, soft, trns: !!trns };
  };
  const bad = [];
  for (const [k, url] of Object.entries(fc.faces)) {
    const f = url.split('?')[0];
    if (!existsSync(join(root, f))) { bad.push(k + ': missing'); continue; }
    const m = png(f);
    if (m.err || m.w !== 256 || m.h !== 256) bad.push(`${k}: ${m.err || m.w + 'x' + m.h}`);
    else if (m.ct !== 3 && m.ct !== 0 && m.ct !== 2) bad.push(`${k}: colour type ${m.ct} (ship a palette PNG)`);
    else if (m.soft) bad.push(`${k}: ${m.soft} half-transparent palette entries`);
  }
  const missing = fc.want.filter(f => !fc.faces[f]);
  ck('herNineFacesAreDrawnAndEveryLineWearsOne', Object.keys(fc.faces).length >= 9 && !bad.length && !missing.length,
    bad.concat(missing.map(f => 'no face "' + f + '"')).join('; ') || Object.keys(fc.faces).join(', '));
  ck('andTheCardNamesHer', fc.name === 'Mira' && fc.shown === 'Mira' && /Mira/.test(fc.label || ''), JSON.stringify({ name: fc.name, shown: fc.shown, label: fc.label }));
  await ctx.close();
}

/* THE GUIDE, FOLLOWED — and timed (operator, build 181: "the next thing
   that you're supposed to do … can take between two and three seconds to
   pop up … shoot for a second at Max"). The real loop's sim is held; only
   the follower moves the world, on the script's own clock. A person taps
   the PULSE as it is DRAWN (#proRing shown — a covered target is not ringed
   until the look brings it out), a reaction time after it appears, once
   the camera has settled; the first of the hand's taps when nothing is
   rung. After every tap the guide must answer within a second: a new line,
   a ring on something else, a card's act — or, on a line that only waits,
   the ring let go. And the ring is never drawn where a tap cannot land. */
const READ = () => {
  const P = Prologue, line = P._aside || P._shown, E = P._el;
  try { P.frame(0.016); } catch (e) {}
  let rb = line && line.ring ? line : (P._aside && P._aside.keepRing ? P._shown : null);
  try { if (rb && P._stale(rb)) rb = null; } catch (e) {}
  let raw = null;
  try { raw = rb && rb.ring ? rb.ring.call(P) : null; } catch (e) {}
  const drawn = !!(E && E.ring.style.display !== 'none');
  const r = raw && drawn ? P._resolve(raw) : null;
  // a ring on the minimap (game 2's map lesson: a point on #mini) is keyed by the map's own pixel
  const kOf = t => t.mini ? 'mini:' + t.mini.join(',') : t.sel ? 'sel:' + t.sel : t.u !== undefined ? 'u:' + t.u : 'tile:' + Math.floor(t.x) + ',' + Math.floor(t.y);
  const key = r ? kOf(raw) : null;
  // where the drawn ring stands, a tap must land on the world (or on the element it rings)
  let blocked = null;
  /* a ring drawn past the screen's edge (a card scrolled out of the menu) is one no
     tap can reach — but for the moment its target is sliding in: the guide brings a
     ringed build card into view with a smooth scroll (UI.cardIntoView), and the
     deck's sheet rises from below the screen (an animation on it or on the card);
     the ring rides either in. Past that beat a ring still off the screen is a fault */
  const offScreen = r && (r.x < 0 || r.y < 0 || r.x > innerWidth || r.y > innerHeight);
  const tEl = offScreen && raw.sel ? document.querySelector(raw.sel) : null;
  const moving = t => { try { return !!t && document.getAnimations().some(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.contains && a.effect.target.contains(t)); } catch (e) { return false; } };
  const cs = P._cardSt, sliding = offScreen && raw.sel && ((cs && cs.sel === raw.sel && !cs.seen && performance.now() - cs.at < 1500) || moving(tEl));
  if (offScreen && !sliding) blocked = 'off the screen';
  else if (r && !offScreen) {
    const el = document.elementFromPoint(r.x, r.y);
    if (raw.sel || raw.mini) { const t = document.querySelector(raw.sel || '#mini'); if (el && t && !t.contains(el)) blocked = el.id || String(el.className); }
    else if (el && el.id !== 'c') blocked = el.id || String(el.className);
  }
  let taps = [];
  try { taps = rb && rb.taps ? (rb.taps.call(P) || []).map(t => { const q = P._resolve(t); return q && (q.rect || P._open(q.x, q.y)) ? { x: Math.round(q.x), y: Math.round(q.y), u: t.u !== undefined, k: kOf(t), to: q.to ? { x: Math.round(q.to.x), y: Math.round(q.to.y) } : null } : null; }).filter(Boolean) : []; } catch (e) {}
  /* a line whose instruction NAMES a good ("Send someone to gather berries",
     "Now send someone to cut wood", "…the grey rocks for stone", "A villager
     needs more food. Gather it at the berries.") and a ring drawn on a tile of
     ANOTHER good is the fault the operator met in game 1 (build 185): said
     berries, rang a tree. The instruction is the line's last sentence (the
     first may be a callback — "Berries for tonight." — or the praise of the
     deed before); a sentence naming no good, or two, is not judged */
  const said = E ? E.txt.textContent : '';
  const last = said.split(/(?<=[.!?])\s+/).filter(Boolean).pop() || '';
  const GOODS = { food: /berr(y|ies)|\bfood\b/i, wood: /\bwood|timber|\btrees?\b/i, stone: /\bstone|\brocks?\b/i, gold: /\bgold\b/i };
  const hits = Object.keys(GOODS).filter(k => GOODS[k].test(last));
  const named = hits.length === 1 ? hits[0] : null;
  let wrong = null;
  if (named && r && raw && raw.x !== undefined && !raw.sel) {
    const g = CFG.GATHER[S.map.terrain[(raw.y | 0) * CFG.W + (raw.x | 0)]];
    if (g && g.res !== named) wrong = `said ${named}, rang ${g.res}`;
  }
  /* …and never a GREY button (build 289 — "not tell you to do something if you physically
     can't"): a ring on a control that would only refuse, but for the lesson that is about one */
  const gEl = r && raw && raw.sel ? document.querySelector(raw.sel) : null;
  const grey = gEl && line.id !== 'greyed' && (gEl.classList.contains('cant') || gEl.disabled) ? raw.sel : null;
  return { over: !!S.over, id: line ? (P._aside ? 'aside:' : '') + line.id : '', phase: (line && line.phase) || '', auto: !!(line && line.auto), wrong, grey,
    goal: E && E.goal.style.display !== 'none' ? E.goal.textContent : '', gliding: !!P._gliding,
    txt: E ? E.txt.textContent : '', open: !!(E && E.elder.style.display !== 'none' && E.root.style.display !== 'none'),
    // a DRAG's ring carries where it ends (game 1's road, build 199): the follower drags it, as a person does
    key, ring: r ? { x: Math.round(r.x), y: Math.round(r.y), to: r.to ? { x: Math.round(r.to.x), y: Math.round(r.to.y) } : null } : null, blocked, taps, vil: !!P.selVil(), clk: P.now() / 1000,
    acting: !!((window.Deck && Deck.acting && Deck.acting()) || (window.DeckUI && DeckUI.playing)),
    // how long nobody has touched the game — the idle hand's own clock (Prologue._lastIn: a tap or a new line)
    idle: (P.now() - (P._lastIn || 0)) / 1000,
    played: S.deck && S.deck.played ? S.deck.played.length : 0,
    // the granary and the soldiers it feeds: a famine walks a soldier off (Units.desertHungry)
    food: S.res ? Math.round(S.res.food) : 0, troops: S.units.filter(u => u.owner === 'P' && Units.isMilitary(u) && Units.mortal(u)).length };
};
const follow = async (p, maxT) => {
  // the hand's wait is the game's own (SPACE[g].idle: 6 s, 9 s, 14 s by game)
  const RT = 0.6, RETRY = 4, ANSWER = 1.0, HAND = await p.evaluate(() => Prologue.space().idle / 1000);
  await p.evaluate(() => {
    if (G.__realStep) return;
    G.__realStep = G.simStep;
    G.simStep = function (a, c) { if (!window.__mine) return; return G.__realStep.call(this, a, c); };
  });
  /* A PAUSED WORLD STANDS STILL, AS THE REAL LOOP LEAVES IT (G.frame steps
     nothing while S.paused): the deck's sheet holds it, and so does a raised
     Wonder's marvel, whose 7 s are REAL time before the run is called. Stepped
     through that hold, the world ran on and the rival's own Wonder could land
     inside the player's victory beat — on a fast runner the 7 s were ~800 sim-s
     of it (CI, build 181: "rival_wonder" at 1044 s with the player's Wonder
     standing since ~250 s). So a paused world is waited out in real time, and
     the follower's clock (`off`) runs on through the wait — a person's
     reaction and the second the guide has to answer are counted there too. */
  let off = 0;
  const step = async sec => {
    const ran = await p.evaluate(sec => {
      if (S && S.paused && !S.over) return false;
      window.__mine = true; try { for (let i = 0; i < Math.round(sec / 0.05); i++) G.simStep(0.05, 0.05); } finally { window.__mine = false; }
      return true;
    }, sec);
    if (!ran) { const w = Math.min(sec, 0.25); await p.waitForTimeout(w * 1000); off += w; }
  };
  const read = async () => { const r = await p.evaluate(READ); r.clk += off; return r; };
  const seen = [], slow = [], blocked = [], wrong = [], grey = [], said = new Set(), drags = [];
  let clicks = 0, last = '', lastKey = null, keySince = 0, lastTap = null, pend = null, minFood = Infinity;
  const taps = [];   // when each tap landed (s of play), with the line it answered
  let st = await read();
  const t0 = st.clk;
  for (let k = 0; k < 20000 && !st.over && st.clk - t0 < maxT; k++) {
    if (st.id && st.id !== last) { seen.push({ id: st.id, t: Math.round(st.clk - t0) }); last = st.id; }
    if (st.open && st.txt && !said.has(st.txt)) said.add(st.txt);
    if (st.food < minFood) minFood = st.food;
    if (st.blocked && blocked.length < 6) blocked.push(`${st.clk.toFixed(1)}s ${st.id} ${st.key} under ${st.blocked}`);
    if (st.wrong && wrong.length < 6) wrong.push(`${st.clk.toFixed(1)}s ${st.id}: ${st.wrong} ("${st.txt}")`);
    // a price paid a moment ago greys its button for the tick before the next line: a second's grace
    if (st.grey && st.key === lastKey && st.clk - keySince > 1 && !(pend && pend.key === st.key) && grey.length < 6) grey.push(`${st.clk.toFixed(1)}s ${st.id}: ${st.grey}`);
    if (st.key !== lastKey) { lastKey = st.key; keySince = st.clk; }
    // the look's glide is real time a person spends waiting: counted against the second, the sim held
    if (pend && st.gliding) {
      const w0 = Date.now();
      await p.waitForFunction(() => !Prologue._gliding, null, { timeout: 3000, polling: 20 }).catch(() => {});
      pend.extra = (pend.extra || 0) + (Date.now() - w0) / 1000;
      st = await read();
      continue;
    }
    if (pend) {
      const dt = st.clk - pend.t0 + (pend.extra || 0);
      const waits = !st.key && (st.phase === 'wait' || st.phase === 'gwait' || st.auto || !st.id);
      // a tap that counts toward the goal (one of three soldiers) is answered by the tally moving
      const answered = (st.open && st.txt !== pend.txt) || (st.key && st.key !== pend.key) || (waits && st.key !== pend.key) || st.acting || st.goal !== pend.goal;
      if (answered) pend = null;
      else if (dt > ANSWER + 0.05) { slow.push(`${pend.t0.toFixed(1)}s [${pend.line}] ${pend.key}: nothing for ${dt.toFixed(1)} s`); pend = null; }
    }
    // the drawn ring; with none, the hand's taps — seen only once the idle hand comes (Prologue.IDLE_MS)
    /* …measured as the game measures it, from the last touch or the last line: counted from
       the ring's last change instead, a hand idle since the battle's long waiting lines tapped
       the next line's targets before its own ring (or the hand) was ever shown */
    let q = st.ring ? [{ x: st.ring.x, y: st.ring.y, k: st.key }] : (st.idle >= HAND ? st.taps : []);
    if (!st.ring && q.length > 1 && q[0].u && st.vil) q = q.slice(1);
    const tg = q[0];
    const again = lastTap && tg && lastTap.k === tg.k && st.clk - lastTap.t >= RETRY;
    if (tg && st.clk - keySince >= RT && (!lastTap || lastTap.k !== tg.k || again)) {
      // a person waits for the view to settle, then taps the target where it now is
      await p.waitForFunction(() => !Prologue._gliding, null, { timeout: 2000, polling: 30 }).catch(() => {});
      await p.waitForTimeout(60);
      const fr = await read();
      const q2 = fr.ring && fr.key === tg.k ? fr.ring : fr.taps.find(t => t.k === tg.k);
      const outOf = q => q.x < 4 || q.y < 4 || q.x > W - 4 || q.y > H - 4;
      if (!q2 || outOf(q2) || (q2.to && outOf(q2.to))) { st = fr; if (!q2) continue; }
      else {
        /* a ring with a far end is a DRAG (the road): pressed on the near ring, carried
           along the gold dashes, lifted on the far one — a tap there lays one stretch */
        if (q2.to) {
          await p.mouse.move(q2.x, q2.y); await p.mouse.down();
          await p.mouse.move(q2.to.x, q2.to.y, { steps: 12 }); await p.mouse.up();
          drags.push({ t: Math.round(fr.clk - t0), line: fr.id, k: tg.k });
        } else await p.mouse.click(q2.x, q2.y);
        clicks++; taps.push({ t: fr.clk - t0, line: fr.id });
        lastTap = { t: fr.clk, k: tg.k };
        pend = { t0: fr.clk, key: tg.k, txt: fr.txt, goal: fr.goal, line: fr.id };
        await p.waitForTimeout(40);
        st = await read();
        continue;
      }
    }
    /* a card's act plays on the page's clock (Deck.acting: the legion's champions march out
       of the hall in their beams): the world runs with it in real time, as it does for a
       person — stepped a whole sim second at a time the act was 210 s of sim before it let
       the next line be said */
    if (st.acting) { await p.waitForTimeout(100); await step(0.1); st = await read(); continue; }
    await step(pend || st.clk - keySince < RT + 0.15 ? 0.1 : 1.0);
    st = await read();
  }
  await p.evaluate(() => { if (G.__realStep) { G.simStep = G.__realStep; delete G.__realStep; } });
  return { over: st.over, clk: st.clk - t0, clicks, taps, drags, seen, said: [...said], slow, blocked, wrong, grey, played: st.played, minFood };
};
// the end screen's card, claimed, and the doors it leaves
const endScreen = async (p) => {
  await p.waitForFunction(() => Screens.current === 'endgame', null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(1200);
  const claim = await p.$('[data-act="claim"]');
  if (claim && await claim.isVisible().catch(() => false)) { await claim.click().catch(() => {}); await p.waitForTimeout(2600); }
  return p.evaluate(() => ({
    cur: Screens.current,
    doors: [...document.querySelectorAll('.ceBtns [data-act]')].filter(x => x.offsetParent).map(x => x.dataset.act + ':' + x.textContent.trim()),
    line: (document.querySelector('.ceNext') || {}).textContent || '',
    // the board's held line in the score box, if it is SHOWN (a journey game says nothing there)
    note: (() => { const n = document.getElementById('savedNote'); return n && n.getClientRects().length ? n.textContent : ''; })(),
    prog: JSON.parse(localStorage.getItem('neo-prologue') || '{}'),
    runs: Object.fromEntries(Object.entries(Deck.col().runs || {}).filter(([k]) => /^pro:/.test(k)).map(([k, v]) => [k, v.map(c => c.tier)])),
    total: Deck.total(),
    hold: Screens.boardHold(true).hold,
  }));
};

/* ---- 2b. THE GUIDE NEVER POINTS WHERE A TAP CANNOT GO (found at a person's
   pace: a mark under the minimap, where a tap moves the camera and nobody is
   sent; a ghost a slip moved onto ground it cannot take, with the guide still
   ringing the greyed ✓; a toast written over the Elder's line). Played in
   game 3 since build 196 (the battle): its march line rings the field over the
   river with the army in hand, a mark a party is sent to, and its siege
   workshop is a ghost seated on its authored site ---- */
{
  const { p, ctx } = await page('?prologue=1', { 1: Date.now() - 120000, 2: Date.now() - 60000 });
  await p.click('#btnBegin').catch(() => {});
  await p.waitForFunction(() => Screens.current === 'draft', null, { timeout: 40000 }).catch(() => {});
  await p.evaluate(() => { Cards.pick(0); Screens.enterGame(); });
  await p.waitForFunction(() => Screens.current === 'playing' && S.scenario === 'prologue_3', null, { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(3500);   // the establishing glide
  // these checks are about WHERE a ring stands, never when: game 3's wait for it (SPACE[3]) is game 1's here
  await p.evaluate(() => { Prologue.SPACE[3] = Object.assign({}, Prologue.SPACE[1]); });
  /* A LESSON OPENS CLEAN (operator, build 182): the map folded, the unit tips put
     away (Mira teaches), the map button and the panel's ℹ️ there to bring them back */
  const clean = await p.evaluate(() => {
    const v = Prologue.vils()[0]; UI.select('unit', v.id); UI.renderPanel();
    const mini = document.getElementById('miniWrap'), help = document.querySelector('#panel #helpToggle');
    const out = { folded: UI.miniCollapsed === true && getComputedStyle(mini).display === 'none',
      mapBtn: !!document.getElementById('mapBtn') && document.getElementById('mapBtn').offsetWidth > 0,
      tips: !!document.querySelector('#panel .pactions .psub'), info: help ? help.textContent.trim() : null };
    UI.deselect && UI.deselect();
    return out;
  });
  ck('aLessonOpensWithTheMapFoldedAndTheTipsPutAway', clean.folded && clean.mapBtn && !clean.tips && clean.info === 'ℹ️', JSON.stringify(clean));
  // the march line, the army in hand, and its field parked under the minimap (a player who opened it)
  const pre = await p.evaluate(() => {
    const P = Prologue;
    UI.setMiniCollapsed(false);
    S.pro.i = P._beats.findIndex(b => b.id === 'march'); P._shown = null; P._aside = null;
    UI.sel = { type: 'group', ids: P.armyUnits().map(u => u.id) }; UI.renderPanel();
    for (let i = 0; i < 4; i++) G.simStep(0.05, 0.05);
    const m = P.mark('field', 1), mini = document.getElementById('miniWrap').getBoundingClientRect();
    const z = R.cam.z, TL = CFG.TILE, sx = mini.left + mini.width / 2, sy = mini.top + mini.height / 2;
    R.cam.x = m.x * TL - sx / z; R.cam.y = m.y * TL - sy / z;
    P._looked = null;
    const t = P._resolve(P._shown.ring.call(P));
    return { line: P._shown && P._shown.id, under: !!t && Math.abs(t.x - sx) < 3 && Math.abs(t.y - sy) < 3, open: !!t && P._open(t.x, t.y) };
  });
  await p.waitForTimeout(900);    // the look's glide
  const post = await p.evaluate(() => {
    const P = Prologue, t = P._resolve(P._shown.ring.call(P));
    const el = t && document.elementFromPoint(t.x, t.y);
    return { at: t && [Math.round(t.x), Math.round(t.y)], hit: el && (el.id || el.className) };
  });
  ck('theGuideNeverRingsAMarkUnderTheMinimap', pre.line === 'march' && pre.under && !pre.open && post.hit === 'c',
    `before: ${JSON.stringify(pre)}; after: ${JSON.stringify(post)}`);
  // the workshop's line: the ghost on its site, then a slip onto the barracks beside it
  const g = await p.evaluate(() => {
    const P = Prologue;
    UI.deselect && UI.deselect();
    S.pro.i = P._beats.findIndex(b => b.id === 'workshop'); P._shown = null; P._aside = null;
    Scenarios.unlock('siege');
    for (const k of ['food', 'wood', 'stone', 'gold']) S.res[k] = Math.max(S.res[k], 900);
    for (let i = 0; i < 4; i++) G.simStep(0.05, 0.05);
    // the site in the middle of the view (the look's job in play), so its ✓ has room under it
    const m = P.mark('workshopSite', 1), z = R.cam.z, TL = CFG.TILE;
    R.cam.x = m.x * TL - (innerWidth / 2) / z; R.cam.y = m.y * TL - (innerHeight / 2) / z; if (R.clampCam) R.clampCam();
    UI.enterPlacement('siege');
    return { line: P._shown && P._shown.id, placing: UI.placing };
  });
  await p.waitForTimeout(400);
  const seated = await p.evaluate(() => {
    const P = Prologue, m = P.mark('workshopSite', 0.5), ring = P._shown.ring.call(P), v = UI.placeVerdict, gh = UI.placeGhost;
    return { ring: ring && (ring.sel || 'tile'), ghost: gh && [gh.x, gh.y], site: [Math.floor(m.x), Math.floor(m.y)], ok: !!(v && v.ok) };
  });
  const slip = await p.evaluate(() => {
    const P = Prologue, b = P.mark('barracks', 0.5);
    UI.placeGhost = { x: Math.floor(b.x), y: Math.floor(b.y), set: true }; UI._placeCheck();
    const ring = P._shown.ring.call(P);
    return { ok: UI.placeVerdict && UI.placeVerdict.ok, ring: ring && (ring.sel || [Math.floor(ring.x), Math.floor(ring.y)]) };
  });
  ck('aGhostASlipMovedIsPointedBackToItsSite', g.line === 'workshop' && seated.ring === '#placeOk' && seated.ok && slip.ok === false && Array.isArray(slip.ring) && slip.ring[0] === seated.site[0] && slip.ring[1] === seated.site[1],
    `${JSON.stringify(g)} seated ${JSON.stringify(seated)} slip ${JSON.stringify(slip)}`);
  // and a tap there carries it back (the ✓ answers again) — the look brings the site into view first
  await p.waitForTimeout(800);
  const back = await p.evaluate(() => { const P = Prologue, t = P._resolve(P._shown.ring.call(P)); return t && { x: Math.round(t.x), y: Math.round(t.y) }; });
  if (back) await p.mouse.click(back.x, back.y);
  await p.waitForTimeout(300);
  const after = await p.evaluate(() => { const P = Prologue, ring = P._shown.ring.call(P), v = UI.placeVerdict; return { ok: !!(v && v.ok), ring: ring && (ring.sel || 'tile') }; });
  ck('andATapOnTheSiteCarriesItBack', after.ok && after.ring === '#placeOk', JSON.stringify({ back, after }));
  // a toast while the Elder's card sits at the top lands below it, never over the line
  const tst = await p.evaluate(() => {
    UI.cancelPlacement && UI.cancelPlacement();
    const P = Prologue, E = P._dom();
    // the ring low on the screen: the card takes the top seat
    S.pro.i = P._beats.findIndex(b => b.id === 'march'); P._shown = null; P._aside = null;
    UI.sel = { type: 'group', ids: P.armyUnits().map(u => u.id) }; UI.renderPanel();
    for (let i = 0; i < 4; i++) G.simStep(0.05, 0.05);
    const m = P.mark('field', 1), z = R.cam.z, TL = CFG.TILE;
    R.cam.x = m.x * TL - (innerWidth / 2) / z; R.cam.y = m.y * TL - (innerHeight * 0.8) / z;
    P._gliding = true;   // no glide: the camera stays where it was put (a look waits on a glide in flight)
    UI.toast('A word from the world, long enough to need a whole line here', 'note', 6000);
    return true;
  });
  await p.waitForTimeout(500);
  const ov = await p.evaluate(() => {
    const E = Prologue._dom(), er = E.elder.getBoundingClientRect(), ts = [...document.querySelectorAll('#toasts .toast')].map(t => t.getBoundingClientRect());
    const top = er.top < innerHeight / 2;
    const over = ts.some(r => !(r.right < er.left || r.left > er.right || r.bottom < er.top || r.top > er.bottom));
    return { top, over, elder: [Math.round(er.top), Math.round(er.bottom)], toasts: ts.map(r => [Math.round(r.top), Math.round(r.bottom)]) };
  });
  ck('aToastLandsBelowTheGuidesLineNeverOverIt', ov.top && ov.toasts.length > 0 && !ov.over, JSON.stringify(ov));
  await p.evaluate(() => { Prologue._gliding = false; });
  /* A RINGED CARD IS BROUGHT INTO VIEW UNTIL IT IS SEEN (UI.cardIntoView, build 182 —
     found under a slowed CPU: game 3's barracks card ringed at x 399 on this 390px
     phone, and the bot never tapped). The guide's one scroll to the card could land
     before the beat's unlock rebuilt the menu, and the rebuild put the menu back at
     its start: one shot, spent, and the ring past the screen's edge for good. Here
     the guide rings the row's last card through its own frames, the first scroll is
     undone the same way, and its next seconds must bring the card back; once the
     card has been seen, a scroll of the player's is left alone. */
  const cv = await p.evaluate(() => {
    UI.cancelPlacement && UI.cancelPlacement(); UI.deselect && UI.deselect();
    for (const k of Object.keys(CFG.BUILDINGS)) { try { Scenarios.unlock(k); } catch (e) {} }
    if (UI.setMenuCollapsed) UI.setMenuCollapsed(false);
    const wrap = document.getElementById('buildmenu');
    const cards = [...wrap.querySelectorAll('.bbtn')].filter(x => x.offsetParent !== null && x.dataset.key);
    const sel = '.bbtn[data-key="' + cards[cards.length - 1].dataset.key + '"]';
    wrap.scrollTo({ left: 0, behavior: 'instant' });
    S.paused = true;                    // the line holds still while it is measured (the guide's frames run on)
    Prologue._aside = null; Prologue._cardSt = null;
    Prologue._shown = { id: 'card', text: 'Build this here.', face: 'point', ring: () => ({ sel }) };
    window.__cardSel = sel;
    return { sel, overflow: wrap.scrollWidth > wrap.clientWidth + 1, n: cards.length };
  });
  const cWhole = () => p.evaluate(() => {
    const wrap = document.getElementById('buildmenu'), wr = wrap.getBoundingClientRect(), br = document.querySelector(window.__cardSel).getBoundingClientRect();
    const r = Prologue._el && Prologue._el.ring.style.display !== 'none' ? Prologue._el.ring.getBoundingClientRect() : null;
    return { whole: br.left >= Math.max(0, wr.left) - 1 && br.right <= Math.min(innerWidth, wr.right) + 1, at: Math.round(br.left + br.width / 2),
      left: Math.round(wrap.scrollLeft), ring: r && Math.round(r.left + r.width / 2), st: Prologue._cardSt };
  });
  await p.waitForTimeout(150);          // the first ringing frames: the one scroll sets off…
  await p.evaluate(() => { UI.buildMenu(); document.getElementById('buildmenu').scrollTo({ left: 0, behavior: 'instant' }); });   // …and the unlock's rebuild undoes it
  const cUndone = await cWhole();
  await p.waitForTimeout(2600);         // the guide's next seconds
  const cBack = await cWhole();
  await p.evaluate(() => document.getElementById('buildmenu').scrollTo({ left: 0, behavior: 'instant' }));   // the player looks along the row
  await p.waitForTimeout(1600);
  const cLeft = await cWhole();
  await p.evaluate(() => { Prologue._shown = null; S.paused = false; });
  ck('aRingedCardIsBroughtIntoViewEvenWhenItsFirstScrollIsUndone', cv.overflow && !cUndone.whole && cBack.whole && cBack.ring > 0 && cBack.ring < 390 && !!(cBack.st && cBack.st.seen),
    JSON.stringify({ cv, undone: { whole: cUndone.whole, at: cUndone.at }, back: { whole: cBack.whole, at: cBack.at, ring: cBack.ring, st: cBack.st } }));
  ck('andOnceSeenThePlayersScrollIsLeftAlone', cLeft.left === 0 && !cLeft.whole, JSON.stringify({ left: cLeft.left, whole: cLeft.whole }));
  await ctx.close();
}

/* ---- 2d. ONE VOICE (operator, build 181: "cut the amount of notifications
   down by like 70% … they clash with the instructions"): in a journey world
   the world's news goes to the chronicle and is not toasted — but a refusal
   to the player's own order, a famine and an attack always are; an ordinary
   world toasts all of it, as ever ---- */
{
  const { p, ctx } = await page('?prologue=0');
  const r = await p.evaluate(() => {
    const shown = [], real = UI._showToast;
    UI._showToast = function (msg) { shown.push(String(msg)); return real.apply(this, arguments); };
    const say = () => {
      shown.length = 0; UI._toastAt = {};
      const n0 = S.log.length;
      G.log('House needs a builder — tap a villager, then the site', true);
      G.log('The soil here is spent — a farm may stand on it — villager idle', 'note');
      G.log('Farm complete — the builder stays on to work it', 'note');
      G.foeNote('A war band musters in the west.');
      G.log('No clear ground beside that seam.', true, null, true);
      G.log('⚠️ Famine! Food has run out — raise farms, lodges or fishing boats before your soldiers desert.', true);
      G.log('Lumber Camp under attack!', true);
      return { shown: shown.slice(), logged: S.log.length - n0 };
    };
    Screens._demo = false;
    Scenarios.found('prologue_1'); Prologue.onWorldChange();
    const journey = say();
    G.newGame('plain-seed', 'calm', 'medium');
    const plain = say();
    UI._showToast = real;
    return { journey, plain };
  });
  const keep = ['No clear ground beside that seam.', '⚠️ Famine!', 'Lumber Camp under attack!'];
  const kept = r.journey.shown.length === 3 && keep.every(k => r.journey.shown.some(m => m.startsWith(k)));
  ck('aJourneyWorldToastsOnlyWhatTheGuideDoesNotSay', kept && r.journey.logged === 7, JSON.stringify(r.journey));
  ck('andAnOrdinaryWorldToastsItAll', r.plain.shown.length === 7, JSON.stringify(r.plain));
  await ctx.close();
}

/* ---- 2e. THE RING POINTS AT THE GOOD THE LINE NAMES (operator, build 185:
   "after it asked you to build a house it seems like it then says collect
   berries, but it points you to the wood so it's confusing"). The train
   beat's price was read off CFG.UNITS, which carries none (a villager's price
   is the HALL's train line), so need() fell back to "food if food < wood,
   else wood" — and right after the house, wood is the smaller pile: the line
   said berries, the ring rang a tree. Now a held line's good is the beat's
   own price (`key`, `unit`), the ring sends hands to the very good the line
   named (never spread() under it), and the good is KEPT while still short,
   so two goods short by the same share never trade places under one line.
   And THE TOP BAR ANSWERS THE DEED (the same ruling: "once you start
   collecting berries or chopping wood or mining the stone give a little gold
   flutter around the resource bar … for that icon … do the same thing as
   well for the house and then give a little flutter around the population"):
   the first of each good a game brings home flutters its chip gold, and the
   people chip flutters for the first house's room and the first newborn —
   once each a game, carried in the save, CSS at the screen's own pixels ---- */
{
  const { p, ctx } = await page('?prologue=reset');
  await p.click('#btnBegin').catch(() => {});
  await p.waitForFunction(() => Screens.current === 'playing' && S.scenario === 'prologue_1', null, { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(3500);   // the establishing glide
  // the reported moment: the house stands, the train beat holds on food, wood the smaller pile
  const tr = await p.evaluate(() => {
    const P = Prologue, tile = t => { if (!t || t.x === undefined) return t && t.u !== undefined ? 'hand' : null; const g = CFG.GATHER[S.map.terrain[(t.y | 0) * CFG.W + (t.x | 0)]]; return g ? g.res : 'none'; };
    for (const id of ['open', 'wood', 'stone', 'house']) { S.pro.done[id] = 1; S.pro.said[id] = 1; }
    S.pro.i = P._beats.findIndex(b => b.id === 'train'); P._shown = null; P._viewKey = null; P._aside = null;
    S.res.food = 30; S.res.wood = 5; S.res.stone = 10;
    for (const u of P.vils()) { u.task = null; u.path = null; }
    UI.deselect && UI.deselect();
    P.simTick(0.05);
    const v0 = P._shown, line0 = P._el.txt.textContent, none = v0.ring.call(P), taps = v0.taps.call(P).map(tile);
    UI.select('unit', P.vils()[0].id);
    P.simTick(0.05);
    const v = P._shown;
    return { id: v.id, phase: v.phase, line: line0, good: v.good, inHand: tile(v.ring.call(P)), none: tile(none), taps, price: JSON.stringify(P.goalCost()) };
  });
  /* …and says WHY (operator, build 191: "Next we must collect more food so we can expand and
     add more villagers … Make why we create villagers more obvious") */
  ck('aHeldLineAndItsRingNameOneGood', tr.id === 'train' && tr.phase === 'held' && /gather food/.test(tr.line) && /berries/.test(tr.line) && /new villager/.test(tr.line)
    && tr.good === 'food' && tr.inHand === 'food' && tr.none === 'hand' && tr.taps[0] === 'hand' && tr.taps[1] === 'food' && tr.price === '{"food":50}', JSON.stringify(tr));
  // a building's own price, never the hall's; and the named good, never spread(), for the hand in hand
  const bk = await p.evaluate(() => {
    const P = Prologue, tile = t => { if (!t || t.x === undefined) return null; const g = CFG.GATHER[S.map.terrain[(t.y | 0) * CFG.W + (t.x | 0)]]; return g ? g.res : 'none'; };
    UI.deselect && UI.deselect();
    S.pro.done.train = 1; S.pro.said.train = 1;
    const at = id => { S.pro.i = P._beats.findIndex(b => b.id === id); P._shown = null; P._viewKey = null; P._aside = null; P._needS = null; };
    at('house');
    delete S.pro.said.house; delete S.pro.done.house;
    const hc = Bld.effCost('P', 'house');
    S.res.food = 0; S.res.wood = 0; S.res.stone = 0;
    P.simTick(0.05);
    const house = { line: P._el.txt.textContent, good: P._shown.good, price: JSON.stringify(P.goalCost()) };
    // two goods short by the same share: the first named is KEPT while still short
    // (the beat held whatever the stores say, so its price alone decides the good)
    const v = P.vils(), price = { wood: 40, stone: 40 }, hb = P._beats[S.pro.i], when0 = hb.when;
    hb.cost = () => price; hb.when = () => false;
    S.res.wood = 20; S.res.stone = 20; P._needS = null; P._shown = null; P._viewKey = null;
    P.simTick(0.05);
    const first = P._shown.good;
    S.res.stone = 12; P.simTick(0.05);
    const kept = P._shown.good, keptLine = P._el.txt.textContent;
    // a hand already on the named good, another idle in hand: the ring still sends it to the named good
    const w = P.workFor(v[1], first); Units.assignGather(v[1], w.x | 0, w.y | 0);
    UI.select('unit', v[0].id); v[0].task = null; v[0].path = null;
    P.simTick(0.05);
    const ringGood = tile(P._shown.ring.call(P)), spreadWas = P.spread();
    // the named good comes in: the line names the next at once
    S.res[first] = 40; P.simTick(0.05);
    const next = P._shown.good, nextLine = P._el.txt.textContent;
    delete hb.cost; hb.when = when0;
    return { house, first, kept, keptLine, ringGood, spreadWas, next, nextLine };
  });
  ck('andABuildingsHeldLineNamesItsOwnPrice', /A house needs more wood/.test(bk.house.line) && bk.house.good === 'wood' && JSON.parse(bk.house.price).wood > 0, JSON.stringify(bk.house));
  ck('andTheGoodItNamesIsKeptWhileStillShort', bk.first === 'wood' && bk.kept === 'wood' && /wood/.test(bk.keptLine) && bk.next === 'stone' && /stone/.test(bk.nextLine),
    JSON.stringify({ first: bk.first, kept: bk.kept, keptLine: bk.keptLine, next: bk.next, nextLine: bk.nextLine }));
  ck('andTheHandInHandIsSentToThatGoodNeverSpread', bk.ringGood === 'wood' && bk.spreadWas === 'stone', `ring ${bk.ringGood}, spread() would have sent it to ${bk.spreadWas}`);
  await ctx.close();
}
{
  const { p, ctx } = await page('?prologue=reset');
  await p.click('#btnBegin').catch(() => {});
  await p.waitForFunction(() => Screens.current === 'playing' && S.scenario === 'prologue_1', null, { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(3500);
  // a hand to each good, the sim stepped until each comes home: the fly lands, the chip flutters
  await p.evaluate(() => {
    const P = Prologue, v = P.vils();
    window.__fl = [];
    // each flutter measured as it is drawn: its ring hugging its chip, its sparks, and nothing raster in it
    const real = P.flutter;
    P.flutter = function (c) {
      const ok = real.call(this, c);
      const rings = document.querySelectorAll(`#proFx .pflR[data-chip="${c}"]`), ring = rings[rings.length - 1], chip = document.querySelector(`#topbar [data-chip="${c}"]`);
      // the ring's own box (its animation scales it as it breathes, so never its transformed rect)
      const a = ring && { left: parseFloat(ring.style.left), top: parseFloat(ring.style.top), width: parseFloat(ring.style.width), height: parseFloat(ring.style.height) };
      const b = chip && chip.getBoundingClientRect();
      const fx = [...document.querySelectorAll('#proFx .pflR, #proFx .pflS, #proFx .pflS b')];
      window.__fl.push({ c, ok, at: performance.now(), ring: !!ring, sparks: document.querySelectorAll('#proFx .pflS').length,
        hugs: !!(a && b) && Math.abs(a.left + a.width / 2 - (b.left + b.width / 2)) < 4 && Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) < 4 && a.width >= b.width,
        raster: fx.some(e => /url\(/.test(getComputedStyle(e).backgroundImage)) });
      return ok;
    };
    [['berries', 0], ['forest', 1], ['stone', 2]].forEach(([m, i]) => { const t = P.mark(m); Units.assignGather(v[i], t.x | 0, t.y | 0); });
    for (let i = 0; i < 400 && !(S.pro.fl.food && S.pro.fl.wood && S.pro.fl.stone); i++) G.simStep(0.05, 0.05);
  });
  await p.waitForFunction(() => ['food', 'wood', 'stone'].every(c => window.__fl.some(f => f.c === c)), null, { timeout: 8000 }).catch(() => {});
  const g = await p.evaluate(() => {
    const out = {};
    for (const c of ['food', 'wood', 'stone']) {
      const f = window.__fl.filter(x => x.c === c);
      out[c] = { fl: S.pro.fl[c], calls: f.length, ok: !!(f[0] && f[0].ok), ring: !!(f[0] && f[0].ring), hugs: !!(f[0] && f[0].hugs), sparks: f[0] ? f[0].sparks : 0 };
    }
    out.raster = window.__fl.some(x => x.raster);
    return out;
  });
  ck('theFirstOfEachGoodFluttersItsChipGold', ['food', 'wood', 'stone'].every(c => g[c].fl === 1 && g[c].calls === 1 && g[c].ok && g[c].ring && g[c].hugs && g[c].sparks > 0),
    JSON.stringify(g));
  ck('andTheFlutterIsDrawnNotPainted', !g.raster, 'a raster in the flutter: ' + g.raster);
  // more of the same good flutters nothing more
  const more = await p.evaluate(() => { for (let i = 0; i < 200; i++) G.simStep(0.05, 0.05); return ['food', 'wood', 'stone'].map(c => window.__fl.filter(f => f.c === c).length); });
  await p.waitForTimeout(300);
  ck('andOnlyOnceAGame', more.every(n => n === 1), JSON.stringify(more));
  // the house's room, then the newborn: the people chip flutters for each, once
  const pop = await p.evaluate(() => {
    const P = Prologue, m = P.mark('houseSite');
    Scenarios.unlock('house'); S.res.wood = Math.max(S.res.wood, 200);
    const cap0 = Bld.popCap('P');
    const h = Bld.place('P', 'house', m.x | 0, m.y | 0);
    const before = window.__fl.filter(f => f.c === 'pop').length;
    G.simStep(0.05, 0.05);
    const site = window.__fl.filter(f => f.c === 'pop').length;   // a site makes no room
    Bld.finish(h);
    G.simStep(0.05, 0.05);
    const room = window.__fl.filter(f => f.c === 'pop').length;
    S.res.food = Math.max(S.res.food, 200);
    const tc = Bld.tcOf('P'); Bld.train(tc, 'villager');
    if (tc.queue[0]) tc.queue[0].t = 0.001;   // trained at once: the newborn is what is measured
    for (let i = 0; i < 400 && P.vils().length <= P._n0; i++) G.simStep(0.05, 0.05);
    G.simStep(0.05, 0.05);
    const born = window.__fl.filter(f => f.c === 'pop').length;
    return { before, site, room, born, cap0, cap: Bld.popCap('P'), fl: S.pro.fl };
  });
  const popRing = await p.evaluate(() => window.__fl.filter(f => f.c === 'pop').every(f => f.ok && f.ring && f.hugs));
  ck('theHousesRoomFluttersThePeopleChip', pop.before === 0 && pop.site === 0 && pop.room === 1 && pop.cap > pop.cap0 && pop.fl.room === 1, JSON.stringify(pop));
  ck('andSoDoesTheFirstNewborn', pop.born === 2 && pop.fl.born === 1 && popRing, JSON.stringify({ born: pop.born, fl: pop.fl, popRing }));
  // the save carries what was answered: a reload flutters nothing again; an older save, nothing at all
  const re = await p.evaluate(() => {
    const n0 = window.__fl.length, js = G.saveJSON ? G.saveJSON() : JSON.stringify(S);
    G.loadJSON(js); Prologue.onWorldChange();
    for (let i = 0; i < 40; i++) G.simStep(0.05, 0.05);
    const again = window.__fl.length - n0;
    const old = JSON.parse(js); delete old.pro.fl;
    G.loadJSON(JSON.stringify(old)); Prologue.onWorldChange();
    for (let i = 0; i < 40; i++) G.simStep(0.05, 0.05);
    return { again, old: window.__fl.length - n0 - again, fl: S.pro.fl };
  });
  ck('aContinueFluttersNothingTwice', re.again === 0 && re.old === 0 && re.fl.food === 1 && re.fl.room === 1, JSON.stringify(re));
  await ctx.close();
}

/* ---- 2e'. A LINE NEVER ASKS FOR WHAT CANNOT BE DONE (build 289 — the operator, with a picture
   of game 1's train line over 23 food: "the game is highlighting the town center, and the 'Train
   Villager' button, however, there isn't actually enough food to train the villager. All levels 1,
   2 and 3 need to be smarter and not tell you to do something if you physically can't … it should
   be highlighting the food sources, instead of the Town Center"). A beat's price was asked once,
   before its line was first said; what the clan ate after that left it pointing at a grey button
   for good. Every priced line of the three games is said here with its price in hand, then each
   of its goods goes short in turn: the line must go back to naming THAT good, ringing a hand, the
   good or the post that sells it — never the yard's button — and be asked again once it is in ---- */
{
  const { p, ctx } = await page('?prologue=reset');
  const sw = await p.evaluate(() => {
    const P = Prologue, bad = [], GOODS = { food: /berr(y|ies)|\bfood\b/i, wood: /\bwood|timber|\btrees?\b/i, stone: /\bstone|\brocks?\b/i, gold: /\bgold\b/i };
    const RICH = { food: 99999, wood: 99999, stone: 99999, gold: 99999 };
    let n = 0; const beats = [], room = [];
    for (const g of [1, 2, 3]) {
      Scenarios.found('prologue_' + g); P.onWorldChange();
      P._beats.forEach((bt, i) => {
        if (!bt.when || !bt.hold) return;
        const at = () => { S.pro.i = i; S.pro.said[bt.id] = 1; P._ackAt = {}; P._needS = null; P._shown = null; };
        at(); S.res = Object.assign({}, RICH);
        if (P._phaseOf(bt) !== 'ask' || (bt.done && bt.done.call(P)) || (bt.ack && bt.ack.call(P))) return;
        const cost = P.goalCost(bt) || {};
        for (const r of ['food', 'wood', 'stone', 'gold']) {
          if (!cost[r]) continue;
          n++;
          at(); S.res = Object.assign({}, RICH, { [r]: Math.max(0, cost[r] - 1) });
          const ph = P._phaseOf(bt), v = P._viewOf(bt, ph), ring = v.ring ? v.ring.call(P) : null;
          const first = String(v.text).split(/(?<=[.!?])\s+/)[0], hits = Object.keys(GOODS).filter(k => GOODS[k].test(first));
          let where = 'nothing';
          if (ring && ring.sel) where = ring.sel; else if (ring && ring.u !== undefined) where = 'hand' + (ring.also ? '+' + (CFG.GATHER[S.map.terrain[(ring.also.y | 0) * CFG.W + (ring.also.x | 0)]] || { res: (Bld.at(ring.also.x | 0, ring.also.y | 0) || {}).key }).res : '');
          else if (ring) { const o = Bld.at(ring.x | 0, ring.y | 0), t = CFG.GATHER[S.map.terrain[(ring.y | 0) * CFG.W + (ring.x | 0)]]; where = o ? 'bld:' + o.key : t ? 'tile:' + t.res : 'ground'; }
          const wOk = where === 'nothing' || /^hand/.test(where) || where === 'tile:' + r || where === 'bld:trade' || /data-act="trade/.test(where);
          at(); S.res = Object.assign({}, RICH); const back = P._phaseOf(bt);
          if (!(ph === 'held' || ph === 'gwait') || hits.length !== 1 || hits[0] !== r || !wOk || back !== 'ask' || (where.startsWith('hand+') && where !== 'hand+' + r && !/^hand\+(quarry|lumber|farm|lodge)$/.test(where))) bad.push(`${g}:${bt.id} short of ${r}: ${ph}, "${v.text}", rings ${where}, then ${back}`);
        }
        beats.push(g + ':' + bt.id);
        // …and with every good in and no bed free, it is a house she asks for
        if (bt.unit || bt.trains) {
          const cap = Bld.popCap; Bld.popCap = () => 0;
          try { at(); S.res = Object.assign({}, RICH); const ph = P._phaseOf(bt), v = P._viewOf(bt, ph); room.push([g + ':' + bt.id, ph === 'ask' ? 'ask' : /homes are full/.test(v.text) ? 'house' : v.text]); } finally { Bld.popCap = cap; }
        }
      });
    }
    return { n, bad, beats, room };
  });
  ck('aLineGoesBackToWhatIsShortWhenItsPriceIsSpent', sw.n >= 40 && sw.beats.length >= 20 && !sw.bad.length, sw.bad.slice(0, 5).join(' | ') || `${sw.n} shortfalls on ${sw.beats.length} lines`);
  ck('andAsksForAHouseWhenNobodyHasABed', sw.room.length >= 3 && sw.room.every(r => r[1] === 'house' || (r[1] === 'ask' && /sally|siege|strike|yard|hall|man/.test(r[0]))), JSON.stringify(sw.room));
  await ctx.close();
}
{
  // the operator's own moment, played on by the guide alone: the line said, then 23 food and every hand idle
  const { p, ctx } = await page('?prologue=reset');
  await p.click('#btnBegin').catch(() => {});
  await p.waitForFunction(() => Screens.current === 'playing' && S.scenario === 'prologue_1', null, { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(3500);
  const m = await p.evaluate(() => {
    const P = Prologue, h = P.mark('houseSite');
    for (const id of ['open', 'wood', 'stone', 'house']) { S.pro.done[id] = 1; S.pro.said[id] = 1; }
    Bld.place('P', 'house', h.x | 0, h.y | 0, { free: true, instant: true });
    S.pro.i = P._beats.findIndex(b => b.id === 'train'); P._shown = null; P._viewKey = null; P._aside = null;
    S.res = { food: 60, wood: 154, stone: 113, gold: 0 };
    for (const u of P.vils()) { u.task = null; u.path = null; }
    UI.deselect(); P.simTick(0.05);
    const asked = { phase: P._shown.phase, ring: P._shown.ring.call(P), text: P._shown.text };
    S.res.food = 23; P.simTick(0.05);
    P.frame(0.016); P.frame(0.016);
    const v = P._shown, r = v.ring.call(P), al = r && r.also, rings = P.groundRings(performance.now() / 1000 + 1);
    const g = al && CFG.GATHER[S.map.terrain[(al.y | 0) * CFG.W + (al.x | 0)]];
    return { asked, phase: v.phase, text: v.text, hand: !!(r && r.u !== undefined), also: g && g.res, rings: rings.length, goal: P._el.goal.textContent };
  });
  ck('withTheFoodEatenSheSendsAHandToTheBerries', m.asked.phase === 'ask' && m.phase === 'held' && /food/.test(m.text) && /berries/.test(m.text) && m.hand && m.also === 'food' && m.rings >= 2, JSON.stringify(m));
  const run = await follow(p, 75);
  const at = id => run.seen.findIndex(s => s.id === id);
  ck('andTheGuideAloneBringsHimIn', (at('feed') > 0 || at('grow') > 0) && run.said.some(t => /Train a new villager at the hall/.test(t)) && !run.grey.length && !run.slow.length, JSON.stringify({ seen: run.seen, grey: run.grey, slow: run.slow, clicks: run.clicks }));
  await ctx.close();
}

/* ---- 2f. THE CARD STAYS AT THE TOP AND CARRIES THE TASK (operator, build 186,
   with two phone shots: "The instructions keep changing from the bottom to the
   top. Since the build menu is in the bottom, let's fix the instructions to the
   top, so they don't shift all over the place. Additionally, instead a separate
   gold tag for the task (e.g. Build a Wall), why don't we incorporate that into
   the image text, maybe where it says Mira … The key is not to make the
   instructions any taller … the 'New' tag in the build menu is cut off").
     ONE SEAT    the card stands under the top bar whatever its line points at
                 — the Build tab, a card in the open menu, a villager low or
                 high on the screen (the look brings a covered target out
                 below it); the old seats flipped between the foot and the
                 top with the target
     THE TASK    there is no separate tracker: the card's header line — where
                 her name stood — carries the standing objective, her name is
                 a plate on her portrait, and the card is exactly as tall as
                 the same line was under the old "MIRA" header; on the
                 operator's 430px phone no deed of the journey is cut short
     FOLDED      a strip in the card's own corner, with the same task line;
                 a tap opens the card where it was
     THE MAP     opened over the card's corner, it stands below the card
     NEW         a build card's NEW tag is whole inside the menu, and the card
                 itself has not moved ---- */
{
  const ctx = await b.newContext({ viewport: { width: 430, height: 727 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => {
    try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('neo-prologue', JSON.stringify({ v: 1, at: Date.now() - 600000, veteran: false, done: d })); sessionStorage.setItem('seeded', '1'); } } catch (e) {}
  }, { 1: Date.now() - 60000 });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + join(root, 'index.html') + '?prologue=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.Screens && Screens.current === 'title' && !document.getElementById('splash'), null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(500);
  await p.click('#btnBegin').catch(() => {});
  await p.waitForFunction(() => Screens.current === 'playing' && S.scenario === 'prologue_2', null, { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(3500);   // the establishing glide
  const at = (id, res) => p.evaluate(([id, res]) => {
    const P = Prologue;
    // where a ring stands and what the look brings out, never when: game 2's wait (SPACE[2]) is game 1's here
    P.SPACE[2] = Object.assign({}, P.SPACE[1]);
    if (UI.cancelPlacement) UI.cancelPlacement();
    UI.deselect && UI.deselect();
    if (UI.setMenuCollapsed) UI.setMenuCollapsed(true);
    Object.assign(S.res, res);
    // the beat afresh: a line once asked stays asked, whatever the stores do after
    delete S.pro.said[id]; delete S.pro.done[id];
    S.pro.i = P._beats.findIndex(x => x.id === id); P._shown = null; P._viewKey = null; P._aside = null;
    P._collapsed = false; P._userHid = false;
    for (let i = 0; i < 4; i++) G.simStep(0.05, 0.05);
    return P._shown && P._shown.id;
  }, [id, res]);
  const card = () => p.evaluate(() => {
    const E = Prologue._dom(), r = E.elder.getBoundingClientRect(), ring = Prologue._el.ring;
    const rr = ring.style.display !== 'none' ? ring.getBoundingClientRect() : null;
    return { shown: E.elder.style.display !== 'none', x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: r.height,
      bottom: r.bottom, ring: rr && { x: rr.left + rr.width / 2, y: rr.top + rr.height / 2 }, sel: (Prologue._shown && Prologue._shown.ring && (Prologue._shown.ring.call(Prologue) || {}).sel) || null };
  });
  // the tower beat, its line pointing four ways
  const seen = [];
  await at('tower', { wood: 200, stone: 200, gold: 100 });
  await p.waitForTimeout(500);
  seen.push(['the Build tab', await card()]);
  await p.evaluate(() => { UI.deselect && UI.deselect(); if (UI.setMenuCollapsed) UI.setMenuCollapsed(false); });
  await p.waitForTimeout(700);
  seen.push(['a card in the open menu', await card()]);
  // a villager to send, parked under the card's own seat: the look brings it out below
  await at('tower', { wood: 10, stone: 5 });
  await p.evaluate(() => {
    const P = Prologue, s = P._seatBox, ring = P._shown.ring.call(P), z = R.cam.z, TL = CFG.TILE;
    if (!ring || ring.u === undefined && ring.x === undefined) return;
    const u = ring.u !== undefined ? Units.get(ring.u) : null, wx = u ? u.x : ring.x, wy = u ? u.y - CFG.SPRITE_LIFT / TL : ring.y;
    R.cam.x = wx * TL - (s.x + s.w / 2) / z; R.cam.y = wy * TL - (s.y + s.h / 2) / z; if (R.clampCam) R.clampCam();
    P._looked = null; P._lookStuck = null;
  });
  await p.waitForTimeout(1200);   // the look's glide
  const low = await card();
  seen.push(['a target that was under it', low]);
  const under = await p.evaluate(() => { const P = Prologue, t = P._resolve(P._shown.ring.call(P)); return t ? { covered: P._seatCovers(P._seatBox, P._seatBox.w, P._seatBox.h, t), hit: (document.elementFromPoint(t.x, t.y) || {}).id } : null; });
  const s0 = seen[0][1];
  ck('theCardStaysAtTheTopWhateverItsLinePointsAt', seen.every(([, c]) => c.shown && c.x === s0.x && c.y === s0.y) && s0.y < 727 * 0.25
    && seen[0][1].sel === '#bmToggle' && /^\.bbtn/.test(seen[1][1].sel || '') && !seen[2][1].sel,
    seen.map(([k, c]) => `${k} (${c.sel || 'the world'}): ${c.shown ? c.x + ',' + c.y : 'hidden'}`).join('; '));
  ck('andATargetUnderItIsBroughtOutBelow', !!under && !under.covered && under.hit === 'c' && !!low.ring && low.ring.y > low.bottom, JSON.stringify({ under, ring: low.ring, cardBottom: low.bottom }));
  // the task rides in the card: no tracker, the header line carries it, her name is on her portrait
  const task = await p.evaluate(() => {
    const E = Prologue._dom(), row = E.elder.querySelector('.peTask'), nm = E.elder.querySelector('.peName'), pic = E.elder.querySelector('.pePic');
    const rr = row.getBoundingClientRect(), cs = getComputedStyle(row), er = E.elder.getBoundingClientRect(), nr = nm.getBoundingClientRect();
    return { tracker: !!document.getElementById('proGoal'), text: row.textContent, head: row.querySelector('.pgt').textContent,
      // each good drawn with the top bar's own picture (build 214: an <img>, the vector before it)
      icons: [...row.querySelectorAll('.pgn img.pic')].filter(i => /assets\/ui\/hud\/res-|^data:image\/png/.test(i.getAttribute('src') || '')).length, oneLine: rr.height <= 13.5, foot: rr.height + parseFloat(cs.marginBottom),
      name: nm.textContent, onPic: pic.contains(nm), plateIn: nr.bottom <= er.bottom - 5 && nr.top >= er.top };
  });
  ck('theTaskRidesInTheCardWhereHerNameStood', !task.tracker && task.head === 'Build a watchtower' && task.icons === 2 && task.oneLine && task.foot <= 16.6 && /Wood 10\/45/.test(task.text),
    JSON.stringify(task));
  ck('andHerNameIsAPlateOnHerPortrait', task.name === 'Mira' && task.onPic && task.plateIn, JSON.stringify({ name: task.name, onPic: task.onPic, plateIn: task.plateIn }));
  // no taller: the same line under the old "MIRA" header (11.5px, 5px under it) measures the same card
  const tall = await p.evaluate(async () => {
    const E = Prologue._dom(), row = E.elder.querySelector('.peTask'), out = [];
    for (const line of ['Build a watchtower.', 'A tower needs more stone. Gather it at the grey rocks.', 'Walls keep raiders out. Build one on the land bridge, where the riders will come across.']) {
      Prologue._shown = Object.assign({}, Prologue._shown, { text: line }); Prologue.say(line, 'point');
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const now = E.elder.getBoundingClientRect().height;
      const old = document.createElement('b');
      old.textContent = 'Mira'; old.style.cssText = "display:block;font:700 11.5px/1 'Cinzel','Times New Roman',Georgia,serif;letter-spacing:1.6px;text-transform:uppercase;margin:0 0 5px";
      row.style.display = 'none'; row.parentNode.insertBefore(old, row);
      const was = E.elder.getBoundingClientRect().height;
      old.remove(); row.style.display = '';
      out.push({ line: line.length, now: Math.round(now * 10) / 10, was: Math.round(was * 10) / 10 });
    }
    return out;
  });
  ck('andTheCardIsNoTallerForCarryingIt', tall.every(t => t.now <= t.was + 0.5), JSON.stringify(tall));
  // folded: a strip in the card's own corner with the same task, and a tap opens the card where it was
  await p.click('#proElder .peHide');
  await p.waitForTimeout(300);
  const fold = await p.evaluate(() => { const m = document.getElementById('proMini'), r = m.getBoundingClientRect(); return { shown: getComputedStyle(m).display !== 'none', x: Math.round(r.left), y: Math.round(r.top), h: r.height, task: m.querySelector('.peTask').textContent, card: getComputedStyle(document.getElementById('proElder')).display }; });
  await p.click('#proMini');
  await p.waitForTimeout(300);
  const back = await card();
  ck('foldedTheCardIsAStripInItsOwnCornerThatKeepsTheTask', fold.shown && fold.card === 'none' && fold.x === s0.x && fold.y === s0.y && fold.h <= 48 && /Build a watchtower/.test(fold.task) && back.shown && back.x === s0.x && back.y === s0.y,
    JSON.stringify({ fold, back: { shown: back.shown, x: back.x, y: back.y } }));
  // an opened map stands below the open card, and back in its corner beside the strip
  const map = await p.evaluate(async () => {
    UI.setMiniCollapsed(false);
    await new Promise(r => setTimeout(r, 250));
    const mr = document.getElementById('miniWrap').getBoundingClientRect(), er = document.getElementById('proElder').getBoundingClientRect();
    Prologue._collapsed = true;
    await new Promise(r => setTimeout(r, 250));
    const mr2 = document.getElementById('miniWrap').getBoundingClientRect(), sr = document.getElementById('proMini').getBoundingClientRect();
    Prologue._collapsed = false;
    UI.setMiniCollapsed(true);
    await new Promise(r => setTimeout(r, 100));
    return { mapTop: mr.top, cardBottom: er.bottom, mapTop2: mr2.top, stripRight: sr.right, mapLeft2: mr2.left };
  });
  ck('anOpenedMapStandsBelowTheCard', map.mapTop >= map.cardBottom && map.mapTop2 < map.cardBottom && map.stripRight <= map.mapLeft2, JSON.stringify(map));
  // no deed of the journey is cut short on this 430px phone, its goods at their longest
  const cut = await p.evaluate(async () => {
    const P = Prologue, E = P._dom(), row = E.elder.querySelector('.peTask'), out = [];
    for (const g of [1, 2, 3]) {
      const beats = (P.SCRIPTS[g] ? P.SCRIPTS[g].call(P) : []);
      for (const b of beats) {
        if (!b.goal) continue;
        // every good one short of its price: the longest numbers the line can show
        const real = P.costLine, realH = P.hallNeeds, realA = P.afford, realA2 = P.afford2;
        const long = c => Object.keys(c || {}).filter(k => c[k]).map(k => k[0].toUpperCase() + k.slice(1) + ' ' + (c[k] - 1) + '/' + c[k]).join(' · ');
        P.costLine = key => long(Bld.effCost('P', key)); P.afford = () => false; P.afford2 = () => false;
        // the hall's next storey where the game raises one (game 3 opens on its top storey and raises none)
        const tcs = (Scenarios.RULES['prologue_' + g].tc || {})[g + 1];
        P.hallNeeds = () => tcs ? long(tcs.cost) + ' · Buildings 2/3' : '';
        let txt = '';
        try { txt = typeof b.goal === 'function' ? b.goal.call(P) : b.goal; } catch (e) { txt = ''; }
        P.costLine = real; P.hallNeeds = realH; P.afford = realA; P.afford2 = realA2;
        if (!txt) continue;
        P._goalBeat = { goal: txt }; P._task(E); P._fitTask(row);
        const t = row.querySelector('.pgt');
        out.push({ g, id: b.id, txt, cut: t.scrollWidth > t.clientWidth + 0.5, fit: row.className.replace('peTask', '').trim() });
      }
    }
    P._goalBeat = null; P._taskTxt = null;
    return out;
  });
  const cutShort = cut.filter(c => c.cut);
  ck('noDeedOfTheJourneyIsCutShortOnThisPhone', cut.length >= 20 && !cutShort.length, cutShort.length ? cutShort.map(c => `g${c.g} ${c.id}: "${c.txt}" (${c.fit})`).join('; ') : cut.length + ' task lines whole');
  // the NEW tag is whole inside the menu, and the card under it has not moved
  const nw = await p.evaluate(async () => {
    UI.deselect && UI.deselect(); if (UI.setMenuCollapsed) UI.setMenuCollapsed(false);
    await new Promise(r => setTimeout(r, 300));
    const c = document.querySelector('#buildmenu .bbtn.new'), m = document.getElementById('buildmenu'), bar = document.getElementById('bottombar');
    if (!c) return null;
    const cr = c.getBoundingClientRect(), mr = m.getBoundingClientRect(), br = bar.getBoundingClientRect(), tag = getComputedStyle(c, '::before');
    return { tagTop: cr.top + parseFloat(tag.top), menuTop: mr.top, cardTop: cr.top, barTop: br.top, barPad: parseFloat(getComputedStyle(bar).paddingTop), content: tag.content };
  });
  ck('aNewTagIsWholeInsideTheMenu', !!nw && /NEW/.test(nw.content) && nw.tagTop >= nw.menuTop - 0.5 && Math.abs(nw.cardTop - (nw.barTop + nw.barPad)) <= 1, JSON.stringify(nw));
  await ctx.close();
}

/* ---- 2c. THE BEGIN PLATE IS THE SETTINGS PAGE'S LIT PLATE (build 206 —
   the operator, on a gold plate: "hard to read and honestly looks bad
   especially relative to the logo … inviting the player to click and play is
   essential"; on a wordmark in the logo's own lettering over a blue ribbon:
   "too large, looks too much like the logo … busy … do some research"; then,
   on the menu: "rebuild to something that looks intuitive and clean.
   Re-review the settings menu because I really like that"). The research's
   answer: the logo is the hero, the play button the strongest BUTTON, every
   menu one component. So BEGIN wears TitleScreen's 'lit' plate — the very
   plate New Game wears after the journey, the settings page's chosen tab:
   its cut corner (build 215: a 45° cut its lines turn unbroken), its bright
   gold line with a darker one inside it, no
   straps, bosses or grain — and it is the one lit plate on the title, the
   tallest and widest. Measured at six sizes: the name reads on the plate
   (4.5:1, the plate measured with the name hidden), the word and the name
   share the plate's centre line, both clear of its lines and balanced above
   and below, the name on one line and clear of the corners, the word smaller
   than the logo's letters. ---- */
{
  const { p, ctx } = await page('?prologue=reset');
  const LINES = 4.5, CORNER = 12;
  const sizes = [[430, 727], [390, 664], [375, 560], [320, 480], [844, 390], [1440, 900]];
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const bad = [], read = [];
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(300);
    const m = await p.evaluate(() => {
      const btn = document.getElementById('btnBegin'), sm = btn && btn.querySelector('small'), lab = btn && btn.querySelector('.blab');
      if (!btn || !sm || !lab) return null;
      const box = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
      const logo = document.querySelector('#scrTitle .thead img, #scrTitle #logoArt');
      const s = getComputedStyle(sm), f = btn.querySelector(':scope > .t2f');
      const shown = [...document.querySelectorAll('#scrTitle .tmenu .abtn')].filter(e => e.getBoundingClientRect().width > 0);
      return { kind: btn.dataset.t2 || '', newKind: TitleScreen.KIND.btnTitleNew,
        frame: f ? { notch: !!f.querySelector('clipPath path[d^="M0,4L4,0H"]'), gold: !!f.querySelector('[stroke="#f2cf6c"]'),
          caps: f.querySelectorAll('circle, ellipse').length } : null,
        lit: shown.filter(e => e.dataset.t2 === 'lit').map(e => e.id),
        biggest: shown.every(e => e === btn || (e.offsetHeight < btn.offsetHeight && e.offsetWidth <= btn.offsetWidth)),
        b: box(btn), s: box(sm), l: box(lab), word: lab.textContent.trim(), fs: parseFloat(getComputedStyle(lab).fontSize),
        logo: logo && logo.offsetHeight ? box(logo) : null, color: s.color, lh: parseFloat(s.lineHeight) || 16 };
    });
    if (!m) { bad.push(`${w}x${h}: no BEGIN plate`); continue; }
    await p.evaluate(() => { document.querySelector('#btnBegin small').style.visibility = 'hidden'; });
    const shot = await p.screenshot({ clip: { x: m.s.x, y: m.s.y, width: Math.max(1, m.s.w), height: Math.max(1, m.s.h) } });
    await p.evaluate(() => { document.querySelector('#btnBegin small').style.visibility = ''; });
    const plate = await p.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, ch = [[], [], []];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) ch[k].push(d[i + k]);
      return ch.map(a => a.sort((p, q) => p - q)[a.length >> 1]);
    }, shot.toString('base64'));
    const cm = /rgba?\(([^)]+)\)/.exec(m.color), cv = cm ? cm[1].split(',').map(Number) : [255, 255, 255, 1];
    const a = cv.length > 3 ? cv[3] : 1, ink = [0, 1, 2].map(k => cv[k] * a + plate[k] * (1 - a));
    const L1 = lum(plate), L2 = lum(ink), contrast = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const cx = m.b.x + m.b.w / 2, top = m.l.y - m.b.y, bottom = m.b.y + m.b.h - (m.s.y + m.s.h);
    const wordOff = Math.abs(m.l.x + m.l.w / 2 - cx), nameOff = Math.abs(m.s.x + m.s.w / 2 - cx);
    const why = [];
    if (m.kind !== 'lit' || m.newKind !== 'lit') why.push(`plate ${m.kind}, New Game's ${m.newKind}`);
    if (!m.frame || !m.frame.notch || !m.frame.gold || m.frame.caps) why.push(`frame ${JSON.stringify(m.frame)}`);
    if (m.lit.length !== 1 || m.lit[0] !== 'btnBegin') why.push(`lit plates: ${m.lit.join(', ') || 'none'}`);
    if (!m.biggest) why.push('another plate as big');
    if (!/^begin$/i.test(m.word)) why.push(`the word reads "${m.word}"`);
    if (contrast < 4.5) why.push(`name ${contrast.toFixed(2)}:1 on the plate`);
    if (wordOff > 2.5) why.push(`BEGIN ${wordOff.toFixed(1)}px off the centre`);
    if (nameOff > 2) why.push(`name ${nameOff.toFixed(1)}px off the centre`);
    if (Math.min(top, bottom) < LINES + 3) why.push(`${Math.min(top, bottom).toFixed(1)}px from the plate's edge`);
    if (Math.abs(top - bottom) > 3) why.push(`${top.toFixed(1)}px above, ${bottom.toFixed(1)}px below`);
    if (m.s.h > m.lh * 1.5) why.push('name on two lines');
    if (m.s.w > m.b.w - 2 * CORNER) why.push('name into the corners');
    if (m.logo && m.fs * 0.75 > m.logo.h * 0.5) why.push(`the word ${m.fs}px beside a ${m.logo.h.toFixed(0)}px logo`);
    read.push(`${w}x${h} ${contrast.toFixed(1)}:1 ${top.toFixed(0)}/${bottom.toFixed(0)} plate ${m.b.h.toFixed(0)}`);
    if (why.length) bad.push(`${w}x${h} (${m.kind}): ${why.join(', ')}`);
  }
  ck('theBeginPlateIsTheSettingsPagesLitPlate', bad.length === 0, bad.join(' | ') || read.join('; '));
  await ctx.close();
}

/* ---- 2g. GAME 1 IS TAUGHT ON ITS OWN GROUND (operator, build 190: "build a
   farm after exhausting the berry bush … build a house next to the berry bush
   that was picked … teach them about berries, a farm, and the benefits of
   building a home next to the farm … force people to build and gather
   resources in a selected spot and no where else … have the villager next to
   the wood be the one selected, so there isn't that tight overlap between
   villagers"). Each good is gathered only round its mark, and an order off it
   is refused in the lesson's words; the house stands beside the bush and the
   farm on its picked-bare soil, nowhere else; the line that sends a hand to a
   good rings the idle hand NEAREST that good (the hand nearest the hall was
   sent to the trees and stood on the spot of the one already beside them, and
   the next ring fell on the pair); the bush, picked bare, holds the farm's
   line until it is, and the farm beside the house bonds the two ---- */
{
  const { p, ctx } = await page('?prologue=reset');
  await p.click('#btnBegin').catch(() => {});
  await p.waitForFunction(() => Screens.current === 'playing' && S.scenario === 'prologue_1', null, { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(3500);   // the establishing glide
  // the three goods' lines, each answered as the guide asks: who is rung, and who stands near them
  const g = await p.evaluate(() => {
    const P = Prologue, out = { rung: [] };
    UI.deselect && UI.deselect();
    const clear = u => Math.min(...P.vils().filter(o => o !== u).map(o => Math.hypot(o.x - u.x, o.y - u.y)));
    for (const [beat, mark] of [['open', 'berries'], ['wood', 'forest'], ['stone', 'stone']]) {
      P.simTick(0.05);
      const v = P._shown, raw = v && v.ring ? v.ring.call(P) : null;
      const u = raw && raw.u !== undefined ? Units.get(raw.u) : null, m = P.mark(mark);
      const idle = P.vils().filter(o => P.isIdle(o)).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y));
      out.rung.push({ beat, line: v && v.id, nearest: !!u && u === idle[0], clear: u ? +clear(u).toFixed(2) : 0 });
      if (u) Units.assignGather(u, m.x | 0, m.y | 0);
      for (let i = 0; i < 60; i++) G.simStep(0.05, 0.05);   // the hand walks to its work
    }
    for (let i = 0; i < 200; i++) G.simStep(0.05, 0.05);
    const v = P.vils(); let min = 99;
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) min = Math.min(min, Math.hypot(v[i].x - v[j].x, v[i].y - v[j].y));
    out.min = +min.toFixed(2);
    out.at = P._shown && P._shown.id;
    return out;
  });
  ck('eachGoodsLineRingsTheIdleHandNearestItsWork', g.rung.length === 3 && g.rung.every((r, i) => r.line === ['open', 'wood', 'stone'][i] && r.nearest),
    JSON.stringify(g.rung));
  ck('andNoTwoVillagersStandOnOneSpot', g.rung.every(r => r.clear >= 0.9) && g.min >= 1, `rung clear of the others by ${g.rung.map(r => r.clear).join(', ')} tiles; at work ${g.min} apart; then ${g.at}`);
  // an order off the lesson's ground (build 210, a playtest: "I can't cut any old tree"): the hand is
  // SENT to the ground Mira showed, with a note saying so — in hand or idle; the direct order stays refused
  const off = await p.evaluate(() => {
    const P = Prologue, W = CFG.W, x = 9, y = 18, shown = [], real = UI._showToast, m = Scenarios.live().marks.forest;
    UI._showToast = function (msg) { shown.push(String(msg)); return real.apply(this, arguments); };
    // the house's ghost waits (ONE TAP): a tap while it is out moves it, and this is about the gather
    UI.exitPlacement && UI.exitPlacement(); P._sug = { id: 'house', t: P.now() + 1e9 };
    const pre = { forest: S.map.terrain[y * W + x] === T.FOREST, seen: !!S.map.explored[y * W + x], may: Scenarios.mayGather(x, y) };
    const v = P.vils().find(o => P.onRes(o, 'wood')) || P.vils()[0];
    const z = R.cam.z, TL = CFG.TILE, sx = innerWidth / 2, sy = innerHeight / 2;
    R.cam.x = (x + 0.5) * TL - sx / z; R.cam.y = (y + 0.5) * TL - sy / z;
    // sent to the lesson's ground: a tile of the grove Mira showed (build 256: r 2.5 round its mark)
    const atMark = u => !!(u.task && u.task.type === 'gather' && Scenarios.mayGather(u.task.x, u.task.y) && Math.hypot(u.task.x - m[0], u.task.y - m[1]) <= 2.6);
    UI.select('unit', v.id);
    UI._toastAt = {}; UI.handleTap(sx, sy);
    const held = { msgs: shown.slice(), sent: atMark(v), sel: UI.sel };
    shown.length = 0; UI.deselect && UI.deselect();
    const idle = P.vils().find(o => o !== v) || P.vils()[0]; idle.task = null; idle.path = null;
    UI._toastAt = {}; UI.handleTap(sx, sy);
    const none = { msgs: shown.slice(), sent: atMark(idle) };
    idle.task = null; idle.path = null;
    const direct = Units.assignGather(idle, x, y);
    UI._showToast = real; P._sug = null;
    return { pre, held, none, direct };
  });
  ck('aGatherOffTheLessonsGroundIsSentToMirasGround', off.pre.forest && off.pre.seen && !off.pre.may && off.held.sent && off.held.msgs.includes('Off to the trees Mira showed you.') && !off.held.sel
    && off.none.sent && off.none.msgs.includes('Off to the trees Mira showed you.') && off.direct === false, JSON.stringify(off));
  /* ONE TAP (build 256 — the diagnosis: the line named a place off the screen, the chain was
     four taps, and the tap every player tried first, on the house itself, did nothing). Game 1
     keeps no site: the house may stand wherever its rules allow. Its line sets the ghost out,
     parked on its ground by the hall, and says so; the ring is the ghost itself; a tap on it
     builds, the nearest hand its builder; let go with the cross, it is set out again */
  const one = await p.evaluate(() => {
    const P = Prologue, m = Scenarios.live().marks;
    const cp = (k, x, y) => { const v = Bld.canPlace('P', k, x, y, { noCost: true, noSeal: true }); return v.ok ? 'ok' : v.code + ': ' + v.why; };
    for (const id of ['open', 'wood', 'stone']) { S.pro.done[id] = 1; S.pro.said[id] = 1; }
    S.pro.i = P._beats.findIndex(b => b.id === 'house'); P._shown = null; P._viewKey = null; P._aside = null; P._breathTo = 0;
    S.res.wood = Math.max(S.res.wood, 40); S.res.food = Math.max(S.res.food, 60);
    UI.deselect && UI.deselect();
    UI.exitPlacement && UI.exitPlacement(); P._sug = null;   // fresh: nothing set out yet
    P.simTick(0.05); P.simTick(0.05);
    const g = UI.placeGhost, sz = Bld.size('house');
    const ring = P._shown && P._shown.ring ? P._shown.ring.call(P) : null;
    const out = { placing: UI.placing, sug: !!UI._suggest, parked: !!(g && g.set), at: g && [g.x, g.y], site: m.houseSite, line: P._el.txt.textContent,
      ringOnGhost: !!(ring && g && Math.abs(ring.x - (g.x + sz / 2)) < 0.01 && Math.abs(ring.y - (g.y + sz / 2)) < 0.01),
      nomenu: document.body.classList.contains('pro-nobuild'), elsewhere: cp('house', m.houseSite[0] + 2, m.houseSite[1] + 3), builder: UI.builderFor };
    // the cross lets it go; a breath later the line sets it out again
    UI.cancelPlacement(); UI.exitPlacement();
    P.simTick(0.05);
    out.gone = !UI.placing;
    for (let i = 0; i < 60; i++) P.simTick(0.05);
    out.again = UI.placing === 'house' && !!UI._suggest && !!(UI.placeGhost && UI.placeGhost.set);
    return out;
  });
  ck('gameOnesHouseStandsWhereverItsRulesAllow', one.elsewhere === 'ok', one.elsewhere);
  ck('itsLineSetsTheHouseOutAsAGhostToTap', one.placing === 'house' && one.sug && one.parked && !!one.at && Math.abs(one.at[0] - one.site[0]) + Math.abs(one.at[1] - one.site[1]) <= 2
    && /Tap to build here\./.test(one.line) && one.ringOnGhost && one.nomenu && one.builder != null, JSON.stringify(one));
  ck('andLetGoWithTheCrossItIsSetOutAgain', one.gone && one.again, JSON.stringify({ gone: one.gone, again: one.again }));
  // the tap itself, as a finger makes it: on the ghost, where the guide has brought it into the open
  await p.waitForTimeout(1500);
  const tgt = await p.evaluate(() => {
    const g = UI.placeGhost, sz = Bld.size('house');
    if (!g) return null;
    const x = ((g.x + sz / 2) * CFG.TILE - R.cam.x) * R.cam.z, y = ((g.y + sz / 2) * CFG.TILE - R.cam.y) * R.cam.z;
    const el = document.elementFromPoint(x, y);
    return { x, y, gx: g.x, gy: g.y, open: el === R.cv };
  });
  if (tgt && tgt.open) { await p.mouse.move(tgt.x, tgt.y); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(300); }
  const built = await p.evaluate((t) => {
    const b = t && Bld.at(t.gx, t.gy);
    return { b: b ? b.key + (b.construction > 0 ? ':site' : '') : null, placing: UI.placing, last: UI.lastPlace,
      builders: b ? S.units.filter(u => u.task && u.task.type === 'build' && u.task.id === b.id).length : 0 };
  }, tgt);
  ck('andOneTapOnItBuilds', !!tgt && tgt.open && built.b === 'house:site' && built.placing === null && built.last && built.last.sug && !built.last.moved && built.builders >= 1,
    JSON.stringify({ tgt, built }));
  await ctx.close();
}

/* ---- 3. THE TITLE, and game 1 played by following the guide alone ---- */
{
  const { p, ctx } = await page('?prologue=reset');
  const t = await p.evaluate(() => {
    const vis = id => { const e = document.getElementById(id); return !!(e && e.offsetParent !== null && getComputedStyle(e).display !== 'none'); };
    return { active: Prologue.active(), begin: vis('btnBegin'), label: (document.querySelector('#btnBegin small') || {}).textContent || '', skip: vis('btnSkipJourney'),
      hidden: ['btnTitleNew', 'btnTitleBoard', 'btnTitleStore'].filter(id => document.getElementById(id) && !vis(id)).length,
      // the Cards plate went into the Marketplace at build 225: there is none to put away
      cards: !!document.getElementById('btnTitleCards'),
      // Load lives in the Settings since build 224, and the journey's title keeps it put away there too
      load: !!document.getElementById('btnTitleLoad') || (() => { SettingsPage.onShow('saves'); const b = !!document.querySelector('#scrSetx [data-act="load"]'); SettingsPage.open('general'); return b; })(),
      held: Prologue.holding(), scen: window.S && S.scenario };
  });
  ck('aFreshDeviceIsOnTheJourney', t.active && t.begin && /The First Fire · 1 of 3/.test(t.label) && t.skip, JSON.stringify(t));
  ck('andTheTitlePutsTheOtherDoorsAway', t.hidden === 3 && !t.cards && !t.load, t.hidden + ' of New Game, the board, the Marketplace put away; a Cards plate ' + t.cards + '; Load offered ' + t.load);
  ck('theFirstWorldWaitsBehindTheTitle', t.held && t.scen === 'prologue_1', `holding ${t.held}, ${t.scen}`);
  await p.evaluate(() => { window.__held = S; });
  await p.click('#btnBegin');
  await p.waitForFunction(() => Screens.current === 'playing', null, { timeout: 30000 }).catch(() => {});
  const o = await p.evaluate(() => ({ cur: Screens.current, same: S === window.__held }));
  ck('beginOpensTheWorldThatWaited', o.cur === 'playing' && o.same, JSON.stringify(o));
  await p.waitForTimeout(3000);   // the establishing glide
  // (the Elder's panel is position: fixed, so it has no offsetParent: shown is its box)
  const e1 = await p.evaluate(() => {
    const el = document.querySelector('#proElder'), r = el && el.getBoundingClientRect();
    const tg = document.getElementById('bmToggle');
    return { up: !!(el && getComputedStyle(el).display !== 'none' && r.width > 0), txt: (document.querySelector('#proElder .peTxt') || {}).textContent || '',
      nob: document.body.classList.contains('pro-nobuild'), tab: !!(tg && getComputedStyle(tg).display !== 'none') };
  });
  ck('andGameOneOpensWithNoBuildMenu', e1.nob && !e1.tab, 'pro-nobuild ' + e1.nob + ', Build tab shown ' + e1.tab);
  ck('theGuideSpeaksFirst', e1.up && /food/i.test(e1.txt), JSON.stringify(e1));
  /* and opens on the new land (operator, build 191: "Rewrite the first line to something
     like, 'We have arrived in an untamed world. Send our people to gather food so we do
     not go hungry.'") — the burned home is game 1's last word now (below) */
  ck('andOpensOnAnUntamedWorld', /untamed world/i.test(e1.txt) && /hungry/i.test(e1.txt) && !/burn/i.test(e1.txt), e1.txt);
  await p.evaluate(() => { window.__places = []; const rc = UI.confirmPlacement; UI.confirmPlacement = function () { const r = rc.apply(this, arguments); if (UI.lastPlace) window.__places.push(Object.assign({}, UI.lastPlace)); return r; }; });
  const run = await follow(p, 700);
  ck('gameOneIsWonByFollowingTheGuideAlone', run.over && run.clicks > 4, `over ${run.over} at ${run.clk.toFixed(0)} s of play, ${run.clicks} taps, lines ${run.seen.map(s => s.id).join(' › ')}`);
  ck('andEveryLineItSaidWasShort', run.said.length > 5 && run.said.every(t => t.split(/\s+/).filter(Boolean).length <= 15), run.said.filter(t => t.split(/\s+/).filter(Boolean).length > 15).join(' | ') || run.said.length + ' lines');
  ck('andEveryTapWasAnsweredWithinASecond', run.clicks > 4 && !run.slow.length, run.slow.join('; ') || run.clicks + ' taps');
  ck('andTheRingWasNeverDrawnWhereATapCannotLand', !run.blocked.length, run.blocked.join('; ') || 'clear');
  ck('andItRangTheGoodItsLineNamed', !run.wrong.length, run.wrong.join('; ') || 'agreed');
  ck('andItNeverRangAGreyButton', !run.grey.length, run.grey.join('; ') || 'none');
  const win = await p.evaluate(() => {
    const tc = S.buildings.find(b => b.owner === 'P' && b.key === 'tc');
    return { win: !!(S.over && S.over.win), cause: S.over && S.over.cause, cur: Screens.current, txt: (document.querySelector('#proElder .peTxt') || {}).textContent || '',
      done: Object.keys((S.pro && S.pro.done) || {}), level: tc && tc.level, houses: S.buildings.filter(b => b.owner === 'P' && b.key === 'house').length,
      stations: S.buildings.filter(b => b.owner === 'P' && ['lumber', 'quarry', 'farm', 'lodge', 'road'].includes(b.key)).length,
      places: (window.__places || []).slice(), vils: S.units.filter(u => u.owner === 'P' && u.kind === 'villager').length };
  });
  // food, wood and stone, then a roof and a new villager (operator, build 184)
  ck('andGameOneTeachesFoodWoodAndStone', ['open', 'wood', 'stone', 'house', 'train'].every(k => win.done.includes(k)), win.done.join(', '));
  /* TRIMMED TO ITS CORE (build 256 — the operator: "Game 1 runs ~22 steps and 7.8 min median vs a
     5 min target … Keep only what's needed to raise the hall to level 2: gather food, gather wood,
     build a house, train a villager, and the hall upgrade"): seven beats in this order and nothing
     between them, no station, road or lodge raised, and the scripted follower wins it in about
     four minutes of play (a person reads too: about five) */
  const ord = run.seen.map(s => s.id).filter(id => !/^aside:/.test(id) && !['relic', 'nobuilder', 'rival'].includes(id));
  const at = id => ord.indexOf(id);
  ck('gameOneIsEightBeats', JSON.stringify(ord) === JSON.stringify(['open', 'wood', 'stone', 'house', 'train', 'feed', 'grow', 'raise']) && win.stations === 0,
    ord.join(' › ') + '; stations ' + win.stations);
  ck('andIsWonInAboutFourMinutesOfPlay', run.clk >= 120 && run.clk <= 300 && run.clicks <= 60, `${run.clk.toFixed(0)} s of play, ${run.clicks} taps`);
  /* ONE TAP (build 256): the house went up from the ghost the line set out, tapped where it stood */
  const hp = win.places.find(q => q && q.key === 'house');
  ck('andTheHouseWentUpFromItsGhostInOneTap', !!hp && hp.sug && !hp.moved && win.houses >= 1, JSON.stringify(win.places));
  // the newcomer is still met happily: the training's praise (the old `newcomer` line, folded in)
  ck('aNewVillagerIsMetWithAHappyLine', run.said.some(t => /A new villager joins us/.test(t)) && at('train') < at('grow'), ord.join(' › '));
  /* MORE HANDS GATHER FASTER (operator, build 194): while the hall is gathered for, every hand
     at work and food to spare, Mira's waiting line is the tip, and the follower trains more */
  ck('whileTheHallIsGatheredForSheTipsToTrainMoreVillagers', run.said.some(t => /Train more villagers/.test(t)) && win.vils >= 7,
    'villagers ' + win.vils + ' — ' + (run.said.filter(t => /villagers?\b/i.test(t)).join(' | ') || 'never said'));
  /* …and the newcomer joins the berry picker first, so the food comes in fast enough to train
     another every half minute or so — and the clan never goes hungry for it */
  ck('theNewcomerIsSentToTheBerriesSoFoodTrainsHands', run.said.some(t => /Food trains villagers/.test(t)) && at('train') < at('feed') && at('feed') < at('grow') && run.minFood > 0,
    `lowest food ${run.minFood}; ` + ord.join(' › '));
  /* NEVER JUST WATCHING (build 257 — the operator, on the hall's wait: "we're slam bam up to this
     point, but now we're just sitting and watching"): while the hall is gathered for, a tap is
     asked of the player at least every 30 s (train, send, put an idle hand back to work) — the
     old wait went 56 and 59 s with nothing to do */
  const gt = run.taps.filter(q => q.line === 'grow').map(q => q.t), g0 = run.seen.find(q => q.id === 'grow'), g1t = run.seen.find(q => q.id === 'raise');
  const gaps = g0 && g1t ? [g0.t, ...gt, g1t.t].map((t, i, a) => i ? t - a[i - 1] : 0).slice(1) : [];
  ck('andTheHallsWaitAsksForATapAtLeastEveryHalfMinute', gaps.length >= 4 && Math.max(...gaps) <= 30, `taps in the wait ${gt.length}, longest gap ${gaps.length ? Math.max(...gaps).toFixed(0) : '?'} s`);
  ck('theHallWinsAndTheGuideHasTheLastWord', win.win && win.cause === 'hall' && win.cur === 'playing' && /first fire/i.test(win.txt), JSON.stringify(win));
  // …and it names the clan that burned the old home: the hook game 2's riders and game 3's battle answer
  ck('andHerLastWordNamesTheClanThatBurnedTheirHome', /burned our home/i.test(win.txt), win.txt);
  await p.waitForFunction(() => Prologue._asking, null, { timeout: 12000 }).catch(() => {});
  const ask = await p.evaluate(() => ({ asking: !!Prologue._asking, txt: (document.querySelector('#proElder .peTxt') || {}).textContent || '', name: (document.querySelector('#proElder .peIn') || {}).value || '' }));
  ck('andAsksWhatThePeopleShouldCallTheChief', ask.asking && /call you/i.test(ask.txt) && ask.name.length > 1, JSON.stringify(ask));
  await p.fill('#proElder .peIn', 'Tester');
  await p.click('#proElder [data-act="me"]');
  const end = await endScreen(p);
  const chief = await p.evaluate(() => localStorage.getItem('neo-chief'));
  ck('theNameIsTheChiefs', chief === 'Tester', 'neo-chief ' + chief);
  ck('theFirstWinPaysOneBronzeCard', JSON.stringify(end.runs) === JSON.stringify({ 'pro:1': ['bronze'] }), JSON.stringify(end.runs));
  // …and it is Master Builders (operator, build 191: "For game 1, make Master Builder the default card")
  const pro1 = await p.evaluate(() => { try { return (Deck.col().runs['pro:1'] || []).map(c => c.id); } catch (e) { return String(e); } });
  ck('andItIsMasterBuilders', JSON.stringify(pro1) === '["master_builders"]', JSON.stringify(pro1));
  ck('andTheEndScreenOpensTheJourneysTwoDoors', end.doors.includes('pro-next:Continue the journey') && end.doors.includes('pro-random:Play a random world'), end.doors.join(', '));
  /* nothing under the score but the score (operator, build 192, on game 1's
     end: "eliminate the extra text below") — the doors say what comes next */
  ck('andSaysNothingUnderTheScore', !end.line && !end.note, JSON.stringify({ line: end.line, note: end.note }));
  ck('theWinIsKeptOnTheDevice', !!(end.prog.done && end.prog.done[1]), JSON.stringify(end.prog));
  ck('andStaysOffTheWorldBoard', !!end.hold && /journey/i.test(end.hold), end.hold);
  /* THE NEXT GAME WAITS BEHIND THE REWARD (Prologue._armNext): founded once the
     card has settled, held still and unplayed, in the clan's own colour, its
     ground asked for while the player reads — and the reward screen still asks
     its own run (the collection and back, the game a door is tracked for) */
  await p.waitForFunction(() => Prologue.holding() && S.scenario === 'prologue_2', null, { timeout: 20000 }).catch(() => {});
  const pre = await p.evaluate(() => {
    const E = Prologue._endS;
    return { held: Prologue.holding() && S.scenario, cur: Screens.current, endWin: !!(E && E.over && E.over.win), endG: Prologue.endGame(),
      played: S.played, paused: !!S.paused, tunic: S.tunic && S.tunic.P, was: E && E.tunic && E.tunic.P, kept: Prologue.prog().tunic };
  });
  ck('theNextGameWaitsBehindTheReward', pre.held === 'prologue_2' && pre.cur === 'endgame' && pre.endWin && pre.endG === 1 && pre.played === false && pre.paused, JSON.stringify(pre));
  ck('andTheClanKeepsItsColour', !!pre.tunic && pre.tunic === pre.was && pre.tunic === pre.kept, JSON.stringify(pre));
  const col = await p.evaluate(async () => {
    DeckScreens.openCollection('endgame');
    const inCards = Screens.current;
    await new Promise(r => setTimeout(r, 300));
    DeckScreens.closeCollection();
    const doors = [...document.querySelectorAll('[data-act^="pro-"]')].filter(b => b.offsetParent).map(b => b.dataset.act);
    return { inCards, back: Screens.current, doors, held: Prologue.holding() && S.scenario };
  });
  ck('andTheCollectionLeadsBackToTheReward', col.inCards === 'cards' && col.back === 'endgame' && col.doors.includes('pro-next') && col.held === 'prologue_2', JSON.stringify(col));
  /* …and CONTINUE THE JOURNEY opens it at once: no plaque, the very world that waited.
     The wait is the press's own (Screens.enterGame's ready): the art, the bake, and since
     build 207 the ground under every view of the world's opening glide (Prologue.glideViews)
     — the journey opened on blurred stand-in ground where its glide began, and a reader who
     has read the reward has that ground painted behind it */
  await p.waitForFunction(() => { R.cam.z = R.defaultZoom(); const gv = Prologue.glideViews ? Prologue.glideViews() : null;
    return TerrainX.viewFrac() >= 1 && TerrainX.viewFrac(gv) >= 1 && Assets.artReady() && !R._bakeDue && !R._bake; },
    null, { timeout: 30000, polling: 250 }).catch(() => {});
  const go = await p.evaluate(() => {
    window.__held2 = S;
    const b = [...document.querySelectorAll('[data-act="pro-next"]')].find(x => x.offsetParent);
    const t0 = performance.now(); if (b) b.click();
    return { cur: Screens.current, same: S === window.__held2, ms: Math.round(performance.now() - t0), plaque: !!Screens._prepRun };
  });
  ck('continueTheJourneyOpensTheWaitingWorldAtOnce', go.cur === 'playing' && go.same && !go.plaque, JSON.stringify(go));
  await p.waitForTimeout(400);
  const g2 = await p.evaluate(() => ({ begun: Prologue._began === S, scen: S.scenario, endS: !!Prologue._endS }));
  ck('andItIsBegunLikeAnyJourneyGame', g2.begun && g2.scen === 'prologue_2' && !g2.endS, JSON.stringify(g2));
  // GAME 1 AGAIN pays nothing: one card a game, ever
  const again = await p.evaluate(() => {
    const before = Deck.total();
    Scenarios.found('prologue_1');
    const r = Prologue.endCard({});
    return { again: !!(r && r.again), before, after: Deck.total() };
  });
  ck('andAGameWonAgainPaysNothingMore', again.again && again.after === again.before, JSON.stringify(again));
  // CONTINUE THE JOURNEY founds game 2 at once
  await p.evaluate(() => Screens.show('title'));
  await p.waitForTimeout(600);
  const next = await p.evaluate(() => ({ label: (document.querySelector('#btnBegin small') || {}).textContent || '', held: Prologue.holding() && S.scenario }));
  ck('theTitleThenOffersTheSecondGame', /The Growing Clan · 2 of 3/.test(next.label) && next.held === 'prologue_2', JSON.stringify(next));
  await ctx.close();
}

/* ---- 4. game 2, by following the guide: the deck is taught, the hall rises to 3 ---- */
{
  const { p, ctx } = await page('?prologue=1', { 1: Date.now() - 60000 });
  // the card game 1's win paid (CFG.PROLOGUE.PICK): the card lesson plays it
  await p.evaluate(() => { Deck._add('master_builders', 1); Deck.saveCol(); });
  await p.click('#btnBegin');
  await p.waitForFunction(() => Screens.current === 'playing', null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(3000);
  // the scout's wounds, and who dealt them: an archer up the tower, by the arrows' own source
  await p.evaluate(() => {
    window.__scout = { hits: 0, fromTower: 0, wall: 0, toasts: [], by: [], lost: [] };
    const dmg = Units.damage;
    Units.damage = function (u, amt, by) {
      if (u && u.proScout) { window.__scout.hits++; const a = by && Units.get(by); if (a && a.perch) window.__scout.fromTower++; else window.__scout.by.push(a ? a.kind + '@' + (a.x | 0) + ',' + (a.y | 0) : String(by)); }
      // one of ours lost while the lesson plays: who, where, by whom (the contract's diagnosis)
      if (u && u.owner === 'P' && u.hp - amt <= 0) { const a = by && Units.get(by); window.__scout.lost.push(u.kind + '@' + (u.x | 0) + ',' + (u.y | 0) + ' by ' + (a ? a.kind + ':' + a.owner : String(by)) + ' in ' + (Prologue._shown && Prologue._shown.id)); }
      return dmg.apply(this, arguments);
    };
    const bd = Bld.damage;
    Bld.damage = function (b, amt) { if (b && b.owner === 'P' && b.key === 'wall' && Prologue.scout && Prologue.scout()) window.__scout.wall++; return bd.apply(this, arguments); };
    const t = UI._showToast;
    window.__grey = [];
    if (t) UI._showToast = function (msg) {
      if (Prologue._shown && /^(wall|scout|gate)/.test(Prologue._shown.id)) window.__scout.toasts.push(String(msg));
      if (/still needs/.test(String(msg))) window.__grey.push(String(msg));
      return t.apply(this, arguments);
    };
    // every confirmed placement: the first of each new kind goes up from its suggested ghost (build 256)
    window.__places = [];
    const rc = UI.confirmPlacement;
    UI.confirmPlacement = function () { const r = rc.apply(this, arguments); if (UI.lastPlace) window.__places.push(Object.assign({}, UI.lastPlace)); return r; };
    // the camp's crew through the opening (its most, as each lesson to the lodge ends): later
    // works may borrow a hand from it, so the rally lesson is judged there, not at the hall
    window.__crew = null; window.__crewOpen = true;
    const cp = Prologue._complete;
    Prologue._complete = function (b) {
      const r = cp.apply(this, arguments);
      if (b && window.__crewOpen) {
        const q = Prologue.mark('grove'), camp = q && S.buildings.find(x => x.owner === 'P' && x.key === 'lumber' && x.x === (q.x | 0) && x.y === (q.y | 0));
        if (camp) window.__crew = Math.max(window.__crew || 0, Bld.workersAssigned(camp));
        if (b.id === 'lodge') window.__crewOpen = false;
      }
      return r;
    };
    // every gather target the guide points at, and whether it stood on the town's side of the wall
    window.__out = [];
    const wf = Prologue.workFor;
    Prologue.workFor = function (u, res) {
      const r = wf.apply(this, arguments);
      if (r && Prologue.lineDone()) {
        const h = Prologue.homeSide(), i = (r.y | 0) * CFG.W + (r.x | 0), ui = (u.y | 0) * CFG.W + (u.x | 0);
        // judged for a hand on the home side alone: one the transport landed on the isle works the isle (build 196)
        if (h && h[ui] && !(h[i - 1] || h[i + 1] || h[i - CFG.W] || h[i + CFG.W])) window.__out.push((res || '?') + ' at ' + (r.x | 0) + ',' + (r.y | 0));
      }
      return r;
    };
  });
  const run = await follow(p, 1400);
  const g2w = await p.evaluate(() => ({ done: Object.keys((S.pro && S.pro.done) || {}),
    has: ['barracks', 'range', 'tower', 'wall', 'gate'].filter(k => S.buildings.some(b => b.owner === 'P' && b.key === k)),
    line: Prologue.lineForts().map(b => b.key + (b.construction > 0 ? ' site' : '') + (b.raised ? ' shut' : '')),
    need: Prologue.lineNeed(), towerOn: (() => { const t = S.buildings.find(b => b.owner === 'P' && b.key === 'tower'), m = Prologue.mark('towerSite');
      return !!t && !!m && t.x === (m.x | 0) && t.y === (m.y | 0) && Prologue.lineTiles().some(l => (l.x | 0) === t.x && (l.y | 0) === t.y) && Prologue.lineTaken(m); })(),
    scout: window.__scout, scoutLeft: !!Prologue.scout(),
    up: S.units.filter(u => u.owner === 'P' && window.Lookout && Lookout.sentUp(u)).length,
    tc: Bld.tcOf('P'),
    playedIds: (S.deck && S.deck.played) || [], mbPlayed: JSON.stringify((S.deck && S.deck.played) || []).includes('master_builders'),
    grey: window.__grey, out: window.__out, hurt: !!Prologue.hurtFort(),
    fishing: S.units.filter(u => u.owner === 'P' && u.kind === 'fishboat' && u.task && u.task.type === 'fish').length,
    isle: Prologue.onIsle(), mine: S.buildings.some(b => b.owner === 'P' && b.key === 'mine'),
    transport: S.units.some(u => u.owner === 'P' && u.kind === 'transport'), dock: S.buildings.some(b => b.owner === 'P' && b.key === 'dock' && !(b.construction > 0)),
    // the clan's farm from game 1: bonded to its house (a homestead) and worked
    farm: (() => { const fs = S.buildings.filter(b => b.owner === 'P' && b.key === 'farm'); const f = fs.find(b => Bld.workersAssigned(b) > 0 && Bld.homesteadMult(b) > 1) || fs[0];
      return f ? { bond: +Bld.homesteadMult(f).toFixed(2), worked: Bld.workersAssigned(f), all: fs.map(b => [b.x, b.y, Bld.workersAssigned(b)]) } : null; })(),
    troops: S.units.filter(u => u.owner === 'P' && Units.isMilitary(u)).length,
    // what game 1 handed on (build 256): the camp on the grove with its two hands, the quarry on
    // the rock, the road paved along its line, a second farm bonded to a home, the lodge on hunted ground
    opening: (() => {
      const m = k => Prologue.mark(k), on = (key, mk) => { const q = m(mk); return q ? S.buildings.find(b => b.owner === 'P' && b.key === key && b.x === (q.x | 0) && b.y === (q.y | 0)) : null; };
      const camp = on('lumber', 'grove'), quarry = on('quarry', 'rock'), farms = S.buildings.filter(b => b.owner === 'P' && b.key === 'farm');
      const lodge = S.buildings.find(b => b.owner === 'P' && b.key === 'lodge'), h = S.map.hunted || {};
      return { camp: !!camp, crew: window.__crew != null ? window.__crew : camp ? Bld.workersAssigned(camp) : 0, crewEnd: camp ? Bld.workersAssigned(camp) : 0, quarry: !!quarry, road: Prologue.roadPaved(), farms: farms.length,
        bonded: farms.filter(f => Bld.homesteadMult(f) > 1).length, lodge: !!lodge && !!h[lodge.y * CFG.W + lodge.x] };
    })(),
    places: window.__places.slice() }));
  /* THE LAKE ISLES' WORKS (operator, build 184: "Add roads, hunters lodge, barracks,
     archers towers and walls to level 2"; the road and the lodge went to game 1 in build
     195): the clan greeted, each work taught and standing, an archer on the tower */
  ck('gameTwoTeachesTheDefences', ['welcome', 'barracks', 'range', 'tower', 'man', 'wall', 'deck'].every(k => g2w.done.includes(k))
    && g2w.has.length === 5 && g2w.up > 0,
    `taught ${g2w.done.join(', ')}; standing ${g2w.has.join(', ')}; archers up ${g2w.up}`);
  /* GAME 2 OPENS ON WHAT GAME 1 GAVE UP (build 256 — the operator: "Move lumber camp, quarry,
     roads, hunting, the lodge, rally points and any other steps into the opening of game 2, in a
     sensible order"): after the welcome and before the map, in this order; each standing at the
     end; and the first of each new kind raised from its suggested ghost, one tap */
  {
    const o2 = run.seen.map(s => s.id), at2 = id => o2.indexOf(id);
    const OPEN = ['welcome', 'lumber', 'rally', 'train2', 'quarry', 'road', 'farm', 'hunt', 'lodge', 'map'];
    const inOrder = OPEN.every((k, i) => at2(k) >= 0 && (!i || at2(OPEN[i - 1]) < at2(k)));
    ck('gameTwoOpensOnWhatGameOneGaveUp', inOrder && OPEN.every(k => g2w.done.includes(k)) && g2w.opening.camp && g2w.opening.crew >= 2 && g2w.opening.quarry
      && g2w.opening.road && g2w.opening.farms >= 2 && g2w.opening.bonded >= 2 && g2w.opening.lodge,
      o2.slice(0, 12).join(' › ') + ' ' + JSON.stringify(g2w.opening));
    const firsts = ['lumber', 'quarry', 'farm', 'lodge'].map(k => g2w.places.find(q => q && q.key === k));
    ck('andTheFirstOfEachNewKindGoesUpFromItsGhost', firsts.every(q => q && q.sug), JSON.stringify(g2w.places));
    ck('andTheRoadIsDraggedAlongItsLine', run.drags.some(d => d.line === 'road') && g2w.opening.road && run.said.some(t => /10% faster/.test(t)), JSON.stringify(run.drags));
  }
  /* THE WALL, THE SCOUT AND THE GATE (operator, build 187): three sections laid one
     beside the other close the bridge, a scout comes out of the wood to the finished
     wall and falls to the archer on the tower (his blows land on the wall, never on
     anyone behind it), then a section is cut into a gate and the gate is opened —
     and while those lines are up the line tool says nothing over the guide */
  const order = run.seen.map(s => s.id), at = id => order.indexOf(id);
  /* THE TOWER STANDS ON THE NECK (build 205 — operator: "Let's build the tower on the neck
     of the land … I did it already on this one and now the game is stuck"): the tower is
     raised on the line's west tile, the line asks walls only of the tiles still open (two),
     and the third wall's line is never said over a closed bridge */
  ck('andTheTowerStandsOnTheNeckAsPartOfTheLine', g2w.towerOn && g2w.need === 2 && at('wall3') < 0, `tower on the neck ${g2w.towerOn}; walls asked ${g2w.need}; wall3 said at ${at('wall3')}`);
  ck('andItLaysTheWallASectionAtATimeUntilTheBridgeIsClosed', ['wall', 'wall2', 'wall3'].every(k => g2w.done.includes(k)) && at('wall') >= 0 && at('wall') < at('wall2')
    && g2w.line.length === g2w.need, `lines ${order.join(' › ')}; the line ${g2w.line.join(', ')}`);
  ck('thenAScoutComesToTheWallAndFallsToTheTowersArcher', g2w.done.includes('scout') && at('scout') > at('wall2') && !g2w.scoutLeft
    && g2w.scout.fromTower >= 3 && g2w.scout.fromTower === g2w.scout.hits, JSON.stringify(g2w.scout));
  /* THE CARD LESSON PLAYS GAME 1's MASTER BUILDERS BEFORE THE BARRACKS (operator, build 191),
     so the barracks, range and tower stand the moment they are placed; then a warning of its
     own says why a barracks ("these are dangerous times … animals, enemy villagers, or the
     others"), then the instruction */
  ck('gameTwoPlaysMasterBuildersBeforeTheBarracks', g2w.done.includes('deck') && at('welcome') < at('deck') && at('deck') < at('danger') && at('danger') < at('barracks')
    && run.said.some(t => /Play Master Builders/.test(t)) && g2w.mbPlayed,
    `lines ${order.join(' › ')}; played ${JSON.stringify(g2w.playedIds)}`);
  ck('andTheBarracksLineSaysWhy', g2w.done.includes('danger') && run.said.some(t => /Dangerous times/.test(t) && /clan that burned us/.test(t))
    && run.said.some(t => /So we need soldiers\. Build a barracks/.test(t)), [...run.said].filter(t => /Dangerous|barracks/i.test(t)).join(' | '));
  ck('thenASectionIsCutIntoAGateAndOpened', ['gate', 'opengate'].every(k => g2w.done.includes(k)) && at('gate') > at('scout') && at('opengate') > at('gate')
    && g2w.line.filter(x => x === 'gate').length === 1 && g2w.line.filter(x => x === 'wall').length === g2w.need - 1, `the line ${g2w.line.join(', ')}; lines ${order.join(' › ')}`);
  /* MEND WHAT HE BROKE (operator, build 191): right after the scout, a villager is sent to the
     hurt section and it is whole again before the gate is cut */
  ck('thenTheScoutsDamageIsMended', g2w.scout.wall > 0 && g2w.done.includes('mend') && at('scout') < at('mend') && at('mend') < at('gate') && !g2w.hurt
    && run.said.some(t => /Mend the damaged wall/.test(t)), `blows on the wall ${g2w.scout.wall}; lines ${order.join(' › ')}; still hurt ${g2w.hurt}`);
  /* A GREY BUTTON SAYS WHAT IT IS MISSING (operator, build 191): before the hall's gathering,
     the grey Upgrade is tapped and the refusal names the goods still wanting */
  ck('aGreyButtonIsTappedAndSaysWhatIsMissing', g2w.done.includes('greyed') && at('greyed') < at('grow') && g2w.grey.length > 0 && /\d+ (food|wood|stone|gold)/.test(g2w.grey[0]),
    `toasts ${JSON.stringify(g2w.grey)}; lines ${order.join(' › ')}`);
  /* THE HOME SIDE OF THE WALL (operator, build 191: "this instruction sends someone to build north
     of the wall we just created … send them to one of the bushes inside the players territory"):
     once the line stands, no gather ring points past it */
  ck('andNoGatherRingPointsPastTheWall', !g2w.out.length, g2w.out.slice(0, 6).join('; ') || 'all inside');
  /* NOBODY GOES HUNGRY ON THE LAKE ISLES (build 197): the clan opens with game 1's farm,
     bonded to a house and worked from the first morning. A soldier eats half again a
     villager's share and nothing in the lesson gathers food before the fishing boat, so
     without it the granary ran dry about the gate and the tower's archer deserted (build
     195's CI: "A hungry Archer deserts"); a reader slower than the follower starved sooner */
  ck('andTheGrowingClanNeverGoesHungry', run.minFood > 0 && !!g2w.farm && g2w.farm.bond > 1 && g2w.farm.worked > 0 && g2w.troops >= 2 && !g2w.scout.lost.length,
    `lowest food ${run.minFood}; the farm ${JSON.stringify(g2w.farm)}; soldiers ${g2w.troops}`);
  ck('andTheLineToolSaysNothingOverTheGuide', !g2w.scout.toasts.some(t => /Drag along|Wall line|needs a builder|walled in|under attack/i.test(t)), g2w.scout.toasts.join(' | ') || 'quiet');
  /* THE MAP (build 196: "We want to teach about the map"): opened from its button, a tap
     on the small isle flies the view there, a tap on the village brings it home, and it is
     folded again — before the defences are raised */
  ck('gameTwoTeachesTheMap', ['map', 'mapjump', 'islet', 'maphome', 'mapfold'].every(k => g2w.done.includes(k))
    && at('map') < at('mapjump') && at('mapjump') < at('maphome') && at('maphome') < at('mapfold') && at('mapfold') < at('barracks'),
    `lines ${order.join(' › ')}`);
  /* THE LAND GUARDS ITSELF (build 196: "using water and mountains as a natural defense,
     berries and wood or defenses as well"): said before a wall is laid, the land bridge the
     one way in — the reason the wall goes there */
  ck('andWhatTheLandItselfGuards', ['nature', 'nature2'].every(k => g2w.done.includes(k)) && at('nature2') < at('wall')
    && run.said.some(t => /Water and mountains guard our isle/.test(t)) && run.said.some(t => /woods and berry bushes block the way/.test(t)),
    [...run.said].filter(t => /guard|block/.test(t)).join(' | ') || 'not said');
  /* THE DOCK (build 196: "you'll really need to spend some time on teaching the player the
     dock cause that's very important"): raised on the east shore, a fishing boat sent onto the
     shoal, a transport, two villagers aboard, the crossing, and on the isle the gold seam
     claimed (a mine) and its stone broken */
  ck('andTheDockCarriesTheClanToTheIsle', ['dock', 'fishboat', 'fish', 'transport', 'board', 'sail', 'claim', 'islestone'].every(k => g2w.done.includes(k))
    && at('dock') < at('fish') && at('fish') < at('board') && at('board') < at('sail') && at('sail') < at('claim')
    && g2w.dock && g2w.transport && g2w.fishing > 0 && g2w.isle > 0 && g2w.mine,
    `lines ${order.join(' › ')}; fishing ${g2w.fishing}, on the isle ${g2w.isle}, mine ${g2w.mine}`);
  /* ITS PACE (build 196: "game two should roughly last 10 minutes … 2 to 5 minutes in either
     direction … fine"): the follower, who waits for every ring as SPACE[2] holds it back and
     taps a reaction time after, plays it in about six and a half minutes of the world's
     clock; a person reads, looks and slips — the band holds it from collapsing or swelling */
  ck('andGameTwosPaceIsKept', run.over && run.clk >= 300 && run.clk <= 720, run.clk.toFixed(0) + ' s of play');
  ck('gameTwoIsWonByFollowingTheGuideAlone', run.over && run.played >= 1, `over ${run.over} at ${run.clk.toFixed(0)} s, ${run.clicks} taps, cards played ${run.played}, lines ${run.seen.map(s => s.id).join(' › ')}`);
  // …and she calls the chief by the name chosen at the end of game 1 ("Tester", above)
  ck('andMiraCallsTheChiefByTheNameTheyChose', run.said.some(t => /^Welcome back, Chief Tester\./.test(t)) && run.said.filter(t => /Chief Tester/.test(t)).length >= 2,
    run.said.filter(t => /chief/i.test(t)).join(' | ') || 'never');
  ck('andEveryLineItSaidWasShortToo', run.said.length > 5 && run.said.every(t => t.split(/\s+/).filter(Boolean).length <= 15), run.said.filter(t => t.split(/\s+/).filter(Boolean).length > 15).join(' | ') || run.said.length + ' lines');
  ck('andEveryTapOfGameTwoWasAnsweredWithinASecond', run.clicks > 4 && !run.slow.length, run.slow.join('; ') || run.clicks + ' taps');
  ck('andItsRingWasNeverDrawnWhereATapCannotLand', !run.blocked.length, run.blocked.join('; ') || 'clear');
  ck('andItRangTheGoodItsLineNamed', !run.wrong.length, run.wrong.join('; ') || 'agreed');
  ck('andItNeverRangAGreyButton', !run.grey.length, run.grey.join('; ') || 'none');
  const end = await endScreen(p);
  ck('theSecondWinPaysOneIronCard', JSON.stringify(end.runs) === JSON.stringify({ 'pro:2': ['iron'] }), JSON.stringify(end.runs));
  ck('andOffersTheThirdGame', end.doors.includes('pro-next:Continue the journey') && !end.line && !end.note, end.doors.join(', ') + ' / ' + end.line + ' / ' + end.note);
  // the third game waits behind this reward too, and its origin cards are its first screen
  await p.waitForFunction(() => Prologue.holding() && S.scenario === 'prologue_3', null, { timeout: 20000 }).catch(() => {});
  const g3 = await p.evaluate(() => {
    const held = Prologue.holding() && S.scenario, w = S, endG = Prologue.endGame();
    const b = [...document.querySelectorAll('[data-act="pro-next"]')].find(x => x.offsetParent);
    if (b) b.click();
    return { held, endG, cur: Screens.current, same: S === w };
  });
  ck('andTheThirdGameWaitsBehindItsReward', g3.held === 'prologue_3' && g3.endG === 2 && g3.cur === 'draft' && g3.same, JSON.stringify(g3));
  await ctx.close();
}

/* ---- 5. game 3: THE RECKONING — the origin cards, making ready, the army, the battle ---- */
{
  const { p, ctx } = await page('?prologue=1', { 1: Date.now() - 120000, 2: Date.now() - 60000 });
  // the card game 2's win paid (CFG.PROLOGUE.PICK): the battle plays it
  await p.evaluate(() => { Deck._add('iron_legion', 1); Deck.saveCol(); });
  await p.click('#btnBegin');
  await p.waitForFunction(() => Screens.current === 'draft' || Screens.current === 'playing', null, { timeout: 30000 }).catch(() => {});
  const d = await p.evaluate(() => {
    const ov = document.getElementById('draftOverlay'), el = document.getElementById('proDraft');
    return { cur: Screens.current, overlay: ov ? getComputedStyle(ov).display : 'none', elder: !!(el && el.offsetParent !== null), txt: el ? el.textContent : '' };
  });
  ck('gameThreeOpensOnItsOriginCards', d.cur === 'draft', d.cur);
  ck('andTheGuideExplainsThemInOneLine', d.overlay === 'none' && d.elder && /gift/i.test(d.txt), JSON.stringify(d));
  await p.waitForFunction(() => document.querySelectorAll('#draftCards > .flip').length >= 3, null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(600);
  await p.click('#draftCards > .flip >> nth=0'); await p.waitForTimeout(400);
  await p.click('#draftCards > .flip >> nth=0');
  await p.waitForFunction(() => Screens.current === 'playing', null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(3000);
  const run = await follow(p, 2400);
  const fin = await p.evaluate(() => ({ win: !!(S.over && S.over.win), cause: S.over && S.over.cause, done: Object.keys((S.pro && S.pro.done) || {}),
    lv: { barracks: Prologue.lv('barracks'), range: Prologue.lv('range') },
    has: ['siege', 'stable', 'warcamp'].filter(k => S.buildings.some(b => b.owner === 'P' && b.key === k && !(b.construction > 0))),
    bridges: (S.bridges || []).filter(b => b.owner === 'P').length, legion: JSON.stringify((S.deck && S.deck.played) || []).includes('iron_legion'),
    foe: S.buildings.filter(b => b.owner === 'A').map(b => b.key),
    army1: (S.armies && S.armies[1] || []).map(id => Units.get(id)).filter(Boolean).map(u => u.kind) }));
  /* HER LAST WORDS (build 203): after the hall falls she says three cards before the end
     screen — the clan that burned them gone, the chief thanked by name, the send-off */
  const last = [];
  for (let k = 0; k < 120; k++) {
    const t = await p.evaluate(() => ({ cur: Screens.current, txt: Prologue._el && Prologue._el.root.style.display !== 'none' ? Prologue._el.txt.textContent : '' }));
    if (t.txt && last[last.length - 1] !== t.txt) last.push(t.txt);
    if (t.cur === 'endgame') break;
    await p.waitForTimeout(250);
  }
  const ids = run.seen.map(s => s.id), at = id => ids.indexOf(id);
  ck('gameThreeIsWonByFollowingTheGuideAlone', run.over && fin.win && fin.cause === 'razed_rival_tc', `over ${run.over} at ${run.clk.toFixed(0)} s, ${JSON.stringify(fin)}, ${run.clicks} taps, lines ${ids.join(' › ')}`);
  /* MAKE READY (build 196: "how you would go about upgrading individual units … the remaining
     buildings"): a stronger barracks and a soldier raised a rank by its chevrons, a siege
     workshop, stone bought at the trading post, a stable and its riders, the range raised and
     its archers made longbows, a catapult, a sapper and his bridge over the river's narrows,
     and a war camp beyond it — all before the march */
  const ready = ['barracks2', 'rankup', 'workshop', 'trade', 'stable', 'riders', 'range2', 'longbow', 'catapult', 'sapper', 'bridge', 'warcamp'];
  ck('andItMakesReadyBeforeItMarches', ready.every(k => fin.done.includes(k) && at(k) >= 0 && at(k) < at('march')) && fin.lv.barracks >= 2 && fin.lv.range >= 2
    && fin.has.length === 3 && fin.bridges > 0, `done ${fin.done.join(',')}; levels ${JSON.stringify(fin.lv)}; standing ${fin.has.join(',')}; bridges ${fin.bridges}; lines ${ids.join(' › ')}`);
  ck('andItRaisesASoldierARankByTheChevrons', run.said.some(t => /tap the gold chevrons/.test(t)) && at('rankup') < at('longbow'), [...run.said].filter(t => /rank|chevron|longbow/i.test(t)).join(' | '));
  /* THE ARMY (build 196: "talk about how you group up armies to create armies and then talk
     about how you can send the entire army"): grouped on the field, saved as Army 1, joined by
     a card's champions, called by its banner and marched in its ranks */
  ck('andItGathersSavesAndCallsAnArmy', ['group', 'save', 'banner', 'march'].every(k => fin.done.includes(k)) && at('group') < at('save') && at('save') < at('banner') && at('banner') < at('march')
    && fin.legion && fin.done.includes('legion'), `lines ${ids.join(' › ')}; legion played ${fin.legion}`);
  /* THE CARD BEFORE THE BANNER (build 203: "before we group the army, let's play iron Legion.
     Let's have the soldiers march over next to the rest of the army … then let's click a
     soldier then let's group them up then let's save them as army one"): the champions are
     played, grouped and walked to the host, and only then is the whole army grouped and saved */
  ck('andTheLegionIsPlayedAndMarchedToTheArmyBeforeItIsGroupedAndSaved', at('legion') >= 0 && at('legion') < at('group')
    && ['champs', 'join'].every(k => fin.done.includes(k)) && (at('champs') < 0 || (at('legion') < at('champs') && at('champs') < at('group')))
    && (at('join') < 0 || (at('legion') < at('join') && at('join') < at('group')))
    && run.said.some(t => /^Now the whole army: select a soldier/.test(t))
    && fin.army1.filter(k => k === 'elite').length >= 4 && fin.army1.some(k => k !== 'elite'),
    `lines ${ids.join(' › ')}; Army 1 ${fin.army1.join(',')}`);
  ck('andTheYardsRiseInSoManyWords', run.said.some(t => /^Like our hall, our yards can rise\. Upgrade the barracks/.test(t))
    && run.said.some(t => /^Every yard can rise\. Upgrade the archery range/.test(t)) && at('barracks2') < at('rankup') && at('range2') < at('longbow'),
    [...run.said].filter(t => /yard|barracks|range/i.test(t)).join(' | '));
  ck('andTheRanksAreSaidAsTheyMarch', run.said.some(t => /Soldiers lead, archers follow, engines come last/.test(t)), [...run.said].filter(t => /lead|follow/.test(t)).join(' | ') || 'not said');
  /* THE BATTLE (build 196: "Focus on teaching them how to knock down walls attack the buildings
     and then ultimately destroy the town center"): the garrison sallies and falls to Chaos, the
     wall to Siege, a tower, their barracks and then the hall to Strike — in that order */
  ck('andThePitchedBattleIsFoughtByItsDoctrines', ['sally', 'siege', 'strike', 'yard'].every(k => fin.done.includes(k))
    && at('march') < at('sally') && at('sally') < at('siege') && at('siege') < at('strike') && at('strike') < at('yard') && at('yard') < at('hall')
    && !fin.foe.includes('barracks') && !fin.foe.includes('tc'), `lines ${ids.join(' › ')}; their works left ${fin.foe.join(',')}`);
  ck('andGameThreesPaceIsKept', run.over && run.clk >= 360 && run.clk <= 960, run.clk.toFixed(0) + ' s of play');
  ck('andEveryTapOfGameThreeWasAnsweredWithinASecond', run.clicks > 4 && !run.slow.length, run.slow.join('; ') || run.clicks + ' taps');
  ck('andGameThreesRingWasNeverDrawnWhereATapCannotLand', !run.blocked.length, run.blocked.join('; ') || 'clear');
  ck('andItRangTheGoodItsLineNamed', !run.wrong.length, run.wrong.join('; ') || 'agreed');
  ck('andItNeverRangAGreyButton', !run.grey.length, run.grey.join('; ') || 'none');
  ck('andGameThreeCallsTheChiefByNameToo', run.said.some(t => /^Chief Tester, the clan that burned us/.test(t)) && run.said.filter(t => /Chief Tester/.test(t)).length >= 2,
    run.said.filter(t => /chief/i.test(t)).join(' | ') || 'never');
  ck('andEveryLineOfGameThreeWasShort', run.said.every(t => t.split(/\s+/).filter(Boolean).length <= 15), run.said.filter(t => t.split(/\s+/).filter(Boolean).length > 15).join(' | ') || run.said.length + ' lines');
  ck('andHerLastWordsThankTheChiefAndSendThemOn', last.length >= 3 && /The clan that burned us is no more/.test(last[0])
    && /^Congratulations, Chief Tester! We are free\. No one will chase us out again\.$/.test(last[1])
    && /^You know the basics now\. Future games let you explore/.test(last[2])
    && last.every(t => t.split(/\s+/).filter(Boolean).length <= 15), last.join(' | ') || 'nothing said');
  const end = await endScreen(p);
  ck('theThirdWinPaysOneImperialCard', JSON.stringify(end.runs) === JSON.stringify({ 'pro:3': ['imperial'] }), JSON.stringify(end.runs));
  ck('andTheJourneyEndsOpeningTheWholeGame', end.doors.includes('pro-open:Your own world') && !end.line && !end.note && Object.keys(end.prog.done || {}).length === 3,
    end.doors.join(', ') + ' / ' + end.line + ' / ' + end.note);
  const after = await p.evaluate(() => { Screens.show('title'); return { active: Prologue.active(), begin: !!document.getElementById('btnBegin') }; });
  ck('andTheTitleIsTheOrdinaryOneAfter', !after.active && !after.begin, JSON.stringify(after));
  await ctx.close();
}

/* ---- 6. a lost game 3 offers to try it again, in its own world ---- */
{
  const { p, ctx } = await page('?prologue=1', { 1: Date.now() - 120000, 2: Date.now() - 60000 });
  await p.click('#btnBegin');
  await p.waitForFunction(() => Screens.current === 'draft', null, { timeout: 30000 }).catch(() => {});
  await p.evaluate(() => { Cards.pick(0); Screens.enterGame(); });
  await p.waitForFunction(() => Screens.current === 'playing', null, { timeout: 30000 }).catch(() => {});
  // game 3 is a battle (build 196): its loss is the clan's hall falling
  await p.evaluate(() => G.end(false, 'Our hall has fallen.', 'tc_destroyed'));
  const end = await endScreen(p);
  ck('aLostThirdGameOffersToTryAgain', end.doors.includes('pro-retry:Try again') && /Our hall fell/.test(end.line), end.doors.join(', ') + ' / ' + end.line);
  await p.click('.ceBtns [data-act="pro-retry"]');
  await p.waitForFunction(() => Screens.current === 'draft' || Screens.current === 'playing', null, { timeout: 30000 }).catch(() => {});
  const r = await p.evaluate(() => ({ cur: Screens.current, scen: S.scenario, over: !!S.over }));
  ck('andTryAgainFoundsItsOwnWorldAfresh', r.scen === 'prologue_3' && !r.over && (r.cur === 'draft' || r.cur === 'playing'), JSON.stringify(r));
  await ctx.close();
}

/* ---- 7. THE SKIP: two taps, and the ordinary title for good ---- */
{
  const { p, ctx } = await page('?prologue=reset');
  await p.click('#btnSkipJourney');
  const one = await p.evaluate(() => ({ txt: document.getElementById('btnSkipJourney').textContent, skipped: !!Prologue.prog().skipped }));
  await p.click('#btnSkipJourney');
  await p.waitForTimeout(500);
  const two = await p.evaluate(() => {
    const vis = id => { const e = document.getElementById(id); return !!(e && e.offsetParent !== null); };
    return { skipped: !!Prologue.prog().skipped, active: Prologue.active(), begin: !!document.getElementById('btnBegin'), newGame: vis('btnTitleNew'), scen: window.S && S.scenario };
  });
  ck('theSkipAsksBeforeItSkips', /again/i.test(one.txt) && !one.skipped, JSON.stringify(one));
  ck('andTheSecondTapGivesTheOrdinaryTitle', two.skipped && !two.active && !two.begin && two.newGame && !two.scen, JSON.stringify(two));
  await ctx.close();
}

/* ---- 8. OFF: a veteran device, an ordinary world ---- */
{
  const { p, ctx } = await page('?prologue=0');
  const r = await p.evaluate(async () => {
    // a device with a game founded before the journey existed is a veteran
    const q = Prologue._q;
    try { localStorage.removeItem('neo-prologue'); localStorage.setItem('neo-games', '3'); } catch (e) {}
    Prologue._q = null;
    const vet = Prologue.prog().veteran;
    Prologue._q = q;
    // an ordinary world: no scenario, no Elder, the whole build menu
    Screens._demo = false;
    G.newGame('plain-seed', 'calm', 'medium');
    for (let i = 0; i < 4; i++) G.simStep(0.05, 0.05);
    return { vet, scen: S.scenario || null, allow: S.allow || null, elder: !!document.getElementById('proUI') && getComputedStyle(document.getElementById('proUI')).display !== 'none',
      nob: document.body.classList.contains('pro-nobuild'), allows: ['barracks', 'wonder', 'house'].every(k => Scenarios.allows(k)) };
  });
  ck('aVeteranDeviceIsNeverSentOnTheJourney', r.vet === true, 'veteran ' + r.vet);
  ck('anOrdinaryWorldCarriesNoScenarioAndNoElder', !r.scen && !r.elder && !r.nob && r.allows, JSON.stringify(r));
  /* THE COUNT THE JOURNEY READS (Screens.gamesFounded, once the old lesson's
     own suite went with it in build 208): a fresh device has founded nothing
     and is sent; a device that never kept a count but carries any trace of
     earlier play is seeded a veteran on its first read; and a Replay
     re-founds a world already counted, so it steps nothing */
  const c = await p.evaluate(() => {
    const KEYS = ['neo-games', 'neo-finished-seeds', 'neo-active-slot', 'neo-emergency', 'neo-draft-help'];
    const wipe = () => { for (const k of KEYS) { try { localStorage.removeItem(k); } catch (e) {} } Screens._mem = {}; };
    const q = Prologue._q;
    const decide = () => { try { localStorage.removeItem('neo-prologue'); } catch (e) {} Prologue._q = null; const v = Prologue.prog().veteran; Prologue._q = q; return v; };
    wipe();
    const fresh = { n: Screens.gamesFounded(), vet: decide() };
    const seeded = {};
    for (const k of KEYS.slice(1)) {
      wipe();
      try { localStorage.setItem(k, k === 'neo-finished-seeds' ? '["12345"]' : '1'); } catch (e) {}
      seeded[k] = { n: Screens.gamesFounded(), vet: decide() };
    }
    wipe();
    try { localStorage.setItem('neo-games', '5'); } catch (e) {}
    const seed0 = S.seed, before = Screens.gamesFounded();
    let err = null;
    try { Screens.replayRun(); } catch (e) { err = String(e && e.message || e); }
    return { fresh, seeded, replay: { before, after: Screens.gamesFounded(), same: S.seed === seed0, scen: S.scenario || null, err } };
  });
  ck('aFreshDeviceHasFoundedNothingAndIsSent', c.fresh.n === 0 && c.fresh.vet === false, JSON.stringify(c.fresh));
  ck('aDeviceWithAnyTraceOfEarlierPlayIsAVeteran', Object.values(c.seeded).every(s => s.n === 1 && s.vet === true), JSON.stringify(c.seeded));
  ck('aReplayFoundsNoNewGame', c.replay.before === 5 && c.replay.after === 5 && c.replay.same && !c.replay.scen && !c.replay.err, JSON.stringify(c.replay));
  await ctx.close();
}

/* ---- 9. A BRAND-NEW DEVICE NEVER SEES THE TITLE (build 256 — the operator: "~30% of
   brand-new players see the title and never tap New Game … A device with no history skips
   the title screen: splash → straight into game 1's establishing glide over the preloaded
   map → the Elder's first line … 'Skip the journey' stays reachable: a small link during the
   glide and in the pause menu. Returning devices see the title as today"). No tap opens the
   world; the menu is never shown on the way; the sound waits for the first tap; the link over
   the glide skips the journey in two taps; a reload meets the title (the world was entered);
   the pause menu's Game tab carries the skip in a journey world and not in any other ---- */
{
  const ctx = await b.newContext({ viewport: { width: W, height: H } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + join(root, 'index.html') + '?prologue=new', { waitUntil: 'domcontentloaded' });
  const seen = { menu: false, title: false };
  for (let i = 0; i < 240; i++) {
    const st = await p.evaluate(() => {
      const m = document.querySelector('#scrTitle .tmenu'), t = document.getElementById('scrTitle');
      const shown = el => !!(el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none');
      return { cur: window.Screens && Screens.current, menu: !!(t && t.classList.contains('show') && shown(m) && !document.getElementById('splash')), title: !!(window.Screens && Screens.current === 'title') };
    }).catch(() => ({}));
    if (st.menu) seen.menu = true;
    if (st.title) seen.title = true;
    if (st.cur === 'playing') break;
    await p.waitForTimeout(250);
  }
  const at = await p.evaluate(() => ({ cur: Screens.current, scen: S && S.scenario, began: !!Prologue.prog().began, ctx: !!Sound.ctx,
    link: (() => { const el = document.getElementById('proSkipGlide'); return !!(el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== 'none'); })() }));
  ck('aBrandNewDeviceOpensOnTheFirstGameWithNoTap', at.cur === 'playing' && at.scen === 'prologue_1' && at.began && !seen.menu, JSON.stringify({ ...at, seen }));
  ck('andTheSoundWaitsForTheFirstTap', !at.ctx, 'an AudioContext at the glide: ' + at.ctx);
  ck('andALinkOverTheGlideOffersTheSkip', at.link, 'link shown ' + at.link);
  // two taps on the link, while the glide still shows it: the journey skipped for good, the title as a returning device's
  const lr = await p.evaluate(() => { const el = document.getElementById('proSkipGlide'); if (!el || !(el.getBoundingClientRect().width > 0)) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (lr) { await p.mouse.click(lr.x, lr.y); await p.waitForTimeout(600); await p.mouse.click(lr.x, lr.y); await p.waitForTimeout(1200); }
  const sk = await p.evaluate(() => ({ cur: Screens.current, skipped: !!Prologue.prog().skipped, active: Prologue.active(), newGame: (() => { const e = document.getElementById('btnTitleNew'); return !!(e && e.getBoundingClientRect().width > 0); })() }));
  ck('twoTapsOnTheLinkSkipTheJourneyForGood', !!lr && sk.cur === 'title' && sk.skipped && !sk.active && sk.newGame, JSON.stringify({ lr, ...sk }));
  await ctx.close();
  // the pause menu over a journey world carries the skip, two taps too
  {
    const ctxP = await b.newContext({ viewport: { width: W, height: H } });
    const pp = await ctxP.newPage();
    pp.on('pageerror', e => errs.push(String(e)));
    await pp.goto('file://' + join(root, 'index.html') + '?prologue=new', { waitUntil: 'domcontentloaded' });
    await pp.waitForFunction(() => window.Screens && Screens.current === 'playing' && S && S.scenario === 'prologue_1', null, { timeout: 60000, polling: 250 }).catch(() => {});
    // the link stands aside once someone is taken in hand (the panel that opens is under it)
    const ls = await pp.evaluate(() => { const vis = () => { const el = document.getElementById('proSkipGlide'); return !!(el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== 'none'); };
      const before = vis(); const u = S.units.find(x => x.owner === 'P' && x.kind === 'villager'); if (u) UI.select('unit', u.id); return { before, u: !!u }; });
    await pp.waitForTimeout(400);
    const lsAfter = await pp.evaluate(() => { const el = document.getElementById('proSkipGlide'); const on = !!(el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== 'none'); UI.deselect && UI.deselect(); return on; });
    ck('andTheLinkStandsAsideOnceSomeoneIsInHand', ls.before && ls.u && !lsAfter, JSON.stringify({ ...ls, after: lsAfter }));
    const pm = await pp.evaluate(() => { Screens.show('paused'); SettingsPage.onShow && SettingsPage.onShow('game');
      const b = document.getElementById('btnPauseSkipJourney'); return { cur: Screens.current, shown: !!(b && b.getBoundingClientRect().width > 0) }; });
    ck('andThePauseMenuCarriesItInAJourneyWorld', pm.shown, JSON.stringify(pm));
    if (pm.shown) { await pp.click('#btnPauseSkipJourney'); await pp.waitForTimeout(600); await pp.click('#btnPauseSkipJourney').catch(() => {}); await pp.waitForTimeout(1200); }
    const ps = await pp.evaluate(() => ({ cur: Screens.current, skipped: !!Prologue.prog().skipped, active: Prologue.active() }));
    ck('andTwoTapsThereSkipItToo', pm.shown && ps.cur === 'title' && ps.skipped && !ps.active, JSON.stringify(ps));
    await ctxP.close();
  }
  // a device that has entered the first game (a reload mid-game) meets the title as ever
  const ctx2 = await b.newContext({ viewport: { width: W, height: H } });
  await ctx2.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('neo-prologue', JSON.stringify({ v: 1, at: Date.now() - 60000, veteran: false, done: {}, began: Date.now() - 30000 })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', e => errs.push(String(e)));
  await p2.goto('file://' + join(root, 'index.html') + '?prologue=new', { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => window.Screens && Screens.current === 'title' && !document.getElementById('splash'), null, { timeout: 30000 }).catch(() => {});
  await p2.waitForTimeout(2500);
  const back = await p2.evaluate(() => ({ cur: Screens.current, begin: (() => { const e = document.getElementById('btnBegin'); return !!(e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden'); })() }));
  ck('aDeviceThatHasEnteredTheJourneyMeetsTheTitle', back.cur === 'title' && back.begin, JSON.stringify(back));
  // an ordinary (veteran) world: no skip in the pause menu
  const pv = await p2.evaluate(() => { Prologue.skip('test'); G.newGame('vet', 'calm', 'small'); Screens._demo = false; Screens.show('playing'); Screens.show('paused'); SettingsPage.onShow && SettingsPage.onShow('game');
    const b = document.getElementById('btnPauseSkipJourney'); return { shown: !!(b && b.getBoundingClientRect().width > 0) }; });
  ck('butNotInAnyOtherWorld', !pv.shown, JSON.stringify(pv));
  await ctx2.close();
}

for (const [k, v] of Object.entries(res)) console.log((v.startsWith('PASS') ? ' ' : '✗') + ' ' + k + ': ' + v);
if (errs.length) console.log('PAGE ERRORS:', errs.slice(0, 6));
await b.close();
if (fails.length || errs.length) { console.log('FAILURES:', fails.join(', ') || 'pageerrors'); process.exit(1); }
console.log('ALL PROLOGUE CHECKS PASS');
