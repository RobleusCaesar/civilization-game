/* THE TERRAIN COMPOSITOR (V4) — THE MAIN-THREAD SIDE. Needs js/terrain-core.js
   (TCCore, TCWorkerMain) loaded first; see TERRAIN V4 in CLAUDE.md.
   The main thread does only what needs the page: it rasterises the game's
   traced coastline into a signed distance field, measures the tile fields,
   draws the trees' shade mask with the game's own stamps, and hands all of it
   to a pool of workers that compose the ground in 8x8-tile chunks. Chunks come
   back as bitmaps; until one arrives a quarter-size thumbnail of it (or a flat
   tile colour) stands in. The water's movement is a light per-frame layer
   driven by masks each chunk returns. It draws ONLY: S is never written, and
   every rule (paths, placement, collision, fog) still reads the tile map. */
(function () {
  const TS = 64, CH = 8, SDF_F = 16, N = 512, TL = 32, LT = 16;   // LT: thumbnail px per tile
  const TX = window.TerrainX = {
    on: false, opt: {}, chunks: new Map(), dirty: new Set(), pending: new Map(), gen: new Map(),
    stats: { ms: [], recv: 0, thumbs: 0 }, workers: [], rr: 0, core: null,
    MAX_CHUNKS: 24,
    /* frames slower than LIFE_SLOW_MS (smoothed, while a world is played) and the
       water recomposes at most LIFE_SLOW_HZ times a second for the next 8 s (drawWaterLife) */
    LIFE_SLOW_MS: 40, LIFE_SLOW_HZ: 6,

    // ---- the world the core needs ---------------------------------------------------
    terr() { return S.map.seenTerrain || S.map.terrain; },
    Tcodes() { const o = {}; for (const k of ['WATER', 'MOAT', 'FOREST', 'FERTILE', 'MOUNTAIN', 'HILLS', 'PEBBLES', 'TRENCH', 'BARREN', 'RUIN', 'CAMP', 'MOUND', 'STUMPS', 'GRASS', 'MARSH', 'BOG', 'PAVE', 'SINK']) o[k] = T[k]; return o; },
    /* THE LANDFORMS (js/landforms.js): which marsh, bog, pavement or sinkhole each tile belongs to, handed
       to the core with the world. Their pools are cut into the same distance field the lakes are, so the
       core gives them a depth, a bed and a shore; no rule reads them. Null on a world without any. */
    _lf() {
      const LF = typeof Landforms !== 'undefined' ? Landforms : null; if (!LF) return null;
      const terr = this.terr(), W = CFG.W, H = CFG.H, reg = window.TerrainV5 && TerrainV5.current ? TerrainV5.current() : null;
      let sig = this.seed + '|' + W + '|' + reg; for (let i = 0; i < terr.length; i++) if (terr[i] >= T.MARSH) sig += ',' + i + ':' + terr[i];
      if (this._lfSig === sig) return this.LF;
      this._lfSig = sig; this.LF = LF.world(terr, W, H, this.seed, reg);
      return this.LF;
    },
    edt(f, w, h) {
      const INF = 1e20, n = Math.max(w, h), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), out = new Float64Array(w * h);
      for (let i = 0; i < w * h; i++) out[i] = f[i] ? 0 : INF;
      const run = (len) => {
        let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
        for (let q = 1; q < len; q++) {
          let s;
          for (;;) { const r = v[k]; s = ((g[q] + q * q) - (g[r] + r * r)) / (2 * q - 2 * r); if (s <= z[k] && k > 0) { k--; continue; } if (s <= z[k]) k = -1; break; }
          k++; v[k] = q; z[k] = k === 0 ? -INF : s; z[k + 1] = INF;
        }
        k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + g[r]; }
      };
      for (let x = 0; x < w; x++) { for (let q = 0; q < h; q++) g[q] = out[q * w + x]; run(h); for (let q = 0; q < h; q++) out[q * w + x] = d[q]; }
      for (let y = 0; y < h; y++) { const o = y * w; for (let q = 0; q < w; q++) g[q] = out[o + q]; run(w); for (let q = 0; q < w; q++) out[o + q] = d[q]; }
      return out;
    },
    // the coast as a signed distance (world px, + land), clamped at CAP; rasterised in
    // fixed blocks on a global grid so a windowed rebuild is bit-identical to a full one
    buildSDF(win) {
      const t0 = performance.now(), W = CFG.W, H = CFG.H, SW_ = W * SDF_F, SH_ = H * SDF_F, CAP = 150, MT = Math.ceil(CAP / TL) + 1;
      let ix0 = 0, iy0 = 0, ix1 = W, iy1 = H;
      if (win && this.sdf && this.sw === SW_) { ix0 = Math.max(0, win[0]); iy0 = Math.max(0, win[1]); ix1 = Math.min(W, win[2]); iy1 = Math.min(H, win[3]); } else win = null;
      const wx0 = win ? Math.max(0, ix0 - MT) : 0, wy0 = win ? Math.max(0, iy0 - MT) : 0, wx1 = win ? Math.min(W, ix1 + MT) : W, wy1 = win ? Math.min(H, iy1 + MT) : H;
      const sw = (wx1 - wx0) * SDF_F, sh = (wy1 - wy0) * SDF_F, BS = 256, nbx = Math.ceil(SW_ / BS), nby = Math.ceil(SH_ / BS);
      if (!win || !this._mask || this._mask.length !== SW_ * SH_) this._mask = new Uint8Array(SW_ * SH_);
      const mask = this._mask, path = R.waterBodyPath();
      const rb = this._rbc || (this._rbc = document.createElement('canvas')); rb.width = BS; rb.height = BS;
      const rg = rb.getContext('2d', { willReadFrequently: true });
      const bx0 = win ? Math.floor(ix0 * SDF_F / BS) : 0, by0 = win ? Math.floor(iy0 * SDF_F / BS) : 0, bx1 = win ? Math.ceil(ix1 * SDF_F / BS) : nbx, by1 = win ? Math.ceil(iy1 * SDF_F / BS) : nby;
      for (let by = by0; by < by1; by++) for (let bx = bx0; bx < bx1; bx++) {
        rg.setTransform(1, 0, 0, 1, 0, 0); rg.clearRect(0, 0, BS, BS);
        rg.setTransform(SDF_F / TL, 0, 0, SDF_F / TL, -bx * BS, -by * BS); rg.fillStyle = '#fff'; rg.fill(path);
        const a = rg.getImageData(0, 0, BS, BS).data;
        for (let y = 0; y < BS; y++) { const Y = by * BS + y; if (Y >= SH_) break; for (let x = 0; x < BS; x++) { const X = bx * BS + x; if (X >= SW_) break; mask[Y * SW_ + X] = a[(y * BS + x) * 4 + 3] > 127 ? 1 : 0; } }
      }
      const LF = this._lf();
      if (LF) {
        const core = this.core || (this.core = TCCore()); core.seed = this.seed; core.W = W; core.H = H; core.LF = LF;
        for (let ty = Math.floor(by0 * BS / SDF_F); ty < Math.min(H, Math.ceil(by1 * BS / SDF_F)); ty++) for (let tx = Math.floor(bx0 * BS / SDF_F); tx < Math.min(W, Math.ceil(bx1 * BS / SDF_F)); tx++) {
          const id = LF.O[ty * W + tx]; if (!id || LF.inst[id].k === 3) continue;
          for (let y = 0; y < SDF_F; y++) { const row = (ty * SDF_F + y) * SW_ + tx * SDF_F, v = ty + (y + 0.5) / SDF_F; for (let x = 0; x < SDF_F; x++) if (core.lfWet(id, tx + (x + 0.5) / SDF_F, v)) mask[row + x] = 1; }
        }
      }
      const wet = new Uint8Array(sw * sh), dry = new Uint8Array(sw * sh);
      for (let y = 0; y < sh; y++) { const o = (y + wy0 * SDF_F) * SW_ + wx0 * SDF_F, r = y * sw; for (let x = 0; x < sw; x++) { const w = mask[o + x]; wet[r + x] = w; dry[r + x] = 1 - w; } }
      const dW = this.edt(wet, sw, sh), dD = this.edt(dry, sw, sh), k = TL / SDF_F;
      const S_ = win ? this.sdf : new Float32Array(SW_ * SH_);
      for (let y = (iy0 - wy0) * SDF_F; y < (iy1 - wy0) * SDF_F; y++) for (let x = (ix0 - wx0) * SDF_F; x < (ix1 - wx0) * SDF_F; x++) {
        const i = y * sw + x; let v = wet[i] ? -(Math.sqrt(dD[i]) - 0.5) * k : (Math.sqrt(dW[i]) - 0.5) * k;
        if (v > CAP) v = CAP; else if (v < -CAP) v = -CAP;
        S_[(y + wy0 * SDF_F) * SW_ + x + wx0 * SDF_F] = v;
      }
      this.sdf = S_; this.sw = SW_; this.sh = SH_;
      this.stats.sdf = performance.now() - t0;
      return win ? [ix0 * SDF_F, iy0 * SDF_F, (ix1 - ix0) * SDF_F, (iy1 - iy0) * SDF_F] : null;
    },
    buildFields() {
      const W = CFG.W, H = CFG.H, terr = this.terr(), F = {};
      /* A FIELD WHOSE GROUND DID NOT MOVE IS KEPT (build 276): every edit rebuilt
         every distance field, so a tree felled re-ran the mountain's, the rock's
         and the water's transforms and the water's labelling too — a stutter each
         time a hand spent a tile. Each field is keyed on the mask it is made from
         and handed back unchanged (the same array) while that mask is the same:
         byte for byte what a rebuild would make. */
      const keep = this._fKeep || (this._fKeep = {}), prev = this.F || null;
      const same = (k, f) => { const o = keep[k]; if (!o || o.length !== f.length) return false; for (let i = 0; i < f.length; i++) if (o[i] !== f[i]) return false; return true; };
      const mk = (pred, key) => {
        const f = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) f[i] = pred(terr[i], i) ? 1 : 0;
        if (key && prev && prev[key] && same(key, f)) return prev[key];
        const d = this.edt(f, W, H), o = new Float32Array(W * H); for (let i = 0; i < W * H; i++) o[i] = Math.sqrt(d[i]);
        if (key) keep[key] = f;
        return o;
      };
      /* (v9) a CRAG on the high ground (js/crags.js) is a mountain to every rule but stands on the plateau's own
         ground: its picture is the rock, so no talus apron or rocky ground is spread round it */
      const crag = typeof Crags !== 'undefined' && Crags.mask ? Crags.mask(W, H) : null;
      const mtnT = (t, i) => t === T.MOUNTAIN && !(crag && crag[i]);
      F.dForest = mk(t => t === T.FOREST || t === T.FERTILE, 'dForest');
      F.dMtn = mk(mtnT, 'dMtn');
      F.dRock = mk((t, i) => t === T.HILLS || mtnT(t, i) || t === T.PEBBLES || t === T.CLIFF || t === T.PAVE || t === T.SINK, 'dRock');
      // THE TERRACES: each tier's grass a little lighter and drier than the one below it
      // (a ramp halfway between its two tiers). Absent on a flat world, so its chunks are
      // byte for byte what they were.
      if (S.map && S.map.tiered && S.map.elev && typeof Tiers !== 'undefined' && (TIER.CORE_LIFT || TIER.CORE_DRY)) {
        const e = S.map.elev, tz = new Float32Array(W * H);
        for (let i = 0; i < W * H; i++) tz[i] = terr[i] === T.RAMP ? Math.max(0, e[i] - 0.5) : e[i];
        F.tz = tz; F.tzK = Float32Array.of(TIER.CORE_LIFT, TIER.CORE_DRY);
      }
      /* THE HIGH GROUND IS BARREN (operator, scoring v2: "the plateau looks the same as below,
         maybe it should tend more rocky ground and barren, less vegetation"): F.tb, per tile, how
         barren it is — BARREN_BASE over a whole tier, rising to 1 at its edge over BARREN_FADE
         tiles, a little more a tier higher; a hidden clearing in a wood is spared (the trees keep
         it green). A smooth field (the step itself is the painter's rock), so the core's ground
         eases from the rocky lip into the tier; the low ground has none. */
      if (S.map && S.map.tiered && S.map.elev && typeof Tiers !== 'undefined' && TIER.BARREN && Tiers.barrenField) {
        const tb = Tiers.barrenField(S.map.elev, terr, W, H);
        for (let i = 0; i < W * H; i++) if (tb[i]) tb[i] *= Math.max(0.3, Math.min(1, (F.dForest[i] - 0.5) / 2.5));
        // (v7d) at four samples a tile, each on the tier the painter's own drop puts it on: the core's ground
        // steps along the drawn cliff, never down a tile's edge (Tiers.barrenFine; tbK[2] says how fine)
        let fine = Tiers.barrenFine ? 4 : 1, tbF = tb;
        // a fault in the painter's lines costs the field its fine steps, never the V4 ground (Tiers.fault)
        if (fine > 1) { try { tbF = Tiers.barrenFine(tb, S.map.elev, terr, W, H, fine); } catch (e) { fine = 1; tbF = tb; if (Tiers.fault) Tiers.fault(e, -1, -1); } }
        F.tb = tbF;
        F.tbK = Float32Array.of(TIER.BARREN_DRY, TIER.BARREN_GEO, fine, TIER.BARREN_CAP);
      }
      /* (v8) THE SHORE'S ROCK AS A SHARE, NOT A DISC: the core called a stretch of shore rocky by its distance to the
         nearest rock tile, so one stone at the water's edge made a round patch of steeper, darker water about it (a dark
         half-disc on the lake). Now: how much of the land round each point is rock (stone, a quarry's rubble, a mountain,
         a cliff), the water left out of the count and the whole eased a few times — a lone stone barely moves it, a cliff
         along the shore makes it rocky, and a stretch's ends fade out over a couple of tiles */
      {
        const rk = new Float32Array(W * H), ld = new Float32Array(W * H), rm = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) { const v = terr[i]; if (v === T.WATER || v === T.MOAT) continue; ld[i] = 1; rm[i] = 1; if (v === T.HILLS || mtnT(v, i) || v === T.PEBBLES || v === T.CLIFF) { rk[i] = 1; rm[i] = 2; } }
        if (prev && prev.rockS && same('rockS', rm)) F.rockS = prev.rockS;
        else {
          const a = this.blurT(rk, W, H, 3), b = this.blurT(ld, W, H, 3), o = new Float32Array(W * H);
          for (let i = 0; i < W * H; i++) o[i] = b[i] > 0.02 ? a[i] / b[i] : 0;
          F.rockS = o; keep.rockS = rm;
        }
      }
      /* (v8) THE WATER UNDER A CLIFF RUNS DEEP: how tall a wall of rock stands over the water here (a cliff tile beside
         the water, its tier and a second course where the wall stands two tiles tall), spread over the water and eased
         along the shore — high at the wall's foot, gone two or three tiles out, fading out along the coast past the
         wall's ends; a lone rock barely registers. The core steepens and deepens the water by it: the dark water at a
         cliff's foot is the lake's own depth, continuous with the rest of it */
      if (S.map && S.map.tiered && S.map.elev) {
        const e = S.map.elev, sd = new Float32Array(W * H), wetT = v => v === T.WATER || v === T.MOAT; let any = false;
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          const i = y * W + x; if (terr[i] !== T.CLIFF) continue;
          if (!wetT(terr[i - 1]) && !wetT(terr[i + 1]) && !wetT(terr[i - W]) && !wetT(terr[i + W])) continue;
          const tall = terr[i - W] === T.CLIFF && e[i - W] === e[i] ? 1 : 0;
          sd[i] = Math.min(3, e[i] + 1 + tall) / 3; any = true;
        }
        if (any) { const c = this.blurT(sd, W, H, 4); for (let i = 0; i < W * H; i++) c[i] = Math.min(1, c[i] * 4); F.cliffW = c; }
      }
      /* (v8) THE MOUNTAIN'S APRON STAYS AT ITS FOOT ON HIGH GROUND (operator, the v8 brief: "plateau grass should blend
         naturally into the surrounding grassland … avoid uniform green rectangles"): the core turns the ground within two
         and a half tiles of a mountain to its talus, and on a plateau round a range that was most of the top — a pale
         platform. On raised ground its distance reads TIER.APRON_UP times as far (the apron about a tile wide), eased over
         the plateau's edge; the low ground keeps the whole apron */
      if (S.map && S.map.tiered && S.map.elev && typeof TIER !== 'undefined' && TIER.APRON_UP > 1) {
        const e = S.map.elev, a = new Float32Array(W * H);
        for (let i = 0; i < W * H; i++) a[i] = e[i] > 0 && !mtnT(terr[i], i) ? Math.min(8, F.dMtn[i] * TIER.APRON_UP) : F.dMtn[i];
        F.dAp = this.blurT(a, W, H, 1);
      }
      F.dMoat = mk(t => t === T.MOAT, 'dMoat');
      F.dSea = mk(t => t === T.WATER, 'dSea');
      F.dWet = mk(t => t === T.WATER || t === T.MOAT || t === T.MARSH || t === T.BOG, 'dWet');
      // each body of water: how deep it can get (its deepest tile's distance to land), spread onto its shore
      const wm = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) wm[i] = terr[i] === T.WATER ? 1 : terr[i] === T.MOAT ? 2 : terr[i] >= T.MARSH ? terr[i] : 0;
      if (prev && prev.bodyD && same('bodyD', wm)) {
        F.bodyD = prev.bodyD;
        this.F = F;
        this.blds = (S.buildings || []).filter(b => b.key !== 'wall' && b.key !== 'gate' && b.key !== 'raidercamp' && b.key !== 'road').map(b => ({ x: b.x, y: b.y, s: Bld.size(b), tc: b.key === 'tc', key: b.key }));
        return;
      }
      keep.bodyD = wm;
      const wet = t => t === T.WATER || t === T.MOAT, lab = new Int32Array(W * H).fill(-1), deep = [];
      const dIn = this.edt(Uint8Array.from(terr, t => wet(t) ? 0 : 1), W, H);
      for (let i = 0; i < W * H; i++) {
        if (!wet(terr[i]) || lab[i] >= 0) continue;
        const id = deep.length; let mx = 0; const st = [i]; lab[i] = id;
        while (st.length) { const q = st.pop(); mx = Math.max(mx, Math.sqrt(dIn[q])); const x = q % W, y = (q / W) | 0;
          for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, ny = y + b; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const nq = ny * W + nx; if (lab[nq] < 0 && wet(terr[nq])) { lab[nq] = id; st.push(nq); } } }
        deep.push(mx);
      }
      const bd = new Float32Array(W * H).fill(4), seen = new Int32Array(W * H).fill(-1); let fr = [];
      // a landform's pool is a pond's depth, whatever lies beside it
      for (let i = 0; i < W * H; i++) if (terr[i] === T.MARSH || terr[i] === T.BOG || terr[i] === T.SINK) { bd[i] = 1; seen[i] = 0; fr.push(i); }
      for (let i = 0; i < W * H; i++) if (lab[i] >= 0) { bd[i] = deep[lab[i]]; seen[i] = 0; fr.push(i); }
      for (let r = 1; r <= 4 && fr.length; r++) { const nx_ = [];
        for (const q of fr) { const x = q % W, y = (q / W) | 0;
          for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx = x + a, ny = y + b; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const nq = ny * W + nx; if (seen[nq] < 0) { seen[nq] = r; bd[nq] = bd[q]; nx_.push(nq); } } }
        fr = nx_; }
      F.bodyD = bd;
      this.F = F;
      this.blds = (S.buildings || []).filter(b => b.key !== 'wall' && b.key !== 'gate' && b.key !== 'raidercamp' && b.key !== 'road').map(b => ({ x: b.x, y: b.y, s: Bld.size(b), tc: b.key === 'tc', key: b.key }));
    },
    // a tile field eased n times by the binomial 3x3 (its edges held): spreads a value over about a tile a pass
    blurT(a, W, H, n) {
      let cur = Float32Array.from(a), nx = new Float32Array(W * H);
      for (let it = 0; it < n; it++) {
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          let acc = 0, ws = 0;
          for (let dy = -1; dy <= 1; dy++) { const yy = y + dy < 0 ? 0 : y + dy >= H ? H - 1 : y + dy;
            for (let dx = -1; dx <= 1; dx++) { const xx = x + dx < 0 ? 0 : x + dx >= W ? W - 1 : x + dx, w = (dx ? 1 : 2) * (dy ? 1 : 2); acc += cur[yy * W + xx] * w; ws += w; } }
          nx[y * W + x] = acc / ws;
        }
        const t = cur; cur = nx; nx = t;
      }
      return cur;
    },
    // trees and stones, drawn with the game's own stamps into a 1-bit mask at world px
    buildShade(win) {
      const W = CFG.W, H = CFG.H, sw = W * TL, sh = H * TL;
      if (!this.shade || this.shW !== sw || !win) { this.shade = new Uint8Array(sw * sh); this.shW = sw; this.shH = sh; win = [0, 0, W, H]; }
      const [tx0, ty0, tx1, ty1] = [Math.max(0, win[0]), Math.max(0, win[1]), Math.min(W, win[2]), Math.min(H, win[3])];
      const x0 = tx0 * TL, y0 = ty0 * TL, w = (tx1 - tx0) * TL, h = (ty1 - ty0) * TL;
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = false; g.translate(-x0, -y0);
      if (R._stampMode && R._stampMode()) R.clipBoard(g, () => R.forestStampBand(g, Math.max(0, ty0 - 2), Math.min(H, ty1 + 3), true));
      const a = g.getImageData(0, 0, w, h).data;
      for (let y = 0; y < h; y++) { const o = (y0 + y) * sw + x0; for (let x = 0; x < w; x++) this.shade[o + x] = a[(y * w + x) * 4 + 3] > 60 ? 1 : 0; }
      return [x0, y0, w, h];
    },
    world() { return { seed: this.seed, W: CFG.W, H: CFG.H, T: this.Tcodes(), terr: Uint8Array.from(this.terr()), sdf: this.sdf, sw: this.sw, sh: this.sh, F: this.F, blds: this.blds, shade: this.shade, shW: this.shW, shH: this.shH, LF: this._lf() }; },

    // ---- workers -------------------------------------------------------------------------
    /* A WIDE WINDOW OPENS WITH MORE HANDS (build 280, tests/terrain-v4.mjs §12): a
       desktop's opening view is about twenty chunks where a phone's is six, and
       one or two workers had painted a handful of them by the time the press
       gave up waiting, so a new player on a laptop began on flat squares. While
       a world opens, a wide window with a mouse has up to OPEN_HANDS workers (a
       core left for the game); once its view is all real ground the extra ones
       are let go (_letGo), and the world is played with the hands it always
       had. A phone, and a page that names its own number, keep theirs. */
    OPEN_HANDS: 4,
    _hands() {
      const hc = navigator.hardwareConcurrency || 2, n = Math.max(1, Math.min(this.opt.workers || (hc <= 4 ? 1 : 2), hc - 1));
      let wide = false; try { wide = !this.opt.workers && window.innerWidth >= 900 && matchMedia('(pointer: fine)').matches; } catch (e) {}
      return { play: n, open: wide ? Math.max(n, Math.min(this.OPEN_HANDS, hc - 1)) : n };
    },
    _letGo() {
      const n = this._hands_.play;
      for (let i = this.workers.length - 1; i >= n; i--) if (!this.workers[i].busy) { this.workers[i].terminate(); this.workers.splice(i, 1); }
      if (this.workers.length <= n) this._extra = false;
    },
    startWorkers() {
      for (const w of this.workers) w.terminate();
      this.workers = [];
      if (this.opt.noWorkers || typeof Worker === 'undefined') return;
      const src = TCCore.toString() + '\n' + TCWorkerMain.toString() + '\nTCWorkerMain();';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const n = (this._hands_ = this._hands()).open; this._extra = n > this._hands_.play; this._viewIn = false;
      for (let i = 0; i < n; i++) {
        const w = new Worker(url); w.busy = 0;
        w.onmessage = e => this.onChunk(w, e.data);
        w.postMessage({ type: 'world', world: this.world() });
        this.workers.push(w);
      }
    },
    sendPatch(p) { for (const w of this.workers) w.postMessage({ type: 'patch', patch: p }); this.core.patch(p); },
    request(cx, cy) {
      const k = cx + ',' + cy; if (this.pending.has(k)) return;
      const g = (this.gen.get(k) || 0); this.pending.set(k, g);
      if (!this.workers.length) { this._sync = this._sync || []; this._sync.push([cx, cy, k, g]); return; }
      // the least busy worker (one about to be let go is given nothing more)
      let w = this.workers[0]; const n = this._viewIn ? Math.min(this._hands_.play, this.workers.length) : this.workers.length;
      for (let i = 1; i < n; i++) if (this.workers[i].busy < w.busy) w = this.workers[i];
      w.busy++; w.postMessage({ type: 'chunk', cx, cy, key: k, gen: g });
    },
    onChunk(w, m) {
      w.busy = Math.max(0, w.busy - 1);
      if (m.type !== 'chunk') return;
      this.stats.ms.push(m.ms); this.stats.recv++;
      if ((this.gen.get(m.key) || 0) !== m.gen) { this.pending.delete(m.key); return; }   // superseded by an edit
      (this._arrive || (this._arrive = [])).push(m);
    },
    // finished chunks wait their turn: one is taken in per frame, the ones in view first
    takeArrivals() {
      const q = this._arrive; if (!q || !q.length) return;
      const vis = new Set(this.viewChunks(0).map(([a, b]) => a + ',' + b)); let i = q.findIndex(m => vis.has(m.key)); if (i < 0) i = 0;
      const m = q.splice(i, 1)[0];
      if ((this.gen.get(m.key) || 0) !== m.gen) { this.pending.delete(m.key); if (m.bitmap && m.bitmap.close) m.bitmap.close(); if (m.thumb && m.thumb.close) m.thumb.close(); return; }
      let img = m.bitmap;
      if (!img) { const c = document.createElement('canvas'); c.width = N; c.height = N; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.buf.buffer), N, N), 0, 0); img = c; }
      this.store(m.key, img, m.anim, m.thumb);
    },
    store(k, img, anim, thumb) {
      this.pending.delete(k); this.dirty.delete(k);
      const old = this.chunks.get(k); if (old) this.release(old, img);
      this.chunks.delete(k); this.chunks.set(k, { img, anim: this.masks(anim) }); this._maskGen = (this._maskGen | 0) + 1;
      // keep a quarter-size copy as the stand-in for this square
      const [cx, cy] = k.split(',').map(Number), tg = this.thumb.getContext('2d');
      tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = 'medium';
      tg.drawImage(thumb || img, cx * CH * LT, cy * CH * LT, CH * LT, CH * LT); if (thumb && thumb.close) thumb.close(); this.stats.thumbs++; (this._th || (this._th = new Set())).add(k);
      this.evict();
    },
    release(c, keepImg) {
      if (c.img && c.img.close && c.img !== keepImg) c.img.close();
      for (const m of [c.anim && c.anim.cm, c.anim && c.anim.sm]) if (m && m[0] && m[0].close) m[0].close();
    },
    // the main-thread path hands masks back as arrays: make them canvases cropped like the worker's
    masks(a) {
      if (!a || a.cm !== undefined) return a;
      const span = N / 2, mk = (arr, minSum) => {
        if (!arr) return null; let x0 = span, y0 = span, x1 = -1, y1 = -1, sum = 0;
        for (let y = 0; y < span; y++) for (let x = 0; x < span; x++) { const v = arr[y * span + x]; if (v) { sum += v; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        if (sum <= minSum) return null;
        const w = x1 - x0 + 1, h = y1 - y0 + 1, c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'), id = g.createImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) id.data[(y * w + x) * 4 + 3] = arr[(y0 + y) * span + x0 + x];
        g.putImageData(id, 0, 0); return [c, x0, y0, w, h];
      };
      a.cm = mk(a.mask, 255 * 40); a.sm = mk(a.smask, 255 * 20); a.mask = null; a.smask = null; return a;
    },
    evict() {
      if (this.chunks.size <= this.MAX_CHUNKS) return;
      const keep = new Set((this._want || []).map(([a, b]) => a + ',' + b));
      for (const k of [...this.chunks.keys()]) { if (this.chunks.size <= this.MAX_CHUNKS) break; if (keep.has(k)) continue; this.release(this.chunks.get(k)); this.chunks.delete(k); }
    },
    // a flat colour per tile until the thumbnails arrive
    paintThumbBase() {
      const W = CFG.W, H = CFG.H, terr = this.terr();
      this.thumb = this.thumb || document.createElement('canvas'); this.thumb.width = W * LT; this.thumb.height = H * LT;
      const g = this.thumb.getContext('2d'), col = t => t === T.WATER ? '#2f7b8c' : t === T.MOAT ? '#3d6e66' : t === T.FOREST ? '#2e5226' : t === T.MOUNTAIN ? '#6b6a5e' : t === T.MARSH ? '#3c5f45' : t === T.BOG ? '#54492f' : t === T.PAVE ? '#99968a' : t === T.SINK ? '#2c4a4c' : '#4b7c33';
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { g.fillStyle = col(terr[y * W + x]); g.fillRect(x * LT, y * LT, LT, LT); }
    },
    viewChunks(pad) {
      const z = R.cam.z, span = CH * TL, nC = Math.ceil(CFG.W / CH), nR = Math.ceil(CFG.H / CH);
      const x0 = R.cam.x, y0 = R.cam.y, x1 = x0 + R.viewW() / z, y1 = y0 + R.viewH() / z, out = [];
      for (let cy = Math.max(0, Math.floor(y0 / span) - pad); cy <= Math.min(nR - 1, Math.floor(y1 / span) + pad); cy++)
        for (let cx = Math.max(0, Math.floor(x0 / span) - pad); cx <= Math.min(nC - 1, Math.floor(x1 / span) + pad); cx++) out.push([cx, cy]);
      return out;
    },
    // ask for what the camera needs, nearest first; then, quietly, everything else (for the thumbnails)
    schedule() {
      this.takeArrivals();
      const now = performance.now(), cx0 = R.cam.x + R.viewW() / R.cam.z / 2, cy0 = R.cam.y + R.viewH() / R.cam.z / 2, span = CH * TL;
      const lc = this._schedCam; this._schedCam = [cx0, cy0, now];
      if (lc && now > lc[2]) { const k = Math.min(1, (now - lc[2]) / 100), vx = (cx0 - lc[0]) / (now - lc[2]), vy = (cy0 - lc[1]) / (now - lc[2]); this._vel = [(this._vel ? this._vel[0] : 0) * (1 - k) + vx * k, (this._vel ? this._vel[1] : 0) * (1 - k) + vy * k]; }
      const vel = this._vel || [0, 0], moving = Math.hypot(vel[0], vel[1]) > 0.05;
      if (moving) this._movedAt = now;
      // where the camera will be in ~0.6 s: the ring is asked for in that order
      const px = cx0 + vel[0] * 600, py = cy0 + vel[1] * 600;
      const vis = this.viewChunks(0), ring = this.viewChunks(2); this._want = ring;
      const cap = Math.max(1, this.workers.length) + 1, inflight = () => this.pending.size;
      const need = ring.filter(([a, b]) => { const k = a + ',' + b; return (!this.chunks.has(k) || this.dirty.has(k)) && !this.pending.has(k); });
      const visSet = new Set(vis.map(([a, b]) => a + ',' + b));
      if (this._extra && typeof Screens !== 'undefined' && Screens.current === 'playing') { if (!this._viewIn) this._viewIn = vis.every(([a, b]) => this.chunks.has(a + ',' + b)); if (this._viewIn) this._letGo(); }
      need.sort((A, B) => { const va = visSet.has(A[0] + ',' + A[1]) ? 0 : 1, vb = visSet.has(B[0] + ',' + B[1]) ? 0 : 1; if (va !== vb) return va - vb;
        return Math.hypot((A[0] + 0.5) * span - px, (A[1] + 0.5) * span - py) - Math.hypot((B[0] + 0.5) * span - px, (B[1] + 0.5) * span - py); });
      for (const [cx, cy] of need) { if (inflight() >= cap) break; this.request(cx, cy); }
      // the rest of the map, for the stand-ins: only while the camera rests and nothing is owed
      if (!this._warmDone && !need.length && inflight() === 0 && now - (this._movedAt || 0) > 700) {
        const nC = Math.ceil(CFG.W / CH), nR = Math.ceil(CFG.H / CH); this._warmQ = this._warmQ || (() => { const q = []; for (let y = 0; y < nR; y++) for (let x = 0; x < nC; x++) q.push([x, y]); q.sort((A, B) => Math.hypot((A[0] + 0.5) * span - cx0, (A[1] + 0.5) * span - cy0) - Math.hypot((B[0] + 0.5) * span - cx0, (B[1] + 0.5) * span - cy0)); return q; })();
        while (this._warmQ.length) { const [cx, cy] = this._warmQ.shift(); if (!this.chunks.has(cx + ',' + cy) && !this._thumbed(cx, cy)) { this.request(cx, cy); break; } }
        if (!this._warmQ.length) this._warmDone = true;
      }
      // no workers: build one chunk on this thread per frame
      if (this._sync && this._sync.length) { const [cx, cy, k, g] = this._sync.shift(); const r = this.core.chunk(cx, cy); const c = document.createElement('canvas'); c.width = N; c.height = N; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.buf.buffer), N, N), 0, 0); if ((this.gen.get(k) || 0) === g) this.store(k, c, r.anim); else this.pending.delete(k); }
    },
    _thumbed(cx, cy) { return this._th && this._th.has(cx + ',' + cy); },
    /* THE GROUND IS READY WHEN THE WORLD OPENS (G.frame, tests/terrain-v4.mjs
       §12). While a world waits behind its draft or its plaque nothing draws
       it, so schedule() — called from the draw — never asked for its ground,
       and the world opened on the flat stand-in. This asks for the view it
       will open on: a view the screen's size centred on (cx, cy) world px at
       zoom z, its own chunks first and then the ring schedule() would keep
       round it (kept here too, so the first draw finds it wanted). One
       arrival is taken in per call, requests stay under the in-flight cap,
       the warm queue is never started and nothing is drawn. Answers how many
       chunks it asked for (0 when V4 is not painting or has no workers). */
    prefetch(cx, cy, z, takeMs) {
      if (!this.on || !this.ready || !this.workers.length) return 0;
      // behind the plaque nothing else is drawn: take in what has arrived, a few ms of it
      this.takeArrivals();
      if (takeMs > 0) for (const t = performance.now() + takeMs; this._arrive && this._arrive.length && performance.now() < t;) this.takeArrivals();
      const span = CH * TL, nC = Math.ceil(CFG.W / CH), nR = Math.ceil(CFG.H / CH);
      const x0 = cx - R.viewW() / z / 2, y0 = cy - R.viewH() / z / 2, x1 = x0 + R.viewW() / z, y1 = y0 + R.viewH() / z;
      const ring = (pad) => {
        const out = [];
        for (let b = Math.max(0, Math.floor(y0 / span) - pad); b <= Math.min(nR - 1, Math.floor(y1 / span) + pad); b++)
          for (let a = Math.max(0, Math.floor(x0 / span) - pad); a <= Math.min(nC - 1, Math.floor(x1 / span) + pad); a++) out.push([a, b]);
        return out;
      };
      const vis = new Set(ring(0).map(([a, b]) => a + ',' + b)), want = ring(2);
      this._want = want;
      const need = want.filter(([a, b]) => { const k = a + ',' + b; return (!this.chunks.has(k) || this.dirty.has(k)) && !this.pending.has(k); });
      const d = ([a, b]) => Math.hypot((a + 0.5) * span - cx, (b + 0.5) * span - cy);
      need.sort((A, B) => ((vis.has(A[0] + ',' + A[1]) ? 0 : 1) - (vis.has(B[0] + ',' + B[1]) ? 0 : 1)) || d(A) - d(B));
      const cap = Math.max(1, this.workers.length) + 1;
      let asked = 0;
      for (const [a, b] of need) { if (this.pending.size >= cap) break; this.request(a, b); asked++; }
      return asked;
    },

    /* A WORLD THAT OPENS ON A GLIDE (the journey's establishing shot,
       Prologue.glideViews) shows several views in its first seconds, not one:
       the chunks of each [cx, cy, z] (world px, zoom), in the order shown,
       each view's nearest its own centre first, `pad` chunks round each — but
       THE VILLAGE FIRST of all (build 280): the ground round the middle of the
       view the glide comes to rest on, which is on screen all the way and is
       what everybody looks at. On a wide window that opened before its last
       chunks were in, the flat patch had been the village itself. */
    _viewsChunks(views, pad) {
      const span = CH * TL, nC = Math.ceil(CFG.W / CH), nR = Math.ceil(CFG.H / CH), seen = new Set(), out = [];
      if (views.length > 1) {
        const [ex, ey, ez] = views[views.length - 1], hw = R.viewW() / ez / 2, hh = R.viewH() / ez / 2, near = [];
        for (let b = Math.max(0, Math.floor((ey - hh) / span)); b <= Math.min(nR - 1, Math.floor((ey + hh) / span)); b++)
          for (let a = Math.max(0, Math.floor((ex - hw) / span)); a <= Math.min(nC - 1, Math.floor((ex + hw) / span)); a++) { const d = Math.hypot((a + 0.5) * span - ex, (b + 0.5) * span - ey); if (d <= span) near.push([a, b, d]); }
        near.sort((A, B) => A[2] - B[2]);
        for (const [a, b] of near) { seen.add(a + ',' + b); out.push([a, b]); }
      }
      for (const [cx, cy, z] of views) {
        const hw = R.viewW() / z / 2, hh = R.viewH() / z / 2, list = [];
        for (let b = Math.max(0, Math.floor((cy - hh) / span) - pad); b <= Math.min(nR - 1, Math.floor((cy + hh) / span) + pad); b++)
          for (let a = Math.max(0, Math.floor((cx - hw) / span) - pad); a <= Math.min(nC - 1, Math.floor((cx + hw) / span) + pad); a++) list.push([a, b]);
        const d = ([a, b]) => Math.hypot((a + 0.5) * span - cx, (b + 0.5) * span - cy);
        list.sort((A, B) => d(A) - d(B));
        for (const c of list) { const k = c[0] + ',' + c[1]; if (!seen.has(k)) { seen.add(k); out.push(c); } }
      }
      return out;
    },
    /* prefetch() for a glide: every view's ground asked for, in the order the
       glide shows them, and all of it kept from eviction until the first draw
       (build 207 — the journey opened on the stand-in where its glide began,
       because only the view it ends on was asked for) */
    prefetchViews(views, takeMs) {
      if (!this.on || !this.ready || !this.workers.length || !views || !views.length) return 0;
      this.takeArrivals();
      if (takeMs > 0) for (const t = performance.now() + takeMs; this._arrive && this._arrive.length && performance.now() < t;) this.takeArrivals();
      const order = this._viewsChunks(views, 1);
      this._want = order;
      const cap = Math.max(1, this.workers.length) + 1;
      let asked = 0;
      for (const [a, b] of order) {
        if (this.pending.size >= cap) break;
        const k = a + ',' + b;
        if ((!this.chunks.has(k) || this.dirty.has(k)) && !this.pending.has(k)) { this.request(a, b); asked++; }
      }
      return asked;
    },

    /* THE VILLAGE OPENS ON ITS OWN GROUND (Screens.enterGame, tests/terrain-v4.mjs
       §12): how much of the view the world will open on is real ground, 0..1 —
       the chunks under this camera, at the zoom enterGame has given it (or,
       `views` given, under every view of a glide). 1 when V4 is not the painter
       (the classic painters, the kill switch, a failure) or has no worker to
       paint with: then it has nothing of its own to wait for. */
    viewFrac(views) {
      if (!this.on || (this.ready && !this.workers.length)) return 1;
      if (!this.ready) return 0;
      const v = views && views.length ? this._viewsChunks(views, 0) : this.viewChunks(0); if (!v.length) return 1;
      let have = 0; for (const [a, b] of v) if (this.chunks.has(a + ',' + b)) have++;
      return have / v.length;
    },

    // ---- per frame -----------------------------------------------------------------------
    /* THE CHUNKS MEET WITHOUT A SEAM (R.snapper, tests/terrain-v4.mjs §13): a chunk's
       rect goes down on whole device pixels, or desktop Chrome's GPU canvas leaves a dark
       hairline where two chunks meet — a grid every eight tiles. */
    _snapper(g) { return R.snapper ? R.snapper(g) : (x, y, w, h) => [x, y, w, h]; },
    drawGround(g) {
      const span = CH * TL, sm = g.imageSmoothingEnabled, snap = this._snapper(g);
      // the pace the world is really drawn at (drawWaterLife's slow device), from a played world's frames alone
      const tNow = performance.now();
      if (typeof Screens !== 'undefined' && Screens.current === 'playing') {
        const iv = this._dgT ? tNow - this._dgT : 0;
        if (iv > 0 && iv < 250) this._dgIv = this._dgIv == null ? iv : this._dgIv + (iv - this._dgIv) * 0.05;
        this._dgT = tNow;
      } else this._dgT = 0;
      this.schedule();
      for (const [cx, cy] of this.viewChunks(0)) {
        const c = this.chunks.get(cx + ',' + cy), d = snap(cx * span, cy * span, span, span);
        if (c) { g.imageSmoothingEnabled = false; g.drawImage(c.img, d[0], d[1], d[2], d[3]); }
        else { g.imageSmoothingEnabled = true; const L = CH * LT; g.drawImage(this.thumb, cx * L, cy * L, L, L, d[0], d[1], d[2], d[3]); this.stats.standIn = (this.stats.standIn || 0) + 1; }
      }
      g.imageSmoothingEnabled = sm;
      if (this.opt.anim !== false) this.drawWaterLife(g);
    },
    // caustic light: K frames of a tiling pattern of moving cell edges, at world px
    makeCaustics() {
      // sunlight focused by the ripples onto a shallow bed: a net of thin bright lines, the
      // cells a few pixels across and bent by a slow warp, so it never reads as paving.
      // K frames loop seamlessly: every moving part returns to its start after K.
      const K = 12, P_ = 128, n = 16, cell = P_ / n, out = [], core = this.core, pts = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = a => core.hash(i, j, 650 + a); pts.push([(i + 0.25 + 0.5 * h(1)) * cell, (j + 0.25 + 0.5 * h(2)) * cell, 0.8 + h(3) * 1.4, h(4) * 6.283, h(5) < 0.5 ? 1 : -1]); }
      const wA = core.makeNoiseTex(P_, 6, 701), wB = core.makeNoiseTex(P_, 6, 702), br = core.makeNoiseTex(P_, 4, 703);
      for (let f = 0; f < K; f++) {
        const t = f / K * 6.283, sh = Math.round(f * P_ / K), c2 = document.createElement('canvas'); c2.width = P_; c2.height = P_;
        const g = c2.getContext('2d', window.Pictures && Pictures.GPU), id = g.createImageData(P_, P_), d = id.data;   // a pattern's tile stays on the chip (js/pictures.js)
        const P2 = pts.map(([x, y, r, ph, dir]) => [x + Math.cos(t * dir + ph) * r, y + Math.sin(t * dir + ph) * r]);
        for (let y = 0; y < P_; y++) for (let x = 0; x < P_; x++) {
          const wx = x + (core.tex(wA, x + sh, y) - 0.5) * 7, wy = y + (core.tex(wB, x, y - sh) - 0.5) * 7;
          const gx = Math.floor(wx / cell), gy = Math.floor(wy / cell);
          let f1 = 1e9, f2 = 1e9;
          for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
            const ci = ((gx + ox) % n + n) % n, cj = ((gy + oy) % n + n) % n, p = P2[cj * n + ci];
            // p lives in the base tile; shift it by whole periods so neighbours across the wrap line up
            const dx = wx - (p[0] + Math.floor((gx + ox) / n) * P_), dy = wy - (p[1] + Math.floor((gy + oy) / n) * P_);
            const d2 = dx * dx + dy * dy; if (d2 < f1) { f2 = f1; f1 = d2; } else if (d2 < f2) f2 = d2;
          }
          const e = Math.sqrt(f2) - Math.sqrt(f1), lum = core.tex(br, x + sh, y + sh);
          const a = (e < 0.6 ? 1 : e < 1.2 ? 0.45 : 0) * (lum > 0.38 ? (lum > 0.6 ? 1 : 0.6) : 0.15);
          const i = (y * P_ + x) * 4; d[i] = 226; d[i + 1] = 246; d[i + 2] = 232; d[i + 3] = a * 255;
        }
        g.putImageData(id, 0, 0); out.push(c2);
      }
      this.caus = out;
    },
    // the surface: wavelets that live and fade on their own clocks, carried in groups by a wave
    // that travels across the tile, and sun sparkles that twinkle where a group is cresting.
    // K frames that loop seamlessly over a P-px tile; the tile itself drifts with the wind.
    makeRipples() {
      const K = 16, P_ = 256, core = this.core, out = [], TAU = 6.283185307;
      const site = [], spark = [];
      for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const h = a => core.hash(i, j, 720 + a); site.push([(i + h(1)) * 8 | 0, (j + h(2)) * 8 | 0, 2 + (h(3) * 3.2 | 0), h(4), 0.55 + 0.45 * h(5)]); }
      // fewer sun sparkles than there are wavelets: a glance of light here and there, not a glitter
      for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { const h = a => core.hash(i, j, 760 + a); spark.push([(i + h(1)) * (256 / 14) | 0, (j + h(2)) * (256 / 14) | 0, h(3), h(4)]); }
      // the group wave: integer frequencies so it tiles; a second wave bends its front
      const grp = (x, y, f) => { const a = TAU * (3 * x + 1 * y) / P_ - TAU * f / K + 1.3 * Math.sin(TAU * (1 * x - 2 * y) / P_ + 0.7) + 0.8 * Math.sin(TAU * (2 * x + 3 * y) / P_ - TAU * f / K * 0.0 + 2.1); return 0.5 + 0.5 * Math.sin(a); };
      const q = v => v > 0.78 ? 1 : v > 0.5 ? 0.7 : v > 0.25 ? 0.42 : v > 0.08 ? 0.2 : 0;   // a few hard alpha steps
      for (let f = 0; f < K; f++) {
        const c = document.createElement('canvas'); c.width = P_; c.height = P_;
        const g = c.getContext('2d', window.Pictures && Pictures.GPU), id = g.createImageData(P_, P_), d = id.data;
        const put = (x, y, r, gg, b, a) => { if (a <= 0) return; x = ((x % P_) + P_) % P_; y = ((y % P_) + P_) % P_; const i = (y * P_ + x) * 4; if (d[i + 3] >= a * 255) return; d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = a * 255; };
        for (const [x, y, L, ph, b0] of site) {
          // a wavelet shows where a group is cresting; its own clock only breaks the line up
          const G = grp(x, y, f), crest = G < .46 ? 0 : (G - .46) / .54;
          const life = 0.58 + 0.42 * Math.sin(TAU * (f / K + ph)); if (life <= 0 || !crest) continue;
          const I = b0 * life * crest * crest, a = q(I * .88);
          if (!a) continue;
          for (let k = 0; k < L; k++) put(x + k, y, 225, 255, 245, a);
          if (a > .41) {
            put(x+L, y-1, 175, 238, 234, a*.73);
            put(x+L+1, y-1, 175, 238, 234, a*.62);
            put(x+1, y+3, 138, 234, 238, a*.64);
            put(x+2, y+3, 138, 234, 238, a*.69);
          }               // the lit crest
          for (let k = 1; k < L - 1; k++) put(x + k, y + 1, 10, 52, 86, a * 0.24);         // its trough, a touch darker
        }
        for (const [x, y, ph, st] of spark) {
          // the sun caught on a crest: a point that flares for a frame or two, a star when strong
          const G = grp(x, y, f); if (G < 0.7) continue;
          const t = ((f / K * 2 + ph) % 1) * K; if (t >= 2.5) continue;
          const I = (t < 1 ? 1 : t < 2 ? 0.7 : 0.4) * (G - 0.7) / 0.3;
          put(x, y, 255, 253, 240, Math.min(1, 0.45 + I * 0.8));
          if (st > 0.6 && I > 0.45) { const arm = 0.35 + 0.5 * I; put(x - 1, y, 255, 250, 232, arm); put(x + 1, y, 255, 250, 232, arm); put(x, y - 1, 255, 250, 232, arm * 0.85); put(x, y + 1, 255, 250, 232, arm * 0.85);
            if (st > 0.75 && I > 0.7) { put(x - 2, y, 255, 250, 232, 0.3); put(x + 2, y, 255, 250, 232, 0.3); } }
        }
        g.putImageData(id, 0, 0); out.push(c);
      }
      this.rip = out;
    },
    // ONE composite per frame, over just the water in view. Into a scratch the size of that
    // water (snapped to a 32-px grid, so a pan rarely changes it): the shallow masks cut the
    // caustic pattern, the open-water masks cut the ripple pattern, the two are laid together,
    // and the result goes over the ground in one draw. The scratch is only recomposed when an
    // animation frame turns or the grid box moves; otherwise last frame's is drawn again.
    _scr(n) { const k = '_s' + n; return this[k] || (this[k] = document.createElement('canvas')); },
    _cut(dst, frames, fi, ox, oy, bx, by, w, h, masks, key, mk) {
      const g = dst.getContext('2d', window.Pictures && Pictures.GPU), T = frames[0].width;   // working surfaces, all of them (js/pictures.js)
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
      const pat = g.createPattern(frames[fi], 'repeat'); pat.setTransform(new DOMMatrix([1, 0, 0, 1, -(((bx - ox) % T) + T) % T, -(((by - oy) % T) + T) % T])); g.fillStyle = pat;
      /* the water's mask is the same picture until the box moves or a chunk's
         water changes (`mk`, the box and the mask generation): one per layer,
         drawn once and kept, never redrawn for every frame of a ripple */
      const M = this._scr('m' + key), mg = M.getContext('2d', window.Pictures && Pictures.GPU);
      if (M._mk !== mk || mk == null) {
        if (M.width < w || M.height < h) { M.width = Math.max(M.width, w); M.height = Math.max(M.height, h); }
        mg.clearRect(0, 0, w, h);
        /* ONLY WHERE THERE IS WATER (build 287): the box is one rectangle round
           every shore in view, and with a lake in one corner and a pond in the
           other most of it is land — which was filled, masked and laid with the
           rest, the dearest thing in a slow phone's frame. Each chunk's water
           has a box of its own and they never overlap, so the ripple is cut in
           those alone (`_rs`): the same picture. */
        const rs = []; let area = 0;
        for (const [X0, Y0, a] of masks) { const m = a[key]; if (!m) continue; mg.drawImage(m[0], X0 + m[1] - bx, Y0 + m[2] - by);
          const x0 = Math.max(0, X0 + m[1] - bx), y0 = Math.max(0, Y0 + m[2] - by), x1 = Math.min(w, X0 + m[1] + m[3] - bx), y1 = Math.min(h, Y0 + m[2] + m[4] - by);
          if (x1 > x0 && y1 > y0) { rs.push([x0, y0, x1 - x0, y1 - y0]); area += (x1 - x0) * (y1 - y0); } }
        M._mk = mk; M._rs = area > w * h * 0.8 ? [[0, 0, w, h]] : rs;
      }
      for (const [x, y, rw, rh] of M._rs) {
        g.save(); g.beginPath(); g.rect(x, y, rw, rh); g.clip();
        g.globalCompositeOperation = 'source-over'; g.fillRect(x, y, rw, rh);
        g.globalCompositeOperation = 'destination-in'; g.drawImage(M, x, y, rw, rh, x, y, rw, rh); g.restore();
      }
      g.globalCompositeOperation = 'source-over';
    },
    drawWaterLife(g) {
      const t = this.tOverride != null ? this.tOverride : performance.now() / 1000, span = CH * TL, G_ = 32;
      const z = R.cam.z, vx0 = R.cam.x, vy0 = R.cam.y, vx1 = vx0 + R.viewW() / z, vy1 = vy0 + R.viewH() / z;
      // the water in view, from the chunks' own mask boxes, snapped out to the grid
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9; const list = [];
      for (const [cx, cy] of this.viewChunks(0)) {
        const c = this.chunks.get(cx + ',' + cy); if (!c || !c.anim) continue; const a = c.anim, X0 = cx * span, Y0 = cy * span; let used = false;
        for (const m of [a.cm, a.sm]) if (m) { used = true; bx0 = Math.min(bx0, X0 + m[1]); by0 = Math.min(by0, Y0 + m[2]); bx1 = Math.max(bx1, X0 + m[1] + m[3]); by1 = Math.max(by1, Y0 + m[2] + m[4]); }
        if (used) list.push([X0, Y0, a]);
      }
      // a fast pan: nobody can see a ripple turn while the ground streams past, so the layers
      // are not redone more than four times a second until the camera settles
      const now = performance.now(), mv = this._lastCam ? Math.hypot(vx0 - this._lastCam[0], vy0 - this._lastCam[1]) : 0; this._lastCam = [vx0, vy0];
      const hold = mv > (this.opt.fastPx || 5) && now - (this._lastCompose || 0) < 250;
      /* …and on a device that cannot keep up the water turns slower (build
         207): a compose is pattern fills and masks over the whole box, and the
         browser does that work after this call returns, where no timer here
         can see it — on a 4x-throttled phone it took a fifth of every second.
         So the device's own pace decides: frames slower than LIFE_SLOW_MS
         (smoothed) and the ripples recompose at most LIFE_SLOW_HZ times a
         second, for at least eight seconds (a pace the water itself set must
         not flip it back and forth). A device that keeps up keeps all twelve. */
      const thr = this.opt.lifeSlowMs != null ? this.opt.lifeSlowMs : this.LIFE_SLOW_MS;
      if ((this._dgIv || 0) > thr) this._lifeSlowTill = now + 8000;
      const slow = !hold && this._lifeBox && now < (this._lifeSlowTill || 0) && now - (this._lastCompose || 0) < 1000 / this.LIFE_SLOW_HZ;
      // the composed box keeps a margin round the view and is only moved when the view leaves it
      const need = [Math.max(bx0, vx0), Math.max(by0, vy0), Math.min(bx1, vx1), Math.min(by1, vy1)];
      if (list.length && need[2] > need[0] && need[3] > need[1]) {
        const MG = this.opt.lifeMargin || 64, lb = this._lifeBox;
        let box = (hold || slow) && lb ? lb : lb && lb[0] <= need[0] && lb[1] <= need[1] && lb[0] + lb[2] >= need[2] && lb[1] + lb[3] >= need[3] && this._lifeBK && this._lifeBK.endsWith('|' + (this._maskGen | 0)) ? lb : null;
        if (!box) {
          const x0 = Math.floor(Math.max(bx0, vx0 - MG) / G_) * G_, y0 = Math.floor(Math.max(by0, vy0 - MG) / G_) * G_;
          const x1 = Math.ceil(Math.min(bx1, vx1 + MG) / G_) * G_, y1 = Math.ceil(Math.min(by1, vy1 + MG) / G_) * G_;
          box = [x0, y0, x1 - x0, y1 - y0];
        }
        // two layers, two caches: the ripples turn at 8 frames a second, the caustic net (slow light
        // on the bed) at 4; when both are due in one frame only one is redone, so a frame pays at
        // most one composite. Each is drawn straight onto the ground: no third canvas.
        /* …AT HALF THAT WITH THE WHOLE VALLEY IN VIEW (build 288): zoomed out the water in view is
           several screens' worth of it and a ripple is a pixel long, so it was the dearest thing in
           the frame for the least to see — two in three of its milliseconds on a real canvas */
        const far = z < 0.95 ? 2 : 1;
        const fr = Math.floor(t * 8 / far) * far % this.rip.length, fc = Math.floor(t * 4 / far) * far % this.caus.length;
        const wind = this.opt.wind || [2.2, 0.9], tq = Math.floor(t * 8 / far) * far / 8, wx = Math.round(tq * wind[0]), wy = Math.round(tq * wind[1]);
        const bk = box.join(',') + '|' + (this._maskGen | 0), kA = bk + '|' + fr + ',' + wx + ',' + wy, kB = bk + '|' + fc;
        const A = this._scr('a'), B = this._scr('b'), boxChanged = bk !== this._lifeBK;
        const size = c => { if (c.width < box[2] || c.height < box[3]) { c.width = Math.max(c.width, box[2]); c.height = Math.max(c.height, box[3]); } };
        const P_ = this._scr('p'); if (boxChanged) { size(A); size(B); size(P_); }   // (each layer's mask sizes itself, _cut)
        let did = 0;
        const go = !hold && !slow;
        if (go && kA !== this._kA && (boxChanged || this._kB === kB || this._lastDid !== 'a')) { this._cut(A, this.rip, fr, wx, wy, box[0], box[1], box[2], box[3], list, 'sm', bk); this._kA = kA; did = 'a'; }
        if (go && kB !== this._kB && (boxChanged || !did)) { this._cut(B, this.caus, fc, 0, 0, box[0], box[1], box[2], box[3], list, 'cm', bk); this._kB = kB; did = did ? 'ab' : 'b'; }
        if (did) { this._lastDid = did; this._lastCompose = now; this.stats.lifeComposes = (this.stats.lifeComposes || 0) + 1;
          // the two laid together once, so the screen takes one draw a frame
          const pg = P_.getContext('2d', window.Pictures && Pictures.GPU), [, , w, h] = box; pg.clearRect(0, 0, w, h);
          const lay = (c, k) => { for (const [x, y, rw, rh] of (this._scr('m' + k)._rs || [])) pg.drawImage(c, x, y, rw, rh, x, y, rw, rh); };
          pg.globalAlpha = this.opt.causticA || 0.32; lay(B, 'cm');
          pg.globalAlpha = this.opt.rippleA || 0.9; lay(A, 'sm'); pg.globalAlpha = 1; }
        this._lifeBK = bk; this._lifeBox = box;
        // only the part in view goes on screen
        const [lx, ly] = box, sx = Math.max(0, Math.floor(vx0) - lx), sy = Math.max(0, Math.floor(vy0) - ly), sw = Math.min(box[2] - sx, Math.ceil(vx1 - vx0) + 2), sh = Math.min(box[3] - sy, Math.ceil(vy1 - vy0) + 2);
        if (sw > 0 && sh > 0) {
          const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
          g.drawImage(P_, sx, sy, sw, sh, lx + sx, ly + sy, sw, sh); g.imageSmoothingEnabled = sm;
        }
      }
      // swash on open shores: foam that slides up and back. A mark never slides
      // more than 2.2 px off its point (its normal is a unit vector), so a point
      // past the view by that and the cull's own 4 px is passed over before its
      // sine is asked (the smoothness gate): the same marks, in the same order
      const SM = 4 + 2.2 + 0.01;
      /* THE FOAM IS PAINTED ONTO A SURFACE OF ITS OWN, TWELVE TIMES A SECOND, AND
         THE FRAME TAKES ONE PICTURE OF IT (build 288). It was up to ninety fills
         a frame, one a strength, each a path scattered over the whole screen — and
         a real graphics chip draws a path that size by sampling every pixel of the
         canvas four times (js/pictures.js, Pictures.ink): with the shore in view
         the frame cost three times what it does without. A mark slides under a
         pixel a second and its strength a hundredth or two in a twelfth of one, so
         nothing is lost by the wait. The same half-pixel squares, the same colour,
         the same strengths, at two pixels a world pixel; with the whole valley in
         view (`far`) one, half as often. Painted again when the clock ticks, the
         chunks in view change, or the view leaves the box it was made for. */
      const fz = z < 0.95, FS = fz ? 1 : 2;
      const qt = Math.floor(t * (fz || slow ? 6 : 12)), MG_ = 48, sc = this._swC;
      const same = sc && sc.qt === qt && sc.FS === FS && sc.list.length === list.length && sc.list.every((e, i) => e === list[i][2]) &&
        sc.x0 <= vx0 - SM && sc.y0 <= vy0 - SM && sc.x1 >= vx1 + SM && sc.y1 >= vy1 + SM;
      if (!same) {
        const x0 = Math.floor(vx0 - SM - MG_), y0 = Math.floor(vy0 - SM - MG_), x1 = Math.ceil(vx1 + SM + MG_), y1 = Math.ceil(vy1 + SM + MG_), tq = qt / (fz || slow ? 6 : 12);
        const marks = []; let mx0 = 1e9, my0 = 1e9, mx1 = -1e9, my1 = -1e9;
        for (const [X0, Y0, a] of list) {
          const W_ = a.swash;
          for (let i = 0; i < W_.length; i += 5) {
            const px_ = W_[i], py_ = W_[i + 1];
            if (px_ < x0 || px_ > x1 || py_ < y0 || py_ > y1) continue;
            const ph = (Math.sin(tq * 0.8 + W_[i + 4]) + 1) / 2; if (ph < 0.35) continue;
            const k = Math.round((ph - 0.35) / 0.65 * 34); if (k <= 0) continue;
            marks.push(W_, i, ph, k);
            if (px_ < mx0) mx0 = px_; if (px_ > mx1) mx1 = px_; if (py_ < my0) my0 = py_; if (py_ > my1) my1 = py_;
          }
        }
        const c = this._scr('f'); let w = 0, h = 0, ox = 0, oy = 0;
        if (marks.length) {
          ox = Math.floor(mx0) - 5; oy = Math.floor(my0) - 5; w = Math.ceil((mx1 - ox + 6) * FS); h = Math.ceil((my1 - oy + 6) * FS);
          if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
          const q = c.getContext('2d', window.Pictures && Pictures.GPU); q.clearRect(0, 0, c.width, c.height); q.fillStyle = 'rgb(222,236,230)';
          for (let j = 0; j < marks.length; j += 4) {
            const W_ = marks[j], i = marks[j + 1], ph = marks[j + 2], off = (1 - ph) * 2.2, nx = W_[i + 2], ny = W_[i + 3], tx = -ny, ty = nx, cx_ = W_[i] + nx * off, cy_ = W_[i + 1] + ny * off;
            q.globalAlpha = marks[j + 3] / 100 * (FS > 1 ? 1 : 0.5);
            for (let s_ = -2; s_ <= 2; s_ += FS > 1 ? 1 : 2) {
              const bow = (s_ * s_) * 0.12;
              q.fillRect(Math.round((cx_ + tx * s_ * 0.5 - nx * bow - ox) * FS), Math.round((cy_ + ty * s_ * 0.5 - ny * bow - oy) * FS), 1, 1);
            }
          }
          q.globalAlpha = 1;
        }
        this._swC = { qt, FS, x0, y0, x1, y1, list: list.map(e => e[2]), c, w, h, ox, oy };
      }
      const F = this._swC;
      if (F.w) {                           // only the part in view goes on the screen
        const sx = Math.max(0, Math.floor((vx0 - F.ox) * FS)), sy = Math.max(0, Math.floor((vy0 - F.oy) * FS)), sw = Math.min(F.w - sx, Math.ceil((vx1 - vx0) * FS) + 2), sh = Math.min(F.h - sy, Math.ceil((vy1 - vy0) * FS) + 2);
        if (sw > 0 && sh > 0) { const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false; g.drawImage(F.c, sx, sy, sw, sh, F.ox + sx / FS, F.oy + sy / FS, sw / FS, sh / FS); g.imageSmoothingEnabled = sm; }
      }
    },

    // ---- edits ---------------------------------------------------------------------------
    snapshot() { this._Fsnap = {}; for (const k of Object.keys(this.F || {})) this._Fsnap[k] = Float32Array.from(this.F[k]); this._tsnap = Uint8Array.from(this.terr()); this._bsig = new Set(this.blds.map(b => b.key + '@' + b.x + ',' + b.y)); this._wkey = R.waterKey ? R.waterKey() : null; },
    noteEdit() {
      this._pendWait = false;
      const t0 = performance.now(), W = CFG.W, H = CFG.H, terr = this.terr(), old = this._tsnap, changed = [];
      if (old && old.length === terr.length) for (let i = 0; i < terr.length; i++) if (old[i] !== terr[i]) changed.push([i % W, (i / W) | 0, old[i], terr[i]]);
      const nowB = (S.buildings || []).filter(b => b.key !== 'wall' && b.key !== 'gate' && b.key !== 'raidercamp' && b.key !== 'road');
      const bsig = new Set(nowB.map(b => b.key + '@' + b.x + ',' + b.y)), bChanged = nowB.filter(b => !this._bsig.has(b.key + '@' + b.x + ',' + b.y));
      const gone = [...this._bsig].filter(k => !bsig.has(k)).map(k => { const [, xy] = k.split('@'); const [x, y] = xy.split(',').map(Number); return { x, y, s: 2 }; });
      const wkey = R.waterKey ? R.waterKey() : null, waterMoved = wkey !== this._wkey;
      if (!changed.length && !bChanged.length && !gone.length && !waterMoved) { this.stats.lastEdit = { tiles: 0, chunks: 0, ms: performance.now() - t0 }; return this.stats.lastEdit; }
      const patch = {}, hit = new Set(), nC = Math.ceil(W / CH), nR = Math.ceil(H / CH);
      const near = (x0, y0, x1, y1, r) => { for (let cy = Math.floor((y0 - r) / CH); cy <= Math.floor((y1 + r) / CH); cy++) for (let cx = Math.floor((x0 - r) / CH); cx <= Math.floor((x1 + r) / CH); cx++) if (cx >= 0 && cy >= 0 && cx < nC && cy < nR) hit.add(cx + ',' + cy); };
      let tS = 0;
      if (waterMoved) {
        const a = performance.now(), wetT = t => t === T.WATER || t === T.MOAT, oldS = Float32Array.from(this.sdf);
        let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
        for (const [x, y, o, n_] of changed) if (wetT(o) !== wetT(n_)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
        const R_ = 2 + Math.ceil(150 / TL), win = this.buildSDF(x1 >= 0 ? [x0 - R_, y0 - R_, x1 + R_, y1 + R_] : null);
        if (win) { const [sx, sy, w, h] = win, d = new Float32Array(w * h); for (let y = 0; y < h; y++) d.set(this.sdf.subarray((sy + y) * this.sw + sx, (sy + y) * this.sw + sx + w), y * w); patch.sdfWin = [sx, sy, w, h, d]; }
        else patch.sdfWin = [0, 0, this.sw, this.sh, this.sdf];
        const per = CH * SDF_F;
        for (let i = 0; i < this.sdf.length; i++) { const p = oldS[i], q = this.sdf[i]; if (p !== q && Math.abs(p - q) > 0.2) hit.add(Math.floor((i % this.sw) / per) + ',' + Math.floor(Math.floor(i / this.sw) / per)); }
        tS = performance.now() - a;
      }
      this.buildFields(); patch.F = this.F; patch.blds = this.blds; patch.terr = Uint8Array.from(terr);
      { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
        for (const k of Object.keys(this.F)) { const a = this._Fsnap && this._Fsnap[k], b = this.F[k]; if (!a || a.length !== b.length) { grow(0, 0); grow(W - 1, H - 1); continue; }
          // (a field may be finer than the tiles — F.tb at tbK[2] samples a tile: its index read back to its tile)
          const sc = Math.round(Math.sqrt(b.length / (W * H))) || 1, fw = W * sc;
          for (let i = 0; i < b.length; i++) if (Math.abs(a[i] - b[i]) > 1e-4) grow(((i % fw) / sc) | 0, ((i / fw) / sc) | 0); }
        if (waterMoved) for (const [x, y, o, n_] of changed) grow(x, y);
        if (x1 >= 0) near(x0, y0, x1 + 1, y1 + 1, 12); }
      // a tree is taller than its tile (the tall wood): a stand laid out again two
      // tiles from the edit throws its crown and its shade up to two rows NORTH
      // of itself, so the chunks four tiles round an edit may move
      for (const [x, y] of changed) near(x, y, x, y, 4);
      for (const b of bChanged.concat(gone)) { const s_ = b.s || Bld.size(b); near(b.x, b.y, b.x + s_, b.y + s_, 2); }
      /* the shade mask is the game's own wood and rock stamps, and a stand lays its
         trees out against the ground round it — so ANY changed tile can move the
         shade beside it (a dig into the water re-laid the trees on its bank), not
         just a felled or quarried one; the window is the changed tiles and a margin */
      const woody = changed;
      if (woody.length) { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (const [x, y] of woody) { x0 = Math.min(x0, x - 3); y0 = Math.min(y0, y - 4); x1 = Math.max(x1, x + 4); y1 = Math.max(y1, y + 3); } const [sx, sy, w, h] = this.buildShade([x0, y0, x1, y1]); const d = new Uint8Array(w * h); for (let y = 0; y < h; y++) d.set(this.shade.subarray((sy + y) * this.shW + sx, (sy + y) * this.shW + sx + w), y * w); patch.shadeWin = [sx, sy, w, h, d]; }
      this.sendPatch(patch);
      for (const k of hit) { this.dirty.add(k); this.gen.set(k, (this.gen.get(k) || 0) + 1); this.pending.delete(k); }
      this.snapshot();
      this.stats.lastEdit = { tiles: changed.length, water: waterMoved, chunks: hit.size, ms: performance.now() - t0, sdfMs: tS };
      return this.stats.lastEdit;
    },

    // ---- tests ---------------------------------------------------------------------------
    whenIdle(timeout) { const t0 = performance.now(); return new Promise(res => { const tick = () => { const need = this.viewChunks(0).some(([a, b]) => !this.chunks.has(a + ',' + b) || this.dirty.has(a + ',' + b)); if ((!need && !this._pend && !this.pending.size && !(this._arrive && this._arrive.length)) || performance.now() - t0 > (timeout || 20000)) res(performance.now() - t0); else { this.schedule(); setTimeout(tick, 16); } }; tick(); }); },
    coreHash(cx, cy, core) { const b = (core || this.core).chunk(cx, cy).buf; let h = 2166136261; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return (h >>> 0).toString(16); },

    // ---- install ---------------------------------------------------------------------------
    rebuildAll() {
      const t0 = performance.now();
      this.seed = 0; const s = String(S.seed || ''); for (let i = 0; i < s.length; i++) this.seed = (Math.imul(this.seed, 31) + s.charCodeAt(i)) | 0;
      this.buildSDF(); this.buildFields(); this.buildShade();
      this.core = this.core || TCCore(); this.core.setWorld(this.world());
      for (const c of this.chunks.values()) this.release(c);
      this.chunks.clear(); this.dirty.clear(); this.pending.clear(); this.gen.clear(); this._warmQ = null; this._warmDone = false; this._th = new Set(); this._arrive = [];
      this.paintThumbBase(); this.startWorkers(); this.snapshot();
      if (!this.caus) this.makeCaustics(); if (!this.rip) this.makeRipples();
      this.stats.prep = performance.now() - t0;
    },
    // ---- the game's own ground painters, stood down or given back -------------------------
    _capture() {
      if (this._orig) return;
      this._orig = { paintGround: R.paintGround, paintWaterIn: R.paintWaterIn, blockShade: R.blockShade, terrainEdges: R.terrainEdges,
        grassCover: R.grassCover, hueTint: R.hueTint, meadowRoll: R.meadowRoll, drawDecal: R.drawDecal, buildShoreLayer: R.buildShoreLayer, blitShore: R.blitShore,
        drawLivingWater: R.drawLivingWater, drawTileAt: R.drawTileAt, drawTilesAt: R.drawTilesAt, drawTile: R.drawTile };
    },
    setPainters(on) {
      this._capture(); const O = this._orig, self = this;
      if (!on) { Object.assign(R, O); R.shoreLayer = null; R._layerKey = ''; this._painted = false; return; }
      if (this._painted) return;
      const noop = function () {}, keep = new Set(this.opt.keepDecals || ['fern', 'leaf']);
      R.paintGround = noop; R.paintWaterIn = noop; R.blockShade = noop; R.terrainEdges = noop; R.grassCover = noop; R.meadowRoll = () => false;
      /* the hue wash goes, but the pass ALSO lays the worn roads and a fallen star's
         ejecta, and those are things a player reads (a road is quicker to walk):
         they stay, over the V4 ground */
      R.hueTint = function (g, x, y, terr) { this.wearPaint(g, x, y, terr); if (this.craterPaint) this.craterPaint(g, x, y, false); };
      R.drawDecal = function (g, dx, dy, kind, px, rnd) { if (!keep.has(kind)) return; return O.drawDecal.call(this, g, dx, dy, kind, px, rnd); };
      // the game's traced shore layer is not drawn at all (and a full-map canvas is not kept for it)
      R.buildShoreLayer = function () { if (!this.shoreLayer || this.shoreLayer.width !== 1) { this.shoreLayer = document.createElement('canvas'); this.shoreLayer.width = this.shoreLayer.height = 1; } };
      R.blitShore = noop; R.drawLivingWater = noop;
      /* THE RESET IS A CLEAR. The classic painters reset a repainted tile by painting its
         ground OPAQUE (paintGround / paintWaterIn) and then compositing the rest over it;
         stood down, nothing erased the tile, so a felled wood kept its trees and a road
         its old paint over the V4 ground (3,212 stale bytes after six fellings and three
         quarries). The cache is now a layer OVER the V4 ground, so its reset is
         transparency — and a whole bake starts from a clear canvas, so the clear changes
         nothing there and an edit paints exactly what a rebake would. */
      R.drawTile = function (g, x, y) { const TL = CFG.TILE; g.clearRect(x * TL, y * TL, TL, TL); return O.drawTile.call(this, g, x, y); };
      R.drawTileAt = function () { self._pend = true; return O.drawTileAt.apply(this, arguments); };
      // (a terrace left for later, painted in its own square, is no edit of the world: R._drainTiers)
      R.drawTilesAt = function (l, t, boxOnly) { if (!boxOnly) self._pend = true; return O.drawTilesAt.apply(this, arguments); };
      this._painted = true;
    },
    hook() {
      if (this._hooked) return; this._hooked = true;
      const self = this, orig = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (img) {
        if (self.on && img === R.terrainCache && arguments.length === 3) {
          // nothing is drawn in the black: the chunks run past the board's edge (a map is not a
          // whole number of chunks), so the ground and the water life are clipped to the board
          const b = R.boardPx(); this.save(); this.beginPath(); this.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); this.clip();
          // (an edit waits while a hall comes down — R.groundHeld: the scar must not show under it)
          /* (build 276) the frame that repainted the cache (a tree felled, a building razed) has paid
             for that repaint: the ground's own rebuild follows on the next frame, never in the same one */
          try { if (self.ready) { if (self._pend && !(R.groundHeld && R.groundHeld())) { if (!self._pendWait) self._pendWait = true; else { self._pend = false; self.noteEdit(); } } self.drawGround(this); } else self.drawStandIn(this); } finally { this.restore(); }
        }
        return orig.apply(this, arguments);
      };
    },
    // until the core is ready: the flat stand-in for whatever is in view
    drawStandIn(g) {
      if (!this.thumb) return; const span = CH * TL, L = CH * LT, sm = g.imageSmoothingEnabled, snap = this._snapper(g); g.imageSmoothingEnabled = true;
      for (const [cx, cy] of this.viewChunks(0)) { const d = snap(cx * span, cy * span, span, span); g.drawImage(this.thumb, cx * L, cy * L, L, L, d[0], d[1], d[2], d[3]); }
      g.imageSmoothingEnabled = sm;
    },
    // ---- the real game: a run founded or loaded ---------------------------------------------
    // everything the core needs, built a step per task so whatever screen is up keeps moving;
    // the shade waits (briefly) for the forest art so trees throw their shadows from the start
    activate(opt) {
      if (opt) this.opt = opt; this.opt = this.opt || {};
      this.setPainters(true); this.hook();
      const gen = this._actGen = (this._actGen | 0) + 1, t0 = performance.now();
      this.ready = false; this.on = true; this.stopWorkers(); this.releaseAll();
      this.paintThumbBase();
      const wait = ms => new Promise(r => setTimeout(r, ms));
      /* the shade is the wood's and the deposits' own stamps (R.forestStampBand),
         so it waits for the TREE catalog — never the whole world's art, which on
         a cold phone is hundreds of buildings and kit pieces the ground does not
         draw (Assets.whenTreesIdle; whichever answers first, and never past 8 s) */
      const art = () => {
        if (!window.Assets || !Assets.whenWorldIdle || (Assets.worldReady && Assets.worldReady())) return Promise.resolve();
        const w = [Assets.whenWorldIdle(), wait(8000)];
        if (Assets.whenTreesIdle) w.push(Assets.whenTreesIdle());
        return Promise.race(w);
      };
      const steps = [
        () => { this.seed = 0; const s = String(S.seed || ''); for (let i = 0; i < s.length; i++) this.seed = (Math.imul(this.seed, 31) + s.charCodeAt(i)) | 0; this.buildSDF(); },
        () => this.buildFields(),
        () => art(),
        () => this.buildShade(),
        // the workers first: their own world set-up runs beside this thread's core below
        () => this.startWorkers(),
        () => { this.core = this.core || TCCore(); this.core.setWorld(this.world()); },
        () => { this.snapshot(); if (!this.caus) this.makeCaustics(); if (!this.rip) this.makeRipples(); this.ready = true; this.stats.prep = performance.now() - t0; },
      ];
      return (async () => { for (const st of steps) { if (gen !== this._actGen) return false; await st(); await wait(0); } return true; })();
    },
    deactivate() {
      this._actGen = (this._actGen | 0) + 1; this.on = false; this.ready = false;
      this.stopWorkers(); this.releaseAll(); this.setPainters(false);
    },
    stopWorkers() { for (const w of this.workers) w.terminate(); this.workers = []; this._extra = false; this.pending.clear(); this._arrive = []; },
    releaseAll() { for (const c of this.chunks.values()) this.release(c); this.chunks.clear(); this.dirty.clear(); this.gen.clear(); this._warmQ = null; this._warmDone = false; this._th = new Set(); this._lifeKey = this._kA = this._kB = this._lifeBK = null; this._lifeBox = null;
      for (const k of ['msm', 'mcm']) if (this['_s' + k]) this['_s' + k]._mk = null; },

    install(opt) {
      this.opt = opt || {};
      this.setPainters(true);
      R.rebuildTerrain();
      this.rebuildAll();
      this.hook();
      this.on = true; this.ready = true;
    },
  };
})();


/* THE SWITCH: V4 FOR A PLAYED WORLD, TODAY'S PAINTERS FOR EVERYTHING ELSE, AND A
   WAY BACK THAT NEEDS NO DEPLOY (operator, on shipping V4: "keep a rollback path
   to the prior renderer in case unexpected issues appear").
   - A run founded or loaded gets the V4 ground; the title's demo world keeps the
     classic painters (it stands behind an opaque painting anyway).
   - CLASSIC is one of four things: the kill switch CFG.TERRAIN.V4 = false; the
     link ?terrain=classic (remembered on the device in neo-terrain until
     ?terrain=v4); a browser without Web Workers, OffscreenCanvas or
     createImageBitmap; or a FAILURE — a worker that errors, or an exception in
     the activation — which stands V4 down for the session and repaints the
     world with the classic painters at once, so a fault costs a look, never a map.
   - The classic painters stay the rollback renderer, whole: the contracts that
     pin them load the page with ?terrain=classic (tests/terrain-v4.mjs holds V4). */
(function () {
  if (!window.TerrainX || typeof TCCore === 'undefined') return;
  const TX = window.TerrainX, KEY = 'neo-terrain';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} } };
  try {
    const q = new URLSearchParams(location.search).get('terrain');
    if (q === 'classic') ls.set(KEY, 'classic');
    else if (q === 'v4' || q === 'new') ls.set(KEY, null);
  } catch (e) {}
  const T4 = window.Terrain4 = {
    failed: '',
    capable() { return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function'; },
    // the one answer to "does a played world get V4 now"
    wanted() {
      return !!(typeof CFG !== 'undefined' && CFG.TERRAIN && CFG.TERRAIN.V4) && !this.failed && ls.get(KEY) !== 'classic' && this.capable();
    },
    get on() { return !!(TX.on && TX.ready); },
    fail(e) {
      if (this.failed) return;
      this.failed = String((e && e.message) || e || 'error');
      try { console.warn('terrain V4 stood down:', this.failed); } catch (x) {}
      try { TX.deactivate(); if (typeof S !== 'undefined' && S && S.map) R.rebuildTerrain(); } catch (x) {}
    },
  };
  let inDemo = false;
  if (window.Screens && Screens.ensureDemo) {
    const ensureDemo = Screens.ensureDemo;
    Screens.ensureDemo = function () { inDemo = true; try { return ensureDemo.apply(this, arguments); } finally { inDemo = false; } };
  }
  // the painters are chosen BEFORE the world is made, so its first bake is the right one
  const before = () => { const on = T4.wanted() && !inDemo; TX.opt = TX.opt || {}; TX.setPainters(on); return on; };
  const after = on => {
    if (!on) { TX.deactivate(); return; }
    const p = TX.activate();
    if (p && p.catch) p.catch(e => T4.fail(e));
  };
  for (const name of ['newGame', 'loadJSON']) {
    const orig = G[name];
    G[name] = function () {
      const on = before();
      let r;
      try { r = orig.apply(this, arguments); } catch (e) { TX.setPainters(false); throw e; }
      try { after(on); } catch (e) { T4.fail(e); }
      return r;
    };
  }
  // a worker that throws stands V4 down rather than leaving a hole in the ground
  const startW = TX.startWorkers;
  TX.startWorkers = function () {
    startW.apply(this, arguments);
    for (const w of this.workers) w.onerror = ev => T4.fail('worker: ' + ((ev && ev.message) || 'error'));
  };
})();
