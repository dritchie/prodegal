import fs from 'node:fs'
import assert from 'node:assert/strict'
import {tidalSet} from './tidal-lines.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const root='../../dist/atelier/runs/'
function verify(steer,name){
 const seen=new Set(),palettes=new Set()
 const draws=tidalSet(steer).map((g,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const saved=JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json'))
  assert.deepEqual(JSON.parse(JSON.stringify(g)),saved)
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(saved)
  const {signals,parents}=saved.lineage
  assert.equal(new Set(parents).size,5)
  assert.deepEqual(signals.map(x=>x.id),parents)
  for(const id of parents){assert(!seen.has(id));seen.add(id)}
  palettes.add(g.colorPalette.latents.join())
  const [base,ink,{mask}]=saved.images
  assert.equal(base.field.op,'julia')
  assert.equal(ink.field.op,'threshold')
  assert.equal(ink.field.a.a.op,'distanceTransform')
  assert.deepEqual(ink.field.a.a.a,base.field)
  assert.deepEqual(mask.b.a,ink.field)
  const path=mask.a.source
  assert.equal(path.op,'traceFlow')
  assert.equal(path.field.symmetry.mode,'hyperbolic')
  assert.equal(path.field.a.op,'difference')
  if(steer){
   assert.equal(path.flow.op,'add')
   assert.equal(path.flow.b.op,'curl')
   assert.equal(path.flow.b.flowBoundary,'frame')
   assert.deepEqual(path.flow.b.field,ink.field)
   path.flow=path.flow.a
  }
  assert.equal(path.flow.source.op,'fluid')
  for(const k of ['mode','forms','edges'])delete saved.lineage[k]
  return saved
 })
 assert.equal(seen.size,320)
 assert.equal(palettes.size,64)
 return draws
}
assert.deepEqual(verify(false,'tidalFree'),verify(true,'tidalCoast'))
console.log('64 identical inputs, 320 distinct donors. The only change is steering by the distance field.')
if(process.argv.includes('--scatter')){
 const samples=tidalSet(false,true)
 for(const [i,g] of samples.entries()){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const file=name=>JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json'))
  const old=file('tidalFree'),fresh=file('tidalScatter')
  assert.deepEqual(JSON.parse(JSON.stringify(g)),fresh)
  audit(fresh.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(fresh)
  assert.deepEqual(fresh.lineage.parents,old.lineage.parents)
  assert.deepEqual(fresh.colorPalette.latents,old.colorPalette.latents)
  const [paper,light,{mask}]=fresh.images
  assert.deepEqual(light.field,old.images[0].field)
  assert.deepEqual(paper.field.b,old.images[1].field)
  assert.deepEqual(paper.field.a,old.images[2].mask.a)
  assert.equal(mask.source.op,'stipplePattern')
  assert.deepEqual(mask.source.field.a,light.field)
 }
 console.log('64 matched trace patterns, bright areas and Julia sources. Single stipple mask.')
}
