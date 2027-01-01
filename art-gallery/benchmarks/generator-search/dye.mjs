// Assign the two hues to occupied parts of the material. Do not change
// the shape, the lighting, the accent ink or the palette latents.
import {renderPrograms} from '../../dist/program-format.js'
import {context,field} from '../../dist/fields.js'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import fs from 'node:fs'
export function boundary(image,goal){
 const data=field(image.field,{...context(900),nativeResolution:true})
 const hist=new Uint32Array(256)
 for(const x of data)hist[Math.min(255,Math.max(0,Math.round(255*x)))]++
 let result
 for(let i=1;i<5;i++){
  let a=0,b=0
  for(let j=0;j<hist.length;j++){
   if(j*4/255<=i-.67)a+=hist[j]
   if(j*4/255>=i-.33)b+=hist[j]
  }
  const share=Math.min(a,b)/data.length
  const score=Math.abs(share-goal)+.62*(1-(a+b)/data.length)
  if(!result||score<result.score)result={i,share,score}
 }
 return result
}
export function dye(g){
 if(g.lineage.colorDesign!=='mineral'||g.images[0].treatment!=='relief')throw Error('Expected mineral surface')
 const p=g.colorPalette,z=p.latents
 // Preserve the original sampler branch, including near neutrals.
 if(p.design!=='mineral')return g
 const {i,share}=boundary(renderPrograms(g).images[0],.21+.12*z[10])
 const pale=z[5]>.82
 const h=z[0],turn=(z[6]<.5?-1:1)*(.283+.124*z[1])
 const base=[.242+.059*z[3],.341+.039*z[8],.457+.067*z[2],.616+.086*z[4],.787+.103*z[9]]
 const colors=base.map((_,j)=>{
  const k=pale?4-j:j
  const hue=h+((j<i)===pale?turn:0)+.041*(k-2)*(.36+z[7])
  const chroma=(k===4?.100:k===0?.134:.153)+.052*z[2]
  return oklchHex(base[k],chroma,hue)
 })
 g.images[0].colors=colors
 g.colorPalette={...p,colors,lch:colors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0]),design:'dye'}
 g.lineage.colorDesign='dye'
 g.lineage.dye={i,share}
 assertDistinctBlends(g)
 return g
}
export function dyeStudy(worker){
 return Array.from({length:64},(_,i)=>i%3===worker?dye(JSON.parse(fs.readFileSync('../../dist/atelier/runs/slotsNew/'+String(i).padStart(2,'0')+'.json'))):null)
}
