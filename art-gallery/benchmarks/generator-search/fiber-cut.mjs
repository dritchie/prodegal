// For a mirrored inverse map, put the cut between sample rows or
// columns. A quarter-pixel derivative straddling it otherwise reads
// opposite sheets of the map and erroneously selects the coarsest mip.
import {frameFibers,framedBatch} from './fiber-frame.mjs'
import {fibers} from './fibers.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function alignCut(g){
 if(g.lineage.experiment!=='fibers')throw Error('Expected fibers')
 function visit(n){
  if(!n||typeof n!=='object')return
  const s=n.symmetry
  if(s?.mode==='joukowski'&&s.direction==='inverse'){
   s.boundary='mirror'
   if(g.lineage.reflected){
    const quarter=Math.round(s.angle/(Math.PI/2))
    s.angle=quarter*Math.PI/2
    const axis=quarter%2===0?'cy':'cx'
    s[axis]=Math.round(6*s[axis])/6
   }else{
    // If a second transform would duplicate an existing producer,
    // keep the current graph and take the single-valued mapping.
    s.direction='forward'
    s.radius=Math.min(s.radius,.115)
   }
  }
  for(const x of Object.values(n))visit(x)
 }
 visit(g.images[0].field)
 validateProgram(g);assertDistinctBlends(g)
 return g
}
export const axialBatch=()=>framedBatch().map(alignCut)
export const fiberDrawing=(seed,seen,local)=>alignCut(frameFibers(fibers(seed,seen,local,true)))
