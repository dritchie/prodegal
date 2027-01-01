import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gardenSet,lensSet} from './garden.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const root='../../dist/atelier/runs/'
const bank=JSON.parse(fs.readFileSync(root+'references/forest.json'))
function check(mode,name,lens=false){
 const draws=lens?lensSet(mode):gardenSet(mode),parents=new Set(),colors=new Set(),entries=[]
 for(const [i,g] of draws.entries()){
  assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json')))
  const [ground,ink,{mask}]=g.images
  const {signals}=g.lineage
  for(const s of signals){assert(!parents.has(s.id));parents.add(s.id)}
  assert.deepEqual(mask.source.field,ground.field)
  const {a:mass,b:light}=ground.field.a
  assert.deepEqual(ink.field,mass)
  const local=mode==='local'
  const evolve=local?mass:mass.a
  assert.equal(evolve.op,'reaction')
  assert.deepEqual(evolve.feedField,light)
  assert.equal(evolve.seedField.op,'threshold')
  const mapping=local?evolve.seedField.a:mass
  const leaf=local?mapping.a:evolve.seedField.a
  const [{id,j,prev},other]=signals
  const donor=bank[id]
  assert.equal(leaf.source?.op??leaf.op,donor[prev].form)
  assert.equal((leaf.source??leaf).seed,donor[prev].params.seed)
  assert.equal(evolve.seed,bank[other.id][other.j].params.seed)
  if(lens){
   assert.equal(mapping.symmetry.mode,'kelvin')
   assert.equal(mapping.symmetry.boundary,'mirror')
  }else{
   assert.equal(mapping.symmetry.mode,donor[j].form.split('/')[1])
   assert.equal(donor[j].inputs.a,prev+'.'+signals[0].channel)
  }
  assertDistinctBlends(g)
  const {a,...map}=mapping
  entries.push({map,evolve:{...evolve,seedField:{...evolve.seedField,a:leaf}},params:{...ground,field:null},colors:g.colorPalette,signals})
  colors.add(g.colorPalette.latents.join())
 }
 assert.equal(colors.size,64);assert.equal(parents.size,128)
 return entries
}
assert.deepEqual(check('copy','gardenCopy'),check('local','gardenLocal'))
console.log('Matched two orders over 64 programs with distinct sources, same single mapping, same colors, no duplicate producer')

if(process.argv.includes('lens')){
 const accepted=check('copy','lensCopy',true),old=check('copy','gardenCopy')
 assert.deepEqual(accepted,check('local','lensLocal',true))
 const used=new Set([...old,...accepted].flatMap(({signals})=>signals.map(s=>s.id)))
 assert.equal(used.size,256)
 console.log('Verified 64 fresh pairs on 128 new donors')
}

