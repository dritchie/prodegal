// Sample 32 paired page keys as well as the three actual gallery keys.
// Run with "pages" for construction and "positions" for rendered replays.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {verifyRadius} from './radii-test.mjs'
import {verifyParterre} from './parterre-test.mjs'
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
function check(g,key){
 assert.equal(g.lineage.experiment,'tessera')
 assert.equal(g.lineage.method,key%4===0?'parterre':'radii')
 if(g.lineage.method==='radii')verifyRadius(g)
 else verifyParterre(g)
}
if(process.argv[2]==='pages'){
 let total=0
 for(const page of [0,1,2,...Array.from({length:32},(_,i)=>i+16)]){
  stop()
  const key=219840+page
  const [a,b]=[1700,1710].map(v=>portfolio(v,forest(v,plan,key),key))
  const changed=b.flatMap((g,i)=>g.lineage.experiment==='tessera'?[i]:[])
  assert.equal(changed.length,1-key%2)
  assert.equal(b.filter(g=>g.lineage.experiment==='soundings').length,key%2)
  assert.equal(b.filter(g=>g.lineage.experiment==='islets').length,1-key%2)
  assert.equal(b.filter(g=>g.lineage.experiment==='routing'&&g.lineage.mode==='dihedral').length,key%2)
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
    check(g,key)
    assert.equal(g.lineage.kind,'keeper-forest')
    assert.equal(a[i].lineage.experiment,'routing')
    assert.equal(a[i].lineage.mode,'dihedral')
    const prior=new Set(a.flatMap(t=>(t.lineage.signals??[]).map(s=>s.id).concat(t.lineage.parents??[])))
    assert(g.lineage.parents.every(id=>!prior.has(id)))
    total++
   }else assert.deepEqual(a[i],g)
  }
  console.log('gallery',key,changed)
 }
 assert.equal(total,18)
 console.log('Verified 35 pages in pairs, 18 single replacements')
}else if(process.argv[2]==='positions'){
 const ramps=new Set(),donors=new Set(),subjects=new Set()
 for(let i=0;i<64;i++){
  stop()
  const item=read('tessera/key-'+i),id='/'+String(i).padStart(2,'0')
  const a=read('tesseraOld'+id),b=read('tesseraNew'+id)
  assert.equal(item.unchanged,63)
  assert.equal(item.key,451000+i*2)
  assert.equal(a.lineage.experiment,'routing')
  assert.equal(a.lineage.mode,"dihedral")
  auditGallery(a);validateProgram(a);validateProgram(renderPrograms(a));assertDistinctBlends(a)
  check(b,item.key)
  subjects.add(b.lineage.parents[1])
  for(const p of b.lineage.parents)donors.add(p)
  for(const g of [a,b])ramps.add(g.colorPalette.latents.join())
 }
 assert.equal(ramps.size,128)
 console.log('64 matched replacements, 128 distinct palettes,',donors.size,'signal donors for 128 uses,',subjects.size,'different subjects')
}else throw Error('Choose pages or positions')
