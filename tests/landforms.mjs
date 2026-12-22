/* THE LANDFORMS (js/landforms.js; the lf* half of tools/terrain-core.src.js;
   CFG.LANDFORMS, CFG.MOUNTAINS; CLAUDE.md "THE LANDFORMS") — reed marshes, peat
   bogs, limestone pavements and sinkholes, in the room the big berry fields
   left, and a fifth more mountain.

     1  THE LAND (no browser: 96 worlds of all sixteen faces): each region holds
        only its own kinds; clear of the halls, the camps, the gold, the wood,
        the food and the slopes; never cutting the walkable land in two; drawing
        nothing from the world's own roll; off is the world without them
     2  THE MOUNTAINS: a fifth more, in every landform
     3  THE RULES: feet go round a marsh, a bog and a sinkhole and walk a
        pavement; nothing is built on any, no sapper reshapes one, no hull
        floats there; a tap and a hover say what it is; a save keeps it
     4  THE PICTURE: their pools are real water to the painter (a depth, a
        colour that varies with it, the moving ripples) and dry land to the
        rules; no two in a world wear one face while there is another; a chunk
        is a pure function of the world; the stand-in painter never leaves an
        invisible wall
   Run after touching js/landforms.js, js/map.js, tools/terrain-core.src.js. */
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
let pw; try { pw = (await import('playwright')).default ?? (await import('playwright')); } catch (e) { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0; const ck = (name, ok, note = '') => { if (!ok) bad++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (note !== '' ? '  (' + note + ')' : '')); };

// ---- 1-2: the generator alone ----------------------------------------------------------
{
  const src = ['config', 'map', 'landforms', 'tiers', 'crags'].map(f => readFileSync(join(root, 'js', f + '.js'), 'utf8'));
  const { CFG, MapGen, T, Landforms, Path } = new Function('const window={},location={search:"?tiers=1"};\n' + src.join('\n') + '\nreturn {CFG,MapGen,T,Landforms,Path}')();
  const OWN = { karst: ['pave', 'sink', 'marsh'], med: ['pave', 'sink', 'marsh'], carpathian: ['bog', 'marsh'], steppe: ['marsh'], tuscan: ['marsh', 'sink'] };
  const need = {}, wrong = [], close = [], cut = [], share = {}, sized = [], high = []; let worlds = 0, moved = 0, again = 0, rock0 = 0, rock1 = 0; const byLf = {};
  for (const lf in MapGen.VARIANTS) for (const v of MapGen.VARIANTS[lf]) need[lf + ':' + v] = 6;
  const pieces = (t, W, H) => { const lab = new Int32Array(t.length).fill(-1); let n = 0; for (let s = 0; s < t.length; s++) { const ok = i => { const x = i % W, y = (i / W) | 0; return x > 0 && y > 0 && x < W - 1 && y < H - 1 && !Path.blocksLand(t[i]); }; if (lab[s] >= 0 || !ok(s)) continue; const q = [s]; lab[s] = n; for (const i of q) for (const d of [1, -1, W, -W]) if (lab[i + d] < 0 && ok(i + d)) { lab[i + d] = n; q.push(i + d); } n++; } return lab; };
  for (let s = 1; s < 3000 && Object.values(need).some(Boolean); s++) {
    const seed = 'lf' + s, pk = MapGen.generate(seed, 'moderate', true), face = pk.landform + ':' + pk.variant; if (!need[face]) continue; need[face]--;
    CFG.W = CFG.H = need[face] % 3 === 0 ? CFG.SIZES.xlarge : need[face] % 3 === 1 ? CFG.SIZES.large : CFG.SIZES.medium;
    CFG.LANDFORMS.ON = false; const a = MapGen.generate(seed, 'moderate'); CFG.LANDFORMS.ON = true;
    const b = MapGen.generate(seed, 'moderate'), W = CFG.W, H = CFG.H, t = b.terrain, reg = MapGen.regionOf(b.landform, b.variant); worlds++;     // (a seed's face may turn with the board's size)
    const c = MapGen.generate(seed, 'moderate'); if (t.some((x, i) => x !== c.terrain[i])) again++;
    if (t.some((x, i) => x !== a.terrain[i] && !(x >= T.MARSH && a.terrain[i] === T.GRASS)) || b.resAmount.some((x, i) => x !== a.resAmount[i]) || JSON.stringify(a.spawns) !== JSON.stringify(b.spawns)) moved++;
    let n = 0, land = 0; const sh = share[b.landform] = share[b.landform] || [];
    for (let i = 0; i < t.length; i++) { const x = i % W, y = (i / W) | 0; if (t[i] !== T.WATER && t[i] !== T.MOUNTAIN) land++; if (t[i] < T.MARSH) continue; n++;
      if (!OWN[reg].includes(Landforms.NAMES[Landforms.kindOf(t[i])])) wrong.push(seed + ' ' + reg + ' ' + t[i]);
      if (t[i] === T.MARSH && b.elev && b.elev[i]) high.push(seed);
      for (const h of [b.spawns.player, b.spawns.ai]) if (Math.hypot(x - h.x, y - h.y) < Math.min(CFG.LANDFORMS.HALL, W / 4.6) - 1.6) close.push(seed + ' hall');
      for (const h of b.spawns.camps) if (Math.max(Math.abs(x - h.x), Math.abs(y - h.y)) < 5) close.push(seed + ' camp');
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = t[i + dy * W + dx]; if ([T.HILLS, T.FERTILE, T.GOLDORE, T.FOREST, T.MOUNTAIN, T.CLIFF, T.RAMP].includes(v)) close.push(seed + ' ' + v); } }
    sh.push(n / land);
    const before = pieces(a.terrain, W, H), after = pieces(t, W, H), m = new Map(); for (let i = 0; i < t.length; i++) if (after[i] >= 0) { if (m.has(before[i]) && m.get(before[i]) !== after[i]) { cut.push(seed); break; } m.set(before[i], after[i]); }
    const w = Landforms.world(t, W, H, 7, reg); if (w) for (const q of w.inst.slice(1)) sized.push(q.n);
    CFG.MOUNTAINS.MORE = 0; const d = MapGen.generate(seed, 'moderate'); CFG.MOUNTAINS.MORE = 0.2;
    const r0 = d.terrain.reduce((k, x) => k + (x === T.MOUNTAIN), 0), r1 = t.reduce((k, x) => k + (x === T.MOUNTAIN), 0); rock0 += r0; rock1 += r1; const e = byLf[b.landform] = byLf[b.landform] || [0, 0]; e[0] += r0; e[1] += r1;
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  ck('eachRegionHoldsOnlyWhatGrowsThere', worlds === 96 && !wrong.length, worlds + ' worlds ' + wrong.slice(0, 3));
  ck('keepingClearOfHallsCampsGoldWoodFoodAndSlopes', !close.length, close.slice(0, 4).join(', '));
  ck('andNoMarshOnTheHighGround', !high.length);
  ck('noneCutsTheWalkableLandInTwo', !cut.length, cut.join(' '));
  ck('theyTakeOpenGrassAloneAndMoveNoOtherRoll', !moved && !again, moved + ' moved, ' + again + ' unlike themselves');
  ck('mostInlandWorldsHoldAFewPercent', ['valley', 'lakeland', 'highlands'].every(k => mean(share[k]) > 0.015 && Math.max(...share[k]) < 0.065), Object.entries(share).map(([k, v]) => k + ' ' + (100 * mean(v)).toFixed(1) + '%').join(', '));
  ck('andTheIslandsSome', mean(share.islands) > 0.004);
  ck('eachIsOneShapeOfSixTilesToThirty', Math.min(...sized) >= 6 && Math.max(...sized) <= 30, sized.length + ' of them, ' + Math.min(...sized) + '-' + Math.max(...sized));
  ck('thereIsAFifthMoreMountain', rock1 / rock0 > 1.12 && rock1 / rock0 < 1.3, (rock1 / rock0).toFixed(2));
  ck('inEveryLandform', Object.values(byLf).every(([p, q]) => q / p > 1.08 && q / p < 1.42), Object.entries(byLf).map(([k, [p, q]]) => k + ' ' + (q / p).toFixed(2)).join(', '));
  ck('andTheFieldsTheyReplaceAreBrokenUp', CFG.FORAGE.PATCHES === true);
}

// ---- 3-4: the game ---------------------------------------------------------------------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const srv = createServer((q, r) => { const f = join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !existsSync(f)) { r.writeHead(404); return r.end(); } try { r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); } catch (e) { r.end(); } });
await new Promise(r => srv.listen(0, r));
const url = `http://localhost:${srv.address().port}/index.html`;
const browser = await pw.chromium.launch(), errs = [];
const open = async q => { const p = await browser.newPage({ viewport: { width: 430, height: 860 } }); p.on('pageerror', e => errs.push(e.message)); await p.goto(url + q); await p.waitForFunction(() => typeof Screens !== 'undefined' && Screens.current === 'title' && typeof S !== 'undefined' && !!S, null, { timeout: 60000 }); return p; };
{
  const p = await open('?terrain=v4');
  const r = await p.evaluate(() => {
    const o = {}; Screens._demo = false; G.newGame('landform-rules', 'moderate', 'medium'); S.draft = null; Screens.show('playing'); S.paused = true;
    const tc = Bld.tcOf('P'), W = CFG.W, at = (x, y) => MapGen.idx(x, y);
    // four small ones side by side on open ground beside the hall, so every rule is asked of each
    const x0 = Math.max(3, Math.min(W - 16, tc.x - 7)), y0 = tc.y > W / 2 ? tc.y - 8 : tc.y + 5; S.units = S.units.filter(u => u.owner === 'P');
    for (let y = y0 - 1; y < y0 + 5; y++) for (let x = x0 - 1; x < x0 + 14; x++) { S.map.terrain[at(x, y)] = S.map.seenTerrain[at(x, y)] = T.GRASS; S.map.resAmount[at(x, y)] = 0; if (S.map.elev) S.map.elev[at(x, y)] = 0; }
    const K = [T.MARSH, T.BOG, T.PAVE, T.SINK], spot = K.map((k, i) => ({ x: x0 + i * 4 + 1, y: y0 + 1 }));
    K.forEach((k, i) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) S.map.terrain[at(x0 + i * 4 + x, y0 + y)] = S.map.seenTerrain[at(x0 + i * 4 + x, y0 + y)] = k; });
    Bld._block = null; G.reveal(tc.x, tc.y, 20); G.updateVisibility(); S.res = { food: 9999, wood: 9999, stone: 9999, gold: 9999 };
    o.walk = spot.map(q => Path.passable(q.x, q.y, 'P')); o.float = spot.map(q => Path.passable(q.x, q.y, 'P', 'water'));
    o.place = spot.map(q => ['house', 'wall', 'road', 'warcamp', 'tower'].map(k => Bld.canPlace('P', k, q.x, q.y, { noCost: true })).map(v => v.ok ? 'ok' : v.why)); o.build = K.map(k => Landforms.WORDS[k].build);
    const TF = window.Terraform || Terraform; o.sapper = spot.map(q => ['diggable', 'clearable', 'moundable', 'bridgeable'].filter(f => TF[f]).some(f => { const v = TF[f](q.x, q.y); return v === true || (v && v.ok); }));
    o.tap = spot.map(q => { UI.deselect(); R.cam.z = 1.6; R.cam.x = q.x * 32 - 100; R.cam.y = q.y * 32 - 150; UI.selectGround(q.x, q.y); const el = document.getElementById('panel'); return { t: (el.querySelector('.ptitle') || {}).textContent, s: (el.querySelector('.psub') || {}).textContent, b: el.querySelectorAll('[data-act]').length, on: el.classList.contains('show'), pic: !!document.getElementById('pIcon') }; });
    UI.deselect(); const q = spot[0]; o.byTap = (() => { const k = UI.sel; UI.handleTap ? 0 : 0; return Bld.groundUse(q.x, q.y) === null && !!UI.wildGround(q.x, q.y); })();
    o.hover = spot.map(q => (Feel._groundInfo(q.x, q.y) || {}).title); o.titles = K.map(k => Landforms.WORDS[k].title);
    const save = JSON.stringify(S); G.loadJSON(save); o.saved = K.every((k, i) => S.map.terrain[at(spot[i].x, spot[i].y)] === k);
    R.drawMini(); o.mini = K.map((k, i) => [...R.mg.getImageData(spot[i].x * 2, spot[i].y * 2, 1, 1).data].slice(0, 3).join());
    return o;
  });
  ck('feetGoRoundAMarshABogAndASinkholeAndWalkAPavement', JSON.stringify(r.walk) === '[false,false,true,false]', JSON.stringify(r.walk));
  ck('noHullFloatsThere', !r.float.some(Boolean));
  ck('nothingIsBuiltOnAnyAndTheRefusalSaysWhy', r.place.every((a, i) => a.every((w, j) => j === 2 ? w !== 'ok' : w === r.build[i])),   // (a road refuses in its own words)
    JSON.stringify(r.place));
  ck('noSapperReshapesOne', !r.sapper.some(Boolean));
  ck('aTapSaysWhatItIs', r.byTap && r.tap.every((q, i) => q.t === r.titles[i] && q.s && !q.b && q.on && q.pic), JSON.stringify(r.tap.map(q => q.t)));
  ck('andSoDoesAHover', JSON.stringify(r.hover) === JSON.stringify(r.titles));
  ck('aSaveKeepsThem', r.saved);
  ck('andTheMapShowsEachInItsOwnColour', new Set(r.mini).size === 4, r.mini.join(' '));

  const pic = await p.evaluate(async () => {
    const o = { pools: {}, faces: [] }; const need = { marsh: 2, bog: 2, sink: 2, pave: 2 }, W0 = CFG.W;
    CFG.W = CFG.H = CFG.SIZES.large;
    for (let s = 1; s < 60 && Object.values(need).some(n => n > 0); s++) {
      const g = MapGen.generate('p' + s, 'moderate', true), reg = MapGen.regionOf(g.landform, g.variant);
      if (!Landforms.MENU[reg].some(k => need[k] > 0)) continue;
      Screens._demo = true; G.newGame('p' + s, 'moderate', 'large'); Screens._demo = false; TerrainX.deactivate(); TerrainX.opt = { noWorkers: true }; TerrainX.rebuildAll();
      const LF = TerrainX.LF; if (!LF) continue; const seen = {};
      for (const q of LF.inst.slice(1)) { const k = Landforms.NAMES[q.k], a = seen[k] = seen[k] || []; if (a.length < Landforms.FACES[k] && a.includes(q.f)) o.twin = 'p' + s + ' ' + k; a.push(q.f); }
      for (const q of LF.inst.slice(1)) { const k = Landforms.NAMES[q.k]; if (!(need[k] > 0)) continue; need[k]--;
        const cx = q.cx / 8 | 0, cy = q.cy / 8 | 0, c1 = TerrainX.core.chunk(cx, cy), core2 = TCCore(); core2.setWorld(TerrainX.world()); const c2 = core2.chunk(cx, cy); let same = true; for (let i = 0; i < c1.buf.length; i++) if (c1.buf[i] !== c2.buf[i]) { same = false; break; }
        let wet = 0, dry = 0, blue = 0, rip = 0; const hue = new Set(), lum = []; const id = LF.inst.indexOf(q);
        for (let y = 0; y < 512; y += 2) for (let x = 0; x < 512; x += 2) { const u = cx * 8 + x / 64, v = cy * 8 + y / 64; if (LF.O[(v | 0) * CFG.W + (u | 0)] !== id) continue; const c = c1.buf[y * 512 + x], R_ = c & 255, G_ = c >> 8 & 255, B_ = c >> 16 & 255;
          if (TerrainX.core.sdfAt(u * 32, v * 32) < -0.5) { wet++; lum.push(R_ * 0.3 + G_ * 0.59 + B_ * 0.11); hue.add((R_ >> 3) + ',' + (G_ >> 3) + ',' + (B_ >> 3)); if (c1.anim.smask[(y >> 1) * 256 + (x >> 1)] > 8) rip++; } else dry++; }
        const m = lum.reduce((a, b) => a + b, 0) / (lum.length || 1), sd = Math.sqrt(lum.reduce((a, b) => a + (b - m) ** 2, 0) / (lum.length || 1));
        (o.pools[k] = o.pools[k] || []).push({ f: q.f, wet: +(wet / (wet + dry)).toFixed(2), tones: hue.size, sd: +sd.toFixed(1), rip: +(rip / (wet || 1)).toFixed(2), same, blocked: Path.blocksLand(S.map.terrain[(q.cy | 0) * CFG.W + (q.cx | 0)]) || k === 'pave' }); }
    }
    TerrainX.deactivate(); return o;
  });
  const wetK = ['marsh', 'bog', 'sink'].flatMap(k => pic.pools[k] || []);
  ck('theirPoolsAreRealWaterToThePainter', ['marsh', 'bog', 'sink'].every(k => (pic.pools[k] || []).length === 2) && wetK.every(q => q.wet > 0.05 && q.wet < 0.9), JSON.stringify(pic.pools));
  ck('ofManyTonesNeverOneFlatBlue', wetK.every(q => q.tones >= 24 && q.sd > 4), wetK.map(q => q.tones + '/' + q.sd).join(' '));
  ck('andTheRipplesMoveOnThem', wetK.filter(q => q.rip > 0.08).length >= 5, wetK.map(q => q.rip).join(' '));
  ck('aPavementHoldsNone', (pic.pools.pave || []).length === 2 && pic.pools.pave.every(q => q.wet === 0));
  ck('aChunkIsAPureFunctionOfTheWorld', Object.values(pic.pools).flat().every(q => q.same));
  ck('andNoTwoInAWorldWearOneFaceWhileThereIsAnother', !pic.twin, pic.twin || '');
  /* a landform is painted on its own tiles and the one ring round them: nothing of a pavement may still be going when
     that ground ends, or it ends on a tile's edge, straight as a ruler (a long slab did, on seed 853) */
  const cut = await p.evaluate(() => {
    const o = { pave: 0, line: 0, cut: 0 };
    for (let s = 0; s < 400 && o.pave < 40; s++) {
      CFG.W = CFG.H = CFG.SIZES.large; const g = MapGen.generate('' + (850 + s), 'moderate'), rg = MapGen.regionOf(g.landform, g.variant); if (rg !== 'karst' && rg !== 'med') continue;
      const W = CFG.W, core = o.core || (o.core = TCCore()), LF = Landforms.world(g.terrain, W, W, '' + (850 + s), rg); if (!LF) continue;
      if (!core.setWorld.done) { Screens._demo = true; G.newGame('pave', 'moderate', 'large'); Screens._demo = false; TerrainX.deactivate(); TerrainX.opt = { noWorkers: true }; TerrainX.rebuildAll(); core.setWorld(TerrainX.world()); core.setWorld.done = 1; }
      core.LF = LF; core._lfR = {}; core._lfOf = null;
      for (let id = 1; id < LF.inst.length; id++) { const q = LF.inst[id]; if (q.k !== 3) continue; o.pave++;
        for (let cy = (q.y0 - 1) >> 3; cy <= (q.y1 + 1) >> 3; cy++) for (let cx = (q.x0 - 1) >> 3; cx <= (q.x1 + 1) >> 3; cx++) {
          if (cx < 0 || cy < 0 || cx * 8 >= W || cy * 8 >= W) continue;
          const N = 512, KEY = 0xff01fe01 >>> 0, out = new Uint32Array(N * N).fill(KEY), F = new Float32Array(N * N);
          core.lfPaint(cx, cy, cx * N, cy * N, out, F, F, F, F, { smask: new Uint8Array(65536), mask: new Uint8Array(65536) }, new Set([id]));
          for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const X = cx * 8 + x, Y = cy * 8 + y; if (X >= W || Y >= W || LF.I[Y * W + X] !== id) continue;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const A = X + dx, B = Y + dy; if (A < 0 || B < 0 || A >= W || B >= W || LF.I[B * W + A]) continue;
              for (let k = 0; k < 64; k++) { const px = x * 64 + (dx > 0 ? 63 : dx < 0 ? 0 : k), py = y * 64 + (dy > 0 ? 63 : dy < 0 ? 0 : k); o.line++; if (out[py * N + px] !== KEY) o.cut++; } } } } }
    }
    TerrainX.deactivate(); delete o.core; return o;
  });
  ck('noSlabIsCutOffOnATilesEdge', cut.pave >= 20 && cut.cut < cut.line * 0.002, JSON.stringify(cut));
  await p.close();
}
{
  const p = await open('?terrain=classic');
  const r = await p.evaluate(() => {
    Screens._demo = false; G.newGame('landform-rules', 'moderate', 'medium'); S.draft = null; S.paused = true; const tc = Bld.tcOf('P'), W = CFG.W, x0 = tc.x > W / 2 ? tc.x - 14 : tc.x + 4, y0 = tc.y, out = [];
    const at = (x, y) => MapGen.idx(x, y), px = (x, y) => R.terrainCache.getContext('2d').getImageData(x * 32, y * 32, 32, 32).data;
    for (const k of [T.MARSH, T.BOG, T.PAVE, T.SINK]) { const read = v => { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) S.map.terrain[at(x0 + x, y0 + y)] = S.map.seenTerrain[at(x0 + x, y0 + y)] = v; R.rebuildTerrain(); return px(x0 + 1, y0 + 1); }; const a = read(T.GRASS).slice(), b = read(k); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; out.push(+(n / 1024).toFixed(2)); }
    return out;
  });
  ck('theStandInPainterLeavesNoInvisibleWall', r.every(n => n > 0.5), r.join(' '));
  await p.close();
}
ck('andNothingThrew', !errs.length, errs.slice(0, 3).join(' | '));
await browser.close(); srv.close();
console.log(bad ? `\n${bad} FAILED` : '\nall ok'); process.exit(bad ? 1 : 0);
