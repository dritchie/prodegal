// Hold hue and chroma fixed at each stop for the two lightness ranges.
// Compute a common chroma inside both sRGB gamuts before 8-bit rounding.
import {oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {trellisSet} from './trellis.mjs'
import {audit} from './forest.mjs'
export function seamRamps(p,pale){
 const z=p.latents,h=z[0],arc=(z[1]<.5?1:-1)*(.219+.211*z[7])
 const strength=z[11]<.086?.147:.78+.35*z[4]
 const colors=[],inkColors=[],paperStops=[],threadStops=[]
 function paired(L,opposite,c,hue,out,stops){
  const limit=Math.min(c,...[L,opposite].map(x=>hexLch(oklchHex(x,c,hue))[1]))
  const C=Math.max(0,limit-.0025)
  const l=pale?opposite:L
  stops.push([l,C,hue])
  out.push(oklchHex(l,C,hue))
 }
 for(let i=0;i<5;i++){
  const base=[.08,.156,.252,.322,.41][i]+z[9]*.038
  paired(base,1.04-base,strength*[.029,.064,.085,.108,.133][i],h+arc*[-.26,-.12,0,.1,.34][i],colors,paperStops)
  const ink=[.173,.368,.631,.803,.944][i]
  paired(ink,1.092-ink,strength*[.046,.119,.168,.148,.072][i],h+arc*[.052,.606,.931,1.071,1.24][i],inkColors,threadStops)
 }
 return {...p,design:'seam',pale,colors,inkColors,paperStops,threadStops,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),
  ground:colors[0],groundLch:hexLch(colors[0])}
}
export function lightSeams(g,pale){
 const p=seamRamps(g.colorPalette,pale)
 if(g.images[0].treatment!=='applyPalette'||g.images[1].treatment!=='relief')throw Error('Expected paper and relief')
 g.images[0].colors=p.colors
 g.images[1].colors=p.inkColors
 g.colorPalette=p
 Object.assign(g.lineage,{mode:pale?'pale':'dark',colorDesign:'seam'})
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 assertDistinctBlends(g);validateProgram(g)
 return g
}
export function seamSet(pale){
 return trellisSet(false).map(g=>lightSeams(g,pale))
}
