import {tilingPairs} from './tiling.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import assert from 'node:assert/strict'
import {audit} from './forest.mjs'
import fs from 'node:fs'
const batch=tilingPairs()
assert.deepEqual(batch,tilingPairs())
assert.equal(batch.length,64)
const seen=new Set()
for(const [i,pair] of batch.entries()){
 if(i%32===0)seen.clear()
 for(const id of pair[0].lineage.parents){
  assert(!seen.has(id))
  seen.add(id)
 }
 for(const [k,g] of pair.entries()){
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(g)
  const field=g.images[0].field
  assert.equal(field.b.symmetry.mode,'hyperbolic')
  assert.equal(field.a.op,'linearRemap')
  if(process.argv.includes('--files')){
   const file='../../dist/atelier/runs/'+(k?'tileAcross':'tileAlong')+'/'+String(i).padStart(2,'0')+'.json'
   const saved=JSON.parse(fs.readFileSync(file))
   assert.deepEqual(saved.images[0].field,JSON.parse(JSON.stringify(field)))
   assert.deepEqual(saved.colorPalette.latents,g.colorPalette.latents)
   assertDistinctBlends(saved)
  }
 }
}
console.log('Checked 64 deterministic pairs')
