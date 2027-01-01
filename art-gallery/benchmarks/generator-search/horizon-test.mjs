import fs from 'node:fs'
import assert from 'node:assert/strict'
import {horizonSet} from './horizon.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const root='../../dist/atelier/runs/'
const bank=JSON.parse(fs.readFileSync(root+'references/forest.json'))
function verify(mode,name){
 const used=new Set([253,183,2422,794,2154]),palettes=new Set()
 const samples=horizonSet(mode).map((g,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const file=root+name+'/'+String(i).padStart(2,'0')+'.json'
  const saved=JSON.parse(fs.readFileSync(file))
  assert.deepEqual(JSON.parse(JSON.stringify(g)),saved)
  audit(g.lineage.forms.map(form=>({form,inputs:{}})))
  assertDistinctBlends(saved)
  const {signals,parents}=saved.lineage
  assert.equal(new Set(parents).size,3)
  assert.deepEqual(signals.map(x=>x.id),parents)
  for(const id of parents){assert(!used.has(id));used.add(id)}
  palettes.add(g.colorPalette.latents.join())
  const [map,cut,fill]=signals.map(s=>bank[s.id][s.j])
  assert.equal(cut.form,'threshold')
  assert.equal(fill.form,'linearRemap')
  assert.notEqual(signals[1].kind,signals[2].kind)
  const image=saved.images[0],f=image.field
  const transform=mode==='whole'?saved.pipeline.shift():f.b
  if(mode==='surface')f.b=f.b.a
  const sym=transform.symmetry
  assert.equal(transform.op,'transform')
  assert.equal(sym.mode,'hyperbolic')
  assert.equal(sym.p,map.params.p)
  assert.equal(sym.q,map.params.q)
  assert(1/sym.p+1/sym.q<.5)
  assert.equal(sym.view,'halfPlane')
  assert.equal(sym.boundary,'mirror')
  assert.equal(f.op,'difference')
  assert.equal(f.a.op,'linearRemap')
  assert.equal(f.b.op,'threshold')
  assert.deepEqual(saved.pipeline.map(p=>p.op),['soften'])
  for(const [node,s] of [[f.b.a,signals[1]],[f.a.a,signals[2]]]){
   const leaf=node.source??node
   assert.equal(leaf.op,s.kind)
   const params=bank[s.id][s.prev].params
   if(params.seed===undefined){
    assert.equal(s.kind,'shapes')
    assert.equal(leaf.shape,params.shape)
    assert.equal(leaf.profile,params.profile)
   }else assert.equal(leaf.seed,params.seed)
  }
  delete saved.lineage
  return {signals,sym,saved}
 })
 assert.equal(used.size,197)
 assert.equal(palettes.size,64)
 return samples
}
assert.deepEqual(verify('whole','horizonWhole'),verify('surface','horizonSurface'))
console.log('64 pairs, matching charts and pigment, only transform location changed. 192 unique donors.')
