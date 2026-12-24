/* A HAND ON THE HAFT (tools/villager-rig; CLAUDE.md of the same name — operator, build 295: "do a full audit on all sprites
   for the villagers, and make sure they are accurate, swinging correct, making sense how they swing, or pluck, or pick…
   the fishing pole… (stick and thread)… one of the most common things players will see over and over"). Read off the
   shipped strips themselves, in a page: every job at every age, both sexes, eight facings.
     node tests/villager-work.mjs */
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
const out = {}, bad = []; const ck = (n, ok, d) => { out[n] = (ok ? 'PASS' : 'FAIL') + (d ? ' — ' + d : ''); if (!ok) bad.push(n); };
const b = await pw.chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 700 } }), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await p.route(/supabase/, r => r.abort()); await p.goto(`http://127.0.0.1:${srv.address().port}/?tiers=0&prologue=0`); await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 60000 });
const r = await p.evaluate(async () => {
  const W = { gather: 12, mine: 12, farm: 12, build: 12, guard: 10, pick: 16, reach: 16, fish: 24 }, D = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'], o = { n: 0, missing: [], size: [], feet: [], still: [], idle: [], walk: [], pop: [], rod: [], soft: 0 };
  const px = async f => { const im = new Image(); im.src = 'assets/units/unit-villager-' + f + '.png'; try { await im.decode(); } catch { return null; } const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return { w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data }; };
  const box = (q, S, i) => { let x0 = S, x1 = -1, y0 = S, y1 = -1, n = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = q.d[(y * q.w + i * S + x) * 4 + 3]; if (a > 0 && a < 255) o.soft++; if (a > 127) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } return { x0, x1, y0, y1, n }; };
  const jobs = []; for (const w of ['l1-m', 'l1-f', 'l2-m', 'l2-f', 'l3-m', 'l3-f']) for (const d of D) jobs.push([w, d]);
  await Promise.all(jobs.map(async ([w, d]) => {
    for (const pose of Object.keys(W)) {
      const q = await px(`${w}-${d}-${pose}`), id = `${w}-${d}-${pose}`; o.n++; if (!q) { o.missing.push(id); continue; }
      if (q.h !== 96 || q.w !== 96 * W[pose]) { o.size.push(`${id} ${q.w}x${q.h}`); continue; }
      let last = null, moved = 0;
      for (let i = 0; i < W[pose]; i++) {
        const m = box(q, 96, i);
        // his soles: something of him on the last rows, under the middle of the frame
        let sole = 0; for (let y = 90; y <= 93; y++) for (let x = 38; x <= 58; x++) if (q.d[(y * q.w + i * 96 + x) * 4 + 3] > 127) sole++;
        if (sole < 4) o.feet.push(`${id}#${i}`);
        // a tool never comes or goes: from one frame to the next he keeps his bulk
        if (last && Math.abs(m.n - last.n) > last.n * 0.27) o.pop.push(`${id}#${i} ${last.n}>${m.n}`);
        if (last && (m.x0 !== last.x0 || m.x1 !== last.x1 || m.y0 !== last.y0 || m.n !== last.n)) moved++; last = m;
        if (pose === 'fish' && w === 'l1-m') { const t = ROD_TIPS[d][i], X = 48 + t[0], Y = 93 + t[1]; let hit = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const u = Math.round(X + x), v = Math.round(Y + y); if (u >= 0 && v >= 0 && u < 96 && v < 96 && q.d[(v * q.w + i * 96 + u) * 4 + 3] > 127) hit++; } if (!hit) o.rod.push(`${d}#${i}`); }
      }
      if (moved < W[pose] * 0.4) o.still.push(`${id} ${moved}`);
    }
    for (const pose of ['idle', 'walk']) { const q = await px(`${w}-${d}-${pose}`), n = q.w / 64; let lo = 0; for (let i = 0; i < n; i++) { const m = box(q, 64, i); lo = Math.max(lo, m.y1); if (pose === 'idle' && m.y1 !== 61) o.idle.push(`${w}-${d}#${i} ${m.y1}`); } if (pose === 'walk' && lo !== 62) o.walk.push(`${w}-${d} ${lo}`); }
  }));
  return o;
});
ck('everyJobIsDrawnFromEverySide', r.n === 384 && !r.missing.length, `${r.n} strips, missing ${r.missing.slice(0, 5)}`);
ck('andEveryAgeWorksToOneCount', !r.size.length, r.size.slice(0, 5).join(', '));
ck('hisFeetStayUnderHim', !r.feet.length, r.feet.length + ' ' + r.feet.slice(0, 5).join(', '));
ck('aToolNeverComesOrGoes', !r.pop.length, r.pop.length + ' ' + r.pop.slice(0, 6).join(', '));
ck('andEveryJobMoves', !r.still.length, r.still.slice(0, 6).join(', '));
ck('everyoneStandsAndWalksOnTheSameGround', !r.idle.length && !r.walk.length, `${r.idle.slice(0, 4)} ${r.walk.slice(0, 4)}`);
ck('theLineHangsFromTheRodsOwnTip', !r.rod.length, r.rod.join(', '));
ck('everyPixelIsSolidOrClear', r.soft === 0, r.soft + ' soft');
const f = await p.evaluate(async () => {
  Boot.force(); Screens._demo = false; G.newGame('fisher', 'calm', 'medium'); S.played = true; Screens.show('playing'); S.paused = true; G.freeVis = true; const X = 24, Y = 24, W = CFG.W;
  for (let y = Y - 5; y <= Y + 5; y++) for (let x = X - 6; x <= X + 6; x++) { S.map.terrain[y * W + x] = x > X ? T.WATER : T.GRASS; S.map.resAmount[y * W + x] = x > X ? 200 : 0; } S.map.crags = []; Bld._block = null;
  const u = Units.spawn('villager', 'P', X, Y); u.x = X + 0.5; u.y = Y + 0.5; u.task = { type: 'shorefish', x: X + 1, y: Y, sx: X, sy: Y }; u.path = null; G.updateVisibility(); R.cam.z = 2; R.centerOn(X, Y);
  for (let i = 0; i < 800; i++) { const q = R.sheetFrames(u); if (q && q.length === 24) break; await new Promise(k => setTimeout(k, 50)); }
  window.requestAnimationFrame = () => 0; const g = R.cv.getContext('2d'), st = JSON.stringify(S.units), o = { pose: R.unitPose(u), n: (R.sheetFrames(u) || []).length, face: R._sheetFace, line: 0 };
  const off = document.createElement('canvas'); off.width = off.height = 256; const h = off.getContext('2d'), q = h.quadraticCurveTo; let from = null; h.quadraticCurveTo = function () { o.line++; return q.apply(this, arguments); }; const mt = h.moveTo; h.moveTo = function (x, y) { from = from || [x, y]; return mt.apply(this, arguments); };
  u.animT = 0.01; R.drawCastLines(h); const t = ROD_TIPS.e[0]; o.at = [Math.abs(from[0] - (u.x * CFG.TILE + t[0] / 2)), from[1]]; o.same = JSON.stringify(S.units).replace(/"animT":[\d.]+/g, '') === st.replace(/"animT":[\d.]+/g, ''); return o;
});
ck('aShoreFisherHoldsHisRod', f.pose === 'fish' && f.n === 24 && f.face === 'e', JSON.stringify(f));
ck('andHisLineIsStrungFromIt', f.line === 1 && f.at[0] < 0.01 && f.same && !errs.length, JSON.stringify(f.at) + errs.join('|'));
await b.close(); srv.close(); console.log(JSON.stringify(out, null, 1));
if (bad.length) { console.log('FAILURES: ' + bad.join(', ')); process.exit(1); } console.log('ALL PASS');
