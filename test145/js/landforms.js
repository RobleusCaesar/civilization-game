/* THE LANDFORMS (tests/landforms.mjs; CLAUDE.md "THE LANDFORMS") — wild ground
   that takes up room and gives nothing: a reed marsh, a cotton-grass bog, a
   limestone pavement, a sinkhole. (Operator: "come up with other land
   formations that use up space, but are not mineable resources"; then, on the
   ten studies: "Use 1, 3, 4, and 5 … the art around them needs to match,
   they're biome dependent … Make sure the water additions look real … create
   several variations so they don't always look identical".)

   THE LAND DECIDES WHICH. Every world already wears one of five real
   landscapes (MapGen.REGIONS), and each has only what grows there: reeds by a
   lake or on the puszta, moss bogs in the Carpathian foothills, bare limestone
   and sinkholes in karst and garrigue country.

   THIS FILE IS THE RULES: what each is, where it may lie (`lay`, the last pass
   of MapGen.generate, on a stream of its own), the words for it, and the plain
   picture the classic painters draw. THE PICTURE is the terrain core's (lf* in
   tools/terrain-core.src.js): its pools are water to the painter — depth, bed,
   a shore, the moving ripples — while the rules know them only as ground
   nobody crosses. Nothing here is saved: a tile says what it is, and how it
   looks is read off the tiles and the seed. */
const Landforms = window.Landforms = {
  MARSH: T.MARSH, BOG: T.BOG, PAVE: T.PAVE, SINK: T.SINK,
  NAMES: ['', 'marsh', 'bog', 'pave', 'sink'],
  // how many different faces each kind has (the core paints them: lfWet, lfPaint)
  FACES: { marsh: 4, bog: 4, pave: 4, sink: 3 },
  kindOf(t) { return t === T.MARSH ? 1 : t === T.BOG ? 2 : t === T.PAVE ? 3 : t === T.SINK ? 4 : 0; },
  WORDS: {
    [T.MARSH]: { title: 'Reed marsh', sub: 'Too wet to cross. Go round.', build: 'Too wet to build on: a reed marsh', was: 'Reeds stand in deep mud and still water. Nobody walks here and no boat floats here.' },
    [T.BOG]: { title: 'Peat bog', sub: 'Too soft to cross. Go round.', build: 'Too soft to build on: a peat bog', was: 'Moss and cotton grass over black water. It looks like ground, and it is not.' },
    [T.PAVE]: { title: 'Limestone pavement', sub: 'You can cross it, but not build on it', build: 'Bare rock: nothing can be built on a limestone pavement', was: 'Rain cut these slabs apart over thousands of years. You can walk across, but no post will stand in it.' },
    [T.SINK]: { title: 'Sinkhole', sub: 'No way across', build: 'Nothing can be built over a sinkhole', was: 'The roof of a cave fell in and the water below came up to meet the sky.' },
  },
  on() { return !(typeof CFG !== 'undefined' && CFG.LANDFORMS && CFG.LANDFORMS.ON === false); },

  /* WHAT EACH LANDSCAPE HOLDS, in the order they are laid until the world's
     share is used. A kind that finds no true place for itself is passed over,
     never forced: a dry valley simply has fewer.
       karst       bare limestone and collapsed caves; reeds only at a lake
       med         limestone on the dry islands, reeds at a lagoon's edge
       carpathian  peat bogs among the spruce, reeds round the mountain lakes
       steppe      the great reed marshes, by the rivers and out on the plain
       tuscan      the Maremma's marshes, and the odd drowned sinkhole */
  MENU: {
    karst: ['pave', 'sink', 'pave', 'pave', 'marsh', 'pave', 'sink', 'pave'],
    med: ['pave', 'marsh', 'sink', 'pave', 'marsh', 'pave'],
    carpathian: ['bog', 'marsh', 'bog', 'bog', 'marsh', 'bog'],
    steppe: ['marsh', 'marsh', 'marsh', 'marsh', 'marsh'],
    tuscan: ['marsh', 'sink', 'marsh', 'marsh', 'marsh'],
  },
  // tiles, least and most; a big board's grow a little with it
  SIZE: { marsh: [9, 19], bog: [8, 17], pave: [9, 20], sink: [8, 14] },

  /* THE LAST PASS OF A NEW WORLD. It takes only open grass, draws nothing from
     the world's own roll, and keeps clear of everything the game needs: the
     halls, a camp's yard, the gold, every wood, stone and bush, the ramps and
     the ground a mountain hides. What blocks may never cut walkable ground in
     two, nor shut a tile of it in. Returns what it laid, for the tests. */
  lay(t, elev, W, H, o) {
    const laid = [];
    if (!this.on()) return laid;
    const C = CFG.LANDFORMS || {}, N = W * H, region = o.region, menu = this.MENU[region];
    if (!menu) return laid;
    const rnd = mulberry32(hashSeed(String(o.seed) + '::landforms'));
    const wet = v => v === T.WATER || v === T.MOAT;
    const walk = v => v === T.GRASS || v === T.PAVE || v === T.STUMPS || v === T.BARREN || v === T.PEBBLES || v === T.RUIN || v === T.CAMP || v === T.GOLDORE || v === T.RAMP;
    // how far each tile lies from the nearest of a kind, in king's moves
    const far = pred => {
      const d = new Int16Array(N).fill(999), q = [];
      for (let i = 0; i < N; i++) if (pred(t[i], i)) { d[i] = 0; q.push(i); }
      for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); } } }
      return d;
    };
    // a puddle is no lake: reeds want a body of water of some size
    const lake = new Uint8Array(N);
    { const seen = new Uint8Array(N);
      for (let s = 0; s < N; s++) { if (seen[s] || !wet(t[s])) continue; const q = [s]; seen[s] = 1;
        for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W; for (const j of [i - W, i + W, x ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) if (j >= 0 && j < N && !seen[j] && wet(t[j])) { seen[j] = 1; q.push(j); } }
        if (q.length >= 5) for (const i of q) lake[i] = 1; } }
    const dLake = far((v, i) => lake[i]), dWet = far(wet), dRock = far(v => v === T.MOUNTAIN || v === T.CLIFF), dWood = far(v => v === T.FOREST),
      dGood = far(v => v === T.HILLS || v === T.FERTILE || v === T.GOLDORE), dEdge = far(v => v === T.CLIFF || v === T.RAMP || v === T.MOUNTAIN);
    const halls = [o.player, o.ai].filter(Boolean), camps = o.camps || [];
    const mine = new Int16Array(N).fill(99);                    // king's moves to a landform already laid
    const flat = i => { if (!elev) return true; const e = elev[i]; for (const j of [i - W - 1, i - W, i - W + 1, i - 1, i + 1, i + W - 1, i + W, i + W + 1]) if (elev[j] !== e) return false; return true; };
    const HALL = Math.min(C.HALL || 10, W / 4.6),  FREE = { marsh: [0, 2], bog: [3, 2], pave: [2, 2], sink: [3, 2] };   // [from water, from a wood]
    const ok = (i, k) => {
      const x = i % W, y = (i / W) | 0;
      if (t[i] !== T.GRASS || x < 2 || y < 2 || x > W - 3 || y > H - 3 || mine[i] < 4) return false;
      if (dGood[i] < 2 || dEdge[i] < 2 || dWood[i] < FREE[k][1] || dWet[i] < FREE[k][0]) return false;
      if (k === 'marsh' && elev && elev[i]) return false;        // water lies low
      for (const h of halls) if (Math.hypot(x - h.x, y - h.y) < (k === 'pave' ? HALL - 1.5 : HALL)) return false;
      // where the sea parts the tribes, the shores near a hall are its harbour
      if (o.seaStarts && k === 'marsh') for (const h of halls) if (Math.hypot(x - h.x, y - h.y) < HALL + 4) return false;
      for (const c of camps) if (Math.max(Math.abs(x - c.x), Math.abs(y - c.y)) < 5) return false;
      if (MapGen.mtnShadow(x, y, t)) return false;
      return flat(i);
    };
    // how much a kind likes a tile
    const like = (i, k) => {
      if (k === 'marsh') return dLake[i] <= 1 ? 3 : dLake[i] <= 2 ? 2 : region === 'steppe' ? 0.6 : dLake[i] <= 4 && region === 'tuscan' ? 0.3 : -9;
      if (k === 'bog') return (dWood[i] <= 3 ? 1.6 : 0) + (dRock[i] <= 7 ? 1 : 0) + (elev && elev[i] ? 0.6 : 0) + (dWet[i] <= 8 ? 0.2 : 0);
      if (k === 'pave') return (dRock[i] <= 5 ? 1.8 : dRock[i] <= 9 ? 0.8 : 0) + (elev && elev[i] ? 0.8 : 0) + (dWet[i] > 4 ? 0.4 : 0);
      return (dRock[i] <= 8 ? 0.8 : 0) + (dWood[i] <= 4 ? 0.3 : 0) + 0.5;
    };
    const cross = [-1, 1, -W, W], ring = [-W - 1, -W, -W + 1, 1, W + 1, W, W - 1, -1];
    // which piece of walkable ground each tile belongs to
    const pieces = () => { const lab = new Int32Array(N).fill(-1); let n = 0;
      for (let s = 0; s < N; s++) { const sx = s % W, sy = (s / W) | 0; if (lab[s] >= 0 || !walk(t[s]) || sx < 1 || sy < 1 || sx > W - 2 || sy > H - 2) continue; const q = [s]; lab[s] = n;
        for (let h = 0; h < q.length; h++) for (const d of cross) { const j = q[h] + d, x = j % W, y = (j / W) | 0; if (lab[j] < 0 && walk(t[j]) && x > 0 && y > 0 && x < W - 1 && y < H - 1) { lab[j] = n; q.push(j); } }
        n++; }
      return lab; };
    const grow = (s, k, want, tight) => {
      const cells = [s], has = new Set(cells), edge = new Map();
      const add = i => { for (const d of cross) { const j = i + d; if (!has.has(j) && !edge.has(j) && ok(j, k)) edge.set(j, rnd()); } };
      add(s);
      while (cells.length < want && edge.size) {
        let best = -1e9, pick = -1;
        for (const [j, r] of edge) {
          let nb = 0; for (const d of ring) if (has.has(j + d)) nb++;
          const v = nb * tight + r * 2.2 + like(j, k) * (k === 'marsh' ? 0.8 : 0.35);
          if (v > best) { best = v; pick = j; }
        }
        edge.delete(pick); has.add(pick); cells.push(pick); add(pick);
      }
      // no hole and no notch a man could stand in and nowhere go
      for (let pass = 0; pass < 3; pass++) for (const i of cells.slice()) for (const d of cross) { const j = i + d; if (has.has(j) || !ok(j, k)) continue; let nb = 0; for (const e of cross) if (has.has(j + e)) nb++; if (nb >= 3) { has.add(j); cells.push(j); } }
      return cells;
    };
    // a sinkhole is a hole: round, wider than it is deep, never a sprawl
    const hole = (s, k) => {
      const sh = [[[1, 3], [0, 5], [1, 3]], [[1, 2], [0, 4], [0, 4], [1, 2]], [[1, 3], [0, 4], [0, 3]], [[1, 4], [0, 6], [1, 4]], [[1, 3], [0, 5], [0, 5], [1, 3]], [[1, 3], [0, 5], [1, 4]]][(rnd() * 6) | 0], flip = rnd() < 0.5, wd = Math.max(...sh.map(r => r[0] + r[1])), cells = [];
      const cx = (s % W) - (wd >> 1), cy = ((s / W) | 0) - 1;
      for (let y = 0; y < sh.length; y++) for (let x = 0; x < sh[y][1]; x++) { const X = cx + (flip ? wd - 1 - sh[y][0] - x : sh[y][0] + x), Y = cy + y, i = Y * W + X; if (X < 1 || Y < 1 || X > W - 2 || Y > H - 2 || !ok(i, k)) return null; cells.push(i); }
      return cells;
    };
    let land = 0; for (let i = 0; i < N; i++) if (!wet(t[i]) && t[i] !== T.MOUNTAIN) land++;
    const budget = land * (C.SHARE || 0.04), many = Math.max(1, Math.sqrt(N / 1444));
    let used = 0, lab = pieces(), sinks = 0, misses = 0;
    const offset = 0;
    for (let turn = offset; turn < menu.length * 3 && used < budget && misses < menu.length; turn++) {
      const k = menu[turn % menu.length], v = T[k.toUpperCase()], sz = this.SIZE[k];
      if (k === 'sink' && sinks >= (region === 'karst' ? 2 : 1)) continue;
      let best = null, bestV = -1e9;
      for (let tries = 0; tries < 160; tries++) {
        const s = (2 + (rnd() * (W - 4) | 0)) + (2 + (rnd() * (H - 4) | 0)) * W;
        const w = ok(s, k) ? like(s, k) : -9;
        if (w < 0) continue;
        const want = Math.min(26, Math.round((sz[0] + rnd() * (sz[1] - sz[0])) * (k === 'sink' ? 1 : 0.75 + many * 0.25)));
        const cells = k === 'sink' ? hole(s, k) : grow(s, k, want, (k === 'pave' ? 1.1 : 0.85) + rnd() * 1.1);
        if (!cells || cells.length < (k === 'sink' ? 7 : 6)) continue;
        let score = 0; for (const i of cells) score += like(i, k); score = score / cells.length + Math.min(1, cells.length / want) * 1.5 + rnd() * 0.8;
        if (score > bestV) { bestV = score; best = cells; }
      }
      if (!best) { misses++; continue; }
      if (v !== T.PAVE) {
        // the way round stays whole: every tile that touched it still belongs together
        for (const i of best) t[i] = v;
        const now = pieces(), was = new Map(); let cut = false;
        for (const i of best) for (const d of ring) { const j = i + d; if (now[j] < 0) continue; const a = lab[j]; if (was.has(a) && was.get(a) !== now[j]) cut = true; was.set(a, now[j]); }
        if (cut) { for (const i of best) t[i] = T.GRASS; misses++; continue; }
        lab = now;
      } else for (const i of best) t[i] = v;
      misses = 0; used += best.length; if (k === 'sink') sinks++;
      if (o.stock) for (const i of best) o.stock[i] = 0;
      for (const i of best) { const x = i % W, y = (i / W) | 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const d = Math.max(Math.abs(dx), Math.abs(dy)), j = Y * W + X; if (d < mine[j]) mine[j] = d; } }
      laid.push({ kind: k, n: best.length, x: best[0] % W, y: (best[0] / W) | 0 });
    }
    return laid;
  },

  /* WHAT THE PAINTER NEEDS TO KNOW (js/terrain.js hands it to the terrain core):
     each landform as one thing — its kind, its face, its box — and which one a
     tile belongs to (`O`) or stands beside (`I`). The faces are dealt in turn
     from a start the seed picks, so two marshes in one world never match while
     there is another face to wear. */
  TINT: {
    karst: { reed: ['#2b4630', '#3e5c38', '#587544', '#7c8f57', '#a3a973'], plume: '#b9a680', shal: [96, 128, 98], deep: [16, 52, 56], stone: 'geoA' },
    med: { reed: ['#2f4a34', '#46623f', '#63794b', '#86925c', '#aaae78'], plume: '#cdbb98', shal: [104, 138, 112], deep: [16, 58, 64], stone: 'geoB' },
    carpathian: { reed: ['#21432b', '#2f5a33', '#43733b', '#618c47', '#89a55c'], plume: '#a58d62', shal: [84, 116, 84], deep: [14, 46, 50], stone: 'geoA' },
    steppe: { reed: ['#4a4a24', '#6a6530', '#8d8340', '#b3a458', '#d2c47c'], plume: '#d3bf96', shal: [128, 126, 84], deep: [30, 56, 52], stone: 'geoA' },
    tuscan: { reed: ['#33491f', '#4a6128', '#677a33', '#8c9445', '#b3ae62'], plume: '#bfa878', shal: [108, 124, 80], deep: [22, 52, 50], stone: 'geoA' },
    v4: { reed: ['#2c4a22', '#3a5e28', '#4c7430', '#64893a', '#86a24c'], plume: '#a8946a', shal: [92, 122, 84], deep: [18, 50, 54], stone: null },
  },
  world(terr, W, H, seed, region) {
    const N = W * H, O = new Uint8Array(N), inst = [null], count = {}, start = {};
    for (let s = 0; s < N; s++) {
      const kind = this.kindOf(terr[s]); if (!kind || O[s]) continue;
      if (inst.length > 250) break;
      const id = inst.length, q = [s], v = terr[s]; O[s] = id; let x0 = W, y0 = H, x1 = 0, y1 = 0, sx = 0, sy = 0;
      for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); sx += x + 0.5; sy += y + 0.5;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (!O[j] && terr[j] === v) { O[j] = id; q.push(j); } } }
      const hs = hashSeed(seed + '|' + s), key = this.NAMES[kind], F = this.FACES[key];
      if (start[key] == null) start[key] = hashSeed(seed + '|' + key) % F;
      count[key] = (count[key] || 0) + 1;
      inst.push({ k: kind, f: (start[key] + count[key] - 1) % F, h: (hs % 9973) / 9973, x0, y0, x1, y1, cx: sx / q.length, cy: sy / q.length, n: q.length });
    }
    if (inst.length === 1) return null;
    const I = Uint8Array.from(O);
    for (let i = 0; i < N; i++) if (O[i]) { const x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (!I[j]) I[j] = O[i]; } }
    return { O, I, inst, region: this.TINT[region] ? region : 'v4', tint: this.TINT[region] || this.TINT.v4 };
  },

  /* THE STAND-IN, for the classic painters alone (no worker, ?terrain=classic): plain,
     but never an invisible wall. Box-exact, no roll, two pixels a cell. */
  classic(g, x, y, t, at) {
    const TL = CFG.TILE, k = this.kindOf(t), n = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const vn = (u, v, c) => { const a = Math.floor(u), b = Math.floor(v), f = u - a, e = v - b, p = f * f * (3 - 2 * f), q = e * e * (3 - 2 * e); return (n(a, b, c) * (1 - p) + n(a + 1, b, c) * p) * (1 - q) + (n(a, b + 1, c) * (1 - p) + n(a + 1, b + 1, c) * p) * q; };
    const same = (dx, dy) => at(x + dx, y + dy) === t;
    for (let j = 0; j < TL; j += 2) for (let i = 0; i < TL; i += 2) {
      const u = x + (i + 1) / TL, v = y + (j + 1) / TL, l = same(-1, 0) ? 9 : i / TL, r = same(1, 0) ? 9 : 1 - i / TL, a = same(0, -1) ? 9 : j / TL, b = same(0, 1) ? 9 : 1 - j / TL;
      const d = Math.min(l, r, a, b, Math.hypot(l, a) - (same(-1, -1) ? 0 : 0.1)) + (vn(u * 3, v * 3, 5) - 0.5) * 0.22; if (d < 0.06) continue;
      const m = vn(u * 1.3, v * 1.3, k), f = n((x * TL + i) >> 1, (y * TL + j) >> 1, 9); let c;
      if (k === 1) c = d > 0.3 && m > 0.42 ? (m > 0.6 ? '#1f4a4c' : '#33615a') : f > 0.72 ? '#7f8f45' : f > 0.4 ? '#4d6a30' : '#33481f';
      else if (k === 2) c = d > 0.3 && m > 0.6 ? '#1b1613' : f > 0.95 ? '#eceade' : m > 0.42 ? (f > 0.5 ? '#75452b' : '#5a3a26') : f > 0.5 ? '#6f7a38' : '#4a5a28';
      else if (k === 3) { const p = (v * 2.1 + vn(u, v, 3) * 0.5) % 1, q = (u * 1.3 + Math.floor(v * 2.1 + vn(u, v, 3) * 0.5) * 0.41 + vn(u, v, 4) * 0.4) % 1; c = p < 0.12 || q < 0.08 ? '#33402a' : f > 0.6 ? '#b8b5a8' : '#a19e92'; }
      else c = d < 0.24 ? '#8b887d' : a < 0.75 ? (f > 0.5 ? '#55534c' : '#45443f') : '#163a40';
      g.fillStyle = c; g.fillRect(x * TL + i, y * TL + j, 2, 2);
    }
  },
  // the panel's picture is the place itself, cut from the ground as it is painted
  icon(x, y) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d', window.Pictures && Pictures.GPU), TX = window.TerrainX, px = Math.max(0, x - 0.5), py = Math.max(0, y - 0.5);
    let any = false;
    if (TX && TX.on && TX.chunks) for (let cy = Math.floor(py / 8); cy <= Math.floor((py + 2) / 8); cy++) for (let cx = Math.floor(px / 8); cx <= Math.floor((px + 2) / 8); cx++) {
      const ch = TX.chunks.get(cx + ',' + cy); if (!ch || !ch.img) continue;
      g.drawImage(ch.img, (cx * 8 - px) * 64, (cy * 8 - py) * 64); any = true;
    }
    if (!any && typeof R !== 'undefined' && R.terrainCache) g.drawImage(R.terrainCache, px * CFG.TILE, py * CFG.TILE, 2 * CFG.TILE, 2 * CFG.TILE, 0, 0, 128, 128);
    return c;
  },
};
