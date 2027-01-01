import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {swaleSet} from './swale.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function checkSwale(g){
 const l=g.lineage
 assert.equal(l.experiment,'swale')
 assert.equal(l.parents.length,1)
 const [paper,ink,top]=renderPrograms(g).images
 assert.equal(ink.normalBoundary,'frame')
 assert.equal(top.mask.op,'linearRemap')
 const pen=top.mask.a.source
 assert.equal(pen.op,'traceFlow')
 assert.equal(pen.flow.op,'directionField')
 assert.deepEqual(pen.flow.field,paper.field)
 assert.deepEqual(pen.field,paper.field)
 if(l.mode==='lit'){
  assert.equal(ink.field.op,'threshold')
  assert.deepEqual(ink.field.a,paper.field)
 }else{
  assert.equal(ink.field.op,'constant')
  assert.equal(ink.field.value,.5)
 }
 audit(l.forms.map(form=>({form,inputs:{}})))
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
}
if(process.argv[2]==='pairs'){
 const [a,b]=[false,true].map(t=>checked(t?'swaleTint':'swaleFlat',swaleSet(t)))
 assert.equal(a.ids.size,64)
 assert.deepEqual(a.ids,b.ids)
 for(const [i,g] of a.results.entries()){
  const h=b.results[i]
  checkSwale(g);checkSwale(h)
  assert.deepEqual(g.lineage.parents,h.lineage.parents)
  assert.deepEqual(g.colorPalette,h.colorPalette)
  const images=structuredClone(h.images)
  images[1].field=g.images[1].field
  assert.deepEqual(images,g.images)
 }
 console.log('64 distinct originals, identical paper, light, palette and pen, with constant or variable ink')
}
