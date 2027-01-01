import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {damaskSet} from './damask.mjs'
import {auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
import {transformScalar} from '../../dist/spatial.js'
import {audit} from './forest.mjs'
export function checkDamask(g){
 const [ground,ink,top]=g.images
 const {mode,parents,signals,cut,repeat}=g.lineage
 assert.equal(new Set(parents).size,2)
 assert.deepEqual(signals.map(s=>s.id),parents)
 assert.equal(g.colorPalette.latents.length,12)
 assert.deepEqual(ground.field.symmetry,{mode:'tile',...repeat})
 assert.equal(ground.field.op,'transform')
 assert.equal(ground.field.a.op,'symmetry')
 assert.deepEqual(ground.field.a.symmetry,{mode:'mirrorXY',angle:0})
 assert.equal(ground.field.a.a.op,'linearRemap')
 assert.equal(ground.normalBoundary,'frame')
 assert.equal(top.mask.op,'threshold')
 assert.equal(top.mask.amount,cut.level)
 assert.deepEqual(top.mask.a,ink.field.a)
 const stroke=ink.field.b.source
 assert.equal(ink.field.b.channel,'coverage')
 assert.equal(stroke.op,'traceFlow')
 assert.deepEqual(stroke.field,top.mask.a)
 assert.equal(stroke.flow.op,'directionField')
 assert.deepEqual(stroke.flow.field,mode==='tile'?ground.field:top.mask.a)
 assert(['tile','opening'].includes(mode))
 auditGallery(g);validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 return {...stroke,flow:{...stroke.flow,field:null}}
}
if(process.argv[2]==='pairs'){
 const [left,right]=[true,false].map(tiled=>checked(tiled?'damaskTile':'damaskOpen',damaskSet(tiled)))
 assert.equal(left.ids.size,128)
 assert.deepEqual(left.ids,right.ids)
 const n=900
 // Test with a deliberately discontinuous boundary before reflection.
 const plane=Float32Array.from({length:n*n},(_,i)=>(i%900+Math.floor(i/900)*2)/(3*n))
 const tile=transformScalar(plane,n,left.results[0].images[0].field.a.symmetry)
 for(let j=0;j<n;j++){
  assert.equal(tile[j*n],tile[j*n+n-1])
  assert.equal(tile[j],tile[j+n*(n-1)])
 }
 for(const [i,x] of left.results.entries()){
  const y=right.results[i]
  assert.deepEqual(checkDamask(x),checkDamask(y))
  assert.deepEqual(x.images[0],y.images[0])
  assert.deepEqual(x.images[2],y.images[2])
  assert.deepEqual(x.colorPalette,y.colorPalette)
  assert.equal(x.images[1].field.amount,y.images[1].field.amount)
  assert.deepEqual(x.lineage.signals,y.lineage.signals)
 }
 const node=form=>({form,inputs:{}})
 for(const key of ['symmetry','transform'])assert.throws(()=>audit([node(key+'/mirrorXY/scalar'),node(key+'/tile/scalar')]),/duplicate producer/)
 console.log('Matched 64 pairs, 128 disjoint sources, verified reflected boundaries and pen wiring.')
}
