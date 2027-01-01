import fs from 'node:fs'
import assert from 'node:assert/strict'
import {audit} from './forest.mjs'
import {auditNested} from './nested.mjs'
import {bedSet} from './bed.mjs'
import {goldSet,safeRay} from './golden.mjs'
import {plumeSet} from './murmuration.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'

const root='../../dist/atelier/runs/'
function verify(name,batch,n){
 const sources=new Set(),palettes=new Set()
 const native=batch.map((g,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const path=root+name+'/'+String(i).padStart(2,'0')
  const saved=JSON.parse(fs.readFileSync(path+'.json'))
  const image=fs.readFileSync(path+'.png')
  assert.equal(image.readUInt32BE(16),900)
  assert.equal(image.readUInt32BE(20),900)
  assert.deepEqual(JSON.parse(JSON.stringify(g)),saved)
  validateProgram(saved)
  validateProgram(renderPrograms(saved))
  assertDistinctBlends(saved)
  for(const id of saved.lineage.parents)sources.add(id)
  palettes.add(saved.colorPalette.latents.join())
  if(saved.lineage.experiment==='plumes'){
   auditNested(saved.lineage.structure)
   const bad=structuredClone(saved.lineage.structure)
   bad.at(-1).inputs.a=bad.at(-1).inputs.b
   assert.throws(()=>auditNested(bad),/serial/)
   const parts=saved.graph.nodes
   const marks=parts.aa.genome.images[0].field
   assert.equal(marks.op,'multiply')
   assert.equal(marks.a.a.op,'gabor')
   assert.equal(marks.a.a.guideBoundary,'clamp')
   assert.deepEqual(marks.a.a.driver,marks.b.a)
   assert.deepEqual(marks.b.a,parts.ab.genome.images[0].field)
  }else{
   const forms=saved.lineage.forms.map(form=>({form,inputs:{}}))
   audit(forms)
   assert.throws(()=>audit([...forms,forms[0]]),/duplicate/)
   const [paper,ink,overlay]=saved.images
   if(saved.lineage.experiment==='bed'){
    assert.deepEqual(overlay.mask.a,ink.field.a)
    assert.deepEqual(ink.field.a.b.a,paper.field)
    assert.deepEqual(ink.field.b.source.field,ink.field.a)
   }else{
    assert.deepEqual(overlay.mask.a,ink.field)
    assert.deepEqual(paper.field.b.source.flow.field,ink.field)
    assert.deepEqual(paper.field.b.source.field,ink.field)
   }
  }
  return saved
 })
 assert.equal(batch.length,64)
 assert.equal(sources.size,64*n)
 assert.equal(palettes.size,64)
 console.log(name,64,'native replays, unique palettes and',sources.size,'unique donors')
 return native
}
function compare(a,b,edit){
 for(let i=0;i<64;i++){
  const expected=structuredClone(a[i])
  expected.lineage.mode=b[i].lineage.mode
  function walk(v){
   if(!v||typeof v!=='object')return
   edit(v,expected.lineage)
   for(const child of Object.values(v))walk(child)
  }
  walk(expected)
  assert.deepEqual(expected,b[i])
 }
}
compare(verify('bedEven',bedSet(false),4),verify('bedOpen',bedSet(true),4),v=>{
 if(v.op==='linearRemap')Object.assign(v,{outputMin:.035,outputMax:1.23})
})
compare(verify('plumeLevel',plumeSet(false),7),verify('plumeGuide',plumeSet(true),7),(v,m)=>{
 if(v.op==='gabor')v.guideInfluence=m.strength
})
const spokes=verify('weftSpoke',goldSet(false),5),turns=verify('weftTurn',goldSet(true),5)
const aligned=verify('weftAxis',goldSet(true,true),5)
compare(spokes,turns,(v,m)=>{
 if(v.mode==='logPolar'){
  const i=(m.seed-1221530000)/8
  v.spiral=turns[i].images[1].field.a.symmetry.spiral
  assert.equal(Math.abs(v.spiral),(Math.sqrt(5)-1)/2)
 }
})
compare(turns,aligned,v=>{
 if(v.mode==='logPolar')Object.assign(v,safeRay(v))
})
// Independently count pixel centers whose x or y probe crosses the ray.
// atan2 jumps only behind the origin. Track straddles of that half-line.
function crossings({cx,cy,angle},n){
 const s=Math.sin(angle),c=Math.cos(angle)
 let count=0
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=x+.5-n*(cx+.5),v=y+.5-n*(cy+.5)
  if(c*u+s*v>=0)continue
  const z=c*v-s*u
  if(z*(z-.25*s)<=0||z*(z+.25*c)<=0)count++
 }
 return count
}
for(const n of [96,192,900]){
 const counts=gs=>gs.map(g=>crossings(g.images[1].field.a.symmetry,n))
 const before=counts(turns),after=counts(aligned)
 assert(after.every(k=>k===0))
 console.log(n,before.filter(k=>k>0).length,'drawings with straddles,',before.reduce((x,y)=>x+y,0),'probes to zero')
}
console.log('Verified all paired changes in isolation')
