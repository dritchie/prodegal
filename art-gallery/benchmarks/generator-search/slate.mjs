// Rising gray ramps and concentration both increase with height.
// At the default threefold increase, the resulting absorption often
// cancels the pigment lightness. Preserve the ramp and the entire field.
import {rng} from '../../dist/engine.js'
import {tideColors} from './tides.mjs'
import {fiberDrawing} from './fiber-cut.mjs'
function neutral(colors){
 return colors.length===5&&colors.every(c=>c.slice(1,3)===c.slice(3,5)&&c.slice(1,3)===c.slice(5))
  &&colors.every((c,i)=>!i||c>colors[i-1])
}
export function slate(g){
 if(g.lineage?.experiment!=='fibers'||g.version!==2||g.images.length!==1)return g
 const m=g.images[0]
 if(m.treatment!=='glaze'||m.concentrationScale!==3||m.baseAbsorption!==.5||!neutral(m.colors))return g
 m.baseAbsorption=1
 m.concentrationScale=.16
 g.lineage.thinGlaze=true
 return g
}
export function slateSet(thin){
 const used=new Set(),batch=[]
 // Match the first 64 eligible seeds without looking at a rendering.
 for(let seed=934000000;batch.length<64&&seed<934020000;seed++){
  if(rng(seed)()<.8||!neutral(tideColors(seed).colors))continue
  if(batch.length%16===0)used.clear()
  const g=fiberDrawing(seed,used,batch.length%2===0)
  if(g.images[0].treatment!=='glaze')throw Error('Changed material order')
  batch.push(thin?slate(g):g)
 }
 if(batch.length!==64)throw Error('No matching neutral batch')
 return batch
}
