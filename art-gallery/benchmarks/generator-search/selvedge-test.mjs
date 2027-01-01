// Sample 32 paired page keys as well as the three actual gallery keys.
// Run with "pages" for construction and "positions" for rendered replays.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {verifySounding} from './soundings-test.mjs'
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
function check(g){verifySounding(g)}
if(process.argv[2]==='pages'){
 let total=0
 for(const page of [0,1,2,...Array.from({length:32},(_,i)=>i+16)]){
  stop()
  const key=220480+page
  const [a,b]=[1700,1720].map(v=>portfolio(v,forest(v,plan,key),key))
  const changed=b.flatMap((g,i)=>g.lineage.experiment==='soundings'?[i]:[])
  assert.equal(changed.length,key%2)
  assert.equal(b.length,64)
  const all=b.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id))
  assert.equal(new Set(all).size,all.length)
  assert.equal(b.filter(g=>g.lineage.experiment==='tides'&&g.lineage.mode==='banks').length,key%2)
  assert.equal(b.filter(g=>g.lineage.experiment==='flint').length,key%2)
  assert.equal(b.filter(g=>g.lineage.experiment==='facets').length,5-key%2)
  assert.equal(b.filter(g=>g.lineage.experiment==='casement').length,1-key%2)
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
    assert.equal(a[i].lineage.experiment,'soundings')
    assert.equal(a[i].lineage.mode,'shore')
    const prior=new Set(a.flatMap(t=>(t.lineage.signals??[]).map(s=>s.id).concat(t.lineage.parents??[])))
    assert(g.lineage.parents.every(id=>!prior.has(id)))
    assert.equal(g.lineage.deal.cycle,130)
    assert.deepEqual(g.colorPalette,a[i].colorPalette)
    total++
   }else assert.deepEqual(a[i],g)
  }
  console.log('gallery',key,changed)
 }
 assert.equal(total,17)
 console.log('Verified 35 pages in pairs, 17 single replacements')
}else if(process.argv[2]==='positions'){
 const ramps=new Set(),donors=new Set(),subjects=new Set(),old=new Set(),priority=new Set(),fallback=[]
 const last=[new Map(),new Map()],repeats=[[],[]]
 for(let i=0;i<64;i++){
  stop()
  const item=read('selvedge/key-'+i),id='/'+String(i).padStart(2,'0')
  const a=read('selvedgeOld'+id),b=read('selvedgeNew'+id)
  assert.equal(item.unchanged,63)
  assert.equal(item.key,457001+i*2)
  assert.equal(a.lineage.experiment,'soundings')
  assert.equal(a.lineage.mode,"shore")
  auditGallery(a);validateProgram(a);validateProgram(renderPrograms(a));assertDistinctBlends(a)
  check(b)
  assert.deepEqual(a.colorPalette,b.colorPalette)
  assert.equal(a.lineage.seed,b.lineage.seed)
  assert.equal(a.images[1].field.b.source.seed,b.images[1].field.b.source.seed)
  assert(a.lineage.parents.every(id=>!b.lineage.parents.includes(id)))
  const {row,index,seat,cycle}=b.lineage.deal
  assert.equal(cycle,130)
  assert.equal(seat,Math.floor(item.key/2)%130)
  assert.equal(index,(seat+(row%2)*65+Math.floor(row/2)*32%65)%130)
  const subject=b.lineage.parents[1]
  if(row<2){
   assert(!priority.has(subject))
   priority.add(subject)
  }else fallback.push(i)
  subjects.add(subject)
  old.add(a.lineage.parents[1])
  for(const [side,g] of [a,b].entries()){
   const id=g.lineage.parents[1],map=last[side]
   if(map.has(id))repeats[side].push([map.get(id),i,i-map.get(id)])
   map.set(id,i)
  }
  for(const p of b.lineage.parents)donors.add(p)
  for(const g of [a,b])ramps.add(g.colorPalette.latents.join())
 }
 assert.equal(ramps.size,64)
 console.log('Old distinct',old.size,'new distinct',subjects.size,'third or later picks',fallback,'repeats with gaps',JSON.stringify(repeats))
 console.log('64 matched replacements, 64 matched palettes,',donors.size,'signal donors for 128 uses,',subjects.size,'different subjects')
}else throw Error('Choose pages or positions')
