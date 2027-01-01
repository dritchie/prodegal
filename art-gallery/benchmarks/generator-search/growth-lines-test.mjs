import assert from 'node:assert/strict'
import fs from 'node:fs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {winds} from './wind-study.mjs'
import {periodicSource} from './whorl.mjs'
import {cambiumSet} from './cambium.mjs'
import {trellisSet} from './trellis.mjs'

const r='../../dist/atelier/runs/'
const read=file=>JSON.parse(fs.readFileSync(r+file+'.json'))
const seen=new Set()
function pair(id,sides,sets,i){
 const path='/'+String(i).padStart(2,'0')
 if(fs.existsSync(r+'STOP'))process.exit(2)
 const gs=sides.map((name,k)=>{
  const g=read(name+path)
  if(sets)assert.deepEqual(g,JSON.parse(JSON.stringify(sets[k][i])))
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(g)
  validateProgram(g)
  return g
 })
 const [a,b]=gs
 assert.deepEqual(a.colorPalette,b.colorPalette)
 const key=a.colorPalette.latents.join()
 assert(!seen.has(key));seen.add(key)
 if(id==='wind'||id==='replay'){
  if(id==='replay'){
   const flag=read('windReplay/key-'+i)
   assert.equal(flag.unchanged,63)
   assert.equal(a.lineage.seed,979000000+64*flag.key)
   assert.equal(periodicSource(a.lineage.seed),b.lineage.type)
  }
  for(const g of gs){
   assert.equal(g.lineage.mode,'short')
   assert.equal(g.images[0].field.a.a.op,g.lineage.type)
   const {a,b}=g.images[0].field
   assert.deepEqual(a,b.driver)
   assert.deepEqual(a,b.flow.field)
   for(const node of [a,b.driver,b.flow.field])delete node.a
   for(const k of ['signals','parents'])g.lineage[k].pop()
   for(const k of ['forms','edges','type'])delete g.lineage[k]
  }
 }else{
  for(const g of gs){
   assert.deepEqual(g.lineage.parents,a.lineage.parents)
   assert.equal(g.images[1].normalBoundary,'frame')
   for(const k of ['forms','edges','mode'])delete g.lineage[k]
  }
  if(id==='wood'){
   const [x,y]=gs.map(g=>g.images[1].field.b.source.flow)
   assert.equal(x.op,'gradient');assert.equal(y.op,'curl')
   x.op=y.op;x.amount*=-1
   assert.equal(x.flowBoundary,'frame')
  }else{
   const shape=b.images[2].mask
   assert.equal(shape.op,'multiply');assert.equal(shape.b.shape,'band')
   b.images[2].mask=shape.a
   const flow=b.images[1].field.b.source.flow.b
   assert.equal(flow.flowBoundary,'frame')
   assert.equal(flow.field.type,'taper')
   assert.equal(flow.field.a.op,'distanceTransform')
   assert.equal(flow.field.a.a.op,'tiles')
  }
 }
 assert.deepEqual(a,b)
}
function test(id,sides,sets){
 const donors=new Set()
 for(let i=0;i<64;i++){
  if(sets)for(const s of sets)for(const n of s[i].lineage.parents)donors.add(n)
  pair(id,sides,sets,i)
 }
 if(sets)assert.equal(donors.size,256)
 console.log(id,'verified all 64 pairs')
}
const w=winds()
test('wind',['windGrain','windWave'],[0,1].map(k=>w.map(row=>row[k])))
test('replay',['windOld','windNew'])
test('wood',['woodAcross','woodAlong'],[false,true].map(cambiumSet))
test('trellis',['wickerOpen','wickerBand'],[false,true].map(trellisSet))
assert.equal(seen.size,256)
