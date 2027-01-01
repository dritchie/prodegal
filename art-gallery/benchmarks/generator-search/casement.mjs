// Keep the selection at graph construction, before sampling the fields.
// Rotate the three structures across even pages. All odd pages retain
// the broad range of the unconstrained shade graft.
import {inlay} from './inlay.mjs'
import {muntin} from './muntin.mjs'

export function casement(key,used){
 const mode=['boundary','cells','reaction'][(key/2)%3]
 if(!mode)throw Error('Casement requires an even gallery key')
 const seed=1496500000+64*key
 const g=mode==='boundary'?inlay(seed,used,true,'boundaries'):muntin(seed,used,false,mode)
 // The early engraving study used kind for the ground texture.
 // Preserve that information without overwriting program provenance.
 if(mode==='boundary'){
  if(!['waves','fbm','gyroid','ridged'].includes(g.lineage.kind))throw Error('Unexpected engraving ground')
  g.lineage.groundForm=g.lineage.kind
  g.lineage.kind='keeper-forest'
 }
 g.lineage.parentExperiment=g.lineage.experiment
 g.lineage.experiment='casement'
 g.lineage.mode=mode
 return g
}
