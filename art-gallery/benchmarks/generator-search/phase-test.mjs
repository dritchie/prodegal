// Keep the physical duration of growth, sampling it at finer intervals.
// This is a serial trajectory, not a composite of independent simulations.
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
export function finer(g){
 if(g.lineage?.experiment!=='currents'||g.lineage.mode!=='moving')throw Error('Expected moving keeper contours')
 const path=g.images[0].field.b
 if(path.op!=='growth'||path.channel!=='age'||!path.flow)throw Error('Missing age or fluid input')
 path.iterations*=2
 path.historyInterval=1
 for(const name of ['flowInfluence','repulsionStrength','springStrength'])path[name]/=2
 g.lineage.mode='finer'
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
