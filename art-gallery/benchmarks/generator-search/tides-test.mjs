import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tideBatch} from './tides.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
const root='../../dist/atelier/runs/'
const age=tideBatch('age'),density=tideBatch('density')
const ids=new Set()
for(const [i,g] of age.entries()){
 if(i%32===0)ids.clear()
 for(const id of g.lineage.parents){assert(!ids.has(id));ids.add(id)}
 const {mode,paths}=g.lineage
 if(mode==='islands'){
  assert(paths.length===3&&paths.every(p=>p.closed))
  assert(paths[0].area>paths[1].area*1.22)
 }
 for(const [name,item] of [['tideAge',g],['tideDensity',density[i]]]){
  validateProgram(item);assertDistinctBlends(item)
  audit(item.lineage.forms.map(form=>({form,inputs:{}})))
  const path=root+name+'/'+String(i).padStart(2,'0')+'.json'
  if(process.argv.includes('--files'))assert.deepEqual(JSON.parse(fs.readFileSync(path)),JSON.parse(JSON.stringify(item)))
 }
 const copy=structuredClone(g)
 copy.lineage.channel=copy.images[0].field.b.channel='density'
 assert.deepEqual(copy,density[i])
}
console.log('Verified 64 pairs differing only in growth channel')
