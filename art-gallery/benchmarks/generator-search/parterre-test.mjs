import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {parterreSet} from './parterre.mjs'
import {auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

export function verifyParterre(g){
 auditGallery(g);validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 const {order,arc,rotation,signals,parents,mode,theta,radius,offset}=g.lineage
 assert.equal(new Set(parents).size,2)
 assert.deepEqual(parents,signals.map(s=>s.id))
 assert.equal(g.colorPalette.latents.length,12)
 assert.equal(g.colorPalette.design,'parterre')
 const [base,relief,both]=g.images
 assert.deepEqual(relief.colors,g.colorPalette.inkColors)
 assert.deepEqual(base.colors,g.colorPalette.colors)
 assert.equal(relief.normalBoundary,'frame')
 assert.equal(base.field.a.op,'distanceTransform')
 assert.deepEqual(base.field.a.a,both.mask)
 assert.deepEqual(relief.field,both.mask)
 assert.equal(both.mask.op,'multiply')
 const {a:fan,b:spot}=both.mask
 assert.equal(fan.symmetry.mode,'dihedral')
 assert.equal(fan.symmetry.count,order)
 assert.equal(fan.symmetry.angle,rotation)
 assert.equal(fan.a.b.source.op,'traceFlow')
 assert.equal(fan.a.b.source.flow.op,'directionField')
 assert.equal(fan.a.a.amount,arc.level)
 assert.deepEqual(fan.a.a,fan.a.b.source.field)
 assert.equal(spot.shape,'circle')
 assert.equal(spot.radius,radius)
 assert.equal(spot.x,.5+(mode==='side'?offset:0)*Math.cos(theta))
 assert.equal(spot.y,.5+(mode==='side'?offset:0)*Math.sin(theta))
}
if(process.argv[2]==='matched'){
 const [a,b]=[false,true].map(t=>checked(t?'parterreSide':'parterreAxial',parterreSet(t)))
 assert.deepEqual(a.ids,b.ids)
 assert.equal(a.ids.size,128)
 for(const [i,g] of a.results.entries()){
  const q=b.results[i]
  verifyParterre(g)
  verifyParterre(q)
  for(const face of [q.images[0].field.a.a,q.images[1].field,q.images[2].mask]){
   face.b.x=.5
   face.b.y=.5
  }
  q.lineage.mode='axial'
  assert.deepEqual(g,q)
 }
 console.log('64 pairs differ only in positions of the single light. 128 distinct upstream donors.')
}
