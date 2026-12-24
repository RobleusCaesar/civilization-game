#!/usr/bin/env node
/* CONTRACTS — the one runner for tests/*.mjs (CLAUDE.md, "TESTING AND
   RELEASING"). Every contract is judged by its EXIT CODE, never by grepping
   its output (the suites do not share a failure vocabulary).

     node tools/contracts.mjs affected [base] [--list]
         the suites a change can break — picked from the diff against `base`
         (default origin/main, working tree included) — plus the SMOKE set,
         and runs them (--list only prints them). Minutes, not an hour.
     node tools/contracts.mjs all [--lanes N]
         every suite, N at a time (default 2) — the full sweep, locally
     node tools/contracts.mjs shard I N
         shard I of N, balanced by tools/contract-times.json — what the
         GitHub Actions run (.github/workflows/contracts.yml) calls
     node tools/contracts.mjs plan [N]
         print the N shards (default 8) and each one's modelled seconds
     node tools/contracts.mjs run a.mjs b.mjs …
         the named suites

   Options: --lanes N (parallel suites), --logs DIR (keep every log there).

   A SUITE THAT FAILS IS RUN ONCE MORE, ALONE, before it counts as red: the
   wall-clock checks (land.mjs's repaint ratios, deck-ui's 1.2 s budget) are
   measurements, and CLAUDE.md's standing rule is to rerun a perf failure on
   a quiet machine before believing it. One that passes alone is reported as
   FLAKY, never silently green, so a check that keeps flaking gets seen. The
   stopwatch suites (SOLO: land.mjs, deck-ui.mjs) skip the crowd altogether
   and run alone after it, from the start.

   HOW `affected` PICKS. Every game script is a classic script that hangs
   one or more globals on the page (ai.js → AI, buildings.js → Bld, …), and
   every contract boots the whole game, so "which test imports this file" has
   no answer. Instead, for each changed js/ file the picker finds the MEMBERS
   the diff touches (the method or config key each changed line sits in) and
   takes every suite that names one of them — `AI.maybeWonder`, `G.loadJSON`,
   `CFG.CARDS`. A change outside any member falls back to every suite that
   uses the file's globals at all, which for game.js and config.js is nearly
   all of them: those ARE the core. Other paths go by the table in PATHS;
   a changed suite runs itself; docs alone run nothing. It is a fast first
   answer, never the last one — the full sweep in CI is what guards main. */
import { readdirSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TESTS = join(root, 'tests');
const ALL = readdirSync(TESTS).filter(f => f.endsWith('.mjs')).sort();
const src = Object.fromEntries(ALL.map(f => [f, readFileSync(join(TESTS, f), 'utf8')]));

// fast, and between them they boot the game, take a tap, place a building
// and check the version/patch-note rule every push to main must keep
const SMOKE = ['boot.mjs', 'tap-audit.mjs', 'placement.mjs', 'patch-notes.mjs'];

// non-script paths → the suites that read them
const PATHS = [
  // the dragon's fire and the villagers' rig (build 295)
  [/^(assets\/fx\/dragon\/|tools\/dragonfire\/)/, ['dragonfire.mjs', 'beasts.mjs', 'deck-fx.mjs']],
  [/^(assets\/units\/unit-villager-|assets\/masters\/villager\/|tools\/villager-rig\/)/, ['villager-work.mjs', 'villager-tiers.mjs', 'resource-front.mjs', 'animal-art.mjs', 'art-pipeline.mjs']],
  [/^js\/map\.js$/, ['forage-patches.mjs', 'variants.mjs', 'landforms.mjs']],
  [/^js\/landforms\.js$/, ['landforms.mjs', 'terrain-v4.mjs', 'variants.mjs']],
  [/^js\/(near-land|mineral-art|fruit-art)\.js$/, ['crisp-landscape.mjs', 'land.mjs']],
  [/^index\.html$/, ['boot.mjs', 'title.mjs', 'desktop-layout.mjs', 'settings.mjs', 'card-intro.mjs', 'calm-peace.mjs', 'art-pipeline.mjs', 'draft-cards.mjs', 'pages.mjs', 'hud-info.mjs', 'deck-ui.mjs', 'army-groups.mjs']],
  [/^assets\/ui\/guide\//, ['pages.mjs', 'boot.mjs', 'art-pipeline.mjs']],
  // the HUD's drawn pictures (build 214): the bar's goods, the day, the buttons, the banners
  [/^assets\/ui\/hud\//, ['hud-info.mjs', 'desktop-layout.mjs', 'deck-ui.mjs', 'army-groups.mjs', 'prologue.mjs', 'art-pipeline.mjs']],
  [/^analytics\.html$/, ['analytics.mjs', 'telemetry.mjs']],
  [/^supabase\//, ['analytics.mjs', 'telemetry.mjs', 'deck-sync.mjs', 'deck-core.mjs', 'gold.mjs']],
  // the purse's coins and the Trader's stall (build 223, js/gold.js, js/store.js)
  [/^assets\/ui\/(gold|store)\//, ['gold.mjs', 'deck-screens.mjs', 'title.mjs', 'art-pipeline.mjs']],
  [/^assets\/ui\//, ['boot.mjs', 'title.mjs', 'settings.mjs', 'art-pipeline.mjs']],
  [/^assets\/cards\//, ['deck-ui.mjs', 'deck-screens.mjs', 'card-intro.mjs', 'art-pipeline.mjs']],
  [/^assets\/endgame\//, ['deck-screens.mjs', 'art-pipeline.mjs']],
  [/^assets\/icons\/cards\//, ['draft-cards.mjs', 'origin-cards.mjs', 'art-pipeline.mjs']],
  [/^assets\/(music|sfx)\//, ['audio.mjs']],
  [/^assets\/units\/unit-.*-(fight2|fight3|die)\.png$/, ['battle-fx.mjs', 'art-pipeline.mjs', 'tap-audit.mjs']],
  [/^assets\/fx\/crater-[ls]/, ['battle-fx.mjs']],
  // the bridges' pictures and the generator that draws them (build 246)
  [/^(assets\/bridge\/|tools\/bridge-art\/)/, ['bridges.mjs', 'boats-moat-scuttle.mjs', 'bridge-resource-shore.mjs', 'drawbridge.mjs']],
  [/^assets\/(fire|masters\/(tc|fire))\//, ['hall-fire.mjs', 'burn-down.mjs', 'building-fire.mjs', 'ruins.mjs']],
  // the tall wood's trees and their fire (builds 249 and 250: the broadleaf and the spruce)
  [/^assets\/(terrain\/trees\/(dome|conifer|wide|tall|lobed|lean|birch|fir|bush|fern|fernd|sapling|bloom|fallen|shroom|dead|rock)-|fx\/(burn|char)-(dome|conifer|wide|tall|lobed|lean|birch|fir)-|masters\/trees\/)/, ['tall-wood.mjs', 'tree-fall.mjs', 'specials.mjs', 'resource-front.mjs', 'land.mjs', 'art-pipeline.mjs']],
  // the terraces' drawn cliff rock and the script that installs it (js/tiers-rock.js)
  [/^(assets\/masters\/terrain\/cliff|tools\/cliff-art)/, ['terraces.mjs']],
  // the plateaus' crags and the dry plateau's wood (terraces v9)
  [/^assets\/(terrain\/crags\/|masters\/crags\/|terrain\/trees\/(snag|krumm|wither|juniper|thorn|dryg)-|masters\/trees\/arid\/)/, ['terraces.mjs', 'tall-wood.mjs', 'mountain.mjs', 'art-pipeline.mjs']],
  [/^assets\//, ['art-pipeline.mjs', 'animal-art.mjs', 'build-stages.mjs', 'fort-states.mjs', 'land.mjs', 'mountain.mjs']],
  // the brush under the trees (js/brush-art.js) and the script that packs it
  [/^(assets\/masters\/terrain\/brush|tools\/brush-art)/, ['terrain-v4.mjs']],
  [/^tools\/(terrain-core\.src\.js|build-terrain-core\.cjs)$/, ['terrain-v4.mjs']],
  [/^tools\/ai-harness/, ['rival-scorecard.mjs', 'ai-coverage.mjs']],
  [/^tools\/scenario/, ['prologue.mjs']],
  [/^tools\//, ['patch-notes.mjs']],
  [/^\.github\//, []],
];
const DOCS = /(\.md|\.txt)$/i;

// the globals each game script defines (the scripts that define none — the
// deck's effect groups — are tested by the suite named after them)
const fileGlobals = (s) => {
  const out = new Set();
  for (const m of s.matchAll(/^(?:const|var|let)\s+([A-Z][A-Za-z0-9_]*)\s*=|^window\.([A-Z][A-Za-z0-9_]*)\s*=/gm)) out.add(m[1] || m[2]);
  return [...out];
};
const NO_GLOBALS = { 'js/deckfx.js': ['deck-fx.mjs'], 'js/deckfx-army.js': ['deck-army.mjs'],
  'js/deckfx-growth.js': ['deck-growth.mjs'], 'js/deckfx-rival.js': ['deck-rival.mjs'],
  'js/deckfx-town.js': ['deck-town.mjs'], 'js/dev.js': ['art-pipeline.mjs'],
  'js/terrain.js': ['terrain-v4.mjs'], 'js/terrain-core.js': ['terrain-v4.mjs'] };

// the member each changed line sits in: the nearest method or key above it
// at the object literal's own indentation (two spaces — the house style)
const memberAt = (lines, i) => {
  for (let k = i; k >= 0; k--) {
    const l = lines[k];
    let m = l.match(/^ {2}(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/) || l.match(/^ {2}([A-Za-z_$][\w$]*)\s*:/);
    if (m) return m[1];
    if (/^\S/.test(l) && k < i) return null;   // left the object literal: top-level code
  }
  return null;
};

const sh = (args) => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 }); } catch (e) { return ''; } };

// `base` against the working tree, or a commit range `A..B` (B's own files)
function affected(base) {
  const [A, B] = base.includes('..') ? base.split('..') : [base, null];
  const range = B ? [A, B] : [A];
  const names = sh(['diff', '--name-only', ...range]).split('\n').filter(Boolean);
  // a new file nobody has added yet is a change too (the working tree only)
  if (!B) for (const n of sh(['ls-files', '--others', '--exclude-standard']).split('\n')) if (n && !names.includes(n)) names.push(n);
  const read = (n) => B ? sh(['show', B + ':' + n]) : readFileSync(join(root, n), 'utf8');
  const exists = (n) => B ? sh(['cat-file', '-e', B + ':' + n]) !== '' || sh(['ls-tree', B, '--', n]) !== '' : existsSync(join(root, n));
  const picked = new Set(), why = {};
  const take = (f, reason) => { if (src[f] != null && !picked.has(f)) { picked.add(f); why[f] = reason; } };
  const code = names.filter(n => !DOCS.test(n));
  if (!code.length) return { names, picked: [], why, docsOnly: true };
  for (const f of SMOKE) take(f, 'smoke');
  for (const n of code) {
    if (n.startsWith('tests/') && n.endsWith('.mjs')) { take(basename(n), 'changed'); continue; }
    if (/^js\/.+\.js$/.test(n) && exists(n)) {
      const globals = fileGlobals(read(n));
      if (!globals.length) { for (const f of NO_GLOBALS[n] || []) take(f, n); continue; }
      // the changed lines of this file, in the new version
      const lines = read(n).split('\n');
      const members = new Set();
      let topLevel = false;
      for (const h of sh(['diff', '-U0', ...range, '--', n]).matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
        const start = +h[1] - 1, len = h[2] == null ? 1 : +h[2];
        for (let i = start; i < start + Math.max(1, len); i++) {
          const m = memberAt(lines, Math.min(i, lines.length - 1));
          if (m) members.add(m); else topLevel = true;
        }
      }
      let hit = false;
      for (const f of ALL) {
        const s = src[f];
        for (const g of globals) for (const m of members) {
          if (s.includes(g + '.' + m)) { take(f, n + ' ' + g + '.' + m); hit = true; }
        }
      }
      // outside any member, or a member nobody names: every suite of the file's globals
      if (topLevel || !hit) for (const f of ALL) {
        if (globals.some(g => new RegExp('\\b' + g + '\\.').test(src[f]))) take(f, n + (topLevel ? ' (top level)' : ' (globals)'));
      }
      continue;
    }
    for (const [re, list] of PATHS) if (re.test(n)) { for (const f of list) take(f, n); break; }
  }
  return { names, picked: [...picked].sort(), why };
}

// ---------------------------------------------------------------- running
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const LOGS = arg('--logs', join(tmpdir(), 'clanfire-contracts', String(Date.now())));
mkdirSync(LOGS, { recursive: true });

const runOne = (f) => new Promise(res => {
  const t0 = Date.now();
  const p = spawn(process.execPath, [join('tests', f)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  p.stdout.on('data', d => { log += d; }); p.stderr.on('data', d => { log += d; });
  const kill = setTimeout(() => { log += '\n[contracts] TIMED OUT after 30 minutes'; p.kill('SIGKILL'); }, 30 * 60 * 1000);
  p.on('close', code => {
    clearTimeout(kill);
    writeFileSync(join(LOGS, f + '.log'), log);
    res({ f, ok: code === 0, s: Math.round((Date.now() - t0) / 1000), log });
  });
});

/* a red suite says WHICH checks went red, in the run's own output: CI's log
   artifacts can be out of reach (an egress proxy that refuses the artifact
   store), and the job log never is. Bounded — a dozen lines at most. */
const why = (log) => {
  const lines = String(log || '').split('\n');
  const hits = lines.filter(l => /FAIL|Error|TIMED OUT/.test(l)).slice(0, 12);
  return (hits.length ? hits : lines.filter(Boolean).slice(-4)).map(l => '    | ' + l.trim().slice(0, 300)).join('\n');
};

/* THE STOPWATCH SUITES RUN ALONE (build 128's post-merge sweep). land.mjs
   times real work — the first bake's ceiling, the repaint ratios, the world
   pass's 1.5 ms p95, a spadeful's 140 ms — and deck-ui.mjs holds a play to
   1.2 s. In a lane beside terrain-v4.mjs, which builds terrain in Web Workers
   on every core, they measured the neighbour: once the shards were
   re-balanced on the sprint's suite times (Gate 3b) land.mjs shared a shard
   with it, and land.mjs failed in 3 of the next 4 runs (about 3 in 40
   before), the test's own fixed reference workload disagreeing with itself
   by 1.3-1.65x on the same run. They run after the crowd, one at a time —
   the rerun-alone rule's own condition, from the start — so a red one is a
   slower frame, never a busier machine. terrain-v4.mjs joined them once the
   shards finished together: its warm Continue must open on its own ground
   before GROUND_MAX_MS, and beside a heavy neighbour the plaque held 9.2 s
   (red in the crowd on CI and here, green alone, and a rerun is a shard's
   longest wait); alone it also leaves every other suite its cores. The plan
   below knows they run alone (a SOLO suite's seconds are added after its
   shard's crowd), so a stopwatch suite is given a shard with a light crowd,
   never stacked behind a full one. */
const SOLO = new Set(['land.mjs', 'deck-ui.mjs', 'terrain-v4.mjs']);

/* EACH SUITE'S SECONDS ON CI (tools/contract-times.json: the median of the
   Contracts runs' own "PASS x.mjs Ns" lines, crowd suites timed two to a
   runner as CI runs them, SOLO ones alone). A suite missing from it is
   guessed at 30. */
let TIMES = {};
try { TIMES = JSON.parse(readFileSync(join(root, 'tools/contract-times.json'), 'utf8')); } catch (e) {}
const secs = f => TIMES[f] || 30;

async function runAll(list, lanes) {
  const out = [];
  const lane = (queue, tag) => async () => {
    while (queue.length) {
      const f = queue.shift(); const r = await runOne(f); out.push(r);
      console.log((r.ok ? 'PASS ' : 'FAIL ') + f + ' ' + r.s + 's' + tag); if (!r.ok) console.log(why(r.log));
    }
  };
  /* THE LONGEST FIRST: a lane takes the next suite the moment it is free, so
     starting the long ones first lets the short ones fill in round them and
     the lanes finish together (alphabetical order left a three-minute suite
     to start last and run on alone). */
  const crowd = list.filter(f => !SOLO.has(f)).sort((a, b) => secs(b) - secs(a) || a.localeCompare(b)), solo = list.filter(f => SOLO.has(f));
  await Promise.all(Array.from({ length: Math.max(1, lanes) }, lane(crowd, '')));
  await lane(solo, ' (alone)')();
  // the rerun-alone rule: a failure is measured again with the machine to itself
  const red = out.filter(r => !r.ok);
  for (const r of red) {
    const again = await runOne(r.f);
    r.rerun = again.ok;
    console.log((again.ok ? 'FLAKY ' : 'FAIL ') + r.f + (again.ok ? ' (failed in the crowd, passed alone)' : ' (failed again, alone)'));
    if (!again.ok) console.log(why(again.log));
  }
  const failed = out.filter(r => !r.ok && !r.rerun), flaky = out.filter(r => !r.ok && r.rerun);
  console.log(`\n${out.length - failed.length - flaky.length} passed, ${flaky.length} flaky, ${failed.length} failed — logs in ${LOGS}`);
  if (flaky.length) console.log('FLAKY: ' + flaky.map(r => r.f).join(', '));
  if (failed.length) console.log('FAILED: ' + failed.map(r => r.f).join(', '));
  return failed.length ? 1 : 0;
}

/* SHARD I OF N, PLACED SO THE SHARDS FINISH TOGETHER. A shard's time is
   modelled the way runAll spends it — its crowd `lanes` at a time, longest
   first, each suite into the lane that frees first, then its SOLO suites one
   after another — and each suite, longest first, goes where it leaves the
   longest shard shortest. The old plan summed seconds as if one lane ran
   everything and knew nothing of SOLO, so a stopwatch suite's minutes were
   stacked after a full crowd: the run waited 6.7 minutes on one shard while
   others were done in 3. Every runner computes the same plan from the same
   file, so the shards never overlap or leave a suite out. */
function plan(n, ln) {
  const bins = Array.from({ length: n }, () => ({ lanes: Array(Math.max(1, ln)).fill(0), solo: 0, list: [] }));
  const wallOf = (b, f) => {
    if (SOLO.has(f)) return Math.max(...b.lanes) + b.solo + secs(f);
    const l = b.lanes.slice().sort((x, y) => x - y); l[0] += secs(f);
    return Math.max(...l) + b.solo;
  };
  for (const f of ALL.slice().sort((a, b) => secs(b) - secs(a) || a.localeCompare(b))) {
    let best = bins[0], bw = Infinity;
    for (const b of bins) { const w = wallOf(b, f); if (w < bw - 1e-9) { bw = w; best = b; } }
    if (SOLO.has(f)) best.solo += secs(f);
    else { const k = best.lanes.indexOf(Math.min(...best.lanes)); best.lanes[k] += secs(f); }
    best.list.push(f);
  }
  return bins.map(b => ({ list: b.list.sort(), s: Math.max(...b.lanes) + b.solo }));
}
function shard(i, n) { return plan(n, lanes)[i - 1].list; }

const VALUED = new Set(['--lanes', '--logs']);   // the flags that take a value
const [cmd, ...rest] = process.argv.slice(2).filter((a, k, all) => !(a.startsWith('--') || (k > 0 && VALUED.has(all[k - 1]))));
const lanes = +arg('--lanes', 2);
let code = 0;
if (cmd === 'affected') {
  const base = rest[0] || 'origin/main';
  const r = affected(base);
  if (r.docsOnly) { console.log('Only docs changed against ' + base + ' — nothing to run.'); process.exit(0); }
  console.log(`${r.picked.length} of ${ALL.length} suites for ${r.names.length} changed file(s) against ${base}:`);
  for (const f of r.picked) console.log('  ' + f.padEnd(28) + ' ← ' + r.why[f]);
  if (r.picked.length > ALL.length * 0.6) console.log('This change reaches the core — the full sweep (CI) is the real answer.');
  if (!process.argv.includes('--list')) code = await runAll(r.picked, lanes);
} else if (cmd === 'all') {
  code = await runAll(ALL, lanes);
} else if (cmd === 'shard') {
  const [i, n] = rest.map(Number);
  if (!(i >= 1 && i <= n)) { console.log('usage: contracts.mjs shard I N'); process.exit(2); }
  const list = shard(i, n);
  console.log(`shard ${i} of ${n} (about ${plan(n, lanes)[i - 1].s}s): ${list.join(' ')}`);
  code = await runAll(list, lanes);
} else if (cmd === 'plan') {
  // the shards as CI will run them, and the modelled seconds of each
  const n = +rest[0] || 8;
  plan(n, lanes).forEach((b, k) => console.log(`shard ${k + 1} of ${n}: about ${Math.round(b.s)}s — ${b.list.join(' ')}`));
} else if (cmd === 'run') {
  const list = rest.map(f => basename(f).endsWith('.mjs') ? basename(f) : basename(f) + '.mjs').filter(f => src[f] != null);
  code = await runAll(list, lanes);
} else {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n/, ''));
  code = 2;
}
process.exit(code);
