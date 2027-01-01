import assert from 'node:assert/strict'
import {forest,audit} from './forest.mjs'
import {forms} from '../typed-grammar/language/spec.mjs'
for(const middle of ['deform/displace','field','threshold','art']){
 const node=form=>({form,inputs:{}})
 assert.throws(()=>audit(['waves',middle,'waves','mix'].map(node)),/duplicate/)
}
for(const [depth,splice,rarity] of [[18,.35,1.2],[6,.8,3],[28,.1,.1]]){
 const batch=forest(1336,{depth,splice,rarity})
 assert.equal(batch.length,64)
 assert.equal(new Set(batch.map(g=>JSON.stringify(g.colorPalette.latents))).size,64)
 for(const g of batch){
  assert(g.lineage.parents.length>=2)
  assert(g.lineage.forms.every(k=>forms[k]))
  assert([g.colorPalette.colors,[...g.colorPalette.colors].reverse()].some(c=>JSON.stringify([g.images,g.graph,g.pipeline]).includes(JSON.stringify(c))))
 }
 console.log(depth,new Set(batch.map(g=>g.lineage.forms.join())).size,'distinct ordered form sequences')
}
