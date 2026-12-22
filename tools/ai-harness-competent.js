/* tools/ai-harness-competent.js — THE COMPETENT PLAYER (style 'competent').

   The harness's scripted passive / turtle / aggressive players measure what the
   RIVAL does; none of them plays well enough to win on Hard, so none can answer
   "how often does somebody who knows the game beat it?". This one plays the way
   a practised player does: hands kept near the hall until spears can cover
   them, a barracks and a range early for their gift soldiers, bows on a tower,
   every soldier on Defend at home and sent as one body at whatever comes near,
   the hurt mended at the hall, the horn when a host is too strong, yards and
   ranks raised with the hall, then one massed march with engines on a hall it
   has SEEN — brought home when it is losing and sent again when it is whole.

   It gives real orders through the game's own doors (Bld.place / train /
   upgrade, Units.assign* / formationMove / setDefend / rankUp, Lookout.order,
   UI.healUnit), pays for everything, and reads only what a player could see:
   the explored map, S.map.seenB, units on ground in sight. The one liberty: it
   sizes the rival's army off the truth once its hall has been seen (a standing
   scout's report). Injected after tools/ai-harness-page.js.

   `road: 'wonder'` (tools/winrate.mjs --bot wonder) is the same player on
   Calm's peaceful road: one yard for its gift soldier, the hall's storeys, a
   small guard, then everything saved for the Wonder, laid the day it can be
   paid for and raised by `crew` hands. It never scouts, marches or breaks the
   truce. It measures Calm's PACE, never who wins. */
(function () {
  'use strict';
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const N8 = N4.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  const I = (x, y) => y * CFG.W + x;
  const hyp = Math.hypot;

  AIH.makeCompetent = function (o) {
    o = Object.assign({ wantV: [13, 21, 25], home: 3, march: 16, engines: 4, edge: 1.35, bail: 0.45, towers: 4, l3first: true, gatherR: 11, cards: null, levy: true, explore: 0, road: 'war', crew: 5 }, o || {});
    const peaceful = o.road === 'wonder';
    const rep = { style: 'competent', opts: o, ev: {}, tl: [], errs: {}, trained: {}, placed: {}, ups: 0, heals: 0, ranks: 0, waves: 0, bails: 0, horns: 0, deaths: {}, cards: [] };
    const ev = (k, v) => { if (rep.ev[k] == null) rep.ev[k] = v == null ? S.day : v; };
    const act = (n, f) => { try { return f(); } catch (e) { const k = n + ': ' + String(e && e.message || e).slice(0, 90); rep.errs[k] = (rep.errs[k] || 0) + 1; return null; } };
    const tc = () => Bld.tcOf('P');
    const mine = () => S.buildings.filter(b => b.owner === 'P');
    const ofKey = k => S.buildings.filter(b => b.owner === 'P' && b.key === k);
    const done = k => ofKey(k).filter(b => !(b.construction > 0));
    const vills = () => S.units.filter(u => u.owner === 'P' && Units.isVillager(u));
    const siegeKind = k => k === 'catapult' || k === 'ballista' || k === 'trebuchet';
    const bowKind = k => k === 'archer' || k === 'longbow' || k === 'marksman';
    const army = () => S.units.filter(u => u.owner === 'P' && Units.isMilitary(u) && !Units.isNaval(u) && !Units.isSapper(u));
    const up = u => !!(u.perch || u.climb || (u.task && u.task.type === 'mantower'));
    const seen = (x, y) => !!S.map.explored[I(x, y)];
    const vis = u => G.visibleAt(u.x | 0, u.y | 0);
    const res = r => S.res[r] || 0;
    const cost = k => Bld.effCost ? Bld.effCost('P', k) : CFG.BUILDINGS[k].levels[0].cost;
    // the hall's next storey at the price THIS player pays (Bld.upgradeCost; a build before it asks the table)
    const hallCost = t => (Bld.upgradeCost ? Bld.upgradeCost(t) : CFG.BUILDINGS.tc.levels[t.level].cost) || {};
    const wonder = () => S.buildings.find(b => b.owner === 'P' && b.key === 'wonder');
    const savingUp = () => peaceful && tc().level >= 3 && !wonder();
    const afford = (c, keep) => { for (const r in c) if (res(r) - ((keep && keep[r]) || 0) < c[r]) return false; return true; };
    const queued = kind => mine().reduce((n, b) => n + (b.queue || []).filter(q => !kind || q.unit === kind).length, 0);
    const queuedMil = () => mine().reduce((n, b) => n + (b.queue || []).filter(q => q.unit !== 'villager' && q.unit !== 'sapper').length, 0);
    // what a body of men is worth: the square law, a man's health over his armour times his blow
    const worth = u => { const d = CFG.UNITS[u.kind] || {}; const hp = Math.max(0, u.hp) * (1 + (u.def || d.def || 0) * 0.12); const blow = (u.atk || d.atk || 1) / (d.cdMult || 1) * (d.rng ? 1.25 : 1); return Math.sqrt(hp * blow); };
    const strength = l => l.reduce((n, u) => n + (siegeKind(u.kind) ? 0.4 : 1) * worth(u), 0);

    /* ---- ground ---- */
    let danger = null, dDay = -1;
    function dangerAt(x, y) {
      if (dDay !== S.day) {
        dDay = S.day; danger = new Uint8Array(CFG.W * CFG.H);
        const mark = (cx, cy, r) => { for (let yy = Math.max(0, (cy - r) | 0); yy <= Math.min(CFG.H - 1, cy + r); yy++) for (let xx = Math.max(0, (cx - r) | 0); xx <= Math.min(CFG.W - 1, cx + r); xx++) if (hyp(xx - cx, yy - cy) <= r) danger[I(xx, yy)] = 1; };
        for (const b of S.buildings) if (b.owner === 'R' && seen(b.x, b.y)) mark(b.x, b.y, 9);
        for (const u of S.units) if ((u.owner === 'R' || u.owner === 'A' || (u.owner === 'W' && (CFG.UNITS[u.kind] || {}).atk > 3 && u.kind !== 'boar')) && !Units.isVillager(u) && vis(u)) mark(u.x, u.y, 4);
        for (const d of fallen) if (S.day - d.day < 12) mark(d.x, d.y, 2);
      }
      return !!danger[I(x, y)];
    }
    const fallen = [];
    function flood(seeds, pass) {
      const W = CFG.W, H = CFG.H, s = new Uint8Array(W * H), q = [];
      for (const i of seeds) if (!s[i]) { s[i] = 1; q.push(i); }
      for (let h = 0; h < q.length; h++) { const i = q[h], cx = i % W, cy = (i / W) | 0; for (const [dx, dy] of N4) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const n = I(x, y); if (s[n] || !pass(x, y)) continue; s[n] = 1; q.push(n); } }
      q.s = s; return q;
    }
    function siteNear(key, r0, r1, cx, cy, safe) {
      const t = tc(); if (!t) return null; const sz = Bld.size(key); cx = cx == null ? t.x : cx; cy = cy == null ? t.y : cy;
      for (let r = r0; r <= r1; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy; if (!MapGen.onBoard(x, y) || (safe && dangerAt(x, y))) continue;
        let clear = true;
        for (let yy = y - 1; yy <= y + sz && clear; yy++) for (let xx = x - 1; xx <= x + sz; xx++) if (MapGen.inB(xx, yy) && Bld.at(xx, yy)) { clear = false; break; }
        if (clear && Bld.canPlace('P', key, x, y).ok) return { x, y };
      }
      return null;
    }
    function build(key, at) {
      if (!at || !Bld.canPlace('P', key, at.x, at.y).ok) return null;
      const b = Bld.place('P', key, at.x, at.y, {}); if (b) { rep.placed[key] = (rep.placed[key] || 0) + 1; ev('first_' + key); } return b;
    }
    function stationSpot(key) {
      const t = tc(); let best = null, bd = 1e9; const R0 = o.gatherR + 3;
      for (let y = Math.max(1, t.y - R0); y <= Math.min(CFG.H - 2, t.y + R0); y++) for (let x = Math.max(1, t.x - R0); x <= Math.min(CFG.W - 2, t.x + R0); x++) {
        const d = hyp(x - t.x, y - t.y); if (d >= bd || !seen(x, y) || dangerAt(x, y)) continue;
        if (Bld.canPlace('P', key, x, y).ok) { bd = d; best = { x, y }; }
      }
      return best;
    }

    /* ---- hands ---- */
    const gathering = u => u.id !== expId && u.task && (u.task.type === 'gather' || u.task.type === 'shorefish');
    const resOf = u => u.task.type === 'shorefish' ? 'food' : (u.task.res || (CFG.GATHER[S.map.terrain[I(u.task.x, u.task.y)]] || {}).res || 'food');
    function goalCost() {
      const t = tc(), c = { food: 0, wood: 0, stone: 0 };
      const add = x => { for (const r in x) c[r] = (c[r] || 0) + x[r]; };
      if (!ofKey('barracks').length) add(cost('barracks'));
      else if (!peaceful && !ofKey('range').length) add(cost('range'));
      else if (t.level < 3) add(hallCost(t));
      else if (savingUp()) add(cost('wonder'));
      else { add({ wood: 400, stone: 250 }); }
      c.wood += 60;
      if (t.level === 1 && S.day >= 10) { const h = hallCost(t); c.stone = Math.max(c.stone || 0, h.stone + 10); if (S.day >= 18) c.wood = Math.max(c.wood, h.wood + 20); }
      return c;
    }
    function shares() {
      const vs = vills().length, a = army().length, g = goalCost();
      const farm = done('farm').reduce((n, b) => n + (Bld.workersAssigned(b) ? CFG.BUILDINGS.farm.levels[b.level - 1].out.food : 0), 0);
      const eat = vs + a * 1.5;
      const need = { food: Math.max(0, 10 * (eat - farm)) + 50 * Math.max(0, Math.min(3, maxV() - vs)) + (ofKey('barracks').length ? 45 * 2 : 0) + (savingUp() ? cost('wonder').food : 0) - res('food'),
        wood: g.wood + (ofKey('barracks').length ? 120 : 0) - res('wood'), stone: g.stone - res('stone') };
      const H = { food: 9, wood: 7.2, stone: 5.4 }, sh = {}; let tot = 0;
      for (const r in H) { sh[r] = Math.max(r === 'food' ? (res('food') > 200 ? 0 : 20) : 8, need[r]) / H[r]; tot += sh[r]; }
      if (res('food') < 40) sh.food *= 2.5;
      tot = sh.food + sh.wood + sh.stone; for (const r in sh) sh[r] /= tot;
      return sh;
    }
    function tiles() {
      const t = tc(), R0 = o.gatherR + (S.day > 20 ? 3 : 0) + (army().length >= 8 ? 2 : 0), out = { food: [], wood: [], stone: [] }, shoals = [];
      for (let y = Math.max(1, t.y - R0); y <= Math.min(CFG.H - 2, t.y + R0); y++) for (let x = Math.max(1, t.x - R0); x <= Math.min(CFG.W - 2, t.x + R0); x++) {
        if (!seen(x, y) || Bld.at(x, y) || (dangerAt(x, y) && hyp(x - t.x, y - t.y) > 7)) continue;
        const g = CFG.GATHER[S.map.terrain[I(x, y)]];
        if (g) out[g.res].push({ x, y, d: hyp(x - t.x, y - t.y) });
        else if (S.map.terrain[I(x, y)] === T.WATER && S.map.resAmount[I(x, y)] > 0 && MapGen.shoal(x, y)) shoals.push({ x, y, d: hyp(x - t.x, y - t.y) });
      }
      for (const r in out) out[r].sort((a, b) => a.d - b.d); shoals.sort((a, b) => a.d - b.d);
      return { out, shoals };
    }
    function send(u, r, tl, claimed) {
      const near = l => l.map(c => ({ c, k: c.d * 0.7 + hyp(c.x - u.x, c.y - u.y) * 0.5 })).sort((a, b) => a.k - b.k).slice(0, 14).map(q => q.c);
      for (const c of near(tl.out[r])) { const i = I(c.x, c.y); if ((claimed.get(i) || 0) >= 2) continue; if (Units.assignGather(u, c.x, c.y)) { claimed.set(i, (claimed.get(i) || 0) + 1); return true; } }
      if (r === 'food') for (const c of near(tl.shoals)) { const i = I(c.x, c.y); if (claimed.get(i)) continue; if (Units.assignShoreFish(u, c.x, c.y)) { claimed.set(i, 1); return true; } }
      return false;
    }
    let horn = false;
    function hands(re) {
      if (horn || S.levy) return;
      const vs = vills(), sh = shares(), gath = vs.filter(gathering), idle = vs.filter(u => !u.task && !u.tUnit && u.id !== expId);
      const have = { food: 0, wood: 0, stone: 0 }; for (const u of gath) have[resOf(u)]++;
      if (!idle.length && !re) return;
      const claimed = new Map(); for (const u of gath) { const i = I(u.task.x, u.task.y); claimed.set(i, (claimed.get(i) || 0) + 1); }
      const tl = tiles(), pool = gath.length + idle.length, def = r => sh[r] * pool - have[r];
      if (re) for (let k = 0; k < 2; k++) {
        const ord = ['food', 'wood', 'stone'].sort((a, b) => def(b) - def(a));
        if (def(ord[0]) < 1.5 || def(ord[2]) > -1.5) break;
        const m = gath.find(u => u.task && gathering(u) && resOf(u) === ord[2]); if (!m) break;
        m.task = null; m.path = null; have[ord[2]]--; if (send(m, ord[0], tl, claimed)) have[ord[0]]++;
      }
      for (const u of idle) { for (const r of ['food', 'wood', 'stone'].sort((a, b) => def(b) - def(a))) if (send(u, r, tl, claimed)) { have[r]++; break; } }
    }
    const OUT = { farm: 'food', lodge: 'food', lumber: 'wood', quarry: 'stone', mine: 'gold' };
    const glut = k => { const r = OUT[k]; if (!r || r === 'gold') return false; if (savingUp()) return res(r) > cost('wonder')[r] * 1.1 && r !== 'food'; const low = Math.min(res('food'), res('wood')); return r === 'stone' ? res('stone') > 700 : res(r) > 700 && res(r) > low * 3; };
    function staff() {
      if (horn || S.levy) return;
      for (const v of vills()) if (v.task && v.task.type === 'work') { const b = S.buildings.find(q => q.id === v.task.id); if (b && glut(b.key)) { v.task = null; v.path = null; } }
      const rank = b => b.key === 'farm' ? 0 : b.key === 'lodge' ? 1 : b.key === 'mine' ? 2 : b.key === 'lumber' ? 3 : 4;
      for (const b of mine().filter(b => Bld.def(b.key).needsWorker && !(b.construction > 0) && !(b.upgrading > 0)).sort((p, q) => rank(p) - rank(q) || q.level - p.level)) {
        if (dangerAt(b.x, b.y) || glut(b.key)) continue;
        while (Bld.workersAssigned(b) < Bld.maxWorkers(b)) {
          const free = vills().filter(u => !u.task || gathering(u)); if (free.length <= 2) return;
          if (b.key === 'quarry' && b.level < 2 && res('stone') > 250 && !savingUp()) break;
          const v = free.sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y))[0];
          v.task = { type: 'work', id: b.id }; v.tUnit = 0; v.tBld = 0; if (!Units.setPath(v, b.x, b.y)) { v.task = null; break; }
        }
      }
    }
    function builders() {
      if (horn || S.levy) return;
      const on = new Map(); for (const u of vills()) if (u.task && u.task.type === 'build') on.set(u.task.id, (on.get(u.task.id) || 0) + 1);
      const hurt = b => b.hp < b.maxhp * 0.75 && !(b.construction > 0);
      for (const b of mine().sort((p, q) => (q.key === 'tc') - (p.key === 'tc'))) {
        if (!(b.construction > 0 || b.upgrading > 0 || hurt(b))) continue;
        if (Bld.def(b.key).needsWorker && b.upgrading > 0) continue;
        if (dangerAt(b.x, b.y) && b.key !== 'tc' && b.key !== 'wonder') continue;
        const want = b.key === 'wonder' ? o.crew : b.key === 'tc' ? 3 : (b.key === 'barracks' || b.key === 'range' || b.key === 'tower') ? 2 : 1; let n = on.get(b.id) || 0;
        while (n < want) { const v = vills().filter(u => !u.task || gathering(u) || (b.key === 'tc' && n < 2 && u.task.type === 'work')).sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y))[0]; if (!v || !Units.assignBuild(v, b)) break; n++; }
      }
    }

    /* ---- growth ---- */
    const maxV = () => o.wantV[tc().level - 1];
    const maxA = () => { const t = tc(); if (peaceful) return t.level < 2 ? 3 : 6; return t.level < 2 ? 7 : t.level < 3 ? 19 : 36; };
    const keepFor = () => { // what is kept back for the next yard, tower or storey
      const t = tc(); if (!ofKey('barracks').length) return cost('barracks'); if (!peaceful && !ofKey('range').length) return cost('range'); return null; };
    function grow() {
      const t = tc(), a = army(), vs = vills().length, keep = keepFor();
      // roofs
      const pend = ofKey('house').filter(b => b.construction > 0).length;
      const room = Bld.popCap('P') + pend * 4 - Units.popUsed('P') - queued();
      const ceil = CFG.TC_POP_CAP[t.level - 1], grown = Bld.popCap('P') + pend * 4;
      if (room <= 2 + (vs > 8 ? 2 : 0) && pend < 1 && grown < ceil && afford(cost('house'))) build('house', siteNear('house', 2, 8));
      // hands without a pause
      if (vs + queued('villager') < maxV() && (t.queue || []).length < 2 && res('food') >= 55 && Bld.canTrain(t, 'villager').ok && !(S.day > 14 && vs >= 8 && a.length < 3)) Bld.train(t, 'villager');
      if (!ofKey('barracks').length) { if (vs >= 4 && afford(cost('barracks'))) build('barracks', siteNear('barracks', 3, 7)); }
      else if (!ofKey('range').length && !(peaceful && t.level < 2)) { if (afford(cost('range'))) build('range', siteNear('range', 3, 8)); }
      // towers for the bows we have, on the side trouble comes from
      const bows = a.filter(u => bowKind(u.kind)).length, tw = ofKey('tower');
      if (done('range').length && tw.length < Math.min(o.towers, 1 + Math.floor(S.day / 25)) && bows >= tw.length * 2 && afford(cost('tower'), t.level < 3 && tw.length >= 1 ? { stone: Math.min(hallCost(t).stone, 400) } : null)) {
        const mx = CFG.W / 2 - t.x, my = CFG.H / 2 - t.y, m = hyp(mx, my) || 1, sx = Math.round(mx / m * 4), sy = Math.round(my / m * 4);
        const spots = [[sx, sy], [-sy, sx], [sy, -sx], [-sx, -sy]][tw.length % 4];
        build('tower', siteNear('tower', 0, 3, t.x + spots[0], t.y + spots[1]));
      }
      // stations: farms first, they are the army
      const eatNow = vills().length + a.length * 1.5 + 14, farmNow = ofKey('farm').reduce((n, b) => n + CFG.BUILDINGS.farm.levels[b.level - 1].out.food, 0);
      const capF = res('food') > 400 || farmNow > eatNow * 1.15 + 45 ? ofKey('farm').length : S.day < 20 ? 2 : 6, L = { farm: capF, lumber: S.day < 12 ? 1 : S.day < 60 ? 3 : 4, quarry: S.day < 25 ? 1 : 2, lodge: 0 };
      for (const k of ['farm', 'lumber', 'quarry']) if (ofKey(k).length < L[k] && afford(cost(k), k === 'farm' ? null : keep)) if (build(k, stationSpot(k))) break;
      // the hall, and three buildings to stand it on
      if (t.level < 3 && !(t.upgrading > 0) && Bld.canUpgrade(t).ok && (S.day < 20 || a.length >= 3)) { if (Bld.upgrade(t)) { rep.ups++; ev('L' + (t.level + 1) + 'start'); } }
      if (t.level < 3 && !(t.upgrading > 0) && Bld.tcSupport(t) < Bld.TC_SUPPORT) {
        if (t.level === 1) { const c2 = hallCost(t); if (!pend && res('wood') > c2.wood * 0.7 && res('stone') > c2.stone * 0.7) build('house', siteNear('house', 2, 8)); }
        else upgradeOne(b => b.level < t.level, null);
      }
      // the yards rise with the hall, then the farms
      const saving = t.level < 3 && o.l3first ? hallCost(t) : null;
      if (t.level >= 2) {
        const bk = done('barracks')[0], rg = done('range')[0];
        const sw = done('siege')[0]; for (const y of [bk, rg, sw && a.length > 14 ? sw : null]) if (y && y.level < t.level && !(y.upgrading > 0) && Bld.canUpgrade(y).ok) { if (Bld.upgrade(y)) { rep.ups++; ev(y.key + (y.level + 1)); } }
        if (t.level >= 3 && !peaceful && !ofKey('siege').length && afford(cost('siege'))) build('siege', siteNear('siege', 3, 9));
        upgradeOne(b => (b.key === 'farm' && res('food') < 400) || b.key === 'lumber' || b.key === 'quarry' || (b.key === 'tower' && S.day > 45), saving && !(res('food') < 100) ? saving : null, 1);
      }
      if (t.level >= 3 && !ofKey('trade').length && afford(cost('trade'), { wood: 150 })) build('trade', siteNear('trade', 3, 9));
      const tp = done('trade')[0];
      if (tp && !tp.caravan) { const g = ['food', 'wood', 'stone', 'gold'].map(r => [r, res(r) / ({ food: 1, wood: 1, stone: 0.8, gold: 0.4 })[r]]).sort((p, q) => p[1] - q[1]); if (g[3][1] > 900 && g[0][1] < 250) { Bld.startTrade(tp, g[0][0], g[3][0]); rep.trades = (rep.trades || 0) + 1; } }
      if (t.level >= 3 && S.day % 2 && !peaceful) upgradeOne(b => b.key === 'house' || b.key === 'mine', { wood: 200, stone: 100, gold: 60 });
    }
    const upc = b => Bld.def(b.key).levels[b.level].cost;
    function upgradeOne(pred, keep) {
      const l = mine().filter(b => b.key !== 'tc' && b.key !== 'wall' && b.key !== 'gate' && !(b.construction > 0) && !(b.upgrading > 0) && pred(b) && Bld.canUpgrade(b).ok && afford(upc(b), keep))
        .sort((a, b) => (a.key === 'farm' ? 0 : 1) - (b.key === 'farm' ? 0 : 1) || (upc(a).wood || 0) - (upc(b).wood || 0));
      if (l[0] && Bld.upgrade(l[0])) rep.ups++;
    }
    // the peaceful road's end: the ground broken the day the price is in the stores
    function monument() {
      if (!peaceful || wonder() || !G.wonderInPlay() || !afford(cost('wonder'))) return;
      if (build('wonder', siteNear('wonder', 3, 13, undefined, undefined, true) || siteNear('wonder', 3, 13))) rep.wonderLaid = S.day;
    }
    function mines() {
      if (vills().length < 8 || army().length < (peaceful ? 2 : 4) || ofKey('mine').length + vills().filter(u => u.task && u.task.type === 'claim').length >= 2) return;
      const t = tc(); let best = null, bd = 16;
      for (let y = 1; y < CFG.H - 1; y++) for (let x = 1; x < CFG.W - 1; x++) if (S.map.terrain[I(x, y)] === T.GOLDORE && seen(x, y) && !Bld.at(x, y) && !dangerAt(x, y)) { const d = hyp(x - t.x, y - t.y); if (d < bd) { bd = d; best = { x, y }; } }
      if (!best) return; const v = vills().filter(u => !u.task || gathering(u)).sort((p, q) => hyp(p.x - best.x, p.y - best.y) - hyp(q.x - best.x, q.y - best.y))[0];
      if (v && Units.assignMine(v, best.x, best.y)) ev('mine');
    }

    /* ---- the drill ---- */
    function drill() {
      const a = army(), t = tc(), n = a.length + queuedMil();
      const wantA = Math.min(maxA(), S.day < 10 ? 2 : S.day < 16 ? 4 : S.day < 22 ? 6 : 99);
      const sg = done('siege')[0];
      if (sg && !(sg.upgrading > 0) && !(sg.queue || []).length && a.filter(u => siegeKind(u.kind)).length + queued('catapult') + queued('trebuchet') < o.engines) {
        const k = Bld.canTrain(sg, 'trebuchet').ok ? 'trebuchet' : sg.level >= 3 && res('gold') > 60 ? null : 'catapult';
        if (k && Bld.canTrain(sg, k).ok && Bld.train(sg, k)) rep.trained[k] = (rep.trained[k] || 0) + 1;
      }
      if (n >= wantA) return;
      const hallNext = t.level < 3 && n >= (t.level < 2 ? 4 : 12);   // enough spears: the storey first
      const keep = hallNext ? { wood: Math.min(hallCost(t).wood * 0.8, res('wood') > hallCost(t).wood ? 1e9 : hallCost(t).wood * 0.8) } : null;
      const best = b => { let p = null; const tr = Bld.def(b.key).train || {}; for (const k in tr) if (k !== 'siegetower' && (b.level >= (tr[k].reqLevel || 1)) && afford(tr[k].cost, keep) && Bld.canTrain(b, k).ok) p = k; return p; };
      const bows = a.filter(u => bowKind(u.kind)).length + queued('archer') + queued('longbow') + queued('marksman');
      const eng = a.filter(u => siegeKind(u.kind)).length + queued('catapult') + queued('ballista') + queued('trebuchet');
      for (const y of [done('siege')[0], done('range')[0], done('barracks')[0], done('barracks')[1]]) {
        if (!y || y.upgrading > 0 || (y.queue || []).length >= (res('food') > 500 && res('wood') > 400 ? 3 : 2)) continue;
        if (y.key === 'siege') { if (eng >= o.engines || !afford({ wood: 180, stone: 50 })) continue; if (Bld.canTrain(y, 'catapult').ok && Bld.train(y, 'catapult')) rep.trained.catapult = (rep.trained.catapult || 0) + 1; continue; }
        if (res('food') < 70) continue;
        if (y.key === 'range' && bows > (n - eng) * 0.45 + 1) continue;
        if (y.key === 'barracks' && bows < (n - eng) * 0.3 && done('range').length && n > 4) continue;
        const k = best(y); if (k && Bld.train(y, k)) rep.trained[k] = (rep.trained[k] || 0) + 1;
      }
      if (t.level >= 3 && !peaceful && ofKey('barracks').length < 2 && S.day > 70 && afford(cost('barracks'), { wood: 150 })) build('barracks', siteNear('barracks', 3, 9));
    }
    function ranks() { if (typeof Units.rankCheck !== 'function') return; for (const u of army()) { if (up(u) && u.climb) continue; const c = Units.rankCheck(u); if (c && c.ok && res('food') > 150 && res('gold') > 20) { if (Units.rankUp(u)) rep.ranks++; if (res('food') < 150) break; } } }
    function heal() {
      const l = army().filter(u => u.hp < u.maxhp * 0.6 && CFG.HEAL_FOOD[u.kind] && Bld.inHealZone(u) && !UI.healThrottled(u)).sort((a, b) => worth(b) - worth(a));
      for (const u of l) { if (res('food') < CFG.HEAL_FOOD[u.kind] + 20) break; UI.healUnit(u); rep.heals++; }
    }
    function man() {
      for (const b of done('tower')) { if (!Lookout.isPost(b, 'P')) continue; let r = Lookout.room(b);
        while (r-- > 0) { const c = army().filter(u => Lookout.canMan(u) && !up(u) && !(wave && wave.ids.has(u.id))).sort((p, q) => (p.kind === 'archer' ? 0 : 1) - (q.kind === 'archer' ? 0 : 1) || hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y))[0]; if (!c || !Lookout.order(c, b)) break; } }
    }

    /* ---- the home fight ---- */
    let wave = null;
    const foeOf = f => f.owner === 'R' || (f.owner === 'A' && !S.peace) || (f.owner === 'W' && (CFG.UNITS[f.kind] || {}).atk > 0);
    let quiet = 0, lastHs = 0;
    const near1 = (l, u) => { let b = null, bd = 1e9; for (const f of l) { const d = hyp(f.x - u.x, f.y - u.y); if (d < bd) { bd = d; b = f; } } return b; };
    const send1 = (u, f) => { u.defend = false; u.task = { type: 'attack', on: f.id }; u.tUnit = f.id; u.tBld = 0; u.anchor = { x: f.x, y: f.y }; };
    function guard() {
      const t = tc(); if (!t) return; const T0 = { x: t.x + 1, y: t.y + 1 };
      const vs = vills(), a = army().filter(u => !up(u) && !(wave && wave.ids.has(u.id)) && u.id !== scoutId && u.id !== expId);
      const bows = army().filter(u => u.perch).length;
      const foes = S.units.filter(f => foeOf(f) && !Units.isNaval(f) && !Units.isVillager(f) && vis(f));
      // who has come for the town: a host at the hall, or a beast or a band among the hands
      const atHall = foes.filter(f => hyp(f.x - T0.x, f.y - T0.y) < 10);
      const amongUs = foes.filter(f => atHall.includes(f) || vs.some(v => hyp(v.x - f.x, v.y - f.y) < 4.5 && hyp(v.x - T0.x, v.y - T0.y) < 15));
      const hostile = amongUs.filter(f => f.owner !== 'W');
      const fs = strength(amongUs), hs = lastHs = strength(hostile), fit = a.filter(u => u.hp > u.maxhp * 0.25), ms = strength(fit) + bows * 18;
      const levy = vs.filter(v => v.hp > 18 && hyp(v.x - T0.x, v.y - T0.y) < 13), ls = levy.length * 13;
      const home = S.levy ? hostile.filter(f => hyp(f.x - T0.x, f.y - T0.y) < 9.5) : hostile;
      if (home.length) quiet = 0; else quiet++;
      if (S.levy) {
        if (quiet > 1) { Units.standDownLevy(); Units.backToWork('P'); }
        else if (ms + ls < hs * 0.55 && !horn) { Units.standDownLevy(); Units.soundHorn('P'); horn = true; rep.horns++; }
      } else if (horn) { if (quiet > 2) { horn = false; Units.backToWork('P'); } }
      else if (hs > 40 && ms < hs * 1.15) {
        const close = hostile.some(f => hyp(f.x - T0.x, f.y - T0.y) < 8 || vs.some(v => hyp(v.x - f.x, v.y - f.y) < 4.5));
        if (o.levy && ms + ls > hs * 0.8) { if (close) { Units.raiseLevy(); rep.levies = (rep.levies || 0) + 1; } }
        else if (close) { Units.soundHorn('P'); horn = true; rep.horns++; }
      }
      const all = ms + (S.levy ? ls : 0), fightAt = hostile.length ? hostile : amongUs;
      if (S.levy) for (const v of levy) { const f = near1(hostile, v); if (!f) continue; if (hyp(f.x - T0.x, f.y - T0.y) < 10) { if (v.tUnit !== f.id && !(v.tUnit && Units.get(v.tUnit))) { v.task = { type: 'attack', on: f.id }; v.tUnit = f.id; v.anchor = { x: f.x, y: f.y }; } } }
      // the hands step out of a beast's way, and go back to work when it is gone
      else if (!horn) for (const v of vs) { const f = near1(foes, v); if (f && hyp(f.x - v.x, f.y - v.y) < (f.kind === 'brute' ? 3 : 2.2) && (!v.task || v.task.type !== 'move') && !(all > fs * 1.6)) { const dx = v.x - f.x, dy = v.y - f.y, d = hyp(dx, dy) || 1; const hx = T0.x - v.x, hy = T0.y - v.y, hd = hyp(hx, hy) || 1; Units.moveTo(v, Math.round(v.x + dx / d * 3 + hx / hd * 3), Math.round(v.y + dy / d * 3 + hy / hd * 3)); } }
      const stand = all > fs * 0.7;
      for (const u of a) {
        const live = u.tUnit && Units.get(u.tUnit), homeD = hyp(u.x - T0.x, u.y - T0.y);
        if (u.hp < u.maxhp * 0.35 && fs > 0 && !Bld.inHealZone(u)) { u.tUnit = 0; u.task = null; Units.moveTo(u, t.x + 1, t.y + 2); continue; }
        if (live && (homeD < 14 || !stand)) { if (stand || homeD < 7) continue; }
        const mark = stand && fightAt.length ? near1(fightAt, u) : null;
        if (mark && !siegeKind(u.kind)) { send1(u, mark); continue; }
        if (!u.defend && Units.canDefend(u) && !(u.path && (u.pathI || 0) < u.path.length)) { if (homeD > 6) { u.tUnit = 0; Units.moveTo(u, t.x + 1, t.y + 2); } else Units.setDefend(u, true); }
      }
    }

    let expId = 0, expN = 0;
    function explore() {
      if (!o.explore) return;
      const t = tc(), tl = tiles().out, short = ['wood', 'stone', 'food'].some(r => tl[r].length < 4);
      const lim = short ? 40 : S.day < 45 ? 10 : 0; let u = expId && Units.get(expId);
      if (expN >= lim) { if (u) { expId = 0; Units.moveTo(u, t.x + 1, t.y + 2); } return; }
      if (!u) { const a = army().filter(q => !up(q) && !siegeKind(q.kind) && q.id !== scoutId); u = a.sort((p, q) => q.hp - p.hp)[0]; if (!u && short && S.day >= 3 && vills().length > 3) u = vills().find(v => gathering(v) || !v.task); if (!u) return; expId = u.id; u.defend = false; u.task = null; u.path = null; }
      if (u.hp < u.maxhp * 0.5) { Units.moveTo(u, t.x + 1, t.y + 2); if (Bld.inHealZone(u) && res('food') > 40 && CFG.HEAL_FOOD[u.kind] && !UI.healThrottled(u)) UI.healUnit(u); return; }
      if (u.path && (u.pathI || 0) < u.path.length && u.task && u.task.type === 'move') { const p = (u.x | 0) + ',' + (u.y | 0); if (u._ep !== p) { u._ep = p; return; } }
      const f = flood([I(u.x | 0, u.y | 0)], (x, y) => seen(x, y) && Path.passable(x, y, 'P')); let b = null, bs = 1e9;
      for (const i of f) { const x = i % CFG.W, y = (i / CFG.W) | 0; let n = 0; for (const [dx, dy] of N8) if (MapGen.onBoard(x + dx, y + dy) && !seen(x + dx, y + dy)) n++; if (!n) continue; const sc = hyp(x - t.x, y - t.y) * 1.2 + hyp(x - u.x, y - u.y) * 0.6 - n * 0.4 + (dangerAt(x, y) ? 30 : 0); if (sc < bs) { bs = sc; b = { x, y }; } }
      if (b && Units.moveTo(u, b.x, b.y) !== false) expN++; else expN += 3;
    }

    /* ---- the war ---- */
    let scoutId = 0;
    const knownHall = () => { for (const k in S.map.seenB) { const s = S.map.seenB[k]; if (s && s.owner === 'A' && s.key === 'tc') return true; } return false; };
    function scout() {
      if (knownHall()) { ev('hallSeen'); if (scoutId) { const s = Units.get(scoutId); scoutId = 0; const t = tc(); if (s && t) { s.tUnit = 0; Units.moveTo(s, t.x + 1, t.y + 2); } } return; }
      if (army().length < 5) return;
      let s = scoutId && Units.get(scoutId);
      if (!s) { s = army().filter(u => !up(u) && !siegeKind(u.kind)).sort((p, q) => (q.speed || 0) - (p.speed || 0) || q.hp - p.hp)[0]; if (!s) return; scoutId = s.id; s.defend = false; }
      const pos = Math.round(s.x) + ',' + Math.round(s.y); if (s._sp === pos) { s._sn = (s._sn || 0) + 1; if (s._sn > 3) { s._sn = 0; s.path = null; s.task = null; } } else { s._sp = pos; s._sn = 0; }
      if (s.path && (s.pathI || 0) < s.path.length && s.task && s.task.type === 'move') return;
      const t = tc(), gx = CFG.W - 1 - t.x, gy = CFG.H - 1 - t.y, leg = rep.legs = (rep.legs || 0) + 1;
      const f = flood([I(s.x | 0, s.y | 0)], (x, y) => seen(x, y) && Path.passable(x, y, 'P')); let b = null, bs = 1e9;
      const tx = leg % 4 === 3 ? (leg * 37) % CFG.W : gx, ty = leg % 4 === 3 ? (leg * 53) % CFG.H : gy;
      for (const i of f) { const x = i % CFG.W, y = (i / CFG.W) | 0; if (!N4.some(([dx, dy]) => MapGen.onBoard(x + dx, y + dy) && !seen(x + dx, y + dy))) continue; const sc = hyp(x - tx, y - ty) + (dangerAt(x, y) ? 14 : 0); if (sc < bs) { bs = sc; b = { x, y }; } }
      if (b) Units.moveTo(s, b.x, b.y);
    }
    const rivalHall = () => S.buildings.find(b => b.owner === 'A' && b.key === 'tc');
    function rivalHost() { return S.units.filter(u => u.owner === 'A' && Units.isMilitary(u) && !Units.isNaval(u)); }
    function war() {
      const t = tc(), rh = rivalHall(); if (!t || !rh || !(knownHall() || S.day > 55)) return;
      const a = army().filter(u => !up(u)), foe = rivalHost();
      const guns = S.buildings.filter(b => b.owner === 'A' && b.key === 'tower' && !(b.construction > 0)).length;
      const fs = strength(foe) + guns * 14;
      if (!wave) {
        const field = a.filter(u => u.hp > u.maxhp * 0.6 && u.id !== scoutId); field.sort((p, q) => worth(q) - worth(p));
        const go = field.slice(0, Math.max(0, field.length - o.home)).concat(field.slice(-o.home).filter(u => siegeKind(u.kind)));
        const eng = go.filter(u => siegeKind(u.kind)).length;
        if (go.length < o.march && !(go.length >= 8 && strength(go) > fs * 2)) return;
        if (strength(go) < fs * o.edge) return;
        if (t.level >= 3 && guns > 3 && eng < Math.min(3, o.engines) && res('wood') + res('stone') > 0 && S.day < 230) return;
        if (t.level >= 3 && o.engines && eng < 1 && guns && strength(go) < fs * 2.2) return;
        const cx = go.reduce((n, u) => n + u.x, 0) / go.length;
        // is there a road for feet?
        const fl = flood([I(go[0].x | 0, go[0].y | 0)], (x, y) => { const b = Bld.at(x, y); return Path.passable(x, y, 'P') || !!(b && b.owner === 'A'); });
        if (!fl.s[I(rh.x, rh.y)]) { rep.noRoad = (rep.noRoad || 0) + 1; return; }
        const dx = t.x - rh.x, dy = t.y - rh.y, dd = hyp(dx, dy) || 1;
        let st = { x: Math.round(rh.x + dx / dd * 11), y: Math.round(rh.y + dy / dd * 11) };
        st = MapGen.findNear(st.x, st.y, 7, (x, y) => Path.passable(x, y, 'P') && fl.s[I(x, y)]) || st;
        wave = { ids: new Set(go.map(u => u.id)), day: S.day, st, staged: false, n0: strength(go) }; rep.waves++; ev('march'); rep.lastMarch = S.day;
        for (const u of go) { u.defend = false; u.strat = null; }
        Units.formationMove(go, st.x, st.y); return;
      }
      const w = a.filter(u => wave.ids.has(u.id)), ws = strength(w);
      const cx = w.reduce((n, u) => n + u.x, 0) / (w.length || 1), cy = w.reduce((n, u) => n + u.y, 0) / (w.length || 1);
      const nearFoe = S.units.filter(f => foeOf(f) && !Units.isNaval(f) && !Units.isPassive(f) && Units.isMilitary(f) && hyp(f.x - cx, f.y - cy) < 10);
      if (!w.length || (ws < wave.n0 * o.bail && ws < strength(nearFoe) * 1.1) || w.length < 4) {
        for (const u of w) { u.tUnit = 0; u.tBld = 0; u.assault = false; u.strat = null; u.siegePost = null; u.task = null; Units.moveTo(u, t.x + 1, t.y + 2); } wave = null; rep.bails++; ev('bail'); return;
      }
      // fresh men follow the march
      if (S.day % 3 === 0 && wave.staged) { const extra = a.filter(u => !wave.ids.has(u.id) && u.hp > u.maxhp * 0.8 && u.id !== scoutId); extra.sort((p, q) => worth(q) - worth(p)); for (const u of extra.slice(0, Math.max(0, extra.length - o.home))) { wave.ids.add(u.id); u.defend = false; Units.moveTo(u, Math.round(cx), Math.round(cy)); } }
      const busy = u => (u.tUnit && Units.get(u.tUnit)) || (u.path && (u.pathI || 0) < u.path.length && u.task && u.task.type === 'move');
      if (!wave.staged) {
        const at = w.filter(u => hyp(u.x - wave.st.x, u.y - wave.st.y) < 5).length;
        if (nearFoe.length) { for (const u of w) if (!siegeKind(u.kind) && !(u.tUnit && Units.get(u.tUnit))) { const f = nearFoe.slice().sort((p, q) => hyp(p.x - u.x, p.y - u.y) - hyp(q.x - u.x, q.y - u.y))[0]; if (hyp(f.x - u.x, f.y - u.y) < 8) { u.task = { type: 'attack', on: f.id }; u.tUnit = f.id; u.tBld = 0; u.anchor = { x: f.x, y: f.y }; } } }
        if (at < w.length * 0.75 && S.day - wave.day < 14) { const lag = w.filter(u => !busy(u) && hyp(u.x - wave.st.x, u.y - wave.st.y) >= 5); if (lag.length) Units.formationMove(lag, wave.st.x, wave.st.y); return; }
        wave.staged = true; ev('assault');
      }
      const fl = flood(w.map(u => I(u.x | 0, u.y | 0)), (x, y) => Path.passable(x, y, 'P'));
      const touch = b => { const sz = Bld.size(b); for (let dy = -1; dy <= sz; dy++) for (let dx = -1; dx <= sz; dx++) { const x = b.x + dx, y = b.y + dy; if (MapGen.inB(x, y) && fl.s[I(x, y)]) return true; } return false; };
      // the engines work the forts from outside their reach, the line between: the game's own Siege order
      const engs = w.filter(u => siegeKind(u.kind)), forts = S.buildings.filter(b => b.owner === 'A' && (b.key === 'tower' || b.key === 'warcamp') && !(b.construction > 0) && (hyp(b.x - cx, b.y - cy) < 13 || hyp(b.x - rh.x, b.y - rh.y) < 6.5));
      if (engs.length && forts.length) {
        const cur = wave.sg && S.buildings.find(b => b.id === wave.sg);
        if (!cur || S.day - wave.sgDay > 9) { const f = forts.sort((p, q) => hyp(p.x - cx, p.y - cy) - hyp(q.x - cx, q.y - cy))[0]; Units.siegeOrder(w.map(u => u.id), f); wave.sg = f.id; wave.sgDay = S.day; rep.sieges = (rep.sieges || 0) + 1; }
        return;
      }
      if (wave.sg) { wave.sg = 0; for (const u of w) { u.strat = null; u.siegePost = null; if (u.task && u.task.type === 'move') u.task = null; } }
      const twr = S.buildings.filter(b => b.owner === 'A' && (b.key === 'tower' || b.key === 'warcamp') && !(b.construction > 0) && hyp(b.x - cx, b.y - cy) < 11 && touch(b)).sort((p, q) => hyp(p.x - cx, p.y - cy) - hyp(q.x - cx, q.y - cy));
      let target = touch(rh) ? rh : null;
      if (!target) target = S.buildings.filter(b => b.owner === 'A' && Bld.attackable(b) && touch(b)).sort((p, q) => (hyp(p.x - rh.x, p.y - rh.y) + 0.4 * hyp(p.x - cx, p.y - cy) + (p.key === 'wall' || p.key === 'gate' ? -2 : 0)) - (hyp(q.x - rh.x, q.y - rh.y) + 0.4 * hyp(q.x - cx, q.y - cy) + (q.key === 'wall' || q.key === 'gate' ? -2 : 0)))[0];
      for (const u of w) {
        const eng = siegeKind(u.kind);
        if (!eng && nearFoe.length) {
          const f = u.tUnit && Units.get(u.tUnit) ? null : nearFoe.slice().sort((p, q) => hyp(p.x - u.x, p.y - u.y) - hyp(q.x - u.x, q.y - u.y))[0];
          if (f) { if (S.peace) G.breakPeace(); u.assault = false; u.task = { type: 'attack', on: f.id }; u.tUnit = f.id; u.tBld = 0; u.anchor = { x: f.x, y: f.y }; }
          continue;
        }
        if (u.tUnit && Units.get(u.tUnit)) continue;
        const want = eng ? (twr[0] || target) : (twr[0] && strength(nearFoe) < 1 ? twr[0] : target);
        if (!want) { if (!busy(u)) Units.moveTo(u, rh.x, rh.y + 2); continue; }
        if (u.tBld !== want.id) { u.defend = false; u.assault = false; Units.orderAttackBuilding(u, want); }
      }
    }

    /* ---- the deck, where the run is given a hand (opts.cards: [id…]) ---- */
    let hand = null;
    /* what a player who beats Hard keeps bringing to it: a win pays an Iron or Imperial card three times in
       four and gold for a Bronze one, so a run's own hand is about one of each */
    const HANDS = {
      starters: [{ id: 'willing_hands' }, { id: 'forager_cache', when: c => c.day >= 3 }, { id: 'fallen_timber', when: c => c.day >= 5 }],
      practised: [{ id: 'war_band', when: c => c.day >= 7 }, { id: 'iron_legion', when: c => c.day >= 24 || (c.day >= 14 && c.threat > 60) }],
    };
    function cards() {
      if (!o.cards || !window.Deck) return; if (!hand) hand = (HANDS[o.cards] || o.cards).slice(); if (!hand.length) return;
      const t = tc(); for (let i = 0; i < hand.length; i++) { const c = hand[i], when = c.when || (() => true); if (!when({ day: S.day, army: army(), wave, t, threat: lastHs })) continue; const f = Deck.FX[c.id]; if (!f) { hand.splice(i--, 1); continue; } let r = null; const tg = c.at ? c.at() : undefined; try { r = f.apply ? f.apply(tg) : null; } catch (e) { rep.errs['card ' + c.id + ' ' + e.message] = 1; } if (!r || r.ok !== false) { rep.cards.push(c.id + '@' + S.day); hand.splice(i--, 1); } }
    }

    const B = { rep };
    B.tick = function () { if (!tc() || S.over) return; act('guard', guard); act('heal', heal); if (!peaceful) act('war', war); };
    B.midday = function () { if (!tc() || S.over) return; act('explore', explore); act('staff', staff); act('builders', builders); act('hands', () => hands(false)); act('drill', drill); };
    B.daily = function () {
      if (!tc() || S.over) return;
      act('staff', staff); act('grow', grow); act('drill', drill); act('builders', builders); act('mines', mines); act('ranks', ranks); act('man', man); if (!peaceful) act('scout', scout); act('monument', monument); act('explore', explore); act('hands', () => hands(true));
      const t = tc(), a = army(), rh = rivalHall(), f = rivalHost();
      if (t.level >= 2) { ev('hallL2'); if (rep.hallL2 == null) rep.hallL2 = S.day; } if (t.level >= 3) { ev('hallL3'); if (rep.hallL3 == null) rep.hallL3 = S.day; }
      rep.tl.push([S.day, vills().length, a.length, Math.round(strength(a)), t.level, res('food') | 0, res('wood') | 0, res('stone') | 0, res('gold') | 0, f.length, Math.round(strength(f)), rh ? rh.level : 0, Units.count('A', u => Units.isVillager(u)), S.buildings.filter(b => b.owner === 'A' && b.key === 'tower').length, S.buildings.filter(b => b.owner === 'A' && b.key === 'wall').length, wave ? 1 : 0]);
      act('cards', cards);
    };
    B.brief = () => 'v' + vills().length + ' a' + army().length;
    B.final = function () { const t = tc(); rep.final = { hall: t ? t.level : 0, v: vills().length, a: army().length, towers: ofKey('tower').length, kinds: army().reduce((m, u) => { m[u.kind] = (m[u.kind] || 0) + 1; return m; }, {}) }; return rep; };
    const ud = Units.damage;
    Units.damage = function (u, amt, aid, aown) {
      const was = u && u.hp, own = u && u.owner, k = u && u.kind, x = u && u.x, y = u && u.y; let by = aown; if (aid) { const q = Units.get(aid); if (q) by = q.owner + ':' + q.kind; }
      const r = ud.apply(this, arguments);
      if (own === 'P' && was > 0 && u.hp <= 0) { const key = (by || '?') + '>' + (k === 'villager' ? 'villager' : 'soldier'); rep.deaths[key] = (rep.deaths[key] || 0) + 1; if (k === 'villager') fallen.push({ x, y, day: S.day }); }
      return r;
    };
    return B;
  };
})();
