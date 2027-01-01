import assert from 'node:assert/strict'
import {radiiSet} from './radii.mjs'
import {checked} from './air-test.mjs'
import {audit} from './forest.mjs'
import {auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function verifyRadius(g){
 auditGallery(g);validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 const {mode,order,arc,parents,signals}=g.lineage
 assert.equal(g.images.length,1)
 assert.deepEqual(parents,signals.map(s=>s.id))
 assert.equal(new Set(parents).size,2)
 assert(order>=4&&order<=11)
 assert(arc.hi-arc.lo>=.104)
 assert.equal(g.colorPalette.latents.length,12)
 const img=g.images[0]
 assert.equal(img.normalBoundary,'frame')
 assert.deepEqual(img.colors,g.colorPalette.colors)
 const f=img.field
 if(mode==='field'){
  assert.equal(f.op,'fold')
  assert.equal(f.sectors,order)
  assert.equal(g.pipeline.length,0)
 }else{
  assert.equal(mode,'paint')
  assert.equal(g.pipeline.length,1)
  const {op,symmetry:t}=g.pipeline[0]
  assert.equal(op,'transform')
  assert.equal(t.mode,'dihedral')
  assert.equal(t.variation,'none')
  assert.equal(t.count,order)
  assert.equal(t.angle,Math.PI/order)
 }
 const h=mode==='field'?f.a:f
 assert.equal(h.op,'multiply')
 assert.equal(h.a.op,'mix')
 assert.equal(h.b.shape,'circle')
 assert.equal(h.b.radius,g.lineage.radius)
 const stroke=h.a.b.source
 assert.equal(stroke.op,'traceFlow')
 assert.equal(stroke.flow.op,'directionField')
 assert.deepEqual(h.a.a,stroke.field)
 assert.equal(stroke.seed,g.lineage.seed)
 return h
}
if(process.argv[2]==='paired'){
 const left=checked('radiiField',radiiSet(false)),right=checked('radiiPaint',radiiSet(true))
 assert.equal(left.ids.size,128)
 assert.deepEqual(left.ids,right.ids)
 for(const [i,g] of left.results.entries()){
  const q=right.results[i],height=verifyRadius(g)
  assert.deepEqual(height,verifyRadius(q))
  assert.deepEqual(g.lineage.signals,q.lineage.signals)
  assert.deepEqual(g.colorPalette,q.colorPalette)
  assert.deepEqual({...g.images[0],field:height},q.images[0])
 }
 const test=form=>({form,inputs:{}})
 assert.throws(()=>audit([test('transform/dihedral/scalar'),test('post/transform/dihedral')]),/duplicate producer/)
 console.log('64 matched surface and palette pairs. 128 disjoint sources. Verified both native replays.')
}
