// Feed both boundaries to one growth simulation. The object and the shore
// now deform together. The old texture supplies pigment to the swept area.
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {audit} from './forest.mjs'
import {inletBatch} from './inlets.mjs'
export function wake(g){
 const m=g.lineage,layer=g.images[0],f=layer.field
 if(m.experiment!=='inlet'||m.mode!=='fit'||f.op!=='difference'||f.a.op!=='multiply')throw Error('Expected fitted inlet')
 const r=rng(m.seed^0x5934236b)
 const shape={...f,a:f.a.a}
 const contour={op:'isocontour',a:shape,isoLevel:.37+.09*r(),width:.002}
 const angle=m.site.angle+Math.PI*(r()>.5?1:0)+.85*(r()-.5)
 const distance=.048+r()*.115,spacing=.007+.01*r(),iterations=56+Math.floor(r()*43)
 const path={op:'growth',seed:m.seed,initialContours:contour,channel:'age',retainHistory:true,
  historyInterval:r()<.65?1:3,iterations,strokeWidth:.0028+r()*.0022,growthVelocity:[Math.cos(angle),Math.sin(angle)],
  guideInfluence:0,flowInfluence:distance/iterations,subdivisionSpacing:spacing,neighborSpacing:spacing*(1.1+.42*r()),
  maxCurvePoints:400,repulsionStrength:.022+r()*.038,repulsionRadius:.011+r()*.009,springStrength:.115}
 layer.field={op:'multiply',a:path,b:f.a.b}
 m.mode='wake'
 m.forms.splice(m.forms.indexOf('multiply'),1)
 m.forms.splice(m.forms.indexOf('difference')+1,0,'isocontour','growth','multiply')
 m.edges=m.edges.filter(edge=>edge!=='threshold>a>multiply'&&edge!=='multiply>a>difference'&&!edge.startsWith('difference>field>'))
 m.edges.push('threshold>a>difference','difference>a>isocontour','isocontour>initialContours>growth','growth>a>multiply','multiply>field>'+m.material)
 audit(m.forms.map(form=>({form,inputs:{}})))
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export const wakeBatch=()=>inletBatch(true).map(wake)
