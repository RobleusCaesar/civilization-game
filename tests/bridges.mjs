/* THREE BRIDGES, THREE CLEARANCES (operator, build 246: "Level 1 bridges
   shouldn't allow boats to pass underneath, too low and basic. Boats can pass
   under level 2 bridges; they will need to be redesigned to an arc so that
   either east west bridges, or north south bridges show boats sailing
   underneath of them. Level 3 bridges should be draw bridges… similar to a
   level 3 gate. IF a player places a level 3 gate in front of a level 3
   bridge… you don't want to have to raise two bridges… Level 1 bridge is
   mainly wood… level 2 bridge is stone and level 3 is wood and stone… all
   three bridges AND their construction and destruction sprites").

   What this file pins:
   1. CLEARANCE: a span carries people at every level; a hull passes under a
      stone arch (L2) and the drawbridge (L3), never the timber deck (L1); the
      rival's sea read (Path.sails) and its water bodies agree with the hull's
      own passability, and a real hull's path is refused / found accordingly.
   2. THE DRAWBRIDGE: only L3 has the lever, never while its works stand;
      raised, nobody crosses (friend or foe) and hulls still pass; a man on
      the deck steps off; a finished L3 comes down; the state rides a save.
   3. ONE LEVER AT A GATE: an L3 span where an L3 gate's drawbridge lands
      (the same way) is JOINED — no lever of its own, the gate's lever opens
      and closes the crossing; an L2 span or a span laid the other way is not.
   4. A HULL A LOW SPAN WAS LAID OVER puts out to open water.
   5. THE PICTURES: every file on disk at its size, exactly what
      tools/bridge-art/make.mjs draws (byte for byte); R.bridgePic picks the
      finished span, its damage by health, its raising stage by the works'
      share, the drawbridge's lift frame, the piers alone when joined, and a
      sapper's span going up by its progress.
   6. A HULL UNDER A SPAN IS DRAWN UNDER IT: the span is laid back over a
      hull behind or under it, never over one in front, never over a man on
      the deck; a raised north-south leaf stands over a man on the bank behind.
   7. THE PANEL says what each level lets through, offers the lever on an L3
      span alone and none on a joined one.

     node tests/bridges.mjs      # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import zlib from 'node:zlib';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fails = [], res = {};
const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };

/* ---- 5a. the files: on disk, at their sizes, exactly the generator's ---- */
{
  const dir = join(root, 'assets/bridge'), names = [];
  for (const lv of [1, 2, 3]) for (const d of ['h', 'v']) {
    const base = `bridge-l${lv}-${d}`;
    names.push(base, base + '-b1', base + '-b2', base + '-b3', base + '-d1', base + '-d2');
    if (lv === 3) names.push(base + '-lift', base + '-piers');
  }
  const size = (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  const missing = names.filter(n => !fs.existsSync(join(dir, n + '.png')));
  ck('everyBridgePictureIsOnDisk', !missing.length, names.length + ' pictures' + (missing.length ? ', missing ' + missing.join(' ') : ''));
  const bad = [];
  for (const n of names) {
    if (missing.includes(n)) continue;
    const [w, h] = size(join(dir, n + '.png'));
    const want = n.includes('-lift') ? (n.includes('-h-') ? [224 * 6, 224 * 3] : [160 * 6, 288 * 3]) : n.includes('-h') ? [224, 224] : [160, 288];
    if (w !== want[0] || h !== want[1]) bad.push(n + ' ' + w + 'x' + h);
  }
  ck('andEachAtItsSize', !bad.length, bad.join(', ') || 'h 224x224, v 160x288 (128 art px a tile), lift sheets 6 frames x 3 damage rows');
  // the shipped art IS the generator's: drawn again, byte for byte
  const tmp = fs.mkdtempSync(join(os.tmpdir(), 'bridge-art-'));
  execFileSync(process.execPath, [join(root, 'tools/bridge-art/make.mjs'), tmp], { stdio: 'pipe' });
  // compared as PIXELS, never as file bytes: the deflate stream may differ
  // between Node's zlib builds while the picture is the same
  const pixels = (f) => {
    const b = fs.readFileSync(f), w = b.readUInt32BE(16), h = b.readUInt32BE(20), ct = b[25];
    const idat = []; let o = 8;
    while (o < b.length) { const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8); if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
    const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = ct === 6 ? 4 : 3, stride = w * bpp, out = Buffer.alloc(h * stride);
    for (let y = 0; y < h; y++) {
      const f0 = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? out[y * stride + x - bpp] : 0, up = y ? out[(y - 1) * stride + x] : 0, c = (x >= bpp && y) ? out[(y - 1) * stride + x - bpp] : 0;
        let v = row[x];
        if (f0 === 1) v += a; else if (f0 === 2) v += up; else if (f0 === 3) v += (a + up) >> 1;
        else if (f0 === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
        out[y * stride + x] = v & 255;
      }
    }
    return out;
  };
  const differ = names.filter(n => fs.existsSync(join(dir, n + '.png')) &&
    !pixels(join(tmp, n + '.png')).equals(pixels(join(dir, n + '.png'))));
  ck('andExactlyWhatTheGeneratorDraws', !differ.length, differ.length ? 'redraw differs: ' + differ.join(' ') : 'tools/bridge-art/make.mjs redraws all ' + names.length + ' pixel for pixel');
  fs.rmSync(tmp, { recursive: true, force: true });
}

const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 900, height: 700 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errs.push('console: ' + m.text()); });
await p.goto('file://' + join(root, 'index.html?prologue=0'), { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(900);

const out = await p.evaluate(async () => {
  const res = {}, fails = [];
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };
  const idx = MapGen.idx;
  // a clear field round (20, 20) with a north-south channel at x = 20
  const setup = (seed) => {
    Screens._demo = false;
    G.newGame(seed, 'moderate', 'large'); Screens.show('playing'); S.paused = true;
    const tc = Bld.tcOf('P'); tc.x = 8; tc.y = 6;
    S.buildings = S.buildings.filter(o => o === tc);
    S.units = []; S.bridges = []; S.map.bridge.fill(0); S.relic = null; S.relic2 = null;
    for (let y = 10; y <= 34; y++) for (let x = 10; x <= 34; x++) S.map.terrain[idx(x, y)] = T.GRASS;
    for (let y = 10; y <= 34; y++) S.map.terrain[idx(20, y)] = T.WATER;
    S.map.explored.fill(1); Bld._block = null; UI.deselect();
    return tc;
  };
  const both = (x, y) => [Path.passable(x, y, 'P'), Path.passable(x, y, 'P', 'water'), Path.passable(x, y, 'A')];

  /* ---- 1. clearance by level ---- */
  setup('br1');
  Bld.buildBridge('P', 20, 22);
  const br = Bld.bridgeAt(20, 22);
  const lv = {};
  for (const L of [1, 2, 3]) { br.level = L; Bld._block = null; lv[L] = both(20, 22); }
  ck('aSpanCarriesPeopleAtEveryLevel', lv[1][0] && lv[2][0] && lv[3][0] && lv[1][2] && lv[3][2], JSON.stringify(lv));
  ck('aHullPassesUnderTheArchAndTheDrawbridgeNeverTheTimberDeck', !lv[1][1] && lv[2][1] && lv[3][1],
    'hull: L1 ' + lv[1][1] + ', L2 ' + lv[2][1] + ', L3 ' + lv[3][1]);
  // the rival's sea read and water bodies agree with the hull's own passability
  br.level = 1; Bld._block = null;
  const sailsL1 = Path.sails(idx(20, 22)), bodyL1 = AI.waterBody(20, 15);
  br.level = 2; Bld._block = null;
  const sailsL2 = Path.sails(idx(20, 22)), bodyL2 = AI.waterBody(20, 15);
  ck('andTheRivalsSeaReadAgrees', !sailsL1 && sailsL2 && bodyL1 && bodyL2 && !bodyL1.mask[idx(20, 30)] && !!bodyL2.mask[idx(20, 30)],
    'Path.sails L1 ' + sailsL1 + ' L2 ' + sailsL2 + '; the channel north of an L1 span is cut off from the south (' + (bodyL1 && bodyL1.size) + ' vs ' + (bodyL2 && bodyL2.size) + ' tiles)');
  // a real hull: ordered from north of the span to south of it
  const boat = Units.spawn('transport', 'P', 20.5, 14.5); boat.x = 20.5; boat.y = 14.5;
  br.level = 1; Bld._block = null;
  const okL1 = Units.setPath(boat, 20, 30);
  const passesL1 = !!(boat.path && boat.path.length && boat.path.some(pt => (pt.x | 0) === 20 && (pt.y | 0) === 30));
  br.level = 2; Bld._block = null;
  const okL2 = Units.setPath(boat, 20, 30);
  const passesL2 = !!(boat.path && boat.path.some(pt => (pt.x | 0) === 20 && (pt.y | 0) === 22));
  ck('andAHullsRouteKnowsIt', !passesL1 && okL2 && passesL2, 'under L1: ' + (okL1 ? 'a path that stops short' : 'no path') + '; under L2: through the arch ' + passesL2);

  /* ---- 2. the drawbridge ---- */
  br.level = 2; br.raised = false; Bld._block = null;
  const leverL2 = Bld.canBridgeToggle(br);
  br.level = 3; Bld._block = null;
  br.upgrading = 1; const leverWorks = Bld.canBridgeToggle(br); br.upgrading = 0;
  const leverL3 = Bld.canBridgeToggle(br);
  ck('onlyTheDrawbridgeHasALever', !leverL2 && !leverWorks && leverL3, 'L2 ' + leverL2 + ', L3 with works ' + leverWorks + ', L3 ' + leverL3);
  const man = Units.spawn('villager', 'P', 20.5, 22.5); man.x = 20.5; man.y = 22.5; man.path = null; man.task = null;
  Bld.toggleBridge(br);
  const up = both(20, 22);
  ck('raisedNobodyCrossesAndHullsStillPass', br.raised && !up[0] && !up[2] && up[1], 'raised: land P ' + up[0] + ', land A ' + up[2] + ', hull ' + up[1]);
  ck('andAManOnTheDeckStepsOff', (man.x | 0) !== 20 && Path.passable(man.x | 0, man.y | 0, 'P'), 'now at ' + man.x.toFixed(1) + ',' + man.y.toFixed(1));
  const snap = JSON.parse(JSON.stringify(S));
  G.loadJSON(JSON.stringify(snap));
  const br2 = Bld.bridgeAt(20, 22);
  ck('theDrawbridgeRidesASave', br2 && br2.raised === true && !Path.passable(20, 22, 'P'), 'raised after a load: ' + (br2 && br2.raised));
  Bld.toggleBridge(br2);
  ck('lowered the crossing opens', !br2.raised && Path.passable(20, 22, 'P'), '');
  // a span reinforced to L3 comes down: the crossing it was stays a crossing
  br2.level = 2; br2.raised = true; br2.upTo = 3; br2.upgrading = 0;
  Bld.finishBridgeUpgrade(br2);
  ck('aNewDrawbridgeComesDown', br2.level === 3 && !br2.raised && Path.passable(20, 22, 'P'), 'L' + br2.level + ' raised ' + br2.raised);

  /* ---- 3. one lever at a gate ---- */
  const gateCase = (spanLevel, spanDir) => {
    setup('br3');
    // an east-west wall at y = 20 across x 26..34, the gate at 30; the hall
    // north of it, so the outside (and the drawbridge) is south
    const tc = Bld.tcOf('P'); tc.x = 29; tc.y = 12; Bld._block = null;
    for (let x = 26; x <= 34; x++) S.map.terrain[idx(x, 21)] = T.MOAT;
    if (spanDir === 'h') { S.map.terrain[idx(29, 21)] = T.GRASS; S.map.terrain[idx(31, 21)] = T.GRASS; S.map.terrain[idx(30, 22)] = T.MOAT; }
    for (const dx of [-4, -3, -2, -1, 1, 2, 3, 4]) Bld.place('P', 'wall', 30 + dx, 20, { free: true, instant: true });
    const g = Bld.place('P', 'gate', 30, 20, { free: true, instant: true });
    g.level = 3; g.raised = false; Bld._block = null;
    const built = Bld.buildBridge('P', 30, 21);
    const s = Bld.bridgeAt(30, 21);
    if (s) { s.level = spanLevel; Bld._block = null; }
    return { g, s, built, span: Bld.drawbridgeSpan(g) };
  };
  {
    const { g, s, span } = gateCase(3, 'v');
    const joined = !!(s && Bld.bridgeGate(s) === g);
    const lever = s && Bld.canBridgeToggle(s);
    const down = Path.passable(30, 21, 'P');
    Bld.toggleDrawbridge(g);
    const gUp = [Path.passable(30, 21, 'P'), Path.passable(30, 21, 'P', 'water')];
    Bld.toggleDrawbridge(g);
    const gDown = Path.passable(30, 21, 'P');
    ck('anL3SpanBeforeAnL3GateIsJoinedToIt', joined && !lever, 'span at ' + (span && span.x + ',' + span.y) + ' (' + (s && s.dir) + '): joined ' + joined + ', its own lever ' + lever);
    ck('andTheGatesLeverWorksTheCrossing', down && !gUp[0] && gUp[1] && gDown, 'down ' + down + ', gate up: land ' + gUp[0] + ' hull ' + gUp[1] + ', down again ' + gDown);
    s.raised = true; Bld._block = null;
    ck('andItsOwnRaisedFlagIsNotRead', Path.passable(30, 21, 'P'), 'a joined span answers to its gate alone');
    // the panel: the joined span offers no lever and says why
    UI.selectBridge(30, 21);
    const html = document.getElementById('panel').innerHTML;
    ck('theJoinedPanelSaysOneLever', !/data-act="brlift"/.test(html) && /joined to the gatehouse/i.test(html), '');
    UI.select('bld', g.id);
    const gh = document.getElementById('panel').innerHTML;
    ck('andTheGatesLeverSaysSo', /bridge beyond it/.test(gh), (gh.match(/drawbridge<small>[^<]*/) || [gh.slice(0, 300)])[0]);
    UI.deselect();
  }
  {
    const { g, s } = gateCase(2, 'v');
    ck('anL2SpanBeforeTheGateStaysItsOwn', s && !Bld.bridgeGate(s), 'an arch is no drawbridge');
  }

  /* ---- 4. a hull a low span was laid over puts out to open water ---- */
  setup('br4');
  const hull = Units.spawn('fishboat', 'P', 20.5, 22.5); hull.x = 20.5; hull.y = 22.5; hull.path = null; hull.task = null;
  Bld.buildBridge('P', 20, 22);
  Units.update(0.05);
  ck('aHullUnderANewTimberDeckPutsOut', (hull.y | 0) !== 22 && Path.passable(hull.x | 0, hull.y | 0, 'P', 'water'), 'at ' + hull.x.toFixed(1) + ',' + hull.y.toFixed(1));
  // …and a fishing boat sent to that water takes the nearest it can reach
  const fb = Units.spawn('fishboat', 'P', 20.5, 15.5); fb.x = 20.5; fb.y = 15.5;
  S.map.resAmount[idx(20, 22)] = 30;
  const fished = Units.assignFish(fb, 20, 22);
  ck('andAFishingOrderUnderItSlides', !fished || (fb.task && !(fb.task.x === 20 && fb.task.y === 22)), 'ordered under the deck → ' + (fb.task ? fb.task.x + ',' + fb.task.y : 'refused'));

  /* ---- 5b. which picture a span wears ---- */
  setup('br5');
  for (const n of ['bridge-l1-h', 'bridge-l1-h-d1', 'bridge-l1-h-d2', 'bridge-l2-h-b2', 'bridge-l3-h-lift', 'bridge-l3-v-piers', 'bridge-l1-h-b1', 'bridge-l1-v-b3', 'bridge-l2-h', 'bridge-l2-v', 'bridge-l3-v-lift'])
    Assets.wantBridge(n);
  for (let i = 0; i < 60; i++) { if (Object.values(Assets.bridgeArt).every(v => v !== 0)) break; await nap(50); }
  Bld.buildBridge('P', 20, 22);
  const s5 = Bld.bridgeAt(20, 22);
  const nameOf = (pic) => { if (!pic) return null; for (const k in Assets.bridgeArt) if (Assets.bridgeArt[k] === pic.img) return k; return '?'; };
  const picks = {};
  picks.fresh = nameOf(R.bridgePic(s5));
  s5.hp = s5.maxhp * 0.5; picks.hurt = nameOf(R.bridgePic(s5));
  s5.hp = s5.maxhp * 0.2; picks.broken = nameOf(R.bridgePic(s5));
  s5.hp = s5.maxhp; s5.upTo = 2; s5.upTotal = 3; s5.upgrading = 1.5; picks.works = nameOf(R.bridgePic(s5));
  s5.upgrading = 0; s5.upTo = 0; s5.level = 3; Bld._block = null;
  R._brLift.delete('20,22'); R.bridgeLiftTick(s5, 0.1);
  const pDown = R.bridgePic(s5);
  Bld.toggleBridge(s5);
  for (let i = 0; i < 40; i++) R.bridgeLiftTick(s5, 0.1);
  const pUp = R.bridgePic(s5);
  picks.lift = nameOf(pDown) + ' frame ' + (pDown && pDown.sx / pDown.sw) + ' → ' + (pUp && pUp.sx / pUp.sw);
  const site = R.bridgeSitePic(20, 30, 'v', 0.9);
  picks.site = nameOf(site);
  ck('aSpanWearsItsPictureByHealthWorksAndLift',
    picks.fresh === 'bridge-l1-h' && picks.hurt === 'bridge-l1-h-d1' && picks.broken === 'bridge-l1-h-d2' &&
    picks.works === 'bridge-l2-h-b2' && /bridge-l3-h-lift frame 0 → 5/.test(picks.lift) && picks.site === 'bridge-l1-v-b3', JSON.stringify(picks));
  const pr = R.bridgePic(s5);
  ck('andItsRectIsTheArtsOwnDensity', pr && pr.w === 56 && pr.h === 56 && pr.x === 20 * 32 - 12 && pr.y === 22 * 32 - 16,
    pr && `${pr.w}x${pr.h} at ${pr.x},${pr.y} — 224 art px over 56 world px, 4 to the pixel, tile (0,0) at (48,64)`);

  /* ---- 6. a hull under a span is drawn under it ---- */
  setup('br6');
  Bld.buildBridge('P', 20, 22); const s6 = Bld.bridgeAt(20, 22); s6.level = 2; Bld._block = null;
  Assets.wantBridge('bridge-l2-h');
  for (let i = 0; i < 60 && !Assets.bridgeArt['bridge-l2-h']; i++) await nap(50);
  const g6 = document.createElement('canvas').getContext('2d');
  const under = Units.spawn('transport', 'P', 20.5, 22.6); under.x = 20.5; under.y = 22.6;
  const behind = Units.spawn('transport', 'P', 20.5, 21.6); behind.x = 20.5; behind.y = 21.6;
  const front = Units.spawn('transport', 'P', 20.5, 23.6); front.x = 20.5; front.y = 23.6;
  const walker = Units.spawn('villager', 'P', 20.5, 22.5); walker.x = 20.5; walker.y = 22.5;
  const o = [R.occludeByBridges(g6, under), R.occludeByBridges(g6, behind), R.occludeByBridges(g6, front), R.occludeByBridges(g6, walker)];
  ck('aHullUnderOrBehindASpanIsDrawnUnderIt', o[0] > 0 && o[1] > 0 && o[2] === 0 && o[3] === 0,
    'laid over: under ' + o[0] + ', behind ' + o[1] + ', in front ' + o[2] + ', a man on the deck ' + o[3]);
  // the PIXELS: a hull under the arch, drawn and then laid under the span,
  // shows the span's own deck where they overlap
  {
    const cv = document.createElement('canvas'); cv.width = 120; cv.height = 120;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.translate(-(20 * 32 - 30), -(22 * 32 - 40));
    const bp = R.bridgePic(s6);
    R._blitPic(g, bp);
    g.fillStyle = '#ff00ff'; g.fillRect(20 * 32 + 4, 22 * 32 - 4, 24, 30);   // a stand-in hull: magenta
    const n = R.occludeByBridges(g, under);
    // the deck: art rows 26..74 of the tile, world 22·32 + 6.5 .. + 18.5
    const d = g.getImageData(30 + 4, 40 + 8, 24, 9).data;
    let mag = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 20 && d[i + 2] > 240) mag++;
    ck('andTheDeckIsLaidOverHisPicture', n > 0 && mag < 10, mag + ' magenta pixels left over the deck after the lay-over');
  }
  // a raised north-south leaf stands over a man on the bank behind its hinge
  setup('br6v');
  for (let x = 10; x <= 34; x++) S.map.terrain[idx(x, 26)] = T.WATER;
  S.map.terrain[idx(20, 25)] = T.GRASS; S.map.terrain[idx(20, 27)] = T.GRASS;
  Bld.buildBridge('P', 22, 26); const sv = Bld.bridgeAt(22, 26); sv.level = 3; Bld._block = null;
  Assets.wantBridge('bridge-l3-v-lift');
  for (let i = 0; i < 40 && !Assets.bridgeArt['bridge-l3-v-lift']; i++) await nap(50);
  Bld.toggleBridge(sv); for (let i = 0; i < 40; i++) R.bridgeLiftTick(sv, 0.1);
  const bank = Units.spawn('villager', 'P', 22.5, 25.5); bank.x = 22.5; bank.y = 25.5;
  const south = Units.spawn('villager', 'P', 22.5, 27.5); south.x = 22.5; south.y = 27.5;
  const ov = [R.occludeByBridges(g6, bank), R.occludeByBridges(g6, south)];
  ck('aRaisedLeafStandsOverTheBankBehindIt', sv.dir === 'v' && ov[0] > 0 && ov[1] === 0, 'dir ' + sv.dir + ': behind the hinge ' + ov[0] + ', south bank ' + ov[1]);

  /* ---- 7. the panel says what each level lets through ---- */
  setup('br7');
  Bld.buildBridge('P', 20, 22); const s7 = Bld.bridgeAt(20, 22);
  const pane = (L) => { s7.level = L; s7.maxhp = s7.hp = CFG.BRIDGE.levels[L - 1].hp; Bld._block = null; UI.selectBridge(20, 22); return document.getElementById('panel').innerHTML; };
  const h1 = pane(1), h2 = pane(2), h3 = pane(3);
  ck('thePanelSaysWhatEachLevelLetsThrough', /too low for ships/.test(h1) && /ships sail under/.test(h2) && /ships pass under/.test(h3) &&
    /Timber Bridge/.test(h1) && /Stone Arch Bridge/.test(h2) && /Drawbridge/.test(h3), '');
  ck('andOffersTheLeverOnTheDrawbridgeAlone', !/data-act="brlift"/.test(h1) && !/data-act="brlift"/.test(h2) && /data-act="brlift"/.test(h3), '');
  document.querySelector('#panel [data-act="brlift"]').click();
  ck('andTheLeverWorks', s7.raised === true && /Lower the bridge/.test(document.getElementById('panel').innerHTML), '');
  UI.deselect();
  return { res, fails };
});
Object.assign(res, out.res); fails.push(...out.fails);
ck('noPageErrors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close();
console.log(JSON.stringify(res, null, 1));
if (fails.length) { console.log('FAILURES: ' + fails.join(', ')); process.exit(1); }
console.log('all bridge checks pass');
