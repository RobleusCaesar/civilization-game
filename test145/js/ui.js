"use strict";
/* Touch/mouse input, build menu, selection panel, top bar, toasts, save/load. */

const UI = {
  sel: null,          // {type:'unit'|'bld', id}
  placing: null,      // building key while placing
  placeTile: null,
  /* ---- PLACEMENT MODE (tests/placement.mjs) ---- a tap arms a key from the
     build menu; a translucent true-art ghost then rides the finger over a
     green/red validity grid, and a ✓/✗ pair commits or discards. All state is
     UI-local and never saved; exitPlacement() is the ONLY way out and clears
     every scrap of it. The wall keeps its own proven line-drag flow. */
  placeGhost: null,     // {x, y, set} — snapped footprint origin; set = ✓/✗ showing
  placeMap: null,       // Uint8Array W*H: 0 valid · 1 invalid · 255 no grid cell
  placeMapStamp: null,  // {gen, day, t} — what the cached validity map was built against
  placeVerdict: null,   // {ok, why, afford} for the ghost's tile (live, seal included)
  placeDragging: false, // a finger is dragging the ghost right now
  placePtr: null,       // {x, y, touch} last pointer position while placing (edge scroll)
  _placeAffordT: 0,     // afford re-check cadence
  _placeCueOk: null,    // last verdict for the valid↔invalid crossing cue
  pointers: new Map(),
  pinchD: 0,
  downAt: null,
  lastTap: null,         // {x,y,t} of the last committed tap — for double-tap detection
  refreshT: 0,
  menuCollapsed: false,  // build menu tucked away for a bigger view
  panelHidden: false,    // selection panel tucked away — the selection itself survives
  miniCollapsed: false,  // minimap hidden
  builderFor: null,      // villager id that will build the next placed building
  confirmDemolish: 0,    // building id awaiting demolish confirmation
  /* kept APART from confirmDemolish on purpose: a building can offer both
     Cancel and Demolish, and one shared slot would arm the pair together */
  confirmCancel: 0,      // building id awaiting cancel-the-works confirmation
  /* A TWO-TAP CONFIRM IS TWO DECISIONS, NEVER ONE DOUBLE-TAP (tests/banish.mjs,
     boats-moat-scuttle.mjs, build-cancel.mjs): the first tap arms by
     relabelling the same button in place, so a quick double-tap used to arm
     AND confirm in one gesture — a house demolished, a villager banished. Each
     slot remembers when it was armed; a confirming tap inside CONFIRM_GAP_MS
     of that is the same gesture, ignored, and the button stays armed. The gap
     is read off the taps' OWN timestamps, so a busy frame between them can
     neither stretch a double-tap into two decisions nor squeeze two into one. */
  CONFIRM_GAP_MS: 400,
  _armedAt: { confirmDemolish: 0, confirmCancel: 0 },
  _tapTime(e) { return (e && e.timeStamp > 0) ? e.timeStamp : performance.now(); },
  QUICK_MS: 250, QUICK_SLOP: 16,   // a flick this short and this small is a tap (build 210)
  armConfirm(slot, id, e) { this[slot] = id; this._armedAt[slot] = this._tapTime(e); this.renderPanel(); },
  confirmTooSoon(slot, e) { return this._tapTime(e) - (this._armedAt[slot] || 0) < this.CONFIRM_GAP_MS; },
  wallDrag: null,        // tile chain while dragging a wall line
  wallGhost: null,       // [{x,y,ok,mask}] preview of the dragged line
  terraDrag: null,       // tile chain while dragging a sapper dig/clear line
  terraGhost: null,      // [{x,y,ok}] preview of the dragged terraform line
  moveDragArm: null,     // {ax,ay} press landed ON the selection — a drag becomes a move order
  moveDrag: null,        // {ax,ay,sx,sy} live drag-to-move: tether anchor (tiles) + finger (screen)
  moveFlash: null,       // {x,y,t,life} confirmation pulse where a drag order landed
  settingRally: null,    // building id waiting for a rally-point tap
  rallyRing: null,       // {rally, t, life}: the once-blink round a rally's target (R.draw)
  /* The build menu. NO GATE HERE — a gate is not raised on open ground, it is
     cut into a wall you have already built: select a standing section and use
     "🚪 Build Gate" (see the wall panel in renderPanel / the `togate` action).
     Wall sits immediately left of the Watchtower: the two defensive works read
     together. */
  // …and LAST, always last, the Ancient Wonder (tests/wonder.mjs) — the end of
  // the list because it is the end of the game
  // the Gold Mine is deliberately NOT here (CFG.BUILDINGS.mine.noMenu): a seam
  // is found and claimed in the field, never raised from the menu
  MENU_KEYS: ['house', 'road', 'farm', 'lumber', 'quarry', 'lodge', 'wall', 'tower', 'barracks', 'stable', 'range', 'dock', 'siege', 'sapper', 'warcamp', 'trade', 'wonder'],
  // the keys laid by DRAGGING a line instead of placing one ghost: the wall, and the road (js/roads.js)
  isLine(k) { return k === 'wall' || k === 'road'; },
  RES_NAME: { food: 'Food', wood: 'Wood', stone: 'Stone', gold: 'Gold' },
  tradeNeed: null,            // Trading Post step 1 → 2: what the caravan brings home

  // paint a sprite into an icon canvas: back it at 64px and scale the WHOLE
  // sprite in (sprites are now 64px — a naive drawImage would clip to a corner),
  // so menu/panel thumbnails read clearly whatever the source resolution.
  /* THE ART IS THE ICON, ALWAYS (tests/art-pipeline.mjs). Every icon in the
     game is painted straight from the SAME drawable the map draws, so a
     redesigned building — procedural edit or a dropped-in PNG — shows up in
     the build menu and the panel with no manifest and no code change.

     Painting is IDEMPOTENT: a canvas remembers the sprite it currently holds
     and re-drawing the same one costs nothing. That is what lets the callers
     below simply ask on every frame instead of trying to guess WHEN art
     changed — and guessing is exactly what was broken, since building PNGs
     decode asynchronously LONG after the menu was laid out at boot, so the
     icon kept the procedural drawing for the whole session. */
  /* `px` is the canvas's own size: the build cards hold theirs at 192 (build
     214 — a 58px card picture on a 3x phone is 174 device pixels, and a 64px
     canvas blown up to it was the soft icon the critique saw); the panel's
     keeps 64. A call that names no size keeps the size the canvas was given
     (so asking again stays free, tests/art-pipeline.mjs). Procedural art is
     drawn nearest-neighbour into it (whole multiples of its 32px grid), PNG
     art smoothly. */
  iconInto(ic, spr, px, menuKey) {
    if (!spr) return;
    px = px || ic._cfPx || 64;
    if (ic._cfIcon === spr && ic.width === px) return;   // already showing this exact drawable
    ic._cfIcon = spr; ic._cfPx = px;
    ic.width = px; ic.height = px;
    const g = ic.getContext('2d');
    if (menuKey && this.paintMenuTerrain(g, spr, px, menuKey)) return;
    // hand-authored PNG art keeps its aspect in the menu too — fit within the
    // icon, feet on the floor (the same reading as R.blitBld's anchor rule)
    if (spr._cfArt && spr.height !== spr.width) {
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      const s = Math.min(px / spr.width, px / spr.height);
      const w = spr.width * s, h = spr.height * s;
      g.drawImage(spr, (px - w) / 2, px - h, w, h);
      return;
    }
    // PNG art downscales smoothly (a 256px master decimated nearest-neighbour
    // shimmers); procedural pixel art keeps its hard-edged look
    g.imageSmoothingEnabled = !!spr._cfArt;
    if (spr._cfArt) g.imageSmoothingQuality = 'high';
    g.drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, px, px);
  },
  MENU_ICON_PX: 192,

  /* The map supplies the whole build strip. Only a missing family needs a
     separate menu PNG. Keep the legacy slot names for custom card artwork. */
  MENU_ART_DIR: 'assets/ui/build/',
  MENU_ART_V: 2,
  MENU_ART_TIERS: { road: 3, wall: 3 },
  menuArt: {},      // name → the decoded picture; null while on the wire, false once it failed
  menuArtName(key) {
    if (key === 'wonder') return window.S && S.wonder ? 'wonder-' + S.wonder : null;
    const n = this.MENU_ART_TIERS[key];
    return n ? key + '-l' + Math.max(1, Math.min(n, this.menuIconLevel(key))) : key;
  },
  wantMenuArt() {
    for (const key of this.MENU_KEYS) {
      const d = CFG.BUILDINGS[key];
      if (!d || d.noMenu) continue;
      if (key === 'wonder' && !this.wonderOffered()) continue;
      if (this.menuIconSprite(key)) continue;
      const nm = this.menuArtName(key);
      if (!nm) continue;
      if (this.menuArt[nm] !== undefined) continue;   // asked already: on the wire, landed or failed
      this.menuArt[nm] = null;
      const img = new Image();
      img.decoding = 'async';
      try { img.fetchPriority = 'low'; } catch (e) {}
      img.onload = () => { img._cfArt = true; this.menuArt[nm] = img; try { this.refreshMenu(); } catch (e) {} };
      img.onerror = () => { this.menuArt[nm] = false; };
      img.src = this.MENU_ART_DIR + nm + '.png?v=' + this.MENU_ART_V;
    }
  },

  init() {
    /* desktop parity for placement mode: Esc = the ✗ (discard the ghost,
       menu back with the choice intact), Enter = the ✓. Installed ONCE, for
       the session — gated on state, so entering/exiting placement a hundred
       times leaks nothing (tests/placement.mjs). */
    document.addEventListener('keydown', e => {
      if (!this.placing || this.isLine(this.placing) || !window.S) return;
      if (e.key === 'Escape') { this.cancelPlacement(); e.preventDefault(); }
      else if (e.key === 'Enter' && this.placeGhost && this.placeGhost.set) {
        this.confirmPlacement(); e.preventDefault();
      }
    });
    /* A PANEL BUTTON THAT ACTS IS AN ORDER GIVEN TODAY (G.noteAct): Stop,
       Defend, the horn, the levy, a doctrine, a gate, a trade… One listener
       on the panel itself (it outlives every re-render), in the capture
       phase so it hears the tap whatever the button's own handler does.
       Buttons that only turn the page are not orders: the trade's first
       step and its way back, the Tactics expander, the build-menu door and
       the banner bookkeeping. */
    const panelEl = document.getElementById('panel');
    if (panelEl) panelEl.addEventListener('click', e => {
      const b = e.target && e.target.closest && e.target.closest('[data-act]');
      if (b && !this.VIEW_ACTS[b.dataset.act] && !b.classList.contains('cant')) G.noteAct();
    }, true);
    // remembered preference: the unit help-text is tucked away until a player
    // asks for it (operator, build 182: "Start with the villager instructions
    // hidden… keep everything as clean as possible") — ℹ️ brings it back, −
    // puts it away again, and the choice persists across games (neo-unit-help:
    // '0' shown, '1' or never chosen hidden)
    try { this.helpHidden = localStorage.getItem('neo-unit-help') !== '0'; } catch (e) { this.helpHidden = true; }
    // saved-army heartbeat: banners follow their soldiers (see tickArmies)
    setInterval(() => { try { this.tickArmies(); } catch (e) {} }, 900);
    // rival-wonder countdown (tests/calm-peace.mjs): a standing warning while
    // the enemy monument rises — the days on it are the whole endgame clock
    setInterval(() => { try { this.tickWonderWarn(); } catch (e) {} }, 900);
    // the HUD's material (--wood-tex) is a vector in index.html's :root now —
    // drawn at the screen's own pixels, present from the first paint — and
    // the top bar's goods are drawn pictures in its markup (the .ric imgs, build 214)
    this.buildMenu();
    this.bindCanvas();
    this.bindButtons();
    /* THE HUD'S NUMBERS EXPLAIN THEMSELVES (PX-18, tests/hud-info.mjs): a tap
       or a click on a chip — the four goods, the tribe, the day — answers
       with a note in the rules' own numbers (UI.chipNote); Enter or Space does
       the same from the keyboard. The player's own question, so it is always
       answered (no collapse is asked for). Food's note carries the day's net,
       which no longer rides the chip itself (build 154). */
    this._chipEl = {};
    document.querySelectorAll('#topbar [data-chip]').forEach(el => {
      this._chipEl[el.dataset.chip] = el;
      const say = () => {
        if (!S || !S.res) return;
        const t = this.chipNote(el.dataset.chip);
        if (t) this.toast(t, 'note');
      };
      // a pointer's click leaves no focus behind, so Enter in placement (or the
      // deck's own keys) can never also open a note
      el.addEventListener('click', e => { say(e); if (e.detail) el.blur(); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); say(e); } });
    });
    // the small things that should simply work (js/feel.js): the keyboard,
    // the pause veil, the minimap drag, the alert's way there, the cursor
    if (typeof Feel !== 'undefined' && Feel.init) { try { Feel.init(); } catch (e) {} }
  },

  /* ---------------- build menu ---------------- */
  buildMenu() {
    const el = document.getElementById('buildmenu');
    el.innerHTML = '';
    /* a mouse wheel scrolls the row sideways — a desktop has no thumb to swipe
       it, and five cards sat past the window's edge (build 254; the deck's
       sheet does the same, js/deckui.js). Bound once: the menu is rebuilt. */
    if (!el._wheel) {
      el._wheel = true;
      el.addEventListener('wheel', e => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth + 1) { el.scrollLeft += e.deltaY; e.preventDefault(); }
      }, { passive: false });
    }
    for (const key of this.MENU_KEYS) {
      const d = CFG.BUILDINGS[key];
      if (d.noMenu) continue;   // claimed in the field, never bought (the Gold Mine)
      if (key === 'road' && !(window.Roads && Roads.on())) continue;   // the road builder switched off (CFG.ROADS)
      const btn = document.createElement('button');
      btn.className = 'bbtn'; btn.dataset.key = key;
      // the wonder's button is BUILT here but only SHOWN where the mode offers
      // it (refreshMenu) — the menu is laid out once, at boot, long before a
      // difficulty has been chosen
      if (key === 'wonder') btn.style.display = 'none';
      /* THE WONDER CARD READS AS THE GOAL, NOT AS A PRICE YOU CANNOT PAY
         (tests/calm-peace.mjs, the retention pass — 0 Wonder wins in every
         Calm game logged): last in the row and greyed to 45% for the whole
         run, it was the one card nobody ever scrolled to. It wears a gold
         rim and a "victory" ribbon, and under the price it says how far the
         town has SAVED toward it (refreshMenu) — a number that moves is a
         goal; a greyed price is furniture. */
      if (key === 'wonder') {
        btn.classList.add('wonder');
        const rib = document.createElement('div'); rib.className = 'bwin'; rib.textContent = '★ Victory';
        btn.appendChild(rib);
      }
      const ic = document.createElement('canvas');
      this.iconInto(ic, this.menuIconSprite(key), this.MENU_ICON_PX, key);
      btn.appendChild(ic);
      const nm = document.createElement('div'); nm.className = 'bname'; nm.textContent = this.cardName(d.name);
      const co = document.createElement('div');
      const cost0 = Bld.effCost('P', key);
      co.className = 'bcost' + (key === 'wonder' ? '' : this.priceFit(cost0));
      co.innerHTML = this.costHtml(cost0); co.dataset.c = Bld.costStr(cost0);
      btn.appendChild(nm); btn.appendChild(co);
      if (key === 'wonder') { const pg = document.createElement('div'); pg.className = 'bprog'; btn.appendChild(pg); }
      btn.addEventListener('click', () => {
        if (window.Scenarios && Scenarios.seen) Scenarios.seen(key);   // the NEW mark has done its job
        if (this.placing === key) { this.exitPlacement(); return; }   // tapping the lit button quits cleanly
        const tc = Bld.tcOf('P');
        if (d.reqTC && (!tc || tc.level < d.reqTC)) { this.toast(`Needs Town Center Lv ${d.reqTC}`, true); return; }
        // NOT affordable is no longer a refusal — placement opens in its amber
        // "scout the spot you're saving for" state, with ✓ disabled
        // …and the top bar points at whatever is short of it (js/feel.js)
        const cost0 = Bld.effCost('P', key), afford0 = Bld.canAfford(cost0);
        if (!afford0 && typeof Feel !== 'undefined' && Feel.short) Feel.short(cost0, { kind: 'build', key, name: d.name });
        if (this.isLine(key) && !afford0) { this.toast('Not enough resources: still needs ' + Bld.shortfall(cost0), true); return; }
        this.deselect();
        // tuck the build menu away so the whole map is visible to pick a site
        // (keepPlacing: don't cancel the building we just chose)
        this.setMenuCollapsed(true, true);
        if (this.isLine(key)) {
          this.placing = key;   // the wall (and the road) keep the line-drag flow
          // …which arms with no ghost and no grid, so it says how it works:
          // the next drag LAYS the line (PX-11, tests/placement.mjs)
          // (in a journey world the guide's ring shows where: Prologue.toolQuiet)
          if (!(window.Prologue && Prologue.toolQuiet && Prologue.toolQuiet('arm')))
            this.toast(key === 'road' ? 'Drag along the ground to lay a road — release to build'
              : 'Drag along the ground to lay a wall — release to build', 'note');
        }
        else this.enterPlacement(key);
        this.refreshMenu();
      });
      el.appendChild(btn);
    }
  },

  /* What tier a NEW building of this key would be raised at. Everything is
     raised at Lv 1 — except walls and gates, which go up at the village-wide
     fort tier (Bld.buildSpec). So once the ring has been re-faced in stone the
     button shows stone, matching what the villager will actually build, instead
     of the starter palisade for the rest of the game. */
  menuIconLevel(key) {
    // the road card follows the hall, as the roads themselves do (js/roads.js)
    if (key === 'road' && typeof Roads !== 'undefined' && Roads.level) return Math.min((Sprites.building.road || []).length || 1, Roads.level());
    const spec = Bld.buildSpec(key, 'P');
    const n = (Sprites.building[key] || []).length || 1;
    return Math.min(n, Math.max(1, spec.level || 1));
  },

  /* The drawable a build-menu button shows: the building this key would
     actually raise, at the tier it would be raised at (menuIconLevel). It
     reads the LIVE sprite family — which is where Assets.setBuildingArt
     installs hand-authored PNGs — so new art lands here automatically.
     The wonder is the one key whose art is rolled per run. */
  menuIconSprite(key) {
    const fam = Sprites.building[key] || [];
    const level = key === 'wonder' ? 1 : this.menuIconLevel(key);
    const live = fam[Math.min(fam.length, level) - 1];
    const name = this.MENU_ART_TIERS[key] ? key + '-l' + level : this.menuArtName(key);
    const own = name && this.menuArt[name];
    if (own && !own._cfArt) return own;   // explicit custom icon
    if (key === 'dock' && !(live && live._cfArt)) {
      const shore = Sprites.dockFace && Sprites.dockFace.P && Sprites.dockFace.P[level - 1];
      if (shore && shore.w && shore.w._dockArt) return shore.w;
    }
    return live || own;
  },

  /* A wall tile has lots of empty space for its neighbours, and a dock
     normally borrows the water underneath it. Compose their thumbnails
     only when the source changes, inside iconInto's identity check. */
  paintMenuTerrain(g, spr, px, key) {
    const wall = key === 'wall' && spr._cfArt && spr._cfArt.fort;
    const dock = key === 'dock' && spr._dockArt;
    const road = key === 'road' && !spr._cfArt && spr.width === 64 &&
      Sprites.building.road && Sprites.building.road.includes(spr);
    if (!wall && !dock && !road) return false;
    const masks = wall && Sprites.wallMask && Sprites.wallMask[this.menuIconLevel('wall') - 1];
    if (wall && !(masks && masks[2] && masks[8] && masks[10] === spr)) return false;
    g.save();
    g.scale(px / 96, px / 96);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    // Stepped banks, on the same low footing as the house and farm icons.
    const patch = (y, rx, ry, col, x = 48) => {
      g.fillStyle = col;
      for (let j = -ry; j <= ry; j++) {
        const r = Math.round(rx * Math.sqrt(1 - (j / (ry + .35)) ** 2));
        g.fillRect(x - r, y + j, 2 * r, 1);
      }
    };
    const marks = (col, rows) => {
      g.fillStyle = col;
      for (const [x, y, w, h] of rows) g.fillRect(x, y, w, h || 2);
    };
    if (road) {
      // Roads.icon supplies the turn, its signpost and the hall's paving.
      patch(57, 45, 30, '#42261c');
      patch(55, 44, 30, '#765135');
      g.filter = 'sepia(38%) saturate(78%) contrast(110%)';
      g.drawImage(spr, 1, 18, 94, 68);
      g.filter = 'none';
      // Bring the little fingerpost up above the brush at thumbnail scale.
      if (spr !== Sprites.building.road[2]) {
        marks('#381f16', [[20,16,6,31],[16,20,22,10],[37,22,3,6],[40,24,2]]);
        marks('#a46331', [[22,17,2,27],[18,22,18,6],[36,24,3]]);
        marks('#f8cb77', [[21,16,4],[18,22,18],[35,24,3],[21,30,1,11]]);
      }
    } else if (wall) {
      patch(74, 44, 13, '#3a241f');
      patch(72, 43, 12, '#69472f');
      patch(70, 40, 11, '#9c7246');
      patch(70, 35, 8, '#573727');
      // Two end posts, connected by the same east/west run as on the map.
      const tile = spr.width / spr._cfArt.scale, scale = 88 / (tile * 2.2);
      const h = spr.height * scale, w = spr.width * scale, dx = tile * scale * .68;
      g.drawImage(spr, 48 - w / 2, 49 - h / 2, w, h);
      g.drawImage(masks[2], 48 - dx - w / 2, 49 - h / 2, w, h);
      g.drawImage(masks[8], 48 + dx - w / 2, 49 - h / 2, w, h);
    } else {
      patch(57, 43, 27, '#163335');
      patch(54, 43, 27, '#23656a');
      patch(55, 39, 24, '#338a88');
      patch(58, 32, 16, '#28747c', 54);
      patch(56, 13, 22, '#77b9a4', 20);
      patch(55, 12, 22, '#deb36d', 18);
      patch(53, 11, 22, '#775234', 16);
      patch(55, 8, 16, '#6a793a', 14);
      marks('#195563', [[44,63,21],[52,66,19],[51,70,7],[70,62,15],[79,65,4],[30,60,8]]);
      marks('#3da7a1', [[35,62,9],[46,69,7],[63,67,13],[36,66,9],[58,73,8],[65,35,9]]);
      marks('#a0dfcb', [[28,37,7],[36,31,6],[63,33,10],[43,74,8],[65,72,11],[76,69,5],[37,68,5]]);
      marks('#965f37', [[14,67,7],[20,59,5],[21,64,3],[19,37,4],[10,62,5],[10,69,6]]);
      marks('#cbc26f', [[12,38,3,4],[9,41,2,3],[15,65,4],[17,62,2,4]]);
      g.drawImage(spr, 7, 0, 82, 82);
    }
    g.restore();
    return true;
  },

  /* The drawable a BUILDING's panel icon shows. A work site follows its
     raising stage; a camp wears its people's art; everything else is simply
     the building at its level — read live, so redesigned art lands here too.
     R.bldSprite is deliberately NOT used: it hands a wall or gate its
     AUTO-TILED mask, which is the wrong picture for an icon. */
  panelIconSprite(b) {
    if (b.construction > 0 && Bld.stageOf(b) < 3) return R.stageIcon(b);
    if (b.key === 'raidercamp' && Sprites.camp && Sprites.camp[b.tribe]) return Sprites.camp[b.tribe];
    const fam = Sprites.building[b.key] || [];
    return fam[Math.min(fam.length, b.level) - 1];
  },

  /* THE GOLD SAYS IT ONCE (tests/wonder.mjs). The rim, the glow and the
     "★ Victory" ribbon exist to answer one question — what IS this card —
     and they answered it on every frame of a three-hour game, which is how
     a signpost becomes a distraction (operator, 2026-09-22). They now last
     the same five real minutes G.positiveGate uses, then fade to an ordinary
     card over a second and a half. What does NOT fade is the "% saved" line
     underneath: that is a number that moves, and it was the whole of the
     retention fix — the gold was only ever there to get it looked at. */
  WONDER_SHOUT_S: 300,
  wonderShouting() {
    return !!(S && (S.playtime || 0) < this.WONDER_SHOUT_S);
  },
  /* Is the ANCIENT WONDER offered in the build menu right now? Exactly when
     it exists in this world at all — G.wonderInPlay, the one predicate the
     placement truth and the rival's race ask too (Calm alone; flip
     `wonderMenu` on a mode in config.js and the menu, the rules and the
     rival all follow). `G` is a script-level const — never window.G here. */
  wonderOffered() {
    return !!(G && G.wonderInPlay && G.wonderInPlay());
  },
  /* the Wonder card's second line: the fraction saved is the SCARCEST
     resource's share of its price (you can only raise it when every pile is
     there), floored, never over 100 — and "ready" once every pile is */
  wonderSavedFrac() {
    const cost = Bld.effCost('P', 'wonder') || {};
    let frac = 1;
    for (const k in cost) if (cost[k] > 0) frac = Math.min(frac, ((S && S.res && S.res[k]) || 0) / cost[k]);
    return Math.max(0, Math.min(1, frac));
  },
  wonderSavedLine() {
    // once the ground is broken the goods are SPENT — the card would drop to
    // "0% saved" the moment the player paid; it reports the works instead
    const own = S && S.buildings && S.buildings.find(b => b.owner === 'P' && b.key === 'wonder');
    // (the days at the pace the works really go — the Age of Marble's double
    // speed and any running card's quicker hands, Units.buildRate)
    // …and by the hands on them, who share the work (Bld.sharedDays)
    if (own) return own.construction > 0 ? 'Rising — ' + Math.ceil(Bld.sharedDays(own)) + ' days' : 'Raised';
    const f = this.wonderSavedFrac();
    return f >= 1 ? 'Ready to raise' : Math.floor(f * 100) + '% saved';
  },

  refreshMenu() {
    const tc = Bld.tcOf('P');
    // THE PROLOGUE shows only what its lesson has taught: hidden, never greyed (Scenarios.allows)
    const allows = k => !(window.Scenarios && Scenarios.allows) || Scenarios.allows(k);
    document.querySelectorAll('.bbtn').forEach(b => {
      const key = b.dataset.key;
      if (!allows(key)) {
        if (b.style.display !== 'none') b.style.display = 'none';
        if (this.placing === key) this.exitPlacement();
        return;
      }
      if (key !== 'wonder' && b.style.display === 'none') b.style.display = '';
      // …and a card it has just taught wears NEW until it is tapped
      b.classList.toggle('new', !!(window.Scenarios && Scenarios.isNew && Scenarios.isNew(key)));
      if (key === 'wonder') {
        const show = this.wonderOffered();
        b.style.display = show ? '' : 'none';
        if (!show) { if (this.placing === 'wonder') this.exitPlacement(); return; }
        // the NAME follows THIS RUN's monument (the icon is repainted below,
        // with every other key's, by the one rule)
        if (b.dataset.wonder !== S.wonder) {
          b.dataset.wonder = S.wonder;
          const nm = b.querySelector('.bname');
          if (nm) nm.textContent = CFG.BUILDINGS.wonder.name;
        }
        // the gold introduces the card and then gets out of the way
        b.classList.toggle('settled', !this.wonderShouting());
        // how far the town has saved: the scarcest resource's share of its price
        const pg = b.querySelector('.bprog');
        if (pg) {
          const txt = this.wonderSavedLine();
          if (pg.textContent !== txt) pg.textContent = txt;
        }
      }
      const cost = Bld.effCost('P', key);   // card discounts show true prices
      const gated = CFG.BUILDINGS[key].reqTC && (!tc || tc.level < CFG.BUILDINGS[key].reqTC);
      b.classList.toggle('sel', this.placing === key);
      b.classList.toggle('cant', gated || !Bld.canAfford(cost));
      // a card the hall has not reached is LOCKED (dimmed, it says what it
      // waits for); one merely short keeps its picture whole and reds the
      // goods it is short of (the research's rule: what is needed beside
      // what is had, never colour alone — the number is the count)
      b.classList.toggle('locked', !!gated);
      const co = b.querySelector('.bcost');
      if (co) {
        const sig = Bld.costStr(cost) + '|' + this.shortKeys(cost) + '|' + (gated ? CFG.BUILDINGS[key].reqTC : 0);
        if (co.dataset.sig !== sig) {
          co.dataset.sig = sig; co.dataset.c = Bld.costStr(cost);
          co.className = 'bcost' + (gated || key === 'wonder' ? '' : this.priceFit(cost));
          co.innerHTML = gated ? `<span class="blk">Needs hall Lv ${CFG.BUILDINGS[key].reqTC}</span>` : this.costHtml(cost);
        }
      }
      /* THE ICON FOLLOWS THE ART, every frame. iconInto no-ops unless the
         drawable actually changed, so this covers all of it with one rule:
         a PNG that decoded after boot, the ?dev=1 live preview swapping art
         under the running game, the wall's tier stepping to stone, and this
         run's rolled monument. */
      const ic = b.querySelector('canvas');
      if (ic) this.iconInto(ic, this.menuIconSprite(key), this.MENU_ICON_PX, key);
    });
  },

  /* ---------------- A GOOD IN THE TEXT IS ITS PICTURE (build 214) ----------------
     Every price the game writes (Bld.costStr: "🪵 60 🪨 5") is shown in the
     HUD with the bar's own drawn goods (.ri, index.html) — the operator:
     "make the icons for the different resources unique to our game, don't
     reuse any emojis". The glyph stays inside the .ri box (pushed out of
     sight by the stylesheet), so the text a reader, a copy or a test reads
     is the very string the game wrote. ✨ is gold only before a number —
     elsewhere it is a sparkle (a relic, Enlightenment). Only game-generated
     text comes here; a toast is escaped first. */
  RI_RE: /(\u{1F356}|\u{1FAB5}|\u{1FAA8})|\u2728(?=[\s\u00a0]*[\d+\u2212-])/gu,
  RI_OF: { '\u{1F356}': 'food', '\u{1FAB5}': 'wood', '\u{1FAA8}': 'stone', '\u2728': 'gold' },
  iconHtml(h) {
    h = String(h == null ? '' : h);
    if (!/[\u{1F356}\u{1FAB5}\u{1FAA8}\u2728]/u.test(h)) return h;
    // never inside a tag (an attribute may carry a price, e.g. a title)
    return h.replace(/(<[^>]*>)|([^<]+)/g, (m, tag, txt) => tag ? tag
      : txt.replace(this.RI_RE, g => `<i class="ri" data-r="${this.RI_OF[g]}">${g}</i>`));
  },
  iconText(el, msg) {
    const esc = String(msg).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const h = this.iconHtml(esc);
    if (h === esc) el.textContent = msg; else el.innerHTML = h;
  },
  // a build card's price: each good its picture and its number, a good the town is short of in red
  costHtml(cost) {
    const parts = [];
    for (const k in cost) {
      const short = S && S.res && (S.res[k] || 0) < cost[k];
      parts.push(`<span class="bc${short ? ' short' : ''}"><i class="ri" data-r="${k}">${Bld.resIcon(k)}</i>${cost[k]}</span>`);
    }
    return parts.join(' ') || 'free';
  },
  /* A BUILD CARD KEEPS ITS PRICE OFF THE RIM (build 235, index.html's THE
     BUILD CARDS). The price is set in Crimson, whose numerals are tabular,
     so its width is a sum of what it holds — no layout is read (the menu is
     built while it is hidden): at 12px a numeral is 6.33px, a good's
     picture 10.5 and a pixel, the gap 3; at .long 5.8, 9.5 + 1 and 2. A
     phone's card holds 94px inside its padding and a price keeps 3px more
     clear each side (88: the trading post read 6px off the rim at 92), so
     the War Camp's 350/250/150 and the trading post's 260/180/40 step down a
     size; the desktop's card is the same card a size up, every part in
     proportion. */
  PRICE_ROOM: 88,
  priceFit(cost) {
    let goods = 0, digits = 0;
    for (const k in cost) { goods++; digits += String(cost[k]).length; }
    if (!goods) return '';
    if (goods * 11.5 + digits * 6.33 + (goods - 1) * 3 <= this.PRICE_ROOM) return '';
    if (goods * 10.5 + digits * 5.8 + (goods - 1) * 2 <= this.PRICE_ROOM) return ' long';
    return ' xlong';
  },
  /* a long single word on a card may break with a hyphen rather than run to
     the rim (the operator: "maybe we should hyphen it, Watch-tower"): a soft
     hyphen, shown only where the word cannot fit its line */
  CARD_BREAKS: { Watchtower: 'Watch\u00ADtower', Workshop: 'Work\u00ADshop' },
  cardName(name) {
    return String(name || '').replace(/[A-Za-z]{8,}/g, w => this.CARD_BREAKS[w] || w);
  },
  shortKeys(cost) {
    let k2 = '';
    if (S && S.res) for (const k in cost) if ((S.res[k] || 0) < cost[k]) k2 += k[0];
    return k2;
  },

  /* ---------------- canvas input ---------------- */
  bindCanvas() {
    const cv = R.cv;
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // the right and the middle mouse buttons MOVE THE MAP, whatever is
      // armed (tests/box-select.mjs): they never grab the ghost, paint a line
      // or start a sapper's cut — a desktop player told "right-drag moves the
      // map" must never lay and pay for a wall with it
      const panBtn = e.pointerType === 'mouse' && e.button !== 0;
      if (this.pointers.size === 1) {
        if (this.isLine(this.placing) && !panBtn) {
          // drag paints a wall (or road) line instead of panning
          this.wallDrag = [R.screenToTile(e.clientX, e.clientY)];
          this.updateWallGhost();
          this.downAt = null;
        } else if (this.placing && this.placeGhost && !panBtn && this._onPlaceGhost(e.clientX, e.clientY)) {
          // the press landed ON the ghost: this drag moves the BUILDING, not
          // the camera. A press elsewhere still pans — sighting the ground is
          // half of placing well.
          this.placeDragging = true;
          this.placePtr = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
          /* TAP THE BUILDING TO BUILD IT (build 256, tests/placement.mjs §18):
             a press on a PARKED ghost that lifts where it landed — never
             dragged past the slop, never moved a cell — is the confirm. The
             phone diagnosis: a player's first instinct is to tap the house,
             and that tap parked it again and did nothing while the only door
             was the 44px ✓ under it. A drag still moves it, and a press on a
             ghost not yet parked (a desktop mouse's hover) only parks it. */
          const g0 = this.placeGhost;
          this.placePress = { x: e.clientX, y: e.clientY, far: 0, set: !!g0.set, gx: g0.x, gy: g0.y };
          this.placeGhostTo(e.clientX, e.clientY, e.pointerType === 'touch');
          this.downAt = null;
        } else if (this.armedSapper() && !panBtn) {
          // a sapper tool is armed: drag paints a line of tiles to dig/clear
          this.terraDrag = [R.screenToTile(e.clientX, e.clientY)];
          this.updateTerraGhost();
          this.downAt = null;
        } else {
          // timed by the EVENT's own clock (PX-27): a busy frame between the
          // press and the lift must never turn a tap into nothing
          this.downAt = { x: e.clientX, y: e.clientY, t: this._tapTime(e), moved: false };
          // DRAG-TO-MOVE: a press that lands ON the current selection arms a
          // move order instead of a camera pan — dragging then pulls a tether
          // to the destination and release sends them. A press that never
          // moves past the tap threshold falls through to the ordinary tap,
          // so plain taps on your own units are completely unchanged.
          this.moveDragArm = (!this.placing && !this.settingRally) ? this.dragMoveAnchor(e.clientX, e.clientY) : null;
          // A BOX ON THE DESKTOP (tests/box-select.mjs): a LEFT mouse press
          // anywhere off the selection arms a selection box, the way every
          // desktop strategy game draws one. Right and middle drags still pan.
          const bw = (!this.moveDragArm && this.boxCanArm(e)) ? R.screenToWorld(e.clientX, e.clientY) : null;
          this.boxArm = bw ? { wx: bw.x, wy: bw.y } : null;
        }
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinchD = Math.hypot(a.x - b.x, a.y - b.y);
        // where the fingers are: the pinch carries the ground under them along
        // as they travel (pinchMid lives only here, set and read by the pinch)
        this.pinchMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this.downAt = null;
        this.wallDrag = null; this.wallGhost = null;   // pinch cancels the line
        this.terraDrag = null; this.terraGhost = null;
        this.moveDrag = null; this.moveDragArm = null; // …and the move tether
        if (this.boxArm || this.boxDrag) { this.boxArm = null; this.boxDrag = null; this.boxSync(); }
        this.placeDragging = false; this.placePtr = null; this.placePress = null;   // ghost stays put; fingers zoom
      }
      e.preventDefault();
    });
    cv.addEventListener('pointermove', e => {
      const p = this.pointers.get(e.pointerId);
      // desktop hover: with nothing pressed, the ghost rides the mouse until
      // it is parked — placement reads the ground as you sweep it
      if (!p && this.placing && this.placing !== 'wall' && this.placeGhost &&
          !this.placeGhost.set && e.pointerType === 'mouse')
        this.placeGhostTo(e.clientX, e.clientY, false);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (this.pointers.size === 1) {
        if (this.placeDragging) {
          this.placePtr = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
          const pp = this.placePress;
          if (pp) pp.far = Math.max(pp.far, Math.hypot(e.clientX - pp.x, e.clientY - pp.y));
          this.placeGhostTo(e.clientX, e.clientY, e.pointerType === 'touch');
        } else if (this.wallDrag) {
          this.extendWallDrag(R.screenToTile(e.clientX, e.clientY));
        } else if (this.terraDrag) {
          this.extendTerraDrag(R.screenToTile(e.clientX, e.clientY));
        } else {
          // the step that crosses the tap slop pans by ALL the travel since the
          // press, not just its own few pixels — or every pan trails the finger
          let px = dx, py = dy;
          if (this.downAt && !this.downAt.moved && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 8) {
            this.downAt.moved = true;
            px = e.clientX - this.downAt.x; py = e.clientY - this.downAt.y;
          }
          if (this.downAt) this.downAt.far = Math.max(this.downAt.far || 0, Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y));
          if (this.downAt && this.downAt.moved) {
            if (this.moveDragArm) {
              // the press started on the selection — this drag is an order, not
              // a pan: keep the tether pinned to the finger for the ghost
              this.moveDrag = { ax: this.moveDragArm.ax, ay: this.moveDragArm.ay, sx: e.clientX, sy: e.clientY };
            } else if (this.boxArm) {
              // a left mouse drag off the selection: the box grows from where
              // it was pressed (held on the GROUND, so the keys may move the
              // view under it) to where the mouse is now
              this.boxDrag = { wx: this.boxArm.wx, wy: this.boxArm.wy, sx: e.clientX, sy: e.clientY, shift: !!e.shiftKey };
              this.boxSync();
              if (typeof Feel !== 'undefined' && Feel.setCursor) Feel.setCursor('aim');   // a crosshair while it is drawn
            } else {
              const c0x = R.cam.x, c0y = R.cam.y;
              R.cam.x -= px / R.cam.z; R.cam.y -= py / R.cam.z;
              R.clampCam();
              // what this press moved the camera by (a flick gives it back)
              this.downAt.panX = (this.downAt.panX || 0) + R.cam.x - c0x;
              this.downAt.panY = (this.downAt.panY || 0) + R.cam.y - c0y;
            }
          }
        }
      } else if (this.pointers.size === 2) {
        p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (this.pinchD > 0) {
          // THE GROUND STAYS UNDER THE FINGERS: zoom about where they WERE,
          // then carry that ground to where they ARE — two fingers moved
          // together (no zoom) are simply a pan
          const m0 = this.pinchMid || mid;
          this.zoomAt(m0.x, m0.y, d / this.pinchD);
          R.cam.x -= (mid.x - m0.x) / R.cam.z; R.cam.y -= (mid.y - m0.y) / R.cam.z;
          R.clampCam();
        }
        this.pinchD = d; this.pinchMid = mid;
      }
      p.x = e.clientX; p.y = e.clientY;
      e.preventDefault();
    });
    const up = e => {
      const pinchEnds = this.pointers.size === 2 && this.pointers.has(e.pointerId);
      this.pointers.delete(e.pointerId);
      // what the player's people were doing before the gesture: a gesture that
      // changes it is an ORDER given today (G.noteAct — a defeat's card asks
      // on how many days the player played, never how many things got done)
      const was = this._orderSnap();
      // A QUICK CLICK THAT SLID A LITTLE IS STILL A CLICK (build 210, a
      // playtest: "sometimes had villager be non responsive when clicking quick.
      // other times a circle and a line pointing to the movement location").
      // A press lifted inside QUICK_MS that never travelled past QUICK_SLOP is
      // a tap where it was PRESSED: the nudge it gave the camera is given back
      // and a tether it drew is let go. A pan or a drag is longer, or slower.
      const da = this.downAt;
      const flick = !!(da && da.moved && !da.noTap && !this.placeDragging && !this.wallDrag && !this.terraDrag &&
        this._tapTime(e) - da.t < this.QUICK_MS && (da.far || 0) <= this.QUICK_SLOP);
      if (flick) {
        this.moveDrag = null; this.moveDragArm = null;
        this.boxDrag = null;   // …and a box that never grew past a flick is a click too
        if (da.panX || da.panY) { R.cam.x -= da.panX || 0; R.cam.y -= da.panY || 0; R.clampCam(); }
      }
      if (this.placeDragging) {
        // release parks the ghost where it sits and offers ✓/✗
        this.placeDragging = false;
        this.placePtr = null;
        const pp = this.placePress; this.placePress = null;
        const g1 = this.placeGhost;
        if (g1) {
          const tap = !!(pp && pp.set && pp.far <= this.QUICK_SLOP && g1.x === pp.gx && g1.y === pp.gy);
          g1.set = true; this._placeCheck();
          if (tap) this.confirmPlacement();
        }
      } else if (this.wallDrag) {
        this.commitWallDrag();
        this.wallDrag = null; this.wallGhost = null;
      } else if (this.terraDrag) {
        this.commitTerraDrag();
        this.terraDrag = null; this.terraGhost = null;
      } else if (this.moveDrag) {
        // release = the order lands where the finger lifted
        this.commitMoveDrag(e.clientX, e.clientY);
        this.moveDrag = null; this.moveDragArm = null;
      } else if (this.boxDrag) {
        // release = everyone the box holds is taken in hand (Shift: added)
        this.boxDrag.sx = e.clientX; this.boxDrag.sy = e.clientY;
        this.commitBox(!!e.shiftKey);
      } else if (flick || (this.downAt && !this.downAt.moved && this._tapTime(e) - this.downAt.t < 1000)) {
        // A STILL PRESS IS A TAP for up to a second (PX-27): one that never
        // crossed the slop has no other meaning, so a deliberate half-second
        // press selects instead of doing nothing (it was 400 ms, read off the
        // handler's clock — a tap whose lift waited behind a busy frame died)
        // a second quick tap on (nearly) the same spot is a DOUBLE-TAP: select every
        // like unit within the grouping sphere, so a whole trebuchet line / fleet of
        // transports peels out of a mixed army in one gesture. Otherwise, a normal tap.
        const tx = flick ? da.x : e.clientX, ty = flick ? da.y : e.clientY;
        const now = performance.now(), lt = this.lastTap;
        // a SHIFT-click with a mouse adds the unit under it to what is in hand
        // (or takes it out) — never half of a double-click
        const mouse = e.pointerType === 'mouse', shift = mouse && e.shiftKey && e.button === 0;
        const dbl = !shift && lt && (now - lt.t) < 350 && Math.hypot(tx - lt.x, ty - lt.y) < 24;
        this.lastTap = dbl || shift ? null : { x: tx, y: ty, t: now };
        if (dbl) this.handleDoubleTap(tx, ty, mouse);
        else if (!(shift && this.shiftPick(tx, ty))) this.handleTap(tx, ty);
        // THE FIRST MINUTE: the first tap on a played world's map (Backend.step)
        if (was && window.Backend && Backend.step) Backend.step('map_tap');
      }
      if (was && this._orderMoved(was)) {
        G.noteAct();
        if (window.Backend && Backend.step && this._villagerMoved(was)) Backend.step('villager');
        // every order shows where it lands, tap or drag (js/feel.js, build 212)
        if (typeof Feel !== 'undefined' && Feel.markOrders) Feel.markOrders(was);
      }
      if (this.pointers.size < 2) this.pinchD = 0;
      if (pinchEnds) {
        // one of two fingers lifted: the other PANS on from where it rests —
        // re-armed as a drag already under way, so it can never start a wall,
        // terraform or move drag, nor be taken for a tap when it lifts
        const [rest] = [...this.pointers.values()];
        this.downAt = { x: rest.x, y: rest.y, t: this._tapTime(e), moved: true, noTap: true };
        this.moveDragArm = null; this.pinchMid = null;
      } else if (this.pointers.size === 2) {
        // a third finger lifted: the pinch goes on with the two still down,
        // measured from where they are now (no jump in zoom or ground)
        const [a, b] = [...this.pointers.values()];
        this.pinchD = Math.hypot(a.x - b.x, a.y - b.y);
        this.pinchMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
      if (this.pointers.size === 0) {
        this.downAt = null; this.moveDragArm = null;
        if (this.boxArm || this.boxDrag) { this.boxArm = null; this.boxDrag = null; this.boxSync(); }
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', e => {
      this.pointers.delete(e.pointerId);
      this.downAt = null;
      if (this.boxArm || this.boxDrag) { this.boxArm = null; this.boxDrag = null; this.boxSync(); }
      this.wallDrag = null; this.wallGhost = null;
      this.terraDrag = null; this.terraGhost = null;
      this.moveDrag = null; this.moveDragArm = null;
      this.placeDragging = false; this.placePtr = null; this.placePress = null;   // ghost survives, unparked
    });
    cv.addEventListener('wheel', e => {
      // IN PROPORTION TO THE GESTURE (tests/drag-move.mjs §10): a delta is
      // read in its own units (lines ×16, pages × the window), so a trackpad
      // flick of small deltas zooms a little and a mouse notch (~100 px)
      // about 16%; each event is clamped so none can lurch. A ctrl+wheel is
      // a trackpad PINCH — Chromium sends deltaY = −100·ln(scale) — so it
      // follows the fingers' own scale. A fixed 12% a step ran a flick across
      // the whole zoom range.
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
      const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015));
      this.zoomAt(e.clientX, e.clientY, Math.max(0.8, Math.min(1.25, f)));
      e.preventDefault();
    }, { passive: false });
    // a right-click is an order on the map (it always was) — never the
    // browser's menu too; the HUD and the minimap keep theirs
    cv.addEventListener('contextmenu', e => e.preventDefault());
    // Shift pressed or let go mid-box: the box's count says "add" at once
    const boxShift = e => {
      if (e.key !== 'Shift' || !this.boxDrag) return;
      this.boxDrag.shift = e.type === 'keydown';
      this.boxSync();
    };
    document.addEventListener('keydown', boxShift);
    document.addEventListener('keyup', boxShift);

    document.getElementById('mini').addEventListener('pointerdown', e => {
      const r = e.target.getBoundingClientRect();
      const tx = (e.clientX - r.left) / r.width * CFG.W;
      const ty = (e.clientY - r.top) / r.height * CFG.H;
      R.centerOn(tx, ty);
      e.preventDefault(); e.stopPropagation();
    });
  },

  /* ================= PLACEMENT MODE (tests/placement.mjs) =================
     The touch-first building placement flow. One source of truth for "may it
     stand here": Bld.canPlace — the grid, the ghost, the confirm and the
     rival AI all ask it, so nobody can disagree. The VALIDITY MAP is built
     once on entry and re-built only when something that can change it does
     (a building placed → Bld._blockGen; a day tick → terrain/regrowth; a
     slow heartbeat covers fog creep) — never per frame. Seal floods are
     validated on the PICK (the ghost's own tile and the confirm), never on
     the scan — the same rule AI.plot's pickSealFree follows. */
  PLACE_HYST: 0.18,      // tiles of stickiness past a cell boundary before the snap moves
  PLACE_EDGE: 44,        // css px band at the viewport edge that auto-pans while dragging
  // the line beside the ✗ until the ghost is parked (PX-11, tests/placement.mjs)
  PLACE_HOW: 'Drag to place, then tap it to build',
  /* A STATION'S CHIP SAYS THE WORK, NOT THE JOKE (tests/worked-ground.mjs,
     PX-07): the chip clips at 260px, and every station's whyGround leads
     with a joke and ends with the instruction — so on a tile that was never
     worked (refusal code 'ground', the station's own refusal) the chip says
     the short, action-first form instead. The joke is still the ✓'s toast. */
  PLACE_GROUND: {
    lumber: 'Fell trees here first',
    quarry: 'Break rock here first',
    farm: 'Harvest fruit here first',
    lodge: 'Hunt an animal here first',
  },

  // did a press land on the ghost's drawn footprint? The forgiveness margin
  // is a SCREEN-space read (≥ ~26px), so a zoomed-out ghost is still a real
  // touch target instead of a 16px sliver (the design review's 44px floor)
  _onPlaceGhost(clientX, clientY) {
    const g = this.placeGhost; if (!g) return false;
    const sz = Bld.size(this.placing), TL = CFG.TILE;
    const m = Math.max(0.5, 26 / (TL * R.cam.z));
    const w = R.screenToWorld(clientX, clientY);
    const wx = w.x / TL, wy = w.y / TL;
    return wx >= g.x - m && wx <= g.x + sz + m &&
           wy >= g.y - m && wy <= g.y + sz + m;
  },

  enterPlacement(key) {
    this.placing = key;
    this.placeGhost = null;
    this.placeVerdict = null;
    this.placeDragging = false;
    this._placeCueOk = null;
    this.buildPlaceMap();
    // the ghost starts at the nearest valid cell to the middle of the view —
    // the player sees a real suggestion, not an empty field
    const c = R.screenToTile(R.viewW() / 2, R.viewH() / 2);
    const spot = this._nearestValidCell(c.x, c.y);
    if (spot) { this.placeGhost = { x: spot.x, y: spot.y, set: false }; this._placeCheck(); return; }
    /* NOWHERE TO STAND AT ALL (a farm before any soil is picked bare, a dock
       with no explored water): entering a mode with no ghost, no grid and no
       word of why is the design-review finding this closes — say why in the
       building's own voice and stay in the menu. A STATION SAYS ITS WORK
       FIRST (tests/worked-ground.mjs, PX-07): on a fresh run this is four of
       the five cards a phone shows, so the line is its short `whyNone` —
       what to go and do, then the rule — in the game's gold: it is the
       lesson of the first minute, not an alarm. The whyGround joke stays the
       refusal on a tile. */
    const d = CFG.BUILDINGS[key];
    this.toast(d.whyNone || d.whyGround || (key === 'dock' ? 'No open water in reach of your town yet'
      : 'No ground for this yet — explore or clear more land'), 'note');
    this.exitPlacement();
    this.setMenuCollapsed(false);
  },

  /* THE GHOST ALREADY STANDING (build 256 — the operator, on the journey's
     placement data: "every placement shows a ghost of the building already
     sitting on a good, valid spot near what it serves … pulsing … One tap on
     the ghost confirms. The player can still drag or tap elsewhere to choose
     a different spot"). Arms placement for `key` with the ghost PARKED on
     (x, y) — no Build tab, no card — the menu folded so the whole map shows,
     and `_suggest` set so the renderer breathes the ghost (R.drawPlaceGhost).
     A tap on it builds (the placement press, above); a drag or a tap
     elsewhere moves it as ever, and the breath stays with the suggested spot.
     `builder` names who raises it, pulled off whatever they were doing (a
     journey's hands are all at work), as a chosen builder is. Refused (and
     nothing armed) when the spot is not a place it may stand. */
  suggestPlace(key, x, y, opts) {
    const v = Bld.canPlace('P', key, x, y, { noCost: true, noSeal: true });
    if (!v || !v.ok) return false;
    if (this.placing !== key) { if (this.placing) this.exitPlacement(); this.enterPlacement(key); }
    if (this.placing !== key) return false;
    this.placeGhost = { x, y, set: true };
    this.setMenuCollapsed(true, true);
    this._placeCheck();
    this._suggest = { key, x, y, t0: performance.now() };
    if (opts && opts.builder) this.builderFor = opts.builder;
    return true;
  },

  /* the ground panel's Build BUILDS (build 289 — the operator: "the game shows the normal
     silhouette of the building with the green checkmark, however you can't build anywhere else,
     and you specifically already clicked that spot, and clicked build, adding a third
     confirmation seems redundant. Just start building"). The tile was chosen by the tap that
     opened the panel, so the works are laid on it at once — the one placement truth asked
     afresh with everything on, as the ✓ asks it. A price not in hand is refused where it
     stands: the goods short named, the bar pointing at them, the panel left open. */
  groundBuild(key, x, y) {
    const d = CFG.BUILDINGS[key], off = this.groundOffer(key, x, y);
    if (!off.ok) { this.toast(off.why, true); return; }
    const r = Bld.canPlace('P', key, x, y);
    if (!r.ok) {
      const short = r.code === 'cost' && Bld.shortfall ? Bld.shortfall(off.cost) : '';
      this.toast(short ? 'Not enough resources: still needs ' + short : r.why, true);
      if (r.code === 'cost' && typeof Feel !== 'undefined' && Feel.short) Feel.short(off.cost, { kind: 'build', key, name: d.name });
      return;
    }
    if (window.Scenarios && Scenarios.seen) Scenarios.seen(key);
    if (this.placing) this.exitPlacement();
    this.deselect();
    this.layWorks(key, x, y, r);
    this.lastPlace = { key, sug: false, ground: true, moved: false, t: performance.now() };
    this.refreshMenu();
  },

  /* the cached validity map: 0 = valid origin, 1 = invalid, 255 = draw no
     grid cell at all. Cells are computed with canPlace (noCost — amber is a
     STATE, not a refusal; noSeal — floods never run on a scan), only over
     explored ground, only inside the anchor region for anchored keys, and
     then trimmed to the neighbourhood of the valid cells so the grid reads
     as "the region you may build in, with its obstructions marked" instead
     of painting the whole map red. */
  buildPlaceMap() {
    const key = this.placing;
    if (!key || this.isLine(key)) { this.placeMap = null; return; }
    if (!Bld._block) Bld.rebuildBlock();     // gen must be CURRENT (the deckAt trap)
    const W = CFG.W, H = CFG.H, sz = Bld.size(key), d = CFG.BUILDINGS[key];
    const t0 = performance.now();
    const m = new Uint8Array(W * H); m.fill(255);
    // region prefilter: anchored keys only ever place near an anchor — skip
    // the rest of the board before canPlace is even asked
    const freeKey = d.freePlace || Bld.needsWorkedGround(key) || key === 'gate';
    let anchors = null;
    if (!freeKey) {
      anchors = Bld.list('P').filter(b => (!b.outpost && b.key !== 'warcamp') || b.key === 'warcamp');
      if (!anchors.length) anchors = null;   // first building of a run places freely
    }
    const R2 = CFG.BUILD_RANGE + 1;
    const ok = [];
    // a card's chart is not the tribe's eyes: ground only a card put on the
    // map stays as clean as the fog (Deck.blindIdx, js/deckfx-rival.js)
    const blind = window.Deck && Deck.blindIdx ? i => Deck.blindIdx(i) : null;
    for (let y = 1; y < H - 1 - (sz - 1); y++) for (let x = 1; x < W - 1 - (sz - 1); x++) {
      const i = MapGen.idx(x, y);
      if (!S.map.explored[i]) continue;                       // fog stays clean — no grid, no hints
      if (blind && blind(i)) continue;
      if (anchors) {
        let near = false;
        for (const b of anchors) if (Math.hypot(b.x - x, b.y - y) <= R2) { near = true; break; }
        if (!near) continue;
      }
      const r = Bld.canPlace('P', key, x, y, { noCost: true, noSeal: true });
      m[i] = r.ok ? 0 : 1;
      if (r.ok) ok.push(i);
    }
    // trim: an invalid cell earns its slot only within 2 tiles of a valid one —
    // "cells far outside any plausible build area draw no grid at all"
    const keep = new Uint8Array(W * H);
    for (const i of ok) {
      const x = i % W, y = (i / W) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) keep[MapGen.idx(nx, ny)] = 1;
      }
    }
    for (let i = 0; i < m.length; i++) if (m[i] === 1 && !keep[i]) m[i] = 255;
    this.placeMap = m;
    this.placeMapStamp = { gen: Bld._blockGen || 0, day: S.day, t: performance.now() };
    this.placeMapMs = this.placeMapStamp.t - t0;   // profiled; tests/placement.mjs reads it
  },

  _nearestValidCell(cx, cy) {
    const m = this.placeMap; if (!m) return null;
    const W = CFG.W;
    let best = null, bd = 1e9;
    for (let i = 0; i < m.length; i++) {
      if (m[i] !== 0) continue;
      const x = i % W, y = (i / W) | 0;
      const d = Math.hypot(x - cx, y - cy);
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best;
  },

  // the ghost's own tile gets the FULL check (seal flood included; cost still
  // separate — amber is a state of its own)
  _placeCheck() {
    const g = this.placeGhost;
    if (!g || !this.placing) { this.placeVerdict = null; return; }
    const r = Bld.canPlace('P', this.placing, g.x, g.y, { noCost: true });
    const afford = Bld.canAfford(Bld.effCost('P', this.placing));
    this.placeVerdict = { ok: r.ok, why: r.why || '', code: r.code || '', afford,
      warn: r.warn || '', warnWhy: r.warnWhy || '' };
    // the valid↔invalid crossing cue (subtle; never on the first look)
    if (this._placeCueOk !== null && this._placeCueOk !== r.ok) this.cue(r.ok ? 'ok' : 'bad');
    this._placeCueOk = r.ok;
    /* A SLOPE SAYS WHY (terraces): a ghost set down on a slope, a cliff or across two levels is told so in words
       at once, not only on the chip or at the ✓ — the ground there looks open. Once a spot, a few seconds apart. */
    if (g.set && !r.ok && (r.code === 'tier' || (r.code === 'blocked' && this._steepUnder(this.placing, g.x, g.y)))) {
      const k = g.x + ',' + g.y + ':' + r.why, now = performance.now();
      if (k !== this._steepK || now - (this._steepT || 0) > 4000) { this._steepK = k; this._steepT = now; this.toast(r.why, true); }
    }
  },
  _steepUnder(key, x, y) {
    if (typeof T === 'undefined' || T.CLIFF === undefined) return false;
    const sz = Bld.size(key);
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) {
      if (!MapGen.inB(x + dx, y + dy)) continue;
      const v = S.map.terrain[MapGen.idx(x + dx, y + dy)]; if (v === T.CLIFF || v === T.RAMP) return true;
    }
    return false;
  },

  /* snap the ghost to the pointer with hysteresis, footprint centered on the
     EXACT point under the finger — sticky enough that a finger resting on a
     cell boundary never flickers between neighbours. (An earlier draft
     lifted the ghost ~2 tiles above a touch to dodge the thumb; in play
     that read as the building landing above where you pointed — the ghost's
     translucency and the framed footprint keep it legible under a thumb,
     so the building goes where the finger IS.) */
  placeGhostTo(clientX, clientY, touch) {
    const key = this.placing; if (!key || this.isLine(key)) return;
    const sz = Bld.size(key), TL = CFG.TILE;
    const w = R.screenToWorld(clientX, clientY);
    const fox = w.x / TL - sz / 2, foy = w.y / TL - sz / 2;   // fractional footprint origin
    const g = this.placeGhost;
    let nx = Math.round(fox), ny = Math.round(foy);
    if (g && Math.abs(fox - g.x) < 0.5 + this.PLACE_HYST) nx = g.x;
    if (g && Math.abs(foy - g.y) < 0.5 + this.PLACE_HYST) ny = g.y;
    nx = Math.max(1, Math.min(CFG.W - 1 - sz, nx));
    ny = Math.max(1, Math.min(CFG.H - 1 - sz, ny));
    if (g && g.x === nx && g.y === ny) return;
    this.placeGhost = { x: nx, y: ny, set: g ? g.set : false };
    this._placeCheck();
  },

  // a tap (or a released drag) parks the ghost and offers ✓/✗
  placeGhostSet(tx, ty) {
    const key = this.placing; if (!key || this.isLine(key)) return;
    const sz = Bld.size(key);
    const nx = Math.max(1, Math.min(CFG.W - 1 - sz, tx - ((sz / 2) | 0)));
    const ny = Math.max(1, Math.min(CFG.H - 1 - sz, ty - ((sz / 2) | 0)));
    this.placeGhost = { x: nx, y: ny, set: true };
    this.setMenuCollapsed(true, true);       // sighting needs the whole map
    this._placeCheck();
  },

  /* CONFIRM re-validates from scratch — the tint is never trusted (the world
     can change between release and ✓: a building finished, a villager felled
     the anchor, the treasury drained). The one placement truth runs with
     everything on: seal flood AND cost. */
  confirmPlacement() {
    const key = this.placing, g = this.placeGhost;
    if (!key || !g || !g.set) return;
    const r = Bld.canPlace('P', key, g.x, g.y);
    if (!r.ok) {
      this.toast(r.why, true);
      if (r.code === 'cost' && typeof Feel !== 'undefined' && Feel.short) Feel.short(Bld.effCost('P', key), { kind: 'build', key, name: Bld.def(key).name });   // the bar points at what is short
      this.buildPlaceMap();                  // the world moved — show the new truth
      this._placeCheck();
      return;
    }
    this.layWorks(key, g.x, g.y, r);
    // what the journey's telemetry asks of a placement: by its suggested ghost, and where (UI.suggestPlace)
    const sg = this._suggest && this._suggest.key === key ? this._suggest : null;
    this.lastPlace = { key, sug: !!sg, ground: false, moved: !!(sg && (sg.x !== g.x || sg.y !== g.y)), t: performance.now() };
    this.exitPlacement();
  },
  /* THE WORKS ARE LAID: a verdict of canPlace's (`r`) in hand, the site goes down — the ✓'s
     and the ground panel's one road (confirmPlacement, groundBuild) */
  layWorks(key, x, y, r) {
    /* MASTER BUILDERS (js/deckfx-town.js): with a charge in hand the works
       stand complete at once — so no builder is pulled off anything to walk
       to a site that is already finished; a station takes its hand from
       Deck.masterRaise. The rival and a wall line never come through here. */
    const mb = window.Deck && Deck.masterHand ? Deck.masterHand('P', key) : 0;
    // a party's Build sends every one of them (builderIds); one villager's, that one
    const crew = this.chosenBuilders();
    const nb = Bld.place('P', key, x, y, mb ? { noAutoAssign: true }
      : crew.length > 1 ? { builderIds: crew.map(u => u.id) } : { builderId: crew.length ? crew[0].id : this.builderFor });
    if (mb && nb && Deck.masterRaise) Deck.masterRaise(nb, crew.length ? crew[0].id : this.builderFor);
    if (nb && window.Backend && Backend.step) Backend.step('building');   // the first minute
    // a sealing placement was allowed, and is ACKNOWLEDGED — the player chose
    // to shut their own people in, and the toast marks the moment they did
    if (r.warn === 'sealed') this.toast('Your town is walled in — only a gate lets your people out', true);
    // the materials land: a ring of dust billows out from under the new site
    if (R.startPlacePoof) R.startPlacePoof(x, y, Bld.size(key));
    this.cue('place');   // the voice that exists ('confirm' had none)
    return nb;
  },
  // ✗ / Esc: the ghost is discarded, the menu reopens with the selection
  // intact — one tap on the map tries again, one tap on the lit button quits
  cancelPlacement() {
    this._suggest = null;
    this.placeGhost = null;
    this.placeVerdict = null;
    this.placeDragging = false;
    this._placeCueOk = null;
    this._placeDom(false);
    this.setMenuCollapsed(false, true);
    this.refreshMenu();
  },
  // the ONLY full exit — no orphaned ghost, no stuck overlay, no stale state
  exitPlacement() {
    this.placing = null;
    this.placeTile = null;
    this.builderFor = null; this.builderIds = null;
    this.placeGhost = null;
    this.placeMap = null;
    this.placeMapStamp = null;
    this.placeVerdict = null;
    this.placeDragging = false;
    this.placePtr = null; this.placePress = null;
    this._suggest = null;
    this._placeCueOk = null;
    this._placeDom(false);
    this.refreshMenu();
  },

  /* per-frame placement upkeep, called from UI.refresh BEFORE its 0.25s
     throttle: edge scrolling, the staleness checks on the cached validity
     map, and the DOM widget riding the ghost. Cheap when idle: three field
     compares and out. */
  tickPlacement(dt) {
    if (!this.placing || this.isLine(this.placing) || !window.S || !S.map) {
      if (this._placeUIVisible) this._placeDom(false);
      return;
    }
    // EDGE SCROLL: dragging the ghost against the viewport edge pans the map
    if (this.placeDragging && this.placePtr) {
      const E = this.PLACE_EDGE, vw = R.viewW(), vh = R.viewH();
      const top = (R.topReserve || 0) + E, bot = vh - (R.bottomReserve || 0) - E;
      const p = this.placePtr;
      let px = 0, py = 0;
      if (p.x < E) px = -(E - p.x); else if (p.x > vw - E) px = p.x - (vw - E);
      if (p.y < top) py = -(top - p.y); else if (p.y > bot) py = p.y - bot;
      if (px || py) {
        const v = 12 * dt / R.cam.z;         // smooth, zoom-honest
        R.cam.x += Math.max(-1, Math.min(1, px / E)) * v * 60;
        R.cam.y += Math.max(-1, Math.min(1, py / E)) * v * 60;
        R.clampCam();
        this.placeGhostTo(p.x, p.y, p.touch);   // the ghost stays under the finger
      }
    }
    // STALE MAP? rebuild only on real change: a placement (blockGen), a day
    // tick (terrain/regrowth), or the 1.2s heartbeat that covers fog creep
    const st = this.placeMapStamp;
    if (!Bld._block) Bld.rebuildBlock();
    if (!st || st.gen !== (Bld._blockGen || 0) || st.day !== S.day ||
        performance.now() - st.t > 1200) {
      this.buildPlaceMap();
      this._placeCheck();
    }
    // afford is global, not per-tile — re-check on its own quick cadence
    this._placeAffordT -= dt;
    if (this._placeAffordT <= 0) {
      this._placeAffordT = 0.3;
      if (this.placeVerdict) {
        const a = Bld.canAfford(Bld.effCost('P', this.placing));
        if (a !== this.placeVerdict.afford) { this.placeVerdict.afford = a; }
      }
    }
    this._placeDomSync();
  },

  /* ---- the ✓/✗ pair and the reason chip: persistent DOM, built once ---- */
  _placeUIVisible: false,
  _ensurePlaceDom() {
    if (this._placeEl) return this._placeEl;
    const el = document.createElement('div');
    el.id = 'placeUI';
    // #placeHow rides the ✗'s row only before the ghost is parked (the
    // `pre` row, _placeDomSync); parked, the row is the ✓/✗ pair as ever
    el.innerHTML =
      '<div id="placeWhy"></div>' +
      '<div id="placeBtns">' +
      '<button id="placeNo" aria-label="Cancel placement">✕</button>' +
      '<div id="placeHow">' + this.PLACE_HOW + '</div>' +
      '<button id="placeOk" aria-label="Confirm placement">✓</button>' +
      '</div>';
    document.body.appendChild(el);
    el.querySelector('#placeNo').addEventListener('click', () => this.cancelPlacement());
    el.querySelector('#placeOk').addEventListener('click', () => this.confirmPlacement());
    this._placeEl = el;
    return el;
  },
  _placeDom(show) {
    const el = this._ensurePlaceDom();
    el.style.display = show ? 'block' : 'none';
    this._placeUIVisible = show;
  },
  /* would a house/farm dropped on this ghost bond with a neighbour? Asks the
     SAME broadside rule the bonus does (Bld.broadside), against a stand-in for
     the building about to be placed, so the hint and the reward can never
     disagree. Only a partner that is FREE counts — the bonus is one-to-one, so
     a farm whose house is already spoken for promises nothing. */
  placeWouldBond(g) {
    if (!g || (this.placing !== 'house' && this.placing !== 'farm')) return false;
    const want = this.placing === 'house' ? 'farm' : 'house';
    const ghost = { x: g.x, y: g.y, key: this.placing, sz: Bld.size(this.placing) };
    // asked every frame the ghost is up: the cheap edge test first, and the
    // homestead map built once, only when a partner actually touches the ghost
    let map = null;
    for (const o of Bld.list('P')) {
      if (o.key !== want || !Bld.done(o) || o.construction > 0) continue;
      if (!Bld.broadside(ghost, o)) continue;
      if (Bld.isHomestead(o, map || (map = Bld.homesteadMap()))) continue;   // already spoken for
      return true;
    }
    return false;
  },
  /* …AND SO IS THE ROAD (tests/roads.mjs §10): a valid spot whose footprint
     would meet a road edge-on says what the road will do for it — asked of
     the SAME tiles the bonus reads (Roads.at beside the footprint), with the
     homestead's no-stacking rule. '' when it would earn nothing. */
  placeWouldRoad(g, bond) {
    const kind = g && window.Roads && Roads.on && Roads.on() && (CFG.ROADS.boosts || {})[this.placing];
    if (!kind) return '';
    const s = Bld.size(this.placing);
    let near = false;
    for (let i = 0; i < s && !near; i++)
      near = Roads.at(g.x + i, g.y - 1) || Roads.at(g.x + i, g.y + s) || Roads.at(g.x - 1, g.y + i) || Roads.at(g.x + s, g.y + i);
    if (!near) return '';
    // the bond, asked only beside a road (it walks the farms), and not at all when the
    // caller already knows the answer (`bond`): a bond outranks the road
    if ((kind === 'room' || this.placing === 'farm') && (bond != null ? bond : this.placeWouldBond(g))) return '';
    return '✦ ' + Bld.roadWords(this.placing, kind, (Bld.buildSpec(this.placing, 'P') || {}).level || 1);
  },
  _placeDomSync() {
    const g = this.placeGhost, v = this.placeVerdict;
    if (!g) { if (this._placeUIVisible) this._placeDom(false); return; }
    const el = this._ensurePlaceDom();
    if (!this._placeUIVisible) this._placeDom(true);
    const TL = CFG.TILE, z = R.cam.z, sz = Bld.size(this.placing);
    const sx = (g.x * TL - R.cam.x) * z, sy = (g.y * TL - R.cam.y) * z, sw = sz * TL * z;
    const vw = R.viewW(), vh = R.viewH();
    // buttons: the PAIR once the ghost is parked; positioned beneath the
    // footprint, flipped above when the bottom is tight, always fully on-screen
    const btns = el.querySelector('#placeBtns');
    const showBtns = g.set && !this.placeDragging;
    /* THE WAY OUT SHOWS FROM ARMING (tests/placement.mjs, PX-11): before the
       ghost is parked the ✗ stands alone in a FIXED row at the foot of the
       map, above the Build tab (the CSS's `.pre`), with one line on how to
       place — never over the ground round the ghost, where a tap meant for the
       ground would land on it. The ✓ still waits for the parked ghost. The
       row stands aside while the ghost is dragged (a release must land on the
       ground), and while the menu is open, whose lit card is the way out. */
    const pre = !g.set && !this.placeDragging && !!this.menuCollapsed;
    btns.style.display = (showBtns || pre) ? 'flex' : 'none';
    if (btns.classList.contains('pre') !== pre) {
      btns.classList.toggle('pre', pre);
      if (pre) btns.style.transform = '';
    }
    let btnsBelow = false;
    if (showBtns) {
      // the pair sits BENEATH the footprint — under the doorstep, not on a
      // neighbour's roof — and flips above only when the bottom bar is tight
      const bw = 116, bh = 46;
      const floor = vh - (R.bottomReserve || 0) - bh - 10;
      let bx = sx + sw / 2 - bw / 2, by = sy + sw + 12;
      btnsBelow = true;
      if (by > floor) { by = sy - bh - 14; btnsBelow = false; }
      bx = Math.max(8, Math.min(vw - bw - 8, bx));
      by = Math.max((R.topReserve || 0) + 8, Math.min(vh - bh - 8, by));
      btns.style.transform = `translate(${bx | 0}px, ${by | 0}px)`;
      const okB = el.querySelector('#placeOk');
      const usable = v && v.ok && v.afford;
      okB.classList.toggle('off', !usable);
    }
    // the chip: the reason when invalid, the missing goods when amber —
    // never leave the player guessing, never chatter when everything is fine.
    // It always takes the OPPOSITE side of the ✓/✗ pair, so they can't collide.
    const why = el.querySelector('#placeWhy');
    let msg = '', road = '', boon = false;
    // a station's own refusal is said as its work (PLACE_GROUND); any other
    // ground refusal (the burnt wood's ash) keeps its own words
    const gnd = v && v.code === 'ground' && v.why === (CFG.BUILDINGS[this.placing] || {}).whyGround && this.PLACE_GROUND[this.placing];
    if (v && !v.ok) msg = '⃠ ' + (gnd || v.why);
    else if (v && !v.afford) msg = '⏳ Need ' + this._missingCostStr();
    // a WARNING rides a valid spot (sealing your own town in is allowed —
    // the chip just says what it means, so the choice is an informed one)
    else if (v && v.warn) msg = '⚠ ' + v.warnWhy;
    /* THE HOMESTEAD IS HINTED BEFORE IT IS EARNED (tests/homestead.mjs). The
       reward is only a reward if you can find it, and a bond you discover by
       accident once in ten games is a bonus nobody plays for. On a valid spot
       that WOULD bond, the chip says so — the same gold the panels use, on the
       one screen where the choice is still yours to move. */
    else if (v && v.ok && this.placeWouldBond(g)) { msg = '🌾 Homestead — beside the field'; boon = true; }
    // …and a Master Builders charge about to be spent says so (js/deckfx-town.js)
    // — short enough for the chip's 260px on a 320px phone: the long form
    // read "⚒ Master Builders: stands compl…" and lost both the point and
    // the count (playtest g2)
    else if (v && v.ok && window.Deck && Deck.masterHand && Deck.masterHand('P', this.placing))
      msg = '⚒ Stands at once · ' + Deck.masterHand('P', this.placing) + ' left';
    // …and a Watchtower says, where the choice is made, that it is nothing
    // without its bows (operator, build 152 — the player's towers shoot only
    // through the archers posted on them; short enough for the 260px chip)
    // (…and on a plateau what the height is worth, build 289)
    else if (v && v.ok && this.placing === 'tower' && typeof Tiers !== 'undefined' && Tiers.onHigh && Tiers.onHigh(g.x, g.y)) { msg = '🏹 Needs archers · sees ' + Tiers.HIGH_TOWER + ' tiles farther here'; boon = true; }
    else if (v && v.ok && this.placing === 'tower') msg = '🏹 Shoots only with archers on it';
    // …and the road's tenth, said on the spot that would earn it (Bld.roadBoost)
    // (the homestead branch above has already answered no — the bond is not asked again)
    else if (v && v.ok && (road = this.placeWouldRoad(g, false))) { msg = road; boon = true; }
    if (msg) {
      why.style.display = 'block';
      if (why._msg !== msg) { why._msg = msg; this.iconText(why, msg); }
      const cw = Math.min(260, why.offsetWidth || 160), ch = 30;
      let cx2 = sx + sw / 2 - cw / 2;
      // opposite side of the pair: buttons beneath → chip above, and back —
      // and above the ghost during a touch drag, where the thumb owns below
      const thumb = this.placeDragging && this.placePtr && this.placePtr.touch;
      let cy2 = ((showBtns && btnsBelow) || thumb) ? sy - 44 : sy + sw + 8;
      if (!showBtns && cy2 > vh - 120) cy2 = sy - 44;
      cx2 = Math.max(8, Math.min(vw - cw - 8, cx2));
      cy2 = Math.max((R.topReserve || 0) + 4, Math.min(vh - 40, cy2));
      // never across the minimap (design review): slide left of it, or drop
      // under the ghost when the ghost itself is up in that corner
      const mini = this._miniRect || (this._miniRect = (document.getElementById('mini') || {}).getBoundingClientRect
        ? document.getElementById('mini').getBoundingClientRect() : null);
      if (mini && cx2 + cw > mini.left - 4 && cy2 < mini.bottom + 4 && cy2 + ch > mini.top - 4) {
        if (mini.left - 12 - cw >= 8) cx2 = mini.left - 12 - cw;
        else cy2 = Math.min(vh - 40, mini.bottom + 8);
      }
      why.style.transform = `translate(${cx2 | 0}px, ${cy2 | 0}px)`;
      why.classList.toggle('amber', !!(v && v.ok && !v.afford));
      why.classList.toggle('boon', boon);
    } else why.style.display = 'none';
  },
  _missingCostStr() {
    // the game's OWN price icons (Bld.resIcon — gold is ✨; a coin glyph
    // here drew as a silver coin on iOS and read as stone), and a WHOLE
    // number: a scaled price leaves a fractional shortfall, and you need the
    // next whole unit to pay it (the epsilon keeps float noise from adding one)
    const cost = Bld.effCost('P', this.placing), out = [];
    for (const k in cost) {
      const short = Math.ceil(cost[k] - (S.res[k] || 0) - 1e-6);
      if (short > 0) out.push(Bld.resIcon(k) + ' ' + short);   // icon-first, the Bld.costStr convention
    }
    return out.join('   ') || '…';
  },

  /* a whisper of feedback: valid↔invalid crossings and the confirm. WebAudio
     built lazily on first use (needs a user gesture anyway); haptics where
     the platform has them. The game has no sound system yet, so the switch
     is a stored preference future settings can surface: localStorage
     neo-sfx = '0' silences everything. */
  /* THE HAPTIC HALF OF A CUE. The SOUND moved to js/audio.js when the game
     got a real voice — one door for every effect, so the mute switch, the
     per-kind throttle and the voice cap cannot be forgotten at a call site —
     and this keeps the buzz, which is a different sense and a different
     switch on a phone. Kept as UI.cue because a dozen call sites say it and
     they all still mean "acknowledge that". */
  cue(kind) {
    try {
      if (typeof Sound !== 'undefined' && !Sound.sfxOn()) return;
      // the homestead gets a small DOUBLE tap — a reward should not feel like
      // the same nudge every other tap gives you
      if (navigator.vibrate) navigator.vibrate(kind === 'bond' ? [14, 45, 22] : kind === 'bad' ? 16 : 8);
    } catch (e) {}
    try { if (typeof Sound !== 'undefined') Sound.play(kind === 'ok' ? 'tick' : kind); } catch (e) {}
  },

  /* ---------------- sapper dig/clear line dragging ---------------- */
  // the selected unit, if it's an OWN sapper with a dig/clear tool armed
  armedSapper() {
    if (!this.terraMode || this.terraMode === 'bridge' || !this.sel || this.sel.type !== 'unit') return null;
    const u = Units.get(this.sel.id);
    return (u && u.owner === 'P' && u.kind === 'sapper') ? u : null;
  },
  extendTerraDrag(t) {
    const chain = this.terraDrag;
    const keyOf = (x, y) => x + ',' + y;
    const seen = new Set(chain.map(c => keyOf(c.x, c.y)));
    let { x: x0, y: y0 } = chain[chain.length - 1];
    if (x0 === t.x && y0 === t.y) return;
    // orthogonally-stepped Bresenham (same as the wall line) so the chain is a
    // connected run of tiles with no diagonal gaps
    const dx = Math.abs(t.x - x0), dy = -Math.abs(t.y - y0);
    const sx = x0 < t.x ? 1 : -1, sy = y0 < t.y ? 1 : -1;
    let err = dx + dy, guard = 0;
    const push = () => {
      if (!MapGen.inB(x0, y0)) return;
      const k = keyOf(x0, y0);
      if (!seen.has(k)) { seen.add(k); chain.push({ x: x0, y: y0 }); }
    };
    while (!(x0 === t.x && y0 === t.y) && guard++ < 400) {
      const e2 = 2 * err;
      if (e2 >= dy && x0 !== t.x) { err += dy; x0 += sx; push(); }
      if (e2 <= dx && y0 !== t.y) { err += dx; y0 += sy; push(); }
    }
    this.updateTerraGhost();
  },
  updateTerraGhost() {
    const u = this.armedSapper(), job = this.terraMode, chain = this.terraDrag || [];
    if (!u) { this.terraGhost = chain.map(t => ({ x: t.x, y: t.y, ok: false })); return; }
    // the guild bills per tile — the drag ghost spends a running budget just
    // like the wall ghost, so a line you can half afford queues half the line
    const fee = CFG.TERRAFORM[job + 'Cost'];
    const budget = Object.assign({}, S.res);
    this.terraGhost = chain.map(t => {
      // seen ground only: a card's chart is not the tribe's eyes (Deck.blindAt)
      let ok = !!S.map.explored[MapGen.idx(t.x, t.y)] && !(window.Deck && Deck.blindAt && Deck.blindAt(t.x, t.y)) &&
        Units.canTerraform(u.owner, t.x, t.y, job);
      if (ok && job === 'dig' && Terraform.digWouldSeal(t.x, t.y)) ok = false;
      if (ok && fee) {
        for (const k in fee) if ((budget[k] || 0) < fee[k]) { ok = false; break; }
        if (ok) for (const k in fee) budget[k] -= fee[k];
      }
      return { x: t.x, y: t.y, ok };
    });
  },
  commitTerraDrag() {
    const u = this.armedSapper(), job = this.terraMode;
    const list = (this.terraGhost || []).filter(t => t.ok).map(t => ({ x: t.x, y: t.y, job }));
    // reclamation must work SHORE-FIRST: a deep tile needs the shallow one ahead of
    // it filled so the sapper has ground to stand on. Order the line by depth.
    if (job === 'mound') list.sort((a, b) => Terraform.reclaimDepth(a.x, a.y) - Terraform.reclaimDepth(b.x, b.y));
    if (u && list.length) {
      const n = Units.queueTerraform(u, list);
      const noun = job === 'dig' ? 'Trench' : job === 'mound' ? 'Mound' : 'Clear';
      // `n` counts tiles QUEUED, not tiles that will actually get worked — a
      // queued tile with no passable neighbour to stand beside fails silently
      // inside startNextTerraform, leaving nothing running and nothing left
      // in the queue. Only call this a real dispatch when something is
      // genuinely underway: either the sapper is now actively on the job, or
      // (already mid-job elsewhere) this order is truly waiting behind it.
      const working = n > 0 && ((u.task && u.task.type === 'terraform') || (u.jobs && u.jobs.length > 0));
      // the order that cannot be carried out says why, as a warning (the tap
      // contract's rule 4); the dispatch itself stays silent
      this.toast(n
        ? (working ? `${noun} line: ${n} tile${n > 1 ? 's' : ''} — the sapper works them in order`
                   : 'No clear ground to stand beside — try a different tile')
        : 'Those tiles are already queued', !!n && !working);
      if (working) this.dispatchedWorker();
      else { this.terraMode = null; this.renderPanel(); }   // nothing actually underway — stays selected
    } else if ((this.terraGhost || []).length) {
      if (Terraform.onHigh && this.terraGhost.some(t => Terraform.onHigh(t.x, t.y))) this.toast(Terraform.HIGH_WHY, true);
      else this.toast(job === 'dig' ? 'No open ground to dig there'
        : job === 'mound' ? 'Nothing to mound there — open ground or near-shore water' : 'Nothing to clear there', true);
    }
  },

  /* ---------------- wall line dragging ---------------- */
  extendWallDrag(t) {
    const chain = this.wallDrag;
    const keyOf = (x, y) => x + ',' + y;
    const seen = new Set(chain.map(c => keyOf(c.x, c.y)));
    let { x: x0, y: y0 } = chain[chain.length - 1];
    if (x0 === t.x && y0 === t.y) return;
    // orthogonally-stepped Bresenham so the chain stays connected (no diagonal gaps)
    const dx = Math.abs(t.x - x0), dy = -Math.abs(t.y - y0);
    const sx = x0 < t.x ? 1 : -1, sy = y0 < t.y ? 1 : -1;
    let err = dx + dy, guard = 0;
    const push = () => {
      if (!MapGen.inB(x0, y0)) return;
      const k = keyOf(x0, y0);
      if (!seen.has(k)) { seen.add(k); chain.push({ x: x0, y: y0 }); }
    };
    while (!(x0 === t.x && y0 === t.y) && guard++ < 200) {
      const e2 = 2 * err;
      if (e2 >= dy && x0 !== t.x) { err += dy; x0 += sx; push(); }
      if (e2 <= dx && y0 !== t.y) { err += dx; y0 += sy; push(); }
    }
    this.updateWallGhost();
  },

  updateWallGhost() {
    const chain = this.wallDrag || [];
    const key = this.isLine(this.placing) ? this.placing : 'wall', road = key === 'road';
    const cost = Bld.buildSpec(key).lv.cost;
    const budget = Object.assign({}, S.res);
    const chainSet = new Set(chain.map(c => c.x + ',' + c.y));
    this.wallGhost = chain.map(t => {
      // walls raise anywhere explored (no build-range gate) — just clear ground
      // you can afford; canPlace re-checks on commit
      // (seen ground only — a card's chart is not the tribe's eyes, Deck.blindAt —
      // asked before the live map is, so the ghost never says what stands there)
      let ok = road ? Bld.canPlace('P', 'road', t.x, t.y, { noCost: true }).ok
        : !!S.map.explored[MapGen.idx(t.x, t.y)] && !(window.Deck && Deck.blindAt && Deck.blindAt(t.x, t.y)) && Bld.tileFree(t.x, t.y);
      if (ok) {
        for (const k in cost) if ((budget[k] || 0) < cost[k]) { ok = false; break; }
        if (ok) for (const k in cost) budget[k] -= cost[k];
      }
      return { x: t.x, y: t.y, ok, mask: road ? 0 : R.wallMaskAt(t.x, t.y, chainSet) };
    });
  },

  commitWallDrag() {
    const ghost = this.wallGhost || [];
    const key = this.isLine(this.placing) ? this.placing : 'wall', road = key === 'road';
    let placed = 0, first = null, sealed = false;
    const sites = [];
    for (const t of ghost) {
      if (!t.ok) continue;
      const r = Bld.canPlace('P', key, t.x, t.y);   // re-check with live resources
      if (!r.ok) continue;
      if (r.warn === 'sealed') sealed = true;          // allowed — sealing is the player's choice
      const b = Bld.place('P', key, t.x, t.y, { noAutoAssign: true });
      if (!first) first = b;
      sites.push(b);
      placed++;
    }
    if (sealed && !(window.Prologue && Prologue.toolQuiet && Prologue.toolQuiet('sealed'))) this.toast('Your town is walled in — only a gate lets your people out', true);
    if (placed) {
      // a PARTY's Build raises the line with all its hands (a single
      // villager's Build keeps the old rule: the nearest idle hand)
      const crew = this.builderIds && this.builderIds.length ? this.chosenBuilders() : [];
      const v = crew[0] || Units.nearestIdleVillager(first.x, first.y);
      // start at the RIGHT end of the line: the nearest section whose finished
      // wall doesn't cut the builder off from the rest (Units.pickWorkOrder —
      // tests/work-order.mjs). Across a choke the pick falls to the FAR side,
      // so the line closes from far back toward home instead of walling the
      // far half off behind the first stone.
      let start = first;
      if (v && sites.length > 1) {
        const pick = Units.pickWorkOrder(v, sites.map(b2 => ({ x: b2.x, y: b2.y, diag: true, blocks: !road, ref: b2 })));
        if (pick) start = pick.ref;
      }
      // told in the gold: the line was laid AND paid for on release, so the
      // player is told it happened (an unmarked toast is shown nowhere) — but
      // in a journey world the guide says it (her next line, or her ask for
      // hands), and seven of these over three sections buried her
      let sent = false;
      if (crew.length) for (const u of crew) { Units.assignBuild(u, start); if (u.task && u.task.type === 'build' && u.task.id === start.id) sent = true; }
      else sent = !!(v && Units.assignBuild(v, start));
      const hands = crew.length > 1 ? `${crew.length} builders` : 'builder';
      this.builderIds = null;
      if (!(window.Prologue && Prologue.toolQuiet && Prologue.toolQuiet('laid'))) {
        if (road) {
          if (sent) this.toast(`Road: ${placed} stretch${placed > 1 ? 'es' : ''} — ${crew.length > 1 ? hands + ' are' : 'a builder is'} on the way. More hands build it faster.`, 'note');
          else this.toast(`Road laid out (${placed}) — it needs a builder`, true);
        } else if (sent)
          this.toast(`Wall line: ${placed} section${placed > 1 ? 's' : ''} — ${hands} en route. Tap villagers → wall to add hands.`, 'note');
        else this.toast(`Wall line placed (${placed}) — needs a builder`, true);
      }
      // done drawing — drop out of placement so stray taps don't add walls
      this.placing = null;
      this.placeTile = null;
    } else if (ghost.length) {
      this.toast('No valid ground (or resources) for that line', true);
    }
    this.refreshMenu();
  },

  zoomAt(sx, sy, factor) {
    const before = R.screenToWorld(sx, sy);
    R.cam.z = Math.max(R.minZoom(), Math.min(R.ZOOM_MAX, R.cam.z * factor));
    const after = R.screenToWorld(sx, sy);
    R.cam.x += before.x - after.x; R.cam.y += before.y - after.y;
    R.clampCam();
  },

  /* ============================ TAP HANDLING ============================
     Under contract: tests/tap-audit.mjs (see CLAUDE.md, "Tap & selection
     contract"). Run it after any change to the tap/selection/order flow —
     hit radii, snapNear, sprite offsets, order gating — before shipping. */

  // SNAP: at phone zoom a thumb rarely lands square on the intended tile. When
  // the tapped tile can't take the order, forgive a sliver of a miss — scan the
  // eight neighbouring tiles for one that can, and take the one whose edge sits
  // closest to the true tap point (within snapR of it).
  /* CAN THIS TILE ACTUALLY BE WORKED — is it a live resource with somewhere to
     stand? Asks Units.gatherEdge, the same question assignGather asks, so the
     tap layer never promises an order the task layer refuses. */
  gatherable(u, x, y) {
    if (!MapGen.inB(x, y)) return false;
    const i = MapGen.idx(x, y);
    if (!S.map.explored[i]) return false;
    if (!CFG.GATHER[S.map.terrain[i]] || !(S.map.resAmount[i] > 0)) return false;
    if (u.owner === 'P' && !this.lessonOk(x, y)) return false;   // a lesson's own ground (assignGather's gate)
    return !!Units.gatherEdge(u, x, y);
  },
  /* THE LESSON'S OWN GROUND (Scenarios.mayGather / fishWhy, game 1 since
     build 190): a resource a lesson keeps the player's hands off is no snap
     target (rule 3: a snap only lands where the order could be carried out),
     and an order on it is answered in the lesson's words (rule 4) — the
     guide's ring shows where the work is. */
  lessonOk(x, y) {
    return !(window.Scenarios && Scenarios.mayGather) || Scenarios.mayGather(x, y);
  },
  /* …AND A GOOD THE LESSON NAMES IS FETCHED FROM ITS OWN GROUND (build 210,
     a playtest: "I can't cut any old tree"). An order on a tree past Mira's
     grove is the player asking for wood, so the hand goes to the nearest tile
     of the lesson's ground it can work, and a note says where (rule 4: never
     a silent order). False: nothing there to send it to — refuse as before. */
  lessonSend(u, x, y) {
    if (!window.Scenarios || !Scenarios.lessonTile || !u) return false;
    const t = Scenarios.lessonTile(x, y, (tx, ty) => this.gatherable(u, tx, ty), u);
    if (!t || !Units.assignGather(u, t.x, t.y)) return false;
    this.toast(t.say || ('Gathering ' + t.res), 'note');
    return true;
  },
  lessonBars(x, y, fish) {
    if (!window.Scenarios) return false;
    const why = fish ? (Scenarios.fishWhy && Scenarios.fishWhy()) : (Scenarios.gatherWhy && Scenarios.gatherWhy(x, y));
    if (!why) return false;
    this.toast(why, true);
    return true;
  },
  /* …AND IF IT CANNOT, TAKE THE NEAREST TILE OF THE SAME STAND THAT CAN.

     A thumb landing in the INTERIOR of a dense wood or crag hits a real
     resource tile with no clear ground on any of its four sides — so the order
     was refused outright and the player got a toast for tapping the middle of
     a forest, which is exactly where a forest looks most like a forest. The
     near-miss snap could not help: it only fires when the tile under the
     finger is not a resource, and this one is.

     So: same resource, within STAND_R, nearest wins. This can only ever fire
     where the order would otherwise be REFUSED, so it cannot steal a tap that
     already works — which is what keeps it clear of the tap contract's rule 3
     (every snap gated by what the selection could actually do there). */
  STAND_R: 2,
  gatherFallback(u, x, y) {
    const i = MapGen.idx(x, y);
    const g = CFG.GATHER[S.map.terrain[i]];
    if (!g) return null;
    let best = null, bd = 1e9;
    const R = this.STAND_R;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const nx = x + dx, ny = y + dy;
      if (!MapGen.inB(nx, ny)) continue;
      const ng = CFG.GATHER[S.map.terrain[MapGen.idx(nx, ny)]];
      if (!ng || ng.res !== g.res) continue;          // the same stand, not a different crop
      if (!this.gatherable(u, nx, ny)) continue;
      const d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = { x: nx, y: ny }; }
    }
    return best;
  },

  /* ONE WAY TO SEND A HAND TO A GOOD (tests/stranded.mjs): the tile itself, the
     nearest of its stand with somewhere to stand, and — when no road leads there —
     the nearest one a road does lead to. False is a refusal, and whyNoGather says
     which of the two it is. */
  sendGather(u, x, y) {
    const wk = this.gatherable(u, x, y) ? { x, y } : this.gatherFallback(u, x, y);
    if (wk && Units.assignGather(u, wk.x, wk.y)) return true;
    const k = wk && Units.gatherNear(u, x, y, S.map.terrain[MapGen.idx(x, y)], this.STAND_R);
    return !!k && Units.assignGather(u, k.x, k.y);
  },
  whyNoGather(u, x, y) {
    return this.gatherable(u, x, y) || this.gatherFallback(u, x, y)
      ? 'No way through to that from here' : 'No clear ground to stand beside that resource';
  },

  /* THE RALLY'S TARGET (tests/rally.mjs). What a trainee of `rb` could act
     on is what the tap may land on: an own transport under the finger, the
     building under it (or one a sliver off, when its trainees could do
     something there), else the tile — and, from a hall, a resource a sliver
     off. Only what the player has explored or can see. Returns the rally
     record itself: {x, y} with `uid` or `bid` when it names something. */
  rallyKinds(rb) {
    const t = Bld.def(rb.key).train;
    return t ? Object.keys(t).filter(k => CFG.UNITS[k]) : [];
  },
  rallyStub(rb, kind) {
    return { id: -1, kind, owner: rb.owner, x: Bld.cx(rb), y: Bld.cy(rb), hp: 1 };
  },
  // the first kind this building trains that would act at the rally
  rallyPreview(rb, rally) {
    for (const k of this.rallyKinds(rb)) {
      const p = Units.rallyPlan(this.rallyStub(rb, k), rally);
      if (p) return { act: p.act, label: p.label, room: p.room, shut: p.shut, who: this.plural(CFG.UNITS[k].name).toLowerCase() };
    }
    return null;
  },
  rallyPick(rb, tile, wx, wy) {
    const plain = { x: tile.x, y: tile.y };
    const acts = r => !!this.rallyPreview(rb, r);
    // an own transport under the finger, by its drawn sprite
    let tr = null, td = 0.7;
    for (const o of S.units) {
      if (o.owner !== 'P' || !Units.isTransport(o) || !(o.hp > 0)) continue;
      const d = R.unitHit(o, wx, wy);
      if (d < td) { td = d; tr = o; }
    }
    if (tr) return { x: tr.x | 0, y: tr.y | 0, uid: tr.id };
    const known = (b) => b.owner === 'P' || G.visibleAt(b.x, b.y) ||
      !!(S.map.seenB && S.map.seenB[MapGen.idx(b.x, b.y)]);
    const on = Bld.at(tile.x, tile.y);
    if (on && on !== rb && known(on)) return { x: on.x, y: on.y, bid: on.id };
    // a sliver of a miss, only toward something a trainee could act on
    let nb = null, nd = 0.42;
    for (const b of S.buildings) {
      if (b === rb || !known(b)) continue;
      const n = Bld.size(b);
      const d = Math.hypot(wx - Math.max(b.x, Math.min(wx, b.x + n)), wy - Math.max(b.y, Math.min(wy, b.y + n)));
      if (d < nd && acts({ x: b.x, y: b.y, bid: b.id })) { nd = d; nb = b; }
    }
    if (nb) return { x: nb.x, y: nb.y, bid: nb.id };
    if (!acts(plain)) {
      /* THE CROWN IS ITS TREE HERE TOO (UI.treeTap, tests/stranded.mjs): it rises
         over the open ground behind the trunk, and a rally tapped on it was set on
         that ground — the new hand walked round behind the tree and stood there */
      const tr = this.treeTap(wx, wy, this.CROWN_SLACK);
      if (tr && acts(tr)) return { x: tr.x, y: tr.y };
      const gt = this.snapNear(wx, wy, (x, y) => S.map.explored[MapGen.idx(x, y)] && acts({ x, y }));
      if (gt) return { x: gt.x, y: gt.y };
    }
    return plain;
  },
  /* A TAP ON A CROWN IS A TAP ON ITS TREE (the tall wood, R.treeTileAt): a
     tree rises over the tile behind its foot, so the ground under the finger
     may be open while what the player pointed at is the tree. The tree's
     own forest tile when it is a resource the selection could gather —
     explored, standing, and on the lesson's ground — else null. Asked only
     where the tapped tile is no resource of its own. wx, wy in tiles. */
  /* …and a finger a sliver OFF the crown still means the tree (`slack`, in tiles,
     tests/stranded.mjs): the snap forgives 0.45 of a tile from the tree's own
     tile, and a crown rises up to 0.6 over the ground behind it — a tap on its
     top edge was a walk to the grass at its back */
  CROWN_SLACK: 0.25,
  treeTap(wx, wy, slack = 0) {
    if (typeof R === 'undefined' || !R.treeTileAt) return null;
    let t = R.treeTileAt(wx * CFG.TILE, wy * CFG.TILE);
    for (const r of slack ? [slack / 2, slack] : []) for (let k = 0; k < 8 && !t; k++)
      t = R.treeTileAt((wx + Math.cos(k * Math.PI / 4) * r) * CFG.TILE, (wy + Math.sin(k * Math.PI / 4) * r) * CFG.TILE);
    if (!t) return null;
    const i = MapGen.idx(t.x, t.y);
    return S.map.explored[i] && CFG.GATHER[S.map.terrain[i]] && S.map.resAmount[i] > 0 && this.lessonOk(t.x, t.y) ? t : null;
  },
  snapNear(wx, wy, okFn, snapR = 0.45) {
    const tx = Math.floor(wx), ty = Math.floor(wy);
    let best = null, bd = snapR;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = tx + dx, y = ty + dy;
      if (!MapGen.inB(x, y) || !okFn(x, y)) continue;
      // distance from the tap point to the candidate tile's nearest point
      const d = Math.hypot(wx - Math.max(x, Math.min(wx, x + 1)),
                           wy - Math.max(y, Math.min(wy, y + 1)));
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best;
  },

  /* ---------------- drag-to-move ----------------
     The second movement gesture, born of the crowded-tile problem: with six
     archers packed on one tile, TAPPING a destination near them mostly lands
     on a bystander archer and steals the selection instead of moving anyone.
     So a press that starts ON the selection and DRAGS becomes an order: a
     tether follows the finger, and wherever it lifts, the selected unit or
     party goes. The release NEVER re-selects — that is the whole point.
     Release semantics stay movement-first but honour the obvious intents:
     an enemy under the finger is attacked, an own transport is boarded, a
     villager dropped on a resource gathers it; everything else is a walk. */

  // does this press land on the current selection? → the tether's anchor
  // (visual sprite center — same SPRITE_LIFT math as tap hit-testing)
  dragMoveAnchor(sx, sy) {
    if (!S || S.over || !this.sel) return null;
    const w = R.screenToWorld(sx, sy), wx = w.x / CFG.TILE, wy = w.y / CFG.TILE;
    const UOFF = CFG.SPRITE_LIFT / CFG.TILE;
    const near = u => u && u.owner === 'P' && R.unitHit(u, wx, wy) <= 0.6;   // the drawn sprite, any box size
    if (this.sel.type === 'unit') {
      const u = Units.get(this.sel.id);
      return near(u) ? { ax: u.x, ay: u.y - UOFF } : null;
    }
    if (this.sel.type === 'group') {
      for (const id of this.sel.ids) {
        const u = Units.get(id);
        if (near(u)) return { ax: u.x, ay: u.y - UOFF };
      }
    }
    return null;
  },

  /* THE FOG IS NOT A WALL (tests/drag-move.mjs §8 — from a playtest: pushing
     a scout forward felt "stilted", because the vision frontier is ragged and
     a tap that LOOKS just past the faded edge lands on black and got a
     refusal). A WALK order now tolerates the dark: explored ground works as
     it always did, the FIRST RANK of unexplored tiles beside it counts as
     ground you can point at (you can see its near edge), and a tap DEEPER
     into the black walks the unit to the nearest pointable tile instead of
     refusing — "as far as you know" is the graceful answer to "go there".
     Only the plain walk gets this tolerance: gather/claim/fish/terraform
     orders all read what a tile HOLDS, which the fog exists to hide, so they
     keep the hard explored gate. A tap into deep void with nothing known
     within FOG_REACH still refuses — there is no intent to honour out there. */
  FOG_REACH: 14,
  fogWalkTarget(tile) {
    const expl = S.map.explored;
    const open = (x, y) => {
      if (!MapGen.inB(x, y)) return false;
      if (expl[MapGen.idx(x, y)]) return true;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++)
        if (MapGen.inB(x + ox, y + oy) && expl[MapGen.idx(x + ox, y + oy)]) return true;
      return false;
    };
    if (open(tile.x, tile.y)) return tile;
    return MapGen.findNear(tile.x, tile.y, this.FOG_REACH, open);
  },

  /* ============ BOX SELECT AND THE WORK PARTY (tests/box-select.mjs) ============
     Operator, build 213, from a player's request: "On desktop, let's add the
     ability to drag and multi select units and send them somewhere… We have
     to be careful… because villagers do different work from soldiers,
     stations only have room for two villagers". Every desktop strategy game
     draws a box with a LEFT mouse drag (Age of Empires, StarCraft, Warcraft,
     0 A.D.), orders with a click, and moves the map with the middle or the
     right button, the arrow keys or WASD — all of which already moved it here.
     So, with a mouse (a touch, a pen and every other drag are untouched):
       · a left drag that starts OFF the selection draws the box — one that
         starts ON it is still the move order (tests/drag-move.mjs) — and a
         right or middle drag still pans; Settings can hand the left drag back
         to the map (neo-box-select '0', boxOn)
       · the box takes the player's own people whose DRAWN bodies it touches,
         never a bow at his tower post (the area-selection rule), a man on the
         stairs, a ghost still under the ground or a villager walking out of
         the valley, and never anything under the bars (what cannot be seen is
         not taken); its first corner is held on the GROUND, so a key that
         moves the view keeps it where it was pressed
       · SOLDIERS FIRST (Age of Empires' "easy drag military"): with a soldier,
         a hull of war or a levied hand in the box it takes those alone; with
         none, the villagers; with none of them, the sappers; then the fishing
         boats. ONE PARTY AT A TIME, because a party's orders are its own work;
         the box's count says who it will take, the toast who it left out
       · Shift + drag adds to what is in hand, Shift + click adds or takes out
         one — more of the SAME party only; a double-click takes every villager
         (sapper, boat) of that kind nearby, as a double-tap always took a
         soldier's kind
     A party in hand takes a tap the way a foreman shares the work out
     (partyOrder): a resource ONE HAND TO A TILE across its stand before any
     tile takes a second (a spent tile leaves its gatherer idle, so two on one
     is work lost), a station filled to its places and the rest sent to the
     next works of its kind nearby, then to its own good by hand round it, a
     site built by all of them, a gold seam claimed by as many as the mine
     holds, a shoal fished from its free sides, a boat to each free water. A
     FULL station is still a look, for a party as for one (rule 6). Whoever is
     put to work leaves the hand (the dispatched-worker rule); whoever found
     no room stays in it, and the toast says so (rule 4). */
  SPREAD_R: 5,     // how far round a tapped tile a party looks for more of the same good
  SPILL_R: 8,      // how far round a station it looks for the next works of its kind, and its good
  boxArm: null,    // { wx, wy } world px where a left mouse press armed a box
  boxDrag: null,   // { wx, wy, sx, sy, shift } once it has moved past the slop
  builderIds: null,   // the villagers a party's Build sends to the next site placed
  boxOn() {
    if (this._boxOn == null) {
      let v = null;
      try { v = localStorage.getItem('neo-box-select'); } catch (e) {}
      this._boxOn = v !== '0';
    }
    return this._boxOn;
  },
  setBoxOn(on) {
    this._boxOn = !!on;
    try { localStorage.setItem('neo-box-select', on ? '1' : '0'); } catch (e) {}
  },
  boxCanArm(e) {
    return !!e && e.pointerType === 'mouse' && e.button === 0 && this.boxOn() && !this.placing && !this.settingRally &&
      typeof S !== 'undefined' && !!S && !!S.units && !S.over &&
      typeof Screens !== 'undefined' && Screens.current === 'playing' && !Screens._demo;
  },
  // the PARTY a unit of the player's belongs to: soldiers, hulls of war and a
  // levied hand 'mil' (the war party's own set), villagers 'vil', sappers
  // 'sap', fishing boats 'fish' — anything else (a war-wolf, who answers to
  // the hall) is left to a tap of its own
  unitClass(u) {
    if (!u || u.owner !== 'P') return null;
    if (this.groupable(u)) return 'mil';
    if (Units.isVillager(u)) return 'vil';
    if (Units.isSapper(u)) return 'sap';
    if (u.kind === 'fishboat') return 'fish';
    return null;
  },
  // a group's party: a war party whenever one of them fights (every group
  // before build 213 was one), else the party of its people
  groupClass(ids) {
    let c = null;
    for (const id of ids || []) {
      const k = this.unitClass(Units.get(id));
      if (k === 'mil') return 'mil';
      if (!c) c = k;
    }
    return c || 'mil';
  },
  // the player's own people in hand, and their party
  selIds() {
    const s = this.sel;
    const ids = !s ? [] : s.type === 'unit' ? [s.id] : s.type === 'group' ? s.ids || [] : [];
    return ids.filter(id => { const u = Units.get(id); return u && u.owner === 'P'; });
  },
  selClassNow() {
    const ids = this.selIds();
    if (!ids.length) return null;
    return this.sel.type === 'unit' ? this.unitClass(Units.get(ids[0])) : this.groupClass(ids);
  },
  PARTY_NOUN: { mil: ['soldier', 'soldiers'], vil: ['villager', 'villagers'], sap: ['sapper', 'sappers'], fish: ['boat', 'boats'], hull: ['transport', 'transports'] },
  partyNoun(cls, n) { const w = this.PARTY_NOUN[cls] || ['unit', 'units']; return n + ' ' + w[n === 1 ? 0 : 1]; },
  byNear(list, x, y) { return list.slice().sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)); },

  // the box on the screen, in CSS px: its first corner where it was pressed
  // on the ground, its second at the mouse, both kept to the open band
  boxRect() {
    const d = this.boxDrag;
    if (!d) return null;
    const z = R.cam.z, ax = (d.wx - R.cam.x) * z, ay = (d.wy - R.cam.y) * z;
    // the bars are read once a box (they do not move while it is drawn)
    const arm = this.boxArm || {};
    if (arm.band === undefined) arm.band = R.openBand ? R.openBand() : null;
    const band = arm.band, dpr = R.dpr || 1;
    const top = band ? band.y0 / dpr : 0, bot = band ? band.y1 / dpr : R.viewH(), W = R.viewW();
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    return {
      x0: cl(Math.min(ax, d.sx), 0, W), x1: cl(Math.max(ax, d.sx), 0, W),
      y0: cl(Math.min(ay, d.sy), top, bot), y1: cl(Math.max(ay, d.sy), top, bot),
      ax, ay, top, bot,
    };
  },
  // whom a box over the screen rect r would take: { ids, cls, left } — `left`
  // counts the other parties' people it passed over. `add`: more of the party
  // in hand (Shift), never another party.
  boxPick(r, add) {
    const out = { ids: [], cls: null, left: {} };
    if (!r || typeof S === 'undefined' || !S || !S.units) return out;
    const TL = CFG.TILE, z = R.cam.z, lift = CFG.SPRITE_LIFT / TL;
    const x0 = (r.x0 / z + R.cam.x) / TL, x1 = (r.x1 / z + R.cam.x) / TL;
    const y0 = (r.y0 / z + R.cam.y) / TL, y1 = (r.y1 / z + R.cam.y) / TL;
    // a troop hull ('hull') sails with the war party, but no box takes one
    // over the villagers working the shore it is moored at
    const by = { mil: [], vil: [], sap: [], fish: [], hull: [] };
    for (const u of S.units) {
      const c = this.unitClass(u);
      if (!c || !(u.hp > 0) || this.sentUp(u) || (R.unitHidden && R.unitHidden(u))) continue;
      if (u.task && u.task.type === 'banish') continue;   // walking out of the valley for good
      // the DRAWN body: lifted, and a big unit's box higher still (R.unitHit's centre)
      const s = (R.unitBox ? R.unitBox(u) : TL) / TL, cy = u.y - lift - (s - 1) / 2, rad = 0.3 * s;
      const nx = Math.max(x0, Math.min(x1, u.x)), ny = Math.max(y0, Math.min(y1, cy));
      if (Math.hypot(u.x - nx, cy - ny) > rad) continue;
      by[c === 'mil' && Units.isTransport(u) ? 'hull' : c].push(u.id);
    }
    const cur = add ? this.selClassNow() : null;
    const pick = cur || ['mil', 'vil', 'sap', 'fish', 'hull'].find(k => by[k].length) || null;
    out.cls = pick === 'hull' ? 'mil' : pick;
    if (out.cls === 'mil') { out.ids = by.mil.concat(by.hull); by.mil = []; by.hull = []; }
    else if (out.cls) { out.ids = by[out.cls]; by[out.cls] = []; }
    for (const k in by) if (by[k].length) out.left[k] = by[k].length;
    return out;
  },
  boxNoun(pick) {
    const n = pick.ids.length;
    if (pick.cls === 'mil' && pick.ids.every(id => { const u = Units.get(id); return u && Units.isNaval(u); }))
      return n + (n === 1 ? ' ship' : ' ships');
    return this.partyNoun(pick.cls, n);
  },
  boxLeft(pick) {
    const k = Object.keys(pick.left);
    return k.length ? k.map(c => this.partyNoun(c, pick.left[c])).join(', ') + ' left out' : '';
  },
  /* THE BOX, DRAWN: a DOM frame over the map (index.html #selBox) — a gold
     line between two dark ink edges with gold corners, so it reads over
     meadow, water and rock alike and never washes the ground; its count rides
     the corner the mouse holds. The people it would take wear a quiet gold
     ring until the release (js/feel.js reads _boxIds in its ringsFor). */
  boxSync() {
    const d = this.boxDrag;
    let el = this._boxEl;
    if (!d) {
      if (el) el.style.display = 'none';
      this._boxIds = null;
      return;
    }
    if (!el) {
      el = this._boxEl = document.createElement('div');
      el.id = 'selBox'; el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<i class="sbC sbTL"></i><i class="sbC sbTR"></i><i class="sbC sbBL"></i><i class="sbC sbBR"></i><b class="sbN"></b>';
      document.body.insertBefore(el, document.getElementById('shell') || null);
    }
    const r = this.boxRect(), pick = this.boxPick(r, d.shift);
    this._boxIds = new Set(pick.ids);
    el.style.display = 'block';
    el.style.left = r.x0 + 'px'; el.style.top = r.y0 + 'px';
    el.style.width = Math.max(0, r.x1 - r.x0) + 'px'; el.style.height = Math.max(0, r.y1 - r.y0) + 'px';
    // the count (game words only — no player text ever reaches this line)
    const n = pick.ids.length, left = this.boxLeft(pick);
    const html = n ? (d.shift && this.selIds().length ? '+' : '') + this.boxNoun(pick) + (left ? `<small>${left}</small>` : '') : '';
    const lab = el.querySelector('.sbN');
    if (lab.innerHTML !== html) lab.innerHTML = html;
    const right = d.sx >= r.ax, below = d.sy >= r.ay;
    // a count that would land under a bar stays inside the box instead
    const inside = below ? r.y1 > r.bot - 30 : r.y0 < r.top + 30;
    lab.className = 'sbN ' + (right ? 'r' : 'l') + ' ' + (below ? 'b' : 't') + (inside ? ' in' : '');
  },
  // release: everyone the box holds is taken in hand (Shift: added to it)
  commitBox(add) {
    const r = this.boxRect(), pick = this.boxPick(r, add);
    this.boxArm = null; this.boxDrag = null; this.boxSync();
    this.boxTold();
    const cur = add ? this.selIds() : [];
    let ids = pick.ids;
    const adding = add && cur.length && pick.cls && this.selClassNow() === pick.cls;
    if (adding) ids = cur.concat(pick.ids.filter(id => !cur.includes(id)));
    const left = this.boxLeft(pick);
    if (!ids.length || (adding && ids.length === cur.length)) {
      // an empty box takes nothing and drops nothing
      if (left && adding) this.toast(`${left} — Shift adds only more ${this.PARTY_NOUN[pick.cls][1]}`, 'note');
      return;
    }
    if (ids.length === 1) this.select('unit', ids[0]);
    else this.takeGroup(ids);
    // who was left out: the box's count says it while it is drawn, so the
    // toast says how to take them only the first time a session — a Shift
    // that could not add is an answer to that act, every time (rule 4)
    if (left && adding) this.toast(`${left} — Shift adds only more ${this.PARTY_NOUN[pick.cls][1]}`, 'note');
    else if (left && !this._boxLeftTold) {
      this._boxLeftTold = true;
      this.toast(`${pick.cls === 'mil' ? 'Soldiers first: ' : ''}${left}. Drag round them alone to take them.`, 'note');
    }
  },
  cancelBox() {
    if (!this.boxArm && !this.boxDrag) return false;
    this.boxArm = null; this.boxDrag = null; this.boxSync();
    this.downAt = null;   // the rest of the press neither pans nor clicks
    return true;
  },
  takeGroup(ids) {
    this.sel = { type: 'group', ids };
    if (typeof Sound !== 'undefined' && Sound.ui) Sound.ui('select');
    this.builderFor = null; this.builderIds = null; this.confirmDemolish = 0; this.confirmCancel = 0;
    this.terraMode = null; this.tradeNeed = null; this.panelHidden = false; this.tacticsOpen = false;
    this.renderPanel();
  },
  // the first box a device draws says how the map moves now (once a device)
  boxTold() {
    if (this._boxTold) return;
    this._boxTold = true;
    let seen = null;
    try { seen = localStorage.getItem('neo-box-told'); } catch (e) {}
    if (seen) return;
    try { localStorage.setItem('neo-box-told', '1'); } catch (e) {}
    this.toast('Drag a box to take a group in hand. Move the map with a right-drag, the arrow keys or WASD.', 'note');
  },
  // SHIFT + CLICK: one more of the party in hand, or one taken out of it.
  // False: not a unit of that party under the mouse — an ordinary click.
  shiftPick(sx, sy) {
    if (typeof S === 'undefined' || !S || S.over || !S.units) return false;
    const w = R.screenToWorld(sx, sy), wx = w.x / CFG.TILE, wy = w.y / CFG.TILE;
    let hit = null, hd = 0.55;   // dead-on only (the tap contract's steal radius)
    for (const u of S.units) {
      if (u.owner !== 'P') continue;
      const d = R.unitHit(u, wx, wy);
      if (d < hd) { hd = d; hit = u; }
    }
    if (!hit || this.sentUp(hit)) return false;
    const k = this.unitClass(hit), cur = this.selIds();
    if (!k || !cur.length || this.selClassNow() !== k) return false;
    if (cur.includes(hit.id)) {
      const ids = cur.filter(id => id !== hit.id);
      if (!ids.length) { this.deselect(); return true; }
      this.sel = ids.length === 1 ? { type: 'unit', id: ids[0] } : { type: 'group', ids };
      this.confirmDemolish = 0; this.confirmCancel = 0; this.tacticsOpen = false;
      this.renderPanel();
      return true;
    }
    this.takeGroup(cur.concat(hit.id));
    return true;
  },

  /* ---- THE WORK PARTY'S ORDERS ---- */
  /* the ground the party can walk to (a gate of the player's is open to
     them), flooded once per land it stands on: `any` is the union, `of(u)`
     the land of one of them — a box can span two shores, and a villager
     sent to work he cannot walk to would stand at the waterline for good */
  partyReach(mem) {
    const lands = [], of = new Map();
    for (const u of mem) {
      const i = MapGen.idx(u.x | 0, u.y | 0);
      let r = lands.find(l => l[i]) || null;
      if (!r) {
        try {
          r = Path.reachFrom([{ x: u.x | 0, y: u.y | 0 }], false, 'P');
          if (!r[i]) {
            // standing where nobody can stand (the ground changed under him):
            // his land is the ground beside him, and none at all is "unknown"
            const seeds = [];
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const x = (u.x | 0) + dx, y = (u.y | 0) + dy;
              if (MapGen.inB(x, y) && Path.passable(x, y, 'P')) seeds.push({ x, y });
            }
            r = seeds.length ? Path.reachFrom(seeds, false, 'P') : null;
          }
        } catch (e) { r = null; }
        if (r) lands.push(r);
      }
      of.set(u, r);
    }
    let any = lands[0] || null;
    if (lands.length > 1) {
      any = new Uint8Array(lands[0].length);
      for (const l of lands) for (let k = 0; k < l.length; k++) if (l[k]) any[k] = 1;
    }
    return { any, of: u => of.get(u) || null };
  },
  // can this one of the party walk onto (or beside) tile x, y?
  canReach(reach, u, x, y) {
    const r = reach && reach.of(u);
    return !r || !!r[MapGen.idx(x, y)] || this.edgeIn(x, y, r);
  },
  // a tile someone could stand beside: a free side the party can walk to
  edgeIn(x, y, reach) {
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, ny = y + oy;
      if (!MapGen.inB(nx, ny)) continue;
      if (reach ? reach[MapGen.idx(nx, ny)] : (Path.passable(nx, ny, 'P') && !Bld.at(nx, ny))) return true;
    }
    return false;
  },
  // the living good a station is raised on the ground of (a camp's woods, a
  // quarry's rock, a farm's berries); null for a lodge or a mine
  livingOf(def) {
    if (!def || def.onWorked == null || !CFG.DEPLETED) return null;
    for (const t in CFG.GATHER) if (CFG.DEPLETED[t] === def.onWorked) return +t;
    return null;
  },
  /* A RESOURCE IS SHARED OUT, ONE HAND TO A TILE (the gather task leaves a
     villager idle when its tile is spent, so two on one tile is work lost):
     every tile of the same good within SPREAD_R the party can stand beside,
     nearest the tap first, takes the nearest hand; then, while hands are
     left, each takes a second side, a third… Returns those put to work. */
  spreadGather(vills, tx, ty, reach) {
    const g0 = CFG.GATHER[S.map.terrain[MapGen.idx(tx, ty)]];
    if (!g0 || !vills.length) return [];
    if (!reach) reach = this.partyReach(vills);
    const R2 = this.SPREAD_R, tiles = [];
    for (let dy = -R2; dy <= R2; dy++) for (let dx = -R2; dx <= R2; dx++) {
      const x = tx + dx, y = ty + dy, d = Math.hypot(dx, dy);
      if (d > R2 || !MapGen.onBoard(x, y)) continue;
      const i = MapGen.idx(x, y), g = CFG.GATHER[S.map.terrain[i]];
      if (!g || g.res !== g0.res || !(S.map.resAmount[i] > 0) || !S.map.explored[i] || !this.lessonOk(x, y)) continue;
      if (!this.edgeIn(x, y, reach.any)) continue;
      tiles.push({ x, y, d });
    }
    tiles.sort((a, b) => a.d - b.d);
    // who already works each tile — never this party, who are given new work
    const mine = new Set(vills), worked = new Map();
    for (const o of S.units) if (o.owner === 'P' && !mine.has(o) && o.task && o.task.type === 'gather') {
      const k = o.task.x + ',' + o.task.y;
      worked.set(k, (worked.get(k) || 0) + 1);
    }
    let left = vills.slice();
    const placed = [];
    for (let pass = 0; pass < 4 && left.length; pass++) {
      for (const t of tiles) {
        if (!left.length) break;
        const k = t.x + ',' + t.y, n = worked.get(k) || 0;
        if (n !== pass) continue;
        // the nearest hand that can walk to it takes it (a path is asked of
        // three at most — the cheap questions come first)
        left = this.byNear(left, t.x + 0.5, t.y + 0.5);
        for (let i = 0, tries = 0; i < left.length && tries < 3; i++) {
          const u = left[i];
          if (!this.canReach(reach, u, t.x, t.y) || !this.gatherable(u, t.x, t.y) || !Units.gatherRoom(u, t.x, t.y)) continue;
          tries++;
          const was = u.task;
          Units.assignGather(u, t.x, t.y);
          if (u.task === was || !u.task || u.task.type !== 'gather') continue;
          placed.push(u); left.splice(i, 1); worked.set(k, n + 1);
          break;
        }
      }
    }
    return placed;
  },
  // whoever was put to work leaves the hand (the dispatched-worker rule);
  // whoever found no room stays in it, ready for the next order
  partyKeep(mem, placed) {
    const put = new Set(placed);
    const rest = mem.filter(u => !put.has(u)).map(u => u.id);
    if (!rest.length) { this.dispatchedWorker(); return; }
    this.sel = rest.length === 1 ? { type: 'unit', id: rest[0] } : { type: 'group', ids: rest };
    this.confirmDemolish = 0; this.confirmCancel = 0; this.tacticsOpen = false;
    this.renderPanel();
  },
  /* A PARTY'S ORDER (handleTap's group branch, and commitMoveDrag's with
     o.drag — the release is movement-first, as a war party's is). True: an
     order was given or its refusal said; false: the tap falls through to the
     (re)selection, as a war party's does on one of the player's own. */
  partyOrder(o) {
    const mem = o.ids.map(id => Units.get(id)).filter(u => u && u.owner === 'P' && this.unitClass(u) === o.cls);
    if (!mem.length) return false;
    if (o.cls === 'vil') return this.villagersOrder(mem, o);
    if (o.cls === 'fish') return this.boatsOrder(mem, o);
    return this.sappersOrder(mem, o);
  },
  // a foe or a beast under the finger: everyone who can reach it goes for it
  // (a single villager's own order — a hunt, or a stand against a raider)
  partyAttack(mem, foe, noun) {
    const at = mem.filter(u => !Combat.canEngage || Combat.canEngage(u, foe));
    if (!at.length) return false;
    if (foe.owner === 'A') G.breakPeace();   // the first strike ends the calm truce
    for (const u of at) {
      u.task = { type: 'attack', on: foe.id }; u.tUnit = foe.id; u.tBld = 0;
      u.anchor = { x: foe.x, y: foe.y }; u.defend = false; u.assault = true;
    }
    this.toast(foe.owner === 'W' ? `${this.partyNoun(noun, at.length)} on the hunt` : `${this.partyNoun(noun, at.length)} attack!`);
    return true;
  },
  partyWalk(mem, o) {
    const wt = o.explored ? o.tile : this.fogWalkTarget(o.tile);   // the fog is not a wall
    if (!wt) { this.toast('Unexplored', true); return true; }
    for (const u of mem) u.defend = false;
    Units.groupMove(mem.map(u => u.id), wt.x, wt.y);
    if (o.flash) o.flash(wt);
    return true;
  },
  villagersOrder(mem, o) {
    const { tile, wx, wy, tapUnit, hitBld, explored } = o;
    const tT = S.map.terrain[MapGen.idx(tile.x, tile.y)];
    if (tapUnit && tapUnit.owner !== 'P') return this.partyAttack(mem, tapUnit, 'vil');
    if (tapUnit && tapUnit.owner === 'P' && Units.isTransport(tapUnit)) {
      let n = 0;
      for (const u of this.byNear(mem, tapUnit.x, tapUnit.y)) if (Units.isBoardable(u) && Units.orderBoard(u, tapUnit)) n++;
      this.toast(n ? `${n} boarding — the ${CFG.UNITS[tapUnit.kind].name} holds ${CFG.UNITS[tapUnit.kind].cap}`
        : 'Transport is full (or away from shore)', !n);
      return true;
    }
    if (tapUnit) return false;   // another of ours, tapped dead-on: take it in hand instead
    const gatherAim = explored && CFG.GATHER[tT];
    if (!o.drag) {
      // works of ours under the finger, or a sliver off it — the same reach a
      // single villager's tap has, never stolen from a resource or the water
      const ownBld = (hitBld && hitBld.owner === 'P') ? hitBld
        : (!hitBld && !gatherAim && tT !== T.WATER && o.bldNear
            ? o.bldNear(0.42, b2 => b2.owner === 'P' && (b2.construction > 0 || b2.upgrading > 0 ||
                b2.hp < b2.maxhp || Bld.def(b2.key).needsWorker))
            : null);
      if (ownBld) {
        if (ownBld.construction > 0 || ownBld.upgrading > 0 || ownBld.hp < ownBld.maxhp) return this.partyBuild(mem, ownBld);
        if (Bld.def(ownBld.key).needsWorker) return this.partyStation(mem, ownBld, o.sx, o.sy);
        return false;   // finished works of ours: a look at them
      }
    }
    if (!explored) return this.partyWalk(mem, o);
    // a resource — the tile itself, or the one the finger clearly aimed at
    const gt = CFG.GATHER[tT] ? tile : this.treeTap(wx, wy, this.CROWN_SLACK) || this.snapNear(wx, wy, (x, y) => S.map.explored[MapGen.idx(x, y)] &&
      CFG.GATHER[S.map.terrain[MapGen.idx(x, y)]] && S.map.resAmount[MapGen.idx(x, y)] > 0 && this.lessonOk(x, y), o.drag ? 0.42 : undefined);
    if (gt) return this.partyGather(mem, gt);
    if (!o.drag && Bld.seamAt(tile.x, tile.y)) return this.partySeam(mem, tile);
    if (!o.drag && tT === T.WATER) return this.partyShoreFish(mem, tile);
    return this.partyWalk(mem, o);
  },
  partyGather(mem, gt) {
    const reach = this.partyReach(mem);
    const placed = this.spreadGather(mem, gt.x, gt.y, reach);
    if (!placed.length) {
      // the lesson's own ground (game 1): each hand fetches the good from where Mira showed
      let sent = 0;
      for (const u of mem) { const was = u.task; if (this.lessonSend(u, gt.x, gt.y) && u.task !== was) { placed.push(u); sent++; } }
      if (!sent) {
        if (!this.lessonBars(gt.x, gt.y)) this.toast('No clear ground to stand beside that resource', true);
        return true;
      }
      this.partyKeep(mem, placed);
      return true;
    }
    const res = placed[0].task && placed[0].task.res;
    const left = mem.filter(u => !placed.includes(u)), rest = left.length;
    const cut = left.every(u => !this.canReach(reach, u, gt.x, gt.y));   // across the water from it
    this.toast(`${this.partyNoun('vil', placed.length)} gathering ${res}` +
      (rest ? ` — ${rest} ${cut ? 'cannot reach it and stay' : 'still'} in hand${cut ? '' : ', no room left there'}` : ''), rest ? 'note' : undefined);
    this.partyKeep(mem, placed);
    return true;
  },
  partyBuild(mem, b) {
    const fix = !(b.construction > 0) && !(b.upgrading > 0);
    const placed = [], reach = this.partyReach(mem), sz = Bld.size(b);
    // the works are reached from any tile of the plot or beside it
    const reaches = u => {
      const r = reach.of(u);
      if (!r) return true;
      for (let y = b.y - 1; y <= b.y + sz; y++) for (let x = b.x - 1; x <= b.x + sz; x++)
        if (MapGen.inB(x, y) && r[MapGen.idx(x, y)]) return true;
      return false;
    };
    for (const u of mem) {
      if (!reaches(u)) continue;
      Units.assignBuild(u, b);
      if (u.task && u.task.type === 'build' && u.task.id === b.id) placed.push(u);
    }
    if (!placed.length) {
      if (!this.levyBlocks(mem[0])) this.toast('No way through to those works', true);
      return true;
    }
    const rest = mem.length - placed.length;
    this.toast(`${this.partyNoun('vil', placed.length)} sent to ${fix ? 'repair' : 'build'} the ${Bld.def(b.key).name}` +
      (rest ? ` — ${rest} cannot reach it and stay in hand` : ''), rest ? 'note' : undefined);
    this.partyKeep(mem, placed);
    return true;
  },
  /* A STATION HOLDS ITS PLACES AND NO MORE (the operator: "stations only have
     room for two villagers"): its free places take the nearest hands, the next
     works of its kind within SPILL_R take more, then its own good by hand
     round it (a camp's woods, a quarry's rock, a farm's berries); whoever is
     left stays in hand. A full one, with none of the party on it, is a LOOK. */
  partyStation(mem, b, sx, sy) {
    const name = Bld.def(b.key).name;
    const on = (u, w) => u.task && u.task.type === 'work' && u.task.id === w.id;
    const placed = mem.filter(u => on(u, b));
    let room = Bld.maxWorkers(b) - Bld.workersAssigned(b);
    const room0 = room;
    if (room <= 0 && !placed.length) {
      if (!this._stationLook) {          // one bounce only: the second pass has no selection
        this._stationLook = true;
        this.deselect();
        try { this.handleTap(sx, sy); } finally { this._stationLook = false; }
      }
      return true;
    }
    const work = (u, w) => { u.task = { type: 'work', id: w.id }; u.tUnit = 0; u.tBld = 0; Units.setPath(u, w.x, w.y); };
    const got = { here: 0, next: 0, hand: 0 };
    let rest = mem.filter(u => !on(u, b));
    const reach = rest.length ? this.partyReach(rest) : null;
    for (const u of this.byNear(rest, b.x + 0.5, b.y + 0.5)) {
      if (room <= 0) break;
      if (!this.canReach(reach, u, b.x, b.y)) continue;   // a station across the water is not his
      work(u, b); placed.push(u); got.here++; room--;
    }
    rest = rest.filter(u => !placed.includes(u));
    if (rest.length) {
      const next = S.buildings.filter(w => w !== b && w.owner === 'P' && w.key === b.key && !(w.construction > 0) &&
          !(w.upgrading > 0) && Math.hypot(w.x - b.x, w.y - b.y) <= this.SPILL_R && (!reach || !reach.any || reach.any[MapGen.idx(w.x, w.y)]))
        .sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y));
      for (const w of next) {
        let r2 = Bld.maxWorkers(w) - Bld.workersAssigned(w);
        for (const u of this.byNear(rest, w.x + 0.5, w.y + 0.5)) {
          if (r2 <= 0) break;
          if (!this.canReach(reach, u, w.x, w.y)) continue;
          work(u, w); placed.push(u); got.next++; r2--;
        }
        rest = rest.filter(u => !placed.includes(u));
        if (!rest.length) break;
      }
    }
    const terr = this.livingOf(Bld.def(b.key));
    const res = terr != null && CFG.GATHER[terr] ? CFG.GATHER[terr].res : '';
    if (rest.length && terr != null) {
      const near = MapGen.findNear(b.x, b.y, this.SPILL_R, (x, y) => {
        const i = MapGen.idx(x, y);
        return S.map.terrain[i] === terr && S.map.resAmount[i] > 0 && !!S.map.explored[i] && this.lessonOk(x, y) && this.edgeIn(x, y, reach && reach.any);
      });
      if (near) {
        const g2 = this.spreadGather(rest, near.x, near.y, reach);
        for (const u of g2) placed.push(u);
        got.hand = g2.length;
        rest = rest.filter(u => !g2.includes(u));
      }
    }
    const parts = [];
    if (got.here) parts.push(`${got.here} to the ${name}`);
    if (got.next) parts.push(`${got.next} to the next ${name}`);
    if (got.hand) parts.push(`${got.hand} gathering ${res} beside it`);
    if (rest.length && parts.length) parts.push(`${rest.length} still in hand`);
    // all of them where they were sent: an acknowledgement (the marks say it);
    // a split or a hand left over is news the player is told
    const split = got.next || got.hand || rest.length;
    this.toast(parts.length ? parts.join(', ') : !rest.length ? `Already working the ${name}`
      : room0 > 0 ? `No way through to the ${name}` : `The ${name} is full`,
      !parts.length ? rest.length > 0 : split ? 'note' : undefined);
    this.partyKeep(mem, placed);
    return true;
  },
  // a gold seam: as many as the mine holds walk out to claim it (or to take it)
  partySeam(mem, tile) {
    const c = Bld.canClaimSeam('P', tile.x, tile.y);
    if (!c.ok) { this.toast(c.why, true); return true; }
    const held = Bld.at(tile.x, tile.y), ours = !!(held && held.key === 'mine' && held.owner === 'P');
    const cap = ours ? Bld.maxWorkers(held) : ((CFG.BUILDINGS.mine && CFG.BUILDINGS.mine.maxWorkers) || 2);
    const there = u => u.owner === 'P' && u.task && ((u.task.type === 'claim' && u.task.x === tile.x && u.task.y === tile.y) ||
      (ours && u.task.type === 'work' && u.task.id === held.id));
    const placed = mem.filter(there);
    let room = cap - S.units.filter(there).length;
    const free = mem.filter(u => !placed.includes(u)), reach = free.length ? this.partyReach(free) : null;
    for (const u of this.byNear(free, tile.x + 0.5, tile.y + 0.5)) {
      if (room <= 0) break;
      if (!this.canReach(reach, u, tile.x, tile.y)) continue;
      Units.assignMine(u, tile.x, tile.y);
      if (there(u)) { placed.push(u); room--; }
    }
    if (!placed.length) { this.toast(held ? 'The mine is fully crewed' : 'No way through to that seam', true); return true; }
    const rest = mem.length - placed.length;
    this.toast((held && !ours ? `${placed.length} marching out to take the gold mine ⛏` : ours ? `${placed.length} heading to the gold mine ⛏`
      : `${placed.length} heading out to claim the gold seam ⛏`) + (rest ? ` — it takes ${cap}; ${rest} still in hand` : ''), rest ? 'note' : undefined);
    this.partyKeep(mem, placed);
    return true;
  },
  // a shoal: one line to a shoal round it first, then a second free side
  partyShoreFish(mem, tile) {
    if (!(MapGen.shoal(tile.x, tile.y) && S.map.resAmount[MapGen.idx(tile.x, tile.y)] > 0)) {
      this.toast('No fish here — watch for fish breaking the surface', true);
      return true;
    }
    if (this.lessonBars(tile.x, tile.y, true)) return true;
    const reach = this.partyReach(mem), mine = new Set(mem);
    const taken = new Set(), fished = new Set();
    for (const u of S.units) if (u.owner === 'P' && !mine.has(u) && u.task && u.task.type === 'shorefish') {
      taken.add(u.task.sx + ',' + u.task.sy); fished.add(u.task.x + ',' + u.task.y);
    }
    const slots = [], R2 = 4;
    for (let dy = -R2; dy <= R2; dy++) for (let dx = -R2; dx <= R2; dx++) {
      const x = tile.x + dx, y = tile.y + dy, d = Math.hypot(dx, dy);
      if (d > R2 || !MapGen.shoal(x, y)) continue;
      const i = MapGen.idx(x, y);
      if (!(S.map.resAmount[i] > 0) || !S.map.explored[i]) continue;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ex = x + ox, ey = y + oy;
        if (!MapGen.inB(ex, ey) || !Path.passable(ex, ey, 'P') || Bld.at(ex, ey)) continue;
        if (reach.any && !reach.any[MapGen.idx(ex, ey)]) continue;
        slots.push({ x, y, ex, ey, d });
      }
    }
    slots.sort((a, b) => a.d - b.d);
    let left = mem.slice();
    const placed = [];
    for (let pass = 0; pass < 2 && left.length; pass++) {
      for (const s of slots) {
        if (!left.length) break;
        const ek = s.ex + ',' + s.ey, sk = s.x + ',' + s.y;
        if (taken.has(ek) || (pass === 0 && fished.has(sk))) continue;
        // the nearest line that can walk to this side of it
        const u = this.byNear(left, s.ex + 0.5, s.ey + 0.5).find(v => { const r = reach.of(v); return !r || r[MapGen.idx(s.ex, s.ey)]; });
        if (!u) continue;
        const was = u.task;
        Units.assignShoreFish(u, s.x, s.y, { x: s.ex, y: s.ey });
        if (u.task === was || !u.task || u.task.type !== 'shorefish') continue;
        placed.push(u); left = left.filter(v => v !== u); taken.add(ek); fished.add(sk);
      }
    }
    if (!placed.length) { this.toast('No clear shore to fish from', true); return true; }
    this.toast(`${this.partyNoun('vil', placed.length)} fishing from the shore 🎣` + (left.length ? ` — ${left.length} still in hand, no shore left` : ''), left.length ? 'note' : undefined);
    this.partyKeep(mem, placed);
    return true;
  },
  boatsOrder(mem, o) {
    const { tile, tapUnit, explored } = o;
    if (tapUnit && tapUnit.owner === 'P') return false;   // one of ours, dead-on: take it in hand
    if (explored && Units.fishableTile(tile.x, tile.y)) {
      // each boat to free water: the first takes the tile, the rest slide to
      // the nearest free shoal round it (Units.assignFish, one boat per tile)
      const placed = [];
      for (const u of this.byNear(mem, tile.x + 0.5, tile.y + 0.5)) {
        const was = u.task;
        Units.assignFish(u, tile.x, tile.y);
        if (u.task !== was && u.task && u.task.type === 'fish') placed.push(u);
      }
      if (!placed.length) { this.toast('No free water with fish here', true); return true; }
      const rest = mem.length - placed.length;
      this.toast(`${this.partyNoun('fish', placed.length)} fishing 🐟` + (rest ? ` — ${rest} found no free water` : ''), rest ? 'note' : undefined);
      this.partyKeep(mem, placed);
      return true;
    }
    if (!o.drag && o.hitBld && o.hitBld.owner === 'P') return false;   // our own works: a look
    return this.partyWalk(mem, o);
  },
  sappersOrder(mem, o) {
    const { tile, tapUnit, explored } = o;
    if (tapUnit && tapUnit.owner !== 'P') return this.partyAttack(mem, tapUnit, 'sap') || this.partyWalk(mem, o);
    if (tapUnit) return false;
    if (!o.drag) {
      // a span being reinforced: every sapper on the works (the clock is the bridge's)
      const brW = explored && Bld.bridgeAt ? Bld.bridgeAt(tile.x, tile.y) : null;
      if (brW && brW.owner === 'P' && brW.upgrading > 0) {
        const placed = mem.filter(u => Units.assignTerraform(u, tile.x, tile.y, 'bridgeup'));
        if (!placed.length) { this.toast('No clear footing beside the bridge', true); return true; }
        this.toast(`${this.partyNoun('sap', placed.length)} reinforcing the bridge 🌉`);
        this.partyKeep(mem, placed);
        return true;
      }
      if (o.hitBld && o.hitBld.owner === 'P') return false;
    }
    return this.partyWalk(mem, o);
  },
  /* THE PARTY'S PANEL: who they are, what they are doing (panelSub, ticked in
     place), what a tap does, and — for villagers — Build, which sends all of
     them to raise the next site placed (builderIds). */
  partyLine(ids) {
    const n = {}, put = (k, v) => { n[k] = (n[k] || 0) + (v || 1); };
    for (const id of ids) {
      const u = Units.get(id);
      if (!u) continue;
      const t = u.task, ty = t && t.type;
      if (ty === 'gather') put('gathering ' + (t.res || 'goods'));
      else if (ty === 'build') put('building');
      else if (ty === 'work' || ty === 'claim') put('at the works');
      else if (ty === 'fish' || ty === 'shorefish') put('fishing');
      else if (ty === 'terraform') put('digging');
      else if (u.tUnit || ty === 'attack') put('fighting');
      else if (ty === 'board') put('boarding');
      else if (Units.moving(u) || ty === 'move') put('walking');
      else put('idle');
    }
    const order = Object.keys(n).sort((a, b) => (a === 'idle') - (b === 'idle') || n[b] - n[a]);
    return order.slice(0, 3).map(k => `${n[k]} ${k}`).join(' · ');
  },
  renderParty(panel) {
    this.sel.ids = this.sel.ids.filter(id => Units.get(id));
    if (!this.sel.ids.length) { this.deselect(); return false; }
    if (this.sel.ids.length === 1) { this.sel = { type: 'unit', id: this.sel.ids[0] }; this.renderPanel(); return false; }
    const cls = this.groupClass(this.sel.ids), n = this.sel.ids.length;
    const first = Units.get(this.sel.ids[0]);
    const head = { vil: '👥 Villagers', sap: '⛏ Sappers', fish: '🐟 Fishing Boats' }[cls] || '👥 Party';
    const hint = {
      vil: 'Tap trees, rock or berries and they share the work out; a station and they fill its places; a site and they all build it.',
      sap: 'Tap ground to walk together, or a bridge being reinforced to put them all on it. Take one in hand for the tools.',
      fish: 'Tap fish and they share the water out, or open water to sail together.',
    }[cls] || '';
    panel.innerHTML = `<div class="phead"><canvas id="pIcon"></canvas><div>
        <div class="ptitle">${head} <span style="color:var(--gold)">(${n})</span></div>
        <div class="psub">${this.panelSub()}</div></div>
        <button class="abtn" id="helpToggle" title="${this.helpHidden ? 'Show unit tips' : 'Hide unit tips'}">${this.helpHidden ? 'ℹ️' : '−'}</button><button class="abtn" id="panelClose">✕</button></div>` +
      `<div class="pactions">${this.helpHidden ? '' : `<span class="psub">${hint}</span>`}` +
      (cls === 'vil' ? `<button class="abtn" data-act="ggobuild"><img class="bic" src="${this.HUD_ART}build.png?v=1" alt="" draggable="false">Build<small>they all raise it</small></button>` : '') +
      `</div>`;
    const ic = panel.querySelector('#pIcon');
    if (ic && first) this.iconInto(ic, R.unitSprite(first));
    const gb = panel.querySelector('[data-act="ggobuild"]');
    if (gb) gb.addEventListener('click', () => {
      const ids = this.sel.ids.filter(id => { const u = Units.get(id); return u && Units.isVillager(u) && !Units.isLevied(u); });
      if (this.menuCollapsed) this.setMenuCollapsed(false);
      this.deselect();          // brings the build menu back
      this.builderFor = null; this.builderIds = ids;   // after deselect's bookkeeping
      if (!(S && S.scenario)) this.toast(`Pick a building, then tap a site — these ${ids.length} villagers will build it`, 'note');
    });
    return true;
  },
  // the villagers chosen to build what is placed next: a party's Build, else a
  // single villager's (builderFor), alive, and still free to work
  chosenBuilders() {
    const ids = this.builderIds && this.builderIds.length ? this.builderIds : this.builderFor ? [this.builderFor] : [];
    return ids.map(id => Units.get(id)).filter(u => u && u.owner === 'P' && Units.isVillager(u) && !Units.isLevied(u));
  },

  commitMoveDrag(sx, sy) {
    if (!S || S.over || !this.sel) return;
    const tile = R.screenToTile(sx, sy);
    if (!MapGen.inB(tile.x, tile.y)) return;
    const w = R.screenToWorld(sx, sy), wx = w.x / CFG.TILE, wy = w.y / CFG.TILE;
    const explored = S.map.explored[MapGen.idx(tile.x, tile.y)];
    let hitUnit = null, hd = 0.7;
    for (const u of S.units) {
      if (!G.visibleAt(u.x | 0, u.y | 0)) continue;
      const d = R.unitHit(u, wx, wy);
      if (d < hd) { hd = d; hitUnit = u; }
    }
    const hitBld = G.visibleAt(tile.x, tile.y) ? Bld.at(tile.x, tile.y) : null;
    const hitBridge = (explored && Bld.bridgeAt) ? Bld.bridgeAt(tile.x, tile.y) : null;
    const foeBldNear = () => {
      // anything not ours that can be hurt — the rival's works AND a
      // barbarian camp (Bld.foeBld)
      if (Bld.foeBld(hitBld, 'P')) return hitBld;
      const n = this.snapNear(wx, wy, (x, y) => {
        const b2 = G.visibleAt(x, y) ? Bld.at(x, y) : null; return Bld.foeBld(b2, 'P');
      }, 0.42);
      return n ? Bld.at(n.x, n.y) : null;
    };
    const flash = (at) => { const p2 = at || tile; this.moveFlash = { x: p2.x, y: p2.y, t: 0.9, life: 0.9 }; };

    // a WORK PARTY dragged: movement-first like a war party — a foe, a hull to
    // board, a resource for villagers or fish for boats, else a walk
    if (this.sel.type === 'group' && this.groupClass(this.sel.ids) !== 'mil') {
      const ids = this.sel.ids.filter(id => Units.get(id));
      if (!ids.length) { this.deselect(); return; }
      this.sel.ids = ids;
      const tapUnit = (hitUnit && hitUnit.owner === 'P' && !Units.isTransport(hitUnit)) ? null : hitUnit;
      const o = { ids, cls: this.groupClass(ids), tile, wx, wy, sx, sy, tapUnit, hitBld, explored, drag: true, flash };
      if (!this.partyOrder(o)) {
        const mem = ids.map(id => Units.get(id)).filter(Boolean);
        this.partyWalk(mem, o);
      }
      return;
    }
    if (this.sel.type === 'group') {
      const ids = this.sel.ids.filter(id => Units.get(id));
      if (!ids.length) { this.deselect(); return; }
      this.sel.ids = ids;
      const fleet = ids.every(id => { const o = Units.get(id); return o && Units.isNaval(o); });
      // ARMY STRATEGIES colour the orders (tests/army-strategies.mjs):
      // a SIEGE army treats a building tap as "form the line and bombard THIS";
      // a STRIKE army attacks with the assault autonomy OFF — when the target
      // falls it holds its ground and waits for the next order.
      const anySiege = ids.some(id => { const o = Units.get(id); return o && o.strat === 'siege'; });
      const anyStrike = ids.some(id => { const o = Units.get(id); return o && o.strat === 'strike'; });
      if (hitUnit && hitUnit.owner !== 'P') {
        if (anySiege) { this.toast('Siege targets structures — Chaos or Strike to hunt units', true); return; }
        if (hitUnit.owner === 'A') G.breakPeace();   // the first strike ends the calm truce
        for (const id of ids) {
          const u = Units.get(id);
          if (Units.isTransport(u)) continue;
          // `on` names the foe the PLAYER sent them at (Deck.deeds' ordered kills)
          u.task = { type: 'attack', on: hitUnit.id }; u.tUnit = hitUnit.id; u.tBld = 0;
          u.anchor = { x: hitUnit.x, y: hitUnit.y };
          u.defend = false; u.assault = !anyStrike && u.strat !== 'strike';
        }
        this.toast(anyStrike ? '⚡ Strike! Everyone on that one' : fleet ? '⚓ Fleet attacks!' : '⚔️ War party attacks!');
        return;
      }
      if (hitUnit && hitUnit.owner === 'P' && Units.isTransport(hitUnit)) {
        let n = 0;
        for (const id of ids) {
          const u = Units.get(id);
          if (u && Units.isBoardable(u) && Units.orderBoard(u, hitUnit)) n++;
        }
        this.toast(n ? `${n} boarding — the ${CFG.UNITS[hitUnit.kind].name} holds ${CFG.UNITS[hitUnit.kind].cap}`
          : 'Transport is full (or away from shore)', !n);
        return;
      }
      const foeB = foeBldNear();
      if (foeB) {
        if (anySiege && Units.siegeOrder(ids, foeB)) {
          this.toast('⚙️ Laying siege to the ' + Bld.def(foeB.key).name + ' — the line holds, the guns work');
          return;
        }
        for (const id of ids) { const u = Units.get(id); if (u && !Units.isTransport(u)) { u.defend = false; u.assault = !anyStrike && u.strat !== 'strike'; Units.orderAttackBuilding(u, foeB); } }
        this.toast((anyStrike ? '⚡ Strike! Everyone on the ' : fleet ? '⚔️ Fleet bombards ' : '⚔️ War party attacks ') + Bld.def(foeB.key).name);
        return;
      }
      if (hitBridge && hitBridge.owner !== 'P') {
        for (const id of ids) { const u = Units.get(id); if (u && (Units.isMilitary(u) || Units.isLevied(u))) { u.defend = false; Units.orderAttackBridge(u, hitBridge); } }
        this.toast('⚔️ War party moves to sever the bridge');
        return;
      }
      const wt = explored ? tile : this.fogWalkTarget(tile);   // the fog is not a wall
      if (!wt) { this.toast('Unexplored', true); return; }
      for (const id of ids) { const u = Units.get(id); if (u) u.defend = false; }
      Units.groupMove(ids, wt.x, wt.y);
      flash(wt);
      return;
    }

    if (this.sel.type !== 'unit') return;
    const sel = Units.get(this.sel.id);
    if (!sel || sel.owner !== 'P') return;
    if (hitUnit && hitUnit.owner !== 'P' && Combat.canEngage(sel, hitUnit)) {
      if (hitUnit.owner === 'A') G.breakPeace();   // the first strike ends the calm truce
      sel.task = { type: 'attack', on: hitUnit.id }; sel.tUnit = hitUnit.id; sel.tBld = 0;
      sel.anchor = { x: hitUnit.x, y: hitUnit.y };
      sel.defend = false; sel.assault = true;
      this.toast('Attack!');
      return;
    }
    if (hitUnit && hitUnit.owner === 'P' && Units.isTransport(hitUnit) && Units.isBoardable(sel)) {
      this.toast(Units.orderBoard(sel, hitUnit)
        ? `Boarding — the ${CFG.UNITS[hitUnit.kind].name} holds ${CFG.UNITS[hitUnit.kind].cap}`
        : 'Transport is full (or away from shore)', true);
      return;
    }
    const foeB = foeBldNear();
    if (foeB && (Units.isMilitary(sel) || Units.isLevied(sel))) {
      sel.defend = false; sel.assault = true;
      Units.orderAttackBuilding(sel, foeB);
      this.toast('⚔️ Attacking ' + Bld.def(foeB.key).name);
      return;
    }
    if (hitBridge && hitBridge.owner !== 'P' && (Units.isMilitary(sel) || Units.isLevied(sel))) {
      sel.defend = false; Units.orderAttackBridge(sel, hitBridge);
      this.toast('Moving to sever the bridge');
      return;
    }
    // a villager dropped square on a resource goes to gather it (near-miss
    // snapping like a tap, and same dispatch: job handed off → deselect)
    if (Units.isVillager(sel) && explored && !Units.isLevied(sel)) {
      // (a LEVIED hand dragged onto a resource falls through to the plain
      // walk below — the drag is movement-first, and the work is impossible)
      let rt = CFG.GATHER[S.map.terrain[MapGen.idx(tile.x, tile.y)]] && S.map.resAmount[MapGen.idx(tile.x, tile.y)] > 0
        ? { x: tile.x, y: tile.y }
        : this.treeTap(wx, wy, this.CROWN_SLACK) || this.snapNear(wx, wy, (x, y) => S.map.explored[MapGen.idx(x, y)] &&
            CFG.GATHER[S.map.terrain[MapGen.idx(x, y)]] && S.map.resAmount[MapGen.idx(x, y)] > 0 && this.lessonOk(x, y), 0.42);
      if (rt) {
        if (this.sendGather(sel, rt.x, rt.y)) this.dispatchedWorker();
        else if (this.lessonSend(sel, rt.x, rt.y)) this.dispatchedWorker();
        else if (!this.lessonBars(rt.x, rt.y)) this.toast(this.whyNoGather(sel, rt.x, rt.y), true);
        return;
      }
    }
    if (Units.isTransport(sel) && sel.cargo && sel.cargo.length && Path.passable(tile.x, tile.y)) {
      Units.orderUnload(sel, tile.x, tile.y);
      this.toast('Making for that shore — soldiers will land there');
      return;
    }
    const wt = explored ? tile : this.fogWalkTarget(tile);   // the fog is not a wall
    if (!wt) { this.toast('Unexplored', true); return; }
    sel.defend = false;
    Units.moveTo(sel, wt.x, wt.y);
    flash(wt);
  },

  handleTap(sx, sy) {
    if (!S || S.over) return;
    const tile = R.screenToTile(sx, sy);
    if (!MapGen.inB(tile.x, tile.y)) return;
    const w = R.screenToWorld(sx, sy);
    const wx = w.x / CFG.TILE, wy = w.y / CFG.TILE;

    // rally-point placement
    if (this.settingRally) {
      const rb = Bld.get(this.settingRally);
      if (!rb) { this.settingRally = null; return; }
      if (Bld.covers(rb, tile.x, tile.y)) {              // tapped the building itself → clear / cancel
        rb.rally = null; this.settingRally = null;
        this.toast('Rally cleared — new units stay by the building');
        if (this.sel) this.renderPanel();
      } else {
        /* THE RALLY LANDS ON WHAT WAS TAPPED (Units.rallyPlan, tests/rally.mjs):
           an own transport, a building — the finger a sliver off still counts
           where a trainee could act there — or the tile, a resource snapped
           to the way a villager's order is. Out of reach keeps the tool armed. */
        const pick = this.rallyPick(rb, tile, wx, wy);
        if (Math.hypot(rb.x - pick.x, rb.y - pick.y) > CFG.RALLY_RANGE) {
          this.toast(`Too far — rally must be within ${CFG.RALLY_RANGE} tiles`, true);
          return;
        }
        rb.rally = pick;
        this.settingRally = null;
        const plan = this.rallyPreview(rb, pick);
        if (plan && plan.act === 'gather') pick.ter = S.map.terrain[MapGen.idx(pick.x, pick.y)];   // the good it names, once that tile is spent
        this.toast(plan
          ? `Rally set — new ${plan.who} will ${plan.label}${plan.room ? '' : plan.shut ? ' once there is a way to it' : ' (full for now — they will wait beside it)'}`
          : 'Rally point set — new units will head here',
          plan && !plan.room ? 'note' : undefined);   // …a rally nobody can work yet is said on the screen (a toast with no level is shown nowhere)
        // leave a brief flag flourish where it landed so the player sees it took,
        // then deselect — the marker plays on after the panel closes (see R.draw)
        const fp = Units.rallyPoint(pick);
        this.rallyFlash = { x: fp.x - 0.5, y: fp.y - 0.5, bx: Bld.cx(rb), by: Bld.cy(rb), t: 1.25, life: 1.25 };
        // …and a ring that blinks once round the thing the units will work
        if (plan) this.rallyRing = { rally: pick, t: 0, life: 0.75 };
        this.deselect();
      }
      return;
    }

    // placement mode: a tap is never the commit — it JUMPS the ghost there
    // and offers ✓/✗ (tests/placement.mjs). The wall never reaches this
    // branch (its pointerdown starts a line drag instead of a tap).
    if (this.placing) {
      this.placeGhostSet(tile.x, tile.y);
      return;
    }

    const explored = S.map.explored[MapGen.idx(tile.x, tile.y)];
    // hit-test a unit near the tap point (only what we can actually see).
    // Sprites are drawn SPRITE_LIFT px ABOVE their logical position — and a
    // 48px unit bigger and higher still — so the distance is R.unitHit's,
    // measured to what the player is actually aiming at.
    let hitUnit = null, hd = 0.7;
    for (const u of S.units) {
      if (!G.visibleAt(u.x | 0, u.y | 0)) continue;
      const d = R.unitHit(u, wx, wy);
      const dd = d - (u.owner === 'P' ? 0.15 : 0); // bias towards own units
      if (dd < hd) { hd = dd; hitUnit = u; }
    }
    // "dead-on" = the finger landed square on the sprite, not merely near it
    const unitD = hitUnit ? R.unitHit(hitUnit, wx, wy) : 9;
    const deadOn = unitD <= 0.55;
    const hitBld = G.visibleAt(tile.x, tile.y) ? Bld.at(tile.x, tile.y) : null;
    // near-miss lookup: the building a sliver away that the finger was probably
    // aiming at — each caller states what kind of building would make sense, so
    // a walk order beside a wall is never stolen by it
    const bldNear = (r, ok) => {
      const n = this.snapNear(wx, wy, (x, y) => {
        const b2 = G.visibleAt(x, y) ? Bld.at(x, y) : null; return !!(b2 && ok(b2));
      }, r);
      return n ? Bld.at(n.x, n.y) : null;
    };
    // When the tap lands on a building's footprint: the WORKER of that building
    // wins the tap — pointing at a villager on their plot means the villager
    // (their panel carries the station's upgrade anyway). Same for the builder
    // raising it. The building takes the tap only from a clear part of its
    // plot, or once nobody is standing on it. Any OTHER unit passing by still
    // yields to the building unless it's right under the finger, so a soldier
    // strolling past a barracks doesn't steal the tap.
    if (hitBld && hitUnit) {
      const ht = hitUnit.task;
      const worksHere = ht && (ht.type === 'work' || ht.type === 'build') && ht.id === hitBld.id;
      if (!worksHere && !deadOn) hitUnit = null;
    }
    const hitBridge = (explored && Bld.bridgeAt) ? Bld.bridgeAt(tile.x, tile.y) : null;

    // orders for a selected WORK PARTY — villagers, sappers or fishing boats
    // taken in hand by a box (partyOrder): the work is shared out
    if (this.sel && this.sel.type === 'group' && this.groupClass(this.sel.ids) !== 'mil') {
      const ids = this.sel.ids.filter(id => Units.get(id));
      if (!ids.length) { this.deselect(); return; }
      this.sel.ids = ids;
      // taps are ORDERS while a party is selected: another own unit only
      // steals the tap when hit dead-on (transports stay easy to board) —
      // and, as for one villager, a resource under the finger outranks a
      // bystander merely overlapping its tile (tap rule 2: tighter there)
      const cls = this.groupClass(ids);
      const gatherAim = cls === 'vil' && explored && CFG.GATHER[S.map.terrain[MapGen.idx(tile.x, tile.y)]];
      const steal = deadOn && !(gatherAim && unitD > 0.32);
      const tapUnit = (hitUnit && hitUnit.owner === 'P' && !steal && !Units.isTransport(hitUnit)) ? null : hitUnit;
      if (this.partyOrder({ ids, cls, tile, wx, wy, sx, sy, tapUnit, hitBld, explored, bldNear })) return;
      // tapped one of our own units/buildings: fall through and reselect it
    }
    // orders for a selected war party
    else if (this.sel && this.sel.type === 'group') {
      const ids = this.sel.ids.filter(id => Units.get(id));
      if (!ids.length) { this.deselect(); return; }
      this.sel.ids = ids;
      const fleet = ids.every(id => { const o = Units.get(id); return o && Units.isNaval(o); });
      // taps are ORDERS while a party is selected: another own unit only steals
      // the tap when hit dead-on (transports stay easy to board)
      const tapUnit = (hitUnit && hitUnit.owner === 'P' && !deadOn && !Units.isTransport(hitUnit)) ? null : hitUnit;
      if (tapUnit && tapUnit.owner !== 'P') {
        if (tapUnit.owner === 'A') G.breakPeace();   // the first strike ends the calm truce
        for (const id of ids) {
          const u = Units.get(id);
          if (Units.isTransport(u)) continue;   // troop hulls hold back — they don't charge with their cargo aboard
          // an explicit attack order: no guard leash yanking stragglers home mid-charge
          u.task = { type: 'attack', on: tapUnit.id }; u.tUnit = tapUnit.id; u.tBld = 0;
          u.anchor = { x: tapUnit.x, y: tapUnit.y };
          u.defend = false;   // direct command ends the guard stance
          u.assault = true;   // and commits them to press on once this target drops
        }
        this.toast(fleet ? '⚓ Fleet attacks!' : '⚔️ War party attacks!');
        return;
      }
      if (tapUnit && tapUnit.owner === 'P' && Units.isTransport(tapUnit)) {
        let n = 0;
        for (const id of ids) {
          const u = Units.get(id);
          if (u && Units.isBoardable(u) && Units.orderBoard(u, tapUnit)) n++;
        }
        this.toast(n ? `${n} boarding — the ${CFG.UNITS[tapUnit.kind].name} holds ${CFG.UNITS[tapUnit.kind].cap}`
          : 'Transport is full (or away from shore)', !n);
        return;
      }
      /* THE TOWER LOOKOUT (js/lookout.js) — the transport's pattern: bows
         selected, an own finished tower tapped, and up they go (two at most).
         A full tower takes the tap as a LOOK, like a full station (rule 6). */
      if (!tapUnit && hitBld && window.Lookout && Lookout.isPost(hitBld, 'P') &&
          ids.some(id => Lookout.canMan(Units.get(id))) && Lookout.room(hitBld) > 0) {
        const r = Lookout.orderMany(ids.map(id => Units.get(id)).filter(Boolean), hitBld);
        if (r.up) {
          this.toast(`🏹 ${r.up} up the tower${r.left ? ` — it holds ${CFG.LOOKOUT.cap}, ${r.left} stay below` : ''}`);
          this.shedClimbers();
          return;
        }
      }
      const foeBld = Bld.foeBld(hitBld, 'P') ? hitBld
        : (!hitBld && !tapUnit ? bldNear(0.42, b2 => Bld.foeBld(b2, 'P')) : null);
      if (foeBld) {
        for (const id of ids) { const u = Units.get(id); if (u && !Units.isTransport(u)) { u.defend = false; u.assault = true; Units.orderAttackBuilding(u, foeBld); } }
        this.toast('⚔️ ' + (fleet ? 'Fleet bombards ' : 'War party attacks ') + Bld.def(foeBld.key).name);
        return;
      }
      if (hitBridge && hitBridge.owner !== 'P') {
        for (const id of ids) { const u = Units.get(id); if (u && (Units.isMilitary(u) || Units.isLevied(u))) { u.defend = false; Units.orderAttackBridge(u, hitBridge); } }
        this.toast('⚔️ War party moves to sever the bridge');
        return;
      }
      if (!tapUnit && !hitBld) {
        const wt = explored ? tile : this.fogWalkTarget(tile);   // the fog is not a wall
        if (!wt) { this.toast('Unexplored', true); return; }
        for (const id of ids) { const u = Units.get(id); if (u) u.defend = false; }
        Units.groupMove(ids, wt.x, wt.y);
        this.toast(fleet ? '⚓ Fleet sailing out' : 'War party moving — melee front, archers behind');
        return;
      }
      // tapped one of our own units/buildings: fall through and reselect it
    }

    // orders for a selected player unit
    const sel = this.sel && this.sel.type === 'unit' ? Units.get(this.sel.id) : null;
    if (sel && sel.owner === 'P') {
      // taps are ORDERS while one of ours is selected: another own unit only
      // steals the selection when hit dead-on (transports stay easy to board).
      // And a resource under the finger outranks a bystander: an own unit merely
      // overlapping the tapped resource tile doesn't steal a villager's order.
      const tT = S.map.terrain[MapGen.idx(tile.x, tile.y)];
      const gatherAim = Units.isVillager(sel) && explored && CFG.GATHER[tT];
      const steal = deadOn && !(gatherAim && unitD > 0.32);
      const tapUnit = (hitUnit && hitUnit.owner === 'P' && !steal && !Units.isTransport(hitUnit)) ? null : hitUnit;
      if (tapUnit && tapUnit.owner !== 'P') {
        if (tapUnit.owner === 'A') G.breakPeace();   // the first strike ends the calm truce
        sel.task = { type: 'attack', on: tapUnit.id }; sel.tUnit = tapUnit.id; sel.tBld = 0;
        sel.anchor = { x: tapUnit.x, y: tapUnit.y };
        sel.defend = false;   // taking direct control ends the guard stance
        sel.assault = true;   // press on to the next mark once this one falls
        this.toast('Attack!');
        return;
      }
      if (tapUnit && tapUnit.owner === 'P' && Units.isTransport(tapUnit) &&
          Units.isBoardable(sel)) {
        if (Units.orderBoard(sel, tapUnit)) this.toast('Boarding the ' + CFG.UNITS[tapUnit.kind].name);
        else this.toast('Transport is full (or away from shore)', true);
        return;
      }
      // a bow and an own tower with room: up the stairs (js/lookout.js); a
      // full one falls through to the look, like a full station (rule 6)
      if (!tapUnit && hitBld && window.Lookout && Lookout.canMan(sel) && Lookout.isPost(hitBld, 'P') &&
          sel.perch !== hitBld.id && Lookout.room(hitBld, sel) > 0) {
        if (Lookout.order(sel, hitBld)) { this.toast('🏹 Up the tower — he sees twice as far and shoots all he sees'); this.shedClimbers(); return; }
        this.toast('No way through to the tower door', true);
        return;
      }
      // anything not ours that can be hurt: the rival's works and a barbarian
      // camp alike. A mine is never a target (Bld.attackable) — tapping a seam
      // with soldiers walks them onto it, which is how you actually take it.
      const foeBld = Bld.foeBld(hitBld, 'P') ? hitBld
        : (!hitBld && !tapUnit && (Units.isMilitary(sel) || Units.isLevied(sel))
            ? bldNear(0.42, b2 => Bld.foeBld(b2, 'P')) : null);
      if (foeBld && (Units.isMilitary(sel) || Units.isLevied(sel))) {
        sel.defend = false;
        sel.assault = true;
        Units.orderAttackBuilding(sel, foeBld);
        this.toast('Attacking ' + Bld.def(foeBld.key).name);
        return;
      }
      if (hitBridge && hitBridge.owner !== 'P' && (Units.isMilitary(sel) || Units.isLevied(sel))) {
        sel.defend = false;
        Units.orderAttackBridge(sel, hitBridge);
        this.toast('Moving to sever the bridge');
        return;
      }
      // a build site / repairable / crewed building a sliver away counts too —
      // but never when the finger actually landed on a resource or water tile
      const ownBld = (hitBld && hitBld.owner === 'P') ? hitBld
        : (!hitBld && !tapUnit && Units.isVillager(sel) && !gatherAim && tT !== T.WATER
            ? bldNear(0.42, b2 => b2.owner === 'P' && (b2.construction > 0 || b2.upgrading > 0 ||
                b2.hp < b2.maxhp || Bld.def(b2.key).needsWorker))
            : null);
      if (ownBld && ownBld.owner === 'P' && Units.isVillager(sel) &&
          (ownBld.construction > 0 || ownBld.upgrading > 0 || ownBld.hp < ownBld.maxhp)) {
        if (this.levyBlocks(sel)) return;
        Units.assignBuild(sel, ownBld);
        this.toast(ownBld.hp < ownBld.maxhp && !ownBld.construction && !ownBld.upgrading
          ? 'Villager sent to repair' : 'Villager sent to build');
        this.dispatchedWorker();   // job handed off — clear the selection like any other dispatch
        return;
      }
      if (ownBld && ownBld.owner === 'P' && Units.isVillager(sel) &&
          Bld.def(ownBld.key).needsWorker && !ownBld.construction) {
        /* A FULL STATION TAKES THE TAP AS A LOOK, NOT AN ORDER
           (tests/tap-audit.mjs). Tapping a fully-crewed plot with a villager
           already selected used to refuse the order and hold the selection —
           so walking your eye along five lumber camps to see which ones the
           new hall lets you upgrade cost a deselect between every one. The
           order is IMPOSSIBLE here, and the only thing the player can have
           meant is "show me that one": the tap falls through to exactly what
           it would have done with nothing selected, which by the tap
           contract's rule 5 is the worker standing on the plot (or the
           building once nobody works it). A station with ROOM is untouched —
           there the order is real, and the villager walks over and joins. */
        if (Bld.workersAssigned(ownBld) >= Bld.maxWorkers(ownBld)) {
          if (!this._stationLook) {          // one bounce only: the second pass has no selection
            this._stationLook = true;
            this.deselect();
            try { this.handleTap(sx, sy); } finally { this._stationLook = false; }
          }
          return;
        }
        if (this.levyBlocks(sel)) return;
        sel.task = { type: 'work', id: ownBld.id }; sel.tUnit = 0; sel.tBld = 0;
        Units.setPath(sel, ownBld.x, ownBld.y);
        this.toast('Villager stationed at the ' + Bld.def(ownBld.key).name);
        this.dispatchedWorker();   // stationed — no further orders needed
        return;
      }
      if (!tapUnit && (!hitBld || hitBld.owner !== 'P')) {
        if (!explored) {
          /* THE FOG IS NOT A WALL — but only for the plain WALK. Every branch
             below reads what the tile HOLDS (a resource, a seam, a shoal, a
             bridge), which is exactly what the fog exists to hide, so an
             unexplored tap goes straight to the clamped walk instead. */
          const wt = this.fogWalkTarget(tile);
          if (!wt) { this.toast('Unexplored', true); return; }
          sel.defend = false;
          Units.moveTo(sel, wt.x, wt.y);
          return;
        }
        if (Units.isVillager(sel)) {
          // the tapped tile itself, or — forgiving a sliver of a miss — the
          // nearest gatherable neighbour the finger clearly aimed at
          const gt = CFG.GATHER[S.map.terrain[MapGen.idx(tile.x, tile.y)]] ? tile
            : this.treeTap(wx, wy, this.CROWN_SLACK) || this.snapNear(wx, wy, (x, y) => S.map.explored[MapGen.idx(x, y)] &&
                CFG.GATHER[S.map.terrain[MapGen.idx(x, y)]] && S.map.resAmount[MapGen.idx(x, y)] > 0 && this.lessonOk(x, y));
          if (gt) {
            if (this.levyBlocks(sel)) return;
            // the finger may have landed in the INTERIOR of the stand, where
            // there is nothing to stand on — take the nearest tile of the same
            // stand that can be worked before refusing (see gatherFallback)
            if (this.sendGather(sel, gt.x, gt.y)) { this.toast('Gathering ' + sel.task.res); this.dispatchedWorker(); }
            else if (this.lessonSend(sel, gt.x, gt.y)) this.dispatchedWorker();
            else if (!this.lessonBars(gt.x, gt.y)) this.toast(this.whyNoGather(sel, gt.x, gt.y), true);
            return;
          }
        }
        /* A GOLD SEAM IS CLAIMED IN THE FIELD (tests/gold-mine.mjs): there is
           no build button for it, so tapping the seam with a villager IS the
           order. It sits after the gather branch — a seam is in no GATHER
           table, so the two can never contend for the same tap. */
        if (Units.isVillager(sel) && Bld.seamAt(tile.x, tile.y)) {
          if (this.levyBlocks(sel)) return;
          const c = Bld.canClaimSeam('P', tile.x, tile.y);
          if (!c.ok) { this.toast(c.why, true); return; }
          const held = Bld.at(tile.x, tile.y);
          if (Units.assignMine(sel, tile.x, tile.y)) {
            this.toast(held && held.owner !== 'P' ? 'Marching out to take the gold mine ⛏'
              : held ? 'Villager heading to the gold mine ⛏'
              : 'Villager heading out to claim the gold seam ⛏');
            this.dispatchedWorker();
          } else this.toast(held ? 'The mine is fully crewed' : 'No way through to that seam', true);
          return;
        }
        if (Units.isVillager(sel) && S.map.terrain[MapGen.idx(tile.x, tile.y)] === T.WATER) {
          // shore fishing — but only where the fish actually are
          if (MapGen.shoal(tile.x, tile.y) && S.map.resAmount[MapGen.idx(tile.x, tile.y)] > 0) {
            if (this.levyBlocks(sel) || this.lessonBars(tile.x, tile.y, true)) return;
            if (Units.assignShoreFish(sel, tile.x, tile.y)) { this.toast('Line out — fishing from the shore 🎣'); this.dispatchedWorker(); }
            else this.toast('No clear shore to fish from', true);
          } else this.toast('No fish here — watch for fish breaking the surface', true);
          return;
        }
        if (sel.kind === 'fishboat' && Units.canFish(tile.x, tile.y)) {
          if (Units.assignFish(sel, tile.x, tile.y)) this.toast('Nets out — fishing 🐟');
          return;
        }
        /* A SPAN BEING REINFORCED wants a sapper on it (tests/bridge-resource-shore.mjs).
           Tapping the works with a sapper selected puts it to work — no tool
           needs arming, because the bridge itself already says what the job
           is. Checked before the armed-tool branch: a sapper with the bridge
           tool up would otherwise be told "bridges span water" on its own
           standing bridge. */
        if (sel.kind === 'sapper') {
          const brW = Bld.bridgeAt(tile.x, tile.y);
          if (brW && brW.owner === sel.owner && brW.upgrading > 0) {
            if (Units.assignTerraform(sel, tile.x, tile.y, 'bridgeup')) {
              this.toast('Sapper reinforcing the bridge 🌉');
              this.dispatchedWorker();
            } else this.toast('No clear footing beside the bridge', true);
            return;
          }
        }
        if (sel.kind === 'sapper' && this.terraMode) {
          // a terraform tool is armed (from the panel): force that job, with a
          // clear reason when the tile is the wrong type
          const mode = this.terraMode, tier = Units.sapperTier(sel.owner);
          if (mode !== 'bridge' && Terraform.onHigh && Terraform.onHigh(tile.x, tile.y)) { this.toast(Terraform.HIGH_WHY, true); return; }
          if (mode === 'dig' && !Terraform.isDiggable(tile.x, tile.y)) { this.toast('Dig needs open ground — grass or cleared earth', true); return; }
          if (mode === 'dig' && Terraform.digWouldSeal(tile.x, tile.y)) { this.toast('Can’t dig there — it would seal the town in', true); return; }
          if (mode === 'bridge' && (tier < 2 || !Terraform.bridgeable(tile.x, tile.y) || Bld.bridgeAt(tile.x, tile.y))) { this.toast('Bridges span water or a moat', true); return; }
          if (mode === 'clear' && (tier < 3 || !Terraform.isClearable(tile.x, tile.y))) { this.toast('Clear a forest 🌲 / rock 🪨 / orchard tile', true); return; }
          if (mode === 'mound' && (tier < 3 || !Terraform.isMoundable(tile.x, tile.y, sel.owner))) { this.toast('Mound: raise open ground, or fill water within 2 tiles of shore', true); return; }
          const fee = CFG.TERRAFORM[mode + 'Cost'];
          if (fee && !Bld.canAfford(fee)) { this.toast(`The sappers want paying — ${Bld.costStr(fee)} per tile`, true); if (typeof Feel !== 'undefined' && Feel.short) Feel.short(fee); return; }
          if (Units.assignTerraform(sel, tile.x, tile.y, mode)) {
            this.toast(mode === 'dig' ? 'Sapper digging ⛏' : mode === 'bridge' ? 'Sapper raising a bridge 🌉'
              : mode === 'mound' ? 'Sapper raising a mound ⛰' : 'Sapper breaching ⛏');
            this.dispatchedWorker();   // job handed off — clear the selection like any other dispatch
          } else this.toast('Can’t reshape that tile', true);
          return;
        }
        if (Units.isTransport(sel) && sel.cargo && sel.cargo.length && Path.passable(tile.x, tile.y)) {
          Units.orderUnload(sel, tile.x, tile.y);
          this.toast('Making for that shore — soldiers will land there');
          return;
        }
        sel.defend = false;   // a walk order overrides the guard stance
        Units.moveTo(sel, tile.x, tile.y);
        return;
      }
    }

    // (re)selection
    if (hitUnit) { this.select('unit', hitUnit.id); return; }
    if (hitBld) { this.select('bld', hitBld.id); return; }
    if (hitBridge) { this.selectBridge(hitBridge.x, hitBridge.y); return; }
    // a DISCOVERED wilderness relic reads like a building: tap it, read it
    if (window.Relics && Relics.hitAt(tile.x, tile.y)) { this.select('relic', Relics.which(tile.x, tile.y)); return; }
    // near-miss: a tap a sliver off a building's plot still opens it (resource
    // tiles keep their tap — the idle-villager convenience below wants them)
    if (!(explored && CFG.GATHER[S.map.terrain[MapGen.idx(tile.x, tile.y)]])) {
      const nearB = bldNear(0.35, () => true);
      if (nearB) { this.select('bld', nearB.id); return; }
    }

    // convenience: tap a resource tile (or a jumping-fish shoal) with nothing
    // selected → send an idle villager
    if (explored && CFG.GATHER[S.map.terrain[MapGen.idx(tile.x, tile.y)]] && !this.sel) {
      if (S.levy) { this.toast('⚔ The levy is under arms — stand it down first', true); return; }
      if (!this.lessonOk(tile.x, tile.y)) {
        const idle0 = S.units.find(u => u.owner === 'P' && Units.isVillager(u) && !u.task && !u.tUnit);
        if (!(idle0 && this.lessonSend(idle0, tile.x, tile.y))) this.lessonBars(tile.x, tile.y);
        return;
      }
      const idle = S.units.find(u => u.owner === 'P' && Units.isVillager(u) && !u.task && !u.tUnit);
      if (idle && this.sendGather(idle, tile.x, tile.y)) {
        this.toast('Idle villager sent to gather');
        return;
      }
      if (idle && S.map.resAmount[MapGen.idx(tile.x, tile.y)] > 0) { this.toast(this.whyNoGather(idle, tile.x, tile.y), true); return; }
    }
    // …and on a CROWN rising over the ground behind its tree (UI.treeTap)
    if (explored && !this.sel && !S.levy && !CFG.GATHER[S.map.terrain[MapGen.idx(tile.x, tile.y)]]) {
      const tr = this.treeTap(wx, wy);
      const idle = tr && S.units.find(u => u.owner === 'P' && Units.isVillager(u) && !u.task && !u.tUnit);
      if (idle && this.sendGather(idle, tr.x, tr.y)) { this.toast('Idle villager sent to gather'); return; }
    }
    // …and the same convenience on a gold seam nobody has claimed yet
    if (explored && !this.sel && Bld.seamAt(tile.x, tile.y) && !Bld.at(tile.x, tile.y)) {
      if (S.levy) { this.toast('⚔ The levy is under arms — stand it down first', true); return; }
      const idle = S.units.find(u => u.owner === 'P' && Units.isVillager(u) && !u.task && !u.tUnit);
      if (idle && Units.assignMine(idle, tile.x, tile.y)) {
        this.toast('Idle villager sent to claim the gold seam ⛏');
        return;
      }
    }
    if (explored && !this.sel && MapGen.shoal(tile.x, tile.y) && S.map.resAmount[MapGen.idx(tile.x, tile.y)] > 0) {
      if (S.levy) { this.toast('⚔ The levy is under arms — stand it down first', true); return; }
      if (this.lessonBars(tile.x, tile.y, true)) return;
      const idle = S.units.find(u => u.owner === 'P' && Units.isVillager(u) && !u.task && !u.tUnit);
      if (idle && Units.assignShoreFish(idle, tile.x, tile.y)) {
        this.toast('Idle villager sent to fish the shoal 🎣');
        return;
      }
    }
    // …and spent ground says what it is and what may stand on it (selectGround)
    // (a building, a span or another patch in hand is let go for it; a unit in hand took the tap as an order above)
    if (explored && (!this.sel || (this.sel.type !== 'unit' && this.sel.type !== 'group')) && (Bld.groundUse(tile.x, tile.y) || this.wildGround(tile.x, tile.y))) { this.selectGround(tile.x, tile.y); return; }
    this.deselect();
  },

  // two units count as the SAME selection type when their kind matches — except the
  // two transport hulls (Raft + War Transport), which group together as "transports"
  // since they do the same job. A double-tap gathers everything that matches this.
  sameSelType(a, b) {
    if (Units.isTransport(a) && Units.isTransport(b)) return true;
    return a.kind === b.kind;
  },
  // can a unit anchor a double-tap group? only army/fleet units — the same set the
  // "Group nearby / Group fleet" button forms (soldiers & siege on land; warships,
  // fireships & transports at sea). Villagers, sappers and fishing boats are left
  // out — but for a mouse's double-click, which takes their kind as a work party
  // (handleDoubleTap, unitClass; tests/box-select.mjs)
  groupable(u) { return Units.isMilitary(u) || Units.isFleetable(u) || Units.isLevied(u); },
  /* A BOW ON A TOWER IS AT HIS POST, NOT IN A PARTY (js/lookout.js, build
     150): on the platform, on its stairs or walking to man one, a double
     tap, Group nearby and a banner's recall pass him over — so the next
     order the party is given never calls him down — and a man up there
     offers no Defend (the tower is the defence) and no Stop. A tap on the
     man himself still selects him. */
  sentUp(o) { return !!(o && window.Lookout && Lookout.sentUp && Lookout.sentUp(o)); },
  onTower(o) { return !!(o && window.Lookout && Lookout.onTower && Lookout.onTower(o)); },
  // the unit panel's stance slot: Defend (or Stand Down) where the stance
  // would hold — never up a tower — else Stop while there is anything to stop
  defendOffered(u) {
    return u.owner === 'P' && Units.canDefend(u) && !this.onTower(u) && (u.defend || Units.inDefendBounds(u));
  },
  stopOffered(u) {
    return u.owner === 'P' && !this.onTower(u) && (!Units.isVillager(u) || Units.isLevied(u)) && this.unitBusy(u);
  },

  /* A WORK ORDER ON A LEVIED HAND IS REFUSED WITH THE REASON (the tap
     contract's rule 4, tests/levy.mjs): the mode must be stood down first,
     and the toast says exactly that. Attack and walk orders pass untouched —
     a levy is FOR fighting and marching. */
  levyBlocks(u) {
    if (!Units.isLevied(u)) return false;
    this.toast('⚔ Under arms — stand the levy down before they work', true);
    return true;
  },

  // DOUBLE-TAP: select every like unit (see sameSelType) within the grouping sphere
  // of the tapped one — a trebuchet line, a wing of cavalry, a flotilla of transports
  // pulled cleanly out of a mixed army so it can be ordered on its own.
  handleDoubleTap(sx, sy, mouse) {
    if (!S || S.over) return;
    // while placing, a fast second tap is just another placement tap — the
    // ghost jumps, nothing gets group-selected out from under the mode
    if (this.placing) { this.handleTap(sx, sy); return; }
    const w = R.screenToWorld(sx, sy);
    const wx = w.x / CFG.TILE, wy = w.y / CFG.TILE;
    // find the OWN unit under the tap (a touch more forgiving than a single tap,
    // since a double-tap is deliberate)
    let hit = null, hd = 0.9;
    for (const u of S.units) {
      if (u.owner !== 'P' || !G.visibleAt(u.x | 0, u.y | 0)) continue;
      const d = R.unitHit(u, wx, wy);   // the drawn sprite, lifted and boxed as R.draw puts it
      if (d < hd) { hd = d; hit = u; }
    }
    // not on one of our army/fleet units → treat it as an ordinary tap so
    // nothing is lost. A bow up a tower (or on his way up) is never swept
    // into a group, nor anchors one (build 150 — "archers in the towers
    // shouldn't be selectable… only when they're on the ground"): a double
    // tap on him is an ordinary tap, which takes him alone in hand.
    // A DOUBLE-CLICK (a mouse, build 213) takes a villager's, a sapper's or a
    // boat's kind nearby too, now that a work party can be ordered as one
    // (tests/box-select.mjs); a double-tap on a phone keeps to the soldiers
    const party = mouse && hit && !this.groupable(hit) ? this.unitClass(hit) : null;
    if (!hit || !(this.groupable(hit) || party) || this.sentUp(hit)) { this.handleTap(sx, sy); return; }
    const R2 = CFG.GROUP_R;
    const ids = S.units
      .filter(o => o.owner === 'P' && (party ? this.unitClass(o) === party : this.groupable(o)) && !this.sentUp(o) &&
        this.sameSelType(o, hit) && Math.hypot(o.x - hit.x, o.y - hit.y) <= R2)
      .map(o => o.id);
    if (ids.length <= 1) { this.select('unit', hit.id); return; }   // it's the only one — just select it
    this.sel = { type: 'group', ids };
    if (typeof Sound !== 'undefined' && Sound.ui) Sound.ui('select');
    this.builderFor = null; this.builderIds = null; this.confirmDemolish = 0; this.confirmCancel = 0; this.terraMode = null; this.panelHidden = false; this.tacticsOpen = false;
    this.renderPanel();
    const label = Units.isTransport(hit) ? 'transport' : CFG.UNITS[hit.kind].name.toLowerCase();
    this.toast(`Selected ${ids.length} ${this.plural(label, ids.length)} nearby`);   // "3 axemen", never "3 axemans"
  },

  select(type, id) {
    // a soft acknowledgement when one of the player's own is taken in hand
    if (type === 'unit' && typeof Sound !== 'undefined' && Sound.ui) {
      const su = Units.get(id); if (su && su.owner === 'P') Sound.ui('select');
    }
    this.sel = { type, id };
    this.builderFor = null; this.builderIds = null;
    this.confirmDemolish = 0; this.confirmCancel = 0;
    this.terraMode = null;      // a fresh selection drops any armed sapper tool
    this.tradeNeed = null;      // …and rewinds the Trading Post to "what do you need?"
    this.panelHidden = false;   // a fresh selection brings its panel back
    this.tacticsOpen = false;   // …and starts the Tactics expander closed
    this.renderPanel();
  },
  // what a bridge lets through, in a few words (the panel's sub line)
  bridgeLine(br) {
    return Bld.bridgeLifts(br) ? (Bld.bridgeUp(br) ? 'hauled up — ships pass, nobody crosses' : 'down — people cross, ships pass under')
      : Bld.bridgeSails(br) ? 'people cross, ships sail under' : 'people cross — too low for ships';
  },
  /* SPENT GROUND ANSWERS A TAP (build 259 — the operator: "for someone who
     doesn't understand the game these spots could be confusing. We should
     make spent food, wood and ore tiles clickable letting you know they're
     buildable and by what"). A tap on picked-bare soil, a felled stand,
     broken rock or a killing ground with nothing in hand opens its panel
     (renderPanel, 'ground'): what the ground is, the station that may stand
     there in that station's own art, and a Build button that sets that
     station out on this very tile, parked, a tap from built (suggestPlace).
     Bld.groundUse says what the ground is good for; groundOffer whether the
     player may build it there now, and if not, why. A selection like a
     bridge's — no unit, no building, nothing in a save. */
  selectGround(x, y) {
    this.sel = { type: 'ground', x, y };
    this.builderFor = null; this.builderIds = null; this.confirmDemolish = 0; this.confirmCancel = 0; this.terraMode = null; this.panelHidden = false; this.tacticsOpen = false;
    this.renderPanel();
  },
  /* WILD GROUND SAYS WHAT IT IS (js/landforms.js): a marsh, a bog, a pavement
     or a sinkhole opens the same panel, with nothing to build in it */
  wildGround(x, y) {
    if (typeof Landforms === 'undefined' || !MapGen.onBoard(x, y)) return null;
    return Landforms.WORDS[(S.map.seenTerrain || S.map.terrain)[MapGen.idx(x, y)]] || null;
  },
  groundOffer(key, x, y) {
    const d = CFG.BUILDINGS[key];
    if (!d) return { ok: false, why: '' };
    // the journey shows only what its lesson has taught (Scenarios.allows; game 1 has no build menu at all)
    const nomenu = typeof document !== 'undefined' && document.body && document.body.classList.contains('pro-nobuild');
    if (nomenu || (window.Scenarios && Scenarios.allows && !Scenarios.allows(key)))
      return { ok: false, later: true, why: `Mira will teach you to build ${/^[AEIOU]/i.test(d.name) ? 'an' : 'a'} ${d.name.toLowerCase()} later in the journey.` };
    const tc = Bld.tcOf('P');
    if (d.reqTC && (!tc || tc.level < d.reqTC)) return { ok: false, why: `Needs Town Center Lv ${d.reqTC}` };
    const v = Bld.canPlace('P', key, x, y, { noCost: true, noSeal: true });
    if (!v || !v.ok) return { ok: false, why: (v && v.why) || 'Nothing can be built here now' };
    const cost = Bld.effCost('P', key);
    return { ok: true, cost, afford: Bld.canAfford(cost) };
  },
  selectBridge(x, y) {
    this.sel = { type: 'bridge', x, y };
    this.builderFor = null; this.builderIds = null; this.confirmDemolish = 0; this.confirmCancel = 0; this.terraMode = null; this.panelHidden = false; this.tacticsOpen = false;
    this.renderPanel();
  },
  deselect() {
    this.sel = null;
    this.confirmDemolish = 0; this.confirmCancel = 0;
    this.settingRally = null;
    this.terraMode = null;
    this.panelHidden = false;
    this.tacticsOpen = false;
    document.getElementById('panel').classList.remove('show');
    document.getElementById('buildmenu').style.display = this.menuCollapsed ? 'none' : 'flex';
    this.syncBottomToggle();
  },

  /* Is the bottom-bar toggle a plain PANEL minimize right now, rather than
     the Build-menu toggle? True whenever ANYTHING is selected: with a
     selection the bar shows the selection's panel — never the build menu —
     so the tab can only mean "tuck this panel away / bring it back". (It
     used to exempt villagers "because they build", but a selected villager's
     Build lives on their own panel button; the tab flipping menuCollapsed
     instead just relabeled itself "🔨 Build" over a panel it would restore —
     a label that lied, reported from a playtest as confusing.) */
  panelMinMode() { return !!this.sel; },
  /* THE ONE LABEL AUTHORITY (called on select, renderPanel, deselect, and
     after any minimize — setMenuCollapsed defers here too, so no second
     writer can disagree). A CLOSED state names what tapping brings back (the
     BUILD button / "▴ Panel"); an OPEN state says what tapping does (the
     build panel's ✕, "Close the build menu"; a selection's "▾ Hide") — the
     bare ▾ read as decoration, not a control, in the same playtest that
     found the six-button war party filling the screen. And the bar's whole
     STATE rides the same writer (build 214): #bottombar's data-bm is what
     the stylesheet draws — closed (the BUILD button standing on the map),
     open (the framed build panel, its banner and ✕), panel and panelmin —
     so the label and the picture can never disagree. */
  syncBottomToggle() {
    const t = document.getElementById('bmToggle');
    if (!t) return;
    const bar = document.getElementById('bottombar');
    const mode = this.panelMinMode() ? (this.panelHidden ? 'panelmin' : 'panel') : (this.menuCollapsed ? 'closed' : 'open');
    if (bar && bar.dataset.bm !== mode) bar.dataset.bm = mode;
    if (t.dataset.mode === mode) return;
    t.dataset.mode = mode;
    if (mode === 'closed') {
      // one cohesive medallion, BUILD on its own plaque (index.html, build 217)
      t.innerHTML = `<img class="bmMed" src="${this.HUD_ART}build-medal.png?v=2" alt="" draggable="false"><span class="bmTx">Build</span>`;   // the word is the picture's; the text is for a reader
      t.setAttribute('aria-label', 'Build'); t.title = 'Build (B)';
    } else if (mode === 'open') {
      t.textContent = '✕';
      t.setAttribute('aria-label', 'Close the build menu'); t.title = 'Close (B)';
    } else {
      t.textContent = mode === 'panelmin' ? '▴ Panel' : '▾ Hide';   // one panel minimize/restore
      t.setAttribute('aria-label', mode === 'panelmin' ? 'Show the panel' : 'Hide the panel'); t.title = '';
    }
  },
  HUD_ART: 'assets/ui/hud/',
  // minimize/restore the selection panel for a non-villager (keeps the selection
  // live so the unit still answers taps on the open board below)
  togglePanelMin() {
    this.panelHidden = !this.panelHidden;
    document.getElementById('panel').classList.toggle('show', !this.panelHidden);
    document.getElementById('buildmenu').style.display = 'none';
    this.syncBottomToggle();
  },

  // a worker sent off on a job — a villager to gather/build/station, a sapper
  // to dig/clear/mound/bridge — needs no further orders right away — drop the
  // selection and tuck the menu away so the board is clear for the next pick
  dispatchedWorker() {
    this.deselect();
    this.setMenuCollapsed(true, true);
  },
  /* SENT UP A TOWER IS SENT (build 150 — operator: "When an archer goes up
     a tower deselect them (after sending an archer up a tower I click
     something else and then my archer comes down again, it's a bit
     annoying)"). The bows on their way up leave the selection the moment
     the order lands, the way a dispatched worker does; whoever stays below
     (the tower was full, or a blade of the same party) stays in hand. */
  shedClimbers() {
    if (!this.sel) return;
    const ids = this.sel.type === 'group' ? this.sel.ids : this.sel.type === 'unit' ? [this.sel.id] : [];
    const left = ids.filter(id => { const u = Units.get(id); return u && !this.sentUp(u); });
    if (left.length === ids.length) return;
    if (!left.length) { this.dispatchedWorker(); return; }
    // no second 'select' chime: nothing new was taken in hand
    this.sel = left.length === 1 ? { type: 'unit', id: left[0] } : { type: 'group', ids: left };
    this.confirmDemolish = 0; this.confirmCancel = 0; this.tacticsOpen = false;
    this.renderPanel();
  },

  /* WHAT THE PLAYER'S PEOPLE ARE DOING, as references — the order a tap or a
     drag could give each of them (task, path, mark, doctrine, stance), read
     before and after a gesture: one that changed means the gesture was an
     ORDER (G.noteAct), never a mere selection or a pan. Taps are rare, so
     the O(units) read costs nothing; null outside a live run. */
  _orderSnap() {
    if (typeof S === 'undefined' || !S || !S.units || S.over || (window.Screens && Screens._demo)) return null;
    const a = [S.units.length];
    for (const u of S.units) if (u.owner === 'P') a.push(u, u.task, u.path, u.tUnit, u.tBld, u.tBridge, u.strat, u.defend);
    return a;
  },
  _orderMoved(a) {
    const b = this._orderSnap();
    if (!b || b.length !== a.length) return !!b;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true;
    return false;
  },
  // did the gesture change a VILLAGER's order? (the first-minute 'villager' step)
  _villagerMoved(a) {
    const b = this._orderSnap();
    if (!b || b.length !== a.length) return false;
    for (let i = 1; i + 7 < a.length; i += 8) {
      if (!a[i] || a[i].kind !== 'villager') continue;
      for (let k = 1; k < 8; k++) if (a[i + k] !== b[i + k]) return true;
    }
    return false;
  },
  // panel buttons that only turn the page — never an order (UI.init's listener)
  VIEW_ACTS: { tradeneed: 1, tradeback: 1, gtactics: 1, gobuild: 1, ggobuild: 1, gbuild: 1, garmysave: 1, garmyremove: 1, armyremove: 1 },

  // the − / ℹ️ button on unit panels: tuck the how-to text away (or bring it
  // back), and remember the choice on this device across games
  toggleUnitHelp() {
    this.helpHidden = !this.helpHidden;
    try { localStorage.setItem('neo-unit-help', this.helpHidden ? '1' : '0'); } catch (e) {}
    this.renderPanel();
  },

  setMenuCollapsed(v, keepPlacing) {
    this.menuCollapsed = v;
    if (this.sel) {
      // the ▾ tucks the selection panel away but KEEPS the selection — the
      // villager/soldier still answers taps on the open ground below
      this.panelHidden = v;
      document.getElementById('panel').classList.toggle('show', !v);
      document.getElementById('buildmenu').style.display = 'none';
    } else {
      document.getElementById('buildmenu').style.display = v ? 'none' : 'flex';
    }
    this.syncBottomToggle();   // the label has ONE writer — and it reads panelHidden, set above
    if (v && !keepPlacing && this.placing) this.exitPlacement();
    // opening the build menu: capture its bar height so the camera reserves that
    // much clear space at the bottom (see R.clampCam), then re-clamp to apply it
    if (window.R) {
      const bar = document.getElementById('bottombar');
      if (!v && !this.sel && bar && document.getElementById('buildmenu').style.display !== 'none' && bar.offsetHeight > 40)
        R.bottomReserve = bar.offsetHeight;
      if (R.clampCam) R.clampCam();
    }
  },
  /* A RINGED BUILD CARD IS BROUGHT INTO THE MENU'S VIEW — and the job is done
     only once the card is SEEN there (build 182; the journey's rule,
     Prologue._cardInView).
     It was one shot "however it lands", and on a busy phone it landed on a
     menu still being laid out (nothing to scroll yet), or its smooth scroll
     was undone when the menu was rebuilt for the very card it had unlocked —
     and the ring stood past the screen's edge, where no tap could reach it
     (found by tests/prologue.mjs under a slowed CPU: game 3's barracks card
     ringed at x 399 on a 390px phone). Now: centred the first time it is
     ringed, as ever; then, a beat apart (a smooth scroll in flight is left to
     land), asked again while the card is not yet whole inside the menu and
     the screen, CARD_TRIES times at most; once seen whole, the menu is the
     player's again and a scroll of theirs is never fought. `st` is the
     caller's own {sel, at, tries, seen}; the caller re-arms it by clearing
     `st.sel` when its ring leaves the menu. */
  CARD_RETRY_MS: 900, CARD_TRIES: 3,
  cardIntoView(sel, st) {
    const now = performance.now(), fresh = st.sel !== sel;
    if (!fresh && (st.seen || st.tries >= this.CARD_TRIES || now - st.at < this.CARD_RETRY_MS)) return;
    const btn = document.querySelector(sel), wrap = document.getElementById('buildmenu');
    if (!btn || !wrap || btn.offsetParent === null || wrap.offsetParent === null) return;
    if (fresh) { st.sel = sel; st.tries = 0; st.seen = false; }
    st.at = now;
    const wr = wrap.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const whole = br.left >= Math.max(0, wr.left) - 1 && br.right <= Math.min(window.innerWidth, wr.right) + 1;
    if (!fresh && whole) { st.seen = true; return; }
    st.tries++;
    if (wrap.scrollWidth <= wrap.clientWidth + 1) return;              // nothing to scroll (yet)
    const left = Math.max(0, Math.min(wrap.scrollWidth - wrap.clientWidth, wrap.scrollLeft + (br.left + br.width / 2) - (wr.left + wr.width / 2)));
    if (Math.abs(left - wrap.scrollLeft) < 2) return;
    try { wrap.scrollTo({ left, behavior: 'smooth' }); } catch (e) { wrap.scrollLeft = left; }   // older engines: no options object
  },
  setMiniCollapsed(v) {
    this.miniCollapsed = v;
    if (!v && R._miniStale && typeof S !== 'undefined' && S && S.map) R.drawMini();   // folded, it was not kept painted (R.draw)
    document.getElementById('miniWrap').style.display = v ? 'none' : '';
    // the ▴ under the open map folds it; folded, the top bar's map button is
    // the way back, and nothing floats over the world
    document.getElementById('miniToggle').style.display = v ? 'none' : '';
    const mb = document.getElementById('mapBtn');
    if (mb) mb.setAttribute('aria-pressed', v ? 'false' : 'true');
  },

  /* ---------------- selection panel ---------------- */
  _panelSig: '',
  /* THE PANEL SHOWS ONLY WHAT CAN ACT (tests/army-groups.mjs). A button whose
     only possible answer is "nothing to do" is clutter, not control — the
     playtest that asked for this had a war party's six buttons plus the open
     map covering two thirds of the board. So Halt/Stop render only while
     unitBusy says there is anything to stop, and this one predicate is what
     they render by. Defend is deliberately NOT "busy": Stand Down is that
     stance's own control, and Halt vanishing on a quietly-holding garrison is
     the feature. Hiding is not a silent failure (the tap contract's rule 4):
     absence of an impossible order is the panel telling the truth. */
  unitBusy(u) {
    /* A SPENT PATH IS NOT A MARCH (a reported day-145 screenshot: a sapper
       reading "Idle", standing still, wearing a Stop button). Arriving does
       not null u.path — it only runs pathI out to the end, which is exactly
       what Units.moving measures — so a raw `u.path.length` test answers YES
       for any unit that has ever walked anywhere, forever. Ask the same
       predicate the mover asks, or the panel disagrees with its own hint. */
    return !!(u.task || Units.moving(u) || u.tUnit || u.tBld ||
      u.tBridge || u.strat || u.assault || (u.jobs && u.jobs.length));
  },
  // is there anyone in reach this unit could actually band with? Same domain
  // filter the Group button's own handler uses, so the button only renders
  // when tapping it would form something instead of toasting a refusal
  // a LAND FIGHTER for grouping purposes: a soldier ashore, or a levied hand —
  // the levy bands and fights exactly as a war party does (tests/levy.mjs)
  landFighter(o) { return (Units.isMilitary(o) && !Units.isNaval(o)) || Units.isLevied(o); },
  groupmatesNear(u) {
    if (!u || u.owner !== 'P' || this.sentUp(u)) return false;   // a bow at his tower post bands with nobody
    const naval = Units.isNaval(u);
    if (!(Units.isFleetable(u) || this.landFighter(u))) return false;
    return S.units.some(o => o.owner === 'P' && o.id !== u.id && !this.sentUp(o) &&
      (naval ? Units.isFleetable(o) : this.landFighter(o)) &&
      Math.hypot(o.x - u.x, o.y - u.y) <= CFG.GROUP_R);
  },
  /* THE TACTICS EXPANDER (tests/army-strategies.mjs): the three assault
     doctrines live behind one ⚔ Tactics button, CLOSED by default — they are
     the war party panel's biggest block and the rarest-used, and a doctrine
     in force is still never invisible because the closed label carries it
     ("⚔ Tactics: Siege", lit). Transient UI state, never in a save; every
     fresh selection starts closed. */
  tacticsOpen: false,
  /* ---------------- SAVED ARMIES (tests/army-groups.mjs) ----------------
     Up to three war parties saved to numbered banners. Save from the group
     panel (auto-assigned the lowest free slot of 1-3), recall from the
     right-rail buttons under the minimap — the view jumps to the army and
     it's selected, ready for orders. Removing a banner frees its number
     without renumbering the others; a banner whose last soldier falls
     vanishes on its own (tickArmies). Armies live in S.armies (slot →
     [unit ids]) so they ride along in every save. */
  armyAlive(n) {
    const ids = (S.armies || {})[n] || [];
    return ids.filter(id => { const u = Units.get(id); return u && u.hp > 0 && u.owner === 'P'; });
  },
  pruneArmies() {
    if (!S || !S.armies) return false;
    let changed = false;
    for (const n of [1, 2, 3]) {
      if (!S.armies[n]) continue;
      const alive = this.armyAlive(n);
      if (alive.length !== S.armies[n].length) {
        changed = true;
        if (alive.length) S.armies[n] = alive; else delete S.armies[n];
      }
    }
    if (changed) this.renderArmyBar();
    return changed;
  },
  // which saved army IS this selection? (set equality against the living roster)
  armyOf(ids) {
    if (!S.armies || !ids || !ids.length) return 0;
    const set = new Set(ids);
    for (const n of [1, 2, 3]) {
      const a = this.armyAlive(n);
      if (a.length && a.length === set.size && a.every(id => set.has(id))) return n;
    }
    return 0;
  },
  nextArmySlot() {
    for (const n of [1, 2, 3]) if (!this.armyAlive(n).length) return n;
    return 0;
  },
  /* Is this ONE soldier the whole of a saved army? An army worn down to its
     last man selects as a single unit (renderPanel collapses a one-member
     group), so the unit panel has to be able to free the banner too — see the
     Remove button there. Deliberately NOT "is a member of": disbanding a
     five-strong army from one man's panel would be a surprise. */
  armyOfUnit(u) {
    if (!u || !S.armies) return 0;
    for (const n of [1, 2, 3]) {
      const a = this.armyAlive(n);
      if (a.length === 1 && a[0] === u.id) return n;
    }
    return 0;
  },
  saveArmy(ids) {
    this.pruneArmies();
    const live = (ids || []).filter(id => Units.get(id));
    if (!live.length) return 0;
    const n = this.nextArmySlot();
    if (!n) { this.toast('All three banners are taken — remove one first', true); return 0; }
    S.armies = S.armies || {};
    // one banner per soldier — units joining a new army leave their old one
    for (const m of [1, 2, 3]) if (m !== n && S.armies[m]) {
      S.armies[m] = S.armies[m].filter(id => !live.includes(id));
      if (!S.armies[m].length) delete S.armies[m];
    }
    S.armies[n] = live.slice();
    this.toast(`🪖 Army ${n} mustered — tap its banner to return to it`, 'note');
    this.renderArmyBar(); this.renderPanel();
    return n;
  },
  removeArmy(n) {
    if (S.armies && S.armies[n]) {
      delete S.armies[n];
      this.toast(`Army ${n} disbanded — its soldiers keep their posts`);
    }
    this.renderArmyBar(); this.renderPanel();
  },
  // banner tapped: jump the view to the army and select it, ready for orders
  selectArmy(n) {
    this.pruneArmies();
    const alive = this.armyAlive(n);
    if (!alive.length) { this.renderArmyBar(); return; }
    S.armies[n] = alive;
    /* Only HAUL THE CAMERA when the army is nowhere to be seen. If any of them
       is on screen — even half off the edge — the view stays put: yanking it
       to re-centre on soldiers the player is already looking at loses their
       place for nothing (tests/army-groups.mjs). */
    let cx = 0, cy = 0, seen = false;
    for (const id of alive) {
      const u = Units.get(id);
      cx += u.x; cy += u.y;
      if (R.onScreen(u.x, u.y)) seen = true;
    }
    if (!seen) R.centerOn(cx / alive.length, cy / alive.length);
    /* …but a bow at his tower post stays at it (build 150): the banner takes
       the rest of the army in hand, so its next order never calls him down.
       He stays on the roster; an army that is all up on the towers says so. */
    const ground = alive.filter(id => !this.sentUp(Units.get(id)));
    if (!ground.length) {
      this.deselect();
      this.toast(`Army ${n} is up on the towers — tap an archer there to give him an order`, 'note');
      return;
    }
    this.sel = { type: 'group', ids: ground };
    if (typeof Sound !== 'undefined' && Sound.ui) Sound.ui('select');
    this.builderFor = null; this.builderIds = null; this.confirmDemolish = 0; this.confirmCancel = 0; this.terraMode = null; this.panelHidden = false; this.tacticsOpen = false;
    this.renderPanel();
  },
  // a banner flies the ship when MOST of its roster floats — one scout tagging
  // along with a fleet should not turn it back into an army
  armyIsNaval(n) {
    const alive = this.armyAlive(n);
    if (!alive.length) return false;
    let sea = 0;
    for (const id of alive) { const u = Units.get(id); if (u && Units.isNaval(u)) sea++; }
    return sea * 2 > alive.length;
  },
  /* WHAT THE ARMY MOSTLY IS (build 214): a fleet a ship, else the larger of
     its riders (the stable's own line), its bows (a range of their own, never
     an engine) and everyone else on foot — the banner wears that one's
     drawn picture (assets/ui/hud/army-*.png). A tie goes to the foot. */
  armyKind(n) {
    if (this.armyIsNaval(n)) return 'ship';
    const horse = (CFG.BUILDINGS.stable && CFG.BUILDINGS.stable.train) || {};
    let foot = 0, bow = 0, rider = 0;
    for (const id of this.armyAlive(n)) {
      const u = Units.get(id); if (!u) continue;
      if (horse[u.kind]) rider++;
      else if (CFG.UNITS[u.kind].rng && !Units.isSiege(u) && u.kind !== 'ballista') bow++;
      else foot++;
    }
    return rider > foot && rider >= bow ? 'horse' : bow > foot && bow > rider ? 'bow' : 'foot';
  },
  armyIcon(n) {
    return `<img class="aic" src="${this.HUD_ART}army-${this.armyKind(n)}.png?v=1" alt="" draggable="false">`;
  },
  renderArmyBar() {
    const bar = document.getElementById('armyBar');
    if (!bar) return;
    bar.innerHTML = '';
    if (!window.S || !S.armies) return;
    for (const n of [1, 2, 3]) {
      if (!this.armyAlive(n).length) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'iconbtn';
      btn.dataset.army = n;
      const name = this.armyIsNaval(n) ? `Fleet ${n}` : `Army ${n}`;
      btn.title = name;
      btn.setAttribute('aria-label', name);
      btn.innerHTML = this.armyIcon(n) + `<b class="armyN">${n}</b>`;
      btn.addEventListener('click', (e) => { e.stopPropagation(); this.selectArmy(n); });
      bar.appendChild(btn);
    }
  },
  /* THE RIVAL-WONDER COUNTDOWN (tests/calm-peace.mjs). The moment the enemy
     monument's ground is broken it is revealed on the map (Bld.place →
     _revealCampToFoe) and logged at every difficulty — this is the standing
     half of that warning: a pinned banner with the days of work left on the
     works, held until the monument finishes (the run ends) or its site is
     destroyed. Reads S.buildings fresh each beat, so it survives save/load
     with no bookkeeping of its own.
     FEW WORDS, AND IT FITS (operator: "the wonder banner is cut off… Less
     words, make sure it fits in screen"): it was a sentence set centred and
     unwrapped, wider than a phone, so both ends ran off the glass and it sat
     on the toasts. It is the HEAD of the toast column now — under the top
     bar, clear of the minimap, wrapping rather than running off — and the
     toasts step down below it (--ww-h, read by index.html's #toasts). */
  tickWonderWarn() {
    const el = document.getElementById('wonderWarn');
    if (!el || !window.S || !S.buildings) return;
    const w = S.buildings.find(b => b.owner === 'A' && b.key === 'wonder' && b.construction > 0);
    if (w) {
      const days = Math.max(1, Math.ceil(w.construction));
      const txt = '🏛️ Rival\'s Wonder: ' + days + ' day' + (days === 1 ? '' : 's') + ' left';
      if (el.textContent !== txt) el.textContent = txt;
      if (el.style.display !== 'block') el.style.display = 'block';
    } else if (el.style.display !== 'none') el.style.display = 'none';
    const h = w && el.offsetHeight ? el.offsetHeight + 4 : 0;   // 4: the toasts' own gap
    if (h !== this._wwH) { this._wwH = h; document.body.style.setProperty('--ww-h', h + 'px'); }
  },

  // ~1s heartbeat from init(): fallen soldiers leave their banner, an army
  // wiped out takes its button with it — and a new/loaded game re-syncs
  tickArmies() {
    if (!window.S || !S.units) return;
    this.pruneArmies();
    const sig = S.armies ? [1, 2, 3].map(n => (S.armies[n] || []).length + (this.armyAlive(n).length ? this.armyKind(n) : '')).join(',') : '';
    if (sig !== this._armySig) { this._armySig = sig; this.renderArmyBar(); }
  },

  /* the live work line (Units.workReport): an icon, what the unit is doing,
     and — when the job actually pays — what it is worth per day, coloured by
     the resource so a glance is enough. Rates are the real applied numbers,
     so a Lumber Camp that has been upgraded visibly nets more. */
  RES_TINT: { food: '#d8e8b0', wood: '#c9a24a', stone: '#b8b8b0', gold: '#e8c15a' },
  workLine(u) {
    const w = Units.workReport(u);
    if (!w) return '';
    const esc = (s) => String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
    let extra = '';
    if (w.rate) {
      const n = w.rate.n >= 10 ? Math.round(w.rate.n) : Math.round(w.rate.n * 10) / 10;
      extra = ` <b style="color:${this.RES_TINT[w.rate.res] || '#e8d9b0'}">+${n} ${w.rate.res}/day</b>`;
    } else if (w.left != null) {
      extra = ` <b>${this.daysLeft(w.left)}d left</b>`;
    } else if (w.pct != null) {
      extra = ` <b>${w.pct}%</b>`;
    }
    return `${w.icon} ${esc(w.what)}${extra}`;
  },

  // what BACK TO WORK is actually offering — one writer, so the rendered
  // button and the in-place refresh can never disagree
  hornBackLine() {
    const posts = Units.hornPosts('P');
    return posts ? posts + ' to their posts' : S.garrison.length + ' sheltered — send them out';
  },
  /* THE WONDER'S WORK IS SHARED, SAID ON ITS PANEL (Bld.sharedDays): what the
     hands on it make of the days, or what ten would where one is at it or none
     (its Send builder stays, to add them one tap at a time). Every other work
     is a few days at most and says its days alone. */
  shareWord(b) {
    if (b.key !== 'wonder' || b.owner !== 'P') return '';
    const n = Bld.buildersOn(b), days = k => { const v = Math.ceil(Bld.sharedDays(b, k)); return v + (v === 1 ? ' day' : ' days'); };
    if (n > 1) return `, shared by ${n} builders: about ${days(n)}`;
    return `. Builders share it: ten finish it in ${days(10)}`;
  },
  // works nobody is on: waiting in the builder queue, or for a tap (Bld.queued)
  waitWord(b) { return Bld.hasWorker(b) ? '' : Bld.queued(b) ? ' (queued for a builder)' : ' (awaiting builder)'; },
  panelSig() {
    if (!this.sel) return '';
    if (this.sel.type === 'relic') { const r = window.Relics && Relics.at ? Relics.at(this.sel.id) : S.relic; return 'relic' + this.sel.id + ((r && r.found) || 0); }
    if (this.sel.type === 'bld') {
      const b = Bld.get(this.sel.id);
      if (!b) return 'gone';
      const d = Bld.def(b.key);
      // NOTE: queue length, per-unit affordability, garrison and villager
      // counts are deliberately NOT in the signature — refreshPanel updates
      // those in place so the layout doesn't jump every time you queue a unit
      let sig = ['b', b.id, b.level, b.construction > 0, b.upgrading > 0,
        !!Bld.cancelWork(b), this.confirmCancel === b.id,
        b.level < 3 && Bld.canUpgrade(b).ok, b.hp < b.maxhp, Bld.hasWorker(b), Bld.queued(b), this.upgradeShortSig(b),
        d.needsWorker ? Bld.workersAssigned(b) + '/' + Bld.workersActive(b) : '-',
        !!b.rally, this.confirmDemolish === b.id,
        // the gate lever reads the OPPOSITE of the door's state, so the
        // label has to flip the moment the order lands (tests/drawbridge.mjs)
        Bld.canGateToggle(b) ? (b.raised ? 'up' : 'down') + (Bld.gateLeaves(b) ? 'L' : '') : '-',
        // the homestead line comes and goes without a tap — a razed partner
        // must take the gold text with it (tests/homestead.mjs)
        Bld.isHomestead(b) ? 'hs' : '-',
        // …and so does a road's (a road laid, built over or dug away) — the
        // trading post's day counts and the gold line follow it (Bld.roadBoost)
        Bld.roadBoost(b) || '-',
        // the lookout's count moves without a tap (a bow climbs, falls)
        b.key === 'tower' && window.Lookout ? Lookout.crew(b).length : '-'].join('|');
      if (b.key === 'tc') {
        // visibility bits: pointless buttons unrender the moment they empty
        const vills = S.units.some(u => u.owner === 'P' && Units.isVillager(u));
        const idle = S.units.some(u => u.owner === 'P' && Units.isVillager(u) && !Units.isLevied(u) && !u.task && !u.tUnit);
        // the upgrade button's reason counts the town up ("have 2 of 3") — that
        // number changes without `ok` flipping, so it has to be in the signature
        sig += '|' + Bld.tcSupport(b) + '|' + (S.wallLevel || 1) + '|' + Bld.forts().length +
               '|' + vills + '|' + (S.garrison.length > 0) +
               '|' + (Units.hornPending('P') > 0) + '|' + idle +
               '|' + (S.levy ? 'L' : '-') +   // the levy lever flips label + villager panels
               '|' + (this.townThreat(b) ? 'T' : '-') +   // the horn and the levy come and go with a threat
               '|' + (b.wallUp > 0 ? 'w' + b.wallUpTarget + (this.confirmCancel === 'walls' ? '!' : '') : '-');
      }
      // Trading Post: caravan out/in flips the whole panel; per-good affordability
      // greys the buttons. (The countdown itself ticks in place via refreshPanel.)
      if (b.key === 'trade')
        sig += '|' + (b.caravan ? 'car'
          : (this.tradeNeed || '?') + CFG.TRADE.goods.map(r =>
              Bld.canTrade(b, this.tradeNeed || 'gold', r).ok ? '1' : '0').join(''));
      return sig;
    }
    if (this.sel.type === 'group') {
      const mem = this.sel.ids.map(id => Units.get(id)).filter(Boolean);
      if (!mem.length) return 'gone';
      // Defend eligibility moves with the party's feet — the button must
      // appear/vanish as they march in and out of the defended ground
      const defEl = mem.filter(o => Units.canDefend(o) && !this.onTower(o) && (o.defend || Units.inDefendBounds(o))).length;
      const land = mem.filter(o => (Units.canDefend(o) && !Units.isNaval(o)) || Units.isLevied(o));
      const gStrat = land.length && land.every(o => o.strat === land[0].strat) ? (land[0].strat || '-') : 'mix';
      // Halt renders only while there is anything to halt; Siege only while
      // the party could lay one; Unload-all only while anyone is aboard —
      // all three move without a tap, so all three live in the signature
      const busy = mem.some(o => this.unitBusy(o));
      const siegeable = land.length > 0 && Units.siegeArtillery(land).length > 0;
      const aboard = mem.reduce((n, o) => n + (Units.isTransport(o) && o.cargo ? o.cargo.length : 0), 0);
      // the party (a war party, or villagers, sappers, boats in hand) picks the panel
      return 'g|' + this.groupClass(this.sel.ids) + '|' + mem.length + '|' + (defEl > 0) + '|' + mem.every(o => !Units.canDefend(o) || !o.defend) + '|' + gStrat +
        '|' + busy + '|' + siegeable + '|' + (aboard > 0) + '|' + this.healSig(this.sel.ids);
    }
    if (this.sel.type === 'ground') {
      const gu = Bld.groundUse(this.sel.x, this.sel.y);
      if (!gu && this.wildGround(this.sel.x, this.sel.y)) return ['wg', this.sel.x, this.sel.y].join('|');
      if (!gu || Bld.at(this.sel.x, this.sel.y)) return 'gone';
      const off = this.groundOffer(gu.key, this.sel.x, this.sel.y);
      return ['gr', this.sel.x, this.sel.y, gu.key, gu.t, off.ok, off.ok ? off.afford + Bld.costStr(off.cost) : off.why].join('|');
    }
    if (this.sel.type === 'bridge') {
      const br = Bld.bridgeAt(this.sel.x, this.sel.y);
      if (!br) return 'gone';
      // the works' countdown is IN the signature (to a tenth of a day), so the
      // "N days left / no sapper on site" line actually ticks
      const wk = br.upgrading > 0 ? br.upgrading.toFixed(1) + ':' +
        S.units.filter(u2 => u2.owner === 'P' && u2.task && u2.task.type === 'terraform' &&
          u2.task.job === 'bridgeup' && u2.task.x === br.x && u2.task.y === br.y).length : '';
      return ['br', br.owner, br.level, br.hp < br.maxhp, Bld.canUpgradeBridge(br), wk, this.confirmDemolish === 'bridge', Bld.bridgeUp(br), !!Bld.bridgeGate(br),
        this.confirmCancel === 'bridge'].join('|');
    }
    const u = Units.get(this.sel.id);
    if (!u) return 'gone';
    let stack = 0;
    if (u.owner !== 'P' && !Units.isPassive(u))
      stack = S.units.filter(o => o.owner !== 'P' && !Units.isPassive(o) &&
        (o.x | 0) === (u.x | 0) && (o.y | 0) === (u.y | 0)).length;
    const sig = ['u', u.id, u.hp < u.maxhp, stack, u.cargo ? u.cargo.length : 0,
      !!CFG.HEAL_FOOD[u.kind] && !u.spectral && S.res.food >= this.healCost(u), Bld.inHealZone(u), this.healThrottled(u),
      this.defendOffered(u),   // Defend button follows the bounds (and never rides a tower)
      u.owner === 'P' && !Units.isVillager(u) && this.unitBusy(u),   // Stop renders only while there is anything to stop
      this.groupmatesNear(u),                // …and Group only while there is anyone to band with
      Units.isLevied(u),                     // under arms: Build hides, the hint changes
      this.armyOfUnit(u),   // …and Remove Army appears the moment this one is the last of it
      u.perch ? 'P' : u.climb ? 'C' : '-',   // up a tower, on its stairs, or on the ground (js/lookout.js)
      u.kind, (c => c ? c.code : '-')(Units.rankCheck ? Units.rankCheck(u) : null),   // the rank button greys and lights without a tap
      Units.isVeteran(u)];   // a veteran's name, stats and pip
    // the works this builder is on: the Cancel button rides its id, so it
    // appears, arms and disappears with the site itself
    const cw = this.villagerBuildSite(u);
    sig.push(cw ? 'c' + cw.id + ':' + Bld.cancelWork(cw) + ':' + (this.confirmCancel === cw.id) : 'c0');
    // villager resource-station upgrade state (level, phase, affordability) — the
    // continuously-shrinking day count is NOT here; refreshPanel ticks it in place
    const wb = this.villagerResBld(u);
    if (wb) sig.push('r' + wb.id + ':' + wb.level + ':' +
      (wb.upgrading > 0 ? 'up' + (this.confirmCancel === wb.id ? '!' : '') : wb.level >= 3 ? 'max' : Bld.canUpgrade(wb).ok ? 'can' : 'no'));
    return sig.join('|');
  },

  groupComposition(ids) {
    const byKind = {};
    for (const id of ids) {
      const u = Units.get(id);
      if (u) byKind[u.kind] = (byKind[u.kind] || 0) + 1;
    }
    const up = ids.filter(id => this.shootsDown(Units.get(id))).length;
    return Object.entries(byKind)
      .map(([k, n]) => `${n} ${this.plural(CFG.UNITS[k].name, n)}`).join(', ') +
      (up ? ` · <b class="hiAtk" style="color:${Combat.HIGH_COL}">${up} on high ground: +${this.highPct()}% ATK</b>` : '');
  },
  // a count reads as English (PX-56): 3 Axemen, 2 Longbowmen, 2 Wolves, 4 Deer
  plural(name, n) {
    if (n === 1) return name;
    return /man$/.test(name) ? name.slice(0, -3) + 'men' : /f$/.test(name) ? name.slice(0, -1) + 'ves'
      : /(Deer|s)$/.test(name) ? name : name + 's';
  },

  // gate price for replacing a wall section, with the wall's demolish refund credited
  gateConvertCost(b) {
    const gcost = Bld.buildSpec('gate').lv.cost;
    const refund = Bld.demolishRefund(b);
    const net = {};
    for (const k in gcost) net[k] = Math.max(0, gcost[k] - (refund[k] || 0));
    return net;
  },

  /* where a unit out of reach goes to be mended (the Heal button's place word):
     a hull to a Dock; a land unit to the hall — or "hall or camp" once a War
     Camp of its tribe stands, which mends beside it too (Bld.healZoneFor) */
  healWhere(u) {
    if (Units.isNaval(u)) return 'Dock';
    return S.buildings.some(b => b.owner === u.owner && b.key === 'warcamp' && Bld.done(b)) ? 'hall or camp' : 'Town Center';
  },
  // the Heal button's small line: the price where they can be mended (and the
  // standing it brings: Units.veteranOk), where to go when they cannot
  healSub(u) {
    if (this.healThrottled(u)) return 'Cooldown…';
    if (!Bld.inHealZone(u)) return 'near ' + this.healWhere(u);
    return Bld.costStr({ food: this.healCost(u) }) + (Units.veteranOk(u) ? ' · Veteran' : '');
  },
  // what a veteran of the field has, in the rule's own numbers (CFG.VETERAN)
  veteranLine() {
    const V = CFG.VETERAN || {}, h = Math.round((V.hp || 0) * 100), a = Math.round((V.atk || 0) * 100);
    return h === a ? `A veteran: ${h}% more health and attack, until they rise a rank.`
      : `A veteran: ${h}% more health and ${a}% more attack, until they rise a rank.`;
  },
  // a soldier mended into a veteran: said once, seen over him, heard, and popped in gold
  veteranNews(u) {
    const nm = CFG.UNITS[u.kind].name, V = CFG.VETERAN || {};
    R.float(u.x, u.y - 0.9, '⬆ Veteran', '#f0c75a');
    if (typeof Sound !== 'undefined' && Sound.ui) Sound.ui('complete');
    if (window.GoldFX && GoldFX.popUnit) GoldFX.popUnit(u, 'rank');
    const h = Math.round((V.hp || 0) * 100), a = Math.round((V.atk || 0) * 100);
    G.log(`Your ${nm} is now a Veteran ${nm}: ` + (h === a ? `+${h}% health and attack` : `+${h}% health, +${a}% attack`), 'note');
  },
  healCost(u) {
    const base = CFG.HEAL_FOOD[u.kind];
    if (!base) return 0;
    return Math.max(1, Math.ceil((1 - u.hp / u.maxhp) * base));
  },
  /* ONE HEAL, whoever asks (the unit's Heal, the party's heart, a walk home that
     arrives): the food paid, the tally the heal limit counts, the hit points, the
     float and the standing it brings (Units.makeVeteran). The caller has checked
     the zone, the limit and the price; this answers what it cost and whether he
     came back a veteran. */
  healUnit(u) {
    const cost = this.healCost(u);
    S.res.food -= cost;
    this.noteHeal(u);
    u.hp = u.maxhp;
    R.float(u.x, u.y - 0.5, '❤', '#8ae08a');
    return { cost, vet: !!Units.makeVeteran(u) };
  },
  /* THE PARTY HEALS AT ONE TAP (UI.healPlan / groupHeal / healBtn / tickHealTrips,
     tests/heal-limit.mjs §5–9 — operator, build 222: "if you have a group of
     soldiers and anyone in that group has damage, when they're within the TC
     limit, add a Heart button next to the 'i' button, when you click it, you
     heal the group. If you don't have enough to heal the group … the game
     decides what units to heal (prioritize most expensive / higher level units
     first) … Whatever we decide we need to implement for the navy too … Maybe
     we should pilot that"). The party's hurt are taken most valuable first (the
     dearest heal of their kind, CFG.HEAL_FOOD — the ranks climb it — then the
     most hurt), each one the larder can still pay for, a unit the heal limit is
     resting passed over. One standing in the healing ground (Bld.inHealZone) is
     mended now; one beyond it WALKS HOME — to the nearest ground that mends him,
     the hall, a war camp or a dock for a hull — and is mended the moment he
     stands in it, paying then (the PILOT: a heal is still earned by the walk,
     out of the fight; he stays where he was mended). The healthy hold where they
     are. Never a bow at his tower post (his post is his own), a ghost or a
     unit with nowhere to mend. */
  healPlan(ids) {
    const mem = (ids || []).map(id => Units.get(id)).filter(Boolean);
    const hurt = mem.filter(o => o.owner === 'P' && o.hp < o.maxhp && CFG.HEAL_FOOD[o.kind] && !o.spectral);
    hurt.sort((a, b) => CFG.HEAL_FOOD[b.kind] - CFG.HEAL_FOOD[a.kind] || a.hp / a.maxhp - b.hp / b.maxhp || a.id - b.id);
    const plan = { hurt: hurt.length, now: [], go: [], cost: 0, poor: 0, rest: 0, far: 0, walking: 0, cheapest: Infinity };
    let left = S.res.food;
    for (const o of hurt) {
      if (this.healThrottled(o)) { plan.rest++; continue; }
      const z = Bld.healZoneFor(o), here = !!z && Math.hypot(o.x - z.x, o.y - z.y) <= z.r;
      if (!here && o.healTrip) { plan.walking++; continue; }   // already on his way home
      if (!here && (!z || this.sentUp(o))) { plan.far++; continue; }
      const c = this.healCost(o);
      plan.cheapest = Math.min(plan.cheapest, c);
      if (c > left) { plan.poor++; continue; }
      left -= c;
      if (here) { plan.now.push(o); plan.cost += c; } else plan.go.push(o);
    }
    plan.ok = plan.now.length + plan.go.length > 0;
    return plan;
  },
  // the button's words: what a tap does, or why it can do nothing
  healPlanLine(p) {
    if (p.ok) {
      const a = [];
      if (p.now.length) a.push(`Heal ${p.now.length} for ${p.cost} food`);
      if (p.go.length) a.push(`send ${p.go.length} home to heal`);
      const s = a.join(', ');
      return s.charAt(0).toUpperCase() + s.slice(1) + (p.poor ? ` (not enough food for ${p.poor} more)` : '');
    }
    if (p.poor) return `Not enough food: ${p.cheapest} food heals one`;
    if (p.rest) return 'Healed enough — let them rest';
    if (p.walking) return p.walking === 1 ? 'Already on his way home to heal' : 'Already on their way home to heal';
    if (p.far) return `Nowhere to heal them: build a Town Center${this.sel && this.sel.ids && this.sel.ids.some(id => { const o = Units.get(id); return o && Units.isNaval(o); }) ? ' or a Dock' : ''}`;
    return 'Nobody to heal';
  },
  HEART_SVG: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M10 17.2 3.4 10.6C1.6 8.8 1.7 5.7 3.7 4.2c1.8-1.4 4.4-1 5.7.7L10 5.7l.6-.8c1.3-1.7 3.9-2.1 5.7-.7 2 1.5 2.1 4.6.3 6.4Z" fill="#2a0c08" stroke="#2a0c08" stroke-width="3" stroke-linejoin="round"/><path d="M10 17.2 3.4 10.6C1.6 8.8 1.7 5.7 3.7 4.2c1.8-1.4 4.4-1 5.7.7L10 5.7l.6-.8c1.3-1.7 3.9-2.1 5.7-.7 2 1.5 2.1 4.6.3 6.4Z" fill="#d9433a"/><path d="M5 6.2c.8-.9 2.1-1 3-.3" fill="none" stroke="#ffb3a6" stroke-width="1.5" stroke-linecap="round"/></svg>',
  // the heart in the party's header: there while anyone in hand is hurt, grey while a tap could do nothing
  healBtn(ids) {
    const p = this.healPlan(ids);
    if (!p.hurt) return '';
    const name = this.healPlanLine(p);
    return `<button class="abtn pheal${p.ok ? '' : ' cant'}" data-act="gheal" title="${name}" aria-label="${name}">${this.HEART_SVG}</button>`;
  },
  // its state for the panel's signature: none hurt, a tap that acts, or a grey one
  healSig(ids) { const p = this.healPlan(ids); return !p.hurt ? '-' : p.ok ? 'h' : 'c'; },
  groupHeal(ids) {
    const p = this.healPlan(ids);
    if (!p.ok) {
      this.toast(this.healPlanLine(p), true);
      if (p.poor && typeof Feel !== 'undefined' && Feel.short) Feel.short({ food: p.cheapest });
      return p;
    }
    const vets = [];
    for (const o of p.now) { const r = this.healUnit(o); if (r.vet) vets.push(o); }
    this.sendHome(p.go);
    this.vetsNews(vets);
    this.toast(this.healPlanLine(p));
    return p;
  },
  /* the walk home: each hurt one to a tile of the ground that mends him nearest
     his side of it, two to a tile (the ranks' own rule), his doctrine and his
     marks let go (he is leaving the fight); u.healTrip is the tile, and a move
     anywhere else lets the trip go (tickHealTrips) */
  sendHome(list) {
    const used = {};
    for (const o of list) {
      const z = Bld.healZoneFor(o); if (!z) continue;
      const dom = Units.domain(o), d = Math.hypot(o.x - z.x, o.y - z.y) || 1;
      const ax = z.x + (o.x - z.x) / d * z.r * 0.55, ay = z.y + (o.y - z.y) / d * z.r * 0.55;
      let best = null, bd = Infinity;
      const R0 = Math.ceil(z.r);
      for (let y = Math.floor(z.y) - R0; y <= Math.floor(z.y) + R0; y++)
        for (let x = Math.floor(z.x) - R0; x <= Math.floor(z.x) + R0; x++) {
          if (!MapGen.onBoard(x, y) || (used[x + ',' + y] || 0) >= 2) continue;
          if (Math.hypot(x + 0.5 - z.x, y + 0.5 - z.y) > z.r - 0.6) continue;
          if (!Path.passable(x, y, 'P', dom) || (dom !== 'water' && Bld.at(x, y))) continue;
          // a hull takes water no other holds while the healing ground has any (Units.hullOn)
          const dd = Math.hypot(x + 0.5 - ax, y + 0.5 - ay) + (dom === 'water' && (used[x + ',' + y] || Units.hullOn(x, y, o)) ? 100 : 0);
          if (dd < bd) { bd = dd; best = { x, y }; }
        }
      if (!best) continue;
      used[best.x + ',' + best.y] = (used[best.x + ',' + best.y] || 0) + 1;
      o.strat = null; o.siegePost = null;   // a Defend stance is kept: the walk home is respected, and home is the ground it holds
      Units.moveTo(o, best.x, best.y, true);   // that tile and no other: it is the one that mends him
      o.healTrip = { x: best.x, y: best.y };
    }
  },
  // the walkers home: mended the moment they stand where the land mends (paid then)
  tickHealTrips() {
    const vets = [], poor = [];
    let n = 0, food = 0;
    for (const o of S.units) {
      const t = o.healTrip;
      if (!t) continue;
      if (o.owner !== 'P' || o.hp >= o.maxhp) { o.healTrip = null; continue; }
      if (Bld.inHealZone(o)) {
        o.healTrip = null;
        if (this.healThrottled(o)) continue;
        if (S.res.food < this.healCost(o)) { poor.push(o); continue; }
        const r = this.healUnit(o); n++; food += r.cost;
        if (r.vet) vets.push(o);
        continue;
      }
      // another order, or the walk ended short of the ground: the trip is off
      if (!o.task || o.task.type !== 'move' || o.task.x !== t.x || o.task.y !== t.y) o.healTrip = null;
    }
    this.vetsNews(vets);
    if (n) G.log(n === 1 ? `A soldier home from the field is healed for ${food} food` : `${n} home from the field are healed for ${food} food`, 'note');
    if (poor.length) G.log(`Home to heal, but not enough food for ${poor.length === 1 ? 'one' : poor.length}`, true);
  },
  // the veterans a heal made: each one seen and popped, the news said once
  vetsNews(list) {
    if (!list.length) return;
    if (list.length === 1) { this.veteranNews(list[0]); return; }
    for (const o of list) {
      R.float(o.x, o.y - 0.9, '⬆ Veteran', '#f0c75a');
      if (window.GoldFX && GoldFX.popUnit) GoldFX.popUnit(o, 'rank');
    }
    if (typeof Sound !== 'undefined' && Sound.ui) Sound.ui('complete');
    G.log(`${list.length} soldiers are now Veterans: ` + this.veteranLine().replace(/^A veteran: /, '').replace(/\.$/, ''), 'note');
  },
  /* HEAL LIMIT — at most CFG.HEAL_LIMIT_N heals per unit inside any real
     HEAL_LIMIT_MS window, so a unit standing in the TC ring can't just be
     topped off between every blow of a live fight and outlast an attacker for
     free. Tracked in real wall-clock time (performance.now()) because the
     exploit IS real-time click-spamming during a fight, not anything tied to
     the in-game calendar — and kept UI-local, never on the unit/S itself, so
     it never touches the save file (a stray old timestamp surviving a
     load would be meaningless — real time from a past browser session).
     Cleared on every new game / load (G.newGame, G.loadJSON) so a fresh
     game's low unit ids can never inherit a stale cooldown from the last one. */
  /* THE HALL'S EMERGENCY CALLS COME OUT WHEN THERE IS AN EMERGENCY
     (tests/levy.mjs §8, operator 2026-10-29: "the Town Center has so many
     buttons that it can be confusing… 'Sound the Horn' and 'Raise the levy'
     [should] disappear unless either a player unit or building is being
     attacked, OR an enemy is within 150% of the town center circle"). The
     circle is the hall's own ground, the healing ring (Bld.tcRadius); the
     enemy is one the PLAYER CAN SEE (a hidden band must not light the panel —
     that would be the fog telling tales), asked through the hostility funnel
     (so a truce's rival is no enemy, and grazing deer never are). A blow on
     anything of ours stamps it too (noteStruck, from Units.damage and
     Combat.hitBuilding). Either way it HOLDS for THREAT_HOLD_MS of real time:
     a wolf pacing the edge of the ring must not make the buttons blink in and
     out under the player's thumb. Real time and UI-local, like the heal log —
     never on S, never in a save, cleared on a new world. */
  THREAT_HOLD_MS: 12000,
  _threatAt: -1e9,
  _threatC: null,
  noteStruck() { this._threatAt = performance.now(); this._threatC = null; },
  townThreat(tc) {
    const now = performance.now();
    const c = this._threatC;
    if (c && c.tc === tc && now - c.at < 400) return c.v;
    if (tc) {
      const r = 1.5 * Bld.tcRadius(tc), cx = Bld.cx(tc), cy = Bld.cy(tc), me = { owner: tc.owner };
      for (const o of S.units) {
        if (o.owner === tc.owner || Units.isPassive(o) || !Combat.hostileUnits(me, o)) continue;
        if (Math.hypot(o.x - cx, o.y - cy) > r) continue;
        if (!G.visibleAt(Math.floor(o.x), Math.floor(o.y))) continue;
        this._threatAt = now;
        break;
      }
    }
    const v = now - this._threatAt < this.THREAT_HOLD_MS;
    this._threatC = { tc, at: now, v };
    return v;
  },
  _healLog: {},
  healLog(u) {
    const log = (this._healLog[u.id] || []).filter(t => performance.now() - t < CFG.HEAL_LIMIT_MS);
    this._healLog[u.id] = log;
    return log;
  },
  healThrottled(u) { return this.healLog(u).length >= CFG.HEAL_LIMIT_N; },
  noteHeal(u) { this.healLog(u).push(performance.now()); },
  // the OWN resource-station a villager is stationed at (or building an upgrade
  // for) — so its Upgrade control can live on the villager's own panel
  villagerResBld(u) {
    if (!u || u.owner !== 'P' || !Units.isVillager(u) || !u.task) return null;
    if (u.task.type !== 'work' && u.task.type !== 'build') return null;
    const b = Bld.get(u.task.id);
    return (b && b.owner === 'P' && Bld.def(b.key).needsWorker && !b.construction) ? b : null;
  },
  /* THE WORKS THIS VILLAGER IS ON, if there are any to call off — a site
     being raised or an upgrade being built. Walking there counts: the task is
     set the moment the builder is sent, which is exactly the state a player
     changes their mind in. */
  villagerBuildSite(u) {
    if (!u || u.owner !== 'P' || !u.task || u.task.type !== 'build') return null;
    const b = Bld.get(u.task.id);
    return b && Bld.cancelWork(b) ? b : null;
  },
  /* ONE WRITER for the button, because the villager's panel and the
     building's own panel offer exactly the same action on exactly the same
     works, and two copies would drift. */
  /* THE RARE ACT IS A SMALL RED BUTTON BESIDE THE ✕ (operator, 2026-11-02:
     "People may want to demolish, but it won't be often… it's no longer a
     primary part of the UI"). Demolish, Banish and Scuttle — every act that
     throws something away — sit in the panel's header, an icon in a red
     plate, never in the actions grid. The first tap ARMS (UI.armConfirm) and
     the warning comes out as a full-width plank at the head of the actions,
     saying what is lost and what comes back; either the plank or the red
     button confirms. Both carry the same data-act, so every handler and
     contract finds them as before. */
  killBtn(act, armed, icon, name) {
    return `<button class="abtn pkill${armed ? ' danger armed' : ''}" data-act="${act}" title="${name}" aria-label="${name}"><span class="pki">${icon}</span></button>`;
  },
  /* A SOLDIER'S NEXT RANK, A SMALL BUTTON BESIDE THE ℹ️ (Units.rankCheck,
     tests/rank-up.mjs — operator, build 174). Two gold chevrons, a vector at
     the screen's own pixels; greyed (.cant) while the yard is short of the
     rank's level or the purse of its price, and a tap on a greyed one says
     which. Nothing for a soldier at the top of his line. */
  RANK_SVG: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 10.5 10 4l7 6.5" fill="none" stroke="#2a1a08" stroke-width="4.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M3 16.5 10 10l7 6.5" fill="none" stroke="#2a1a08" stroke-width="4.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M3 10.5 10 4l7 6.5" fill="none" stroke="#f0c75a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M3 16.5 10 10l7 6.5" fill="none" stroke="#f0c75a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  rankBtn(u) {
    const c = Units.rankCheck ? Units.rankCheck(u) : null;
    if (!c) return '';
    const name = (c.ok ? `Upgrade to ${CFG.UNITS[c.to].name} — ${Bld.costStr(c.cost)}` : c.why) +
      (Units.isVeteran(u) ? ' (a veteran starts over at the new rank)' : '');
    return `<button class="abtn prank${c.ok ? '' : ' cant'}" data-act="rankup" title="${name}" aria-label="${name}">${this.RANK_SVG}</button>`;
  },
  killPlank(act, line, small) {
    return `<button class="abtn danger wide pkillok" data-act="${act}">⚠️ ${line}${small ? `<small>${small}</small>` : ''}</button>`;
  },
  /* THE UPGRADE BUTTON BECOMES CANCEL (operator, 2026-11-04: "swap the
     button for level build and cancel upgrade. These don't need to be two
     separate buttons. After level upgrade that button becomes cancel. It
     keeps our build UI tight. Roll that out to all buildings for all
     upgrades, and builds"). Works in flight — a site, a building's upgrade,
     the masons' wall works, a span being reinforced — are ONE button in the
     slot the order came from: it says what is rising and how far it has
     got (a gold bar, the days left, ticked in place by refreshPanel through
     .cwLeft/.cwBar), and a tap calls the works off. The first tap arms
     (UI.armConfirm) and the armed button keeps its slot, saying what comes
     back — half a row like every action (TWO TO A ROW, index.html). ONE
     WRITER for every such button, so the four can never drift apart. */
  /* AN UPGRADE'S PRICE SAYS WHAT IS SHORT (build 254). A greyed Upgrade
     used to read its price and then " — Not enough resources", which wrapped
     under the price on a phone ("— Not / enough resources"). Short of goods
     alone, the price wears the build cards' own red on the goods still
     short (costHtml); any other refusal (the hall's storey, the town's
     support, busy) still says why after the price. */
  upgradePrice(up, cost) {
    if (!up.ok && up.short) return this.costHtml(cost);
    return Bld.costStr(cost) + (up.ok ? '' : ' — ' + up.why);
  },
  // which goods an upgrade is still short of — the red price follows the stores
  upgradeShortSig(b) {
    const cost = Bld.def(b.key) && Bld.upgradeCost(b);
    if (!cost || b.level >= 3) return '-';
    return Object.keys(cost).filter(k => (S.res[k] || 0) < cost[k]).join('');
  },
  /* ONE WAY TO SAY HOW LONG WORKS HAVE LEFT (build 254): the builder's work
     line rounded up to a tenth while the call-off button beside it rounded up
     to a whole day, so one panel said "1.4d left" and "2d left" for the same
     job. Every countdown asks this: a tenth of a day under ten, whole days
     past that. */
  daysLeft(n) { n = Math.max(0, +n || 0); return n >= 10 ? Math.ceil(n) : Math.ceil(n * 10) / 10; },
  worksButton(o) {
    const bar = o.frac == null ? '' :
      `<span class="cwTrack"><span class="cwBar" style="width:${Math.round(Math.max(0, Math.min(1, o.frac)) * 100)}%"></span></span>`;
    const left = o.left == null ? '' : `<span class="cwLeft">${o.left}d</span> left · `;
    return o.armed
      ? `<button class="abtn danger" data-act="${o.act}"${o.attr || ''}>⚠️ Confirm cancel<small>${o.back} back · ${o.stays}</small></button>`
      : `<button class="abtn works" data-act="${o.act}"${o.attr || ''}>🛑 ${o.label}<small>${left}all paid back</small>${bar}</button>`;
  },
  cancelWorkButton(b) {
    const kind = Bld.cancelWork(b);
    if (!kind) return '';
    const up = kind === 'upgrade';
    const rate = Units.buildRate(b);
    return this.worksButton({
      act: 'cancelbuild', attr: ` data-bid="${b.id}"`, armed: this.confirmCancel === b.id,
      label: up ? `Cancel Lv ${b.level + 1}` : 'Cancel build',
      left: this.daysLeft(up ? b.upgrading / rate : Bld.siteLeft(b)),
      // a site carries no total of its own (its build time is the level's),
      // so the bar is the upgrade's alone
      frac: up ? 1 - b.upgrading / (b.upgTotal || b.upgrading) : null,
      back: Bld.costStr(Bld.cancelRefund(b)),
      stays: up ? `stays Lv ${b.level}` : 'site cleared',
    });
  },
  // cheap periodic update: rewrite the sub-line only, rebuild DOM when structure changes
  /* THE YARD'S QUEUE LINE, AND WHAT IS WAITING ON IT (tests/train-spawn.mjs).
     ONE writer, shared by the panel render and the in-place refresh (the
     hornBackLine convention) — the two used to hold their own copy of this
     string. A unit that finished with nowhere to stand is BUILT and waiting
     at the gate, so the panel says so; it is patched in place, so the count
     falls to nothing on its own the moment the ground clears. */
  queueLine(b) {
    const held = (b.hold && b.hold.length) || 0, now = Bld.trainNow ? Bld.trainNow(b) : null;
    const nm = now && CFG.UNITS[now.unit] ? CFG.UNITS[now.unit].name : '';
    /* SOMETHING IS HAPPENING, SAID (operator, build 201: "if nobody is queued
       then maybe it's that current light gray color but if somebody is queued,
       then … say something like training in progress and have it be a gold
       color and then show it as like one of three"): an empty yard reads as it
       did; a working one names who is being trained, in gold (paintTraining) */
    const head = !now ? `Queue: ${b.queue.length}/${Bld.queueCap(b)}`
      : (now.paused ? `Training paused (${b.upgrading ? 'upgrading' : 'wall works'})` : `Training ${nm}…`) + ` ${b.queue.length}/${Bld.queueCap(b)}`;
    return head + (held ? ` — ⚠ ${held} waiting for open ground` : '');
  },
  // Keep queue status and rally controls beside the building details.
  yardTools(b) {
    let tools = `<div class="ptools"><span class="psub" id="qLine">${this.queueLine(b)}</span>`;
    if (b.key === 'tc') {
      const idle = S.units.filter(u => u.owner === 'P' && Units.isVillager(u) && !Units.isLevied(u) && !u.task && !u.tUnit).length;
      if (idle) tools += `<button class="pchip" data-act="callidle" aria-label="Call idle villagers" title="Call idle villagers">📣 <span class="idleWords">Call </span><span id="idleN">${idle}</span><span class="idleWords"> idle</span></button>`;
    }
    tools += `<button class="pchip${b.rally ? ' on' : ''}" data-act="rally" aria-label="${b.rally ? 'Move rally' : 'Set rally'}"><span class="flag" aria-hidden="true">🚩 </span><span class="rallyWords">${b.rally ? 'Move rally' : 'Set rally'}</span></button></div>`;
    return tools;
  },
  /* THE TRAIN BUTTON SHOWS ITS WORK (operator, build 201: "when you click to
     build a villager it's not always obvious that something is happening … on
     the button itself … we show the progress bar of someone being created and
     will need to carry that through to the military units as well"): every
     train button of the yard in hand — the hall, the yards, the dock, the
     sappers' camp — wears a gold rim and the count of its kind waiting in the
     queue while any are, and the one being trained a gold bar filling along
     its foot; the queue line turns gold and names him. ONE painter, asked by
     the render and by every refresh, so it moves without a relayout. */
  paintTraining(b) {
    const panel = document.getElementById('panel');
    if (!panel || !b) return;
    const now = Bld.trainNow ? Bld.trainNow(b) : null, count = {};
    for (const q of b.queue || []) count[q.unit] = (count[q.unit] || 0) + 1;
    panel.querySelectorAll('[data-act="train"]').forEach(btn => {
      const uk = btn.dataset.unit, n = count[uk] || 0, head = !!now && now.unit === uk;
      btn.classList.toggle('trn', n > 0);
      btn.classList.toggle('tpause', head && now.paused);
      const tq = btn.querySelector('.tq'), bar = btn.querySelector('.tbar');
      if (tq) { const t = n ? String(n) : ''; if (tq.textContent !== t) tq.textContent = t; }
      if (bar) {
        const w = head ? Math.round(now.frac * 1000) / 10 + '%' : '0%';
        if (bar.style.width !== w) bar.style.width = w;
        bar.parentNode.classList.toggle('on', head);
      }
    });
    const q = document.getElementById('qLine');
    if (q) { const t = this.queueLine(b); if (q.textContent !== t) q.textContent = t; q.classList.toggle('qon', !!now); }
  },
  /* a tap that queued someone flashes the button gold at once: the order is
     heard before the bar has anything to show */
  trainFlash(btn) {
    if (!btn) return;
    btn.classList.remove('tgo'); void btn.offsetWidth; btn.classList.add('tgo');
    clearTimeout(btn._tgo); btn._tgo = setTimeout(() => btn.classList.remove('tgo'), 520);
  },

  refreshPanel() {
    if (!this.sel) return;
    const sig = this.panelSig();
    if (sig === 'gone') { this.deselect(); return; }
    if (sig !== this._panelSig) { this.renderPanel(); return; }
    /* panelSub is composed as HTML (renderPanel drops it straight into the
       .psub div), so this SECOND writer has to put it back the same way —
       setting textContent here escaped the homestead's gold span and printed
       the markup at the player. Same string, same treatment, one meaning.
       Everything in it is game-generated (names from CFG, numbers we
       computed); no player text ever reaches this line. */
    const el = document.querySelector('#panel .phead .psub');
    if (el) { const sub = this.iconHtml(this.panelSub()); if (el._sub !== sub && el.innerHTML !== sub) { el._sub = sub; el.innerHTML = sub; } }
    // THE LIVE LINE: what the unit is doing and what it is netting, patched in
    // place every tick so it can change without relaying out the whole panel
    if (this.sel.type === 'unit') {
      const wk = document.getElementById('pWork');
      const wu = Units.get(this.sel.id);
      if (wk && wu && wu.owner === 'P') { const wl = this.iconHtml(this.workLine(wu)); if (wk._wl !== wl) { wk._wl = wl; wk.innerHTML = wl; } }
    }
    // the panel icon follows the art too (a PNG that decoded after the panel
    // was laid out, or the ?dev=1 preview swapping it under a live game) —
    // iconInto no-ops unless the drawable actually changed
    if (this.sel.type === 'bld') {
      const pb = Bld.get(this.sel.id), pic = document.getElementById('pIcon');
      if (pb && pic) this.iconInto(pic, this.panelIconSprite(pb));
    }
    const hc = document.getElementById('healCost');
    if (hc && this.sel.type === 'unit') {
      const u = Units.get(this.sel.id);
      // sig already covers throttled TRANSITIONS (forces the full rebuild
      // above); this patches the drifting cost number in between them, so it
      // must agree with the same throttled branch or it overwrites a settled
      // "Cooldown…" label with a stale price the button no longer honours.
      if (u) { const t = this.healSub(u); if (hc._t !== t) { hc._t = t; this.iconText(hc, t); } }
    }
    // tick every works call-off's days and bar in place (no relayout) — a
    // building's own panel and a builder's alike (worksButton, data-bid)
    document.querySelectorAll('#panel [data-act="cancelbuild"][data-bid]').forEach(btn => {
      const wb = Bld.get(+btn.dataset.bid);
      if (!wb) return;
      const up = wb.upgrading > 0, n = up ? wb.upgrading : wb.construction;
      const left = btn.querySelector('.cwLeft'), bar = btn.querySelector('.cwBar');
      if (left && n > 0) left.textContent = this.daysLeft(up ? n / Units.buildRate(wb) : Bld.siteLeft(wb)) + 'd';
      if (bar && up) bar.style.width = Math.round(Math.max(0, Math.min(1, 1 - wb.upgrading / (wb.upgTotal || wb.upgrading))) * 100) + '%';
    });
    if (this.sel.type === 'bld') {
      const b = Bld.get(this.sel.id);
      if (!b) return;
      const panel = document.getElementById('panel');
      panel.querySelectorAll('[data-act="train"]').forEach(btn =>
        btn.classList.toggle('cant', !Bld.canTrain(b, btn.dataset.unit).ok));
      this.paintTraining(b);
      const shN = document.getElementById('shelterN');
      if (shN) shN.textContent =
        S.units.filter(u => u.owner === 'P' && Units.isVillager(u)).length + ' at work — all to shelter';
      const rlN = document.getElementById('releaseN');
      if (rlN) rlN.textContent = this.hornBackLine();
      const idN = document.getElementById('idleN');
      if (idN) idN.textContent =
        S.units.filter(u => u.owner === 'P' && Units.isVillager(u) && !Units.isLevied(u) && !u.task && !u.tUnit).length;
      const lvN = document.getElementById('levyN');
      if (lvN) {
        const lv = S.units.filter(u => u.owner === 'P' && Units.isVillager(u)).length;
        lvN.textContent = `${lv} hand${lv === 1 ? ' takes' : 's take'} up arms — they eat like soldiers`;
      }
      const upw = panel.querySelector('[data-act="upwalls"]');
      if (upw) {
        const can = Bld.canUpgradeWalls(), sm = upw.querySelector('small'), h = this.iconHtml(this.upgradePrice(can, Bld.wallUpgradeCost()));
        upw.classList.toggle('cant', !can.ok);
        if (sm && sm._h !== h && sm.innerHTML !== h) { sm._h = h; sm.innerHTML = h; }   // the red follows the stores
      }
      // tick a Trading Post caravan's return countdown in place
      const carLeft = document.getElementById('carLeft');
      if (carLeft && b.caravan) {
        carLeft.textContent = Math.ceil(b.caravan.t / Bld.roadMult(b, 'trade')) + 'd';   // at the pace it is really coming home (a road to the post)
        const cb = document.getElementById('carBar');
        if (cb) cb.style.width = Math.round(Math.max(0, Math.min(1, 1 - b.caravan.t / (b.caravan.total || 1))) * 100) + '%';
      }
      // tick the wall works' countdown in place (the hall's call-off button)
      const wc = panel.querySelector('[data-act="cancelwalls"]');
      if (wc && b.wallUp > 0) {
        const left = wc.querySelector('.cwLeft'), bar = wc.querySelector('.cwBar');
        if (left) left.textContent = this.daysLeft(b.wallUp / Units.buildRate(b)) + 'd';
        if (bar) bar.style.width = Math.round(Math.max(0, Math.min(1, 1 - b.wallUp / (b.wallUpTotal || 1))) * 100) + '%';
      }
    }
  },
  panelSub() {
    if (this.sel.type === 'bld') {
      const b = Bld.get(this.sel.id);
      if (!b) return '';
      const lv = Bld.lv(b);
      /* ONE FACT, ONE PIECE (build 290 — the operator, on a level-3 hall's panel: "clean up ui
         for town center level 3 on mobile"): each is a .pf of its own, so on a phone, where a
         yard's line runs the width of the panel (index.html, .phead.yard), it breaks between
         facts and never inside one, and no line opens or ends on a dot. */
      const fact = [`HP ${Math.ceil(b.hp)}/${b.maxhp}`];
      // days at the pace the works really go (a running card's quicker hands — Units.buildRate)
      if (b.construction > 0)
        fact.push(`${this.daysLeft(b.construction / Units.buildRate(b))}d of work left${this.waitWord(b)}${this.shareWord(b)}`);
      else if (b.upgrading > 0)
        fact.push(`upgrading ${this.daysLeft(b.upgrading / Units.buildRate(b))}d left${this.waitWord(b)}`);
      else if (b.hp < b.maxhp && Bld.hasWorker(b)) fact.push('under repair');
      else if (b.hp < b.maxhp && Bld.queued(b)) fact.push('repair queued for a builder');
      if (b.owner === 'P' && !b.construction && Bld.def(b.key).needsWorker) {
        const w = Bld.workersActive(b), max = Bld.maxWorkers(b);
        fact.push(w ? `🧑‍🌾 ${w}/${max} working` : '⚠️ NO WORKER, no production');
      }
      if (b.key === 'tc' && b.owner === 'P' && S.garrison.length)
        fact.push(`🛖 ${S.garrison.length} sheltered`);
      else if (lv.out) {
        const crew = Bld.def(b.key).needsWorker ? Math.min(Bld.workersActive(b), Bld.maxWorkers(b)) : 1;
        const shown = Bld.def(b.key).needsWorker ? (crew || 1) : 1;   // preview per-worker rate when idle
        // the rate shown is the rate it is REALLY producing — the homestead's
        // share included, with the gold line below saying where it came from
        const hs = Bld.homesteadMult(b);
        // …and a running card's richer work (the Harvest Festival), the same
        // factor Bld.dailyProduction pays (refreshPanel re-writes this line every tick)
        const cm = window.Deck && Deck.mult ? Deck.mult('produce', b.owner, b) : 1;
        // …and a road's tenth beside a station (Bld.roadBoost), never on top of the bond's
        const rm = Bld.roadMult(b, 'yield');
        fact.push(Object.entries(lv.out).map(([k, v]) => `+${Math.round(v * shown * Bld.nearBonus(b) * hs * cm * rm * 10) / 10} ${k}/day`).join(', ') +
          (crew ? '' : Bld.maxWorkers(b) > 1 ? ' (per worker)' : ' (once worked)'));   // never a rate beside "no production" unexplained (build 254)
      }
      if (lv.pop) fact.push(`+${lv.pop} pop`);
      /* THE HOMESTEAD, IN GOLD (tests/homestead.mjs). Both halves say what the
         bond is worth, in the colour the game reserves for something special,
         and both lines are DERIVED — raze either building and the text is gone
         the next time the panel is written, because there is nothing stored to
         forget to clear. */
      if (Bld.isHomestead(b)) {
        // read the DERIVED figures, never CFG — the Hearthbond origin deepens
        // the bond, and the panel must say what is actually being paid
        const gain = b.key === 'farm'
          ? `+${Math.round((Bld.homesteadMult(b) - 1) * 100)}% food`
          : `+${Bld.homesteadPop(b)} villager${Bld.homesteadPop(b) > 1 ? 's' : ''}`;
        fact.push(`<b style="color:var(--gold)">🌾 Homestead ${gain}</b>`);
      }
      /* THE ROAD, IN GOLD (tests/roads.mjs §10 — operator, build 153: "in the
         instructions for the building we should have some gold text
         signifying the boost is in play"). The homestead's colour and its
         rule: derived on every write, so a road built over or dug away takes
         the line with it. The ✦ is the twinkle the road made when it arrived. */
      const road = Bld.roadLine(b);
      if (road) fact.push(`<b style="color:var(--gold)">✦ ${road}</b>`);
      if (lv.bonus) fact.push(`${lv.bonus}`);
      // the tower's lookout: who stands on the platform, or how to put them there
      if (b.key === 'tower' && b.owner === 'P' && window.Lookout && Lookout.towerLine) {
        const tl = Lookout.towerLine(b);
        if (tl) fact.push(tl);
      }
      // a tower (or a war camp) on a plateau: how far it sees, and that it shoots down
      if ((b.key === 'tower' || b.key === 'warcamp') && Bld.done(b) && typeof Tiers !== 'undefined' && Tiers.onHigh && Tiers.onHigh(b.x, b.y))
        fact.push(`<b class="hiAtk" style="color:var(--gold)">▲ High ground: sees ${b.key === 'tower' ? Tiers.HIGH_TOWER + ' tiles' : Tiers.HIGH_SIGHT + ' tile'} farther, +${this.highPct()}% damage to anyone below</b>`);
      return fact.map((t, i) => `<span class="pf">${i ? '<i> · </i>' : ''}${t}</span>`).join('');
    }
    if (this.sel.type === 'group') return this.groupClass(this.sel.ids) === 'mil'
      ? this.groupComposition(this.sel.ids) : this.partyLine(this.sel.ids);   // a party says what it is doing
    if (this.sel.type === 'bridge') { const br = Bld.bridgeAt(this.sel.x, this.sel.y); return br ? `HP ${Math.ceil(br.hp)}/${br.maxhp} · ${this.bridgeLine(br)}` : ''; }
    if (this.sel.type === 'ground') { const gu = Bld.groundUse(this.sel.x, this.sel.y), wg = !gu && this.wildGround(this.sel.x, this.sel.y); return gu ? `A ${gu.name} can stand here` : wg ? wg.sub : ''; }
    const u = Units.get(this.sel.id);
    return u ? `HP ${Math.ceil(u.hp)}/${u.maxhp} · ATK ${this.atkShown(u)}${this.highAtk(u)} · DEF ${Units.effDef(u)}` : '';
  },
  /* THE HIGH GROUND, IN THE NUMBERS (build 289 — the operator: "update the ranged units attack
     statistics in their menu when you click on them and show that they are currently getting a
     damage boost being on the plateau"): a bow, a horse archer or an engine standing on a
     plateau reads its share beside its ATK, in the red its shots fly in (Tiers.shotMult). Read
     afresh by both of the panel's writers, so it comes and goes as he walks. */
  shootsDown(u) {
    return !!(u && CFG.UNITS[u.kind] && CFG.UNITS[u.kind].rng && typeof Tiers !== 'undefined' && Tiers.onHigh && Tiers.HIGH_SHOT > 1 && Tiers.onHigh(u.x, u.y));
  },
  highPct() { return Math.round((Tiers.HIGH_SHOT - 1) * 100); },
  highAtk(u) {
    return this.shootsDown(u) ? ` <b class="hiAtk" style="color:${Combat.HIGH_COL}" title="On high ground: ${this.highPct()}% more damage to anyone below">+${this.highPct()}% high ground</b>` : '';
  },
  // the blow a unit strikes with — a bow on a tower's platform strikes harder
  // (Lookout.atkMult: CFG.LOOKOUT.atk times as hard); both of the panel's writers read this one
  atkShown(u) {
    return Math.round(Units.effAtk(u) * (u.perch && window.Lookout && Lookout.atkMult ? Lookout.atkMult(u) : 1));
  },
  renderPanel() {
    const panel = document.getElementById('panel');
    if (!this.sel) { this.deselect(); return; }
    this._panelSig = this.panelSig();
    let html = '';
    /* A RELIC'S PANEL IS FOR READING (js/relics.js) — same chrome as a
       building's, no actions at all: the name, the art, the story, and the
       line recording what was found there. Reachable any time after the
       discovery, not just at the moment of it. */
    if (this.sel.type === 'ground') {
      const { x: gx, y: gy } = this.sel, gu = Bld.groundUse(gx, gy), wg = !gu && this.wildGround(gx, gy);
      if (wg) {
        panel.innerHTML = this.iconHtml(`<div class="phead"><canvas id="pIcon"></canvas><div>
        <div class="ptitle">${wg.title}</div>
        <div class="psub">${wg.sub}</div></div>
        <button class="abtn" id="panelClose">✕</button></div>
        <div class="psub" style="padding:2px 10px 8px;line-height:1.45">${wg.was}</div>`);
        const wi = document.getElementById('pIcon'), pic = Landforms.icon(gx, gy);
        if (wi && pic) this.iconInto(wi, pic);
        const wx = document.getElementById('panelClose'); if (wx) wx.addEventListener('click', () => this.deselect());
        panel.classList.toggle('show', !this.panelHidden);
        document.getElementById('buildmenu').style.display = 'none';
        this.syncBottomToggle();
        return;
      }
      if (!gu || Bld.at(gx, gy)) { this.deselect(); return; }
      const off = this.groundOffer(gu.key, gx, gy);
      html += `<div class="phead"><canvas id="pIcon"></canvas><div>
        <div class="ptitle">${gu.title}</div>
        <div class="psub">${this.panelSub()}</div></div>
        <button class="abtn" id="panelClose">✕</button></div>`;
      html += `<div class="psub" style="padding:2px 10px 6px;line-height:1.45">${gu.was}${gu.back ? ' ' + gu.back : ''}</div>`;
      html += '<div class="pactions">';
      if (off.ok) html += `<button class="abtn ${off.afford ? '' : 'cant'}" data-act="gbuild">🔨 Build ${gu.name} here<small>${this.costHtml(off.cost)}</small></button>`;
      else html += `<span class="psub">${off.why}</span>`;
      html += '</div>';
      panel.innerHTML = this.iconHtml(html);
      const ic = document.getElementById('pIcon');
      if (ic) this.iconInto(ic, this.menuIconSprite(gu.key));
      const close = panel.querySelector('#panelClose');
      if (close) close.addEventListener('click', () => this.deselect());
      const gb = panel.querySelector('[data-act="gbuild"]');
      if (gb) gb.addEventListener('click', () => this.groundBuild(gu.key, gx, gy));
      panel.classList.toggle('show', !this.panelHidden);
      document.getElementById('buildmenu').style.display = 'none';
      this.syncBottomToggle();
      return;
    }
    if (this.sel.type === 'relic') {
      const r = Relics.at ? Relics.at(this.sel.id) : S.relic, def = r && Relics.DEFS[r.key];
      if (!r || !r.found || !def) { this.deselect(); return; }
      const size = def.tier === 'big' ? 'A great work of a vanished people' : def.tier === 'small' ? 'A small thing left by a vanished people' : 'A work of a vanished people';
      const got = r.got || ('+' + r.amount + ' ' + def.res);   // an older save's find was goods alone
      html += `<div class="phead"><canvas id="pIcon"></canvas><div>
        <div class="ptitle">${def.name}</div>
        <div class="psub">${size}</div></div>
        <button class="abtn" id="panelClose">✕</button></div>`;
      html += `<div class="psub" style="padding:4px 10px 2px;line-height:1.5">${def.flavor}</div>`;
      html += `<div class="psub" style="padding:6px 10px 8px;color:var(--gold)">Found here on day ${r.found}: ${got}.</div>`;
      panel.innerHTML = this.iconHtml(html);
      const ic = document.getElementById('pIcon');
      if (ic) this.iconInto(ic, Relics.art(r.key));
      const close = panel.querySelector('#panelClose');
      if (close) close.addEventListener('click', () => this.deselect());
      panel.classList.toggle('show', !this.panelHidden);
      document.getElementById('buildmenu').style.display = 'none';
      this.syncBottomToggle();
      return;
    }
    if (this.sel.type === 'bld') {
      const b = Bld.get(this.sel.id);
      if (!b) { this.deselect(); return; }
      const d = Bld.def(b.key);
      const sub = this.panelSub();
      // A CAMP IS SOMEBODY'S (CFG.TRIBES): the panel names the people whose
      // fire it is, so walking up to a strange camp actually tells you who
      // lives there — that is the whole point of five distinct peoples.
      const nm = b.key === 'raidercamp' && b.tribe
        ? `Camp of ${G.tribeName(b.tribe)}` : d.name;
      // the hall is never demolished; everything else of ours may be (killBtn)
      const demoOk = b.owner === 'P' && b.key !== 'tc';
      const demoArmed = demoOk && this.confirmDemolish === b.id;
      const demoBack = demoOk ? Bld.costStr(Bld.demolishRefund(b)) : '';
      const tools = b.owner === 'P' && d.train && !b.construction ? this.yardTools(b) : '';
      html += `<div class="phead${tools ? ' yard' : ''}"><canvas id="pIcon"></canvas><div class="yardInfo">
        <div class="ptitle">${b.owner === 'A' ? 'Rival ' : ''}${nm} <span style="color:var(--gold)">Lv ${b.level}</span></div>
        <div class="psub">${sub}</div></div>
        ${tools}${demoOk ? this.killBtn('demolish', demoArmed, '🔥', 'Demolish — refund ' + demoBack) : ''}<button class="abtn" id="panelClose">✕</button></div>`;
      // …and each people's one signature habit, so learning a camp's danger
      // is as simple as walking up and reading its fire (tests/tribe-traits.mjs)
      if (b.key === 'raidercamp' && b.tribe && G.tribeDef(b.tribe).trait)
        html += `<div class="psub" style="padding:2px 10px 6px">${G.tribeDef(b.tribe).trait}</div>`;
      html += '<div class="pactions">';
      if (demoArmed) html += this.killPlank('demolish', 'Confirm demolish', `get back ${demoBack}`);
      if (b.owner === 'P') {
        const worker = Bld.hasWorker(b);
        /* CALL IT OFF (tests/build-cancel.mjs). Offered on any works of your
           own that have not finished — a site nobody has reached yet is the
           very case a player wants it for. Nothing standing, nothing waiting:
           no button, so a finished building's panel stays as clean as it was.
           The call-off IS the order's own button (worksButton): a site's
           sits where the panel starts, an upgrade's in the Upgrade slot
           below — and a Send builder, when nobody is at the works, shares
           its row. */
        const works = Bld.cancelWork(b);

        /* QUEUED FOR A BUILDER (Bld.enqueue): with no idle hand, Send builder
           puts the works in the builder queue, and the button stays lit
           while they wait, saying so; a tap on it then sends an idle hand if
           one has come free, else takes the works out of the line. */
        const inQ = !worker && Bld.queued(b);
        const sendBtn = (icon, word, why) => inQ
          ? `<button class="abtn sel" data-act="sendworker">⏳ ${word} queued<small>the next free builder comes</small></button>`
          : `<button class="abtn" data-act="sendworker">${icon} ${word === 'Builder' ? 'Send builder' : word}<small>${why}</small></button>`;
        // THE WONDER KEEPS ITS SEND BUILDER (build 284): its days are shared,
        // so every idle hand is worth sending, one tap each
        const worksRow = () =>
          (!worker ? sendBtn('👷', 'Builder', 'needs an idle villager') :
            b.key === 'wonder' ? sendBtn('👷', 'Builder', 'more hands, fewer days') : '') +
          this.cancelWorkButton(b);
        if (works === 'site') html += worksRow();
        // not while the works stand: the crew is on the scaffold, and comes
        // back to the plot by itself at the finish (Bld.resumeCrew)
        if (!b.construction && !b.upgrading && d.needsWorker && Bld.workersAssigned(b) < Bld.maxWorkers(b))
          html += `<button class="abtn" data-act="staff">🧑‍🌾 Station worker<small>${Bld.workersAssigned(b)}/${Bld.maxWorkers(b)} assigned</small></button>`;
        if (!b.construction && !b.upgrading && b.hp < b.maxhp && !worker)
          html += sendBtn('🔨', 'Repair', 'a villager does the work');
        if (works === 'upgrade') html += worksRow();
        else if (b.level < 3 && !b.construction && d.levels[b.level] && b.key !== 'wall' && b.key !== 'gate') {
          const up = Bld.canUpgrade(b);
          const cost = Bld.upgradeCost(b);
          // half a row, first in the grid: the barracks reads Upgrade |
          // Defender, then Axeman | Champion (TWO TO A ROW, index.html)
          html += `<button class="abtn ${up.ok ? '' : 'cant'}" data-act="upgrade">⬆ Upgrade to Lv ${b.level + 1}<small>${this.upgradePrice(up, cost)}</small></button>`;
        }
        // a full-row hint breaks the row it stands in (TWO TO A ROW): it goes
        // after every action, so Repair pairs with the gate's lever or Build
        // Gate (build 241)
        const wallNote = (b.key === 'wall' || b.key === 'gate') && !b.construction && b.level < 3
          ? `<span class="psub">Walls upgrade together — use the Town Center.</span>` : '';
        /* THE GATE LEVER (tests/drawbridge.mjs). One button on every finished
           gate, and it says what pulling it will DO — open the door when it
           is shut, shut it when it is open — so the gate's state is readable
           from the button alone. Each tier works its own mechanism: L1
           swings its door leaves, L2 winches a portcullis (or, in a
           north-south line, swings doors — Bld.gateLeaves), L3 hauls the
           drawbridge. Sealed is sealed for EVERYONE, the owner included. */
        // a level-3 bridge joined to this gate's drawbridge (Bld.bridgeGate)
        // goes up and down with it: the lever says so
        const gSpan = b.key === 'gate' && b.level >= 3 && Bld.drawbridgeSpan ? Bld.drawbridgeSpan(b) : null;
        const gJoin = gSpan && Bld.bridgeAt(gSpan.x, gSpan.y);
        const gBoth = !!(gJoin && Bld.bridgeGate(gJoin) === b);
        if (Bld.canGateToggle(b))
          html += b.level >= 3
            ? (b.raised
              ? `<button class="abtn" data-act="drawbridge">⬇ Lower the drawbridge<small>${gBoth ? 'the gate and the bridge beyond it open' : 'the gate opens — your people pass again'}</small></button>`
              : `<button class="abtn" data-act="drawbridge">⬆ Raise the drawbridge<small>${gBoth ? 'shuts the gate and the bridge beyond it' : 'shuts the gate fast — to your own people too'}</small></button>`)
            : !Bld.gateLeaves(b)
              ? (b.raised
                ? `<button class="abtn" data-act="drawbridge">⬆ Raise the portcullis<small>the gate opens — your people pass again</small></button>`
                : `<button class="abtn" data-act="drawbridge">⬇ Drop the portcullis<small>shuts the gate fast — to your own people too</small></button>`)
              : (b.raised
                ? `<button class="abtn" data-act="drawbridge">🚪 Open the gates<small>the doors swing out — your people pass again</small></button>`
                : `<button class="abtn" data-act="drawbridge">🚪 Close the gates<small>bars the door fast — to your own people too</small></button>`);
        // the tower's lookout comes down from here (js/lookout.js)
        if (b.key === 'tower' && window.Lookout && Lookout.towerButtons) html += Lookout.towerButtons(b);
        if (d.train && !b.construction) {
          for (const [uk, spec] of Object.entries(d.train)) {
            const ct = Bld.canTrain(b, uk);
            const tCost = window.Cards ? Cards.trainCost('P', uk, spec.cost) : spec.cost;
            // a rank the yard's storey does not reach yet says so where it is greyed,
            // as the Upgrade beside it does — the price alone read as a dead button (build 254)
            const gate = spec.reqLevel && b.level < spec.reqLevel ? `Needs Lv ${spec.reqLevel} · ` : '';
            html += `<button class="abtn ${ct.ok ? '' : 'cant'}" data-act="train" data-unit="${uk}">Train ${CFG.UNITS[uk].name}<small>${gate}${Bld.costStr(tCost)}</small><span class="tq" aria-hidden="true"></span><span class="ttrack" aria-hidden="true"><span class="tbar"></span></span></button>`;
          }
          // the TC's shelter button rides beside Train Villager so the grid
          // stays packed — pointless buttons below simply don't render
          if (b.key === 'tc') {
            const vills = S.units.filter(u => u.owner === 'P' && Units.isVillager(u)).length;
            /* THE LEVY (tests/levy.mjs): the village called to arms — the
               last-ditch lever for a town whose army is gone — and THE HORN
               beside it: the TC's two emergency calls share a row, and both
               are offered only while there IS an emergency (townThreat). A
               raised levy keeps its lit Stand down whatever the threat says:
               the way out of a mode is never hidden. */
            const threat = this.townThreat(b);
            if (S.levy)
              html += `<button class="abtn sel" data-act="levy">⚔ Stand down<small>tools come out — Back to work returns them</small></button>`;
            else if (vills && threat)
              html += `<button class="abtn" data-act="levy">⚔ Raise the levy<small id="levyN">${vills} hand${vills === 1 ? ' takes' : 's take'} up arms — they eat like soldiers</small></button>`;
            if (vills && threat) html += `<button class="abtn" data-act="shelter">🔔 Sound the horn<small id="shelterN">${vills} at work — all to shelter</small></button>`;
          }

        }
        if (b.key === 'tc' && !b.construction) {
          /* THE HORN'S SECOND CALL (tests/muster-horn.mjs). Sounding it was
             never the laborious half — putting twenty hands back on the exact
             plots and stands they were called off was. This releases whoever
             is sheltered AND walks every off-duty villager back to the post
             they were remembered at; with nobody to send it does not render,
             like every other button that could only refuse. */
          const back = Units.hornPending('P');
          if (S.garrison.length || back)
            html += `<button class="abtn" data-act="release">🔨 Back to work<small id="releaseN">${this.hornBackLine()}</small></button>`;
          if (b.wallUp > 0) {
            // the masons at work: the Upgrade-walls button becomes their call-off
            html += this.worksButton({
              act: 'cancelwalls', armed: this.confirmCancel === 'walls',
              label: `Cancel walls Lv ${b.wallUpTarget}`, name: 'Every wall & gate',
              left: this.daysLeft(b.wallUp / Units.buildRate(b)),
              frac: 1 - b.wallUp / (b.wallUpTotal || 1),
              what: 'the wall works', back: Bld.costStr(Bld.wallUpRefund(b)),
              stays: `walls stay Lv ${S.wallLevel || 1}`,
            });
          } else if ((S.wallLevel || 1) < 3 && Bld.forts().length) {
            const upw = Bld.canUpgradeWalls();
            html += `<button class="abtn ${upw.ok ? '' : 'cant'}" data-act="upwalls">🧱 Walls & gates to Lv&nbsp;${(S.wallLevel || 1) + 1}<small>${this.upgradePrice(upw, Bld.wallUpgradeCost())}</small></button>`;
          }
        }
        if (b.key === 'wall' && !b.construction && !b.upgrading) {
          const net = this.gateConvertCost(b);
          html += `<button class="abtn ${Bld.canAfford(net) ? '' : 'cant'}" data-act="togate">🚪 Build Gate<small>${Bld.costStr(net)} — replaces this section</small></button>`;
        }
        if (b.key === 'trade' && !b.construction && !b.upgrading) {
          /* ONE LINE A BUTTON, LIKE EVERY OTHER (tests/trade-post.mjs
             `theTradeButtonsReadOnOneLine`): a panel button stacks its children
             in a column, and a good's icon becomes its own <i> (UI.iconHtml),
             so "🍖 80 → ✨ 8" left bare stood as four rows. Each main line is
             one <span>; the small line keeps its own row. Every good wears its
             drawn picture here, gold too (UI.iconHtml paints ✨ as gold only
             before a number, and "✨ Gold" is a name). */
          const spec = Bld.tradeSpec(b), ic = r => r === 'gold' ? '<i class="ri" data-r="gold">\u2728</i>' : Bld.resIcon(r);
          // a road to the post brings the caravans home a tenth sooner (Bld.roadBoost)
          const trip = Math.round(spec.delay / Bld.roadMult(b, 'trade') * 10) / 10;
          if (b.caravan) {
            const haul = Bld.caravanHaul(b.caravan);
            const frac = Math.max(0, Math.min(1, 1 - b.caravan.t / (b.caravan.total || 1)));
            html += `<div class="abtn cant" style="pointer-events:none"><span>🐫 Caravan out — ${ic(haul.pay)} for ${ic(haul.need)} +${haul.amt}</span>` +
              `<small><span id="carLeft">${Math.ceil(b.caravan.t / Bld.roadMult(b, 'trade'))}d</span> to return</small>` +
              `<div style="height:4px;margin-top:5px;background:rgba(0,0,0,0.4);border-radius:2px;overflow:hidden">` +
              `<div id="carBar" style="height:100%;width:${Math.round(frac * 100)}%;background:var(--gold)"></div></div></div>`;
          } else if (!this.tradeNeed) {
            /* STEP 1 — what do you need? Pick the resource coming BACK first:
               that's the question a player actually arrives with ("I'm out of
               wood"), and it keeps the second step down to three choices. */
            html += `<span class="psub">🐫 <b>What do you need?</b> Pick what the caravan brings home — Lv ${b.level} post, ${trip}d each way.</span>`;
            for (const res of CFG.TRADE.goods)
              html += `<button class="abtn" data-act="tradeneed" data-res="${res}"><span>${ic(res)} ${this.RES_NAME[res]}</span><small>${res === 'gold' ? 'the dearest thing to buy' : 'paid for in goods or gold'}</small></button>`;
          } else {
            // STEP 2 — and what will you pay with? Live rate per pair, then go.
            const need = this.tradeNeed;
            html += `<span class="psub">🐫 Bringing home ${ic(need)} <b>${this.RES_NAME[need]}</b> — <b>what will you trade for it?</b></span>`;
            let payN = 0;
            for (const pay of CFG.TRADE.goods) {
              if (pay === need) continue;
              const deal = Bld.tradeDeal(b, need, pay), c = Bld.canTrade(b, need, pay);
              if (!deal) continue;
              html += `<button class="abtn ${c.ok ? '' : 'cant'}" data-act="trade" data-res="${need}" data-pay="${pay}">` +
                `<span>${ic(pay)} ${deal.pay} → ${ic(need)} ${deal.get}</span>` +
                `<small>${c.ok ? `back in ${trip}d` : c.why}</small></button>`;
              payN++;
            }
            // an odd pay option stays half a row and Back sits beside it
            html += `<button class="abtn" data-act="tradeback">← Pick something else</button>`;
          }
        }
        html += wallNote;
      } else {
        html += `<span class="psub">Enemy structure — order defenders to attack it.</span>`;
      }
      html += '</div>';
      panel.innerHTML = this.iconHtml(html);
      const ic = panel.querySelector('#pIcon');
      // the panel icon follows the work-site stage (tests/build-stages.mjs):
      // ground broken → the raising → the (nearly finished) building itself
      this.iconInto(ic, this.panelIconSprite(b));
      if (b.owner === 'P') this.paintTraining(b);
      panel.querySelectorAll('[data-act]').forEach(btn => btn.addEventListener('click', e => {
        const b2 = Bld.get(this.sel.id);
        if (!b2) return;
        if (btn.dataset.act === 'upgrade') { if (!Bld.upgrade(b2)) { const cu = Bld.canUpgrade(b2); this.toast(cu.short ? 'Not enough resources: still needs ' + cu.short : cu.why, true); if (cu.cost && typeof Feel !== 'undefined' && Feel.short) Feel.short(cu.cost, cu.short ? { kind: 'up', bid: b2.id, lv: b2.level } : null); } }
        else if (btn.dataset.act === 'train') {
          if (!Bld.train(b2, btn.dataset.unit)) {
            // the refusal names what is short, and the top bar points at it (js/feel.js)
            const ct = Bld.canTrain(b2, btn.dataset.unit);
            this.toast(ct.short ? 'Not enough resources: still needs ' + ct.short : ct.why, true);
            if (typeof Feel !== 'undefined') { if (ct.cost && Feel.short) Feel.short(ct.cost, ct.short ? { kind: 'train', bid: b2.id, unit: btn.dataset.unit } : null); else if (ct.code === 'pop' && Feel.popFull) Feel.popFull(); }
          }
          else this.trainFlash(btn);
          this.refreshMenu();
          this.refreshPanel();   // in-place queue/affordability update — no rebuild, no layout jump
          return;
        }
        else if (btn.dataset.act === 'tradeneed') {
          this.tradeNeed = btn.dataset.res;          // step 1 → step 2
          this.renderPanel();
          return;
        }
        else if (btn.dataset.act === 'tradeback') {
          this.tradeNeed = null;                     // step 2 → step 1
          this.renderPanel();
          return;
        }
        else if (btn.dataset.act === 'trade') {
          const need = btn.dataset.res, pay = btn.dataset.pay, c = Bld.canTrade(b2, need, pay);
          if (!c.ok) { this.toast(c.why, true); return; }
          const deal = Bld.tradeDeal(b2, need, pay);
          if (Bld.startTrade(b2, need, pay)) {
            this.tradeNeed = null;
            this.toast(`Caravan sets out with the ${pay} — ${deal.get} ${need} on its return`);
          }
          this.renderPanel(); this.refreshMenu();
          return;
        }
        else if (btn.dataset.act === 'sendworker') {
          const v = Units.nearestIdleVillager(b2.x, b2.y);
          if (v && Units.assignBuild(v, b2)) { Bld.dequeue(b2); this.toast('Villager on the way'); }
          else if (S.levy) this.toast('⚔ The levy is under arms — stand it down first', true);
          // the Wonder's extra hand: the queue only mans works nobody is on, so say so
          else if (Bld.hasWorker(b2)) this.toast('No idle villager to add — free one up first', true);
          else if (Bld.queued(b2)) { Bld.dequeue(b2); this.toast('Taken out of the builder queue', 'note'); }
          // no idle hand: the works wait in line for the next builder who finishes (Bld.serveQueue)
          else if (Bld.enqueue(b2)) this.toast('No idle villager — queued: the next builder who finishes comes here', 'note');
          this.renderPanel();
          return;
        }
        else if (btn.dataset.act === 'staff') {
          if (Bld.workersAssigned(b2) >= Bld.maxWorkers(b2)) { this.toast('Fully staffed', true); return; }
          const v = Units.nearestIdleVillager(b2.x, b2.y);
          if (!v) this.toast(S.levy ? '⚔ The levy is under arms — stand it down first' : 'No idle villager — free one up first', true);
          else {
            v.task = { type: 'work', id: b2.id }; v.tUnit = 0; v.tBld = 0;
            Units.setPath(v, b2.x, b2.y);
            this.toast('Worker heading to the ' + Bld.def(b2.key).name);
          }
        }
        else if (btn.dataset.act === 'rally') {
          // arm placement straight away — even when a rally is already set, no
          // clear-first click — and tuck the menu away for a full view of the board
          this.settingRally = b2.id;
          this.setMenuCollapsed(true, true);
          // (in a journey world the guide's line and ring say where: Prologue.toolQuiet)
          if (!(window.Prologue && Prologue.toolQuiet && Prologue.toolQuiet('rally')))
            this.toast(b2.rally
              ? 'Tap a new spot to move the rally — or tap the building to clear it'
              : 'Tap a spot to rally — new units head there (tap the building to cancel)', 'note');
        }
        else if (btn.dataset.act === 'levy') {
          if (S.levy) {
            const n = Units.standDownLevy();
            this.toast(`🕊 The levy stands down — ${n} hand${n === 1 ? '' : 's'} may go back to work`);
          } else {
            const n = Units.raiseLevy();
            if (!n) { this.toast('No villagers to call to arms', true); return; }
            R.startHorn(Bld.cx(b2), Bld.cy(b2));
            this.toast(`⚔ ${n} villager${n === 1 ? ' takes' : 's take'} up arms — the levy eats like soldiers`, 'note');
          }
          this.renderPanel();
        }
        else if (btn.dataset.act === 'shelter') {
          const n = Units.soundHorn('P');
          if (n) { R.startHorn(Bld.cx(b2), Bld.cy(b2)); if (typeof Sound !== 'undefined' && Sound.ui) { delete Sound._sfxLast.horn; Sound.ui('horn'); } }
          this.toast(n ? `🔔 ${n} villager${n > 1 ? 's' : ''} down tools and run for the hall` : 'No villagers on the map', !n);
          this.renderPanel();
        }
        else if (btn.dataset.act === 'release') {
          if (!S.garrison.length && !Units.hornPending('P')) { this.toast('Nobody to call back', true); return; }
          const r = Units.backToWork('P');
          R.startHorn(Bld.cx(b2), Bld.cy(b2));
          this.toast(r.sent
            ? `🔨 ${r.sent} villager${r.sent > 1 ? 's' : ''} back to their posts`
            : `${r.out} villager${r.out === 1 ? '' : 's'} back outside — no posts to return to`);
          this.renderPanel();
        }
        else if (btn.dataset.act === 'callidle') {
          let n = 0;
          for (const u of S.units)
            if (u.owner === 'P' && Units.isVillager(u) && !Units.isLevied(u) && !u.task && !u.tUnit) {
              const spot = MapGen.findNear(b2.x, b2.y + Bld.size(b2) + 1, 3, (x, y) => Path.passable(x, y, 'P') && !Bld.at(x, y)) || { x: b2.x, y: b2.y + Bld.size(b2) + 1 };
              Units.moveTo(u, spot.x, spot.y);
              n++;
            }
          this.toast(n ? `${n} idle villager${n > 1 ? 's' : ''} called in` : 'Nobody is idle', !n);
        }
        else if (btn.dataset.act === 'togate') {
          const net = this.gateConvertCost(b2);
          if (!Bld.canAfford(net)) { this.toast('Not enough resources: still needs ' + Bld.shortfall(net), true); if (typeof Feel !== 'undefined' && Feel.short) Feel.short(net); return; }
          Bld.pay(net, S.res);
          const spec = Bld.buildSpec('gate');
          const lv = spec.lv;
          b2.key = 'gate'; b2.level = spec.level; b2.upgrading = 0;
          b2.maxhp = lv.hp;
          b2.hp = Math.max(30, Math.round(lv.hp * 0.4));
          b2.construction = lv.time;
          Bld._block = null;
          const v = Units.nearestIdleVillager(b2.x, b2.y);
          if (v) Units.assignBuild(v, b2);
          G.log('Wall section being rebuilt as a gate' + (v ? ' — a villager heads over' : ' — needs a builder'));
          this.renderPanel();
        }
        else if (btn.dataset.act === 'lookoutdown') {
          const n = window.Lookout ? Lookout.downAll(b2) : 0;
          this.toast(n ? `⬇ ${n} archer${n === 1 ? '' : 's'} coming down the stairs` : 'Nobody is up there', !n);
          this.renderPanel();
          return;
        }
        else if (btn.dataset.act === 'drawbridge') {
          if (!Bld.toggleDrawbridge(b2)) { this.toast('The gate is still being worked on — no door to work yet', true); return; }
          this.toast(b2.level >= 3
            ? (b2.raised ? 'Drawbridge up — nobody comes through, yourself included'
                         : 'Drawbridge down — the gate is open')
            : b2.level === 2
              ? (b2.raised ? 'Portcullis down — nobody comes through, yourself included'
                           : 'Portcullis up — the gate is open')
              : (b2.raised ? 'Gates barred — nobody comes through, yourself included'
                           : 'Gates open — your people pass'));
          this.renderPanel();
          return;
        }
        else if (btn.dataset.act === 'upwalls') {
          if (!Bld.upgradeWalls()) {   // named and pointed at, as a building's own upgrade is
            const cu = Bld.canUpgradeWalls();
            this.toast(cu.short ? 'Not enough resources: still needs ' + cu.short : cu.why, true);
            if (cu.short && typeof Feel !== 'undefined' && Feel.short) Feel.short(cu.cost, null);
          }
        }
        else if (btn.dataset.act === 'cancelwalls') {
          if (!(b2.wallUp > 0)) { this.confirmCancel = 0; this.renderPanel(); return; }
          if (this.confirmCancel !== 'walls') { this.armConfirm('confirmCancel', 'walls', e); return; }
          if (this.confirmTooSoon('confirmCancel', e)) return;   // a double-tap: stay armed
          this.confirmCancel = 0;
          if (Bld.cancelWallUpgrade(b2)) this.toast('Wall works called off — everything paid is back');
        }
        else if (btn.dataset.act === 'cancelbuild') {
          if (!Bld.cancelWork(b2)) { this.confirmCancel = 0; this.renderPanel(); return; }
          if (this.confirmCancel !== b2.id) { this.armConfirm('confirmCancel', b2.id, e); return; }
          if (this.confirmTooSoon('confirmCancel', e)) return;   // a double-tap: stay armed
          this.confirmCancel = 0;
          // a cancelled SITE deselects itself on its way out (removeToRuin);
          // a cancelled upgrade leaves the building standing and selected
          if (Bld.cancelBuild(b2)) {
            this.toast('Work called off — everything paid is back');
            if (!Bld.get(b2.id)) { this.refreshMenu(); return; }
          }
        }
        else if (btn.dataset.act === 'demolish') {
          if (this.confirmDemolish !== b2.id) { this.armConfirm('confirmDemolish', b2.id, e); return; }
          if (this.confirmTooSoon('confirmDemolish', e)) return;   // a double-tap: stay armed
          this.confirmDemolish = 0; this.confirmCancel = 0;
          if (Bld.demolish(b2)) return;   // demolish deselects via removeToRuin
        }
        this.renderPanel();
        this.refreshMenu();
      }));
    } else if (this.sel.type === 'bridge') {
      const br = Bld.bridgeAt(this.sel.x, this.sel.y);
      if (!br) { this.deselect(); return; }
      const own = br.owner === 'P', lv = br.level || 1;
      const names = CFG.BRIDGE.levels.map(l => l.name);
      const works = br.upgrading > 0;
      const joinedGate = Bld.bridgeGate(br), up = Bld.bridgeUp(br);
      const onWorks = works && S.units.filter(u => u.owner === 'P' && u.task &&
        u.task.type === 'terraform' && u.task.job === 'bridgeup' &&
        u.task.x === br.x && u.task.y === br.y).length;
      html += `<div class="phead"><canvas id="pIcon"></canvas><div>
        <div class="ptitle">${own ? '' : 'Rival '}${names[lv - 1]} <span style="color:var(--gold)">Lv ${lv}</span></div>
        <div class="psub">HP ${Math.ceil(br.hp)}/${br.maxhp} · ${this.bridgeLine(br)}</div></div>
        ${own ? this.killBtn('brdemo', this.confirmDemolish === 'bridge', '🔥', 'Demolish — sever the crossing') : ''}<button class="abtn" id="panelClose">✕</button></div>
        <div class="pactions">${own && this.confirmDemolish === 'bridge' ? this.killPlank('brdemo', 'Confirm — sever it', 'nothing comes back') : ''}<span class="psub">${!own ? 'A rival crossing. Send soldiers here to sever it.'
          : lv === 1 ? 'Too low for ships to pass. Reinforce it to a stone arch and they sail under; guard it — the enemy can hack it down.'
          : lv === 2 ? 'Ships sail under the arch. Reinforce it to a drawbridge you can haul up to stop anyone crossing.'
          : joinedGate ? 'Joined to the gatehouse behind it: the gate\'s drawbridge lever raises and lowers this span too.'
          : 'Haul it up and nobody crosses, your own people included; ships pass under it either way.'}</span>`;
      if (own && !works && Bld.canBridgeToggle(br))
        html += up
          ? `<button class="abtn" data-act="brlift">⬇ Lower the bridge<small>the crossing opens — people pass again</small></button>`
          : `<button class="abtn" data-act="brlift">⬆ Raise the bridge<small>nobody crosses — your own people too</small></button>`;
      if (own && works) {
        // the works are standing: show the clock, and say plainly whose hands
        // it is waiting on. A span is reinforced by SAPPERS, like it was built.
        // the days left at the pace the works really go (a running card's quicker hands — Units.buildRate)
        // The Reinforce button becomes the works' call-off (worksButton); the
        // line above it says whose hands the works are waiting on.
        if (!onWorks) html += `<span class="psub"><b>No sapper on site</b> — tap a sapper, then the bridge</span>`;
        html += this.worksButton({
          act: 'brcancel', armed: this.confirmCancel === 'bridge',
          label: `Cancel Lv ${br.upTo}`,
          name: onWorks ? `${onWorks} sapper${onWorks > 1 ? 's' : ''} on site` : 'Reinforcing',
          left: this.daysLeft(br.upgrading / Units.buildRate(br)),
          frac: 1 - br.upgrading / (br.upTotal || br.upgrading),
          what: 'the bridge works', back: Bld.costStr(Bld.bridgeUpRefund(br)),
          stays: `stays Lv ${lv}`,
        });
      } else if (own && lv < 3) {
        const cost = CFG.BRIDGE.levels[lv].cost, ok = Bld.canUpgradeBridge(br);
        const days = CFG.BRIDGE.levels[lv].time || 2;
        html += `<button class="abtn ${ok ? '' : 'cant'}" data-act="brup">⬆ Reinforce to Lv ${lv + 1}<small>${Bld.costStr(cost)} · ${days}d · needs a sapper${ok ? '' : ' — need resources'}</small></button>`;
      }
      html += '</div>';
      panel.innerHTML = this.iconHtml(html);
      const ic = panel.querySelector('#pIcon');
      // the span's own picture, fitted to the icon (R.bridgePic); the old
      // plank sketch until it has landed
      const bp = ic && window.R && R.bridgePic ? R.bridgePic(br) : null;
      if (ic && bp) {
        ic.width = ic.height = 88; ic.style.width = ic.style.height = '44px';
        const g2 = ic.getContext('2d'); g2.imageSmoothingEnabled = true; g2.imageSmoothingQuality = 'high';
        const k = Math.min(88 / bp.w, 88 / bp.h);
        g2.drawImage(bp.img, bp.sx, bp.sy, bp.sw, bp.sh, (88 - bp.w * k) / 2, (88 - bp.h * k) / 2, bp.w * k, bp.h * k);
      } else if (ic) { ic.width = ic.height = 44; const g2 = ic.getContext('2d'); g2.imageSmoothingEnabled = false;
        g2.fillStyle = lv >= 3 ? '#8f8f86' : '#6e5024'; g2.fillRect(4, 15, 36, 14);
        g2.fillStyle = lv >= 3 ? '#adada2' : '#8a6b3a'; g2.fillRect(4, 15, 36, 3);
        if (lv >= 2) { g2.fillStyle = '#6f6f66'; g2.fillRect(4, 14, 5, 16); g2.fillRect(35, 14, 5, 16); }
        g2.fillStyle = own ? '#4a90c2' : '#c2564a'; g2.fillRect(4, 13, 36, 2); g2.fillRect(4, 29, 36, 2); }
      const close = panel.querySelector('#panelClose'); if (close) close.addEventListener('click', () => this.deselect());
      const lift = panel.querySelector('[data-act="brlift"]');
      if (lift) lift.addEventListener('click', () => {
        const b2 = Bld.bridgeAt(this.sel.x, this.sel.y); if (!b2) return;
        if (!Bld.toggleBridge(b2)) { this.toast('The bridge works are still going — no lever to work yet', true); return; }
        G.noteAct();
        this.toast(b2.raised ? 'Bridge up — nobody crosses, ships pass' : 'Bridge down — the crossing is open');
        this.renderPanel();
      });
      const upB = panel.querySelector('[data-act="brup"]');
      if (upB) upB.addEventListener('click', () => {
        const b2 = Bld.bridgeAt(this.sel.x, this.sel.y); if (!b2) return;
        // orders the WORKS — the stone is paid now, the span is raised over the
        // next few days by a sapper standing at it (no more instant arches)
        if (Bld.orderBridgeUpgrade(b2)) { this.toast('Bridge works laid out — Lv ' + b2.upTo); this.renderPanel(); this.refreshMenu(); }
        else {
          const nx = CFG.BRIDGE.levels[b2.level] && CFG.BRIDGE.levels[b2.level].cost;
          this.toast(nx && !Bld.canAfford(nx) ? 'Not enough resources: still needs ' + Bld.shortfall(nx) : 'Not enough resources', true);
          if (nx && typeof Feel !== 'undefined' && Feel.short) Feel.short(nx);
        }
      });
      panel.querySelectorAll('[data-act="brcancel"]').forEach(bc => bc.addEventListener('click', e => {
        const b2 = Bld.bridgeAt(this.sel.x, this.sel.y);
        if (!b2 || !(b2.upgrading > 0)) { this.confirmCancel = 0; this.renderPanel(); return; }
        if (this.confirmCancel !== 'bridge') { this.armConfirm('confirmCancel', 'bridge', e); return; }
        if (this.confirmTooSoon('confirmCancel', e)) return;   // a double-tap: stay armed
        this.confirmCancel = 0;
        if (Bld.cancelBridgeUpgrade(b2)) this.toast('Bridge works called off — everything paid is back');
        this.renderPanel(); this.refreshMenu();
      }));
      panel.querySelectorAll('[data-act="brdemo"]').forEach(demo => demo.addEventListener('click', e => {
        if (this.confirmDemolish !== 'bridge') { this.armConfirm('confirmDemolish', 'bridge', e); return; }
        if (this.confirmTooSoon('confirmDemolish', e)) return;   // a double-tap: stay armed
        this.confirmDemolish = 0; this.confirmCancel = 0;
        const b2 = Bld.bridgeAt(this.sel.x, this.sel.y); if (b2) Bld.removeBridge(b2);
        this.deselect();
      }));
    } else if (this.sel.type === 'group' && this.groupClass(this.sel.ids.filter(id => Units.get(id))) !== 'mil') {
      // a WORK PARTY's own panel (villagers, sappers, fishing boats)
      if (!this.renderParty(panel)) return;
    } else if (this.sel.type === 'group') {
      this.sel.ids = this.sel.ids.filter(id => Units.get(id));
      if (this.sel.ids.length === 0) { this.deselect(); return; }
      if (this.sel.ids.length === 1) { this.sel = { type: 'unit', id: this.sel.ids[0] }; this.renderPanel(); return; }
      const first = Units.get(this.sel.ids[0]);
      const fleet = this.sel.ids.every(id => { const o = Units.get(id); return o && Units.isNaval(o); });
      const gMil = this.sel.ids.map(id => Units.get(id)).filter(o => o && Units.canDefend(o));
      // Defend shows only for members on ground the stance would hold (or
      // already in the stance — Stand Down stays available anywhere), and
      // never for a bow up a tower: the tower is his defence (build 150)
      const gDefEligible = gMil.filter(o => !this.onTower(o) && (o.defend || Units.inDefendBounds(o)));
      const gAllDef = gDefEligible.length > 0 && gDefEligible.every(o => o.defend);
      // troop-carrier count aboard the whole selection — a fleet of transports can
      // put everyone ashore in one order (each hull lands beside wherever it sits)
      const gLaden = this.sel.ids.map(id => Units.get(id)).filter(o => o && Units.isTransport(o) && o.cargo && o.cargo.length);
      const gAboard = gLaden.reduce((n, o) => n + o.cargo.length, 0);
      const levyBand = !fleet && this.sel.ids.every(id => { const o = Units.get(id); return o && Units.isLevied(o); });
      const gHeal = this.healBtn(this.sel.ids);
      html += `<div class="phead${gHeal ? ' k3' : ''}"><canvas id="pIcon"></canvas><div>
        <div class="ptitle">${fleet ? '⚓ Fleet' : levyBand ? '🪓 The Levy' : '⚔️ War Party'} <span style="color:var(--gold)">(${this.sel.ids.length})</span></div>
        <div class="psub">${this.groupComposition(this.sel.ids)}</div></div>
        ${gHeal}<button class="abtn" id="helpToggle" title="${this.helpHidden ? 'Show unit tips' : 'Hide unit tips'}">${this.helpHidden ? 'ℹ️' : '−'}</button><button class="abtn" id="panelClose">✕</button></div>`;
      // SAVED ARMIES (tests/army-groups.mjs): a military group can be saved to
      // a numbered banner — lowest free slot of three — and recalled from the
      // right-rail helmet buttons. A group that IS a saved army offers Remove.
      const armyN = gMil.length ? this.armyOf(this.sel.ids) : 0;
      const armySlot = gMil.length && !armyN ? this.nextArmySlot() : 0;
      // ARMY STRATEGIES (tests/army-strategies.mjs) — the land army's three
      // assault doctrines, folded behind ONE ⚔ Tactics expander (closed by
      // default; a doctrine in force shows in the closed label, lit). Siege
      // renders only for a party that could lay one — the SAME artillery
      // pick siegeOrder itself makes, so bows keep the button when there are
      // no engines and only a pure-melee (or all-horse) party loses it.
      const gAll = this.sel.ids.map(id => Units.get(id)).filter(Boolean);
      const gBusy = gAll.some(o => this.unitBusy(o));
      // the levy fights under the same doctrines (minus Siege, which the
      // artillery gate below refuses on its own — a levy has no battery)
      const gLand = gAll.filter(o => (Units.canDefend(o) && !Units.isNaval(o)) || Units.isLevied(o));
      const gStrat = gLand.length && gLand.every(o => o.strat === gLand[0].strat) ? (gLand[0].strat || '') : '';
      const gSiegeable = gLand.length > 0 && Units.siegeArtillery(gLand).length > 0;
      const STRAT_NAME = { siege: 'Siege', chaos: 'Chaos', strike: 'Strike' };
      const armed = STRAT_NAME[gStrat] || '';
      const tacticsBtn = !fleet && gLand.length ?
        `<button class="abtn ${armed ? 'sel' : ''}" data-act="gtactics">⚔ Tactics${armed ? ': ' + armed : ''} ${this.tacticsOpen ? '▾' : '▸'}` +
        `<small>${this.tacticsOpen ? (armed ? 'tap the lit doctrine to stand it down' : 'how shall they fight?')
          : armed ? 'in force — tap to change' : 'Siege · Chaos · Strike'}</small></button>` : '';
      const stratBtns = tacticsBtn && this.tacticsOpen ? (
        (gSiegeable ? `<button class="abtn ${gStrat === 'siege' ? 'sel' : ''}" data-act="gstrat" data-strat="siege">⚙️ Siege<small>the line shields the guns</small></button>` : '') +
        `<button class="abtn ${gStrat === 'chaos' ? 'sel' : ''}" data-act="gstrat" data-strat="chaos">🔥 Chaos<small>attack all within reach</small></button>` +
        `<button class="abtn ${gStrat === 'strike' ? 'sel' : ''}" data-act="gstrat" data-strat="strike">⚡ Strike<small>everyone on ONE target</small></button>`) : '';
      html += `<div class="pactions">${this.helpHidden ? '' : `<span class="psub">${fleet ? 'Tap water to sail together, or an enemy ship / coastal target to attack.' : 'Tap a tile to march (soldiers lead, archers follow, engines last), or an enemy / rival building to attack together.'}</span>`}` +
        (gLaden.length ? `<button class="abtn" data-act="gunload">⚓ Unload all<small>${gAboard} aboard</small></button>` : '') +
        (gDefEligible.length ? `<button class="abtn ${gAllDef ? 'sel' : ''}" data-act="gdefend">${gAllDef ? '🛡 Stand Down' : '🛡 Defend'}</button>` : '') +
        (gBusy ? `<button class="abtn" data-act="stop">✋ Halt</button>` : '') +
        tacticsBtn + stratBtns +
        (armyN ? `<button class="abtn" data-act="garmyremove">🪖 Remove Army ${armyN}<small>frees its banner</small></button>`
          : armySlot ? `<button class="abtn" data-act="garmysave">🪖 Save as Army ${armySlot}<small>recall it from the banner</small></button>`
          : gMil.length ? `<button class="abtn cant" data-act="garmysave">🪖 Armies full<small>remove one to save</small></button>` : '') +
        `</div>`;
      panel.innerHTML = this.iconHtml(html);
      const ic = panel.querySelector('#pIcon');
      this.iconInto(ic, R.unitSprite(first));
      const gsave = panel.querySelector('[data-act="garmysave"]');
      if (gsave) gsave.addEventListener('click', () => {
        if (gsave.classList.contains('cant')) { this.toast('All three banners are taken — remove one first', true); return; }
        // a banner outlives the levy, so only real soldiers are banked —
        // levied hands go back to the fields when the mode ends
        this.saveArmy(this.sel.ids.filter(id => { const o = Units.get(id); return o && Units.isMilitary(o); }));
      });
      const gremove = panel.querySelector('[data-act="garmyremove"]');
      if (gremove) gremove.addEventListener('click', () => this.removeArmy(armyN));
      const gheal = panel.querySelector('[data-act="gheal"]');
      if (gheal) gheal.addEventListener('click', () => { this.groupHeal(this.sel.ids); this.renderPanel(); });
      const gstop = panel.querySelector('[data-act="stop"]');   // renders only while gBusy
      if (gstop) gstop.addEventListener('click', () => {
        for (const id of this.sel.ids) {
          const u2 = Units.get(id);
          if (u2) { u2.task = null; u2.tUnit = 0; u2.tBld = 0; u2.tBridge = null; u2.path = null; u2.defend = false; u2.strat = null; u2.siegePost = null; u2.assault = false; }
        }
        this.toast('War party halted');
        this.renderPanel();
      });
      const gtac = panel.querySelector('[data-act="gtactics"]');
      if (gtac) gtac.addEventListener('click', () => {
        this.tacticsOpen = !this.tacticsOpen;
        this.renderPanel();
      });
      panel.querySelectorAll('[data-act="gstrat"]').forEach(btn => btn.addEventListener('click', () => {
        const mode = btn.dataset.strat;
        const mem = this.sel.ids.map(id => Units.get(id)).filter(o => o && this.landFighter(o));
        if (!mem.length) return;
        const on = !mem.every(o => o.strat === mode);   // tapping the lit button stands it down
        for (const o of mem) {
          // SIEGE never lands on a levied hand: siegeOrder's own member pick
          // excludes them, so the stamp would light a doctrine no code then
          // honours — the hands hold the line by their own levy branch instead
          if (on && mode === 'siege' && Units.isLevied(o)) continue;
          o.strat = on ? mode : null;
          o.defend = false; o.assault = false;
          if (!on || mode !== 'siege') o.siegePost = null;
          if (on && mode === 'chaos') { o.tUnit = 0; o.tBld = 0; if (o.task && o.task.type !== 'move') o.task = null; }
        }
        this.toast(!on ? 'Doctrine stood down'
          : mode === 'siege' ? '⚙️ Siege — tap a building to bombard; the line shields the guns'
          : mode === 'chaos' ? '🔥 Chaos — the army falls on everything within reach'
          : '⚡ Strike — tap ONE target; the whole army hits it and nothing else', on ? 'note' : undefined);
        // the choice is made — the expander folds and its closed label wears it
        this.tacticsOpen = false;
        this.renderPanel();
      }));
      const gunload = panel.querySelector('[data-act="gunload"]');
      if (gunload) gunload.addEventListener('click', () => {
        let n = 0;
        for (const id of this.sel.ids) {
          const o = Units.get(id);
          if (o && Units.isTransport(o) && o.cargo && o.cargo.length) { n += o.cargo.length; Units.disembark(o); }
        }
        this.toast(n ? 'Landing everyone — hulls put their troops ashore' : 'Nobody aboard', !n);
        this.renderPanel();
      });
      const gdef = panel.querySelector('[data-act="gdefend"]');
      if (gdef) gdef.addEventListener('click', () => {
        const mem = this.sel.ids.map(id => Units.get(id)).filter(o => o && Units.canDefend(o) && !this.onTower(o));
        // turning the stance ON only takes members standing on defended
        // ground — it must never yank the far half of a mixed party home.
        // Standing DOWN releases everyone.
        const elig = mem.filter(o => o.defend || Units.inDefendBounds(o));
        const turnOn = !(elig.length && elig.every(o => o.defend));
        for (const o of (turnOn ? elig : mem)) Units.setDefend(o, turnOn);
        this.toast(turnOn ? 'Holding the line — guarding home' : 'Standing down');
        this.renderPanel();
      });
    } else {
      const u = Units.get(this.sel.id);
      if (!u) { this.deselect(); return; }
      // a card's own people go by their own names (js/deckfx-army.js:
      // a War-wolf, a Spectral Champion, a Veteran Lancer)
      const nm = Units.nameOf(u);
      const own = u.owner === 'P';
      let hint = (own && window.Deck && Deck.unitHint && Deck.unitHint(u)) || (!own ? (
          Units.isPassive(u) ? `Wild game — send a villager or defender to hunt it (+${(CFG.MEAT && CFG.MEAT[u.kind]) || CFG.MEAT_DROP} food).`
          : u.owner === 'W' ? `Wild beast — dangerous, but worth +${(CFG.MEAT && CFG.MEAT[u.kind]) || CFG.MEAT_DROP} food.`
          // barbarian tempers stay hidden — you find out who they're after
          // the same way everyone else does
          : u.owner === 'R' ? 'Barbarian — nothing but trouble. Who they strike at, only they know.'
          : 'Rival tribe')
        : u.kind === 'sapper' ? 'Pick a tool below, then tap or drag a line of tiles — dig trenches (a moat where it touches water), clear resources, or (Camp Lv 3) raise mounds — slow-to-cross berms, or reclaim near-shore water into land (costs stone & wood). The sapper works the line in order. Bridge spans water. Tool down = tap to walk. Sappers can’t fight — keep them guarded.'
        /* the BANISH explanation lives here, not under the button
           (tests/banish.mjs): the panel's hint line is where this unit's
           options are explained, and a caption under every button turns the
           action row into a wall of small print. */
        : Units.isLevied(u) ? 'Under arms — the levy. They fight for the village with the tools in their hands, eat like soldiers, and will not gather or build. Stand the levy down at the Town Center to send them back to work.'
        : Units.isVillager(u) ? 'Tap forest 🌲 / hills 🪨 / an orchard to gather, jumping fish 🐟 to fish off the shore, a work site to build, or a tile to walk. Banish sends them out of the valley for good — nothing is returned, but their place in the population is freed.'
        : u.kind === 'fishboat' ? 'Tap water where fish jump 🐟 to fish, or open water to row there.'
        : u.kind === 'catapult' ? 'Slow, but stone breaks stone — tap a rival wall, tower, or building to bombard it.'
        : u.kind === 'siegetower' ? 'Roll it flush against an enemy wall — nearby soldiers climb over, one per second. Only melee and marksmen can harm it.'
        : Units.isTransport(u) ? `Select soldiers or villagers and tap this hull to board — it carries ${CFG.UNITS[u.kind].cap}. Tap a shore tile to land them, or water to row.`
        : Units.isNaval(u) ? 'Tap an enemy or rival building near the shore to attack, or water to sail.'
        : 'Tap a tile to move, or an enemy to attack.');
      if (own && Units.isVeteran(u)) hint += ' ' + this.veteranLine();
      else if (own && Units.veteranOk(u)) hint += ' Hurt in a fight and healed at your hall or a war camp, they come back a veteran.';
      if (!own && !Units.isPassive(u)) {
        const stack = S.units.filter(o => o.owner !== 'P' && !Units.isPassive(o) &&
          (o.x | 0) === (u.x | 0) && (o.y | 0) === (u.y | 0));
        if (stack.length > 1) {
          const atk = Math.round(stack.reduce((s, o) => s + Units.effAtk(o), 0));
          const hp = Math.ceil(stack.reduce((s, o) => s + o.hp, 0));
          hint += ` ⚠️ ${stack.length} enemies stacked here — combined ATK ${atk}, HP ${hp}.`;
        }
      }
      // the how-to text is collapsible for OWN units (enemy hints carry live
      // tactical info like stacked-attack warnings, so those always show):
      // − tucks it away, ℹ️ brings it back; the choice is remembered on-device
      /* the hull's Scuttle and the villager's Banish ride the header beside
         the ✕ (UI.killBtn) — rare acts, never the panel's main business */
      const armedU = this.confirmDemolish === u.id;
      const canScuttle = own && Units.isNaval(u), canBan = own && Units.isVillager(u);
      const kill = canScuttle ? this.killBtn('scuttle', armedU, '🌊', 'Scuttle — sink the hull, free its place in the population')
        : canBan ? this.killBtn('banish', armedU, '👋', 'Banish — send them away for good') : '';
      const killArmed = !armedU ? ''
        : canScuttle ? this.killPlank('scuttle', 'Confirm — sink her', 'no resources returned · its place in the population is freed')
        : canBan ? this.killPlank('banish', 'Confirm — send them away', 'nothing comes back but their place in the population') : '';
      const helpBtn = own ? `<button class="abtn" id="helpToggle" title="${this.helpHidden ? 'Show unit tips' : 'Hide unit tips'}">${this.helpHidden ? 'ℹ️' : '−'}</button>` : '';
      // a soldier's next rank rides the header beside the ℹ️ (UI.rankBtn)
      const rank = own && !kill ? this.rankBtn(u) : '';
      // a villager of the player's is a person: her name first, her kind beside it (Units.personName)
      const pn = own && Units.personName ? Units.personName(u) : null;
      html += `<div class="phead${(kill || rank) && helpBtn ? ' k3' : ''}"><canvas id="pIcon"></canvas><div>
        <div class="ptitle">${own ? '' : '☠ '}${pn ? pn + ` <span class="pkind">${nm}</span>` : nm}</div>
        <div class="psub">HP ${Math.ceil(u.hp)}/${u.maxhp} · ATK ${this.atkShown(u)}${this.highAtk(u)} · DEF ${Units.effDef(u)}${Units.isTransport(u) ? ' · Carries ' + CFG.UNITS[u.kind].cap : ''}</div>
        <div class="pwork" id="pWork">${own ? this.workLine(u) : ''}</div></div>
        ${helpBtn}${kill}${rank}<button class="abtn" id="panelClose">✕</button></div>
        <div class="pactions">${killArmed}${own && this.helpHidden ? '' : `<span class="psub">${hint}</span>`}`;
      // (a spectral champion is never mended — a spirit eats nothing, and the
      // heal is paid in food: js/deckfx-army.js)
      if (own && u.hp < u.maxhp && CFG.HEAL_FOOD[u.kind] && !u.spectral) {
        const hc = this.healCost(u);
        const inZone = Bld.inHealZone(u);
        const throttled = this.healThrottled(u);
        const ok = inZone && S.res.food >= hc && !throttled;
        const vt = Units.veteranOk(u) ? ' title="Healed after a fight, they come back a veteran"' : '';
        html += `<button class="abtn ${ok ? '' : 'cant'}" data-act="heal"${vt}>❤️ Heal<small id="healCost">${this.healSub(u)}</small></button>`;
      }
      // Unload renders only with someone aboard — an empty hull's button could
      // only toast a refusal, and the capacity now rides in the hint line
      if (own && Units.isTransport(u) && (u.cargo || []).length) {
        const cap = CFG.UNITS[u.kind].cap;
        html += `<button class="abtn" data-act="unload">⚓ Unload here<small>${u.cargo.length}/${cap} aboard</small></button>`;
      }
      // SCUTTLE (tests/boats-moat-scuttle.mjs): any own hull can be sunk on
      // purpose — no resources come back, but its place in the population is
      // freed. Two taps, same confirm pattern as demolish; the button is the
      // header's small red one (killBtn, above).
      if (own && u.kind === 'sapper') {
        const tier = Units.sapperTier(u.owner);
        const tool = (job, icon, label, minTier) => {
          const locked = tier < minTier;
          const active = this.terraMode === job && !locked;
          const fee = CFG.TERRAFORM[job + 'Cost'];
          const sub = locked ? `Camp Lv ${minTier}` : fee ? `${Bld.costStr(fee)} / tile` : '';
          return `<button class="abtn ${locked ? 'cant' : ''}${active ? ' sel' : ''}" data-act="terra" data-job="${job}">${icon} ${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
        };
        html += tool('dig', '🕳', 'Trench / Moat', 1);
        html += tool('bridge', '🌉', 'Bridge', 2);
        html += tool('clear', '⛏', 'Clear', 3);
        html += tool('mound', '⛰', 'Mound', 3);
      }
      /* BANISH is the villager's Scuttle (tests/banish.mjs): nothing comes
         back but the place in the population, which late on — when the fields
         are staffed and you want spears instead — is the only thing you
         actually wanted. Two taps, the same confirm pattern the hulls and
         demolition use, because it cannot be undone once they reach the rim.
         Its button is the header's small red one (killBtn, above). */
      if (own && Units.isVillager(u)) {
        // under arms there is nothing Build could answer — the panel shows
        // only what can act; the hint line carries the why
        // the BUILD button's own drawn hammers (build 214), the same act
        if (!Units.isLevied(u)) html += `<button class="abtn" data-act="gobuild"><img class="bic" src="${this.HUD_ART}build.png?v=1" alt="" draggable="false">Build</button>`;
        /* …and if they are raising something, the works can be called off
           from right here — the same button the building's own panel shows,
           gone the moment there is nothing being raised. */
        const cw = this.villagerBuildSite(u);
        if (cw) html += this.cancelWorkButton(cw);
      }
      // resource-station upgrade, right on the worker's panel
      const wb = own ? this.villagerResBld(u) : null;
      if (wb) {
        const rn = Bld.def(wb.key).name;
        if (wb.upgrading > 0) {
          // the station's Upgrade button becomes its call-off — already
          // beside Build when this hand is one of the builders (cw === wb)
          if (this.villagerBuildSite(u) !== wb) html += this.cancelWorkButton(wb);
        } else if (wb.level >= 3) {
          html += `<button class="abtn cant" disabled>⭐ ${rn} — Max level</button>`;
        } else {
          const up = Bld.canUpgrade(wb), cost = Bld.upgradeCost(wb);
          html += `<button class="abtn ${up.ok ? '' : 'cant'}" data-act="upres">⬆ Upgrade ${rn} to Lv ${wb.level + 1}` +
            `<small>${this.upgradePrice(up, cost)}</small></button>`;
        }
      }
      // a bow on a tower's platform comes down from its own panel (js/lookout.js)
      if (own && u.perch && window.Lookout && Lookout.unitButton) html += Lookout.unitButton(u);
      // Group renders only with somebody in reach to band with (groupmatesNear
      // is the handler's own filter — the button never offers an empty muster)
      if (own && this.groupmatesNear(u))
        html += `<button class="abtn" data-act="group">${Units.isNaval(u) ? '⚓ Group fleet' : '👥 Group nearby'}</button>`;
      // Military units (land soldiers + warships) get DEFEND in place of Stop —
      // a held perimeter round the Town Center / Dock. Stop renders only while
      // unitBusy says there is anything to stop (the sapper's old working-only
      // Stop was this rule already; it now holds for every unit).
      // Defend is offered only on ground the stance would actually hold — a
      // soldier out beyond the defended bounds is attacking, not defending
      // (a unit already in the stance keeps Stand Down wherever it is)
      // A bow up a tower is offered neither (defendOffered / stopOffered,
      // build 150): the tower IS the defence, and he climbs down by his own
      // button.
      if (own && this.defendOffered(u))
        html += `<button class="abtn ${u.defend ? 'sel' : ''}" data-act="defend">${u.defend ? '🛡 Stand Down' : '🛡 Defend'}</button>`;
      else if (own && this.stopOffered(u))
        html += `<button class="abtn" data-act="stop">✋ Stop</button>`;
      /* THE LAST OF AN ARMY (tests/army-groups.mjs). A war party ground down to
         one soldier still flies its banner, but a one-member group renders as
         the UNIT panel (see the group branch above) — which used to leave the
         player tapping the banner, getting this panel, and having no way to
         free the number. Remove appears here too when this soldier IS the
         whole of a saved army; it never appears for one member of a larger
         one, where disbanding the lot from a single man's panel would be a
         surprise. */
      const soleArmy = own ? this.armyOfUnit(u) : 0;
      if (soleArmy)
        html += `<button class="abtn" data-act="armyremove">🪖 Remove Army ${soleArmy}<small>the last of it — frees its banner</small></button>`;
      html += '</div>';
      panel.innerHTML = this.iconHtml(html);
      const ic = panel.querySelector('#pIcon');
      this.iconInto(ic, R.unitSprite(u));
      const stop = panel.querySelector('[data-act="stop"]');
      if (stop) stop.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id);
        // Stop clears everything unitBusy counts (the button renders by that
        // predicate, so anything left uncleared would leave a Stop that does
        // nothing) — doctrine included, the group Halt's own rule
        if (u2) { u2.task = null; u2.tUnit = 0; u2.tBld = 0; u2.tBridge = null; u2.path = null; u2.jobs = null;
          u2.strat = null; u2.siegePost = null; u2.assault = false; }
        this.terraMode = null;   // downing tools stops the terraform tool too
        this.renderPanel();
      });
      const armyRm = panel.querySelector('[data-act="armyremove"]');
      if (armyRm) armyRm.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id); if (!u2) return;
        const n = this.armyOfUnit(u2);
        if (n) this.removeArmy(n);
        this.renderPanel();
      });
      const defBtn = panel.querySelector('[data-act="defend"]');
      if (defBtn) defBtn.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id); if (!u2) return;
        Units.setDefend(u2, !u2.defend);
        this.toast(u2.defend
          ? (Units.isNaval(u2) ? 'Holding station — guarding the Dock' : 'Holding the line — guarding the Town Center')
          : 'Standing down');
        this.renderPanel();
      });
      const upres = panel.querySelector('[data-act="upres"]');
      if (upres) upres.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id); if (!u2) return;
        const b2 = this.villagerResBld(u2); if (!b2) return;
        const c = Bld.canUpgrade(b2);
        if (!c.ok) { this.toast(c.why, true); return; }
        if (Bld.upgrade(b2)) {
          this.toast(`${Bld.def(b2.key).name} upgrading to Lv ${b2.level + 1} — the crew builds it, then back to work`);
          this.dispatchedWorker();   // the villager is off building the upgrade — deselect like any dispatch
        } else this.renderPanel();
      });
      // sapper terraform tools — arm a job; the next tile tap performs it
      panel.querySelectorAll('[data-act="terra"]').forEach(btn => btn.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id); if (!u2) return;
        const job = btn.dataset.job, tier = Units.sapperTier(u2.owner);
        const minTier = (job === 'clear' || job === 'mound') ? 3 : job === 'bridge' ? 2 : 1;
        if (tier < minTier) { this.toast(`Needs a Sappers’ Camp Lv ${minTier}`, true); return; }
        this.terraMode = this.terraMode === job ? null : job;   // toggle the tool
        this.toast(this.terraMode
          ? (job === 'dig' ? 'Dig tool — tap or drag a line of ground (a moat forms beside water)'
            : job === 'bridge' ? 'Bridge tool — tap water or a moat to span it'
            : job === 'mound' ? 'Mound tool — raise slow-to-cross berms, or reclaim near-shore water (costs stone & wood)'
            : 'Clear tool — tap or drag across forest 🌲 / rock 🪨 / orchard')
          : 'Tool down — tap a tile to walk', this.terraMode ? 'note' : undefined);
        this.renderPanel();
      }));
      const lkDown = panel.querySelector('[data-act="lookoutdown"]');
      if (lkDown) lkDown.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id);
        if (!u2 || !u2.perch || !window.Lookout) return;
        Lookout.down(u2, null);
        this.toast('⬇ Down the tower stairs');
        this.renderPanel();
      });
      const unload = panel.querySelector('[data-act="unload"]');
      if (unload) unload.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id);
        if (!u2 || !u2.cargo || !u2.cargo.length) { this.toast('Nobody aboard', true); return; }
        Units.disembark(u2);   // logs the outcome either way
        this.renderPanel();
      });
      /* CALL THE WORKS OFF from the builder's own panel. Two taps, the same
         confirm the demolition and the banishment use — and it reads the site
         off the villager LIVE, so a works that finished between the render
         and the tap simply finds nothing to call off. */
      const canc = panel.querySelector('[data-act="cancelbuild"]');
      if (canc) canc.addEventListener('click', e => {
        // the button names its works (data-bid): the site this hand is
        // raising, or the station it works whose upgrade is under way
        const site = Bld.get(+canc.dataset.bid);
        if (!site || !Bld.cancelWork(site)) { this.confirmCancel = 0; this.renderPanel(); return; }
        if (this.confirmCancel !== site.id) { this.armConfirm('confirmCancel', site.id, e); return; }
        if (this.confirmTooSoon('confirmCancel', e)) return;   // a double-tap: stay armed
        this.confirmCancel = 0;
        if (Bld.cancelBuild(site)) this.toast('Work called off — everything paid is back');
        this.renderPanel();
        this.refreshMenu();
      });
      panel.querySelectorAll('[data-act="banish"]').forEach(ban => ban.addEventListener('click', e => {
        const u2 = Units.get(this.sel.id);
        if (!u2 || !Units.canBanish(u2)) return;
        if (this.confirmDemolish !== u2.id) { this.armConfirm('confirmDemolish', u2.id, e); return; }
        if (this.confirmTooSoon('confirmDemolish', e)) return;   // a double-tap: stay armed
        this.confirmDemolish = 0; this.confirmCancel = 0;
        Units.banish(u2);
        this.toast('Banished — they are walking out of the valley');
        this.deselect();
      }));
      panel.querySelectorAll('[data-act="scuttle"]').forEach(scut => scut.addEventListener('click', e => {
        const u2 = Units.get(this.sel.id);
        if (!u2) return;
        // never send soldiers down with the ship — an accidental tap would be brutal
        if (Units.isTransport(u2) && u2.cargo && u2.cargo.length) { this.toast('Soldiers are aboard — unload before scuttling', true); return; }
        if (this.confirmDemolish !== u2.id) { this.armConfirm('confirmDemolish', u2.id, e); return; }
        if (this.confirmTooSoon('confirmDemolish', e)) return;   // a double-tap: stay armed
        R.float(u2.x, u2.y - 0.3, '🌊', '#9fc7e8');
        Units.despawn(u2);   // deselects; population headcount follows the roster
        G.log('Hull scuttled — she slips beneath the water');
        this.toast('Scuttled — its place in the population is freed');
      }));
      const rankB = panel.querySelector('[data-act="rankup"]');
      if (rankB) rankB.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id);
        if (!u2) return;
        const c = Units.rankCheck(u2);
        if (!c) return;
        if (!c.ok) { this.toast(c.why, true); return; }
        Units.rankUp(u2);
        const nm = CFG.UNITS[u2.kind].name;
        R.float(u2.x, u2.y - 0.6, '⬆ ' + nm, '#f0c75a');
        if (typeof Sound !== 'undefined' && Sound.ui) Sound.ui('complete');
        this.toast(`Upgraded to ${nm} — ${Bld.costStr(c.cost)}`);
        G.log(`A soldier rose to ${nm}`);
        this.renderPanel();
      });
      const heal = panel.querySelector('[data-act="heal"]');
      if (heal) heal.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id);
        if (!u2 || u2.hp >= u2.maxhp) return;
        // rate-limited BEFORE the zone/afford checks: this is the reason that
        // actually applies mid-fight, where both of those are already fine
        if (this.healThrottled(u2)) { this.toast('Healed enough — let them rest', true); return; }
        if (!Bld.inHealZone(u2)) { this.toast(Units.isNaval(u2) ? 'Ships heal at a Dock — move closer' : this.healWhere(u2) === 'Town Center' ? 'Can only heal within the Town Center grounds' : 'Can only heal near the Town Center or a War Camp', true); return; }
        const cost = this.healCost(u2);
        if (S.res.food < cost) { this.toast('Not enough food', true); if (typeof Feel !== 'undefined' && Feel.short) Feel.short({ food: cost }); return; }
        // VETERANS OF THE FIELD: hurt in a fight and mended here, a soldier
        // comes back a veteran of his rank (Units.makeVeteran, inside healUnit)
        const hr = this.healUnit(u2);
        u2.healTrip = null;
        this.toast(`Healed for ${hr.cost} food`);
        if (hr.vet) this.veteranNews(u2);
        this.renderPanel();
      });
      const gobuild = panel.querySelector('[data-act="gobuild"]');
      if (gobuild) gobuild.addEventListener('click', () => {
        const vid = this.sel.id;
        if (this.menuCollapsed) this.setMenuCollapsed(false);
        this.deselect();          // brings the build menu back
        this.builderFor = vid; this.builderIds = null;   // after deselect/select bookkeeping
        // the journey's guide says it and rings the card: no second voice over her line
        if (!(S && S.scenario)) this.toast('Pick a building, then tap a site — this villager will build it', 'note');
      });
      const grp = panel.querySelector('[data-act="group"]');
      if (grp) grp.addEventListener('click', () => {
        const u2 = Units.get(this.sel.id);
        if (!u2) return;
        // gather nearby craft/fighters of the SAME domain — a fleet forms from any
        // war or transport hull (never fishing boats), a war party from land
        // troops; the two can't march/sail together
        const naval = Units.isNaval(u2);
        const ids = S.units
          .filter(o => o.owner === 'P' && !this.sentUp(o) && (naval ? Units.isFleetable(o) : this.landFighter(o)) &&
            Math.hypot(o.x - u2.x, o.y - u2.y) <= CFG.GROUP_R)
          .map(o => o.id);
        if (ids.length < 2) { this.toast(naval ? 'No other ships within reach' : 'No other soldiers within reach', true); return; }
        this.sel = { type: 'group', ids };
        if (typeof Sound !== 'undefined' && Sound.ui) Sound.ui('select');
        this.confirmDemolish = 0; this.confirmCancel = 0; this.tacticsOpen = false;   // a fresh group starts clean
        this.renderPanel();
        this.toast(`${naval ? 'Fleet' : 'War party'} formed: ${this.groupComposition(ids)}`);
      });
    }
    panel.querySelector('#panelClose').addEventListener('click', () => this.deselect());
    const helpT = panel.querySelector('#helpToggle');
    if (helpT) helpT.addEventListener('click', () => this.toggleUnitHelp());
    /* THE GRID USED TO BE PACKED HERE, by hand: walk .pactions' children,
       count to two, and stamp .wide on any button left alone in its row. It
       could only ever count to two, which is why the panel could only ever
       be two columns wide. The same rule now lives in the stylesheet as a
       flex basis, where the column count follows the viewport — two to a
       row on a phone, four on a desktop — and only a panel with ONE action
       lets it fill the row (TWO TO A ROW, #panel .pactions, index.html). */
    panel.classList.toggle('show', !this.panelHidden);   // a tucked-away panel stays tucked
    document.getElementById('buildmenu').style.display = 'none';
    this.syncBottomToggle();   // non-villagers get a single ▾ minimize, not "🔨 Build"
  },

  /* ---------------- top bar / periodic refresh ---------------- */
  /* A CHIP'S NUMBER FITS ITS CHIP (operator, build 154: "when resources get
     to higher numbers, thousands or tens of thousands we might run out of
     space and have to start using decimals and 'k'"): exact to 9,999 — with
     its thousands comma since build 217, as the operator's mockup set it
     ("1,954") — then 12.4k, 123k and 1.2M, never more than five characters.
     Shortened DOWN, never up: 12,450 is 12.4k, because a store that reads as
     12.5k would promise a price it cannot pay. The chip's note says the
     exact number (fmtFull). */
  fmtRes(n) {
    n = Math.max(0, Math.floor(+n || 0));
    if (n < 10000) return this.fmtFull(n);
    // whole-number division throughout, so a float never rounds a step up
    for (const [s, u] of [[1e3, 'k'], [1e6, 'M'], [1e9, 'B']]) {
      if (n < s * 100) return (Math.floor(n / (s / 10)) / 10).toFixed(1).replace(/\.0$/, '') + u;   // 12.4k, 1.2M
      if (n < s * 1000) return Math.floor(n / s) + u;                                                // 123k, 123M
    }
    return Math.floor(n / 1e12) + 'T';
  },
  fmtFull(n) { return String(Math.max(0, Math.floor(+n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); },
  /* THE DAY'S SUMS (PX-19 / PX-18, tests/hud-info.mjs). What the town is SET
     to bring in each day, by the rules that pay it: every hand sent to gather
     or fish at the rate the panel's own work line gives it at work
     (Units.workReport) — on its way there too (handRate), so an order shows
     at once and a step between two tiles never reads as a loss — and every
     finished work by the very expression Bld.dailyProduction pays at the turn
     of the day (its crew on site, the hall's third storey, the mode, a
     homestead bond, an origin card, a running card), the hall's own gold among
     them, plus an origin's daily gift. A kill's meat and a card's goods are
     gifts, not a rate. Read-only: nothing here writes S or draws a number
     from any RNG. */
  handRate(u) {
    const t = u && u.task;
    if (!t || (t.type !== 'gather' && t.type !== 'fish' && t.type !== 'shorefish')) return null;   // a station's crew is its work's, below
    const w = Units.workReport(u);
    if (!w || u.tUnit || u.tBld) return null;
    if (w.rate) return w.rate;
    // still on the way: the sum workReport makes once the hand stands at its work
    const spot = { x: (t.sx == null ? t.x : t.sx) + 0.5, y: (t.sy == null ? t.y : t.sy) + 0.5 };
    let res = 'food', n;
    if (t.type === 'gather') {
      const g = CFG.GATHER[S.map.terrain[MapGen.idx(t.x, t.y)]];
      if (!g) return null;
      res = g.res;
      n = g.rate * Units.dayLen() * Units.gatherMode(u) * (window.Cards ? Cards.gatherMult(u.owner, g.res) : 1);
    } else {
      n = (t.type === 'shorefish' ? CFG.SHORE_FISH.rate : CFG.FISH.rate) * Units.dayLen() * Units.gatherMode(u) *
        (window.Cards ? Cards.fishMult(u.owner) : 1);
    }
    return { res, n: n * Units.gatherYield(u.owner, spot) };
  },
  incomePerDay(res) {
    // ONE PASS EACH (the build 128 review, PERF-01): this runs four times a
    // second, so the station crews are grouped here, in the walk the hands
    // already take, and the homestead map is built once for every farm —
    // asked per station they cost a unit scan and a whole house x farm
    // rebuild apiece, superlinear in exactly the towns that farm the most.
    let hands = 0, boats = 0;
    const crews = {};
    for (const u of S.units) {
      if (u.owner !== 'P' || !u.task) continue;
      if (u.task.type === 'work') (crews[u.task.id] || (crews[u.task.id] = [])).push(u);
      const r = this.handRate(u);
      if (!r || r.res !== res) continue;
      if (Units.isVillager(u)) hands += r.n; else boats += r.n;
    }
    const works = {}, tc = Bld.tcOf('P');
    const tcBoost = tc && tc.level >= 3 && Bld.done(tc) ? 1.1 : 1, modeMult = G.modeCfg().output;
    let hs = null;
    for (const b of S.buildings) {
      if (b.owner !== 'P' || !Bld.done(b) || b.upgrading) continue;
      const out = Bld.lv(b).out;
      if (!out || !out[res]) continue;
      let crew = 1;
      if (Bld.def(b.key).needsWorker && !(crew = Math.min(Bld.workersActive(b, crews[b.id] || []), Bld.maxWorkers(b)))) continue;
      if (b.key === 'farm' && !hs) hs = Bld.homesteadMap();
      const mult = crew * Bld.nearBonus(b) * tcBoost * modeMult * Bld.homesteadMult(b, hs) * Bld.roadMult(b, 'yield', hs) *
        (window.Cards ? Cards.prodMult('P', b) : 1) * (window.Deck && Deck.mult ? Deck.mult('produce', 'P', b) : 1);
      works[b.key] = (works[b.key] || 0) + out[res] * mult;
    }
    const hall = works.tc || 0; delete works.tc;
    const gifts = { food: 0, wood: 0, stone: 0, gold: 0 };
    if (window.Cards && Cards.dailyExtras) Cards.dailyExtras('P', gifts);
    const gift = gifts[res] || 0;
    let total = hands + boats + hall + gift;
    for (const k in works) total += works[k];
    return { hands, boats, works, hall, gift, total };
  },
  /* THE FOOD RATE IS THE NET (PX-19) — and it does not flicker. What comes in
     less what is eaten, smoothed over about half a game day: an exponential
     average in GAME time, so a paused world holds it and a running one
     settles it, and a hand stepping between two tiles or a villager fleeing a
     wolf for a breath never turns the sign. A new world or a loaded save
     starts it afresh at the sum itself. UI-local, keyed on S, never saved. */
  NET_DAYS: 0.5,
  /* …and the bar's one food cue (build 154): the number turns red when the
     store will run dry within LOW_DAYS at the smoothed rate, and in a famine
     (mouths to feed and an empty store, or the famine already warned) — a
     falling larder with weeks in it stays plain, so the red is news. Ten days
     is about a hundred seconds: time to send hands to the fields. */
  LOW_DAYS: 10,
  foodLow(net, eat) {
    if (S._famineWarned || (eat > 0 && S.res.food <= 0)) return true;
    return net < -0.05 && S.res.food / -net < this.LOW_DAYS;
  },
  _net: new WeakMap(),       // world → { at, v }: keyed on S without keeping an old world alive
  smoothNet(x) {
    if (!S) return x;
    const now = S.day + (S.dayT || 0) / CFG.DAY_MS, m = this._net.get(S);
    if (!m || now < m.at) { this._net.set(S, { at: now, v: x }); return x; }
    m.v += (x - m.v) * (1 - Math.exp(-(now - m.at) / this.NET_DAYS));
    m.at = now;
    return m.v;
  },
  /* THE HUD'S NUMBERS EXPLAIN THEMSELVES (PX-18, tests/hud-info.mjs): a tap
     or a click on a chip says where its number comes from, in the rules' own
     numbers — the sums above, Units.foodUpkeep, Bld.popCap, CFG.DAY_MS. No
     popover: the game's own note (UI.init binds the chips). */
  chipNote(kind) {
    const f = v => String(Math.round(v * 10) / 10);
    const sg = v => { const r = Math.round(v * 10) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '±') + Math.abs(r); };
    const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    if (kind === 'pop') {
      const used = Units.popUsed('P'), cap = Bld.popCap('P'), tc = Bld.tcOf('P');
      const lv = tc ? tc.level : 1, ceil = CFG.TC_POP_CAP[lv - 1];
      return `Population ${used} of ${cap}: ` + (cap > used ? `houses and the hall make room for ${cap}, so ${cap - used} more can be trained.`
        : cap < ceil ? 'the town is full — build a house for more room.'
        : lv < CFG.TC_POP_CAP.length ? `the hall holds the town to ${ceil} — raise it a level for more room.`
        : `the town is full — the hall holds no more than ${ceil}.`);
    }
    if (kind === 'day') return `Day ${S.day}. A day lasts ${f(CFG.DAY_MS / 1000)} seconds; when it turns, the hall, farms and camps pay out and every mouth eats.`;
    const res = kind;
    if (!S.res || S.res[res] == null) return '';
    const inc = this.incomePerDay(res);
    const WORKS = { farm: 'farms', lodge: 'lodges', lumber: 'lumber camps', quarry: 'quarries', mine: 'mines' };
    const parts = [];
    if (inc.hall) parts.push('the hall ' + f(inc.hall));
    if (inc.hands) parts.push({ food: 'gatherers', wood: 'woodcutters', stone: 'stonecutters' }[res] + ' ' + f(inc.hands));
    if (inc.boats) parts.push('boats ' + f(inc.boats));
    for (const k in inc.works) parts.push((WORKS[k] || Bld.def(k).name.toLowerCase()) + ' ' + f(inc.works[k]));
    if (inc.gift) parts.push('your origin ' + f(inc.gift));
    const eat = res === 'food' ? Units.foodUpkeep('P') : 0, net = inc.total - eat;
    const come = parts.length ? ' Coming in: ' + list(parts) + '.' : ' Nothing comes in.';
    const head = res.charAt(0).toUpperCase() + res.slice(1) + ' ' + this.fmtFull(S.res[res]);
    if (res === 'food') {
      // a falling store says when it runs dry: the number the chip's red warns of
      const left = net < -0.05 ? S.res.food / -net : Infinity;
      const dry = left === Infinity ? '' : S.res.food <= 0 ? ' The store is empty.'
        : ` At this rate it runs out in ${left < 1 ? 'under a day' : 'about ' + Math.floor(left) + ' day' + (Math.floor(left) === 1 ? '' : 's')}.`;
      return `${head}: ${sg(net)} a day.` + come + ` Eaten: ${f(eat)}.` + dry;
    }
    if (!parts.length) return `${head}: nothing comes in — ` + { wood: 'send a villager to a forest.', stone: 'send a villager to the rocks.', gold: 'a villager can claim a gold seam.' }[res];
    return `${head}: ${sg(net)} a day.${come}`;
  },
  /* A SPENT TILE IS NEWS (PX-08, tests/hud-info.mjs). A hand whose tile runs
     out stands idle, and the line that says so was written to the chronicle
     alone. The first of a world now reaches the screen as a note; after it,
     at most one every IDLE_NOTE_DAYS game days, so a town whose tiles run out
     together hears it once. Units.update asks here for the line's level; the
     chronicle still gets every line. UI-local, keyed on S, never saved. */
  IDLE_NOTE_DAYS: 5,
  _idleNote: new WeakMap(),  // world → the game day its last idle note went out
  idleNote() {
    if (!S) return undefined;
    const now = S.day + (S.dayT || 0) / CFG.DAY_MS, at = this._idleNote.get(S);
    if (at != null && now >= at && now - at < this.IDLE_NOTE_DAYS) return undefined;
    this._idleNote.set(S, now);
    return 'note';
  },
  refresh(dt) {
    this.tickPlacement(dt);   // per-frame: edge scroll + ghost DOM must not wait on the throttle
    if (this.boxDrag) { try { this.boxSync(); } catch (e) {} }   // a box held on the ground follows the view
    if (typeof Feel !== 'undefined' && Feel.tick) { try { Feel.tick(dt); } catch (e) {} }   // the held keys, a glide, the pause veil
    this.refreshT -= dt;
    if (this.refreshT > 0) return;
    this.refreshT = 0.25;
    const food = this.fmtRes(S.res.food);
    const fEl = document.getElementById('rFood');
    fEl.textContent = food;
    /* THE NET RIDES THE NOTE, AND THE NUMBER WARNS (operator, build 154: "we
       still have to show the food stat, we just hide the addition of the food
       being consumed (ex. +35/d)"): the day's net — what comes in less what is
       eaten (PX-19), smoothed so a step between two tiles never flips it — is
       said by the chip's note (chipNote) and in its accessible name. The bar
       keeps one cue that costs no room: the number turns red when the store
       will run dry within LOW_DAYS at this rate, and in a famine as before. */
    const eat = Units.foodUpkeep('P'), inc = this.incomePerDay('food').total;
    const sm = this.smoothNet(inc - eat), n = Math.round(sm);
    const net = !eat && !inc ? '' : (n > 0 ? '+' + n : n < 0 ? '−' + -n : '±0') + ' a day';
    fEl.classList.toggle('low', this.foodLow(sm, eat));
    document.getElementById('rWood').textContent = this.fmtRes(S.res.wood);
    document.getElementById('rStone').textContent = this.fmtRes(S.res.stone);
    document.getElementById('rGold').textContent = this.fmtRes(S.res.gold);
    const pop = Units.popUsed('P') + '/' + Bld.popCap('P');
    document.getElementById('rPop').textContent = pop;
    this.paintDay();
    // the chips' names say their numbers too (role=button names itself by its label)
    const name = (id, s) => { const el = this._chipEl && this._chipEl[id]; if (el && el.getAttribute('aria-label') !== s) el.setAttribute('aria-label', s); };
    name('food', 'Food ' + food + (net ? ', ' + net : ''));
    name('wood', 'Wood ' + this.fmtRes(S.res.wood));
    name('stone', 'Stone ' + this.fmtRes(S.res.stone));
    name('gold', 'Gold ' + this.fmtRes(S.res.gold));
    name('pop', 'Population ' + pop.replace('/', ' of '));
    name('day', 'Day ' + S.day);
    try { this.tickHealTrips(); } catch (e) {}   // the party's hurt walking home to be mended
    this.refreshMenu();
    if (this.sel) this.refreshPanel();
  },

  _toastAt: {},
  // Popups are reserved for things that need attention NOW: danger alerts and
  // "why that didn't work" errors — both flagged `warn` — and the few notes a
  // player must see (below). A call with NO level is shown nowhere: not on
  // screen and not in the event log either (G.log is what writes the log), so
  // an order acknowledgement passes none and the screen stays calm.
  /* THREE LEVELS, not two. `warn` is the gate AND the styling, so anything
     that wanted to be SEEN had to look like an alarm: false = shown nowhere,
     true = the red danger stripe, and 'note' = shown in the game's own gold —
     for intel that matters (the rival's origin at the first in-game moment,
     Cards.announceRival), the instruction an armed mode gives, and news the
     player cannot see happen — but is not a warning.
     A REFUSAL IS READ, AND A REPEAT ANSWERS (tests/feedback.mjs, PX-06): a
     toast holds for its words (max(3.2 s, 1.2 s + 0.26 s a word) — the day-
     one station refusals run 24–31 words), and the six-second collapse
     ("House under attack!" ×9 → one, UI._toastAt) applies only when the
     caller asks for it with `dedupe` — G.log does, for every game event. A
     refusal answering the player's own tap always shows: a repeat of one
     still on screen REPLACES it with one fresh node, and a warning's repeat
     shakes (a note's never does), so a second tap never reads as dead.
     Every toast shows the moment it is asked for (a held answer reads as a
     dead tap, the tap contract's rule 4). Every map here is UI-local, keyed
     on S. */
  _toastEl: null,     // message key → the node on screen (a repeat replaces it)
  _toastS: null,
  toast(msg, warn, ms, dedupe) {
    if (!warn || msg == null) return null;
    msg = String(msg);
    const key = msg.replace(/\d+/g, '#');
    const now = performance.now();
    if (dedupe && now - (this._toastAt[key] || -1e9) < 6000) return null;
    this._toastAt[key] = now;
    if (!this._toastEl || this._toastS !== S) { this._toastS = S; this._toastEl = new Map(); }
    return this._showToast(msg, warn, ms, key, dedupe);
  },
  _showToast(msg, warn, ms, key, dedupe) {
    const box = document.getElementById('toasts');
    if (!box) return null;
    const alarm = warn !== 'note';
    const words = msg.trim().split(/\s+/).length;
    const hold = ms || Math.max(3200, 1200 + 260 * words);
    const old = this._toastEl.get(key);
    const repeat = !!(old && old.isConnected);
    if (repeat) old.remove();
    const el = document.createElement('div');
    // the shake answers a REFUSAL's second tap: a warning the player's own act
    // raised (no collapse asked for) — never a note, never the world's news
    el.className = 'toast' + (alarm ? ' warn' : '') + (repeat && warn === true && !dedupe ? ' shake' : '');
    this.iconText(el, msg);   // a price in it wears the bar's own goods (UI.iconHtml)
    box.appendChild(el);
    this._toastEl.set(key, el);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(() => { el.style.opacity = '0'; }, hold);
    setTimeout(() => { el.remove(); if (this._toastEl && this._toastEl.get(key) === el) this._toastEl.delete(key); }, hold + 700);
    return el;
  },
  /* THE OPEN VIEW (PX-17): is this world point on the part of the screen the
     player can actually see — under the top bar, above the bottom bar (and
     its tab), inside the sides, by 0.3 tile of margin? R.onScreen counts the
     ground under the bars as seen, which is why news of a building finished
     beneath the open panel never reached anyone. The bars are read live: it
     is asked only when a work finishes or a unit is trained. */
  inOpenBand(wx, wy) {
    if (!window.R || !R.cv || !R.cam) return true;
    const cv = R.cv.getBoundingClientRect();
    const z = R.cam.z, m = 0.3 * CFG.TILE * z;
    const sx = cv.left + (wx * CFG.TILE - R.cam.x) * z;
    const sy = cv.top + (wy * CFG.TILE - R.cam.y) * z;
    const rect = id => { const el = document.getElementById(id); const r = el && el.getBoundingClientRect(); return r && r.height > 0 ? r : null; };
    const tb = rect('topbar'), bb = rect('bottombar'), tg = rect('bmToggle');
    const top = Math.max(cv.top, tb ? tb.bottom : cv.top);
    const bottom = Math.min(cv.bottom, bb ? bb.top : cv.bottom, tg ? tg.top : cv.bottom);
    return sx >= cv.left + m && sx <= cv.right - m && sy >= top + m && sy <= bottom - m;
  },

  /* ---------------- HUD buttons (menus live in the Screens shell) ---------------- */
  bindButtons() {
    document.getElementById('bmToggle').addEventListener('click', () => {
      // a selected non-villager: the toggle is a single panel minimize, not the
      // Build menu (which it can't use). Villagers / no-selection keep the Build toggle.
      if (this.panelMinMode()) this.togglePanelMin();
      else this.setMenuCollapsed(!this.menuCollapsed);
    });
    for (const id of ['miniToggle', 'mapBtn'])
      document.getElementById(id).addEventListener('click', () =>
        this.setMiniCollapsed(!this.miniCollapsed));
    /* THE ONE MENU (build 214 — the operator: "collapse the pause menu and the
       settings menu into a single menu… we don't need two buttons"): the gear
       opens it, and it pauses the world while it is up (Screens.onPaused).
       The ⏸ that sat beside it is gone; Space still pauses under the veil. */
    document.getElementById('btnMenu').addEventListener('click', () => Screens.show('paused'));
    // its gear is the header's own picture (assets/ui/hud/gear.png, build 217)
    // the frame's corners and the BUILD banner (vectors, at the screen's own pixels)
    this.dressBottom();
  },
  /* the carved frame's dress: the settings page's corner ornament at the two
     top corners, and the BUILD banner over an open build panel — built once */
  dressBottom() {
    const bar = document.getElementById('bottombar');
    if (!bar || bar._dressed) return;
    bar._dressed = true;
    if (typeof SettingsPage !== 'undefined' && SettingsPage.cornerSvg)
      for (const [c, fx] of [['tl', 0], ['tr', 1]]) {
        const i = document.createElement('i'); i.className = 'bmC ' + c; i.setAttribute('aria-hidden', 'true');
        i.innerHTML = SettingsPage.cornerSvg('bmc' + c, fx, 0);
        bar.insertBefore(i, bar.firstChild);
      }
    const ban = document.createElement('div'); ban.id = 'bmBanner'; ban.setAttribute('aria-hidden', 'true');
    ban.innerHTML = this.bannerSvg(176, 38, 'bmb') + `<b><img src="${this.HUD_ART}build.png?v=1" alt="">Build</b>`;
    bar.insertBefore(ban, bar.firstChild);
    this.syncBottomToggle();
  },
  /* A BANNER (the mockup's ribbon over a panel): a dark plate with pointed
     ends, a dark edge, a gold rim and a hairline inside it, a stud at each
     end — vectors at the box's own size, shared by the build panel and the
     cards' sheet (js/deckui.js) */
  bannerSvg(w, h, id) {
    const p = 13, m = h / 2;
    const pts = (i) => `${i},${m} ${p + i * 0.6},${i} ${w - p - i * 0.6},${i} ${w - i},${m} ${w - p - i * 0.6},${h - i} ${p + i * 0.6},${h - i}`;
    return `<svg viewBox="-2 -2 ${w + 4} ${h + 4}" aria-hidden="true" focusable="false"><defs>` +
      `<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3618"/><stop offset=".5" stop-color="#2c2012"/><stop offset="1" stop-color="#1c140b"/></linearGradient>` +
      `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".45" stop-color="#e2b24c"/><stop offset="1" stop-color="#8f6418"/></linearGradient></defs>` +
      `<polygon points="${pts(0)}" fill="url(#${id}f)" stroke="#0b0704" stroke-width="4" stroke-linejoin="round"/>` +
      `<polygon points="${pts(1.5)}" fill="none" stroke="url(#${id}g)" stroke-width="2" stroke-linejoin="round"/>` +
      `<polygon points="${pts(4.5)}" fill="none" stroke="#f3d27a" stroke-opacity=".35" stroke-width="1" stroke-linejoin="round"/>` +
      `<path d="M${p + 4},${m} l4,-4 4,4 -4,4z M${w - p - 4},${m} l-4,-4 -4,4 4,4z" fill="url(#${id}g)" stroke="#0b0704" stroke-width=".9"/></svg>`;
  },

  /* THE DAY'S PLATE (UI.refresh): "Day" in its own span (.dW) — it stands
     down on the narrowest phones and on a second row the armies and the
     running cards crowd — the number never; the moon by night (R.dayPhase's
     k, the dusk tint's own). Written only when the day moves. */
  paintDay() {
    const dEl = document.getElementById('rDay');
    if (!dEl || !window.S) return;
    if (dEl._d !== S.day || dEl.textContent !== 'Day ' + S.day) { dEl._d = S.day; dEl.innerHTML = '<span class="dW">Day </span>' + S.day; }
    const night = !!(window.R && R.dayPhase && R.dayPhase().k > 0.35);
    if (dEl.classList.contains('night') !== night) dEl.classList.toggle('night', night);
  },
  showEnd(win, msg) { Screens.showEnd(win, msg); },
};
