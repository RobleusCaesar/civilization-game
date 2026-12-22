"use strict";

// The one-pixel map stays valid at every zoom. Close views can replace the
// resource detail in a few places, under the same fog and depth passes.
// One 4x4 plate = 256 KiB. Recycle at most 32, including empty/idle plates.
// No map-sized backing store. All tile work is outside the frame callback.
window.NearLand = {
  // The standard 1.25 desktop / 1.7 phone views only use the baked map.
  zoom: 2, max: 32, hot: false,
  cache: new Map(), active: [], pool: [], queue: [],
  reset() {
    for (const e of this.cache.values()) if (e) this.pool.push(e.canvas);
    this.cache.clear();
    this.active.length = this.queue.length = 0;
    this.signature = -1;
    this.hot = false;
  },
  invalidate(x, y) {
    // A depleted boulder can straddle an edge. A felled crown reaches two
    // rows north. Only those neighbours can have lost an occluder.
    for (let j = (y-2)>>2; j <= (y+1)>>2; j++) for (let i = (x-1)>>2; i <= (x+1)>>2; i++) {
      const k = i + j * 256;
      if (!this.cache.has(k)) continue;
      const e = this.cache.get(k);
      if (e) this.pool.push(e.canvas);
      this.cache.delete(k);
      this.signature = -1;
    }
  },
  draw(g) {
    if (R.cam.z < this.zoom) { this.reset(); return; }
    const v = R.viewTiles();
    const a = Math.max(0,v.x0>>2), b = Math.max(0,v.y0>>2);
    const c = Math.min((CFG.W-1)>>2,v.x1>>2), d = Math.min((CFG.H-1)>>2,v.y1>>2);
    const key = a + 256*b + 65536*c + 16777216*d;
    if (key !== this.signature) {
      this.signature = key;
      this.hot = true;
      this.queue.length = this.active.length = 0;
      for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) {
        const id = x + y*256, entry = this.cache.get(id);
        if (entry) this.active.push(entry);
        if (entry === undefined) this.queue.push(id);
      }
      const dist = k => Math.abs(2*(k%256)-a-c)+Math.abs(2*(k>>8)-b-d);
      this.queue.sort((x,y) => dist(y)-dist(x));
      for (const [k,e] of this.cache) {
        const x=k%256, y=k>>8;
        if (x<a || x>c || y<b || y>d) {
          if (e) this.pool.push(e.canvas);
          this.cache.delete(k);
        }
      }
      this.schedule();
    }
    for (const e of this.active) g.drawImage(e.canvas, e.x, e.y, 128, 128);
  },
  schedule() {
    if (this.pending || !this.queue.length || this.active.length >= this.max) return;
    this.pending = true;
    const run = () => {
      this.pending = false;
      if (!this.hot || !S || R.cam.z < this.zoom) return;
      const start = performance.now();
      while (this.queue.length && this.active.length < this.max) {
        const id = this.queue.pop();
        const e = this.paint((id%256)*4, (id>>8)*4);
        this.cache.set(id,e);
        if (e) this.active.push(e);
        if (performance.now()-start >= .65) break;
      }
      this.schedule();
    };
    if (window.requestIdleCallback) window.requestIdleCallback(run, {timeout:80});
    else setTimeout(run,16);
  },
  paint(left, top) {
    const W = CFG.W, terr = S.map.seenTerrain || S.map.terrain;
    let canvas, g;
    const layers = [], trees = [];
    for (let y=Math.max(1,top-1); y<Math.min(CFG.H-1,top+5); y++) {
      for (let x=Math.max(1,left-1); x<Math.min(W-1,left+5); x++) {
        const t=terr[y*W+x];
        if (t===T.HILLS) {
          const st = R.oreStoneAt(x,y,terr);
          if (st && st.stone._native) {
            const sx = st.wx-(st.stone.width>>1), sy = st.wy-st.stone.height;
            if (sx < (left+4)*32 && sx+st.stone.width>left*32 && sy<(top+4)*32 && st.wy>top*32) trees.push(st);
          }
        } else if (x>=left && x<left+4 && y>=top && y<top+4 &&
            (t===T.FERTILE || t===T.GOLDORE || t===T.PEBBLES) && !Assets.terrainImg(t,0)) {
          let set=Sprites.terrain[t], slot=(x*7+y*13)%set.length;
          if (t===T.FERTILE) {
            let count = -1;
            for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++) if (terr[(y+j)*W+x+i]===t) count++;
            set=count===8 ? Sprites.terrainFull[t] : R.denseEdge(x,y,count) ? Sprites.terrainMed[t] : set;
            const h=(x*73856093 ^ y*19349663)>>>0;
            slot=((h^(h>>>13))>>>0)%set.length;
          }
          if (set[slot]._native) layers.push([set[slot]._native,x*32,y*32]);
        }
      }
    }
    if (!layers.length && !trees.length) return null;
    canvas = this.pool.pop();
    if (!canvas) { canvas=document.createElement('canvas'); canvas.width=canvas.height=256; }
    g=canvas.getContext('2d');
    g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,256,256);
    g.setTransform(2,0,0,2,-left*64,-top*64);
    g.imageSmoothingEnabled=false;
    for (const [art,x,y] of layers) g.drawImage(art,x,y,32,32);
    // Cut out the actual tree silhouettes in the bake's foot order. Leave
    // the original trees, including their tint, to show through the holes.
    if (R._stampMode()) {
      for(let y=Math.max(1,top-1);y<Math.min(CFG.H-1,top+6);y++) {
        for(let x=Math.max(1,left-1);x<Math.min(W-1,left+5);x++) {
          const i=y*W+x;
          if(terr[i]===T.FOREST && !R.burningAt(i)) trees.push(...R.forestLayoutAt(x,y,terr,false,true));
          if(terr[i]===T.RUIN && R.snagAt(i)) trees.push(...R.snagLayoutAt(x,y,terr));
        }
      }
    }
    trees.sort((a,b)=>a.wy-b.wy || a.wx-b.wx);
    for (const t of trees) {
      if(t.stone) {
        const art=t.stone;
        g.globalCompositeOperation='source-over';
        g.drawImage(art._native,t.wx-(art.width>>1),t.wy-art.height,art.width,art.height);
      } else {
        g.globalCompositeOperation='destination-out';
        R._stampOne(g,t,null);
      }
    }
    g.globalCompositeOperation='source-over';
    return {canvas,x:left*32,y:top*32};
  }
};
