#!/bin/bash
# tools/dragonfire/bake.sh — simulate and bake the dragon's fire into assets/fx/dragon/ (about a minute on 4 cores)
set -e
cd "$(dirname "$0")"; W=${1:-$(mktemp -d)}; O=../../assets/fx/dragon; mkdir -p $O; export OMP_NUM_THREADS=1
(for k in 1 2; do echo breath $k; done; for k in 1 3; do echo wall $k; done) | xargs -P4 -L1 sh -c '[ -f "'$W'/$0$1.npz" ] || python3 sim.py layer $0 $1 "'$W'/$0$1.npz"'
python3 sim.py bake $W/breath.png 5 1 0 $W/breath1.npz $W/breath2.npz --blow
python3 sim.py bake $W/wall.png 6 0.86 0.37 $W/wall1.npz $W/wall3.npz --heat
for n in breath wall; do convert $W/$n.png -quality 78 -define webp:alpha-quality=80 -define webp:method=6 $O/$n.webp; done
ls -l $O
