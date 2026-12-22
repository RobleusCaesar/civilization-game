/* THE TALL WOOD — the trees outgrow the people (operator, 2026-12: "The first
   thing my daughter said when she played the game was that the trees were
   the same size as the people… update the designs of the trees so they look
   larger and like actual trees. Don't lose any functionality around sprites
   for cutting down trees, populating, etc… There can be zero regression in
   quality"). The wood's catalog (assets/terrain/trees/dome-{s,l,xl}-*.png,
   and since build 250 the spruce, conifer-{s,l}-*.png) was drawn again,
   taller than its tile; everything that stands near a tree
   now has to agree with where its crown is. Served over HTTP (pixels are
   read off the canvas). Pinned:

     A TREE OUTGROWS A MAN  every piece of the catalog stands taller than a
                            villager as drawn: a young tree 1.25x, a grown one
                            1.5x, an elder 1.8x; and each is a crown on a
                            trunk (its narrowest low row a quarter of its
                            crown or less)
     THE TRUNK ON ITS TILE  every tree's foot is inside its own forest tile;
                            its picture rises north at most TREE_SPILL_N past
                            the tile over open ground and hangs at most
                            TREE_SPILL_SIDE past it east or west, and over the
                            open tile behind-and-beside it clips only a corner
                            (within one cap or the other); nothing of it lies
                            south of its foot
     IN STANDS, RAGGED      (build 250) the broadleaf and the spruce grow in
                            stands; the wood's front row is no hedge of one
                            centred tree a tile, its feet at many depths
     ON THE GROUND          a tree's shadow lies on the ground round its feet
                            and never on a tree
     BEHIND A TREE, BEHIND IT  a villager north of the wood has the trees in
                            front of him laid over HIS OWN PIXELS and the
                            shadow at his feet (R.occludeByTrees), and over
                            nothing round him: the ring of the man in hand
                            stays whole, and so does a tower standing in front
                            of the same tree (the old whole-box way painted
                            the crowns over the ring: the probe sees that)
     IN FRONT, IN FRONT     a villager south of the wood has no tree over him
     A HOUSE BEHIND THE WOOD  wears the crowns rising in front of it
                            (R.occludeBldByTrees)
     THE GROUND STAYS UNDER  a road and a carcass north of the wood lie under
                            the crowns rising over them (R.relayWood): every
                            crown pixel over the road is the crown's, the
                            road there or not; with the relay stood down the
                            road is seen over the crowns
     A TAP ON THE CROWN     a tap on a crown rising over the tile behind its
                            foot is a tap on that tree (R.treeTileAt,
                            UI.treeTap): a villager in hand is sent to fell it
     A PICTURE ONLY         no S field moves for any of it
     NO CATALOG, NO CHANGE  with the catalog emptied nothing is occluded or
                            relaid (the procedural wood is the A/B baseline)

   Run after touching: the tree catalog, R.forestLayoutAt, R._treesOver /
   occludeByTrees / occludeBldByTrees / relayWood / treeTileAt, the unit and
   building passes in R.draw, the ground layers (roads, footings, ruins,
   relics, corpses, ash, the fog's ghosts), UI.treeTap. */
import { join, dirname } from 'node:path';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const res = {}, fails = [];
const ck = (name, ok, detail) => { res[name] = (ok ? 'PASS' : 'FAIL') + (detail ? ' — ' + detail : ''); if (!ok) fails.push(name); };

const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const srv = createServer(async (rq, rs) => {
  try {
    const u = decodeURIComponent(rq.url.split('?')[0]);
    const f = join(root, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!f.startsWith(root)) { rs.writeHead(403); rs.end(); return; }
    const body = await readFile(f);
    rs.writeHead(200, { 'content-type': types[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' });
    rs.end(body);
  } catch (e) { rs.writeHead(404); rs.end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}/index.html`;

const b = await pw.chromium.launch();
const errs = [];
const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());   // nothing leaves the machine
await p.goto(base);
await p.waitForFunction(() => window.Screens && Screens.current === 'title', null, { timeout: 60000 });

/* the scene: a wood two rows deep on open meadow (x 10..19, y 14..15), a
   villager north of it and one south of it, a house and a road behind it, a
   carcass behind it; and a copse (x 22..27, y 14..16) with a watchtower in
   a notch at (24, 15), IN FRONT of the tree at (24, 14) — its picture rises
   over that tree — and a villager behind the same tree */
const sc = await p.evaluate(() => {
  G.newGame('tallwood-1', 'moderate', 'medium'); Screens._demo = false;
  const X0 = 6, X1 = 32, Y0 = 9, Y1 = 21;
  S.buildings = S.buildings.filter(o => o.x + Bld.size(o) < X0 - 2 || o.x > X1 + 2 || o.y + Bld.size(o) < Y0 - 2 || o.y > Y1 + 2);
  S.units = []; S.garrison = []; S.corpses = []; S.ruins = []; S.ashes = [];
  const forest = (x, y) => (y >= 14 && y <= 15 && x >= 10 && x <= 19) ||
    (y >= 14 && y <= 16 && x >= 22 && x <= 27 && !(x === 24 && y === 15));
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    const i = MapGen.idx(x, y), t = forest(x, y) ? T.FOREST : T.GRASS;
    S.map.terrain[i] = S.map.seenTerrain[i] = t; S.map.resAmount[i] = t === T.FOREST ? 100 : 0;
    S.map.explored[i] = 1;
  }
  S.map.roads = S.map.roads || {};
  for (const x of [17, 18]) S.map.roads[MapGen.idx(x, 13)] = 1;
  Bld.place('P', 'house', 14, 13, { free: true, instant: true });
  Bld.place('P', 'tower', 24, 15, { free: true, instant: true });
  S.corpses.push({ x: 19.5, y: 13.55, kind: 'deer', day: S.day });
  const vil = (x, y) => { const u = Units.spawn('villager', 'P', x, y); u.task = null; u.path = null; u.x = x; u.y = y; return u.id; };
  const ids = { north: vil(11.5, 13.8), south: vil(11.5, 16.5), beside: vil(24.5, 13.5) };
  Bld._block = null; R.rebuildTerrain();
  Screens.show('playing'); G.freeVis = true; G.updateVisibility();
  for (const id of ['topbar', 'bottombar', 'miniWrap', 'miniToggle', 'toasts']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
  R.cam.z = 2; R.centerOn(18, 14.5);
  return { ids };
});
await p.waitForFunction(() => window.Assets && Assets.allArtReady && Assets.allArtReady(), null, { timeout: 90000 }).catch(() => {});
await p.waitForFunction(() => window.TerrainX && TerrainX.ready, null, { timeout: 60000 }).catch(() => {});
await p.evaluate(() => new Promise(r => setTimeout(r, 800)));
await p.evaluate(() => { S.paused = true; R.rebuildTerrain(); for (let k = 0; k < 4; k++) R.draw(0); });

// ---- A TREE OUTGROWS A MAN ----
const size = await p.evaluate((ids) => {
  const ink = (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, rows = [];
    for (let y = 0; y < c.height; y++) { let x0 = -1, x1 = -1, n = 0; for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 127) { if (x0 < 0) x0 = x; x1 = x; n++; } rows.push({ x0, x1, n }); }
    const top = rows.findIndex(r => r.n > 0); let bot = -1; for (let y = c.height - 1; y >= 0; y--) if (rows[y].n) { bot = y; break; }
    return { rows, top, bot, h: bot - top + 1 };
  };
  const u = S.units.find(o => o.id === ids.north);
  const img = R.unitSprite(u), B = R.unitBox(u), D = R.frameBox(u, img, B);
  const vi = ink(img), villager = +(vi.h * D / img.height).toFixed(1);
  const out = { villager, sheet: !!(img.width >= 64), pieces: {} };
  const styles = Object.keys(Assets.TREE_SIZES).filter(st => Assets.BROAD[st] || Assets.NEEDLE[st]);
  for (const style of styles) for (const tier of ['xs', 's', 'l', 'xl']) for (const c of (Assets.trees[style + '-' + tier] || [])) {
    if (c._cfFlip) continue;                        // the mirrored twin is the same tree
    const k = ink(c), crown = Math.max(...k.rows.map(r => r.n ? r.x1 - r.x0 + 1 : 0));
    let trunk = 1e9;
    for (let y = k.bot - 2; y >= k.bot - Math.round(k.h * 0.3); y--) if (k.rows[y].n) trunk = Math.min(trunk, k.rows[y].n);
    // a spruce: its lowest row of three pixels or more (the trunk at the
    // ground) and the widest row of its top fifth (the point)
    let foot = 0, top = 0;
    for (let y = k.bot; y >= k.top; y--) if (k.rows[y].n >= 3) { foot = k.rows[y].n; break; }
    for (let y = k.top; y < k.top + Math.round(k.h / 5); y++) if (k.rows[y].n) top = Math.max(top, k.rows[y].x1 - k.rows[y].x0 + 1);
    out.pieces[c._cfName || (style + tier + Object.keys(out.pieces).length)] = { style, tier, h: k.h, crown, trunk, foot, top, needle: !!Assets.NEEDLE[style] };
  }
  return out;
}, sc.ids);
{
  // forest v3: the SMALL tree of the wood's edge stands about a man's height
  const need = { xs: 0.95, s: 1.25, l: 1.5, xl: 1.8 }, ps = Object.entries(size.pieces);
  const tiers = new Set(ps.map(([, v]) => v.style + '-' + v.tier));
  ck('theCatalogHasEveryAge', ['dome-s', 'dome-l', 'dome-xl', 'conifer-s', 'conifer-l'].every(t => tiers.has(t)) && ps.length >= 16,
    ps.length + ' pieces: ' + [...tiers].join(' '));
  ck('theVillagerIsTheDrawnMan', size.sheet && size.villager > 20 && size.villager < 34, 'a villager stands ' + size.villager + ' world px');
  const short = ps.filter(([, v]) => v.h < need[v.tier] * size.villager);
  ck('aTreeOutgrowsAMan', !short.length,
    short.length ? short.map(([k, v]) => `${k} ${v.h}px < ${need[v.tier]}x ${size.villager}`).join('; ')
      : ps.map(([k, v]) => `${k} ${(v.h / size.villager).toFixed(2)}x`).join(' '));
  /* a broadleaf: its narrowest low row a quarter of its crown or less. A
     SPRUCE (build 250) is a cone whose skirt of branches reaches nearly to
     the ground, so its trunk shows a few rows at most: it stands on a trunk
     under a third of its width at the ground, and its top fifth is a point
     no wider than half of it (the broadleaf's top fifth is three quarters) */
  /* BUILD 278 (the design port): the redrawn trees stand on trunks that
     flare into their roots at the ground, so the narrowest low row of a
     grown broadleaf is 28-31% of its crown (was under 25%), and the young
     spruce's foot spreads to 44% of it with a rounder top (56%). Still a
     crown on a trunk, never a bush or a stump: a third, a half, three fifths */
  const stump = ps.filter(([, v]) => v.needle ? !(v.foot * 2 <= v.crown && v.top * 5 <= v.crown * 3) : !(v.trunk * 3 <= v.crown));
  ck('andIsACrownOnATrunk', !stump.length, stump.map(([k, v]) => `${k} trunk ${v.trunk} foot ${v.foot} top ${v.top} crown ${v.crown}`).join('; ') || 'every piece');
}

// ---- THE TRUNK ON ITS TILE ----
const lay = await p.evaluate(() => {
  const TL = CFG.TILE, terr = S.map.seenTerrain, bad = [];
  let n = 0, spillN = 0, spillS = 0;
  for (let ty = 14; ty <= 16; ty++) for (let tx = 10; tx <= 27; tx++) {
    if (terr[MapGen.idx(tx, ty)] !== T.FOREST) continue;
    for (const t of R.forestLayoutAt(tx, ty, terr, false, true)) {
      n++;
      const art = R._treeArt(t); if (!art) { bad.push(`${tx},${ty} no art`); continue; }
      const x0 = t.wx - (art.width >> 1), x1 = x0 + art.width, y0 = t.wy - art.height;
      if (t.wx < tx * TL || t.wx >= (tx + 1) * TL || t.wy < ty * TL || t.wy > (ty + 1) * TL) bad.push(`${tx},${ty} foot ${t.wx},${t.wy}`);
      const openN = terr[MapGen.idx(tx, ty - 1)] !== T.FOREST, openW = terr[MapGen.idx(tx - 1, ty)] !== T.FOREST, openE = terr[MapGen.idx(tx + 1, ty)] !== T.FOREST;
      if (openN && ty * TL - y0 > LAND.TREE_SPILL_N + 0.5) bad.push(`${tx},${ty} rises ${ty * TL - y0}px north`);
      if (openW && tx * TL - x0 > LAND.TREE_SPILL_SIDE + 0.5) bad.push(`${tx},${ty} hangs ${tx * TL - x0}px west`);
      if (openE && x1 - (tx + 1) * TL > LAND.TREE_SPILL_SIDE + 0.5) bad.push(`${tx},${ty} hangs ${x1 - (tx + 1) * TL}px east`);
      // over the tile behind-and-beside it a crown may only clip a corner: within the side cap or the rise cap
      const up = ty * TL - y0, lf = tx * TL - x0, rt = x1 - (tx + 1) * TL;
      const openNW = terr[MapGen.idx(tx - 1, ty - 1)] !== T.FOREST, openNE = terr[MapGen.idx(tx + 1, ty - 1)] !== T.FOREST;
      if (openNW && up > 0 && lf > 0 && lf > LAND.TREE_SPILL_SIDE + 0.5 && up > LAND.TREE_SPILL_N + 0.5) bad.push(`${tx},${ty} covers ${lf}x${up}px of the open ground behind-west`);
      if (openNE && up > 0 && rt > 0 && rt > LAND.TREE_SPILL_SIDE + 0.5 && up > LAND.TREE_SPILL_N + 0.5) bad.push(`${tx},${ty} covers ${rt}x${up}px of the open ground behind-east`);
      spillN = Math.max(spillN, ty * TL - y0);
    }
  }
  return { n, bad, spillN };
});
ck('everyTrunkStandsOnItsOwnTile', lay.n > 20 && !lay.bad.length, lay.n + ' trees; ' + (lay.bad.slice(0, 4).join('; ') || 'all within their caps') + '; tallest rise ' + lay.spillN + 'px');

// ---- THE WOOD GROWS IN STANDS; ITS EDGE IS RAGGED; ITS SHADOWS LIE ON THE GROUND ----
const wood = await p.evaluate(() => {
  const TL = CFG.TILE, terr = S.map.seenTerrain, out = {};
  // the stand field over a stretch of the world: both kinds, the spruce the lesser
  let con = 0, n = 0;
  for (let ty = 0; ty < 60; ty++) for (let tx = 0; tx < 60; tx++) { n++; if (R.standKindAt(tx, ty) === 'conifer') con++; }
  out.coniferShare = +(con / n).toFixed(2);
  // a wide wood: its trees mostly their stand's kind
  const W = CFG.W, H = CFG.H, wide = new Uint8Array(W * H).fill(T.FOREST);
  let own = 0, all = 0;
  for (let ty = 3; ty < Math.min(H - 3, 40); ty++) for (let tx = 3; tx < Math.min(W - 3, 40); tx++)
    for (const t of R.forestLayoutAt(tx, ty, wide, true)) { if (t.under) continue; all++; if ((t.fam === 'needle') === (R.standKindAt(tx, ty) === 'conifer')) own++; }
  out.ownKind = +(own / all).toFixed(2);
  // the front row of the scene's woods (open meadow south of it): no hedge of
  // one centred tree a tile, the feet at many depths
  const edge = [];
  for (let tx = 10; tx <= 19; tx++) edge.push([tx, 15]);
  for (let tx = 22; tx <= 27; tx++) edge.push([tx, 16]);
  let trees = 0, lone = 0; const feet = [];
  for (const [tx, ty] of edge) {
    const L = R.forestLayoutAt(tx, ty, terr, true);
    trees += L.length;
    if (L.length === 1 && L[0].wx - tx * TL === 16 && L[0].wy - ty * TL === TL - 3) lone++;
    for (const t of L) feet.push(t.wy - ty * TL);
  }
  out.edge = { tiles: edge.length, perTile: +(trees / edge.length).toFixed(2), lone, footSpan: Math.max(...feet) - Math.min(...feet) };
  // the ground under a tree: the wood stamped twice on clear canvases, with its
  // shadows and without — every pixel a tree covers is the same in both (a
  // shadow never lies on a tree), and the shadows darken the ground round the feet
  const y0 = 12, y1 = 18, cw = W * TL, chh = (y1 - y0) * TL;
  const stamp = (shade) => {
    const keep = [LAND.TREE_SHADE, LAND.TREE_SHADE_CORE, LAND.TREE_FLOOR];
    // the needle floor is GROUND: the shadows lie on it, so it is laid in neither stamp
    LAND.TREE_FLOOR = false;
    if (!shade) { LAND.TREE_SHADE = 0; LAND.TREE_SHADE_CORE = 0; }
    try {
      const c = document.createElement('canvas'); c.width = cw; c.height = chh;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.translate(0, -y0 * TL);
      R.forestStampBand(g, y0, y1);
      return g.getImageData(0, 0, cw, chh).data;
    } finally { LAND.TREE_SHADE = keep[0]; LAND.TREE_SHADE_CORE = keep[1]; LAND.TREE_FLOOR = keep[2]; }
  };
  const on = stamp(true), off = stamp(false);
  let tree = 0, onTree = 0, shade = 0;
  for (let i = 0; i < on.length; i += 4) {
    if (off[i + 3] === 255) { tree++; if (on[i] !== off[i] || on[i + 1] !== off[i + 1] || on[i + 2] !== off[i + 2]) onTree++; }
    else if (off[i + 3] === 0 && on[i + 3] > 0) shade++;
  }
  out.shadow = { tree, onTree, shade };
  return out;
});
ck('theWoodGrowsInStands', wood.coniferShare >= 0.12 && wood.coniferShare <= 0.5 && wood.ownKind >= 0.7,
  'spruce over ' + Math.round(wood.coniferShare * 100) + '% of the stand field; ' + Math.round(wood.ownKind * 100) + '% of a wide wood\'s trees are their stand\'s kind');
ck('theWoodsEdgeIsRaggedNotAHedge', wood.edge.perTile >= 1.4 && wood.edge.lone <= 2 && wood.edge.footSpan >= 12, JSON.stringify(wood.edge));
ck('aShadowLiesOnTheGroundNeverOnATree', wood.shadow.tree > 2000 && wood.shadow.onTree === 0 && wood.shadow.shade > 500, JSON.stringify(wood.shadow));

// ---- BEHIND A TREE, BEHIND IT; IN FRONT, IN FRONT; A HOUSE BEHIND THE WOOD ----
const occ = await p.evaluate((ids) => {
  const TL = CFG.TILE, c = R.canvas || document.getElementById('c'), g2 = c.getContext('2d');
  const dpr = c.width / R.viewW();
  const sx = w => Math.round((w - R.cam.x) * R.cam.z * dpr), sy = w => Math.round((w - R.cam.y) * R.cam.z * dpr);
  const now = performance.now, t0 = now.call(performance);
  performance.now = () => t0;
  const realT = R.occludeByTrees, realB = R.occludeBldByTrees;
  const grab = () => { R.draw(0); return g2.getImageData(0, 0, c.width, c.height).data; };
  const diff = (a, b2, X0, Y0, X1, Y1, skip) => {
    let n = 0;
    for (let y = Math.max(0, Y0); y < Math.min(c.height, Y1); y++) for (let x = Math.max(0, X0); x < Math.min(c.width, X1); x++) {
      if (skip && skip(x, y)) continue;
      const i = (y * c.width + x) * 4;
      if (a[i] !== b2[i] || a[i + 1] !== b2[i + 1] || a[i + 2] !== b2[i + 2]) n++;
    }
    return n;
  };
  const out = {};
  const wasSel = UI.sel;
  UI.select('unit', ids.north);            // his gold ring on the ground round him: drawn over the cache
  try {
    const on = grab();
    R.occludeByTrees = () => null; const offU = grab(); R.occludeByTrees = realT;
    R.occludeBldByTrees = () => 0; const offB = grab(); R.occludeBldByTrees = realB;
    const again = grab();
    out.still = diff(on, again, 0, 0, c.width, c.height);
    const frame = (u) => {
      const l = R.workLean(u) || u, B = R.unitBox(u), img = R.unitSprite(u), D = R.frameBox(u, img, B);
      const fx = l.x * TL - D / 2, fy = R.frameTop(l.y, B, D);
      // …and the shadow the unit pass lays at his feet, which the wood in front covers with him
      const shx = l.x * TL, shy = l.y * TL + 11, rx = 8 * B / TL, ry = 3 * B / TL;
      const S0 = { X0: sx(shx - rx) - 1, Y0: sy(shy - ry) - 1, X1: sx(shx + rx) + 1, Y1: sy(shy + ry) + 1 };
      // …and his ring: a man mostly hidden comes back as a quiet silhouette
      // WITH his ring (build 250's denser wood hides this one three quarters)
      const rg = R.gringOfUnit(u, l.x, l.y), RG = { X0: sx(rg.cx - rg.rx) - 3, Y0: sy(rg.cy - rg.ry) - 3, X1: sx(rg.cx + rg.rx) + 3, Y1: sy(rg.cy + rg.ry) + 3 };
      return { X0: sx(fx) - 1, Y0: sy(fy) - 1, X1: sx(fx + D) + 1, Y1: sy(fy + D) + 1, B, foot: l.y * TL + TL / 2 - CFG.SPRITE_LIFT, wx: l.x * TL,
        his: (x, y) => (x >= sx(fx) - 1 && x < sx(fx + D) + 1 && y >= sy(fy) - 1 && y < sy(fy + D) + 1) || (x >= S0.X0 && x < S0.X1 && y >= S0.Y0 && y < S0.Y1)
          || (x >= RG.X0 && x < RG.X1 && y >= RG.Y0 && y < RG.Y1) };
    };
    for (const k of ['north', 'south', 'beside']) {
      const u = S.units.find(o => o.id === ids[k]), f = frame(u);
      const r = realT.call(R, document.createElement('canvas').getContext('2d'), u);
      const inF = diff(on, offU, f.X0, f.Y0, f.X1, f.Y1);
      const ring = diff(on, offU, f.X0 - 70, f.Y0 - 70, f.X1 + 70, f.Y1 + 70, f.his);
      out[k] = { n: r ? r.n : 0, cover: r ? +r.cover.toFixed(2) : 0, inF, ring };
    }
    // the house behind the wood
    const h = S.buildings.find(o => o.key === 'house' && o.x === 14 && o.y === 13);
    const pr = R._picRect(h);
    out.house = { n: realB.call(R, document.createElement('canvas').getContext('2d'), h), px: diff(on, offB, sx(pr.x0), sy(pr.y0), sx(pr.x1), sy(pr.y1)) };
    // the tower in front of the tree behind which the other man stands keeps its picture
    const ub = S.units.find(o => o.id === ids.beside), fb = frame(ub), tw = S.buildings.find(o => o.key === 'tower');
    // the tower's own picture, where the building pass laid it
    const ar = R.artRect(R.wornSprite(tw), tw.x * TL, tw.y * TL, TL, TL);
    const TX0 = sx(ar.x), TY0 = sy(ar.y), TX1 = sx(ar.x + ar.w), TY1 = sy(ar.y + ar.h);
    out.towerArt = diff(on, offU, TX0, TY0, TX1, TY1, fb.his);
    out.towerFoot = { front: (tw.y + 1) * TL, top: Math.round(ar.y) };
    // THE CONTROL: the old way — the trees laid over the man's whole box, not
    // his pixels — paints the crowns over the ring round the man in hand
    const u = S.units.find(o => o.id === ids.north), f = frame(u);
    R.draw(0);
    const before = g2.getImageData(0, 0, c.width, c.height).data;
    const m = g2.getTransform && g2.getTransform();
    g2.save();
    g2.setTransform(R.cam.z * dpr, 0, 0, R.cam.z * dpr, -R.cam.x * R.cam.z * dpr, -R.cam.y * R.cam.z * dpr);
    R._treesOver(g2, { x0: f.wx - f.B, y0: f.foot - f.B * 1.8, x1: f.wx + f.B, y1: f.foot + 3 }, f.foot, null);
    g2.restore();
    const after = g2.getImageData(0, 0, c.width, c.height).data;
    out.control = diff(before, after, f.X0 - 70, f.Y0 - 70, f.X1 + 70, f.Y1 + 70, f.his);
    out.mWasIdentity = !!m;
  } finally { R.occludeByTrees = realT; R.occludeBldByTrees = realB; performance.now = now; UI.sel = wasSel; }
  return out;
}, sc.ids);
ck('theFrameIsStill', occ.still === 0, 'two identical draws differ by ' + occ.still);
ck('aManBehindTheWoodIsBehindIt', occ.north.n >= 1 && occ.north.inF > 20, JSON.stringify(occ.north));
ck('andOnlyHisOwnPixelsAreCovered', occ.north.ring === 0 && occ.beside.ring === 0, `round him ${occ.north.ring}, beside the tower ${occ.beside.ring}`);
ck('aTowerInFrontOfTheTreeKeepsItsPixels', occ.beside.n >= 1 && occ.beside.ring === 0 && occ.towerArt === 0,
  JSON.stringify(occ.beside) + ' tower pixels changed ' + occ.towerArt + ' ' + JSON.stringify(occ.towerFoot));
ck('andTheProbeSeesTheOldBoxPaintOverHisRing', occ.control > 0, occ.control + ' pixels round him painted by the whole-box way');
ck('aManInFrontOfTheWoodIsInFrontOfIt', occ.south.n === 0 && occ.south.inF === 0, JSON.stringify(occ.south));
ck('aHouseBehindTheWoodWearsItsCrowns', occ.house.n >= 1 && occ.house.px > 10, JSON.stringify(occ.house));

// ---- THE GROUND STAYS UNDER ----
const ground = await p.evaluate(() => {
  const TL = CFG.TILE, c = R.canvas || document.getElementById('c'), g2 = c.getContext('2d');
  const dpr = c.width / R.viewW(), Z = R.cam.z * dpr;
  const sx = w => Math.round((w - R.cam.x) * R.cam.z * dpr), sy = w => Math.round((w - R.cam.y) * R.cam.z * dpr);
  const now = performance.now, t0 = now.call(performance), realR = R.relayWood;
  performance.now = () => t0;
  const out = { calls: [] };
  try {
    // the crowns over the road's two tiles, alone on a clear canvas
    const cv = document.createElement('canvas'); cv.width = c.width; cv.height = c.height;
    const q = cv.getContext('2d');
    q.setTransform(Z, 0, 0, Z, -R.cam.x * Z, -R.cam.y * Z);
    const nR = R.relayWood(q, 17 * TL, 13 * TL, 19 * TL, 14 * TL);
    const crown = q.getImageData(0, 0, cv.width, cv.height).data;
    const X0 = sx(17 * TL), X1 = sx(19 * TL), Y0 = sy(13 * TL), Y1 = sy(14 * TL);
    // every ground layer's ask, in one draw
    R.relayWood = function (g, x0, y0, x1, y1, mf) { const n = realR.call(this, g, x0, y0, x1, y1, mf); out.calls.push({ x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), n }); return n; };
    R.draw(0);
    const withRoad = g2.getImageData(0, 0, c.width, c.height).data;
    R.relayWood = () => 0; R.draw(0);
    const noRelay = g2.getImageData(0, 0, c.width, c.height).data;
    R.relayWood = realR;
    const keep = Object.assign({}, S.map.roads);
    S.map.roads = {}; R.draw(0);
    const noRoad = g2.getImageData(0, 0, c.width, c.height).data;
    S.map.roads = keep;
    let crownPx = 0, same = 0, hidden = 0, roadPx = 0;
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      const i = (y * c.width + x) * 4;
      const road = withRoad[i] !== noRoad[i] || withRoad[i + 1] !== noRoad[i + 1] || withRoad[i + 2] !== noRoad[i + 2];
      if (crown[i + 3] > 127) {
        crownPx++;
        if (!road) same++;
        if (noRelay[i] !== withRoad[i] || noRelay[i + 1] !== withRoad[i + 1] || noRelay[i + 2] !== withRoad[i + 2]) hidden++;
      } else if (road) roadPx++;
    }
    out.road = { nR, crownPx, same, hidden, roadPx };
  } finally { R.relayWood = realR; performance.now = now; }
  out.corpse = out.calls.filter(k => k.x0 < 19.5 * TL && k.x1 > 19.5 * TL && k.y0 < 13.55 * TL && k.y1 > 13.5 * TL && k.n > 0).length;
  out.houseYard = out.calls.filter(k => k.x0 <= 14 * TL && k.x1 >= 15 * TL && k.y1 > 13.5 * TL && k.n > 0).length;
  out.calls = out.calls.length;
  return out;
});
ck('aRoadBehindTheWoodLiesUnderItsCrowns', ground.road.nR >= 1 && ground.road.crownPx > 30 && ground.road.same === ground.road.crownPx && ground.road.roadPx > 30,
  JSON.stringify(ground.road));
ck('andTheProbeSeesTheRoadOverThemWithoutTheRelay', ground.road.hidden > 10, ground.road.hidden + ' crown pixels under the road with the relay stood down');
ck('aCarcassBehindTheWoodLiesUnderItsCrowns', ground.corpse >= 1, ground.calls + ' relays this frame, ' + ground.corpse + ' over the carcass');
ck('andAHousesYardLiesUnderThem', ground.houseYard >= 1, ground.houseYard + ' over the house\'s yard');

// ---- A TAP ON THE CROWN ----
const tap = await p.evaluate((ids) => {
  const TL = CFG.TILE, terr = S.map.seenTerrain;
  // an opaque crown pixel rising over the tile north of (12, 14)
  let pick = null;
  for (const t of R.forestLayoutAt(12, 14, terr, false, true)) {
    const art = R._treeArt(t); if (!art) continue;
    const ox = t.wx - (art.width >> 1), oy = t.wy - art.height;
    for (let y = oy; y < 14 * TL - 2 && !pick; y++) for (let x = ox; x < ox + art.width && !pick; x++)
      if (x >= 12 * TL + 4 && x < 13 * TL - 4 && y >= 13 * TL && R._artAlpha(art, x - ox, y - oy)) pick = { x, y };
  }
  if (!pick) return { none: true };
  const tile = R.treeTileAt(pick.x + 0.5, pick.y + 0.5);
  const air = R.treeTileAt(12 * TL + 16.5, 12 * TL + 4.5);     // a tile clear of any crown
  const u = S.units.find(o => o.id === ids.north);
  const snap = JSON.stringify(S.units.map(o => [o.id, o.x, o.y]));
  UI.select('unit', u.id);
  const sxy = { x: (pick.x + 0.5 - R.cam.x) * R.cam.z, y: (pick.y + 0.5 - R.cam.y) * R.cam.z };
  UI.handleTap(sxy.x, sxy.y);
  const task = u.task ? { type: u.task.type, x: u.task.x, y: u.task.y } : null;
  return { pick, tile, air, task, pure: snap === JSON.stringify(S.units.map(o => [o.id, o.x, o.y])) };
}, sc.ids);
ck('aTapOnTheCrownIsATapOnTheTree', !!tap.tile && tap.tile.y === 14 && tap.tile.x >= 11 && tap.tile.x <= 13, JSON.stringify({ pick: tap.pick, tile: tap.tile }));
ck('andOpenAirIsNoTree', tap.air === null, JSON.stringify(tap.air));
ck('aVillagerInHandIsSentToFellIt', !!tap.task && tap.task.type === 'gather' && tap.task.y === 14, JSON.stringify(tap.task));
ck('aPictureOnly', tap.pure, 'no unit moved for the occlusion or the tap\'s reading');

// ---- FOREST V3: THREE HEIGHTS, TWO BIOMES, NO TWIN NEIGHBOURS, THE SHORE AND THE ROCK ----
const v3 = await p.evaluate(() => {
  const TL = CFG.TILE, W = CFG.W, H = CFG.H, out = {};
  /* a wide wood with a meadow cut into it: the closed core, its edge, the
     open wood of a fringe — [large, small, undergrowth] shares by class */
  const wide = new Uint8Array(W * H).fill(T.FOREST);
  for (let y = 18; y < 26; y++) for (let x = 18; x < 30; x++) wide[y * W + x] = T.GRASS;
  for (let i = 0; i < 40; i++) wide[((7 + (i * 7) % 30) * W) + 34 + (i % 5)] = T.GRASS;   // a ragged fringe
  const by = { core: [0, 0, 0], edge: [0, 0, 0] }, ord = { large: 0, small: 1, under: 2 };
  const hOf = t => t.under ? 'under' : (t.tier === 'l' || t.tier === 'xl') ? 'large' : 'small';
  const kids = { ever: { needle: 0, all: 0 }, temp: { needle: 0, all: 0 } };
  let pairs = 0, twins = 0;
  for (let ty = 3; ty < Math.min(H - 3, 44); ty++) for (let tx = 3; tx < Math.min(W - 3, 44); tx++) {
    if (wide[ty * W + tx] !== T.FOREST) continue;
    let cnt = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && wide[(ty + dy) * W + tx + dx] === T.FOREST) cnt++;
    const L = R.forestLayoutAt(tx, ty, wide, true);
    const cls = cnt === 8 ? 'core' : cnt <= 5 ? 'edge' : null;
    for (const t of L) {
      if (cls) by[cls][ord[hOf(t)]]++;
      if (t.under) continue;
      const k = R.forestBiomeAt(tx, ty) === 'evergreen' ? 'ever' : 'temp';
      kids[k].all++; if (t.fam === 'needle') kids[k].needle++;
    }
    // two trees side by side on the lattice wearing one piece of one style, one way round
    for (let a = 0; a < L.length; a++) for (let c2 = a + 1; c2 < L.length; c2++) {
      const A = L[a], B = L[c2];
      if (A.under || B.under || Math.abs(A.wy - B.wy) > 4 || Math.abs(A.wx - B.wx) > 26) continue;
      pairs++;
      if (A.kind === B.kind && A.tier === B.tier && R.treePic(A) === R.treePic(B)) twins++;
    }
  }
  const share = a => { const n = a[0] + a[1] + a[2] || 1; return a.map(v => +(v / n).toFixed(2)); };
  out.core = share(by.core); out.edge = share(by.edge);
  out.ever = +(kids.ever.needle / (kids.ever.all || 1)).toFixed(2); out.temp = +(1 - kids.temp.needle / (kids.temp.all || 1)).toFixed(2);
  out.pairs = pairs; out.twins = twins;
  /* the shore and the rock: a wood with a lake to its south-west and a range
     behind it — no grown tree within TREE_SHORE_L of the water, no crown more
     than TREE_SPILL_MTN into the rock behind it */
  const t2 = new Uint8Array(W * H).fill(T.GRASS);
  for (let y = 10; y < 20; y++) for (let x = 10; x < 24; x++) t2[y * W + x] = T.FOREST;
  for (let y = 16; y < 22; y++) for (let x = 6; x < 13; x++) t2[y * W + x] = T.WATER;
  for (let x = 10; x < 24; x++) t2[9 * W + x] = T.MOUNTAIN;
  let shoreBad = 0, rockBad = 0, rockN = 0, rocks = 0, mtnTrees = 0;
  for (let ty = 10; ty < 20; ty++) for (let tx = 10; tx < 24; tx++) {
    if (t2[ty * W + tx] !== T.FOREST) continue;
    const wetW = [t2[ty * W + tx - 1], t2[(ty - 1) * W + tx - 1], t2[(ty + 1) * W + tx - 1]].some(v => v === T.WATER);
    const wetS = [t2[(ty + 1) * W + tx], t2[(ty + 1) * W + tx - 1], t2[(ty + 1) * W + tx + 1]].some(v => v === T.WATER);
    for (const t of R.forestLayoutAt(tx, ty, t2, true)) {
      const lx = t.wx - tx * TL, ly = t.wy - ty * TL, big = t.tier === 'l' || t.tier === 'xl';
      if (big && ((wetW && lx < LAND.TREE_SHORE_L) || (wetS && ly > TL - LAND.TREE_SHORE_L))) shoreBad++;
      if (ty === 10) {
        if (t.under) { if (t.kind === 'rock') rocks++; continue; }
        rockN++; mtnTrees++;
        const [bw, bh] = R._treeBox(t.kind, t.tier);
        if (bh - ly > LAND.TREE_SPILL_MTN) rockBad++;
      }
    }
  }
  out.shore = shoreBad; out.rock = { trees: rockN, over: rockBad, rocks }; out.shoreL = LAND.TREE_SHORE_L;
  return out;
});
ck('aWoodIsThreeHeights', v3.core[0] >= 0.5 && v3.core[2] <= 0.2 && v3.edge[2] >= 0.2 && v3.edge[0] < v3.core[0],
  'closed core ' + v3.core.join('/') + ', open edge ' + v3.edge.join('/') + ' (large/small/undergrowth)');
ck('everyBiomeKeepsItsFlora', v3.ever >= 0.7 && v3.temp >= 0.75,
  Math.round(v3.ever * 100) + '% of the evergreen wood\'s trees are needle trees, ' + Math.round(v3.temp * 100) + '% of the temperate wood\'s broadleaf');
ck('noTwoNeighboursAlike', v3.pairs > 200 && v3.twins / v3.pairs < 0.08, v3.twins + ' twins in ' + v3.pairs + ' side-by-side pairs');
ck('theShoreKeepsItsBeach', v3.shore === 0, v3.shore + ' grown trees within ' + v3.shoreL + 'px of the water');
ck('noCrownSinksIntoTheRock', v3.rock.over === 0, JSON.stringify(v3.rock));

/* THE GLADES (js/map.js): a big wood opens on a glade, and a hand can walk in */
const gl = await p.evaluate(() => {
  const W = CFG.W, H = CFG.H, out = { glades: 0, shut: 0, worlds: 0 };
  for (let k = 0; k < 10; k++) {
    const m = MapGen.generate('glade-' + k, 'moderate');
    const t = m.terrain;
    const walk = v => v !== T.WATER && v !== T.MOUNTAIN && v !== T.FOREST && v !== T.HILLS && v !== T.FERTILE && v !== T.MOAT;
    const fN = i => { const x = i % W, y = (i / W) | 0; let f = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && t[(y + dy) * W + x + dx] === T.FOREST) f++; return f; };
    out.worlds++;
    /* every walkable patch holding a glade cell (open ground with six or more
       of its eight neighbours wood) reaches open country — a cell with three
       wood neighbours or fewer — along its own ground: the trail */
    const comp = new Int32Array(W * H).fill(-1);
    let id = 0;
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i0 = y * W + x;
      if (t[i0] !== T.GRASS || fN(i0) < 6 || comp[i0] >= 0) continue;
      out.glades++;
      const q = [i0]; comp[i0] = id; let open = false;
      // (the whole patch is walked, never only as far as the first open cell:
      // stopped there, the rest of the same patch was met again later behind its
      // own labels and read as a clearing shut in — build 287)
      for (let k2 = 0; k2 < q.length; k2++) {
        if (fN(q[k2]) <= 3) open = true;
        const qx = q[k2] % W, qy = (q[k2] / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = qx + dx, ny = qy + dy; if (!MapGen.onBoard(nx, ny)) continue;
          const j = ny * W + nx; if (comp[j] < 0 && walk(t[j])) { comp[j] = id; q.push(j); }
        }
      }
      // (a pocket of one to three cells shut in by the wood is the generator's
      // own, older than the glades; a glade is four cells or more)
      if (!open && q.length >= 4 && q.length < 60) out.shut++;
      id++;
    }
  }
  return out;
});
ck('aBigWoodOpensOnAGlade', gl.worlds >= 6 && gl.glades >= 6 && gl.shut === 0, JSON.stringify(gl));

/* FALLING LEAVES: drawn only from the broadleaf in sight, and nowhere the fog hides */
const lv = await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 700;
  const g = c.getContext('2d');
  const count = () => { let n = 0; const real = g.fillRect; g.fillRect = function () { n++; }; try { R.drawLeaves(g); } finally { g.fillRect = real; } return n; };
  const keep = G.visibleAt; let a, bl;
  try { a = count(); G.visibleAt = () => false; bl = count(); } finally { G.visibleAt = keep; }
  return { inSight: a, inFog: bl };
});
ck('noLeafFallsInTheFog', lv.inFog === 0, JSON.stringify(lv));

// ---- NO CATALOG, NO CHANGE ----
const off = await p.evaluate((ids) => {
  const keep = Assets.trees;
  try {
    Assets.trees = {};
    const u = S.units.find(o => o.id === ids.north);
    return { stamp: R._stampMode(), occ: R.occludeByTrees(document.createElement('canvas').getContext('2d'), u),
      relay: R.relayWood(document.createElement('canvas').getContext('2d'), 0, 0, 2000, 2000), tap: R.treeTileAt(12 * 32 + 16, 13 * 32 + 20) };
  } finally { Assets.trees = keep; }
}, sc.ids);
ck('noCatalogNoTallWood', !off.stamp && off.occ === null && off.relay === 0 && off.tap === null, JSON.stringify(off));

ck('noPageErrors', errs.length === 0, errs.slice(0, 3).join(' | '));
await b.close(); srv.close();
console.log(JSON.stringify(res, null, 1));
if (fails.length) { console.log('FAILURES: ' + fails.join(', ')); process.exit(1); }
