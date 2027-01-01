import {orbit} from './contour-orbit.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function resolveOrbit(g){
 const source=g.images[0].field.b
 if(g.lineage.experiment!=='orbit'||source.op!=='flame')throw Error('Expected a contour orbit')
 source.orbitGrid=900
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function detailBatch(high){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  const g=orbit(210000000+i,seen,Boolean(i%2))
  return high?resolveOrbit(g):g
 })
}
