// Previews of the bridge art over a mock bank and channel (not shipped art):
// node tools/bridge-art/preview.mjs OUTDIR [which]
import path from 'node:path';
import fs from 'node:fs';
import { Img, hex, hash, sheet } from './raster.mjs';
import { bridgeArt } from './make.mjs';

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const grass = (x, y) => hash(x >> 1, y >> 1, 3) > 0.5 ? hex('#4d7a2e') : hex('#56842f');
const sand = (x, y) => hash(x, y, 4) > 0.5 ? hex('#cdb57c') : hex('#c4ab72');
const water = (x, y) => (hash(x >> 2, y, 5) > 0.92 ? hex('#7fc1d4') : (y + (x >> 3)) % 11 === 0 ? hex('#3f93b0') : hex('#3486a6'));

function mock(dir, art) {
  const m = new Img(art.w, art.h).origin(art.ox, art.oy);
  for (let y = -art.oy; y < art.h - art.oy; y++) for (let x = -art.ox; x < art.w - art.ox; x++) {
    const a = dir === 'h' ? x : y;
    m.px(x, y, a >= 6 && a < 122 ? water(x, y) : a >= -10 && a < 138 ? sand(x, y) : grass(x, y));
  }
  m.over(art);
  return m;
}
function scale(img, k) {
  const o = new Img(img.w * k, img.h * k);
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    const s = ((y / k | 0) * img.w + (x / k | 0)) * 4, t = (y * o.w + x) * 4;
    for (let c = 0; c < 4; c++) o.d[t + c] = img.d[s + c];
  }
  return o;
}
const which = process.argv[3] || 'all';
for (const dir of ['h', 'v']) {
  const rows = [];
  for (const lv of [1, 2, 3]) {
    if (which !== 'all' && !which.includes(lv)) continue;
    const row = [];
    for (const o of [{ stage: 0 }, { stage: 1 }, { stage: 2 }, {}, { dmg: 1 }, { dmg: 2 }]) row.push(mock(dir, bridgeArt(lv, dir, o)));
    rows.push(row);
  }
  if (which === 'all' || which.includes(3)) rows.push([0, 1, 2, 3, 4, 5].map(l => mock(dir, bridgeArt(3, dir, { lift: l }))));
  scale(sheet(rows), 2).png(path.join(OUT, `prev-${dir}.png`));
}
