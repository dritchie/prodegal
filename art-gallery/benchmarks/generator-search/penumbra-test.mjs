import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {penumbraSet,profile} from './penumbra.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
export function checkLight(g){
 const l=g.lineage,lit=l.mode==='lit'
 const [base,ink,top]=g.images
 const pen=lit?top.mask.a:ink.field,soft=lit?top.mask.b:top.mask
 assert.deepEqual(l.forms.filter(k=>k==='traceFlow'),['traceFlow'])
 assert.equal(l.experiment,'penumbra')
 assert.equal(top.blend,'normal')
 assert.equal(soft.op,'linearRemap')
 assert.equal(soft.a.op,'invert')
 assert.equal(soft.a.a.op,'threshold')
 assert.equal(soft.a.a.a.op,'distanceTransform')
 assert.equal(soft.a.a.a.threshold,l.cut.level)
 if(lit){
  assert.deepEqual(ink.field,soft.a)
  assert.equal(top.mask.op,'multiply')
  assert(soft.outputMin>.06&&soft.outputMin<.22)
 }else assert.equal(soft.outputMin,0)
 assert.equal(pen.source.op,'traceFlow')
 assert.equal(pen.source.flow.op,'directionField')
 assert.deepEqual(pen.source.field,base.field)
 assert.deepEqual(pen.source.flow.field.a,base.field)
 assert.deepEqual(pen.source.flow.field.b,soft.a)
 assert.equal(new Set(l.parents).size,2)
 audit(l.forms.map(form=>({form,inputs:{}})))
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 return pen
}
if(process.argv[2]==='pairs'){
 const [a,b]=[false,true].map(side=>checked(side?'penumbraLit':'penumbraOpen',penumbraSet(side)))
 assert.deepEqual(a.ids,b.ids)
 assert.equal(a.ids.size,128)
 for(const [i,x] of a.results.entries()){
  const y=b.results[i]
  assert.deepEqual(x.images[0],y.images[0])
  assert.deepEqual(x.lineage.signals,y.lineage.signals)
  assert.deepEqual(x.colorPalette,y.colorPalette)
  assert.deepEqual(checkLight(x),checkLight(y))
  assert(Math.max(...x.lineage.cut.gaps)>=8)
 }
 const stripe=Float32Array.from({length:3600},(_,i)=>i%60>=18&&i%60<38?.85:.1)
 assert.deepEqual(profile(stripe,1/3).gaps,[0,0])
 const split=stripe.map((v,i)=>i%60>=26&&i%60<30?.1:v)
 assert.deepEqual(profile(split,16/60).gaps,[60,0])
 for(const form of ['mix','multiply','traceFlow','threshold','invert','distanceTransform']){
  assert.throws(()=>audit([form,form==='mix'?'mix/vector':form].map(form=>({form,inputs:{}}))),/duplicate producer/)
 }
 console.log('64 pairs, identical pen and relief, 128 sources. Tested broken and unbroken stripes.')
}
