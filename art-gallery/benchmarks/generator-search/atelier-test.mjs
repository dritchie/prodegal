import assert from 'node:assert/strict'
import {compose} from './atelier.mjs'
// Only unary rewrites, a single independent noise driver, and an optional
// geometric envelope. No readers, repeated branches or image blends.
for(const revision of [1175,1176,1177,1178,1179])for(let seed=702000;seed<703024;seed++){
 const g=compose(seed,revision)
 assert.deepEqual(g,compose(seed,revision))
 assert.equal(g.layers.length,1)
 assert(!g.images&&!g.pipeline&&!g.layers[0].mask&&!g.layers[0].pipeline)
 const f=g.layers[0].field,warp=["threshold","ridge"].includes(f.op)?f.a:f
 assert.equal(warp.op,'warp')
 assert.equal(warp.b.op,'fbm')
 let source=warp.a
 if(source.op==='multiply'){
  assert.equal(source.b.op,'shapes')
  source=source.a
 }
 if(source.op==='ridge')source=source.a
 assert(['waves','cells','fbm'].includes(source.op))
 assert(!source.a&&!source.b&&source.seed!==warp.b.seed)
}

import {initial} from './studio.mjs'
for(const layout of 'delta orbit rift tide eclipse fan pool allover rosette lattice grain'.split(' ')){
 for(const finish of ['plain','ridge','ink','cut','relief']){
  for(let seed=702000;seed<702016;seed++){
   const g=compose(seed,1183,{...initial,layouts:[layout],finishes:[finish]})
   assert.equal(g.layers.length,1)
   const l=g.layers[0]
   assert(!l.mask&&!l.alpha&&!l.pipeline&&!g.pipeline&&!g.images)
   const w=['ridge','threshold'].includes(l.field.op)?l.field.a:l.field
   assert.equal(w.op,'warp')
   assert.equal(w.b.op,'fbm')
   let f=w.a
   if(f.op==='multiply'){
    assert.equal(f.b.op,'shapes')
    f=f.a
   }
   if(f.op==='ridge')f=f.a
   assert(['fbm','cells','waves'].includes(f.op)&&f.seed!==w.b.seed)
  }
 }
}

for(const revision of [1192,1193])for(let i=0;i<64;i++){
 const g=compose(702000+i,revision)
 if(i%16>=4)assert.deepEqual(g,compose(702000+i,1191))
 else {
  const w=g.layers[0].field
  assert.equal(w.a.op,i%16<2?'branches':'cells')
  assert.equal(w.b.op,'fbm')
  assert(!w.a.driver&&!w.a.flow&&!g.layers[0].mask&&g.layers.length===1)
 }
}

for(let seed=702000;seed<702256;seed++){
 const g=compose(seed,1207)
 if(![0,1,3,7].includes(seed%16)){assert.deepEqual(g,compose(seed,1206));continue}
 const w=g.layers[0].field
 assert(g.layers.length===1&&!g.layers[0].mask&&!g.symmetry)
 assert.equal(w.op,'warp')
 assert.equal(w.a.op,'multiply')
 if(seed%16<2){
  assert.equal(w.a.a.op,'branches')
  assert.equal(w.a.b.op,'shapes')
 }else{
  assert.equal(w.a.a.a.op,'shapes')
  assert.equal(w.a.b.a.op,'fbm')
  assert.notEqual(w.a.b.a.seed,w.b.seed)
 }
}

// New color sampling must leave the graph and its spatial random stream intact.
import {paletteFromLatents} from '../../dist/continuous-palette.js'
const ramps=new Set()
for(let seed=702000;seed<702256;seed++){
 const g=compose(seed,1212),old=compose(seed,1211),l=g.layers[0],p=g.colorPalette
 assert.deepEqual(g,compose(seed,1212))
 assert.deepEqual(p,paletteFromLatents(p.latents))
 assert.equal(l.colors.length,5)
 if(l.treatment==='ink'||seed%16<2){
  assert.equal(l.colors[0],p.ground)
  assert.equal(l.colors[4],p.accent)
 }else assert.deepEqual(l.colors,p.colors)
 ramps.add(l.colors.join())
 delete g.colorPalette
 for(const layer of [l,old.layers[0]]){delete layer.colors;delete layer.palette}
 assert.deepEqual(g,old)
}
assert.equal(ramps.size,256)

for(let seed=702000;seed<702128;seed++){
 const g=compose(seed,1214),before=compose(seed,1213)
 assert.deepEqual(g.colorPalette,before.colorPalette)
 if(![4,5,6].includes(seed%8)){assert.deepEqual(g,before);continue}
 const [l]=g.layers
 assert.equal(l.treatment,'relief')
 assert.equal(l.field.op,['fold','patternChannel','gabor'][seed%8-4])
 assert(g.layers.length===1&&!l.mask&&!l.pipeline&&!l.alpha)
 if(seed%8===5){
  assert.equal(l.field.source.op,'traceFlow')
  assert.equal(l.field.source.flow.op,'curl')
  assert.equal(l.field.source.field.op,'shapes')
  assert.equal(l.field.source.flow.field.op,'fbm')
 }
}

for(let i=0;i<64;i++){
 const g=compose(702000+i,1216)
 const l=g.layers[0]
 assert.equal(g.layers.length,1)
 if(i%8===4)assert(g.symmetry.zoom>Math.SQRT2)
 if(i%8===6)assert(!l.field.flow&&l.field.driver.shape==='band')
 if(i%16===13){
  assert.equal(l.field.a.source.flow.field.shape,'band')
  assert.equal(l.field.b.shape,'circle')
  assert.equal(l.field.a.source.field.op,'constant')
 }
}

import {distinct,crossSlots} from './atelier-cross.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const cells={op:'cells',seed:1}
for(const hidden of [{op:'warp',a:cells},{op:'patternChannel',source:{op:'traceFlow',field:{...cells,seed:2}}},{mask:{op:'invert',a:cells}}]){
 assert.throws(()=>distinct(cells,hidden),/Shared hybrid/)
}
for(let seed=702000;seed<702256;seed++){
 const g=compose(seed,1220)
 if(!crossSlots.includes(seed%16)){assert.deepEqual(g,compose(seed,1219));continue}
 assert.deepEqual(g,compose(seed,1220))
 assertDistinctBlends(g)
 validateProgram(g)
 assert(g.colorPalette.latents.length===12)
 if(g.version===3){
  const n=g.graph.nodes[g.graph.root]
  assert.equal(n.method,'relief')
  distinct(g.graph.nodes[n.a].genome.layers,g.graph.nodes[n.b].genome.layers)
 }else if(g.lineage.strategy==='Transform chip'){
  assert.equal(g.layers[0].field.op,'warp')
  assert.equal(g.layers[0].field.a.op,'gabor')
  assert.deepEqual(g.colorPalette,compose(seed,1219).colorPalette)
 }else assert(['difference','advect'].includes(g.layers[0].field.op))
}

const rotated=new Set()
for(let v=1223;v<1227;v++){
 const current=new Set()
 for(let i=0;i<64;i++){
  const seed=702000+i+(i>=32?(v-1178)*64:0)
  const g=compose(seed,v)
  if(![11,15].includes(i%16)){assert(!g.lineage);continue}
  current.add(g.lineage.donor)
  assertDistinctBlends(g)
  validateProgram(g)
  if(i%16===15){
   const mate=compose(seed-4,v)
   assert.equal(g.lineage.donor,mate.lineage.donor)
   assert.equal(g.lineage.partnerSeed,mate.lineage.partnerSeed)
   assert.deepEqual(g.colorPalette,mate.colorPalette)
   assert.deepEqual(g.layers[0].field.a,mate.layers[0].field.a)
   assert.deepEqual(g.layers[0].field.b,mate.layers[0].field.flow.field)
  }
 }
 assert.equal(current.size,4)
 current.forEach(id=>rotated.add(id))
}
assert.equal(rotated.size,16)

for(let seed=702000;seed<702128;seed++){
 const slot=seed%16,g=compose(seed,1237)
 if(![1,2,4].includes(slot))continue
 assert.deepEqual(g.colorPalette,compose(seed,1236).colorPalette)
 assertDistinctBlends(g)
 validateProgram(g)
 const w=g.layers[0].field
 assert.equal(w.op,'warp')
 assert.equal(w.b.op,'fbm')
 assert.equal(g.layers.length,1)
 if(slot!==2){
  assert.equal(w.a.op,'multiply')
  distinct(w.a.a,w.a.b)
 }
 const field=slot===2?w.a:slot===4?w.a.a.a:w.a.a
 assert.equal(field.a.a.op,'cells')
 assert.equal(field.a.a.distanceMode,'boundaries')
}

for(let seed=702000;seed<702064;seed++){
 const g=compose(seed,1251)
 validateProgram(g)
 assertDistinctBlends(g)
 const k=seed%16
 if(![4,7,13].includes(k))continue
 const f=g.layers[0].field
 assert.equal(g.layers.length,1)
 if(k===7){
  distinct(f.a,f.b)
  assert.equal(f.a.a.op,'ridged')
  assert.equal(f.b.op,'waves')
 }else assert.equal(f.a.op,'waves')
 assert.equal((k===7?f.a:f).warps[0].type,'bend')
 assert.deepEqual(g.colorPalette,compose(seed,1250).colorPalette)
}

for(let seed=702000;seed<702128;seed++){
 const g=compose(seed,1265),l=g.layers[0]
 validateProgram(g)
 assertDistinctBlends(g)
 assert.deepEqual(g.colorPalette,compose(seed,1264).colorPalette)
 if(seed%16===13){
  assert.equal(l.colors[2],g.colorPalette.accent)
  assert.equal(l.field.op,'threshold')
  assert.equal(l.field.a.a.op,'fbm')
  distinct(l.field.a.a,l.field.a.b)
  assert(!g.symmetry&&!l.mask&&g.layers.length===1)
 }
 if(seed%16===7)assert.deepEqual(g,compose(seed,1264))
}

for(let seed=702013;seed<702525;seed+=16){
 const g=compose(seed,1279),l=g.layers[0],w=l.field
 assert.deepEqual(g.colorPalette,compose(seed,1278).colorPalette)
 assert.deepEqual(l.colors,g.colorPalette.colors)
 assert.equal(w.op,'warp')
 distinct(w.a,w.b)
 distinct(w.a.a,w.a.b)
 assert.equal(w.a.a.a.op,'fbm')
 assert.equal(w.a.b.shape,seed%32===13?'band':'circle')
 assert.equal(l.treatment,'applyPalette')
 validateProgram(g)
 assertDistinctBlends(g)
}

import {allocation} from './studio.mjs'
for(const revision of [1294,1298]){
 const routes={arc:0,open:0,legacy:0}
 for(let i=0;i<64;i++){
  const seed=702000+i+(i>=32?(revision-1178)*64:0)
  const route=allocation(seed,revision)
  routes[route]++
  const g=compose(seed,revision)
  validateProgram(g)
  assertDistinctBlends(g)
  assert.equal(g.colorPalette.latents.length,12)
  if(route==='arc'){
   assert.equal(g.layers[0].field.a.profile,'bands')
   assert.equal(g.layers[0].field.warps.length,1)
   assert.equal(g.layers[0].treatment,'relief')
  }
  if(route!=='legacy')assert.equal(allocation(seed,revision+4),'legacy')
 }
 assert.deepEqual(routes,{arc:4,open:12,legacy:48})
}

for(let seed=702000;seed<702128;seed++){
 if(allocation(seed,1308)!=='arc')continue
 const g=compose(seed,1308),l=g.layers[0]
 assert.equal(l.field.op,'terrace')
 assert.equal(l.field.a.op,'warp')
 distinct(l.field.a.a,l.field.a.b)
 assert.equal(g.layers.length,1)
 assert(l.colors.includes(g.colorPalette.accent))
 assert.deepEqual(g.colorPalette,compose(seed,1307).colorPalette)
 validateProgram(g)
 assertDistinctBlends(g)
}

for(let seed=702000;seed<702128;seed++){
 if(![3,13].includes((seed-702000)%32))continue
 const g=compose(seed,1323),l=g.layers[0]
 validateProgram(g)
 assertDistinctBlends(g)
 assert.equal(l.treatment,'contours')
 assert.equal(l.field.a.op,'warp')
 distinct(l.field.a.a,l.field.a.b)
 assert.equal(l.colors[0],g.colorPalette.ground)
 assert.equal(l.colors[4],g.colorPalette.accent)
 assert.equal(l.field.outputMin*l.lineFrequency,.5)
 assert.deepEqual(g.colorPalette,compose(seed,1322).colorPalette)
}
