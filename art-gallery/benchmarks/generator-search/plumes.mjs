// The wash now turns the brush. Each trajectory picks up the value at its
// start in the reaction field. Never use the coverage-only channel here.
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {audit} from './forest.mjs'
import {veinBatch} from './veins.mjs'
export function plume(g){
 const m=g.lineage,layer=g.images[0],f=layer.field
 if(m.experiment!=='veins'||m.mode!=='reaction'||f.b.op!=='reaction')throw Error('Expected reactive network')
 const r=rng(m.seed^0x41cbbba1)
 const op=m.forms.includes('curl')?'gradient':'curl'
 const flow={op,amount:.78+.62*r(),field:f.a}
 const source={op:'traceFlow',seed:m.seed,flow,field:f.b,steps:13+Math.floor(24*r()),strokeCount:6200+Math.floor(r()*11600),
  strokeOpacity:.74,strokeRadius:.69+.56*r(),speedScale:.52+.81*r()}
 layer.field={op:'patternChannel',source,channel:'value'}
 m.mode='plume'
 m.forms.splice(m.forms.indexOf('mix'),1,op,'traceFlow')
 m.edges=m.edges.filter(e=>!e.endsWith('>mix')&&!e.startsWith('mix>'))
 m.edges.push('linearRemap>field>'+op,op+'>flow>traceFlow','reaction>field>traceFlow','traceFlow>field>'+m.material)
 audit(m.forms.map(form=>({form,inputs:{}})))
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export const plumeBatch=()=>veinBatch(true).map(plume)
