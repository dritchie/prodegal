import assert from 'node:assert/strict'
import fs from 'node:fs'
import {emberSet} from './embers.mjs'
import {tensionSet} from './tension.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {evaluateArtworkChannel} from '../../dist/hybrid-renderer.js'
const root='../../dist/atelier/runs/'
for(const [name,make] of [
 ['emberDust',()=>emberSet(false)],['emberLight',()=>emberSet(true)],
 ['tenseWind',()=>tensionSet(false)],['tenseTurn',()=>tensionSet(true)],
 ['tenseSpan',()=>tensionSet(true,true)],['tensePaper',()=>tensionSet(true,false,true)]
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
  const mask=g.images[2].mask
  if(name.startsWith('ember')){
   assert.deepEqual(g.images[0].field,g.images[1].field)
   if(name==='emberLight'){
    const gate=mask.source.field,pale=g.colorPalette.pale
    const src=pale?gate.a.a:gate.a
    assert.deepEqual(src.artwork.images,[g.images[0]])
    const a=evaluateArtworkChannel(src.artwork,src.channel,192,{nativeResolution:true})
    let s=0
    for(const v of a)s+=1/(1+Math.exp(-gate.sharpness*((pale?1-v:v)-gate.amount)))
    assert(Math.abs(s/a.length-g.lineage.target)<.00005)
   }
  }else{
   const span=name==='tenseSpan',print=name==='tensePaper'
   const lines=span?mask:mask.a
   if(span)assert.deepEqual(g.images[1].field.a.a,lines.initialContours)
   else assert.deepEqual(g.images[1].field,lines)
   assert.equal(lines.initialContours.channel,undefined)
   assert.equal(lines.initialContours.op,'fracture')
   const paper=g.images[0].field
   if(print){
    assert.deepEqual(paper.a.a,paper.a.b)
    assert.deepEqual(paper.b.a.source.flow,lines.flow)
    assert.equal(g.pipeline[0].op,'soften')
   }
   assert.deepEqual(lines.driver,print?paper.a.a.a:paper.a)
   if(name!=='tenseWind')assert.deepEqual(lines.driver,lines.flow.field)
  }
  palettes.add(g.colorPalette.latents.join())
 })
 assert.equal(palettes.size,64)
 console.log('Native draw programs and shared inputs verified',name,batch.length)
}
