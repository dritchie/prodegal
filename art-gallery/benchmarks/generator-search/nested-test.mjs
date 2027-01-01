import assert from 'node:assert/strict'
import fs from 'node:fs'
import {auditNested,nestedBatch} from './nested.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const node=(form,inputs={})=>({form,inputs})
const valid=[node('waves'),node('hybrid/multiscale'),node('hybrid/shade',{a:'1.art'})]
auditNested(valid)
for(const bad of [
 [...valid.slice(0,2),node('hybrid/shade',{a:'0.art'})],
 [...valid.slice(0,2),node('hybrid/multiscale',{a:'1.art'})],
 [node('waves'),node('artworkChannel'),node('waves'),node('hybrid/multiscale'),node('hybrid/shade',{a:'3.art'})],
 [node('fluid'),node('vectorChannel'),node('fluid'),node('hybrid/multiscale'),node('hybrid/shade',{a:'3.art'})],
 [node('waves'),node('hybrid/multiscale',{mask:'@mask'}),valid[2]],
 [node('warp'),node('warp'),node('hybrid/multiscale'),node('hybrid/shade',{a:'2.art'})]
])assert.throws(()=>auditNested(bad))
const left=nestedBatch(false),right=nestedBatch(true)
const colors=new Set(),ids=new Set()
for(const [i,g] of left.entries()){
 if(i%16===0)ids.clear()
 const h=right[i]
 assert.equal(g.graph.nodes.root.reverse,false)
 assert.equal(h.graph.nodes.root.reverse,true)
 for(const [folder,graph] of [['nestForm',g],['nestInk',h]]){
  assertDistinctBlends(graph)
  const file='../../dist/atelier/runs/'+folder+'/'+String(i).padStart(2,'0')+'.json'
  assert.deepEqual(JSON.parse(JSON.stringify(graph)),JSON.parse(fs.readFileSync(file)))
 }
 h.graph.nodes.root.reverse=false
 h.lineage.mode='geometry'
 assert.deepEqual(g,h)
 assert.equal(g.lineage.parents.length,8)
 for(const id of g.lineage.parents){assert(!ids.has(id));ids.add(id)}
 colors.add(g.colorPalette.latents.join())
}
assert.equal(colors.size,64)
console.log('64 matched nested hybrids, every stored graph replayed')
