/* THE SETTINGS PAGE, OVERHAULED — the contract for js/settings.js and
   js/feedback.js (and migration 0009's door, through the test mock).

   1. PUBLIC, FOR EVERY DEVICE (build 106 — staged behind the card test link
      from build 100). One predicate, SettingsPage.live() = PUBLIC ||
      Deck.devOn(), and PUBLIC is true: on a device the card test link never
      touched the new page stands in for the old screen, under the same
      screen name, from the title and from the pause menu, and its back
      button returns to whichever it came from. The OLD screen's markup stays
      as the page's stand-down — with the page switched off it still paints
      itself.
   2. ONLY REAL SETTINGS. The page's controls are exactly the known set —
      nothing unrecognised — and each one changes what it says it changes:
      the two audio switches and their dials (Sound), the autosave cadence
      (Backend.autosaveDays and its key), the unit tips (UI.helpHidden). No
      Controls tab, no Graphics tab, no language picker — and no lesson
      switch since the old opt-in lesson was retired (build 208; the journey
      teaches a new player now). A card with nothing real in
      it is not drawn: the chief's name waits for the cloud, the save-file
      button for a game in progress.
   3. THE CADENCE IS SMALL: one segmented bar on one row, measured at 390.
   4. THE FORM: no report leaves without a valid email and a message, and
      the refusal says why; a good one sends FormSubmit's exact fields to
      the operator's address and a copy to submit_feedback; a failed email
      is KEPT in the outbox and goes again — on 'online' and on the next
      load — and the player is told plainly which happened; FormSubmit's
      "needs activation" is not delivery; a 404 from the copy's door (0009
      not applied) is silent; the client rate-limits; and a page that is not
      the site sends nothing at all.
   5. THE ERROR RING: script errors, rejected promises and the frame loop's
      recovered faults are kept (last 20) and ride in a Bug or Crash report;
      an Idea carries no technical details unless asked. What is not the
      game's fault (PX-51) — a network blip's rejection, another origin's
      "Script error." — is kept too, tagged 'net' or 'external', and never
      counts in the run's error tally.
   6. IT FITS at 390x844, 430x932, 768x1024, 1440x900, 1920x1080 and a
      phone on its side (844x390): no sideways scroll, no clipped tab label,
      the frame inside the window and every rail plaque inside the frame —
      and on a wide window the frame keeps one height on every tab and
      stands in the middle of the window, never in its top half.
   7. CHROME IS DRAWN AT THE DEVICE'S OWN RESOLUTION (the operator's ruling
      on UI chrome): measured in the live page at eight sizes, every raster
      the page draws is shown at or below its own pixels on a 3x screen
      (CSS size × 3 ≤ natural size); the frame's corners are vectors; the
      patch-notes painting, a scene, is never stretched past 2x on a desktop.

     node tests/settings.mjs      # exits non-zero on any regression */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = 'file://' + join(root, 'index.html');

const res = {}, fails = [];
const ck = (n, ok, i) => { res[n] = (ok ? 'PASS' : 'FAIL') + (i ? ' — ' + i : ''); if (!ok) fails.push(n); };

/* ---- 1a. the gate and the stand-down (the source) ---- */
const html = readFileSync(join(root, 'index.html'), 'utf8');
// the build the page reports is the shared code ?v= — read it, never a literal (a
// literal went red on the first deploy after the one it was written on)
const CODE_V = +html.match(/js\/config\.js\?v=(\d+)/)[1];
{
  // the old screen stays in the markup as the page's stand-down (a cached
  // older script, or the switch turned back off) — as it stood when the new
  // page was staged (ffbeaea)
  const a = html.indexOf('  <!-- SETTINGS is three quiet rows'), b = html.indexOf('  <div class="screen" id="scrPaused">');
  const h = a >= 0 && b > a ? createHash('sha256').update(html.slice(a, b)).digest('hex') : '';
  ck('theOldScreenStandsByAsTheFallback', h === '73de79abfb979a32c4832f99e73c834dd403108575f0bafb1b8f96e3a4f07660', h.slice(0, 16));
  const src = readFileSync(join(root, 'js/settings.js'), 'utf8');
  ck('theGateIsOnePredicate', /PUBLIC:\s*true/.test(src) && !/PUBLIC:\s*false/.test(src) && (src.match(/Deck\.devOn\(\)/g) || []).length === 1 &&
    /SettingsPage\.live\(\)\) scr = SettingsPage\.mount\(\)/.test(readFileSync(join(root, 'js/screens.js'), 'utf8')),
    'SettingsPage.live(): PUBLIC || Deck.devOn(), and PUBLIC is true');
}

/* ---- 0. the art (PixelLab, assets/ui/settings/) — square, true alpha (the
   icons sit on wood), and big enough for where they are drawn: the tab icons
   are 128px, the report-kind icons were RE-MADE at a finer native size (the
   64px set was shown at 28 CSS px on a wide window — 1.31x its pixels at 3x),
   and the frame's corner is a vector now, so no corner picture ships at all.
   Whether each is drawn within its pixels is MEASURED, in §7; the painting
   carries a real pixel count; nothing asks for nearest-neighbour ---- */
{
  const png = (f) => {
    const buf = readFileSync(join(root, 'assets/ui/settings', f));
    return { sig: buf.slice(1, 4).toString(), w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: buf[25] };
  };
  const bad = [];
  const want = { 'tab-general.png': 128, 'tab-audio.png': 128, 'tab-saves.png': 128, 'tab-feedback.png': 128, 'tab-notes.png': 128,
    'kind-bug.png': 96, 'kind-idea.png': 96, 'kind-crash.png': 96, 'kind-other.png': 96 };   // at least
  for (const [f, n] of Object.entries(want)) {
    let p; try { p = png(f); } catch (e) { bad.push(f + ' missing'); continue; }
    if (p.sig !== 'PNG' || p.w < n || p.h !== p.w) bad.push(f + ' ' + p.w + 'x' + p.h);
    if (p.type !== 6) bad.push(f + ' not true alpha (type ' + p.type + ')');
  }
  let gone = true; try { png('corner.png'); gone = false; } catch (e) {}
  if (!gone) bad.push('corner.png still ships (the corner is drawn as a vector)');
  let art; try { art = png('notes-art.png'); } catch (e) { art = null; }
  if (!art || art.w < 640 || art.w / art.h < 1.8) bad.push('notes-art ' + (art ? art.w + 'x' + art.h : 'missing'));
  ck('theArtShipsAtItsSizes', bad.length === 0, bad.join('; ') || 'nine icons and a ' + art.w + 'x' + art.h + ' painting');
  ck('andNothingAsksForNearestNeighbour', !/pixelated|crisp-edges/.test(readFileSync(join(root, 'js/settings.js'), 'utf8')), '');
}

const MOCK = `
  window.__MOCK = (() => {
    const st = { uid: 'mock-uid-0001', calls: [], mails: [], rpcs: [], mail: 'ok', rpc: 'ok' };
    const session = () => ({ access_token: 't', refresh_token: 'r', user: { id: st.uid } });
    const auth = {
      async getSession() { return { data: { session: null }, error: null }; },
      async signInAnonymously() { return { data: { session: session() }, error: null }; },
      async refreshSession() { return { data: { session: session() }, error: null }; },
    };
    const rest = (method, path, body) => {
      st.calls.push({ method, path });
      if (path.indexOf('https://formsubmit.co/ajax/') === 0) {
        if (st.mail === 'throw') throw new TypeError('Failed to fetch');
        st.mails.push({ path, body: JSON.parse(JSON.stringify(body)) });
        if (st.mail === 'activate') return { success: 'false', message: 'This form needs Activation. We\\'ve sent you an email containing an Activate Form link.' };
        return { success: 'true', message: 'The form was submitted successfully.' };
      }
      if (path === '/rpc/submit_feedback') {
        st.rpcs.push(JSON.parse(JSON.stringify(body)));
        if (st.rpc === '404') return { error: { status: 404, code: 404, message: 'Could not find the function public.submit_feedback' } };
        return { ok: true };
      }
      if (path.startsWith('/profiles') && method === 'GET') return [{ id: st.uid, chief_name: 'Ashka' }];
      return method === 'GET' ? [] : null;
    };
    return { st, auth, rest };
  })();
  window.__NEO_BACKEND_MOCK = { auth: window.__MOCK.auth, rest: window.__MOCK.rest };
`;
const b = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const allErrs = [];
const open = async (opts) => {
  opts = opts || {};
  const ctx = await b.newContext({ viewport: opts.vp || { width: 390, height: 844 }, deviceScaleFactor: opts.dpr || 1 });
  if (opts.clear !== false) await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('st-once')) { localStorage.clear(); sessionStorage.setItem('st-once', '1'); } } catch (e) {} });
  if (opts.init) await ctx.addInitScript(opts.init);
  if (opts.mock) await ctx.addInitScript(MOCK);
  const p = await ctx.newPage();
  const reqs = [];
  p.on('request', r => reqs.push(r.url()));
  p.on('pageerror', e => { if (!opts.expectErrors) allErrs.push((opts.tag || '') + ': ' + e); });
  await p.goto(url + (opts.q || ''), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(m => window.Screens && Screens.current === 'title' && (!m || Backend.isReady()), !!opts.mock, { timeout: 60000 });
  return { ctx, p, reqs };
};

/* ---- 1b. a device the card test link never touched: the new page; and
   switched off, the old screen still paints itself ---- */
{
  const { ctx, p } = await open({ tag: 'plain' });
  await p.waitForFunction(() => document.readyState === 'complete', null, { timeout: 30000 });
  const r = await p.evaluate(() => {
    Screens.backTo = 'title'; Screens.show('settings');
    const nu = document.getElementById('scrSetx');
    return { live: SettingsPage.live(), dev: Deck.devOn(), cur: Screens.current, newShown: !!nu && nu.classList.contains('show'),
      oldShown: document.getElementById('scrSettings').classList.contains('show'), css: !!document.getElementById('setxCss') };
  });
  ck('everyDeviceGetsTheNewPage', r.live && !r.dev && r.cur === 'settings' && r.newShown && !r.oldShown && r.css, JSON.stringify(r));
  // the stand-down: PUBLIC off on a device with no flag, and the old screen is back, painting its rows
  const f = await p.evaluate(() => {
    SettingsPage.PUBLIC = false; Screens.show('title'); Screens.show('settings');
    const old = document.getElementById('scrSettings'), nu = document.getElementById('scrSetx');
    const o = { cur: Screens.current, oldShown: old.classList.contains('show'), newShown: !!nu && nu.classList.contains('show'),
      cadSel: old.querySelector('#setCadence .abtn.sel') ? old.querySelector('#setCadence .abtn.sel').dataset.v : null };
    SettingsPage.PUBLIC = true;
    return o;
  });
  ck('andSwitchedOffTheOldScreenStillPaintsItself', f.cur === 'settings' && f.oldShown && !f.newShown && f.cadSel === '2', JSON.stringify(f));
  await ctx.close();
}

/* ---- 1d. the two pieces that run for EVERYONE cost nothing and send
   nothing: the error ring is two listeners that do no work until an error,
   and the outbox retry is one storage read — with the mock answering every
   door, a device that never wrote a report sends nothing past the retry's
   moment, and writes nothing to the device ---- */
{
  const { ctx, p } = await open({ mock: true, tag: 'everyone' });
  await p.waitForFunction(() => performance.now() > 8000, null, { timeout: 30000, polling: 250 });
  const r = await p.evaluate(() => ({
    mails: __MOCK.st.mails.length, rpcs: __MOCK.st.rpcs.length, live: SettingsPage.live(),
    keys: ['neo-feedback-outbox', 'neo-errlog', 'neo-feedback-sent'].filter(k => localStorage.getItem(k) != null),
    ring: Feedback.errors().length,
  }));
  ck('forEveryoneTheRingAndTheRetrySendNothing', r.mails === 0 && r.rpcs === 0 && r.keys.length === 0 && r.ring === 0, JSON.stringify(r));
  await ctx.close();
}

/* ---- 1c, 2, 3. the new page, its doors, and only real settings ---- */
{
  const { ctx, p } = await open({ mock: true, tag: 'staged' });
  const r = await p.evaluate(async () => {
    const o = {};
    const shown = id => { const e = document.getElementById(id); return !!(e && e.classList.contains('show')); };
    Screens.backTo = 'title'; Screens.show('settings');
    o.live = SettingsPage.live();
    o.title = { cur: Screens.current, nu: shown('scrSetx'), old: shown('scrSettings') };
    const tabsShown = () => Array.from(document.querySelectorAll('#scrSetx .sxTab')).filter(t => getComputedStyle(t).display !== 'none').map(t => t.dataset.tab).join(',');
    o.tabsTitle = tabsShown();
    document.querySelector('#scrSetx .sxBack').click();
    o.backToTitle = Screens.current;
    // …and from the pause menu, through its own button
    G.newGame('424242', 'moderate', 'medium'); Screens._demo = false;
    Screens.show('paused');
    document.getElementById('btnPauseSettings').click();
    o.pause = { cur: Screens.current, nu: shown('scrSetx') };
    document.querySelector('#scrSetx .sxBack').click();
    o.backToPause = Screens.current;
    Screens.backTo = 'paused'; Screens.show('settings');

    // the tabs: these five over a game (the pause's Game tab first), the four without it from the title
    o.tabs = tabsShown();
    // every control on every tab, named by what it does — the settings, and
    // over a game the pause's own six (build 214: the pause menu and the
    // settings are one page; their ids are what the game presses), and the
    // Load & Save tab's way into the Load page (build 224: Load left the title)
    const KNOWN = /^(tog:unithelp|tog:boxselect|tog:mute-sfx|tog:mute-music|vol:sfx|vol:music|cad:[0125]|in:sxChief|act:export-file|act:export-id|act:import-id|act:load|kind:(bug|idea|crash|other)|in:sxEmail|in:sxName|in:sxMsg|in:sxAttach|send|act:flush|in:btnPauseResume|in:btnPauseSave|in:btnPauseLoad|in:btnPauseHow|in:btnQuitTitle|in:btnResign|in:btnPauseSkipJourney)$/;
    o.controls = [];
    for (const t of SettingsPage.TABS) {
      SettingsPage.open(t.k);
      await new Promise(r => setTimeout(r, 30));
      for (const el of document.querySelectorAll('#scrSetx .sxPane button, #scrSetx .sxPane input, #scrSetx .sxPane textarea, #scrSetx .sxPane select')) {
        const name = el.classList.contains('sxTog') ? 'tog:' + el.dataset.act
          : el.classList.contains('sxVol') ? 'vol:' + el.dataset.bus
            : el.dataset.cad != null ? 'cad:' + el.dataset.cad
              : el.dataset.kind ? 'kind:' + el.dataset.kind
                : el.classList.contains('sxSend') ? 'send'
                  : el.dataset.act ? 'act:' + el.dataset.act
                    : el.id ? 'in:' + el.id : el.tagName.toLowerCase() + '?';
        o.controls.push(name);
      }
    }
    o.unknown = o.controls.filter(c => !KNOWN.test(c));
    o.hasSelect = !!document.querySelector('#scrSetx select');
    // the pause's buttons never leave the document, whichever tab is open
    // (the game finds them by id: Screens.onPaused writes the way out's label)
    const six = ['btnPauseResume', 'btnPauseSave', 'btnPauseLoad', 'btnPauseHow', 'btnQuitTitle', 'btnResign'];
    o.parked = six.filter(id => !(document.getElementById(id) && document.getElementById(id).isConnected));
    Screens.show('paused');
    o.pausedAgain = { cur: Screens.current, tab: SettingsPage.tab, inPane: six.every(id => !!document.querySelector('#scrSetx .sxPane #' + id)) };
    Screens.backTo = 'paused'; Screens.show('settings');

    // AUDIO: the switches and the dials change Sound
    SettingsPage.open('audio');
    const q = s => document.querySelector('#scrSetx ' + s);
    Sound.setMusic(true); Sound.setSfx(true); SettingsPage.paintAudio();
    q('[data-act="mute-music"]').click();
    o.musicOff = { on: Sound.musicOn(), key: Sound.lsGet('neo-music'), aria: q('[data-act="mute-music"]').getAttribute('aria-checked'), pct: q('.sxAud[data-bus="music"] .sxPct').textContent };
    q('[data-act="mute-music"]').click();
    o.musicOn = Sound.musicOn();
    q('[data-act="mute-sfx"]').click();
    o.sfxOff = { on: Sound.sfxOn(), key: Sound.lsGet('neo-sfx') };
    q('[data-act="mute-sfx"]').click();
    o.sfxOn = Sound.sfxOn();
    const sl = q('.sxVol[data-bus="sfx"]');
    sl.value = '75'; sl.dispatchEvent(new Event('input', { bubbles: true }));
    o.sfxVol = { vol: Sound.vol('sfx'), key: Sound.lsGet('neo-sfx-vol'), pct: q('.sxAud[data-bus="sfx"] .sxPct').textContent };
    const ml = q('.sxVol[data-bus="music"]');
    ml.value = '0'; ml.dispatchEvent(new Event('input', { bubbles: true }));
    o.musicZero = { on: Sound.musicOn(), pct: q('.sxAud[data-bus="music"] .sxPct').textContent, tog: q('[data-act="mute-music"]').getAttribute('aria-checked') };
    Sound.setVol('music', Sound.DEFAULT_VOL.music); Sound.setVol('sfx', Sound.DEFAULT_VOL.sfx); Sound.setMusic(false);

    // SAVES: the cadence
    SettingsPage.open('saves');
    q('[data-cad="5"]').click();
    o.cad5 = { days: Backend.autosaveDays, key: localStorage.getItem('neo-autosave-days'), on: q('[data-cad="5"]').classList.contains('on') && !q('[data-cad="2"]').classList.contains('on') };
    q('[data-cad="0"]').click();
    o.cad0 = Backend.autosaveDays;
    q('[data-cad="2"]').click();
    o.saveFile = !!q('[data-act="export-file"]');
    o.idRows = !!q('[data-act="export-id"]') && !!q('[data-act="import-id"]');
    const seg = q('.sxSeg').getBoundingClientRect();
    const segs = Array.from(document.querySelectorAll('#scrSetx .sxSeg button')).map(x => x.getBoundingClientRect());
    o.seg = { h: Math.round(seg.height), w: Math.round(seg.width), rows: new Set(segs.map(x => Math.round(x.top))).size, n: segs.length };
    // the old cadence, for scale (four 54px plaques over two rows)
    const oc = document.getElementById('setCadence');
    const sc = document.getElementById('scrSettings'); sc.classList.add('show');
    o.oldSeg = { h: Math.round(oc.getBoundingClientRect().height), w: Math.round(oc.getBoundingClientRect().width) };
    sc.classList.remove('show');

    // GENERAL: the unit tips (and no lesson switch: the old lesson is gone)
    SettingsPage.open('general');
    o.lessonGone = !q('[data-act="tut"]') && !/guided lesson/i.test(document.getElementById('scrSetx').textContent);
    const hh = UI.helpHidden;
    q('[data-act="unithelp"]').click();
    o.unit = { before: hh, after: UI.helpHidden, key: localStorage.getItem('neo-unit-help') };
    q('[data-act="unithelp"]').click();
    // a mouse's left drag: the box round the player's people, or the map (UI.boxOn)
    const bx = q('[data-act="boxselect"]');
    o.box = { shown: !!bx, mouse: matchMedia('(any-pointer: fine)').matches };
    if (bx) {
      o.box.before = UI.boxOn(); bx.click();
      o.box.after = UI.boxOn(); o.box.key = localStorage.getItem('neo-box-select'); o.box.aria = bx.getAttribute('aria-checked');
      bx.click(); o.box.back = UI.boxOn();
    }
    o.chief = !!q('#sxChief');
    await new Promise(r => setTimeout(r, 200));
    o.chiefName = q('#sxChief') ? q('#sxChief').value : null;
    o.chronicle = !!document.querySelector('#scrSetx .sxLog');
    return o;
  });
  ck('itIsTheNewPage', r.live && r.title.cur === 'settings' && r.title.nu && !r.title.old, JSON.stringify(r.title));
  ck('reachableFromTheTitleAndThePause', r.backToTitle === 'title' && r.pause.cur === 'settings' && r.pause.nu && r.backToPause === 'paused',
    JSON.stringify({ t: r.backToTitle, p: r.pause, back: r.backToPause }));
  ck('fiveTabsInAGameFourAtTheTitle', r.tabs === 'game,general,saves,feedback,notes' && r.tabsTitle === 'general,saves,feedback,notes',
    `in a game: ${r.tabs}; from the title: ${r.tabsTitle}`);
  ck('everyControlIsARealSetting', r.unknown.length === 0 && !r.hasSelect, r.unknown.join(',') || r.controls.length + ' controls, all known');
  ck('thePausesButtonsNeverLeaveTheDocument', r.parked.length === 0 && r.pausedAgain.cur === 'paused' && r.pausedAgain.tab === 'game' && r.pausedAgain.inPane,
    r.parked.length ? 'gone after another tab: ' + r.parked.join(', ') : JSON.stringify(r.pausedAgain));
  ck('theDragToSelectSwitchSwitchesWhatALeftDragDoes', r.box.shown === r.box.mouse && (!r.box.shown ||
    (r.box.before === true && r.box.after === false && r.box.key === '0' && r.box.aria === 'false' && r.box.back === true)), JSON.stringify(r.box));
  ck('theMusicSwitchSwitchesTheMusic', r.musicOff.on === false && r.musicOff.key === '0' && r.musicOff.aria === 'false' && r.musicOff.pct === 'Off' && r.musicOn === true,
    JSON.stringify(r.musicOff) + ' then ' + r.musicOn);
  ck('theEffectsSwitchSwitchesTheEffects', r.sfxOff.on === false && r.sfxOff.key === '0' && r.sfxOn === true, JSON.stringify(r.sfxOff));
  ck('theDialSetsTheLevel', r.sfxVol.vol === 75 && r.sfxVol.key === '75' && r.sfxVol.pct === '75%', JSON.stringify(r.sfxVol));
  ck('andZeroIsMute', r.musicZero.on === false && r.musicZero.pct === 'Off' && r.musicZero.tog === 'false', JSON.stringify(r.musicZero));
  ck('theCadenceSetsTheAutosave', r.cad5.days === 5 && r.cad5.key === '5' && r.cad5.on && r.cad0 === 0, JSON.stringify(r.cad5) + ' / off=' + r.cad0);
  // the operator: "the save rate options buttons are too large" — the old row
  // was four 44px plaques across the whole width
  ck('theCadenceIsOneSmallBar', r.seg.n === 4 && r.seg.rows === 1 && r.seg.h <= 34 && r.seg.w <= 320 &&
    r.seg.h * r.seg.w < 0.7 * r.oldSeg.h * r.oldSeg.w,
    JSON.stringify(r.seg) + ' vs the old ' + r.oldSeg.w + 'x' + r.oldSeg.h);
  ck('theOldLessonSwitchIsGone', r.lessonGone === true, String(r.lessonGone));
  ck('theUnitTipsSwitchIsTheUnitTips', r.unit.after === !r.unit.before && r.unit.key === (r.unit.after ? '1' : '0'), JSON.stringify(r.unit));
  ck('theConditionalCardsAppearWhenTheyAreReal', r.saveFile && r.idRows && r.chief && r.chiefName === 'Ashka',
    JSON.stringify({ file: r.saveFile, id: r.idRows, chief: r.chief, name: r.chiefName }));
  await ctx.close();
}
/* …and with no cloud and no game, those cards are simply not drawn */
{
  const { ctx, p } = await open({ tag: 'bare' });
  const r = await p.evaluate(() => {
    Screens.backTo = 'title'; Screens.show('settings');
    SettingsPage.open('general');
    const chief = !!document.querySelector('#scrSetx #sxChief');
    SettingsPage.open('saves');
    return { chief, file: !!document.querySelector('#scrSetx [data-act="export-file"]'), id: !!document.querySelector('#scrSetx [data-act="export-id"]'),
      cards: document.querySelectorAll('#scrSetx .sxCard').length, load: !!document.querySelector('#scrSetx .sxCard:first-child [data-act="load"]') };
  });
  // the Saved Games card (Load, build 224) and the Autosave: nothing for a cloud or a game
  ck('aCardWithNothingRealIsNotDrawn', !r.chief && !r.file && !r.id && r.cards === 2 && r.load, JSON.stringify(r));
  await ctx.close();
}

/* ---- 4, 5. the form, the outbox, the ring ---- */
{
  const { ctx, p, reqs } = await open({ mock: true, tag: 'form', expectErrors: true });
  const r = await p.evaluate(async () => {
    const o = {};
    const st = __MOCK.st;
    const q = s => document.querySelector('#scrSetx ' + s);
    const settle = (ms) => new Promise(r => setTimeout(r, ms || 60));
    // the ring: a thrown error, a rejected promise, a recovered frame fault
    setTimeout(() => { throw new Error('ring test: the tower fell through the map'); }, 0);
    Promise.reject(new Error('ring test: a promise nobody caught'));
    G._safe(() => { throw new Error('ring test: a recovered frame fault'); }, 'combat');
    await settle(80);
    o.ring = Feedback.errors().map(e => e.msg);

    Screens.backTo = 'title'; Screens.show('settings');
    SettingsPage.open('feedback');
    const fill = (email, msg) => {
      const e = q('#sxEmail'), m = q('#sxMsg');
      e.value = email; e.dispatchEvent(new Event('input', { bubbles: true }));
      m.value = msg; m.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const send = async () => { q('.sxSend').click(); for (let i = 0; i < 60 && SettingsPage._sending; i++) await settle(50); await settle(30); return q('.sxStatus').textContent; };
    // refusals: nothing queued, nothing sent, the reason said
    fill('', 'The tower fell through the map.');
    o.noEmail = { msg: await send(), bad: q('#sxEmail').classList.contains('bad') };
    fill('not-an-email', 'The tower fell through the map.');
    o.badEmail = await send();
    fill('player@example.com', '  ');
    o.noMsg = { msg: await send(), bad: q('#sxMsg').classList.contains('bad') };
    o.afterRefusals = { mails: st.mails.length, rpcs: st.rpcs.length, outbox: Feedback.outbox().length };
    o.attachDefaultBug = q('#sxAttach').checked;

    // a good Bug report
    fill('player@example.com', 'The tower fell through the map on day 40.');
    q('#sxName').value = 'Ashka'; q('#sxName').dispatchEvent(new Event('input', { bubbles: true }));
    o.sent = await send();
    o.mail = st.mails[0] || null;
    o.rpc = st.rpcs[0] || null;
    o.outboxAfterSend = Feedback.outbox().length;
    o.msgCleared = q('#sxMsg').value === '' && q('#sxEmail').value === 'player@example.com';

    // the client's rate limit: a second report straight away is refused
    fill('player@example.com', 'And another thing about towers.');
    o.rate = await send();
    o.rateQueued = Feedback.outbox().length;
    o.rateMails = st.mails.length;

    // an Idea carries no details unless asked
    localStorage.removeItem('neo-feedback-sent');
    q('[data-kind="idea"]').click();
    o.attachDefaultIdea = q('#sxAttach').checked;
    fill('player@example.com', 'A ferry across the lake would be lovely.');
    o.ideaSent = await send();
    o.ideaMail = st.mails[1] || null;
    o.ideaRpc = st.rpcs[1] || null;

    // the email fails: kept, said plainly, and sent when the line comes back
    localStorage.removeItem('neo-feedback-sent');
    st.mail = 'throw';
    q('[data-kind="crash"]').click();
    fill('player@example.com', 'It froze when the dragon came.');
    o.offline = await send();
    o.offlineOutbox = Feedback.outbox().map(x => ({ mailed: x.mailed, stored: x.stored }));
    SettingsPage.open('feedback'); await settle(30);
    o.offlineNag = !!q('.sxPending');
    st.mail = 'ok';
    const mailsBefore = st.mails.length;
    window.dispatchEvent(new Event('online'));
    for (let i = 0; i < 80 && Feedback.outbox().length; i++) await settle(100);
    o.online = { outbox: Feedback.outbox().length, mailed: st.mails.length - mailsBefore, subject: (st.mails[st.mails.length - 1] || {}).body && st.mails[st.mails.length - 1].body._subject };

    // "needs activation" is not delivery; a 404 on the copy is silent
    localStorage.removeItem('neo-feedback-sent');
    st.mail = 'activate'; st.rpc = '404';
    q('[data-kind="other"]').click();
    fill('player@example.com', 'Just saying hello.');
    o.activate = await send();
    o.activateOutbox = Feedback.outbox().map(x => ({ mailed: x.mailed, stored: x.stored }));
    // and the tab nags about nothing the player could act on
    SettingsPage.open('feedback'); await settle(30);
    o.activateNag = !!q('.sxPending');
    st.mail = 'ok';
    await Feedback.flush();
    o.afterActivation = Feedback.outbox().length;
    // the reference a retried copy carries is the one minted on the device
    o.refs = st.rpcs.map(x => x.p_details && x.p_details.ref);
    return o;
  });
  const to = 'https://formsubmit.co/ajax/efa96b8d4bc3a39bd17e1d6cfdd24e5a';
  ck('theRingKeepsErrorsRejectionsAndFrameFaults',
    r.ring.some(m => /tower fell through the map/.test(m)) && r.ring.some(m => /promise nobody caught/.test(m)) && r.ring.some(m => /combat: ring test: a recovered frame fault/.test(m)),
    r.ring.slice(-3).join(' | '));
  ck('noEmailNoReport', /email/i.test(r.noEmail.msg) && r.noEmail.bad, r.noEmail.msg);
  ck('aBadEmailNoReport', /doesn.t look right/i.test(r.badEmail), r.badEmail);
  ck('noMessageNoReport', /tell us/i.test(r.noMsg.msg) && r.noMsg.bad, r.noMsg.msg);
  ck('andARefusalSendsAndQueuesNothing', r.afterRefusals.mails === 0 && r.afterRefusals.rpcs === 0 && r.afterRefusals.outbox === 0, JSON.stringify(r.afterRefusals));
  ck('aBugAttachesDetailsByDefault', r.attachDefaultBug === true && r.attachDefaultIdea === false, 'bug ' + r.attachDefaultBug + ', idea ' + r.attachDefaultIdea);
  const m = r.mail && r.mail.body;
  ck('theEmailGoesToTheOperatorWithFormSubmitsFields', !!m && r.mail.path === to && m.email === 'player@example.com' && m._replyto === 'player@example.com' &&
    m.name === 'Ashka' && m._subject === 'Clanfire — Bug' && m._template === 'table' && m._captcha === 'false' &&
    m.message === 'The tower fell through the map on day 40.' && m.kind === 'Bug',
    m ? JSON.stringify({ path: r.mail.path, subject: m._subject, name: m.name, tpl: m._template, cap: m._captcha }) : 'no mail');
  ck('andItsDetailsCarryTheBuildAndTheRing', !!m && new RegExp('Build: ' + CODE_V + '\\b').test(m.details) && /tower fell through the map/.test(m.details) && /Recent errors \(\d+\)/.test(m.details),
    m ? m.details.split('\n').slice(0, 3).join(' / ') : '');
  const rp = r.rpc;
  ck('aCopyGoesToSubmitFeedback', !!rp && rp.p_kind === 'bug' && rp.p_email === 'player@example.com' && rp.p_message === 'The tower fell through the map on day 40.' &&
    rp.p_details && /^fb-/.test(rp.p_details.ref) && rp.p_details.report && rp.p_details.report.build === CODE_V && Array.isArray(rp.p_details.report.errors),
    rp ? JSON.stringify({ kind: rp.p_kind, ref: rp.p_details && rp.p_details.ref, errs: rp.p_details && rp.p_details.report && rp.p_details.report.errors.length }) : 'no rpc');
  ck('andThePlayerIsToldItWasSent', /^Sent — thank you/.test(r.sent) && r.outboxAfterSend === 0 && r.msgCleared, r.sent);
  ck('theClientRateLimits', /wait a few seconds/i.test(r.rate) && r.rateQueued === 0 && r.rateMails === 1, r.rate);
  ck('anIdeaCarriesNoDetailsUnlessAsked', !!r.ideaMail && r.ideaMail.body.details === 'Not attached' && r.ideaMail.body._subject === 'Clanfire — Idea' &&
    r.ideaRpc && !r.ideaRpc.p_details.report, r.ideaMail ? r.ideaMail.body.details : 'no mail');
  ck('aFailedEmailIsKeptAndSaidPlainly', /back online/i.test(r.offline) && r.offlineOutbox.length === 1 && r.offlineOutbox[0].mailed === false,
    r.offline + ' ' + JSON.stringify(r.offlineOutbox));
  ck('andGoesWhenTheLineComesBack', r.online.outbox === 0 && r.online.mailed === 1 && r.online.subject === 'Clanfire — Crash report', JSON.stringify(r.online));
  // the operator, on the first live report: "Saved on this device… This doesn't
  // make sense; shouldn't it just say sent?" — a relay that has not taken it yet
  // is not the player's problem: they are told Sent, the outbox keeps retrying
  ck('needsActivationIsNotDelivery', /^Sent — thank you/.test(r.activate) && r.activateOutbox.length === 1 && !r.activateOutbox[0].mailed && r.activateOutbox[0].stored,
    r.activate + ' ' + JSON.stringify(r.activateOutbox));
  ck('andOnlyAMissingConnectionIsThePlayersNews', !r.activateNag && r.offlineNag, 'held nag ' + r.activateNag + ', offline nag ' + r.offlineNag);
  ck('aMissingDoorIsSilentAndTheRetryDelivers', r.afterActivation === 0, 'outbox ' + r.afterActivation);
  ck('aRetriedCopyKeepsItsReference', r.refs.length >= 4 && r.refs.every(x => /^fb-/.test(x)), r.refs.join(','));
  const live = reqs.filter(u => /formsubmit|supabase\.co/.test(u));
  ck('andNothingTouchedTheRealNetwork', live.length === 0, live.slice(0, 2).join(' '));
  await ctx.close();
}
/* ---- 5b. NOT THE GAME'S FAULT: KEPT IN THE RING, NEVER COUNTED (PX-51).
   The run's own tally (Feedback.runErrs → every ending's props.errors, the
   dashboard's "hit an error") counted what is not the game's: a network blip
   that supabase-js leaks as an unhandled rejection when the line drops
   ("Failed to fetch", Safari's "Load failed", Firefox's "NetworkError…" —
   the words Backend already reads as "offline"), and another origin's script
   (an extension, an in-app browser's injected code), whose details the
   browser hides behind "Script error." with no file. Both stay in the ring,
   tagged 'net' and 'external' so a crash report still shows them, and
   neither counts; the game's own faults count exactly as before. ---- */
{
  const { ctx, p } = await open({ tag: 'notours', expectErrors: true });
  const r = await p.evaluate(async () => {
    const settle = (ms) => new Promise(z => setTimeout(z, ms || 80));
    const o = {};
    const c0 = Feedback.runErrs || 0;
    // ours, and all of them count: a throw in our own code, a promise of ours
    // nobody caught, a frame fault whose words happen to say "fetch", and a
    // "Script error." that names a file of ours
    setTimeout(() => { throw new Error('notours test: a fault in our own code'); }, 0);
    Promise.reject(new Error('notours test: our own promise nobody caught'));
    G._safe(() => { throw new TypeError("Cannot read properties of undefined (reading 'fetch')"); }, 'ui');
    window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.', filename: location.href, lineno: 3 }));
    await settle();
    o.ours = (Feedback.runErrs || 0) - c0;
    o.first = Feedback.runErr;
    o.ourTags = Feedback.errors().slice(-4).map(e => e.tag || null);
    // not ours: the line dropping, in three browsers' words, and a script from
    // another origin (the browser gives no file and no line)
    const c1 = Feedback.runErrs || 0;
    Promise.reject(new TypeError('Failed to fetch'));
    Promise.reject(new TypeError('Load failed'));
    Promise.reject(new TypeError('NetworkError when attempting to fetch resource.'));
    window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }));
    await settle();
    o.notOurs = (Feedback.runErrs || 0) - c1;
    o.firstAfter = Feedback.runErr;
    o.tail = Feedback.errors().slice(-4).map(e => ({ msg: e.msg, tag: e.tag || null }));
    o.inReport = Feedback.details().errors.filter(e => e.tag).map(e => e.tag);
    return o;
  });
  ck('aNetworkBlipOrAForeignScriptIsNotCounted', r.notOurs === 0 && r.firstAfter === r.first,
    r.notOurs + ' counted; the run\'s first fault ' + JSON.stringify(r.first) + ' → ' + JSON.stringify(r.firstAfter));
  // (the error event is dispatched at once, the rejections a beat later: the
  // ring's order is the browser's, so each is read by its own words)
  const tagOf = m => { const e = r.tail.find(x => x.msg === m); return e ? e.tag : 'missing'; };
  ck('butBothStayInTheRingTagged',
    tagOf('Unhandled: Failed to fetch') === 'net' && tagOf('Unhandled: Load failed') === 'net' &&
    tagOf('Unhandled: NetworkError when attempting to fetch resource.') === 'net' && tagOf('Script error.') === 'external',
    JSON.stringify(r.tail));
  ck('andTheGamesOwnFaultsStillCount', r.ours === 4 && r.ourTags.every(t => t === null),
    r.ours + ' counted, tags ' + JSON.stringify(r.ourTags) + ', first ' + JSON.stringify(r.first));
  ck('andACrashReportCarriesTheTags', r.inReport.includes('net') && r.inReport.includes('external'), JSON.stringify(r.inReport));
  await ctx.close();
}
/* the next load sends what the last one could not */
{
  const seed = () => {
    try {
      if (sessionStorage.getItem('ob-seeded')) return;
      sessionStorage.setItem('ob-seeded', '1');
      localStorage.setItem('neo-feedback-outbox', JSON.stringify([{ id: 'fb-old-1', at: Date.now() - 3600e3, kind: 'bug', email: 'player@example.com',
        name: '', message: 'Saved while offline yesterday.', details: null, mailed: false, stored: false, tries: 1 }]));
    } catch (e) {}
  };
  const { ctx, p } = await open({ mock: true, init: seed, clear: false, tag: 'reload' });
  await p.waitForFunction(() => __MOCK.st.mails.length > 0 || (Date.now() - performance.timeOrigin) > 15000, null, { timeout: 30000, polling: 200 });
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => ({ mails: __MOCK.st.mails.map(m => m.body.message), outbox: Feedback.outbox().length, rpcs: __MOCK.st.rpcs.length }));
  ck('theNextLoadSendsTheOutbox', r.mails.length === 1 && r.mails[0] === 'Saved while offline yesterday.' && r.outbox === 0 && r.rpcs === 1, JSON.stringify(r));
  await ctx.close();
}
/* a page that is not the site sends nothing, mock or no mock — and says so */
{
  const { ctx, p, reqs } = await open({ tag: 'offsite' });
  const r = await p.evaluate(async () => {
    let fetched = 0; const real = window.fetch; window.fetch = (...a) => { fetched++; return real(...a); };
    Screens.backTo = 'title'; Screens.show('settings'); SettingsPage.open('feedback');
    const res = await Feedback.submit({ kind: 'bug', email: 'player@example.com', message: 'From a page on disk.', attach: true });
    window.fetch = real;
    return { state: res.state, why: res.why, outbox: Feedback.outbox().length, fetched, can: Feedback.canSend() };
  });
  ck('aPageThatIsNotTheSiteSendsNothing', r.state === 'offsite' && r.outbox === 0 && r.fetched === 0 && !r.can, JSON.stringify(r));
  ck('andNoRequestLeft', !reqs.some(u => /formsubmit/.test(u)), '');
  await ctx.close();
}

/* ---- 7. CHROME IS DRAWN AT THE DEVICE'S OWN RESOLUTION (the operator's
   standing ruling: the world's art stays pixel art, but UI CHROME — frames,
   corner ornaments, icons, buttons, dots — is high quality at the device's
   pixels, never a small picture blown up). Measured in the live page, every
   tab, at every size the page lays out for — a phone ON ITS SIDE included,
   which is 3x AND takes the wide window's rail, the case the phone-only
   source check missed: every raster the page draws (an <img>, or a CSS
   background url() on any element or pseudo-element) is shown at or below
   its own pixel count on a 3x screen — CSS size × 3 ≤ natural size. A vector
   (inline SVG, a gradient, a border) passes by being one. The patch-notes
   painting is a SCENE and keeps its pixel art, so it is exempt from the 3x
   rule — but on a desktop window it is never stretched past twice its
   pixels on a 2x screen. The probe is shown it can see a blow-up: one icon
   pushed to 60px must be named. ---- */
{
  const probe = async (p) => p.evaluate(async () => {
    const out = [], nat = {};
    const natOf = u => nat[u] || (nat[u] = new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res(null); i.src = u; }));
    for (const t of SettingsPage.TABS) {
      SettingsPage.open(t.k);
      const root = document.getElementById('scrSetx');
      const imgs = Array.from(root.querySelectorAll('img'));
      await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.addEventListener('load', r); i.addEventListener('error', r); })));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const i of root.querySelectorAll('img')) {
        const cs = getComputedStyle(i), rc = i.getBoundingClientRect();
        if (!rc.width || cs.display === 'none' || cs.visibility === 'hidden' || !i.naturalWidth) continue;
        out.push({ tab: t.k, name: i.src.split('/').pop().split('?')[0], scene: !!i.closest('.sxHero'), w: rc.width, h: rc.height, nw: i.naturalWidth, nh: i.naturalHeight });
      }
      for (const el of root.querySelectorAll('*')) {
        for (const pse of [null, '::before', '::after']) {
          const cst = getComputedStyle(el, pse), bi = cst.backgroundImage;
          const m = bi && /url\("?([^")]+)"?\)/.exec(bi);
          if (!m || /\.svg(\?|$)|^data:image\/svg/.test(m[1])) continue;
          /* a MATERIAL, not a picture (build 278, the design port's carved walnut,
             js/hearth-hud.js): a texture tiled at its own size is pixel art by
             ruling, never one picture stretched over the card */
          const bs = cst.backgroundSize.split(',').pop().trim(), br = cst.backgroundRepeat.split(',').pop().trim();
          if (/^data:image\/png/.test(m[1]) && /auto/.test(bs) && !/no-repeat/.test(br)) continue;
          const n = await natOf(m[1]), rc = el.getBoundingClientRect();
          if (n) out.push({ tab: t.k, name: 'bg ' + m[1].split('/').pop().split('?')[0], scene: false, w: rc.width, h: rc.height, nw: n[0], nh: n[1] });
        }
      }
    }
    return { out, vectors: document.querySelectorAll('#scrSetx .sxC svg').length };
  });
  const over = [], seen = new Set(), scenes = [];
  let vectors = 0;
  for (const [w, h] of [[320, 568], [390, 844], [430, 932], [844, 390], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]]) {
    const { ctx, p } = await open({ vp: { width: w, height: h }, tag: 'chrome' + w });
    await p.evaluate(() => { Screens.backTo = 'title'; Screens.show('settings'); });
    const r = await probe(p);
    // …and the same page over a game (the pause, its Game tab and gear-hourglass emblem)
    await p.evaluate(() => { G.newGame('chrome', 'moderate', 'medium'); Screens._demo = false; Screens.show('paused'); });
    const rg = await probe(p);
    r.out.push(...rg.out);
    vectors = Math.max(vectors, r.vectors, rg.vectors);
    for (const x of r.out) {
      seen.add(x.name);
      if (x.scene) {
        if (w >= 1024 && x.w * 2 > 2 * x.nw) scenes.push(x.name + ' ' + x.w.toFixed(0) + 'px wide at ' + w + 'x' + h + ' (' + (x.w * 2 / x.nw).toFixed(2) + 'x its pixels at 2x)');
        continue;
      }
      const k = Math.max(x.w * 3 / x.nw, x.h * 3 / x.nh);
      if (k > 1.001) over.push(x.name + ' ' + x.w.toFixed(0) + 'px at ' + w + 'x' + h + ' (' + k.toFixed(2) + 'x its ' + x.nw + 'px at 3x)');
    }
    if (w === 844) {  // the control: a blow-up the probe must name
      await p.evaluate(() => { const s = document.createElement('style'); s.id = 'ctlBlow'; s.textContent = '#scrSetx .sxTab img { width: 60px !important; height: 60px !important; }'; document.head.appendChild(s); });
      const c = await probe(p);
      const named = c.out.some(x => !x.scene && /^tab-/.test(x.name) && x.w * 3 > x.nw);
      ck('andTheChromeProbeCanSeeABlowUp', named, named ? 'a 60px tab icon is named' : 'the probe missed a 60px tab icon');
    }
    await ctx.close();
  }
  const worst = {};
  for (const o of over) { const k = o.split(' ')[0], r = +/\((\d+\.\d+)x/.exec(o)[1]; if (!worst[k] || r > worst[k].r) worst[k] = { r, o }; }
  const pieces = Object.values(worst).sort((a, b) => b.r - a.r).map(w => w.o);
  ck('noChromeIsShownPastItsPixelsAt3x', over.length === 0 && seen.size >= 10,
    over.length ? pieces.length + ' piece(s): ' + pieces.join('; ') : seen.size + ' rasters measured on 8 sizes, every tab, from the title and over a game, all at or under their pixels at 3x');
  ck('theFrameCornersAreVectors', vectors === 4 && !seen.has('corner.png'), vectors + ' vector corners');
  ck('andThePaintingIsNeverStretchedOnADesktop', scenes.length === 0 && seen.has('notes-art.png'), scenes[0] || 'the patch-notes painting stays within 2x its pixels at 2x');
}

/* ---- 6. it fits, every tab, at six sizes — a phone on its side among them —
   from the title and over a game (build 214: the pause is this page, with
   its Game tab first, so a phone's strip holds five) ---- */
for (const [w, h, door] of [[390, 844, 'title'], [430, 932, 'title'], [768, 1024, 'title'], [1440, 900, 'title'], [1920, 1080, 'title'], [844, 390, 'title'],
  [320, 568, 'game'], [390, 844, 'game'], [430, 932, 'game'], [1440, 900, 'game'], [844, 390, 'game']]) {
  const { ctx, p } = await open({ vp: { width: w, height: h }, tag: 'fit' + w + door });
  const r = await p.evaluate(async (door) => {
    if (door === 'game') { G.newGame('fit', 'moderate', 'medium'); Screens._demo = false; Screens.show('paused'); }
    else { Screens.backTo = 'title'; Screens.show('settings'); }
    const bad = [], hts = [];
    for (const t of SettingsPage.TABS) {
      SettingsPage.open(t.k);
      await new Promise(r => setTimeout(r, 40));
      const el = document.getElementById('scrSetx'), pane = el.querySelector('.sxPane'), fr = el.querySelector('.sxFrame').getBoundingClientRect();
      /* on a wide window the frame is the PAGE: it keeps one height whichever
         tab is open (the rail's foot used to jump 300px between Audio and the
         notes) and the header and frame stand in the middle of the window —
         at 1920x1080 a short tab sat in the top half over 540px of nothing */
      if (innerWidth >= 720) {
        hts.push(fr.height);
        const above = el.querySelector('.sxHead').getBoundingClientRect().top, below = innerHeight - fr.bottom;
        if (below > above + 40) bad.push(t.k + ': top-heavy — ' + above.toFixed(0) + 'px above the header, ' + below.toFixed(0) + 'px under the frame');
      }
      if (document.scrollingElement.scrollWidth > innerWidth) bad.push(t.k + ': page scrolls sideways');
      if (pane.scrollWidth > pane.clientWidth + 1) bad.push(t.k + ': pane scrolls sideways ' + pane.scrollWidth + '>' + pane.clientWidth);
      if (fr.left < 0 || fr.right > innerWidth + 0.5 || fr.bottom > innerHeight + 0.5 || fr.top < 0) bad.push(t.k + ': frame outside ' + JSON.stringify([fr.left, fr.top, fr.right, fr.bottom]));
      for (const tab of el.querySelectorAll('.sxTab')) {
        if (getComputedStyle(tab).display === 'none') continue;   // the Game tab is shown over a game alone
        const lab = Array.from(tab.querySelectorAll('.sxTn, .sxTs')).find(x => getComputedStyle(x).display !== 'none');
        const tr = tab.getBoundingClientRect(), lr = lab.getBoundingClientRect();
        // a rail plaque stays inside the frame (a phone on its side ran the fifth one out through its foot)
        if (tr.bottom > fr.bottom - 2 || tr.right > fr.right - 2) bad.push(t.k + ': tab "' + lab.textContent + '" spills out of the frame ' + (tr.bottom - fr.bottom).toFixed(1));
        if (lr.left < tr.left + 4 || lr.right > tr.right - 4) bad.push(t.k + ': label "' + lab.textContent + '" crowds its tab ' + [lr.left - tr.left, tr.right - lr.right].map(v => v.toFixed(1)).join('/'));  // a clear 4px each side, or it reads as touching the plaque's rim
      }
      for (const x of pane.querySelectorAll('.sxCard, .sxSeg, .sxSend, .sxKinds')) {
        const xr = x.getBoundingClientRect(), pr = pane.getBoundingClientRect();
        if (xr.right > pr.right + 0.5 || xr.left < pr.left - 0.5) bad.push(t.k + ': ' + x.className + ' wider than the pane');
      }
    }
    if (hts.length && Math.max(...hts) - Math.min(...hts) > 0.5) bad.push('the frame changes height between tabs: ' + hts.map(v => v.toFixed(0)).join('/'));
    return { bad, rail: getComputedStyle(document.querySelector('#scrSetx .sxNav')).flexDirection };
  }, door);
  ck('itFitsAt' + w + 'x' + h + (door === 'game' ? 'OverAGame' : ''), r.bad.length === 0, r.bad.slice(0, 3).join(' | ') || 'every tab, nav ' + r.rail);
  await ctx.close();
}

// THE ADDRESS IS NEVER IN THE PAGE: the form posts to the operator's FormSubmit
// alias, so no shipped file carries the inbox it lands in
{
  const fs = await import('node:fs');
  const shipped = ['index.html', ...fs.readdirSync(join(root, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)];
  const leaks = shipped.filter(f => /@frostrivercapital\./i.test(readFileSync(join(root, f), 'utf8')));
  ck('theInboxIsNeverInThePageSource', leaks.length === 0 && /^[0-9a-f]{32}$/.test(readFileSync(join(root, 'js/feedback.js'), 'utf8').match(/TO: '([^']+)'/)[1]), leaks.join(', ') || 'alias only');
}
ck('noPageThrew', allErrs.length === 0, allErrs.slice(0, 3).join(' | '));
await b.close();
for (const [k, v] of Object.entries(res)) console.log((v.startsWith('PASS') ? '  ' : '✗ ') + k + ': ' + v);
if (fails.length) { console.log('\n' + fails.length + ' FAILURE(S) — ' + fails.join(', ')); process.exit(1); }
console.log('\nALL ' + Object.keys(res).length + ' CHECKS PASS');
