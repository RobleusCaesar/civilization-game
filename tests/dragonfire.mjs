/* THE DRAGON'S BREATH (js/dragonfire.js, tools/dragonfire; CLAUDE.md "THE DRAGON'S BREATH"): the fire is a picture of what
   the act decides, it burns each thing it hits as that thing, and it is never more than its share of the screen or of a
   frame. Played with the real Deck.play over a rival party and its houses, the act stepped frame by frame.
     node tests/dragonfire.mjs */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const srv = createServer(async (q, r) => { try { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const d = await readFile(join(root, u)); r.writeHead(200, { 'content-type': MIME[extname(u)] || 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); } });
await new Promise(r => srv.listen(0, r));
const url = `http://127.0.0.1:${srv.address().port}/?cards=all&tiers=0&prologue=0`;
const out = {}, bad = []; const ck = (n, ok, d) => { out[n] = (ok ? 'PASS' : 'FAIL') + (d ? ' — ' + d : ''); if (!ok) bad.push(n); };
const b = await pw.chromium.launch();
async function open(block) {
  const p = await b.newPage({ viewport: { width: 430, height: 860 } }); p.errs = []; p.on('pageerror', e => p.errs.push(String(e).slice(0, 200)));
  p.asked = 0; await p.route(/supabase/, r => r.abort()); await p.route(/assets\/fx\/dragon\//, r => { p.asked++; return block ? r.abort() : r.continue(); });
  await p.goto(url); await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 60000 });
  p.atBoot = p.asked;
  await p.evaluate(() => {
    Boot.force(); Screens._demo = false; G.newGame('dragonfire', 'moderate', 'medium'); S.played = true; Screens.show('playing'); S.paused = true; G.freeVis = true; S.peace = false;
    window.scene = (X, Y, o = {}) => {
      S.played = true; S.paused = true; S.peace = false; G.freeVis = true;
      const W = CFG.W; for (let y = Y - 6; y <= Y + 6; y++) for (let x = X - 9; x <= X + 9; x++) if (MapGen.onBoard(x, y)) { S.map.terrain[y * W + x] = o.wet && y < Y ? T.WATER : T.GRASS; S.map.resAmount[y * W + x] = 0; }
      S.map.crags = []; S.buildings = S.buildings.filter(q => q.key === 'tc' && Math.abs(q.x - X) > 8); S.units = []; S.dragon = null; Bld._block = null; DragonFire.forget();
      const h = o.wet ? null : Bld.place('A', 'house', X - 1, Y - 2, { free: true, instant: true }), big = o.wet ? null : Bld.place('A', 'barracks', X + 1, Y - 2, { free: true, instant: true }); if (big) big.hp = big.maxhp = 9e6;
      const us = ['defender', 'axeman', 'archer', 'catapult'].map((k, i) => Units.spawn(k, 'A', X - 1.5 + i, Y + 0.3)); for (const u of us) { u.x = Math.max(1.5, u.x); u.hp = 1; }
      G.updateVisibility(); R.cam.z = 1.4; R.centerOn(X, Y); return { h, big, us };
    };
    window.requestAnimationFrame = () => 0;
  });
  return p;
}
const run = (p, X, Y, o) => p.evaluate(async ([X, Y, o]) => {
  const sc = scene(X, Y, o); Assets.wantFx('dragon', { prio: 'high' }); for (let i = 0; i < 200 && !(Beasts.ready('dragon') && (o.none || DragonFire.ready())); i++) await new Promise(r => setTimeout(r, 50));
  for (const u of sc.us) R.unitSprite(u); await new Promise(r => setTimeout(r, 300)); S.paused = false;
  const r = { ready: DragonFire.ready(), kinds: new Set(), shown: 0, alone: 0, flames: 0, beds: 0, tallest: 0, off: 0, wetHot: 0, ms: [], share: 0 };
  const ds = Assets.drawSprite; Assets.drawSprite = function (g, k) { if (/^misc\/flame/.test(k)) r.flames++; return ds.apply(this, arguments); };
  Deck._add('dragonfire', 1); r.play = Deck.play('dragonfire', { x: X + 0.5, y: Y + 0.5 });
  const TL = CFG.TILE, bp = R.boardPx(), cx = R.cv.getContext('2d'), CW = R.cv.width, CH = R.cv.height; let n = 0;
  for (let t = 0; t < 6.4; t += 1 / 30, n++) {
    G.dragonTick(1 / 30); Units.update(1 / 30); const keep = JSON.stringify([S.rngState, S.units.length, S.res]), t0 = performance.now(); DragonFire.tick(0); R.draw(1 / 30); r.ms.push(performance.now() - t0);
    if (JSON.stringify([S.rngState, S.units.length, S.res]) !== keep) r.wrote = true;
    for (const q of DragonFire.bodies.values()) { r.kinds.add(q.k); if (q.drawn && q.a > 0.3) r.shown++; }
    const l = DragonFire.line; if (l && n % 6 === 0) for (const q of l.rows) if (q && q.any) {
      r.beds++; const d = q.im.data, w = q.c.width, h = q.c.height, K = DragonFire.K; let top = h, bot = 0;
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 120) { top = Math.min(top, y); bot = Math.max(bot, y); }
      r.tallest = Math.max(r.tallest, (bot - top) / K.den / TL);
    }
    if (o.wet && l) l.wet.forEach((w, j) => { for (let c = 0; c < l.n; c++) { const x = (l.x + c * 4 + 2) / TL, y = l.y / TL + DragonFire.K.rows[j][0]; if (MapGen.onBoard(x | 0, y | 0) && G.wetAt(x, y) && !w[c]) r.wetHot++; } });
    if (o.edge && n % 8 === 0 && DragonFire.live()) for (const f of ['drawScorch', 'drawGround', 'drawOver']) {
      const T0 = cx.getTransform(); cx.setTransform(R.cam.z, 0, 0, R.cam.z, -R.cam.x * R.cam.z, -R.cam.y * R.cam.z); const a = cx.getImageData(0, 0, CW, CH).data; DragonFire[f](cx); const z = cx.getImageData(0, 0, CW, CH).data; cx.setTransform(T0);
      for (let i = 3; i < z.length; i += 4) if (z[i - 3] !== a[i - 3] || z[i - 2] !== a[i - 2]) { const wx = ((i >> 2) % CW) / R.cam.z + R.cam.x, wy = ((i >> 2) / CW | 0) / R.cam.z + R.cam.y; if (wx < bp.x0 - 1 || wy < bp.y0 - 1) r.off++; else r.on = (r.on || 0) + 1; }
    }
  }
  Assets.drawSprite = ds; r.kinds = [...r.kinds]; r.houseGone = !sc.h || !Bld.get(sc.h.id); r.big = sc.big && !!Bld.get(sc.big.id); r.bodyBig = sc.big && DragonFire.bodies.get('b' + sc.big.id); r.bodyBig = r.bodyBig ? !!r.bodyBig.keep : null;
  r.saved = /bodies|scars|puffs/.test(JSON.stringify(S.dragon || {})); const live = DragonFire.live(); G.newGame('dragonfire-2', 'moderate', 'medium'); DragonFire.tick(0.01); r.forgot = live && !DragonFire.live() && !DragonFire.bodies.size;
  r.ms.sort((a, b) => a - b); r.med = +r.ms[r.ms.length >> 1].toFixed(1); delete r.ms; r.faults = Feedback.runErrs; return r;
}, [X, Y, o]);
{
  const p = await open(false), r = await run(p, 26, 24, {});
  ck('nothingOfItIsFetchedAtBoot', p.atBoot === 0 && p.asked === 2, `${p.atBoot} at the title, ${p.asked} once a dragon is held`);
  ck('everyoneItHitsBurnsAsHimself', r.ready && r.kinds.includes('u') && r.kinds.includes('b') && r.shown > 20, JSON.stringify({ kinds: r.kinds, shown: r.shown }));
  ck('andNoFlameSpriteIsLaidOnAnyone', r.flames === 0, r.flames + ' flame sprites');
  ck('aHouseGoesAndAHallThatStandsStands', r.houseGone && r.big && r.bodyBig !== false, JSON.stringify([r.houseGone, r.big, r.bodyBig]));
  ck('theFireStandsLowerThanTwoTiles', r.beds > 0 && r.tallest > 0.5 && r.tallest <= 2.3, `the tallest of ${r.beds} beds: ${r.tallest.toFixed(2)} tiles`);
  ck('itWritesNothingAndDrawsNoRng', !r.wrote && !r.saved);
  ck('andIsForgottenWithTheWorld', r.forgot);
  ck('andFaultsNothing', !p.errs.length && !r.faults, p.errs.join(' | '));
  const e = await run(p, 4, 4, { edge: 1 });
  ck('nothingOfItIsInTheBlack', e.off === 0 && e.on > 0, `${e.off} pixels off the board, ${e.on} on it ${JSON.stringify(e.play)}`);
  const w = await run(p, 26, 24, { wet: 1 });
  ck('andWaterDoesNotBurn', w.wetHot === 0 && w.beds > 0, `${w.wetHot} burning columns on water, ${w.beds} beds ${JSON.stringify(w.play)}`);
  await p.close();
}
{
  const p = await open(true), r = await run(p, 26, 24, { none: 1 });
  ck('withoutItsPicturesTheOldFireBurns', !r.ready && r.flames > 0 && !r.kinds.length && !p.errs.length, JSON.stringify({ ready: r.ready, flames: r.flames, errs: p.errs }));
  await p.close();
}
await b.close(); srv.close(); console.log(JSON.stringify(out, null, 1));
if (bad.length) { console.log('FAILURES: ' + bad.join(', ')); process.exit(1); } console.log('ALL PASS');
