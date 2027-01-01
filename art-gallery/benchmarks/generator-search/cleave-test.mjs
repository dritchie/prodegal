import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {cleaveSet} from './cleave.mjs'
import {auditGallery} from './flock-audit.mjs'
const [a,b]=[false,true].map(t=>checked(t?'cleaveTurn':'cleaveSlide',cleaveSet(t)))
assert.equal(a.ids.size,256)
assert.deepEqual(a.ids,b.ids)
for(const [i,g] of b.results.entries()){
 const before=a.results[i]
 const [ground,ink,cover]=g.images
 const trace=cover.mask.b.source,plate=ground.field
 assert.equal(plate.op,'fracture')
 assert.equal(plate.channel,'region')
 assert.equal(ground.normalBoundary,'frame')
 assert.equal(cover.mask.b.channel,'coverage')
 assert.equal(trace.op,'traceFlow')
 assert.equal(trace.flow.op,'directionField')
 assert.deepEqual(trace.field,ink.field)
 assert.deepEqual(ink.field.a,plate)
 assert.deepEqual(ink.field.b,plate.driver)
 assert.deepEqual(trace.flow.field,plate)
 assert.deepEqual(cover.mask.a.a.a,plate.driver)
 assert.equal(g.lineage.mode,'turn')
 assert.equal(before.lineage.mode,'slide')
 for(const name of g.lineage.forms.filter(t=>t!=='art')){
  const invalid=structuredClone(g)
  invalid.lineage.forms.push(name)
  assert.throws(()=>auditGallery(invalid))
 }
 trace.flow.field=plate.driver
 assert.deepEqual(g.images,before.images)
 assert.deepEqual(g.lineage.signals,before.lineage.signals)
 assert.deepEqual(g.colorPalette,before.colorPalette)
}
console.log('Verified 128 native replays and 256 distinct donors. Only the direction input changes.')
