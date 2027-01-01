import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {largestPlate,flintSet} from './flint.mjs'
import {auditGallery} from './flock-audit.mjs'

export function verifyBrush(g){
 const t=g.lineage
 assert.equal(t.kind,'keeper-forest')
 assert.equal(t.experiment,'flint')
 assert.equal(t.groundForm,t.forms[0])
 const q=largestPlate(g)
 assert.equal(q,t.area)
 const [ground,ink,layer]=g.images
 const brush=layer.mask.b.source
 const slide=(q>.5)!==t.opposite
 assert.equal(t.mode,slide?'slide':'turn')
 assert.equal(ground.field.channel,'region')
 assert.equal(ground.normalBoundary,'frame')
 assert.equal(layer.mask.b.channel,'coverage')
 assert.deepEqual(brush.field,ink.field)
 assert.deepEqual(brush.field.a,ground.field)
 assert.deepEqual(brush.field.b,ground.field.driver)
 assert.deepEqual(brush.flow.field,slide?ground.field.driver:ground.field)
 assert(t.edges.includes((slide?'normalize':'fracture')+'>field>directionField'))
 for(const name of t.forms.filter(t=>t!=='art')){
  const invalid=structuredClone(g)
  invalid.lineage.forms.push(name)
  assert.throws(()=>auditGallery(invalid))
 }
}
if(process.argv[2]==='paired'){
 const a=checked('breaksReverse',flintSet(true)),b=checked('breaksFit',flintSet(false))
 assert.equal(a.ids.size,256)
 assert.deepEqual(a.ids,b.ids)
 let count=0
 for(const [i,g] of b.results.entries()){
  const other=a.results[i]
  verifyBrush(g)
  verifyBrush(other)
  assert.equal(g.lineage.area,other.lineage.area)
  assert.notEqual(g.lineage.mode,other.lineage.mode)
  count+=Number(g.lineage.mode==='slide')
  g.images[2].mask.b.source.flow.field=other.images[2].mask.b.source.flow.field
  assert.deepEqual(g.images,other.images)
  assert.deepEqual(g.colorPalette,other.colorPalette)
  assert.deepEqual(g.lineage.parents,other.lineage.parents)
 }
 console.log('128 native brush replays passed. Sweeps',count,'turns',64-count)
}
