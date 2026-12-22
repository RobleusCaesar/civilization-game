// Compare each world to its own stock roll, before dressing. Include
// diagonal contacts, overlapping start radii and the live terraces.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = ['config','map','tiers','crags'].map(f=>readFileSync(new URL('../js/'+f+'.js',import.meta.url),'utf8'));
const {CFG,MapGen,T} = new Function('const window={},location={search:"?tiers=1"};\n'+src.join('\n')+'\nreturn {CFG,MapGen,T}')();

// a switch, so a world can still be read without them
const shipped=CFG.FORAGE.PATCHES;
CFG.FORAGE.PATCHES=true;

function survey(t, stock, p, a) {
  const w=CFG.W, visited=new Set(), counts=[0,0], food=[0,0,0], sizes=[];
  for(let start=0;start<t.length;start++) {
    if(t[start]!==T.FERTILE || visited.has(start))continue;
    const group=[start], near=[false,false];
    visited.add(start);
    for(const i of group) {
      assert(stock[i]>0);
      food[2]+=stock[i];
      [p,a].forEach(({x,y},k)=>{
        if(Math.hypot(i%w-x,Math.floor(i/w)-y)<=14){food[k]+=stock[i];near[k]=true;}
      });
      for(const off of [-w-1,-w,-w+1,-1,1,w-1,w,w+1]) {
        if(visited.has(i+off)||t[i+off]!==T.FERTILE)continue;
        visited.add(i+off);group.push(i+off);
      }
    }
    // a single bush walled in by water, rock or wood has nowhere to pair up: it may stay alone
    if(group.length>1 || [-1,1,-w,w].some(o=>t[start+o]===T.GRASS))sizes.push(group.length);
    near.forEach((yes,k)=>{if(yes)counts[k]++;});
  }
  function gatherable(start) {
    const q=[start.x+w*start.y], seen=new Set(q);
    let n=0;
    for(const i of q)for(const o of [1,-1,w,-w]){
      const v=i+o, x=v%w, y=Math.floor(v/w);
      if(x<=0||x>=w-1||y<=0||y>=CFG.H-1||seen.has(v))continue;
      seen.add(v);
      if(t[v]===T.FERTILE && Math.hypot(x-start.x,y-start.y)<=14)n++;
      if(![T.WATER,T.MOUNTAIN,T.FOREST,T.HILLS,T.FERTILE,T.CLIFF].includes(t[v]))q.push(v);
    }
    return n;
  }
  return {counts,food,sizes,accessible:[gatherable(p),gatherable(a)]};
}

const scatter=MapGen.scatterForage;
let total=0,large=0,worlds=0;
MapGen.scatterForage=function(t,s,e,p,a,c,seed) {
  const before=survey(t,s,p,a);
  scatter(t,s,e,p,a,c,seed);
  const after=survey(t,s,p,a);
  assert.deepEqual(after.food,before.food,seed+' changed food');
  assert(after.accessible.every((n,i)=>n>=Math.min(CFG.START_RESOURCE.min,before.accessible[i])),
    seed+' lost a reachable food supply');
  assert(after.counts.every((n,k)=>n>=before.counts[k]),seed+' lost a start patch');
  assert(after.sizes.every(n=>n>=2&&n<=8),seed+' field size '+after.sizes);
  total+=after.sizes.length;
  large+=after.sizes.filter(n=>n>6).length;
  worlds++;
};
for(const size of Object.values(CFG.SIZES)) {
  CFG.W=CFG.H=size;
  for(const z of [...Array(32).keys(),193,198,228,247,288,343,870,930,933,1401,1542]){
    const roll=()=>MapGen.generate(String(2000+z),['calm','moderate','hard'][z%3]);
    const a=roll();
    assert.deepEqual(a.resMax,a.resAmount);
    if(!z)assert.deepEqual(a,roll());
  }
}
CFG.W=CFG.H=CFG.SIZES.xlarge;
MapGen.generate('vp-xlarge-22','moderate'); // Delta with an isolated food island
assert(worlds>=96 && total>400 && large<total*.02);
console.log(worlds+' worlds, '+total+' patches, '+large+' over six. Food and farm sites protected.');
// Switched off, no world is touched.
CFG.FORAGE.PATCHES=false;
const n0=worlds;MapGen.generate('2001','hard');assert.equal(worlds,n0);
console.log('The live game ships them '+(shipped?'on':'off')+'.');
