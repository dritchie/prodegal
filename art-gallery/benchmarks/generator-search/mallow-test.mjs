import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {mallowSet} from './mallow.mjs'
import {renderPrograms} from '../../dist/program-format.js'
import {audit} from './forest.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function checkMallow(g){
 const l=g.lineage
 assert.equal(l.experiment,'mallow')
 assert.equal(new Set(l.parents).size,2)
 const [paper,ink,top]=renderPrograms(g).images
 assert.equal(ink.normalBoundary,'frame')
 assert.equal(top.mask.op,'linearRemap')
 const blend=top.mask.a
 assert.equal(blend.op,'mix')
 const pen=blend.a.source
 assert.equal(pen.op,'traceFlow')
 assert.equal(pen.flow.op,'directionField')
 assert.deepEqual(pen.flow.field,paper.field)
 assert.deepEqual(pen.field,paper.field)
 assert.equal(ink.field.op,'threshold')
 assert.deepEqual(ink.field.a,paper.field)
 let window=blend.b
 if(l.mode==='moving'){
  assert.equal(window.op,'advect')
  assert.deepEqual(window.flow,pen.flow)
  window=window.a
 }
 assert.equal(window.op,'shapes')
 assert.equal(window.shape,l.shape)
 assert.equal(window.profile,l.profile)
 audit(l.forms.map(form=>({form,inputs:{}})))
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
}
if(process.argv[2]==='mallow'){
 const [a,b]=[false,true].map(r=>checked(r?'mallowMoving':'mallowFixed',mallowSet(r)))
 assert.equal(a.ids.size,128)
 assert.deepEqual(a.ids,b.ids)
 for(const [i,g] of a.results.entries()){
  const h=b.results[i]
  checkMallow(g);checkMallow(h)
  assert.deepEqual(g.lineage.signals,h.lineage.signals)
  assert.deepEqual(h.colorPalette,g.colorPalette)
  const images=structuredClone(h.images)
  images[2].mask.a.b=images[2].mask.a.b.a
  assert.deepEqual(images,g.images)
 }
 console.log('128 distinct keeper graphs, identical paper, brush, ink and opening, only motion differs')
}
