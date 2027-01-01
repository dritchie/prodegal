import assert from 'node:assert/strict'
import {soundingSet} from './soundings.mjs'
import {checked} from './air-test.mjs'
import {combine} from './islets.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {auditGallery} from './flock-audit.mjs'
export function verifySounding(g){
 const [ground,ink,top]=g.images
 const {plan,width,mode,parents,signals}=g.lineage
 assert.equal(new Set(parents).size,2)
 assert.deepEqual(parents,signals.map(s=>s.id))
 assert.equal(g.colorPalette.latents.length,12)
 assert.equal(g.colorPalette.design,'soundings')
 assert.equal(ground.normalBoundary,'frame')
 const d=top.mask.a.a,pen=ink.field.b.source
 assert.equal(top.mask.op,'invert')
 assert.equal(top.mask.a.op,'threshold')
 assert.equal(d.op,'distanceTransform')
 assert.deepEqual(ink.field.a,pen.field)
 assert.equal(pen.op,'traceFlow')
 assert.equal(pen.flow.op,'curl')
 assert.deepEqual(pen.flow.field,d)
 if(mode==='tree'){
  assert.equal(top.mask.a.amount,width)
  assert.equal(d.a.op,'branches')
  assert.deepEqual([d.a.startX,d.a.startY],plan.start)
  assert.deepEqual(d.a.driver.a,pen.field)
  assert.deepEqual(d.a.flow.field,ground.field)
 }else{
  assert.equal(mode,'shore')
  assert.equal(top.mask.a.amount,0)
  assert.deepEqual(d.a,pen.field)
  assert.equal(d.threshold,plan.level)
 }
 auditGallery(g)
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
}
if(process.argv[2]==='matched'){
 const [left,right]=[false,true].map(tree=>checked(tree?'soundingsTree':'soundingsShore',soundingSet(tree)))
 for(const batch of [left,right]){
  assert.equal(batch.ids.size,96)
  for(const [i,g] of batch.results.entries()){
   verifySounding(g)
   if(i%2)assert.deepEqual(g.lineage.signals[1],batch.results[i-1].lineage.signals[1])
  }
 }
 for(const [i,a] of left.results.entries()){
  const b=right.results[i]
  for(const key of ['plan','width','signals','seed'])assert.deepEqual(a.lineage[key],b.lineage[key])
  assert.deepEqual(a.colorPalette,b.colorPalette)
  assert.deepEqual(a.images[0],b.images[0])
  const pen=g=>({...g.images[1].field.b.source,flow:null})
  assert.deepEqual(pen(a),pen(b))
 }
 const signal=form=>({port:'0.field',nodes:[{form,params:{},inputs:{}}]})
 assert.equal(combine(signal('fbm'),signal('fbm')),undefined)
 assert.equal(combine(signal('mix/vector'),signal('fbm')),undefined)
 console.log('Verified 64 native pairs with 32 repeated subjects, 64 separate grounds, same pens, colors and layouts.')
}
