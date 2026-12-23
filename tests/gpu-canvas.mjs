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
     §9 NOTHING TURNS THE WHOLE FRAME DEAR (js/pictures.js, Pictures.ink). The chip
        has no short cut for a stroked path, nor for an intricate fill or clip whose
        box is past 128 x 128 pixels: ONE of either anywhere and it draws the whole
        screen with every pixel sampled four times. Six one-pixel frames round six
        numbers took a battle from 38 ms a frame to 95, one rider behind a tree a
        march to three times itself, the gold thread round a watched tower the same.
        So no line on the screen is stroked and no great shape is laid whole: in a
        town, in a wood, over a fight, with a tower in hand, a building being set
        down, and through the acts of cards.
     §10 A LINE LAID AS A FILL IS THE LINE: every cap, join, dash and curve against
        the browser's own stroke; a great shape in pieces against the whole.
     §11 THE PICTURE KEEPS THE DEVICE'S PACE (R.keepPace): a device that stays
        under 24 frames a second has the world drawn a step coarser, keeps the
        step only if it helped, never goes under one pixel a CSS pixel, and a
        device that keeps up, a world still opening and an automated browser are
        left alone.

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
  // a path's own box and what it is made of: the context's current one, and a Path2D's
  const box = new WeakMap(), SHAPE = { moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', rect: 'r', roundRect: 'R', arc: 'A', ellipse: 'E' };
  const pts = { moveTo: a => [a[0], a[1]], lineTo: a => [a[0], a[1]], quadraticCurveTo: a => a, bezierCurveTo: a => a, rect: a => [a[0], a[1], a[0] + a[2], a[1] + a[3]], roundRect: a => [a[0], a[1], a[0] + a[2], a[1] + a[3]], arc: a => [a[0] - a[2], a[1] - a[2], a[0] + a[2], a[1] + a[2]], ellipse: a => { const r = a[4] ? Math.max(a[2], a[3]) : 0; return [a[0] - (r || a[2]), a[1] - (r || a[3]), a[0] + (r || a[2]), a[1] + (r || a[3])]; } };
  for (const T of [P, Path2D.prototype]) for (const k in SHAPE) {
    const o = T[k]; T[k] = function (...a) {
      if (Q.on || T !== P) {
        let e = box.get(this); if (!e) box.set(this, e = { b: [1e9, 1e9, -1e9, -1e9], k: '' }); const m = T === P ? this.getTransform() : null, q = pts[k](a);
        for (let i = 0; i < q.length; i += 2) { const X = m ? m.a * q[i] + m.c * q[i + 1] + m.e : q[i], Y = m ? m.b * q[i] + m.d * q[i + 1] + m.f : q[i + 1]; e.b[0] = Math.min(e.b[0], X); e.b[1] = Math.min(e.b[1], Y); e.b[2] = Math.max(e.b[2], X); e.b[3] = Math.max(e.b[3], Y); }
        if (e.k.length < 40) e.k += SHAPE[k];
      }
      return o.apply(this, a);
    };
  }
  const bp = P.beginPath; P.beginPath = function () { box.delete(this); return bp.call(this); };
  Q.dear = (ctx, f, a) => {
    if (f === 'stroke') return 'DEAR';
    const own2 = a[0] instanceof Path2D, e = box.get(own2 ? a[0] : ctx); if (!e || /^M?[rRAE]$/.test(e.k) || /^ML{0,4}$|^L{1,5}$/.test(e.k)) return '';
    const m = own2 ? ctx.getTransform() : { a: 1, d: 1 }, w = Math.ceil((e.b[2] - e.b[0]) * Math.abs(m.a)), h = Math.ceil((e.b[3] - e.b[1]) * Math.abs(m.d));
    return w * h > 16384 || Math.max(w, h) > 1024 ? 'DEAR' : '';
  };
  const cl = P.clip; P.clip = function (...a) { if (Q.on && this.canvas.id === 'c' && Q.dear(this, 'clip', a)) add('DEAR'); return cl.apply(this, a); };
  for (const f of ['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'putImageData', 'fillText', 'strokeText', 'drawImage', 'getImageData']) {
    const o = P[f];
    P[f] = function (...a) {
      if (Q.on) {
        const c = this.canvas, chip = onChip(this);
        if ((f === 'fill' || f === 'stroke') && c.id === 'c' && Q.dear(this, f, a)) add('DEAR');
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
  return { read: sum('READ'), byDraw: sum('READ-BY-DRAW'), changed: sum('CHANGED'), sw: sum('SWITCH'), dear: sum('DEAR'), cuts, asked, n };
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

// ─── §9 nothing turns the whole frame dear ─────────────────────────────────
const s9 = await p.evaluate(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, tc = Bld.tcOf('P'); R.cam.z = 1.7; R.centerOn(tc.x + 1, tc.y + 1);
  const run = async (n, name) => { __q.m = {}; for (let i = 0; i < n; i++) { S.paused = false; G.simStep(0.04, 0.04); __q.frame++; __q.last = R.cv; __q.on = true; try { R.draw(0.04); } finally { __q.on = false; } await wait(1); } const l = Object.entries(__q.m).filter(([k]) => k.startsWith('DEAR')).sort((a, b) => b[1] - a[1]); out[name] = { n: l.reduce((s, x) => s + x[1], 0), top: l.slice(0, 3).map(x => x[1] + 'x ' + x[0].slice(6)).join('; ') }; __q.m = {}; };
  const tw = S.buildings.find(b => b.key === 'tower' && b.owner === 'P'); UI.sel = { type: 'bld', id: tw.id }; await run(12, 'a tower in hand');
  const men = S.units.filter(u => u.owner === 'P' && Units.isMilitary(u) && !u.perch).slice(0, 12); men.forEach((u, i) => { u.x = tc.x - 1 + (i % 4); u.y = tc.y + 3.4 + (i >> 2) * 0.6; u.path = null; u.task = null; }); UI.sel = { type: 'group', ids: men.map(u => u.id) }; await run(12, 'soldiers in hand');
  men[0].hp = 5; UI.sel = { type: 'unit', id: men[0].id }; await run(8, 'a hurt man in hand');
  UI.sel = null; try { UI.enterPlacement('tower'); await run(10, 'setting down a tower'); } finally { UI.exitPlacement(); }
  for (let i = 0; i < 12; i++) { const u = Units.spawn(['raider', 'brute'][i % 2], 'R', tc.x + 0.5 + (i % 3), tc.y + 5.5); if (u) { u.tribe = 'wolf'; } } await run(60, 'a fight');
  S.units = S.units.filter(u => u.owner !== 'R');
  Deck.run(); for (const id of ['harvest_festival', 'bountiful_land', 'war_band', 'watchfires', 'stone_skin', 'golden_age']) { let ok = false; try { ok = Deck.FX[id].apply(null).ok; } catch (e) { out[id] = { n: -1, top: String(e) }; continue; } if (!ok) { out[id] = { n: -1, top: 'not played' }; continue; } await run(75, id); }
  return out;
});
ck('noLineIsStrokedAndNoGreatShapeLaidWhole', all.every(([, r]) => r.dear.n === 0), say('dear'));
{ const bad = Object.entries(s9).filter(([, v]) => v.n !== 0); ck('norInAFightOrInHandOrThroughACard', !bad.length, bad.length ? bad.map(([k, v]) => k + ': ' + v.n + ' (' + v.top + ')').join(' | ') : Object.keys(s9).join(', ')); }

// ─── §10 a line laid as a fill is the line ─────────────────────────────────
const s10 = await p.evaluate(() => {
  const TAU = Math.PI * 2, L = {
    hair: g => { g.lineWidth = 1; g.moveTo(5, 5); g.lineTo(70, 60); }, round: g => { g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.moveTo(10, 60); g.lineTo(35, 12); g.lineTo(65, 60); }, square: g => { g.lineWidth = 9; g.lineCap = 'square'; g.moveTo(15, 60); g.lineTo(35, 15); g.lineTo(60, 60); }, bevel: g => { g.lineWidth = 9; g.lineJoin = 'bevel'; g.moveTo(10, 60); g.lineTo(35, 15); g.lineTo(65, 60); }, closed: g => { g.lineWidth = 5; g.moveTo(10, 60); g.lineTo(35, 15); g.lineTo(65, 60); g.closePath(); },
    circle: g => { g.lineWidth = 4; g.arc(40, 40, 28, 0, TAU); }, arc: g => { g.lineWidth = 4; g.lineCap = 'round'; g.arc(40, 40, 28, 1, 4); }, back: g => { g.lineWidth = 4; g.arc(40, 40, 28, 1, 4, true); }, ellipse: g => { g.lineWidth = 3; g.ellipse(40, 40, 34, 14, 0.5, 0, TAU); }, squashed: g => { g.lineWidth = 3; g.save(); g.translate(40, 40); g.scale(1, 0.5); g.arc(0, 0, 30, 0, TAU); g.restore(); }, rrect: g => { g.lineWidth = 2; g.roundRect(12, 12, 50, 40, [2, 20, 5, 12]); }, bezier: g => { g.lineWidth = 4; g.moveTo(8, 60); g.bezierCurveTo(80, 0, 0, 0, 68, 60); }, dash: g => { g.lineWidth = 3; g.setLineDash([7, 4]); g.lineDashOffset = 3; g.arc(40, 40, 28, 0, TAU); }, faint: g => { g.lineWidth = 10; g.globalAlpha = 0.4; g.lineJoin = 'round'; g.moveTo(10, 60); g.lineTo(35, 15); g.lineTo(65, 60); g.lineTo(12, 30); }, pie: g => { g.lineWidth = 2; g.moveTo(40, 40); g.arc(40, 40, 28, 0, 1.2); g.closePath(); },
    'fill ring': g => { g.arc(38, 38, 34, 0, TAU); g.arc(38, 38, 26, TAU, 0, true); }, 'fill star': g => { for (let i = 0; i < 10; i++) g.lineTo(38 + Math.cos(i * 0.628) * (i % 2 ? 14 : 36), 38 + Math.sin(i * 0.628) * (i % 2 ? 14 : 36)); }, 'fill hole': g => { g.rect(4, 4, 68, 68); g.arc(38, 38, 24, 0, TAU); } };
  const lay = (ink) => { const c = document.createElement('canvas'); c.width = 960; c.height = 400; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#4c6b32'; g.fillRect(0, 0, 960, 400); if (ink) Pictures.ink(g); let i = 0; for (const k in L) { g.save(); g.translate((i % 8) * 120 + 15, (i >> 3) * 120 + 15); g.scale(1.3, 1.3); g.strokeStyle = g.fillStyle = '#ffd45e'; g.beginPath(); L[k](g); if (k.startsWith('fill')) g.fill(k === 'fill hole' ? 'evenodd' : 'nonzero'); else g.stroke(); g.restore(); i++; } return g.getImageData(0, 0, 960, 400).data; };
  const A = lay(false), was = Pictures.AREA; Pictures.AREA = 3000; const B = lay(true); Pictures.AREA = was; const out = {}; let i = 0;
  for (const k in L) { const x0 = (i % 8) * 120, y0 = (i >> 3) * 120; let off = 0, ink = 0; for (let y = y0; y < y0 + 120; y++) for (let x = x0; x < x0 + 120; x++) { const q = (y * 960 + x) * 4; if (Math.abs(A[q] - B[q]) > 45) off++; if (Math.abs(A[q] - 0x4c) > 8) ink++; } out[k] = [off, ink]; i++; }
  return out;
});
ck('aLineLaidAsAFillIsTheLine', Object.values(s10).every(([o, n]) => o <= Math.max(3, n * 0.025)), Object.entries(s10).map(([k, [o, n]]) => k + ' ' + o + '/' + n).join(', ') + ' pixels a quarter off, of the shape\'s own');

// ─── §11 the picture keeps the device's pace ───────────────────────────────
const s11 = await p.evaluate(() => {
  const own = S, w0 = R.cv.width, d0 = R.dpr, out = {};
  const drive = (ms, secs, at) => { let t = at; for (const end = at + secs * 1000; t < end;) { t += typeof ms === 'function' ? ms() : ms; R.keepPace(t); } return t; };
  const fresh = () => { R._pace = null; R.resK = 1; R.resize(); R.keepPace(1000); R._pace.done = false; R._pace.world = null; };
  R._pace = null; R.keepPace(1000); out.automated = R._pace.done; drive(90, 40, 1000); out.leftAlone = R.dpr === d0;
  fresh(); drive(20, 60, 1000); out.quick = R.dpr;
  fresh(); let t = drive(80, 8.5, 1000); out.opening = R.dpr;
  fresh(); t = drive(() => (R.dpr < d0 ? 48 : 80), 40, 1000); out.helped = [R.dpr, R.cv.width];
  fresh(); t = drive(80, 40, 1000); out.noHelp = [R.dpr, R._pace.done];
  fresh(); t = drive(() => (R.dpr < d0 ? 25 : 80), 40, 1000); out.once = R.dpr;
  R._pace = null; R.resK = 1; R.resize(); R.draw(0); out.back = R.cv.width === w0 && R.dpr === d0 && S === own; return { ...out, d0 };
});
ck('aSlowChipHasFewerPixelsToFill', s11.d0 === 2 && s11.helped[0] === 1.5 && s11.once === 1.5 && s11.noHelp[0] === 2 && s11.noHelp[1], JSON.stringify(s11));
ck('andEveryoneElseIsLeftAlone', s11.automated && s11.leftAlone && s11.quick === 2 && s11.opening === 2 && s11.back, 'a device that keeps up, a world opening, an automated browser');

// ─── §8 the counters see ───────────────────────────────────────────────────
const s8 = await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = c.height = 32; const q = c.getContext('2d', Pictures.GPU), pic = document.createElement('canvas'); pic.width = pic.height = 32; const pg = pic.getContext('2d');
  __q.m = {}; __q.frame++; __q.last = R.cv; __q.on = true;
  q.fillRect(0, 0, 4, 4); R.g.drawImage(c, 0, 0); q.fillRect(1, 1, 4, 4); q.getImageData(0, 0, 1, 1); pg.drawImage(c, 0, 0);
  { const ink = Pictures.INK; Pictures.INK = false; R.g.beginPath(); R.g.moveTo(5, 5); R.g.lineTo(9, 14); R.g.stroke(); R.g.beginPath(); R.g.arc(300, 300, 200, 0, 7); R.g.arc(300, 300, 190, 7, 0, true); R.g.fill(); Pictures.INK = ink; } __q.on = false;
  const dear = Object.entries(__q.m).filter(([k]) => k.startsWith('DEAR')).reduce((s, x) => s + x[1], 0);
  const keys = Object.keys(__q.m).map(k => k.split('  ')[0]); __q.m = {}; if (dear === 2) keys.push('DEAR x2'); return keys;
});
ck('theCountersSeeEachHabit', ['SWITCH', 'CHANGED', 'READ', 'READ-BY-DRAW', 'DEAR x2'].every(k => s8.includes(k)), s8.join(', '));
ck('noPageErrors', errs.length === 0, errs.slice(0, 2).join(' | '));
await b.close(); srv.close();
console.log(fail ? `\n${fail} FAILURE(S)` : '\nall good');
process.exit(fail ? 1 : 0);
