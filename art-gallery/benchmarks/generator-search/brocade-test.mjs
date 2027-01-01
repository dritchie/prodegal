import assert from 'node:assert/strict'
import {brocadeSet} from './brocade.mjs'
import {checked} from './air-test.mjs'
import {auditGallery} from './flock-audit.mjs'
import {audit} from './forest.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

export function checkBrocade(g){
 auditGallery(g)
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 const {mode,cut,mapping,signals,parents}=g.lineage
 assert.equal(g.images.length,3)
 assert.equal(new Set(parents).size,2)
 assert.deepEqual(parents,signals.map(s=>s.id))
 assert.equal(g.colorPalette.latents.length,12)
 const [ground,ink,top]=g.images
 assert.equal(ground.normalBoundary,'frame')
 assert.equal(top.mask.op,'threshold')
 assert.equal(top.mask.amount,cut.level)
 assert.deepEqual(top.mask.a,ink.field.a)
 assert.equal(ink.field.b.source.op,'contourBands')
 assert.deepEqual(ink.field.b.source.field,ink.field.a)
 assert.equal(top.opacity,1)
 assert.deepEqual(ground.colors,g.colorPalette.colors)
 assert.deepEqual(ink.colors,g.colorPalette.inkColors)
 const whole=mode==='entire'
 assert.equal(whole||mode==='ground',true)
 assert.equal(g.pipeline.length,Number(whole))
 const tile=whole?g.pipeline[0]:ground.field
 assert.equal(tile.op,'transform')
 assert.deepEqual(tile.symmetry,{mode:'wallpaper',...mapping})
 const field=whole?ground.field:tile.a
 assert.equal(field.op,'linearRemap')
 return {...ground,field}
}
if(process.argv[2]==='pairs'){
 const [left,right]=[true,false].map(whole=>checked(whole?'brocadeAll':'brocadeCut',brocadeSet(whole)))
 assert.equal(left.ids.size,128)
 assert.deepEqual(left.ids,right.ids)
 for(const [i,x] of left.results.entries()){
  const y=right.results[i]
  assert.deepEqual(checkBrocade(x),checkBrocade(y))
  assert.deepEqual(x.images.slice(1),y.images.slice(1))
  assert.deepEqual(x.colorPalette,y.colorPalette)
  for(const key of ['seed','cut','signals','mapping'])assert.deepEqual(x.lineage[key],y.lineage[key])
 }
 const form=name=>({form:name,inputs:{}})
 assert.throws(()=>audit([form('post/transform/wallpaper'),form('transform/wallpaper/scalar')]),/duplicate producer/)
 assert.throws(()=>audit([form('mix/vector'),form('mix')]),/duplicate producer/)
 console.log('Verified 64 paired mappings, 128 distinct sources, 128 native programs.')
}
