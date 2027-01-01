import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {branching} from './watershed.mjs'
import {dendriteSet} from './dendrites.mjs'
import {context,geometryModel,simulationField} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {audit} from './forest.mjs'
export function checkDendrite(g){
 const l=g.lineage
 assert.equal(l.experiment,'dendrite')
 const [base,light,top]=renderPrograms(g).images
 const water=light.field,mask=top.mask,pen=mask.b.a.source
 assert.equal(mask.op,'multiply')
 assert.equal(water.op,'reaction')
 assert.equal(pen.op,'traceFlow')
 assert.equal(pen.flow.op,'mix')
 assert.equal(pen.flow.a.op,'directionField')
 assert.equal(pen.flow.b.op,'curl')
 assert.deepEqual(base.field,pen.flow.a.field)
 assert.deepEqual(pen.flow.b.field,water)
 assert.deepEqual(pen.field,water)
 assert.deepEqual(mask.a,water)
 const feed=l.mode==='feed'
 const [tree,isles]=feed?[water.feedField,water.seedField]:[water.seedField,water.feedField]
 assert.equal(isles.op,'threshold')
 assert.equal(tree.op,'branches')
 assert.equal(tree.channel,'density')
 assert.deepEqual(tree.driver,base.field)
 assert.equal(new Set(l.parents).size,3)
 const ctx={...context(900),nativeResolution:true}
 const recovered=branching(geometryModel(tree,ctx))
 assert(recovered?.order>=3)
 assert.deepEqual({...l.stats,...recovered},l.stats)
 audit(l.forms.map(form=>({form,inputs:{}})))
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 return {tree,isles,water,pen}
}
if(process.argv[2]==='pairs'){
 const [a,b]=[false,true].map(feed=>checked(feed?'dendriteFeed':'dendriteOrigin',dendriteSet(feed)))
 assert.equal(a.ids.size,192)
 assert.deepEqual(a.ids,b.ids)
 for(const [i,g] of a.results.entries()){
  const h=b.results[i],x=checkDendrite(g),y=checkDendrite(h)
  assert.deepEqual(g.lineage.parents,h.lineage.parents)
  assert.deepEqual(g.colorPalette,h.colorPalette)
  assert.deepEqual(g.images[0],h.images[0])
  assert.deepEqual(x.tree,y.tree)
  assert.deepEqual(x.isles,y.isles)
  const swap=node=>{
   if(!node||typeof node!=='object')return
   if(node.op==='reaction')[node.seedField,node.feedField]=[node.feedField,node.seedField]
   for(const child of Object.values(node))swap(child)
  }
  const reversed=JSON.parse(JSON.stringify(g.images))
  swap(reversed)
  assert.deepEqual(reversed,h.images)
 }
 console.log('Verified 64 paired switches of reaction inputs, 192 source IDs, unchanged mark and color settings')
}
if(process.argv[2]==='coverage'){
 for(const name of process.argv.slice(3)){
  const rows=checked(name).results.map((g,i)=>{
   const {water}=checkDendrite(g)
   const {values}=simulationField(water,{...context(900),nativeResolution:true})
   if(values.every(x=>x===values[0]))console.log('flat',name,i,values[0])
   return [i,values.filter(x=>x>.25).length/values.length,water.feedRate,water.killRate]
  })
  rows.sort((a,b)=>a[1]-b[1])
  if(process.argv.includes('coverage'))console.log('areas',name,JSON.stringify(rows))
  console.log(name,'lower tail',rows.filter(a=>a[1]<.055),'median',rows[32],'max',rows.at(-1))
 }
}
