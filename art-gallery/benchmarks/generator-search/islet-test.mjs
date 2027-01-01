import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {isletSet} from './islets.mjs'
import {auditGallery} from './flock-audit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function verifyIslet(g){
 const t=g.lineage
 auditGallery(g);assertDistinctBlends(g)
 validateProgram(g);validateProgram(renderPrograms(g))
 assert.equal(t.kind,'keeper-forest')
 assert.equal(t.experiment,'islets')
 assert.equal(t.mode,t.single.cuts<268?'outline':t.single.cuts<512?'hatch':'brush')
 assert.equal(t.parents.length,2)
 assert.equal(new Set(t.parents).size,2)
 assert.deepEqual(t.parents,t.signals.map(s=>s.id))
 assert.equal(g.images.length,3)
 const [sky,paper,window]=g.images
 assert.equal(sky.normalBoundary,'frame')
 assert.equal(window.mask.op,'threshold')
 if(t.linked||t.forms.includes('linearRemap')){
  assert.equal(window.mask.a.op,'add')
 assert.equal(window.mask.a.b.outputMax,t.scale)
 assert.deepEqual(window.mask.a.b.a,sky.field)
 assert.deepEqual(window.mask.a.a,paper.field.a)
 }else assert.deepEqual(window.mask.a,paper.field.a)
 const pen=paper.field.b.source
 const path=t.mode==='brush'?pen.flow.field:pen.field
 assert.equal(path.op,'distanceTransform')
 assert.deepEqual(path.a,window.mask)
 assert.deepEqual(paper.colors,g.colorPalette.inkColors)
 assert.deepEqual(sky.colors,g.colorPalette.colors)
 assert.equal(t.linked,t.scale>0)
 assert(Math.abs(t.area-t.fraction)<.042)
 for(const form of ['linearRemap','threshold','distanceTransform',pen.op].filter(op=>t.forms.includes(op))){
  const bad=structuredClone(g)
  bad.lineage.forms.push(form)
  assert.throws(()=>auditGallery(bad),/duplicate/)
 }
}
if(process.argv[2]==='islets'){
 const l=checked('isletAlone',isletSet(false)),r=checked('isletJoint',isletSet(true))
 assert.equal(l.ids.size,128)
 assert.deepEqual(l.ids,r.ids)
 for(const [i,g] of l.results.entries()){
  const h=r.results[i]
  for(const v of [g,h])verifyIslet(v)
  assert.deepEqual(g.colorPalette,h.colorPalette)
  for(const k of ['forms','edges','parents','signals','fraction','single','both','mode'])assert.deepEqual(g.lineage[k],h.lineage[k])
  assert.deepEqual(g.images[0],h.images[0])
  assert.equal(g.lineage.linked,false)
  assert.equal(h.lineage.linked,true)
 }
 console.log('64 matched pairs of disjoint chips, 128 different keeper donors and 64 continuous palettes')
}
