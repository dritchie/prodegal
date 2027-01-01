import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fitContours} from './contour-fit.mjs'
import {liveFields} from './live-fields.mjs'
import {fitCast} from './casts.mjs'
import {colorPortfolio} from './color-balance.mjs'
import {descendingWash} from './wash.mjs'
import {checkSorrel} from './sorrel-test.mjs'
import {forest} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'
import {auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const root='../../dist/atelier/runs/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
const plan={depth:16,splice:.25,rarity:1.36}
function swapped(a,b,key){
 assert.equal(key%2,0)
 assert.equal(a.lineage.experiment,'ore')
 assert.equal(a.lineage.mode,'plane')
 assert.equal(b.lineage.mode,'regional')
 checkSorrel(b)
 for(const g of [a,b]){
  auditGallery(g)
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 }
}
if(process.argv[2]==='finished'){
 const changes=[]
 for(const page of [0,1,2]){
  stop()
  const key=223040+page
  const before=portfolio(1750,forest(1750,plan,key),key)
  assert.equal(before.length,64)
  for(const [i,g] of before.entries()){
   stop()
   const saved=JSON.parse(fs.readFileSync(root+'best-1760-'+page+'/'+String(i).padStart(2,'0')+'.json'))
   assert.equal(saved.lineage.gallery.key,key)
   delete saved.lineage.gallery
   liveFields(g,1750)
   if(g.lineage.experiment==='cast')fitCast(g)
   if(g.lineage.experiment!=='counterchange')colorPortfolio(g)
   descendingWash(g)
   fitContours(g)
   const original=JSON.parse(JSON.stringify(g))
   if(saved.lineage.experiment==='sorrel'){
    swapped(original,saved,key)
    changes.push([page,i])
    const control=JSON.parse(fs.readFileSync(root+'fallowPrior/0'+page+'.json'))
    delete control.lineage.control
    assert.deepEqual(original,control)
   }else assert.deepEqual(original,saved)
  }
 }
 assert.deepEqual(changes.map(a=>a[0]),[0,2])
 console.log('190 finished graphs identical, both controls verified',changes)
}else if(process.argv[2]==='pages'){
 let changes=0
 for(const page of [0,1,2,...Array.from({length:32},(_,i)=>i+16)]){
  stop()
  const key=223040+page
  const [a,b]=[1750,1760].map(v=>portfolio(v,forest(v,plan,key),key))
  const count=(name,mode)=>b.filter(g=>g.lineage.experiment===name&&(!mode||g.lineage.mode===mode)).length
  assert.equal(count('sorrel'),1-key%2)
  assert.equal(count('ore'),key%2)
  assert.equal(count('oxbow'),key%2)
  assert.equal(count('bough'),0)
  assert.equal(count('routing','shade'),Number(key%4===3))
  assert.equal(count('leading'),Number(key%4===1))
  assert.equal(count('damask'),1-key%2)
  assert.equal(count('penumbra'),key%2)
  assert.equal(count('soundings'),key%2)
  assert.equal(count('islets'),1-key%2)
  assert.equal(count('tiling'),1+key%2)
  assert.equal(count('currents','finer'),3)
  assert.equal(count('counterchange'),6)
  assert.equal(count('fibers'),3)
  assert.equal(count('whorl'),1)
  assert.equal(count(undefined),14)
  assert.equal(b.length,64)
  const all=b.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id))
  assert.equal(new Set(all).size,all.length)
  assert.equal(new Set(b.map(g=>g.colorPalette.latents.join())).size,64)
  const prior=new Set(a.flatMap(g=>[...g.lineage.parents??[],...(g.lineage.signals??[]).map(s=>s.id)]))
  for(const [i,g] of b.entries()){
   if(g.lineage.experiment==='sorrel'){
    assert(g.lineage.parents.every(id=>!prior.has(id)))
    swapped(a[i],g,key)
    changes++
   }else assert.deepEqual(a[i],g)
  }
  console.log('gallery',key,b.findIndex(g=>g.lineage.experiment==='sorrel'))
 }
 assert.equal(changes,18)
 console.log('Verified 35 paired keys with 18 replacements')
}else if(process.argv[2]==='positions'){
 const ramps=new Set(),donors=new Set()
 for(let i=0;i<64;i++){
  stop()
  const item=JSON.parse(fs.readFileSync(root+'fallow/key-'+i+'.json'))
  const [a,b]=['Old','New'].map(side=>{
   const f=root+'fallow'+side+'/'+String(i).padStart(2,'0')
   const png=fs.readFileSync(f+'.png')
   for(const offset of [16,20])assert.equal(png.readUInt32BE(offset),900)
   const g=JSON.parse(fs.readFileSync(f+'.json'))
   assert.equal(g.colorPalette.latents.length,12)
   ramps.add(g.colorPalette.latents.join())
   return g
  })
  assert.equal(item.key,481000+i*2)
  assert.equal(item.unchanged,63)
  swapped(a,b,item.key)
  for(const y of b.lineage.parents)donors.add(y)
 }
 assert.equal(ramps.size,128)
 console.log('Verified 64 paired replacements, 128 palettes, unique donors',donors.size)
}else throw Error('Choose positions or pages')
