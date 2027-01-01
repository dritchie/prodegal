import assert from 'node:assert/strict'
import fs from 'node:fs'
import {flockSet} from './murmuration.mjs'
import {auditFlock} from './flock-audit.mjs'
const root='../../dist/atelier/runs/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
function check(mode,folder){
 const batch=flockSet(mode)
 const ids=new Set(),ramps=new Set()
 const gs=batch.map((g,i)=>{
  stop()
  const path=root+folder+'/'+String(i).padStart(2,'0')
  const saved=JSON.parse(fs.readFileSync(path+'.json'))
  const image=fs.readFileSync(path+'.png')
  for(const off of [16,20])assert.equal(image.readUInt32BE(off),900)
  assert.deepEqual(JSON.parse(JSON.stringify(g)),saved)
  auditFlock(saved)
  for(const id of g.lineage.parents)ids.add(id)
  ramps.add(g.colorPalette.latents.join())
  return saved
 })
 assert.equal(gs.length,64)
 assert.equal(ids.size,64*7)
 assert.equal(ramps.size,64)
 const a=structuredClone(gs[0]),b=structuredClone(gs[0]),c=structuredClone(gs[0])
 a.lineage.structure.at(-1).inputs.a=a.lineage.structure.at(-1).inputs.b
 assert.throws(()=>auditFlock(a),/serial/)
 b.graph.nodes.root.a='aa'
 assert.throws(()=>auditFlock(b))
 c.lineage.forms.splice(2,0,'gabor')
 c.lineage.structure.splice(2,0,{form:'gabor',inputs:{}})
 c.lineage.structure.at(-1).inputs.a=(c.lineage.forms.length-2)+'.art'
 assert.throws(()=>auditFlock(c),/duplicate/)
 return gs
}
const first=check('slope','flockSlope'),second=check('fringe','flockFringe')
for(const [i,g] of first.entries()){
 const other=second[i]
 assert.deepEqual(g.lineage.parents,other.lineage.parents)
 assert.deepEqual(g.colorPalette,other.colorPalette)
 const p=g.graph.nodes.aa.genome.images[0].field.b
 const q=other.graph.nodes.aa.genome.images[0].field.b
 assert(Math.abs(q.amount-p.amount-.235)<1e-12)
 assert.equal(q.a.op,'ridge')
 assert.deepEqual(p.a,q.a.a)
 p.amount=q.amount
 p.a={op:'ridge',a:p.a}
 assert.deepEqual(g.graph,other.graph)
}
console.log('Verified 128 native replays with identical marks, colors and light outside the pressure path')
