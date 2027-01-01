// Raise the chroma a dark or light end of the ramp can support by
// moving it slightly toward midtone. Preserve the direction of lighting.
import fs from 'node:fs'
import {balance} from './color-balance.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
export function tint(g){
 const copy=structuredClone(g)
 balance(copy)
 const paint=copy.images[0]
 const {k,lower}=copy.lineage.hueSplits[0],z=copy.colorPalette.latents
 const h=z[0],delta=(.29+.135*z[1])*(z[6]<.5?-1:1)
 const colors=paint.colors.map((c,i)=>{
  const [L]=hexLch(c)
  const accent=(i<k)===lower
  const light=.295+.522*L+(accent?.036:0)
  return oklchHex(light,accent?.17+.06*z[2]:.107+.034*z[2],h+(accent?delta:0)+.08*(z[7]-.5)*(i-2))
 })
 paint.colors=colors
 Object.assign(copy.colorPalette,{design:'tint',colors,lch:colors.map(hexLch)})
 copy.lineage.colorDesign='tint'
 validateProgram(copy)
 assertDistinctBlends(copy)
 return copy
}
export function candidates(){
 const list=[]
 for(const page of [0,1,2,8])for(let i=0;i<64;i++){
  const id='best-1410-'+page+'/'+String(i).padStart(2,'0')
  const g=JSON.parse(fs.readFileSync('../../dist/atelier/runs/'+id+'.json'))
  if(g.lineage.experiment||g.version!==2||g.colorPalette.latents[11]<.12)continue
  if(g.images.length!==1||g.images[0].mask||!['applyPalette','glaze','relief','iridescent'].includes(g.images[0].treatment))continue
  list.push({id,g})
  if(list.length===64)return list
 }
 throw Error('Insufficient single paints')
}
