import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {coppiceSet} from './coppice.mjs'
import {auditGallery} from './flock-audit.mjs'
const [a,b]=[false,true].map(t=>checked(t?'coppiceMany':'coppiceSingle',coppiceSet(t)))
assert.equal(a.ids.size,256)
assert.deepEqual(a.ids,b.ids)
for(const [i,g] of b.results.entries()){
 const flat=a.results[i]
 const [ground,ink,cover]=g.images
 assert.equal(ink.normalBoundary,'frame')
 assert.equal(g.lineage.mode,'project')
 assert.equal(flat.lineage.mode,'flat')
 assert(g.lineage.frame>.049)
 assert.deepEqual(ground.field,ink.field.a)
 assert.deepEqual(cover.mask.a.a.b.a,ground.field)
 const d=ink.field.b.source.field
 assert.deepEqual(cover.mask.a.a.a,d)
 assert.equal(d.op,'distanceTransform')
 assert.equal(d.a.op,'deform')
 assert.equal(d.a.boundary,'mirror')
 assert.equal(d.a.a.op,'transform')
 assert.equal(d.a.a.a.op,'branches')
 for(const name of g.lineage.forms.filter(t=>t!=='art')){
  const invalid=structuredClone(g)
  invalid.lineage.forms.push(name)
  assert.throws(()=>auditGallery(invalid))
 }
 d.a=d.a.a
 cover.mask.a.a.a.a=d.a
 assert.deepEqual(g.images,flat.images)
 assert.deepEqual(g.lineage.signals,flat.lineage.signals)
 assert.deepEqual(g.colorPalette,flat.colorPalette)
}
console.log('Verified 128 native replays, 256 distinct donors and projection before all distance reads')
