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
  // a ring made OF dots — never a stroked arc (the house's rule)
  const ring = (g, cx, cy, r, n, sy, sz) => {
    sz = sz || 2;
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2;
      g.fillRect(snap(cx + Math.cos(a) * r), snap(cy + Math.sin(a) * r * (sy || 1)), sz, sz);
    }
  };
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

    /* ---------------- THE KRAKEN'S ACT (sim time, G.frame) ---------------- */
    krakenTick(dt) {
      const K = S.deck && S.deck.kraken, fx = this.FX.krakens_call;
      if (!K || !fx) { if (S.deck) S.deck.kraken = null; return; }
      K.t += dt;
      for (const a of K.acts) {
        if (a.phase === 'done') continue;
        if (a.phase === 'wait') {
          if (K.t < a.at) continue;
          const boat = Units.get(a.id);
          // gone, or slipped off the open sea, before the deep reached it
          if (!boat || boat.hp <= 0 || !G.openWaterAt(boat.x | 0, boat.y | 0)) { a.phase = 'done'; continue; }
          a.x = boat.x; a.y = boat.y; a.phase = 'rise'; a.t = 0;
          boat.path = null; boat.task = null;   // HELD for the rise, as the world's kraken holds its boat
          this.light(disc(a.x | 0, a.y | 0, fx.SIGHT));
          continue;
        }
        a.t += dt;
        if (a.phase === 'rise') {
          const boat = Units.get(a.id);
          if (boat) { boat.path = null; a.x = boat.x; a.y = boat.y; }
          if (a.t > fx.RISE) {
            if (boat && boat.hp > 0) {
              boat.krakenTaken = true;
              Units.damage(boat, 99999, 0, 'P');   // a KILL — the player's own act
              K.took++;
              if (window.R && G.visibleAt(a.x | 0, a.y | 0)) { if (R.shakeAt) R.shakeAt(7, 0.6); if (R.impact) R.impact(a.x, a.y, 'stone', 'blast'); }
              sfx('cardTake');
            }
            a.phase = 'thrash'; a.t = 0;
          }
        } else if (a.phase === 'thrash' && a.t > fx.THRASH) { a.phase = 'sink'; a.t = 0; }
        else if (a.phase === 'sink' && a.t > fx.SINK) a.phase = 'done';
      }
      if (!K.hit && K.t >= fx.COAST_S) { K.hit = true; fx.batter(K); }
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
      for (const a of K.acts) if (a.phase !== 'wait' && a.phase !== 'done') out.push({ x: a.x | 0, y: a.y | 0, r: kf.SIGHT });
      if (K.t < kf.COAST_S + kf.TAIL) for (const c of K.coast) out.push({ x: c.x | 0, y: c.y | 0, r: kf.COAST_SIGHT });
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
            const a = -Math.PI * (0.05 + 0.9 * rnd(k, 31)), v = 40 + rnd(k, 37) * 70, age = t - rnd(k, 41) * 0.08;
            if (age < 0) continue;
            const ex = x + Math.cos(a) * v * age, ey = y - 4 - Math.sin(a) * v * age + 120 * age * age;
            fxCall('fxDot', g, ex, Math.min(y + 2, ey), k % 3 ? 1 : 1.4, 1 - age / 0.45, age < 0.18 ? 'gold' : 'bronze');
          }
          // the pillar: up in a breath, held, then settling to a watch fire
          const H = p < 0.12 ? 3.8 * ease(p / 0.12) : p < 0.5 ? 3.8 : 3.8 - 2.6 * ease((p - 0.5) / 0.5);
          const Wd = TL * (p < 0.5 ? 0.95 : 0.95 - 0.45 * ease((p - 0.5) / 0.5));
          flame(g, x, y, H * TL, Wd, t, 1.7);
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
        const now = Deck.now(), TL = CFG.TILE, v = view(2), t = performance.now() / 1000, F = FIRE();
        for (const pt of e.pts || []) {
          if (!(pt.until > now) || !inView(v, pt.x, pt.y)) continue;
          const left = pt.until - now, k = left < 0.25 ? Math.max(0.25, left / 0.25) : 1;   // it gutters at the end
          const x = (pt.x + 0.5) * TL, y = (pt.y + 0.5) * TL + TL * 0.25, sd = pt.x * 0.7 + pt.y;
          // the hearth stones, lit on their inner faces
          for (let n = 0; n < 9; n++) {
            const a = n / 9 * Math.PI * 2, sx = snap(x + Math.cos(a) * TL * 0.38), sy = snap(y + Math.sin(a) * TL * 0.17);
            g.fillStyle = '#4a4740'; g.fillRect(sx - 2, sy - 2, 4, 4);
            g.fillStyle = Math.sin(a) < 0 ? '#8a8272' : '#6a655a'; g.fillRect(sx - 2, sy - 2, 4, 2);
          }
          // the logs, crossed
          g.fillStyle = '#3a2614';
          for (let d = -6; d <= 6; d += 2) { g.fillRect(snap(x + d), snap(y - 2 + d * 0.3), 2, 4); g.fillRect(snap(x + d), snap(y - 2 - d * 0.3), 2, 4); }
          g.fillStyle = '#6e4a26'; g.fillRect(snap(x - 6), snap(y - 4), 4, 2); g.fillRect(snap(x + 4), snap(y - 4), 4, 2);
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
        const W = CFG.W, H = CFG.H, M = 8, aw = W * 2 + M * 2, ah = H * 2 + M * 2;
        const art = document.createElement('canvas'); art.width = aw; art.height = ah;
        const ink = document.createElement('canvas'); ink.width = aw; ink.height = ah;
        const a = art.getContext('2d'), k = ink.getContext('2d');
        // written pixel by pixel into ImageData (a 146px hide is 21k pixels —
        // one putImageData, not 21k fillRects, at the moment the card lands)
        const ai = a.createImageData(aw, ah), ad = ai.data, ki = k.createImageData(aw, ah), kd = ki.data;
        const put = (d, x, y, c) => { if (x < 0 || y < 0 || x >= aw || y >= ah) return; const i = (y * aw + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
        const SKIN = [196, 161, 112], DARK = [168, 129, 78], PALE = [214, 183, 136], MID = [189, 152, 102], RIM = [140, 106, 62];
        const CHAR = [42, 32, 22], WOOD = [78, 64, 38], ORE = [106, 86, 64], GOLD = [184, 134, 26], BORDER = [58, 44, 30];
        const WASH = [168, 156, 126], WAVE = [64, 80, 88];   // the sea: a cool wash, its waves inked in dashes
        // the hide: a warm skin, blotched, its edge torn
        for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
          const e = Math.min(x, y, aw - 1 - x, ah - 1 - y), h = hash(x * 977 + y * 131);
          if (e < 2 && h % 3 === 0) continue;
          put(ad, x, y, e < 1 ? RIM : h % 17 === 0 ? DARK : h % 23 === 0 ? PALE : h % 7 === 0 ? MID : SKIN);
        }
        // a drawn border, with the hand's gaps
        for (let x = 4; x < aw - 4; x++) if (hash(x * 31) % 9) { put(kd, x, 4, BORDER); put(kd, x, ah - 5, BORDER); }
        for (let y = 4; y < ah - 4; y++) if (hash(y * 37) % 9) { put(kd, 4, y, BORDER); put(kd, aw - 5, y, BORDER); }
        /* the world, in charcoal: the SEA washed and inked as waves (a dash
           and its two shoulders, rows staggered — the minimap's blue shape,
           read as water), the coast drawn, crags and woods marked */
        const terr = S.map.seenTerrain, wet = t => t === T.WATER || t === T.MOAT;
        const wave = (px, py) => {
          const band = Math.floor(py / 4), ry = py % 4, cx = ((px + band * 3) % 7 + 7) % 7;
          return (ry === 0 && (cx === 1 || cx === 2)) || (ry === 1 && (cx === 0 || cx === 3));
        };
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (!MapGen.onBoard(x, y)) continue;
          const t = terr[y * W + x], ax = M + x * 2, ay = M + y * 2;
          if (wet(t)) {
            for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
              put(ad, ax + dx, ay + dy, WASH);
              if (wave(ax + dx, ay + dy)) put(kd, ax + dx, ay + dy, WAVE);
            }
            continue;
          }
          for (const [ox, oy, px, py, pw, ph] of [[1, 0, 1, 0, 1, 2], [-1, 0, 0, 0, 1, 2], [0, 1, 0, 1, 2, 1], [0, -1, 0, 0, 2, 1]]) {
            const nx = x + ox, ny = y + oy;
            if (MapGen.inB(nx, ny) && wet(terr[ny * W + nx]))
              for (let yy = 0; yy < ph; yy++) for (let xx = 0; xx < pw; xx++) put(kd, ax + px + xx, ay + py + yy, CHAR);
          }
          if (t === T.MOUNTAIN && (x + y) % 2 === 0) { put(kd, ax, ay + 1, CHAR); put(kd, ax + 1, ay, CHAR); }
          else if (t === T.FOREST && (x * 3 + y) % 3 === 0) put(kd, ax, ay, WOOD);
          else if (t === T.HILLS) put(kd, ax + 1, ay + 1, ORE);
          else if (t === T.GOLDORE) { put(kd, ax, ay, GOLD); put(kd, ax + 1, ay, GOLD); put(kd, ax, ay + 1, GOLD); put(kd, ax + 1, ay + 1, GOLD); }
        }
        // home: the player's own hall, a small square they will know
        const tc = Bld.tcOf('P');
        if (tc) {
          const hx = M + tc.x * 2 - 1, hy = M + tc.y * 2 - 1;
          for (let q = 0; q < 6; q++) { put(kd, hx + q, hy, CHAR); put(kd, hx + q, hy + 5, CHAR); put(kd, hx, hy + q, CHAR); put(kd, hx + 5, hy + q, CHAR); }
        }
        a.putImageData(ai, 0, 0); k.putImageData(ki, 0, 0);
        s.art = art; s.ink = ink; s.aw = aw; s.ah = ah; s.M = M;
      },
      hide(g, s, p) {
        if (!s.art) this._hideArt(s);
        const B = this.BEAT, W = R.cv.width, H = R.cv.height, T = s.t, LIFT = B.LIFT;
        const k = Math.max(2, Math.floor(Math.min(W * 0.84 / s.aw, H * 0.62 / s.ah)));
        const dw = s.aw * k, dh = s.ah * k, x0 = Math.round((W - dw) / 2), y0 = Math.round(H * 0.46 - dh / 2);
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
          // (the nib's glint is light — a smooth four-point spark at the
          // device's own resolution; the hide and its charcoal stay pixel art)
          if (dr > 0 && dr < s.aw - 2 && T < 2.2) fxCall('fxSpark', g, x0 + dr * k + k, y0 + (0.5 + 0.4 * Math.sin(T * 10.5)) * dh + k, 5.5, 1, 'white', { diag: true });
          // a compass rose in the corner, inked as the drawing reaches it
          if (dr > s.aw * 0.8) {
            const qx = x0 + (s.aw - 14) * k, qy = y0 + 13 * k;
            g.fillStyle = '#2a2016';
            for (let d = -5; d <= 5; d++) { g.fillRect(qx + d * k, qy, k, k); g.fillRect(qx, qy + d * k, k, k); }
            for (let d = -2; d <= 2; d++) { g.fillRect(qx + d * k, qy + d * k, k, k); g.fillRect(qx + d * k, qy - d * k, k, k); }
            g.fillStyle = '#8e2e1e'; g.fillRect(qx - k, qy - 6 * k, k * 3, k * 2);   // north, in ochre
          }
          // the relic struck with an X in red ochre, and the walk to it dotted from home
          const r = S.relic, home = Bld.tcOf('P');
          if (s.relic && r && T > B.X) {
            const pop = 1 + 1.4 * (1 - ease((T - B.X) / 0.3));
            const cx = x0 + (s.M + (r.x + r.w / 2) * 2) * k, cy = y0 + (s.M + (r.y + r.h / 2) * 2) * k, arm = Math.round(4 * pop) * k;
            if (home) {
              const hx = x0 + (s.M + Bld.cx(home) * 2) * k, hy = y0 + (s.M + Bld.cy(home) * 2) * k;
              const L = Math.hypot(cx - hx, cy - hy), n = Math.max(2, Math.floor(L / (k * 3))), upto = Math.round(n * Math.min(1, (T - 2.13) / 0.3));
              g.fillStyle = '#8e2e1e';
              for (let i = 1; i < upto; i++) {
                const q = i / n, wob = Math.sin(q * 9) * k * 2;
                g.fillRect(Math.round((hx + (cx - hx) * q - (cy - hy) / L * wob) / k) * k, Math.round((hy + (cy - hy) * q + (cx - hx) / L * wob) / k) * k, k, k);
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
        for (const rx of [x0 - k * 2, x0 + un * k - k * 2]) {
          g.fillStyle = '#6e5130'; g.fillRect(rx, y0 - k * 2, k * 4, dh + k * 4);
          g.fillStyle = '#9a7646'; g.fillRect(rx + k, y0 - k * 2, k, dh + k * 4);
          g.fillStyle = '#3a2814'; g.fillRect(rx + k * 3, y0 - k * 2, k, dh + k * 4);
        }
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
              const L = Math.hypot(mx - ex, my - ey), steps = Math.max(2, Math.floor(L / 10));
              for (let k = 1; k < steps; k++) if (k / steps < q * 1.6 && (k + i) % 2 === 0) fxCall('fxDot', g, ex + (mx - ex) * k / steps, ey + (my - ey) * k / steps, 0.9, 0.9 * (1 - q * 0.5), 'gold');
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
        this.almond(g, x, y, hw, hh, c * 4.6, look, 3.2);
        // the lashes over the upper lid, curving out
        if (open > 0.5) {
          g.save();
          g.strokeStyle = '#1b1410'; g.lineWidth = 2.2; g.lineCap = 'round';
          for (let k = -3; k <= 3; k++) {
            const u = k / 4.2, lx = x + u * hw, ly = y - hh * (1 - u * u) * 0.98;
            g.beginPath(); g.moveTo(lx, ly - 1); g.lineTo(lx + u * c * 1.2, ly - c * 1.3 * (open - 0.4)); g.stroke();
          }
          g.restore();
        }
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
      SEAL: { cx: 70, cy: 86, r: 40, band: 4 },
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
          q.fillStyle = k <= 1 || k > band - 1 ? '#160e08' : lit > 0.35 ? F[3] : lit > -0.35 ? F[2] : '#8a5a1c';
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
          const cell = Math.max(2, Math.floor(Math.min(W * 0.5, (B.y1 - B.y0) * 0.34) / N)), base = cell;
          const D = N * cell, x0 = Math.round(W / 2 - D / 2), y0 = Math.round(foot - (1 - ease(Math.min(1, q))) * D * 0.4);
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
         — the one nearest the band's middle — fluttering in three hard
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
        const x = snap(lead.x * TL), y = snap(top + D * 0.1), fr = ((s.t * 6) | 0) % 3, F = FIRE();
        const a = s.t < 0.3 ? s.t / 0.3 : Math.min(1, (this.TURN_S - s.t) / 1);
        g.globalAlpha = qa(a, 4);
        g.fillStyle = '#2a1a10'; g.fillRect(x - 1, y - 30, 2, 30);                 // the pole
        g.fillStyle = F[2]; g.fillRect(x - 2, y - 32, 4, 2);                       // its gold cap
        const RED = ['#5a120c', '#8e1c12', '#b8301c'];
        for (let row = 0; row < 14; row += 2) {                                    // the cloth, in hard rows
          const w = 16 - (row > 10 ? (row - 10) * 2 : 0), wave = [0, 2, 0][(fr + (row >> 2)) % 3];
          g.fillStyle = '#160e08'; g.fillRect(x + 1, y - 28 + row, w + 2 + wave, 2);
          g.fillStyle = RED[row < 4 ? 2 : row < 10 ? 1 : 0]; g.fillRect(x + 1, y - 28 + row, w + wave, 2);
        }
        // the clasp: two gold bars crossed over the cloth
        g.fillStyle = F[3];
        g.fillRect(x + 5, y - 23, 8, 2); g.fillRect(x + 7, y - 25, 2, 6); g.fillRect(x + 11, y - 25, 2, 6);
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
        const TL = CFG.TILE, x0 = (s.fx != null ? s.fx : s.x) * TL, y0 = (s.fy != null ? s.fy : s.y) * TL, T0 = s.t, F = FIRE();
        const v = view(3);
        if (!inView(v, x0 / TL, y0 / TL)) return;
        // a ring of stones and the logs, then the fire on them
        g.fillStyle = '#5a554c';
        ring(g, x0, y0 + 2, TL * 0.36, 9, 0.45, 4);
        g.fillStyle = '#4a3220';
        g.fillRect(snap(x0 - TL * 0.3), snap(y0 - 2), snap(TL * 0.6), 4);
        g.fillRect(snap(x0 - 4), snap(y0 - TL * 0.12), 8, 4);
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
      sunDraw(g, cx, cy, k, off, total, blaze, now, a) {
        if (!(a > 0.01) || !R.fxGlow || !R.fxRays || !R.fxRing) return;
        const RS = this.RS * k, TAU = Math.PI * 2;
        if (!total) {
          // a day sun: its light, eight short rays turning, the disc
          R.fxGlow(g, cx, cy, RS * 2, 0.7 * a, 'gold', { soft: 2.4 });
          R.fxRays(g, cx, cy, { n: 8, r0: RS * 1.12, r1: RS * 1.66, a: 0.95 * a, tone: 'gold', dir: now * 0.2, w0: k * 0.9, w1: k * 0.35, t: now, seed: 5, vary: 0.35, fall: 1.1 });
          const gr = g.createRadialGradient(cx - RS * 0.22, cy - RS * 0.22, 0, cx, cy, RS * 1.08);
          for (const [u, c] of [[0, '#fff7da'], [0.42, '#ffe590'], [0.78, '#ffd35a'], [0.92, '#f7b43e'], [1, '#e8942a']]) gr.addColorStop(u, R._fxC(c, a));
          g.save(); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, RS * 1.08, 0, TAU); g.fill(); g.restore();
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
            R.fxRays(g, bx, by, { n: 16, r0: k * 2.5, r1: k * 2.5 + maxR * grow, a: 1 - q * 0.5, tone: 'white', dir: 0.2, w0: k * 0.75, w1: k * 0.2, t: now, seed: 23, vary: 0.45, fall: 1.1 });
            R.fxSpark(g, bx, by, (8 + 10 * (1 - q)) * k / (R.dpr || 1), 1 - q * 0.5, 'white', { diag: true });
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
      RISE: 1.6, THRASH: 1.4, SINK: 1.6,     // the world's own act's beats (R.drawKraken fades on them)
      /* THE MAP'S ACTS WAIT FOR THE SKY'S MOMENT: the deep answers over the
         whole screen first (the show, ~3.6s), and the first hull is reached
         as the sky's beast goes down — the map's beast surfacing where the
         sky's sank. Played under the moment, the takes and the blow on the
         shore went on behind a colossal head and nobody saw the payoff. */
      FIRST: 2.8, GAP: 0.85,                 // the first rise, then one every GAP seconds
      COAST_S: 3.8, TAIL: 2.6,               // the shore is battered at COAST_S; its watch holds TAIL more
      COAST_REAR: 1.1,                       // the arm that batters it breaks the surface this long before
      SIGHT: 3, COAST_SIGHT: 2,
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
        const K = {
          t: 0, n: Deck.playedCount(), hit: false, took: 0, struck: 0, razed: 0,
          acts: t.ships.map((u, i) => ({ id: u.id, x: u.x, y: u.y, at: this.FIRST + i * this.GAP, phase: 'wait', t: 0 })),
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
        let e = this.COAST_S + this.TAIL;
        for (const a of K.acts) e = Math.max(e, a.at + this.RISE + this.THRASH + this.SINK);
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
         sea): the open water darkens, every rise churns foam rings and the
         take throws a splash, tentacles come up out of the sea and slam down
         on the shore. ONE BEAST TO A CLUSTER: acts rising within CLUSTER
         tiles of a beast already up are its ARMS, not more beasts — two
         bodies half over each other read as a glitch, never as one monster
         (the host is render state, a WeakMap on the act, never in S). The
         body is the beast art's (R.drawKrakenAct, js/beasts.js) where it has
         landed, else R.drawKraken — the two swap points of the art pass.
         The cluster is as wide as the DRAWN beast: the body is 7 tiles across
         with its ring of white water (224px at the beasts' one whole scale,
         Beasts.KRAKEN), and at 2.5 two hulls four tiles apart raised two
         bodies stacked half over each other. And the whole act is clipped to
         the board: nothing is drawn in the black. */
      CLUSTER: 7,
      _host: new WeakMap(),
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
        for (const c of K.coast) this.tentacle(g, c, tt, v);
        const live = K.acts.filter(ac => ac.phase !== 'wait' && ac.phase !== 'done');
        for (const ac of live) {
          if (this._host.has(ac)) continue;
          const h = live.find(o => o !== ac && this._host.get(o) === o && Math.hypot(o.x - ac.x, o.y - ac.y) <= this.CLUSTER);
          this._host.set(ac, h || ac);
          /* each body that surfaces is FRAMED (Deck.view): in the middle of
             the open band, under the minimap, above the bottom bar — its spot
             is in sight from here on (the act lights it) */
          if (!h && Deck.view.holds('kraken') && R.krakenBodyAt) {
            const at = R.krakenBodyAt(ac.x, ac.y);
            Deck.view.aim('kraken', at.x, at.y, Deck.view.zoomFor(this.KZ.art, this.KZ.fill), 0.55, 3.4);
          }
        }
        for (const ac of live) {
          if (!G.visibleAt(ac.x | 0, ac.y | 0)) continue;
          // the hull it takes, as it stands, for the take (render state)
          if (ac.phase === 'rise') this.keepHull(ac);
          onWater(() => this.foam(g, ac));
          if (this._host.get(ac) === ac) {
            if (R.drawKrakenAct) R.drawKrakenAct(g, dt, ac, { untilTake: true }); else R.drawKraken(g, ac);
          } else this.grab(g, ac, this._host.get(ac));
          this.seized(g, ac, this._host.get(ac));
        }
      },
      /* THE TAKE IS SEEN, HULL BY HULL ("four of their ships dragged under"
         used to be a toast — no hull was ever seen seized). The hull as it
         last stood is kept (its own sprite and box, render state on the act),
         and from the blow it is drawn SEIZED: an arm of the deep comes up out
         of the water beside it and coils over it, the hull heels over toward
         the beast in hard steps and is dragged down through the surface — cut
         off at its own waterline, the way a hull goes under — the blow
         throwing up a splash of water, and a second as the last of it goes. */
      _hullOf: new WeakMap(),
      keepHull(ac) {
        const u = Units.get(ac.id);
        if (!u || u.hp <= 0 || !R.unitSprite) return;
        try {
          const img = R.unitSprite(u), B = R.unitBox(u), D = R.frameBox(u, img, B);
          this._hullOf.set(ac, { img, D, x: u.x, y: u.y, top: R.frameTop(u.y, B, D) - u.y * CFG.TILE });
        } catch (e) {}
      },
      SEIZE: { tilt: [0.12, 0.22, 0.32, 0.42], under: 0.95, drag: 0.9 },
      seized(g, ac, host) {
        if (ac.phase !== 'thrash') return;
        const H = this._hullOf.get(ac);
        if (!H) return;
        const TL = CFG.TILE, Z = this.SEIZE, t = ac.t;
        const bst = window.Beasts && Beasts.st(ac), bx = host && host !== ac ? host.x : bst && bst.body ? bst.body.x : ac.x + 1;
        const side = bx > H.x ? 1 : -1;
        const hx = snap(H.x * TL), wl = snap(H.y * TL + TL * 0.3);
        // the blow: water thrown up where the arm came down on it
        if (R.drawSplash) R.drawSplash(g, hx, wl, t, TL * 0.95, ac.id);
        const q = c01((t - 0.12) / Z.under), down = snap(TL * Z.drag * q * q);
        if (q < 1) {
          const tilt = t < 0.12 ? 0 : side * Z.tilt[Math.min(3, (q * 4) | 0)];
          g.save();
          g.beginPath(); g.rect(hx - TL * 2, wl - TL * 3, TL * 4, TL * 3); g.clip();   // under its waterline it is gone
          g.translate(hx, wl + down);
          g.rotate(tilt);
          g.drawImage(H.img, -H.D / 2, H.top - TL * 0.3, H.D, H.D);
          // the coil: an arm up out of the water on the beast's side, over the hull and down round it
          const lift = (1 - q) * TL * 0.45, pts = [];
          for (let i = 0; i <= 16; i++) {
            const k = i / 16, ang = Math.PI * (0.02 + 1.12 * k);
            pts.push({ x: side * Math.cos(ang) * TL * 0.6, y: -Math.sin(ang) * (TL * 0.5 + lift) + TL * 0.04, r: Math.max(2, 6.5 - k * 3.4) });
          }
          this.arm(g, pts, 2);
          g.restore();
        }
        // …and the sea closing over it as the last of it goes down
        if (R.drawSplash) R.drawSplash(g, hx, wl, t - (0.12 + Z.under * 0.82), TL * 0.7, ac.id + 7);
      },
      /* the water it churns, at the device's own resolution (the operator's
         ruling on the effects): rings of broken foam rolling out (R.fxFoam),
         the spray thrown up by the take as round drops with their streaks
         (R.fxDrop), and the whirl closing over the hull as arcs of foam
         turning in — never rings of 2px dots. The caller clips it to the water. */
      foam(g, ac) {
        const TL = CFG.TILE, x = ac.x * TL, y = ac.y * TL + TL * 0.35;
        if (ac.phase === 'rise') {
          for (let j = 0; j < 3; j++) {
            const q = (ac.t / this.RISE * 1.6 + j / 3) % 1, r = TL * (0.5 + 1.8 * q);
            fxCall('fxFoam', g, x, y, r, r * 0.45, 0.85 * (1 - q), { css: 1.6 - q * 0.7, seed: ac.id + j, spin: ac.t * 0.3 });
          }
        } else if (ac.phase === 'thrash') {
          const q = c01(ac.t / 1.0), r1 = TL * (0.8 + 2.6 * ease(q)), r2 = TL * (0.5 + 1.5 * ease(q)), r3 = TL * (1.2 + 0.2 * Math.sin(ac.t * 9));
          fxCall('fxFoam', g, x, y, r1, r1 * 0.5, 1 - q, { css: 1.8 - q, seed: ac.id + 5, spin: ac.t * 0.2 });
          fxCall('fxFoam', g, x, y, r2, r2 * 0.5, 1 - q, { css: 1.5, seed: ac.id + 6, spin: -ac.t * 0.3 });
          for (let k = 0; k < 16; k++) {               // the spray thrown up by the take
            const vx = (rnd(ac.id, k) - 0.5) * 120, vy = 60 + rnd(ac.id, k + 40) * 110, tt = ac.t;
            const sy = y - vy * tt + 160 * tt * tt;
            if (sy > y) continue;
            fxCall('fxDrop', g, x + vx * tt, sy, vx, -vy + 320 * tt, k % 2 ? 1.6 : 1, k % 3 ? '#dceef4' : '#ffffff', 1 - q);
          }
          fxCall('fxFoam', g, x, y, r3, r3 * 0.45, 0.6 * (1 - q * 0.5), { css: 1.3, seed: ac.id + 7, spin: ac.t * 0.5 });
        } else {
          // the whirl closing over it: short arcs of foam turning in toward the middle
          const q = c01(ac.t / this.SINK), a = 0.75 * (1 - q);
          if (a > 0.01) {
            g.save();
            g.lineCap = 'round'; g.strokeStyle = '#e6f4fa'; g.globalAlpha = a; g.lineWidth = 1.6 * (R.fxPx ? R.fxPx(g) : 1);
            for (let k = 0; k < 9; k++) {
              const an = k / 9 * Math.PI * 2 + ac.t * 4, rr = TL * (1.6 - 1.2 * q) * (0.6 + 0.4 * ((k % 3) / 2));
              g.beginPath(); g.ellipse(x, y, rr, rr * 0.45, 0, an, an + 0.55); g.stroke();
            }
            g.restore();
          }
        }
      },
      /* AN ARM OF THE BEAST THAT IS ALREADY UP, for a hull taken beside it:
         out of the water on the far side from the body, up and over, DOWN on
         the hull at the take — then it drags it under and goes after it. */
      grab(g, ac, host) {
        if (window.Beasts && Beasts.tentReady() && R.drawTentacle) return this.grabArt(g, ac, host);
        const TL = CFG.TILE, side = host && host.x > ac.x ? -1 : 1;
        const bx = ac.x * TL + side * TL * 1.05, by = ac.y * TL + TL * 0.45, hx = ac.x * TL, hy = ac.y * TL;
        let tipX, tipY, reach;
        if (ac.phase === 'rise' && ac.t < this.RISE - 0.14) {
          // rearing up out of the water, curling over toward the hull
          const u = ease(ac.t / (this.RISE - 0.14)), sway = Math.sin(ac.t * 3.3 + ac.id);
          const pts = this.spine(bx, by, -Math.PI / 2 + side * 0.32, TL * 2.7 * u, -side * (0.7 + 0.25 * sway), 7.5, sway, 18);
          this.arm(g, pts, 2);
          const fr = TL * (0.45 + 0.12 * Math.sin(ac.t * 12));
          fxCall('fxFoam', g, bx, by + 4, fr, fr * 0.45, 0.85 * u, { css: 1.4, seed: ac.id + 9, spin: ac.t });
          return;
        }
        if (ac.phase === 'rise') {            // …and DOWN on the hull at the take
          const q = (ac.t - (this.RISE - 0.14)) / 0.14;
          tipX = bx + (hx - bx) * q; tipY = by - TL * 2.6 * (1 - q) + (hy - by) * q; reach = 1;
        } else if (ac.phase === 'thrash') {
          const q = c01(ac.t / this.THRASH);
          tipX = hx + Math.sin(ac.t * 14) * 3; tipY = hy + TL * 0.6 * q; reach = 1 - 0.45 * q;
        } else {
          const q = ease(c01(ac.t / 0.7));
          tipX = hx + (bx - hx) * q; tipY = hy + TL * 0.6 + TL * 0.3 * q; reach = 0.55 * (1 - q);
        }
        if (reach <= 0.03) return;
        const cx = (bx + tipX) / 2 - side * TL * 0.25, cy = Math.min(by, tipY) - TL * 1.2 * reach;
        const N = 20, pts = [], wr = Math.sin(ac.t * 10) * 2;
        for (let i = 0; i <= N; i++) {
          const q = i / N, a = (1 - q) * (1 - q), b2 = 2 * (1 - q) * q, d = q * q;
          pts.push({ x: a * bx + b2 * cx + d * tipX + Math.sin(q * 6 + ac.t * 9) * wr * q,
                     y: a * by + b2 * cy + d * tipY, r: Math.max(2, (8 - 6 * q) * (0.55 + 0.45 * reach)) });
        }
        this.arm(g, pts, 2);
        const fr = TL * (0.45 + 0.12 * Math.sin(ac.t * 12));
        fxCall('fxFoam', g, bx, by + 4, fr, fr * 0.45, 0.85 * reach, { css: 1.4, seed: ac.id + 9, spin: ac.t });
      },
      /* …DRAWN: the kraken-tentacle strip (R.drawTentacle, js/beasts.js),
         the world kraken's own arm. It breaks the surface half a tile out
         from the hull on the far side from the body, rears over it, PLUNGES
         (7) onto it and SPLASHES (8) on the take — R.krakenSlam, once, as it
         lands — and from the take the hull is drawn SEIZED, the arm coiled
         over it and dragging it under (seized); the strip's own after-beat
         (rising out of its splash where the hull was) stands down for it. */
      grabArt(g, ac, host) {
        const side = host && host.x > ac.x ? -1 : 1;
        const arm = ac.phase === 'rise' ? ac.t : ac.phase === 'thrash' ? this.RISE + ac.t : -1;
        const f = arm >= 0 ? Beasts.strikeFrame(arm, this.RISE) : -1;
        if (f < 0) return;
        const before = arm < this.RISE, rx = ac.x + side * 0.55;
        if (!before) { this.slamOnce(ac, ac.x, ac.y, arm - this.RISE); return; }
        const x = f === 7 ? rx + (ac.x - rx) * 0.6 : rx;
        R.drawTentacle(g, x, ac.y, f, side);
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
         water to the tip, at a `cell` pixel grid (2 in the world, ~8 device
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
      /* a tentacle: up out of the open water beside the building, over, and
         DOWN on it at the blow — then back into the sea. */
      tentacle(g, c, tt, v) {
        if (!inView(v, c.x, c.y) && !inView(v, c.wx, c.wy)) return;
        if (!G.visibleAt(c.x | 0, c.y | 0) && !G.visibleAt(c.wx | 0, c.wy | 0)) return;
        /* DRAWN (the kraken-tentacle strip, R.drawTentacle): out of the open
           water beside the building, rearing toward it, the PLUNGE (7)
           reaching in, and the SPLASH (8) breaking over the building itself on
           the blow — R.krakenSlam, once — then back to the sea it came from,
           heaving up out of its own splash and going down (Beasts.strikeFrame) */
        if (window.Beasts && Beasts.tentReady() && R.drawTentacle) {
          const arm = tt - (this.COAST_S - this.COAST_REAR), f = Beasts.strikeFrame(arm, this.COAST_REAR);
          if (f < 0) return;
          const side = c.x >= c.wx ? 1 : -1, before = arm < this.COAST_REAR, on = !before && f === 8 && arm - this.COAST_REAR < 0.26;
          const x = on ? c.x : f === 7 ? c.wx + (c.x - c.wx) * 0.55 : c.wx, y = on ? c.y : f === 7 ? c.wy + (c.y - c.wy) * 0.55 : c.wy;
          R.drawTentacle(g, x, y, f, side, arm - this.COAST_REAR);
          if (on) this.slamOnce(c, c.x, c.y, arm - this.COAST_REAR);
          if (!before) this.debris(g, c, tt);
          return;
        }
        const t0 = this.COAST_S - 0.7, t1 = this.COAST_S + 1.6;
        if (tt < t0 || tt > t1) return;
        const TL = CFG.TILE, ox = c.wx * TL, oy = c.wy * TL, bx = c.x * TL, by = c.y * TL;
        let tipX, tipY, reach;
        if (tt < this.COAST_S) {                          // rearing up out of the sea
          const u = ease((tt - t0) / 0.7);
          tipX = ox + (bx - ox) * 0.25; tipY = oy - TL * 2.8 * u; reach = u;
        } else if (tt < this.COAST_S + 0.12) {            // the slam
          const u = (tt - this.COAST_S) / 0.12;
          tipX = ox + (bx - ox) * (0.25 + 0.75 * u); tipY = oy - TL * 2.8 * (1 - u) + (by - oy) * u; reach = 1;
        } else if (tt < this.COAST_S + 0.8) { tipX = bx; tipY = by; reach = 1; }
        else {                                            // drawn back under
          const u = ease((tt - this.COAST_S - 0.8) / 0.8);
          tipX = bx + (ox - bx) * u; tipY = by + (oy - by) * u; reach = 1 - u;
        }
        if (reach <= 0.02) return;
        const cx = (ox + tipX) / 2 + (tipY - oy) * 0.15, cy = Math.min(oy, tipY) - TL * 1.3 * reach;
        const N = 22, pts = [];
        const writhe = Math.sin(tt * 11) * 2;
        for (let i = 0; i <= N; i++) {
          const q = i / N, a = (1 - q) * (1 - q), b2 = 2 * (1 - q) * q, d = q * q;
          pts.push({ x: a * ox + b2 * cx + d * tipX + Math.sin(q * 6 + tt * 9) * writhe * q,
                     y: a * oy + b2 * cy + d * tipY, r: Math.max(2, (9 - 7 * q) * (0.5 + 0.5 * reach)) });
        }
        this.arm(g, pts, 2);
        // foam where it leaves the water (R.fxFoam), and the shore thrown up off the slam
        const f1 = TL * (0.5 + 0.15 * Math.sin(tt * 12)), f2 = TL * (0.85 + 0.1 * Math.sin(tt * 9));
        fxCall('fxFoam', g, ox, oy + 4, f1, f1 * 0.45, 0.85 * reach, { css: 1.5, seed: c.id + 3, spin: tt });
        fxCall('fxFoam', g, ox, oy + 4, f2, f2 * 0.45, 0.85 * reach, { css: 1.2, seed: c.id + 4, spin: -tt * 0.7 });
        this.debris(g, c, tt);
      },
      // the shore thrown up where the blow lands: clods flying out and
      // falling, rough shapes at the device's own resolution (R.fxChunk)
      debris(g, c, tt) {
        if (tt < this.COAST_S || tt >= this.COAST_S + 0.6) return;
        const TL = CFG.TILE, bx = c.x * TL, by = c.y * TL, q = (tt - this.COAST_S) / 0.6;
        for (let k = 0; k < 14; k++) {
          const an = k / 14 * Math.PI * 2, rr = TL * (0.3 + 1.3 * ease(q)) * (0.7 + 0.3 * rnd(c.id, k));
          fxCall('fxChunk', g, bx + Math.cos(an) * rr, by + Math.sin(an) * rr * 0.5 - TL * 0.5 * Math.sin(q * Math.PI), 1.8 + rnd(c.id, k + 20) * 1.4, q * 9 + k, k % 3 ? '#c9b48a' : '#8e7a58', 1 - q, c.id + k);
        }
      },
      /* THE HEAD that rises in the sky moment: a colossal mantle in coarse
         cells, lit from the upper left, mottled, its brow heavy over two
         sockets — built ONCE per play (render state on the show) as a small
         canvas, one pixel a cell, and blown up nearest-neighbour. The eyes
         are drawn live over it (they open). */
      HEAD: { w: 66, h: 44 },
      _headArt(s) {
        const { w, h } = this.HEAD, K = this.KR;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const q = c.getContext('2d'), im = q.createImageData(w, h), d = im.data;
        const rgb = hx => [parseInt(hx.slice(1, 3), 16), parseInt(hx.slice(3, 5), 16), parseInt(hx.slice(5, 7), 16)];
        const P = { ink: rgb(K.ink), deep: rgb('#1c1426'), hide: rgb(K.hide), ridge: rgb(K.ridge), lit: rgb(K.lit), glint: rgb(K.glint) };
        const cx = w / 2, cy = h + 2, rx = w / 2 - 1, ry = h + 1;
        const inside = (x, y) => { const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry; return nx * nx + ny * ny <= 1; };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (!inside(x, y)) continue;
          const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1);
          const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
          const light = -nx * 0.55 - ny * 0.9 + (hash(x * 131 + y * 977) % 100) / 900;
          let col = edge ? P.ink : light > 0.86 ? P.lit : light > 0.62 ? P.ridge : light > 0.3 ? P.hide : P.deep;
          // mottling: dark blotches in clusters, a few pale scars on the lit crown
          const m = hash(((x >> 1) * 53) ^ ((y >> 1) * 197));
          if (!edge && m % 11 === 0) col = P.deep;
          if (!edge && light > 0.7 && hash(x * 7 + y * 31) % 37 === 0) col = P.glint;
          const i = (y * w + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
        }
        // the brow ridges over the two sockets, and the sockets themselves
        for (const ex of [-1, 1]) {
          const ox = Math.round(cx + ex * 12), oy = 22;
          for (let k = -6; k <= 6; k++) {
            const bx = ox + k, by = oy - 5 - Math.round(2.2 * Math.cos(k / 6 * Math.PI / 2)) + (ex * k > 0 ? 1 : 0);
            for (const [yy, col] of [[by, P.lit], [by + 1, P.ink]]) {
              if (bx < 0 || bx >= w || yy < 0 || yy >= h) continue;
              const i = (yy * w + bx) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
            }
          }
          for (let yy = oy - 3; yy <= oy + 3; yy++) for (let xx = ox - 5; xx <= ox + 5; xx++) {
            if (((xx - ox) / 5.5) ** 2 + ((yy - oy) / 3.4) ** 2 > 1) continue;
            const i = (yy * w + xx) * 4; d[i] = P.ink[0]; d[i + 1] = P.ink[1]; d[i + 2] = P.ink[2]; d[i + 3] = 255;
          }
        }
        q.putImageData(im, 0, 0);
        s.head = c;
      },
      // an eye in its socket, `open` 0..1, at cell px; the slit pupil watches
      eye(g, x, y, cell, open, look, T) {
        if (open <= 0) return;
        const hw = 4, hh = Math.max(1, Math.round(2.6 * open));
        for (let yy = -hh; yy <= hh; yy++) for (let xx = -hw; xx <= hw; xx++) {
          if ((xx / (hw + 0.5)) ** 2 + (yy / (hh + 0.5)) ** 2 > 1) continue;
          const d = Math.abs(xx - look);
          g.fillStyle = d < 0.6 && Math.abs(yy) <= hh ? '#120a08' : d < 1.6 ? '#ffd86a' : Math.abs(yy) === hh ? '#a8561a' : '#f2a32a';
          g.fillRect(x + xx * cell, y + yy * cell, cell, cell);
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
          if (s.art == null || (!s.art && T < 0.2)) s.art = !!this.skyFrames();
          if (s.art) this.skyArt(g, s, T, W, R.cv.height);
          else this.skyOld(g, s, T, W, H, mn);
          // THE WORDS — the acts' one title (R.actTitle), clear of the toasts and the map
          // — over the head when there is room above it, else under its waterline
          if (T > 1.75 && T < 3.1 && R.actTitle) {
            const dpr = R.dpr || 1, low = s.headTop != null && s.headTop < R.actTitleTop() + 120 * dpr;
            R.actTitle(g, 'THE DEEP ANSWERS', 'The kraken rises against the rival', Math.min(1, (T - 1.75) / 0.3) * Math.min(1, (3.1 - T) / 0.4),
              { y: low ? s.wlY + 26 * dpr : 0 });
          }
        },
      },
      // the strips the sky's beast is drawn from, or null while they travel
      skyFrames() {
        const A = window.Assets;
        if (!A || !A.fxFrames) return null;
        const head = A.fxFrames('kraken-thrash'), arm = A.fxFrames('kraken-tentacle');
        return head && head.length >= 8 && arm && arm.length >= 13 ? { head, arm } : null;
      },
      /* THE PROCEDURAL KRAKEN — the sky's stand-in while the strips travel:
         a mantle in coarse cells, two eyes, four arms on spines. */
      skyOld(g, s, T, W, H, mn) {
          // under the sea line nothing of the world shows — the HUD stands there
          const cell = Math.max(4, Math.round(mn / 110));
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
      /* THE SKY'S BEAST, DRAWN — the very kraken the map's acts wear
         (js/beasts.js): kraken-thrash for the head, writhing on its own
         frames, kraken-tentacle for every arm, each blown up by a WHOLE
         multiple, nearest-neighbour, so an art pixel stays a square however
         big the beast gets. Beats, in the procedural moment's time:
           0.0  the deep closes in from the edges; a churning sea rises along
                the sea line (the top of the bottom bar)
           0.3  the head SURFACES from the middle out — a widening hole in
                the sea edged in white water, the world kraken's own rule —
                spray thrown up and rings of white water rolling out
           0.45 the arms come up out of the water, two behind the head, two
                before it, each mirrored and on its own clock, rearing
           1.05 the EYES OPEN (lids drawn over the art's own eyes, lifted in
                hard steps): a growl, a shake, rings of light off each eye
           1.62 the greatest arm SLAMS (its strip's plunge and splash): the
                screen shakes, a sheet of spray, white-water rings
           2.5  the arms go down into their own splashes, the head sinks back
                through a closing ring of foam, and the act plays on the map
         Every mark is a hard pixel; rings are made of dots; nothing is
         filtered; the light the eyes throw is ADDED in hard alpha steps. */
      SKY: {
        // the two eyes of each kraken-thrash frame, art px [x0, y0, x1, y1]
        // (measured off the strip: the whole iris, its dark rim included) —
        // the stand-in for the eye's own rows (skyEyes) on a canvas that
        // cannot be read
        EYES: [[[88, 101, 96, 112], [127, 101, 135, 112]], [[88, 102, 96, 113], [127, 102, 135, 113]],
               [[88, 102, 96, 113], [127, 102, 135, 114]], [[88, 101, 96, 112], [127, 101, 135, 112]],
               [[88, 99, 96, 110], [127, 99, 135, 110]], [[88, 97, 96, 108], [127, 97, 135, 108]],
               [[88, 97, 96, 108], [127, 97, 135, 108]], [[88, 99, 96, 109], [127, 98, 135, 110]]],
        BASE: [80, 132],     // where a tentacle leaves the water, in its 160px frame
        /* the arms: `off` from the middle in widths of the head's frame, but
           never further out than `cap` of the screen (a phone is narrower than
           the head; a wide window must not fling them off on their own),
           `dk` the head's multiple + this, mirrored, up / slam / down times (s),
           behind the head or before it */
        ARMS: [{ off: -0.36, cap: 0.33, dk: -1, mir: 1, at: 0.45, slam: 0, out: 2.5, back: 1 },
               { off: 0.36, cap: 0.33, dk: -1, mir: 0, at: 0.6, slam: 0, out: 2.58, back: 1 },
               { off: -0.55, cap: 0.37, dk: 1, mir: 0, at: 0.72, slam: 1.62, out: 2.66, back: 0 },
               { off: 0.6, cap: 0.44, dk: 0, mir: 1, at: 0.92, slam: 0, out: 2.76, back: 0 }],
        // the sea and the foam, in the strip's own colours
        SEA: ['#09041e', '#141531', '#1a203d', '#212f4c'],
        FOAM: ['#f0fbfe', '#e3f3fd', '#b1cfe8', '#9fc1dd'],
        LID: ['#33273e', '#20152e', '#09041e'],
        HEAD_FPS: 9, ARM_FPS: 8,
      },
      /* THE EYES OF ONE FRAME, row by row: [[y, x0, x1]…] per eye, read off
         the frame itself (the iris is the only orange on the head) once per
         frame canvas — so a lid follows the slant of the eye it closes, and
         nothing of the iris peeps out under it. A canvas that cannot be read
         (a tainted file:// page) takes the measured boxes instead. Render
         state only (a WeakMap on the frame). */
      _eyes: new WeakMap(),
      skyEyes(fr, fi) {
        let m = this._eyes.get(fr);
        if (m) return m;
        m = null;
        try {
          const X = 80, Y = 88, w = 66, h = 32, d = fr.getContext('2d').getImageData(X, Y, w, h).data;
          const sp = [{}, {}];
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const k = (y * w + x) * 4, r = d[k], gg = d[k + 1], bb = d[k + 2];
            if (d[k + 3] < 128 || !(r > 120 && r > gg + 30 && gg > bb)) continue;
            const e = sp[X + x < 112 ? 0 : 1], s = e[Y + y] || (e[Y + y] = [X + x, X + x]);
            if (X + x < s[0]) s[0] = X + x;
            if (X + x > s[1]) s[1] = X + x;
          }
          m = sp.map(e => Object.keys(e).map(Number).sort((a, b) => a - b).map(y => [y, e[y][0], e[y][1]]));
          if (!m[0].length || !m[1].length) m = null;
        } catch (e) { m = null; }
        if (!m) m = (this.SKY.EYES[fi] || this.SKY.EYES[0]).map(([x0, y0, x1, y1]) => {
          const rows = [];
          for (let y = y0; y <= y1; y++) rows.push([y, x0 - 1, x1 + 1]);
          return rows;
        });
        this._eyes.set(fr, m);
        return m;
      },
      /* which frame of the tentacle strip an arm shows at T, or -1: it comes
         up out of its own splash (8→12), rears and writhes (0↔6), and — the
         greatest — PLUNGES (7) and splashes (8) on the slam before rising
         again (9→12); then it goes down the way it came (…0, 11→8) */
      skyArmFrame(T, a) {
        const { at, slam, out } = a;
        const live = t => {
          const e = t - at;
          if (e < 0) return -1;
          if (e < 0.4) return 8 + Math.min(4, (e / 0.08) | 0);
          let from = at + 0.4;
          if (slam) {
            if (t < slam - 0.1) return Math.min(6, ((t - from) / Math.max(0.1, slam - 0.1 - from) * 7) | 0);
            if (t < slam) return 7;
            if (t < slam + 0.26) return 8;
            if (t < slam + 0.58) return 9 + Math.min(3, ((t - slam - 0.26) / 0.08) | 0);
            from = slam + 0.58;
          }
          const k = ((t - from) * this.SKY.ARM_FPS | 0) % 12;
          return k <= 6 ? k : 12 - k;
        };
        if (T < out) return live(T);
        const f0 = live(out);
        if (f0 < 0) return -1;
        const n = ((T - out) / 0.06) | 0;
        if (f0 >= 7) return n < 1 ? f0 : n - 1 < 4 ? 11 - (n - 1) : -1;   // mid-slam: straight down into the sea
        if (n <= f0) return f0 - n;
        const j = n - f0 - 1;
        return j < 4 ? 11 - j : -1;
      },
      /* THE BEAST IN THE SKY'S MOMENT RISES OUT OF THE REAL SEA. It used to
         come up from the bottom of the screen over whatever was there — the
         rival's meadow and hall — on a flat navy band with a ruler-straight
         foam line laid over the grass, while the real sea sat at the top of
         the frame. Now the view is first framed on the deep's own spot
         (Deck.view, at the play: `s.at`, chosen from what the player knows)
         and the head comes up out of THAT water: its waterline is the spot's
         own row on the screen, its sea (the frame's dark whirl — Beasts.split)
         is laid on the water only, through the traced coast's outline
         (R.waterBodyPath), the beast stands up out of its waterline — whole
         above it, below it only where there is water — and every ring and
         whirl of foam is on the water. Sized by whole multiples to the room
         above its waterline; nothing of it on the off-map black. */
      skyArt(g, s, T, W, H) {
        const Q = this.SKY, F = this.skyFrames();
        if (!F) return;
        const sm = g.imageSmoothingEnabled;
        g.imageSmoothingEnabled = false;
        const TL = CFG.TILE, dpr = R.dpr || 1, zz = (R.cam && R.cam.z || 1) * dpr;
        const scr = (wx, wy) => ({ x: (wx * TL - R.cam.x) * zz, y: (wy * TL - R.cam.y) * zz });
        const at = s.at || { x: (R.cam.x + W / zz / 2) / TL, wl: (R.cam.y + H * 0.68 / zz) / TL };
        const A = scr(at.x, at.wl != null ? at.wl : at.y);
        // the world's own scale, by a whole number: the head that rises here
        // is the beast that will surface on the map, as big as it is there
        const top = Math.round(((R.topReserve || 56) + 8) * dpr);
        const WLr = 112 + Beasts.KRAKEN.waterline;                        // the waterline's row in the frame
        const hk = Math.max(2, Math.round(zz));
        const FW = 224 * hk, cell = hk;
        const wl = Math.round(A.y);                                       // THE WATERLINE, on the screen
        const armX = a => snap(cx0 + Math.sign(a.off) * Math.min(Math.abs(a.off) * FW, a.cap * W));
        const hr = T < 0.3 ? 0 : T < 1.3 ? ease((T - 0.3) / 1.0) : T < 2.75 ? 1 : 1 - ease((T - 2.75) / 0.8);
        const bob = Math.round(Math.sin(T * 1.6)) * hk;
        const cx0 = Math.round(Math.max(FW * 0.36, Math.min(W - FW * 0.36, A.x)));
        const hx = snap(cx0 - FW / 2);
        const hy = snap(wl - WLr * hk + (1 - hr) * Beasts.KRAKEN.sinkPx * hk + bob);
        const cx = hx + 112 * hk;
        s.wlY = wl; s.headTop = wl - (WLr - 10) * hk;   // where the words may go (show.draw)
        // the water (the traced coast, in this screen's own transform) and the board
        const wp = R.waterBodyPath ? R.waterBodyPath() : null;
        const B = R.boardPx(), b0 = scr(B.x0 / TL, B.y0 / TL), b1 = scr(B.x1 / TL, B.y1 / TL);
        const clipWater = () => { if (!wp) return; g.setTransform(zz, 0, 0, zz, -R.cam.x * zz, -R.cam.y * zz); g.clip(wp); g.setTransform(1, 0, 0, 1, 0, 0); };
        const onWater = fn => { g.save(); clipWater(); try { fn(); } finally { g.restore(); } };
        g.save();
        g.beginPath(); g.rect(Math.round(b0.x), Math.round(b0.y), Math.round(b1.x - b0.x), Math.round(b1.y - b0.y)); g.clip();
        // THE ARMS behind the head, out of the far side of its whirlpool
        const arm = (a, front) => {
          const f = this.skyArmFrame(T, a);
          if (f < 0) return;
          const ka = Math.max(2, hk + a.dk), fr = F.arm[f], sp = f >= 7 && f <= 10 ? Beasts.split(fr) : null, img = sp ? sp.dry : fr;
          const bx = armX(a), by = front ? wl + 2 * ka : hy + 98 * hk;
          const draw = () => {
            g.save();
            g.translate(bx, by);
            if (a.mir) g.scale(-1, 1);
            g.drawImage(img, -Q.BASE[0] * ka, -Q.BASE[1] * ka, img.width * ka, img.height * ka);
            g.restore();
          };
          // up out of the water: whole above the waterline, under it only on the water
          g.save(); g.beginPath(); g.rect(0, -H, W, wl + H); g.clip(); draw(); g.restore();
          onWater(() => { g.beginPath(); g.rect(0, wl, W, H); g.clip(); draw(); });
          // its blow throws WATER, never the strip's shards of ice
          if (sp && a.slam && R.drawSplash) { g.save(); g.translate(bx, by); g.scale(ka / 2, ka / 2); R.drawSplash(g, 0, 0, T - a.slam, 30, 77); g.restore(); }
        };
        /* WHITE WATER: rings of broken foam rolling out over the sea — off the
           head as it breaks the surface, off the slam — on the water only, laid
           on the sea UNDER the beast (a ring drawn over its arms read as a
           dashed ring on the screen, not water round a body); and, below, the
           spray thrown up into the air. At the device's own resolution
           (R.fxFoam, R.fxDrop — the operator's ruling on the effects): the
           beast is pixel art, the water it throws is not cells. */
        const slamA = Q.ARMS.find(a => a.slam), SL = slamA.slam;
        const rings = (x, y, t0, n, R0, R1, life) => onWater(() => {
          for (let r = 0; r < n; r++) {
            const q = (T - t0 - r * 0.14) / life;
            if (q <= 0 || q >= 1) continue;
            const rr = R0 + (R1 - R0) * ease(q);
            fxCall('fxFoam', g, x, y, rr, rr * 0.3, 0.9 * (1 - q), { css: 2.4 - q * 1.2, seed: r * 13 + (t0 * 10 | 0), spin: T * 0.15, col: '#e3f3fd', deep: '#b1cfe8' });
          }
        });
        rings(cx, wl, 0.35, 3, 70 * hk, 190 * hk, 1.3);
        const ka = Math.max(2, hk + slamA.dk), sx0 = armX(slamA), sy0 = wl + 2 * ka;
        rings(sx0, sy0, SL, 3, 20 * ka, 120 * ka, 1.0);
        if (hr > 0) for (const a of Q.ARMS) if (a.back) arm(a, false);
        // THE HEAD: up out of its waterline, its own frames writhing
        if (hr > 0) {
          const fi = ((T * Q.HEAD_FPS) | 0) % F.head.length, fr = F.head[fi], sp = Beasts.split(fr);
          // its sea — the dark whirl and the foam — on the water only
          onWater(() => { g.globalAlpha = Math.min(1, hr * 1.6); g.drawImage(sp ? sp.wet : fr, hx, snap(wl - WLr * hk + bob), FW, FW); });
          const body = sp ? sp.dry : fr;
          g.save(); g.beginPath(); g.rect(0, -H, W, wl + H); g.clip(); g.drawImage(body, hx, hy, FW, FW);
          /* THE EYES OPEN: lids over the art's own eyes — an upper lid in the
             lit hide, a lower in the shadow, each edged in black — drawn back
             from the middle row in hard steps until the iris burns through */
          const eo = T < 1.05 ? 0 : T < 1.35 ? qa((T - 1.05) / 0.3, 4) : T < 2.65 ? 1 : qa(Math.max(0, 1 - (T - 2.65) / 0.2), 4);
          // the lids open in whole rows of the art; the LIGHT they let out is not stepped
          const eoL = T < 1.05 ? 0 : T < 1.35 ? (T - 1.05) / 0.3 : T < 2.65 ? 1 : Math.max(0, 1 - (T - 2.65) / 0.2);
          const E = fr.width === 224 ? this.skyEyes(fr, fi) : [];
          if (eo < 1) for (const rows of E) {
            const y0 = rows[0][0], y1 = rows[rows.length - 1][0], mid = (y0 + y1 + 1) / 2, half = (y1 - y0 + 1) / 2;
            const open = Math.round(eo * half);
            for (const [yy, x0, x1] of rows) {
              const up = yy + 0.5 < mid, gap = up ? mid - (yy + 1) : yy - mid;   // whole rows between this row and the middle
              if (gap < open) continue;                                         // the open slit
              g.fillStyle = gap < open + 1 ? Q.LID[2] : up ? Q.LID[0] : Q.LID[1];
              g.fillRect(hx + x0 * hk, hy + yy * hk, (x1 - x0 + 1) * hk, hk);
            }
          }
          g.restore();
          const deep = c01((hr - 0.5) * 2);
          if (deep > 0) onWater(() => { g.beginPath(); g.rect(0, wl, W, H); g.clip(); g.globalAlpha = deep; g.drawImage(body, hx, hy, FW, FW); });
          // …and the light they throw: a breathing glow round each eye, and the
          // flare that rolls off it as it opens — smooth light at the device's
          // own resolution (R.fxGlow / fxRing), never rings of added dots
          if (eo > 0) {
            if (!s.eyes) { s.eyes = 1; if (R.shakeAt) R.shakeAt(6, 0.6); sfx('cardRoar'); }
            for (const rows of E) {
              const mr = rows[rows.length >> 1];
              const ox = hx + ((mr[1] + mr[2] + 1) / 2) * hk, oy = hy + ((rows[0][0] + rows[rows.length - 1][0] + 1) / 2) * hk;
              this.eyeLight(g, ox, oy, hk * 9, eoL * (0.7 + 0.3 * Math.sin(T * 5)));
              const fq = (T - 1.15) / 0.7;
              if (fq > 0 && fq < 1 && R.fxRing) {
                g.save(); g.translate(ox, oy); g.scale(1, 0.7);
                R.fxRing(g, 0, 0, hk * (8 + 30 * ease(fq)), 0.9 * (1 - fq), 'gold', { css: 1.4 + 3.2 * (1 - fq) });
                g.restore();
              }
            }
          }
        }
        // THE ARMS before it
        for (const a of Q.ARMS) if (!a.back) arm(a, true);
        // THE SLAM: the camera jolts, the water answers
        if (T >= SL && !s.slam) {
          s.slam = 1;
          if (R.shakeAt) R.shakeAt(10, 0.7);
          sfx('cardTake'); sfx('splash');
        }
        // (the white water's rings rolled out under the beast, above)
        const spray = (x0, y0, t0, n, spread, up, seed, sz) => {
          for (let k = 0; k < n; k++) {
            const st = t0 + rnd(seed + k, 1) * 0.35, tt = T - st;
            if (tt <= 0 || tt > 1.1) continue;
            const vx = (rnd(seed + k, 2) - 0.5) * spread, vy = up * (0.5 + rnd(seed + k, 3) * 0.6);
            const x = x0 + (rnd(seed + k, 4) - 0.5) * spread * 0.4 + vx * tt, y = y0 - vy * tt + H * 0.9 * tt * tt;
            if (y > y0) continue;
            fxCall('fxDrop', g, x, y, vx, -vy + H * 1.8 * tt, sz * (k % 3 ? 0.55 : 0.95), Q.FOAM[k % 3], 1 - tt / 1.1);
          }
        };
        spray(cx, wl - 4 * hk, 0.4, 56, 150 * hk, (wl - top) * 0.7, 700, hk);
        spray(sx0, sy0, SL, 70, 120 * ka, (wl - top) * 0.9, 900, ka);
        // the whirl closing over it as it goes down, on the water: arcs of foam turning in
        if (T > 2.75 && hr > 0) onWater(() => {
          g.lineCap = 'round'; g.strokeStyle = Q.FOAM[1]; g.globalAlpha = Math.min(1, 0.9 * hr); g.lineWidth = hk * 0.9;
          for (let i = 0; i < 14; i++) {
            const an = i / 14 * Math.PI * 2 + T * 3, rr2 = (40 + 90 * hr) * hk * (0.7 + 0.3 * ((i % 3) / 2));
            g.beginPath(); g.ellipse(cx, wl, rr2, rr2 * 0.3, 0, an, an + 0.32); g.stroke();
          }
        });
        g.restore();
        g.imageSmoothingEnabled = sm;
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
