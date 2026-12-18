// node tests/village-art.mjs [--play]
// Verify the static preview's optional asset limits without requiring a browser.
// --play also exercises every card in a disposable, offline village in Chromium.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const url = path => new URL('../' + path.split('?')[0], import.meta.url);
const js = readFileSync(url('test145/js/assets.js'), 'utf8');
function catalog(search) {
  const window = {};
  runInNewContext(js, { window, CFG: {}, location: { protocol: 'https:', search } });
  return window.Assets;
}
const A = catalog('');
assert.equal(A.probeArt, false);
assert.equal(catalog('?dev=1').probeArt, true);
assert.equal(catalog('?tiers=1&probeArt=1').probeArt, true);

function check(path, expected = true) {
  assert.equal(existsSync(url(path)), expected, path + (expected ? ' missing' : ' should now be loaded'));
}
function series(get, count, max) {
  assert.ok(Number.isInteger(count));
  for (let n = 0; n < max; n++) check(get(String.fromCharCode(97 + n)), n < count);
}
for (const style of new Set([...A.TREE_STYLES, ...A.ARID_STYLES])) {
  for (const size of A.TREE_SIZES[style] || ['s']) {
    series(c => A.treeUrl(style, size, c), A.treeCounts[style + '-' + size], 18);
  }
}
for (const kind of A.MTN_KIT_KINDS) series(c => A.mtnKitUrl(kind, c), A.mountainCounts[kind], 16);
for (let n = 1; n <= A.FISH_MAX; n++) check(A.fishUrl(n), n <= 2);
for (const dir of A.UNIT_DIRS8) check(A.unitUrl('cow', dir, 'idle'), false);
for (let level = 1; level <= 3; level++) {
  check(A.artUrl('dock', level), false);
  for (let stage = 1; stage <= A.STAGE_N; stage++) check(A.stageUrl('dock', level, stage), false);
}
const unexpected = (dir, pattern) => assert.deepEqual(readdirSync(url(dir)).filter(f => pattern.test(f)), [], dir);
unexpected('assets/terrain', /\.png$/);
if (existsSync(url('assets/terrain/cover/grass'))) unexpected('assets/terrain/cover/grass', /\.png$/);
unexpected('assets/buildings', /^(?!camp-).*\.json$|^camp-.*-prop\d+\.png$/);
check(A.originUrl('bond'));
console.log('Village art limits match the packaged files.');

if (process.argv.includes('--play')) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1060, height: 730 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (/card show|card effect failed/i.test(m.text())) errors.push(m.text()); });
    await page.route(/^https?:/, r => r.abort());
    await page.goto(url('test145/index.html').href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 90000 });
    const ids = await page.evaluate(async () => {
      await Assets.whenTreesIdle();
      Boot.force();
      Screens._demo = false;
      G.newGame('Wildwood11', 'calm', 'large');
      Screens.show('playing');
      S.paused = G.freeVis = CFG.CARDS.ON = true;
      S.map.tiered = false;
      S.map.crags = [];
      for (let y = 11; y <= 40; y++) for (let x = 9; x <= 43; x++) {
        const i = y * CFG.W + x;
        S.map.terrain[i] = x >= 31 ? T.WATER : T.GRASS;
        S.map.resAmount[i] = 0;
        if (S.map.elev) S.map.elev[i] = 0;
        S.map.explored[i] = 1;
      }
      S.map.seenTerrain = S.map.terrain.slice();
      S.buildings = S.buildings.filter(b => b.key === 'tc');
      S.units = [];
      Object.assign(Bld.tcOf('P'), { x: 21, y: 22 });
      Object.assign(Bld.tcOf('A'), { x: 28, y: 16 });
      Bld._block = null;
      G.updateVisibility();
      R.cam.z = R.defaultZoom();
      R.centerOn(22, 23);
      R.rebakeAll();
      for (const { id } of Deck.CATALOG) {
        Deck._add(id, 2);
        Deck.FX[id]?.prepare?.();
      }
      Deck.wantArt();
      await Assets.whenIdle();
      window.requestAnimationFrame = () => 0; // the test advances the renderer
      window.fixture = structuredClone({ buildings: S.buildings, deck: S.deck, res: S.res, dragon: S.dragon });
      return Deck.CATALOG.map(c => c.id);
    });
    assert.ok(ids.length >= 37);
    for (const id of ids) {
      const result = await page.evaluate(id => {
        Object.assign(S, structuredClone(window.fixture), { units: [], corpses: [] });
        Bld._block = R._cardHeld = R._cardSky = R._unborn = Deck.view.s = null;
        R.cardShows.length = R.summons.length = 0;
        R.centerOn(22, 23);
        const place = (k, x, y) => Bld.place('P', k, x, y, { free: true, instant: true, noAutoAssign: true });
        const tower = place('tower', 17, 22), house = place('house', 24, 21);
        place('barracks', 19, 19);
        place('farm', 25, 22);
        if (id === 'quick_hands') house.construction = CFG.BUILDINGS.house.levels[0].time / 2;
        if (id === 'mending') tower.hp *= 0.4;
        if (id === 'age_of_marble' || id === 'wonders_foundation') {
          const w = place('wonder', 23, 25);
          w.construction = CFG.BUILDINGS.wonder.levels[0].time * 0.8;
          w.wonder = Assets.wonderKeys()[0];
        }
        if (id === 'veterans') Units.spawn('archer', 'P', 20, 25);
        if (id === 'black_ships' || id === 'krakens_call') {
          R.centerOn(31, 23);
          Units.spawn('fishboat', 'A', 33, 22);
          Units.spawn('fireship', 'A', 35, 24);
        }
        G.updateVisibility();
        if (id === 'pathfinders_map') {
          S.map.explored.fill(0, 0, CFG.W * 9);
          G.freeVis = false;
        }
        R.draw(0.016);
        const before = Deck.count(id), play = Deck.play(id, { x: 24, y: 24 });
        G.freeVis = true;
        const show = id === 'starfall' ? S.deck.strike : R.cardShows.find(s => s.id === id);
        if (!play.ok || before - Deck.count(id) !== 1 || !show) return play.why || 'Missing cast or charge';
        const dt = (show.ms || 3000) / 1000 / 30;
        for (let i = 0; i < 27; i++) {
          if (id === 'starfall') Deck.strikeTick(dt);
          if (id === 'dragonfire') G.dragonTick(dt);
          if (id === 'krakens_call') Deck.krakenTick(dt);
          if (id === 'willing_hands') Units.update(dt);
          R.draw(dt);
        }
        return 'ok';
      }, id);
      assert.equal(result, 'ok', id + ' — ' + result);
      assert.deepEqual(errors, [], id + ' — ' + errors.join(', '));
    }
    console.log(ids.length + ' cards played and rendered.');
  } finally {
    await browser.close();
  }
}
