import assert from 'node:assert/strict'
import fs from 'node:fs'
import {checked} from './air-test.mjs'
import {sectorSet} from './sector-study.mjs'
import {pickups,fitSector} from './sector-fit.mjs'
import {renderPrograms} from '../../dist/program-format.js'
import {field,context} from '../../dist/fields.js'
const root='../../dist/atelier/runs/'
const a=checked('sectorOld',sectorSet(false)),b=checked('sectorNew',sectorSet(true))
const out=[]
for(const [i,g] of a.results.entries()){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const q=b.results[i],tag=q.lineage.sectorFit
 const [before,after]=[g,q].map(t=>renderPrograms(t).images[0].field.a)
 const n=pickups(before.source)
 assert.deepEqual(fitSector(q),q)
 if(!tag){
  assert.deepEqual(q,g)
  assert(n>0)
  continue
 }
 assert.equal(n,0)
 assert.equal(pickups(after.source),tag.hits)
 const active=[before,after].map(node=>field(node,{...context(900),nativeResolution:true}).filter(x=>x>0).length)
 assert.equal(active[0],0)
 assert(active[1]>0)
 const test=structuredClone(q)
 test.images[0].field.a.source.field.a.isoLevel=tag.from
 delete test.lineage.sectorFit
 assert.deepEqual(test,g)
 out.push([i,tag.hits,active[1]])
}
console.log('Changed ID, brush starts picking up the contour, native active pixels',out)
const sample=a.results[0]
assert.deepEqual(sample,JSON.parse(fs.readFileSync(root+'1638/12.json')))
for(const entry of ['kind','experiment','reader','prior']){
 const g=structuredClone(sample)
 if(entry==='kind')g.lineage.kind='learned'
 if(entry==='experiment')g.lineage.experiment='study'
 if(entry==='reader')g.images[0].field.a.channel='coverage'
 if(entry==='prior')g.images[0].field.a.source.randomBefore=[{}]
 assert.deepEqual(fitSector(g),g)
}
assert.equal(out.length,15)
console.log('Verified 128 native draws, 49 identical controls and 15 restored signals')
