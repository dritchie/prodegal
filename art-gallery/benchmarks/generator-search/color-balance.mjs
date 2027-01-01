// Choose a contrast boundary in the material's value distribution.
// Leave artworkChannel dependencies, masks, and all earlier fields alone.
import {renderPrograms} from '../../dist/program-format.js'
import {context,field} from '../../dist/fields.js'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
export function surfaces(g){
 return g.version===3?Object.values(g.graph.nodes).filter(n=>n.kind==='source').flatMap(n=>surfaces(n.genome)):
  g.images.filter(i=>i.kind==='paint'&&Array.isArray(i.colors))
}
function measure(image){
 const f=field(image.field,{...context(900),nativeResolution:true})
 const hist=new Uint32Array(256)
 for(const v of f)hist[Math.min(255,Math.max(0,Math.round(255*v)))]++
 return hist
}
function partition(hist,goal){
 let best=Infinity,split
 for(let k=1;k<5;k++){
  // Smoothly interpolate at exactly the same stops as the material.
  let left=0,right=0
  for(let j=0;j<256;j++){
   const t=j/255*3.999
   if(t<=k-.70)left+=hist[j]
   if(t>=k-.30)right+=hist[j]
  }
  const target=Math.min(left,right)/810000,transit=1-(left+right)/810000
  const loss=Math.abs(target-goal)+.40*transit+.015*Math.abs(k-2.5)
  if(loss<best){best=loss;split={k,lower:left<=right,share:target}}
 }
 return split
}
export function balance(g){
 const p=g.colorPalette,z=p.latents
 const layers=surfaces(g),decoded=surfaces(renderPrograms(g))
 const d=(z[6]<.5?-1:1)*(.255+.19*z[1]),root=z[0]
 const goal=.13+.18*z[10]
 const log=[]
 for(const [index,layer] of layers.entries()){
  const {k,lower,share}=partition(measure(decoded[index]),goal)
  const light=layer.colors.map(c=>hexLch(c)[0])
  const flip=index%2===1&&layers.length>1
  const drift=(z[7]-.5)*.15
  const colors=light.map((L,i)=>{
   const accent=(i<k)===lower
   const h=root+(accent!==flip?d:0)+drift*(i-2)/2
   const intensity=(accent?.14+.07*z[2]:.078+.063*z[2])*(layer.treatment==='glaze'?.80:1)
   return oklchHex(L,intensity,h)
  })
  layer.colors=colors
  log.push({k,lower,share})
 }
 const colors=layers[0].colors,inkColors=layers[1]?.colors??p.inkColors
 g.colorPalette={...p,design:'accent',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch)}
 g.lineage.colorDesign='accent'
 g.lineage.hueSplits=log
 return g
}

import {rng} from '../../dist/engine.js'
import {colorStudy} from './atelier-color.mjs'
export function colorPortfolio(g){
 if(g.lineage.experiment==='casement'||g.lineage.experiment==='flint'||g.lineage.experiment==='islets'||g.lineage.experiment==='soundings'||g.lineage.experiment==='tessera'||g.lineage.experiment==='damask'||g.lineage.experiment==='penumbra'||g.lineage.experiment==='oxbow'||g.lineage.experiment==='sorrel')return g
 if(['tides','mineral','eclipse','plumage','frond','shale','embers','tension','nacre','tug','lantern','garden','continent','tidal','whorl','spool','leading','foreshore','lagoon','plumes','lodestar','millet','reed-zones'].includes(g.lineage.colorDesign))return g
 const z=g.colorPalette.latents
 const r=rng((g.lineage.seed^0x716ff3dd)>>>0)()
 // Preserve a genuinely neutral path and the full original prior.
 if(z[11]<.08||r<.08||!surfaces(g).length)return g
 if(r<.73)return balance(g)
 // No edits inside scalar or mask inputs. Match the original stop
 // direction for every surface, including reversed and ink ramps.
 const method=r<.87?'pair':r<.96||surfaces(g).some(n=>n.treatment==='glaze')?'arc':'jewel'
 const test=colorStudy(structuredClone(g),method)
 const next=surfaces(test)
 surfaces(g).forEach((layer,i)=>{layer.colors=next[i].colors})
 g.colorPalette=test.colorPalette
 g.lineage.colorDesign=method
 return g
}
