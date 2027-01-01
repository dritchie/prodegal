// Put the same hue on the ground and on the strokes that start there.
// Use the input sampled by the brushes, before either paint pass.
import {renderPrograms} from '../../dist/program-format.js'
import {field,context} from '../../dist/fields.js'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {reedSet} from './millet.mjs'

export function colorZones(g){
 const p=g.colorPalette,z=p.latents
 if(z[11]<.078)return g
 const tone=field(renderPrograms(g).images[1].field.source.field,{...context(192),nativeResolution:true}).slice().sort()
 const mid=tone[Math.floor(.5*tone.length)]
 const arc=(z[1]<.5?-1:1)*(.254+.177*z[7])
 function ramp(stops,offset){
  return stops.map(([l,c],i)=>{
   const t=i/(stops.length-1)
   const amount=1/(1+Math.exp((mid-t)*19))
   return oklchHex(l,c,z[0]+arc*(amount+.19*(t-mid)+offset))
  })
 }
 const colors=ramp(p.lch,-.065),inkColors=ramp(p.inkLch,.065)
 g.images[0].colors=colors
 g.images[1].colors=inkColors
 g.colorPalette={...p,design:'reed-zones',colors,inkColors,lch:colors.map(hexLch),
  inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
 g.lineage.colorDesign=g.colorPalette.design
 return g
}
export function zoneSet(){return reedSet(false).map(colorZones)}
