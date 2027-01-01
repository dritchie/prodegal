import fs from 'node:fs'
import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {reedSet} from './millet.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const samples=[checked('reedCross',reedSet(false)),checked('reedGrain',reedSet(true))]
for(const [j,set] of samples.entries()){
 assert.equal(set.ids.size,256)
 for(const g of set.results){
  const [terrain,paint,layer]=g.images
  const {id,j:k,src}=g.lineage.signals[0]
  const brush=bank[id][k]
  assert.equal(brush.form,'traceFlow')
  assert.equal(brush.inputs.flow,src+'.velocity')
  assert.equal(bank[id][src].form,'fluid')
  assert.equal(paint.field.channel,'value')
  assert.equal(layer.mask.channel,'coverage')
  assert.deepEqual(paint.field.source,layer.mask.source)
  assert.deepEqual(terrain.field,paint.field.source.field)
  const river=paint.field.source.flow
  assert.equal(river.b.op,j?'curl':'gradient')
  assert.equal(river.b.flowBoundary,'frame')
  assert.deepEqual(terrain.field.b,river.b.field)
  assert.equal(terrain.field.b.op,'physarum')
  assert.deepEqual(terrain.field.b.flow,river.a)
  assert.equal(river.a.source.seed,bank[id][src].params.seed)
 }
}
for(const [i,g] of samples[0].results.entries()){
 const q=samples[1].results[i]
 for(const input of [g.images[1].field,g.images[2].mask])input.source.flow.b.op='curl'
 g.lineage.mode='along'
 g.lineage.forms=g.lineage.forms.map(k=>k==='gradient'?'curl':k)
 g.lineage.edges=g.lineage.edges.map(s=>s.replace('gradient','curl'))
 assert.deepEqual(g,q)
}
console.log('Verified 64 different keeper pairs and 128 native draws, with motion rotated in one current')
