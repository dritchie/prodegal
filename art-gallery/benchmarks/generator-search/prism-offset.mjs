// Change only the sample position of the vertical displacement. Alternate
// fracture channels in the same order on both sides of the comparison.
import {prismBatch} from './prisms.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
export function prismOffset(){
 const ribs=prismBatch(false),regions=prismBatch(true)
 return ribs.map((rib,i)=>{
  const g=i%2?regions[i]:rib
  let cut=g.images[0].field
  if(cut.op==='transform')cut=cut.a
  if(cut.op!=='warp'||cut.b.op!=='fracture')throw Error('Expected a fractured band')
  cut.offsetX=cut.offsetY=0
  validateProgram(g)
  assertDistinctBlends(g)
  return g
 })
}
