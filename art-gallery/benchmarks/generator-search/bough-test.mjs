import assert from 'node:assert/strict'
import fs from 'node:fs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {boughs,extent} from './boughs.mjs'
import {liveFields} from './live-fields.mjs'
import {colorPortfolio} from './color-balance.mjs'
import {audit} from './forest.mjs'
const batch=boughs(),used=new Set()
assert.deepEqual(batch,boughs())
for(const [i,g] of batch.entries()){
 if(i%16===0)used.clear()
 const {parents,stats,radius,forms}=g.lineage
 for(const id of parents){assert(!used.has(id));used.add(id)}
 assert.equal(parents.length,3)
 audit(forms.map(form=>({form,inputs:{}})))
 const body=g.images[0].field.b.a
 assert.equal(body.op,'invert')
 assert.equal(body.a.a.op,'distanceTransform')
 assert.deepEqual(extent(body.a.a.a,radius),stats)
 assert(stats.near<=.08&&stats.cover<=.31&&stats.cover>=.075)
 if(process.argv.includes('--files')){
  liveFields(g,1398)
  colorPortfolio(g)
  const path='../../dist/atelier/runs/boughStudy/'+String(i).padStart(2,'0')+'.json'
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(fs.readFileSync(path)))
 }
 assertDistinctBlends(g)
}
console.log('Verified 64 skeletons')
