import fs from 'node:fs'
import assert from 'node:assert/strict'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
import {contextPairs} from './contexts.mjs'
import {colorPortfolio} from './color-balance.mjs'

const pairs=contextPairs()
assert.equal(pairs.length,64)
assert.deepEqual(contextPairs(),pairs)
const ids=new Set()
for(const [i,pair] of pairs.entries()){
 const [a,b]=pair.map(g=>g.lineage)
 assert.deepEqual(a.slot,b.slot)
 assert.equal(a.parents[0],b.parents[0])
 if(i%16===0)ids.clear()
 for(const id of [...a.parents,b.parents[1]]){
  assert(!ids.has(id))
  ids.add(id)
 }
 assert(a.slot.chain.length>=2)
 assert(a.signals[1].broad>.67&&b.signals[1].broad<.23)
 for(const g of pair){
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(g)
 }
 if(process.argv.includes('--files')){
  const reference=colorPortfolio(pair[i%2])
  for(const [index,g] of pair.entries()){
   const path='../../dist/atelier/runs/'+['contextBroad','contextFine'][index]+'/'+String(i).padStart(2,'0')+'.json'
   const saved=JSON.parse(fs.readFileSync(path))
   assert.deepEqual(saved.images[0].colors,reference.images[0].colors)
   // Compare the complete field and lighting after replay.
   g.images[0].colors=reference.images[0].colors
   assert.deepEqual(saved.images,JSON.parse(JSON.stringify(g.images)))
   assertDistinctBlends(saved)
  }
 }
}
console.log(pairs.length,'pairs across',new Set(pairs.map(p=>p[0].lineage.group)).size,'spatial operators')
