// THE BRIDGE ART (tests/bridges.mjs, CLAUDE.md "THREE BRIDGES, THREE CLEARANCES").
// node tools/bridge-art/make.mjs [outDir]   (default assets/bridge)
//
// Every bridge picture is DRAWN BY THIS FILE from one design, so the finished
// spans, their three raising stages, their two damage states and the
// drawbridge's lift frames are all the same structure in different moments.
// 128 art px a tile — the dock's density (assets/dock) — in the house camera:
// squared up, seen from high in front (south), lit from the top left.
//
//   'h' (the deck runs EAST-WEST over a channel running north-south): the
//       picture is 224x224, tile (0,0) at canvas (48, 64) — the deck reaches
//       48 px onto each bank, the span's south face hangs below its tile, and
//       a raised drawbridge's leaves rise above it.
//   'v' (the deck runs NORTH-SOUTH over a channel running east-west): 160x288,
//       tile (0,0) at canvas (16, 96) — room above for its raised leaf.
//
// L1 TIMBER: boards laid ACROSS the way (a deck E-W wears boards running N-S)
//    on two log stringers and driven piles, the deck at the waterline — no hull
//    passes under it.
// L2 STONE ARCH: dressed limestone, a paved deck between parapets, one arch a
//    hull sails through ('h' shows the arch; 'v' shows the piers' cutwaters and
//    the shadow of a deck high over the water).
// L3 DRAWBRIDGE: stone abutments and four stone pillars carrying a timber
//    bascule in two leaves on chains — wood and stone. Lift frames 0 (down) to
//    5 (up), the leaves turned about their hinges in the camera's own
//    projection (a point at height z is drawn z higher).
import fs from 'node:fs';
import path from 'node:path';
import { Img, hex, mix, hash, sheet } from './raster.mjs';

const OUT = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../../assets/bridge');
const PREVIEW = process.env.PREVIEW;   // a folder: also write previews over a mock bank and channel

/* ---- the palette: sampled off the dock (assets/dock), the town's own timber
   and limestone, so a bridge reads as built by the same hands ---- */
const W = ['#24170c', '#3a2614', '#50361b', '#664623', '#7b562b', '#906633', '#a5773c', '#ba8946', '#cf9e57'].map(c => hex(c));
const S = ['#211b15', '#3a332a', '#51493d', '#685f51', '#7f7665', '#968c78', '#ada28b', '#c2b79d', '#d5cab0', '#e6dcc3'].map(c => hex(c));
const IR = ['#19191c', '#2d2d33', '#45464e', '#62646e', '#878a95'].map(c => hex(c));
const MOSS = ['#33461c', '#4a6126', '#627c32'].map(c => hex(c));
const ROPE = ['#5f4a2a', '#86703f', '#ae975e'].map(c => hex(c));
const INK = hex('#1a130c');
const STONE_INK = hex('#1d1813');
const SHADE = (a) => [8, 20, 30, Math.round(a * 255)];
const clampI = (r, i) => r[Math.max(0, Math.min(r.length - 1, i))];

/* ====================== TEXTURES ====================== */

// BOARDS: `along` is the long axis of every board ('y': boards run N-S, laid
// side by side along x; 'x': boards run E-W, laid along y). `skip(k)` leaves a
// board out (a hole: the water shows through), `burn(k)` chars it.
function boards(img, x0, y0, x1, y1, o) {
  const along = o.along, bw = o.w || 7, seed = o.seed || 1;
  const n = along === 'y' ? Math.ceil((x1 - x0) / bw) : Math.ceil((y1 - y0) / bw);
  for (let k = 0; k < n; k++) {
    if (o.skip && o.skip(k)) continue;
    const base = 5 + Math.floor(hash(k, 7, seed) * 3) - (o.dark || 0);   // 5..7
    const jag0 = Math.floor(hash(k, 1, seed) * 3) - 1, jag1 = Math.floor(hash(k, 2, seed) * 3) - 1;
    const burnt = o.burn && o.burn(k);
    for (let a = 0; a < bw; a++) {
      const lineA = along === 'y' ? x0 + k * bw + a : y0 + k * bw + a;
      if (along === 'y' ? lineA >= x1 : lineA >= y1) break;
      const s0 = (along === 'y' ? y0 : x0) + (o.ragged ? jag0 : 0), s1 = (along === 'y' ? y1 : x1) + (o.ragged ? jag1 : 0);
      for (let b = s0; b < s1; b++) {
        const x = along === 'y' ? lineA : b, y = along === 'y' ? b : lineA;
        let t = base;
        if (a === bw - 1) t = 2;                       // the seam
        else if (a === 0) t += 1;                      // the lit edge
        else if (a === bw - 2) t -= 1;
        if (a > 0 && a < bw - 1) {
          const g = hash(a + k * 13, (b >> 2) + k * 7, seed);
          if (g > 0.86) t -= 1; else if (g < 0.05) t += 1;   // grain
        }
        if (b === s0 || b === s1 - 1) t -= 1;          // the cut ends
        if (o.nails && a === 2 && (b === s0 + 3 || b === s1 - 4)) t = 0;
        let c = clampI(W, t);
        if (burnt) c = mix(c, hex('#1d140c'), 0.55 + hash(a, b, seed + 9) * 0.3);
        img.px(x, y, c);
      }
    }
  }
}

// ASHLAR: coursed limestone blocks for any pixel `inside(x, y)`. `base` sets
// the face's tone (a south face reads darker than a top), courses staggered.
function ashlar(img, inside, x0, y0, x1, y1, o) {
  const ch = o.ch || 8, seed = o.seed || 3, base = o.base == null ? 5 : o.base;
  const yo = o.yo || 0, xo = o.xo || 0;
  for (let y = y0; y < y1; y++) {
    const r = Math.floor((y - yo) / ch), by = (y - yo) - r * ch;
    // the course's joints: block widths from a hash, offset per course
    let start = xo - Math.floor(hash(r, 0, seed) * 14), bi = 0;
    const blocks = [];
    while (start < x1 + 30) { const w = (o.minW || 11) + Math.floor(hash(r, bi, seed + 1) * ((o.maxW || 20) - (o.minW || 11))); blocks.push([start, w, bi]); start += w; bi++; }
    for (let x = x0; x < x1; x++) {
      if (!inside(x, y)) continue;
      const blk = blocks.find(b => x >= b[0] && x < b[0] + b[1]); if (!blk) continue;
      const bx = x - blk[0], bw = blk[1];
      let t = base + Math.floor(hash(r, blk[2], seed + 2) * 3) - 1;
      if (by === ch - 1 || bx === bw - 1) t = 2;               // mortar
      else if (by === 0) t += 2;
      else if (bx === 0) t += 1;
      else if (by === ch - 2 || bx === bw - 2) t -= 1;
      else { const h = hash(x, y, seed + 5); if (h > 0.93) t -= 1; else if (h < 0.035) t += 1; }
      let c = clampI(S, t);
      if (o.tint) c = o.tint(x, y, c);
      img.px(x, y, c);
    }
  }
}

// SETTS: the paving of a stone deck, small stones in rows laid ACROSS the way
function setts(img, x0, y0, x1, y1, o) {
  const along = o.along;   // the rows' long axis
  const sw = 7, sl = 9, seed = o.seed || 4;
  const n0 = along === 'y' ? x0 : y0, n1 = along === 'y' ? x1 : y1;
  for (let a = n0; a < n1; a++) {
    const row = Math.floor((a - n0) / sw), ra = (a - n0) - row * sw;
    const off = Math.floor(hash(row, 3, seed) * sl);
    const m0 = along === 'y' ? y0 : x0, m1 = along === 'y' ? y1 : x1;
    for (let b = m0; b < m1; b++) {
      const k = Math.floor((b - m0 + off) / sl), rb = (b - m0 + off) - k * sl;
      const x = along === 'y' ? a : b, y = along === 'y' ? b : a;
      if (o.skip && o.skip(x, y)) continue;                               // not laid yet: what is under it shows
      if (o.hole && o.hole(x, y)) { img.px(x, y, hash(x, y, 13) < 0.25 ? S[3] : hash(x, y, 14) < 0.5 ? S[1] : S[0]); continue; }   // broken through
      let t = 4 + Math.floor(hash(row, k, seed + 1) * 3);
      if (ra === sw - 1 || rb === sl - 1) t = 3;
      else if (ra === 0 || rb === 0) t += 1;
      else if (hash(x, y, seed + 2) > 0.92) t -= 1;
      // a worn path down the middle of the way: a step lighter
      if (o.worn && o.worn(x, y)) t += 1;
      img.px(x, y, clampI(S, t));
    }
  }
}

// a round log seen from its side, running along x (a stringer, a rail)
function logX(img, x0, x1, y, d, o = {}) {
  for (let x = x0; x < x1; x++) for (let k = 0; k < d; k++) {
    let t = k === 0 ? 1 : k === 1 ? 6 : k < d * 0.45 ? 5 : k < d - 1 ? 4 : 1;
    if (k > 1 && k < d - 1 && hash(x >> 2, k, o.seed || 9) > 0.8) t -= 1;
    if (o.lash && (x % o.lash === 3 || x % o.lash === 4) && k > 0 && k < d - 1) { img.px(x, y + k, clampI(ROPE, k < d / 2 ? 2 : 1)); continue; }
    img.px(x, y + k, clampI(W, t));
  }
}
// …and along y (seen from above: a log lying N-S)
function logY(img, y0, y1, x, d, o = {}) {
  for (let y = y0; y < y1; y++) for (let k = 0; k < d; k++) {
    let t = k === 0 ? 1 : k === 1 ? 6 : k < d * 0.45 ? 5 : k < d - 1 ? 4 : 1;
    if (k > 1 && k < d - 1 && hash(k, y >> 2, o.seed || 9) > 0.8) t -= 1;
    if (o.lash && (y % o.lash === 3 || y % o.lash === 4) && k > 0 && k < d - 1) { img.px(x + k, y, clampI(ROPE, k < d / 2 ? 2 : 1)); continue; }
    img.px(x + k, y, clampI(W, t));
  }
}
// a pile standing in the water: a round post from y0 down to the waterline y1
function pile(img, x, y0, y1, d = 6, wet = true) {
  for (let y = y0; y < y1; y++) for (let k = 0; k < d; k++) {
    let t = k === 0 ? 1 : k === 1 ? 6 : k < d / 2 ? 5 : k < d - 1 ? 3 : 1;
    if (wet && y > y1 - 4) t -= 2;                       // dark where the water wets it
    img.px(x + k, y, clampI(W, t));
  }
  // the ring where it meets the water
  img.px(x - 1, y1, hex('#a9d3dc', 170)); img.px(x + d, y1, hex('#a9d3dc', 170));
  for (let k = 0; k < d; k++) img.px(x + k, y1, hex('#d4ecef', 150));
}
// the top of a pile seen from above
function pileTop(img, x, y, r = 3) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dy); if (d > r + 0.3) continue;
    let t = d > r - 0.8 ? 1 : d > r - 1.8 ? 5 : 7;
    if (Math.abs(d - 1.4) < 0.4) t = 6;                  // a growth ring
    img.px(x + dx, y + dy, clampI(W, t));
  }
}
// an iron chain link by link from (x0,y0) to (x1,y1)
function chain(img, x0, y0, x1, y1) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
    img.px(x, y, (i % 4 < 2) ? IR[3] : IR[1]);
    img.px(x + 1, y, IR[0]);
  }
}
// a dithered shade over a region: a(x, y) is the shade's strength (0..1)
function shade(img, x0, y0, x1, y1, a) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const v = a(x, y); if (v <= 0) continue;
    // ordered 2x2 dither between two steps of the shade, never a smooth wash
    const step = v * 3, lo = Math.floor(step), f = step - lo, th = [0.2, 0.6, 0.8, 0.4][(x & 1) + (y & 1) * 2];
    const k = Math.min(3, lo + (f > th ? 1 : 0));
    if (k > 0) img.px(x, y, SHADE(k * 0.16));
  }
}

/* ====================== THE SPANS ====================== */
// tile coordinates throughout: the water tile is x 0..128, y 0..128

const H_CANVAS = () => new Img(224, 224).origin(48, 64);
const V_CANVAS = () => new Img(160, 288).origin(16, 96);

// ---- shared geometry ----
const H = { deck0: 26, deck1: 74, west: -44, east: 172, water: 150 };
const V = { deck0: 38, deck1: 90, north: -46, south: 174 };

/* --- L1, 'h': timber on piles --- */
function l1h(o = {}) {
  const img = H_CANVAS(), st = o.stage == null ? 3 : o.stage, dmg = o.dmg || 0;
  const d0 = 30, d1 = 72, fasc = 72;
  const gone = (k) => dmg && hash(k, 40, 77) < (dmg === 1 ? 0.12 : 0.3) && k > 6 && k < 24;
  // the piles first (they stand in front of the water under the deck)
  const piles = [6, 36, 66, 96, 120];
  if (st >= 0) for (const px of piles) {
    if (dmg === 2 && px === 66) { pile(img, px, 86, 96); continue; }        // a pile snapped off
    pile(img, px, st >= 1 ? 82 : 70, 98);
  }
  // a cross brace between pairs of piles
  if (st >= 2) for (let i = 0; i < piles.length - 1; i += 2) {
    if (dmg === 2 && i === 2) continue;
    img.line(piles[i] + 3, 84, piles[i + 1] + 3, 95, W[2]); img.line(piles[i] + 3, 85, piles[i + 1] + 3, 96, W[4]);
  }
  // the shadow of the deck on the water right under it (barely any gap)
  if (st >= 1) shade(img, 0, 82, 128, 92, (x, y) => 0.9 - (y - 82) * 0.08);
  // the stringers, bank to bank, then the boards laid across them
  if (st >= 1) {
    logX(img, H.west + 6, H.east - 6, fasc, 10, { seed: 3 });   // the south stringer's side is the bridge's face
  }
  if (st >= 1) {
    const reach = st >= 3 ? 1 : st === 2 ? 0.55 : 0.12;
    const n = Math.ceil((H.east - 6 - (H.west + 6)) / 7);
    boards(img, H.west + 6, d0, H.east - 6, d1, {
      along: 'y', w: 7, seed: 11, ragged: true, nails: st >= 3,
      skip: (k) => k > n * reach || (dmg && gone(k)),
      burn: (k) => dmg === 2 && hash(k, 41, 7) < 0.25,
    });
  }
  // the north stringer shows at the ends of the boards
  if (st >= 1 && st < 3) { logX(img, H.west + 6, H.east - 6, d0 - 2, 4, { seed: 5 }); }
  // the curbs: a log lying along each edge of the deck, lashed down to the
  // stringers every few boards — a wheel guard, not a fence; a post at each
  // end on the banks
  if (st >= 3) {
    for (const [cy, dd] of [[d0 - 3, 6], [d1 - 6, 7]]) {
      const brk = dmg === 2 && cy > 40;
      for (let x = H.west + 4; x < H.east - 4; x++) {
        if ((brk && x > 52 && x < 100) || (dmg === 1 && cy > 40 && x > 80 && x < 94)) continue;
        for (let k = 0; k < dd; k++) {
          let t = k === 0 ? 1 : k === 1 ? 7 : k < dd / 2 ? 6 : k < dd - 1 ? 4 : 1;
          if (k > 1 && k < dd - 1 && hash(x >> 2, k, 15 + cy) > 0.82) t -= 1;
          if ((x + 200) % 26 < 2 && k > 0 && k < dd - 1) { img.px(x, cy + k, clampI(ROPE, k < dd / 2 ? 2 : 1)); continue; }
          img.px(x, cy + k, clampI(W, t));
        }
      }
    }
    for (const ex of [H.west + 1, H.east - 8]) for (const ey of [d0 - 8, d1 - 3]) {
      img.rect(ex, ey, ex + 7, ey + 9, (x, y) => clampI(W, y === ey ? 7 : x === ex ? 6 : x === ex + 6 ? 2 : y > ey + 5 ? 3 : 5));
      img.px(ex + 3, ey + 1, W[8]);
    }
  }
  // on the banks the deck rests on a sill log: its end-grain shows at each end
  if (st >= 1) for (const sx of [H.west + 2, H.east - 8]) {
    img.rect(sx, d0 - 2, sx + 6, d1 + 10, (x, y) => clampI(W, x === sx || x === sx + 5 ? 1 : (y - d0) % 9 < 1 ? 3 : 5));
  }
  // stage 0: the piles alone, a stack of poles and a coil of rope on the bank
  if (st === 0) {
    for (let i = 0; i < 4; i++) logX(img, -40, -6, 40 + i * 6, 6, { seed: 20 + i });
    for (let i = 0; i < 3; i++) logX(img, 136, 170, 44 + i * 6, 6, { seed: 30 + i });
  }
  if (dmg) scorch(img, dmg, 'h', 1);
  img.outline(INK);
  return img;
}

/* --- L1, 'v': timber on piles, the deck running north-south --- */
function l1v(o = {}) {
  const img = V_CANVAS(), st = o.stage == null ? 3 : o.stage, dmg = o.dmg || 0;
  const x0 = 40, x1 = 88;
  const gone = (k) => dmg && hash(k, 50, 71) < (dmg === 1 ? 0.12 : 0.3) && k > 8 && k < 24;
  // the piles at the deck's edges, their heads showing beside it
  if (st >= 0) for (let y = 8; y < 128; y += 30) { pileTop(img, x0 - 3, y, 3); pileTop(img, x1 + 2, y, 3); }
  // the shadow of a deck laid at the waterline: a thin dark line on the water east of it
  if (st >= 1) shade(img, x1 + 2, 0, x1 + 7, 128, (x) => 0.85 - (x - x1 - 2) * 0.17);
  if (st >= 1) {
    logY(img, V.north + 4, V.south - 4, x0 + 4, 5, { seed: 4 });
    logY(img, V.north + 4, V.south - 4, x1 - 9, 5, { seed: 6 });
  }
  if (st >= 1) {
    const reach = st >= 3 ? 1 : st === 2 ? 0.55 : 0.12;
    const n = Math.ceil((V.south - 4 - (V.north + 4)) / 7);
    // built from the south bank outward: skip from the far (north) end
    boards(img, x0, V.north + 4, x1, V.south - 4, {
      along: 'x', w: 7, seed: 12, ragged: true, nails: st >= 3,
      skip: (k) => (n - 1 - k) > n * reach || (dmg && gone(k)),
      burn: (k) => dmg === 2 && hash(k, 51, 7) < 0.25,
    });
  }
  if (st >= 3) {
    for (const cx of [x0 - 2, x1 - 4]) {
      const brk = dmg === 2 && cx > 60;
      for (let y = V.north + 2; y < V.south - 2; y++) {
        if ((brk && y > 40 && y < 90) || (dmg === 1 && cx > 60 && y > 70 && y < 82)) continue;
        for (let k = 0; k < 6; k++) {
          let t = k === 0 ? 1 : k === 1 ? 7 : k < 3 ? 6 : k < 5 ? 4 : 1;
          if (k > 1 && k < 5 && hash(k, y >> 2, 17 + cx) > 0.82) t -= 1;
          if ((y + 200) % 26 < 2 && k > 0 && k < 5) { img.px(cx + k, y, clampI(ROPE, k < 3 ? 2 : 1)); continue; }
          img.px(cx + k, y, clampI(W, t));
        }
      }
    }
    for (const ex of [x0 - 6, x1 - 1]) for (const ey of [V.north - 2, V.south - 10]) {
      img.rect(ex, ey, ex + 7, ey + 9, (x, y) => clampI(W, y === ey ? 7 : x === ex ? 6 : x === ex + 6 ? 2 : y > ey + 5 ? 3 : 5));
      img.px(ex + 3, ey + 1, W[8]);
    }
  }
  // the sill logs at each end, their sides seen from the south
  if (st >= 1) for (const sy of [V.north + 2, V.south - 8]) logX(img, x0 - 4, x1 + 4, sy, 6, { seed: 8 });
  if (st === 0) {
    for (let i = 0; i < 3; i++) logX(img, 30, 98, -40 + i * 6, 6, { seed: 40 + i });
    for (let i = 0; i < 3; i++) logX(img, 26, 102, 150 + i * 6, 6, { seed: 50 + i });
  }
  if (dmg) scorch(img, dmg, 'v', 1);
  img.outline(INK);
  return img;
}

/* --- L2, 'h': the stone arch --- */
function l2h(o = {}) {
  const img = H_CANVAS(), st = o.stage == null ? 3 : o.stage, dmg = o.dmg || 0;
  const cx = 64, cy = 140, rx = 56, ry = 42, ring = 8, top = 78, wl = H.water;
  const inOpen = (x, y) => (y >= cy && x >= cx - rx && x < cx + rx && y < wl) ||
    (y < cy && ((x - cx + 0.5) / rx) ** 2 + ((y - cy + 0.5) / ry) ** 2 < 1);
  const inRing = (x, y) => !inOpen(x, y) && y < cy + 1 &&
    ((x - cx + 0.5) / (rx + ring)) ** 2 + ((y - cy + 0.5) / (ry + ring)) ** 2 < 1;
  // the wing walls' foot climbs the banks: water at the abutment, the road at its end
  const footY = (x) => x < 0 ? wl + Math.round(x * (wl - top - 10) / 44) : x > 128 ? wl - Math.round((x - 128) * (wl - top - 10) / 44) : wl;
  const inFace = (x, y) => x >= H.west && x < H.east && y >= top && y < footY(x) && !inOpen(x, y);

  // stage 0: the L1 deck still carries the crossing while the footings go in
  if (st < 3) img.over(l1h({ stage: 3 }));
  // the abutments (stages 0+), the spandrels and ring (stage 1+), the barrel's shadow
  const abut = (x) => x < 6 || x >= 122;
  const faceMask = (x, y) => inFace(x, y) && !inRing(x, y) && (st >= 2 || abut(x)) && (st >= 1 || y > 112);
  ashlar(img, faceMask, H.west, top, H.east, wl, { base: 4, seed: 21, yo: top });
  // wet, mossy foot where the water laps the piers and the abutments
  for (let x = H.west; x < H.east; x++) {
    const fy = footY(x);
    for (let y = fy - 7; y < fy; y++) {
      if (!faceMask(x, y)) continue;
      const c = img.get(x, y);
      img.px(x, y, mix(c, hash(x, y, 5) < 0.35 ? MOSS[1] : hex('#2c3a2c'), y > fy - 3 ? 0.6 : 0.35));
    }
  }
  // the arch ring: voussoirs fanned round the opening, the keystone proud
  if (st >= 1) {
    for (let y = top; y < cy + 1; y++) for (let x = cx - rx - ring; x < cx + rx + ring; x++) {
      if (!inRing(x, y)) continue;
      const a = Math.atan2((y - cy + 0.5) / (ry + ring / 2), (x - cx + 0.5) / (rx + ring / 2));   // -π..0 over the top
      const seg = Math.floor((a + Math.PI) / (Math.PI / 15));
      if (st === 1 && seg > 4 && seg < 10) continue;                              // laid from the springings up
      const f = ((a + Math.PI) / (Math.PI / 15)) - seg;
      const rr = Math.hypot((x - cx + 0.5) / (rx + ring), (y - cy + 0.5) / (ry + ring));
      let t = 6 + (seg % 2) - (x > cx + 20 ? 1 : 0);
      if (f < 0.12) t = 2;
      else if (rr > 0.97) t = 3;
      else if (rr < 0.89) t += 1;
      if (seg === 7) t = 7 + (rr < 0.9 ? 1 : 0);                                // the keystone
      img.px(x, y, clampI(S, t));
    }
  }
  // the timber centering the ring is laid on (stages 1-2)
  if (st >= 1 && st < 3) {
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (i / 12) * Math.PI, x = Math.round(cx + Math.cos(a) * (rx - 2)), y = Math.round(cy + Math.sin(a) * (ry - 2));
      img.line(x, y, cx + Math.round((x - cx) * 0.6), cy - 6, W[3]);
    }
    for (let k = -2; k <= 2; k++) img.line(cx + k * 22, cy - 2, cx + k * 22, wl - 2, W[4]);
    for (let a = 0; a < 40; a++) { const t = Math.PI + (a / 40) * Math.PI; img.px(Math.round(cx + Math.cos(t) * (rx - 1)), Math.round(cy + Math.sin(t) * (ry - 1)), W[6]); }
  }
  // the opening: the barrel's underside (the intrados) going back into the dark,
  // then the shade over the water under the arch
  if (st >= 2) {
    for (let y = top; y < wl; y++) for (let x = cx - rx; x < cx + rx; x++) {
      if (!inOpen(x, y)) continue;
      const rr = Math.hypot((x - cx + 0.5) / rx, (y - cy + 0.5) / ry);
      if (y < cy && rr > 0.8) {
        const k = Math.floor((rr - 0.8) / 0.05);
        img.px(x, y, clampI(S, 2 + (k % 2) - (hash(x >> 3, k, 9) > 0.7 ? 1 : 0)));
      }
    }
    shade(img, cx - rx, top, cx + rx, wl, (x, y) => {
      if (!inOpen(x, y)) return 0;
      const rr = Math.hypot((x - cx + 0.5) / rx, (y - cy + 0.5) / ry);
      if (y < cy && rr > 0.8) return 0;
      return 0.95 - (y - (cy - ry)) / (wl - cy + ry) * 0.45;
    });
  }
  // the deck: setts across the way, between two parapets
  if (st >= 3) {
    setts(img, H.west + 4, H.deck0, H.east - 4, H.deck1, { along: 'y', seed: 31,
      hole: (x, y) => dmg === 2 && ((x - 70) ** 2 / 400 + (y - 52) ** 2 / 90 < 1),
      worn: (x, y) => y > 44 && y < 58 && hash(x >> 2, y >> 2, 4) > 0.55 });
  } else if (st === 2) {
    // half paved over the old boards
    setts(img, H.west + 4, H.deck0, 48, H.deck1, { along: 'y', seed: 31 });
  }
  // the north parapet's shadow lies across the top of the paving (light from the top left)
  if (st >= 2) for (let x = H.west + 4; x < H.east - 4; x++) for (let k = 0; k < 4; k++) {
    const y = H.deck0 + k; if (!img.alpha(x, y)) continue;
    img.px(x, y, mix(img.get(x, y), S[1], k < 2 ? 0.4 : 0.2));
  }
  // the parapets: coping on top, coursed faces
  const par = (y0, h, face) => {
    for (let x = H.west; x < H.east; x++) {
      // a parapet knocked down: only its broken stump stands, rubble on the deck
      const broke = dmg && face && hash(x >> 4, 1, 60 + dmg) < (dmg === 1 ? 0.15 : 0.35) && x > 10 && x < 118;
      if (st < 3 && (x > -8 && x < 136) && st < 2) continue;
      for (let y = y0; y < y0 + h; y++) {
        if (broke) {
          const stump = y0 + h - 2 - Math.floor(hash(x, 3, 61) * 3);
          if (y < stump) { if (y > y0 - 4 && hash(x, y, 62) < 0.18) img.px(x, y - 6, S[hash(x, y, 63) < 0.5 ? 4 : 6]); continue; }
          img.px(x, y, clampI(S, y === stump ? 3 : 5)); continue;
        }
        const by = y - y0, bk = Math.floor((x + (y0 * 3)) / 12), bx = (x + y0 * 3) - bk * 12;
        let t = by === 0 ? 9 : by < 3 ? 8 : 6;
        if (bx === 11) t = 3; else if (bx === 0) t += 1;
        if (by === h - 1) t = 4;
        img.px(x, y, clampI(S, t + (hash(bk, y0, 2) > 0.6 ? -1 : 0)));
      }
    }
  };
  if (st >= 2) { par(H.deck0 - 10, 8, false); par(H.deck1 - 2, 8, true); }
  // a string course along the face under the parapet: a lit lip, its shadow below
  if (st >= 2) for (let x = H.west; x < H.east; x++) {
    if (!img.alpha(x, top + 6)) continue;
    img.px(x, top + 6, S[8]); img.px(x, top + 7, S[6]); img.px(x, top + 8, S[5]); img.px(x, top + 9, S[2]);
  }
  // the end posts where the parapets meet the road
  if (st >= 3) for (const ex of [H.west - 2, H.east - 8]) for (const ey of [H.deck0 - 13, H.deck1 - 5]) {
    img.rect(ex, ey, ex + 10, ey + 12, (x, y) => clampI(S, y === ey ? 9 : x === ex ? 8 : x === ex + 9 ? 3 : y > ey + 8 ? 4 : 6));
  }
  if (dmg) scorch(img, dmg, 'h', 2);
  img.outline(STONE_INK, (x, y) => true);
  return img;
}

/* --- L2, 'v': the stone arch seen along its road --- */
function l2v(o = {}) {
  const img = V_CANVAS(), st = o.stage == null ? 3 : o.stage, dmg = o.dmg || 0;
  const x0 = V.deck0, x1 = V.deck1;
  if (st < 3) img.over(l1v({ stage: 3 }));
  // the deck stands high: its shadow lies on the water to the south-east
  if (st >= 2) shade(img, x1 + 8, 10, x1 + 22, 124, (x, y) => 0.95 - (x - x1 - 8) * 0.05);
  // the piers' cutwaters, pointed into the stream both ways, at each bank
  const cut = (cyc) => {
    const pts = [[x0 - 8, cyc - 11], [x0 - 22, cyc], [x0 - 8, cyc + 11], [x1 + 8, cyc + 11], [x1 + 22, cyc], [x1 + 8, cyc - 11]];
    img.poly(pts, (x, y) => {
      const t = 6 + (Math.floor((x + 200) / 9) % 2) - (x > x1 ? 1 : 0);
      return clampI(S, (y - (cyc - 11)) % 6 === 5 ? 3 : (x < x0 - 8 && y < cyc) || (x > x1 + 8 && y < cyc) ? t + 1 : t);
    });
    // the wet line round them
    for (let x = x0 - 22; x <= x1 + 22; x++) { const y = cyc + 11; if (img.alpha(x, y)) img.px(x, y, mix(img.get(x, y), MOSS[0], 0.5)); }
  };
  if (st >= 0) { cut(10); cut(118); }
  // the parapets along both sides (coping seen from above), flaring on the banks
  const parX = [x0 - 8, x1];
  if (st >= 2) for (const px of parX) {
    for (let y = V.north; y < V.south; y++) {
      if (st === 2 && y > 64) continue;
      // a stretch knocked down: a low broken stump, rubble spilled on the deck
      if (dmg && px > 60 && hash(y >> 4, 7, 60 + dmg) < (dmg === 1 ? 0.15 : 0.35) && y > 20 && y < 110) {
        for (let k = 0; k < 8; k++) img.px(px + k, y, clampI(S, k < 2 || hash(y, k, 64) < 0.3 ? 3 : 5));
        if (hash(y, 1, 65) < 0.3) img.px(px - 2 - Math.floor(hash(y, 2, 66) * 5), y, S[5]);
        continue;
      }
      const bk = Math.floor((y + 400) / 12), by = (y + 400) - bk * 12;
      for (let k = 0; k < 8; k++) {
        let t = k === 0 ? 8 : k === 7 ? 3 : k < 3 ? 7 : 6;
        if (by === 11) t = 3; else if (by === 0) t += 1;
        img.px(px + k, y, clampI(S, t + (hash(bk, px, 2) > 0.6 ? -1 : 0)));
      }
    }
  }
  // the paved way, setts in rows across it (E-W rows on a N-S road)
  if (st >= 2) setts(img, x0, V.north + 2, x1, V.south - 2, { along: 'x', seed: 32,
    skip: (x, y) => st === 2 && y > 64,
    hole: (x, y) => dmg === 2 && ((x - 62) ** 2 / 100 + (y - 64) ** 2 / 300 < 1),
    worn: (x, y) => x > 56 && x < 72 && hash(x >> 2, y >> 2, 4) > 0.55 });
  // the west parapet's shadow lies along the paving beside it
  if (st >= 2) for (let y = V.north + 2; y < V.south - 2; y++) for (let k = 0; k < 4; k++) {
    const x = x0 + k; if (!img.alpha(x, y)) continue;
    img.px(x, y, mix(img.get(x, y), S[1], k < 2 ? 0.4 : 0.2));
  }
  // the abutments' end posts where the parapets meet the road
  if (st >= 3) for (const ex of [x0 - 10, x1 - 2]) for (const ey of [V.north - 4, V.south - 10]) {
    img.rect(ex, ey, ex + 12, ey + 12, (x, y) => clampI(S, y === ey ? 9 : x === ex ? 8 : x === ex + 11 ? 3 : y > ey + 8 ? 4 : 6));
  }
  if (dmg) scorch(img, dmg, 'v', 2);
  img.outline(STONE_INK);
  return img;
}

/* --- L3: stone piers, four pillars, a timber drawbridge in two leaves --- */
// a leaf's TOP (boards across the way, iron straps) and UNDERSIDE (beams) as
// small textures sampled by (s, w): s along the leaf from its hinge, w across it
function leafTex(len, wid, top, dmg, seed) {
  const t = new Img(len, wid);
  if (top) {
    boards(t, 0, 0, len, wid, { along: 'y', w: 7, seed, nails: true,
      skip: (k) => dmg && hash(k, 77, seed) < (dmg === 1 ? 0.1 : 0.25) && k > 1,
      burn: (k) => dmg === 2 && hash(k, 78, seed) < 0.3 });
    // two iron straps along the leaf
    for (const w of [5, wid - 7]) for (let s = 0; s < len; s++) { if (!t.alpha(s, w)) continue; t.px(s, w, IR[2]); t.px(s, w + 1, IR[1]); if (s % 9 === 4) t.px(s, w, IR[4]); }
  } else {
    for (let s = 0; s < len; s++) for (let w = 0; w < wid; w++) {
      const beam = (w % 12) < 6;
      t.px(s, w, clampI(W, beam ? (w % 12 === 0 ? 4 : 3) : 1));
    }
    for (const s of [3, len - 5]) for (let w = 0; w < wid; w++) { t.px(s, w, IR[2]); t.px(s + 1, w, IR[1]); }
  }
  return t;
}
function pillar(img, x, y, w, hgt, dmg, stump) {
  // top (lit), then the south face below it
  img.rect(x, y - hgt - w * 0.6, x + w, y - hgt, (px, py) => clampI(S, py === Math.round(y - hgt - w * 0.6) ? 9 : px === x ? 8 : px === x + w - 1 ? 4 : 7));
  ashlar(img, () => true, x, y - hgt, x + w, y + 2, { base: 4, ch: 6, minW: 6, maxW: 10, seed: 70 + x, yo: y - hgt });
  if (stump) return;                                    // a footing still going up
  // the iron sheave the chain runs over
  img.rect(x + (w >> 1) - 2, y - hgt - 3, x + (w >> 1) + 2, y - hgt + 1, IR[2]);
  img.px(x + (w >> 1) - 1, y - hgt - 2, IR[4]);
  if (dmg === 2) { img.rect(x + w - 4, y - hgt - 7, x + w, y - hgt + 4, [0, 0, 0, 0]); for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) img.clear(x + w - 4 + k, y - hgt - 7 + j); }
}
function l3h(o = {}) {
  const img = H_CANVAS(), st = o.stage == null ? 3 : o.stage, dmg = o.dmg || 0, lift = o.lift || 0;
  const hx0 = 10, hx1 = 118, mid = 64, d0 = H.deck0, d1 = H.deck1, wl = H.water, top = 78;
  // the stone abutments and their wing walls, a square opening under the leaves
  const footY = (x) => x < 0 ? wl + Math.round(x * (wl - top - 10) / 44) : x > 128 ? wl - Math.round((x - 128) * (wl - top - 10) / 44) : wl;
  const abut = (x, y) => (x < hx0 || x >= hx1) && x >= H.west && x < H.east && y >= top && y < footY(x);
  if (st < 3) img.over(l2h({ stage: 3 }));
  if (st >= 2 || st < 3) ashlar(img, abut, H.west, top, H.east, wl, { base: 4, seed: 23, yo: top });
  for (let x = H.west; x < H.east; x++) {
    const fy = footY(x);
    for (let y = fy - 7; y < fy; y++) if (abut(x, y)) img.px(x, y, mix(img.get(x, y), hash(x, y, 5) < 0.35 ? MOSS[1] : hex('#2c3a2c'), y > fy - 3 ? 0.6 : 0.35));
  }
  if (st >= 2) {
    // the open bay under the deck: the water in the shade of the leaves
    img.rect(hx0, top, hx1, wl, [0, 0, 0, 0]);
    for (let y = top; y < wl; y++) for (let x = hx0; x < hx1; x++) img.clear(x, y);
    shade(img, hx0, top, hx1, wl, (x, y) => lift >= 3 ? 0.3 - (y - top) / (wl - top) * 0.25 : 0.75 - (y - top) / (wl - top) * 0.45);
    // the abutments' inner faces, seen across the bay
    for (const [a, b] of [[hx0, hx0 + 4], [hx1 - 4, hx1]]) ashlar(img, () => true, a, top, b, wl, { base: 2, ch: 8, minW: 4, maxW: 6, seed: 24 + a, yo: top });
  }
  // the approaches: paved, between parapets, on the abutments
  if (st >= 2) {
    setts(img, H.west + 4, d0, hx0, d1, { along: 'y', seed: 33 });
    setts(img, hx1, d0, H.east - 4, d1, { along: 'y', seed: 34 });
    for (const [a, b] of [[H.west, hx0 - 2], [hx1 + 2, H.east]]) for (const y0 of [d0 - 10, d1 - 2]) {
      for (let x = a; x < b; x++) for (let y = y0; y < y0 + 8; y++) {
        const by = y - y0, bx = (x + 400) % 12;
        img.px(x, y, clampI(S, by === 0 ? 9 : by === 7 ? 4 : bx === 11 ? 3 : by < 3 ? 8 : 6));
      }
    }
  }
  // the four pillars at the hinges
  const pills = [];
  for (const px of [hx0 - 14, hx1 + 2]) for (const py of [d0 - 2, d1 + 6]) pills.push([px, py]);
  // the leaves: down at lift 0, turned up about their hinges at lift 1..5
  const ang = [0, 18, 36, 54, 72, 82][lift] * Math.PI / 180;
  const L = mid - hx0, Wd = d1 - d0;
  const drawLeaf = (hinge, dir) => {
    const topT = leafTex(L, Wd, true, dmg, dir > 0 ? 91 : 92), c = Math.cos(ang), sn = Math.sin(ang);
    // screen (X, Y) ← leaf (s, w): X = hinge + dir·s·c, Y = d0 + w − s·sn
    const thick = 4;
    for (let Y = d0 - Math.ceil(L * sn) - 2; Y < d1 + thick + 2; Y++) for (let s = 0; s < L; s++) {
      const X = Math.round(hinge + dir * (s + 0.5) * c);
      const w = Y - d0 + Math.round((s + 0.5) * sn);
      if (w >= 0 && w < Wd) { const col = topT.get(s, w); if (col[3]) img.px(X, Y, ang > 1.2 ? mix(col, W[1], 0.25) : col); }
      else if (w >= Wd && w < Wd + thick) img.px(X, Y, clampI(W, w === Wd ? 5 : 2));   // the leaf's south edge
    }
  };
  if (st >= 2 && !o.noLeaves) { drawLeaf(hx0, 1); drawLeaf(hx1, -1); }
  // the deck's south edge beam under the lowered leaves
  if (lift === 0 && st >= 2 && !o.noLeaves) for (let x = hx0; x < hx1; x++) for (let y = d1; y < d1 + 8; y++) {
    if (dmg === 2 && x > 56 && x < 74) continue;
    img.px(x, y, clampI(W, y === d1 ? 6 : y === d1 + 7 ? 1 : (x % 16 < 2) ? 2 : 4));
    if ((x - hx0) % 16 === 8 && y > d1 + 1 && y < d1 + 6) img.px(x, y, IR[3]);
  }
  for (const [px, py] of pills) pillar(img, px, py, 12, st === 0 ? 4 : py < 40 ? 24 : 16, dmg, st === 0);
  // the chains: from each pillar's sheave to the tip of its leaf
  if (st >= 3 && !o.noLeaves) {
    const c = Math.cos(ang), sn = Math.sin(ang);
    for (const [px, py] of pills) {
      const left = px < mid, hinge = left ? hx0 : hx1, dir = left ? 1 : -1;
      const tipX = Math.round(hinge + dir * (L - 2) * c);
      const tipY = (py < 40 ? d0 + 2 : d1 - 2) - Math.round((L - 2) * sn);
      chain(img, px + 6, py - (py < 40 ? 24 : 16) - 2, tipX, tipY);
    }
  }
  if (st < 2) {   // scaffolding round the pillars going up
    for (const [px, py] of pills) { img.line(px - 3, py + 8, px - 3, py - 24, W[3]); img.line(px + 13, py + 8, px + 13, py - 24, W[3]); img.line(px - 3, py - 10, px + 13, py - 10, W[5]); }
  }
  if (dmg) scorch(img, dmg, 'h', 3);
  img.outline(STONE_INK);
  return img;
}
function l3v(o = {}) {
  const img = V_CANVAS(), st = o.stage == null ? 3 : o.stage, dmg = o.dmg || 0, lift = o.lift || 0;
  const hy0 = 12, hy1 = 116, mid = 64, x0 = V.deck0, x1 = V.deck1;
  if (st < 3) img.over(l2v({ stage: 3 }));
  // stone abutments on both banks with cutwaters, paved, with parapets
  const cut = (cyc, up) => {
    const pts = up ? [[x0 - 8, cyc - 8], [x0 - 22, cyc - 2], [x0 - 22, cyc + 6], [x1 + 22, cyc + 6], [x1 + 22, cyc - 2], [x1 + 8, cyc - 8]]
      : [[x0 - 8, cyc + 8], [x0 - 22, cyc + 2], [x0 - 22, cyc - 6], [x1 + 22, cyc - 6], [x1 + 22, cyc + 2], [x1 + 8, cyc + 8]];
    img.poly(pts, (x, y) => clampI(S, (y + 100) % 6 === 5 ? 3 : 6 + (Math.floor((x + 200) / 9) % 2)));
  };
  if (st >= 2) {
    // the open water between the abutments (the old arch's paving is gone)
    for (let y = hy0; y < hy1; y++) for (let x = x0 - 10; x < x1 + 10; x++) img.clear(x, y);
    cut(hy0 - 2, true); cut(hy1 + 2, false);
    if (lift < 3) shade(img, x1 + 6, hy0, x1 + 18, hy1, (x) => 0.9 - (x - x1 - 6) * 0.06);
    for (const [a, b] of [[V.north + 2, hy0], [hy1, V.south - 2]]) setts(img, x0, a, x1, b, { along: 'x', seed: 35 + a });
    for (const px of [x0 - 8, x1]) for (const [a, b] of [[V.north, hy0 - 2], [hy1 + 2, V.south]]) {
      for (let y = a; y < b; y++) for (let k = 0; k < 8; k++) {
        const by = (y + 400) % 12;
        img.px(px + k, y, clampI(S, k === 0 ? 8 : k === 7 ? 3 : by === 11 ? 3 : 6));
      }
    }
  }
  // ONE leaf, hinged at the north abutment, its free end resting on the south
  // one: a castle drawbridge seen from the south. A point s along it at height
  // z = s·sin is drawn at Y = hinge + s·cos − s·sin, so it shortens as it
  // rises, turns edge-on at 45° and then stands up tall above its hinge,
  // its boards still facing the camera — and the whole channel is open
  const ang = [0, 18, 36, 54, 72, 82][lift] * Math.PI / 180, c = Math.cos(ang), sn = Math.sin(ang);
  const L = hy1 - hy0, Wd = x1 - x0;
  const leafY = (s) => hy0 + s * c - s * sn;
  if (st >= 2 && !o.noLeaves) {
    const topT = leafTexV(L, Wd, true, dmg, 93);
    // its south edge (the leaf's thickness) shows while it lies low
    for (let s = L - 1; s >= 0; s--) {
      const ya = leafY(s), yb = leafY(s + 1);
      const lo = Math.round(Math.min(ya, yb)), hi = Math.max(Math.round(Math.max(ya, yb)), lo + 1);
      for (let Y = lo; Y < hi; Y++) for (let w = 0; w < Wd; w++) {
        const col = topT.get(w, s); if (col[3]) img.px(x0 + w, Y, ang > 1.1 ? mix(col, W[1], 0.18) : col);
      }
    }
    // the leaf's edge: under its tip while it lies down, along its foot once it stands
    const tipY = Math.round(leafY(L));
    for (let w = 0; w < Wd; w++) for (let k = 0; k < 4; k++) {
      const Y = (c - sn) >= 0 ? tipY + k : Math.round(hy0) + k;
      if ((c - sn) >= 0 && ang > 0.01) img.px(x0 + w, Y, clampI(W, k === 0 ? 5 : 2));
    }
  }
  // four stone pillars: the two at the hinge carry the chains
  const pills = [];
  for (const px of [x0 - 16, x1 + 4]) for (const py of [hy0 - 2, hy1 + 10]) pills.push([px, py]);
  for (const [px, py] of pills) pillar(img, px, py, 12, st === 0 ? 4 : py < 64 ? 22 : 12, dmg, st === 0);
  if (st >= 3 && !o.noLeaves) for (const [px, py] of pills) {
    if (py > 64) continue;
    const tipY = Math.round(leafY(L - 3)), tipX = px < 64 ? x0 + 3 : x1 - 4;
    chain(img, px + 6, py - 22 - 2, tipX, tipY);
  }
  if (st < 2) for (const [px, py] of pills) { img.line(px - 3, py + 6, px - 3, py - 22, W[3]); img.line(px + 15, py + 6, px + 15, py - 22, W[3]); img.line(px - 3, py - 8, px + 15, py - 8, W[5]); }
  if (dmg) scorch(img, dmg, 'v', 3);
  img.outline(STONE_INK);
  return img;
}
// a leaf of a N-S drawbridge: (w across, s along) → boards running E-W
function leafTexV(len, wid, top, dmg, seed) {
  const t = new Img(wid, len);
  if (top) {
    boards(t, 0, 0, wid, len, { along: 'x', w: 7, seed, nails: true,
      skip: (k) => dmg && hash(k, 77, seed) < (dmg === 1 ? 0.1 : 0.25) && k > 1,
      burn: (k) => dmg === 2 && hash(k, 78, seed) < 0.3 });
    for (const w of [5, wid - 7]) for (let s = 0; s < len; s++) { if (!t.alpha(w, s)) continue; t.px(w, s, IR[2]); t.px(w + 1, s, IR[1]); if (s % 9 === 4) t.px(w, s, IR[4]); }
  } else {
    for (let s = 0; s < len; s++) for (let w = 0; w < wid; w++) {
      const beam = (w % 12) < 6;
      t.px(w, s, clampI(W, beam ? (w % 12 === 0 ? 4 : 3) : 1));
    }
    for (const s of [3, len - 5]) for (let w = 0; w < wid; w++) { t.px(w, s, IR[2]); t.px(w, s + 1, IR[1]); }
  }
  return t;
}

/* ---- DAMAGE: soot, cracks and chips laid over what stands ---- */
function scorch(img, dmg, dir, lv) {
  const n = dmg === 1 ? 26 : 60;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(hash(i, 1, 400 + lv) * img.w) - img.ox, y = Math.floor(hash(i, 2, 400 + lv) * img.h) - img.oy;
    const r = 2 + Math.floor(hash(i, 3, 400 + lv) * (dmg === 1 ? 4 : 7));
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r || !img.alpha(x + dx, y + dy)) continue;
      if (hash(x + dx, y + dy, 9) < 0.35) continue;
      const c = img.get(x + dx, y + dy);
      img.px(x + dx, y + dy, mix(c, hex('#1c140e'), 0.45));
    }
  }
  // cracks through the stone
  if (lv >= 2) for (let i = 0; i < (dmg === 1 ? 4 : 9); i++) {
    let x = Math.floor(hash(i, 5, 500 + lv) * img.w) - img.ox, y = Math.floor(hash(i, 6, 500 + lv) * img.h) - img.oy;
    for (let k = 0; k < 14; k++) {
      if (img.alpha(x, y)) img.px(x, y, S[1]);
      x += hash(i, k, 7) < 0.5 ? 1 : -1; y += 1;
    }
  }
}

/* ====================== WRITE ====================== */
const MAKE = { 1: { h: l1h, v: l1v }, 2: { h: l2h, v: l2v }, 3: { h: l3h, v: l3v } };
export function bridgeArt(lv, dir, o) { return MAKE[lv][dir](o); }

if (import.meta.url === 'file://' + process.argv[1]) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const lv of [1, 2, 3]) for (const dir of ['h', 'v']) {
    const base = path.join(OUT, `bridge-l${lv}-${dir}`);
    bridgeArt(lv, dir, {}).png(base + '.png');
    for (const s of [0, 1, 2]) bridgeArt(lv, dir, { stage: s }).png(base + `-b${s + 1}.png`);
    for (const d of [1, 2]) bridgeArt(lv, dir, { dmg: d }).png(base + `-d${d}.png`);
    if (lv === 3) bridgeArt(3, dir, { noLeaves: true }).png(base + '-piers.png');
    if (lv === 3) sheet([0, 1, 2].map(d => [0, 1, 2, 3, 4, 5].map(l => bridgeArt(3, dir, { dmg: d, lift: l })))).png(base + '-lift.png');
  }
  console.log('bridge art written to', OUT);
}
