// A tiny RGBA raster for the bridge art generator (tools/bridge-art/make.mjs):
// pixels, rects, polygons, ellipses, a hash for texture, and a PNG writer.
// Everything is integer and deterministic — the same run writes the same bytes.
import zlib from 'node:zlib';
import fs from 'node:fs';

export function hex(h, a = 255) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}
export function mix(c1, c2, t) {
  return [0, 1, 2].map(k => Math.round(c1[k] + (c2[k] - c1[k]) * t)).concat([c1[3] == null ? 255 : c1[3]]);
}
// integer hash → [0, 1)
export function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 100000) / 100000;
}

export class Img {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); this.ox = 0; this.oy = 0; }
  // the canvas is addressed in TILE coordinates: (ox, oy) is where tile (0,0) sits
  origin(ox, oy) { this.ox = ox; this.oy = oy; return this; }
  clone() { const c = new Img(this.w, this.h); c.d.set(this.d); c.ox = this.ox; c.oy = this.oy; return c; }
  idx(x, y) { const X = x + this.ox, Y = y + this.oy; if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return -1; return (Y * this.w + X) * 4; }
  get(x, y) { const i = this.idx(x, y); if (i < 0) return [0, 0, 0, 0]; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
  alpha(x, y) { const i = this.idx(x, y); return i < 0 ? 0 : this.d[i + 3]; }
  // source-over with straight alpha
  px(x, y, c) {
    x |= 0; y |= 0;
    const i = this.idx(x, y); if (i < 0) return;
    const a = (c[3] == null ? 255 : c[3]) / 255;
    if (a >= 1) { this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255; return; }
    if (a <= 0) return;
    const da = this.d[i + 3] / 255, oa = a + da * (1 - a);
    for (let k = 0; k < 3; k++) this.d[i + k] = Math.round((c[k] * a + this.d[i + k] * da * (1 - a)) / oa);
    this.d[i + 3] = Math.round(oa * 255);
  }
  clear(x, y) { const i = this.idx(x | 0, y | 0); if (i >= 0) { this.d[i] = this.d[i + 1] = this.d[i + 2] = this.d[i + 3] = 0; } }
  rect(x0, y0, x1, y1, c) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.px(x, y, typeof c === 'function' ? c(x, y) : c); }
  // a filled polygon, by the centre of each pixel
  poly(pts, c) {
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const cy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= cy && b[1] > cy) || (b[1] <= cy && a[1] > cy)) xs.push(a[0] + (cy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.ceil(xs[k] - 0.5); x < Math.ceil(xs[k + 1] - 0.5); x++) this.px(x, y, typeof c === 'function' ? c(x, y) : c);
    }
  }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
    for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; this.px(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), c); }
  }
  // draw another Img over this one (same tile origin semantics: both are tile-addressed)
  over(o, dx = 0, dy = 0) {
    for (let y = -o.oy; y < o.h - o.oy; y++) for (let x = -o.ox; x < o.w - o.ox; x++) {
      const c = o.get(x, y); if (c[3]) this.px(x + dx, y + dy, c);
    }
  }
  // a dark outline round every opaque region, drawn on the transparent side
  outline(c, test) {
    const add = [];
    for (let Y = 0; Y < this.h; Y++) for (let X = 0; X < this.w; X++) {
      const i = (Y * this.w + X) * 4;
      if (this.d[i + 3]) continue;
      let near = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const XX = X + dx, YY = Y + dy;
        if (XX < 0 || YY < 0 || XX >= this.w || YY >= this.h) continue;
        const j = (YY * this.w + XX) * 4;
        if (this.d[j + 3] > 200 && (!test || test(XX - this.ox, YY - this.oy))) { near = true; break; }
      }
      if (near) add.push([X - this.ox, Y - this.oy]);
    }
    for (const [x, y] of add) this.px(x, y, c);
  }
  png(file) {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      raw[y * (this.w * 4 + 1)] = 0;
      Buffer.from(this.d.buffer, y * this.w * 4, this.w * 4).copy(raw, y * (this.w * 4 + 1) + 1);
    }
    const chunk = (type, data) => {
      const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
      const td = Buffer.concat([Buffer.from(type), data]);
      const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
      return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0); ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    const out = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
      chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
    fs.writeFileSync(file, out);
  }
}
// a strip of frames side by side, or rows of strips
export function sheet(rows) {
  const fw = rows[0][0].w, fh = rows[0][0].h;
  const out = new Img(fw * Math.max(...rows.map(r => r.length)), fh * rows.length);
  rows.forEach((r, j) => r.forEach((f, i) => {
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const s = (y * fw + x) * 4, t = ((j * fh + y) * out.w + i * fw + x) * 4;
      for (let k = 0; k < 4; k++) out.d[t + k] = f.d[s + k];
    }
  }));
  return out;
}
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c; }
