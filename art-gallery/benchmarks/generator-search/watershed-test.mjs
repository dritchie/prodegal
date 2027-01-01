import assert from 'node:assert/strict'
import {branching,watershedSet} from './watershed.mjs'
import {checked} from './air-test.mjs'
import {context,geometryModel} from '../../dist/fields.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
export function verifyTree(g){
 const l=g.lineage,{stats}=l
 assert.equal(new Set(l.parents).size,3)
 const [ground,light,top]=renderPrograms(g).images
 const opening=l.mode==='channels'?top.mask:top.mask.a
 assert.equal(opening.op,'threshold')
 assert.equal(stats.radius,opening.amount)
 assert.equal(opening.a.op,'distanceTransform')
 const tree=opening.a.a
 assert.equal(tree.op,'branches')
 assert.deepEqual(tree.driver,ground.field)
 assert.deepEqual(light.field.b.source.field.a,opening.a)
 assert.deepEqual(light.field.b.source.field.b.a,light.field.a)
 const recovered=branching(geometryModel(tree,{...context(900),nativeResolution:true}))
 assert.deepEqual({...stats,...recovered},stats)
 assert(recovered.order>=3&&recovered.forks>=3&&recovered.longest>=.46)
 assert(stats.fraction>.129&&stats.fraction<.541)
 audit(l.forms.map(form=>({form,inputs:{}})))
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
}
if(process.argv[2]==='pairs'){
 const a=checked('watershedTree',watershedSet(false)),b=checked('watershedGap',watershedSet(true))
 assert.equal(a.ids.size,192)
 assert.deepEqual(a.ids,b.ids)
 for(const [i,g] of a.results.entries()){
  const h=b.results[i]
  verifyTree(g);verifyTree(h)
  assert.deepEqual(g.lineage.parents,h.lineage.parents)
  assert.deepEqual(g.colorPalette,h.colorPalette)
  assert.deepEqual(g.images.slice(0,2),h.images.slice(0,2))
  assert.equal(g.images[2].mask.op,'invert')
  assert.deepEqual(g.images[2].mask.a,h.images[2].mask)
 }
 console.log('64 identical canopies, surfaces, reliefs and palettes, 192 distinct donors, only the mask flips')
}
