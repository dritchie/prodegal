import fs from 'node:fs'
import assert from 'node:assert/strict'
import {whorlSet} from './whorl.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const root='../../dist/atelier/runs/'
const used=new Set(),papers=new Set()
const sets=[whorlSet(false),whorlSet(true)]
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const [steady,local]=['whorlSteady','whorlLocal'].map((name,k)=>{
  const g=JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json'))
  assert.deepEqual(JSON.parse(JSON.stringify(sets[k][i])),g)
  assertDistinctBlends(g)
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  const {a,b}=g.images[0].field
  assert.deepEqual(a,b.driver)
  const map=b.initialContours.a
  assert.equal(map.type,'twist')
  assert.equal(map.a.symmetry.mode,'dihedral')
  assert.equal(map.a.symmetry.count,g.lineage.count)
  assert.equal(map.a.a.op,'shapes')
  for(const key of ['edges','forms','mode'])delete g.lineage[key]
  if(k){
   assert.equal(b.flow.op,'directionField')
   assert.deepEqual(b.flow.field,a)
   delete b.flow
  }
  return g
 })
 assert.deepEqual(steady,local)
 for(const id of local.lineage.parents){
  assert(![1705,270].includes(id))
  assert(!used.has(id))
  used.add(id)
 }
 papers.add(local.colorPalette.latents.join())
}
assert.equal(used.size,192)
assert.equal(papers.size,64)
console.log('Verified 64 complete matched whorls with 192 distinct donors')
