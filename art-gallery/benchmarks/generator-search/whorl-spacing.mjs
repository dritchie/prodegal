// A segment just divided by growth has half the subdivision length.
// Avoid pushing these new neighbors back beyond the split threshold.
import {audit} from './forest.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

export function shorterRest(g){
 const shape=g.images[0].field.b
 if(g.lineage.experiment!=='whorl'||g.lineage.mode!=='local'||shape.op!=='growth'||shape.flow.op!=='directionField')throw Error('Expected a locally grown spiral')
 const d=shape.subdivisionSpacing
 shape.neighborSpacing=.39*d
 shape.guideInfluence=Math.min(.21*d,shape.guideInfluence)
 shape.repulsionRadius=.85*d
 g.lineage.mode='short'
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
