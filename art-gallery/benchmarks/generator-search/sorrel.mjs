// Give light and shade distinct hues on the scale of a whole keeper field.
// The brush and the relief use the same geometry on both sides of the study.
import {swale} from './swale.mjs'
import {keeperChips} from './islets.mjs'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const lookup=new Map(keeperChips().map(c=>[c.id+'/'+c.j,c]))
export function graded(p,layout,threshold){
 const z=p.latents
 const values=Float32Array.from(layout).sort()
 const quantile=u=>values[Math.floor(u*values.length)]
 const split=quantile(.345+.31*z[10])
 const span=Math.max(.11,quantile(.87)-quantile(.13))
 const light=p.light,dir=z[6]>.5?-1:1
 const arc=dir*(.263+.154*z[7])
 const h=z[0],warm=.024+.088*z[1]
 const gain=z[11]<.071?.17:.78+.49*z[2]
 function stops(ink){
  return (ink?p.inkColors:p.colors).map((hex,i)=>{
   // Relief sees a logistic function of the same input. Resolve each
   // color stop in the original field before computing its hue.
   const t=i*.25
   const x=!ink?t:i===0?0:i===4?1:threshold.amount+Math.log(t/(1-t))/threshold.sharpness
   const blend=.5+.5*Math.tanh((x-split)*5.6/span)
   const l=hexLch(hex)[0]
   const hue=h+arc*blend+dir*((ink?warm:-warm*.35)+(t-.5)*.071)
   const c=(ink?.144+.052*z[8]:.109+.048*z[9])*(.81+.19*Math.sin(Math.PI*t))
   return oklchHex(l,c*gain,hue)
  })
 }
 const colors=stops(false),inkColors=stops(true)
 return {...p,design:'sorrel',light,colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),
   ground:colors[0],accent:inkColors[3],groundLch:hexLch(colors[0]),accentLch:hexLch(inkColors[3]),split,span}
}
export function sorrel(seed,used,regional=true){
 const g=swale(seed,used,true)
 const {id,j}=g.lineage.signals[0],chip=lookup.get(id+'/'+j)
 if(regional){
  const p=graded(g.colorPalette,chip.layout,g.images[1].field)
  g.images[0].colors=p.colors
  g.images[1].colors=p.inkColors
  g.colorPalette=p
 }
 Object.assign(g.lineage,{experiment:'sorrel',mode:regional?'regional':'layers',colorDesign:g.colorPalette.design})
 validateProgram(g)
 validateProgram(renderPrograms(g))
 assertDistinctBlends(g)
 return g
}
export function sorrelSet(regional){
 const used=new Set()
 return Array.from({length:64},(_,i)=>sorrel(2064220000+383*i,used,regional))
}
