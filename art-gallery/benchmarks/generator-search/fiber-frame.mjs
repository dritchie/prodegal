import {fiberBatch} from './fibers.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {audit} from './forest.mjs'

// Inverse Joukowski has two limiting points (x, y) and (x, -y) at
// the cut. Fold the input about y=0 so the limits have equal value.
function reflect(g){
 const m=g.lineage
 const i=m.forms.indexOf('symmetry/joukowski/scalar')
 if(i<0||m.forms.some(n=>n.startsWith('transform/')))return
 let added=false
 function visit(obj){
  if(!obj||typeof obj!=='object'||added)return
  if(obj.op==='symmetry'&&obj.symmetry.mode==='joukowski'&&obj.symmetry.direction==='inverse'){
   const name='transform/mirrorY/scalar'
   const j=m.edges.findIndex(e=>e.endsWith('>a>'+m.forms[i]))
   if(j<0)throw Error('Missing arc input')
   m.edges.splice(j,1,m.edges[j].split('>')[0]+'>a>'+name,name+'>a>'+m.forms[i])
   m.forms.splice(i,0,name)
   obj.a={op:'transform',symmetry:{mode:'mirrorY',angle:0},a:obj.a}
   added=true
   return
  }
  for(const child of Object.values(obj))visit(child)
 }
 visit(g.images[0].field)
 return added
}
export function frameFibers(g){
 const f=g.images[0].field.b
 if(g.lineage.experiment!=='fibers'||f.op!=='gabor'||!f.driver)throw Error('Expected directional marks')
 f.guideBoundary='clamp'
 g.lineage.reflected=Boolean(reflect(g))
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function framedBatch(){
 const a=fiberBatch(false),b=fiberBatch(true)
 return a.map((g,i)=>frameFibers(i%2?b[i]:g))
}
