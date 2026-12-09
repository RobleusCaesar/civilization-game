"use strict";
/* THE TERRACES (js/tiers.js, tests/terraces.mjs) — topography: large flat tiers
   stepping down toward the water, joined by short cliffs and walkable ramps.

   THE MODEL. A founded world carries S.map.elev, one Uint8Array of tiers (0 the
   base, up to 3), deterministic from the seed (its own side stream, never the
   run's roll). Height changes only where the terrain says so:
     T.CLIFF  the upper tier's boundary tile wherever a lower tier (or the water)
              touches it, 8 ways round — impassable, unbuildable, never terraformed.
              Because a cliff is a TILE, every rule that already asks
              Path.passable (pathing, floods, the rival's reads, the seal checks)
              sees it with nothing new; and because the band is 8-connected,
              Path.canStep's corner rule leaves no diagonal leak between tiers.
     T.RAMP   a cliff tile cut into a slope that joins a tier to the one below it,
              in a straight run — walkable, unbuildable, a road may cross it.
   Every other tile of a tier is flat buildable ground, so a building stands on
   one tier by construction (and Bld.canPlace asks it anyway: code 'tier').

   THE GEOLOGY. A potential field per landform decides where the land rises —
   toward the mountains (foothill benches, the top tier hugging the rock), away
   from the water (terraces parallel to the shore, the water always lowest), up
   to the board's edges in a valley, along an escarpment (one long cliff line with
   ramps through it), and onto exposed headlands as sea cliffs — then it is
   quantized, cleaned (no tier narrower than a few tiles, no tiny plateaus or
   pits), kept clear round both seats (SEAT_R) and given ramps until every tier of
   every land mass is reachable. A world that cannot be joined re-rolls its
   elevation; one that still cannot stays flat.

   THE PICTURE is the renderer's (Tiers.paint, from R.drawTile): a south face of
   the DRAWN ROCK (js/tiers-rock.js, a PixelLab strip made against the shipped
   mountain kit and installed by tools/cliff-art.mjs; the procedural blocks stand
   in without it) under a lit lip with grass hanging over it, a thin dark lip on
   a north drop, steep rock on an east or west drop, a shadow cast south-east
   onto the tier below, scree at the foot, a wave-cut shelf under a sea cliff —
   every line wandering in world space, never on the tile grid — and each tier a
   step lighter and drier (a warm wash in the cache, so the tone steps exactly at
   the tier line). A ramp is a gap in the face, its slope graded from the top's
   tone to the foot's, and the track down it is the road painter's worn track
   (Roads.gateRoads). Every visual is a dial (TIER, the ?dev=1 Land bench's TIER
   group). */

const TIER = {
  // --- the face (a south-facing drop: the camera sees it) -------------------
  FACE_H: 25,          // px the face drops, lip to foot (a tile is 32)…
  FACE_VAR: 5,         // …give or take this, wandering along the face (never a ruled ribbon)
  WANDER: 4.2,         // how far the tier line wanders either way (world-space noise, a fine and a broad octave)
  LIP: 2,              // px of lit lip along the top of a face
  OVERHANG: 0.62,      // share of columns where grass and roots hang over the lip
  STRATA: 5,           // px between bedding seams on a face (blocks between them)
  BLOCK: 11,           // px a face's blocks run, give or take half
  CRACKS: 0.12,        // share of blocks split by a dark crack
  ROCK_TEX: 1,         // 1: the face wears the drawn rock (js/tiers-rock.js); 0: the procedural blocks above
  // --- the other three ways a tier ends -------------------------------------
  SIDE_W: 7,           // px of steep rock on an east or west drop
  RIM_W: 2,            // px of dark lip on a north drop (the drop itself is hidden)
  CREST_W: 3,          // px of broken crest stone just inside a north lip
  // --- the tier below --------------------------------------------------------
  SHADOW_X: 9,         // the cast shadow's reach south-east of the plateau (px)
  SHADOW_Y: 15,
  SHADOW_A: 0.34,      // its darkness at the foot (two dithered steps)
  SCREE: 0.55,         // talus density at the foot of a face
  SCREE_W: 9,          // px of talus below the foot
  SHELF_W: 5,          // px of wave-cut rock shelf under a sea cliff
  // --- ramps -------------------------------------------------------------------
  RAMP_TAPER: 11,      // px over which a face beside a ramp sinks to nothing (the cut's shoulder)
  RAMP_PATH: 4,        // px half-width of the worn path down a ramp (a wide ramp, a little more)
  RAMP_EXT: 8,         // px the path runs on past the ramp onto either tier, narrowing
  RAMP_ROAD: 1,        // 1: the track down a ramp is the road painter's worn track (js/roads.js); 0: the painter's own path
  RAMP_SHADE: 0.22,    // the slope's own light: shade falling south or east, light falling north or west
  // --- tone (both renderers: a wash in the cache, so it steps at the painter's own tier line) ---
  TINT: 0.075,         // per tier: the ground a little lighter and drier (a warm wash laid in the cache, its
                       // edge the painter's own tier line — so the tone steps exactly where the cliff is)
  // --- tone in the V4/V5 core (F.tz): off — the core blends per tile, a soft square at each step
  CORE_LIFT: 0,        // per tier: the grass a little lighter…
  CORE_DRY: 0,         // …and drier (toward the dry grass ramp)
};

const Tiers = {
  KEY: 'neo-tiers',
  SEAT_R: 9,           // tiles kept flat (tier 0, no cliff, no ramp) round each seat's hall
  RAMP_EVERY: 16,      // a ramp for every this many cliff tiles between two tier regions
  /* WHO GETS THEM. ?tiers=1 / ?tiers=0 choose for this device (remembered until
     ?tiers=auto); otherwise a test page does and the live game does not
     (CFG.TIERS.ON / TEST). Read when a world is FOUNDED: a loaded world keeps
     the elevation its save carries, whatever this says. */
  on() {
    let q = null, st = null;
    try { q = new URLSearchParams(location.search).get('tiers'); } catch (e) {}
    try {
      if (q === '1' || q === '0') localStorage.setItem(this.KEY, q);
      else if (q === 'auto') localStorage.removeItem(this.KEY);
      st = localStorage.getItem(this.KEY);
    } catch (e) { st = q === '1' || q === '0' ? q : null; }
    if (st === '1') return true;
    if (st === '0') return false;
    const C = (typeof CFG !== 'undefined' && CFG.TIERS) || {};
    if (C.ON) return true;
    return !!(C.TEST && typeof Backend !== 'undefined' && Backend.testSlot && Backend.testSlot());
  },

  /* ---- the geology, per landform (each variant inherits and leans) ----------
     Terms of the potential P (tiers, before the floor):
       mtn    × (1 - dMtn/mtnR)            foothill benches, the top hugging the rock
       edge   × (1 - dEdge/(edgeR·W))      a valley's rim (faded out round the seats)
       inland × ((dWater - inW0)/inR)      terraces parallel to the shore
       noise  × fbm                         plateaus and benches at noiseS tiles
       scarps                               long single cliff lines (count, a roll)
       head                                 a share of exposed coast raised to a sea cliff
     capped by the water (no tier within `beach` of it, one more each 1/slope)
     and held flat round the seats. `max` is the highest tier. */
  PROFILE: {
    valley:    { max: 2, mtn: 2.1, mtnR: 8, edge: 1.7, edgeR: 0.22, inland: 0.35, inW0: 3, inR: 8, noise: 0.5, noiseS: 9, scarps: 0.55, beach: 2, slope: 0.55, head: 0 },
    lakeland:  { max: 2, mtn: 1.6, mtnR: 6, edge: 0, edgeR: 0.2, inland: 1.25, inW0: 3, inR: 6, noise: 0.42, noiseS: 8, scarps: 0.15, beach: 2, slope: 0.45, head: 0.035 },
    highlands: { max: 3, mtn: 3.2, mtnR: 10, edge: 0.4, edgeR: 0.2, inland: 0.4, inW0: 3, inR: 8, noise: 0.75, noiseS: 8, scarps: 1.3, beach: 2, slope: 0.6, head: 0.14 },
    islands:   { max: 2, mtn: 1.9, mtnR: 6, edge: 0, edgeR: 0.2, inland: 1.75, inW0: 1, inR: 3, noise: 0.38, noiseS: 7, scarps: 0, beach: 1.5, slope: 0.75, head: 0.3, open: 1, minArea: 18, minArea2: 14 },
  },
  VARIANT: {
    // valley: a broad floor, terraces up to the rim
    steppe:      { scarps: 1.4, noise: 0.3, edge: 1.3 },                  // a cuesta across open country
    greatforest: { noise: 0.4, edge: 1.4 },
    oldcountry:  { noise: 0.62, noiseS: 7, inland: 0.6 },                 // old terraced hill country
    // lakeland: gentle shore steps
    delta:       { max: 1, inland: 0.9, inR: 8, noise: 0.3, scarps: 0 },  // nearly flat
    greatlake:   { inland: 1.7, inW0: 3, inR: 5, head: 0.07 },            // terraces stepping down to the great lake
    pondlands:   { max: 1, inland: 1.05, noise: 0.3 },
    // highlands: the most dramatic
    karst:       { max: 2, noise: 1.05, noiseS: 6, mtn: 2.4, mtnR: 7, scarps: 0.6 },   // limestone plateaus with steep sides
    highpasses:  { mtn: 3.4, mtnR: 12, scarps: 0.8 },                     // broad benches up to the great wall
    foothills:   { max: 2, mtn: 2.3, mtnR: 7, noise: 0.6, scarps: 0.7 },   // many low benches round many crags
    // islands: beaches in coves, cliffs on headlands, a raised interior
    fjord:       { head: 0.42, inland: 1.7, slope: 0.8 },                 // steep-sided inlets
    archipelago: { max: 1, inland: 1.2, head: 0.1 },                      // small isles: a low raised heart
    greatisle:   { inland: 2.0, inR: 5, head: 0.12 },                     // a great island plateau
  },
  profile(landform, variant) {
    return Object.assign({}, this.PROFILE[landform] || this.PROFILE.valley, this.VARIANT[variant] || {});
  },

  // a chamfer distance (8 ways, √2 diagonals) to every tile where src[i] is set; Infinity where none
  dist(src, W, H) {
    const d = new Float32Array(W * H).fill(1e9), D = Math.SQRT2;
    for (let i = 0; i < W * H; i++) if (src[i]) d[i] = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) { v = Math.min(v, d[i - W] + 1); if (x > 0) v = Math.min(v, d[i - W - 1] + D); if (x < W - 1) v = Math.min(v, d[i - W + 1] + D); }
      d[i] = v;
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x; let v = d[i];
      if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < H - 1) { v = Math.min(v, d[i + W] + 1); if (x < W - 1) v = Math.min(v, d[i + W + 1] + D); if (x > 0) v = Math.min(v, d[i + W - 1] + D); }
      d[i] = v;
    }
    return d;
  },

  /* ---- the generator's door (MapGen.generate, after the water and the rock,
     before the resources: a resource only ever paints GRASS, so it can never
     sit on a cliff or block a ramp from inside it). Writes T.CLIFF / T.RAMP into
     `t` and returns the elevation, or null (a flat world). Draws nothing from the
     run's roll: its stream is the seed's own (`::tiers`, `::tiersN` on a retry). */
  make(t, W, H, o) {
    const prof = this.profile(o.landform, o.variant);
    for (let attempt = 0; attempt < 4; attempt++) {
      const tt = t.slice();
      const r = this._make(tt, W, H, o, prof, attempt);
      if (r) { for (let i = 0; i < W * H; i++) t[i] = tt[i]; return r; }
    }
    return null;
  },
  _make(t, W, H, o, P, attempt) {
    const rnd = mulberry32(hashSeed(String(o.seed) + '::tiers' + (attempt ? attempt : '')));
    const on = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;
    const N = W * H, water = new Uint8Array(N), mtn = new Uint8Array(N);
    for (let i = 0; i < N; i++) { water[i] = t[i] === T.WATER ? 1 : 0; mtn[i] = t[i] === T.MOUNTAIN ? 1 : 0; }
    let anyWater = false; for (let i = 0; i < N; i++) if (water[i]) { anyWater = true; break; }
    let anyMtn = false; for (let i = 0; i < N; i++) if (mtn[i]) { anyMtn = true; break; }
    const dW = this.dist(water, W, H), dM = this.dist(mtn, W, H);
    const seats = [o.player, o.ai].filter(Boolean).map(s => ({ x: s.x + 1, y: s.y + 1 }));
    // value noise on a seeded lattice (the side stream: no run draws)
    const salt = (rnd() * 4294967296) >>> 0;
    const lat = (ix, iy, s) => { let k = Math.imul(ix * 374761393 + iy * 668265263 + s * 1442695041, 1) ^ salt; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, s) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = lat(x0, y0, s), b = lat(x0 + 1, y0, s), c = lat(x0, y0 + 1, s), d = lat(x0 + 1, y0 + 1, s);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
    const fbm = (x, y, s) => vn(x, y, s) * 0.62 + vn(x * 2.07, y * 2.07, s + 5) * 0.27 + vn(x * 4.3, y * 4.3, s + 9) * 0.11;
    // escarpments: long lines across open country, never through a seat's clearing
    const scarps = [];
    let nS = Math.floor(P.scarps) + (rnd() < P.scarps % 1 ? 1 : 0);
    for (let i = 0, guard = 0; i < nS && guard < 40; guard++) {
      const th = rnd() * Math.PI, nx = Math.cos(th), ny = Math.sin(th);
      const cx = W * (0.3 + rnd() * 0.4), cy = H * (0.3 + rnd() * 0.4), off = nx * cx + ny * cy;
      if (seats.some(s => Math.abs(nx * s.x + ny * s.y - off) < this.SEAT_R + 4)) continue;
      // a real escarpment bends and ends: a slow bow, a long wander, and a length short of the board
      const along = -ny * cx + nx * cy, len = Math.max(W, H) * (0.45 + rnd() * 0.35);
      scarps.push({ nx, ny, off, along, len, bow: (rnd() - 0.5) * 0.06, side: rnd() < 0.5 ? 1 : -1, s: 31 + i * 7, amp: 3.2 + rnd() * 2.4 });
      i++;
    }
    // exposed headlands (a share of the coast, picked by exposure, in clusters)
    let head = null;
    if (P.head > 0 && anyWater) {
      const cand = [];
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
        const i = y * W + x; if (water[i] || mtn[i] || dW[i] > 1.01) continue;
        let w = 0, n = 0;
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
          if (dx * dx + dy * dy > 17) continue; const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; n++; if (water[yy * W + xx]) w++;
        }
        const ex = w / n;
        if (ex > 0.5 && !seats.some(s => Math.hypot(s.x - x, s.y - y) < this.SEAT_R + 5)) cand.push({ x, y, e: ex + (rnd() - 0.5) * 0.12 });
      }
      cand.sort((a, b) => b.e - a.e);
      const want = Math.round(cand.length * P.head), pick = [];
      for (const c of cand) { if (pick.length >= Math.max(1, want / 3)) break; if (pick.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 7)) continue; pick.push(c); }
      if (pick.length) {
        head = new Float32Array(N);
        for (const p of pick) { const rr = 3 + rnd() * 3;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x - p.x, y - p.y); if (d < rr + 2) head[y * W + x] = Math.max(head[y * W + x], Math.min(1, (rr + 2 - d) / 2)); } }
      }
    }
    // the potential
    const Pf = new Float32Array(N), tier = new Uint8Array(N);
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (water[i]) { Pf[i] = -1; continue; }
      let dS = 1e9; for (const s of seats) dS = Math.min(dS, Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y));
      const dE = Math.min(x, y, W - 1 - x, H - 1 - y);
      let p = 0;
      if (anyMtn) p += P.mtn * clamp01(1 - dM[i] / P.mtnR);
      if (P.edge) p += P.edge * clamp01(1 - dE / (P.edgeR * W)) * clamp01((dS - 12) / 8);
      if (anyWater && P.inland) p += P.inland * clamp01((dW[i] - P.inW0) / P.inR);
      p += P.noise * (fbm(x / P.noiseS, y / P.noiseS, 3) - 0.5) * 2;
      for (const sc of scarps) {
        const t_ = -sc.ny * x + sc.nx * y - sc.along;
        if (Math.abs(t_) > sc.len / 2 + (fbm(x / 5, y / 5, sc.s + 3) - 0.5) * 6) continue;
        const wob = (fbm(x / 13, y / 13, sc.s) - 0.5) * sc.amp * 2 + (fbm(x / 5, y / 5, sc.s + 1) - 0.5) * 2.2;
        const sd = (sc.nx * x + sc.ny * y - sc.off + wob + sc.bow * t_ * t_) * sc.side;
        if (sd > 0) p += 1;
      }
      if (head) p += head[i] * 1.6;
      // the water is always lowest: no tier within `beach` of it, one more per 1/slope tiles —
      // but a headland may rise straight off the water as a sea cliff
      if (anyWater) {
        const cap = dW[i] <= P.beach ? 0.5 : (dW[i] - P.beach) * P.slope + 0.5;
        p = Math.min(p, head && head[i] > 0.5 ? Math.max(cap, 1.6) : cap);   // one tier: a sea cliff, never a mountain wall
      }
      // the seats stay flat (tier 0), and the tiers step up gently beyond their clearing
      if (dS < this.SEAT_R) p = Math.min(p, 0.5);
      else if (dS < this.SEAT_R + 3) p = Math.min(p, 1.5);
      else if (dS < this.SEAT_R + 6) p = Math.min(p, 2.5);
      Pf[i] = p;
    }
    // the masks, nested and cleaned: tier ≥ k only inside tier ≥ k-1 eroded by 3
    const inMask = (k) => { const m = new Uint8Array(N); for (let i = 0; i < N; i++) if (!water[i] && Pf[i] >= k) m[i] = 1; return m; };
    let prev = null;
    const masks = [];
    for (let k = 1; k <= P.max; k++) {
      let m = inMask(k);
      if (prev) { const er = this.erode(prev, W, H, 3, mtn); for (let i = 0; i < N; i++) m[i] &= er[i]; }
      m = this.clean(m, W, H, mtn, water, k === 1 ? (P.open || 2) : 1, k === 1 ? (P.minArea || 40) : (P.minArea2 || 26), 22);
      if (prev) for (let i = 0; i < N; i++) m[i] &= prev[i];
      let any = false; for (let i = 0; i < N; i++) if (m[i] && !mtn[i]) { any = true; break; }
      if (!any) break;
      masks.push(m); prev = m;
    }
    for (let i = 0; i < N; i++) { let v = 0; for (const m of masks) if (m[i] && !mtn[i]) v++; tier[i] = water[i] ? 0 : v; }
    // the board's rim keeps the tier of the tile inside it (no cliff along the black)
    this._rim(tier, W, H);
    // mountains take the highest tier beside them: they stand on the top, never in a pit
    this._mtnTier(tier, mtn, W, H);
    // cliffs, then the small pockets a cliff left too narrow to live in, then ramps
    for (let pass = 0; pass < 8; pass++) {
      this._cliffs(t, tier, W, H, water, mtn);
      if (!this._pockets(t, tier, W, H, water, mtn)) break;
    }
    this._cliffs(t, tier, W, H, water, mtn);
    if (!this._ramps(t, tier, W, H, water, mtn, rnd, seats)) return null;
    let nc = 0; for (let i = 0; i < N; i++) if (t[i] === T.CLIFF || t[i] === T.RAMP) nc++;
    if (!nc) return null;
    return { elev: tier };
  },
  _rim(tier, W, H) {
    for (let x = 0; x < W; x++) { tier[x] = tier[W + x]; tier[(H - 1) * W + x] = tier[(H - 2) * W + x]; }
    for (let y = 0; y < H; y++) { tier[y * W] = tier[y * W + 1]; tier[y * W + W - 1] = tier[y * W + W - 2]; }
  },
  _mtnTier(tier, mtn, W, H) {
    const N = W * H;
    for (let i = 0; i < N; i++) if (mtn[i]) tier[i] = 0;
    // flood the highest neighbouring land tier into the rock, a ring at a time
    for (let it = 0; it < 30; it++) {
      let moved = false;
      for (let i = 0; i < N; i++) {
        if (!mtn[i]) continue; const x = i % W, y = (i / W) | 0; let v = tier[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx; if (tier[j] > v) v = tier[j];
        }
        if (v !== tier[i]) { tier[i] = v; moved = true; }
      }
      if (!moved) break;
    }
  },
  // erode a mask by r tiles (mountains and the board's rim count as inside: no erosion off them)
  erode(m, W, H, r, mtn) {
    const N = W * H, out = new Uint8Array(N), src = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; const rim = x === 0 || y === 0 || x === W - 1 || y === H - 1; src[i] = !(m[i] || (mtn && mtn[i]) || rim) ? 1 : 0; }
    const d = this.dist(src, W, H);
    for (let i = 0; i < N; i++) out[i] = m[i] && d[i] > r ? 1 : 0;
    return out;
  },
  // an opening by r (thin spurs and necks go), then small parts go and small holes fill
  clean(m, W, H, mtn, water, r, minArea, holeArea) {
    const N = W * H;
    let e = this.erode(m, W, H, r, mtn);
    // dilate back by r, inside the original mask
    const src = new Uint8Array(N); for (let i = 0; i < N; i++) src[i] = e[i];
    const d = this.dist(src, W, H);
    const o = new Uint8Array(N); for (let i = 0; i < N; i++) o[i] = m[i] && d[i] <= r + 0.01 ? 1 : 0;
    // small parts (4-connected, land only)
    const lab = new Int32Array(N).fill(-1);
    for (let i0 = 0; i0 < N; i0++) {
      if (!o[i0] || lab[i0] >= 0) continue;
      const q = [i0]; lab[i0] = i0;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (o[j] && lab[j] < 0) { lab[j] = i0; q.push(j); } } }
      let land = 0; for (const c of q) if (!mtn[c]) land++;
      if (land < minArea) for (const c of q) o[c] = 0;
    }
    // small holes (land not in the mask, enclosed, not touching water)
    const hl = new Int32Array(N).fill(-1);
    for (let i0 = 0; i0 < N; i0++) {
      if (o[i0] || water[i0] || hl[i0] >= 0) continue;
      const q = [i0]; hl[i0] = i0; let wet = false, edge = false;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        if (x <= 1 || y <= 1 || x >= W - 2 || y >= H - 2) edge = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx;
          if (water[j]) { wet = true; continue; } if (!o[j] && hl[j] < 0) { hl[j] = i0; q.push(j); } } }
      if (!wet && !edge && q.length < holeArea) for (const c of q) o[c] = 1;
    }
    return o;
  },
  // the cliff band: an upper-tier land tile with any lower land or water within its 8 neighbours
  _cliffs(t, tier, W, H, water, mtn) {
    this._rim(tier, W, H);                                   // the rim follows whatever the tiers inside it became
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (t[i] === T.CLIFF) t[i] = T.GRASS;
      if (water[i] || mtn[i] || t[i] === T.RAMP) continue;
      const k = tier[i]; if (!k) continue;
      let low = false;
      for (let dy = -1; dy <= 1 && !low; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const xx = x + dx, yy = y + dy;
        if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue;
        const j = yy * W + xx; if (mtn[j]) continue;
        if (tier[j] < k) { low = true; break; }
      }
      if (low) t[i] = T.CLIFF;
    }
  },
  // walkable components (land, not a cliff; a ramp is walkable) — 4-connected
  _comps(t, W, H, water, mtn) {
    const N = W * H, lab = new Int32Array(N).fill(-1), sizes = [];
    for (let i0 = 0; i0 < N; i0++) {
      const x0 = i0 % W, y0 = (i0 / W) | 0;
      if (lab[i0] >= 0 || water[i0] || mtn[i0] || t[i0] === T.CLIFF || !(x0 > 0 && y0 > 0 && x0 < W - 1 && y0 < H - 1)) continue;
      const id = sizes.length, q = [i0]; lab[i0] = id;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const j = yy * W + xx;
          if (lab[j] >= 0 || water[j] || mtn[j] || t[j] === T.CLIFF) continue; lab[j] = id; q.push(j); } }
      sizes.push(q.length);
    }
    return { lab, sizes };
  },
  /* A raised pocket too small to live on goes back down a tier, and the cliffs
     that held it with it; a sunken one comes up. And a cliff with no ground of
     its own tier beside it (a sliver of mask the cleaning left all edge) is no
     cliff of anything: it comes down too. True when something moved. */
  _pockets(t, tier, W, H, water, mtn) {
    const { lab, sizes } = this._comps(t, W, H, water, mtn);
    const N = W * H, set = new Map();
    for (let i = 0; i < N; i++) {
      const c = lab[i]; if (c < 0 || sizes[c] >= 9) continue;
      const x = i % W, y = (i / W) | 0, k = tier[i];
      let up = false, down = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx; if (lab[j] === c || mtn[j]) continue;
        if (tier[j] > k) up = true; else if (tier[j] < k) down = true;
      }
      if (down && k > 0) set.set(i, k - 1);
      else if (up && !water[i]) set.set(i, k + 1);
    }
    // a lowered pocket's own cliffs: those with no ground of their tier outside it
    for (const [i, v] of [...set]) {
      if (v >= tier[i]) continue;
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = (y + dy) * W + x + dx; if (t[j] !== T.CLIFF || tier[j] !== tier[i] || set.has(j)) continue;
        const jx = j % W, jy = (j / W) | 0; let keeps = false;
        for (let ey = -1; ey <= 1 && !keeps; ey++) for (let ex = -1; ex <= 1; ex++) {
          const q = (jy + ey) * W + jx + ex;
          if (q !== j && !set.has(q) && tier[q] === tier[j] && t[q] !== T.CLIFF && !water[q] && !mtn[q]) { keeps = true; break; }
        }
        if (!keeps) set.set(j, tier[j] - 1);
      }
    }
    // orphan cliffs
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.CLIFF || set.has(i)) continue;
      let own = false;
      for (let dy = -1; dy <= 1 && !own; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = (y + dy) * W + x + dx;
        if (j !== i && tier[j] === tier[i] && t[j] !== T.CLIFF && !water[j] && !mtn[j]) { own = true; break; }
      }
      if (!own && tier[i] > 0) set.set(i, tier[i] - 1);
    }
    if (!set.size) return false;
    for (const [i, v] of set) tier[i] = v;
    for (let i = 0; i < N; i++) if (t[i] === T.CLIFF) t[i] = T.GRASS;
    return true;
  },
  /* RAMPS: a cliff tile with its upper tier on one side and the tier below on the
     other, in a straight line, flanked by cliff on both sides — so a ramp is cut
     INTO a run and reads as one. One per RAMP_EVERY cliff tiles between each pair
     of regions (at least one), spread along the run, 1-3 wide; then every region
     of every land mass is joined to its land mass's seat (or largest) region.
     False when one cannot be joined: the caller re-rolls. */
  _ramps(t, tier, W, H, water, mtn, rnd, seats, depth) {
    const N = W * H;
    if ((depth | 0) > 48) return false;
    const walk = (j) => !water[j] && !mtn[j] && t[j] !== T.CLIFF;
    let { lab, sizes } = this._comps(t, W, H, water, mtn);
    const cands = [];
    const DIRS = [[0, -1, 0, 1], [0, 1, 0, -1], [-1, 0, 1, 0], [1, 0, -1, 0]];   // [upper dx,dy, lower dx,dy]
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x; if (t[i] !== T.CLIFF) continue; const k = tier[i];
      for (const [ux, uy, lx, ly] of DIRS) {
        const u = (y + uy) * W + x + ux, l = (y + ly) * W + x + lx;
        if (!walk(u) || !walk(l) || tier[u] !== k || tier[l] !== k - 1) continue;
        // the far approach tiles must be the same tiers too (a ramp leads somewhere)
        const u2 = (y + 2 * uy) * W + x + 2 * ux, l2 = (y + 2 * ly) * W + x + 2 * lx;
        if (!walk(u2) || !walk(l2) || tier[u2] !== k || tier[l2] !== k - 1) continue;
        // flanked across its axis by cliff of the same tier (or the run's end)
        const px = uy ? 1 : 0, py = ux ? 1 : 0;
        const a = (y + py) * W + x + px, b = (y - py) * W + x - px;
        if (!(t[a] === T.CLIFF || t[b] === T.CLIFF)) continue;
        cands.push({ i, x, y, k, ux, uy, up: lab[u], lo: lab[l], v: uy !== 0 });
        break;
      }
    }
    // pick per pair of regions
    const byPair = new Map();
    for (const c of cands) { const key = c.up + ',' + c.lo; if (!byPair.has(key)) byPair.set(key, []); byPair.get(key).push(c); }
    const make = (c) => {
      if (t[c.i] !== T.CLIFF) return 0;
      const w = rnd() < 0.4 ? 1 : rnd() < 0.7 ? 2 : 3;
      t[c.i] = T.RAMP; let n = 1;
      // widen along the run, either side, onto candidates of the same lie
      const px = c.v ? 1 : 0, py = c.v ? 0 : 1;
      for (const s of [1, -1]) for (let k2 = 1; n < w && k2 < 3; k2++) {
        const xx = c.x + px * s * k2, yy = c.y + py * s * k2, j = yy * W + xx;
        const ok = cands.find(d => d.i === j && d.ux === c.ux && d.uy === c.uy);
        if (!ok || t[j] !== T.CLIFF) break;
        t[j] = T.RAMP; n++;
      }
      return n;
    };
    for (const [, list] of byPair) {
      if (!list.length) continue;
      const want = Math.max(1, Math.round(list.length / (this.RAMP_EVERY * 0.6)));
      // spread: the first at random, then the farthest from those already chosen
      const chosen = [list[(rnd() * list.length) | 0]];
      while (chosen.length < want) {
        let best = null, bd = -1;
        for (const c of list) { let d = 1e9; for (const s of chosen) d = Math.min(d, Math.abs(s.x - c.x) + Math.abs(s.y - c.y)); if (d > bd) { bd = d; best = c; } }
        if (!best || bd < 7) break; chosen.push(best);
      }
      for (const c of chosen) make(c);
    }
    /* JOINED: walk the regions through the ramps from each land mass's seat (or
       its largest region); any region still alone takes a ramp from a reached
       neighbour, until none is left or none can be — then the world re-rolls. */
    const mass = new Int32Array(N).fill(-1); let nm = 0;
    for (let i0 = 0; i0 < N; i0++) {
      if (mass[i0] >= 0 || water[i0] || mtn[i0]) continue;
      const q = [i0]; mass[i0] = nm;
      for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy;
          if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const j = yy * W + xx;
          if (mass[j] >= 0 || water[j] || mtn[j]) continue; mass[j] = nm; q.push(j); } }
      nm++;
    }
    for (let round = 0; round < 240; round++) {
      ({ lab, sizes } = this._comps(t, W, H, water, mtn));
      const nC = sizes.length, reached = new Uint8Array(nC), adj = Array.from({ length: nC }, () => new Set());
      // regions are already merged through ramps (a ramp is walkable), so a region IS a joined set:
      // what is left is to reach every region of every land mass from one root per mass
      const rootOf = new Map();
      for (const s of seats) { const j = Math.floor(s.y) * W + Math.floor(s.x); if (lab[j] >= 0) rootOf.set(mass[j], lab[j]); }
      const bigByMass = new Map();
      for (let i = 0; i < N; i++) { const c = lab[i]; if (c < 0) continue; const m = mass[i]; const cur = bigByMass.get(m); if (cur == null || sizes[c] > sizes[cur]) bigByMass.set(m, c); }
      for (const [m, c] of bigByMass) if (!rootOf.has(m)) rootOf.set(m, c);
      for (const [, c] of rootOf) reached[c] = 1;
      let lonely = -1;
      for (let c = 0; c < nC; c++) if (!reached[c] && sizes[c] >= 1) { lonely = c; break; }
      if (lonely < 0) return true;
      // a ramp between the lonely region and any other region of its mass (any candidate touching it)
      const opts = cands.filter(c => t[c.i] === T.CLIFF && (lab[(c.y + c.uy) * W + c.x + c.ux] === lonely || lab[(c.y - c.uy) * W + c.x - c.ux] === lonely));
      if (!opts.length) {
        /* no straight cut: a single ramp tile wherever the lonely region meets a
           region one tier off it across one cliff tile (a reached one first) */
        let pick = -1, pr = -1;
        for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
          const i = y * W + x; if (t[i] !== T.CLIFF) continue;
          for (const [dx, dy] of [[0, 1], [1, 0]]) {
            const a = (y - dy) * W + x - dx, b = (y + dy) * W + x + dx;
            if (lab[a] < 0 || lab[b] < 0 || Math.abs(tier[a] - tier[b]) !== 1) continue;
            const other = lab[a] === lonely ? lab[b] : lab[b] === lonely ? lab[a] : -1;
            if (other < 0 || other === lonely) continue;
            const sc = (reached[other] ? 2 : 1);
            if (sc > pr) { pr = sc; pick = i; }
          }
        }
        if (pick >= 0) { t[pick] = T.RAMP; continue; }
        /* a sliver of a few tiles wedged between the rock and the board's edge: the
           mountain takes it (nobody can be stranded on ground no ramp can reach) */
        if (sizes[lonely] <= 4) {
          let hi = 0; for (let i = 0; i < N; i++) if (lab[i] === lonely) { const x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = (y + dy) * W + x + dx; if (j >= 0 && j < N && tier[j] > hi) hi = tier[j]; } }
          for (let i = 0; i < N; i++) if (lab[i] === lonely) { t[i] = T.MOUNTAIN; mtn[i] = 1; tier[i] = hi; }
          for (let i = 0; i < N; i++) if (t[i] === T.CLIFF) t[i] = T.GRASS;
          this._cliffs(t, tier, W, H, water, mtn);
          return this._ramps(t, tier, W, H, water, mtn, rnd, seats, (depth | 0) + 1);
        }
        /* none even so: the region joins its neighbours instead — down a tier
           when there is lower ground beside it, up a tier when there is only
           higher (a beach pocket below a plateau becomes part of it) — and its
           cliffs are worked out again */
        let k0 = -1; for (let i = 0; i < N; i++) if (lab[i] === lonely) { k0 = tier[i]; break; }
        let lower = false;
        for (let i = 0; i < N && !lower; i++) {
          if (lab[i] !== lonely) continue; const x = i % W, y = (i / W) | 0;
          for (let dy = -2; dy <= 2 && !lower; dy++) for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx, yy = y + dy; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue;
            const j = yy * W + xx; if (!water[j] && !mtn[j] && tier[j] < k0) { lower = true; break; }
          }
        }
        if (k0 < 0 || (lower && k0 === 0)) return false;
        for (let i = 0; i < N; i++) if (lab[i] === lonely) tier[i] = lower ? k0 - 1 : k0 + 1;
        for (let i = 0; i < N; i++) if (t[i] === T.CLIFF) t[i] = T.GRASS;
        this._cliffs(t, tier, W, H, water, mtn);
        return this._ramps(t, tier, W, H, water, mtn, rnd, seats, (depth | 0) + 1);
      }
      make(opts[(rnd() * opts.length) | 0]);
    }
    return false;
  },

  /* ---- after the generator's later passes (MapGen.generate, before the
     reachability clamp): a resource painted on a ramp's approach would block
     it, so its approaches are cleared; and after the clamp, any land left at a
     tier boundary that is neither cliff nor ramp (a lane carved through, or a
     painter that wrote grass) becomes a ramp — walkable, so no route it made
     is taken away. */
  clearApproaches(t, elev, W, H) {
    const BLK = v => v === T.FOREST || v === T.HILLS || v === T.FERTILE;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.RAMP) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (let s = 1; s <= 2; s++) {
          const xx = x + dx * s, yy = y + dy * s; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) break;
          const j = yy * W + xx; if (t[j] === T.CLIFF || t[j] === T.RAMP) break;
          if (BLK(t[j])) t[j] = T.GRASS;
        }
      }
    }
  },
  settle(t, elev, W, H, carvedM) {
    // a lane the clamp cut through a mountain's foot takes the lowest level of the land beside it
    if (carvedM) {
      const N = W * H, done = new Uint8Array(N);
      for (let pass = 0; pass < 60; pass++) {
        let moved = false;
        for (let i = 0; i < N; i++) {
          if (!carvedM[i] || done[i]) continue; const x = i % W, y = (i / W) | 0; let lo = 99;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const j = yy * W + xx, v = t[j];
            if (v === T.WATER || v === T.MOAT) { lo = 0; continue; }          // a lane along the water is at the water's level
            if (v === T.MOUNTAIN || (carvedM[j] && !done[j])) continue;
            if (elev[j] < lo) lo = elev[j];
          }
          if (lo < 99) { elev[i] = lo; done[i] = 1; moved = true; }
        }
        if (!moved) break;
      }
      for (let i = 0; i < N; i++) if (carvedM[i] && !done[i]) elev[i] = 0;
    }
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, v = t[i];
      if (v === T.WATER || v === T.MOUNTAIN || v === T.CLIFF || v === T.RAMP || v === T.MOAT) continue;
      const k = elev[i]; if (!k) continue;
      let low = false;
      for (let dy = -1; dy <= 1 && !low; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const j = (y + dy) * W + x + dx, w = t[j];
        if (w === T.MOUNTAIN) continue;
        if (elev[j] < k) { low = true; break; }
      }
      if (low) t[i] = Path.blocksLand(v) ? T.CLIFF : T.RAMP;
    }
  },
  /* THE LAND THAT STAYS FLAT: of every tile a unit could stand on or a work be
     raised on (the board's land, less water and rock), how much is a cliff, a
     ramp, and how much is flat — per tier. The gate's number. */
  stats(t, elev, W, H) {
    let land = 0, cliff = 0, ramp = 0; const per = [0, 0, 0, 0];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, v = t[i]; if (v === T.WATER || v === T.MOUNTAIN || v === T.MOAT) continue;
      land++;
      if (v === T.CLIFF) cliff++; else if (v === T.RAMP) ramp++; else per[elev ? elev[i] : 0]++;
    }
    return { land, cliff, ramp, flat: land - cliff - ramp, flatPct: land ? (land - cliff - ramp) / land : 1, per };
  },

  /* ---- the save: a digit a tile ('0'-'3'). The typed array carries its own
     toJSON (Tiers.wrap), so G.saveJSON stays a plain JSON.stringify(S) — a
     replacer would be asked of every value in a multi-megabyte state. A copy that
     lost it still loads: decode reads the {"0":…} object a bare typed array makes. */
  wrap(e) { if (e && !e.toJSON) Object.defineProperty(e, 'toJSON', { value() { return Tiers.encode(this); } }); return e; },
  encode(e) { if (!e) return null; let s = ''; for (let i = 0; i < e.length; i++) s += e[i]; return s; },
  decode(s, N) {
    const e = new Uint8Array(N);
    if (typeof s === 'string') for (let i = 0; i < N && i < s.length; i++) e[i] = s.charCodeAt(i) - 48;
    else if (s && typeof s === 'object') for (let i = 0; i < N; i++) e[i] = +s[i] || 0;
    return e;
  },
  at(x, y) { return S && S.map && S.map.elev && MapGen.inB(x, y) ? S.map.elev[y * CFG.W + x] : 0; },
  /* ===================================================================== THE PICTURE
     Tiers.paint(g, x, y) — from R.drawTile, after the tile's own ground: what the
     tiers put on THIS tile's 32x32 box, and nothing outside it (the bake's box rule,
     so a repaint is the rebake). Every line is a function of world pixels: the tier
     edge is the iso-line of a smoothed tile indicator, wandered by a noise texture,
     so a run of cliff tiles is one curve and never the tile grid. */
  ROCK: ['#16100a', '#241c16', '#2f2826', '#3f3635', '#4a413f', '#564a48', '#60524f', '#695a56', '#7f6e65', '#8e7c6b', '#a2927d', '#b9a185'],
  GRASS: ['#284820', '#305625', '#39652a', '#43732e', '#4e8133'],
  EARTH: ['#4d3b28', '#614b33', '#775e40', '#8b704d', '#9f845c', '#b39a70', '#c8b088'],   // the worn track's own dust (js/roads.js)
  FOAM: '#d4e2dc',
  _px: null,
  _rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; },
  _init() {
    if (this._px) return;
    const rgb = a => a.map(h => this._rgb(h));
    this._px = { rock: rgb(this.ROCK), grass: rgb(this.GRASS), earth: rgb(this.EARTH), foam: this._rgb(this.FOAM) };
    // the face's drawn rock (js/tiers-rock.js, the PixelLab strip): its pixels, ready to copy
    this._tex = null;
    try {
      if (typeof TIER_ROCK !== 'undefined' && TIER_ROCK.px && typeof atob === 'function') {
        const R = TIER_ROCK, bin = atob(R.px), t = new Uint8Array(R.w * R.h * 3);
        for (let i = 0; i < R.w * R.h; i++) { const c = R.pal[bin.charCodeAt(i)]; t[i * 3] = c >> 16; t[i * 3 + 1] = (c >> 8) & 255; t[i * 3 + 2] = c & 255; }
        this._tex = { w: R.w, h: R.h, t };
      }
    } catch (e) { this._tex = null; }
    // a smooth 256x256 tiling noise (two octaves of value noise on a 16px and an 8px lattice)
    const N = 256, nz = new Float32Array(N * N), lat = (x, y, s) => { let k = Math.imul((x & 255) * 374761393 + (y & 255) * 668265263 + s * 1442695041, 1) ^ 0x5bd1e995; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, P, s) => { const gx = x / P, gy = y / P, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), m = N / P;
      const a = lat(x0 % m, y0 % m, s), b = lat((x0 + 1) % m, y0 % m, s), c = lat(x0 % m, (y0 + 1) % m, s), d = lat((x0 + 1) % m, (y0 + 1) % m, s);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) nz[y * N + x] = vn(x, y, 16, 1) * 0.7 + vn(x, y, 8, 2) * 0.3;
    this._nz = nz;
    this._img = null; this._scr = null;
  },
  _h(x, y) { let h = Math.imul(x * 374761393 + y * 668265263, 1) ^ 0x2c1b3c6d; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  /* the per-world read: the tier a tile stands at for the picture (a mountain takes
     the highest tier beside it — Tiers._mtnTier — so its edge never draws a face),
     which tiles are near an edge at all, and which levels they touch */
  _prep() {
    const m = S.map, W = CFG.W, H = CFG.H;
    if (this._prepFor === m && this._prepW === W) return this._pp;
    const e = m.elev, t = m.terrain, N = W * H, need = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let lo = 9, hi = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy)), v = e[yy * W + xx];
        if (v < lo) lo = v; if (v > hi) hi = v;
      }
      if (hi) need[y * W + x] = (lo << 4) | hi;            // the levels lo+1..hi pass by here (lo === hi: a tier's open ground)
    }
    // each ramp: which way is up (1 north, 2 south, 3 west, 4 east), and the run it is part of
    const rdir = new Uint8Array(N), rA = new Int16Array(N), rB = new Int16Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (t[i] !== T.RAMP) continue;
      const k = e[i]; let best = 0, bs = -1;
      [[0, -1, 1], [0, 1, 2], [-1, 0, 3], [1, 0, 4]].forEach(([dx, dy, d]) => {
        const u = i + dy * W + dx, l = i - dy * W - dx;
        // up: the tier's own open ground on one side, lower ground (or a ramp below it) on the other
        let sc = (e[u] === k && t[u] !== T.CLIFF && t[u] !== T.RAMP ? 2 : e[u] === k ? 1 : 0) + (e[l] < k ? 2 : 0);
        if (sc > bs) { bs = sc; best = d; }
      });
      rdir[i] = best || 1;
    }
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, d = rdir[i]; if (!d) continue;
      const v = d <= 2, step = v ? 1 : W;
      let a = 0, b = 0;
      while (rdir[i - (a + 1) * step] === d) a++;
      while (rdir[i + (b + 1) * step] === d) b++;
      rA[i] = (v ? x : y) - a; rB[i] = (v ? x : y) + b;
    }
    // the picture only ever lies within a tile of a cliff or a ramp
    const busy = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const v = t[i]; if (v !== T.CLIFF && v !== T.RAMP) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) busy[yy * W + xx] = 1; } }
    // tiles within one of a ramp: only they can hold a ramp's path or a face's shoulder
    const rampNear = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (!rdir[i]) continue; const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) rampNear[yy * W + xx] = 1; } }
    this._prepFor = m; this._prepW = W;
    this._bits = [null, null, null, null]; this._done = [null, null, null, null];
    this._tile = new Map(); this._ver = (this._ver || 0) + 1;
    return (this._pp = { need, rdir, rA, rB, busy, rampNear });
  },
  /* "tier >= k" at a world pixel, as a bit: each 32x32 block of the world is worked out
     once (the first time a tile near it is painted) and kept for the world, so the many
     tiles that look at the same ground never ask _f twice */
  _in(wx, wy, k) {
    const W = CFG.W, H = CFG.H, PW = W * 32;
    if (wx < 0) wx = 0; else if (wx >= PW) wx = PW - 1;
    if (wy < 0) wy = 0; else if (wy >= H * 32) wy = H * 32 - 1;
    let bits = this._bits[k];
    if (!bits) { bits = this._bits[k] = new Uint8Array((PW * H * 32) >> 3); this._done[k] = new Uint8Array(W * H); }
    const b = (wy >> 5) * W + (wx >> 5);
    if (!this._done[k][b]) this._fill(wx >> 5, wy >> 5, k);
    const q = wy * PW + wx;
    return (bits[q >> 3] >> (q & 7)) & 1;
  },
  _fill(bx, by, k) {
    const W = CFG.W, H = CFG.H, PW = W * 32;
    if (bx < 0 || by < 0 || bx >= W || by >= H) return;
    if (!this._bits[k]) { this._bits[k] = new Uint8Array((PW * H * 32) >> 3); this._done[k] = new Uint8Array(W * H); }
    if (this._done[k][by * W + bx]) return;
    this._done[k][by * W + bx] = 1;
    const bits = this._bits[k], x0 = bx << 5, y0 = by << 5, e = S.map.elev;
    // a block whose 3x3 of tiles all stand at or above k (or all below) is whole: no pixel to ask
    let up = 0, dn = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.min(W - 1, Math.max(0, bx + dx)), yy = Math.min(H - 1, Math.max(0, by + dy)); if (e[yy * W + xx] >= k) up++; else dn++; }
    if (!up) return;
    if (!dn) { for (let y = 0; y < 32; y++) { const q0 = (y0 + y) * PW + x0; bits.fill(255, q0 >> 3, (q0 + 32) >> 3); } return; }
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (this._f(x0 + x, y0 + y, k) > 0) { const q = (y0 + y) * PW + x0 + x; bits[q >> 3] |= 1 << (q & 7); }
  },
  // the smoothed indicator of "tier ≥ k" at a world pixel, wandered; > 0 is inside
  _f(wx, wy, k) {
    const W = CFG.W, H = CFG.H, e = S.map.elev;
    const u = wx / 32 - 0.5, v = wy / 32 - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const xa = x0 < 0 ? 0 : x0 >= W ? W - 1 : x0, xb = x0 + 1 >= W ? W - 1 : x0 + 1 < 0 ? 0 : x0 + 1;
    const ya = y0 < 0 ? 0 : y0 >= H ? H - 1 : y0, yb = y0 + 1 >= H ? H - 1 : y0 + 1 < 0 ? 0 : y0 + 1;
    const a = e[ya * W + xa] >= k ? 1 : 0, b = e[ya * W + xb] >= k ? 1 : 0, c = e[yb * W + xa] >= k ? 1 : 0, d = e[yb * W + xb] >= k ? 1 : 0;
    const val = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    if (val === 0 || val === 1) return val - 0.5;
    const n = this._nz[((wy & 255) << 8) | (wx & 255)] * 0.45 + this._nz[(((wy >> 2) + 101 & 255) << 8) | ((wx >> 2) + 37 & 255)] * 0.55;
    return val - 0.5 + (n - 0.5) * TIER.WANDER * 0.19;
  },
  _terrAt(wx, wy) { const x = Math.floor(wx / 32), y = Math.floor(wy / 32); return MapGen.inB(x, y) ? (S.map.seenTerrain || S.map.terrain)[y * CFG.W + x] : -1; },
  // a face's height at a world column: it wanders, so the lip is never the foot's twin
  _fh(wx) { return Math.round(TIER.FACE_H + (this._nz[(41 << 8) | ((wx >> 1) & 255)] - 0.5) * 2 * TIER.FACE_VAR); },
  /* the face's own stone at depth dt below its lip (of a face fh tall), dF above its foot:
     bedded rock in blocks, each block lit along its top and shadowed along its seam, darker
     to the foot (index into ROCK) */
  _stone(wx, dt, dF, fh, bay) {
    const SP = Math.max(3, TIER.STRATA | 0), wave = Math.round((this._nz[(97 << 8) | ((wx >> 2) & 255)] - 0.5) * 7);
    const yy = dt + wave + 64, band = (yy / SP) | 0, rb = yy - band * SP;
    const bw = Math.max(5, Math.round(TIER.BLOCK * (0.5 + this._h(band, 31)))), off = (this._h(band, 37) * bw) | 0;
    const jit = Math.round((this._h(band * 7 + rb, 3) - 0.5) * 2.2);            // joints wander row to row: never a mortar line
    const bx = Math.floor((wx + off + jit) / bw), cx = wx + off + jit - bx * bw, hb = this._h(bx, band);
    const merge = this._h(bx * 3 + 1, band + 1) < 0.35;                         // a block runs on into the bed below it
    let ix = 5 + ((hb * 3.6) | 0) + (dt < fh * 0.3 ? 1 : 0) - (dt > fh * 0.75 ? 1 : 0);
    if (rb === 0) ix += 2;                                  // the top of each ledge catches the light
    else if (rb === SP - 1 && !merge) ix -= 3;              // the shadow under it
    if (cx === 0 && hb > 0.22) ix = rb === 0 ? 4 : 2;       // a joint (not every block has one)
    else if (cx === 1 && rb !== SP - 1) ix += 1;
    if (hb < TIER.CRACKS && cx > 1 && Math.abs(cx - 2 - (rb >> 1)) < 1) ix = 2;   // a fissure
    if (dF <= 3) ix = Math.min(ix, dF + (dF === 3 ? 2 : 0));             // the dark foot
    if (bay > 0.9) ix -= 1;
    return ix < 0 ? 0 : ix > 11 ? 11 : ix;
  },
  paint(g, tx, ty) {
    if (!S || !S.map || !S.map.tiered || !S.map.elev) return;
    if (!MapGen.onBoard(tx, ty)) return;
    this._init();
    const pp = this._prep(), code = pp.need[ty * CFG.W + tx];
    if (!code) return;
    const lo = code >> 4, hi = code & 15, TL = 32, x0 = tx * TL, y0 = ty * TL;
    if (lo === hi || !pp.busy[ty * CFG.W + tx]) {            // a tier's open ground: only its tone
      const k = S.map.elev[ty * CFG.W + tx];
      if (k && TIER.TINT > 0 && (S.map.seenTerrain || S.map.terrain)[ty * CFG.W + tx] !== T.MOUNTAIN) { g.fillStyle = 'rgba(255,248,214,' + (TIER.TINT * k).toFixed(3) + ')'; g.fillRect(x0, y0, TL, TL); }
      return;
    }
    const terr = S.map.seenTerrain || S.map.terrain, W = CFG.W;
    if (!this._img) { this._scr = document.createElement('canvas'); this._scr.width = this._scr.height = TL; this._sg = this._scr.getContext('2d'); this._img = this._sg.createImageData(TL, TL); }
    /* A BUSY TILE IS PAINTED ONCE: its picture is a pure function of the elevation (fixed for
       the world), the dials, and whether each tile of its 3x3 is mountain, water or neither (no
       pass reaches further than a tile), so it is kept and blitted again until one of those moves */
    let sig = this._roadTrack() ? 1 : 0, dk = 0;
    for (const kk in TIER) { const v = TIER[kk]; if (typeof v === 'number') dk = (Math.imul(dk, 31) + Math.round(v * 1000)) | 0; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = tx + dx, yy = ty + dy, v = MapGen.inB(xx, yy) ? terr[yy * W + xx] : -1;
      sig = sig * 3 + (v === T.MOUNTAIN ? 1 : v === T.WATER || v === T.MOAT ? 2 : 0);
    }
    const C = this._tile || (this._tile = new Map()), ti = ty * W + tx, hit = C.get(ti);
    if (hit && hit.s === sig && hit.v === this._ver && hit.k === dk) {
      if (hit.d) { this._img.data.set(hit.d); this._sg.putImageData(this._img, 0, 0); g.drawImage(this._scr, x0, y0); }
      return;
    }
    const D = this._img.data; D.fill(0);
    const FHX = (TIER.FACE_H + TIER.FACE_VAR) | 0, RW = TIER.RIM_W | 0, CW = TIER.CREST_W | 0, UP = RW + CW + 3;
    const DN = FHX + 3, DU = Math.max(TIER.SCREE_W, TIER.SHELF_W + 3, 4) + 1;   // below: a face's whole height; above: as far as scree or a shelf reaches
    const P = this._px, IN = (x, y, k) => this._in(x, y, k);
    const isMtn = v => v === T.MOUNTAIN, isWet = v => v === T.WATER || v === T.MOAT;
    let any = false;
    // this tile's columns, from UP above its box to DN below it, read out of the world's bits
    const L = TL + UP + DN, ins = [null, null, null, null], PW = W * 32, PH = CFG.H * 32;
    for (let k = lo + 1; k <= hi; k++) {
      for (let by = (y0 - UP) >> 5; by <= (y0 + TL + DN) >> 5; by++) this._fill(tx, by, k);
      const a = ins[k] = new Uint8Array(L * TL), bits = this._bits[k];
      for (let cx = 0; cx < TL; cx++) { const wx = x0 + cx;
        for (let r = 0; r < L; r++) { let wy = y0 - UP + r; if (wy < 0) wy = 0; else if (wy >= PH) wy = PH - 1; const q = wy * PW + wx; a[cx * L + r] = (bits[q >> 3] >> (q & 7)) & 1; } }
    }
    const put = (q, c, al) => { const o = q * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = al == null ? 255 : al; };
    const dark = (q, al) => { const o = q * 4; if (D[o + 3] === 255) { D[o] = (D[o] * (1 - al)) | 0; D[o + 1] = (D[o + 1] * (1 - al)) | 0; D[o + 2] = (D[o + 2] * (1 - al)) | 0; return; } D[o] = 8; D[o + 1] = 12; D[o + 2] = 6; D[o + 3] = Math.max(D[o + 3], (al * 255) | 0); };
    const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const rampTile = (wx, wy) => { const x = wx >> 5, y = wy >> 5; return x >= 0 && y >= 0 && x < W && y < CFG.H && pp.rdir[y * W + x] ? y * W + x : -1; };
    for (let cy = 0; cy < TL; cy++) for (let cx = 0; cx < TL; cx++) {
      const wx = x0 + cx, wy = y0 + cy, q = cy * TL + cx, r = cy + UP, col = cx * L;
      const bay = BY[((wy & 3) << 2) | (wx & 3)] / 16;
      // a ramp owns its tile: nothing else of the tiers is drawn on it
      if (pp.rdir[ty * W + tx]) { this._rampPx(D, q, pp, ty * W + tx, cx, cy, wx, wy, bay, P); continue; }
      // the path runs on a little past a ramp, onto either tier
      const pth = this._pathAt(pp, wx, wy);
      if (pth >= 0) { const o = q * 4, c = P.earth[pth]; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255; continue; }
      // the pixel's own surface: the highest level it is inside
      let kp = lo;
      for (let k = hi; k > lo; k--) if (ins[k][col + r]) { kp = k; break; }
      if (kp && TIER.TINT > 0 && !isMtn(terr[ty * W + tx])) { const o = q * 4; D[o] = 255; D[o + 1] = 248; D[o + 2] = 214; D[o + 3] = Math.round(TIER.TINT * 255 * kp); }
      let drawn = false;
      if (kp > lo) {
        const a = ins[kp], dr = this._rampDist(pp, wx, wy), tp = TIER.RAMP_TAPER;
        const fh = dr >= tp ? this._fh(wx) : Math.round(this._fh(wx) * Math.pow(dr / tp, 0.75));   // the shoulder of a cut
        // FACE: the ground falls away within fh below — a south drop the camera sees
        let dF = 0;
        if (fh > 0) for (let d = 1; d <= fh; d++) if (!a[col + r + d]) { dF = d; break; }
        if (dF && !isMtn(this._terrAt(wx, wy + dF)) && rampTile(wx, wy + dF) < 0) {
          const dt = fh - dF;
          const hang = this._h(wx, 3) < TIER.OVERHANG ? 1 + ((this._h(wx, 4) * this._h(wx, 8) * 6) | 0) : 0;
          if (dt < hang) put(q, P.grass[Math.max(0, 3 - dt - ((this._h(wx, 5) * 2) | 0))]);          // grass hanging over the lip
          else if (dt < hang + 4 && this._h(wx, 6) < 0.12) put(q, P.earth[dt - hang < 2 ? 1 : 0]);  // a root
          else if (dt < TIER.LIP) put(q, P.rock[dt === 0 ? (bay < 0.6 ? 11 : 10) : 9]);             // the lit lip
          else if (this._tex && TIER.ROCK_TEX) {
            // the drawn rock: its own rows stretched over this face's height, its foot the face's foot
            const X = this._tex, row = Math.min(X.h - 1, Math.floor((dt - TIER.LIP) * X.h / Math.max(1, fh - TIER.LIP)));
            const col = ((wx % X.w) + X.w) % X.w, o = (row * X.w + col) * 3, o4 = q * 4;
            D[o4] = X.t[o]; D[o4 + 1] = X.t[o + 1]; D[o4 + 2] = X.t[o + 2]; D[o4 + 3] = 255;
          }
          else put(q, P.rock[this._stone(wx, dt, dF, fh, bay)]);
          drawn = true;
        }
        // RIM: the ground falls away just above — a north drop: a thin dark lip, its stone edge lit
        if (!drawn) {
          let dR = 0;
          for (let d = 1; d <= RW + 1; d++) if (!a[col + r - d]) { dR = d; break; }
          if (dR && !isMtn(this._terrAt(wx, wy - dR)) && rampTile(wx, wy - dR) < 0) {
            put(q, P.rock[dR === 1 ? 1 : dR <= RW ? 3 : (bay < 0.75 ? 8 : 6)]);
            drawn = true;
          }
        }
        // SIDE: an east or west drop — a sliver of steep rock, lit facing west, shaded facing east
        if (!drawn) {
          let side = 0, dS = 0;
          for (let d = 1; d <= TIER.SIDE_W; d++) {
            if (cx + d < TL ? !a[(cx + d) * L + r] : !IN(wx + d, wy, kp)) { if (!isMtn(this._terrAt(wx + d, wy)) && rampTile(wx + d, wy) < 0) { side = 1; dS = d; } break; }
            if (cx - d >= 0 ? !a[(cx - d) * L + r] : !IN(wx - d, wy, kp)) { if (!isMtn(this._terrAt(wx - d, wy)) && rampTile(wx - d, wy) < 0) { side = -1; dS = d; } break; }
          }
          if (side) {
            const t2 = dS / TIER.SIDE_W;                          // 0 at the drop, 1 at the crest
            let ix = side > 0 ? 3 + Math.round(t2 * 2) : 6 + Math.round(t2 * 2);
            if (((wy + ((this._h(wx >> 2, 9) * 5) | 0)) % (TIER.STRATA | 0 || 5)) === 0) ix -= 2;
            if (dS === TIER.SIDE_W) ix = side > 0 ? 7 : 9;
            if (dS === 1) ix = side > 0 ? 1 : 3;
            put(q, P.rock[ix < 0 ? 0 : ix > 11 ? 11 : ix]); drawn = true;
          }
        }
      }
      // the tier above, from below: its shadow, the scree at its foot, the shelf under a sea cliff
      if (!drawn && kp < hi) {
        const k = kp + 1, a = ins[k];
        let dU = 0;
        for (let d = 1; d <= DU; d++) if (d <= r ? a[col + r - d] : IN(wx, wy - d, k)) { dU = d; break; }
        const above = dU ? this._terrAt(wx, wy - dU) : -1;
        const fromRamp = dU && (rampTile(wx, wy - dU) >= 0 || this._rampDist(pp, wx, wy - dU) < TIER.RAMP_TAPER * 0.7);
        const here = terr[ty * W + tx];
        if (dU && !isMtn(above) && !fromRamp) {
          if (isWet(here) && dU <= TIER.SHELF_W + ((this._h(wx, 11) * 3) | 0)) {
            // the wave-cut shelf: wet rock, foam at its outer edge
            if (dU >= TIER.SHELF_W - 1 + ((this._h(wx, 12) * 2) | 0)) { if (this._h(wx >> 1, wy) < 0.6) put(q, P.foam, 200); }
            else put(q, P.rock[dU <= 1 ? 1 : 2 + ((this._h(wx >> 1, wy >> 1) * 3) | 0)]);
            drawn = true;
          } else if (!isWet(here) && dU <= TIER.SCREE_W) {
            // talus: rounded stones on a jittered grid, thinning away from the foot
            const gx = Math.floor((wx + 64) / 4), gy = Math.floor((wy + 64) / 3), hh = this._h(gx * 7 + 3, gy * 5 + 1);
            if (hh < TIER.SCREE * (1 - dU / (TIER.SCREE_W + 1)) * 1.4) {
              const sx = (wx + 64) - gx * 4, sy = (wy + 64) - gy * 3, big = hh < 0.25;
              const inS = sy === 0 ? (sx >= 1 && sx <= 2) : sy === 1 ? (big ? sx <= 3 : sx >= 1 && sx <= 2) : (sx >= 1 && sx <= (big ? 3 : 2));
              if (inS) { put(q, P.rock[sy === 0 ? 9 + ((hh * 13 | 0) % 2) : sy === 1 ? (sx === 3 ? 5 : 7) : 3]); drawn = true; }
            }
          }
        }
        if (!drawn) {
          // the cast shadow, south-east of the plateau, in two dithered steps
          const sx = TIER.SHADOW_X, sy = TIER.SHADOW_Y;
          const src = this._terrAt(wx - sx, wy - sy);
          if (!isMtn(src) && IN(wx - sx, wy - sy, k) && rampTile(wx - sx, wy - sy) < 0 && !fromRamp) {
            const near = IN(wx - (sx >> 1), wy - (sy >> 1), k);
            dark(q, near ? TIER.SHADOW_A : TIER.SHADOW_A * (bay < 0.5 ? 0.6 : 0.35));
          } else if (dU && dU < 4 && !isMtn(above) && !fromRamp) dark(q, TIER.SHADOW_A * 1.1);   // the contact line at the foot
          else {
            // the foot of a hidden north wall: a soft dark step on the low ground
            let dB = 0;
            for (let d = 1; d <= 2; d++) if (a[col + r + d]) { dB = d; break; }
            if (dB && !isMtn(this._terrAt(wx, wy + dB)) && rampTile(wx, wy + dB) < 0) dark(q, dB === 1 ? 0.32 : 0.16);
          }
        }
      }
    }
    for (let o = 3; o < D.length; o += 4) if (D[o]) { any = true; break; }
    C.set(ti, { s: sig, v: this._ver, k: dk, d: any ? new Uint8ClampedArray(D) : null });
    if (!any) return;
    this._sg.putImageData(this._img, 0, 0);
    g.drawImage(this._scr, x0, y0);
  },
  /* A RAMP is a gap cut in the tier's edge: the faces either side sink to it over a
     shoulder (RAMP_TAPER), the slope between them takes the light by which way it falls
     (shade falling south or east, light falling north or west), and a worn earth path runs
     down it and a little way on onto both tiers (RAMP_EXT), lighter at the top, darker at
     the foot, with wheel ruts along it. */
  // px from (wx, wy) to the nearest ramp tile across a face's run (the same tile row), or 99
  _rampDist(pp, wx, wy) {
    const W = CFG.W, ty = wy >> 5, tx = wx >> 5, tp = TIER.RAMP_TAPER;
    if (ty < 0 || ty >= CFG.H || tx < 0 || tx >= W || !pp.rampNear[ty * W + tx]) return 99;
    let best = 99;
    for (let ox = -1; ox <= 1; ox += 2) { const x = tx + ox; if (x < 0 || x >= W || !pp.rdir[ty * W + x] || pp.rdir[ty * W + x] > 2) continue;
      const d = ox < 0 ? wx - (x + 1) * 32 + 1 : x * 32 - wx; if (d < best) best = d; }
    return best > tp ? 99 : Math.max(0, best);
  },
  // the path's middle and half-width at an along-coordinate (px), for a run of RWd px
  _pathMid(al, RWd) { return RWd / 2 + (this._nz[(((al >> 1) & 255) << 8) | 201] - 0.5) * Math.min(10, RWd * 0.25); },
  _pathHalf(al, RWd) { return Math.min(TIER.RAMP_PATH + (RWd > 40 ? 2 : 0), RWd * 0.3) + (this._nz[(((al * 2) & 255) << 8) | 57] - 0.5) * 3; },
  // the path's earth index (into EARTH), at across-offset dc from its middle, a along the slope (0 top, 1 foot)
  _pathTone(dc, half, a, wx, wy, bay) {
    const m = this._nz[(((wy * 2) & 255) << 8) | ((wx * 2) & 255)];
    let ix = (m < 0.4 ? 3 : m < 0.62 ? 4 : 5) - Math.round(Math.max(0, Math.min(1, a)) * 2.2);
    if (Math.abs(dc - half * 0.5) < 0.8 && this._h(wx >> 2, wy >> 2) < 0.6) ix -= 1;       // a rut, worn bare
    if (dc > half - 1.4) ix -= 1;                                                          // its edge, barely sunk
    return ix < 0 ? 0 : ix > 6 ? 6 : ix;
  },
  // the sward takes the path's edge back, raggedly
  _pathEdge(dc, half, wx, wy) { const e = half - dc; return e < 1.6 && this._bay(wx, wy) * 1.8 > e + (this._nz[((wy & 255) << 8) | (wx & 255)] - 0.5) * 1.2; },
  // a pixel just past a ramp's top or foot: the path running on (an EARTH index), or -1
  _N4: [[0, -1], [0, 1], [-1, 0], [1, 0]],
  // the track down a ramp is the road painter's (js/roads.js draws it over the cache) unless it is off
  _roadTrack() { return !!(TIER.RAMP_ROAD && typeof Roads !== 'undefined' && Roads.on && Roads.on()); },
  _pathAt(pp, wx, wy) {
    if (this._roadTrack()) return -1;
    const W = CFG.W, H = CFG.H, tx = wx >> 5, ty = wy >> 5, EX = TIER.RAMP_EXT;
    if (tx < 0 || ty < 0 || tx >= W || ty >= H || !pp.rampNear[ty * W + tx]) return -1;
    for (const [ox, oy] of this._N4) {
      const x = tx + ox, y = ty + oy; if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = y * W + x, d = pp.rdir[i]; if (!d) continue;
      const v = d <= 2; if (v !== (oy !== 0)) continue;                     // the path runs on along its own slope only
      const e = v ? (oy > 0 ? y * 32 - wy : wy - (y + 1) * 32 + 1) : (ox > 0 ? x * 32 - wx : wx - (x + 1) * 32 + 1);
      if (e < 1 || e > EX) continue;
      const rA = pp.rA[i], RWd = (pp.rB[i] - rA + 1) * 32, cp = (v ? wx : wy) - rA * 32, al = v ? wy : wx;
      const k = 1 - e / EX, half = this._pathHalf(al, RWd) * Math.pow(k, 0.6), dc = Math.abs(cp - this._pathMid(al, RWd));
      if (dc >= half || this._h(wx, wy) < (1 - k) * 0.5 || this._pathEdge(dc, half, wx, wy)) continue;
      // past the top (toward the ramp's upper side) the earth is the top's; past the foot, the foot's
      const top = (d === 1 && oy > 0) || (d === 2 && oy < 0) || (d === 3 && ox > 0) || (d === 4 && ox < 0);
      return this._pathTone(dc, half, top ? 0 : 1, wx, wy, (Tiers._bay(wx, wy)));
    }
    return -1;
  },
  // forget everything worked out from the dials (the bench calls it before a re-bake)
  reset() { this._prepFor = null; this._bits = [null, null, null, null]; this._done = [null, null, null, null]; this._tile = new Map(); this._ver = (this._ver || 0) + 1; },
  _endTier(i, v, dir) {
    const W = CFG.W, e = S.map.elev, step = (v ? W : 1) * dir, pp = this._pp;
    let j = i;
    for (let n = 0; n < 4; n++) { const k = j + step; if (k < 0 || k >= e.length) break; j = k; if (!pp || !pp.rdir[j]) break; }
    return e[j];
  },
  _bay(wx, wy) { return [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][((wy & 3) << 2) | (wx & 3)] / 16; },
  _rampPx(D, q, pp, i, cx, cy, wx, wy, bay, P) {
    const o = q * 4, put = c => { D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255; };
    const d = pp.rdir[i], v = d <= 2, rA = pp.rA[i], RWd = (pp.rB[i] - rA + 1) * 32;
    const along = v ? cy : cx, a = (d === 1 || d === 3) ? along / 31 : 1 - along / 31;   // 0 at the top
    const cp = (v ? wx : wy) - rA * 32, al = v ? wy : wx;
    const half = this._pathHalf(al, RWd), dc = Math.abs(cp - this._pathMid(al, RWd));
    if (!this._roadTrack() && dc < half && !this._pathEdge(dc, half, wx, wy)) {
      if (this._h(wx * 3 + 1, wy * 5 + 2) < 0.025) { put(P.rock[7 + (bay < 0.5 ? 1 : 0)]); return; }   // a stone in the path
      put(P.earth[this._pathTone(dc, half, a, wx, wy, bay)]); return;
    }
    const edge = Math.min(cp, RWd - 1 - cp);
    // the slope's grass in its own light, fading out toward the run's sides (no box)
    const side = Math.min(1, edge / 6), ends = Math.pow(Math.sin(Math.PI * Math.max(0.02, Math.min(0.98, a))), 0.8);
    const step = ((along + ((this._nz[(((v ? wx : wy) & 255) << 8) | 77] * 4) | 0)) % 8) === 0 ? 1.6 : 1;   // a worn step across the fall
    const sh = TIER.RAMP_SHADE * ends * step * side * (bay < 0.5 ? 1 : 0.75);
    // the tier's tone graded down the slope, from the top's to the foot's, under the slope's own light
    const kA = this._endTier(i, v, -1), kB = this._endTier(i, v, 1);
    const kTop = (d === 1 || d === 3) ? kA : kB, kFoot = (d === 1 || d === 3) ? kB : kA;
    const aT = Math.max(0, Math.min(1, TIER.TINT * (kTop + (kFoot - kTop) * a)));
    const dk = d === 1 || d === 3, aS = Math.min(1, dk ? sh : sh * 0.45), cs = dk ? [8, 12, 6] : [255, 244, 200];
    const oa = aS + aT * (1 - aS);
    if (oa <= 0) return;
    D[o] = Math.round((cs[0] * aS + 255 * aT * (1 - aS)) / oa); D[o + 1] = Math.round((cs[1] * aS + 248 * aT * (1 - aS)) / oa);
    D[o + 2] = Math.round((cs[2] * aS + 214 * aT * (1 - aS)) / oa); D[o + 3] = Math.round(oa * 255);
  },
  // the minimap's tint for a tier: lighter the higher
  miniShade(c, k) {
    if (!k) return c;
    const f = 1 + 0.09 * k;
    return '#' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * f)).toString(16).padStart(2, '0')).join('');
  },

  any() { return !!(S && S.map && S.map.elev && S.map.tiered); },
};
window.Tiers = Tiers;
