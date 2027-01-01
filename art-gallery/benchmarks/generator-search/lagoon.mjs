// Give the two sides of a current different pigments. Preserve the
// deepest shadow, lightest crest, flame glaze, and all of the geometry.
import {renderPrograms} from '../../dist/program-format.js'
import {field,context} from '../../dist/fields.js'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
export function lagoon(g){
 if(g.lineage.experiment!=='undertow'||g.lineage.mode!=='current')throw Error('Expected a ground with currents')
 const p=g.colorPalette,z=p.latents
 const values=field(renderPrograms(g).images[0].field,{...context(900),nativeResolution:true})
 // Choose between two transitions. The pigments at the extremes always
 // remain separate from the transition, including on pale grounds.
 let below=0,above=0
 for(const v of values){
  if(v<.31)below++
  if(v>.69)above++
 }
 const k=below>=above?2:3
 const arc=(z[6]<.5?-1:1)*(.25+.175*z[1])
 const chroma=z[11]<.09?.2:.88+.36*z[3]
 const colors=p.colors.map((c,i)=>{
  if(!i||i===4)return c
  const L=[0,.222,.321,.409][i]
  const h=z[0]+arc*(i<k?.045*(i-1):1-.055*(4-i))
  return oklchHex(p.light?1.07-L:L,chroma*[0,.094,.116,.132][i],h)
 })
 g.images[0].colors=colors
 g.lineage.colorDesign='lagoon'
 g.colorPalette={...p,design:'lagoon',colors,lch:colors.map(hexLch)}
 return g
}
