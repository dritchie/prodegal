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
 const [ground,paint,cut]=g.images
 const {a:pattern,b:line}=paint.field
 assert.equal(paint.field.op,'mix')
 assert.equal(paint.normalBoundary,'frame')
 assert.equal(pattern.a.a.op,'physarum')
 assert.equal(pattern.b.a.a.a.op,'branches')
 assert.deepEqual(pattern.a.a.driver,pattern.b)
 assert.equal(line.op,'growth')
 assert.equal(line.initialContours.op,'isocontour')
 assert.deepEqual(line.initialContours.a,pattern)
 assert.deepEqual(line.flow,pattern.a.a.flow)
 assert.deepEqual(line.driver,ground.field)
 assert.deepEqual(cut.mask,{op:'add',a:pattern,b:line})
 assert.deepEqual(paint.colors,g.colorPalette.inkColors)
 assert.deepEqual(ground.colors,g.colorPalette.colors)
}
if(process.argv[2]==='pages'){
 let total=0
 for(const page of [0,1,2,...Array.from({length:32},(_,i)=>i+16)]){
  stop()
  const key=215360+page
  const [a,b]=[1620,1640].map(v=>portfolio(v,forest(v,plan,key),key))
  const changed=b.flatMap((g,i)=>g.lineage.experiment==='trail-weave'?[i]:[])
  assert.equal(changed.length,1-key%2)
  assert.equal(b.length,64)
  assert.equal(new Set(b.map(g=>g.colorPalette.latents.join())).size,64)
  assert.equal(b.filter(g=>!g.lineage.experiment).length,14)
  assert.equal(b.filter(g=>g.lineage.experiment==='counterchange').length,6)
  assert.equal(b.filter(g=>g.lineage.experiment==='fibers').length,3)
  assert.equal(b.filter(g=>g.lineage.experiment==='whorl').length,1)
  for(const [i,g] of b.entries()){
   if(changed.includes(i)){
    check(g)
    assert.equal(a[i].lineage.experiment,'shale')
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
  const item=read('silk/key-'+i),id='/'+String(i).padStart(2,'0')
  const a=read('silkOld'+id),b=read('silkNew'+id)
  assert.equal(item.unchanged,63)
  assert.equal(item.key,409000+i*2)
  assert.equal(a.lineage.experiment,'shale')
  check(b)
  for(const p of b.lineage.parents)donors.add(p)
  for(const g of [a,b])ramps.add(g.colorPalette.latents.join())
 }
 assert.equal(ramps.size,128)
 console.log('64 matched replacements, 128 distinct palettes,',donors.size,'signal donors for 320 uses')
}else throw Error('Choose pages or positions')
