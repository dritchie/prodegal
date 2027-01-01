import fs from 'node:fs'
import assert from 'node:assert/strict'
import {continentSet,shelfSet} from './continent.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const root='../../dist/atelier/runs/'
const bank=JSON.parse(fs.readFileSync(root+'references/forest.json'))
const exclude=continentSet('depth').flatMap(g=>g.lineage.parents)
function verify(mode,name){
 const used=new Set(exclude),palettes=new Set()
 const samples=shelfSet(mode).map((g,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const file=root+name+'/'+String(i).padStart(2,'0')+'.json'
  const saved=JSON.parse(fs.readFileSync(file))
  assert.deepEqual(JSON.parse(JSON.stringify(g)),saved)
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(saved)
  const [ground,ink,{mask}]=saved.images
  const {signals,parents}=saved.lineage
  assert.equal(new Set(parents).size,4)
  assert.deepEqual(signals.map(x=>x.id),parents)
  for(const id of parents){assert(!used.has(id));used.add(id)}
  palettes.add(g.colorPalette.latents.join())
  const [julia,wind,steps,grain]=signals.map(s=>bank[s.id][s.j])
  const outer=ground.field.a
  const height=mode==='floor'?outer:outer.a
  const terrace=mode==='floor'?height.b:outer
  assert.equal(height.op,'multiply')
  assert.equal(terrace.op,'terrace')
  assert.equal(terrace.levels,steps.params.levels)
  const floor=mode==='floor'?terrace.a:height.b
  assert.equal(floor.op,grain.form)
  assert(['waves','cells'].includes(floor.op))
  assert.equal(floor.seed,grain.params.seed)
  const body=ink.field
  assert.deepEqual(body,height.a.a)
  assert.deepEqual(body,mask.source.field.a)
  assert.deepEqual(height.b,mask.source.field.b)
  const current=body.a.a.a
  assert.equal(current.op,'deform')
  assert.equal(current.type,'flow')
  assert.equal(current.a.real,julia.params.real)
  assert.equal(current.flow.source.seed,wind.params.seed)
  assert.equal(body.a.a.op,'distanceTransform')
  return {signals,floor,steps,body,palette:g.colorPalette,ink,light:ground.light,mask:mask.source.field.amount}
 })
 assert.equal(used.size,192+256)
 assert.equal(palettes.size,64)
 return samples
}
assert.deepEqual(verify('floor','shelfFloor'),verify('carve','shelfCarve'))
console.log('64 matched pairs. 256 new sources. One shared deformed silhouette in each graph.')
