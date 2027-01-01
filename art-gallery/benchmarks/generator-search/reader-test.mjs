import assert from 'node:assert/strict'
import fs from 'node:fs'
import {checked} from './air-test.mjs'
import {readerLight} from './reader-light.mjs'
import {readerSet,historical} from './reader-study.mjs'
import {liveFields} from './live-fields.mjs'
const root='../../dist/atelier/runs/'
const read=k=>JSON.parse(fs.readFileSync(root+k+'.json'))
const image=id=>fs.readFileSync(root+id+'.png')
const old=checked('readerLightOld',readerSet(false)).results
const revised=checked('readerLightNew',readerSet(true)).results
const ids=[]
for(const [i,g] of old.entries()){
 const t=revised[i],id=String(i).padStart(2,'0')
 const same=image('readerLightOld/'+id).equals(image('readerLightNew/'+id))
 assert.equal(same,!t.lineage.readerLight)
 assert.deepEqual(readerLight(t),t)
 if(i>=32)assert(same)
 if(same)assert.deepEqual(g,t)
 else{
  ids.push(i)
  assert.equal(t.images[0].field.op,'linearRemap')
  assert.deepEqual(t.images[0].field.a,g.images[0].field)
  assert.deepEqual(t.colorPalette,g.colorPalette)
 }
 if(!i||i>=52){
  const name=i?historical[i-52]:'best-1690-0/22'
  assert.deepEqual(read(name),g)
  assert(image(name).equals(image('readerLightOld/'+id)))
 }
}
const original=old[0]
for(const change of ['learned','experiment','alpha','extra','other','duplicate','reader','unrepaired']){
 const g=structuredClone(original),p=g.images[0].field.a.artwork.images[0]
 if(change==='learned')g.lineage.kind='learned'
 if(change==='experiment')g.lineage.experiment='routing'
 if(change==='alpha')p.alpha={op:'constant',value:.015}
 if(change==='extra')g.images.push(structuredClone(g.images[0]))
 if(change==='other')g.images[0].field.type='pinch'
 if(change==='duplicate')g.lineage.forms.push('linearRemap')
 if(change==='reader')g.images[0].field.a.channel='coverage'
 if(change==='unrepaired')delete g.lineage.repairs
 assert.equal(readerLight(g),g)
}
assert(ids.includes(0))
const eligible=new Set()
for(const {k} of read('readerLight-survey').result){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const g=read(k)
 if(readerLight(g)!==g)eligible.add(k)
}
assert.deepEqual(eligible,new Set(['best-1690-0/22']))
assert.deepEqual(liveFields(structuredClone(original),1690),original)
if(process.argv[2]==='live')assert.deepEqual(liveFields(structuredClone(original),1700),revised[0])
console.log(ids.length,'changes,',64-ids.length,'identical, original and 12 historic controls verified.',ids.join(','))
