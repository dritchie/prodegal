import fs from 'node:fs'
import assert from 'node:assert/strict'
import {forest,audit} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
const root='../../dist/atelier/runs/'
const check=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
const read=name=>JSON.parse(fs.readFileSync(root+name+'.json'))
const plan={depth:16,splice:.25,rarity:1.36}
function gates(g){
 assert.equal(g.lineage.experiment,'leading')
 const ink=g.images[1].field,mask=g.images[2].mask,trace=ink.b.source
 assert.equal(trace.flow.b.op,'curl')
 assert.equal(trace.flow.b.flowBoundary,'frame')
 assert.deepEqual(ink.a,mask)
 assert.deepEqual(mask,trace.field)
 assert.deepEqual(mask.a.a.b,trace.flow.b.field)
 assert.equal(mask.a.amount,g.lineage.cutoff)
 assert(g.lineage.coverage>.14&&g.lineage.coverage<.61)
 assert.equal(new Set(g.lineage.parents).size,5)
 assertDistinctBlends(g)
 validateProgram(g)
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
}
for(let key=213440;key<=213442;key++){
 check()
 const [old,trial]=[1591,1610].map(v=>portfolio(v,forest(v,plan,key),key))
 const slot=trial.findIndex(g=>g.lineage.experiment==='leading')
 assert.equal(old.length,64);assert.equal(trial.length,64)
 if(key%4!==1){
  assert.equal(slot,-1)
  assert.deepEqual(old,trial)
 }else{
  assert(slot>=0)
  assert.equal(old[slot].lineage.experiment,'bough')
  for(let i=0;i<64;i++)if(i!==slot)assert.deepEqual(old[i],trial[i])
  gates(trial[slot])
 }
 console.log(key,slot<0?'identical':'change at '+slot)
}
const distinct=new Set(),keys=new Set(),mappings={}
for(let i=0;i<64;i++){
 check()
 const entry=read('strand/key-'+i),id='/'+String(i).padStart(2,'0')
 assert.equal(entry.key,391001+4*i)
 assert.equal(entry.unchanged,63)
 assert(entry.position>=0&&entry.position<64)
 keys.add(entry.key)
 const a=read('strandOld'+id),b=read('strandNew'+id)
 assert.equal(a.lineage.experiment,'bough')
 gates(b)
 for(const g of [a,b])distinct.add(g.colorPalette.latents.join())
 assert.equal(b.lineage.seed,1144200000+entry.key*64)
 const m=b.lineage.mapping
 mappings[m]=(mappings[m]??0)+1
}
assert.equal(keys.size,64)
assert.equal(distinct.size,128)
console.log('64 affected keys, 128 independent palette draws, all cell gates and donor counts verified',mappings)
