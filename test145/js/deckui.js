"use strict";
/* THE CARD SYSTEM — the in-game deck (tests/deck-ui.mjs): the HUD button,
   the bottom sheet that pauses the world, the closer look, targeting, the
   play animation and the timers of the cards still running.

   NOTHING HERE EXISTS UNTIL IT IS WANTED. With the switch off (Deck.on()
   false) G.frame never calls in, so there is no DOM, no CSS, no listener and
   no per-frame work at all. With it on, the chrome is BUILT on the first
   frame of a real game — never on the title's demo world — and every layer
   carries the body.ingame gate, so a shell screen covers it for free.

   THE CARD IS TAKEN ONLY BY Deck.play, and Deck.play is called exactly as the
   burst LANDS. Everything before that is theatre: the sheet, the lift, the
   aim and the flight can all be called off and the card was never touched.
   A refusal at the landing hands it back in as many words.

   THE DECK HOLDS THE PAUSE, AND GIVES BACK ONLY ITS OWN. Opening the sheet
   pauses the world; aiming keeps it paused; the world resumes the instant a
   card's effect begins, or when the deck is put away. What was there before
   is restored — but only if the pause is still the one the deck set: a
   player who pressed ▶ while aiming keeps the world running, and a screen
   that took over (the pause menu, the end) owns the pause from then on.

   Render state only: nothing here is ever in S or a save (the R.collapses
   rule). onWorldChange() drops all of it from newGame and loadJSON. */
const DeckUI = {
  /* ---------------- the feel lives in these numbers ---------------- */
  SHEET_MS: 220,          // the sheet slides up, with a little overshoot
  LIFT_MS: 150,           // a card lifts out of the row for a closer look
  // the PLAY: the card flies to the centre, flares in its tier colour, then
  // bursts toward what it changes. The effect lands at FLY+FLARE+BURST, and
  // the last of the light is gone AFTER later: 880 ms by design, which keeps
  // a third of a second in hand under the 1.2 s bar (pinned, measured) — a
  // dpr-3 page measured ~250 ms later than a dpr-1 one, its first frame dear
  FLY_MS: 210, FLARE_MS: 220, BURST_MS: 220, AFTER_MS: 230,
  // a player who asks for less motion keeps every piece of information —
  // the card shown, its glow, the toast, the number ticking — and no travel
  CALM: { in: 140, flare: 200, out: 110, after: 220 },
  /* a card whose act draws a MONSTER (its `art`, js/deckfx*.js) lands only
     once the monster's strips are in — up to this long past the flight's
     end, so an act whose art is merely LATE never opens on the procedural
     stand-in. The strips were asked for, high, the moment the card was held
     (Deck.wantArt), so the wait is a backstop that almost never runs. */
  ART_WAIT_MS: 600,
  TICK_MS: 320,           // a resource number counting up to its new value
  PAY_MS: 6000,           // a held number's failsafe: the bar catches up if the goods never land
  SPRING: 'cubic-bezier(.2,1.35,.4,1)',   // springy, with overshoot
  OUT: 'cubic-bezier(.55,0,.85,.35)',     // a launch: slow, then gone

  built: false,
  el: null,               // {btn, badge, timers}
  sheet: null,            // {root, back, panel, row, count, hint}
  open: false,            // the sheet is up
  lifted: null,           // {id, cell, layer, big, why, play}: the card held up for a closer look
  aim: null,              // targeting mode: {id, x, y, set, ok, warn, armed, …}
  playing: null,          // a play sequence in flight: {id, world, layer, dest}
  _pause: null,           // {was, world}: the pause the deck is holding
  _chips: null,           // timer id -> {el, cv, lab, n (ring cells lit), left, col, cat}
  _ticks: [],             // resource numbers counting up after a landing
  _later: [],             // the play sequence's timeouts, cancelled by reset()
  _t: 0,                  // the timers' 0.25 s cadence

  /* ---------------- is there a game to wear chrome for ---------------- */
  // the same test Screens.show uses for body.ingame, read from state rather
  // than the DOM so it costs nothing per frame
  live() {
    return typeof S !== 'undefined' && !!S && !!S.map && !S.over &&
      !!window.Screens && Screens.current === 'playing' && !Screens._demo;
  },
  // the deck has the floor: the rival's intel waits (Screens.modalUp) and
  // the toasts ride above the sheet
  hasFloor() { return this.open || !!this.aim || !!this.playing; },
  _calm() {
    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  },

  /* THE LESSON HAS THE FLOOR (operator ruling 12): while the journey holds
     the deck back (Deck.lessonHolds — its first game) the deck is not in the
     game — no button, no timers, no sheet — because a first game already has
     more to read than it can hold. The starter hand still lands
     (ensureStarter, the title already dealt it). The moment the lesson lets
     go the deck walks in, in that same run, and Mira names it. */
  lessonHides() {
    // one predicate, in deck.js beside the door that refuses on it (guarded on
    // the method it calls: a cached older deck.js must stand down, not throw)
    return !!(window.Deck && Deck.lessonHolds && Deck.lessonHolds());
  },
  _shy: false,             // the chrome is built but stood down for the lesson
  _waited: false,          // this world kept the deck back: it ARRIVES when the lesson lets go
  _starter: false,         // the starter hand has been asked for this session

  /* called from G.frame, only while Deck.on() */
  frame(dt) {
    // a cinema cut that stopped being drawn (its show cut short) gives the
    // toasts their place back (guarded on the method it calls)
    const AF = window.Deck && Deck.armyFx;
    if (AF && AF._cine && AF.cineToasts && performance.now() - AF._cineAt > 250) AF.cineToasts(0);
    if (!this.live()) {
      // a screen took over (the pause menu, the end): drop the deck where it
      // stands — that screen owns the pause now, and the card was never taken
      if (this.hasFloor() || this._ticks.length) this.reset();
      return;
    }
    if (this.lessonHides()) {
      if (!this._starter) { this._starter = true; Deck.ensureStarter(); }
      if (this.built && !this._shy) this._stand(false);
      this._waited = true;
      return;
    }
    if (!this.built) this.build();
    if (this._shy) this._stand(true);
    if (this._waited) { this._waited = false; this._arrive(); }
    if (this.aim) this._aimPlace();
    // a card's dragon on the wing borrows the view to take the beast in
    // (js/deckfx.js, dragonfire.cam — guarded on the method it calls)
    const DF = Deck.FX && Deck.FX.dragonfire;
    if (DF && DF.cam) DF.cam(dt);
    if (this._ticks.length) this._tickNumbers();
    if ((this._t -= dt) > 0) return;
    this._t = 0.25;
    this._timers();
  },

  /* a new world, or a loaded one: nothing of the old run's deck survives it.
     The world change sets its own pause, so the deck's hold is dropped
     without being "given back" into a game it never paused. */
  onWorldChange() {
    this._waited = false;
    this._cells = {};   // a new run's cards are asked afresh what they can do
    if (!this.built) return;
    this.reset();
    if (this._shy) this._stand(true);   // a new world starts with the deck in it
    for (const id in this._chips) this._chips[id].el.remove();
    this._chips = {};
    this._fitChips();
    this.syncBadge();
  },

  // stand the chrome down for the lesson, or bring it back
  _stand(on) {
    if (!this.el) return;
    this._shy = !on;
    if (!on) this.reset();
    this.el.btn.style.display = on ? '' : 'none';
    this.el.timers.style.display = on ? '' : 'none';
    if (on) { this.syncBadge(true); this._fitChips(); this._warm(); }
  },
  /* coming in mid-run, the deck ARRIVES: the button drops into the bar with
     a pop, so the eye has found it before the lesson names it */
  _arrive() {
    if (!this.el) return;
    this.arrivedAt = performance.now();
    if (!this._calm() && this.el.btn.animate) {
      this.el.btn.animate([{ transform: 'translateY(-14px) scale(.4)', opacity: 0 }, { transform: 'translateY(2px) scale(1.18)', opacity: 1, offset: 0.6 },
        { transform: 'none', opacity: 1 }], { duration: 420, easing: this.SPRING });
      this._arriveFlare();
    }
    UI.cue('ok');
  },
  /* …AND IT IS EARNED, NOT JUST THERE: as the button lands, a ring of gold
     sparks bursts off it — the play sequence's own flare, in the deck's
     gold, for one beat — and its icon flashes white-gold. Round sparks with
     a fine ink edge, thrown out on an easing curve at the screen's own
     resolution (the operator's ruling, 2026-10-27, above _px); each shrinks
     away solid rather than fading (a fading gold over the meadow is olive).
     Lives on the body for a second, then is gone: nothing outlasts the beat. */
  _arriveFlare() {
    const r = this.el.btn.getBoundingClientRect();
    if (!r.width) return;
    const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
    const host = document.createElement('i');
    host.className = 'dkArrive';
    host.style.left = cx + 'px'; host.style.top = cy + 'px';
    const N = 14, PAL = ['#ffd45e', '#fff0b0', '#e8c15a', '#c98446'];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + (i & 1 ? 0.12 : 0), big = !(i % 3);
      const d = 26 + (i % 4) * 7, sz = big ? 6 : 4;
      const sq = document.createElement('i');
      sq.style.width = sq.style.height = sz + 'px';
      sq.style.background = PAL[i % PAL.length];
      sq.style.margin = (-sz / 2) + 'px 0 0 ' + (-sz / 2) + 'px';
      host.appendChild(sq);
      // the ring is born OUTSIDE the button (a spark over the gold icon is
      // gold on gold) and thrown clear of it
      const at = (r, k) => `translate(${(Math.cos(a) * r).toFixed(1)}px,${(Math.sin(a) * r).toFixed(1)}px) scale(${k})`;
      sq.animate([{ transform: at(16, 1), opacity: 1 }, { transform: at(d, 1), opacity: 1, offset: 0.6 },
        { transform: at(d * 1.3, 0), opacity: 1 }],
        { duration: 640, delay: 200, easing: 'cubic-bezier(.2,.6,.35,1)', fill: 'both' });
    }
    document.body.appendChild(host);
    const ico = this.el.btn.querySelector('.dkIco');
    if (ico && ico.animate) ico.animate([{ filter: 'none' }, { filter: 'brightness(1.9) sepia(.6)', offset: 0.3 }, { filter: 'none' }],
      { duration: 520, delay: 160, easing: 'ease-out' });
    setTimeout(() => host.remove(), 1100);
  },

  reset() {
    for (const t of this._later) clearTimeout(t);
    this._later = [];
    for (const id of ['dkInsp', 'dkAim', 'dkAimBar', 'dkFly']) {
      const e = document.getElementById(id);
      if (e) e.remove();
    }
    if (this.sheet) {
      for (const a of this.sheet.root.getAnimations({ subtree: true })) a.cancel();
      this.sheet.root.classList.remove('on');
      this.sheet.panel.style.transform = '';
    }
    if (this.lifted && this.lifted.cell) this.lifted.cell.classList.remove('dkOut');
    if (this.sheet) this.sheet.root.classList.remove('dkLifted');
    this.open = false; this.lifted = null; this.aim = null; this.playing = null;
    this._pause = null;
    this._finishTicks();
    this._floor();
  },

  /* ---------------- the chrome, built once ---------------- */
  build() {
    this.built = true;
    this.css();
    this._starter = true;
    Deck.ensureStarter();   // the three Stone cards every new collection starts with (once, ever)
    /* THE BUTTON SITS IN THE TOP BAR'S SECOND ROW, before ⏸ — the one slot
       that fits every phone and the desktop's single-row bar without moving
       anything (measured in the UI survey: the gap between the tribe and the
       day is 110px even at 320). It is the HUD's own 44×34 button, because a
       44px-tall one grows the bar and R.topReserve has already latched its
       height; an invisible ::after takes the touch target to 44px instead. */
    /* …before the ONE menu (build 214: the ⏸ it sat before is gone — the menu
       pauses), and it wears the HUD's drawn picture of a hand of cards
       (assets/ui/hud/cards.png, like the map and the menu beside it) */
    const menu = document.getElementById('btnMenu');
    const row = menu.parentNode;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'iconbtn';
    btn.id = 'deckBtn';
    btn.setAttribute('aria-label', 'Cards');
    btn.innerHTML = '<img class="hic dkIco" src="assets/ui/hud/cards.png?v=2" alt="" draggable="false" decoding="async"><b class="dkBadge"></b>';
    row.insertBefore(btn, menu);
    btn.addEventListener('click', () => this.toggle());
    // the timers of the cards still running ride the second row's middle,
    // after the saved armies, between the day and the buttons (build 218:
    // nothing that comes or goes there moves the day); empty, the strip
    // takes no space at all (:empty)
    const tm = document.createElement('span');
    tm.id = 'dkTimers';
    const mid = document.getElementById('hudMid');
    if (mid) mid.appendChild(tm);
    else row.insertBefore(tm, document.getElementById('rDay'));
    this.el = { btn, badge: btn.querySelector('.dkBadge'), timers: tm };
    this._chips = {};
    Deck.onChange(() => this._changed());
    // the row's room changes with the window (and the page-fit's own measure)
    const refit = () => this._fitChips();
    window.addEventListener('resize', refit);
    window.addEventListener('cf-fit', refit);
    // installed ONCE and gated on state, like placement's own keys
    document.addEventListener('keydown', e => this._key(e));
    this.syncBadge(true);
    // the monsters' art for every card the player HOLDS, at the front of the wire
    if (Deck.wantArt) Deck.wantArt();
    this._warm();   // the faces, built ahead in idle time
  },

  /* THE DECK'S PICTURE, not an emoji (the title menu's rule, boot.mjs
     theMenuIsDrawnNotTyped): a bronze card behind a gold one, and the gold
     one is drawn AS A CARD — a little sky with a sun over a hill in its art
     window and a dark name plate under it (a gem in the middle read as a
     "+" at this size). It is CHROME, so it is DRAWN, never blown-up pixel
     art (the operator's ruling: UI chrome at the device's own resolution) —
     a smooth vector, the same picture wherever the deck is shown: the HUD
     button, the empty sheet, and the reward screen's corner, score line and
     deck tile (DeckScreens.DECK_SVG). It carries NO ids: an inline SVG's
     gradient is looked up document-wide, and the first copy may sit inside
     a hidden bar — so the light and shade are flat fills at an opacity. */
  deckIcon(cls) {
    return `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 48 48" aria-hidden="true">` +
      // the bronze card behind, turned a little
      '<g transform="rotate(-11 20 24)"><rect x="6" y="6" width="25" height="34" rx="2.8" fill="#c98446" stroke="#140d06" stroke-width="1.6"/>' +
        '<rect x="9.2" y="9.2" width="18.6" height="27.6" rx="1.4" fill="#5c3a1c" stroke="#2a1a0a" stroke-width=".7"/>' +
        '<path d="M7.6 8.6 Q7.6 7.4 8.8 7.4 L28.6 7.4" fill="none" stroke="#ffd9b0" stroke-opacity=".55" stroke-width="1" stroke-linecap="round"/></g>' +
      // the gold card in front: its frame, lit from the top left
      '<rect x="15" y="10.5" width="26" height="35" rx="2.8" fill="#e8c15a" stroke="#140d06" stroke-width="1.6"/>' +
      '<path d="M16.6 43.6 L39.4 12.2 L39.4 44.6 Q39.4 45.2 38.6 45.2 L17.2 45.2 Z" fill="#7a4e12" fill-opacity=".28"/>' +
      '<path d="M16.8 13 Q16.8 12.2 17.8 12.2 L38.4 12.2" fill="none" stroke="#fff6d6" stroke-opacity=".8" stroke-width="1" stroke-linecap="round"/>' +
      // the art window: sky, sun, hill
      '<rect x="18" y="13.8" width="20" height="17.8" rx="1" fill="#6f9fd6" stroke="#5a3a10" stroke-width=".8"/>' +
      '<rect x="18.4" y="22" width="19.2" height="9.2" fill="#b5d6f2" fill-opacity=".55"/>' +
      '<circle cx="32" cy="19.4" r="5.4" fill="#ffd45e" fill-opacity=".35"/><circle cx="32" cy="19.4" r="2.8" fill="#ffe58a"/>' +
      '<path d="M18.4 31.2 L18.4 26.2 Q24 21.6 29.5 25.4 Q33.5 23 37.6 26.6 L37.6 31.2 Z" fill="#5c7a3a"/>' +
      '<path d="M18.4 26.2 Q24 21.6 29.5 25.4 Q33.5 23 37.6 26.6" fill="none" stroke="#a6c872" stroke-width=".9"/>' +
      // the name plate
      '<rect x="18" y="34" width="20" height="8.6" rx="1.2" fill="#2c2318" stroke="#120a04" stroke-width=".6"/>' +
      '<path d="M21.4 38.3 L34.6 38.3" stroke="#e8c15a" stroke-opacity=".8" stroke-width="1.2" stroke-linecap="round"/></svg>';
  },
  get STACK_SVG() { return this.deckIcon('dkIco'); },

  syncBadge(quiet) {
    if (!this.el) return;
    const n = Deck.total(), b = this.el.badge;
    const was = +b.dataset.n || 0;
    b.dataset.n = n;
    b.textContent = n > 99 ? '99+' : String(n);
    this.el.btn.classList.toggle('empty', !n);
    this.el.btn.setAttribute('aria-label', n ? `Your cards (${n})` : 'Your cards');
    // a card gained pops the badge: you can see the count go up
    if (!quiet && n > was && !this._calm() && b.animate)
      b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)', offset: 0.4 }, { transform: 'scale(1)' }],
        { duration: 320, easing: this.SPRING });
  },
  _changed() {
    this.syncBadge();
    // the collection moved under an open sheet (a sync, a grant): show it,
    // unless a card is held up — re-rendering would pull the row from under it
    if (this.open && !this.lifted) this.render();
    else if (!this.open) this._warm();
  },

  _key(e) {
    if (!this.live()) return;
    if (e.key === 'Escape') {
      if (this.playing) return;
      if (this.aim) this.endAim();
      else if (this.lifted) this.putBack();
      else if (this.open) this.closeSheet();
      else return;
      e.preventDefault();
    } else if (e.key === 'Enter' && !this.playing && (this.aim || this.lifted)) {
      if (this.aim) {
        // Enter commits the hovered tile, as a click on it would
        if (this.aim.hover && !this.aim.set) { this.aim.set = true; this._aimSync(); }
        this.confirmAim();
      } else this.play(this.lifted.id);
      e.preventDefault();
    }
  },

  /* ---------------- the pause the deck holds ---------------- */
  // re-asserted on every step (sheet, aim, flight) but what was there is
  // remembered only the first time: a ▶ pressed while aiming lets the world
  // run, the flight holds it still for its second, and the landing gives the
  // player's running world back
  _hold() {
    if (!this._pause) this._pause = { was: !!S.paused, world: S };
    // the player pressed ▶ while the deck held the world (aiming): THAT is
    // the state the landing gives back, not the pause found at the start
    else if (S.paused === false) this._pause.was = false;
    S.paused = true;
    this._pauseBtn();
  },
  _release() {
    const p = this._pause;
    this._pause = null;
    if (!p || p.world !== S) return;
    // only OUR pause is given back: if something else moved it meanwhile —
    // the player's own Space while aiming — the deck does not overrule it
    if (S.paused === true) S.paused = p.was;
    this._pauseBtn();
  },
  _pauseBtn() {
    const b = document.getElementById('btnPause');
    if (b) b.textContent = S.paused ? '▶' : '⏸';
  },
  // body classes: dk-floor lifts the toasts over the deck's layers (a
  // refusal said under the sheet's dim is a refusal nobody reads); dk-aiming
  // stands the bottom bar down while the reticle has the ground
  _floor() {
    const c = document.body.classList;
    c.toggle('dk-floor', this.hasFloor());
    c.toggle('dk-aiming', !!this.aim);
    // …but a LIFTED card has the screen: the toasts step back under the
    // inspector rather than over the card's corner and text (playtest g2)
    c.toggle('dk-lifted', !!this.lifted);
  },

  /* ---------------- THE SHEET ---------------- */
  toggle() {
    if (this.playing || !this.live()) return;
    if (this.aim) { this.endAim(true); this.openSheet(); return; }   // back to the deck, card still in hand
    if (this.open) this.closeSheet(); else this.openSheet();
  },

  openSheet() {
    if (this.open || this.playing || !this.live() || this.lessonHides()) return;
    if (UI.exitPlacement) UI.exitPlacement();   // a ghost under the sheet would be two modes at once
    this._hold();
    this.open = true;
    if (!this.sheet) this._buildSheet();
    const s = this.sheet;
    this.render();
    if (Deck.wantArt) Deck.wantArt();   // a held monster's art, if it is not in yet
    // a closing slide still running is cancelled BEFORE the sheet is shown:
    // asked of a shown sheet, getAnimations() forces the whole row's style
    // in the tap (measured 44ms of a first open)
    for (const a of s.root.getAnimations({ subtree: true })) a.cancel();
    s.root.classList.add('on');
    if (this._calm()) {
      s.back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      s.panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    } else {
      s.back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
      s.panel.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(-7px)', offset: 0.72 }, { transform: 'none' }],
        { duration: this.SHEET_MS, easing: 'cubic-bezier(.25,.8,.4,1)' });
      // the cards deal in behind it, left to right
      s.row.querySelectorAll('.dkCell').forEach((c, i) => {
        if (i < 9) c.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }],
          { duration: 200, delay: 60 + i * 28, easing: this.SPRING, fill: 'backwards' });
      });
    }
    this._floor();
    UI.cue('ok');
  },

  // keep: the world stays paused (the card is going on to be aimed or played);
  // fromY: a pull-down hands the panel over from where the finger left it
  closeSheet(keep, fromY) {
    if (!this.open) return;
    this.open = false;
    this.putBack(true);
    const s = this.sheet;
    for (const a of s.root.getAnimations({ subtree: true })) a.cancel();
    const ms = this._calm() ? 140 : 180;
    s.back.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
    const out = s.panel.animate(this._calm() ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ transform: fromY ? `translateY(${fromY}px)` : 'none' }, { transform: 'translateY(100%)' }],
      { duration: ms, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });
    s.panel.style.transform = '';
    // hidden when the slide ends — or by the failsafe, if the frame that
    // would end it never comes (an animated removal always has one)
    const hide = () => {
      if (this.open) return;
      s.root.classList.remove('on');
      for (const a of s.root.getAnimations({ subtree: true })) a.cancel();
    };
    out.finished.then(hide, () => {});
    this._after(ms + 120, hide);
    if (!keep) this._release();
    this._floor();
  },

  _buildSheet() {
    const root = document.createElement('div');
    root.id = 'dkSheet';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Your cards');
    root.innerHTML =
      '<div class="dkBack"></div>' +
      '<div class="dkPanel">' +
        '<div class="dkGrab"><i class="dkGrip"></i>' +
          '<div class="dkHead"><b class="dkTitle">Your Cards</b><span class="dkCount"></span>' +
          '<div class="dkTiers" role="tablist" aria-label="Jump to a tier"></div>' +
          '<button type="button" class="iconbtn dkClose" aria-label="Close">✕</button></div>' +
        '</div>' +
        '<div class="dkRow"></div>' +
        '<p class="dkHint"></p>' +
      '</div>';
    document.body.appendChild(root);
    const q = s => root.querySelector(s);
    /* THE SHEET WEARS THE BUILD PANEL'S FRAME (build 214 — the operator: "we
       should replicate this higher quality look and feel with the card menu
       that pops up at the bottom as well"): the CARDS banner on its top edge
       (UI.bannerSvg, the build panel's own), the settings page's corners and
       the carved trim; the ✕ a plate on the frame's right corner */
    if (typeof UI !== 'undefined' && UI.bannerSvg) {
      const pn = q('.dkPanel');
      const ban = document.createElement('div'); ban.className = 'dkBanner'; ban.setAttribute('aria-hidden', 'true');
      ban.innerHTML = UI.bannerSvg(176, 38, 'dkb') + '<b><img src="assets/ui/hud/cards.png?v=2" alt="">Cards</b>';
      pn.insertBefore(ban, pn.firstChild);
      if (typeof SettingsPage !== 'undefined' && SettingsPage.cornerSvg)
        for (const [c, fx] of [['tl', 0], ['tr', 1]]) {
          const i = document.createElement('i'); i.className = 'dkC ' + c; i.setAttribute('aria-hidden', 'true');
          i.innerHTML = SettingsPage.cornerSvg('dkc' + c, fx, 0);
          pn.insertBefore(i, pn.firstChild);
        }
      q('.dkClose').classList.add('hplate');
    }
    this.sheet = { root, back: q('.dkBack'), panel: q('.dkPanel'), row: q('.dkRow'), count: q('.dkCount'), hint: q('.dkHint'), grab: q('.dkGrab'),
      tiers: q('.dkTiers') };
    q('.dkBack').addEventListener('click', () => this.closeSheet());
    q('.dkClose').addEventListener('click', () => this.closeSheet());
    // a tier's gem jumps the row to that tier's cards
    this.sheet.tiers.addEventListener('click', e => {
      const b = e.target.closest('.dkTier');
      if (b) this.jumpTier(b.dataset.tier);
    });
    // a mouse wheel scrolls the row sideways — a desktop has no thumb to swipe it
    const row = this.sheet.row;
    row.addEventListener('wheel', e => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { row.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    // the gem of the tier in view is lit as the row moves (one read a frame at most)
    let raf = 0;
    row.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; this._litTier(); }); }, { passive: true });
    this._dragToClose(this.sheet.grab, this.sheet.panel);
  },

  /* PULL IT DOWN TO PUT IT AWAY: the grip and the header follow the finger,
     and a pull past 70px (or a flick) closes the sheet; less springs back */
  _dragToClose(grab, panel) {
    let d = null;
    grab.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      d = { id: e.pointerId, y: e.clientY, t: performance.now(), dy: 0 };
      grab.setPointerCapture(e.pointerId);
    });
    grab.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      d.dy = Math.max(0, e.clientY - d.y);
      panel.style.transform = d.dy ? `translateY(${d.dy}px)` : '';
    });
    const up = e => {
      if (!d || e.pointerId !== d.id) return;
      const fast = d.dy / Math.max(1, performance.now() - d.t) > 0.6;
      const dy = d.dy;
      d = null;
      panel.style.transform = '';
      if (dy > 70 || (fast && dy > 24)) this.closeSheet(false, dy);
      else if (dy > 0 && panel.animate)
        panel.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 200, easing: this.SPRING });
    };
    grab.addEventListener('pointerup', up);
    grab.addEventListener('pointercancel', up);
  },

  /* the faces are whole multiples of device pixels (Deck.fit), so the size
     asked for is only ever a target. A dpr that is not a whole number can
     halve it (a 118px ask at 2.625 floors to 67), so a row card that came
     out under 80% of the ask steps up one multiple instead. +0.01 keeps
     Deck.face's own floor from rounding a third-pixel width down a step. */
  _faceW(want, grow) {
    let f = Deck.fit(want);
    if (grow && f.w < want * 0.8) {
      const dpr = Math.max(1, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
      f = Deck.fit((f.k + 1) * Deck.W / dpr + 0.01);
    }
    return f.w + 0.01;
  },
  _rowW() {
    const vw = document.documentElement.clientWidth || 390;
    return this._faceW(vw >= 900 ? 150 : Math.max(96, Math.min(126, vw * 0.3)), true);
  },

  /* GROUPED BY TIER, HIGHEST FIRST: the rarest cards are the first thing
     the sheet shows, and a tier's name sits over its own cards in its own
     colour. A card that cannot be played now is greyed, with the reason
     under it — the same words a PLAY tap would answer with.

     A FULL DECK IS 36 CARDS IN ONE ROW (playtest g2: about nine swipes on a
     390px phone to reach the bronze ones), so the sheet's head carries the
     tiers — and a tap on one jumps the row to that tier (jumpTier); the tab
     of the tier in view is lit as the row moves (_litTier).

     THE TIERS ARE TABS, NAMED, ACROSS THE WHOLE SHEET (build 215 — the
     operator, on build 214's gems huddled at the right: "I just don't like
     the UI of clicking the different colors for the different card groups
     plus it leaves a bunch of excess space on the left-hand side… a design
     update that helps you navigate the card menu"): all five tiers, highest
     first, each the HUD's plate with its gem, its count and its NAME in its
     own colour; one the deck holds none of sits dim and cannot be tapped,
     so the ladder reads the same every time. The tab says which tier is in
     view, so the row carries no heading of its own: a thin rule parts one
     tier's cards from the next, and the sheet is a line shorter for it.

     AND A FACE IS BUILT ONCE (playtest g3: every open rebuilt all 36 faces
     synchronously, 55-120ms on a desktop): each cell is kept under the card
     it shows and handed back as long as nothing it shows has changed — its
     width, its count, its playability and its reason (_cells). A cell is
     rebuilt only when one of those moves. */
  render() {
    const s = this.sheet, owned = Deck.owned();
    const n = owned.reduce((a, o) => a + o.n, 0);
    s.count.textContent = n ? n + (n === 1 ? ' card' : ' cards') : '';
    s.row.textContent = '';
    s.tiers.textContent = '';
    if (!n) {
      // THE EARN RULE in the player's words (Deck.eligible): a win always
      // earns; a defeat earns for a real fight, counted in deeds — and the
      // count so far this run, so the number to beat is never a mystery
      const C = CFG.CARDS, need = C.LOSS_DEEDS, have = Math.min(need, Deck.deeds().n);
      const needD = C.LOSS_DAYS, days = Math.min(needD, (S.stats && S.stats.actDays) | 0);
      const e = document.createElement('div');
      e.className = 'dkEmpty';
      e.innerHTML = `<i class="dkEmptyIco">${this.STACK_SVG}</i><b>No cards in your deck yet</b>` +
        `<span>Win a game and a card is yours to keep. Lose one, and it still is — if you put up a fight: ` +
        `${need} deeds of building, training, gathering, upgrading or razing, with orders given on ${needD} different days ` +
        `(this run: ${have} of ${need} deeds, ${days} of ${needD} days).</span>`;
      s.row.appendChild(e);
      s.hint.textContent = '';
      return;
    }
    const w = this._rowW();
    const tiers = Deck.TIERS.slice().sort((a, b) => b.rank - a.rank);
    const keep = {};
    for (const t of tiers) {
      const mine = owned.filter(o => o.card.tier === t.k);
      if (!mine.length) { s.tiers.appendChild(this._tierTab(t, 0)); continue; }
      const g = document.createElement('div');
      g.className = 'dkGroup';
      g.dataset.tier = t.k;
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', t.name);
      g.style.setProperty('--tc', t.col);
      g.innerHTML = '<div class="dkCards"></div>';
      const cards = g.querySelector('.dkCards');
      for (const o of mine) { cards.appendChild(this._cell(o, w)); keep[o.card.id] = 1; }
      s.row.appendChild(g);
      // the tier's tab in the head, with how many of the tier are held
      s.tiers.appendChild(this._tierTab(t, mine.reduce((a, o) => a + o.n, 0)));
    }
    // a card no longer held lets its cell go
    for (const id in this._cells) if (!keep[id]) delete this._cells[id];
    s.hint.textContent = '';
    // read on the next frame: a layout forced here would be paid in the tap
    requestAnimationFrame(() => this._litTier());
  },
  // one tier's tab: its gem, its count and its name; none held, it sits dim
  _tierTab(t, held) {
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'dkTier' + (held ? '' : ' none');
    tb.dataset.tier = t.k;
    tb.setAttribute('role', 'tab');
    tb.setAttribute('aria-label', `${t.name}: ${held} ${held === 1 ? 'card' : 'cards'}`);
    if (!held) tb.disabled = true;
    tb.style.setProperty('--tc', t.col);
    tb.innerHTML = `${this.GEM_SVG}<b>${held}</b><span class="dkTn">${t.name}</span>`;
    return tb;
  },
  /* a tier's gem: a faceted diamond cut in the tier's colour (currentColor),
     drawn smooth — chrome, never stepped pixels — its facets lit and shaded
     by white and black at an opacity, so one drawing serves every tier and
     carries no ids; gemIcon(cls) hands the same gem to any screen that
     names a tier */
  gemIcon(cls) { return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">` + this._GEM; },
  get GEM_SVG() { return this.gemIcon('dkGem'); },
  _GEM:
    '<path d="M12 1.4 L22.6 12 L12 22.6 L1.4 12 Z" fill="currentColor"/>' +
    '<path d="M1.4 12 L12 1.4 L12 7 L7 12 Z" fill="#fff" fill-opacity=".55"/>' +
    '<path d="M12 1.4 L22.6 12 L17 12 L12 7 Z" fill="#fff" fill-opacity=".18"/>' +
    '<path d="M22.6 12 L12 22.6 L12 17 L17 12 Z" fill="#000" fill-opacity=".45"/>' +
    '<path d="M12 22.6 L1.4 12 L7 12 L12 17 Z" fill="#000" fill-opacity=".22"/>' +
    '<path d="M12 7 L17 12 L12 17 L7 12 Z" fill="#fff" fill-opacity=".22"/>' +
    '<path d="M12 1.4 L22.6 12 L12 22.6 L1.4 12 Z" fill="none" stroke="#0d0804" stroke-width="1.5" stroke-linejoin="round"/>' +
    '<path d="M8.2 4.6 L8.8 6.4 L10.6 7 L8.8 7.6 L8.2 9.4 L7.6 7.6 L5.8 7 L7.6 6.4 Z" fill="#fff"/></svg>',
  // the row brought round to a tier: its name at the row's left edge
  jumpTier(k) {
    const s = this.sheet, g = s && s.row.querySelector(`.dkGroup[data-tier="${k}"]`);
    if (!g) return;
    const pad = parseFloat(getComputedStyle(s.row).paddingLeft) || 0;
    const left = g.getBoundingClientRect().left - s.row.getBoundingClientRect().left + s.row.scrollLeft - pad;
    s.row.scrollTo({ left: Math.max(0, left), behavior: this._calm() ? 'auto' : 'smooth' });
    this._lit = k;
    for (const b of s.tiers.querySelectorAll('.dkTier')) b.classList.toggle('on', b.dataset.tier === k);
    UI.cue('ok');
  },
  // the gem of the tier whose cards are at the row's left edge is lit
  _litTier() {
    const s = this.sheet;
    if (!s) return;
    const r0 = s.row.getBoundingClientRect().left + (parseFloat(getComputedStyle(s.row).paddingLeft) || 0) + 24;
    let k = null;
    for (const g of s.row.querySelectorAll('.dkGroup')) if (g.getBoundingClientRect().left <= r0 || !k) k = g.dataset.tier;
    // at the row's end a tier asked for by its gem may never reach the edge
    // (there is nothing left to scroll): the gem asked for stays lit
    const atEnd = s.row.scrollLeft + s.row.clientWidth >= s.row.scrollWidth - 2;
    const asked = this._lit && s.row.querySelector(`.dkGroup[data-tier="${this._lit}"]`);
    if (atEnd && asked && asked.getBoundingClientRect().left > r0) k = this._lit;
    for (const b of s.tiers.querySelectorAll('.dkTier')) b.classList.toggle('on', b.dataset.tier === k);
  },
  /* …and built AHEAD, in the page's idle time, a few faces a slice, so even
     the first open of a full deck is cheap: the cells are ready under their
     cards, and render() only checks they still say the right thing */
  _warm() {
    if (this._warming || !this.built || this.open) return;
    const ric = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 6 }), 80));
    let list = null, i = 0, w = 0;
    this._warming = true;
    const step = (dl) => {
      if (this.open || this._shy || !this.built) { this._warming = false; return; }
      // a world still being entered (the art plaque): try again in a moment
      if (!this.live()) { ric(step, { timeout: 1000 }); return; }
      if (!list) { list = Deck.owned(); w = this._rowW(); }
      // two faces a slice at least (a page that is never idle still gets
      // there), more while the idle time lasts
      let n = 0;
      while (i < list.length && (n < 2 || dl.timeRemaining() > 3)) { this._cell(list[i++], w); n++; }
      if (i < list.length) ric(step, { timeout: 250 }); else this._warming = false;
    };
    ric(step, { timeout: 250 });
  },
  _cells: {},             // card id -> {key, el}: the faces already built (render)
  _cell(o, w) {
    const c = o.card, can = Deck.canPlay(c.id);
    const dpr = (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1;
    const key = [w, o.n, can.ok ? 1 : 0, can.ok ? '' : can.why, dpr].join('|');
    const had = this._cells[c.id];
    if (had && had.key === key) { had.el.classList.remove('dkOut'); return had.el; }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dkCell';
    b.dataset.card = c.id;
    const face = Deck.face(c.id, { w, n: o.n, off: !can.ok });
    b.style.setProperty('--cw', face.style.getPropertyValue('--w'));
    b.appendChild(face);
    const cap = document.createElement('span');
    cap.className = 'dkCap' + (can.ok ? '' : ' no');
    cap.textContent = can.ok ? this._kindLine(c) : can.why;
    b.appendChild(cap);
    b.addEventListener('click', () => this.lift(c.id, b));
    this._cells[c.id] = { key, el: b };
    return b;
  },
  _kindLine(c) {
    const k = [Deck.TARGET_LABEL[c.target]];
    if (c.days) k.push(c.days + (c.days === 1 ? ' day' : ' days'));
    return k.join(' · ');
  },

  /* ---------------- THE CLOSER LOOK ---------------- */
  /* The tapped card LIFTS out of the row into the middle of the screen at a
     size its back can be read at (a row card's text is a few pixels tall).
     It is a new face at a whole multiple, carried in by a FLIP: drawn where
     it ends, transformed to where it starts, and let go. Tapping it turns it
     over; PLAY plays it; anywhere else puts it back. */
  lift(id, cell) {
    if (this.playing || this.lifted || !this.open) return;
    this._armed = null;   // a fresh lift is a fresh first tap
    const c = Deck.card(id);
    if (!c || Deck.count(id) < 1) return;
    if (Deck.wantArt) Deck.wantArt(id);   // in the hand: its monster is wanted now
    const can = Deck.canPlay(id), t = Deck.tier(c.tier);
    const L = document.createElement('div');
    L.id = 'dkInsp';
    L.style.setProperty('--tc', t.col);
    L.style.setProperty('--tg', t.glow);
    L.innerHTML =
      '<div class="dkIBack"></div>' +
      '<div class="dkIStage"><div class="dkISlot"></div>' +
        '<div class="dkIAct plaques"><b class="dkWhy"></b>' +
        `<button type="button" class="abtn big gold dkPlay"><span class="blab">Play</span><small></small></button>` +
        '<span class="dkTip">Tap the card to turn it over</span></div>' +
      '</div>' +
      '<button type="button" class="iconbtn dkIClose" aria-label="Put it back">✕</button>';
    document.body.appendChild(L);
    const slot = L.querySelector('.dkISlot'), play = L.querySelector('.dkPlay'), why = L.querySelector('.dkWhy');
    // the room the stage leaves the card: one layout read, at a tap
    const room = slot.getBoundingClientRect();
    const w = Math.max(120, Math.min(360, room.width, room.height * Deck.W / Deck.H));
    // six tenths of the face the room used to give it, its back's words kept (Deck.liftFit)
    const lf = Deck.liftFit(w);
    /* the light behind the lifted card: a soft glow of the tier's colour,
       quieter than the play's, on the inspector's own dark backdrop (never
       over the meadow) — smooth at the screen's resolution (above _px), and
       as wide against the card as it always was */
    { const m = Math.min(document.documentElement.clientWidth, document.documentElement.clientHeight);
      const glow = Math.min(m * 1.2, 640) * (lf.w / (lf.tu * Deck.W));
      this._px(slot, 'halo', t.col, Math.round(glow), 4, 0.45).classList.add('dkHalo'); }
    /* A REFUSAL IS SAID ONCE, ON THE LINE ABOVE PLAY (playtest g1/g2/g4): the
       face is greyed, but no banner is laid across its art — the reason over
       the picture, above PLAY and in a toast was the same words three times
       on one screen, and the banner hid the art the player lifted it to see */
    const big = Deck.face(id, { w: lf.w, n: Deck.count(id), off: !can.ok });
    slot.appendChild(big);
    Deck.backText(big, lf.tu);
    /* A REFUSED CARD'S BUTTON CONTRADICTS NOTHING (judge g3 #9): it used to
       read PLAY — "Plays at once" under the reason it could not. It is the
       unlit plank, says plainly that it cannot, and carries no promise; the
       reason is the line above it, and a tap still shakes its head and says
       it once more in the toast */
    play.querySelector('small').textContent = !can.ok ? '' : c.target === 'none' ? this._kindLine(c) : 'Then choose where';
    if (!can.ok) play.querySelector('.blab').textContent = 'Can’t play now';
    play.classList.toggle('cant', !can.ok);
    play.setAttribute('aria-disabled', can.ok ? 'false' : 'true');
    why.textContent = can.ok ? '' : can.why;
    this.lifted = { id, cell, layer: L, big, why, play };
    cell.classList.add('dkOut');
    this.sheet.root.classList.add('dkLifted');   // the row's own hint steps back under the card's
    this._floor();
    big.addEventListener('click', () => {
      big.classList.toggle('flip');
      UI.cue('ok');
    });
    play.addEventListener('click', () => this.play(id));
    L.querySelector('.dkIBack').addEventListener('click', () => this.putBack());
    L.querySelector('.dkIClose').addEventListener('click', () => this.putBack());
    // the FLIP: from the row card's rect to where the big one now stands
    const from = cell.querySelector('.ccard').getBoundingClientRect(), to = big.getBoundingClientRect();
    big.style.transformOrigin = '0 0';
    if (this._calm()) {
      big.animate([{ opacity: 0 }, { opacity: 1 }], { duration: this.LIFT_MS });
    } else {
      const s = from.width / Math.max(1, to.width);
      big.animate([{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${s})` }, { transform: 'none' }],
        { duration: this.LIFT_MS, easing: this.SPRING });
      L.querySelector('.dkHalo').animate([{ transform: 'scale(.6)' }, { transform: 'none' }],
        { duration: 240, easing: this.EASE_OUT });
    }
    L.querySelector('.dkIBack').animate([{ opacity: 0 }, { opacity: 1 }], { duration: this.LIFT_MS });
    UI.cue('ok');
  },

  putBack(instant) {
    // a confirm the player walked away from is no confirm: a card put back
    // (or the sheet closed under it) asks twice again the next time
    this._armed = null;
    const lf = this.lifted;
    if (!lf) return;
    this.lifted = null;
    this._floor();
    const done = () => {
      lf.layer.remove();
      if (lf.cell) lf.cell.classList.remove('dkOut');
      if (this.sheet && !this.lifted) this.sheet.root.classList.remove('dkLifted');
    };
    if (instant || this._calm() || !lf.cell.isConnected) { done(); return; }
    const from = lf.big.getBoundingClientRect(), to = lf.cell.querySelector('.ccard').getBoundingClientRect();
    const s = to.width / Math.max(1, from.width);
    lf.big.animate([{ transform: 'none' }, { transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${s})` }],
      { duration: 130, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
    lf.layer.querySelector('.dkIBack').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' });
    lf.layer.querySelector('.dkIAct').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' });
    setTimeout(done, 135);
  },

  /* ---------------- PLAY ---------------- */
  play(id) {
    if (this.playing || !this.live()) return;
    const can = Deck.canPlay(id);
    if (!can.ok) { this._refuse(can.why, this.lifted && this.lifted.play); return; }
    if (Deck.card(id).target !== 'none') { this.startAim(id); return; }
    /* an untargeted card that would END SOMETHING (Kraken's Call reaching the
       rival at peace, js/deckfx-rival.js) says so and asks twice — the aim's
       own two-tap confirm, on the Play button. The warning is the effect's
       warn(), asked of what the player knows. */
    let warn = null;
    try { const fx = Deck.FX[id]; warn = fx && fx.warn ? fx.warn(null) || null : null; } catch (e) { warn = null; }
    if (warn) {
      const A = this._armed;
      if (!A || A.id !== id || performance.now() - A.at > 8000) {
        this._armed = { id, at: performance.now() };
        if (this.lifted) {
          this.lifted.why.textContent = this._sentence(warn) + ' Tap Play again to confirm.';
          const lb = this.lifted.play.querySelector('.blab');
          if (lb) lb.textContent = 'Confirm';
        }
        this._say(this._sentence(warn), 'note');
        UI.cue('bad');
        return;
      }
    }
    this._armed = null;
    const from = this.lifted ? this.lifted.big : null;
    this._run(id, null, from, from && from.classList.contains('flip'));
  },

  /* a toast the PLAYER asked for (a tap on a chip, a PLAY that is refused)
     is always answered: UI.toast drops a line it showed in the last six
     seconds, which is right for the world's chatter and wrong for a reply */
  _say(msg, kind, ms) {
    if (UI._toastAt) delete UI._toastAt[String(msg).replace(/\d+/g, '#')];
    UI.toast(msg, kind, ms);
    // the line just said, so a refusal the player has since answered can be
    // taken back (_unsay)
    const box = document.getElementById('toasts'), el = box && box.lastElementChild;
    return el && el.textContent === String(msg) ? el : null;
  },
  /* A REFUSAL THE PLAYER HAS ANSWERED IS TAKEN BACK (playtest g4, starfall-
     aim: "Choose ground you have explored." stayed up through the valid aim
     that followed and on into the play). The moment the mark stands on
     ground that will take the card — or the card flies — the refusal toast
     the deck raised goes. */
  _refusal: null,
  _unsay() {
    const el = this._refusal;
    this._refusal = null;
    if (el && el.isConnected) el.remove();
  },
  /* A WARNING IS A SENTENCE, and the ask comes after it as another one: the
     truce's own words end in a full stop ("…from today the rival fights
     back."), and the old join hung " — tap ✓ again to confirm." off it —
     "fights back. — tap ✓". One full stop, whatever the effect's text ends
     with, then the ask (playtest g4, nit 8). */
  _sentence(s) {
    const t = String(s || '').trim().replace(/[\s—–-]+$/, '');
    return /[.!?]$/.test(t) ? t : t + '.';
  },
  /* a play that cannot happen says why — on the card's own line above PLAY,
     and the button shakes its head. The toast is the NOTE, never the red
     alarm: red is the town under attack (CLAUDE.md's foe-notes rule), and a
     card that cannot be played now is not an emergency (playtest nit 9) */
  _refuse(why, shakeEl) {
    this._unsay();
    this._refusal = this._say(why || 'Not now.', 'note');
    UI.cue('bad');
    if (this.lifted) this.lifted.why.textContent = why || '';
    if (shakeEl && !this._calm())
      shakeEl.animate([{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' },
        { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  },

  /* THE PLAY SEQUENCE. The card flies to the middle of the screen, flares in
     its tier's colour — a clean flare for Stone, a ring, rays and embers up
     the tiers — then BURSTS toward what it changes: the Town Center, the
     resource bar or the chosen ground. Deck.play is called the moment the
     burst lands, so the effect begins exactly there, and a refusal at that
     moment keeps the card. The world is held still until then and let go as
     the effect begins. The layer eats taps for its second, so nothing can be
     ordered from under it.

     THE CARD STAYS WHOLE AND ON TOP (playtest judges g1/g2): the old exit
     faded the card out as a ghost with the world showing through it, and the
     comet's tail drew a "+" across its name plate mid-flight. Now:
       · THE CARD IS THE TOP LAYER and stays OPAQUE — every scrap of light
         (shade, ring, rays, flash, sparks, tail, goods) is laid BEHIND it,
         so nothing of the world's light is ever drawn over the card
       · it LEAVES IN LIGHT: a two-frame rim flash in the tier's colour, then
         its own face burns into the tier's light (a glaze screened over the
         card inside its holder, never an alpha fade of the card) and it is
         gone as it lands
       · AT THE SCREEN'S OWN RESOLUTION (operator ruling, 2026-10-27: the
         effects and the card's chrome are smooth and antialiased, crisp at a
         devicePixelRatio of 1, 2 or 3, where they were solid 2-4px cells and
         a stepped dither): every light is SVG or a smooth canvas (_px), moved
         on easing curves — and still nothing translucent and warm lies over
         the meadow, which a page light cannot hue first (see _px) */
  _run(id, tgt, fromEl, showingBack) {
    const c = Deck.card(id), t = Deck.tier(c.tier), fx = Deck.FX[id] || {};
    const world = S, calm = this._calm(), rank = t.rank;
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const r0 = fromEl ? fromEl.getBoundingClientRect() : { left: vw / 2 - 40, top: vh - 140, width: 80, height: 111 };
    this._unsay();   // a refusal answered by this very play is not carried into it
    this.putBack(true);
    if (this.open) this.closeSheet(true);
    if (this.aim) this.endAim(true, true);
    this._hold();
    // where the burst lands (the world is still: a hall or a target off the
    // screen is brought into view first)
    const at = fx.at || (c.target === 'none' ? 'tc' : 'target');
    const dest = this._dest(at, id, tgt);
    const L = document.createElement('div');
    L.id = 'dkFly';
    L.style.setProperty('--tc', t.col);
    document.body.appendChild(L);
    const P = this.playing = { id, world, layer: L, dest, landed: false };
    this._floor();
    // the card in flight, centred on the middle of the screen; everything it
    // does is a transform relative to that
    const fw = this._faceW(Math.min(220, vw * 0.5), false);
    const card = Deck.face(id, { w: fw, back: !!showingBack });
    const hold = document.createElement('div');
    hold.className = 'dkFCard';
    hold.appendChild(card);
    const cx = vw / 2, cy = vh * 0.44;
    L.style.setProperty('--cx', cx + 'px');
    L.style.setProperty('--cy', cy + 'px');
    const fwPx = parseFloat(card.style.getPropertyValue('--w')), fhPx = parseFloat(card.style.getPropertyValue('--h'));
    hold.style.left = (cx - fwPx / 2) + 'px';
    hold.style.top = (cy - fhPx / 2) + 'px';
    L.appendChild(hold);   // THE TOP LAYER: every light below goes in under it (_bit)
    // the shadow the card casts as it comes: the world under it darkened by
    // a soft disc of ink — never lit (the light is its own)
    const glow = this._px(L, 'shade', t.col, Math.round(Math.min(vw, vh, 520) * 0.92), 2);
    // a card shown by its back turns face-up as it flies
    if (showingBack) requestAnimationFrame(() => card.classList.remove('flip'));
    const s0 = r0.width / fwPx;
    const dx0 = r0.left + r0.width / 2 - cx, dy0 = r0.top + r0.height / 2 - cy;
    // the exit: where the burst begins, and how long it lasts
    let land, flight, exitAt, exitDur;
    const show = (el, from, dur, kf, timing) => el.animate(kf || [{ opacity: 1 }, { opacity: 1 }],
      Object.assign({ delay: Math.max(0, from), duration: Math.max(1, dur), fill: 'none' }, timing || {}));
    if (calm) {
      const K = this.CALM;
      land = K.in + K.flare + K.out;
      exitAt = K.in + K.flare; exitDur = K.out;
      // no travel: the card is simply there, then burns away the same way
      flight = hold.animate([{ opacity: 1 }, { opacity: 1 }], { duration: land, fill: 'forwards' });
      show(glow, K.in * 0.5, exitAt - K.in * 0.5);
    } else {
      const F = this.FLY_MS, X = this.FLARE_MS, B = this.BURST_MS;
      land = F + X + B;
      exitAt = F + X; exitDur = B;
      const o1 = F / land, o2 = (F + X * 0.45) / land, o3 = (F + X) / land;
      const toD = dest.kind === 'point';
      const ddx = dest.x - cx, ddy = dest.y - cy;
      flight = hold.animate([
        { transform: `translate(${dx0}px,${dy0}px) scale(${s0})`, easing: this.SPRING },
        { transform: 'translate(0,0) scale(1) rotate(-3deg)', offset: o1, easing: 'ease-in-out' },
        { transform: 'translate(0,-6px) scale(1.09) rotate(0deg)', offset: o2, easing: 'ease-in-out' },
        { transform: 'translate(0,0) scale(1)', offset: o3, easing: toD ? this.OUT : 'ease-out' },
        ...(toD
          ? [{ transform: `translate(${ddx * 0.5}px,${ddy * 0.5 - 60}px) scale(.45) rotate(8deg)`, offset: o3 + (1 - o3) * 0.55, easing: 'ease-in' },
             { transform: `translate(${ddx}px,${ddy}px) scale(.12) rotate(14deg)` }]
          : [{ transform: 'scale(1.1)' }]),
      ], { duration: land, fill: 'forwards' });
      // the shade comes with the card and swells with it
      const flareAt = F + X * 0.45;
      show(glow, F * 0.5, exitAt + B * 0.5 - F * 0.5, [{ opacity: 1, transform: 'scale(.72)' }, { opacity: 1, transform: 'scale(1.18)' }],
        { easing: 'ease-out' });
      this._spectacle(L, rank, cx, cy, flareAt, land);
      if (toD) this._trail(L, rank, cx, cy, dest, F + X, B);
      else this._spray(L, dest, cx, cy, F + X, B, rank);
    }
    // the rim flash: two frames in the tier's colour, the instant before it goes
    const rimA = this._bit(hold, 'dkRim'), rimB = this._bit(hold, 'dkRim b');
    show(rimA, exitAt - 84, 42);
    show(rimB, exitAt - 42, 42);
    /* THE CARD BURNS INTO LIGHT (operator ruling, 2026-10-27, above _px: it
       left by a 4x4 dither of two-art-pixel cells, the one stepped thing
       left on the glass). It stays OPAQUE to the end — never a ghost with the
       world showing through it — while its own face takes the tier's light:
       a cream-and-tier glaze SCREENED over the card inside its own holder,
       so the picture brightens into light rather than thinning, rising
       smoothly from the rim flash through the burst's first three quarters.
       It is gone (dz4) the moment the flight ends — the flight's own clock,
       so a phone late with its frames is late with the card, never out of
       step with it. */
    const burn = document.createElement('i');
    burn.className = 'dkBurn';
    hold.appendChild(burn);
    show(burn, exitAt - 42, exitDur * 0.75 + 42, [{ opacity: 0 }, { opacity: 1 }], { easing: 'ease-in', fill: 'forwards' });
    const dz = () => hold.classList.add('dz4');
    const step = () => {
      if (this.playing !== P) return;
      const ct = flight.currentTime;
      if (P.landed || (ct != null && ct >= land)) { dz(); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    /* THE LANDING IS THE FLIGHT'S OWN END, not a timer beside it: an
       animation starts on the next frame it is drawn, so on a phone late
       with its frames a clock started now would land the effect while the
       goods are still in the air. The timeout is only the failsafe for a
       flight that never finishes (a hidden tab draws no frames). */
    const land2 = () => { if (this.playing === P && !P.landed) { P.landed = true; dz(); this._land(P, tgt, calm); } };
    const go = () => {
      if (this.playing !== P || P.landed || P.waiting) return;
      const A = window.Assets, set = fx.art;
      if (set && A && A.fxSetDone && A.whenFx && !A.fxSetDone(set)) {
        P.waiting = true;
        A.wantFx(set, { prio: 'high' });
        A.whenFx(set, this.ART_WAIT_MS).then(() => { P.waiting = false; land2(); });
        return;
      }
      land2();
    };
    flight.finished.then(go, () => {});
    this._after(land + 400, go);
  },

  // a timeout the next reset() cancels — the sequence's own clock
  _after(ms, fn) {
    const id = setTimeout(() => { this._later = this._later.filter(x => x !== id); fn(); }, ms);
    this._later.push(id);
  },

  // a bit of the play's light. In the flight layer every bit goes in UNDER
  // the card (the layer's .dkFCard): nothing of the light is drawn over it
  _bit(parent, cls) {
    const i = document.createElement('i');
    i.className = cls;
    parent.insertBefore(i, parent.querySelector(':scope > .dkFCard'));
    return i;
  },

  /* THE LIGHT, AT THE SCREEN'S OWN RESOLUTION (operator ruling, 2026-10-27:
     the card's light and chrome are drawn at a high pixel count — smooth,
     antialiased, crisp at a devicePixelRatio of 1, 2 or 3 — where they were
     solid cells `cell` CSS px a side, blown up pixelated). Centred on the
     flight's middle, or wherever it is put, `sizeCss` across:
       shade  the card's SHADOW on the world: a smooth disc of ink, darkest
              at its heart — it darkens, never lights
       halo   a soft glow of the tier's colour — the inspector's alone, on
              its own dark backdrop, never over the meadow
       ring   a ring of the tier's colour, a fine cream line along it
       rays   twelve spikes of light, long and short in turn: widest a
              third of the way out and drawn to a point, cream at the root
              running out to the tier's colour, a cream thread up each
       hit    the landing: a ring, eight pale spokes and a pale core
     `thin` scales the halo's strength and the rays' width; `cell`, the old
     grain, is ignored. The two soft lights are a small canvas the browser
     stretches smoothly (a soft disc has no edge to lose); the three with
     edges are SVG, which the browser draws at whatever resolution the
     screen has — and every one of them is DRAWN AT THE SIZE IT REACHES and
     thrown out from a fraction of it, so nothing is ever blown up.

     LIGHT OVER THE WORLD NEVER WASHES IT (judges g3/g4: a landing burst once
     lightened 44-48% of the play area toward lime). These lights stand over
     the world in the PAGE, where no hue pass can turn the grass under them
     gold first, and a translucent gold over green is olive — so the ones
     that fall on the world (ring, rays, hit) are SOLID colour, never faded,
     each with a fine dark INK EDGE feathered out into a soft dark margin:
     their antialiased rim mixes ink and grass, darker, never a half-lit
     gold — and seen from arm's length (the landing's 8px blocks), a thin
     gold line over green averages to olive unless the dark round it comes
     with it. Only the shade is soft, and it darkens. */
  INK: '#0d0b08',
  PALE: '#fff6d8',
  _px(parent, kind, col, sizeCss, cell, thin) {
    const S = Math.max(8, Math.round(sizeCss)), k = thin || 1;
    let el;
    if (kind === 'shade' || kind === 'halo') {
      const n = Math.max(32, Math.min(256, Math.round(S / 2)));
      el = document.createElement('canvas');
      el.width = el.height = n;
      el.className = 'dkPx dk-' + kind;
      const g = el.getContext('2d'), R = n / 2, gr = g.createRadialGradient(R, R, 0, R, R, R);
      const rgb = kind === 'shade' ? '13,11,8' : this._rgb(col);
      const st = kind === 'shade' ? [[0, 0.5], [0.4, 0.4], [0.68, 0.2], [0.9, 0.05], [1, 0]]
        : [[0, 0.62 * k], [0.3, 0.42 * k], [0.62, 0.15 * k], [1, 0]];
      // twenty stops eased between those: a gradient laid in a few straight
      // runs bands into rings across a disc this big
      for (let i = 0; i <= 20; i++) {
        const u = i / 20;
        let j = 0;
        while (j < st.length - 2 && u > st[j + 1][0]) j++;
        const [u0, a0] = st[j], [u1, a1] = st[j + 1], q = Math.max(0, Math.min(1, (u - u0) / (u1 - u0)));
        gr.addColorStop(u, `rgba(${rgb},${(a0 + (a1 - a0) * q * q * (3 - 2 * q)).toFixed(4)})`);
      }
      g.fillStyle = gr;
      g.fillRect(0, 0, n, n);
    } else el = this._svgLight(kind, col, S, k);
    el.style.width = el.style.height = S + 'px';
    el.style.margin = (-S / 2) + 'px 0 0 ' + (-S / 2) + 'px';
    parent.insertBefore(el, parent.querySelector(':scope > .dkFCard'));
    return el;
  },
  _rgb(c) { const h = String(c).replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0).join(','); },
  _svgN: 0,
  // the three lights with edges, in the SVG's own units (CSS px): every
  // stroke and fill solid, over a wider stroke of ink
  _svgLight(kind, col, S, k) {
    const NS = 'http://www.w3.org/2000/svg', C = S / 2, R = S / 2, INK = this.INK, PALE = this.PALE, E = 2.4;
    const f = v => +v.toFixed(2), P = (r, a) => f(C + Math.cos(a) * r) + ' ' + f(C + Math.sin(a) * r);
    // the soft dark margin under a shape of stroke width w (fill too, for a
    // filled one): two wider strokes of ink, fainter as they spread
    const FE = [[0.26, 8], [0.46, 4]];
    const under = (shape, w) => FE.map(([o, x]) => shape(`fill="none" stroke="${INK}" stroke-opacity="${o}" stroke-width="${f(w + x)}" stroke-linejoin="round" stroke-linecap="round"`)).join('');
    const ring = (r, w) => under(a => `<circle cx="${C}" cy="${C}" r="${f(r)}" ${a}/>`, w + E) +
      [[INK, w + E], [col, w], [PALE, Math.max(0.8, w * 0.3)]]
      .map(([c, sw]) => `<circle cx="${C}" cy="${C}" r="${f(r)}" fill="none" stroke="${c}" stroke-width="${f(sw)}"/>`).join('');
    let h = '';
    if (kind === 'ring') {
      const w = Math.max(2.4, S * 0.018);
      h = ring(R * 0.82 - w, w);
    } else if (kind === 'rays') {
      const sec = Math.PI / 6, r0 = R * 0.14, W = R * 0.042 * k;
      for (let i = 0; i < 12; i++) {
        const a0 = i * sec, len = (i & 1 ? 0.72 : 0.94) * R - E, id = 'dkRg' + (++this._svgN);
        const ux = Math.cos(a0), uy = Math.sin(a0), nx = -uy, ny = ux;
        // a spike: half its root's width at the root, widest a third of the
        // way out, then drawn smoothly to a point at its tip
        const hw = t => W * (t < 0.32 ? 0.55 + 0.45 * Math.sin(t / 0.32 * Math.PI / 2) : Math.pow((1 - t) / 0.68, 0.85));
        const A = [], B = [];
        for (let j = 0; j <= 14; j++) {
          const t = j / 14, d = r0 + (len - r0) * t, w = hw(t), x = C + ux * d, y = C + uy * d;
          A.push(f(x + nx * w) + ' ' + f(y + ny * w)); B.push(f(x - nx * w) + ' ' + f(y - ny * w));
        }
        const d = 'M' + A.join('L') + 'L' + B.reverse().join('L') + 'Z';
        h += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(C + ux * r0)}" y1="${f(C + uy * r0)}" ` +
          `x2="${f(C + ux * len)}" y2="${f(C + uy * len)}"><stop offset="0" stop-color="${PALE}"/>` +
          `<stop offset=".38" stop-color="${col}"/><stop offset="1" stop-color="${col}"/></linearGradient>` +
          under(a => `<path d="${d}" ${a}/>`, E) +
          `<path d="${d}" fill="url(#${id})" stroke="${INK}" stroke-width="${E}" stroke-linejoin="round" paint-order="stroke"/>` +
          `<path d="M${P(r0 + 2, a0)}L${P(r0 + (len - r0) * 0.72, a0)}" stroke="${PALE}" stroke-width="${f(Math.max(1, W * 0.34))}" stroke-linecap="round"/>`;
      }
    } else if (kind === 'hit') {
      const w = Math.max(3, S * 0.016), sw = Math.max(2.2, S * 0.012);
      h = ring(R * 0.78 - w, w);
      let d = '';
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; d += `M${P(R * 0.24, a)}L${P(R * 0.54, a)}`; }
      h += under(a => `<path d="${d}" ${a}/>`, sw + E);
      for (const [c, lw] of [[INK, sw + E], [PALE, sw]]) h += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(lw)}" stroke-linecap="round"/>`;
      h += under(a => `<circle cx="${C}" cy="${C}" r="${f(R * 0.13)}" ${a}/>`, R * 0.26 + E) +
        `<circle cx="${C}" cy="${C}" r="${f(R * 0.13)}" fill="${PALE}" stroke="${INK}" stroke-width="${E}" paint-order="stroke"/>`;
    }
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('class', 'dkPx dk-' + kind);
    s.setAttribute('viewBox', `0 0 ${S} ${S}`);
    s.setAttribute('width', S); s.setAttribute('height', S);
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = h;
    return s;
  },


  /* THE SPECTACLE SCALES WITH THE TIER: Stone gets its shade and its rim and
     nothing else; every tier above adds something — sparks, a ring, rays,
     and for Enlightenment a second fan of rays, a flash and embers rising
     off the card. All of it under the card, and all of it smooth light at
     the screen's own resolution, eased rather than stepped (the operator's
     ruling, 2026-10-27, above _px). The rays reach just past the card's own
     corners (a fan across the whole meadow was a carpet of light over the
     grass), and the flash is the WORLD dropping dark for a beat while the
     card blazes — the old one lit a quarter of the screen's cells pale,
     which read as the whole map going lime. A spark never fades over the
     meadow (a fading gold is olive): it shrinks away, solid to the last. */
  EASE_OUT: 'cubic-bezier(.16,.7,.3,1)',
  _spectacle(L, rank, cx, cy, flareAt, land) {
    const show = (el, from, dur, kf, timing) => el.animate(kf || [{ opacity: 1 }, { opacity: 1 }],
      Object.assign({ delay: Math.max(0, from), duration: Math.max(1, dur), fill: 'none' }, timing || {}));
    const col = L.style.getPropertyValue('--tc') || '#e8c15a';
    const m = Math.min(document.documentElement.clientWidth, document.documentElement.clientHeight);
    if (rank >= 2) {
      const ring = this._px(L, 'ring', col, 336, 2);
      show(ring, flareAt, 420, [{ opacity: 1, transform: 'scale(.143)' }, { opacity: 1, transform: 'scale(1)' }], { easing: this.EASE_OUT });
    }
    if (rank >= 3) {
      const ray = 'cubic-bezier(.3,.55,.4,1)';
      const rays = this._px(L, 'rays', col, Math.round(Math.min(m * 0.96, 500) * 1.1), 4);
      show(rays, this.FLY_MS * 0.6, land - this.FLY_MS * 0.6, [{ opacity: 1, transform: 'rotate(0deg) scale(.636)' }, { opacity: 1, transform: 'rotate(30deg) scale(1)' }],
        { easing: ray });
      if (rank >= 4) {
        const rays2 = this._px(L, 'rays', this.PALE, Math.round(Math.min(m * 0.84, 440) * 1.15), 4, 0.6);
        show(rays2, this.FLY_MS * 0.6, land - this.FLY_MS * 0.6, [{ opacity: 1, transform: 'rotate(15deg) scale(.696)' }, { opacity: 1, transform: 'rotate(-12deg) scale(1)' }],
          { easing: ray });
        // the flash: the world drops dark for a beat — laid at the very
        // bottom of the layer, so the light blazes over it
        const flash = this._bit(L, 'dkFlash');
        L.insertBefore(flash, L.firstChild);
        show(flash, flareAt - 40, 170, [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { easing: 'ease-out' });
      }
    }
    const n = [0, 8, 12, 16, 26][rank] || 0;
    for (let i = 0; i < n; i++) {
      const p = this._bit(L, 'dkSpark');
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const ember = rank >= 4 && i % 2;
      const d = 70 + Math.random() * (60 + rank * 22);
      const ex = (Math.cos(a) * d).toFixed(1), ey = (Math.sin(a) * d - (ember ? 80 + Math.random() * 90 : 0)).toFixed(1);
      p.style.left = cx + 'px'; p.style.top = cy + 'px';
      if (ember) p.classList.add('ember');
      show(p, flareAt - 30 + Math.random() * 60, 420 + Math.random() * 220,
        [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${ex}px,${ey}px) scale(.25)`, opacity: 1 }],
        { easing: 'cubic-bezier(.12,.62,.32,1)' });
    }
  },

  // the burst toward a point: a tail of the tier's sparks behind the card —
  // UNDER it, so it can never cross its name plate
  _trail(L, rank, cx, cy, dest, start, dur) {
    const n = 5 + rank * 2;
    for (let i = 0; i < n; i++) {
      const p = this._bit(L, 'dkSpark trail');
      p.style.left = cx + 'px'; p.style.top = cy + 'px';
      const lag = 18 + i * 12, jx = ((Math.random() - 0.5) * 18).toFixed(1), jy = ((Math.random() - 0.5) * 18).toFixed(1);
      p.animate([{ transform: `translate(${jx}px,${jy}px)`, opacity: 1 },
        { transform: `translate(${(dest.x - cx) * 0.5 + +jx}px,${(dest.y - cy) * 0.5 - 60 + +jy}px)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dest.x - cx}px,${dest.y - cy}px) scale(.4)`, opacity: 1 }],
        { duration: Math.max(80, dur - lag + 40), delay: start + lag, easing: 'ease-in', fill: 'none' });
    }
  },

  // the burst toward the bar: the card breaks into its goods, and they fly
  // into the chips they are going to fill — or, with no goods to show, into
  // the bar as the tier's own pixels
  _spray(L, dest, cx, cy, start, dur, rank) {
    const per = Math.min(10, 4 + rank * 2);
    for (const ch of dest.chips) {
      // the goods wear the chip's own drawn icon (build 154: the bar's icons
      // are vectors in its markup), so what flies is what it lands on
      const ic = ch.res && document.querySelector(`#topbar .ric[data-ic="${ch.res}"]`);
      for (let i = 0; i < per; i++) {
        let cv;
        if (ic) {
          cv = ic.cloneNode(true);
          cv.setAttribute('class', 'dkGood');
          L.insertBefore(cv, L.querySelector(':scope > .dkFCard'));
        } else cv = this._bit(L, 'dkSpark trail');
        cv.style.left = cx + 'px'; cv.style.top = cy + 'px';
        const lag = i * 22, a = (i / per - 0.5) * 2.2;
        const mx = Math.sin(a) * 70, my = -40 - Math.cos(a) * 34;
        cv.animate([{ transform: 'translate(0,0) scale(.5)', opacity: 1 },
          { transform: `translate(${mx}px,${my}px) scale(1.15)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${ch.x - cx}px,${ch.y - cy}px) scale(.8)`, opacity: 1 }],
          { duration: dur - lag, delay: start + lag, easing: 'cubic-bezier(.35,0,.6,1)', fill: 'none' });
      }
    }
  },

  /* WHERE A CARD LANDS: FX.at names it. 'tc' is the hall (or the world
     point the effect's own dest() names, where its work stands), 'target' the
     chosen ground — both brought on screen first if they are off it (the
     world is paused, so the cut costs nothing) — and 'bar' is the resource
     chips the card fills, read off its own effect text ("+250 food."): the
     text IS the exact effect, by the catalog's own rule. */
  _dest(at, id, tgt) {
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    if (at === 'bar') {
      const goods = this._goods(id);
      const chips = goods.map(res => {
        const ic = document.querySelector(`#topbar .ric[data-ic="${res}"]`);
        const r = ic ? ic.getBoundingClientRect() : { left: vw / 2, top: 20, width: 0, height: 0 };
        return { res, x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (!chips.length) {
        // nothing named: a TIMED card lands where its countdown is about to
        // appear (beside the tribe) — and so does one held as charges, whose
        // chip appears there too — anything else on the resource bar itself
        const chipped = Deck.card(id).days || (Deck.FX[id] && Deck.FX[id].chip);
        // the timers' strip rides the second row's middle after the saved
        // armies (build 218): a new chip lands past the last one shown, else
        // past the armies' banners, else in the middle of the room between
        // the day and the buttons
        const row2 = document.querySelector('#topbar .trow + .trow'), mid = document.getElementById('hudMid');
        const lead = [this.el && this.el.timers, document.getElementById('armyBar')].find(e => e && e.offsetWidth);
        const at = chipped ? (lead || mid || row2) : document.querySelector('#topbar .trow');
        const r = at ? at.getBoundingClientRect() : { left: 0, top: 0, right: 0, width: vw, height: 30 };
        chips.push({ res: null, x: chipped ? (lead ? r.right + 20 : mid ? r.left + r.width / 2 : r.left + 20) : r.left + r.width / 2, y: r.top + r.height / 2 });
      }
      /* a card whose goods ARRIVE in the world (Deck.FX[id].showAtHall — the
         town's goods land in a moment at the hall's door) brings the hall on
         screen first, the way 'tc' does: the moment and the count are one
         sequence, never a show culled off camera while the bar ticks up */
      const fx = Deck.FX[id];
      if (fx && fx.showAtHall && typeof Bld !== 'undefined') {
        const tc = Bld.tcOf('P');
        if (tc) { const hx = Bld.cx(tc), hy = Bld.cy(tc) + Bld.size(tc) / 2; if (!R.onScreen(hx, hy)) R.centerOn(hx, hy); }
      }
      const x = chips.reduce((a, ch) => a + ch.x, 0) / chips.length, y = chips.reduce((a, ch) => a + ch.y, 0) / chips.length;
      return { kind: 'bar', chips, x, y };
    }
    let w = null;
    if (at === 'target' && tgt) w = { x: tgt.x, y: tgt.y };   // already a world point
    else if (at === 'focus') {
      // the effect names the ground it is about to change (a world point), or
      // nothing — and then the light bursts in the middle of the screen
      // without moving the view (js/deckfx-rival.js: the kraken's sea, the
      // spied town, the sun's known ground)
      const f = Deck.FX[id] && Deck.FX[id].focus;
      try { w = f ? Deck.FX[id].focus() : null; } catch (e) { w = null; }
    } else {
      // a card whose work stands somewhere of its own (the Wonder cards: the
      // Wonder's works) names its landing point; else it lands on the hall
      const fx = window.Deck && Deck.FX[id], own = fx && fx.dest ? fx.dest() : null;
      const tc = own ? null : Bld.tcOf('P');
      if (own) w = { x: own.x, y: own.y };
      else if (tc) w = { x: Bld.cx(tc), y: Bld.cy(tc) };
    }
    if (!w) return { kind: 'point', x: vw / 2, y: vh / 2 };
    if (!R.onScreen(w.x, w.y)) R.centerOn(w.x, w.y);
    const TL = CFG.TILE, z = R.cam.z;
    return { kind: 'point', x: (w.x * TL - R.cam.x) * z, y: (w.y * TL - R.cam.y) * z };
  },
  RES: ['food', 'wood', 'stone', 'gold'],
  _goods(id) {
    const c = Deck.card(id), out = [];
    const re = /\+[\d,]+\s+(food|wood|stone|gold)\b/g;
    let m;
    while ((m = re.exec(c.text))) if (!out.includes(m[1])) out.push(m[1]);
    return out;
  },

  /* THE LANDING: the one moment the card is spent. Deck.play is the door —
     it re-checks everything and takes the card only if the effect applies.
     The world lets go here, so the effect starts as the light arrives. */
  _land(P, tgt, calm) {
    const { id, dest } = P;
    if (S !== P.world || !this.live()) { this.reset(); return; }   // never walk a card into another world
    const c = Deck.card(id), t = Deck.tier(c.tier);
    const before = {};
    for (const k of this.RES) before[k] = S.res[k] || 0;
    const r = Deck.play(id, tgt);
    // a view stepped back for the aim that the card did not take to hand back itself (refused): back now
    if (Deck._aimZoom) { const f = Deck._aimZoom; Deck._aimZoom = null; this._aimUnfit({ fit: f }); }
    this._release();
    const L = P.layer;
    if (!r.ok) {
      this._say(r.why || 'The card could not take hold — it is still yours.', 'note');
      UI.cue('bad');
    } else {
      // the effect itself writes the event log (Deck.say); the landing only
      // says it on screen, so one play is one log line, never two — and a
      // strike whose act narrates itself (`narrates`: the star's blow, the
      // dragon's ash) leaves the saying to the act, one toast, never a stack
      const fx = Deck.FX[id] || {};
      if (!fx.narrates) this._say(typeof r.msg === 'string' && r.msg ? r.msg : `${c.name}: ${this._line(c.text)}`, 'note', 4200);
      UI.cue(t.rank >= 2 ? 'bond' : 'done');
      if (dest.kind === 'point') this._impact(L, dest, t.rank, calm);
      this._count(before, r.fly, calm, L, r.pay);
      this._t = 0;   // a timed card's countdown pops in on the very next frame
    }
    const after = calm ? this.CALM.after : this.AFTER_MS;
    this._after(after, () => {
      if (this.playing !== P) return;
      L.remove();
      this.playing = null;
      this._floor();
    });
  },
  // the toast's line: the effect's first sentence ("+250 food.", "Five
  // Horse Archers ride out of your Town Center.") — the card names the rest
  // — and a sentence that runs on into its rules ("A falling star strikes
  // the chosen ground: 900 damage to…") is cut at the colon: the numbers are
  // on the card, and the strike's own narration says what it hit
  _line(text) {
    const m = /^.*?(?:[.!](?=\s|$)|:(?=\s))/.exec(text);
    return m ? m[0].replace(/:$/, '.') : text;
  },

  // the light hits the ground: a ring of the tier's colour and eight pale
  // spokes, thrown out on an easing curve and gone at once (never a fading
  // disc — a fading gold over the meadow is olive), drawn at its full size
  // and thrown out FROM a fraction of it, so it is never blown up
  _impact(L, dest, rank, calm) {
    const full = 1.15 + rank * 0.2;
    const hit = this._px(L, 'hit', L.style.getPropertyValue('--tc') || '#e8c15a', Math.round((112 + rank * 16) * full), 4);
    hit.style.left = dest.x + 'px'; hit.style.top = dest.y + 'px';
    if (calm) { hit.animate([{ opacity: 1, transform: `scale(${(1 / full).toFixed(3)})` }, { opacity: 1, transform: `scale(${(1 / full).toFixed(3)})` }], { duration: 240, fill: 'none' }); return; }
    hit.animate([{ opacity: 1, transform: `scale(${(0.4 / full).toFixed(3)})` }, { opacity: 1, transform: 'none' }],
      { duration: 300, easing: 'cubic-bezier(.18,.75,.3,1)', fill: 'none' });
  },

  /* THE BAR NUMBER TICKS: every resource the card filled counts up from what
     it was to what it is, while its chip pulses. The goods are what the
     effect SAYS it gave (FX apply's {fly}: {food: 250} or [{res, n}]) and,
     failing that, what the stockpile actually gained. UI.refresh writes the
     bar every quarter second; frame() runs after it and holds the count. */
  /* PAID ON IMPACT (the playtest: the wood read 447 while the logs were
     still in the air, the caravan's numbers 2.5 s before its goods came
     down). A card whose goods ARRIVE in the world says so (apply's
     {pay: {ms}}): S.res is credited at the play — that is the truth, for
     saves, the rules and the tests — and only the NUMBER on the bar is
     held where it was, stepped by the show as each piece lands
     (DeckUI.pay). Whatever the show has not paid by `ms` the bar simply
     catches up, so a show culled, dropped or never drawn can never leave a
     wrong number standing. */
  _count(before, fly, calm, L, pay) {
    const gained = {};
    if (fly && typeof fly === 'object') {
      if (Array.isArray(fly)) { for (const f of fly) if (f && f.res) gained[f.res] = (gained[f.res] || 0) + (+f.n || +f.amount || 0); }
      else for (const k in fly) gained[k] = +fly[k] || 0;
    }
    for (const k of this.RES) if ((S.res[k] || 0) > before[k] && !(k in gained)) gained[k] = S.res[k] - before[k];
    const now = performance.now();
    for (const k in gained) {
      const el = document.getElementById('r' + k[0].toUpperCase() + k.slice(1));
      if (!el || !(gained[k] > 0)) continue;
      const to = S.res[k] || 0, from = Math.max(0, to - gained[k]);
      this._ticks = this._ticks.filter(x => x.res !== k);
      el.textContent = UI.fmtRes(from);
      if (pay) {
        // held: the show steps it as the goods land (pay); the chip pulses then
        this._ticks.push({ res: k, el, from, to, t0: now, dur: this.TICK_MS, held: true, paid: from,
          a: from, b: from, ts: now, until: now + (+pay.ms > 0 ? +pay.ms : this.PAY_MS) });
        continue;
      }
      this._ticks.push({ res: k, el, from, to, t0: now, dur: this.TICK_MS });
      this._pulse(el, calm, L);
    }
  },
  // a chip answers its number: a springy pulse and a hard rim in the card's
  // colour blinked twice — switched on and off, never faded, never a soft glow
  _pulse(el, calm, L) {
    const chip = el && el.closest('.res');
    if (!chip) return;
    if (!calm) chip.animate([{ transform: 'none' }, { transform: 'scale(1.12)', offset: 0.35 }, { transform: 'none' }],
      { duration: 340, easing: this.SPRING });
    const r = chip.getBoundingClientRect(), host = L && L.isConnected ? L : document.body, gl = this._bit(host, 'dkChipGlow');
    gl.style.left = r.left + 'px'; gl.style.top = r.top + 'px';
    gl.style.width = r.width + 'px'; gl.style.height = r.height + 'px';
    // the play's layer is gone by the time the goods land: the rim wears its own look
    if (host === document.body) Object.assign(gl.style, { position: 'fixed', display: 'block', zIndex: 26, pointerEvents: 'none', opacity: 0,
      borderRadius: '8px', boxShadow: '0 0 0 2px #e8c15a, 0 0 0 4px rgba(10,7,3,.85)' });
    gl.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 70, fill: 'none' });
    const an = gl.animate([{ opacity: 1 }, { opacity: 1 }], { delay: 140, duration: 70, fill: 'none' });
    if (host === document.body) an.finished.then(() => gl.remove(), () => gl.remove());
  },
  /* THE SHOW PAYS (a goods card's moment, js/deckfx-town.js): `n` more of
     `res` reaches the bar as a piece lands — the number steps up to it and
     the chip pulses; with no `n`, the rest. True when a held number took it
     (a play straight through Deck.play, as the contracts make, holds none). */
  pay(res, n) {
    const x = this._ticks.find(t => t.res === res && t.held);
    if (!x) return false;
    const now = performance.now(), cur = this._shown(x, now);
    x.paid = Math.min(x.to, n > 0 ? x.paid + n : x.to);
    x.a = cur; x.b = x.paid; x.ts = now;
    // the last piece hands the number back to an ordinary count-up to the stockpile
    if (x.paid >= x.to) { x.held = false; x.from = cur; x.t0 = now; }
    this._pulse(x.el, this._calm(), this.playing && this.playing.layer);
    return true;
  },
  // what a held number reads now: its last step, eased
  _shown(x, now) {
    const k = Math.min(1, (now - x.ts) / x.dur), e = 1 - (1 - k) * (1 - k);
    return x.a + (x.b - x.a) * e;
  },
  _tickNumbers() {
    const now = performance.now();
    for (const x of this._ticks) {
      if (x.held) {
        if (now < x.until) { x.el.textContent = UI.fmtRes(this._shown(x, now)); continue; }
        x.held = false; x.from = this._shown(x, now); x.t0 = now;   // the failsafe: the bar catches up
      }
      const k = Math.min(1, (now - x.t0) / x.dur), e = 1 - (1 - k) * (1 - k);
      x.el.textContent = UI.fmtRes(k >= 1 ? (S.res[x.res] || 0) : x.from + (x.to - x.from) * e);
      x.done = k >= 1;
    }
    this._ticks = this._ticks.filter(x => !x.done);
  },
  _finishTicks() {
    if (typeof S !== 'undefined' && S && S.res) for (const x of this._ticks) x.el.textContent = UI.fmtRes(S.res[x.res] || 0);
    this._ticks = [];
  },

  /* ---------------- TARGETING ---------------- */
  /* The sheet closes into the AIM: a reticle on the ground showing the
     card's reach, tinted by Deck.validTarget, with ✕ and ✓ in a bar over the
     build menu. The world stays paused while you choose.
     THE WORLD NEVER RECEIVES THESE TAPS: a capture layer lies between the
     canvas and the HUD and answers every press itself — the placement
     ghost's grammar, so it is already in the player's hands: a tap jumps the
     mark, a press ON it drags it, a press anywhere else pans, two fingers
     pinch, the wheel zooms, a mouse sweeps it until a click parks it. The HUD
     above stays live (the minimap still jumps the view). */
  startAim(id) {
    const c = Deck.card(id), t = Deck.tier(c.tier), fx = Deck.FX[id] || {};
    this.putBack(true);
    if (this.open) this.closeSheet(true);
    if (UI.exitPlacement) UI.exitPlacement();
    this._hold();
    // the ring is the card's REACH: FX.radius in tiles when the effect names
    // one, else 3 — the unit radius Starfall and Dragonfire both strike at
    const A = this.aim = { id, x: 0, y: 0, set: false, ok: false, warn: null, armed: false,
      ptrs: new Map(), drag: false, down: null, pinchD: 0, tr: '', drawn: null, radius: +fx.radius > 0 ? +fx.radius : 3,
      // a strike that reaches buildings less far than people (Starfall 2 of
      // 3, Dragonfire 2.5) draws that reach as a second, fainter ring
      inner: +fx.inner > 0 && +fx.inner < (+fx.radius || 3) ? +fx.inner : 0 };
    // a reach wider than the screen is drawn in full: the view steps back to fit it (fx.aimFit)
    if (fx.aimFit) this._aimFit(A);
    const layer = document.createElement('div');
    layer.id = 'dkAim';
    const ret = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ret.setAttribute('class', 'dkRet');
    ret.setAttribute('aria-hidden', 'true');
    layer.appendChild(ret);
    document.body.appendChild(layer);
    const bar = document.createElement('div');
    bar.id = 'dkAimBar';
    bar.style.setProperty('--tc', t.col);
    bar.innerHTML =
      '<button type="button" class="dkANo" aria-label="Put the card back">✕</button>' +
      '<div class="dkAInfo"><i class="dkAThumb"></i>' +
      `<div class="dkAText"><b class="dkAName"></b><span class="dkAStat"></span></div></div>` +
      '<button type="button" class="dkAGo"></button>';
    bar.querySelector('.dkAName').textContent = c.name;
    bar.querySelector('.dkAThumb').style.backgroundImage =
      `url("${Deck.artUrl(id)}"), ${Deck.glyphUrl(c.cat, 'rgba(255,255,255,0.3)')}, radial-gradient(ellipse at 50% 38%, ${t.col}66, #120d08 78%)`;
    document.body.appendChild(bar);
    A.layer = layer; A.ret = ret; A.bar = bar;
    A.stat = bar.querySelector('.dkAStat'); A.go = bar.querySelector('.dkAGo'); A.thumb = bar.querySelector('.dkAThumb');
    bar.querySelector('.dkANo').addEventListener('click', () => this.endAim());
    A.go.addEventListener('click', () => this.confirmAim());
    this._aimInput(layer);
    // seed the mark at the middle of the open view — on the nearest ground
    // that can take it, so the first thing shown is a mark that would work
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const mid = R.screenToTile(vw / 2, ((R.topReserve || 0) + vh - (R.bottomReserve || 0)) / 2);
    const seat = this._nearestValid(id, mid.x, mid.y, 14) || mid;
    A.x = seat.x; A.y = seat.y;
    this._aimSync();
    this._aimPlace();
    this._floor();
    if (!this._calm()) bar.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 200, easing: this.SPRING });
    UI.cue('ok');
  },

  _nearestValid(id, x0, y0, rMax) {
    if (Deck.validTarget(id, x0, y0)) return { x: x0, y: y0 };
    for (let r = 1; r <= rMax; r++)
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (Deck.validTarget(id, x0 + dx, y0 + dy)) return { x: x0 + dx, y: y0 + dy };
      }
    return null;
  },

  // cancelled: the card was never touched. keep: the world stays paused
  // (the deck reopens over it, or the card is on its way to land). played:
  // the card is on its way — a view stepped back to fit its reach is handed
  // back by the card's own moment (Deck._aimZoom), not snapped back here
  endAim(keep, played) {
    const A = this.aim;
    if (!A) return;
    this.aim = null;
    A.layer.remove();
    A.bar.remove();
    if (A.fit) { if (played) Deck._aimZoom = A.fit; else this._aimUnfit(A); }
    if (!keep) this._release();
    this._floor();
  },
  /* THE REACH ON SCREEN (the playtest: Scout's Fire's 9-tile ring was 490 px
     wide on a 390 px phone, so aiming showed a reticle over black). A card
     that asks (fx.aimFit) has the view step back until its ring fits the
     open band, never past the world's own floor (R.minZoom); the zoom it
     came from rides on the aim and is given back — at once on a cancel, by
     the card's moment after a play — unless the player set one of their own. */
  _aimFit(A) {
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const top = R.topReserve || 0, bot = (R.bottomReserve || 0) + 90;   // the aim bar
    const room = Math.min(vw, vh - top - bot), z0 = R.cam.z;
    const want = room * 0.92 / (2 * (A.radius + 0.5) * CFG.TILE);
    const z1 = Math.max(R.minZoom ? R.minZoom() : 0.5, Math.min(z0, want));
    if (!(z1 < z0 - 1e-4)) return;
    UI.zoomAt(vw / 2, (top + vh - bot) / 2, z1 / z0);
    A.fit = { z0, z1: R.cam.z };
  },
  _aimUnfit(A) {
    if (Math.abs(R.cam.z - A.fit.z1) > 1e-4) return;   // the player's own pinch stands
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    UI.zoomAt(vw / 2, ((R.topReserve || 0) + vh - (R.bottomReserve || 0)) / 2, A.fit.z0 / R.cam.z);
  },

  confirmAim() {
    const A = this.aim;
    if (!A || this.playing) return;
    const can = Deck.canPlay(A.id);
    if (!can.ok) { this._refuse(can.why, A.go); this.endAim(); return; }
    // RE-VALIDATED FROM SCRATCH: the tint is never trusted (placement's rule)
    if (!Deck.validTarget(A.id, A.x, A.y)) {
      this._refuse(this._badGround(A), A.go);
      if (this._refusal) this._refusal.dataset.ground = '1';   // answered by ground that will take it
      return;
    }
    if (A.hover && !A.set) { this._refuse('Click the ground to choose where it lands.', A.go); return; }
    this._aimSync();
    // a card that would END SOMETHING says so, and asks twice (the two-tap
    // confirm the game uses for every act that cannot be undone)
    if (A.warn && !A.armed) {
      A.armed = true;
      this._aimSync();
      UI.cue('bad');
      return;
    }
    // the effect takes a WORLD POINT (js/deckfx.js): the middle of the
    // marked tile, exactly where the reticle's cross is drawn
    this._run(A.id, { x: A.x + 0.5, y: A.y + 0.5 }, A.thumb, false);
  },

  _badGround(A) {
    const c = Deck.card(A.id);
    if (typeof MapGen !== 'undefined' && !MapGen.onBoard(A.x, A.y)) return 'That is beyond the edge of the world.';
    if (c.target === 'explored' && !(S.map.explored && S.map.explored[A.y * CFG.W + A.x])) return 'Choose ground you have explored.';
    // charted by a card, never seen by the tribe's own eyes (js/deckfx-rival.js)
    if (c.target === 'explored' && Deck.litAt && Deck.litAt(A.x, A.y)) return Deck.EYES_WHY;
    return 'That ground will not take it.';
  },

  // the verdict on the mark's tile, said on the bar and in its colour
  _aimSync() {
    const A = this.aim;
    const c = Deck.card(A.id), fx = Deck.FX[A.id] || {};
    A.ok = Deck.validTarget(A.id, A.x, A.y);
    if (A.ok && this._refusal && this._refusal.dataset.ground) this._unsay();
    let warn = null;
    if (A.ok && fx.warn) { try { warn = fx.warn({ x: A.x + 0.5, y: A.y + 0.5 }) || null; } catch (e) { warn = null; } }
    A.warn = warn;
    if (!warn) A.armed = false;
    A.stat.textContent = !A.ok ? this._badGround(A)
      : warn ? this._sentence(warn) + (A.armed ? ' Tap ✓ again to confirm.' : '')
      : (A.set ? (c.target === 'explored' ? 'Strike here? Or pick other ground.' : 'Here? Or pick another point.')
               : 'Tap the ground, or drag the mark.');
    A.bar.classList.toggle('bad', !A.ok);
    A.bar.classList.toggle('warn', !!warn);
    /* a mouse that has only hovered has chosen nothing yet. BOOLEANS, always:
       a finger never hovers, so A.hover is undefined on touch, and
       classList.toggle(cls, undefined) FLIPS the class instead of setting it —
       every sync turned a good ✓ grey and back again (playtest g1: after a
       normal tap the button read disabled, the same tile tapped twice lit it) */
    const pick = !!A.hover && !A.set;
    A.go.classList.toggle('off', !A.ok || pick);
    A.go.textContent = pick ? 'Click the ground' : A.armed ? '✓ Confirm' : '✓ Here';
    const key = (A.ok ? (warn ? 'w' : 'v') : 'x') + A.radius;
    if (A.drawn !== key) { A.drawn = key; this._drawReticle(A, !A.ok ? '#e06550' : warn ? '#f0a040' : Deck.tier(c.tier).col); }
  },

  /* the mark: a dotted ring at the card's reach, the tile itself framed, a
     cross at its heart — laid out once per colour in WORLD pixels and scaled
     with the camera, so it lies on the ground it marks. It is an SVG (the
     operator's ruling, 2026-10-27: the effects and the card's chrome are
     drawn at the screen's own resolution, never in blown-up cells): at any
     zoom, on any screen, the browser draws it afresh at the pixels it has —
     it was a canvas of 2px cells stretched pixelated by the camera's zoom. */
  _drawReticle(A, col) {
    const TL = CFG.TILE, R0 = A.radius * TL, pad = 6, half = R0 + pad, S = half * 2, INK = this.INK, SH = 'rgba(0,0,0,0.55)';
    const f = v => +v.toFixed(2), TAU = Math.PI * 2;
    const ret = A.ret;
    ret.setAttribute('viewBox', `0 0 ${S} ${S}`);
    ret.setAttribute('width', S); ret.setAttribute('height', S);
    const circ = (r, a) => `<circle cx="${half}" cy="${half}" r="${f(r)}" fill="none" ${a}/>`;
    /* THE FLOOR OF THE REACH DARKENS THE GROUND, never lights it: a faint
       wash of the card's colour lifted grass to olive under a gold aim
       (dragonfire-aim: (76,96,43) inside against (42,66,34)) and to khaki
       under the truce's orange. One flat step of ink instead, laid first so
       every mark stands on it at full strength. */
    let h = `<circle cx="${half}" cy="${half}" r="${f(R0 - 2)}" fill="${INK}" fill-opacity="0.16"/>`;
    /* the reach: a ring of round dots, each on an ink bead with a shadow
       under it, so it reads on snow and sand alike — and so the antialiased
       rim of a gold dot lies on ink, never half-lit over the grass */
    const steps = Math.max(24, Math.round(TAU * R0 / 7)), dots = `pathLength="${steps}" stroke-dasharray="0 1" stroke-linecap="round"`;
    h += `<g transform="translate(1 1)">${circ(R0, `stroke="${SH}" stroke-width="3" ${dots}`)}</g>` +
      circ(R0, `stroke="${INK}" stroke-width="3.6" ${dots}`) + circ(R0, `stroke="${col}" stroke-width="2.2" ${dots}`);
    /* THE BUILDINGS' REACH, when it is shorter (Starfall 2 of 3, Dragonfire
       2.5): a DASHED ring, opaque, on a band of ink all round — the old
       sparse dots at 60% were invisible on grass (playtest g4) */
    if (A.inner > 0) {
      const R1 = A.inner * TL, n1 = Math.max(24, Math.round(TAU * R1 / 4));
      h += circ(R1, `stroke="${INK}" stroke-width="4.4"`) +
        circ(R1, `stroke="${col}" stroke-width="2.2" pathLength="${n1}" stroke-dasharray="0.72 0.28"`);
    }
    // the chosen tile, framed by its corners; the cross at its heart
    const t0 = half - TL / 2 + 1, t1 = half + TL / 2 - 1, L = 7;
    let d = '';
    for (const [x, y] of [[t0, t0], [t1, t0], [t0, t1], [t1, t1]]) {
      const sx = x === t0 ? 1 : -1, sy = y === t0 ? 1 : -1;
      d += `M${f(x)} ${f(y + sy * L)}L${f(x)} ${f(y)}L${f(x + sx * L)} ${f(y)}`;
    }
    d += `M${half - 4.5} ${half}H${half + 4.5}M${half} ${half - 4.5}V${half + 4.5}`;
    h += `<path d="${d}" fill="none" stroke="${SH}" stroke-width="2" stroke-linecap="square" transform="translate(1 1)"/>` +
      `<path d="${d}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="square" stroke-opacity="0.7"/>` +
      `<path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="square"/>`;
    ret.innerHTML = h;
    A.half = half;
    A.tr = ''; A.placed = null;
  },

  // the mark rides the camera: written only when it moves (no DOM reads)
  _aimPlace() {
    const A = this.aim, z = R.cam.z, TL = CFG.TILE, cx = R.cam.x, cy = R.cam.y;
    // asked every frame while aiming: nothing is built while nothing moved
    const p = A.placed;
    if (p && p[0] === cx && p[1] === cy && p[2] === z && p[3] === A.x && p[4] === A.y && p[5] === A.half) return;
    A.placed = [cx, cy, z, A.x, A.y, A.half];
    const sx = ((A.x + 0.5) * TL - cx) * z, sy = ((A.y + 0.5) * TL - cy) * z;
    const tr = `translate(${(sx - A.half * z).toFixed(1)}px,${(sy - A.half * z).toFixed(1)}px) scale(${z.toFixed(4)})`;
    if (tr !== A.tr) { A.tr = tr; A.ret.style.transform = tr; }
  },

  _aimTo(px, py) {
    const A = this.aim, t = R.screenToTile(px, py);
    if (t.x === A.x && t.y === A.y) return;
    A.x = t.x; A.y = t.y;
    A.armed = false;
    this._aimSync();
    this._aimPlace();
  },
  _onMark(px, py) {
    const A = this.aim, z = R.cam.z, TL = CFG.TILE;
    const sx = ((A.x + 0.5) * TL - R.cam.x) * z, sy = ((A.y + 0.5) * TL - R.cam.y) * z;
    return Math.hypot(px - sx, py - sy) <= Math.max(30, TL * z * 0.75);
  },

  _aimInput(layer) {
    layer.addEventListener('pointerdown', e => {
      const A = this.aim;
      e.preventDefault();
      if (!A || this.playing) return;
      try { layer.setPointerCapture(e.pointerId); } catch (err) {}
      A.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (A.ptrs.size === 1) {
        if (this._onMark(e.clientX, e.clientY)) { A.drag = true; this._aimTo(e.clientX, e.clientY); }
        else A.down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      } else if (A.ptrs.size === 2) {
        const [a, b] = [...A.ptrs.values()];
        A.pinchD = Math.hypot(a.x - b.x, a.y - b.y);
        A.down = null; A.drag = false;
      }
    });
    layer.addEventListener('pointermove', e => {
      const A = this.aim;
      if (!A) return;
      const p = A.ptrs.get(e.pointerId);
      /* a mouse SWEEPS the mark over the ground as a preview — and only a
         click (or Enter) commits it. The way to ✓ crosses the ground, so a
         hover that counted would spend the card wherever the cursor last
         crossed above the bar, not where the player pointed. */
      if (!p) {
        if (e.pointerType === 'mouse' && !A.set && !e.buttons) {
          if (!A.hover) { A.hover = true; this._aimSync(); }
          this._aimTo(e.clientX, e.clientY);
        }
        return;
      }
      if (A.ptrs.size === 1) {
        if (A.drag) this._aimTo(e.clientX, e.clientY);
        else if (A.down) {
          if (Math.hypot(e.clientX - A.down.x, e.clientY - A.down.y) > 8) A.down.moved = true;
          if (A.down.moved) {
            R.cam.x -= (e.clientX - p.x) / R.cam.z;
            R.cam.y -= (e.clientY - p.y) / R.cam.z;
            R.clampCam();
          }
        }
      } else if (A.ptrs.size === 2) {
        p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...A.ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (A.pinchD > 0) UI.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / A.pinchD);
        A.pinchD = d;
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    const up = e => {
      const A = this.aim;
      if (!A) return;
      A.ptrs.delete(e.pointerId);
      if (A.drag) { A.drag = false; A.set = true; this._aimSync(); }
      else if (A.down && !A.down.moved && performance.now() - A.down.t < 500) {
        this._aimTo(e.clientX, e.clientY);
        A.set = true;
        this._aimSync();
        UI.cue('ok');
      }
      if (A.ptrs.size < 2) A.pinchD = 0;
      if (!A.ptrs.size) A.down = null;
    };
    layer.addEventListener('pointerup', up);
    layer.addEventListener('pointercancel', e => {
      const A = this.aim;
      if (!A) return;
      A.ptrs.delete(e.pointerId);
      A.down = null; A.drag = false; A.pinchD = 0;
    });
    layer.addEventListener('wheel', e => {
      UI.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 0.89);
      e.preventDefault();
    }, { passive: false });
  },

  /* ---------------- TIMED EFFECTS ---------------- */
  /* Each card still running wears a chip beside the tribe: its own glyph
     inside a fine ring that drains clockwise (a vector the browser draws at
     the screen's own resolution — _chipSvg), and the time left — in days while there are
     days, in seconds on the last one (a game day is ten seconds). Tap it to
     hear what it is. Gone the moment Deck.tick expires the effect. */
  _timers() {
    const live = typeof S !== 'undefined' && S && S.deck;
    const list = live ? Deck.timers() : [];
    /* A CARD HELD AS CHARGES wears a chip too (Master Builders' next
       buildings): its count where the days would be, its ring the share of a
       card's worth still in hand. The card says so by carrying chip(n) →
       {label, frac, words} (js/deckfx-town.js); everything else is a timer. */
    if (live && S.deck.charges) for (const key in S.deck.charges) {
      // a card may keep its charges under a key of its own (`chargeKey`, e.g.
      // the pact's bands under 'pact'): the chip still belongs to the CARD
      const id = this._chargeCard(key), fx = id && Deck.FX[id], c = fx && fx.chip ? fx.chip(S.deck.charges[key]) : null;
      if (c) list.push({ id, charge: c });
    }
    const seen = {};
    let moved = false;
    for (const tm of list) {
      if (!Deck.card(tm.id)) continue;
      seen[tm.id] = 1;
      if (!this._chips[tm.id]) moved = true;
      const ch = this._chips[tm.id] || this._chip(tm.id);
      const label = tm.charge ? tm.charge.label : this._left(tm.left);
      if (ch.lab.textContent !== label) { ch.lab.textContent = label; moved = true; }
      ch.left = tm.left;
      ch.charge = tm.charge || null;
      this._ringDraw(ch, Math.max(0, Math.min(1, tm.charge ? tm.charge.frac : tm.frac)));
    }
    for (const id in this._chips) {
      if (seen[id]) continue;
      const ch = this._chips[id];
      delete this._chips[id];
      moved = true;
      const gone = () => { ch.el.remove(); this._fitChips(); };
      if (this._calm() || !ch.el.animate) gone();
      else { ch.el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.6)' }], { duration: 200, fill: 'forwards' }); setTimeout(gone, 210); }
    }
    if (moved) this._fitChips();
  },
  /* EVERY RUNNING CARD IS SEEN, OR COUNTED. The strip shares the bar's second
     row with the tribe and the day, and on a narrow phone two chips are
     already more than the row can give it — a chip cut in half by the
     overflow is a card running that nobody can see. So the strip is FITTED:
     every chip that fits is whole, and the rest are counted in a "+k" badge
     on the last one shown (a badge takes no room in the row), whose tap names
     them. Only a strip too narrow for one ring folds everything into a bare
     "+k" chip. Measured only when something changes (a chip comes or goes, a
     label changes width, the window resizes), never per frame. */
  _fitChips() {
    const tm = this.el && this.el.timers;
    if (!tm) return;
    const ids = Object.keys(this._chips);
    for (const id of ids) this._chips[id].el.style.display = '';
    if (this._badge && this._badge.parentNode) this._badge.remove();
    if (this._more && this._more.parentNode) this._more.remove();   // out, so an empty strip is :empty
    this._hidden = [];
    this._badgeOn = null;
    if (!ids.length || tm.scrollWidth <= tm.clientWidth + 1) return;
    let i = ids.length - 1;
    for (; i >= 0 && tm.scrollWidth > tm.clientWidth + 1; i--) {
      this._chips[ids[i]].el.style.display = 'none';
      this._hidden.unshift(ids[i]);
    }
    const k = this._hidden.length;
    if (i >= 0) {
      if (!this._badge) { this._badge = document.createElement('i'); this._badge.className = 'dkMoreB'; }
      this._badge.textContent = '+' + k;
      this._badgeOn = ids[i];
      this._chips[ids[i]].el.appendChild(this._badge);
      return;
    }
    let more = this._more;
    if (!more) {
      more = this._more = document.createElement('button');
      more.type = 'button';
      more.className = 'dkT dkMore';
      more.appendChild(document.createElement('b'));
      more.addEventListener('click', () => {
        const names = this._alsoRunning();
        if (names) { this._say(names, 'note', 4200); UI.cue('ok'); }
      });
    }
    more.firstChild.textContent = '+' + k;
    more.setAttribute('aria-label', k + ' cards running');
    tm.appendChild(more);
    // …and a row with no room even for the "+k" (a narrow phone with three
    // saved armies, build 154) shows nothing rather than half a button
    if (tm.scrollWidth > tm.clientWidth + 1) more.remove();
  },
  // the card a key of S.deck.charges belongs to: its own id, or the card that
  // names it as its `chargeKey`; null for a key no card wears a chip for
  _chargeCard(key) {
    if (Deck.FX[key] && Deck.card(key)) return key;
    for (const id in Deck.FX) if (Deck.FX[id] && Deck.FX[id].chargeKey === key && Deck.card(id)) return id;
    return null;
  },
  // the cards the strip had no room to show, named with their time left
  _alsoRunning() {
    const names = (this._hidden || []).map(id => {
      const ch = this._chips[id];
      return ch ? `${Deck.card(id).name} (${ch.charge ? ch.charge.words : this._left(ch.left, true)} left)` : null;
    }).filter(Boolean);
    return names.length ? 'Also running: ' + names.join(', ') + '.' : '';
  },
  /* the time left, rounded UP — a card played for 12 days says 12d, not 11d,
     until it has really spent one. The left-over float is shaved first:
     (now + 2) - now comes back as 2.0000000000000004, and its ceiling is 3. */
  _left(days, words) {
    const d = Math.ceil(days - 1e-6), s = Math.max(1, Math.ceil(days * CFG.DAY_MS / 1000 - 1e-6));
    if (days >= 1) return words ? `${d} day${d === 1 ? '' : 's'}` : d + 'd';
    return s + 's';
  },
  /* EACH RUNNING CARD WEARS ITS OWN GLYPH, AND SAYS ITSELF IN ONE LINE
     (playtest g1/g2): every chip on the strip wore its category's glyph —
     four buff cards, four identical little suns — and a tap printed the
     card's whole rules text, five or six lines over the map. A chip names
     its card in a glyph (a hammer for the builders, a sheaf for the harvest,
     a flame for the watchfires, a shield, a skull, a keep, a ghost, a wolf…;
     a card with none here wears its category's, as before — the eye for the
     spy, the crescent for the swallowed sun), and a tap answers with the
     name, the time left and this one short line. The glyphs themselves are
     CHIP_ICONS, below. */
  CHIP: {
    quick_hands:        { g: 'hammer', line: 'Building and upgrades go twice as fast.' },
    master_builders:    { g: 'house',  line: 'Your next buildings stand complete at once.' },
    harvest_festival:   { g: 'sheaf',  line: 'All gathering and work comes in 40% richer.' },
    bountiful_land:     { g: 'leaf',   line: 'Near your hall, everything comes in 50% richer.' },
    golden_age:         {              line: 'Everything 50% richer, built 50% faster.' },
    watchfires:         { g: 'flame',  line: 'Your tower archers and camps hit harder and reach farther.' },
    stone_skin:         { g: 'shield', line: 'Your buildings take half damage.' },
    unbreakable_hall:   { g: 'keep',   line: 'Your Town Center cannot fall.' },
    ancestors_host:     { g: 'ghost',  line: 'The host fights beside you, then fades.' },
    scouts_fire:        { g: 'fire',   line: 'Your fire keeps watch over the far ground.' },
    spy_hall:           {              line: 'You see their people wherever they go.' },
    blight:             { g: 'skull',  line: 'Their gathering and work fall by 40%.' },
    swallowed_sun:      {              line: 'Their sun is dark: they see less and strike softer.' },
    barbarian_pact:     { g: 'wolf',   line: 'War bands march on the rival instead of you.' },
    wonders_foundation: {              line: 'It waits for your Wonder to be laid.' },
  },
  /* THE GLYPHS ARE DRAWN, NOT PIXELLED (operator ruling, on their phone:
     "the special indicator in the top (says 13d), is pixelated. I think we
     need something a little more subtle and a slightly higher pixel
     count"). Each is a small vector silhouette in a 24-unit box — SVG path
     data laid through Path2D at the device's own resolution — so it is
     crisp on a 3x phone where the 12 x 10 bitmap was four-pixel blocks.
     { d: filled path, s: stroked path (w: its width), eo: even-odd fill,
     so a hole — an eye, a door — is cut out of its body }. A card names its
     own (CHIP.g); a card with none wears its category's (CAT). */
  CHIP_ICONS: {
    hammer: { d: 'M12.6 3.6l7.6 7.6-3.1 3.1-7.6-7.6z', s: 'M5 19.6l9.4-9.4', w: 2.6 },
    house:  { d: 'M12 3.2l8.8 7.6h-2.6v9.7h-4.6v-5.6h-3.2v5.6H5.8v-9.7H3.2z' },
    // an ear of wheat: the stalk, and kernels paired up it to the one at its tip
    sheaf:  { s: 'M12 21.5V7.5', w: 1.4,
              d: 'M12 3c1.3 1.1 1.3 3.2 0 4.5-1.3-1.3-1.3-3.4 0-4.5z M12 9.4C9.7 9.3 8.2 7.9 8 5.8c2.3.1 3.8 1.4 4 3.6z M12 9.4c2.3-.1 3.8-1.5 4-3.6-2.3.1-3.8 1.4-4 3.6z M12 13.2c-2.3-.1-3.8-1.5-4-3.6 2.3.1 3.8 1.4 4 3.6z M12 13.2c2.3-.1 3.8-1.5 4-3.6-2.3.1-3.8 1.4-4 3.6z M12 17c-2.3-.1-3.8-1.5-4-3.6 2.3.1 3.8 1.4 4 3.6z M12 17c2.3-.1 3.8-1.5 4-3.6-2.3.1-3.8 1.4-4 3.6z' },
    leaf:   { d: 'M19.5 3.5C10.6 3.8 5 8.6 5 15c0 1.5.3 2.8.9 3.9 1.3-3.8 4.1-7.4 8.6-9.6-3.6 2.9-6 6.4-7.1 10.7 1.1.5 2.3.7 3.6.7 6.4 0 9.7-6.4 8.5-17.2z' },
    flame:  { d: 'M12.3 2.5c.9 3.7 5.7 6.1 5.7 11.2a6 6 0 0 1-12 0c0-2.8 1.4-4.6 2.8-5.9.2 1.9 1 3.2 2.2 3.8-.6-3.5.4-6.8 1.3-9.1z' },
    shield: { d: 'M12 2.8l7.8 3.1v5.6c0 4.9-3.3 8.4-7.8 9.7-4.5-1.3-7.8-4.8-7.8-9.7V5.9z M12 5.9v12.6c2.9-1.1 5-3.7 5-7.1V7.8z', eo: 1 },
    keep:   { d: 'M4.5 3.5h3v2.2h2V3.5h5v2.2h2V3.5h3v5.3L18 10.3v10.2H6V10.3L4.5 8.8z M10.3 20.5v-3.8a1.7 1.7 0 0 1 3.4 0v3.8z', eo: 1 },
    ghost:  { d: 'M12 3a7.2 7.2 0 0 0-7.2 7.2V21l2.4-1.9 2.4 1.9 2.4-1.9 2.4 1.9 2.4-1.9 2.4 1.9V10.2A7.2 7.2 0 0 0 12 3z M9.4 8.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z M14.6 8.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z', eo: 1 },
    fire:   { d: 'M12.2 2.8c.8 2.7 4.1 4.6 4.1 8.3a4.3 4.3 0 0 1-8.6 0c0-2 1-3.3 2-4.2.2 1.4.8 2.3 1.7 2.7-.4-2.6.2-5 .8-6.8z M4.6 16.4l15.2 3.7-.5 2-15.2-3.7z M19.4 16.4L4.2 20.1l.5 2 15.2-3.7z' },
    skull:  { d: 'M12 3a7.6 7.6 0 0 0-7.6 7.6c0 2.6 1.3 4.5 3 5.6v3.3h2.2v-2.1h1.3v2.1h2.2v-2.1h1.3v2.1h2.2v-3.3c1.7-1.1 3-3 3-5.6A7.6 7.6 0 0 0 12 3z M9 8.8a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z M15 8.8a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z M12 12.6l1.1 2.2h-2.2z', eo: 1 },
    wolf:   { d: 'M4.6 3l4.5 4.6h5.8L19.4 3l.7 8.2-2.1 3.7L12 21.2l-6-6.3-2.1-3.7z M8.4 11.1l2.6 1.1-2.6.9z M15.6 11.1l-2.6 1.1 2.6.9z', eo: 1 },
    // the categories' own, for a card that names none
    sun:    { d: 'M12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8z', w: 1.6,
              s: 'M12 2.6v2.6 M12 18.8v2.6 M2.6 12h2.6 M18.8 12h2.6 M5.4 5.4l1.8 1.8 M16.8 16.8l1.8 1.8 M5.4 18.6l1.8-1.8 M16.8 7.2l1.8-1.8' },
    eye:    { d: 'M2.5 12C5 7.6 8.4 5.6 12 5.6s7 2 9.5 6.4C19 16.4 15.6 18.4 12 18.4S5 16.4 2.5 12z M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z M12 10.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z', eo: 1 },
    moon:   { d: 'M15.2 3.4a8.8 8.8 0 1 0 5.6 14.8A7.2 7.2 0 0 1 15.2 3.4z' },
    temple: { d: 'M12 3l9 4.6v1.6H3V7.6z M5 10.4h2.4v7.4H5z M10.8 10.4h2.4v7.4h-2.4z M16.6 10.4H19v7.4h-2.4z M3.5 18.8h17v2.2h-17z' },
    coin:   { d: 'M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 0 0 0-16.8z M12 6.4a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2z M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z', eo: 1 },
    swords: { s: 'M5 4.5l14 14 M19 4.5l-14 14 M4.5 16.5l3 3 M19.5 16.5l-3 3', w: 2 },
    bolt:   { d: 'M13.8 2.5L5 13.6h6.2L9.8 21.5l9.2-11.7h-6.3z' },
  },
  CAT_ICON: { buff: 'sun', intel: 'eye', curse: 'moon', wonder: 'temple', econ: 'coin', army: 'swords', strike: 'bolt' },
  chipGlyph(id) {
    const k = this.CHIP[id] && this.CHIP[id].g, c = Deck.card(id);
    return this.CHIP_ICONS[(k && this.CHIP_ICONS[k] && k) || this.CAT_ICON[c && c.cat] || 'coin'];
  },
  // the chip's one line: its own, else the card text's first sentence
  chipLine(id) {
    const e = this.CHIP[id];
    return e && e.line ? e.line : this._line(Deck.card(id).text);
  },
  _chip(id) {
    const c = Deck.card(id), t = Deck.tier(c.tier);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'dkT';
    el.dataset.id = id;
    el.style.setProperty('--tc', t.col);
    const glyph = this.chipGlyph(id), svg = this._chipSvg(glyph);
    const lab = document.createElement('b');
    el.append(svg, lab);
    el.setAttribute('aria-label', c.name);
    el.addEventListener('click', () => {
      const ch = this._chips[id], span = ch && ch.charge ? ch.charge.words : this._left(ch ? ch.left : 0, true);
      // the chip wearing the "+k" names the cards folded behind it too
      const also = this._badgeOn === id ? ' ' + this._alsoRunning() : '';
      this._say(`${c.name} — ${span} left. ${this.chipLine(id)}${also}`, 'note', 4200);
      UI.cue('ok');
    });
    this.el.timers.insertBefore(el, this._more && this._more.parentNode === this.el.timers ? this._more : null);   // "+k" stays last
    if (!this._calm()) el.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: this.SPRING });
    const ch = { el, svg, arc: svg.querySelector('.dkL'), lab, n: -1, left: 0, col: t.col, cat: c.cat, glyph };
    this._chips[id] = ch;
    return ch;
  },
  /* THE CHIP IS A VECTOR, DRAWN BY THE BROWSER AT THE SCREEN'S OWN
     RESOLUTION (operator ruling, 2026-10-27, on a desktop: "the counters in
     the header are pixelated too… higher pixel count"). It was a canvas
     sized at the device's pixel ratio at the moment it was made — 24 px on a
     desktop, and at a browser zoom or a scaled display (devicePixelRatio
     1.1, 1.25, 1.5…) a bitmap the browser then RESAMPLED to fit, which is
     exactly the soft, chunky ring the operator saw. Now it is an inline SVG:
     the seat, the track and the time left are three circles (the time left a
     dash along a 96-step path, draining clockwise from twelve o'clock), the
     glyph its own path data (CHIP_ICONS) — so it is laid out and
     antialiased by the browser at whatever resolution the screen has, 1x,
     2x, 3x or anything between, and never resampled. Quiet as before: a
     fine track round the glyph — the time already spent in a muted tone,
     the time left in soft gold — over a faint dark seat, the glyph in soft
     cream, and the count beside it in the HUD's own type (the bar's weight
     and size, its own text colour, no shadow). Nothing is redrawn but one
     attribute, and only when the drained share moves a step. */
  CHIP_PX: 24,            // the chip's ring, in CSS px
  CHIP_STEPS: 96,         // the ring drains in this many steps (ch.n counts the ones still lit)
  CHIP_RING: { track: 1.25, left: 1.6, glyph: 13 },   // CSS px: the track's width, the time left's, the glyph's box
  CHIP_TONE: { track: 'rgba(214,196,152,0.2)', left: '#d2ae5e', seat: 'rgba(10,7,4,0.42)', glyph: '#e8dab6' },
  _chipSvg(ic) {
    const NS = 'http://www.w3.org/2000/svg', T = this.CHIP_TONE, W = this.CHIP_RING, P = this.CHIP_PX, C = P / 2, r = C - 1;
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('class', 'dkRing');
    s.setAttribute('viewBox', `0 0 ${P} ${P}`);
    s.setAttribute('width', P); s.setAttribute('height', P);
    s.setAttribute('aria-hidden', 'true');
    ic = ic || this.CHIP_ICONS.coin;
    const gs = W.glyph / 24, o = C - 12 * gs;
    s.innerHTML =
      `<circle cx="${C}" cy="${C}" r="${C - 2.2}" fill="${T.seat}"/>` +
      `<circle cx="${C}" cy="${C}" r="${r}" fill="none" stroke="${T.track}" stroke-width="${W.track}"/>` +
      `<circle class="dkL" cx="${C}" cy="${C}" r="${r}" fill="none" stroke="${T.left}" stroke-width="${W.left}" stroke-linecap="round" ` +
        `pathLength="${this.CHIP_STEPS}" stroke-dasharray="0 ${this.CHIP_STEPS}" transform="rotate(-90 ${C} ${C})"/>` +
      `<g class="dkG" transform="translate(${o} ${o}) scale(${gs})" fill="${T.glyph}" stroke="${T.glyph}">` +
        (ic.d ? `<path d="${ic.d}" stroke="none" fill-rule="${ic.eo ? 'evenodd' : 'nonzero'}"/>` : '') +
        (ic.s ? `<path d="${ic.s}" fill="none" stroke-width="${ic.w || 1.6}" stroke-linecap="round" stroke-linejoin="round"/>` : '') +
      `</g>`;
    return s;
  },
  _ringDraw(ch, frac) {
    const n = Math.round(Math.max(0, Math.min(1, frac)) * this.CHIP_STEPS);
    if (n === ch.n) return;
    ch.n = n;
    // (a round cap on a zero-length dash still paints a dot: none left is none drawn)
    ch.arc.setAttribute('stroke-dasharray', n + ' ' + this.CHIP_STEPS);
    ch.arc.style.display = n > 0 ? '' : 'none';
  },

  /* ---------------- the stylesheet (injected only when the deck is built) ---------------- */
  css() {
    if (document.getElementById('deckUiCss')) return;
    const st = document.createElement('style');
    st.id = 'deckUiCss';
    st.textContent = `
body:not(.ingame) #dkSheet, body:not(.ingame) #dkInsp, body:not(.ingame) #dkAim,
body:not(.ingame) #dkAimBar, body:not(.ingame) #dkFly { display: none !important; }
body.dk-floor #toasts { z-index: 27; }
/* …except over a LIFTED card: the inspector is the player's to read, and a
   toast over its corner covered the tier badge and the card's own text
   (playtest g2). Under it while it is up — the refusal is said on the card's
   own line — and back over the sheet the moment it is put back */
body.dk-floor.dk-lifted #toasts { z-index: 23; }
/* an act's cinema cut has its top bar across the glass: the toasts step down
   below it for as long as it is in (Deck.armyFx.cineToasts sets the depth) */
#toasts { transform: translateY(var(--dk-cine, 0px)); }
body.dk-aiming #bottombar { visibility: hidden; }
/* the HUD's own plate (index.html #topbar .iconbtn, build 214): 44px tall as
   drawn, so no invisible reach; the count on a gold-rimmed boss at its corner,
   the button lifted (z-index) so the menu beside it never paints over the ring
   (tests/desktop-layout.mjs theDeckCountKeepsItsRing) */
#deckBtn { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
#deckBtn .dkIco { width: auto; height: 30px; display: block; filter: drop-shadow(0 2px 1px rgba(0,0,0,.7)); }   /* 91px tall: within its pixels at 3x */
/* the count on a dark oval in a gold ring, in the header's serif (build 217) */
#deckBtn .dkBadge { position: absolute; z-index: 1; top: -1px; right: -7px; min-width: 23px; height: 17px; padding: 0 5px; box-sizing: border-box;
  border-radius: 9px; background: radial-gradient(ellipse at 50% 35%, #3a2414, #160c05 75%); border: 1.5px solid #d9a94e; color: #f6e6bd; pointer-events: none;
  font: 700 13px/14px var(--numfont, Georgia, serif); font-variant-numeric: lining-nums; text-align: center;
  box-shadow: 0 0 0 1px #0d0703, 0 1px 3px rgba(0,0,0,.6); }
#deckBtn.empty .dkBadge { display: none; }
.dkArrive { position: fixed; width: 0; height: 0; z-index: 12; pointer-events: none; }
.dkArrive i { position: absolute; left: 0; top: 0; border-radius: 50%; box-shadow: 0 0 0 1px rgba(13,11,8,.85), 0 1.5px 0 #5c3a1c; }
#deckBtn.empty .dkIco { opacity: .55; }
/* THE STRIP IS FITTED, AND ITS "+k" IS WHOLE (playtest g1/g2). Two running
   cards with two-digit days needed 124px where a 390px phone's row leaves
   ~103-117, so the second always folded into "+1" with ~60px seemingly free.
   A chip is now its ring and its count and nothing else (no box: the ring's
   own dark disc is the container) — 48px, so two fit beside a "6/13" tribe
   and a "Day 12". The badge rides the last chip's corner, 5px proud of it:
   the strip's padding makes room for it INSIDE the clip (overflow: hidden
   cut its top half off), and an equal negative margin on top keeps the
   row's height exactly as it was. Since build 154 the saved armies share the
   row and can fill it, so the RIGHT padding stays a spacer (no negative
   margin there): a badge never reaches the map beside it (since build 218
   the strip rides the row's middle, between the day and the buttons). */
#dkTimers { display: flex; gap: 3px; flex: 0 1 auto; min-width: 0; overflow: hidden; padding: 6px 6px 0 0; margin: -6px 0 0 0; }
#dkTimers:empty { display: none; }
/* the count in the HUD's own type (the bar's face, weight and size, its own
   text colour, no shadow) — the chip is a quiet reminder, not a badge */
.dkT { position: relative; flex: 0 0 auto; display: inline-flex; align-items: center; gap: 3px; height: 32px; padding: 0;
  border: 0; border-radius: 0; background: none; color: var(--text, #f0e6d0); text-shadow: none;
  font: inherit; line-height: 1; letter-spacing: 0; font-variant-numeric: tabular-nums; }
.dkT::after { content: ''; position: absolute; left: 0; right: 0; top: -6px; bottom: -6px; }
.dkT svg.dkRing { width: 24px; height: 24px; flex: 0 0 auto; display: block; overflow: visible; }
.dkT.dkMore { padding: 0 7px; min-width: 30px; justify-content: center; color: #f3e2b4;
  border: 1px solid rgba(10,8,5,.6); border-radius: 8px; background: rgba(0,0,0,.3); }
.dkT .dkMoreB { position: absolute; top: -5px; right: -5px; min-width: 16px; height: 15px; padding: 0 3px; box-sizing: border-box;
  border-radius: 8px; background: #1c140c; border: 1.5px solid var(--tc); color: #f3e2b4; pointer-events: none; font-style: normal;
  font: 800 9.5px/12px -apple-system, "Segoe UI", Roboto, sans-serif; text-align: center; box-shadow: 0 1px 2px rgba(0,0,0,.6); }
@media (max-width: 359px) { .dkT { padding-right: 2px; } .dkT b { display: none; } }

#dkSheet { position: fixed; inset: 0; z-index: 24; display: none; }
#dkSheet.on { display: block; }
#dkSheet .dkBack { position: absolute; inset: 0; background: rgba(8,6,3,.62); }
#dkSheet .dkPanel { position: absolute; left: 0; right: 0; bottom: 0; margin: 0 auto; max-width: 1180px;
  background: var(--panel-bg); background-image: var(--wood-tex); border-radius: 16px 16px 0 0;
  border-top: 2px solid #5c421f; box-shadow: inset 0 1px 0 rgba(232,200,140,.22), 0 -10px 30px rgba(0,0,0,.6);
  padding: 4px 0 calc(var(--safe-bot, var(--sab, env(safe-area-inset-bottom, 0px))) + 8px); will-change: transform; }
/* the frame (build 214): square to the screen, the carved trim along its top,
   the banner and the corners riding over its edge */
#dkSheet .dkPanel { border-radius: 0; border-top: 0; padding-top: 10px;
  background-color: var(--hud-wood, #1b140d);
  background-image: radial-gradient(ellipse 70% 60% at 50% 0%, rgba(120,84,40,.22), rgba(0,0,0,0) 70%), linear-gradient(0deg, rgba(0,0,0,.26), rgba(255,222,160,.05) 60%, rgba(255,222,160,.08)), var(--wood-tex);
  box-shadow: 0 -1px 0 #0a0704, 0 -10px 30px rgba(0,0,0,.6); }
#dkSheet .dkPanel::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 4px; pointer-events: none;
  background: linear-gradient(#0b0704 0 1px, #f0cc6e 1px 2px, #a8782a 2px 3px, #0b0704 3px 4px); }
#dkSheet .dkBanner { position: absolute; left: 50%; top: -19px; z-index: 2; width: 176px; height: 38px; margin-left: -88px; pointer-events: none; }
#dkSheet .dkBanner svg { display: block; width: 100%; height: 100%; overflow: visible; }
#dkSheet .dkBanner b { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 7px; padding-top: 1px;
  font: 800 18px/1 var(--menufont); letter-spacing: 2px; text-transform: uppercase; color: #f6dc8c; text-shadow: 0 2px 0 #000, 0 0 6px rgba(0,0,0,.6); }
#dkSheet .dkBanner b img { width: 24px; height: 24px; filter: drop-shadow(0 1px 1px rgba(0,0,0,.8)); }
#dkSheet .dkC { position: absolute; z-index: 1; top: -5px; width: 30px; height: 30px; pointer-events: none; filter: drop-shadow(0 2px 2px rgba(0,0,0,.6)); }
#dkSheet .dkC svg { display: block; width: 100%; height: 100%; overflow: visible; }
#dkSheet .dkC.tl { left: -5px; }
#dkSheet .dkC.tr { right: -5px; transform: scaleX(-1); }
#dkSheet .dkGrip { visibility: hidden; }
#dkSheet .dkPanel:has(.dkBanner) .dkTitle { display: none; }
/* the ✕ is the build panel's own (build 219 — operator: "The 'x' should not be
   transparent. Match the [one] from the build menu"): a finger wide, on the
   frame's right corner, its plate's face SOLID, since the map shows under it */
#dkSheet .dkClose.hplate { position: absolute; z-index: 3; right: 12px; top: -22px; width: 44px; height: 44px; min-width: 0; min-height: 0; padding: 0;
  font: 400 21px/1 -apple-system, "Segoe UI", Roboto, sans-serif; letter-spacing: 0; color: #f3e2b4; }
#dkSheet .dkClose.hplate::before { background: var(--plate-face-solid); }
#dkSheet .dkGrab { touch-action: none; cursor: grab; }
#dkSheet .dkGrip { display: block; width: 46px; height: 5px; margin: 4px auto 0; border-radius: 3px; background: #6e5024; }
#dkSheet .dkHead { display: flex; align-items: center; gap: 10px; padding: 0 6px 0 16px; min-height: 46px; }
/* THE FRAMED SHEET (build 215): the grip it never showed takes no room, and
   the head is the tier tabs alone, under the banner's foot */
#dkSheet .dkPanel:has(.dkBanner) .dkGrip { display: none; }
#dkSheet .dkPanel:has(.dkBanner) .dkHead { display: block; min-height: 0; padding: 13px 10px 0; }
#dkSheet .dkTitle { font-family: var(--menufont); font-weight: 700; font-size: 17px; letter-spacing: 1.6px; text-transform: uppercase;
  color: #f2e6cd; text-shadow: 0 2px 0 rgba(20,12,4,.85); }
#dkSheet .dkCount { color: var(--dim); font-size: 12px; font-weight: 700; }
#dkSheet .dkClose { margin-left: 0; width: 46px; height: 46px; font-size: 16px; flex: 0 0 auto; }
/* THE TIERS ARE TABS ACROSS THE SHEET (DeckUI._tierTab, jumpTier): the
   HUD's plate each (its closed rim, its quiet face; the tier in view lit),
   the gem and the count over the tier's NAME in its own colour. A tab is as
   wide as its name needs and the rest share the width alike, so the strip
   runs edge to edge with nothing left over. A desktop sets each on one line. */
#dkSheet .dkTitle { white-space: nowrap; flex: 0 0 auto; }
#dkSheet .dkCount { display: none; }
#dkSheet .dkTiers { display: flex; gap: 4px; max-width: 680px; margin: 0 auto; }
#dkSheet .dkTier { position: relative; isolation: isolate; flex: 1 1 0; min-width: max-content; height: 44px; padding: 4px 6px;
  display: grid; grid-template-columns: auto auto; grid-template-rows: 18px 12px; justify-content: center; align-content: center;
  column-gap: 4px; row-gap: 2px; border: 0; border-radius: 0; background: none; color: var(--tc); cursor: pointer; -webkit-appearance: none; appearance: none; }
#dkSheet .dkTier::before { content: ''; position: absolute; inset: 0; z-index: -1; clip-path: var(--hud-chamfer);
  border: 8px solid transparent; border-image: var(--plate-rim) 32 / 8px stretch; background: var(--plate-face); }
#dkSheet .dkTier.on::before { background: var(--plate-face-lit); border-image-source: var(--plate-rim-lit); }
#dkSheet .dkTier:active:not(:disabled) { transform: translateY(1px); }
#dkSheet .dkTier .dkGem { width: 14px; height: 14px; align-self: center; justify-self: end; }
#dkSheet .dkTier b { justify-self: start; font: 800 13px/18px -apple-system, "Segoe UI", Roboto, sans-serif; color: #f3e2b4; text-shadow: 0 1px 0 #000;
  font-variant-numeric: tabular-nums; }
#dkSheet .dkTier .dkTn { grid-column: 1 / -1; text-align: center; white-space: nowrap; font: 700 9px/12px var(--menufont); letter-spacing: .2px;
  text-transform: uppercase; color: var(--tc); text-shadow: 0 1px 0 #000; }
#dkSheet .dkTier.on b { color: #fff3c8; }
#dkSheet .dkTier.on .dkTn { filter: brightness(1.18); }
#dkSheet .dkTier.none { opacity: .4; cursor: default; }
#dkSheet .dkTier:focus-visible { outline: 2px solid var(--gold, #e8c15a); outline-offset: 1px; }
#dkSheet .dkGem { width: 14px; height: 14px; display: block; flex: 0 0 auto; }
@media (max-width: 359px) {
  #dkSheet .dkPanel:has(.dkBanner) .dkHead { padding-left: 8px; padding-right: 8px; }
  #dkSheet .dkTiers { gap: 3px; }
  #dkSheet .dkTier { padding: 4px 4px; }
  #dkSheet .dkTier .dkTn { font-size: 8px; letter-spacing: 0; }
}
@media (min-width: 900px) {
  #dkSheet .dkTier { grid-template-columns: auto auto auto; grid-template-rows: 1fr; align-items: center; column-gap: 7px; height: 42px; padding: 0 16px; }
  #dkSheet .dkTier .dkTn { grid-column: auto; order: 1; font-size: 11px; letter-spacing: 1px; }
  #dkSheet .dkTier b { order: 2; }
}
#dkSheet .dkRow { display: flex; gap: 22px; overflow-x: auto; overflow-y: hidden; touch-action: pan-x; overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch; padding: 2px 16px 4px; scroll-padding: 0 16px; scroll-snap-type: x proximity; scrollbar-width: thin; }
#dkSheet .dkRow::before, #dkSheet .dkRow::after { content: ''; margin: auto; }
#dkSheet .dkGroup { position: relative; flex: 0 0 auto; display: flex; flex-direction: column; gap: 4px; }
/* a thin rule between one tier's cards and the next (the tab names the tier) */
#dkSheet .dkGroup + .dkGroup::before { content: ''; position: absolute; left: -12px; top: 14px; bottom: 34px; width: 1px; pointer-events: none;
  background: linear-gradient(rgba(214,170,74,0), rgba(214,170,74,.5) 18%, rgba(214,170,74,.5) 82%, rgba(214,170,74,0)); }
#dkSheet .dkCards { display: flex; gap: 10px; }
#dkSheet .dkCell { flex: 0 0 auto; width: var(--cw); display: flex; flex-direction: column; align-items: center; gap: 6px;
  padding: 10px 0 0; border: 0; background: none; color: inherit; scroll-snap-align: start; cursor: pointer; }
#dkSheet .dkCell .ccard { transition: transform .15s cubic-bezier(.2,1.35,.4,1); filter: drop-shadow(0 4px 6px rgba(0,0,0,.55)); }
#dkSheet .dkCell:active .ccard { transform: translateY(-6px); }
@media (hover: hover) { #dkSheet .dkCell:hover .ccard { transform: translateY(-4px); } }
#dkSheet .dkCell.dkOut .ccard { opacity: 0; }
#dkSheet .dkCap { max-width: 100%; min-height: 2.6em; font-size: 11px; line-height: 1.3; color: var(--dim); text-align: center;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
/* a refusal says WHY, and the why is longer than a kind line: it may take a
   third line before the ellipsis (a 320px phone's 88px card held two) */
#dkSheet .dkCap.no { color: #f0c48a; -webkit-line-clamp: 3; }
/* A LIFTED CARD HAS THE SCREEN: the sheet under the inspector's dim stands
   down entirely — its captions and name plates showed through the backdrop and
   ran into the card's own line ("QUICK HANDS" into "Nothing needs mending.",
   playtest g1/g2). Hidden, not removed: the cell keeps its box, so the card
   still flies back into its own slot, and the row is back the moment it lands */
#dkSheet.dkLifted .dkPanel > * { visibility: hidden; }
#dkSheet .dkHint { text-align: center; color: var(--dim); font-size: 11px; margin: 4px 16px 0; min-height: 14px; }
/* the framed sheet says nothing under its cards (a tap on one is plain), and
   its foot is the cards' own captions: the bar's line of hint is gone */
#dkSheet .dkPanel:has(.dkBanner) .dkHint { display: none; }
#dkSheet .dkPanel:has(.dkBanner) { padding-bottom: calc(var(--safe-bot, var(--sab, env(safe-area-inset-bottom, 0px))) + 6px); }
#dkSheet .dkEmpty { margin: 6px auto 10px; max-width: 360px; display: flex; flex-direction: column; align-items: center; gap: 8px;
  text-align: center; color: var(--dim); font-size: 13px; line-height: 1.45; padding: 0 8px; }
#dkSheet .dkEmpty b { font-family: var(--menufont); color: #f2e6cd; font-size: 15px; letter-spacing: 1px; text-transform: uppercase; }
#dkSheet .dkEmptyIco svg { width: 48px; height: 48px; opacity: .7; }

#dkInsp { position: fixed; inset: 0; z-index: 25; }
#dkInsp .dkIBack { position: absolute; inset: 0; background: rgba(6,4,2,.86); }
#dkInsp .dkIStage { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; pointer-events: none;
  padding: calc(var(--safe-top) + 16px) 16px calc(var(--sab, env(safe-area-inset-bottom, 0px)) + 18px); }
#dkInsp .dkISlot { position: relative; flex: 1 1 auto; min-height: 0; width: 100%; display: flex; align-items: center; justify-content: center; }
#dkInsp .dkISlot .ccard { pointer-events: auto; cursor: pointer; filter: drop-shadow(0 10px 18px rgba(0,0,0,.6)); }
/* the halo behind a lifted card: a soft glow of the tier's colour (DeckUI._px),
   sized and centred by its own inline style, on the inspector's dark backdrop */
#dkInsp .dkHalo { position: absolute; left: 50%; top: 50%; pointer-events: none; }
#dkInsp .dkIAct { flex: 0 0 auto; width: min(320px, 88vw); display: flex; flex-direction: column; align-items: center; gap: 7px; pointer-events: auto; }
#dkInsp .dkPlay { width: 100%; }
/* A PLAY THAT CANNOT BE PRESSED LOOKS IT: the plaques' disabled wash left the
   green banner a lit sage slab (playtest g2). Here it is an unlit plank —
   cold dark wood, dim rim, dim studs, grey lettering — sitting flush */
#dkInsp .dkPlay.cant { filter: none; cursor: default; }
#dkInsp .dkPlay.cant::before { filter: none; background: #26221c;
  box-shadow: inset 0 0 0 2px #110d08, inset 0 0 0 4px #4b4539, inset 0 0 0 6px #332e26, inset 0 0 0 7px #110d08,
    inset 0 9px 0 rgba(0,0,0,.32); }
#dkInsp .dkPlay.cant::after { opacity: .3; }
#dkInsp .dkPlay.cant .blab { color: #8a8273; text-shadow: none; }
#dkInsp .dkPlay.cant small { color: #6e675a; }
#dkInsp .dkPlay small:empty { display: none; }
#dkInsp .dkWhy { min-height: 0; color: #f0c48a; font-size: 13px; line-height: 1.35; text-align: center; text-shadow: 0 1px 0 #000; }
#dkInsp .dkWhy:empty { display: none; }
#dkInsp .dkTip { color: var(--dim); font-size: 11px; }
#dkInsp .dkIClose { position: absolute; top: calc(var(--safe-top) + 8px); right: 8px; width: 46px; height: 46px; font-size: 16px; }

#dkAim { position: fixed; inset: 0; z-index: 7; touch-action: none; cursor: crosshair; }
#dkAim .dkRet { position: absolute; left: 0; top: 0; display: block; overflow: visible; transform-origin: 0 0; pointer-events: none;
  animation: dkBreathe 1.3s ease-in-out infinite; }
/* the mark breathes by DIMMING, never by thinning: a gold gone translucent
   over the meadow is olive */
@keyframes dkBreathe { 0%, 100% { filter: none; } 50% { filter: brightness(.74); } }
#dkAimBar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 21; display: flex; align-items: center; gap: 10px;
  padding: 10px 10px calc(var(--safe-bot, var(--sab, env(safe-area-inset-bottom, 0px))) / 2 + 10px);
  background: var(--panel-bg); background-image: var(--wood-tex); border-top: 2px solid var(--tc);
  box-shadow: inset 0 1px 0 var(--edge), 0 -6px 18px rgba(0,0,0,.5); }
#dkAimBar button { flex: 0 0 auto; min-height: 48px; border-radius: 10px; border: 2px solid; font-size: 16px; font-weight: 800;
  box-shadow: 0 3px 8px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.12); }
#dkAimBar .dkANo { width: 48px; background: #6b2f26; border-color: #e08a74; color: #f8e4dc; }
#dkAimBar .dkAGo { min-width: 104px; padding: 0 14px; background: #3f6b2e; border-color: #9ed678; color: #eaf6dc; }
#dkAimBar .dkAGo.off { background: #3a3d33; border-color: #7b7f70; color: #b9bdae; }
#dkAimBar.warn .dkAGo { background: #7a5418; border-color: #f0b450; color: #fff0d0; }
#dkAimBar button:active { transform: translateY(1px); }
#dkAimBar .dkAInfo { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 9px; }
#dkAimBar .dkAThumb { flex: 0 0 auto; width: 38px; height: 46px; border: 2px solid var(--tc); border-radius: 4px; image-rendering: pixelated;
  background-size: cover, 60% auto, 100% 100%; background-position: center; background-repeat: no-repeat; box-shadow: 0 2px 6px rgba(0,0,0,.6); }
#dkAimBar .dkAText { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
#dkAimBar .dkAName { font: 700 13px var(--menufont); letter-spacing: 1px; text-transform: uppercase; color: #f2e6cd;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#dkAimBar .dkAStat { font-size: 12px; line-height: 1.3; color: var(--dim); }
#dkAimBar.bad .dkAStat { color: #f0a090; }
#dkAimBar.warn .dkAStat { color: #f4c470; font-weight: 700; }

#dkFly { position: fixed; inset: 0; z-index: 26; overflow: hidden; }
#dkFly i, #dkFly canvas, #dkFly svg { position: absolute; display: block; pointer-events: none; }
/* the card: the top layer, opaque, burning into light as it leaves (DeckUI._run);
   the holder is its own group, so the glaze screens over the card's face alone */
#dkFly .dkFCard { position: absolute; transform-origin: 50% 50%; will-change: transform; isolation: isolate; }
#dkFly .dkFCard .dkBurn { inset: 0; border-radius: calc(var(--w, 176px) * .02); opacity: 0; mix-blend-mode: screen;
  background: linear-gradient(160deg, #fff6d8 0%, var(--tc) 46%, #fff3cf 72%, #fff6d8 100%); }
#dkFly .dkFCard.dz4 { visibility: hidden; }
/* the two-frame rim flash: hard borders, switched on and off */
#dkFly .dkRim { left: -4px; top: -4px; right: -4px; bottom: -4px; border: 4px solid var(--tc); opacity: 0; }
#dkFly .dkRim.b { left: -6px; top: -6px; right: -6px; bottom: -6px; border: 3px solid #fff6d8; box-shadow: 0 0 0 3px var(--tc); }
/* every light below the card is smooth at the screen's own resolution, hidden
   but for its moment (the operator's ruling, 2026-10-27 — DeckUI._px) */
#dkFly .dkPx { left: var(--cx); top: var(--cy); opacity: 0; }
/* the flash darkens the world for a beat (a lit dither here was lime over the meadow) */
#dkFly .dkFlash { inset: 0; opacity: 0; background: rgba(13,11,8,.42); }
/* a spark: a round solid bead with a fine ink edge — never a fading gold */
#dkFly .dkSpark { width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; background: var(--tc);
  box-shadow: 0 0 0 1px rgba(13,11,8,.85); opacity: 0; }
#dkFly .dkSpark.ember { background: #ffe7a0; }
#dkFly .dkSpark.trail { width: 6px; height: 6px; margin: -3px 0 0 -3px; }
#dkFly .dkChipGlow { border-radius: 8px; opacity: 0; box-shadow: 0 0 0 2px var(--tc), 0 0 0 4px rgba(10,7,3,.85); }
#dkFly .dkGood { width: 22px; height: 22px; margin: -11px 0 0 -11px; opacity: 0;
  filter: drop-shadow(0 1px 0 rgba(0,0,0,.8)); }
@media (prefers-reduced-motion: reduce) {
  #dkAim .dkRet { animation: none; }
  #dkSheet .dkCell .ccard { transition: none; }
  #dkSheet .dkCell:active .ccard, #dkSheet .dkCell:hover .ccard { transform: none; }
}
`;
    document.head.appendChild(st);
  },
};
window.DeckUI = DeckUI;
