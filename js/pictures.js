/* PICTURES LIVE IN ORDINARY MEMORY (build 288, tests/gpu-canvas.mjs; CLAUDE.md
   "PICTURES LIVE IN ORDINARY MEMORY").

   On a real phone or laptop a 2D canvas is a surface of the graphics chip, and
   so was every little canvas the game keeps a picture in: ten thousand of them
   by day 80 (each walking frame, tree, stone, beast, wall section). Two things
   follow that no test on a software canvas can see:
     - READING one back (getImageData: a tree over a man, a beast's outline, a
       crown under the finger) stops the page until the chip has finished every
       draw it was given: 50-200 ms a read, dozens a minute;
     - DRAWING FROM one costs five to twenty times what the same picture costs
       out of ordinary memory, because each is a surface of its own to switch to.
   So a canvas that holds a PICTURE — painted once, drawn from ever after — is
   asked for in ordinary memory (`willReadFrequently`, the platform's own word
   for it); the chip keeps its copy like any image's. Only a WORKING SURFACE
   stays on the chip: one redrawn from other surfaces as the world is drawn.

   THE RULE IS HERE, ONCE, so no painter has to remember it: a canvas asked for
   its context with no word of its own, already given a size, and no bigger than
   PICTURE_MAX, is a picture. A working surface says so with Pictures.GPU, or is
   asked for its context before it has a size (it grows to what it is given).
   The great layers (the screen, the terrain cache, the shore, the fog) are past
   the size and are untouched.

   NEVER DRAW FROM A SURFACE ON THE CHIP INTO A PICTURE while the world is
   played: that is a read-back by another name. tests/gpu-canvas.mjs plays a
   town and counts both kinds. */
(function () {
  'use strict';
  const P = window.Pictures = {
    ON: true,
    MAX: 66000,                              // 256 x 256 and a little: a strip frame, a building, a stage
    GPU: { willReadFrequently: false },      // a working surface: getContext('2d', Pictures.GPU)
    CPU: { willReadFrequently: true },
  };
  if (typeof HTMLCanvasElement === 'undefined') return;
  const own = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, opts) {
    if (type === '2d' && opts === undefined && P.ON) {
      const w = this.width, h = this.height, px = w * h;
      if (px > 1 && px <= P.MAX && !(w === 300 && h === 150)) return own.call(this, type, P.CPU);
    }
    return opts === undefined ? own.call(this, type) : own.call(this, type, opts);
  };

  /* A LINE IS FILLED, NEVER STROKED (Pictures.ink, on the screen's own context).

     On the graphics chip one stroke() anywhere on the screen changes how the
     WHOLE frame is drawn: the browser can only draw a stroked path with every
     pixel of the canvas sampled four times over, so six one-pixel frames round
     six numbers took a battle's frame from 38 ms to 95 (measured). A small
     filled shape does not. So a stroke here is laid as what it covers: the
     line's own outline, filled, in the same colour, width, caps, joins and
     dashes. The path calls are written down as they are made (numbers in an
     array) and read only when a stroke comes, so a fill costs nothing more.
     A line's outline is laid in pieces whose box is no more than INK_AREA
     device pixels, since a larger intricate fill is drawn the same dear way
     (the chip keeps a sheet for shapes up to 128 x 128 pixels of box, however
     long and thin, and everything past it is sampled). */
  P.INK = true;
  P.AREA = 16000;                             // of 16384
  const LONG = 1000;                          // and never longer than this
  P.ink = function (g) {
    if (!g || g._ink || typeof Path2D === 'undefined' || !g.getTransform) return g;
    const C = CanvasRenderingContext2D.prototype, TAU = Math.PI * 2;
    let ops = [], epoch = 1, seen = 0;       // the path so far; the transform's number; the one last written down
    const note = f => { if (seen !== epoch) { seen = epoch; ops.push('T', g.getTransform()); } f(); };
    const wrap = (k, rec) => {
      const f = C[k]; if (!f) return;
      g[k] = function (a, b, c, d, e, h, i, j) {
        // (a number that is none makes the browser skip the call: so is it here)
        let ok = true; for (let q = 0; q < arguments.length && q < 7 && ok; q++) { const v = arguments[q]; if (typeof v === 'number' ? !isFinite(v) : v === undefined) ok = k === 'roundRect' && q === 4; }
        if (ok) note(() => rec(a, b, c, d, e, h, i, j));
        return f.apply(this, arguments);
      };
    };
    g.beginPath = function () { ops = []; seen = 0; return C.beginPath.call(this); };
    wrap('moveTo', (x, y) => ops.push('M', x, y)); wrap('lineTo', (x, y) => ops.push('L', x, y)); g.closePath = function () { ops.push('Z'); return C.closePath.call(this); };
    wrap('quadraticCurveTo', (a, b, x, y) => ops.push('Q', a, b, x, y)); wrap('bezierCurveTo', (a, b, c, d, x, y) => ops.push('C', a, b, c, d, x, y));
    wrap('rect', (x, y, w, h) => ops.push('R', x, y, w, h)); wrap('roundRect', (x, y, w, h, r) => ops.push('B', x, y, w, h, r));
    wrap('arc', (x, y, r, a0, a1, cc) => ops.push('E', x, y, r, r, 0, a0, a1, !!cc)); wrap('ellipse', (x, y, rx, ry, ro, a0, a1, cc) => ops.push('E', x, y, rx, ry, ro, a0, a1, !!cc));
    wrap('arcTo', () => ops.push('?'));      // never laid as a fill: the browser's own stroke
    for (const k of ['translate', 'rotate', 'scale', 'transform', 'setTransform', 'resetTransform', 'restore', 'reset']) { const f = C[k]; if (f) g[k] = function () { epoch++; return f.apply(this, arguments); }; }

    const over = (x0, y0, x1, y1) => { const w = Math.ceil(x1) - Math.floor(x0), h = Math.ceil(y1) - Math.floor(y0); return w * h > P.AREA || w > LONG || h > LONG; };
    // the path as lines, in the units of the transform the stroke is laid under
    const lines = (M, inv) => {
      const subs = []; let s = null, m = null, same = true, sx = 0, sy = 0;
      const put = (x, y) => { if (!same) { const X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f; x = inv.a * X + inv.c * Y + inv.e; y = inv.b * X + inv.d * Y + inv.f; } const p = s.p, n = p.length; if (n && Math.abs(p[n - 2] - x) < 1e-6 && Math.abs(p[n - 1] - y) < 1e-6) return; p.push(x, y); };
      const open = (x, y) => { s = { p: [], z: false }; subs.push(s); sx = x; sy = y; put(x, y); };
      let lx = 0, ly = 0;
      const bend = r => Math.max(4, Math.min(48, Math.ceil(TAU / Math.acos(1 - Math.min(0.5, 0.12 / Math.max(0.3, r))))));   // sides of a whole turn this big on the screen
      const curve = (n, f) => { for (let i = 1; i <= n; i++) f(i / n); };
      for (let i = 0; i < ops.length;) {
        const o = ops[i];
        if (o === 'T') { m = ops[i + 1]; same = m.a === M.a && m.b === M.b && m.c === M.c && m.d === M.d && m.e === M.e && m.f === M.f; i += 2; continue; }
        const k = m ? Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1 : 1;
        if (o === 'M') { open(lx = ops[i + 1], ly = ops[i + 2]); i += 3; }
        else if (o === 'L') { const x = ops[i + 1], y = ops[i + 2]; if (!s) open(x, y); else put(x, y); lx = x; ly = y; i += 3; }
        else if (o === 'Z') { if (s && s.p.length > 2) { s.z = true; const x = sx, y = sy; s = null; lx = x; ly = y; const q = i + 1; if (q < ops.length && 'LQC'.includes(ops[q])) open(x, y); } i++; }
        else if (o === 'Q') { const a = ops[i + 1], b = ops[i + 2], x = ops[i + 3], y = ops[i + 4]; if (!s) open(lx = a, ly = b); const x0 = lx, y0 = ly, n = Math.max(2, Math.min(24, Math.ceil(Math.sqrt(k * (Math.abs(x0 - 2 * a + x) + Math.abs(y0 - 2 * b + y)) * 1.2)))); curve(n, t => { const u = 1 - t; put(u * u * x0 + 2 * u * t * a + t * t * x, u * u * y0 + 2 * u * t * b + t * t * y); }); lx = x; ly = y; i += 5; }
        else if (o === 'C') { const a = ops[i + 1], b = ops[i + 2], c = ops[i + 3], d = ops[i + 4], x = ops[i + 5], y = ops[i + 6]; if (!s) open(lx = a, ly = b); const x0 = lx, y0 = ly, n = Math.max(3, Math.min(32, Math.ceil(Math.sqrt(k * (Math.abs(x0 - 2 * a + c) + Math.abs(y0 - 2 * b + d) + Math.abs(a - 2 * c + x) + Math.abs(b - 2 * d + y)) * 1.5)))); curve(n, t => { const u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, w = t * t * t; put(p * x0 + q * a + r * c + w * x, p * y0 + q * b + r * d + w * y); }); lx = x; ly = y; i += 7; }
        else if (o === 'R') { const x = ops[i + 1], y = ops[i + 2], w = ops[i + 3], h = ops[i + 4]; open(x, y); put(x + w, y); put(x + w, y + h); put(x, y + h); s.z = true; s = null; lx = x; ly = y; i += 5; }
        else if (o === 'B') {
          let x = ops[i + 1], y = ops[i + 2], w = ops[i + 3], h = ops[i + 4], r = ops[i + 5]; if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
          const rr = Array.isArray(r) ? r.map(v => (v && v.x !== undefined ? v.x : +v) || 0) : [(r && r.x !== undefined ? r.x : +r) || 0]; let c4 = rr.length === 1 ? [rr[0], rr[0], rr[0], rr[0]] : rr.length === 2 ? [rr[0], rr[1], rr[0], rr[1]] : rr.length === 3 ? [rr[0], rr[1], rr[2], rr[1]] : rr.slice(0, 4);
          const f = Math.min(1, w / Math.max(1e-6, c4[0] + c4[1]), w / Math.max(1e-6, c4[2] + c4[3]), h / Math.max(1e-6, c4[0] + c4[3]), h / Math.max(1e-6, c4[1] + c4[2])); c4 = c4.map(v => v * f);
          const cs = [[x + w - c4[1], y + c4[1], c4[1], -Math.PI / 2], [x + w - c4[2], y + h - c4[2], c4[2], 0], [x + c4[3], y + h - c4[3], c4[3], Math.PI / 2], [x + c4[0], y + c4[0], c4[0], Math.PI]];
          open(x + c4[0], y); for (const [cx, cy, R0, a0] of cs) { const n = R0 > 0 ? Math.max(2, Math.ceil(bend(R0 * k) / 4)) : 0; for (let j = 0; j <= n; j++) { const a = a0 + Math.PI / 2 * (n ? j / n : 0); put(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0); } } s.z = true; s = null; lx = x; ly = y; i += 6;
        } else if (o === 'E') {
          const x = ops[i + 1], y = ops[i + 2], rx = ops[i + 3], ry = ops[i + 4], ro = ops[i + 5], a0 = ops[i + 6]; let a1 = ops[i + 7]; const cc = ops[i + 8]; let sw = a1 - a0;
          if (!cc) { if (sw >= TAU) sw = TAU; else { sw %= TAU; if (sw < 0) sw += TAU; } } else if (-sw >= TAU) sw = -TAU; else { sw %= TAU; if (sw > 0) sw -= TAU; }
          const whole = Math.abs(sw) >= TAU - 1e-6, n = Math.max(1, Math.ceil(bend(Math.max(rx, ry) * k) * Math.abs(sw) / TAU)), cr = Math.cos(ro), sr = Math.sin(ro);
          for (let j = 0; j <= n; j++) { if (whole && j === n && !joined) break; const a = a0 + sw * j / n, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry, X = x + ex * cr - ey * sr, Y = y + ex * sr + ey * cr; if (!j) { var joined = !!s; if (s) put(X, Y); else open(X, Y); } else put(X, Y); lx = X; ly = Y; }
          if (whole && !joined && s) { s.z = true; const x9 = lx, y9 = ly; s = null; lx = x9; ly = y9; }
          i += 9;
        } else return null;
      }
      return subs;
    };
    const dashed = (subs, d, off) => {
      const out = []; let tot = 0; for (const v of d) tot += v; if (!(tot > 0)) return subs; if (d.length % 2) { d = d.concat(d); tot *= 2; }
      for (const s of subs) {
        const p = s.z ? s.p.concat([s.p[0], s.p[1]]) : s.p; let o = ((off % tot) + tot) % tot, i = 0; while (o >= d[i]) { o -= d[i]; i = (i + 1) % d.length; if (out.length > 6000) return out; }
        let left = d[i] - o, on = i % 2 === 0, c = on ? { p: [p[0], p[1]], z: false } : null;
        for (let k = 2; k < p.length; k += 2) {
          let x0 = p[k - 2], y0 = p[k - 1]; const x1 = p[k], y1 = p[k + 1]; let L = Math.hypot(x1 - x0, y1 - y0); if (!(L > 0)) continue; const ux = (x1 - x0) / L, uy = (y1 - y0) / L;
          while (L > left) { x0 += ux * left; y0 += uy * left; L -= left; if (on) { c.p.push(x0, y0); out.push(c); c = null; } else c = { p: [x0, y0], z: false }; on = !on; i = (i + 1) % d.length; left = d[i]; if (out.length > 6000) return out; if (left <= 0) left = 1e-6; }
          left -= L; if (on) c.p.push(x1, y1);
        }
        if (on && c && c.p.length > 2) out.push(c);
      }
      return out;
    };
    const lay = g_ => {
      const M = g.getTransform(), det = M.a * M.d - M.b * M.c; if (!det || !isFinite(det)) return true;
      const inv = { a: M.d / det, b: -M.b / det, c: -M.c / det, d: M.a / det, e: (M.c * M.f - M.d * M.e) / det, f: (M.b * M.e - M.a * M.f) / det };
      let subs = lines(M, inv); if (!subs) return false;
      const dash = g.getLineDash(); if (dash.length) subs = dashed(subs, dash, g.lineDashOffset);
      const h = g.lineWidth / 2, cap = g.lineCap, join = g.lineJoin, ml = g.miterLimit, k = Math.sqrt(Math.abs(det)), hd = h * k, cw = g.canvas.width, ch = g.canvas.height;
      const fan = Math.max(0.35, Math.min(1.1, 2 * Math.acos(1 - Math.min(0.6, 0.15 / Math.max(0.2, hd)))));
      let path = null, bx0 = 0, by0 = 0, bx1 = 0, by1 = 0; const done = [];
      const flush = () => { if (path) { done.push(path); path = null; } };
      const piece = (...q) => {              // one convex shape of the outline; every one is wound the same way
        let a = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const n = q.length;
        for (let i = 0; i < n; i += 2) { const x = q[i], y = q[i + 1], u = q[(i + 2) % n], v = q[(i + 3) % n]; a += x * v - u * y; const X = M.a * x + M.c * y + M.e, Y = M.b * x + M.d * y + M.f; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
        if (!(Math.abs(a) > 1e-9) || x1 < -2 || y1 < -2 || x0 > cw + 2 || y0 > ch + 2) return;
        const big = over(x0, y0, x1, y1);
        if (path && (big || over(Math.min(bx0, x0), Math.min(by0, y0), Math.max(bx1, x1), Math.max(by1, y1)))) flush();
        if (!path) { path = new Path2D(); bx0 = x0; by0 = y0; bx1 = x1; by1 = y1; } else { if (x0 < bx0) bx0 = x0; if (y0 < by0) by0 = y0; if (x1 > bx1) bx1 = x1; if (y1 > by1) by1 = y1; }
        if (a > 0) { path.moveTo(q[0], q[1]); for (let i = 2; i < n; i += 2) path.lineTo(q[i], q[i + 1]); }
        else { path.moveTo(q[n - 2], q[n - 1]); for (let i = n - 4; i >= 0; i -= 2) path.lineTo(q[i], q[i + 1]); }
        path.closePath(); if (big) flush();
      };
      const wedge = (x, y, nx0, ny0, nx1, ny1, round) => {   // the outside of a turn, from one side's normal to the next's
        if (round) { let a0 = Math.atan2(ny0, nx0), da = Math.atan2(ny1, nx1) - a0; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; const n = Math.max(1, Math.ceil(Math.abs(da) / fan)), q = [x, y]; for (let i = 0; i <= n; i++) q.push(x + Math.cos(a0 + da * i / n) * h, y + Math.sin(a0 + da * i / n) * h); piece(...q); return; }
        const cs = nx0 * nx1 + ny0 * ny1, half = Math.sqrt(Math.max(0, (1 + cs) / 2));   // cos of half the turn
        if (join === 'miter' && half > 0 && 1 / half <= ml) { const mx = nx0 + nx1, my = ny0 + ny1, L = Math.hypot(mx, my) || 1, r = h / half; piece(x, y, x + nx0 * h, y + ny0 * h, x + mx / L * r, y + my / L * r, x + nx1 * h, y + ny1 * h); }
        else piece(x, y, x + nx0 * h, y + ny0 * h, x + nx1 * h, y + ny1 * h);
      };
      const endCap = (x, y, ux, uy) => { if (cap === 'round') { const q = []; const a0 = Math.atan2(uy, ux) - Math.PI / 2, n = Math.max(3, Math.ceil(Math.PI / fan)); for (let i = 0; i <= n; i++) q.push(x + Math.cos(a0 + Math.PI * i / n) * h, y + Math.sin(a0 + Math.PI * i / n) * h); piece(...q); } else if (cap === 'square') { const nx = -uy * h, ny = ux * h; piece(x + nx, y + ny, x + nx + ux * h, y + ny + uy * h, x - nx + ux * h, y - ny + uy * h, x - nx, y - ny); } };
      for (const s of subs) {
        const p = s.p; let n = p.length >> 1; if (s.z && n > 1 && Math.abs(p[0] - p[2 * n - 2]) < 1e-6 && Math.abs(p[1] - p[2 * n - 1]) < 1e-6) n--;
        if (n < 2) continue;                // a line with no length draws nothing, as the browser has it
        const last = s.z && n > 2 ? n : n - 1; let px = 0, py = 0, fx = 0, fy = 0;
        for (let i = 0; i < last; i++) {
          const j = (i + 1) % n, x0 = p[2 * i], y0 = p[2 * i + 1], x1 = p[2 * j], y1 = p[2 * j + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, nx = -uy, ny = ux;
          if (i) { const cr = px * uy - py * ux; if (Math.abs(cr) > 1e-4 || px * ux + py * uy < 0) { const sg = cr > 0 ? -1 : 1; wedge(x0, y0, -py * sg, px * sg, nx * sg, ny * sg, join === 'round'); } } else { fx = ux; fy = uy; if (last === n - 1) endCap(x0, y0, -ux, -uy); }
          piece(x0 + nx * h, y0 + ny * h, x1 + nx * h, y1 + ny * h, x1 - nx * h, y1 - ny * h, x0 - nx * h, y0 - ny * h);
          px = ux; py = uy;
          if (i === last - 1) { if (last === n - 1) endCap(x1, y1, ux, uy); else { const cr = px * fy - py * fx; if (Math.abs(cr) > 1e-4 || px * fx + py * fy < 0) { const sg = cr > 0 ? -1 : 1; wedge(p[0], p[1], -py * sg, px * sg, -fy * sg, fx * sg, join === 'round'); } } }
        }
      }
      flush(); if (!done.length) return true;
      const fs = g.fillStyle; g.fillStyle = g.strokeStyle; for (const q of done) C.fill.call(g, q); g.fillStyle = fs;
      return true;
    };
    g.stroke = function (a) { if (!P.INK || a !== undefined || !(this.lineWidth > 0)) return C.stroke.apply(this, arguments); if (!ops.length) return; if (!lay()) return C.stroke.call(this); };
    /* AND A GREAT INTRICATE FILL IS LAID IN PIECES. The same dear way is taken for
       any fill the chip has no short cut for (not a rectangle, a circle, a plain
       convex shape) once its box is past that size: the gold thread of a radius
       round a tower, a ring of light rolling out. Its outline is cut on whole
       device rows and columns, so the pieces meet without a seam, and each is
       filled: the same picture. */
    const dear = () => {
      let m = null, shapes = 0, arcs = 0, pts = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      const at = (x, y) => { const X = m ? m.a * x + m.c * y + m.e : x, Y = m ? m.b * x + m.d * y + m.f : y; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; };
      for (let i = 0; i < ops.length;) {
        const o = ops[i];
        if (o === 'T') { m = ops[i + 1]; i += 2; } else if (o === 'M') { at(ops[i + 1], ops[i + 2]); shapes++; i += 3; } else if (o === 'L') { at(ops[i + 1], ops[i + 2]); pts++; i += 3; } else if (o === 'Z') i++;
        else if (o === 'Q') { at(ops[i + 1], ops[i + 2]); at(ops[i + 3], ops[i + 4]); pts += 4; i += 5; } else if (o === 'C') { at(ops[i + 1], ops[i + 2]); at(ops[i + 3], ops[i + 4]); at(ops[i + 5], ops[i + 6]); pts += 4; i += 7; }
        else if (o === 'R' || o === 'B') { at(ops[i + 1], ops[i + 2]); at(ops[i + 1] + ops[i + 3], ops[i + 2] + ops[i + 4]); shapes++; arcs++; i += o === 'R' ? 5 : 6; }
        else if (o === 'E') { const r = Math.max(ops[i + 3], ops[i + 4]), rx = ops[i + 5] ? r : ops[i + 3], ry = ops[i + 5] ? r : ops[i + 4]; at(ops[i + 1] - rx, ops[i + 2] - ry); at(ops[i + 1] + rx, ops[i + 2] + ry); if (Math.abs(ops[i + 7] - ops[i + 6]) < TAU - 1e-6) pts += 9; else { shapes++; arcs++; } i += 9; }
        else return false;
      }
      if (!over(x0, y0, x1, y1)) return false;
      if (arcs === 1 && !pts && shapes <= 2) return false;       // one circle, one rectangle
      if (!arcs && shapes <= 1 && pts <= 4) return false;        // a wedge, a ray
      return true;
    };
    const pieces = rule => {
      const M = g.getTransform(), det = M.a * M.d - M.b * M.c; if (!det || !isFinite(det)) return true;
      const inv = { a: M.d / det, b: -M.b / det, c: -M.c / det, d: M.a / det, e: (M.c * M.f - M.d * M.e) / det, f: (M.b * M.e - M.a * M.f) / det };
      const subs = lines(M, inv); if (!subs) return false;
      const dev = subs.map(s => { const p = s.p, q = new Array(p.length); for (let i = 0; i < p.length; i += 2) { q[i] = M.a * p[i] + M.c * p[i + 1] + M.e; q[i + 1] = M.b * p[i] + M.d * p[i + 1] + M.f; } return q; }).filter(q => q.length >= 6);
      const cw = g.canvas.width, ch = g.canvas.height;
      const cut = (q, ax, v, more) => {      // the part of a ring of points on one side of a column (ax 0) or a row (1)
        const o = [], n = q.length;
        for (let i = 0; i < n; i += 2) {
          const a = q[i + ax], b = q[(i + 2) % n + ax], ia = more ? a >= v : a <= v, ib = more ? b >= v : b <= v;
          if (ia) o.push(q[i], q[i + 1]);
          if (ia !== ib) { const t = (v - a) / (b - a), X = q[i] + (q[(i + 2) % n] - q[i]) * t, Y = q[i + 1] + (q[(i + 3) % n] - q[i + 1]) * t; o.push(ax ? X : v, ax ? v : Y); }
        }
        return o;
      };
      const lay1 = rings => {
        const path = new Path2D();
        for (const o of rings) { for (let i = 0; i < o.length; i += 2) { const X = o[i], Y = o[i + 1], x = inv.a * X + inv.c * Y + inv.e, z = inv.b * X + inv.d * Y + inv.f; if (i) path.lineTo(x, z); else path.moveTo(x, z); } path.closePath(); }
        C.fill.call(g, path, rule);
      };
      const part = (rings, deep) => {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const q of rings) for (let i = 0; i < q.length; i += 2) { const X = q[i], Y = q[i + 1]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
        if (x1 <= 0 || y1 <= 0 || x0 >= cw || y0 >= ch) return;
        if (!over(x0, y0, x1, y1) || deep > 12) { lay1(rings); return; }
        const ax = x1 - x0 > y1 - y0 ? 0 : 1, v = Math.round(ax ? (y0 + y1) / 2 : (x0 + x1) / 2);
        for (const more of [false, true]) { const r = []; for (const q of rings) { const o = cut(q, ax, v, more); if (o.length >= 6) r.push(o); } if (r.length) part(r, deep + 1); }
      };
      part(dev, 0);
      return true;
    };
    g.fill = function (a) {
      if (P.INK && (a === undefined || typeof a === 'string')) { if (dear() && pieces(a || 'nonzero')) return; }
      return C.fill.apply(this, arguments);
    };
    /* AND A RUN OF THE SAME SMALL LIGHTS IS LAID TOGETHER: `g.later(lay, d)`
       keeps `d` until anything else is drawn, clipped, read or restored, then
       calls lay(g, all of them) once — so what comes after still lies on top,
       and the clip they were drawn under is the one they are laid in. */
    let wait = null, layer = null;
    const flush = g.flushLater = () => { if (!wait) return; const l = wait, f = layer; wait = layer = null; f(g, l); };
    g.later = (lay, d) => { if (wait && layer !== lay) flush(); if (!wait) { wait = []; layer = lay; } wait.push(d); };
    for (const k of ['fill', 'stroke', 'clip', 'restore', 'drawImage', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'getImageData', 'putImageData', 'reset']) {
      const own1 = Object.prototype.hasOwnProperty.call(g, k), f = own1 ? g[k] : C[k]; if (!f) continue;
      g[k] = function () { if (wait) flush(); return (own1 ? f : C[k]).apply(this, arguments); };
    }
    g._ink = true;
    return g;
  };
})();
