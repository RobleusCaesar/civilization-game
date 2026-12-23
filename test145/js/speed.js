"use strict";
/* THE SPEED READOUT (build 288) — ?speed=1 on any page of the game.

   The game's speed on a player's own device is the one thing no test here can
   see: the sandbox and CI draw on a software canvas, and build 287 was "so so so
   slow" on a real one while every check read it as smooth (js/pictures.js,
   tests/gpu-canvas.mjs). With ?speed=1 a small plate in the corner says how the
   game is really running on THIS device — a screenshot of it is a bug report.
   Without it this file does nothing at all: no element, no listener, no wrap.

   Line 1: frames a second, the middle frame and the slowest in the last ten
           seconds, and the share of frames past 50 ms.
   Line 2: how much of a frame is the game's own script; when that is small and
           the frames are long, the graphics chip is what is behind.
   Line 3: the last frame past 120 ms: how long ago, how long, and its script.
   Line 4+: the build, the world, the screen, the browser and the graphics chip
           ("SwiftShader" or "Basic Render" there: the browser is drawing
           without a chip at all). */
(() => {
  if (typeof location === 'undefined' || !/[?&]speed=1(?:&|$)/.test(location.search)) return;
  const F = [], N = 1200;                       // [when, gap, script]
  let script = 0, last = 0, hitch = null, el = null, gpu = '';
  const chip = () => {
    try {
      const g = document.createElement('canvas').getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info');
      const s = g ? String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : 'none';
      const lose = g && g.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      return s.replace(/^ANGLE \(|\)$/g, '').slice(0, 60);
    } catch (e) { return '?'; }
  };
  const browser = () => {
    const u = navigator.userAgent, m = u.match(/(Edg|OPR|Firefox|CriOS|Chrome|Version)\/([\d.]+)/), os = u.match(/iPhone OS [\d_]+|iPad|Android [\d.]+|Windows NT [\d.]+|Mac OS X [\d_]+|Linux/);
    return (m ? m[1].replace('Version', 'Safari').replace('Edg', 'Edge') + ' ' + parseInt(m[2], 10) : '?') + ', ' + (os ? os[0].replace(/_/g, '.') : '?');
  };
  const paint = () => {
    if (!el) {
      el = document.createElement('div'); el.id = 'speedMeter';
      el.style.cssText = 'position:fixed;left:calc(6px + env(safe-area-inset-left,0px));bottom:calc(96px + env(safe-area-inset-bottom,0px));z-index:9999;pointer-events:none;' +
        'font:600 11px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#f4e6c4;background:rgba(8,7,5,.8);padding:5px 7px;border-radius:4px;white-space:pre;max-width:92vw;overflow:hidden';
      document.body.appendChild(el); gpu = chip();
    }
    const now = performance.now(), w = F.filter(f => now - f[0] < 10000); if (w.length < 3) return;
    const q = (k, p) => { const a = w.map(f => f[k]).sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
    const secs = (now - w[0][0]) / 1000, slow = w.filter(f => f[1] > 50).length;
    const W = typeof S !== 'undefined' && S ? S : null, cv = typeof R !== 'undefined' && R.cv;
    const tag = document.querySelector('script[src*="js/game.js"]'), b = tag && (tag.getAttribute('src').match(/v=(\d+)/) || [])[1];
    el.textContent = [
      (w.length / Math.max(0.5, secs)).toFixed(0) + ' fps   frame ' + q(1, 0.5).toFixed(0) + ' ms, worst ' + q(1, 1).toFixed(0) + '   slow ' + Math.round(100 * slow / w.length) + '%',
      'script ' + q(2, 0.5).toFixed(1) + ' ms, worst ' + q(2, 1).toFixed(0),
      hitch ? 'last hitch ' + Math.round((now - hitch[0]) / 1000) + 's ago: ' + hitch[1].toFixed(0) + ' ms (script ' + hitch[2].toFixed(0) + ')' : 'no hitch yet',
      'build ' + (b || '?') + (W ? '  day ' + W.day + '  units ' + W.units.length + '  buildings ' + W.buildings.length + '  map ' + CFG.W : ''),
      innerWidth + 'x' + innerHeight + ' @' + (window.devicePixelRatio || 1) + (cv ? '  canvas ' + cv.width + 'x' + cv.height + '  zoom ' + R.cam.z.toFixed(2) : '') + '  cores ' + (navigator.hardwareConcurrency || '?'),
      browser(), gpu,
    ].join('\n');
  };
  addEventListener('load', () => {
    if (typeof G === 'undefined' || !G.frame) return;
    const f = G.frame;
    G.frame = function (t) {
      const a = performance.now(), gap = last ? a - last : 0; last = a;
      const r = f.call(this, t); script = performance.now() - a;
      if (gap > 0 && gap < 5000 && !document.hidden) { F.push([a, gap, script]); if (F.length > N) F.splice(0, N / 2); if (gap > 120) hitch = [a, gap, script]; }
      return r;
    };
    setInterval(paint, 500);
  });
})();
