import fs from 'node:fs'
import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {stippleSet} from './stipple-study.mjs'
import {stippleFit} from './stipple-fit.mjs'
import {liveFields} from './live-fields.mjs'
const root='../../dist/atelier/runs/'
const left=checked('stippleDry',stippleSet(false)).results,right=checked('stippleWet',stippleSet(true)).results
const png=(name,i)=>fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.png')
for(const [i,g] of left.entries()){
 const out=right[i],control=i%32>=16
 assert.equal(!!out.lineage.stippleFit,!control)
 assert.deepEqual(stippleFit(out),out)
 assert.deepEqual(out.colorPalette,g.colorPalette)
 assert.equal(png('stippleWet',i).equals(png('stippleDry',i)),control)
 if(control)assert.deepEqual(out,g)
 if(process.argv.includes('live')){
  assert.deepEqual(liveFields(structuredClone(g),1680),g)
  assert.deepEqual(liveFields(structuredClone(g),1690),out)
 }
}
const names=['best-1670-10/21','best-1680-2/39']
for(const [i,name] of names.entries()){
 assert.deepEqual(left[i*32],JSON.parse(fs.readFileSync(root+name+'.json')))
 assert.deepEqual(png('stippleDry',i*32),fs.readFileSync(root+name+'.png'))
 for(const flag of ['experiment','learned','duplicate','reader']){
  const g=structuredClone(left[i*32])
  if(flag==='experiment')g.lineage.experiment='tiling'
  if(flag==='learned')g.lineage.kind='learned'
  if(flag==='duplicate')g.lineage.forms.push('linearRemap')
  if(flag==='reader')(i?g.images[0].field.a.a.a:g.images[0].alpha).channel='value'
  assert.equal(stippleFit(g),g)
 }
}
const found=new Set()
for(const {name} of JSON.parse(fs.readFileSync(root+'stipple-survey.json')).report){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const g=JSON.parse(fs.readFileSync(root+name+'.json'))
 if(stippleFit(g)!==g)found.add(name)
}
assert.deepEqual(found,new Set(names))
console.log('128 native replays and 32 byte-identical controls. Across 811 archive probes, applies only to',...found)
