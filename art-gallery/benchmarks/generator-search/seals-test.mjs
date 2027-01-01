import assert from 'node:assert/strict'
import fs from 'node:fs'
import {sealSet} from './seals.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
const root='../../dist/atelier/runs/'
for(const [name,make] of [
 ['sealGrid',()=>sealSet(false)],['sealLens',()=>sealSet(true)],['sealDye',()=>sealSet(true,true)]
]){
 const used=new Set(),palettes=new Set(),batch=make()
 assert.equal(batch.length,64)
 batch.forEach((g,i)=>{
  assert(!fs.existsSync(root+'STOP'))
  validateProgram(g)
  assertDistinctBlends(g)
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json')))
  if(i%16===0)used.clear()
  for(const {id} of g.lineage.signals){assert(!used.has(id));used.add(id)}
  const chain=g.lineage.forms.map(form=>({form,inputs:{}}))
  audit(chain)
  for(const {form} of chain){
   if(form==='art')continue
   assert.throws(()=>audit([...chain,{form,inputs:{}},{form:'artworkChannel',inputs:{}}]),/duplicate producer/)
  }
  const {mask}=g.images[2],sheet=g.images[1].field.a
  assert.deepEqual(mask.b.a,sheet)
  if(name==='sealGrid')assert.equal(sheet.op,'transform')
  else{
   assert.equal(sheet.op,'deform')
   assert.equal(sheet.a.op,'transform')
  }
  if(name==='sealDye'){
   assert.deepEqual(g.images[0].field.a.b.a.a,sheet)
   assert.deepEqual(g.images[0].field.a.a,mask.a.a)
  }else assert.deepEqual(g.images[0].field,mask.a.a)
  palettes.add(g.colorPalette.latents.join())
 })
 assert.equal(palettes.size,64)
 console.log('Native draw programs and shared inputs verified',name,batch.length)
}
