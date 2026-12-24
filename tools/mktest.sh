#!/bin/bash
# tools/mktest.sh SRC DST — lay THE test page, https://clanfire.online/test145/,
# into the checkout DST from the working tree SRC (CLAUDE.md, THE TEST BUILD).
#
# There is ONE test URL and it never changes (operator, 2026-11-04: "One stable
# test URL and one stable production url"): every test build overwrites
# test145/ in place. Bump the code version first (the shared ?v= on the script
# tags) — that, not the folder's name, is what makes a phone that cached the
# last test build fetch the new scripts.
#
#   1. bump + commit the build on the working branch
#   2. git worktree add --detach DST origin/main
#   3. tools/mktest.sh . DST
#   4. commit ONLY test145/ in DST, push it to main, merge main into the branch
#
# The folder is the build's own index.html (under <base href="../">, noindex,
# its scripts pointed at test145/js/) and a copy of js/, so every picture,
# font and sound is the live site's own file. A picture REDRAWN under a name
# the live page already ships must ride in the folder instead, or the live
# page would wear it before its release: ROUTE below lists those pictures and
# the test copy's js/assets.js is pointed at test145/ for them. Edit ROUTE (and
# the URL builders it patches) when another shipped picture is redrawn; once
# the build carrying it is released the routing is harmless (same pictures).
set -e
SRC=${1:?usage: tools/mktest.sh SRC DST}; DST=${2:?usage: tools/mktest.sh SRC DST}
T=test145
rm -rf "$DST/$T"; mkdir -p "$DST/$T"
cp -r "$SRC/js" "$DST/$T/js"
python3 - "$SRC/index.html" "$DST/$T/index.html" "$T" <<'PY'
import sys
src, dst, t = sys.argv[1:4]
s = open(src).read()
assert '<head>\n' in s, 'index.html: no <head> line'
s = s.replace('<head>\n', '<head>\n<base href="../">\n<meta name="robots" content="noindex">\n', 1)
n = s.count('src="js/')
s = s.replace('src="js/', 'src="' + t + '/js/')
open(dst, 'w').write(s)
print('index.html:', n, 'script tags into', t + '/js/')
PY
# ROUTE: the tall wood's trees redrawn in builds 249 and 250 (the dome
# catalog, every tier, the spruce catalog new in 250, and each piece's burning
# loop and snag) and forest v3's whole catalog (build 251: the broadleaf
# forms, the fir, the small trees, the spruce's elders and the undergrowth —
# the live page probes 'birch' and every style's xl, so even a new name may
# not land at the root before its release) are fetched from the test folder.
# (Build 146's tower pictures, routed here before, have long been released:
# the live files are the same pictures.)
python3 - "$DST/$T/js/assets.js" "$T" <<'PY2'
import sys
p, t = sys.argv[1:3]; s = open(p).read()
TREES = 'dome|conifer|wide|tall|lobed|lean|birch|fir'
WOOD = TREES + '|bush|fern|fernd|sapling|bloom|fallen|shroom|dead|rock|snag|krumm|wither|juniper|thorn|dryg|bramble'
reps = [
  ("treeUrl(style, size, letter) { return this.TREES_DIR +", "treeUrl(style, size, letter) { return (/^(" + WOOD + ")$/.test(style) ? '" + t + "/' : '') + this.TREES_DIR +"),
  ("fxUrl(name) { return this.FX_DIR +", "fxUrl(name) { return (/^(burn|char)-(" + TREES + ")-/.test(name) ? '" + t + "/' : '') + this.FX_DIR +"),
]
for a, b in reps:
  assert s.count(a) == 1, ('assets.js changed — re-point ROUTE', a, s.count(a))
  s = s.replace(a, b)
open(p, 'w').write(s); print('assets.js: the tall wood from', t + '/')
PY2
# ROUTE (terraces v9): the plateaus' crags are new pictures under a new folder; they ride in the test folder too,
# so nothing of an unscored build lands at the live root (Crags.DIR in the test copy points there)
python3 - "$DST/$T/js/crags.js" "$T" <<'PY3'
import sys, os
p, t = sys.argv[1:3]
if os.path.exists(p):
  s = open(p).read(); a = "DIR: 'assets/terrain/crags/',"
  assert s.count(a) == 1, 'crags.js changed — re-point ROUTE'
  open(p, 'w').write(s.replace(a, "DIR: '" + t + "/assets/terrain/crags/',")); print('crags.js: the crags from', t + '/')
PY3
if [ -d "$SRC/assets/terrain/crags" ]; then mkdir -p "$DST/$T/assets/terrain/crags"; cp "$SRC"/assets/terrain/crags/*.png "$DST/$T/assets/terrain/crags/"; fi
# ROUTE (build 275): the Gate of Kings padded to 7x2 is a new file name (relic-7x2-kingsgate-a.png); it rides
# in the test folder, never the live root, until its build is released
python3 - "$DST/$T/js/assets.js" "$T" <<'PY4'
import sys
p, t = sys.argv[1:3]; s = open(p).read()
a = "relicUrl(key) { return this.RELIC_DIR +"
assert s.count(a) == 1, 'assets.js changed — re-point ROUTE (relics)'
s = s.replace(a, "relicUrl(key) { return (key === 'kingsgate' ? '" + t + "/' : '') + this.RELIC_DIR +")
open(p, 'w').write(s); print('assets.js: the Gate of Kings from', t + '/')
PY4
# ROUTE (build 295): the villagers' strips redrawn under their shipped names (and 'fish', a new one), and the dragon's fire
python3 - "$DST/$T/js" "$T" <<'PY6'
import sys
d, t = sys.argv[1:3]
for f, a, b in [('assets.js', "dir, pose, this.UNIT_DIR + 'unit-villager-l'", "dir, pose, '" + t + "/' + this.UNIT_DIR + 'unit-villager-l'"), ('dragonfire.js', "DIR: 'assets/fx/dragon/'", "DIR: '" + t + "/assets/fx/dragon/'")]:
  s = open(d + '/' + f).read(); assert s.count(a) == 1, f + ' changed — re-point ROUTE (villagers, dragon fire)'
  open(d + '/' + f, 'w').write(s.replace(a, b)); print(f + ': from', t + '/')
PY6
mkdir -p "$DST/$T/assets/units" "$DST/$T/assets/fx/dragon"; cp "$SRC"/assets/units/unit-villager-*.png "$DST/$T/assets/units/"; cp "$SRC"/assets/fx/dragon/*.webp "$DST/$T/assets/fx/dragon/"
mkdir -p "$DST/$T/assets/features/relic"; cp "$SRC"/assets/features/relic/relic-7x2-kingsgate-a.png "$DST/$T/assets/features/relic/" 2>/dev/null || true
mkdir -p "$DST/$T/assets/terrain/trees" "$DST/$T/assets/fx"
for st in dome conifer wide tall lobed lean birch fir bush fern fernd sapling bloom fallen shroom dead rock snag krumm wither juniper thorn dryg bramble; do
  for f in "$SRC"/assets/terrain/trees/$st-*.png; do [ -e "$f" ] && cp "$f" "$DST/$T/assets/terrain/trees/"; done
done
for st in dome conifer wide tall lobed lean birch fir; do
  for f in "$SRC"/assets/fx/burn-$st-*.png "$SRC"/assets/fx/char-$st-*.png; do [ -e "$f" ] && cp "$f" "$DST/$T/assets/fx/"; done
done
# THE TRAILER STAGE (tools/trailer/trailer.js): https://clanfire.online/test145/?scene=trailer — the operator's own set to
# film on, and the test page's alone: the live index.html never carries its script. The renderer's copy learns to leave the
# crowd's head-count badge off while the stage asks (R.noBadges).
if [ -f "$SRC/tools/trailer/trailer.js" ]; then
  cp "$SRC/tools/trailer/trailer.js" "$DST/$T/js/trailer.js"
  python3 - "$DST/$T" "$T" <<'PY5'
import sys, re, hashlib
d, t = sys.argv[1:3]
p = d + '/js/render.js'; s = open(p).read()
a = "const stacks = new Map();\n    for (const u of S.units) {"
assert s.count(a) == 1, 'render.js changed — re-point the trailer stage'
open(p, 'w').write(s.replace(a, "const stacks = new Map();\n    for (const u of (this.noBadges ? [] : S.units)) {"))
v = hashlib.sha1(open(d + '/js/trailer.js', 'rb').read()).hexdigest()[:8]
p = d + '/index.html'; s = open(p).read()
assert s.count('</body>') == 1, 'index.html: no single </body>'
open(p, 'w').write(s.replace('</body>', '<script src="' + t + '/js/trailer.js?v=' + v + '"></script>\n</body>')); print('the trailer stage:', v)
PY5
fi
echo "$T: $(find "$DST/$T/assets" -name '*.png' | wc -l) routed pictures, build $(grep -o 'js/config.js?v=[0-9]*' "$DST/$T/index.html" | head -1 | cut -d= -f2)"
