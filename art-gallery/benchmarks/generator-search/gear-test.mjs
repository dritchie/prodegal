import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gearSet} from './gear.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const root='../../dist/atelier/runs/'
const bank=JSON.parse(fs.readFileSync(root+'references/forest.json'))
const all=new Set(),colors=new Set()
const generated=['whole','light'].map(mode=>gearSet(mode))
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const load=(name,j)=>{
  const g=JSON.parse(JSON.stringify(generated[j][i]))
  if(!process.argv.includes('--dry'))assert.deepEqual(g,JSON.parse(fs.readFileSync(root+name+'/'+String(i).padStart(2,'0')+'.json')))
  assertDistinctBlends(g)
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  const {root:h,a,b}=g.graph.nodes
  assert.equal(h.method,'shade')
  assert.equal(h.materialChannel,'luminance')
  assert.deepEqual(h.stack,[])
  assert.equal(a.genome.images[0].treatment,'relief')
  assert.equal(b.genome.images[0].treatment,'applyPalette')
  const refs=g.lineage.signals.map(s=>bank[s.id][s.j])
  assert.deepEqual(refs.map(n=>n.form),['post/transform/dihedral','hybrid/shade',g.lineage.type,g.lineage.grain,'fluid'])
  assert.equal(h.controls.shade.blurRadius,refs[1].params['shade.blurRadius'])
  assert.deepEqual(g.lineage.signals.map(s=>s.id),g.lineage.parents)
  assert.equal(g.lineage.count,refs[0].params.count)
  assert.equal(h.pipeline.length,1-j)
  assert.equal(a.genome.pipeline.length,j)
  const transform=(j?a.genome:h).pipeline.shift()
  assert.equal(transform.op,'transform')
  assert.equal(transform.symmetry.mode,'dihedral')
  assert.equal(transform.symmetry.angle,refs[0].params.angle)
  assert.equal(transform.symmetry.count,g.lineage.count)
  return {graph:g.graph,palette:g.colorPalette,transform,parents:g.lineage.parents}
 }
 const before=load('gearWhole',0),after=load('gearLight',1)
 assert.deepEqual(before,after)
 for(const id of after.parents){
  assert(!all.has(id))
  all.add(id)
 }
 colors.add(after.palette.latents.join())
}
assert.equal(all.size,320)
assert.equal(colors.size,64)
console.log('Matched 64 pairs with 320 unique sources and 64 continuous palettes')
