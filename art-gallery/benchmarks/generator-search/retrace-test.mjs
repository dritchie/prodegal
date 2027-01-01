import fs from 'node:fs'
import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {retrace} from './retrace.mjs'
import {liveFields} from './live-fields.mjs'
import {stemSet} from './retrace-study.mjs'
import {renderPrograms} from '../../dist/program-format.js'
import {contourCurves,context} from '../../dist/fields.js'
const dir='../../dist/atelier/runs/'
const source=checked('stemOld',stemSet(false)),trial=checked('stemNew',stemSet(true))
const root=g=>g.images[0].field.a.a.a.a
let changed=0
for(const [i,g] of trial.results.entries()){
 const f=String(i).padStart(2,'0')+'.png'
 const q=source.results[i],record=g.lineage.retrace
 const same=fs.readFileSync(dir+'stemOld/'+f).equals(fs.readFileSync(dir+'stemNew/'+f))
 const ctx={...context(900),nativeResolution:true}
 const paths=t=>contourCurves(root(renderPrograms(t)).initialContours,ctx)
 assert.deepEqual(retrace(g),g)
 assert.deepEqual(liveFields(structuredClone(q),1657),q)
 assert.deepEqual(liveFields(structuredClone(q),1658),g)
 assert.deepEqual(liveFields(structuredClone(q),1661),g)
 if(!record){
  assert.deepEqual(g,q)
  assert(same)
  continue
 }
 changed++
 assert(!same)
 assert.equal(paths(q).length,0)
 assert.equal(paths(g).length,record.paths)
 assert(record.paths>0&&record.paths<=16&&record.lo>=.25)
 assert(record.lo<record.isoLevel&&record.hi>record.isoLevel)
 const t=structuredClone(g)
 const n=root(t)
 n.initialContours=n.initialContours.a
 const l=t.lineage
 delete l.retrace
 l.forms.splice(l.forms.indexOf('isocontour'),1)
 l.edges.splice(l.edges.indexOf('glaze>a>isocontour'),2,'glaze>initialContours>growth')
 assert.deepEqual(t,q)
}
assert.equal(changed,35)
const original=JSON.parse(fs.readFileSync(dir+'best-1660-0/18.json'))
assert.deepEqual(source.results[0],original)
assert.deepEqual(liveFields(structuredClone(original),1660),original)
const continuous=structuredClone(original)
delete continuous.lineage.gallery
assert.deepEqual(liveFields(structuredClone(continuous),1660),retrace(continuous))
for(const field of ['learned','experiment','reader','duplicate']){
 const g=structuredClone(original)
 if(field==='learned')g.lineage.kind='learned'
 if(field==='experiment')g.lineage.experiment='sedge'
 if(field==='reader')root(g).initialContours.channel='coverage'
 if(field==='duplicate')g.lineage.forms.unshift('isocontour')
 assert.equal(retrace(g),g)
}
console.log('Verified source 18 and 64 native pairs. Restored 35, left 29 byte identical.')
