import assert from 'node:assert/strict'
import fs from 'node:fs'
import {mirrorSet} from './plumage.mjs'
import {shaleSet} from './shale.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
const root='../../dist/atelier/runs/'
for(const [name,make] of [
 ['turnClamp',()=>mirrorSet(false)],['turnMirror',()=>mirrorSet(true)],['turnDirect',()=>mirrorSet('direct')],
 ['shaleCore',()=>shaleSet(false)],['shaleCut',()=>shaleSet(true)],
 ['shaleBed',()=>shaleSet(true,true)],['shaleSlope',()=>shaleSet(true,true,true)]
]){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const batch=make(),palettes=new Set(),used=new Set()
 assert.equal(batch.length,64)
 batch.forEach((g,i)=>{
  validateProgram(g)
  assertDistinctBlends(g)
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json')))
  if(i%16===0)used.clear()
  for(const {id} of g.lineage.signals){assert(!used.has(id));used.add(id)}
  const chain=g.lineage.forms.map(form=>({form,inputs:{}}))
  audit(chain)
  const mask=g.images[2].mask
  const stone=name.startsWith('shale')
  for(const op of stone?['fracture','distanceTransform','relief','fbm','terrace']:['traceFlow','gradient','glaze','fbm']){
   assert.throws(()=>audit([...chain,{form:op,inputs:{}},{form:'artworkChannel',inputs:{}}]),/duplicate producer/)
  }
  if(stone){
   assert(g.lineage.share>=.076&&g.lineage.share<.208)
   assert.equal(g.images[1].normalBoundary,'frame')
   if(name!=='shaleCore')assert.deepEqual(mask.a.a.b.a,g.images[1].field)
   if(name==='shaleSlope'){
    assert.equal(mask.a.a.a.op,'multiply')
    assert.deepEqual(mask.a.a.a.a,mask.a.a.a.b)
    assert.equal(chain.filter(n=>n.form==='distanceTransform').length,1)
   }
  }else if(name==='turnDirect'){
   assert.equal(mask.symmetry.scalarBoundary,'mirror')
   assert.equal(mask.symmetry.angle,Math.PI/4)
  }
  palettes.add(g.colorPalette.latents.join())
 })
 assert.equal(palettes.size,64)
 console.log(name,'replayed',batch.length)
}
