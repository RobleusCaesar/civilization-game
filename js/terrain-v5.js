/* TERRAIN V5 — THE LAND'S REGIONAL CHARACTER (tests/terrain-v4.mjs §V5; CLAUDE.md
   "TERRAIN V5"). V4's painter, given a REGION: the world the generator rolled picks
   a landscape (AUTO — highland karst, steppe valley, island garrigue, Tuscan hills,
   Carpathian foothills), and a few coherent WORLD FIELDS say how it looks.

   Everything here is cosmetic: no tile, rule, path or save is read differently,
   and every field is a pure function of the terrain, the buildings and the seed
   (so a reload paints the same land).

     ELEVATION  e5  rolling swells at the region's own scale, rising toward the
                    mountains and falling toward the water, karst dolines pressed
                    in — read in the core as a C2 spline and LIT, continuously, so a
                    slope is a gradient of light and never a contour band
     MOISTURE   m5  broad zones (never a tile-sized checker): near water, in
                    hollows, under the woods, and always lush round the food
     GEOLOGY    g5  how much ground shows through (slope, crest, hollow, dryness, a
                    broad patch noise), and k5 WHICH ground: limestone or red earth,
                    clay or ochre, alkali crust or loess
     VEGETATION v5  where tufts and flowers gather; s5 where the few squat plants of
                    dry country may grow
   The core (tools/terrain-core.src.js) reads these as world.F.e5 … s5 and the
   region as world.R5; with R5 null it paints V4 exactly.

   THE WAY BACK: CFG.TERRAIN.V5 false (the kill switch), ?biome=v4 on a device
   (remembered in neo-biome until ?biome=auto), every V4 way back (V5 rides on V4),
   and a fault: a field build that throws stands V5 down for the session and the
   world repaints as V4. ?biome=<name> forces a landscape for testing; the switch
   chip showed only for a device that asked (a test page, or a ?biome link) and is
   put away for now (V5.CHIP, build 182). */
(function () {
  if (!window.TerrainX) return;
  const TX = window.TerrainX, KEY = 'neo-biome';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} } };

  const BIOMES = {
    tuscan: {
      name: 'Tuscan countryside', short: 'Tuscan', ref: "Val d'Orcia — rolling clay hills, a mosaic of wheat and grass, cypress and poppies",
      mid: ['#344a20', '#3d5523', '#486026', '#556c28', '#647b2c', '#768a33', '#88973a', '#9ba247', '#adae5d'],
      dry: ['#5e532a', '#6a5d2f', '#776834', '#837338', '#907e3e', '#9c8944', '#a7944c', '#b29e55', '#bba760'],
      lush: ['#214827', '#265329', '#2f5f2a', '#3b6c2b', '#4a7b2e', '#5d8a34', '#72983f', '#88a64d', '#9db361'],
      geoA: ['#5c5444', '#716751', '#877b5f', '#9b8e6e', '#ad9f7e', '#bdaf8f'],
      geoB: ['#4a3826', '#58432d', '#665035', '#745c3e', '#826947', '#907651'],
      flowers: [['#d23a2a', '#2a1a10'], ['#d23a2a', '#2a1a10'], ['#e04a30', '#3a2010'], ['#f2efe2', '#e8c24a']],
      // broom: a low green cushion in yellow flower, on the driest clay only
      shrubs: [['cushion', ['#1e2a14', '#2d3d1c', '#3d5025', '#506530', '#e2c03c']]],
      grav: ['#4a4236', '#5e5444', '#756a56', '#8c806a', '#a3977f', '#b8ad95'],
      soil: ['#4d4536', '#5f5642', '#72684f', '#857a5d', '#988c6c', '#aa9e7c'],
      hillS: 6.5, hillAmp: 3.4, mtnRise: 1.5, mtnR: 7, valley: 1.0, relief: 1.35, mContrast: 1.7, fineAmp: 0.3, fineS: 2.2,
      shadeAmp: 0.4, warm: 0.45, cool: 0.3, ao: 0.12,
      moist: 0.34, dryT: 0.46, lushT: 0.68, mosaic: 0.75, mosaicS: 5.5, plough: 0.12, wetR: 1.6, stoneA: false, stoneB: false,
      geoBase: -0.2, geoSlope: 0.9, geoCrest: 0.5, geoHollow: 0, geoDry: 0.45, geoNoise: 0.55, geoS: 4.2, geoRag: 0.34, geoCob: 0, kMode: 'noise',
      tuft: 0.48, flower: 0.83, shrub: 0.15, shrubMode: 'dry', gravAmt: 0.45, soilGap: 0.12, cracks: true,
    },
    karst: {
      name: 'Balkan limestone karst', short: 'Karst', ref: 'The Slovenian Karst — grey limestone breaking through dry grass, dolines of red soil, juniper scrub',
      mid: ['#38452c', '#42512f', '#4c5c32', '#586833', '#667538', '#778440', '#8a924c', '#9da25f', '#adae73'],
      dry: ['#434828', '#4c512c', '#555a30', '#5e6335', '#676c3a', '#717540', '#7b7e46', '#84874c', '#8e9054'],
      lush: ['#244731', '#2c5233', '#335e32', '#3f6c35', '#4e7a37', '#62883d', '#779549', '#8ca45a', '#9fb16c'],
      geoA: ['#56554e', '#6c6a61', '#838075', '#99968a', '#aeab9e', '#c3c0b2'],
      geoB: ['#4b3226', '#5a3c2d', '#694735', '#78523e', '#865e48', '#936a53'],
      flowers: [['#f2efe2', '#e8c24a'], ['#9b6cc0', '#f0d060'], ['#f0cf4a', '#c8902a']],
      // creeping juniper: a flat blue-green mat in the limestone's cracks; winter savory, a grey cushion
      shrubs: [['mat', ['#1a2a22', '#27392d', '#344a38', '#435c45', '#7b93b8']], ['cushion', ['#2a3122', '#3b432f', '#4d563c', '#626b4c']]],
      grav: ['#4c4b45', '#62605a', '#7a7870', '#929086', '#aaa89c', '#c0beb2'],
      soil: ['#544638', '#625343', '#70604e', '#7e6d5a', '#8c7a66', '#9a8772'],
      hillS: 4.5, hillAmp: 1.7, mtnRise: 1.2, mtnR: 6, valley: 0.6, dolines: 1.5, relief: 1.0, mContrast: 1.4, fineAmp: 0.35, fineS: 1.8,
      shadeAmp: 0.36, warm: 0.4, cool: 0.32, ao: 0.1,
      moist: 0.36, dryT: 0.42, lushT: 0.68, hollowK: 0.9,
      geoBase: 0.14, geoSlope: 0.3, geoCrest: 1.2, yard: false, geoHollow: 0, geoDry: 0.25, geoNoise: 1.0, geoS: 3.0, geoRag: 0.45, geoCob: 0.12, kMode: 'hollow', stoneA: true, stoneB: false, geoPit: 1.15,
      tuft: 0.42, flower: 0.34, shrub: 0.67, shrubMode: 'rockEdge', gravAmt: 1.0, soilGap: 0.75,
    },
    carpathian: {
      name: 'Carpathian foothills', short: 'Carpathian', ref: 'Hay meadows and wildflowers climbing toward the peaks, damp hollows, dark rock on the steeps',
      mid: ['#234828', '#2b542d', '#33602e', '#3f6f32', '#4f7c37', '#628d3d', '#7a9c47', '#90aa57', '#a4b76a'],
      dry: ['#3b5121', '#435b24', '#4c6628', '#54702c', '#5d7a30', '#668435', '#708d3b', '#7a9541', '#849d49'],
      lush: ['#19442f', '#1e5033', '#265d35', '#316b38', '#3d7b3c', '#4f8b43', '#679b4d', '#80ab5b', '#99ba6c'],
      geoA: ['#33352f', '#41433b', '#505247', '#606255', '#717363', '#838574'],
      geoB: ['#3b2e1e', '#4a3a25', '#5a462d', '#6a5336', '#7a6040', '#8a6e4b'],
      flowers: [['#8b5cc6', '#f4f1e4'], ['#f4f1e4', '#e8c24a'], ['#f0d04a', '#c8902a'], ['#e7a2c0', '#f4f1e4'], ['#6a8ad8', '#f4f1e4']],
      shrubs: [],
      grav: ['#36383a', '#46494a', '#585b5b', '#6b6e6c', '#7f827e', '#949691'],
      soil: ['#3f3a2c', '#4b4535', '#57503e', '#635b47', '#6f6650', '#7b7159'],
      hillS: 5.5, hillAmp: 2.4, mtnRise: 4.5, mtnR: 10, valley: 1.2, relief: 1.2, mContrast: 1.3, fineAmp: 0.3, fineS: 2.0,
      shadeAmp: 0.4, warm: 0.35, cool: 0.35, ao: 0.12,
      moist: 0.6, dryT: 0.3, lushT: 0.7, hollowK: 0.8,
      geoBase: -0.85, geoSlope: 1.3, geoCrest: 0.3, geoHollow: 0, geoDry: 0, geoNoise: 0.4, geoS: 3.4, geoRag: 0.34, geoCob: 0.1, kMode: 'slope', stoneA: true, stoneB: false,
      tuft: 0.60, flower: 1.27, shrub: 0.00, shrubMode: 'none', gravAmt: 0.4, soilGap: 0.3,
    },
    steppe: {
      name: 'Pannonian steppe', short: 'Steppe', ref: 'The Hortobágy puszta — flat pale grassland, white alkali flats in the shallow hollows',
      mid: ['#574b25', '#64562b', '#71632c', '#7f702f', '#8e7f36', '#9e8f3e', '#ac9f4e', '#bcad62', '#c9bb79'],
      dry: ['#5a552e', '#645f33', '#6e6837', '#79723c', '#837c42', '#8e8648', '#98904f', '#a29957', '#aba360'],
      lush: ['#324b24', '#3b5727', '#486429', '#55722b', '#647f2f', '#768e35', '#8b9a41', '#9ea651', '#b3b363'],
      geoA: ['#66625a', '#76726a', '#86827a', '#96928a', '#a4a098', '#b2aea5'],
      geoB: ['#5d5038', '#706143', '#83724f', '#95835b', '#a69467', '#b5a374'],
      flowers: [['#f2efe2', '#e8c24a'], ['#e8d050', '#b8902a'], ['#8e6ab8', '#f2efe2']],
      // feather grass: a fountain of pale blades with silver plumes, alone on the dry loess
      shrubs: [['tussock', ['#3c3e26', '#5a5a34', '#7c7a46', '#a39f63', '#e4dfc6']]],
      grav: ['#5a564a', '#6e6a5c', '#848070', '#9a9685', '#afab99', '#c3bfad'],
      soil: ['#5c5440', '#6d644d', '#7e745a', '#8f8468', '#a09476', '#b0a484'],
      hillS: 9, hillAmp: 0.6, mtnRise: 0.8, mtnR: 5, valley: 0.4, relief: 0.9, mContrast: 1.4, fineAmp: 0.12, fineS: 3.0,
      shadeAmp: 0.22, warm: 0.35, cool: 0.2, ao: 0.15,
      moist: 0.3, dryT: 0.5, lushT: 0.74, hollowK: 0.3, mAmp: 0.36,
      geoBase: 0.14, geoSlope: 0, geoCrest: 0, geoHollow: 2.4, geoDry: 1.0, geoNoise: 1.25, geoS: 4.6, geoRag: 0.4, geoCob: 0, kMode: 'noise', geoWetClear: 2.5, stoneA: false, stoneB: false,
      tuft: 0.84, flower: 0.26, shrub: 0.34, shrubMode: 'dry', gravAmt: 0.6, soilGap: 0.5, cracks: true,
    },
    med: {
      name: 'Mediterranean garrigue', short: 'Garrigue', ref: 'Grey-green aromatic scrub on ochre soil, limestone on the crests, lavender in flower',
      mid: ['#3b4830', '#455435', '#506037', '#5d6c38', '#6d7b3d', '#7e8a44', '#8f984f', '#a2a860', '#b4b275'],
      dry: ['#484b32', '#515437', '#5a5d3c', '#636642', '#6c6f48', '#75784f', '#7e8156', '#878a5e', '#909265'],
      lush: ['#234b38', '#2a563a', '#31623c', '#3d703e', '#4c7e42', '#5f8d48', '#759b55', '#8caa64', '#a0b778'],
      geoA: ['#5c4b36', '#6d5a41', '#7e694c', '#8f7858', '#9f8764', '#ae9671'],
      geoB: ['#5b5a52', '#727067', '#89867b', '#9f9c8f', '#b3b0a2', '#c6c3b4'],
      flowers: [['#8a6cc4', '#c7b4e6'], ['#8a6cc4', '#c7b4e6'], ['#f2efe2', '#e8c24a'], ['#f0cf4a', '#c8902a']],
      // the garrigue's own: rosemary and thyme in low grey-green cushions, lavender in flower
      shrubs: [['cushion', ['#252c1f', '#36402c', '#4a563a', '#62704c', '#9c7fd2']], ['cushion', ['#2a3024', '#3c4433', '#515a45', '#6a735a']]],
      grav: ['#56514a', '#6c665d', '#847d72', '#9b9488', '#b1aa9d', '#c5bfb1'],
      soil: ['#5d5340', '#6d624c', '#7d7158', '#8d8064', '#9c8f71', '#ab9e7f'],
      hillS: 5, hillAmp: 2.1, mtnRise: 2, mtnR: 7, valley: 0.9, relief: 1.15, mContrast: 1.55, fineAmp: 0.3, fineS: 2.0,
      shadeAmp: 0.38, warm: 0.55, cool: 0.25, ao: 0.12,
      moist: 0.28, dryT: 0.5, lushT: 0.76, hollowK: 0.5, mAmp: 0.4,
      geoBase: 0.06, geoSlope: 0.5, geoCrest: 0.8, geoHollow: 0, geoDry: 0.9, geoNoise: 0.7, geoS: 3.8, geoRag: 0.4, geoCob: 0.04, kMode: 'crest', stoneA: false, stoneB: true,
      tuft: 0.36, flower: 0.64, shrub: 0.55, shrubMode: 'dry', gravAmt: 1.0, soilGap: 0.72,
    },
  };
  // the world the generator rolled says which landscape it is (the production proposal)
  const AUTO = MapGen.REGIONS;   // (js/map.js: the landforms are chosen by it too)

  // ---- a small seeded noise for the fields (main thread) ----------------------------
  let SEED = 0;
  const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + (s | 0) * 1442695041 + SEED) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const vn = (x, y, s) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(x0, y0, s), b = hash(x0 + 1, y0, s), c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s); return a + (b - a) * sx + (c - a + (d - c - b + a) * sx) * sy; };
  const fbm = (x, y, s) => vn(x, y, s) * 0.57 + vn(x * 2.03, y * 2.03, s + 7) * 0.29 + vn(x * 4.1, y * 4.1, s + 13) * 0.14;
  const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, sm = v => { v = cl(v); return v * v * (3 - 2 * v); };
  const blur = (a, W, H, passes) => { let cur = a;
    for (let p = 0; p < passes; p++) { const nx = new Float32Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let acc = 0, ws = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.max(0, Math.min(W - 1, x + dx)), yy = Math.max(0, Math.min(H - 1, y + dy)), w = (dx ? 1 : 2) * (dy ? 1 : 2); acc += cur[yy * W + xx] * w; ws += w; }
        nx[y * W + x] = acc / ws; }
      cur = nx; }
    return cur; };

  const V5 = window.TerrainV5 = {
    BIOMES, AUTO,
    /* THE GROVES (build 296 — the operator, with another game's picture: "a lighter color to the … bare earth that doesn't
       have as much foliage … where the trees are, it's a lot greener and richer … leave the … lush green levels alone … it
       separates the two areas"). On the drier landscapes every wood, orchard and berry patch stands in a skirt of rich
       green brush with a ragged edge, as deep as the stand is thick, and the open ground between them is a little paler and
       barer. How strongly, a landscape each; the lush one (the Carpathian foothills) is left as it was */
    GROVE: { on: true, tuscan: 0.8, karst: 1, steppe: 1, med: 1, carpathian: 0 },
    failed: false,
    on() { return !(typeof CFG !== 'undefined' && CFG.TERRAIN && CFG.TERRAIN.V5 === false) && !this.failed; },
    choice() { return ls.get(KEY) || 'auto'; },
    // the biome a played world wears now: null = V4
    current() {
      if (!this.on()) return null;
      const c = this.choice();
      if (c === 'v4') return null;
      if (c !== 'auto' && BIOMES[c]) return c;
      const m = (typeof S !== 'undefined' && S && S.map) || {};
      // an AUTHORED world names its own landscape (js/scenarios.js — the prologue's maps)
      if (m.biome && BIOMES[m.biome]) return m.biome;
      return AUTO[(m.landform || 'valley') + ':' + (m.variant || 'classic')] || 'tuscan';
    },
    /* every edit rebuilds the fields (TerrainX.noteEdit diffs them to find what to repaint),
       so what an edit cannot change is made ONCE per world and region: the noise terms, the
       field mosaic, the dolines, and the elevation (which moves only when the water or the
       mountains do). An edit then pays a few array passes, not the noise. */
    _c: null,
    _static(W, H, P, F) {
      const key = SEED + '|' + W + 'x' + H + '|' + P.name, N = W * H;
      let c = this._c;
      if (!c || c.key !== key) {
        c = this._c = { key, nM: new Float32Array(N), nG: new Float32Array(N), nK: new Float32Array(N), nE: new Float32Array(N), nB: new Float32Array(N), mv: new Float32Array(N), mid: new Int32Array(N), pits: [], eSig: null };
        const ms = P.mScale || 9;
        if (P.dolines) { const n = Math.round(N / 100 * P.dolines);
          for (let k = 0; k < n; k++) c.pits.push([hash(k, 1, 901) * W, hash(k, 2, 901) * H, 1.1 + hash(k, 3, 901) * 1.6, 1.0 + hash(k, 4, 901) * 0.9]); }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = y * W + x;
          c.nE[i] = P.hillAmp * (fbm(x / P.hillS, y / P.hillS, 701) - 0.5) * 2;
          c.nM[i] = (fbm(x / ms, y / ms, 711) - 0.5) * (P.mAmp || 0.5) + (fbm(x / 4.5, y / 4.5, 713) - 0.5) * 0.1;
          c.nG[i] = P.geoNoise * (fbm(x / P.geoS + 30, y / P.geoS + 9, 731) - 0.5);
          c.nK[i] = fbm(x / 3 + 5, y / 3 + 50, 741);
          c.nB[i] = fbm(x / 2.1 + 11, y / 2.1 + 70, 751) - 0.5;
          if (P.mosaic) {
            /* FIELDS: the nearest of a jittered lattice, each field one crop — ripe wheat,
               green, or (a few) ploughed earth — so the land reads as a patchwork laid over
               the hills, a few large fields rather than a tile-sized checker */
            const S_ = P.mosaicS, cx = Math.floor(x / S_), cy = Math.floor(y / S_); let best = 1e9, val = 0.5, id = 0;
            for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const qx = (cx + ox + 0.15 + 0.7 * hash(cx + ox, cy + oy, 721)) * S_, qy = (cy + oy + 0.15 + 0.7 * hash(cx + ox, cy + oy, 722)) * S_, d = (x + 0.5 - qx) ** 2 + (y + 0.5 - qy) ** 2;
              if (d < best) { best = d; val = hash(cx + ox, cy + oy, 723); id = (cy + oy) * 4096 + cx + ox; } }
            c.mv[i] = val; c.mid[i] = id;
          }
        }
      }
      // the elevation: the hills, risen toward the mountains, fallen toward the water, the dolines pressed in
      let sig = 0; for (let i = 0; i < N; i++) sig = (sig * 31 + Math.round(F.dMtn[i] * 8) * 7 + Math.round(F.dWet[i] * 8)) | 0;
      if (c.eSig !== sig) {
        const E = new Float32Array(N), PIT = new Float32Array(N);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = y * W + x;
          let e = c.nE[i] + P.mtnRise * sm(1 - F.dMtn[i] / P.mtnR) - P.valley * Math.exp(-F.dWet[i] / 2.6);
          for (const [px, py, r, d] of c.pits) { const dd = ((x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2) / (r * r); if (dd < 4) { e -= d * Math.exp(-dd); PIT[i] = Math.max(PIT[i], Math.exp(-dd * 1.6)); } }
          E[i] = e;
        }
        c.Eb = blur(E, W, H, 2); c.Ebig = blur(c.Eb, W, H, 6); c.PIT = PIT; c.eSig = sig;
      }
      return c;
    },
    fields(F, terr, W, H, P) {
      SEED = TX.seed | 0;
      const N = W * H, c = this._static(W, H, P, F), Eb = c.Eb, Ebig = c.Ebig, PIT = c.PIT;
      // the town's own ground is never ploughed
      const this_near = new Uint8Array(N);
      for (const b of (TX.blds || [])) for (let y = Math.max(0, b.y - 4); y < Math.min(H, b.y + b.s + 4); y++) for (let x = Math.max(0, b.x - 4); x < Math.min(W, b.x + b.s + 4); x++) this_near[y * W + x] = 1;
      const e5 = Eb, m5 = new Float32Array(N), g5 = new Float32Array(N), k5 = new Float32Array(N), v5 = new Float32Array(N), s5 = new Float32Array(N), p5 = new Uint8Array(N);
      /* FOOD SITS DEEP IN THE GREEN: berries and orchards (FERTILE) are the land's richest
         ground, so the grass round them is lush and no bare earth shows there; the woods
         keep at least an ordinary sward. A cosmetic read of where the food already is. */
      const dFert = TX.edt(Uint8Array.from(terr, t => t === T.FERTILE ? 1 : 0), W, H).map(Math.sqrt);
      const tcM = new Uint8Array(N); for (const b of (TX.blds || [])) if (b.tc) for (let y = b.y; y < b.y + b.s; y++) for (let x = b.x; x < b.x + b.s; x++) if (x >= 0 && y >= 0 && x < W && y < H) tcM[y * W + x] = 1;
      const dTC = TX.edt(tcM, W, H).map(Math.sqrt);
      /* (v9) a dry plateau's woods are the dry wood (R.forestBiomeAt, Tiers.aridity), and a withered tree keeps no
         green round its foot: on raised ground the woods' lift on the grass fades with the plateau's dryness */
      const ev = S.map && S.map.tiered && S.map.elev;
      const ar = ev && typeof Tiers !== 'undefined' && Tiers.aridity ? Tiers.aridity(ev, S.map.terrain, W, H) : null;
      const woodK = i => (ar && ev[i] > 0 ? 1 - ar[i] : 1);
      // how deep in a grove's own green each tile lies: near a stand, deeper round a thick one, its edge wandering
      const GK = this.GROVE.on ? this.GROVE[Object.keys(BIOMES).find(k => BIOMES[k] === P)] || 0 : 0, GR = new Float32Array(N);
      if (GK) {
        const D = blur(Float32Array.from(terr, t => t === T.FOREST || t === T.FERTILE ? 1 : 0), W, H, 3);
        for (let i = 0; i < N; i++) { const d = Math.min(F.dForest[i] / (0.55 + 0.45 * woodK(i)), dFert[i]); GR[i] = GK * (d < 0.5 ? 1 : sm((Math.exp(-(d - 1) / 1.1) * 0.6 + D[i] * 0.8 + c.nB[i] * 1.0 - 0.2) / 0.42)) * (terr[i] === T.FERTILE ? 1 : woodK(i)); }
      }
      // pass 1: the raw moisture, broad (zones of several tiles, never a tile-sized checker)
      const M0 = new Float32Array(N), SL = new Float32Array(N), HO = new Float32Array(N), FE = new Float32Array(N), PL = new Uint8Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, xm = Math.max(0, x - 1), xp = Math.min(W - 1, x + 1), ym = Math.max(0, y - 1), yp = Math.min(H - 1, y + 1);
        const gx = (Eb[y * W + xp] - Eb[y * W + xm]) / (xp - xm || 1), gy = (Eb[yp * W + x] - Eb[ym * W + x]) / (yp - ym || 1);
        SL[i] = Math.hypot(gx, gy); HO[i] = Ebig[i] - Eb[i];
        const wet = Math.exp(-F.dWet[i] / (P.wetR || 3)), wood = Math.exp(-F.dForest[i] / 2), food = Math.exp(-dFert[i] / 1.6);
        let m = P.moist + wet * 0.5 + wood * 0.15 * woodK(i) + food * 0.22 + HO[i] * (P.hollowK || 0.6) + c.nM[i];
        if (P.mosaic) {
          const val = c.mv[i];
          if (val < (P.plough || 0) && !this_near[i] && dFert[i] > 3 && F.dMtn[i] > 3 && F.dWet[i] > 1.5) PL[i] = 1 + ((hash(c.mid[i], 0, 729) * 4) | 0);   // which way its furrows run
          m += P.mosaic * (val - 0.5) * (1 - wet);
        }
        M0[i] = m;
      }
      // one soft pass: a zone's edge is a few tiles of change, never a step from tile to tile
      const MB = blur(M0, W, H, 1), MF = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        let m = cl(MB[i]);
        if (P.mContrast) m = sm((m - 0.5) * P.mContrast + 0.5);
        // round the food the grass is lush, whatever the zone; round the woods at least ordinary
        const fz = sm((2.6 - dFert[i]) / 2.0), fw = sm((1.3 - F.dForest[i]) / 1.0) * 0.6 * woodK(i);
        m += (Math.max(m, P.lushT + 0.12) - m) * fz;
        m += (Math.max(m, (P.dryT + P.lushT) / 2 + 0.04) - m) * fw;
        if (GK) {
          // the skirt is the land's richest green; past it the open ground dries a shade, but never by the water
          const gr = GR[i], open = cl(1 - gr * 1.6) * cl((F.dWet[i] - 1.5) / 3) * GK;
          m += (Math.max(m, P.lushT + 0.2) - m) * gr; m -= open * 0.12;
        }
        MF[i] = m;
      }
      /* (v9) THE HIGH GROUND A STEP DRIER THAN THE LAND BELOW IT, NEVER A BIOME APART (the operator: "we don't want it
         to feel like separate biomes, but we also don't want them to feel like they're on the same plain"): a plateau's
         top has lost the woods, the berries and the water that keep its foot green, so left to itself it fell into
         another zone. Each raised tile is held to the moisture of the low ground round it (an average over the low
         ground alone, reaching a few tiles in) less a step that leans with the plateau's own dryness (Tiers.aridity) */
      if (ev && typeof Tiers !== 'undefined' && typeof TIER !== 'undefined' && TIER.TOP_STEP != null) {
        const lw = new Float32Array(N), lm = new Float32Array(N);
        for (let i = 0; i < N; i++) { const t = terr[i]; if (!(ev[i] > 0) && t !== T.WATER && t !== T.MOAT && t !== T.MOUNTAIN) { lw[i] = 1; lm[i] = MF[i]; } }
        const bw = blur(lw, W, H, 10), bm = blur(lm, W, H, 10);
        for (let i = 0; i < N; i++) {
          if (!(ev[i] > 0) || bw[i] < 0.004) continue;
          const floor = bm[i] / bw[i] - TIER.TOP_STEP - TIER.TOP_ARID * (ar ? ar[i] : 0.5);
          if (MF[i] < floor) MF[i] = floor;
        }
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, slope = SL[i], hollow = HO[i], crest = -hollow, flat = 1 - cl(slope * 2.5);
        let m = MF[i];
        // no field is ploughed up on a terrace's high ground (its top is the barren upland), nor across its edge
        const plough = PL[i] && !(S.map && S.map.tiered && S.map.elev && (S.map.elev[i] || S.map.terrain[i] === T.CLIFF || S.map.terrain[i] === T.RAMP)) ? PL[i] : 0;
        let g = P.geoBase + P.geoSlope * slope + P.geoCrest * crest + (P.geoHollow || 0) * Math.max(0, hollow) * flat + P.geoDry * (0.5 - m) + c.nG[i];
        if (plough) g = Math.max(g, 0.95);
        // a doline's floor is red earth (where the Karst is farmed): bare ground, terra rossa
        const pit = P.geoPit ? PIT[i] * P.geoPit : 0;
        if (pit > 0.05) g = Math.max(g, Math.min(0.9, pit));
        g *= cl((F.dWet[i] - (P.geoWetClear || 1.2)) / 1.5);          // the bank stays green
        g *= cl((dFert[i] - 1.6) / 2.0);                               // and so does the orchard's ground
        if (P.yard !== false) g *= 0.35 + 0.65 * cl((dTC[i] - 1.5) / 2.5);   // and the hall's own yard is mostly sward (the karst's is rock)
        if (GK && !plough) { const gr = GR[i]; g = g * (1 - gr) + cl(1 - gr * 1.8) * GK * 0.1 * cl((F.dWet[i] - 2) / 2.5) * cl((dFert[i] - 2) / 2); }   // (no bare earth in the brush, a breath more in the open)
        g = cl(g);
        const k = plough || pit > 0.4 ? 1 : P.kMode === 'hollow' ? sm(hollow * 2.2 + 0.35) : P.kMode === 'crest' ? sm(crest * 2.2 + 0.45) : P.kMode === 'slope' ? sm(0.7 - slope * 1.5) : c.nK[i];
        m5[i] = cl(m); g5[i] = g; k5[i] = k; p5[i] = plough;
        v5[i] = cl(m * 1.1 - g * 0.9 + 0.15) + GR[i] * 0.25;                // and a few more tufts and flowers round the brush
        /* THE ARID PLANTS: only where the ground is truly dry, mostly at the edge of bare
           earth (the karst's on the rock's edge); the core then sets them down in a few
           tiny patches, gated again by a broad field, so most dry ground carries none */
        const dry = cl((P.dryT + 0.12 - m) / 0.25), edge = Math.exp(-(((g - 0.5) / 0.16) ** 2));
        s5[i] = cl(P.shrubMode === 'rockEdge' ? edge * (0.3 + dry * 0.7) : P.shrubMode === 'dry' ? dry * (0.35 + edge * 0.65) : 0)
          * cl((F.dWet[i] - 1) / 1.5) * cl((dFert[i] - 2) / 2) * cl((F.dForest[i] - 1) / 1.5);
      }
      Object.assign(F, { e5, m5, g5, k5, v5, s5, p5 });
      // where the drawn brush lies (js/brush-art.js, laid by the core's decorItems): the groves, never over ore, gold, rock or a slope
      // (close in: under the stand itself and a stride past it, in patches, so the green grass shows between and round them)
      if (GK) F.b5 = GR.map((v, i) => { const t = terr[i]; if (t !== T.FOREST && t !== T.FERTILE && t !== T.GRASS) return 0;
        return cl(1.06 - Math.min(F.dForest[i], dFert[i]) * 0.58 + c.nB[i] * 1.25) * (t === T.FERTILE ? 1 : woodK(i)); });
    },
  };

  // ---- the hooks: the fields join buildFields, the region joins the world -----------
  const bf = TX.buildFields, wo = TX.world;
  TX.buildFields = function () {
    const r = bf.apply(this, arguments), b = V5.current();
    this._v5 = b;
    if (b) try { V5.fields(this.F, this.terr(), CFG.W, CFG.H, BIOMES[b]); }
    catch (e) {
      // a fault stands V5 down for the session: the world paints as V4, never as a broken map
      V5.failed = true; this._v5 = null;
      for (const k of ['e5', 'm5', 'g5', 'k5', 'v5', 's5', 'p5', 'b5']) delete this.F[k];
      try { console.warn('Terrain V5 stood down:', e); } catch (e2) {}
    }
    // (v9) the plateau's woods follow the ground as it is painted (Tiers.noteGround: once a world)
    if (this._v5 && typeof Tiers !== 'undefined' && Tiers.noteGround) {
      try { Tiers.noteGround(this.F, BIOMES[this._v5], CFG.W, CFG.H); } catch (e) { try { console.warn('the dry wood stood down:', e); } catch (e2) {} }
    }
    return r;
  };
  TX.world = function () { const w = wo.apply(this, arguments); w.R5 = this._v5 ? BIOMES[this._v5] : null;
    if (w.R5 && this.F && this.F.b5 && typeof BRUSH_ART !== 'undefined') w.R5 = Object.assign({}, w.R5, { brush: BRUSH_ART }); return w; };

  // ---- the switch on the test page ------------------------------------------------------
  V5.set = function (choice) {
    ls.set(KEY, choice === 'auto' ? null : choice);
    V5.paint();
    if (TX.on) { const act = TX.activate(); if (act && act.then) act.then(() => { try { R.fogDirty = true; } catch (e) {} }); }
    const b = V5.current();
    try { G.log('🌄 Land: ' + (b ? BIOMES[b].name : 'V4 (today\'s live ground)') + (V5.choice() === 'auto' ? ' — chosen by the world' : ''), 'note'); } catch (e) {}
  };
  V5.paint = function () {
    const el = document.getElementById('v5biome'); if (!el) return;
    const c = V5.choice(), b = V5.current();
    el.querySelector('.v5cur').textContent = (b ? BIOMES[b].short : 'V4') + (c === 'auto' ? ' (auto)' : '');
    for (const btn of el.querySelectorAll('[data-b]')) btn.classList.toggle('on', btn.dataset.b === c);
  };
  V5.mount = function () {
    if (document.getElementById('v5biome')) return;
    const st = document.createElement('style');
    st.textContent = `#v5biome{position:fixed;z-index:12;right:max(8px,env(safe-area-inset-right,0px));bottom:200px;font:600 12px/1.2 system-ui,sans-serif;color:#f3ead2;display:none;display:none;flex-direction:column-reverse;align-items:flex-end}
body.ingame #v5biome{display:flex}
#v5biome .v5chip{background:rgba(24,18,12,.88);border:1px solid #c8a24a;border-radius:8px;padding:7px 10px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.4);white-space:nowrap}
#v5biome .v5list{display:none;margin-bottom:6px;max-height:60vh;overflow:auto;background:rgba(24,18,12,.94);border:1px solid #c8a24a;border-radius:8px;padding:6px;width:min(250px,calc(100vw - 32px))}
#v5biome.open .v5list{display:block}
#v5biome .v5list button{display:block;width:100%;text-align:left;background:none;border:0;color:#f3ead2;font:inherit;padding:8px 8px;border-radius:6px;cursor:pointer;min-height:36px}
#v5biome .v5list button.on{background:#c8a24a;color:#1a120a}
#v5biome .v5list small{display:block;font-weight:400;opacity:.75;margin-top:2px;font-size:11px}`;
    document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'v5biome';
    const opts = [['auto', 'Auto', 'The world chooses: Karst highlands, Steppe valley, island garrigue…'], ['v4', 'V4', "Today's live ground, for comparison"]].concat(Object.keys(BIOMES).map(k => [k, BIOMES[k].name, BIOMES[k].ref]));
    el.innerHTML = '<div class="v5chip">🌄 Land: <span class="v5cur"></span> ▾</div><div class="v5list">' + opts.map(([k, n, d]) => `<button data-b="${k}">${n}<small>${d}</small></button>`).join('') + '</div>';
    el.querySelector('.v5chip').addEventListener('click', e => { e.stopPropagation(); el.classList.toggle('open'); });
    for (const btn of el.querySelectorAll('[data-b]')) btn.addEventListener('click', e => { e.stopPropagation(); el.classList.remove('open'); V5.set(btn.dataset.b); });
    for (const t of ['pointerdown', 'touchstart', 'mousedown']) el.addEventListener(t, e => e.stopPropagation());
    document.body.appendChild(el);
    // ride just above the build bar, whatever its height (it folds and unfolds)
    const seat = () => { const bb = document.getElementById('bottombar'), r = bb && bb.getBoundingClientRect(); el.style.bottom = (r && r.height ? Math.max(12, innerHeight - r.top + 10) : 200) + 'px'; };
    seat(); setInterval(seat, 500); addEventListener('resize', seat);
    V5.paint();
  };
  try { const q = new URLSearchParams(location.search).get('biome'); if (q && (q === 'auto' || q === 'v4' || BIOMES[q])) ls.set(KEY, q === 'auto' ? null : q); } catch (e) {}
  // the switch is a tester's tool: a test page, or a device that asked for a landscape by link
  V5.tester = function () { try { return /^\/test\d*\//.test(location.pathname) || new URLSearchParams(location.search).has('biome') || ls.get(KEY) != null; } catch (e) { return false; } };
  /* PUT AWAY FOR NOW (operator, build 182: "hide the ability for me to change
     the map background for now… Will be useful in the future for additional map
     designs, but right now it just clutters my UI"): nothing is mounted. The
     chip, the list and V5.set stand ready (CHIP true brings it back as it was);
     a ?biome= link still forces a landscape and ?biome=auto still undoes it */
  V5.CHIP = false;
  if (V5.CHIP && V5.tester()) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => V5.mount()); else V5.mount(); }
  // a new or loaded world repaints the chip (auto follows the world's name)
  const ng = G.newGame, lj = G.loadJSON;
  G.newGame = function () { const r = ng.apply(this, arguments); V5.paint(); return r; };
  G.loadJSON = function () { const r = lj.apply(this, arguments); V5.paint(); return r; };
})();
