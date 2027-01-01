// Size the largest connected fragment before making any brush strokes.
// A single area filling most of the sheet leaves too little variation in
// direction for a straight brush. Keep its crossing curves instead.
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {auditGallery} from './flock-audit.mjs'
import {cleave} from './cleave.mjs'

export function largestPlate(g){
 const source=renderPrograms(g).images[0].field
 if(source.op!=='fracture'||source.channel!=='region')throw Error('Expected a fracture region')
 const values=field(source,{...context(192),nativeResolution:true})
 // The region map uses nonzero labels. Ignore the joined crack network.
 // Quantize the labels, independent of lighting, ink or palette.
 const counts=new Uint32Array(256)
 for(const x of values)counts[Math.min(255,Math.max(0,Math.round(x*255)))]++
 counts[0]=0
 return Math.max(...counts)/values.length
}
export function flint(seed,used,opposite=false){
 const g=cleave(seed,used,true),m=g.lineage,area=largestPlate(g)
 const sweep=(area>.5)!==opposite
 if(sweep){
  const pen=g.images[2].mask.b.source.flow
  if(pen.field.op!=='fracture')throw Error('Missing brush guide')
  pen.field=pen.field.driver
  const i=m.edges.indexOf('fracture>field>directionField')
  if(i<0)throw Error('Missing fracture edge')
  m.edges[i]='normalize>field>directionField'
 }
 m.groundForm=m.kind
 m.kind='keeper-forest'
 m.experiment='flint'
 m.mode=sweep?'slide':'turn'
 m.area=area
 m.opposite=opposite
 auditGallery(g)
 validateProgram(g)
 validateProgram(renderPrograms(g))
 assertDistinctBlends(g)
 return g
}
export function flintSet(opposite){
 const used=new Set()
 return Array.from({length:64},(_,i)=>flint(1549880000+151*i,used,opposite))
}
