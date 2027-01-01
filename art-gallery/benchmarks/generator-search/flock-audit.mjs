// Only the checked serial multiscale -> shade wiring can use two
// hybrid nodes. Check recorded edges and compiled edges independently.
import assert from 'node:assert/strict'
import {audit} from './forest.mjs'
import {auditNested} from './nested.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'

export function auditGallery(g){
 const {forms,structure}=g.lineage
 if(forms.filter(f=>f.startsWith('hybrid/')).length<2){
  audit(forms.map(form=>({form,inputs:{}})))
  return
 }
 assert.deepEqual(structure.map(n=>n.form),forms)
 auditNested(structure)
 const n=structure.length
 assert.deepEqual(structure[n-2].inputs,{a:(n-8)+'.art',b:(n-6)+'.art',mask:(n-3)+'.field'})
 assert.deepEqual(structure[n-1].inputs,{a:(n-2)+'.art',b:(n-4)+'.art',mask:(n-3)+'.field'})
 assert.deepEqual(forms.slice(-9),['glaze','art','applyPalette','art','relief','art','constant','hybrid/multiscale','hybrid/shade'])
 assert.equal(g.graph.root,'root')
 const nodes=g.graph.nodes
 assert.deepEqual(Object.keys(nodes).sort(),['aa','ab','aroot','b','root'])
 for(const [key,method,a,b] of [['root','shade','aroot','b'],['aroot','multiscale','aa','ab']]){
  const node=nodes[key]
  assert.deepEqual([node.kind,node.method,node.a,node.b],['hybrid',method,a,b])
  assert.deepEqual(node.mask,{op:'constant',value:1})
 }
 for(const [key,treatment] of [['aa','glaze'],['ab','applyPalette'],['b','relief']]){
  const node=nodes[key]
  assert.equal(node.kind,'source')
  assert.equal(node.genome.images.length,1)
  assert.equal(node.genome.images[0].treatment,treatment)
 }
 validateProgram(g)
 validateProgram(renderPrograms(g))
 assertDistinctBlends(g)
}

export function auditFlock(g){
 auditGallery(g)
 const {aa,ab,b}=g.graph.nodes
 const [mark,paper,light]=[aa,ab,b].map(n=>n.genome.images[0])
 const body=mark.field,angle=body.a.a
 assert.equal(body.op,'multiply')
 assert.equal(angle.op,'gabor')
 assert.equal(angle.guideBoundary,'clamp')
 assert.equal(body.b.op,'threshold')
 const fringe=g.lineage.mode==='fringe'
 assert.equal(body.b.a.op,fringe?'ridge':'normalize')
 assert.deepEqual(fringe?body.b.a.a:body.b.a,paper.field)
 assert.deepEqual(angle.driver,paper.field)
 assert.deepEqual(paper.colors,g.colorPalette.colors)
 assert.deepEqual(mark.colors,g.colorPalette.inkColors)
 assert.equal(light.normalBoundary,'frame')
 assert.equal(new Set(g.lineage.parents).size,7)
 assert(!g.lineage.forms.some(x=>/\/(wallpaper|logPolar)\//.test(x)))
 function check(t){
  if(!t||typeof t!=='object')return
  if(t.symmetry?.mode.startsWith('mirror')&&t.symmetry.angle)assert.equal(t.symmetry.scalarBoundary,'mirror')
  for(const v of Object.values(t))check(v)
 }
 check(light)
}
