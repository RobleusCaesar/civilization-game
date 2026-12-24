"use strict";
/* THE DRAGON'S BREATH (tests/dragonfire.mjs; CLAUDE.md "THE DRAGON'S BREATH" — operator, build 294: "it lays down a
   line of fire (which is good), but they're bland fire sprites and they land like squares on everything… individual to
   the units it hits, be animated, maybe slightly smaller, but denser, and hotter… ground penetrating… feel the pressure
   of the breath… intimately attached to the things it hits, and a part of them… This is our money shot").

   THREE KINDS OF FIRE. THE BREATH and THE GROUND FIRE are a fluid, simulated once (tools/dragonfire/sim.py:
   a jet that strikes a floor, splits and rolls) and played as pictures. WHAT IT HITS burns by itself: a man, an engine, a
   house is taken as his own picture, and a small field of heat is run on it live, fed from HIS outline — so the flame
   climbs off his shoulders and his spear — while the picture under it blackens to a charred shape with fire in its
   cracks and at last comes apart as ash on the wind. AND THE GROUND is struck: torn open along the line, cracked and
   molten, earth thrown, dust driven out flat by the blow.

   A PICTURE ONLY: G.dragonTick and dragonfire (js/deckfx.js) decide who burns and when. Nothing here is written to S,
   nothing is drawn from an RNG but its own, and it is all forgotten on a new world. Without its pictures (a 404, a page
   that cannot read a canvas) every hook stands down to the old fire. */
const DragonFire = window.DragonFire = {
  ON: true,
  DIR: 'test145/assets/fx/dragon/', V: 1,
  // [frame w, frame h, columns, frames]: art pixels, two to a world pixel
  SHEET: { breath: [320, 176, 5, 20], wall: [192, 144, 6, 24] },
  MOUTH: [75, 55], HIT: [165, 173],   // in a breath frame: the jaws, and the ground struck
  JAW: [27, 25],      // the beast's own frames carry a lick of flame: the throat is this far back and up from its tip (world px)
  K: {
    markS: 26,        // a scar lies this long, its last 9 s fading
    cols: 92,         // the burning ground: columns of 4 world px…
    /* …in rows of depth, [tiles north or south of the line, how high]: a sea of fire with men standing in it, never a
       line of flames. The rows south of them are lower, so a man shows through to the waist */
    rows: [[-0.42, 0.7], [-0.2, 0.95], [0.02, 1], [0.24, 0.8], [0.47, 0.62]],
    beds: [[0, 1], [2], [3], [4]],   // …laid in four pictures, so whoever burns stands between them
    tall: 56,        // the tallest tongue (world px). Half of what it was (operator, build 295: "almost too much fire, lets tone it down by like 50%… overwhelming")
    den: 1.5, H: 78, bedMs: 52,   // a bed's grain (pixels a world pixel), its height above its foremost root, and how often it is laid again
    layMs: 2.2,       // …and the most of a frame spent laying them
    bodyMs: 3.2,      // the live fires' share of a frame
    rise: 66,         // how fast flame climbs off a body (world px a second)
    unit: { char: [0.22, 1.0], ash: [1.25, 2.5], dens: 2 },
    bld: { char: [0.35, 1.7], ash: [2.3, 4.3], dens: 1.5 },
  },
  img: {}, _asked: false,
  want() {
    if (this._asked || !this.ON) return;
    this._asked = true;
    for (const n of Object.keys(this.SHEET)) {
      const im = new Image();
      if ('fetchPriority' in im) im.fetchPriority = 'high';
      im.onload = () => { const ok = () => { this.img[n] = im; if (this.ready()) this.warm(); }; if (im.decode) im.decode().then(ok, ok); else ok(); };
      im.onerror = () => { /* the old fire stands */ };
      im.src = this.DIR + n + '.webp?v=' + (CFG.ART_V || 1) + '.' + this.V;
    }
  },
  // what is made once is made while the card is still in the hand, never in the act's first frames
  warm() { setTimeout(() => { try { this.kit(); } catch (e) {} setTimeout(() => { try { this.heatOf(); } catch (e) {} }, 30); }, 30); },
  ready() { return !!(this.ON && this.img.breath && this.img.wall); },

  // ---------------- the state of the fire: render state, never saved ----------------
  t: 0, _s: null, line: null, scars: [], puffs: [], clods: [], motes: [], bodies: new Map(), _seen: new WeakSet(), _ev: null, _sd: 7,
  forget() {
    this.line = null; this.scars = []; this.puffs = []; this.clods = []; this.motes = [];
    this.bodies.clear(); this._seen = new WeakSet(); this._ev = null; this._s = S;
  },
  live() { return !!this.line || this.scars.length > 0 || this.bodies.size > 0 || this.puffs.length > 0 || this.motes.length > 0; },
  rnd() { this._sd = (Math.imul(this._sd, 1664525) + 1013904223) >>> 0; return this._sd / 4294967296; },
  seen(x, y) { return G.visibleAt(x | 0, y | 0); },

  // ---------------- what everything is made of (built once, on first use) ----------------
  _kit: null,
  kit() {
    if (this._kit) return this._kit;
    const N = 128, field = (seed, oct) => {            // smooth noise that tiles, 0..1
      const r = ART.rng(seed), o = new Float32Array(N * N); let amp = 1, tot = 0;
      for (let k = 0; k < oct; k++) {
        const c = 4 << k, L = Float32Array.from({ length: c * c }, () => r());
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const u = x * c / N, v = y * c / N, a = u | 0, b = v | 0; let fu = u - a, fv = v - b; fu *= fu * (3 - 2 * fu); fv *= fv * (3 - 2 * fv);
          const p = L[b * c + a], q = L[b * c + (a + 1) % c], s = L[((b + 1) % c) * c + a], w = L[((b + 1) % c) * c + (a + 1) % c];
          o[y * N + x] += amp * ((p + (q - p) * fu) * (1 - fv) + (s + (w - s) * fu) * fv);
        }
        tot += amp; amp *= 0.55;
      }
      for (let i = 0; i < o.length; i++) o[i] /= tot;
      return o;
    };
    const A = field(31, 4), B = field(77, 5), C = field(131, 3);
    // heat to colour, the simulation's own scale: a coal-dark red edge, white at the heart (a thin gold edge reads olive on grass)
    const ST = [[0, 24, 14, 14], [0.1, 46, 14, 10], [0.2, 112, 22, 8], [0.32, 188, 48, 8], [0.46, 236, 92, 14], [0.6, 255, 146, 32], [0.74, 255, 200, 84], [0.87, 255, 238, 176], [1, 255, 253, 240]];
    const lut = new Uint8ClampedArray(256 * 4);
    for (let i = 0; i < 256; i++) {
      const v = i / 255; let k = 1; while (ST[k][0] < v) k++;
      const a = ST[k - 1], b = ST[k], q = (v - a[0]) / (b[0] - a[0]);
      for (let c = 0; c < 3; c++) lut[i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * q;
      lut[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (v - 0.05) * 6.5));
    }
    const paint = (w, h, f) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true }), im = g.createImageData(w, h), d = im.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = f(x, y), i = (y * w + x) * 4; if (o) { d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = o[3]; } }
      g.putImageData(im, 0, 0); return c;
    };
    const at = (F, x, y) => F[((y | 0) & 127) * 128 + ((x | 0) & 127)];
    const sm = q => q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q);
    const puff = (col, k) => [0, 1, 2].map(v => paint(64, 64, (x, y) => { const d = Math.hypot(x - 32, y - 32) / 32 + (at(B, x + v * 41, y + v * 23) - 0.5) * 0.75;
      const q = sm((0.86 - d) / 0.62); if (q < 0.01) return null; const l = 0.72 + 0.6 * at(A, x + 9 * v, y - 12); return [col[0] * l, col[1] * l, col[2] * l, 255 * k * q]; }));
    const dot = (h) => paint(16, 16, (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5) / 7.5, i = Math.max(0, Math.min(255, (h * (1.15 - d) * 255) | 0)) * 4; const q = sm((1 - d) / 0.75);
      return q > 0 ? [lut[i], lut[i + 1], lut[i + 2], 255 * q] : null; });
    const clod = [0, 1, 2, 3].map(v => paint(16, 16, (x, y) => { const a = Math.atan2(y - 8, x - 8), d = Math.hypot(x - 8, y - 8), e = 4.6 + 2.6 * at(A, a * 14 + v * 31, v * 19);
      if (d > e) return null; const l = 26 + 30 * (1 - (x + y) / 32) + 14 * at(B, x * 5 + v * 9, y * 5); return [l * 1.15, l * 0.86, l * 0.66, 255]; }));
    // what is left of a man: a low drift of ash with a coal or two in it
    const ash = [0, 1, 2].map(v => paint(56, 24, (x, y) => { const u = (x - 28) / 27, top = 21 - 15 * Math.pow(Math.max(0, 1 - u * u), 1.5) * (0.55 + 0.7 * at(A, x * 1.8 + v * 40, 5));
      if (y < top || y > 22 - Math.abs(u) * 2) return null; const n = at(B, x * 3 + v * 13, y * 3), l = 62 + 58 * n + (y < top + 2 ? 34 : 0) - (y - top) * 2; 
      if (n > 0.66 && y > top + 3) return [232, 96 + 60 * n, 24, 255]; return [l, l * 0.96, l * 0.95, 245]; }));
    return (this._kit = { A, B, C, lut, smoke: puff([38, 24, 19], 0.8), dust: puff([112, 92, 66], 0.7), dot: [dot(0.62), dot(0.86), dot(1.1)], clod, ash });
  },

  // ---------------- every frame, once (R.draw, before anything stands on the ground) ----------------
  tick(dt) {
    if (this._s !== S) this.forget();
    const D = S.dragon; if (!D && !this.live()) return;
    if (S.paused) dt = 0;
    dt = Math.min(0.1, dt || 0); this.t += dt;
    const ev = D && D.ev, TL = CFG.TILE, K = this.K, t = this.t;
    if (!this.ready()) return;
    // the line the act lays: every new point of it is a blow
    // (the act lays its line from its first instant; the jet is not down until the beast has reared and opened its jaws)
    const held = ev && ev.phase === 'burn' && ev.t < Beasts.DRAGON.rearS + 0.09;
    const fresh = held ? [] : ((D && D.fire) || []).filter(f => !this._seen.has(f));
    for (const f of fresh) { this._seen.add(f); this.strike(f, fresh.length > 4 ? 0 : 1); }
    if (ev && ev.phase === 'burn' && dt > 0) this.blow(ev, dt);
    if (!held) this.stepLine();
    const step = (list, f) => { for (let i = list.length - 1; i >= 0; i--) if (f(list[i]) === false) { list[i] = list[list.length - 1]; list.pop(); } };
    step(this.puffs, p => { p.a += dt; const d = Math.exp(-dt * p.drag); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; return p.a < p.life; });
    step(this.motes, p => { p.a += dt; if (p.a > 0) { p.vx += (Math.sin(t * 5 + p.s * 40) * 46 + (p.wind || 0) - p.vx * 1.6) * dt; p.vy += (p.up - p.vy) * dt * 1.8; p.x += p.vx * dt; p.y += p.vy * dt; } return p.a < p.life; });
    step(this.clods, c => { c.a += dt; if (c.z > 0 || c.vz > 0) { c.vz -= 330 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += c.w * dt; if (c.z <= 0) { c.z = 0; c.vz = 0; c.down = c.a; } } return c.a < 2.6; });
    // smoke off whatever still burns
    this._sm = (this._sm || 0) + dt;
    while (this._sm > 0.07) { this._sm -= 0.07; const l = this.line; if (l && this.puffs.length < 90) { const c = this.rnd() * l.n | 0, h = this.heat(l, c, 0); if (h > 0.25) { const x = l.x + c * 4, y = l.y + (this.rnd() - 0.5) * 26; if (this.rnd() < 0.5) this.smoke(x, y - 20, 0.6 + this.rnd() * 0.4); this.ember(x, y - 14, 1); } } }
    this.stepBodies(dt);
  },
  /* THE BURNING GROUND: one body along the line the act lays (S.dragon.fire, whose points keep the time each stretch has
     left), read into columns. A save taken over it finds the same ground burning */
  stepLine() {
    const D = S.dragon, F = (D && D.fire) || [], TL = CFG.TILE, n = this.K.cols, t = this.t; let l = this.line;
    if (F.length && !l) {
      const f = F[0], ev = D.ev, west = ev ? ev.dir < 0 : f.x > F[F.length - 1].x;
      l = this.line = { n, x: Math.round(f.x * TL - (west ? n * 4 - 76 : 76)), y: Math.round((ev ? ev.ty : f.y) * TL), fuel: new Float32Array(n), born: new Float32Array(n).fill(-1), full: new Float32Array(n), reach: new Float32Array(n), rows: [], wet: [], scar: null };
      for (const [o] of this.K.rows) { const w = new Uint8Array(n), y = l.y / TL + o; for (let c = 0; c < n; c++) { const x = (l.x + c * 4 + 2) / TL; w[c] = !MapGen.onBoard(x | 0, y | 0) || G.wetAt(x, y) ? 1 : 0; } l.wet.push(w); }
      // how far out the fire runs at each column: tongues of it, never a straight edge
      const A = this.kit().A, B = this.kit().B; for (let c = 0; c < n; c++) l.reach[c] = 0.22 + 0.95 * A[40 * 128 + ((c * 2 + 9) & 127)] + 0.5 * (B[70 * 128 + ((c * 5) & 127)] - 0.5);
      l.scar = this.scar(l); this.scars.push(l.scar);
    }
    this.scars = this.scars.filter(s => t - s.b < this.K.markS);
    if (!l) return;
    l.fuel.fill(0); let any = false;
    for (const f of F) { const c0 = Math.round((f.x * TL - l.x) / 4); for (let c = Math.max(0, c0 - 6); c <= Math.min(n - 1, c0 + 6); c++) { const v = f.ttl - Math.abs(c - c0) * 0.11; if (v > l.fuel[c]) { l.fuel[c] = v; any = true; if (l.born[c] < 0) l.born[c] = t + Math.abs(c - c0) * 0.02; }
      const e = 1 - Math.abs(c - c0) / 7; if (e > l.full[c] + 0.01) { l.full[c] = e; l.scar.open(c); } } }
    if (!any) this.line = null;
  },
  // how high column c burns `out` tiles off the line, 0..1: it rolls outward from the blow, and dies back toward it
  heat(l, c, out) {
    if (l.born[c] < 0) return 0;
    const a = this.t - l.born[c] - out * 0.2, f = (l.fuel[c] - out * 1.3) / 1.6, e = (l.reach[c] * (0.35 + 0.65 * l.full[c]) + 0.3 - out) / 0.42; if (a <= 0 || f <= 0 || e <= 0) return 0;
    // it goes up as it is struck, half as high again, and settles
    return Math.min(1, a / 0.12) * Math.min(1, f) * Math.min(1, e) * Math.min(1, l.full[c] * l.full[c] * 2.2) * (1 + 0.55 * Math.max(0, 1 - a / 0.4));
  },
  /* THE SCAR: the ground under it torn open in one piece as the fire comes along it: burnt black at its heart, thrown
     out in ragged tongues, cracked, and molten in the cracks */
  scar(l) {
    const K = this.kit(), w = l.n * 4, h = 144, mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); return { c, g, im: g.createImageData(8, h) }; };
    const A = mk(), B = mk(), at = (F, x, y) => F[((y | 0) & 127) * 128 + ((x | 0) & 127)], lut = K.lut, sm = q => q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q), s = { x: l.x, y: l.y - h / 2, w, h, b: this.t, cv: A.c, gl: B.c };
    const wet = (x, y) => { const X = (l.x + x) / CFG.TILE, Y = (s.y + y) / CFG.TILE; return G.wetAt(X, Y); };
    s.open = c => {
      s.b = this.t; const k = c >> 1; if (k * 2 + 1 >= l.n) return;
      const a = A.im.data, b = B.im.data, x0 = k * 8;
      for (let y = 0; y < h; y++) { const water = wet(x0 + 4, y); for (let i = 0; i < 8; i++) {
        const x = x0 + i, z = (y * 8 + i) * 4, d = Math.abs(y - h / 2) / (h / 2), n1 = at(K.A, x * 1.3, y * 0.7 + 30), n2 = at(K.B, x * 1.1 + 50, y * 1.5);
        // the ragged edge: long tongues thrown out across the line
        const u = (x + 0.5) / 4 - 0.5, c0 = Math.max(0, u | 0), c1 = Math.min(l.n - 1, c0 + 1), fu = u - c0, full = l.full[c0] * (1 - fu) + l.full[c1] * fu, run = l.reach[c0] * (1 - fu) + l.reach[c1] * fu;
        const reach = (0.12 + run * 0.46 + 0.34 * at(K.A, x * 0.8 + 77, (y > h / 2 ? 20 : 90) + d * 12)) * sm(full * 1.5), q = water ? 0 : sm((reach - d + (n2 - 0.5) * 0.26) / 0.24), l0 = 13 + 24 * n2 * n2;
        a[z] = l0 + 9; a[z + 1] = l0 + 3; a[z + 2] = l0; a[z + 3] = 236 * q * (0.76 + 0.24 * n1);
        const k1 = Math.abs(at(K.A, x * 1.25 + 11, y * 2) - 0.5), k2 = Math.abs(at(K.B, x * 0.9 + 90, y * 1.4) - 0.5), kk = q * sm((0.72 * reach - d) / 0.4) * Math.max(0, 1 - Math.min(k1 * 34, k2 * 44)), v = Math.min(255, (0.2 + kk * 0.5) * 255 | 0) * 4;
        b[z] = lut[v]; b[z + 1] = lut[v + 1]; b[z + 2] = lut[v + 2]; b[z + 3] = kk < 0.05 ? 0 : 255 * Math.min(1, kk * 1.6);
      } }
      A.g.putImageData(A.im, x0, 0); B.g.putImageData(B.im, x0, 0);
    };
    return s;
  },
  // one point of the line: the ground opens and earth goes up
  strike(f, loud) {
    if (!loud) return;
    const TL = CFG.TILE, r = () => this.rnd(), x = f.x * TL, y = f.y * TL;
    for (let i = 0; i < 5; i++) this.earth(x, y, 1);
    for (let i = 0; i < 3; i++) this.gust(x, y, (i - 1) * 0.5 + (r() < 0.5 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5), 120 + r() * 80);
    for (let i = 0; i < 4; i++) this.ember(x, y - 4, 1.5);
  },
  // the breath bearing down: the first blow, then its weight for as long as it lasts
  blow(ev, dt) {
    const TL = CFG.TILE, C = Beasts.DRAGON, r = () => this.rnd(), dir = ev.dir < 0 ? -1 : 1, x = (ev.x + dir * C.reach) * TL, y = ev.ty * TL;
    if (ev.t < C.rearS + 0.09) return;
    if (this._ev !== ev) {
      this._ev = ev; this._q = 0;
      if (ev.t < C.rearS + 0.4) {
        for (let i = 0; i < 30; i++) this.gust(x, y, i / 30 * Math.PI * 2 + r() * 0.2, 230 + r() * 70);
        for (let i = 0; i < 34; i++) this.earth(x, y, 1.7);
        if (window.R && R.shakeAt && Beasts.inView(ev.x, ev.y, 3)) R.shakeAt(9, 0.4);
      }
    }
    for (this._q += dt; this._q > 0.085; this._q -= 0.085) {
      this.earth(x, y, 1.2); this.earth(x, y, 1); this.gust(x, y, r() * Math.PI * 2, 190 + r() * 60); this.ember(x, y - 8, 2); this.ember(x, y - 8, 2);
      if (r() < 0.5) this.smoke(x - dir * 18, y - 44, 1.2);
      // the weight of it, felt the whole way down the line
      if (window.R && R.shakeAt && Beasts.inView(ev.x, ev.y, 2)) R.shakeAt(2.4, 0.12);
    }
  },
  earth(x, y, k) { if (this.clods.length > 110) return; const r = () => this.rnd(), a = r() * Math.PI * 2, v = (30 + r() * 80) * k; this.clods.push({ x: x + Math.cos(a) * 5, y: y + Math.sin(a) * 4, z: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: (70 + r() * 90) * k, s: 0.8 + r() * r() * 2.3, r: r() * 6, w: (r() - 0.5) * 16, a: 0, v: r() * 4 | 0, hot: r() < 0.35 }); },
  gust(x, y, a, v) { if (this.puffs.length > 110) return; const r = this.rnd(); this.puffs.push({ k: 'dust', x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 5, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.55, a: 0, life: 0.6 + r * 0.5, s0: 9, s1: 30 + r * 16, drag: 3.6, v: r * 3 | 0, al: 0.62 }); },
  smoke(x, y, k) { const r = this.rnd(); this.puffs.push({ k: 'smoke', x: x + (r - 0.5) * 12, y, vx: 5 + r * 12, vy: -30 - r * 16, a: 0, life: 2 + r * 1.2, s0: 12 * k, s1: 50 * k, drag: 0.35, v: r * 3 | 0, al: 0.62 }); },
  ember(x, y, k) { if (this.motes.length > 190) return; const r = () => this.rnd(), a = r() * Math.PI * 2; this.motes.push({ x: x + (r() - 0.5) * 14, y: y + (r() - 0.5) * 6, vx: Math.cos(a) * 60 * k, vy: -40 * k - r() * 70 * k, up: -26 - r() * 34, a: 0, life: 0.8 + r() * 1.5, s: r(), z: 0.7 + r() * r() * 1.7 }); },
  flake(x, y, wind) { if (this.motes.length > 230) return; const r = () => this.rnd(); this.motes.push({ ash: 1, x, y, vx: wind * (8 + r() * 26), vy: -6 - r() * 20, up: -10 - r() * 18, wind: wind * 40, a: 0, life: 1 + r() * 1.4, s: r(), z: 0.6 + r() * 1.1 }); },

  // ---------------- WHAT IT HITS, BURNING AS ITSELF ----------------
  /* a body: its picture on a small grid with room round it for flame. `k` its kind ('u' a unit, 'b' a building), `pic`
     and the world rect it is drawn in, `foot` the row it stands on, `keep` a building that will live (flame alone) */
  body(id, k, pic, rect, foot, o) {
    const C = k === 'u' ? this.K.unit : this.K.bld, d = C.dens, mx = k === 'u' ? 11 : 18, mt = k === 'u' ? 30 : 56, mb = 5;
    const b = Object.assign({ id, k, C, d, x: rect.x - mx, y: rect.y - mt, mx, mt, w: Math.ceil((rect.w + mx * 2) * d), h: Math.ceil((rect.h + mt + mb) * d), foot, born: this.t, a: 0, acc: 0, seed: this.rnd() * 128 | 0 }, o || {});
    const n = b.w * b.h;
    b.T = new Float32Array(n); b.T2 = new Float32Array(n); b.m = new Uint8Array(n); b.rgb = new Uint8Array(n * 3);
    b.cv = document.createElement('canvas'); b.cv.width = b.w; b.cv.height = b.h; b.g = b.cv.getContext('2d', { willReadFrequently: true });
    b.out = b.g.createImageData(b.w, b.h); b.top = new Int16Array(b.w); b.ph = b.seed * 3; b.tall = k === 'u' ? 25 : 50;
    if (k === 'b') { b.pic = document.createElement('canvas'); b.pic.width = pic.width; b.pic.height = pic.height; b.pic.getContext('2d').drawImage(pic, 0, 0); b.pr = rect; }
    if (!this.trace(b, pic, 0, 1)) return null;
    for (let i = 0; i < n; i++) if (b.m[i]) b.T[i] = 0.8;
    this.bodies.set(id, b);
    return b;
  },
  // read its outline and its colours off its own picture (a man bends and beats at himself: `lean`, `tall`)
  trace(b, pic, lean, tall) {
    const c = this._tc || (this._tc = document.createElement('canvas')), w = b.w, h = b.h;
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); this._tg = null; }
    const g = this._tg || (this._tg = c.getContext('2d', { willReadFrequently: true })), rw = w - 2 * b.mx * b.d, rh = h - (b.mt + 5) * b.d, by = (b.mt * b.d + rh);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingEnabled = true;
    g.setTransform(1, 0, -lean, tall, b.mx * b.d + lean * by, by * (1 - tall));
    try { g.drawImage(pic, 0, b.mt * b.d, rw, rh); } catch (e) { return false; }
    let px; try { px = g.getImageData(0, 0, w, h).data; } catch (e) { this.ON = false; return false; }   // a page from disk cannot read it: the old fire
    let any = 0;
    for (let i = 0, j = 0; i < w * h; i++, j += 4) { const on = px[j + 3] > 110 ? 1 : 0; any += on; b.m[i] = on; if (on) { b.rgb[i * 3] = px[j]; b.rgb[i * 3 + 1] = px[j + 1]; b.rgb[i * 3 + 2] = px[j + 2]; } }
    // its crown, column by column: the simulated flame is rooted there (burn)
    for (let x = 0; x < w; x++) { let y = 0; while (y < h && !b.m[y * w + x]) y++; b.top[x] = y < h ? y : -1; }
    return any > 8;
  },
  stepBodies(dt) {
    if (!this.bodies.size) return;
    const L = [...this.bodies.values()];
    for (const b of L) {
      b.a = this.t - b.born; b.acc += dt;
      if (b.k === 'u' && !b.dead && !Units.get(b.id)) { b.dead = this.t; }
      const end = b.keep ? 5.2 : Math.max(b.C.ash[1], (b.ashAt || 0) + b.C.ash[1] - b.C.ash[0]) + 0.7;
      if (b.a > end) this.bodies.delete(b.id);
    }
    if (!(dt > 0)) return;
    // the longest unattended first, inside the frame's share; whoever misses this frame is first in the next
    L.sort((a, b) => b.acc - a.acc);
    const t0 = performance.now();
    for (const b of L) { if (b.a < 0 || b.acc < 0.034) continue; this.burn(b, Math.min(0.09, b.acc)); b.acc = 0; if (performance.now() - t0 > this.K.bodyMs) break; }
  },
  burn(b, dt) {
    const { w, h, T, T2, m, rgb, d } = b, K = this.kit(), A = K.A, B = K.B, lut = K.lut, o = b.out.data, a = b.a, C = b.C, unit = b.k === 'u';
    const q = (s) => Math.max(0, Math.min(1, (a - s[0]) / (s[1] - s[0])));
    // the ash waits for the man to be dead: the act decides that, not the picture
    if (!b.keep && b.ashAt == null && a > C.ash[0] && (b.k === 'b' || b.dead)) b.ashAt = a;
    const ch = b.keep ? 0 : q(C.char), as = b.ashAt == null ? 0 : Math.min(1.15, (a - b.ashAt) / (C.ash[1] - C.ash[0]) * 1.15);
    const feed = b.keep ? Math.max(0, 1 - Math.max(0, a - 2.6) / 2.4) : 1 - Math.max(0, as - 0.25) * 1.25;    // how hard it burns
    const flash = Math.max(0, 1 - a / (unit ? 0.3 : 0.45)), rise = this.K.rise * d * dt * (unit ? 1 : 1.5), sway = 2.1 * d * dt * 14, wind = b.dir * 9 * d * dt;
    const ty = (this.t * 74) | 0, tx = b.seed, cool = dt * (unit ? 1.35 : 0.85), dir = b.dir, W1 = w - 1.01, H1 = h - 1.01, inv = 1 / w, inh = 1 / h, blaze = 0.5 + 0.6 * flash, big = unit ? 1 : 0.5;
    const top = b.mt * d + 4, mid = w / 2, pinch = dt * (unit ? 2.2 : 3.4), rim0 = 7 * d; let lost = 0;
    const hw = this.heatOf(), fb = (((this.t * 21 + b.seed) | 0) % 24) * 144 * 192, tall = b.tall * d * (1 + 0.3 * flash), tp = b.top, nt = b.nt || (b.nt = new Int16Array(w)), burnK = feed * (b.keep ? 0.94 : 1); nt.fill(-1);
    for (let y = 0; y < h; y++) {
      const ny = ((y + ty) & 127) << 7, nz = ((y * 2 + ty * 2) & 127) << 7, nb = (y & 127) << 7;
      for (let x = 0; x < w; x++) {
        const i = y * w + x, n1 = A[ny | ((x + tx) & 127)], n2 = B[nz | ((x * 2 + tx) & 127)];
        const hi = y < top ? (top - y) * inh : 0; let sx = x - (n1 - 0.5) * sway - wind + (x - mid) * pinch * hi, sy = y + rise * (0.45 + n2 * 1.15);
        sx = sx < 0 ? 0 : sx > W1 ? W1 : sx; sy = sy < 0 ? 0 : sy;
        let v = 0;
        if (sy < H1) { const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, k = y0 * w + x0; const p = T[k] + (T[k + 1] - T[k]) * fx, r = T[k + w] + (T[k + w + 1] - T[k + w]) * fx; v = p + (r - p) * fy; }
        v -= cool * (0.35 + n2 * 1.35 + hi * 0.9);
        const er = Math.min(x, w - 1 - x, y); if (er < rim0) v *= 0.82 + 0.18 * er / rim0;
        const on = m[i]; let gone = 0, cr = 0, cg = 0, cb = 0, al = 0;
        if (on) {
          // the burn crosses it the way the breath ran, eating in on the noise; ash goes from the crown, down the wind
          const sp = B[nb | ((x + tx) & 127)], along = dir > 0 ? x * inv : 1 - x * inv;
          const ash = as > 0 ? as - (sp * 0.62 + y * inh * 0.5 + (1 - along) * 0.1 - 0.12) : -1;
          if (ash > 0) { gone = 1; if (ash < 0.03) lost = i; }
          else {
            if (nt[x] < 0) nt[x] = y;
            const c = ch <= 0 ? 0 : Math.max(0, Math.min(1, (ch * 1.5 - along * 0.5 - sp * 0.4) * 2.6)), j = i * 3, k = 1 - c;
            const L = (rgb[j] * 3 + rgb[j + 1] * 6 + rgb[j + 2]) * 0.1, coal = 6 + L * 0.09;
            cr = rgb[j] * k + (coal + 5) * c; cg = rgb[j + 1] * k + coal * c; cb = rgb[j + 2] * k + coal * c; al = 255;
            // the edge of the burn is white hot, and fire stays alive in the cracks behind it
            const rim = c > 0 && c < 1 ? 1 - Math.abs(c - 0.5) * 2 : 0, vein = Math.max(0, 1 - Math.abs(A[((y * 3 + 40) & 127) << 7 | ((x * 3 + tx) & 127)] - 0.5) * 15) * c * (0.45 + 0.55 * n1) * (as > 0 ? 1 : 0.85), ed = ash > -0.09 && as > 0 ? 1 + ash / 0.09 : 0;
            // what was dark in it — a door, a window, the gap under an arm — is where the fire inside it shows
            const pit = L < (unit ? 26 : 44) ? Math.min(1, a * 2.2) * (0.42 + 0.5 * n2) * (1 - Math.max(0, as)) : 0;
            const hot = Math.max(rim * 0.95, vein * 0.66, ed * 0.92, pit);
            if (hot > 0.08) { const l = (hot * 255 | 0) * 4, z = Math.min(1, hot * 1.7); cr += (lut[l] - cr) * z; cg += (lut[l + 1] - cg) * z; cb += (lut[l + 2] - cb) * z; }
            // and it feeds the flame: hardest at its outline and its crown
            const e = !m[i - 1] || !m[i + 1] || !m[i - w] ? 1 : 0.62, tg = A[(((y * 0.5 + ty * 0.35) & 127) << 7) | ((x * big + tx * 3) & 127)], s = (e * blaze + (tg - 0.42) * 1.9 + n1 * 0.4 - 0.1) * feed;
            if (n2 + flash * 0.5 > 0.36 && s > v) v = s;
          }
        }
        if (v < 0) v = 0; else if (v > 1.05) v = 1.05;
        T2[i] = v;
        /* and the breath's own flame stands on its crown: the simulated wall, rooted column by column in the outline of
           this very man, drawn in as it climbs */
        if (hw && !on) {
          const xs = mid + (x - mid) * (1 + 0.75 * hi * h / tall) | 0, c0 = xs >= 0 && xs < w ? tp[xs] : -1;
          if (c0 > y - 1) { const tn = 0.45 + 0.8 * A[((b.seed * 3 + ty * 0.06) & 127) << 7 | ((xs * (unit ? 2 : 0.9)) & 127)], up = (c0 - y) * 144 / (tall * tn) | 0; if (up < 143) { const rs = up / 144, hv = hw[fb + up * 192 + ((xs * (unit ? 1.6 : 1.3) + b.ph) % 192 | 0)] * (rs < 0.15 ? 0.5 + rs * 3.4 : 1) - (1 - burnK) * (0.2 + rs) - rs * rs * 0.3 - Math.max(0, 0.62 - A[((b.seed + 30) & 127) << 7 | ((xs * (unit ? 2.4 : 1.1) + ty * 0.12) & 127)] - 0.1 * flash) * rs * (unit ? 1.5 : 2.4); v = Math.max(v * 0.5, hv); } }
          if (y < rim0) v -= (1 - y / rim0) * 0.85; if (v < 0) v = 0;
        }
        // flame over him: a flash that swallows him whole, then he shows black inside it
        const sh = on && !gone && !b.keep, l = Math.min(255, (v > 0.66 ? 0.66 + (v - 0.66) * 0.5 : v) * (sh ? 176 + 16 * flash : 252) | 0) * 4, over = sh ? Math.max(flash * 0.82, 0.62 * (1 - ch) + 0.16) * (v < 0.34 ? 0 : 1) : on && b.keep ? 0.8 : 1, fa = lut[l + 3] * over / 255, z = i * 4;
        if (al) { o[z] = cr + (lut[l] - cr) * fa; o[z + 1] = cg + (lut[l + 1] - cg) * fa; o[z + 2] = cb + (lut[l + 2] - cb) * fa; o[z + 3] = b.keep ? 255 * fa : 255; }
        else { o[z] = lut[l]; o[z + 1] = lut[l + 1]; o[z + 2] = lut[l + 2]; o[z + 3] = 255 * fa; }
      }
    }
    b.T = T2; b.T2 = T;
    if (as > 0) { b.top = nt; b.nt = tp; }               // as it crumbles its flame comes down with it
    b.g.putImageData(b.out, 0, 0); b.drawn = true;
    // what has come off him blows away
    if (lost) for (let k = 0; k < (unit ? 2 : 5); k++) { const p = lost - (this.rnd() * w * 3 | 0) + (this.rnd() * 12 | 0); if (p > 0) this.flake(b.x + (p % w) / d, b.y + (p / w | 0) / d, dir); }
    if (this.rnd() < dt * (unit ? 5 : 13) * feed) this.ember(b.x + b.w / d / 2, b.y + b.h / d * 0.5, 0.8);
    if (this.rnd() < dt * (unit ? 0.8 : 4) * Math.max(0, feed)) this.smoke(b.x + b.w / d / 2, b.y + b.mt * 0.7, unit ? 0.6 : 1.3);
  },
  // a unit the breath has marked (R.draw's burnT branch). True when it is drawn here
  unit(g, u) {
    if (!this.ready()) return false;
    let b = this.bodies.get(u.id);
    const TL = CFG.TILE, B = R.unitBox(u), img = R.unitSprite(u);
    if (!img) return false;
    const D = R.frameBox ? R.frameBox(u, img, B) : B, x = u.x * TL - D / 2, y = R.frameTop(u.y, B, D);
    if (!b) {
      const ev = S.dragon && S.dragon.ev, dir = ev && ev.dir < 0 ? -1 : 1;
      b = this.body(u.id, 'u', img, { x, y, w: D, h: D }, u.y * TL + TL / 2 - CFG.SPRITE_LIFT, { dir });
      if (!b) return false;
      // he goes up when the fire reaches him: as the front passes, a little later the farther he stands from the line
      if (ev && ev.phase === 'burn') { const v = ev.card && Deck.FX.dragonfire ? Deck.FX.dragonfire.STRAFE : 3.2, ahead = (u.x - (ev.x + dir * Beasts.DRAGON.reach)) * dir; b.born = this.t + Math.max(Beasts.DRAGON.rearS - ev.t, 0) + Math.min(1.15, Math.max(0, ahead / v) + Math.abs(u.y - ev.ty) * 0.09); }
    }
    b.a = this.t - b.born;
    if (b.a < 0 || !b.drawn) { g.imageSmoothingEnabled = true; g.drawImage(img, x, y, D, D); return true; }
    if (b.a < 0.95) { const k = Math.min(1, b.a / 0.95); this.trace(b, img, Math.sin(b.a * 26 + b.seed) * 0.13 * (1 - k * 0.6), 1 - 0.13 * k); }
    return true;                                       // (he stands in the fire, not on it: drawn among its rows, drawGround)
  },
  // a building the fire reaches, asked BEFORE the blow lands (js/deckfx.js, dragonfire.burnTick)
  building(b) {
    if (!this.ready() || !G.visibleAt(b.x, b.y) || this.bodies.has('b' + b.id)) return;
    const TL = CFG.TILE, sz = Bld.size(b), ev = S.dragon && S.dragon.ev, dir = ev && ev.dir < 0 ? -1 : 1;
    const pic = b.construction > 0 ? null : R.wornSprite(b, true); if (!pic) return;
    const r = pic._cfArt ? R.artRect(pic, b.x * TL, b.y * TL, sz * TL, sz * TL) : { x: b.x * TL, y: b.y * TL, w: sz * TL, h: sz * TL };
    const o = this.body('b' + b.id, 'b', pic, r, (b.y + sz) * TL, { dir, bld: b, keep: true });
    if (!o) return;
    if (ev && ev.phase === 'burn' && ev.t < Beasts.DRAGON.rearS + 0.1) o.born += Beasts.DRAGON.rearS + 0.1 - ev.t;
    const cx = r.x + r.w / 2, fy = (b.y + sz) * TL;
    for (let i = 0; i < 12 * sz; i++) this.earth(cx, fy - 8, 1.25);
    for (let i = 0; i < 16; i++) this.ember(cx, fy - r.h * 0.5, 2.2);
  },
  // …and whether it fell: then it stands here as a burning shape until it is ash, in place of its old fall
  fell(b) {
    const o = this.bodies.get('b' + b.id);
    if (!o || !o.keep) return !!o;
    o.keep = false; return true;
  },
  drawBody(g, b) {
    g.imageSmoothingEnabled = true;
    if (b.pic && !b.keep && b.a < 0.5) g.drawImage(b.pic, b.pr.x, b.pr.y, b.pr.w, b.pr.h);
    if (b.drawn && b.a >= 0) g.drawImage(b.cv, b.x, b.y, b.w / b.d, b.h / b.d);
  },

  // ---------------- the pictures ----------------
  frame(g, n, f, x, y, w, h) { const s = this.SHEET[n]; g.drawImage(this.img[n], f % s[2] * s[0], (f / s[2] | 0) * s[1], s[0], s[1], x, y, w, h); },
  // on the bare ground, under roads' ends, buildings and people
  drawScorch(g) {
    if (!this.scars.length || !this.ready()) return;
    const t = this.t;
    R.clipBoard(g, () => {
      g.imageSmoothingEnabled = true;
      for (const s of this.scars) {
        const a = t - s.b, out = Math.min(1, (this.K.markS - a) / 9);
        g.globalAlpha = out * 0.9; g.drawImage(s.cv, s.x, s.y);
        const m = Math.exp(-Math.max(0, a - 1) / 4.5) * (0.82 + 0.18 * Math.sin(t * 5)); if (m > 0.02) { g.globalAlpha = m; g.drawImage(s.gl, s.x, s.y); }
      }
      g.globalAlpha = 1;
    });
  },
  /* THE SEA OF FIRE. Each bed is a few rows of the simulated wall mixed as HEAT, column by column: a row is as hot as
     that stretch still burns, so where it fails it cools from its crown down through red to nothing — never a cut edge,
     never a repeated flame — its roots glow red in the earth, and the nearer row lies over the farther. Then it is lit */
  heatOf() {
    if (this._hw) return this._hw;
    const s = this.SHEET.wall, c = document.createElement('canvas'); c.width = s[0] * s[2]; c.height = s[1] * Math.ceil(s[3] / s[2]);
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(this.img.wall, 0, 0);
    let d; try { d = g.getImageData(0, 0, c.width, c.height).data; } catch (e) { this.ON = false; return null; }
    const o = new Float32Array(s[3] * s[0] * s[1]);    // [frame][up from the root][x], so a flame is read the way it climbs
    for (let f = 0; f < s[3]; f++) for (let y = 0; y < s[1]; y++) for (let x = 0; x < s[0]; x++) o[(f * s[1] + s[1] - 1 - y) * s[0] + x] = d[(((f / s[2] | 0) * s[1] + y) * c.width + f % s[2] * s[0] + x) * 4] / 255;
    return (this._hw = o);
  },
  bed(l, i) {
    const K = this.K, den = K.den, t = this.t; let r = l.rows[i];
    if (!r) {
      const c = document.createElement('canvas'); c.width = Math.round(l.n * 4 * den); c.height = Math.round((K.H + 26) * den);
      const g = c.getContext('2d', { willReadFrequently: true }); r = l.rows[i] = { c, g, im: g.createImageData(c.width, c.height), T: new Float32Array(c.width * c.height), A: new Float32Array(c.width * c.height), at: -1, any: false, y: K.rows[K.beds[i][K.beds[i].length - 1]][0] };
    }
    if (r.at >= 0 && t >= r.at && (t - r.at < K.bedMs / 1000 || this._laid > K.layMs)) return r;
    const T00 = performance.now();
    const hw = this.heatOf(); if (!hw) return r;
    r.at = t; r.any = false; r.T.fill(0); r.A.fill(0);
    const kit = this.kit(), A = kit.A, B = kit.B, lut = kit.lut, w = r.c.width, h = r.c.height, T = r.T, O = r.A, foot0 = K.H * den, TL = CFG.TILE;
    for (const j of K.beds[i]) {
      const [o, k] = K.rows[j], out = Math.abs(o), wet = l.wet[j], f = ((t * 20 + j * 5) | 0) % 24, base = f * 144 * 192, ph = j * 53 + 17, up = (o - r.y) * TL * den;
      for (let x = 0; x < w; x++) {
        const u = Math.max(0, Math.min(l.n - 1.001, x / den / 4 - 0.5)), c = u | 0, q = u - c;
        if (wet[c]) continue;
        const e0 = this._h(l, j, c, out), e1 = this._h(l, j, c + 1, out), e = e0 + (e1 - e0) * q; if (e < 0.03) continue;
        const wx = x / den, n = A[((j * 23 + (t * 4 | 0)) & 127) * 128 + ((wx * 0.7 + j * 31) & 127)], n2 = A[((j * 41 + 64) & 127) * 128 + ((wx * 0.23 + j * 17) & 127)];
        // (the near rows burn in patches: tongues with the ground showing between them, never a bank of flame)
        const fine = B[((j * 19 + (t * 9 | 0)) & 127) * 128 + ((wx * 3.1 + j * 7) & 127)] - 0.5;
        const env = e * k * (o > 0.1 ? Math.max(0, 0.06 + (n - 0.36) * 2.3 + n2 * 0.5 + fine * 0.9) : 0.42 + n * 0.42 + n2 * 0.5 + fine * 0.25), root = 0.1 + 0.16 * B[(j * 7 + 3 & 127) * 128 + ((wx * 2.1 + j * 13) & 127)], cold = Math.max(0, 1 - env), tall = K.tall * den * Math.max(0.35, Math.min(1.12, 0.35 + env * 0.72)), step = 144 / tall;
        const y0 = foot0 + up + (n2 - 0.5) * 16 * den + (B[90 * 128 + ((wx * 1.3 + j * 9) & 127)] - 0.5) * 14 * den + fine * 13 * den, sx = (wx * 1.7 + ph + (j & 1 ? t * 9 : -t * 7) + 1920) % 192 | 0;
        let sy = 0, miss = 0;
        for (let y = y0 | 0; y >= 0 && sy < 143; y--, sy += step) {
          if (y >= h) continue;
          const rise = sy / 144; let v = hw[base + (sy | 0) * 192 + sx] * (rise < root ? 0.45 + 0.55 * rise / root : 1) - cold * (0.16 + rise * 1.25);
          if (v < 0.05) { if (++miss > 44) break; continue; }
          // it grows out of the earth: thin at its root, where the glow of the ground shows through it, solid a hand up
          r.any = true; const a = (v > 0.2 ? 1 : (v - 0.05) * 6.67) * (rise < root ? rise / root : 1), z = y * w + x; T[z] = T[z] * (1 - a) + v * a; O[z] = O[z] * (1 - a) + a;
        }
      }
    }
    if (r.any) { const o = r.im.data; for (let z = 0, p = 0; z < T.length; z++, p += 4) { const al = O[z]; if (al > 0.01) { let v = T[z] / al; if (v > 0.68) v = 0.68 + (v - 0.68) * 0.55; const q = Math.min(255, v * 262 | 0) * 4; o[p] = lut[q]; o[p + 1] = lut[q + 1]; o[p + 2] = lut[q + 2]; o[p + 3] = 255 * al; } else o[p + 3] = 0; } r.g.putImageData(r.im, 0, 0); }
    this._laid += performance.now() - T00;
    return r;
  },
  // a column's heat, worked out once a bed's laying
  _h(l, j, c, out) { const m = l.memo || (l.memo = []), k = m[j] || (m[j] = { t: -1, v: new Float32Array(l.n) }); if (k.t !== this.t) { k.t = this.t; for (let i = 0; i < l.n; i++) k.v[i] = this.heat(l, i, out); } return k.v[c]; },
  // among the buildings, before the people: the sea of fire and what burns in it, back to front
  drawGround(g) {
    if (!this.live() || !this.ready()) return;
    const K = this.kit(), TL = CFG.TILE, t = this.t, L = [], l = this.line;
    // the bed longest unlaid first, and no more of them in one frame than its share: the rest keep the last picture a frame longer
    this._laid = 0;
    if (l) this.K.beds.map((_, i) => i).sort((a, b) => ((l.rows[a] || 0).at || 0) - ((l.rows[b] || 0).at || 0)).forEach(i => { const r = this.bed(l, i); if (r.any) L.push([l.y + r.y * TL, 0, r]); });
    for (const b of this.bodies.values()) if ((b.drawn && b.a >= 0) || (b.pic && !b.keep)) L.push([b.foot, 1, b]);
    L.sort((a, b) => a[0] - b[0]);
    R.clipBoard(g, () => {
      g.imageSmoothingEnabled = true;
      this.drawPuffs(g, 'dust');
      for (const c of this.clods) this.drawClod(g, c);
      if (S.dragon && S.dragon.ash) for (const a of S.dragon.ash) { const q = Math.min(1, a.ttl / 1.4), v = (a.x * 7 + a.y * 13 | 0) % 3; g.globalAlpha = q * (this.bodyAt(a) ? 0.35 : 1); g.drawImage(K.ash[v], a.x * TL - 13, a.y * TL + TL / 2 - CFG.SPRITE_LIFT - 11, 26, 11); }
      g.globalAlpha = 1;
      for (const [y, k, o] of L) if (k === 0) g.drawImage(o.c, l.x, y - this.K.H, l.n * 4, o.c.height / this.K.den); else this.drawBody(g, o);
      g.globalAlpha = 1;
    });
    // a building nearer than the fire stands before it
    if (l && R.redrawFront) R.redrawFront(g, { x0: l.x, y0: l.y - 84, x1: l.x + l.n * 4, y1: l.y + 48 }, l.y / TL + 0.6);
  },
  bodyAt(a) { for (const b of this.bodies.values()) if (b.k === 'u' && Math.abs(b.x + b.w / b.d / 2 - a.x * CFG.TILE) < 4) return true; return false; },
  drawClod(g, c) {
    const K = this.kit(), s = c.s * 1.5, al = Math.min(1, (2.6 - c.a) / 0.9);
    if (c.z > 2) { g.globalAlpha = 0.25 * al; g.drawImage(K.smoke[0], c.x - s, c.y - s * 0.4, s * 2, s * 0.9); }
    g.globalAlpha = al;
    g.save(); g.translate(c.x, c.y - c.z); g.rotate(c.r); g.drawImage(K.clod[c.v], -s, -s, s * 2, s * 2);
    if (c.hot && c.a < 1.6) { g.globalAlpha = al * (1 - c.a / 1.6); g.drawImage(K.dot[1], -s * 0.7, -s * 0.7, s * 1.4, s * 1.4); }
    g.restore();
  },
  drawPuffs(g, k) {
    const K = this.kit();
    for (const p of this.puffs) { if (p.k !== k) continue; const q = p.a / p.life, s = p.s0 + (p.s1 - p.s0) * Math.sqrt(q); g.globalAlpha = p.al * Math.min(1, q * 7) * (1 - q); const w = k === 'dust' ? s * 1.35 : s, h = k === 'dust' ? s * 0.66 : s; g.drawImage(K[k][p.v], p.x - w / 2, p.y - h / 2, w, h); }
    g.globalAlpha = 1;
  },
  // over the people: the smoke, the embers and the ash on the wind
  drawOver(g) {
    if (!this.live() || !this.ready()) return;
    const K = this.kit();
    R.clipBoard(g, () => {
      g.imageSmoothingEnabled = true;
      this.drawPuffs(g, 'smoke');
      for (const p of this.motes) {
        if (p.a < 0) continue; const q = p.a / p.life;
        g.globalAlpha = Math.min(1, (1 - q) * 2) * (p.ash ? 0.85 : 1);
        if (p.ash) { const s = p.z * 1.7; g.drawImage(q < 0.22 ? K.dot[0] : K.clod[(p.s * 4) | 0], p.x - s, p.y - s * 0.6, s * 2, s * 1.2); }
        else { const s = p.z * (1.9 - q); g.drawImage(K.dot[q < 0.25 ? 2 : q < 0.6 ? 1 : 0], p.x - s, p.y - s, s * 2, s * 2); }
      }
      g.globalAlpha = 1;
    });
  },
  // from the jaws to the ground (R.drawDragonBreath)
  breath(g, mx, my, tx, ty, t, dir, fade) {
    const M = this.MOUTH, H = this.HIT, a = t - Beasts.DRAGON.rearS, k = Math.min(1, Math.max(0.05, a / 0.11)), f = (t * 21 | 0) % 20;
    mx -= dir * this.JAW[0]; my -= this.JAW[1];
    const sx = Math.abs(tx - mx) / (H[0] - M[0]), sy = (ty - my) / (H[1] - M[1]);
    g.save(); g.imageSmoothingEnabled = true; g.globalAlpha = fade; g.translate(mx, my); g.scale(dir * sx * k, sy * k); g.translate(-M[0], -M[1]);
    this.frame(g, 'breath', f, 0, 0, 320, 176);
    g.restore(); g.globalAlpha = 1;
  },
};
