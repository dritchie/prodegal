import fs from 'node:fs'
import assert from 'node:assert/strict'
import {liveFields} from './live-fields.mjs'
import {matched,edgeChange} from './edge-study.mjs'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
const read=draw=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/'+draw+'.json'))
const changes=g=>{
 const a=field(renderPrograms(g).images[0].field,{...context(900),nativeResolution:true})
 return a.some(x=>x!==a[0])
}
for(const id of ['1368/53','1375/13']){
 const g=read(id)
 assert.equal(changes(g),false)
 const fixed=liveFields(structuredClone(g))
 assert.deepEqual(fixed,read('live/'+id.replace('/','-')))
 assert.deepEqual(fixed.colorPalette,g.colorPalette)
 assert.equal(changes(fixed),true)
}
// Spatial opacity, learned graphs and archived measurements must be left alone.
const masked=read('1368/54')
masked.images[0].field.artwork.images[0].alpha={op:'field',field:{op:'constant',value:.7}}
const learned=read('1368/54')
delete learned.lineage
const measured=read('1368/54')
measured.lineage.experiment='routing'
for(const g of [masked,learned,measured])assert.deepEqual(liveFields(structuredClone(g)),g)
const transparent=read('1380/49')
const repaired=liveFields(structuredClone(transparent),1386)
assert.equal(repaired.images[0].alpha,1)
assert.deepEqual(repaired.images[0].field,transparent.images[0].field)
assert.deepEqual(repaired.colorPalette,transparent.colorPalette)
assert.equal(liveFields(structuredClone(transparent),1385).images[0].alpha,transparent.images[0].alpha)
// An operation upstream of a channel or a mask still reserves its name.
assert.throws(()=>edgeChange(read('1371/12')),/Incompatible/)
const cases=matched()
assert.equal(cases.length,64)
for(const [i,g] of cases.entries()){
 const old=read(g.lineage.matched)
 assert.deepEqual(g,read('edgeTrial/'+String(i).padStart(2,'0')))
 assert.deepEqual(g.images[0].colors.slice().sort(),old.images[0].colors.slice().sort())
 assert.deepEqual(g.images[0].field.a,old.images[0].field.a)
 assert.deepEqual(g.images[0].field.b.source.field,old.images[0].field.b.source.field)
}
console.log('Passed native field checks, exclusion cases and 64 edge comparisons')

const tile=read('best-1434-2/09')
assert.equal(changes(tile),false)
assert.deepEqual(liveFields(structuredClone(tile),1438),tile)
const restored=liveFields(structuredClone(tile),1439)
assert.equal(changes(restored),true)
assert.deepEqual(restored.lineage.tileFit,{from:3,to:4})
assert.deepEqual(liveFields(structuredClone(restored),1439),restored)
const learnedTile=structuredClone(tile)
learnedTile.lineage.kind='learned'
assert.deepEqual(liveFields(structuredClone(learnedTile),1439),learnedTile)
const faint=read('best-1427-0/21')
assert.equal(liveFields(structuredClone(faint),1434).images[0].alpha,1)
for(const key of ['mask','pipeline']){
 const protectedPaint=structuredClone(faint)
 protectedPaint.images[0][key]=key==='mask'?{op:'constant',value:.3}:[{op:'grain'}]
 assert.deepEqual(liveFields(structuredClone(protectedPaint),1434),protectedPaint)
}
const narrow=read('1427/41')
assert.equal(liveFields(structuredClone(narrow),1434).lineage.paintFit.type,'distance')
assert.deepEqual(liveFields(structuredClone(narrow),1433),narrow)
console.log('Checked tile coverage, opacity, direct distances and historical replay')

for(const key of ['00','12']){
 const g=read('reactionLate/'+key)
 const fixed=read('reactionTime/'+key)
 assert.equal(fixed.lineage.timeFit.kind,'value')
 assert.equal(fixed.lineage.timeFit.to,72)
 assert.deepEqual(liveFields(structuredClone(g),1445),g)
 assert.deepEqual(liveFields(structuredClone(g),1446),fixed)
 assert.deepEqual(liveFields(structuredClone(fixed),1446),fixed)
}
const protectedTime=read('reactionLate/00')
for(const exempt of ['coverage','mask','learned','measured']){
 const g=structuredClone(protectedTime)
 if(exempt==='coverage'){
  const f=g.images[0].field
  const src=f.op==='normalize'?f.a:f
  assert.equal(src.channel,'value')
  src.channel='coverage'
 }else if(exempt==='mask')g.images[0].mask={op:'constant',value:.3}
 else if(exempt==='learned')g.lineage.kind='learned'
 else g.lineage.experiment='routing'
 assert.deepEqual(liveFields(structuredClone(g),1446),g)
}
console.log('Checked reaction timing, historical replay and protected inputs')
