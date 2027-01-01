// Sample 32 paired page keys as well as the three actual gallery keys.
// Run with "pages" for construction and "positions" for rendered replays.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {forest} from './forest.mjs'
import {portfolio} from './mass-plan.mjs'
import {auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

const root='../../dist/atelier/runs/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
const read=k=>JSON.parse(fs.readFileSync(root+k+'.json'))
const plan={depth:16,splice:.25,rarity:1.36}
function check(g){
 auditGallery(g)
 assertDistinctBlends(g)
 validateProgram(g);validateProgram(renderPrograms(g))
 const t=g.lineage
 assert.equal(t.experiment,'casement')
 assert.equal(t.parents.length,4)
 assert.equal(new Set(t.parents).size,4)
 const [base,light,cover]=g.images
 if(t.mode==='boundary'){
  assert.equal(t.colorDesign,'inlay')
  assert.equal(light.field.source.field.distanceMode,'boundaries')
  assert.deepEqual(cover.mask.a.b,light.field.source.field)
  assert.deepEqual(cover.mask.a.a,base.field)
  assert.equal(light.normalBoundary,'frame')
 }else{
  assert(['cells','reaction'].includes(t.mode))
  assert.equal(t.colorDesign,'muntin')
  assert.equal(g.images.length,1)
  assert.equal(base.field.op,'warp')
  assert.equal(base.field.b.op,'tiles')
  assert.equal(base.field.a.op,t.mode)
  assert.equal(base.normalBoundary,'frame')
  assert.equal(base.field.boundary,'mirror')
 }
}
if(process.argv[2]==='pages'){
 let total=0
 for(const page of [0,1,2,...Array.from({length:32},(_,i)=>i+16)]){
  stop()
  const key=217280+page
  const [a,b]=[1640,1670].map(v=>portfolio(v,forest(v,plan,key),key))
  const changed=b.flatMap((g,i)=>g.lineage.experiment==='casement'?[i]:[])
  assert.equal(changed.length,1-key%2)
  assert.equal(b.length,64)
  const all=b.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id))
  assert.equal(new Set(all).size,all.length)
  assert.equal(b.filter(g=>g.lineage.experiment==='facets').length,5)
  assert.equal(b.filter(g=>g.lineage.experiment==='currents'&&g.lineage.mode==='finer').length,3)
  assert.equal(b.filter(g=>g.lineage.experiment==='trail-weave').length,1-key%2)
  assert.equal(b.filter(g=>g.lineage.experiment==='leading').length,Number(key%4===1))
  assert.equal(b.filter(g=>g.lineage.experiment==='undertow').length,1-key%2)
  assert.equal(new Set(b.map(g=>g.colorPalette.latents.join())).size,64)
  assert.equal(b.filter(g=>!g.lineage.experiment).length,14)
  assert.equal(b.filter(g=>g.lineage.experiment==='counterchange').length,6)
  assert.equal(b.filter(g=>g.lineage.experiment==='fibers').length,3)
  assert.equal(b.filter(g=>g.lineage.experiment==='whorl').length,1)
  for(const [i,g] of b.entries()){
   if(changed.includes(i)){
    check(g)
    assert.equal(g.lineage.kind,'keeper-forest')
    if(g.lineage.mode==='boundary')assert.equal(g.lineage.groundForm,g.lineage.forms[0])
    assert.equal(a[i].lineage.experiment,'routing')
    assert.equal(a[i].lineage.mode,'shade')
    assert.equal(g.lineage.mode,['boundary','cells','reaction'][(key/2)%3])
    const prior=new Set(a.flatMap(t=>(t.lineage.signals??[]).map(s=>s.id)))
    assert(g.lineage.parents.every(id=>!prior.has(id)))
    total++
   }else assert.deepEqual(a[i],g)
  }
  console.log('gallery',key,changed)
 }
 assert.equal(total,18)
 console.log('Verified 35 pages in pairs, 18 single replacements')
}else if(process.argv[2]==='positions'){
 const ramps=new Set(),donors=new Set()
 for(let i=0;i<64;i++){
  stop()
  const item=read('casement/key-'+i),id='/'+String(i).padStart(2,'0')
  const a=read('casementOld'+id),b=read('casementNew'+id)
  assert.equal(item.unchanged,63)
  assert.equal(item.key,427000+i*2)
  assert.equal(a.lineage.experiment,'routing')
  assert.equal(a.lineage.mode,"shade")
  auditGallery(a);validateProgram(a);validateProgram(renderPrograms(a));assertDistinctBlends(a)
  check(b)
  for(const p of b.lineage.parents)donors.add(p)
  for(const g of [a,b])ramps.add(g.colorPalette.latents.join())
 }
 assert.equal(ramps.size,128)
 console.log('64 matched replacements, 128 distinct palettes,',donors.size,'signal donors for 256 uses')
}else throw Error('Choose pages or positions')
