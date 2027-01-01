import {threadBatch} from './threads.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function frameThreads(g){
 const source=g.images[2].mask.source
 if(!['threads','halo'].includes(g.lineage.experiment)||source.op!=='traceFlow'||!['gradient','curl'].includes(source.flow.op))
  throw Error('Expected a shared trace')
 source.flow.flowBoundary='frame'
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function frameBatch(){return threadBatch(false).map(frameThreads)}
