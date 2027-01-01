import fs from 'node:fs'
import assert from 'node:assert/strict'
import {planktonSet} from './plankton.mjs'
import {auditNested} from './nested.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
const root='../../dist/atelier/runs/'
const set=[planktonSet(false),planktonSet(true)]
const ramps=new Set(),sources=new Set()
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const [a,b]=['foldPlain','foldHalo'].map((bank,k)=>{
  const path=root+bank+'/'+String(i).padStart(2,'0')
  const saved=JSON.parse(fs.readFileSync(path+'.json'))
  const image=fs.readFileSync(path+'.png')
  assert.equal(image.readUInt32BE(16),900)
  assert.equal(image.readUInt32BE(20),900)
  assert.deepEqual(JSON.parse(JSON.stringify(set[k][i])),saved)
  validateProgram(saved)
  assertDistinctBlends(saved)
  auditNested(saved.lineage.structure)
  const bad=structuredClone(saved.lineage.structure)
  bad.at(-1).inputs.a=bad.at(-1).inputs.b
  assert.throws(()=>auditNested(bad),/serial/)
  const duplicate=structuredClone(saved.lineage.structure)
  duplicate.splice(-1,0,{form:'flame',inputs:{}})
  assert.throws(()=>auditNested(duplicate),/duplicate/)
  return saved
 })
 assert.deepEqual(a.lineage.model,b.lineage.model)
 assert.deepEqual(a.lineage.parents,b.lineage.parents)
 assert.deepEqual(a.colorPalette,b.colorPalette)
 ramps.add(a.colorPalette.latents.join())
 for(const id of a.lineage.parents)sources.add(id)
 const parts=b.graph.nodes
 const orbit=parts.aa.genome.images[0].field
 const field=parts.ab.genome.images[0].field
 assert.equal(orbit.op,'flame')
 assert.equal(orbit.orbitGrid,900)
 assert.equal(field.op,'mix')
 assert.equal(field.b.op,'invert')
 assert.equal(field.b.a.op,'threshold')
 assert.equal(field.b.a.a.op,'distanceTransform')
 assert.deepEqual(field.b.a.a.a,orbit)
 const {projected:p,turns}=a.lineage.model
 for(const [j,t] of orbit.transforms.entries()){
  const u=t.scale*Math.cos(t.angle),v=t.scale*Math.sin(t.angle)
  assert(t.scale>0&&t.scale<1)
  for(const k of [0,1]){
   const [x,y]=k?p.at(-1):p[0]
   const [a,b]=p[j+(turns[j]?1-k:k)]
   assert(Math.hypot(x*u-y*v+t.x-a,x*v+y*u+t.y-b)<1e-9)
  }
 }
 parts.ab.genome.images[0].field=field.a
 assert.deepEqual(a.graph,b.graph)
}
assert.equal(ramps.size,64)
assert.equal(sources.size,384)
console.log('Verified 128 native drawings, 384 donors, segment endpoints, serial topology, orbit and halo isolation')
