import fs from 'node:fs'
import assert from 'node:assert/strict'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
import {slateSet,slate} from './slate.mjs'
const root='../../dist/atelier/runs/'
const before=slateSet(false),after=slateSet(true)
for(const [i,old] of before.entries()){
 assert(!fs.existsSync(root+'STOP'))
 const thin=after[i]
 for(const [g,run] of [[old,'slateDeep'],[thin,'slateThin']]){
  const row=JSON.parse(fs.readFileSync(root+run+'/'+String(i).padStart(2,'0')+'.json'))
  assert.deepEqual(JSON.parse(JSON.stringify(g)),row)
  validateProgram(g);assertDistinctBlends(g)
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 }
 const test=structuredClone(old)
 test.images[0].baseAbsorption=1
 test.images[0].concentrationScale=.16
 test.lineage.thinGlaze=true
 assert.deepEqual(test,thin)
 assert.deepEqual(slate(structuredClone(test)),thin)
 for(const change of [
   g=>delete g.lineage,
   g=>g.lineage.experiment='other',
   g=>g.images[0].treatment='applyPalette',
   g=>g.images[0].colors[0]='#100f10',
   g=>g.images[0].colors.reverse(),
   g=>g.images[0].concentrationScale=2
 ]){
  const skip=structuredClone(old);change(skip)
  assert.deepEqual(slate(structuredClone(skip)),skip)
 }
}
console.log('64 pairs verified. Unchanged geometry, colors, operation constraints and exclusions.')

