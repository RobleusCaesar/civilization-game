#!/usr/bin/env node
/* HOW OFTEN DOES A SKILLED PLAYER WIN? (operator, 2026-12-21: "Validate with
   the harness's competent bot and report win rate and median day
   before/after"). Plays whole games of one difficulty with the competent bot
   (tools/ai-harness-competent.js) on tools/ai-harness-page.js and prints the
   win rate, the losses, the games still open on the last day and the median
   days. It is a MEASURE, never a gate: a win rate over thirty games is good to
   about ten points either way, so read a before and an after on the SAME
   seeds, and confirm a change on seeds it was not tuned on.

     node tools/winrate.mjs                                   # Hard, medium, 3 a landform
     node tools/winrate.mjs --mode moderate --size large --n 5 --days 260
     node tools/winrate.mjs --cards practised                 # the bot plays two cards a run
     node tools/winrate.mjs --ov "CFG.MODES.hard.aiOutput=1.25"   # try a dial, no file edited
     node tools/winrate.mjs --root ../other-checkout          # another build, same seeds
     node tools/winrate.mjs --tiers 0                         # flat worlds, without the terraces
     node tools/winrate.mjs --mode calm --size large --days 330 --bot wonder   # the Wonder road

   CALM'S PACE has two players of its own, both on the peaceful road: --bot
   wonder is the competent player saving for the Wonder (--crew N the hands it
   puts on the works, 5), --bot plain the page harness's 'wonder' style, a
   slow town that never raises its hall past level 2. They print the median day
   of the win, of the hall's storeys and of the day the ground was broken; they
   never say who wins, since nothing on Calm comes for a town at peace.

   THE WORLDS ARE THE PLAYERS': an automated browser founds flat worlds unless
   it asks (js/tiers.js), so this one asks for the terraces the live game has.
   --base N picks the seeds (the same base, size and landforms give the same
   worlds), --lanes the browsers side by side (3), --out FILE the runs as JSON.
   A game in which no road by land joins the two towns is left out of the
   result and named: the bot does not sail. A game takes one to three minutes. */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
const HERE = dirname(fileURLToPath(import.meta.url));
let pw;
try { pw = (await import('playwright')).default; }
catch { pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; }

const o = { mode: 'hard', size: 'medium', days: 220, n: 3, base: 2000, lanes: 3, cards: '', ov: '', tiers: 1, bot: 'competent', crew: 5, root: join(HERE, '..'), out: '', step: 0.05,
  worlds: 'valley:classic,lakeland:classic,highlands:classic,islands:classic' };
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) {
  const k = av[i].replace(/^--/, '');
  if (!(k in o)) { console.error('unknown option --' + k); process.exit(2); }
  const v = av[++i]; o[k] = typeof o[k] === 'number' ? Number(v) : v;
}
const ROOT = resolve(o.root);
const launch = () => pw.chromium.launch({ args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
// no picture, sound or font is ever drawn or heard here
async function openPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 500, height: 700 } });
  const page = await ctx.newPage();
  await page.route('**/*', r => (['image', 'media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue()));
  await page.goto(pathToFileURL(join(ROOT, 'index.html')).href + '?tiers=' + (o.tiers ? 1 : 0), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof Screens !== 'undefined' && Screens.current === 'title' && typeof S !== 'undefined' && !!S, null, { timeout: 60000 });
  await page.addScriptTag({ path: join(HERE, 'ai-harness-page.js') });
  await page.addScriptTag({ path: join(HERE, 'ai-harness-competent.js') });
  await page.evaluate(() => { AIH.freeze(); });
  return { ctx, page };
}
const b0 = await launch(), p0 = await openPage(b0), worlds = o.worlds.split(',');
const seeds = await p0.page.evaluate(x => AIH.findSeeds(x), { worlds, sizes: [o.size], modes: [o.mode], n: o.n, base: o.base, geo: 'any', cap: 6000 });
await b0.close();
const jobs = [].concat(...worlds.map(w => (seeds[o.size + '|' + o.mode + '|' + w] || []).map(seed => ({ world: w, seed }))));
console.log(`${jobs.length} games of ${o.mode}, ${o.size}, ${o.days} days, ${o.tiers ? 'terraced' : 'flat'}${o.cards ? ', cards: ' + o.cards : ''}${o.ov ? ', with ' + o.ov : ''}`);

const runs = []; let next = 0;
await Promise.all(new Array(Math.min(o.lanes, jobs.length)).fill(0).map(async () => {
  const br = await launch();
  try {
    while (next < jobs.length) {
      const j = jobs[next++], { ctx, page } = await openPage(br);
      try {
        if (o.ov) await page.evaluate(src => { (0, eval)(src); }, o.ov);
        await page.evaluate(cfg => AIH.start(cfg), { seed: j.seed, mode: o.mode, size: o.size, style: o.bot === 'plain' ? 'wonder' : 'passive', step: o.step, rngSeed: 777 });
        if (o.bot !== 'plain') await page.evaluate(({ cards, road, crew }) => {   // the bot thinks every fortieth step of the sim
          AIH.bot = AIH.makeCompetent({ cards: cards || null, road, crew });
          let n = 0; const step = G.simStep;
          G.simStep = function () { const r = step.apply(this, arguments); if (++n % 40 === 0 && !S.over) AIH.bot.tick(); return r; };
        }, { cards: o.cards, road: o.bot === 'wonder' ? 'wonder' : 'war', crew: o.crew });
        for (let day = 1; day < o.days + 1;) { const r = await page.evaluate(d => AIH.advance(d), Math.min(10, o.days + 1 - day)); day = r.day; if (r.over) break; }
        const fin = await page.evaluate(() => { const M = AIH.finish(); return { outcome: M.outcome, player: M.player, persona: M.rival && M.rival.persona, series: M.growth.series }; });
        const s = fin.outcome.state, noRoad = s === 'running' && !!fin.player.noRoad;
        runs.push(Object.assign({ job: j, noRoad }, fin));
        console.log(' ', j.world.padEnd(20), String(j.seed).padEnd(8), String(fin.persona || '').padEnd(12), noRoad ? 'left out: no road by land' : (s === 'player_win' ? 'won ' : s === 'rival_win' ? 'lost' : 'open') + ' day ' + fin.outcome.day + (o.bot !== 'competent' ? `  hall 2 day ${fin.player.hallL2 || '—'}, hall 3 day ${fin.player.hallL3 || '—'}, ground broken day ${fin.player.wonderLaid || '—'}` : ''));
      } catch (e) { console.log(' ', j.world, j.seed, 'FAILED', String(e && e.message || e).slice(0, 200)); process.exitCode = 1; }
      finally { await ctx.close().catch(() => {}); }
    }
  } finally { await br.close(); }
}));
const ok = runs.filter(r => !r.noRoad), days = s => ok.filter(r => r.outcome.state === s).map(r => r.outcome.day).sort((a, b) => a - b);
const med = a => (a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : '—'), W = days('player_win'), L = days('rival_win');
console.log(`WON ${W.length} of ${ok.length} (${Math.round(100 * W.length / (ok.length || 1))}%), median day ${med(W)} · lost ${L.length}, median day ${med(L)} · still open ${ok.length - W.length - L.length}`);
if (o.bot !== 'competent') { const at = (k, l) => { const v = ok.map(r => r.player[k]).filter(d => d > 0).sort((a, b) => a - b); return `${l}: median day ${med(v)} (${v.length} of ${ok.length})`; }; console.log([at('hallL2', 'hall level 2'), at('hallL3', 'hall level 3'), at('wonderLaid', 'ground broken')].join(' · ')); }
if (o.out) writeFileSync(resolve(o.out), JSON.stringify({ options: o, runs }));
