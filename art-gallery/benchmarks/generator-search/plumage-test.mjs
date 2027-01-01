// Run after rendering the matched comparisons in Branching light.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {featherSet} from './plumage.mjs'
import {frondSet} from './frond.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const root='../../dist/atelier/runs/'
const read=(folder,i)=>JSON.parse(fs.readFileSync(root+folder+'/'+String(i).padStart(2,'0')+'.json'))
for(const [name,make] of [
 ['featherLate',()=>featherSet(false)],['featherEarly',()=>featherSet(true)],
 ['featherInside',()=>featherSet(false,true)],['frondFree',()=>frondSet(false)],
 ['frondLean',()=>frondSet(true)],['estuary',()=>frondSet(true,true)]
]){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const batch=make(),palettes=new Set()
 assert.equal(batch.length,64)
 const used=new Set()
 batch.forEach((g,i)=>{
  validateProgram(g)
  assertDistinctBlends(g)
  assert.deepEqual(JSON.parse(JSON.stringify(g)),read(name,i))
  if(i%16===0)used.clear()
  for(const {id} of g.lineage.signals){assert(!used.has(id));used.add(id)}
  const chain=g.lineage.forms.map(form=>({form,inputs:{}}))
  audit(chain)
  for(const op of ['traceFlow','gradient','glaze','fbm']){
   // A second reader, even behind a mask, cannot justify a second operation.
   assert.throws(()=>audit([...chain,{form:op,inputs:{}},{form:'artworkChannel',inputs:{}}]),/duplicate producer/)
  }
  const mask=g.images[2].mask
  if(name==='featherInside'){
   assert(mask.reverse)
   const s=mask.a.symmetry
   assert.notEqual(s.mode,'rotate')
   if(s.angle!==0||s.mode==='dihedral'&&![2,4].includes(s.count)){
    const side=Math.exp(-1.6*mask.amount*Math.exp(-.5*mask.falloff))
    assert(side*Math.SQRT2<.996)
   }
  }
  palettes.add(g.colorPalette.latents.join())
 })
 assert.equal(palettes.size,64)
 console.log(name,'verified',batch.length)
}
