/* THE NIGHT TITLE — the contract for js/titlescreen.js and the boot block's
   Boot.t2* helpers in index.html (the operator: "the buttons are kind of
   bland, pixelated… the background also feels a bit bland… something
   closer to the quality of the Victory and Loss pages… versions for phone
   and desktop… push to the cards test page").

   1. PUBLIC, FOR EVERY DEVICE (build 106 — it was staged behind the card
      test link from build 101). One predicate, TitleScreen.live() =
      TITLE_PUBLIC || Deck.devOn(), and TITLE_PUBLIC is true. The boot block
      reads the same answer before the first paint (Boot.title2), and the
      two agree in every case the link and the storage can make (?cards=1 /
      all / 0, a remembered flag, a storage that throws): the night, every
      time. THE GLEN IS RETIRED: the splash's and the title's own <picture>
      markup carry the night's sources, exactly as the boot block builds
      them, so the browser fetches ONE file for both and nothing of the
      glen at all.
   2. THE ART LANDS BY FILENAME, AND STANDS DOWN QUIETLY. assets/ui/title/
      night-{wide,tall}.{webp,jpg}: each PixelLab master at TWICE its pixel
      count — Scale2x, so its stair-steps halve and round, nothing new is
      painted (operator, 2026-10-28: "a slightly higher pixel count
      backdrop… we don't want to lie about the game quality") — the wide
      then doubled again nearest-neighbour (4x the master's size, 2x its
      pixel grid; the tall ships at the Scale2x size itself), lossless webp
      under 100 KB with a jpg behind it; every URL carries the hand-kept
      ?v= that must equal CFG.ART_V. A landscape window takes the wide
      valley, a portrait one the tall. With the art missing the plaques
      stand on the night's own dark, the splash still lifts, and nothing
      throws.
   3. THE SPLASH IS THE TITLE'S OWN SCENE. On every device the splash
      wears the night (the same file, box, fit and shade), the lift waits
      for it, and the title with its chrome hidden is the splash, pixel for
      pixel — the lift adds the logo and the plaques and nothing else.
   4. THE CHROME IS DRAWN AT THE DEVICE'S OWN RESOLUTION. Every plaque wears
      a vector frame built to its own box, every icon is a vector with no
      crisp-edged stepping, no pixel icon shows, and every raster on the
      title but the backdrop (scene art) is shown at or below its own pixels
      on a 3x screen (CSS size x 3 <= natural size). The backdrop is never
      drawn nearest-neighbour on a 1x screen. The probe is shown it can see a
      blow-up.
   5. EVERY LABEL FITS ITS PLAQUE at 320/359/360/375/390/430 — one line, inside
      the plaque's inner box — and every plaque is a 44px target.
   6. IT FITS at 375x667, 390x844@3, 430x932@3, 844x390@3, 768x1024@2,
      1440x900@1 and 1920x1080@1: no sideways scroll, nothing scrolls, the
      logo and every plaque inside the window, the logo clear of the menu,
      the right picture for the window, and the campfire's light never under
      a plaque on a phone.
   7. THE PLAQUES BEHAVE: they are the settings page's plates (build 206 —
      the operator: "intuitive and clean… re-review the settings menu because
      I really like that"), its cut corner and thin gold line, no straps,
      bosses or grain; New Game is the ONE lit plate (the settings page's
      chosen tab), a press sends a plate 2px down into its frame, Continue's
      "no saves yet" sits flat and stays legible, the pause menu's plaques
      are untouched, and a player who asks for less motion gets no embers.
   8. THE TITLE SAYS WHAT HAPPENED: a Continue whose save will not open says
      why on the shell's own line (#shellMsg, Screens.say — a toast is hidden
      off the playing screen), SEEN at 320x568 through 1440x900: on top at
      its centre, inside the window, no scroll, and over NO title plaque (a
      phone on its side seats the line at the top). Its pages run a settled
      mock backend and ask the live project for nothing.

   Run after touching: index.html's boot block (Boot.title2 / t2*), the title
   markup or its CSS, #shellMsg, js/titlescreen.js, Screens.onTitle /
   continueGame / say, G.titleGlenUp, or assets/ui/title/.

     node tests/title.mjs      # exits non-zero on any regression */
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const res = {}, fails = [];
const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };

const html = readFileSync(join(root, 'index.html'), 'utf8');
const ART_V = +readFileSync(join(root, 'js/config.js'), 'utf8').match(/ART_V:\s*(\d+)/)[1];
const sha = s => createHash('sha256').update(s).digest('hex');
const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i + 1); return i >= 0 && j > i ? html.slice(i, j) : ''; };

/* ---- 1a. THE GLEN IS RETIRED (the source) ---- */
{
  /* the night went public in build 106, and the glen it was laid over went
     with it: the splash's and the title's <picture> markup carry the
     night's sources EXACTLY as the boot block builds them (Boot.T2_SRC /
     T2_IMG — the same srcset, type and media, in order), so the browser
     picks the same file for the markup and for Boot.t2wear's copy and
     fetches it once; nothing anywhere asks for the glen */
  const t2src = [...cut('T2_SRC', 'T2_IMG').matchAll(/\['([^']+)', '([^']+)', '([^']*)'\]/g)].map(m => [m[1], m[2], m[3]]);
  const t2img = (cut('T2_IMG:', 'T2_BG').match(/'([^']+)'/) || [])[1];
  const pic = (a, b) => {
    const blk = cut(a, b), m = blk.match(/<picture[^>]*>([\s\S]*?)<\/picture>/);
    if (!m) return null;
    const srcs = [...m[1].matchAll(/<source srcset="([^"]+)" type="([^"]+)"(?: media="([^"]+)")?>/g)].map(x => [x[1], x[2], x[3] || '']);
    const img = (m[1].match(/<img[^>]+src="([^"]+)"/) || [])[1];
    return { srcs, img };
  };
  const sp = pic('<div id="splash"', '<script>'), tt = pic('<div class="screen" id="scrTitle">', '<div class="tcol">');
  const same = q => !!q && JSON.stringify(q.srcs) === JSON.stringify(t2src) && q.img === t2img;
  const glen = /assets\/ui\/title-bg/.test(html);
  ck('theGlenIsRetired', t2src.length === 3 && !!t2img && same(sp) && same(tt) && !glen,
    (glen ? 'index.html still asks for the glen; ' : '') + 'the splash and the title markup carry Boot.T2_SRC / T2_IMG: ' +
    JSON.stringify({ splash: same(sp), title: same(tt), sources: t2src.length }));
  ck('andTheGroundBehindItIsTheNights',
    /<div id="splash" style="[^"]*background:#0a0d18;/.test(html) && /#scrTitle \.tbg \{[^}]*background: #0a0d18;/.test(html) && /T2_BG: '#0a0d18'/.test(html),
    'the splash, the .tbg box and Boot.T2_BG are the night\'s own #0a0d18');
  const read = f => { try { return readFileSync(join(root, f), 'utf8'); } catch (e) { return ''; } };
  const src = read('js/titlescreen.js');
  const scr = readFileSync(join(root, 'js/screens.js'), 'utf8');
  const tag = html.match(/<script src="js\/titlescreen\.js\?v=(\d+)"><\/script>/);
  const codeV = +html.match(/js\/config\.js\?v=(\d+)/)[1];
  ck('theGateIsOnePredicate',
    (html.match(/TITLE_PUBLIC:\s*true,/g) || []).length === 1 && !/TITLE_PUBLIC:\s*false/.test(html) &&
    (src.match(/Deck\.devOn\(\)/g) || []).length === 1 && /Boot\.TITLE_PUBLIC/.test(src) &&
    /TitleScreen\.onTitle\(\)/.test(scr) && !!tag && +tag[1] === codeV,
    'TitleScreen.live(): Boot.TITLE_PUBLIC || Deck.devOn(), and TITLE_PUBLIC is true');
  /* THE NIGHT'S URLS ARE MARKUP IN ALL BUT NAME: built by the boot block
     before any script file has parsed, so nothing stamps them — the ?v= is
     hand-kept, exactly like the glen's, and must equal CFG.ART_V */
  const urls = html.match(/assets\/ui\/title\/[a-z0-9-]+\.(?:webp|jpg)(?:\?v=\d+)?/g) || [];
  const bad = urls.filter(u => !u.includes('?v=') || +u.split('?v=')[1] !== ART_V);
  ck('theNightCarriesTheArtVersion', urls.length >= 4 && bad.length === 0,
    urls.length + ' night urls, CFG.ART_V=' + ART_V + (bad.length ? ' — unstamped or stale: ' + bad.join(' ') : ''));
  ck('theNightLandsByFilename',
    ['night-wide.webp', 'night-wide.jpg', 'night-tall.webp', 'night-tall.jpg'].every(f => urls.some(u => u.startsWith('assets/ui/title/' + f))) &&
    /\(min-aspect-ratio: 4\/3\)/.test(cut('T2_SRC', 'T2_IMG')),
    'assets/ui/title/night-{wide,tall}.{webp,jpg}; a landscape window takes the wide');
  /* served light, and lossless: the webp is the boot's weight on a staged device */
  const meta = f => {
    let b; try { b = readFileSync(join(root, 'assets/ui/title', f)); } catch (e) { return { bytes: Infinity, w: 0, h: 0, lossless: false }; }
    if (f.endsWith('.webp')) {
      const kind = b.slice(12, 16).toString(), x = b.indexOf('VP8L');
      const bits = x >= 0 ? b.readUInt32LE(x + 9) : 0;
      return { bytes: b.length, lossless: x >= 0, w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1, kind };
    }
    let i = 2, w = 0, h = 0;
    while (i < b.length) { const m = b[i + 1], L = b.readUInt16BE(i + 2); if (m === 0xc0 || m === 0xc2) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break; } i += 2 + L; }
    return { bytes: b.length, w, h };
  };
  const W = meta('night-wide.webp'), T = meta('night-tall.webp'), WJ = meta('night-wide.jpg'), TJ = meta('night-tall.jpg');
  ck('theArtShipsAtItsSizes',
    W.lossless && T.lossless && W.w === 688 * 4 && W.h === 384 * 4 && T.w === 384 * 2 && T.h === 688 * 2 &&
    WJ.w === W.w && WJ.h === W.h && TJ.w === T.w && TJ.h === T.h,
    `wide ${W.w}x${W.h} (4x 688x384), tall ${T.w}x${T.h} (2x 384x688), lossless webp, jpgs the same size`);
  ck('andItIsServedLight', W.bytes < 100 * 1024 && T.bytes < 100 * 1024 && WJ.bytes < 320 * 1024 && TJ.bytes < 320 * 1024,
    `webp ${Math.round(W.bytes / 1024)} / ${Math.round(T.bytes / 1024)} KB, jpg ${Math.round(WJ.bytes / 1024)} / ${Math.round(TJ.bytes / 1024)} KB`);
}

/* ---- the page, served over HTTP (a route can take the art away) ---- */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = createServer(async (rq, rs) => {
  try {
    const u = decodeURIComponent(rq.url.split('?')[0]);
    const f = join(root, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!f.startsWith(root)) { rs.writeHead(403); rs.end(); return; }
    const body = await readFile(f);
    rs.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
    rs.end(body);
  } catch (e) { rs.writeHead(404); rs.end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
const b = await pw.chromium.launch();
const errs = [];
/* opts: q (query), vp, dpr, store (localStorage seed), init (script), route (fn(ctx)), hold (gate the lift), reduced */
const open = async (opts) => {
  opts = opts || {};
  const vp = opts.vp || [390, 844], dpr = opts.dpr || 1;
  const ctx = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, deviceScaleFactor: dpr,
    reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript((seed) => {
    try {
      if (!sessionStorage.getItem('ti-once')) {
        localStorage.clear();
        localStorage.setItem('neo-cards-intro', '1');   // the card announcement would stand over the title
        for (const k in seed) localStorage.setItem(k, seed[k]);
        sessionStorage.setItem('ti-once', '1');
      }
    } catch (e) {}
  }, opts.store || {});
  if (opts.hold) await ctx.addInitScript(() => {
    let real;
    window.__bootGate = true;
    Object.defineProperty(window, 'Boot', { configurable: true, get() { return real; }, set(v) {
      real = v;
      const mr = v.markReady;
      v.markReady = function () { if (window.__bootGate) return; return mr.apply(this, arguments); };
    } });
  });
  if (opts.init) await ctx.addInitScript(opts.init);
  if (opts.route) await opts.route(ctx);
  const p = await ctx.newPage();
  const reqs = [];
  p.on('request', r => reqs.push(r.url()));
  p.on('pageerror', e => { if (!/supabase|fetch|TUNNEL|net::/.test(String(e))) errs.push((opts.tag || '') + ': ' + String(e)); });
  await p.goto(base + (opts.q || ''), { waitUntil: opts.hold ? 'commit' : 'load' });
  if (!opts.hold) {
    await p.waitForFunction(() => window.Screens && Screens.current === 'title' && window.Boot && Boot.done && !document.getElementById('splash'), null, { timeout: 30000 });
    await p.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 15000 });
    await p.waitForFunction(() => [...document.querySelectorAll('#scrTitle img')].every(i => i.complete), null, { timeout: 15000 }).catch(() => {});
    await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  return { ctx, p, reqs };
};
const state = p => p.evaluate(() => ({
  title2: !!(window.Boot && Boot.title2),
  live: !!(window.TitleScreen && TitleScreen.live()),
  dev: !!(window.Deck && Deck.devOn()),
  t2: document.getElementById('scrTitle').classList.contains('t2'),
  css: !!document.getElementById('t2css'),
  frames: document.querySelectorAll('#scrTitle .t2f').length,
  icons: document.querySelectorAll('#scrTitle .t2i').length,
  night: !!document.querySelector('#scrTitle img.t2img'),
  tbgStyle: document.querySelector('#scrTitle .tbg').getAttribute('style'),
  oldVis: getComputedStyle(document.querySelector('#scrTitle .tbg img:not(.t2img)')).visibility,
}));
const nightReqs = reqs => reqs.filter(u => /assets\/ui\/title\//.test(u)).map(u => u.replace(/^.*assets\//, '').replace(/\?.*$/, ''));

/* ---- 1b. PUBLIC, in the live page ---- */
{
  // a device the card test link never touched: the night, its plaques, its art
  const u = await open({ tag: 'plain' });
  const s = await state(u.p);
  ck('everyDeviceWearsTheNight',
    s.title2 && s.live && !s.dev && s.t2 && s.css && s.night && s.frames >= 6 && s.icons >= 6 && s.oldVis === 'hidden',
    JSON.stringify(s));
  /* the markup's picture and Boot.t2wear's copy (on the splash and on the
     title alike) are the same sources, so ONE request carries all four —
     and not one asks for the glen */
  const nr = nightReqs(u.reqs), glen = u.reqs.filter(x => /assets\/ui\/title-bg/.test(x));
  ck('andFetchesOnlyThePictureItWearsOnce', nr.join() === 'ui/title/night-tall.webp' && glen.length === 0,
    (nr.join(' ') || 'nothing') + (glen.length ? '; and the glen: ' + glen.join(' ') : ''));
  await u.ctx.close();
}
{
  /* THE SPLASH AND THE TITLE AGREE, in every case the link and the storage
     can make — read before the first paint, without a write — and the
     answer is the night every time */
  const CASES = [
    ['', {}, false, 'nothing'],
    ['?cards=1', {}, true, '?cards=1'],
    ['?cards=all', {}, true, '?cards=all'],
    ['', { 'neo-cards-dev': '1' }, true, 'the remembered flag'],
    ['?cards=0', { 'neo-cards-dev': '1' }, false, '?cards=0 over the flag'],
    ['?cards=1&cards=0', {}, false, '?cards=1&cards=0'],
  ];
  const bad = [];
  for (const [q, store, dev, name] of CASES) {
    const o = await open({ q, store, tag: 'case ' + name });
    const s = await state(o.p);
    if (!s.title2 || !s.live || !s.t2 || !s.night || s.dev !== dev) bad.push(name + ': ' + JSON.stringify({ title2: s.title2, live: s.live, dev: s.dev, t2: s.t2, night: s.night }));
    await o.ctx.close();
  }
  // a storage that throws (iOS Block All Cookies): the night all the same
  const throwing = () => { Storage.prototype.getItem = function () { throw new Error('blocked'); }; Storage.prototype.setItem = function () { throw new Error('blocked'); }; };
  for (const q of ['?cards=1', '']) {
    const o = await open({ q, init: throwing, tag: 'throwing' + q });
    const s = await state(o.p);
    if (!s.title2 || !s.live || !s.t2 || !s.night) bad.push('throwing storage ' + (q || '(none)') + ': ' + JSON.stringify(s));
    await o.ctx.close();
  }
  ck('theSplashAndTheTitleAgreeInEveryCase', bad.length === 0, bad.join(' | ') || CASES.length + 2 + ' cases: Boot.title2 === TitleScreen.live() === true, whatever Deck.devOn() says');
}

/* ---- 2. A PAINTER STANDS DOWN: the night missing, the plaques on its dark ---- */
{
  const o = await open({ tag: 'lost', route: ctx => ctx.route('**/assets/ui/title/**', r => r.fulfill({ status: 404, body: '' })) });
  const r = await o.p.evaluate(() => ({
    lifted: Boot.done && !document.getElementById('splash'),
    night: !!document.querySelector('#scrTitle img.t2img'),
    lost: document.querySelector('#scrTitle .tbg').classList.contains('t2lost'),
    ground: getComputedStyle(document.querySelector('#scrTitle .tbg')).backgroundColor,
    shade: !!document.querySelector('#scrTitle .t2shade'),
    frames: document.querySelectorAll('#scrTitle .t2f').length,
    amb: [...document.querySelectorAll('#scrTitle .t2amb')].filter(a => a.style.display !== 'none').length,
  }));
  ck('aMissingNightStandsDownQuietly', r.lifted && !r.night && r.lost && r.ground === 'rgb(10, 13, 24)' && !r.shade && r.frames >= 6 && r.amb === 0,
    JSON.stringify(r));
  await o.ctx.close();
}

/* ---- 3. THE SPLASH IS THE TITLE'S OWN SCENE (a phone, the lift held) ---- */
{
  const o = await open({ vp: [390, 844], dpr: 3, hold: true, tag: 'splash' });
  const p = o.p;
  await p.waitForFunction(() => window.Boot && document.querySelector('#splash img.t2img'), null, { timeout: 10000 }).catch(() => {});
  await p.waitForFunction(() => { const i = document.querySelector('#splash img.t2img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 }).catch(() => {});
  await p.waitForFunction(() => window.Screens && Screens.current === 'title' && document.querySelector('#scrTitle img.t2img'), null, { timeout: 20000 }).catch(() => {});
  await p.evaluate(() => document.fonts.ready);
  const before = await p.evaluate(() => {
    const s = document.querySelector('#splash img.t2img'), t = document.querySelector('#scrTitle img.t2img');
    const look = i => i && ({ src: i.currentSrc, fit: getComputedStyle(i).objectFit, pos: getComputedStyle(i).objectPosition,
      ir: i.style.imageRendering, box: [i.getBoundingClientRect().width, i.getBoundingClientRect().height].join('x') });
    return { splash: look(s), title: look(t), up: !!document.getElementById('splash') && !Boot.done,
      oldHidden: getComputedStyle(document.querySelector('#splash img:not(.t2img)')).visibility === 'hidden',
      bg: getComputedStyle(document.getElementById('splash')).backgroundColor,
      ready: G.titleGlenUp() };
  });
  ck('theSplashWearsTheNight', !!before.splash && before.up && before.oldHidden && /night-tall\.webp/.test(before.splash.src) && before.bg === 'rgb(10, 13, 24)',
    JSON.stringify({ splash: before.splash, up: before.up, oldHidden: before.oldHidden, bg: before.bg }));
  ck('andTheTitleWearsTheSameFileTheSameWay', !!before.splash && !!before.title && JSON.stringify(before.splash) === JSON.stringify(before.title),
    JSON.stringify(before.title));
  const shotSplash = await p.screenshot();
  await p.evaluate(() => { window.__bootGate = false; Boot.markReady(); });
  await p.waitForFunction(() => Boot.done && !document.getElementById('splash'), null, { timeout: 10000 });
  await p.evaluate(() => {
    const s = document.createElement('style');
    s.textContent = '#scrTitle .tcol, #scrTitle .t2amb { visibility: hidden !important; } #scrTitle * { animation: none !important; transition: none !important; }';
    document.head.appendChild(s);
    return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  const shotTitle = await p.screenshot();
  const diff = await p.evaluate(async ([a, c]) => {
    const load = async (d) => { const im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, cv.width, cv.height).data; };
    const A = await load(a), B = await load(c);
    let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 6) n++;
    return { n, of: A.length / 4 };
  }, [shotSplash.toString('base64'), shotTitle.toString('base64')]);
  ck('theLiftAddsOnlyTheChrome', diff.n === 0, diff.n + ' of ' + diff.of + ' device pixels differ between the splash and the title without its chrome');
  await o.ctx.close();
  /* THE LIFT WAITS FOR THE NIGHT: titleGlenUp answers from the night's own
     picture (Boot.t2wear's, with its shade and its fit), never from the
     markup's copy hidden (and long since loaded) under it.
     The page's load event already waits for the splash's copy, so the
     title's own picture is pointed at a slow copy of the file to stand for
     a night still on its way. */
  const o2 = await open({ tag: 'glenup', route: ctx => ctx.route(u => /slow=1/.test(String(u)), async r => { await new Promise(z => setTimeout(z, 2000)); await r.continue(); }) });
  const early = await o2.p.evaluate(() => {
    const i = document.querySelector('#scrTitle img.t2img'), pic = i && i.closest('picture');
    if (!i) return { up: G.titleGlenUp(), night: null, glen: true };
    for (const s of [...pic.querySelectorAll('source')]) s.remove();
    i.src = 'assets/ui/title/night-tall.webp?v=60&slow=1';
    const g = document.querySelector('#scrTitle .tbg img:not(.t2img)');
    return { up: G.titleGlenUp(), night: i.complete, glen: !!g && g.complete && g.naturalWidth > 0 };
  });
  await o2.p.waitForFunction(() => { const i = document.querySelector('#scrTitle img.t2img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 }).catch(() => {});
  const late = await o2.p.evaluate(() => G.titleGlenUp());
  ck('theLiftWaitsForTheNight', !early.up && !early.night && early.glen && late,
    `the markup's copy loaded and the night still coming: titleGlenUp ${early.up}; once it lands: ${late}`);
  await o2.ctx.close();
}

/* ---- 4 + 6. THE CHROME AT THE DEVICE'S RESOLUTION, AND THE FIT ---- */
{
  const probe = (p) => p.evaluate(async () => {
    const t = document.getElementById('scrTitle'), out = [], nat = {};
    const natOf = u => nat[u] || (nat[u] = new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r(null); i.src = u; }));
    const shown = el => { const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return r.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
    for (const i of t.querySelectorAll('img')) {
      if (!shown(i) || !i.naturalWidth || i.closest('.tbg')) continue;   // the backdrop is scene art
      const r = i.getBoundingClientRect();
      out.push({ name: i.src.split('/').pop().split('?')[0], w: r.width, h: r.height, nw: i.naturalWidth, nh: i.naturalHeight });
    }
    for (const el of t.querySelectorAll('*')) {
      if (el.closest('.tbg')) continue;
      for (const pse of [null, '::before', '::after']) {
        const bi = getComputedStyle(el, pse).backgroundImage, m = bi && /url\("?([^")]+)"?\)/.exec(bi);
        if (!m || /\.svg(\?|$)|^data:image\/svg/.test(m[1])) continue;
        const n = await natOf(m[1]), r = el.getBoundingClientRect();
        if (n && r.width) out.push({ name: 'bg ' + m[1].split('/').pop().split('?')[0], w: r.width, h: r.height, nw: n[0], nh: n[1] });
      }
    }
    const plaques = [...t.querySelectorAll('.tmenu .abtn')].filter(shown);
    const framed = plaques.filter(b2 => { const f = b2.querySelector(':scope > .t2f'); return f && f.getAttribute('viewBox') === `0 0 ${b2.offsetWidth} ${b2.offsetHeight}`; }).length;
    const icons = [...t.querySelectorAll('.tmenu svg')].filter(shown);
    const stepped = icons.filter(s => s.getAttribute('shape-rendering') === 'crispEdges' || getComputedStyle(s).shapeRendering === 'crispEdges').length;
    const pxi = [...t.querySelectorAll('.pxi')].filter(shown).length;
    const night = t.querySelector('img.t2img');
    return { out, plaques: plaques.length, framed, stepped, pxi, ir: night ? night.style.imageRendering : null, src: night ? night.currentSrc.replace(/^.*\//, '').replace(/\?.*$/, '') : null };
  });
  const SIZES = [[375, 667, 2], [390, 844, 3], [430, 932, 3], [844, 390, 3], [768, 1024, 2], [1440, 900, 1], [1920, 1080, 1]];
  const over = [], frames = [], blocky = [], art = [], fit = [];
  for (const [w, h, dpr] of SIZES) {
    const o = await open({ vp: [w, h], dpr, tag: 'fit' + w });
    const r = await probe(o.p);
    for (const x of r.out) {
      const k = Math.max(x.w * 3 / x.nw, x.h * 3 / x.nh);
      if (k > 1.001) over.push(`${x.name} ${x.w.toFixed(0)}px at ${w}x${h} (${k.toFixed(2)}x its ${x.nw}px at 3x)`);
    }
    if (r.framed !== r.plaques || r.plaques < 5 || r.stepped || r.pxi) frames.push(`${w}x${h}: ${r.framed}/${r.plaques} framed, ${r.stepped} stepped icons, ${r.pxi} pixel icons`);
    // never nearest-neighbour on a 1x screen; at 2x/3x only where the picture is shown at or above its pixels
    if ((dpr < 2 && r.ir !== 'auto') || !r.ir) blocky.push(`${w}x${h}@${dpr}: ${r.ir}`);
    const wantWide = w / h >= 4 / 3;
    if (r.src !== (wantWide ? 'night-wide.webp' : 'night-tall.webp')) art.push(`${w}x${h}: ${r.src}`);
    const f = await o.p.evaluate(() => {
      const de = document.documentElement, vw = de.clientWidth, vh = de.clientHeight;
      const t = document.getElementById('scrTitle'), col = t.querySelector('.tcol');
      const logo = document.getElementById('logoArt').getBoundingClientRect(), menu = t.querySelector('.tmenu').getBoundingClientRect();
      // the plates shown (a Continue with nothing to continue is put away, build 238)
      const plaques = [...t.querySelectorAll('.tmenu .abtn')].filter(b2 => b2.getClientRects().length).map(b2 => b2.getBoundingClientRect());
      const inside = r => r.left >= -0.5 && r.top >= -0.5 && r.right <= vw + 0.5 && r.bottom <= vh + 0.5;
      const fire = t.querySelector('.t2amb[data-at="fire"]'), fr = fire && fire.style.display !== 'none' ? fire.getBoundingClientRect() : null;
      return {
        sideways: de.scrollWidth > vw || document.body.scrollWidth > vw,
        scrolls: col.scrollHeight > col.clientHeight + 1,
        logoIn: inside(logo) && logo.width > 0, plaquesIn: plaques.every(inside),
        clear: logo.bottom <= menu.top + 0.5,
        small: plaques.filter(r => r.height < 44 || r.width < 44).length,
        fireUnder: fr ? plaques.some(r => fr.left >= r.left && fr.left <= r.right && fr.top >= r.top && fr.top <= r.bottom) : null,
      };
    });
    const why = [];
    if (f.sideways) why.push('scrolls sideways');
    if (f.scrolls) why.push('the column scrolls');
    if (!f.logoIn) why.push('logo outside the window');
    if (!f.plaquesIn) why.push('a plaque outside the window');
    if (!f.clear) why.push('logo over the menu');
    if (f.small) why.push(f.small + ' plaque(s) under 44px');
    if (f.fireUnder) why.push("the campfire's light under a plaque");
    if (why.length) fit.push(`${w}x${h}: ${why.join(', ')}`);
    if (w === 844) {   // the control: a blow-up the probe must name
      await o.p.evaluate(() => { const s = document.createElement('style'); s.textContent = '#logoArt { width: 420px !important; }'; document.head.appendChild(s); });
      const c = await probe(o.p);
      const named = c.out.some(x => x.name === 'title-logo.png' && x.w * 3 > x.nw);
      ck('andTheChromeProbeCanSeeABlowUp', named, named ? 'a 420px logo is named' : 'the probe missed a 420px logo');
    }
    await o.ctx.close();
  }
  ck('noChromeIsShownPastItsPixelsAt3x', over.length === 0, over.join('; ') || 'every raster but the backdrop at or under its pixels at 3x, at 7 sizes');
  ck('everyPlaqueWearsAVectorFrameBuiltToItsBox', frames.length === 0, frames.join('; ') || 'frames and icons are vectors at 7 sizes, no stepped or pixel icon');
  ck('theNightIsNeverBlockyOnA1xScreen', blocky.length === 0, blocky.join('; ') || 'smoothed on 1x screens, nearest-neighbour only at 2x/3x where it is enlarged');
  ck('aLandscapeWindowTakesTheWideValley', art.length === 0, art.join('; ') || 'wide on every landscape window, tall on every portrait one');
  ck('itFitsAtEverySize', fit.length === 0, fit.join(' | ') || SIZES.map(s => s[0] + 'x' + s[1]).join(' ') + ': no scroll, all inside, logo clear, 44px targets, the fire in the open');
}

/* ---- 5. NO LABEL RUNS OFF ITS PLAQUE (all six since build 225's Marketplace, at the widths the boot contract measures) ---- */
{
  const tight = [];
  for (const w of [320, 359, 360, 375, 390, 430]) {
    const o = await open({ vp: [w, 780], tag: 'labels' + w });
    // the plates shown (a Continue with nothing to continue is put away, build 238)
    const rows = await o.p.evaluate(() => [...document.querySelectorAll('#scrTitle .tmenu .abtn')].filter(el => el.getClientRects().length).map(el => {
      const lab = el.querySelector('.blab'), cs = getComputedStyle(el);
      const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const r = lab.getBoundingClientRect(), sm = el.querySelector('small');
      return { t: lab.textContent.trim(), slack: +(inner - r.width).toFixed(1), h: r.height, sm: sm ? sm.getBoundingClientRect().width <= inner : true, H: el.offsetHeight };
    }));
    for (const r of rows) if (r.slack < 2 || r.h > 30 || !r.sm || r.H < 44) tight.push(`${w}px ${r.t} slack=${r.slack} h=${r.h.toFixed(0)} H=${r.H}`);
    if (rows.length < 5) tight.push(`${w}px: ${rows.length} plaques`);
    await o.ctx.close();
  }
  ck('noTitleLabelRunsOffItsPlaque', tight.length === 0, tight.join(' | ') || 'all six labels fit, one line, 44px plaques, at 320/359/360/375/390/430');
}

/* ---- 7. THE PLAQUES BEHAVE ---- */
{
  const o = await open({ vp: [390, 844], dpr: 2, tag: 'behave' });
  const p = o.p;
  const r = await p.evaluate(() => {
    const kind = id => document.getElementById(id).dataset.t2;
    const c = document.getElementById('btnContinue');
    const shown = [...document.querySelectorAll('#scrTitle .tmenu .abtn')].filter(e => e.getBoundingClientRect().width > 0);
    // every plate the settings page's: its cut corner, its line(s), no straps, bosses or grain
    const plates = shown.map(e => {
      const f = e.querySelector(':scope > .t2f');
      // the corner: the HUD's 45° cut (build 215), the lines run round it unbroken
      return { id: e.id, kind: e.dataset.t2, notch: !!(f && f.querySelector('clipPath path[d^="M0,4L4,0H"]')),
        gold: !!(f && f.querySelector('[stroke="#f2cf6c"]')), caps: f ? f.querySelectorAll('circle, ellipse').length : -1,
        grain: f ? f.querySelectorAll('path[stroke-opacity]').length : -1 };
    });
    return { lit: kind('btnTitleNew'), board: kind('btnTitleBoard'), cont: kind('btnContinue'), plates,
      cant: c.classList.contains('cant'), contF: c.querySelector('.t2f') ? getComputedStyle(c.querySelector('.t2f')).filter : 'no frame',
      contOp: getComputedStyle(c).opacity, contGone: c.getClientRects().length === 0, small: c.querySelector('small').textContent.trim() };
  });
  ck('newGameIsTheOneLitPlate', r.lit === 'lit' && r.cont === 'plate' && r.plates.filter(q => q.kind === 'lit').length === 1,
    `New Game ${r.lit}, Continue ${r.cont}, lit: ${r.plates.filter(q => q.kind === 'lit').map(q => q.id).join(', ')}`);
  /* build 224 — the operator: "Give leaderboard back its blue color, and make
     store and cards buttons golden. Keeps the menu from being too
     monotonous": the kinds, and the faces they really paint (read off the
     drawn frame's own gradient, so a kind with no face of its own fails).
     Build 225 made the Store and the Cards ONE Marketplace plate ("now
     there's only one button for the shopkeeper, not 2"): it is gold, and no
     Cards plate is drawn */
  const hue = await p.evaluate(() => {
    const face = id => { const e = document.getElementById(id), st = e && e.querySelector(':scope > .t2f linearGradient stop');
      return { kind: e ? e.dataset.t2 : 'absent', c: st ? st.getAttribute('stop-color') : '' }; };
    const rgb = h => { const m = /^#(..)(..)(..)$/.exec(h) || []; return m.slice(1).map(x => parseInt(x, 16)); };
    const o = { board: face('btnTitleBoard'), store: face('btnTitleStore'), cards: face('btnTitleCards'), quiet: face('btnTitleSettings') };
    for (const k in o) o[k].rgb = rgb(o[k].c);
    return o;
  });
  const blue = c => c.length === 3 && c[2] > c[0] + 30 && c[2] > c[1];
  const gold = c => c.length === 3 && c[0] > 200 && c[1] > 160 && c[2] < c[1] - 40;
  ck('theLeaderboardIsBlueAndTheMarketplaceIsGold', hue.board.kind === 'navy' && blue(hue.board.rgb) && hue.store.kind === 'gold' && gold(hue.store.rgb)
    && hue.cards.kind === 'absent' && !blue(hue.quiet.rgb) && !gold(hue.quiet.rgb),
    `Leaderboard ${hue.board.kind} ${hue.board.c}, Marketplace ${hue.store.kind} ${hue.store.c}, a Cards plate ${hue.cards.kind}, Settings ${hue.quiet.kind} ${hue.quiet.c}`);
  const odd = r.plates.filter(q => !q.notch || q.caps || q.grain || (q.kind === 'lit') !== q.gold);
  /* LOAD LEFT THE TITLE FOR THE SETTINGS (build 224 — "Move load from main
     menu to settings; make it clear where load is it inside settings. Move
     store to the small load button spot, recenter the buttons vertically"):
     no Load plate; the Store a small plate in the secondary row, after the
     Guide and before the Cards, its purse beside its word; the hero plates
     Continue, New Game and the Leaderboard; the logo and the menu one block
     in the middle of the column; and the Settings' Load & Save tab opens the
     Load page, whose back arrow comes home to that tab */
  const lay = await p.evaluate(() => {
    const row = [...document.querySelectorAll('#scrTitle .trow3 .abtn')].map(e => e.id);
    const heroes = [...document.querySelectorAll('#scrTitle .tmenu > .abtn')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.id);
    const col = document.querySelector('#scrTitle .tcol'), cs = getComputedStyle(col), cr = col.getBoundingClientRect();
    const top = document.querySelector('#scrTitle .thead').getBoundingClientRect().top;
    const last = [...document.querySelectorAll('#scrTitle .tmenu .abtn')].reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
    const inTop = cr.top + parseFloat(cs.paddingTop), inBot = cr.bottom - parseFloat(cs.paddingBottom);
    const st = document.getElementById('btnTitleStore'), rw = document.getElementById('btnTitleNew').getBoundingClientRect();
    return { load: !!document.getElementById('btnTitleLoad'), row, heroes, off: +(((top + last) / 2) - ((inTop + inBot) / 2)).toFixed(1),
      purse: st ? (st.querySelector('.tGoldN') || {}).textContent : null, gold: Gold.short(Gold.balance()), big: st ? st.classList.contains('big') : null,
      word: st ? [...st.querySelector('.blab').childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() : '', full: st ? Math.abs(st.getBoundingClientRect().width - rw.width) <= 2 : false,
      tall: st ? Math.abs(st.getBoundingClientRect().height - rw.height) <= 1 : false };
  });
  /* …and since build 225 the Marketplace is the row's third plate, the
     whole width of the row under Settings and the Guide */
  /* …and since build 238 a hero plate under New Game and over the
     Leaderboard, as tall as they are (the operator: "Move Marketplace under
     New Game (but above leaderboard), and please make sure the button height
     is accurate to the other buttons"); a Continue with nothing to continue
     is put away, so this page (no saves) shows three heroes */
  ck('loadLeftTheTitleAndTheMarketplaceIsTheOneCardDoor', !lay.load && lay.row.join() === 'btnTitleSettings,btnTitleHow' && lay.big === true
    && lay.heroes.join() === 'btnTitleNew,btnTitleStore,btnTitleBoard' && lay.purse === lay.gold && lay.word === 'Marketplace' && lay.full && lay.tall,
    `Load ${lay.load}; the row ${lay.row.join(' ')}; heroes ${lay.heroes.join(' ')}; "${lay.word}" the menu's width ${lay.full}, New Game's height ${lay.tall}, its purse "${lay.purse}" (${lay.gold})`);
  ck('andTheMenuStandsInTheMiddle', Math.abs(lay.off) <= 2, `the logo and menu block ${lay.off}px off the column's middle`);
  ck('andEveryPlateIsTheSettingsPagesPlate', r.plates.length >= 5 && odd.length === 0,
    odd.length ? JSON.stringify(odd) : `${r.plates.length} plates: the cut corner, the line(s), no caps or grain; the gold line only on the lit one`);
  /* NOTHING TO CONTINUE, NO CONTINUE (build 238 — the operator: "If you won
     / lost your last game and don't have a current game, hide the Continue
     button, re-center the other buttons"): put away, not greyed */
  ck('andANoSavesContinueIsPutAway', r.cant && r.contGone && r.small.length > 0, `cant=${r.cant}, shown ${!r.contGone}, "${r.small}"`);
  /* the menu re-centres itself when the saves answer and Continue is put away, and on GitHub's machines that answer came
     between this reading and the press (37px "down", Contracts 24 Dec): press once the plaque has stood still */
  await p.evaluate(() => new Promise(done => { const el = document.getElementById('btnTitleBoard'), t0 = performance.now(); let y = null, since = t0;
    const look = () => { const n = performance.now(), q = el.getBoundingClientRect(), k = q.top + q.height / 1e3; if (y === null || Math.abs(k - y) > 0.05) { y = k; since = n; } if (n - since > 900 || n - t0 > 12000) done(); else setTimeout(look, 60); }; look(); }));
  const top0 = await p.evaluate(() => document.getElementById('btnTitleBoard').getBoundingClientRect().top);
  const bx = await p.evaluate(() => { const q = document.getElementById('btnTitleBoard').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
  await p.mouse.move(bx[0], bx[1]);
  await p.mouse.down();
  // the plate eases down over 70ms: wait for it to SETTLE — the same reading the
  // check makes (translate exactly 2px, the bevel fully turned) — never for a
  // fixed beat or a nearly-there position (under a loaded sweep it was read at
  // 1.99px, mid-ease)
  await p.waitForFunction(() => {
    const el = document.getElementById('btnTitleBoard'), lo = el.querySelector('.t2f .lo');
    return /(^|\s)2px$/.test(getComputedStyle(el).translate) && (!lo || getComputedStyle(lo).opacity === '1');
  }, null, { timeout: 3000 }).catch(() => {});
  const pressed = await p.evaluate(() => { const el = document.getElementById('btnTitleBoard'), lo = el.querySelector('.t2f .lo'); return { tr: getComputedStyle(el).translate, lo: lo ? getComputedStyle(lo).opacity : 'none', top: el.getBoundingClientRect().top }; });
  await p.mouse.move(2, 2);   // let go off the plaque: a press, not a click (the click would open the board)
  await p.mouse.up();
  await p.waitForFunction((t0) => Math.abs(document.getElementById('btnTitleBoard').getBoundingClientRect().top - t0) < 0.1, top0, { timeout: 3000 }).catch(() => {});
  const back = await p.evaluate(() => document.getElementById('btnTitleBoard').getBoundingClientRect().top);
  ck('aPressSendsThePlaqueIntoItsFrame', /2px/.test(pressed.tr) && pressed.lo === '1' && Math.abs(pressed.top - top0 - 2) < 0.6 && Math.abs(back - top0) < 0.1,
    `pressed translate ${pressed.tr}, bevel turned (${pressed.lo}), ${(pressed.top - top0).toFixed(1)}px down, ${(back - top0).toFixed(1)}px off once let go`);
  // the pause menu wears the same .plaques and must not wear the night's
  const pause = await p.evaluate(() => {
    const b2 = document.querySelector('#scrPaused .pauseMenu .abtn');
    return b2 ? { before: getComputedStyle(b2, '::before').display, after: getComputedStyle(b2, '::after').display, frame: !!b2.querySelector('.t2f') } : null;
  });
  ck('thePauseMenuIsUntouched', !!pause && pause.before !== 'none' && pause.after !== 'none' && !pause.frame, JSON.stringify(pause));
  const emb = await p.evaluate(() => document.querySelectorAll('#scrTitle .t2em').length);
  // (last: it leaves the title and comes back, which plays the menu's pop-in again)
  const ld = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    document.getElementById('btnTitleSettings').click(); await wait(60);
    const tab = document.querySelector('#scrSetx .sxTab[data-tab="saves"]');
    const name = tab ? tab.querySelector('.sxTn').textContent : '';
    tab.click(); await wait(60);
    const btn = document.querySelector('#scrSetx .sxPane .sxCard:first-child [data-act="load"]');
    const first = !!btn && btn.getBoundingClientRect().height >= 44;
    btn.click(); await wait(60);
    const opened = Screens.current;
    document.getElementById('loadBack').click(); await wait(60);
    const home = Screens.current + '/' + SettingsPage.tab;
    document.querySelector('#scrSetx .sxBack').click(); await wait(60);
    return { name, first, opened, home, title: Screens.current };
  });
  ck('andLoadLivesInTheSettingsLoadAndSaveTab', /Load/.test(ld.name) && ld.first && ld.opened === 'load' && ld.home === 'settings/saves' && ld.title === 'title',
    `the tab "${ld.name}", its first card's Load ${ld.first} → ${ld.opened}; back → ${ld.home}; back again → ${ld.title}`);
  await o.ctx.close();
  const q = await open({ reduced: true, tag: 'reduced' });
  const still = await q.p.evaluate(() => {
    const an = sel => { const e = document.querySelector(sel); return e ? getComputedStyle(e).animationName : 'absent'; };
    return { em: document.querySelectorAll('#scrTitle .t2em').length, glow: an('#scrTitle .t2glow'), glint: an('#scrTitle .t2glint') };
  });
  ck('lessMotionMeansNoEmbers', emb > 0 && still.em === 0 && still.glow === 'none' && still.glint === 'none',
    `${emb} embers with motion; with less: ${still.em} embers, glow ${still.glow}, glint ${still.glint}`);
  await q.ctx.close();
}

/* ---- 7b. THE LIGHT SITS ON THE PAINTING'S OWN FIRE AND COMET: each ambient
   anchor, read off the shipped file itself, lands within an art pixel or two
   of something burning — repaint the night and the anchors must follow ---- */
{
  const o = await open({ tag: 'anchors' });
  const r = await o.p.evaluate(async () => {
    const out = [];
    for (const [v, k] of [['wide', 4], ['tall', 2]]) {
      const im = new Image(); im.src = 'assets/ui/title/night-' + v + '.webp?v=' + CFG.ART_V; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      /* twice the painting's pixel count, honestly: a cell of k x k shipped
         pixels is one pixel of the PixelLab master, and Scale2x splits a real
         share of them into quarters (a plain enlargement splits none) — while
         every quarter is one colour (nothing is blurred or painted in) */
      {
        const D = g.getImageData(0, 0, im.width, im.height).data, W = im.width, q = k / 2;
        let cells = 0, split = 0, smear = 0;
        for (let y = 0; y + k <= im.height; y += k * 3) for (let x = 0; x + k <= im.width; x += k * 3) {
          cells++;
          const at = (xx, yy) => { const i = (yy * W + xx) * 4; return D[i] << 16 | D[i + 1] << 8 | D[i + 2]; };
          const quads = [[0, 0], [q, 0], [0, q], [q, q]].map(([dx, dy]) => at(x + dx, y + dy));
          if (new Set(quads).size > 1) split++;
          for (const [dx, dy] of [[0, 0], [q, 0], [0, q], [q, q]]) for (let j = 0; j < q; j++) for (let i2 = 0; i2 < q; i2++)
            if (at(x + dx + i2, y + dy + j) !== at(x + dx, y + dy)) { smear++; j = q; break; }
        }
        out.push({ v, at: 'grain', split: split / cells, smear });
      }
      for (const at of ['fire', 'comet']) {
        const [fx, fy] = TitleScreen.ANCHOR[at][v];
        const x = Math.round(fx * im.width), y = Math.round(fy * im.height), R = 3 * k;
        const d = g.getImageData(x - R, y - R, 2 * R + 1, 2 * R + 1).data;
        let best = 0, warm = 0;   // the brightest pixel near it, and the warmest (a white-hot core has no hue of its own)
        for (let i = 0; i < d.length; i += 4) { best = Math.max(best, d[i] + d[i + 1] + d[i + 2]); warm = Math.max(warm, d[i] - d[i + 2]); }
        out.push({ v, at, best, warm });
      }
    }
    return out;
  });
  const grain = r.filter(x => x.at === 'grain'), lit = r.filter(x => x.at !== 'grain');
  const off = lit.filter(x => x.best < 560 || x.warm < 90);
  ck('theLightSitsOnThePaintingsFireAndComet', lit.length === 4 && off.length === 0,
    lit.map(x => `${x.v} ${x.at}: brightest ${x.best}, warmth ${x.warm}`).join('; '));
  ck('theNightCarriesTwiceThePaintingsPixels', grain.length === 2 && grain.every(x => x.split > 0.04 && x.smear === 0),
    grain.map(x => `${x.v}: ${(x.split * 100).toFixed(1)}% of the master's pixels split by Scale2x, ${x.smear} blurred`).join('; '));
  await o.ctx.close();
}

/* ---- 8. THE TITLE SAYS WHAT HAPPENED, WHERE IT CAN BE SEEN (PX-69): a
   Continue whose save will not open (here a snapshot a newer build wrote)
   used to fail into a toast, and every toast is display:none off the
   playing screen — the press simply did nothing. The reason is SEEN: shown,
   on top at its own centre (elementFromPoint), inside the window at every
   size, never pushing the column into a scroll and never over ANY title
   plaque — no tap on a plaque may land on the line (on a phone held
   sideways it sat over Load and Cards for its seven seconds, and a tap on
   Load only put the line away). These pages sign in to NOTHING: served over
   HTTP the backend would sign in to the LIVE project, and on a CI runner
   that sign-in landed late — its status word re-ran the save lookup after
   the "finished looking" wait below, and the press was answered "Still
   checking for your saves…". A mock backend, signed in at once with no
   cloud saves, settles the title before the press, every time. ---- */
{
  const bad = JSON.stringify({ at: Date.now(), day: 7, slot: null, json: JSON.stringify({ v: 99, map: { terrain: [0] } }) });
  const cloud = new URL(readFileSync(join(root, 'js/config.supabase.js'), 'utf8').match(/url:\s*'([^']+)'/)[1]).host;
  const SETTLED = `(() => {
    const session = { access_token: 't', refresh_token: 'r', user: { id: 'title-mock-uid' } };
    window.__NEO_BACKEND_MOCK = {
      auth: {
        async getSession() { return { data: { session }, error: null }; },
        async signInAnonymously() { return { data: { session }, error: null }; },
        async refreshSession() { return { data: { session }, error: null }; },
        onAuthStateChange() {},
      },
      rest: async (method, path) => (path.startsWith('/profiles') && method === 'GET') ? [{ id: session.user.id }] : (method === 'GET' ? [] : null),
    };
  })();`;
  const said = [], covered = [], asked = [];
  for (const [w, h, dpr] of [[320, 568, 2], [390, 844, 3], [844, 390, 3], [1440, 900, 1]]) {
    const o = await open({ vp: [w, h], dpr, tag: 'say' + w, store: { 'neo-emergency': bad }, init: SETTLED });
    // Continue first finishes looking for saves: a press made while it still
    // looks is answered "Still checking for your saves…" (also the shell's
    // line), which is the right answer to THAT press and not the one this
    // check reads. On a loaded runner the lookup outlived the page's settle.
    await o.p.waitForFunction(() => {
      const bt = document.getElementById('btnContinue'), sm = bt && bt.querySelector('small');
      return !!bt && !bt.classList.contains('cant') && !!sm && !/looking/.test(sm.textContent);
    }, null, { timeout: 15000 }).catch(() => {});
    // a real press, once the plaque has stopped moving: the title's plaques pop
    // in, and a press at the centre measured mid-animation can miss the plaque
    await o.p.locator('#btnContinue').click({ timeout: 10000 });
    await o.p.waitForTimeout(500);
    // the line fades in over its first frames: wait (briefly) for it to be on
    // top at its centre before measuring, never one fixed beat on a busy host
    await o.p.waitForFunction(() => {
      const el = [...document.querySelectorAll('body *')].find(e => !e.childElementCount && /could not be opened/i.test(e.textContent || ''));
      if (!el || +getComputedStyle(el).opacity < 1) return false;
      const q = el.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return !!hit && (hit === el || el.contains(hit));
    }, null, { timeout: 6000 }).catch(() => {});
    const r = await o.p.evaluate(() => {
      const de = document.documentElement, vw = de.clientWidth, vh = de.clientHeight;
      const el = [...document.querySelectorAll('body *')].find(e => !e.childElementCount && /could not be opened/i.test(e.textContent || ''));
      if (!el) return { none: true };
      let shown = true;
      for (let e = el; e && e !== de; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) shown = false; }
      const q = el.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      const clear = id => { const b2 = document.getElementById(id).getBoundingClientRect(), x = document.elementFromPoint(b2.left + b2.width / 2, b2.top + b2.height / 2); return !!x && !el.contains(x) && x !== el; };
      // EVERY title plaque, at every point of it on a 6px grid: a tap there
      // must reach the plaque, never the line
      const under = [], plaques = [...document.querySelectorAll('#scrTitle .plaques .abtn')].filter(b2 => b2.getBoundingClientRect().width > 0);
      for (const b2 of plaques) {
        const p2 = b2.getBoundingClientRect();
        let n = 0, on = 0;
        for (let y = p2.top + 2; y < p2.bottom - 1; y += 6) for (let x = p2.left + 2; x < p2.right - 1; x += 6) {
          n++; const e = document.elementFromPoint(x, y); if (e && (e === el || el.contains(e))) on++;
        }
        if (on) under.push((b2.id || b2.textContent.trim().slice(0, 12)) + ' ' + Math.round(100 * on / n) + '%');
      }
      return { shown, top: !!hit && (hit === el || el.contains(hit)), inside: q.left >= -0.5 && q.top >= -0.5 && q.right <= vw + 0.5 && q.bottom <= vh + 0.5,
        sideways: de.scrollWidth > vw, scrolls: (() => { const c = document.querySelector('#scrTitle .tcol'); return c.scrollHeight > c.clientHeight + 1; })(),
        contClear: clear('btnContinue'), newClear: clear('btnTitleNew'), screen: Screens.current, text: el.textContent.trim(),
        plaques: plaques.map(b2 => b2.id).join(' '), under };
    });
    const why = [];
    if (r.none) why.push('no reason anywhere');
    else {
      if (!r.shown || !r.top) why.push('not seen (shown ' + r.shown + ', on top ' + r.top + ')');
      if (!r.inside) why.push('outside the window');
      if (r.sideways || r.scrolls) why.push('pushes a scroll');
      if (!r.contClear || !r.newClear) why.push('over ' + (!r.contClear ? 'Continue' : 'New game'));
      if (r.screen !== 'title') why.push('left the title for ' + r.screen);
    }
    said.push(`${w}x${h}: ${why.length ? why.join(', ') : 'seen — "' + r.text + '"'}`);
    if (why.length) said.fail = true;
    // every plaque the title shows (Continue, New game, Leaderboard, Settings,
    // Guide and the Marketplace) is measured, so the probe is never vacuous
    const nPlaques = r.none ? 0 : r.plaques.split(' ').filter(Boolean).length;
    covered.push(`${w}x${h}: ${r.none ? 'no line to measure' : nPlaques < 6 ? 'only ' + nPlaques + ' plaques (' + r.plaques + ')' : r.under.length ? 'over ' + r.under.join(', ') : nPlaques + ' plaques clear'}`);
    if (r.none || nPlaques < 6 || r.under.length) covered.fail = true;
    const cloudReqs = o.reqs.filter(u => { try { return new URL(u).host === cloud; } catch (e) { return false; } });
    if (cloudReqs.length) asked.push(`${w}x${h}: ${cloudReqs.length} (${cloudReqs[0].replace(/\?.*$/, '')})`);
    await o.ctx.close();
  }
  ck('aContinueThatWillNotOpenSaysWhyAtEverySize', !said.fail, said.join(' | '));
  ck('andTheLineCoversNoPlaqueAtAnySize', !covered.fail, covered.join(' | '));
  ck('andThesePagesSignInToNothing', asked.length === 0, asked.length ? 'requests to the live project — ' + asked.join(' | ') : 'no request to ' + cloud);
}

ck('theTitleRunsClean', errs.length === 0, errs[0] || 'no page errors');
console.log(JSON.stringify(res, null, 1));
console.log(fails.length ? 'FAILURES: ' + fails.join(', ') : 'ALL TITLE CHECKS PASS');
await b.close();
srv.close();
process.exit(fails.length ? 1 : 0);
