// The replacement inherits no pixels or sources from its outgoing route.
// Only two positions in these three unfiltered pages can change.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {audit,forest} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {lagoon} from './lagoon.mjs'
const root='../../dist/atelier/runs/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
const read=q=>JSON.parse(fs.readFileSync(root+q+'.json'))
const plan={depth:16,splice:.25,rarity:1.36}
function current(g){
 const flow=g.images[0].field,thread=flow.b.source
 assert.equal(g.lineage.experiment,'undertow')
 assert.equal(g.lineage.mode,'current')
 assert.equal(g.images[2].mask.a.op,'flame')
 assert.equal(g.images[2].mask.a.orbitGrid,900)
 assert.equal(thread.op,'traceFlow')
 assert.equal(thread.flow.b.field.op,'distanceTransform')
 assert.deepEqual(thread.flow.b.field.a,g.images[2].mask.a)
 assert.deepEqual(thread.field,flow.a)
 assert.deepEqual(thread.flow.a.field,flow.a)
 assert.deepEqual(g.images[0].colors,g.colorPalette.colors)
 assert.equal(new Set(g.lineage.parents).size,2)
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 assertDistinctBlends(g)
 validateProgram(g)
}
if(process.argv[2]==='lagoon'){
 for(let i=0;i<64;i++){
  stop()
  const id='/'+String(i).padStart(2,'0')
  const a=read('coastFlow'+id),b=read('coastDeep'+id)
  current(a);current(b)
  assert.deepEqual(lagoon(a),b)
 }
 console.log('Reproduced 64 pigments from the original programs')
}else{
 for(let key=214080;key<=214082;key++){
  stop()
  const [a,b]=[1610,1620].map(v=>portfolio(v,forest(v,plan,key),key))
  const found=b.flatMap((g,i)=>g.lineage.experiment==='undertow'?[i]:[])
  assert.equal(found.length,1-key%2)
  assert.equal(b.length,64)
  for(const [i,g] of b.entries()){
   if(found.includes(i)){
    current(g)
    assert.equal(a[i].lineage.mode,'hyperbolic')
    const prior=new Set(a.flatMap(t=>(t.lineage.signals??[]).map(s=>s.id)))
    assert(g.lineage.parents.every(id=>!prior.has(id)))
   }else assert.deepEqual(a[i],g)
  }
  console.log('gallery',key,found)
 }
 const ramps=new Set(),donors=new Set()
 for(let i=0;i<64;i++){
  stop()
  const item=read('delta/key-'+i),id='/'+String(i).padStart(2,'0')
  const a=read('deltaOld'+id),b=read('deltaNew'+id)
  assert.equal(item.unchanged,63)
  assert.equal(item.key,397000+i*2)
  assert.equal(a.lineage.mode,'hyperbolic')
  current(b)
  for(const p of b.lineage.parents)donors.add(p)
  for(const g of [a,b])ramps.add(g.colorPalette.latents.join())
 }
 assert.equal(ramps.size,128)
 console.log('64 matched replacements, 128 distinct palettes and',donors.size,'signal donors for 128 uses')
}
