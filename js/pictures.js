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
})();
