"use strict";
/* THE CARD SYSTEM — RIVAL AND SKY — what a card learns, reveals or sends
   against the rival: Scout's Fire, Pathfinder's Map, Spy in the Hall,
   Barbarian Pact, The Swallowed Sun, Kraken's Call (tests/deck-rival.mjs).
   The contract every entry keeps is in js/deckfx.js (the engine) and
   js/deck.js (Deck.play, the one door); a card's own moment in the world is
   its `show` (R.startCardShow, js/render.js), and a running card's look is
   its drawLive.

   THE CARD-LIT MAP. Three of these cards put ground on the player's map that
   nobody of theirs has walked: Scout's Fire (a ring of land, watched for
   three days), Pathfinder's Map (every tile) and Spy in the Hall (the
   footprints of the rival's buildings). Filling S.map.explored alone would
   lie in three places at once — the exploration score would count a card's
   chart as the tribe's travels (ruling 6), Bld.foreignHome would refuse the
   ground round a hall the player has never seen (a hint about where it is),
   and every strike aimed at "explored ground" could be blind-aimed at it. So
   each tile a card charts is ALSO marked card-lit (S.deck.lit, a packed
   bitset, base64 — ~700 characters on the biggest map), and REAL sight
   clears the mark (G.updateVisibility calls Deck.eyesClear with what the
   tribe's own buildings and people see, before any card's watch is lit).
   Deck.eyesAt is "ground the player's own eyes have seen" — explored and not
   card-lit, or in sight right now — and the strike gate, foreignHome and the
   score all ask it. S.map.seenTerrain is never synced by a card (it would
   draw the rival's felled woods and quarries — their town — onto the map),
   and the charting never touches the board's rim (MapGen.onBoard, never
   inB: G.reveal's rim leak stays out of it).

   THE REST, card by card, is told above each entry. Everything here is
   wrapped in one function so no name of this file ever collides with a
   sibling effect file's (classic scripts share one global scope). */
(function () {
  /* ---------------- the house's small tools ---------------- */
  const snap = v => Math.round(v / 2) * 2;                      // the 2px grid
  const snapTo = (v, c) => Math.round(v / c) * c;              // a coarser grid (the sky's big pixels)
  const hash = n => {
    let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  };
  const rnd = (a, b) => hash(Math.imul(a | 0, 73856093) ^ Math.imul((b | 0) + 1, 19349663)) / 4294967296;
  const qa = (a, n) => Math.max(0, Math.min(1, Math.round(a * (n || 4)) / (n || 4)));   // a hard alpha step
  const c01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const ease = p => { p = c01(p); return 1 - (1 - p) * (1 - p) * (1 - p); };
  const view = pad => { const v = R.viewTiles(); return { x0: v.x0 - pad, y0: v.y0 - pad, x1: v.x1 + pad, y1: v.y1 + pad }; };
  const inView = (v, x, y) => x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1;
  const sfx = k => { try { if (typeof Sound !== 'undefined' && Sound.play) Sound.play(k); } catch (e) {} };
  const playing = () => window.Screens && Screens.current === 'playing';
  // a tile disc of radius r about (cx, cy), on the board only
  const disc = (cx, cy, r) => {
    const out = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + r) continue;
      const x = cx + dx, y = cy + dy;
      if (MapGen.onBoard(x, y)) out.push(MapGen.idx(x, y));
    }
    return out;
  };
  const FIRE = () => ART.PALETTE.fire;   // ['#a33f1c', '#e88a3a', '#f2c14a', '#ffe9a0']

  /* THE ACTS' EFFECTS ARE DRAWN AT THE DEVICE'S OWN RESOLUTION (operator
     ruling, 2026-10-27: "can you improve the quality of the map special
     effects… the rays are pixelated again… higher pixel count"). The world's
     ART stays pixel art — a building, a soldier, the hide's charcoal map, the
     seal cut from the card's own painting, the war banner, a hearth's stones
     — but every LIGHT these acts throw (fire, sparks, rings, rays, the sun,
     the moon's shadow, a vignette), every mark (an X, a bracket, an eye, a
     thread), and the water they churn (foam, spray) is a smooth antialiased
     path at FRACTIONAL coordinates — through the shared helpers (R.fxGlow /
     fxRing / fxRays / fxSpark / fxDot / fxLight, js/render.js; R.fxFlame /
     fxFoam / fxDrop / fxPuff / fxChunk, js/beasts.js), whose hue pass keeps
     a warm light gold and never the meadow's lime — never a 2px cell, a
     stepped dither or a small canvas blown up nearest-neighbour. Every one
     is GUARDED ON THE METHOD IT CALLS (a cached older render.js / beasts.js
     beside a fresh copy of this file stands the effect down, never throws). */
  const fxCall = (name, ...a) => { if (window.R && typeof R[name] === 'function') R[name](...a); };
  // a tongue of flame (R.fxFlame): `h` and `w` in world px, `a` its strength
  const flame = (g, x, y, h, w, t, seed, a) => { if (h >= 1) fxCall('fxFlame', g, x, y, h, w, t, seed, a == null ? 1 : a); };
  // One little hearth for both signal fires. The front stones sit lower than
  // the rear course. Lit faces point inward at the crossed oak kindling.
  let hearth;
  function fireBed(g, x, y) {
    if (!hearth) {
      hearth = Object.assign(document.createElement('canvas'), { width: 68, height: 34 });
      const q = hearth.getContext('2d'), image = q.createImageData(68, 34);
      const run = (x, y, w, h, color) => {
        const c = parseInt(color.slice(1, 7), 16), alpha = color.length === 9 ? parseInt(color.slice(7), 16) : 255;
        for (let v = y; v < y + h; v++) for (let u = x; u < x + w; u++) {
          const i = (v * 68 + u) * 4;
          image.data[i] = c >> 16; image.data[i + 1] = c >> 8 & 255;
          image.data[i + 2] = c & 255; image.data[i + 3] = alpha;
        }
      };
      const oval = (x, y, w, h, fill) => {
        for (let j = -h; j <= h; j++) {
          const r = Math.round(w * Math.sqrt(1 - (j / h) ** 2));
          run(x - r, y + j, r * 2 + 1, 1, fill);
        }
      };
      oval(34, 19, 32, 14, '#2215208c');
      oval(34, 17, 29, 12, '#372327');
      oval(34, 16, 20, 8, '#9d3920');
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, u = Math.round(34 + 25 * Math.cos(a)), v = Math.round(17 + 10 * Math.sin(a));
        oval(u, v, 7, 5, '#33212a');
        oval(u, v - 1, 6, 4, '#79645d');
        oval(u - 1, v - 2, 5, 2, '#ad9075');
        oval(u + Math.round(Math.cos(a) * -3), v - 2, 3, 1, '#fac677');
      }
      for (const d of [-1, 1]) {
        for (let j = -16; j <= 16; j++) {
          const u = 34 + j, v = 14 + Math.round(d * j * 0.4);
          run(u, v - 3, 1, 9, '#391c19');
          run(u, v - 2, 1, 5, '#8c4124');
          run(u, v - 2, 1, 1, '#e79241');
        }
        oval(34 + d * 16, 21, 4, 4, '#391c19');
        oval(34 + d * 16, 20, 3, 3, '#e6a453');
        oval(34 + d * 16, 20, 2, 1, '#984620');
      }
      q.putImageData(image, 0, 0);
    }
    g.drawImage(hearth, x - 17, y - 8, 34, 17);
  }
  // a war red, the pact's drum's own light
  const WAR_RED = { hue: '#c0301c', faint: '#a02816', ramp: ['#8e1c12', '#c8402a', '#f07a4a', '#ffc49a'], hot: '#ffe6d6' };
  // a rgba() string for a colour at an alpha
  const rgba = (rgb, a) => 'rgba(' + rgb + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')';
  // a mark's stroke: an ink edge under a coloured line, both in world px at the device's own resolution
  const inked = (g, path, col, w, ink, iw) => {
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    path(); g.strokeStyle = ink || '#1b1410'; g.lineWidth = w + (iw == null ? 2 : iw); g.stroke();
    path(); g.strokeStyle = col; g.lineWidth = w; g.stroke();
    g.restore();
  };

  /* ================= A BORROWED VIEW =================
     Kraken's Call and Spy in the Hall take the camera for their act, frame
     what they show, and HAND IT BACK to the zoom and the place the player
     had (the spy's flight used to leave the view in the rival's town for
     good; the kraken's in-world beat sat under the minimap). `aim` frames a
     world point at a height `fy` of the OPEN band — under the minimap when
     it is open, above the bottom bar — at zoom `z`; `home` glides back.
     Ticked every frame OUTSIDE R.draw (by dragonfire.cam, the one call
     DeckUI.frame makes into the acts' cameras) — a camera moved inside the
     draw is put back off by the frame's shake. A touch or the wheel gives
     the camera back on the spot and nothing yanks it after; reduced motion
     borrows nothing. Render state only, never in S. */
  Deck.view = {
    s: null,
    calm() { return !!(window.DeckUI && DeckUI._calm && DeckUI._calm()); },
    /* `home` (optional): where the player HAD the view, when the play's own
       flight already moved it (DeckUI._dest brings an off-screen focus on
       screen before the card flies — the spy's town) */
    take(id, home) {
      if (this.calm() || !window.R || !R.cam || !R.viewW) return false;
      if (this.s && this.s.map === S.map) { this.s.id = id; this.s.back = false; this.s.homeAt = 0; }
      else this.s = { id, map: S.map, home: home ? { x: home.x, y: home.y, z: home.z } : { x: R.cam.x, y: R.cam.y, z: R.cam.z }, to: null, back: false, homeAt: 0 };
      if (!this._armed) {
        this._armed = true;
        const give = () => { this.s = null; };
        const cv = (window.R && R.cv) || document.getElementById('c');
        if (cv) { cv.addEventListener('pointerdown', give, { passive: true }); cv.addEventListener('wheel', give, { passive: true }); }
      }
      return true;
    },
    holds(id) { return !!(this.s && this.s.id === id && this.s.map === S.map); },
    /* `dodge` (tiles): what is framed stands this far up from the point — a
       beast's head over its waterline. Where the world's edge pins the view
       so that it would sit under the minimap (a sea along the board's top),
       the view slides across to put it in the open column beside the map. */
    aim(id, x, y, z, fy, dodge, rate) {
      if (!this.holds(id)) return;
      this.s.to = { x, y, z: z || R.cam.z, fy: fy == null ? 0.5 : fy, dodge: dodge || 0, rate: rate || 4.5 };
      this.s.back = false; this.s.homeAt = 0;
    },
    // back where the player had it, `ms` from now
    home(id, ms) { if (this.holds(id)) this.s.homeAt = performance.now() + (ms || 0); },
    // the zoom an act frames a beast at: ~`art` px of it filling `fill` of the screen's width
    zoomFor(art, fill) {
      return Math.min(R.ZOOM_MAX || 3.5, Math.max(R.minZoom ? R.minZoom() : 0.5, 1.3, Math.min(2.4, fill * R.viewW() / art)));
    },
    _band: null,
    band() {
      const now = performance.now(), b = this._band;
      if (b && now - b.at < 500) return b;
      let top = R.topReserve || 0, mapL = R.viewW(), mapB = 0;
      const mw = document.getElementById('miniWrap'), cv = R.cv && R.cv.getBoundingClientRect ? R.cv.getBoundingClientRect() : { top: 0, left: 0 };
      if (mw && mw.offsetHeight) {
        const r = mw.getBoundingClientRect();
        if (r.height > 0) { top = Math.max(top, r.bottom - cv.top + 6); mapL = r.left - (cv.left || 0) - 6; mapB = r.bottom - cv.top + 6; }
      }
      const bot = R.viewH() - (R.bottomReserve || 0);
      return (this._band = { at: now, top, bot: Math.max(top + 120, bot), mapL, mapB });
    },
    tick(dt) {
      const s = this.s;
      if (!s) return;
      if (s.map !== S.map || !window.R || !R.cam) { this.s = null; return; }
      if (s.homeAt && performance.now() >= s.homeAt) { s.back = true; s.homeAt = 0; }
      let want = null;
      if (s.back) want = s.home;
      else if (s.to) {
        const TL = CFG.TILE, z = s.to.z, B = this.band();
        want = { z, x: s.to.x * TL - R.viewW() / z / 2, y: s.to.y * TL - (B.top + (B.bot - B.top) * s.to.fy) / z };
        if (s.to.dodge && B.mapB > 0) {
          // where the world's edge will really let the view sit
          const keep = { x: R.cam.x, y: R.cam.y, z: R.cam.z };
          Object.assign(R.cam, want); if (R.clampCam) R.clampCam();
          const cy = R.cam.y;
          Object.assign(R.cam, keep);
          if (((s.to.y - s.to.dodge) * TL - cy) * z < B.mapB) want.x = s.to.x * TL - Math.max(60, B.mapL) / 2 / z;
        }
      }
      if (!want) return;
      const f = 1 - Math.exp(-Math.min(0.1, dt || 0) * (!s.back && s.to && s.to.rate || 4.5));
      R.cam.z += (want.z - R.cam.z) * f;
      R.cam.x += (want.x - R.cam.x) * f;
      R.cam.y += (want.y - R.cam.y) * f;
      if (R.clampCam) R.clampCam();
      if (s.back && Math.abs(R.cam.z - want.z) < 0.002 && Math.abs(R.cam.x - want.x) < 0.6 && Math.abs(R.cam.y - want.y) < 0.6) {
        R.cam.z = want.z; R.cam.x = want.x; R.cam.y = want.y;
        this.s = null;
      }
    },
  };

  /* ================= THE CARD-LIT MAP ================= */
  Object.assign(Deck, {
    EYES_WHY: 'Choose ground your own people have seen — a card’s map is not their eyes.',
    _litC: null,
    /* the mask, decoded once per value of S.deck.lit (Uint8Array, 1 = a card
       charted it and the tribe has not seen it since) — null when nothing is */
    litMask() {
      const run = typeof S !== 'undefined' && S && S.deck;
      const src = run && run.lit;
      if (!src) return null;
      const N = CFG.W * CFG.H, c = this._litC;
      if (c && c.src === src && c.N === N) return c.n ? c.arr : null;
      const arr = new Uint8Array(N);
      let n = 0, bin = '';
      try { bin = atob(src); } catch (e) { bin = ''; }
      for (let i = 0; i < N; i++) if ((bin.charCodeAt(i >> 3) || 0) & (1 << (i & 7))) { arr[i] = 1; n++; }
      this._litC = { src, N, arr, n };
      return n ? arr : null;
    },
    _litPut(arr) {
      const N = arr.length, bytes = new Uint8Array((N + 7) >> 3);
      let n = 0;
      for (let i = 0; i < N; i++) if (arr[i]) { bytes[i >> 3] |= 1 << (i & 7); n++; }
      let src = '';
      if (n) { let bin = ''; for (let k = 0; k < bytes.length; k++) bin += String.fromCharCode(bytes[k]); src = btoa(bin); }
      this.run().lit = src;
      this._litC = { src, N, arr, n };
    },
    litAt(x, y) { const m = this.litMask(); return !!(m && MapGen.inB(x, y) && m[MapGen.idx(x, y)]); },
    litCount() { const m = this.litMask(); return m ? this._litC.n : 0; },
    /* A CARD CHARTS these tiles: each one not yet explored is explored AND
       card-lit. Returns the tiles it charted (the fog that rolls back).
       An unfound RELIC's footprint is never charted unless the card says
       so (`relic`: Scout's Fire, whose ring finds a relic legitimately):
       charting it would FIND it (Relics.checkDiscovery reads explored), and
       finding one draws the run's RNG — the kraken's watch or a spy's mark
       must never dig up treasure as a side effect. */
    light(idxs, relic) {
      const ex = S.map.explored, N = CFG.W * CFG.H, W = CFG.W;
      /* a map hides one relic or two (S.relic, and a big map's small
         S.relic2); `relic` true charts them all, 'small' all but the main
         one (Pathfinder's Map marks that one and finds the small one itself) */
      const hid = relic === true ? [] : [S.relic, relic === 'small' ? null : S.relic2].filter(r => r && !r.found);
      const keep = hid.length
        ? i => { const x = i % W, y = (i / W) | 0; return hid.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h); }
        : null;
      const arr = this.litMask() || new Uint8Array(N);
      const fresh = [];
      for (const i of idxs) { if (ex[i] || (keep && keep(i))) continue; ex[i] = 1; arr[i] = 1; fresh.push(i); }
      if (fresh.length) { this._litPut(arr); if (window.R) R.fogDirty = true; }
      return fresh;
    },
    /* REAL SIGHT CLEARS THE MARK (G.updateVisibility, with the tiles the
       tribe's own buildings and people see this pass). Also retires the
       relic's map mark once the relic is dug up. */
    eyesClear(vis) {
      const run = S.deck;
      if (run && run.relicMark && (!S.relic || S.relic.found)) run.relicMark = false;
      const m = this.litMask();
      if (!m) return;
      let ch = false;
      for (let i = 0; i < m.length; i++) if (m[i] && vis[i]) { m[i] = 0; ch = true; }
      if (ch) this._litPut(m);
    },
    // ground the player's OWN people have seen: explored and not card-lit — or
    // card-lit but in sight right now. With no card ever played: explored.
    eyesAt(x, y) {
      if (!MapGen.inB(x, y)) return false;
      const i = MapGen.idx(x, y);
      if (!S.map.explored[i]) return false;
      const m = this.litMask();
      if (!m || !m[i]) return true;
      return !!(G.vis && G.vis[i]);
    },
    /* does the player KNOW this hall stands here (Bld.foreignHome)? Their
       eyes on its tile, or its ghost in their memory (a spy put it there, or
       a watch fire saw it). With nothing card-lit it is exactly the old read. */
    eyesKnow(b) {
      const i = MapGen.idx(b.x, b.y);
      if (!this.litMask()) return !!(S.map.explored && S.map.explored[i]);
      if (this.eyesAt(b.x, b.y)) return true;
      const sb = S.map.seenB && S.map.seenB[i];
      return !!(sb && sb.key === b.key && sb.owner === b.owner);
    },
    /* ON THE MAP BUT NEVER SEEN: a card charted it, and nobody of the
       player's has looked at it since (and nobody is looking now). The land
       there is drawn from the memory of the world as it was made; what
       STANDS there is not the player's to know — so placement refuses it
       (Bld.canPlace, the placement grid, the wall and trench ghosts) and the
       live layers that gate on explored ground (bridges, ash, corpses, the
       burning wood — R.rememberedAt) draw nothing over it. False everywhere
       with no card ever played. */
    blindIdx(i) {
      const m = this.litMask();
      return !!(m && m[i] && !(G.vis && G.vis[i]));
    },
    blindAt(x, y) { return MapGen.inB(x, y) && this.blindIdx(MapGen.idx(x, y)); },
    /* THE WORLD TELLS THEM (G.reveal — a finished building's view opening, a
       starfall seen across the valley, the buried hoard's map corner): that
       ground is the tribe's own knowledge, as it always was, so a card's
       mark under it is lifted — it scores as exploration again and its live
       layers draw. */
    eyesGive(idxs) {
      const m = this.litMask();
      if (!m) return;
      let ch = false;
      for (const i of idxs) if (m[i]) { m[i] = 0; ch = true; }
      if (ch) this._litPut(m);
    },
    EYES_BUILD: 'Your people have not seen this ground — a card’s map is not their eyes.',

    /* the rival's people, seen through a spy in their hall */
    spySees(u) { return u.owner === 'A' && !!this.timed('spy_hall'); },
    /* the card's sun, dark over the rival alone */
    sunOver(owner) { return owner === 'A' && !!this.timed('swallowed_sun'); },
    /* BARBARIAN PACT: Combat.maybeWave asks, and tells us when a band turns */
    pactPending() {
      const c = typeof S !== 'undefined' && S && S.deck && S.deck.charges;
      return !!(c && c.pact > 0);
    },
    /* a band due while the wilds are sparing a beaten rival WAITS — for at
       most PACT_WAIT days past its day (Combat.maybeWave); after that the
       wave runs its ordinary course and the charge is kept */
    PACT_WAIT: 10,
    PACT_WAITED: '🥁 The rival lies beaten and the wilds spare it — the pact’s bands wait for it to stand again, and this one goes its own way.',
    pactHold(overdue) { return overdue < this.PACT_WAIT; },
    // a band the pact bought found no road to the rival: one of the three, spent
    pactLost() {
      const c = this.run().charges;
      c.pact = Math.max(0, (c.pact || 0) - 1);
      const left = c.pact;
      G.log('🥁 A war band the pact bought found no road to the rival and scattered into the wilds' +
        (left ? ' — ' + left + ' more to come.' : ' — the last the pact bought.'), 'note', 6400);
    },
    pactTurned(tribe, n) {
      const c = this.run().charges;
      c.pact = Math.max(0, (c.pact || 0) - 1);
      const left = c.pact;
      G.log('🥁 The pact holds: a war band of ' + G.tribeName(tribe) + ' (' + n + ') turns on the rival' +
        (left ? ' — ' + left + ' more to come.' : ' — the last the pact bought.'), 'note', 6400);
      /* the band itself — the souls just raised for it, at the end of the
         roll (a longboat's crew rides in its hull: the hull is the band) —
         for its banner and its ping (render state on the show) */
      const ids = [];
      for (let i = S.units.length - 1; i >= 0 && ids.length < Math.max(1, n | 0); i--) {
        const u = S.units[i];
        if (u.owner !== 'R' || u.hostileTo !== 'A') break;
        ids.push(u.id);
      }
      if (window.R && R.startCardShow && playing()) R.startCardShow('barbarian_pact', { turn: true, ms: this.FX.barbarian_pact.TURN_S * 1000, ids });
      sfx('cardDrum');
    },

    /* ---------------- THE KRAKEN'S ACT (sim time, G.frame) ----------------
       ONE WHOLE BEAST TO A CLUSTER (CFG.KRAKEN's beats, the world kraken's
       own): every act of a cluster shares its body's spot (bx, by) and its
       clock, so the beast rises, strikes and takes every hull of the cluster
       on the one slam, then looms and sinks. An act whose hull is gone, or off
       the open sea, before the deep reaches it is done; the beast rises
       whatever is left of its cluster, and a shore with no ship on it still
       sees it rise (an act with no hull). */
    krakenTick(dt) {
      const K = S.deck && S.deck.kraken, fx = this.FX.krakens_call, C = CFG.KRAKEN;
      if (!K || !fx) { if (S.deck) S.deck.kraken = null; return; }
      K.t += dt;
      for (const a of K.acts) {
        if (a.phase === 'done') continue;
        if (a.bx == null) {                    // an act from before the whole beast rose (an older save)
          const b = G.krakenBodyAt(a.x, a.y); a.bx = b.x; a.by = b.y;
          if (a.phase === 'thrash' || a.phase === 'sink') a.slammed = true;
        }
        if (a.phase === 'wait') {
          if (K.t < a.at) continue;
          if (a.id) {
            const boat = Units.get(a.id);
            // gone, or slipped off the open sea, before the deep reached it
            if (!boat || boat.hp <= 0 || !G.openWaterAt(boat.x | 0, boat.y | 0)) { a.phase = 'done'; continue; }
            a.x = boat.x; a.y = boat.y;
            boat.path = null; boat.task = null;   // HELD for the rise, as the world's kraken holds its boats
          }
          a.phase = 'rise'; a.t = 0;
          this.light(disc(a.bx | 0, a.by | 0, fx.SIGHT));
          continue;
        }
        a.t += dt;
        const boat = a.id ? Units.get(a.id) : null;
        if (a.phase === 'rise') {
          if (boat) { boat.path = null; a.x = boat.x; a.y = boat.y; }
          if (a.t > C.rise) { a.phase = 'strike'; a.t = 0; }
        } else if (a.phase === 'strike') {
          if (!a.slammed && boat) boat.path = null;
          if (!a.slammed && a.t >= C.slam) {
            a.slammed = true;
            if (boat && boat.hp > 0) {
              boat.krakenTaken = true;
              Units.damage(boat, 99999, 0, 'P');   // a KILL — the player's own act
              K.took++;
              sfx('cardTake');
            }
          }
          if (a.t > C.strike) { a.phase = 'thrash'; a.t = 0; }
        } else if (a.phase === 'thrash' && a.t > C.thrash) { a.phase = 'sink'; a.t = 0; }
        else if (a.phase === 'sink' && a.t > C.sink) a.phase = 'done';
      }
      if (!K.hit && K.t >= fx.coastAt()) { K.hit = true; fx.batter(K); }
      if (K.hit && K.t >= fx.endT(K)) { S.deck.kraken = null; fx.over(K); }
    },

    /* ---------------- what a card left on the world (R.drawCardWorld) ---------------- */
    drawRivalWorld(g, dt) {
      if (S.deck.relicMark) this.FX.pathfinders_map.drawMark(g);
      if (S.deck.kraken) this.FX.krakens_call.draw(g, dt, S.deck.kraken);
      if (S.deck.spied && S.deck.spied.length) this.FX.spy_hall.drawMarks(g);
    },
    // …and on the minimap (R.drawMini): the marked relic, the spied people
    drawMini(g) {
      const r = S.relic, pf = this.FX.pathfinders_map, ps = pf && pf.live ? pf.live() : null;
      // a Pathfinder's Map still unrolling keeps the minimap dark until its fog steps back
      if (ps && ps.lit) pf.holdMini(g, ps);
      if (S.deck.relicMark && r && !r.found && (!pf || !pf.markDue || pf.markDue())) {
        const x = (r.x + r.w / 2) * 2, y = (r.y + r.h / 2) * 2, on = ((performance.now() / 500) | 0) % 2 === 0;
        g.fillStyle = on ? '#ffd45e' : '#c99b32';
        for (let k = -3; k <= 3; k++) { g.fillRect((x + k) | 0, (y + k) | 0, 2, 2); g.fillRect((x + k) | 0, (y - k) | 0, 2, 2); }
      }
      if (this.timed('spy_hall')) {
        g.fillStyle = '#b06a70';
        for (const u of S.units) {
          if (u.owner !== 'A' || G.visibleAt(u.x | 0, u.y | 0)) continue;
          g.fillRect((u.x * 2) | 0, (u.y * 2) | 0, 2, 2);
        }
      }
      // a war band the pact turned, pinged where it marches (barbarian_pact.ping)
      if (window.R && R.cardShows && R.cardShows.length) for (const s of R.cardShows) if (s.id === 'barbarian_pact' && s.turn) this.FX.barbarian_pact.ping(g, s);
    },
  });

  /* THE WATCH a card keeps (G.updateVisibility lights explored ground only —
     every card here charts its ground first, card-lit, so the score never
     counts it). Chained onto the engine's own sights, so a strike's watch and
     these never clobber each other. */
  const baseSights = Deck.sights;
  Deck.sights = function () {
    const out = baseSights ? baseSights.call(this) : [];
    const sf = this.timed('scouts_fire'), now = this.now();
    if (sf && sf.pts) for (const p of sf.pts) if (p.until > now) out.push({ x: p.x, y: p.y, r: this.FX.scouts_fire.R });
    const K = S.deck && S.deck.kraken, kf = this.FX.krakens_call;
    if (K && kf) {
      for (const a of K.acts) if (a.phase !== 'wait' && a.phase !== 'done') {
        out.push({ x: a.x | 0, y: a.y | 0, r: kf.SIGHT });
        if (a.bx != null) out.push({ x: a.bx | 0, y: a.by | 0, r: kf.SIGHT });
      }
      if (K.t < kf.coastAt() + kf.TAIL) for (const c of K.coast) out.push({ x: c.x | 0, y: c.y | 0, r: kf.COAST_SIGHT });
    }
    return out;
  };

  /* the fog as it stood before a card lifted it, drawn back over the tiles
     it hid until a FRONT has passed them — the fog rolling back, a circle
     growing from (ox, oy) to radius `rf` (tiles). THE FRONT IS SOFT (the
     operator's ruling on the effects): one radial falloff `soft` tiles deep,
     clear inside it and the fog's whole `col` ("r,g,b" at `al`) beyond — at
     the device's own resolution, never a front cut into 8px blocks.
     ONE PATH, ONE FILL (the playtest: a faint tile grid showed over the
     unexplored black while the fog rolled back). Filled rect by rect, every
     tile's edge falls on a fractional device pixel at the play zoom and is
     anti-aliased on its own — and two half-covered edges side by side let
     the ground through as a hairline seam round every tile. Gathered into
     one path and filled once, the shared edges are one coverage and the
     black is whole. A tile wholly inside the cleared disc is left out. */
  const fogBack = (g, tiles, rgb, al, ox, oy, rf, soft) => {
    if (!tiles || !tiles.length) return;
    const TL = CFG.TILE, W = CFG.W, v = view(1), r0 = Math.max(0, rf - soft / 2);
    g.beginPath();
    let any = false;
    for (const i of tiles) {
      const tx = i % W, ty = (i / W) | 0;
      if (!inView(v, tx, ty)) continue;
      // its farthest corner from the middle: inside the clear disc, the tile is clear
      const fx0 = Math.max(Math.abs(tx - ox), Math.abs(tx + 1 - ox)), fy0 = Math.max(Math.abs(ty - oy), Math.abs(ty + 1 - oy));
      if (Math.hypot(fx0, fy0) < r0) continue;
      g.rect(tx * TL, ty * TL, TL, TL); any = true;
    }
    if (!any) return;
    const gr = g.createRadialGradient(ox * TL, oy * TL, r0 * TL, ox * TL, oy * TL, (r0 + soft) * TL);
    for (let k = 0; k <= 8; k++) { const u = k / 8; gr.addColorStop(u, rgba(rgb, al * u * u * (3 - 2 * u))); }
    g.fillStyle = gr;
    g.fill();
  };

  /* ================= THE CARDS ================= */
  Object.assign(Deck.FX, {

    /* STONE — SCOUT'S FIRE: any point on the board, explored or not. The land
       within 9 tiles (a disc, the board's own tiles only) is charted for good
       — card-lit — and a WATCH is kept there for 3 days: a vision source
       (Deck.sights), so the watch is real sight of what stands there now (the
       memory syncs, buildings ghost, a relic inside the ring is found), while
       the score never counts the ring. G.updateVisibility does not run while
       the deck sheet holds the world still, so the card runs it itself.
       Each fire is its OWN watch: a second fire at another point does not
       lengthen the first, it lights a second hill (one timer chip, running
       to the later of the two). */
    scouts_fire: {
      at: 'target', radius: 9, R: 9, DAYS: 3, SEAT_R: 4,
      aimFit: true,   // the 9-tile ring is wider than a phone: aiming steps the view back to show it whole (DeckUI._aimFit)
      can() { return { ok: true }; },
      valid() { return true; },
      /* THE FIRE IS SEATED ON OPEN GROUND. Aimed at a building, a fire drawn
         where the mark fell burned on its ROOF — and a building on fire is
         the game's one unprompted alarm. So the fire, and the watch kept
         from it, stand on the nearest tile with no building that a foot
         could stand on (the aimed tile itself when it is open; ties broken
         in scan order, so a play seats the same way twice); with no such
         ground within SEAT_R (a lake's middle), on the nearest tile with no
         building at all. The chart is still the ring round the point aimed —
         what the reticle promised. Fog-honest: everything within SEAT_R is
         inside the ring the play charts and watches at once. */
      seat(cx, cy) {
        const pick = ok => {
          let best = null, bd = Infinity;
          for (let dy = -this.SEAT_R; dy <= this.SEAT_R; dy++) for (let dx = -this.SEAT_R; dx <= this.SEAT_R; dx++) {
            const x = cx + dx, y = cy + dy, d = dx * dx + dy * dy;
            if (d < bd && d <= this.SEAT_R * this.SEAT_R && MapGen.onBoard(x, y) && !Bld.at(x, y) && ok(x, y)) { best = { x, y }; bd = d; }
          }
          return best;
        };
        return pick((x, y) => Path.passable(x, y)) || pick(() => true) || { x: cx, y: cy };
      },
      apply(tgt) {
        const cx = Math.floor(tgt.x), cy = Math.floor(tgt.y), ring9 = disc(cx, cy, this.R);
        // what the fog hid before the fire: never seen (black) and remembered (dim)
        const dark = [], dim = [];
        for (const i of ring9) {
          if (!S.map.explored[i]) dark.push(i);
          else if (!(G.vis && G.vis[i])) dim.push(i);
        }
        Deck.light(ring9, true);   // a relic inside the ring is found, legitimately
        /* …found HERE, by the card's light, so its reward rolls on
           Math.random: left to the vision pass below, the find would roll
           G.rand and the play would re-deal the rest of the run (NO CARD
           DRAWS THE RUN'S RNG). A relic a hand walks to keeps its G.rand.
           Its PICTURE waits for the fog: the '+75 stone' and the sparks of
           the find used to float in the black before the ring rolled back
           over it, so they are held (render state) and given to the frame
           as the front passes the relic (show.draw). */
        const found = [];
        if (window.Relics && Relics.checkDiscovery) {
          const fl = R.float, sp = R.startBondSpark;
          R.float = function () { found.push({ f: 'float', a: [...arguments] }); };
          if (sp) R.startBondSpark = function () { found.push({ f: 'startBondSpark', a: [...arguments] }); };
          try { Relics.checkDiscovery(Math.random); } finally { R.float = fl; if (sp) R.startBondSpark = sp; }
        }
        const now = Deck.now(), st = this.seat(cx, cy);
        let until = now + this.DAYS;
        const live = Deck.timed('scouts_fire');
        if (live) {
          live.pts = (live.pts || []).filter(p => p.until > now);
          /* the SAME fire fed again (a play within half its ring of a hill
             still burning) burns 3 MORE days — the lead's "the same card
             played again extends its duration"; a fire on another hill is a
             watch of its own */
          const same = live.pts.find(p => Math.hypot(p.x - st.x, p.y - st.y) <= this.R / 2);
          if (same) { same.until += this.DAYS; until = same.until; }
          else live.pts.push({ x: st.x, y: st.y, until });
          live.until = Math.max(live.until, until);
        } else Deck.addTimed('scouts_fire', this.DAYS, { pts: [{ x: st.x, y: st.y, until }] });
        if (window.R) {
          // the pillar stands on its seat; the fog rolls back from the point
          // aimed, over the ring the card charted (rx, ry)
          const zoom = Deck._aimZoom || null; Deck._aimZoom = null;   // a view stepped back to fit the ring, handed back after the moment
          const sh = R.startCardShow ? R.startCardShow('scouts_fire', { x: st.x + 0.5, y: st.y + 0.5, rx: tgt.x, ry: tgt.y, dark, dim, found, zoom }) : null;
          if (!sh) for (const q of found) if (R[q.f]) R[q.f].apply(R, q.a);   // no moment to wait for: say it now
          if (R.startle) R.startle(st.x + 0.5, st.y + 0.5, 10);
        }
        sfx('cardBeacon');
        // the watch begins NOW, though the sheet holds the world still
        G.updateVisibility();
        Deck.say('🔥 A signal fire burns on the far hill: the land within ' + this.R + ' tiles of it is on your map for good, and your scouts keep watch there for ' + this.DAYS + ' days.');
        // the landing's toast says what the fire DID (the card's own first sentence was "Choose any point.")
        const fed = until > now + this.DAYS + 1e-9;
        return { ok: true, x: tgt.x, y: tgt.y, until, msg: fed ? 'The signal fire burns on — ' + this.DAYS + ' more days of watch.'
          : 'A signal fire burns — ' + this.R + ' tiles charted, watched for ' + this.DAYS + ' days.' };
      },
      end() { G.log('🔥 The signal fire has burned out — the scouts come down off the hill.', 'note', 5000); },
      /* THE MOMENT: a pillar of fire springs up, sparks fly, and the fog rolls
         back from it in a widening ring to the edge of the land it charts;
         the pillar settles into the watch fire that burns on (drawLive). */
      show: {
        ms: 2600, layer: 'world',
        draw(g, s, p) {
          const TL = CFG.TILE, x = s.x * TL, y = s.y * TL + TL * 0.25, t = s.t;
          // the fog rolling back, a ring growing from the point aimed (the
          // ring the card charted; the fire stands on its seat beside it) to
          // the land's edge
          const ox = s.rx != null ? s.rx : s.x, oy = s.ry != null ? s.ry : s.y;
          const rf = this.R * 1.05 * ease(p / 0.62), SOFT = 1.4;
          fogBack(g, s.dark, '13,11,8', 1, ox, oy, rf, SOFT);
          fogBack(g, s.dim, '16,16,22', 0.45, ox, oy, rf, SOFT);
          // a relic the fire found is shown once the fog has rolled back off it
          if (s.found && s.found.length && S.relic) {
            const r = S.relic;
            if (Math.hypot(r.x + r.w / 2 - ox, r.y + r.h / 2 - oy) < rf - SOFT / 2 || p > 0.7) { for (const q of s.found) if (R[q.f]) R[q.f].apply(R, q.a); s.found = null; }
          }
          // a view stepped back to fit the ring while aiming is handed back as the moment ends
          if (s.zoom && !s.zoomDone && p >= 0.78) {
            if (s.zAt != null && Math.abs(R.cam.z - s.zAt) > 1e-4) s.zoomDone = true;   // the player's own pinch stands
            else {
              const q = p >= 0.96 ? 1 : ease((p - 0.78) / 0.18), z = s.zoom.z1 + (s.zoom.z0 - s.zoom.z1) * q;
              const sx = (s.x * TL - R.cam.x) * R.cam.z, sy = (s.y * TL - R.cam.y) * R.cam.z;
              if (typeof UI !== 'undefined' && UI.zoomAt && R.cam.z > 0) UI.zoomAt(sx, sy, z / R.cam.z);
              s.zAt = R.cam.z;
              if (q >= 1) s.zoomDone = true;
            }
          }
          // the ring of firelight riding the front: a smooth ring of the
          // fire's light (R.fxRing — its hue tied to it, so it lies gold on
          // the meadow, never lime), thinning as it rolls out. It is born OUT
          // of the fire's reach (past ~1.3 tiles): a ring of light sweeping
          // the ground at its foot would read as a pool laid round it
          const ringA = 0.9 * (1 - p / 0.7) * c01((rf - 1.3) / 0.8);
          if (p < 0.7 && ringA > 0) fxCall('fxRing', g, ox * TL, oy * TL, rf * TL, ringA, 'bronze', { css: 1.2 + 2.2 * (1 - p / 0.7) });
          // NO LIGHT POOLED ON THE GROUND (a warm glow over the meadow reads
          // as sand; the first cut's catch was a flat orange disc two and a
          // half tiles across with a soft white glow at its base — the
          // playtest's critics): the fire lights only itself and its embers.
          // The catch is a burst of embers thrown out of the kindling — soft
          // beads of the fire's light (R.fxDot), each dying as it flies
          if (t < 0.45) for (let k = 0; k < 18; k++) {
            const a = Math.PI * (0.05 + 0.9 * rnd(k, 31)), v = 40 + rnd(k, 37) * 70, age = t - rnd(k, 41) * 0.08;
            if (age < 0) continue;
            const ex = x + Math.cos(a) * v * age, ey = y - 4 - Math.sin(a) * v * age + 120 * age * age;
            fxCall('fxDot', g, ex, Math.min(y + 2, ey), k % 3 ? 1 : 1.4, 1 - age / 0.45, age < 0.18 ? 'gold' : 'bronze');
          }
          // the pillar: up in a breath, held, then settling to a watch fire
          const H = p < 0.12 ? 3.8 * ease(p / 0.12) : p < 0.5 ? 3.8 : 3.8 - 2.6 * ease((p - 0.5) / 0.5);
          const Wd = TL * (p < 0.5 ? 0.95 : 0.95 - 0.45 * ease((p - 0.5) / 0.5));
          // A swift forked flare, with a second pair of tongues curling in
          // on the column. They withdraw as the permanent watch fire takes over.
          const lift = Math.sin(Math.PI * c01(p / 0.84));
          if (lift > 0.02) {
            for (const d of [-1, 1]) {
              const bend = Math.sin(t * 8 + d * 1.7);
              flame(g, x + d * Wd * (0.34 + bend * 0.08), y - 4,
                H * TL * (0.53 + 0.16 * bend), Wd * 0.51, t * 1.31, d + 6.8, lift);
            }
          }
          flame(g, x, y - 2, H * TL, Wd * 0.88, t, 1.7);
          for (let i = 0; i < 10 && lift > 0.02; i++) {
            const phase = (t * 0.95 + i * 0.1) % 1, angle = phase * 7 + (i % 2) * Math.PI;
            const ex = x + Wd * (0.46 + phase * 0.31) * Math.cos(angle);
            const ey = y - H * TL * phase + 5 * Math.sin(angle);
            fxCall('fxDrop', g, ex, ey, -80 * Math.sin(angle), -125, 1.2,
              i % 2 ? '#ffe795' : '#ffac42', lift * (1 - phase));
          }
          // sparks thrown up off the pillar's head, each dying as it rises
          for (let k = 0; k < 30; k++) {
            const t0 = (k / 30) * 1.5, age = t - t0;
            if (age < 0 || age > 1.1) continue;
            const vx = (rnd(k, 1) - 0.5) * 70, vy = 50 + rnd(k, 2) * 90;
            const sx = x + vx * age + Math.sin(age * 6 + k) * 4, sy = y - H * TL * 0.7 - vy * age + 30 * age * age;
            fxCall('fxDot', g, sx, sy, k % 3 ? 1 : 1.3, 1 - age / 1.1, k % 3 ? 'gold' : 'bronze');
          }
        },
      },
      /* the watch fire, burning on for the 3 days at every hill lit: a ring
         of hearth stones, a crossed stack of logs, three tongues of flame on
         their own phases, sparks going up and a thread of smoke above — and
         no light pooled on the ground round it */
      drawLive(g, e) {
        const now = Deck.now(), TL = CFG.TILE, v = view(2), t = performance.now() / 1000;
        for (const pt of e.pts || []) {
          if (!(pt.until > now) || !inView(v, pt.x, pt.y)) continue;
          const left = pt.until - now, k = left < 0.25 ? Math.max(0.25, left / 0.25) : 1;   // it gutters at the end
          const x = (pt.x + 0.5) * TL, y = (pt.y + 0.5) * TL + TL * 0.25, sd = pt.x * 0.7 + pt.y;
          fireBed(g, x, y);
          // embers in the bed, glowing on their own beats — soft beads of the
          // fire's light in the bed only, never laid over the ground
          for (let n = 0; n < 5; n++) fxCall('fxDot', g, x - 5 + n * 2.6, y - 1, 0.8, (0.5 + 0.5 * Math.sin(t * 7 + n * 2.1 + sd)) * k, n % 2 ? 'gold' : 'bronze');
          // three tongues
          flame(g, x - 4, y - 2, TL * (0.75 + 0.12 * Math.sin(t * 6 + sd)) * k, TL * 0.3 * k, t * 1.1, sd + 2.1);
          flame(g, x + 4, y - 2, TL * (0.7 + 0.12 * Math.sin(t * 5.3 + sd)) * k, TL * 0.28 * k, t * 0.93, sd + 4.4);
          flame(g, x, y - 2, TL * (1.15 + 0.18 * Math.sin(t * 4.6 + sd)) * k, TL * 0.42 * k, t, sd);
          // sparks going up, each dying as it rises
          for (let n = 0; n < 7; n++) {
            const ph = (t * 0.7 + n / 7 + (sd % 1)) % 1;
            fxCall('fxDot', g, x + Math.sin(ph * 7 + n * 1.7) * 6 * ph + (rnd(n, pt.x) - 0.5) * 8, y - TL * 0.9 - ph * TL * 1.4, 0.9, (1 - ph) * k, n % 2 ? 'gold' : 'bronze');
          }
          // a thread of smoke above, soft puffs thinning as they climb
          for (let n = 0; n < 7; n++) {
            const ph = (t * 0.3 + n / 7) % 1;
            fxCall('fxPuff', g, x + Math.sin(ph * 5 + n) * 4 * ph + ph * 8, y - TL * 1.5 - ph * TL * 1.8, 1.6 + ph * 3.2, '96,92,86', 0.5 * (1 - ph) * k);
          }
        }
      },
    },

    /* BRONZE — PATHFINDER'S MAP: every tile of the world charted for good —
       land, water, ore and gold seams, as they lie (S.map.seenTerrain, the
       world as generated where nobody has looked since; never synced from the
       live terrain, which would draw the rival's town) — card-lit, so none of
       it is exploration and none of it is ground a strike may be aimed at.
       The relic's footprint is left DARK (charting it would be finding it)
       and the relic is MARKED instead, on the map and the minimap, until a
       hand walks there and digs. Nothing standing on the land is shown.
       Refused (kept) when none of the player's map is still dark — a
       marked relic's footprint aside — decided without ever asking whether
       a relic exists (can). */
    pathfinders_map: {
      at: 'focus',
      focus() { return null; },   // no camera move — the map unrolls over the whole screen
      _todo() {
        const ex = S.map.explored, r = S.relic, W = CFG.W, H = CFG.H, tiles = [];
        const inRelic = (x, y) => r && !r.found && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (!MapGen.onBoard(x, y) || inRelic(x, y)) continue;
          const i = y * W + x;
          if (!ex[i]) tiles.push(i);
        }
        return { tiles, mark: !!(r && !r.found && !(S.deck && S.deck.relicMark)) };
      },
      /* WHETHER IT PLAYS IS DECIDED ON THE PLAYER'S OWN MAP — is any of it
         still dark? — and never on whether a relic lies somewhere. An unfound
         relic's footprint IS dark ground the player can see (the card marks
         it rather than charting it), so it counts like any other; a footprint
         already MARKED is ground the player knows, the X their own card put
         there, and does not. Asked of S.relic instead ("anything to chart, or
         a relic to mark?"), a land fully charted answered "play" with a relic
         lying unfound and "refused" with none: the card's playability alone
         said a relic was there. The words are the same either way. */
      can() {
        const ex = S.map.explored, W = CFG.W, H = CFG.H, r = S.relic;
        const marked = !!(S.deck && S.deck.relicMark && r && !r.found);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (ex[y * W + x] || !MapGen.onBoard(x, y)) continue;
          if (marked && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) continue;
          return { ok: true };
        }
        return { ok: false, why: 'The whole world is already on your map' + (marked ? ', and the relic is marked on it' : '') + '.' };
      },
      apply() {
        const ok = this.can();
        if (!ok.ok) return ok;
        const t = this._todo(), fresh = Deck.light(t.tiles, 'small');
        if (t.mark) Deck.run().relicMark = true;
        /* the small second relic of a big map is not marked: the map charts
           its ground and it is found there and then, on the card's own roll
           (NO CARD DRAWS THE RUN'S RNG) */
        if (S.relic2 && !S.relic2.found && window.Relics && Relics.checkDiscovery) Relics.checkDiscovery(Math.random);
        if (window.R && R.startCardShow) {
          const W = CFG.W, mask = new Uint8Array(W * CFG.H);
          for (const i of fresh) mask[i] = 1;
          // where the fog steps back FROM (the hall), how far it has to go, and
          // where the view goes to watch it (the X, or the nearest new ground)
          const tc = Bld.tcOf('P'), mid = R.viewTiles ? R.viewTiles() : null;
          const hx = tc ? Bld.cx(tc) : mid ? (mid.x0 + mid.x1) / 2 : W / 2, hy = tc ? Bld.cy(tc) : mid ? (mid.y0 + mid.y1) / 2 : CFG.H / 2;
          let rmax = 0, near = null, nd = Infinity;
          for (const i of fresh) {
            const d = Math.hypot((i % W) + 0.5 - hx, ((i / W) | 0) + 0.5 - hy);
            if (d > rmax) rmax = d;
            if (d < nd) { nd = d; near = i; }
          }
          const relic = t.mark || !!(S.relic && !S.relic.found && S.deck.relicMark);
          let tgt = null;
          if (relic && S.relic) tgt = { x: S.relic.x + S.relic.w / 2, y: S.relic.y + S.relic.h / 2 };
          else if (near != null) {
            const nx = (near % W) + 0.5, ny = ((near / W) | 0) + 0.5, L = Math.hypot(nx - hx, ny - hy) || 1;
            tgt = { x: hx + (nx - hx) / L * (L + 3), y: hy + (ny - hy) / L * (L + 3) };
          }
          R.startCardShow('pathfinders_map', { lit: fresh, mask, relic, hx, hy, rmax: rmax + 0.5, tgt });
        }
        sfx('cardUnroll');
        Deck.say('🗺 A pathfinder’s map, drawn in charcoal on a hide: ' + (fresh.length ? 'the whole world is on your map now' : 'your map was already whole') +
          (t.mark ? ', and the lost relic is marked on it — someone still has to walk there and dig.' : '.'));
        return { ok: true, msg: 'Pathfinder’s Map: ' + (fresh.length ? fresh.length + ' tiles charted' : 'your map was already whole') +
          (t.mark ? ', and the lost relic marked with an X — someone must walk there and dig.' : '.') };
      },
      /* THE BEATS OF THE MOMENT (seconds into the show): the hide unrolls and
         the charcoal draws the world, the X is struck and HELD, the hide ROLLS
         BACK UP (never an alpha fade over the town), the view goes to the X —
         and then the fog ROLLS back on the main view, from the hall outward,
         behind a soft front (the operator's ruling on the effects: no hard
         rings, no dithered checker). The minimap keeps the world dark until
         the same front reaches it (holdMini): the landing frame gives nothing
         away. */
      BEAT: { X: 2.05, HOLD: 2.35, LIFT: 3.1, ROLL: 0.6, PAN0: 3.45, PAN: 0.7, FOG0: 4.25, FOG: 0.8 },
      FRONT: 1.6,   // how deep the fog's soft front is (tiles)
      // how far from the hall the fog has rolled back (tiles): -1 before it starts
      released(s) {
        const B = this.BEAT, T = s.t;
        if (T < B.FOG0) return -1;
        const q = Math.min(1, (T - B.FOG0) / B.FOG);
        return (q * q * (3 - 2 * q)) * ((s.rmax || 0) + this.FRONT);
      },
      // a tile still dark: its middle beyond the middle of the soft front
      held(s, i) {
        const r = this.released(s), W = CFG.W;
        return r < 0 || Math.hypot((i % W) + 0.5 - s.hx, ((i / W) | 0) + 0.5 - s.hy) > r - this.FRONT / 2;
      },
      live() { return window.R && R.cardShows ? R.cardShows.find(z => z.id === 'pathfinders_map') : null; },
      // the minimap's share: what the map has not yet given back stays dark (R.drawMini → Deck.drawMini)
      holdMini(g, s) {
        const W = CFG.W;
        g.fillStyle = '#060504';
        for (const i of s.lit) if (this.held(s, i)) g.fillRect((i % W) * 2, ((i / W) | 0) * 2, 2, 2);
      },
      // the relic's X is not on any map until the charcoal strikes it
      markDue() { const s = this.live(); return !s || !s.relic || s.t >= this.BEAT.X; },
      /* the relic's mark: a gold X over the dark where it lies, in a ring of
         dots that breathes — and the minimap carries the same X */
      drawMark(g) {
        const r = S.relic;
        if (!r || r.found || !this.markDue()) return;
        const TL = CFG.TILE, cx = (r.x + r.w / 2) * TL, cy = (r.y + r.h / 2) * TL;
        const v = view(2);
        if (!inView(v, r.x, r.y) && !inView(v, r.x + r.w, r.y + r.h)) return;
        const t = performance.now() / 1000, br = 0.5 + 0.5 * Math.sin(t * 2.4);
        // the breathing ring: a smooth ring of gold light (R.fxRing — its hue
        // tied to its light, so it is gold over the meadow, never lime)
        fxCall('fxRing', g, cx, cy, TL * (0.95 + 0.12 * br) * Math.max(1, r.w / 2), 0.55 + 0.35 * br, 'gold', { css: 2 + 0.6 * br });
        // the X: two strokes of gold in a dark edge, with a drop shadow — a
        // mark at the device's own resolution, never a stair of 4px cells
        const arm = Math.max(10, TL * 0.42 * Math.max(1, r.w / 2)), w = 3.6;
        const X = (ox, oy) => () => { g.beginPath(); g.moveTo(cx - arm + ox, cy - arm + oy); g.lineTo(cx + arm + ox, cy + arm + oy); g.moveTo(cx - arm + ox, cy + arm + oy); g.lineTo(cx + arm + ox, cy - arm + oy); };
        g.save();
        X(2, 2)(); g.lineCap = 'round'; g.strokeStyle = 'rgba(58,36,16,0.85)'; g.lineWidth = w + 1.5; g.stroke();
        g.restore();
        inked(g, X(0, 0), br > 0.5 ? '#ffd45e' : '#ecc45a', w, '#3a2410', 1.6);
      },
      show: {
        ms: 5200, layers: ['world', 'sky'],
        draw(g, s, p, dt, layer) {
          if (layer === 'world') {
            this.pan(s);
            /* the fog over every tile it charts until its ring comes — ONE
               path, filled once (a rect per run, each edge anti-aliased on its
               own at the play zoom, drew a faint tile grid over the dark) */
            const TL = CFG.TILE, W = CFG.W, v = view(1), m = s.mask, F = this.FRONT, r = this.released(s), r0 = r - F;
            /* the dark, ONE path filled once — and once it starts rolling back,
               filled through ONE radial falloff from the hall: clear inside
               the front, the fog's whole black `F` tiles beyond it — a smooth
               edge at the device's own resolution, never a dithered checker */
            g.beginPath();
            let any = false;
            const far = (tx, ty) => Math.hypot(Math.max(Math.abs(tx - s.hx), Math.abs(tx + 1 - s.hx)), Math.max(Math.abs(ty - s.hy), Math.abs(ty + 1 - s.hy)));
            for (let ty = Math.max(0, v.y0 | 0); ty <= Math.min(CFG.H - 1, Math.ceil(v.y1)); ty++) {
              let run0 = -1;
              for (let tx = Math.max(0, v.x0 | 0); tx <= Math.min(W, Math.ceil(v.x1) + 1); tx++) {
                const on = tx < W && !!m[ty * W + tx] && (r < 0 || far(tx, ty) > r0);
                if (on && run0 < 0) run0 = tx;
                if (!on && run0 >= 0) { g.rect(run0 * TL, ty * TL, (tx - run0) * TL, TL); any = true; run0 = -1; }
              }
            }
            if (!any) return;
            if (r < 0) g.fillStyle = '#0d0b08';
            else {
              const gr = g.createRadialGradient(s.hx * TL, s.hy * TL, Math.max(0, r0) * TL, s.hx * TL, s.hy * TL, Math.max(0.01, r) * TL);
              for (let k = 0; k <= 8; k++) { const u = k / 8; gr.addColorStop(u, rgba('13,11,8', u * u * (3 - 2 * u))); }
              g.fillStyle = gr;
            }
            g.fill();
            return;
          }
          this.hide(g, s, p);
        },
      },
      /* AFTER THE HIDE: the view goes to the X (or the nearest new ground) so
         the fog is SEEN stepping back — eased over PAN, and given up the
         moment anything else moves the camera (the player's own hand) */
      pan(s) {
        const B = this.BEAT, T = s.t;
        if (!s.tgt || s.panDone || T < B.PAN0) return;
        if (!s.pan) {
          const x0 = R.cam.x, y0 = R.cam.y;
          R.centerOn(s.tgt.x, s.tgt.y);
          s.pan = { x0, y0, x1: R.cam.x, y1: R.cam.y };
          R.cam.x = x0; R.cam.y = y0;
          s.camAt = { x: x0, y: y0 };
        }
        if (Math.abs(R.cam.x - s.camAt.x) > 0.5 || Math.abs(R.cam.y - s.camAt.y) > 0.5) { s.panDone = true; return; }
        const q = ease((T - B.PAN0) / B.PAN), P = s.pan;
        R.cam.x = P.x0 + (P.x1 - P.x0) * q; R.cam.y = P.y0 + (P.y1 - P.y0) * q;
        s.camAt = { x: R.cam.x, y: R.cam.y };
        if (q >= 1) s.panDone = true;
      },
      // the hide's art: built once per play (render state on the show)
      _hideArt(s) {
        // Six samples along each tile. The paper, ink and fittings are baked once
        // per cast. Only the two reveal crops and the drawing hand move.
        const W = CFG.W, H = CFG.H, M = 24, U = 6, aw = W * U + M * 2, ah = H * U + M * 2;
        const art = document.createElement('canvas'); art.width = aw; art.height = ah;
        const ink = document.createElement('canvas'); ink.width = aw; ink.height = ah;
        const a = art.getContext('2d'), k = ink.getContext('2d');
        const ai = a.createImageData(aw, ah), ad = ai.data;
        const edge = [131, 77, 41], terr = S.map.seenTerrain;
        const wet = (x, y) => {
          if (!MapGen.onBoard(x, y)) return false;
          const t = terr[y * W + x];
          return t === T.WATER || t === T.MOAT;
        };
        // Deck.light never changes terrain memory. The chart can only paint
        // remembered terrain, even after a road or a building has been placed.
        for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
          const dx = Math.min(x, aw - 1 - x), dy = Math.min(y, ah - 1 - y);
          const e = Math.min(dx, dy), r = hash(x * 977 + y * 131), i = (y * aw + x) * 4;
          const tear = hash((x >> 2) + (y < ah / 2 ? 31 : 52)) % 3 + (r & 1);
          if (e < tear) continue;
          const tx = Math.floor((x - M) / U), ty = Math.floor((y - M) / U);
          const n = (r % 17) - 8 + (hash((x >> 2) * 977 + (y >> 2) * 131) % 7) - 3;
          if (wet(tx, ty)) {
            ad[i] = 108 + n; ad[i + 1] = 149 + n; ad[i + 2] = 150 + n;
          } else {
            const shade = n - 2.9 * Math.max(0, 15 - e) - 1.8 * Math.max(0, 20 - dx) + 5 * Math.sin(y * 0.09 + x * 0.015);
            ad[i] = 233 + shade; ad[i + 1] = 199 + shade; ad[i + 2] = 141 + shade;
            if (e === tear) ad.set(edge, i);
          }
          ad[i + 3] = 255;
        }
        a.putImageData(ai, 0, 0);
        const line = (x, y, w, h, col) => { k.fillStyle = col; k.fillRect(x, y, w, h); };
        const shore = '#62402c', dark = '#432a21', gilt = '#ffdf8c', red = '#9d3323';
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (!MapGen.onBoard(x, y)) continue;
          const t = terr[y * W + x], u = M + x * U, v = M + y * U, h = hash(x + y * W);
          if (wet(x, y)) {
            if (h % 8 === 0 && wet(x + 1, y)) {
              line(u + 1, v + 3, 4, 1, '#456870'); line(u + 5, v + 4, 3, 1, '#467476');
              line(u + 2, v + 2, 3, 1, '#c4dac3');
            }
            for (const d of [-1, 1]) {
              if (!wet(x + d, y)) {
                const xx = u + (d === 1 ? U - 1 : 0);
                line(xx, v, 1, U, shore); line(xx - d, v, 1, U, '#e4d6a8');
              }
              if (!wet(x, y + d)) {
                const yy = v + (d === 1 ? U - 1 : 0);
                line(u, yy, U, 1, shore); line(u, yy - d, U, 1, '#e4d6a8');
              }
            }
          } else if (t === T.MOUNTAIN) {
            // Linked ridges, changing height and slope with the tile. The
            // snowy left face stays open where the shaded cut joins the next.
            const height = 6 + h % 6, peak = u + 1 + (h >>> 8) % 4;
            for (let n = 0; n <= height; n++) {
              const d = Math.floor(n * (0.57 + (h % 4) * 0.055));
              const y = v + 5 - height + n, x = peak - d;
              const ridge = Math.floor(n * 0.14 + Math.sin(n + h % 7) * 0.66);
              line(x, y, 2 * d + 1, 1, dark);
              if (n <= 1) continue;
              line(x + 1, y, Math.max(1, d + ridge), 1, n < 4 || (n < 6 && h % 3) ? '#fff0c8' : '#dcb276');
              if (d - ridge > 1) line(peak + ridge + 1, y, d - ridge - 1, 1, n % 3 ? '#845536' : '#a26e47');
              if (n >= height - 1) line(x + d, y, d, 1, '#ab7843');
            }
          } else if (t === T.FOREST && h % 3 !== 0) {
            line(u + 2, v + 4, 1, 2, dark);
            line(u, v + 3, 5, 2, '#394536'); line(u + 1, v + 1, 3, 3, '#4e613c');
            line(u + 2, v, 1, 1, '#364734'); line(u + 1, v + 2, 1, 2, '#8a924b');
          } else if (t === T.HILLS || t === T.GOLDORE) {
            line(u + 1, v + 2, 4, 3, shore); line(u + 2, v + 1, 2, 1, shore);
            line(u + 1, v + 2, 3, 2, t === T.GOLDORE ? '#e69320' : '#a69076');
            line(u + 2, v + 2, 2, 1, gilt);
          }
        }
        const tc = Bld.tcOf('P');
        if (tc) {
          const x = M + tc.x * U, y = M + tc.y * U;
          line(x, y + 3, 12, 10, dark); line(x + 1, y + 5, 10, 7, '#f9ddaa'); line(x + 4, y + 8, 4, 5, dark);
          for (let d = 0; d < 8; d++) {
            line(x + 5 - d, y + d - 3, 2 + d * 2, 1, dark);
            if (d > 0 && d < 7) line(x + 6 - d, y + d - 3, 2 * d, 1, red);
          }
        }
        // A brass north needle in a pair of inked circles and a ruled border.
        for (const d of [10, 13]) {
          const c = d === 10 ? dark : '#a35833';
          for (const x of [d, aw - d - 1]) line(x, d, 1, ah - d * 2, c);
          for (const y of [d, ah - d - 1]) line(d, y, aw - d * 2, 1, c);
        }
        const cx = aw - M - 10, cy = M + 10;
        for (let j = -21; j <= 21; j++) for (let i = -21; i <= 21; i++) {
          const r = Math.hypot(i, j), ax = Math.abs(i), ay = Math.abs(j);
          let color = r < 15 ? '#ebc58a' : r < 16 ? dark : r < 17 ? gilt : r < 18 ? dark : null;
          if (ax + ay < 19 && Math.abs(ax - ay) < 2) color = shore;
          if (ax + ay * 4 <= 21 || ay + ax * 4 <= 21) color = dark;
          if (ax + ay * 4 <= 16) color = j < 0 ? gilt : '#935132';
          if (ay + ax * 4 <= 16) color = j < 0 ? (i < 0 ? '#f96d43' : red) : (i < 0 ? dark : '#ae763e');
          if (r < 3) color = r < 1.6 ? gilt : dark;
          if (color) line(cx + i, cy + j, 1, 1, color);
        }
        // Inlaid oak rollers with raised ferrules and a carved end on each side.
        const roller = document.createElement('canvas'); roller.width = 18; roller.height = ah + 26;
        const q = roller.getContext('2d');
        const oak = [dark, '#78401e', '#a76633', '#cd9046', '#ecba69', '#ce8944', '#9c5d31', '#713b20', dark];
        for (let y = 0; y < roller.height; y++) {
          const d = Math.min(y, roller.height - y - 1), w = d < 4 ? 2 + d * 2 : d < 8 || (d >= 15 && d < 18) ? 5 : d < 15 ? 9 : 6;
          for (let x = -w; x < w; x++) {
            const n = Math.floor((x + w) * 9 / (w * 2));
            q.fillStyle = d === 0 || d === 8 || d === 14 || x === -w || x === w - 1 ? dark :
              d < 15 ? (n <= 1 || n > 6 ? '#8a4a22' : n < 4 ? '#fff0b4' : '#e8a439') : oak[n];
            q.fillRect(x + 9, y, 1, 1);
          }
        }
        const quill = document.createElement('canvas'); quill.width = 13; quill.height = 38;
        const nib = quill.getContext('2d');
        nib.fillStyle = '#4d2923'; nib.fillRect(5, 10, 2, 28);
        for (let j = 0; j < 30; j++) {
          const w = Math.round(5 * Math.sin(Math.PI * j / 30));
          if (!w || j === 10 || j === 19) continue;
          nib.fillStyle = '#825332'; nib.fillRect(6 - w, j, w * 2 + 1, 1);
          nib.fillStyle = '#fff3c7'; nib.fillRect(7 - w, j, w, 1);
          nib.fillStyle = '#c9ac72'; nib.fillRect(8, j, Math.max(0, w - 2), 1);
        }
        Object.assign(s, { art, ink, aw, ah, M, U, roller, quill });
      },
      hide(g, s, p) {
        if (!s.art) this._hideArt(s);
        const B = this.BEAT, W = R.cv.width, H = R.cv.height, T = s.t, LIFT = B.LIFT;
        const k = Math.min(W * 0.82 / s.aw, H * 0.62 / s.ah);
        const dw = Math.round(s.aw * k), dh = Math.round(s.ah * k), x0 = Math.round((W - dw) / 2), y0 = Math.round(H * 0.46 - dh / 2);
        // it unrolls from the west — and ROLLS BACK UP into its west roll when it is done
        const roll = T < LIFT ? 0 : Math.min(1, (T - LIFT) / B.ROLL);
        if (roll >= 1) return;
        const un = T < LIFT ? Math.max(1, Math.round(s.aw * ease(T / 0.76))) : Math.max(0, Math.round(s.aw * (1 - roll * roll)));
        // the world goes quiet behind the hide, and comes back smoothly as it
        // rolls (no strength stepped in quarters: the operator's ruling on the effects)
        g.fillStyle = rgba('8,6,4', 0.45 * Math.min(1, T / 0.3) * (1 - roll));
        g.fillRect(0, 0, W, H);
        const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
        if (un > 0) {
          g.fillStyle = 'rgba(0,0,0,0.5)';
          g.fillRect(x0 + k * 2, y0 + k * 3, un * k, dh);           // its hard shadow
          g.drawImage(s.art, 0, 0, un, s.ah, x0, y0, un * k, dh);
          g.save(); g.beginPath(); g.rect(x0, y0 - k * 4, un * k, dh + k * 8); g.clip();   // nothing drawn past the rolled edge
          // the charcoal draws itself, west to east, a nib glinting at its tip
          const dr = Math.min(un, Math.round(s.aw * ease((T - 0.53) / 1.6)));
          if (dr > 0) g.drawImage(s.ink, 0, 0, dr, s.ah, x0, y0, dr * k, dh);
          // The tip of an ivory feather follows the moving ink front.
          if (dr > 0 && dr < s.aw - 2 && T < 2.2) {
            const x = x0 + dr * k, y = y0 + (0.5 + 0.36 * Math.sin(T * 10.5)) * dh;
            g.save(); g.translate(x, y); g.rotate(0.57 + 0.12 * Math.cos(T * 10.5)); g.scale(k, k);
            g.drawImage(s.quill, -6, -38);
            g.restore();
            fxCall('fxDot', g, x, y, 1.8, 0.94, 'gold');
          }
          // the relic struck with an X in red ochre, and the walk to it dotted from home
          const r = S.relic, home = Bld.tcOf('P');
          if (s.relic && r && T > B.X) {
            const pop = 1 + 1.4 * (1 - ease((T - B.X) / 0.3));
            const cx = x0 + (s.M + (r.x + r.w / 2) * s.U) * k, cy = y0 + (s.M + (r.y + r.h / 2) * s.U) * k, arm = Math.round(10 * pop) * k;
            if (home) {
              const hx = x0 + (s.M + Bld.cx(home) * s.U) * k, hy = y0 + (s.M + Bld.cy(home) * s.U) * k;
              const L = Math.hypot(cx - hx, cy - hy), n = Math.max(2, Math.floor(L / (k * 7))), upto = Math.round(n * Math.min(1, (T - 2.13) / 0.3));
              g.fillStyle = '#8e2e1e';
              for (let i = 1; i < upto; i++) {
                const q = i / n, wob = Math.sin(q * 9) * k * 6;
                g.fillRect(Math.round((hx + (cx - hx) * q - (cy - hy) / L * wob) / k) * k, Math.round((hy + (cy - hy) * q + (cx - hx) / L * wob) / k) * k, k * 2, k * 2);
              }
            }
            g.fillStyle = '#8e2e1e';
            for (let d = -arm; d <= arm; d += k) { g.fillRect(cx + d - k, cy + d - k, k * 2, k * 2); g.fillRect(cx + d - k, cy - d - k, k * 2, k * 2); }
            // THE HELD BEAT: a ring of gold light breathing round the X —
            // smooth, at the device's own resolution (R.fxRing)
            if (T > B.HOLD && T < LIFT) {
              const br = 0.5 + 0.5 * Math.sin((T - B.HOLD) * 9);
              fxCall('fxRing', g, cx, cy, arm * (1.9 + 0.25 * br) + k * 2, 0.7 + 0.3 * br, 'gold', { css: 2.2 + 0.8 * br });
            }
          }
          g.restore();
        }
        // the rolls: one at the west edge, one riding the front as it opens and as it closes
        for (const rx of [x0, x0 + un * k])
          g.drawImage(s.roller, Math.round(rx - k * 9), Math.round(y0 - k * 13), Math.round(k * 18), Math.round(dh + k * 26));
        g.imageSmoothingEnabled = sm;
      },
    },

    /* IRON — SPY IN THE HALL (allowed at peace: it is a guest, not a blow).
       Every building the rival has STANDING is marked on the player's map
       for good — its ghost written into S.map.seenB, its footprint card-lit
       (charted, never the tribe's exploration, never strike-aimable ground) —
       measured to survive every later visibility pass until real sight finds
       it gone. The origin card they drafted is said in as many words (a save
       from before the draft says so, truthfully). And for 10 days their
       PEOPLE are seen wherever they go: drawn over the fog as dim silhouettes
       with an eye over them (drawLive) and on the minimap — SHOWN, never
       tappable or orderable until the tribe's own sight reaches them (the
       tap's hit-test asks G.visibleAt, untouched), but KNOWN: a strike's
       truce question counts them (Deck.reachesRival). The rival learns
       nothing; its memory is never written. */
    spy_hall: {
      at: 'focus', DAYS: 10,
      /* where the burst lands: their town — but only where the player's map
         already holds it (their remembered hall, else the middle of what is
         remembered of theirs). A town nobody has found gets the burst in the
         middle of the screen, and the ACT carries the view there as the spy
         marks it (apply): the flight used to cut to the hidden town first and
         fly the card over a black screen of fog (the playtest's "black void").
         The deck's flight asks this before it moves anything (DeckUI._dest),
         so the view the player HAD is noted here — the act hands it back. */
      focus() {
        if (window.R && R.cam) this._camAt = { x: R.cam.x, y: R.cam.y, z: R.cam.z, t: performance.now() };
        const sb = S.map.seenB, W = CFG.W, kn = [];
        if (sb) for (const k in sb) {
          const m = sb[k];
          if (!m || m.owner !== 'A') continue;
          const sz = Bld.size(m.key), p = { x: (k % W) + sz / 2, y: ((k / W) | 0) + sz / 2 };
          if (m.key === 'tc') return p;
          kn.push(p);
        }
        if (!kn.length) return null;
        return { x: kn.reduce((a, b) => a + b.x, 0) / kn.length, y: kn.reduce((a, b) => a + b.y, 0) / kn.length };
      },
      // their town itself (the act's own ground — the marks are about to land on it)
      town() {
        const tc = Bld.tcOf('A');
        if (tc) return { x: Bld.cx(tc), y: Bld.cy(tc) };
        const bs = S.buildings.filter(b => b.owner === 'A');
        if (!bs.length) return null;
        return { x: bs.reduce((a, b) => a + Bld.cx(b), 0) / bs.length, y: bs.reduce((a, b) => a + Bld.cy(b), 0) / bs.length };
      },
      can() { return { ok: true }; },
      /* the card they drafted, in THEIR voice: an origin's headline is written
         to the player who drafts it ("your folk walk 12% faster"), so the
         spy turns it round — it is their folk, their stores */
      origin() {
        const pk = S.draft && S.draft.rival && S.draft.rival.pick;
        const cd = pk && window.Cards && Cards.DEFS && Cards.DEFS[pk.key];
        if (!cd) return null;
        let text = String(cd.text(pk.roll));
        text = text.replace(/\byours\b/g, 'theirs').replace(/\byour\b/g, 'their').replace(/\bYour\b/g, 'Their')
          .replace(/\byou\b/g, 'they').replace(/\bYou\b/g, 'They');
        return { name: cd.name, text };
      },
      /* …SAID AS A SENTENCE (the playtest: "…Caravan Master — a Trading Post
         from day one + 57 gold" read as if the PLAYER got 57 gold). An
         origin's headline is shorthand and stays the card's own words, so it
         is QUOTED, and said to be theirs: "they drafted the Caravan Master
         origin card — for them: “a Trading Post from day one + 54 gold”." */
      originLine(o) {
        if (!o) return 'they drafted no origin card: theirs is a tribe older than the draft.';
        return 'they drafted the ' + o.name + ' origin card — for them: “' + o.text + '”.';
      },
      apply() {
        const foot = [], marks = [], keep = [];
        for (const b of S.buildings) {
          if (b.owner !== 'A') continue;
          S.map.seenB[MapGen.idx(b.x, b.y)] = { key: b.key, level: b.level, owner: b.owner, tribe: b.tribe };
          const s = Bld.size(b);
          for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++)
            if (MapGen.onBoard(b.x + dx, b.y + dy)) foot.push(MapGen.idx(b.x + dx, b.y + dy));
          marks.push({ x: Bld.cx(b), y: Bld.cy(b), bx: b.x, by: b.y, s, key: b.key, lv: b.level });
          keep.push([b.x, b.y, s]);
        }
        Deck.light(foot);
        // MARKED FOR GOOD: the footprints the spy gave the map wear gold
        // brackets in the fog for the rest of the run (drawMarks) — as long
        // as the map still remembers a building of theirs standing there
        const run = Deck.run(), had = new Set((run.spied || []).map(m => m[0] + ',' + m[1]));
        run.spied = (run.spied || []).concat(keep.filter(m => !had.has(m[0] + ',' + m[1]))).slice(-this.MARKS);
        if (window.R) R.fogDirty = true;
        const was = !!Deck.timed('spy_hall');
        const e = Deck.addTimed('spy_hall', this.DAYS);
        const said = this.originLine(this.origin());
        // (the view the player had, noted as the flight asked for the focus — before this ask overwrites it)
        const c = this._camAt, home = c && performance.now() - c.t < 6000 ? c : null;
        const at = this.town() || { x: CFG.W / 2, y: CFG.H / 2 };
        marks.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
        if (window.R && R.startCardShow) {
          // the view: kept on their town through the act, then handed back
          if (Deck.view.take('spy', home)) Deck.view.aim('spy', at.x, at.y, R.cam.z, 0.62, 0, 8);
          // (reduced motion borrows nothing: the view CUTS to the town, as the deck's own flight would)
          else if (R.onScreen && R.centerOn && !R.onScreen(at.x, at.y)) R.centerOn(at.x, at.y);
          R.startCardShow('spy_hall', { x: at.x, y: at.y, marks: marks.slice(0, 80) });
        }
        sfx('cardEye');
        Deck.say('🕵 A spy sits at the rival’s fire: ' + marks.length + ' building' + (marks.length === 1 ? '' : 's') +
          ' of theirs marked on your map, ' + (was ? 'their people watched ' + this.DAYS + ' days longer' : 'their people seen wherever they go for ' + this.DAYS + ' days') +
          ' — and ' + said);
        return { ok: true, until: e.until, msg: 'Spy in the Hall: their town is on your map, and ' + said };
      },
      MARKS: 160,
      end() { G.log('🕵 The spy slips away from their fire — their people are hidden again beyond your own sight.', 'note', 5000); },
      /* THE MOMENT: an eye opens over the rival's town, looks across it, and
         every building it marks LIGHTS UP in its own colours as its gold
         brackets snap in — the town shown for a breath, then left as the
         map's memory, bracketed. The edges close in (a stepped vignette in
         the open band), the words go up, and the view goes home. */
      show: {
        ms: 3400, layers: ['world', 'sky'],
        draw(g, s, p, dt, layer) {
          const open = p < 0.06 ? 0 : p < 0.2 ? ease((p - 0.06) / 0.14) : p < 0.8 ? 1 : p < 0.92 ? 1 - ease((p - 0.8) / 0.12) : 0;
          if (layer === 'sky') {
            if (open > 0 && R.stepVignette) R.stepVignette(g, '6,8,18', open, [0.1, 0.22, 0.34, 0.46], 0.07, R.openBand ? R.openBand() : null);
            const ta = p < 0.3 ? 0 : p < 0.36 ? (p - 0.3) / 0.06 : p < 0.86 ? 1 : 1 - (p - 0.86) / 0.08;
            if (ta > 0 && R.actTitle) R.actTitle(g, 'A SPY AT THEIR FIRE', 'Their town is on your map — their people watched for ' + this.DAYS + ' days', ta);
            if (p >= 0.9 && !s.home) { s.home = 1; Deck.view.home('spy', 0); }
            return;
          }
          const TL = CFG.TILE, ex = s.x * TL, ey = (s.y - 2.4) * TL;
          // the marks: in order out from the hall, a dotted thread from the eye, a ring, the building lit
          const n = s.marks.length;
          for (let i = 0; i < n; i++) {
            const m = s.marks[i], ta = 0.14 + 0.4 * (n > 1 ? i / (n - 1) : 0), q = (p - ta) / 0.12;
            if (q < 0) continue;
            const mx = m.x * TL, my = m.y * TL;
            // the thread from the eye: a string of soft gold beads (R.fxDot),
            // reaching out as the mark is made — never 2px cells
            if (q < 1) {
              const tip = Math.min(1, q * 1.4);
              const bow = Math.min(46, Math.hypot(mx - ex, my - ey) * 0.22);
              for (let j = 0; j < 8; j++) {
                const a = tip - j * 0.04;
                if (a < 0) break;
                const tx = ex + (mx - ex) * a, ty = ey + (my - ey) * a - bow * Math.sin(a * Math.PI);
                fxCall('fxDot', g, tx, ty, 2.4 - 0.25 * j, (1 - j / 8) * (1 - q * 0.6), j ? 'gold' : 'white');
              }
              if (q > 0.62) fxCall('fxRing', g, mx, my, TL * (q - 0.6) * 2.1, 2 * (1 - q), 'gold', { squash: 0.63, css: 1.3 });
            }
            const fadeM = p > 0.9 ? c01(1 - (p - 0.9) / 0.1) : 1;
            // the building LIGHTS UP in its own colours as its brackets land,
            // and is let back down to the map's memory in hard steps
            this.flashGhost(g, m, (q < 1 ? 1 : Math.max(0, 1 - (q - 1) * 0.35)) * fadeM);
            g.globalAlpha = fadeM;
            if (m.s) this.brackets(g, m.bx, m.by, m.s, 1 - Math.min(1, q * 3));
            g.globalAlpha = 1;
          }
          if (open > 0) this.eye(g, ex, ey, open, p);
        },
      },
      /* the marked building's own picture, drawn whole over its ghost (never
         light ADDED — 'lighter' over the ground goes lime), stepped down */
      flashGhost(g, m, a) {
        a = qa(a, 4);
        if (a <= 0) return;
        const TL = CFG.TILE, set = m.key !== 'wall' && m.key !== 'gate' && Sprites.buildingA && Sprites.buildingA[m.key];
        const spr = set ? set[Math.max(0, (m.lv || 1) - 1)] : null;
        g.save(); g.globalAlpha = a;
        if (spr) R.blitBld(g, spr, m.bx * TL, m.by * TL, m.s * TL, m.s * TL);
        g.restore();
      },
      /* gold corner brackets round a footprint (tiles), snapping in from `pad`
         (0..1): each an L of gold in a fine ink edge — a mark at the device's
         own resolution (the operator's ruling on the effects), never cells */
      brackets(g, bx, by, s, pad) {
        const TL = CFG.TILE, pd = 4 * Math.max(0, pad) * TL / 8, x0 = bx * TL - pd + 1, y0 = by * TL - pd + 1, x1 = (bx + s) * TL + pd - 1, y1 = (by + s) * TL + pd - 1, L = Math.max(6, TL * 0.3);
        inked(g, () => {
          g.beginPath();
          for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
            g.moveTo(cx + sx * L, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * L);
          }
        }, '#ffd45e', 2, '#1b1410', 2);
      },
      /* MARKED FOR GOOD (the playtest: after the ten days the spied town was
         near-black ghosts, the only trace the minimap): every footprint the
         spy gave the map wears its gold brackets in the FOG for the rest of
         the run — while the map still remembers a building of theirs there
         (a ghost seen razed takes its brackets with it), and never over
         ground in sight, where the building speaks for itself. Culled to the
         camera; nothing when none are on screen. */
      drawMarks(g) {
        const L = S.deck.spied, v = view(1), sb = S.map.seenB;
        if (!L || !sb) return;
        g.globalAlpha = 0.85;
        for (const [x, y, s] of L) {
          if (!inView(v, x, y)) continue;
          const m = sb[MapGen.idx(x, y)];
          if (!m || m.owner !== 'A') continue;
          let lit = false;
          for (let dy = 0; dy < s && !lit; dy++) for (let dx = 0; dx < s; dx++) if (G.visibleAt(x + dx, y + dy)) { lit = true; break; }
          if (!lit) this.brackets(g, x, y, s, 0);
        }
        g.globalAlpha = 1;
      },
      /* an almond eye at (x, y): `hw` its half-width, `hh` its half-height
         open (world px), its iris `ir` across looking `look` (-1..1) — drawn
         as smooth paths at the device's own resolution: the white whole, the
         iris clipped by the lids, an ink rim round it all. ONE drawing for
         the great eye and the small mark over a spied soul. */
      almond(g, x, y, hw, hh, ir, look, ink) {
        const lid = () => {
          g.beginPath();
          g.moveTo(x - hw, y);
          g.bezierCurveTo(x - hw * 0.55, y - hh * 1.3, x + hw * 0.55, y - hh * 1.3, x + hw, y);
          g.bezierCurveTo(x + hw * 0.55, y + hh * 1.3, x - hw * 0.55, y + hh * 1.3, x - hw, y);
          g.closePath();
        };
        g.save();
        lid(); g.fillStyle = '#e9e2cf'; g.fill();
        if (hh > 0.3) {
          g.save(); lid(); g.clip();
          const ix = x + look * hw * 0.33;
          g.fillStyle = '#7a5418'; g.beginPath(); g.arc(ix, y, ir, 0, Math.PI * 2); g.fill();
          const gr = g.createRadialGradient(ix - ir * 0.2, y - ir * 0.25, 0, ix, y, ir * 0.8);
          gr.addColorStop(0, '#f4cc66'); gr.addColorStop(1, '#d8a838');
          g.fillStyle = gr; g.beginPath(); g.arc(ix, y, ir * 0.79, 0, Math.PI * 2); g.fill();
          if (ir > 8) {
            // Carved radial facets and an amber inner ring catch the light
            // as the gaze crosses the town. The small unit tags stay simple.
            g.lineWidth = ir * 0.042;
            for (let n = 0; n < 32; n++) {
              const a = Math.PI * n / 16 + look * 0.25, dx = Math.cos(a) * ir, dy = Math.sin(a) * ir;
              g.strokeStyle = n % 2 ? '#9f5821' : '#ffec97';
              g.beginPath(); g.moveTo(ix + dx * 0.48, y + dy * 0.48);
              g.lineTo(ix + dx * (0.62 + rnd(n, 5) * 0.2), y + dy * (0.62 + rnd(n, 5) * 0.2)); g.stroke();
            }
            g.strokeStyle = '#5b321a'; g.lineWidth = 1.7;
            g.beginPath(); g.arc(ix, y, ir * 0.84, 0, Math.PI * 2); g.stroke();
          }
          g.fillStyle = '#120c08'; g.beginPath(); g.arc(ix, y, ir * 0.44, 0, Math.PI * 2); g.fill();
          if (hh > hw * 0.3) { g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(ix - ir * 0.42, y - ir * 0.42, ir * 0.13, 0, Math.PI * 2); g.fill(); }
          g.restore();
        }
        lid(); g.lineJoin = 'round'; g.strokeStyle = '#1b1410'; g.lineWidth = ink; g.stroke();
        g.restore();
      },
      // a small eye: the mark over a spied soul
      pip(g, x, y, sc) {
        const c = 2 * (sc || 1);
        this.almond(g, x, y, c * 2.9, c * 0.95, c * 1.05, 0, c * 0.6);
      },
      /* the great eye: an almond that opens, looks, and glows gold — smooth
         paths at the device's own resolution (the operator's ruling on the
         effects; it used to be a small canvas of cells blown up
         nearest-neighbour), its white one piece at any zoom (the playtest
         found an earlier cut coming apart into a NET of squares), a halo of
         gold rays (R.fxRays) round it */
      eye(g, x, y, open, p) {
        const c = 4, HW = 12, look = p > 0.3 && p < 0.8 ? Math.sin((p - 0.3) / 0.5 * Math.PI * 2) : 0;
        const t = performance.now() / 1000, hw = c * HW, hh = c * 6 * open;
        // its halo: slender rays of gold light round it, laid flat to its own shape
        if (open > 0.02 && R.fxRays) {
          g.save();
          g.translate(x, y); g.scale(1, 0.62);
          R.fxRays(g, 0, 0, { n: 12, r0: hw * 1.5, r1: hw * 1.5 + c * 5.5, a: 0.75 * open, tone: 'gold', dir: t * 0.2, w0: 1.2, w1: 2.4, t, seed: 3, vary: 0.4, fall: 1.2 });
          g.restore();
        }
        // A lapis-and-gold eye suspended from an opening pair of wings.
        // Each feather has a dark lower edge and a lit inner bevel.
        g.save();
        g.translate(x, y); g.globalAlpha *= open;
        for (const d of [-1, 1]) {
          g.save(); g.scale(d, 1);
          for (let i = 0; i < 5; i++) {
            const length = (37 - i * 3) * ease((open - i * 0.055) / 0.76);
            const tip = 39 + length, yy = -4 + i * 3;
            const h = yy + length * (0.19 * i - 0.58) + Math.sin(p * 8 + i * 0.5);
            g.beginPath(); g.moveTo(33, yy - 4); g.quadraticCurveTo(55, yy - 5, tip, h);
            g.quadraticCurveTo(tip - 4, h + 8, 41, yy + 6); g.closePath();
            g.lineWidth = 3; g.strokeStyle = '#241723'; g.stroke();
            g.fillStyle = i % 2 ? '#316064' : '#214149'; g.fill();
            g.strokeStyle = i === 0 ? '#ffdf81' : '#c68637'; g.lineWidth = 1.2;
            g.beginPath(); g.moveTo(36, yy - 4); g.quadraticCurveTo(55, yy - 5, tip, h); g.stroke();
          }
          g.restore();
        }
        for (const d of [-1, 1]) {
          g.beginPath(); g.moveTo(-hw - 2, 0); g.quadraticCurveTo(0, d * hh * 2.54, hw + 2, 0);
          g.lineWidth = 5; g.strokeStyle = '#251824'; g.stroke();
          g.lineWidth = 2.8; g.strokeStyle = d < 0 ? '#ffde86' : '#c58332'; g.stroke();
          const cy = d * (hh * 1.23 + 1), r = d < 0 ? 6 : 4;
          g.beginPath(); g.moveTo(0, cy - r * 1.25); g.lineTo(r, cy);
          g.lineTo(0, cy + r * 1.25); g.lineTo(-r, cy); g.closePath();
          g.fillStyle = '#4fc8be'; g.fill(); g.strokeStyle = '#53341e'; g.stroke();
        }
        g.restore();
        this.almond(g, x, y, hw, hh, c * 4.6, look, 3.2);
      },
      /* THEIR PEOPLE, SEEN THROUGH THE FOG: every rival soul the tribe's own
         sight does not reach is drawn over the fog as ITSELF — its own sprite
         and box, at 60%, inside a dark outline so it reads off any ground —
         with a small eye over it, fading in and out with the card (the
         playtest: flat maroon blobs read as placeholders). Culled to the
         camera; the outlined frames are cut once per frame of art (a WeakMap,
         render state). */
      _sil: new WeakMap(),
      outlined(img) {
        let c = this._sil.get(img);
        if (c) return c;
        const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
        if (!w || !h) return null;
        const ink = document.createElement('canvas'); ink.width = w; ink.height = h;
        const iq = ink.getContext('2d');
        iq.drawImage(img, 0, 0);
        iq.globalCompositeOperation = 'source-in';
        iq.fillStyle = '#120c10'; iq.fillRect(0, 0, w, h);
        c = document.createElement('canvas'); c.width = w; c.height = h;
        const q = c.getContext('2d');
        const o = Math.max(1, Math.round(w / 48));   // about one world pixel
        for (const [dx, dy] of [[o, 0], [-o, 0], [0, o], [0, -o], [o, o], [-o, -o], [o, -o], [-o, o]]) q.drawImage(ink, dx, dy);
        q.drawImage(img, 0, 0);
        this._sil.set(img, c);
        return c;
      },
      drawLive(g, e) {
        const now = Deck.now(), TL = CFG.TILE, v = view(1.5);
        const fade = c01(Math.min(1, (now - e.from) / 0.08, (e.until - now) / 0.08));
        if (fade <= 0) return;
        for (const u of S.units) {
          if (u.owner !== 'A' || !inView(v, u.x, u.y) || G.visibleAt(u.x | 0, u.y | 0)) continue;
          const B = R.unitBox(u), img = R.unitSprite(u), sp = img && this.outlined(img);
          if (!sp) continue;
          const D = R.frameBox(u, img, B), top = R.frameTop(u.y, B, D);
          g.globalAlpha = 0.6 * fade;
          g.drawImage(sp, u.x * TL - D / 2, top, D, D);
          g.globalAlpha = fade;
          this.pip(g, u.x * TL, top + D * 0.08, 1);
          g.globalAlpha = 1;
        }
      },
    },

    /* IMPERIAL — BARBARIAN PACT (deniable: the wilds fight the rival, the
       truce stands): the next 3 barbarian war bands march on the rival. Three
       charges in S.deck.charges.pact (a second pact adds three more), spent in
       Combat.maybeWave as a band musters toward the RIVAL — over land where
       its fight net reaches the rival's town, or by longboat to its shore.
       It NEVER turns a band onto the player: while the wilds are sparing a
       beaten rival (G.barbEase('A')) the bands WAIT — no muster that day, not
       one draw, the charge kept — but only for Deck.PACT_WAIT days past the
       wave's day: then that wave runs its ordinary course (the charge still
       kept, the log saying why), so a pact is three bands and never a shield
       held open for as long as the rival stays down. A band that cannot
       reach the rival at all scatters into the wilds — one of the three,
       spent and said (Deck.pactLost). Each band that turns is told at
       every difficulty (a war drum and a log line), because the player
       bought it; the muster's whereabouts are never said. */
    barbarian_pact: {
      at: 'tc', N: 3,
      narrates: true,   // its act letters its words (THE PACT IS SEALED): no landing toast over it
      /* the bands still owed are a running card: they wear a chip on the
         strip (DeckUI._timers) — the count where a timer's days would be,
         the ring a card's worth — kept under 'pact', which the strip maps
         back to this card. Without it three charges ran unseen and uncounted. */
      chargeKey: 'pact',
      chip(n) {
        n = n | 0;
        return n > 0 ? { label: '×' + n, frac: Math.min(1, n / this.N), words: n + (n === 1 ? ' war band' : ' war bands') } : null;
      },
      can() { this.sealArt(); return { ok: true }; },   // (the seal's art is fetched while the card is in the hand)
      apply() {
        const c = Deck.run().charges, again = (c.pact || 0) > 0;
        c.pact = (c.pact || 0) + this.N;
        const tc = Bld.tcOf('P');
        // the signal fire burns on the GROUND beside the hall (never on its
        // roof — a fire on a building is the game's one unprompted alarm)
        if (window.R && R.startCardShow) {
          const sz = tc ? Bld.size(tc) : 0;
          R.startCardShow('barbarian_pact', tc ? { x: Bld.cx(tc), y: Bld.cy(tc), fx: tc.x + sz + 0.55, fy: tc.y + sz - 0.35 } : {});
        }
        sfx('cardDrums');
        Deck.say(again ? '🥁 The pact is sealed again: the next ' + c.pact + ' barbarian war bands will march on the rival instead of you.'
          : '🥁 Gold for the wolves: the next ' + this.N + ' barbarian war bands will march on the rival instead of you.');
        return { ok: true };
      },
      /* THE MOMENT: four war-drum strokes. On every stroke the edges of the
         open band pulse red (a stepped vignette on all four sides — drawn edge
         to edge the top and bottom lay under the HUD and the sides read as
         stray bars), the ground shakes and a ring of red dots rolls out from
         the hall; a signal fire springs up beside it and throws a column of
         RED smoke into the sky; and on the last stroke the pact is SEALED over
         the screen — the card's own clasped forearms in a round seal (the
         playtest: the old stamp was "a crude palm", a flat hand that read as
         "stop") — under the words. A band turning later gets two strokes, a
         red WAR BANNER over the band itself as it marches, and a ping on the
         minimap where it goes (no stamp: the muster is not the player's). */
      BEATS: [0.08, 0.28, 0.48, 0.57],
      TURN_BEATS: [0.17, 0.71],   // a turning band's two strokes (seconds)
      TURN_S: 30,                 // …and how long its banner flies (s, or until the band is gone)
      /* THE SEAL: the card's own art (Deck.artUrl — the face's file), the
         clasp cut out in a disc round SEAL's centre, one art pixel a cell,
         ringed in ink, a gold band lit from the upper left and ink again;
         blown up nearest-neighbour at a whole number. Until the art decodes
         the seal stands down and the words carry the stroke alone. */
      SEAL: { cx: 70, cy: 86, r: 39, band: 8 },
      _seal: null, _sealImg: null,
      sealArt() {
        if (this._seal) return this._seal;
        let im = this._sealImg;
        if (!im) { im = this._sealImg = new Image(); im.src = Deck.artUrl ? Deck.artUrl('barbarian_pact') : 'assets/cards/art/barbarian_pact.png'; }
        if (!im.complete || !im.naturalWidth) return null;
        const { cx, cy, r, band } = this.SEAL, R0 = r + band, N = R0 * 2, F = FIRE();
        const c = document.createElement('canvas'); c.width = N; c.height = N;
        const q = c.getContext('2d');
        q.imageSmoothingEnabled = false;
        q.drawImage(im, R0 - cx, R0 - cy);
        // keep the art inside the disc only (rows of whole pixels: a hard
        // edge) — ONE fill of all the rows: destination-in clears everything
        // outside each shape it is handed, so a fill a row would keep one row
        q.globalCompositeOperation = 'destination-in';
        q.fillStyle = '#000';
        q.beginPath();
        for (let y = 0; y < N; y++) {
          const dy = y + 0.5 - R0;
          if (Math.abs(dy) > r) continue;
          const dx = Math.floor(Math.sqrt(r * r - dy * dy));
          q.rect(R0 - dx, y, dx * 2, 1);
        }
        q.fill();
        q.globalCompositeOperation = 'source-over';
        // the ring: ink, gold lit toward the upper left, ink
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const dx = x + 0.5 - R0, dy = y + 0.5 - R0, d = Math.hypot(dx, dy);
          if (d <= r || d > R0) continue;
          const k = d - r, lit = (-dx - dy) / (d * Math.SQRT2);
          const angle = Math.atan2(dy, dx);
          const rivet = Math.cos(angle * 16) > 0.80 && k > 3 && k < 6;
          const gold = lit > 0.44 ? F[3] : lit > -0.35 ? F[2] : '#a96322';
          q.fillStyle = k < 1 || k > 7 ? '#24111a' : k < 2 || k > 6 ? gold :
            rivet ? (k < 4.6 ? '#ffeeaa' : '#b87328') :
            k < 3 || k > 5.6 ? '#70202a' : (lit > 0 ? '#c44028' : '#9b2d20');
          q.fillRect(x, y, 1, 1);
        }
        return (this._seal = c);
      },
      /* …and the seal going: never a translucent seal over the world (two
         half-there pictures read as a ghost) — it DISSOLVES, a 2x2 Bayer
         step at a time, `lv` 1..3 of its pixels kept per four (cached) */
      _sealD: null,
      sealDither(lv) {
        const base = this.sealArt();
        if (!base || lv >= 4) return base;
        const D = this._sealD || (this._sealD = {});
        if (D[lv]) return D[lv];
        const N = base.width, c = document.createElement('canvas'); c.width = N; c.height = N;
        const q = c.getContext('2d'), BAY = [0, 2, 3, 1];
        q.drawImage(base, 0, 0);
        q.globalCompositeOperation = 'destination-in';
        q.beginPath();
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (BAY[(x & 1) + (y & 1) * 2] < lv) q.rect(x, y, 1, 1);
        q.fill();
        return (D[lv] = c);
      },
      show: {
        ms: 3400, layers: ['world', 'sky'],
        draw(g, s, p, dt, layer) {
          const turn = !!s.turn;
          // the strokes: a fraction of the act, or a turning band's seconds
          const beatQ = (b, len) => turn ? (s.t - this.TURN_BEATS[b]) / (len * 1.7) : (p - this.BEATS[b]) / len;
          const nb = turn ? this.TURN_BEATS.length : this.BEATS.length;
          if (layer === 'world') {
            if (turn) { this.banner(g, s); return; }
            if (s.x == null) return;
            // the drum rolling out across the ground, a ring per stroke
            const TL = CFG.TILE;
            for (let b = 0; b < nb; b++) {
              const q = beatQ(b, 0.22);
              if (q < 0 || q > 1) continue;
              // a ring of the drum's red light rolling out over the ground, a
              // fainter ring of firelight inside it — smooth, thinning as they
              // go (R.fxRing), never rings of cells
              fxCall('fxRing', g, s.x * TL, s.y * TL + TL * 0.4, TL * (0.8 + 5.5 * ease(q)), 0.9 * (1 - q), WAR_RED, { squash: 0.5, css: 1.2 + 3 * (1 - q) });
              fxCall('fxRing', g, s.x * TL, s.y * TL + TL * 0.4, TL * (0.6 + 4.2 * ease(q)), 0.6 * (1 - q), 'bronze', { squash: 0.5, css: 0.9 + 1.6 * (1 - q) });
            }
            this.smoke(g, s, p);
            return;
          }
          s.hit = s.hit || {};
          for (let b = 0; b < nb; b++) {
            const q = beatQ(b, 0.16);
            if (q < 0 || q > 1) continue;
            if (!s.hit[b]) { s.hit[b] = 1; if (R.shakeAt) R.shakeAt(b === nb - 1 ? 8 : 4, 0.35); }
            if (R.stepVignette) R.stepVignette(g, '120,18,12', (1 - q) * (1 - q), [0.12, 0.26, 0.4, 0.54], 0.085, R.openBand ? R.openBand() : null);
          }
          if (!turn) this.stamp(g, s, p, R.cv.width, R.cv.height);
          // a turning band's own short drum, in words for the eye that missed the toast
          else if (s.t < 2.4 && R.actTitle) R.actTitle(g, 'THE PACT HOLDS', 'A war band turns on the rival', s.t < 0.15 ? s.t / 0.15 : s.t > 2 ? (2.4 - s.t) / 0.4 : 1);
        },
      },
      // the pact, sealed: the clasp in its seal slammed down on the last stroke, and the words
      stamp(g, s, p, W, H) {
        const t0 = this.BEATS[3], q = (p - t0) / 0.05;
        if (q < 0 || p > 0.97) return;
        const fade = p < 0.84 ? 1 : 1 - (p - 0.84) / 0.13;
        const dpr = R.dpr || 1, N = (this.SEAL.r + this.SEAL.band) * 2, art = this.sealDither(Math.ceil(Math.max(0, fade) * 4));
        // the world goes still under it (smoothly — no strength stepped in sixths)
        g.fillStyle = rgba('14,6,3', 0.42 * fade * Math.min(1, q));
        g.fillRect(0, 0, W, H);
        let foot = R.actTitleTop ? R.actTitleTop() : H * 0.2;
        if (art) {
          // a whole number of device px a cell (never scaled to tell the
          // story), SLAMMED DOWN from above onto its place, the words under it
          const B = R.openBand ? R.openBand() : { y0: 0, y1: H };
          const cell = Math.max(2, Math.floor(Math.min(W * 0.51, (B.y1 - B.y0) * 0.34) / N)), base = cell;
          const D = N * cell, x0 = Math.round(W / 2 - D / 2);
          const bounce = q > 1 && q < 2.3 ? Math.sin((q - 1) / 1.3 * Math.PI) * 0.055 : 0;
          const y0 = Math.round(foot - (1 - ease(q) + bounce) * D * 0.5);
          // A pair of notched pennants spreads out on impact. Keep the clasp
          // in the middle at its integer pixel scale throughout the motion.
          if (q > 0.46) {
            const open = ease((q - 0.46) * 0.86);
            g.save(); g.translate(W / 2, y0 + D / 2); g.globalAlpha *= fade;
            for (const sign of [-1, 1]) {
              g.save(); g.scale(sign * cell, cell);
              const r = 37 + Math.min(44, W / (cell * 2) - 40) * open, shift = Math.sin(q * 1.6) * (1 - open) * 7;
              g.beginPath(); g.moveTo(27, -10); g.lineTo(r, -14 + shift);
              g.lineTo(r - 8, shift); g.lineTo(r, 14 + shift); g.lineTo(27, 10); g.closePath();
              g.strokeStyle = '#1f111a'; g.lineWidth = 2.5; g.stroke();
              g.fillStyle = '#8e1c12'; g.fill(); g.clip();
              g.fillStyle = '#b8301c'; g.fillRect(38, -12, r - 38, 10);
              g.fillStyle = '#661522'; g.fillRect(38, -14, 11, 28);
              g.fillStyle = '#da6540'; g.fillRect(49, -12, 2, 22);
              g.fillStyle = '#eaad4d'; g.fillRect(38, -10, r - 38, 1); g.fillRect(38, 9, r - 38, 1);
              g.strokeStyle = '#fed677'; g.lineWidth = 1.2;
              g.beginPath(); g.moveTo(55, -5); g.lineTo(62, 0); g.lineTo(55, 5); g.lineTo(49, 0); g.closePath(); g.stroke();
              g.restore();
            }
            g.restore();
          }
          const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
          g.drawImage(art, x0, y0, D, D);
          g.imageSmoothingEnabled = sm;
          // the ochre thrown wide on the slam: flecks flying out from the rim,
          // each a round drop with its streak (R.fxDrop) — the seal is the
          // card's own art, the splash of paint off it is not cells
          if (q < 3) {
            const cz = Math.max(2, base), fq = Math.min(1, q);
            for (let k = 0; k < 28; k++) {
              const an = k / 28 * Math.PI * 2 + 0.3, rr = (D * 0.5 + cz * 6 * fq) * (0.92 + 0.3 * rnd(k, 5));
              fxCall('fxDrop', g, W / 2 + Math.cos(an) * rr, y0 + D * 0.5 + Math.sin(an) * rr, Math.cos(an) * cz * 60 * (1 - fq * 0.6), Math.sin(an) * cz * 60 * (1 - fq * 0.6),
                cz * (0.45 + 0.25 * rnd(k, 9)), '#b0331f', fade * (q < 2 ? 1 : 3 - q));
            }
          }
          foot = foot + D + 10 * dpr;
        }
        // the words
        const left = (S.deck && S.deck.charges && S.deck.charges.pact) || 3;
        if (R.actTitle) R.actTitle(g, 'THE PACT IS SEALED', 'The next ' + left + ' war band' + (left === 1 ? '' : 's') + ' march on the rival', fade * Math.min(1, q * 2), { y: foot });
      },
      /* A WAR BANNER OVER THE BAND THE PACT TURNED (the playtest: "all you
         get is a toast"): red cloth on a pole above the band's foremost soul
         — the one nearest the band's middle — fluttering in six hard
         frames, the pact's gold clasp sewn on it. Over ground in sight only
         (the fog is the fog); gone with the band. */
      bandOf(s) {
        const out = [];
        for (const id of s.ids || []) { const u = Units.get(id); if (u && u.hp > 0) out.push(u); }
        return out;
      },
      banner(g, s) {
        const band = this.bandOf(s);
        if (!band.length || s.t > this.TURN_S) return;
        const mx = band.reduce((a, u) => a + u.x, 0) / band.length, my = band.reduce((a, u) => a + u.y, 0) / band.length;
        let lead = band[0];
        for (const u of band) if (Math.hypot(u.x - mx, u.y - my) < Math.hypot(lead.x - mx, lead.y - my)) lead = u;
        if (!G.visibleAt(lead.x | 0, lead.y | 0)) return;
        const TL = CFG.TILE, img = R.unitSprite && R.unitSprite(lead), B = R.unitBox(lead), D = img ? R.frameBox(lead, img, B) : TL;
        const top = img ? R.frameTop(lead.y, B, D) : lead.y * TL - TL;
        const x = snap(lead.x * TL), y = snap(top + D * 0.1), fr = ((s.t * 9) | 0) % 6, F = FIRE();
        const a = s.t < 0.3 ? s.t / 0.3 : Math.min(1, (this.TURN_S - s.t) / 1);
        g.globalAlpha = qa(a, 4);
        g.fillStyle = '#2a1a10'; g.fillRect(x - 1, y - 30, 2, 30);                 // the pole
        g.fillStyle = F[2]; g.fillRect(x - 2, y - 32, 4, 2);                       // its gold cap
        for (let i = 0; i < 20; i++) {
          const wave = Math.sin(i * 0.32 - fr * Math.PI / 3);
          const yy = y - 28 + Math.round(i * 0.12 * wave);
          const h = 15 - Math.max(0, i - 13) * 2, t = yy + Math.floor((15 - h) / 2);
          g.fillStyle = '#241621'; g.fillRect(x + i + 1, t - 1, 1, h + 2);
          g.fillStyle = wave < -0.25 ? '#5a120c' : wave < 0.35 ? '#8e1c12' : '#b8301c';
          g.fillRect(x + i + 1, t, 1, h);
          g.fillStyle = '#cc7429'; g.fillRect(x + i + 1, t, 1, 1);
        }
        g.fillStyle = F[3]; g.fillRect(x + 5, y - 22, 8, 2);
        g.fillRect(x + 6, y - 25, 2, 7); g.fillRect(x + 10, y - 24, 2, 7);
        g.globalAlpha = 1;
      },
      /* …AND ON THE MINIMAP (Deck.drawMini): a ping where the band marches —
         rings of hard squares rolling out of it — and, where the player's map
         remembers the rival's hall, a dotted trail toward it. Never toward a
         hall the player has not seen (the fog is the fog). */
      ping(g, s) {
        const band = this.bandOf(s);
        if (!band.length || s.t > this.TURN_S) return;
        const mx = band.reduce((a, u) => a + u.x, 0) / band.length * 2, my = band.reduce((a, u) => a + u.y, 0) / band.length * 2;
        const k = (s.t * 1.2) % 1, r = 4 + k * 9;
        g.fillStyle = k < 0.5 ? '#ff5a3a' : '#b8301c';
        for (let i = 0; i < 14; i++) { const an = i / 14 * Math.PI * 2; g.fillRect(Math.round(mx + Math.cos(an) * r) - 1, Math.round(my + Math.sin(an) * r) - 1, 2, 2); }
        g.fillStyle = '#ffe9a0'; g.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 3, 3);
        const sb = S.map.seenB, W = CFG.W;
        let hall = null;
        if (sb) for (const key in sb) { const m = sb[key]; if (m && m.owner === 'A' && m.key === 'tc') { hall = { x: (key % W) + 1, y: ((key / W) | 0) + 1 }; break; } }
        if (!hall) return;
        const hx = hall.x * 2, hy = hall.y * 2, L = Math.hypot(hx - mx, hy - my), n = Math.floor(L / 4);
        g.fillStyle = '#d8462a';
        for (let i = 1; i < n; i++) if ((i + ((s.t * 8) | 0)) % 2 === 0) g.fillRect(Math.round(mx + (hx - mx) * i / n) - 1, Math.round(my + (hy - my) * i / n) - 1, 2, 2);
      },
      // the signal fire beside the hall, and its column of red smoke
      smoke(g, s, p) {
        const TL = CFG.TILE, x0 = (s.fx != null ? s.fx : s.x) * TL, y0 = (s.fy != null ? s.fy : s.y) * TL, T0 = s.t;
        const v = view(3);
        if (!inView(v, x0 / TL, y0 / TL)) return;
        fireBed(g, x0, y0 + 2);
        const life = p < 0.08 ? ease(p / 0.08) : p < 0.85 ? 1 : 1 - (p - 0.85) / 0.15;
        if (life > 0) {
          flame(g, x0 - 5, y0, TL * 0.95 * life, TL * 0.36, T0, 3.3);
          flame(g, x0 + 5, y0, TL * 0.8 * life, TL * 0.32, T0 * 1.13, 5.9);
          flame(g, x0, y0, TL * 1.3 * life, TL * 0.42, T0 * 0.91, 1.1);
        }
        // the column of red smoke: soft puffs (R.fxPuff) rising and spreading,
        // drifting east, cooling from the fire's red to a dull brown as they
        // climb — smooth, at the device's own resolution, never discs of cells
        const mix = (a, b, k) => a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(',');
        for (let i = 0; i < 30; i++) {
          const t0 = (i / 30) * 2.6, age = T0 - t0;
          if (age < 0 || age > 2.4) continue;
          const q = age / 2.4, sway = Math.sin(age * 1.6 + i * 1.3) * (3 + q * 14) + q * q * TL * 1.2;
          const px = x0 + sway, py = y0 - TL * 0.9 - q * TL * 6, r = 4 + q * 16;
          const col = q < 0.4 ? mix([192, 48, 28], [150, 42, 28], q / 0.4) : mix([150, 42, 28], [110, 54, 48], Math.min(1, (q - 0.4) / 0.4));
          fxCall('fxPuff', g, px, py, r * 1.35, col, (q < 0.12 ? q / 0.12 : 1) * (1 - q) * 0.9);
          if (i % 4 === 0 && q < 0.5) fxCall('fxDot', g, px + r * 0.3, py - r * 0.2, 0.9, 1 - q * 2, 'gold');
        }
      },
    },

    /* ENLIGHTENMENT — THE SWALLOWED SUN (deniable: the truce stands): for 4
       game days the sun is dark over the RIVAL alone. They SEE half as far —
       their own vision (AI.updateVision asks G.sightIn with the owner; the
       hall and level-3 towers keep their sight, the eclipse's own rule); they
       STRIKE 30% softer — every unit blow (Units.effAtk) AND the two blows
       that never pass through it, an engine's bldAtk (Combat.bldAtkOf) and a
       tower's or War Camp's own arrow (lv.atk), through Deck.mult ('atk',
       'bldAtk', 'towerAtk'); they MUSTER NO WAR BAND — one predicate
       (AI.sunHush) shuts every road to a fight in AI.daily: the storm, the
       campaign and its second front, the ordinary raid, the purge, the hunt,
       the harass sorties and the wonder alarm; and every one of their people
       not already fighting STOPS AND STARES (G.eclipseAwe, generalised per
       owner). The player's people, forewarned, work on. The world's own
       eclipse is never driven: G.eclipseDark() stays 0, so the war bands
       still muster and the predators keep their distance from the towns. */
    swallowed_sun: {
      at: 'focus', DAYS: 4, SOFT: 0.7,
      narrates: true,   // its act letters its words (THEIR SUN IS SWALLOWED): no landing toast over it
      mult: {
        atk(owner) { return owner === 'A' ? this.SOFT : 1; },
        bldAtk(owner) { return owner === 'A' ? this.SOFT : 1; },
        towerAtk(owner) { return owner === 'A' ? this.SOFT : 1; },
      },
      // the rival's known ground (what the dusk lies over), centred: no read of what is hidden
      known() {
        const out = [], sb = S.map.seenB, W = CFG.W;
        if (sb) for (const k in sb) {
          const m = sb[k];
          if (!m || m.owner !== 'A') continue;
          const s = Bld.size(m.key);
          out.push({ x: (k % W) + s / 2, y: ((k / W) | 0) + s / 2 });
        }
        return out;
      },
      focus() {
        const kn = this.known();
        if (!kn.length) return null;
        return { x: kn.reduce((a, b) => a + b.x, 0) / kn.length, y: kn.reduce((a, b) => a + b.y, 0) / kn.length };
      },
      can() { return { ok: true }; },
      apply() {
        const was = !!Deck.timed('swallowed_sun');
        const e = Deck.addTimed('swallowed_sun', this.DAYS);
        if (window.R && R.startCardShow) R.startCardShow('swallowed_sun', {});
        sfx('cardDrone');
        Deck.say(was ? '🌑 Their dark deepens: ' + this.DAYS + ' more days without a sun.'
          : '🌑 The sun goes dark over the rival for ' + this.DAYS + ' days: they see half as far, strike 30% softer, muster no war band, and every one of their people not already fighting stops to stare at the sky. Your people, forewarned, work on.');
        return { ok: true, until: e.until };
      },
      end() { G.log('☀️ The sun comes back to the rival, a sliver at a time — their people take up their tools again.', 'note', 5000); },

      /* THE SUN IN THE SKY, at the device's own resolution (the operator's
         ruling on the effects, 2026-10-27: "higher pixel count" — it used to
         be 48 art px blown up nearest-neighbour). Drawn straight onto the
         sky at (cx, cy), `k` device px to each of its old art px (the disc is
         12 of them across its radius): a day sun's glow, short turning rays
         and a smooth disc from a cream heart to its gold limb; at totality
         the corona — silver streamers round the black disc, gold ones in the
         held `blaze`, a pearly inner ring — all through the shared light
         helpers (R.fxGlow / fxRays / fxRing, their hue tied to their light,
         so it is gold over the meadow, never lime); and the MOON, a dark disc
         sliding in from the east `off` art px, seen on a day sky only where it
         covers the sun. `a` 0..1 its strength. Guarded on every method it
         calls. Render only; no state, no RNG. (The world's own eclipse —
         R.drawEclipseSky, its hard pixel limb a ruling of its own — is a
         different drawing and is not touched.) */
      RS: 12,
      CORONA: { hue: '#c8d2ea', faint: '#b4bfda', ramp: ['#8f9cc4', '#c4cfee', '#e8eeff', '#ffffff'], hot: '#ffffff' },
      // Small sunspots and crater shadows, cached at 2x the usual disc size.
      // The moon's markings follow the occluding body during first contact.
      surface(moon) {
        const key = moon ? '_moon' : '_sun';
        if (this[key]) return this[key];
        const c = document.createElement('canvas'); c.width = c.height = 384;
        const q = c.getContext('2d');
        q.translate(192, 192);
        for (let i = 0; i < (moon ? 66 : 480); i++) {
          const t = rnd(i, 61) * 6.283, d = Math.sqrt(rnd(i, 31)) * 190;
          const x = d * Math.cos(t), y = d * Math.sin(t);
          const radius = Math.min(190 - d, (moon ? 2 : 4) + rnd(i, 89) ** 4 * (moon ? 27 : 14));
          if (radius < 1) continue;
          const edge = Math.max(0.26, Math.sqrt(1 - (d / 192) ** 2));
          q.save(); q.translate(x, y); q.rotate(t); q.scale(edge, 1);
          q.beginPath(); q.arc(0, 0, radius, 0, 2 * Math.PI);
          q.fillStyle = moon ? 'rgba(8,5,21,.28)' : i % 2 ? 'rgba(255,119,12,.09)' : 'rgba(255,255,202,.24)';
          q.fill();
          if (moon) {
            q.strokeStyle = 'rgba(152,157,200,.14)'; q.lineWidth = 2.3;
            q.beginPath(); q.arc(0, 0, radius, 0.39 - t, 2.4 - t); q.stroke();
          }
          q.restore();
        }
        return (this[key] = c);
      },
      sunDraw(g, cx, cy, k, off, total, blaze, now, a) {
        if (!(a > 0.01) || !R.fxGlow || !R.fxRays || !R.fxRing) return;
        const RS = this.RS * k, TAU = Math.PI * 2;
        if (!total) {
          // a day sun: its light, eight short rays turning, the disc
          R.fxGlow(g, cx, cy, RS * 2, 0.7 * a, 'gold', { soft: 2.4 });
          // A row of fine looping prominences lifts from the edge of the
          // disc. Their roots stay fixed and their tips curl into the corona.
          g.save(); g.translate(cx, cy); g.lineCap = 'round';
          for (let i = 0; i < 27; i++) {
            const q = rnd(i, 107), h = RS * (1.11 + q ** 3 * 0.32 + 0.06 * Math.sin(now * 3 + i));
            g.save(); g.rotate(TAU * rnd(i, 209) + now * 0.043);
            g.beginPath(); g.moveTo(0.98 * RS, -0.12 * RS);
            g.bezierCurveTo(h, -0.24 * RS, h + RS * 0.08, RS * (0.01 - 0.27 * q), RS * 0.98, 0.09 * RS);
            g.strokeStyle = rgba('255,114,19', 0.52 * a); g.lineWidth = k * (0.48 + q * 0.43); g.stroke();
            g.strokeStyle = rgba('255,236,143', 0.82 * a); g.lineWidth = k * 0.17; g.stroke();
            g.restore();
          }
          g.restore();
          const gr = g.createRadialGradient(cx - RS * 0.22, cy - RS * 0.22, 0, cx, cy, RS * 1.08);
          for (const [u, c] of [[0, '#fff7da'], [0.42, '#ffe590'], [0.78, '#ffd35a'], [0.92, '#f7b43e'], [1, '#e8942a']]) gr.addColorStop(u, R._fxC(c, a));
          g.save(); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, RS * 1.08, 0, TAU); g.fill();
          g.globalAlpha *= a; g.imageSmoothingEnabled = true;
          g.drawImage(this.surface(false), cx - RS, cy - RS, RS * 2, RS * 2); g.restore();
        } else {
          // the corona round the black disc: streamers, a gold blaze, a pearly ring, a breath of light
          const br = 0.78 + 0.22 * Math.sin(now * 1.7);
          R.fxGlow(g, cx, cy, RS * 2, 0.5 * a * br, this.CORONA, { soft: 2.6 });
          R.fxRays(g, cx, cy, { n: 44, r0: RS * 0.98, r1: RS * (1.62 + 0.28 * blaze), a: 0.9 * a * br, tone: this.CORONA, dir: now * 0.05, w0: k * 0.6, w1: k * 0.22, t: now, seed: 11, vary: 0.8, fall: 1.25 });
          if (blaze > 0.05) R.fxRays(g, cx, cy, { n: 14, r0: RS * 1.0, r1: RS * (1.3 + 0.55 * blaze), a: 0.85 * a * blaze, tone: 'gold', dir: now * 0.05 + 0.11, w0: k * 0.7, w1: k * 0.25, t: now, seed: 17, vary: 0.6, fall: 1.3 });
          R.fxRing(g, cx, cy, RS * 1.03, 0.95 * a, this.CORONA, { w: k * 1.05 });
        }
        // the moon: on a day sky it is seen only where it covers the sun
        const mx = cx + off * k;
        g.save();
        if (!total) { g.beginPath(); g.arc(cx, cy, RS * 1.085, 0, TAU); g.clip(); }
        const mg = g.createRadialGradient(mx - RS * 0.35, cy - RS * 0.35, RS * 0.1, mx, cy, RS);
        for (const [u, c] of [[0, '#2a2640'], [0.75, '#1d1a2b'], [1, '#141120']]) mg.addColorStop(u, R._fxC(c, a));
        g.fillStyle = mg; g.beginPath(); g.arc(mx, cy, RS, 0, TAU); g.fill();
        g.globalAlpha *= a; g.imageSmoothingEnabled = true;
        g.drawImage(this.surface(true), mx - RS, cy - RS, RS * 2, RS * 2);
        g.restore();
      },
      /* where the great sun stands for the act: under the toasts and the
         minimap (R.actTitleTop — the playtest found its corona cutting
         through a toast and the title's own letters), `k` device px to each
         of its old art px (no longer a whole number: it is no longer cells),
         the title under it. Everything it throws stays inside its 48k box. */
      sunSpot() {
        const W = R.cv.width, H = R.cv.height, top = R.actTitleTop ? R.actTitleTop() : H * 0.12;
        const B = R.openBand ? R.openBand() : { y0: 0, y1: H };
        const k = Math.max(4, Math.min(W * 0.46, (B.y1 - top) * 0.42) / 48);
        return { k, x: W / 2 - 24 * k, y: Math.round(top) };
      },
      /* THE MOMENT: the sun stands huge in the sky and the MOON'S SHADOW rolls
         in across the screen from the west — its curved leading limb, a soft
         penumbra ahead of the umbra — while the moon bites the sun from the
         east. The diamond ring flashes; at totality the world HOLDS (a shake,
         the drone's floor dropping out, the birds thrown up), the corona
         blazes, the stars come out under the umbra — SCATTERED, never in rows
         or rings (the playtest read the old burst of dotted rings and a
         lattice of stars as a dashed UI ring) — over the board only, never in
         the off-map black (the eclipse's rule), and the words go up. Then the
         trailing limb lets the light back and the sun shrinks away with it:
         no small black sun is left hanging over the map for the four days (it
         read as a hole in the map; the HUD's chip carries the count).
         THE CARD'S SKY IS SMOOTH (the operator's ruling on the effects): the
         limb is a soft radial falloff, the sun and its corona are drawn at
         the device's own resolution, a star is a soft point of light, and
         nothing is laid in the off-map black — the shadow is clipped to the
         board too. (The WORLD's eclipse keeps its own ruling — "a hard pixel
         curve" — R.drawEclipse; it is a different drawing, untouched.)
         Nothing is light ADDED ('lighter'). */
      SWEEP: { in0: 0.3, in1: 2.0, out0: 4.2, out1: 5.4,
               // the shadow's falloff out from its middle: [share of its radius, darkness]
               prof: [[0, 0.62], [0.96, 0.62], [1, 0.52], [1.05, 0.3], [1.1, 0.16], [1.16, 0.06], [1.2, 0]] },
      STARS: 120,
      // a scattered field: each star's spot from a full-avalanche hash of its own index
      starAt(i, W, H) {
        const a = hash(Math.imul(i + 17, 0x9e3779b1) ^ 0x5bd1e995), b = hash(Math.imul(i + 91, 0x85ebca6b) ^ a);
        return { x: a / 4294967296 * W, y: b / 4294967296 * H, big: (b & 7) === 0, gold: (a & 3) === 0, tw: (a >>> 8) & 7 };
      },
      // the board on the screen (device px): the dark and the stars are laid there only
      boardBox() {
        const B = R.boardPx(), z = R.cam.z * (R.dpr || 1);
        return { x0: (B.x0 - R.cam.x) * z, y0: (B.y0 - R.cam.y) * z, x1: (B.x1 - R.cam.x) * z, y1: (B.y1 - R.cam.y) * z };
      },
      // the moon's shadow: one smooth radial falloff from its middle, laid on the board only
      shadow(g, cx, cy, Rr, W, H) {
        const P = this.SWEEP.prof, Rm = Rr * P[P.length - 1][0], bb = this.boardBox();
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, Rm);
        for (const [u, al] of P) gr.addColorStop(Math.min(1, u * Rr / Rm), 'rgba(8,10,32,' + al.toFixed(3) + ')');
        g.save();
        g.beginPath(); g.rect(Math.max(0, bb.x0), Math.max(0, bb.y0), Math.min(W, bb.x1) - Math.max(0, bb.x0), Math.min(H, bb.y1) - Math.max(0, bb.y0)); g.clip();
        g.fillStyle = gr;
        g.fillRect(Math.max(0, cx - Rm), Math.max(0, cy - Rm), Math.min(W, cx + Rm) - Math.max(0, cx - Rm), Math.min(H, cy + Rm) - Math.max(0, cy - Rm));
        g.restore();
      },
      /* a star: a soft point of light with a white-hot heart, drawn once
         into a small canvas per colour and laid DOWN to its few device px
         with smoothing (never blown up) — cached, render state only */
      _star: {},
      starSprite(col) {
        let c = this._star[col];
        if (c) return c;
        const N = 32, h = N / 2;
        c = this._star[col] = Object.assign(document.createElement('canvas'), { width: N, height: N });
        const q = c.getContext('2d'), gr = q.createRadialGradient(h, h, 0, h, h, h);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, col); gr.addColorStop(0.45, R._fxC(col, 0.35)); gr.addColorStop(1, R._fxC(col, 0));
        q.fillStyle = gr; q.fillRect(0, 0, N, N);
        return c;
      },
      show: {
        ms: 5600, layer: 'sky',
        draw(g, s, p) {
          const T = s.t, W = R.cv.width, H = R.cv.height, now = performance.now() / 1000, SW = this.SWEEP;
          const travel = 28, tot = 2.0;
          const total = T >= tot, f = ease((T - 0.4) / 1.6);
          const off = total ? 0 : travel * (1 - f);
          if (total && !s.beat) {
            s.beat = 1;
            if (R.shakeAt) R.shakeAt(10, 1.2);
            if (R.startle) R.startle(R.cam.x / CFG.TILE + R.viewW() / R.cam.z / CFG.TILE / 2, R.cam.y / CFG.TILE + R.viewH() / R.cam.z / CFG.TILE / 2, 30);
          }
          const sp = this.sunSpot(), k0 = sp.k, x = sp.x, y = sp.y, ccx = x + 24 * k0, ccy = y + 24 * k0;
          // THE SHADOW: in from the west, held (drifting, never still), out to the east
          const cy = ccy, D = W * 0.05, Rr = Math.hypot(W / 2 + D, Math.max(cy, H - cy)) * 1.02, outR = Rr * SW.prof[SW.prof.length - 1][0];
          let scx = null;
          if (T >= SW.in0 && T < SW.out1) {
            // smoothstep, never an ease-out: the limb must be SEEN crossing the screen
            const sst = q => { q = c01(q); return q * q * (3 - 2 * q); };
            if (T < SW.in1) scx = -outR + (W / 2 - D + outR) * sst((T - SW.in0) / (SW.in1 - SW.in0));
            else if (T < SW.out0) scx = (W / 2 - D) + 2 * D * ((T - SW.in1) / (SW.out0 - SW.in1));
            else scx = (W / 2 + D) + (W + outR - (W / 2 + D)) * sst((T - SW.out0) / (SW.out1 - SW.out0));
            this.shadow(g, scx, cy, Rr, W, H);
          }
          // THE STARS: scattered under the umbra, once it is deep, over the board only
          const deep = T < tot ? 0 : T < SW.out0 ? Math.min(1, (T - tot) / 0.6) : 1 - (T - SW.out0) / 0.5;
          if (deep > 0 && scx != null) {
            const z = R.cam.z * (R.dpr || 1), sz = Math.max(3, W / 220), shown = Math.ceil(this.STARS * deep);
            const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true;
            for (let i = 0; i < shown; i++) {
              const st = this.starAt(i, W, H);
              if (Math.hypot(st.x - scx, st.y - cy) > Rr - 24) continue;
              if (!R.onBoardPx(st.x / z + R.cam.x, st.y / z + R.cam.y)) continue;
              // a slow twinkle, and the last of them coming in as the dark deepens
              const tw = st.tw === 0 ? 0.55 + 0.45 * Math.sin(now * 2.2 + i) : 1, fin = Math.min(1, this.STARS * deep - i);
              const d = (st.big ? sz * 2.2 : sz * 1.3) * (0.9 + 0.1 * tw);
              g.globalAlpha = Math.max(0, Math.min(1, tw * fin * Math.min(1, deep * 1.5)));
              g.drawImage(this.starSprite(st.gold ? '#ffe9a0' : '#e8ecff'), st.x - d / 2, st.y - d / 2, d, d);
            }
            g.globalAlpha = 1; g.imageSmoothingEnabled = sm;
          }
          const blaze = total ? Math.max(0, 1 - Math.abs(T - 2.6) / 1.6) : 0;
          // in, held, and out with the light — growing in and shrinking away, smoothly
          const fin = T < 0.5 ? ease(T / 0.5) : T > SW.out0 + 0.3 ? c01(1 - (T - SW.out0 - 0.3) / 0.9) : 1;
          if (fin <= 0.01) return;
          const k = k0 * (0.8 + 0.2 * fin);
          this.sunDraw(g, ccx, ccy, k, off, total, blaze, now, fin);
          // THE DIAMOND RING: the last bead of sun throws its light — a white-hot
          // point in short slender rays (R.fxRays / fxSpark), gone in under half a second
          if (T > 1.86 && T < 2.3 && R.fxRays) {
            const q = (T - 1.86) / 0.44, bx = ccx - 13 * k, by = ccy, maxR = 22 * k, grow = ease(Math.min(1, q * 2.2)) * (1 - q);
            R.fxGlow(g, bx, by, k * (6 + 7 * (1 - q)), 1 - q * 0.6, 'white', { soft: 1.6, core: 0.35 });
            // The last crescent breaks into a chain of pearls. No star-shaped
            // flash obscures the silhouette at totality.
            g.save(); g.lineCap = 'round';
            const wheel = ccx - 12.25 * k;
            for (let i = -2; i <= 2; i++) {
              const t = i * 0.16, amp = 1 - 0.28 * Math.abs(i);
              const px = wheel + (1 - Math.cos(t)) * 12.25 * k;
              const py = by + Math.sin(t) * 12.25 * k;
              fxCall('fxDot', g, px, py, (1 + 7 * grow) * amp, 1 - q, 'white');
            }
            const w = maxR * grow;
            const beam = g.createLinearGradient(wheel - w, by, wheel + w * 0.55, by);
            beam.addColorStop(0, 'rgba(255,211,126,0)');
            beam.addColorStop(0.64, rgba('255,254,232', 1 - q));
            beam.addColorStop(1, 'rgba(255,211,126,0)');
            g.strokeStyle = beam; g.lineWidth = k * 0.54;
            g.beginPath(); g.moveTo(wheel - w, by); g.lineTo(wheel + w * 0.55, by); g.stroke();
            g.restore();
          }
          if (total && T < 4.4 && R.actTitle) {
            const a = Math.min(1, (T - tot) / 0.4) * Math.min(1, (4.4 - T) / 0.6);
            R.actTitle(g, 'THEIR SUN IS SWALLOWED', 'Four days of dark over the rival', a, { y: Math.round(y + 48 * k0 + 6 * (R.dpr || 1)) });
          }
        },
      },
      /* THE DUSK over the rival's known ground — every building of theirs the
         player's memory holds, darkened over a disc of DUSK_R tiles, falling
         off smoothly at its edge (one small canvas at a quarter-tile grid,
         rebuilt only when that memory changes, laid on the board with
         smoothing — a smooth falloff stretched stays smooth; one blit a
         frame) — and, with their ground off the screen, the dusk leaning in
         at the edge that faces it. Fades in and out over a tenth of a day. */
      DUSK_R: 5,
      _dusk: null,
      duskCv() {
        const now = performance.now();
        const c = this._dusk;
        if (c && c.W === CFG.W && c.map === S.map && now - c.at < 600) return c.cv;
        let key = CFG.W + ':';
        const kn = this.known();
        for (const b of kn) key += b.x + ',' + b.y + ';';
        if (c && c.key === key && c.map === S.map) { c.at = now; return c.cv; }
        const Q = 4, W = CFG.W, H = CFG.H, cw = W * Q, ch = H * Q, D = this.DUSK_R, MAX = 128;
        const lvl = new Float32Array(cw * ch);
        for (const b of kn) {
          const x0 = Math.max(0, Math.floor((b.x - D) * Q)), x1 = Math.min(cw - 1, Math.ceil((b.x + D) * Q));
          const y0 = Math.max(0, Math.floor((b.y - D) * Q)), y1 = Math.min(ch - 1, Math.ceil((b.y + D) * Q));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const d = Math.hypot((x + 0.5) / Q - b.x, (y + 0.5) / Q - b.y), u = c01((D - d) / 2);
            const l = u * u * (3 - 2 * u);
            if (l > lvl[y * cw + x]) lvl[y * cw + x] = l;
          }
        }
        const cv = (c && c.cv && c.cv.width === cw) ? c.cv : Object.assign(document.createElement('canvas'), { width: cw, height: ch });
        const q = cv.getContext('2d'), im = q.createImageData(cw, ch), d = im.data;
        for (let i = 0; i < lvl.length; i++) {
          if (!lvl[i]) continue;
          d[i * 4] = 8; d[i * 4 + 1] = 10; d[i * 4 + 2] = 30; d[i * 4 + 3] = Math.round(MAX * lvl[i]);
        }
        q.putImageData(im, 0, 0);
        this._dusk = { W: CFG.W, map: S.map, at: now, key, cv };
        return cv;
      },
      /* …AND WHEN THEIR GROUND IS OFF THE SCREEN, the dusk still leans in
         at the edge that faces it: a smooth band of the same dark, deepest at
         the edge, so the curse is felt wherever the player is looking. Asked
         of the KNOWN ground alone (the dusk's own centre) — a player who knows
         nothing of them gets no direction. */
      edgeDusk(g, fade) {
        const f = this.focus();
        if (!f) return;
        const TL = CFG.TILE, z = R.cam.z * (R.dpr || 1), W = R.cv.width, H = R.cv.height;
        const sx = (f.x * TL - R.cam.x) * z, sy = (f.y * TL - R.cam.y) * z;
        const pad = this.DUSK_R * TL * z;
        if (sx > -pad && sx < W + pad && sy > -pad && sy < H + pad) return;   // the dusk itself is on screen
        const dx = sx - W / 2, dy = sy - H / 2, ax = Math.abs(dx) / W, ay = Math.abs(dy) / H;
        const sides = [];
        if (ax >= ay * 0.6) sides.push(dx < 0 ? 'l' : 'r');
        if (ay >= ax * 0.6) sides.push(dy < 0 ? 't' : 'b');
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        // inside the bars the HUD leaves open, so the band is never under them
        const dpr = R.dpr || 1, y0 = Math.round((R.topReserve || 0) * dpr), y1 = H - Math.round((R.bottomReserve || 0) * dpr);
        const w = Math.max(12, Math.min(W, H) * 0.054);
        for (const sd of sides) {
          const gr = sd === 'l' ? g.createLinearGradient(0, 0, w, 0) : sd === 'r' ? g.createLinearGradient(W, 0, W - w, 0)
            : sd === 't' ? g.createLinearGradient(0, y0, 0, y0 + w) : g.createLinearGradient(0, y1, 0, y1 - w);
          for (let kk = 0; kk <= 6; kk++) { const u = kk / 6; gr.addColorStop(u, rgba('8,10,30', 0.42 * fade * (1 - u) * (1 - u))); }
          g.fillStyle = gr;
          if (sd === 'l') g.fillRect(0, y0, w, y1 - y0); else if (sd === 'r') g.fillRect(W - w, y0, w, y1 - y0);
          else if (sd === 't') g.fillRect(0, y0, W, w); else g.fillRect(0, y1 - w, W, w);
        }
        g.restore();
      },
      drawLive(g, e) {
        const now = Deck.now(), TL = CFG.TILE;
        const fade = c01(Math.min(1, (now - e.from) / 0.12, (e.until - now) / 0.12));
        if (fade <= 0) return;
        const cv = this.duskCv();
        R.clipBoard(g, () => {
          const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true;
          g.globalAlpha = fade;
          g.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, CFG.W * TL, CFG.H * TL);
          g.globalAlpha = 1;
          g.imageSmoothingEnabled = sm;
        });
        // the dusk at the edge: not while the play's own sky is up, and not
        // over the world's own eclipse (no sun is left hanging over the map —
        // the HUD's chip carries the four days)
        if (R.cardShows.some(s => s.id === 'swallowed_sun') || (S.eclipse && S.eclipse.phase)) return;
        this.edgeDusk(g, fade);
      },
    },

    /* IMPERIAL — KRAKEN'S CALL: the kraken rises against the RIVAL. It drags
       down up to 4 of their ships on OPEN water (G.openWaterAt — the deep
       lives there; a hull on a pond is out of its reach), their warships
       first, then the troop rafts, then the fishing boats — each its own act
       (rise, the take, the thrash, the sink) queued in S.deck.kraken and
       staggered so the deep comes up four times in a few seconds; the world
       event's singleton (S.kraken.ev) and its 'answer' are never used, so a
       fleet that would have "beaten it back" does not save a single hull.
       And it batters every building of theirs within 2 tiles of open water
       for 600, the rival's hall at most 40% of its strength (Deck.hitBld,
       cause 'kraken' — never the wilds' 'fire'). The hulls are KILLS, the
       razes are razes; nothing scores krakenSlain and nothing is
       specialFired. The act is SEEN: every spot it rises at and every shore
       it batters is charted (card-lit) and watched while it plays.
       THE TRUCE: reaching the rival at peace ends it AT THE PLAY, like an
       attack order — asked of what the player KNOWS (a rival hull in sight or
       seen through a spy, a remembered building by open water), and warned
       before the confirm. A player at peace who knows of nothing it could
       reach has it handed back, in words that say nothing about what is
       hidden. With no open sea in the world it is greyed: "Needs open
       water"; with nothing at all to strike it comes back with a reason. */
    krakens_call: {
      at: 'focus', DMG: 600, TC_CAP: 0.4, SHIPS: 4, NEAR: 2,
      narrates: true,   // THE DEEP ANSWERS, then the act's own lines: no landing toast over it
      /* THE GIANT KRAKEN IS THE MOMENT (operator, build 248: "Just play the
         giant kraken and animation when the card is played"): the view is
         framed on the deep's spot at the play, the dark of the deep closes in
         (the show), and the whole beast rises there out of the real sea at
         FIRST — the world kraken's own rise, strike, loom and sink
         (CFG.KRAKEN's beats) — its slam taking every hull of their cluster;
         the next cluster's beast rises GAP later. No arm is drawn apart from a
         body, and no second beast stands in the sky over the map. */
      FIRST: 0.4, GAP: 0.85,                 // the first beast rises, then one every GAP seconds
      TAIL: 2.6,                             // the shore's watch holds TAIL past the blow
      SIGHT: 5, COAST_SIGHT: 2,
      // the shore is battered on the first beast's slam (the wave its arms throw up)
      coastAt() { return this.FIRST + CFG.KRAKEN.rise + CFG.KRAKEN.slam; },
      SOFT: { fireship: 0, bombard: 1, transport: 2, fishboat: 3 },
      openSea() {
        const wb = G._waterBodies();
        for (let b = 0; b < wb.size.length; b++) if (wb.edge[b] || wb.size[b] >= CFG.KRAKEN.bodyMin) return true;
        return false;
      },
      // the nearest open-water tile within NEAR of a footprint (x, y, s), or null
      shoreOf(x, y, s) {
        let best = null, bd = 1e9;
        for (let wy = y - this.NEAR - 1; wy <= y + s + this.NEAR; wy++) for (let wx = x - this.NEAR - 1; wx <= x + s + this.NEAR; wx++) {
          if (!MapGen.inB(wx, wy) || !G.openWaterAt(wx, wy)) continue;
          const dx = Math.max(x - (wx + 1), wx - (x + s), 0), dy = Math.max(y - (wy + 1), wy - (y + s), 0), d = Math.hypot(dx, dy);
          if (d <= this.NEAR && d < bd) { bd = d; best = { x: wx, y: wy }; }
        }
        return best;
      },
      targets() {
        const ships = S.units.filter(u => u.owner === 'A' && Units.isNaval(u) && u.hp > 0 && G.openWaterAt(u.x | 0, u.y | 0))
          .sort((a, b) => (this.SOFT[a.kind] ?? 2) - (this.SOFT[b.kind] ?? 2) || a.id - b.id).slice(0, this.SHIPS);
        const coast = [];
        for (const b of S.buildings) {
          if (b.owner !== 'A' || !Bld.attackable(b)) continue;
          const w = this.shoreOf(b.x, b.y, Bld.size(b));
          if (w) coast.push({ b, w });
        }
        return { ships, coast };
      },
      // what the PLAYER knows of the rival by the open sea — the truce's question
      knows() {
        for (const u of S.units)
          if (u.owner === 'A' && Units.isNaval(u) && G.openWaterAt(u.x | 0, u.y | 0) &&
              (G.visibleAt(u.x | 0, u.y | 0) || Deck.spySees(u))) return true;
        const seen = S.map.seenB, W = CFG.W;
        if (seen) for (const k in seen) {
          const m = seen[k];
          if (!m || m.owner !== 'A' || m.key === 'mine') continue;
          if (this.shoreOf(k % W, (k / W) | 0, Bld.size(m.key))) return true;
        }
        return false;
      },
      /* will the deep come up at all? ASKED OF WHAT THE PLAYER KNOWS, at war
         as at peace: a card handed back whenever the hidden sea happened to be
         empty would be a free, repeatable probe of what the fog hides. Knowing
         of nothing, the card stays in the hand; knowing of something, it is
         played — and takes whatever is really there, hidden or not (the war
         is on), and may come up empty if what they knew is gone. */
      plan() {
        if (!this.knows()) return null;
        return this.targets();
      },
      // the first thing of theirs the player KNOWS the deep will reach, for
      // the burst to land on — never a hull or shore the fog hides
      knownFocus() {
        const ships = S.units.filter(u => u.owner === 'A' && Units.isNaval(u) && u.hp > 0 && G.openWaterAt(u.x | 0, u.y | 0) &&
          (G.visibleAt(u.x | 0, u.y | 0) || Deck.spySees(u)))
          .sort((a, b) => (this.SOFT[a.kind] ?? 2) - (this.SOFT[b.kind] ?? 2) || a.id - b.id);
        if (ships.length) return { x: ships[0].x, y: ships[0].y };
        const seen = S.map.seenB, W = CFG.W;
        let best = null;
        if (seen) for (const k in seen) {
          const m = seen[k];
          if (!m || m.owner !== 'A' || m.key === 'mine') continue;
          const x = k % W, y = (k / W) | 0, s = Bld.size(m.key);
          if (!this.shoreOf(x, y, s)) continue;
          if (!best || +k < best.k) best = { k: +k, x: x + s / 2, y: y + s / 2 };
        }
        return best ? { x: best.x, y: best.y } : null;
      },
      // the beast's strips (js/beasts.js): asked at HIGH priority the moment
      // the card is HELD (Deck.wantArt), and again here — the deck asking
      // whether it can be played (idempotent — one request per strip)
      art: 'kraken',
      prepare() { if (window.Assets && Assets.wantFx) Assets.wantFx('kraken', { prio: 'high' }); },
      /* KNOWING OF NOTHING IT IS GREYED, not bounced: the question is asked
         of what the player knows (never the hidden sea, so the grey is no
         probe of the fog), so it is asked here, in the sheet — the card used
         to fly, flare and land before a red toast handed it back. */
      /* ONE SHORT LINE, at peace and at war alike: it is the card's caption in
         the sheet (three lines of a phone's card at most — deck-ui's
         aRefusalTakesAThirdLineNeverAnEllipsis), and the same words whatever
         the hidden sea holds */
      BLIND() { return 'You know of nothing of theirs at sea.'; },
      can() {
        this.prepare();
        if (!this.openSea()) return { ok: false, why: 'Needs open water' };
        if (S.deck && S.deck.kraken) return { ok: false, why: 'The kraken is still risen.' };
        if (S.kraken && S.kraken.ev) return { ok: false, why: 'The deep is already stirring — wait for it to settle.' };
        if (!this.knows()) return { ok: false, why: this.BLIND() };
        return { ok: true };
      },
      /* where the deep answers on the map: the water beside what the player
         knows of theirs — never a hull the fog hides — at the body's own spot
         ({x, y}), and the WATERLINE the sky's head comes up out of (`wl`):
         the body's own, unless the board's top edge leaves too little water
         above it for the head (HEAD_T tiles) — a sea along the top of the board
         — when it moves down toward the near shore, as far as the water
         runs, so the head stands on the sea and never on the off-map black */
      HEAD_T: 3.7,
      skyAt() {
        const f = this.knownFocus();
        if (!f) return null;
        let w = { x: f.x, y: f.y };
        if (!G.openWaterAt(f.x | 0, f.y | 0)) {
          const t = MapGen.findNear(f.x | 0, f.y | 0, 4, (x, y) => MapGen.onBoard(x, y) && G.openWaterAt(x, y));
          if (!t) return { x: f.x, y: f.y, wl: f.y };
          w = { x: t.x + 0.5, y: t.y + 0.5 };
        }
        const at = R.krakenBodyAt ? R.krakenBodyAt(w.x, w.y) : w;
        let wl = at.y + Beasts.KRAKEN.waterline / CFG.TILE;
        if (wl - 1 < this.HEAD_T) {
          let y = Math.floor(at.y);
          while (y + 1 < CFG.H - 1 && G.wetAt(at.x, y + 1.5)) y++;
          wl = Math.max(wl, Math.min(y + 0.85, 1 + this.HEAD_T));
        }
        return { x: at.x, y: at.y, wl };
      },
      KZ: { art: 224, fill: 0.75 },   // the view frames the beast's 224px body at ~75% of the screen's width
      warn() { return S.peace && this.knows() ? Deck.TRUCE : null; },
      focus() {
        if (!this.can().ok) return null;
        return this.knownFocus();
      },
      apply() {
        const ok = this.can();
        if (!ok.ok) return ok;
        const t = this.plan();
        // in words that say nothing about what the fog may hold
        if (!t) return { ok: false, why: this.BLIND() };
        // the player knows what it reaches (plan): an attack order's terms
        if (S.peace) G.breakPeace();
        /* ONE BEAST TO A CLUSTER: the hulls within CLUSTER of a cluster's
           first are its prey; its body comes up where it keeps the most of
           them in reach (G.krakenBodyAt) and every act of the cluster shares
           that spot and that clock. A shore with no ship of theirs on it still
           sees the beast: it rises off their first stretch of coast. */
        const clusters = [];
        for (const u of t.ships) {
          let c = clusters.find(k => Math.hypot(k.x - u.x, k.y - u.y) <= this.CLUSTER);
          if (!c) clusters.push(c = { x: u.x, y: u.y, ships: [] });
          c.ships.push(u);
        }
        if (!clusters.length && t.coast.length) clusters.push({ x: t.coast[0].w.x + 0.5, y: t.coast[0].w.y + 0.5, ships: [] });
        const acts = [];
        clusters.forEach((c, ci) => {
          const body = G.krakenBodyAt(c.x, c.y, c.ships), at = this.FIRST + ci * this.GAP;
          if (!c.ships.length) acts.push({ id: 0, x: c.x, y: c.y, bx: body.x, by: body.y, at, phase: 'wait', t: 0 });
          for (const u of c.ships) acts.push({ id: u.id, x: u.x, y: u.y, bx: body.x, by: body.y, at, phase: 'wait', t: 0 });
        });
        const K = {
          t: 0, n: Deck.playedCount(), hit: false, took: 0, struck: 0, razed: 0, acts,
          coast: t.coast.map(({ b, w }) => ({ id: b.id, x: Bld.cx(b), y: Bld.cy(b), wx: w.x + 0.5, wy: w.y + 0.5 })),
        };
        // the shore it batters is watched from the moment it is called
        const lit = [];
        for (const c of K.coast) for (const i of disc(c.x | 0, c.y | 0, this.COAST_SIGHT)) lit.push(i);
        Deck.light(lit);
        Deck.run().kraken = K;
        // the beast's art (Assets.FX_SETS) — long since asked, high, if it was held
        this.prepare();
        if (window.R) {
          /* THE VIEW IS FRAMED ON THE DEEP FIRST: its spot (the water beside
             what the player knows of theirs) low in the open band, so the head
             of the sky's moment rises out of that sea — and after it, the
             view follows each body that surfaces, and is handed back */
          const at = this.skyAt();
          if (at && Deck.view.take('kraken')) Deck.view.aim('kraken', at.x, at.wl, Deck.view.zoomFor(this.KZ.art, this.KZ.fill), 0.72, this.HEAD_T);
          if (R.startCardShow) R.startCardShow('krakens_call', { at });
          if (R.shakeAt) R.shakeAt(4, 1.4);
        }
        sfx('cardDeep');
        Deck.say('🐙 You called on the deep, and the kraken rose against the rival' +
          (t.ships.length ? ' — ' + t.ships.length + ' of their ships in its reach' : '') +
          (t.coast.length ? (t.ships.length ? ' and ' : ' — ') + t.coast.length + ' building' + (t.coast.length === 1 ? '' : 's') + ' on their shore' : '') + '.');
        return { ok: true };
      },
      endT(K) {
        const C = CFG.KRAKEN;
        let e = this.coastAt() + this.TAIL;
        for (const a of K.acts) e = Math.max(e, a.at + C.rise + C.strike + C.thrash + C.sink);
        return e;
      },
      // the blow on the shore: 600 to every building it reaches, the hall clamped
      batter(K) {
        let struck = 0, razed = 0;
        for (const c of K.coast) {
          const b = Bld.get(c.id);
          if (!b || b.hp <= 0 || !Deck.foe(b.owner)) continue;
          Deck.hitBld(b, this.DMG, this.TC_CAP, 'kraken');
          struck++;
          if (b.hp <= 0 || !S.buildings.includes(b)) razed++;
          if (window.R && R.impact && G.visibleAt(c.x | 0, c.y | 0)) R.impact(c.x, c.y, 'stone');
        }
        K.struck = struck; K.razed = razed;
        if (struck) {
          if (window.R) { if (R.shakeAt) R.shakeAt(8, 0.9); if (R.startle && K.coast[0]) R.startle(K.coast[0].x, K.coast[0].y, 14); }
          sfx('impact');
          G.log('🐙 The kraken batters their shore: ' + struck + ' building' + (struck === 1 ? '' : 's') + ' struck' +
            (razed ? ', ' + razed + ' down' : '') + '.', 'note', 6000);
        }
      },
      over(K) {
        if (Deck.view) Deck.view.home('kraken', 500);   // the view, back where the player had it
        if (K.took) G.log('🐙 The kraken sinks back into the deep — ' + K.took + ' of their ships dragged under.', 'note', 6000);
        else if (!K.struck) G.log('🐙 The kraken sinks back into the deep with nothing to show for it.', 'note', 5000);
      },
      /* THE ACT, drawn from its state (so a save mid-act reloads into the same
         sea): the open water darkens, and ONE WHOLE BEAST TO A CLUSTER rises
         at its body's spot (R.drawKrakenAct, js/beasts.js — the world kraken's
         own drawing: the rise, the strike whose slam is the take, every hull
         of the cluster seized where it floated and dragged in under, the loom
         and the sink); the shore it batters takes the wave its arms throw up
         (surge). The cluster is as wide as the DRAWN beast (7 tiles with its
         ring of white water: 224px at the beasts' one whole scale) — two
         bodies half over each other read as a glitch, never as one monster.
         And the whole act is clipped to the board: nothing is drawn in the black. */
      CLUSTER: 7,
      _framed: new WeakMap(),
      draw(g, dt, K) {
        R.clipBoard(g, () => this.drawAct(g, dt, K));
      },
      drawAct(g, dt, K) {
        const TL = CFG.TILE, W = CFG.W, v = view(2), tt = K.t, end = this.endT(K);
        const water = R.waterBodyPath ? R.waterBodyPath() : null;
        const onWater = fn => { g.save(); if (water) g.clip(water); try { fn(); } finally { g.restore(); } };
        /* the open sea darkens — through the traced coast's own outline, so
           its edge is the shore the player sees (tile runs alone drew a
           staircase of dark squares along every diagonal coast) */
        // (its strength smooth, never stepped in eighths: the operator's ruling on the effects)
        const a = Math.round(0.42 * Math.min(1, tt / 0.6) * c01((end - tt) / 1.0) * 1000) / 1000;
        if (a > 0.004) onWater(() => {
          g.fillStyle = 'rgba(2,10,24,' + a + ')';
          const open = (tx, ty) => MapGen.onBoard(tx, ty) && S.map.explored[ty * W + tx] && G.openWaterAt(tx, ty);
          const tx0 = Math.max(0, v.x0 | 0), tx1 = Math.min(W, Math.ceil(v.x1) + 1);
          for (let ty = Math.max(0, v.y0 | 0); ty <= Math.min(CFG.H - 1, Math.ceil(v.y1)); ty++) {
            let r0 = -1;
            for (let tx = tx0; tx <= tx1; tx++) {
              // a tile beside the open sea is taken too: the outline decides where the water ends
              let on = false;
              if (tx < W) for (let dy = -1; dy <= 1 && !on; dy++) for (let dx = -1; dx <= 1; dx++) if (open(tx + dx, ty + dy)) { on = true; break; }
              if (on && r0 < 0) r0 = tx;
              // (a run still open at the view's edge is laid too — a sea wider
              // than the screen used to be left undarkened, row by row)
              if ((!on || tx === tx1) && r0 >= 0) { g.fillRect(r0 * TL, ty * TL, (tx - r0 + (on ? 1 : 0)) * TL, TL); r0 = -1; }
            }
          }
        });
        for (const c of K.coast) this.surge(g, c, tt, v);
        // one beast to a body's spot: the first live act there wears it, holding every hull of its cluster
        const beasts = new Map();
        for (const ac of K.acts) {
          if (ac.phase === 'wait' || ac.phase === 'done' || ac.bx == null) continue;
          const k = ac.bx + ',' + ac.by;
          if (!beasts.has(k)) beasts.set(k, { ac, held: [] });
        }
        for (const ac of K.acts) { const b = ac.bx != null && beasts.get(ac.bx + ',' + ac.by); if (b && ac.id) b.held.push(ac.id); }
        let framed = this._framed.get(K);
        if (!framed) this._framed.set(K, framed = new Set());
        for (const [k, b] of beasts) {
          /* each body that surfaces is FRAMED (Deck.view): in the middle of
             the open band, under the minimap, above the bottom bar — its spot
             is in sight from here on (the act lights it) */
          if (!framed.has(k)) {
            framed.add(k);
            if (Deck.view.holds('kraken')) Deck.view.aim('kraken', b.ac.bx, b.ac.by, Deck.view.zoomFor(this.KZ.art, this.KZ.fill), 0.55, 3.4);
          }
          const ac = b.ac;
          if (inView(v, ac.bx, ac.by) && (G.visibleAt(ac.bx | 0, ac.by | 0) || G.visibleAt(ac.x | 0, ac.y | 0))) {
            if (ac.phase === 'rise' || ac.phase === 'strike') onWater(() => this.maelstrom(g, ac));
          }
          if (R.drawKrakenAct) R.drawKrakenAct(g, dt, b.ac, { held: b.held, card: true });
          else if (R.drawKraken) R.drawKraken(g, b.ac);
        }
      },
      maelstrom(g, ac) {
        const C = CFG.KRAKEN, TL = CFG.TILE;
        const rise = ac.phase === 'rise', t = rise ? ac.t : C.rise + ac.t;
        const slam = t - C.rise - C.slam;
        const strength = ease(t * 4) * (1 - c01((slam + 0.15) * 1.7));
        if (strength <= 0) return;
        const cx = ac.bx * TL, cy = ac.by * TL + (window.Beasts ? Beasts.KRAKEN.waterline : TL);
        g.save();
        g.translate(cx, cy); g.scale(1, 0.45);
        const pressure = g.createRadialGradient(0, 0, 0, 0, 0, 5 * TL);
        pressure.addColorStop(0, rgba('1,9,31', 0.88 * strength));
        pressure.addColorStop(0.53, rgba('2,25,60', 0.54 * strength));
        pressure.addColorStop(0.72, rgba('27,172,193', 0.33 * strength));
        pressure.addColorStop(1, 'rgba(23,147,178,0)');
        g.fillStyle = pressure; g.beginPath(); g.arc(0, 0, 5 * TL, 0, Math.PI * 2); g.fill();
        g.lineCap = 'round';
        for (let i = 0; i < 14; i++) {
          const angle = t * 2 + i * Math.PI / 7, r = (3.6 + 1.15 * rnd(i, 241)) * TL;
          g.save(); g.rotate(angle); g.beginPath(); g.moveTo(r, 0);
          g.bezierCurveTo(r, r * 0.37, r * 0.65, r * 0.64, r * 0.22, r * 0.56);
          g.strokeStyle = rgba('37,181,197', strength * 0.3); g.lineWidth = 3.4; g.stroke();
          g.strokeStyle = rgba('176,245,250', strength * (0.21 + 0.45 * rnd(i, 56)));
          g.lineWidth = i % 3 === 0 ? 1.4 : 0.75; g.stroke();
          g.restore();
        }
        g.restore();
        if (!rise || ac.t < 0.15) return;
        const q = (ac.t - 0.15) / (C.rise - 0.15);
        for (let i = 0; i < 28; i++) {
          const f = q - 0.46 * rnd(i, 82);
          if (f < 0 || f >= 0.54) continue;
          const side = i % 2 ? 1 : -1, vx = side * (42 + 81 * rnd(i, 209)), vy = -64 - 107 * rnd(i, 301);
          const x = cx + side * (1.2 + 1.6 * rnd(i, 4)) * TL + vx * f;
          const y = cy + 18 * Math.cos(i * 4) + vy * f + 250 * f * f;
          fxCall('fxDrop', g, x, y, vx, vy + 500 * f, 1.1 + rnd(i, 907),
            i % 3 ? '#d3faff' : '#75d6e9', Math.sin(f * Math.PI / 0.54));
        }
      },
      // the blow lands: heard and felt ONCE (render state on the act), and
      // only as it lands — an act first seen half over does not slam on sight
      _slam: new WeakMap(),
      slamOnce(key, x, y, late) {
        if (this._slam.has(key)) return;
        this._slam.set(key, 1);
        if (late < 0.3 && R.krakenSlam) R.krakenSlam(x, y);
      },
      /* AN ARM OF THE DEEP, drawn along a spine of points {x, y, r} from the
         water to the tip, at a `cell` pixel grid (2 in the world, ~4 device
         px in the sky), in the beast's own colours (the kraken art: a dark
         violet hide, a mauve underside): an ink outline, the hide, a lit
         ridge and a wet glint along the top, the underside down the inner
         face carrying its SUCKERS — pale rings round a dark mouth, smaller
         toward the tip, never a square pip. ONE drawing for the world's slam
         and the sky's rising arms. */
      KR: { ink: '#120a16', hide: '#2a1e34', ridge: '#3e2e4e', lit: '#5c4870', glint: '#8f78a8',
            under: '#71405c', underLit: '#8c5470', sucker: '#dcaab8', mouth: '#3e1a2c' },
      arm(g, pts, cell) {
        const K = this.KR, n = pts.length;
        if (n < 2) return;
        const nrm = i => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
          const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
          return { x: -dy / L, y: dx / L };
        };
        g.fillStyle = K.ink;
        for (const q of pts) R.pxDisc(g, q.x, q.y, q.r + cell, cell);
        g.fillStyle = K.hide;
        for (const q of pts) R.pxDisc(g, q.x, q.y, q.r, cell);
        // the underside, down the inner face (the curl's inside)
        for (let i = 0; i < n; i++) {
          const q = pts[i], m = nrm(i), t = i / (n - 1);
          if (q.r < cell * 1.5 || t > 0.93) continue;
          g.fillStyle = i % 4 === 1 ? K.underLit : K.under;
          R.pxDisc(g, q.x - m.x * q.r * 0.5, q.y - m.y * q.r * 0.5, q.r * 0.38, cell);
        }
        // the ridge along the top, lit from the upper left
        for (let i = 0; i < n; i++) {
          const q = pts[i], m = nrm(i), t = i / (n - 1);
          if (q.r < cell * 2 || t > 0.95) continue;
          g.fillStyle = K.ridge;
          R.pxDisc(g, q.x + m.x * q.r * 0.5, q.y + m.y * q.r * 0.5, q.r * 0.3, cell);
          if (i % 3 === 0) { g.fillStyle = K.lit; g.fillRect(snapTo(q.x + m.x * q.r * 0.62, cell), snapTo(q.y + m.y * q.r * 0.62, cell), cell, cell); }
          if (i % 7 === 2 && q.r > cell * 4) { g.fillStyle = K.glint; g.fillRect(snapTo(q.x + m.x * q.r * 0.7, cell), snapTo(q.y + m.y * q.r * 0.7, cell), cell, cell); }
        }
        // the suckers, a ring round a dark mouth, shrinking toward the tip
        const gap = Math.max(2, Math.round(n / 14));
        for (let i = 1; i < n - 1; i += gap) {
          const q = pts[i], m = nrm(i), t = i / (n - 1);
          if (t > 0.9 || q.r < cell * 1.2) continue;
          const sx = snapTo(q.x - m.x * q.r * 0.55, cell), sy = snapTo(q.y - m.y * q.r * 0.55, cell);
          if (q.r > cell * 7) {                          // a big cup: a round rim of 12 cells about a 2x2 mouth
            g.fillStyle = K.sucker;
            g.fillRect(sx - cell, sy - 2 * cell, cell * 2, cell); g.fillRect(sx - cell, sy + cell, cell * 2, cell);
            g.fillRect(sx - 2 * cell, sy - cell, cell, cell * 2); g.fillRect(sx + cell, sy - cell, cell, cell * 2);
            g.fillStyle = K.underLit; g.fillRect(sx - 2 * cell, sy - 2 * cell, cell, cell);
            g.fillStyle = K.mouth; g.fillRect(sx - cell, sy - cell, cell * 2, cell * 2);
          } else if (q.r > cell * 3) {                   // a cup: a diamond of four about its mouth
            g.fillStyle = K.sucker;
            g.fillRect(sx - cell, sy, cell, cell); g.fillRect(sx + cell, sy, cell, cell);
            g.fillRect(sx, sy - cell, cell, cell); g.fillRect(sx, sy + cell, cell, cell);
            g.fillStyle = K.mouth; g.fillRect(sx, sy, cell, cell);
          } else { g.fillStyle = K.sucker; g.fillRect(sx, sy, cell, cell); }
        }
      },
      // a spine for an arm: from a base, `len` long, curling hard at the tip
      spine(bx, by, a0, len, curl, r0, sway, N) {
        const pts = [];
        let x = bx, y = by, a = a0;
        const st = len / N;
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          pts.push({ x, y, r: Math.max(1, r0 * (1 - t * 0.82)) });
          a += curl * (0.012 + 0.34 * t * t * t) + sway * Math.sin(t * 3.1) * 0.02;
          x += Math.cos(a) * st; y += Math.sin(a) * st;
        }
        return pts;
      },
      /* THE WAVE ON THE SHORE: the beast's slam throws the sea up on every
         building of theirs it batters — a wall of white water breaking over
         the stretch of shore by it (R.drawSplash, at the device's own
         resolution, never an arm drawn apart from the beast), a second over
         the building itself, and the shore thrown up (debris). */
      surge(g, c, tt, v) {
        if (!inView(v, c.x, c.y) && !inView(v, c.wx, c.wy)) return;
        if (!G.visibleAt(c.x | 0, c.y | 0) && !G.visibleAt(c.wx | 0, c.wy | 0)) return;
        const t0 = this.coastAt(), e = tt - t0;
        if (e < -0.05 || e > 1.2 || !R.drawSplash) return;
        const TL = CFG.TILE, mx = (c.wx * 0.4 + c.x * 0.6), my = (c.wy * 0.4 + c.y * 0.6);
        R.drawSplash(g, snap(c.wx * TL), snap(c.wy * TL), e, TL * 1.4, c.id);
        R.drawSplash(g, snap(mx * TL), snap(my * TL), e - 0.08, TL * 1.15, c.id + 3);
        R.drawSplash(g, snap(c.x * TL), snap(c.y * TL), e - 0.16, TL * 0.9, c.id + 5);
        if (e >= 0) this.slamOnce(c, c.x, c.y, e);
        this.debris(g, c, tt);
      },
      // the shore thrown up where the blow lands: clods flying out and
      // falling, rough shapes at the device's own resolution (R.fxChunk)
      debris(g, c, tt) {
        const t0 = this.coastAt();
        if (tt < t0 || tt >= t0 + 0.6) return;
        const TL = CFG.TILE, bx = c.x * TL, by = c.y * TL, q = (tt - t0) / 0.6;
        for (let k = 0; k < 14; k++) {
          const an = k / 14 * Math.PI * 2, rr = TL * (0.3 + 1.3 * ease(q)) * (0.7 + 0.3 * rnd(c.id, k));
          fxCall('fxChunk', g, bx + Math.cos(an) * rr, by + Math.sin(an) * rr * 0.5 - TL * 0.5 * Math.sin(q * Math.PI), 1.8 + rnd(c.id, k + 20) * 1.4, q * 9 + k, k % 3 ? '#c9b48a' : '#8e7a58', 1 - q, c.id + k);
        }
      },
      /* THE HEAD that rises in the sky moment: a colossal mantle in shaded
         cells, lit from the upper left, mottled, its brow heavy over two
         sockets — built ONCE per play (render state on the show) as a small
         canvas, one pixel a cell, and blown up nearest-neighbour. The eyes
         are drawn live over it (they open). */
      HEAD: { w: 66, h: 44 },
      _headArt(s) {
        const w = this.HEAD.w * 3, h = this.HEAD.h * 3, K = this.KR;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const q = c.getContext('2d'), im = q.createImageData(w, h), d = im.data;
        const rgb = hx => [parseInt(hx.slice(1, 3), 16), parseInt(hx.slice(3, 5), 16), parseInt(hx.slice(5, 7), 16)];
        const P = { ink: rgb(K.ink), deep: rgb('#1c1426'), hide: rgb(K.hide), ridge: rgb(K.ridge), lit: rgb(K.lit), glint: rgb(K.glint) };
        const cx = w / 2, cy = h + 6, rx = w / 2 - 3, ry = h + 3;
        const inside = (x, y) => { const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry; return nx * nx + ny * ny <= 1; };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (!inside(x, y)) continue;
          const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1);
          const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
          const light = -nx * 0.55 - ny * 0.9 + (hash(x * 131 + y * 977) % 100) / 900;
          let col = edge ? P.ink : light > 0.86 ? P.lit : light > 0.62 ? P.ridge : light > 0.3 ? P.hide : P.deep;
          // mottling: dark blotches in clusters, a few pale scars on the lit crown
          const m = hash((Math.floor(x / 5) * 53) ^ (Math.floor(y / 4) * 197));
          if (!edge && m % 11 === 0) col = P.deep;
          if (!edge && light > 0.7 && hash(x * 7 + y * 31) % 37 === 0) col = P.glint;
          const i = (y * w + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
        }
        // the brow ridges over the two sockets, and the sockets themselves
        for (const ex of [-1, 1]) {
          const ox = Math.round(cx + ex * 36), oy = 66;
          const set = (x, y, color) => {
            const i = (y * w + x) * 4;
            d[i] = color[0]; d[i + 1] = color[1]; d[i + 2] = color[2]; d[i + 3] = 255;
          };
          for (let k = -23; k <= 23; k++) {
            const bx = ox + k, by = oy - 9 - Math.round(7 * Math.cos(k / 24 * Math.PI / 2)) - Math.round(k * ex * 0.23);
            for (let n = -5; n <= 3; n++) set(bx, by + n, n < -3 ? P.ridge : n < -1 ? P.lit : n < 1 ? P.deep : P.ink);
          }
          for (let j = -12; j <= 12; j++) for (let i = -18; i <= 18; i++) {
            const r = (i / 18) ** 2 + (j / 12) ** 2;
            if (r <= 1) set(ox + i, oy + j, r > 0.83 && j > 0 ? P.ridge : P.ink);
          }
        }
        q.putImageData(im, 0, 0);
        s.head = c;
      },
      // an eye in its socket, `open` 0..1, at cell px; the slit pupil watches
      eye(g, x, y, cell, open, look, T) {
        if (open <= 0) return;
        const hw = 13, hh = Math.max(1, Math.round(8 * open)), step = cell / 3;
        for (let yy = -hh; yy <= hh; yy++) for (let xx = -hw; xx <= hw; xx++) {
          if ((xx / (hw + 0.5)) ** 2 + (yy / (hh + 0.5)) ** 2 > 1) continue;
          const d = Math.abs(xx - look * 3), slit = 3 - Math.abs(yy) * 0.34;
          g.fillStyle = d < slit ? '#160e1a' : d < slit + 2 ? '#fff1a3' :
            Math.abs(yy) > hh - 2 ? '#a74b29' : d > 8 ? '#de7226' : '#ffb333';
          g.fillRect(x + Math.floor(xx * step), y + Math.floor(yy * step), Math.ceil(step), Math.ceil(step));
        }
        // the glow breathing round the socket — the eye's own light, smooth
        // (R.fxGlow / fxRing, its hue tied to it), never a ring of added dots
        this.eyeLight(g, x + cell / 2, y + cell / 2, cell * 7.5, open * (0.7 + 0.3 * Math.sin(T * 5)));
      },
      // the light an open eye throws: a soft amber glow and a ring round it, laid flat to the socket
      eyeLight(g, x, y, r, a) {
        if (!(a > 0.01) || !R.fxGlow) return;
        g.save(); g.translate(x, y); g.scale(1, 0.62);
        R.fxGlow(g, 0, 0, r * 1.1, 0.55 * a, 'bronze', { soft: 2.2 });
        R.fxRing(g, 0, 0, r, 0.65 * a, 'bronze', { css: 2 });
        g.restore();
      },
      /* THE MOMENT the deep answers, over the whole screen. The dark of the
         sea closes in from the edges in hard bands; the HEAD comes up out of
         the bottom of the screen, colossal, and its eyes OPEN — a growl, a
         shake, rings of light off each eye; four vast arms rise round it,
         swaying, curling at the tip, and the greatest SLAMS down across the
         water (the screen shakes, spray thrown up along the bottom); the
         words go up, and the beast sinks back as its act begins on the map.
         Coarse pixel cells, never a smooth vector arm. */
      // [x, height, curl, phase, girth, behind the head]
      ARMS: [[0.08, 0.66, 1, 0.0, 1.0, 0], [0.92, 0.6, -1, 1.7, 0.95, 0], [0.27, 0.62, -1, 3.1, 0.72, 1], [0.73, 0.58, 1, 4.4, 0.68, 1]],
      SLAM: 1.62,
      show: {
        ms: 3800, layer: 'sky',
        draw(g, s, p) {
          const W = R.cv.width, T = s.t, mn = Math.min(W, R.cv.height);
          /* the old SEA LINE (the top of the bottom bar) — only the procedural
             stand-in still rises from it (measured once a play) */
          if (s.bot == null) {
            const bb = document.getElementById('bottombar');
            s.bot = Math.round(((bb && bb.offsetHeight) || R.bottomReserve || 0) * (R.dpr || 1));
          }
          const H = Math.max(Math.round(R.cv.height * 0.6), R.cv.height - s.bot);
          // the dark of the deep closing in from every edge, in hard dithered steps
          const k = T < 0.9 ? ease(T / 0.9) : T < 2.9 ? 1 : 1 - ease((T - 2.9) / 0.9);
          if (k > 0 && R.stepVignette) R.stepVignette(g, '2,12,30', k, [0.14, 0.3, 0.44, 0.58], 0.08);
          /* THE BEAST IS THE DRAWN ONE wherever its strips have landed
             (js/beasts.js) — decided while nothing of it shows yet, then kept
             for the show, so a strip landing mid-moment never swaps one
             beast for another in front of the player. The procedural kraken
             is only the stand-in for a strip that has not arrived. */
          /* THE GIANT KRAKEN IS THE MAP'S OWN (the act, js/beasts.js): with
             its strips landed the sky draws no second beast over it — only
             the dark closing in round the deep's spot and the words. The
             procedural kraken stands in here while the strips travel. */
          if (s.art == null || (!s.art && T < 0.2)) s.art = !!this.skyFrames();
          if (!s.art) this.skyOld(g, s, T, W, H, mn);
          // THE WORDS — the acts' one title (R.actTitle), clear of the toasts and the map
          // — over the head when there is room above it, else under its waterline
          if (T > 1.75 && T < 3.1 && R.actTitle) {
            const dpr = R.dpr || 1, low = s.headTop != null && s.headTop < R.actTitleTop() + 120 * dpr;
            R.actTitle(g, 'THE DEEP ANSWERS', 'The kraken rises against the rival', Math.min(1, (T - 1.75) / 0.3) * Math.min(1, (3.1 - T) / 0.4),
              { y: low ? s.wlY + 26 * dpr : 0 });
          }
        },
      },
      // the whole beast's strips (js/beasts.js), or null while they travel
      skyFrames() {
        const A = window.Beasts && Beasts.krakenArt ? Beasts.krakenArt() : null;
        return A && A.rise && A.strike ? A : null;
      },
      /* THE PROCEDURAL KRAKEN — the sky's stand-in while the strips travel:
         a mantle with carved ridges, two eyes, four arms on spines. */
      skyOld(g, s, T, W, H, mn) {
          // under the sea line nothing of the world shows — the HUD stands there
          const cell = Math.max(2, Math.round(mn / 205));
          // THE ARMS: up 0.35..1.45, held swaying, down 2.6..3.45 — the two
          // behind the head first, the two before it after
          const up = T < 0.35 ? 0 : T < 1.45 ? ease((T - 0.35) / 1.1) : T < 2.6 ? 1 : 1 - ease((T - 2.6) / 0.85);
          const arms = (behind) => {
            if (up <= 0) return;
            for (let i = this.ARMS.length - 1; i >= 0; i--) {
              const [fx, fh, curl, ph, sc, bh] = this.ARMS[i];
              if (!!bh !== behind) continue;
              const len = H * fh * up, r0 = mn * 0.1 * sc;
              if (len < r0) continue;
              const sway = Math.sin(T * 2.3 + ph);
              let a0 = -Math.PI / 2 + curl * 0.18 + sway * 0.06, cu = curl * (0.55 + 0.25 * Math.sin(T * 1.7 + ph));
              if (i === 0) {                      // the greatest arm rears back… and SLAMS across the water
                const SL = this.SLAM;
                const sw = T < SL - 0.3 ? 0 : T < SL - 0.08 ? -0.35 * ease((T - (SL - 0.3)) / 0.22)
                  : T < SL ? -0.35 + 1.3 * ((T - (SL - 0.08)) / 0.08) : T < SL + 0.3 ? 0.95 : 0.95 - 0.8 * ease((T - SL - 0.3) / 0.45);
                a0 += sw; cu *= 1 - 0.5 * c01(sw);
              }
              const pts = this.spine(W * fx + sway * W * 0.02, H + r0 * 0.6, a0, len, cu, r0, sway, 34);
              this.arm(g, pts, cell);
            }
          };
          arms(true);
          // THE HEAD: up 0.25..1.35, held (breathing), down 2.75..3.55
          const hr = T < 0.25 ? 0 : T < 1.35 ? ease((T - 0.25) / 1.1) : T < 2.75 ? 1 : 1 - ease((T - 2.75) / 0.8);
          const hc = Math.max(cell, Math.round(mn * 0.72 / this.HEAD.w / 2) * 2);
          const hx = Math.round(W / 2 - this.HEAD.w * hc / 2);
          const hy = Math.round(H - hr * this.HEAD.h * hc * 0.94 + Math.sin(T * 1.6) * hc);
          if (hr > 0) {
            if (!s.head) this._headArt(s);
            const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
            g.drawImage(s.head, hx, hy, this.HEAD.w * hc, this.HEAD.h * hc);
            g.imageSmoothingEnabled = sm;
            // THE EYES OPEN: a beat after the head clears the water
            const eo = T < 1.05 ? 0 : T < 1.3 ? (T - 1.05) / 0.25 : T < 2.65 ? 1 : Math.max(0, 1 - (T - 2.65) / 0.2);
            if (eo > 0 && !s.eyes) {
              s.eyes = 1;
              if (R.shakeAt) R.shakeAt(6, 0.6);
              sfx('cardRoar');
            }
            const look = Math.round(Math.sin(T * 1.9) * 2);
            for (const ex of [-1, 1]) {
              const ox = hx + Math.round(this.HEAD.w / 2 + ex * 12) * hc, oy = hy + 22 * hc;
              this.eye(g, ox, oy, hc, eo, look, T);
              // the flare as they open: a ring of light thrown off each eye (smooth, R.fxRing)
              const fq = (T - 1.2) / 0.7;
              if (fq > 0 && fq < 1 && R.fxRing) {
                g.save(); g.translate(ox, oy); g.scale(1, 0.7);
                R.fxRing(g, 0, 0, hc * (6 + 26 * ease(fq)), 0.9 * (1 - fq), 'gold', { css: 1.5 + 3 * (1 - fq) });
                g.restore();
              }
            }
          }
          arms(false);
          if (T >= this.SLAM && !s.slam) {
            s.slam = 1;
            if (R.shakeAt) R.shakeAt(10, 0.7);
            sfx('cardTake');
          }
          // spray off the water at their feet — and the slam's sheet of it:
          // round drops with their streaks (R.fxDrop), never cells
          const ds = cell * 0.55;
          if (up > 0) for (let i = 0; i < this.ARMS.length; i++) {
            const bx = W * this.ARMS[i][0];
            for (let n = 0; n < 16; n++) {
              const ph2 = (T * 1.4 + n / 16 + i * 0.37) % 1;
              const sx = bx + (rnd(i * 31 + n, 3) - 0.5) * W * 0.16, sy = H - ph2 * H * 0.12 * (0.5 + rnd(n, i));
              fxCall('fxDrop', g, sx, sy, 0, -H * 0.17, ds, '#e6f4fa', 0.8 * (1 - ph2) * up);
            }
          }
          const sq = (T - this.SLAM) / 0.9;
          if (sq > 0 && sq < 1) {
            for (let n = 0; n < 70; n++) {
              const x0 = W * (0.15 + 0.85 * rnd(n, 91)), vy = H * (0.18 + 0.3 * rnd(n, 92)), vx = (rnd(n, 93) - 0.5) * W * 0.2;
              const yy = H - vy * sq * 2.2 + H * 0.9 * sq * sq * 2.2, xx = x0 + vx * sq;
              if (yy > H) continue;
              fxCall('fxDrop', g, xx, yy, vx, -vy * 2.2 + H * 3.96 * sq, ds * (n % 3 ? 1 : 1.6), n % 4 ? '#e6f4fa' : '#ffffff', 0.95 * (1 - sq));
            }
          }
          // the white water where it all comes up: a ragged foam band along the
          // bottom, its top edge a smooth churning curve
          if (hr > 0 || up > 0) {
            const lvl = Math.max(hr, up), n = Math.max(12, Math.ceil(W / (cell * 3)));
            g.save();
            g.fillStyle = 'rgba(230,243,250,' + (0.85 * lvl).toFixed(3) + ')';
            g.beginPath(); g.moveTo(0, H);
            for (let i = 0; i <= n; i++) {
              const x = i / n * W, hh = cell * (1.6 + 0.7 * Math.sin(i * 1.7 + T * 6) + 0.5 * Math.sin(i * 0.63 - T * 3.1));
              g.lineTo(x, H - hh);
            }
            g.lineTo(W, H); g.closePath(); g.fill();
            g.restore();
          }
      },
    },
  });

  /* ================= THE VOICES (js/audio.js) =================
     Synthesised, never a file. Each is gapped (Sound.GAP) so a fumbled
     double play never doubles a drone. */
  if (typeof Sound !== 'undefined' && Sound._VOICES && Sound.GAP) {
    Object.assign(Sound._VOICES, {
      // the fire catches: a whoosh climbing the band, a crackle, a low warmth
      cardBeacon(t, v) {
        this._noise({ at: t, hz: 300, to: 2400, dur: 0.6, q: 0.7, gain: 0.18 * v, atk: 0.12 });
        this._noise({ at: t, delay: 0.35, hz: 3000, to: 1800, dur: 0.5, q: 2.5, gain: 0.07 * v, rate: 1.8 });
        this._note({ at: t, hz: 110, to: 70, dur: 0.6, type: 'triangle', gain: 0.10 * v, lp: 500 });
      },
      // a hide unrolled on a table, a soft thump, and the find rising
      cardUnroll(t, v) {
        this._noise({ at: t, hz: 3800, to: 2200, dur: 0.7, q: 0.6, gain: 0.08 * v, atk: 0.1 });
        this._noise({ at: t, delay: 0.75, hz: 400, to: 160, dur: 0.18, q: 0.9, gain: 0.14 * v });
        this._note({ at: t, delay: 2.05, hz: 392, to: 587, dur: 0.5, type: 'sine', gain: 0.07 * v });
      },
      // an eye opening: a low shimmer rising under a glassy ring
      cardEye(t, v) {
        this._note({ at: t, hz: 146, to: 220, dur: 1.2, type: 'sine', gain: 0.12 * v, atk: 0.4 });
        this._note({ at: t, delay: 0.5, hz: 880, to: 1320, dur: 0.9, type: 'sine', gain: 0.05 * v, atk: 0.2 });
        this._noise({ at: t, hz: 5200, to: 3000, dur: 1.0, q: 3, gain: 0.03 * v, atk: 0.3 });
      },
      // four war-drum strokes, the last two close (on the show's own beats)
      cardDrums(t, v) {
        for (const [d, k] of [[0.27, 1], [0.95, 1], [1.63, 0.9], [1.94, 1.15]]) {
          this._note({ at: t, delay: d, hz: 82, to: 46, dur: 0.42, type: 'sine', gain: 0.32 * v * k });
          this._noise({ at: t, delay: d, hz: 260, to: 90, dur: 0.22, q: 0.9, gain: 0.22 * v * k, filter: 'lowpass' });
        }
      },
      // a band turns: two strokes
      cardDrum(t, v) {
        for (const d of [0.17, 0.71]) {
          this._note({ at: t, delay: d, hz: 82, to: 46, dur: 0.4, type: 'sine', gain: 0.28 * v });
          this._noise({ at: t, delay: d, hz: 260, to: 90, dur: 0.2, q: 0.9, gain: 0.18 * v, filter: 'lowpass' });
        }
      },
      // the sun goes out: a deep drone swelling, and at totality the floor drops away
      cardDrone(t, v) {
        this._note({ at: t, hz: 55, dur: 4.6, type: 'sawtooth', gain: 0.10 * v, lp: 240, atk: 1.2 });
        this._note({ at: t, hz: 82.4, dur: 4.2, type: 'sine', gain: 0.09 * v, atk: 1.4 });
        this._note({ at: t, delay: 2.0, hz: 41, to: 33, dur: 3.2, type: 'sine', gain: 0.24 * v, atk: 0.12 });
        this._noise({ at: t, delay: 2.0, hz: 220, to: 60, dur: 2.4, q: 0.8, gain: 0.16 * v, filter: 'lowpass', rate: 0.5 });
      },
      // the deep answers: a sub swell under the sea rushing in
      cardDeep(t, v) {
        this._note({ at: t, hz: 49, to: 33, dur: 2.6, type: 'sine', gain: 0.30 * v, atk: 0.6 });
        this._noise({ at: t, hz: 600, to: 120, dur: 2.2, q: 0.6, gain: 0.18 * v, filter: 'lowpass', atk: 0.5, rate: 0.6 });
      },
      // the beast's eyes open: a growl from under the sea, rough and falling
      cardRoar(t, v) {
        this._note({ at: t, hz: 92, to: 52, dur: 1.4, type: 'sawtooth', gain: 0.16 * v, lp: 380, atk: 0.08 });
        this._note({ at: t, hz: 61, to: 38, dur: 1.6, type: 'sine', gain: 0.26 * v, atk: 0.06 });
        this._noise({ at: t, hz: 340, to: 110, dur: 1.2, q: 1.2, gain: 0.14 * v, filter: 'lowpass', rate: 0.7 });
      },
      // a hull dragged under: a crash and the water closing over it
      cardTake(t, v) {
        this._noise({ at: t, hz: 1600, to: 300, dur: 0.6, q: 0.5, gain: 0.24 * v });
        this._note({ at: t, hz: 70, to: 40, dur: 0.6, type: 'sine', gain: 0.22 * v });
        this._noise({ at: t, delay: 0.3, hz: 2400, to: 900, dur: 0.8, q: 0.7, gain: 0.08 * v, rate: 1.4 });
      },
    });
    Object.assign(Sound.GAP, { cardBeacon: 1.0, cardUnroll: 2.0, cardEye: 2.0, cardDrums: 3.0, cardDrum: 1.0, cardDrone: 4.0, cardDeep: 3.0, cardRoar: 3.0, cardTake: 0.35 });
  }
})();
