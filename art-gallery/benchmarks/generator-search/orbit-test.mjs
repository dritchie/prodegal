import fs from 'node:fs'
import assert from 'node:assert/strict'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
import {field,context} from '../../dist/fields.js'
import {flame} from '../../dist/structures.js'
import {resizeScalar,normalizeGrid} from '../../dist/resolution.js'
import {orbitBatch} from './contour-orbit.mjs'
import {detailBatch} from './orbit-detail.mjs'
import {weightBatch,weight} from './orbit-weight.mjs'
import {groundBatch} from './orbit-ground.mjs'
import {audit} from './forest.mjs'

const root='../../dist/atelier/runs/'
const fixtures=new Map([
 ['orbitJoin',()=>orbitBatch(false)],['orbitTurn',()=>orbitBatch(true)],
 ['orbitLow',()=>detailBatch(false)],['orbitHigh',()=>detailBatch(true)],
 ['orbitThin',()=>weightBatch(false)],['orbitSoft',()=>weightBatch(true)],
 ['orbitGround',groundBatch]
])
for(const [name,batch] of fixtures){
 const used=new Set(),results=batch()
 assert.equal(results.length,64)
 for(const [i,g] of results.entries()){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json')))
  validateProgram(g)
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(g)
  for(const p of g.lineage.parents){assert(!used.has(p));used.add(p)}
  if(name==='orbitSoft')assert.throws(()=>weight(g),/Incompatible/)
  const layer=renderPrograms(g).images[0].field.b
  const f=name==='orbitSoft'?layer.a.a.a:layer
  assert.equal(f.op,'flame')
  assert(f.transforms.every(t=>t.scale<1&&t.scale>0))
  assert(Math.abs(f.transforms.reduce((s,t)=>s+t.scale**g.lineage.power,0)-1)<.00001)
  if(i===0&&['orbitLow','orbitHigh'].includes(name)){
   // The 192 and 900 simulations have the same seed and separate cache entries.
   const n=name==='orbitHigh'?900:192
   const native=flame(f,n)
   const expected=size=>normalizeGrid(resizeScalar(native,n,size).slice(),size,192)
   assert.deepEqual(field(f,context(224)),expected(224))
   assert.deepEqual(field(f,{...context(900),nativeResolution:true}),expected(900))
  }
 }
 console.log(name,'verified 64 replays and',used.size,'independent donors')
}
