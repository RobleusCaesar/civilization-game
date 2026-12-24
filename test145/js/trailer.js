"use strict";
/* ================= THE TRAILER SCENE (test page only) =================
   https://clanfire.online/test145/?scene=trailer

   The operator's own stage to film a trailer on: a world laid out after the
   picture they sent — a clearing in dense woods, the hall left of the middle,
   a lake down the right, a plateau and mountains behind — on the largest
   board, with open country south of the shot for battles. And THE DIRECTOR, a
   panel that puts any building and any unit, of any side, anywhere: hold them
   still, dress the set, then let them go.

   NEVER IN THE LIVE GAME: tools/mktest.sh copies this file into the test page
   and adds its script tag there. index.html does not carry it, and without
   ?scene=trailer in the address it does nothing at all. Every hook it lays
   over the game asks `live()` first — the world on screen is this one.

   THE MAP is laid by lay() from the picture's own proportions: at(nx, ny)
   turns a place in the 16:9 picture (0..1) into a tile, so the shot and the
   layout can never drift apart. */
(function () {
  let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (q.get('scene') !== 'trailer') return;

  const N = 65;                                           // the board ('xlarge')
  const VIEW = { x: 17.6, y: 15, w: 27, h: 27 * 9 / 16 }; // the tiles the opening shot shows
  const at = (nx, ny) => [VIEW.x + nx * VIEW.w, VIEW.y + ny * VIEW.h];
  const HALL = { x: 25, y: 21 }, MID = { x: 29.25, y: 24.35 };
  const SAVE = 'neo-trailer-setup', GOODS = 20000;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  // what the panel offers, a side at a time
  const SIDES = {
    P: { name: 'Yours', units: ['villager', 'sapper', 'defender', 'axeman', 'elite', 'archer', 'longbow', 'marksman', 'rider', 'horsearcher', 'lancer', 'ballista', 'catapult', 'trebuchet', 'siegetower', 'fishboat', 'transport', 'fireship', 'bombard'] },
    A: { name: 'Rival' },
    R: { name: 'Barbarians', units: ['raider', 'brute', 'wolf', 'bear'], blds: ['raidercamp'] },
    W: { name: 'Animals', units: ['deer', 'cow', 'boar', 'wolf', 'bear'], blds: [] },
  };
  SIDES.A.units = SIDES.P.units;
  const TOWN = ['tc', 'house', 'farm', 'lumber', 'quarry', 'lodge', 'mine', 'barracks', 'range', 'stable', 'siege', 'sapper', 'dock', 'trade', 'warcamp', 'tower', 'wall', 'gate', 'road', 'wonder'];
  SIDES.P.blds = TOWN; SIDES.A.blds = TOWN.filter(k => k !== 'road');
  const LAND = [['FOREST', 'Trees'], ['FERTILE', 'Berries'], ['HILLS', 'Stone'], ['GOLDORE', 'Gold'], ['GRASS', 'Clear ground']];
  const LINE = { wall: 1, road: 1, gate: 0 };

  const TR = window.Trailer = {
    on: true, time: q.get('time') === 'night' ? 1 : 0, want: null, clean: false, push: 0, VIEW,
    // THE DIRECTOR: the side, the thing in hand, and how it goes down
    side: 'P', tab: 'units', tool: null, level: 1, count: 1, cond: 0, tribe: 'wolf', hold: true, charge: false, bars: false, undo: [], mouse: null,

    // --- noise -------------------------------------------------------------
    h(x, y, s) { let k = Math.imul(x * 374761393 + y * 668265263 + s * 1442695041, 1); k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; },
    vn(x, y, s) {
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const a = this.h(x0, y0, s), b = this.h(x0 + 1, y0, s), c = this.h(x0, y0 + 1, s), d = this.h(x0 + 1, y0 + 1, s);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    },
    inPoly(p, x, y) {
      let c = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++)
        if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
      return c;
    },

    // --- the land ----------------------------------------------------------
    lay() {
      const OX = 5, OY = 4;   // the shot was drawn on a 50-tile board, set this far into the big one
      const t = new Array(N * N).fill(T.GRASS), id = (x, y) => y * N + x;
      const each = f => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(x, y, id(x, y)); };
      // THE LAKE, down the right of the picture and on past its edge
      const lake = [[0.62, 0.17], [0.655, 0.23], [0.71, 0.27], [0.755, 0.31], [0.80, 0.40], [0.865, 0.47], [0.91, 0.555], [1.0, 0.585], [1.16, 0.63], [1.34, 0.86], [1.62, 1.02], [2.2, 1.0], [2.2, 0.02], [1.1, 0.02], [0.9, 0.05], [0.80, 0.02], [0.69, 0.09]].map(p => at(p[0], p[1]));
      each((x, y, i) => { const X = x - OX, Y = y - OY, w = (this.vn(X / 2.3, Y / 2.3, 5) - 0.5) * 0.9; if (Y >= 13 && this.inPoly(lake, x + 0.5 + w, y + 0.5 + w * 0.6)) t[i] = T.WATER; });
      // THE MOUNTAINS: a range along the back, a spur over the lake's far shore
      const ridge = (x) => 13.1 + (this.vn(x / 3.6, 3, 11) - 0.5) * 2.4 - (x > 27 ? Math.min(1.0, (x - 27) * 0.4) : 0);
      each((x, y, i) => {
        const X = x - OX, Y = y - OY;
        if (t[i] !== T.GRASS || x < 2 || x > N - 3 || y < 2) return;
        const foot = ridge(X), top = foot - 3.2 - this.vn(X / 3.1, 9, 13) * 2;
        if (Y <= foot && Y >= top) t[i] = T.MOUNTAIN;
      });
      // THE PLATEAU under the range: its wall faces the camera behind the wood
      const tier = new Uint8Array(N * N), mtn = new Uint8Array(N * N), water = new Uint8Array(N * N);
      each((x, y, i) => { mtn[i] = t[i] === T.MOUNTAIN ? 1 : 0; water[i] = t[i] === T.WATER ? 1 : 0; });
      each((x, y, i) => {
        const X = x - OX, Y = y - OY;
        if (water[i] || mtn[i] || X < 2 || X > 29) return;
        const edge = 15.2 + (this.vn(X / 3.4, 5, 23) - 0.5) * 1.8 - (X > 25 ? (X - 25) * 0.55 : 0) - (X < 6 ? (6 - X) * 0.8 : 0);
        if (Y <= edge && Y > 4) tier[i] = 1;
      });
      this.rise(t, tier, water, mtn);
      // THE WOOD: dense all round, open in the clearing, thinning to the shore
      const clear = [
        [HALL.x + 1, HALL.y + 1.5, 2.7, 1.9], [MID.x, MID.y, 3.6, 2.5], [at(0.49, 0.72)[0], at(0.49, 0.72)[1], 4.0, 1.9],
        [at(0.62, 0.52)[0], at(0.62, 0.52)[1], 3.4, 2.2], [at(0.80, 0.66)[0], at(0.80, 0.66)[1], 3.2, 1.5], [at(0.37, 0.90)[0], at(0.37, 0.90)[1], 1.9, 1.5],
        // and out of the shot: open country to stage a battle on, with a way down to it from the clearing
        [at(0.40, 1.08)[0], at(0.40, 1.08)[1], 2.2, 3.4], [28, 45, 14, 7.5], [47, 47.5, 9, 6.5], [11, 40, 6, 7],
      ];
      const open = (x, y) => { let k = 9; for (const c of clear) k = Math.min(k, Math.hypot((x + 0.5 - c[0]) / c[2], (y + 0.5 - c[1]) / c[3])); return k; };
      const shore = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (t[id(Math.min(N - 1, Math.max(0, x + dx)), Math.min(N - 1, Math.max(0, y + dy)))] === T.WATER) return true; return false; };
      const free = i => t[i] === T.GRASS;
      each((x, y, i) => {
        const X = x - OX, Y = y - OY;
        if (!free(i) || x < 1 || y < 1 || x > N - 2 || y > N - 2) return;
        const w = (this.vn(X / 2.4, Y / 2.4, 31) - 0.5) * 0.55, k = open(x, y) + w;
        if (tier[i]) { if (this.vn(X / 1.9, Y / 1.9, 37) > 0.4) t[i] = T.FOREST; return; }
        if (k > 1.02 && !(shore(x, y) && this.h(X, Y, 41) < 0.72)) t[i] = T.FOREST;
      });
      const put = (list, terr) => { for (const [nx, ny] of list) { const p = at(nx, ny), x = Math.floor(p[0]), y = Math.floor(p[1]); if (free(id(x, y)) || t[id(x, y)] === T.FOREST) t[id(x, y)] = terr; } };
      // the picture's own trees in the open: beside the hall, across the clearing, down the shore
      put([[0.545, 0.36], [0.58, 0.33], [0.71, 0.50], [0.735, 0.47], [0.66, 0.70], [0.69, 0.72], [0.625, 0.71], [0.245, 0.70], [0.27, 0.74], [0.21, 0.72], [0.80, 0.78], [0.84, 0.76]], T.FOREST);
      // …and the wood that stands close behind the hall, and along the plateau's top
      put([[0.255, 0.375], [0.29, 0.375], [0.335, 0.37], [0.365, 0.385], [0.125, 0.15], [0.20, 0.16], [0.275, 0.17], [0.31, 0.15], [0.345, 0.17], [0.02, 0.15], [0.045, 0.16], [0.605, 0.18], [0.60, 0.24]], T.FOREST);
      // berries through the foreground and along the wood's edge
      put([[0.42, 0.84], [0.46, 0.87], [0.535, 0.80], [0.565, 0.84], [0.60, 0.80], [0.335, 0.80], [0.35, 0.745], [0.555, 0.695], [0.77, 0.60], [0.81, 0.585], [0.645, 0.41], [0.12, 0.64], [0.155, 0.66]], T.FERTILE);
      // the far country's own: groves, berries and stone round the edges of its meadows
      for (const [x, y, k] of [[20, 41, 'f'], [21, 41, 'f'], [35, 42, 'f'], [34, 43, 'f'], [24, 49, 'f'], [40, 46, 'f'], [41, 46, 'f'], [44, 50, 'f'], [50, 44, 'f'], [17, 46, 'b'], [18, 46, 'b'], [37, 49, 'b'], [38, 49, 'b'], [52, 49, 'b'], [10, 37, 'b'], [32, 38, 's'], [33, 38, 's'], [15, 43, 's'], [48, 42, 's']]) t[id(x, y)] = k === 'f' ? T.FOREST : k === 'b' ? T.FERTILE : T.HILLS;
      // grey stone at the left, and where the wood meets the water
      put([[0.055, 0.50], [0.02, 0.46], [0.03, 0.53], [0.085, 0.53], [0.70, 0.36], [0.835, 0.535]], T.HILLS);
      // the hall's own ground, and the middle of the clearing
      each((x, y, i) => {
        if (t[i] === T.WATER || t[i] === T.MOUNTAIN || tier[i]) return;
        if ((x >= HALL.x - 1 && x <= HALL.x + 2 && y >= HALL.y - 1 && y <= HALL.y + 2) || Math.hypot(x + 0.5 - MID.x, y + 0.5 - MID.y) < 2.3) t[i] = T.GRASS;
      });
      return { t, tier };
    },
    /* the plateau's rock, by the terraces' own steps (js/tiers.js): the cliff
       band, one pass up, the two-tile wall — so the painter knows every tile */
    rise(t, tier, water, mtn) {
      const Ti = window.Tiers || (typeof Tiers !== 'undefined' ? Tiers : null);
      if (!Ti) return;
      const rnd = mulberry32(77), seats = [{ x: HALL.x + 1, y: HALL.y + 1 }];
      const ctx = { W: N, H: N, N: N * N, t, water, mtn, seats, rnd, vn: (x, y, s) => this.vn(x, y, s), fbm: (x, y, s) => this.vn(x, y, s), landform: 'highlands', seed: 'trailer', lf: 'highlands:foothills' };
      const m = Ti.clean(Uint8Array.from(tier), N, N, mtn, water, 1.5, 12, 18);
      for (let i = 0; i < N * N; i++) tier[i] = m[i] && !mtn[i] && !water[i] ? 1 : 0;
      Ti._unpinch(tier, ctx); Ti._notch(tier, ctx); Ti._rim(tier, N, N); Ti._mtnTier(tier, mtn, N, N);
      for (let k = 0; k < 8; k++) { Ti._cliffs(t, tier, N, N, water, mtn); if (!Ti._pockets(t, tier, N, N, water, mtn)) break; }
      Ti._mtnTier(tier, mtn, N, N); Ti._cliffs(t, tier, N, N, water, mtn); Ti._notchRock(t, tier, ctx);
      Ti._re = 60;
      // no pass up: the wall runs whole behind the wood (nobody in this scene has to climb it)
      const jo = Ti._joined; Ti._joined = () => true;
      try { this.wall = Ti._deepen(t, tier, ctx); Ti._noStubs(t, tier, ctx); }
      finally { Ti._re = 0; Ti._wd = null; Ti._joined = jo; }
    },

    // --- the world ---------------------------------------------------------
    found() {
      const M = CFG.MODES;
      M.trailer = Object.assign({}, M.prologue_1, { name: 'Trailer', hidden: true, prologue: 0, output: 1, gather: 1, peace: false });
      const L = this.lay();
      const sc = {
        id: null, title: 'The Clearing', seed: 'trailer-clearing-1', region: 'carpathian', landform: 'highlands', variant: 'foothills',
        mode: 'trailer', hall: HALL, rival: null, marks: { rivalPocket: [62, 62] }, reveal: 99, storey: 1,
        start: { food: GOODS, wood: GOODS, stone: GOODS, gold: GOODS }, allowed: [], win: { standard: true },
        units: [], animals: [], buildings: [], ruins: [], roads: [], camera: null,
      };
      const gen = Scenarios.gen;
      Scenarios.gen = function () {
        const g = gen.call(Scenarios, Object.assign({}, sc, { rows: [] }));
        for (let i = 0; i < N * N; i++) {
          const a = CFG.RES_AMOUNT[L.t[i]];
          g.terrain[i] = L.t[i];
          g.resAmount[i] = a && L.t[i] !== T.WATER ? Math.round((a[0] + a[1]) / 2 * 6) : 0;
        }
        g.resMax = g.resAmount.slice(); g.elev = L.tier; g.crags = []; return g;
      };
      Screens._demo = false;
      G._scenario = sc; Scenarios._founding = true;
      try { G.newGame(sc.seed, 'trailer', 'xlarge', undefined, 'blue'); }
      finally { G._scenario = null; Scenarios._founding = false; Scenarios.gen = gen; }
      S.scenario = null; S.allow = null; S.peace = false; S.special = null; S.reprieveUsed = true;   // an ordinary world from here on
      // no rival until one is placed: the sleeping hall a founding needs is taken away
      S.buildings = S.buildings.filter(b => b.owner === 'P'); S.units = []; Bld._block = null;
      this.adopt();
      if (R.rebuildTerrain) R.rebuildTerrain();
    },
    // the world on screen is this scene's: all of it known, all of it lit
    adopt() {
      this._S = S; this.undo = [];
      for (let i = 0; i < N * N; i++) S.map.explored[i] = 1;
      this.light();
    },
    light() { G.freeVis = true; G.updateVisibility(); if (R.redrawFog) R.redrawFog(); },

    // --- the shot ----------------------------------------------------------
    frame() {
      const vw = R.viewW(), vh = R.viewH(), TL = CFG.TILE;
      R.cam.z = Math.min(R.ZOOM_MAX, Math.max(vw / (VIEW.w * TL), vh / (VIEW.h * TL)));
      R.cam.x = (VIEW.x + VIEW.w / 2) * TL - vw / R.cam.z / 2; R.cam.y = (VIEW.y + VIEW.h / 2) * TL - vh / R.cam.z / 2;
    },
    // a slow move in to whatever the middle of the view is on, or back out (16 seconds)
    glide(dir) {
      const z0 = R.cam.z, z1 = Math.max(R.minZoom(), Math.min(R.ZOOM_MAX, dir > 0 ? z0 * 1.7 : z0 / 1.7));
      this.push = { t: 0, z0, z1, cx: R.cam.x + R.viewW() / z0 / 2, cy: R.cam.y + R.viewH() / z0 / 2 };
    },
    setClean(on) { this.clean = on; document.body.classList.toggle('trailer-clean', on); if (on) { this.arm(null); if (typeof UI !== 'undefined') UI.deselect(); } },

    // --- the light ---------------------------------------------------------
    tick(dt) {
      if ((this._gt = (this._gt || 0) - dt) <= 0) { this._gt = 0.15; this.ground(); }
      R.noBadges = !this.bars;   // (tools/mktest.sh teaches the test page's renderer to ask)
      if (this.want != null) {
        const s = dt / 10, d = this.want - this.time;
        if (Math.abs(d) <= s) { this.time = this.want; this.want = null; } else this.time += Math.sign(d) * s;
      }
      const p = this.push;
      if (p) {
        p.t = Math.min(1, p.t + dt / 16);
        const e = p.t * p.t * (3 - 2 * p.t), z = p.z0 * Math.pow(p.z1 / p.z0, e);
        R.cam.z = z; R.cam.x = p.cx - R.viewW() / z / 2; R.cam.y = p.cy - R.viewH() / z / 2;
        R.clampCam(); if (p.t >= 1) this.push = 0;
      }
      if (this.charge && !this.hold && (this._ht = (this._ht || 0) - dt) <= 0) { this._ht = 0.7; this.hunt(); }
      for (const u of S.units) {
        if (u._face && u.path) delete u._face;
        if (this.hold && u.owner !== 'P' && (u.tUnit || u.tBld)) { u.tUnit = 0; u.tBld = 0; }
      }
    },
    /* THE WHOLE MAP PAINTED, SO A PAN NEVER SHOWS BARE GROUND: the game keeps two dozen pieces of ground and
       paints the rest as the view comes to them; a stage on a computer paints and keeps every piece */
    ground() {
      const X = window.TerrainX; if (!X || !X.on || !X.ready || !X.workers || !X.workers.length || R.viewW() < 900) return;
      if (X._hands_) X._hands_.play = Math.max(X._hands_.play, X.workers.length);
      const n = Math.ceil(N / 8); X.MAX_CHUNKS = n * n + 9;
      if (this._gS === S && this._gDone) return; if (this._gS !== S) { this._gS = S; this._gDone = false; }
      let left = 0;
      for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) {
        const k = cx + ',' + cy; if (X.chunks.has(k)) continue; left++;
        if (!X.pending.has(k) && X.pending.size <= X.workers.length) X.request(cx, cy);
      }
      this._gDone = !left; const m = this.$p && this.$p.querySelector('.gr'); if (m) m.textContent = left ? 'Painting the rest of the map: ' + Math.round(100 - left / (n * n) * 100) + '%' : '';
    },
    /* a deep blue night over the whole frame, darker to its edges, and the
       hall's own dooryard fire warm in it */
    grade(g) {
      const k = this.time; if (k < 0.01) return;
      const now = performance.now() / 1000, W = R.cv.width, H = R.cv.height, z = R.cam.z * (R.dpr || 1), T1 = CFG.TILE * z;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = 'rgba(6,16,46,' + (0.34 * k).toFixed(3) + ')'; g.fillRect(0, 0, W, H);
      const v = g.createRadialGradient(W * 0.46, H * 0.52, H * 0.3, W * 0.46, H * 0.52, W * 0.72);
      v.addColorStop(0, 'rgba(3,8,26,0)'); v.addColorStop(1, 'rgba(3,8,26,' + (0.40 * k).toFixed(3) + ')'); g.fillStyle = v; g.fillRect(0, 0, W, H);
      const fl = 1 + 0.06 * Math.sin(now * 9.1) + 0.04 * Math.sin(now * 14.7 + 1);
      const warm = (x, y, r, a, op, col) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); for (let s = 0; s <= 8; s++) rg.addColorStop(s / 8, 'rgba(' + col + ',' + (a * Math.pow(1 - s / 8, 1.9)).toFixed(3) + ')'); g.globalCompositeOperation = op; g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); };
      for (const b of S.buildings) {
        if (b.key !== 'tc' || b.construction > 0) continue;
        const x = (b.x + 0.62) * T1 - R.cam.x * z, y = (b.y + 1.8) * T1 - R.cam.y * z;
        if (x < -T1 * 3 || y < -T1 * 3 || x > W + T1 * 3 || y > H + T1 * 3) continue;
        warm(x, y, T1 * 1.7 * fl, 0.26 * k, 'color', '206,124,62'); warm(x, y, T1 * 2.0 * fl, 0.46 * k, 'overlay', '255,150,64'); warm(x, y, T1 * 0.6 * fl, 0.4 * k, 'screen', '255,150,60');
      }
      g.restore();
    },
    // the moon on the water: a broad pale sheen from the far right, and glints that come and go in it
    moon(g) {
      const k = this.time; if (k < 0.05 || !R.waterBodyPath) return;
      const z = R.cam.z * (R.dpr || 1), TL = CFG.TILE, now = performance.now() / 1000, path = R.waterBodyPath();
      g.save(); g.setTransform(z, 0, 0, z, -R.cam.x * z, -R.cam.y * z); if (path) g.clip(path);
      const mx = at(1.02, 0)[0] * TL, my = at(0, 0.06)[1] * TL, rg = g.createRadialGradient(mx, my, 0, mx, my, 330);
      rg.addColorStop(0, 'rgba(120,170,235,' + (0.40 * k) + ')'); rg.addColorStop(0.45, 'rgba(80,130,205,' + (0.20 * k) + ')'); rg.addColorStop(1, 'rgba(60,100,180,0)');
      g.globalCompositeOperation = 'screen'; g.fillStyle = rg; g.fillRect(mx - 340, my - 340, 680, 680);
      for (let i = 0; i < 520; i++) {
        const e = now * (0.5 + this.h(i, 1, 71) * 0.7) + this.h(i, 2, 72) * 9, n = Math.floor(e), ph = e - n, a = Math.sin(ph * Math.PI);
        const d = Math.pow(this.h(i, n, 73), 0.8), y = my - 20 + d * 260, x = mx - (this.h(i, n, 74) + this.h(i, n, 75) - 0.35) * (70 + d * 90);
        g.fillStyle = 'rgba(205,228,255,' + (a * k * (0.75 - d * 0.45)).toFixed(3) + ')'; g.fillRect(Math.round(x), Math.round(y), 2 + (this.h(i, n, 76) * 4 | 0), 0.8);
      }
      g.restore();
    },

    // --- THE DIRECTOR ------------------------------------------------------
    say(t) { const m = this.$msg; if (!m) return; m.textContent = t; clearTimeout(this._mt); this._mt = setTimeout(() => { m.textContent = ''; }, 5000); },
    arm(tool) {
      this.tool = tool; this.mouse = tool ? this.mouse : null; this.drag = null;
      document.body.classList.toggle('tr-armed', !!tool);
      if (tool && typeof UI !== 'undefined') { UI.deselect(); if (UI.exitPlacement) UI.exitPlacement(); }
      if (tool && tool.t === 'unit' && Assets.wantUnit) Assets.wantUnit(this.stub(tool.k));
      this.paint();
    },
    stub(kind, side) {
      const o = side || this.side;
      return { id: -7, kind, owner: o, x: 0.5, y: 0.5, hp: 1, maxhp: 1, animT: 0, tribe: this.tribe, female: false, task: null, path: null, tUnit: 0, tBld: 0 };
    },
    land(x, y) { return MapGen.onBoard(x, y) && !Bld.at(x, y) && ![T.WATER, T.MOUNTAIN, T.CLIFF, T.MOAT].includes(S.map.terrain[y * N + x]); },
    canUnit(kind, x, y) {
      if (!MapGen.onBoard(x, y)) return false;
      if (CFG.UNITS[kind].naval) return S.map.terrain[y * N + x] === T.WATER && !Bld.at(x, y);
      if (!this.land(x, y)) return false;
      return !Path.blocksLand(S.map.terrain[y * N + x]);
    },
    // the tiles round a spot a block of n stands on, nearest first
    block(kind, x, y, n, R0) {
      const out = [];
      for (let r = 0; r <= (R0 || 9) && out.length < n; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && out.length < n && this.canUnit(kind, x + dx, y + dy) && !S.units.some(u => (u.x | 0) === x + dx && (u.y | 0) === y + dy)) out.push([x + dx, y + dy]);
      return out;
    },
    whyUnit(kind) { return CFG.UNITS[kind].naval ? 'Ships need open water.' : 'Nobody can stand there.'; },
    putUnits(kind, wx, wy) {
      const x = Math.floor(wx), y = Math.floor(wy), n = this.count, ids = [];
      if (n === 1 && this.canUnit(kind, x, y)) {
        ids.push(this.spawn(kind, wx, wy).id);
      } else {
        const spots = this.block(kind, x, y, n, n === 1 ? 2 : 9);
        if (!spots.length) { this.say(this.whyUnit(kind)); return false; }
        for (const [a, b] of spots) ids.push(this.spawn(kind, a + 0.5, b + 0.5).id);
      }
      this.undo.push({ u: ids }); return true;
    },
    spawn(kind, wx, wy) {
      const o = this.side, u = Units.spawn(kind, o, Math.floor(wx), Math.floor(wy), { card: true, tribe: o === 'R' ? this.tribe : undefined });
      u.x = wx; u.y = wy; u.anchor = { x: wx, y: wy };
      if (o === 'R' && (kind === 'wolf' || kind === 'bear')) { u.beast = true; u.tribe = this.tribe; }
      return u;
    },
    canBld(key, x, y) {
      const sz = Bld.size(key);
      for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) {
        const a = x + dx, b = y + dy; if (!MapGen.onBoard(a, b) || Bld.at(a, b)) return false;
        const t = S.map.terrain[b * N + a];
        if (key === 'dock' ? t !== T.WATER : (t === T.WATER || t === T.MOUNTAIN || t === T.CLIFF || t === T.RAMP || t === T.MOAT)) return false;
      }
      return true;
    },
    putBld(key, x, y) {
      const o = this.side;
      if (!this.canBld(key, x, y)) { if (!this.drag || !this.drag.done) this.say(key === 'dock' ? 'A dock needs four tiles of water by the shore.' : 'Something is in the way there.'); return false; }
      const sz = Bld.size(key), was = [];
      for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) was.push([(y + dy) * N + x + dx, S.map.terrain[(y + dy) * N + x + dx], S.map.resAmount[(y + dy) * N + x + dx]]);
      if (key !== 'dock') this.clear(x, y, sz, key === 'mine' ? T.GOLDORE : T.GRASS);
      if (key === 'road') { S.map.roads[y * N + x] = 1; this.undo.push({ road: y * N + x, was }); return true; }
      const b = Bld.place(o, key, x, y, { free: true, instant: true, noAutoAssign: true });
      if (!b) return false;
      if (o === 'R') { b.tribe = this.tribe; b.quota = b.quota0 = 0; b.reman = 1e9; }
      const max = (CFG.BUILDINGS[key].levels || [1]).length;
      while (b.level < Math.min(this.level, max)) Bld.finishUpgrade(b, true);
      this.wound(b);
      if (Bld.shoveOff) Bld.shoveOff(b);
      this.undo.push({ b: b.id, was }); return true;
    },
    wound(b) { b.hp = Math.max(1, Math.round(b.maxhp * [1, 0.8, 0.45, 0.07][this.cond])); },
    clear(x, y, sz, to) {
      const L = [];
      for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) { const i = (y + dy) * N + x + dx; if (S.map.terrain[i] !== to) { S.map.terrain[i] = to; S.map.resAmount[i] = 0; L.push([x + dx, y + dy]); } }
      if (L.length) { Bld._block = null; for (const [a, b] of L) R.updateTile(a, b); }
    },
    putLand(name, x, y) {
      const to = T[name], i = y * N + x;
      if (!MapGen.onBoard(x, y) || Bld.at(x, y) || [T.WATER, T.MOUNTAIN, T.CLIFF, T.RAMP, T.MOAT].includes(S.map.terrain[i])) return false;
      if (S.map.terrain[i] === to) return true;
      this.undo.push({ was: [[i, S.map.terrain[i], S.map.resAmount[i]]] });
      const a = CFG.RES_AMOUNT[to]; S.map.terrain[i] = to; S.map.resAmount[i] = a ? a[1] * 4 : 0; S.map.resMax[i] = S.map.resAmount[i];
      delete S.map.roads[i]; Bld._block = null; R.updateTile(x, y); return true;
    },
    // whatever stands under a point: a unit first, then a building
    pick(wx, wy) {
      let best = null, bd = 0.7;
      for (const u of S.units) { const d = R.unitHit(u, wx, wy); if (d < bd) { bd = d; best = u; } }
      if (best) return { u: best };
      const b = Bld.at(Math.floor(wx), Math.floor(wy)); return b ? { b } : null;
    },
    removeB(b) { if (UI.sel && UI.sel.id === b.id) UI.deselect(); for (const u of S.units) if (u.perch === b.id) { delete u.perch; } Bld.removeToRuin(b, true); },
    act(wx, wy, first) {
      const t = this.tool, x = Math.floor(wx), y = Math.floor(wy); if (!t) return;
      if (t.t === 'unit') { if (first) this.putUnits(t.k, wx, wy); return; }
      if (t.t === 'bld') { if (first || LINE[t.k]) { const ok = this.putBld(t.k, x, y); if (ok && this.drag) this.drag.done = 1; } return; }
      if (t.t === 'land') { this.putLand(t.k, x, y); return; }
      if (t.t === 'erase') { const h = this.pick(wx, wy); if (h && h.u) Units.despawn(h.u); else if (h && h.b && first) this.removeB(h.b); else if (S.map.roads[y * N + x]) delete S.map.roads[y * N + x]; return; }
      if (!first) return;
      const h = this.pick(wx, wy);
      if (t.t === 'turn') { if (h && h.u) { const F = ['s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se'], c = h.u._face || R.unitFacing(h.u) || 's'; h.u._face = F[(F.indexOf(c) + 1) % 8]; } else this.say('Tap a unit to turn it.'); }
      else if (t.t === 'kill') { if (h && h.u) Units.damage(h.u, 1e6, 0, h.u.owner === 'P' ? 'A' : 'P'); else if (h && h.b) Bld.damage(h.b, 1e7, 'scene', h.b.owner === 'P' ? 'A' : 'P'); }
      else if (t.t === 'fire') { if (h && h.b) this.wound(h.b); else this.say('Tap a building to give it that damage.'); }
      else if (t.t === 'march') this.march(wx, wy);
    },
    // everyone of the chosen side in view walks to the spot, in a block
    march(wx, wy) {
      const v = R.viewTiles(), us = S.units.filter(u => u.owner === this.side && u.x > v.x0 && u.x < v.x1 && u.y > v.y0 && u.y < v.y1);
      if (!us.length) { this.say('Nobody of that side is in view.'); return; }
      const X = Math.floor(wx), Y = Math.floor(wy), used = new Set(); let n = 0;
      for (const u of us) {
        const nav = !!CFG.UNITS[u.kind].naval; let spot = null;
        for (let r = 0; r <= 10 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const a = X + dx, b = Y + dy;
          if (used.has(a + ',' + b) || !Path.passable(a, b, u.owner, nav ? 'water' : 'land')) continue; spot = [a, b]; break;
        }
        if (!spot) continue; used.add(spot[0] + ',' + spot[1]);
        u.tUnit = 0; u.tBld = 0; u.task = u.owner === 'R' ? null : { type: 'move', x: spot[0], y: spot[1] }; delete u._face; u.anchor = { x: spot[0] + 0.5, y: spot[1] + 0.5 };
        if (Units.setPath(u, spot[0], spot[1])) n++;
      }
      this.say(n + (n === 1 ? ' is' : ' are') + ' on the way.');
    },
    /* THE CHARGE: the rival's and the barbarians' fighters keep taking the
       nearest of yours — nothing else here tells a scripted rival to attack */
    hunt() {
      const prey = S.units.filter(u => u.owner === 'P'), works = S.buildings.filter(b => b.owner === 'P' && Bld.attackable(b));
      for (const u of S.units) {
        if (u.owner !== 'A' && u.owner !== 'R') continue;
        if (u.kind === 'villager' || u.kind === 'sapper' || u.tUnit || u.tBld || !(u.atk > 0)) continue;
        let b = null, bd = 1e9;
        for (const o of prey) { const d = Math.hypot(o.x - u.x, o.y - u.y); if (d < bd && Combat.canEngage(u, o)) { bd = d; b = o; } }
        let w = null, wd = 1e9; for (const o of works) { const d = Math.hypot(Bld.cx(o) - u.x, Bld.cy(o) - u.y); if (d < wd) { wd = d; w = o; } }
        if (b && bd < 60 && !(CFG.UNITS[u.kind].bldAtk && w)) { u.task = null; u.tUnit = b.id; } else if (w && !u.beast) { u.task = null; u.tBld = w.id; }
      }
    },
    setHold(on) {
      this.hold = on; if (on) { this.charge = false; for (const u of S.units) { u.tUnit = 0; u.tBld = 0; if (u.task && /attack|flee|raid/.test(u.task.type)) { u.task = null; u.path = null; } } }
      this.paint();
    },
    undoLast() {
      const o = this.undo.pop(); if (!o) { this.say('Nothing left to undo.'); return; }
      if (o.u) for (const id of o.u) { const u = Units.get(id); if (u) Units.despawn(u); }
      if (o.b) { const b = Bld.get(o.b); if (b) this.removeB(b); }
      if (o.road != null) delete S.map.roads[o.road];
      if (o.was) { for (const [i, t, a] of o.was) { S.map.terrain[i] = t; S.map.resAmount[i] = a; } Bld._block = null; for (const [i] of o.was) R.updateTile(i % N, (i / N) | 0); }
    },
    save() { try { localStorage.setItem(SAVE, JSON.stringify({ s: G.saveJSON(), cam: { x: R.cam.x, y: R.cam.y, z: R.cam.z }, time: this.time })); this.say('Set-up saved on this device.'); } catch (e) { this.say('This browser would not save it.'); } this.paint(); },
    load() {
      let d; try { d = JSON.parse(localStorage.getItem(SAVE)); } catch (e) {}
      if (!d) { this.say('Nothing saved yet.'); return; }
      this.setHold(true); G.loadJSON(d.s); S.played = true; S.paused = false; this.adopt();
      Object.assign(R.cam, d.cam); this.time = d.time; this.want = null; this.say('Set-up loaded.'); this.paint();
    },
    clearAll(side) {
      for (const u of S.units.slice()) if (side === 'all' || u.owner === side) Units.despawn(u);
      for (const b of S.buildings.slice()) if ((side === 'all' || b.owner === side) && !(b.owner === 'P' && b.key === 'tc')) this.removeB(b);
      this.undo = [];
    },

    // --- the panel ---------------------------------------------------------
    build() {
      const p = this.$p = el('div'); p.id = 'trPanel'; document.body.appendChild(p);
      p.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const [a, v] = b.dataset.a.split(':'); this.click(a, v); b.blur(); });
      for (const n of ['pointerdown', 'pointerup', 'wheel']) p.addEventListener(n, e => e.stopPropagation(), { passive: true });
      this.paint();
    },
    click(a, v) {
      const T0 = this.tool;
      if (a === 'side') { this.side = v; if (this.tab === 'blds' && !SIDES[v].blds.length) this.tab = 'units'; this.arm(null); }
      else if (a === 'tab') { this.tab = v; this.arm(null); }
      else if (a === 'unit' || a === 'bld' || a === 'land') this.arm(T0 && T0.t === a && T0.k === v ? null : { t: a, k: v });
      else if (a === 'tool') this.arm(T0 && T0.t === v ? null : { t: v });
      else if (a === 'level') { this.level = +v; this.paint(); }
      else if (a === 'count') { this.count = +v; this.paint(); }
      else if (a === 'cond') { this.cond = +v; this.paint(); }
      else if (a === 'tribe') { this.tribe = v; this.paint(); }
      else if (a === 'hold') this.setHold(!this.hold);
      else if (a === 'charge') { this.hold = false; this.charge = true; this._ht = 0; this.arm(null); }
      else if (a === 'light') { this.want = (this.want != null ? this.want : this.time) > 0.5 ? 0 : 1; this.paint(); }
      else if (a === 'undo') this.undoLast();
      else if (a === 'save') this.save();
      else if (a === 'load') this.load();
      else if (a === 'clear') { if (this._sure === v && performance.now() - this._st < 4000) { this.clearAll(v); this._sure = null; this.paint(); } else { this._sure = v; this._st = performance.now(); this.paint(); } }
      else if (a === 'home') { this.push = 0; this.frame(); }
      else if (a === 'fold') { this.folded = !this.folded; this.paint(); }
      else if (a === 'clean') this.setClean(true);
      else if (a === 'bars') { this.bars = !this.bars; this.paint(); }
      else if (a === 'goods') { for (const k of ['food', 'wood', 'stone', 'gold']) S.res[k] = GOODS; this.say('Stores filled to 20,000 of each.'); }
    },
    paint() {
      const p = this.$p; if (!p) return; const T0 = this.tool || {}, side = SIDES[this.side];
      const bt = (a, t, on, cls) => `<button data-a="${a}" class="${on ? 'on ' : ''}${cls || ''}">${t}</button>`;
      p.className = this.folded ? 'fold' : ''; document.body.classList.toggle('tr-open', !this.folded);
      if (this.folded) { p.innerHTML = bt('fold', 'Director ▸'); return; }
      const top = p.querySelector('.tb') ? p.querySelector('.tb').scrollTop : 0;
      let h = `<div class="hd"><b>Director</b>${bt('fold', '◂ Fold')}${bt('clean', 'Hide all (U)', 0, 'gold')}</div>`;
      h += `<div class="row four">${Object.keys(SIDES).map(k => bt('side:' + k, SIDES[k].name, this.side === k)).join('')}</div>`;
      h += `<div class="row three">${bt('tab:units', 'Units', this.tab === 'units')}${side.blds.length ? bt('tab:blds', 'Buildings', this.tab === 'blds') : ''}${bt('tab:land', 'Land', this.tab === 'land')}</div>`;
      if (this.side === 'R') h += `<div class="row lb"><i>People</i>${Object.keys(this.tribes()).map(k => bt('tribe:' + k, this.tribes()[k], this.tribe === k)).join('')}</div>`;
      if (this.tab === 'units') h += `<div class="row lb"><i>How many</i>${[1, 5, 10, 20].map(n => bt('count:' + n, n, this.count === n)).join('')}</div>`;
      if (this.tab === 'blds' && this.side !== 'R') h += `<div class="row lb"><i>Level</i>${[1, 2, 3].map(n => bt('level:' + n, n, this.level === n)).join('')}</div>`;
      if (this.tab === 'blds') h += `<div class="row lb"><i>State</i>${['Whole', 'Smoking', 'Ablaze', 'Ruined'].map((n, i) => bt('cond:' + i, n, this.cond === i)).join('')}</div>`;
      h += '<div class="tb">';
      if (this.tab === 'units') h += side.units.map(k => bt('unit:' + k, `<canvas width="64" height="64" data-u="${k}"></canvas><span>${CFG.UNITS[k].name}</span>`, T0.t === 'unit' && T0.k === k, 'pic')).join('');
      else if (this.tab === 'blds') h += side.blds.map(k => bt('bld:' + k, `<canvas width="64" height="64" data-b="${k}"></canvas><span>${CFG.BUILDINGS[k].name}</span>`, T0.t === 'bld' && T0.k === k, 'pic')).join('');
      else h += LAND.map(([k, n]) => bt('land:' + k, n, T0.t === 'land' && T0.k === k, 'wide')).join('');
      h += '</div>';
      h += `<div class="row four">${bt('tool:move', 'Move', T0.t === 'move')}${bt('tool:turn', 'Turn', T0.t === 'turn')}${bt('tool:erase', 'Erase', T0.t === 'erase')}${bt('undo', 'Undo')}</div>`;
      h += `<div class="row three">${bt('tool:march', 'March', T0.t === 'march')}${bt('tool:kill', 'Destroy', T0.t === 'kill')}${bt('tool:fire', 'Set state', T0.t === 'fire')}</div>`;
      h += `<div class="row two">${bt('hold', this.hold ? 'Everyone holds' : 'Fighting is on', this.hold)}${bt('charge', 'Enemies attack!', this.charge, 'red')}</div>`;
      h += `<div class="row four">${bt('light', (this.want != null ? this.want : this.time) > 0.5 ? 'To day' : 'To night')}${bt('home', 'Main shot')}${bt('save', 'Save')}${bt('load', 'Load')}</div>`;
      h += `<div class="row four">${bt('bars', 'Health bars', this.bars)}${bt('goods', 'Refill 20k')}${bt('clear:' + this.side, this._sure === this.side ? 'Sure?' : 'Clear side')}${bt('clear:all', this._sure === 'all' ? 'Sure?' : 'Clear all')}</div>`;
      h += `<div class="msg"></div><div class="gr"></div>`;
      p.innerHTML = h; this.$msg = p.querySelector('.msg'); const tb = p.querySelector('.tb'); if (tb) tb.scrollTop = top;
      if (this.tool) this.say({ unit: 'Click the map to place. Right-drag moves the view, Esc puts it down.', bld: LINE[T0.k] ? 'Click, or drag to lay a line. Esc puts it down.' : 'Click the map to place. Esc puts it down.', land: 'Click or drag to paint. Esc puts it down.', move: 'Drag any unit or building to a new spot.', turn: 'Click a unit to turn it.', erase: 'Click or drag over what should go.', march: 'Click where this side’s units in view should walk.', kill: 'Click to bring down a building or a unit, with its fall.', fire: 'Pick a state under Buildings, then click a building.' }[T0.t] || '');
      this.pics();
    },
    tribes() { const o = {}; for (const t of (Array.isArray(CFG.TRIBES) ? CFG.TRIBES : Object.values(CFG.TRIBES))) o[t.key || t.id] = (t.name || t.key).replace(/^the /i, ''); return o; },
    pics() {
      if (!this.$p || this.folded) return; let late = false;
      const put = (c, im) => { const g = c.getContext('2d'); g.clearRect(0, 0, 64, 64); if (!im || !im.width) { late = true; return; } const k = Math.min(64 / im.width, 64 / im.height); g.imageSmoothingEnabled = k < 1; g.drawImage(im, (64 - im.width * k) / 2, 64 - im.height * k, im.width * k, im.height * k); };
      for (const c of this.$p.querySelectorAll('[data-u]')) { let im = null; try { const st = this.stub(c.dataset.u); Assets.wantUnit && Assets.wantUnit(st); im = R.unitSprite(st); if (!(Assets.unitArt && (Assets.unitArt[R.unitArtKey(st)] || Assets.unitArt[st.kind]))) late = true; } catch (e) { late = true; } put(c, im); }
      for (const c of this.$p.querySelectorAll('[data-b]')) { let im = null; const k = c.dataset.b; try {
        const fam = (this.side === 'A' ? Sprites.buildingA : Sprites.building)[k], lv = Math.min(this.level, (CFG.BUILDINGS[k].levels || [1]).length);
        im = k === 'raidercamp' ? (Sprites.camp && Sprites.camp[this.tribe]) || (fam && fam[0]) : k === 'road' ? Roads.icon(1) : fam && (fam[lv - 1] || fam[0]); if (Array.isArray(im)) im = im[0];
      } catch (e) {} put(c, im); }
      clearTimeout(this._pt); if (late && (this._pn = (this._pn || 0) + 1) < 60) this._pt = setTimeout(() => this.pics(), 700);
    },
    // the footprint under the cursor, green where it will go
    ghost(g) {
      const t = this.tool, m = this.mouse; if (!t || !m || this.clean) return;
      const z = R.cam.z * (R.dpr || 1), TL = CFG.TILE, x = Math.floor(m.x), y = Math.floor(m.y);
      g.save(); g.setTransform(z, 0, 0, z, -R.cam.x * z, -R.cam.y * z);
      const box = (a, b, s, ok) => { g.fillStyle = ok ? 'rgba(125,187,94,.28)' : 'rgba(220,80,58,.34)'; g.fillRect(a * TL, b * TL, s * TL, s * TL); g.fillStyle = ok ? 'rgba(170,226,130,.95)' : 'rgba(240,116,90,.95)'; const w = 1.4; g.fillRect(a * TL, b * TL, s * TL, w); g.fillRect(a * TL, (b + s) * TL - w, s * TL, w); g.fillRect(a * TL, b * TL, w, s * TL); g.fillRect((a + s) * TL - w, b * TL, w, s * TL); };
      if (t.t === 'bld') {
        const s = Bld.size(t.k); box(x, y, s, this.canBld(t.k, x, y));
        try { const b = { id: -9, key: t.k, owner: this.side, x, y, level: Math.min(this.level, (CFG.BUILDINGS[t.k].levels || [1]).length), sz: s, hp: 1, maxhp: 1, construction: 0, tribe: this.tribe }; if (t.k !== 'road') { const im = R.bldSprite(b); if (im) { g.globalAlpha = 0.75; R.blitBld(g, im, x * TL, y * TL, s * TL); g.globalAlpha = 1; } } } catch (e) {}
      } else if (t.t === 'unit') { const L = this.count === 1 && this.canUnit(t.k, x, y) ? [[x, y]] : this.block(t.k, x, y, this.count, this.count === 1 ? 2 : 9); if (!L.length) box(x, y, 1, false); for (const [a, b] of L) box(a, b, 1, true); }
      else if (t.t === 'land') box(x, y, 1, this.land(x, y) || !Bld.at(x, y));
      else { const h = this.drag && this.drag.h || this.pick(m.x, m.y); if (h && h.b) box(h.b.x, h.b.y, Bld.size(h.b), true); else if (h && h.u) box(h.u.x - 0.5, h.u.y - 0.5, 1, true); }
      g.restore();
    },
    // the mouse, while something is in hand: the left button (or a finger) is the Director's
    pointer() {
      const w = e => { const r = R.cv.getBoundingClientRect(), p = R.screenToWorld(e.clientX - r.left, e.clientY - r.top); return { x: p.x / CFG.TILE, y: p.y / CFG.TILE }; };
      const mine = e => this.isLive() && this.tool && !this.clean && e.target === R.cv && Screens.current === 'playing';
      const stop = e => { e.stopImmediatePropagation(); e.preventDefault(); };
      window.addEventListener('pointerdown', e => {
        this.push = 0;
        if (!mine(e) || e.button) return; stop(e); const p = w(e); this.mouse = p; this.drag = { id: e.pointerId, lx: Math.floor(p.x), ly: Math.floor(p.y) };
        if (this.tool.t === 'move') { this.drag.h = this.pick(p.x, p.y); if (!this.drag.h) this.say('Nothing there to move.'); return; }
        this.act(p.x, p.y, true);
      }, true);
      window.addEventListener('pointermove', e => {
        if (!this.isLive() || !this.tool) return; if (e.target === R.cv || this.drag) this.mouse = w(e); else this.mouse = null;
        const d = this.drag; if (!d || d.id !== e.pointerId) return; stop(e); const p = this.mouse, x = Math.floor(p.x), y = Math.floor(p.y);
        if (this.tool.t === 'move') { const u = d.h && d.h.u; if (u && this.canUnit(u.kind, x, y)) { u.x = p.x; u.y = p.y; u.path = null; u.task = null; u.tUnit = u.tBld = 0; u.anchor = { x: p.x, y: p.y }; } return; }
        if (x !== d.lx || y !== d.ly) { const n = Math.max(Math.abs(x - d.lx), Math.abs(y - d.ly)); for (let k = 1; k <= n; k++) this.act(d.lx + (x - d.lx) * k / n + 0.5, d.ly + (y - d.ly) * k / n + 0.5, false); d.lx = x; d.ly = y; }
      }, true);
      const up = e => {
        const d = this.drag; if (!d || d.id !== e.pointerId) return; stop(e); this.drag = null;
        if (this.tool && this.tool.t === 'move' && d.h && d.h.b && this.mouse) {
          const b = d.h.b, x = Math.floor(this.mouse.x), y = Math.floor(this.mouse.y), sz = Bld.size(b); if (x === b.x && y === b.y) return;
          const ox = b.x, oy = b.y; b.x = -99; Bld._block = null; const ok = this.canBld(b.key, x, y); b.x = ox;
          if (!ok) { Bld._block = null; this.say('It will not fit there.'); return; }
          if (b.key !== 'dock') this.clear(x, y, sz, T.GRASS);
          b.x = x; b.y = y; Bld._block = null; if (b.key === 'dock' && Bld.lockDock) { delete b.shore; delete b.shoreLat; Bld.lockDock(b); }
          for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) { R.updateTile(ox + dx, oy + dy); R.updateTile(x + dx, y + dy); }
        }
      };
      window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    },
    isLive() { return this._S && typeof S !== 'undefined' && S === this._S; },

    // --- the hooks ---------------------------------------------------------
    wire() {
      const live = () => this.isLive();
      const wrap = (o, k, f) => { const was = o && o[k]; if (typeof was !== 'function') return; o[k] = function () { return live() ? f.call(this, was, arguments) : was.apply(this, arguments); }; };
      const pass = function (was, a) { return was.apply(this, a); };
      wrap(R, 'dayPhase', () => { const k = TR.time; return { dayF: 5, k, warm: k < 0.5 ? 0.07 * Math.sin(Math.min(1, k * 2) * Math.PI) : 0 }; });
      wrap(R, 'drawFireflies', function (was, a) { try { TR.grade(a[0]); TR.moon(a[0]); } catch (e) {} const r = pass.call(this, was, a); try { TR.ghost(a[0]); } catch (e) {} return r; });
      wrap(R, 'draw', function (was, a) { TR.tick(a[0] || 0); return pass.call(this, was, a); });
      if (window.TerrainX) wrap(TerrainX, '_letGo', () => {});
      wrap(R, 'clampCam', function (was, a) { if (!TR.framing && !TR.push) pass.call(this, was, a);
        // never the black past the map: the stage's camera stops at its edge
        const TL = CFG.TILE, e = N * TL - TL, vw = this.viewW() / this.cam.z, vh = this.viewH() / this.cam.z;
        if (vw < e - TL) this.cam.x = Math.max(TL, Math.min(e - vw, this.cam.x)); if (vh < e - TL) this.cam.y = Math.max(TL, Math.min(e - vh, this.cam.y)); });
      wrap(R, 'unitFacing', function (was, a) { const u = a[0]; return u._face && !u.path && !u.tUnit && !u.tBld ? u._face : pass.call(this, was, a); });
      /* HOLD: nobody of any side takes a mark, the wild grazes where it was
         put, and no barbarian with nothing to do leaves the map */
      for (const k of ['hostile', 'hostileUnits', 'hostileToBld']) wrap(Combat, k, function (was, a) { return TR.hold ? false : pass.call(this, was, a); });
      wrap(Combat, 'acquire', function (was, a) { return TR.hold ? undefined : pass.call(this, was, a); });
      wrap(Combat, 'raiderSeek', function (was, a) { a[0].stallT = 0; if (TR.hold) return; return pass.call(this, was, a); });
      wrap(Combat, 'raiderLeave', () => {}); wrap(Combat, 'maybeWave', () => {}); wrap(G, 'tickRaiderCamps', () => {}); wrap(G, 'barbEase', () => false);
      for (const k of ['grazeIdle', 'wildIdle']) wrap(Units, k, function (was, a) { return TR.hold ? undefined : pass.call(this, was, a); });
      // nothing ends the scene, and nothing of it is anybody's save
      // (a town with no villagers is a set waiting to be dressed: no survivors walk in)
      wrap(G, 'dayTick', function (was, a) { TR._day = true; try { return pass.call(this, was, a); } finally { TR._day = false; } });
      wrap(Bld, 'spawnSpotAt', function (was, a) { return TR._day ? null : pass.call(this, was, a); });
      // the game's own read-outs over people and buildings (health, numbers, the crowd's head-count)
      for (const k of ['bar', 'bldHpBar', 'float']) wrap(R, k, function (was, a) { return TR.bars ? pass.call(this, was, a) : undefined; });
      wrap(G, 'end', () => {}); wrap(G, 'checkDoom', () => {}); wrap(G, 'updateVisibility', function (was, a) { G.freeVis = true; return pass.call(this, was, a); });
      if (window.Backend) { wrap(Backend, 'autosaveNow', async () => false); wrap(Backend, 'snapshotLocal', () => {}); }
      if (window.Prologue) { Prologue.active = () => false; Prologue.fresh = () => false; }
      window.addEventListener('keydown', e => {
        if (!live() || Screens.current !== 'playing' || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
        const k = e.key.toLowerCase(); let hit = true;
        if (k === 'u') this.setClean(!this.clean);
        else if (k === 'n') this.click('light');
        else if (k === 'z') this.glide(1);
        else if (k === 'x') this.glide(-1);
        else if (k === 'r') this.click('home');
        else if (k === 'escape' && this.tool) this.arm(null);
        else hit = false;
        if (hit) { e.preventDefault(); e.stopImmediatePropagation(); }
      }, true);
      // no keyboard on a phone: three fingers down brings the screen back
      const down = new Set(); window.addEventListener('pointerdown', e => { down.add(e.pointerId); if (this.clean && down.size >= 3) this.setClean(false); }, true);
      for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, e => down.delete(e.pointerId), true);
      let idle; const cur = () => { document.body.classList.remove('trailer-still'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('trailer-still'), 1200); };
      window.addEventListener('pointermove', cur, true); cur();
      this.pointer();
      const hide = ['#topbar', '#bottombar', '#miniWrap', '#miniToggle', '#armyBar', '#toasts', '#placeUI', '#testBadge', '#wonderWarn', '#feelTip', '#dkTimers', '#trPanel'].map(s => 'body.trailer-clean ' + s).join(',');
      const st = el('style'); st.textContent = hide + '{display:none!important}body.trailer-still.trailer-clean,body.trailer-still.trailer-clean *{cursor:none!important}body.tr-armed #c{cursor:crosshair!important}body:not(.ingame) #trPanel{display:none}@media(min-width:700px){body.tr-open #toasts{left:304px!important}}' +
        '#trPanel{position:fixed;left:8px;top:calc(var(--hud-top,62px) + 6px);width:286px;max-height:calc(100vh - var(--hud-top,62px) - 116px);display:flex;flex-direction:column;gap:5px;z-index:40;box-sizing:border-box;padding:8px;background:#20160ef2;border:1px solid #a87c36;box-shadow:0 0 0 3px #0c0804,0 8px 30px #0009;color:#f0e2c0;font:13px/1.2 Georgia,serif;user-select:none;-webkit-user-select:none}' +
        '#trPanel.fold{width:auto;padding:4px}#trPanel button{font:inherit;color:#f0e2c0;background:#33241580;border:1px solid #6d5024;padding:6px 3px;cursor:pointer;min-width:0}#trPanel button:hover{border-color:#d9a94e}#trPanel button.on{background:#a8711f;border-color:#ffdc8c;color:#fff7e0}#trPanel .gold{border-color:#d9a94e;color:#ffdc8c}#trPanel .red{border-color:#a4482f;color:#ffb9a0}#trPanel .red.on{background:#8d2f1b}' +
        '#trPanel .hd{display:flex;gap:5px;align-items:center}#trPanel .hd b{flex:1;font-size:15px;color:#ffdc8c}#trPanel .hd button{padding:5px 8px}#trPanel .row{display:grid;gap:4px;grid-auto-flow:column;grid-auto-columns:1fr}#trPanel .lb{display:flex;flex-wrap:wrap;align-items:center}#trPanel .lb i{width:62px;color:#cdb487;font-style:normal}#trPanel .lb button{flex:1 0 auto;padding:4px 6px}' +
        '#trPanel .tb{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;overflow-y:auto;min-height:90px;flex:1 1 auto}#trPanel .pic{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11.5px;padding:3px 1px}#trPanel .pic canvas{width:44px;height:44px}#trPanel .wide{padding:10px 3px}#trPanel .msg{min-height:31px;color:#ffdc8c;font-size:12px}#trPanel .gr{color:#cdb487;font-size:12px}' +
        '#trCard{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(5,8,18,.5);font:16px/1.45 Georgia,serif;color:#f4e6c4;cursor:pointer}#trCard>div{background:#20160e;border:1px solid #b98a3c;box-shadow:0 0 0 4px #0c0804,0 20px 60px #000;padding:22px 30px;max-width:min(560px,86vw)}#trCard h1{font:600 21px Cinzel,Georgia,serif;margin:0 0 10px;letter-spacing:.05em}#trCard p{margin:6px 0}#trCard b{display:inline-block;min-width:24px;text-align:center;border:1px solid #7a5a28;padding:0 6px;margin-right:9px;color:#ffd98a}#trCard .w,#trCard .g{margin-top:14px;color:#ffd98a}#trCard .g,#trCard.ok .w{display:none}#trCard.ok .g{display:block}';
      document.head.appendChild(st);
    },
    card() {
      const c = el('div'); c.id = 'trCard';
      c.innerHTML = '<div><h1>Your trailer stage</h1><p>The Director panel on the left places any unit or building, yours or theirs. Everyone holds still until you say so.</p><p><b>U</b>hide everything on screen, for recording (U again brings it back; on a phone, three fingers)</p><p><b>N</b>night or day, over ten seconds</p><p><b>Z</b><b>X</b>slow camera move in, or out</p><p><b>R</b>back to the main shot</p><p class="w">Painting the scene…</p><p class="g">Ready. Click to start.</p></div>';
      const go = e => { e.preventDefault(); e.stopPropagation(); if (!this.ready) return; c.remove(); window.removeEventListener('keydown', key, true); }, key = e => { if (['Enter', ' ', 'Escape'].includes(e.key)) go(e); };
      c.addEventListener('click', go); window.addEventListener('keydown', key, true); document.body.appendChild(c);
      const t0 = performance.now(), whole = () => performance.now() - t0 > 25000 || (Assets.artReady() && (!window.TerrainX || !TerrainX.viewFrac || TerrainX.viewFrac() >= 1));
      const wait = () => { if (!whole()) { setTimeout(wait, 120); return; } this.ready = true; c.classList.add('ok'); if (q.get('card') === '0') c.remove(); }; setTimeout(wait, 400);
    },
    start() {
      this.wire(); if (window.Boot && Boot.hold) Boot.hold();
      const go = () => {
        if (!(window.Screens && Screens.current === 'title' && typeof S !== 'undefined' && S)) { setTimeout(go, 60); return; }
        this.framing = true; this.found(); this.frame(); Screens.enterGame();
        const seat = () => { if (Screens.current !== 'playing') { this.frame(); setTimeout(seat, 30); return; } this.light(); this.frame(); this.framing = false; this.build(); this.card(); };
        seat();
      };
      window.addEventListener('load', () => setTimeout(go, 0));
    },
  };
  TR.start();
})();
