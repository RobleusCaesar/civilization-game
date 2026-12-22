# Clanfire — notes for Claude

Vanilla JS + Canvas 2D, classic scripts sharing globals (`CFG`/`T`, `S`/`G`, `UI`,
`Bld`, `Units`, `R`, …). No build step. Deploy = commit on the working branch,
push it, and once its **Contracts** run is green fast-forward `main` and push
both; GitHub Pages serves `main`.

## Testing and releasing — the full sweep runs in CI, not here

Operator, 2026-10-28: "Every time you push a new feature, are you or do you
have to retest the entire game? … Three hours of work for seemingly simple
fixes isn't scalable." The full sweep is 120 browser-driven suites, well
over an hour on this 4-core sandbox and slower beside agents. So:

- **A small change goes straight to CI** (operator, after build 207: "I want
  to avoid turning every release into some marathon period of running
  tests"): push the branch and let the sweep judge it — twelve machines
  answer in about five minutes, sooner than this sandbox runs a dozen suites.
  Run suites here only while ITERATING on something risky, and only the ones
  you are working against: `node tools/contracts.mjs affected` (against
  `origin/main`, working tree included; `A..B` for a range; `--list` to only
  print) takes a SMOKE set (boot, tap-audit, placement, patch-notes) plus
  every suite that NAMES a member the diff touches — the method or config key
  each changed line sits in (`AI.maybeWonder`, `CFG.CARDS`, `Bld.canPlace`).
  The scripts share globals and every suite boots the whole game, so there
  is no import graph to read; a change to a core member (`G.newGame`,
  `G.loadJSON`) honestly selects nearly everything, and a fix in one system
  selects its own handful (a one-line ui.js fix: 5-14 of 120). It is the
  fast first answer, never the last one.
- **The full sweep is GitHub Actions'** (`.github/workflows/contracts.yml`):
  every push to a branch runs all of `tests/*.mjs`, eight shards in
  parallel, each suite judged by its exit code and a failure rerun ONCE,
  alone, before it counts (CLAUDE.md's rerun-alone rule for wall-clock
  checks, made mechanical — and a suite that passes only alone is printed
  FLAKY, never silently green). The STOPWATCH suites (`SOLO` in
  tools/contracts.mjs: land.mjs, deck-ui.mjs, terrain-v4.mjs) never run in the
  crowd: they run alone after it — beside terrain-v4.mjs's workers land.mjs
  measured the neighbour, red on build 128's own post-merge sweep, and beside a
  heavy neighbour terrain-v4's own warm Continue missed its ground cap (red in
  the crowd, green alone, and the rerun was its shard's longest wait). A new
  suite that times real work joins `SOLO`. Docs-only pushes skip it, and so do pushes to main
  (main only moves by fast-forward to a commit whose branch run was green:
  re-running it there was the whole sweep twice a release).
  **THE SHARDS FINISH TOGETHER** (`plan` in tools/contracts.mjs; `node
  tools/contracts.mjs plan 8` prints it): `tools/contract-times.json` holds
  each suite's MEDIAN seconds on CI (read off the runs' own "PASS x.mjs Ns"
  lines), and the planner models a shard the way `runAll` spends it — the
  crowd two lanes at a time, LONGEST FIRST, then the SOLO suites one after
  another — placing each suite where it leaves the longest shard shortest.
  The old plan summed seconds as if one lane ran everything and knew nothing
  of SOLO: deck-ui's four minutes were stacked behind a full crowd, and the
  run waited 6.7 minutes on one shard while others were done in 3. The
  longest single suite (prologue.mjs, ~4.3 min) is now the floor; refresh
  the medians when a suite's time moves a lot. **AND NO JOB WAITS ON A
  MIRROR**: Playwright's `--with-deps` installs nine font packages the runner
  image lacks from whichever Ubuntu mirror the runner draws, and some crawl —
  in most runs one job spent 70-340 s on setup while the rest took 30, and the
  run waited for it. The fonts are cached (`~/pw-fonts`) and installed
  offline with dpkg; anything Playwright still finds missing takes the old
  road, which fills the cache. Locally, `node
  tools/contracts.mjs all --lanes 2` is the same sweep — and `shard I N`
  RUNS that shard; it is not a listing.
- **Main moves only when that run is green on the branch.** The rule below
  still binds: a red check blocks the merge. **That run includes THE
  SMOOTHNESS GATE** (below): a candidate that plays worse than the reference
  build on a simulated slow phone is red, and waits like any red check.
- **A small fix branches from what is live**, never on top of unreleased
  work — the three-hour wait above was three five-line fixes queued behind an
  unfinished analytics update.
- **Multi-agent reviews are for risky work** — migrations, the card economy,
  saves, the rival's brain — not a five-line gate.
- New suite? Add its measured seconds to `tools/contract-times.json` (or the
  shards will guess 30), and map any new non-script path in `PATHS` in
  `tools/contracts.mjs`.
- **A WAIT THAT CAN NEVER BE TRUE COSTS ITS WHOLE TIMEOUT, SILENTLY.** A
  `waitForFunction(…).catch(() => {})` whose predicate asks `window.G`,
  `window.Sprites`, `window.CFG`, `window.T` or `window.Combat` is never true
  — those are script-level consts, never on `window` (the window.G trap) — so
  it burns the full bound and carries on as if it had waited:
  wall-tower-bond.mjs spent 180 of its 183 seconds that way, every run, for
  months. Ask `typeof Sprites !== 'undefined'` (or the bare name inside the
  predicate's own try), and when a suite's time jumps, look for a timeout it
  swallows before anything else.

**THE SMOOTHNESS GATE** (`tools/perf-gate.mjs`, `tools/perf-reference.json`,
the `smoothness` and `smoothness-verdict` jobs of the Contracts workflow —
operator, after build 207 fixed two games back to back: "Oh my gosh, that's so
so much better. Would you add that as a check before releases go out to ensure
new features haven't caused game degradation"). **WHAT IT PLAYS**: a fresh
browser at 390x844@3 with the main thread 4x slower (Chrome's CPU throttling,
the profile build 207 was measured on) plays the journey's first game (BEGIN
pressed the moment it can be, the opening glide, villagers walking), then, as
a returning player, two random worlds back to back (two fixed seeds, two
tunics, the founding's own rolls seeded so every build founds the same world;
trial, draft, keep, the opening, villagers walking, the camera carried out
and back; Menu to the title between). **WHAT IT READS**, all from outside the
game (its own rAF probe, `TerrainX.stats.standIn`, `Assets.unitArt`, Chrome's
heap, page errors and `Feedback.runErrs`): BEGIN to playing, keep to playing,
blocky stand-in ground drawn while a world opens, the frame time while
opening and while playing, the slowest 5% and 1% of play frames, walkers
frozen mid-stride, THE WORLD PASS (the cost of drawing one frame of the
town, `R.draw` alone at full speed: the view settled for 4 s, then the
FASTEST of 24 batches of 24 draws — a live draw also does its frame's share
of background work, ground arriving or a footing measured, and the median
over a few batches read the same build 0.29 and 0.47 ms; the fastest batch
reads build 207 against itself 0.238 and 0.233, and a build with 0.3 ms
added to every draw 0.221 → 0.537, held), the unit art held after the
second world, the JS heap, and any error. **THE WORLD PASS WAS AN
ABSOLUTE NUMBER** (tests/land.mjs `theWorldPassFrameStaysCheap`, 1.5 ms p95,
set on this sandbox where it reads 0.7-1.0) and GitHub's slower runners read
1.50 at the line on unchanged render code (Contracts runs 345 and 348): the
gate judges it now, beside the reference build, and land.mjs's ceiling is a
2.5 ms backstop. **SIDE BY SIDE, NEVER AGAINST A NUMBER**: a frame time is a
fact about the machine as much as the game, so the candidate is never judged
against figures written down elsewhere. The REFERENCE build is played on the
same machine in the same job, sessions interleaved; four runners each play
one session of each build (two of them the reference first), and a metric
fails only when the MEDIAN of the four ratios is past its `rel` AND the median
change is past its `abs` (the `METRICS` table). Any candidate error, or a
candidate that cannot be played, holds the release; a reference that cannot be
played drops its runner from the vote (three must vote). **THE REFERENCE
MOVES ONLY BY RULING**: it is the last build the operator called smooth
(build 207, `e4c12ec`), not whatever shipped last, so ten small slowdowns can
never add up to one big one. A knowingly heavier change that the operator
accepts moves it: one line in `tools/perf-reference.json`, the ruling in its
`why`. **CALIBRATED BOTH WAYS**: build 207 against itself on CI's four runners
moved every judged figure 5% or less (frame times 1%, art and heap 0%; the
runners themselves differed by 30% in speed, which is why only same-runner
ratios are read); build 206 — the stutter the operator reported — is HELD on
six on this sandbox: keep to playing +71% (its second world waited 8.2 s for
a second army's art), blocky ground 1 → 38 draws, frame time while opening
+48% and while playing +37%, p95 +38%, unit art 143 → 426 MB; and on four on
CI's runners (a hand-started run, 206 against 207): frame time while opening
+67% and while playing +35%, p95 +49%, unit art 143 → 426 MB. Two figures
are loose on purpose: the journey's BEGIN to playing (a race with the
prefetch, ±20% between identical runs) and the p99 tail (one machine read 142
to 238 ms across four sessions of one build), whose +60% only catches a NEW
hitch. A count of stutters (frames over 2.5x the typical) read 4 and 15 a
minute on two runs of one build — a handful of events a session — so it is
printed, never judged. **RUN IT HERE** before a
heavy change goes up: `node tools/perf-gate.mjs` (this working tree against
the reference, two sessions each, ~7 minutes); `--cand REF` / `--ref REF`
judge any two builds. **IN CI** the verdict is the `Smoothness verdict` job's
log and the run page's summary table; a hand-started run of the workflow
(`candidate`, `reference`, `only_smoothness`) judges any two commits on
GitHub's own machines without the shards. **THE DRIVER MUST PLAY THE
REFERENCE TOO**: it drives `Screens.startNewGame` / `foundRun` / `draftTap` /
`quitToTitle`, `Prologue.holding`, `#btnBegin`, `Units.moveTo`, `R.cam` /
`R.clampCam`, `R.unitPose`, `TerrainX.stats` and `Assets.unitArt`; a change
to any of them keeps the gate driving build 207 as well, or moves the
reference by ruling. Main itself is not re-judged (its branch run was).

**THE WORLD PASS IS THE FRAME'S OWN SCRIPT, AND IT CREEPS** (build 258 —
build 257 was HELD on it, 0.221 → 0.308 ms, with no render change of its
own). The fastest batch of draws is a batch in which the canvas flushed
nothing, so the figure is the frame's JavaScript and its canvas calls, never
the raster (a typical draw in that loop costs ~9 ms, almost all of it the
deferred raster). Read off the CI logs it had crept a build at a time: +1–9%
to build 248, the tall wood and forest v3 to +10–18% (249–253), build 254's
buildings laid back over a man to +23–26%, and build 257 met two slow runners.
**FIND IT WITH A PROFILE OF THE SCRIPT ALONE**: a CPU profile of a few
thousand `R.draw`s, each sample counted only where its leaf is game code
(natives, which carry the flushes, left out), set against the reference's;
switching passes off one at a time was too noisy to rank anything under
0.02 ms. What build 258 took back, every picture byte-identical (a frozen
scene drawn by both builds, the control first — the frame loop stopped, the
randomness seeded, a fixed count of draws, the clock frozen LATER than the
real one or the timed caches decide differently): `R.occludeByHouses` reads
the frame's own candidates (`R._houseCands`, once a frame off `R._bPos`)
instead of asking `Bld.at` of ~35 tiles a man; `R.drawLeaves` asks a tile's
clock before its ground and sets up no clip with no leaf in the air;
`Relics.draw` lays nothing of a relic outside what its context can show
(`Relics._shown`, the canvas through its transform — the contracts draw
relics on their own scratch canvases); and the shore foam
(`TerrainX.drawWaterLife`) sets its colour once and its strength as the
alpha — a fresh `rgba(…)` string per mark had the canvas parse a colour for
every mark on screen, most of the living water's time. Measured here: the
script per draw 0.278 → ~0.24 ms, the gate's figure 0.225 → 0.179 against
the reference's 0.188. **A pass asked per man or per building pays for
everyone on screen**: build its question once a frame, never a tile scan per
caller, and never a colour string per mark.

**AN ARMY IN THE WOODS READS NO PIXEL, AND A FIRST VISIT FETCHES WHAT IT SHOWS**
(build 276 — operator: "When I play, especially with higher number of units /
armies, I see them stutter when i'm sending them into the wilds to explore or
fight … my buddy's phone was freezing"). Measured on a founded world at 4x CPU:
the tall wood laid back over every man behind it (`R.occludeByTrees`) was ~45%
of the frame's script with an army out, each man composited through two scratch
canvases and a `destination-in`, and every new frame of his read back from its
canvas the first time (`_artAlpha`). Three rules came out of it. **A FRAME KNOWS
ITS OPAQUE PIXELS**: `R.runsFrom` / `runsOf` keep a frame's opaque row runs on
the canvas (`_cfRuns`); a dyed strip's frames take them at install from the one
read the dye already makes (`Assets._dyePx`), an undyed frame (a beast, a hull, a
war band — `_cfFrame`) is read once, alone, the first time it stands behind a
tree (reading every undyed strip at install doubled the background tier's cost
in the journey's first minute), and `_artAlpha` asks the runs first. **THE WOOD
IS LAID THROUGH A CLIP, NOT A COMPOSITE** (`_layThrough`): 30 soldiers behind a
wood, R.draw p50 24-32 → 9-10 ms (none behind a tree: 5-6), the picture changed
on 134 edge pixels of 2,244, and a march's frame script p50 22.9 → 13.9 ms.
**A GROUND EDIT REUSES WHAT DID NOT MOVE** (`TerrainX.buildFields`' `_fKeep`): a
field whose mask is byte for byte the last one keeps its distance transform
(the woods, the rock, the moat, the sea, the wet, the shore's rock share, the
water bodies), and the rebuild waits one frame after the repaint (`_pendWait`),
so a felled tree's repaint and its fields never land in one frame; terrain-v4.mjs
holds an edit equal to a rebuild. **THE OLD END SCENES' GALLERY IS NOT FETCHED
WHILE THE DECK IS ON** (`Assets.startEndgameArt`): `DeckScreens.takeEnd` takes
every ending then, and the gallery was 38-51 MB of pictures nobody would see,
started 30 s into every game. Measured on a first visit at 4x CPU, 12 Mbps: the
journey's first 40 s of play installs strips at main's cost (1.07 s against
0.56-1.0 s), its frames p50 100 ms / p95 183 against main's 100-117 / 167-217.
Known and left: about 1,100 requests on a first visit (~150 of them filename
probes that 404 — the art-by-filename rule), a razed building's repaint
(~38 ms + ~66 ms of fields at 4x), and the frame canvases themselves (~140 MB
once a big world's armies are all on the map).

## Tap & selection contract — DO NOT re-break

Tap accuracy has regressed multiple times when nearby code changed. It is now
covered by a contract test. **Run it after touching any of:**

- `ui.js` — `handleTap`, `handleDoubleTap`, `snapNear`, `select`/`deselect`, unit hit-testing
- `units.js` — `assignGather`, `assignBuild`, `moveTo`, `setPath`
- `render.js` — `screenToWorld`, `screenToTile`, unit drawing offsets
- `config.js` — `TILE`, `SPRITE_LIFT`, `GATHER`

```
node tests/tap-audit.mjs      # exits non-zero on any regression
```

The invariants it enforces (details in the test file):

1. **Hit-tests aim at the drawn sprite, not the logical position.** Unit sprites
   render `CFG.SPRITE_LIFT` px above `u.y` — that constant is the single source
   of truth for BOTH render.js and the hit-tests in ui.js. Never hard-code the
   lift anywhere else. **Every unit hit-test asks `R.unitHit(u, wx, wy)`** —
   handleTap, dragMoveAnchor, commitMoveDrag and handleDoubleTap alike. A 32px
   unit answers exactly the old lifted-centre distance; a 48px unit
   (`Assets.UNIT_BOX` — riders, the siege train, the hulls) is measured from
   ITS box's centre in ITS box's units, and a finger on an opaque pixel of
   the frame being drawn is dead-on, the frame drawn on top winning a crowd
   (audit GAP3: 8-23% of a rider's or engine's pixels used to be "not on it").
   The contract's 48-box section taps EVERY opaque pixel of every big kind
   with the real strip art loaded — clear `Screens._demo` BEFORE
   `G.newGame`, or the strips are skipped and the check measures the 32px
   stand-in cast, which is how it stayed green while broken.
2. **While a unit/party is selected, taps are orders first.** A bystander own
   unit only steals the selection when tapped dead-on (≤0.55 tiles from its
   visual center; tighter still on resource tiles). Transports stay boardable.
3. **Near-miss snapping** (`UI.snapNear`, ~0.4 tile forgiveness): slightly-off
   taps land on the intended resource / camp / build site / enemy building —
   but each snap is gated by what the current selection could actually DO
   there, so e.g. a walk order beside a healthy wall is never stolen.
4. **No silent failures.** An order that can't be carried out (e.g. no clear
   ground beside a resource) must toast a reason.
5. A stationed worker (or builder) wins taps on their own plot; the building
   takes the tap once nobody works it. Dead-on taps always reselect.
6. **A FULL station takes the tap as a LOOK, not an order.** Tapping a
   fully-crewed plot while holding a villager can only mean "show me that one"
   — the order is impossible — so the tap falls through to exactly what it
   would have done with nothing selected (rule 5: the worker standing there).
   Without this, walking your eye along five lumber camps to find the ones a
   new hall lets you upgrade cost a deselect between every camp. A station with
   ROOM is untouched: there the order is real and the villager walks over and
   joins. This is the one place rule 4 does NOT toast a refusal — the selection
   moving IS the answer, and it is the useful one.

If a new feature genuinely needs different tap behaviour, update
`tests/tap-audit.mjs` in the same commit and say so in the commit message —
never leave the test failing or weaken a threshold without explaining why.

**A REFUSAL IS READ, AND THE NEWS REACHES A MUTED PLAYER** (`UI.toast` /
`UI.inOpenBand`, `G.log`'s `refusal`, `Combat.hitBuilding`'s alarm,
`Bld.finish` / `releaseTrained` / `finishUpgrade`; tests/feedback.mjs, PX-06,
PX-12, PX-17): rule 4's reason has to be READ. **A TOAST HOLDS FOR ITS
WORDS**: max(3.2 s, 1.2 s + 0.26 s a word); a toast with no words shows
nothing, and five at most are on screen. **THE COLLAPSE IS ASKED FOR**:
`UI.toast(msg, warn, ms, dedupe)` drops a repeat inside six seconds
(`UI._toastAt`, still the map five contracts reset) only under `dedupe`,
which `G.log` sets for every game event. A refusal to the player's tap always
shows: a repeat of a toast still on screen REPLACES it (`UI._toastEl`, keyed
on S), and a refusal's repeat shakes once (`.toast.shake`, 150 ms; reduced
motion flares the plate instead) — never a note's, nor the world's news. A
direct `UI.toast` is never collapsed, so never ask one per frame: a game
event goes through `G.log(msg, warn, ms, refusal)`, which flags the sim's own
refusals and returns the node shown. **A CALL WITH NO LEVEL IS SHOWN
NOWHERE** (only `G.log` writes the event log): an armed mode's instruction
(Rally, Build, a doctrine, a tool, a banner) and the levy's one unseen cost
(it eats like soldiers) pass 'note'; putting a tool or a doctrine down stays
silent; an order acknowledgement passes none; the sapper's no-ground refusal
warns.
**EVERY TOAST SHOWS THE MOMENT IT IS ASKED FOR** (§2): the world's news, a
warning and a note answering the player's own act alike — a held answer reads
as a dead tap (rule 4). The old opt-in lesson held the world's news back while
its card was read; that hold went with the lesson (build 208). The journey
keeps its one voice its own way (`Prologue.quiet`, **THE PROLOGUE** below).
**"X UNDER ATTACK!" ON THE FIRST BLOW** after ten quiet seconds, per
building, from anyone but the player (`Combat._alarmAt`, real time, keyed on
S, never saved; a plain `G.log` at every difficulty, never foeNote); the old
15% roll's `Math.random` draw is KEPT under its exact old guard, result
unused, so every seeded stream is where it was. **NEWS OFF THE OPEN VIEW IS A
NOTE**: a finished building, a trained unit or a new level toasts 'note' when
`UI.inOpenBand` puts it under the top bar, the open panel or its tab, or off
the sides (by 0.3 tile × zoom; `R.onScreen` counts that ground as seen),
never for a wall or gate; trained units fold per building per ten seconds
(`Bld._readyAt`, keyed on S; the event log keeps a line a unit); a new level
is heard (`Sound.ui('complete')`, the player's own, never a card's). The bars
are read live, and only at those moments.

## A red parity or regression check BLOCKS the merge

Standing rule, no waivers. If a byte-parity check (`tests/wild-grass.mjs`'s
raze-and-heal pair, `tests/land.mjs`'s cache-versus-rebake checks) or any
regression check is red, the branch does not go to main — not with a note in
the commit message, not as "pre-existing", not "tracked for later". Fix it, or
revert the change that exposed it. "Pre-existing" is a claim about a specific
commit and must be proven on that commit with the SAME probe before anyone
leans on it, and even proven it does not license a merge: a check that is red
after your change is your problem now.

The reason is on the record: a renderer that reads `ART.PALETTE.deep` without a
guard shipped to main and, on any phone holding a cached older `js/artstyle.js`
beside the fresh `js/render.js`, threw inside the terrain bake — and a bake that
throws dies mid-plan, so a real day-90 save lost every tree, rock, berry and
gold seam and painted black holes where the ground should be. Two rules came out
of it, both cheap: **every `js/` script tag in index.html carries the SAME
`?v=`** so the files can never load at mixed versions, and **a painter stands
down for art that isn't there** rather than throwing — a missing ramp, sprite
or override degrades that one layer and the map still paints.

That shared tag is the CODE version, and it is no longer `CFG.ART_V`: the two
cache-busters were split so a JavaScript-only deploy stops throwing away the
cached pictures. `CFG.ART_V` (in `js/config.js`) busts every PNG URL; the
script tags bust the code. Bump with `scratchpad/bump.cjs code` for a JS/HTML
change and `… art` when a PNG moves — and note an ART bump bumps BOTH, because
`CFG.ART_V` lives inside a file the browser is holding under the old script
tag. `tests/art-pipeline.mjs` keeps the invariant
(`theScriptTagsShareOneVersionNoOlderThanTheArt`).

## A release players would notice adds a patch note

Standing rule (operator, 2026-10-27: "Whenever we push things to Main moving
forward, add user friendly notes to this section"; narrowed after build 207:
"maybe smaller features like button text change doesn't get a release note,
and that's left for really big things, like the major re-architecture we just
completed on the onboarding for new players"). A release a player would
notice and care about — a new feature, a rework, a fix to something they hit
— puts a new entry at the TOP of `js/patchnotes.js` whose `build` is the
shared code `?v=` on the script tags. A small one (a word, a button's text, a
fix nobody would miss, a test or a tool) still BUMPS THE CODE VERSION — the
`?v=` is what makes a phone fetch the new scripts — and ships without a note;
the newest note then simply stays the last notable build's. **THE NOTES ARE
FOR GAMEPLAY** (operator, build 239: "Things that are small refinements like
this, don't bother. Keep the updates in Settings to game play things that
affect the players primarily"): a layout or look refinement (a button's lines,
a menu's order, an icon) ships without one, however visible.
`tests/patch-notes.mjs` goes red only on a note numbered PAST the code. Lines
are what a PLAYER would notice, in plain sentences: no camelCase, dotted
names, brackets or file names (the contract refuses them). A day's work is
one entry. Bump the code version FIRST, then write the note for that number.
The dashboard's "did the update help?" picker lists the NOTED builds
(`releases()` in analytics.html reads the notes), so it offers exactly the
releases worth comparing; an un-noted build's games fall in the window of
the noted release before it.

## Other checked-in contracts

Same deal — run the one that covers what you touched, and update it in the same
commit if the behaviour is meant to change.

```
node tests/combined-arms.mjs   # AI assault composition: feint vs one full attack
node tests/wall-line.mjs       # a building may NEVER be part of the AI wall line
node tests/siege-progress.mjs  # a siege round is scored on PENETRATION, not damage
node tests/trade-post.mjs      # any-resource exchange stays stingy in every direction; its panel's buttons read on one line
node tests/endgame-doom.mjs    # the no-way-back offer fires only when it is true
node tests/endgame-doom-ai.mjs # the rival finishes a spent town, fog-honestly
node tests/camp-crew.mjs       # a station's own hands raise its upgrade, then return
node tests/foe-notes.mjs       # enemy/raider intel toasts are gated by difficulty
node tests/tower-archer-miss.mjs # Lv1 towers miss 1/3, base archers miss 1/4; the player's towers fire nothing by themselves
node tests/sapper-deselect-heal.mjs # sapper dispatch deselects; sapper heals at the TC
node tests/heal-limit.mjs      # at most 3 heals/unit per rolling 60s real-time window
node tests/group-heal.mjs      # a hurt party wears a heart beside the ℹ: one tap mends all in the healing ground, the dearest first as far as the food goes; the far hurt walk home, are mended there and stay; a fleet at a dock alike
node tests/bridge-resource-shore.mjs # a resource-shored bank is bridgeable; no silent failures; reinforcing takes days and a sapper
node tests/bridges.mjs         # three clearances: people cross every span, hulls pass under the stone arch and the drawbridge, never the timber deck; the drawbridge's lever seals the crossing to everyone, a gate's drawbridge works a span joined to it; every picture is the generator's, chosen by health, works and lift; a hull under a span is drawn under it
node tests/barb-sense.mjs      # barbarians attack any land unit, leave when stuck, land smart
node tests/rival-crossing.mjs  # AI reaches its own works, eats before hoarding, bridges around towers; a stuck blind chief still crosses
node tests/finished-run-continue.mjs # a win never clobbers a save slot; Continue retires the whole run
node tests/drag-move.mjs       # drag-to-move: press ON the selection + drag = order, never a reselect
node tests/box-select.mjs      # a mouse's left drag draws the box: soldiers first, then villagers, sappers, fishing boats; never a bow at his post or anything under the bars; right/middle drags and a touch still pan; Shift adds, a double-click takes a villager's kind; a work party shares out — one hand to a tile, a station to its places then the next works and its own good, a full station a look, a seam to the mine's crew, a shoal by its free sides; who is at work leaves the hand; every work the order lands on is marked
node tests/chase-commit.mjs    # a hunter commits to its detour; no unit wedged in reshaped ground
node tests/defend-hold.mjs     # Defend holds at the DEFENSES: tight ring, tower lanes, behind walls
node tests/work-order.mjs      # wall/trench lines never box the worker in — far side of a choke first
node tests/sapper-fees.mjs     # sapper services bill per tile, dearer by tier, exactly once, never into debt
node tests/army-groups.mjs     # dense 2-per-tile formations; three saved armies on drawn, numbered banners in the top bar's second row, between the day and the buttons, which never move for them
node tests/boats-moat-scuttle.mjs # a moat is open water to hulls; Scuttle sinks a boat, frees its pop, refunds nothing
node tests/army-strategies.mjs # the three assault doctrines (Siege/Chaos/Strike) — for the player AND the rival
node tests/build-stages.mjs    # work sites show 3 staged looks at 1/3 intervals — DERIVED from the target art; a stage on the finished canvas takes the finished rect; the stations own upgrade-shaped sets
node tests/fort-states.mjs     # walls, gates and towers go up in 3 drawn stages and come down in 2 drawn damage states — each the finished piece's own canvas, at full alpha, in every pass that draws it
node tests/burn-down.mjs       # buildings burn in thirds at their OWN anchors; the fall throws dust; 5 days of ash
node tests/wall-tower-bond.mjs # L2 forts are half stone/half timber; an in-line tower joins the curtain
node tests/wall-lines.mjs      # the wall sandbox: a man moves only his own pixels, a tower stands in front of the rock behind it, a wall joins walls never water/rock/black, nothing in the black, the walk half way up a tower, whole end caps at every tier (the L2 block's corner, the L3 bastion's round back, its footings), a line going up is one line, a north-south gate is a gap with a road at every tier (the curtain ends in its caps, the road runs on over open ground; L1/L2: the doors bar it shut and stand aside open, a man in the gap behind only the south post; L3: the walk crosses over the road on an arch and goes into the north bastion half way up, a man in the passage is under it)
node tests/buildings-block.mjs # every building is solid ground except the worker plots
node tests/ore-finite.mjs      # felled woods and spent soil grow back; a quarried seam never does
node tests/fishery.mjs         # shore shoals are half-stocked, deep water three quarters; both return in 120 days
node tests/wild-life.mjs       # wolves stalk deer, herds bolt as one, birds scatter; banners fly in the tribe's dye; a work tick or a blow's number in the fog is written nowhere
node tests/wonder.mjs          # the second way to win: one of ten 3×3 monuments, the rival comes running, and the card's gold says it once; Calm's ALONE, for both tribes (a site off Calm is called off at load, its price refunded)
node tests/gold-mine.mjs       # gold seams are found, claimed, worked and held — and the seam outlives the mine
node tests/raider-camps.mjs    # barbarian camps are standing, tended, burnable ground — the wild country has owners
node tests/mortality.mjs       # a villager dies every so often, of something apt — and their post is left empty
node tests/drawbridge.mjs      # every gate's door works: L1 leaves, L2 portcullis (a north-south L2: doors), L3 drawbridge (a north-south L3: along the road under the arch); sealed is a WALL — to its owner too; born closed; opens away from the hall/war camp; lowered, the deck lands on the far bank in every view and a man crossing stands ON it (the gatehouse over him, a lowered deck never; the north-south deck's planks at his soles)
node tests/tc-upgrade.mjs      # the hall rises on the town's shoulders — 3 buildings at its own level
node tests/banish.mjs          # a villager can be sent away for good — the pop cap is all you get back
node tests/rank-up.mjs         # a soldier rises a rank on the spot: his yard's own line, half the rank's price, gated on the yard's level, a bow on a tower too; greyed and said when it cannot
node tests/veterans.mjs        # a soldier hurt in a fight and healed at the hall or a war camp comes back a veteran of his rank: CFG.VETERAN more health and attack, under the next rank on every ladder, the card's gold pip in the world, lost on a rank-up and earned again; never twice, never the rival's, a hull, a ghost or a war-wolf; the card's veteran replaces it exactly; kept in a save
node tests/build-queue.mjs     # Send builder with nobody free queues the works (the button lit, "queued for a builder"); a hand that FINISHES a site, upgrade or repair takes the first queued works nobody is on (a line piece walks its line first), never a gatherer, never the rival; a queue emptied by finished work rings a bell once; a save keeps it
node tests/build-cancel.mjs    # works can be called off until they finish — everything paid comes back, clean ground, every hand freed; the order's own button BECOMES the call-off (upgrades, sites, the wall works, a span's reinforcing); every panel two buttons to a row, none full width unless alone
node tests/board-post.mjs      # every victory goes on the world board — the name box is on the scene, leaving still posts, the cloud gets a second chance, file:// never touches the cloud; a card-assisted win asks a board not asked yet and goes up marked
node tests/worked-ground.mjs   # a station stands only on ground its own resource was taken out of
node tests/spent-ground.mjs    # picked-bare soil is the round scars of its bushes, never a square, and the repaint is the rebake; a tap on spent ground (or a killing ground while its remains lie) says what it is and offers its station on that tile, a unit in hand still takes an order; nothing is planted on it (no stake or flag); the hover says the same
node tests/footprint.mjs       # the primary works stand on 2×2; old saves keep the ground they were raised on
node tests/art-pipeline.mjs    # PNG art lands by FILENAME alone; one anchoring rule; ?dev=1 preview = the shipping path
node tests/placement.mjs       # ONE placement truth (canPlace codes); ghost+confirm flow (a tap on the parked ghost builds, a drag moves it); the seal clamp; AI parity
node tests/boot.mjs            # frame one is the logo; no chrome before a game; the notch inset
node tests/land.mjs            # the coast is TRACED and the rock field SCATTERED, not tiled; tile data still decides everything; formation art (§17) writes no map array, packs deterministically, re-solves one region per edit; the small stones between the piles are the piles' own stone (§9d: their kit, their colours, a rim as dark for its size, no two neighbours alike, the chips in their ramp)
node tests/calm-peace.mjs      # Calm starts at PEACE: nobody auto-engages until the player's first strike; the rival races for its own wonder, and its countdown banner fits every screen; the first Calm game opens on its two roads to victory (once a device, a session where storage throws, the Wonder card dressed as the goal) and the rival's intel waits for a screen that can show it
node tests/mountain.mjs        # a mountain is an extruded OBJECT: lifted top, cliff face, occlusion strips; the art leaves its tiles, the rules never do; no mountain tile is an invisible wall
node tests/muster-horn.mjs   # one tap calls the workforce in, one tap sends it back to its posts
node tests/levy.mjs          # the village under arms: derived membership, soldier's upkeep, works nothing, holds the town
node tests/tree-fall.mjs     # a felled wood goes over on screen — every tree about its own foot
node tests/tall-wood.mjs     # the trees outgrow the people: every piece of the catalog (the broadleaf forms, the spruce and the fir) 0.95 / 1.25 / 1.5 / 1.8 villagers by tier and a crown on a trunk; a wood is three heights (70/20/10 in a core, more small trees and undergrowth at its edge), each biome keeps its flora, no two neighbours wear one piece, the shore keeps its beach and no crown sinks into the rock; a big wood opens on a glade a hand can walk into; no leaf falls in the fog; every trunk on its own forest tile, its crown north at most the spill, a corner of the open ground behind-beside it at most, and nothing south of its foot; the wood in stands of its kind, its front row no hedge of one centred tree a tile, and its shadows on the ground and never on a tree; a man behind the wood has the trees in front of him laid over HIS OWN PIXELS (his ring and a tower in front of the tree untouched), a man in front none, a house behind the wood its crowns; a road, a carcass and a yard behind the wood lie under its crowns; a tap on a crown is a tap on its tree; a picture only; no catalog, no change
node tests/rival-geo.mjs      # the chief reads its map: never razes its hall, the cork round a whole footprint, a cut section is a gate, no builder to works that kill, the dock scored off the map, the search by sea, only those who can walk march, the hurt mend
node tests/ai-coverage.mjs    # the rival keeps up: every building and unit in AI.KNOWS, training lines off the config, personas and cards ask only for what exists, every mode carries the dials, the sea is the pathfinder's sea, every landform read and thought on
node tests/rival-scorecard.mjs # a whole game on every landform through tools/ai-harness.mjs, against universal gates
node tests/rival-strength.mjs # the rewritten war brain: the anchor, the inner market, the engine road, the sea patrol — and 3 fortified towns razed end to end
node tests/train-progress.mjs # the train button shows its work: a gold rim and its kind's count while queued, a bar filling on the one being trained, the queue line gold and naming him ("Training Villager… 1/3"), "Training paused" for the masons, nothing moves
node tests/train-spawn.mjs   # a trained unit stands on REALLY open ground, or waits in reserve until there is some; a player's Barracks/Range site finishing sends its first Defender/archer (a gift, not training)
node tests/homestead.mjs     # a house broadside-on to a farm bonds the two: +10% food, +1 villager, gold sparks — and it all goes away with either half
node tests/origin-cards.mjs  # the 26-card draft: ten strategy-openers plant real buildings; every boon reads through a named hook; 64-grid motifs
node tests/telemetry.mjs     # the board reports the SITE alone (https, shipped hosts, never ?dev=) and only a world somebody PLAYED; a closed tab is one provisional abandon, the real ending wins; every row names its build, every ending its errors (0 for a clean game) — the RUN's tally, never reset by the title's demo world or a refused load; a Continue is the same run (no second run_start), and quitting to the title is a walk-away
node tests/analytics.mjs     # the dashboard on a REAL PostgreSQL (all migrations in order, 0010 twice): one game one result, rates of what they say, your own play left out retroactively, the doors locked, the release comparison, the inbox; the page against the real functions, and Send to Claude never writes a bare @claude; the journey kept out of the headline (0022); three views one at a time (Full game, Onboarding, Inbox), the daily chart's y axis and hover, every table folded under More detail, a one-line summary a section, Export the view as a CSV (never a player's email or name, a formula kept as text); the balance player by player and the buyers list (0023), Mira's lines action or info
node tests/desktop-layout.mjs # the world fills the window at every zoom (R.minZoom), a run opens at its own zoom with the build menu and the map folded (a Resume keeps them), the desktop bars fill the width, the top bar is ONE row and a panel puts four actions on a row; the phone untouched
node tests/moderate-dials.mjs # Calm's two prices are the player's and Calm's alone (checked, charged, shown and paid back); the retention pass's balance: Moderate's raid cadence / early army / harassment / first wave, a starving chief spends its gold, spare hands scale with the town, the Wonder's price, no massif at a seat's door
node tests/island-maps.mjs   # the sea is never bulldozed: land-OR-sea reachability, dock-capable coasts on a shared ocean, the island viability floor, per-seat resources+gold
node tests/amphibious.mjs    # the rival fights across the sea: the sea-only read, TIDEWRACK outranking land plans, the crossing end to end in the real sim, stranded hulls sail home, the coast answers a seen sail
node tests/tribe-traits.mjs  # each people keeps its home ground (sea=coast, wolf=carved forest alcove, flint=stone, woad=meadow, broken=gold) and its one habit: wolf pack tactics, flint brutes, the Broken's deserter toll, the Woadkin painting, Sea Folk longboat sorties end to end
node tests/relics.mjs        # the wilderness relics: thirty, ten big, ten medium, ten small, each drawn at its true size on disk; every one walled ground (its land, never its water) but the Lost City's streets and the Gate of Kings' passage, a man under the gate's arch drawn under it, no walled relic cutting off any ground a hand could walk to; the Twin Kings raise their footprint to mountain (never cutting the map) and the kit leaves them the rock, the aqueduct stands across water or is cut out of a range (a form, never a thirty-first relic), the Lost City's streets are walked and its houses are walls, a man in its south gate walks under the arch; their land painted a slice a frame; a large board hides a big and a small, the smallest one medium; tile data bit-identical on/off but the Kings' raised footprint, seed-deterministic placement with manners, discovery grants once and rides the save, every kind of find pays what it says (goods, people, a herd, a boat, a blessing, a chart, a vision) on one draw (none on a card's roll), the AI stays blind, art asked for only the relics a world hides, 404 art falls back to the placeholder
node tests/variants.mjs      # 16 landform variants: classic byte-identical, every combo×size playable+symmetric, difficulty leans the size, a pinned seed founds that world once, saves carry the world's name
node tests/animal-art.mjs    # character-class art path: 8-way facing from real displacement (WeakMap, never in a save), strip sheets slice+set playback, per-lookup fallback to the procedural cast; each animal strip holds ITS OWN view (front/rear narrow, profiles wide)
node tests/archer-art.mjs    # archer line plumbing: military sheet keys {kind}-{p|a}-{tunic} recolored at install, no kind in the boot probe, ranged fight pose vs buildings at reach, deterministic miss overshoot, capped fire-arrow ground strikes
node tests/audio.mjs         # the game's voice: nothing fetched before a gesture, two switches and two dials (mute and zero are one state); the recorded theme, the battle that answers the player's attack (timed on the march, back to the theme when it ends), and the effects heard by what the camera sees (a quiet din of work, blows capped and muted, the foe faint unless alone); a recording that will not play stands down to the synthesised voice; only a gesture the browser counts unlocks (no context before it), an AAC copy for a browser or server without the MP3, a media refusal kept but never counted
node tests/wild-grass.mjs    # the meadow + taming on build: cover writes no map arrays, kept ground DERIVED from standing buildings (grows back on raze, byte-identical), the flatten fires from Bld.finish alone, the 32px cover-art door snaps alpha binary
node tests/frame-hotpath.mjs  # the late-game town costs no more per tile: Bld.at is an index (= the linear definition on every tile), the building loop culls to the camera, the cull changes no pixel; a siege frame redraws only the water that moved, and a fallen building's verge grows back in slices
node tests/worn-paths.mjs     # the ground wears where WORK walks: distinct days, never a march, never in the fog; a band not a square; repaint == rebake; few roads, worth walking (+10%), the road calls the walker
node tests/specials.mjs       # the special-event roll: three draws whatever it rolls, weighted, no dead rolls; the kraken is the player's, foretold by a rumour and two or three omens (a shadow under the water, an arm by a boat, a fishing boat lost or fleeing) and never risen before two, then takes every ship in its reach on its slam, any owner's, no fleet driving it off; sons/cache land where a hand can walk; every event scores and reports; the eclipse's moon-shadow, its stare, no stars in the black; the animal strife is fought, wound up, balanced both ways; the dry summer burns each tree as itself and leaves burnt wood (snags where the trees grew, ash, grass) — never stumps, never a lumber camp
node tests/deck-core.mjs     # the card system's core: the 37 cards (the 36 approved and Black Ships), the drop tables, the earn rule (a win always; a defeat on DEEDS across 6 DAYS of orders, never time — a front-loaded burst earns nothing, an ordered kill is a deed, a card hastens only the player's own work), one grant per run, a BIG DEFEAT (final score 20,000+) rolling Bronze or Iron, the collection on the device (never in S), the one door, the lesson's floor, ?cards=all deals all 37 and ?cards=0 gives the real collection back (with anything earned on the test deck banked in it), the kill switch; the origin draft never says "deck"
node tests/deck-fx.mjs       # the card effects: off changes nothing; every number of every card; a strike never razes a hall; a strike at the rival in the truce warns and ends it, asked of what the PLAYER knows; no card draws the run's RNG
node tests/deck-ui.mjs       # the in-game deck: off builds nothing; the sheet pauses, jumps by tier, builds each face once; a closer look is six tenths of its old size with its back's words kept; the blow lands on the reticle's cross; a mouse hover only previews, a finger tap lights ✓; a refusal is said once, on the card, and a refused Play promises nothing; a play is over inside 1.2 s and leaves in hard pixels; the landing never washes the meadow; an act that letters its words toasts no rule; every running card is seen or counted, in its own glyph at the device's resolution; every name fits its plate and the back names the card
node tests/deck-screens.mjs  # the reward screen and the collection: off is today's end scenes; the grant happens once, on open; the ceremony; one space between every part, a phone without the played list or deck tile; an undiscovered card leaks nothing
node tests/deck-town.mjs     # the town's cards: goods are a gift (never the harvest) and bring the hall on screen, the float says what was TAKEN in whole numbers, the hall holds at a sliver on both roads, watchfires reach only onto ground in sight and the burning arrow is the player's alone, a Master Builders charge is spent at the ✓ alone, Mending skips work sites, an overlay wears the worn picture, the caravan's road is land; the goods come down in the safe view and the bar pays as each piece lands; Stone Skin is stone and the ward's end is news
node tests/deck-army.mjs     # the army cards: one muster (open ground, one to a tile, no sky-iron, the card's words), every number, war-wolves that answer to the hall and fight what strikes them, ghosts that are not people and keep their post, veterans that never stack, raise neither host nor pack, and wear a rank pip, what is not drawn is not tapped, nothing drawn in the black; every summon on its own place of the fan in its own beam, the cinema cut, the war-wolf's collar, a ghost an inked figure
node tests/black-ships.mjs   # the Iron card Black Ships: a level 2 Dock, finished and free, on the nearest water within 14 tiles of the hall that every placement rule but the hall's level accepts (never unseen water, a pond too small, another tribe's yard away from your own works), two Fire Warships at its quay (the card's people: they eat and count), no deed, no RNG, the card kept with its reason when there is nowhere; the dock rises through its stages and each hull is unseen until its beam
node tests/deck-growth.mjs   # richer = more in total (the seam gives 40% more, the ground stripped at its pace); the bounty's ring from the hall's middle, worn as the orbit with nothing grown; quicker hands raise sites, upgrades, the masons and a span, never repair, training, earthworks or the rival's; the blight is the rival's, fog-honest, leaves the truce; Enlightenment to the hall's level, works finished and paid back, nothing scored; YOUR Wonder a quarter cheaper and twice as fast, never finished by a card, the card landing on the works; the land's looks under the people and the fog; nothing drawn in the black; Enlightenment's town rises a beam at a time, the Foundation and Marble say what they gave
node tests/deck-rival.mjs    # rival and sky: a card's map is never the tribe's eyes (score, foreignHome, aim, PLACEMENT and the grid, the live layers, rim, memory, relic; the world's reveal hands it back); the fire's watch (fed again: 3 more days), the map's mark, the spy's ghosts, silhouettes and their card in their voice; the pact waits for a spared rival but never long, never turns on you, and a no-road band spends its charge; the sun halves their sight, softens every blow, keeps every war band home; the kraken's four hulls, 600 to the shore, the 40% hall, asked of what you know at war and at peace, one beast to a cluster; the truce asked of what the player knows, asked twice, afresh after a put-back; off and idle change nothing; the fire seated off every roof and its find drawing no RNG, the pact's bands wearing a chip and mustering on the rival's side, every act lettered through one title
node tests/deck-sync.mjs     # the deck's cloud: in order, a duplicate done, an unreached op (and slow_down) kept, a poisoned 4xx stepped past, no_run waits on its evidence (sent first, its owner's, aged out), the record replaces the mirror and a card it takes back is SAID, one mirror per player, two tabs never erase each other, one old save is one run; off (not even a listener) / disk / a test deck never sync; 0008 sealed, idempotent, its resend guard, evidence order, catalog, loss-deeds and pity the game's; the drop tiers read from every migration, 0011 one changed line of the door and its big-loss number the game's
node tests/gold.mjs          # gold and the Marketplace: a run pays gold once (1 a 200 points, floor 10, cap 150; a defeat by the card rule), the journey its fixed purse once a player, never below nothing; the purchase is ONE door (buy_card) under the player's lock, its id kept for a lost answer, two tabs never spend one coin twice; the sale is ONE door too (sell_card, 0020): four fifths, never a card not held, never paid twice, two tabs never sell one card twice; a stopped card drain never spins; the Marketplace is the main menu's alone (never in a game, never in the journey), the one gold plate, no ware wearing a count; the hall at seven windows: the trader in view, his face clear, three offers whole and answering, the counter to the window's foot, a card held up face then back, Escape one step at a time; on a phone with a home bar the case ends above it with its ornaments whole and a held card's notes inside its trim (the test page's badge too), the signs cream on dark wood with the clan's cloths behind, a heap of gold and the plinth, the hearth flickering in the painting's own pixels and the counter dressed (the gold left and the tankard right, painted at the hall's own pixels, none under a sign), the wide row in the window's middle, and a ware wears its price alone, red when short; 0019 and 0020 sealed, idempotent, their numbers the game's; the end screen's coins; the test page's purse; the end screen's one call to the Marketplace once its card is claimed (never on the journey's first two games), and the plate's dot for a new card within reach, cleared by a visit
node tests/settings.mjs      # the settings page, PUBLIC since build 106 (every device; the old screen stays in the markup as the stand-down and still paints itself switched off), and since build 214 the pause too (over a game its Game tab first: five tabs, four from the title), only real settings, a small cadence bar, the feedback form's email + Supabase copy + outbox, the error ring, the inbox never in the page source, no chrome past its own pixels at 3x, one frame height on every wide tab, the fit at every size
node tests/prologue.mjs      # the journey: three authored worlds, every mark on its own ground; a brand-new device opens on game 1 with no title and no tap (the sound waiting for the first, the skip over the glide and in the pause menu), a device that entered it meets the title; game 1 (a wooded glen) is eight beats — food, wood and stone, a house set out as a ghost and built by one tap, a villager, the newcomer to the berries, the hall's gathering (wood and stone alone, the berries training more hands, a tap asked at least every half minute) and its storey — in about four minutes of the follower's play; game 2 is islands and lakes and opens on what game 1 gave up (a lumber camp on its grove, the rally, a second hand, a quarry on its rock, a road dragged from the camp to the quarry, a farm bonded to a home, the hunt and the lodge where the deer fell, the first of each new kind from its ghost), then teaches the map, the land as a defence, what a card is, a barracks, a range, a manned tower, the wall, its gate and the dock (a boat fishing, a transport sailing two hands to the far isle's seam and stone); game 3 is a pitched battle — a yard's storey and a soldier's rank, a workshop, the trading post, a stable, a sapper's bridge, a war camp, Group nearby, Army 1's banner, a march in three ranks, Chaos on the sally, a heal by the war camp, Siege on the wall, Strike on a tower, their barracks and their hall; each game's ring, look and hand wait their game's SPACE; one BEGIN and a two-tap skip, its name read in dark ink on the gold, centred under the word inside the groove at six sizes; each game won by following Mira's rings alone, every tap answered within a second, no ring drawn where a tap cannot land and every ring on the good its line names, no line past fifteen words; a held line names its own beat's price and keeps that good while it is short; the first berries, wood and stone flutter their chips gold, and the first house and newborn the people chip, once each a game (carried in the save); her nine faces on disk; her card stays at the top whatever its line points at (a covered target is brought out below it), carries the task where her name stood (her name a plate on her portrait) and is no taller for it, folds to a strip in its own corner that keeps the task, an opened map stands below it, no deed of the journey is cut short at 430px, and a NEW tag is whole in the menu; a lesson opens with the map folded and the unit tips put away; a ringed build card is brought into view until it is seen, even when its first scroll is undone, and then left to the player; a paused world (the Wonder's held frame) is not stepped; a journey world toasts only what the guide does not say (a refusal, a famine, an attack); the guide never rings under the minimap, a slipped ghost is pointed back, a toast lands below her line; the hall's last word, the chief's name, one card a game ever (Bronze, Iron, Imperial), the journey's doors, off the board; a lost third game tries again; a veteran never meets it
node tests/patch-notes.mjs   # a release players would notice adds a player-facing note: the newest note never ahead of the code's ?v=, newest first, player words only, the unread dot
node tests/title.mjs         # the night title, PUBLIC since build 106: every device in every case of the link and the storage, the glen retired (the markup IS the night, one fetch for both pictures), the splash IS the title's scene, vector plaques built to their box (the Leaderboard navy, the one Marketplace plate gold under New Game and as tall, a Continue with nothing to continue put away, Load gone to the Settings' Load & Save tab, the menu in the middle), the art by filename with its hand-kept ?v=, the fit at seven sizes
node tests/card-intro.mjs    # the card announcement: the switch ships on, and thrown off builds nothing (no element, stylesheet, listener, write or art fetch); once per device over the title after the splash (a blocked storage: once a session), never over a run, the reward screen or the lesson; X/Escape/backdrop close; five screens by NEXT/BACK/dots/arrows/swipe; real catalog faces at whole device pixels; the operator's words word for word, every number the rule's own, every tier's line backed by its own tier's cards; the chrome is vector or 3x its CSS size; the prizes wear no beast; the tiers a level screen of their own; the X clear of the laurels; no spark behind the copy; fits 320–1920 at rest; a wide panel at seven tenths; the defeat shield broken with blood behind it; reopened from the collection
node tests/draft-cards.mjs   # the trial and origin cards: no card art at boot, every card made ready while the title is read (the New Game tap builds nothing and its first frame wears every frame and picture; the draft finds its pictures waiting), both card screens on the night painting with the world under it undrawn, vector frames handed over as one SVG picture each, icons at the screen's own pixels, every origin's words fit at three sizes, the burn's fine fire on a held clock (every frame drawn, a rising front, the card gone, the canvas gone, torn down on leaving, a fade under reduced motion), and the wood face standing in without the title's helpers
node tests/beasts.mjs        # the dragon and the kraken: drawn strips on demand — asked high the moment a card is held, the landing waits ≤0.6 s for them — every beat draws (art or fallback), one whole scale, a picture never writes S or draws the RNG, the jaws over the fire, the kraken in open water and wholly on the board, its sea on the sea, the WHOLE beast rising, striking (no ice in its frames, water off its slam) and sinking, every hull it takes seized, the card's giant kraken out of real water with no second beast in the sky; the card's dragon in from the board's side, nothing in the black
node tests/terrain-v4.mjs    # the V4 ground: a played world wears it, the title's demo does not; four ways back (?terrain=classic, ?terrain=v4 undoes it, CFG.TERRAIN.V4 off, a worker fault); no rule moves; a chunk is a pure function of the world (and of a save); an edit paints what a rebuild would — the core's chunks AND the game's own layer over them; nothing in the black; the worn roads still show; a healthy V4 layer is not a purge; js/terrain-core.js is its source built; V5: a played world wears the region its landform calls for, changes no rule, shows a player no switch (and the testers' land switch is put away for now); ?biome=v4 is V4 byte for byte (remembered until ?biome=auto), CFG.TERRAIN.V5 off and a field fault stand it down; the cached fields are never stale and an edit near food or a new building paints what a rebuild would
node tests/feedback.mjs      # a toast holds for its words; a refusal's repeat answers; a toast with no level shows nowhere; every toast shows at once; the first blow alarms; unseen news is a note
node tests/hud-info.mjs      # the four goods and the people on ONE row, one width; food's net in its note (never the bar) and its number red only when it runs dry within days; numbers shorten DOWN (12.4k) and the note says them whole; every chip answers a tap; nothing spills at 320; no two targets overlap; a spent tile is news
node tests/footing.mjs       # the ground under a building: a cast shadow under every building, a yard of worn earth round the workplaces, a hedge round the homes and free-standing towers; nothing for forts, the dock, a bonded tower or a site; open ground only, the door kept clear; no rule, save or RNG moves; paced a step at a time and warmed behind the plaque, re-measured, trimmed; CFG.FOOTING.ON / ?footing=0 stand it down
node tests/art-budget.mjs    # art for what the world can show, and the frame for the game: a founding asks for what the world holds or its yards can raise (never both tribes' whole armies), a new world lets the last one's dye go and the frames do not grow game after game, a unit asks for its strips when it comes into the world (the rival's under the fog in the background, the title's demo nothing), a yard for what it can raise and a storey for its next rank, a held army card for what it summons; while a world is played the background tier waits for the frame loop (a quick frame installs in its room, a slow one nothing but never four running, two strips on the wire); a boat at anchor ships its oars; an ended run stands its people down; the journey opens on every view of its glide with no blurred ground; the water turns slower on a device that cannot keep up
node tests/roads.mjs         # the road builder: Road beside House arms the line drag; orthogonal tiles only; 10 wood + 5 stone a tile, under a wall's price and time; a villager builds it and the finished site becomes ground (no building, same passability, spent ground paved); the player's units walk faster on it and route onto it, the rival's do not; the worn paths stand down; seamless tiles, turns and crossroads, no two alike, nothing over water; a house takes the ground; a save keeps them; the roads follow the hall's level for nothing (worn track, earth road, kerbed via), the same quickening at each, the menu card with them; every player gate carries the hall's road through its passage and a tile out, never into its flank, nothing laid; CFG.ROADS.ON false brings the worn paths back; a building of the player's a road meets edge-on works a tenth better (stations yield, yards and the hall train, the post's caravans, forts take less, a house holds one more), never on top of a homestead, gone with the road, gold on its panel, promised on the placement chip, one small twinkle
node tests/pages.mjs         # the Load and Guide pages: the settings page's chrome round their own ids (#loadBack, #loadTitle, #slotList, #btnImportFile, #howPanels, #howDots); a slot is its picture, name and one line with Load, rename and a two-tap delete; Save game from the pause menu; the guide turns like the announcement (BACK, NEXT, a dot a page, arrow keys, Done goes back, opens on page one); the night from the title, the game from the pause menu; the guide's art Scale2x 256px, lazy, never fetched at boot; within their pixels at 3x; fits 320–1440
node tests/world-board.mjs   # the world board: a podium for the top three and the ranks to tenth, one row per chief, a place is its name, points, difficulty and place alone (no day, wins, origin, card mark, chief count or words below), the filter put away (and still working flipped back on), ONE PAGE WITH ALL TEN (nothing scrolls, the frame as tall as what it holds, centred; a short window presses the rows, puts the hidden device's note away and shrinks the podium, never leaving a rank off — 1280x720 showed nine), your best at the foot past tenth, your own devices left off (0014); before 0014 the table read as ever and nothing new sent; once board_top answers a post carries the origin card and the card mark; a test build posts nothing; vector chrome within its pixels, nothing off the page 320–1440; the board lifts the reward card a tier (top ten half the time, podium always, never past its table's top), end to end
node tests/test-page.mjs     # the test page is a sandbox: a run founded there starts with 2,000 of every good, the deck is all 37 cards on every load under keys of its own, the live collection never touched; the live site none of it
node tests/barb-bands.mjs    # every band its own fight: light / mid / heavy tiers worth their cost by the square law, a strength budget bought by each people's odds (five skirmishers or two brutes), wolves with the Wolfskins and a bear with the Flintfolk (at their camps too, over the quota), harry (hurt ones run, hands first) and press (each fall calls one more up, a few a band), drawn off the seed and never G.rand, in the save
node tests/barb-art.mjs      # the wild country's people are drawn: every people's raider man, raider woman and brute in eight facings and three poses, a raider drawn in a 28 box and a light skirmisher in a 26 (their strips fill the frame, so at the cast's 32 they stood the brute's height), a brute 80px into a 40 box, a head over the raider by the drawn ink, a strike's bigger frame on the same feet; a band wears its camp's people and its own sex; the title asks for none of them
node tests/ruins.mjs         # a razed building leaves its own remains on the rubble: charred stakes for a palisade, a rubble heap for stone walls and towers, a burnt hut, a fallen stone house, a wrecked yard, a great hall's shell, a camp's compound, a field its own level's burnt field; still walkable, no RNG, in every save, gone with the healed ground or under a new building, never from a site called off
node tests/hall-fire.mjs     # the Town Center burns in its own art: catch, blaze and gutted by the burn phase, at its own level, landing on the finished picture; asked the first time a hall is hurt, never at boot or by the demo; one picture for every caller, no flame sprite over it; the smoke and sparks draw no RNG and nothing in the black; it falls in its own place and the ground waits for it; a fall the player sees holds the end screen a beat (a hidden page, a new world, an unseen fall, no fall art: at once), in the defeat's words or the victory's
node tests/resource-front.mjs  # a gatherer working a resource from the NORTH is drawn behind it: his feet a set depth below the art's top in his columns (measured off the V4 cache, specks ignored, the step held), the art laid back over him from the knees down and never above; from the side or the south nothing changes, at every frame of the swing (a man's and a woman's, each drawn in turn); the floor he stands on (picked-bare soil) is never laid over him, nor read as the art's top; the classic renderer stands down; a picture only; the tall wood is its own (a woodcutter keeps his lean and the trees in front of him are laid over his own pixels, never the ground under them)
node tests/dock-shore.mjs      # a dock stands on its shore: the fuller flank is the shore, a half-land flank slides the jetty onto the land, the picture seated so its sill or footing stands on the bank at every level and facing, a site the same; a picture only
node tests/building-fire.mjs # every other building burns in its own art (R.FIRE_ART: 13 kinds, 37 levels): catch, blaze and gutted by the burn phase, every strip on disk at its size, each loop starting on its still, no paper-white flash; nothing asked at boot, by the demo or by a whole town, a hurt building asks for its own strips once; a site, an upgrade or a redrawn picture keeps the old look; it lands on the finished picture at every kind and level; one picture for every caller, no flame sprite over it, the rival's too; smoke and embers draw no RNG, write nothing and stay under their caps, nothing in the black, and a burning house puffs no hearth smoke; a house falls in its own place onto its own pinned ruin, the footing and the remains waiting for it
node tests/battle-fx.mjs     # the fight as a picture: off draws nothing; no S write, no RNG, nothing in the black or the fog; capped; the impact frame on the blow; strikes rotate, never twice running, a wind-up never past its blow; the dead lie where they were drawn, then go (ash for the burned, nothing in the fog, arrows only from a bow); a miss stands in the ground; a stone digs a crater, a bolt none, a house flinches; nothing on a building's own art; its own random stream, never the page's; strips lazy, the dye's two blues, the table the disk, deaths lie down
node tests/ground-ring.mjs    # the gold ring on the ground: laid before the body (its far arc behind him, its near arc whole), at the device's pixels, gold not olive, the snap and the flurry on taking (fewer each in a crowd), a foe's rust, a building's round its foot, a still frame and no RNG, nothing in the black, still under reduced motion, a crowd calm and a blit a man; the journey's ring on the ground (#proRing unseen over it), breathing with motes, fading from target to target, behind the crowns; the gold that says "this one" (js/goldfx.js): the guide's halo hugging a work's own outline and over its roof (never a box), gold at every point of its breath, a sheen across its own picture now and then, gold leaf rising into the sky, a man wound round with light (in front of him and behind); taken in hand a work bursts gold at its foot and springs (never a wall or a gate, never a crowd); a work finished or raised and a man trained or ranked pop in gold — every hook asks, the player's alone, a pop nobody saw let go; a still frame and no RNG; one new silhouette a frame; still under reduced motion
node tests/tower-garrison.mjs # the open towers: the PNGs keep their size, every pixel solid or clear; two bows to a platform, a second up or down the stairs out of sight and out of reach, twice the sight and the reach — the reach ending at the ground the platform lights, a foe in the dark never struck, one walking into the light struck, nothing the player cannot see marked, the placement ring that reach — only bows and engines answer them; the player's tower shoots ONLY through its bows (empty it looses nothing and its panel says so, the rival's still fire by themselves); up there every bow hits a quarter again his own ground blow and is a quarter tougher, the same at every storey (the stone tower's signal fire lifts the ground, never its own bows), two base archers out-shooting the old tower on the wattle and timber storeys, the number floated the number taken, an engine's stone covered as it lands; a bow sent up leaves the selection, offers no Defend or Stop up there, and no area selection (a double tap, Group nearby, a banner) takes him — a tap on him does; the rival's bows mark them first, an order off the platform takes the stairs first; the tower takes its lookout when it falls (a fall drawn), a demolition lets them down; an intact wall blocks sight both ways, a diagonal run too, a breach or an open gate lets it through, a bow on a tower sees over; drawn INSIDE the platform: whole, a man's size beside the villagers (eight tenths of one on a free tower, his height on a wall tower), his body between the outer posts in every facing and frame (a loosed arrow or a bow may cross the edge, a drawn bow arm reach a sixth of him over the rail, never his body), the tower's own front (rail, posts, merlons, the ladder's top) over him pixel for pixel, most of him over the rail, the measurements the art's own, his feet on his place whichever way he faces, two hurt men's bars side by side; tapped where drawn, told what to shoot by a tap (a soldier, a house) and shooting it from up there, carried by a save
node tests/feel.mjs          # the small things: Space pauses under a PAUSED plate (a held pause none), the gear's one menu pauses and its Resume gives the world back, a Resume keeps the zoom; the keyboard (arrows/WASD, +/−, Esc steps back, H home, 1–9 banners, B, M), never in a field, under a modifier or a modal; the minimap drags and its frame follows the camera; an alarm pings the map and its toast glides there; a mouse cursor says what a click does, fog-honest; a resting mouse reads the stock left ("Last seen" in the fog, nothing in the black) and goes when the ground moves; the build cards explain themselves; a refusal flashes the goods short; a villager's name, stable through a save, the player's own alone; a wake only under way, only on water in sight, never saved; and build 212's: an order's mark where it lands (a walk's ring and pin, the work in gold, a foe in rust, never in the fog), gone after its beat, a pure function of the clock; a work's hands and a hand's work ringed; a blow's bite pale on the bar, then drained; the rally flag flies and nothing of it lies in the black; a seam in sight glints, never in the fog or under a mine; fireflies on a deep night, never in the fog or the black; a thing refused for its goods says when they are in (never in a journey world); news off the view says where; ? shows every key, . takes the next idle villager, Escape steps back off a shell page; the loading plaque's tip (none in a journey world)
node tests/terraces.mjs      # the terraces (TEST page only for now): off in the live game, ?tiers=1/0/auto/all; every world (v5); a seed's tiers are its own; flat land the large majority, water lowest, no mountain in a pit, each seat on one level, every raised ground reachable by ramp; the high ground faces the camera; a cliff coast leaves most of the shore a beach; the seat's pass rolled most on Calm, least on Hard; no brow (v7); a wooded step felled leaves its rock; a ramp a slope (no footpath), never a road; some of a plateau's sides walkable slopes, nothing built on a slope; v4: plateaus small, medium and large, most mountains on one, no raised area across most of the board, the edge over open ground mostly slope, the face the camera sees both, its cliffs in short stretches, slopes small, medium and large; the high ground barren most at its lip, its woods and bushes thinned (never a seat's floor); the wash under what stands on the ground, and the rock's foot and the passes meeting the ground's tone; a cliff blocks, a ramp is walked and taken by a path, nothing built on either or across two levels, the refusal saying it is too steep; roads and worn paths go up a ramp; the save keeps the elevation, an older save loads flat, the journey stays flat; the painter box-exact and pure (and its tile cache a cold paint), the face the drawn rock, the wash a step lighter a tier; the core's tone off unless its dial is; v9: the high ground not the sappers', crags on the high ground as mountains (never in a seat's clearing, never cutting the ground in two, their pictures on disk, in the save, the kit dressing one until its picture lands), crags and dressing sometimes and not always, the woods following the painted ground (repainted as a rebake would), a ring never laying the terraces' wash twice; v10: each crag on the geology its kind wants (seven pictures, no two of a kind crowding, some with stone at their foot), a dry top's finds stone and a grassy top's wood, a crag in the world's rock with its foot painted into the ground and the top drawn under it, a plateau's wood one wood, the high ground sees a tile farther; build 273: no camp or relic at the foot of the high ground's back or side, no building raised there (a wall may be), the ground past it builds as ever
```

**THE RALLY IS AN ORDER IN WAITING** (`Units.rallyPlan` / `rallyTo` /
`rallyStand` / `rallyPoint` / `gatherRoom`, `UI.rallyPick` / `rallyPreview`,
`UI.rallyRing`; tests/rally.mjs — operator, build 158: "when you're building
a unit, and you click something for Move / Set Rally point, the unit should
automatically start doing something if they can at the point… If the tower
is full, the archer just stands at the base… a little ring that blinks
once… Don't forget transport ships too… If the item gets full, don't move
the rally point"). `b.rally` is `{x, y}` plus `bid` (a building) or `uid`
(an own transport) when it was set ON something (an older save's `{x, y}`
reads as before). `rallyPlan(u, rally)` is the ONE answer to "what would a
fresh unit do there" — a bow climbs an own tower (`Lookout.order`), a land
unit boards an own transport (`orderBoard`), a villager builds or repairs a
site, works a station, gathers a resource tile, claims a seam or line-fishes
a shoal, a fishing boat fishes, a soldier attacks a foe's works only while
`Combat.hostileToBld` says so (never in the truce) — and the tap's toast
(`UI.rallyPreview`, the building's trainable kinds as stubs) and the release
(`Bld.releaseTrained` → `rallyTo`) both ask it, so the words never promise
what the unit will not do. IT STACKS while there is ROOM (`Lookout.room`,
`workersAssigned < maxWorkers`, an untaken working edge — `gatherRoom`, a
hull seat — `cargoClaimed`), every count including the ones still walking;
no room or a refused order (a levied hand) and the unit STANDS BY it
(`rallyStand`: a tower's door, open ground beside a building or a moored
hull, the rallied tile or its edge). The rally itself never moves. THE TAP
PICKS (`UI.rallyPick`): an own transport under the finger (`R.unitHit`), the
building under it, one a sliver (0.42) off only where a trainee could act
there, a tile `snapNear`s to only where one could act, else the plain tile;
only what the player owns, sees or remembers (`S.map.seenB`). An actionable
rally blinks ONE gold ring round its target (`UI.rallyRing`, 0.75 s, a solid
line on a dark ink edge at the canvas's resolution, riding a hull, clipped to
the board; render state, cleared on a new world); a plain-ground rally keeps
the old flag flourish and no ring. The flag of a selected building stands on
the target (`Units.rallyPoint`). Reach is still `CFG.RALLY_RANGE` from the
building to the target's anchor.

**THE TOWER LOOKOUT AND THE WALL BETWEEN** (`js/lookout.js`, `CFG.LOOKOUT`,
`Combat.sees` / `losGrid` / `losClear` / `reachOf`, tests/tower-garrison.mjs —
operator, 2026-11-04: "TOWER ART — REMOVE ROOFS… open elevated platforms…
size, footprint, tier geometry… ARCHER GARRISON… up to 2 archers… sight AND
attack radius are doubled… 1 second to garrison, and un-garrison… disappear
for that second… the enemy AI… does target archers first… fall to their
death… WALL LINE-OF-SIGHT (bug fix)… an intact wall blocks LOS both ways… a
hole/breach… opens LOS… garrisoned tower archers shoot over walls").
**THE ROOFS CAME OFF, NOTHING ELSE MOVED**: the free-standing Watchtower's
L1/L2 (`assets/buildings/tower-l{1,2}.png`, their `-d1`/`-d2` and `-b3`) and
the wall towers' L1/L2 bodies (`assets/fort/tower-l{1,2}*.png`) are PixelLab
inpaints of the shipped art, the roof area alone regenerated as a railed
platform (wattle at L1, plank and post at L2, each against its own curtain),
at the SHIPPED size with zero semi-transparent pixels; the L3 pieces and the
procedural mural tower were already open battlements. **THE BOW STAYS A
UNIT**: a manned archer (archer, longbow, marksman — `CFG.LOOKOUT.kinds`)
never leaves `S.units`, so it counts, eats and saves with nothing new; it
wears `u.perch` (the tower's id) on the platform and `u.climb` ({bid, t, up,
then}) on the stairs. `Units.update` hands either to `Lookout.tick` and goes
no further — PINNED to the tower's tile, a leash or a guard post's road never
taken. **ORDERS FOLLOW THE TRANSPORT'S PATTERN**: bows selected, an own
finished tower tapped → they walk to its door (`Lookout.door`, south first),
then `climbS` (1 s) on the stairs — hidden (`R.unitHidden`), untappable
(`R.unitHit` Infinity) and out of everyone's reach (`Combat.canEngage`, the
towers' own fire too) — then the platform; two at most (`cap`, claimed by
the walkers as well), a full tower taking the tap as a LOOK (tap rule 6).
Any other order given a perched bow takes the stairs down first and is then
carried out (`down(u, {task})`); an attack ORDER past its reach climbs down
and pursues; the tower's panel ("Archers down") and the bow's own ("Climb
down") bring them to the door; an upgrade sends them down; a demolition puts
them on the ground at once (`evict`). **UP THERE** a bow sees `sightMult` and
reaches `rangeMult` as far (`Combat.reachOf`, `G.updateVisibility`) — but
never past the ground the platform lights and never at anything the player
cannot see (**HE SHOOTS ONLY WHAT IS SEEN** below) — never
chases (a mark past the reach is dropped), and can be struck only by bows
and engines; the rival's bows rank it `preferBonus` (6) tiles nearer than it
stands in `Combat.bestFoe` — so its archers mark the towers first and walk
under their doubled reach to get there — and `AI.seenGuns` never counts it as
a battery. **THE PLAYER'S TOWER SHOOTS ONLY THROUGH ITS BOWS** (operator,
build 148: "towers should no longer shoot arrows. Only if they're manned
with archers they should shoot"; asked: the player's towers only, and the
archers only): Combat's tower loop passes a player Watchtower over before its
cooldown, so an empty one looses nothing at any level and its storeys add
health and sight alone; its panel says so ("No archers on it, so it shoots
nothing"), the placement ghost's ring is the reach a bow posted there would
have (`Lookout.postReach`: the farthest bow the player fields, else the base
archer, doubled), and the rival's towers and every War Camp fire by
themselves as before. The AI's reading of the player's towers (lanes,
landings, the engine road) is unchanged: a tower can be manned in a second.
**THE BOWS COME FROM DAY ONE, AND THE TOWER SAYS SO** (operator, build 152:
"make an archery range available at level 1 TC (instead of 2). Since towers
no longer shoot on their own, you need to be able to generate archers
faster. Make sure you update the tower notes / instructions… Update the
Tutorial and Guide, as this is now a key game play element"): the Archery
Range carries no `reqTC` (the gate was the player's alone — `canPlace` asks
it of 'P' only — so the rival's opening is untouched), and the Bowyer's
prebuilt range is no longer ahead of a gate, only built and paid for. The
tower tells the player what it needs at every moment it is looked at: the
placement chip on a valid spot ("🏹 Shoots only with archers on it",
`UI._placeDomSync`), the finish line (a `'note'`, "…it shoots only with
archers on it: select archers, then tap the tower") while no bow of the
player's stands on ANY tower, the upgrade line when the masons sent
its bows down ("Send archers back up", nothing sends them back by itself),
and the empty tower's panel naming the Archery Range. The journey raises the
range before the tower and teaches the tower MANNED (game 2's tower by the
bridge, manned by the range's first archer — **THE PROLOGUE**), and the
Guide's tower page is "Man your towers".
**A SOLDIER RISES A RANK** (`Units.rankLine` / `rankNext` / `rankCheck` /
`rankUp`, `UI.rankBtn` / `RANK_SVG`; tests/rank-up.mjs — operator, build
174: "allow the player to upgrade those units… pay a fee and upgrade to an
axe man… 50% of the build cost for the upgraded unit… a small button next
to the 'i' button… immediate… archers in the manned towers… greyed out
until the military building is at the correct level… if clicked, show a
message about the military building level required"). The ladders are the
three yards' own training lines in key order (`RANK_YARDS`: barracks,
range, stable — defender → axeman → elite, archer → longbow → marksman,
rider → horse archer → lancer), so a rank added to a yard's `train` joins
its line for free. The gate is the rank's own `reqLevel` on a FINISHED yard
of the player's; the price is half the rank's training bill, each good
rounded up, paid at once. The man keeps his id, place, orders, stance and
a tower post (`u.perch` — the platform is where the operator wants it
most), his health as a fraction of the new maximum, his origin-card stamps
(`Cards.onSpawn` run on a probe of the new kind), his sky-iron +1 and his
Veteran ×`u.vet`. Never the rival's, a ghost or a war-wolf, never past the
top of a line. THE BUTTON is two gold chevrons in the unit panel's header
beside the ℹ️ (`.abtn.prank`, where `pkill` sits for a villager — a soldier
has none), greyed (`.cant`, still clickable) while `rankCheck` says no, and
a greyed tap toasts its reason ("Axeman needs a Barracks at level 2", or
the price); its state rides in `panelSig` (`u.kind` and the check's code)
so it lights the moment the yard finishes.

**VETERANS OF THE FIELD** (`Units.isVeteran` / `veteranOk` / `makeVeteran` /
`unVeteran` / `clearVeteran` / `vetMult` / `nameOf`, `CFG.VETERAN`,
`UI.healSub` / `veteranLine` / `veteranNews`, `R.rankPip`; tests/veterans.mjs
— operator, build 209: "if any military unit gets into a fight or an
engagement and gets hurt and then they are either brought back to a war camp
or to the main town center and they get healed when they're done healing
they level up to a veteran… If they get upgraded to the next level… they
lose their veteran standing… the veteran level should always exist between
the two levels of units… so it doesn't like massively tipped the balance").
A soldier of the player's — a land fighter with a weapon and a heal price,
never a hull (they mend at a dock), a siege tower, a ghost, a war-wolf, a
villager or a sapper — hurt and healed by the panel's Heal where the land
mends (`Bld.healZoneFor`: the hall's ring or beside a War Camp) comes back a
VETERAN OF HIS RANK: `CFG.VETERAN` (0.15) more health and attack, an
engine's stone too (`Combat.bldAtkOf` asks `vetMult`), "Veteran Defender" on
his panel and in the chronicle (`nameOf`), and the Veterans card's gold pip
over his head. **STAMPED, NOT DERIVED**: the bonus goes onto `u.maxhp` and
`u.atk` like every stat, and what it added is kept (`u.vetOf` the kind he
earned it as, `u.vetHp` / `u.vetAtk`), so it rides the save and comes off
exactly. **A STANDING OF HIS RANK**: `isVeteran` asks `vetOf === kind`, and a
rank-up (`Units.rankUp`) or the card's promotion (`Deck.promote`) re-stamps
him as the new rank and clears it — he can earn it again there; the rank
button's title says so. **BETWEEN THE RANKS** (pinned on every ladder): 15%
sits under the next rank wherever the next rank is stronger (a Veteran
Defender strikes 9.2 to the Axeman's 11; the second ranks are sidegrades, so
a Defender already out-lasts an Axeman and the veteran's edge there is its
blow). **NEVER TWICE, NEVER BESIDE THE CARD'S**: the card's own veteran
(`u.vet`, ×1.25) REPLACES it (`Deck.veteran` calls `unVeteran` first), and a
card veteran earns none. **THE PLAYER'S ALONE**: the rival raises no ranks
and its own mending (`AI.mendTheHurt`) makes none. **THE PIP IS THE GAME'S
NOW** (`R.rankPip` / `R.headTop`, moved from js/deckfx-army.js, whose
`drawRank` / `headTop` are doors to them): the unit pass draws it over a
field veteran, and `Deck.drawUnit` paints a card unit's gold when it is
either kind of veteran. The Heal button's small line says "· Veteran" when
the heal will make one, the hint line says how it is earned, and the heal
that makes one says it once (`G.log` 'note', quiet in a journey world), a
float, the rank-up's sound and its gold pop. Perched bows draw no pip
(neither kind; `Lookout.draw` never did). The `window.Units` trap again: a
card file must ask `typeof Units`.

**THE TRAIN BUTTON SHOWS ITS WORK** (`UI.paintTraining` / `queueLine` /
`trainFlash`, `Bld.trainNow`; tests/train-progress.mjs — operator, build 201:
"when you click to build a villager it's not always obvious that something is
happening … on the button itself … we show the progress bar of someone being
created … carry that through to the military units … if somebody is queued …
say something like training in progress and have it be a gold color"): every
train button of a yard in hand (the hall, the yards, the dock, the sappers'
camp — one loop draws them) wears a gold rim (`.trn`) and its kind's count
(`.tq`) while any are queued, the queue's head a gold bar filling along its
foot (`.ttrack.on` / `.tbar`), and a tap that queued someone flashes it
(`.tgo`, still under reduced motion); the queue line reads "Queue: 0/N" grey
when empty and "Training Villager… 1/3" in gold (`.qon`) when not, "Training
paused (upgrading)" while the masons have the yard. The bar and the count are
laid OVER the button, so queueing moves nothing, and ONE painter
(`paintTraining`) runs at render and every refresh. The share done is read off
the entry's whole time (`T`, pushed by `Bld.train`); an entry without one (an
older save, a test's hand-laid queue) takes the yard's own time for its kind.
A picture only: no rule reads it.

**THE YARD SENDS ITS FIRST SOLDIER** (`Bld.giftFirst`, `CFG.BUILDINGS`
barracks/range `firstUnit`; tests/train-spawn.mjs §7 — operator, build 152:
"When a level 1 barracks or archery range is built, automatically provide
the player with 1 unit (either Defender or archer). This speeds up the
players ability to defend themselves"): a player's Barracks or Archery
Range SITE finishing (`Bld.finish`, level 1) puts one Defender or archer
on its doorstep through the room-checked `spawnSpot`, or in the reserve
(`b.hold`, `gift: true`) when hemmed in. Never from an upgrade, an instant
placement (a start package, an origin's prebuilt range — `place` with
`instant` never reaches `finish`) or the rival's yards. A GIFT, NOT
TRAINING: no price, no queue, never counted in `S.stats.trained` (the deeds
and the score count what the player ordered; `releaseTrained`'s `gift`
flag), and it may stand past the population cap as a card's soldier may.
The finish line says where he came from, as a `'note'` even on the open
view: a finish that HANDS the player something is news wherever it is.
**WATCHFIRES ON THE PLATFORM** (`Combat.perchMult` / `perchSees` /
`perchFire`): the card's 'towerRange' and 'towerAtk' land on the player's
bows up there — reach in `reachOf`, the blow in the strike (one expression,
×1 off the platform), the farther band only on ground the player sees, the
burning arrow only while the card runs. **HE SHOOTS ONLY WHAT IS SEEN**
(`Lookout.sightOf`, `Combat.reachOf` / `perchSees` / `perchSeesBld`;
tests/tower-garrison.mjs §4a — operator, build 151: "archers in the tower
can see beyond the lit area. Even with their extended view, they should
only be able to shoot visible enemies. Pull in their range so they can't
shoot enemies until they're within visible range"): a bow's doubled reach
ENDS at the radius the platform LIGHTS round him — his own doubled sight
(vision × `sightMult`, 6) or the tower's watch (its level's vision, the
Warden's bonus) where that is farther, through the same `G.sightIn` the
fog's two marks use, so an eclipse pulls both in. An archer (doubled 7)
reaches 6 on a wattle tower and 7 above it; a longbow or a marksman
(doubled 10) 6 / 7 / 8 by storey — a taller tower's wider watch is the one
thing besides its health a storey gives its bows. And every mark a player's
bow takes or keeps, a soldier or a building, must stand on ground the
player SEES (`G.visibleAt`), inside the reach as well as in the Watchfires'
farther band (×1.5 laid on the clamped reach). `Lookout.crewReach` and
`postReach` (the Watchfires orbit, the placement ghost's ring) are the
clamped reach. The rival mans no tower, so the fog gate asks the player's
bows alone. A test that drives combat must REDRAW the visibility map after
setting `G.freeVis` (`G.updateVisibility()`): newGame lays it first, and a
stale map hides the foe from the bows. **THE PLATFORM MAKES A BOW A BETTER ONE,
THE SAME ON EVERY TOWER** (`CFG.LOOKOUT.atk` / `hurt`, `Lookout.atkMult` /
`hurtMult` / `cover`, `Combat.covered`, `UI.atkShown` — operator, build 149:
"Tougher archers. Hit for more, take less damage. Two archers should be more
powerful than the tower by itself previously"; then build 150, on 149's
ladder by storey: "That's way too much of a damage boost. How about the
archers just do 50% more than what they do on the ground? No special damage
based on the archer type. Better archers on the ground mean better archers
in the tower, regardless of the towers level. The only benefit to higher
towers is that they're harder to knock down"; then build 151: "Bring damage
down to 25% above normal and defense to 25% above normal"; then build 162:
"reduce archers in the tower to their normal on the ground damage. They're
too strong right now" — his own blow, and still a quarter tougher: `hurt` is
1/1.25, a man who takes a quarter more punishment before he falls): up there
a bow strikes `atk` (1, the hook kept so the dial can come back) times his
own ground blow (`Units.effAtk`) — at units and at works,
folded into the strike's one expression beside the Watchfires — and takes
`hurt` (0.8) of every blow, asked where each blow that can reach him is
dealt (a bow's arrow, an engine's stone or bolt AS IT LANDS, a tower's
volley) and before its number is floated, so the number shown is the number
taken; `Units.damage` is untouched (a falling tower still kills). ONE
FIGURE for every kind of bow and every storey: an archer reads ATK 7 on a
wattle, a timber and a stone tower alike, a marksman 11, a longbow 6 — his
ground figure — and
the level-3 tower's SIGNAL FIRE (+2 to the soldiers round it, `effAtk`)
lifts the ground, never the bows on its own platform (`!u.perch`), or the
storey would add a blow. A storey adds health (and its own sight) alone.
Measured against a RIVAL tower, which still fires the old way: at their
ground blow two base archers (and two longbows) still out-shoot the wattle
storey over 30 s (3.04x), and no longer the timber or stone ones (0.93x /
0.66x) — the tower's
height buys them reach, sight and health, never a blow. The unit panel's ATK
and the tower's line ("they shoot all the tower sees and are 25% tougher" —
`Lookout.perkLine` names only what is more than 1) say so. Off the platform
both answer 1: the old
expressions, byte for byte. **AT HIS POST, NOT IN A PARTY** (`Lookout.onTower`
/ `sentUp`, `UI.sentUp` / `onTower` / `defendOffered` / `stopOffered` /
`shedClimbers` — operator, build 150: "Remove the defend button when
archers are on the tower since that's a given. When an archer goes up a
tower deselect them (after sending an archer up a tower I click something
else and then my archer comes down again, it's a bit annoying)… If you
select all soldiers in an area, archers in the towers shouldn't be
selectable. They should only be selectable when they're on the ground"):
the bows a tap sends up a tower LEAVE THE SELECTION the moment the order
lands (the dispatched-worker convention; whoever stays below — the tower
full, a blade of the same party — stays in hand, with no second select
chime); a bow on the platform or its stairs offers no Defend and no Stop
(unit and group panels and their `panelSig`); and a bow on a tower, on its
stairs or walking to man one is passed over by every AREA selection — a
double tap (and a double tap ON him is an ordinary tap), Group nearby
(`groupmatesNear` and its handler), a banner's recall (`selectArmy` takes
the ground's men and leaves him on the roster; an army all up the towers
selects nothing and says so). A tap on the man himself still selects him:
that is how he is told what to shoot.
**THE TOWER TAKES ITS LOOKOUT WITH IT** (`Lookout.towerFalls`,
from `Bld.damage`'s destroy branch before anything leaves the list, credited
to the striker's owner — `Bld.damage` takes `by` now): every bow on the
platform or the stairs dies; one killed on the platform, by the tower or by
an arrow, FALLS (`Lookout.startFall` from `Units.damage`: tumbling, gathering
speed, gone in dust at the tower's foot — render state only, never in S).
**THE BOWS STAND INSIDE THE PLATFORM** (`Lookout.draw` / `PLAT` /
`frontClip`, from the building pass right after the tower AND from
`R._redrawPic`, so a man behind the tower never lands over them — operator,
build 147, on build 146's half-men: "The archers have to fit inside the
tower… follow the physical constraints of the tower top… It also looks
unnatural having half their body cut off. Remember how we had villagers
looking more natural walking under the gate"). A man up there is drawn
WHOLE, his feet on the platform's floor behind the front rail, and the
parts of the tower that stand IN FRONT of him are cut out of him — the gate
passage's rule (`R.occludeByForts`): what hides him is the tower's own
pixels, never a ruler line. `PLAT` carries each drawn tower's platform IN
THE ART'S OWN PIXELS, measured off the six roofless PNGs: `front` (the row
each column's front begins, as runs — the rail or wattle, the front corner
posts, the free L1's ladder top, the L3 merlons and crenel sills; a column
not listed is front from its top), `man` (59 art px, feet to crown — see
**A MAN'S SIZE** below), `feet` (on the floor at the front rail — the rail
then comes to his knee), `slots` (two places, the first man up keeping
his: `u.perchSlot` — as far apart as his body at rest allows inside the
outer posts), `solo` and `art` (the picture's size:
art redrawn at another size stands down to `PROC`, a straight front, until
it is measured again). **HE STANDS ON HIS OWN FEET** (`Lookout.feetAt` /
`pic`, `heStandsOnHisOwnFeet`): the bow sheets do not centre their man in
his frame (facing south an archer stands 8 of 64 px left of its middle, a
longbow facing south-west 12 right), so a man drawn by his frame's middle
hopped about the platform as he turned and stood at a merlon beside his
crenel. His FEET go on his place — measured once per pose, the lowest
rows' ink over the pose's frames (the animation's own sway kept), cached on
the frames, the frame's middle for a picture that cannot be read — and the
draw and the fall both place him through `pic`. **A MAN'S SIZE, AND HIS
BODY INSIDE THE FENCE** (`andTheyStandAMansHeightBesideTheVillagers`,
`andStayInsideWhicheverWayTheyFace` — operator, build 148, on build 147's
men: "make them 40% bigger, but make sure the physics of them staying
inside the fence at the top of the tower remains… They just look so so
small relative to the villagers… It's okay if the archers are a little
squished next to each other, as long as their bodies stay inside the
fence"), and a tenth again at build 150 ("Can we boost archer sizes
another 10-20% in size, okay if no"), and again at build 162 ("they still
look a little tiny… redesign them slightly when they're in the tower to look
bigger, but still fit inside the fence? Overlapping is okay, or modifying
their design or look slightly is too"): `man` went 38 → 53 → 59 art px, then
76 on a free tower and 68 on a wall tower, so a bow stands about a villager's
height on a free tower and a fifth over it on a wall tower. **AT REST HE
KEEPS WATCH OUTWARD** (`Lookout.REST` / `restFace`, read by `R.sheetFrames`
for a perched man not drawing his bow): the left man faces south-west, the
right man south-east, a lone man south — whatever way he came up the stairs —
because a three-quarter view is narrower than a profile and two men turned
apart read as two at the overlap the build-162 size needs (they overlap now,
the operator's allowance). Drawing his bow he turns to his mark in any of the
eight facings, as before. A man's body at rest is wider than a rail section now,
so the places are FITTED to his body, not to the art's sections: the
widest pair where, at rest, in all eight facings and every frame, no part
of him (his bow aside) passes the platform's outer posts, and drawing his
bow his arm reaches over the side rail by at most a sixth of his height
(measured at build 162: 0.1 world px and 16% — the fight rule now sets the
places; `tools/lookout-fit.mjs` fits them with the contract's own strict
thresholds — run it with the sizes in `MEN` after any change of size or art). Two up there stand a little squeezed
together, side by side. The body is a frame's ink OPENED by two of its own
pixels — a shaft, a string or a bow drops out, an arm, a cloak, a head
stays — measured on every frame by the sweep and on the drawn picture by
`andTheyStandInsideThePlatform`, which swaps each frame of the pose for its
own opened ink and draws it through the real draw path, white then black (the
difference is the body's coverage at the screen's pixels), every frame of
every man in turn. It used to open the DRAWN picture: at its zoom a frame is
drawn up 1.8x with smoothing, which fused a marksman's bow and its string
into one band the opening kept (3.7px "past the rail" at rest), and it read
whichever frame the clock showed, so it failed only on some runs. Refit the
places by the same rule if the bow sheets are ever redrawn.
**THE TOWER IS DRAWN ONCE**: the men go on a scratch
layer at the world's device pixels (`_scr`), the tower's own picture is
drawn through `frontClip` with `destination-out` to cut its front out of
them, and the rest is laid over the tower — relaying the front instead
resampled a copy a hair differently and laid the tower's edges twice
(darker). A battered or burning tower cuts with its own picture, so a broken
rail shows the man behind it. A frame shrunk onto the platform is
resampled, never decimated (blitBld's rule). The selection ring rides the
rail in front of him, a man wide; his health bar sits over his head and over
the tower's own bar when both are up, and two hurt men's bars stand side by
side over the pair, each on its own man's side and as wide as a lone man's
(`andEachMansHealthStandsOverHim` — squeezed together, one laid over the
other read as one man's health). `Lookout.hit` and the arrows' origin
(`Lookout.aim`) are the middle of what shows over the rail; a fall starts
from where he stood, at the size he was drawn. **A TAP TELLS THEM WHAT TO
SHOOT** (already the game's, pinned in build 147): a bow tapped on the
platform is selected, and a foe tapped next — a soldier or a house — is
shot at from up there while it is in the doubled reach (an order past it
takes the stairs down and goes); two up there as a group, and any party on
the ground, the same. **A WALL BLOCKS SIGHT, BOTH WAYS**: no unit marks, keeps or
strikes another across a FINISHED wall section, a SEALED gate or a tower in
the line (`Combat.losGrid`: a bitmap rebuilt only when `Bld._blockGen` or the
map moves, the block grid forced current first); a site, a breach (a section
razed) or an open gate lets the eye through; a line between two diagonal
sections is closed. Every `nearestUnit` that marks a foe passes the seeker
(`from`) and `bestFoe` asks `sees`; the chase drops a mark the wall hides
(the player's explicit attack order walks round to the breach, and says so
if there is none). A bow on a tower sees and is seen over the wall
(`sees`: either end perched). The towers' own fire never asks, and buildings
are struck through it as ever — this is about who sees whom. A query with no
wall near its segment never walks (`_losBox`); A/B on a 120-unit fight split
by a breached wall: Combat.update ~0.05 ms a frame on both. The fog is
unchanged: a wall does not hide what the player's people would see.

**THE ROAD BUILDER** (`js/roads.js`, `CFG.ROADS`, `CFG.BUILDINGS.road`, tests/roads.mjs —
operator, 2026-11-03: "draw lines and create roads between buildings… real,
worn, embedded in the ground… Remove the previous feature… where roads are
created automatically… a villager builds them… less than the time for a
wall… Fairly cheap… a small speed boost for their soldiers and villagers…
steer towards using the roads… next to huts / houses… intersections… north
south and east west"). **LAID LIKE A WALL, LIVES LIKE GROUND**: Road (beside
House in `UI.MENU_KEYS`) arms the wall's own line drag (`UI.isLine` — every
wall-only branch of placement asks it now), so a drag lays orthogonal 1x1
SITES built by villagers through the ordinary build task, work order and
Cancel; the site that finishes LEAVES S.buildings (`Roads.finish`, the first
line of `Bld.finish`) and becomes `S.map.roads[idx]` (in every save,
`loadJSON` backfills `{}`), so a long road never puts hundreds of buildings
before the systems that count them. Spent ground under it (stumps, bare
soil, rubble, pebbles) is paved to GRASS and its regrowth clock dropped; a
building placed on a road takes the ground (`Roads.clearUnder` from
`Bld.place`); a road whose ground is dug or flooded is no road (`Roads.at`
asks the terrain). Passability is untouched. **THE PLAYER'S ROADS**: every
player land unit walks `CFG.ROADS.speed` (1.2) as fast on one
(`Units.followPath`) and prices a road step `prefer` (0.55) in its route
search (`Units.wearPrefer` → `Path.findWeighted`); the rival builds none and
gets neither, the worn-paths rule. **THE WORN PATHS STAND DOWN** while roads
are on (`G.noteWear`, `G.wearLevel`, `G.countWearRoads` answer nothing);
worn-paths.mjs and terrain-v4.mjs §3b pin them with the builder OFF. **THE
PICTURE**: drawn by `R.draw` before the footings and any building (a road
site is skipped in the building loop and drawn with the roads; a road site
is never a fog ghost), from a distance field to the road's skeleton (centre
to each joined side's middle, the neighbours' included, a disc rounding the
inside of every turn and junction) with noise in world coordinates — no seam,
no two tiles alike; sunk earth with a shadowed north-west bank and a lit
south-east lip, two wandering broken ruts, a grassy crown in places,
pebbles; tufts and weeds at its edges and the odd bush beside it (decor
owned by the tile of the nearest skeleton, never over water, a wood or a
building). Cached per tile at the half-pixel grid (decor cut to what it
holds), `CACHE_MAX` 360 tiles, generated under `BUDGET_MS` (4) a frame; a
site shows the road through the turf in three dithered stages with stakes.
**A JUNCTION KEEPS A CORNER** (`Roads.cornerOf`, tests/roads.mjs — operator,
build 159: "maybe consider a little bush at crossroads, or other little
elements that make the place feel more real and lived in"): a crossroads
grows a bush (flowers on it now and then) in one of the four angles between
its arms, a T a bush, a waymark cairn (not on the worn track) or a clump of
wildflowers — out past the road's edge (+4 px) on open grass, never on a
road, a building, water or the rim, the corner hashed off the tile. Along a
run, rarely (one in a few tiles), a candidate nothing else used turns into a
clump of wildflowers, two stones, a fence post with a twist of rope (a
fallen branch on the worn track) or, on the via, more stones. All decor,
cached and drawn as before.
**THREE ROADS, ONE PER STOREY OF THE HALL** (operator, 2026-11-04: "Make
the current road level 2, create a more rural road (more like a worn path),
and then a level 3 that's like a Roman road… upgrade when town center
upgrades (no cost), like villagers… a better icon"): `Roads.level()` is the
player's hall level, read live and part of every cached tile's key, so a new
storey repaints the roads a few tiles a frame and costs nothing. Level 1 is a
worn track (dusty, two bare tracks, the sward taking the edges back in a
dither and showing through in patches — those cells are left transparent so
the real ground shows), level 2 the packed-earth road above, level 3 a via
(polygonal slabs from a Voronoi of a jittered world lattice, mortared, two
cart ruts, dressed kerb blocks along both edges, a gravel shoulder, the odd
milestone). A picture only: speed and route price are the same at every
level. Junction rounding (`segsAround`'s disc) reaches only into the
quadrants between two joined arms, so a T keeps a straight side. The build
menu's card (`Roads.icon(lv)`, `Sprites.building.road[lv-1]`,
`UI.menuIconLevel`) is the painter's own road turning past a fingerpost (two
arms at level 2, a milestone on the via) at 1.3 world px a card pixel. Price:
10 wood + 5 stone a tile (operator). **The builder's panel** puts Build and
Cancel build on one row, half and half (`UI.cancelWorkButton(b)`); armed,
the confirm keeps its half (**TWO TO A ROW** below).
**THE ROAD GOES THROUGH THE GATE** (`Roads.gateRoads`, tests/roads.mjs —
operator, 2026-11-04, on grass in a gate's passage between two roads: "make
sure that the road goes through. Or just maybe make it a road regardless…
make sure the gate road matches the current player road level"): every
FINISHED gate of the player's is a road for the picture — down its passage
(`'ns'` for a gate in an east-west wall, `'ew'` in a north-south one, from
`R.gateVerticalAt`) and on a tile either side over open grass (its apron) —
at `Roads.level()`, the hall's, never the wall's tier. A gate joins only
along its passage, so a road beside the wall never turns into its flank;
its tiles are never left to the frame budget (`entry`'s `must`). A picture
only: nothing lands in `S.map.roads`, `Roads.at` answers no there, and the
speed and the route price are the gate's. The fort's road strip
(`R.drawGateRoads`) stands down under the player's gates while the builder
is on and stays the rival's and the builder-off stand-in (wall-lines.mjs
measures it with the builder off).
**NO SILL ACROSS THE GATEWAY** (`Assets._openPassage`, wall-lines.mjs
`noSillAcrossTheGateway` — operator, 2026-11-04: "remove the bottom frame of
the gateway… the villager goes under this… check the level 2 and 3 gates
too"): a man in a gate's passage has the gatehouse laid back over him
(`R.occludeByForts`), so anything across the passage's foot crossed his legs
— the level-1 face's strip of trodden earth (rows 109-113 of
`gate-l1.png`), and rubble on the battered faces at every tier. The face
frame and its `d1`/`d2` are cut open from `FORT_DOOR.y1` to the frame's foot
at load (the PNGs are untouched); the stages keep theirs.
**A ROAD IS WORTH BUILDING TO** (`Bld.roadBoost` / `roadMult` / `roadPop` /
`roadLine` / `roadSparkle`, `CFG.ROADS.boost` / `boosts` / `room`,
tests/roads.mjs §10 — operator, build 153: "so that roads have value. Any
building that touches a road gets a 10% boost. You'll have to audit and decide
for each building… Shouldn't stack for bonded farms and houses… If the road
disappears the bonus should disappear too"). A FINISHED building of the
PLAYER's whose footprint shares an EDGE with a road (`Roads.at` — a corner is
no door, the homestead's broadside rule; a gate's own passage road is a
picture and counts for nothing) works `boost` (1.1) better, and
`CFG.ROADS.boosts` is the whole audit, one kind a key: **yield** — farm,
lodge, lumber camp, quarry, gold mine — a tenth more in `Bld.dailyProduction`,
`UI.incomePerDay` AND the work line (`Units.workReport`, which now carries the
homestead's share too: the three are one expression); **pace** — the hall
(its villagers, a refinement), barracks, range, stable, siege workshop,
sappers' camp, dock — the training queue ticks 1.1× in `Bld.update`;
**trade** — the post's caravan ticks 1.1×, and its panel counts the days at
that pace (the countdown, "Nd each way", "back in Nd"); **guard** — wall,
gate, tower, War Camp (a refinement: the forward base "falls easily") — takes
1/1.1 of every blow, divided in `Bld.damage` before the one subtraction, so
the number floated is the number taken; **room** — a house holds `room` (1)
more in `Bld.popCap` (a tenth of four is not a person; at the third storey
it is exactly a tenth). Left out on purpose: the road itself, the Wonder
(finishing it ends the run) and a barbarian camp. **NOT TWICE**: a bonded
farm keeps its homestead's share and a bonded house its homestead's
villager, and the road adds nothing (`roadBoost` answers null for them); the
bond broken, the road takes over at the same tenth, with no twinkle.
**DERIVED, NEVER STORED**: asked of the board every time (the homestead's
rule), so a building raised on the road (`Roads.clearUnder`), a dug or
flooded road tile or the switch off (`CFG.ROADS.ON`) takes the bonus with it
on the frame it goes, and the save carries nothing new. **THE PLAYER'S
ALONE** (the rival builds no roads): a road laid up to a rival wall never
strengthens it. **SAID IN GOLD**: `UI.panelSub` adds `✦ Road +10% wood` /
`Road: trains 10% faster` / `Road: caravans 10% faster` / `Road: 10%
stronger` / `Road +1 villager` (`Bld.roadWords`, shared with the placement
chip's promise, `UI.placeWouldRoad` — after the homestead's and the
tower's), the station's rate shown boosted, and the kind rides in `panelSig`
so the line comes and goes without a tap. **ONE SMALL TWINKLE** (operator:
"nothing big and flashy"): edge-triggered with nothing remembered — a road
FINISHING (`Roads.finish` → `Bld.roadArrived`) twinkles every building for
which that tile is its only road, a building FINISHING beside one
(`Bld.finish`) twinkles itself; three hair-thin gold glints and a mote or two
at the join (`R.startRoadSpark` / `drawRoadSparks`, `R.ROAD_SPARK`: 1.1 s,
smooth at the device's resolution, clipped to the board, capped, render
state only). The road's build card and the Guide's "Raise your village" say
it.
Off (`CFG.ROADS.ON` false): no button, no road drawn or walked, the worn
paths return.

**THE BUILDER QUEUE** (`Bld.needsBuilder` / `queued` / `enqueue` / `dequeue` /
`serveQueue` / `tickQueue`, `S.buildQueue`, `UI.waitWord`; tests/build-queue.mjs
— operator, build 240: "When there are no free villagers and you click Send
Builder, create a que and then when a villager is done with construction they
check to see if there are any other buildings in the que… If a villager is
gathering a resource they don't check the que… a visual indicator… on the
button… a little audio ding or notification when the Que has been cleared").
With no idle villager (`Units.nearestIdleVillager`), a player's Send builder
or Repair puts the works at the end of `S.buildQueue` (ids, every save,
`loadJSON` backfills `[]`) instead of refusing; the button then stays lit
(`.sel`, "⏳ Builder queued" / "Repair queued", "the next free builder
comes") and the panel line reads "queued for a builder"; a tap on it sends a
hand that has come free, else takes the works out of line (a 'note' each
way; the bit rides `panelSig`). ONLY A HAND THAT FINISHES SERVES IT: the
build branch of `Units.update` calls `Bld.serveQueue(u)` where a builder's
task ends — a site raised, an upgrade finished, a repair done, works gone or
finished by another — and it takes the FIRST queued works with nobody on
them (FIFO); a gatherer, a station's crew sent back to their post
(`resumeCrew`) and the rival never do. A site builder serves the queue BEFORE
the old walk to a nearby unmanned site — except on a wall, gate or road,
whose builder walks its line first (tests/work-order.mjs). An entry stays
until its work is done (a builder pulled off puts it back in line by
itself); `tickQueue` (top of `Bld.update`) drops finished or razed works,
and a queue emptied by FINISHED work says so once (`G.log` 'note') with
`Sound.play('ding')` (a bell struck twice, js/audio.js); emptied by hand or
by a raze it says nothing. Ordering works (placing a site, ordering an
upgrade) is unchanged: they still name a builder or ask for one.

**THE ORDER'S BUTTON IS ITS CALL-OFF** (`UI.worksButton` / `cancelWorkButton`,
`Bld.cancelWallUpgrade` / `wallUpRefund`, `Bld.cancelBridgeUpgrade` /
`bridgeUpRefund`; tests/build-cancel.mjs §7 — operator, 2026-11-04: "These
don't need to be two separate buttons. After level upgrade that button
becomes cancel… Roll that out to all buildings for all upgrades, and
builds"). Works in flight are ONE button in the slot the order came from: a
building's Upgrade (the hall's half slot beside Train Villager included), a
station's upgrade on its worker's panel, Upgrade all walls, Reinforce on a
bridge; a site's sits at the head of its panel. It reads "🛑 Cancel Lv N" (or
Cancel build), the days left, and a thin gold bar of the work done for an
upgrade (a site keeps no total), ticked in place by `refreshPanel` (`.cwLeft` /
`.cwBar`, the button's `data-bid`); the two-tap confirm is unchanged and,
armed ("⚠️ Confirm cancel", what comes back), keeps its half slot. A Send
builder shares the row; a
station offers no Station worker while its crew is on the scaffold. The wall
works and a span's reinforcing can now be called off like any upgrade:
everything paid comes back (`tc.wallUpPaid`, or the tier's list price for an
older save; the span's level price), the level stays, the sapper drops the
job by itself.

**TWO TO A ROW, NEVER A LONG BUTTON** (index.html `#panel .pactions`,
tests/build-cancel.mjs §8 — operator, 2026-11-04, on a Barracks Lv 2 panel:
"we never want full length buttons. Let's keep upgrade top left button,
first defender to the right on the same row, and then the other two soldier
buttons on the row below that… two buttons per row, ideally not one long
button, unless there is only 1 button… as tight as possible"). Every panel
action is HALF a row on a phone (`flex: 0 1 calc(50% - 3px)` — no grow, so an
odd one left over stays half, never stretched), and only a panel with ONE
action lets it fill the row (`.pactions:not(:has(> .abtn ~ .abtn))`; on a
desktop it keeps its quarter). No action wears `.wide` any more — Upgrade,
the gate levers, Upgrade all walls, Build Gate, Reinforce, a station's
upgrade on its hand's panel, Remove Army, the works call-off armed or not —
and the trading post's odd-option spacer is gone. `.wide` is the armed red
plank's alone (`UI.killPlank`, the operator's own design). The yard's tool
row (`.ptools`: the queue, rally, call idle) is laid AFTER every action, so
the hall's Back to work and wall works pair up with the rest. The Barracks
reads Upgrade | Defender, then Axeman | Champion. A full-row `.psub` hint
still breaks a row where it stands; put a new one before or after the
buttons, never between two that would pair.

**THE GROUND UNDER A BUILDING** (`js/footing.js`, `CFG.FOOTING`, tests/footing.mjs —
operator, 2026-11-03, on the V5 land: the buildings "really stand out… a
sticker on top of it"; of six mockups drawn in the real game the pick was a
cast shadow under every building, a trodden yard round the workplaces and a
hedge round the homes and towers). `Footing.look(b)` is the one answer:
`yard` (the hall and every workplace), `hedge` (houses, a free-standing
tower), `shadow` (everything else), `none` (walls, gates, the dock, a farm —
flat ground with a rim of its own, build 255 —, a tower
`R.towerLinkMask` bonds into a line, a site, an upgrade). Each building is
MEASURED off its own sprite (`R.wornSprite`, read through a canvas — a page
from disk taints the PNG and stands a block in for it) on the V4/V5 ground's
half-pixel grid into three canvases cut to what they hold: `ground` (earth,
shadow) laid by `R.draw` right after the gate roads, before ANY building;
`back` and `front` around its own sprite (a bush it stands before, grass in
front of its foot), and laid again by `R._redrawPic` so a unit or a mountain
strip behind it never lands in front of its hedge. **A PICTURE, NEVER A RULE**:
no S write, no RNG (every choice hashes the id and the world position), no
tile, path or hit-test; the ground layer lies only on grass, stumps,
picked-bare soil or a building's own plot, never water or the black; the
hedge keeps the door clear; petals are cream and lilac, never the resource
colours. **NO TWO NEIGHBOURS ALIKE** (`Footing.variant` / `HOME` / `PAL`,
tests/footing.mjs's last block — operator, build 159: "for something like a
house, you might create a lot, and then the copied bushes don't look as
good… 2-3 options for the bigger buildings… 5+ for the houses… what might
the villagers have left in their front yard?"): a house wears one of seven
YARDS (`HOME`: a woodpile with the axe in the chopping block, a herb bed and
a pail, the washing on a line with a basket, a log bench and a pail, a hand
cart, clay jars and a basket, or `wild`, let grow) beside its door on one
side, the prop taking that side's corner bush, and one of three hedge
LAYOUTS (a corner clump, one tall shrub, a low run); a workplace one of
three yards (bare, barrels and crates, a log pile or a stone heap with the
far corner let grow — the door lobe wanders with it); everything else (the
wonder; never a raider camp, which has its own dress) one of three
shadows (bare, tufts and a flower, a bush and stones). The pick is a
LATTICE off the building's place, never its id or an RNG — `(2x + 3y + r)`
mod 7 for the yard, `(x + 2y + r)` mod 3 for the layout, `r` hashed per
16x16 region — so a row of houses wears every yard before one repeats and
side-by-side twins never happen (pinned), and a load wears the same yard.
Props are drawn in the footing's own cells from wood, heartwood, wicker,
clay, iron and linen ramps (no gold, fire or berry), each on open ground
(`free`: the ok mask and off the sprite), with a soft shadow, laid FRONT or
BACK by `layerFor` like the hedge. **PACED**: measurements wait in a queue drained under `BUDGET_MS`
(3) a frame, at least one a frame; a building keeps its footing until its
kind, level, place, sprite (a burn phase) or the ground round it changes,
and a stale one draws until its replacement is ready. Off (`CFG.FOOTING.ON`
false, or `?footing=0` for the page) nothing is measured, cached or drawn.

**SPECIAL EVENTS** (`tests/specials.mjs`, `CFG.SPECIALS` / `KRAKEN` /
`PLAGUE`, all of the roll and the triggers in game.js): the audit measured
two thirds of runs rolling nothing, the dragon and the kraken each armed in
4–14% of games, the kraken's one visit spent on a RIVAL boat off-screen half
the time, and the Buried Cache firing in 0 of 24 force-armed games. Five
rules now. **ONE WEIGHTED DRAW** (`G.pickSpecial`): `chance` 0.45, each pool
entry carries a weight `w` — the dragon and the kraken 3, everything else 1 —
and the old pos/neg bag split (`posWeight`) is GONE, because inside a bag the
weights barely moved the spectacles (a weighted neg bag put the dragon at
6.75%, the same as before). **THE ROLL DRAWS THREE NUMBERS WHATEVER IT
ROLLS** (u0 chance, u1 pick, u2 the kraken's delay): the old roll drew one
for "nothing" and three for "something", so the cards and the start package
re-dealt by outcome — the thing `G.rollWonder`'s comment warns against. The
contract runs each seed at chance 0 and 1 and demands the same `S.rngState`.
**NO DEAD ROLLS** (`G.specialElig`): an entry's `elig` names a test of
GENERATION FACTS (terrain and the halls as founded — no G.rand, no play
state), and an event the map can never stage is never rolled; today only the
kraken has one (`openWater`: open water within `KRAKEN.near` of the hall with
a shore the village can reach). **THE KRAKEN IS THE PLAYER'S**: its clock
starts at the player's first HULL on OPEN water (`G.openWaterAt` — a body
reaching the edge, or `bodyMin` 60+ tiles: a great lake hides it, a pond never
does) and it comes `delay` days (10–22, rolled by u2) later. **IT TAKES EVERY
SHIP IN ITS REACH** (`G.krakenRise` / `krakenBodyAt` / `krakenTake`, build 248
— operator: "the last time I saw it was between three of my ships it surfaced
and went back under and either only destroyed one ship or no ships. It should
destroy any ship in the vicinity… Target all ships in the vicinity equally"):
it rises where the player's hulls on open water are thickest (the hull with
the most hulls of any owner about it, the lowest id on a tie), its body comes
up in the most open water within 3 tiles of it that keeps the most hulls in
`reach` (4.5 tiles of its middle — `G.krakenBodyAt`, the sim's own answer,
which `R.krakenBodyAt` asks), every hull in that reach, ANY owner's, is HELD
(`ev.held`: no order sails one out) and all of them go down on the strike's
slam (`ev.took`); no fleet drives it off (the old `fleetR` answer is gone),
and the village that lives through it scores the tale (`krakenSlain`,
"Lived through the kraken", 500). Its beats are `CFG.KRAKEN`'s, sim time:
`rise` 1.6, `strike` 1.5 (the slam at `slam` 0.65), `thrash` 1.6, `sink` 1.6;
an older save's act (no `bx`) carries on as the whole beast. The spot and its
reach are a vision source while the act plays; one toast names the player's
losses, each hull's own "was killed" line suppressed (`u.krakenTaken`).
**AND IT IS FORETOLD** (`G.krakenOmen` / `krakenLoreDay`, `S.kraken.lore` /
`omens` / `omen`, in every save, `loadJSON` backfills — "add 2-3 hints that a
kraken is in the water… keep the player on edge"): a rumour on a day hashed
off the seed (`loreDay` 6–16), then an omen at each share of the delay
(`omenAt` 0.3 / 0.6 / 0.85): a SHADOW wider than any boat passes slowly under
the open water by their hulls (the beast's own silhouette, soft, turned along
its way), RINGS on still water and the tip of an ARM breaking the surface by a
boat, then a fishing boat LOST without a trace (the farthest out, while the
player has another) or one that cuts its nets and FLEES home to its dock. Each
is a line in the chronicle whatever the camera sees, and drawn on the water
under the boats (`R.drawKrakenOmen`, from `R.draw` right after the wakes); an
omen's day past the rise day is told only if still OWED, and it never rises
before `omens` (2) have been shown. No omen and no rise draws the run's RNG
(every pick is a hash of the seed).
`G._waterBodies` labels every body once per day AND per map — the old edge
cache keyed on the day alone, and every world starts on day 1. **THE HELP
LANDS WHERE A HAND CAN WALK**: the sons' border stretch and the cache's bury
spot are both filtered through `Path.reachFrom(Units.homeSteps('P'))` (the
whole doorstep ring), the sons fall back to the farthest reachable ground away
from the foe when no border joins home, and their spawn jitter stays inside
the tile (it reached 1.1 tiles south, onto the shore it was meant to avoid).
The cache asks for ONE empty basket (food ≤ 60 OR wood ≤ 50) on top of
`positiveGate` — demanding both at one pulse is why it never fired. The
plague's earliest day is `PLAGUE.from` + a SEED-HASHED 0..40 (`G.plagueFrom`),
since nearly every day-25 town met its crowding gate. **EVERY EVENT SCORES AND
REPORTS**: `sonsAnswered` / `cacheDug` / `winterEndured` / `plagueEndured`
join `krakenSlain` / `dragonSeen` (stat, `CFG.SCORE` constant, `Score.compute`
line, newGame init, loadJSON backfill — HANDOFF's rule), and `G.runReport`'s
props carry `special` / `special_fired` / `special_day` (`S.specialDay`,
stamped by `G.specialFired()` on every event's firing). The daily beats live
in `G.specialsDaily()`. A pre-change save keeps its event: the kraken's
per-tribe absolute days become a fresh launch clock, the plague takes the old
day 25, `specialDay` reads unknown.
**THE SWALLOWED SUN** (`eclipse`, all modes, `CFG.ECLIPSE`, specials.mjs §3b):
its day is hashed off the SEED STRING into dayMin..dayMax and moved onto a
BRIGHT day (never the 12-day cycle's dusk window — an eclipse at dusk reads as
the dusk). A real-time act (`G.eclipseTick`: dim 6s / dark 20s / back 6s), and
`G.eclipseDark()` (0..1) is the ONE read the tint, the vision and the waves
share. In the dark both tribes see half as far (`G.sightIn`, floored: 3 → 1,
6 → 3 — the hall and level-3 towers keep their sight, in `updateVisibility`
and the rival's own vision alike), no war band musters (`Combat.maybeWave`),
and idle predators drop their town-shyness and wander close — they still only
hunt by their ordinary aggro, so it is a scare, and a fight only where it
always would have been. It is FORETOLD three days ahead (a `note` toast) by
the Star Circle, a finished level-3 Watchtower or the Seer — for the rival
by its own level-3 tower — and a tribe it catches unwarned downs tools for
that day (`cut`, read in `Bld.dailyProduction` × `workMult`). Scores
`eclipseEndured`.
**THE MOON'S SHADOW, NOT A FADE** (operator, on the retro gate: "indicate
that it's an eclipse and show the darkness rolling in with an edge that is
semi-circular… the stars should not show in the black edges of the map. The
enemy should pause as well"; pinned in specials.mjs §3b): `R.drawEclipse`
sweeps the moon's own disc west to east across the SCREEN — its curved
leading limb rolls the dark in over `dimS`, the view sits inside it through
`darkS` (drifting, never still), its trailing limb lets the light back over
`backS` — with two penumbra steps ahead of the umbra (`R.ECL.bands`), cut
row by row at a quarter resolution and blown up nearest-neighbour so the
limb is a hard pixel curve, never a soft vector arc. `R.drawEclipseSky`
puts a pixel sun under the top bar that the moon BITES (the moon is drawn
only where it covers the sun — against a day sky it is invisible), then the
corona and its ragged streamers at totality, the diamond ring at second and
third contact, and "THE SUN IS SWALLOWED" as the dark closes.
`R.drawEclipseStars` lights stars only under the umbra and only over the
board (`R.onBoardPx` — the contract counts zero in the off-map black, and a
control run with the board check stood down counts them, so the probe can
see a leak). **AND THE PEOPLE STOP AND STARE** (`G.eclipseAwe`): through
the whole act every unit of a tribe the sky caught unwarned (`cut[owner]`)
— the rival's as well as the player's — stands where it is in its idle pose:
`Units.update` skips it and `R.unitPose` holds it idle. A fight breaks the
stare (a unit holding a mark — `Combat.acquire` still hands one to a unit
the wilds come for), so does the PLAYER'S OWN HAND (a unit the player
selects is theirs to command for the rest of the act — `G._eclFree`, a
WeakSet, never in a save), and so does a warning (a foretold tribe works
on). The WILD stops too, and so do the war bands — the "enemy still
walking" in the first cut's video was the deer: herds stand, an idle wolf
holds its ground, a band on the march waits. `G.eclipseDark()` is still
the one read the vision and the war bands share; the sweep is what the
player sees of it.
**THE DRY SUMMER** (`wildfire`, all modes, `CFG.WILDFIRE`, specials.mjs §3c):
eligible only on a world with a GREAT WOOD (`elig: 'woodStand'` →
`G.fireSite`, a generation fact: the biggest forest region of `standMin`+
tiles, lit at its tree farthest from any building and at least `clearB`
from all of them). The day and the wind are hashed off the seed string;
a two-day dry warning, then a lightning bolt, and the fire WALKS the wood —
`spreadS` per step, downwind first, on `G.rand` so a seed burns the same
way twice — capped per mode (`cap`) and put out by the rain after `rainS`.
It burns a building only where the wood touches one (`bldDps`, never
a wall, gate or tower, never on Calm), and **it blames nobody**: damage
cause `'fire'` skips the attack alarm, `breachedP`, razed credit, the
work-lost ledger and the chief's `noteLoss` — a summer is not a raid.
Scores `wildfireEndured`.
**A WOOD BURNS AS ITSELF** (operator ruling on the retro gate: "take the
existing trees and forest tiles and create burning versions of each of
those, just like a house burning down" — a dense wood swapped for one
stock burning tree is the failure named). Every piece of the forest
catalog has its own art in `assets/fx/`: `burn-{piece}` (THAT tree ablaze —
its silhouette, its foot row, an 8-frame loop, 2:1) and `char-{piece}` (the
snag it leaves, [cold, hot], pre-halved to the world's density by a 2x2
max-pool so one-pixel branches survive — nothing reads pixels at runtime, so
file:// draws what the site draws). They were made from the pieces
themselves (PixelLab edits of the 2x tree, the burn loop animated from the
edit with its last frame pinned to its first); the edit's dark blots read
as a pumpkin face and were filled from the fire round them. A burning tile
LEAVES THE BAKE (`R.burningAt`; a rare tile's canvas leaves with it) and
`R.drawBurningWood` draws its trees in the stand's own layout, mirrored as
the pieces are: living → catching (the burning self through a stepped disc
growing from the windward shoulder) → blaze → dying (the fire drawn up out
of the crown row by row over the hot snag). NO ALPHA CROSSFADES — two
half-transparent trees read as a ghost — and NO LIGHT POOLED ON THE GROUND:
any warm glow added over the meadow reads as sand. **The layout never
moves**: burning and burnt tiles both lay out against `R._fireTerr` (the
terrain with burnt tiles read as wood), so a tree stays put when its tile
leaves the bake, when the tile next door burns out, and when the dying tree
hands over to the baked snag.
**THE BURNT WOOD** (`S.map.burnt`, idx → day, in every save; `R.burntGround`):
a burnt tile is `T.RUIN` — walkable, nobody's worked ground, NEVER stumps —
on its OWN clock back to GRASS (`ashDays`), never back to forest.
A share of its trees stand as snags in exactly the places they grew
(`R.snagAt`/`snagTrees`, baked with the forest stamps, so they overhang and
occlude like crowns), each kept by its own hash, the bigger the likelier —
`R.SNAG_KEEP` (0.34) of the grown trees, twice that of the elders, half of
the young — and the rest crumble into the fire as they die. The tall wood
(build 249) holds two or three tall trees a tile, and the old rule (the
stand's tallest always, a snag on every burnt tile) stood a thicket of black
trunks there: a burnt tile may be left bare ash now, about a quarter to a
third of the wood standing (specials.mjs holds the share to 0.18-0.45). Smouldering (`smoulderDays`, `'hot'`):
embers on the snags and coals in the char, thin wisps (`R.drawSmoulder`),
and it refuses building (`Bld.ashAt`, code `ash`). Then cold; the snags
topple into the ash at `R.snagEnd` (`snagDays` ±2 by the tile hash, the
tree-fall played in sight); the char greys to ash at `charDays` and the
grass comes back through it. **No lumber camp, ever** — `Bld.stationGround`
says so in its own words. Pinned three ways: specials.mjs §3c
(`aBurntWoodIsAshNotStumps`, `andItsTreesStandWhereTheyGrew`) and
land.mjs's `theBurntWoodRepaintsAsItRebakes` (cache == rebake, mid-fire,
after it and at every stage turn).
The strike is drawn by `R._drawStrike` (screen-space pixel strokes from the
top of the screen: leader, return stroke, two re-strikes, flash, shake,
thunder); smoke is the shared `smoke` puff strip (`R._drawPuffs`, never a
square), rain by `R.drawWildfire`.
**ANIMAL STRIFE** (`strife`, all modes, `CFG.STRIFE`, specials.mjs §3d —
the operator's replacement for the Great Migration, which "doesn't really
land": a herd walking edge to edge was a spectacle with nothing at stake).
Eligible only where the WILD has open ground (`elig: 'wildGround'` →
`G.strifeSite`: every tile of a 5×5 passable to a beast, `clearHall` (10)+
from both halls, off a war band's yard, a seed-hashed pick among those —
generation facts at the roll, the towns as grown on the day). The day is
hashed off the seed string; a howling note a day ahead names the quarter
(`G.compassFrom`). On the day a BOUT is drawn on `G.rand`, by weight:
two wolf packs (2–3 a side), a bear against 4–5 wolves, two boars against
3–4 wolves, two bears, a bear against three boars. The sides are set down
facing each other, marked `u.strife` 1/2 (in the save), and
`Combat.hostileUnits` makes them enemies — the one case besides predator
and prey where the wild fights the wild, and this time BOTH ways. **It is
fought, not resolved**: `Combat.strifeStep` drives every blow (a strife
fighter never takes `Combat.acquire`'s marks; `G.strifeTick` re-marks a
freed jaw) and EVERY BLOW IS WOUND UP — the strike sheet restarts
`STRIFE_LEAD` seconds before the cooldown lands, so a swipe comes down on
the wolf it hits rather than in the air beside it — at `tempo` 1.6× a
raid's cadence, slow enough to watch. Wolves CIRCLE their quarry between
bites (each its own side and radius) and hop back out after one; a boar
drops its head and CHARGES a straight line at `chargeSpeed`× from
`chargeMin`..`chargeMax` tiles and throws what it hits; a bear's swipe
throws (`knock`) and its sweep catches a second (`cleave`). Wolves bite
harder with packmates on the same quarry (`pack`, capped `packMax`), and
no two beasts are the same beast (`vigour` ±20% hp, a random first
cooldown) — without those the bear and the boars won EVERY bout and a
mirror bout was a coin with two heads. **Balance is measured** (12 bouts
each): bear vs wolves ≈ 2:1, boars vs wolves ≈ even, bear vs boars ≈
even, and the contract demands every pairing go both ways at least twice.
`u.strifePose` tells `R.unitPose` what the body is doing (`walk`, `charge`,
`fight` while a strike winds up, `idle` while it recovers) because this
steering moves units off-path, which `Units.moving` cannot see; a missing
`charge` sheet falls back to the walk. **Two packs wear two coats**: the
second pack is `u.coat = 'pale'`, drawn from `R.paleWolfKey()` — the
wolf's own frames lifted to silver-cream, outline kept dark, cached under
`Assets.unitArt['wolf-pale']` — so the eye can follow the fight. The site
is a vision source while it rages (`watchR`, heard across the valley),
`seenS` seconds of it in sight scores `strifeSeen` (`SCORE.strife` 150),
the corpses it leaves are ordinary kills (killing ground for a lodge), and
`maxS` breaks off a stalemate: the survivors go loose, bloodied and
dangerous, to anyone who stumbles in. A save that still owed the migration
its day owes the strife that day (`loadJSON`), one caught mid-crossing lets
its beasts go loose, and an old run's `migrationTaken` still scores.
**A frame bigger than its kind's is a bigger picture, not a bigger
animal** (`R.frameBox` / `frameTop`): a strike strip may ship square frames
larger than the walk's (a bear reared to its full height) at the same 2:1
density; it draws in a box grown by the frame's own ratio, bottom-aligned on
the same feet, and `R.unitHit` maps the finger through that same box. The
strips are BUILT that way (ART_PLAN): the walk window bottom-centred in the
bigger frame, every extra row above it, a sub-ground pixel cropped at the
ground line. `tests/animal-art.mjs` holds the grid (`theShippedFramesSit…`
admits a strike window wider than 2× the box only on a 2:1 walk, margins in
whole world px) and the feet (`aStrikeStandsOnItsWalksFeet`: frame 0's
lowest row and mass centre within 1.5 world px of the walk's, through the
real draw math).
**THE WILD FIGHTS IN ITS OWN ART**: the wolf's lunging bite
(`unit-wolf-{dir}-fight`) and the boar's head-down charge
(`unit-boar-{dir}-charge`), all eight directions, 96px frames over the 64px
walk; and **the bear stands up to fight** (`unit-bear-{dir}-fight`, 160px
over its 96px walk — `theBearRearsUpToFight`): it rears onto its hind legs,
swipes, and drops back to all fours, the operator's ask. Its old fight
sheet stayed on all fours only because a standing bear did not fit the 96px
window; the oversize strike window is what made room (how the art was
made: ART_PLAN, "…AND THEN THE WINDOW GREW"). A boar's close blow with no
strike sheet of its own borrows the charge (`R.sheetFrames`: fight → charge
→ walk). Three lessons from making them:
**animate the SHIPPED character** — the first charge came from the boar's
54px re-reference, a size smaller than the shipped walk (which is pixel for
pixel "Clanfire Boar Red", 60px), so the beast shrank as it charged;
**register on the hooves, not the body** (`fightstrip.cjs`'s `feet`); and
**a re-roll starts from the shipped frame** (`custom_start_frame` = the
walk's own frame 0) — the wolf's nw bite came back from a straight-rear
start and snapped 45° on every lunge until it was re-rolled that way.
**The strike keeps its own tempo in a wild fight** (`Sprites.animFpsStrike`,
read by `R.unitSprite` for a `u.strife` unit only): strifeStep winds the
strip up from frame 0 `STRIFE_LEAD` seconds before the blow and the pose
ends with it, so the frame on screen at the blow is floor(lead × tempo) — at
the wolf's walk rate (8) that was frame 2 of 9, a wolf still crouching when
its bite drew blood; at 16 it is frame 4, the jaws closing
(`theBiteLandsLateInTheLunge`). Ordinary fights keep the kind's own rate:
nothing there winds a blow up from frame 0 — except where the strip IS one
whole blow (`Sprites.animFpsFight`: the bear's nine-frame rear-up played at
its walk-set ~13fps reared and slammed every 0.7s; at 8 it is one blow a
second).
**STARFALL** (`starfall`, all modes, `CFG.STARFALL`, specials.mjs §3e): a
RACE, contested by construction (`G.starfallSite`): open 2x2 grass `minHall`
(12)+ from both halls, walkable from both doorsteps with WALKING distances
(`G._walkFrom`) within `fair` (20%) of each other, never in a war band's yard
(`chaseR + 2` of any camp), never in a mountain's shadow; a seed-hashed pick
among those. Its night is hashed off the seed string onto the cycle's dark
(`(day-1) % 12 >= 10`; Calm 80..220, else 60..160), a comet hangs in the sky
(screen space) the night before, and it falls once the dark is deep
(`dayT ≥ 0.45`). The crater is two `T.GOLDORE` seams on a diagonal and two
scorched `T.RUIN` cells that heal. BOTH tribes see it fall — the player's
map is revealed there, the chief's `ai.seen` written (made if absent) — and
the rival sends its nearest villager after `aiDelayS`. The first VILLAGER at
the crater brings home `gold` (60) and arms the next `iron` (6) soldiers its
tribe raises with sky-iron (+1 atk, stamped once in `Units.spawn` via
`G.skyIron` — never naval); the seams stay for anyone to claim as mines.
Drawn by `R.drawStarfall` over the night tint (the comet and the card's
star share ONE smooth tapered trail, `R._starTrail`, into a white-hot head;
the impact ring and embers are smooth light — **EFFECTS ARE DRAWN AT THE
DEVICE'S OWN RESOLUTION** below); scores `starfallClaimed` (300).

**THE CARD SYSTEM** (`tests/deck-core.mjs`, `deck-fx.mjs`, `deck-ui.mjs`,
`deck-screens.mjs`, a contract per effect group — `deck-town`, `deck-army`,
`deck-growth`, `deck-rival` — `deck-sync.mjs` for the cloud and
`beasts.mjs`; the global is `Deck`, because `Cards` is the origin draft): a
WIN always earns a card and a DEFEAT earns one when the player fought it
(**A WIN ALWAYS EARNS** below); a card is kept until it is played and then
gone for good. The files — `js/deck.js` (what a card IS: the catalog, the
drops, the earn rule, the collection, the one door, and `Deck.sync` at its
foot), `js/deckfx.js` (the engine under every card — `Deck.mult`, the strike
slot, the blast, `Deck.summon` — and the first cards built on it), the four
effect groups `js/deckfx-town.js`, `deckfx-army.js`, `deckfx-growth.js` and
`deckfx-rival.js` (a paragraph each below), `js/deckui.js` (the deck in a
run: the HUD button, the sheet, the aim, the play, the timer chips),
`js/deckscreens.js` (the reward screen and the collection) and
`js/beasts.js` (the drawn dragon and kraken, the world's events' and the
cards' alike). A five-player playtest on the phone found most Stone and
Bronze plays flat or broken, and three rounds of fixes reworked every card's
play — **THE PLAY ON THE GLASS** and **AN ACT'S HOUSE STYLE** below are what
they left. Rules:
- **THE SWITCH SHIPS ON — PUBLIC SINCE BUILD 106** (operator, 2026-10-28:
  "push everything to main. Don't hold any updates back"). `CFG.CARDS.ON` is
  true; it shipped false while the deck was staged behind the test link
  (`?cards=1` turned it on for one device, remembered in `neo-cards-dev`;
  `?cards=0` forgets that flag — and a test deck with it — but no longer
  turns the deck off). **A NEW PLAYER STARTS WITH THREE CARDS**
  (`CFG.CARDS.STARTER`: Forager's Cache, Fallen Timber, Willing Hands — and
  0008's `starter_qty` names the same three; deck-core
  `aNewPlayerStartsWithTheThreeStarterCards`); all 37 come only with the
  `?cards=all` test link, a test deck that syncs, reports and posts nothing.
  It is still THE KILL SWITCH. Off, no element, stylesheet, listener or write of the
  DECK exists (`Deck.sync`'s boot `load` listener is registered only when the
  deck is on as the script parses), the end of a run is today's victory and
  defeat scenes, and every game hook answers exactly what the game answered
  before cards existed — every contract pins its half, booting with the
  switch THROWN OFF where the claim is about the boot (`SWITCH_OFF`: a
  MutationObserver set before the page parses turns `CFG.CARDS.ON` false
  the moment js/config.js has run, before any card file parses — the
  parser's microtask checkpoint before the next `<script>`). Two things run
  whatever the switch says, because they are TELEMETRY, not cards: the
  run_end resend (`neo-pending-ends`, `report_run_end`) and the lineage run
  id (`Backend.legacyRunId`).
- **THE COLLECTION IS THE PLAYER'S, NEVER THE RUN'S**: it lives in
  `localStorage` `neo-deck` — synced to the cloud through migration 0008 once
  that is applied (**THE CLOUD IS THE COLLECTION'S RECORD**) — and never in
  `S`. What a RUN remembers rides in `S.deck` (`played`, the live timers
  `fx`, `charges`, the one `strike` in the sky, the card-lit map `lit`, a
  card's `kraken` act, the `relicMark`, and — made when first needed — a
  star's `craters` and the spy's `spied` marks) in every save; `loadJSON`
  backfills and `Deck.run()` fills the newer fields.
- **ONE DOOR**: `Deck.play(id, tgt)` asks the effect first and takes the
  card only on `{ok: true}` — a refusal hands it back with the reason.
- **NO CARD DRAWS THE RUN'S RNG**: drops roll `Math.random`, and a card's
  dragon draws its flames' jitter from `Math.random` too (the rolled dragon
  keeps its `G.rand` draws), and so does a relic Scout's Fire finds
  (`Relics.checkDiscovery(Math.random)`; its default, `G.rand`, still rolls a
  find on foot — `andTheFindDrawsNoRng`). Timers run on fractional game days
  (`Deck.now()`).
- **A CARD IS THE PLAYER'S ACT**: its kills are kills and its razes are razes,
  but nothing it summons scores as the world's gift (`dragonSeen`,
  `specialFired`), the play itself scores nothing, and no card buys a card (a
  card's free work is no deed). **NO ONE-CARD WINS**: `Deck.hitBld` clamps the
  rival's hall BEFORE `Bld.damage` is asked anything, whatever the cause.
  **The rival never plays cards.**
- **THE TRUCE IS ASKED OF WHAT THE PLAYER KNOWS** (`Deck.reachesRival`): a
  rival unit on ground in sight, a rival building in `S.map.seenB`. The
  warning is re-asked on every move of the mark, so a read of `S` would sweep
  the fog like a lamp, and the truce's END asks the same question, so the
  peace never breaks over a soldier nobody saw. A hidden rival thing is
  spared anyway while the peace holds (`Deck.foe` asks `Combat.hostile`).
- **AN AIMED CARD'S TARGET IS A WORLD POINT** — the middle of the marked
  tile, exactly where the reticle's cross is drawn (deck-ui measures the
  cross off the screen). A mouse hover only previews; a click or Enter
  chooses, because the way to ✓ crosses the ground.
- **EVERY HOOK GUARDS ON THE METHOD IT CALLS** (`window.Deck && Deck.mult ?
  … : 1`), never on `Deck` alone: `deck.js` always defines `Deck`, and a
  cached older `deckfx.js` beside a fresh `units.js` must stand down rather
  than throw on every gatherer every frame (the shared-`?v=` lesson).
- **A CARD FACE IS WHOLE DEVICE PIXELS** (`Deck.face` at 176×244, scaled by
  `Deck.fit`); its art lands by FILENAME (`assets/cards/art/{id}.png`, the
  tier's `assets/cards/frame-{tier}.png`) over a procedural placeholder. Its
  inline styles go through `attr()` — a raw `url("…")` ended `style="…"` at
  its first quote and no art ever drew. The name is stepped down until it
  fits its plate in two lines (`Deck.nmFit`, `everyNameFitsItsPlate`); the
  BACK plate names the card, its tier in small caps above (it printed the
  tier, so every Legendary back read "Enlightenment"); the foil's mask is the
  frame minus `Deck.PLATE`; `theFramesCarryNoStrayPixels` holds the frames.
- **THE KIND IS AN EMBLEM WITH A NAME** (`Deck.KINDS` / `GLYPHS` /
  `badgeUrl` / `glyphUrl` / `KIND_WORD_W`; tests/deck-core.mjs
  `everyKindHasItsOwnEmblemAndName` and the three checks after it — operator,
  build 236, on the reward screen: "For the icon in the upper left hand
  corner of the cards, I'm not sure what they mean. Make it more obvious, and
  higher pixels please"). Each of the seven kinds (`cat`) is named — Army,
  Goods, Blessing, Scouting, Curse, Strike, Wonder — and drawn as a vector
  silhouette in a 24-unit box (the 12 x 10 cell bitmap it replaces read as a
  blurred "X" for the army, and cream on cream on the marble and gold
  pennants). On the pennant the face wears it as an EMBLEM: a dark medallion
  in a rim of the card's own tier colour, the silhouette in cream gold with an
  ink edge (`paint-order` stroke, so crossed swords cross on a line of ink),
  an SVG data URL the browser draws at the screen's own pixels, never
  pixelated. Beside it, on any face at least `KIND_WORD_W` (168) CSS px wide,
  the kind's NAME on a tab in Cinzel caps (one line, inside the art window,
  never under 7.5px); a smaller face (the deck sheet and Marketplace grids on
  a phone) wears the emblem alone, and an undiscovered face neither. The
  back's play line opens on the kind ("⚔ Army · Plays at once"), and the
  emblem's `title` says what the kind does. `glyphUrl` is the bare
  silhouette (the art's placeholder, the aim bar's thumbnail). The running
  card's HUD chip keeps its own glyphs (`DeckUI.CHIP_ICONS`). **THE KIND SAYS
  WHAT THE CARD GIVES, NOT WHICH FILE PLAYS IT** (operator, build 237: "Switch
  Willing Hands to Blessing (since they're not military)"): Willing Hands is
  a Blessing, though its three villagers come through the army's muster in
  js/deckfx-army.js (and deck-army's `ARMY` list, which names that file's
  cards, not the kind). Army is soldiers, war-beasts and engines alone.
- **THE CLOSER LOOK IS SMALLER, ITS BACK IS NOT** (`Deck.liftFit` /
  `Deck.backText`, deck-ui §12b, deck-screens `andItsCloserLookIsTheDecksOwn`
  — operator, 2026-10-28: "the cards when clicked are too large and
  pixelated. Let's shrink them down by 40%… Keep the text about the same size
  on the backside"). The in-game lift and the collection's zoom both take the
  first whole multiple AT OR ABOVE six tenths (`LIFT_SCALE`) of the face the
  room used to give them — on a 3x phone 352px → 235px, on a 2x screen
  352 → 264 — never the step below (half the card on a 2x/1x screen, whose
  back could not hold its words) and never under the art's own size unless it
  already was (a phone on its side keeps its 176px). The back's words are in
  `--tu`, not `--u`: set at the size the old face gave them and stepped down
  only as far as THAT card's text needs to fit its paper, never below the
  face's own. On the 3x phone 5 of 36 keep 14.4px, the median reads 12.2, the
  wordiest 10. The paper's box is already the frame's whole clear window
  below the pennant — there is no more room to give the words.
  **THE CARD HELD UP TO BE READ** (`Deck.lookFit`, `DeckScreens.lookRoom`,
  deck-screens §5f — operator, build 192: "when you click the card to see the
  back it's unreadable. The card needs to be bigger so you can actually read
  what's written"): the COLLECTION's zoom and the REWARD screen's look (the
  in-game lift keeps liftFit) take liftFit's size but never under `LOOK_MIN`
  (260) CSS px where the room allows — 293 on a 3x phone, 264 on a 2x, 352 on
  a 1x window — with the back's words aimed at `LOOK_TU` (the 352 face's,
  14.4px) and stepped down only as far as the paper needs; the room is the
  screen less 40px across and 120px down.
- **EVERY RUNNING CARD IS SEEN, OR COUNTED** (`DeckUI._fitChips`): chips that
  fit are whole, the rest a `+k` badge whose tap names them, and a card held
  as CHARGES wears a chip like a timer (**THE TOWN'S CARDS**). A chip is its
  ring and its count in the card's own glyph (`DeckUI.CHIP` / `CHIP_ICONS`),
  so two fit a phone's row, and a tap says one short line. A play is over
  inside 1.2 s (880 ms by design) — and that budget and the lift checks are
  WALL-CLOCK: under a loaded machine `deck-ui.mjs` flakes on any commit, so
  rerun it alone before believing it. The reward is GRANTED when the screen
  opens (idempotent per run); CLAIM only flies it to the deck.
- **THE LESSON HAS THE FLOOR** (`Deck.lessonHolds`, tests/deck-core.mjs
  `theLessonHasTheFloor`): while the journey holds the deck back
  (`Prologue.deckHolds` — its first game, and its second until Mira teaches
  the deck) DeckUI builds no button, timer or sheet (`DeckUI.lessonHides`)
  and `Deck.canPlay` refuses as a backstop; the starter hand still lands.
  The moment it lets go, the deck ARRIVES in the same run (`DeckUI._arrive`,
  a ring of gold sparks off the button) — a test deck too: the journey is
  played as a new player plays it. Outside a journey world nothing holds it
  (the old opt-in lesson's spine held it too, until that lesson was retired
  in build 208).
- **A CARD HAS THE FLOOR** (`Deck.acting()`): the ONE question "is a card
  being played, or its act still running" (the deck's floor, a show,
  summons, a star's settling sky, the strike, the kraken, the card's dragon
  and the view it borrowed — never the world's own beasts). The journey's
  guide asks it: her card stands aside and no news is said over an act, and
  a beat whose deed is a card's play is done only once the act is over
  (tests/prologue.mjs).
- **THE TEST LINK** (`?cards=all`, deck-core): every load carrying it turns
  the deck on and deals a fresh TEST deck, one of every card — read before
  the switch, so it still deals once `CFG.CARDS.ON` ships true. A test deck
  is marked `test`: it queues, reports and syncs nothing. A REAL collection
  it lands on is put aside exactly as stored, unsynced queue and all
  (`Deck.REAL_KEY`, `neo-deck-real`), and `?cards=0` gives it back as stored —
  plus what was earned meanwhile: **EARNED IS EARNED** (`_stashGrant`, the
  playtest's repro): a card won while the toy deck is held is ALSO banked in
  the put-aside collection (card, first-seen, ledger line, the pity the legend
  guarantee counts), its grant op in the stash's OWN queue to sync on return;
  a device with none gets one made, and a run is never banked twice.
  (`?cards=slice`, the gate's five, is retired; the sync still reads it as a
  test link.) "Deck" means the card collection only: the origin draft deals
  "origin cards" (`theOriginDraftNeverCallsItsCardsTheDeck`).

**A WIN ALWAYS EARNS; A DEFEAT EARNS FOR A REAL FIGHT** (`Deck.eligible` /
`Deck.deeds` / `G.noteAct`, `CFG.CARDS.LOSS_DEEDS` 5 and `LOSS_DAYS` 6,
tests/deck-core.mjs): the ten-minute / 500-score gate is GONE — it told a
two-minute victory to play longer and paid a passive player who merely
survived. A win earns, however short. A defeat asks for **DEEDS**, what only
the player's own hand starts: a finished building they raised (not walls or
gates — one drag lays ten), a unit trained, an upgrade, an enemy work their
soldiers razed, one per `DEED_GATHER` (300) gathered by hand (cap 3), one per
`DEED_KILLS` (3) ORDERED kills (cap 2) — **AND DAYS**: orders given on
`LOSS_DAYS` distinct game days (`S.stats.actDays`), because a twenty-second
burst of houses and villagers bought 5–10 deeds, then nothing. **A day is
stamped only where input lands**: a paid `Bld.place` for 'P', `Bld.train`,
the upgrade orders, and in ui.js a gesture that CHANGES an order
(`UI._orderSnap` / `_orderMoved` round the canvas pointerup) or a panel
`[data-act]` that acts (never `UI.VIEW_ACTS` or a `.cant`) — never
`Units.assign*`, which rally points, an origin's boats and `returnToPost`
call with no input. **The score's tallies are the trap**: `razed` counts a
barbarian's torch, `gathered` a fishing boat's nets, and towers kill for a
passive player — so the deeds read hand-only tallies: `handGathered` at the
BASE take (a card's richer share is `gatherYield`'s, apart), `handRazed`
(`Combat.hitBuilding`'s `by`), `handKills` only when the foe that falls is
the one the killer was SENT at (`task.on`, read before death cleanup clears
the marks). A card may HASTEN the player's own paid work and the deed stands;
it may never conjure one (`noCardPlayIsADeed`). **"No way back"'s Resign is a
DEFEAT** (cause `'doomed'`), never a struck banner — accepting the truth must
not cost the card — and the rival's Wonder ends as `'rival_wonder'` (a NULL
cause fails every server `NOT IN`). **A card-assisted run is marked** (end
screen, `cards_played` / `cards_test`), and an assisted win goes up WEARING
THE MARK once `Backend.BOARD_MARKS_CARDS` — which board_top's first answer
sets, since migration 0014 gave `submit_score` its `p_cards_played`
(**THE WORLD BOARD** below); a test deck's never posts. **A BOARD NOT ASKED
YET IS ASKED AT THE POST** (build 161, `boardHold`'s `ask`,
`Screens._markReady`): the mark was learned only from the board's peek a
few seconds into the game, so a run whose peek never landed (signed in late,
a network blip) held its assisted win off the board for good — and every
new player holds three starter cards. Now the entry is taken and
`_offerSubmit` / `submitScore` ask board_top first; it goes up the moment
the board answers, a board that does not answer offers Retry
(`_markWait` routes it back through the ask), and only a project that
really lacks 0014 (`boardV2 === false`) holds it, in the old words
(`MARK_HELD`). An unconfirmed assisted entry is never posted blind on the
way out (`_postBeforeLeaving`), and `ask` places nothing for the card's
lift (a board never seen). **The hold is ONE answer, `Screens.boardHold(win)`**,
asked by the old victory scene and `DeckScreens._armBoard` alike, read off
`S.deck.played`, NEVER the switch — a run that played cards and ended with
`?cards=0` was still assisted (board-post
`aCardAssistedWinIsHeldWithTheSwitchOff`).
**A BIG DEFEAT PAYS BETTER** (`CFG.CARDS.BIG_LOSS_SCORE` 20,000,
`DROPS.bigloss` [0, 60, 40, 0, 0], `Deck.table`, migration
`0011_card_big_loss.sql`, deck-core / deck-sync — operator, 2026-10-28,
after a 33,000-point Hard defeat paid a Gold Nugget: "anything over 20,000
points and bronze is the floor and iron is the ceiling"). A defeat that
EARNS a card (the deeds and days above, untouched; still one card, still no
pity) and whose FINAL score reaches the line rolls Bronze 60 / Iron 40. The
final score is the end screen's and the run_end row's — the difficulty
multiplier IN, never the subtotal, which would have left that very run on
the plain table (33,000 on Hard is a subtotal near 18,900). **One number**:
`G.end` fixes it on `S.over.score`, and `G.runReport` and `Deck.report` both
read it, so a kill tallied after the row is sent (G.end runs inside
Combat.update) or an ended save loaded later can never split the server's
verdict from the game's. The server's twin is `card_big_loss_min_score()`
and the 'bigloss' tiers, seeded as a CEILING (Stone, Bronze, Iron — an older
game's Stone is never refused), and grant_card judges the run's LATEST loss
ending, as it judges its deeds. **0011 MUST BE PASTED BEFORE THE GAME THAT
ROLLS THE BIG TABLE SHIPS**, or 0008 refuses a big defeat's Iron card
('bad_cards') and the next reconcile takes it back with a line; re-pasting
0008 undoes 0011 (paste 0011 again after).

**THE CLOUD IS THE COLLECTION'S RECORD** (`Deck.sync` at the foot of
js/deck.js, `supabase/migrations/0008_cards.sql`, tests/deck-sync.mjs): the
deck lives on the device so it reads at once and plays offline, and every
change is QUEUED (`starter` / `grant` / `consume`) for 0008's SECURITY
DEFINER doors, granted to `authenticated` alone over RLS tables with every
privilege revoked — Supabase grants new objects to `anon` BY NAME, which
`revoke … from public` never touches. **In order, and only what was answered
leaves the queue**: ok, or ok + `already` (a duplicate), is done; refused for
good is dropped; NOT REACHED (offline, 5xx, a 404 before 0008 lands, signed
out, the hourly `slow_down`) is KEPT and the drain stops. **`no_run` is "not
yet"** (its run_end may be in flight): the grant waits, holding back only its
own cards' plays, until `NO_RUN_DAYS` AND `NO_RUN_TRIES`. **A poisoned op
never walls the queue**: another 4xx is stepped past and given up after
`BAD_TRIES` / `BAD_DAYS` — but only once the server is SEEN answering
something else, or an outage throws a day's earnings away. **An answer that
is not ours is no answer**: an unmocked RPC reads `{ok: true, data: null}`,
and believing it passes every test silently. **The record REPLACES the
mirror** (a merge lets any client bug mint cards), and a card it takes back
is SAID once (`Deck.tellLost`), never vanishes. One mirror per player
(`neo-deck@<uid>` parks another's); two tabs never erase each other
(`storage` drops a stale copy, a drain re-reads a disk that moved — `_colRaw`
— and never saves over it; never a save FROM the `storage` handler, or tabs
ping-pong). A sync starts on a NEW uid, never on every `backend-status`,
which fires on each failed request. **The evidence goes first**
(`Backend._emitEnd` / `flushEnds`): an unsent run_end is kept
(`neo-pending-ends`) and resent via `report_run_end`, deduped by run AND
outcome. **An id-less run is named by its lineage, never the dice**
(`Backend.legacyRunId`, seed|mode|size): a random id per load let one old
save be won six times for six cards. The server re-checks the row's
`props.deeds` (`G.runReport`), not the days: a stricter client never has a
card taken back. 0008 is ONE idempotent paste (a retired card goes `active =
false`, never deleted) and never touches `analytics_summary` (the Cards
section has its own `analytics_cards`).

**GOLD AND THE TRADER** (`js/gold.js` `Gold`, `js/store.js` `Store`, the
purse in js/deck.js, `CFG.GOLD`, migration `0019_gold_store.sql`,
tests/gold.mjs — operator, build 223: "finished games convert score to gold
… a trader's stall … coins burst from the plinth … Nothing merges to main
without my score"). **WHAT EARNS IT**: a run that earns a card earns gold —
the SAME rule (`Deck.eligible`: a win always, a defeat by its deeds and
days), never the brief's "10 minutes and 500 points", which the card rule
retired long ago (`Deck.goldFor`): `floor(final score / RATE 200)`, at least
`FLOOR` (10), at most `CAP` (150), the final score the end screen's
(`S.over.score`, the difficulty IN). The journey pays a fixed purse a game
instead (`PROLOGUE` 40 / 50 / 60 — the journey ends on 150, build 233), once a player, held off by its own
ledger (`pro:N`). The score and the board are untouched. **THE PURSE IS THE
COLLECTION'S** (`c.gold`, `c.goldRuns` the runs paid, `c.buys` the
purchases by id, `c.pend` a purchase whose answer was lost, `c.prices` the
record's own when they moved), never in `S`; a test deck's is the toy purse
(`TEST` 3,000, dealt once). **ITS OPS RIDE A QUEUE OF THEIR OWN** (`c.gq`:
`gold` → `grant_gold(p_run_id, p_outcome)`, `gold_pro` →
`grant_prologue_gold(p_run_id, p_game)`) behind the card ops in the same
drain (`_syncGoldOps`), and the record's `my_gold()` replaces the mirror's
purse only when nothing is waiting, no purchase is in flight and no write
moved the collection since the drain began (`c.rev`). **EVERY OP OF BOTH
QUEUES IS MARKED SEEN AT THE DRAIN'S START** (`op.q = 1`): an op still
unmarked when the drain ends tells it more was written meanwhile and it runs
again in the next microtask, so a gold op left unmarked behind a stopped
card drain spun the page forever — no frame, the telemetry suite's renderer
dead at 7 GB (`aStoppedCardDrainNeverSpins`, asked from outside the page
with its own timer, so a spinning page fails instead of hanging the suite).
**THE PURCHASE IS ONE DOOR** (`Gold.buy` → `buy_card(p_card_key,
p_purchase_id, p_price)`): the record takes the gold, adds the card and
writes the purchase in one transaction under the player's advisory lock
(`clanfire-deck:` + uid), guarded `update … where balance >= price` and a
`check (balance >= 0)`, so two taps, two tabs or two devices never spend one
coin twice. A purchase whose answer never came keeps its id (`c.pend`,
`PEND_MS` 15 min) and BUY asks the same question again — "already", never a
second card for one press (`Backend._retry` retries the transport for the
same reason). Gold still on its way up is synced first; a short purse with
gold still queued says so ("still on its way"), never "not enough". A device
the cloud never answers for (a test deck, a test build, a page from disk)
buys from its mirror by the same rules under `navigator.locks`
('clanfire-purse') with the disk re-read first. Duplicates allowed; a card
held 999 times is `full`. **THE TRADER BUYS BACK** (build 225, `Gold.sell` →
0020's `sell_card(p_card_key, p_sale_id, p_price)` — operator: "We also need
to give the user the ability to Sell… Sell should go for 20% less than the
buy rate"): he pays `CFG.GOLD.SELL` (0.8) of the card's price, rounded half
up (`Gold.sellPrice`; the record's `card_sell_pct()` 80 and
`card_sell_price()`, held equal by tests/gold.mjs); the card leaves, the gold
lands and the sale is written in ONE transaction under the same lock, a
guarded `qty >= 1` decrement (`none_left` otherwise), the purse's ten-million
ceiling (`full`); a sale whose answer was lost keeps its id (`c.spend`) and
asks again — "already", never paid twice; the deck's own queue and the gold
go up first. The mirror keeps `c.sales` by id (40 kept), the wallet `sold`,
the record `gold_sales`. **0020 MUST BE PASTED AFTER 0019** (and again after
any re-paste of 0019, which re-creates `my_gold` without the sale's fields);
until it is, Sell answers that the trader is not buying yet and nothing
leaves the deck. **PRICES**
(`CFG.GOLD.PRICE` by tier, `CARD_PRICE` for one card; the record's
`card_prices` the same): Stone 40, Bronze 100, Iron 200, Imperial 500,
Mythic 800, Dragonfire 1,000; a price the record moved answers
`price_changed` and the store shows the record's. Over `CONFIRM_OVER` (200)
the BUY asks twice, the second tap at least `CONFIRM_GAP_MS` after the first
(the house's two-tap rule). **THE MARKETPLACE IS THE MAIN MENU'S ALONE**
(`Store.allowed`: from the title or the store itself, never the journey's
title, never a game — `Screens.show('store')` from anywhere else lands on the
title): since build 225 the ONE door to the cards (operator: "a unified
'Marketplace'… now there's only one button for the shopkeeper, not 2") — the
title's Store and Cards plates became one gold Marketplace plate, since
build 238 a hero plate under New Game and over the Leaderboard, as tall as
they are (`#btnTitleStore`, `.abtn.big`, placed by `Gold.onTitle`,
`TitleScreen.ICON` 'pouch', `KIND` 'gold'; `DeckScreens.onTitle` adds no
Cards plate and takes away one a cached page built), the purse in a coin slot
beside its word (`Gold.short`: whole to 9,999, then 12.4k) — and Settings'
Your Purse card. The collection screen (`DeckScreens.openCollection`) is still
the reward screen's; "How cards work" lives in the Marketplace's Deck too
(`CardIntro.show('store')`). **THE HALL** (js/store.js; `Store.layout`):
a timber trading hut of the second age (`assets/ui/store/hut-{wide,tall}`,
PixelLab masters in `assets/masters/store/`, Scale2x'd, webp with a png
behind) COVERS the window — the wide hut on a landscape window, the tall one
on a portrait — and the trader (`trader.png`, 256px at the hut's own density,
Scale2x'd with it — operator: "make him almost twice as big") stands behind
its counter: his picture laid between the painting and a copy of the painting
cut to the counter line (`GEO`: each painting's counter `top`, its front's
foot `front`, his place `tx`; `TR`: his feet, crown, half-width and face, in
master pixels). His words are a parchment bubble at his head (`_placeSay`:
above it where there is room, else beside it, narrowing to 118px, never over
the offers or the case, never under the header). **THE COUNTER RUNS TO THE
FOOT** (build 226 — the operator, on his iPhone at home-screen size: "Make sure
the shop keepers table goes to the bottom of the screen"): where the painting
stops short of the window's foot (a phone, where the hall is lifted to make
room for the offers), its own counter front is carried on from row `cut`
(`.mkExt`, `counter-{wide,tall}.png`: a band of those planks and its mirror,
`tile` rows, so it repeats without a seam) — never a stand-in fill.
**THE OFFERS**: Buy, Sell and Your deck, WOODEN SIGNS on the counter's front,
**AS THE OPERATOR'S MOCKUP DRAWS THEM** (build 229 — "now you can't read the
small text. Look at my example image again and do your best to recreate this
look … the clan fabric behind the buttons is a nice touch to create some
contrast"; build 227's pale ash board with burnt-in letters is retired, and
so is 226's mid-brown plank, which "blended in"): `board.png`, a dark plank
board with iron corner brackets and brass diamond studs — the mockup's own
board, cut out, its text, icon and arrow removed and redrawn as clean pixel
art by a PixelLab edit (`assets/masters/store/board.png`, 256x48; shipped 4x
nearest) — drawn as a nine-slice (its ends, 28 pixels, kept; its middle drawn
out; `--plank`, `--pw`); the word in CREAM Cinzel as it is spelt, its lower
case small capitals ("Buy", "Your deck"), the line under it cream Crimson, a
gold chevron, the coin stack `coins.png`, the purse, the card deck `deck.png`
at 52px; a column on a phone (312px wide at most), a row on a wide window
IN THE WINDOW'S MIDDLE (build 230 — "they're left justified, please center
them on screen"), beside him on a window too short for the row. Behind the column hang the
CLAN'S GREEN CLOTHS (`banner.png`, a PixelLab banner toned to the mockup's
olive, `.mkBanner`, a vertical nine-slice: the hem and the pointed, diamonded
foot kept), THE COUNTER TOP HOLDS THE TRADER'S GOLD AND HIS DRINK, PAINTED IN
(build 230 — "center the pile of gold coins in the middle of the table (but they
can still be on the left hand side) … put 1 or 2 small items on the table";
build 231 — "the coins are a bit... sticker ish. They look smacked on to the
scene, not part of the scene … the book and gold weights are not of this era …
replace them with a Neolithic beer stein. Animal antler or something. Wood, with
crude metal binding … the right size and fits the size of the merchant": `ITEMS`,
`.mkItem`): a heap of gold on the left, in the middle of the counter top's depth,
and a wooden tankard bound in crude bronze with an antler handle on the right,
about as tall as his head. Each is a PixelLab INPAINT of a crop of the hut's own
master (`inpaint_image_pro_flash`, the crop the source, a rectangle the mask), so
it wears the painting's pixel size, its light and its own shadow on the planks;
only the pixels the inpaint changed are shipped (`item-{name}-{tall,wide}.png`,
Scale2x'd inside a padded crop of the master like the hut, clear elsewhere),
laid inside `.mkScene` over the counter (after `.mkOver`) at master pixels. A
picture laid ON the scene at another pixel size, with a CSS shadow, is the sticker
the operator refused — never again. One that would stand under a sign (the short
window's column beside him) is put away. **NOTHING IS CUT BY THE AREA IT WAS
PAINTED IN** (build 232 — "the right hand side of the gold coin pile is cut off …
the handle of the beer stein is also slightly cut off … about 25% bigger …
increase the pixel count of the pile of gold coins"): build 231's items filled
their inpaint rectangles and were sawn off at the mask's edge. Each is painted in
an area a margin bigger than itself, the prompt asking for bare planks on every
side, and the mask's size sets the item's (an inpaint fills roughly three quarters
of each side it is given, so size the mask, never the words — a size in pixels
came back small, "fill the area" came back clipped); a candidate
whose item meets the mask's edge is refused. The inpaint redraws the planks
round the item too, so what ships is the item's own outline, never everything
that changed: the changed pixels whose colour is not a plank moved a few rows,
thin strips opened away, the convex hull of what is left, a pixel out — what
lies inside it is shipped, the redrawn planks outside it left behind (a stein's
staves share the planks' colours, so the wide one is cut by the opening alone,
at a threshold of 20). THE HEAP IS AT TWICE THE PAINTING'S PIXELS: painted in a
crop of the SHIPPED (Scale2x'd) hut, so its file is the picture itself (no
Scale2x), every coin at half a master pixel, its box aligned to whole master
pixels. The stein stands about a fifth taller than build 231's, wholly inside
the 390x844 phone's view, clear of the trader. A redrawn item keeps its name
and steps `Store.ITEMS_V` (the URL's `?v=<ART_V>.N`, Mira's FACES rule), so a
device holding the last test build's pictures fetches the new ones. THE HEARTH
BEHIND HIM FLICKERS (`FIRE`, `.mkFire`, `fire-{tall,wide}.png` — "make the fire
flicker in the background"): a strip of the painting's own fire, animated by
PixelLab from a crop of the master, every pixel off the flames taken back from
the painting and clear in the shipped strip (so nothing but the flames is
laid over it), the strip Scale2x'd inside a padded crop of the master so its
edge is the painting's own; frame 0 IS the painting; `steps(N, jump-none)`
with N the strip's own frame count (one short lands between two frames and
draws half of each); a faint firelight breathing round it (`.mkGlow`,
`screen`, opacity only); reduced motion holds both still on frame 0. The
PLINTH the counter stands on runs along
the window's foot (`plinth-{tall,wide}.png`, the counter top's own planks cut
from the hut painting, `PLINTH` rows, `.mkPlinth`, a home bar drawn over it;
the offers stand above it, `landFoot`). The test page's TEST BUILD badge is a
small wooden plaque with a gold diamond at each end (js/screens.js), as the
mockup has it. Keep the signs' letters light on dark wood
(`andTheSignsAreTheMockupsCreamOnDarkWood`), and the hall's dressing in place
(`andTheHearthFlickersAndTheCounterIsDressed`, which waits for the counter's two
pictures to arrive, never for a timer alone: a busy runner read them unloaded
250 ms after the hall opened, Contracts runs 409 and 410). **THE CASE**:
the album's black panel in the settings page's carved gold rim — on the
counter from about 37% of a phone's height, beside him on a wide window —
**ENDING ABOVE THE HOME BAR** (`Store._foot`: the safe area and 8px, and a
test page's TEST BUILD badge, so its trim and ornaments are whole and the
counter shows beneath; the operator: "the gold trim at the bottom ... goes
down too far, gets cut off, and there is some random extra blackness"), the
modes as tabs (their pictures, a gold glow on the one chosen, "Your Deck"
where the case has the room), the five tiers as tabs — a gem and a name, no
price or count (operator: "too messy") — that jump the shelf and light the
tier in view, then every card of the mode at whole device pixels (`_grid`: as
many columns as fit at 108px or more): BUY the catalog, each ware wearing its
price alone, the number red when the purse is short of it (never how much
more — "Drop the amount of coins you're missing under a card"; the held card
says only "Not enough gold yet"), SELL every card held with what he pays and
how many, DECK all 37 (the ones not found dark; a tap says so). **A CARD HELD UP** (operator:
"you see the front for half a second and then it flips… take up the space
over the deck… have the shopkeeper comment on the card"): it lifts over the
case, face up, and after `FLIP_MS` (500) turns to its back (reduced motion:
its back at once); on a phone it may rise over the counter up to his chin,
never over his face; a short case stands the deal beside it; it is as big as
the room allows at whole device pixels (`Deck.fit`, 352px on a 390 phone and
a desktop, 264 on a 375x667). Under it Buy (gold, the coin stack) or Sell (red, the purse) and Put back,
and ONE line of notes (the status and the count side by side, `.stNotes`); the box it all
stands in ends `LOOK_RIM` (8) inside the case's foot, its gold trim, and the card's room is
the box less `LOOK_DEAL` (97, measured), a card a step smaller if a long note still spills
(`_settleLook`) — build 226 ended the box past the trim and drew the count across it;
he says something about the card (`_line`, a line a tier). Over
`CONFIRM_OVER` — and selling the last copy — the first tap arms it. Escape
(and the back plate) step back one thing: the card, the mode, the hall
(`Store.step`; `Store.back` leaves). **NO COUNT ON THE
SHELF** (build 224 — the operator, circling the ×1 on every ware: "remove the
card numbers in the store, you can buy as many as you want that you have
money for. No limits to the store right now"): no ware wears how many the
deck holds (the closer look still says "One in your deck"); the only
ceiling left is the collection's own 999 of one card (0008's `qty` check,
`full`), which no purse reaches. A purchase flies coins
from the purse to the card (`Gold.fly`), the card into the deck, the counts
moving as each lands; under reduced motion it all lands at once. **THE END
SCREEN SAYS THE GOLD FIRST** (`DeckScreens._goldRow` / `_goldReveal` /
`_goldFinal`): the gold earned is the score block's headline (the score under
it, the board's line under that), coins burst off the plinth and stream into
the purse beside it, which ticks up with a chime per coin and settles with an
overshoot; a skip lands it at once; a short phone puts gold and score on one
row and the purse away. **THE COINS ARE ONE MINT** (`assets/ui/gold/`: the
coin's sixteen-frame spin and eight-frame glint and the purse, PixelLab art
from one approved master in `assets/masters/gold/`), a picture only — the
books are written before a coin moves (`Gold.stop` on leaving the screen).
**THE DROPS MOVED WITH IT**: Moderate's Mythic share halved (5 → 2.5, the rest
to Stone and Bronze: [1.25, 36.25, 40, 20, 2.5]), Hard's (25 → 12.5: [6.25,
6.25, 30, 45, 12.5]); the great win's second card is a chance now (`BONUS`
0.35, was every great win); loss, big loss and Calm unchanged; the pity stays
15 (stretching it to 20 is the operator's call). 0019 seeds the server's
tiers to match (a Moderate Stone, a Hard Stone and Bronze). **THE TEST PAGE'S
PURSE** (`Gold.testLink`, a test deck only): `?gold=reset` deals the toy purse
again and forgets its ledger and purchases, `?gold=N` sets it; the link is
taken out of the address once read. The test page re-deals its deck on every
load, so a bought card's count resets there; the purse does not. **THE
DASHBOARD** (`analytics_gold`, analytics.html's Gold section): gold earned by
outcome and difficulty, spent, purchases by card and tier, the average purse,
and whether buyers come back. Telemetry kind `store` (`open`, `mode`,
`short`, `buy`, `sell`). **0019 MUST BE PASTED AFTER 0018** (and again after any
re-paste of 0008, 0011, 0012, 0013, 0016, 0017 or 0018, which narrow the
telemetry kinds or the drop tiers); until it is, the purse is earned and held
on the device and the store answers "not open yet". Off (`CFG.GOLD.ON` false,
or the deck off) nothing is drawn, asked or written.

**THE MARKETPLACE CALLS** (`Gold.newCard` / `sawStore` / `promptDue` / `promptSeen` / `promptGo`, `Gold.SEEN_KEY` `neo-store-seen` and `PROMPT_KEY` `neo-store-prompt`, `DeckScreens._shop`, `Store.open`'s `via`; tests/gold.mjs §19 — operator: "The store: 0 purchases although 14 players can afford a card. After a player's first gold reward, the end screen shows a one-time 'Visit the Store' prompt, and the main menu marks the Store button when the player can afford something new."). THE END SCREEN'S ONE CALL: the first end screen that pays gold where the Marketplace can be reached shows a gold "Visit the Marketplace" plate (`.ceShop`, the coin beside its word) over Replay/Menu once its card is CLAIMED — never in the claim state, so CLAIM keeps its place. A phone short of room fits the card again (shrinking, `_watchFit`), and one that still cannot hold the call and the row (a 2x SE, a 320) scrolls the column to them. Shown once a device, stamped when it is on screen (`_setButtons('done')`). Never on a journey game 1 or 2 or a lost game 3 (`Prologue.active()`: the journey's title has no Marketplace); a journey won end to end, whose doors lead to the whole title, may. Its tap leaves by Menu's own door (`Screens.leaveEnd`, the run posted on the way out), shows the title and opens the Marketplace (`Store.open('title', null, 'prompt')`); the hall's back arrow comes home to the title. THE MARK: the title's Marketplace plate wears a red dot (`.gNew`, a CHILD of the plate — the Settings dot's rule) while the purse can buy a card the deck does not hold that it could not buy when the Marketplace was last opened. The dearest price the purse reached at the last visit is kept on the device (0 for a device that never opened it); a visit records it again (`Store.onShow` → `sawStore(true)`, and again when the record's purse lands, keeping the most that visit reached) and the dot goes. Prices are `Deck.price`'s (the record's when it moved). Never on the journey's title. Both keys go through `Deck._get` / `_set` (a storage that throws keeps them for the session). Telemetry rides the `store` kind's free props (no migration): `ev: 'prompt'` with `step` `'seen'` or `'go'`, and the visit it opens carries `via: 'prompt'`. `analytics_gold` counts only `open` and `short`, so these rows wait for a dashboard that reads them.

**THE LOAD AND GUIDE PAGES** (`js/pages.js`, `ShellPages`, tests/pages.mjs —
operator, 2026-11-04: "Update the design of the Load and Guide pages so they
match the high quality design of the settings page and the card announcement
modal"). **THE PAGES ARE THEIR OLD SCREENS, DRESSED** (`ShellPages.mount`,
once each, the board's pattern): #scrLoad and #scrHowto keep every id the
game reaches — the back buttons (Screens.bind's), `#loadTitle`, `#slotList`
(every message, `.hint` for a failure), `#btnImportFile` / `#fileLoad`,
`#howPanels`, `#howDots` — and get the settings page's chrome round them: a
chamfered back plaque, an emblem (the settings Saves chest and Notes scroll,
128px at ≤42 CSS px) and the name in gold Cinzel, the carved frame with
`SettingsPage.cornerSvg`'s corners, the title's `.plaques` buttons. The old
screens' styles are keyed on ids, so the new ones are too (`#scrLoad.pg`,
`#scrHowto.pg`) or they lose. **THE SLOTS** (`ShellPages.slotCard`, wired by
`Screens._slotCard`; a cached older pages.js leaves the plain page): the
save's own picture, its name, "Day N · Landform · 1h 30m", a Victory or
Fallen mark; Load is the green plaque (the title's Continue), rename and
delete vector icon plaques; delete's first tap turns it red, "Delete?"
(`armDelete`), the second deletes; from the pause menu the page is "Save
game" with Overwrite and Save here. **THE GUIDE TURNS LIKE THE
ANNOUNCEMENT**: each page's picture in a gold medallion, a gold heading over
the announcement's rule, its serif body; BACK, the NEXT plaque and a dot per
page (`ShellPages.go` / `paintGuide`), the arrow keys; the last page's plaque
reads Done and goes back; `ShellPages.onGuide` opens it on page one. Its
pictures are the 128px masters doubled by Scale2x
(`assets/ui/guide/*-2x.png`, the masters beside them), `loading="lazy"` — the
old 96px images in the markup were fetched at boot though the screen was
hidden. **THE NIGHT FROM THE TITLE, THE GAME FROM THE PAUSE MENU**:
`Screens.nightBehind` takes 'load' and 'howto' unless `backTo` is 'paused'.

**THE WORLD BOARD** (`js/board.js`, `Backend.board`, `CFG.CARDS.BOARD`,
`Deck.lift`, migration `0014_world_board.sql`; tests/world-board.mjs and
tests/analytics.mjs §1d on a real PostgreSQL — operator, 2026-11-04: "a bit
bland … let's get the leaderboard to match [the settings page] … make a
bigger deal out of the top 3 players, then list everyone beneath them … the
analytics page allows me to whitelist my IP … do that for the leaderboard
too … increase the odds for a top tier card when you make the leaderboard,
especially top 3"). **THE PAGE IS #scrLeaders, DRESSED** (`WorldBoard.mount`,
once): its own `#ldrBack` (Screens.bind's back to the reward screen) and
`#ldrList` (every message, `.hint` for a failure) are kept and the settings
page's chrome built round them — the carved frame, `SettingsPage.cornerSvg`'s
corners, Cinzel caps, a chamfered back plaque — over the title's night
(`Screens.nightBehind` includes 'leaders'). The three best stand on stone
plinths (the first in the middle, highest, crowned) under laurelled medals of
their metal; the ranks to tenth are ruled rows beneath. **A PLACE IS ITS NAME,
POINTS, DIFFICULTY AND PLACE, AND NOTHING ELSE** (operator, the same day:
"Delete the text at the bottom … Delete the 14 chiefs reference … Get rid of
the number of wins under the player and the day … get rid of the icon for the
origin card. Just name, points, difficulty and place"): the difficulty is its
trial icon; no day, win count, origin icon or card mark is drawn, no chief
count heads the board and no words sit under it (the rows still carry the
origin and the card count — the post and the table keep them — and the
card's lift is said on the reward screen alone). The player's own row is gold
and, off the list, waits at the foot; a device left out reads "Your games on
this device are kept off the board."
**THE FILTER IS PUT AWAY, THE BOARD IS ONE PAGE** (operator, the same day:
"hide the filter (for now). It's too much, makes the page look cluttered and
dilutes the value of being on the leaderboard. Vertically Re-size the
ranking list so there isn't unbalanced empty space. Make sure everything
fits on a single page"): `WorldBoard.FILTERS` false builds no bar and asks
only the overall, all-time board (true brings the difficulty and week bars
back as they were; a later ask still overtakes a slow one, `_seq`). The page
is the TOP TEN (`SHOW`): the frame is as tall as what it holds (never
`flex: 1`, no `min-height: 100%`) and stands
with the title in the middle of the screen; nothing scrolls. **EVERY ONE OF
THE TEN IS SHOWN, AT EVERY SIZE** (operator, build 161: "It only shows 9 and
not 10 … Literally anyone that wins should take the tenth spot" — build 143
left the lowest ranks off a short window, and on a 1280x720 laptop, the
operator's own hidden-device note at the foot taking room, that was the
tenth). `WorldBoard._fit` (on render, resize and `cf-fit`, measured off the
pane's own STRICT overflow — a tenth row 1px past the pane is under its
edge) gives way in order, each step taking only what the page needs (a
search for the tallest row, the largest podium): the rows under the podium
pressed alike (`--rowh`, to `ROW_MIN` 38px); the hidden device's note put
away (`.wbAside` — the one thing ever hidden); the podium drawn smaller
(CSS `zoom`, to `POD_MIN` 0.62, so its layout shrinks with it); the rows
tightened (`.wbTight`: a smaller rank chip and padding, to `ROW_FLOOR`
26px, the player's own foot row with them). A window too small even for
that scrolls with all ten in it; a rank is never left off, so the player's
own row waits at the foot only when they stand past tenth. A phone on its
side (`min-aspect-ratio: 4/3`, `max-height: 560px`) stands the podium on the
left, the ranks on the right; a short laptop and a short phone step the
podium down. tests/world-board.mjs §6 holds all seven ranks IN VIEW at nine
sizes, 320x568 to 1536x730, 568x320 and 1280x600, and the two hard cases
(a device kept off the board, a player past tenth) at four more. Every ornament is SVG (medal, crown, trophy);
the only rasters are the 256px trial icons, at ≤30 CSS px. **ONE ROW PER CHIEF, YOUR DEVICES LEFT OFF** (0014's `board_top`):
each player's best victory (the earlier of equal scores first) with their
victory count, minus `analytics__hidden()` — a device marked the operator's,
one that held the card test deck, every device seen on a network marked the
operator's — retroactively; `me` is the caller's best and its rank. **THE
GAME LEARNS 0014 IS IN FROM board_top'S FIRST ANSWER** (`Backend.boardV2`):
only an answer that is ours counts (`ok: true` with rows — a mock's `null`
flips nothing); until then the table is read as ever and kept to one row per
chief BY NAME, and a post sends the six names 0005 knows (PostgREST resolves
by parameter names: a seventh would 404 every post). Once in, a post carries
`p_origin` (the draft card's key, `Screens.runOrigin`) and `p_cards_played`,
and `BOARD_MARKS_CARDS` goes true so an assisted win posts wearing the mark.
0014 DROPS the six-parameter `submit_score` (an overload answers 300);
re-pasting 0005 brings it back beside the new one — paste 0014 after it.
**A TEST BUILD POSTS NOTHING**, now in code: `Screens.boardHold` holds any
win where the backend is configured, unmocked and `telemetryAllowed()` says
no. **THE RANK SAID AFTER A POST IS THIS RUN'S**: 1 + the other chiefs
whose best beats it (one row per chief means the run itself may not be
listed); "NEW HIGH SCORE" only when nobody, the chief included, stands
higher — and never for a device board_top leaves out (`me.hidden`): that
scene says "Posted — but games on this device are kept off the world board",
and `WorldBoard.placeFor` answers null, so its card is lifted by nothing.
**A WIN IS KEPT UNTIL THE BOARD HAS IT** (`Screens.keepWin` / `winPosted` /
`flushWins`, `Backend.hasScore`, localStorage `neo-pending-wins`; board-post
§10 — build 161, the operator: "Literally anyone that wins should take the
tenth spot"; an audit of every post path found the post lived only as long
as the end screen): a phone swiped home from the reward screen fires no
pagehide, a failed post was never tried again, and a post on the wire when
the page went (Menu, then the app closed) was lost. Every entry the board may
take is written to the device the moment it is taken (both entry sites:
`showEnd`'s and `DeckScreens._armBoard`'s), struck off only when the board
has it (posted, a duplicate, already on the table, held for good), and
`flushWins` sends the rest whenever the cloud answers (a new uid's
`backend-status`, `online`, 4 s after boot), under the name typed, else the
chief's saved name, else the stand-in, for up to `WIN_MAX_MS` (7 days) and
only under the uid it was won with. It asks the public table first
(`hasScore`: this player, this score, mode and seed), and submit_score
refuses the same run twice in a day, so a resend never doubles a row. A
hidden page (`visibilitychange`) posts keepalive only a win with a valid name
typed; a nameless one waits on the device rather than going up under the
stand-in behind a player still choosing. A refused name or a failed Save is
said in the scene's note line (toasts are hidden off the playing screen).
An http page on a `PROD_HOSTS` host moves itself to https (`Backend.init`):
over http every win read as a test build. **THE BOARD LIFTS THE CARD** (`Deck.lift`, inside `Deck.settle`): a
win whose place is in the top `TOP` (10) raises each reward card one tier
with chance `LIFT` (0.5), in the top `PODIUM` (3) every time, never past the
highest tier its own table rolls — which is exactly the server's ceiling for
that win (0008), so no lift is ever refused and NO MIGRATION GATES IT (Calm
stops at Imperial; a pity Enlightenment is untouched). The place is read off
the board AS LAST SEEN (`WorldBoard.placeFor`: 1 + other chiefs above), since
the reward screen settles in the very task the run ends — `WorldBoard.watch`
looks at the board `PEEK_AFTER_MS` (4 s) after a game is entered (never in
the entry's own frames) and every `PEEK_MS` (8 min) of visible play, and only
from a page whose wins post (`WorldBoard.posts`: the site, or a test's mock —
telemetry.mjs's off-site check counts every fetch). A held win (test deck, test build, assisted without the mark) stands
nowhere and lifts nothing. A lifted card wears `lift: true` in the run's
ledger and "▲ Board #N" on the reward screen's plate, and `card_granted`
telemetry carries `place` and `lift`. The nationality picker the operator
floated was NOT built: a profile field and a flag column for little, where
the origin card is the run's own pride and costs nothing.

**THE DASHBOARD IS THREE VIEWS, A PICTURE A SECTION** (`analytics.html`,
`setView` / `exportView`, tests/analytics.mjs 7b — operator, build 260: "a
toggle; toggle to onboard analytics, toggle to regular game analytics … a
simple export button for visible data … the bar / line chart more detailed
with a y axis … so much data visible, I don't know what to do with all of it
… easy to view and understand then buttons to drill down … use some icons and
game assets"). A tab bar picks ONE view: **Full game** (how it's going, every
day, did the update help, where players stop, balance, gold), **Onboarding**
(the first minute, the journey, where new players come from) and **Inbox**
(reports, errors, your devices; its tab wears the count of new reports). Every
door still loads at once; the switch only shows a view's sections
(`body[data-view]`, each `.sec` its `data-view`), remembered on the device and
in the address (`#onboarding`, `#inbox`), and the filters a view cannot use
(difficulty, device, the minute rule) are put away there. **EACH SECTION IS
ITS PICTURE AND ONE LINE**: a gold-ruled summary (`.take`) saying its key
numbers — the step that loses the MOST games, players or page loads by count
(a share of a few late games is a tail, not a leak), Mira's line where the
most stopped, a rate greyed under 30 — then bars, a funnel, rings and
sparklines in the game's own art (the HUD's villagers, the guide's campfire,
banner and laurel, the trial icons, Mira, the purse, card paintings), and
every table under a closed **More detail** (`details.more`); only the
comparison's and the errors' tables stand open. **THE DAILY CHART HAS ITS
AXES**: a y axis of round steps (at least two above zero) with its grid, the
days under it with no two labels crowding, won / lost / other stacked, the
players a gold line, a dashed seven-day average of games, and a day's numbers
on hover or tap (`chartTip`); each day stays a `<g>` with its `<title>`, a
part-day faint. **EXPORT** saves the view in hand as a CSV
(`clanfire-analytics-{full-game|onboarding|inbox}-DATE.csv`, a BOM for Excel):
the filters, each section's line, every tile, funnel step and table (folded
ones included), the inbox's shown reports as when, kind, status, build, device
and words — NEVER a player's email or name — and a cell a spreadsheet would
run (`=`, `@`, a `+`/`-` that is not a number) written as text. Every part a
door fills wears `data-fill`, so a Lock clears whatever a later section adds.
A lookup keyed by a row's value asks `own()` (a row's "constructor" is no
icon).

**THE FIRST MINUTE, STEP BY STEP** (`Backend.step` / `flushSteps` /
`bootSteps` / `stepTick`, migration `0016_first_minute.sql`'s
`analytics_first_minute`, the dashboard's First minute section;
tests/telemetry.mjs §11, tests/analytics.mjs §6c — operator, build 177: "Half
of all games end before a minute of play and we don't know where"). A page
writes one kind 'step' row the FIRST time it reaches each of `load`, `splash`,
`title`, `newgame`, `origin`, `picked`, `playable`, `map_tap`, `villager`,
`building`, `play30`, `play60`, `hide` (the last naming the step before it),
with `ms` since the page began to load (`performance.now`; the boot block's
`Boot.t0`, the first paint, `Boot.liftAt`), a random `visit` id per page
load, `first` (`!Backend._prior`) and `form`; a world's steps carry its run
id. Rows wait on the device until the sign-in lands and go together (`_emit`
takes an array now); every `_emit` gate holds, the title's demo world is never
a map tap (`UI._orderSnap` answers null there), and play30/60 count from the
moment THIS page opened the world (`Backend._play0`). The dashboard counts
page loads per step against those that reached `load`, with medians, split by
form and first-time vs returning, the loading steps in their own table, and
where each page was left. **0016 MUST BE PASTED AFTER 0013** (re-pasting
0008/0012/0013 narrows the telemetry kinds again — paste 0016 after any of
them), or every step row is refused.

**THE PROLOGUE** (`js/scenarios.js`, `js/scenario-maps.js` built by
`tools/scenario-maps.mjs` from `tools/scenarios/prologue_N.json`,
`js/prologue.js`, `CFG.PROLOGUE`, `CFG.MODES.prologue_1/2/3`, migration
`0018_prologue.sql`; tests/prologue.mjs, tests/analytics.mjs §1f and §6e,
tests/telemetry.mjs §12 — operator, the Prologue brief: "short, beautiful,
obvious, and ends in a win … SIMPLE. SIMPLE. SIMPLE."). It SUPERSEDES the
first game of build 178: the `first_quick` profile is gone from the client
(its dials were game 3's until build 196 made game 3 a battle). A brand-new
device plays THREE authored games in
order and is never offered difficulty or an origin choice before the
third: **The First Fire** (raise the hall to level 2:
select, berries, wood, stone, a house beside the berry bush, the farm on the
bush's picked-bare soil and the homestead the two make, a villager, a
lumber camp on the felled grove, the hall's rally set on it and a second
villager trained who walks there, a quarry on the broken rock, the rally
moved to it and a third villager, then — while the stations gather the
hall's price — a road beside the lumber camp, the hunt — a lone deer held
grazing in sight until struck (`still` in the map's animals: its `wanderT`,
or it walked off before the hunter came) — and a hunter's lodge on the
ground it fell on (`Prologue.huntSpot`), then the upgrade and its builder —
its storey asks for all three goods; no rival in reach — `aiOff`, its hall
in a sealed pocket; since build 196 a wooded glen, its east and south
closed by forest — operator: "I really like cozy kind of Woodland places …
create some more wood some more natural barriers"), **The Growing Clan**
(level 3, about ten minutes, on ISLANDS AND LAKES: a home isle joined to
the rival's mainland by a land bridge, a far isle, lakes; a welcome, THE MAP
(`map`, `mapjump`, `islet`, `maphome`, `mapfold`: the top bar's map button,
a tap on the far isle that carries the view there, a tap on the village that
brings it home, the map folded away), THE LAND AS A DEFENCE (`nature`,
`nature2`: water and mountains guard the isle, thick woods and berry bushes
block the way too, only the land bridge is open — each said over its own
ground, every tile it names blocking a raider's feet), CARDS SAID PLAINLY
(`cards`: what a card is, then the deck's first play — Master Builders, game
1's prize, where held, **THE CARD LESSON** below), a warning of its own
(`danger`), a barracks, an archery range, a watchtower by the bridge manned
by the range's first archer, the wall across the bridge, its scout, mend and
gate (**THE BRIDGE, THE SCOUT AND THE GATE** below), then THE DOCK (`dock`,
`fishboat`, `fish`, `transport`, `board`, `sail`, `claim`, `islestone`: a
dock on the east shore, a fishing boat sent onto the water ("tap a spot in the water" — any water with fish in it will do; build 199 retired "the fish leaping", which sent players looking for a leap), a
transport, two villagers aboard, sailed to the far isle, one claiming its
gold seam and one breaking its stone) — operator, build 196: "you'll really
need to spend some time on teaching the player the dock". The home isle
holds NO gold seam and ONE rock (`homeStone`, 60 stone by `tileStock` — a
safety valve: a player who spent the stores' stone on a road or a lumber
camp can still raise the tower, never the hall by it alone): the hall's
next storey (220 wood, 100 stone, 50 gold) wants the far isle's stone and
gold — the dock's reason (`andTheHomeIsleKeepsALittleStone`). A third
cottage by the bridge (17,20 since build 205, the tower on the neck) anchors the tower's site from the first
morning (`BUILD_RANGE` 8), so a barracks dragged elsewhere never strands it. The clan's farm
from game 1 stands at (9,25), bonded to the house north of it and worked from
the first morning by a sixth villager (build 197, `andTheGrowingClanNeverGoesHungry`):
a soldier eats half again a villager's share and nothing in the lesson
gathers food before the fishing boat, so the granary ran dry about the gate
and the tower's archer deserted (build 195's CI, "A hungry Archer deserts")
— a reader slower than the follower starved sooner. No beast grazes on the far
isle (`andNothingGrazesOnTheGoldSeam`): a deer put there wandered over the
gold seam, and the claim's tap landed on it and sent the villager hunting. Everything else is paid from the stores (150 food, 560 wood, 160
stone, 80 gold); game 1's stations are open in its menu from the start; a
rival at peace) and **The Reckoning** (**THE RECKONING** below: a pitched
battle against the rival's walled town, about fifteen minutes) — operator,
build 196: "Look at the remaining buildings and teach how to use those
buildings across those two games … create a pitched battle between the two
villages, but set it up in the way where the player is set up for Success
… knock down walls attack the buildings and then ultimately destroy the
town center". The journey now teaches every building the full game offers
but the Wonder. **GAME 1 IS TAUGHT ON ITS OWN GROUND**
(`Scenarios.RULES.prologue_1.strict`, `Scenarios.mayGather` / `gatherWhy` /
`fishWhy` / `siteRefusal`, the map's `tileStock`, `UI.lessonOk` /
`lessonBars`, `Prologue.idleVil(near)`; tests/prologue.mjs §2g — operator,
build 190: "build a farm after exhausting the berry bush … build a house next
to the berry bush that was picked … teach them about berries, a farm, and
the benefits of building a home next to the farm … force people to build and
gather resources in a selected spot and no where else … have the villager
next to the wood be the one selected, so there isn't that tight overlap
between villagers"). Each good is gathered only round its mark (`r` tiles,
`wide` once the beat `after` is done — the bush alone, its neighbours once
the farm stands), and a good the lesson never names (a shoal) not at all:
EVERY gather order of the player's asks — `Units.assignGather` /
`assignShoreFish` (the backstop), a rally (`rallyPlan` stands by instead),
the taps, the drag and the idle-villager conveniences, and the guide's own
`workFor` (a ring never promises a refusal). An order on refused ground is
answered in the lesson's words as a warning (rule 4); a near-miss snap never
lands there (rule 3, `UI.lessonOk` inside `gatherable` and the snap
predicates), and `gatherFallback` takes the nearest tile of the stand the
lesson allows. The house stands only on `houseSite` (east of the bush) and
the farm only on the bush's own tile (`canPlace` code `'lesson'`, asked
before the ground) until one of its kind stands there. The bush holds 40
(`tileStock`, a mark's own stock); the farm beat holds while it stands ("Pick
the berry bush bare", its price the food still on it, `farmCost`), then on
its wood, then rings the build chain onto the spent soil; the bond line says
what a homestead gives (both chips flutter) — and only THEN the villager:
the clan eats 3 food a day, and a bush paying a villager's price was eaten
before it could (the bot deadlocked on day 71 with every hand idle). The
line that sends a hand to a good rings the idle hand NEAREST that good
(`idleVil(near)` from `sendTo`): the hand nearest the hall was sent to the
trees and stood on the spot of the one already beside them, and the stone's
ring fell on the pair; the woodcutter starts a tile off the forest's stand.
**NO WAY TO STALL THE LESSON** (`Scenarios.siteHeld` / `siteLost` /
`lineTaken` / `_starved` / `_reach` / `lessonTile`, `UI.lessonSend`, the
rules' `sent` and `spentWhy`; tests/prologue.mjs
`theLessonsSitesAreKeptForTheirOwnBuildings` and the four checks round it —
a playtest, build 210: "if you build a house on the first patch of land meant
for a farm idk if it's a softlock … stuck on cutting the trees mira showed
me … i can't cut any old tree"). The house rule freed itself once a house
stood, so a second house could take the farm's spent soil, the camp's stumps,
the quarry's rock or the road's line, and the lesson waited on a building that
could stand nowhere. Every lesson site is now KEPT for its own building
(`siteHeld`, code `'lesson'`, "Mira keeps this ground for the farm.") until a
building of that kind stands anywhere, the road's line until it is laid; a
save from before (another building already on the site, `siteLost`) frees
that building to stand elsewhere and opens its good's stand, and a stretch of
the line a building stands on is passed over (`roadLeft`, `roadPaved`). A
good's stand also opens (`wide`) once its mark is SPENT while the player is
short of that good for the current beat's own price (`_starved`, never the
hall's fallback) — the extra houses ate the grove's wood and the camp could
not be paid for. An order on a good the lesson names, off its ground, is the
player asking for that good: the hand is SENT to the nearest workable tile of
the lesson's ground (`lessonTile` → `UI.lessonSend`, from the tap, the drag
and the idle-villager convenience) with a note in the rule's `sent` words
("Off to the trees Mira showed you."); only with nothing there to work is it
refused, in `spentWhy` words once the mark is spent ("The grove is felled. A
lumber camp opens the woods."). `Units.assignGather` stays the refusing
backstop. **AND A RELIC TO FIND** (the same playtest: "explored the starter
map looking for easter eggs"): game 1's map lays the Broken Aqueduct by the
south pond (`relic` in tools/scenarios/prologue_1.json), standing ghosted in
the charted fog from the first frame and found only when one of the clan SEES
it (`S.relic.sight`, `Relics.checkDiscovery` reads `G.vis`, not the revealed
map); Mira says the find (`Prologue.ASIDES` 'relic', once, over whatever she
was saying) and its toast stands down in a journey world (`Prologue.quiet`).
**GAME 1 RAISES TWO STATIONS AND TEACHES THE RALLY** (`lumber`, `rally`,
`train2`, `stations`, `quarry`, `rally2`, `train3` between `newcomer` and
`grow`; `Prologue.spent` / `spentCost` / `spentGoal` / `fellLine` /
`breakLine` / `rallied` / `rallyRing` / `crew` / `trained2` / `trained3`;
tests/prologue.mjs `gameOneRaisesALumberCampAndAQuarryOnTheGroundItWorked`
and the four checks after it — operator, build 193: "Game 1 is a little too
short … create a second villager … teach them how to use the move / set rally
button … a wood chopping station and an ore mining station … putting up to
two villagers on one of those stations … they don't expire which leaves
people stranded … more like 4 to 5 minutes"). The forest and stone marks are
ONE tile each (`strict` `r: 0`, `tileStock` forest 100, stone 40), felled and
broken bare by the hands the opening sent (each left idle when its tile is
spent — the "stranded" Mira names), and the stand round each opens
(`wide: 2.5`) once its station stands; the lumber camp may stand only on the
forest mark and the quarry on the stone mark (`sites`). A held station beat
names the good still on its mark ("Fell the last trees of the grove…") and
then the station's price. The rally beats ring the hall, then its Set rally /
Move rally chip, then the station while `UI.settingRally` waits (the arming
toast is the guide's: `toolQuiet('rally')`); the villager trained next walks
there through `Units.rallyPlan` and works it, so each station ends with two
hands. **WHAT SHE SAYS OF A STATION IS TRUE HERE**: game 1's stations, farm
and hall gold work `output` 2.5× (`CFG.MODES.prologue_1`), so a camp's hand
earns 18.75 wood a day against a woodcutter's 10 (a level-1 station only
matches a hand in the full game). The hall's storey costs 500 wood, 350 food
and 500 stone (build 195; 650/350/450 before), which the stations earn. **THE GUIDE NEVER EMPTIES A
STATION** (`handFor`: idle first, then the nearest busy hand, a station's own
hand last — a lumber camp's before a quarry's, a farm's last of all, since the
food feeds the soldiers (build 256: game 2's barracks took the new farm's only
hand); game 1's `raise` asks one builder): the hall rose on the camp's two
hands and left the camp Mira had just praised standing empty. Measured with
the follower: the bot's game 1 went from 195 s to 340 s of play, 36 → 58
taps; a person also reads seven more lines. **MORE HANDS GATHER FASTER**
(a beat's `tip`, phase `'tip'`, `Prologue.spareHands`; tests/prologue.mjs
`whileTheHallIsGatheredForSheTipsToTrainMoreVillagers` — operator, build
194, on the hall's wait at 221/650 wood with 864 food banked: "Give a tip
here that the player should create more villagers to collect resources
faster"): in game 1's `grow`, while every hand is at work (the beat's
`gwait`), a villager can be trained (`afford2`: price, room, queue), none is
on the way and the food left after it still covers the hall's own, the
waiting line is the tip ringing the hall's Train Villager; the villager
stands by the full quarry (the rally's rule) and the gather line sends them
out, and the tip comes back until the houses are full (the follower trains
to the cap of 10, and its game 1 falls to 310 s). **THE TIP SAYS WHERE THEY
GO** (`Prologue.tipLine`, build 199 — operator, on the tip after the lodge:
"it has you placed them on the quarry and you already have two people on the
quarry … create more villagers and send them to collect ore and wood so that
you can upgrade your town center"): "Train more villagers and send them for
stone and wood, to raise our hall." — the goods the hall's storey is still
short of, the scarcest first, never food (the tip asks only when food is to
spare); it was "Food to spare! Train more villagers. More hands gather
faster.", and the newcomer then stood by the full quarry with nothing said
of where to go. **THE WAIT TEACHES THE ROAD
AND THE HUNT** (`hallnext`, `road`, `roadboost`, `hunt`, `lodge` between
`train3` and `grow`; the map's `roadFrom` / `roadTo` and `deer` marks;
tests/prologue.mjs `gameOneLaysARoadWhileTheHallIsGatheredFor`,
`andTheRoadIsDraggedFromTheCampPastTheHallToTheFarm`,
`gameOnesRoadJoinsTheCampTheHallAndTheFarm`,
`andARoadGoesOnlyOnItsLineUntilTheLineIsDown`,
`andHuntsADeerAndRaisesAHuntersLodgeWhereItFell` — operator, build 195:
"Teach the player about roads while the villagers are collecting resources
(pull that back from game 2). We need to fill some of the time while the
villagers collect resources. Do the same with the hunting hut … most key
basic economics and movement which also gives a resource bump. This creates
a solid foundation for level 2"): once both stations are full Mira names the
hall ("Our stations will gather what it needs"), and while they work she has
a road DRAGGED from the lumber camp past the hall to the farm (below), so the
camp and the hall take the road's tenth (`Bld.roadBoost`; she says it, the
wood chip flutters), then a deer hunted (a `still` one, `hp` 2, on `deer` by
the woods) and a hunter's lodge raised where it fell; the road and the lodge
cards are open from game 2's start (`allowed`) and game 2 opens on a
`welcome` line instead of the hunt. The follower's game 1: 336 s, 81 taps
(the road, the hunt and the lodge 192–213 s). **THE ROAD IS DRAGGED, AND
JOINS THE VILLAGE** (`Scenarios.pathTiles` / `roadAt`, the `path` rule in
`Scenarios.RULES.prologue_1.strict.sites.road`, `Prologue.roadLine` /
`roadLeft` / `roadLaid` / `roadPaved` / `roadCost` / `roadRing` / `dragHint`,
`DRAG_HAND_MS` / `DRAG_CYCLE`, `R.drawGuideDrag` — operator, build 199, on a
phone shot of one ringed tile between the camp and the hall: "we don't want
them to just stick a single individual road in front of the town center …
have the road stretch between two or three locations cause then we also teach
the player how to click and drag … longer road looks better but it also
connects two or three different buildings"): the line is the straight run of
open ground from the map's `roadFrom` to its `roadTo` (row 20, x 16–20, five
stretches), on an edge of the lumber camp's grove, along the hall's south
side and on the farm's bush — "While they work, drag a road from the camp
past the hall to the farm." Its price is the whole line's (`roadCost`, the
stretches still to lay; 50 wood, 25 stone), held until it is in. Armed, the
ring is the LINE: a ground ring at each end of what is still to lay (the far
one `groundRings`' second), gold dashes marching between with an arrowhead
where the finger lifts (`R.drawGuideDrag`, from `R.draw` after the road
sparks, ink under gold at the device's pixels, clipped to the board, still
under reduced motion, put away while the player's own drag shows its plan),
and the hand showing the DRAG almost at once — `DRAG_HAND_MS` (900) of quiet,
never the game's idle wait, since nobody reads "drag" off a ring — resting on
the near ring, pressing, sliding along the dashes, lifting, fading
(`DRAG_CYCLE` 2.4 s), never over a finger already down (`UI.pointers`). The
look brings the line out by its middle and counts it in view only with both
ends open (`_look`'s `to`). Every stretch goes on the line until the whole
line is laid, as a site or a road (`siteRefusal`'s `path`: code `'lesson'`,
"Lay the road along the line Mira shows you."), so a drag that wanders lays
the line and spends nothing on the wander; a tap lays one stretch and the
ring moves to what is left. The beat's deed is the whole line laid
(`roadLaid`), its result every stretch a road (`roadPaved`), and
`roadboost` says "The camp and the hall now work 10% faster." The follower
drags any ring with a far end (`READ`'s `to`, `run.drags`). **THE BUILD CHAIN CLOSES
ANOTHER PANEL FIRST** (`Prologue.buildDoor`, asked by `buildRing` and
`lineRing`): with the hall in hand after a training, the Build tab only
folds the hall's panel and the menu never opens, so the guide rings the
panel's ✕ (`#panelClose`) before the tab whenever anything but a villager is
selected — the road beat rang the tab for good without it.
**THE BRIDGE, THE SCOUT AND THE GATE** (game 2's defences, `Prologue.LINE` /
`nextLineTile` / `lineSite` / `lineDone`, `sendScout` / `SCOUT_PACE` /
`_scoutTick` / `watch` / `wallView`, `gateWall` / `gateRing` / `openRing`;
tests/prologue.mjs `andItsThreeWallSectionsCloseTheLandBridge`,
`andItLaysTheWallASectionAtATimeUntilTheBridgeIsClosed`,
`thenAScoutComesToTheWallAndFallsToTheTowersArcher`,
`thenASectionIsCutIntoAGateAndOpened` — operator, build 187: "get them to
place it and then place the wall next to it, and then another wall. It shows
a completed wall. Then show an enemy coming to scout and getting shot at by
the archer. This gives the basic premise of protection. Then maybe teach the
player how to build a gate out of a wall and why this is helpful. THEN we can
move on to the Town Center upgrade"). **THE TOWNS HAVE ROADS** (build 205 — operator: "add a few premade stretches of roads … between the buildings so it feels more like a lived in town"): a journey map's `roads` (straight runs `[x0, y0, x1, y1]`, `tools/scenario-maps.mjs` KEEPs them) are laid by `Scenarios.populate` as finished roads (`S.map.roads`) on open grass no building stands on — games 2 and 3 carry a few, at the hall's level like every road (earth in game 2, the via in game 3); game 1 carries none, since it teaches the road. **THE TOWER STANDS ON THE NECK** (build 205 — operator: "Let's build the tower on the neck of the land … I did it already on this one and now the game is stuck"): `towerSite` is the line's west tile (`wall1`, 19,14), and any tile of the line a building of the player's already takes (`Prologue.lineTaken`) is the line's — the wall beats ask only for the tiles still open (`lineNeed`), `wall3` is passed over when two close the bridge, and the praise that closes it says so; a tower set on any line tile never strands the lesson. Six beats where one stood: `wall`,
`wall2`, `wall3` lay the three sections of the land bridge (the map's
`wall1..3` marks), each asked the moment the last is laid and crewed, the
ring on the next gap BESIDE a section already down; a section with nobody on
the whole line asks for hands (a builder on the next stretch is no idle site —
`unbuilt()` reads a wall, gate or road site with a hand on a same-kind site
within 6 as attended, since the work order walks him on); `wall3` waits for
the finished line. `scout` asks nothing: one light raider of the wild country
(`G.spawnBarb`, hostile to the player's works alone, `SCOUT_PACE` 0.6 of his
pace) comes out of the wood beyond the bridge (`scoutFrom`), the view brought
onto the wall (a ringless line's `look`), his ground lit while he comes
(`Prologue.watch`, read by `G.updateVisibility`), and he batters the closed
wall while the tower's archer shoots him down; with nobody on the tower he
goes home after `SCOUT_DAYS` (4), so the lesson never waits on a fight that
cannot happen. `gate` rings a whole section of the line (never a dented one: a
villager in hand tapping it would be sent to mend it), then its panel's Build
Gate — "A gate opens for us, never raiders" — and `opengate` the lever, since
a player's gate is born shut. The stores pay for it all (`start` wood 420,
gold 55). **WHO**: `neo-prologue` (`{v, at, veteran, done, skipped, tunic}`) is
decided once: a device with any trace of earlier play (`Screens.gamesFounded`)
is a veteran and never sent; `?prologue=reset` forgets the record,
`?prologue=0` is off, and an automated browser meets it only with
`?prologue=1` or `reset`. **THE TITLE** wears one BEGIN ("The First Fire · 1
of 3") and a small "Skip the journey" (two taps; `skip` writes the record);
New Game, the board, the cards
and the Store are put away (and Load, which lives in the Settings since build
224, is not offered there). **THE BEGIN PLATE IS THE SETTINGS PAGE'S LIT PLATE** (tests/prologue.mjs §2c
`theBeginPlateIsTheSettingsPagesLitPlate` — operator, build 206: the gold
plate was "hard to read … looks bad relative to the logo … inviting the player
to click and play is essential"; a wordmark in the logo's own 3D lettering over
a blue ribbon was then "too large, looks too much like the logo … busy …
amateur. Do some research"; then, of the menu: "rebuild to something that
looks intuitive and clean. Re-review the settings menu because I really like
that"). The research's rule: the logo is the hero, the play button the
strongest BUTTON, and every menu ONE component (a player builds a map of it).
So BEGIN wears `TitleScreen` kind `'lit'` — the plate New Game wears after the
journey, the settings page's chosen tab (**THE TITLE WEARS THE SETTINGS PAGE'S
PLATES**, below) — full width and the tallest (64px, 56 on a short window),
"Begin" in cream Cinzel caps (22px, 20 short), "The First Fire · 1 of 3" in
small caps under it, a soft warm light breathing round the plate (`.bglow`,
opacity only; reduced motion keeps it still); "Skip the journey" is a quiet
line of small caps, never a web link. Measured at six sizes: the one lit plate
and the biggest, the name 4.5:1 on the plate, both centred and clear of the
plate's lines, balanced, the name on one line, the word under half the logo's
height. Do not bring back a picture wordmark, a ribbon, an ember face or a
carved plaque. The next world is founded BEHIND the title in place of
the demo (`Prologue.preload` from `Screens.onTitle`, `holding()`), so BEGIN
opens that very world, its ground and art already asked for. **THE WORLDS
ARE DATA** (`SCENARIO_MAPS[id]`: 38 rows of `#.T~rb^g,:_x`, the halls, the
people, animals (`still`: grazing in place until frightened), buildings,
`ruins` (none on any journey map: **THE OLD HOME BURNED OFF THE MAP**
below), a relic (none since build 184), the camera and the glide, and the
named `marks` the guide points at) **AND RULES**
(`Scenarios.RULES[id]`: the stores, the hall's storey, its levels' price,
days and support, the build menu, the win, the draft, a stock multiplier):
`G._scenario` hands `Scenarios.gen` and `populate` to `G.newGame` in place of
the generator and the rolled start, `apply`/`restore` patch the hall's
storeys over CFG only while that world is live (restored at the top of every
newGame and loadJSON), `S.scenario` rides the save. **The berry bush the
guide names IS a berry bush** (`R.fertileKindAt`, a pure function of the
tile — pinned): re-check the marks whenever a map is redrawn, and rebuild
with `node tools/scenario-maps.mjs` (`--check` is the contract's). **THE OLD
HOME BURNED OFF THE MAP** (operator, build 183, on a game-1 screenshot: "it
doesn't make sense to build a new villager next to the burned out village …
the survivors of a clan that was attacked by another clan. Tiny dread, not
too much over explaining"): no journey world lays `ruins` or their rubble
ground (`noJourneyWorldOpensBesideABurnedVillage`). Game 1 OPENS ON THE NEW
LAND (operator, build 191: "Rewrite the first line to something like, 'We
have arrived in an untamed world. Send our people to gather food so we do not
go hungry.'" — fitted to fifteen words: "We've arrived in an untamed world. Send
people for food so we don't go hungry.", `andOpensOnAnUntamedWorld`), and the
burned home is its LAST word, the hook ("Our first fire burns, chief. May the
clan that burned our home never see it." —
`andHerLastWordNamesTheClanThatBurnedTheirHome`); game 2's riders are "not
the ones who burned us", and game 3 opens on that clan ("Chief …, the clan
that burned us lives across the river. Today it ends.") and ends on it.
**HER LAST WORDS ARE THREE CARDS** (`Prologue.endLines` / `_endSay`,
tests/prologue.mjs `andHerLastWordsThankTheChiefAndSendThemOn` — operator,
build 203: "maybe Mia comes back and says congratulations chief … you're free
and you won't have to be chased out anymore … then we wanna send off now you
know the basics future games will allow you to explore and build new villages
and advance new technologies"): "Their hall is ash. The clan that burned us is
no more.", "Congratulations, Chief …! We are free. No one will chase us out
again.", "You know the basics now. Future games let you explore, build
villages and advance technology." — each held for its words' reading time
before the end screen (games 1 and 2 keep their one line and 3.4 s); the
`hall` beat asks "Destroy their hall! Protect our clan for good and secure
our valley home." Nothing more is explained. **SHE CALLS THE CHIEF BY NAME** (`Prologue.named` /
`hail`, tests/prologue.mjs `gameTwoOpensOnTheChiefsName` and the follower's
`andMiraCallsTheChiefByTheNameTheyChose` — operator, build 200: "Whatever the
player names themselves at the end of level one, can we dynamically insert it
into this first text box in level two as well as maybe sprinkle it throughout
a few other places in level two and level three"): the name chosen after game
1 (`neo-chief`; a rename on the Settings page writes it there too) is said in
game 2's welcome ("Welcome back, Chief Tester."), the wall's praise after the
scout, the hall's gathering line, the hall's end; and in game 3's opening, Army
1's praise, the strike on their hall and the end. Lines and praise may be
functions (`_praise` resolves one). With no name chosen she says "chief" —
never the stand-in `chiefName()` offers in the box — and a name typed with the
title ("Chief Rob") is not hailed twice. Every line that carries it is measured
holding a two-word name inside her fifteen words. **THE
BUILD MENU IS DISCLOSED** (`S.allow`, `Scenarios.allows` / `unlock`): what
the lesson has not reached is HIDDEN, never greyed, a card it unlocks wears
NEW, and game 1 opens with no menu at all (`body.pro-nobuild`). **THE
SCRIPT** (`Prologue.SCRIPTS[g]`) is beats — a line of fifteen words or fewer
with ONE instruction, a face, a goal for the card's task line, `when` (held until true;
its `hold(coming)` line says what it is short of — "A house needs more wood.
Gather it at the trees.", and once every hand is on it "… It is coming in."),
`ack` (the ORDER given: the line answers the order, never its result),
`site`/`hands`/`handsText` (a works still short of builders), `wait` (the
world at work), `done` (the result: the next beat), `praise` (said in the NEXT
line's first words, never a line of its own), `auto` (the last word only),
`ring`/`taps` (the pulse and the idle hand's taps), `on`, `unlocks` (a card
opened when the beat is done, said or passed over), `skipIf`,
`gather`/`gwait`/`cost` (a saving beat and its waiting line), `key`/`unit`
(the building a beat raises or the unit it trains: its price is the goal a
`hold` line is short of) — and two
ASIDES said over a beat (no builder on a site; the rival's riders, the
world's news, `quiet`: said only at a quiet moment, let go after
`QUIET_MAX`, keeping the beat's ring, never while a card has the floor). It
runs on the SIM's clock (`simTick` from `G.simStep`), so the harness plays it
as a person does. **THE RING POINTS AT THE GOOD THE LINE NAMES**
(`Prologue.need` / `naming` / `_keyOf`, `gatherRing`'s `named`;
tests/prologue.mjs §2e and the follower's `andItRangTheGoodItsLineNamed` —
operator, build 185: "after it asked you to build a house it seems like it
then says collect berries, but it points you to the wood so it's
confusing"): the train beat read its price off `CFG.UNITS`, which carries
none (a villager's price is the hall's train line, `trainPrice`), so
`need()` fell back to "food if food < wood, else wood" — and right after a
house, wood is the smaller pile. A held line's good is now the beat's own
price (`goalCost`: `cost`, `key`, `unit`, else the hall's next storey —
never the hall's for a building beat), the good a line names is KEPT while
it is still short (two goods short by the same share traded places with
every load home, the ring hopping under one line), the view remembers it
(`v.good`) and its ring and taps send hands to THAT good (never `spread()`
under a line naming one), and once it is in, the line naming the next is
said at once (the view's key carries the good). **THE TOP BAR ANSWERS THE
DEED** (`Prologue.flutter` / `_chipWatch`, `S.pro.fl` / `h0`; §2e — the
same ruling: "once you start collecting berries or chopping wood or mining
the stone give a little gold flutter around the resource bar … for that
icon … do the same thing as well for the house and then give a little
flutter around the population"): the first of each good a journey game
brings home flies to its counter (`fly`) and the chip flutters gold as it
lands — a gold ring hugging the chip that breathes out and fades, a dozen
star sparks fluttering off its edge, the number flaring gold (CSS at the
screen's own pixels, nothing raster; reduced motion keeps the ring alone) —
or at once when the hand is off the screen; the people chip flutters for
the first house finished (its room) and the first villager born, once
each a game. What was answered rides the save (`S.pro.fl`), so a Continue
answers nothing twice, and a save from before build 185 answers nothing.
**AND IT IS SEEN** (operator, build 191: "Make the gold that appears around
the resources when they're collected a little more obvious, and last a
little longer. We really want to connect what happens in the game to the
resources in the top bar"): the ring is 3px with a halo behind the chip and
breathes twice over `FLUTTER_MS` (2.8 s), sixteen sparks are thrown farther,
the number stays gold longer; `flutter(chip, true)` — the homestead's two
chips and the first newborn — breathes three times over `FLUTTER_BIG_MS`
(3.6 s) with a second wave of sparks. **GAME 1 SAYS WHY, BEFORE AND AFTER**
(the same ruling: "Give instructions before and after, especially on this
first game"): it opens "We've arrived in an untamed world. Send people for
food so we don't go hungry." (**THE OLD HOME BURNED OFF THE MAP** above);
the house is what shelters people; the bond line says it in numbers
("Beside a home, a farm grows 10% more food. The home fits one more
villager." — `theFarmBesideTheHouseBondsAndMiraSaysWhatItGives`); the train
beat says why ("More hands gather more", its held line `trainLine`: "Next,
gather food at the berries to train a new villager."); a NEWCOMER beat of its
own, happy (`excited`), meets the first villager born ("A new villager joins
our clan! More hands for food, wood and stone." —
`aNewVillagerIsMetWithAHappyLineOfItsOwn`) before the hall's gathering
("Next, a bigger hall. Gather the food, wood and stone it needs.") and the
raise ("Tap the hall, then Upgrade. A bigger hall, a stronger clan.").
**THE CARD LESSON PLAYS MASTER BUILDERS** (`CFG.PROLOGUE.PICK`,
`Deck.prologue`, `Prologue.deckPick`; tests/prologue.mjs
`andItIsMasterBuilders`, `gameTwoPlaysMasterBuildersBeforeTheBarracks` —
operator, build 191: "For game 1, make Master Builder the default card. It
fits perfectly with the Level 2 hall being built … If we don't have a
specific card we play for a specific reason in game 2 … we could rely on
this card for the teaching"): game 1's win pays Master Builders (a Bronze
card, so 0018's `grant_prologue` takes it as any of its tier — no
migration); game 2's card lesson comes after the road and BEFORE the
barracks, names the card when held ("Cards can help. Play Master Builders:
our next buildings stand at once.") and `deckPick` takes it first, so the
barracks, range and tower stand the moment they are placed; a device that
holds none plays any card as before. Since build 196 a line of its own says
what a card IS before the play ("Cards are gifts our wins bring. Each one
helps once, then it is spent." — `cards`, the operator: "I know we already
teach about cards but just make sure that that is sort of well explained"),
and game 2's win pays IRON LEGION (`CFG.PROLOGUE.PICK[2]`, an Iron card, so
0018 takes it as any of its tier), which game 3's battle plays: six champions
out of the hall to join Army 1. Then **WHY A BARRACKS** (`danger`, the
same day: "add a little more context … these are dangerous times … If it
can't fit on 1 card, maybe we expand to 2 cards"): "Dangerous times. Wolves,
raiders, or the clan that burned us may strike.", then "So we need soldiers.
Build a barracks to train them." (`andTheBarracksLineSaysWhy`).
**GAME 2 MENDS, ASKS A GREY BUTTON, AND KEEPS TO ITS SIDE OF THE WALL** (the
same day, three rulings; tests/prologue.mjs `thenTheScoutsDamageIsMended`,
`aGreyButtonIsTappedAndSaysWhatIsMissing`, `andNoGatherRingPointsPastTheWall`):
right after the scout falls, `mend` ("teach the player how to repair a wall
by clicking on the wall that is on fire") rings a villager, then the most
hurt section (`Prologue.hurtFort`), and holds until it is whole — passed
over when he landed no blow. Before the hall's gathering, `greyed` ("teach
them that they can click on greyed out things and then see a notification
about what they're missing … right beneath Mira") rings the hall's grey
Upgrade; a tap on any `#panel .cant` is the deed (`_greyAt`, a capture
listener), and the refusal now NAMES the shortfall for everyone:
`Bld.canUpgrade` carries `short` (`Bld.shortfall`: "123 wood and 5 stone")
and the panel toasts "Not enough resources: still needs …", under her card
like every toast. And every gather target the guide picks (`workFor`) is on
the HOME SIDE of the player's wall line when that side holds any
(`Prologue.homeSide`: a flood from the hall's doorstep with every wall and
gate of the player's — built, rising or open — as solid; "this instruction
sends someone to build north of the wall we just created … send them to one
of the bushes inside the players territory").
**THE GUIDE ANSWERS A TAP WITHIN A SECOND**
(`_phaseOf` / `_viewOf` / `_show`, tests/prologue.mjs
`andEveryTapWasAnsweredWithinASecond` and its game 2 and 3 twins — operator,
build 181: "…can take between two and three seconds to pop up … long enough
for me as the play tester to wonder if it was broken … shoot for a second at
Max … If that requires some tweaks to the architecture, please go ahead"):
the first runner waited on RESULTS (the first berries home, the house
standing, a villager born) and said three-second praise lines between, so
most taps were answered by nothing for 2–21 s. Every sim tick now asks the
beat which PHASE it stands in — `held`, `gwait`, `ask`, `hands`, `wait` — and
the view (`_shown`: line, face, ring, taps) changes the tick the phase does,
so a deed and its answer share a tick; an order holds `ACK_HOLD` (1.5 s), so a
soldier between two raiders never flickers the line back, a gathering beat
asked again says why (`gatherLine`: "A villager is idle. Put them to work."),
a march onto raiders in the fog is the order the raid line asked for
(`attacking`), and a tap toward a tally ("Soldiers 2/3") is answered by the
tally. The contract's follower holds the real loop's sim, taps only the ring
as DRAWN after a reaction time and once the camera has settled (the hand's
taps only after the hand's six seconds), and counts a glide's real time
against the second: every tap of all three games is answered. **AND IT
LEAVES A PAUSED WORLD STILL, AS THE REAL LOOP DOES** (build 182 — CI read
game 3 "lost to the rival's Wonder" at ~1050 sim-s with the player's own
standing since ~250): a raised Wonder's marvel pauses the world for 7 REAL
seconds before the run is called, and the follower stepped `G.simStep`
straight through `S.paused`, so a fast runner simulated ~800 s inside the
victory beat and the rival's Wonder landed first. A paused world (the
marvel, the deck's sheet) is now waited out in real time and the follower's
clock runs on through the wait; that game 3 was won at ~250 s (the battle
since build 196, at ~500 s). A ring drawn past
the screen's edge is BLOCKED there, like one under a bar — but for the beat
its target is sliding in (a build card the guide is scrolling into the menu,
the deck's sheet rising from below: an animation running on it or round it,
`document.getAnimations()`), and a check asked by two games keeps both
answers (`ck` numbers a repeat). The rings follow the game's own doors:
the Build tab → the card (brought into the menu's view until it is seen
there, `_cardInView` → `UI.cardIntoView`) → the ghost seated on the authored site → ✓; the deck → a
card that plays at once → Play (nothing while it is in the air); a soldier,
then the raiders, the view carried to them once a line (`_look`; a touch
cancels it). An idle hand's work is the good the goal is shortest of,
counting the hands already on each (`spread`). **THE GUIDE NEVER POINTS
WHERE A TAP CANNOT GO** (tests/prologue.mjs §2b — three faults the bot found
playing at a person's pace): a ring is in view only where
`document.elementFromPoint` finds the world canvas and neither the goal
tracker nor the guide's card stands over it (`_open`; a scout's mark under
the minimap was "seen", and a tap there moved the camera and sent nobody);
**AND A RING STANDS ONLY WHERE A TAP CAN LAND** (`_look` answers whether it
may stand, `_stale`, build 181 — the bot found a villager ringed under the
hall's panel the moment "Upgrade" was pressed, and two taps there called the
upgrade off through its Cancel): a target under the panel, the minimap or a
bar is not ringed until the look has glided it into the open, asked again
when the line, its target or the SELECTION changes (a villager selected opens
a panel over the ground) and every `LOOK_MS` while the target stays covered
and the camera is where the last look left it (the camera is the player's
the moment they move it); a target the camera cannot bring out is ringed
where it is. A line whose deed is done or whose order was just given rings
nothing until the next tick says the next line (a ✓ flashed the ring back to
the Build tab), the idle hand points only at open ground, and the guide
never rings a hand at a works or a station, nor the hand already in hand (a
tap on it lets it go — game 2's farm looped there);
the ✓ is rung only while the ghost's verdict is good, a ghost a slip moved is
pointed back to its site (a tap jumps it there), and a placement armed afresh
seats again; the idle hand's arrival shows the target once more wherever the
camera went; and the toasts step below the guide's card or its strip
(`_toastStep`, `--pro-h`). **THE CARD STAYS AT THE TOP AND CARRIES THE TASK**
(`Prologue._seat` / `_task` / `_fitTask` / `_cardOver` / `_mapStep`,
tests/prologue.mjs §2f — operator, build 186, with two phone shots: "The
instructions keep changing from the bottom to the top. Since the build menu
is in the bottom, let's fix the instructions to the top … instead a separate
gold tag for the task (e.g. Build a Wall) … incorporate that into the image
text … The key is not to make the instructions any taller … the 'New' tag in
the build menu is cut off"): ONE SEAT under the top bar (and under the
rival's wonder banner while it stands) — a phone's whole width, a desktop's
420 at the left, a phone on its side 44% at the left — never moved to clear
a target. The look brings what a line points at into the ground the card
leaves open (beside a narrow card, else below it, each landing tried where
the clamped camera can really go), and it asks of where the card SITS,
shown or not (`_cardOver`): asked of the card's display, a card folded over
its target vouched for the ground and nothing moved — on a phone on its
side the card and its strip both stood aside and no line showed at all. A
target the camera cannot bring out folds the card to its strip while it
lasts (the strip too, if it covers it). There is no tracker: the card's
header line, where her name stood, carries the goal — "Deed" or "Deed: Food
30/50 · Wood 5/30" (`buildGoal`), each good drawn with the top bar's own
icon (`TASK_IC`, a drawn house for the hall's support), at exactly the
height her name took (12px + 4.5px), so the card is no taller for it; it
never wraps (`_fitTask`: the goods already in give way, then the type steps
down, then the diamond goes, then the goods close up, then the deed is cut);
on the operator's 430px phone no deed of the journey is cut short. Her name
is a gold plate on her portrait's frame, the fold arrow (▴) at the card's
foot so the line has the margin. FOLDED, the card is a strip in its own
corner — her portrait and the same task line, ▾ to open it where it was. An
OPENED MAP over the card's corner stands below it (`--pro-map`, read by
#miniWrap and #miniToggle), and back in its corner beside the strip. A build
card is ringed from the moment the menu opens, riding in with it from past
the screen's edge, but never while its middle crosses the strip of the bar's
own wood between the menu's edge and the screen's (`_resolve`): a tap there
landed on nothing (and held to the menu, the ring came a second late). And a card's NEW tag is whole: the
menu reaches 6px up into the bar's padding and its margin takes the 6px
back (`#buildmenu`), since a scroller clips at its padding box. **MIRA** (`Prologue.NAME` /
`FACES` / `_warmFaces`, `assets/ui/mira/`, tests/prologue.mjs
`herNineFacesAreDrawnAndEveryLineWearsOne` — operator, build 181: "Swap the
image of the village elder for a younger woman … pretty but not aggressively
beautiful or sexual … think of someone like Pocahontas … double or triple the
number of images"): the guide is the clan's young storyteller, nine faces of
ONE PixelLab portrait (neutral, pleased, concerned, point, excited, thinking,
proud, surprised, determined — each an edit of the same master, so she is the
same woman in every one): 128px masters and their Scale2x doubles, palette
PNGs with hard alpha, shown at 64/56/48 CSS px and fetched when a journey
world is founded. The code keeps the old ids (`#proElder`, `#proMini`); the
player meets Mira. **SHE IS EUROPEAN** (operator, build 182, on the first
portrait: "looks Native American … focus more on European ancestors
somewhere between Scotland, France, Italy, and Greece" — the clan's third
age is Rome's legions): an auburn-haired Gaulish girl with a braided crown
and freckles, a terracotta mantle with a Greek-key border pinned at the
shoulder over a cream tunic; same age, same warmth. Redrawn under the same
file names, so `FACES` carries its own step after the art's version
(`?v=<ART_V>.2`): a device that held build 181's faces fetches the new ones
and no other picture is fetched again — redraw her again and step it again.
**A LESSON OPENS CLEAN** (`Prologue.onScreen`, tests/prologue.mjs
`aLessonOpensWithTheMapFoldedAndTheTipsPutAway` — operator, build 182:
"Start with the map hidden / collapsed … it makes things confusing to have
it open … Start with the villager instructions hidden too … keep everything
as clean as possible"): every journey world opens with the map folded
(`UI.setMiniCollapsed(true)`), the top bar's map
button bringing it back; and the unit tips start put away for EVERY player
now (`UI.helpHidden`: `neo-unit-help` '0' shows them, '1' or never chosen
hides them) — the panel's ℹ️ shows them and the choice is remembered, so a
player who asked for them keeps them, in the journey too. **ONE VOICE** (`Prologue.quiet`, asked by `G.log` and
`G.foeNote`, tests/prologue.mjs §2d — operator, build 181: "cut the amount of
notifications down by like 70% … they clash with the instructions"): in a
journey world the world's news goes to the chronicle (`S.log`) and is not
toasted — a builder wanted, a spent tile, a finished building, the hall's new
storey, the relic's find, the rival's intel — and the villager panel's Build
hint stays silent (the guide rings the card). Never quieted: a refusal to the
player's own order (`G.log`'s `refusal`, and every refusal ui.js toasts
itself) and what the player must act on that the guide does not say (`KEEP`:
a death, a famine, a desertion, the rival's monument and its rise, a hall
fallen, and an attack — but the scripted raid's while the raid line is up,
and game 2's scout's while his line is). **AND THE LINE TOOL SAYS NOTHING
OVER HER** (`Prologue.toolQuiet`, asked by ui.js — operator, build 187: three
wall sections said seven things over her line): in a journey world the Wall
and Road tool's arming instruction ("Drag along the ground…") and the line's
summary ("Wall line: 1 section — builder en route…", "…needs a builder") are
not toasted (her ring shows where, her `hands` line asks for builders), and
the seal warning ("Your town is walled in…") is hers while her own `wall`
line asked for the closing stone; anywhere else, all of it as ever.
`foeNote`'s roll is drawn whatever is shown, so a seed's rolls stay where they
were. Measured on the bot's three games: 20 toasts → 1 (a card's own result). **THE NEXT GAME WAITS BEHIND
THE REWARD** (`Prologue._armNext` / `_preNext` / `endGame` / `asEnd`, tests/prologue.mjs
§3–4 — the brief: "preload the next map: under 1 s on a desktop, under 2 s on a
mid-range phone, measured"): founded at the press, the next game paid its founding, art,
bake and opening ground behind a plaque (4.3–5.4 s desktop, 8.3–8.8 s on a 4x-throttled
phone). Once a journey WIN's reward card has SETTLED (`DeckScreens._ready`, never while
it rises or flies; `NEXT_AFTER_MS` 900, `NEXT_WAIT_MS` 8000), game g+1 is founded
behind the reward screen exactly as the title holds one (`found(g+1, true)`: still,
unplayed, `holding()`), `G.frame` prefetches its ground behind any screen while
`Prologue.holding()` and bakes it in 12 ms slices there (6 elsewhere), and "Continue
the journey" (`journey()`) opens THAT world (measured 10–120 ms for a reader; about 1 s
for a desktop press 0.3 s after the doors appear). Its bake still waits for the counted
art, as a founded run's does: baking beside the people's strips was measured SLOWER on a
4x phone (the two share the thread, and the strips are what the press waits on last). The
finished world is KEPT (`_endS`) for what the reward screen still asks of its run: the
way back from the collection or the board re-shows it under `asEnd` (the global `S` is
the finished world for that one synchronous call), and a door's telemetry names
`endGame()`. Never after a loss, the last game or an opening; leaving the reward screen
(but for its two detours) lets the finished world go. **ONE CLAN, ONE COLOUR**: the
journey's tunic is rolled once and kept in the record (`tunic`), so each next game finds
its people's strips already dyed. And every journey world entered is BEGUN (`_began !==
S`): a game opened from the reward screen never passed the title that cleared the old
flag, and opened with no start telemetry and no glide. **THE ENDINGS**: a hall win
holds the end screen for Mira's last word (`holdEnd`), and after game 1
asks "What should the people call you?" (the chief's name, `neo-chief` and
`Backend.setChiefName`); each WIN pays ONE card of its game's tier, once per
player ever (`Deck.prologue`, `CFG.PROLOGUE.CARD` Bronze / Iron / Imperial,
`pro:N` in the ledger, the cloud op `prologue` → 0018's `grant_prologue`);
the end screen's doors are the journey's (`endRow`: Continue the journey /
Play a random world; after game 3, Your own world; a loss, Try again, which
founds that world afresh — a lost game 3 still earns the ordinary defeat card
by its deeds); every journey win is held off the world board
(`Screens.boardHold`), without a word said under its score (build 192: a
journey win's end screen is the score and its doors; a loss keeps its one
line, the reason and "Try again"). Game 3's draft is explained by Mira in one line
(`#proDraft`), never the old help panel, and the rival's intel is not posted
over a journey game (`Cards.announceRival`). Game 3's clock is the
battle's (**THE RECKONING** below). **THE WINDOW TRAP AGAIN**: the old game
3's raid never spawned while it asked `window.G` (a script const —
undefined); ask `typeof G`, `typeof UI`, `typeof Units`. **0018 MUST
BE PASTED BEFORE THE PROLOGUE GOES LIVE, AFTER 0016 AND 0017** (re-pasting
0008/0012/0013/0016/0017 narrows the telemetry kinds or modes again — paste
0018 after any of them), or every journey row and card is refused. 0017 (the
retired first game's server half) stays in the repo: 0018 builds on its
checks, and the dashboard's First game section reads it.

**THE FIRST FIRE IS FIVE MINUTES; ITS OLD MIDDLE OPENS GAME 2** (build 256 —
the operator, from ~120 new players: "Game 1 runs ~22 steps and 7.8 min median vs
a 5 min target; only 22% of starters win it … Keep only what's needed to raise the
hall to level 2 … Move lumber camp, quarry, roads, hunting, the lodge, rally points
and any other steps into the opening of game 2"; tests/prologue.mjs). THIS
SUPERSEDES the paragraphs above that put the farm and its bond, the lumber camp,
the quarry, the rally, the road and the hunt in game 1: those beats are game 2's
opening now. **GAME 1 IS EIGHT BEATS**: `open` (berries), `wood`, `stone`, `house`
(one tap — below), `train` (its praise "A new villager joins us!" is the old
`newcomer` line), `feed`, `grow` (the hall's gathering) and `raise`. The stores
hold the house's wood and most of the villager's food (`start` 60 food, 30 wood);
the hall's storey is 200 wood and 110 stone (`Scenarios.RULES.prologue_1.tc`;
250 until build 259 — the operator: "for the level 1, it's still a bit slow").
**FOOD BUYS HANDS** (build 257 — the operator, on the hall's wait: "we're slam bam
up to this point, but now we're just sitting and watching. Food shouldn't be a
requirement for the hall. How about using the time to create new villagers and
send them to increase the amounts they're collecting"): the storey asks no food;
`feed` sends the newcomer to the berry picker ("Food trains villagers. Send the
newcomer to the berries too.", done at two pickers, `Prologue.feedRing`), and the
hall's gathering is a LOOP — whenever the food is in, the tip rings Train Villager
(`spareHands`: the price and a day's bread for the mouths already fed, never a
famine), the newcomer is sent for wood or stone by the gather line, a hand left
idle by a spent tile is put back to work, and between them "The berries will pay
for our next villager soon." The beat FEEDS (`feed: 2`, its `cost` is
`Prologue.feedCost`: the hall's price and, while the town has `room()`, one
villager's food): an idle hand goes to the berries while fewer than two pick them
(`spread`), and the gather line names food as what trains villagers. A gather beat
that opens with every hand already at work holds its own line for its reading time
(`readMs`, the toast's rule) unless the player acts — replaced on the next tick by
the waiting line, the instruction flashed unread — and the waiting line says
"Good." only when the player did something. Measured with the follower: the wait
went from two silences of 56 and 59 s (5 villagers) to a tap asked at least every
23 s (8 villagers), 184 s of play and 46 taps (was 203 s and 31); at build
259's 200 wood, 162 s and 45 taps, the longest gap still 23 s;
`andTheHallsWaitAsksForATapAtLeastEveryHalfMinute` holds it to 30 s. Each
good is gathered within `r` of its mark (berries 3, forest 2.5, stone 2.5): no
mark is felled bare, no site is kept, no `tileStock`; game 1 shows no build menu
at all (`nomenu`). On `raise` the nearest hand is sent to the upgrade the moment it
is ordered (`Prologue.raiseHands`, once). Measured with the scripted follower (build
256): 193 s of play and 25 taps (was 336 s, 81); a person reads too, about five
minutes. **GAME
2 OPENS ON WHAT GAME 1 GAVE UP**: `welcome`, `lumber` (on its `grove` stumps),
`rally` (the hall's rally on the camp), `train2` (a second hand to it), `quarry` (on
its `rock`), `road` (DRAGGED along `roadFrom`→`roadTo`, the camp's door past the
quarry's, `strict.sites.road`; its praise says the tenth), `farm` (on `fieldSite`'s
picked soil beside the first house, its praise the homestead's food and room),
`hunt` (the `still` deer at `deer`) and `lodge`, then the map and everything after
as before. Its stores carry the extra price (700 wood, 175 stone, 100 gold) and the
hall's third storey asks 330 stone (was 100), so the grey Upgrade still has
something to say. **EVERY LINE ENDS IN THE DATA**: an auto line (`welcome`) sends
its `beat` row when it has been read (`{auto: 1}`), the last beat its own just
before the run ends (`{final: 1}`, from `holdEnd`), a build beat says whether its
ghost was the suggested one and whether it was moved (`sug`, `moved`, from
`UI.lastPlace`), and `hand` counts the hand's appearances only where it shows taps
(never a `gwait` or `wait` phase, never the road's drag demonstration) — the
dashboard read bond, newcomer, stations, hallnext, roadboost, raise and welcome as
"0% done" because no row ever said they were.

**ONE TAP PLACEMENT** (`Prologue.suggests` / `sugOn` / `sugText` / `spotFor` /
`_trySuggest` / `notePlaced`, a beat's `spot`, `UI.suggestPlace` / `_suggest`,
`R.drawPlaceGhost`'s breath; tests/prologue.mjs, tests/placement.mjs — the
operator: "the guide's hand had to show 89% of players how to place the house …
diagnose WHY placement fails on a phone"). THE DIAGNOSIS, recorded on a phone
viewport: the line named a place off the screen ("beside the berry bush"), the
chain was four taps (Build tab, card, the camera's jump, ✓), the ghost stood in a
grid of "not here" cells, and the tap every player tried first — on the house
itself — did nothing: only the 44px ✓ under it built. So: **A PARKED GHOST BUILDS
ON A TAP, FOR EVERYONE** — a press on the ghost that was already parked (`set`),
lifted without moving it more than `QUICK_SLOP`, confirms exactly as ✓ does (the
re-validation included); a drag still moves it, and a press on an unparked ghost
parks it. `PLACE_HOW` reads "Drag to place, then tap it to build". **WHERE THE
JOURNEY SUGGESTS A BUILDING** (game 1: every one; game 2: the first of each kind
this device places — `neo-prologue`'s `placed`), its build beat carries a `spot`
(a mark, or a function), and the tick that asks the line first sets the ghost out
on the nearest good ground to it (`spotFor`, a spiral to 4 tiles, `canPlace` with
`noCost`), PARKED, the menu folded, through `UI.suggestPlace`; the line reads "…
Tap to build here." (`sugText`) and the ring is the ghost itself. The ghost
breathes gold (`R.drawPlaceGhost`, a pure function of the clock; still under
reduced motion). A suggestion refused (its card not yet opened by the line's own
`on`) is asked again the next tick; let go with ✗, game 1 sets it out again after
`SUG_AGAIN_MS` (2.6 s) and game 2 falls back to the build chain. In game 1 the
nearest hand is its builder (a chosen builder is pulled off his work,
`Bld.place`'s `builderId`). Measured on the phone recording: the house built at
the first tap on its ghost.

**A BRAND-NEW DEVICE NEVER SEES THE TITLE** (`Prologue.fresh` / `_autoBegin` /
`skipFromGame` / `_skipGlideOn`, `Boot.hold` / `release` / `wait`, the record's
`began`, `#proSkipGlide`, `#btnPauseSkipJourney`; tests/prologue.mjs — the
operator: "~30% of brand-new players see the title and never tap New Game … splash
→ straight into game 1's establishing glide"). A device on its journey that has
never entered a journey world opens game 1 from `Prologue.onTitle` the moment the
title is first shown: the menu is hidden (`#scrTitle.t2auto`), the splash HOLDS
(`Boot.hold`) and fades straight onto the glide when the world opens
(`Screens.show('playing')` → `Boot.release`), or lets go onto the logo and the
plaque after `WAIT_SOFT_MS` (1.5 s) when the art is still on its way, never past
`WAIT_MAX_MS`; a world that never opens gives the title back after 26 s. Every
device that has entered one (a reload mid-game, a returning player) meets the
title as ever. An automated browser meets it only with `?prologue=new`. **SKIP
STAYS REACHABLE**: a small "Skip the journey" link over the glide and the first
line (`SKIP_GLIDE_MS` 12 s) and a quiet plate on the pause menu's Game tab while a
journey world is played, both two taps, both `skipFromGame` (the journey skipped
for good, the world left as a walk-away, its crash-net copy dropped, the title).
The sound waits for the first tap (**THE FIRST GESTURE**, below). Measured from
navigation on a phone profile: playable at 10.5 s with no title, 12.4 s through
the title with BEGIN pressed the instant it showed; the First minute section
compares the real funnel, its title step carrying `auto: 1`.

**SPACE TO THINK** (`Prologue.SPACE` / `space()` / `_hintOpen`, the
praise's breath in the beat's advance; tests/prologue.mjs — operator, build
196: "We dictate pretty much every single button clicking game one in game
two we want to give them a little bit of space to determine what to do and
then in game three, we really wanna back off and give them a lot more space
… make sure that you're giving enough time and space for the player in
between actions"). Four dials a game, `{ ring, fresh, idle, breath }`: game
1 `{0, 0, 6000, 0}`, game 2 `{3500, 1500, 9000, 1400}`, game 3 `{8000,
3500, 14000, 2200}` ms. `ring` — a line's ring, and the look that brings its
target into the open, wait that long with no input before they show: the
player is left to find the way first, and once a ring has shown for a view
(`_hintKey === _viewKey`) the chain follows at once. `fresh` — the same wait
for a control the player has never met (`hint: 'new'`: the map button, the
rank chevrons, Tactics, a banner), shorter. `idle` — the hand's wait (game
1's old `IDLE_MS`), counted from the last input OR the last new line
(`_lastIn`). `breath` — after a deed its praise stands alone (no ring, no
hand, the goal ticked "✓ …") before the next line asks anything; game 1 says
both in one breath, and a deed with no praise of its own answers "Good." so
no tap goes unanswered. **THE FOLLOWER MODELS THE REAL HAND**: its `idle` is
`P.now() - P._lastIn` against `space().idle` — a "ring unchanged for six
seconds" model tapped before the game's own hand would ever have shown.

**THE RECKONING** (game 3, `CFG.MODES.prologue_3`, `Scenarios.RULES.prologue_3`,
`tools/scenarios/prologue_3.json`, `Prologue` from `arrive` to `hall` and
`_sallyTick` / `_hunt` / `regroup` / `campRing` / `healRing`;
tests/prologue.mjs §2 and §5 — operator, build 196: "teach about putting
units together like soldiers in front archers in the middle and siege
engines in the back talk about how you group up armies to create armies and
then talk about how you can send the entire army, how you can create
strategies for those armies in game three create a pitched battle between
the two villages … Focus on teaching them how to knock down walls attack the
buildings and then ultimately destroy the town center"). THE TWO TOWNS ARE
THE MAP'S: the clan opens grown (`storey` 3; four level-2 houses, a lumber
camp and two farms worked by hands the map puts on them — a unit's `work`;
a barracks, a range, a level-2 sappers' camp and a level-2 trading post; five
defenders and three archers; every yard's `rally` set on the field by the
hall, so the army stands together) across a river from the rival's walled
town (`rivalLevel` 3: ten level-2 wall sections, a gate, two towers, a
barracks, three houses, a farm, five defenders and three archers —
`Scenarios.populate` places the rival's own buildings and people once its
hall stands; its deer graze in the west, clear of the field the army marches
to, since a tap on a beast is a hunt — game 2's isle deer stood on the gold
seam and turned the claim into one). No quarry stands: the stores (1,200 food, 1,600 wood, 800
stone, 300 gold) pay the storeys, the workshop, the stable, the catapult, the
bridge and the war camp with about 180 stone to spare (build 202 — it was 560
and one caravan short, and the operator, raising more than the lesson asked,
met a bridge with no stone at all), and the trading post's lesson still buys
stone with wood. **SHE NAMES THE GOOD THAT IS SHORT, AND WHERE IT COMES FROM**
(`Prologue.needLine` / `howGet` / `byTrade` / `shortRing`, tests/prologue.mjs
`heldLinesNameTheGoodThatIsShort` — operator, build 202: "whenever you're short
a RESOURCE, the notification from Mira should be intelligent about what
RESOURCE you're short of"): a held line reads the beat's OWN price (`cost`,
`key`, `unit`; the bridge names `CFG.TERRAFORM.bridgeCost` — without one it
fell back on the hall's next storey, which asked wood); gold, which no hand
gathers, is named only once food, wood and stone are in; and the line says
where this world really has the good — stone or gold by trade at the
trading post where no rock stands within 18 of the hall or no mine stands
(the ring on the post's panel, "The caravan brings it soon." while one is
out), gold from the mine or the hall's own trickle (no ring), else the
berries, the trees, the grey rocks. The contract holds every held beat of the
three games, each good of its price short in turn, to a line naming THAT
good. THE MAKING READY: `barracks2` (the yard's
storey, said as the hall's own lesson — "Like our hall, our yards can rise";
operator, build 203: "show the upgrade of one of the military buildings … so
that we really reiterate that you can upgrade these buildings overtime" — and
a yard raised before she asks is still SAID, `barracks2told` / `range2told`:
an auto line when the beat was passed over unsaid, `S.pro.said` 0), `rankup` (three defenders to axemen by the gold chevrons —
**A SOLDIER RISES A RANK**), `workshop`, `trade` (wood for stone), `stable`
and two `riders`, `range2` and `longbow` ("You know the way": the same two
steps asked again with room to think), a `catapult`, a `sapper` and his
`bridge` over the river's narrows, a `warcamp` across it. THE ARMY, AS IT
IS REALLY MADE (operator, build 203: "before we group the army, let's play
iron Legion. Let's have the soldiers march over next to the rest of the army
… then let's click a soldier then let's group them up then let's save them as
army one"; `andTheLegionIsPlayedAndMarchedToTheArmyBeforeItIsGroupedAndSaved`):
`legion` (Iron Legion — game 2's prize, `CFG.PROLOGUE.PICK[2]` — six
champions land by the hall), `champs` (a champion, Group nearby —
`champRing`), `join` (a tap on open ground beside the host — `besideArmy`,
toward the champions, never on a unit, never over the river; done when two
in three stand within 5 of the host, `champsHome`), `group` (the soldier
whose Group nearby takes the most of the army — `groupRing` — held until the
champions arrive; done only with champions AND the host in hand,
`grouped`), `save` (Army 1; a champion left off the roster is folded in,
`joinLegion`, the card's promise), `banner` (the top bar's Army 1 calls them
all), `march` (a tap
on the field over the bridge; the march keeps THREE RANKS — soldiers lead,
bows follow, engines last, `Units.formationMove`'s rank 2 for a siege
engine). THE BATTLE, one doctrine a lesson under ⚔ Tactics: `sally` — the
garrison marches out of its gate onto the field (Chaos), `heal` — a hurt
soldier mended beside the war camp, `siege` — their wall broken (Siege; its
done counts sections against `S.pro.wall1`, taken when its line is said), `strike` — a tower that
shoots us, `yard` — their barracks ("Strike it before their hall"), `hall` —
their hall razed: the win. THE SCRIPTED RIVAL (`aiOff`: `AI.glance` and
`AI.daily` never run, so it keeps no eyes and builds nothing; its soldiers
neither eat nor desert — `G.applyFoodUpkeep` skips a scripted 'A') is moved
by `_sallyTick`: the army's first man over the river starts the sally (1),
the garrison walks out through the gate, then each takes the nearest of ours
(2) and `_hunt` re-marks any whose mark fell on the nearest of ours it can
SEE within 14 (Combat drops a mark the wall hides, and an 'A' unit with
`assault` set is handed to `Combat.aiRaidSeek`, which wanders under aiOff —
so `assault` is always false); a catapult of ours that Chaos turns on their
wall, gate or tower during the sally stands down, so the wall is left for
its own lesson; beaten (3), `regroup()` stands the army's Chaos down, walks
the hurt into the war camp's heal ring two to a tile (`campRing`: open tiles
within its reach + `WARCAMP_HEAL` - 0.45 of its middle) and gathers the rest
beside it. No reserve is held back: Strike ignores whoever strikes the army,
and a reserve that came out under it once cost the game. Their works stand
in sight from the moment the army crosses (`Prologue.watch`: the hall, the
breach, the gate and their barracks while it stands; the war camp's site
while it rises), so a siege or a strike is ordered on a building the player
SEES, and the town is charted from the start (`revealRival: 9`: every rival building
within nine tiles of its hall remembered in `S.map.seenB`). THE HEAL
(`WARCAMP_HEAL` 2, was 1.5; `UI.healWhere`): every tile touching a 2×2 camp
heals, a man standing off his tile's middle and the corner tiles included,
and the unit panel's Heal says "near hall or camp" while a camp stands (a
hull's "near Dock", else "near Town Center"). MEASURED with the follower
(the real hand, `SPACE[3]`): won by razing the hall in 499–503 s of play, 74
taps, every line said; game 2 393–400 s, 83 taps. A person reads, looks and
hesitates where the bot does not, so both land inside the operator's bands
(game 2 ten minutes, game 3 fifteen, two to five either way).

**THE GOLD RING ON THE GROUND** (`R.GRING`, `R.drawGRing` / `_gBand` /
`_gGlint` / `_gPic` / `drawGRingMotes` / `drawGRingBurst` / `gringTick` /
`gringSel` / `gringUnder` / `gringOver` / `gringGuide` / `drawGRingTile`,
`Prologue._gSet` / `groundRings`; tests/ground-ring.mjs — operator, build
188, on a phone shot of the journey's ring hanging over a villager: "pretty
generic, it just kind of floats over the character … a ring around the
character, but the ring is on the ground … where the character is standing
the ring goes behind the character … pulse … sparkles going upwards … a
little narrower … a tiny flurry of gold sparkles … in any mode … visible,
but not overwhelm the screen … high pixel"). ONE PAINTER for every ring that
says "this one": a unit's (an ellipse with his soles in its middle,
`gringOfUnit` — the kind's box scales it, a hull's ×1.3), a plain tile's
(`gringOfTile`) and a building's (round the foot of its art, `gringOfBld`;
the old box on its roofline is gone). **IT IS LAID ON THE GROUND BEFORE
WHATEVER STANDS IN IT** — the unit's sprite (`gringUnder` in the unit pass,
the near motes and the flurry after him, `gringOver`), the building's art,
and round a tile the terrain cache laid back over it under V4 (a transparent
object layer; the classic cache is opaque ground, so nothing is relaid) — so
its far arc runs BEHIND the body, the crowns and the bushes, and its near arc
is whole in front of the feet. The unit's own shadow is laid under it now
(the gold is never dimmed by it), the same pixels as before when nothing is
in hand. **A BAND AT THE DEVICE'S PIXELS**: a dark ink edge both sides (thin
gold over the meadow reads olive), a deep gold rim, a brighter core and a
crest lit from the north-west (conic), on the ground's plane (its front and
back thinner), clipped to the board, no RNG, a pure function of the clock
and the id. Styles: `'sel'` (the player's own in hand: a glint runs round
it — only while at most `glintMax` (6) are in hand; a crowd's are calm),
`'foe'` (anyone else's: rust, no glint, no flurry) and `'guide'` (the
journey's: a broader band that breathes, a halo of hue-tied light and a
ripple each breath, motes rising off it, the far ones behind what stands in
it). **TAKEN IN HAND** (`gringTick`, read off `UI.sel` each frame, so every
way of selecting gets it): the ring lands from wider (`gringSel`, an
ease-out-back from 1.34 over `snapS`), its crest flashes white, and it throws
a flurry (`drawGRingBurst`: sparks out along the ground and up, SHRINKING as
they go — gold thinned over grass goes brown — and a breath of light);
`burstN` (14) sparks, fewer each when a crowd is taken at once (about
`burstMax` 56 in all, two each at the least). Render state only (`_gSel`, `_gSelB`, forgotten by
`R.onNewGame`). **A RING AT REST IS A BLIT**: its band never changes, so it
is drawn once per size into a picture (`_gPic`, the last 24 sizes) and laid
at a whole device pixel; only the glint is drawn live — thirty in hand cost
a tenth of five plain strokes each (measured against that twin). **THE
JOURNEY'S RING IS THE RENDERER'S** (`Prologue._ringTo` → `_gSet`): a world
target (a unit, a tile, a building under a mark) is ringed on the ground,
fading in where the line points (`fadeIn` 0.42 s, from 1.24×) and out where
it pointed (`fadeOut` 0.3 s); `#proRing` stays exactly where it was, unseen
(`.ground`: no border, shadow or pulse), so every tap and check that reads
its rect is unchanged. A box round a button stays the DOM's. Reduced motion
keeps every ring still: no snap, flurry, glint, breath or motes. The perched
bow's ring on the rail (`Lookout.draw`) is the same painter at his size.
**THE GOLD THAT SAYS "THIS ONE", AND "WELL DONE"** (`js/goldfx.js`,
`GoldFX`; `R.gringUnder` / `gringOver` / `gPicBld` / `gFixed` / `_gZoom`, the
pop hooks in `Bld.finish` / `finishUpgrade` / `releaseTrained` and
`Units.rankUp`; tests/ground-ring.mjs §10 — operator, build 198: "We want the
buildings to almost be shimmering gold around them with the flakes looking
like they're rising up into the sky, same with the villagers, the ring should
be tied around them … a little burst of gold maybe at the base or around the
building … a nice little gold pop when they are finished and pop into
existence"). Three moments, one gold, laid round R.GRING's ring through
`gringUnder` / `gringOver` (a record of the ring, the thing's own picture —
`gPicBld`, a unit's frame — its pop and its taking). **THE GUIDE'S SHIMMER**
(the journey's chosen one, `R.gringGuide`): its own silhouette haloed in gold
(a band hugging the outline, its hue pass first and its lift after,
`R.FX_TIE` — the blur's long tail read as a brown smear, so the profile is a
smoothstep) — and the
breath moves its LIGHT alone, its gold held at the crest's (`halo`'s `hueA`,
build 207: thinned with the light, the faint end of build 204's softer breath let
the meadow back in and read khaki, hue 59°; ground-ring now reads twelve moments
of one breath) and rimmed from within; a sheen running across its own picture
every `sheenS` (2.6 s), a building's alone (across a man it was a wash over
his body); sparkles winking on its outline; gold leaf tumbling up off the
ring and its roofline into the sky — opaque two-tone leaf that shrinks away,
never thinned over the meadow; and round a man two lights winding up from
his feet to over his head, behind him and in front (`orbit`): the ring tied
round him. **THE TAKING** (anything of the player's taken in hand, while no
more than `glintMax` are): it gives — a squash and a spring about the middle
of its foot (`GoldFX.zoom`, kept on `R._gZoom` for `_redrawPic`) — its
outline flashes gold, a flash and two rings roll out over the ground at its
base, comet sparks leap off it and leaf lifts away; a wall, a gate or a
line-bonded tower never springs (`R.gFixed`: it would come away from its
neighbours). **THE POP** (a work finished or a storey raised, a man out of
the yard, a man risen a rank — the player's alone): it springs into place in
a flash of white gold (`GoldFX.flash`, its own picture tinted), two rings
roll out, sparks fly, leaf drifts up; a trained man grows up out of the
ground, a ranked one stretches. Its clock starts the first time it is drawn,
one not drawn inside `popWait` (2.2 s) is let go (a work finished off the
view is news, not a pop), and a card's act holding the old look
(`R._cardHeld`, a show's veil — Master Builders, Enlightenment) drops it: the
act is its pop. **NO RAYS BEHIND A WORK**: warm light fanned off a roof read
as flames, and fire is the town's one alarm. **A PICTURE ONLY**: a pure
function of the render clock and the id, no RNG, nothing in S or a save
(`GoldFX.forget` from `R.onNewGame`), clipped to the board; a man drawn over
the board's edge neither springs nor flashes (`_inBoard` — the unit pass is
not clipped); under reduced motion the halo stands still and nothing bursts,
springs or pops. **ONE NEW SILHOUETTE A FRAME** (`sil` / `_build` /
`frameStart`, `C.silPerFrame` 1): a picture's silhouette is measured once
(a coarse grid blurred out for the halo, a finer one in for the rim, the
outline's points) into an LRU of 18 pictures, and reading a picture back
costs a few ms on a phone (about 20 ms for a house in headless SwiftShader),
so a group taken in hand or a man walking through his frames is measured one
picture a frame — a halo landing a frame late is never seen. The gold's own
drawing is under 1 ms of main-thread recording a frame with a guided work and
a guided man (measured); every hook guards on the method it calls.

**A test that edits terrain after `G.newGame` must rebuild the V4 world**
(`TerrainX.rebuildAll()` once `TerrainX.ready`): its water outline is taken
inside newGame, and a meadow painted over a lake still shimmers underneath.

**THIRTY WONDERS OF A LOST AGE** (`js/relics.js`, `Assets.wantRelic`, the
`relUp` flush in `R.draw`'s unit pass, tests/relics.mjs — operator, build
242: "The aqueducts look weird because they're the size of people when in real
life they are many stories high… a partially buried Greek or Roman statue…
a broken and abandoned city… some awe and wonder… expand to 30. Maybe 10 big,
10 medium, and 10 small. Big maps can have a big and small item; a small map
might only have a medium item… generate a card, or specific resources and
amounts, maybe even soldiers, villagers or animals"). **TRUE SCALE**: each
relic's PNG (`assets/features/relic/relic-{W}x{H}-{key}-a.png`, PixelLab art
in the house camera with the stone house as the style image, 64 art px a tile
Scale2x'd to 128, masters in `assets/masters/relic/`) is as wide as its
footprint and as TALL as the thing is; it rises above the footprint,
bottom-anchored. What stands ON the footprint is drawn in the ground pass
(`Relics.draw`); what RISES above it in the unit pass (`Relics.drawUpper`,
one pointer walked like the mountain strips), so a man north of it is behind
it (seen through its arches) and one on or south of it in front. `RISE` is
the measured rise per kind, so placement keeps the art on the board before a
picture is fetched. **SIZES AND BOARDS** (`Relics.place` / `_pick`): a board
of 50+ tiles hides one BIG (falling back a size) and, `APART` from it, one
SMALL (`S.relic2`, every save; a pre-242 save backfills null and its relic
takes its def's new footprint, anchored where it lay); a smaller board one
MEDIUM. The deep rings (`DEEP` per size) shrink with a smaller board, and
the order kinds are tried in is a hash of the seed and the kind
(`mulberry32(hashSeed(seed::relic::key))`), never a shuffle off the stream
(seeds a letter apart dealt the same three kinds). **WHAT A FIND HOLDS** (each
def's `give`, granted by `Relics.grant`): goods (one roll spread over them),
units out of the ruins (the player's, `{card: true}`, one to a tile on open
ground), a wild herd, a hull on the nearest water, a card's blessing cast on
the spot (`Deck.addTimed` or charges — where cards are off, gold instead), a
chart (`G.reveal`) or a vision of the rival's hall; `r.got` says it, in the
toast, the chronicle and the panel. ONE draw of the run's RNG on foot, none
on a card's roll (Scout's Fire passes `Math.random`, and Pathfinder's Map
finds a small second relic itself on `Math.random` while it marks the main
one; `Deck.light` keeps both footprints dark unless told). **NEVER AT
BOOT**: the art is asked for only for the relics a world hides
(`Relics.wantArt` from `place`, `loadJSON` and the journey's populate), late
tier, never counted against the plaque. The journey's game 1 hides the
Wayside Shrine (1x1) by the south pond — the 7x2 aqueduct no longer fits the
glen. **The `window.Units` / `window.UI` trap again**: a relic's people and
its toast ask `typeof Units` / `typeof UI`.

**THE LAND A RELIC STANDS IN** (`Relics.GROUND` / `ground` / `_paint`, build
243 — operator: "The previous aqueduct looked like a sticker stuck to the game
board… The base of these relics need to feel like they are coming out of the
game board, not sitting on top of it… long abandoned roads to a city, or maybe
the remains of a battle… Make sure all the views are correct"). **THE ART
CARRIES NO GROUND**: the painted diorama discs (a round of meadow under every
piece) were cut away to the stone itself, and the redrawn pieces (the Fallen
Colossus, the Acropolis, the Burned Hall, the Ghost Harbor, the Trackway,
and in build 244 the aqueduct) are squared to the front in the house camera —
the old aqueduct's three-quarter turn is gone. **THE LAND ROUND IT IS PAINTED FROM ITS
OWN SILHOUETTE**, at the V4/V5 ground's density (two cells a world pixel), in
two layers laid round the art's ground-pass blit: `under` — worn earth thinning
raggedly into the meadow (its openness jittered, so it never stops on a tile's
edge), a contact shadow cast down-right, fallen stone in the art's own colours,
and each kind's extra (a lost city's and a gate's old ROADS running out over
the land until the grass takes them back; a BATTLE's shields, spears and
helms at the King's Gate) — and `front`, grass and weeds over the foot and a
bush at each end. Only on open ground (never water, a wood, a deposit, a crag
or a building's plot); hashed off the relic's place, never an RNG; no tile,
path or save. **THE TWIN KINGS ARE A MOUNTAIN** (build 244 — operator: "the
kings and their mountain need to be re-colored to look like the existing
mountains and we should just recreate the whole mountain and replace what would
be a procedurally generated mountain"): their picture is a whole massif drawn
at the mountain kit's own scale and in its rock (one art pixel a world pixel,
the 160px master ×4), the kings carved into its face, and their 5×2 footprint
is RAISED to MOUNTAIN tiles when they are placed (`raise`, `Relics.raiseGround`
— the map and the player's memory of it, and at load for an older save whose
Kings stood on grass) — THE ONE RELIC THAT WRITES THE MAP: rock is drawn there,
so nobody walks there. The raise is refused unless the walkable tiles of the
ring round the footprint are ONE run (`_ringArc`), so a solid block can never
cut the map; the mountain kit reads the map without those tiles
(`R.mtnTerr`, the hole asked of `Relics.mtnHole` once their picture has landed)
and dresses any range round them, and the Kings still prefer a mountain at
their backs (`backTo`, a soft bonus). **THE AQUEDUCT CROSSES WATER** (the same
ruling: "the aqueduct still looks out of place… replace it"): a low single
arcade seen from above, its channel on top and its middle spans fallen, on a
`base: 'span'` footprint — both end columns on the banks, and two or more
columns wet through its depth and on past it, a stream or a cove's mouth, so
the real water runs through its arches (found over the whole board, `_site`'s
`every`; about two boards in three hold one, and on the rest another big relic
is hidden). The Ghost Harbor stands on a SHORE footprint (`base: 'shore'`:
its last row is water, its quay in it). **A JOB, NEVER A FRAME**: a region is a
million cells or more (the Lost City's first build measured 555 ms), so
`_paint` is a generator stepped `BUDGET_MS` (4) a frame across every relic,
warmed in the fog the moment its picture has landed (`draw` asks `ground` of an
unseen relic too), the old picture standing while a new one is painted, each
layer cut to what it holds (`crop`, never a region-sized canvas); `ground(r, v,
true)` finishes one at once, for a test. The tile signature round it is asked
again once a second, and a change of kind repaints it.

**THE FRONT OF A RANGE, A FORM, A STREET** (build 245, `Relics.kindOf` /
`_cols` / `solidTiles` / `solidAt` / `occlude` / `_fronts`, `Bld.rebuildBlock`'s
relic tiles; tests/relics.mjs — operator: "it shouldn't be its own hill, it
should be butted up against another mountain… the aqueduct needs to be
attached to a mountain too otherwise how does the water get up there… the
lagoon aqueduct is okay, but maybe no water flowing and the middle part…
fully collapsed into the water… for the city, the major east west street,
and the bottom portion of the north south street, would be cool if villagers
and military units could walk those roads… characters walk under the
entrance arches"). **THE KINGS STAND AT THE FRONT OF A RANGE**: a raise relic
is seated only with `raise.back` tiles of mountain behind it (its back row and
the row above) and open ground before it; its footprint may overlap the
range. **A RELIC MAY HAVE FORMS** (`forms` on the def, `form` on each form's
def): the aqueduct is also `aqueductm` and `aqueducte`, the same find CUT OUT
OF A RANGE — a tunnel in kit-density rock (one art pixel a world pixel, ×4)
feeding an arcade whose water spills off its broken end, the range to its
west or (mirrored) east. A form is never dealt by itself: `_pick` tries a
relic's forms before it, and the contract counts thirty relics and the forms
apart. Only the form's `raise.cols` are raised to mountain; the rest of it is
`solid`. The lagoon form's channel is dry and its middle spans lie in the
water. **A SOLID RELIC IS WALLED GROUND** (`solid`, its `walk` tiles left
open): `Bld.rebuildBlock` lays code 4 on the rest (`Relics.solidTiles`, keyed
on where the relics lie) and `Bld.tileFree` refuses them, and a solid or
raised relic is seated only where the ring round it is one walkable run
(`_ringArc`). **THE LOST CITY'S STREETS ARE WALKED**: its picture is padded
half a tile each side (9x5) so the south gate's passage is one tile's middle;
the east-west street (row 1) and the south street (column 4, rows 2-4) are
open, the fountain moved half a tile north so the street runs in front of it.
**A MAN UNDER ITS ARCH** (`fronts`, in the shipped art's pixels): the gate,
its passage cut open, is laid back over anyone whose feet are north of the
gate's foot, clipped to his picture (`Relics.occlude`, from `R.draw` beside
`occludeByForts`) — behind the gate his waist and up show over its wall, in
the passage his legs show in the opening under the lintel. Redraw the city
and re-measure `fronts` and `walk`.

**EVERY RELIC IS WALLED GROUND; THE GATE OF KINGS IS WALKED THROUGH, AND
EVERY RELIC HAS ITS LEGEND** (`Relics.isSolid` / `solidTiles` / `_cuts`,
the kingsgate def's `walk` and `fronts`; tests/relics.mjs — operator, build
275: "There is one ancient artifact I want you to be able to walk through
the streets, but otherwise you should have to work around these structures
like all the other buildings… for this one in particular, you should be able
to walk under the arch and have the perspective accurate… make them more
mysterious, interesting and exciting… a little mythology… that may or may
not be correct"). A relic's LAND tiles take the block grid's code 4 like a
building's (never its water: a hull's road is decided before buildings), but
its `walk` tiles: the Lost City's streets and the Gate of Kings' one-column
passage (`solid: false` would open a relic again). A unit an older save left
standing on one is slid off by the ground-truth rescue. **SEATED WHERE IT
CUTS NOTHING OFF**: `_ringArc` vouches cheaply; where it cannot, `_cuts`
labels the walkable land (4-connected, the pathfinder's own rule) with the
footprint and without its walls and refuses a site whose ring falls into more
pieces, or whose streets have no way out; the Twin Kings' raised rock keeps
the ring rule alone. Every world still hides its relics (40 of 40 measured),
four in forty deal a different one, placement ~1 ms dearer. **THE GATE** is
7x2 now: its picture (`relic-7x2-kingsgate-a.png`) is the old one padded
half a tile each side, so the arch's opening stands on column 3's middle;
that column is open ground, a road runs north out of the arch as well as
south, and `fronts` lays the gate's front back over a man whose feet are
north of its foot (556 of the 633-row picture), its passage cut out
(`cut`): seen through the arch from behind, under the arch in it, in front
of it on the rubble. An older save's 6x2 gate takes the new footprint where
it lay. **THE LORE**: each relic's `flavor` says what stands there, then a
legend as hearsay ("the hill folk say", "the old songs say" — never the
narrator's own claim of who built it), then what the find truly holds; 266
to 456 characters, and the panel on a 390px phone stands 222px tall with the
longest.

**THE VOTE OFFER IS RETIRED** (build 176 — operator: "146 players saw it, 1
voted. Remove it"). `js/vote.js`, its tag, `CFG.CARDS.VOTE`, both hooks
(`Deck._syncRun`, `DeckScreens._setButtons`) and tests/vote.mjs are gone. The
server keeps its rows and functions (0012/0013; tests/analytics.mjs §1c still
holds them), and the dashboard's Traffic section sums the old offer in one line
(`#voteNote`) under the visits by site.

**THE PLAY ON THE GLASS** and **AN ACT'S HOUSE STYLE** below are what
they left. Rules:
- **THE SWITCH SHIPS ON — PUBLIC SINCE BUILD 106** (operator, 2026-10-28:
  "push everything to main. Don't hold any updates back"). `CFG.CARDS.ON` is
  true; it shipped false while the deck was staged behind the test link
  (`?cards=1` turned it on for one device, remembered in `neo-cards-dev`;
  `?cards=0` forgets that flag — and a test deck with it — but no longer
  turns the deck off). **A NEW PLAYER STARTS WITH THREE CARDS**
  (`CFG.CARDS.STARTER`: Forager's Cache, Fallen Timber, Willing Hands — and
  0008's `starter_qty` names the same three; deck-core
  `aNewPlayerStartsWithTheThreeStarterCards`); all 37 come only with the
  `?cards=all` test link, a test deck that syncs, reports and posts nothing.
  It is still THE KILL SWITCH. Off, no element, stylesheet, listener or write of the
  DECK exists (`Deck.sync`'s boot `load` listener is registered only when the
  deck is on as the script parses), the end of a run is today's victory and
  defeat scenes, and every game hook answers exactly what the game answered
  before cards existed — every contract pins its half, booting with the
  switch THROWN OFF where the claim is about the boot (`SWITCH_OFF`: a
  MutationObserver set before the page parses turns `CFG.CARDS.ON` false
  the moment js/config.js has run, before any card file parses — the
  parser's microtask checkpoint before the next `<script>`). Two things run
  whatever the switch says, because they are TELEMETRY, not cards: the
  run_end resend (`neo-pending-ends`, `report_run_end`) and the lineage run
  id (`Backend.legacyRunId`).
- **THE COLLECTION IS THE PLAYER'S, NEVER THE RUN'S**: it lives in
  `localStorage` `neo-deck` — synced to the cloud through migration 0008 once
  that is applied (**THE CLOUD IS THE COLLECTION'S RECORD**) — and never in
  `S`. What a RUN remembers rides in `S.deck` (`played`, the live timers
  `fx`, `charges`, the one `strike` in the sky, the card-lit map `lit`, a
  card's `kraken` act, the `relicMark`, and — made when first needed — a
  star's `craters` and the spy's `spied` marks) in every save; `loadJSON`
  backfills and `Deck.run()` fills the newer fields.
- **ONE DOOR**: `Deck.play(id, tgt)` asks the effect first and takes the
  card only on `{ok: true}` — a refusal hands it back with the reason.
- **NO CARD DRAWS THE RUN'S RNG**: drops roll `Math.random`, and a card's
  dragon draws its flames' jitter from `Math.random` too (the rolled dragon
  keeps its `G.rand` draws), and so does a relic Scout's Fire finds
  (`Relics.checkDiscovery(Math.random)`; its default, `G.rand`, still rolls a
  find on foot — `andTheFindDrawsNoRng`). Timers run on fractional game days
  (`Deck.now()`).
- **A CARD IS THE PLAYER'S ACT**: its kills are kills and its razes are razes,
  but nothing it summons scores as the world's gift (`dragonSeen`,
  `specialFired`), the play itself scores nothing, and no card buys a card (a
  card's free work is no deed). **NO ONE-CARD WINS**: `Deck.hitBld` clamps the
  rival's hall BEFORE `Bld.damage` is asked anything, whatever the cause.
  **The rival never plays cards.**
- **THE TRUCE IS ASKED OF WHAT THE PLAYER KNOWS** (`Deck.reachesRival`): a
  rival unit on ground in sight, a rival building in `S.map.seenB`. The
  warning is re-asked on every move of the mark, so a read of `S` would sweep
  the fog like a lamp, and the truce's END asks the same question, so the
  peace never breaks over a soldier nobody saw. A hidden rival thing is
  spared anyway while the peace holds (`Deck.foe` asks `Combat.hostile`).
- **AN AIMED CARD'S TARGET IS A WORLD POINT** — the middle of the marked
  tile, exactly where the reticle's cross is drawn (deck-ui measures the
  cross off the screen). A mouse hover only previews; a click or Enter
  chooses, because the way to ✓ crosses the ground.
- **EVERY HOOK GUARDS ON THE METHOD IT CALLS** (`window.Deck && Deck.mult ?
  … : 1`), never on `Deck` alone: `deck.js` always defines `Deck`, and a
  cached older `deckfx.js` beside a fresh `units.js` must stand down rather
  than throw on every gatherer every frame (the shared-`?v=` lesson).
- **A CARD FACE IS WHOLE DEVICE PIXELS** (`Deck.face` at 176×244, scaled by
  `Deck.fit`); its art lands by FILENAME (`assets/cards/art/{id}.png`, the
  tier's `assets/cards/frame-{tier}.png`) over a procedural placeholder. Its
  inline styles go through `attr()` — a raw `url("…")` ended `style="…"` at
  its first quote and no art ever drew. The name is stepped down until it
  fits its plate in two lines (`Deck.nmFit`, `everyNameFitsItsPlate`); the
  BACK plate names the card, its tier in small caps above (it printed the
  tier, so every Legendary back read "Enlightenment"); the foil's mask is the
  frame minus `Deck.PLATE`; `theFramesCarryNoStrayPixels` holds the frames.
- **THE CLOSER LOOK IS SMALLER, ITS BACK IS NOT** (`Deck.liftFit` /
  `Deck.backText`, deck-ui §12b, deck-screens `andItsCloserLookIsTheDecksOwn`
  — operator, 2026-10-28: "the cards when clicked are too large and
  pixelated. Let's shrink them down by 40%… Keep the text about the same size
  on the backside"). The in-game lift and the collection's zoom both take the
  first whole multiple AT OR ABOVE six tenths (`LIFT_SCALE`) of the face the
  room used to give them — on a 3x phone 352px → 235px, on a 2x screen
  352 → 264 — never the step below (half the card on a 2x/1x screen, whose
  back could not hold its words) and never under the art's own size unless it
  already was (a phone on its side keeps its 176px). The back's words are in
  `--tu`, not `--u`: set at the size the old face gave them and stepped down
  only as far as THAT card's text needs to fit its paper, never below the
  face's own. On the 3x phone 5 of 36 keep 14.4px, the median reads 12.2, the
  wordiest 10. The paper's box is already the frame's whole clear window
  below the pennant — there is no more room to give the words.
  **THE CARD HELD UP TO BE READ** (`Deck.lookFit`, `DeckScreens.lookRoom`,
  deck-screens §5f — operator, build 192: "when you click the card to see the
  back it's unreadable. The card needs to be bigger so you can actually read
  what's written"): the COLLECTION's zoom and the REWARD screen's look (the
  in-game lift keeps liftFit) take liftFit's size but never under `LOOK_MIN`
  (260) CSS px where the room allows — 293 on a 3x phone, 264 on a 2x, 352 on
  a 1x window — with the back's words aimed at `LOOK_TU` (the 352 face's,
  14.4px) and stepped down only as far as the paper needs; the room is the
  screen less 40px across and 120px down.
- **EVERY RUNNING CARD IS SEEN, OR COUNTED** (`DeckUI._fitChips`): chips that
  fit are whole, the rest a `+k` badge whose tap names them, and a card held
  as CHARGES wears a chip like a timer (**THE TOWN'S CARDS**). A chip is its
  ring and its count in the card's own glyph (`DeckUI.CHIP` / `CHIP_ICONS`),
  so two fit a phone's row, and a tap says one short line. A play is over
  inside 1.2 s (880 ms by design) — and that budget and the lift checks are
  WALL-CLOCK: under a loaded machine `deck-ui.mjs` flakes on any commit, so
  rerun it alone before believing it. The reward is GRANTED when the screen
  opens (idempotent per run); CLAIM only flies it to the deck.
- **THE LESSON HAS THE FLOOR** (`Deck.lessonHolds`, tests/deck-core.mjs
  `theLessonHasTheFloor`): while the journey holds the deck back
  (`Prologue.deckHolds` — its first game, and its second until Mira teaches
  the deck) DeckUI builds no button, timer or sheet (`DeckUI.lessonHides`)
  and `Deck.canPlay` refuses as a backstop; the starter hand still lands.
  The moment it lets go, the deck ARRIVES in the same run (`DeckUI._arrive`,
  a ring of gold sparks off the button) — a test deck too: the journey is
  played as a new player plays it. Outside a journey world nothing holds it
  (the old opt-in lesson's spine held it too, until that lesson was retired
  in build 208).
- **A CARD HAS THE FLOOR** (`Deck.acting()`): the ONE question "is a card
  being played, or its act still running" (the deck's floor, a show,
  summons, a star's settling sky, the strike, the kraken, the card's dragon
  and the view it borrowed — never the world's own beasts). The journey's
  guide asks it: her card stands aside and no news is said over an act, and
  a beat whose deed is a card's play is done only once the act is over
  (tests/prologue.mjs).
- **THE TEST LINK** (`?cards=all`, deck-core): every load carrying it turns
  the deck on and deals a fresh TEST deck, one of every card — read before
  the switch, so it still deals once `CFG.CARDS.ON` ships true. A test deck
  is marked `test`: it queues, reports and syncs nothing. A REAL collection
  it lands on is put aside exactly as stored, unsynced queue and all
  (`Deck.REAL_KEY`, `neo-deck-real`), and `?cards=0` gives it back as stored —
  plus what was earned meanwhile: **EARNED IS EARNED** (`_stashGrant`, the
  playtest's repro): a card won while the toy deck is held is ALSO banked in
  the put-aside collection (card, first-seen, ledger line, the pity the legend
  guarantee counts), its grant op in the stash's OWN queue to sync on return;
  a device with none gets one made, and a run is never banked twice.
  (`?cards=slice`, the gate's five, is retired; the sync still reads it as a
  test link.) "Deck" means the card collection only: the origin draft deals
  "origin cards" (`theOriginDraftNeverCallsItsCardsTheDeck`).

**A WIN ALWAYS EARNS; A DEFEAT EARNS FOR A REAL FIGHT** (`Deck.eligible` /
`Deck.deeds` / `G.noteAct`, `CFG.CARDS.LOSS_DEEDS` 5 and `LOSS_DAYS` 6,
tests/deck-core.mjs): the ten-minute / 500-score gate is GONE — it told a
two-minute victory to play longer and paid a passive player who merely
survived. A win earns, however short. A defeat asks for **DEEDS**, what only
the player's own hand starts: a finished building they raised (not walls or
gates — one drag lays ten), a unit trained, an upgrade, an enemy work their
soldiers razed, one per `DEED_GATHER` (300) gathered by hand (cap 3), one per
`DEED_KILLS` (3) ORDERED kills (cap 2) — **AND DAYS**: orders given on
`LOSS_DAYS` distinct game days (`S.stats.actDays`), because a twenty-second
burst of houses and villagers bought 5–10 deeds, then nothing. **A day is
stamped only where input lands**: a paid `Bld.place` for 'P', `Bld.train`,
the upgrade orders, and in ui.js a gesture that CHANGES an order
(`UI._orderSnap` / `_orderMoved` round the canvas pointerup) or a panel
`[data-act]` that acts (never `UI.VIEW_ACTS` or a `.cant`) — never
`Units.assign*`, which rally points, an origin's boats and `returnToPost`
call with no input. **The score's tallies are the trap**: `razed` counts a
barbarian's torch, `gathered` a fishing boat's nets, and towers kill for a
passive player — so the deeds read hand-only tallies: `handGathered` at the
BASE take (a card's richer share is `gatherYield`'s, apart), `handRazed`
(`Combat.hitBuilding`'s `by`), `handKills` only when the foe that falls is
the one the killer was SENT at (`task.on`, read before death cleanup clears
the marks). A card may HASTEN the player's own paid work and the deed stands;
it may never conjure one (`noCardPlayIsADeed`). **"No way back"'s Resign is a
DEFEAT** (cause `'doomed'`), never a struck banner — accepting the truth must
not cost the card — and the rival's Wonder ends as `'rival_wonder'` (a NULL
cause fails every server `NOT IN`). **A card-assisted run is marked** (end
screen, `cards_played` / `cards_test`), and an assisted win goes up WEARING
THE MARK once `Backend.BOARD_MARKS_CARDS` — which board_top's first answer
sets, since migration 0014 gave `submit_score` its `p_cards_played`
(**THE WORLD BOARD** below); a test deck's never posts. **A BOARD NOT ASKED
YET IS ASKED AT THE POST** (build 161, `boardHold`'s `ask`,
`Screens._markReady`): the mark was learned only from the board's peek a
few seconds into the game, so a run whose peek never landed (signed in late,
a network blip) held its assisted win off the board for good — and every
new player holds three starter cards. Now the entry is taken and
`_offerSubmit` / `submitScore` ask board_top first; it goes up the moment
the board answers, a board that does not answer offers Retry
(`_markWait` routes it back through the ask), and only a project that
really lacks 0014 (`boardV2 === false`) holds it, in the old words
(`MARK_HELD`). An unconfirmed assisted entry is never posted blind on the
way out (`_postBeforeLeaving`), and `ask` places nothing for the card's
lift (a board never seen). **The hold is ONE answer, `Screens.boardHold(win)`**,
asked by the old victory scene and `DeckScreens._armBoard` alike, read off
`S.deck.played`, NEVER the switch — a run that played cards and ended with
`?cards=0` was still assisted (board-post
`aCardAssistedWinIsHeldWithTheSwitchOff`).
**A BIG DEFEAT PAYS BETTER** (`CFG.CARDS.BIG_LOSS_SCORE` 20,000,
`DROPS.bigloss` [0, 60, 40, 0, 0], `Deck.table`, migration
`0011_card_big_loss.sql`, deck-core / deck-sync — operator, 2026-10-28,
after a 33,000-point Hard defeat paid a Gold Nugget: "anything over 20,000
points and bronze is the floor and iron is the ceiling"). A defeat that
EARNS a card (the deeds and days above, untouched; still one card, still no
pity) and whose FINAL score reaches the line rolls Bronze 60 / Iron 40. The
final score is the end screen's and the run_end row's — the difficulty
multiplier IN, never the subtotal, which would have left that very run on
the plain table (33,000 on Hard is a subtotal near 18,900). **One number**:
`G.end` fixes it on `S.over.score`, and `G.runReport` and `Deck.report` both
read it, so a kill tallied after the row is sent (G.end runs inside
Combat.update) or an ended save loaded later can never split the server's
verdict from the game's. The server's twin is `card_big_loss_min_score()`
and the 'bigloss' tiers, seeded as a CEILING (Stone, Bronze, Iron — an older
game's Stone is never refused), and grant_card judges the run's LATEST loss
ending, as it judges its deeds. **0011 MUST BE PASTED BEFORE THE GAME THAT
ROLLS THE BIG TABLE SHIPS**, or 0008 refuses a big defeat's Iron card
('bad_cards') and the next reconcile takes it back with a line; re-pasting
0008 undoes 0011 (paste 0011 again after).

**THE CLOUD IS THE COLLECTION'S RECORD** (`Deck.sync` at the foot of
js/deck.js, `supabase/migrations/0008_cards.sql`, tests/deck-sync.mjs): the
deck lives on the device so it reads at once and plays offline, and every
change is QUEUED (`starter` / `grant` / `consume`) for 0008's SECURITY
DEFINER doors, granted to `authenticated` alone over RLS tables with every
privilege revoked — Supabase grants new objects to `anon` BY NAME, which
`revoke … from public` never touches. **In order, and only what was answered
leaves the queue**: ok, or ok + `already` (a duplicate), is done; refused for
good is dropped; NOT REACHED (offline, 5xx, a 404 before 0008 lands, signed
out, the hourly `slow_down`) is KEPT and the drain stops. **`no_run` is "not
yet"** (its run_end may be in flight): the grant waits, holding back only its
own cards' plays, until `NO_RUN_DAYS` AND `NO_RUN_TRIES`. **A poisoned op
never walls the queue**: another 4xx is stepped past and given up after
`BAD_TRIES` / `BAD_DAYS` — but only once the server is SEEN answering
something else, or an outage throws a day's earnings away. **An answer that
is not ours is no answer**: an unmocked RPC reads `{ok: true, data: null}`,
and believing it passes every test silently. **The record REPLACES the
mirror** (a merge lets any client bug mint cards), and a card it takes back
is SAID once (`Deck.tellLost`), never vanishes. One mirror per player
(`neo-deck@<uid>` parks another's); two tabs never erase each other
(`storage` drops a stale copy, a drain re-reads a disk that moved — `_colRaw`
— and never saves over it; never a save FROM the `storage` handler, or tabs
ping-pong). A sync starts on a NEW uid, never on every `backend-status`,
which fires on each failed request. **The evidence goes first**
(`Backend._emitEnd` / `flushEnds`): an unsent run_end is kept
(`neo-pending-ends`) and resent via `report_run_end`, deduped by run AND
outcome. **An id-less run is named by its lineage, never the dice**
(`Backend.legacyRunId`, seed|mode|size): a random id per load let one old
save be won six times for six cards. The server re-checks the row's
`props.deeds` (`G.runReport`), not the days: a stricter client never has a
card taken back. 0008 is ONE idempotent paste (a retired card goes `active =
false`, never deleted) and never touches `analytics_summary` (the Cards
section has its own `analytics_cards`).

**THE LOAD AND GUIDE PAGES** (`js/pages.js`, `ShellPages`, tests/pages.mjs —
operator, 2026-11-04: "Update the design of the Load and Guide pages so they
match the high quality design of the settings page and the card announcement
modal"). **THE PAGES ARE THEIR OLD SCREENS, DRESSED** (`ShellPages.mount`,
once each, the board's pattern): #scrLoad and #scrHowto keep every id the
game reaches — the back buttons (Screens.bind's), `#loadTitle`, `#slotList`
(every message, `.hint` for a failure), `#btnImportFile` / `#fileLoad`,
`#howPanels`, `#howDots` — and get the settings page's chrome round them: a
chamfered back plaque, an emblem (the settings Saves chest and Notes scroll,
128px at ≤42 CSS px) and the name in gold Cinzel, the carved frame with
`SettingsPage.cornerSvg`'s corners, the title's `.plaques` buttons. The old
screens' styles are keyed on ids, so the new ones are too (`#scrLoad.pg`,
`#scrHowto.pg`) or they lose. **THE SLOTS** (`ShellPages.slotCard`, wired by
`Screens._slotCard`; a cached older pages.js leaves the plain page): the
save's own picture, its name, "Day N · Landform · 1h 30m", a Victory or
Fallen mark; Load is the green plaque (the title's Continue), rename and
delete vector icon plaques; delete's first tap turns it red, "Delete?"
(`armDelete`), the second deletes; from the pause menu the page is "Save
game" with Overwrite and Save here. **THE GUIDE TURNS LIKE THE
ANNOUNCEMENT**: each page's picture in a gold medallion, a gold heading over
the announcement's rule, its serif body; BACK, the NEXT plaque and a dot per
page (`ShellPages.go` / `paintGuide`), the arrow keys; the last page's plaque
reads Done and goes back; `ShellPages.onGuide` opens it on page one. Its
pictures are the 128px masters doubled by Scale2x
(`assets/ui/guide/*-2x.png`, the masters beside them), `loading="lazy"` — the
old 96px images in the markup were fetched at boot though the screen was
hidden. **THE NIGHT FROM THE TITLE, THE GAME FROM THE PAUSE MENU**:
`Screens.nightBehind` takes 'load' and 'howto' unless `backTo` is 'paused'.

**THE WORLD BOARD** (`js/board.js`, `Backend.board`, `CFG.CARDS.BOARD`,
`Deck.lift`, migration `0014_world_board.sql`; tests/world-board.mjs and
tests/analytics.mjs §1d on a real PostgreSQL — operator, 2026-11-04: "a bit
bland … let's get the leaderboard to match [the settings page] … make a
bigger deal out of the top 3 players, then list everyone beneath them … the
analytics page allows me to whitelist my IP … do that for the leaderboard
too … increase the odds for a top tier card when you make the leaderboard,
especially top 3"). **THE PAGE IS #scrLeaders, DRESSED** (`WorldBoard.mount`,
once): its own `#ldrBack` (Screens.bind's back to the reward screen) and
`#ldrList` (every message, `.hint` for a failure) are kept and the settings
page's chrome built round them — the carved frame, `SettingsPage.cornerSvg`'s
corners, Cinzel caps, a chamfered back plaque — over the title's night
(`Screens.nightBehind` includes 'leaders'). The three best stand on stone
plinths (the first in the middle, highest, crowned) under laurelled medals of
their metal; the ranks to tenth are ruled rows beneath. **A PLACE IS ITS NAME,
POINTS, DIFFICULTY AND PLACE, AND NOTHING ELSE** (operator, the same day:
"Delete the text at the bottom … Delete the 14 chiefs reference … Get rid of
the number of wins under the player and the day … get rid of the icon for the
origin card. Just name, points, difficulty and place"): the difficulty is its
trial icon; no day, win count, origin icon or card mark is drawn, no chief
count heads the board and no words sit under it (the rows still carry the
origin and the card count — the post and the table keep them — and the
card's lift is said on the reward screen alone). The player's own row is gold
and, off the list, waits at the foot; a device left out reads "Your games on
this device are kept off the board."
**THE FILTER IS PUT AWAY, THE BOARD IS ONE PAGE** (operator, the same day:
"hide the filter (for now). It's too much, makes the page look cluttered and
dilutes the value of being on the leaderboard. Vertically Re-size the
ranking list so there isn't unbalanced empty space. Make sure everything
fits on a single page"): `WorldBoard.FILTERS` false builds no bar and asks
only the overall, all-time board (true brings the difficulty and week bars
back as they were; a later ask still overtakes a slow one, `_seq`). The page
is the TOP TEN (`SHOW`): the frame is as tall as what it holds (never
`flex: 1`, no `min-height: 100%`) and stands
with the title in the middle of the screen; nothing scrolls. **EVERY ONE OF
THE TEN IS SHOWN, AT EVERY SIZE** (operator, build 161: "It only shows 9 and
not 10 … Literally anyone that wins should take the tenth spot" — build 143
left the lowest ranks off a short window, and on a 1280x720 laptop, the
operator's own hidden-device note at the foot taking room, that was the
tenth). `WorldBoard._fit` (on render, resize and `cf-fit`, measured off the
pane's own STRICT overflow — a tenth row 1px past the pane is under its
edge) gives way in order, each step taking only what the page needs (a
search for the tallest row, the largest podium): the rows under the podium
pressed alike (`--rowh`, to `ROW_MIN` 38px); the hidden device's note put
away (`.wbAside` — the one thing ever hidden); the podium drawn smaller
(CSS `zoom`, to `POD_MIN` 0.62, so its layout shrinks with it); the rows
tightened (`.wbTight`: a smaller rank chip and padding, to `ROW_FLOOR`
26px, the player's own foot row with them). A window too small even for
that scrolls with all ten in it; a rank is never left off, so the player's
own row waits at the foot only when they stand past tenth. A phone on its
side (`min-aspect-ratio: 4/3`, `max-height: 560px`) stands the podium on the
left, the ranks on the right; a short laptop and a short phone step the
podium down. tests/world-board.mjs §6 holds all seven ranks IN VIEW at nine
sizes, 320x568 to 1536x730, 568x320 and 1280x600, and the two hard cases
(a device kept off the board, a player past tenth) at four more. Every ornament is SVG (medal, crown, trophy);
the only rasters are the 256px trial icons, at ≤30 CSS px. **ONE ROW PER CHIEF, YOUR DEVICES LEFT OFF** (0014's `board_top`):
each player's best victory (the earlier of equal scores first) with their
victory count, minus `analytics__hidden()` — a device marked the operator's,
one that held the card test deck, every device seen on a network marked the
operator's — retroactively; `me` is the caller's best and its rank. **THE
GAME LEARNS 0014 IS IN FROM board_top'S FIRST ANSWER** (`Backend.boardV2`):
only an answer that is ours counts (`ok: true` with rows — a mock's `null`
flips nothing); until then the table is read as ever and kept to one row per
chief BY NAME, and a post sends the six names 0005 knows (PostgREST resolves
by parameter names: a seventh would 404 every post). Once in, a post carries
`p_origin` (the draft card's key, `Screens.runOrigin`) and `p_cards_played`,
and `BOARD_MARKS_CARDS` goes true so an assisted win posts wearing the mark.
0014 DROPS the six-parameter `submit_score` (an overload answers 300);
re-pasting 0005 brings it back beside the new one — paste 0014 after it.
**A TEST BUILD POSTS NOTHING**, now in code: `Screens.boardHold` holds any
win where the backend is configured, unmocked and `telemetryAllowed()` says
no. **THE RANK SAID AFTER A POST IS THIS RUN'S**: 1 + the other chiefs
whose best beats it (one row per chief means the run itself may not be
listed); "NEW HIGH SCORE" only when nobody, the chief included, stands
higher — and never for a device board_top leaves out (`me.hidden`): that
scene says "Posted — but games on this device are kept off the world board",
and `WorldBoard.placeFor` answers null, so its card is lifted by nothing.
**A WIN IS KEPT UNTIL THE BOARD HAS IT** (`Screens.keepWin` / `winPosted` /
`flushWins`, `Backend.hasScore`, localStorage `neo-pending-wins`; board-post
§10 — build 161, the operator: "Literally anyone that wins should take the
tenth spot"; an audit of every post path found the post lived only as long
as the end screen): a phone swiped home from the reward screen fires no
pagehide, a failed post was never tried again, and a post on the wire when
the page went (Menu, then the app closed) was lost. Every entry the board may
take is written to the device the moment it is taken (both entry sites:
`showEnd`'s and `DeckScreens._armBoard`'s), struck off only when the board
has it (posted, a duplicate, already on the table, held for good), and
`flushWins` sends the rest whenever the cloud answers (a new uid's
`backend-status`, `online`, 4 s after boot), under the name typed, else the
chief's saved name, else the stand-in, for up to `WIN_MAX_MS` (7 days) and
only under the uid it was won with. It asks the public table first
(`hasScore`: this player, this score, mode and seed), and submit_score
refuses the same run twice in a day, so a resend never doubles a row. A
hidden page (`visibilitychange`) posts keepalive only a win with a valid name
typed; a nameless one waits on the device rather than going up under the
stand-in behind a player still choosing. A refused name or a failed Save is
said in the scene's note line (toasts are hidden off the playing screen).
An http page on a `PROD_HOSTS` host moves itself to https (`Backend.init`):
over http every win read as a test build. **THE BOARD LIFTS THE CARD** (`Deck.lift`, inside `Deck.settle`): a
win whose place is in the top `TOP` (10) raises each reward card one tier
with chance `LIFT` (0.5), in the top `PODIUM` (3) every time, never past the
highest tier its own table rolls — which is exactly the server's ceiling for
that win (0008), so no lift is ever refused and NO MIGRATION GATES IT (Calm
stops at Imperial; a pity Enlightenment is untouched). The place is read off
the board AS LAST SEEN (`WorldBoard.placeFor`: 1 + other chiefs above), since
the reward screen settles in the very task the run ends — `WorldBoard.watch`
looks at the board `PEEK_AFTER_MS` (4 s) after a game is entered (never in
the entry's own frames) and every `PEEK_MS` (8 min) of visible play, and only
from a page whose wins post (`WorldBoard.posts`: the site, or a test's mock —
telemetry.mjs's off-site check counts every fetch). A held win (test deck, test build, assisted without the mark) stands
nowhere and lifts nothing. A lifted card wears `lift: true` in the run's
ledger and "▲ Board #N" on the reward screen's plate, and `card_granted`
telemetry carries `place` and `lift`. The nationality picker the operator
floated was NOT built: a profile field and a flag column for little, where
the origin card is the run's own pride and costs nothing.

**A VOTE EARNS A CARD** (`js/vote.js` — THE WHOLE FEATURE IN ONE FILE,
`CFG.CARDS.VOTE`, `supabase/migrations/0012_vote_reward.sql` + `0013_vote_traffic.sql`,
`supabase/functions/vote-callback`; tests/vote.mjs, tests/analytics.mjs §1c and
§6b — operator, 2026-11-03: "a shiny fun card", then "No one is going to know to
click on this link … a banner … Vote and Get A Free Card … the modal … like the
card announcement pages … After the 12 hours having it re-appear … all future
free cards are stone … and randomized … keep this whole section containerized
so we can delete it … add this to the analytics in a traffic section"). The
title wears a slim gold banner under its menu, "Vote & get a free card"; the
reward screen, once its card is CLAIMED, "Want another?" (the Cards screen's
link is gone). Either opens a pop-up in the card announcement's own look (its
stylesheet re-scoped to `#voteCard`, its SVG chrome and dusk) showing the card
the vote earns and VOTE NOW, which opens `vibetoplist.com/vote/clanfire?ref=<uid>`
in a new tab. **THE CARD**: a player's FIRST vote earns `VOTE.CARD` (Swift
Raiders, `vote_card()`), every later one a random active card of `VOTE.LATER`
(Stone, `vote_later_tier()`) — the server decides (0013's `vote_reward`), and
`vote_status()` tells the game which is next, so the pop-up shows Swift Raiders
or a Stone card face down. **THE OFFER COMES AND GOES** (`Vote.offered`): only
where `Deck._syncGate` lets the record take the card (never a test deck, a test
page or a page from disk), only online, never on a window too short to hold it
under the menu (measured), and never inside the wait — after a press it rests
`PENDING_MS` (20 min) for the vote to land, then until the last COUNTED vote is
`GAP_H` (12) hours old, or the whole 12 hours after a press when the status door
cannot be read. The site POSTs and GETs the Edge Function (JWT verification OFF;
the secret is its `VTL_SECRET`, in no file), which calls `vote_reward()` as the
SERVICE ROLE alone: once per `vote_id`, at most once per `vote_gap()` (11 h),
nothing for a ref that is no player, the voter's IP never stored. The card
arrives through the next reconcile and `claim_vote_notes()` says what the vote
did ONCE, by the card's own name (`Vote.afterSync`, from `Deck._syncRun`).
**TWO GUARDED ONE-LINE HOOKS AND NOTHING ELSE TOUCH IT** (`Deck._syncRun` →
`Vote.afterSync`, `DeckScreens._setButtons` → `Vote.onReward`): to take it out,
delete the file, its tag, `CFG.CARDS.VOTE` and tests/vote.mjs; `VOTE.ON = false`
switches it off with nothing built or asked. **THE TRAFFIC SECTION** (0013's
`analytics_traffic`, analytics.html): every session row carries `src` (the
referring site's HOST NAME, a `?utm_source=`, or 'direct' — never a path or a
query) and every session and run_start row `src1`, the site the DEVICE first
came from (`Backend.firstSource`, kept in `neo-src1`; 'earlier' for a device
that held any `neo-`/`sb-` key when backend.js parsed, so today's referrer is
never credited with an old player). The vote offer sends kind 'vote' rows
(`seen` once a page per place, `open`, `go`; props `{step, where, first}`).
The section shows visits by site, new players / players / games by first site,
the offer's funnel beside the votes the site reported, and the days. **0013
MUST BE PASTED** after 0012 (re-pasting 0008 narrows the telemetry kinds and
0012 restores the every-vote rule — paste 0013 again after either).

**THE PLAY ON THE GLASS** (`js/deckui.js`, tests/deck-ui.mjs). **THE CARD
LEAVES IN LIGHT AT THE SCREEN'S RESOLUTION** (it left in hard pixels until
the operator's 2026-10-27 ruling, below): the flying card is the TOP layer,
never translucent, with every light UNDER it; it burns into light under a
glaze confined to the card (`.dkBurn` inside the isolated `.dkFCard`, where
`dz4` still means gone); its shade and halo are smooth canvases and its ring,
rays and landing hit are SVG, drawn at full size and only ever scaled down
(`theCardLeavesInLightAtTheScreensResolution`, on a held clock). **THE
LANDING NEVER WASHES THE MEADOW** (§15): the card casts an INK shadow, its
ring, rays and impact stay SOLID with a feathered ink edge (thin gold over
green averages to olive in 8px blocks — that edge is what keeps it gold),
and the Legendary flash DARKENS — the
pale full-screen flash it replaced turned 88.6% of the play area's 8px
blocks olive. **A REFUSAL IS SAID ONCE, ON THE CARD**: the line above PLAY (a
third line before an ellipsis), a shake, a toast in the note style; a
refused PLAY is a dark plank reading "Can’t play now" and promises nothing
more (it said "Plays at once"); a lifted card hides the sheet under it and
sits over the toasts. **THE AIM ANSWERS THE FINGER**: a touch tap lights ✓;
the truce warning reads as sentences ("… Tap ✓ again to confirm."); an
answered refusal leaves the moment the mark is valid; the reticle is an SVG
scaled as a vector (`theAimIsDrawnAtTheScreensResolution`); the reach's
floor is a flat dark step and the buildings' ring opaque dashes, never a wash
of the card's colour; and a reach wider than the screen fits its aim (`fx.aimFit` →
`DeckUI._aimFit`) — a cancel gives the zoom back, a play hands it back after
its moment, the player's pinch always stands. **THE LANDING TOAST IS THE
RESULT**: every apply returns `r.msg` saying what it DID ("A signal fire
burns — 9 tiles charted, watched for 3 days."), a second copy says it runs
on, and falling back to the card's text is a bug
(`everyPlayOfTheSliceSaysWhatItDid`); an act that letters its own words
toasts nothing (`narrates`: Starfall, Dragonfire, the Pact, the Sun, Kraken's
Call, the three cinema cuts), so a strike says it once and never as the red
alarm (`aStrikeSaysItOnceNeverAsAnAlarm`), and while a cut's top bar is in
the toasts step below it (`--dk-cine`). The sheet jumps by tier and builds
each face once (`DeckUI._cells`); a collection opened from the reward lands
on the new cards, marked NEW.

**THE SETTINGS PAGE** (`js/settings.js`, tests/settings.mjs — operator: "the
save rate options buttons are too large… let's add the ability to send in
crash reports, bugs, and new product ideas… include under settings Patch /
Update notes… overhaul the whole settings section"). A carved, tabbed page —
General, Load & Save, Feedback, Patch Notes (Audio folded into General at build
214, and over a game the pause's Game tab heads them: **THE HUD IS BIG,
DRAWN AND ONE MENU**) — PUBLIC since build 106 (it
was staged behind the card test link from build 100): `SettingsPage.live()`
is `PUBLIC || Deck.devOn()` and `PUBLIC` is true. The old screen stays in
the markup byte for byte (pinned by a hash) as the page's STAND-DOWN — a
cached older script, or `PUBLIC` turned back off — and still paints itself
there. **LOAD LIVES IN THE SETTINGS** (build 224 — the operator: "Move load
from main menu to settings; make it clear where load is it inside
settings"; `SettingsPage.loadOffered` / `openLoad`, title.mjs
`andLoadLivesInTheSettingsLoadAndSaveTab`): the title has no Load plate; the
Saves tab is named "Load & Save" (on a phone over a game, where the strip
holds five and the Game tab carries Load, "Saves"), and its FIRST card,
Saved Games, is one lit plate, "Load a game", which opens the Load page
with `Screens.backTo` 'settings' — its back arrow (`loadBack`, Escape) comes
home to that tab, whose own back goes to the title; over a game it opens the
pause's Load (`backTo` 'paused'). Never on the journey's title, which puts
Load away. **ONLY REAL SETTINGS**: every
control changes something the game reads, and a section with nothing real in
it is not drawn (no Controls or Graphics tab, no language picker — the game
has none). The autosave cadence is one small segmented bar. The unread dot on
the title and pause plaques is a CHILD element, never `::before`/`::after`,
because the plaque draws itself with both. **ITS CHROME IS NEVER CHUNKY**:
every raster on every tab, at 320×568 through 1920×1080 (a phone on its side
included — it is 3× and takes the wide rail), is CSS size × 3 ≤ its natural
size; the frame's corners are SVG (`cornerSvg`); the patch-notes painting is
a SCENE, held to 2× on a 2× desktop. On a wide window the frame IS the page:
one height on every tab, header and frame centred together. **FEEDBACK GOES
OUT TWO WAYS AND IS NEVER LOST** (`js/feedback.js`): FormSubmit's AJAX
endpoint to `Feedback.TO` — the operator's ALIAS, never the address (the real
inbox appears in no shipped file, `theInboxIsNeverInThePageSource`;
FormSubmit activates per SITE, so a new host's first report sends one
"Activate Form" email) — and a copy through migration 0009's
`submit_feedback`; written to an on-device outbox FIRST and retried on load
and on reconnect until both are answered ("needs activation" is not sent).
**THE PLAYER IS TOLD "SENT" UNLESS THE WAIT IS THEIRS** (operator, on the
first live report: "Saved on this device… This doesn't make sense; shouldn't
it just say sent?"): a relay that has not taken a report YET (activation, a
refusal, a 5xx) retries quietly and the player reads "Sent — thank you";
only a report held for want of a CONNECTION (`Feedback.offlineHeld`) says
"Saved — we'll send it when you're back online" and wears the tab's
waiting line, because coming back online is the one wait they can end;
the sender's email required "so we can reply"; 20 seconds apart, five an hour;
live site only (the telemetry rule — a test installs the mock). The error
recorder (the last 20 JS errors, attached to a Bug or Crash report by
default) runs for everyone but sends NOTHING unless the player submits.

**THE NIGHT TITLE** (`js/titlescreen.js`, `tests/title.mjs`, art in
`assets/ui/title/`, masters in `assets/masters/title/` — operator: "the
buttons are kind of bland, pixelated… the background also feels a bit
bland… something closer to the quality of the Victory and Loss pages…
versions for phone and desktop… push to the cards test page"). PUBLIC since
build 106 (staged behind the card test link from build 101):
`TitleScreen.live()` is `Boot.TITLE_PUBLIC || Deck.devOn()` and
`TITLE_PUBLIC: true` sits in index.html's inline boot block — there, not in
the JS file, because the splash must decide before any script file parses.
`Boot.title2` reads the same answer before the first paint, and the contract
holds `Boot.title2 === TitleScreen.live() === true` in eight cases of the
link and the storage, a throwing storage included. **THE GLEN IS RETIRED**
(`theGlenIsRetired`): the splash's and `#scrTitle`'s own `<picture>` markup
carry the night's sources EXACTLY as `Boot.T2_SRC` / `T2_IMG` build them,
on the night's own dark (`#0a0d18`, `Boot.T2_BG`), so nothing asks for
`assets/ui/title-bg*` any more (the files stay in the repo, on no path).
`Boot.t2wear` still lays its copy (the picture and its shade, `T2_SHADE`,
part of the SCENE) over the markup's and hides it — the same URL, so the
browser fetches each file ONCE for all four pictures
(`andFetchesOnlyThePictureItWearsOnce`), and the title with its chrome hidden
is the splash pixel for pixel. A 404 stands the painter down: `.t2lost`, the
plaques on the night's dark, the splash still lifts. The lift waits for
t2wear's picture (`G.titleGlenUp` asks `TitleScreen.glenImg()`), never for
the markup's copy under it. The night's URLs carry `?v=` by hand in the
markup AND the boot block, and must equal `CFG.ART_V` — `bump.cjs art`
restamps them both. **THE
ART**: the reward valley the night before the dawn — roundhouses, palisade,
the hall on its rise, pines, mountains, the clan at its fire, and a comet
over the hall (Starfall, the deck's one hint). Wide for ANY landscape window
(`(min-aspect-ratio: 4/3)`, so a phone on its side gets the valley, not a
strip of the tall), tall for portrait. **TWICE THE PAINTING'S PIXELS**
(operator, 2026-10-28: "a slightly higher pixel count backdrop. It clashes
with the high quality cards… We don't want to lie about the game quality"):
each file is its PixelLab master through ImageMagick's Scale2x (`-define
magnify:method=scale2x -magnify` — the stair-steps halve and round, every
colour is the master's, nothing is painted in; PixelLab paints no scene above
688x384 and running a downloaded upscaler was refused), the wide then doubled
nearest-neighbour (2752x1536, 87KB) and the tall shipped as it comes
(768x1376 — the size it always was, so a phone's memory is unchanged);
lossless webp with a jpg behind it, and the contract checks a real share of
the master's pixels split and none blurred; `Boot.t2fit` draws nearest-neighbour only on a
2x/3x screen that shows it at or above its pixels, and smooths the last step
down on 1x. Its URLs (`T2_SRC`/`T2_IMG`) are markup in all but name: the
`?v=` is hand-kept and must equal `CFG.ART_V`. **THE PLAQUES ARE VECTORS
BUILT TO THEIR BOX** (`TitleScreen.plaque`, one inline SVG per plaque in CSS
pixels, rebuilt by a ResizeObserver). **THE TITLE WEARS THE SETTINGS PAGE'S
PLATES** (build 206, `TitleScreen.PLATE` / `notch`; tests/title.mjs
`newGameIsTheOneLitPlate`, `andEveryPlateIsTheSettingsPagesPlate` — operator:
"intuitive and clean… re-review the settings menu because I really like
that"): the carved walnut — grain, gold-leaf rim, groove, a strap and garnet
on every corner, New Game gold, the Leaderboard navy — is gone. Every plate is
js/settings.js's `.sxBtn` drawn as vectors: its corner (`notch`, the
settings `--chamfer` — a 4px 45° cut since build 215, the lines drawn along
it by `ring` so they turn the corner unbroken, the quiet plate's gilded by
`gild`: **THE PLATE IS CLOSED**), its face gradient, a 2px dark edge with one
thin gold line inside it, a band of light along its top and of shade along its foot,
cream Cinzel caps; the ONE primary (New Game; BEGIN on the journey) is `'lit'`,
the settings page's chosen tab (`.sxTab.on`: an amber face, a bright gold line
with a darker one inside it, cream letters). Hierarchy by light and size,
never by ornament. **AND THREE FACES KEEP IT FROM READING AS ONE GREY LIST**
(build 224 — the operator: "Give leaderboard back its blue color, and make
store and cards buttons golden. Keeps the menu from being too monotonous";
`TitleScreen.KIND` / `PLATE`, title.mjs
`theLeaderboardIsBlueAndTheMarketplaceIsGold`): the Leaderboard is
`'navy'` (the reward screen's navy under the quiet plate's gold line), the
Marketplace `'gold'` (struck gold banded like beaten leaf, dark letters and
icons; since build 225 the Store and the Cards are this one plate), the same
corner and lines; New Game stays the one lit plate. The menu is Continue,
New Game, the Marketplace and the Leaderboard, all one height, over the
secondary row (Settings and the Guide; Load left for the Settings), one block
with the logo in the middle of the column (`andTheMenuStandsInTheMiddle`).
**NOTHING TO CONTINUE, NO CONTINUE** (build 238 — the operator: "If you won /
lost your last game and don't have a current game, hide the Continue button,
re-center the other buttons"): a Continue that can only say no (a finished
run, no saves, the cloud off) is put away (`#btnContinue.gone`, set by
`Screens.onTitle`'s `finish`), and the block closes up round the middle;
while the saves are looked for it stands greyed, unless the device's last
game has ended with nothing played since (`Backend.lastFinishAt`), so the
usual case never jumps (`andANoSavesContinueIsPutAway`). Vector icons throughout — the secondary row included,
since two by two leaves every label room at 320px. No stepped or pixel icon;
every raster but the backdrop is within its pixels at 3x. A press moves the
plate with `translate`, never `transform`: the pop-in's held frame swallows a
pressed transform (it always did on the old title); `.hi` / `.lo` / `.dim`
are the press's layers. `TitleScreen.caps` / `metal` / `oct` stay for the
trial and origin cards (`CardFace`). Everything is scoped to
`#scrTitle.t2`, so the pause menu's `.plaques` are untouched. **THE FIRE
BURNS AND THE COMET BLAZES** (operator: "the fire just has a few sparks, same
with the comet… make those a little more animated"): a breath of light, a
hot core flickering at its own pace, three flame-licks, sixteen embers and
five darting sparks, smoke drifting off; the comet's head pulses, light runs
down its tail (`TitleScreen.TAIL`: its angle and length in master pixels per
crop), sparks shed back along it, and now and then the head flares into a
four-pointed star. All of it sits at `TitleScreen.ANCHOR` (read off the
masters; the contract reads them back off the shipped files, so a new night
must bring new anchors), compositor-only, a fixed scatter, and still for
reduced motion.

**THE CARD ANNOUNCEMENT** (`js/cardintro.js`, tests/card-intro.mjs; art in
`assets/cards/intro/`, ART_PLAN "The card announcement" — operator: "an
epic card tutorial screen… make sure there is an x to close it out. Try to
get people excited"): the first title a device opens with the deck on wears
five screens once the splash has lifted (`AFTER_LIFT_MS` past `Boot.done`) —
CARDS (the operator's own line, five real faces fanned one per tier, the
Legendary centred), EARN THEM, PLAY THEM, FIVE TIERS, CHASE LEGENDS. It is stamped seen
WHEN SHOWN (`neo-cards-intro`, through `Deck._get/_set`, so a storage that
throws still shows it once a session and never twice) and comes back on
purpose from the collection's "How cards work" and `?cardsintro=1` (deck on
only). **Only over the title's demo world** (`_canAuto`: never a run, a
pending draft, the reward screen or a lesson), and `Screens.show` takes it
away the moment its screen is left (`CardIntro.onScreen`). **SEVEN TENTHS ON
A WIDE WINDOW** (operator, 2026-10-28, on a laptop at 125%: "Shrink all
tutorial screens by 30%. They are too large right now"): a panel that is
not a phone's is drawn at `CardIntro.SHRINK` (0.7) — width, type, ornaments
and gaps all ride one CSS variable, `--k` (1 on a phone, whose panel is its
screen). A 44px touch target keeps its 44px, and a card face keeps whole
device pixels and never drops under the art's own size (176 CSS px, where
most desktops already showed it), so the panel's HEIGHT is measured
(`_sizePanel`): seven tenths of 770 on a 125% laptop, taller only as far as
its tallest screen needs on a 1x or 2x screen (~626), one height for all five
screens, never its old 770. **The operator's words, word for word**: EARN
THEM reads "Every victory earns a card, and so do hard-fought losses.", the
victory road "A good win +1 card, a hard-fought win a chance at +2 cards."
(build 223: the second card is a chance now) over its +1 / +2 card pips (each count kept with its pips, `.ciG`), and the defeat road is
its heading and one line — the deeds and days meters and the verb list are
gone. Its emblem is a TORN WAR BANNER (`CardIntro.SVG.fight`): crimson
cloth torn into strips at the fly, holes burnt through it, an arrow in the
cloth and one in the pole, the spear it flies from snapped and leaning —
the split shield before it "looks like a cracked egg" (operator), and the
contract refuses a shield coming back. PLAY THEM shows TWO cards, War Band
and Starfall (the third ran the last card and the deck button over the
panel's rim on a 125% laptop, and cramped a phone's captions); the stack
rule counts `PLAY.length`, the fan's `--n` centres on the middle, and the
contract holds the deck button and both cards inside the rim. A compound word never breaks at its own hyphen
(`.ciNb`). **The tiers have a screen of their own** (operator: "clean, well
laid out, and easy to read… no more than a sentence on what improves at each
level"): five rows on a dark plate, Stone first, a gem, the name in the
tier's colour with its rarity, and one line from `CardIntro.TIER_LINES` —
whose `backs` names the cards behind the line, and the contract checks each
is of that tier. The Hard odds and the pity moved there as its foot; CHASE
LEGENDS is the two prizes under "The harder the fight, the rarer the card."
**Every number is the rule's own**: the copy reads `CFG.CARDS` (DROPS.hard,
PITY) and `Deck.TIERS`, the +1 / +2 are checked against `Deck.settle`, and
every claim against `Deck.eligible` / `great` / `settle` / `play` — retune a
rule and the words follow. **Its chrome is never chunky** (operator: "some things are
pixelated, like the ribbons"): every ornament is an SVG from
`CardIntro.SVG` or a raster holding at least 3 image pixels per CSS pixel;
only the card faces and the dusk backdrop are art. **The prizes wear no
beast** (operator: "the kraken behind the card and a second dragon on top")
— the Kraken's Call and Dragonfire paintings already show theirs. **The
tiers are level** (operator: "the diamonds… are not level and some of the
text is jumbled"): five identical gems in one column, every name in one
column on one line with its rarity, every line in one column (a phone puts
it under its name), and no scroll from 320 to 1920px.
The laurels shrink from their feet to clear the X (`_clearX`); the sparks
rise only in the card area, with holes cut round every caption and the
tiers' list (`_sparkRoom`); a screen's fit is measured at rest (`_settle`,
`.ciMeasure`), so a screen that fits never scrolls and one that must fades
at its edges. The dusk behind the panel ships at twice its master's pixels
(Scale2x, 1376x768), like the night. **It arrives in silence** (a cue before the player's first
touch is refused by the browser). Off, the file defines `CardIntro` and
nothing else.

**THE REWARD SCREEN WEARS SUPPLIED ART** (`DeckScreens._want` / `_artBg` /
`_plinth`, tests/deck-screens.mjs §5c–5d, §7 — operator: "drastically
increase the quality of the background images… Have Pixellab create it…
appropriate space between the title and the card… the pedestal… high
quality"; then "Victory and Loss screens look much, much better"): the
backdrop and the plinth land by FILENAME from `assets/endgame/reward/` —
`win|loss` × `wide|tall` as lossless native-size WebP (688×384 / 384×688,
the dawn valley and the burning dusk) with a 2× JPEG behind each,
`pedestal.png` (a carved granite altar with gold knotwork, cooled for a
defeat by compositing alone) — and a 404 (asked twice, 1.5s apart) leaves the
procedural land and the DRUM, drawn into the same `PLINTH` box so the card's
foot never moves. A desktop draws the backdrop at a WHOLE upscale and lets the
browser smooth the last step down (`_blitBg`); a phone draws it
nearest-neighbour; nothing reads a pixel. The pictures preload from the title
when the deck is on. `PLINTH {w, h, ty, foot}` is the one geometry the
stage's CSS, the card size (`_cardW`) and the plate's overlap on a phone all
read — change the pedestal art and change it with it. The card stands `--gap`
clear of the banner (16 / 24 tall / 30 wide; `theTitleNeverCrowdsTheCard` at
five sizes). **ONE SPACE BETWEEN EVERY PART** (§5e
`everyPartStandsOneSpaceApart` — operator, 2026-10-28, on a home-screen
iPhone: "very crowded. Let's remove the text about cards played. Keep the
borders… shift the card and title down, and the claim button up so they're
centered and equally spaced out"; then "You can also remove Cards In Your
Deck… Those additions are fine on desktop though, so maybe we just remove /
hide these things on mobile?"): on a PHONE the cards-played list and the
deck tile are hidden (the score's line still says Card-assisted, the corner
deck still carries the count), the column fills the screen and five
`.ceSp` spacers share its spare height EQUALLY — above the title, under it
(never under `--gap`), between plate, score and buttons (inside `.ceMain`,
which takes two shares) and under the buttons — each starting at the old
6px, so a screen that cannot hold it all (a 2x 375x667 SE carries the full
176px card) scrolls from its head at the old tight gaps. Measured: 20-25px
apart at the operator's 390x785 under the clock (7.5 with the deck tile
still in), 39-43px at 390x844, 50-54px at 430x932, all inside the frame's
lines. **On a phone the score is ONE row** ("Final score: N", the day and
difficulty gone, the card-assisted mark the only line under it — operator,
2026-10-29: "the bottom buttons cut off… cut the one sentence about the day
and difficulty"; deck-screens `onAPhoneTheScoreIsOneRowWithNoDayLine`); a wide
window keeps all three lines. **THE CARD STANDS AS BIG AS THE ROOM, AND A TAP HOLDS IT UP TO BE READ**
(`DeckScreens._fitCard` / `_watchFit` / `_tapCard`, `FIT_KEEP` 12, `FIT_MAX`
352; deck-screens §5f — operator, build 192, on a 393x664 Safari phone whose
card stood at 117px: "make the card on the pedestal bigger… when you click
the card to see the back it's unreadable"): `_cardW` is only the floor; on a
phone the column is MEASURED and the card grows a whole multiple at a time
while every space keeps `FIT_KEEP` and nothing scrolls (176 there, 235 on a
390x844, 352 on a portrait tablet), measured with the plate already naming
the card, the score at its final number and — on a page with a cloud whose
win may yet be asked a name — the name box and its note in place, so nothing
jumps when they come in; a later change of the column's words re-fits it
SHRINKING only (a ResizeObserver on the column's parts, never its spaces).
A tap on the card no longer turns it where it stands: it grows into a closer
look (`.ceLook`, `Deck.lookFit`, never smaller than the plinth's card) and
turns to its back; a tap turns it over and back, the dark round it, the ✕ or
Escape put it down, CLAIM puts it down first. A JOURNEY WIN says nothing under
its score (`Prologue.endLine` is a defeat's alone; the board's held line is
not shown for `S.scenario`). On a phone the Leaderboard rides the buttons' row as a square navy
plaque with a podium (`PODIUM_SVG`, aria-label "Leaderboard") — under Claim
it sat below the fold. A WIDE window keeps the run beside the card with
the played list, the deck tile, its own gaps and the Leaderboard in its
words. **AND ITS CHROME IS NEVER CHUNKY** (§7, the same ruling as the
effects): the ribbon (navy and gold for a win, slate and silver for a loss),
the laurels, the deck icon, the close, the sparks, the corner brackets, the
heading's knot, the collection's tier tabs and the deck sheet's gems are
vectors; every other image on those screens, at 390×844@3 through
1920×1080, is shown at or below its own pixel size on a 3× screen, nothing
requests pixelated drawing, and the pedestal — scene art — is held to 2×.

**EFFECTS ARE DRAWN AT THE DEVICE'S OWN RESOLUTION** (operator ruling
2026-10-27, on a desktop with Golden Age playing: "can you improve the
quality of the map special effects… looks pixelated… When characters slam
down… the rays are pixelated again… higher pixel count"; `R.fx*` in
render.js, deck-fx §14, and every effect group's contract). The world's ART
stays pixel art — terrain, buildings, units, the beasts' own sprites, the
card paintings, the painted scene backdrops. Every special EFFECT — a card
act's light, sun, rays, beams, glows, rings, sparks, shock waves, flashes,
vignettes and titles; the dragon's breath and shadow, the kraken's foam and
spray, a star's trail — and the card's own chrome (the flight, the aim, the
HUD chips) is drawn smooth and antialiased, crisp at dpr 1/2/3: no 2px
cells, no `R.pxDisc` light, no snapping to the art's grain, no stepped
dither, no `steps()`, no canvas blown up nearest-neighbour. Soft glows and
gradients are allowed. Still held, because they are about READING the map
rather than style: no lime/olive wash over the meadow, no warm light pooled
flat on the ground, nothing drawn in the black (a sky-layer act clips itself
to the board — `TX.skyBoard`, `GrowFX.clipped` — since `drawCardShows` clips
only the world layer), and no added full-screen canvas (the world canvas at
`R.dpr` already lands smooth paths at the device's resolution). The shared
helpers: `R.fxPx`, `fxDev`, `fxTone`, `fxA`, `fxLight`, `fxGlow`, `fxRays`,
`fxBeam`, `fxRing`, `fxSpark`, `fxDot`, `fxMotes`, `fxVignette`, and for the
beasts `R.fxFlame` / `fxFoam` / `fxDrop` / `fxPuff` / `fxChunk` with
`Beasts.softShadow`. **The hue is tied to the lift** (`R.FX_TIE`), and **a
pale light is tied twice as hard** (`R.fxTie(tone)` — pale, white and steel
light read khaki over the meadow at the plain tie; a line, all edge, 1.5×);
a stack of screens lays its hue LAST (`R.fxBeam`), or the gold drifts to
lemon. The world's own eclipse limb keeps ITS ruling (a hard pixel curve,
specials §3b); the minimap's marks stay on its 2px grid.

**AN ACT'S HOUSE STYLE** (the `R.LIGHT` block in render.js; each group's
contract pins its half). **LIGHT IS THE TIER'S AND LIES ON NOTHING**: a body
of card light is `R.glow` — a HUE pass ('color') turns what it falls on gold,
then a continuous lift tied to it — because gold ADDED to a meadow is lime
and a thin gold paint is olive; small marks are opaque ramp colours (`R.goldInk`); the
tone is the tier's (`R.LIGHT.TONE`: pale Stone, `'bronze'` Bronze — never
gold — gold above). No light pools on the ground, no whole-frame gold flash,
a building catching the light is SCANNED in hard pixels (`TX.scan`), never a
flat silhouette, and fog drawn back is one path, never a rect per tile. **AN
ACT NEVER FADES A PICTURE**: nothing is ADDED ('lighter') over the open scene,
and a piece of ART is never cross-faded through alpha; an act's dark is
`R.stepVignette(…, R.openBand())` — smooth now — round the OPEN band
(full-screen, its top and bottom sat under the HUD and read as side bars);
and every act's words go through ONE title, `R.actTitle`
(`everyActLettersItsWordsThroughOneTitle`). **ONE BORROWED CAMERA**
(`Deck.view`, the kraken and the spy): ticked OUTSIDE `R.draw` by
`dragonfire.cam` (the frame's shake puts back a camera moved inside it),
given back on the spot by a touch, borrowing nothing under reduced motion,
and always handing the view home (the spy's flight left it in the rival's
town). **A SHOW MAY STAND IN FOR A BUILDING** (`show.veil`, asked by
`R.cardVeil` only while a show runs) **OR HOLD ITS OLD LOOK**
(`R.cardHeldLevels` → `R._cardHeld`, a show's `held(s, p)`): a card that
changes the state at once but tells it in turn — Enlightenment's town rising
building by building, the Foundation's site climbing its stages — answers
id → level (or `{stage}`), re-asked once a frame in the building pass and read
by `R.wornSprite` and the site branch; render state only, every rule sees
the new level from the first frame. **A show's data must never carry `id`**:
`R.startCardShow` copies it over the show's own id and the show silently
vanishes (the Foundation passes `bid`). **A CARD'S STAR LEAVES A CRATER**
(deck-fx): it drops steep from above the screen on one smooth tapered trail,
its blow flashes cool and brief and lies on the board only, and the struck tile becomes `T.RUIN` on the rubble clock wearing
the star's crater art (`S.deck.craters`, `R.cardCraterPaint` — a pure
function of the remembered ground, inside the pit's ±2 repaint, so cache ==
rebake and it heals with the rubble). Two traps: `'destination-in'` clears
everything outside each shape it is given, so build a mask as ONE path and
fill it once; and per-cell `fillRect`s at a fractional zoom part into a net
of seams, so paint pixel art into a small canvas and scale that up.

**THE ORBIT AND THE CHIP ARE DRAWN AT DEVICE RESOLUTION** (operator ruling,
day 26, on the iPhone with Bountiful Land running: "I don't love all the
dancing grass… the special indicator in the top (says 13d), is pixelated…
the circle of yellow dots is also a little pixelated… let's do something
again subtler, and higher pixel count… a small glittering gold orb that
travels along that circle with a trail behind it… after 3/4 of the circle
it's gone" — it overrides the critics and the house style where they
differ — and the 2026-10-27 ruling, **EFFECTS ARE DRAWN AT THE DEVICE'S OWN
RESOLUTION** above, widened it to every effect). Every RADIUS the game marks
wears only `R.drawOrbit` — a card's (Bountiful Land, the Watchfires' longer
reach round a selected tower or War Camp) and the game's own: the placement
ghost's effect radii, the heal zone round a hurt unit, the rally reach (the
operator: "swap out the same boring circle for the gold circle"; each ring at
its own phase, `R.RING_PHASE`; tests/placement.mjs §15): one gold
bead on a 10.5 s lap (`R.ORBIT`), each circle at its own phase, its thread
(1.25 CSS px × `R.dpr`) tapering to nothing by 270° — by width, never alpha,
never 'lighter' — in the ground pass, clipped to the board, render time only.
**Bountiful Land draws NOTHING over its zone**, at the play or for the twenty
days: one fine gold ring sweeps out from the hall and unwinds into the orb.
The timer chip is an inline SVG (`DeckUI._chipSvg` — a fine ring, the
card's glyph from `DeckUI.CHIP_ICONS`, the HUD's own type), crisp at any
resolution or zoom; `DeckUI.chipRatio` is gone. One limit, measured: the world canvas stays capped at 2×, so on a
3× phone the orb is scaled up smoothly — a true 3× layer is another ~12MB
canvas iOS would purge. Pinned in deck-growth §10b/10c
(`bountifulLandDrawsNothingOverItsZone`,
`bountifulLandWearsTheOrbitAndNothingElse`, `andTheWatchfiresReachIsTheOrbit`)
and deck-ui `theChipIsAVectorDrawnAtTheScreensOwnResolution`.

**THE TOWN'S CARDS** (`js/deckfx-town.js`, tests/deck-town.mjs — the four
goods, Mending, Master Builders, Watchfires, Stone Skin, the Unbreakable
Hall). **GOODS ARE A GIFT, NOT A HARVEST**: `S.res` alone, never
`S.stats.gathered` or a `G.rand`; their `fly` keys must equal the goods the
card's TEXT names, the play brings the hall on screen (`showAtHall`, read by
`DeckUI._dest('bar')`), and the pile lands on ground nobody stands on
(`TX.spot`) inside the SAFE view (`TX.safeRect`: clear of the HUD, the
minimap and the toasts), its counts cream on a dark rim (`TX.label`), the
caravan's cart only on a road of land. **AND THE BAR PAYS ON IMPACT** (§12):
its number is HELD and steps up as each piece lands (`r.pay` →
`DeckUI.pay`) — the goods come down a tapered shaft piece by piece, the
caravan is the game's own cast (a cow in the shafts, a villager at its head)
paying crate by crate, Forager's Cache a basket set down at the hall's door.
**THE NUMBER SHOWN IS THE NUMBER TAKEN**: `Bld.damage` asks `Deck.bldTakes`
before its one subtraction and RETURNS what the building lost, which
`Combat.hitBuilding` floats, whole ("Held!" only when nothing was taken) —
with no card, byte for byte the old float. **THE HALL HOLDS AT A SLIVER** (2%
of max, never under 1) on BOTH roads to `tc_destroyed`, the wildfire's too;
the rival's Wonder still ends the run. Stone Skin is a
`Deck.mult('bldHurt')`: a blow is halved, then held — and it is STONE, not
light (the town turns granite and keeps a sleeve of it; a halved blow floats
in the skin's blue and throws chips); the Hall's swallowed blow flashes the
dome's outline, never a fill, and the ward's end is a note on the screen.
**WATCHFIRES LENGTHEN THE ARROWS, NOT THE WATCH**: ×1.5 reach and attack for
the player's War Camps in ONE expression (`Math.round(lv.atk * wfA)`, shared
with the Swallowed Sun's softening) and for the bows on the player's towers
(`Combat.perchMult` — since build 148 a player tower shoots only through
them), the fumbles' `G.rand` draws where they were; the farther band strikes
only ground the player SEES and the burning arrow flies only while the card
runs, both asked of the player's forts alone; a selected tower shows its
bows' longer reach as the orbit (`watchfires.reach0`: none with nobody up). **A MASTER BUILDERS CHARGE IS SPENT AT THE ✓, NEVER IN `Bld.place`**
(`Deck.masterHand` / `masterRaise` from `UI.confirmPlacement`): `Bld.place`
is also the rival's, the start package's, the origins' and the wall drag's
(three charges for one drag). Never walls, gates or the Wonder (`finish` on a
Wonder IS the win); the site goes through `Bld.finish` (`noAutoAssign`, a
station takes its hand) and scores as built — it was placed and PAID for —
and plays the building's own three raising stages in its place (`show.veil`);
a charge in HAND draws nothing in the world, only the Build tab's badge
(`#bmToggle[data-mb]`). **Charges wear a chip** (`fx.chip(n)`, or `chargeKey`
for charges kept under another key: the Pact's owed bands, `'pact'`, and a
waiting Foundation, `'foundation'` — `theBandsOwedWearAChip`; Age of
Marble's `marble` is a rest-of-run flag and wears none). **MENDING MENDS WHAT
STANDS** — never a work site or a bridge — and scans gold over the real
sprite (`TX.scan`). **AN OVERLAY WEARS THE PICTURE THE BUILDING PASS DREW**
(`R.wornSprite`: cut from the intact sprite, a burned roof came back as a
ghost), from ONE world-pixel mask per sprite (`TX.mask`) coloured through one
scratch — per-colour full-size copies cost 8.6MB, the canvas memory iOS
purges the terrain to win back.

**BLACK SHIPS: A HARBOUR AND TWO WARSHIPS** (`Deck.FX.black_ships` in
js/deckfx-army.js, its art `assets/cards/art/black_ships.png`, migration
`0021_card_black_ships.sql`, tests/black-ships.mjs — operator, build 247:
"Create an iron card that is a level two dock with two fire ships that comes
with it"). The 37th card, Iron, an Army card. It plays at once: a Dock at
LEVEL 2 (level 2's health, finished, `paid: {}`) on the open water nearest
the hall — the quay's middle within `RANGE` (14) tiles of the hall's middle,
nearest first, a row then a column breaking ties — and two Fire Warships
(`Units.spawn {card}`) on their own water tiles beside it. **THE CARD IS THE
DOOR, NOTHING ELSE BENDS** (an origin card's gift): the site is one
`Bld.canPlace('P', 'dock', …)` accepts but for the hall's level (`reqTC`) —
answered by `siteOk`, which asks the checks canPlace skips after that gate
(every footprint tile explored; in another tribe's yard only within
`BUILD_RANGE` of a building of the player's) — and with room for both hulls
(`berths`). Placed through `Bld.place` free and instant, so it never passes
`Bld.finish`: no deed, no order day, nothing scored, no RNG drawn. With no
hall or no such water the card is kept and says why (the sheet's `can()`
says it first, memoised a second per world and `_blockGen`). THE MOMENT:
the play lands on the water (`dest`), the dock rises through its own three
raising stages under the Iron tier's steel column (`show.veil` asks Master
Builders' `stage` — no stages where js/deckfx-town.js is not loaded), then
each hull drops in its own beam (`A.arrive`, no clods on water; unseen and
untappable until then, `R.startSummon` tone 'none') with a ring of foam, a
splash each and the war horn. **0021 MUST BE PASTED BEFORE THE BUILD THAT
DEALS IT GOES LIVE, AFTER 0020** (and again after any re-paste of 0008, whose
seed retires every card it does not list): without it the record refuses to
grant, buy or sell the card. tests/deck-sync.mjs replays every later file's
`insert into public.card_catalog` after 0008's seed.

**THE ARMY CARDS ALL COME THROUGH ONE MUSTER** (`Deck.summon` in
js/deckfx.js, `js/deckfx-army.js`, tests/deck-army.mjs) — every fault the
survey found was the muster's, not a card's. **One to a tile, on ground the
first can WALK to**: `Bld.spawnSpotAt` asks the ground, never who stands on
it, so the first unit takes the doorstep and each other the next free
`Bld.spawnRoom` tile `Path.reachFrom` joins to it (or a channel puts a third
of the legion on the far bank). **A card's soldier is not a trained one**
(`Units.spawn(…, {card: true})`: origin stamps, no sky-iron, no
`S.stats.trained`); they count, eat and may pass the cap, and the cards say
so (`everySoldierCardSaysTheyEatAndCount`). Each waits for its flash
(`R._unborn`) on a `'muster'` task in SIM time, so it rides a save. **THE
FAN** (`Deck.summonFan` / `fanPlan`): every army card's people land on their
OWN place of a fan on the hall's open side, each whole sprite on the open
screen (`fanOnScreen` — `R.onScreen` counts a rider half off the edge as
seen), engines a tile and a half apart, foot in two ranks facing out; they
hold for the card's beat (`FAN.hold`), then are free where they formed. One
beam per unit (`armyFx.arrive`), full height, smooth light in the tier's own
hue — the drop a streak with a white head, a white first frame, the column
narrowing, a smooth shock ring with a trailing twin — the hall drawn over it
(`theBeamsAreSmoothLightInTheTiersOwnHue`). Nothing an army act lays is a
rectangle on the art's grid (`everyActsLightLaysNoRectOnTheGrain`); dust is
screened, then hued, and shrinks as it thins, never a brown blot, and the
Legion's stamp kicks its dust out sideways, never a ring
(`theLegionsStampKicksDustSidewaysNeverARing`). **THE CINEMA CUT** (`armyFx.cinema`) is the Imperial and
Enlightenment acts' alone (the Legion, the Battery, the Host): shell-black
bars, 12% of the open frame each, the name and line lettered through
`R.actTitle` in the lower bar, the fan planned inside them
(`andNobodyLandsUnderABar`). **WHAT IS NOT DRAWN IS NOT THERE TO TAP**
(`R.unitHidden`): an unflashed unit or a ghost still under the ground answers
`R.unitHit` with `Infinity` (the tap contract's rule 1). **THE WAR-WOLVES
ANSWER TO THE HALL** (`u.warWolf`, `Deck.packSense`): a mark the pack CHOSE
is let go past its home ground, but a wolf struck or ordered fights to the
kill, leashed only from where the fight began (`u.packFrom`) — the first cut
turned its back on its attacker; then home to its OWN den (`u.den`;
`formationMove` packs two to a tile). Owner `'P'`, never wild: no meat, no
corpse; it wears the tribe's COLLAR, painted into its own frames
(`Deck.warWolfKey`, cached per tunic), never a dye ring on the ground. **A
GHOST IS NOT A PERSON** (`u.spectral`): ONE predicate, `Units.mortal(u)`,
keeps it out of `popUsed`, `foodUpkeep` and `desertHungry`, hull cargo
included (a bare `cargo.length` would count it); no sky-iron, no Heal, no
"was killed" toast, and EVERY ghost fades when the host ends, aboard a hull
too. **It keeps its POST** (`Deck.hostSense`, `u.den` = where it rose): it
takes foes onto that ground, lets a runner go at the leash and walks back
after every fight (it used to end five tiles away); a walk the player orders
moves the post, a stance or doctrine overrides it. It is an INKED figure — an
opaque outline one world pixel round a body dithered on the CANVAS's own
pixels (`Deck.ghostBlit`: a 4×4 ordered pattern laid on the device grid,
thinning toward the feet, coming apart in the same fine pattern as it
gutters and fades), never alpha or added light; on the art's grid a
knocked-out pixel was a 5–6px block at dpr 3 and the host read as checkered
tiles (operator ruling 2026-10-28, `aGhostIsAnInkedFigure`) — and its fade is a `'note'` toast (a plain `G.log` never reached the
screen). Its light is drawn in the SKY pass, or the host's own dark dims it.
**VETERANS RISE ONE RANK, ONCE** (`Deck.promote`): base and second rank
become the champion, champions and engines take `u.vet` 1.25 — an engine's
STONE too, folded into `Combat.bldAtkOf` for both siege sites — and the rank
is worn for good (`u.ranked`) as a pip (`Deck.drawRank`: gold veteran, steel
champion) put on as the card's wave reaches him; the card lands on the army
in sight, not the hall. It raises SOLDIERS: `Deck.landSoldiers` skips ghosts
and war-wolves (`theHostAndThePackAreNotRaised` — the Host alone made it
playable and it raised all fifteen ghosts). **A CARD'S PEOPLE LAND IN SMOOTH DUST**
(`R.startCardDust` / `drawCardDust` / `R.fxDust`,
`theSummonDustIsSmoothDustAtTheDevicesResolution`): every summon
(`Deck.summon`, the fan, an engine's skid) throws device-resolution
grey-tan billows rolling out SIDEWAYS from under the feet, drawn in the card
ground pass under the people and clipped to the board — never
`R.poofSheet`, never a ring, never darker than the meadow; the WORLD's dust
(a site laid, a fall, a card's goods) stays pixel dust
(`andTheWorldsOwnDustStaysPixelDust`). Two switch-off changes, pinned:
a trained Trebuchet is mendable (`HEAL_FOOD.trebuchet` 100), and
`S.stats.peakPop` counts `Units.popUsed('P')` — not sappers, beasts or
ghosts; soldiers below deck and, the next day, a card's soldiers. **NOTHING
IS DRAWN IN THE BLACK, CARDS INCLUDED**: `R.drawCardShows` clips every
world-layer show and `R.drawCardWorld` every live look to `R.boardPx`; only
the letterbox, a frame on the glass, crosses it.

**THE GROWTH CARDS** (`js/deckfx-growth.js`, tests/deck-growth.mjs — Harvest
Festival, Bountiful Land, Golden Age, Quick Hands, Blight, Enlightenment, Age
of Marble, Wonder's Foundation). **RICHER IS MORE IN TOTAL, NOT FASTER**
(operator): a `'gather'` multiplier is a factor on the CREDIT
(`Units.gatherYield`), never on the pace (`Units.gatherMode`, the
difficulty's alone): paid through the pace, a stand gave exactly its stock
and a stone seam not one stone more. Stations are `Deck.mult('produce')`;
only the tile's take scores. **QUICKER HANDS ARE FOR WHAT RISES**
(`Deck.buildRate`, kind `'build'`): sites, upgrades, the masons' wall works,
a span raised or reinforced — never repair, training, earthworks or the
rival's, and only the builders' own work (an empty site rises no faster);
every "days left" line divides by `Units.buildRate`. **Bountiful Land's ring
is from the hall's MIDDLE** (≤ 8, Euclidean), asked where the work is done;
it draws nothing over its zone and wears only the orbit (**THE ORBIT AND THE
CHIP**). **BLIGHT IS THE RIVAL'S AND DENIABLE**: everything it gathers or
produces falls 40% (never the inner market); it deals no blow, so the truce
stands; its look lies only on rival works in sight. **ENLIGHTENMENT RAISES TO
THE HALL'S LEVEL, NOT ONE STEP**, scores nothing (`finishUpgrade`'s
`byCard`), and FINISHES works under way and pays them back
(`Bld.cancelRefund`, `tc.wallUpPaid`, `masonsBill` for an older save) — left
ticking, they would lift a building past its hall. **NO CARD LAYS THE
WONDER'S LAST STONE** (`Bld.finish` on a Wonder IS `G.wonderRaised`): the
Foundation stops at 95%, or waits as a charge for the PLAYER's Wonder
(`Deck.onWonderLaid`); Marble's quarter is cut at the ONE cost point
(`Deck.wonderCost` in `Bld.effCost`) or refunded from `b.paid`. **WHAT
BELONGS TO THE LAND IS DRAWN WITH THE LAND**: `R.drawCardWorld` runs after
the units and over the fog, so a ground look takes `drawGround`
(`R.drawCardGround`, under people and fog) and a building's light `drawBld`
(`R.cardBldLooks`); only light in the air stays on top. A card whose work
stands elsewhere lands there (`fx.dest()`). Every show is clipped to the
board (`GrowFX.clipped`; `R.drawPlacePoofs` too). **AN ACT SAYS WHAT IT DID,
ON ITS OWN PLAQUE** (`GrowFX.plaque`: a notched gold rim, Cinzel caps, rows
arriving in turn, a price struck through — Marble's "6000 → 4500", the
Foundation's "+16 DAYS OF WORK"), its toast the same; the Wonder cards bring
the works to the middle of the view first (`GrowFX.frame`), and a lay that
fires a waiting Foundation says so in a note. Enlightenment's town rises a
building at a time, each in its own beam (**OR HOLD ITS OLD LOOK**, above),
and its toast says what rose; a sun leaves by shrinking, never fading; the
Golden Age is seen for all twenty days; the Blight's pall is a near-opaque
sick cloud with a ragged face; and the festival's next float carries its
bonus (`Deck.floatTag`, "+wood ×1.4").

**RIVAL AND SKY** (`js/deckfx-rival.js`, tests/deck-rival.mjs — Scout's Fire,
Pathfinder's Map, Spy in the Hall, Barbarian Pact, the Swallowed Sun,
Kraken's Call). **A CARD'S MAP IS NOT THE TRIBE'S EYES**: three cards chart
ground nobody of the player's walked, and filling `S.map.explored` alone lied
everywhere it is read — the exploration score, `foreignHome`, a blind-aimed
strike, the placement grid (a lumber camp on the rival's stumps through the
fog), every live layer gated on explored ground. So a charted tile is also
CARD-LIT (`S.deck.lit`, a base64 bitset), cleared by real sight
(`Deck.eyesClear` in `G.updateVisibility`) and by the world's own reveal
(`G.reveal` → `eyesGive`). One question, three spellings: `Deck.eyesAt` for
aiming and `foreignHome`; `Deck.blindAt` / `blindIdx` for PLACEMENT, refused
FIRST in `canPlace` (code `unexplored`) so the refusal never says what stands
there; `R.rememberedAt(i)` for the live layers. Score and run report count
explored minus card-lit; no card charts the rim or digs up the relic —
Scout's Fire alone may find one (its watch is real sight), on `Math.random`,
shown only once the fog has rolled off it — and Pathfinder's Map plays while
ANY tile of the player's map is dark, so whether it plays never says a relic
is there (`whetherItPlaysNeverSaysARelicIsThere`); `seenTerrain` is never
synced from the live map. **THE FIRE IS SEATED** (`scouts_fire.seat`): on the
nearest open tile with no building within 4, never on a roof, the charted
ring still centred on the aimed point. **THE PACT NEVER TURNS A BAND ON THE
PLAYER**: a charge is spent in `Combat.maybeWave` when a band musters toward
the rival; while the wilds spare a beaten rival the band WAITS, not one draw
made — but never past `PACT_WAIT` (10) days (`Deck.pactHold`), or the pact
is unbounded immunity — and a band with no road to the rival scatters and
spends its charge (`Deck.pactLost`). **AND IT MUSTERS ON THE RIVAL'S SIDE**
(`Combat.pactMuster`): at the edge nearest the rival's hall and farthest from
the player's — on two maps in three a turned band marched straight past the
player's own hall — its draws still made, so a seed's waves are unchanged.
**THE SWALLOWED SUN DARKENS THE RIVAL ALONE** (`Deck.sunOver('A')`, never
`G.eclipseDark()`, which would hold the barbarians and loose the predators):
half sight, 30% softer on all three blows (`Units.effAtk`,
`Combat.bldAtkOf`, `Deck.mult('towerAtk')`), no war band (`AI.sunHush` shuts
every road to a fight in `AI.daily`), and the stare. **KRAKEN'S CALL IS
ASKED OF WHAT THE PLAYER KNOWS, AT WAR AS AT PEACE** (`knows()`): handed back
whenever the hidden sea was empty, it was a free probe of the fog, so it
refuses in words identical whether or not something is hidden (and is greyed
in the sheet with them), and once played takes what is really there; never
the world's `S.kraken.ev`; the hall at 40% through `Deck.hitBld`. An
untargeted card whose `warn()` answers asks twice, afresh after a put-back.
The spy's people are SHOWN through the fog, never tappable, but KNOWN to the
truce and the kraken; the buildings it marked keep gold brackets in the fog
for the run (`S.deck.spied`), and its act carries the view to a town the
player already knows and home (`Deck.view`).

**THE DRAGON AND THE KRAKEN ARE DRAWN BEASTS** (`js/beasts.js`,
tests/beasts.mjs — operator: "DRASTICALLY make the Dragon and Kraken look
better… they should feel like the ultimate prizes of the game when you play
those cards"). The two monsters were four-frame procedural sprites; each is
now a PixelLab creature on strips fetched ON DEMAND (`Assets.FX_SETS.dragon`
= dragon-fly ×8 / dragon-breath ×9 at 256px, `.kraken` = kraken-thrash ×8,
kraken-rise ×13 and kraken-strike ×12 at 224px and kraken-tentacle ×13 at
160px — square frames, so `setFxArt` slices them) and at HIGH priority (`Assets.wantFx(set, {prio: 'high'})`): the
rolled event's at newGame/loadJSON (`G.warmFx`), a card's the moment the
player HOLDS it (`Deck.wantArt`, off the card's `art`) — asked at the aim, on
a phone's cold cache it queued behind the boot and both acts opened on the
stand-ins (52 s to land, ~8 s now), and the landing still waits up to
`DeckUI.ART_WAIT_MS` (600) for art merely late (§7). The masters they were
animated from live in `assets/masters/fx/`. Six rules. **THE ACT IS THE
SIM'S, THE BEAST IS A PICTURE**: `G.dragonTick` / `G.krakenTick` (and the
cards' acts) decide everything; `R.drawDragonAct` / `R.drawKrakenAct` draw
it, with render state in a WeakMap keyed by the act (`Beasts.st`) — never in
S, no RNG — so a save mid-act loads into a monster that simply carries on.
**ONE WHOLE SCALE** (`DRAGON.scale`, `KRAKEN.scale` / `tentScale`, all 1;
`theBeastsAreDrawnAtOneWholeScale`): a nearest-neighbour scale that is not
whole drops and doubles rows and, animated, shimmers — the dragon breathed
between 0.98× and 1.22× and the kraken grew through 0.55–0.78×. Height is
told by POSITION, the shadow and the pall, never by size; at 1× the kraken's
body is seven tiles across, so Kraken's Call's `CLUSTER` is 7. **THE DRAGON
FLIES HIGH OVER ITS GROUND POINT**: the act's point is where it BURNS; the
beast is drawn `alt` tiles above it (`altHigh` coming in, `altLow` over the
line it breathes on, climbing away), its jaws hung `lead` tiles behind the
fire line the act lays `reach` tiles ahead
(`theJawsHangJustBehindTheLineOfFire`), its shadow — the frame's own
silhouette squashed — on the ground beneath and clipped to the board. The
CARD's dragon is the moment of the game (§9): its shadow sweeps the screen
under "THE BLACK DRAGON ANSWERS", the view goes in to 1.3 on the fire
whatever the zoom and is handed back, the beast fills most of a phone's
width for ~3.6 s, coming in from the board's own side, every building that
catches is felt, and its dark is a smooth vignette, never a warm wash. The
breath is smooth tapered paths in three heats from the jaws to the line, its
shadow a blurred silhouette (`Beasts.softShadow`); NO light pooled on the
ground (it read as sand — the dry summer's ruling again); the
line burns with the burning-town flame sprites (`R.drawFireTongue`; the
stand-in is stepped tongues, never a translucent box). **THE KRAKEN AND ITS
SEA, APART** (`Beasts.split`, §10): every frame is split once, by colour,
into the BEAST and its disc of SEA and foam; the sea is laid only on the
traced water (`R.waterBodyPath`) and the beast comes up out of its waterline
— laid whole the disc was a navy coin on the meadow, and the old widening
hole cut a hard circle out of the beast. It surfaces over the most open water
within 3 tiles of its prey, counted on the board alone (`G.krakenBodyAt` asks
`MapGen.onBoard`, §8). **THE WHOLE BEAST IS ANIMATED, NEVER A STAMPED ARM**
(build 248 — operator: "you just stamped a new animated tentacle on… Animate
the entire kraken"; `Beasts.krakenArt` / `krakenPose` / `sinceSlam`,
`R.krakenKeep` / `krakenSeized` / `krakenSurf` / `krakenHero`): it RISES on
kraken-rise (the dome breaks the water, the sea pours off it, the arms come
up, the eyes open), STRIKES on kraken-strike (every arm rears over its head
and comes DOWN, frame 5 on the slam; the animation's own spray crowns read as
ICE and were cut — `theBlowThrowsWaterNeverIce` holds every strike frame to
the loop's near-white — and the slam throws WATER, splashes where each arm
lands and white water rolling out), looms on kraken-thrash and SINKS on the
rise backwards. Every hull it held is kept as it last stood (its own picture)
and from the slam is drawn SEIZED — heeling over, dragged in toward the body,
down through its waterline into a splash. The lone arm (kraken-tentacle) is
the omen's alone. The world's kraken is a HERO MOMENT: the view is carried to
it if it rose off the screen (`Feel.glideTo`), the deep's dark closes round
the open band (`R.stepVignette`), "THE KRAKEN RISES" goes up and then what it
took (`R.actTitle`, under the beast when its crown would sit under the
title), the groan, the roar on the strike and a heavier slam
(`R.krakenSlam(x, y, true)`). **KRAKEN'S CALL PLAYS THE GIANT KRAKEN** ("Just
play the giant kraken and animation when the card is played"): its acts are
CLUSTERS (`CLUSTER` 7: one body's spot `bx/by` and one clock for every hull of
a cluster, `FIRST` 0.4 s, the next cluster `GAP` later), each the same whole
beast through `R.drawKrakenAct(g, dt, act, {held, card})`, its slam taking the
cluster's hulls; a shore with no ship on it still sees the beast rise off its
first stretch of coast, and the shore is battered on the first slam
(`coastAt()`) by the wave it throws up (`surge`, splashes and the shore's
clods — no arm). The sky's show is the dark and the words alone: with the
strips landed it draws no second beast over the map (`skyOld`, the procedural
head, stands in only while they travel).
**THEY ARE HEARD**: `roar`, `breath`, `kraken`, `splash` are synthesized
voices (the beasts carry no recording). **A PAINTER STANDS DOWN**: with a strip missing,
`drawDragonOld` / `drawKrakenOld` (the procedural creatures) draw instead.

**Wall line** (`tests/wall-line.mjs`, details in `RIVAL_AI.md`): the rival's
perimeter line may only be MADE of `wall` and `gate` — it never counts an
ordinary building as a section of its ring. (Movement is a separate rule and
has changed: every building except the worker plots now blocks — see
**Buildings are solid** below. A *farm* in the ring is still a door; a house
no longer is.) Covers
`AI.plot` / `towerSpot` / `wallCenter` / `wallAudit` / `wallDetour` /
`wallRelocate` / `mendWallLine` / `maybeWalls` / `playerLanes` / `foeSoftDoors`,
`Bld.tileFree` / `canPlace` / `blockAt`, and `Path.passable`. `AI.WALL_R` is the
single source of truth for where the line runs — never hard-code the radius.
**THE JAR OPENS WHEN THE WAR IS AT THE DOOR** (`AI.fortUrgent` /
`affordFort` / `read.foeSiegeKnown`, same test — from a real day-217 save):
the chief died with 2,278 gold banked and not ONE wall laid in the whole
run. The TC3 savings jar (`ai.goal` via `affordFree`) refused every stone —
the "ring never raids the war chest" rule, held absolute, killed the town
the other way round from the failure it was written for. `fortUrgent`
(threat at the hall, a DEFEND posture, or the player's siege train KNOWN)
now lets fortifications pay from the jar: `maybeWalls`' budget gate and the
breach-mend both go through `affordFort`, and the tower utility passes
`tryBuild('tower', fortNow)`. A siege train, once seen, stays known for 30
days (`ai.memory.siegeSeen` → `read.foeSiegeKnown`) — `foeSiegeSeen` was
this-frame vision, so a catapult that rolled behind a hill un-counted
itself the same day; fog-honest, since the memory is of something its own
eyes saw. `foeSiegeKnown` also adds heavily to the tower (+40) and wall
(+34) utilities and their upgrade twins, `wallCap` rose from `6 + lv*3` to
`12 + lv*6` (+quarries) so a ring can actually close (a full WALL_R ring is
40 tiles and the old cap topped out at 12-15 — and it was RETIRED outright
later, see **NO WALL AGAINST WATER** below: a cap that can leave a door
open has no job), tower re-tiering outranks
the war halls while urgent (an L1 tower is one catapult volley from
rubble), a threatened chief keeps an extra engine home (engines on watch
fire by themselves — the defensive battery), and `counterMix` answers a
seen siege train with bows for the parapet as well as riders. Verified on
the save: 0 walls → 6 sections + a fourth tower within 25 days; a fresh
passive run on the same seed holds 7 finished sections and four L2 towers
by day 140 against the original run's NOTHING at day 217.
**A SHOOTING GALLERY IS NOT A BUILDING SITE** (`AI.inGallery` /
`galleryMask`, same test): a real day-146 game had the player park two
catapults on the far bank of a channel and shell the rival's shoreline tower —
the chief rebuilt it TWELVE times in seventeen days, because `towerSpot` scores
a site on what it COVERS and knew nothing about who could shoot it, and its own
"reinforce the flank the player keeps hitting" bias steered it back to the
shore every time. Ground the chief's own hands cannot walk to that an enemy CAN
stand on is a gun position; anything of ours within a throw of one is a
gallery. Not a read of hidden state — it is the lie of the land beside its own
town. The radius is DERIVED (`AI.galleryR` = `catapult.rng` + 1), never
hand-picked; the trebuchet reaches further and is deliberately NOT the bound,
because an 8-tile exclusion round every unreachable bank makes a narrow map
unbuildable. A tower is a hard REFUSAL (raising none today costs nothing —
`plot` returning null spends no resources); an ordinary building takes a
scoring penalty in `layout`, since a town backed against an unreachable bank
still has to be built somewhere. The mask is cached per day and per
`Bld._blockGen`. **`towerSpot` also gained `plot`'s own reachability rule** —
without it, tightening the clamps let the scan offer a shoreline across the
water that no villager could ever stand on to build.
**And then it ANSWERS THE GUNS** (`AI.seenGuns` / `noteGuns` /
`underBombardment` / `answerTheGuns`, same test): refusing to feed a gallery
stops the bleeding, it does not answer it. A tribe shelled from ground it
cannot walk to has ONE strategic problem — reach out and kill the battery — and
everything else waits until it can. Detection is FOG-HONEST (`canSee` only) and
deliberately not "is a building being hit right now": the moment the last tower
falls there is nothing standing to aim at, and the chief would decide the
problem had solved itself. What makes it a gun position is that its throw
covers the ground the town lives on (within 10 of the hall, on our own reach).
The answer is whatever the tech tree allows — a trebuchet outranges everything,
a catapult trades at parity, and a BOMBARD SHIP reaches a bank no foot can walk to,
which on a young town is the only answer there is, since the workshop wants a
level-3 hall (`CFG.BUILDINGS.siege.reqTC`). So the reaction adds commanding
utilities for the dock/workshop/hall (and the dock's level 2, which is what
floats a warship), trains engines and hulls ahead of the ordinary wall-breaking
quota, and `answerTheGuns` walks each engine to the FARTHEST tile it can still
fire from — standing at the edge of its own range is what keeps it out of the
reply; one already in range is left alone, since an engine on watch fires by
itself. It stands down `GUN_MEMORY` (12) days after the last sighting, so a
chief that wins the duel goes straight back to attacking. `ai.gunned` rides in
the save.
**And we do not rebuild into our own ashes** (`AI.noteLoss` / `burnedGround`,
same test): the general backstop for whatever the gallery rule cannot measure
(a trebuchet outranging it, a warship's deck, a lane the reach flood happens to
include). Every destroyed rival building stamps its tile from `Bld.damage`, so
nothing has to remember to call it; `LOST_N` (2) losses in a 3×3 and the ground
is refused for `LOST_DAYS` (70), after which the front has moved and it is
ordinary ground again. `ai.lostAt` rides in the save.
**NO WALL AGAINST WATER, AND THE WIDE LANE FIRST** (`AI.ringExposed`, read by
`perimeterGaps` / `wallAudit` / `_detourTiles` / `maybeWalls`; pinned in
tests/wall-line.mjs §10 — from a real day-191 save, with the picture): the
rival had laid six palisade sections at (39..44, 38) with a pond directly
north of every one of them, while the whole west side of its radius-5 ring
stood open and the player's twenty-strong war party walked in through it.
Three faults in one. `perimeterGaps` counted every PASSABLE ring tile as a
seam, so a stretch of ring along a shore read as frontage; `maybeWalls`
closed seams NARROWEST first, so the six-tile shore stretch went up before
the twelve-tile lane; and `wallCap` (28 at a level-2 hall with one quarry)
was spent — 27 sections standing — before the lane was reached. The rule
now: **a ring tile is frontage only if somebody could STEP ONTO IT from
beyond the ring** — one of its four orthogonal neighbours outside the ring
is passable. Orthogonal, because the pathfinder never cuts a corner
(`Path.canStep` needs BOTH orthogonal tiles open for a diagonal), so a
diagonal can never deliver an attacker onto the ring. A tile that fails it
can only be entered along the ring from a neighbour that is a door in its
own right: the water (or the wood, or the crag) IS the wall there, and no
section is ever laid on it — not by the seam closer, not as a "breach" by
the audit (an unwalled alcove between two sections is `edge`, sealed by
nature), not as part of a bulge (`_detourTiles` reads the same rule one
ring out, where the wrapped building and the bulge-mates are the inside).
Fog-honest by construction (it is the chief's own passability) and
self-healing: fell the wood beyond the ring or bridge the pond, and the next
daily read finds the tile exposed and closes it. Seams close **WIDEST
first** — the big door is the one an army walks through, and a one-tile
seam left for last is a chokepoint the towers can hold. **And there is no
cap on closing the ring any more**: `wallCap` is retired, because a ring a
cap leaves open is a ring nobody should have paid for; what paces the stone
is the wood gate, the re-tier rule, the per-call budget and `affordFort`.
The contract measures all of it on CONSTRUCTED ground (water carved one
tile beyond the ring except for the lanes handed in), so no seed can
flatter it: two seams read as exactly two, the first three sections land on
the wide lane, the ring closes with one gate in that lane and nothing on
the thirty shore tiles, a fully exposed 40-tile ring still closes past the
old cap's 18, and a bulge whose every tile is backed by water lays nothing
and still leaves its farm unreachable. The §2 detour setup clears one more
row (the approach to the bulge) for the same reason: a bulge tile is laid
only where somebody could step in from. **And it goes down FIRST, and once**:
the gate tile used to be re-picked every call as the middle of whatever seam
was widest that day while the walls went down from the seam's end, so on a
long seam the pick receded ahead of the laying front and no gate was ever
reached (a constructed 40-tile ring closed 36 sections with none), while on
short seams a fresh pick put a gate on every leftover (three on a ten-tile
ring). The gate seam lays its gate first; once any gate stands, every other
tile is a wall. Replayed on the day-191 save: main's chief laid two more
sections, met its cap at 28 and stopped with nine west tiles open and no
gate; the fixed chief laid the gate at (36,42) and the ten remaining west
sections in one pass — 37 sections, no seam left, none of them on a shore
tile.

**The ring must never seal the town in** (`AI.townOut` / `wallWouldSeal` /
`openTheGate`): a sealed ring has no seams, so `read.homeGapCount` is 0 and the
wall utility never runs — which is why the check lives in `digAndProtect`.
**And the ring is not the whole truth** (POCKET CORK, same test): `townOut`
only checks Chebyshev-R escape from the hall, so a town backed into a terrain
pocket BIGGER than its ring reads "open" while a wall line plugging the
pocket's one pass has sealed the army off the map — a real day-208 game corked
its only pass with a straight 8-section line, no gate anywhere. Ground truth
is `AI.corkedGround` (flood the army's ground as-is vs pretending own walls
open; ≥24 tiles hidden behind own stone = corked — and a wall SITE under
construction counts as solid in the strict flood, or two half-built sections
of the closing line would vouch for each other). Cure: `AI.cutTheCork`, run
daily from `maybeWalls` BEFORE its wood gate (cutting is free; a broke sealed
town still frees its army). Prevention: the cork check joins `wallWouldSeal`
in the placement clamps (maybeWalls budget loop, mendWallLine breach-close);
gates stay exempt — a gate opens for its owner.
**THE SEAL CLAMP IS VALIDATED ON THE PICK, NEVER ON THE SCAN** (the measured
stutter of a real day-146 save: `sealsTown` runs up to four flood fills per
tile, and asked inside `plot`'s per-candidate `freeTile` it ran for every tile
that passed the cheap pinch prefilter — on tight coastal ground that was
HUNDREDS of full-map floods per `plot()` call, several calls per day, worst
day tick 918ms). `plot`'s scans collect scored candidates cheaply and
`pickSealFree` floods only the best few (capped at 12 — a day where the
twelve best spots would all cork the town plots nothing, which spends
nothing). Two flood caches ride the same `(S.day, Bld._blockGen)` key the
gallery mask uses — sound because within one day tick only the chief's own
placements change the answer, and `Bld.place` bumps the generation, which is
also why `_blockGen` must stay MONOTONIC (never reset on newGame): the plain
no-counterfactual `townOut(tc)` (in `AI._townOutC`), and `corkedGround`'s
candidate-independent `open` flood + `fortAt` mask (`AI._corkC`). The
counterfactual forms (blockTile/openTile, the per-candidate `now` flood) are
never cached. **Both caches force the block grid current before reading the
generation** (`if (!Bld._block) Bld.rebuildBlock()`): the grid invalidates
LAZILY (`_block = null`) and only bumps `_blockGen` when it actually
rebuilds, so a gen read after a change but before any passable() query
matches the cache and vouches for a stale flood — the same trap `Bld.deckAt`
documents, and it cost `openTheGate` its self-heal check the first time. Measured on a striped-ground microbench: plot('house') went
from 58ms median / 190ms max to 1.1ms / 6.5ms with identical clamps.

**Siege progress** (`tests/siege-progress.mjs`, details in `RIVAL_AI.md`): walls
and gates are ordinary entries in `S.buildings`, so "a building was destroyed"
and "fortification HP fell 10%" are BOTH satisfied by razing one wall section.
Never score a siege round that way — the verdict is whether raiders got INSIDE
(`AI.INSIDE_R` of the player hall) or a town-core building burned. Covers
`AI.campaignLaunch` (round evaluation / `startRound`) / `campaignSelect` /
`campaignReady` / `notePenetration` / `_foeCoreCount` / `_noteStrat` /
`routeHolds`, and `Combat.aiRaidSeek`. A plan that isn't attacking must hand the
initiative back to ordinary raids — check the `owns` flag before adding any new
early return to `campaignLaunch`.

**Trading Post** (`tests/trade-post.mjs`): trades any resource for any other via
a two-step panel (need → pay). The three directions have three rates in
`CFG.TRADE` — `gold` (goods→gold, deliberately awful), `swap` (goods→goods, 2–4
paid per 1) and `buy` (gold→goods). `buy` is bounded by arithmetic, not taste:
`gold * buy` must stay under `1 / swap` or laundering through gold beats a direct
swap and the direct trade becomes pointless. **Raising `buy` requires lowering
`swap`.** Legacy saves hold caravans of the old `{res, gold}` shape —
`Bld.caravanHaul` must keep paying those out.

**No way back** (`tests/endgame-doom.mjs` + `-ai`): when the village provably
cannot feed itself (no villagers, food under a villager's price, no Trading
Post) `G.checkDoom` offers Resign / "I like to suffer", once per run. It does
not reason about whether a fishing boat might still be working — it MEASURES,
requiring the granary to also fail to rise for `DOOM_DAYS`. On the other side,
`AI.foeSpent` / `stormTheHall` put every warrior on the hall, drawn from sight
alone: eyes on the hall, no villager visible, and **never** a check against a
unit the chief cannot see. A hidden villager is deliberately not caught —
catching it would mean reading hidden state.

**Camp crew** (`tests/camp-crew.mjs`): lumber camps, quarries and lodges hold
two workers, and production is paused for the whole upgrade — so BOTH hands
down tools and build (every builder on site ticks the works, so two raise it in
half the time), and both go back to the seam. Coming back lives in
`Bld.finishUpgrade` → `Bld.resumeCrew`, not in the builder's own tick: with two
builders only one crosses the finish line, and which one got there first must
not decide who keeps their job.
**And a crew stands SIDE BY SIDE, never in a stack** (same test): every
builder paths to the same goal tile, so a multi-hand site drew ONE villager
and the crew size was unreadable. Builders sharing a tile ease apart to
sub-tile slots (0.25/0.75 for a pair — the station's own two-hand rule was the
same until build 254, when a station's pair moved out to its sides, 0.15/0.85:
at 0.25/0.75 the two bodies covered the camp's or the quarry's work —
evenly between for more, alternate rows staggered), in the build task's
standing branch in units.js. Only within the tile they already legally stand
on, and a slot that would carry a builder past the at-site distance check is
skipped — taking it would flip the builder back into pathing and jitter.

**AND THE WHOLE CREW STAYS ON A NEW STATION** (`Bld.finish`, same test —
operator, build 170: "if two villagers are building a resource structure
for the first time, when they're done both should automatically start
working (not just one)"): the finishing builder used to be the only one
stationed and the other found the site done and walked off. Every other
hand of the player's still raising the site now takes a `work` place on it
too, while `workersAssigned` is under `maxWorkers` (a third hand on a
two-hand camp is let go as before, a farm keeps one). The rival mans its
stations by its own daily deal and is untouched.

**THE DOCK STANDS ON ITS SHORE** (`Bld.dockShore` / `dockLat`,
`R.dockPic` / `DOCK_SEAT`, the dock's land end in `Sprites` `dock()`;
tests/dock-shore.mjs — operator, build 170: "docks don't look integrated
into the land, there's a visible stop of water between the dock and land…
make sure it works for all three levels"). The jetty sat a few pixels in
from the plot's edge, the traced coast rounds every corner, and a flank
that was land on ONE tile had the deck butting half into the water beside
it. Now: the FULLER flank is the shore (two land tiles beat one, ties
N→S→W→E — still the tiles alone); on a half-land flank `dockLat` (-1/+1)
slides the jetty half a tile across onto the land tile; and the picture is
SEATED `DOCK_SEAT.IN` (0.13 of the plot) toward the shore through an
`_cfArt` offset on a cached copy of the face (`R.dockPic`), so every pass
that draws a building — the pass, the redraw over a unit, a site's stage,
the fire and ruin variants — lands it in one place. The land end reaches
the canvas's own edge (a log sill and stakes at L1, the stone footing at
L2/L3), and on a north or south shore the shed stands at the land end. A
picture only: the quay's tiles, block grid, siting and hulls are unchanged.

**THE DOCK IS DRAWN, ONE PICTURE A SHORE** (`Assets.DOCK_DIR` /
`_tryDock` / `setDockArt`; tests/dock-shore.mjs — operator, build 171:
"increase the pixel count and quality of design for the dock. Look up
historical examples, and redesign. Make sure it touches land"). Each level
ships three faces, `assets/dock/dock-l{lv}-{n,s,e}.png`, the land on that
side, 256 px for the 2x2 plot (twice the procedural jetty's density); the
west face is the east one MIRRORED at install. L1 a lake-dwelling pole
jetty on driven piles with a dugout, L2 a Hedeby plank jetty on a
fieldstone footing with a turf-roofed boathouse, stockfish racks and a
clinker boat, L3 a Roman ashlar quay (Portus, Ostia) with bollards, a
treadwheel crane, amphorae, a tiled horreum and a merchant ship. Each is a
PixelLab EDIT of the procedural face it replaces (the face rendered 2x as the
source), so its land end meets the canvas edge where the procedural one did
and `R.dockPic` seats it on the bank as before; the land edge must carry ink
the deck's width within four pixels of the canvas edge (`andItsFootingIsDrawnThere`
— L1's south face was moved down 5 px to meet it). The PNGs replace the
canvases in `Sprites.dockFace` (both tribes); a face that 404s keeps the
procedural jetty, and the work-site stages stay procedural. Loaded off the
title's path (`_track(img, false)`), never baked into the terrain.

**Foe notes** (`tests/foe-notes.mjs`): telegraphs of the rival's plans
(campaigns, war camps, marching hosts, harassment sorties) and barbarian
sightings all go through `G.foeNote`, gated by `CFG.MODES[mode].foeNoteChance`
— Calm always toasts (1), Moderate is a coin flip (0.5), Hard never does (0).
The event log always gets the full entry regardless of difficulty; only the
proactive toast is gated. **`G.foeNote` is never used for "X under attack!"**
— that alarm for the player's own buildings stays on plain `G.log` and fires
at every difficulty, because it's the only defensive alarm in the game. The
gate uses `G.rand()` (the seeded RNG), not `Math.random()`, so a seed's toast
sequence stays reproducible.

**Tower/archer miss chance** (`tests/tower-archer-miss.mjs`): a level-1
Watchtower (and the War Camp, which fires like one — no upgrade path of its
own) misses 1 shot in 3; a base Archer misses 1 in 4, against both units and
buildings. Since build 148 only the RIVAL's towers fire by themselves (the
player's shoot through the bows posted on them — **THE PLAYER'S TOWER SHOOTS
ONLY THROUGH ITS BOWS**), so the tower's rate is measured on the rival's and
the player's are pinned silent at every level. A deliberate early-game nerf so upgrading actually matters — Lv2/Lv3
towers, longbow and marksman are all untouched, and it's owner-agnostic (same
combat.js code path fires for the rival's towers/archers, no `owner === 'P'`
branch anywhere in the check). A miss shows `'Miss!'` via the same `R.float`
path as a damage number, in place of it — no damage is dealt, no HP is lost.
Rolls `G.rand()`, not `Math.random()`, so a seed's hit/miss sequence stays
reproducible. The same design's other half (same test): the BASE rank of each
military hall — defender / archer / rider / catapult — costs **no gold**,
so massing rough cheap troops stays a real late-game alternative to elite
quality; every upgraded rank (axeman→elite, longbow→marksman, horse archer→
lancer, ballista→trebuchet) still bills gold. Also here (same test): the
trebuchet's spotters see farther than it throws (`vision: 9` vs `rng: 8` —
per-unit `vision` overrides `CFG.UNIT_VISION` in `G.updateVisibility` and
`AI.assess`) — an engine never shells ground it can't watch.

**Sapper deselect & heal** (`tests/sapper-deselect-heal.mjs`): a sapper given a
real terraform task (bridge tap, or a drag-chain dig/clear/mound) deselects
just like a villager sent to gather/build/station — both now go through
`UI.dispatchedWorker` (renamed from `dispatchedVillager`). The catch:
`Units.queueTerraform`'s return count is tiles QUEUED, not tiles the sapper
actually reaches — a queued tile with no passable neighbour fails silently
inside `Units.startNextTerraform`, so `commitTerraDrag` checks the sapper's
real task/queue state afterward rather than trusting that count, or it would
deselect on a silent failure with no way for the player to notice. Sappers
also heal at the Town Center now — they're a land unit like any other and
`Bld.healZoneFor` always treated them that way; the only gap was a missing
`CFG.HEAL_FOOD.sapper` entry, which alone gated the whole heal UI off. Its
price (30) matches its food line item at training, the same convention as
villager/defender/archer.

**THE PARTY HEALS AT ONE TAP** (`UI.healPlan` / `healBtn` / `groupHeal` /
`sendHome` / `tickHealTrips` / `healUnit`, tests/group-heal.mjs — operator,
build 222: "if you have a group of soldiers and anyone in that group has
damage… add a Heart button next to the 'i' button… If you don't have enough
to heal the group… prioritize most expensive / higher level units first…
we need to implement for the navy too… Maybe we should pilot that"). A
selected party (a war party, a fleet, an army's banner) with anyone hurt
wears a red heart in its header beside the ℹ (`.pheal`, the rank button's
place; the header takes `.k3` so the title clears it), gone when nobody is
hurt, grey (`.cant`, still tapped for its reason) when a tap could do
nothing; its state rides the group's `panelSig` (`healSig`), so it comes and
goes without a tap. ONE PLAN (`healPlan`) answers the button, its title and
the tap: the hurt sorted dearest first (`CFG.HEAL_FOOD` of the kind — the
ranks climb it — then the most hurt), each the larder can still pay for
taken, one resting under the heal limit or already walking home passed over.
In the healing ground (`Bld.inHealZone`: the hall's ring, a war camp, a dock
for a hull) he is mended at once through the one heal (`healUnit`, which the
unit's own Heal shares: paid, counted against the limit, the float, a
veteran made); **THE PILOT**: one beyond it walks home — to a tile of the
nearest ground that mends him, two to a tile, his doctrine and siege post
let go, a Defend stance kept — on a `move` task (which no foe's acquisition
interrupts) and `u.healTrip` (the tile, in the save), and is mended the
moment he stands in it, paying then (`tickHealTrips`, from `UI.refresh`'s
quarter second; a larder short by then says so in the log). He stays where
he was mended. Any other order (the task no longer that move) calls the trip
off and nothing is paid. The healthy hold where they are; a bow at his tower
post is never sent. Veterans made by one tap are said once (`vetsNews`). The
journey's heal lesson counts the heart's tap as its deed. If walking home
proves too easy, the pilot comes out by passing nothing to `sendHome` (the
plan's `go` list) and the heart then mends only those already home.

**Heal limit** (`tests/heal-limit.mjs`): closes the "stand in the Town Center
ring and spam Heal through a live fight" exploit — a unit topped off between
every blow never effectively dies. At most `CFG.HEAL_LIMIT_N` (3) heals per
unit inside any rolling `CFG.HEAL_LIMIT_MS` (60s) window, tracked in real
wall-clock time (`performance.now()`, not `S.day`/`S.dayT`) because the
exploit is real-time click-spamming, not anything tied to the in-game
calendar. The log (`UI.healLog`/`UI._healLog`) is UI-local, same precedent as
`UI._toastAt` — never on the unit or in `S`, so it's never in a save file —
and is cleared in both `G.newGame` and `G.loadJSON` so a fresh/loaded game's
reused low unit ids can't inherit a stale cooldown. `.cant` is opacity only
and never blocks the click, so `UI.healThrottled` is re-checked inside the
click handler itself, before the zone/afford checks — it's the branch that
actually matters mid-fight, where zone/afford are usually already fine.

**Bridge over a resource shore** (`tests/bridge-resource-shore.mjs`): a bridge
must SPAN water — land on both opposite sides — but `Terraform.bridgeCrossing`'s
`land()` check used `Path.passable`, which a standing resource (forest/hills/
fertile) fails exactly like water does. So a water tile with a tree- or
rock-lined far shore had NO valid span and could never be bridged, even though
mounding the same water right next to a resource works fine — a real player-
facing dead end reported as "there was a bridge there, maybe it got destroyed."
`land()` now also accepts `Terraform.CLEARABLE` terrain as a landing side; the
far bank still blocks movement until a sapper clears it (tier 3, the existing
`clear` job, untouched) — build the span, then clear the landing with the same
sapper. A second bug compounded the symptom: the terraform task's mid-work
revalidation checked only `Terraform.bridgeable` (still water?), not
`bridgeCrossing` (still a valid SPAN?) — so an invalidated crossing let the
sapper animate for the *full* build timer and then `Bld.buildBridge` failed
silently at the end: no bridge, no toast, no log line, which is exactly what a
player would misremember later as a bridge that vanished. Revalidation now
calls `bridgeCrossing` (and re-checks `Bld.bridgeAt`), so an invalidated span
drops the job promptly like any other skipped tile, and a completion-time
failure (defensively still possible) now toasts a reason instead of finishing
in silence.
**And a span is built ACROSS the water, never along it** (same test): the work
site used to draw one fixed pattern of slats whatever way the crossing ran, so
a north-south bridge went up as a raft of planks floating sideways on the
channel. The active-sapper overlay now reads `Terraform.bridgeCrossing` — the
same call that decides `br.dir` when the deck lands — and builds the way a real
one does: two stringers thrown bank to bank, then the decking planked over them
from the near shore out as the work proceeds.
**Reinforcing a span is a BUILD, not a purchase** (same test): levels 2 and 3
used to be instant — pay, and the timber crossing was a stone arch the same
frame. They now work like every other upgrade in the game.
`Bld.orderBridgeUpgrade` takes the stone up front and stands WORKS on the
bridge for `CFG.BRIDGE.levels[lv].time` days (2 then 3, the Watchtower's stone
tiers), and a SAPPER has to be at them the whole time — the same hands that
raised the level-1 crossing (`'bridgeup'`, a fifth terraform job; the nearest
idle sapper is dispatched automatically, `Units.nearestIdleSapper`, exactly as
a laid building site pulls the nearest idle villager, and tapping the works
with any sapper selected puts it on the job — no tool to arm, since the bridge
already says what the work is). **The clock lives on the BRIDGE**
(`br.upgrading`/`upTotal`/`upTo`, in every save, `loadJSON` backfills), never
on the sapper's task: progress therefore survives the sapper being cut down at
the waterline, and a second sapper genuinely halves the work — the same
convention builders use. It counts DAYS, not the seconds every other terraform
job runs on. The span stays crossable throughout; this is a re-facing, not a
rebuild. Two render notes: the bridge loop draws the works itself (pale
dressed blocks along the deck and straw lashings over the rails — anything in
the deck's own brown reads as a HOLE in the planking at 32px) plus the gold
build bar, and `'bridgeup'` needs its own branch in the active-sapper worksite
overlay or the generic TURNED-SOIL patch digs a pit of dark earth in the middle
of a plank deck. (Those works are now the span's own drawn raising stages —
below; the pale blocks and lashings are the stand-in while they load.)

**THREE BRIDGES, THREE CLEARANCES** (`CFG.BRIDGE.levels[].sail` / `lift` /
`name`, `Bld.bridgeSails` / `bridgeLifts` / `bridgeGate` / `bridgeUp` /
`bridgeLand` / `bridgeSail` / `canBridgeToggle` / `toggleBridge`, `Path.sails`,
`R.bridgePic` / `bridgeSitePic` / `occludeByBridges`, `Assets.wantBridge`,
`tools/bridge-art/make.mjs`; tests/bridges.mjs — operator, build 246: "Level 1
bridges shouldn't allow boats to pass underneath, too low and basic. Boats can
pass under level 2 bridges… redesigned to an arc so that either east west
bridges, or north south bridges show boats sailing underneath of them. Level 3
bridges should be draw bridges… similar to a level 3 gate. IF a player places
a level 3 gate, in front of a level 3 bridge… you don't want to have to raise
two bridges… Level 1 bridge is mainly wood… level 2 bridge is stone and level
3 is wood and stone… redesign all three bridges AND their construction and
destruction sprites"). **WHO CROSSES IS THE SPAN'S**: people cross every
level; a hull passes under the L2 stone arch and the L3 drawbridge, never the
L1 timber deck on piles at the waterline (`Path.passable`'s water branch asks
`Bld.bridgeSail`; the rival's sea read — `AI.geo`, `AI.waterBody` — asks
`Path.sails`, so a low span cuts a sea for its hulls too). An L3 span has a
lever (`br.raised`, every save; `loadJSON` backfills false): raised, NOBODY
crosses, friend or foe — the gate's rule — and hulls still pass; a man on the
deck steps off; never while its works stand; an L2 reinforced to L3 comes
down. **ONE LEVER AT A GATE** (`Bld.bridgeGate`): an L3 span on the tile an
L3 gate's drawbridge lands on, laid the same way, is JOINED — it has no lever
of its own, its `raised` is not read, the gate's lever opens and closes the
crossing (the gate's panel says so), and it is drawn as its piers alone
(`-piers`) with the gate's own deck across it. Derived, never stored. The bits
are built lazily against `_blockGen` like the drawbridge deck (`_brAt`): every
bridge change drops the block grid. A mirror entry with no bridge behind it
reads as an L1 span. **A HULL A LOW SPAN WAS LAID OVER** puts out to the
nearest open water (the ground-truth rescue's hull branch), and a fishing
order under one slides to water a hull can reach. **THE PICTURES ARE DRAWN BY
A SCRIPT** (`node tools/bridge-art/make.mjs`, `preview.mjs` for a mock bank):
`assets/bridge/bridge-l{1,2,3}-{h,v}` + `-b1..-b3` (raising stages: piles,
stringers, boards from the near bank; footings, the timber centering and the
arch ring, the paving; pillar footings, the leaves) + `-d1/-d2` (battered under
two thirds of its health, broken under a third) + L3's `-lift` (six frames
down → up, a row a damage state) and `-piers`. 128 art px a tile, the dock's
density, in the house camera; 'h' (deck east-west) is 224x224 with tile (0,0)
at (48,64), 'v' 160x288 at (16,96). Boards lie ACROSS the way, setts in rows
across it. The east-west arch shows its face and a hull through it, shaded;
a north-south span shows the hull's bow and stern either side of its deck.
The 'h' drawbridge is two leaves turned up about their hinges; the 'v' one is
a single leaf hinged at the north bank (its south leaf would have stood over
the channel showing its underside), standing up over the north abutment. The
contract redraws every file and demands byte equality — change the art in the
generator, never by hand. **DRAWN BEFORE THE UNITS, LAID BACK OVER A HULL**
(`occludeByBridges`, after `occludeByForts` in the unit pass): a hull whose
waterline is north of a span's foot (1.12 of a tile for 'h', the span's row for
'v') has the span laid over his picture; never a man on the deck; a raised 'v'
leaf is laid over a man on the bank behind its hinge, clipped to the leaf. A
rival's span wears the forts' red pip. The drawbridge's swing is render state
(`R._brLift`, cleared on a new world). The old plank deck (`drawBridgeOld`)
stands in until a picture lands.

**Barbarian sense** (`tests/barb-sense.mjs`): three rules that keep bands from
glitching or acting dumb. **Prey**: `Combat.raiderSeek`'s second tier is ANY
hostile land unit (`!isNaval`), not just villagers — sappers and scouts are
fair game. **Leave**: a band with nothing reachable commits to an exit march
(`u.leaving`); while it stands, the per-frame seek is skipped (only foes within
2.5 tiles get engaged), because `canReach`'s side effect (it sets `u.path` to a
best-effort route toward whatever it probed) otherwise stomps the exit route
every frame and reads as "already walking" — the bug that left bands pacing the
shoreline forever. No road off the board at all → melt away on the spot; a
units.js backstop also melts any 'R' land unit idle (no target, no path) for 8
straight seconds. **Sea**: a barbarian transport that can't land its warriors
`sailOff`s for the rim and despawns, cargo and all — it never parks with a full
hold; and the landing site comes from `Combat.pickLanding`, which scores every
beach along the sail (nearest soft building wins; +8 inside a finished
tower's/war camp's range, +2.5 per wall/gate within 3 tiles) so longboats
beach at the soft underbelly instead of the fortified gate the shortest sail
happened to end at.
**ONE BLOCKED OUTPOST IS NOT A BLOCKED WORLD** (`Combat.RAID_TRIES` 8, same
test — a QA day-110 calm lakes save with ZERO barbarian contact): the loose-
band seek tried only the crow-flight-NEAREST building, so a single outpost
across a lake made a wave declare EVERYTHING unreachable and walk off the
map — with both towns provably walkable the long way round. Candidates are
now tried nearest-first up to `RAID_TRIES` deep; a fully walled town still
fails all its tries, which is what the per-owner wall-batter fallback is
for. **And the wave MUSTERS where it can find a fight** (`spawnWave`'s
FIGHT NET): the muster spot must sit on ground connected to a tile beside
some P/A building — "beside a building", never "at the hall doorstep",
because a sealed ring's doorstep floods only its own inside while a
raider's business is battering the ring from outside. A rolled corner
outside the net widens across the whole map until it is in it. **And CALM'S
WAVES ARE REAL NOW** (`CFG.MODES.calm`, pinned in tests/calm-peace.mjs):
with the truce on, the wilds are calm's whole sword arm — the old
`waveSizeAdd -2` sent a LONE soft raider for each of the first four waves,
39–56 days apart, which is a run with no combat in it. Calm bands muster
2–4 strong (sizeAdd 0, `bandCap` 5) every ~27–38 days (gapMult 1.9), still
at 0.75× stats.

**Rival crossing** (`tests/rival-crossing.mjs`): why a 400-day game ended with
the rival's whole army idle at its own gate, never bridging or landing. Three
compounding wedges. **Ghost site**: `AI.plot` had no reachability check, so
the Sappers' Camp was plotted in a sealed pocket its villagers could never
stand at — construction stayed at day-zero forever, `have.sapper` read as
owned so no second camp was tried, and with sapper tier stuck at 0 every
bridge (MUDLARK, stall-breaching) was silently disabled. Prevention: plot
candidates (and towerSpot picks) must sit in/beside `aiLandReach`;
walls/gates exempt (they sit ON the seam). Cure: the daily build-crew block
verifies the hand can STAND at the works — three days unreachable and an
unstarted site is abandoned (refunded) for re-siting; an upgrade just waits.
**Famine**: the same save sat at 0 food for months on 15k wood — the Trading
Post only ever bought gold. A chief under 250 food now sends the caravan for
FOOD first. **And the jar never outranks the larder** (same test, a real
day-136 collapse): the caravan valve lives on the Trading Post, which wants a
level-3 hall — unreachable code for exactly the chief that starves. That
chief sat at 0 food on 274 wood and could not build a 60-wood farm, because
`affordFree` held the whole pile for the hall's next tier — the day-217 walls
fault, starved the other way round. A HUNGRY chief (food under
`AI.FOOD_URGENT` 250, the caravan's own threshold) lets the food works —
farm, lodge, dock — pay from the jar in `tryBuild`; everything else keeps
saving, and a fed chief saves as before.
**No hiring into a kill zone** (same test, a real day-156 save):
the player parked two marksmen and a catapult at a beaten rival's hall
doorstep, and the forage valve fed them a fresh villager every few days —
free kills, and a recovery that could never start. Enemy soldiers within 10
of the hall are inside its own vision (fog-honest); with no soldier of its
own to screen the hand the chief BANKS the purse until the guns move off,
and a screened chief hires as normal but steps the hand out on the hall's
far side from the nearest threat (a scored spot search, never blind). **Killzone breach**: probeAssault's breach scorer ignored the
player's towers, so the 55hp sapper bridged into tower fire and died every
time; each candidate now pays ~10 tiles of detour per KNOWN tower covering it
(fog-honest — read from `ai.knownB` only). Together: that save goes from "26
soldiers parked forever" to a six-bridge road over the bay and 20-strong
parties attacking, within ~60 days. **Pointless breach** (a day-212 save): the
scorer also never asked whether a cut OPENS anything, so MUDLARK bridged a
one-tile inlet whose both banks were the same shore — walkable around, aimed
at a lake the corps could never cross. `AI._breachOpens` now gates every
sapper-employment site (breach scorer, stall-breacher, offensive line walk):
a cut counts only if it borders passable ground the army can't already reach,
or the lane can genuinely continue tile by tile — each further water tile
must be REALLY spannable (bridgeCrossing's land-on-opposite-sides rule, the
lane's own opened tiles counting as landings like built bridges do) or
clearable/reclaimable at tier. Open water fails: a mid-lake deck has water on
both far sides, and always will.
**The blind chief** (a day-320 save, same test): knownTC was STILL null after
320 days — the player's hall sat across water, outside the reach-limited hunt
— and EVERY attack system gated on it: `choosePosture` demoted PUSH to
CONSOLIDATE, `campaignSelect`/`campaignLaunch`/`probeAssault`/`breachToPlayer`/
`_launchAmphib` all returned early, so TIDEWRACK (boats) and MUDLARK (bridges)
were unreachable code for the one chief that needed them most: the whole army
walked to the waterline and stood there for two hundred days. The first cut of
the fix was an EVIDENCE-GATED stand-in (`AI.attackAnchor`, unlocked by
`AI.warStuck()`) — and a real day-171 save showed the gate was itself the
hole: the chief REMEMBERED nine player buildings, towers 3.6 tiles from the
player's hall among them, and still reported "never found them", because the
stall evidence never accrued while the army had nothing to march at. So the
stand-in became **THE ANCHOR** (see **Rival strength** below,
tests/rival-strength.mjs): `read.anchor` is built unconditionally in
`AI.assess` from `ai.knownB` — the hall when it is truly known, else the known
player building nearest the cluster's centroid — and every one of those gates
asks the anchor now. `AI.attackAnchor` is deleted; `AI.warStuck()` survives
only as the jar-bypass trigger. `stormTheHall` alone still demands the
genuinely SEEN hall (tests/endgame-doom-ai.mjs — the no-way-back verdict may
never run on a guess). **The wood wedge**
is the other half: the TC3 savings jar (`ai.goal` via `affordFree`) plus the
`armyFirst` treadmill (a 30-wood spear hired every day) meant the 60-wood dock
and 120-wood sappers' camp were never affordable — so while the war is stuck
and the chief is committed (PUSH/PRESSURE), the camp and dock get commanding
utility boosts, `tryBuild` ignores the jar for them, army training yields the
day's wood when an enabler is missing and short, and the sapper/transport
TRAINING blocks may pay from the jar too (`Bld.canAfford` instead of
`affordFree` — a camp whose corps the jar starves is 120 wood spent on
nothing). Replayed on the real save: TIDEWRACK selected within 3 days,
transports trained, two amphibious landings mounted, and the hunt column razed
the player's forward war camp — against 80 more days of standing still without
it. The army famine the replay also surfaced (Bronze Champions deserting,
day 357–375) is the food-upkeep economy correcting an over-mustered army and
recovers on its own — deliberately not patched here.

**A trained unit stands on open ground** (`tests/train-spawn.mjs`): a fresh
unit used to be dropped at the first open tile within THREE of its yard and,
failing that, on a HARD-CODED `{ b.x, b.y + 1 }` that nothing ever checked —
so a yard hemmed in against the shore or a wall line spawned soldiers INSIDE
blocked ground, where they stood forever and no order could move them (a
reported day-100 game). Both of that fallback's outcomes are wrong: a unit in
solid ground is lost, and a unit in a one-tile pocket is stuck.
**REALLY OPEN** is now the test (`Bld.spawnRoom`): passable in the unit's own
domain, no building on the tile, AND at least one passable neighbour — a
pocket traps a unit as surely as a wall does. `Bld.spawnSpotAt` is the ONE
room-checked search (`SPAWN_R` 6, land units at the yard's doorstep, hulls at
the quay); the start extras and the Town Center's two-survivor reprieve each
carried their own copy of the same unchecked fallback and now share it — the
reprieve in particular used to spend its one-shot rescue standing two
villagers inside rock, and now simply waits for ground instead of being
consumed (`S.reprieveUsed` is not set, so it fires the day a tile opens).
**AND NOBODY IS LOST**: with nowhere at all in reach the unit is NOT spawned
— it is BUILT and held in reserve (`b.hold`, riding in the save with its
building; absent means none, so an older save needs no migration — the
`u.post` convention), the player is told why in as many words (`G.log`, which
already toasts), and the moment a tile opens `Bld.releaseHeld` walks the
reserve out in the order it was trained. The warning is said ONCE per spell
of being blocked, never once per frame: it is a standing condition, not an
event, and a line every few seconds buries the log it is trying to be seen
in. The panel carries the count on its own queue line (`UI.queueLine`, the
ONE writer shared by the render and the in-place refresh — the
`hornBackLine` convention), so it falls to nothing by itself once the ground
clears.

**Rival strength** (`tests/rival-strength.mjs` — the rewrite's flagship, born
of a 12-seed survey that measured 28% of ai.js as dead code: 1,384 lines
behind `read.knownTC`, 0 executions in 2,000 sim days, and NOT ONE siege
workshop ever raised). Five rules, one goal the user set: the chief reaches
TC3 every game, walls and towers up, finds the player by their BUILDINGS
without obsessing over the hall, and answers a fortified town with engines
and a razing campaign.
**THE ANCHOR**: `read.anchor` (`{x, y, seen, est}`) is computed in `assess`
from `ai.knownB` alone — fog-honest by construction. The hall when known;
otherwise the remembered player building nearest the centroid of everything
remembered, `est: true`. A town is where its buildings are: fort counts
(`read.foeWall`/`foeTower`), vulnerability reads and every campaign gate key
on the anchor, so one glimpsed lumber camp is a war worth planning. ~18 gates
moved off `knownTC`; the scout emergency retires on ANY known building, and
the blind scout gap is capped at 18 days (it used to back off past 40).
**THE INNER MARKET** (`CFG.AI_CONVERT`, `AI.autoConvert` — the user-approved
cheat, replacing "force it to build a Trading Post"): the chief converts
internally at the Trading Post's own published rates (swap 3:1, gold buys at
1/2.2, selling FOR gold at the awful 0.14) with a 2.5-day caravan delay, ONE
load in flight (`ai.convert` rides in the save), lot scaled to half the spare
hoard (60..240), triggered by deficit against floors
(`food:200/wood:160/stone:120`) or the active savings goal, and a `keep: 250`
floor on the paying resource so a conversion never starves the payer.
Invisible to the player; the delay and the rates are what keep it honest.
Called in `daily` right after `Bld.dailyProduction('A')`.
**THE ENGINE ROAD** (`read.heldForEngines`): a raid that retreats with its
objective unrazed within 9 of a known tower stamps `mem.towerStop` — cleared
ONLY by a razing success, never by a timer (a timer re-released the same
doomed charge cyclically). While at war, committed (PUSH/PRESSURE), towers
known and no engine alive: the basic drill stands down (`trainArmy` returns
false — the spear treadmill was eating every plank the market delivered),
`bestBuild` gets commanding workshop/TC-upgrade candidates, a workshop
savings goal (`ai.goal.ws`) runs at TC3, and the main assault HOLDS until an
engine exists (`push && towered && burnt && !hasEngine → strong = false`).
Instrumented before the fix: nine workshop attempts in 120 days, all failing
`affordFree`. **The hold is ONE named predicate** (`AI.engineHold(read)`,
which `daily` stamps `ai.heldForEngines` from) so the contract pins the real
rule and not a copy of it. **And it never leaves the town open**
(`AI.HOLD_FLOOR` 3): measured over six seeds, a hold runs 70–92 days where it
bites, and on one of them the rival's standing army reached ZERO while it
climbed to its workshop — a posture flip does release the hold once the town
is genuinely threatened, which is why that seed still won, but that is
relying on the emergency to arrive in time. Below the floor the basic drill
resumes whatever the plan; the flap this invites is the harmless kind (one
spear, re-arm, back to saving). Re-measured: the worst hold fell 92 → 26 days
and the army minimum 0 → 3, with the workshop and engines still arriving.
**THE SEA PATROL** (`AI.waterBody`, the sea block in `daily`): while blind
(`!read.anchor`, day ≥ 10) a standing patrol charts the water — any idle hull
is drafted (a fishing boat comes off its nets), a blind chief with a dock
lays a keel, and each leg sails to the farthest unseen water IN THE HULL'S
OWN BODY (`waterBody`'s 4-connected flood over WATER+MOAT — the first cut
picked unreachable water and re-failed the same order daily, a deadlock).
Fully-charted water coasts the tile bordering the most unseen land.
**The drafted boat is GIVEN BACK** the day an anchor exists: the rival's
fishing boats are put on the water exactly once, when they are trained
(`Bld.update`'s fresh-fishboat branch), and nothing else in the game
re-employs an idle one — so a hull left standing off after the search
succeeds is a food source lost for the rest of the run, and it goes on
counting against `P.boats` so no replacement is laid down either.
`_buildDock` prefers the biggest water body — scanning with `noSeal` and
running the seal clamp on the PICK a few deep (`pickSealFree`'s own rule:
289 candidates each flooding the clamp is exactly the storm that measured
918ms day ticks), and flooding each water body ONCE, its size stamped across
its own tiles. `bestBuild` carries a blind-dock candidate (day ≥ 25) so the
circular trap — blind → no PUSH → no dock boost → no patrol → blind — cannot
close.
**THE SCARCE BIAS**: `S.scarce` (the generator's scarce resource, in every
save, `loadJSON` backfills null) — `growthKey` wishes the scarce station one
tier deeper and `towerSpot` pays +2.2 to cover scarce stations/mines, +0.7
for the rest: the chief protects what the map made precious.
Measured on the fortified-town scenario (a pre-built player town: TC3, eight
L2/L3 towers, a wall line, four marksmen — the user's own play shape, then
passive): the old chief razed NOTHING on any seed; the new one razes 7 of 8
towns, anchor by d42–60, TC3 d113–176, walls L2/L3, engines trained when the
towers stop the first raid. The contract runs three seeds of it end to end,
seeded (`Math.random` + `Combat.scanT = 0` + `Units.herdClock = 0`) so the
bars are deterministic. **Since build 148 those eight towers are silent**
(**THE PLAYER'S TOWER SHOOTS ONLY THROUGH ITS BOWS**): the town falls d43 /
d58 / d55 and two seeds raze it before they need an engine, passing on the
checks' own "razed instead" branch; manning towers did not bring the old
fortress back (four marksmen posted: d37 / d52 / d52; sixteen on all eight:
d52 / d51 / d88 — a bow on a platform can be shot down, a tower's volley
could not). The engine road stays pinned by the direct checks.

**THE RIVAL READS ITS MAP, AND KEEPS UP WITH THE GAME** (build 166 —
`tools/ai-harness.mjs`, `tests/rival-geo.mjs`, `tests/ai-coverage.mjs`,
`tests/rival-scorecard.mjs`; operator: the rival "still gets stuck in its own
walls, doesn't know how to play the land mass and never uses the dock and
ships… Create a harness so the enemy AI can adapt as new buildings features
and land masses are pushed to production"). **MEASURE FIRST**: the harness
plays whole games headlessly (`G.simStep`, a virtual clock, seeded) over
every `MapGen.VARIANTS` face × mode × a scripted passive / turtle /
aggressive player and measures from ground truth: trapped, sealed, corked and
stuck unit-days, the yard's day, hulls, landings, razes, the day tick's cost,
AI methods never called and what `AI.KNOWS` lists that no game used
(`--compare A B` prints before/after). **ONE MAP READ A DAY** (`AI.geo`):
land masses and seas labelled once per tick and block generation
(`Path.floats` is what counts as water), which masses feet can reach
(`walkMass`), whether the known enemy is over the water (`foeSeaOnly`), how
much the sea matters (`seaNeed`), and whether the search has to go by boat
(`seaSearch`). The dock is scored off it, a troop hull is laid before the
nets in a sea war, `AI.seaSearch` lands a small scouting party on the darkest
shore it can walk at least twelve tiles from, and a sea-minded chief raids
the coast by boat (`seaMinded`, `_raidShore`). **ONLY WHERE FEET CAN REACH**
(`AI.walksTo`): raids, probes and harassment are never sent at a mark on a
land mass nobody can set foot on; `stormTheHall` drafts only those who can
walk there. **THE TOWN IS NEVER SHUT BY ITS OWN WORKS**: every SOLID
building site counts as the stone it will be in the seal floods
(`_siteSolid`), the cork is looked for round a whole footprint, the hall and
a monument are never razed, a cut section becomes a GATE on the spot
(`_doorIn`), `freeTheTown` asks the cork cutter when a gate cannot cure, and
the chief's own ditches take the stone's two questions. **THE GROUND
REMEMBERS**: a dead villager marks where he fell AND the works he was sent
to (`noteDeath`); two different days in a month, or three in a season, and
no hand is sent there or down a road across it (`deadWork` / `deadRoad` /
`deadSite`), walls and towers keep off it, and unmanned sites are capped at
one a hand. **NOBODY STANDS UNDER AN ORDER HE CANNOT CARRY OUT**: a rival
soldier lets go a mark he has stood out of reach of for three seconds
(`shun`), a loose one batters round or drops a building he cannot get to,
and a landing's survivors are given one reachable mark a day (`AI.maraud`,
from `ai.knownB` alone). The hurt walk home to mend at the player's own
price on Moderate and Hard (`mendTheHurt`, `aiMend`). **THE LEDGER**
(`AI.KNOWS`): every key of `CFG.BUILDINGS` and `CFG.UNITS` is listed once,
with the routine the chief comes by it through or a `skip` and its reason;
the training lines are read off the config (`AI.lines`). **Add a building, a
unit, a mode or a landform and tests/ai-coverage.mjs goes red until the
chief has a line for it**; the scorecard then plays every face for 120 days
against universal gates (no fault, the hall stands, no town shut in, nobody
left standing, the town grows, a yard where the sea is the only road). Its
milliseconds are printed, never gated. Fog-honest throughout (terrain is the
chief's own map; enemy facts come from `ai.knownB` / `ai.seen`), no card is
played, the truce is asked of the funnel, and the new state rides in the
save (`seaParty`, `deadAt`, `marauder`, `shun`). **Known and left**: a seat
with a war band's camp inside about eleven tiles on Hard is still overrun
(the scorecard allows one such seat), and the rival still builds almost no
bridges.

**Finished run & Continue** (`tests/finished-run-continue.mjs`): winning (or
losing) must never eat a manual save, and must actually retire Continue.
`Backend.finalizeRun` used to stamp the final (won) state into the ACTIVE
cloud slot — whatever slot the player last saved to — so a snapshot taken two
minutes before the win was replaced by the game-over state. It now never
touches slot state: it clears the crash net, unbinds the slot, and records
the run's seed on a local ledger (`Backend.noteFinishedSeed`/`finishedSeeds`,
deduped, capped at 50) plus the finish MOMENT (`neo-finished-at`, read via
`Backend.lastFinishAt`). The title's Continue treats a finished run as told
in ALL its snapshots — a live row whose `map_seed` is on the ledger (or
matches any row stamped `over`, for legacy saves) is passed over — AND the
finish is a hard line in time: nothing saved BEFORE it continues, not even an
unfinished other run from last week ("my game is over, New Game is my only
option"). A save written after the finish revives the button. The slots
themselves stay fully loadable from the Load screen — savescumming is the
player's right; Continue just doesn't walk back into a told story.
**A WORLD BEING ENTERED OUTRANKS THE DEMO** (`Screens._entering`, §4 of the
same test — found by the player-experience sprint's performance audit and
reproduced on build 126): Continue loads the save and then waits behind
"Preparing the world…" while the TITLE is still the current screen, and
every backend status word (a sign-in landing, a request failing) re-ran
`onTitle` to re-resolve the Continue button — which rolled a fresh demo
world over the game just loaded and entered THAT: a random world with no
HUD. On a phone's cold cache the plaque stands for seconds, exactly while
the sign-in lands. `enterGame` raises `_entering` until `_enterNow`; the
status listener skips `onTitle` while it stands, and `ensureDemo` refuses to
replace a world being entered whoever asks.
**ONE STATUS WORD PER CHANGE** (`Backend.emit`, §5 — the sprint's backend
audit, reproduced on 126 at 2,739 requests in three seconds): `_rest`'s
catch says the status on EVERY failed request, and the title answers every
status word with `onTitle` → `listSaves`, three tries, each of which failed
and said it again — offline (or with the cloud unreachable) a signed-in
player's title multiplied its own lookups until the page froze. `emit` now
dispatches only when (online, configured, uid) CHANGED; a listener that
needs a fresh look asks for one itself (`Screens.show('title')` runs
`onTitle`). Never re-add a dispatch per failure: `Deck.sync` learned the
same loop first (its listener answers only a new uid).
**THE CRASH NET HOLDS THE GAME THAT WAS PLAYED** (§6, same audit): a world
nobody has entered is not a game — `autosaveNow` refuses `S.played === false`
(the world founded behind the origin cards, left pending on the title),
which a tab-hide used to write over the real run, so Continue offered
"day 1". And the cadence counts from the world it is in: `G.newGame` and
`G.loadJSON` restart `Backend._lastAutosaveDay`, which a second game in one
sitting inherited from the last run — no recovery snapshot until it passed
that run's last day.
**CONTINUE WORKS THE FIRST TIME AND SAYS WHERE YOU ARE**
(`Screens._continuing` / `opening()` / `_loadSave` / `_fetchSlot` / `say`,
`#shellMsg`; same test §7, tests/title.mjs §8, PX-21a, PX-69, PX-38). **ONE
OPENING AT A TIME**: `_continuing` holds from the press until `_enterNow` or
a failure, and every press that would open a world (Continue, Load, an
import, New Game, the draft's keep) asks `opening()`
(`_continuing || _entering`). The title stays live under the plaque: `#prep`
keeps `pointer-events: none` on purpose, since a stuck plaque must never
become a dead page. A press while a cloud save is on its way, with nothing on
screen yet, is ANSWERED ("Opening your saved game…"), never obeyed; once the
plaque is up, the plaque is the answer. **NOTHING HOLDS THE PRESSES FOR
GOOD**: `_fetchSlot` says the cloud could not be reached once `LOAD_MAX_MS`
(40 s) has passed (`_rest`'s worst case is ~26 s, but its timer covers the
headers alone and a token refresh has none) and drops a later answer, never
loading it over what the player did next. The plaque's tick is guarded, and
`PREP_MAX_MS` (30 s) lifts it whatever the wait does: the game is entered
(the frame loop finishes a bake still owed), or every press answers again
and `_openFailed` says why, never navigating (a paused game's Load screen
stays the Load screen). One plaque at a time (`_prepRun`), and `_enterNow`
retires one still up, so a world is entered once. **A SAVE THAT WILL NOT
OPEN SAYS WHY** (`_loadSave`, the one door every opening goes through): past
`G.loadJSON`'s own refusal a fault no longer leaves the world half-replaced —
a replaced world gives way to a clean title world, the world in hand gets its
ground back, and the player reads "That save could not be opened: …" in
plain words (`whyLoad` / `whyNet`, never an exception's own). A refusal by
design (not a save, or a newer build's) is news, not a fault; any other
fault goes through `_fault` to `Feedback.noteError`. **THE SHELL HAS ONE
MESSAGE LINE** (`Screens.say` / `unsay`): toasts are hidden off the playing
screen (`body:not(.ingame) #toasts`), so there `say` writes `#shellMsg` over
whichever shell screen is up, above the home bar (gold for news, red for a
failure, put away by a tap or after a few seconds), and in a game a toast;
entering a game clears the line. "Your game is still kept on this device"
only when the crash net holds that day. Measure a message as SEEN (computed
display up the tree, `elementFromPoint` at its centre, over a short while,
since the line fades in), never as present — presence is how the hidden
toasts passed. **THE ARRIVAL IS TOLD**: a world opened from a save
(Continue, Load, a file) says "Welcome back — day N" once, two frames in
(`_arrive`; a Resume says nothing), in place of the crash net's "Recovered
your last session"; a crash-net Continue counts its day as saved
(`lastSavedDay`), so the quit guard counts from it. The title's drift is the
demo's alone, never a world being entered; the plaque's bar (`showPrep`)
shows the further of the art's fraction and the time against
`GAME_ART_FLOOR_MS`, never going back. Unchanged on purpose: which save
Continue picks (PX-21b, deferred: it changes what loads), its label and the
quit guard's words. The `window.UI` trap again: `say` and the arrival note
ask `typeof UI`. **ONE OPENING AT A TIME SURVIVES A RESUME** (`Screens._openTok`,
finished-run-continue §7j): every `_fetchSlot` takes a fresh token, and an
entry moves it — `enterGame` at the press (a Resume from the pause menu
included, even one waiting behind its plaque) and `_enterNow` again — so an
answer still out when the player went on resolves `{ stale }` and Continue's
cloud branch and ▶ Load let it go: never loaded over the game in hand, nor
over a save chosen after it, exactly as an answer past `LOAD_MAX_MS` is
dropped. ▶ Load and the file import answer an opening in progress ("Opening
your saved game…", §7k), like Continue and New Game. **A CLOUD FAILURE IS
NAMED, NEVER QUOTED** (`Screens.whyNet`, §7l): 401/403, `auth_failed` or a
JWT/token message is a sign-in the cloud did not accept, any other 4xx a
refusal, the backend's own `no_slot`/`busy`/`no_game` plain words; the
server's text goes to the console and the error ring tagged 'net' (kept for a
report, never counted), and the Load screen's list failure, a refused
recovery token and the world board (its screen and a score that would not
post) go through it too (`bad_token` keeps its words). **ON A LANDSCAPE
WINDOW THE TITLE'S LINE RIDES AT THE TOP** (`#scrTitle.show ~ #shellMsg`,
title §8): held sideways the column fills the height and the line at the foot
covered Load and Cards for its seven seconds; §8 measures every title plaque
on a 6px grid at four sizes and runs a settled mock backend — its pages no
longer sign in to the live project (on CI a late anonymous sign-in re-ran the
save lookup after the test's wait, and the press read "Still checking for
your saves…"). Known and left: a manual score post that fails toasts on the
end screen, where toasts are hidden (pre-existing).

**Drag-to-move** (`tests/drag-move.mjs`): the second movement gesture, born of
the crowded-tile problem — with several units stacked, tapping a destination
near them lands on a bystander and (by the tap contract's own design) steals
the selection. A press that starts ON the current selection (any member of a
group; 0.6-tile hit window on the visual sprite center, same `SPRITE_LIFT`
math as taps) and drags past the 8px threshold becomes an ORDER, not a camera
pan: `UI.moveDragArm` → `UI.moveDrag` (a marching-dash gold tether + pulsing
destination ring, drawn in render.js) → `UI.commitMoveDrag` on release. The
release NEVER re-selects. Semantics are movement-first but honour intent:
enemy under the finger → attack, own transport → board, enemy building /
bridge → attack/sever, villager onto a resource → gather (dispatch deselects,
as taps do), explored ground → walk (`UI.moveFlash`; since build 212 its
picture is the order's mark, `Feel.markOrders`, for a tap and a drag alike).
**THE FOG IS NOT A WALL** (same test §8, taps and drags alike — from a
playtest: pushing a scout forward felt "stilted", because the vision frontier
is ragged and a tap that LOOKS just past the faded edge landed on black and
got "Unexplored"): a WALK order tolerates the dark. The FIRST RANK of
unexplored tiles beside explored ground is directly orderable (you can see
its near edge), a point DEEPER in the black clamps to the nearest pointable
tile (`UI.fogWalkTarget`, spiral out to `UI.FOG_REACH` 14 — "as far as you
know" is the graceful answer to "go there"), and only a tap into deep void
with nothing known in reach still refuses, selection kept. ONLY the plain
walk gets this tolerance: gather/claim/fish/terraform orders read what a tile
HOLDS, which the fog exists to hide, so they keep the hard explored gate (an
unexplored tap with a villager goes straight to the clamped walk, never into
those branches). Sub-threshold presses fall through to the ordinary tap
byte-for-byte (tap-audit still rules); drags starting OFF the selection still
pan — a touch, a pen, a mouse's right or middle button; a mouse's LEFT drag
off the selection is the selection box since build 213 (**BOX SELECT AND
THE WORK PARTY**, below); wall/terraform line-drags keep right of way at
pointerdown, for every button but a mouse's right and middle, which always
pan.
**THE MAP STAYS UNDER THE FINGERS** (`UI.bindCanvas`, same test §9–11): a
pinch zooms about where the fingers WERE and carries that ground to where
they ARE (`UI.pinchMid`), so two fingers moved together pan and a travelling
pinch never slides the ground away; the move past the 8px slop pans by the
whole travel since the press. When one of two fingers lifts, the other is
re-armed as a drag ALREADY MOVING (`downAt.moved = true`, `moveDragArm`
cleared): it pans, and never starts a wall or sapper line, a move order or a
tap. When a third finger lifts, the pinch is re-measured from the two still
down. **A STILL PRESS IS A TAP FOR UP TO A SECOND**, timed by the events' own
stamps (`UI._tapTime`: `e.timeStamp`, else `performance.now()`), never the
handler's clock. **A QUICK CLICK THAT SLID A LITTLE IS STILL A CLICK**
(`UI.QUICK_MS` 250, `QUICK_SLOP` 16, the `flick` in the pointerup handler;
same test §12 — a playtest, build 210: "sometimes had villager be non
responsive when clicking quick. other times a circle and a line pointing to
the movement location"): a press lifted inside QUICK_MS whose travel never
passed QUICK_SLOP is a tap where it was PRESSED — the camera nudge it made is
given back (`downAt.panX` / `panY`, only this press's own pan) and a move
tether it drew is let go without an order; a longer or slower drag is a pan or
a drag as ever, and the finger left after a pinch (`noTap`) is never one.
**THE WHEEL ZOOMS IN PROPORTION**: deltaY read in its own
units (lines ×16, pages × the window), `exp(−dy × 0.0015)` an event, clamped
0.8…1.25; a ctrl+wheel is a trackpad pinch, `exp(−dy / 100)`; the canvas
swallows `contextmenu` (a right-click is an order), while the HUD and the
minimap keep the browser's menu; `R.minZoom` and the 3.5 ceiling are
untouched. **MEASURE A GESTURE WITH STAMPED INPUT** (CDP's `timestamp`): an
awaited command waits on a busy renderer, so a scripted "120 ms" double-tap
reached the page 0.75–2.3 s apart.
**A TWO-TAP CONFIRM IS TWO DECISIONS, NEVER ONE DOUBLE-TAP**
(`UI.armConfirm` / `confirmTooSoon` / `CONFIRM_GAP_MS` 400; tests/banish.mjs,
boats-moat-scuttle.mjs, build-cancel.mjs): Demolish, bridge Demolish, Cancel
works (the building's panel and the builder's), Banish and Scuttle arm by
relabelling their button, so a double-tap armed AND confirmed; now each slot
remembers when it was armed, and a confirming tap under 400 ms after, by the
taps' own timestamps, is ignored — still armed, no toast. The contracts fire
a double-tap's second tap in the first's task (a 120 ms nap measured
200–600 ms on a loaded host) and wait 450 ms before a deliberate one.

**BOX SELECT AND THE WORK PARTY** (`UI.boxCanArm` / `boxRect` / `boxPick` /
`boxSync` / `commitBox` / `shiftPick` / `cancelBox`, `UI.partyOrder` and its
helpers, `UI.renderParty` / `chosenBuilders`, `Bld.place`'s `builderIds`,
`Feel.markOrders`' `more`; tests/box-select.mjs — operator, build 213, from a
player's request: "On desktop, let's add the ability to drag and multi select
units and send them somewhere… We have to be careful… because villagers do
different work from soldiers, stations only have room for two villagers").
**THE DESKTOP STRATEGY GAME'S MOUSE** (Age of Empires, StarCraft, 0 A.D.): a
LEFT mouse drag that starts off the selection draws a box (a DOM frame,
`#selBox`, kept to the open band between the bars, its first corner held on
the GROUND so a key may move the view under it, a count of who it takes and
who it leaves out at the mouse's corner, a quiet gold ring on each it would
take, `Feel.ringsFor` via `UI._boxIds`); one that starts ON the selection is
still the move order; the RIGHT and MIDDLE buttons always pan (`panBtn` in
pointerdown: they never grab the placement ghost, paint a wall or road line,
or start a sapper's cut — a player told "right-drag moves the map" must never
lay and pay for a wall with it), and a touch or a pen is untouched. Placing a
building, the left button is the placement's (the ghost rides the mouse).
Settings' "Drag to select" (`neo-box-select` '0', `UI.boxOn` / `setBoxOn`,
shown only where `(any-pointer: fine)`) hands the left drag back to the map.
The first box a device draws says how the map moves now (`neo-box-told`).
**WHO A BOX TAKES**: the player's own people whose DRAWN body (R.unitHit's
centre, a big box's too) it touches — never a bow at his tower post or on
the stairs (`UI.sentUp`, the area-selection rule), a ghost under the ground
(`R.unitHidden`), a villager walking out of the valley, or anything under
the bars. ONE PARTY AT A TIME, SOLDIERS FIRST (AoE's "easy drag military";
`UI.unitClass`): soldiers, hulls of war and a levied hand (`groupable`,
'mil'), else villagers ('vil'), else sappers ('sap'), else fishing boats
('fish'), and a troop hull last ('hull' — it sails with a war party, but a
box over the villagers working the shore it is moored at takes the
villagers). A war-wolf answers to the hall and is left to its own tap. Shift
+ drag adds, Shift + click adds or takes out one — more of the SAME party
only (a Shift box of another party takes nothing and says so); a mouse's
double-click takes the kind of a villager, sapper or boat nearby
(`handleDoubleTap`'s `mouse`; a phone's double-tap keeps to soldiers).
`UI.groupClass` is a group's party ('mil' whenever one of them fights — every
group before build 213 was one) and picks the panel (`panelSig` carries it):
a work party's panel (`renderParty`) says what they are doing (`partyLine`
in `panelSub`), what a tap does, and — villagers — Build.
**A WORK PARTY TAKES A TAP THE WAY A FOREMAN SHARES THE WORK OUT**
(`partyOrder`, from handleTap and commitMoveDrag — a drag movement-first):
a resource ONE HAND TO A TILE (`spreadGather`: every tile of that good within
`SPREAD_R` 5 the party can stand beside, nearest the tap first, before any
tile takes a second side — the gather task leaves a hand idle when its tile
is spent, so two on one is work lost); a station filled to its PLACES and no
more (`partyStation`: `maxWorkers − workersAssigned`, walkers counted), the
rest sent to the next works of its kind within `SPILL_R` 8 that the party can
walk to, then to the station's own good by hand round it (`livingOf`: a
camp's woods, a quarry's rock, a farm's berries); a FULL station is a LOOK,
for a party as for one (tap rule 6); a site or a hurt building built by all
of them; a gold seam claimed by as many as the mine holds (`partySeam`); a
shoal fished from its free sides, a shoal each first (`partyShoreFish`,
`Units.assignShoreFish`'s `edge`); fishing boats to free water each
(`assignFish` slides); a foe or a beast attacked or hunted by all who can
reach it (`G.breakPeace` on the rival's, the sixth attack site); an own
transport boarded; anything else a walk together. Reach is the party's own
(`Path.reachFrom`'s `owner`: their gates open). The lesson's ground holds for
a party as for one (`lessonOk`, `lessonSend`, `lessonBars`); tap rule 2's
tighter steal on a resource tile holds too. **WHO IS AT WORK LEAVES THE
HAND** (the dispatched-worker rule); whoever found no room stays in it
(`partyKeep`). **A WHOLE ORDER IS NOT TOASTED** (an acknowledgement passes no
level, the house rule) — `Feel.markOrders` rings EVERY work the order landed
on, each a beat after the last (`MARK_MORE` 11, `MARK_STEP` 0.05 s); a split
or a hand left over is a 'note' ("2 to the Lumber Camp, 2 to the next Lumber
Camp, 1 gathering wood beside it"), a refusal warns (rule 4). **A PARTY'S
BUILD** (`ggobuild`, `UI.builderIds`, a view act): every one of them raises
the next site placed (`Bld.place`'s `builderIds`) or the start of a wall or
road line; a single villager's Build keeps `builderFor`. The Guide's first
page and a loading tip say it. Nothing here reaches S or a save.

**Chase commit & ground rescue** (`tests/chase-commit.mjs`): the "attacker
stuck in the trees" glitch. The close-range straight steer (`d < 3` in
Combat's tUnit chase) fired whenever ANY micro-step toward the prey was
momentarily clear — yanking the unit off its freshly planned detour AND
nulling the path, so the next half-second repath planned the same detour
again: a perfect trap orbit at a concave treeline corner, swinging at
nobody. While a chase path is underway the steer now only takes over for the
final LUNGE (one clear step from striking range, reach + 0.5); open-field
chases are untouched (no obstacle → no path → the steer runs every frame as
before). The unreachable-prey abandon now covers 'A' as well as 'R' — the
rival's soldiers drop a lock they can't path to (player orders exempt). And
units.js carries a GROUND-TRUTH RESCUE: the world reshapes under standing
feet (stumps regrow to forest, channels flood to moats), so any land unit ON
a tile that now blocks it slides to the nearest open tile — orders intact, a
mid-march path re-planned from the new footing.

**THE GARRISON STRIKES WHAT IS KILLING THE TOWN** (`Combat.threatOf` /
`bestFoe`, pinned in `tests/defend-hold.mjs`): from a real day-299 HARD
game — the player parked a catapult seven tiles off the rival hall and
shelled it flat while SIX defenders piled onto the swordsman at their
feet. `bestFoe` scored a siege engine at a flat **+4 tiles**, and an engine
stands 5.5–8 tiles back BY DESIGN — its whole reason for existing — so the
bonus could never outweigh the stand-off and the garrison always fought
whatever was nearest, which is the one thing not killing the town
(measured on that save: catapult 1.76 vs swordsman 1.59, so the swordsman
won). The measure of "doing the most damage to our town" is not a taste
number — it is the unit's OWN `bldAtk` (catapult 110, trebuchet 200,
bombard 190, zero for every swordsman), so `Combat.threatOf` DERIVES the
ladder from the roster and any engine added later joins it in proportion,
for free. A sapper carries no bldAtk yet opens the wall, so it is floored
by hand (`THREAT_SAPPER`); everything else adds its bite against our
people (`atk / 8`) and one tile for striking before we can close.
Memoised per KIND — a pure function of the roster, asked for every
candidate of every scanning unit. Distance and blood still decide between
equals (a nearly-dead foe at the same range still wins). This re-ORDERS
candidates only: every bound stays exactly where it was, so the garrison
does NOT sortie — the ring, the chase leash and the wall ceiling below are
untouched, which is what keeps guards from dying piecemeal. `bestFoe` is
the RIVAL's scorer alone; the player's auto-defense keeps `nearestUnit`,
because the player commands their own army. Replayed on the save: all
seven defenders switch from the swordsman to the catapult.

**The player's ring is bounded ABSOLUTELY** (`CFG.GUARD.hold` 3 /
`CFG.GUARD.leash` 5, same test — from a playtest: "too often they get out too
wide and then get ambushed and killed"): a player guard never STANDS further
than `hold` from its hall, and never FIGHTS further than `leash`, chase
included. Nothing may push past them — not the per-class doctrine (`r1` is
clamped in `guardCenter`), not a tower lane (`holdRadius` clamps the lane
extension), and not the trail allowance, which is now simply what is LEFT of
the leash once the ring is spent (`chase = min(classChase, leash - r1)`), so
hold + chase can never exceed it however the classes are tuned. Raise `hold`
and the per-class ordering reappears underneath it (blades 5, bows 4, engines
3); at 3 they all share one ring. The wall ceiling still applies on top and
can only TIGHTEN it (its own 1.5-tile floor still keeps a doorstep wall from
pinning the garrison onto the hall).
**The bound is the PLAYER'S ALONE**, for exactly the reason `Combat.bestFoe`
is the RIVAL's scorer alone: the player commands their own army and can
sortie by hand; a chief cannot be told to. So the rival's garrison keeps its
doctrine ring and still meets the guns (**THE GARRISON STRIKES WHAT IS
KILLING THE TOWN**, below), and the lane extension and wall ceiling are
measured in the contract on a RIVAL guard (`setupA`) — the path they still
ship on. **The deliberate cost**: a player garrison on Defend cannot answer a
siege engine standing off past the leash, because an engine's whole job is to
work from 5.5–8 tiles. Killing a siege train is an ATTACK order, not a
defensive one — which is the same trade the toggle has always made, now with
a number on it.

**Defend hold** (`tests/defend-hold.mjs`): Defend means the DEFENSES, not the
landscape. `Units.holdRadius` used to stretch the watch to natural barriers
(forest/water/mountain, up to `maxNatural` 14) — "the island is the fort" —
which on a tree-ringed map sent guards to hold at a treeline thirteen tiles
out, past every tower's support, where they died piecemeal. The bound is now
built from what the player raised: a FIXED per-class TC ring as base
(`CFG.GUARD.holdByClass` — barracks blades 5, bows 4, workshop engines 3; no
level scaling), with a per-class trail allowance while engaged
(`chaseByClass` — 2/1/0 tiles past the bound, then reined home; a foe that
leaves the defended ground entirely releases the lock, `Units.guardClass` /
`guardCenter.chase`). Engines are ALWAYS awake — aggro 0 keeps a
catapult/trebuchet/ballista from wandering, but standing watch (stance or no
stance) it opens fire by itself on anything inside its own weapon range, and
an unordered engine never crawls after a runner — pursuit is its escort's
job. A weaponless hull (siege tower) acquires nothing. On top of the base
ring: a
finished own tower/war camp extends the watch only along threat lanes that
genuinely pass under its arrows (along-ray distance + 70% of range, and the
battery must sit within range+1 of the ray); the own wall line is a hard
CEILING (first own finished wall/gate on the ray, walked at half-tiles) —
guards hold INSIDE and wait for the breach, and when the section falls the
ceiling lifts and the garrison meets what comes through. Enemy walls cap
nothing; unfinished towers extend nothing; naval guards keep the dock
radius. Owner-agnostic — the rival's garrison plays by the same rules. The
player who wants soldiers further out turns Defend off; that is the toggle's
meaning. (`guardCenter` now carries `owner`; `_isDefBarrier` is gone.)
**The Defend button belongs to the defended ground** (same test): a soldier
out past its bounds (hold + chase + slack, `Units.inDefendBounds`) is
attacking, not defending — the button disappears (Stop stands in only while
`UI.unitBusy` says there is anything to stop — see **The panel shows only
what can act** below; group panels only offer Defend to members on defended
ground, and turning it on never yanks the far half of a mixed party home). A
unit already IN the stance keeps Stand Down wherever it is. Eligibility is
in `panelSig`, so the button follows the party's feet.
**Back to your post** (same test): a defending unit remembers where it STOOD
when a fight began (`u.guardPost`, stamped at acquisition in `Combat.acquire`)
and resolves back to that exact spot after the kill or an abandoned chase —
`Units.returnToGuard` prefers the post over the generic ring point, and the
post is forgotten on arrival. The subtle half: death cleanup (`Units.damage` /
`despawn` / the plague fall) clears every attacker's `tUnit` directly, so the
combat branch's "target gone → return" NEVER fires on a kill — each cleanup
site sends defending hunters home itself, or they idle at the kill site.
**Where a frightened villager runs** (`Units.fleeSpot`, same test): BEHIND
the nearest of their own soldiers first — a spear between you and the raider
is better cover than a long sprint to the hall, and it walks the fight into
the army instead of scattering the workforce across open ground — and the
Town Center only when nobody is under arms (`FLEE_GUARD_R` 16 is how far
they'll look). The hiding spot is a step PAST the soldier on the far side
from the threat, so the villager genuinely puts the fighter between
themselves and it. Owner-agnostic: both `Units.damage` flee branches and the
rival's idle threat-scurry share the one helper. Naval hulls never count as
cover, and an armed player village (lodge L3 spears) still stands and fights
as before.

**Work order** (`tests/work-order.mjs`): a line of walls or trenches must never
box the worker in, or box it out of its own remaining work — "if I do spot 2
first, I won't be able to reach spot 1, so spot 1 comes first."
`Units.pickWorkOrder` takes the NEAREST job whose completion still leaves every
other pending job workable (flood-fill from where the worker will stand, the
finished tile treated as solid) — in open ground that IS plain nearest-first
(no pointless trek); across a choke the pick falls past the cut to the far
side, then the line closes homeward. Wired into `UI.commitWallDrag` (which end
the builder starts at), the build-task continuation in units.js (which section
a freed builder walks to next — candidates within 6, but the whole line within
24 is protected), and `Units.startNextTerraform` (which queued dig a sapper
takes next). Two companions: `assignTerraform` digs standing on the side that
still connects to the town (KEEP A WAY HOME — never from the pocket between
two of its own cuts); and only all-`dig` queues are reordered — bridge/clear/
mound chains keep strict FIFO because their order MEANS something (AI breach
lanes chain landings; mounds are sorted shore-first). The load-bearing change
underneath: **a wall/gate section under construction is not solid** —
`Bld.rebuildBlock` skips it, so builders (and everyone else) walk through the
gap until the day it finishes; `Bld.finish` then invalidates `_block` and
steps anyone standing on the tile off it, ties broken toward home. Without
this, a placed line across a choke sealed its own far sections the moment it
was laid, and NO order could build it. Seal-PLANNING still treats sites as
solid (intent counts, or two half-built gaps would approve each other's
closing stone): `AI.townOut` and `Terraform.digWouldSeal` (via
`Path.reachFrom(spots, wallSitesSolid)`) both refuse based on what the line
will be, not what it is today.

**Nothing is worked in the BLACK** (`tests/sapper-fees.mjs`): the map's
outermost ring is its hard border — off-map void, impassable, unbuildable,
unfishable — and that rule had been spelled out BY HAND in five places
(`Path.passable`, `Bld.tileFree`, `Bld.dockSiteOk`, `Units.fishableTile`,
`MapGen.shoal`). The sapper's four tools were not among them, so a trench or a
mound could be queued out in the void: marks drawn on the black, for work no
hand could ever reach. **`MapGen.onBoard` is now the single declaration** and
every one of those callers asks it. The trap it closes: `MapGen.inB` is only
"inside the array" and INCLUDES the rim, so `inB` is never the right question
for "may this tile be used". The drag ghost is what actually lays a mark
(`UI.updateTerraGhost` → `Units.canTerraform` → the four predicates), so the
test measures it end to end — order refused, ghost marks nothing, queue holds
only the real tile — and pins that row 1 is still real, workable ground.

**Sapper fees** (`tests/sapper-fees.mjs`): every terraform job bills PER TILE
from `CFG.TERRAFORM` (`digCost`/`bridgeCost`/`clearCost`/`moundCost`), dearer
with the tier that unlocks it (T1 dig 10 food → T3 mound 35 stone + 10 wood),
and **no fee contains gold** — a gold-poor tribe (the rival included) must
still field its engineers. The fee is checked before the work lands and paid
only when it does (units.js terraform completion): a failed job charges
nothing, a broke tribe skips the tile with a toast — never debt, never free
work. Bridges bill `bridgeCost` and nothing else — `CFG.BRIDGE.levels` prices
are upgrades only. The rival pays from `S.ai.res` (same code path). The drag
ghost (`UI.updateTerraGhost`) spends a running budget like the wall ghost, so
a half-affordable line queues half the line; single taps refuse up front with
the price in the toast; the panel tools show the per-tile fee.

**Army groups** (`tests/army-groups.mjs`): two features in one contract.
**Dense ranks** — `Units.formationMove` packs TWO units of the same kind onto
a tile (kinds never mixed on a tile; melee front, ranged behind unchanged),
so a war party lands as a block half the old footprint. **Saved armies** —
the group panel's Save banks the selection to the lowest free banner of
three (`UI.saveArmy` → `S.armies`, slot → unit ids, in every save file;
`loadJSON` backfills `{}`); Remove frees a number without renumbering the
rest, and the NEXT save fills the gap; a banner whose last soldier falls
vanishes on its own (`UI.tickArmies`, ~1s heartbeat from `UI.init`).
**THE BANNERS RIDE THE TOP BAR** (operator, build 154: "move the Army 1, 2,
and 3 icons to the left hand side of the second row… This keeps our game UI /
screen as clean as possible"): `#armyBar` rides the top bar's second row,
where it stood on the map under the minimap — since build 218 in its MIDDLE
(`#hudMid`, with the cards' timers after it), between the day at the row's
left and the map, the cards and the menu at its right, centred, so a banner
coming or going moves neither (**THE ROW STANDS STILL**). Each banner is a plate of
the row's own kind (`.iconbtn`, 44px tall as drawn) wearing the drawn picture
of what the army MOSTLY is (build 214, `UI.armyKind` / `UI.armyIcon`,
`assets/ui/hud/army-{foot,bow,horse,ship}.png`: a fleet a ship, else the most
of its riders — the stable's own line —, its bows — never an engine — or
everyone else on foot, a tie going to the foot) and its NUMBER (`.armyN`, on
a gold boss), which the old 21x28 pixel banner told by fanning one, two or
three helmets; its name says "Army N" or "Fleet N". Empty, the strip takes no
room (`:empty`). Tapping one selects the army. (The build 154 vector helmet
and ship, `UI.ARMY_SVG`, went with the drawn pictures.)
**The camera only moves when the army is nowhere to be seen** — `R.onScreen`
tests each member's sprite box against the visible band, discounting what the
HUD covers (`topReserve` / `bottomReserve`), so one soldier half off the edge
still counts and the view is left alone; yanking it to re-centre on soldiers
the player is already looking at loses their place for nothing.
**The LAST OF AN ARMY can still strike its banner** (same test): a party
ground down to one soldier keeps its number, but a one-member group renders as
the UNIT panel (`renderPanel` collapses it) — which had no army button on it at
all, so tapping the banner gave a panel with no way to free the number. The
unit panel now carries Remove when that soldier IS the whole of a saved army
(`UI.armyOfUnit`, carried in `panelSig` so it appears and vanishes in place) —
and pointedly NOT for one member of a larger one, where disbanding the lot from
one man's panel would be a surprise.
**A banner whose roster mostly FLOATS flies a SHIP** (`UI.armyIsNaval` — most,
not all, so a scout tagging along with a fleet doesn't turn it back into an
army): `UI.ARMY_SVG.ship`, on the helmet's own 48x48 box — a striped square
sail on its yard, a long hull with shields along the gunwale, and water under
the keel. One banner per soldier — saving units into a
new army pulls them out of any old one.
**THE PANEL SHOWS ONLY WHAT CAN ACT** (same test, section 8 — from a playtest
where a war party's six buttons plus the open map covered two thirds of the
board): a button whose only possible answer is "nothing to do" is clutter,
not control. `UI.unitBusy` is the ONE predicate (task, path, any target,
doctrine, assault, queued sapper jobs — Defend deliberately NOT in it, Stand
Down is that stance's own control): the group's Halt and the single unit's
Stop render only while it answers yes, and both CLEAR everything it counts
(doctrine included — a Stop that left `u.strat` set would keep rendering a
button that does nothing). Same rule everywhere else something could only
refuse: Unload renders only with someone aboard (the hull's capacity rides
its stat line, "Carries 5", there with the unit tips put away), Group nearby/fleet only with somebody in reach to band
with (`UI.groupmatesNear`, the handler's own domain filter). Hiding is NOT a
silent failure under the tap contract's rule 4 — absence of an impossible
order is the panel telling the truth — and every one of these moves without
a tap, so every one lives in `panelSig` (busy/siegeable/aboard bits on the
group sig, busy/groupmates on the unit sig) and appears/vanishes through the
ordinary refresh. Greyed-not-hidden stays the rule where the disabled state
TEACHES (sapper tools name the camp tier that unlocks them; train buttons
show the price you can't yet pay).
**And the bottom-bar toggle tells the truth** (same test): `syncBottomToggle`
is the label's ONE writer (`setMenuCollapsed` defers to it — it used to write
its own, and the two disagreed), and since build 214 it writes the bar's
state too (`#bottombar[data-bm]`, **THE HUD IS BIG, DRAWN AND ONE MENU**):
closed states NAME what tapping brings back (the BUILD button / "▴ Panel")
and the open states say what tapping does (the build panel's ✕, named "Close
the build menu"; a selection's "▾ Hide" — the bare ▾ read as decoration).
`panelMinMode` is now simply
"is anything selected": the old villager exemption relabeled the tab
"🔨 Build" over a panel it would actually restore — a label that lied.

**Army strategies** (`tests/army-strategies.mjs`): three assault doctrines on
the group panel (`u.strat`, toggled by the `gstrat` buttons; tap the lit one
to stand it down; Halt and Defend clear it). **The doctrines live behind ONE
⚔ Tactics expander** (`UI.tacticsOpen`, transient — reset on every fresh
selection, never in a save), CLOSED by default: they were the war party
panel's biggest block and its rarest-used (the playtest complaint that
started **The panel shows only what can act**, below). A doctrine in force
is never invisible — the closed label wears it, lit ("⚔ Tactics: Siege") —
and arming one folds the expander again. **Siege renders only for a party
that could lay one**: the gate is `Units.siegeArtillery`, factored out of
`siegeOrder`'s own artillery pick so the button and the order can never
disagree — bows keep it when there are no engines (they stand in as the
battery), and only a pure-melee or all-horse party loses it.
**Strike** — ABSOLUTE focus: the
whole army hits the one chosen object; the tBld fight-back/mending-hand
switches are off, `Units.damage` retaliation is off, `acquire()` skips them,
and when the target falls they hold their ground and wait (assault autonomy
off — `u.assault` false on strike orders). **Chaos** (`Combat.chaosSeek`) —
attack anything within `CHAOS_R`, in order: civilians → soldiers → economy →
military halls → towers → walls → the rest. **Siege**
(`Units.siegeOrder` / `Combat.siegeGuard`) — the army splits by role: engines
(bows stand in when there are none) bombard the tapped building; the foot
line posts BETWEEN guns and target and stands its ground (`u.siegePost`);
bows/horses post behind the line; guards engage only what comes within
`SIEGE_PROTECT` of their post and walk back after (the siege leash in
`Combat.update`, plus `Units.resolveAfterFight` from the death-cleanup
sites). THE RIVAL fights under the same flags: `AI._assaultStance` at
campaign launch (engines → siege; WARHORN/MUDLARK → strike; else chaos —
which is the raid brain's normal behavior), strike columns skip every
opportunistic detour in `aiRaidSeek`, siege escorts hold beside the column's
guns, and the stance stands down when the raid ends.

**Build stages** (`tests/build-stages.mjs`): a work site moves through THREE
looks at exact 1/3 intervals of its build time (`Bld.stageOf`) — and the
looks are now DERIVED, not hand-drawn per key. The hand-made PNGs replace
finished buildings faster than authored stage art could ever follow them, so
render.js generates each site's stages from the footprint, the target TIER's
materials and the TARGET SPRITE itself (`R.padOf` / `siteOf` / `frameOf` /
`partialOf`, the big block above `_burnCache`):

  stage 0  THE CLEARED SITE — trodden earth in the CHOCOLATE of the shipped
           yard art (`R.SITE_EARTH`, sampled from the sapper/siege PNGs —
           never tan), corner stakes and a taut cord, Neolithic tools (wood
           spade, antler pick, woven basket) and the tier's deliveries:
           poles at tier 1, fieldstones at 2, drystone slabs at 3. The
           patch is the building's own PLAN (`R.padShape`: round for the
           STAGE_ROUND kinds, squared and as wide as the art for the rest —
           never one blob), ragged-edged, and only PARTLY cleared: tongues
           of the live grass still grow through erased holes in the decal
  stage 1  THE FRAMING — a lashed post-and-beam skeleton traced from the
           target sprite's own opaque silhouette (`R._artBox`): drystone
           piers at tier 3, a fieldstone footing at 2; roofed kinds sketch
           a ridge and rafters, worker plots and the FIRE_AT ground yards
           frame flat (`R.stageRoof`). The ROUND kinds (`R.STAGE_ROUND` —
           the L1 roundhouses; roundness cannot be read off a bbox, so it
           is the one per-key fact the derivation carries) frame as a ring
           of posts with cone rafters — a square frame under a conical hut
           watched a square building turn round overnight
  stage 2  THE PARTIAL BUILD — the target sprite with its top erased above
           the wall line, pale fresh-cut ends along the break, post stubs.
           A FLAT kind (anything stageRoof frames flat) has no wall line:
           it keeps much more of itself (cut at 0.28, not 0.45), draws pale
           ends only on BRIGHT material and never the stub row — pale ends
           over a pit mouth read as teeth

No sawn lumber, no scaffolding towers, no metal — the tools on site are the
tools this world has. Derivation is LAZY and cached per target sprite
(WeakMap, the `_burnCache` pattern) because PNG art decodes late; the
canvases carry the base's `_cfArt` so a PNG's stages land exactly where its
finished art will (the `darkOf`/`ruinOf` rule). Pixel reads try/catch down
to honest margins — a file:// PNG taints its canvas, so the file:// tests
measure the generators on synthetic sprites only. **Stages 1–2 derive from
the TARGET level** (`R.bldSprite(b, tgt)`): during an upgrade `b.level` is
still the OLD level — deriving from it would run the sequence backwards.
**Bespoke `misc/<key>Build1..3` art still WINS the route** — that is the
extension point — but only the TOWER carries any today; the other thirteen
bespoke sets (house/lodge/barracks/stable/range/trade/siege/sapper/warcamp/
farm/quarry/lumber/mine, ~850 lines of sprites.js) are RETIRED. The DOCK
keeps its four-facing jetty stages (`Sprites.dockBuildFace`), the WONDER its
shared masons' stages (tests/wonder.mjs), and wall/gate their DRAWN stage
atlases (tests/fort-states.mjs — the translucent oriented ghost is only the
fallback for a state with no art). The ui.js panel icon asks `R.stageIcon(b)`, which takes the
SAME routing (wonder and dock checked BEFORE the bespoke branch — the wonder
has a `wonderBuild1` but no `wonderBuild3`, so the bespoke branch would hand
back undefined); a wall/gate site's icon derives from the straight-run
preview, never the auto-tiled mask. `tests/gold-mine.mjs`'s
`andItRaisesItsOwnWay` now pins the mine's DERIVED raising.
**THE STATIONS ARE RAISED OUT OF THEIR OWN FINISHED ART** (W2, same test —
audit STG-01/03/04/08/12, and the operator's ruling on the first cut, which
painted upgrade work into the old three-quarter station art: "start with the
finished product… our standard style of front facing, high angle down,
squared up… feed that into PixelLab with every request, showing that
building at the three stages of construction", with the house and Town
Center sets as the model). Two steps per slot. **The finished art comes
first, in the house camera**: the lumber camp and the quarry were
three-quarter yards, so all six levels were redrawn square to the front
(`create_image_pro`, the tc-l3 camera, the same station's level 1 as the
style master for 2 and 3, the old art as content only) at 128px native, 2×NN;
the mine and the lodge were already front-facing and keep their art.
**Then every stage is an EDIT OF THAT FINISHED IMAGE** (`edit_image_pro_flash`
with the finished PNG as the source, every request): footings — the posts or
the ground plan exactly where they stand finished, one stack of the
material beside them; the frame — bare rafters lashed with rope, a ladder;
the envelope — one slope covered, the rest still rafters. The house
language, the same footprint throughout, materials only accumulating. The
quarry is cut rather than raised (staked rock → upper face cut → the last
step), the tent wrapped (poles → half hides → laced), the mine's portal
framed. **One frame per slot** (`install5`): each set is re-canvassed, never
resampled, to ONE frame fitted on its finished art (content ~86% wide, the
houses' 9% gap under the feet) and every stage takes the same frame — which
is what lets `R.blitStage` land the stages on the finished rect, so nothing
moves or jumps on the frame the building completes. The farm is laid out
rather than built (**A FIELD IN THE LAND**, build 255): its plot staked out
with pegs and a cord, its ridges raised one by one, then sown — and at its
upper levels the crop comes up green and turns gold.
**A stage on the same canvas as its finished PNG draws through the finished
rect** (`R.blitStage` → `artRect`); any other canvas keeps the footprint
square its older set was fitted under, and both resample through blitBld's
smoothing, so a downscaled stage no longer shimmers. The site's progress bar
hangs just BELOW the footprint — across its foot it covered the piles. The
share table lost `farm-l2` and `lodge-l3`; the contract reads the disk for
every stage file of the stations, both farm levels and the military yards,
and their canvases.
**AND THE MILITARY YARDS WENT THE SAME WAY** (W2 group 2): the barracks,
range, stable, siege workshop and sappers' camp were top-down fenced squares
whose stage sets drifted between shapes (a pen that finished as a hall), so
all fifteen levels were redrawn in the house camera — each kind's level 1
first, then its level 2 and 3 with that level 1 as the style master — and
every stage edited from its own finished art, then fitted by `install5`.
Every level is a ROOFED building now, so their `R.FIRE_AT` entries are roof
anchors measured off each frame's silhouette (only the sappers' pit and the
farm still burn low, pinned in tests/burn-down.mjs), and `STAGE_SHARE` is
EMPTY — the range no longer borrows the barracks yard (that operator ask went
with the yards), nor the L2 shaft the L1's.
**AND THE TRADING POST AND THE WAR CAMP** (W2 group 3): the same two steps;
the trading post grows tent → timber lodge → stone hall with a chimney, and
the hearth smoke follows the art (`R.SMOKE_AT.trade` is per level — only L3
smokes — and the war camp's anchor is its yard fire). The DOCK keeps its
procedural four-facing stages: one PNG would override all four shore
orientations.
**AND THE HOUSES' UPPER STOREYS** (build 163 — operator: the level-2 house's
middle stage was "just a flat icon of the front of a building… It should look
like a 3D building under construction and coming together"): the level-2 and
level-3 house stages were older trimmed sets stretched into the footprint
square, and three of the six were flat elevations (a timber gable with no
depth, a stone plan seen straight down). All six are now edits of the
FINISHED house on its own 256 canvas, in the house camera — the stone footing
laid on the finished plan with its posts (a cord, a log stack, a mallet), the
whole frame and bare rafters standing, then the walls up and one roof slope
thatched with a ladder on the other — so `R.blitStage` lands each on the
finished rect and the house grows in place. Shipped as lossless palette PNGs
(256 colours or fewer, about 60% under the RGBA files). The level-1
roundhouse set keeps its fitted canvases.

**A FIELD IN THE LAND** (build 255, tests/build-stages.mjs, building-fire.mjs,
ruins.mjs, footing.mjs, villager-tiers.mjs — operator: "Farms seem too square,
and they sit like a square sticker, versus being part of the land. They don't
have any perspective angles, and they're just a tad boring. Level 3 also has a
house on it… Re-evaluate the look, historical analogies, what looks good with
a villager on it and what looks real like it's part of the land. Don't forget
construction and destruction sprites"). The three farms are redrawn in the
house camera (PixelLab, the shipped house as the style image), each a ROUNDED
PLOT with a ragged earth rim and a fringe of grass growing into the meadow,
never a square, its ridges running across it on the diagonal: level 1 the
first cultivation ridges of a cleared plot (lazy beds, as on Neolithic
Britain's and Ireland's fields) with sprouts, a wattle hurdle at the back, the
stump left from the clearing, the stones picked off it, a basket and a stone
hoe; level 2 barley on ridge and furrow behind a brushwood hedge, a clay pot
and an ard; level 3 ripe wheat behind a drystone wall (the Céide Fields'),
stooks on a reaped strip, a scarecrow, a sickle and a harvest basket — and NO
HOUSE (the house is a house's, and the homestead bond already puts one beside
a field). Each is on a 256 canvas with its ground in the lower part (shifted
30 px down so the plot's foot lies on the footprint's foot), its three raising
stages edits of the finished field on the same canvas (staked with pegs and a
cord, ridges raised, then sown; the crop greening at the upper levels), so
`R.blitStage` lands them in place. **A FIELD CASTS NO SHADOW**: the footing
gives a farm `none` (its cast slab was half the sticker). **ITS HAND WORKS IT
FROM ITS SIDE** (`Units.FARM_HAND`, below). **IT BURNS AS A FIELD**: its fire
strips (`assets/fire/farm-l{n}-{catch,blaze,gutted}.png`) are animated from
edits of the new fields, and only the flame, the embers and the smoke rising
into the open sky move — a sprout, the scarecrow and the ash were masked back
to the still, frame by frame — drawn at one footprint (`R.FIRE_ART.farm`'s
`f` = `n` = 256: the canvas's headroom holds the flames). **IT LEAVES A BURNT
FIELD** (`Ruins` class `field`, below), and the build menu wears the new field
(`assets/ui/build/farm.png`, `MENU_ART_V` 2). Masters in
`assets/masters/farm/`.

**The Watchtower has BESPOKE stage art** (same test): the first building with
its own three-sprite raising — `misc/towerBuild1/2/3` at DOUBLE resolution
(128px on a 64-cell fine grid, vs the finished tower's 32-grid), drawn from
real medieval practice: the staked plot with its foundation trench and first
plinth course; the shaft in a putlog scaffold (beams socketed into the wall)
under a rope windlass; the crown works — half-planked lookout platform,
railing, gin-pole hoist. render.js routes `b.key === 'tower'` to these for
ALL three stages (no generic look, no scaffold overlay; ui.js panel icon
follows). Tower upgrade art DIVERGES on purpose — that's what the separate
labels are for: `towerUp2/3` climb in coursed masonry with dressed quoins
(the stone tiers an upgrade builds toward) while `towerBuild2/3` climb in
wattle-and-daub matching the level-1 tower; `towerUp1` aliases `towerBuild1`.
**That set is now the STAND-IN**: the Watchtower's own PNG stages
(`assets/buildings/tower-l{n}-b{1,2,3}.png`, see **THE FORT GOING UP AND
COMING DOWN** below) outrank it whenever they have landed (`R.ownStage`,
asked by the work-site branch and `R.stageIcon` alike), and draw through the
finished art's rect via `blitStage` — the bespoke branch only runs while the
PNGs are missing.

**THE FORT GOING UP AND COMING DOWN** (`tests/fort-states.mjs`, operator:
"upgrade wall construction and destruction images… submit the image being
edited, plus the before and after images… no isometric"). Every wall, gate
and tower is RAISED in three drawn stages and BATTERED in two drawn damage
states, and each is the finished piece's own picture in progress or in ruin
— PixelLab edits OF the finished art, the image being edited sent with a
context sheet (BEFORE on the left, AFTER on the right, and for a corner or
a north-south piece the straight run at the same state below it to match),
squared up and seen from high above (ART_PLAN, "THE FORT GOING UP AND
COMING DOWN"). The files are the SAME STRIPS as the finished pieces:
`assets/fort/wall-l{n}-{b1,b2,b3,d1,d2}.png` (sixteen masks, composed
through the finished atlas's own pipeline with its texture windows pinned
to the finished pieces' seams, so a stage or a scar sits on exactly the
stone it becomes), `gate-l{n}-{…}.png` ([face, flank, door]),
`tower-l{n}-{d1,d2}.png` (the wall tower's body — it has no stages, since a
tower is RAISED as a Watchtower and only bonds once it stands), and
`assets/buildings/tower-l{n}-{b1,b2,b3,d1,d2}.png` for the Watchtower on
its finished canvas. Three rules: **a wall or gate site draws its stage at
FULL alpha** (`R.fortStateArt`; the 55% ghost is the no-art fallback);
**burn phase 1 wears the battered art and phase 2 the broken one**
(`R.dmgArt`, read only through `R.wornSprite`, which the building pass AND
`occludeByForts` both ask — two copies of the darkOf/ruinOf ladder had
already drifted apart once), for a wall, a gate either way round, a bonded
wall tower and a free-standing Watchtower, with darkOf/ruinOf standing in
wherever a state has no art; and **a battered gatehouse hangs a battered
door**: the damaged face's passage is cut by the FINISHED door's own
outline (frame 2 is what was door there), so an open gate still shows the
ground through it and `drawGateDoor` swings or slides the broken door
exactly as it did the whole one. A stage gatehouse carries no door (frame 2
is empty — `drawGateDoor` never runs on a site). A broken Watchtower
topples broken (`startCollapse` snapshots `dmgArt(b, 2)`). Phase 0 (the
first third lost) still shows the intact piece under small fires — the
ruined look waits for `CFG.RUIN_AT` exactly as before. Building damage art
is probed only for the kinds in `Assets.DMG_IDS` (the tower today);
adding a kind is one entry and its `{id}-l{lv}-d{1,2}.png` files.

**A living world** (`tests/wild-life.mjs`): four things that make the map look
inhabited, plus the panel line that makes a unit's work legible.
**Predator and prey** — `Combat.hostileUnits` lets a wolf or bear hunt deer
and wild cattle: the ONLY case where two same-owner (`'W'`) units are
hostile, and deliberately ONE-WAY, since prey never fights back. In
`Combat.acquire` a wolf takes people first and, with none in reach, ranges
`aggro × 2.5` after game — so a pack is seen working the treeline long before
it threatens a village. **The herd bolts together** (`Units.grazeIdle`):
grazers keep company and PANIC SPREADS — the
animal that actually sees the threat spooks every herd-mate within `HERD_R`, so
the group scatters as one. Beasts and armed strangers frighten them;
villagers don't, or a herd would never settle near a town.
**Two kinds are two herds** (same test): company, the centre and the lead are
all measured over the animal's OWN species, and a step target inside another
kind's standing room (`Units.HERD_APART`, 4) is refused — so a deer band and a
cattle band feeding the same field keep a respectful gap instead of milling as
one mixed blob (a reported screenshot). It only steers the STEP, never
teleports, so a crossing or a panic still overlaps briefly — and when two
bands ARE interleaved (a collision, or an old save) the animal whose every
bearing is refused steps straight away from the nearest foreigner instead of
freezing in the tangle. Panic deliberately still crosses kinds — a bolting
herd startles the neighbours too. `Units.seedGameNear` deals ONE kind per
band for the same reason. **And the meat is tiered by the beast**
(`CFG.MEAT`: bear 100 > cow 50 > boar 40 > deer 30 > wolf 20, `MEAT_DROP`
only a fallback for unknown kinds — the whole table raised ~3.5× because at
the old cuts a hunt barely beat a day of foraging, so nobody hunted and the
killing grounds a lodge needs were never made): the payout in `Units.damage`
and both panel hints read the table, the bear's old hard-coded ×3 lives in
its own entry, and the rival's hunters eat by the same table.
**And the wild keeps to the PERIPHERY** (`Units.TOWN_SHY` 6 /
`Units.townBldNear`, same test): herds used to graze in the village high
street, which read as tame cattle and pinned the killing grounds — and so
the Hunter's Lodge — to the town's doorstep. A grazer IN COMPANY refuses a
step target within `TOWN_SHY` of any standing town building (P or A — a
barbarian camp is wild country and repels nothing), exactly the way
`HERD_APART` refuses another kind's ground, and a herd standing ON town
ground steps straight away from the nearest building (the interleaved-herds
escape) until it is back on the periphery. A LONE animal is deliberately
exempt — one deer drifting down the lane is the map living, a herd camped on
the well is not — and a panic still runs wherever it runs. Idle predators
take the same standoff in `wildIdle` (a wander never AIMS at town ground),
but a hunt still goes wherever the prey is. Note the lodge itself has NO
range gate from the hall — it is `freePlace` on any killing ground anywhere
(tests/worked-ground.mjs) — so where the game dies is the whole geography of
the lodge, and this rule is what moves that geography out of town.
**THE HOME GROUND IS THIN ON GAME** (`CFG.WILD_HOME`, `Units.homeThinned`;
operator, 2026-11-02: herds near the towns were a nuisance and food too
easy): within `r` (16) of either hall a wild spawn spot is kept for 3 tiles
in 10 (a tile hash, never `G.rand()`), and each seat's starting band is 30%
of `START_RESOURCE.game` (never under 1). The wild country is untouched.
**And the kill LEAVES ITS MARK** (same test): every wild death drops a corpse
on the spot (`S.corpses`: `{x,y,kind,day}`, in every save, `loadJSON`
backfills, capped at 80) — a carcass with meat still on it for
`CFG.CORPSE_DAYS.meat` (10) days, then a bleached skeleton until `.bone`
(50), weathered away by `G.dayTick`. This is the STANDING VISUAL CUE for
where a Hunter's Lodge may rise (`G.huntedAt` ground) — without it the
killing grounds live only in the player's memory. Both looks are CUT FROM
THE BEAST'S OWN SPRITE (`R.corpseOf`, cached per kind+phase — the
deathSheet convention, so any future beast gets remains for free): the
carcass is the idle frame FLIPPED on its back, legs up (a quarter-turn
rotation reads as a nose-down totem, not a death), dulled, over a modest
pool with two open patches — plainly dead, never gory; the skeleton is the
same shape as a faint pale shade under a drawn spine, rib-cage and skull.
Drawn in the ground-decal layer on EXPLORED memory (a landmark you found is
a landmark you remember — that is the feature), at the same `TL×TL` box a
living unit draws through. `Bld.place` clears remains under a new footprint
— raising the lodge over the bones is the point.
**THE CARCASS IN THREE LOOKS, DRAWN** (W12, `Assets.carcass` /
`R.carcassStage` / `R.drawCarcass`, pinned by §2b⁵ of tests/wild-life.mjs):
the cut-from-the-cast corpse read as bland, because it was cut from the OLD
procedural animal while every beast on the map now wears its PixelLab art.
Each species ships `assets/units/carcass-{kind}.png`: three square frames at
the walk's own density (64px, the bear 96px into its 48 box) — FRESH, PICKED
(torn open, ribs showing) and BONES (the stag keeps its antlers, the boar its
tusks) — made from the shipped walk's own frame by Pro Flash edits, each look
edited from the fresh one so the three share one silhouette and one footprint
(ART_PLAN, "THE CARCASSES"). The stage is age (`CORPSE_DAYS.picked` 4 /
`.meat` 10) or appetite, whichever comes first (`c.eaten` ≥ 0.5 picked, ≥ 1
bones). Drawn in the kind's box on the feet a living unit stands on
(`frameTop`), mirrored by the spot, over a HARD-pixel contact shadow cut from
the frame's own opaque extent and, on meat, a small dark stain. A 404 keeps
the procedural `corpseOf` carcass, which the older checks still pin.
**AND THE WOLVES COME TO EAT** (`Units.wolfFeed`, `CFG.FEED`, same test): an
idle wolf within `r` (7) of a carcass with meat on it — any beast's but a
wolf's — walks to its own place round it (`crowd` 3 at a time, `slotR` (0.85) out, the north place pulled in to `northY` (0.3) of that — a wolf above the kill faces DOWN onto it, and at the side spacing its muzzle hung a body short of the meat (operator, W12 gate) — each on a tile of its own, in
id order, so a pack eats in a RING and never in a stack) and eats for `eatS`
(10s) in its `eat` pose, facing the kill (`unitPose` → 'eat', sheetFrames
turns it to the carcass), taking `bite` (0.34) of the carcass per meal — a full pack of three strips a
kill to the bones in one sitting, a lone wolf takes three meals; then it
wanders off sated for `rest` (45s). It is wildIdle's branch, reached only by a
wolf with no mark, so a hunt or a fight always comes first. What the pack ate
rides on the corpse in the save (`c.eaten`); the wolf's own feeding state is
plain unit fields and harmless in a save.
**And the herd BREATHES** (same test): real cattle and deer draw in close, fan
out over the feed and gather again — they never converge on a point and never
string out into a line. So every step is measured from the HERD'S CENTRE (never
the animal's own feet, which lets the lead animal walk away from its band and
off the map): each grazer keeps its own slowly-drifting BEARING and steps to a
radius swinging between `HERD_TIGHT` and `HERD_LOOSE` on one clock shared by
every animal on the map (`Units.herdClock`, advanced in `Units.update` so it
ticks under a test harness that drives units directly, not off `S.day`). The
oldest animal in company leads: it takes the leading edge `HERD_DRIFT` past the
ring and the centre is dragged after it — that, and only that, is what walks a
herd across a field. Company reaches further than panic does (`HERD_R * 1.8`)
because the ring's own width would otherwise drop the far side of the herd out
of its own band, and a separated animal walks back (`HERD_JOIN`) instead of
roaming for good. Grazers arrive as a BAND — `Units.spawnHerd` puts down 3–5
head at once and `CFG.PASSIVE_MAX` is the map's whole standing stock — because
a herd of one has nothing to breathe with.
**A cornered bolt tries BOTH quarters** (`grazeIdle`'s flee list, same test):
the bearings come in mirrored pairs (`0, ±0.9, ±1.8, ±2.4`). The list used to
end on `+1.8` alone, so when that one try's random jitter landed in the trees
the whole fright was dropped and the animal stood still for its attacker —
about one cornering in 40, which surfaced as a flaking contract before it
was ever a report. `aCorneredBoltTurnsAlongTheWall` runs sixteen corners at
different clock phases and needs every one to bolt (the old list: 15/16).
**Four frames is the floor** (same test): every beast pose — `idle`, `walk`,
`fight` — is a 4+ frame cycle driven by a CONTINUOUS phase in `sprites.js`'s
`beast()` (legs travel through swing and stance, the barrel bobs twice a
stride, the head nods, the tail swishes, grazers put their heads down in the
grass and chew), never a two-still flip. Counts live in `BEAST_POSE` and the
playback rate per kind in `Sprites.animFps`, which `R.unitSprite` reads so a
longer cycle still reads as one stride; both can be raised without touching the
drawing code. **The sky reacts**
(`R.startle`): a fight breaking out (`R.noteFights` spots a unit gaining a
target it didn't have — one scatter per outbreak, not per blow) or a building
coming down throws flocks up and away and sends critters bolting for cover.
`R._fighting` is render-side only, so it never reaches a save. **Banners fly
and hearths smoke**: only the POLES are baked into building sprites — the
cloth is drawn every frame by `R.drawBanners` from `R.BANNER_AT` anchors, in
the tribe's own tunic dye (`Sprites.tunicCol`), so a purple village flies
purple rather than the blue the sprite set is built in; `R.drawHearthSmoke`
breathes a drifting column from homes and halls (`R.SMOKE_AT`). Neither
shows over a work site, and a building already ablaze skips the hearth smoke.
**The cloth is switched OFF for now** (`R.SHOW_BANNERS`, see **The owner pip**
below) — gated at the call site, machinery and contract intact; the smoke is
untouched and still flies.
**The work tick is a GLANCE, not a readout** (`R.workFloat`, `R.WORK_FLOAT_S`):
the white `+wood` over a worker's head exists so you can read the village at
sight without selecting anybody. It used to roll for a float on every gather
step and every production step — about one every 4 seconds per worker, and
worse the faster the game ran — which wrote text over the whole town. Every
`+res` now goes through `R.workFloat`, throttled per UNIT to one tick every
`WORK_FLOAT_S` (20s, jittered off the unit id so a row of woodcutters never
pulses in lockstep): about a fifth of the old rate, so ten workers still write
something every couple of seconds somewhere while no single villager chatters.
REAL time, not game days — the same reasoning as the heal limit, since this is
a rule about what the eye can take. A MISSING entry means "due now", never
"last ticked at time zero", or the first tick of every worker is eaten for the
first 20 seconds of a session. The log is render-side only (`R._workFloatAt`,
cleared in `R.onNewGame`), never on the unit and never in a save.
**THE WORK TICK IS FOG-HONEST** (`Units.seenWork` / `Units.workFloat`,
tests/wild-life.mjs §7 — the five-player playtest saw "+stone" written in the
black): floats are drawn AFTER the fog, so every work tick (gathering, both
fishings, station hands, a rival sapper's spadefuls) asks first — the
player's own hands always tick, anyone else's only on a tile the player can
see, asked BEFORE the throttle, with the jitter's `Math.random` drawn either
way. **AND SO IS A BLOW'S NUMBER** (`Combat.seenHit` / `hitFloat`, §7b — 31
written over unseen ground in 25 s): a hit or "Miss!" floats only where the
player sees the struck thing, or where the player's own are in the fight.
**A GATHERER NORTH OF HIS WORK STANDS BEHIND IT** (`R.resBehind` /
`resTopAt` / `occludeByResource`, `R.RES_BEHIND` / `RES_FRONT`;
tests/resource-front.mjs — operator, build 169, with a screenshot of a miner
standing on a stone pile: "they look like they're standing on the tile,
versus behind it… you wouldn't see the villager from the knees down… check
all different resource tiles"). The trees, stones and bushes are baked into
the terrain cache, which draws before every unit, so a gatherer working from
the north edge stood on what he cut. Two halves, both draw time only (the
sim, the taps and the paths untouched). **HE IS DRAWN BEHIND IT**: a
gatherer at work on the tile south of his own (the north side, `workLean`'s
gather branch first) is drawn with his feet `DEPTH` (0.3) of a tile below the
TOP of that tile's art in his columns, read off the cache's alpha (`resTopAt`:
the first row where the art spans 5 of his 11 columns two rows running, so a
scree pebble lifts nobody; a profile per tile kept 1.5 s, since a mined pile
wears down), the step held to [-0.15, +0.45] of a tile; a tile with no art in
his columns keeps the old lean. **THE ART GOES BACK OVER HIS LEGS**: after
each unit, the cache is laid back over him from his knees (`KNEE` 0.34 of a
tile above his feet) down, inside the forest, ore and fertile tiles in a row
SOUTH of the tile he really stands on (a tile beside him or behind him never
covers him), in one clipped draw (a translucent shadow is never doubled),
skipping a burning wood. **THE BAND ABOVE THE TILE IS NEVER A TILE BESIDE
HIM** (`OVER`, build 207): the south tile's art may rise `OVER` (0.4) of a
tile above its own top, so the clip reaches up into the row above it — and
where that row is his own, a resource tile in it is BESIDE him and is left
out of the band: a miner working a pile from the east had the boulder beside
him laid over the head of his pick, in five frames of twelve of his swing,
whenever the tile south-west of him was ore too. A work pose's frame is read
off the unit's own clock (`u.animT`, random from the spawn), so the contract
draws every frame of the beside men's strips in turn, never one at random —
the fault stayed hidden while the test's villagers drew the procedural cast
(the test founds its world under the title's demo flag, and only build 207's
`Units.spawn` asked for the strips). **…AND NEVER THE FLOOR HE STANDS ON**
(`R.floorAt`, `RES_FRONT.FLOOR`, build 216 — operator, with a screenshot of a
woodcutter on picked-bare soil chopping the wood south of it: "a villager
disappears into the farm, instead of standing on top of it"): the band lies in
the tile NORTH of the resource, and the cache there holds that tile's own
picture too — transparent ground almost everywhere on the V4 layer, but spent
soil paints a floor opaque edge to edge (so can an earthwork, burnt ground, a
crater), and laid back over him it buried every unit standing on it to the
waist, a bystander as much as the woodcutter, and `resTopAt` read its first
row as the art's top so the woodcutter was never put behind the wood. A tile
whose rows above the band are at least `FLOOR` (0.75) opaque in the columns in
question is a floor: the band is never laid over it and `resTopAt` starts at
the south tile's own top there. Grass, water and the grass-floored resources
are transparent by construction and never read (a pixel read stalls a phone's
frame); anything else is read off the cache, kept per tile for 1.5 s, and a
cache the page cannot read answers by the painter's floors (spent soil, a
trench, a mound). The contract turns the woodcutter's tile to spent soil and
holds the band at 0 pixels laid, with a control that lays it anyway and must
see it bury him. **THE TALL WOOD IS NOT THIS RULE'S** (build 249): while the
drawn tree catalog stands, a tree is taller than its tile and the wood is
laid over a man by `R.occludeByTrees` (**THE TALL WOOD**), so the band and the
step behind the art pass the forest over — a woodcutter keeps his lean into
the stand; the stones and the forage keep this rule. **ONLY THE V4 LAYER**: there the cache holds the
objects over transparent ground; the classic painters' cache is opaque ground
and would lay a square of grass over him, so under `?terrain=classic` (and on
a page from disk, whose tainted cache cannot be read) nothing is measured and
only the old lean stands.

**THE WALK IS DRIVEN BY DISTANCE** (`R.walkPhase` / `walkStride` /
`WALK_CYCLE_S`, tests/animal-art.mjs §2b — operator ruling on audit VIL-01 /
MIL-04 / ANI-05, which RETIRES the 1.35s villager walk-tempo ruling): a
clock-driven walk played one cadence whatever the body did — a unit held up
in a crowd walked on the spot, the mound's quarter speed marched at full
cadence, and at full pace 80-97% of every step was a skate. The leg phase
now advances by ground covered over the kind's stride (base speed ×
`WALK_CYCLE_S` 0.44s), so cadence follows real speed, a held-up unit stops
stepping, and at the kind's own base speed one cycle lasts 0.44s. No
shipped stride can plant at 2.2 tiles a second, so the residual slide is
accepted at full pace and nowhere else. Hulls keep the clock (no feet; the
sail and oars are their walk); idle, work and fight poses keep theirs.
Render state only (a WeakMap keyed by unit, never in a save — the
`_faceMap` rule); a jump of more than a tile moves the phase nothing.
**AND EACH STRIP SHOWS THE WAY IT IS FILED** (`eachAnimalStripHoldsItsOwnView`,
tests/animal-art.mjs — audit ANI-01): the deer, wolf, boar and cow strips
shipped filed one octant off (file X held the view 45° on from X), so every
one walked crabwise to its heading and a wolf attacking east showed its rump.
The facing math was always right; nothing had checked WHICH VIEW a file
holds. The 56 strips were re-filed by rotation (sw→s, s→se, … w→sw — art
untouched, `CFG.ART_V` bumped) and the pin reads the art itself: the straight
front and rear are the narrow views and the profiles the wide ones, by a
clear margin, on every species (red on the old filing for all four).
**AND THE BEAR NOW HAS ITS PROFILES** (ANI-09, same pin): it shipped with two
duplicate views (s held the sw view, nw the n view) and no true side view at
all, because its PixelLab character's own "east" turn is three-quarter and
every animation drifted back to it. The e/w strips are new art — a Pro Flash
turn of the shipped three-quarter frame to a true profile (a wolf profile as
the camera reference), redrawn crisp at 92% so the longer side-on stride fits
the 96 window, and every pose pinned to START AND END on that frame (v3 /
PixMiniMax end-frame interpolation; unpinned, walk and idle turned back to
three-quarter by frame 4). The rest were re-filed by view (s←se, se←e,
nw←w); measured 0.66/0.88 against the old filing's 0.93/0.90.
**The live work line** (`Units.workReport` → `UI.workLine`, the `#pWork`
element patched in place by `refreshPanel`): what a unit is doing and what it
nets per day, computed from the SAME constants the gather/production code
applies — mode multiplier, origin cards, the station's terrain bonus, the
level-3 hall boost — so an upgraded Lumber Camp visibly pays more. A unit
still walking to its job reports no income, because it isn't earning any.

**Ore is finite** (`tests/ore-finite.mjs`): `CFG.REGROW_TO` is the single
source of truth for what worked-out land turns back into — `STUMPS→FOREST`
and `BARREN→FERTILE`, and NOTHING else. Living things recover at a lean
`REGROW_FRACTION` stock so wood and food can always be ground back; a
quarried seam (`PEBBLES`) never does, which makes STONE the one genuinely
finite resource on the map and leaves the late game leaning on the Trading
Post for it. `G.scheduleRevert` refuses to even put a non-regrowing tile on
the clock (ruins excepted — rubble fading to grass is cleanup, not
regrowth), so legacy saves carrying a pending ore entry simply drop it and
keep the scar. The rule is invisible for 120+ in-game days, so it can only
be caught by the test, never by playing.

**The fishery** (`tests/fishery.mjs`): fish renew on a CLOCK, not by terrain
regrowth — the water never changes, only what swims in it, so they sit
outside `REGROW_TO` entirely. Two rules. **The split** (`CFG.FISH_STOCK`): a
water tile TOUCHING LAND is a shore shoal and carries half the raw stock;
open deep water carries three quarters — so rowing out beats paddling at the
edge. Shallow uses the same "touches a non-water tile" rule the renderer
shades its shallows with (`MapGen.shallowWater`), so the lean water is the
water that LOOKS lean; it is applied at generation (map.js) and again on
every restock. A food-scarce map's ×0.5 on water still applies UNDER this,
so the split is measured on top of that lean — the test accounts for it.
**One boat per tile**: the fish task pins a boat ON its tile while it works,
so two boats sent to the same water sat hull-in-hull — you could not count
your fleet or pick one out to order. `Units.fisherAt` treats a tile as
claimed by the boat working it, one on its way, or any idle hull parked on
it; `canFish(x, y, except)` excludes claimed water (the claimant itself
passes, so re-ordering a boat to its own tile is a no-op); and `assignFish`
SLIDES to the nearest free shoal rather than refusing, so ordering a whole
fleet at one spot fans it out. Unfishable water still fails as before — the
slide is only for the claim. **The return** (`CFG.FISH_RETURN_DAYS`, 120): a tile fished to nothing by
either path (boat or shore line) goes on `S.map.fishBack` (idx → day, in
every save, `loadJSON` backfills) and `G.dayTick` restocks it at
`G.fishStockAt` — its own water's worth, not a flat number. Water a sapper
filled in just drops off the clock.

**Buildings are solid** (`tests/buildings-block.mjs`): a building is ground
you walk AROUND — for every owner. `Bld.solid(key)` is true for everything
except the WORKER PLOTS (`farm`, `lodge`, `lumber`, `quarry`, `mine`), and the
exception is not a taste call: their crews stand ON the plot (the `work` task
walks the villager onto `b.x/b.y` and holds it there), so a solid plot could
never be worked. The rule therefore keys off `needsWorker` — the exception
and its reason are the same fact, and the Hunter's Lodge is in the set for
exactly that mechanical reason (the Gold Mine joined it for free). `Bld.rebuildBlock` marks code **4** across
the WHOLE footprint (the 2×2 hall included) and `Path.passable` refuses it
owner-agnostically: you walk around your own hall, around the rival's, and so
do barbarians and wild animals (which needed no new code — they already move
through `Path.passable`). Consequences that have each already bitten:
`Bld.fortAt` (codes 1–3) is what the wall auto-tiling asks, so a house never
makes a curtain grow a stub toward it; a site is NOT solid while raising
(builders must reach the far side of a line) and `Bld.finish` steps anyone
off the footprint the day it completes, with the units.js ground-truth rescue
as the backstop; **"can I still get home?" checks must target the hall's
DOORSTEP** (`Units.homeSteps`), never its own tile, or they answer no forever
(this silently broke `assignTerraform`'s keep-a-way-home rule); docks never
block hulls (the water domain is decided before buildings); ash blocks
building but never movement. On the rival's side a hut can now cork a town
exactly as stone can, so `AI.plot` takes the wall line's own seal clamps
(behind a cheap pinch prefilter — a tile with 3+ open orthogonal neighbours
can always be walked around), `AI._reachA`/`corkedGround` reckon with every
own solid work rather than only wall/gate, `AI.cutTheCork` may raze a hut
when a hut is the cork (stone strongly preferred), and `AI.foeSoftDoors`
only counts walkable plots — planning a lane through a house would march the
host into a wall.

**Wall/tower materials & the bond** (`tests/wall-tower-bond.mjs`): two rules
about how a castle reads. **Materials** — every level-2 building steps to
"stone below, timber above", and forts now do too: `wallPal(2)` is a stone
curtain carrying a TIMBER WALL-WALK (planks down the middle third of every
arm, stone parapet showing on both flanks — the `timber` flag in
`drawWallMask`), and the level-2 Watchtower is a coursed stone base under a
timber upper storey divided by a corbelled string-course (a `tier === 2`
branch in the tower draw, NOT `bWall`, whose tier-2 dress is a mere two-row
footing). Both land near 50/50; L1 (palisade/wattle) and L3 (dressed stone,
gold crest) are deliberately untouched, and each tier must remain a visible
step. **The FREE-STANDING Watchtower left that rule** (operator ruling on the
fortifications review: "follow the same grass, wood, and stone
progression"): its shipped PNGs (`assets/buildings/tower-l{1,2,3}.png`,
cropped to the drawing and drawn one footprint wide, the mound filling
its 1×1 tile and the shaft rising about 1.3 tiles) are a thatched lookout, a log BLOCKHOUSE and a stone tower on one
shared turf mound. So the contract now pins L2 as TIMBER and reads L3 on its
SHAFT (the mound and stair are earth and wood at every tier), and waits for
the PNGs before measuring. The half-and-half L2 story still holds where a
wall meets a tower: the curtain and the MURAL tower (the procedural drawing a
bonded tower wears) are what `wallAndTowerAgreeAtL2` compares. The tower's
build stages are still the old procedural set.
**THE WALL KIT IS DRAWN NOW** (`assets/fort/`, `Assets.buildFort`, operator
ruling on the fortifications review: walls "high quality… follow the same
grass, wood, and stone progression", and a wall tower must "feel like an
especially strong part of the wall", never the free-standing tower plopped
on the junction): `wall-l{lv}.png` (sixteen frames, one per connection
mask), `tower-l{lv}.png` (the WALL TOWER's body) and `gate-l{lv}.png`
([east-west face, north-south flank, door]) — a turf rampart under a wattle
fence, an oak palisade, a stone curtain, each tower a taller, thicker piece
of that same wall (a wattle-and-post box on a stepped rampart, a log
blockhouse crowned with stakes, a crenellated ashlar tower), each gatehouse
built in it. Every frame is ONE canvas, `Assets.FORT_GEO` (58px tile — the
operator's "walls and gates are too large, shrink by 25%": a tile's worth of
art is drawn into 3/4 of the tile it used to fill — 10px reach either side,
64px of height above it) — and NOTHING IN THE LINE STANDS TALLER THAN
THE FREE-STANDING WATCHTOWER (operator, day 161: "tower in the wall is too
big, everything should be roughly as tall as the stand alone towers"): the
wall towers and the tier-3 gatehouse are TRIMMED, a band of plain middle
courses cut out so the crown drops onto the shaft (scratch `trim.cjs`), to
~1.35-1.4 tiles foot to crown against the lookout's 1.3-1.4; the curtain
stays ~0.85, so a wall tower still reads as the strong point of the line.
**AND THE TOWERS WEAR THE HIGH CAMERA** (operator, day 20/133: "not clear
this is a tower… the towers are viewed directly straight, but should be a
high top down, like the Town Center"; "level 3 towers are also isometric"):
the wall towers were edits of the straight-on curtain, so a trimmed tier-1
tower read as a fence panel and the tier-3 one as a turned box. They are now
edits of the FREE-STANDING Watchtowers themselves (the camera the operator
approved — front-facing, squared up, seen from high above) with the mound,
stairs and door taken off and the walls carried to the ground: a wattle
lookout under a thatch hip roof on a turf rampart, an oak blockhouse under a
gabled plank roof, an ashlar tower whose crenellated top you look DOWN into.
Twenty plain rows were cut from each middle to keep the height.
`assets/fort/tower-l{lv}.png` is the BODY ALONE, cropped to the drawing, and
draws at its own density (`Assets.FORT_TOWER`: 65 px a tile, foot 0.2 tiles
up — the curtain's foot line) through `_fortBody`, never through the
FORT_GEO frame. Because that body is narrower than the corner/T frames'
bastion, `drawTowerBond` cuts each arm from a STRAIGHT run halved at the
crossing (`Assets.FORT_CREST`, the arms' meeting row per tier) instead of
drawing the junction frame — or the bastion peeks out round the tower's
foot. The gatehouses follow: the tier-2 gate towers carry the same plank
roofs, the tier-3 gate towers show their platforms from above (desaturated
toward the curtain's grey — the warm edit failed `gateL3StaysStone`), and
the north-south FLANK block is the new tower body itself, shortened, over
the run (scratch `flankcomp.cjs`) — at the third tier only now: a level-1
or level-2 north-south gate is a gap (**A NORTH-SOUTH GATE IS A GAP**,
below), its flank frame two gateposts. Every edit started from a front-facing source: a fresh
`create_image_pro` tower came back corner-on (3/4) every time, which reads
as a rotated box in a squared wall —
drawn through `blitBld`'s
`_cfArt` anchor like every other PNG — so the curtain overhangs its tile
and a gatehouse's towers stand astride the sections next door. **Three
rules came with the height.** (1) THE CURTAIN DRAWS FIRST IN ITS ROW (the
building sort's `fortRank` tie-break: straight runs, then junctions, then
towers and gates) or a section laid later paints over its neighbour's
flank. (2) THE TOWER IS COMPOSED AT DRAW TIME, never baked: its arms come
from the wall atlas at the CURTAIN's tier (`drawTowerBond`), its body at the
TOWER's own (`R.towerArtFor`), and the curtain leaving south goes back over
its face from part way up (`drawTowerWalk`, clipped to `Assets.FORT_WALK` —
**THE WALK COMES HALF WAY UP A TOWER**, below) — a level-1 tower
in a stone curtain must not grow palisade arms. (3) A WALL STANDS IN FRONT
OF WHOEVER IS BEHIND IT (`R.occludeByForts` → `R.redrawFront`): buildings
all draw before the units, so a villager walking inside a north wall used to
be painted on its battlements; after each unit, everything the building pass
drew in front of him goes back over him, CLIPPED to his own picture — and a
unit standing ON a gate's own tile is inside the passage, so the gatehouse
and the curtain either side are laid over him too until he steps out the far
side (he used to pop in front of the whole gatehouse the moment he entered
its row: the walk-through glitch). A picture only — `R.unitHit` is
untouched. **WHAT STANDS IN FRONT IS PAINTED IN FRONT** (`R.redrawFront`,
`R._bPos`, `_picRect`, `_redrawPic`; tests/wall-lines.mjs — the wall
sandbox, from the operator's "towers going underneath a mountain… walls and
towers… glitch… on top and below each other"): the building pass records
its own order (`R._bPos`, by footprint front edge), and anything drawn LATER
that stands BEHIND a building — a unit north of a wall, a mountain strip
north of a tower whose roof rises into the rock — gets the buildings in
front of it put back: the SUFFIX of the pass's order whose front edge lies
past the occluder's row, clipped to the occluder's rect, in the pass's own
order, so inside the clip the picture is exactly the pass's with the
occluder slotted in at its depth and outside it no pixel moves. The old
redraw put back a hand-picked list (forts two rows south, towers four)
UNCLIPPED and was never closed under overlap, so along a north-south line a
tower came back over the section the pass had laid over its foot and the
curtain and its towers traded places with every step anybody took beside
it (measured: 10-43 thousand stray pixels a walk). Units keep the old scope
here (`fortsOnly`: only the drawn forts stand over a man) — **AND EVERY OTHER
BUILDING SOUTH OF HIM IS LAID BACK OVER HIM** (`R.occludeByHouses`, build 254,
the QA sweep: a villager walking just north of a house, the hall or a barracks
stood on its roof). After the forts, every finished building drawn this frame
whose WHOLE footprint lies south of his row goes back over him inside his box
(the forts' clip), then the forts and the tall wood's crowns the pass had laid in
front of those buildings, in the same box. NEVER THROUGH A SCRATCH MASK: laid
through his own picture (`_layThrough`) it cost a millisecond a man — fifteen
villagers behind a town's houses took a frame from 2.5 to 8 ms (58 at p95), the
box +0.5. Never his own plot, a site or the masons'
works, a fort, or a flat field (`FIRE_AT`'s ground kinds, the farm and the
sappers' pit). Mostly hidden (`TREE_HIDE` of his opaque frame under the
building's own opaque pixels, `_artAlpha`, which reads a PNG through a canvas
now) he comes back as the trees' quiet silhouette;
each mountain strip (`msFlush`) takes EVERY building south of its row,
because a roof rising into the rock was being painted under it. Work sites
are not redrawn (their stage art is partly translucent) and only opaque
layers are laid twice — never smoke, light or flames. **And the building
pass is clipped to the board**, the remembered ghosts too: a wall on the
first row is cut at the edge rather than standing in the black. **AN OPEN GATE IS
SEE-THROUGH** (operator: "make the doors transparent instead of black when
they're open… just open or closed with an animation, keep it simple"): the
passage (`Assets.FORT_DOOR`, per tier) is CUT OUT of the face frame and the
door is the third frame, `Sprites.gateDoor`, laid back over the gap by
`R.drawGateDoor` from ONE eased number (`R._dbA`, 1 = shut) — L1's two
leaves fold back onto their posts, L2's door and L3's portcullis slide up
into the works, clipped to the passage. Open draws nothing at all, so the
ground and anyone walking through show in the arch; the rival's doors are
always drawn shut. It is drawn BEFORE the drawbridge so the deck's chains
stay in front. The level-3 deck is re-cut to the
drawn arch by `Sprites.fitDrawbridge` (`Sprites.DB_DRAWN`, with `pad` rows
above the tile for the high winches) — **redraw a gatehouse and you must
re-measure it** (`R.GATE_PROC` is the procedural gatehouse's door geometry
alone; the drawn kit's flank hardware went with its L1/L2 flank blocks). Every piece 404s quietly to the procedural atlas, mural
tower and gatehouse, which stay as the fallback. The contract reads the
drawn kit: L2 is oak (no turf), L1 is told from it by its living turf,
the gatehouse stands on the curtain's own foot line, the curtain south
of the L3 flank's block IS the wall's frame, pixel for pixel, and on every tier
the face's passage is transparent while the door layer fills it. **The bond** — a tower raised IN a wall line joins it (corners,
T-junctions, mid-run), so the curtain reads unbroken like a real castle's
mural towers; a tower merely BEHIND or IN FRONT of a line must not.
`R.towerLinkMask` decides: link toward a neighbouring wall/gate when the run
continues on the tower's far side, or the tower sits mid-line, or that
neighbour is a lone stub with no run of its own, or — THE ELBOW (a reported
screenshot) — that neighbour is the END of a run coming in perpendicular
(exactly one wall continuing sideways, none straight past): the line
terminates ON the tower, which is its corner post. A tower behind a MID-run
stays unbonded — its neighbour has walls on both sides, never one. It reads
walls and gates ONLY (never other towers), so it can never recurse; `R.wallMaskAt` calls it
to reciprocate, and `R.drawTowerBond` draws the curtain's own mask art UNDER
the tower. Unfinished towers bond to nothing. The bond decides only where stubs are
DRAWN; whether anyone may walk there is `Bld.solid` (**Buildings are solid**,
below), and the two now agree — a bonded tower really does seal the line.
Keep them independent rules: an off-line tower blocks its own tile without
ever drawing a stub.
**A WALL JOINS WALLS, NEVER THE LAND** (`R.wallMaskAt`, tests/wall-lines.mjs):
water and mountain used to count as a connection, so a curtain ending at a
shore or a crag drew an arm reaching into the lake or up under the rock
(the operator's "walls going into the water"). A wall links only to walls,
gates and bonded towers, and the off-board rim is never a neighbour; a line
that meets water or rock simply ENDS there, in the kit's own end cap.
**THE END CAPS ARE WHOLE** (`assets/fort/wall-l1*.png`, `wall-l2*.png`, same
test): every level-1 node frame with no west arm carried a sawn-off stub of
wattle fence (and a slice of rampart) left of its post — a fence cut off in
mid-air at the end of every line — and every one with no north arm ended its
mound's back in a flat saw-cut; the fence stub is gone, the mound's west
flank rounds out and is inked, and its back is rounded at both corners (in
the finished strip, the stages and the damage alike). The level-2 log block
was four pixels narrower than the north-south walkway it caps, so the
walk's right rail stuck out past it at every end and junction; its dark
side face is let out to the walkway's width — and, let out only where the
block was already that wide, its bevelled lower-right corner first came
apart into a broken step with two loose pixels (build 122 let the bevel out
too, from the original art). The LEVEL-3 bastion of every frame with no
north arm wore a six-pixel strip of the walk's shaded right face standing
up beside its head, flat-topped and square-cornered — the level-1 stub
again, read as a dark slab bolted to a round tower; its corner is turned
on a quarter ellipse so the parapet stands clear and the round back rises
into it (behind an east arm the curtain fills what the slab gave up). And
the level-3 FOOTINGS (b1) ran their north lane out of the octagon in those
same frames; the lane is gone and the trench closes over the ring. All of
them were pixel edits of the shipped strips (scratch scripts, kept as
palette PNGs), not new art — each pinned against the pre-fix strips.
**A LINE GOING UP IS ONE LINE** (`R.lineAt`, same test): a wall or gate
still being raised is not solid (the work-order rule), so `Bld.fortAt` —
the block grid — does not see it, and the auto-tiling asked nothing else:
a dragged line drew as a row of lone end caps, stumps and towers until its
last section set, and every finished section beside a site wore an end cap
facing it. `R.wallMaskAt` and `R.gateVerticalAt` count wall and gate SITES
through `R.lineAt`; every RULE (passability, the seal, the deck) still asks
`Bld.fortAt`, and a tower site still bonds to nothing. `gateVerticalAt` is
also what the deck and `gateOutside` read, so a gate in a line whose walls
are still going up faces that line from the start — the answer it gave
once they stood. **A NORTH-SOUTH GATE IS A GAP WITH A ROAD** (`R.gapGate`,
every tier, same test §5 — operator: "gates are confusing, can we make
them look different from towers? Only an issue when it's top down view";
then "I like the road for level 1 and even level 2, but I really really
like the drawbridge on level 3"): seen from the flank a gatehouse WAS a
tower (its north-south self was the wall tower's body over the run), so
down a vertical line a gate read as one more tower. At levels 1 and 2 the
curtain now ENDS either side of it in its own end caps (`wallMaskAt` and
`towerLinkMask` drop the arm toward it), a road crosses east-west through
the gap (`assets/fort/road-l{1,2}.png`, three tiles wide, laid by
`R.drawGateRoads` before any building (the rival's gates, and the player's
with the road builder off — **THE ROAD GOES THROUGH THE GATE**) and running on a tile east and west
only over open ground — never onto water, a wood or a building), the flank
frame of `gate-l{1,2}*.png` is two gateposts at the road's edges (stages:
pits, then posts; battered: charred, then one snapped), and the doors are
drawn LIVE across the road between them (`R.drawGapDoor`, geometry in
`R.GAP_GATE`): shut, the two leaves stand edge-on as a stile of timber
barring the road with its shadow thrown east; opening, each swings OUTWARD
(`Bld.gateOutside`) round its post until it stands face-on along the road's
edge; the south post is laid back over their feet. **Seen edge-on a
portcullis is a line whether up or down**, so a north-south level-2 gate
hangs two iron-strapped doors instead and its lever says "Open/Close the
gates" (`Bld.gateLeaves`, also the log line and a `panelSig` bit). A man
walking through the gap is behind only its south post (`occludeByForts`
— there is no gatehouse to be inside), and a burning gap gate burns on its
posts, never the open road (`R.gapPosts` is that early-tier half — posts,
doors, the man behind the south post, the fire on the posts). **LEVEL 3
KEEPS ITS DRAWBRIDGE**: the curtain ends in its bastions too, but the
flank frame of `gate-l3*.png` is the curtain's own straight run (frame 5
of `wall-l3*.png`, the same state, rows 56..117) carried over the cobbled
road (`road-l3.png`) on an arch, its two dark mouths cut in the walk's
sides once the walls stand (none over the footings or the first courses);
**the walk goes INTO the north bastion half way up** (operator, approving
the mock: "make sure that the gate wall goes into the middle of the towers
versus the base of the wall / tower"): `drawGateWalk` lays the run over the
north wall's end cap from `TOWER_HALF` of its body (`R.BASTION_BODY`,
measured off `wall-l3.png` — redraw the cap and re-measure) by a doorway,
the `_walkOver` a tower takes; the south bastion stands in front of the
walk's end; a tower either side BONDS to the walk the ordinary way; a man
in the passage is under the walk (the gate goes back over him, as the
gatehouse did); and the deck lies along the road and stands beside the arch
raised (`Sprites.DB_DRAWN`'s side values, re-measured for the arch).
Pictures only: the line, the gate's axis, the seal and the block grid all
still ask `Bld.fortAt`. Without the drawn flank (a 404) none of it applies
and the procedural gatehouse stands.
**The curtain through a gate IS the wall** (same test): each tier used to
hand-draw its own version of the band crossing the gate's tile, and they
drifted — the crenellation stopped dead at the gate and started again the far
side, the timber walk stepped a row as it crossed, and every gate wore a visible
seam on both flanks. `drawGate` now STAMPS the real wall sprite for a straight
run (`E|W` under a face, `N|S` under a flank) and builds the gate on top, so the
match is structural: change `drawWallMask` and all six gate drawings follow it
for free. **`Sprites.wallMask` is therefore built BEFORE the building loop** —
`B_DRAW.gate` reads it, and built after it would be `undefined`. No gate drawing
may redraw the band; the test measures the outermost COLUMN of the gate's tile
(the seam itself, where it butts the wall next door) as pixel-identical, and the
flank's northern strip as the wall plus exactly the shadow that reads as the
walk passing behind the block.

**Three gates, three ages** (same test): a gatehouse is the clearest read the
player has on how far the tribe has come, so the tiers are three DIFFERENT
STRUCTURES rather than one castle in three stones. **L1** (`gateFaceT1` /
`gateSideT1`) is a PALISADE GATE — two stout posts driven either side of a gap,
a lintel across them, a braced plank door hung between, rope lashings; no
turrets, no battlements, no portcullis, because nobody in a stockade has any of
those. Its only "iron" is `WD[0]`, the darkest wood, since real iron at this
size reads as masonry. **L2** (`gateFaceT2` / `gateSideT2`) is a STONE ARCHWAY
with a timber door in it — squared piers, a round arch of voussoirs, flat
coping, and the same planked wall-walk down the curtain that the L2 wall
carries (which is also what keeps it half-and-half rather than a slab of
masonry). Still not a castle: nothing rises out of the line, no machicolation,
no crenels. **L3** (`gateFaceT3`) is the original full gatehouse — flanking
turrets, machicolated gallery, portcullis, and the drawbridge, which is L3-only
and therefore untouched by any of this. All three still carry the curtain at
rows 10..21 and stand on the tile's front edge (row 30).
**The flank test measures TRANSPOSITION, not darkness** (same test): the old
check was "the face's passage is dark and the flank's is not", which only held
while every tier had an open archway — the L1 and L2 gateways are CLOSED with a
timber door and have no dark hole at all, so it failed on art that was perfectly
correct. The rule it stood for is measured directly now: the flank must be
nothing like the face turned on its side. L3 keeps a check that its passage
genuinely stands open; L1 and L2 get one that theirs is genuinely timber.

**The gatehouse, and where you are standing** (same test): this game draws
terrain from above but BUILDINGS FACE YOU — a tower is an elevation with a door
at its foot. A fortification obeys the same rule, so a gate has TWO DIFFERENT
DRAWINGS, not one drawing rotated. Across an **east-west** wall you are looking
straight at the castle (`drawGateFace`): the curtain runs the WHOLE WIDTH of
the tile at its own height with its own merlons, two turrets rise OUT of that
line (carrying down past it to the ground, as a mural tower does), and the gate
stretches BETWEEN them — machicolated gallery, round arch, portcullis backlit
from the passage beyond, timber threshold. Drawn the other way round — a
gatehouse block carrying turrets of its own, parked on the line — the turrets
read as standing IN FRONT of the wall instead of being part of it. Along a **north-south**
wall you see the gatehouse's FLANK (`drawGateSide`): the archway faces east and
west, AWAY from you, so there is no door to see — the curtain simply swells to
the width of a tower, crenellated and machicolated like everything else.
Transposing one into the other (which this file did for one commit) draws a
gateway seen from a viewpoint that cannot exist, and reads as a door lying on
its side. Both stand on the SAME ground line as the mural tower — the FRONT EDGE OF THE
TILE (fine row 30). Every fortification faces you, so its foot is the nearest
thing in its tile: stopped short, a tower reads as hovering above the walk that
runs past it, and a gate between two towers floats above its own neighbours; both are
drawn at high res like every other building (only `wall` is left in
`LORES_BLD`, whose 16-mask atlas must tile seamlessly); and the curtain meets
them at fine rows 10..21, exactly where `drawWallMask` puts its arms (5..10 of
16) — change one and you must change the other. At L2 the whole upper works
(crenels, machicolation gallery, hoarding) are TIMBER, which is what keeps the
gatehouse as half-and-half as the curtain it stands in. At L3 each tower flies
a standard in the tribe's dye (`R.BANNER_AT.gate` / `.gateV` — move a pole and
you must move its anchor).
**A vertical run is a wall too** (same test, `drawWallMask`): a
north-south run now carries MERLONS DOWN BOTH FLANKS (and flanking stakes at
L1). Looking along a wall you see its two parapets with the walk between them;
without them a vertical run was a plain strip with no castle in it, and every
tower and gatehouse standing in that line read as a building from a different
game.
**A tower has two selves** (same test): a tower with a wall built onto it is
not a building standing next to a wall — it is a THICKER, TALLER PIECE OF THE
WALL, same stone, no outline of its own, no door in its foot, the wall-walk
running into its flanks. That is what the free-standing Watchtower sprite can
never be: its outline, its drop shadow and its doorway are exactly what read as
"a separate building parked on the line". So a tower has a second drawing
(`drawTowerMural` → `Sprites.towerMural`), and `R.bldSprite` hands it back
whenever `R.towerLinkMask` says the tower is bonded into a line — mid-run,
corner or T alike. Alone in open ground it stays the Watchtower, because a lone
scout tower should still read as a building; a work SITE keeps the ordinary
sprite too, since what is being raised is the building, not the bond. It wears
`gateDress` like the curtain and the gatehouse (L1 timber, L2 stone under
timber upper works, L3 dressed stone, gold crest, beacon lit), is narrower than
the gatehouse (16 fine cells against 20) so the gate stays the biggest thing on
the wall, wider than the curtain (12) so it still reads as a tower, and stands
on the same ground line as both — the tile's front edge, so it is planted on
the ground rather than perched on the curtain that passes it.
**Where the walk meets it** (`R.drawTowerWalk` / `drawGateWalk` /
`_walkOver`, `R.TOWER_HALF`): a curtain running SOUTH out of a mural tower
must join its face at WALK HEIGHT, partway up the shaft. The tower's body is
drawn over the bond stub, so the southern arm only reappeared below the
tower's foot — and a wall leaving at the foot reads as bolted onto the
bottom of the tower (the operator: "towers sitting on top of walls… Walls
have to come half way up a tower"). **THE WALK COMES HALF WAY UP A TOWER**:
the curtain's own straight run (N|S, world-anchored like every section, so
it meets the section below seamlessly) is drawn AGAIN over the drawn body
from `TOWER_HALF` (0.64) of the body's height down, clipped to the walk's
columns (`Assets.FORT_WALK`), going in by a DOORWAY in the tier's own
material (`R.WALK_DOOR`: wattle and post, oak, a stepped stone arch) with a
hard sill line where the walk meets the face — at half height with no door
it read as a plank laid across the tower. The walk carried over a level-3
north-south gate's road goes into the bastion north of it the same way
(`drawGateWalk`, `R.BASTION_BODY`; see **A NORTH-SOUTH GATE IS A GAP WITH A
ROAD**). With no drawn
body the procedural stand-in keeps `R.TOWER_WALK`. North is the opposite case (it passes behind — see the seam), and
east/west already leave at the right height because the wall band crosses the
tower's middle.
**The seam** (`R.drawTowerBond`): a tower is an elevation, the curtain north of
it is drawn flat from above; butted together with nothing between, the wall
reads as running ONTO the tower's roof ("the top tower is sitting on top of the
wall"). A shadow line where the walk meets the tower's back reads instead as
the wall passing BEHIND it. Only the NORTH link needs it — a wall to the south
is nearer and is drawn over the tower anyway, since the building list is sorted
by footprint bottom edge.
**Which way a gate faces** (`R.gateVerticalAt`, same test): the way its LINE
runs — and the line is made of TOWERS as well as walls. The old wall-only test
read a tower/gate/tower gatehouse as neither axis and drew its east-west self
inside a north-south curtain: the "I tore down a wall, built a second gate,
and it never went back" bug. Bonded towers now count and the axes are SCORED
rather than compared as booleans, so one wall to the east cannot outvote two
towers north and south. Terrain deliberately does NOT vote: a curtain running
east-west to a lake shore has water north and south of its gate, and counting
it would face the gate exactly the wrong way.
**The owner pip** (`R.draw`): every building wears a 4px owner tag at its
top-left — but a fortification's tile is bare ground there (the curtain runs
down the MIDDLE), so the pip floated out on the grass beside the wall like a
UI glitch, one per section the whole length of the line. Walls and gates share
one faction-less atlas, so it cannot simply be dropped either — it is their
only owner cue. It now marks only the RIVAL's stonework, and sits ON it:
nobody else builds walls, so an unmarked curtain is yours by elimination, and
your own castle reads clean.
**…and the top-left pip is OFF for now** (`R.SHOW_OWNER_PIP`, with
`R.SHOW_BANNERS` beside it — pinned by `theTopLeftChromeIsOffForNow` in
tests/wild-life.mjs): against the new building art the 4px tag and the waving
cloth crowded every silhouette and read as UI stuck onto the scene. Both are
gated at their CALL SITES in the building loop, never deleted — `drawBanners`,
`BANNER_AT`'s measured anchors, the tunic-dye lookup and their contract checks
all still stand, so flipping a flag restores the feature exactly. The rival's
FORT pip is exempt and still drawn: it is the only way to tell whose stonework
you are looking at, and it never appears on your own. Turning either flag back
on means flipping its expectation in the same commit.

**Burning buildings & ash** (`tests/burn-down.mjs`): a damaged building shows
how far gone it is (`Bld.burnPhase`, keyed to hp — so the fire burns
until a villager's REPAIR puts it out, the persistent "needs mending"
signal): first third lost = SMALL fires on the roof and at the foot (sprite
untouched); badly hurt = BIG fires and the sprite scorched darker
(`R.darkOf`); the last `CFG.RUIN_AT` (0.9) of the hp bar = a
partially-DESTROYED look (`R.ruinOf` — crown
bitten out adaptively until the silhouette measurably shrinks, remains
charred, rafter stubs + embers) with the fires guttering small again.
**The ruined look waits deliberately late**: it is the LAST thing a building
shows before it falls, so it belongs to the final tenth, not the final third
— held at a third, a building spent most of a long fight already looking
ruined and the moment it actually came down read as nothing happening.
`CFG.RUIN_AT` is the single source of truth; never hard-code the fraction. The
flames are `misc/flameSmall/0..3` and `misc/flameBig/0..3` (four-frame
animated fire, opaque flame on transparent ground) drawn via
`Assets.drawSprite` in `R.drawBurn`.
**WHERE a building burns is now a TABLE** (`R.FIRE_AT`, same test): the
hand-made art gave every building a real roof, doorway and yard, so the fire
anchors to THEM — per key, per level via the same `[{lv,…}]` resolver the
smoke anchors use (`R.smokeAnchor`), in ART-RECT space (identical to the
tile box for square art, honest under a sidecar's offsets — `R.fireRect`).
Roofed entries carry `big`/`behind` flags: catching (ph0) lights the first
two front spots small; the blaze (ph1) puts `flameBig` on the big spots —
the `behind` ones drawn BEFORE the sprite (`R.drawBurnBack`, called just
above `blitBld` in the building loop) so the fire licks up from behind the
ridge — and small licks at the doorway and foot, WHICH MEANS PH1 IS NO
LONGER BIG-ONLY (the test's ladder check was relaxed to match); guttering
(ph2) falls back to small fires at the door/foot spots. The BLAZE stays
phase 1's alone: ph0/ph2 never draw `flameBig`. **GROUND-LEVEL kinds burn
low** (`ground: 1` entries — the farm and the sapper's pit; the military
yards were redrawn as roofed buildings in W2 and blaze at every level):
nothing stands tall enough to blaze, so
`R.drawGroundBurn` spreads smoldering scorch patches, winking embers and
small low flames instead — never `flameBig` at any phase — and at ph2 they
keep `darkOf` instead of `ruinOf`, because biting a "roofline" out of a
flat field just punches green holes in it. A key with no entry (and EVERY
work site / upgrade — what burns on a site is the piled materials) keeps
the classic three-fraction look. Every burning building now also breathes a
real smoke column above its roofline (`R.drawBurnSmoke` — darker and denser
than the hearth's, thickest at ph1). **A TOWER IS THE EXCEPTION** — stone
has almost nothing in it to burn, so `R.drawTowerCrumble` takes over for
`b.key === 'tower'`: SMALL fires only at every phase (never the big roof
blaze), and the real signal is masonry spalling off the shaft's EDGES and
falling clear of it (a grey stone dropping down a grey wall is invisible —
and real spalling sheds away from the face anyway), alternating sides, each
chip on its own falling cycle seeded from the building id so it is stable
per tower rather than jittering every frame, with dust where it tears loose
and where it lands, and a rubble heap at the foot that grows each third.
The sprite phases underneath (scorched → part-destroyed) are unchanged.
Work sites burn by the same rule —
but a site is fragile BY DESIGN (it starts at `Bld.siteStartHp`, the single
source of truth shared with `place()`), so burn on a site is measured
against what it was GIVEN, never against finished hp: an untouched
construction site must NEVER show fire.
Variants cache per base canvas in a WeakMap, so building levels, the rival's
red set and wall/gate auto-tile masks all get scorched/ruined selves for
free — but beware `destination-out` with a translucent fillStyle: it only
thins alpha, it does not erase (the eraser must be full-alpha `#000`). A
DESTROYED building leaves an ASH PILE (`S.ashes`: `{x,y,sz,key,lv,day}`,
in every save, `loadJSON` backfills) rendered by `R.ashOf` — generated from
the building's own sprite silhouette (column mass → heap profile), so each
building's ash is unique. Ash blocks BUILDING on the footprint (`Bld.tileFree`
/ `canPlace` → "Ashes still smoulder here") but never movement, for
`CFG.ASH_DAYS` (5), then cools away in `G.dayTick`. Walls/gates are exempt —
a breached line must stay instantly mendable (`AI.mendWallLine` and player
repairs depend on it) — and a broken dock washes into open water as before.
**And a TOWER TOPPLES when it dies** (same test): burning is the long signal,
the COLLAPSE is the payoff for the minute of work it took to chew through a
stone shaft. `R.COLLAPSE` is a registry keyed by building key — putting a key
in it is the WHOLE extension point, and only `tower` is in it today (walls,
gates and every other building come down exactly as they always did). Frames
are CUT FROM THE BUILDING'S OWN SPRITE by `R.collapseSheet` — the block above
the break line sweeps ~90° about it and slides down so it finishes lying ON
the ground, the stump crumbles after it, masonry flies clear, dust rolls out
along the ground and hangs over the rubble — so every level, the rival's red
set and the mural tower's bonded self all collapse for free, cached per base
canvas in a WeakMap. A kind that wants HAND-DRAWN art instead just labels it
`misc/<key>Fall1..N` (`R.collapseArt`), the same convention as the build
stages; both are drawn over `R.COLLAPSE_PAD`'s roomier-than-the-tile canvas,
the single source of truth for that geometry. `R.startCollapse` fires from
`Bld.damage`'s destroy branch — BEFORE `removeToRuin`, because the animation
snapshots the building's sprite and a mural tower's sprite depends on wall
neighbours that are still standing — and NOT from `demolish`, which is a
teardown, not a kill. **Nor from a WORK SITE** (`b.construction > 0`): the
frames are cut from the building's own sprite and a site's sprite is the
FINISHED tower, so knocking down a half-raised shaft played its life story
backwards in one second — staked plot, scaffold, a whole finished tower, then
the whole thing falling over. A site just stops being a site and leaves its
rubble like every other unfinished building; an UPGRADING tower is a standing
tower in scaffolding and still comes down. The live one-shots sit on `R.collapses` and never in
`S` (same rule as `R._fighting`); the ash pile the tower leaves is held off
screen while its topple plays (`R.collapseAt`), or the ending is given away a
second early. **The GROUND is held back for the same reason**
(`R.startCollapse` snapshots the footprint out of the terrain cache,
`R.drawCollapseGround` stamps it straight after the terrain layer each frame):
`Bld.removeToRuin` lays rubble the instant the building dies and bakes it into
the cache, so the brown scar appeared UNDER a tower that was still standing.
The rubble is real in STATE throughout — only the picture waits — which is why
`startCollapse` must keep running BEFORE `removeToRuin`, and why the snapshot
rides on the one-shot rather than in `S`. Drawn after the units, so the dust rolls over whoever knocked it
down. Two traps this cost: `TL` is a per-function local everywhere in
render.js (a method that forgets `const TL = CFG.TILE` throws every frame),
and `Sprites` is a script-level `const`, so `window.Sprites` is undefined —
reference it directly.
**And EVERY fall now throws DUST** (`R.startDestructPoof`, same test): the
placement poof reused at the other end of a building's life — a destroyed
sprite drops off the map in a frame, and the dust is what sells the weight.
One full-size burst under the footprint (`poofSheet` already scales with it
and already biases wide and low), then a 0.65-scale residual 250ms behind.
`startPlacePoof` grew `delay`/`scale` opts for this: delay is a NEGATIVE `t`
that `drawPlacePoofs` advances through and skips while below zero, frame
index clamped ≥ 0 so a stray negative can never index `frames[-1]`. A kind
registered in `R.COLLAPSE` (the tower) holds its dust for the LANDING —
`cfg.ms * 0.84`, the beat the block hits the ground — because dust on the
killing blow gives the ending away (the held-ash reasoning again); a tower
SITE has nothing to topple and poofs at once. Fired from `Bld.damage`'s
destroy branch beside `startCollapse` — NEVER from `demolish` (a teardown,
not a kill), never for the dock (a broken quay washes into open water) —
and FOG-GATED at the trigger: dust nobody can see is a cloud drawn for
nobody. The pile is capped (16 + the pushing one), so razing a town block
stays a scene, not a whiteout; measured at a locked 60fps through 12
simultaneous destructions. `tests/placement.mjs`'s `confirmThrowsTheDust`
still sees exactly one un-delayed poof after a ✓. The dust is PIXEL dust:
each `poofSheet` frame is drawn at half resolution with alpha quantized to
three steps, then blitted up nearest-neighbour — smooth alpha-graded
balloons were the one element on screen in a different rendering language
from the hard-edged art. And the `T.RUIN` ground it lands on is mottled
burnt soil with CLUSTERED rubble, ash drifts and charred beams in three
variants (sprites.js): the old whole-tile dither resolved into one
continuous checker across a 2×2 footprint and read as the universal
missing-texture pattern at the exact moment the player is guaranteed to be
looking.

**THE HALL ON FIRE** (`R.HALL_FIRE` / `hallFireArt` / `hallFirePic` /
`drawHallSmoke` / `startHallFall` / `drawHallFallSky` / `groundHeld`,
`Assets.wantHallFire`, the held curtain in `G.end`; tests/hall-fire.mjs —
operator, build 164: "We have charred ruins and fire, but it looks really
basic… There should be fire inside the building, coming from the building,
part of the building, not just fire sprites placed on top of a darkened
building… this is the culmination of the game… It should look really high
quality either way"). A building burns from the INSIDE OUT: the doorway and
the windows glow, flames roll out of the openings with soot above them, then
the roof burns through and the frame or the stone shell stands over an
inferno until it caves in under a burst of sparks, a dark column of smoke
lit from below leaning downwind with embers in it. So the hall's fire IS
ITS OWN ART: `assets/fire/tc-l{lv}-{catch,blaze,gutted,fall,ruin}.png`,
strips of square 256px frames — PixelLab edits of each level's finished
hall at three quarters on a 256 canvas (`assets/masters/tc/`: `-m75` the
hall, `-catch`/`-blaze`/`-gutted` the stills), each loop animated from its
still with the hall held still outside its own fire (a scratch script), the
fall sixteen frames, the ruin a loop. **THE PHASE PICKS THE STATE**
(`Bld.burnPhase` 0/1/2 → catch/blaze/gutted; −1 the plain hall), and **IT
LANDS ON THE FINISHED PICTURE**: a frame draws at `scale` 4/3, so the
three-quarter hall falls exactly on the finished PNG's rect and the headroom
holds the flames (pinned at every level). **ONE PICTURE**: a frame is copied
into one scratch canvas per hall when it changes, and `wornSprite` hands
that to every caller (the building pass, `_redrawPic`, a card's overlay);
`wornSprite(b, true)` is the plain hall, the footing's yard. **NO FLAME
SPRITE OVER IT**: `drawBurnBack` and `drawBurn` stand down for a hall in its
own fire; with the strips missing (a 404, `on` false) the scorched sprite
and its flames stand in. **LAZY**: asked the first time a hall of that level
is hurt and drawn — never at boot, never by the title's demo — at high
priority, kept as decoded images drawn by source rect (frame canvases would
pin the megabytes iOS purges). **THE SMOKE AND THE SPARKS ARE THE SCREEN'S**:
soft billows (`R._smokeTex`, a texture of soft lumps per tone, smoothed,
source-over — the shared 32px puff blown up read as square blocks beside the
hall's fine-grained fire) and plain device-pixel embers cooling white → gold
→ red (`R.fxDot` lays each through two non-separable passes, and fifty of
them took the frame from 0.6 ms to 14 in the headless profile), on their own
stream (`R._hrnd`, never the page's Math.random), on the page's clock,
clipped to the board with the building pass. **IT FALLS IN ITS OWN PLACE**
(`startCollapse` → `startHallFall`, before `removeToRuin`): a collapse entry
carrying a pseudo-building (`_fall`) drawn IN THE BUILDING PASS where the
hall stood — the fall's frames at `fallFps`, then the ruin loop — so a unit
in front walks over it and the ash and the remains wait (`collapseAt`); the
dust is one small burst at its foot on the cave-in (`boomS` 0.62 s, with a
shake, the impact and the birds), since the full burst hid the roof going.
**THE GROUND WAITS** (`_groundHold`): every repaint its death asks for —
`updateTile`, the sliced queue (the wild verge growing back), TerrainX's
held edit (`R.groundHeld`) — waits until the fall is down and
`_releaseGround` paints it; without it a pale V4 scar spread under a hall
still standing in its flames, and the cache's ruin showed through the caved
roof. **THE DUSK COVERS THE WHOLE OPEN MAP** (`R.openBand`, build 173 — operator, with a screenshot: the defeat's dusk stopped a panel's height above a folded build menu): the band every act's dark is fitted to is MEASURED off `#topbar` and `#bottombar` as they stand, never `bottomReserve` (the OPEN menu's height, learned once); a hidden bar falls back to the reserves. It reads the bars' bounding rects, never `offsetHeight`, which rounds to a whole CSS pixel: the cinema cut's bars ask it too (`armyFx.frame`), since build 214's 168.75px build panel left the lower bar half a device pixel short (tests/deck-army.mjs `theHeldBeatIsACinemaCut`). **THE CURTAIN WAITS FOR IT**: a fall the player SEES (`R.hallFall`) is
the run's last beat — the camera settles it a little above the middle, the
edges darken, "YOUR HALL HAS FALLEN" or "THE RIVAL'S HALL HAS FALLEN" goes up
under it (`R.actTitle`'s `y`), and `G.end` holds the end screen `holdMs`
(3.8 s). The run is over at once — S.over, its score, the row, the crash net
— only the screen waits, and it is the end screen in place AT the ending
that is shown (a contract that stands it down is never shown it later). A
hidden page is shown its ending at once (the hide handler calls
`G._fallEnd`), a new world none; an unseen fall or a missing fall strip
holds nothing. The world is still (S.over stops the sim): the fight stands
and watches the hall go.

**EVERY BUILDING BURNS IN ITS OWN ART** (`R.FIRE_ART` / `BFIRE` / `fireDef` /
`fireArt` / `firePic` / `drawFireSmoke` / `startFireFall` / `fireTick`,
`Assets.wantFireArt` / `fireStrip`, `Ruins.PIN`; tests/building-fire.mjs —
operator, build 165, after the hall: "Yes please. With the most effort put
into the most common buildings"). The hall's way (**THE HALL ON FIRE**) for
the whole town: thirteen kinds at every level they have (house, farm,
lumber camp, quarry, mine, barracks, range, lodge, stable, siege workshop,
sappers' camp, trading post, war camp — 37 pictures) burn from the inside
out in their OWN art, one state per burn phase (catch, blaze, gutted:
`Bld.burnPhase` 0/1/2). Each state is an 8-frame loop,
`assets/fire/{key}-l{lv}-{catch,blaze,gutted}.png` (square frames side by
side), animated by PixelLab from an edit of that kind's finished art at its
own density (the stills and the frame-sized masters in
`assets/masters/fire/`), the building HELD STILL outside its fire (a frame
is its still outside the fire zone, so the walls never flash and the outline
never shimmers), white flashes taken back and stray specks below the foot
cleared. Frame 0 of every loop IS its still. **THE TABLE IS THE
REGISTRATION**: `w × h` is the finished picture the fire was made from (a
PNG redrawn under the same name stands the fire down to the old scorched
look until its fire is made again), `f` the strip's frame, `n` the
building's width IN the frame, so the frame draws at `f / n` footprints and
the building in it lands on its finished picture (`ox` the half pixel the
master's centring rounded); `sm` is where each state's smoke rises. **ONE
PICTURE**: a frame is copied into one scratch canvas per building
(`R._hallScr`, the hall's), `wornSprite` hands it to every caller, and no
flame sprite is laid over a building in its own fire (`drawBurnBack` /
`drawBurn` stand down for it; with a strip missing the old look stands in).
**LAZY**: a kind and level's strips are asked the first time one is HURT
and drawn (`fireArt`, high priority, kept as decoded images) — never at
boot, never by the title's demo, never by a whole town; the building pass
culls to the camera, so a hurt building nobody looks at asks for nothing.
Each building runs its loop at `BFIRE.fps` offset by its id. **THE SMOKE AND
THE EMBERS** (`drawFireSmoke`): the hall's, scaled to the footprint — thin
from the first catch, a dark column over the blaze, a tall one over the
gutted shell — on `R._hrnd`, never an RNG; every fire together stays under
`BFIRE.puffMax` (240) puffs and `emberMax` (200) embers (`fireTick` counts
them once a frame and lets go of a building nobody has drawn for a few
seconds), so a burning town is a scene, not a whiteout; drawn in the
building pass, so clipped to the board. **A HOUSE FALLS ONTO ITS OWN RUIN**
(`startFireFall`, from `startCollapse` before `removeToRuin`; house only,
`fall: true`): a collapse entry carrying a pseudo-building drawn in the
building pass where the house stood, the fall's frames at `fallFps`, then
its smoke thinning for `smoulderS`; at most `BFIRE.falls` at once (past that
a house goes as every building used to, and without its fall strip too).
The fall's last frame IS the ruin the ruins pass then draws: `Ruins.PIN`
pins a house's remains by level (the burnt roundhouse, the charred timber
frame, the fallen stone house) and never mirrors them, the footing stands
down for the fall, and the ash and the remains wait for it (`collapseAt`
honours `until`). **THE OLD HEARTH PUFFS STAND DOWN FOR A FIRE** (the
square chimney puffs at the foot of `R.draw`, a separate system from
`drawHearthSmoke`): a building on fire (`burnPhase` ≥ 0) breathes its fire's
smoke and none of them, and they are clipped to the board — unclipped, a
house on the first row puffed into the black. A picture only: no S write,
no RNG, nothing in a save.

**THE RUINS A BUILDING LEAVES** (`js/ruins.js`, `R.ruinScorch`; tests/ruins.mjs —
operator, build 155: "the destroyed tile square is also still low pixel
count and bland… different destruction tile types for different buildings…
a wall or tower, maybe it's a more visual rubble pile, although still
walkable"). The ground is still `T.RUIN` — walkable, on the rubble clock
back to grass, every rule unchanged — but it no longer paints the old
blocky brown square: the tile paints the living ground under a ragged
scorch (`R.ruinScorch`, one-pixel cells, translucent, thinning toward any
side that opens onto un-ruined ground, charcoal and ash flecks; inside the
terrain cache, box-exact, no RNG), and **the building's own remains lie on
it as art**: `assets/ruins/ruin-{class}-{n}.png`, PixelLab edits of the
shipped buildings (the burnt roundhouse, the timber house's charred frame,
the fallen stone house, a Town Center's and a range's shell, a barracks'
and a trading post's wreck) and heaps made in their style (masonry rubble,
charred palisade stakes). `Ruins.classOf` picks the kind: a palisade
(walls, gates, towers at level 1) leaves **stakes**, stone forts a
**rubble** heap, a 1x1 building a burnt **timber** frame or at level 3 a
**stonehouse** or rubble, a 2x2 a **yard** wreck or at a great level a
**hall** shell, a barbarian camp its compound spread over the yard, and a farm its own
level's burnt **field** (black stubble on the same ridges, its hedge or wall
charred, on the finished field's own canvas — pinned per level, like the
house's, never mirrored; it used to leave a burnt hut). Drawn
bottom-centre on the footprint and scaled to its width (the building art's
rule), mirrored by a position hash, after the corpses and before the ash
heap (which stands down where a drawn ruin stands — `Ruins.covers`) and
every building, on explored memory, held off while a tower is still
toppling (`R.collapseAt`). **A PICTURE, NEVER A RULE**: a record
`{x, y, sz, c, v, m, day}` in `S.ruins` (every save; `loadJSON` backfills
`[]`), noted only where `Bld.removeToRuin` really laid rubble (a site called
off leaves clean ground and no ruin), read by the draw alone, pruned by the
day tick once no footprint tile is still rubble or a building stands on it.
No RNG is drawn. A missing PNG draws nothing — the scorch alone stands.

**Boats on moats + Scuttle** (`tests/boats-moat-scuttle.mjs`): a MOAT is open
water to a HULL — the water-domain branch of `Path.passable` accepts it like
lake water, friend and foe alike (the tradeoff of digging one). It still
blocks land, bridges still carry land over it, ranged fire still crosses.
And every own hull carries a two-tap Scuttle (demolish's confirm pattern,
sharing `UI.confirmDemolish` — unit and building ids never collide): the ship
sinks, NOTHING is refunded, its place in the population is freed
(`Units.despawn` → `popUsed` drops). A transport with soldiers aboard refuses
to scuttle — unload first, never send the crew down with the ship.

**Banishment** (`tests/banish.mjs`): the VILLAGER's answer to Scuttle, and the
same bargain — late on, a town that has finished building has hands it would
rather have as spears, and the population cap is the only thing in the way.
`Units.banish` downs their tools and walks them to the board's rim
(`edgeTarget` → the outermost USABLE ring, one tile in: the black is off-map
void), where `leaveTheMap` despawns them. NOTHING comes back: no food, no wood,
not even the training cost — the place in the population is the whole of it,
which is what keeps it from being a disguised refund.
**They leave under their own feet**, so the road is real: a barbarian can cut
them down on the way, the place is freed when they LEAVE rather than when the
order is given, and any other order before they reach the rim calls it off. A
villager sealed in with no road out slips away anyway — no way to the edge is
not a reason to keep feeding them. Two taps (`UI.confirmDemolish`, the same
confirm the hulls and demolition use) because it cannot be undone.
**Villagers only for now** — `Units.canBanish` is the single gate, and
soldiers keep their posts.
**EVERY ACT THAT THROWS SOMETHING AWAY IS A SMALL RED BUTTON BESIDE THE ✕**
(`UI.killBtn` / `killPlank`, operator 2026-11-02: "People may want to
demolish, but it won't be often… it's no longer a primary part of the UI"):
Demolish (every building but the hall, and a bridge), Banish and Scuttle are
an icon (🔥 / 👋 / 🌊) in a dark red plate in the panel header, named by its
title, never a button in the actions grid. The first tap arms it, and the
warning comes out as a full-width plank at the head of the actions saying
what is lost and what comes back; the plank or the red button confirms. Both
carry the same `data-act`, so the handlers bind every match
(`querySelectorAll`), and tests/banish.mjs and boats-moat-scuttle.mjs pin the
header placement and the plank. **AT REST IT IS QUIET** (operator, the same
day: "too bright, grabs way too much attention… dial back the colors by
50%"): the plate is the red mixed halfway back to the ordinary button's brown
and the icon wears half its colour (`.pki`); only the ARMED state is red.

**The levy** (`tests/levy.mjs`): the village called to arms — the player's
mirror of the rival's townsfolk militia, and the last-ditch lever for a town
whose army is gone. `S.levy` is ONE BIT (in every save; legacy saves backfill
false) and `Units.isLevied` DERIVES membership — nothing is stamped on a
unit, so a villager trained mid-levy is levied, a save round-trip loses
nothing, and stand-down has nothing to restore. The lever lives on the TC
panel where Train Villager used to sit (Train moved up beside a compact
Upgrade — TC only, every other building keeps the wide button), so the two
emergency calls — the levy and the horn — share a row.
**The stats are the tool in their hands**: `effAtk` answers
`max(atk, CFG.LEVY.atk)` — the lodge-L3 armed village (base+4) still counts
for MORE, never less — and `Units.effDef` adds `CFG.LEVY.def` on top of the
stamped stat, read at the damage formulas (the only places def decides
anything; the UI stat lines read it too, so the panel tells the truth).
**The price is the larder**: a levied hand eats at the MILITARY rate
(`foodUpkeep`) for as long as the mode holds — a stance, not a free upgrade.
**The levy works nothing**: every work order refuses while under arms — the
assign* gates return false, `UI.levyBlocks` toasts the reason at the tap
sites (rule 4), a DRAG onto a resource degrades to the plain walk
(movement-first by design), `nearestIdleVillager` skips levied hands (so
auto-dispatch and staff/sendworker never poach them, and those handlers'
"no idle villager" toast names the levy while it holds), and `offDuty` is
false for a levied hand so Back to work can never pull a fighter off the
line. Raising the levy stamps every working hand's post (`rememberPost`, the
horn's own memory); standing down drops doctrines/marks and hands the whole
workforce to Back to work.
**It holds the town, it does not range**: auto-acquisition (a levy branch in
`Combat.acquire`, beside the rival militia's) is bounded by
`Combat.MILITIA_RANGE` of the hall BOTH ways — the hand and the foe. It asks
`hostileUnits`, the peace-gated funnel, so a levy raised at peace threatens
only the wilds. A struck levied hand stands and fights (the flee branch
gates on `!isLevied`). Explicit orders are the player's business: attack
taps/drags accept levied villagers (`isMilitary || isLevied` at the
building-attack AND bridge-attack gates; unit-attack orders were never
gated), and the perimeter does not apply to them.
**And the CHASE is leashed, not just the acquisition** (from the adversarial
review of the first cut): a villager is neither wild nor military, so the
generic chase leash in `Combat.update` answered **0** and a foe that brushed
the perimeter and withdrew dragged every idle levied hand across the whole
map — measured at 33 tiles from the hall, against the branch's own "never
ranges" promise. The leash line now includes `isLevied` (10 tiles, ordered
attacks exempt — the same terms soldiers chase under) and the levy branch
re-stamps `u.anchor` at acquisition so the pursuit is bounded from the
town side out. **And a SPENT ORDER IS SPENT**: an explicit attack's task
(`'attack'`/`'attackBld'`) outlives its kill — nothing clears it at death
cleanup — and it wedged the hand out of its own acquire branch forever with
a Stop button lit over it. The levy branch clears a spent order on sight
(reaching it with one still set PROVES it is spent — a live mark is skipped
at the top of the scan), and `standDownLevy` clears both types, the path
with them, and the doctrines of villagers riding below deck in a transport.
**The mirror reflects both ways**: `Combat.militiaFoe`'s P case counts a
levied hand like a soldier, so a levy marched on the rival hall raises its
townsfolk militia exactly as a war party would — still through the
peace-gated funnel. Siege is never STAMPED on a levied hand (the gstrat
handler skips them for that one mode): `siegeOrder`'s own member pick
excludes villagers, so the doctrine would light with no code honouring it —
a mixed band's catapults take the siege, the hands hold the line by their
own branch. Save Army banks only real soldiers (a banner outlives the levy).
The idle count/Call idle/convenience-dispatch taps all exclude levied hands
(under arms is not idle labor — and the nothing-selected resource taps toast
the levy instead of failing silently); a rally point that lands on a
resource falls back to the plain walk when the gather is refused; the site
log names the levy when no builder will come; `hornPosts` promises no posts
while the levy holds (a released hand comes out under arms, not sent).
**It bands and fights under doctrine**: `UI.landFighter` (soldier ashore OR
levied hand) is the grouping domain, a band of only levied hands is titled
"🪓 The Levy", and the Tactics expander offers Strike and Chaos — never
Siege, which the existing `siegeArtillery` gate refuses for a band with no
battery. `panelSig` carries `S.levy` on the TC/unit/group signatures, so the
lever's label, the Build button and the tactics all flip without a reselect.

**THE HALL'S EMERGENCY CALLS COME OUT FOR AN EMERGENCY** (`UI.townThreat` /
`UI.noteStruck`, `Bld.tcRadius`, tests/levy.mjs §8 — operator, 2026-10-29:
"the Town Center has so many buttons that it can be confusing"). Raise the
levy and Sound the horn render only while the town is threatened: a foe the
player can SEE (`G.visibleAt` — never one in the fog) within 1.5× the hall's
own ring (`Bld.tcRadius`, the healing ground, which grows with each storey),
asked through the hostility funnel (a truce's rival is no enemy, grazers
never are), OR a blow on anything of the player's (`noteStruck`, from
`Units.damage` and `Combat.hitBuilding`). It HOLDS for `THREAT_HOLD_MS`
(12s, real time) so a wolf pacing the ring's edge cannot blink the buttons
under a thumb; UI-local, never in a save, cleared on a new world. A raised
levy's Stand down and the horn's Back to work never hide. Upgrade stays
whatever its state — its refusal TEACHES. The yard's housekeeping is ONE
SLIM ROW (`.ptools`, every trainer): the queue, then `.pchip` buttons — the
rally, and at the hall the call to the idle — which are NOT `.abtn`, so the
actions grid stays the actions; on a wide window the row rides the actions'
own line when it has room.

**The homestead** (`tests/homestead.mjs`): a house raised BROADSIDE-ON to a
farm bonds the two — the field is worked by the folk who sleep beside it. The
farm gives `CFG.HOMESTEAD.food` (+10%) and the house holds `pop` (+1) more.
Four rules and they are the whole feature. **BROADSIDE ONLY**: the footprints
must share an EDGE (`Bld.broadside`) — a corner touch is two neighbours, not
one household. **ONE TO ONE**: every building is in at most one bond, so
ringing a farm with houses buys nothing after the first. **OLDEST WINS**: ids
rise with placement, so the earliest-standing pair takes the tie — the bonus
goes to the first one built. **DERIVED**: `Bld.homesteadMap` is computed from
the board every time it is asked and deliberately NOT cached — it is a handful
of houses against a handful of farms, and a razed half must drop its bonus on
the frame it falls; a cache would buy nothing measurable and would be one more
thing that can go stale, which is the whole failure this feature is written to
avoid. What rides in the save (`S.homesteads`) is ONLY the memory of which
bonds have already been CELEBRATED, seeded quietly in `newGame`/`loadJSON` so
a town that loads already bonded keeps its bonus without throwing confetti.
Owner-agnostic like the tower's miss chance — the rival's fields feed its town
by the same rule — but the celebration is the player's alone.
**The celebration is EDGE-TRIGGERED, the bonus is not** (`syncHomesteads`,
called from `finish`, `place` and `removeToRuin` — every path by which the set
can change; `place` matters because `opts.instant` never goes through
`finish`, so a start-package or card-placed pair would bond in silence).
`R.startBondSpark` throws ONE burst on the SEAM the pair shares (a burst over
each read as two unrelated circles), `UI.cue('bond')` sounds a rising G-B-E
chime with a double haptic tap, and `G.log` says why. **The ring is made OF
sparks, not drawn as a hoop**: a stroked arc upscaled through the pixelation
step comes out as the one soft-edged thing on a hard-edged screen and
swallows the sparks inside it, and near-white cores over green grass read as a
lighting effect rather than treasure — so every mark is a hard gold pixel in
the game's own `--gold`, with one hot pixel on top and a deep skirt beneath,
lifting only gently so the ring stays a ring.
**Both panels say it, in gold** (`UI.panelSub`), and the bond bit rides in
`panelSig` so the line appears and vanishes without a reselect. The bonded
farm's rate is shown BOOSTED (`+16.5 food/day`, not the base 15) so the buff
is visible in the figure itself, with the gold line saying where it came from.
**`panelSub` IS COMPOSED AS HTML AND HAS TWO WRITERS** — `renderPanel` drops
it into the `.psub` div, and `refreshPanel` patches it in place every tick —
and the second one set `textContent`, so the gold span was escaped and the
player was shown the raw `<span style="color:var(--gold)">` (reported with a
screenshot). Both write it the same way now. The string-level contract check
passed the whole time it was broken: only reading the RENDERED DOM catches
this class of fault, which is what `theGoldReachesTheScreenAsGold` and
`andNoMarkupIsEverShownToThePlayer` do. **And the
reward is hinted BEFORE it is earned** (`UI.placeWouldBond`): a bonus you
discover by accident once in ten games is a bonus nobody plays for, so a valid
ghost that would bond says so on the placement chip — asking the same
`Bld.broadside` rule the bonus does, against a stand-in for the building about
to be placed, so the hint and the reward can never disagree. A partner already
spoken for promises nothing.
**The trap this cost**: `celebrateHomestead` guarded its chime with
`window.UI &&` — and `UI` is a script-level const, so `window.UI` is
**undefined** and the sound silently never played (the `window.G` /
`window.Sprites` trap again). Reference `UI` bare.


**Origin Cards** (`tests/origin-cards.mjs`): the 26-card draft — grown from a
20-card pool of resource piles into STRATEGY OPENERS, ten of which plant a
real building on day one, several AHEAD of their tech gate (the gift is the
DOOR: CFG prices, rates and gates are untouched). Bowyer (an Archery Range +
archers), Delver (a Sappers' Camp — Lv 2 on Calm, bridges from the first
morning), Caravan Master (a Trading Post three hall-tiers early — trade what
the map denies you, at the post's own stingy rates), Warden (a Watchtower +
all towers see farther, read in G.updateVisibility's building mark), Master
of the Hunt (ground bloodied via G.noteHunt, a worked lodge on it, game
driven near), Sea-Reaver (the old Fire Warship at anchor and NO dock behind
her — lose her and the sea is closed until you build one), Timberwright (a
stand felled by hand to STUMPS, then the worked Lumber Camp raised on it —
completing the station trio with Grainkeeper's farm and Stoneheart's quarry).
Hearthbond (was Harvest Lord) DOUBLES the homestead bond, read through
Bld.homesteadMult/homesteadPop so the boon stays as DERIVED as the bond;
Forager's quick feet and Horselord's saddle-born cavalry are STAMPED on the
unit at spawn (Cards.onSpawn — the Ironhand convention, never read per
frame, so they ride in saves for free); the Prospector marks every gold seam
(player: G.reveal; rival: pre-written ai.seen — the chief's memory, which is
what maybeMine reads) and its mines pay through Cards.prodMult.
**`Bld.place` with free+instant validates NOTHING**, so `Cards._prebuild`
carries the whole footprint check itself — the 2×2 gifts (range/camp/post)
would otherwise land inside somebody's house. `needsShore` gates the warship
(open water within 11 of the hall, checked per side in the offer). Legacy
boons (gather/tcGold/farm) keep their engine hooks — an old save's boons
still pay. The card is still the rival's persona (`lean` must name one of
the six `AI.PERSONAS`), and the six classic keys stay forceable for tests.
**The motifs are 64-grid now** (4× the pixel count of the 32-grid set),
shown at 64px so one art cell is one CSS pixel — but they are the FALLBACK:
**real 256px icons ship for all 26 motifs** by filename convention
(`assets/icons/cards/origin-{motif}.png` — the 128px masters doubled by
Scale2x, asked for by the draft, never probed at boot; see **THE TRIAL AND
ORIGIN CARDS** — → the `ui/card/<cardKey>` slot
`drawMotif` prefers; motifs derived from `Cards.DEFS`, never hand-kept;
ART_PLAN.md has the authoring rules and the icon-pipeline contract lives in
`tests/art-pipeline.mjs` §1d). **The outline guard was `window.ART &&` — and
ART is a script-level const**, so window.ART is undefined and the ink-edge
pass had been silently OFF since the day it was written (the window.G trap
again); it runs bare now. Card headlines stay ≤60 chars — longer clips
silently against the card's own bottom edge on a 320px phone, where the
359px media query also drops the flavor line and deals a taller card.

**Telemetry reports the site, and only played worlds** (`tests/telemetry.mjs`):
the dashboard's win-rate columns were carrying sixteen `run_end` rows at day 1
/ 0.0 minutes — nine "wins", seven "losses" — and every one was a CONTRACT
TEST. A page opened from disk used to sign in as a real anonymous player, and
`finished-run-continue.mjs` ends a day-1 world with `G.end(true, 'test
victory')` under a forced `isReady`: one real "win" per sweep run.
`wonder.mjs`'s rival finish (`G.wonderRaised` → `this.end(false, …)`, the one
`G.end` with no cause) is the "loss/unknown". And every test boots at 430px,
so its "session" rows counted as MOBILE play. The `file:` gate in
`Backend.init` (737d8fe) closed the disk door only; three stayed open — a test
served over HTTP (tests/land.mjs runs one), a developer's local server, and
`?dev=1` on the live site. **`Backend.telemetryAllowed`** is the rule now:
https, one of `PROD_HOSTS`, never `?dev=`; `_emit` asks it on the real path
and the MOCK path is exempt (a test that wants to see what would be sent
installs the mock and reads it back). **And `S.played`** — stamped by
`Screens.show('playing')` for a non-demo world, in every save, a pre-stamp
save backfills `true` — gates the run_end log in `G.end`: a world never
entered still ENDS (end screen, finalizeRun) but writes no row. Migration
`0006_analytics_run_filters.sql` gives the dashboard `p_min_seconds`/`p_min_day`
(the "Runs" picker) and a cause-by-day-bucket table; **its signature changes,
so it DROPS the old function first** (an overload makes PostgREST answer 300),
and `analytics.html` sends the new parameters only when the picker is set and
falls back with a note until the migration lands (PostgREST resolves an RPC by
parameter NAMES — an unknown one is a 404, never a default). The old bucket
labels lied by one (`(10,'day 11-25')` held day 10); they say what their
edges do now. **Supabase is unreachable from the sandbox** (403 on CONNECT),
so true post-fix win rates come from reloading the dashboard, never from here.
**Three contracts waited on a fixed timer where they meant a condition**
(hardened in the same commit): `board-post.mjs`'s second "Play again" tap
REPLAYS, and `enterGame` waits behind the prep plaque for the art and the
sliced bake before it shows 'playing' — 400ms was a race; `animal-art.mjs`
and `villager-tiers.mjs` read the SHIPPED strips 900ms after load, while the
boot probes ~1,000 PNGs. All three wait for the thing itself now
(`Screens.current` leaving 'endgame'; `Assets.artReady()`), bounded. On a
loaded CPU (a contract sweep beside a review workflow's Chromiums) the
land.mjs performance bars — "frame stays cheap", the budgeted-repaint
pixel checks — fail as contention, not as regressions: rerun it alone
before believing it.
**AND THE TWO EDIT GATES ARE RELATIVE NOW** (`anOpenGroundEditStaysWithinTenPercent`
/ `aShoreEditStaysWithinTenPercent`, the `EDIT` constants in tests/land.mjs
§18): they were absolute milliseconds calibrated once on the author's
laptop, so every slower machine read them as a regression that was not one
— a sandbox measured grass 1.09 against a 1.01 gate and shore 5.95 against
5.65 with the repaint path untouched, and proved it by reading the same
numbers on a clean checkout. A gate that fails on the hardware instead of
on the diff teaches everyone to ignore it, which is worse than not having
one. Each edit is now divided by a REFERENCE WORKLOAD the test owns and
times on the same page through the same clamped clock (200 sprite blits
into a clipped tile-sized box plus 50,000 rounds of integer hashing, the
identical min-over-9-means-of-49 statistic). It calls nothing in render.js
on purpose: a slow machine moves both numbers and the ratio holds, while a
slow repaint moves only the numerator. The mix is deliberate — blits alone
track canvas recording, hashing alone tracks the JS engine, and a repaint
is both. Measured under CDP CPU throttling as the stand-in for slower
hardware: at 1x/2x/4x the absolutes moved 4.5x (grass 1.10 → 5.01ms, shore
5.98 → 27.63ms) while the ratios held at 0.94/0.94/0.94 and
5.11/5.09/5.20. It still bites — wrapping `R.drawTileAt` with a hash loop
of known cost, a 10% regression passes and a 19% one fails, on both gates,
which is what 10% headroom means. The absolute milliseconds are still
measured and still reported in `_perfGates`, because they are what the
phone actually pays; they are simply no longer what fails the build.
**AND THE LIVING-WATER BUDGET WAS THE SAME FAULT WEARING A THIRD FACE**
(`theLivingWaterFitsItsBudget`, §19): it read 0.22ms at 65fd88e against a
0.4 ceiling and started failing about one run in four. The renderer had
not changed — THE MEASUREMENT HAD. In the same base run the neighbouring
wave check reported **0 rolls over 40 epochs**, which is the tell: the
wave strips had not decoded when the evaluate began, so `drawLivingWater`
was being timed with no waves to draw. Once the boot pass reordered the
asset probe (terrain first, world art settling sooner) the strips are in
by the time §19 runs — 40 rolls of 40 — and the pass pays its real cost,
0.37-0.42ms, with a 0.4 ceiling sitting INSIDE that band. A budget
calibrated against a measurement that was silently missing its art is not
a budget. It is gated on the same kind of reference now (raster-paying,
since `passMs` flushes), which in-suite is also the steadier statistic:
0.336 / 0.337 / 0.345 across three runs where the milliseconds read 0.374
/ 0.377 / 0.394. **The lesson generalises: when a perf gate starts
flaking, check first whether the thing it measures got more honest.**
**AND A REFERENCE MUST BE A TWIN OF THE WORK IT DIVIDES** (the same
three gates, one day later, the first time they met a different host):
the sandbox rebooted onto another CPU and all three ratios came back
red on code that had not changed — proven on three commits with the
same probe (`e2e0491` / `ac9a502` / `a898c88`: grass 1.11 / 1.12 / 1.13
against 1.08, water 0.409 / 0.388 / 0.395 against 0.38, the shore
straddling 5.75). The earlier host's transcript still had the numbers:
it read the reference at 1.16-1.19ms and so did this one, while the
grass edit went 1.09-1.13 → 1.30-1.32ms, the shore 5.92-5.99 → 6.6-6.8
and the water pass 0.395 → 0.45-0.47. The reference had not moved
because it did not CONTAIN what got slower. Counting what a repaint
records (a wrapper on `CanvasRenderingContext2D.prototype`): the grass
edit is 1,222 `fillRect` calls per tile, 82% of them 16px or smaller,
against 2.6 `drawImage` calls and 0.52ms of memory-bound JavaScript;
the shore edit 3,399 fills for 74% of its time; the water pass 315
one-pixel fills and seven rotated crests with 0.014ms of JavaScript.
The edit reference was 0.65ms of ALU hashing plus 0.49ms of sprite
blits; the water reference was blits alone. Stubbing each family on
both hosts, one story fits every pair: small fills about 16% dearer
here, the repaint's JavaScript about 20%, hashing and blits unchanged.
A reference that shares no operation family with its numerator cannot
follow it across hardware, whatever its total happens to be. Both
references are TWINS of their numerators' histograms now (`REF` /
`refUnit`, `WREF` / `refPass` in tests/land.mjs: small and medium fills
with the colour set per call, a few blits, dependent reads through a
4MB table for the memory-bound JavaScript; one-pixel fills, rotated
crests and a polyline for the water), and over four fresh pages the
twin's ratios spread 1.40-1.42 / 7.17-7.35 / 0.379-0.394 where the old
reference's spread 0.90-0.98. It is ONE host's measurement, and the
next host is the real test: if it reads outside the band, re-examine
the twin's COMPOSITION against a fresh histogram before touching the
baseline. Re-baselining alone would only have handed the fault to the
host after this one.
**AND THE WATER GATE READS PAIRS** (`theLivingWaterFitsItsBudget`, the W0
follow-up): the twin still matched the pass, but the ratio of two series'
MINIMUMS let one lucky reference block and one unlucky pass block move the
answer by their whole spread, and in-suite it had crept to 0.43 against a
0.44 gate. Each block's verdict is now the ratio of its own back-to-back
pair, the gate reads the MEDIAN of 24, a failing reading earns one retry on
a fresh page (the edit gates' rule), and the gate is the new statistic's
in-suite worst + 10% (0.444 → 0.49). Sensitivity measured with a wrapper on
the pass: ~11% more work passes at 0.483, ~35% more fails at 0.602 on both
pages.

**THE CLOSED TAB IS AN ENDING** (`G.noteLeaving` / `Backend.logLeaving`,
tests/telemetry.mjs §3–4, migration 0007): 22 of 24 runs used to leave no
run_end at all, because closing a tab fires no ending — so the early funnel
read zero while most players had left somewhere unknown. On `pagehide` AND a
hidden `visibilitychange` (iOS often skips pagehide) a live, entered,
non-demo run sends a PROVISIONAL run_end — outcome `abandoned`, cause
`closed_tab`, `props.provisional`, built by `G.runReport`, the SAME builder
`G.end` uses, so the props can never drift apart. It goes through `_emit`
(fetch keepalive), never `sendBeacon`: a beacon cannot carry the Bearer token
the insert policy (`auth.uid() = user_id`) demands. **One row per run per day
reached** — the event pair collapses to one row, but a hidden tab is not
always a closed one (a phone player checks a message and comes back), so a
later hide on a run that has ADVANCED sends again. Counting stays exactly
once in the DATABASE: 0007's `ends` keeps one ending per run_id — any real
ending beats a closed_tab row (checked against the whole table, so a return
after the date window still supersedes it), and of several closed_tab rows
the latest wins; the run filters apply AFTER that dedupe. **`S.runId` rides in
the save** (stamped in `_enterNow`, handed back to `Backend.runId` by
`loadJSON`) so a CONTINUED run ends under the id it started with and its
earlier closed_tab row is superseded. **A loaded world was not founded**:
`loadJSON` clears `G._freshRun`, which the title's demo world left true —
until build 107 every Continue from the title logged a fresh run_start under
a new id, so a continued game was a second game on the dashboard, its first
sitting read as walked away, and one save's lineage was several runs to the
card grant. **Quitting to the title is a walk-away too**
(`Screens.quitToTitle` → `G.noteLeaving`, the same provisional row a closed
tab sends — the demo world that replaces the run sends nothing); a pre-stamp save is NAMED by its
lineage at load (`Backend.legacyRunId`: seed, mode and size — deterministic,
so every ending of that save is one run; see THE CLOUD IS THE COLLECTION'S
RECORD). Every existing gate still holds (site-only `_emit`, `S.played`,
`Screens._demo`, `S.over`). The dashboard's "Where they leave" tables bucket
every walk-away by day and by minutes, split by difficulty and device,
closed_tab beside struck_banner.

**THE FIRST MINUTE IS VISIBLE** (tests/telemetry.mjs §7, PX-49): additive
props only (integers, booleans, short enums; never an id, typed text or a
click history), `'seconds'` keeping `Math.round(S.playtime)` and
`telemetryAllowed` untouched. The session row names where the page was at
its FIRST hide (`Backend.sessionAt`, `at`: 'title', the menus and trial
cards included; 'prep', off `Screens._entering`; 'draft'; or 'game', a
played world behind any screen) and `entered` (set by `Screens._enterNow`).
It is still one row a page load, so a page hidden at the title and played
later reads 'title': a visit, never a duration. run_start carries `prep_ms`
(wall time from `enterGame` to the world opening, a hidden tab included; 0
EXACTLY when it opened in the press's own task, the `_prepSync` microtask
flag, so a forced layout on a busy phone never reads as a plaque); both
rows carry `form` ('phone' | 'tablet' | 'desktop', from the primary
pointer and the screen's short side, 600: the DEVICE, where `device` is the
window) and `standalone`. Every ending (`G.runReport`, real or closed_tab)
carries, null when unknown, never absent: `first_act_s` (stamped once in
`G.noteAct` BEFORE its once-a-day return, `S.stats.firstActS`; an older save
that already gave orders backfills -1, never the clock at its next order,
and one that gave none learns its first), `wall_s` (BESIDE 'seconds',
never replacing it: the run's seconds with this page's share on the VISIBLE
wall clock, `Screens._vis`; a pause still counts there, so the two bracket
the time played) and `resume_prep_ms` (a Continue's plaque wait, since a
Continue sends no run_start). The opening record is a WeakMap on the world
(`Screens._opened`), set the first time a world reaches `_enterNow` in a page
and never again on a resume from the pause menu, never saved; a world shown
any other way (a test's `Screens.show('playing')`) answers unknown.
`firstActS` is the save's only addition (null in `newGame`, backfilled in
`loadJSON`), and build 127 loads a save that carries it. The old opt-in
lesson's fields (`tutorial`, `tut_src`, `tut_skip_at`) went with it in build
208: no row carries them, and `loadJSON` drops a save's `tut` and
`tutSkipAt` (`noRowCarriesTheOldLessonsFields`,
`andTheOldLessonsStateIsDroppedAtLoad`) — and the rider its scripted scout
was, if the save was made mid-ride (`u.tutScout`, which nothing steers now;
`andItsScriptedScoutRidesOffWithIt`).
**THE TOKEN STAYS CURRENT** (§8, PX-50 part 1): supabase-js renews the token
hourly into a NEW session object, and `Backend.session` kept the old one, so
every fire-and-forget row went out under a dead Bearer (`_rest` refreshes
once on a 401; `_emit` never retries, by design). `Backend._init` follows
`onAuthStateChange`: a session with a token replaces `Backend.session` only
while nobody is signed in or for the SAME player
(`s.user.id === Backend.uid`); a sign-out never blanks it, another player's
is `_signIn`'s and `importIdentity`'s, and `uid` is never written
(`Deck.sync`'s new-uid rule stands). A mock without the door (every other
suite's) registers nothing, and a page from disk never builds a client.
Parts 2–3 (a resent closed_tab/run_start outbox, a reconnect on 'online')
are deferred.

**THE DASHBOARD COUNTS GAMES, NOT ROWS** (`analytics.html`, migration
`0010_dashboard.sql`, `tests/analytics.mjs` — operator, 2026-10-28, on the
past month: "171 games were played, but 434 reached an ending. That doesn't
make any sense. Also, win rate and loss rate was only 28"). It did not: the
live summary was 0006's, which counted EVERY run_end row as an ending, and
a closed tab sends one provisional row per day reached — so one phone
player who switched apps five times was five "endings", and the win rate was
divided by all of them (15 of 434). 0007 deduped the rows but was never
applied, and even it measured rates against endings. **ONE MODEL, ONE
RESULT PER GAME** (`analytics__games`): a GAME is a run_start, and it has
exactly one result — won, lost, quit (a real 'abandoned' ending), left (only
closed_tab rows) or open (nothing came back); a real ending beats closed_tab
across the whole table, the latest row wins, and a game belongs to the
window it STARTED in. Finished is (won + lost) / games, win rate is won /
(won + lost), and the page shows every rate BESIDE ITS COUNTS, greyed under
30 ("a hint, not a result") with its Wilson 95% range on hover. **THE EIGHT
NUMBERS** (the research: what small games actually steer by — retention and
a first session that hooks, never DAU/MAU or averages): players, games,
finished, win rate, PLAYED AGAIN (a new player's second game within 7 days,
counted only once that week has happened), FIRST-GAME HOOK (first games that
lasted 10 minutes; a first game with no ending row says nothing and is left
out), time per player (median), and HIT AN ERROR. **YOUR OWN PLAY IS LEFT
OUT, RETROACTIVELY** (`analytics__hidden`): a device on the operator's list
(the page's "This device is mine" reads the game's own anonymous id from
this origin's `sb-…-auth-token`, or "Mine?" in the device list), a device
that ever held the card TEST deck (`props.cards_test`), and every device ever
SEEN on a network marked the operator's — all of its rows, history included.
The network is stamped by a BEFORE INSERT trigger from PostgREST's
`request.headers` (cf-connecting-ip, x-real-ip, the first x-forwarded-for
hop), cut to the IPv4 /32 or IPv6 /64 (a phone's address rotates, its prefix
does not), salted with a database-only secret and cut to 16 hex: the address
is never stored, a client cannot write its own, and rows before 0010 carry
none (that history is the device list's job). "Include everyone" shows the
numbers with nothing hidden. **DID THE UPDATE HELP** (`analytics_compare`):
two windows of EQUAL LENGTH — the 7/14/28 days either side of a release once
that many have passed, and while the after window is still running, what has
happened so far against the same span a whole number of weeks earlier, so
weekdays and hours line up and a count of distinct players means the same on
both sides (per-day rates of unequal windows read a short window as growth:
a day's window counts every regular afresh, a fortnight's once). A build's
moment is the first row seen on it (every row names its build from 107),
`RELEASE_AT` by hand before that, the patch note's day otherwise, and the
comparison opens on the newest known moment. Each row gets a verdict:
Better / Worse at 95% (a pooled two-proportion test for rates, the binomial
split of two Poisson counts for counts), "Can't tell yet" below it, "Too few
to tell" under 10.
**THE INBOX**: 0009 keeps every report, 0010 gives each a status (new →
triaged → sent → fixed / wontfix) and a note behind the passphrase; the email
still goes out from the game. **Send to Claude** opens a prefilled GitHub
issue — the player's words, build, device, the game (seed included) and the
errors the game caught, never the player's email or name, labelled
`player-report` and marked `<!-- clanfire-report:ID -->` — and NEVER a bare
"@claude", which on GitHub pings whoever owns that handle; the contract
refuses one. **ERRORS, FROM BUILD 107**: every telemetry row carries
`props.build` (`Backend._stamp`, read off the script tags' shared ?v=; an
ending kept for a resend keeps the build it was played on) and every ending
`props.errors` — 0 for a clean game, never blank, since NULL reads "not
counted" — plus `props.err`, the first fault as "message @ file:line"
(`Feedback.runErrs` / `runErr`, never in a save). **The tally is the RUN's**
(`Feedback.runKey`, the run's id — stamped by `_enterNow` and `loadJSON`):
a new game starts it again (`G.resetErrs`), and so does a load of ANOTHER
run; the title's demo world never does (it is nobody's run, and a game left
for the menu and Continued keeps its count), nor a load of the same run, nor
a load refused before it lands. `G.resetErrs` clears the frame loop's repeat
filter (`G._lastErrKey`) with it — left standing, a fault seen once in a
session was never counted in any later game, so one that fires every frame
read as a clean game forever.
The error numbers ignore the run filter: a crash in the first minute is the
one most worth seeing. **THE DOORS ARE LOCKED**: every new table is sealed
(RLS on, no policy, every privilege revoked from anon and authenticated by
name), the helpers are granted to nobody, and each door checks the 0003
passphrase hash before anything else — the contract runs as the publishable
role and finds the doors and nothing more. The inbox and the device list are
the only ROWS the page receives. 0010 is one idempotent paste after 0009; it
never touches `analytics_summary` (the passphrase fallback that tells a
wrong passphrase from a missing migration) or `analytics_cards`.
**AND IT WAS REVIEWED BEFORE IT SHIPPED** (32 confirmed findings, every one
pinned in tests/analytics.mjs; 0010 was edited in place because it had never
been pasted). The rules that came out of it: **ONE ROW MAY NOT BLANK THE
DASHBOARD** — every cast of client-written JSON is guarded (a `{"tutorial":
2}` row raised inside `analytics__games` and took every door with it), and
the page treats only `ok: true` as an answer, saying "Could not load: …" in
the section that failed and never drawing a dash for a number. **A DATABASE THAT
DOES NOT ANSWER IS NAMED** (`DOWN` in `failWhy`; 2026-12-03, every door of
the project timed out at Supabase's edge with a 522 and no CORS header, so
the gate read only "Failed to fetch"): a request that got no answer, or a
5xx with no message of the database's own, says the database did not answer
and to restart the project in the Supabase dashboard. **THE ROW'S
TIME IS THE SERVER'S**: the BEFORE INSERT trigger sets `created_at := now()`
for anon/authenticated, so no client can back-date a row or name a release's
moment, and the page uses a build's first-seen moment only if it parses and
is not earlier than its patch note's own day. **EQUAL FOLLOW-UP**: both
comparison windows only count ending rows sent before their own horizon
(`p_seen_by`), or the earlier window's games had weeks more to finish and
every release read Worse. **EACH PLAYER COUNTS ONCE IN A VERDICT**: games
cluster by player, so the per-game rates (finished, win rate, errors) are
tested with the cluster-robust variance from per-player sums, and Games with
Σg²; a seeded no-change simulation of the page's own function holds the
false-alarm rate near 5%. **A GAME'S ERRORS ARE EVERY SITTING'S** (the max
over all its ending rows). **AN OPEN GAME IS KEPT** under the minute filter
(unknown length is not short); **A BOUNCED NEWCOMER IS STILL NEW** (the
cohort is taken before the length filter) and the hook scores each newcomer's
TRUE first game; the daily chart covers exactly the tiles' period in the
operator's own days (`p_tz`, validated), a partial day drawn as one. The
page: verify, then show (and Lock forgets everything); every section loads
and fails on its own and drops a stale answer; a report that cannot render
is one small card; and a ticket makes every player field inert (no fence
broken, no @mention, no forged marker).

**THE JOURNEY IS NOT IN THE HEADLINE** (migration `0022_headline_no_prologue.sql`, tests/analytics.mjs §6f — operator: "The headline win rate counts prologue games (100% by design), showing 84%. Exclude prologue runs from the headline win rate and finished rate; show them in the Prologue section only."). `analytics__window` (the headline, and both windows of the release comparison) and `analytics_dashboard` (the days, the funnel, where they stop, by difficulty, device, landform and origin card, cards played or not, the deck's own rows — the journey's plays are the script's — and the left-out count) leave the three guided games out (`analytics__journey` / `analytics__counted`: modes `prologue_1..3`; a NULL mode is the full game's) unless the difficulty filter NAMES a journey game, which then gets exactly that game. Players, new, played again and the first-game hook are the FULL GAME's: a player is new at their first game that is not the journey's, "played again" is a second such game within the week, and the hook scores that game (with the journey in, game 1's five minutes read as a failed hook and game 2 as "played again"). THE ERRORS STILL READ EVERY GAME, the journey's included: "Hit an error" and the errors list were never a share of the Games tile, an error is not won by design, and the Prologue section has no errors table. `analytics__games`, `analytics_prologue`, `analytics_devices`, `analytics_first_quick` and the gold and traffic doors are untouched. 0022 re-makes two of 0010's functions under their own signatures (create or replace): **PASTE 0022 AFTER 0021, AND AGAIN AFTER ANY RE-PASTE OF 0010**, which puts the journey back in the headline.

**HARD IS HARD AGAIN** (build 280, `CFG.MODES.hard`, `aiVillPurse` in `AI.daily`, `aiGuard` in `AI.init`, `tools/winrate.mjs` with `tools/ai-harness-competent.js`; tests/moderate-dials.mjs §9 — operator, 2026-12-21: "RAISE HARD NOW. Hard exists for experienced players and they beat it 8 of 9 times. Target ~35–45% for a skilled player … tune Hard's dials only"). **THE DIAGNOSIS**: Hard's rival lost on its ECONOMY, never on its army cap. At day 60 it kept 6-7 hands, 4-5 soldiers and a level-1 hall beside a skilled player's fifteen hands: its food purse (15 a day, hard-coded) hires a hand about every third day and the wilds kill them as fast, so the army it was allowed was never paid for. The purse is a mode dial now (`aiVillPurse`, 15 where a mode names none), and Hard's purse, hiring and output feed an army with room to grow: `aiOutput` 1.25 → 2.0, `aiVillPurse` 30, `aiVillEvery` 8 → 4, `aiVillCap` 18 → 20, `aiArmyCap` 15 → 22, `aiArmyDiv` 5 → 4, `aiRampDays` 12 → 10. **AND ITS DOOR STOOD OPEN**: a third of the wins came before day 30, a War Band or an Iron Legion walking into a hall one to four men held, which no purse can answer, so four soldiers (`aiGuard`, every fourth a bow) stand at the hall from day one; they are the tribe's own from then on. The first raid's day, the harassment, the thin-town floor and every wild band are what they were: a loss comes later than before (median day 134, was 113), a stronger war and never an earlier rush. **THE MEASURE** is the competent bot, a player who knows the game (it wins by its own orders, through the game's doors, on what a player can see), with two cards a run ('practised', War Band and Iron Legion, what a player who beats Hard brings), on medium TERRACED worlds — the live game's since build 277, and a flat world reads a different game (`tools/winrate.mjs` plays terraced ones unless `--tiers 0`). Read it as the dashboard does, wins out of games FINISHED: before, 49 of 61 (80%, against the live 8 of 9), after, 25 of 58 (43%); out of every game played, 73% and 36%, the rest still open at day 220 or 320. At day 60 the rival now has 17 hands and 8 soldiers where it had 7 and 4, and a level-2 hall. A guard of two read 55%, a guard of four on a gentler economy (`aiOutput` 1.7, `aiVillPurse` 24) 67%, a richer one (2.5, 45) lost by day 60. With no card the bot wins 2 of 11. **ANY FUTURE BALANCE CHANGE IS READ THIS WAY**: `node tools/winrate.mjs --mode … --cards practised`, before (`--root` another checkout) and after on the same `--base`. **THIRTY GAMES ARE NOT ENOUGH TO CHOOSE BY**: one set of 22 worlds read this very setting at 18% of finished games and another of 32 at 50%; pool three sets (about seventy games, good to six or seven points) before moving a dial.

**A SHORTER CALM: TWO PRICES AND A SENTENCE** (build 281, `CFG.MODES.calm.wonderCost` / `hallCost`, `Bld.upgradeCost` / `upgPaid`, `Bld.buildersOn` / `sharedDays` / `siteLeft`, `UI.shareWord`; tests/moderate-dials.mjs §10, tests/calm-peace.mjs §8; `tools/winrate.mjs --mode calm --bot wonder` — operator, 2026-12-22: "Calm pacing: build #1 (cheaper Wonder), #3 (shared-work wording) and #4 (cheaper first hall upgrade, since days 10–24 are where players quit). Hold #2 (+20% output) until Balance-by-player has a week of data. Calm only; Moderate and Hard untouched"). A Calm win took a median of day 197. **THE WONDER** costs the player 3,600 food, 3,600 wood, 2,800 stone and 1,050 gold on Calm (shares of the table's price, in `Bld.effCost`); the rival's bill is `aiCostFrac` of the TABLE, so its day-330 race does not move. **THE HALL'S SECOND STOREY** costs the player 200 wood, 120 stone and 30 gold there (the table: 300 / 225 / 45); its third, and the rival's hall, are the table's. **`Bld.upgradeCost(b)` IS THE ONE ANSWER** to what a next storey costs: the check, the payment, the panel, the red goods and the refund all ask it, never `levels[b.level].cost`. An upgrade keeps what it was PAID (`b.upgPaid`, in the save, gone when it finishes or is called off), so one ordered at the old price pays the old price back. The journey's modes copy Calm's, so `PROLOGUE_QUIET` puts both prices back to null: a lesson's hall costs what `Scenarios.RULES` says. **THE 45 DAYS ARE SHARED, SAID**: a site's days are one builder's, and every builder on it works them down, but the game printed "45 days of work" and counted a Wonder's days as if one hand were on it. The Calm welcome, the day the ground is broken (a note), the site's panel, the build card, the Guide and the card's tip say the work is shared, and the Wonder's days left (its card, its Cancel button, a builder's own line) are the hands' that are on it now (`siteLeft`); every other work's days are said as before. WORDS ONLY: no rate moved. Send builder still goes once one hand is on a site (the panel says how to add another). **MEASURED** with a player of its own (`--bot wonder`: the competent player on the peaceful road, five hands on the works), 20 large terraced worlds, the same seeds: the median win day 216 → 177.5 (18 of 20 finished by day 330 on both; 17 of those 18 sooner, the middle one by 38 days), hall level 2 on day 30 → 24. The Wonder's price alone reads 182, the hall's alone 211.5. On 8 extra-large worlds 179.5 → 159; the slow town of `--bot plain` (12 worlds) 310 → 217.5, 8 finished where 5 did; and with the new prices, two hands on the works read 189 and ten 172 where the ground was broken on the same day. On the untouched build this player wins at day 216 where the dashboard's players win at 197, so it stands in for them; it is a slower player than the one the proposal was measured with (day 146, a scratch script never committed), so read the two against themselves. It never loses on Calm and says nothing about who wins: read Balance by player.

**THE BALANCE, EACH PLAYER ONCE, AND WHO BUYS** (migration `0023_balance_by_player.sql`, analytics.html's Balance by player and Gold sections, tests/analytics.mjs §6g — operator, 2026-12-21: "Last 30 days: Calm 90%, Moderate 64%, Hard 89% win rates — but heavily concentrated in a few repeat players … counts each player once … so a few grinders can't hide in an average"). `analytics_players` reads the full game three ways: each player's FIRST full game ever (for players whose first came in the period), the finished games by which one of its player's life it was (1st, 2nd to 5th, 6th on — numbered over all of history, whatever the period), and each difficulty's players, winners, `half` (the fewest players who hold half its wins), the five biggest winners as counts and `avg` (the mean of the players' own rates). The page draws "Whose wins they are" as one block a player, the gold ones holding half. `analytics_buyers` lists every device that bought a card, the biggest spender first, YOURS AND THE TESTERS' INCLUDED (its purpose is to tell them apart), with a "Mine?" button that calls `analytics_mark_device`. New door names, never an overload; **PASTE 0023 AFTER 0022** (it re-makes nothing older, so no later re-paste undoes it). **DO NOT TUNE CALM OR MODERATE OFF THE GAMES' WIN RATE**: read this section first (the same brief). **MIRA'S LINES ARE ACTION OR INFO** (`PRO_LINES` / `PRO_OLD_INFO` / `lineKind`): a line with `auto`, or one that rings nothing (the scout's), asks nothing and moves on by itself, so it blocks nobody, has no "done" rate and is never the hardest line — before build 256 such a line sent no `beat` row and read as 100% stopped. `PRO_LINES` is today's script line for line (the contract reads js/prologue.js: add a beat and add it there); an id it does not hold is a line of an OLDER VERSION of the journey, marked and left out of the hardest lines. A game's last line is done at least as often as the game was won. **THE PERIOD CAN START AT AN UPDATE** (`fillSince`, "Since build N"): a thirty-day window straddling build 256 showed the old game 1's lumber camp, road and lodge beside the new one's eight lines and read as if the trim had never shipped. And while 0022 is not pasted, the note under the headline says in red that the journey is still in it.

**The boot, measured** (`tests/boot.mjs`, the retention pass): time-to-menu
was 3.4s on a desktop and 10s on a throttled phone, and nearly none of it
was the art the player would see. Three findings, three fixes. **The title's
DEMO WORLD loaded the full villager, military and sapper strip sets for
both tunics** (~800 PNGs, most of a 10MB boot) to stand behind an OPAQUE
painted glen — `G.newGame` skips them under `Screens._demo` now (the other
shell screens show the demo through a gradient, where the procedural cast
is the documented fallback). **The splash lifted only after the demo's
terrain BAKE, which was held until every world probe had settled** — over
a picture that was already there; `Boot.markReady` fires on the first title
frame with the glen decoded (`G.titleGlenUp`), falling back to the old
baked-and-drawn rule only when there is no backdrop. **`Assets.init` probed
terrain LAST**, behind hundreds of strips and props; the ground goes first
now, and the wild beasts (`UNIT_ART`) are a LATE tier — probed once the
world's art has settled, at low priority, never counted against
`artReady()` (`Assets.allArtReady()` is the everything-landed read the art
contracts wait on). And **`HOLD_MS` is 0** — the artificial beat is gone
(3000 → 1500 → 500 → 0). `Boot.force` drops a splash that is already
mid-fade, since a cut is a cut. Measured with gzip like Pages serves:
desktop menu 3.4s → 1.3s, boot images 10.2MB → 5.1MB; phone (1.6Mbps, 4×
CPU) menu 10.0s → 9.5s, art-settled 66s → 30s. **What is left on the phone
is the JavaScript itself**: 900KB gzipped over 25 classic scripts
(render.js alone 215KB) arrives at ~8.8s on that wire, and no attribute
changes that — `defer` neither shrinks bytes nor parallelises execution,
and the tags already download in parallel. Only splitting the code (a
build step, or dynamic loading after the title) would, and that is not a
cheap win. **Two glens** — RETIRED in build 106, when the night title went
public and its two pictures took the glen's place in the same markup (see
**THE NIGHT TITLE**); the rule carried over unchanged, two nights by
`<source media>`, the same sources on both layers, the night's own dark
behind them. As it stood (`<source media>` on both the splash's and the
title's `<picture>`): a wide window (≥900px, ≥4:3) gets
`assets/ui/title-bg-wide` — the desktop painting, encoded through
Chromium's canvas since the sandbox has no image tools — and a phone the
close crop; the browser picks before any script and fetches only the
match; both carry the SAME sources so the lift has no scene change; and the
box behind the picture is the art's own green (`#505c1e`), never black.
**The wide glen is SUPPLIED ART** (`assets/ui/title-bg-wide.png`, the
1672x941 master the author uploaded; the shipped `.webp`/`.jpg` beside it
are that file re-encoded through Chromium's canvas at q0.82/q0.84 — 284KB
and 369KB, both under what they replaced). It is full-bleed with no baked
frame, so it takes no 20px crop, and its open meadow runs straight down the
middle, which is the corridor `.tcol` centres the logo and menu in. The
phone crop is untouched by any of this.
**AND THE TITLE'S CACHE-BUSTER IS WRITTEN BY HAND** (`theNightCarriesTheArtVersion`,
tests/boot.mjs and tests/title.mjs — it was the glen's): every other picture in the game is fetched through
`Assets`, which stamps `CFG.ART_V` on the URL for it — but these two
`<picture>` blocks are MARKUP, which is the whole point of them (the fetch
starts with the HTML parse, behind the splash), so nothing stamps them at
runtime. Re-encoding art under an unchanged filename therefore reaches
NOBODY who has visited the site before. The eight night URLs in the
markup (and the four in the boot block) carry `?v=N` written out in full,
the contract measures that every one of them equals `CFG.ART_V`, and new
title art means bumping the constant and restamping them in the same commit
(`bump.cjs art` restamps both).
**THE FOUNDING NEVER HOLDS THE CARDS** (`tests/boot.mjs` §6–7, build 111 — a
playtest: "super laggy… the first card pops quickly, the other two are slow
to load"). Founding a run asks for ~900 people strips, and on a 4×-throttled
phone profile every response and every install landed on the main thread at
once: the three origin flips came at 3.3 / 4.2 / 6.4 s after the trial tap.
Now ~1.5–2.3 s (their own schedule), with the frames behind the draft 2–3×
more frequent and the art ready no later. Six rules. **A strip waits its
turn** (`Assets._stripLoad` / `_pumpStrips`): at most `STRIP_FLIGHT` (8) on
the wire, the people ahead of the wild beasts. **It installs in slices**
(`_queueInstall` / `_drainInstalls`, `INSTALL_MS` 10, 40 behind the splash,
a MessageChannel per slice — a timer chain's 4ms clamp idled the thread) and
**is counted until INSTALLED** (`_hold` / `_holdLate` are spent by the
install, never by `load`), so `artReady()` still means the people are drawn.
**A strip is dyed ONCE** (`_dyeStrip`, on a CPU scratch, before it is cut —
one pixel read per strip where every frame canvas used to be read back;
`_swapTunic` is the one pixel rule `recolorTunic` shares). **A fresh run
fetches the rival's army and sappers in the background tier**
(`loadMilitaryArt` / `loadSapperArt`'s `later`): they stand under the fog
for the opening days — and since build 128 a load does the same (**THE
PLAQUE WAITS ONLY FOR WHAT THE OPENING WORLD SHOWS**, below).
**The wished landform is PEEKED** (`MapGen.generate(seed, mode, true)` returns
`{landform, variant}` before a tile is painted — the same code, so the same
answer), where `foundRun` used to paint a whole map per rolled seed. **A
STILL world is drawn once a second** behind a shell screen
(`G.SHELL_STILL_MS`): `Screens.show` pauses a real world off the playing
screen, so the draft's backdrop does not move, and redrawing it every 130ms
was the biggest cost behind the cards once the bake was done; the title's
demo keeps the glance rate. Its clock is `performance.now()`, never the
frame's timestamp: the first frame after a long task carries the stamp of
the vsync it was due on, seconds stale, and the throttle let a second draw
straight through (boot.mjs's `aStillWorldIsDrawnOnceASecond` flaked on CI
and failed two runs in three under load on build 126 itself — the check
before it generates 36 maps in one block). And **the outline pass is a flat mask** (four-
neighbour growth, runs of fill — §7 holds it pixel-identical to the
per-pixel rule), about half the parse-time sprite build before. One caution
from measuring it: headless Chromium rasterises "GPU" canvases in software,
so a commit-time cost there is not a phone's — compare old and new on the
SAME harness, and read `(program)` in a profile through a trace.
**THE PLAQUE WAITS ONLY FOR WHAT THE OPENING WORLD SHOWS** (`G.artShown` /
`G.artPresent`, `Assets.loadUnitsArt`; tests/boot.mjs §6 and §8, PX-09). A
FOUNDING counts the player's people, every kind standing on the map and
anything of any owner in sight (`G.visibleAt` after `updateVisibility` —
never a hidden rival); the keep (`Cards.pick`, `G._freshRun` only, never the
demo) asks, counted, for what its origin planted, each kind through its own
loader (the warship by name, `Assets.loadKindArt`), and a loader fault there
costs a picture, never the keep (try/catch). A LOAD counts what the player
HOLDS (standing, aboard, queued, in reserve, sheltered), the rival's held
kinds but its villagers, and anything in sight (the rival's villagers
included, then): it no longer counts whole armies. Everything else goes to the background tier,
which `artReady()` never waits for. **ONE REQUEST PER STRIP**
(`Assets._stripLoad`, key|facing|pose): never fetched or installed twice, an
installed one never asked for again; a counted ask moves a background strip
forward and counts it from then on (`_promote`). §6 reads the queues with
the wire held still (`Assets._stripFlying`), or the pump moves strips while
they are counted; §8 pins, from a cold cache, every strip a shown unit draws
with installed or COUNTED before the world opens (`Assets._stripLive`) and
installed at `_enterNow`, never the procedural stand-in, with the 15 s floor
lifted for that page alone so it measures what was waited for, never the
machine's speed; a soldier trained later finds his strips waiting.
`GAME_ART_FLOOR_MS` (15 s) and `DEMO_ART_FLOOR_MS` (20 s) never moved; the
demo's bake-release timer is its own world's (`Screens.ensureDemo`), so a
founded run's bake always waits for its own counted art, which on a slow
phone puts the ~3 s bake behind the plaque rather than the draft
(bake-on-world-art, deferred, would move it back). The work moved out of the
plaque does not vanish: the background tier installs during the first minute
of play (PX-37's install pacing is the lever if that minute stutters).
**A BLIP IS NOT A VERDICT** (§9, `Assets._retryLater`, PX-42): a failed
people strip (villager, soldier, sapper) is asked ONCE more at the head of
the background tier (`front`; it never holds the plaque again), on `online`
or `RETRY_MS` (8 s) after a burst, re-armed while `navigator.onLine` is
false; a strip that fails twice stays procedural, and the beasts and hulls
never retry. Every people strip ships on disk, so a retry is only ever a real
failure. **THE GROUND IS READY WHEN THE WORLD OPENS** (`TerrainX.prefetch`,
from `G.frame`'s shell-skip branch; tests/terrain-v4.mjs §12, boot.mjs §6,
PX-20): while a founded (`S.played === false`) or entered
(`Screens._entering`, a Continue's included) world waits undrawn, every
`G.PREFETCH_MS` (100) the workers are asked for its opening view, this camera
at `R.defaultZoom()` (enterGame sets that zoom without moving the camera's
corner) — one arrival a call, under the in-flight cap, `_want` set so
evict() spares it, the warm queue never started, nothing drawn. Never behind
the pause menu or Settings, never for the demo, the classic painters or the
kill switch, and guarded on the method, so a cached older terrain.js stands
down. §12 waits for the very chunks the world opens on; a world that opens
before its single worker has built its fields still opens on the stand-in —
measured on a quiet desktop, a Continue enters 2.6 s after the tap (0.43× of
127) and then shows the quarter-size stand-in ground for ~6 s (127: ~2 s),
real ground arriving at about the same moment as before (0.94×). Re-measured
on a quiet host (load < 3, interleaved with 127): keep → playing 0.38×, phone
Continue 0.74×, the first minute no worse (its longest gap is the entry
frame on both builds), so PX-37's install pacing was not built. **AND THE VILLAGE OPENS ON ITS OWN GROUND** (`TerrainX.viewFrac`,
`Screens.GROUND_MAX_MS` / `GROUND_MIN_MS`; terrain-v4 §12
`aWarmContinueOpensOnItsOwnGround` — operator, 2026-11-03: "load the art for
the village during the game loading screen, but populate everything in the
dark areas after the game starts"): the press also waits for the V4 chunks
under its opening view (this camera at the zoom enterGame set), never the ring
round it or the rest of the map, which fill in after entry as before. Capped
at `GROUND_MAX_MS` (9 s) from the press and at least `GROUND_MIN_MS` (2 s)
past the art and the bake, so a slow phone opens on the stand-in rather than
stalling; behind the plaque the prefetch runs every frame and takes in every
arrival for 6 ms. No work is added — the plaque covers ground the prefetch
was already painting — and a warm Continue now shows the plaque (~4 s
measured on a 4-core sandbox) where it opened at once; the plaque's bar gives
the ground its last two fifths. A test about something else that enters
through the real door either stubs `TerrainX.viewFrac` (telemetry) or waits
past the cap (desktop-layout). A harness
that measures the first minute must compare UNROUNDED times: rounding the
gap's start against the entry moment dropped the entry gap about half the
time and read as a 1.78× regression that was not there.
**ART FOR WHAT THE WORLD CAN SHOW, AND THE FRAME FOR THE GAME** (build 207,
`Assets.wantUnit` / `wantYard` / `_wantOk` / `_keepKey` / `pruneUnitArt` /
`frameTick`, `G._founding`, `Deck.wantArt`, `Prologue.glideViews`,
`TerrainX.prefetchViews` / `viewFrac(views)` / `LIFE_SLOW_MS`,
`Footing.tick` / `warm`; tests/art-budget.mjs, footing.mjs's pacing block —
operator: "Tried playing two games back to back on main and the characters
had lots of frozen movements, stutter steps, the initial map area loaded in
blocky … the game should be smooth, the initial map area should pop right
in"). MEASURED, the root: every founding asked for BOTH tribes' WHOLE armies
and sapper sets in the background (~970 strips), cut every one into frame
canvases on the main thread through the first minute of play, and let
nothing go — the tunic rides in every dyed key and a run rolls a fresh one,
so a second game installed a second set beside the first (285 MB of frames
after one game, 405 after two, 509 after three; the contract's same world in
a new tunic: 9,398 frames, then 14,249 — now 2,998 and 2,998). **A STRIP IS
ASKED FOR WHEN THE WORLD CAN SHOW IT SOON**: a founding or a load asks
counted for what the opening world shows (as before) and in the background
only for what the world HOLDS (`artPresent('A')`, the wild and the bands)
and what each yard can raise at its level (`wantYard`). A unit asks for its
own strips the moment it exists (`Units.spawn` → `wantUnit`: counted for the
player's own or one in sight, else the background), a queued one in its yard
(`Bld.train`), a yard when it is laid (`Bld.place`) or raised a storey
(`finishUpgrade`), a held army card for the people it summons
(`Deck.wantArt`). Never for the title's demo world, and never while a world
is being FOUNDED (`G._founding`: its units spawn before the tier caches drop;
the founding asks once its world is built, and a frame clears the flag so a
founding that throws never holds the asks). **A NEW WORLD LETS THE LAST ONE'S
DYE GO** (`pruneUnitArt`, from `newGame` / `loadJSON` for a real world and
from a hall's or a sappers' camp's new storey): every installed dyed set this
world will never draw (another tunic, a tier left behind) is dropped, its
queued strips with it, and a strip already on the wire installs into nothing
(`setUnitFrames` asks `_keepKey` first). The tunic and the tier ride in every
dyed key, so the key is the whole question; an undyed key (a deer, a war
band) belongs to every world. **WHILE A WORLD IS PLAYED THE BACKGROUND TIER
WAITS FOR THE FRAME LOOP**: at most `LATE_AHEAD` (2) background strips are
on the wire or waiting to install, and they install in `Assets.frameTick`
after the draw, in the room the frame leaves (`FRAME_INSTALL_MS` 4, at most
four fifths of the smoothed display period less the frame's own work); a
frame with no room installs nothing, never `LATE_SKIP` (4) running. The
between-frames slices install only counted strips while a world is played,
and everything again off it (a menu, the reward screen, a hidden tab). A
strip is decoded off the main thread (`img.decode()`) before its install,
and dyed once on one reused scratch. **THE JOURNEY OPENS ON EVERY VIEW OF ITS
GLIDE** (`Prologue.glideViews`: the establishing shot's five views in WORLD
PIXELS — the warm-up handed TerrainX the glide's TILE numbers as pixels, so
the top-left corner was painted and the glide started over blurred stand-in
ground); `TerrainX.prefetchViews` asks for them in the order they are shown
and keeps them from eviction, and the press waits for
`viewFrac(glideViews)` under the same caps as any opening view. Pressed at
once, the live build drew 185 stand-in chunks in its first three seconds;
now none. **A BOAT AT ANCHOR SHIPS ITS OARS** (the fish branch drops its path
on its own shoal — it kept a one-step path and was drawn rowing on the spot
for as long as it fished), and **AN ENDED RUN STANDS ITS PEOPLE DOWN**
(`R.unitPose` answers idle for a walk while `S.over`: the walk is driven by
distance and the sim stops, so a man mid-path froze mid-stride through the
ending's held beat). **THE WATER KEEPS TO THE DEVICE'S PACE**: `drawGround`
smooths the played frame interval (`_dgIv`), and past `LIFE_SLOW_MS` (40)
the ripples recompose at most `LIFE_SLOW_HZ` (6) times a second for at least
8 s (a compose is pattern fills and masks the browser rasterises after the
call returns, where no timer can see it — a fifth of every second on a
4x-throttled phone); a device that keeps up keeps all twelve turns.
**A FOOTING IS MEASURED A STEP AT A TIME** (`Footing.tick` runs one building's
measurement as a generator, `buildSteps`, under its budget: a frame with no
budget left takes one step, the largest about a millisecond against 17-50 ms
for a whole building in one frame), the step runs BEFORE any layer of the frame
is laid (`Footing.ground`: queue, step, then the ground layers — a footing
finished in a frame is drawn whole in it; laid first, its hedge stood on bare
grass for a frame and two frozen draws differed, land.mjs §19b now leaves every
footing to measure), and `Footing.warm` measures the opening
world's buildings behind the plaque and the title. Measured on the phone
profile (4x CPU), game 1: 6.5 → 11.3 frames a second once the world is open,
10.1 → 13.5 while walking, background installs 14.4 → 5 ms a frame, heap 77
→ 57 MB. The contract runs red on build 206 in 20 of its 26 checks.
**ITS STOPWATCH READS THE CLEANEST OF FIVE PASSES** (footing.mjs
`andNoStepIsHalfAWholeBuilding`, build 211): the largest step, read once
over several hundred steps, kept whatever pause the machine took in any one
of them — Contracts run 363 read 12.4 ms against 13.8 in the crowd and 5.1
against 8.3 alone, and build 210 failed the same probe one run in four here
(its largest step swung 0.8-10.8 ms while a real step is about one). Each
figure is now a pass's largest and the cleanest of five passes is judged;
the half-a-building threshold is untouched, and a mutant whose `tick(0)`
drains a whole building still reads 9.4 against 9.4 and fails.
**THE TRIAL AND ORIGIN CARDS** (`CardFace` and `Screens._burnCard` in
js/screens.js, art in `assets/icons/cards/`, tests/draft-cards.mjs — operator,
once the deck shipped: the difficulty and origin screens "feel bland…
higher quality looking cards, higher pixel count, maybe card borders, and for
the difficulty, higher pixel count icons… increase pixel count and frames for
the flame animations to really sell the idea of the cards burning up… this
work doesn't hurt the loading rate"). **THE FRAME IS THE TITLE'S PLAQUE, AS
A CARD**: `CardFace.frame` / `back` build an SVG to the card's own pixels
from `TitleScreen`'s helpers (`oct`, `metal`, `caps` — the caps now take the
card's stone), with a lit art window in the card's tone (`TONES`: a trial's
by its mode, an origin's by its `cat`), a Cinzel name plate straddling the
window's foot, a text field and a stone on the foot; the back is walnut
under a gold lattice with the clan's fire in a medallion. ONE GEOMETRY
(`geo`) places the SVG and the HTML boxes alike. **A FRAME IS ONE PICTURE**
(`CardFace.img`): the SVG goes to the page as a `data:` image, not inline —
the browser rasterises a vector image at the screen's pixels, so it is as
crisp, but a card adds one element instead of a hundred (laid out inline
they cost ~30ms a card on a 4×-slow phone at the deal) and every gradient id
lives inside its own picture. **THE ICONS ARE 256px AND AT THE SCREEN'S
OWN PIXELS**: the three trials were drawn at 256 (PixelLab: an olive
branch, a spear and red-sun shield, a horned skull — the emoji are gone),
the 26 origins are their 128px masters through Scale2x (lossless palette
PNGs; the set is SMALLER on the wire than the old 128s, 180KB against 212KB,
and the Forager's basket lost a checker pattern baked into its master);
`CardFace.fitCanvas` sizes a canvas's backing store to its CSS box × dpr and
`fitDraw` draws nearest-neighbour up, smoothed only on a shrink.
**NOTHING AT BOOT, NOTHING IN THE TAP** (operator, on the first test
build: "the current build, when you click New Game, loads the difficulty
select instantly. We've reintroduced delays… the game map in the
background… is black for the first few seconds"). The first cut built the
trial cards INSIDE the New Game tap (a forced layout, three frames, the
pictures asked for then): measured on the 4×-slow phone profile, 138-197ms
of handler, a first frame at 270-349ms and the pictures in at ~1s, against
build 111's 3ms / 30-90ms / at once. So the card screens are made ready
WHILE THE TITLE IS READ (`Screens.armCardPrep` → `prepCards`, one small step
per task, `CARD_PREP_MS` after the splash has lifted — the boot itself still
asks for no card art): the trial icons at high priority
(`CardFace.trialImg`, `fetchPriority`), the trial screen laid out unseen
(`.screen.prep`: display, never visibility) and dressed (`prepTrial`), the
origin frames built (`prewarm`), all 26 origin pictures fetched
(`Assets.wantOrigins`, ~140KB) and the fire's noise made (`fireTex`). The tap
then builds nothing and reads no layout — not even the window's size, which
forces one after a screen change (the card size is keyed on a resize count,
`_vpGen`) — and its first frame wears every frame and picture; the draft
finds its three pictures waiting. A tap that beats all of this builds what
it needs, as before. **THE NIGHT STANDS BEHIND THE CARD SCREENS**
(`Screens.nightBehind` / `wearNight` / `nightUp`, `#shellNight`): the world
under the new-game screen and the draft is held until its art has landed
and its bake is done (`R.holdBake`), which on a phone was seconds — every
build — of a black canvas under the cards. Those two screens stand on the
title's own painting (`Boot.t2wear`, the same URL, already decoded) under
their own gradient, and the world under it is not drawn at all (`G.frame`
asks `nightUp`), which leaves the thread to the cards; a painting that 404s
stands down and the world shows through as before. Measured after, three
runs each against build 111 on the same profile: the tap 1ms (111: 1-3),
cards complete at the first frame 47-63ms (17-107), the draft up at
787-1186ms (826-1191), the last flip at 1599-1773ms (1588-1795).
**THE DEAL STAYS CHEAP**: the three
cards go into the row first and their shared size is read ONCE (read with
one card in, the row had not squeezed them yet and the first card was
dressed twice); names are fitted on a canvas (`nameWidth`), never by reading
layout; the words in the next frame's own layout (`fitLater`); the frame
pictures are cached by size and tone (`pic`), so the origin cards' five
tones and back, built while the title is read, are found ready; a name is
refitted only when Cinzel really was late (`refitWhenFontsLand`, checked
once). **THE CARD BURNS UP**: the old 46×62 fire buffer is gone. A
fire cell is two device pixels on a 2×/3× screen and one on a 1× (`cell`);
the card catches at one point on its foot and a ragged front (seeded jag,
lag from the catch point, ripple) climbs it, the card's body clipped away
under it (`clip-path: polygon`), a scorch band riding above the front, the
front itself white-hot; the flames are NOISE SCROLLING UP through a shape
that hugs the front, drawn fresh every frame (a propagated Doom fire could
not keep up with a front that races — it read as a thin wire), from ONE
256×256 tiling noise texture (`Screens.fireTex`, built while the cards
deal, two reads a pixel); sparks, tumbling ash and thin smoke are written
into the same pixel buffer (a colour string parsed per spark per frame cost
more than the fire), and only the rows holding fire are uploaded. Once the
front is through, the last flames lift off and burn away from their feet.
Measured: ~1.3ms a frame for both cards on a desktop, ~7ms median on the
4×-slow phone. The burn crosses the card in `BURN.ms` (1000) and the world
opens at `DRAFT_BURN_MS` (1150) — after the front has crossed, where the old
780ms cut the fire off two thirds of the way up; reduced motion fades the
card instead; the real-time failsafe still collapses a card whatever the
fire does. **A PAINTER STANDS DOWN**: without the title's helpers (a cached
older titlescreen.js) the frames are not built and the old wood face shows.

**A FIRST VISIT IS ABOUT A THOUSAND REQUESTS, AND GITHUB PAGES MAY THROTTLE
IT** (noted 2026-11-20, after build 208 — operator: "make note of it. We can
always reassess at some point in the future"; DEFERRED, nothing changed). The
operator, in a private tab on a phone on mobile data, got GitHub Pages' own
"Rate limit exceeded" page for clanfire.online. It was not an outage: the
build-208 deploy was healthy, and the page names the one IP address it
blocked. GitHub documents only that Pages "rate limits may apply" (an HTTP 429
with an explanation page) and publishes no threshold. **Measured** (a fresh
Playwright context with the iPhone 13 profile, `?prologue=1` so it meets the
journey as a new device does, the repo served by a local static server sending
`max-age=600`, every hit counted AT THE SERVER): about 965 requests to show the
title (the journey's first world is founded behind it) and about 1,000 a
minute into game 1, each a distinct path; about 160 are 404s, art probed by
filename that does not exist (building slots ~85, tree styles ~33, terrain
variants ~15, relic and unit probes ~8 each), and the unit strips are the
biggest share (~333). A private tab caches nothing, so every reload repeats
all of it, and a mobile carrier often shares one public IPv4 address among
many phones. **A ROLLBACK DOES NOT HELP**: the 429 is served before any of the
game's code runs, and build 207 makes the same requests (one script more).
**When reassessed, two levers**: fewer requests — a checked-in list of which
art files exist would remove the ~160 misses but breaks **Art lands by
FILENAME, never by manifest** (the operator's call), and packing the unit
strips into fewer files is the other big cut; or IPv6 — the blocked page
showed an IPv4 address on an IPv6-first mobile network, which suggests the
domain has no AAAA records, and with GitHub Pages' AAAA records at the
registrar a phone would reach Pages from its own address rather than a shared
one (check the DNS first; nothing in the repo can see it).

**THE VILLAGE AS THE DESIGN SPRINT DREW IT** (build 278 — PR #2, `art/classic-village`,
ported from the test page onto build 277: operator, "the design upgrades and new
sprites, etc. are all very strong … performance really seems to struggle … match
as closely to our current baseline quality"). 464 pictures redrawn under their
old names (`CFG.ART_V` 81) and new painters: `js/meadow-art.js`,
`hearth-trees.js`, `fruit-art.js`, `mineral-art.js` (the ore as hand-placed
slate and quartz stones), `highland-art.js` (the range, the terraces' wash
`HighlandArt.mantle`), `wild-ambient.js`, `wildlife.js` (the beasts' frames
drawn in code), `dock-works.js`, `hearth-light.js` (windows lit at dusk) and
`hearth-hud.js` (the bar's goods as 32px carved pictures, data URLs, and the
`--walnut` 320×64 pixel plank tiled behind the HUD and the settings cards);
hearth.css is inlined in index.html. **OPTIONAL ART IS NOT PROBED ON THE SITE**
(`Assets.probeArt`: only on a page from disk, `?dev=1` or `?probeArt=1`): the
catalog's own counts (`treeCounts`, `mountainCounts`, the fish, the stages)
say what exists, so a first visit no longer asks for ~150 files that 404 —
**THE SMALL EXCEPTION TO ART BY FILENAME**: a picture added under a counted
name must raise its count, and tests/village-art.mjs holds every count to the
files on disk (and that nothing uncounted is shipped). **WHAT THE PORT COST,
AND WHAT TOOK IT BACK** (the smoothness gate held the first port: the world
pass 0.177 → 0.238 ms, +31%): the shore's swash foam, a third of a town
draw on both builds, is ONE `Path2D` per strength of foam kept for a twelfth
of a second (`TerrainX._swC`, same pixels within a step); the ambient stamps
are one canvas each (an atlas re-uploaded on every stamp); the wild's frames
are kept by use (an LRU of 1536, at most 3 built a draw, 20 idle frames).
**THE ART'S SOFT EDGES**: the redrawn buildings carry a soft contact shadow
in their own alpha (main's never did), so the guide's sheen is laid through
the picture's SOLID pixels alone (`GoldFX._solid`, made once a picture; a page
from disk lays the picture as it is). **THE FIRES FOLLOW THE NEW HOUSES**:
every fire still (`assets/masters/fire/`) is its strip's frame 0 again, and a
house's fall is cut where its charred walls stand, flames gone to ash, onto
ruins made from that last frame (`ruin-timber-3`, `ruin-timber-4`,
`ruin-stonehouse-2`, pinned by `Ruins.PIN.house`). **LEFT OFF**: the sprint's
worn track down a slope (`HighlandArt.pass`) — laid per row of slope, it
jumped at every row's edge (terraces' smooth-surface check, 47 against 17),
and a path up a slope is what terraces v3 ruled out. **CHECKS MOVED WITH THE
ART, EACH SAYING WHY** (none past what it guards): the ore is told from the
range by COLOUR now (land.mjs: as bright as the rock less 10 and colder by
25, or lighter by 15 as before), a deposit's ring darkens 1.1% at most, a
broadleaf's trunk a third of its crown and a young spruce's foot a half
(tall-wood), the foe ring's hue read on its own light (ground-ring), spent
ground counts what it PAINTS off its tile (spent-ground: the meadow's tuft
leaves with the grass), the terraces' wash compared by an edge's mean (its
gravel flecks are pixel texture), the bar's goods may be data URLs
(prologue), a tiled pixel material is no chrome (settings), the sea read on
the redrawn map (deck-fx).

**THE OPENING INSTALLS WHAT IT WAITS FOR FIRST** (build 280, `Assets._drainInstalls` /
`_lateHeld`, `R.drawMtnChained`'s `made`, `HearthTrees.fill` / `_cfPx`; tests/art-budget.mjs
`theStripsAPressWaitsForGoInFirst`, `andWhileAWorldOpensTheBackgroundWaits` — the smoothness
gate held a commit with no game code in it on "BEGIN to playing (the journey)", +57%; the same
figure had read +0-9% to build 277 and +24-36% since the sprint's art). THE CAUSE WAS AN ORDER, NOT
THE ART: strips were installed in the order they arrived, and once build 278 stopped asking for
~150 files that do not exist the background tier (the beasts, the hulls) caught up on the wire and
stood in the queue in front of the player's own people — 340 strips waiting on a slow phone, the
plaque up until they were all in. A counted strip now goes in ahead of every background one, and
while a world is OPENING (`Screens._entering`) the background waits as it does while one is played:
BEGIN to playing 16.3 -> 12.1 s here at 4x CPU, 2.3 MB less fetched before play. AND TWO PAINTERS
STOPPED DOING THINGS TWICE, every picture byte for byte the same: the mountain painter keeps each
piece's finished strip between its passes (a pass that leaves a tile bare used to paint the whole
range again, two or three times, all of it one step of the bake: 815 -> 550 ms for the journey's
range), and hands its pixels to `HighlandArt.range` instead of having them read back off a canvas;
and a tree's base picture, and its recoloured one, are canvases only when something reads them
(`HearthTrees.fill`, from `R._treeArt` and an uncoated tree) — the bake takes their pixels straight
into the coat's own canvas. **When an opening slows, trace what the plaque is waiting ON (artReady,
the bake, the ground, by the clock) before making anything faster**: halving the painters alone
moved the wait by nothing.

**A WIDE WINDOW OPENS WITH MORE HANDS** (build 280, `TerrainX.OPEN_HANDS` / `_hands` / `_letGo`; tests/terrain-v4.mjs §12 — found on the gate's own desktop recording of a new device: the journey opened on flat green and blue squares for some eight seconds, on the live build as on this one). A desktop's opening view is about twenty ground chunks where a phone's is six to twelve, a chunk costs a core most of a second, and one or two workers had painted six when `GROUND_MAX_MS` gave up waiting. While a world OPENS, a window 900 px wide or more with a mouse has up to four workers, a core left for the game; the moment its view is all real ground the extra ones are let go, each only between chunks, and the world is played with the one or two it always had. Measured on a 4-core sandbox: stand-in ground drawn for 6.8-8.4 s → 4.3-4.5, 1,700-2,400 draws of it → 285. **AND THE VILLAGE IS PAINTED FIRST** (`_viewsChunks`): the journey's glide asks for the ground round the view it comes to REST on before the view it starts from, so whatever is still flat when a slow machine opens is the edge of the shot, never the hall. A phone keeps its own number of workers (memory, and its main thread is busy installing). **The smoothness gate plays a phone's window, so nothing there sees a desktop's opening**: look at a wide window by hand when the opening changes.

**FOUR BUILDINGS KEEP THEIR BUILD 277 PICTURES** (build 279 — operator: "I like the previous
designs for the town center, barracks and archery range and horse stable. Can you roll back…
all three levels… construction sprites, and destruction sprites. Leave everything else alone"):
the Town Center, Barracks, Archery Range and Horse Stable wear build 277's art at every level —
`assets/buildings/{tc,barracks,range,stable}-l{1,2,3}.png` and their `-b1..-b3` raising stages,
their fire strips in `assets/fire/` (the hall's fall and ruin too) and their fire stills in
`assets/masters/fire/` — restored byte for byte from `9fa6ee3`. The sprint had redrawn them at
the same sizes, so no anchor, fire table, footing or smoke anchor moved. They carry no dusk
lights (`HearthLight`'s table has no entry for them: the lights were placed on the sprint's
windows, and the old pictures have none there — the old Barracks level 1 is an open pen). The
build menu still shows each on the painted island the sprint gave every card. Do not bring the
sprint's versions of these four back without a ruling; their files are in PR #2 (`ee64355`).

**THE TEST BUILD** (`Backend.testSlot`, tests/telemetry.mjs): a build the
operator plays before it ships goes up as a TEST PAGE beside the live game,
and since build 146 there is ONE, at a URL that never changes:
**`https://clanfire.online/test145/`** (operator, 2026-11-04: "can test145
be our stable test environment forever after so I don't have to keep
updating the test page? One stable test URL and one stable production
url"). The folder name is a fixed address now, not a build number — never
make a `test<other>/` folder again. Every test build OVERWRITES `test145/`
in place (the folder rebuilt from the working tree, so nothing stale is
left in it) and bumps the shared code `?v=` first, which is what makes a
phone that cached the last test build's scripts fetch the new ones; the
release leaves the folder standing (it then holds the released build until
the next test build). The folder holds only the build's own `index.html`
and a copy of `js/`: the page carries `<base href="../">` (first in
`<head>`, with `noindex`) and its script tags point at `test145/js/`, so
every picture, font and sound is the live site's own file and any new art
lands at the root, where the live page never asks for it — but a picture
REDRAWN under a shipped name (build 146's roofless towers) rides in the test
folder (`test145/assets/…`), the test copy's `js/assets.js` pointing those
names there, or the live page would wear it before its release
(`tools/mktest.sh SRC DST` lays the folder; its ROUTE block lists those
pictures and says how to add one). Push it to
main as its own commit ON TOP OF main — the live page, its scripts and its
pictures untouched — and merge that commit into the working branch (never
rebase: the branch must stay a fast-forward of main). It is the live game's ORIGIN, so it
shares the device's storage and saves (a Continue on the live site can open a
game played there). NOTHING LEAVES IT: any `/test/` or
`/test<digits>/` path, and any https page that is not one of `PROD_HOSTS`,
answers no to `telemetryAllowed` — no telemetry, no feedback relay, no deck
sync, no board post (its games are not the players', and its build number
must not open a release on the dashboard before the release is real) — and
wears a TEST BUILD badge on the menus (`Screens.init`; a game hides it, it
sat on the build menu). A page from disk or a local server wears nothing.
**THE TEST PAGE IS A SANDBOX** (`CFG.TEST_PAGE`, `G.testPage`, the foot of
js/deck.js; tests/test-page.mjs — operator, build 149: "going forward, can you
set all resources in the test environment to 2,000 and give the full
compliment of cards. This speeds up testing things at all levels… Push
everything to test quickly so I can start testing. We can always do final
checks before pushing to production"). On a test build (`Backend.testSlot`)
a run FOUNDED there starts with `CFG.TEST_PAGE.res` (2,000) of every good,
never less than its own start package (`G.newGame`, after the package is
rolled; no RNG drawn; never the title's demo world; a loaded save keeps its
own goods), and the deck holds ONE OF EVERY CARD, dealt again on every load
(devOn's `?cards=all` deal, a `test` deck: no sync, no reports). That deck
lives under keys of its own (`Deck.KEY` 'neo-deck-testpage', `REAL_KEY`
'neo-deck-testpage-real', set right after `window.Deck = Deck`, before
anything reads the collection): dealt into the live keys it would stand in
the live game's slot, and the deal's first move (`dealAll` stashing the slot
under `REAL_KEY`) would have deleted whatever the live page had set aside.
The contract serves the repo under /test145/ and / on ONE origin, seeds a
live collection and a set-aside one, and holds both byte for byte through a
deal, a played card and a reload; at / the same seed starts with its package
and the player's own collection. The rival is untouched. Every future test
build gets it by itself: the rule is the page's path, not the folder.
**A TEST PUSH NEED NOT WAIT FOR THE FULL SWEEP** (the same ruling): run the
suites nearest the change, push the test page, and let the branch's CI run
behind it; anything red is fixed before the build goes to production, where
the green-sweep rule still binds.

**THE HUD'S MATERIAL IS A VECTOR** (index.html `:root`, operator 2026-10-29:
the plank tile "really basic… something that silently sits in the
background… clean, quality, higher pixel count"): `--wood-tex` is an SVG
data URL in the stylesheet — dark walnut with a long, faint grain from two
stitched `feTurbulence` layers — so the browser draws it at the screen's own
pixels from the first paint (it was a 64px canvas tile made by ui.js and
blown up 3x on a phone). The bars are OPAQUE `--hud-wood` lit from their
outer edge, and they carry NO backdrop blur — it re-blurred the moving map
under a 94%-opaque bar every frame. Where a bar meets the map it wears a
carved trim since build 214 (`#topbar::after`, `#bottombar::before`: a dark
line, two of gold, a dark line — the build 154 hairline, `--inlay` at 0.42,
was "a little subtler" for a bar of chips; the framed panels below asked for
the frame's own edge). The deck sheet and the aim bar read the same variable
and wear the same walnut.

**THE HUD IS BIG, DRAWN AND ONE MENU** (build 214 — a player's critique the
operator called valid: "the UI is too small and didn't catch the eye at all.
'Build' button is just a very small button at the bottom left corner of the
screen that I didn't even notice existed even as it blinked… fatigue from
trying to absorb informations from the screen since it's scattered, the
total resources gathered are on top of the screen, the amount of resources
needed are on the bottom of the screen, and they're all very small"; then,
with two mockups: "make things a little bigger make the icons for the
different resources unique to our game don't reuse any emojis… quality pixel
count… carry through a consistent style… the Settings page… carry that
through into the pause menu as well as into the overall game UI… collapse
the pause menu and the settings menu into a single menu"). **ONE PLATE**:
every control of the bars is the settings page's plate — its corner
(`--hud-chamfer`, the settings `--chamfer`), a face drawn by a `::before`
UNDER the content (the plate `isolation: isolate`), and a LIT amber face for
what is open or chosen (the map shown, the build card picked, the tier in
view). **THE PLATE IS CLOSED** (build 215 — the operator, on build 214's
stepped corners: "there's not anything in the corner… connect all the
corners… make the boxes a little lighter… fade in just a little bit more to
the background… but let you know that those are each separate
containers"): the corner is a 4px 45° cut and the rim a nine-slice vector
(`border: 8px solid transparent; border-image: var(--plate-rim) 32 / 8px
stretch`, index.html `:root`), so the dark edge and the gold line turn every
corner unbroken — an inset box-shadow rim is cut off by the clip and leaves
a gap, so a plate never wears one. The face is the `background`, laid
`border-box` under the rim, the top light and the foot's shade folded into
it as gradients (`--plate-face`: the bar's wood showing through it;
`--plate-face-solid` over the map; `--plate-face-lit`, `--plate-face-red`).
The quiet rim gilds its corners a little (the flourish the operator pointed
at on the build frame); `--plate-rim-lit`, `-red`, `-redq`, `-gold` (the Send
plate), `-thin` and `-line` (a small chip's: the cadence bar, a rank, a
readout — laid on an `::after` over the chip, since its own box carries no
border). ONE rim for every plate in the game: the HUD, the merged menu
(js/settings.js), the Load and Guide pages (js/pages.js — their `.plaques`
buttons wear it too, the carved walnut and its nailheads standing down
there), the board (js/board.js) and the title's vector plates
(`TitleScreen.notch` / `ring` / `gild`: the same cut, the lines drawn along
it). Regenerate a rim with the nine-slice's own geometry (96 units, 4 a CSS
pixel, a 16-unit corner; a line at d units in turns its corner d·(√2−1)
further in). **THE GOODS ARE DRAWN PICTURES**
(`assets/ui/hud/`, PNG8 made with PixelLab — since build 217 the operator's
own mockup icons, cropped from his drawing and redrawn crisp on transparency
at 128px (`edit_image_pro_flash`, the crop as the source), trimmed to their
ink: meat, logs, stone blocks, gold nuggets, a pair of villagers; the day's
sun and a moon in its style (an edit of the sun); the map scroll, the cards'
war banner (its "36" badge cut out of the crop by mirroring the banner's
left half), the gear; the armies' helmet, bow, horse and ship): no emoji is
shown anywhere in the HUD, and every one is drawn at or under its pixels at
3x — sized by HEIGHT (`width: auto`), since a trimmed picture is not square
and an `object-fit` box counts its empty side (deck-screens
`theChromeIsDrawnAtTheDevicesResolution` read the cards' 91px-tall banner
in a 34px box). They carry their own hand-kept `?v=` in index.html, ui.js
and deckui.js (res-* `?v=3`, day-sun/moon and map `?v=2`, cards `?v=2`,
gear `?v=1`): redraw one under its name and step it everywhere it is
written. **THE HEADER IS PART OF THE CIVILIZATION** (build 217 — the
operator, with a drawn mockup: "Eliminate the heavy rectangular frames… Use
subtle shadows, wood grain, aged bronze, and restrained highlights… a
consistent visual language of dark walnut, aged bronze, parchment, and gold.
Let the game world remain the visual centerpiece"): ONE warm walnut panel
(`--wood-tex` under a warm lift) framed by two thin aged-bronze double
trims (`--hdr-trim`, 6.5px) with a carved knot at each corner
(`--hdr-knot`, `-r`, `-b`, `-br`: one SVG, mirrored), its two rows parted
by a plank seam (`.trow + .trow::before`). NOTHING ON IT WEARS A PLATE —
the top bar left the shared plate rule; the build panel, the selection
panel and their chips keep it. Each good is its picture and its total in
a book serif (Crimson Pro, `assets/ui/crimson.woff2`, `--numfont`:
subset to basic Latin, weights 500-700, 21KB), five groups of one width on
the first row (the build 154 rule: `flex: 1 1 0`, content-wide where it
must be), 44px tall, their picture, type and gaps stepped down by width in
tiers MEASURED with the widest numbers the bar prints ("9,999", "99.9k",
"64/60": tests/hud-info.mjs noChipSpillsOnAPhone — re-measure if a group
changes); a total under 10,000 carries its thousands comma (`UI.fmtRes` →
`fmtFull`, as the mockup sets it: "1,954"). The second row: the DAY at its
left (a sun by day, the moon by night — `#rDay.night`, read off
`R.dayPhase` in `UI.refresh` — and "Day N" in the serif, both THE GOODS'
OWN SIZE, `--res-ic` and `--res-fs`, stepping down with them at every width:
build 220, the operator: "shrink the sun/moon and day text so it's the same
size as the icons and text on the top row… it looks off"), the map, the
cards and the ONE menu (`assets/ui/hud/gear.png`, `#hudNav`) at its right,
standalone pictures 44px square as drawn, so no invisible reach hangs round
them, and BETWEEN them (`#hudMid`) the saved armies and the running cards'
timers. A held control, or the map while it is shown, lifts a restrained
gold glow (a `drop-shadow`), never a frame. The cards' count is a dark oval
in a gold ring in the serif. **THE ROW STANDS STILL** (build 218 — the
operator, with a phone shot of two armies shoving the day right: "We don't
want to push the day to the right as you add armies… center the armies
between the day and the map, cards and setting button. Things should look
stable"): the day and the three buttons are the same size and in the same
place whatever else is in the row (army-groups `andNothingElseInTheRowMoves`,
deck-ui `andTheDayAndTheButtonsStandStill`); the row steps down BY ITS WIDTH
alone (≤430px the buttons 6px apart, ≤400px the buttons 40
wide and 4px apart, ≤382px 2px apart, ≤370px 37 wide and the day without its
word), never by what it holds — the old crowded-row `:has()` rules are gone;
on a 390px phone the room between holds two cards' timers with two-digit
days beside "Day 12" (deck-ui `twoRunningCardsFitAPhonesRow`). The armies and the timers are
centred in the room between (#hudMid's `::before` / `::after` grow, and take
nothing when it is full), and what does not fit gives way THERE alone: the
timers fold into a "+k" first (`DeckUI._fitChips`; `#dkTimers` shrinks 60
times faster), then the banners close up (44px apart down to 32, 30 at
≤382px). On a 390px phone that room holds three banners, or one banner and a
chip with its count (deck-ui `andTheBadgeIsWhole`), and three banners leave
the timers no room at all: they show nothing rather than half a button (the
one case where a running card is not seen on a phone). A desktop stands both rows on one line
(56px, no seam), the middle a fixed 196px so the day never slides there
either — a WIDTH, never a flex-basis alone (build 221, a player on Windows
Firefox: "There is no button": Firefox and Safari size the row from its
items' widths and ignore a basis, so the row came out 196px short and the
map, the cards and the menu stood past the right of the screen;
tests/desktop-layout.mjs §1b emulates their reading at seven laptop sizes). The cards' button is lifted over its row (`#deckBtn`
z-index 1); since build 217 its count stands clear of the menu, and
desktop-layout's control pulls the menu under it to prove the probe still
sees a cut. `--hud-top` is the bar's height plus 6 (108 on a phone, 62 on a
desktop): the toasts and the rival's wonder banner hang from its foot
(`--hud-top - 6px`), the framed minimap and its
toggle below it. **THE ⏸ IS GONE**: the gear opens the one menu, which
pauses; Space still pauses under the veil (`Feel.setPause`), and Escape
still opens and closes the menu. **THE BOTTOM** (`#bottombar[data-bm]`,
written by `UI.syncBottomToggle` alone): `closed` — nothing in hand, the
menu folded — is no bar at all but the BUILD BUTTON at the map's bottom
left: since build 217 ONE cohesive medallion (the operator: "Replace the
current awkward stacked icon-and-label treatment with one cohesive circular
medallion. Crossed hammers, subtle gold detailing, and a clear BUILD label…
about 25% smaller than the example"): `build-medal.png` IS the mockup's own
medallion — an aged-bronze riveted ring round a walnut face, two crossed
gold hammers, laurels, BUILD on its plaque — keyed off the drawing's grass
(the ring and plaque solid by shape, the laurels by a red-over-green key,
green despilled), 289x255 palette PNG with alpha, at 89x79 CSS px (a
quarter under the mockup's 121), within its pixels at 3x. No glow, no
ribbon, no plate: the box is the target, 89x79 as drawn and hit
(desktop-layout §3); the word is the picture's, and a clipped `.bmTx` span
carries "Build" for a reader (army-groups `closedMenuSaysBuild` reads the
text); `open` is the build panel,
a carved frame across the bottom with the BUILD banner on its top edge
(`UI.bannerSvg`), the settings page's corners (`SettingsPage.cornerSvg`)
and a 44px ✕ on its right corner (the cards start below its foot:
desktop-layout `butTheBuildCardsKeepEveryPixel`); `panel` a selection's panel
in the same frame with "▾ Hide"; `panelmin` "▴ Panel", a 44px plate where
BUILD stands. `#bmToggle` is the one control in all four (the journey rings
it) and is never `position: fixed` (the guide asks `offsetParent`). **THE
BUILD CARDS** are framed plates, tight (build 215 — "there's just a little
bit of space underneath the image… shrink down the entire build menu… make
sure that's tight"): the picture (50px, 60 on a desktop), the name in the
menus' caps in a two-line box, and the price RIGHT under it in the bar's own
pictures with a good the town is short of in red (`UI.costHtml`) — what is
needed reads beside what is had. **EVERY CARD IS ONE SIZE** (build 235 —
the operator, on a phone: "the watchtower name is too long and touches the
edges of the square, and the resources are too long for the bigger
buildings… make all [cards] the larger [size]… they don't look uniform";
desktop-layout §4): `--bw` wide (104px, 116 on a desktop), every part a
fixed size, so every card stands one height; a name keeps to 86px (96 on a
desktop) and wraps to a second line past it (a soft hyphen breaks
Watch-tower if it ever must, `UI.cardName`); the price is ONE line in
Crimson, the totals' own face — self-hosted and tabular, so its width is a
sum of what it holds (`UI.priceFit`, no layout read) and is the same on an
iPhone as in a test — stepping down a size (`.long`, then `.xlong`) past
`PRICE_ROOM` (88px: the War Camp's 350/250/150 and the trading post's
260/180/40 are `.long`); names and prices keep 6px off the rim. **THE
WONDER'S CARD IS TWO CARDS WIDE AND NO TALLER**: its picture beside its
words (the ribbon, the name, the price two goods to a line, the "% saved"),
stretched to the row's height — taller, it set the row's height and every
other card stood on a band of empty wood (the operator's screenshot, build
233). The row is `align-items: flex-start`. **THE MENU WEARS ITS OWN ART**
(build 215 — "create a stylized image for each of the buildings… close… we
don't wanna bait and switch the player… 25% more stylized, 25% nicer"):
`assets/ui/build/{key}.png` (the road and the wall by the tier they would
be raised at, `{key}-l{n}.png`; the monument this run rolled,
`wonder-{monument}.png`) — PixelLab dioramas, each made from the shipped
building's own PNG as its reference (the HUD's wood as the style image), the
building on a small island of grass, 128px masters Scale2x'd to 256px PNG8
(`MENU_ART_V`, hand-kept). `UI.wantMenuArt` asks for them 1.2 s after a real
world opens (`Screens.show('playing')`, never the demo or the boot), and
`UI.menuIconSprite` hands one back the moment it has landed — the live
sprite until then, and for any key without one. The panel, the placement
ghost and the map always wear the building's own art.
**A GOOD IN THE TEXT IS ITS PICTURE** (`UI.iconHtml` / `iconText`, `.ri`):
prices, panels, toasts and the chips' notes show the drawn goods; the emoji
stays in the text node, pushed out of a box that shows the picture, so a
reader, a copy and every test that reads `textContent` still read the glyph.
✨ is gold only before a number. **THE CARDS' SHEET WEARS THE BUILD PANEL'S
FRAME** (the CARDS banner, the corners, the ✕ on its corner the build
panel's own: 44px, its face SOLID over the map — build 219, the operator: "The
'x' should not be transparent. Match the [one] from the build menu").
**THE FIFTH TIER IS MYTHIC** (build 219 — the operator, on its tab running
past its plate: "Enlightenment is too long and overruns the space. Let's
rename to Mythic"): `Deck.TIERS`' name for the key `'enlight'`, which stays
the key (the saves, the cloud's catalog and every migration know it by it);
the CARD named Enlightenment keeps its name, and where these notes say "an
Enlightenment card" or "the Enlightenment tier" the player reads Mythic.
**ITS TIERS ARE TABS ACROSS THE SHEET** (build 215 — "I just don't like the
UI of clicking the different colors for the different card groups plus it
leaves a bunch of excess space on the left-hand side… a design update that
helps you navigate the card menu… get rid of some of the extra space at the
bottom… bring the whole card menu down a little bit"; `DeckUI._tierTab`,
tests/deck-ui.mjs `andEveryTabNamesItsTierAcrossTheSheet`): all five tiers,
highest first, edge to edge, each the HUD's plate with its gem, its count
and its NAME in its own colour (a desktop sets each on one line); one the
deck holds none of sits dim and shut; the tab of the tier in view is lit
(`_litTier`) and a tap jumps the row to it (`jumpTier`). The row carries no
heading of its own (a thin gold rule parts one tier's cards from the next),
the grip it never showed takes no room, and "Tap a card to look closer" is
gone: the sheet is 38px shorter on a phone.
**THE PAUSE MENU AND THE SETTINGS ARE ONE PAGE** (`SettingsPage` serves
`Screens.show('settings')` and `show('paused')`; tests/settings.mjs,
tests/feel.mjs `theMenuIsThePause`): opened from a game it is headed PAUSED
under the hourglass (`assets/ui/settings/tab-game.png`) and opens on its
GAME tab — Resume (the lit plate), Save game and Load game, the Guide, then
apart from them "Leave this game" (Main menu, Resign) and this run's
chronicle; from the title it is the Settings with four tabs and no Game tab.
The old pause menu's buttons are MOVED into it once (`SettingsPage.gameNode`)
with their ids and `Screens.bind`'s handlers, and the old `#scrPaused` and
`#scrSettings` markup stays byte for byte as the stand-down (title.mjs and
settings.mjs pin it by hash). Its back arrow, like Resume, goes back into the
game through `Screens.enterGame`. Audio is the first card of General now
(`soundCard`; `open('audio')` lands there). On the narrowest phones the tab
strip's plates take their own word's width (settings `itFitsAt320x568OverAGame`).
The journey's guide counts the build menu's right edge as OUTSIDE it, as the
browser's hit test does (`Prologue._resolve`): the wider cards let a smooth
scroll pass with the Dock card's middle on exactly that pixel, and a ring
there stood over the bar's wood (prologue
`andItsRingWasNeverDrawnWhereATapCannotLand`). The BUILD button stays at the
bottom LEFT, as the mockup has it; the research note (a right thumb reaches
the bottom right) was weighed and the mockup kept.

**A WORLD OPENS ON THE WORLD** (`Screens._enterNow`'s `firstOpen`;
tests/desktop-layout.mjs `aWorldOpensWithTheMenuAndTheMapFolded` — operator,
build 274: "start new games with the build menu hidden, and the map hidden.
It's too much when you launch the game"): a world this page opens for the
first time — a new game, a Continue, a Load, a journey game — opens with the
build menu folded to its BUILD button and the map folded to the top bar's map
button (`UI.setMenuCollapsed(true, true)`, `UI.setMiniCollapsed(true)`;
nothing selected or armed is touched). A Resume from the pause menu keeps
whatever the player had (`Screens._opened` already holds that world).

**THE SMALL THINGS SIMPLY WORK** (`js/feel.js`, `Feel`, tests/feel.mjs —
operator, build 211: "find 10 things in the game that you could improve,
refine, modify or update that would make the game experience feel higher
quality… small to medium in size, low risk… don't majorly change or
obviously break the game"). Ten pieces, each a PICTURE or an INPUT
CONVENIENCE: no rule reads them, nothing lands in S or a save, no RNG is
drawn (`Math.random` included — the file's source is held to it), and every
hook elsewhere asks `typeof Feel` (the window trap: `window.Feel` is set at
the file's foot for anything that asks it that way). `Feel.ON` false builds
nothing. **THE PAUSE YOU CAN SEE** (`Feel.setPause` / `playerPaused` /
`syncVeil`, `#pauseVeil`): the player's OWN pause — Space (the ⏸ button it shared went with build 214; the gear's menu pauses under its own page) —
dims the world's edges under a PAUSED plate (z 8, pointer-events none, under
every bar); a pause somebody else holds (the deck's sheet, a card in the air,
the Wonder's held frame, a load) wears none, and the veil forgets itself when
S.paused is let go or the world changes. **A RESUME KEEPS THE VIEW**:
`Screens.enterGame` set `R.cam.z = R.defaultZoom()` on every entry, so a
Resume from the pause menu snapped the zoom back; it now skips a world this
page already opened (`Screens._opened.has(S)`) — a fresh or loaded world
still opens at its own zoom (tests/desktop-layout.mjs). **THE KEYBOARD**
(`Feel.onKey`, on `document`, registered at the end of `UI.init`, so the
placement keys and the deck's Escape — which call `preventDefault` — run
first): arrows/WASD glide (`PAN_PX` screen px a second, easing in over
`PAN_EASE`, read in `Feel.tick` from `UI.refresh` every frame, paused or not),
+/− zoom about the centre (`UI.zoomAt`), Space pauses (a focused button is
blurred so Space never also presses it), Escape steps back one thing (a line
tool, an armed rally or sapper tool, the selection, then the pause menu; on
the pause menu it resumes), 1–9 a saved banner (`UI.selectArmy`), H glides
home and takes the hall in hand, B the build menu, M the map. Never with
ctrl/meta/alt, in an input, off the playing screen or while `Screens.modalUp()`
or the deck has the floor. **THE MINIMAP DRAGS** (pointer capture on `#mini`,
`Feel.miniTo`) **AND ITS FRAME FOLLOWS THE CAMERA** (`R.drawMiniView` /
`strokeMiniCam` / `_miniCamRect`, `R.miniCam`): the frame rides its own
transparent layer over the map (`#miniCam`, made in `R.init`, inside
`#miniWrap`, no taps), redrawn by every R.draw when the camera has moved
(never while the map is folded); the map itself still repaints twice a
second and the save's thumbnail lays the layer over its copy. **THE MAP IS
NEVER COPIED TO LAY IT**: the first cut kept a copy of the map without the
frame, and copying a canvas makes it rasterise its four thousand deferred
fills on the spot — a millisecond on every repaint, which is what Contracts
run 363 read in land.mjs `theWorldPassFrameStaysCheap` (2.7-2.8 ms against
its 2.5 backstop; build 210 read 1.1 here with the same probe, the copy
2.3, the layer 1.2). `onItsOwnLayerTheMapIsNeverCopied` holds both painters
to no `drawImage` / `getImageData`. **AN ALARM SHOWS WHERE** (`Feel.alarm` / `ping`,
from `Combat.hitBuilding`'s first-blow alarm): the map pings the spot (a red
ring in `#miniWrap`, at most four), a folded map glows its button
(`#mapBtn.alarm`), and the toast carries a `.tgo` button — the one part of a
toast that takes a tap (`pointer-events: auto`, an invisible reach) — that
glides the view there (`Feel.glideTo`: eased, a third to two thirds of a
second, landing at once under reduced motion; any press on the map takes the
view back). A journey world's quiet attack line (`Prologue.quiet`) stays
quiet. **A CURSOR THAT SAYS WHAT A CLICK WILL DO** (`Feel.intent` /
`cursorAt` / `setCursor`, a mouse only, at most every `CUR_MS`): a sword over
a foe with fighters in hand, an axe / pick / sickle over work a villager in
hand can take (the gather table and `UI.lessonOk`), a hammer over a site or a
hurt building of the player's, a crosshair while a rally or tool is armed, a
hand over anything that can be taken in hand, the plain arrow elsewhere.
Fog-honest (`G.visibleAt`; a unit dead-on by `R.unitHit` at 0.55, the tap's
own radius). The cursors are SVG drawn once into 1x and 2x PNGs behind an
`image-set()` (the `-webkit-` spelling where only it parses), the SVG data
URL until they decode. **HOVER TO READ** (`Feel.infoAt` / `mapTip`,
`#feelTip`, a mouse only): a pointer at rest for `TIP_REST_MS` reads what it
rests on — a unit's name (`Units.personName`) and health, a building's level,
health and crew, a tile's stock ("64 wood left"), a spent tile's next use —
and only what the player can see: in the fog's memory a resource tile says
"Last seen", in the black nothing. It goes when the mouse moves `TIP_SLOP`,
a press or a wheel lands, the pause veil rises, or the camera moves under a
still mouse (`_tipCam`; the rest clock starts again). **THE BUILD CARDS
EXPLAIN THEMSELVES** (`Feel.cardTip`, a mouse over `#buildmenu .bbtn`): the
def's `desc`, and what it still waits on ("Needs Town Center Lv 2", or "Still
needs …" from `Bld.shortfall`). The descs were shown nowhere before, and five
were wrong under the worked-ground rule (a farm "thrives beside fertile
soil", a camp is "built near forest"); they now say where each really stands.
**THE BAR POINTS AT WHAT IS MISSING** (`Feel.short` / `popFull` /
`flashChip`, `.res.short`): a refusal for goods flashes the chips of the
goods short and names the shortfall ("Not enough resources: still needs 50
food") — the build card, the train, upgrade, gate, bridge and heal buttons,
the sapper's fee and the placement ✓ alike; `Bld.canTrain` carries `cost` and
`short` (and `code: 'pop'` for a full town, which flashes the people chip),
`Bld.canUpgrade` carries `cost`, the `why` words unchanged. **A VILLAGER HAS
A NAME** (`CFG.NAMES`, `Units.personName`): the player's villagers only
(never the rival's, a soldier or a ghost), from a list by sex, a hash of the
world's seed and the unit's id — the same through a save and a load, nothing
stored or rolled; her panel's title is her name with her kind beside it
(`.pkind`), and the mortality line says who died (`cause.said`: every
`CFG.DEATHS` line opens "A villager", replaced by the name; `cause.line`
stays the table's). **A BOAT LEAVES A WAKE** (`R.drawWakes`, `R.WAKE`, in the
unit pass right after the living water): a hull under way trails a fading
foam V from its waterline, two arms widening as they age, broken into dashes
by a hash of each point's own stamp, a churn just behind; sampled as the hull
MOVES (a hull at anchor lays nothing, a jump resets it), each arm drawn only
on water tiles the player SEES, clipped to the board, smooth at the device's
resolution; render state (`R._wakes`, a Map by unit id) forgotten with the
hull and by `R.onNewGame`, never in a save, and two draws at dt 0 move
nothing. And the double tap's toast says "3 axemen" (`UI.plural`).

**AND THE SMALL THINGS ARE THOUGHT THROUGH** (build 212, `js/feel.js` beside
build 211's pieces, `R.barBite` / `drawMarkTile` / `drawRallyFlag` /
`drawSeamGlints` / `drawFireflies`, `Bld.goNews`, `Screens.PREP_TIPS`;
tests/feel.mjs §11–20 — operator: "Give me 10 more refinements under the same
structure, focus on small refinements and tweaks that make the game feel high
quality, intentional and thoughtful"). Build 211's rules hold: a PICTURE or an
INPUT CONVENIENCE, no rule reads it, nothing in S or a save, no RNG (a glint,
a firefly and a mark are functions of the clock and a stamp or a tile hash,
so two draws at one moment are one frame), every hook guarded on its own line
(`typeof Feel !== 'undefined' && Feel.x` — `everyHookAsksForFeelFirst` greps
for it, comments included). **EVERY ORDER SHOWS WHERE IT LANDS**
(`Feel.markOrders(was)`, from the canvas pointerup beside `G.noteAct`, read
off `UI._orderSnap`'s before and after, so every tap and drag branch is
covered without touching one): the first unit whose order changed answers
`Feel.markOf(u)` — a foe it was sent at (a unit, a building, a span) is rung
in rust, the works, station, tower or own hull it was sent to in gold, a
resource tile or a shoal on its tile, a walk's end twice (a ring landing from
wide, a second behind it) with a small gold pin in its middle
(`R.drawMarkTile`), the walk nearest where the finger lifted; one mark at a
time for `MARK` (0.8–0.85 s), a tile's ring laid back under what grows there
(the guide's tile ring rule) — and a work party's one order (build 213) rings
every distinct work it landed on with it (`m.more`, each `MARK_STEP` after
the last, the mark's life lengthened to match). `UI.moveFlash` is still set (drag-move reads
it). **A WORK'S HANDS, AND A HAND'S WORK** (`Feel._crewRings`, asked by
`ringsFor` before the mark, which overwrites it): a player building in hand
rings the hands working it (work, build, a tower's bows) in a quiet ring
(`CREW_A`, calm, no glint); one unit in hand rings what it works, or the foe
it marks in rust (the unit pass draws only what the player sees, so a foe's
ring is fog-honest by construction); none while a placement is armed. **THE
HEALTH BAR SHOWS THE BITE** (`R.barBite`, stamped by `Units.damage` and
`Bld.damage`, `R.BAR_BITE`): what a blow took stays a pale chunk on the bar
for `hold` (0.32 s), then drains at `drain` (1.1 of the bar a second); the
stamp is a WeakMap keyed on the thing, and `R.bar`'s one new argument is
`who` (a call without it draws the old bar byte for byte; `Lookout` passes
its man). **THE RALLY FLAG FLIES** (`R.drawRallyFlag`, for the yard in
hand): a pole planted with its own shadow, a swallow-tailed pennant in the
tribe's dye waving in the wind, a gold finial, and a marching dash line from
the yard; at the device's pixels, clipped to the board (pinned with a control
that finds it in the black with the clip stood down — `Units.rallyPoint` adds
half a tile, so a test rally sits half a tile higher than its foot), still
under reduced motion. **GOLD SEAMS GLINT** (`R.drawSeamGlints`, `R.GLINT`): a
four-pointed star winks now and then on a seam the clan SEES, each seam on its
own rhythm off its tile hash; never under a mine, in the fog or the black.
**FIREFLIES ON A DEEP NIGHT** (`R.drawFireflies`, `R.FIREFLY`): once the
night's tint passes `k` (0.3), at most `max` (36) drift and blink over grass
in sight beside a wood, the water or a field (one tile in `every`, 4) — a
soft glow round a hard core at the device's pixels, clipped to the board. A
loop over the view's tiles takes `R.viewTiles()` FLOORED and CEILED: its
bounds are fractional, and a fractional index reads nothing. **THE THING YOU
WANTED, READY** (`Feel.short` remembers a build card, upgrade or training
refused for its goods; `_wantCheck` every `WANT_CHECK_MS`): the moment it can
be paid a note says so once ("Enough to build a farm now.", "…to raise the
Barracks to Lv 2 now.", "…to train an archer now.", with a way there when the
yard is off the view) and its card or button glows gold for `READY_MS`
(`.fkReady`: three soft pulses, a steady rim under reduced motion); let go
when it is done another way (one more of it stands, the level moved, one of
that unit queued), the world changes, the run ends or `WANT_MS` (5 min)
passes; SILENT in a journey world (Mira's one voice). **NEWS OFF THE VIEW
SAYS WHERE** (`Feel.goThere`, `Bld.goNews`): a work finished or raised a
storey, a soldier out of the yard (the folded line too) and a villager left
idle by a felled grove or a fished-out shoal, toasted for something
`UI.inOpenBand` puts under the bars or off the view, carry the alarm's `.tgo`
button that glides there; on the open view they carry none. **MORE KEYS**
(`Feel.onKey`): `?` shows every key on a plate (`#feelKeys`, put away by `?`,
Escape or any press), the full stop takes the next idle villager in turn
(`nextIdle`: by id, the view glides to them, "Nobody is idle" when nobody
is), and Escape steps back off the shell pages (`shellEscape`: Load, Guide,
the board, New Game and Settings press their own back; the draft closes its
help first); the card announcement and the reward screen keep theirs. The
pause veil's line names `?`. **THE LOADING PLAQUE** (`Screens.showPrep`):
walnut and gold, Cinzel caps, a gold bar in a dark groove, and under a
hairline one TIP from `PREP_TIPS` (the next each load, `neo-prep-tip`, and
every `PREP_TIP_MS` while it stands; a mouse and keyboard add the keys tip),
none in a journey world; `#prep`, `#prepBar` and `#prepFill` keep their ids
and their meaning.

**THE SMALL THINGS, SWEPT** (build 254 — operator: "QA the game and find 20
existing animations, features or designs that look off and fix them… things the
highest number of people will see"). Two QA passes (the shell screens; an
ordinary early game) and what came of them, each a picture or a word, no rule
moved:
- **THE FIRST HALL IS REDRAWN** (`assets/buildings/tc-l1.png`, master in
  `assets/masters/tc/`): a great roundhouse under layered thatch, a carved stag
  post at its door where a cross stood; its catch and blaze strips are the old
  fire laid over the new hall (only the flame, ember and char pixels kept), and
  `R.SMOKE_AT.tc` level 1 is its smoke hole. **THE LEVEL 3 HALL'S STAGES**
  (`tc-l3-b1..b3`) are edits of the finished hall on its own 256 canvas, so
  `R.blitStage` lands them on the finished rect; the old b2 was a flat elevation
  stretched into the footprint.
- **HEARTH SMOKE IS SOFT** (`R.drawHearthSmoke`: round wisps, a halo and a core,
  never `fillRect` squares) and the old spawner at the foot of `R.draw` feeds only
  the first hall's dooryard wisp — it put a second column in the middle of every
  hall.
- **A SITE'S BARS** (`R.bldHpBar` / `siteProgBar`): a site's health is measured
  against `Bld.siteStartHp` and shown only once it has really been hit, at its
  own foot (against its finished health every site wore a bar, on its northern
  neighbour's doorstep); the gold progress bar is drawn after the tall wood is
  laid back, so a crown never hides it.
- **THE PANELS SAY IT ONCE AND PLAINLY** (`UI.daysLeft`: every days-left line
  one rounding; a greyed train button names its yard's level, "Needs Lv 2 ·";
  `UI.upgradePrice`: a refusal for goods shows the price with the goods short
  in red, `.bc.short`, and `upgradeShortSig` rides `panelSig`; an idle station
  says "(once worked)" beside its rate, never a rate beside NO WORKER), the
  mouse wheel scrolls the build row, the pause plate names Space (the ▶ is
  gone) and game 1 hides the empty bar a BUILD banner sat on
  (`body.pro-nobuild`).
- **THE STATION'S HANDS** stand at its sides (above), **THE LODGE'S** hang the
  hides (`unitPose`: `reach`, never the woodcutter's axe), and **A BERRY BUSH OR
  ORCHARD PIECE THAT OVERHANGS ITS SLOT IS SLID INSIDE THE TILE** (`fertPiece`)
  rather than dropping to the procedural bush and its floating shadow bar.
- **THE SHELL**: Settings over the title stands on the night
  (`Screens.nightBehind`), a Settings row whose button would crush its words
  wraps (`.sxWrap`), the wide reward screen's row stands `--gap` off the banner
  (its run met the ribbon's tail on a laptop) and its played list wears the
  menus' caps, the Marketplace's held card stands in the middle of its room
  (`justify-content: safe center`), the Guide's pages hang from the top so the
  medallion never moves as they turn, the announcement's two prizes stand on
  one line (`align-items: flex-start`), the loading plaque wears the plate rim
  and corner, and the trial and draft screens wear the menus' gold caps and
  the plate on their back and help buttons, the back in one corner on both.

**THE HUD'S NUMBERS TELL THE TRUTH AND EXPLAIN THEMSELVES**
(`UI.incomePerDay` / `handRate` / `smoothNet` / `chipNote` / `idleNote`
beside `UI.refresh`; tests/hud-info.mjs, PX-19, PX-18, PX-08, PX-56). **THE
FOOD RATE IS THE NET** (`rFoodNet` printed the upkeep alone): what the town
is SET to bring in less `Units.foodUpkeep('P')`. **IT RIDES THE NOTE, NOT THE
BAR** (operator, build 154: "remove the food icon that tells you how much
food is being consumed. But show it if clicked… we still have to show the
food stat, we just hide the addition of the food being consumed"): the food
chip's note says it ("Food 1,401: +35 a day.", U+2212 for a fall, then what
comes in and what is eaten, and when it falls "At this rate it runs out in
about N days."), and the chip's accessible name carries the smoothed figure;
the bar prints no rate at all. **THE NUMBER IS THE WARNING**
(`UI.foodLow`, `LOW_DAYS` 10 — about a hundred seconds): `#rFood` turns red (`.low`) when the store will
run dry within LOW_DAYS at the smoothed rate, and in a famine as before (mouths
to feed and an empty store, or the famine warned) — a falling larder with
weeks in it stays plain, so the red is news. `UI.incomePerDay(res)` is the ONE
sum the note and the warning share: every hand sent to gather or fish at
`Units.workReport`'s rate, counted from the order on (`handRate`, pinned
equal to workReport's own once the hand arrives), so an order shows at once
and a step between two tiles never reads as a loss; every fishing boat the
same way; every finished work by the very expression `Bld.dailyProduction`
pays; plus `Cards.dailyExtras`. A kill's meat and a card's goods are gifts,
not a rate. It is READ-ONLY: no write to S, no draw from any RNG. **Change
dailyProduction's expression and change incomePerDay's with it** — hud-info
judges the notes against the real daily lump. **And it is ONE PASS** (the
build 128 review, PERF-01, hud-info §1b): it runs four times a second, so it
groups the station crews in the walk the hands already take and builds the
homestead map once for every farm (`Bld.workersActive(b, list)`,
`Bld.homesteadMult(b, map)` — the same rules, handed what the caller just
built); asked per station they cost a unit scan and a whole house × farm
rebuild apiece, superlinear in the towns that farm the most. The map is
still derived on every call and never kept. **It does not flicker**: an
exponential average in GAME time (`NET_DAYS` 0.5), UI-local in a WeakMap
keyed on the world, never saved; a paused world holds it, and a new world or
a load starts it at the sum itself (hud-info: its sign agrees with the real
larder on 60/60 rising and 10/10 falling days, and the red never flickers).
**EVERY CHIP ANSWERS A TAP** (the four goods, the tribe, the day; `data-chip`,
role=button, a name that carries its number; Enter and Space too, and a click
leaves no focus behind) with a note in the rules' own numbers, a full town
told only the step that can really make more. **ONE ROW HOLDS WHAT THE TOWN
HOLDS** (build 154: "move the population stat to the same row as the other
resources… remove excess empty space on that row and try to balance out
population stat and all resources"): food, wood, stone, gold and the people
are five chips on the first row (`#rPopChip` moved up from the second), of
ONE width — `flex: 1 1 0` with `min-width: auto`, so a chip whose number needs
more takes it and the rest share (flex-grow stays 1 — desktop-layout reads
it) — capped at 150px and centred where a wide phone has room to spare; the
narrower phones step the type, the icon and the padding down rather than clip
a number. **THE ICONS ARE DRAWN** ("increase the pixel count… right now
they're fuzzy blobs"): meat on the bone, a stack of logs, a block of stone,
a heap of gold and a pair of villagers — inline SVGs in the markup at build
154, drawn pixel-art pictures since build 214 (`.ric` imgs, `data-ic`,
`assets/ui/hud/res-*.png`; **THE HUD IS BIG, DRAWN AND ONE MENU**) — where
they were 8x8 sprites stretched to 15px; the deck's flying goods and the
journey's first harvest clone them (`DeckUI._spray`, `Prologue.fly`;
`Sprites.icons` stays for the procedural asset slot alone). **A NUMBER SHORTENS DOWN, NEVER UP**
(`UI.fmtRes`: "when resources get to higher numbers… decimals and 'k'"):
exact to 9,999, then 12.4k, 123k, 1.2M (whole-number division, floored, five
characters at most — 12,450 reads 12.4k, never a price it cannot pay), and
the note says the whole number (`UI.fmtFull`, "12,450"). Nothing spills at
320 with every chip at its widest; no two top-bar hit boxes may overlap,
three army banners included (probed on a 1px `elementFromPoint` grid). **A SPENT TILE
IS NEWS** (`UI.idleNote`, from `Units.update`'s two "villager idle" lines:
the spent tile and the fished-out shoal): the world's first is a NOTE naming
what ran out, then one every five game days at most, ONE gate for all
resources; every line still goes to the chronicle, and a note the toast
rules hold or collapse still spends the gate. The idle badge did not ship,
and the fishing boat's "fished out" line is untouched. The words: the
Guide's famine rule (soldiers desert, villagers keep working), the live
Settings page's music line (the stand-down screen pinned by settings.mjs's
hash untouched), and `UI.plural` for a party ("Axemen").

**The desktop layout** (`tests/desktop-layout.mjs`): `R.minZoom()` — derived
from the live viewport and the map — floors every zoom (clampCam and the
pinch), so the world always covers the window; `R.defaultZoom()` opens a
run at 1.7 on a phone and 1.25 on a wide window (a played game used to
inherit the title demo's leftover), set in `Screens.enterGame`; at ≥900px
the five chips (the goods and the people) are capped and spread evenly and the build menu
centres via auto-margin pseudo-elements (`justify-content: safe center`
is dropped by Chromium); below 900px nothing changes. `boot.mjs` reads the
splash as a fixed slice of the SOURCE — a long comment inside the element
pushes the `<picture>` past it.

**A PHONE'S CONTROLS HIT AT 44 PX, AND LOOK IT** (tests/desktop-layout.mjs
§3, PX-14; build 214): PX-14 hung INVISIBLE reaches round a 22px folded
build tab and 34x34 Pause and Menu buttons. Since build 214 the folded build
menu is the BUILD button, 84px square, and the top bar's buttons and the
folded panel's tab are 44px tall AS DRAWN, so the drawn box IS the hit box
and no reach is hung on them (§3 holds hit = drawn, a tap 12-16px above the
BUILD button for the world, and the open panel's ✕ off every build card,
with a probe that pushes the ✕ over the card under it and must see the
theft). §3 measures the hit box as a finger meets it, `elementFromPoint` on
a whole-pixel grid reaching 24px past the drawn box. An OPEN control takes
no pixel beyond its drawing: a tap that selects a unit lifts the panel, and
the tab with it, under the finger, and the click that follows the touch
landed on an open tab's reach and hid the panel it had just opened (the
control check gives the open tab a reach and must see the click taken). The
deck's count badge stays whole beside the menu (the deck button lifted,
`z-index: 1`; §3 lifts it further and must see nothing change, and drops it
and must see the ring cut). The minimap's fold, still drawn 30x30, keeps its
invisible reach into the gap under the map, never onto it, 10px down and out
to the screen's edge (44x44). **"IS THIS TAP ON THE WORLD?" IS ASKED OF `elementFromPoint(x, y)`**, never
of a drawn rect: no reach lies inside one.

**The muster horn** (`tests/muster-horn.mjs`): the Town Center's lever, and
the same bargain the gate makes — one tap and the whole workforce downs tools
and runs for the hall, one tap and every one of them goes back to the exact
job it was called off. Sheltering already existed; **putting them back was the
laborious half** — twenty hands, tapped one at a time, onto the plots and
stands they had just left — and that is the half this adds.
**THE INTERRUPTION REMEMBERS.** `u.post` (in every save; absent means none, so
a pre-horn save needs no migration) is stamped in exactly two places, both of
them "the work was interrupted": `Units.damage`'s villager flee branches and
`Units.soundHorn`. It is deliberately NOT written by every `assign*` call — a
post recorded the moment the tools go down IS the last real order, so there is
nothing to keep in sync and nothing to clear when the player gives a fresh
one. `rememberPost` refuses to overwrite with a flee/garrison task
(`Units.POST_TASKS` is the whitelist): a villager frightened twice must still
remember the seam it was working, or the promise evaporates in a long raid.
**And BACK TO WORK never yanks anybody off a job** — `Units.backToWork` moves
only hands `Units.offDuty` calls off duty (idle, fleeing, sheltering), which is
also what makes a stale post harmless: it is never read, and the next
interruption overwrites it. That one rule is what lets the post live in ONE
place instead of being cleared at a dozen order sites.
**Every road home is validated** (`Units.returnToPost`): the camp may have
burned, the stand may have been felled by somebody else, another hand may have
taken the last place on the plot. A post that no longer exists is not an error
— the villager stands down where they are, which is what an honest "there is
no job there any more" looks like. **The sheltered carry theirs inside**: a
villager who reaches the hall leaves `S.units` entirely, so the post rides on
the `S.garrison` entry and comes back out with them.
**The panel offers only what can act** (the army-groups rule):
`Units.hornPending` is how many hands a back-to-work would actually MOVE — the
button's own gate — and `hornPosts` how many have a job to go back to, which
is what the label may promise (`UI.hornBackLine` is its one writer, shared by
the render and the in-place refresh, and `hornPending` rides in `panelSig` so
the button appears and vanishes without a reselect). VILLAGERS ONLY, the line
`Units.canBanish` already draws — an army has its own stances.
**The horn is heard, not just obeyed** (`R.startHorn` / `drawHorns`): three
widening smooth gold rings over the village, clipped to the board (they were
hard pixel dots, and drew in the off-map black, until the 2026-10-27 effects
ruling — `theHornsRingsAreSmoothLightNeverInTheBlack`), plus `R.startle`, so
sounding it throws
every bird in the valley up. Render state only, cleared in `R.onNewGame` — the
`R.collapses` rule.

**The Ancient Wonder** (`tests/wonder.mjs`): the SECOND way to win, and the
only one that isn't a war — raise the monument and the run is yours. **Ten**
monuments live in `CFG.WONDERS` with a drawing each in `Sprites.wonders`; ONE
is rolled per run by `G.rollWonder`, hashed off the SEED STRING and **never
off `S.rngState`** — a draw from the run's own RNG would shift every roll after
it and re-deal a seed's cards. `G.setWonder` then points the single `wonder`
building key at it (name, blurb, artwork via `Sprites.useWonder`), so the build
menu, the panel, `R.bldSprite`, the burn variants and the ash silhouette all
find it exactly where they find every other building's art, with no special
case. **3×3 — the only one in the game** (the hall is 2×2, everything else
1×1); 15,000 each of food/wood/stone plus 4,000 gold, and 45 days to raise,
over four times the level-3 hall. **Last in `UI.MENU_KEYS`**, because it is the
end of the game. **THE WONDER IS CALM'S ALONE, FOR BOTH TRIBES**
(`G.wonderInPlay()`, which reads `CFG.MODES[m].wonderMenu` — operator, on a
day-484 Hard save the rival won by monument: "Should only be possible on
Calm"). It used to be the menu alone that asked the mode, so once the rival's
race was made real (the fresh-budget fix and the inner market, below) a rich
chief on Moderate or Hard laid one from day 350. Now ONE predicate answers
for everyone: `UI.wonderOffered` shows the button by it, `Bld.canPlace`
refuses a monument by it for EVERY owner (code `'mode'`, "The Wonder rises
only in Calm worlds." — so no path, a card's included, can raise one), and
`AI.maybeWonder` asks it FIRST, before a roll is drawn; the Calm savings jar
asks it too. **A save carrying a rival site off Calm has it CALLED OFF at
load** (`G.loadJSON`, before the first paint): what the chief PAID goes back
to its stores (`b.paid`, `Bld.cancelRefund`'s rule — the chief's own scaled
bill for a pre-`paid` save, never the list price), its builders are freed,
its ghost leaves `S.map.seenB`, the ground is left clean
(`removeToRuin(b, true)`), the jar is dropped, no roll is drawn, and a note
says so. A finished run is a told story and is left alone. Flipping the flag
on another mode is still the whole change needed to offer it there. Its art is authored at **192px on a 96-cell
grid** (`tileW`), which is the same one-cell-per-screen-pixel density every
other building has, over nine times the area; megaliths wear the warm
weathered `rock` ramp and dressed masonry the cool `stone` ramp, and every
monument stands on the tile's front edge (`WGY`, fine row 84 of 96) like the
fortifications do. The **work site** gets two shared raising stages
(`misc/wonderBuild1/2` — every wonder is raised by the same masons) and then
the MONUMENT'S OWN ART under `misc/wonderScaffold` for the last third, so a
45-day build is not 45 days of looking at a building site.
**A wonder cannot be built in secret** (same test): `Bld.place` reveals it to
the other side the day the ground is broken and sets `S.ai.wonderAlarm`;
`AI.wonderWatch` → `stormTheWonder` then throws every soldier within
`CFG.WONDER.alarmR` at the works — before the day's spending, so the alarm can
never be crowded out by a spent macro-action budget — and `Combat.aiRaidSeek`
carries a top-priority branch that puts a raider on the works over any other
target once it is within reach (placed AFTER "engage what's in our face", so
the column still defends itself). A site starts at `Bld.siteStartHp` like any
other, so it CAN be broken: holding the ground is the price of the peaceful
victory. The rival may raise one too — on Calm, never before its
`aiWonderDay` (330; `CFG.WONDER.aiDay` 350 for a mode that names none), via
`AI.maybeWonder`/`plotWonder`, which takes `AI.plot`'s reachability and
wall-line clamps across the whole 3×3 footprint.
**The marvel** (same test): finishing it does NOT snap to a score screen.
`G.wonderRaised` pauses the world, settles the camera on the monument and
holds the frame for `CFG.WONDER.marvelMs` (7s) with the monument's name across
the bottom (`R.drawMarvel`), and only then calls the run. The caption measures
`#topbar`/`#bottombar` itself — `R.topReserve`/`bottomReserve` are learned
lazily elsewhere and are still 0 in a fresh session, which draws the caption
underneath the build menu where nobody sees it. A finished wonder keeps a slow
golden radiance and drifting motes for the rest of the run (`R.drawWonderShine`).
`R.marvel` and `G._marvel` are render/flow state and NEVER reach a save (same
rule as `R._fighting`); `S.wonder` does, and legacy saves backfill it from
their own seed. The rival finishing one simply ends the run — no held frame,
the defeat scene has its own staging.
**The held frame is a beat, not a gate** (`G._marvelEnd`, wonder.mjs
`aWonderWinIsCalledAtOnceWhenThePageIsHidden`, build 161): a page hidden in
the 7 s ends the run on the spot — killed in the beat, the crash net held a
finished Wonder and no victory, and nothing ever called it again.
**Two traps this cost, both the same trap**: `G` and `Sprites` are script-level
`const`s, so `window.G` and `window.Sprites` are **undefined** — only `R`,
`Assets`, `Cards`, `Backend`, `Screens`, `Terraform`, `Score`, `Defeat` and
`VictoryArt` are actually put on `window`. A `window.G &&` guard silently
disables whatever it guards.

**THE CALM TRUCE** (`tests/calm-peace.mjs`): a Calm run starts at PEACE with
the rival — the mode's whole promise is that a player may skip the war and
race for the Wonder. `S.peace` (set from `CFG.MODES[mode].peace`, in every
save; a pre-truce save backfills FALSE — the truce is a new-run promise,
never something a mid-war save wakes up inside) gates ONE predicate:
`Combat.hostile('P','A')` is false while it holds, and since unit
acquisition AND tower fire both funnel through it (`hostileUnits` /
`hostileToBld`), neither tribe's units, hulls or towers auto-engage the
other — in EITHER direction, because the player's own towers must not start
the war the player never ordered. Explicit orders don't ask the predicate:
they END the truce instead — `G.breakPeace()` fires from every player
attack-order path (the four unit-attack tap/drag sites in ui.js,
`Units.orderAttackBuilding`, `orderAttackBridge`) plus a damage safety net
in `Units.damage`, logs plainly at every difficulty, and is permanent.
Barbarians and the wilds sign nothing — camps, waves and wolves behave
exactly as always, on both tribes.
**THE MILITIA WAS THE ONE LEAK** (a real day-4 save, same test): the rival's
townsfolk-militia pair — `Combat.townUnderSiege` and the villager-militia
acquire — read "player military near the hall" through two hand-rolled
`o.owner === 'P' && isMilitary` checks that never asked `hostileUnits`, so a
rider merely RIDING PAST the rival hall at peace read as a siege, the
villagers took up arms and stabbed it, and the damage safety net then
declared the truce broken BY THE PLAYER. Both sites now share ONE predicate,
`Combat.militiaFoe(o)`, whose P case asks the peace-gated `hostile('A','P')`
funnel — barbarians still raise the militia, and at war it rises against the
player exactly as before. Never hand-roll a cross-tribe hostility check
anywhere; ask the funnel. Three AI decision reads took the same gate so a
visiting soldier doesn't distort peace behavior: `workTheLand`'s gather-flee
(rival workers no longer scatter when a player scout trots by), `assess`'s
hall-threat count (a visitor must not flip the chief to DEFEND and stall the
wonder race), and `learn`'s hit-direction memory (a peaceful ride-past is
not "where we are hit").
**The chief at peace never postures for war**: `choosePosture` short-circuits
to REBUILD / DEFEND (barbarians still come) / EXPAND, so PUSH and PRESSURE
are unreachable; `stormTheHall`, `secondFront`, `wonderWatch` and the harass
block carry explicit peace gates. The wonder alarm is KEPT while gated — if
the player later breaks the peace, the works are known ground.
**And it RACES for its own Wonder** — the rival winning by monument is the
peace run's clock. Four levers make the race real rather than theoretical:
(1) `CFG.WONDER.aiCostFrac` (0.12) — the rival's per-hand economy could
never pay the player-scale 15k bill; its bill is FOODLESS (a live town EATS
its food, so a food term made the race land anywhere between day 330 and
460 across sims of one seed) and STONE-LIGHT (×0.35 — stone is the map's
one finite resource and the chief's seams are spent by day 300).
(2) THE WONDER JAR — from 60 days before its gate (later starves TC3) a
peace chief runs the hall-tier reservation for the monument
(`ai.goal.wonder`), ordinary upgrades stand down (they pay with plain
`canAfford` and would eat the jar forever — the Trading Post alone is
exempt, its upgrade multiplies the caravans filling the jar), and WONDER
CARAVANS buy the worst shortfall with gold. (3) `MODES.calm.aiWonderDay`
(330) pulls Calm's gate below the global `WONDER.aiDay`. (4) **`maybeWonder`
runs on the FRESH action budget** — it used to run before the day's
`ai.acts` refill, asking with yesterday's leftover budget (usually zero), so
the day-350 gate was a door that never opened in a live game on ANY mode.
**The countdown is the warning**: the site is revealed to the player the day
ground is broken (`Bld.place` → `_revealCampToFoe` + the standing log line),
and `UI.tickWonderWarn` pins a `#wonderWarn` banner with the days of work
left until the works finish or fall. **FEW WORDS, AND IT FITS** (operator:
"the wonder banner is cut off… Less words, make sure it fits in screen"): it
was a sentence set centred and unwrapped — 511px on a 390px phone, both ends
off the glass, over the minimap and the toasts. It reads "Rival's Wonder: N
days left", HEADS the toast column (left, under the top bar, the cinema
bar's step included), never wider than `min(66%, 100% − 130px)` so it clears
the minimap, wraps rather than runs off, and the toasts step down below it
(`--ww-h`, measured by the tick, read by `#toasts`); calm-peace §7 measures
all of it at five sizes. Verified: a 400-day passive calm sim
holds peace with ZERO cross-tribe engagements, EXPAND throughout, ground
broken ~day 361 and the countdown live — the finish lands "around day 400".
**THE INNER MARKET MOVED THAT CLOCK, DELIBERATELY** (see **Rival strength**):
the market pays the wonder jar's shortfall like any other savings goal, so a
peace chief now breaks ground on `aiWonderDay` (330) ITSELF rather than
saving another month past it, and finishes near day 375 — which is the
design's own floor (the gate plus the monument's 45-day raising), not a
number that can drift lower. The PLAYER'S warning is unchanged, since it is
the build time: ~45 days of countdown either way. Re-measured on a passive
calm run: peace held end to end, ground day 330, finished day 376.

**The seam is CLAIMED, not built** (`tests/gold-mine.mjs`): the Gold Mine has
no button in the build menu (`CFG.BUILDINGS.mine.noMenu`, and `UI.buildMenu`
skips any `noMenu` key so the flag and `MENU_KEYS` cannot disagree). You walk a
villager out to a seam and the works go up around them for NOTHING — the price
is the journey and holding the ground. `Units.assignMine` sets a `'claim'`
task; the works are raised only when a hand actually ARRIVES
(`Bld.claimSeam`), because claiming on the order would let a tribe stake every
seam on the map from its own doorstep. On arrival the claim becomes an ordinary
`'work'` task, so production, the work line, the panel and the pick-swing pose
all see the same station every other plot is. Tapping a seam with a villager IS
the order (`UI.handleTap`, after the gather branch — a seam is in no `GATHER`
table so the two can never contend), and an unclaimed seam tapped with nothing
selected sends an idle hand, like a resource tile.
**And the LEVEL BELONGS TO THE SEAM** (same test): clear the hands off a mine,
put your own on it, and you inherit whatever it was raised to — an L3 shaft
somebody else paid sixteen days for. Ownership flips only when the holder has
NOBODY left on it (`Bld.mineHands` / `canClaimSeam`), so you cannot walk up and
take a manned mine; you take the ground first. Which is why **the works are not
a target at all**: `Bld.attackable(b)` is false for `mine`, both of combat's
target funnels (`Combat.nearestBuilding` / `nearestReachableBld`) skip it, the
`tBld` branch drops an unattackable target as a backstop, and `Bld.damage`
refuses. A raid that could raze the shaft would DESTROY the level rather than
win it, and "the level is agnostic to the team" would be a lie. The rival plays
by every one of these rules — `AI.maybeMine` sends a VILLAGER (fog-honest, never
before `CFG.GOLD_SEAMS.aiDay`), and `AI.plotMine` prefers an unclaimed or
newly-unmanned seam over one it already works.
**A transparent-floored terrain MUST be in `GROUND_GRAIN`** (same test): the
seam's sprite is authored on a clear floor like every other resource node, and
`R.drawTile` only paints grass under terrains in that set. Left out, the tile
falls to the plain `drawImage` branch and shows the BARE CACHE CANVAS, which
composites as black — a gold seam was a black tile with some gold in it.
`Sprites.blendCol` is the matching declaration of the floor each one stands on;
the two tables must agree. The seam itself is now drawn from the map's own rock
language (`boulderBody`, which takes a palette) in a pale QUARTZ ramp with gold
veins struck along the facet breaks, so it reads as a different KIND of rock
rather than a grey slab with dots on it.

**Gold mines & seams** (`tests/gold-mine.mjs`): gold is the one resource with
no ordinary tile to gather — it trickles out of the hall and the Trading Post
and nowhere else. **GOLD SEAMS** (`T.GOLDORE`) fix that without ever making it
free. They are laid down LAST in `MapGen.generate` (so nothing overwrites
them), scattered on open ground at least `CFG.GOLD_SEAMS.minFromTown` from
BOTH towns and only on land the player can actually walk to — a seam a
villager can't reach is a mine nobody can ever crew. `CFG.GOLD_SEAMS` scales
the count with the board (~4 medium, ~6 xlarge) and a relaxation pass
guarantees at least two, because a map with no seam is the feature switched
off. A seam is walkable and buildable but appears in NONE of the three
terraform whitelists (`DIGGABLE`/`CLEARABLE`/`MOUNDABLE_LAND`), so it can
never be trenched, cleared or paved away.
**The seam is for the mine and the mine is for a seam** (same test): the
`onTerrain` clamp in `Bld.canPlace` runs BOTH ways — a mine on ordinary grass
would be gold from nothing, and a hut on a seam would spend the map's rarest
tile on a hut. The mine is `freePlace` like the War Camp, because the
build-anchor rule ("near your town") would otherwise forbid every seam on the
map; being far from home is the whole risk of the richest income there is, and
it anchors nothing further (`_isOutpostSite`), so it stays a claim rather than
a beachhead.
**Worked like any station, and the best of them**: `needsWorker`, two hands,
gold PER HAND (4 → 9 → 16 at L1/L2/L3) — measured in worth, the richest income
on the board. Upgrades run on the STATION rule (`Bld.upgradeTime` doubles a
worker plot's time then quadruples it), so L2 is six days of work and L3
sixteen, and `dailyProduction` pays nothing while the works stand. Its crew
stands ON the plot like every other station, which is why `Bld.solid` (keyed
off `needsWorker`) leaves it walkable — the Gold Mine joined the worker-plot
set for free the day it was added, and `tests/buildings-block.mjs` pins that
the set is DERIVED and never hand-listed.
**What the miner is bringing up** (same test): a villager stationed at ANY
plot now floats `+<resource>` as it works — the same white vanishing text, the
same colour (`#d8e8b0`) and about the same cadence as the gather task has
always floated `+wood` for a woodcutter. So a miner reads `+gold` exactly the
way a farmhand reads `+food`, and gold gets no treatment of its own. (An
earlier pass hung a gold ICON over the miner's head; that was the wrong idea —
no other resource does that, and it made gold look special instead of normal.)
Production is still the once-a-day lump in `Bld.dailyProduction`; the float
only SAYS so. The pick-swing pose and the `Units.workReport` gold rate come
along with it. The mine's own
art puts the ADIT hard LEFT in the tile (x≈2): a villager sprite fills roughly
the middle third of its plot, so a mouth in the centre is a mouth nobody ever
sees, and the mouth is the one thing that says "mine". The bank behind it is
built from low-frequency sines only — a high-frequency term puts a tooth on
every column and the rise reads as battlements.
**And the seam OUTLIVES the mine** (same test): `Bld.removeToRuin` leaves
`T.GOLDORE` where every other building leaves rubble, so a razed mine hands
the ground back rather than destroying it — which is exactly what makes a seam
worth fighting over instead of worth burning. The ash still cools first, like
any burned building. The rival competes for them too (`AI.maybeMine` /
`plotMine`): fog-honest (only seams on `ai.seen`), only ones its own villagers
can stand at, and never before `CFG.GOLD_SEAMS.aiDay` (40) — a chief that
claimed the gold on day two would be racing before the player knew there was a
race. A player's mine is `needsWorker`, so `Combat.aiRaidSeek`'s economy branch
already targets it: holding one needs no new AI code, only soldiers.
**And a chief that can see no seam GOES LOOKING** (`AI.maybeProspect` /
`prospectTarget`, same test): the rival stops reading the map the day it finds
the player's hall — `searchTarget` only ever aims at THEM, and the scout
retirement pass stands every scout down the moment the hall is known. Seams lie
far from BOTH towns, so on a bad seed the chief reached day 160 having never
laid eyes on one, and `plotMine` can only pick a seam that is on `ai.seen`: the
richest income on the board was the player's by default. So with nothing
claimable in sight it sends ONE hand (a horse first, then a spare spear, then a
villager the fields can do without) out to open new country — paced like the
scout dispatches, `PROSPECT_LEGS` legs at most, never onto ground it can't walk
to and never into a war band's yard (`AI.campGround`). **The find is what ends
the errand**, not a timer. Two traps: the walker's stand-down must only drop the
WALK — `maybeMine` runs FIRST and will often put that very hand on the seam it
just found, being the one stood nearest it — and a walker carrying ANY other
order has been claimed by somebody else, which is emphatically not a cue to
overwrite it with another leg.
**A new `T.*` needs a minimap colour**: `R.drawMini`'s `COLORS` table is
INDEXED BY TERRAIN, so a new type without an entry paints holes where its
tiles stand.

**Barbarian camps** (`tests/raider-camps.mjs`): a camp used to be a PICTURE on
the ground — `T.CAMP` terrain, a wave muster point, and nothing you could ever
do about it. It is now a BUILDING (`raidercamp`) owned by `'R'`, standing on
that trampled ground, and the terrain sprite was stripped back to bare churned
earth because that is what is LEFT when the camp burns. Four rules.
**A CAMP IS A COMPOUND, NOT A LONE TENT** (same test, a QA request): rarer on
the map (`campMult` 0.4/0.65/1.0), harder-held (`campGuard` +1 at every
difficulty: 2–3 calm, 2–4 moderate, 3–4 hard — meeting one should hurt), and
each people strews its OWN litter on a worn 3×3 yard
(`G.plantRaiderCamp` paints the ring's grass to `T.CAMP`; other terrain
keeps what it is). The props are `Sprites.campPropsFor(tribe)` — four per
people, lazy-built with the wolf fallback (the `barbFor` rule), drawn by
`R.drawCampDress` from the building loop, seeded by the camp's id, ring
tiles only (water/solid skipped), RENDER-ONLY (nothing lands in `S`; burn
the camp and the litter goes with the band, the worn yard is what remains).
Each set is drawn from what the people really kept: úlfheðnar (skull pike,
pelt frame, bone heap, game on a tripod), Star Carr Mesolithic (antler
totem, fish rack, knapping floor, midden), deserters (a PRISONER CAGE,
loot, a torn banner, an arms rack), the Roquepertuse head cult (two-skull
pike, woad-daubed stone, wicker idol, painted shield with carnyx), Medinet
Habu's Sherden (beached prow with oars, plunder chest and amphorae, net
rack, the horned helm with its sun-disc). House style holds: hard value
steps, plainly dead but never gory.
**And every prop takes a PNG override, one file at a time**
(`assets/buildings/camp-{tribe}-prop{1..4}.png`, index = position in the
set, table in ART_PLAN.md; pinned in tests/art-pipeline.mjs): a hit
replaces exactly that prop via `Assets.setCampPropArt`, the other three
stay procedural, `R.drawCampDress` prefers the override at draw — keyed on
the RESOLVED tribe, so an unknown-tribe camp wearing the wolf fallback
wears the wolf overrides too. Same cache-buster, and the `?dev=1` preview
routes `camp-wolf-prop2.png` by filename — the PROP pattern must be
matched BEFORE the plain camp pattern in dev.js's parseName AND revert, or
`camp-` prefix logic eats it.
**The trampled ground is DARK trodden earth on a live grass floor** (a
reported day-166 screenshot: "a red tint around the barbarian buildings"):
the old whole-tile dither of `AP.soil[3]` over grass read as a warm tan-red
BLOB under every camp, and its soil-family `blendCol` bled a border-dither
ring past the tent onto the neighbouring grass. The wear is now a ragged
central patch in the build yards' own chocolate family (`SITE_EARTH` tones),
`T.CAMP` joined `GROUND_GRAIN` (the grass paints under it — a
transparent-floored terrain outside that set composites BLACK), and
`blendCol[T.CAMP]` is grass so the biome border dithers nothing. The camp
PNGs carry their own painted ground at the tent's foot; the terrain only has
to say "worn ground", never recolour it.
**Tended, always**: `G.plantRaiderCamp` mans each camp the day the map is made
from the mode's `campGuard` band, and `G.tickRaiderCamps` (once a day from
`G.dayTick`) replaces a fallen tender after `CFG.RAIDER_CAMPS.remanDays`. The
camp REMEMBERS its own `quota`, rolled once, so a band you cut down comes back
the same size — clearing the band is an afternoon's work, taking the ground is
not.
**Milling, not marching**: tenders carry `u.campId`, and the branch at the top
of `Combat.raiderSeek` keeps them home — they wander inside `guardR`, fight
anything inside `chaseR` (and anything hacking at the camp itself, first), and
never set off across the map after a villager they glimpsed. That is what makes
a trip out to a far seam dangerous WITHOUT turning every camp into a permanent
invasion. **The stranded-'R' backstop in units.js must skip them** (`!u.campId`)
— it melts any land raider that stands still for 8 seconds, which is exactly
what a tender at its own fire does, and without the exemption every camp on the
map empties within a minute of the game starting.
**And a tender never marches to the WATERLINE to glare across it** (same
test, from a real day-20 save): the wolf camp on the north island probed
villagers working the far side of the channel every scan — `canReach`
failed, water between them, but its documented SIDE EFFECT set a
best-effort path toward the prey, so the band walked to its own bank and
stood at the town's doorstep "attacking but never entering", oscillating
with the amble-home. The probe's failure now DROPS the best-effort route
(`u.path = null`, the same lesson the leaving-branch learned first), so a
band with unreachable prey keeps milling at its fire.
**And the CHASE is leashed too** (`Combat.campLeash`, same test): keeping a
tender's ACQUISITION inside its ground was only half the rule. With a mark in
hand the chase ran on the generic 10-tile `u.anchor` leash in `Combat.update` —
twice the camp's own ground — and **everything a barbarian frightens runs
HOME**: a village's people flee to their hall (`Units.damage`), so the band
followed them there and stood outside somebody's town killing whoever came out,
day after day. Worse, the walk home re-anchors a unit wherever its path ENDS
(the `'move'` completion in units.js), so a tender dragged out once could be
dragged out again from there — a real ratchet, measured at 19 tiles from its
camp. Two fixes, both in the camp branch: the tender's `anchor` is re-stamped
on the fire every scan, and `campLeash` drops the quarry the moment either of
them leaves the camp's ground (`chaseR` + weapon + 1.5 for the runner,
`chaseR` + 1.5 for the tender) and walks it back. **This was the whole reason a
rival town would never get established** — a passive-player sim on the reported
day-219 seed had the chief lose 47 villagers by day 200 and end with 9
buildings and a level-1 hall; its income is paid per LIVING hand
(`Bld.dailyProduction`), so every kill is a permanent cut. Leashed, the same
seed reaches a level-3 hall and 54 buildings.
**A camp stands in the WILD COUNTRY** (same test): the clearance from a town is
DERIVED, not a taste number — a camp's tenders hold ground out to `chaseR` and a
town lays its buildings out to about seven tiles from its hall (`AI.plot`'s
`rMax`), so anything under the two added together puts a war band's yard on top
of somebody's lumber camp. `MapGen.generate` uses `chaseR + 7 + 4` and relaxes
in steps (…, 14, 10) if the board can't seat them all, so a small map still gets
its camps rather than none.
**And the chief does not WORK in a war band's yard** (`AI.campGround`, same
test): the other half of the bleed was the rival siting stations and claiming
gold seams inside a camp's ground and sending another hand the moment the last
was cut down — a conveyor, one villager every few days for the back half of a
run. `AI.plot`'s `free()` (non-fort keys only; walls sit on the seam and have
their own clamps) and `AI.plotMine` both refuse that ground. Fog-honest like
every other read the chief makes — only camps it has actually seen — and only
ones still STANDING, so burning the camp out hands the ground back.
**AND THE GROUND REMEMBERS ITS DEAD** (`AI.noteDeath` / `deadGround`, same
test — a real day-136 collapse): campGround's blind spot is a camp that kills
from just past its victims' sight. The rival's gold mine stood 6.3 tiles from
a camp — inside the tenders' chase reach (8), past a villager's 3-tile
vision — so the camp never entered `ai.seen`, campGround never fired, and
`maybeMine` sent the nearest free hand to die there every ~4 days for months;
each 50-food re-hire ate the day's whole income, so the town starved at 0
food on a full treasury and its army was never rebuilt after day 72. Every
rival LAND unit lost now stamps its tile on the chief's own ledger
(`Units.damage`'s death branch → `noteDeath`; desertions go through `despawn`
and stamp nothing — poisoning the town's own yard is the failure mode);
`DEAD_N` (2) deaths in a 3×3 inside `DEAD_DAYS` (50) and `deadGround` refuses
the ground to stations (`plot`'s free()), seam claims (`plotMine`), field
work (`workTheLand`'s pick) and prospecting alike. Fog-honest BY
CONSTRUCTION — the corpse is the tribe's own experience — and it ages out,
so ground the danger has left is fair again. Rides in the save on
`ai.deadAt`. **And the miner takes a spear like every other party** (same
test): workTheLand prices an escort into every trip past the safe rings; the
mine dispatch — the longest walk a lone 40hp hand is ever ordered to make —
bypassed it. Past the rings, `maybeMine` now sends the claim out only with a
free soldier walking escort to the works (its own acquire() does the rest);
with none to spare the claim waits for tomorrow. Replayed on the day-108
save: villager field deaths stop entirely within a week of the ledger
tripping, and day 170 ends at 15 villagers + 15 defenders on 456 food and
posture PRESSURE, against the real run's 0 units, 0 food and REBUILD.
**Burnable**: it has hp, so a war party can pull it down. `Bld.damage`'s `'R'`
branch logs it; the standing band goes loose the next time `raiderSeek` runs
(no camp, no post); `tickRaiderCamps` raises nothing there again; and the wave
muster filter in `Combat.spawnWave` only counts camps still standing, so
burning one takes that muster point off the board for good.
**And you can actually ORDER the attack** (same test): making a camp a building
was only half of "burnable" — the TAP has to issue the order, and it didn't.
Every foe-building tap in ui.js asked `owner === 'A'`, and a camp is owned by
`'R'`, so a war party stood beside one being told ABOUT it with no way to pull
it down. All three tap sites now go through `Bld.foeBld(b, owner)` — anything
not yours that can be hurt, the rival's works and a barbarian camp alike (and
never a gold mine, which `Bld.attackable` excludes). One predicate, so the
sites can never drift apart again.

**FIVE PEOPLES walk the wild country** (`CFG.TRIBES`, same test): barbarians
used to be ONE look, and drawn on the legacy 16-grid rig while every tribesman
in the game had moved to the 32-grid one — which is exactly why they read as
scruffy villagers rather than as something to be afraid of. There are five now,
each on the hi-res rig, each with MEN AND WOMEN, each with its own camp and its
own name in the log: **Wolfskins** (úlfheðnar in a wolf war-mask), **Flintfolk**
(Mesolithic, antler-crowned), **the Broken** (what is left of a third village,
still in its ragged garrison gear), **Woadkin** (Celts, hair limed white) and
**the Sea Folk** (Sherden/Peleset in the plumed crown — nine longboat crews in
ten are these). What makes a people read at 32px is the SILHOUETTE ABOVE THE
SHOULDERS and the shape in the hand — a muzzle and ears, a rack of antler, a
dented helm, a crown of limed spikes, a fan of plumes; colour only confirms what
the outline already said. Three traps this cost: a wolf pelt over a wolf-brown
body is one grey slab, so the body and the fur must be different materials; a
solid block of plumes or spikes is a HAT, so both leave gaps of sky between
them; and two bare posts are horns, so an antler rack has to sweep back, branch,
and be uneven between the two beams.
**A camp keeps its people for its whole life** (`G.plantRaiderCamp`, `b.tribe`
in every save): everything raised there wears that look, so the band at the
northern fire is the same band every time you come back — and burning that camp
out takes those people off the board. A band mustered AT a camp is its people;
one marching in off the map edge rolls its own. The rig is `Sprites.barbFor(key)
[kind][female ? 1 : 0]`, built lazily and cached like `militaryFor` (a map that
meets two of the five never pays for the other three), with `Sprites.camp[key]`
for the fires; an unknown key falls back to the Wolfskins rather than throwing.
`R.bldSprite` and `R.unitSprite` are the only two places that choose. The camp
panel names them (`UI.renderPanel`) and so do the war-band and burned-out log
lines — a note that only says "barbarians" tells you nothing about who is
coming. `loadJSON` deals a people to every camp and barbarian in a pre-peoples
save, hashed off the SAVE'S OWN SEED so loading twice deals the same peoples and
the run's roll sequence is never disturbed.

**THE WILD COUNTRY'S PEOPLE ARE DRAWN** (`Assets.BARB_ART` / `barbKey` /
`loadBarbArt`, `R.unitArtKey`, `Assets.UNIT_BOX.brute`; tests/barb-art.mjs —
operator, build 155: "they still look low pixel density… increase them so
they look higher quality like some of the hero units for the player (bronze
champion and fire archer)… unique, creative and different from each
other"). Each of the five peoples has three drawn fighters — a raider man, a
raider woman and a brute — made as PixelLab characters with the champion's
own south view as the style reference, animated in five facings (the west
three are mirrors) and three poses: walk (12 frames), idle (8) and fight
(12). The strips are `assets/units/unit-barb-{tribe}-{raider-m|raider-f|brute}-{dir}-{pose}.png`,
keyed out of the workbench sheets by a scratch composer (the frame window
bottom-centred on the walk and idle's own feet, specks of six pixels or
fewer swept). A raider is 64px frames drawn in a 28 box (`UNIT_BOX.raider`) and a light
skirmisher in a 26 (`CFG.BARB_BANDS.TIERS.light.box`, read by `R.unitBox`):
the raider strips fill 61 of their 64 rows where a soldier's fill 55, so at
the cast's 32 a raider stood exactly the brute's height (operator, build 157:
"the little guys are the same height as the slow moving but big guys").
**A BRUTE IS A HEAD TALLER** — 80px frames into a 40 box (`UNIT_BOX.brute`),
the same 2:1 density, because a great helm or a moose's antlers cut off at
64 read as a broken sprite; the big box applies only while his sheet is
drawn (the procedural brute keeps the 32 box). A strike may ship a bigger
square frame (the thrust of a spear), drawn through `R.frameBox` on the same
feet. **A BAND WEARS ITS OWN PEOPLE AND SEX** (`u.tribe`, `u.female`; a
female brute wears the brute). **NOT AT BOOT**: the title's demo world asks
for none (`barbKey`'s lazy ask stands down under `Screens._demo`); a played
world asks for its camps' peoples in the background tier
(`G.warmTribes`), a load counts the bands it holds, and a band of a people
no camp holds asks for its own the first time it is drawn. A strip not yet
there draws the procedural rig per lookup. The tap contract measures a
brute as a foe (`tests/tap-audit.mjs`: every opaque pixel of his frame,
by tap and by drag) — he is the wild's alone, like the bear.

**THE FIGHT IS DRAWN** (`js/battlefx.js`, `BattleFX`; tests/battle-fx.mjs —
operator, build 160: "Add more sprites to fights so the animations are
smoother… 1-2 unique fighting animations per fighter type… dying sprites…
leave the bodies on the ground for a few seconds… very very mild blood…
arrows sticking out of the ground when shots are missed… small craters…
small explosions, if they're on fire… more pixels and sprites for siege
shots, especially when they crash against buildings"). A PICTURE of the
fight the sim already resolves: render state only (module pools cleared by
`R.onNewGame`, never in S or a save), never `G.rand` and never the page's
`Math.random` either — its jitter is its OWN seeded stream (`BattleFX.rnd`)
or a hash, so a seeded test's draws are where they were (pinned),
fog-honest (nothing written where `G.visibleAt` says no), every pass in
`R.clipBoard`, every pool capped (`BODY_MAX`, `ARROW_MAX`, `CRATER_MAX`,
`CHIP_MAX`, `BURST_MAX`, `STAIN_MAX`); `BattleFX.ON` false is the kill
switch (draws nothing, changes no strike). **THE STRIKE LANDS ON THE
BLOW**: a synced fighter's fight strip is read off its own attack cooldown
(`strikeIndex`: the impact frame `STRIKE_AT[fileKey][pose][facing]` on the
instant `u.cd` resets, the follow-through after, the next strike's wind-up
before — never past its own impact frame, so no follow-through plays before
its blow — the frame before impact while a blow is due), the facing's own
column of the table (`impactAt` reads `UNIT_DIRS8`'s index), at
`max(STRIKE_FPS 12, frames / cooldown)`; read by `R.unitSprite` through the
`R._strikeK` that `R.sheetFrames` sets when `pickStrike` chooses. Not the
wild (owner 'W', the beasts' `UNIT_ART`, the Animal Strife's own tempo).
**A FIGHTER VARIES ITS STRIKES**: `fight2`/`fight3` strips (PixelLab, the
SAME character, composed on the shipped feet — ART_PLAN, "THE BATTLE
STRIPS") are picked one per blow by `blowOf` (a cooldown that jumps up is a
blow), never the same twice running, the strike seen winding up the one that
lands; a bow on a platform keeps its one strip (the fence was fitted to it).
**THE DEAD LIE THERE**: `onDeath` (from `Units.damage`'s death branch,
before the unit leaves the list) plays the character's `die` strip, or tips
its own sprite over (`fallSheet`: a man about his heels, a horse sinks onto
its side, an engine sags and darkens and throws timbers), and the body lies
`BODY_S` (7) seconds, then fades over `BODY_FADE_S`; a small dark pool
spreads under its torso (`torso`, off the last frame's ink); arrows stay in
him only when a bow or a tower's volley (`BattleFX._volley`, set round the
tower's blow) felled him; a hull lists and goes under; a wild beast tips over
before the carcass the hunting ground keeps (the corpse waits, `falling`),
while a band's war-beast lies as a body. The body lies where its man was
DRAWN (`drawnAt`, a builder's lean included), is tipped on a canvas twice
his frame so no limb is cut at its edge, and stands behind a wall in front
of it (`R.occludeByForts`, as a living man does). A man who BURNS leaves ash
and no body, a death in the fog leaves nothing, and a villager the Woadkin
take leaves none (`forget`). **NOTHING LIES ON A BUILDING'S OWN PICTURE**:
no crater, speck, pool or fumbled shaft on a tile a building stands on
(`onBld`) or a bridge or lowered deck (`wetAt`); a shaft in a wall leaves
with the wall. A rider at the charge kicks up a puff of dust behind him
(`kickTick`, `KICK_MAX`), never on water, never unseen.
**VERY MILD BLOOD**: a speck or two off one blow in three (always for a
heavy blow, `amt` ≥ 14), dark and muted (`BLOOD`, never the berry red), as
stains that fade in `STAIN_S`; nothing on a hull, an engine or a ghost. **A
MISS STANDS IN THE GROUND**: Combat's shot expiry hands `arrowLanded` the
shot — a fumbled shaft stands where it overshot (a ripple on water), a shaft
loosed at a building sticks in its face for a few seconds. **A STONE DIGS A
CRATER**: `siegeLanded` (from `Combat.impact`; never a bolt) lays a drawn
crater (`assets/fx/crater-{s,l}[-fire].png`, PixelLab art on the soil and
charcoal ramps — small for a catapult, large for the firestorm and the
blast — `craterPic`, the procedural crater the stand-in) with a crown of
dust and clods, a burning shot bursts into a pixel fireball and scorches it;
on water, a splash. **A STONE INTO A BUILDING**: chips of what it is built of
(`material`: thatch and wood, stone and timber by kind and storey) and a
smash of dust off its face, and the building FLINCHES (`bldJolt` shoves its
one blit a world pixel away from the blow and `drawBldFlash` flashes its
white silhouette, `BHIT_S`). **THE SHOT IN FLIGHT** is a turning pixel stone,
a comet of graded fire (`drawProjectile`: discs along the arc's true heading,
smoke behind) or a dark iron shell with a fuse spark; the bolt keeps its
shaft. **A STRUCK UNIT FLASHES WHITE** (`drawFlash`, `FLASH_S`). **THE
STRIPS ARE LAZY**: `Assets.BATTLE_ART[fileKey][pose]` is a bitmask of the
facings on disk (s se e ne n nw w sw); a character's are asked for the first
time one is drawn (`BattleFX.want` → `Assets.loadBattleArt`, background
tier, never the demo or the boot — the demo marks nothing as asked, so a
real world asks afresh — a failed strip retried once); a facing with no
strip falls back per lookup. **A DYED CHARACTER'S NEW STRIP WEARS THE TWO
KEY BLUES**: the tunic dye swaps exactly `Assets.TUNIC_KEY`'s two colours,
and a re-animation comes back with a ramp of near-blues the swap never
touches (a red rival striking in a blue tunic), so every battle strip is
snapped onto its character's shipped palette (`tools/battle-palette.py`,
`--check` changes nothing) and the contract dyes them and counts no blue
left. Both tables are WRITTEN BY A SCRIPT off the files and the art
reports (`tools/battle-tables.py --write --reports DIR`): the contract holds the table to the disk
exactly, every impact frame inside its strip, every strip at its
character's own scale, and every death ending lying down (the reports merge
into `tools/battle-impacts.json`, so a later run keeps the earlier
impacts). Strips shipped for the soldiers and bows of the three yards
(defender, axeman, elite; archer, longbow, marksman) and the Wolfskins'
raiders and brute; every other fighter strikes with its one shipped strip
and falls by `fallSheet` until its art is made.

**A FIGHTER AT A BUILDING IS DRAWN FIGHTING** (`Combat.bldReach` /
`bridgeReach`, `R.unitPose`; tests/battle-fx.mjs §12 — operator, build 172,
with a picture of a spearman standing still beside a burning hall: "the
enemy is attacking my hall and there is no attack animation… also when my
soldiers attack the various barbarian buildings"). The pose kept a reach of
its own, 1.5 + the footprint's, while Combat strikes from max(1.55, the
weapon's range) + the footprint's, and the path that walked a fighter in was
never cleared at the wall: every melee kind (villager militia, sapper, the
three yards, cavalry, raiders, brutes, beasts) landing blows from just past
1.5 read as MOVING and was drawn mid-stride and frozen. `Combat.bldReach(u,
b)` is now the ONE answer the strike and the pose ask (the pose with 0.05 of
slack), the path is spent once a fighter is in reach of a building or a
span, and a span being cut down (`u.tBridge`) is a fight pose too. Facing
and the lean to the wall were already right once the pose said fight.

**EVERY BAND IS ITS OWN FIGHT** (`CFG.BARB_BANDS`, `G.composeBand` /
`spawnBarb` / `bandHurt` / `bandLoss` / `campBeasts` / `barbRand`;
tests/barb-bands.mjs — operator, build 156: "mix up the experiences when
fighting the different barbarian tribes… larger, make them harder to kill,
and hit harder, but slower… different tiers… different odds… one group is
more likely to attack and run, and another is more likely to keep throwing
people at you… wolves… a bear… don't overengineer"). A band is a strength
BUDGET (the old band's `n` raiders × `budgetPer` 1.5) spent in TIERS — light
(a raider at 0.7 hp, 0.8 blow, 1.15 pace, cost 1.2), mid (the plain raider,
1.5), heavy (the brute: 140 hp, 15 blow, 1.6 pace, `cdMult` 1.35, cost 3),
and the peoples' beasts (a wolf at 1.5× for 1.2, a bear for 3) — priced by
the square law a melee is fought by (hp × blow rate / cost², each within
about a quarter of the mid's), so a budget of 6 buys five light, four mid or
two heavy. It is bought as one of its people's FORMS (swarm, line, shield —
a heavy bought first, wall, pack, beasts) and fights in one of three STYLES
(`u.style`): **harry** — a hurt fighter (under `harryAt` 45%) breaks off and
runs for the edge, `u.fled` keeping it from turning back, and soft prey is
marked before soldiers (raiderSeek); **press** — each fall calls one fresh
skirmisher up from the muster, `reinf` [1, 2, 3] a band by difficulty, held in
`S.barbBands` (every save; `loadJSON` backfills `{}`; a lapsed band is swept
after 30 days); **band** — as before. `PEOPLE` holds each people's odds:
Wolfskins pack and harry, Flintfolk wall and bear and press, the Broken
press, Woadkin swarm and harry, the Sea Folk shield and line. Heavies and
bears wait for wave `heavyFrom` (3). **A beast is the band's** (`u.beast`,
owner 'R'): it fights what its band fights through the hostility funnel,
never takes a building mark — with no foe it keeps at the heels of its own
(and is not "stranded" there), with none left it leaves. **The draw is
hashed** (`G.barbRand`, off the seed and the wave's number) and never G.rand,
so a band's make-up moves no other roll; the waves' own G.rand draws are
unchanged in number. Camps: one G.rand draw a hand as ever (under the
people's heavy share a brute, the rest split light / mid by its `light`
share; the Flintfolk keep `fleshBruteP`), and the Wolfskins' wolves (1/2/2 by
difficulty) and the Flintfolk's bear (1) stand at the fire OVER the quota
(`campBeasts`; `tickRaiderCamps` counts hands alone). The sighting's note
names the make-up and the style ("2 brutes, 1 raider — they keep coming").

**The wilds EASE OFF a gutted town** (`G.barbEase`, same test): barbarians
SEASON a war — they must never decide it. A rival ground down to a hall and a
field of ash by war bands robs the player of the victory they spent two hundred
days working toward: you march up expecting the fight of the game and find an
empty village. So a tribe on its knees gets a breather — `Combat.maybeWave`
re-aims the band's temper at whoever is still standing (and musters NOTHING when
both are down), the wave clock stretches by `BARB_EASE.gapMult`, and
`Combat.raiderSeek` drops that owner off the target list so bands ALREADY in the
field stop hunting it too. Measured: a rival cut to one hut and one hand on day
100 is back to 9–17 buildings and a standing army by day 170.
The test is the town's STATE, never blame — nobody can attribute a burned farm
to a barbarian rather than a player — so it reads like a chief looking at a
smoking village and deciding there is nothing left worth taking. **Both halves
are gated on `minPeak`** (`S.peakTown`, in every save, `loadJSON` backfills):
the ease is for a town that got ESTABLISHED and then fell apart, never for a
three-villager opening — a hard first week is the player's to have. Owner-
agnostic, with one exception: a COLLAPSED player (`S.collapse`) is being ENDED,
not nursed. Camp tenders are untouched — they are defending their own ground,
not choosing a town to sack — and `Units.damage` retaliation still applies, so
a barbarian you strike always strikes back.
**But the RIVAL'S cradle has a clock** (`BARB_EASE.slowStart` 40, same test —
from a real day-218 hard game): the minPeak gate assumes a young tribe
survives its own opening, and a rival seat mauled from day 14 stayed BELOW
the gate for two hundred days and was farmed forever — hire a hand, lose the
hand (peak 4, food-broke 201 days, zero units at the end, and the run "won"
when the wilds razed the abandoned hall). A rival still under `minPeak` past
`slowStart` reads as strangled in its cradle and the wilds stand off — until
the town finally crosses minPeak, where the established-town rules and their
release bar take over (replayed on the save: 0→7 hands and past minPeak
within ~140 days, then hunted again as normal). RIVAL ONLY, deliberately:
the player's opening is theirs to have, hard or not.
**The ease LEADS the collapse instead of following it** (same test, from a real
day-320 save where the rival was gutted in four days flat, d299–303, while the
old thresholds slept): a RATE-OF-LOSS prong joins the two state prongs — every
destroyed finished building (never walls/gates/sites) stamps `G.noteWorkLost`
onto the `S.workLost[owner]` ledger (capped 24, in every save), and
`BARB_EASE.lossN` (4) losses inside `lossDays` (12) trips the ease while the
town still LOOKS healthy, because a town losing a building every three days is
already falling. And the ease LATCHES (`S.eased[owner]`, in every save): once
tripped it holds until the town climbs back to `releaseFrac` (0.7) of its peak
AND `relVil` (5) villagers — the old instant-release flapped on the boundary,
easing and un-easing daily while the town bled sideways. Bands already MID-FIGHT
drop their marks the day the ease flips (the tUnit/tBld guards in
`Combat.update`; camp tenders exempt — `u.campId` — they defend their ground).
`G.barbEase` answers from a per-day cache (`G._easeC`, cleared in
newGame/loadJSON and busted by `noteWorkLost`) because it now runs in per-frame
combat paths.
**And a bled chief BURNS THE CAMP THAT BLEEDS IT** (`AI.maybePurge`, same
test): dialling the wilds back is the world's half of the answer; the tribe's
half is an EXPEDITION. A chief losing ground to the wilds — 2+ ledger entries
in 15 days, or its own ease already tripped — musters 6–8 unengaged foot
(never naval, never siege), marches them on the nearest barbarian camp it has
actually SEEN (`ai.seen`, fog-honest) and burns it out, via the ordinary raid
machinery (`ai.raidObj = {type:'camp'}`, a dedicated branch in
`Combat.aiRaidSeek` walks the party home and clears the objective when the camp
dies). Gated hard so it can never become the whole war: not under threat, no
live siege campaign, no raiders already out, `ai.purgeCd` 20 days between
marches (in the save), and the raid cooldown is set so the war effort and the
purge can't double-book the same host. Verified end-to-end on the day-320 save:
seven spears out on day 337, camp burned by day 340, zero losses, walk home.
**And only a fire its foot can WALK to** (`maybePurge`'s land-reach gate,
same test): "nearest camp seen" was crow-flight nearest, and on a world with
a lake in the middle the column was sent at a camp across the water — the
pathfinder's best-effort route ended on the wrong shore, at the player's
door, and the raid broke off only to be re-raised on every cooldown. A tile
beside the fire must lie on `AI.aiLandReach()`.

**Scaled both ways**: camp COUNT is the map's area factor × the mode's
`campMult` (calm 0.6 / moderate 1 / hard 1.5, floored at `RAIDER_CAMPS.min`),
and the band size comes from `campGuard` (calm 1–2, moderate 1–3, hard 2–3).
Two consequences of a camp being a real building: it is SOLID like every other
non-plot building, so `Combat.spawnWave`'s island-map wilderness flood must
seed from the open ground BESIDE a camp rather than the camp tile itself; and
the owner pip needed an `'R'` case (rust, not the rival's red) — a camp is
nobody's tribe.

**Mortality** (`tests/mortality.mjs`): every `CFG.MODES[m].deathEvery` days one
villager simply dies — Calm waits longest (34–52), Moderate is the stated band
(25–40), Hard shortest (18–28). It exists for ONE mechanical reason: a station
staffed on day forty and forgotten will sooner or later want a hand put back on
it, so the post is left EMPTY and re-staffing is the player's problem.
**Two deliberate limits.** It SLEEPS while the village is on its knees
(`CFG.MORTALITY.floor`, 3) and it is PLAYER-SIDE ONLY: the rival hires its
workforce back on a timer of its own, so mortality there would be invisible
bookkeeping that only re-tunes its economy.
**The floor** (reported: "survived an attack, down to one villager, spent
several minutes getting a second, and it immediately died of mushroom
poisoning"): mortality is a CHORE GENERATOR — a plot you staffed on day forty
wants a hand put back on it — and a chore is only interesting for a village
with hands to spare. At three villagers or fewer every one of them is
load-bearing, so a death there is not a chore, it is a punishment for having
just been raided. **And the clock is RE-ROLLED a full band while it sleeps,
never merely nudged**: the old rule pushed the due day two days on and left it
overdue through the whole recovery, so it spent itself on the very hand the
player had just earned — the overdue clock IS the reported bug. The old
never-the-last-hand rule is DERIVED from the same guard rather than written
twice (`max(1, floor)`, so a floor of 0 would still never take the last
villager). `S.nextDeath` rides in every save; `0`/`null`/`undefined`
all mean "not rolled yet", so a pre-mortality save rolls a fresh gap on its next
tick instead of burying someone the instant it loads.
**The cause fits the work** (`CFG.DEATHS`, `G.deathCause`): keyed by what the
villager was DOING — the station they were stationed at (`farm`/`lumber`/
`quarry`/`mine`/`lodge`, so every `needsWorker` plot has its own set), the
resource they were gathering, whether they were building or line-fishing, with
`general` for anyone caught idling. 3–6 lines per kind of work and 20 general
ones; adding a station is one more key in the table and nothing else. The
lines have a HOUSE STYLE, spelled out at the top of the table (the bee-sting
line is the model): name the villager, make the cause concrete enough to
picture, land on a word for dying, and put the joke in the middle — never in
place of the death. A line that has to be decoded ("swung an axe at dawn,
died by noon" — of what?) fails the style even when it scans.
**The news is plain `G.log`, never `G.foeNote`** — foeNote is difficulty-gated
ENEMY intel, and a death in the village is the player's own news, told at every
difficulty.
**The news comes FIRST** (`CFG.MORTALITY.warnMs`, `G.tickMortality` →
`G.dyingTick`): the fall is a second and a half of animation somewhere in a
village the player may not be looking at, so announcing it in the same instant
means they read the line and look up at nothing. `tickMortality` now names the
victim, logs the line and marks them; `dyingTick` (driven from the frame loop)
takes them a beat later. The pending fall lives on `G._dying` and NEVER in a
save (same rule as `G._marvel`) — save inside that beat and the villager simply
lives, which is a kindness rather than a bug. Every `CFG.DEATHS` line is now a
WHOLE SENTENCE naming a villager's death ("A villager was crushed by the very
block they had just called a good one."), because the log prints it as-is
behind a skull: a line that only described the accident read as a mishap, not
a death.
**The fall** (`R.deathSheet` / `startDeath` / `drawDeaths`): six frames cut from
THAT VILLAGER'S OWN sprite, so the tunic dye and the man/woman variants come
free — a stagger, the tip about their heels (pivot at 82% of the sprite's
height, with a small sag so it isn't a rigid plank), flat on the ground with a
puff of dust, and gone by the last frame. Frames are the SAME canvas size as an
ordinary unit sprite, so they draw through the identical box at the identical
`SPRITE_LIFT` offset. `R.deaths` is render-side only and never reaches a save
(same rule as `R.collapses`).

**Every gate has a door** (`tests/drawbridge.mjs`): the gate's satisfying
open/close lever, once the L3 drawbridge's alone, now works at EVERY tier —
L1 swings its two door leaves outward, L2 winches a wood-and-iron portcullis
straight up and down, L3 keeps the drawbridge. `Bld.canGateToggle` (any
finished gate, not raising, not upgrading) gates the panel button and
`Bld.toggleDrawbridge`; `Bld.canDrawbridge` (= canGateToggle && `level >= 3`)
still owns the DECK — `drawbridgeSpan`/`rebuildDeck`/`deckAt` stay third-tier
facts, since only a drawbridge spans the ditch beyond the gate. `b.raised`
means THE GATE IS SEALED at every tier; the mechanism is only what the seal
looks like. The panel button's label is the ACTION in the tier's own words —
"⬆ Raise the drawbridge"/"⬇ Lower…", "⬇ Drop the portcullis"/"⬆ Raise…",
"🚪 Close the gates"/"🚪 Open…" (`data-act="drawbridge"` at every tier).
**Raised, the gate is a WALL**: `Bld.rebuildBlock` writes block code **1**
for `b.raised`, the code that stops EVERYONE — its owner included — instead
of the 2/3 that passes its own tribe. That is what makes the lever a decision
and not a free upgrade: you shut your own door and live with it. `b.raised`
rides in every save (`loadJSON` backfills `false`, so a pre-drawbridge save's
gates load open).
**A PLAYER gate is BORN CLOSED — every tier** (`Bld.finish`): a door nobody
chose to open must never be a road into the castle, and the first opening
runs the ordinary toggle path. Player only — the rival's chief never works a
door, and a sealed gate of its own would trap its army for good. Upgrades
PRESERVE the state the player set, with ONE exception: **a gate that ARRIVES
at the third tier is born UP** (`Bld.finishWallUpgrade`) — the born-"down"
deck was a lie anyway (a reported bug): the deck grid caches against
`_blockGen`, which a mere level bump never moved, so the lowered-looking
bridge carried nobody until the winch was worked twice. Born shut, the first
lowering IS the first winch-work, through the toggle's own
invalidate-then-step-off order.
Shutting the gate on somebody standing in the passage steps them clear via
`Bld.stepOffFootprint` — the step-off `Bld.finish` already did for a footprint
that turns solid, now factored out and shared. `UI.panelSig` carries the
canGateToggle/raised pair so the label flips the moment the order lands.
**A gate opens OUTWARD** (same test): never into the courtyard. The
flood-fill ground read that used to answer this is GONE — too clever, and it
guessed wrong in ways nobody could predict from the map (a reported
opens-inward bug). The rule is now plain geometry (user direction): outward
is AWAY FROM THE TOWN'S OWN ANCHOR — the hall, or the nearest own FINISHED
war camp when that camp is nearer to the gate than the hall is, because a
forward gate belongs to the camp that planted it and its outside faces the
enemy, not home. `Bld._computeOutside` takes the sign of the gate-to-anchor
delta along the passage axis (`R.gateVerticalAt` picks the axis); dead level
keeps the old default (+1). Owner-agnostic, and CACHED per gate against
`Bld._blockGen` (bumped in `rebuildBlock`) so a war camp raised later
re-aims the gates it should — build the block grid BEFORE reading the
generation or the cache is stamped with a number already stale.
**The early tiers' doors are an OVERLAY, not new sprites**
(`R.drawGateWorks`, called beside `drawDrawbridge` on both building-loop
passes): the baked gate sprites are untouched (wall-tower-bond.mjs pins
them), and the overlay paints in fine-grid cells over/under them, easing
through the same `R._dbA` render-state convention (never in a save, settled
on first sight, cleared in `onNewGame`). L2's face ALWAYS overdraws while
finished — its closure IS the portcullis grate sliding in the arch, never
fully out of sight even raised; the flank slides a dark grate rod up the
block's outward edge, standing proud of the coping when open. L1 fully
closed keeps the baked braced door; the moment it moves the passage is
painted open and the leaves take over — the toward-camera face walks SCREEN
columns with honest cos(θ) foreshortening (source-indexed columns collide
when cos is small and the door dissolved into slivers), capped at ~62° so
open leaves never vanish; the away face draws plan-view leaves on the FRONT
pass (under the sprite they were invisible); the flanks hang their hardware
half a cell PROUD of the block's edge, against grass — inside it,
wood-on-wood, the door disappeared entirely. PLAYER gates only: the rival's
always-open state drawn literally would show a passage the player cannot
use, so its gates keep the baked closed-door art they have always worn.
**Which strip, and where it is drawn** (same test): a west-falling flank deck is
the east one MIRRORED about the tile's centre line (a picture-plane rotation, so
a mirror is exact); a north-falling FACE deck cannot be mirrored at all — flipped,
the raised frames would stand below the hinge — so it is authored
(`deckFaceAway`, `Sprites.drawbridge[2]`) and drawn UNDER the gate sprite, with
the curtain and gatehouse occluding its near end. It hinges on the gate tile's
TOP edge, because in a projection that draws terrain from above and buildings
facing you, the ground beyond the wall is the tile above; hung lower it lands on
the gatehouse's own crown and reads as a raft floating over the battlements. Its
visible length SHRINKS as it rises, which is exactly what you see from inside a
castle when the bridge comes up. `R.drawDrawbridge` takes a `front` flag and the
building loop calls it twice — once before the gate sprite, once after — so each
strip answers on the pass it belongs to.

**THE DECK IS A CROSSING** (same test): a drawbridge exists to span the ditch,
so lowered it makes the ONE TILE it reaches across WALKABLE — `Bld.drawbridgeSpan`
is that tile (one step along `gateOutside`, in the axis `R.gateVerticalAt`
gives), `Bld.rebuildDeck`/`deckAt` is the grid of them, and `Path.passable`
carries land over a moat or water tile that a deck lies on exactly as a built
bridge does. Raised, the crossing goes with it: the deck grid drops the tile
AND the gate's own tile turns to code 1, so a closed bailey is genuinely shut —
that is the whole ask, "the army floods out when it's down, nobody good or bad
passes when it's up". Deliberately **owner-agnostic**: anyone may walk a lowered
deck (what they still cannot do is pass the gate itself unless it is theirs,
code 2/3), which is what makes the lever a decision rather than a free wall.
The deck grid is built LAZILY against `_blockGen`, never inside `rebuildBlock`
— working out which way a gate faces needs the block grid to exist already
(`gateOutside` → `gateVerticalAt` → `fortAt`) and building it from inside the
rebuild would recurse — and `deckAt` must force `rebuildBlock` BEFORE comparing
generations, or it reads a stale deck while `_blockGen` is still the old number.

**The deck is its own little atlas** (`Sprites.drawbridge`, `deckFace` /
`deckSide` / `deckFaceAway` / `tileDB`): eight stills per orientation, frame 0
fully down and the last fully up — raising and lowering are the SAME strip read
one way or the other — drawn over the finished gate by `R.drawDrawbridge`.
**ONE TILE TALL, AND IT LANDS ON THE FAR BANK** (operator, build 151: "when
a soldier walks to a level 3 drawbridge it doesn't quite reach across a dug
channel and soldiers walk under the bridge instead of over it. Important
that soldiers walk on the bridge and under the gate"): raised, the deck
stands `DB_LEN` (30 fine cells) tall in the arch it closes; LOWERED it
reaches from its hinge ACROSS THE WHOLE TILE it spans and `LAND` (3) cells
onto the far bank, in every view (sprites.js `REACH` per view; a
west-falling flank deck is the east strip mirrored about `MX`, whose hinge
stands 2·(MX − 16) farther from its bank, so the shared strip reaches far
enough for both). The hinge is the drawn threshold, a few cells INSIDE the
gate's own tile, so a 30-cell board lying down used to leave four to nine
cells of water past its end. The free end swings on the ellipse between the
two lengths — smooth and monotone, no jump on landing. The canvases are TWO
TILES in the fall direction plus `EXT` (9) cells for the landing
(`Sprites.drawbridgeGeo.ext`, read by `R.drawDrawbridge`): the east-west face
is 1 wide × 2 TALL (it lies south, toward you), the north-south flank 2 WIDE
× 1 (the passage runs east-west, so it lies east). Two authored views, like
the gatehouse itself — neither is the other rotated.
**A LOWERED DECK IS GROUND** (`R.deckDown`, `_redrawPic`'s `overMan`): when
the gatehouse is laid back over a man (`R.occludeByForts` → `redrawFront`)
the lowered deck is NOT — it went back over everyone crossing a far-side
deck (the one drawn under the gatehouse), and they walked under the bridge.
The gatehouse still goes over him: under its arch in the passage, and in
front of his feet on a deck beyond the wall. A deck that is up, or on its
way (`R._dbA` ≥ 0.02), stands in the arch like a door and still covers
whoever is behind it. And the north-south deck's plank face
(`DB_DRAWN.SGND` 25) is the line a man's feet are drawn on when he walks
the passage's middle (his box foot is TL/2 − SPRITE_LIFT below the tile's
centre), so he crosses ON the planks; at 18, mid-doorway, he walked a
quarter tile below them, in the water.
**A bigger door needs a plainer gateway.** A full-tile deck stood upright fills
the whole archway, so `gateFaceT3`'s central block was widened (`A0/A1` 11..20,
`AT` 14) and its machicolated gallery over the passage dropped for a plain coped
head — the turrets keep theirs, so the gatehouse still reads as a gatehouse
while the raised deck has somewhere to be. The chains hang from winches at the
TURRET heads (row 6) rather than off the gallery that is no longer there.
**Do not "fix" the edge-on frames.** The face view uses the honest projection —
`yEnd = GND + REACH·cosθ·FORE − LEN·sinθ` (REACH the lying length onto the far
bank, LEN the standing height), the ground reach at `FORE` 1 — which walks the free end SMOOTHLY
across the hinge, through a two-row slab mid-swing that is exactly what a deck
pointing at the camera looks like. Taking a `max()` of the two terms to keep it
"visible" teleports the deck from one side of the hinge to the other in a single
frame. The away view's extent curve is `(REACH − 1.5)·cos(θ)^1.6 + 1.5` rather than a
plain cosine: at this length a plain cosine rounds frames 0 and 1 to the same
pixels and the strip reads as a stutter.
**The swing is render state** (`R._dbA`, eased per gate id): never on the
building, never in a save — the same rule `R._fighting`, `R.collapses` and
`R.deaths` follow, and it is cleared in `R.onNewGame` so reused ids can't
inherit another run's deck angle. The tile seals the INSTANT the order is
given; the animation is only what the player sees. A gate first met already
shut (a loaded save) starts settled rather than slamming on sight.

**The hall rises on the town's shoulders** (`tests/tc-upgrade.mjs`): a Town
Center storey is no longer something you simply save up for. Its price went up
by half (Lv 2 now 300 wood / 225 stone / 45 gold, Lv 3 600 / 450 / 120), and it
must be EARNED: `Bld.tcSupport` counts FINISHED buildings at the hall's own
level and `Bld.canUpgrade` demands `Bld.TC_SUPPORT` (3) of them — three level-1
buildings for Lv 2, three level-2 buildings for Lv 3. One rule serves both
tiers because it keys off the hall's CURRENT level, so the hall is always a
step BEHIND the town rather than in front of it.
**It cannot deadlock**: an ordinary building may only reach Lv 2 once the hall
is Lv 2 (the `Needs Town Center Lv N` gate just above it), so the sequence is
town → hall → town → hall and always terminates.
**Walls and gates do not count.** They have no upgrade of their own — the whole
curtain is raised at once from the Town Center at a village-wide tier — so
counting them would let a line of cheap palisade sections buy the hall's next
storey, which is exactly the shortcut the rule exists to close. Work SITES
don't count either: a building that isn't finished isn't a building yet.
**Owner-agnostic** — the rival's chief builds a town before a hall on the same
terms, and its Town-Center macro-action simply scores something else while it
cannot (a 300-day sim puts the rival's L2/L3 roughly 15–100 days later, never
never-happening). The refusal carries a LIVE TALLY ("Needs 3 buildings at Lv 1
(have 2)"), so `UI.panelSig`'s `tc` branch has to include `Bld.tcSupport(b)` —
that number moves without `ok` flipping, and without it the panel sits on a
stale count.

**A station stands on ground that was WORKED** (`tests/worked-ground.mjs`): the
economic spine. A resource station may only be raised on ground its own
resource was taken out of — a Lumber Camp on a stand you felled (`T.STUMPS`), a
Quarry on rock you broke open (`T.PEBBLES`), a Farm on soil picked bare
(`T.BARREN`), a Hunter's Lodge on a killing ground, a Gold Mine on a seam.
Nowhere else, and pointedly never on open grass. **Why**: without it a village
manufactures resources out of nothing — ten lumber camps in a ring round the
hall, on grass, forever. With it the map's resources are the run's real budget,
the scarce one is FELT, and holding distant ground matters exactly the way it
already does for gold.
**One declaration, in the building's own def**: `onWorked` (the terrain the
station demands) or `onHunted` (the kill mark), plus a `whyGround` line, all in
`CFG.BUILDINGS`. `Bld.stationGround(key, x, y)` is the single predicate and
`Bld.needsWorkedGround(key)` the single question "is this one of them" — adding
a station is one more `onWorked` key and nothing else. `canPlace` calls it, so
every path in the game (the build menu, `Bld.place`, the rival's plotting) is
gated in one place.
**Each refusal is in its own words.** Four stations, four messages, none of them
a shared "bad ground" — and every one of them says what to DO ("a lumber camp
goes on a stand you have already felled"). A joke that does not teach the rule
is a bad error, and the test measures both halves: the messages must be
distinct, and each must name the work that makes its ground.
**Clearing is no shortcut**: `Terraform.clear` leaves GRASS, not stumps — the
resource has to actually be TAKEN, by hand, not bulldozed. **Density does not
matter**: spent is spent, and what the tile happened to hold is not the
question. An ordinary building (a hut, a barracks) is untouched by any of this.

**SPENT GROUND IS A PATCH THAT SAYS WHAT MAY STAND ON IT** (`R.spentSoil` /
`_spentDiscs` / `SPENT`,
`Bld.groundUse` / `stationFor` / `GROUND_WORDS`, `UI.selectGround` /
`groundOffer` / `groundBuild`, `Feel._groundInfo`; tests/spent-ground.mjs —
operator, build 259, on game 1's picked bushes: "Spent berry / orchard plots
are important signifiers for building, but the squares are unnatural…
for someone who doesn't understand the game these spots could be
confusing. We should make spent food, wood and ore tiles clickable letting
you know they're buildable and by what. We may also want to give a slight
nod visually that they're buildable"). **A PATCH, NEVER A SQUARE**:
`T.BARREN` was one opaque sprite of furrowed earth edge to edge (its straight
furrows and cracks read as a laid floor of planks); it now paints the ground
and then the round SCARS where the bushes stood (`_spentDiscs`: three a tile,
hashed off it, plus one across each edge shared with a spent neighbour and one
over a corner four share), loose earth in the soil ramp crumbling into the
grass at its rim, its north-west lip shaded, clods, the odd stone, fallen
leaves in the litter's russet and ochre, a weed at its edge. A scar keeps
`SPENT.M` clear of an open side and of an open corner, so no earth ever lies
on a tile that is not spent soil and no tile's box cuts it; a pure function
of the ground two tiles round, inside the ±2 repaint (cache == rebake). A
ragged inset of a tile-shaped field was tried first and still read as a
rectangle (an edge that wanders off a tile's sides keeps its outline; clamped
short of them it runs flat). `Sprites.blendCol[T.BARREN]` is grass (no soil
fringe past the rim), and `R.floorAt` answers a floor for spent soil by what
it is (its earth no longer fills the band, but laid back over a man it would
still bury him — tests/resource-front.mjs). **A TAP SAYS WHAT IT IS**: with no
unit in hand, a tap on picked-bare soil, a felled stand, broken rock, or a
killing ground WHILE ITS REMAINS STILL LIE THERE (past them it is plain grass
to the eye, and a tap on grass stays a tap on grass) opens a `ground`
selection (`UI.selectGround`, a bridge's kind: no unit, no building, nothing in
a save): its name, "A Farm can stand here", the station's own build-menu
picture, what happened there and whether it grows back, and one button,
"Build Farm here" with its price (`groundBuild` → `suggestPlace(…, {ground:
true})`: the station set out on that very tile, parked and breathing, a tap
from built; a price not in hand opens amber and flashes the bar, as a build
card does). `UI.lastPlace` says `ground`, never `sug`, so the journey's
telemetry never counts it as Mira's suggestion. A station the journey has not
taught yet (`Scenarios.allows`, game 1's `pro-nobuild`) says Mira will teach
it later and offers nothing; ground in another tribe's yard says
`canPlace`'s why. A unit in hand still takes the tap as an order (tap rule 2).
`Bld.groundUse` is the one answer — the station read off the stations' own
`onWorked` / `onHunted`, the words from `GROUND_WORDS` — and the hover note
reads it too. **NOTHING IS PLANTED ON IT** (build 272 — the operator, with a
phone shot of the claim stake beside a felled stand: "the flag on resources
that have been cleared is not needed. Remove that little design feature
please"): the one wooden peg with a strip of the clan's dye that build 259
drove into each buildable patch (`R.claimStakes` / `drawClaimStakes`) is
gone; the tap and the hover say what the ground is for. spent-ground's
`nothingIsPlantedOnSpentGround` draws the frame with every station offered
and with none and holds them equal (the old stake read 270 pixels apart).

**The hunting ground** (same test): the lodge is the one station whose ground is
not terrain at all, so it is REMEMBERED — `G.noteHunt(x, y)` stamps the tile
where an animal falls and `G.huntedAt(x, y)` reads it, on `S.map.hunted`
(idx → day, in every save, `loadJSON` backfills `{}`). Permanent for the run: a
killing ground does not heal. **A wolf's kill counts too** — the mark is
owner-agnostic, stamped in the wild-animal death branch whoever struck the blow,
because the chief never hunts deer and without this the lodge would be the
player's building alone.

**Far ground is a CLAIM, not a second town** (same test): worked-out tiles are
wherever the resource happened to be, which is routinely outside the build
anchor's reach — so a station standing on its own ground is `freePlace` (folded
in as `onItsGround`), exactly like the Gold Mine. And exactly like the Gold Mine
it is an OUTPOST: `Bld._isOutpostSite` took the building key so a far camp
anchors nothing — you may claim the stand, you may not grow a second village
around it.

**Every seat is dealt a fair hand** (`CFG.START_RESOURCE`, same test): the rule
turns a bad deal into an unplayable one — a seat with no reachable trees can
never raise a lumber camp, at all, for the whole run. So `MapGen.generate`
guarantees `START_RESOURCE.min` (3) workable tiles of EACH of forest, hills and
fertile within `START_RESOURCE.r` (14) of both seats, planted on reachable grass
at least 3 tiles out with a 3×3 anti-clump check, and `Units.seedGameNear` puts
a few head of game by each. Three camps still produce meaningfully, so this is a
floor, not a hand-out: the scarce resource stays visibly scarce (3–7 tiles
against 10–59 for the plentiful ones) — you simply always have somewhere to
start. Owner-agnostic; the rival's seat is guaranteed on the same terms.

**The chief plays by the same rule, and works the land to obey it** (same test):
`AI.plot`'s `free()` asks `Bld.stationGround` like everyone else, and a station's
scan reaches as far as its own work parties walk (`WORK_R * 2.4`) rather than the
town's tidy 5–7 tile ring, because the stand it felled is out there. **The
last-ditch spill keeps the station clamp** — it drops the layout clamps, but a
lumber camp offered on open grass is a site `canPlace` refuses anyway, so the
chief burns its whole build turn on a plot it cannot lay, and does it again
tomorrow. No worked ground, no station today; `plot` returning null spends
nothing. And `openingBook` HOLDS for a station rather than skipping it
(`ai.bookWait`, up to 8 days): the felled stand does not exist YET and its own
woodcutters are out making one — skipping would strike the camp off the book for
the rest of the game, while holding forever would deadlock a map with no timber
in reach.
**`AI.workTheLand`** is what makes the ground: spare hands are sent to gather by
hand (the rival had no hand-gathering at all before this — every scrap of its
income came from stations, which is precisely the loop this rule breaks).
`WORK_SPARE` (2) hands always stay home, so the town never runs out of hammers;
work is scanned within `WORK_R` (11) first and only ONE party may range to the
far ring, because scanning the whole board sent woodcutters into barbarian
country; and a gatherer with a hostile inside `WORK_FLEE` (7) drops the job and
runs for the hall.
**A party that leaves the camp takes a spear** (same test): escorting only once
the chief had NOTICED a threat meant the first party out paid for the
intelligence — 19 of 28 villager losses on a rough seed were hands in the field,
cut down by bands that never tripped the flag. Bandits and beasts are a STANDING
CONDITION of the open country, so the escort is priced into every trip that goes
past what the town can answer for. `AI.safeRings` / `safeWork` is what "the
safety of camp" means, and it is ground, never a feeling: within `WORK_SAFE` (8)
of the hall, or under the arrows of a FINISHED tower or war camp. Past that, a
party goes only if a spear is free (`pick(R, safeOnly)` restricts an unescorted
hand to the rings, so the work continues near home instead of stopping); the far
ring needs one too. Under an actual threat the bar is higher still — every party
is escorted, safe ground or not, and with no soldiers at all the work stands
down. The escort needs no special combat code: standing at the work, its own
`acquire` takes whatever comes near, which is the whole job. Measured over three
seeds at day 200, always-escorting roughly halves the bleed and saves the towns
that were failing (a seed that ended on 16 buildings, a level-2 hall, ONE
villager and 53 lost now ends on 28 buildings, a level-3 hall, 15 villagers and
20 lost).
**A CONIFER'S TRUNK IS MEASURED FROM ITS FOOT** (same test): it used to start
at (top + the cone's height) and run four pixels down — and since the cone's
height grows as 2.3× the radius while the foot only moves 0.75×, a big conifer
finished several pixels BELOW its own ground shadow. A dark two-pixel stick
hanging under the tree, which is what read as vertical streaks through the
canopy of a dense wood.

**The trap this cost**: the gather task credited `S.res` — the PLAYER's pile —
flat, whatever the gatherer's owner, because until now only the player ever
gathered by hand. It is owner-aware now, and `S.stats.gathered` still counts the
player's take only.
**And a second-order one**: regrowth is held under a building, and a scar
anywhere on the board is now a building site the chief will eventually walk to.
`tests/ore-finite.mjs` stands `AI.daily` down for its 400-day measurement for
exactly that reason — over that long the rival found the test's scars, raised
camps on them and lost them to raiders, which read as "the forest never came
back".

**THE GROUND REMEMBERS WHOSE HANDS MADE IT** (same test — from a real day-25
CALM save: a rival lumber camp finished 4.5 tiles from the player's hall):
`foreignHome` below is gated on a KNOWN hall, and a peaceful chief that
never scouts has `knownTC` null — so the fog-honest gate was itself the
hole, and the chief's villager marched through the town square it
"couldn't see" to build on the player's stumps, which early in a run are
the only spent ground on the whole map. Every depleted tile now carries
its maker's mark (`S.map.workedBy`, idx → owner: stamped where the gather
task spends the tile in units.js, cleared when the ground regrows in
`G.dayTick`, in every save; a pre-mark save is backfilled by the NEARER
HALL within working range 16 — so a live save's mid-march squatter stands
down at load, not just for ground spent from then on). `AI.groundIsAnothers`
is the rule and `AI.plot`'s station clause asks it: the chief may only
raise stations on ground ITS OWN tribe worked out. Foreign-made ground is
claimable only as a CONQUEST — the maker's buildings within
`Bld.HOME_GROUND_R` of the tile are all gone (a truth-read, allowed
because hidden state may always REFUSE more, never permit more) AND the
chief's own eyes have seen the ground (`ai.seen`; absent reads as unseen,
the conservative direction). A blind chief never squats; a victorious one
may settle the ground it emptied. The player is deliberately untouched by
the maker's mark — their refusals stay exactly the `foreignHome` rule
below, so no new placement message exists to explain.

**And nobody works another tribe's yard** (same test): the rule's own blind
spot, reported from a real day-33 game. Worked-out ground is the only ground a
station may stand on, and early in a run the only worked ground on the whole
map may be the ENEMY'S — the player felled two trees beside their hall and the
chief raised a lumber camp on one of them: **34.7 tiles from its own fire, 5.1
from theirs**, under three of their towers, pulled down three days later. Two
compounding faults. **The scan was a SQUARE**, not a circle: `plot` looped
`dx/dy` over ±`rMax` and `free()` never bounded distance at all, so a station
ring of `WORK_R * 2.4` (26) really reached **37 tiles on the diagonal** —
across a large board. Both square loops now skip `hypot(dx, dy) > rMax`, and a
station NEVER SPILLS past its ring (widening is the right answer for a crowded
hut and exactly the wrong one for a camp, where "look further for worked
ground" is the bug itself). **And `Bld.foreignHome(owner, x, y)`** is the rule
that was missing: ground within `Bld.HOME_GROUND_R` (10) of another tribe's
hall is theirs. It withdraws **only the free PASS** that standing on worked
ground grants (`onItsGround`), never the tile — two halls can sit within ten
tiles of each other on a tight board, and ground beside your own fires stays
yours, decided by the ordinary anchor rule like everywhere else. So a War Camp
may still be planted at the enemy's gate and the military works it anchors are
still legal: a forward base you must hold is a real siege, a lumber camp in
their high street is not. **Fog-honest both ways** — the player's hall counts
against the chief only once it has actually seen it (`AI.knownPlayerTC`, its
own memory), the rival's counts against the player only once its tile is
explored — so neither refusal can be read as a hint about where the other
lives. `AI.plot`'s `free()` and `workTheLand`'s `pick()` ask it too, so the
chief neither plots works nor sends woodcutters into somebody's village.
**And the field work is load-bearing, not decoration**: stubbing `workTheLand`
out on the same seed leaves the rival on **1 building and a level-1 hall** at
day 200 (it can make no worked ground, so it can raise no station at all)
against 28 buildings and a level-3 hall with it. Villagers die out there — 19
of 28 losses on that seed were hands in the field — and that is the price of
the rule, not a fault in it.

**The primary works stand on 2×2** (`tests/footprint.mjs`): the Barracks,
Archery Range, Horse Stable, Siege Workshop, Sappers' Camp, Trading Post, War
Camp and Dock each claim two tiles on a side. The WORKER PLOTS (farm, lumber,
quarry, lodge, gold mine), houses and the whole fortification set (wall, gate,
tower) stay 1×1; the hall stays 2×2 and the wonder 3×3. Sizes are declared in
`CFG.BUILDINGS[key].size` and read through `Bld.size` — never hard-coded
anywhere, so changing a footprint is a one-line edit and everything follows.
**Why it is delicate**: a footprint is not a number in a config file, it is an
assumption threaded through placement, collision, pathing, tap hit-testing, the
rival's town layout and every save ever written. The codebase was already
footprint-aware where it counted (`covers` / `at` / `cx` / `cy` / `reach`, all
exercised by the 2×2 hall), so the work was finding the rules that were being
asked of ONE TILE only because every building but the hall happened to be one
tile big.
**A building keeps the ground it was RAISED on** (`b.sz`, stamped in
`Bld.place`, in every save): `Bld.size` is polymorphic — pass a BUILDING and
you get its own footprint, pass a KEY and you get what a new one would claim
today. The two are deliberately allowed to differ, because a save written when
these works were 1×1 has neighbours packed hard against them; had they all
claimed a second row and column on load they would have swallowed each other,
and a loaded town would have had buildings inside buildings. So old buildings
are GRANDFATHERED (`loadJSON` stamps `Bld.legacySize` where `sz` is absent —
the pre-change table, `tc: 2`, `wonder: 3`, everything else 1) and never
migrated: nothing moves, nothing is deleted, and the town the player left is
the town they get back. The cost is cosmetic and heals as they rebuild. **Every
INSTANCE call site passes the building, never `b.key`** — that is the whole
discipline this rests on, and the test pins it.
**Placement validates the WHOLE plot**: `canPlace`'s footprint loop already
covered buildable ground; the gold-seam clamp now runs across the footprint too
(a 2×2 dropped one tile off a seam would bury the map's rarest ground without
ever standing on it), and `Bld.dockSiteOk` checks that the whole quay floats and
that a walkable shore touches any of its flanks — not just the anchor tile's.
**The rival's clamps are asked of every tile** (`AI.plot`'s `everyTile`): the
reserved wall ring above all, since `tests/wall-line.mjs` says a building may
never be part of the line and a 2×2 makes that a four-tile question. Two
deliberate exceptions: `stationGround` is anchor-only (every station is 1×1 and
`onWorked` is a statement about the tile it stands on), and REACHABILITY is a
`some` rather than an `every` — a builder has to stand beside the works, not
beside all four corners. `crowd` counts the ring around the whole footprint
(and each neighbour once), and `rMax` grows with the footprint, or a walled town
runs out of places a barracks fits and spills every hall outside its own ring.
**The art is not stretched** — building sprites are authored at 64px and were
being DOWNSCALED into a 1-tile rect, so at 2×2 they now draw 1:1 and are
sharper than before. What is off is the relationship to the plot, not the
resolution: the hall no longer reads as the biggest thing in the village now
that eight other works match its footprint, which is what the real art pass
has to answer.

**Placement has ONE truth, and the truth wears codes** (`tests/placement.mjs`):
`Bld.canPlace(owner, key, x, y, opts)` is the single authority on "may a
building stand here" — the placement grid's tinting, the ghost's verdict, the
confirm's re-validation, `Bld.place`'s callers and every rival-AI site ask IT
(the one historical bypass, `maybeWonder`'s raw `Bld.place`, now asks first).
Every refusal carries a machine-readable `code` beside its human `why`
(`blocked`/`ash`/`seam`/`needSeam`/`ground`/`reqTC`/`unexplored`/`unique`/
`max`/`anchor`/`staging`/`edge`/`water`/`shore`/`sealed`/`shadow`/`cost`), so UI styles
by code, never by string-matching. Two opts, both about WHO pays for what:
`noCost` (affordability is a separate STATE — the amber "scout the spot
you're saving for" grid, ✓ disabled, missing goods named — never a tile
refusal; the cost check stays LAST so money never masks a ground problem)
and `noSeal` (the seal flood is validated on the PICK — ghost tile, confirm,
AI validate-on-pick — never on the scan; the exact rule `pickSealFree`
follows). **The seal check** (`Bld.wouldSeal` / `_openToBorder`): the stone
that would cut the owner's hall doorstep off from the map's border ring is
detected — and for the PLAYER it is a WARNING, never a refusal (a reported
bug: the old hard refusal blocked deliberately shutting your own ring, which
is the whole point of a walled town). `canPlace` returns
`ok: true, warn: 'sealed', warnWhy` — the placement chip shows the warning
on a valid ghost, the confirm and the wall line-drag toast it once when the
sealing stone actually lands — while the RIVAL stays hard-refused
(`code: 'sealed'`): a corked chief is a pathology, and prevention is cheaper
than `AI.cutTheCork`. Gates are exempt (they open for their owner, and a
ring with one closes warning-free), it only fires while the town is
currently OPEN, wall/gate SITES count as solid (intent counts), it hides
behind a cheap all-perimeter-open prefilter, and the no-candidate flood is
cached per (day, `_blockGen`) with the force-rebuildBlock-first discipline.
**The flow** (ui.js `enterPlacement`→`exitPlacement`): arming seeds a ghost
at the nearest valid cell to the view centre; the VALIDITY MAP is built once
and re-built only on real change (`_blockGen`, day tick, a 1.2s fog-creep
heartbeat) — never per frame; taps JUMP the ghost (never commit); a press ON
the ghost drags it (footprint centered on the EXACT tile under the finger —
a lift-above-the-thumb draft read as placing two tiles high in play — with
`PLACE_HYST` stickiness so a boundary finger never flickers);
elsewhere still pans, two fingers still pinch; release parks it and the ✓/✗
pair (44px, BENEATH the footprint — under the doorstep, not on a neighbour's
roof — flipping above only when the bottom bar is tight; chip on the opposite
side) appears in place of the pre-park ✗ row (`#placeBtns.pre`, below);
✓ RE-VALIDATES from scratch — the tint is never trusted.
**The confirm throws dust** (`R.poofSheet`/`startPlacePoof`/`drawPlacePoofs`):
a ring of two-tone dust billows out from UNDER the new site on all four
sides — the materials landing — 10 pre-rendered frames per footprint size
(≥5 by contract), one 600ms run, drawn over the units like the collapse
dust; render-side only (`R.placePoofs`, the `R.collapses` rule), cleared in
`onNewGame`, never in a save. Esc = ✗
(menu back, choice intact), Enter = ✓, hover moves the ghost on desktop. The
wall keeps its line-drag flow untouched (tests/work-order.mjs owns it). A key
with NOWHERE valid to stand (a farm before any soil is picked bare) never
opens a ghostless mode — enterPlacement toasts the station's `whyNone` as a
note and stays in the menu.
**The look** (render.js `drawPlaceGrid`/`drawPlaceGhost`): a quiet surveyor's
lattice over valid ground, cached full-map like the terrain (repainted only
when the map or the amber state changes — one blit per frame); framed cells
and slashed obstructions only NEAR the ghost, so detail follows the finger;
true art in the ghost (bldSprite + blitBld — a PNG ghost keeps its anchor);
state never rides on color alone (slash/check/hourglass shapes); effect
radii (tower range, farm orchard reach, war-camp range + build reach) as
dashed rings. Measured on the dense day-320 save: frame p50/p95 UNCHANGED
with the overlay on, map build ~1–11ms on entry only. `UI.cue` is the
subtle haptic tick and hands its sound to `Sound` (localStorage `neo-sfx`='0'
silences it; **THE GAME'S VOICE** below). All placement state is UI-local, never saved;
`exitPlacement` is the only exit and newGame/loadJSON both call it.

**A STATION'S CARD SAYS THE WORK FIRST; PLACEMENT SHOWS ITS WAY OUT FROM
ARMING** (tests/worked-ground.mjs §11, tests/placement.mjs §16–17, PX-07,
PX-11). **ONE STYLE FOR REFUSALS: the work first, as a verb the player can do
(Fell / Break / Harvest / Hunt), then the rule after a dash.** A station card
with nowhere to stand says its `whyNone` (`CFG.BUILDINGS`, ≤16 words,
distinct, naming its work) as a `'note'` from `UI.enterPlacement`'s
no-ground branch, and the dock's and the generic fallback are notes too; the
`whyGround` jokes are unchanged and stay the refusal on a TILE (`canPlace`'s
why, the ✓'s toast, worked-ground's keyword checks). The chip, clipped at
260px, shows `UI.PLACE_GROUND` ("Fell trees here first") for the station's
own refusal alone (code `'ground'` whose why is its `whyGround`), so the
burnt wood's ash keeps its own words. **THE WAY OUT SHOWS FROM ARMING**:
until the ghost is parked `#placeBtns` wears `.pre`, the ✗ alone in a FIXED
row at the map's foot ABOVE the BUILD button (CSS-placed with the safe-area
insets, no layout read), beside `UI.PLACE_HOW` (`#placeHow`, which lets taps
through like the chip). It is never laid over the BUILD medallion or "▴
Panel" in its place (build 271 — the operator, with a phone shot of the ✗
and its line across the medallion: "getting an overlay of cancelling a build
on top of the Build button is bad"; the row's layer is over the bar's, so
`onTop` could not see it and the check compares the rects,
`andTheRowNeverLiesOverTheBuildButton`). It never rides the ghost — a real tap 20px under an
unparked ghost still jumps it, and that is pinned — and it stands aside
during a drag (a release over the ✗'s spot parks the ghost and placement
stays armed: §17's click tripwire, real mouse input) or with the build menu
open. The ✓ still waits for the parked ghost. The Wall says how its line
tool works as it arms (a note), and a laid line's summary is a note too
(with no level it was shown nowhere). The ✓ asks for `cue('place')`
('confirm' had no voice; with the music on it is still quiet behind it).
**B-06 IS NOT FIXED**: a one-finger drag with the Wall armed still lays and
pays for a line on release, no confirm, no undo — only the words are new.

**The boot sequence** (`tests/boot.mjs`): the game used to open on a BLACK
screen wearing a live HUD — a resource bar, an empty minimap, "Day 1", a
pause button and the collapse arrows, all over nothing, for as long as the
scripts took to parse. Three rules fix it.
**THE LOADING SCREEN IS THE TITLE'S OWN GLEN** (the NIGHT since build 106 —
`assets/ui/title/night-{wide,tall}`; everything below holds for it) — `#splash` shows
`assets/ui/title-bg` (webp served, jpg fallback) at `object-fit: cover`:
the SAME file, drawn the SAME way, in the same full-bleed box as
`#scrTitle`'s `.tbg`. So the lift has no scene change in it at all — the
two images are pixel-identical, the glen simply stands still, and the logo
and plaques POP IN on top of it (`Boot._try` adds `.popIn`, fired at the
lift rather than when the title screen is first shown, which happens early
and BEHIND the splash where nobody would see it). It also halves the boot's
image weight: one picture instead of a poster and then a backdrop.
**THE POP CAN NEVER STRAND AN INVISIBLE MENU** — nothing sets a resting
`opacity: 0`; the hidden state lives ONLY in the keyframe's `from`, held
through the stagger delay by `both`. A title whose `.popIn` never lands
(JS died, `Boot.force` drove straight in, the class got refactored away)
shows every element plainly visible, which is the same failsafe reasoning
as `FAILSAFE_MS`. `prefers-reduced-motion` keeps the arrival and drops the
movement. `tests/boot.mjs` pins both halves.
**THE SPLASH IS DECLARED IN THE DOCUMENT** — `#splash` is the first element
in `<body>` in index.html, with INLINE styles (fixed, full-bleed, `#0d0b08`)
and its own inline `<script>` right underneath. That placement is the whole feature: anything a script
injects paints black first, which is exactly the flash the splash exists to
hide, and the skip listeners must be armed before any external script has
parsed or the session's first tap is swallowed. **The lift needs BOTH the
hold and the readiness** (`Boot.HOLD_MS` 3000, `FADE_MS` 450): a tap
(`pointerdown`/`touchstart`/`mousedown`/`keydown`) skips the WAIT, never the
readiness — `Boot.markReady()` is called from INSIDE the title's first
painted frame (game.js's load handler runs `G.frame` by hand, then marks),
because lifting a frame earlier uncovers the very gap the splash covers.
`FAILSAFE_MS` (9000) marks ready regardless, so a broken boot can never
strand the player on a logo, and `Screens.show('playing')` calls
`Boot.force()` so entering a game always retires it instantly (which is what
keeps the whole test suite unaffected).
**THE LIFT IS WRITTEN INLINE, NOT AS A CLASS** — the element carries its own
inline `opacity:1` so it can paint before any stylesheet is parsed, and an
inline property outranks every rule: a `#splash.lift { opacity: 0 }` rule
silently does nothing and the splash reads as a hard cut. There is
deliberately no such rule; `Boot._try` sets `el.style.opacity` directly. (The
contract catches this by sampling mid-fade on a real clock — a transition's
first tick lands on the style recalc AFTER the change, so two rAFs in it can
still read exactly 1 and prove nothing.)
**IN-GAME CHROME IS GATED ON A GAME EXISTING**: `#topbar`, `#bottombar`,
`#miniWrap`, `#miniToggle`, `#armyBar`, `#toasts` and `#placeUI` are
`display: none` by DEFAULT and come back only under `body.ingame`, which
`Screens.show` sets for the playing screen **and only when a real, non-demo
game is live** — the title runs a demo world in `S` and must never wear a
resource bar. The gate subsumes the old `body.shell` hide (a shell screen is
never `playing`), so there is ONE rule for "is there a game to wear chrome
for". `R.topReserve`/`bottomReserve` need no change: they learn lazily and
only latch a measurement above their sanity floor, so a hidden bar simply
re-measures once it returns.
**THE SHELL TRACKS THE DYNAMIC VIEWPORT** (same test): iOS Safari resolves
`height: 100%` against the SMALL viewport, so with the toolbar retracted the
strip it frees at the bottom lay OUTSIDE the page — every shell scene
(title, splash, the defeat card) sat visually high over a black band and
read as top-justified, even though each was correctly centred inside its
own (short) box. `html, body` take `height: 100dvh` under `@supports` — a
supplement to the `100%` fallback, never a replacement — and the splash
carries `min-height:100dvh` INLINE, because it must cover the screen before
any stylesheet parses. Every absolutely-anchored layer (`#c`, `#shell`,
`.screen`, `#bottombar`) hangs off the body box and follows it for free.
**AND THE PAGE IS SIZED BY MEASUREMENT, NOT BY CSS UNITS** (same test,
`andThePageIsSizedByMeasurement` — from the report that beat the dvh fix): on
the user's device `100dvh` STILL resolved ~60pt short of the screen while a
`position:fixed; inset:0` element (the splash) demonstrably filled it — the
fixed-positioning viewport was the one box the browser got right. So an
inline script in index.html keeps a hidden fixed full-bleed PROBE in the
document, measures its `offsetHeight/Width`, pins `documentElement` and
`body` to those PIXELS inline, and dispatches a `cf-fit` event; it re-fires
on resize / orientationchange / `visualViewport` resize plus two settle
timers (250ms/1000ms), and only writes when the number actually moved. The
dvh rules stay as the no-JS fallback, never removed. `R.resize` reads
`document.documentElement.clientWidth/Height` (the pinned box) rather than
`window.innerWidth/Height` — the inner size is the very number that lied —
and `R.init` listens for `cf-fit`, so the canvas snaps to the measured box
the moment it settles.
**The notch is ONE variable**: `--safe-top` = `calc(max(env(safe-area-inset-top,
0px), var(--safe-min)) + var(--edge-clear))`, read by every top-anchored rule,
and it means where READABLE chrome may start — below the status bar AND below
anything the system draws beside it. env()'s own DEFAULT keeps it valid where
`env()` is unknown (without it the whole `calc()` is dropped and the bar loses
its inset entirely); the other two parts are 0 unless the page runs UNDER the
clock.
**THE STATUS BAR IS OPAQUE** (`apple-mobile-web-app-status-bar-style` =
`black`; tests/boot.mjs §5 — a reported home-screen screenshot: the top bar's
first row, the food/wood/stone/gold counters, blurred and dimmed, the second
row sharp). Nothing in the game changed: iOS did. From **iOS 26.1** a
home-screen app whose page runs under a TRANSLUCENT bar gets a system blur and
dark tint (the document's background colour) over the status strip, reaching
PAST the inset — ~32pt below a 59pt inset on the reporting iPhone, ~38-45pt
below a 62pt one on a 16 Pro Max — and no page setting removes it (WebKit's
top-edge colour extension, which hides that blur in a Safari tab when a fixed
box spans the top, evidently does not run in the home-screen shell: this
page's fixed full-screen body would qualify, and the blur was there anyway).
The counters sat at inset + 5px, inside it.
With `black` the clock keeps its own band and the page starts beneath it, so
nothing is ever under the blur. An OPAQUE bar is what a field report verified
sharp on a real iPhone (iOS 27, the tag removed and the app re-added) and what
the reply on WebKit bug 317153 recommends (remove the tag); `black` is the
opaque style that says what this dark game wants — a black band under a white
clock — rather than one sampled from whatever art is at the top edge, and if
a build ever ran it translucent the clearance below still holds. It also ends
iOS 26's "one status bar short" bottom band (bug 301108). **iOS reads the tag only
when the app is ADDED**, so an install made before the change keeps the
translucent bar until it is removed and re-added — and is defended, not
abandoned: `html.ios-app` (`navigator.standalone`, set in the boot block)
gives it `--edge-clear: min(inset × 100, 32px)` — a REPORTED inset in the app
means the page is under the bar, so an opaque-bar install (inset 0) and an
iPhone on its side (no status bar) get none — and `html.ios-app.under-bar`
(the page-fit script: upright and as tall as `screen` itself) gives an
under-the-bar install that reports NO inset the old 44px `--safe-min` floor
and the same 32px step (some builds did report zero: the
clock-on-top-of-the-food-counter bug). **32px is the band measured on the
reporting iPhone** (it ended ~32pt past a 59pt inset); it was 46px, the
deepest reach on any phone, and the operator ruled that "down a row too far
— maybe half a row higher": the clearance costs map on every old install,
and under the blur shows only the bar's own wood. A 16 Pro Max's deeper band
(38-45pt) may brush the top of the first row on that model, the accepted
trade; re-adding the app (the opaque bar) removes the question entirely. The floor used to be raised on EVERY
standalone launch, which under an opaque bar is a 44px dead strip — and was
one in landscape all along. The browser tab stays on the real `env()` value.
The contract emulates each mode at the reporting iPhone's size (Chromium's
`Emulation.setSafeAreaInsetsOverride` drives `env()`) and MEASURES where the
counters land, the minimap below them included; run on the pre-fix page it
reproduces the report (counters at 64px under a 59px inset).
**AND AN OLD INSTALL ONE STATUS BAR SHORT KEEPS THE BOX IT IS GIVEN**
(builds 234-235, same test §5 — the operator's home-screen screenshots). On
iOS 26 an old translucent install reports its top inset (59) yet is handed a
page one inset short of the screen (793 of 852), and a bottom inset past the
home indicator's (~52). **THE BAND BELOW THE PAGE IS NOT THE PAGE'S**: build
234 read it as the root's paintable black and stretched html/body over it,
and the operator's screenshots read the picture ending at 793pt whatever lay
under it — every panel's buttons went under the band, out of sight ("Now I
can't see the details for any of my military units or villagers"). Measure a
screenshot before trusting a theory about what is paintable. So the page-fit
script keeps the probe's box and marks the install `html.short-app`
(standalone, upright, a reported top inset, and `page + inset` is the screen
±2 — an opaque-bar install is short by the same amount but reports no inset),
and since the home bar lies in that band, off the page, the page owes it no
clearance there: `--sab` (THE BOTTOM INSET IS ONE VARIABLE, `env(safe-area-
inset-bottom, 0px)`, read by every rule in index.html and the JS stylesheets
that clears the foot — the shell screens, the Marketplace's case, the deck)
and `--safe-bot` (`min(var(--sab), 34px)`, the in-game bottom chrome: the
bar's foot, the BUILD button, the placement row, the deck sheet and the aim
bar) are both 0 under it. A new rule reads `var(--sab, env(safe-area-inset-bottom,
0px))`, never the raw inset.
**TWO ICONS, BECAUSE THEY ARE SEEN AT TWO SIZES** (same test): the
home-screen icon and the browser-tab favicon are DIFFERENT DRAWINGS, not one
file resized. A home-screen icon is looked at around 60px and can carry
modelling — firelight on a wall, a ground pool, a vignette; a tab favicon is
looked at around 16px, where every one of those details resolves into mud, so
it wants flat facets and one silhouette. **The icon is the CAMPFIRE** — the
author's 1254px pixel-art fire on its stone ring, gold-framed on dark green —
and the home-screen files are that art downscaled (stepwise halving, then one
resample, flattened onto the art's own green; never a crop of the promo image
— a crop is a screenshot, and a screenshot at 60px is a texture). The frame
sits ~7% in from the edge with its own rounded corners, which is what keeps it
clear of the squircle mask. The favicons are a SEPARATE 16-grid campfire
authored by hand in nine flat colours (flame, embers, logs, two greys of
stone, the same green), drawn 1:1 at 16 and nearest-doubled at 32 — the
supplied art's frame and embers are exactly the detail that turns to mush
there. The render script is scratch (`icons.mjs` in the session), not a build
step; re-rendering means supplying the master again.
`assets/ui/icon-180.png` is the `apple-touch-icon` and `icon-192.png` the
Android/tab size, both the DETAILED drawing; `favicon-32.png` and
`favicon-16.png` are the LOW-POLY one. `tests/boot.mjs` pins that a small
favicon is declared, that each file is genuinely the pixel size its `sizes`
attribute claims, and that the tab art is a different file from the
home-screen art — the check that stops the pair quietly collapsing back into
one image.
Rules that hold for both: **no wordmark** (iOS prints the app's name under the
icon already and lettering inside it is mush at 60px), **fully OPAQUE** (iOS
composites black behind any alpha), subject centred on its OWN bounding box
with margin so the squircle mask never clips it, and a DARK ground — a green
icon camouflages against a green wallpaper, and an icon has to hold its edge
on any wallpaper.
**And nothing on the critical path is heavy** (same test): the splash is the
FIRST paint of the session, so its image is what the player waits on — and
since the loading screen became the title's own glen there is only ONE such
image for the whole boot (the night's now: night-tall.webp ~55KB, night-wide.webp
~87KB, a jpg behind each — the glen's numbers below are history). `assets/ui/title-bg.webp` (~264KB) is served inside
a `<picture>` whose `<img>` still points at `assets/ui/title-bg.jpg`
(~385KB), the fallback, never removed; the `<picture>` carries
`display:contents` so the `<img>` stays the flex item. Before this the boot
fetched the poster AND the backdrop (~456KB of WebP between them), so
sharing the file was a saving as well as a seamless lift.
`theSplashIsServedLight` / `andItIsGenuinelySmaller` /
`butTheBaselineStaysAsTheFallback` / `theLoadingScreenAndTheTitleShareTheirGround`
pin it. **`assets/ui/logo.*` is the PROMO POSTER and is no longer on any
path** — the full scene with the wordmark baked in, kept for store/promo
use, referenced by nothing; do not "restore" it to the splash.
The home-screen icons are OPAQUE RGB PNGs (colour type 2 — a canvas
`toDataURL` always writes RGBA, colour type 6, which the contract refuses, so
the pixels go through a small hand-rolled encoder) at ~60-67KB each; the
favicons are PALETTE PNGs (colour type 3, which is why the opacity check
accepts 3 alongside 0 and 2) of a few hundred bytes. None of it is on the boot
path. There is no `icon-512.png`: no web manifest reads one, and it was the
heaviest file in the set.

**The title is the painted glen** (`tests/boot.mjs`, the title block — the
night since build 106, see **THE NIGHT TITLE**; the glen files stay in the
repo on no path): the
menu no longer sits over the drifting demo world — it sits over SUPPLIED ART
(`assets/ui/title-bg.webp` served, `.jpg` fallback, declared in `#scrTitle`'s
own markup so the fetch starts with the HTML parse, behind the splash). The
art is delivered with a frame baked into its edges; the shipped asset is
cropped 20px per side so no dark arc ever shows at a viewport corner (the
crop+encode is a scratch script, not a build step — there is still no build
step). **The logo and menu ride as ONE CENTRED BLOCK**: the art frames an
open corridor down the middle and that corridor is the ground the menu
stands on, so `.tcol` is `justify-content: center` and nothing else shares
the column. (The cloud/map chip that used to sit at the foot is GONE —
`Screens.renderChip` already returned early on a missing element, so
removing it needed no JS change; cloud state still reaches the player
through the Load screen.) The demo world still runs behind the image, deliberately
untouched: it is the no-image fallback, and the other shell screens still
show it through their translucent gradients.
**The wordmark is SWAPPABLE BY FILENAME** — drop `assets/ui/title-logo.png`
in and it replaces the type, the same rule the building art follows, with
no code change and no manifest. `#logoArt` starts `display: none` and
reveals only on a successful decode (`onload` adds `.hasLogoArt`, which
hides BOTH the `<h1>` and the tagline — the shipped art carries its own
banner, and two taglines is worse than none); a 404 fires `onerror` and the
element removes itself, so a repo without the file keeps the CSS wordmark
instead of flashing a broken image. Authored art WINS and the type is the
fallback — never both drawn. **The art must be genuinely TRANSPARENT**
(`theShippedWordmarkIsTransparent`): it stands on the glen, so a PNG that
lost its alpha — a round trip through JPEG will do it — reads as a black
box nailed to the meadow, and would pass every other check because the file
still loads. Palette PNGs count only WITH a `tRNS` chunk.
**And the MENU IS SET LIKE THE LOGO'S BANNER** (`--menufont`, Cinzel,
self-hosted ~25KB, `text-transform: uppercase`): inscriptional Roman caps,
warm cream, hard dark under-edge — the same lettering the art's own ribbon
wears. The pixel face (`--pxfont`) reads as a computer terminal beside that
art and is now only the wordmark's fallback.
**NO LABEL MAY RUN OFF ITS PLAQUE** (`noTitleLabelRunsOffItsPlaque`): caps
are WIDER than the pixel face was, and the three-across row is the pinch
point — three buttons split the menu's width, leaving each about 100px for
an icon, a gap and a label. `nowrap` keeps each on one line and a
`max-width: 359px` step-down handles the narrowest phones still in service
rather than shrinking the type on every handset. The check MEASURES the
live page (label width vs the plaque's inner box) at 320/359/360/375/390/
430 — both sides of the breakpoint — because an overflowing label throws
nothing, wraps nothing and fails no other check: it is just quietly clipped
by the plaque it is written on. Re-run it whenever a label's text changes. **The buttons are carved
plaques** (`#scrTitle .abtn`): dark outline, tan rim, top/bottom bevels,
faint vertical grain, four nailhead studs (`::after`), and a HARD 4px drop
shadow; pressed (`:active`) the plaque translates 3px down, the drop
collapses, the bevel inverts and the face darkens — the press reads as wood
going INTO the frame. Continue is the one green plaque with the gold rim;
disabled it keeps its body and desaturates (`filter`, opacity stays 1 —
the global `.cant` ghosting reads as a rendering bug on a solid plaque).
**The icons are drawn, not typed** (pinned): NO title button carries an
emoji — Apple's glossy 3D set beside pixel art is the loudest "web page"
tell there is. The three HERO plaques carry an inline pixel-SVG (`.pxi`,
`shape-rendering: crispEdges`), which is part of what marks them primary;
the narrow secondary row (Settings / Guide / Load) is deliberately TEXT
ONLY, because an icon in a plaque that size costs about a third of the
label's room and forces the type down to fine print beside the big three.
Two checks, so the split is intentional rather than drift:
`theMenuIsDrawnNotTyped` (no emoji anywhere) and
`andTheHeroPlaquesAreIconed` (exactly the three big ones drawn). The other
shell screens still wear emoji and are the obvious next pass. **The display face is Pixelify Sans** (`--pxfont`, self-hosted
OFL latin subset, ~12KB woff2, title screens only — never the HUD): its C
CLOSES when set bold — weight 700 at 46px reads OLANFIRE, so the wordmark
is weight 500, and below 40px (the landscape media query) weight 400 — a
size-dependent glyph trap that must be re-checked in a screenshot whenever
the logo's size or weight moves.

**TERRAIN V4 — THE GROUND AND WATER OF A PLAYED WORLD** (`js/terrain.js`,
`js/terrain-core.js` generated from `tools/terrain-core.src.js` by
`tools/build-terrain-core.cjs` — edit the SOURCE and rebuild, the contract
refuses a stale core; `tests/terrain-v4.mjs`; operator, 2026-11-01: "Fix v4,
push to production… keep a rollback path to the prior renderer"). The core
paints 8x8-tile chunks at 64 texels a tile in Web Workers, from fields built
once per world (an SDF of the water, the shade window round the trees, the
grass and the shore materials); `TerrainX` composites them by hooking the one
`drawImage` of `R.terrainCache` in `R.draw`, clipped to the board, and then
lets the cache draw OVER them. **The cache becomes a LAYER**: `setPainters(true)`
stands the classic ground down (paintGround, paintWaterIn, blockShade,
terrainEdges, grassCover, the shore layer, the living water, every decal but
fern and leaf) and keeps what a player READS — the trees, the rock, the ore,
the worn roads and a star's crater (`hueTint` keeps `wearPaint` and
`craterPaint`). Three rules came out of shipping it. **THE RESET IS A CLEAR**
(`R.drawTile` wrapped with `clearRect`): the classic painters reset a repainted
tile by painting its ground opaque, so stood down nothing erased it and a
felled wood kept its trees over the new ground (`andItsOwnLayerRepaintsAsItRebakes`,
cache == rebake after fellings and quarries). **AN EDIT REBUILDS THE SHADE
WINDOW ROUND ANY CHANGED TILE**, not just a wooded one (a dig into the water
re-lays the trees on its bank), so the core's patched chunks equal a core
built from the edited world (`anEditPaintsWhatARebuildWould`). **THE PURGE
WATCHDOG READS THE RIM** (above, the black map). **WHO GETS IT** (`Terrain4`,
the switch at the foot of js/terrain.js): a run founded or loaded; the title's
demo keeps the classic painters. **A NEW WORLD'S GROUND STARTS AT ONCE** (`TerrainX.activate`, the worker's `'world'`
message — the prologue's load pass): the shade waits for the TREE catalog alone
(`Assets.whenTreesIdle`, raced with the whole world's art and 8 s) — it is the wood's and
the deposits' own stamps, never the hundreds of buildings and kit pieces a cold phone is
still fetching; the workers are started before this thread's own core takes its world,
so the two set-ups run side by side; and a worker no longer builds the busiest shore
chunk twice as a warm-up before the first chunk asked for (0.7–1.5 s on a desktop held
every new world's ground back — the JIT warms on the view's own chunks). **THE WAY BACK NEEDS NO DEPLOY**: the kill
switch `CFG.TERRAIN.V4 = false`; the link `?terrain=classic`, remembered on
the device in `neo-terrain` until `?terrain=v4`; a browser without Worker,
OffscreenCanvas or createImageBitmap; and a FAILURE — a worker `onerror` or an
exception in the activation calls `Terrain4.fail`, which stands V4 down for
the session and repaints the world with the classic painters at once. **The
classic painters stay the rollback renderer, whole**, and the suites that
measure THEIR pixels (land, wild-grass, worn-paths,
frame-hotpath, gold-mine) load `?terrain=classic`; a new suite that reads
ground pixels must say which renderer it measures. The V4 review's three
fixes live in the core and the kit: **BEACHES TAPER BY DOMINANCE** (a shore
pixel's material was an argmax nudged by fine noise, so where sand and grass
weighed alike whole strips flipped into square teeth; the band now narrows by
how strongly its material leads, to nothing against grass and to the
neighbour's width against another material, wandering on a half-tile noise);
**A MOUNTAIN PIECE IS CUT ON A WANDERING LINE AND INKED** (`MTN.CUT_ALLOW_*`,
`CUT_WANDER`: the signed distance into the forbidden tiles, always inside the
honesty bound, the cut's rim taking the piece's own darkest colour; coverage
counts ROCK — a green skirt weighs `KIT_GREEN_W` 0.3 — and a tile needs
`KIT_SHOW_MIN` 0.3 of it; the cut is decided per TILE where its 3x3 agree and
per pixel only on a border, or the worst map's first bake rose from ~0.9s to
~1.5s); **ORCHARDS ARE SCATTERED** (twelve variants per density, small and
large trees mixed, never in rows).
**THE CHUNKS MEET WITHOUT A SEAM** (`R.snapper`, `TerrainX.drawGround` /
`drawStandIn`, `Roads.draw`; tests/terrain-v4.mjs §13 — operator, build 191:
"grid lines are appearing on the map… on mobile there are no lines… You
should never see grid lines"): a chunk (and a tile of road) is drawn into a
world rect whose edges fall between device pixels at most zooms, and a
GPU-backed canvas (desktop Chrome) antialiases the edge of every image it
draws, so the pixel two neighbours share was covered twice at part strength
and the black under the ground showed through — a dark hairline every eight
tiles. The headless software canvas the suites ran on drew no seam, which is
how it shipped. `R.snapper(g)` moves each rect to whole device pixels under
the transform in force, every edge rounded on its own, so neighbours meet
edge to edge (half a device pixel of movement at most; a rotating transform
is left alone). Anything else drawn as ABUTTING pictures goes through it
too. §13a measures the rects (any browser, the snap stood down as the
control); §13b reads the pixels in a GPU-backed Chromium (ANGLE over
SwiftShader) and says so when the control shows no seam there.

**TERRAIN V5 — THE LAND'S REGIONAL CHARACTER** (`js/terrain-v5.js`, the `P5`
branches of `tools/terrain-core.src.js`; `tests/terrain-v4.mjs` §8–11; operator,
2026-11-01, after three rounds on the /test126/ page: "I trust you, fix and push
everything to production"). V4's painter given a REGION: the landform the
generator rolled picks one of five landscapes (`TerrainV5.AUTO`: highland karst,
steppe valley, island garrigue, Tuscan valleys, Carpathian foothills) and a few
WORLD FIELDS, built on the main thread beside V4's (`TX.buildFields` is wrapped;
`TX.world()` carries the region as `R5`), say how it looks: elevation `e5` (lit
continuously from a C2 spline read, `tfc` — never a contour band), moisture `m5`,
geology `g5`/`k5`, vegetation `v5`, the arid plants' mask `s5`, plough `p5`. With
`R5` null the core paints V4 byte for byte. Rules the three rounds wrote down:
**ZONES ARE BROAD AND BLEND** (moisture noise at ~9 tiles, one soft pass, the
grass HUE drifts across a wide band between dry, ordinary and lush while the
blades keep their crisp steps — the hard per-pixel switch read as a checker);
**NO STANDING SHRUBS** (cones and bushes off the grass read as trees that cannot
be cut — the dry land carries a few squat plants of its own, in a few tiny
patches gated twice); **FOOD SITS DEEP IN THE GREEN** (lush grass and no bare
earth within ~2.5 tiles of a FERTILE tile, at least ordinary sward by the woods);
**DRY GROUND IS DRAWN LIKE THE GRASS** (tufts thin in CLUMPS over dusty soil —
never per-pixel speckle — with a ranked gravel texture whose density field shows
a few or many of the same stones, cracked clay and alkali crust; bare ground is a
CONTINUOUS tone between its ramp's steps, never flat plateaus); **ROCK IS
WEATHERED STONE** (a soft mottle and a few long wandering cracks, `CRK2`, with
grass in some — the bevelled slab texture read as a mattress), **ringed by its
own rubble**; **A MOUNTAIN RISES OUT OF ITS OWN TALUS** (within ~2.5 tiles of a
mountain tile the ground takes the kit's own rock colours, `P5.mtn`, sampled
from its pieces, strewn with its stones; V4's olive scree patches stand down
under V5 — the pale plain against the kit read as stickers). **THE FIELDS ARE
CACHED, NEVER STALE**: every edit rebuilds them (`noteEdit` diffs every field
against its snapshot and repaints round what moved), so the noise, the field
mosaic, the dolines and the elevation are made once per world and region
(`TerrainV5._static`, the elevation re-made only when the water or the mountains
move) — an edit pays a few array passes (~4ms on a 50×50 map). A reference to
`TerrainX.F` taken before an edit is STALE after it (the rebuild makes a new
object). **THE WAY BACK**: `CFG.TERRAIN.V5` false; `?biome=v4` (remembered in
`neo-biome`, a key of its own so a test page's choice never leaks, until
`?biome=auto`); every V4 way back; and a field build that throws stands V5 down
for the session (`TerrainV5.failed`) and the world paints as V4. `?biome=<name>`
forces a landscape; the switch chip was a TESTER's tool (a /test page or a device
that asked by link) and a player never saw it — and it is PUT AWAY FOR NOW
(`TerrainV5.CHIP` false, operator, build 182: "hide the ability for me to change
the map background for now … useful in the future for additional map designs,
but right now it just clutters my UI"): nothing is mounted on any page, while
`?biome=` still forces a landscape and `?biome=auto` still undoes it; CHIP true
brings the chip back as it was (terrain-v4 §9c `theLandSwitchIsPutAwayForNow`). It is cosmetic end to end: no
tile, rule, path or save is read differently (`theRegionChangesNoRule`). Cost: a
V5 chunk ~1.7× a V4 one in the workers. The water's shimmer was halved in the
same release (fewer, dimmer sparkles, a fainter ripple and caustic layer).

**A LIVING GROUND** (`tests/land.mjs`): the land used to be uniform green with
hard seams and an even sprinkle of decoration, which read as a spreadsheet.
Five layers fix it, all BAKED into the terrain cache — the frame loop pays
nothing (measured: frame p95 unchanged at 0.4–0.8ms). Every tunable lives in
the `LAND` block at the top of render.js; `TONE_AMP` and `DECAL_DENSITY` are
the two that actually change the feel.
**Everything is seeded from `S.seed`** (`R.landSeed`), never `Math.random` and
never `S.rngState` — a draw from the run's own RNG would re-deal every roll
after it, the rule `G.rollWonder` already follows. So a seed's land is the
same land on reload and through a save/load, which `tests/land.mjs` pins.
**1. TONE.** A few octaves of value noise over TILE space (`R.landTone`),
quantized to `TONE_STEPS` hard steps — no gradients, or it stops matching the
pixel art beside it. **Resolved PER SUB-CELL, never per tile**
(`LAND.TONE_SUB`): one tone per tile puts the steps on the tile boundaries and
the quantization DRAWS THE GRID it was added to hide. Contextual shade rides
along, bilinear from the tile's four CORNERS (`R.cornerShade` — a corner value
is shared by every tile touching it, which is what makes shade continuous
across borders): darker under and beside wood, at crags, and in the damp band
inland of water. Applied as an OVERLAY inside `paintGround`, so **supplied
`assets/terrain/grass.png` gets the same form** rather than silently
flattening the layer. **The lattices are baked, not hashed per sample** — the
octaves are low-frequency, so their lattices are a few hundred numbers; that
one change took the xlarge bake from 131ms to a fraction of it. A whole-tile
fast path (all four corners in one step) covers the common case.
**2. DECALS** (`R.landDecals` / `drawDecal`). Tufts, clover, flowers, pebbles,
stones, twigs, scuffs on open ground; ferns and leaf litter on the forest
fringe; reeds and damp grass by water. **Sub-tile position is the whole
point**: each sits at an arbitrary pixel offset and MAY OVERHANG its tile,
because decoration that lands on tile centres draws the lattice. Placement is
gated on a low-frequency CLUMP field, not a per-tile roll: most of the map
grows nothing, and that emptiness is what makes the patches read as natural.
**Every decal gets a dark contact pixel** — the first version drew two
thousand decals in greens either side of the grass base and nobody could see
one of them; the second drew that shadow as a BAR as wide as the splay, and
the flattened tufts read as dark dashes lying in the grass. One pixel.
**DEPTH COMES FROM TONE AND EDGES, NOT OBJECT COUNT** — the rule this layer
keeps failing. Open grass carries FLAT, ground-level things only: `R.DECAL_OPEN`
is the whitelist and nothing with a trunk or a canopy is in it. Tufts were
originally three blades rising to a bright centre, which at 2px a unit is a
small green triangle with a dark foot — a SAPLING — and scattered over a
meadow they read as scrub competing with the real woods. They are now wider
than they are tall. Foliage (`R.DECAL_FOLIAGE`: fern, leaf litter) is an
UNDERGROWTH FRINGE and may appear only on a tile that actually touches
forest, never out in the open. `LAND.DECAL_DENSITY` is the ONE dial for the
whole scatter and `DECAL_GATE` widens the empty ground between patches; when
the map looks busy rather than deep, those are the two numbers to cut.
`tests/land.mjs` holds the runtime to both whitelists — and scopes "open
meadow" to tiles with no wood, water or crag anywhere around them, since
reeds by a lake and scree below a crag belong where they are.
**3. TRANSITIONS** (`R.terrainEdges`). Irregular fringes at every land
boundary, replacing a 1px dithered checker that only ran between differing
floor colours and was invisible. **The mask is code, the material is the
terrain's own** — so it costs no art, covers every pair derived from the enum,
and picks up a dropped-in override for free. The depth profile is sampled in
WORLD space so both sides of a seam agree and a long boundary reads as one
wandering edge. `R.bleedRank` (a property of the material, not a list of
pairs) decides which side gives way.
**4. SHORELINE — TRACED, NOT TILED** (`R.waterRegions` / `chaikin` / `roughen`
/ `buildShoreLayer` / `blitShore` / `waterKey`). A coast drawn per tile CANNOT
escape the tile grid, however pretty the band on each tile is: the earlier
version wandered its beach width, spilled sand across the seam and shelved the
water from a bilinear corner field, and the waterline was still a 45° staircase,
because a contour of a piecewise-bilinear function on the tile lattice can only
ever turn at 45°. So the geometry moved off the grid entirely, in four steps:

  1  **FLOOD** the water (`T.WATER` + `T.MOAT`) 4-connected into REGIONS
  2  **TRACE** each region's boundary as closed polygons, from directed unit
     edges chained head-to-tail — an outer shore and every island's shore come
     out as separate loops of the same region
  3  **SMOOTH ABOVE TILE SCALE** — Chaikin corner-cutting (`SHORE_SMOOTH`),
     which is the step that dissolves the staircase into a sweep
  4  **ROUGHEN BELOW IT** — displace along the normal from world-space noise
     (`SHORE_NOISE`). **You need both**: smoothing alone is a clean vector arc
     and reads synthetic; noise alone leaves the steps underneath

Every band is then OFFSET FROM THAT CURVE — the shelf (`SHELF_STEPS` stacked
translucent ribbons reaching `SHELF_REACH` into the water, so it pales
continuously instead of ending on a rim), the foam lip, the beach (whose width
still rides its own noise along the run and still pinches to nothing —
`SAND_MIN` is 0 on purpose) and the wet-rock shoal. `paintWater` therefore
draws NO shallows at all any more, and took its `shore` flag out with them: a
whole-tile switch on the swell/glint palette lit a run of shore tiles up
together as a pale rectangle several tiles across in the middle of a bay — the
same grid-drawing fault wearing different clothes.
**THE WATER IS PAINTED INSIDE ITS OWN OUTLINE** (`R.waterBodyPath` /
`paintWaterIn`): Chaikin INSCRIBES its curve — the limit of corner-cutting a
square is a B-spline that touches the edge midpoints and cuts every corner off
— so the traced waterline sits INSIDE the tile boundary at every convex corner.
Filling water by the square left raw blue poking out past the sand there: a
sliver on a long coast, and on a SMALL lake the entire shape, which read as a
hard-edged rectangle with stair steps sitting behind a correctly-traced pond
(reported exactly that way). A water tile now paints the ordinary grass floor
and the water goes down CLIPPED to the traced outline — and the clip happens
ONCE PER REPAINT, not per tile: handing the canvas a five-thousand-point path
three hundred times over measured at 740ms of a 930ms bake.
**A BAND IS AN ANNULUS BETWEEN TWO CLOSED RINGS**, drawn as two closed
subpaths with the inner one REVERSED and filled NONZERO. Running out along the
base and back along the offset as one path makes the two joins real segments
that cut across the band at the loop's seam — stacked five deep for the shelf
they drew a dark vertical mark at the top-left corner of every lake. Even-odd
also gives the annulus but FLIPS on any self-intersection, and a roughened ring
on a tight curve does sometimes cross itself, which punched radial streaks out
of the shelf all round a bay; opposite winding gets the same shape from nonzero,
which simply fills through a crossing. A collapsed offset keeps a hair of its
width (`BAND_PINCH`) for the same reason — collapsed exactly onto the base the
two rings TOUCH.
**IT IS A DRAWING OF THE WATER, NOT A DEFINITION OF IT.** Tile data is
untouched, and everything that decides anything still reads it: passability,
dock siting, dock ORIENTATION, fishing, naval movement, shallowness for the
fishery. `tests/land.mjs` pins that invariance directly — every one of those
answers, over every water tile on a real map, identical with the drawn coast
and without it — and pins that the tracer writes to no map array.
**Caching.** Regions are re-traced only when the WATER MOVES (`R.waterKey`
hashes the wet tiles), the bands bake into their own transparent layer, and an
ordinary edit — felling a stand, laying a wall — costs one `blitShore`
rectangle and no tracing at all. Keeping the layer SEPARATE is what makes an
incremental repaint exact: a changed tile re-blits its own rectangle instead of
trying to re-derive a curve that belongs to a whole region.
**The clip is the rule.** `buildShoreLayer` clips to the board
(`MapGen.onBoard`'s ring), because the layer composites AFTER `drawTile` has
painted the off-map rim black and a sea that reaches the edge would otherwise
lay its beach over the world's border. Five offsets from one curve is five
places to clamp; one clip is the honest version. (`R.clipBoard` does the same
for the decal passes, which were strewing tufts across the void — the scatter
was asking what TERRAIN a rim tile held and the rim's terrain is ordinary
grass underneath.)
**Reclaimed land raises no shore** — the rule `drawTile`'s old `shoreLand`
carried, moved into the tracer as `natural`/`natS`: where a sapper filled water
in, the sea beyond the new isthmus must read exactly as it did before it was
built, so the beach, the foam and the shelf all fade out along that stretch.
**AND NEITHER DOES A DUG CHANNEL** (`tests/land.mjs`'s moat block, reported
from a real day-82 game): the same rule read the other way round — `natural`
now asks the WATER side too (`wetAt`, the inverse of `landAt`) and a `T.MOAT`
waterline raises nothing. A moat is a CUT, a ditch a sapper dug and let the
water into, so its banks are spade-cut earth rather than a beach a thousand
years in the making; drawing the full treatment along one put a rim of sand
and foam down both sides of the channel, and where the channel met the lake it
fed out of, THAT RIM READ AS A SHORELINE BARRING AN OPEN PASSAGE. The
changeover is smoothed like every other along the loop, so the lake's own
beach simply fades out as it runs into the cut.
**A flooded moat is PART of the water it came from**, and three separate
things had to be true before it looked like it. **The picture is drawn from a
SETTLED state**: `Terraform.floodMoats` converts its whole connected channel
and repaints ONCE — it used to convert and repaint tile by tile, and since the
flood walks its component in DFS order a tile could be painted while the ditch
three along was still dry, with nothing ever coming back to it. **The bands
have their own cache key** (`R._layerKey`, never `_shoreKey`): `_shoreKey` is
the key for the traced REGIONS and `waterRegions()` stamps it the moment
anything asks for the geometry, so a call that only wanted the regions
(`paintWaterIn` → `waterBodyPath`) silently marked the BANDS fresh and
`blitShore` composited the old shore over the new water. **And when the water
MOVES, the repaint follows the whole affected shore** (`R.waterDirty`,
`LAND.WATER_DIRTY_R`): `blitShore` COMPOSITES and cannot erase, so old sand
stays baked in until something repaints its tile — and a fixed radius around
the edit is not enough, because a band is offset from a curve and several
things about that curve (the loop's enclosed area capping the band reach, the
ribbon fill itself) are properties of the LOOP, not of a point. Joining a moat
to a lake can therefore move the drawn shore anywhere along that lake, so the
repaint takes every cell of any region the edit touched. Water only moves when
a sapper digs, floods, bridges or reclaims — rare, deliberate, already
multi-tile — so the cost is paid nowhere else. `drawTileAt` hands off to
`drawTilesAt` when it fires; `rebuildTerrain` re-baselines the mask.
The contract check is the unarguable one: after digging and flooding, the
incrementally-repainted cache must equal a full rebake byte for byte (0 tiles
differ), the channel must be in the LAKE'S OWN region, and the dig must add no
sand along it. The one tile deliberately left out of the sand sweep is the
lake's own mouth tile: joining the channel makes a different loop, so the
roughening lands a few pixels elsewhere along the lake's shore — that is the
coast being one traced curve, not a beach appearing.
**The roughening is TWO OCTAVES, the coarse one dominant** (`roughen`): one
octave at `SHORE_NOISE_F` put the lattice period at about two point-spacings
along the curve — textbook aliasing, invisible on a curved shore where the
chord directions scramble it, but on a dead-straight run it resolved into a
REGULAR SAWTOOTH waterline with clockwork teeth eaten out of the beach, seen
the day map generation started making long straight lake edges. The coarse
octave carries the wander well above the sample spacing; the old frequency
stays as a small detail term.
**The staircase is measured, not eyeballed** (`theCoastIsTracedNotTiled`): the
share of ~1-tile chords whose bearing locks to a multiple of 45°. Untraced tile
loops answer 100%; the traced coast answers ~43%. It is deliberately NOT held
near the 27% an unbiased scatter would give — some lock is HONEST, since a
coast that really does run east-west should read axis-aligned. The bar is the
distance from the raw control.
**THE SIDE A BAND BELONGS ON IS A PROPERTY OF THE LOOP, NOT OF A POINT**
(`outward`, pinned by `noBlueOnTheLand`): a reported bug — pale blue shelf and
foam appearing detached on LAND, looping back on itself, worst where a bay
curves tightly. It was NOT offset self-intersection. `outward()` decided which
side was land by SAMPLING THE MAP one step along the normal, per point, and on
a real map **2.4% of points came back with a normal opposite to both their
neighbours'** — the roughened curve wobbles across a tile boundary and the
sample lands on the wrong side. One flipped point puts its offset on the far
side of the curve, and since a band is filled as (base forward + offset
reversed) the fill SPANS the jump: a pale wedge two tiles inland. The tracer
walks every water cell's boundary in a fixed rotational order, so the water is
always on the left-hand normal `(-dy, dx)` — for the top edge, direction (1,0)
gives (0,1), pointing down into the cell, and the same holds for the other
three and for an island's loop. Chaikin and the roughening preserve point
order, so they preserve the tangent, so they preserve this. It is a fact about
how the loop was built and it cannot flip.
**CALM WATER** (tests/land.mjs §12, from a reported screenshot: "messy
water… fake"): three artifacts, three rules. **The swell draws CRESTS
only** — the navy trough pixels (`water[0]`) chained along the sine bands
into diagonal SCRATCHES across every channel; open water carries light
crests and glints, never the darkest step. **A far offset is RELAXED
before it is filled** (`off()` in buildShoreLayer): where the roughened
base loop zigzags at point scale, a deep offset ring FOLDS — the fold
cancels the nonzero winding and punches an unpainted radial sliver through
every stacked shelf ribbon at once, a comb of dark hairline SPOKES fanning
out from the shore (the prune only catches a fold that has fully
reversed). Rings offset more than 0.25 tiles get two 1-2-1 smoothing
passes — same point count, so the base/offset index alignment the annulus
fill depends on is untouched; the beach and foam lip keep their fine
ragged edge, their offsets are too small to fold. **The depth field is
slower and quieter over water** (`paintWater`): sampled at the land's own
frequency it made tile-and-a-half dark BLOBS that read as dirt smudges —
the ground has grass texture to absorb its tone steps, open water has
nothing — so the field is stretched (~×0.4) and the steps softened. Also
here: the underwater life (kelp/coral/sunkrock) is muted hard toward the
WATER body (`LIFE_MUTE` 0.55 via `_decalMuteTo`), not gently toward
GRASS — pulled toward the wrong medium a kelp bed was a near-black smudge
floating on the blue — and the shelf ladder is 8 × 0.055 rather than
5 × 0.085 (the coarser steps showed as scalloped rings, exactly as the
SHELF_STEPS note predicts).
**AND THE COMB WAS STILL THERE** (audit GND-01, `andTheShelfHasNoDarkSpokes`
+ `andTheSpokeProbeCanSeeTheComb`): the relax above did not cure it — a
dark spoke still crossed the shelf on 39-71 of every 100 shore tiles, and
the pin passed with the relax deleted, because it sampled one reach of the
composited terrain. Two causes, two fixes. The deep rings took their
normals from the ROUGHENED curve point by point, which swing tens of
degrees between neighbours, so a ring offset a whole shelf-reach threw a
spike back toward the shore — an un-painted line through all eight
ribbons at once. They now read their heading off the loop low-passed over
`LAND.SHELF_NORMAL_SPAN` (half a tile) of arc each side (`wideNormals`);
the waterline itself and the shallow bands keep every bit of their ragged
edge. And `prune` used to collapse a fold's reversed points onto the BASE,
which pinched the shelf to nothing in every concave turn — a dark wedge;
it BRIDGES the swallowtail now, laying the reversed run along the chord
between the good points either side, which is where the true offset
crosses itself. Measured: 0-4 spoke tiles per 100 on five worlds. The pin
reads the SHELF's own alpha off `R.shoreLayer` against the layer rebuilt
with the shelf off, on three worlds, and runs the same detector on the
pre-fix shelf (rebuilt from the shipped source with the two fixes undone)
— which must read the comb (50-61 per 100), or the probe is not looking.

**A BAND CANNOT REACH FURTHER THAN ITS LOOP'S RADIUS** (`R.loopRadius`,
`LAND.BAND_CAP` / `SHORE_NOISE_CAP`, same test): the second, separate failure —
a ONE-TILE POND has a radius of about 0.4 tiles and the shelf reaches 0.69, so
the offset inverted through the centre and sprayed a pale wash four tiles
across the grass. Both the band offsets and the roughening amplitude are now
clamped to a fraction of the loop's own radius (from the enclosed area, so a
long thin inlet is correctly judged narrow). `prune` drops offset points whose
segment direction OPPOSES the base — the reversal IS the self-intersection
loop — and when NOTHING survives the band is simply not drawn: falling back to
the broken polyline, which is what it did at first, draws the very artefact the
prune exists to remove.
**AND THE LAST WORD IS A CLIP** (`R.shoreSideMasks`, same test): the geometry
should never stray now, but a band has five offsets and any one of them is a
place a future edit can get wrong. Water-side bands are clipped to the water
tiles dilated by one, land-side bands to the land tiles dilated by one — two
passes over the loops rather than two clips per loop. The one tile of slack is
what keeps the clip OFF the visible edge, so the waterline is still drawn by
the traced curve and the grid never shows through. Measured: 12 seeds, zero
blue pixels anywhere at 2+ tiles from water.
**A VERTEX CAN HAVE TWO EDGES LEAVING IT** (same test): where two water cells
touch only at a CORNER the boundary passes through that lattice point twice,
and a Map keyed by the start vertex silently kept one and threw the other away.
The lost edge left the chain unable to close — a figure-of-eight that crossed
itself — and a stretch of real shoreline that was never drawn at all. Each
vertex holds a LIST now and the walk takes one edge at a time. Measured: every
boundary edge traced exactly once (360/360, 634/634, 426/426) and zero
self-crossings over ~6M segment-pair checks.

**5b. ROCKY SHOALS.** Where the land off the curve is hills/mountain/pebbles
the beach gives way to wet dark rock and scattered stones (`stony` → `rockS`,
smoothed over `SHOAL_BLEND` points so the changeover is a give-way rather than
a join at the tile where the terrain changes). Two things this cost: the wet
rock at `0.85` alpha read as an INKED OUTLINE around the whole coast
(`SHOAL_ALPHA` is 0.40), and stepping a fixed stride at a flat chance threaded
the stones along the curve at even spacing — a necklace of beads. The rate is
biased by its own density field along the run (`SHOAL_FREQ`, `SHOAL_GATE`) so
they gather into drifts with bare stretches between, each thrown a random
distance either side of the waterline so some sit in the water.
**5. RESOURCE CLUSTERS.** Forest and ore already thicken toward their heart via
whole sprite sets picked by enclosure. Fertile, pebbles and gold have one set
each, so `R.coreScatter` gives them the same gradient ADDITIVELY — a core tile
is enriched with extra material, an edge tile left alone. Thinning the edge
instead would mean erasing authored art back to the floor, which reads as
damage.
**INVALIDATION IS EXACT: RESET ONCE, COMPOSITE ONCE** (the day-108 lakeland
report, pinned by `aSessionOfRepaintsNeverCurdlesTheWater` in tests/land.mjs).
After ~100 days of felling, depleting and building along the shores, every
lake had curdled into opaque pale platforms with hard tile seams and comb-fold
"planks" — while a reload looked perfect, because a reload rebakes. The shore
bands are TRANSLUCENT, so any repaint that composites them over ground it did
not just erase stacks the ribbons a step darker, forever — and the old wide
band re-blit (5×5 around a 3×3 ground reset; a whole bbox in the batch path)
was exactly such a composite, measured at 476 stale tiles after three passes
over one map's shore ring. Four rules close the class, all in
`drawTileAt`/`drawTilesAt`/`paintGround`:
 1  every pass paints CLIPPED to the ground the same call erased (`clipTiles`
    — rocks learned this first, decals and the shore blit now obey it too;
    "re-stamping is idempotent" holds for a decal's own pixels but a restamp
    over un-reset water COVERS the bands the bake draws on top of it, which
    is why the blit was ever wide)
 2  `drawTile` is BOX-EXACT — the grass blade used to write 2px into the tile
    below, which the bake covers (the southern neighbour paints later) and an
    incremental repaint leaves stamped forever
 3  the GROUND RESET reaches ±2 with decals restamped from ±3 — derived, not
    padding: a decal's look depends on terrain within one tile of its anchor
    (the fern's touches-forest gate) and its paint reaches under one tile
    past it, so a changed tile's pixels end inside ±2; at ±1 a fern whose
    forest burned ORPHANED its overhang one ring out where nothing erased it
 4  a hills/pebbles membership change repaints its whole CLUSTER plus ring 2
    (`R.hillsDirty`, waterDirty's twin — the rock scatter and relief are
    properties of the cluster's field, not of the edited tile)
Callers just name the tile that changed; they no longer hand-roll neighbour
loops (that is what left the moat "squares" a reload had to clear). The pin
is the disease's own shape: hammer every shore-adjacent land tile twice, fell
forest / quarry hills / deplete fertile through the real updateTile path, and
the cache must equal a fresh rebake BYTE FOR BYTE.
**Cost**: the xlarge (65²) bake is ~130ms, once, at load, beside ~150ms of map
generation — of which the traced coast is ~28ms. A terrain edit is ~2.8ms
with the ±2 rings (event-driven — a tree falls, soil spends — never per
frame; the batch path shares overlapping rings).
**A MOUNTAIN TILE IS BAKED ONCE PER MAP** (`R._mtnTile`, `_paintMountain`):
each of its 1024 pixels costs about eighty integer-hash noise evaluations
(five `crag` calls, four `vnoise` octaves apiece, four lattice hashes each) and
measures at ~1.3ms — so a range-heavy map spent 840ms of its bake on mountains
alone and every re-bake paid it again. The output is a pure function of the
height field, the ridge segments, the summits and (x, y), all fixed for the
life of a map, so it is memoised into a small per-tile canvas: pixel-identical,
no visual change, cleared beside `mtnH` in `onNewGame` because the height field
and the cache are the same fact. Measured on a 632-mountain xlarge: 964ms →
135ms. The FIRST bake still pays the arithmetic (~1.09s on that map) — cutting
that means changing how mountains are drawn, which is a separate job.
(That memo is now HISTORY: `drawMountain`, `_paintMountain` and `_mtnTile` are
gone with the per-tile approach — see **V6: THE EDGE IS A BANK, AND A MAN CLIMBS IT** (build 266 — operator, with a phone shot: "these are plateau rocks
… they don't look good at all. They just look like random rock formations. There also needs to be an animation change
when characters are going up a plateau"). THIS SUPERSEDES V5's slope light and side faces. **A SLOPE IS A BANK READ
OFF THE SMOOTHED SURFACE** (`Tiers._slopePx` / `_bankPx`, `h1` in `_prep`, a surface smoothed once; `_n2` wanders it
by `BANK_WANDER`): the bank lies where the surface is between `BANK_IN` and 1 − `BANK_IN` of the way down a step, so
its outline is a smooth curving contour round a plateau, never a tile's staircase — a lit lip `BANK_LIP` px along its
brow, its body in its own light (facing the north-west sun lit, away from it shaded, `BANK_BODY` always), hachures
down it every `HACH_SP` px along the contour (only where the bank is narrower than 56 px), a shade `BANK_TOE` px at
its foot, all translucent over the ground's own grass; painted on a slope's tile and on open ground or a mountain's
bare foot two tiles round it (never on a cliff's own tile, which keeps its face). An east or west CLIFF drop is the
same bank, `rocky` (grey streaks, a few stones), never a standing slab. **NO RANDOM ROCKS**: the shoulder boulders and
the slope's stones are gone, `RIM_STONES` 0.05, the endless-slope rock break is off (`SLOPE_MAX` 1e9 — a short rock
between two slopes tapered to a few boulders), a lone corner step not closing a row of three is slope
(`_edges`), and a cliff wears an outcrop only where it meets no lower ground of its own (a sea cliff's top was a row
of boulders). The tile cache keys on the 5×5 round a tile the bank reads. **A MAN CLIMBS** (`R.climbPose`, `R.CLIMB`,
`Tiers.slopeAt`): walking over a bank, going up he takes shorter steps (the walk phase's stride), stoops, leans the
way he goes and pushes up off each step; going down, longer steps, a lean back and a drop on each. A picture only:
his speed, path and taps are untouched, never a hull, nothing saved (the walk's WeakMap carries his heading).

**V7: A PLATEAU STANDS UP — A TALL WALL TO THE CAMERA, THIN EDGES ELSEWHERE, A SLOPE IN STEPS** (build 267 —
operator, with a phone shot and a painted plateau, a grassy top over tall jointed rock with a path down its side: "I've
tried several games and can't find any plateaus … Did we get rid of all rocky edges? That was working okay, in parts …
the grassy slopes just look like water logged grass. The shadows aren't clear enough that they're raised plateaus …
one more major push"; tests/terraces.mjs §5f). THIS SUPERSEDES V6's bank and its "speed untouched". **THE GROUND IS
DRAWN WHERE IT STANDS**: each level is traced twice (the outer line `k` where the ground drops, the inner line `k + 16`
round the top a man can stand on), smoothed and wandered; the rock lies between the two, so what cannot be walked is
what looks like rock, and each pixel of the ring is a FACE (lower ground below it), a SIDE (east or west) or a CREST (a
north drop). **THE FACE THE CAMERA SEES STANDS TWO TILES TALL** (`Tiers._deepen`, `DEEP`): the tile behind a south
face's rock is rock too, drawn in the world's own rock with strata, joints, gullies and ledge grass (`_faceFx`), a lit
lip, scree and contact at its foot, and a cast shadow as long as the wall is high (`SHADOW_X/Y` a tier, `SHADOW_X2/Y2`
a tall wall — `tallC` only where the face and the rock behind it run on beside it: a side's last tile marked tall threw
the long shadow in steps); on the water the shadow is lighter and bluer (a black pool under a sea cliff). **AN EDGE THE
CAMERA CANNOT LOOK INTO IS THE TOP RUNNING TO THE DROP** (`Tiers._edgePx`, `EDGE_THIN`): an east or west drop is a strip
of face `SIDE_FACE` px wide, lit facing west and shaded facing east, a north drop a dark crease under a lit rim and a few
broken stones — never the ring's rock seen from above, which read as a stone wall laid on the grass. **A SLOPE IS ONE
SURFACE, IN STEPS** (`Tiers._field` / `_hfAt` / `_slopeLight`): a height field of 8 px cells, each pass relaxed between
the ground it joins (a face's rock and the water left out), eased at its brow and toe; its light (the north-west sun on
its gradient, `SLOPE_Z`) and bend (brow light, foot shade) read bilinearly, so no tile edge is in it, and laid in hard
steps `SLOPE_STEP` apart with an ordered dither at each seam (a smooth gradient on pixel ground is the wet stain); the
pass wears TERRACETTES (`TERRACE_N` a level: the ledges a grassy hillside wears along its contours, broken and wandering,
strongest down its steep middle, none at its brow or toe), and the ground beside it takes a fading share of its light
three cells out, so its shading never stops on a tile's edge. `_rampFade` thins a wall's shadow beside a pass. **THE WALL
IS KEPT WHOLE**: a slope is cut in a south face only where it runs `FACE_CUT` (8) or more, three tiles of wall left at
each shoulder (`_edges`); a pass goes in a side or the back wherever one will do (`_ramps`, its lonely-region phase too),
and in a south face it stands flush with an end or leaves three tiles either side (`_faceSpan`: a tile of it needs only
its way up, one tile both approaches); `_noStubs` turns a face of one or two tiles beside a pass (the pillar) and the
rock behind it into slope, again until nothing turns (three passes: the tile taken behind a stub can leave the end of
its own row standing), never a wall that runs on into the rock (`_rockFoot`: a mountain, or a cliff standing on one);
the clamp's lane prices a south face 120 where a side costs 30, and its ragged brush never bites a wall (js/map.js —
asked only where a cliff exists, so a flat world generates byte for byte as before); nothing is raised in the board's
last `SOUTH_ROOM` (4) rows (a wall laid off the board never shows); a sea bluff prefers the water south of it (its cliff
faces the camera); the seat's mesa stands `MESA_DRY` (8) back from the water; the high ground's woods thin at `THIN`
0.15; V5 ploughs no field on raised ground. **THE OPENING VIEW SHOWS IT** (`Tiers.openingShift` from `R.onNewGame`): a
terraced world opens with its high ground in view, shifted a few tiles at most, the hall whole and clear of the minimap
(its box measured, or the stylesheet's when the world is founded behind another screen; nothing under it counts). **A
SLOPE IS SLOW GOING UP** (`Units.followPath` through `Tiers.rampUp`): on a slope's tile a unit walking up its way walks
`UPHILL` (0.72) as fast, down it `DOWNHILL` (0.9), every owner; V6's climbing walk stays. §5f holds: every plateau shows
its wall (one whose south is the range, or a wooded bluff — `Tiers.last.bluffAt` — excepted; 5% may lack one), nothing
raised in the last rows, no stub beside a pass, a side's and a north rim's tile mostly the top, and a slope one smooth
surface (measured against the run-based shading it replaced, which showed every tile edge); and a man is slower up a
slope and a little slower down it than across it, walks round a wall to the top over a pass, and a plateau's top takes
a house like any ground (`aManIsSlowGoingUpASlopeAndCarefulComingDown`, `andWalksRoundAWallToTheTop`,
`aPlateausTopBuildsLikeAnyGround` — the town's reach set aside, so only the ground answers).
**NOTHING STEPS ON A TILE'S EDGE** (v7d/v7e, the same push — the opening views had kept a few square things): the
**barren top** is read four times a tile (`Tiers.barrenFine`, `F.tbK[2]`, the core's `tfS`), each sample on the tier the
painter's own traced drop puts it on and eased over its 3x3, so the core's dry ground steps where the drawn cliff does
(a per-tile field read bilinearly put a straight edge on the low ground beside every wall); `noteEdit` maps a finer
field's indices back to tiles. **A FACE IS AS TALL AS ITS WALL** (`FH` = 34 + 32 × `_tallAt`) and at a corner keeps that
height to within a third of it of the side's drop (a steep bevel), its foot found up to three tiles down
(`_side`'s `tries`); **ITS SHADOW EASES WITH IT** (`tallS`: the tall marking a row either side, `_tallAt` smoothstepped
between tile centres both ways), one continuous offset between the short and the long, and the busy tiles reach two
tiles south-east of a cliff so the shadow is never cut where painting stopped. **A WALL RUNS INTO A MOUNTAIN**: a
mountain on raised ground with lower ground south or east of it and a cliff within two tiles (`pp.mtnUp`, tall in
`pp.tallSh`) carries the wall's shadow on under its foot, fading out within a tile and a half of the wall
(`_wallFade`) — it stopped dead in a vertical cut, and a range's own straight tile edge throws none (its drawn rock is
ragged); and where a mountain stands under a wall's rock the face is carried down to the mountain's top edge
(`_mtnFoot`, only where the top runs on above it: a plateau's north rim with a range south of it keeps its crest),
never a flat slab of rock seen from above beside it. **NO DROP IN SIGHT, THE TILE DECIDES** (v7f): a ring pixel with no
drop within its tile's window (the smoothed outline filled the back of a one-tile pocket of low ground between a wall
and a mountain, or a diagonal edge put the drop past the window) was rock seen from above, and stood as a pale column
at a wall's end, a slab over the pocket and a loose shard on a top, each cut off on a tile's edge where the next tile's
window saw the drop. Now a pixel on a low tile is not that level's (the pocket is low ground, in the wall's shadow), one
on the top's own ground is the top, a wall tile's shows its face down to the first lower ground below it (`_tileFoot`,
two tiles of rock at most, inside the 5x5 a busy tile is keyed on), and a mountain tile keeps its rock (the range's art
leaves its foot bare in places); and a side band needs a real low side (the old "or no low tile found" allowance drew a
side's grass top across the pocket's mouth).

**V8: ONE LANDSCAPE — BEDROCK, ONE WATER, TOPS THAT ARE THE MEADOW'S** (build 268 — operator brief "PLATEAU &
SHORELINE TERRAIN REFINEMENT", with three screenshots: "elevated terrain feels like a natural part of the landscape
rather than a flat platform surrounded by constructed stone walls … Darker water is desirable where appropriate. The
problem is its shape and consistency, not its existence … Improve the underlying terrain generation and rendering
logic"; tests/terraces.mjs). **THE WATER IS ONE LEVEL AND ONE DEPTH**: every water tile paints at level 0 (`pe`), so
a lake never steps under a plateau; land and water meet at the drawn waterline (`Tiers._wetTile`, rasterised from
`R.waterBodyPath`), never a tile's edge; the shadow on water is soft, cast only by a cliff or high ground and only
once (`SHADOW_W` 0.14). The core's depth is one field: `F.rockS` (the SHARE of rock in the land round a shore — a
lone stone no longer draws a round patch of dark water), `F.cliffW` (how tall a cliff stands over the water, blurred
four times along the shore) pins the waterline to the wall's foot (`cPERT`), shortens the shelf and drops the bed
(`dmax` toward 2.8) with the wall's shade over it, so the dark water at a cliff's foot is the lake's own and runs on
along the wall; `F.dAp` is the mountain's talus apron, shrunk on raised ground (`APRON_UP`). **A FACE IS BEDROCK**
(`BEDROCK` 1; 0 is v7's courses): `_bedrock` / `_rockIx` — facets between meandering joints fixed in the world
(`JOINT_W/H/WANDER`), buttresses and recesses (`RELIEF_*`), open and fine cracks (`CRACK`), the strata of a
sedimentary geology (`STRATA_K`, `BED_H`), the lip worn back in saddles (`LIP_BITE`) with the scree it lost heaped
below (`TALUS`), streaks and lichen (`STREAK`, `LICHEN`). A side's strip is the same bedrock, its width swelling and
bulging along the edge (`SIDE_VARY`), lit facing west and facing east in the shade a south face stands in
(`SIDE_SHADE_K` — a near-black strip read as a crack in the ground); a north brink is a soft crease under a lit rim,
never a dark rule round the plateau. **THE TOP IS THE MEADOW'S OWN GRASS**: the tier's tint is faint (`TINT` 0.075)
and swells and thins in broad patches a few tiles across (`_tintPatch`: 88 px and a 6 px grain — at a 6 px grain
alone a top was one even sheet of a lighter green), the barren look faint (`BARREN_*`), the woods up there thinned a
little everywhere (`THIN_FLOOR` 0.5). **THE OUTLINE IS ERODED**: bays gnawed into a medium or large feature's edge
(`_gnaw`, `GNAW` / `GNAW_D` / `GNAW_W`), a knoll's outline pushed about by a slow field (`KNOLL_WARP`), the mesa's
water clip wandering, more slopes on the sides and backs (`EDGE` s 0.35 / n 0.8 / side 0.6). **NO FOLD, NO CRACK,
NO SPRAWL**: `_unpinch` raises a low tile with the same plateau on two opposite sides (N/S, E/W or a diagonal pair),
only within one region and never joining two (a plateau folding back on itself at a lone corner drew a flat slab
there); `_nearHigh` keeps a new plateau or sea bluff two tiles from other high ground; a plateau round a mountain
wider than `SPAN_MAX` (0.55) of the board is laid again smaller; `_mtnTier` runs again after the pockets (a pocket
raised beside a mountain lifts the rock with it — never a mountain in a pit); the wooded bluff's pass keeps out of the
last `SOUTH_ROOM` rows. **THE PAINTER'S LAST SLABS**: a mountain's own ground has no rim (its drop is its own art); a
wall tile with no face to show (a wall turning on the diagonal is cliff two tiles deep, and the upper tile's drop
lies past the face drawn below it) is the top running out to that face's crest; a face is carried down to a range
only when the range stands on LOWER ground (`_mtnFoot`'s `<` — on the wall's own level it stood as a block cut
square between the top and the mountain). **A SLOPE'S SHADING STAYS ON THE SLOPE**: past the pass its light and
bend fade out within `SLOPE_FADE` (3) cells (it lay a tile on as a dark smudge on the low ground and a pale streak on
the top), the east-facing shade softer (`RAMP_SHADE` 0.28), finer steps (`SLOPE_STEP` 0.035) and no terracettes
(`TERRACE_N` 0 — they read as contour lines). **TWO TEST FIXES**: `noRidgeRunsAcrossTheLand` floods only the board
(the off-map rim copies the tier inside it, and a flood through the black joined two plateaus the land keeps apart),
and the wooded-step check picks its step on the board (it counts none in the rim).

**V9: A WALL WHERE YOU CANNOT CLIMB, A DRY TOP WITH A DRY WOOD, AND SMALL MOUNTAINS** (build 269 — the operator's
day-7 game, three screenshots and a save: "There should be a visible plateau wall if you can't climb … whatever those
design effects are for the ramp it looks terrible … Between the top and bottom of a plateau the color of the ground
shouldn't be identical … create small mountains to go on the plateaus … if the ground looks more arid, the trees should
look more scraggly … just make the entire plateau uneditable by sappers. The selection artifact when clicking on
plateaus can sometimes still be off"; tests/terraces.mjs §9). **EVERY EDGE THAT CANNOT BE CLIMBED SHOWS ITS ROCK**: a
north drop wears a band of bedrock (`NORTH_BAND` 7 px, wandering by `NORTH_VARY`), never a faint crease, and where a
wall, a side's strip or the rim meets a slope its rock TAPERS into it over `TAPER` (30) px — a face keeping `TAPER_MIN`
of its height over a heap of talus (`TAPER_TALUS`; v8's `TALUS`, the px of scree at a face's foot, is its own dial —
for one commit the two shared a name and the second silently set the first to 0.55, which `eslint --rule
no-dupe-keys` catches: run it on a dial table). **A CREST ONLY WHERE ITS DROP IS ROCK** (`CREST_DROP`): a ring pixel
read as a north crest takes the rock only where the drop below it is one the painter draws (`_dropOK`); past a sea
cliff's end the grassy shore wore a rock band (the screenshot's "?"), and that is gone. **THE TOP A STEP DRIER, NEVER A
BIOME APART** (`TOP_STEP` 0.04, `TOP_ARID` 0.1, `BARREN_CAP` 0.22): V5 holds each raised tile to the moisture of the low
ground round it (a blur of the low ground alone, radius 10) less a step that leans with the plateau's dryness
(`Tiers.aridity`), and the core's barren drying moves the grass at most `BARREN_CAP` further toward the dry ramp than
the land's own (`F.tbK[3]`); on raised ground the woods' green lift on the grass fades with that dryness (`woodK`).
**THE WOOD FOLLOWS THE GROUND IT STANDS ON** (`Tiers.noteGround` / `dryLookAt`, `TIER.DRY_WOOD` [0.25, 0.5], the arid
row of `R.FLORA` — withered broadleaf, snags, wind-bent pines, junipers, thorn and dry grass under them,
`assets/terrain/trees/{snag,krumm,wither,juniper,thorn,dryg}-*`): `Tiers.aridity` alone gave a dry roll in a wet land
dead trees on green grass, and a green roll in the steppe lush trees on yellow ground. Once a world's V5 fields are
built (`TX.buildFields`' V5 hook) each raised tile is read the way the core colours it (its tD, the cap included), the
plateau's woods take the dry wood where that reads dry, the kept tree layouts are dropped (`R._treeLay`) and the woods
the first bake gave another kind are repainted (`R.drawTilesAt`) — read ONCE a world, so an edit's moisture never flips
a tree and the cache is a rebake's to the byte (pinned). Without V5 (the classic painters, V4) aridity decides.
**DRESSED SOMETIMES** (`Tiers.dress`, `DRESS` 0.45): a plateau may carry a copse, a deposit or berries by its dryness
(a lush top wood and food, a dry one stone and a few hardy trees), and many carry nothing. **THE CRAGS**
(`js/crags.js`, `Crags`, `S.map.crags`, `assets/terrain/crags/`): six kinds of small mountain drawn in PixelLab with the
mountain kit's piece as the style image — needle, fin, twin pinnacles, mossy butte (1-2 tiles), double peak and a
cluster of rock towers (3x2) — twenty-five pictures; on about half the plateaus, one on a small top and the bigger kinds
only where there is room (`PEAK` 18 open tiles, tried first `SHOW` of the time; `BIG` 30 for a second crag), on its open
ground, at its rim (its wall beside it) or at the BACK (its upper row over the north rim); never on a slope's approach,
a seat's clearing (`Tiers.SEAT_R` + 3), beside a range, a camp or a seam, and never where it would cut the ground in two
(a flood before and after, ON THE BOARD ALONE: the off-map rim is grass underneath, and a flood through it let a crag
at the west edge seal a pocket of ground the rim alone joined). Its footprint is `T.MOUNTAIN` (every rule already knows it; a back crag's rim row stays the
cliff it is), the kit leaves its tiles to the picture once it has landed (`Crags.mtnHole`, from `R.mtnTerr`) and
dresses them as rock until then (never an invisible wall), the V4 ground lays no talus apron round it, and it is drawn
in the unit pass at its own row. Its art is counted with the world's (`Assets._track(img, true)`); it rides the save.
**THE HIGH GROUND IS NOT THE SAPPERS'** (`Terraform.onHigh` / `HIGH_WHY`): no trench, clearing or mound on any raised
tile, for either tribe; a sapper ordered there is told "Sappers cannot reshape the high ground". **A RING NEVER LAYS THE
TERRACES' WASH TWICE** (`R.relayCache`): what stands goes back over a selection ring (the cache relaid with its alpha
raised to the eighth, so an opaque tree pixel stays and the translucent tier paint drops) — laid whole, the wash doubled
round every ring on a plateau and read as a pale square. **WebKit's stale putImageData** (bug 222341): the painter's
scratch canvases are CPU canvases (`willReadFrequently`) renewed after every put (`Tiers._fresh`).

**V10: THE GEOLOGY DECIDES, AND WHAT STANDS ON A PLATEAU GROWS OUT OF IT** (build 270 — operator brief "PLATEAU
REFINEMENT V10": "some of the new mountain formations and vegetation look like sprites placed on top of the plateau …
Remove generic or visually weak variants … Plateaus should have geographical identity, not simply randomized
decorations … Some dead-tree clusters look overly busy and disconnected … Every object should look like it belongs to
the landscape, not like an icon placed on a map"; tests/terraces.mjs §9). **EACH TOP HAS A GEOLOGY**
(`Tiers.character` / `charAt`, `CHAR_NAMES`): a raised area (4-connected, any level) is `mountain` (`CHAR_MTN` 3 tiles
touching a range that is not a crag), else `coast` (`CHAR_COAST` 4 tiles on the water and 6% of it), else `dry`
(aridity ≥ `DRY_AT` 0.55), else `grass`; asked by the generator (`thin`, `dress`, `_edges`, `Crags.place`) and live
(`charAt`, once a world). Its cache and aridity's are KEYED ON WHAT THEY READ (a checksum of the levels, the rock and
the water) as well as the arrays: the generator raises ground in the same arrays between two asks, and an identity key
answered a later ask from earlier ground (a raised wood read as no geology). `aridAt` reads once a world. **SEVEN
CRAGS, NOT 25** (`Crags.KINDS[k].pics`): the generic needles, fins and twins, the boxy buttes and the stacked
castle-a are gone (`assets/terrain/crags/` holds butte-a/b, castle-b/c, dpeak-a/b/d; the masters stay); a kind says
which geology it WANTS (`want`): a butte on grass, coast or a dry top, the rock towers on a dry top or the rock's foot,
the double peak only at the rock's foot, as a SPUR of the range (its upper row may take range tiles); `CHANCE` by
geology (grass 0.3 … mountain 0.75), never two of a kind within `CLUSTER` 14, a second crag only on a top of `BIG` 60
open tiles and of another kind, the least-used picture first. Some lay STONE AT THEIR FOOT (`DEPOSIT` by geology: 2-3
`T.HILLS` tiles south and east of it, at 0.6 of a deposit's stock, never the map's scarce good, never cutting the
ground). **IN THE WORLD'S ROCK** (`Crags._pic`): a `cliff` kind's rock is laid by luminance onto the cliffs' own ramp in
this world's stone (`Tiers._geoCol`, `ROCK_K`), the green tufts the art carried at its foot taken away, its moss dried
by the top's dryness, its black ink opened to the rock inside it (lit side `RIM_LIT`, shade `RIM_DARK`); a `kit` kind
(the double peak) keeps the range's own colours. **ITS FOOT IS PAINTED INTO THE GROUND** (`Crags.look` /
`_paintGround`, kept per crag, the ground round it asked again once a second): `under` (ground pass) — its shadow cast
south-east from each column's height (`SHADOW_X/Y/A`, the cliffs' colour, a dithered edge), worn stony earth from its
foot thinning raggedly over `APRON` 14 px (`EARTH`, light rock mixed with the track's dust), the cliffs' own pebbles as
scree, a contact shade (`AO`); `front` (laid after it) — tufts and stones over its foot. Only on the top's own open
ground (`_openAt`); a RIM tile under its foot only where the painter's inner line puts the top (`Tiers._in(…, k + 17)`),
so the worn ground follows the crest, never a tile's edge. **AND THE PAINTER DRAWS THE TOP UNDER IT**
(`Tiers._cragSwap` / `_cragBack` round `paint` and `_prepBuild`): to the rules a crag's footprint is a mountain, and a
mountain tile draws no rim, so a crag at a plateau's edge cut a flat box out of the crest; while a tile or the tables are
painted its tiles read as grass and go back the moment it is done (a spur's lower row only). **WHAT A TOP HOLDS IS ITS
GEOLOGY'S** (`Tiers.DRESS_BY`): grass 0.55 (a copse, berries, a lone boulder of stone), dry 0.5 (stone, a few trees),
coast 0.4 (a little wood, stone), mountain 0.45 (stone, pines). `Tiers.thin` thins a dry top `THIN_DRY` (3) and a coast
`THIN_COAST` (1.8) times harder. **ONE WOOD A PLATEAU** (`Tiers.woodAt`: its geology and the mean of its painted
dryness, kept per world; `R.forestBiomeAt`): past `DRY_WOOD[1]` a tile is the dry wood, at or under `DRY_WOOD[0]`
never; between them the plateau decides — a dry top the dry wood, its still-green tiles the HARDY wood
(`R.FLORA.coast`: wind-bent pines, junipers, birch, dry grass and stone), the rock's foot the evergreen, a coast the
hardy wood — never the old hash a tile that set a dead tree beside a lush one. The dry and hardy woods are thinner
(`thin` 0.48 / 0.55 of the points, each a class `lighter`), and the dry wood lays a floor of its own (`floor: 'dry'`,
`R._floorPicDry`: bare dust, straw, twigs and a stone under it, a thin scatter round it). **THE EDGE LEANS BY GEOLOGY**
(`EDGE_LEAN` [-, 1.35, 1, 0.7, 0.75]): a grassy top's edges more slopes, a coast's and the rock's foot's more wall.
**THE HIGH GROUND SEES FARTHER** (`Tiers.sightUp`, `HIGH_SIGHT` 1): a unit or a finished building on raised ground
(never a slope) lights a tile more of the fog, both tribes (`G.updateVisibility`, `AI.updateVision` and its glance);
sight only — no blow, reach or pace moves, a perched bow keeps its platform's reach; 0 on a flat world, so the live
game is untouched.

**NOTHING STANDS AT THE FOOT OF THE HIGH GROUND'S BACK** (build 273, `Tiers.atFoot` / `FOOT`, `G.campFooted`, the
`campFoot` clamp in map.js; tests/terraces.mjs `noCampOrRelicStandsAtTheFootOfTheHighGround` and the two after it —
the operator, with a phone shot of a Flintfolk camp against a plateau's back edge: "The perspective looks wrong
putting this building right next to the plateau, almost like the building is partially on the plateau when in
reality it should be far below"). THIS SUPERSEDES v7's "the ground directly north of a higher cliff builds like any
other". A tile of lower land with higher land (never a mountain or water) beside it (east, west) or south of it
(south-west, south, south-east) is AT THE FOOT: the drop between them faces away from the camera and is drawn as a
crease or a side's strip of rock, so a building whose foot stands there reads as standing on the top. No building is
raised there (`Bld.canPlace`, code `'tier'`, "Too close to the foot of the high ground", for every owner — the
rival's plot and the player's ghost alike), but a wall, a gate and a road may be (low, they follow the land); no camp
is seated with any tile of its 3x3 yard at the foot or off the fire's own level (map.js, HARD like the mountain's
shadow; `G.campHomeSpot` walks a seat a later pass raised ground beside to one that is not); no relic is sited with any
tile there (`Relics._score`). Higher ground NORTH of a tile is the south face the camera sees, and a building stands
in front of it as it should. Measured on 24 terraced worlds: before, 11 of 51 camps and 6 of 36 relics stood at the
foot; after, none, every camp still seated; the rule takes 3.3-3.7% of the open land from building. Nothing moves on a
flat world (`atFoot` answers false).

**MOUNTAINS ARE OBJECTS, NOT TILES**
above.)

**LIFE IN THE ROCKY SHALLOWS** (`R.drawDecal`'s `kelp`/`coral`/`sunkrock`,
`LAND.LIFE_*`): a sand shelf carries nothing worth drawing at this scale; a
rocky one has weed, coral heads and drowned boulders. Gated on the SAME drift
field the shore stones use, so the growth gathers where the stones gather —
one headland busy, the next bare — and never on a sandy shore. They are drawn
BEFORE the shelf ribbons, so the five translucent bands of shallow water wash
over them: that is what actually puts them under the surface, and it costs
nothing. Drawing them on top and hand-desaturating each colour would be the
same picture arrived at by guesswork.

**THE GROUND CAME BACK BLACK** (`R.cacheState` / `cacheReturned` /
`reviveTerrain` / `watchCache`, pinned by `aPurgedCanvasIsTheBlackMap` and its
neighbours in tests/land.mjs — reported with a day-107 screenshot: every
building and unit drawn, the whole map behind them empty). Nothing in the game
clears the terrain cache. **iOS Safari PURGES CANVAS BACKING STORES under
memory pressure** — most often while the tab is in the background — and hands
back a canvas with its width, its height and no pixels. Everything drawn per
frame (buildings, units, decals) is unaffected, which is exactly why the
screenshot looks the way it does; the layers that live in a canvas BETWEEN
frames are what vanish, and on an xlarge map those are the two biggest objects
the renderer owns (the terrain cache and the shore layer, 16.5MB each, ~40MB
of canvas in total).
There is no event for it, so it is DETECTED: `cacheState()` samples the four
corners of the off-map RIM first (drawTile paints it opaque black under either
ground renderer — under V4 the cache is a layer of trees and rock over open
transparency, and sampling only the board's middle read a HEALTHY V4 cache as
lost: a needless rebake every 30s and on every return to the tab, pinned by
`aHealthyV4LayerIsNotAPurge`) and then four inside it, and a cache transparent
at every one of them has been thrown away. **It answers 'ok' | 'lost' | 'unknown', and the third answer is
the load-bearing one**: drawing a PNG into a canvas TAINTS it when the art is
not same-origin (every `file://` page, and any future CDN), and `getImageData`
then THROWS rather than answering. Reported as a boolean that read would come
back "not lost" forever and the whole recovery would be dead code exactly
where nobody could see it — the swallowed-guard trap this file keeps
relearning. So the two callers decide for themselves: the once-a-second
heartbeat (`watchCache`, from the frame loop) acts only on a DEFINITE loss,
because an 'unknown' every second would rebake the world every second on a
tainted page; **coming back to the tab** (`cacheReturned`, on
`visibilitychange` and `pageshow`) treats 'unknown' as lost, because a
needless rebake costs one beat the player spends re-orienting anyway and
guessing the other way costs them the black map. `reviveTerrain` drops the
KEYS of every layer that shared the cache's fate (`_layerKey`/`_shoreKey`,
`_mtnLayerKey`, `_waterMask`, `_hillKey`) — without that `blitShore` would
cheerfully composite a shore layer whose pixels are gone and the coast would
be missing instead of black. Measured on the reported save's map: 100% ground
→ 5% after a purge → 100% after the revive, and a healthy cache is left alone.
**AND THE WATCHDOG MUST NOT BECOME THE DISEASE** (`REVIVE_MIN_MS` 1500 /
`REVIVE_MAX_MS` 30000, pinned by `aPurgeStormIsNotARebakeTreadmill` — from
the very next report, "I made an attack on the enemy and suddenly the game
started seizing"): losing the ground is not always a one-off. A big fight is
exactly when the renderer allocates the most new canvases (burn variants,
collapse sheets, dust), which is exactly when a phone is most likely to take
some back — so the first cut of this recovery, which rebaked whenever it saw
a loss, was measured rebaking **19 times in 20 seconds, spending 11.5s of it
baking and pulling a DESKTOP down to 20fps**. Each revive now at least
DOUBLES the wait before the next, to a 30s ceiling; staying healthy well past
the last backoff forgets it, so an ordinary purge tomorrow is answered as
promptly as the first. Same storm re-measured: 3 rebakes, 1.8s of baking,
53fps. Coming back to the tab is exempt — it is rare, deliberate, and the
player is looking at the black map right then.
**The contract serves the game over HTTP on an ephemeral port** for this one
section, since under `file://` every canvas is tainted and no pixel can be
read at all.


**NOTHING IS DRAWN IN THE BLACK** (`R.boardPx` / `onBoardPx` / `clipBoard`,
pinned by `theBlackBeyondTheBoardIsNeverPassable`,
`andNothingIsEverDrawnOutThere` and `andTheProbeCanActuallySeeALeak` in
tests/land.mjs — reported from a real day-17 phone game, with a photograph:
a dashed grey line standing in the off-map void beside the map). The outer
ring of tiles is off-map void; `MapGen.onBoard` declares where the RULES
end and **`R.boardPx` where the PICTURE does** — one pair, and `clipBoard`
is derived from the second so the two can never drift. Passability was
never the hole (`Path.passable` opens with `MapGen.onBoard`, and the
contract measures every rim tile × every owner × both domains at 0). The
hole is always the same shape: a layer drawn from **GEOMETRY** rather than
from tiles. A tile-driven pass clamps its loop to 1…W-2; a traced curve
runs wherever the water does and has nothing to clamp. Three were live:
 - **The foam line, and the wave roll anchored on it** (`R.foamChunks`,
   `drawLivingWater`): the reported artifact. White foam at a low alpha
   over `#0d0b08` reads as exactly that dash. `foamChunks` now drops a
   point off the board and **FLUSHES the run** rather than merely skipping
   it — `wavePick` reads spans of CONSECUTIVE points to take a tangent, so
   a run with a hole in it lays a crest across the gap; the dash phase is
   arc length along the loop and is unaffected. A foam mark is a 1px
   STAMP, so `R.onBoardPx` is its question — and that predicate's far edge
   is EXCLUSIVE, because `boardPx.x1` is the rim tile's FIRST column, which
   `clipBoard` excludes and a `<= x1` test would paint. The
   roll takes a plain `clipBoard`, because a crest is an 84px sprite
   rotated and pushed `WAVE_PUSH` px along the normal.
 - **The ambient birds and critters** (`R._drawFlock` / `_drawCritter`):
   culled with `MapGen.inB`, which is only "inside the array" and INCLUDES
   the rim — CLAUDE.md's own warning about that pair, paid for again. It is
   `onBoard` now, plus a `clipBoard` around the pass, since a flock hugging
   the last playable column still trails ~18px of wings.
 - **The water sparkle** (`drawLivingWater`'s tile pass): `(h >> 4) % (TL - 10)`
   — a SIGNED shift of an unsigned 32-bit hash goes negative for half of
   them and the modulus follows, so the dash placed itself up to 21px ABOVE
   its own tile. Invisible inland; from row 1 it drew into the void. `>>> 4`.
The control check is the load-bearing one: ONE monkey-patch of `R.boardPx`
widens every guard at once and the void must light up, or a probe that
never sees the rim reads as a pass forever.
**A FOURTH: THE CARCASS** (`noCarcassLiesInTheBlack` /
`andTheCarcassProbeCanSeeOne`, tests/land.mjs §23b — seen in a recording of
the Animal Strife, two wolves killed on the last row hanging half a tile
over the black): a corpse lies where the beast FELL, a float anywhere in its
tile, and the pass drew a TL box round that point unclipped. It is wrapped
in `clipBoard` now. A dark pool on `#0d0b08` never trips the bright-pixel
probe, so §23b measures CHANGE: each edge drawn twice at a frozen clock,
with its corpses and without, and any differing off-board pixel is a
carcass in the void (7,866 before the clip, 0 after; the control widens
`R.boardPx` and must see them).

**A SPADEFUL DOES NOT FREEZE THE FRAME** (`R.splitGrow` / `pendRepaint` /
`tickRepaint` / `flushRepaint`, pinned by `aSpadefulDoesNotFreezeTheFrame` in
tests/land.mjs — from a report: "major game freezes… it always happens with
the sapper"). A dug tile that reaches water makes a NEW traced loop, and the
roughening is sampled along it, so the drawn shore can move a few pixels
anywhere on that lake — which is why `waterDirty` returns the whole REGION and
not a radius, and why that rule must stay. Paying it in one synchronous call
was measured on the reported save at **~300ms per dug tile** on a desktop
(~2,500 tiles repainted: 1,729 water + 771 land), and a trench is a LINE of
dug tiles, on a phone. Three changes, none of which alter what is drawn:
**the tail is sliced** — the tiles the caller actually changed are painted at
once, the region's far cells are queued (`LAND.REPAINT_NOW` 260) and drained
by the frame loop under a budget (`R.tickRepaint(5)`, beside `tickBake`), the
same pattern the startup bake uses; **the split is ONE rule** (`R.splitGrow`),
because the first cut put it only in `drawTilesAt`, and `drawTileAt` expands
the region itself and sailed straight past it; and **`Terraform.dig` floods
BEFORE it paints** — it used to paint the dry trench and then let `floodMoats`
repaint the flooded channel, doing that whole-region work TWICE for every
spadeful that reaches water. Measured end to end on the reported save:
**~300ms → ~75ms** per dug tile, and the tail no longer blocks the frame.
The queue is render state (`R._repaintQ`) — cleared in `onNewGame`, superseded
by `rebuildTerrain`, never in a save (the `R.collapses` rule).
**One honest caveat**: on a long dig line into a big lake the incrementally
repainted cache is NOT byte-identical to a fresh rebake — measured at 88 stray
pixels over 52 tiles, against **56 over 37 in the build before this change**.
The gap is pre-existing and of the same order, not something the slicing
introduced (row-aligned slices were tried and moved it by one pixel).
tests/land.mjs's own hammer scenario still holds cache == rebake byte for
byte, and any full rebake or reload clears the drift — worth closing properly
if the shore is ever touched again.

**THE TERRACES — LEVELS, CLIFFS AND RAMPS** (`js/tiers.js`, `js/tiers-rock.js`
from `tools/cliff-art.mjs`, `CFG.TIERS`, `T.CLIFF` / `T.RAMP`; tests/terraces.mjs —
operator brief "TOPOGRAPHY: TERRACES, CLIFFS, RAMPS"; then v2, build 261, on a phone
shot of build 260: "it seems like a crack in the ground you can't cross … minimize
plateaus in the lower section of screen … only 30% of the time and with much clearer
rules … Good with mountains, great for cliff side water (which would mean ships can't
disembark there), good for some hidden Forrest alcoves … the ramps … more like a
mountain pass … If we do put plateaus in the bottom of the map I think it should come
up half way on the villager"). **WHO HAS THEM**: every player since build 277
(`CFG.TIERS.ON` true — operator: "Turn on terraces in the live game"), but an
AUTOMATED browser (`navigator.webdriver`, the journey's rule) founds flat worlds
unless it asks, so the contracts' fixed seeds keep their worlds (the smoothness
gate asks, `?tiers=1`, and plays what ships). **THE TERRACES IN VIEW ARE PAINTED
FIRST** (operator, when the gate held build 277 at keep to playing +42%: "only
terraces in view get painted first, the rest outside the field of view are painted
second"): a SLICED bake (`R.tickBake`, a founded world's, behind the plaque) paints a
cliff tile (busy, two levels in it) only inside the opening view and `DEFER_M` (2)
tiles round it (`Tiers.deferFrom` / `deferDone`); the rest wait in `R._tierQ`, nearest
the view first (`R.queueTiers`), and `tickRepaint` paints them after the world opens
(`R._tickTiers`: none for `TIER_WAIT_MS` (6 s — the gate's opening window is the
first 5), then one every `TIER_PACE_MS` (150), and a queued tile the view comes to at
once, two a frame at most), each its own square (`drawTilesAt(list, true, boxOnly)`: the
tile's square reset, everything within a tile of it laid again — nothing on the map
changed, so no V4 edit is marked). The drained cache equals a full rebake pixel for
pixel; a synchronous `rebuildTerrain` paints everything and drops the queue; the test page (`Backend.testSlot`, `TEST` true); any page with
`?tiers=1` (remembered in `neo-tiers`, `?tiers=0` off, `?tiers=auto` forgets;
`?tiers=all` skips the roll, for tests and the bench); never the journey's authored
worlds, never `__CLASSIC_WORLDS`. **ABOUT A THIRD OF WORLDS**: a seeded roll
(`::tierroll`) against the landform's `PROFILE.chance` (a variant's `VARIANT.chance`)
times the board's `SIZE_K` (a big board finds a place for its features far more often),
measured 30 / 32 / 40% on medium / large / xlarge; a world whose roll falls short, or
where no feature fits, is flat. **THE MODEL**: `S.map.elev`, one `Uint8Array` (0 the
base, up to 2), saved as a digit string (`Tiers.wrap` / `decode`; `S.map.tiered` says the
world has them, an older save loads flat). A tier meets the one below as a CLIFF
(`T.CLIFF`, in `BLOCK_TERR`: the upper tier's edge tile, impassable, unbuildable) or a
RAMP (`T.RAMP`: walked like grass, unbuildable, 1–3 wide); a building stands on one
level (`Bld.canPlace` code `'tier'`). **THE RULE: HIGH GROUND HANGS OFF WHAT LIES NORTH
OF IT** — a mountain, the board's north rim or the inside of a wood — so its drops face
the camera (south) and a north drop is rare (the contract holds brows to a fifth of the
south face). **THE FEATURES** (`Tiers.make` from `MapGen.generate`, after the water and
the mountains, before the resources, on side streams `::tiers` / `::bluff`, four tries):
a SHELF at a massif's foot (`_shelf`: seven columns at least three deep with an open
foot, a column that runs into more of the massif skipped); a CLIFF COAST (`_coast`:
exposed shore at the land's own tier turned to `T.CLIFF` dropping into the water — the
painter's sea cliff — with scraps under three tiles removed, so a hull lands only on the
beaches, and every land mass keeps most of its shore a beach); a WOODED BLUFF (the bluff
hook, `map.js`: an ellipse of a big wood raised behind a pass on its south edge, its rim
`T.CLIFF` only where it meets open ground, a glade of 4–7 tiles inside and a berry bush in
a big one — the hidden forest alcove); a long RISE (`_rise`) where the landform has one.
**A WOODED STEP STAYS WOOD** (`Tiers.settle`, `_woody`): a tier step between two forest
tiles is no cliff and is drawn as none; felled, burnt or cleared, the upper tile becomes
`T.CLIFF` (`Tiers.spent(i, to)`, asked by the gather exhaustion, `Terraform.clear`, the
dry summer and Timberwright), so a hidden step never opens into a walkway past its
ramp. **THE SEAT'S PASS, BY MODE** (`CHOKE` calm 0.85, moderate 0.35, hard 0.08 —
the roll; most rolls find no place): the player's seat on a shelf (`_seatUnder`), a scarp
between the seats (`_rise` between), or a tongue of high ground from the north rim down
past the seat (`_tongue`, ending in a cliff at a lake), with fewer ramps
(`RAMP_EVERY * 3`). Every seat's clearing (`SEAT_R`) is one level, no cliff or ramp in
it. **THE PICTURE** (`Tiers.paint`, the last pass of `R.drawTile`, box exact and a pure
function of the world, every number a `TIER` dial on the `?dev=1` Land bench, each busy
tile's picture kept until its 3x3 changes, `Tiers._tile`): painting levels `pe` (land
elev + 1; water 0 beside a cliff, else 1, so an ordinary shore shows no drop and a cliff
coast drops into the water); a south drop is a FACE in the DRAWN ROCK
(`assets/masters/terrain/cliff-face.png` → `js/tiers-rock.js`, `ROCK_TEX` 0 the
procedural blocks) under a lit lip with grass and roots over it, scree at its foot, a
wave-cut shelf and foam under a sea cliff (tapering into the beach at its ends,
`SEA_TAPER`), a cast shadow south-east; east and west a sliver of rock and a contact
shade; no drop is drawn against a mountain or a ramp, into water only from a cliff, never
wood to wood (`dropOK`). **THE BROW** (`pp.brow`, `BROW_H` 19 ± `BROW_VAR`): open low
ground directly north of a higher cliff wears the high ground's overhang — its tint,
broken ground, a lit lip and a dark brink line — and **A MAN UNDER IT SHOWS HIS TOP
HALF** (`Tiers.unitClip` / `brinkOf`, from the unit pass): a unit standing there is
clipped above the brink (the same line the painter draws, found from the south so a
mountain's or a wood's high ground never counts, `999` where no brink is drawn), and the
part it hides comes back as the mountain's quiet silhouette (alpha 0.3, his ring with
it); nothing is built on a brow (code `'tier'`). **A RAMP IS A MOUNTAIN PASS**
(`_rampPx`): a footpath zigzagging up the slope (`RAMP_ZIG` legs, `RAMP_SWING`) with a
step of stone every `RAMP_STEP`, a dark trodden edge, boulders and scree thicker at its
ends, the slope graded by which way it falls, running `RAMP_EXT` onto both tiers — never
the road painter's track (`RAMP_ROAD` 0; 1 brings it back) and never wagon ruts. **THE
TONE** is a warm wash in the cache (`TINT` 0.11 a tier, both renderers, mountain tiles
included so a range's foot never shows a square), stepping at the painter's tier line;
the V4 core's `F.tz` (`CORE_LIFT` / `CORE_DRY`) is off. Roads and worn paths may be laid
up a ramp (`Rd.flat`, `G.wearable`). **THE MINIMAP** shades each tier lighter
(`Tiers.miniShade`). `Tiers.last` says what the last world laid (the contract and the
bench read it). Gameplay is nothing more: no sight, combat or speed from height (the
high-ground ideas went to the operator as a proposal).
**V3: THE EDGE BENDS AND THE TOP IS BARE** (build 262 — operator, scoring v2: "I like this example's wider
slope and it reads as a slope. I don't think we need the skinny path. I think the bending nature of the plateau
conveys that. Is it possible to make all or some of the edges of the plateau slope like that? It's important
that you're not able to build on any slopes … the plateau looks the same as below, maybe it should tend more
rocky ground and barren, less vegetation"). THIS SUPERSEDES the footpath above: **A PASS IS A SLOPE**
(`_rampPx`): no zigzag path, steps or posts; boulders on its shoulders only, stones crumbled from the lip, the
slope's light, and the wash blended from the levels of the ground at its tile's four corners
(`_rampCorners`), so a pass that turns a corner or runs deep has no seam. Passes are `RAMP_W` 2–4 wide, every
`RAMP_EVERY` 11 tiles. **THE EDGE BENDS** (`BEND` 1.3): a shelf's face, a tongue's foot and a rise step a tile
or so either way on a slow noise. **THE SIDES ARE SLOPES**: an east or west drop is a wide band of the drawn
rock (`SIDE_W` 15 ± `SIDE_VAR`, its bedding along the edge, lit facing west and shaded facing east, a grass lip
over it), and on a world with no seat's pass (`_flank`) `FLANK` (0.9) of a plateau's straight east/west runs of
`FLANK_MIN` (2)+ tiles are walkable ramps (a run of 6+ keeps its end tiles rock). Cliffs and ramps are both
unbuildable. **THE LIP'S STONES** (`RIM_STONES`, `RIM_SPAN`): pebbles of the rock strewn on the high ground just
behind a face's lip and a side band. **NO STEP FACES AWAY**: a low tile caught between the rock above and a
raised tier below (a shelf corner the cleaning took off) joins the shelf (`_notch`), or, let down again by the
pockets pass, becomes rock up to the mountain (`_notchRock`); a bluff's rim tile that would meet open ground with
low ground north of it is left to the wood, and so on down (`HIDE_BACK`), so its back and sides hide in the
trees. A step between two woods is wood (the leak check skips FOREST–FOREST, `Tiers.settle`'s rule).
**THE HIGH GROUND IS BARREN** (`Tiers.barrenField`, `F.tb`/`tbK` in TerrainX.buildFields, `BR5`/`BRK` in the
core — never `TB`, the core's tuft buffer): a field 0 on the base tier, `BARREN_BASE` (0.35) deep in a tier
and 1 at its lip (fading over `BARREN_FADE` tiles, the mountains not counted lower), thinned beside a wood; the
core dries the moisture (`BARREN_DRY` 0.6) and raises the geology (`BARREN_GEO` 0.7) by it, so a plateau wears
stony, dry ground. And `Tiers.thin` (map.js, before clearApproaches, stream `::thin`) takes woods and bushes off
the high ground at `THIN` × the field, never the scarce resource, never within `SEAT_R` + 3 of a seat, at most
40% of either. **THE WASH LIES UNDER WHAT STANDS** (`layer`, `_blit`'s under/over split): over the V4/V5 ground
the tint goes in with destination-over, so a bush on a plateau keeps its colours (the classic cache is still
washed over). **A MOUNTAIN TILE TAKES THE GROUND'S TONE** (`pp.mt`, `_mtnCorners`, `_mtnTone`): the massif
wears the top tier any land touching it has, so a bare foot read as a pale square; the ground's levels are
spread into the range (24 passes of a 4-neighbour mean) and each mountain tile is washed from its corners.

**V4: A PLATEAU ROUND THE ROCK, SLOPES TOWARD THE GREEN** (build 263 — operator, scoring v3: "It's much, much
better. Increase the frequency that these plateaus show up, but vary a lot more the cliff edges and the slopes.
Slopes make a lot more sense on the sides that face the greenery and cliffs make more sense in smaller sections,
along the water, around mountains, etc. try to avoid really long ridge lines … putting a plateau in the red area
under the mountain … would give scale, defensibility … Think of them similarly as small, medium and large"). THIS
SUPERSEDES the shelf, the scarp, the tongue and the flanks above: `_shelf`, `_rise`, `_tongue`, `_seatUnder`,
`FLANK`, `SIZE_K` and every profile's `shelf` / `shelfD` / `rise` are gone. **SIX WORLDS IN TEN** (`PROFILE[].chance`
0.75–0.95, no size cut; the contract reads 54 of 90 under the roll). **THE FEATURES** (`Tiers._make`): the seat's
MESA when the choke asks (`_mesa`: the player's clearing on high ground of its own, R + 2.5..5 round it, never on a
seat with water within R + 2.5 or into the other's clearing; its rim kept rock, `_seatRim`, with sparse passes);
a PLATEAU ROUND EACH MOUNTAIN (`_plateau`, every massif of 6+ tiles with chance `plat`): every land tile within its
reach of the massif (a chamfer distance), the reach full south of the rock, 0.8 beside it, 0.4 north (a thin rim the
rock's own art hides), wandering on a slow field and bent, only what joins the rock kept, a large one a second step
within 0.42 of its reach; KNOLLS on open ground (`_knoll`, `knolls` per 2500 tiles): a turned, wandering oval clear
of the rock, other high ground and the seats, touching water at six tiles at most; then the cliff coasts and the
bluffs as before. **SMALL, MEDIUM, LARGE** (`SIZES`: reach 2.2–3.2, 3.6–5, 5.5–7.5 tiles; a knoll 0.8 more; drawn by
the profile's `sizeW`, a massif under 16 tiles small or medium; `Tiers.last.sizes` says what a world laid). **THE
EDGE** (`_edges`, after the last `_cliffs`, before `_ramps`): every cliff tile over open ground is a slope or a cliff
by a field in world space (two octaves and a slow third, `EDGE.vary`, leaning a whole plateau cliffier or gentler);
which way it falls is the lower ground round it (the y of its lower neighbours): facing NORTH it is always a slope,
even against the rock (a north drop reads as a crack), a side `EDGE.side` (0.4), the south face the camera sees
`EDGE.s` (0.56); a corner only between slopes (one, where it drops north); no lone stone between two slopes. Always
rock: at the water, against the rock (but facing north), over a drop of two tiers, the coast's rock and the seat's
mesa. **NO LONG WALL, NO ENDLESS SLOPE**: a stretch of cliff over open ground past `CLIFF_MAX` (6) has a slope of one
to three tiles cut in it, and a stretch of slope facing south or a side past `SLOPE_MAX` (9) keeps two or three tiles
of rock. `_ramps` cuts passes only between regions no slope joins (a pair whose up and low region are one is passed
over). Measured on 27 worlds: north drops 34 against 206 of south face (21 of them the choke's mesa), the edge over
open ground 577 slope to 394 cliff, the south face half and half, the longest stretch of cliff over open ground 8
tiles (8-connected), slopes 36 small, 36 medium, 39 large, the widest raised area 0.53 of the board, 41 of 58 big
massifs on a plateau, flat buildable 92.5% at the least. **A SLOPE IS ONE SURFACE** (`_rampPx`): its light and its
tone come from the levels at its four corners (`_rampCorners`, shared with every tile round it) — the shade from
the gradient of their blend against the north-west sun, strongest half way down (`5.2·f·(1−f)`), nothing where it
meets flat ground; its stones from the same blend; its shoulders' boulders only beside a cliff tile. Open ground
beside a slope takes its tone from the same corners (`rcf` in `paint`). Read per tile (`rdir`, `rA`/`rB`) a bent
edge's staircase of slopes showed as boxes. **THE BARREN GROUND FADES DOWN A SLOPE** (`barrenField`): within two
tiles of a slope the field is box-blurred twice, so the plateau's barren top runs down it into the low ground's
green (a slope has no rock over its edge to hide where the barren ground stops).

**V5: ON EVERY WORLD, AND A FORMATION, NEVER A LINE** (build 265 — operator, after four test games without one:
"push so that they appear on every map. Could be multiple, could be one … like 1 in 4 calm maps the TC should be on
the plateau … a notification … if you try to build on a slope … no plateaus have long stray ish lines … organic …
layered cliff faces with natural rock strata … Less is more"). THIS SUPERSEDES V4's roll: **EVERY WORLD** (no
`chance`; six attempts, a relaxed fallback from the fourth — a medium plateau, knolls and sea bluffs allowed nearer
water and the seats; the contract holds 0.95 of worlds raised, a world whose only rise lies in a wood is flat by
`settle`). A tier is cleaned at radius 1.5 and a feature must hold a CORE of ten tiles past an erosion by 1.5
(`_core`), so `_pockets` never lowers it after. **SEA BLUFFS** (`_seaBluffs`): a headland raised over open water
(a body of 24+ tiles, exposed shore), an oval wandering inland, its water side rock. **THE CALM SEAT** (`CHOKE`
calm 0.7; measured a third of Calm seats on high ground): the mesa may stand back from the water (`MESA_DRY`, the
flat round the hall cut to the water's distance less 3.2, `seat.flat`), and otherwise a knoll is laid near the seat
(`NEAR`). **A FACE IS A FACE** (`_edges`): rock over open ground stands only in a straight run of three along its own
line, the seat's rim included; anything shorter is slope, so a bending edge is never a staircase of single stones;
and a SIDE over open ground is always slope (seen edge-on, a side face is a thin line down the land) — only the
seat's mesa keeps rock on its sides (its rim ignores the field but for a north drop; `SIDE_W` 22 gives it mass). A long slope takes rock only where three tiles of it face south in one
row. **THE PICTURE**: strata, rain gullies and ledge grass on every face (`_faceFx`, `STRATA_W`, `GULLY`, `LEDGE`),
a geology a world (`GEOS`: granite, sandstone, limestone, slate, hashed off the seed, `GEO` -1), shrubs and
wildflowers along the lip and the foot (`SHRUBS`, `FLOWERS`), a three-step cast shadow, an outcrop of boulders on a
rock tile with no face to show. **THE SLOPE IS ONE SURFACE, SMOOTHED** (`_hS(…, lin)` on `hb`, the height field
tent-blurred twice; `SLOPE_SPAN`, `CREST`): its light is read across a span of the smoothed surface, never a
smoothstep read of the raw one (flat at every tile's middle: stripes), its brow lit and its toe shaded by the bend,
and laid two tiles round every slope (`lightNear`, those tiles busy). The barren top is gentle now (`BARREN_DRY`
0.28, `BARREN_GEO` 0.08, `THIN` 0.12: the geology's dark soil read as soot). **TOO STEEP TO BUILD ON**: a cliff or a
slope refuses in those words, a footprint across two levels says so, and a ghost set down on any of them toasts the
reason at once (`UI._placeCheck`, once a spot, four seconds apart). The core's gravel blocks wander at their edges
(tools/terrain-core.src.js), so no ruled seam crosses stony ground.

**MOUNTAINS ARE OBJECTS, NOT TILES** (`tests/mountain.mjs`; `MTN.*` and the
`R.mtnRegions` block in render.js): every previous attempt at mountains failed
for an ARCHITECTURAL reason rather than an artistic one. They were drawn as a
grid of tiles, and a mountain is the only terrain in the game with real HEIGHT
— which a top-down tile grid has nowhere to put. Whatever is drawn inside one
tile's square, the mass it belongs to still ends on the lattice, so it reads as
a flat grey blob however good the individual tile is; sharpening the texture
only makes a busier blob. So a mountain is no longer a set of tiles. Each
contiguous MOUNTAIN area is ONE OBJECT with a traced outline and an internal
height field, rendered once into its own canvas and composited over the ground.
**`Sprites.terrain[T.MOUNTAIN]` does not exist and `drawMountain` is gone.**

  1. FLOOD  contiguous cells (4-connected) into regions and TRACE each one's
            boundary into closed polygons — `R.floodTrace`, the SAME machinery
            the coast uses, factored out of `waterRegions` so there is one
            tracer and one place for the vertex-list rule that keeps a
            diagonal pinch from losing an edge.
  2. FIELD  `R.mtnField` — a distance transform: how far each mountain cell is
            from the nearest non-mountain cell. This one array is the backbone
            of everything. It IS the height (edges low, deep cells high), its
            local maxima are the ridge and the peak candidates, and its maximum
            says how big the range is. 8-connected on purpose: a 4-connected
            transform grows diamonds and puts a visible cross through every
            summit. **OFF THE MAP COUNTS AS MOUNTAIN** — the wavefront starts
            only at in-bounds cells — so a range running into the border stays
            tall and reads as continuing past it rather than tapering into the
            black rim.
  3. CLASS  by cell count (`MTN.CLS_*`): 1–2 cells an OUTCROP, 3–8 a CRAG,
            9–25 a MOUNTAIN, more a RANGE. **A single tile straining to look
            like a mountain is a large part of why this has always failed**, so
            an outcrop is drawn as what it is — a cluster of big angular
            boulders from the SAME `Sprites.rockStamp` the rock fields use, so
            the map has one vocabulary for stone at every scale.
  4. SHAPE  `R.fractureLoop` — collapse the traced loop to its corners,
            displace them off the lattice, then subdivide with displacement
            along the segment NORMAL until nothing is longer than
            `MTN.SEG_MAX`. **Nothing is smoothed**: Chaikin is right for a
            coastline and is exactly what turns rock into soft rolling hills.
  5. SHADE  hard value steps of the new `crag` ramp (eight steps, near-black
            crevice to pale crest — `mrock`'s compressed band is a large part
            of why a range read as flat), from the height field, the face's own
            tilt and the massif's broad form.

**THE FACETS ARE PLANES, NOT NOISE** (`R.mtnFacetSites`): smooth value noise
added to the height field gives soft blobby plateaus — amoebas, not rock —
however hard the steps that quantize it. The mass is broken into irregular
cells (nearest of a jittered lattice, a Worley F1 partition whose boundaries
are STRAIGHT lines) and each cell gets its own base height AND its own tilt.
Inside a cell the surface is a plane, so the light over it is constant; between
cells the gradient jumps, which is a CREASE. Two traps: an unweighted distance
is essential — a multiplicative weight varies face sizes but bends every
bisector into an arc and the mass came out as cobblestones with grouting; and
the light must come from the face's own TILT, because lighting the gradient of
the height BUFFER throws a bright line wherever two faces meet, and since faces
tile the plane those lines join into a web and the mountain reads as cracked
ceramic.

**THE LIFT — HEIGHT IS AN EXTRUSION** (phase 3; `MTN.LIFT_*` and the warp in
`drawMtnRegion`): the faceted plateau alone read as a rock TABLE seen from
above, because nothing in a top-down frame says "tall" until something is
drawn STANDING. So every column of the shaded plateau is drawn shifted NORTH
by `E`, and the gap from the shifted plateau's lip down to the true southern
boundary is filled with a VERTICAL ROCK FACE — that band IS the height, and
its foot sits exactly on the true tile boundary, which is what keeps the
picture honest about where walkable ground stops. `E` is **NORMALIZED TO THE
REGION, never raw depth** (A0.2): each region spends the `LIFT_MIN..LIFT_MAX`
band on its OWN depth range, scaled by class, so a thin depth-2 ridge still
gets a real face (`LIFT_MIN` is the floor — a 3px cliff is a failed cliff)
and a massif towers over it. The supporting cues compound: hard value
separation (the face lives in the crag ramp's dark half, the lit plateau
keeps the light one), per-column VERTICAL striation with broken strata seams
(vertical structure reads as a wall; horizontal banding reads as ground — and
the seams are what stop a tall face reading as hanging cloth), a rim light
along the lip, dithered ambient occlusion at the foot, and a translucent CAST
SHADOW on the ground south of the face, its length from the low-frequency
lattice — a per-column hash combed its edge into drips. **PEAKS are taller
extrusions, not pasted-on triangles**: gaussian bumps in `E` at the field's
local maxima (`r.peaks`, capped by class, height and width rolled per summit
so a range never repeats one silhouette), with optional snow on the highest
lit crests behind `MTN.SNOW`. Three warp lessons, each paid for: runs are
MERGED across notches narrower than `MTN.MERGE_GAP` (every concave nick
otherwise grew a full-height cliff dropping into a three-pixel sliver of
grass — stacked teeth all over the interior); the southmost FOOT of each
column is smoothed across its neighbours (fracture noise that makes a fine
skyline makes a terrible ground line) but never extended below the true mask
bottom; and a bridged notch samples the nearest shaded rock below it, since
it has no source pixel of its own.

**NO MOUNTAIN TILE IS AN INVISIBLE WALL** (`R.mtnFillPlan`, pinned by
`noMountainTileIsAnInvisibleWall` and
`andTheProceduralExtrusionIsNeverDrawnBesideTheKit` in tests/mountain.mjs —
the operator's day-94 save, with two pictures: a war party stopped by open
meadow, and a coastal crag still wearing the old extrusion). The drawn kit's
chain refuses a piece wherever the water would cut it or a column would hang
over meadow, and on a coast that is nearly everywhere: that save's ranges
were dressed on 11/22, 5/18 and 4/29 tiles, and the referee's 2026-09-05
ruling let the rest show as grass. **A tile that blocks must look like it
blocks, and that outranks every aesthetic rule in the kit** — the ruling is
retired. After the chain places what it can, `mtnFillPlan` dresses every
bare mountain tile (outcrops included) from the SAME kit, frontmost first,
scored on bare rock covered against rock over water and rock over walkable
meadow, off per-piece tile grids precomputed once (`_mtnTileGrid`).
`drawMtnChained` then CHECKS what was really drawn (the estimate cannot see
the tear or the cut) and re-runs the fill up to twice from the real counts.
A fill piece is CUT, ragged, to honest ground — rock or the north lift over
it, never the water — so it lies in neither direction; every ban cut is
jittered in 6px blocks now, never a ruler line on a tile edge. **The
extrusion (`drawMtnRegion`) is drawn only when the kit is absent** (MTN.KIT
0 or its PNGs missing) — the no-art fallback, never beside the kit. Two
traps this surfaced: the rock COMPOSITE the honesty pin measures must be
built BEFORE the wood-in-front stamp, because the strips are shared canvases
and tree crowns south of a fill piece read as stray rock; and tests/mountain
.mjs's `page()` never waited for art, so the whole contract had measured
whichever of the kit or the extrusion won the load race on each page — it
waits for `Assets.allArtReady()` and `mtnKitReady()` now.

**GAMEPLAY TRUTH IS TILE-BASED AND IS NOT TOUCHED.** The art sits off the
lattice and reaches well past it northward; passability, placement, pathing,
projectiles, fog and the rival AI all still read `S.map.terrain` and cannot
tell (`tests/mountain.mjs` proves rule-for-rule identity with the art drawn
and stubbed). The honesty bounds: **sideways and south** no pixel may lie
more than `MTN.OUT_MAX` (0.22 tiles) outside the footprint — enforced at the
vertex (`fractureLoop` turns a stray displacement inward) AND on the mask
(`R.mtnOutsideFn` trim), because the per-vertex rule alone compounds and
threw glassy spikes into the grass; detached crumbs are swept (`MIN_PIECE`);
outcrop boulder stamps obey the same bound. **North** the art may rise by the
lift alone — the warp moves nothing sideways, so the bound holds there by
construction, and the contract's `liftOk` pins it (footprint within `PAD_UP`
tiles directly below every lifted pixel). The phase-2 dithered north contact
line is GONE: under an extrusion it would cut across the middle of the lifted
plateau, and the occlusion metaphor (below) says where the ground is now.

**NO ENEMY BUILDING HIDES IN THE MOUNTAIN'S SHADOW** (`MapGen.mtnShadow`,
same test): the extrusion covers up to ~two tiles of walkable ground NORTH
of a mountain, and a reported day-57 game found a barbarian camp only by
the sliver of tent peeking past the ridge. One declaration; `Bld.canPlace`
hard-refuses enemy owners across the footprint (code `shadow` — every
rival build path funnels through canPlace), the barbarian-camp seating
clamps on it UN-RELAXABLY (the yard clamps relax on a crowded board; this
one never does, because a camp the art hides is a camp the player cannot
find), and the gold-seam scatter skips it — in the RELAXATION pass as well
as the primary one (a reported day-9 calm map: the primary scatter came up
one seam short, the relax loop reseeded without the clamp, and the map's
second seam landed square behind a mountain — the exact map is pinned in
tests/mountain.mjs, seed 250355541 calm/medium). The PLAYER stays free —
they can see their own placement ghost, so hiding a building is a choice,
not a trap.
**THE MOUNTAIN OCCLUDES, SO IT LEFT THE TERRAIN CACHE** (`buildMtnLayer` /
`mtnStrips`, the strip interleave in `R.draw`'s unit pass): a unit walking
north of a ridge must be HIDDEN by it and one walking south must draw over
it, and art baked under the unit pass can never do either. Each region's art
is cut into ROW STRIPS — every pixel stamped with the ground row it stands on
(`owner`, the run's south edge) during the warp — and the frame interleaves
strips and y-sorted units with one walked pointer: strip row+1 ≤ unit foot →
strip first. Buildings all draw earlier, which lands right for free (a
building north of a range is covered by the strips; one south of it is clear
of the art entirely). **A hidden unit is not a lost unit**: anyone standing
on `_mtnOcc` ground (walkable tiles the art covers, stamped at bake) comes
back as a low-alpha silhouette with selection ring and health bar — pinned by
`aUnitBehindTheCliffIsHiddenButNotLost`, measured on the actual frame. **The
placement grid keeps the last word**: it is drawn again after the strips,
clipped to exactly the covered tiles (whose first coat is buried under opaque
rock, so nothing doubles). The strips draw with no clip path, so the board
rim is enforced on the PIXELS at bake. Rebuilds ride `_mtnDirty` — set by
`rebuildTerrain` and by any repaint touching a seen mountain tile (fog
reveals) — never a per-frame key check, which would hash the whole terrain
array every frame. Measured on a 611-mountain-tile xlarge: first bake 216ms
against the phase-2 composite's 256ms (the mountains left the bake), repeat
bake 211ms, terrain edit p95 0.7ms, frame med 0.1ms / p95 0.3ms at play zoom
with the whole massif on screen.

**A BUILDING WITH NO MOUNTAIN BELOW IT STANDS IN FRONT OF THE ROCK**
(`R.frontOfRock`, the `rockAbove` flag msFlush passes `redrawFront`;
tests/mountain.mjs `aTowerAtAMountainsFootStandsInFrontOfIt` — operator,
build 168, with a screenshot: "Towers built at the base of mountains go
under the mountains"). A drawn kit piece is ONE strip whose row is the
piece's southernmost foot, so a piece that also dresses rock running further
south BESIDE a tower carried the tower's own row, and the strip's redraw
(minFoot = row + 1) left the tower and its archers under the cliff. Rock may
stand over walkable ground only as the lift of a mountain SOUTH of it in the
same column (PAD_UP / KIT_PAD_UP), so a building with no mountain tile below
it in any of its columns within that reach is redrawn over every strip; one
with rock below keeps the row rule (it may really stand in the shadow).
**THE GENERATION MAKES MASSIFS, NOT SPINES** (`massif()` in map.js): the old
painter walked a ~3-wide brush and laid WALLS — measured over every
mountain-bearing xlarge seed, the interior-depth histogram was
`1:2086 2:551 3:21 4:1`, so there was no interior for the height field to
raise. A massif is a noisy ELLIPSE (an interior by construction) plus fat
spur lobes off its long axis; highlands seat a handful with one deliberately
massive, the OTHER inland landforms roll one or two modest crags three times
in four (so most maps have a mountain for the ore to sit against), and the
islands' big central isle gets a mountain HEART with the wild isles rolling
small crags half the time. After: `1:1569 2:789 3:309 4:83 5:7`, region max
depths reaching 5, tile budget on highlands preserved (~435–640 vs ~630–710).
**And a barbarian camp keeps its yard** (`yardOpen`): tenders mill in
`guardR` and bands muster at the fire, so solid terrain within 2 tiles
disqualifies a camp spot — the day the massifs arrived, a camp landed with a
crag through its yard and its tenders could neither reach prey two tiles away
nor be reached by the party sent to burn them out. Relaxed (2 → 1 → 0) before
the camp count is, like the town clearance.

**EACH FACE SHOWS ITS NAME** (W11, map.js; pinned by tests/variants.mjs §7,
measured old-vs-new over 480 maps): the generator held every world PLAYABLE
and nothing held its CHARACTER. Six rules now. **THE SEAT IS A CLEARING**
(MAP-06): `nearStart`, the avoid rule of every painter, was a Chebyshev box,
so lakes, woods and rock stopped on ruler-straight lines round the hall
(825 straight 7+ tile runs on the box ring over 480 maps); it is a disc about
the hall's centre whose radius wanders by three harmonics from a SIDE stream
(`::seat`), floored so the clearing never shrinks below the box's 81 tiles,
and the start-plot clear is round too (42 runs after). **THE LANE IS ROUTED,
NOT RULED** (MAP-03/07): the clamp's carve walked a staircase clearing
everything in its way, MOUNTAIN included, and its BFS fallback laid long
axis-aligned corridors. One Dijkstra router (`route` / `carveRoute`) now: open
ground cheap, a wood or field dear, a mountain dearest (45), so a range is
crossed only where nothing goes round it and then at its NARROWEST — a pass,
not a canyon — with a seeded low-frequency cost field (`::lane`, no rnd draws)
bending the line and a 1-2 tile ragged brush. Water is never cut. **On ISLANDS
the sea speaks first**: seats on different land masses carve nothing by land
and go straight to the sea verdict — inland never, because a lake must not
stand in for an ocean. **MOUNTAINS ON NEARLY EVERY INLAND MAP** (MAP-02): 22%
of all maps had none (31% of inland non-Steppe). A crag is rolled at 0.94,
sized to read as a MOUNTAIN (`cragArea`), and RE-SEATED bigger (×1.4, up to
six times) while the largest stands under `cragMin` (22) — lakes are painted
first and eat crags. Steppe keeps its open sky (0.35, small, no re-seat).
After: 9% of all maps bare, 6% inland non-Steppe. **FACES** (MAP-04/09):
Fjord's inlets refuse the causeway SPINE and the tile beside it (land-joined
seats 40% → 100%); Great Lake is a noisy ELLIPSE of `centralLake` (0.24) of
the board, not a 100-step walk (water 19.8% → 28.7%); Foothills is MANY low
crags (`massifN` 7.5, no landmark); High Passes cuts `highPass` (2) routed
passes ACROSS its landmark wall (the router with rock made cheap); Old
Country lays 2-4 ruin SITES (a 2×2 core with ragged fall-off) instead of
strewn single tiles, and `blendCol[T.RUIN]` is grass so no grey ring is
dithered onto the meadow. **THE SKIRT GUARD IS ONE LABELLING PER FELLED
TREE** (MAP-05): it re-flooded the whole board for every planted tree on
every pass (2-3.4s frozen foundings on xlarge Karst); felling one tree only
merges the components touching it, so the largest body it leaves is
max(1 + its distinct neighbours, the largest other) — identical picks, 256
maps byte-identical, the slowest 3,440ms → 44ms. Every one of these changes
the rnd stream, so every seed's world re-deals once.
**NOTHING IS WALKED IN THE BLACK, HERE EITHER**: the clamp's reach flood and
landmass labels used `inB`, which includes the off-map rim, so seats joined
only along the void read as "reachable by land" and nothing was carved (two
Lakeland·Delta seeds; the rim-refusing router exposed it). Both ask
`MapGen.onBoard` now, and so does tests/island-maps.mjs's own labelling.
**`__CLASSIC_WORLDS` keeps its promise** (`LEGACY` in `generate`, TESTS
ONLY): the four suites that set it (land, rival-strength, wonder,
worked-ground) measure the renderer and the rival on FIXED fixture geometry,
so under the flag the generator keeps every pre-W11 path — box seat, old
crag dials, staircase walk + BFS lane, rim-blind flood — and regenerates
their worlds byte-identically (198 of 198 measured). The shipping
generator's guarantees are held by variants.mjs and island-maps.mjs, which
never set it.

**HILLS ARE NOT SHADED AT ALL — A DEPOSIT LIES ON THE MEADOW** (operator
ruling, audit ORE-01..04, pinned by `aDepositLiesOnTheMeadow` and
`theBlockedCueRunsUnderMountainsNotOre` in tests/land.mjs §10b): HILLS was
raised ground once and grew a northern catch-light (`hillRelief`) and a cast
band on the ground to its south (`hillShadow`); the same week HILLS became the
ORE DEPOSIT, and together with the blocked cue's dark bed under the stones the
three passes made every deposit read as stones on a plinth. The calls are
gone (the painters and `R.hillHeight` stay — the depth field still feeds the
procedural rock fallback and the repaint rings), `blockShade` skips HILLS at
the call site, and `cornerShade` no longer counts a deposit as rock. Measured
as a diff against the same map with the deposits turned to grass: 14-24% of
the ground under a deposit and 1.2-1.7% of its ring darkened before, 2.5-5.9%
(the stones' own contact row) and 0.1-0.3% after. The cue that left the ore
went where it was MISSING: the MOUNTAIN ground branch painted grass alone, so
wherever the kit's rock leaves a mountain tile bare (a range's ragged foot,
audit MTN-03) the player saw meadow no unit could walk onto. Every mountain
tile now takes `blockShade`, which thins toward open sides, and the rock
covers it wherever it stands.

**THE GROUND WEARS WHERE THE WORK WALKS** (`CFG.WEAR`, `G.noteWear` /
`wearDaily` / `wearLevel`, `R.wearPaint`; `tests/worn-paths.mjs` — operator
ruling 3 on W7: "wear accrues from economic trips only; military movement
doesn't wear paths; purely visual"). The audit measured why a footstep
counter is the wrong instrument (GRS-08/09): a posted villager barely walks,
and ONE 20-soldier march crossed the same thirty tiles twenty times — raw
counts pave a road for the army and nothing for the town. So a tile counts
DISTINCT DAYS crossed by a WORK trip: a villager walking with a `gather` /
`work` / `build` / `claim` task (`Units.update` asks `noteWear` on every tile
change, the last tile on a WeakMap so nothing lands in a save); the
PLAYER's always, the rival's only on ground the player can see at the time
(a path worn in the fog would draw the rival's town onto the map); never on
a building or off the grass. 3 / 6 / 10 days make thinned grass / trodden
earth / bare path; an unused tile drops a level every `decay` (25) days.
`S.map.wear` (idx → [days, last]) rides the save; `loadJSON` backfills `{}`.
**It is drawn as SEGMENTS, not a field**: a core and a lighter margin of
fixed half-width (`WEAR_CORE`/`WEAR_EDGE`) around the line between the
centres of 8-neighbouring worn tiles, edges dithered by a hash, painted in
the LAST ground pass beside the hue wash so it lies over swards (which thin
by level) and decals (none on trodden earth). Bilinear interpolation from
tile centres was tried first and failed both ways: a straight road filled
the whole tile height, and narrowing it by threshold broke every diagonal
step, since diagonal tiles meet only at a corner. A tile's look depends on
the 3x3 around it, inside the ±2 ground reset, and level changes repaint
through `drawTilesAt` (a few) or the sorted slice queue (many): the
contract holds the daily repaint byte-identical to a fresh bake.
**THE SECOND PASS — FEWER ROADS, AND WORTH WALKING** (operator, on the
retro gate: "a kid scribbling with a brown marker… fewer paths, but walk one
and the villagers get a 10% speed boost; default them to the path a little
more; reduce the extraneous paths beside the primary one; double the time
before a path fades"). The "purely visual" clause of ruling 3 is RETIRED by
that ruling. Five rules, all pinned in tests/worn-paths.mjs: **the
thresholds rose** (`levels` 4 / 8 / 13 — a route must be walked on eight
distinct days to show at all) and **thinned grass is tracked, never drawn**
(painted, level 1 was the pale halo that doubled every road's width; the
sward no longer thins for it either); **the road takes the step**
(`G.wearPull`, `CFG.WEAR.pull` 2): a foot beside a path two days more worn
credits the PATH — orthogonal neighbours before diagonal ones — so the
parallel rut a crowd of slightly different routes would wear never gets
started; **the road calls the walker** (`Units.wearPrefer` →
`Path.findWeighted`, an A* with octile steps whose price is the ground's,
`CFG.WEAR.prefer` [1, 1, 0.84, 0.76] by level): a player's villager on a
WORK trip bends onto worn ground, while soldiers, a plain walk and every
villager in a world with no trodden earth (`G._wearRoads` 0, recounted daily
and on load, never saved) keep the unweighted BFS byte for byte; **the road
is quicker** (`Units.followPath`): a player's villager standing on trodden
earth or better walks `CFG.WEAR.speed` (1.1) as fast; and **a path waits
twice as long to fade**
(`decay` 50). The painter draws no segment for a diagonal whose corner is
worn (the L already joins them — drawing both filled every turn with a
triangle of dirt), draws nothing for a lone worn tile, and cuts its bands
on a 2px grid in a light dusty earth. Every test that pins the unweighted
search still holds: the weighted one is only ever asked while a road
exists.
**THE ROAD IS THE PLAYER'S — A GAMEPLAY RULE, NOT A WORKAROUND** (operator
ruling on the event gate, 2026-10-03: "keep the player-only speed bonus and
route preference"; `Units.wearPrefer` / `followPath`'s owner gate, pinned by
`theRoadCallsTheWalker` / `theRoadIsQuicker`, whose rival villager must read
×1 and walk the plain BFS). Roads are a reward for the PLAYER's own
logistics: the town you laid out and the trips you keep sending wear the
ground, and that ground pays you back. The rival walks its own roads at
ordinary pace and routes by the plain search — by design, the same way the
L3 Watchtower's aura and the lodge's armed villagers are player perks (see
**Three further asymmetries**). Two reasons it stays this way, and neither
is "until we fix it": the rival's wear is recorded only where the PLAYER can
see it (a road worn in the fog would draw the rival's town on the map), so a
rival bonus would make its economy hang on what the player happened to be
looking at — fog-honesty forbids it; and the rival's clocks are tuned
without it — an owner-agnostic first cut was measured moving
`tests/rival-strength.mjs` seed 11's first razing from day 134 to 192 (bar
140, `G.freeVis`, 46 rival road tiles by day 175), restored to 134 exactly
with the rule player-only. Do not "even it up": a change that gives the
rival road speed or road routing is a balance change and needs a ruling.
The rival's roads are still DRAWN where the player sees them; they are a
picture, never a road.

**THE DECORATIVE STREAM WAS REMOVED** (pinned by
`andTheDecorativeStreamIsGone`): creeks that wandered down off high ground to
the sea, drawn as a thin low-contrast thread, PURE decoration writing to no map
array. They are gone, machinery and `LAND.STREAM_*` dials together, and the
reason is worth keeping because it will come up again for any "texture that
looks like a resource". Measured at play zoom, only **10.8%** of a stream's
pixels were bluer than they were green — mean (54, 81, 46) against real water's
(39, 88, 118) — so it did not read as water at all; and on the reference seed
EVERY run sprang out of a rock field, because the source hunt scores high
ground and high ground is where the crags are. The first fault is a tuning
problem, the second is a routing bug, but the two together are not: subtle
enough to be honest is an olive smear, and vivid enough to read as water is a
LIE ABOUT A TILE — nobody can fish it, bridge it, sail it or be stopped by it.
This file already refuses to let the ground speak a resource's language when it
is not that resource (**THE GROUND MAY NOT SPEAK THE RESOURCE LANGUAGE**); a
whole watercourse that is not water is the same fault, larger. If it ever comes
back it needs real water tiles behind it, not a better shade of blue.

**BLOCKED GROUND HAS TO ANNOUNCE ITSELF** (`R.blockShade`, `Path.blocksLand`,
pinned by `theBlockedCueIsDerivedFromTheMovementRule`): the decoration layers
had grown until a player could look at an area, see no clear obstruction, and
find their units would not walk through it. That is a GAMEPLAY bug wearing an
art costume, and where an aesthetic choice fights it, readability wins.
**The cue is DERIVED FROM THE RULE IT SIGNALS** — `blockShade` asks
`Path.blocksLand`, the same predicate movement itself asks — so it can never
drift out of agreement with what units can do. Add a terrain to `BLOCK_TERR`
and it gets the cue; take one out and it loses it. It is a darker patch of
ground beneath the cluster, no outline and no tint, DITHERED so it thins toward
whichever sides face open ground: a flat fill over a tile-shaped footprint
draws the tile, which is the failure this whole file keeps relearning. A tile
whose every side is blocked takes the shade in ONE rect — no edge to fade
toward, and in a big wood that is most of the tiles.
**NOR DOES THE ORE DEPOSIT (HILLS)**, though it blocks: its stones are the
cue, and the bed beneath them read as a plinth (see **HILLS ARE NOT SHADED
AT ALL** above) — the one deliberate exception to "derived from the rule".
**GOLD ORE DOES NOT GET IT, AND THAT IS THE POINT.** The brief listed gold
among the impassable resources; in this game it is not — `BLOCK_TERR` is
water, mountain, forest, hills and fertile, and a seam is deliberately walkable
AND buildable (tests/gold-mine.mjs). A seam wearing the blocked signature would
be exactly the lie the signature exists to prevent. Gold is made unmistakable
by being gold. Spent quarries and felled stands are walkable too, and likewise
stay unmarked.
**AND THE CORES ARE CLOSED** (`forestTile` / `orchardTile` / `berryTile`, each
taking a density level; the rock field has its own scatter, below): a wood's
interior was three quarters bare grass and an ore field was a few evenly-spaced
identical stamps with turf showing between them — which is what a player reads
as walkable. The core of every blocking resource is a packed, straddling mass
(measured on the RENDERED MAP at **80–99% of the tile covered**), tapering out
through a near-solid perimeter to a thinned fringe. **The taper has to be
GENTLE**: a solid core beside a two-thirds-bare perimeter puts a hard square of
stone in the middle of a deposit and the tile boundary becomes the most visible
line on screen. **And the sparse/medium step is NOISE-DISPLACED**
(`R.denseEdge`, `LAND.DENSE_WANDER`): it used to fall exactly on "four
neighbours of my own kind", which is a property of the tile grid and drew it —
a tidy square ring of medium tiles around every core. The DENSE set keeps its
hard `cnt === 8` gate on purpose and is never noised: those tiles carry crowns
CUT BY THE TILE EDGE and only match up because every neighbour is the same
kind, so promoting one to the border shows half a tree against open grass.

**FORAGE READS AS FRUIT** (`berryTile` / `orchardTile` in sprites.js, from a
screenshot report: "hard to tell when something is a berry bush or orchard —
it fades into the background"): the busier ground swallowed the old forage,
whose bushes were three stacked shadedCircles (a soft mound with no edge) and
whose fruit was single pixels. A berry bush is now built exactly the way an
ore boulder and a tree crown are — a lumpy round body with a CLEAN DARK
OUTLINE (darkest away from the light; the rim is what separates it from the
grass), hard value steps inside, one confident lit cap upper-left — and
slightly bigger. FRUIT IS FAT: 2×2 clusters with a lit corner, fewer than the
twelve specks before but every one readable at play zoom, hung INSIDE the
crown's own circle (a square scatter floats stray pixels on the grass at the
corners). Berries are `berry[1]` red or `berry[3]` purple per bush with a
`berry[2]` pink sheen; orchard apples moved from `red[2]` to the brighter
`berry[1]` (a berry-ramp member, so the colour audit's FERTILE exemption
covers it), plums stay `berry[3]`. Fruit still NEVER wears the fire ramp.
The `coreScatter` 'crop' tussock is RETIRED with this (see the audit block
below): the fruit gradient itself now says where the core is — a dense tile
bears an order of magnitude more fruit than a sparse one — and brown stems
painted over a closed canopy read as mud, which was half of the original
"fades into the background" complaint.

**STONE THAT READS AS STONE** (`Sprites.rockStamp` / `facetFill` / `facetShade`
/ `angPts` / `ROCK_KINDS`, `AP.granite` / `slate` / `sandst`, pinned by
`andRockIsBuiltOfFiveFormsInThreeStones` and `andTheMassHasRealValueContrast`):
rock fields read as pale rounded lumps of near-uniform value — bread rolls, not
ground you would quarry. Every rule here exists to say ROCK instead.
**ANGULAR, NEVER ROUND**: each form is a POLYGON with hard corners, flat planes
meeting at sharp edges, chipped facets. The soft outline was the single biggest
reason the mass read as cotton, so nothing is drawn from a circle any more.
**HARD VALUE STEPS, NO GRADIENTS**: light is top-left (the locked STYLE
direction), so a body is cut by two cleave lines along `s = dx + dy` — lit
plane, front plane, shadow plane, with an extra step at each extreme for the
crest and the deep shade — and a near-black CREVICE (ramp index 0) runs along
each cleave and round the rim, which is also what keeps two rocks apart where
they overlap. The rim is near-black only where the rock turns AWAY from the
light; an even black outline all round turns a small stone into a blot.
**THREE SIX-STEP RAMPS**, much wider in value than the old `ore`/`stone` band —
`granite` (neutral), `slate` (cool blue-grey), `sandst` (warm sand-grey) —
**weighted** (`Sprites.STONE_MIX`), because an even three-way draw made every
deposit read cold and purple. **FIVE SILHOUETTES**, chosen to differ in OUTLINE
as the trees are: angular boulder, cleaved slab (wide and low), cracked block
(tall and narrow), jagged spire, rubble cluster. Three of them cost a lesson
each — a near-rectangle wearing full-width horizontal bands is a BARREL, a
smooth symmetric cone is a WITCH'S HAT, and a bright unbroken top plane over a
dark front is a POT LID; the cures are short staggered bedding seams at the
rock's own dip, a leaning apex with notched flanks at different heights, and a
top folded into two facets. **MINERAL CHARACTER** — cracks, bedding, chipped
corners and pale fresh-quarried scars — is what says "there is stone in here to
take" rather than "here is a decorative boulder".
**The contact shadow is TRACED off the finished alpha** (`rockFoot`), not
guessed from the radius: drawn as a bar at the rock's nominal foot it floated
below every shape that does not reach it and read as an underline under a
hovering stone. It is also OPAQUE, and that is not a style choice — see the
repaint rule below.

**AND THE DEPOSIT IS ORE, NOT RUBBLE** (`Sprites.oreStamp` / `oreBoulder`,
`R.rockMass` / `rockScree`, `LAND.ROCK_*`, pinned by `aRockCoreIsSolidStone`,
`andItsOutlineIsNotTheTileGrid` and `andOreOutshinesTheMountainRock`): the
scatter machinery is the coastline's trick — a world-space lattice blitting
pre-rendered stamps, size and presence from the bilinearly-sampled hill
distance field displaced by noise, so a boulder straddling a tile boundary is
one whole rock and the deposit's outline never follows the grid
(`Sprites.terrain[T.HILLS]` and its density siblings are gone). What the
stamps SAY changed in Part B: ore deliberately BREAKS the "rock is angular"
rule the mountains follow. An ore boulder is ROUND — the tree canopy's shape
language on stone: a clean dark outline, a broad lit cap, a straight QUARRIED
facet of fresh pale stone (the cue that says "somebody will cut this"), a
glint — FEWER and LARGER (many small chips is exactly what read as gravel).
The stamps draw in `AP.oreD`, a couple of shades darker than the original
`ore` ramp: a deposit lives in the crevasses at the mountain's foot, so it
sits in the mountain's own tonal family, while the ROUND silhouette and the
facet keep it unmistakably a resource (`AP.ore` itself is untouched — it
still backs the spent-quarry boulders and a ground decal). The contrast is
still measured: ore core mean luminance 131.9 against the mountain rock's
88 — at a glance, round-and-lighter is a resource, sharp-and-dark is a wall.
Darken `oreD` further and `andOreOutshinesTheMountainRock` (mean ≥ 115, and
≥ mountain + 15) says when it stops reading as a find. The margin was 25,
set against the procedural extrusion's rock (~88) and never honestly met:
the check did not wait for art, so it compared whichever ore had decoded
(the procedural stand-in reads 121, the SHIPPED ore 115). It waits for the
art now, and the reference is the drawn KIT's rock averaged over every
mountain on the map (94 before the fill pass, 99 after). Against the rock
the player actually sees the shipped ore stands 16 clear, and the operator
chose to re-baseline to 15 rather than repaint the ore: at a glance ore is
told from mountain mainly by FORM, brightness supporting it. The GOLD SEAM wears
the same round language in pale quartz with nuggets and a vein in the real
gold ramp, so ore reads as one family and gold as its rich cousin.
**A WORKABLE TILE IS NEVER INVISIBLE**: a lone seeded hills tile reads a
bilinear depth under the fringe gate and could come up EMPTY — a harvestable
resource with nothing drawn on it — so any tile the lattice leaves bare gets
one centred boulder of its own.
**WHAT MAY CROSS THE LINE IS LIMITED ON PURPOSE**: `ROCK_WANDER` stays well
under half a tile, the fringe thins out (`ROCK_FRINGE`), and past the
boundary only round SCREE pebbles lie on the ground — the spill that says
"the ore is over there", in the ore's own language: with the drawn stone
catalog installed that is the piles' own ramp (`R.SCREE_RAMP`,
`SCREE_PEBBLES`, build 189), else the procedural `oreD` one. A supplied
`assets/terrain/hills.png` still wins and stands the whole scatter down.
**ORE IS A CLAIM, NOT A CARPET — AND IT SITS IN THE CREVASSES** (map.js,
Part B2/B3, tightened again on a player report that deposits felt strewn
about): a settlement needs a FEW workable deposits, not sprawling fields —
`wantDeposits` is `max(2, round(1.3 × f))`, each one a compact dense KNOT (a
ragged disc with a real core). The primary seating is a SCORED SEARCH, not
rejection sampling: every grass tile TOUCHING the mountain (r1) is scored by
how much mountain wraps it within r2, and the deepest re-entrants win — so a
knot sits in the fold at the mountain's base and, since a knot only ever
paints grass, it conforms around the rock's own foot. Fallbacks (forest
edge, then open grass) keep a mountainless map supplied. Measured across 42
seed/size combos the totals now run 12–44 tiles. The scarce-stone map keeps
its one lean 6–8 tile pocket untouched, the `START_RESOURCE` floor still
guarantees every seat 3 workable tiles in radius 14 (verified: worst seat
across all 42 combos = exactly 3), and the per-map floor (9 tiles) keeps a
bad roll from starving stone outright.
**EVERY DEPOSIT TILE SHOWS ITS OWN STONE** (`R.oreStoneAt` /
`oreLooseStamp` / `_oreCarries`, pinned by `everyDepositTileShowsItsOwnStone`,
`andNoTwoPilesTouch` and `andTheLooseStoneIsTheLesserOfTheTwo` in
tests/land.mjs §9c — the SAME report twice, the second time with a
photograph: a villager "quarrying stone" swinging a pick at bare meadow,
"it's not clear that it's chopping stone… it should be right on the stone
tile like all of the other villagers"). The first fix moved the sprinkle
contest among deposit tiles only, in rounds, and held the two rulings apart
with **"no deposit tile further than a TILE from a stone"**. That bound
cannot do the job, for two reasons worth keeping: an order is given on ONE
tile and the miner stands at ITS edge, so a stone next door is a stone the
miner is not touching; and the bound is structurally incapable of more,
since an independent set in the 8-neighbour grid tops out near a quarter of
the tiles. Measured on five real worlds before the fix: **41–60%** of
deposit tiles carried a stone, so about half of every quarry order put a
villager in grass.
So coverage is TOTAL and the two rulings are held apart by **SIZE instead
of absence**: a `_oreCarries` peak carries the authored 32×24 pile
(`pile: 1` on the entry), and every tile between the peaks carries two or
three loose boulders at about a quarter of the mass — `R.oreLooseStamp`,
drawn from `Sprites.oreStamp` in the deposit's own `AP.oreD` ramp, which is
the language `rockMass` falls back to with no catalog and the language
`rockScree` already sheds outside, so the deposit reads as one family at
every size. Eight arrangements, cached like `Sprites.oreStamp`'s own (a
pure function of the variant — no world state, nothing to go stale). The
stamp's bands are derived from `oreStamp`'s own padding and centre anchor
so **no boulder is ever clipped by its canvas**: a rock sawn in half is the
one thing worse than drawing nothing. The sprinkle ruling is alive and now
measured where it applies — no two PILES touch — and the contract reads the
INK box, never the canvas, because a loose stamp is a full tile wide with
its boulders inset. `R.oreStoneAt` stays the ONE entry point the wood, the
fallback drawer and the contract all go through, so `groundRing`'s
`ORE_RING` repaint rings are unchanged.
**THE SMALL STONES ARE THE PILES' OWN STONE** (`assets/terrain/trees/stone-s-a..f`,
`Assets.slabStage(wear, 'stone-s')`, `R.SCREE_RAMP`; tests/land.mjs §9d —
operator, build 189, with a phone shot of a journey deposit: the small ones
"stand out and look poorer / lower quality relative to the other ore…
Increase the pixel counts… make sure the coloring and the outlines are
balanced"). The procedural loose stamp above was two lumps four or five
pixels across in the warm `oreD` ramp with no real rim, and the scree tan
specks of the same ramp: a second, poorer stone beside the drawn granite.
The loose stone is now a drawn kit of its own, six pieces (a boulder with
one or two smaller ones against it, each mirrored at install), made THE WAY
THE PILES WERE: drawn at twice the size (PixelLab Pro, the pile as the style
image), brought down to two thirds by area averaging in premultiplied alpha,
hard alpha where half a pixel is covered, every colour onto the piles'
palette, the rim's pixels under luminance 48 onto their ink. That is what
"balanced" measures: a stone drawn small and outlined in black has nine of
ten rim pixels near-black and its rim a third of its ink; the piles have
half, and a fifth — the kit has 0.54 and 0.22. About 230px a stamp (the old
~125, the pile ~520), and `andTheLooseStoneIsTheLesserOfTheTwo` still holds.
A kit with no wear letters wears the same rock at every stage of mining. **NO
TWO NEIGHBOURS ALIKE**: the piece is a lattice off the place, `(x + 2y + r)`
over the pieces with `r` hashed per 16x16 region (the footing's rule), so no
two touching loose tiles wear one rock; the mirror is the tile hash. The
scree is pebbles of a few pixels in the piles' ramp, a step darker on top
than their crowns (a chip as bright as a boulder's crown reads as a white
speck), dark underneath, whole inside its own tile. The procedural stamp and
the `oreD` scree are the stand-ins while the catalog has not landed. Note the
live page's older code also probes `stone-s-*` (the tree cascade probes every
style and size) and stores it unused, so new pieces at the root change nothing
there.
**AND THE VILLAGER WAS NEVER THE FAULT** (`tests/villager-tiers.mjs` §9,
the report's other half — "make sure this is cleaned up for all three
levels, not just level one villager"): `R.unitPose` is tier-blind by
construction — the tier only chooses which SHEET a pose is read from — so
the way a tier can silently lose a job is having no art for that pose,
which throws nothing and simply falls back per lookup. Pinned both ways: in
the page, a stone-gather villager asks for the quarry pose and for its OWN
tier's key at all three levels; and on DISK, all 288 tier/gender/pose/
facing strips exist (the strips load lazily for the tier a hall is standing
at, so an in-page probe would only ever see one of the three).

**A TRENCH IS A DITCH, A MOUND IS A BANK** (`R.earthwork` / `_ewField` /
`_ewN` / `_ewH` in render.js — operator, build 175: a dry trench "kinda looks
like a long fake chocolate bar… make it look a little more like a ditch… Check
that mounding also looks good"). The old painter filled the tile edge to edge
with one brown and two straight bands, opaque over the V4 ground. Both are now
painted from a DISTANCE FIELD to the tile's open sides (a TRENCH joins TRENCH
and MOAT, a MOUND only MOUND; two open sides meeting round the corner, a
diagonal-only opening bites the inside of a turn), with world-space noise
wobbling the edge, so a line is one seamless cut and never a ruled slab.
TRENCH: meadow left standing at the edge (transparent under V4), broken spoil
lumps, a cut edge, then the far (north) bank's whole face dark and banded, the
near bank a thin lit lip, west faces shaded and east lit (the NW sun), and a
damp floor with a cast shadow under the far bank, the odd puddle and stone.
MOUND: bare earth flanks lit north-west and dark south-east, turf laid back on
the crown, a translucent shadow cast on the meadow south-east. Box-exact, no
RNG, a pure function of the 3x3 (inside the ±2 reset), so cache == rebake
holds; a flooded channel (`T.MOAT`) is still water. A supplied
`assets/terrain/trench.png` / `mound.png` still wins.

**THE BUILDER'S LEAN LANDS ON GROUND HE COULD STAND ON** (`R.workLean`'s
`stand`, pinned by `aPlotsOwnHandNeverLeansIntoTheWater` and its four
neighbours in tests/villager-tiers.mjs §5d — operator report, day 126, with
the picture: a farm's own hand, tools downed for the upgrade, drawn
knee-deep in the lake south of the field). The sim keeps every builder on
legal ground — `Units.buildStand` snaps one found on water back to the
nearest standable tile in reach — but the lean is DRAW-TIME and answered
to nobody: a builder standing INSIDE a site's padded ring (every site is
walkable while raising, and a plot's own hand stands on the plot) was
pushed out the SHORT way whatever lay there, and one outside stepped up to
`CAP` toward the wall across whatever lay between. Water, a crag, the
house next door. So the sprite stood in the lake while the sim, and every
tap, knew better. One question now — the tile the sprite would stand on is
passable for the unit, or is his own — asked of the four exits shortest
first from inside (none standable: no lean, a hand on its own plot simply
works the plot), and of the landing point from outside (a step that would
cross onto ground he could not stand on is cut at the last standable point
along it). The lean is ONE routine shared by every kind and every melee
wall-batterer, so the contract measures it across kinds, footprints and
sides rather than patching the farm: nine kinds, four sides, the dock from
the sand, and the two no-exit shapes that must answer "no lean" and never
a wade. The ordinary lean to a wall is byte-for-byte what it was.
**AND HE FACES THE BUILDING FROM WHERE HE IS DRAWN** (`R.faceBuilding`,
pinned by tests/villager-tiers.mjs §5e — operator, day 13, with the
picture: "workers should always face the building they're working on" — a
builder hammering at open meadow with the house he was raising at his
back, and a lumber camp's two hands chopping outward at nothing, the block
between them). Every "face what you work" rule read the SIM position while
the lean DRAWS the builder elsewhere — at the wall, and from inside a site
out of whichever side is open: in the report the short way west was the
house next door, so he was drawn out of the east side. Worse, a builder in
the middle of a 1×1 site — where every crew paths to — sat inside the old
0.1-tile dead zone, read no direction at all and kept the facing of his
walk in (measured: 191 of 1,248 house-site spots and 72 of 2,256 barracks
spots faced away or sideways as drawn). A station's own hands had no rule
whatever. `faceBuilding` measures from the DRAWN spot: OFF the footprint,
toward its nearest point (the wall in front of him — backs allowed, the
operator's physics ruling for construction); ON it (a station's hands, a
builder with nowhere to lean), across it toward its middle, so a pair
face each other (e/w) over the block, the fire, the cut face or the adit
every station's art lays down the middle, and a lone hand at the middle
faces the FRONT (`s`), where that work is drawn — but a FARM's lone hand
stands at its left edge (`Units.FARM_HAND`, 0.24 / 0.62 of the tile, build
255), so she is drawn in profile facing `e`, hoeing INTO the field, and the
field shows beside her (at the middle she stood over the whole crop and
held her hoe across her like a bar). Builders, repairers,
upgrade crews, station hands and melee wall-batterers all ask it, and the
forager joins the tile-facing rule (`FACE_TILE_POSES`: a picker faces her
bush, not her walk in). The contract runs the matrix — 1×1 and 2×2 sites,
blocked sides, spots inside and round them, eight walk-ins — and the
report's own setup by name; on the old code five of its six checks fail.

**AN OVERLAPPING LAYER CAN ONLY BE REPAIRED INSIDE THE GROUND THAT WAS ERASED**
(`R.clipTiles`, pinned by `andDiggingItLeavesNoStaleShore`): rocks from
neighbouring tiles overlap and the bake composites them in ONE global row-major
order, so redrawing a tile's stone on top of a neighbour that was not redrawn
puts it on the wrong side of that neighbour. Measured at 8 stale tiles after a
single moat dig SIX TILES AWAY, where the water repaint's own outer ring
happened to cross a deposit. Two rules together fix it: `drawTilesAt` walks its
tile sets in numeric key order (which IS row-major, since the keys are
`y*W+x` — a Set iterates in insertion order, which is nothing like it), and the
rock pass is CLIPPED to the tiles whose ground the same call repainted. Then
every rock covering that ground is redrawn in the bake's own order and no pixel
outside it is touched. The stamps must also be fully OPAQUE for the same
family of reasons the decals are — a translucent contact shadow would darken a
little more on every pass.
**Measured, not eyeballed** (`andOutShoutsDecoratedGrass`): the quietest
blocked terrain sits 16.7 luminance from bare grass where a fully decorated
meadow tile sits 2.0 — an 8× separation, and only 6% of that meadow tile reads
as anything but grass. **And the coverage figure is a DIFF, on the rendered
map** (`impassableGroundIsVisiblyOccupied`): the map is baked twice, once with
every resource's own drawing suppressed, and a pixel counts as occupied when
the two differ. A colour test cannot stand in for the old sprite alpha — a
wood's canopy is as green as the grass it stands on, so "not grass-coloured"
scores a dense forest at ZERO — and the rock mass has no sprite to read an
alpha from at all. The patches are also PLANTED rather than hunted for: the
reference map has 24 forest tiles on it and not one 3x3 block of them, which is
how the old sprite-sheet version of this check hid the fact that it was never
looking at the map.
**AND DECORATION RECEDES** (`LAND.DECAL_MUTE`): every ground decal is pulled
toward the grass it lies on at the point of drawing, so ONE dial governs the
whole layer and no decal can be forgotten — including the shore stones, which
come through the same door and pass their own
`DECAL_MUTE_WET` so a wet stone stays a touch crisper. Density and the empty
ground between patches were cut again with it. The mix is memoised per
(colour, mute): it runs several times per decal and thousands of times per
bake, and re-deriving it from two hex strings each time is pure waste.

**A WOOD IS FOUR TREES** (`Sprites.tree` / `KINDS` / `pickKind` / `rampFor`,
pinned by `tests/land.mjs`): the forest was one shaded disc, jittered in radius
and picked from three greens — which reads as ONE STAMP REPEATED, because at a
crown of ten to sixteen pixels the eye files SILHOUETTE first and colour a
distant second. There are four kinds now, chosen to differ in OUTLINE: a
broadleaf **dome**, a **conifer** spire (a stack of drooping tiers — the STEPS
are the whole silhouette; drawn as one smooth triangle it reads as a chevron),
a spreading **oak** (a taller centre on two low shoulders, so the outline is
lumpy with a dip on top) and a slender **birch** (the one kind whose TRUNK is
part of the silhouette, which is what makes a thin tree read as thin rather
than merely small). Ramps follow the shape rather than leading it — `LEAF_P`
darkest for conifer, `LEAF_B` brightest for birch — which keeps a mixed stand
from reading as a colour wheel.
**A wood grows in STANDS**: each tile draws a dominant kind and most of its
trees take it, so there are patches of pine and patches of oak instead of an
even mix everywhere, which is its own kind of uniform. Every kind keeps the two
rules the original tree was built on — the DARK UNDERSIDE RIM (drop it and
neighbouring crowns merge into soup) and the tight ground shadow.
Three things this cost, each of them the same lesson: **the oak's shoulders**
started at eight tenths of the radius, which stopped being one crown and became
two trees side by side, and a wood of them matted into a hedge with no grass
showing through (half a radius keeps it barely wider than the dome it varies);
**the birch's rim** cannot be `ramp[0]`, since its own ramp starts light and
the tree dissolved into whatever stood behind it (it is named explicitly); and
**the birch's trunk** was two columns of the palest colour in the wood, which
stopped reading as a trunk and started reading as a dropped item — one pixel
wide reads as a stem. Size jitter went from 5..6 (one pixel at this scale, i.e.
none) to 4..8, skewed to the middle by taking the lesser of two rolls, so a
stand is mostly ordinary trees with the odd sapling and the odd giant. Sparse
and medium tiles still contain every tree WHOLLY within the tile — measured on
the conifer's own taller bounding box, or a spire's leader is cut off at the
fringe, which is the one place a whole tree matters.

**THE STAND COMES DOWN** (`tests/tree-fall.mjs`): felling a wood is the
most-watched work in the early game and its payoff was a tile POPPING from
canopy to stumps between two frames. A tree that falls is the same trade the
tower's collapse makes — a second of animation for a minute of work.
**The frames are CUT FROM THE TILE'S OWN FOREST ART** (`R.fallSheet`, cached
per artwork per direction in a WeakMap), exactly the way `collapseSheet` cuts a
tower out of its sprite, so all eight forest variants, the three densities, the
rare character tiles and a dropped-in `assets/terrain/forest.png` all topple
for free with no art authored. `R.forestSpriteAt` is the ONE answer to "which
stand stands here", factored out of `drawTile` and shared with the fall — or
the stand that topples would not be the stand that was standing.
**EVERY TREE GOES OVER ABOUT ITS OWN FOOT.** The obvious implementation —
rotate the tile's art rigidly about a pivot — is plainly wrong and was the
first thing tried: what you see is A SQUARE OF FOREST SPINNING, because a rigid
rotation moves a tree on the left of the tile through a completely different
arc from one on the right and carries the tile's own edge round with it. The
honest transform is a **SHEAR**: a source row keeps its x — so every trunk
stays where it was rooted — and only its HEIGHT is projected, a row `hh` up
landing `hh·sin θ` to the side and `hh·cos θ` above the ground line. That is
each tree pivoting about its own base, all of them together, which is exactly
what a stand being felled looks like. Rows are drawn top-first so the roots
paint last and stay in front of the crown lying past them, and the easing
accelerates (a felled tree hangs on the hinge of uncut wood and then goes)
without spending the first frames of the sheet standing still. The test
measures the distinction directly: mid-swing both feet are still two separate
feet and neither has left its stump, while the crown sweeps out a side of a
tile and comes to rest on the ground.
**It fires where a wood actually LEAVES a tile** — the gather task's
exhaustion branch and `Terraform.clear`, nowhere else — and **BEFORE the
terrain flips**, the same ordering `startCollapse` needs before
`removeToRuin`: a moment later there is no forest there to cut the fall from.
It goes over AWAY from the hand that felled it; with nobody standing there (a
sapper's lane, a tile spent off screen) the tile's own hash decides.
Owner-agnostic — the rival fells timber too. **Fog-gated at the trigger**
(timber nobody can see is drawn for nobody) and **capped** (a sapper clearing a
lane is a scene, not a whiteout). `R.treefalls` is render state and NEVER in a
save, cleared in `R.onNewGame`. And it is a PICTURE: the tile is stumps in
STATE the instant it is spent — passability, the maker's mark and the regrowth
clock are all exactly as they were.
**The trap this cost**: `startTreeFall` guarded itself with `window.G &&` — and
`G` is a script-level `const`, so `window.G` is **undefined** and the guard
silently disabled the whole feature (the same trap `window.Sprites` and
`window.S` set). Reference `G` bare.

**THE TALL WOOD** (`LAND.TREE_BOX` / `TREE_COL` / `TREE_ROW` / `TREE_JIT` /
`TREE_SPILL_N` / `TREE_SPILL_LANE` / `TREE_SPILL_SIDE` / `TREE_ELDER` /
`TREE_STAND_SPAN` / `TREE_CONIFER` / `TREE_STAND` / `TREE_EDGE_*` /
`TREE_SHADE` / `TREE_SHADE_CORE` / `TREE_DROP`,
`R.TREE_TIER` / `forestLayoutAt` / `standKindAt` / `_treeShade` /
`_stampForest` / `treeHue` / `groundNorth`,
`R.occludeByTrees` / `occludeBldByTrees` / `relayWood` / `_treesOver` /
`_layThrough` / `treeTileAt` / `TREE_HIDE`, `Assets.treePiece`,
`UI.treeTap`; tests/tall-wood.mjs — operator, build 249: "The first thing my
daughter said when she played the game was that the trees were the same size
as the people… update the designs of the trees so they look larger and like
actual trees. Don't lose any functionality around sprites for cutting down
trees, populating, etc… There can be zero regression in quality"). A
villager is drawn 28 world px tall; the old catalog's grown tree stood 22 and
its young one 10, so a wood read as a hedge the people stood shoulder to
shoulder with. **A TREE IS AS TALL AS A TREE, AND A TREE IS A CROWN**
(build 250 — the operator, on build 249's tall wood: "You succeeded in making
the trees bigger, but they don't look very good. Specifically the spindly
trunks, they look like weeds or juniper bushes, but not a European Forrest…
the trees you pushed to test feel 50% green and 50% trunk. I think more like
70/30 is better… The denser Forrest looks better, probably because there are
fewer trunks visible. Visible trunks should look like they're coming out of
the ground, not just stickers ontop of the game board"): the drawn catalog is
a European wood of two species, each piece a dense full crown over seven
tenths of its height on a short sturdy trunk that flares into roots, drawn at
one art pixel a world pixel and mirrored at install — the BROADLEAF
(`assets/terrain/trees/dome-{s,l,xl}-*.png`: beech, lime and oak; five young
29-39 x 37-38 px, five grown 37-39 x 45-46, three elders 69-71 x 64-66 — 1.3,
1.6 and 2.3 villagers) and the SPRUCE (`conifer-{s,l}-*.png`: three young
29-33 x 39-42, four grown 37-53 x 45-51; no elder, `Assets.treePiece` serves
the grown one). tall-wood.mjs holds every piece to 1.25 / 1.5 / 1.8 villagers
and to a trunk (its narrowest low row a quarter of its crown or less). Shipped
as drawn: the pieces were drawn ON the world's forest palette, and the tree
mute passes `dome-*` and `conifer-*` over (its family test called a
near-black outline warm, and every trunk came back orange). Each tree wears a
hue by the ground at its foot (`R.treeHue`), the one picture the bake, the
fall, the fire and the occlusion all lay. **THE WOOD GROWS IN STANDS**
(`R.standKindAt`): a slow field over the world (`TREE_STAND_SPAN` 6 tiles,
salt 917) says which kind a tile's trees mostly are, the spruce over
`TREE_CONIFER` (0.3) of it, and `TREE_STAND` (0.82) of a stand's trees take
its kind, so a stand of spruce runs over several tiles before the broadleaf
take over (a per-tile roll made a patchwork). **A TREE STANDS IN ITS OWN
SHADOW** (`R._treeShade`, `TREE_SHADE` 0.32, `TREE_SHADE_CORE` 0.36): every
tree lays a broad ellipse under its crown, thrown a little south-east, and a
darker core as wide as its roots spread, rows of whole pixels hashed off the
tree; `_stampForest` lays a tile row's shadows before the row's trees and a
shadow never reaches north of its own row, so a shadow lies on the ground and
never on a tree (pinned: the wood stamped with and without them differs on no
tree pixel). Under V4 the silhouette drop shade the old pieces threw is off
(`TREE_DROP` false: its hard edge was the sticker); the core's shade mask
keeps the deposit stones'.
**THE TRUNK ON ITS TILE, THE CROWN IN THE AIR**: a tree taller than its tile
rises into the tile NORTH of its foot, the way every three-quarter view draws
a tree, and the trunk always stands on its own forest tile (the tile is what
blocks and what is felled: no rule moves). The wood stands on a WORLD lattice
(a point every `TREE_COL` 21 px along rows `TREE_ROW` 15 apart, every other
row offset half a column, each point wandering `TREE_JIT` 4), a point
belonging to the tile its trunk lands in, so no tile grid shows through and no
stand repeats in step; a tile keeps a share of its points that grows with how
enclosed it is, and a point's own hash picks its tier (`R.TREE_TIER`: elders,
`TREE_ELDER` 0.12 of them, and grown trees in a closed core, grown and young
on the fringe, a young stand one fringe tile in four). WHERE A CROWN MAY GO
(asked of the ground it COVERS, build 250): north, freely over wood or ground
that blocks, `TREE_SPILL_N` (20) px over open ground or a shore,
`TREE_SPILL_LANE` (6) over a lane (open ground with wood on two sides, so the
way through stays in sight); east and west `TREE_SPILL_SIDE` (10) px over
open ground (2 over a lane), none over water; over the tile behind-and-beside
it only a corner, within one cap or the other; never the tile in front of it,
since nothing of a tree is drawn south of its foot. Build 249 asked every tile
on a side the strictest question, so the open ground in front of a wood
capped its front row's sides and the ground beside it capped its side
column's rise: the wood's edges were stripped to one tree in the middle of
each tile, a hedge of equal trunks. A trunk keeps 8 px off water beside,
behind or in front of it; a tree that breaks a rule steps down a tier and is
dropped only when even a young one cannot stand. **THE WOOD'S EDGE IS
RAGGED** (`TREE_EDGE_GAP` 0.2, `TREE_EDGE_BACK` 7, `TREE_EDGE_YOUNG` 0.35): in
the front half of a tile with open ground or water to its south a point may
give way, stand back up to 7 px or come up young, hashed off the point. The
layout culls and caps on `TREE_BOX` alone (s [39, 38], l [39, 46], xl
[71, 66]; the spruce's cs [33, 42], cl and cxl [53, 51]), never on the art,
so a tile lays out the same whether its pieces have landed or not. **NO CHARACTER TILES**: a rare tile is always ringed by
wood and the crowns in front close over its floor, so `forestRareAt` answers
none while the catalog stands; the elder stands in every closed core instead.
**THE WOOD IS BAKED LAST, AND A REPAINT REACHES FURTHER NORTH**: a crown over
the tile behind it lies over that tile's ground and decals, so the wood is the
bake's last layer and the last pass of every repaint (after the coast); a
repaint's ground reset reaches one ring further north where a tall wood stands
within two tiles (`R.groundNorth`), `forestStampsNear` lays the stands south
of the band (their crowns rise into it), and the V4 shade window and the
chunks round an edit reach four tiles (terrain.js `noteEdit`). Cache ==
rebake holds (land.mjs).
**WHAT STANDS BEHIND A TREE IS DRAWN BEHIND IT** (`R.occludeByTrees` after
every unit, `R.occludeBldByTrees` after every building): the wood is in the
terrain cache, which draws before every unit, so a man north of a tree would
be painted over its crown. After each unit, every tree (a snag, a burning
tree) whose FOOT lies south of his and whose picture reaches him is laid back
over him THROUGH HIS OWN PICTURE (`_layThrough`: since build 276 a clip path of
his frame's opaque row runs, `R.runsOf`, cut at the canvas's device pixels with
the shadow at his feet, the trees laid inside it in the stream's order; the old
scratch and `destination-in` is the stand-in for a frame that cannot be read), so his ring, his bar and a tower standing
in front of the tree keep every pixel (a whole-box clip painted the crowns
over the ring; tall-wood's probe sees it). A man mostly hidden (`TREE_HIDE`
0.5 of his frame's opaque pixels, sampled on a 6x9 grid, under an opaque tree
pixel) comes back as the mountain's quiet silhouette with his ring and bar,
and forts in front of him are laid again after the trees. A building wears
the crowns rising in front of it over its own picture. **THE GROUND STAYS
UNDER THE CROWNS** (`R.relayWood`): every layer drawn on the ground after the
cache — the roads and the gate roads, a span's ends, the footings, the ruins,
a relic's land and its foot, a carcass, an ash heap, the fog's remembered
ghosts — asks for the crowns rising over it back (only the trees whose picture
leaves the wood's own tiles). The deposit stones keep the resource-front
rule; the wood leaves it (`occludeByResource` and `workLean`'s `resBehind`
pass the forest over while the catalog stands: a woodcutter keeps his lean
into the stand and the trees in front of him cover him). A picture only:
`R.unitHit`, the paths and every rule are untouched.
**A TAP ON THE CROWN IS A TAP ON THE TREE** (`R.treeTileAt`, the frontmost
tree whose opaque picture is under the point; `UI.treeTap`): a crown rises
over open ground, so a finger on grass may be pointing at a tree. Asked only
where the tapped tile holds no resource of its own — by the gather order
(tap, drag, a work party), the nothing-selected convenience, the cursor's axe
(`Feel.intent`) and the hover note (`Feel.infoAt`), on the lesson's ground
alone. **IT STILL FALLS, BURNS AND GROWS BACK**: `startTreeFall` fells each
tree as its own piece (the layout read before the tile flips); the dry summer
burns each piece in its own art — `assets/fx/burn-{piece}.png` (eight square
frames at 2:1, 2·max(w + 6, h + 10) of the piece, its centre line on the
frame's, its foot on the bottom row) and `char-{piece}.png` ([cold, hot]
square frames at 1:1, as big as the piece's longer side, odd, the snag
bottom-centred on its foot), all forty-seven in `Assets.FX_SETS.wildfire`, made
from the pieces themselves (ART_PLAN); the stumps, the regrowth, a lumber
camp's ground and the gather are the tile's, as ever. **NO CATALOG, NO
CHANGE**: with the catalog empty (a 404, a cached older page) the procedural
wood of **A WOOD IS FOUR TREES** stands and nothing is occluded or relaid.

**FOREST V3: THREE HEIGHTS, TWO BIOMES, GLADES** (`R.FLORA` / `forestBiomeAt` /
`_styleField` / `_wpick` / `_treeBox` / `treePic` / `floorLayoutAt` /
`_floorPic` / `drawLeaves`, `LAND.TREE_MIX` / `TREE_EDGE_PX` / `TREE_CLUMP` /
`TREE_SPILL_MTN` / `TREE_SHORE_L` / `TREE_LEAN_E` / `TREE_FLOOR`,
`Assets.TREE_SIZES` / `BROAD` / `NEEDLE` / `UNDER`, the glades in
`MapGen.generate`; tests/tall-wood.mjs — operator, build 251: "Upgrade
Forest Visuals, Tree Diversity & Environmental Generation… Prioritize
quality over quantity"). **A POINT IS A HEIGHT**: every lattice point of
the wood is a grown tree, a small tree or undergrowth, shared out by
`TREE_MIX` by how closed the wood is round its tile — 70/20/10 in a closed
core, 35/35/30 at an edge, 25/35/40 in the open wood — one class lighter
within `TREE_EDGE_PX` of an open side, so the wood thins to its edge inside
its own tiles (dense, medium, small trees and shrubs, then the grass).
EVERYTHING WITH A BODY STANDS ON WOOD: no tree or shrub is laid on walkable
ground (**BLOCKED GROUND HAS TO ANNOUNCE ITSELF**); the open ground round a
wood keeps its flat decals. A point that will not stand steps down its
ladder (elder, grown, small, undergrowth — a big piece of undergrowth that
will not stand gives way to the biome's first, a bush or the dark fern) and
is dropped only when not even that fits. **THE CATALOG** (`assets/terrain/trees/`, every piece drawn on
the world's forest palette and shipped unmuted, masters in
`assets/masters/trees/`): the broadleaf forms `dome` (xs, s, l, xl), `wide`,
`tall`, `lobed`, `lean` (leans east as drawn, its mirror west, and stands
leaning out over the open side, never in a closed core; WINDOW DRESSING,
weight 0.1 against the dome's 3 — operator, build 253: "they're fine, but
just as random window dressing versus a regular part of the forest") and
`birch`; the
needle trees `conifer` (xs, s, l, xl) and the blue-green `fir`; the small
tree `xs` is 55-70% of a grown one; and the undergrowth (`bush`, `fern`,
`fernd` the evergreen's darker fern, `sapling`, `bloom`, `fallen` (a log or
branches), `shroom`, `rock`, `dead`), each its `-s` tier. **THE SMALL
THINGS ARE DRAWN BIG ENOUGH TO READ** (build 253 — operator: "Increase the
pixel counts for some of the small items like mushrooms and make sure they
look good"): the mushrooms (porcini and parasol clusters), the bluebells,
the saplings (a young beech, 16-18 x 22-23, still under an `xs` tree) and
the two small slate rocks were redrawn native at about 1.5x their old size,
the style image a shipped piece (ART_PLAN, "THE WOOD'S FLORA"). A style is probed only at the
sizes `Assets.TREE_SIZES` gives it. A broadleaf the catalog lacks is served
from the dome, a needle tree from the spruce; an undergrowth piece never
collapses (a missing fern sprouts no tree, it draws nothing). The layout
caps on `LAND.TREE_BOX['style-tier']` (the widest and tallest of the
style's pieces), never on the art. **TWO BIOMES** (`R.FLORA`, one row each —
an autumn, snowy or mountain wood is another row and its art): the stand
field (`standKindAt`) is the biome — temperate (broadleaf, a needle tree in
ten) and EVERGREEN (needle trees 86%, the odd birch, the darker fern, a
floor of needles); within a biome each style's weight rides a slow field of
its own (`_styleField`, `TREE_CLUMP` tiles), so a species grows in clumps.
**NO TWO NEIGHBOURS ALIKE**: a point's piece is a lattice off it (`pv`,
(i + 2j + r) over the pieces, the mirror its own hash) and every caller
draws an item through `R.treePic(t)` (the bake, the occlusion, the fire, the
fall). **THE TRANSITIONS**: within two tiles of a mountain the wood is never
a core, takes more needle trees and is strewn with rock and dead wood, and a
crown reaches only `TREE_SPILL_MTN` into the rock behind it (2 beside it);
a grown tree stands `TREE_SHORE_L` back from the water, a small one 8, the
undergrowth 5. **THE EVERGREEN FLOOR** (`floorLayoutAt`, `_floorPic`):
ragged patches of needles in short strokes, moss, soil and a cone, laid on
an evergreen tile and thinly on the open ground beside it, each kept inside
its own tile ROW and laid before the row's shadows (`_stampForest`: floor,
shadows, wood), never a tile-shaped tint, never a resource's colour; pure in
the ground a tile round it, inside the ±2 reset. **THE UNDERGROWTH** draws no
crown's shadow (a faint core only), burns away with its tile's first flames
(no fire art: `_burnRecs` and `snagTrees` leave it out) and goes down
unseen with a felled stand. **GLADES** (map.js, after the resource floors,
before the gold, on the side stream `::glade`, never the scarce wood, none
for `LEGACY`): a wood of 36 tiles or more opens on one glade (90 or more, up
to two), a ragged patch of 4 to 9 tiles grown cell by cell from a seed three
tiles deep, a forest ring kept round it, with a trail cut through the wood
to open ground — a glade that cannot reach open ground closes over again.
**FALLING LEAVES** (`drawLeaves`, `R.LEAVES`): one temperate tile in five in
sight lets a leaf go now and then — a world pixel or two tumbling a tile's
height — a pure function of the clock and the tile, before the fog, never
under reduced motion, never in the fog or the black, at most fourteen.

**THE GROUND MAY NOT SPEAK THE RESOURCE LANGUAGE** (`R.DECAL_RESERVED`, pinned
by `noGroundSurfaceMakesAFalsePromise`): the map has a colour LANGUAGE and
ground texture does not get to speak it. `gold` is the seam, the resource bar
and the `+gold` float; `fire` is a building burning, which is the only
unprompted alarm in the game; `berry` is forage worth walking to. The meadow
flower drew from `bloom[2]` and `gold[2]` — bright yellows a couple of percent
apart, the second of them literally the gold colour — so the map was scattered
with two-pixel specks that read as dropped loot, and the leaf litter along a
treeline drew from `fire[1]`/`fire[2]` and read as small fires. Petals are
muted ochre and cream now, litter is russet and ochre, and the reed's head is a
dull seed head rather than bright brass. **The check measures the DRAWN PIXELS,
not the source**, so it still catches a colour arrived at some other way, and
it fails on NEAR as well as exact — the two yellows were 20 apart and
indistinguishable. The darkest step of each reserved ramp is exempt from the
near test: a ramp's index 0 is its shadow, and every shadow in this palette is
the same dark earthy brown, so `gold[0]` sits a few units from honest wood.
What the eye reads as gold, fire or berry is the bright end.
**AND THE AUDIT COVERS EVERY GROUND SURFACE, NOT JUST DECALS** — the collisions
found by eye were spread across all three layers. `R.coreScatter`'s `crop` drew
a standing four-pixel SHEAF in `thatch[1]`/`thatch[2]`, as big on screen as the
berry bush beside it, so the eye read a golden OBJECT lying in the orchard and
could not tell whether it was a resource, a harvestable or litter (first muted
to a tussock of dry stems, now RETIRED outright with the forage redesign —
brown stems painted over a closed canopy read as mud, and the fruit itself now
carries the core-richness cue). `orchardTile` bore half its fruit in
`fire[2]` with `fire[3]` highlights — the exact colour of a burning building,
the one unprompted alarm in the game, dotted through every second canopy (now
apples and plums, which say "food" truthfully). `drawStump`'s cut face was
`thatch[2]`/`thatch[3]`, 39 and 20 units from the bright end of gold, so a
felled stand was scattered with pale-gold discs (now pale heartwood). And the
rare flower-meadow tile drew from the whole `bloom` ramp, whose index 2 is a
bright yellow 20 from `gold[2]`.
**A colour that MEANS what it looks like is not a collision**: the gold seam is
allowed to look like gold and a berry bush like a berry, so the check carries a
named exemption for each, and a colour that IS a member of a ramp its surface
may wear is legitimate however near it sits to some OTHER ramp — `gold[2]` is
26 from `fire[2]` because the palette's two accent ramps neighbour each other,
and that is not the ground's fault. 21 findings down to 12, and all 12 remaining
are a resource wearing its own colour.

**And the GROUND takes art the same way** (`tests/art-pipeline.mjs`):
`assets/terrain/{name}.png`, plus `{name}-2.png`, `-3` … for variants —
`{name}` being the terrain's own name in lowercase (grass, forest, water,
hills, fertile, stumps, pebbles, barren, ruin, mountain, trench, moat,
mound, goldore, camp), DERIVED from the `T` enum by `Assets.terrainName`
rather than hand-listed, so a new terrain gets a slot for free. ONE FILE IS
ENOUGH — supply `forest.png` alone and every forest tile wears it;
`Assets.terrainImg(t, i)` wraps, so added variants are picked by the same
tile hash the procedural ones use. Probing CASCADES: only the blanket is
tried for each terrain at startup, `-2` only once the blanket loaded, so a
bare repo pays 15 requests rather than `TERRAIN_MAX` × 15.
**The overrides never touch `Sprites.terrain`** — they live on
`Assets.terrain`, so the procedural tables stay whole, the variant-picking
maths in `drawTile` is unchanged, and deleting a file restores the old look
with no other moving part. `R.blitTile` stamps them scaled to the tile from
whatever they were authored at (32/64/128) with smoothing OFF.
**GRASS, WATER and MOUNTAIN have no sprite to swap** — they are painted
procedurally (`paintGround`/`paintWater`/`drawMountain`) — so `drawTile`
asks for them by name and stands the painter down when art exists.
**Supplied grass carries the WHOLE FLOOR, not just the grass tiles**: every
grass-floored resource is authored on a transparent floor and painted over
`paintGround`, so the override is read THERE too — otherwise each forest
tile keeps a patch of the old green under the new ground. Everything
layered on afterwards (shore foam, trench clods, fog) is untouched.
**The map is a BAKED CACHE**, so art that decodes after the world was built
must ask for `R.rebuildTerrain()` or it will not show until something else
dirties its tile; `Assets.setTerrainArt` does that. **That guard must not
test `window.S`** — `S` is a script-level `var`, so `window.S` is undefined
and the guard is permanently true, the cache is never baked and the whole
map draws as a swallowed render error (the same trap `window.G` /
`window.Sprites` set). Pinned by `theRebuildGuardsOnTheRealMapField`, on
the SOURCE, because a wrong guard there fails silently — the frame loop
catches it and the game keeps running.

**EVERY ICON IS THE ART ITSELF** (same test): the build menu used to paint
its icons ONCE, at boot, straight out of the procedural table — and
building PNGs decode asynchronously LONG after that, so a redesigned
level-1 house kept its old icon for the whole session while the map showed
the new art. Icons now resolve the LIVE drawable through one helper each
(`UI.menuIconSprite` for the build menu — the key at the tier it would
actually be raised at, `Bld.buildSpec`, so the wall button follows the
village's fort tier; `UI.panelIconSprite` for the selection panel — the
raising stage on a work site, the people's art on a camp, otherwise the
building at its level) and repaint on every refresh. Affordable because
**`UI.iconInto` is IDEMPOTENT**: the canvas remembers the drawable it holds
(`ic._cfIcon`) and re-drawing the same one costs nothing, which is what
lets the callers simply ask each frame instead of guessing WHEN art
changed — and guessing is what was broken. The PLACEMENT GHOST needed no
change: it already went through `R.bldSprite`, which is why the ghost was
right while the menu was stale. Neither icon may use `R.bldSprite`
directly — it hands a wall or gate its AUTO-TILED mask, the wrong picture
for a 64px icon. **The build menu's own picture outranks the live one once it has
landed** (build 215, **THE MENU WEARS ITS OWN ART**): `menuIconSprite` asks
`UI.menuArt[UI.menuArtName(key)]` first and falls back to exactly this live
drawable — the rule above holds for every key that has none yet, and the
menu still never paints a stale picture.

**Art lands by FILENAME, never by manifest** (`tests/art-pipeline.mjs`, full
rules in `ART_PLAN.md`): `assets/buildings/{id}-l{level}.png` — all lowercase
(Pages is case-sensitive), tried for every valid slot at startup, swapped in
on decode with no loading gate (procedural renders from frame one). A hit
lands in BOTH tribes' tables; a 404 keeps the procedural drawable. The old
`assets/manifest.js` atlas pipeline is GONE — `Assets._slot`'s key grammar
survives only for the procedural misc/ui tables. **ONE anchoring rule**
(`R.artRect`, routed via the `_cfArt` marker through `blitBld`):
bottom-center on the footprint, scaled to footprint width, aspect preserved,
tall art overhangs UP — per-building tuning lives in the optional sidecar
(`{id}-l{level}.json`: offsetX/offsetY as footprint fractions, scale), never
in code. `darkOf`/`ruinOf` must copy `_cfArt` onto their variants or a
burning PNG building snaps back to a square. Excluded on purpose: wall/gate
(16-mask atlases), wonder (per-monument, rolled per run), raidercamp (its
look belongs to its people). A dock PNG overrides ALL four shore
orientations; a bonded mural tower keeps its procedural self (it must match
the curtain). `CFG.ART_V` is the CDN cache-buster — bump it when a PNG is
re-uploaded under the same name. The `?dev=1` drag-and-drop preview
(js/dev.js) injects through `Assets.setBuildingArt` — the SAME path startup
takes, which is the whole point: the preview is what ships. Without the
flag dev.js does nothing at all — no listeners, no DOM, no state.

**THE FOG FEATHER OWES NOTHING TO ctx.filter** (`R.redrawFog` /
`R._boxBlurPremul`, pinned in tests/boot.mjs — from a phone screenshot set
read at first as "weird coastal water": hard tile-stepped pale rectangles
across every bay). The pale patches were not a water painter at all — they
were the LIT water inside the town's own vision standing against the
fog-dimmed memory beyond it, and the boundary between them shipped RAW on
the reporting iPhone because the reveal-edge feather was a
`ctx.filter = 'blur(…)'`, which iOS Safari builds in the field ignore — a
feather that silently no-ops ships blocky to exactly the players who can't
debug it. The blur is hand-rolled now: a separable premultiplied box blur
(premultiplied, or the black of fully-transparent pixels bleeds into the lit
edge), run at 1px/TILE resolution — 4k pixels, not the 68k of the upscaled
intermediate (measured 8.5ms there vs ~2ms total here) — with both rounds
inside ONE getImageData/putImageData round-trip, then carried to screen by
the two bilinear upscales that were already there. The boot pin deletes the
filter API from the page outright and measures the reveal edge is still a
many-step gradient. Diagnosis note for the next "weird water" report: put
the screenshot through a pale-pixel mask first — vision footprints hug the
coast around the player's own works and stop at tile-stepped lines, which
is the fog's geometry, not the shore layer's.
**THE LIT GROUND IS CUT IN SOFT DISCS** (build 266 — operator, at night: "the fade of the light and dark shadow regions looks squared and pixelated; it should be a smooth fade"): the blurred base is carried up to `R.FOG_SC` (8) px a tile, and the ground in sight is cut out there — a tile with sight all round cleared whole, one on the edge of sight by a soft disc (`R.FOG_CUT`, clear to 0.6 tile, gone at 2.1, `R._fogDisc`) — so the lit area's outline is round and smooth, never the vision's tile staircase. What follows is the build-100 rule it refines.
**AND THE FEATHER RUNS OUTWARD ONLY** (`andWhereSomeoneStandsTheGroundIsClear`,
same test — operator report, day 100: "the area where troops or villagers
are is not as bright… still a bit foggy"). The blur (radius 3, three rounds,
at 1px/tile) is SYMMETRIC, so it pulled the fog into every lit pocket as far
as it pushed light out — and a unit sees `UNIT_VISION` (3) tiles, a pocket
the blur swallows whole: a lone soldier's own tile measured alpha 81 against
the remembered fog's 115, a six-tile clearing's centre 27. `redrawFog` now
clears every VISIBLE tile after the blur: ground in sight is never fogged,
and the soft edge lies entirely in the fog beyond it (those tiles were
already lightened by averaging in the clear ones), with the bilinear
upscales ramping the last step across a tile.

**THE BEGIN PRESS ANSWERS IN THE FRAME IT HAPPENS IN** (`tests/land.mjs`
section 13, from a report that picking difficulty/size/map type and tapping
Begin "stutters and doesn't start right away"). Founding a run is most of a
second of solid main-thread painting on a big map, and every bit of it ran
INSIDE the click handler — a handler that never returns paints nothing, so
the plaque never lit, the screen never changed, and the app read as hung.
Four rules, measured on an xlarge islands map (the worst case: 3,140 water
tiles).
**A WORLD BEING ASSEMBLED IS NOT A WORLD BEING LOOKED AT** (`R.holdTerrain`,
called at the top of `G.newGame` and — only after the file is known good —
`G.loadJSON`): both lay a hall, plant camps and paint camp ground BEFORE
they call `R.onNewGame`, and every one of those went through `Bld.place` →
`updateTile` → `drawTileAt` into the PREVIOUS run's cache (the title demo's,
on a fresh start). Wrong map, wrong data, thrown away by the full bake
seconds later — and each such repaint re-traces the coast and re-bakes the
shore layer, so it cost ~370ms of a ~1.0s newGame, not a tile's worth. Every
incremental painter already early-returns without a cache, so dropping it is
the whole mechanism.
**THE BAKE IS A LIST OF STEPS, AND THE LIST IS THE ONLY COPY OF THE ORDER**
(`R._bakeSteps` / `rebuildTerrain` / `tickBake` / `ensureTerrain`):
`rebuildTerrain` runs every step back to back — the whole-map bake exactly as
before, which is what every test and every other caller still gets —
and `tickBake(ms)` runs the same steps a few at a time under a budget. A
sliced bake and a full bake are byte-identical BY CONSTRUCTION rather than by
care, because there is no second ordering to keep in sync. Ground, water,
rock and decal passes are banded `BAKE_ROWS` (2) tile rows at a time, each
pass whole-map before the next (decals overhang their tile, so banding the
two passes TOGETHER would be the merge the bake has always forbidden); the
costly one-offs get a step each — the canvas, `hillHeight`, the two dirty
masks, `waterRegions`, `waterBodyPath`, the shore layer, and `buildMtnLayer`
(lazy everywhere else, but a guaranteed ~180ms on a fresh world, and it was
landing inside the first draw behind the draft).
**AND THE WAIT IS SPENT ON A SCREEN THE PLAYER IS READING** (`R.deferBake`,
set by ONE caller — `Screens.foundRun`): the bake is only marked DUE there,
and paid behind the DRAFT screen, which is several seconds of cards. Every
other path — loads, tests, the title demo — bakes synchronously in
`onNewGame` as before. `R.draw` forces `ensureTerrain` when
`Screens.current === 'playing'`, so entering a game can never show a
half-painted world however the player got there. `Screens.startNewGame` does
the one cheap thing a handler can — say what it is doing (`.abtn.busy`, a
CSS-only pulse; "🏕 Founding the valley…") — and hands the work to the frame
after the next PAINT, which takes two rAFs, since the first fires before the
browser paints. `_founding` swallows a second press.
**A WORLD NOBODY IS PLAYING IS DRAWN AT A GLANCE RATE** (`G.SHELL_DRAW_MS`
130): every shell screen sits over the world and shows it only through a
heavy gradient, and drawing a big map costs real milliseconds a frame —
measured at 751ms across the ~2s the draft was up, MORE than the whole bake
it was competing with. Behind a shell screen the world repaints a few times
a second, and while a bake is actually in flight it is not drawn at all
(there is nothing to see through the gradient but a half-painted map). The
playing screen is untouched.
Measured end to end: the click handler returns in **0.2ms** with the plaque
lit, against a 1,455ms frozen frame before; total main-thread work from press
to a finished world fell from ~1.9s to ~0.9s, and the worst single hitch from
1,455ms to ~200ms (the shore layer and the mountain strips, the two steps
that belong to whole regions rather than rows).

**A QUESTION ASKED PER TILE MAY NOT SCAN THE TOWN** (`tests/frame-hotpath.mjs`,
audit PRF-02/03/V01 — a day-191 save: day ticks of 61ms mean / 102ms peak,
260 / 452 at 4x throttle, and a world pass over the 1.5ms gate in 11 runs
of 12). `Bld.at(x, y)` was a linear `find` over `S.buildings`, asked
hundreds of times per call by the rival's floods, the wall auto-tiling,
the gate facing and the tower bond. It is a PER-TILE INDEX now, rebuilt
when `_blockGen`, the list's identity or its length moves (tests push and
filter-replace the list directly), and every answer is re-checked against
the building it names, falling back to the scan on a mismatch — so it is
the linear definition, first-in-list included, on every tile (pinned).
Moving a building in place still needs `Bld._block = null`, the
convention every test already follows. And the building loop in `R.draw`
culls to the camera BEFORE the sort (`R.viewTiles`), with a band measured
in FOOTPRINTS — sidecar art scales to 2x and shifts down a footprint
(the camps), roofs and smoke rise above, a drawbridge lies a tile beyond
— because fog was its only gate and 28 of 47 blits on that save landed
off screen. An off-screen drawbridge is SETTLED, not caught mid-swing on
return. Measured after: ticks 8ms / 18ms (36 / 90 at 4x) with identical
buildings, units and rival stockpiles; world pass ~0.5ms median at play
zoom; 98 frozen-time frames byte-identical with the cull on and off. A
tower-bond memo was measured and LEFT OUT — with O(1) lookups it no
longer moved the frame beyond noise, and a cache keyed on fort tier is
one more thing to go stale.

**A SIEGE FRAME PAYS ONLY FOR WHAT MOVED** (`tests/frame-hotpath.mjs`'s
last section — the day-99 report: "glitching, frame rate issues while I'm
attacking the enemy city"). Profiled on the save, two costs landed in the
very frames the player was watching. **The rival's moat came into view a
tile at a time**: it was dug in the fog, so the player's memory
(`seenTerrain`) still held grass, and as the army moved round the walls
each moat tile `updateVisibility` synced counted as WATER MOVING — and
every one rebuilt the SHORE LAYER for every lake on the board (~45ms of
band geometry, ~100ms more when the next blit made the canvas rasterise
it: 150-300ms a tile). `waterDirty` now records the tile rect the change
can reach (the changed cells with their rings, every touched region with
its ring) on `R._shoreDirty`, and `blitShore` hands it to
`buildShoreLayer(rect)`, which redraws only the loops whose bands reach the
rect, into a SCRATCH canvas the size of the rect at an integer translate,
and copies that in — unless the rect is over 40% of the board (a dig into
a great lake touches the whole lake), where the scratch and the copy are
pure overhead (measured ~25ms DEARER, the reason `aSpadefulDoesNotFreezeTheFrame`
went red on the first cut) and the plain full build runs. Never a clip on the layer itself: a rect clip
intersected with the side masks and the water outline moved the
rasteriser onto another coverage path, and so does any change of target
size — the same fills land up to ONE alpha step apart on a few hundred
translucent band pixels (a full-size scratch is exact but pays for
whole-map clip masks, which ate the saving). The contract pins the bar
honestly: nothing outside the rect changes, and inside it every pixel is
within a step of a full build, premultiplied. Every per-point roll in the
build is seeded from the point's own position, never from a stream shared
across loops, which is what lets a subset of the loops paint the same
picture — keep it that way. Any reset that drops `_waterMask` marks the
layer `'full'`, so a stale rect can never be spent on a purged canvas.
Caveat, pre-existing and unchanged: a flip ANYWHERE changes the one
combined water-outline clip path, and that alone moves rounding in far-off
translucent pixels by one step; the old full rebuild drew those fresh, the
partial one keeps the old step (the terrain cache already did — 8-28 bytes
of drift there in the baseline). **And every razed building repainted its
9x9 verge** of wild grass in the frame it fell (`tameDirty`, 35-67ms — in
a siege, every few seconds): a FALLEN building's verge now goes down the
sliced repaint queue (`tameDirty(b, true)` from `removeToRuin`); a RISING
one still paints at once, since that is the moment the player is looking.
Measured on the save: the update half of a raze frame 40-60ms → 7-13ms,
and the shore part of a moat reveal 45-100ms → 30-40ms.

**The frame must never pay for bookkeeping** (the stutter post-mortem, a real
multi-save report): four measured taxes, each invisible in review and each a
rule now. **No dead serialization** — `G.autosave` stringified the ENTIRE
state every 10 real seconds into a field nothing ever read; it is gone, and
the crash net is `Backend.autosaveNow` alone. **An autosave cadence paces the
WORK, not the cloud's mood** — `_lastAutosaveDay` used to be stamped only on
cloud success, so a player with no slot bound re-ran the full-state stringify
every single day tick forever; it stamps right after the local snapshot now,
and a failed cloud push just waits for the next cadence. **A pre-serialized
save rides through as the string it already is** — `saveSlot` splices a string
state into the POST body verbatim (`_rest` passes string bodies through,
parsing them only for the test mock), instead of parse→re-stringify doubling
the cost; the manual Save screen's object path is untouched. **The fog ghosts
are viewport-clipped** — `S.map.seenB` spans the whole explored map and only
grows, and the ghost loop was issuing hundreds of off-screen blits (mask
lookups, smoothing flips) every frame; it now skips anything outside the
visible tile band (3-tile margin: the wonder anchored just off the top-left
edge). And **the peoples' sprite rigs are warmed at load** (`G.warmTribes`,
called from newGame and loadJSON): `Sprites.barbFor` stays lazy by design,
but the resident tribes (every camp's, plus the Sea Folk, who arrive by
longboat whatever the camps rolled) are built while the world is being set
up, not as a one-frame hitch at first sighting. The plot() seal-clamp storm —
the biggest of the five — is documented at **The ring must never seal the
town in** above.

**MODULE-LEVEL CLOCKS ARE THE THIRD WALL-CLOCK DEPENDENCY** (the
raider-camps flake, fixed after several passes of hiding): `Combat.scanT`
(the 0.4s acquire cadence) and `Units.herdClock` (the herds' shared breath)
live on their modules, not in `S`, so `G.newGame` never resets them — the
title's demo world advances them on real rAF time before a test's evaluate
runs, and every fixed-step sim then runs its scans and its grazing on a
machine-timing-dependent phase. The suite's seeded `Math.random` stream was
measured drifting from check #9 onward (identical worlds, different draw
counts) while `S.rngState` stayed in lockstep. The test re-zeroes both clocks
beside its re-seed; any future suite that drives `Units.update`/`Combat.update`
directly wants the same three lines (seed, `scanT`, `herdClock`).

**A DRAW THAT ROLLS DICE PER CALL IS THE FOURTH** (`tests/land.mjs` §19b
`aFrozenFrameIsAStillFrame`, build 165's CI run 218): freezing
`performance.now` across a pair of `R.draw(0)` calls only stills what moves
on the clock. A wandering ambient critter re-rolled its heading with
`Math.random` on EVERY draw while its turn window was open, so the second
draw of a pair could face it the other way: nine "foam" pixels on dry grass,
once, alone, on build 164's code as on 165's. It re-rolls once per window
now (`a.turned`), and §19b plants one in its window, answers `Math.random`
0.1 then 0.9, and holds the frame to zero bytes moved. Decor may draw on the
clock or a hash; a draw-time roll belongs on a transition, never on a call.
**A STEP TAKEN PER CALL IS THE SAME FAULT** (build 180's branch sweep:
resource-front read 14-288 pixels moved over a forager, in the crowd and
alone): the ambient butterflies and flocks added their bob to their
position once a DRAW, not times dt, so two draws at one moment moved them
(and at 120 Hz they bobbed twice as fast as at 60), and the butterfly
re-rolled its heading on every draw of its turn window. The bob is a speed
times dt now (the old step at 60 Hz, so the flight looks the same) and the
heading turns once a window; §19b plants a butterfly and a flock beside the
fox. Anything the draw moves moves by dt.

**A contract sweep must key on EXIT CODES, never on grepping the output**
(learned the hard way): every `tests/*.mjs` exits non-zero on failure, but the
suites do not share a failure vocabulary — `tap-audit.mjs` ends with
`1 FAILURE(S) — …`, which a `grep -E "FAILURES|FAIL\b"` filter matches
NEITHER of (`FAILURES` needs the S, and `FAIL\b` fails on the `U` of FAILURE).
A sweep written that way reported 39/39 green while tap-audit had been red for
four commits. Use `if node "$f" >/dev/null 2>&1; then pass; else fail; fi`.

**THE OLD OPT-IN LESSON IS RETIRED** (build 208 — operator: "remove the old
opt-in tutorial… The Journey now teaches new players, and the only way into
the old tutorial is the checkbox on the origin screen"): `js/tutorial.js`,
its overlay (`#tutDim`, `#tutUI`), the origin screen's checkbox
(`#btnTutToggle`, `neo-tutorial-ask`), the Settings switch, its toast hold
and its suite are gone; the journey (**THE PROLOGUE**) teaches a new device
and every later game plays untaught. What it shared lives on:
**GAMES FOUNDED** (`Screens.gamesFounded` / `noteGameFounded`, `neo-games`):
the device counts the random worlds it founds (stepped in `draftTap`, never a
Replay or a journey world), seeded at its first read from any trace of
earlier play (the finished-run ledger, a bound slot, a crash snapshot, the
draft help dismissed) — the journey's veteran rule reads it (tests/prologue.mjs
§8: `aFreshDeviceHasFoundedNothingAndIsSent`,
`aDeviceWithAnyTraceOfEarlierPlayIsAVeteran`, `aReplayFoundsNoNewGame`). **THE MEMORY HAS
A FALLBACK** (`Screens.lsGet` / `lsSet` / `lsDel` / `_mem`): a storage that
THROWS (iOS "Block All Cookies", a partitioned iframe) keeps those keys, and
the Calm modal's `neo-victory-seen`, in a per-session map, so the promise
holds for the session and nothing is permanent (calm-peace §8). **A PINNED
WORLD** (`?seed=…&size=…`) founds exactly that world, once
(tests/variants.mjs §4); nothing forces Valley·Classic any more. **A RINGED
BUILD CARD IS BROUGHT INTO VIEW UNTIL IT IS SEEN, THEN NEVER AGAIN**
(`UI.cardIntoView`, asked by `Prologue._cardInView`; tests/prologue.mjs
`aRingedCardIsBroughtIntoViewEvenWhenItsFirstScrollIsUndone` — build 182): a
one-shot scroll landed, on a busy phone, on a menu still being laid out, or
one the beat's own unlock then rebuilt back to its start, and the ring stood
past the screen's edge for good. It centres the card when first ringed and,
a beat apart (`CARD_RETRY_MS` 900, a smooth scroll left to land), asks again
while the card is not whole inside the menu and the screen, `CARD_TRIES` (3)
at most; once the card has been seen whole the player's own scrolling is
never fought. The caller re-arms it by clearing its state when its ring
leaves the menu.

**TWO ROADS TO VICTORY** (tests/calm-peace.mjs §8, `Screens.showVictoryPaths`):
nobody had ever won by the Wonder — 0 in every Calm game logged — and the
old lesson's one line about it arrived fifteen steps in, on a run that opted
in. So the FIRST Calm game opens on a short modal: the rival's red hall on
one side, THIS run's own monument on the other (the same drawables the build
menu paints — `Sprites.buildingA.tc`, `Sprites.building.wonder[0]`), the
price and the 45 days under it, and where the button is. Once per device
(`neo-victory-seen`, stamped when SHOWN, so a pause or a reload never
re-deals it), only where the mode offers the Wonder (`UI.wonderOffered` —
the build menu's own gate, so Moderate never sees it), dismissed by its
button, the backdrop or Escape, removed by leaving the game
(`Screens.show` → `hideVictoryPaths`). z25: over the placement chrome (20),
under the shell (30). **It is DUE in
`draftTap` but SHOWN by `_enterNow`** (`_victoryPathsPending`): on a cold
cache `enterGame` parks behind the art plaque for seconds, and a modal
appended under the shell then was stamped seen, its Escape live, and
invisible. **And it slows the world while it has the floor**
(`Screens._modalUp`, a flag `G.frame` reads — never a DOM query per frame —
at `Screens.MODAL_SLOW`, 0.2): two paragraphs on day one must not hand the
rival a day and a half. **What would talk over it waits**
(`Screens.modalUp`: the rival's intel, below) — two things to read at once
is the failure this exists to prevent. Half the monuments carry their own
article ("The Sun Obelisk"), so the headline is "Raise " + the name, never
"Raise the The …". The price wraps between its icon-number pairs (nowrap
overflowed a 430px phone's two columns) and the roads stack below 600px.
`victoryPathsDue` asks bare `UI`,
never `window.UI` — the guard read `window.UI &&` for one commit and
silently answered "no modal" forever (the window.G trap; the contract's
Calm check caught it). **And the Wonder's build card is dressed as the
goal** (`UI.buildMenu` / `refreshMenu` / `wonderSavedLine`): last in the row
and greyed to 45% for the whole run, it was the one card nobody scrolled
to. It wears a gold rim and a "★ Victory" ribbon, is never ghosted below
0.85 (saving for it is the state it lives in), and under the price says how
far the town has SAVED — the SCARCEST pile's share of its price, floored,
"Ready to raise" once every pile is there — and once ground is broken the
goods are SPENT, so it reports the works ("Rising — N days", then "Raised")
rather than dropping to "0% saved" the moment the player paid. Its
position stays last: it is the end of the game. **The price itself is untouched here** — whether
15,000 of each is reachable in a Calm run is Phase 4's question, argued
with numbers there.

**THE RIVAL'S INTEL WAITS TO BE READ** (`Cards.announceRival`, tests/calm-peace.mjs §9, PX-10c):
the two lines wait for their own world until `Screens.current === 'playing'`
and `!Screens.modalUp()` (polled every 250 ms), and past
`Cards.INTEL_WAIT_MS` (60 s from the founding) or under another world they
are DROPPED, never posted late. No RNG is drawn, and a Continue never calls
it.

**THE BALANCE PASS** (`tests/moderate-dials.mjs`, `tests/calm-peace.mjs` §6,
the retention pass — 191 real games: Moderate won 6.5%, Calm 45.5%,
Highlands 0 of 39, the Wonder never). The instrument was a scripted-player
harness (`scratchpad/balance-sim.mjs` in the session, not shipped): a
fixed-step sim with a bot at three skills — `none` (touches nothing),
`econ` (hands, roofs, stations, no army), `basic` (econ + a barracks from
day 8, defenders on Defend, a tower) and `good` (basic + upgrades, up to 14
spears, marches on the rival hall at 10, lays the Wonder the day it can) —
8–16 seeds per style, 200 days on medium, 400 on Calm. What it measured on
Moderate BEFORE: the `none` town lost its hall by day ~61 in 83% of games,
`econ` 75% (fell median day 61), `basic` 50–70% (median 102–117), `good`
won 1 of 8. The first rival raid lands day 42–63 with a party of ~5 whatever
the player does; before it arrives the harassment sorties (from day 34,
every 8 days) had cut the workforce from 11 hands to 3; the Horselord and
Warlord personas (raidCd 8–10) then ground a five-spear town down by day
~120, while the Mason and Mariner rivals NEVER fielded a soldier. **Four
dials answer the first half** (`CFG.MODES.moderate`): `aiEarly` 0.9 → 0.75,
`aiRaidCdMult` 1.35 (a new mode multiplier on the persona's `raidCd`, read
at the raid launch), `aiHarass` 12 with `aiHarassLead` 0 (the sorties start
at the raid floor, not 16 days before it), `waveFirst` 40 → 52 (off the
first raid's window), and `aiVulnDay` 25 — the earliest a scouted THIN town
may be hit; Hard keeps 12. **The silent rival was a famine** (`AI.autoConvert`
/ `AI.workTheLand`): a survey of 30 seeds found 14 rivals at ZERO food for
20+ of their first 100 days with 250–360 gold banked — the market's `keep`
floor (250 on the paying resource) refused to buy a loaf against a purse of
270, and `WORK_SPARE` (2 hands kept home) sent nobody out from a town of
two or three, so no ground was ever worked and no farm could rise. In
FAMINE (the need is food, the larder under 0.4 × `FOOD_URGENT`) gold keeps a
purse of 30 and the lot floor drops to 25; a town of three keeps ONE hand
home and a starving one none. Owner-side only — the player's economy is
untouched. **THE COLUMN AT PEACE** (`Combat.aiRaidSeek`, the hunt launch in
`AI.daily`): on Calm the reconnaissance-in-force column launched at day 102
with no war to hunt for, reached the player's fields, and its sapper/villager
picks — hand-rolled `o.owner === 'P'` checks, the exact fault the militia
leak already taught — stabbed the first hand it met; the damage net declared
the truce broken and the chief PUSHed a town that had never lifted a spear
(2 of 12 Calm sims, the hall razed by day 150–176). The hunt never launches
at peace, and a column of the rival's with nothing hostile to seek walks
home; the picks ask `hostileUnits`. **The Wonder is priced for a real
economy**: 6,000 food / 6,000 wood / 4,000 stone / 1,500 gold (stone, the
finite one, the smallest bill) — the `good` bot ended day 370 with 4–9k
wood, 1.5–3.9k stone and 0–10k food against the old 15k × 3, while the
rival finished its own at ~376 in 7 of 12 Calm games; `aiCostFrac` 0.12 →
0.30 keeps the rival's absolute bill (1,800 wood) and so its clock. **And
Highlands was NOT a generation fault the sims could find**: over 20 seeds
per landform its seats have the MOST reachable forest, stone and food, both
halls always sit in the main walkable body, a land route between them
always exists, and the basic bot lost 75% there against 73% on Valley. What
Highlands does to a HUMAN is put a massif at the door — 14 mountain tiles
within ten of the seat on average, up to 40, the extruded art covering the
town north of every ridge. Keeping massifs 8 tiles clear of both halls was
tried and **WITHDRAWN**: it tipped `worked-ground.mjs`'s
`everySeatCanWorkEveryResource`, one board of six coming up a resource short
IN-SUITE (standalone all six pass, so the interaction runs through earlier
sections' state, not the clamp alone). An unmeasured hypothesis that breaks a
guarantee the game depends on — a seat that cannot work a resource can never
raise that station — is not a trade worth making, and tuning the radius until
the check went quiet would have hidden an interaction nobody had explained.
The measurement survives as a check; Highlands is a question for the
dashboard's landform split.

**AND THE SECOND PASS WENT LOOKING FOR LEAKS INSTEAD OF DIALS** (same test,
§7–8), on the premise that a scripted bot's win rate is a blunt instrument
and what it cannot see is what is worth finding. Five, every one a rule
answering "is that other tribe my enemy" BY HAND instead of asking
`Combat.hostile` — the fault the militia leak named, which keeps coming back
in new clothes:
- **The gathering tax was charged to the rival.** `gather` is the PLAYER's
  dial (the whole of Hard's "slower gathering" identity) and `aiOutput` the
  rival's, the pair production has always branched on — but all three
  hand-gathering income paths and both panel readouts multiplied by `gather`
  whoever was swinging the axe, so on Hard the rival paid the player's 10%
  tax on every log, stone and fish it cut by hand. That is not small: hand
  gathering is the only way the chief makes the worked ground its stations
  must stand on. `Units.gatherMode(u)` is the one helper they all ask now,
  with `aiGather` declared beside `aiOutput`.
- **Chaos burned buildings during a truce.** `chaosSeek`'s unit tiers asked
  the funnel; its building tiers flipped `u.owner === 'P' ? 'A' : 'P'` by
  hand. Arming a DOCTRINE — not an order — had a Calm party walk over and set
  about a rival farm, and `orderAttackBuilding` then declared the truce broken
  BY THE PLAYER. The same flip could never name `'R'`, so "attack anything in
  reach" could not see a barbarian camp standing in the middle of it. It can
  now, and the contract measures both halves in one reading.
- **The rival's townsfolk fled a visitor.** The idle-villager scurry in
  units.js carried the exact shape its own documented sibling
  (`workTheLand`'s gather-flee) had already been gated for.
- **A peaceful archer rebuilt the rival's economy.** `AI.seenGuns` had no
  peace gate, so a Calm player's ranged unit standing in their own country
  swung the chief's build utilities to a counter-battery and marched engines
  into firing position during the truce.
- **And stalled its hiring.** The forage valve's kill-zone read counted a
  peaceful player soldier near the hall as guns, so an unscreened chief banked
  its purse and stopped hiring villagers — stalling the very wonder race the
  sibling threat read is gated to protect.

**A MINE THE RIVAL HELD COULD BE WALKED ONTO AND TAKEN** (`Bld.crewOn`,
pinned in tests/gold-mine.mjs): the gold contract says ownership flips only
when the holder has nobody left on it, and that "the rival plays by every one
of these rules". It did not. `mineHands` counts `work` TASKS and the rival
holds none BY DESIGN — its stations are manned by the demand-driven deal in
`dailyProduction`, and cards.js stamps a work task only `if (side === 'P')` —
so the count answered ZERO for every rival station, always. A player could
take a manned rival Lv3 shaft at its full level while the rival had to clear
the player's hands off first. `Bld.crewOn` asks each tribe in its own terms
(real stationed crew for the player, and for the rival a VILLAGER STANDING
AT THE WORKS (within 1.5 tiles) — never the abstract daily deal on
`Bld._aiCrew`, which kept a mine locked after its miners were chased off),
and both `canClaimSeam` and `claimSeam` ask it. The contract had only ever
tested the direction that worked, which is why this survived so long.

**Three further asymmetries were found, verified and DELIBERATELY LEFT**, so
the next audit does not re-raise them: the level-3 Watchtower's signal-fire
aura and the lodge's armed-villager bonus are player-only (both are player
building perks, and the rival has its own compensations — no population cap,
the free repair trickle, the inner market), and predators keep `minDistTC`
clear of the player's hall but not the rival's. Each of those would make the
game HARDER, which is the opposite of what this pass is for; they are a
design call, not a bug fix. The rival's free 5%/day repair is likewise
deliberate and now says so in its own comment: the player can ORDER a repair
at ten times the rate and a chief cannot be told to — the same reasoning that
makes `Combat.bestFoe` the rival's scorer alone.

**THE GAME'S VOICE** (`tests/audio.mjs`, all of `js/audio.js`): sound
effects and music. It began as **not one byte of audio** — every sound
synthesised — and that rule is RETIRED by the operator's ruling of
2026-10-29 (a recorded theme, battle music and fourteen effects, see **THE
RECORDINGS** below). What survives of it: **nothing on the boot path** —
not a byte of audio is fetched before a gesture unlocks the speaker, the
battle not until a real game is under way — and **a recording that will not
play stands down to the synthesised voice it replaced** (the generated bed
for the theme, the old synth kinds for the work and the blows). The contract
checks the REPO for exactly the named files and their budgets.
**TWO SWITCHES, ALL THE WAY DOWN**: separate gain buses, separate keys
(`neo-sfx`, `neo-music`; absent means ON), separate rows in Settings. Plenty
of people play with effects on and music off, and nobody should have to lose
the axe to lose the flute — so the contract's cross-checks are the ones that
matter, in both directions. The keys go through `Sound.lsGet/lsSet`, which
falls back to a per-session map when localStorage THROWS (the iOS "Block All
Cookies" failure `Screens.lsGet` already had to learn), or the toggle is a
button that does nothing, forever.
**ONE DOOR** (`Sound.play(kind)`): that is what makes the mute switch, the
per-kind throttle and the voice cap impossible to forget at a call site. The
throttle is the lesson `R.workFloat` already paid for — twenty villagers
chopping is twenty axe-falls a second, which is not atmosphere — so every
kind declares a minimum gap in REAL time and at most `MAX_VOICES` may sound
at once. The work sounds RIDE `R.workFloat` itself rather than the gather
step, so what you hear is exactly what you see float, already throttled to
one glance per hand per ~20s. **PLAYER ONLY**: a chop from across the fog
would tell the player something the fog exists to hide.
**THE MUSIC IS GENERATED, NOT LOOPED** — "loopable" with no recording to
loop. A scheduler writes the next bars AHEAD of the audio clock (a frame that
takes 200ms cannot make it stutter, because the notes were already in the
clock), over a drifting detuned drone, on a minor pentatonic with no
semitone in it, so a random walk cannot play a wrong note. Three notes then
a rest; the filter breathes over about ninety seconds.
**LEVELS ARE MEASURED, NOT GUESSED**: `scratchpad/render-audio.mjs` renders
this same module through an OfflineAudioContext and reports peak and RMS. The
first cut peaked at **0.077 (-22dBFS)** — a game nobody can hear — and the
fix is a master `DynamicsCompressor` that lets the buses run loud without
hard-clipping when ten voices overlap. It now sits at -5.7dBFS peak, no
clipped samples, the bed at about -20dBFS under the effects.
**AND THAT RENDER CAUGHT A REAL BUG THE PAGE HID**: the bed came out
DIGITALLY SILENT while the effects were fine, because **`ctx.resume()` is
asynchronous** — `unlock()` called it and asked `ctx.state` in the next
statement, read 'suspended' still, and `startMusic` bailed. On the first
gesture. Every time. Which is the only gesture most players make before
deciding the game has no music. `unlock` waits for the promise now, with a
`statechange` listener as the belt to that brace, and `setMusic` routes
through it so the two cannot drift. Pinned by
`oneGestureIsEnoughToStartTheMusic`, which SUSPENDS the context by hand
first — a file:// page is not always held by autoplay policy, and a check
that never reaches the race would pass on the broken code too (verified: red
on the old shape, green on the fix).
**Nothing here reaches a save** — context, buses, scheduler and throttle
clocks are all module state (the `R.collapses` rule), and
`Sound.onWorldChange()` clears the clocks from `newGame`/`loadJSON`.
`UI.cue` keeps the HAPTIC half (a different sense, a different switch on a
phone) and hands the sound to this module.

**THE RECORDINGS** (`assets/music`, `assets/sfx`, `js/audio.js` from
`_url` down, tests/audio.mjs §12-13 — operator, 2026-10-29). Three parts.
**THE THEME** is a media element (`Sound._theme`) routed through the music
bus — 160s decoded would be ~60MB, an element streams, and iOS ignores an
element's own volume so the dial must be Web Audio's. It is STARTED INSIDE
THE GESTURE (`unlock`, before `resume()` answers — iOS plays an element only
from a tap's own handler; once played from a tap it may be paused and played
from a timer), loops as the file does, pauses while the battle has the floor
and resumes where it left off. **THE BATTLE** is a decoded buffer, fetched
once a real game is live: the operator's brief is that it answers the
PLAYER's attack, never a defence — `Sound.warRead()` reads the player's own
army (soldiers and a raised levy): a FIGHT is an engagement with anything
hostile but the wilds away from home (beyond max(10, 2× the player's ring))
or at the rival's door; the rival's hall counts only once explored (the
music must not find it for the player). **THE MARCH IS TIMED, NOT RINGED**:
an army walks ~2.2 tiles a second, so the operator's 1.5-2× band is one
second of marching — the intro begins once the leading marcher is within
`introEta` (10s) of the beat ring (never past `introR`, 4 rings) and STARTS
PARTWAY IN so its first big hit lands on arrival; inside `beatR` (1.5 rings)
or in a fight the beat comes now (a crossfade from a running intro). Only
the beat loops: `_bakeLoop` cuts three phrases from the first hit and blends
the loop's last 0.25s into the bars just before that hit (the file's tempo
drifts — a grid cut would stutter). `hold` (8s) of quiet ends it, the beat
fades and the theme comes back; a game that ENDS mid-battle ends it and
holds the theme until the next world (`_themeHeld`, cleared by
`onWorldChange`). **THE EFFECTS ARE HEARD BY WHAT THE CAMERA SEES**
(`Sound.place` / `at` / `ui`, the din and the hooves in `_worldTick`, 4×/s):
nothing off camera; full level in the centre third falling to `EDGE` (0.12)
at the rim, panned a little; zoomed out, quieter. The WORK is a sampled
DIN, never a voice per hand: each trade (`DIN`: chop, chip, gold, rake,
hammer, read off `R.unitPose` — what is heard is what is drawn) strokes once
per DIN seconds for one hand, quicker only as the square root of the hands,
from a hand picked by how central it stands; never more than `WORK_MAX` (2)
at once, never two within `WORK_GAP` (0.7s); the player's hands only. A
BLOW, SHOT, LAUNCH or IMPACT (`Sound.at`, called by Combat at the swing,
the launch, the tower's volley and a stone into the works) has a cooldown
and a cap per kind and `WAR_MAX` (4) in all, a little muted; the weapon our
army mostly uses leads and the others step back (`OFF_MODE`); the ENEMY's
are heard at `FOE_UNDER` (0.3) while ours sound, at `FOE_ALONE` when theirs
are the only fight on screen (an undefended town); anything not ours must
stand on ground the player sees. Riders moving in view are ONE gallop loop.
The selection, a finished work and the horn are `Sound.ui` (the player's own
news; a work finished off camera is said softly; the alarm horn every 30s at
most). Levels are tuned in dB in `SFX` (`lufs` measured, `to` where it sits).
**AND EVERY EFFECT IS 40% UNDER ITS FIRST MIX** (operator, build 119: "a
little too loud… reduce clicks by 60% since those happen so regularly"):
`SFX_GAIN` is 1.32, 0.6 of the measured 2.2 — the effects bus alone, the
music untouched — and the two sounds a tap makes, the selection click
(`select`, 3.5dB further down) and the synth tap (`tick`), sit at 0.4 of
their old level.
**FOUR TUNES IN TURN** (`Sound.THEMES` / `_themeNext` / `_themeTick`,
tests/audio.mjs §14 — operator, build 121: "listening to the same few
minutes over and over again will get monotonous… set a timer, say 5mn, and
then fade into the next song, and then just loop between the 4 tracks"):
`theme.mp3` then `theme-2/3/4.mp3` (the operator's long cuts, ~2.6 min each,
shipped as supplied). After `ROTATE_S` (300) seconds of a tune actually
HEARD — the clock stands still through a battle, a hidden tab, a muted bus
and a crossfade — the next fades in over `ROTATE_FADE` (8s) while the one
playing fades out, round the list for good. TWO DECKS take turns
(`_theme`, the one playing, and `_deck2`), and BOTH are played inside the
first gesture — the second on a breath of silence from a data URI
(`_silence`), so nothing is fetched — because iOS lets an element start
from a timer only once a tap has started it, and a deck keeps that leave
when its source changes; a deck the browser still refuses never fades the
music into silence (the tune playing comes back up). A tune is FETCHED ONLY
ON ITS TURN (a game left inside five minutes downloads one), a tune that
will not load is SKIPPED (`_themeBad`), and only the first tune failing
before any rotation hands over to the generated bed. Each tune's `gain`
matches it to the first's loudness (measured: -13.9 / -17.5 / -15.1 /
-13.0 LUFS → 1 / 1.51 / 1.15 / 0.90). `_themeOut` fades BOTH decks — a
battle can begin in the middle of a crossfade.
**Two traps**: `_live` was already the voice COUNT — a method of the same
name was overwritten by `onWorldChange` and the director never ran
(`_inGame` now); and the effects NEVER make a context or draw `Math.random`
(their own `_rnd`) — a blow before any gesture is silent and seeded tests
stay seeded.

**A DEAD SPEAKER IS NOT A GAME FAULT, AND A HIDDEN TAB IS SILENT**
(`Sound._resume` / `_suspend` / `_wake` / `_devFailed`, `Sound._deckOut`,
`Sound._gallopOff`, the tag on `Feedback.noteError`; tests/audio.mjs §7c,
§15, §16, tests/settings.mjs §5b, PX-51, PX-45): `resume()` and `suspend()`
REJECT on a dead device ("Failed to start the audio device") or a closed
context, and `play()` re-asked `resume()` on every sound, uncaught: ~30
unhandled rejections a minute. Every resume and suspend goes through the
catching helpers; a refusal marks the device failed and `play()` /
`startMusic()` stop asking (`_wake`, never for a hidden tab) until a
gesture's `unlock()`, and the mark clears when the device answers (the
resolve, or a statechange to running). **WHAT IS NOT THE GAME'S FAULT IS
KEPT, NEVER COUNTED**: a rejection matching `/fetch|network|load failed/i`
(`Backend._init`'s offline words) is tagged `'net'`, a filename-less
`"Script error."` `'external'`; a tagged entry rides in a crash report but
never moves `Feedback.runErrs` / `runErr` (`G._safe`'s faults are never
tagged, whatever their words). Read a 126/127 `props.err` the same way (an
`Unhandled: …` with those words, exactly `Script error.`, or
`Unhandled: Failed to start the audio device @ promise` began with noise),
but `err` names only the FIRST fault, so that row's `errors` may still hold
real ones. **THE TAB GOES, THE SOUND GOES**: the hide handler suspends any
context and lets the gallop go, and `_worldTick` idles while
`document.hidden`, music on or off; `unlock()` wakes the context on return.
**A FADED DECK IS PAUSED BY INTENT, NEVER BY ITS GAIN** (`_deckOut`: not the
theme, the music off, a battle on, or the run ended mid-battle):
`setTargetAtTime` is still at 2–4% when the timer fires, so `gain < 0.01`
never paused a tune; a theme paused under a battle picks up where it left
off. The contract holds each faded deck at 3% (what an on-time timer sees)
and runs §16 with nobody of ours under arms, so a late timer cannot pass the
old test by accident and a real battle cannot fade the theme under the check.

**THE FIRST GESTURE, AND A FORMAT EVERY BROWSER PLAYS** (`Sound._gestured` /
`_exts` / `_src` / `_decodeAny`, the deck's `k`, `Feedback.mediaRefusal`;
tests/audio.mjs §17 — the operator, build 256: two unhandled errors on the
dashboard, "play method is not allowed" and "no supported source was found":
"Gate all audio behind a first user gesture, catch play() rejections, and ship a
Safari-compatible format fallback. Zero unhandled audio errors"). **ONLY A
GESTURE THE BROWSER COUNTS UNLOCKS**: a touch going DOWN is none (Chrome and
Safari grant leave to play on its lift), so the speaker is asked on `pointerup`,
`touchend`, `mousedown`, `click` and `keydown`, and where the browser says
(`navigator.userActivation`) only while the page holds a gesture; the old
`pointerdown`/`touchstart` listeners asked on every phone's first touch and were
refused. An explicit `Sound.unlock()` (a Settings switch, a dial) counts as the
gesture. **NOTHING BEFORE IT**: `Sound.play` makes no context until a gesture
has (`_gestured`), and a tab coming back wakes only what a gesture began. **EVERY
RECORDING SHIPS TWICE**: the MP3 and an AAC copy beside it (`.m4a`, ffmpeg's aac
at 96k, inside the same budgets); the browser is asked once which it plays
(`canPlayType`), a decoded effect or the battle that will not fetch or decode in
the first format is asked for in the next (`_decodeAny`), a theme deck whose
element errors loads the next format before the tune is skipped, and a browser
that plays neither fetches nothing (the theme stands down to the generated bed,
the effects to their synthesised voices). The second deck's breath of silence is
WAV and is handed only to a browser that plays WAV. **THE NET UNDER THEM**: every
`play()` was already caught; a media refusal that slips through anyway
("…play method is not allowed…", "no supported source", an interrupted play, a
`NotAllowedError` / `NotSupportedError` / `AbortError` naming media) is kept in a
report tagged `media` and never counted for the run. Re-encode the copies when a
recording changes: `ffmpeg -i x.mp3 -c:a aac -b:a 96k -movflags +faststart x.m4a`.

**Four hulls, and one of them is a siege engine** (`tests/boats-moat-scuttle.mjs`
covers the hulls; the roster lives in `CFG.BUILDINGS.dock.train`): the dock
trains the **Fishing Boat**, the **Transport Raft**, the **Fire Warship** and
the **Bombard Ship** — four roles, no overlap. The generic Warship is retired
and the two troop hulls are merged: a 3-cap raft and a 5-cap War Transport were
the same decision twice (you always wanted the bigger one), so there is now ONE
`transport`, carrying 5, available from the first dock.
**The BOMBARD is the siege engine of the water.** Historically a BOMB VESSEL —
the French *galiote à bombes* (Renau d'Eliçagaray, first thrown against Algiers
in 1682) and the English bomb ketches after it: a beamy, slow hull built around
one heavy piece firing on a high arc, framed to take its own recoil, and
famously hopeless in a ship fight. The numbers say exactly that, in the
vocabulary the land engines already use — `bldAtk` 190 (between catapult's 110
and trebuchet's 200), `cdMult` 4.0 (the trebuchet's own reload), and `rng` 7.5,
which **must stay above the level-3 Watchtower's 5.5** or the ship has no
reason to exist. Against units it is nearly harmless (`atk` 5) and it dies if
caught (hp 150, def 1, speed 1.6): a Fire Warship eats it. `aggro: 0`, so like
every other engine it never chases and fires on watch inside its own range.
Its silhouette is deliberately the Fire Warship's opposite — squat and low with
a raked barrel amidships against tall mast and square sail — because two ships
that read the same at 32px are one ship.
**It is also the rival's counter-battery.** `AI.answerTheGuns` used to train the
generic warship "because a warship reaches a bank no foot can walk to"; the
bombard is the hull that actually fits that job (it outranges what stands on the
far bank), so the reaction got stronger, not weaker. Below a level-3 yard the
chief falls back to the Fire Warship, which at least reaches the bank. The
ordinary naval quota keeps at most **two** bombards — the same restraint it
shows with trebuchets, since a fleet of them could not defend itself.
**SHIPS OF THEIR AGE** (build 167, tests/naval-art.mjs §7 — operator: "Redesign
the warship. It looks bad with permanent smoke… a steam engine, not a Bronze Age
warship… more primitive, closer to the water… design the sprites for fighting
and being attacked (fires), and sinking. Drop the price slightly and move to
level 2 dock… the bombadier ship… Romans"). The Fire Warship is a Late Bronze
Age war galley (the Aegean/Sea Peoples' "black ship": a low dark hull, a
bird-head stem post, a bronze ram, shields along the rail, a furled square
sail, a fire pot on deck and NO standing smoke), from a LEVEL-2 dock at 110
wood / 35 gold; the Bombard Ship is a Roman artillery bireme (an onager on a
raised foredeck), still level 3, its stern banner the dye key. Both are
PixelLab characters (five facings animated, the west three mirrored) on the
hull strips' 96px frames: `walk` (rowing), `idle` (walk f0 + a 1px lift),
`fight`, `burn` (a ping-pong loop of the character on fire) and `sink`.
**A HULL ON FIRE SAILS ON FIRE**: below `R.HULL_BURN_AT` (half) of its hp a
hull that ships a `burn` strip wears it in place of the row and the bob
(`R.sheetFrames`; a blow still plays its strike). **IT SINKS IN ITS OWN
ART**: `BattleFX.sink` plays the facing's `sink` strip (no alpha fade — the
strip takes her under in dithered steps), the rings and planks as before;
any other hull keeps the tilt-and-slide. The sinking strips are GENERATED
from each facing's own burn frame (a dithered waterline closing from the
edges in, the hull darkening toward the sea, foam on the line): PixelLab's
"sinking" came back as an explosion and a ship that bobbed back up. The
fight impact frames are by eye in tools/battle-impacts.json.
**Retired hulls are RECREWED on load, never deleted** (`G.loadJSON`'s `RECREW`):
`warship` → `fireship`, `bigtransport` → `transport`, in `S.units` *and* in
every building's training queue. Deleting the keys instead would put `undefined`
through every `CFG.UNITS[u.kind]` lookup in the game — a crash on load, not a
cosmetic problem — and nobody loses a ship they paid for. Any future retirement
goes in the same table.
