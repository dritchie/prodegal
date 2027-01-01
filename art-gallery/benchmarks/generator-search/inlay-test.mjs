import assert from 'node:assert/strict'
import {inlaySet} from './inlay.mjs'
import {muntinSet} from './muntin.mjs'
import {briarSet} from './briar.mjs'
import {checked} from './air-test.mjs'
import {auditGallery} from './flock-audit.mjs'
import {field,context} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
function paired(left,right,build,donors,check){
 const before=checked(left,build(false))
 const after=checked(right,build(true))
 assert.equal(before.ids.size,donors*64)
 assert.deepEqual(before.ids,after.ids)
 for(const [i,g] of after.results.entries()){
  const a=before.results[i]
  assert.deepEqual(g.colorPalette,a.colorPalette)
  assert.deepEqual(g.lineage.parents,a.lineage.parents)
  assert.deepEqual(g.lineage.signals,a.lineage.signals)
  for(const name of g.lineage.forms){
   if(name==='art')continue
   const dup=structuredClone(g)
   dup.lineage.forms.unshift(name)
   if(dup.lineage.structure)dup.lineage.structure.unshift({form:name,inputs:{}})
   assert.throws(()=>auditGallery(dup))
  }
  check(g,a)
  assert.deepEqual(g.images,a.images)
  assert.deepEqual(g.graph,a.graph)
 }
 console.log('Verified',left,right,after.ids.size,'distinct donors and 128 native replays')
}
if(process.argv[2]==='inlay'){
 paired('inlayOpen','inlayJoint',inlaySet,4,(g,a)=>{
  for(const q of [g,a]){
   const e=renderPrograms(q).images[2].mask
   const heights=field(e.a,{...context(192),nativeResolution:true})
   const share=heights.filter(x=>x>e.amount).length/heights.length
   assert(Math.abs(share-q.lineage.share)<.003)
  }
  const [wash,pen,layer]=g.images
  assert.equal(pen.field.channel,g.lineage.model.channel)
  assert.equal(pen.field.source.field.distanceMode,g.lineage.model.mode)
  assert.deepEqual(layer.mask.a.a,wash.field)
  assert.deepEqual(layer.mask.a.b,pen.field.source.field)
  assert.equal(layer.mask.a.amount,g.lineage.influence)
  layer.mask.a=layer.mask.a.a
  layer.mask.amount=a.images[2].mask.amount
 })
}else if(process.argv[2]==='muntin'){
 paired('muntinCut','muntinRound',muntinSet,4,(g,a)=>{
  const warp=g.images[0].field
  assert.equal(warp.op,'warp')
  assert.equal(warp.boundary,'mirror')
  assert.equal(warp.a.op,g.lineage.model.kind)
  assert.equal(warp.b.op,'threshold')
  assert.equal(warp.b.a.op,'invert')
  assert.equal(warp.b.a.a.op,'distanceTransform')
  assert.equal(warp.b.a.a.a.op,'tiles')
  warp.b=warp.b.a.a.a
 })
}else if(process.argv[2]==='briar'){
 paired('briarAcross','briarAlong',briarSet,7,(g,a)=>{
  const parts=g.graph.nodes
  const read=key=>parts[key].genome.images[0].field
  const mark=read('aa'),paper=read('ab'),surface=read('b')
  assert.equal(surface.op,'cells')
  assert.equal(paper.a.a.a.op,'branches')
  assert.deepEqual(paper,mark.b)
  assert.deepEqual(paper,mark.a.source.field)
  assert.deepEqual(surface,a.graph.nodes.aa.genome.images[0].field.a.source.field)
  mark.a.source.field=surface
 })
}else throw Error('Choose inlay, muntin or briar')
