import fs from 'node:fs'
import assert from 'node:assert/strict'
import {lanternSet} from './lantern.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const root='../../dist/atelier/runs/'
const bank=JSON.parse(fs.readFileSync(root+'references/forest.json'))
function check(mode,name){
 const drawn=lanternSet(mode),parents=new Set(),palettes=new Set()
 for(const [i,g] of drawn.entries()){
  const e=JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json'))
  assert.deepEqual(JSON.parse(JSON.stringify(g)),e)
  const {signals,center:[x,y]}=g.lineage
  for(const s of signals){
   assert(!parents.has(s.id));parents.add(s.id)
  }
  const d=Math.hypot(x-.5,y-.5)
  assert(mode==='middle'?d<=.09:d>=.175)
  const [ground,relief,{mask}]=g.images
  assert.deepEqual(mask.a,relief.field)
  assert.deepEqual(relief.field.a.b,ground.field)
  assert.equal(ground.field.a.op,'deform')
  const group=ground.field.a.a
  assert.equal(group.op,'cells')
  assert.equal(group.seed,bank[signals[0].id][signals[0].j].params.seed)
  const {id,j,prev,key}=signals[1],part=ground.field.b.source??ground.field.b
  assert.equal(part.op,bank[id][j].form)
  const guide=part[key].source??part[key]
  assert.equal(guide.op,bank[id][prev].form)
  assert.equal(guide.seed,bank[id][prev].params.seed)
  assertDistinctBlends(g)
  palettes.add(g.colorPalette.latents.join())
 }
 assert.equal(palettes.size,64);assert.equal(parents.size,128)
 return drawn
}
const a=check('middle','lampMiddle'),b=check('offset','lampSide')
for(const [i,old] of a.entries()){
 const trial=b[i]
 assert.deepEqual(old.colorPalette,trial.colorPalette)
 assert.deepEqual(old.lineage.signals,trial.lineage.signals)
 const [x,y]=old.lineage.center
 for(const t of [trial.images[1].field,trial.images[2].mask.a]){
  assert.deepEqual([t.a.a.x,t.a.a.y],trial.lineage.center)
  Object.assign(t.a.a,{x,y})
 }
 assert.deepEqual(old.images,trial.images)
 assert.deepEqual(old.pipeline,trial.pipeline)
}
console.log('Matched placement, all programs verified, 128 distinct parents on each side')

