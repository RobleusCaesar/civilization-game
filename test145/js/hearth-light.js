// Window positions measured in the art, before application of the building's seat.
// Draw behind foreground props, walkers and fog, in the same pass as the house.
const HearthLight = (() => {
  const windows = {
    "camp-wolf": [[0.4948,0.6652],[0.3594,0.8482]],
    "camp-flint": [[0.4531,0.6615],[0.3333,0.5521],[0.5781,0.8073]],
    "camp-broken": [[0.4115,0.4688],[0.4583,0.7708]],
    "camp-woad": [[0.4635,0.6406],[0.7031,0.7448]],
    "camp-sea": [[0.8177,0.6823]],
    "tc-l1": [[0.39,0.73],[0.66,0.73],[0.53,0.79]],
    "house-l1": [[0.34,0.76],[0.7,0.73]],
    "lodge-l1": [[0.59,0.71]],
    "mine-l1": [[0.33,0.49]],
    "tc-l2": [[0.161,0.726],[0.757,0.726],[0.296,0.608],[0.613,0.608],[0.459,0.333],[0.368,0.651],[0.55,0.651]],
    "house-l2": [[0.269,0.604],[0.55,0.446],[0.559,0.762]],
    "lodge-l2": [[0.295,0.498],[0.718,0.498],[0.511,0.74]],
    "lumber-l2": [[0.711,0.477],[0.194,0.382]],
    "mine-l2": [[0.362,0.526]],
    "tc-l3": [[0.215,0.641],[0.78,0.641],[0.359,0.668],[0.646,0.668],[0.498,0.361]],
    "house-l3": [[0.302,0.708],[0.471,0.345],[0.737,0.667]],
    "lodge-l3": [[0.218,0.63],[0.788,0.63],[0.377,0.682],[0.695,0.682],[0.498,0.847]],
    "lumber-l3": [[0.714,0.498]],
    "farm-l3": [[0.482,0.531]],
    "mine-l3": [[0.315,0.62],[0.668,0.62]],
    "trade-l1": [[0.273,0.522],[0.717,0.522]],
    "trade-l2": [[0.607,0.357],[0.701,0.357],[0.278,0.536],[0.45,0.699],[0.178,0.542],[0.795,0.542]],
    "trade-l3": [[0.228,0.516],[0.762,0.516],[0.347,0.625],[0.637,0.625],[0.414,0.411],[0.492,0.411],[0.57,0.411]],
    "dock-l1-n": [[0.392,0.312]],
    "dock-l1-s": [[0.401,0.569]],
    "dock-l1-e": [[0.169,0.325]],
    "dock-l2-n": [[0.171,0.192]],
    "dock-l2-s": [[0.163,0.882]],
    "dock-l2-e": [[0.715,0.271]],
    "dock-l3-n": [[0.245,0.225]],
    "dock-l3-s": [[0.273,0.86]],
    "dock-l3-e": [[0.883,0.22]],
    "barracks-l1": [[0.4167,0.5595],[0.5298,0.5179]],
    "range-l1": [[0.375,0.4583]],
    "stable-l1": [[0.619,0.4583]],
    "siege-l1": [[0.4464,0.4762]],
    "sapper-l1": [[0.2738,0.3393]],
    "tower-l1": [[0.3068,0.614]],
    "barracks-l2": [[0.4405,0.5476],[0.7321,0.506],[0.3393,0.506],[0.5476,0.506]],
    "range-l2": [[0.25,0.2321],[0.381,0.4762]],
    "stable-l2": [[0.5774,0.381]],
    "siege-l2": [[0.2679,0.5714],[0.4464,0.4464]],
    "sapper-l2": [[0.2738,0.2917]],
    "tower-l2": [[0.2976,0.5862]],
    "barracks-l3": [[0.494,0.5476],[0.7619,0.506],[0.2202,0.506],[0.3929,0.4524],[0.6012,0.4524]],
    "range-l3": [[0.25,0.631],[0.25,0.2321],[0.381,0.4762]],
    "stable-l3": [[0.5774,0.3452],[0.6905,0.2262]],
    "siege-l3": [[0.2679,0.5417],[0.4464,0.4167]],
    "sapper-l3": [[0.2738,0.25]],
    "tower-l3": [[0.4881,0.7788],[0.4881,0.4425]],
    "warcamp-l1": [[0.4524,0.5595],[0.4881,0.75]]
  };
  const pool = document.createElement('canvas');
  pool.width = pool.height = 48;
  const brush = pool.getContext('2d');
  const glow = brush.createRadialGradient(24, 24, 0, 24, 24, 24);
  glow.addColorStop(0, '#ffae36ea');
  glow.addColorStop(.28, '#ff792279');
  glow.addColorStop(.66, '#dd420624');
  glow.addColorStop(1, '#d8500000');
  brush.fillStyle = glow;
  brush.fillRect(0, 0, 48, 48);

  function draw(g, b, spr, x, y, w, k) {
    if (!spr || !spr._cfArt || spr._cfArt.fort || b._fall || b.construction || b.upgrading || b._burn) return;
    const side = b.key === 'dock' ? Bld.dockShore(b) : '';
    const lamps = windows[b.key === 'raidercamp' ? 'camp-' + b.tribe : b.key + '-l' + b.level + (side ? '-' + (side === 'w' ? 'e' : side) : '')];
    if (!lamps || Bld.burnPhase(b) >= 0) return;
    const r = R.artRect(spr, x, y, w, w);
    const pulse = 0.93 + 0.06 * Math.sin(S.dayT * .003 + b.id * 2.4);
    const brightness = (k - .1) / .9 * pulse;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [u, v] of lamps) {
      const px = r.x + (side === 'w' ? 1 - u : u) * r.w, py = r.y + v * r.h;
      const radius = Math.max(8, Math.min(15, .159 * r.w));
      g.globalAlpha = brightness * .94;
      g.drawImage(pool, px - radius, py - radius, radius * 2, radius * 2);
      g.globalAlpha = brightness * .97;
      g.fillStyle = '#ffb442';
      const wide = r.w > 72 ? 3 : 2;
      g.fillRect(Math.floor(px - wide / 2), Math.round(py - 2), wide, wide + 1);
      g.fillStyle = '#ffd377';
      g.fillRect(Math.round(px - .5), Math.round(py - 1), 1, 2);
      if (v > .68 && !side) {
        g.globalAlpha = brightness * .49;
        g.drawImage(pool, px - 14, py + 1, 28, 16);
      }
    }
    g.restore();
  }
  return { draw };
})();
