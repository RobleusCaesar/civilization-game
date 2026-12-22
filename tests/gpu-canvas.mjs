/* THE FRAME AS A GRAPHICS CHIP DRAWS IT (build 288).

   The operator, on the test page of build 287: "the games I played are so so so
   slow. You'll need to do a massive round of review." Every speed check the game
   had — the smoothness gate, land.mjs's stopwatch, a dozen profiles — ran on a
   SOFTWARE canvas, where a canvas is ordinary memory: reading it back is a copy
   and drawing from one is a copy. On a phone or a laptop a canvas is a surface of
   the graphics chip, and four things that are free in software are the dearest
   things a frame can do. Measured on an accelerated canvas, build 287:

     READING ONE BACK    stops the page until the chip has finished everything it
                         was given: 178 reads in 25 s of play, 4.9 s of it blocked
                         (a tree over a beast, the fog's blur, the watch on the
                         ground once a second), 449 more while a world opened.
     CHANGING A SURFACE THE FRAME HAS DRAWN FROM   makes the chip finish, copy and
                         start again: every manned tower was cut afresh on one
                         shared scratch up to eight times a frame. Two manned
                         towers were four fifths of a day-80 town's frame (92 ms,
                         18 without them).
     SWITCHING SURFACE   ends the screen's own drawing and starts it again.
     KEEPING A PICTURE ON THE CHIP   ten thousand little surfaces, each five to
                         twenty times dearer to draw from than the same picture in
                         ordinary memory (js/pictures.js).

   None of them needs a chip to be COUNTED, so this contract counts them: the real
   game on a terraced world, a town with manned towers, hands at work on high
   ground, a house on fire, an army by the woods, played and drawn frame by frame.
     §1 THE RULE (js/pictures.js): a sized, small canvas is a picture; a working
        surface, a great layer and a canvas asked before it has a size are not.
     §2 NO PIXEL IS READ OFF THE CHIP while a world is played.
     §3 …NOR IS A SURFACE ON THE CHIP DRAWN INTO A PICTURE (a read by another name).
     §4 NO SURFACE IS CHANGED AFTER THE FRAME HAS DRAWN FROM IT.
     §5 THE FRAME SWITCHES SURFACE a handful of times at most (the ripples turning,
        the fog), never once a man, a tower or a hand.
     §6 A MANNED TOWER IS CUT ONCE AND KEPT, and laid as many times as it is asked.
     §7 A FRAME IS CUT WHEN IT IS SHOWN: a town holds what it has drawn, not every
        facing of every pose of every kind it might raise.
     §8 THE COUNTERS SEE: each habit, done on purpose, is counted.

   Run after touching: js/pictures.js, js/lookout.js draw, R.relayCache,
   R.redrawFog, R.resTopAt / floorAt, R.watchCache, TerrainX.drawWaterLife,
   Assets.setUnitFrames, or anything that draws through a scratch canvas in a frame.

     node tests/gpu-canvas.mjs      # exits non-zero on any regression */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0;
const ck = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); if (!ok) fail++; };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = createServer(async (q, r) => { try { const u = decodeURIComponent(q.url.split('?')[0]); const d = await readFile(join(root, u)); r.writeHead(200, { 'content-type': TYPES[extname(u)] || 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); } });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(String(e)));

/* the counters, laid over the canvas API before any script runs: which canvas is
   in ordinary memory is what it was ASKED for, noted as its context is made (a
   browser that has been read from often enough gives up and moves the canvas
   itself, and then says so in getContextAttributes: that is the habit, not a cure) */
await p.addInitScript(() => {
  const Q = window.__q = { on: false, frame: 0, last: null, m: {} };
  const P = CanvasRenderingContext2D.prototype, kind = new WeakMap(), used = new WeakMap();
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, o) { if (t === '2d' && !kind.has(this)) kind.set(this, !(o && o.willReadFrequently)); return o === undefined ? gc.call(this, t) : gc.call(this, t, o); };
  const onChip = ctx => kind.get(ctx.canvas) !== false;
  const who = () => { const l = []; for (const s of (new Error().stack || '').split('\n').slice(3, 11)) { const m = s.match(/at (?:new )?(?:Object\.)?([\w.$]+) .*\/([a-z0-9-]+)\.js/); if (m && !/drawImage|^P\./.test(m[1]) && l.length < 3) l.push(m[1] + '@' + m[2]); } return l.join(' < '); };
  const add = (k) => { const w = k + '  ' + who(); Q.m[w] = (Q.m[w] || 0) + 1; };
  for (const f of ['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'putImageData', 'fillText', 'strokeText', 'drawImage', 'getImageData']) {
    const o = P[f];
    P[f] = function (...a) {
      if (Q.on) {
        const c = this.canvas, chip = onChip(this);
        if (f === 'getImageData') { if (chip) add('READ'); }
        else {
          if (f === 'drawImage' && a[0] && a[0].getContext) {
            const s = a[0], sc = s.getContext('2d');
            if (sc && onChip(sc)) { if (!chip) add('READ-BY-DRAW'); used.set(s, Q.frame); }
          }
          if (chip) {
            if (Q.last !== c) { if (c.id !== 'c') add('SWITCH'); Q.last = c; }
            if (c.id !== 'c' && used.get(c) === Q.frame) { add('CHANGED'); used.delete(c); }
          }
        }
      }
      return o.apply(this, a);
    };
  }
});
await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html?prologue=0&tiers=1', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.Screens && Screens.current === 'title' && typeof S !== 'undefined' && S && Assets.ready, null, { timeout: 60000 });

// ─── §1 the rule ───────────────────────────────────────────────────────────
const s1 = await p.evaluate(() => {
  const is = (w, h, opts, late) => { const c = document.createElement('canvas'); if (!late) { c.width = w; c.height = h; } const g = opts === undefined ? c.getContext('2d') : c.getContext('2d', opts); if (late) { c.width = w; c.height = h; } return !!g.getContextAttributes().willReadFrequently; };
  return { frame: is(64, 64), building: is(256, 256), layer: is(1024, 1024), unsized: is(64, 64, undefined, true), said: is(64, 64, Pictures.GPU), one: is(1, 1), screen: !!R.g.getContextAttributes().willReadFrequently, off: (() => { const was = Pictures.ON; Pictures.ON = false; const v = is(64, 64); Pictures.ON = was; return v; })() };
});
ck('aPictureLivesInOrdinaryMemory', s1.frame && s1.building, JSON.stringify(s1));
ck('andAWorkingSurfaceStaysOnTheChip', !s1.layer && !s1.unsized && !s1.said && !s1.one && !s1.screen, 'a great layer, a canvas asked before it has a size, one that says so, the screen');
ck('andTheRuleHasASwitch', !s1.off, 'Pictures.ON false: the browser\'s own choice');

// ─── the town ──────────────────────────────────────────────────────────────
const town = await p.evaluate(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  Screens._demo = false; G.newGame('gpu-1', 'moderate', 'medium'); S.played = true; Screens.show('playing'); S.paused = true;
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => (f === G.frame ? 0 : raf(f)); await wait(60);
  const tc = Bld.tcOf('P'), res = S.res; for (const k in res) res[k] = 5000;
  const free = (key, r0, r1) => { for (let r = r0; r <= r1; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = tc.x + dx, y = tc.y + dy; if (Bld.canPlace('P', key, x, y, { noCost: true, noSeal: true }).ok) return { x, y }; } return null; };
  const put = (key, lv, r0, r1) => { const f = free(key, r0, r1); if (!f) return null; const b = Bld.place('P', key, f.x, f.y, { free: true, instant: true }); const q = b && b.id ? b : Bld.at(f.x, f.y); if (q) { q.level = lv; q.construction = 0; } return q; };
  const towers = [put('tower', 1, 2, 7), put('tower', 2, 2, 7), put('tower', 3, 2, 7)].filter(Boolean), house = put('house', 1, 2, 7); put('house', 2, 2, 7); put('barracks', 1, 2, 8);
  for (const t of towers) for (let i = 0; i < 2; i++) { const u = Units.spawn('archer', 'P', t.x + 0.5, t.y + 0.5); u.perch = t.id; u.perchSlot = i; }
  if (house) house.hp = house.maxhp * 0.3;
  /* the hands: each from the NORTH of a stone or a bush near the hall, on ground given a tier (the relay of the
     ground over a man's legs, and the read of the art he stands behind) */
  const W = CFG.W; let hands = 0;
  if (!S.map.elev) S.map.elev = new Uint8Array(W * CFG.H); S.map.tiered = true;
  for (const u of S.units.filter(u => u.owner === 'P' && u.kind === 'villager')) {
    for (let r = 2; r < 12 && u._put == null; r++) for (let dy = -r; dy <= r && u._put == null; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = tc.x + dx, y = tc.y + dy; if (x < 2 || y < 3 || x > W - 3 || y > CFG.H - 3) continue; const i = y * W + x;
      if ((S.map.terrain[i] === T.HILLS || S.map.terrain[i] === T.FERTILE) && Path.passable(x, y - 1, 'P') && !S.units.some(o => o._put === i - W)) { u.x = x + 0.5; u.y = y - 0.5; u._put = i - W; S.map.elev[i] = S.map.elev[i - W] = 1; u.path = null; u.task = { type: 'gather', x, y, res: S.map.terrain[i] === T.HILLS ? 'stone' : 'food', t: 0 }; hands++; break; }
    }
  }
  for (const u of S.units) delete u._put;
  // …and thirty soldiers at the nearest wood
  let wood = null, best = 1e9; for (let y = 4; y < CFG.H - 4; y++) for (let x = 4; x < W - 4; x++) { let f = 0, o = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const t = S.map.terrain[(y + j) * W + x + i]; if (t === T.FOREST) f++; else if (Path.passable(x + i, y + j, 'P')) o++; } if (f > 6 && o > 8) { const d = Math.hypot(x - tc.x, y - tc.y); if (d < best) { best = d; wood = { x, y }; } } }
  let army = 0; if (wood) for (let i = 0; i < 160 && army < 30; i++) { const x = wood.x + ((i * 7) % 9) - 4, y = wood.y + ((i * 5) % 9) - 4; if (Path.passable(x, y, 'P')) { Units.spawn(['defender', 'archer', 'axeman'][i % 3], 'P', x + 0.3 + (i % 5) / 10, y + 0.5); army++; } }
  G.freeVis = true; G.updateVisibility(); R.rebuildTerrain(); Assets.wantUnit && S.units.forEach(u => { try { Assets.wantUnit(u); } catch (e) {} });
  return { towers: towers.length, hands, army, house: !!house, wood, tc: { x: tc.x, y: tc.y } };
});
await p.waitForFunction(() => Assets.allArtReady() && (!TerrainX.on || TerrainX.ready), null, { timeout: 60000 }).catch(() => {});
/* The frames: a held loop of the sim and the draw. A chunk of ground that lands is the workers' own clock, so the
   view's are waited for first; the first ten frames (strips, footings, the first cuts) are not counted. */
const play = (spec) => p.evaluate(async ({ at, z, n }) => {
  const wait = ms => new Promise(r => setTimeout(r, ms)); const gone = R.watchCache; R.watchCache = () => {};
  R.cam.z = z; R.centerOn(at.x + 0.5, at.y + 0.5); S.paused = false;
  const until = performance.now() + 20000; while (performance.now() < until && TerrainX.on && TerrainX.viewFrac && TerrainX.viewFrac() < 1) { R.draw(0.03); await wait(30); }
  for (let i = 0; i < 10; i++) { G.simStep(0.04, 0.04); R.draw(0.04); await wait(4); }
  let cuts = 0, asked = 0; const ks = new Map(); const ld = Lookout.draw; Lookout.draw = function (g, b) { if (S.units.some(u => u.perch === b.id)) asked++; return ld.apply(this, arguments); };
  __q.m = {};
  for (let i = 0; i < n; i++) { G.simStep(0.04, 0.04); __q.frame++; __q.last = R.cv; __q.on = true; try { R.draw(0.04); } finally { __q.on = false; } for (const [id, e] of Lookout._cuts) { if (ks.get(id) !== e.key) { ks.set(id, e.key); cuts++; } } await wait(12); }
  Lookout.draw = ld; R.watchCache = gone; const m = __q.m; __q.m = {};
  const sum = k => { let s = 0; const l = []; for (const q in m) if (q.startsWith(k + '  ')) { s += m[q]; l.push([m[q], q.slice(k.length + 2)]); } l.sort((a, b) => b[0] - a[0]); return { n: s, top: l.slice(0, 3).map(x => x[0] + 'x ' + x[1]).join('; ') }; };
  return { read: sum('READ'), byDraw: sum('READ-BY-DRAW'), changed: sum('CHANGED'), sw: sum('SWITCH'), cuts, asked, n };
}, spec);
const home = await play({ at: town.tc, z: 1.7, n: 60 }), woods = await play({ at: town.wood || town.tc, z: 1.7, n: 40 }), out = await play({ at: town.tc, z: 0.75, n: 30 });
const all = [['home', home], ['the woods', woods], ['zoomed out', out]];
ck('theTownIsTheOneThatWasSlow', town.towers === 3 && town.hands >= 2 && town.army >= 20 && town.house && home.asked >= 60, JSON.stringify(town) + ', manned towers asked for ' + home.asked + ' times in ' + home.n + ' frames');
const say = k => all.map(([n, r]) => n + ' ' + r[k].n + (r[k].n ? ' (' + r[k].top + ')' : '')).join(' | ');
ck('noPixelIsReadOffTheChip', all.every(([, r]) => r.read.n <= town.hands), say('read') + ' — at most one a hand, the first time his ground is seen');
ck('norDrawnIntoAPicture', all.every(([, r]) => r.byDraw.n === 0), say('byDraw'));
ck('noSurfaceIsChangedAfterTheFrameDrewFromIt', all.every(([, r]) => r.changed.n <= 2), say('changed'));
ck('andTheFrameKeepsToItsOwnSurface', all.every(([, r]) => r.sw.n / r.n <= 3), all.map(([n, r]) => n + ' ' + (r.sw.n / r.n).toFixed(2) + ' a frame').join(' | ') + ' — ' + home.sw.top);
ck('aMannedTowerIsCutOnceAndKept', home.cuts > 0 && home.cuts <= home.asked * 0.6, home.cuts + ' cuts for ' + home.asked + ' asked');

// ─── §7 a frame is cut when it is shown ────────────────────────────────────
const s7 = await p.evaluate(() => { let strips = 0, frames = 0, made = 0, lazy = 0; for (const a of Object.values(Assets.unitArt)) for (const d of Object.values(a.dirs || {})) for (const fr of Object.values(d)) { if (!fr || !fr.length) continue; strips++; if (fr._made == null) continue; lazy++; frames += fr.length; made += fr._made; }
  let one = null; for (const a of Object.values(Assets.unitArt)) { for (const d of Object.values(a.dirs || {})) for (const fr of Object.values(d)) if (fr._made === 0) { one = fr; break; } if (one) break; }
  const c = one && one[0]; return { strips, lazy, frames, made, isCanvas: !!(c && c.getContext && c.width === c.height), same: !!one && one[0] === c, count: one && one._made, length: one && one.length > 1 }; });
ck('aFrameIsCutWhenItIsShown', s7.lazy > 100 && s7.made < s7.frames * 0.35, s7.made + ' of ' + s7.frames + ' frames cut, over ' + s7.strips + ' strips');
ck('andIsTheSameFrameEverAfter', s7.isCanvas && s7.same && s7.count === 1 && s7.length, JSON.stringify(s7));

// ─── §8 the counters see ───────────────────────────────────────────────────
const s8 = await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = c.height = 32; const q = c.getContext('2d', Pictures.GPU), pic = document.createElement('canvas'); pic.width = pic.height = 32; const pg = pic.getContext('2d');
  __q.m = {}; __q.frame++; __q.last = R.cv; __q.on = true;
  q.fillRect(0, 0, 4, 4); R.g.drawImage(c, 0, 0); q.fillRect(1, 1, 4, 4); q.getImageData(0, 0, 1, 1); pg.drawImage(c, 0, 0); __q.on = false;
  const keys = Object.keys(__q.m).map(k => k.split('  ')[0]); __q.m = {}; return keys;
});
ck('theCountersSeeEachHabit', ['SWITCH', 'CHANGED', 'READ', 'READ-BY-DRAW'].every(k => s8.includes(k)), s8.join(', '));
ck('noPageErrors', errs.length === 0, errs.slice(0, 2).join(' | '));
await b.close(); srv.close();
console.log(fail ? `\n${fail} FAILURE(S)` : '\nall good');
process.exit(fail ? 1 : 0);
