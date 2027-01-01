import {pairs} from './signal-study.mjs'
import assert from 'node:assert/strict'
const outcomes=new Map()
for(const key of [513902,83217,781100]){
 const batch=pairs(key),parents=new Set()
 assert.equal(batch.length,64)
 assert.equal(new Set(batch.map(([g])=>g.colorPalette.latents.join())).size,64)
 for(const [a,b] of batch){
  assert.deepEqual(a.colorPalette,b.colorPalette)
  assert.deepEqual(a.lineage.signals,b.lineage.signals)
  assert.notEqual(a.lineage.label,b.lineage.label)
  const {mode,label}=a.lineage
  const slot=mode+'/'+label
  outcomes.set(slot,(outcomes.get(slot)??0)+1)
  for(const {id} of a.lineage.signals){
   assert(!parents.has(id));parents.add(id)
  }
  if(a.version===3){
   assert.deepEqual(a.graph.nodes.a,b.graph.nodes.b)
   assert.deepEqual(a.graph.nodes.b,b.graph.nodes.a)
   assert.deepEqual(a.graph.nodes.root,b.graph.nodes.root)
   const [large,small]=a.lineage.signals
   assert(large.broad>.6&&small.broad<.22)
  }else{
   const [late,early]=label==='after paint'?[a,b]:[b,a]
   assert.equal(late.pipeline.length,1)
   assert.equal(early.pipeline.length,0)
   assert.deepEqual(early.images[0].colors,late.images[0].colors)
  }
 }
 assert.equal(parents.size,112)
}
console.log(Object.fromEntries(outcomes))
