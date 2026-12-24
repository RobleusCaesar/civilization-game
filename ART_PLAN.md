# Clanfire — hand-authored art pipeline

PNG art replaces a building's procedural sprite **by filename alone** — no
manifest, no code change, no registration. Drop a correctly named file into
`assets/buildings/` and the game uses it; delete the file and the procedural
drawing comes back. The old atlas manifest (`assets/manifest.js`) is gone.

Contract test: `node tests/art-pipeline.mjs` — run it after touching
`js/assets.js`, `js/dev.js`, `js/formations.js`, `R.blitBld` / `R.artRect` /
`R.bldSprite`, the fog-of-war ghost lookup or `G.updateVisibility`'s
`S.map.seenB` snapshot, or `UI.iconInto`. Formation-art changes also want
`node tests/land.mjs` (§17) and `node tests/mountain.mjs`.

## The filename convention

```
assets/buildings/{id}-l{level}.png
```

**All lowercase, always.** GitHub Pages is case-sensitive: `Barracks-L1.png`
is a 404 and a silent fallback to procedural art. The dev panel's
"copy filename" button (below) exists so you never type these by hand.

Every valid filename (46 slots):

| id | levels | files |
|---|---|---|
| tc | 3 | `tc-l1.png` `tc-l2.png` `tc-l3.png` *(shipped)* |
| house | 3 | `house-l1.png` `house-l2.png` `house-l3.png` |
| farm | 3 | `farm-l1.png` `farm-l2.png` `farm-l3.png` |
| lodge | 3 | `lodge-l1.png` `lodge-l2.png` `lodge-l3.png` |
| lumber | 3 | `lumber-l1.png` `lumber-l2.png` `lumber-l3.png` |
| quarry | 3 | `quarry-l1.png` `quarry-l2.png` `quarry-l3.png` |
| mine | 3 | `mine-l1.png` `mine-l2.png` `mine-l3.png` |
| tower | 3 | `tower-l1.png` `tower-l2.png` `tower-l3.png` |
| barracks | 3 | `barracks-l1.png` `barracks-l2.png` `barracks-l3.png` |
| range | 3 | `range-l1.png` `range-l2.png` `range-l3.png` |
| stable | 3 | `stable-l1.png` `stable-l2.png` `stable-l3.png` |
| siege | 3 | `siege-l1.png` `siege-l2.png` `siege-l3.png` |
| sapper | 3 | `sapper-l1.png` `sapper-l2.png` `sapper-l3.png` |
| dock | 3 | `dock-l1.png` `dock-l2.png` `dock-l3.png` |
| trade | 3 | `trade-l1.png` `trade-l2.png` `trade-l3.png` |
| warcamp | 1 | `warcamp-l1.png` |

**Not in the `{id}-l{level}.png` convention, on purpose:**
- `wall`, `gate` — they tile from 16-mask atlases; one rectangle cannot be a
  curtain that auto-joins its neighbours.
- `wonder` — its art is per-monument, rolled per run (ten monuments share the
  one `wonder` building id); a single PNG would stamp all ten. It has its
  own per-monument convention instead — see below.
- `raidercamp` — a camp's look belongs to its **people**, not its building id.
  It has its own convention instead — see below.
- A dock PNG overrides **all four shore orientations** with the same image;
  the per-shore procedural faces only serve while no PNG exists.
- A tower PNG covers the **free-standing** Watchtower. A tower bonded into a
  wall line keeps its procedural mural-tower self, because that drawing has to
  match the curtain it joins.

Both factions share each image (the same deal the shipped hall art always
made): banners fly the tribe's dye and the owner pip marks the rival, so the
architecture itself is faction-neutral.

## Raider camps: one PNG per people, not per building id

```
assets/buildings/camp-{tribe}.png
```

A raider camp is owned by neither faction — it is the home of one of the
**five peoples of the wild country** (`CFG.TRIBES`), dealt to each camp when
the map is made and kept for the camp's whole life. One building id
(`raidercamp`) therefore needs **five different looks**, which the
`{id}-l{level}.png` convention has no way to express — so it gets its own,
parallel filename shape instead.

`{tribe}` is a `CFG.TRIBES` key, **derived, never hand-kept** — a tribe added
to `CFG.TRIBES` gets a slot for free, no code change:

| tribe | name | file |
|---|---|---|
| wolf | Wolfskins | `camp-wolf.png` |
| flint | Flintfolk | `camp-flint.png` |
| broken | the Broken | `camp-broken.png` |
| woad | Woadkin | `camp-woad.png` |
| sea | the Sea Folk | `camp-sea.png` |

Same rules as building art in every other respect: all-lowercase filenames,
loaded image-first with the procedural `Sprites.camp[tribe]` look as fallback
(a 404 changes nothing), the same `_cfArt` marker and the same `R.artRect`
anchoring, the same optional sidecar (`camp-{tribe}.json`, same shape), the
same `?v=` cache-buster, and the same `?dev=1` live-preview path — drop a
`camp-wolf.png` on the window and it slots in exactly like a `barracks-l2.png`
would, no picker needed. `Assets.setCampArt` is the install point (the analog
of `setBuildingArt`); it writes straight into `Sprites.camp[tribe]`, which is
the one place `R.bldSprite` and the building panel's icon already read a
live camp's look from — so no other rendering code needed to change for a
dropped PNG to appear on a placed camp. The one place that DID need a change
is the **fog-of-war ghost** (a remembered building, drawn from `S.map.seenB`
after it passes out of sight): that lookup read `Sprites.building`/
`Sprites.buildingA` directly rather than going through `R.bldSprite`, so a
remembered camp always showed the generic fallback look regardless of tribe.
The snapshot written in `G.updateVisibility` now carries `tribe` alongside
`key`/`level`/`owner`, and the fog-ghost lookup in `render.js` special-cases
`raidercamp` the same way `bldSprite` does.

**Shipped (2026-08-29): all five camps are COMPOUND pieces.** Each
`camp-{tribe}.png` is one composed scene — a dominant central structure,
3–4 shorter peripherals from the people's own prop lore, and a ragged
organic stain of trampled earth — authored 192px (the 192 masters live in
`assets/masters/`), shipped at 2× nearest-neighbor (384). The sidecar
(`{"scale": 2, "offsetY": 1}`) renders it 2×2 tiles centered on the 1×1
footprint through the ordinary `artRect` path (operator sized it down from
3×3, day 160 — the compounds crowded their ground); footprint, pathing and
hit-testing are untouched. Only the fire's own tile is T.CAMP — the old
3×3 worn-yard stamp drew the same single-variant patch eight times around
every camp and is gone; loads sweep legacy rings back to grass. `R.drawCampDress` stands its procedural litter
down when the installed camp art declares compound scale (> 1.5), so a
compound is never double-dressed — delete the PNG (or ship one without the
sidecar) and the litter comes back. Recipe that worked: PixelLab pro with
the shipped `tc-l3.png` as a labelled camera reference and the approved
Wolfskins piece as the style reference (plain pixen kept baking isometric
diorama plinths); hard-alpha QC + dither-trim of edge contacts.

### Camp dressing: one PNG per prop, one prop at a time

```
assets/buildings/camp-{tribe}-prop{1..4}.png
```

Each people strews **four props** on the worn yard around its tent
(`Sprites.campPropsFor`, drawn by `R.drawCampDress`). A dropped PNG replaces
**exactly one prop of one people** — the other three keep their procedural
look, so a set can be upgraded file by file. The index is the prop's position
in the people's set:

| tribe | prop1 | prop2 | prop3 | prop4 |
|---|---|---|---|---|
| wolf | wolf-skull pike | pelt on a frame | bone heap | game on a tripod |
| flint | antler totem | fish-drying rack | knapping floor | shell midden |
| broken | prisoner cage | looted crates | torn banner | arms rack |
| woad | two-skull pike | woad-daubed stone | wicker idol | shield + carnyx |
| sea | beached prow | plunder + amphorae | net rack | horned helm |

Each prop is drawn into a **one-tile box** — author square (64 or 128px) on a
transparent ground with the prop's feet at the bottom edge. Same lowercase
rule, same `?v=` cache-buster, same `?dev=1` drag-and-drop preview (the
filename routes itself; the picker lists every prop slot).
`Assets.setCampPropArt(tribe, i, img)` is the install point; unknown tribes
and out-of-range indices are refused. No sidecar — a prop has no footprint to
offset against.

## Wonder art: one PNG per monument, not per building id

```
assets/buildings/wonder-{key}.png
```

`{key}` is a `CFG.WONDERS` key (henge, colossus, moai, pyramid, obelisk,
temple, sphinx, flame, totems, sundial) — **derived, never hand-kept**; an
eleventh monument gets a slot for free. A hit lands in
`Sprites.wonders[key]` (`Assets.setWonderArt`, the analog of `setCampArt`) —
the dictionary `Sprites.useWonder` copies the run's rolled monument out of —
so the build menu, panel, `R.bldSprite`, burn variants, fog ghost and the
scaffold's stage-three reveal all take the image with no call-site changes.
A 404 keeps the procedural drawing. Same lowercase rule, `?v=` cache-buster,
optional sidecar, and `?dev=1` drop path (`wonder-{key}.png` routes itself).
The `_cfArt` marker rides along, so a tall monument (the obelisk) authors a
taller canvas and overhangs upward rather than being squashed into the 3×3.

## Wilderness relic decor: the formation conventions, zero gameplay weight

```
assets/features/relic/relic-{W}x{H}-{key}-{letter}.png
```

One hidden relic per map (js/relics.js — `Relics.DEFS` holds the ten).
Relics are a DECOR category on the formation pipeline's rules: footprint in
the filename, 128 art-px per tile, `?v=` cache-busting, and the same
`?dev=1` paths — a correctly named drop routes itself, and the CONFORM tool
has a `relic decor` target that locks W×H to the relic's own def (the
footprint placement actually measured; art may never disagree with it, and
a mismatched name is refused). The conform preview stands a temporary found
relic at the camera's centre and restores everything on close. The alpha is
a silhouette only — the blocked set is EMPTY, nothing touches passability
or any map array, and a 404 leaves the procedural weathered-stone
placeholder standing. Contract: `tests/relics.mjs`. Ragged organic ground
edge always — never a straight line, never a diamond, never a terrain slab.

**THE CAMERA IS THE CAMPS' CAMERA** (operator-approved on the shipped
pieces, overriding the earlier high-top-down idea): dead-on frontal,
slightly above, screen-aligned orthographic, uprights vertical, standing
on the flat ragged worn-ground stain — a relic reads like a camp compound
that nobody has tended for a thousand years.

**THE RECIPE THAT WORKS** (aqueduct + leviathan shipped this way; use it
for the remaining eight): PixelLab `create_image_pro`, one call per relic
(~20 generations each), canvas `W*64 × H*64` (the camp density; 2× NN to
the shipped `W*128`), with TWO labelled references —
`https://clanfire.online/assets/buildings/tc-l3.png` for "camera angle
and lighting only", and the approved wolf camp master
(`assets/masters/camp-wolf-192.png` via raw.githubusercontent) for "art
style, palette, outline weight, shading and the flat ragged ground-stain
treatment". Prompt must still spell out: flat ragged stain like a decal,
NO platform/slab/plinth/diamond/isometric, verticals vertical, empty
margins on all four sides. QC: zero semi-alpha pixels, zero edge
contacts (dither-trim strays), then 2× nearest-neighbor and install.
DO NOT use pixen or pixflux for this category: pixen bakes isometric
diorama slabs on ruins (three straight failures), and pixflux's
transparent mode deletes semi-alpha ground fades. Hand-authored
procedural masters were tried and rejected by the operator — generate,
don't draw. 192 masters in `assets/masters/relic-{key}-256.png`.

## The gathering stations (lumber / quarry / lodge, L1–L3 — SHIPPED)

Nine pieces on the camps recipe above (64×72 canvas, 16 candidates/call,
tc-l3 camera ref + wolf-camp style ref, finish = alpha snap → border trim
→ 2× NN → 128×144). Masters in `assets/masters/station-{key}-l{n}.png`.
The composition rule that makes them work as WORKER PLOTS: the structure
sits at the BACK and sides of the stain, the front-center of the yard
stays open trampled ground — that is where the crew stands, so the art
must read complete when empty and stay readable behind two villagers.

Three traps this batch found, all prompt-level or rescue-level:

- **"where a worker will stand" BAKES A WORKER.** Pro read the phrase as
  set dressing and drew a villager front-center in most candidates (all
  16, for quarry-l3). The refire clause that cleared it completely:
  "COMPLETELY UNMANNED — no people, no figures, nobody anywhere", placed
  EARLY in the prompt. Describe the open ground without mentioning who
  will use it.
- **THE ROLLED SHEET.** Two lumber/quarry batches came back with every
  64×72 crop containing the bottom of one scene and the top of the next:
  the model drew its 4×4 candidate sheet at a ~55px scene pitch and the
  API sliced at 72. The candidates are NOT garbage — the crops are
  contiguous column slices, so stitch each column (c_i, c_i+4, c_i+8,
  c_i+12) into 64×288, segment on fully-transparent rows (≥2-row gaps),
  drop segments touching the column ends, and re-anchor each complete
  scene bottom-center on a fresh 64×72. Both rescues yielded 12–16 whole
  scenes for zero extra generations.
- **THE FULL-BLEED WALL.** "A taller cut rock face at the BACK" made pro
  paint the rock face to all four canvas edges as a backdrop (whole
  batch unusable, transparent-background flag ignored). The language
  that fixed it: "a SMALL isolated outcrop … NOT a wall, NOT a backdrop,
  nothing touches any canvas edge", plus extending the style ref's usage
  note with "and how the scene floats isolated on transparency".

## The farm: a field in the land (build 255 — SHIPPED)

Three fields and their nine stages, all on 256 canvases, in the house camera
(`create_image_pro` with the shipped house as the style image; each level an
edit of the one before; every stage an `edit_image_pro_flash` of its finished
field). What made them read as LAND and not a sticker, in the prompt:

- **A rounded plot with a ragged earth rim and grass tufts growing into it**,
  never a square. Ask for "an irregular rounded plot, its edge soft and broken,
  grass creeping over the rim"; a "field" alone comes back as a rectangle.
- **Ridges on the diagonal**, raised and shaded on their south-east side: that
  is the perspective a flat square lacked, and the furrows give a hand
  somewhere to stand.
- **Nothing tall in the middle.** Props go to the rim (a hedge or a wall at the
  back, a stump, a stone pile, a basket, a tool at the front); the middle is
  the crop, so a villager on it reads against it. No house: the homestead bond
  already puts one beside a field.
- **The ground low on the canvas.** The finished art is shifted 30 px down on
  its 256 canvas so the plot's foot lies on the footprint's foot, and the
  headroom above is where a scarecrow, a wall and the fire's flames go.

The fire strips were made the house's way (an edit of the field ablaze, then
`animate_image` 256 × 8 from it), but an animation moves EVERYTHING a little
— the sprouts twitched, the scarecrow waved, the ash shimmered — so each strip
is composed: frame 0 is the still, and frames 1–7 take the animation's pixels
only where a flame, an ember or smoke rising into open sky moved (a patch that
holds a hot orange pixel, or smoke over transparency), the still everywhere
else; any new near-white is pulled down off paper white (warm cores to hot
yellow, smoke to grey 216). The cold ruins are one more edit each of the
finished field (`assets/ruins/ruin-field-{1,2,3}.png`). Masters in
`assets/masters/farm/` (unshifted) and `assets/masters/fire/farm-*`.

## The raising stages: three PNGs per building SLOT (SHIPPED)

`assets/buildings/{id}-l{level}-b{1,2,3}.png`, loaded by `Assets.stages`
and reached through `R.stageArt`. A stage is authored against ONE slot's
finished PNG and has to resolve into it; the shape-and-footprint set that
came before was rejected whole because art shared by FORM cannot.

**Every stage prompt carries all of this.** Each clause is here because
one defect made it necessary, and dropping any one brings that defect
straight back.

- **THE CAMERA — name what the shipped art SHOWS, not what it is not.**
  "THE CAMERA IS EXACTLY SQUARE TO THE FRONT: the front face, plus the
  wall-top and near roof slope foreshortened into a shallow band, and
  NOTHING ELSE. NO side wall visible, NO edge receding, NO corner turned
  toward you. NOT isometric, NOT a three-quarter view. Every vertical
  exactly vertical." Asking for a flat front elevation alone gives a
  cut-out lying on the ground; asking for volume alone goes straight back
  to three-quarter. The roof band is the half that has to be named.
  A top-down yard takes its own version — "THE CAMERA LOOKS STRAIGHT DOWN
  ONTO THE YARD, the enclosing band drawn flat around all four sides" —
  with ANOTHER shipped yard as the camera reference, never the tc-l3 one.
- **FIVE CLAUSES, EVERY TIME.** (1) "COMPLETELY UNMANNED — no people, no
  figures, nobody anywhere", early. (2) "Every gap is COMPLETELY EMPTY AND
  TRANSPARENT — nothing behind it, NO sky, NO background, NO blue, NO fill
  of any kind." (3) "NO text, NO labels, NO captions, no variation names."
  (4) "Nothing touches any canvas edge; clear empty margin on all four
  sides." (5) "no diamond ground plate, no platform, no plinth, no slab —
  the ground is a flat ragged stain like a decal."
- **THREE LABELLED REFERENCES, ALWAYS THREE, NEVER DE-DUPLICATED.** The
  camera master, the slot's own finished PNG ("THE FINISHED BUILDING THIS
  MUST RESOLVE INTO — match its FOOTPRINT WIDTH exactly, …"), and the
  style master. Pass the camera reference even when it *is* the finished
  PNG: the LABEL is what does the work, and dropping it as a duplicate is
  exactly what sent the Town Centre's L3 stages isometric.
- **SQUARE CANVASES ONLY.** 1×1 → 64×64 (16 candidates), 2×2 → 128×128
  (4). A 64×72 canvas is what triggered the rolled sheet on all three mine
  calls — the model's own scene pitch stopped matching the slice.
- **SAY THE TIER LADDER OUT LOUD.** "the opening is about a FIFTH of the
  rock's width" / "a THIRD" / "HALF". The mines came back with the hole
  SHRINKING as the tier rose because nothing in the prompt said which way.
- **ERA FOLLOWS THE UNLOCK TIER, not the earliest age in the game.** The
  war camp needs a level-3 hall, so it builds in timber, canvas and
  fieldstone — and getting that right closed a tone gap no palette work
  could touch.

**Finishing, in order — `installset.mjs` runs all of it.** Auto-pick a
candidate that passes the alpha QC (no semi-alpha, nothing on an edge) →
2× nearest-neighbour → `desky` (strip a baked background fill) →
`decaption` (drop a stray ink block) → `despeck` (erase a tiny island, and
sand a bright fleck sitting in flat colour — invisible at 64px, a glare at
play zoom) → `fitstage` (re-canvas to the finished art's content box;
never resample) → `palettise` (snap to the finished art's own colours,
CONSERVATIVELY — only where a material is within ~20 units a channel, or
it flattens the art).

**When a batch fails, re-pick before you re-fire.** Sixteen candidates is
a set, not a draft: the auto-pick takes the nearest-median-ink clean one,
which is right most of the time and wrong exactly when the stage is meant
to be an outlier (an empty site, a bare frame). Every rescue in this
programme — a rolled sheet, a baked caption, a wrong-shaped rock, a hole
that read as a window — came out of the candidates already paid for.

**A SMALL BUILDING ON A BIG WORKED GROUND cannot be prompted; compose it.**
Hand the model a farm whose field fills two thirds of the frame and it
will fill the frame with the granary and shrink the field to a stripe —
every candidate, every time — so the three stages land at three different
scales and the posts walk about between them. `graft.mjs` keeps the
finished art's own ground exactly as shipped, cuts the building out of
each generated stage, scales it to the width the finished building
actually is and stands it in the finished building's place. The ground is
then identical across the set by construction and the building can only
grow.

**THE FINISHED ART FIRST, THEN EVERY STAGE EDITED FROM IT** (W2, the
stations — the operator's ruling after a first cut inpainted work into the old
three-quarter yards: "start with the finished product… front facing, high angle
down, squared up… feed that into PixelLab with every request"). Two steps.
(1) **The finished building, in the house camera**: `create_image_pro`, 128×128
(4 candidates, 20 generations), three labelled references — tc-l3 as THE CAMERA,
the station's own level 1 as THE STYLE for levels 2 and 3 (so a camp grows
rather than changes artist), the old art as THE CONTENT only — plus the five
clauses. A rock subject wants "a SMALL ISOLATED outcrop about half (two thirds)
of the canvas wide… NOT a wall, NOT a cliff, NOT a backdrop, NOT a pit seen from
inside": without it every quarry candidate came back a full-bleed wall (twice).
A visible metal saw or hammer rules a candidate out. (2) **Each stage is
`edit_image_pro_flash` with that finished PNG as the source** (6 generations at
128, 5 at 64): "show this exact building at the START / HALFWAY / NEARLY
FINISHED… keep the same camera, place, size and footprint", naming the house
language — footings with one material stack, then the lashed frame with a
ladder, then one slope covered. An edit keeps the canvas, so the stages land on
the finished art's own grid; `install5` then fits ONE frame on the finished art
(crop/pad only) and gives all four the same frame. The first cut's masked
inpaint kept pixels exact but kept the WRONG picture — the old yards — and was
rejected for it. The military yards (barracks, range, stable, siege,
sapper) took the same two steps in group 2, with house-l1 as the style master
for each level 1. Two traps: an edit that removes a structure can blank the
whole earth patch under a pit subject — say "keep EVERYTHING the same… the
same whole patch of BROWN EARTH" and name the one thing that changes; and the
candidates of one `create_image_pro` job share a blob timestamp, so pick from a
contact sheet of the SAVED files, never from the order the tool displayed them.
Group 3 (the trading post's three levels and the war camp) added two more.
**An edit that keeps losing the earth is composited, not re-rolled**: the
tent and lodge stages dropped their patch three times running, so the earth
is lifted off the slot's own stage 1 (its dominant browns, largest region,
prop holes filled from the nearest earth pixel) and laid UNDER the later
stage — the ground is then identical through the whole raising by
construction, the `graft.mjs` lesson applied to ground alone. **A level the
style master copies instead of grows is made as an EDIT of the level below**
("upgrade this lodge to its third tier: fieldstone walls, a chimney…"): two
`create_image_pro` rolls of trade L3 came back as cropped close-ups and then
as near-copies of L2, and the edit kept the camera, the place and the width
for 6 generations. The DOCK is deliberately not in the set: one PNG overrides
all four of its shore facings, so a drawn jetty would point the wrong way on
three coasts — it keeps its procedural four-facing stages.

**SHARING IS BY SLOT, NOT BY FORM** (`Assets.STAGE_SHARE`, an approved
list and never a heuristic). Two slots share only where the FINISHED
buildings genuinely are the same structure — and since W2 no two do: every
slot that ships stages owns its set, and the table is empty, kept as the
extension point. A level whose own set was never drawn gets
NO entry and falls to the authored shape-and-footprint work site plus the
derived partial — which is right for it. A lumber camp grows a roof at
level 2 and a mine grows a headframe at level 3, so level 1's stages would
resolve into the wrong building, and no art beats wrong art.

## Fortifications: the gate, and the density ceiling (SHIPPED)

```
assets/buildings/tower-l{1,2,3}.png      the free-standing Watchtower
assets/fort/gate-l{1,2,3}-face.png       the gatehouse across an east-west line
assets/fort/gate-l{1,2,3}-flank.png      …and along a north-south one
```

**THE TOWER STANDS ABOVE THE VILLAGERS** (the fortifications review): the
first tower set was drawn at the footprint's width, which left a
watchtower about one villager across. The three towers were redrawn
as one family on a shared stepped turf mound with a stair: a thatched lookout on posts, a
log blockhouse with a fighting gallery, a crenellated stone tower. Each
PNG is cropped to its opaque box and carries NO sidecar, so the ordinary
anchoring rule draws it exactly one footprint wide, the mound filling its
1×1 tile edge to edge, with the shaft rising about 1.3 tiles above it
(operator: "1x1… use up as much of the 1x1 square as possible"). Two
earlier cuts overhung the neighbouring tiles — sidecar scales to 2.4 and
then 2 tiles of the 128 frame — and read as too big for a one-tile
building. The
tower's bespoke build stages (`misc/towerBuild1..3`) are still the old
procedural set, and the redrawn curtain on the review sheet is NOT
installed.

**THE WALL KIT IS DRAWN** (it was once built and rejected as busy; the
second attempt was approved on the fortifications review sheet). Made in
scratch, never shipped as tooling: PixelLab Pro Flash EDITS of one squared
corner per tier on a flat magenta ground (`no_background:false` — with it on,
green turf is keyed out with the background), then E-W and N-S runs edited
from that corner, keyed, and composed by `compose2.cjs` into sixteen frames
whose textures repeat on WORLD x/y, so any two neighbours meet seamlessly.
The wall TOWER is an edit of the same corner ("replace the corner post with
a massive tower built of the same…", the tier-1 one from the straight
rampart so it faces the camera), cropped to its body; the gatehouse faces
are edits of the straight run with the tier's tower as a REFERENCE image,
composed over the kit's own run; the flank is the tower body with a band of
its middle rows cut out (a squat block) over the N-S run. The tier-2 corner
post was cut out of its corner programmatically — the edit had left the
tier-1 turf bastion's skirt under it, which read as a ramp. All of it lands
by filename in `assets/fort/` (see CLAUDE.md, THE WALL KIT IS DRAWN NOW).
The kit was re-composed at a 58px tile (was 44) to draw it 25% smaller, and
`doorcut.cjs` cuts each gatehouse face's passage out into a third frame — the
door — so an open gate is transparent; re-cut both if a face is redrawn.
The wall towers (and the tier-3 gatehouse) are then TRIMMED by `trim.cjs` —
plain middle courses dropped, crown slid down onto the shaft — so nothing in
the line stands taller than the free-standing Watchtower.
Then the operator asked for the high camera, and the wall-tower bodies were
remade as EDITS OF THE FREE-STANDING TOWERS (`edit_image_pro_flash` on
`assets/buildings/tower-l{n}.png`, padded to a multiple of 4: "remove the
mound, the stairs and the door; walls straight down to the ground"), 20
middle rows cut, installed as the body alone at 65 px a tile. Do NOT try
`create_image_pro` for a squared-up tower: with the Town Center as the
camera reference it returned 3/4 corner-on towers in every one of the 36 candidates checked (of 48).
The gatehouse faces were edited for roofs/tops with the new tower as the
reference; the flank blocks are composed from the new bodies
(`flankcomp.cjs`).

**THE DENSITY CEILING IS THE SLOT, AND FOR A GATE IT WAS 2×.** (History: the drawn wall kit replaced the 64px gate slot with `Assets.FORT_GEO`'s 58px-a-tile canvas (44px at first), which the anchoring rule resamples like any building PNG.) A building PNG
goes through `R.artRect` and is resampled at every zoom, so a 4× master there
is correct and encouraged. A gate does not: it lands in `Sprites.gateMask` as
a **64px canvas drawn into a 32px tile**, which is `tileB`'s own "DOUBLE the
pixel density" and the most the slot can hold. Generate a castle gatehouse at
128 and bring it down and the slot carries 4× worth of coursing, corbels,
arrow loops and portcullis bars — it reads as GRAIN, not as masonry. Author
at the shipped size instead: the model then draws with the pixels the slot
actually has, it simplifies the content by itself, and a 64px canvas gets 16
candidates for the same twenty generations.

**Two ways down, and the piece picks one.** MEDIAN (the source pixel nearest
the block's centre of gravity) keeps every shipped pixel one the artist drew
and outlines thin — right for flat timber, where averaging a log with the
black line beside it makes mud. SOFT, a true box supersample, is what
ASSET_SPEC §1 means by "author 4×, supersample down": detail finer than the
slot RESOLVES instead of surviving as speckle, which is what stone needs.

**A GATE STANDS IN THE WALL, so the tile is composed, never replaced.**
`Assets.buildFort` stamps a straight run of the REAL wall atlas and lays the
drawn gatehouse over it with the wall-ends the artist drew cropped away. The
line then runs unbroken through every gate for free — the same structural
trick `drawGate` plays procedurally. The crop differs by view: a face has its
own curtain cut away before it ships and needs only a sliver at the seam (and
a level-3 gatehouse is turret-gate-turret across the WHOLE tile, so a wide
crop shaves its turrets off), while a flank still carries the curtain the
artist drew above and below its block.

**THE DRAWBRIDGE IS AN OVERLAY, so the ARCH IS A LANDMARK.** The deck is not
baked into the gate: it is an eight-frame atlas swung over it, hinged on the
tile's front edge, spanning cells 11..20, with chains running to winches at
cells 8 and 23. A drawn gatehouse is therefore only right if ITS arch lands
where the deck stands — fit by bounding box and the bridge hangs over bare
stonework. `installfort.mjs` finds the passage (the one thing in a gatehouse
that is not stone) and scales the drawing so that run lands on those cells,
anchoring the passage's FOOT on the threshold rather than the drawing's,
because gate art usually has a course of stone under its door.

> Finding the passage: a gateway BARRED BY A PORTCULLIS has no column that is
> purely passage — bar, gap, bar, gap — so the longest pure run comes out two
> pixels wide. Take the OUTER EXTENT of the columns carrying real darkness,
> grouped across a few bars' width, then trim to firmly-passage endpoints.
> Only the level-3 face is fitted this way; fitting level 2 by its arch
> measured the dressed voussoirs as passage and shrank the gate to fit a
> door-sized target.

**TONE A GATE AGAINST ITS OWN TIER'S CURTAIN**, never against a building
elsewhere — a gate a third darker than its wall reads as something parked in
the line. Match mean lightness by GAMMA (black and white stay put, only the
mid-tones move) and CLAMP the saturation change: matching a drawn gatehouse
to a near-neutral procedural curtain outright bleached the gold trim and the
torchlight out of it. Lift the clamp only when the COLOUR is genuinely wrong
— the level-3 tower came back in warm sandstone against a cool grey curtain,
and only a real desaturation moved it.

**Every contract that reads a sprite assumes it is a CANVAS.** It is, only
until that slot's PNG lands, so shipping fortification art broke `gold-mine`,
`burn-down` and `wall-tower-bond` in four separate places. They all read
canvas or image through one `canvasOf()` helper now. Expect this on any test
calling `getContext` or `toDataURL` on `Sprites.*` the moment you ship art
into a slot that had none.

## THE FORT GOING UP AND COMING DOWN (SHIPPED)

```
assets/fort/wall-l{n}-{b1,b2,b3,d1,d2}.png       sixteen masks, like wall-l{n}.png
assets/fort/gate-l{n}-{b1,b2,b3,d1,d2}.png       [face, flank, door], like gate-l{n}.png
assets/fort/tower-l{n}-{d1,d2}.png               the wall tower's body
assets/buildings/tower-l{n}-{b1,b2,b3,d1,d2}.png the Watchtower, on its finished canvas
```

Operator: "upgrade wall construction and destruction images. Make sure to
submit the image being edited, plus the before and after images to give
PixelLab lots of context. Remember no isometric." Nineteen finished
pieces (three curtain runs, the L1 and L3 corners, the L2 north-south strip
and corner post, six gate faces and flanks, three wall-tower bodies, three
Watchtowers), 86 states, about ninety Pro Flash edits counting the redos — 552
generations against an estimate of 560 (cap 700).

**EVERY EDIT IS AN EDIT OF THE FINISHED PIECE**, never of the previous stage
— the finished art is the designated master the doctrine below asks for,
and the stage before is CONTEXT, not a source. Each request carries:

- the image being edited: the finished piece, padded to a multiple of 4
  with its foot kept on the bottom row (`prep.cjs`);
- one reference, a CONTEXT SHEET: BEFORE on the left (the previous stage,
  or the staked site `R.siteOf` draws for stage 1, or the battered state
  for a breach), AFTER on the right (the finished piece, or the rubble tile
  a razed fort leaves), each integer-scaled into half the canvas; and for a
  corner, the north-south strip or a gate's flank, the STRAIGHT RUN at the
  same state BELOW them, "match its look exactly" — without it a corner
  went up in bare brown earth beside a run raised in green turf;
- the same camera clause every time: "seen from the front and from high
  above, squared up to the viewer — NOT isometric, NOT a three-quarter view,
  NO corner turned toward you, every vertical exactly vertical";
- prehistoric tools only (wood, antler, rope, woven baskets — no metal, no
  sawn planks, no scaffolding towers), nobody on site, no fill, no text.

**A STAGE THAT MUST LOSE HEIGHT IS PRE-CUT.** Asked to show "the first
courses only", an edit of a finished tower kept the tower. Erasing every row
above the build line BEFORE the edit (`cut` in the job table) leaves it
nothing to keep; the prompt then only has to dress the stump.

**COMPOSE, DON'T STRETCH.** The wall states run through the finished
atlas's own composition (`compose3.cjs` = `compose2.cjs` with the texture
windows pinned to the FINISHED pieces' seams, `seamFile`), so a stage or a
scar sits on exactly the stone it becomes and neighbouring sections in the
same state still meet seamlessly. Two pieces needed more than the edit:
the L2 corner post's stages came back full height at stage 1, so stage 1
and 2 were cut BY HAND from stage 2 (a stump, then one course short); and
the L1 corner's north arm carries no breach (its scars landed on the
bastion), so a breached north-south run is one more edit of the straight
N-S frame itself, spliced over the middle of its own tile.

**THE DAMAGED DOOR IS CUT BY THE FINISHED DOOR'S OUTLINE.** A battered
gatehouse face goes through the same passage mask as the finished one —
whatever is inside the finished door's alpha becomes frame 2 — so an open
battered gate still shows the ground and the broken door still swings or
slides exactly as the whole one did. A stage gatehouse ships an EMPTY
frame 2.

## Reference doctrine: designated masters, never chains

Two rules govern EVERY PixelLab reference, for every asset class, and
they exist because each closes a real failure mode:

**1. ANCHOR EVERY GENERATION IN A SERIES TO THE SAME DESIGNATED STYLE
MASTER. NEVER CHAIN.** Chaining (A is approved, so B references A; B is
approved, so C references B…) compounds drift silently — each hop copies
the last piece's small deviations plus its own, and nobody notices until
piece eight no longer matches piece one. The designated master is a
FIXED file, named here per asset class; every piece in the class
references that file directly, and approval of a new piece never
promotes it to master. The masters:

| Asset class                     | Style master (fixed)                   |
| ------------------------------- | -------------------------------------- |
| Buildings / camps / relics      | `assets/masters/camp-wolf-192.png`     |
| Animals (and later characters)  | `assets/masters/animal-deer-60.png` (the native-density stag — FROZEN; doubles as the character-class camera master). The earlier 96px master was RETIRED, not referenced: it carried the flaws this one fixes (mid-brown body barely separated from grass, bone-white 1px antler filigree that aliased into specks). Retire and replace, never chain off a piece you are correcting. |
| The bear (its own strips only)  | `assets/masters/animal-bear-84.png` — the bear's OWN identity master (84×89 content on a 96 canvas, feet at y=91), itself anchored to the stag at generation time. Referenced only for bear poses; every OTHER animal still anchors to the stag. Lesson recorded: pro `reference_images` pull IDENTITY (a 16-candidate batch labelled "style master" came back all deer) — anchor a NEW species with `style_image_url` + `style_copy: [outline, detail, shading]` (never color_palette: each species keeps its own hue), and size the canvas so the model's natural ~75% subject ratio lands the content where you need it, because "fill the frame" prompting does nothing. And THE CANVAS IS THE SIZE CONTROL for v3 rotation too: the rotation redraws at its own preferred fill of the reference CANVAS and ignores how small the content sits inside it (a 76px guide on a 96 canvas came back 90 wide with clipped edges) — a shrink-guide must be a SMALLER FILE (`animal-bear-ref84c.png`, 84×84), exactly why the wolf's ref54 was a 54px file. |

**2. THE CAMERA REFERENCE MUST BE CLASS-MATCHED.**
`https://clanfire.online/assets/buildings/tc-l3.png` is the camera
master for BUILDINGS AND OTHER GROUNDED OBJECTS only — it teaches the
frontal orthographic building projection AND the no-ground-plate rule
for things that stand still. Characters and animals move across the
terrain: they take a CHARACTER-CLASS camera master (the animal style
master doubles as it once approved), and NEVER a building — a building
reference drags in grounded-object framing (baseline weight, plate
logic, static lighting) that a walking sprite must not have. Character
sprites also get NO ground stain of any kind: no decal, no plate, no
shadow baked into the art — the renderer draws the contact shadow.

## Character-class sprites: native density, and what generation really costs

**EVERY ANIMAL SHIPS ON A 64×64 FRAME — so REQUEST ~60px, not 64.** Units are
drawn into a `CFG.TILE` (32px) box, and the whole procedural cast authors at
64: an exact **2:1 integer downscale**, 2 art-px per world-px. 64 is the
*window*, not the ask — the composer crops content into it and hard-errors if
the art does not fit, so generate at ~56–60px and let it seat with a little
air. (Asking for 64 outright risks content that overflows the window and
stops the build.) The first deer shipped at 104px (3.25:1)
and the nearest-neighbour pass threw away ~69% of it: 1px antler tines and
legs sampled in and out as the camera moved, which reads as shimmer. Worse,
at default zoom (`cam.z` 1.5, dpr capped at 2) the game UPSCALES everything
~1.5× — a 104px sprite was the only thing on screen being squeezed down.
`tools/compose-unit-strips.ps1` enforces the window and REFUSES to rescale;
content that does not fit is a regeneration, never a resample.

A bigger animal is a draw-box question, not a canvas question: a 96px sheet
into a 48px box is also exact 2:1. The per-kind draw scale is BUILT
(`Assets.UNIT_BOX` → `R.unitBox`; boxes are bottom-aligned where the 32px
box has always ended so feet never move, and the shadow, health bar, and
death fall all ride the kind's box). The bear ships on it, operator-approved:
96px window (`compose-unit-strips.ps1 -Target 96`) into a 48px box.

**THE WINDOW IS GROUND-ANCHORED, AND A STRIKE MAY FOLLOW THROUGH BELOW
IT** (learned on the bear's fight sheet): the composer anchors each
direction's window bottom on the STANDING poses' feet (walk+idle union),
not on the union of everything — a strike pose legitimately lands 2-5px
below the animal's own feet, and anchoring on that floated the walking
bear above its shadow. Sub-ground strike pixels crop at the ground line
(where the slam lands anyway); width and top overflow stay hard errors.
And FIGHT WIDTH is the pose that blows the window: a natural swipe
swings the paw far outside the standing silhouette (south came back
112px in a 96 window). The wording that converged: "strikes straight
DOWNWARD with one front paw held close in front of its chest, elbows
tucked, never swinging out sideways" — and for away-facing views where
a rear-up reads poorly anyway, a grounded head-lunge strike ("does NOT
rear up, the back stays level") holds both axes. Expect two or three
re-rolls per problem direction; they cost 2 generations each.

**…AND THEN THE WINDOW GREW, AND THE BEAR STOOD UP** (Animal Strife — the
operator asked for a bear on its hind legs, swiping). A strike strip may now
ship frames BIGGER than the walk's at the same 2:1 density (`R.frameBox`):
the walk window sits bottom-centre in the bigger frame and every extra row
is headroom above it, so the bear's fight is a 160px window over its 96px
walk — a full rear-up, never clipped. Four rules came out of making it:
- **Start every direction from the SHIPPED frame**: v3's
  `custom_start_frame_url` = the walk's own frame 0, padded to 144x144 with
  the bear at the bottom (headroom to rise into). Frame 0 then registers on
  the walk at IoU 1.0, the view can never drift from the walk's, and the
  character never changes size. v3 grows the canvas UPWARD to fit (144x192..
  212 came back), so register from a bounding-box first guess.
- **Pass the start frame by URL, never as typed base64**: two directions sent
  inline came back from a blank or garbled frame 0 as a different, cartoon
  bear — 7 generations lost. A temporary commit's pinned raw URL is exact.
- **Vary the wording per direction**: two requests with the same action and
  direction are deduplicated ("already queued") even with different start
  frames — "seen from behind…", "facing down and to the left…".
- **Key out the motion trails**: "no motion trails, no effects" is ignored
  about half the time — white or pale-green slash arcs. They are near-white
  blobs of 5+ px (every channel >= 170); the bear's own eye glints are 1-2 px.
  Where a slash covered the body, drop the frame (sw's frame 8).
The rear-up then reads at 8fps in any fight (`Sprites.animFpsFight`) and
lands its swipe on the blow in a wild fight (`Sprites.animFpsStrike`).

**THE CARCASSES** (W12 — `assets/units/carcass-{kind}.png`, three square
frames [fresh, picked, bones] at the walk's density). Three lessons:
- **A batched `edit_image` homogenises its frames.** Four species sent as
  one four-frame edit came back as four DEER (the cow and the boar became
  stags), and none of them lay down — the batch is built for one subject's
  frames, never for different subjects. 40 generations sunk.
- **Pro Flash text edits, one subject per call, 5 generations each**, from
  the SHIPPED east walk frame 0 by pinned URL: "this same {animal}, now
  dead, fallen over and lying flat on its side… same colours, outline and
  pixel style" landed on the first try for all five, identity intact.
- **Every later look is edited from the FRESH result** (`source_image_id`,
  never the walk again): "the same dead {animal} in exactly the same place
  and pose, partly eaten…" / "only the bleached skeleton… with its
  {antlers / horns / tusks / fangs}". The three looks then share one
  silhouette and one bounding box to the pixel, so a carcass changes look
  without moving. Results come back as local blobs (the PixelLab download
  host is blocked by the session proxy); `get_image` writes them at native
  size.

**THE BEAR'S PROFILES** (ANI-09 — `unit-bear-{e,w}-{walk,idle,fight}`). The
v2 character's own east/west turns are THREE-QUARTER, so it shipped with no
side view and two duplicate strips. Four lessons from making them:
- **Turn the shipped frame, don't ask the character.** A Pro Flash reference
  edit of the shipped three-quarter walk frame 0 ("turn this exact bear to a
  pure side profile facing right") with a WOLF profile as the camera reference
  ("copy ONLY this facing angle, never the wolf") landed on the first try,
  identity and scale intact — 5 generations a side.
- **A custom start frame is not enough — pin the END too.** Started from the
  profile, every v3 walk and idle drifted back to the character's own
  three-quarter turn by frame 4. `end_frame_url` = the same profile frame
  holds it for the whole loop; PixMiniMax (1-2 generations) held it best and
  walks with a real stride.
- **A profile is longer than a three-quarter view**: at the views' own scale
  the side-on stride reached 97-110px in a 96 window. The profile was cut to
  92% as a GUIDE (area-averaged, snapped to its own palette) and then REDRAWN
  crisp by a Pro Flash edit at that size, so no shipped pixel is resampled;
  the walks then fit at 90-91px.
- **Poses come back on different canvases** (walk 136², idle 124×128): every
  pose's frame 0 is the shared start frame, so register each set on it
  (IoU 1.0) into one space before composing, or the ground line jumps.

**HORIZONTAL QUADRUPEDS ROTATE FROM A 54px REFERENCE, NOT 60.** Measured,
twice: the wolf's walk union came out 67px wide and the boar's 68 from a
60px character — v3 animations stride a long-bodied animal ~13% wider than
its standing master, and the composer's fit check refuses both. The tall
deer fit at 60 only because its axis is vertical (57×60). And the shrink
CANNOT be asked for via `size`: **v3 ignores the size parameter when given
a reference URL** and locks the character to the reference image's own
dimensions (size 54 requested → 60×60 characters and 84px canvases came
back). The working mechanism: keep the frozen 60px master as the style
document, and rotate from a `animal-{kind}-ref54.png` — a high-quality
downscale used ONLY as a generative guide for v3's redraw; no shipped
pixel is ever resampled.

**POSES REGISTER BY FEET, AND THE WINDOW CROPS TOOL EXTREMES, NEVER THE
BODY** (the villager sprint's two composition lessons). v3 batches have
no cross-group registration: a re-rolled pose can sit shifted on its
canvas, blowing the shared per-direction window and teleporting the body
on pose change — `register-poses` (scratchpad) aligns every pose's
frame-0 feet centroid to its direction's walk before composing. And a
swung tool is the thing that overflows windows: expect a handful of
per-direction re-rolls per character (1 gen each; the wording ladder
that converges — "compact, elbows tucked, never swinging out" → "held
vertical against the chest" → "stubby tool, tip never passes the
elbows"), and the composer tolerates ≤2px of a tool TIP cropped at the
window top for action poses, symmetric with the below-ground strike
crop; standing poses still hard-error in both axes.

**CHARACTER ART CARRIES NO SHADOW.** The procedural cast bakes a contact
shadow into every frame; sheet units get one from the renderer instead
(`R.sheetUnit` gates `R.drawUnitShadow` — the gate exists so the existing
cast never gets a second shadow under its first).

**TOOLS ARE CARRIED AT THE CHEST, AND WORKERS FACE THE PLAYER** (the
operator's field report on the shipped set — the wood axe hung beside
the legs, and a villager who walked north to its tile worked
back-to-camera for the whole task). Two fixes, one per layer:

- *Generation:* the gather wording that converged — "the axe rises just
  above the shoulder and chops straight down in front of the chest,
  stopping at waist height, the axe head never below the waist, elbows
  tucked". "Never dropping below the waist" alone did NOT hold (half the
  cycle still dipped to the knees); the shoulder-to-chest arc plus the
  stubby-tool clause is the rung that works. Use it for every future
  hand-tool action pose.
- *Render:* `R.sheetFrames` turns the three away facings to the nearest
  front-or-profile while a WORK pose plays (n→s, ne→e, nw→w —
  `R.WORK_TURN`/`R.AWAY_TO_FRONT`); the displacement facing is untouched
  and returns the moment the unit walks, and combat/walk keep their
  honest facing. Pinned in tests/villager-tiers.mjs
  (`workersTurnToFaceThePlayer`).

**THE TOOL MUST BE NAMED, AND THE TOOL ZOO BANNED BY NAME** (the
woodcutting rebuild, operator round 3): "a small crude stone hand-axe"
let the generator draw a PLUNGER on the l3 woman, a red mallet and a
pickaxe on the l3 man, and unidentifiable blobs elsewhere — and a
worker whose "axe" looks like a mallet is indistinguishable from the
honest build pose (repair, station upgrade), which is exactly what the
operator reported as a bug. The gather spec that ships: 12 frames, a
full arc named phase by phase ("low carry at the thigh, up across the
chest, wind-up with the blade just above the shoulder, strike at knee
height straight out in front"), the tool described positively ("a wide
flat pale stone wedge blade on a short brown wooden haft") AND the
alternatives banned by name ("never a mallet, hammer, pickaxe, sickle
or club"). Expect the full arc to blow the 64px window sideways on
~1-2 directions per character (65-70px measured) — the compact fallback
rung ("stubby... never reaching further forward than the knees", then
"tool head never passing beyond the elbows") recovers each for 1 gen.

**AUDIT THE STAGED FRAMES BEFORE THE FIRST COMPOSE** (the archer line's
efficiency lesson — the operator's standing order is to bank every
PixelLab win): compose failures surface ONE direction at a time in hash
order, so iterating compose→fail→re-roll→compose costs a full cycle per
offender. Instead, after staging run `span-report` (width) and
`top-report` (ground-anchored top overflow) across ALL 8 directions
FIRST, and fire every needed re-roll as ONE wave. Keep the helper
scripts' pose lists complete — span-report silently omitted 'fight' and
mis-blamed a width failure. BOW-CLASS LADDERS (archers, and any future
tall-weapon kind): raised-tip TOP overflow (~1/char, ne/n quadrant) —
"the bow tips NEVER rising above the top of his head", then "held
nearly horizontal, level between shoulder and waist" for a stubborn ne;
extended-draw WIDTH overflow (~1-2 dirs/char) — the proven
"elbows tucked to the ribs, the bow limbs never reaching far from the
torso" rung. COST TEMPLATE for a 3-pose military character (idle 8fr /
walk 12fr / fight 12fr, all 8 dirs): 25 master + 1 rotation + 24 anims
+ ~1.3 re-rolls ≈ 51 gens — the archer trio landed at ~152 total
against the villager program's ~148 PER character.

**ARMOR AND ARMS: PROMPT LANGUAGE THAT FAILED, AND WHAT WON** (the
barracks program — operator's standing order, bank every fight):
"muscled bronze cuirass" reads as BARE MUSCLED SKIN (a shirtless
bodybuilder in a kilt, two 25-gen batches lost to it); "blazon
stripes/bars in [the key blues]" can flood the WHOLE shield face blue —
which turned out to be a WIN, kept deliberately: a key-blue shield face
dyes whole per faction (the rival champion carries a red shield), the
strongest friend/foe read on the roster. Heroic-age bare-torso +
crested helm + greaves + faction shield IS a legitimate premier-soldier
read at 32px — the identity carriers are helm/crest/shield/sword, not
a chest plate. Melee fight-cycle ladders (all one-gen recoveries):
spear thrust width — "gripped at mid-shaft, the tip never further than
one arm's length"; sword/axe top — "the blade tip never rising above
the crest/cap"; the tool-VISIBILITY clause that fixed the mine pose —
"the [tool] head always plainly VISIBLE in front of the torso in every
single frame, never hidden behind the body" (absent-tool profiles and
behind-the-back carries are the same failure family as the mallet).

**THE SAPPER LINE'S THREE LESSONS** (cheapest program yet, ~44
gens/character): (1) A THIN TOOL DIES IN A NARROW ROTATION REF — the
L1 sapper's shovel haft faded out of its 27px-wide ref and two
rotations came back empty-handed; the recovery that WORKED was
re-describing the tool in every animation's action text ("the shovel
plainly present in every frame"), which restored it consistently
across all directions — cheaper than re-rolling rotations. (2) CRAFT
POSES CAN EACH FIT THE WINDOW AND STILL BREAK IT TOGETHER: feet-anchor
registration leaves each pose's tool leaning its own way, and the
per-direction UNION exceeds 64 even when every pose alone fits —
compute the union across ALL poses per direction before the first
compose (the span audit must list every pose the character ships).
(3) WORK POSES WHOSE STANDS ARE 4-EDGE ONLY ship the four cardinals —
the sim's stand-tile rule makes the diagonal facings unreachable, and
the anim bill halves.

**PIXELLAB OPS TRAPS (all hit in one session):** (1) the server DEDUPES
an animate_character call with an identical action_description — a
re-fire after a silent truncation returns "already queued or complete"
and renders nothing; VARY THE WORDING to force a real re-render. (2)
5-direction groups can silently truncate (arrive with 1-3 dirs at the
wrong frame count) — count frames in the bundle, never trust the job
list. (3) a character's `/download` bundle can serve a STALE zip while
the character itself already holds the frames — `get_character` lists
per-direction frame URLs (`animations/{animId}/{dir}/{n}.png`); download
those and inject them into a local bundle copy (finish-villager.ps1
`-LocalBundle`). (4) when duplicate animation names collide, the bundle
disambiguates folders as `{name}-{groupid8}` — which no longer matches
the `_{pose}[0-9]$` override regex; rename inside the local bundle.
(5) job slots cap at 20 across the account — two 8-direction groups fill
16, and the third call errors with "need 8 slots"; queue two groups,
wait, queue the rest. (6) v3 animation cost scales with canvas AREA:
1 gen/dir at 64px but 2 gens/dir at 96px — budget the 48-box kinds at
double.

**THE DOCK LINE: BOATS ROTATE LIKE CHARACTERS, AND THE SEA HAS ITS OWN
RULES** (first vehicle program, ~140 gens for four hulls):

- **v3 `create_character` rotation WORKS on a non-humanoid vehicle** —
  no skeleton assumption bit. The contract: a TRUE bow-on, south-facing
  reference plus "the hull pointing straight in the facing direction"
  in the description; all 8 views came back consistent on the first
  try. A double-ended hull (faering, knarr) is a free win: its e/w
  profiles cannot read as sailing backwards. `create_8_direction_object`
  was never needed.
- **Getting the bow-on ref**: `create_image_pro` RESPECTS "bow pointing
  south toward the viewer" (12/16 candidates complied); pixen drifts to
  a 3/4 SW beauty shot no matter what `direction` says. But a 1-gen
  `edit_image_pixen` "redraw the same ship seen bow-on, pointing
  straight south toward the viewer" CONVERTS a 3/4 master faithfully —
  cheaper than re-generating when the design is already right.
- **The model believes ships sail.** A furled-sail reference fights the
  prior: the rotator kept s/n furled (pinned by the ref) and sprouted a
  half-set sail on every diagonal — a sail that pops in and out as the
  hull turns. Either set the sail IN the ref (1-gen edit, then
  re-rotate) or accept the pop. The ref pins south; the description
  steers the other seven.
- **No water in the sprite.** Pro + "transparent background, no water
  around the hull" ships a clean hull; pixen ALWAYS bakes a water pool
  (asked for a thin foam ring, painted a lake) — strip it with a 1-gen
  edit: "remove the pool of blue water around the ship entirely... end
  the hull cleanly at its dark waterline." The dark waterline row is
  what seats the boat on the game's water — naval kinds skip
  `drawUnitShadow` (a ground ellipse under a hull reads as a sandbar),
  and on screen the hulls sit convincingly with no shadow at all.
- **A pixen edit does ONE thing.** "Furl the sail AND mount a cannon"
  landed only the cannon; the sail edit had to be its own call. Write
  single-instruction edits.
- **Idle is derived, never generated**: a boat's at-anchor bob is walk
  frame 0 plus the same frame lifted ONE pixel (shift UP, so the
  ground-anchor union never moves) — `finish-boat.ps1` builds it at
  stage time, $0. Boats also skip the idle dwell-warp in the renderer
  (a bob that plateaus reads as running aground) — R.unitSprite gates
  on Units.isNaval.
- **The registries split by DYE, not by job**: fishboat/transport/
  fireship ship UNDYED in UNIT_ART (one neutral sheet serves every
  owner — the Sea Folk's 'R' longboats ARE the transport, accepted and
  flagged); the bombard alone is faction-dyed in MILITARY_ART, and
  `unitArtKey` guards non-P/A owners from tunicOf's blue default
  (tests/naval-art.mjs pins all of it).

**THE SIEGE LINE'S FOUR LESSONS** (engines are boats that fight —
same rotate-a-vehicle pipeline, ~135 gens for four engines):

- **An 84-canvas pro batch can come back as a captioned VARIATIONS
  SHEET**: every candidate arrived labeled ("Standard", "No Crew",
  "Viewed from Behind") with the caption TEXT BAKED under the sprite —
  find the row-occupancy gap and clip the caption band before using
  any candidate. Unasked-for; assume it can happen to any pro batch.
- **A machine whose identity is its PROFILE dies bow-on.** Two edit
  attempts turned the trebuchet into a lifeguard chair — beam,
  counterweight and crew all gone; foreshortening has nowhere to put
  them. The rotate-from-3/4 path WORKS instead: feed the 3/4 master
  as the south ref with "pointing straight in the facing direction"
  and v3 normalizes the octants itself — no slot skew. Squat engines
  (catapult, ballista, tower) still convert bow-on fine.
- **A blurry ref ships a blurry SOUTH.** make-ref's bicubic UPSCALE
  (67px content stretched to 84) left the pinned s frame soft while
  the other seven re-rendered crisp, plus white rope streaks and a
  drifted red pennant. Fix at the master, not the rotation: a 1-gen
  pixen edit re-renders at a larger OUTPUT size crisp ("redraw the
  same X crisp and clean, filling the frame") and can fix pennant
  color and artifacts in the same pass.
- **Pennant dye is per-kind calibration**: the standard banner gate
  (B>R+40, B>G+25) missed the ballista's near-black navy (3,7,22) —
  snap-banner takes -DR/-DG overrides; loosen ONLY after a histogram
  proves nothing else in that kind's art leans blue. Engines ship NO
  idle sheets (a stopped machine holds walk f0 via the
  stationary-borrow rule) — delete the derived idle strips before
  install, and their fight ladders are the tool ladders: "the stone
  gone instantly and never drawn in the air" cures width blowouts
  (a drawn projectile IS the overflow), "nothing rising taller than
  the standing engine" cures walk-bounce top overflow.

**THE STABLE LINE: CAVALRY IS JUST A TALL CHARACTER** (~118 gens for
three mounted characters, ZERO window re-rolls — the cheapest military
line yet): horse-and-rider rotates from a bow-on ref54 exactly like a
footman (horses have a real frontal read — unlike a beam-machine, the
foreshortened view keeps head/chest/legs). Pixen draws cavalry
side-view no matter what `direction` says; the 1-gen "seen from the
front, facing straight south, the horse's head and chest nearest the
camera" edit converts faithfully. A pro cavalry batch can look
DISMOUNTED at thumbnail scale — all 16 were mounted bow-on at full
size; zoom before re-rolling. The zero-re-roll wording that landed
every anim first try: gallops get "hooves staying under the horse and
never reaching far out", lance/spear thrusts get the proven "gripped
at mid-shaft, the tip never further than one arm's length", mounted
bows get "limbs staying close in front of the chest, elbows tucked",
idles get "within the standing footprint". Cavalry deserves REAL idle
sheets (stamp, tail swish, head toss — 8 gens/char); finish-boat's
derived-idle step now fills only the gap, never clobbers a staged
real idle.

**THE SCALE PASS (operator rulings, twice in one day): READ RELATIVE
SIZE AGAINST THE CAST BEFORE SHIPPING A NEW CLASS.** The 32-box
cavalry shipped technically perfect and read as midgets on ponies
beside their own footmen; the 32-box catapult and ballista read as
toys beside the ships. The rebuild recipe is cheap and keeps the
approved designs: 1-gen pixen re-render of the SAME master at 96
output ("redraw the same X crisp and clean, larger, filling the
frame") → ref84 on 96 → v3 re-rotation → re-anim at 2 gens/dir →
compose Target 96 into the 48 box (~70 gens per kind). Watch the
re-render: it can DROP identity features (the catapult lost pennant
and crew; the ballista flipped to side view) — one corrective edit
each. The projectile ladder held again everywhere: "the bolt gone
instantly and never drawn in the air" fixed both ballista blowouts.
Sizing rule of thumb going forward: anything a person RIDES or
CREWS belongs in the 48 box; only the lone footman-scale kinds and
the swarm-count fishboat stay 32.

**⚠ POWERSHELL PIPELINE KILL (cost a broken install):** `script.ps1 |
Select-Object -First 4` STOPS THE SCRIPT after 4 output lines — the
snap pass silently processed 4 of 16 strips and the copy installed a
mixed raw/snapped set. Never pipe a working script through -First;
capture to a variable and slice that.

## THE BATTLE STRIPS: strike variants and deaths (build 160 — SHIPPED)

Every fighter carries up to two more strikes (`fight2`, `fight3`) and a death
(`die`) beside its shipped `walk` / `idle` / `fight`:
`assets/units/unit-{fileKey}-{dir}-{pose}.png`, the same square frames at the
same 2:1 density, asked for lazily the first time the character is drawn
(`Assets.BATTLE_ART`, js/battlefx.js). The rules the pipeline came to:

- **The SAME character, never a new one.** Each strip is PixelLab
  `animate_character` (v3) on the character that already ships (its id is in
  the art agents' brief), from its own rotation, so the helmet, the cloth and
  the weapon are the walk's. A fresh `create_character` is a different man.
- **Stood on the shipped feet** (`tools/battle-compose.py`): the generation's
  reference frame is registered on the shipped idle (else walk) frame 0 of the
  same facing by alpha IoU, every frame is cut into a square window with the
  shipped window bottom-centred in it (a bigger frame only grows up and out —
  a thrust, a body lying flat), and nothing sinks below the shipped ground
  line. 16 frames a strike (12 for cavalry), 12 a death (10 for cavalry).
- **The player's soldiers have 8 real facings; the barbarians, villagers and
  sappers 5 and a mirror** — a mirrored player soldier would swap his shield
  hand between poses.
- **No effects in the frames.** Every prompt ends "no motion trails, no
  effects, no blood"; the composer still sweeps pixels in colours the
  character never wears (`--clean`), and a slash that covers the body is a
  re-roll. The engine draws the blood, the dust and the flash itself.
- **THE DYE IS TWO EXACT COLOURS** (`tools/battle-palette.py`): a dyed
  character (soldiers, villagers, sappers) is recoloured at install by
  swapping `Assets.TUNIC_KEY` (#3f6d99 / #2c4e70) and nothing else. A
  re-animation brings back a ramp of near-blues the swap never touches — a
  red soldier would strike and die in a blue coat. The palette pass moves
  every saturated cloth blue onto the body or accent key by lightness (darker
  shade onto the character's own shade blues) and hair-close drift onto
  shipped colours; tests/battle-fx.mjs counts off-key cloth blue in every
  dyed battle strip. The barbarians take the drift snap alone (the Woadkin's
  paint IS blue). Run it after any compose.
- **The impact frame is decided by eye** (the spear fully out, the blade
  connecting, the arrow leaving the string) and kept in
  `tools/battle-impacts.json`; `tools/battle-tables.py --write [--reports DIR]`
  writes `Assets.BATTLE_ART` (a bitmask of the facings on disk per pose) and
  `BattleFX.STRIKE_AT` (the impact frame per facing) from the files. The
  engine lands that frame on the blow.
- **A death ends lying still** for its last 2-3 frames, no taller than two
  thirds of its first (the contract measures it); the engine holds the last
  frame on the ground for `BODY_S` seconds.
- A facing that would not come right after two re-rolls is DROPPED, not
  shipped: the engine falls back to the base strike or the procedural fall
  for that facing alone.
- The siege craters (`assets/fx/crater-{s,l}[-fire].png`) are PixelLab
  pixflux art on the soil and charcoal ramps; the procedural crater stands in
  without them.

## Villager tiers: the recolor law (settled BEFORE the art sprint)

Villager appearance tier derives from the owner's Town Center level
(`Assets.VILLAGER_TIER_BY_TC` — a table, so tiers may lag or lead later),
resolved per (faction, tier, gender) through `R.unitArtKey` → the ONE
sheet resolver. Files are authored NEUTRAL as
`assets/units/unit-villager-l{tier}-{m|f}-{dir}-{pose}.png` and installed
per faction with the tunic recolor baked once at load
(`Assets.loadVillagerArt` → `Assets.recolorTunic`).

**THE MECHANISM IS DESIGNATED PALETTE KEYS** (chosen over a mask layer —
which doubles the file count — and over per-color pre-bakes — 9 tunics
would ×9 it): the tunic in every hand-authored villager frame wears the
blue tunic's EXACT two-color ramp, and at install those two values (and
only those) are swapped to the faction's rolled ramp. Proven lossless
against the procedural cast itself before any art was generated:
recolorTunic(blue procedural sheet → red) is byte-identical to the
procedurally-drawn red sheet (tests/villager-tiers.mjs
`theRecolorIsLossless`).

**THE HARD AUTHORING CONSTRAINT this buys:**
- The tunic region is EXACTLY two flat colors: body `#3f6d99`, accent
  `#2c4e70` (`Assets.TUNIC_KEY`). No third shade, no gradient, no
  anti-aliasing into neighbors — a computed in-between shade will not
  recolor and will read as dirt on every non-blue faction.
- Those two hex values may appear NOWHERE else in the frame — never on
  skin, hair, tools, eyes or shadow. QC must verify exclusivity before
  install (count key pixels, eyeball where they sit).
- The tunic must wear this same ramp IN THE SAME ROLE across all six
  masters (3 tiers × 2 genders) — body as the garment's lit face, accent
  as its shade — or the recolor reads differently per tier.
- Generated art must be POST-PROCESSED to snap near-ramp pixels to the
  exact key values (the pipeline already snaps alpha hard-binary; the
  tunic snap rides the same pass). The composer's hard-binary-alpha
  contract also makes the recolor's canvas round-trip exact.

**THE CONTRAST DOCTRINE (character class — every animal, and the villagers
when their turn comes).** This is the rule that actually made the deer
work, and it is measurable, not taste:

- **The body sits WELL AWAY from the grass floor in value.** The painted
  floor is `#4d7c33`, luminance ~102, and the body's median luminance must
  land clearly off it — normally BELOW (the approved stag reads 24), so the
  animal is one dark mass against green. The first deer failed at 129 — 27
  above grass — and disappeared into the field. The cow is the one
  sanctioned LIGHT exception (operator call): a white coat far above the
  floor separates just as hard, and its unbroken dark outline is what
  holds the shape.
- **ONE HUE PER SPECIES, so the roster reads apart at a glance** (operator
  palette split): deer = russet brown · wolf = grey · boar = deep red ·
  cow = white · bear (the final animal, reserved) = dark brown. Never let
  two species share a hue family.
- **Near-white is rationed to a 1–2px specular on the SINGLE most
  structural element of the species** — antler beams, tusks, horn tips —
  and nowhere else. The failed deer's bone-white antler filigree carried
  five times the body's contrast, so the eye landed on speckle instead of
  a silhouette.
- **Legs minimum 2px with dark feet.** Thinner vanishes in the 2:1
  downscale and the animal floats.
- **A continuous dark outline all the way round — belly and legs
  included.** One closed shape is what reads at 32 world px; the villager
  has always worked because it is one dark mass with one outline.
- **The SILHOUETTE differentiates the species, never colour or detail.**
  Committed splits: deer = high antler crown; wolf = low and long,
  horizontal back, head at shoulder height, brush tail carried low;
  boar = front-heavy wedge, high shoulder hump falling to the rear, no
  visible neck; cow (an aurochs — dark, per the body rule) = tall level
  rectangle, squared muzzle, forward horns; bear = massive round-backed
  dome, high rounded shoulder, broad head carried low and forward, small
  round ears, no visible tail — read apart from the boar by sheer mass
  and the rounded (not wedge-shaped) back. Judge every new species as a
  black shape first.

**v3 BILLS ON THE PADDED CANVAS, NOT THE SIZE YOU ASK FOR.** `create_character`
returns a canvas ~40% larger than the requested size to leave animation room,
and `animate_character` charges `ceil(canvas² × frames / 65536)` per direction
against THAT number. The deer was quoted 2/direction from its requested 96 and
actually billed 4/direction from the padded 132 — **quoted costs run about 2×
low**. Estimate with the padded figure: `ceil((size × 1.4)² × frames / 65536)`.

## The anchoring rule (one rule, no per-building tuning)

Every PNG is drawn the same way (`R.blitBld` → `R.artRect`):

- **bottom-center** anchored on the building's footprint,
- scaled to **footprint width**, aspect ratio preserved,
- extra height **overhangs upward** — a tall roof rises above the tile.

A square image therefore fills its footprint exactly. Author art with the
building's *feet* at the image's bottom edge and the width matched to the
footprint; make the canvas taller when the silhouette needs headroom.
Supersampled masters (e.g. 256×256 for a 2×2 building) are correct and
encouraged — the renderer resamples from the master at every zoom.

The same rule follows the sprite everywhere it appears: burn/ruin variants,
fog ghosts, and the build menu icon (fit-within, feet on the floor).

## Optional sidecar (per-asset override)

```
assets/buildings/{id}-l{level}.json      ← beside the PNG, same name
{ "offsetX": 0, "offsetY": 0, "scale": 1 }
```

- `offsetX` / `offsetY` — fractions of the footprint (+x right, +y down);
  `0.1` shifts the art 10% of the footprint.
- `scale` — multiplier on the footprint-width fit.
- The file is **never required**; missing file = all defaults. It is only
  fetched for a PNG that actually loaded.

## Cache-busting

Every art URL carries `?v=` from `CFG.ART_V` (js/config.js). **Bump `ART_V`
when you re-upload a changed PNG under the same name**, or the Pages CDN keeps
serving the stale copy. Brand-new filenames don't need a bump.

## The `?dev=1` preview workflow

Open the normal site with `?dev=1` (e.g. `…/index.html?dev=1`). Without the
flag there is zero dev UI and zero behavior change.

1. **Drag PNGs anywhere onto the game window** — one or many at once. A file
   named to the convention takes its slot silently (case is normalized); any
   other name opens a picker listing every valid slot. Nothing is guessed,
   nothing silently overwritten.
2. Every matching building on the map redraws with the drop on the next
   frame, through the **same** anchoring path that ships — the preview is
   what you get.
3. The **ART DEV panel** (top-left) lists the overridden slots, with
   per-slot *revert* and *revert all* (back to the shipped state — the
   shipped PNG if one exists, else procedural).
4. **copy filename** — pick a slot, copy its canonical lowercase filename,
   and rename your file to it *before* committing, so a typo can never cause
   a silent procedural fallback.

Nothing uploads, nothing writes to disk, nothing commits: drops live in the
tab as in-memory object URLs and are gone on refresh.

## Shipping an asset

1. Preview it with `?dev=1` until it sits right (use the sidecar for nudges).
2. Rename the file with the panel's *copy filename* button.
3. Drop it into `assets/buildings/`, commit, push. That's the whole pipeline.
4. Re-uploading a *changed* file under the same name? Bump `CFG.ART_V`.

## Standalone props

Composited props that are not a building's own rectangle load from fixed
paths listed in `Assets.PROPS` (currently one: the hall's dooryard campfire,
`assets/misc/campfire-tc.png` → `misc/campfireTc`). Adding a prop key is a
one-line entry there — still no manifest.

## Origin Card icons: one PNG per motif

```
assets/icons/cards/origin-{motif}.png  256×256, true alpha (palette PNG + tRNS)
assets/icons/cards/trial-{mode}.png    256×256, the three trials (calm, moderate, hard)
```

The origin set is the 128px masters doubled by ImageMagick's Scale2x
(`-define magnify:method=scale2x -magnify`: the stair-steps halve and round,
every colour is the master's) and written as lossless palette PNGs (checked
pixel-exact). The trials were drawn at 256 (PixelLab pixen, `no_background`,
one generation each, the origin rules below). None is probed at boot: the
trial screen fetches its three, the draft asks for the three it dealt
(`Assets.wantOrigins`). The 128px masters stay in git history at
`assets/icons/origins/`.

`{motif}` is a `Cards.DEFS` motif key (hearth, spears, rider, … — 26 today),
**derived from the card table, never hand-kept** — a new card gets a slot for
free. A hit installs into the `ui/card/<cardKey>` slot of every card wearing
that motif, which is exactly what `Cards.drawMotif` already prefers over the
procedural 64-grid drawing — so the draft screen and the rival reveal take the
image with zero code at the call sites, and a 404 keeps the procedural motif.
Same lowercase rule, same `?v=` cache-buster (bump `ART_V` on a re-upload
under the same name).

Authoring rules (these are ICONS, not buildings): flat frontal view, zero
perspective, no ground plane or cast shadow, one bold centered silhouette
(max ~3 elements), nothing touching the canvas edges, hard-edged shading with
3–5 tones per material, thin dark outline, the low-saturation earthy palette
(pale timber, thatch gold, fieldstone grey, dark chocolate), and it must read
at the 64px the card shows it at. Hard alpha only — no anti-aliased fringe,
or it halos on the card's wood panel.

The shown size stays the CSS size. On the trial and origin cards the canvas
is FITTED (`CardFace.fitCanvas`: backing store = CSS box × devicePixelRatio)
and `CardFace.fitDraw` draws the 256px art nearest-neighbour up and smoothed
only on a shrink; any other canvas adopts the image's NATIVE size as its
backing store, as before. Cards draw ONCE into DOM canvases,
so a late-decoding icon repaints any dealt card through the `_cfCardKey`
stamp (`Assets.setOriginArt` walks them). Contract: the 1d section of
`tests/art-pipeline.mjs`, plus a node-side completeness check that every
motif named in js/cards.js ships a well-formed 128×128 true-alpha PNG.

A contact sheet of the whole set lives at
`assets/review/origin-icons-sheet.png` (untracked — `assets/review/` is the
local review harness).

## Guide page icons

```
assets/ui/guide/{key}.png              128×128, true alpha
```

One per Guide swipe page (`#howPanels` in index.html — campfire, hall,
gather, wheat, cards, wolf, arms, horn, tower, ship, banner, laurel today).
Referenced by plain `<img>` tags, shown at 96px with `image-rendering:
pixelated` — no loader, no manifest; a new page is an `<img>` + a PNG.
Authored to the SAME rules as the Origin Card icons above (flat frontal,
centered single silhouette, hard alpha, thin dark outline, the earthy
palette) — PixelLab pixen, `no_background: true`, one generation each.

## The HUD's pictures (assets/ui/hud/, build 214)

```
assets/ui/hud/res-{food,wood,stone,gold,pop}.png    128×128, PNG8, hard alpha
assets/ui/hud/day-{sun,moon}.png                    the day plate, by day and by night
assets/ui/hud/{map,cards,build}.png                 the top bar's buttons and the BUILD button
assets/ui/hud/army-{foot,bow,horse,ship}.png        a saved army's banner, by what it mostly is
assets/ui/settings/tab-game.png                     the one menu's Game tab and PAUSED emblem
```

The operator's ask after a player's critique: "make the icons for the
different resources unique to our game, don't reuse any emojis… quality
pixel count so it's easy for the player to visually see what each resource
is". Made with PixelLab, one subject each, flat frontal, a single centred
silhouette with a thin dark outline in the earthy palette, then reduced to a
palette PNG with hard alpha. They are CHROME: drawn at or under their pixels
on a 3x screen — 128px shown at 42 CSS px at most (the bar's goods 20-30px,
the BUILD hammers 40px), smoothed down by the browser, never blown up. They
are referenced by markup and code with a hand-kept `?v=1`; a picture redrawn
under its name steps that number wherever it is written (index.html, ui.js
`HUD_ART`, deckui.js). A good in a line of text wears the same picture (the
`.ri` box), so a price reads in the bar's own goods everywhere.

**Build 215** redrew two of them under their names and added one:
`res-gold.png` is a single gold coin with two stacked behind it (the operator:
"maybe just go to like a single gold coin… shrink that down"; now `?v=2`
wherever it is written), and the BUILD button is `build-medal.png` — a gold
medallion round crossed hammers, 256px PNG8 shown at 84 CSS px (the button
lays the word on the build banner's ribbon across its foot; `build.png`
stays for the panel-folded states).

## The build menu's own pictures (assets/ui/build/, build 215)

```
assets/ui/build/{key}.png          house barracks farm lumber quarry lodge tower
                                   stable range siege sapper warcamp trade dock
assets/ui/build/{key}-l{n}.png     road-l1..3, wall-l1..3 — by the tier it would be raised at
assets/ui/build/wonder-{m}.png     henge colossus moai pyramid obelisk temple
                                   sphinx flame totems sundial — the monument this run rolled
```

The operator: "create a stylized image for each of the buildings… doesn't have
to be the actual image that is built in the game, we want it to look close. We
don't wanna bait and switch the player… 25% more stylized, 25% nicer". So each
is a small DIORAMA of the shipped building — the building on a thin oval island
of grass, seen from the same high front camera — made with PixelLab
`create_image_pro` at 128×128 with the shipped PNG as the REFERENCE (from the
live site's URL: uploads are refused here) and `assets/ui/hud/res-wood.png` as
the style image (outline, shading, detail), so the set reads as one family with
the HUD. Pick the candidate closest to the building as it stands in the game —
the same roof, material and silhouette — and never one with flags, banners or
torches the building does not carry. Then Scale2x (ImageMagick `-define
magnify:method=scale2x -magnify`) to 256px and `-colors 255 PNG8:` with hard
alpha. Shown at 50-60 CSS px. A picture redrawn under its name steps
`UI.MENU_ART_V` (js/ui.js). A key with no file keeps the live sprite.

## Win / loss screen art

`assets/endgame/{win|loss}/{calm|moderate|hard}/{n}.png` — full details and
what to author in `assets/endgame/README.md`. One bucket per (outcome,
difficulty) pair, six total; drop as many numbered PNGs (`1.png`, `2.png`, …
up to `Assets.ENDGAME_MAX`) into a bucket as you like and one is picked at
random each time that screen shows (`js/defeatart.js` / `js/victoryart.js`).
Probes cascade like ground art — `1.png` first, `2.png` only once `1.png`
hit. Difficulty is derived from `CFG.MODES`, never hand-kept.

The built-in painted scene for each of the six buckets is also just ONE
fixed look now (no landform, no time-of-day roll, no random scene pick) — a
supplied picture replaces it outright; an empty bucket leaves it standing.

**Not wired into the `?dev=1` live-preview panel** — that panel only lists
the `{id}-l{level}.png` / `camp-{tribe}.png` building slots. Preview an
endgame picture by dropping the file into `assets/endgame/…/` and reloading.

## The card announcement (assets/cards/intro/)

The four screens `js/cardintro.js` shows the first time a device opens the
game with the deck on (tests/card-intro.mjs). ONE picture ships for it,
fetched only when the announcement opens:

| File          | Native  | What                                                    |
| ------------- | ------- | ------------------------------------------------------- |
| `dusk.webp`   | 1376×768 | the valley at dusk with its campfire, behind the panel's own dark — the 688×384 master (`assets/masters/cards/intro-dusk.png`) through Scale2x, twice its pixels |

The dusk valley took the title glen (`assets/ui/title-bg-wide`) as its
style reference, never its daylight; it is scaled to cover the panel and
darkened by a gradient laid over it, drawn smooth, since a soft backdrop
reads as depth behind sharp cards. The card faces are `Deck.face` (the real
catalog paintings and frames) — on the prizes screen too: the Kraken's
Call and Dragonfire paintings already show their beasts, so nothing is
drawn over or behind those two cards but their tier's light.

**THE CHROME IS DRAWN, NOT BLOWN UP** (operator ruling: the world's art —
terrain, buildings, units, the painted backdrops, the card paintings — is
pixel art; UI chrome is never chunky). The ribbon, the gold corners, the
laurels, the victory and defeat emblems, the deck, the tier gems and the
deck-to-hand trail are SVG built in `CardIntro.SVG` and handed to CSS as
data URIs, so each is drawn at the device's own resolution at whatever
size the layout asks for. They replaced five PixelLab PNGs (`corner`,
`ribbon`, `laurel`, `win`, `fight`, 64–160px) that were drawn up to 4.4×
their pixels and read as chunky on a 3× phone. The house look of the
vectors: burnished gold banded like struck metal (`SVG.gold`, the light
from the top left) over a dark bed line and under a hair of light — the
engraver's line; leaves lit along one half and shaded along the other with
a cut midrib; navy cloth with gentle folds, a crisp gold rim and stitching
on the ribbon; tier gems cut in four facets and a table from the tier's own
colour. The lettering (CARDS, the headings, the copy, the ribbon's words)
is the menu face, Cinzel, in CSS — crisp at any size, never a picture of
words. **The rule is measured** (`theChromeIsDrawnAtTheDevicesResolution`):
a raster piece of chrome must hold 3 image pixels per CSS pixel, a vector
passes, and nothing is drawn `pixelated` or crisp-edged — so new chrome
art for this screen is either a vector or a PixelLab image at 3× its CSS
size, looked at full size before it lands.

## The night title (assets/ui/title/)

The staged title's backdrop (js/titlescreen.js, tests/title.mjs): the reward
screen's valley — the roundhouses in their palisade, the hall on its rise,
the pines, the mountains — on the night before the dawn, the clan at its
fire and a comet over the hall (the deck's Starfall, the one hint of the
cards). Two files, laid by the boot block on the splash and the title alike:

| File               | Native  | Shipped                              | What |
| ------------------ | ------- | ------------------------------------ | ---- |
| `night-wide.webp`  | 688×384 | Scale2x, then 2× nearest, lossless, 2752×1536 | any landscape window (a phone on its side too) |
| `night-tall.webp`  | 384×688 | Scale2x, lossless, 768×1376          | any portrait window |

each with a `.jpg` at the same size behind it; the native masters live in
`assets/masters/title/`. Made with PixelLab `create_image_pro` at the
native sizes, the reward backdrops as STYLE masters (`win-wide` /
`win-tall`, `style_copy` outline/detail/shading — never their palette:
this is night), and the layout asked for in words: the middle calm and
dark, the life at the edges, the fire below the menu on a phone. The
model's skies come back blotched with ghost shapes; the tall's was
repainted as clean bands of its own three sky colours (stars and the comet
kept pixel for pixel), the wide's dark ink blots filled from the sky
around them. Shipped at TWICE the master's pixels (operator, 2026-10-28: "a
slightly higher pixel count backdrop… we don't want to lie about the game
quality"): ImageMagick's Scale2x (`convert night-wide.png -define
magnify:method=scale2x -magnify`) halves and rounds every stair-step from
the master's own 50 colours and paints nothing new — PixelLab's scenes stop
at 688×384, which is why the upscale is ours. The wide is then doubled
nearest-neighbour, so the browser only ever takes the last step: nearest-neighbour where a 2×/3× screen shows it
at or above its pixels, smoothed on the way down on a 1× desktop
(`Boot.t2fit`). The fire's light and the comet's glint are placed by
`TitleScreen.ANCHOR` — fractions of the master, read off its brightest
pixels — and the contract reads them back off the shipped files, so a new
night must bring new anchors. URLs carry a hand-kept `?v=` equal to
`CFG.ART_V` (they are built before any script file parses).

## Formation art: multi-tile pieces over terrain REGIONS

```
assets/terrain/formations/{terrain}/{terrain}-{W}x{H}-{shape}-{letter}.png
e.g.  assets/terrain/formations/mountain/mountain-4x3-ridge-a.png
```

The per-tile override below scales ONE texture to ONE tile — the wrong
primitive for a landform spanning 6×5 tiles. Formation art is the right one:
contiguous same-terrain regions are flooded (the shoreline tracer's own
flood), and hand-drawn PIECES are packed over each region by a deterministic
solver. Generic over terrain — mountains are the first consumer; forest, ore
and future terrain can join by shipping a catalog. `js/formations.js` owns
regions, the solver and drawing; `js/assets.js` owns loading.

**The filename carries the truth.** All lowercase. `{W}x{H}` is the ground
footprint in tiles. Image width MUST equal `W × 128` (`Assets.FORMATION_PX`;
a lying width is refused with a console warning — it would claim the wrong
ground). Image height MAY exceed `H × 128`: the excess is upward overhang —
peaks rising north of the footprint — and the bottom edge is the baseline.
`{shape}` is a free word (`ridge`, `peak`, `crag`, …); `skirt`/`talus`/
`scree`/`taper`/`edge` mark EDGE pieces the solver prefers at a region's
boundary so a massif tapers into the grass. `{letter}` separates variants.
Optional sidecar `{same-name}.json` beside the PNG — `offsetX`/`offsetY`
(footprint fractions) and `scale`, the building sidecar's exact shape.

**Discovery is a known stem list, not a manifest**: `Assets.FORMATION_CATALOG`
lists the stems per terrain (filenames only — footprint, shape and mask are
all derived from the name and the pixels). A 404 is a piece that does not
exist yet, never an error; a partial catalog covers what it can and the
procedural drawing fills the rest. `?v=` cache-buster as everywhere.

**The coverage mask comes from the ALPHA CHANNEL — never hand-authored.** On
decode the bottom `H × 128` band is downsampled to a W×H grid; a cell counts
as covered when its mean alpha coverage exceeds `Assets.FORMATION_MASK_MIN`
(0.35). An L-shaped or tapered massif therefore packs as its real shape, not
its bounding rectangle. (On `file://` the pixels are taint-locked and the
mask degrades to the full rectangle; `?dev=1` drops use object URLs and keep
real masks.)

**Placement is derived, never persisted.** The solver is seeded from
(S.seed, region signature): the same map packs the same pieces on every
reload and across save/load, and nothing about it enters a save file.
Greedy largest-first with a seeded tie-shuffle, no same-variant adjacency
where an alternative fits, skirts at the boundary, 1×1 pieces for leftover
tiles, and a hard attempt bound that fails SOFT to procedural (logged). An
edit re-solves ONLY the region whose signature changed — cached solutions
keep every other region exactly as it was.

**Drawing**: bottom-anchored at the footprint, `128px → one tile`, aspect
preserved, smoothing off, pieces within a region in ascending baseline
order (southern pieces overlap northern ones). Two consumers:

- **generic layer** — each region composes into one canvas, blitted right
  after the terrain cache: above the ground, below bridges/buildings/units,
  and under the fog (regions are read from `seenTerrain`, so an unexplored
  massif places nothing at all). Upward overhang is CAPPED at 1.5 tiles
  here (`FORM.OVERHANG_MAX`), and units always draw over the art.
- **mountains** — pieces feed `R.buildMtnLayer` as row strips instead, so
  formation mountains keep the shipped occlusion (a unit behind a ridge is
  hidden; the strip interleave in the unit pass is untouched). Overhang is
  NOT capped there — strips occlude honestly. Mountains use the 'region'
  fallback policy: a region the solver cannot FULLY cover keeps the whole
  procedural extrusion, because that extrusion is ONE object and cannot mix
  with pieces. (Per-tile terrains default to the 'tile' policy: art covers
  what it can, leftover tiles keep their sprite.)

**Gameplay safety is pinned, not promised**: the system writes to no map
array and flips no rule answer — tests/land.mjs §17 measures map-array
signatures, rule answers and the terrain cache byte-for-byte with
formations on vs off, determinism across reloads, full coverage, no-spill,
the single-region re-solve (<5ms) and 404 tolerance; tests/art-pipeline.mjs
§1e pins the convention, the alpha mask, width validation and the ?dev=1
drop path.

**A NEW terrain joining the system** needs: a directory + stems in
`FORMATION_CATALOG`, and — for terrains whose tile sprite paints the
resource itself (forest canopies, ore boulders) — a floor-only branch in
`R.drawTile` so the baked sprite does not show through the piece's gaps
(mountain already paints floor-only; that is why it consumes formations
cleanly). Watch total canvas memory for large-coverage terrains: each
region holds a bbox-sized canvas.

`?dev=1` is the formation WORKBENCH — the artist's whole loop without a
commit. A convention-named PNG takes its slot silently (and needs NO
catalog entry — preview a brand-new stem before it is listed), by
drag-drop or by the panel's **load PNGs…** button (mobile Safari has no
drag-drop; the button is how you author from a phone). Every drop leaves a
plain-words contract report in the panel — accepted or refused: a width
that does not match the name's footprint is refused and told why; cells of
the footprint under the mask threshold are listed per cell with their
painted percentage ("those tiles will show bare ground under the art").
The **coverage grid** checkbox draws the derived per-cell mask over every
placed piece (green = claimed, red = footprint the alpha did not earn).
**pin** on a formation row force-places that piece onto the LARGEST
mountain region on the current map, solver bypassed — a 5×4 range is
otherwise unviewable on a map of small crags; unpin or revert restores the
solver's own placement. Per-slot revert and revert-all as everywhere.
Dropped pieces re-solve and repaint the affected regions immediately.

**conform raw PNG…** turns art of ANY size and filename into a
contract-true piece, phone-first, no image editor: pick the file, choose
the footprint (W×H, 1–24 each — the target width W×128 and the overhang
implied by the source aspect are shown live), and dial the DENSITY — the
source is nearest-downsampled to N art-pixels per tile and
integer-upscaled back onto the 128px/tile grid, so external fine detail
becomes honest chunky pixels instead of noise at map zoom. N is a divisor
of 128 (8/16/32/64/128; **32 is the game's own density** — one art pixel
per map pixel at base zoom — start there and dial by eye against the
trees and units). A flat corner-colour backdrop can be keyed off
(suggested automatically when the corner is opaque); transparent margins
are trimmed, and the trimmed bottom edge IS the baseline — drawn in gold
on the live preview, which pins the conformed piece on the largest
mountain region and re-runs on every control change, coverage grid
toggleable. Fields for {shape} and {letter} name the export, and
**download PNG** saves `mountain-{W}x{H}-{shape}-{letter}.png` at exactly
W×128 wide, ready to commit. The filename remains the only source of
footprint truth — the tool only produces files that tell it.

## Ground COVER art: the wild grass and its tended cut

    assets/terrain/cover/{terrain}/{slot}.png        (all lowercase)
    e.g.  assets/terrain/cover/grass/wild.png

The per-tile ground art below replaces the FLOOR; cover art replaces what
GROWS on it (`R.grassCover` — the wild sward layer, and the kept verge a
standing building derives around itself). Terrain-generic by convention,
but only `grass` is probed today (`Assets.COVER_CATALOG`).

**Three slots, three separate files**: `wild` (the open meadow's swards),
`kept` (the cropped tended cut inside a building's verge), `accent` (the
rare seed-head overlay, wild ground only). A partial set is fine — supply
`wild` alone and the other looks stay procedural; a 404 is the default
state, never an error.

**A file is a horizontal strip of 32×32 frames, one CLUMP per frame** —
width a multiple of 32, height exactly 32, native density (32 art px per
tile, no exceptions), the clump bottom-anchored in its frame and its ink
**wider than it is tall** (a taller-than-wide frame is dropped at install —
the sapling trap binds art exactly as it binds the procedural sward). The
install measures each frame's opaque box and `R.grassCover` draws it
bottom-anchored on the foot of the procedural sward it replaces — same
jittered anchor, same count, same gates — so **art changes what a sward
looks like and never where it grows**. More frames in one file, or more
files via the `-2`/`-3` cascade, and the picker hashes over all of them.
**Alpha must be HARD BINARY** — the install snaps A<128 → 0, else 255,
because the cover bakes into the terrain cache, whose exact repaint
discipline is built on opaque idempotent restamps. Palette-snap every clump
to the grass ramp before it ships (`reduce_colors` with the ramp as the
palette image) so art never introduces a green the tone field does not
already speak. Bump `CFG.ART_V` when re-uploading under a name a phone has
cached.

**`?dev=1`**: drop a file named `{terrain}-{slot}[-N].png` (e.g.
`grass-wild.png`) and it installs live through `Assets.setCoverArt` — the
shipping path. The CONFORM tool has a `grass cover` target: any-size art is
keyed, trimmed and gridded to a W-frame strip, previewed live on the real
meadow, and downloads under the drop-convention name.

Where the art appears is still the PROCEDURAL layer's decision — the macro
richness field, the clump gate, the taming mask. Supplied art changes what
a sward looks like, never where grass grows; bald ground stays bald.
Contract: `tests/wild-grass.mjs`.

**THE FIRST ART PASS LOST TO THE PROCEDURAL SWARD, blind, at every gate
(2026-09-01, 161 generations).** Recorded so nobody pays for it twice:

- `create_1_direction_object` at ≤42px returns 64 candidates per call — the
  candidate-grid trick works, and the packs were handsome on the sheet
  (wild tussocks with straw and seed heads, tidy kept hedgelets, muted
  bloom clusters). Style images must be ≤42px too, or the pack drops to
  16; a base64 style image over ~500 chars was truncated in transit.
- **A 40px canvas gets FILLED**: every wild clump came back 31–34 wide ×
  31–37 tall — taller than wide, the sapling trap. A "squat, bottom third
  of the frame" prompt fixed the aspect (32×16) but not the size.
- **Scale is the killer, not style.** The procedural sward is 4–9 art px
  wide; the smallest usable authored clump (24px canvas) is 17×17 and a
  squat one is a full tile wide. Drawn at the sward's own count (up to
  seven a tile) the meadow became a carpet of distinct objects — the
  object-count failure the doctrine names — and the straw ones fought the
  berry bushes for the eye. Procedural 8/10 vs art ~5/10 at 1.5.
- Kept hedgelets (18×10, uniform) read as shrubs, not cropped pasture; the
  procedural tidy lattice + lush wash won. Accent art only rides art
  clumps, so it was moot once wild lost.
- If this is ever retried: author at the sward's scale (an 8–12px clump on
  a 16px canvas — the style image must be 16px too), or accept that art
  on this layer is a different feature (a rarer, larger "landmark tussock"
  at decal density, not the sward).
- **Know the seat before you diagnose the sward.** Grey "slabs" beside a
  test house on `refresh-ab` were chased through the cover art and then
  the parched swards for an hour; they were the relic placeholder
  (`S.relic`, `Relics._placeholder` — worked stones half-sunk in old
  ground), because the seed's ruin site sits at (41,9), right where the
  house went. Sample the canvas pixels and match them to a palette ramp
  (`ART.PALETTE.stone` here) before touching any grass code; and check
  `S.relic` when something un-grassy appears near the start.

The engine door stays: `assets/terrain/cover/grass/{wild,kept,accent}.png`
installs exactly as documented, one clump per frame, and a future set
that beats procedural blind ships with a `CFG.ART_V` bump and nothing else.

## Ground art

`assets/terrain/{name}.png`, plus `{name}-2.png`, `-3` … for variants.
`{name}` is the terrain's own name in lowercase, derived from the `T` enum by
`Assets.terrainName` — never a hand-kept list, so a new terrain gets a slot
for free:

    grass  forest  water  hills  fertile  stumps  pebbles  barren
    ruin   mountain  trench  moat  mound  goldore  camp

**One file is enough.** Supply `forest.png` alone and every forest tile wears
it; add `-2`/`-3` and the map picks between them by the same tile hash the
procedural variants use, which is what stops a supplied set reading as
wallpaper. Probing cascades — only the blanket is tried for each terrain at
startup, `-2` only once the blanket loaded — so a bare repo pays 15 requests.

**Any size.** 32, 64, 128; it is scaled to the tile with smoothing off, so a
larger tile just carries more detail than the grid.

**Resource tiles want a TRANSPARENT floor.** forest, hills, fertile, stumps,
pebbles, goldore and mountain are painted OVER the grass floor — draw the
trees/rocks/crop and leave the ground clear. grass, water, ruin, barren,
trench, moat, mound and camp are full-tile.

**Replacing `grass.png` changes the floor under every resource too.** That is
deliberate and the only way the two stay seam-free.

### What the engine adds on top of your tile

Supplied ground is not stamped raw — it receives the same treatment the
procedural ground gets (`tests/land.mjs` pins this, because it is the
regression most likely to slip through):

- the **tonal layer** — broad seeded blotches, quantized to hard steps
- **contextual shade** — under wood, at crags, inland of water
- the **decal scatter** — flat, ground-level things on open grass (tufts,
  clover, flowers, pebbles, twigs, scuffs); ferns and leaf litter only in the
  one-tile undergrowth fringe beside real forest; reeds only by water. Nothing
  with a trunk or a canopy stands in open meadow. Turn the whole layer up or
  down with `LAND.DECAL_DENSITY`, and widen the bare ground between patches
  with `LAND.DECAL_GATE`
- **irregular edge fringes** where your terrain meets another
- **the traced coast** — shelf, foam, beach and rocky shoal where it meets
  water (see below)

So author a FLAT, even tile. Do not bake lighting, blotches or scatter into
it: the engine's layers will land on top and the two will fight. Tunables for
all of it live in the `LAND` block at the top of `js/render.js`.

### The coast is not made of tiles

Worth knowing before you draw a `water.png`, because it is the one layer that
does not follow the grid at all.

The waterline is **traced**, not banded per tile. The engine floods the water
into connected REGIONS, walks each region's boundary into closed polygons
(an outer shore and every island's shore come out separately), smooths them
with Chaikin corner-cutting at a scale **larger than one tile** — which is
what turns a 45° staircase into a sweep — and then displaces the result with
fine world-space noise, which is what stops the sweep reading as a clean
vector arc. Both halves are needed; either alone looks wrong in its own way.

Everything you see at the water's edge is then **offset from that curve**: a
stack of translucent shelf bands reaching into the water, a foam lip, the
beach, and wet dark rock with scattered stones where the land behind it is
hills, mountain or pebbles. So a supplied `water.png` supplies the BODY of
the water; the edge treatment is drawn over it from the curve and is not
something a tile can carry. A supplied land tile is likewise unaffected —
the beach lands on top of whatever you drew.

**The body has depth** (the Water & Shoreline Overhaul, Part 0 — it
replaced LAND_REFRESH Phase 1's four bands, which read as four flat
colours). Inside that curve the water is painted in **fourteen hard steps**
of the `deep` ramp in `js/artstyle.js` — sand showing through at the
waterline, clear turquoise, teal, the body blue, steel, navy, a heart —
from a baked distance-to-land field (a chamfer distance, so its contours
are round). The shore steps are absolute, a quarter tile apart, so even a
pond shows three or four; the deep steps are fitted to each MAP's own
deepest water, never per region, so the heart appears in the largest body
at every map size and a sea does not flatten into one navy. Every step edge
is sampled bilinearly, pushed about by world-space noise and stippled at the
seam, so none can follow the tile grid (ARTSTYLE rule 5 as amended: many
steps and dither, never a gradient). A **shore shadow** — a darker,
dithered band on the water side of every bank — is what makes the banks
read as having height, with an optional lit lip on the sun-facing land
side. A moat is pinned to the shore step so a dug channel meets the lake's
own rim with no seam. `DEPTH_AMP 0` is the old flat body byte for byte. A
supplied `water.png` replaces the whole body, steps included. And the surface LIVES
(1b–1d, frame time, viewport only): the waterline laps — a 1px broken foam
line creeping along the traced shore, drawn as cached 1px points rather
than a dashed stroke, which a software rasterizer pays three times over —
a fish that jumps rises in an arc
and splashes down with the bombard's own ripple ring, and the drifting
sparkle brightens and warms at golden hour. All of it is dials in the
`LAND` block and can be turned to 0.

None of this touches tile DATA. Where a boat may sail, where a dock may
stand and which way it faces, where a villager may fish, what is passable —
all of it still reads the tile grid, so the painted waterline is free to cut
inside a tile without any rule noticing.

**Only NATURAL ground raises a shore, on both sides of the waterline.** Land a
sapper reclaimed out of the sea gets no beach, and a MOAT — a ditch cut with a
spade and then flooded — raises none of its own either. So a channel dug into
a lake reads as one continuous body of water with the lake: same blue end to
end, no rim of sand between them. A supplied `moat.png` therefore never has a
beach drawn against it, and a `water.png` loses its edge treatment along any
stretch where the water on that side is a moat. Both fade in and out along the
curve rather than switching at a tile, so the lake's beach dies away as it
runs into the cut.

Tunables, all in the `LAND` block:

| symptom | dial |
|---|---|
| the coast still steps at 45° | raise `SHORE_SMOOTH` |
| the coast reads as a clean vector arc | raise `SHORE_NOISE` |
| the wobble is too fine / too coarse | `SHORE_NOISE_F` |
| the shallows are milky, or read as rings | `SHELF_ALPHA`, `SHELF_STEPS` |
| the shallows reach too far out | `SHELF_REACH` |
| beaches too wide, or never pinch out | `SAND_MAX`, `SAND_MIN`, `SAND_FREQ` |
| the rocky coast reads as an inked outline | lower `SHOAL_ALPHA` |
| shore stones look like beads on a string | raise `SHOAL_GATE`, lower `SHOAL_FREQ` |
| too many / too few shore stones | `SHOAL_STONES`, `SHOAL_STEP` |
| the shallows look barren on a rocky coast | raise `LIFE_CHANCE` |
| kelp and coral look evenly sprinkled | raise `LIFE_GATE` |
| the water is one flat blue / a lake has no depth | `DEPTH_AMP` (0 = the old flat body, 1 = the full `deep` ramp) |
| a pond shows too few steps / the shore steps are too coarse | lower `DEEP_SHORE_STEP`; `DEEP_SHORE_END` is where the fitted deep steps take over |
| the heart never appears / a sea flattens into one navy | `DEEP_TOP_K` (share of the map's deepest tile the last edge sits at), `DEEP_TOP_MIN` (a map of ponds shows no heart below this) |
| a step edge reads as a ring or a staircase | raise `DEPTH_WANDER`, `DEPTH_DITHER` (keep it under half a shore step); lower `DEPTH_WANDER_F` for a slower wander; `DEPTH_SUB` for finer cells |
| the shallows read as a resort / the ramp is too loud | `DEEP_SAT` (saturation of every step), `DEEP_LIFT` (lightness nudge) — identity at 1 / 0. The ramp itself is muted by construction; these are the pull-backs |
| the depth bands show their seams | `WATER_FADE`: 0 hard steps + stippled seams, 1 the same steps under a full-width ordered dither, 2 a continuous OKLab fade (rule 5's one sanctioned continuous surface — the water body only) |
| a small body runs the wrong share of the ramp | `POND_BAND` (tiles of depth a body needs to keep the full run; shallower bodies compress in proportion) |
| the pale end should be tealer / bluer | `DEEP_ALT` (0 = `deep`, the shipped bluer anchor; 1 = `deepAlt`, the tealer one) |
| **every shoreline shelves at the same rate / a uniform ring at min zoom** | `SLOPE_VAR` (how much the slope varies from coast to coast), `SLOPE_FREQ` (how far a coast keeps its character) — 0 restores the plain distance field |
| the open water wants bars, tongues and pockets | `BAR_AMP`, `BAR_FREQ`; `SLOPE_HOLD` is how far from the waterline both fields fade in |
| a fishing shoal is invisible on the map | `SHOAL_BAR` (tiles of shallowing at a shoal), `SHOAL_BAR_R` (how far the bar reaches) |
| pale rounded patches float in open water | that is the SWELL, not a shoal: raise `SWELL_GATE` so only the crest line catches light, and lower `SWELL_LIFT` / `GLINT_LIFT` (ramp steps, never a colour of their own) |
| open water wants the old tonal blotches back | `WATER_WHISPER` (0 = off under the ramp; they read as smudges over the dark steps) |
| the banks read flat / no sense of height | `SHORE_SHADOW` (the dark band on the water side — OFF by default: it cut the shallows off from the beach), `SHORE_SHADOW_W`, `SHORE_SHADOW_STEPS`, `SHORE_SHADOW_SUN` |
| the sun-facing banks want a catch-light | `SHORE_LIP` (0 = off), `SHORE_LIP_W` |
| the jumping fish is too small / too big | `FISH_SIZE` (whole tiles only, or the pixels go soft), `FISH_RISE`, `FISH_TIME` |
| the waterline does not lap / laps too loud | `FOAM_LINE` (0 off), `FOAM_PULSE`, `FOAM_SPEED`, `FOAM_MINZ` (the zoom it starts at), `FOAM_DOTS` |
| the fish flash instead of jumping | `FISH_TIME` (0 = the old flash), `FISH_RISE` |
| golden hour leaves the water dull | `SPARKLE_GOLD` |
| a decal still reads as an object | raise `DECAL_MUTE` |
| the ground looks busy rather than deep | lower `DECAL_DENSITY`, raise `DECAL_GATE` |
| impassable ground does not announce itself | raise `BLOCK_SHADE` |
| the map looks blotchy | lower `BLOCK_SHADE` |
| the meadow is threadbare / a carpet | `GRASS_DENSITY`, `GRASS_GATE` (the bald share), `GRASS_MAX` |
| the lush valleys do not read as valleys | lower `GRASS_MACRO_F` (bigger patches), raise `GRASS_GATE` |
| the kept verge is not visibly kept | lower `KEPT_DENSITY`; `TAME_R`, `TAME_WOBBLE` for its reach and rag |
| the flatten on build is too quiet / too loud | `TAME_LOUD` (0 silences the debris, 2+ is unmistakable) |
| the kept verge stops at a ring / is not lush enough | `KEPT_SOFT` (tiles of fade), `KEPT_TINT` (the green wash) |
| the wild is not wild enough / reads as scrub | `GRASS_TALL` (the tall splayed share), `GRASS_PARCH` (straw where richness runs dry) |
| every screenshot is the same green | raise `HUE_AMP` (≤ 0.06 — a grade, not a paint job), lower `HUE_FREQ` for bigger patches |
| the hue steps show a ruled seam | raise `HUE_DITHER` |
| flowers do not gather where the sun is | `MEADOW_WARM` (residues of the meadow roll allowed in the warmest step) |
| woods cast no direction | `SUN_BIAS` (0.2 = the 60/40 south-east cast; 0 = radial) |
| bare grass is a flat fill at 1× | `GRAIN_N` (felt-grain dots per tile; 20 ≈ 8%) |

**Tune through the bench, never by blind edits** (`?dev=1` → *land bench…*,
LAND_REFRESH.md Phase 0): every whitelisted `LAND`/`MTN` dial retunes the
live map through `R.rebakeAll` — the same re-derive-and-bake a terrain edit
would owe, debounced — *copy values* exports only what moved as the literal
to paste into the block, *snap A / snap B / A/B flip* compares two viewport
snapshots BLIND (labels shuffled; *reveal* after choosing), *save cam / go*
bookmarks seed + camera so before/after shots are pixel-comparable across
reloads, and *golden hour* holds the dusk cycle's warm peak for the one warm
shot every phase owes. The perf gates in `tests/land.mjs` §18 are what stop a
tuning session from shipping a regression — and *edit ms* runs §18's
terrain-edit measurement on the device in hand (an open-grass patch and a
shore patch, batch-timed), because the gate is baselined on a desktop and
the phone's number is the truth.
| a resource cluster shows tile-shaped patches | raise `BLOCK_FADE`, soften the density taper |
| a tile grid is visible in flat ground | `TONE_SUB` (must stay above 1), `TONE_STEPS` |
| (retired) `HILL_RIM*` / `HILL_SHADOW*` | no longer drawn — a deposit lies flat on the meadow (audit ORE-01..03) |
| bare grass shows through a rock core | lower `ROCK_STEP`, raise `ROCK_MIN` |
| a rock field reads as a bead curtain | raise `ROCK_JIT` |
| a deposit's edge is a straight line | raise `ROCK_WANDER` (keep it under 0.5) |
| the fringe ends on a wall | lower `ROCK_FRINGE` |
| stone sits on ground you can walk through | lower `ROCK_WANDER`, `ROCK_SCREE` |
| a wood/thicket has a tidy square ring of medium tiles | raise `DENSE_WANDER` |
| a mountain's outline still steps at right angles | raise `FRACTURE_AMP`, lower `SEG_MAX` |
| a mountain throws thin spikes into the grass | lower `FRACTURE_CAP`, `OUT_MAX` |
| a range reads flat | raise `RISE`, `LIGHT`, `MACRO` |
| cliffs read low / timid | raise `LIFT_MAX` (and `PEAK_LIFT`) |
| a thin ridge reads as a ledge | raise `LIFT_MIN` |
| micro-cliffs stack all over the interior | raise `MERGE_GAP` |
| the cliff face reads as hanging cloth | the strata seams own this — see the face paint in `drawMtnRegion` |
| the cast shadow is invisible / too heavy | `SHADOW_A`, `SHADOW_K` |
| snow reads wrong for the setting | `SNOW: 0` |
| ore boulders read small / gravelly | raise `ROCK_MIN`/`ROCK_MAX`, lower `ROCK_STEP` |
| the rock reads as cobblestones or cracked ceramic | see `mtnFacetSites` — this is a geometry bug, not a dial |
| the faces are too big / too small | `FACET_CELL` |
| the creases are too heavy | lower `CREASE_DARK`, `CREASE` |
| a one-tile mountain looks like a shard | `CLS_OUTCROP`, `OUTCROP_*` |

### Readability comes before atmosphere

The one rule that outranks everything else here: **a player must be able to
tell passable ground from impassable resource terrain instantly, without
looking closely.** Resources are the foreground; ground decoration is
background. If art you supply makes that harder, it is wrong however good it
looks on its own.

What the engine does to keep it true:

- The **core of every blocking resource is closed** — 80–99% of the tile is
  covered at the heart of a wood, an ore body or a thicket, tapering out
  through a near-solid perimeter to a thinned fringe. If you supply art for
  forest, hills or fertile, author it dense. (Measured by baking the map
  twice, once with each resource's drawing suppressed, and counting the
  pixels that differ — a colour test cannot do it, because a wood's canopy is
  as green as the grass it stands on.)
- **Blocked ground carries a shared cue** — a darker, dithered patch beneath
  the cluster. It is derived from `Path.blocksLand`, the same predicate
  movement asks, so it can never disagree with the rules. It is drawn under
  your art, not over it — including under every MOUNTAIN tile, so a range's
  ragged foot still reads as blocked where the rock leaves meadow showing —
  and deliberately NOT under an ore deposit, whose stones are the cue.
- **Ground decals are muted toward the grass** at the point of drawing
  (`LAND.DECAL_MUTE`), so nothing on open ground reads as an object.

**Gold ore, spent quarries and felled stands are WALKABLE** and deliberately
carry none of that cue. A gold seam is meant to be unmistakable by being
*gold*, not by pretending to be an obstruction — marking it blocked would be
the exact lie the cue exists to prevent.

### Ore is round, and deliberately not rock

`hills` is an ORE DEPOSIT, and it breaks the "rock is angular" rule the
mountains follow on purpose: at a glance, round-and-lighter is a resource you
cut, sharp-and-dark is a wall you walk around. The deposit is scattered in
WORLD space (no tile sprite; a boulder straddling a boundary is one whole
rock) out of pre-rendered ROUND boulders — the tree canopy's shape language
on stone: clean dark outline, broad lit cap, a straight quarried facet of
fresh pale stone, the odd glint — fewer and larger, because many small chips
is exactly what reads as gravel. The boulders draw in `oreD`, a couple of
shades darker than the original bright ore ramp, so a deposit sits in the
mountain's own tonal family (it lives at the mountain's foot) while the round
silhouette and the facet keep it plainly a find, not a wall. The gold seam
wears the same round language in pale quartz with real gold nuggets and
veins.

Deposits themselves are few and compact — two or three dense knots per map,
seated IN THE CREVASSES of the mountain base first (the grass tile the most
mountain wraps around wins, so a knot conforms to the fold of the rock's own
foot), then at forest edges, then (small) in open grass — so if you are
authoring a map, put the ore where the geology says.

Supplying `assets/terrain/hills.png` **stands the whole scatter down** and
your tile is drawn instead, the same rule grass, water and mountain follow.
Author it dense, and remember it will be the only thing on that tile.

Loose round pebbles in the deposit's own ramp lie on the walkable ground
just outside a deposit. That is deliberate and honest — the spill says "the
ore is over there" in the ore's own language — and it is the only stone
allowed past the boundary, because a boulder standing on ground a unit can
cross is a lie about the map.

### Mountains are objects, not tiles

`mountain` is the second terrain with **no tile sprite** (the first is
`hills`), and for a stronger reason. A mountain is the only terrain with real
HEIGHT, and a top-down tile grid has nowhere to put height — which is why
every earlier attempt at drawing them tile by tile came out as a flat grey
blob however good the individual tile was.

Each contiguous mountain area is ONE OBJECT: its cells are flooded into a
region, its boundary traced into a polygon and fractured off the lattice, its
interior shaded in hard value steps from a distance field that doubles as the
height — and then the whole plateau is EXTRUDED: drawn shifted north, with the
gap down to the true southern boundary filled by a tall vertical cliff face
(striated, rim-lit, occluded at the foot, casting a real shadow on the ground
below). Peaks are taller extrusions at the field's local maxima. Areas draw
according to their SIZE — one or two cells is a boulder outcrop, not a
mountain — and the cliff height is normalized per region, so even a thin
ridge gets a real face.

The art deliberately leaves its tiles, and there are hard rules about how far.
Sideways and southward it stays within a fifth of a tile of the true
footprint; northward it rises by the lift alone. Because the art is tall, it
OCCLUDES: units and buildings behind a ridge are hidden by it (a hidden unit
comes back as a faint silhouette, still selectable), ones in front draw over
it, and the placement grid is re-drawn above the rock so ground truth is
always inspectable. Nothing about this changes the rules: passability,
placement, fishing and dock siting all still read the tile grid.

Supplying `assets/terrain/mountain.png` **stands the whole thing down** and
your tile is drawn instead, the same rule grass, water and hills follow. Be
aware you are giving up the height treatment when you do — a mountain tile is
the one place where a supplied tile is likely to look worse than the generated
mass, not better.

### One thing on the ground that is not what it looks like

**An ore deposit (HILLS) is not shaded at all.** It used to carry a pale rim
on its north edge, a cast band on the meadow to its south and the blocked
cue's dark bed under the stones — three passes from when HILLS meant raised
ground, which together made every deposit read as stones on a plinth. All
three are gone (audit ORE-01..04): the stones lie on the meadow and are
their own cue. Author a `hills.png` as flat meadow with stones on it.

(There used to be a second entry here: decorative streams, thin creeks drawn
over the ground with no gameplay meaning. They were removed — measured at play
zoom only 10.8% of a stream's pixels read as bluer than green, and a version
vivid enough to read as water would have been a promise the tile could not
keep. See CLAUDE.md if the idea comes back.)

Re-uploading a changed file under a name it already had? Bump `CFG.ART_V`.

## Tree pieces: the forest door (single trees composed into tiles)

`assets/terrain/trees/{style}-{size}-{letter}.png` — style ∈ `dome | oak |
conifer | birch | stump | snag | log`, size ∈ `s | l`, letters from `a`,
all lowercase. A 404 ends that style-size run; a partial catalog composes
with procedural trees filling the gaps; an empty catalog leaves the
procedural wood byte-identical. Same `?v=` cache-buster as everything.

WHAT A PIECE IS. One tree at WORLD scale — an `l` piece on a canvas
around 24px (authored 48px at 2 art-px per world-px and box-downscaled by
exactly 2), an `s` piece around 12px — trunk base ON the bottom edge,
centred; hard binary alpha; its own small dark contact shadow baked in
(the composer draws no shadow under authored pieces). Frontal with the
game's slight top-down lean, zero isometric, no ground plate. Every
installed piece also bakes its mirror, so one letter is two stamps.

THE TINT RULE (settled at Part 3): `hueTint` is the ONLY tint that
touches tree pixels at runtime, and it applies to authored pieces exactly
as it does to procedural ones — biome warmth, autumn, whatever ships
later, all of it lands at runtime. Pieces are therefore authored NEUTRAL
green on the documented tree ramp: no pre-baked warm or cool casts, no
autumn variants in the catalog. A piece that ships tinted double-tints.

COMPOSITION. `Sprites.rebuildForest()` re-renders the 28 forest tile
canvases (8 sparse / 8 medium / 8 dense / 4 rare) and the stump tiles
through the same seeds, lattice, jitter and density gradient as the
procedural wood — the catalog changes which trees are stamps, never
where trees stand, so occupancy and the tile grid are untouched (pinned
in tests). The sparse fringe and medium perimeter keep whole trees: an
authored piece that would overhang a contained tile falls back to the
procedural tree at that slot. Tree-fall shears whichever canvas the tile
shows; the whole-tile `forest.png` override outranks composition where
it exists, exactly as before.

### Tree pieces, Gate B additions (the dome-species set)

THE BASELINE IS THE MASTER. `assets/masters/tree-dome-48.png` is the
approved tree; every catalog piece anchors to it directly — variants are
different INDIVIDUALS of that tree (crown lobe arrangement, slight
height-to-width, trunk lean), never a new species and never a chain off
another variant. The `s` tier is the integer 2:1 downscale of the
matching `l` piece (hand-repaired where the downscale loses the crown
specular or trunk base — never regenerated). The `xl` tier is the ELDER:
one broader, older dome (2 variants), reserved for the rare character
tiles alone — `treeXl`, never served through `treePiece`.

THE SPECIES COLLAPSE. While the catalog carries any tree, every tree
slot in the 28 composed tiles and 4 rares draws from the catalog's
species — a kind with no pieces is served dome, and even the
cannot-fit fallback draws a procedural DOME in the slot's own ramp. No
stand mixes art trees with procedural trees of another species. Only an
empty catalog restores the mixed-species procedural wood (which also
remains the A/B baseline).

ACCENTS. `stump-s`, `snag-s`, `log-s` render in the master's language:
the stump tiles and the rare 'stumps' feature take the stump piece per
slot; one hash-chosen ring slot on each rare tile stands a snag when one
exists; the rare 'log' feature takes the log piece. All fall back to
the procedural drawings piece-by-piece.

### Tree pieces, the tall wood (build 249 — supersedes the sizes above)

THE BRIEF. "The trees were the same size as the people" (the operator's
daughter, at first sight). A villager is drawn 28 world px tall; the Gate B
catalog's grown tree stood 22 and its young one 10. The dome catalog was drawn
again, TALLER THAN ITS TILE, and the sizes and tier rules above no longer hold
for it: a young tree (`dome-s-a..d`) 27-31 x 36-37 world px, a grown one
(`dome-l-a..e`) 29-51 x 43-47, an elder (`dome-xl-a..c`) 53-59 x 52-53 — 1.3,
1.5-1.7 and 1.9 villagers — each shipped at ONE ART PIXEL A WORLD PIXEL (no
downscale: the box filter ate the crown's lit edges and the trunk at 2:1), and
the elder now stands in every closed core, served through `treePiece` (rr 12
and over), not on the rare tiles alone (the tall wood has no character tiles).
tests/tall-wood.mjs holds each tier to 1.25 / 1.5 / 1.8 villagers and to a
trunk (its narrowest low row a quarter of its crown or less).

HOW THEY WERE MADE. PixelLab `create_image_pro`, no background, on a fixed
16-colour palette ("Clanfire forest": the leaf ramp #1d3a17 #2e5c25 #3c6f2d
#417a33 #569244 with #102209 below and #6da04a #86b55a above, the trunks'
wood #2a1d0c #3e2c14 #5c421f #6e5024 #8a6b3a #a5854d, and the ink #14100a
#241d15), canvases 40 (young), 56 (grown) and 64 (elder), the first approved
grown oak as the style image for every later piece. The brief that worked:
"a single [young / mature / ancient elder] broadleaf oak tree … seen from a
high three-quarter top-down camera (front view tilted down, like a classic
top-down strategy game). The whole tree fills the canvas from top to bottom: a
[thin / sturdy / thick gnarled] brown trunk with a little root flare standing
at the bottom centre … a leafy crown built from several overlapping rounded
leaf clusters with depth. Lit from the upper left … Dark outline. Only a thin
dark shadow line directly under the trunk base, no big ellipse. Transparent
background, no grass, no ground tile, no base plate." ("Only a small contact
shadow" still came back as a wide dark ellipse; the words "no big ellipse" are
what stopped it.) Each candidate was cleaned by a scratch script (`prep.mjs`
in the session, the recipe is the record): alpha made binary at half, the
dark ground-shadow pixels in the lowest fifth with no lit pixel beside them
removed (keeping a one-pixel dark rim against the roots), a dark pixel left
hanging below the lowest lit pixel of its column removed, 8-connected specks
under six pixels removed, the picture trimmed with the trunk's foot on the
bottom centre column. Masters in `assets/masters/trees/`.

SHIPPED AS DRAWN. The pieces are drawn ON the world's forest palette, so the
installer's tree mute passes `dome-*` over: its family test calls a
near-black outline WARM and lands it on the wood ramp — every trunk came back
orange and every crown lost its dark rim. `R.treeHue` gives each tree its
ground's hue at runtime, as the procedural wood had.

THEIR FIRE (`assets/fx/burn-{piece}.png`, `char-{piece}.png`). Each piece's
burning loop is eight square frames at 2:1, the frame 2 x max(w + 6, h + 10)
of the piece, the piece's centre line on the frame's and its foot on the
bottom row; its snag is two square frames at 1:1 ([cold, hot]), as big as the
piece's longer side (odd), bottom-centred on the piece's own foot. Both were
made FROM THE PIECE, doubled onto the frame's canvas: a PixelLab edit set it
ablaze (the burning still), the eight-frame loop was animated from that still,
then cropped back to the frame with binary alpha and checked that the tree
does not move under its flames (the trunk's rows against frame 0, and a
frame-to-frame shift search); the snag is an edit of the piece too, charred
black, and its hot frame (embers lit) is held to the cold one's silhouette so
the swap between them moves no pixel. The snag is halved by a 2x2 MAX-POOL
(any opaque pixel keeps the cell, an ember's colour where the block holds one,
else its darkest), so one-pixel branches survive. Masters in
`assets/masters/trees/` (`burn-*` the stills, `char-*-{cold,hot}` the 2x
snags); the scripts were scratch (`fire-prep.mjs`, `loop.mjs`, `charfin.mjs`,
`fire-pack.mjs` in the session).

### Tree pieces, a European wood (build 250 — supersedes build 249's pieces)

THE BRIEF. On build 249's tall wood, the operator: "You succeeded in making the
trees bigger, but they don't look very good. Specifically the spindly trunks,
they look like weeds or juniper bushes, but not a European Forrest… the trees
you pushed to test feel 50% green and 50% trunk. I think more like 70/30 is
better… The denser Forrest looks better, probably because there are fewer
trunks visible. Visible trunks should look like they're coming out of the
ground, not just stickers ontop of the game board." Measured: build 249's
prompt asked for "a few thick branches showing through gaps", and every piece
came back a crown full of holes on a thin trunk half its height; and a forest
tile with open ground beside it showed one such tree in the middle of the tile
(a layout fault, R.forestLayoutAt, fixed with it).

THE PIECES. Two species, each a dense full crown over seven tenths of the
tree's height on a short sturdy trunk flaring into roots, shipped at ONE ART
PIXEL A WORLD PIXEL:
- the BROADLEAF (`dome-*`): five young (`dome-s-a..e`, 29-39 x 37-38, drawn on
  48), five grown (`dome-l-a..e`, 37-39 x 45-46: four beech or lime and an oak,
  drawn on 64), three elders (`dome-xl-a..c`, 69-71 x 64-66: giant oaks, drawn
  on 80) — about 1.3, 1.6 and 2.3 villagers;
- the SPRUCE (`conifer-*`): three young (`conifer-s-a..c`, 29-33 x 39-42, on
  48) and four grown (`conifer-l-a..d`, 37-53 x 45-51, on 56); no elder.

HOW THEY WERE MADE. PixelLab `create_image_pro`, no background, the broadleaf
on the "Clanfire forest" palette (the leaf ramp #102209 #1d3a17 #2e5c25
#3c6f2d #417a33 #569244 #6da04a #86b55a, the wood #2a1d0c #3e2c14 #5c421f
#6e5024 #8a6b3a #a5854d, the ink #14100a #241d15), the spruce on its own
"Clanfire spruce" palette (#0e1a12 #14100a #152c22 #1d3d2c #275238 #326645
#3f7a50 #55925c #6fa66a and the same wood), the first approved piece of each
as the style image. The briefs that worked (grown beech, the others alike):
"A single full-grown European beech or lime tree, pixel art game sprite for a
top-down strategy game, seen from a high three-quarter camera (front view
tilted down, like a classic top-down RPG). The tree is TALL: it fills the whole
canvas from the very top edge down to the bottom edge. Its crown is one big
dense, full, rounded dome of leaves with a soft lumpy outline, no holes, no
gaps and no branches showing through, a little taller than it is wide, making
up the top 70 percent of the tree. Below it a short, thick, smooth grey-brown
trunk shows in the bottom 30 percent and flares out into a few thick roots
where it meets the ground. Lit from the upper left: … Dark outline, exactly in
the style of the style image. A small dark shadow on the ground under the
roots only. Transparent background, no grass, no ground tile." The oak asked
for "one big dense mass of rounded leaf clumps packed tightly together … about
as wide as it is tall … a short, thick, sturdy dark-brown trunk … strong thick
roots"; the elder "An enormous dense crown of many big rounded leaf clumps …
a massive, short, gnarled dark-brown trunk … huge thick roots spreading out",
on 80; the spruce "A dense dark green cone of layered, drooping branch tiers
from a pointed top down to near the ground, widest at the bottom, about two
thirds as wide as it is tall, with no holes or gaps. Below the lowest branches
a short, sturdy brown trunk shows in only the bottom fifth of the tree, with a
little root flare". What did NOT work: "wider than it is tall" (squat bushes),
canvases under 64 for a grown broadleaf (the style image held the crown to its
own width, about 37 px), and any mention of branches showing.

THE CLEAN-UP (a scratch script, `prep2.mjs` in the session; the recipe is the
record): alpha binary at half; the generator's ground shadow cut away BELOW
THE LOWEST GREEN PIXEL — a dark pixel there that transparency reaches through
dark, non-green pixels with no lit neighbour (the roots keep their dark rim);
specks under the larger of 6 pixels and 1% of the piece removed; the picture
trimmed with the trunk's foot on the bottom centre column. A crossed-root
candidate that read as two crossed sticks was dropped, and a floating 3x3 root
nub cut off the third elder by hand. Masters (the raw candidates) in
`assets/masters/trees/{piece}.png`.

THE GROUND UNDER THEM is the engine's, not the art's (CLAUDE.md, A TREE STANDS
IN ITS OWN SHADOW): a piece carries no ground, and `R._treeShade` lays its
shadow on the ground before it stands, so the wood's floor darkens where it is
thick and a lone tree stands in its own shade.

THEIR FIRE: the same pipeline as build 249's, for all twenty pieces (masters
in `assets/masters/trees/`, `burn-*` the stills, `char-*-{cold,hot}` the 2x
snags); the spruce's edits asked for "the whole needled crown … engulfed" and
"the tall straight blackened trunk with short bare broken branch stubs along
it, no needles at all".

### The wood's flora (build 251 — forest v3, adds to build 250's pieces)

THE BRIEF. The operator: "Upgrade Forest Visuals, Tree Diversity &
Environmental Generation… large trees 4–6 distinct silhouettes… small trees
55–70% of large size… shrubs and undergrowth… a second biome: Evergreen
Woodland… not Christmas trees… Prioritize quality over quantity."

THE PIECES (one art pixel a world pixel, on build 250's palette, shipped
unmuted; masters — the raw candidates — in `assets/masters/trees/`):
- the broadleaf forms, each `-l`: `wide` (a broad spreading oak, a very flat
  field maple; 53-67 wide, 42-46 tall), `tall` (a lime oval, two ragged tall
  ovals; 29-35 x 49-55), `lobed` (five leaf masses with dark clefts; 49-51 x
  46-47), `lean` (crown and trunk swept EAST, its mirror west; 45-47 x 47),
  `birch` (an airy birch and two weeping ones, white trunk with black marks;
  31-35 x 48-50);
- the small trees, `dome-xs` (two small beeches, two maples, a wind-bent
  maple; 27-35 x 31-32, about 1.1 villagers) and `conifer-xs` (a gappy young
  spruce, a leaning one, a plain one; 19-23 x 28-29);
- the needle trees: `conifer-xl` (two tall spruces with drooping uneven
  tiers, two firs with a split leader; 43-49 x 62-65) and the blue-green
  `fir-l` (a silver-blue fir and a deep muted one; 43 x 50-52);
- the undergrowth, each `-s`: `bush` (dense, dark-rimmed, 15x12-13),
  `fern` (bright, inked, 17x15), `fernd` (the evergreen's dark fern,
  15-19 x 10-12), `sapling` (9-11 x 14-16), `bloom` (bluebell sprigs and an
  anemone mound with white flowers), `fallen` (a mossy log, a grey log,
  fallen branches), `shroom` (inked mushroom clusters), `dead` (a weathered
  GREY dead tree, never the black burnt snag; 19-21 x 25-27), `rock` (dark
  mossy slate, never the pale round ore stones).

HOW THEY WERE MADE. `create_image_pro` with a shipped build-250 piece as the
style image; the CANVAS sets the size (the tree fills it top to bottom, and
"small, in the middle" is ignored); width past the style image's needs a
64-wide canvas. Trees cleaned by build 250's `prep2.mjs`, unchanged. The
undergrowth on a 16-28 px canvas native, or at 2x with the 2x2 box filter
down and every silhouette edge pixel re-inked with its block's darkest source
pixel (the box filter alone washed the outline to green mush); a native piece
with no outline took a 1 px #14100a one. Weak and LEFT OUT: the ground cover
(a moss blob), mushrooms on a stump (the mushrooms vanish), the low bush (a
berry bush's outline without the berries), the small birch (its trunk flared
into a white bulb), small oaks and a spruce whose trunk was a quarter of the
crown or more (tests/tall-wood.mjs `andIsACrownOnATrunk`).

THE SMALL THINGS, REDRAWN (build 253 — the operator: "Increase the pixel
counts for some of the small items like mushrooms and make sure they look
good"). `create_image_pro`, native, the canvas setting the size, 64
candidates a call: `shroom` is three porcini clusters (dark-brown domed
caps, thick cream stems, moss at the foot; 23-24 x 16-18) and two parasol
clusters (flat grey-tan caps with brown scales; 24x17), the mossy log as
the style image; `bloom-s-a`/`-b` are bluebell clumps (a leafy mound, three
or four arching stems of blue-violet bells; 24x17), the porcini as the style
image with its palette left out; `sapling` is a young beech (a slim trunk
under a small round crown; 16-18 x 22-23), a small beech `dome-xs` as the
style image; `rock-s-c`/`-d` are dark mossy slates (16x10). Refused: a ring
of pale mushrooms round a mossy root (it read as a crawling creature),
bluebells off the fern style (black-inked weeds), saplings off the fern
style (palm trees), and 20x16 mushrooms (the caps touched the canvas and
stood no shorter). The anemone mound (`bloom-s-c`) stays. A big piece of
undergrowth that will not stand gives way to the biome's first small plant.

THE COLOUR LAW holds: nothing red, yellow, orange or gold — the bluebells are
blue-violet sprigs (a violet-dotted mound read as a berry bush and was
refused), the anemones white.

THEIR FIRE: the same pipeline as build 250's (burn loops and [cold, hot]
snags in `assets/fx/`, stills in `assets/masters/trees/`) for every new TREE
piece. The undergrowth has none: it burns away with its tile.

## THE FOREST STYLE CARD — reuse this for every future land mass

Everything needed to author new vegetation (another biome's trees, an
orchard, scrub for a new continent) in the shipped forest's voice:

- MASTERS. `assets/masters/tree-dome-48.png` is the canopy voice;
  `assets/masters/mountain-peak-256.png` the rock voice. Reference these
  directly in generation (labelled refs) — never a chain off a variant.
- SCALE. (The tall wood, builds 249 and 250, ships its trees at one art
  pixel a world pixel instead: see its sections above.) Author at 2 art-px per
  world-px, ship at world scale by integer
  box-downscale. A large tree is ~44px art on a 48 canvas → 22px world;
  small = the large's exact 2:1 downscale (hand-repair lost trunk/specular
  pixels, never regenerate); an elder ~60px art → 30px world.
- SILHOUETTE. Frontal with a slight top-down lean, zero isometric, no
  ground plate; lit crescent upper-left, deep under-shade to the
  south-east; trunk base ON the bottom edge with root flare and a small
  dark contact shadow; hard binary alpha; dark outline.
- COLOUR. Author NEUTRAL on the documented ramps (leaf
  #1d3a17 #2e5c25 #3c6f2d #417a33 #569244; wood/soil for trunks; bone
  for cut faces). The installer's OKLab mute (LAND.TREE_MUTE — lightness
  x(1-0.16k), chroma x(1-0.35k), hue half-way to the leaf-ramp mid at
  full k, then re-quantize to the ramps) does the world-fitting;
  hueTint does the runtime seasons. Ship nothing pre-tinted.
- THE WORLD’S EARTH is one ramp, and drawn art is brought onto it rather
  than authored against it: #1f1812 #312920 #443b2e #584e3e #6d624e (the
  referee’s pick, “deep peat” — OKLab L 0.215-0.50, chroma under 0.033,
  hue 67-81°). Warm pixels in a generated piece are remapped through it BY
  THEIR OWN LIGHTNESS, so the art keeps every shading step it was drawn
  with and only the colour of the earth moves; greys, greens and alpha are
  never touched. Going dark AND saturated at a red hue is what reads as
  chocolate rather than soil, which is why the chroma cap matters more than
  the darkness does.
- THE STONE DEPOSITS are a drawn kit, not a texture: four boulder piles at
  three degrees of breakage (assets/terrain/trees/stone-l-a..l), laid out so
  letter n, n+4 and n+8 are THE SAME ROCK whole, cracked and smashed — which
  is what lets a tile keep its own stone and watch it come apart as it is
  mined. Authored 64x48, shipped at half by integer box downscale, with the
  interior cracks THICKENED one pixel first (a one-pixel fracture is half a
  pixel at world scale and the box filter eats it). Stone is EXEMPT from the
  tree mute: that transform calls a pixel grey only when it is near-neutral
  AND light, so a slab’s dark outline fell through to the warm ramp and came
  back brown. Outlines are floored onto ink[0] instead.
  THE SMALL STONES (assets/terrain/trees/stone-s-a..f, build 189) are the
  loose stone between the piles, and they are made the same way so they
  read as the same rock: PixelLab Pro at 48x32 with the pile (stone-l-a,
  doubled) as the style image and "a boulder with a smaller one tucked
  against it" as the brief, the content trimmed and brought down to two
  thirds by AREA averaging in premultiplied alpha (a pixel stays where at
  least half of it was covered), every colour mapped to the nearest colour
  the piles wear (luma-weighted RGB), then the rim pixels darker than
  luminance 48 floored onto ink[0]. Measure the result, not the picture: a
  pile's rim is about half near-black and a fifth of its ink; a small stone
  drawn at world scale and outlined in black was nine tenths and a half —
  the heavy ring the operator called "poorer". Six pieces, each mirrored at
  install, about 230px of ink apiece. Generating them AT world scale (24x16)
  is the wrong road: the generator outlines every pebble in solid black.
  The scripts were scratch (small2x.py, smallf.py, rimfloor.py in the
  session); the recipe is the record.
  SPRINKLED, NEVER PILED, NOTHING UNDERNEATH (the referee’s ruling): a tile
  carries a stone only if its land hash beats its eight neighbours’ — pure
  per tile, terrain-blind, so no two stones can ever overlap and a repaint
  of one tile can never change another’s stone. No ground is painted under
  them: a speckled patch read as gravel, bare soil as mud, worn turf too
  faint, a pale shelf as concrete. The deposit is scattered rock on meadow,
  and land.mjs exempts it from the blocked-ground floor by name. The pass
  runs AFTER the wood so a crown never lands on a stone, and it is wired
  into BOTH of drawTileAt’s repaint routines — the batch one and the
  single-tile one — which is the lesson of the day-long cache drift.
- COMPOSITION. World-space stamping (forestLayoutAt/forestStampBand):
  continuous density from the enclosure field, y-sorted stamps across
  tile edges, an 8px shoreline setback with green between sand and
  crowns, one tree minimum per resource tile, sparse stands TALL (the
  same trees, fewer) with one young stand in four, small pieces on the
  packed lattice. Layer slot: after the stones, before the decals and
  the hue coat.
  A drawn massif also grows its own wood, but NOT here: R.mtnEdgeTrees is
  gone. Painted stands round a mountain were art only — they never blocked,
  never held wood, and villagers walked straight under them, which is what
  the referee saw and rejected. The skirt is now real terrain, planted in
  MapGen ("A MOUNTAIN STANDS IN ITS OWN WOOD" in js/map.js): T.FOREST tiles
  that block, that can be felled for wood, and that are thinned back by a
  connectivity guarantee so a range can never seal the map.

## THE VILLAGERS' WORK IS RIGGED (build 295)

The work strips (`gather mine farm build guard pick reach fish`) are drawn by `tools/villager-rig/rig.py`, never generated and
never painted. What came from PixelLab is the six bodies: the standing villagers laid out on sheets (`assets/masters/villager/
stand-l{1,2,3}.png`, `part-{a..e}.png`), their arms taken off by `edit_image_pro_flash` with the palette held (`bare-*`; the women
needed sheets of four, a sheet of sixteen left their arms on), then cut and stood on one spot by `bodies.py` (`body-*`). To change a
stroke, change its keys in `MOVES`; `python3 rig.py sheet OUT.png l1-m gather` prints a contact sheet. The dragon's fire is
`tools/dragonfire/` (numpy, about a minute).

## THE BRUSH UNDER THE TREES (build 296)

`assets/masters/terrain/brush/mat-{l,s}-*.png`: PixelLab Pro, the shipped `bramble-m-a.png` as the style image, asked for as
"top-down view straight from above … forest floor plants … low ground cover, no bush shape" (asked for as undergrowth "from
high above" it came back as bushes). 80x56 the big mats, 48x32 the flat ragged ones, 50x42 the round clumps. Only their
light is shipped: `node tools/brush-art.mjs` crops each and writes eight steps of light a pixel into `js/brush-art.js`; the
terrain core colours them from each landscape's lush ramp. Add a master, run the script, and tests/terrain-v4.mjs holds the
two together.
