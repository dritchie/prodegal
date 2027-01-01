import fs from 'node:fs'
import assert from 'node:assert/strict'
import {placements} from './placement.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const batch=placements()
assert.deepEqual(batch,placements())
assert.equal(batch.length,64)
const ids=new Set(batch.flatMap(([a])=>a.lineage.parents))
assert.equal(ids.size,128)
for(const [i,pair] of batch.entries()){
 const [aligned,turned]=pair
 assert.equal(aligned.lineage.mode,'aligned')
 assert.equal(turned.lineage.mode,'turned')
 for(const [k,g] of pair.entries()){
  const dir='../../dist/atelier/runs/'+(k?'placeTurned':'placeAligned')
  const saved=JSON.parse(fs.readFileSync(dir+'/'+String(i).padStart(2,'0')+'.json'))
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(saved)
  const a=saved.images[0],b=g.images[0]
  assert.deepEqual(a.field,JSON.parse(JSON.stringify(b.field)))
  assert.deepEqual(saved.colorPalette.latents,g.colorPalette.latents)
  assert.equal(a.normalBoundary,b.normalBoundary)
 }
}
console.log('64 native pairs checked')
