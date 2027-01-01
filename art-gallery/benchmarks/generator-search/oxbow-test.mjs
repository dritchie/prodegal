import assert from 'node:assert/strict'
import {checked} from './air-test.mjs'
import {context,geometryModel,contourCurves} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
import {oxbowSet} from './oxbow.mjs'
import {branching} from './watershed.mjs'
export function checkOxbow(g){
 const [paper,ink,top]=renderPrograms(g).images
 const l=g.lineage,loops=l.mode==='outline'
 assert.equal(l.experiment,'oxbow')
 assert.equal(new Set(l.parents).size,3)
 assert.equal(top.mask.op,'growth')
 assert.equal(top.mask.channel,'density')
 assert.equal(top.mask.iterations,l.stride*l.frames+1)
 assert(top.mask.retainHistory)
 assert.equal(ink.treatment,'glaze')
 assert.deepEqual(top.mask.driver,ink.field.a)
 const brush=paper.field.b.source
 assert.equal(brush.op,'traceFlow')
 assert.equal(brush.flow.op,'directionField')
 assert.deepEqual(brush.flow,top.mask.flow)
 assert.deepEqual(brush.field,paper.field.a)
 const start=top.mask.initialContours
 assert.equal(start.op,loops?'isocontour':'branches')
 const tree=loops?start.a:start
 assert.equal(tree.op,'branches')
 assert.equal(tree.channel,loops?'density':undefined)
 assert.deepEqual(tree.driver,paper.field.a)
 const ctx={...context(900),nativeResolution:true}
 const model=geometryModel(tree,ctx)
 const stats=branching(model)
 assert(stats?.order>=3&&stats.size<=162&&stats.forks<=23)
 assert.deepEqual({...l.stats,...stats},l.stats)
 const paths=contourCurves(start,ctx)
 assert(paths.length)
 audit(l.forms.map(form=>({form,inputs:{}})))
 validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
 return {paths:paths.length,closed:paths.filter(c=>c.closed).length}
}
if(process.argv[2]==='pairs'){
 const [a,b]=[false,true].map(loops=>checked(loops?'oxbowLoop':'oxbowLine',oxbowSet(loops)))
 assert.equal(a.ids.size,192)
 assert.deepEqual(a.ids,b.ids)
 let lifted=0,open=0
 for(const [i,g] of a.results.entries()){
  const h=b.results[i],x=checkOxbow(g),y=checkOxbow(h)
  assert.equal(x.closed,0)
  lifted+=Number(y.closed>0)
  open+=Number(y.paths>y.closed)
  assert.deepEqual(g.lineage.parents,h.lineage.parents)
  assert.deepEqual(g.lineage.stats,h.lineage.stats)
  assert.deepEqual(g.colorPalette,h.colorPalette)
  assert.deepEqual(g.pipeline,h.pipeline)
  const im=structuredClone(h.images)
  const start=im[2].mask.initialContours
  assert.equal(start.isoLevel,.44)
  delete start.a.channel
  im[2].mask.initialContours=start.a
  assert.deepEqual(im,g.images)
 }
 console.log('64 paired paths with identical trees, growth parameters and drawing surfaces, 192 donors, loops present',lifted,'outlines with open curves',open)
}
