import fs from 'node:fs'
import assert from 'node:assert/strict'
import {liveFields} from './live-fields.mjs'
import {field,context} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

const root='../../dist/atelier/runs/'
for(const [page,i,revision] of [[1,52,1532],[2,26,1530]]){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const read=v=>JSON.parse(fs.readFileSync(root+'best-'+v+'-'+page+'/'+i+'.json'))
 const first=read(1527)
 const unchanged=(g,v)=>assert.deepEqual(liveFields(structuredClone(g),v),g)
 unchanged(first,revision-1)
 for(const layer of ['masked','learned','experiment']){
  const g=structuredClone(first)
  if(layer==='masked')g.images[0].mask={op:'constant',value:.41}
  if(layer==='learned')g.lineage.kind='learned'
  if(layer==='experiment')g.lineage.experiment='protected'
  unchanged(g,1532)
 }
 const next=liveFields(structuredClone(first),1532)
 validateProgram(next)
 assertDistinctBlends(next)
 assert.deepEqual(next.images[0].field,read(revision).images[0].field)
 assert.deepEqual(next.images[0].colors,first.images[0].colors)
 unchanged(next,1532)
 if(page===1){
  for(const g of [first,next]){
   const v=field(renderPrograms(g).images[0].field,{...context(900),nativeResolution:true}).sort()
   const span=v[Math.floor(.95*v.length)]-v[Math.floor(.05*v.length)]
   assert(g===first?span<.02:span>.3)
   console.log('Native central 90% span',span)
  }
 }else{
  const b=next.images[0].field.a
  assert.equal(b.maxChildren,2)
  assert.deepEqual({...b,maxChildren:1},first.images[0].field.a)
  const short=structuredClone(first)
  short.images[0].field.a.iterations=10
  unchanged(short,1532)
 }
}
console.log('Frame and branch eligibility, replay, render range and idempotence passed')
