import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {roleSet} from './radii.mjs'
import {verifyRadius} from './radii-test.mjs'
const [left,right]=['near','far'].map(role=>checked(role==='near'?'radiiNear':'radiiFar',roleSet(role)))
assert.equal(left.ids.size,128)
assert.deepEqual(left.ids,right.ids)
for(const [i,g] of left.results.entries()){
 const h=right.results[i]
 const a=verifyRadius(g),b=verifyRadius(h)
 assert.deepEqual(g.lineage.signals,h.lineage.signals.slice().reverse())
 assert(g.lineage.arc.gap<h.lineage.arc.gap)
 assert.deepEqual(g.lineage.arc,h.lineage.guideArc)
 assert.deepEqual(g.lineage.guideArc,h.lineage.arc)
 assert.deepEqual(a.a.a.a,b.a.b.source.flow.field)
 assert.deepEqual(b.a.a.a,a.a.b.source.flow.field)
 assert.deepEqual(a.b,b.b)
 assert.equal(a.a.amount,b.a.amount)
 assert.deepEqual(g.pipeline,h.pipeline)
 assert.deepEqual(g.colorPalette,h.colorPalette)
 const lighting=t=>({...t.images[0],field:null})
 const pen=t=>({...t.a.b.source,field:null,flow:{...t.a.b.source.flow,field:null}})
 assert.deepEqual(lighting(g),lighting(h))
 assert.deepEqual(pen(a),pen(b))
}
console.log('Verified the 128 donors trade places with pen, light, scale, palette and repetition unchanged.')
