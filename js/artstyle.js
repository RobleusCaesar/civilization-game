"use strict";
/* ARTSTYLE — the single source of visual truth for Clanfire.
   Every sprite, icon, and UI texture is built from this module. No raw hex
   colors anywhere else. Read ARTSTYLE.md before adding or changing any art. */

const ART = (function () {

  /* ================= master palette =================
     Named ramps, darkest → lightest (index 0 = darkest). ~48 colors total,
     warm and earthy in the 16-bit tradition. Sprites reference ramps + index,
     never hex. */
  const PALETTE = {
    // The quarry's existing scree colours, the fruit grove and the lode.
    // Concentrated reds and brass highlights belong solely to harvestable tiles.
    beam: ['#33212a','#643326','#955336','#d9914d','#ffda88'],
    ashlar: ['#40313c','#746057','#a78b70','#cfb68a','#f0dca9'],
    scree: ['#14100a','#26282c','#4b4e55','#6f7579','#999d9c','#d5d6cc'],
    lode: ['#302733','#524148','#85695c','#b09275','#dbc9a1'],
    electrum: ['#693817','#b6681c','#ee971e','#ffbf17','#ffe45b','#fff9cd'],
    grove: ['#112630','#153a32','#23583a','#347945','#63a046','#96c647','#d9df63'],
    brier: ['#10282a','#144034','#216043','#348554','#58a950','#96c647','#cde46a'],
    apple: ['#771d22','#b91e20','#eb3f26','#ffcf69'],
    // land
    grass:   ['#31491f', '#41652a', '#4d7c33', '#5a8f3c', '#6da04a'],
    leaf:    ['#1d3a17', '#2e5c25', '#3c6f2d', '#417a33', '#569244'],
    soil:    ['#3c2c16', '#57431f', '#6b5433', '#82683f'],
    water:   ['#133148', '#1a4160', '#215272', '#32678c', '#419bcf'],
    /* THE DEEP RAMP — the water body's shore-to-heart ramp (the Water &
       Shoreline Overhaul; R.paintWater), LIGHTEST FIRST because it runs
       from the waterline outward. SIXTEEN steps interpolated in OKLab so
       every adjacent pair differs by near enough the SAME lightness (ΔL
       0.016–0.021, max/min 1.32 against land.mjs’s ≤1.5 pin), which is what
       makes the ladder read as one continuous transition instead of a few
       bands — an RGB interpolation bunches its steps at one end and the eye
       sees the bunching as banding, which is exactly how the first cut of
       this ramp failed. Successive shade passes re-derive the ramp by
       walking its own OKLab path and sampling at even lightness, so a hue
       shift never costs the evenness.

       Hue runs from a cool slate-teal at the waterline to a deep navy at the
       heart, and CHROMA STAYS IN A NARROW BAND — kept below the sand ramp’s
       own 0.045 at the shallow end, so the shallows sit quietly beside a
       beach instead of glowing, rising only through the middle of the ramp.
       The first cut pushed saturation and the shallows came back neon
       cyan, the loudest thing on the map. No near-white lives here: the
       glints are Gate B’s business.

       water[2] and water[1] land ON the ramp, at steps 9 and 12, so every
       other water reference in the world still matches; step 15 sits at
       water[0]'s own lightness without being water[0], which the swell
       contract counts as a trough scratch. `water` keeps its indexes,
       which are load-bearing across sprites, cards and the minimap. */
    deep:    ['#4b7f93', '#49798b', '#457386', '#406e83', '#386880', '#32637b', '#2d5d79', '#275776',
              '#215272', '#1f4c6d', '#1e4767', '#1a4160', '#183c5a', '#183753', '#17324b', '#142d46'],
    /* the second pale anchor, for the bench's A/B (LAND.DEEP_ALT): the same
       ramp with a TEALER light end (hue 201 rather than 208). Everything
       from step 8 down is identical — only the shallows differ, which is
       the only thing in question. */
    deepAlt: ['#4a7e8d', '#477887', '#437383', '#3d6d81', '#36687e', '#30637a', '#2b5d78', '#255776',
              '#215272', '#1f4c6d', '#1e4767', '#1a4160', '#183c5a', '#183753', '#17324b', '#142d46'],
    stone:   ['#4a4a44', '#6f6f66', '#8f8f86', '#adada2', '#c9c9bf'],
    ore:     ['#55544d', '#6f6e65', '#88867b', '#a09e91', '#b8b5a6', '#d0cdbe'],   // ORE boulders: light muted grey (lifted so deposits pop against the grass at a glance), cooler/greyer than the brown mountain `mrock` so they stay readable as mineable stone
    /* the DEPOSIT ramp — the ore knots that hug the mountain base draw in
       this, a couple of shades darker than `ore` so a deposit sits in the
       mountain's own tonal family (it lives in the crevasses at the foot of
       the rock) while the ROUND silhouette, the quarried facet and the glint
       keep it unmistakably a resource. `ore` itself is untouched: it still
       backs the spent-quarry boulders and a ground decal. Darken this
       further and tests/land.mjs's andOreOutshinesTheMountainRock will say
       when it stops reading as a find. */
    oreD:    ['#494841', '#5e5d55', '#747266', '#8b887b', '#a3a091', '#bdbaab'],
    rock:    ['#443b31', '#655a49', '#877b66', '#a89a82', '#c9bca2'],   // warm earthy stone (terrain boulders — shares hue with soil)
    /* QUARRIABLE STONE — three ramps for the rock fields, each SIX hard steps
       from a near-black crevice (index 0) to a bright cleaved face (index 5).
       They are deliberately much wider in value than `ore`/`stone`, whose
       narrow pale band is what made a rock field read as piles of bread.
       Index 0 is the crevice where forms meet, 1 the deep shadow, 2 the
       shadowed plane, 3 the front plane, 4 the lit plane, 5 the crest and the
       fresh-quarried scar. Hue varies between them — neutral, cool blue-grey
       and warm sand-grey — so a mass built of all three has depth rather than
       reading as one flat tone. */
    granite: ['#17171a', '#2e2f31', '#4a4b4c', '#6e6f6d', '#97968f', '#c2c0b4'],
    slate:   ['#141820', '#282f3b', '#3f4a5a', '#5d6b7e', '#8794a6', '#b4bfcd'],
    sandst:  ['#1c1710', '#342b1e', '#52452f', '#77664a', '#a2906f', '#cfc2a0'],
    peak:    ['#3a3a46', '#54545f', '#727280', '#9a9aa4', '#c2c2ca', '#eef0f6'],   // MOUNTAIN snow ramp: cool blue-grey -> near-white (top shades used for snow caps)
    mrock:   ['#4a4337', '#5d5546', '#6f6656', '#857b68', '#9d937e', '#bbb098'],   // MOUNTAIN rock body: warm brown-grey, 6 steps crevice->weathered — lifted + compressed so shadows/outline stay soft and the ranges blend into the world (distinct from cooler grey ore `stone`)
    /* THE MOUNTAIN RAMP — eight hard steps from a near-black crevice to a pale
       sunlit crest. Deliberately much wider in value than `mrock`, whose
       compressed band is a large part of why a range read as a flat grey
       blob: without a real dark and a real light there is no volume to see.
       Slightly cool, so rock never reads as soil, and the top two steps are
       held back for lit crests and caps. */
    crag:    ['#15161a', '#24262d', '#363942', '#4b4f5a', '#646975', '#838996', '#a5abb8', '#c8ceda'],

    // materials
    wood:    ['#3e2c14', '#5c421f', '#6e5024', '#8a6b3a', '#a5854d'],
    thatch:  ['#7a6224', '#ab8c38', '#c9a84c', '#e0c065'],
    bone:    ['#8a7f66', '#b5ab8e', '#d8cfae'],
    // creatures
    skin:    ['#8a5a30', '#b57f4a', '#d9a066', '#ecc08a'],
    hair:    ['#2c2012', '#4a3620', '#7a5a30'],
    pelt:    ['#3d3833', '#5d5d64', '#7d7d84', '#a2a2ac'],
    hide:    ['#41291a', '#5c3c20', '#7a5230', '#9c7040'],
    // factions
    blue:    ['#20415e', '#356a92', '#4a90c2', '#7ab4dc'],   // player
    red:     ['#5e2018', '#8f3d34', '#c2564a', '#d98a80'],   // rival tribe
    rust:    ['#241d15', '#3d3833', '#4a3d2c', '#6e5b40'],   // barbarian furs
    teal:    ['#1e5c4c', '#3fb094', '#7ccfb8'],              // barbarian war paint
    // accents
    fire:    ['#a33f1c', '#e88a3a', '#f2c14a', '#ffe9a0'],
    gold:    ['#8a6a1e', '#c99b32', '#e8c15a', '#fff2c0'],
    bloom:   ['#b8496e', '#d96a8a', '#e8d24a', '#f2f2ea'],   // flowers / butterflies
    berry:   ['#6a1030', '#c01f3a', '#e8657a', '#7a3a9e'],   // ripe forage berries: crimson → red → pink hi → purple
    ink:     ['#14100a', '#241d15', '#3a3324'],              // outlines / UI chrome
  };

  /* ================= style constants ================= */
  const STYLE = {
    LIGHT: 'top-left',        // locked light direction for every sprite
    GRID: 16,                 // logical pixels per tile
    PX: 2,                    // physical pixels per logical pixel (32px tiles)
    OUTLINE_ALPHA: 0.8,       // outlines use the darkest ramp shade, never pure black
    SHADOW: 'rgba(20,16,10,0.30)',   // drop-shadow color under entities/buildings
    FOG_BLACK: '#0d0b08',
    // sprite scale per entity class (fraction of a tile the silhouette targets)
    SCALE: { unit: 0.6, beast: 0.7, building: 0.95, hero: 1.0 },
  };

  /* ============ level-tier visual language ============
     A progression system, not three hardcoded looks: L4/L5 later just extend
     the curves. Materials roughen → refine, decoration accumulates, footprint
     grows, banners and ember glow arrive at the top tiers. */
  function tierDress(level) {
    const mats = ['wattle', 'timber', 'stonefoot'];   // extend this list for L4+
    return {
      mat: mats[Math.min(level, mats.length) - 1],
      roofRamp: level >= 3 ? PALETTE.wood : PALETTE.thatch,
      decor: Math.max(0, level - 1),           // decorative element count
      inset: Math.max(0, 2 - (level - 1)),     // footprint inset (px) — shrinks as level grows
      banner: level >= 3,                      // faction banner at refined tiers
      glow: level >= 3,                        // ember/door glow at refined tiers
    };
  }

  /* ================= deterministic rng ================= */
  function rng(seed) {
    let s = (seed | 0) || 1;
    return () => (s = (s * 16807 + 11) % 2147483647) / 2147483647;
  }

  /* ============ drawing primitives ============
     All take the standard plotter p(x, y, w, h, color) working on the 16-grid. */

  // filled rect with locked top-left light: lit top+left edge, shaded bottom+right
  function shadedRect(p, x, y, w, h, ramp, base) {
    base = base === undefined ? 2 : base;
    p(x, y, w, h, ramp[base]);
    if (ramp[base + 1] && w > 1 && h > 1) { p(x, y, w, 1, ramp[base + 1]); p(x, y, 1, h, ramp[base + 1]); }
    if (ramp[base - 1] && w > 1 && h > 1) { p(x, y + h - 1, w, 1, ramp[base - 1]); p(x + w - 1, y, 1, h, ramp[base - 1]); }
  }

  // rough circle with the same lighting rule
  function shadedCircle(p, cx, cy, r, ramp, base) {
    base = base === undefined ? 2 : base;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + r * 0.5) continue;
      const rim = dx * dx + dy * dy > (r - 1) * (r - 1);
      const lit = dx + dy < -r * 0.6, dark = dx + dy > r * 0.6;
      p(cx + dx, cy + dy, 1, 1,
        rim && dark ? (ramp[base - 1] || ramp[base])
          : lit ? (ramp[base + 1] || ramp[base]) : ramp[base]);
    }
  }

  // soft elliptical contact shadow under an entity/building
  function dropShadow(p, cx, y, w) {
    const half = Math.max(1, (w / 2) | 0);
    p(cx - half, y, w, 1, STYLE.SHADOW);
    if (w > 3) p(cx - half + 1, y - 0, w - 2, 1, STYLE.SHADOW);
  }

  // 2×2 checker dithering across a band — ramp transitions without hard seams
  function dither(p, x, y, w, h, colA, colB) {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++)
      p(x + xx, y + yy, 1, 1, ((xx + yy) & 1) ? colA : colB);
  }

  /* ---- material textures (buildings) ---- */
  function thatchTexture(p, x, y, w, h, seed) {
    shadedRect(p, x, y, w, h, PALETTE.thatch, 2);
    const r = rng(seed || 7);
    for (let i = 0; i < w * h * 0.25; i++)
      p(x + (r() * w) | 0, y + (r() * h) | 0, 1, 1, r() < 0.5 ? PALETTE.thatch[1] : PALETTE.thatch[3]);
    for (let yy = y + 1; yy < y + h; yy += 2) p(x, yy, w, 1, PALETTE.thatch[1]);   // combed rows
    if (p.hi) {                                                                     // loose reed strands between courses
      const r2 = rng((seed || 7) * 7 + 5);
      for (let i = 0; i < w * h * 0.5; i++)
        p.hi(x * 2 + (r2() * w * 2) | 0, y * 2 + (r2() * h * 2) | 0, 1, 1, r2() < 0.5 ? PALETTE.thatch[0] : PALETTE.thatch[3]);
    }
  }
  function woodPlankTexture(p, x, y, w, h, seed) {
    shadedRect(p, x, y, w, h, PALETTE.wood, 2);
    for (let yy = y + 1; yy < y + h; yy += 2) p(x, yy, w, 1, PALETTE.wood[1]);
    const r = rng(seed || 13);
    for (let i = 0; i < w * 0.6; i++) p(x + (r() * w) | 0, y + (r() * h) | 0, 1, 1, PALETTE.wood[0]);  // knots
    if (p.hi) {                                                                     // fine grain + plank shadow lines
      for (let yy = y + 1; yy < y + h; yy += 2) p.hi(x * 2, yy * 2 + 1, w * 2, 1, PALETTE.wood[3]);   // lit under-plank
      const r2 = rng((seed || 13) * 3 + 1);
      for (let i = 0; i < w * 1.2; i++) p.hi(x * 2 + (r2() * w * 2) | 0, y * 2 + (r2() * h * 2) | 0, 1, 2, PALETTE.wood[1]);  // grain streaks
    }
  }
  function stoneTexture(p, x, y, w, h, seed) {
    shadedRect(p, x, y, w, h, PALETTE.stone, 2);
    const r = rng(seed || 29);
    for (let yy = y + 1; yy < y + h; yy += 2)
      for (let xx = x + ((yy & 2) ? 1 : 2); xx < x + w; xx += 3)
        p(xx, yy, 1, 1, PALETTE.stone[1]);                                          // mortar joints
    for (let i = 0; i < w * h * 0.12; i++)
      p(x + (r() * w) | 0, y + (r() * h) | 0, 1, 1, PALETTE.stone[3]);
    if (p.hi) {                                                                     // crisp ashlar: thin courses + lit/shaded block faces
      for (let yy = y + 2; yy < y + h; yy += 2) p.hi(x * 2, yy * 2, w * 2, 1, PALETTE.stone[0]);       // recessed course line
      const r2 = rng((seed || 29) * 5 + 3);
      for (let i = 0; i < w * h * 0.5; i++)
        p.hi(x * 2 + (r2() * w * 2) | 0, y * 2 + (r2() * h * 2) | 0, 1, 1, r2() < 0.5 ? PALETTE.stone[3] : PALETTE.stone[0]);
    }
  }
  function wattleTexture(p, x, y, w, h, seed) {
    shadedRect(p, x, y, w, h, PALETTE.soil, 2);
    for (let xx = x + 1; xx < x + w; xx += 3) p(xx, y, 1, h, PALETTE.wood[1]);      // stakes
    const r = rng(seed || 31);
    for (let i = 0; i < w * h * 0.15; i++)
      p(x + (r() * w) | 0, y + (r() * h) | 0, 1, 1, PALETTE.soil[1]);               // daub
  }

  // organic leaf clump with 3-shade depth (dark base, mid mass, lit crown)
  function foliageCluster(p, cx, cy, r0, seed) {
    const r = rng(seed || 3);
    shadedCircle(p, cx + 1, cy + 1, r0, [PALETTE.leaf[0], PALETTE.leaf[0], PALETTE.leaf[0]], 1);
    shadedCircle(p, cx, cy, r0, PALETTE.leaf, 2);
    for (let i = 0; i < r0 * 3; i++) {
      const a = r() * Math.PI * 2, d = r() * r0 * 0.8;
      p(cx + Math.cos(a) * d - (a < 2 ? 1 : 0) | 0, cy + Math.sin(a) * d | 0, 1, 1,
        r() < 0.6 ? PALETTE.leaf[4] : PALETTE.leaf[3]);
    }
  }

  /* ---- shared idle animation curves (t in seconds) ---- */
  function animBob(t) { return Math.round(Math.sin(t * 2.4) * 0.5 + 0.5); }        // 0|1 gentle bob
  function animSway(t) { return Math.sin(t * 1.7); }                               // -1..1 slow sway

  /* ---- 1px outline post-process ----
     Draws the darkest ink shade into transparent pixels adjacent to opaque
     ones. Run ONCE at sprite build time (cheap at 32×32), never per frame. */
  function outline(canvas, width) {
    /* IDEMPOTENT, by tag. The blanket every-unit-frame outline pass in
       sprites.js walks Sprites.unit — and Sprites.unit.villager is an
       ALIAS of Sprites.villager.blue, whose frames framesU had already
       outlined. The second pass saw its own ink (alpha 204 > the 96
       threshold) as body and drew a ring around the ring: every run
       where the player rolled blue shipped double-outlined villagers
       and soldiers while the other eight tunics stayed clean. One ink
       ring, ever, whoever calls. */
    if (canvas._cfOutlined) return canvas;
    canvas._cfOutlined = true;
    width = width || 1;                                  // 2 for high-res (64px) building canvases
    const g = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const d = g.getImageData(0, 0, w, h).data;
    /* the opaque mask read ONCE into a flat array and grown by `width`
       four-neighbour steps (two such steps reach exactly the |dx|+|dy| <= 2
       diamond), then every row's edge pixels filled as RUNS — one fillRect per
       run, never per pixel. This pass runs over every procedural sprite as
       sprites.js parses; the old closure-per-neighbour scan and a fillRect per
       pixel were most of the boot's sprite build on a phone. The same pixels
       are inked the same way: the runs never overlap, so each pixel takes one
       blend of the one ink, exactly as before. */
    const n = w * h;
    const A = new Uint8Array(n);
    for (let i = 0, j = 3; i < n; i++, j += 4) A[i] = d[j] > 96 ? 1 : 0;
    let D = A;
    for (let k = 0; k < width; k++) {
      const E = new Uint8Array(n);
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          E[i] = D[i] || (x > 0 && D[i - 1]) || (x < w - 1 && D[i + 1]) ||
                 (y > 0 && D[i - w]) || (y < h - 1 && D[i + w]) ? 1 : 0;
        }
      }
      D = E;
    }
    g.fillStyle = 'rgba(20,16,10,' + STYLE.OUTLINE_ALPHA + ')';
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        if (!D[row + x] || A[row + x]) continue;
        let e = x + 1;
        while (e < w && D[row + e] && !A[row + e]) e++;
        g.fillRect(x, y, e - x, 1);
        x = e;
      }
    }
    return canvas;
  }

  return {
    PALETTE, STYLE, tierDress, rng,
    shadedRect, shadedCircle, dropShadow, dither,
    thatchTexture, woodPlankTexture, stoneTexture, wattleTexture,
    foliageCluster, animBob, animSway, outline,
  };
})();
