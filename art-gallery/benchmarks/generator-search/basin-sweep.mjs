// Let the boundary of a single tree travel across its empty surroundings.
// Adjacent points separate under pressure. The stroke's age supplies color.
import {basinBatch} from './basins.mjs'
import {rng} from '../../dist/engine.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
export function sweep(g){
 const m=g.lineage,p=g.images[0].field
 if(m.experiment!=='basin'||m.mode!=='body'||p.b.a.a.op!=='distanceTransform')throw Error('Expected a filled branch')
 const gap=p.b.a.a,r=rng(m.seed^0x6ead0c17),{u,v}=m.origin
 const direction=Math.atan2(.5-v,.5-u)+(r()-.5)*2.2
 const distance=.054+r()*.121,iterations=48+Math.floor(42*r())
 const spacing=.007+.011*r()
 const initialContours={op:'isocontour',isoLevel:p.b.a.amount*(.47+.49*r()),width:.002,a:gap}
 p.b={op:'growth',initialContours,seed:m.seed,channel:'age',growthVelocity:[Math.cos(direction),Math.sin(direction)],
  retainHistory:true,iterations,historyInterval:1,flowInfluence:distance/iterations,
  springStrength:.13,neighborSpacing:spacing*(1.02+.42*r()),repulsionStrength:.038+.029*r(),
  repulsionRadius:.012+.013*r(),guideInfluence:0,subdivisionSpacing:spacing,
  maxCurvePoints:550,strokeWidth:.0022+.0021*r()}
 m.mode='sweep'
 m.forms.splice(m.forms.indexOf('threshold'),2,'isocontour','growth')
 m.edges.splice(m.edges.indexOf('distanceTransform>a>threshold'),2,'distanceTransform>a>isocontour','isocontour>initialContours>growth')
 m.edges[m.edges.indexOf('invert>b>mix')]='growth>b>mix'
 audit(m.forms.map(form=>({form,inputs:{}})))
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export const sweepBatch=()=>basinBatch(false).map(sweep)
