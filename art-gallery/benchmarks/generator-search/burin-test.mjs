import assert from 'node:assert/strict'
import {burinSet} from './burin.mjs'
import {checked} from './air-test.mjs'
import {auditGallery} from './flock-audit.mjs'
const source=checked('sedgeOld'),trial=checked('sedgeTape',burinSet())
assert.equal(trial.ids.size,source.ids.size+64)
for(const [i,g] of trial.results.entries()){
 const old=source.results[i]
 const [base,ink,layer]=g.images
 assert.deepEqual(base,old.images[0])
 assert.deepEqual(g.colorPalette,old.colorPalette)
 assert.deepEqual(g.lineage.parents.slice(0,-1),old.lineage.parents)
 assert.deepEqual(ink.colors,base.colors.slice().reverse())
 assert.equal(ink.treatment,base.treatment==='relief'?'applyPalette':'relief')
 const brush=ink.field.source
 assert.equal(brush.op,'traceFlow')
 assert.equal(brush.flow.op,old.lineage.forms.includes('gradient')?'curl':'gradient')
 assert.deepEqual(brush.flow.field,base.field.b)
 assert.deepEqual(brush.field,base.field.b)
 assert.deepEqual(brush,layer.mask.source)
 assert.equal(layer.mask.channel,'value')
 assert.equal(ink.field.channel,'coverage')
 for(const op of [brush.flow.op,'growth','traceFlow',ink.treatment,base.treatment]){
  const duplicate=structuredClone(g)
  duplicate.lineage.forms.push(op)
  assert.throws(()=>auditGallery(duplicate),/duplicate/)
 }
}
console.log('Verified 64 shared growth signals and 64 independent pens against 128 native images')
