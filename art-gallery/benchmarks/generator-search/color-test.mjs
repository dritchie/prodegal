import fs from 'node:fs'
import assert from 'node:assert/strict'
import {colorTrial} from './atelier-color.mjs'
import {surfaces} from './color-balance.mjs'
import {hexLch} from '../../dist/continuous-palette.js'
const root='../../dist/atelier/runs/'
const read=(v,i)=>JSON.parse(fs.readFileSync(root+v+'/'+String(i).padStart(2,'0')+'.json'))
const stats={}
function evaluate(g,name){
 const ramp=g.colorPalette.colors.map(hexLch).filter(x=>x[1]>=.055)
 const s=stats[name]??=[0,0]
 s[0]++
 if(ramp.some(x=>ramp.some(y=>Math.abs(((x[2]-y[2]+1.5)%1)-.5)*360>=70)))s[1]++
}
for(let v=1351;v<=1356;v++)for(let i=0;i<64;i++){
 const g=read(v,i)
 evaluate(g,'original')
 const before=surfaces(g).map(n=>n.colors)
 const modified=colorTrial(g)
 evaluate(modified,'wide')
 if(v===1356)assert.deepEqual(modified,read('hueTrial',i))
 for(const [k,n] of surfaces(modified).entries()){
  assert.equal(n.colors.length,5)
  for(const [j,c] of n.colors.entries()){
   assert.match(c,/^#[0-9a-f]{6}$/)
   assert.ok(Math.abs(hexLch(c)[0]-hexLch(before[k][j])[0])<.008)
  }
 }
}
console.log(stats)
// In the active strategies, a color used as a scalar control must never
// be recolored as a side effect of changing a visible ramp.
import {forest,audit} from './forest.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {portfolio} from './mass-plan.mjs'
import {liveFields} from './live-fields.mjs'
import {fitContours} from './contour-fit.mjs'
import {fitCast} from './casts.mjs'
import {descendingWash} from './wash.mjs'
function verifyGeometry(before,after){
 const a=surfaces(before),b=surfaces(after)
 assert.equal(a.length,b.length)
 for(const [i,l] of a.entries()){
  for(const [j,c] of b[i].colors.entries()){
   assert.ok(Math.abs(hexLch(c)[0]-hexLch(l.colors[j])[0])<.008)
  }
  l.colors=b[i].colors
 }
 assert.deepEqual(before.colorPalette.latents,after.colorPalette.latents)
 before.colorPalette=after.colorPalette
 for(const key of ['colorDesign','hueSplits'])if(key in after.lineage)before.lineage[key]=after.lineage[key]
 assert.deepEqual(before,after)
}
for(let i=0;i<64;i++)verifyGeometry(read(1356,i),read('hueAccent',i))
for(const v of process.argv.slice(2).map(Number)){
 const plan=JSON.parse(fs.readFileSync(root+v+'/plan.json'))
 const raw=portfolio(v,forest(v,plan)),count={}
 raw.forEach((g,i)=>{
  const actual=read(v,i)
  const before=JSON.parse(JSON.stringify(v>=1376?liveFields(g,v):g))
  if(v>=1419)fitContours(before)
  if(before.lineage.experiment==='cast'){
   fitCast(before)
   if(v===1378){
    const ctrl=read(v+'/controls',String(i).padStart(2,'0')+'-smooth')
    const plain=structuredClone(actual)
    delete plain.lineage
    plain.images[0].field=plain.images[0].field.a
    assert.deepEqual(ctrl,plain)
   }
  }
  if(before.lineage.experiment==='counterchange'){
   assert.deepEqual(before,actual)
   assertDistinctBlends(actual)
   if(v===1371){
    const ctrl=tag=>read(v+'/controls',String(i).padStart(2,'0')+'-'+tag)
    assert.deepEqual(ctrl('base').images[0].field,actual.images[0].field.a)
    assert.deepEqual(ctrl('detail').images[0].field,actual.images[0].field.b)
    const flip=ctrl('reverse')
    assert.equal(flip.images[0].field.amount,.75)
    flip.images[0].field.amount=.25
    flip.lineage.experiment='counterchange'
    assert.deepEqual(flip,actual)
   }
  }else if(before.lineage.experiment==='quiet-base'){
   assert.equal(actual.lineage.experiment,'quiet')
   assert.equal(actual.version,3)
   validateProgram(actual)
   assertDistinctBlends(actual)
   audit(actual.lineage.forms.map(form=>({form,inputs:{}})))
   const {id}=actual.lineage.lineField
   assert(!before.lineage.parents.includes(id))
   assert.deepEqual(actual.lineage.parents,[...before.lineage.parents,id])
   const lineage=structuredClone(before.lineage)
   for(const key of ['colorDesign','hueSplits'])if(key in actual.lineage)lineage[key]=actual.lineage[key]
   verifyGeometry(before,{...actual.graph.nodes.b.genome,lineage,colorPalette:actual.colorPalette})
   if(v===1368){
    const ctrl=tag=>read(v+'/controls',String(i).padStart(2,'0')+'-'+tag)
    assert.deepEqual(ctrl('base'),actual.graph.nodes.b.genome)
    assert.deepEqual(ctrl('detail'),actual.graph.nodes.a.genome)
    const flip=ctrl('reverse')
    flip.graph.nodes.root.reverse=false
    flip.lineage.experiment='quiet'
    assert.deepEqual(flip,actual)
   }
  }else if(v>=1562){
   const ramp=structuredClone(actual)
   if(ramp.lineage.descendingWash){
    delete ramp.lineage.descendingWash
    ramp.images[0].colors.reverse()
   }
   verifyGeometry(before,ramp)
   assert.deepEqual(descendingWash(ramp),actual)
  }else verifyGeometry(before,actual)
  const name=actual.lineage.colorDesign??'original'
  count[name]=(count[name]??0)+1
 })
 console.log(v,count)
}
