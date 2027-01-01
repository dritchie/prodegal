import fs from 'node:fs'
import assert from 'node:assert/strict'
import {continentSet} from './continent.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const root='../../dist/atelier/runs/'
const bank=JSON.parse(fs.readFileSync(root+'references/forest.json'))
function check(mode,name){
 const draws=continentSet(mode),parents=new Set(),colors=new Set(),shared=[]
 for(const [i,g] of draws.entries()){
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json')))
  const [ground,ink,{mask}]=g.images
  const {signals}=g.lineage
  for(const s of signals){assert(!parents.has(s.id));parents.add(s.id)}
  const {a:depth,b:texture}=ground.field.a
  assert.equal(depth.op,'linearRemap')
  assert.deepEqual(depth.a,ink.field)
  assert.deepEqual(depth.a,mask.source.field.a)
  assert.deepEqual(texture,mask.source.field.b)
  const [anchor,wind,{id,j,prev}]=signals
  const body=mode==='raw'?depth.a:depth.a.a.a.a
  if(mode==='depth')assert.equal(depth.a.a.a.op,'distanceTransform')
  assert.equal(body.op,'deform')
  assert.equal(body.type,'flow')
  assert.equal(body.a.op,'julia')
  assert.equal(body.a.real,bank[anchor.id][anchor.j].params.real)
  assert.equal(body.flow.source.seed,bank[wind.id][wind.j].params.seed)
  const donor=bank[id]
  assert.equal(texture.op,donor[j].form)
  assert.equal(texture.a.op,donor[prev].form)
  assert.equal(texture.a.seed,donor[prev].params.seed)
  assert.equal(donor[j].inputs.a,prev+'.field')
  assertDistinctBlends(g)
  shared.push({body,texture,params:{...ground,field:null},colors:g.colorPalette,signals})
  colors.add(g.colorPalette.latents.join())
 }
 assert.equal(colors.size,64);assert.equal(parents.size,192)
 return shared
}
assert.deepEqual(check('raw','isleFlat'),check('depth','isleDepth'))
console.log('Verified single serial deformation and shared material on 64 matched pairs, 192 independent donors')

