import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {burdockSet} from './burdock.mjs'
import {renderPrograms} from '../../dist/program-format.js'
import {audit} from './forest.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function checkCut(g){
 const l=g.lineage
 assert.equal(l.experiment,'burdock')
 assert.equal(new Set(l.parents).size,2)
 const [paper,ink,top]=renderPrograms(g).images
 assert.equal(ink.normalBoundary,'frame')
 assert.equal(top.mask.op,'linearRemap')
 const body=ink.field.a
 const cut=l.mode==='cut'
 assert.equal(cut?body.op:top.mask.a.op,cut?'difference':'mix')
 const window=cut?body.b:top.mask.a.b
 const pen=(cut?top.mask.a:top.mask.a.a).source
 assert.equal(pen.op,'traceFlow')
 assert.equal(pen.flow.op,'directionField')
 assert.deepEqual(pen.flow.field,paper.field)
 assert.deepEqual(pen.field,paper.field)
 assert.equal(ink.field.op,'threshold')
 assert.deepEqual(cut?body.a:body,paper.field)
 assert.equal(window.op,'advect')
 assert.deepEqual(window.flow,pen.flow)
 assert.equal(window.a.op,'shapes')
 assert.equal(window.a.shape,l.shape)
 audit(l.forms.map(form=>({form,inputs:{}})))
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
}
if(process.argv[2]==='burdock'){
 const [a,b]=[false,true].map(r=>checked(r?'burdockCut':'burdockScreen',burdockSet(r)))
 assert.equal(a.ids.size,128)
 assert.deepEqual(a.ids,b.ids)
 for(const [i,g] of a.results.entries()){
  const h=b.results[i]
  checkCut(g);checkCut(h)
  assert.deepEqual(g.lineage.signals,h.lineage.signals)
  assert.deepEqual(h.colorPalette,g.colorPalette)
  const images=structuredClone(h.images)
  assert.deepEqual(images[1].field.a.b,g.images[2].mask.a.b)
  images[1].field.a=images[1].field.a.a
  images[2].mask.a={...g.images[2].mask.a,a:images[2].mask.a}
  assert.deepEqual(images,g.images)
 }
 console.log('128 distinct keeper graphs, identical paper, brush, ink, window and illumination')
}
