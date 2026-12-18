// Window positions measured in the art, before application of the building's seat.
// Draw behind foreground props, walkers and fog, in the same pass as the house.
const HearthLight = (() => {
  const windows = {
    "barracks-l1": [[0.2701,0.5806,"pane"],[0.7545,0.5806,"pane"],[0.5123,0.6812,"door"]],
    "barracks-l2": [[0.2747,0.5428,"pane"],[0.7669,0.5428,"pane"],[0.5208,0.669,"door"],[0.3635,0.6064,"lamp"],[0.6781,0.6064,"lamp"]],
    "barracks-l3": [[0.2663,0.5153,"pane"],[0.7397,0.5153,"pane"],[0.503,0.6677,"door"],[0.3517,0.6047,"lamp"],[0.6543,0.6047,"lamp"]],
    "camp-broken": [[0.4115,0.4688],[0.4583,0.7708]],
    "camp-flint": [[0.4531,0.6615],[0.3333,0.5521],[0.5781,0.8073]],
    "camp-sea": [[0.8177,0.6823]],
    "camp-woad": [[0.4635,0.6406],[0.7031,0.7448]],
    "camp-wolf": [[0.4948,0.6652],[0.3594,0.8482]],
    "dock-l1-e": [[0.169,0.353,"lamp"]],
    "dock-l1-n": [[0.387,0.312,"lamp"]],
    "dock-l1-s": [[0.396,0.569,"lamp"]],
    "dock-l2-e": [[0.721,0.266,"lamp"]],
    "dock-l2-n": [[0.166,0.192,"lamp"]],
    "dock-l2-s": [[0.16,0.882,"lamp"]],
    "dock-l3-e": [[0.877,0.223,"pane"]],
    "dock-l3-n": [[0.239,0.237,"pane"]],
    "dock-l3-s": [[0.268,0.864,"pane"]],
    "house-l1": [[0.682,0.687,"pane"],[0.457,0.817,"door"]],
    "house-l2": [[0.308,0.616,"pane"],[0.581,0.768,"door"]],
    "house-l3": [[0.297,0.654,"pane"],[0.576,0.817,"door"]],
    "lodge-l1": [[0.44,0.825,"lamp"]],
    "lodge-l2": [[0.323,0.517,"pane"],[0.472,0.735,"lamp"]],
    "lodge-l3": [[0.277,0.626,"pane"],[0.444,0.854,"lamp"]],
    "lumber-l1": [[0.238,0.479,"lamp"]],
    "lumber-l2": [[0.235,0.482,"lamp"]],
    "lumber-l3": [[0.69,0.546,"pane"]],
    "mine-l1": [[0.352,0.521,"lamp"]],
    "mine-l2": [[0.339,0.632,"lamp"]],
    "mine-l3": [[0.341,0.649,"lamp"]],
    "range-l1": [[0.3118,0.4853,"pane"],[0.6641,0.4853,"pane"]],
    "range-l2": [[0.2926,0.4638,"pane"],[0.6816,0.4638,"pane"]],
    "range-l3": [[0.2365,0.4833,"pane"],[0.4871,0.4833,"pane"],[0.7377,0.4833,"pane"]],
    "sapper-l1": [[0.1964,0.5179,"lamp"]],
    "sapper-l2": [[0.1964,0.5179,"lamp"]],
    "sapper-l3": [[0.8155,0.3929,"lamp"],[0.1964,0.5179,"lamp"]],
    "siege-l1": [[0.1845,0.5119,"lamp"]],
    "siege-l2": [[0.2798,0.5833,"door"],[0.5536,0.3452,"pane"]],
    "siege-l3": [[0.2798,0.5476,"door"],[0.6071,0.2917,"pane"],[0.7857,0.4464,"lamp"]],
    "stable-l1": [[0.6607,0.4702,"lamp"]],
    "stable-l2": [[0.7381,0.4583,"pane"],[0.381,0.4345,"lamp"]],
    "stable-l3": [[0.3631,0.4226,"lamp"],[0.7202,0.2738,"pane"],[0.6845,0.4107,"lamp"]],
    "tc-l1": [[0.302,0.675,"pane"],[0.792,0.705,"pane"],[0.513,0.759,"door"]],
    "tc-l2": [[0.206,0.705,"pane"],[0.701,0.705,"pane"],[0.454,0.822,"door"]],
    "tc-l3": [[0.256,0.673,"pane"],[0.739,0.673,"pane"],[0.497,0.796,"door"]],
    "tower-l1": [[0.2955,0.6228,"lamp"]],
    "tower-l2": [[0.2857,0.5862,"lamp"]],
    "tower-l3": [[0.4881,0.7522,"door"],[0.369,0.4248,"slit"],[0.6071,0.4248,"slit"]],
    "trade-l1": [[0.262,0.518,"lamp"]],
    "trade-l2": [[0.5,0.69,"door"],[0.762,0.569,"lamp"]],
    "trade-l3": [[0.5,0.697,"door"],[0.258,0.423,"pane"],[0.721,0.423,"pane"]],
    "warcamp-l1": [[0.4524,0.5833,"door"],[0.7679,0.4583,"lamp"],[0.4881,0.75,"lamp"]]
  };
  // The glow and glass are small, reusable textures. The panes stay crisp at
  // gameplay zoom, with a darker crossbar between the two rows of lights.
  function texture(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d'));
    return c;
  }

  const glow = texture(48, 48, g => {
    const light = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    light.addColorStop(0, '#ff902ede');
    light.addColorStop(.26, '#fa6f1b85');
    light.addColorStop(.57, '#e4510738');
    light.addColorStop(1, '#c13a0000');
    g.fillStyle = light;
    g.fillRect(0, 0, 48, 48);
  });

  const glass = texture(7, 8, g => {
    for (const x of [0, 4]) {
      g.fillStyle = '#df5c13';
      g.fillRect(x, 0, 3, 3);
      g.fillStyle = '#ffb839';
      g.fillRect(x, 1, 3, 2);
      g.fillRect(x, 4, 3, 4);
      g.fillStyle = '#ffe58b';
      g.fillRect(x, 5, 2, 2);
    }
  });

  const lantern = texture(4, 6, g => {
    g.fillStyle = '#ff761e';
    g.fillRect(0, 1, 4, 4);
    g.fillStyle = '#ffc442';
    g.fillRect(1, 0, 2, 6);
    g.fillStyle = '#fff8ad';
    g.fillRect(1, 2, 2, 3);
  });

  // Low light behind the door, widening over the sill and the top two steps.
  const threshold = texture(16, 24, g => {
    for (let y = 0; y < 15; y++) {
      const inset = y < 2 ? 5 : y < 6 ? 4 : 3;
      g.fillStyle = 'rgba(255, 111, 19, ' + (.12 + y * .042) + ')';
      g.fillRect(inset, y, 16 - inset * 2, 1);
    }
    g.fillStyle = '#ffaf375c';
    g.fillRect(4, 8, 6, 6);
    g.fillStyle = '#ffb039e5';
    g.fillRect(4, 13, 8, 2);
    g.fillStyle = '#ffe482';
    g.fillRect(4, 14, 5, 1);
    g.fillStyle = '#ffaa41ad';
    g.fillRect(3, 16, 10, 2);
    g.fillStyle = '#ff831b64';
    g.fillRect(2, 19, 12, 2);
    g.fillStyle = '#ff81172d';
    g.fillRect(0, 22, 16, 2);
  });

  function draw(g, b, spr, x, y, w, k) {
    if (!spr || !spr._cfArt || spr._cfArt.fort || b._fall || b.construction || b.upgrading || b._burn) return;
    const side = b.key === 'dock' ? Bld.dockShore(b) : '';
    const key = b.key === 'raidercamp' ? 'camp-' + b.tribe :
      b.key + '-l' + b.level + (side ? '-' + (side === 'w' ? 'e' : side) : '');
    const lamps = windows[key];
    if (!lamps || Bld.burnPhase(b) >= 0) return;
    const r = R.artRect(spr, x, y, w, w);
    const dusk = Math.min(1, (k - .1) / .9);
    const scale = Math.max(.55, Math.min(1, r.w / 85));
    const clock = S.dayT * .001;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.imageSmoothingEnabled = false;
    for (const [u, v, type] of lamps) {
      const px = r.x + (side === 'w' ? 1 - u : u) * r.w, py = r.y + v * r.h;
      const door = type === 'door', pane = type === 'pane';
      const seed = (b.id || 0) * 2.4 + u * 13 + v * 5;
      const pulse = .92 + .045 * Math.sin(clock * 2.1 + seed) + .025 * Math.sin(clock * 4.8 - seed);
      const power = dusk * pulse * (.94 + .09 * Math.sin(seed * 1.65));
      const radius = (door ? 20 : pane ? 17 : 13) * scale;
      g.globalAlpha = power * (door ? .81 : .78);
      g.drawImage(glow, px - radius, py - radius, radius * 2, radius * 2);
      if (door) {
        g.globalAlpha = power * .74;
        g.drawImage(glow, px - radius * 1.1, py + scale * 3, radius * 2.2, radius);
      }
      const image = door ? threshold : pane ? glass : lantern;
      const sw = Math.round(image.width * scale * (type === 'slit' ? .65 : 1));
      const sh = Math.round(image.height * scale);
      g.globalAlpha = power;
      g.drawImage(image, Math.round(px - sw / 2), Math.round(py - sh * (door ? .31 : .5)), sw, sh);
    }
    g.restore();
  }

  return { draw };
})();
