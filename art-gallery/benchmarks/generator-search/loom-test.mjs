import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {underSet} from './underlight.mjs'
import {silkSet} from './trail-weave.mjs'
import {contourCurves,context} from '../../dist/fields.js'
if(process.argv[2]==='bed'){
 const first=checked('flightNew'),second=checked('flightBed',underSet())
 let kept=0
 for(const [i,g] of first.results.entries()){
  const q=second.results[i],p=g.colorPalette
  if(p.light||p.latents[11]<.095){
   assert.deepEqual(q,g)
   kept++
  }else{
   assert.deepEqual(p.latents,q.colorPalette.latents)
   assert.deepEqual(p.inkColors,q.colorPalette.inkColors)
   assert.equal(p.ground,q.colorPalette.ground)
   p.lch.forEach(([l],j)=>assert(Math.abs(l-q.colorPalette.lch[j][0])<.008))
   for(const k of ['ab','b'])q.graph.nodes[k].genome.images[0].colors=p.colors
   q.colorPalette=p
   q.lineage.colorDesign=g.lineage.colorDesign
   assert.deepEqual(q,g)
  }
 }
 assert.equal(kept,19)
 console.log('Verified 64 native pairs with identical ink and 19 exact controls')
}
if(process.argv[2]==='silk'){
 const first=checked('starBound'),second=checked('silkLine',silkSet())
 assert.equal(second.ids.size,320)
 let n=0
 for(const [i,g] of first.results.entries()){
  const q=second.results[i]
  const density=g.images[1].field.b.source.field
  const height=q.images[1].field,mask=q.images[2].mask
  assert.deepEqual(q.images[0],g.images[0])
  assert.deepEqual(q.colorPalette,g.colorPalette)
  assert.deepEqual({...q.images[1],field:null},{...g.images[1],field:null})
  assert.deepEqual(height.a,density)
  assert.deepEqual(height.b.initialContours.a,density)
  assert.deepEqual(height.b.flow,density.a.a.flow)
  assert.deepEqual(height.b.driver,g.images[0].field)
  assert.deepEqual(mask,{op:'add',a:density,b:height.b})
  assert.equal(height.b.op,'growth')
  assert.equal(height.b.initialContours.op,'isocontour')
  const curves=contourCurves(height.b.initialContours,{...context(900),nativeResolution:true})
  assert(curves.length>0)
  n+=curves.length
 }
 console.log('Verified 64 native pairs with identical pigment, lighting and source motion using',n,'curves')
}
