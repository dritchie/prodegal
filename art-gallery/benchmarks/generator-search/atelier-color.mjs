// Color interventions on the existing five-stop material ramps only.
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {rng} from '../../dist/engine.js'
const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i])
export function colorStudy(g,method){
 const old=g.colorPalette,z=old.latents
 const sign=z[6]<.5?-1:1
 const h=z[0],delta=sign*(.26+.22*z[1]),C=.112+.105*z[2]
 // Two shoulders hold hue as the field changes value. Move their
 // boundary off center so a dense midtone has a definite color.
 const switchAt=z[10]<.5?1:2
 const offset=(z[7]-.5)*.10
 const hues=Array.from({length:5},(_,i)=>{
  if(method==='arc')return h+delta*(i/4)*(1.03+.28*z[8])
  if(method==='jewel'&&i===2)return h-delta*(.57+.22*z[7])
  return h+(i>switchAt?delta:0)+offset*(i-2)/2
 })
 function ramp(ink){
  const levels=ink?old.inkLch:old.lch
  // For whole-program hybrids give the ink parent an opposing emphasis.
  return levels.map(([L],i)=>{
   const angle=ink?h+delta-(hues[i]-h):hues[i]
   return oklchHex(L,C*([.78,.98,1,.97,.81][i])*(ink?.91:1),angle)
  })
 }
 const colors=ramp(false),inkColors=ramp(true)
 const paint=n=>{
  if(!n||typeof n!=='object')return
  if(Array.isArray(n.colors)){
   if(same(n.colors,old.colors))n.colors=colors
   else if(same(n.colors,[...old.colors].reverse()))n.colors=[...colors].reverse()
   else if(same(n.colors,old.inkColors))n.colors=inkColors
  }
  for(const child of Object.values(n))paint(child)
 }
 paint([g.images,g.pipeline,g.graph])
 g.colorPalette={...old,design:method,colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch)}
 g.lineage.colorDesign=method
 return g
}
export function colorTrial(g){
 const r=rng((g.lineage.seed^0x1c3d5e79)>>>0)()
 return colorStudy(g,r<.5?'pair':r<.75?'arc':'jewel')
}
