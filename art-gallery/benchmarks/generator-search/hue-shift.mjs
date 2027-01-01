// Reassign ramp hue at the same frequency boundary as the dye study.
// Search for the nearest hue we can display at the original L and C.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
import {boundary} from './dye.mjs'
function turn(hex,goal){
 const [l,c]=hexLch(hex)
 for(let i=0;i<180;i++)for(const s of [1,-1]){
  const color=oklchHex(l,c,goal+s*i/360)
  const [v,w]=hexLch(color)
  if(Math.abs(l-v)<.0035&&Math.abs(c-w)<.0035)return color
 }
 return hex
}
export function hueShift(g){
 const p=g.colorPalette,z=p.latents
 assert.equal(g.lineage.colorDesign,'mineral')
 assert.equal(g.images[0].treatment,'relief')
 if(p.design!=='mineral')return g
 const {i,share}=boundary(renderPrograms(g).images[0],.21+.12*z[10])
 const pale=z[5]>.82
 const h=z[0],k=h+(z[6]<.5?-1:1)*(.295+.113*z[1])
 const colors=p.colors.map((hex,j)=>turn(hex,((j<i)===pale?k:h)+.021*((pale?4-j:j)-2)))
 g.images[0].colors=colors
 g.colorPalette={...p,colors,lch:colors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0]),design:'hueShift'}
 g.lineage.colorDesign='hueShift'
 g.lineage.hueShift={i,share}
 assertDistinctBlends(g)
 return g
}
export function shadeStudy(worker){
 return Array.from({length:64},(_,i)=>i%3===worker?hueShift(JSON.parse(fs.readFileSync('../../dist/atelier/runs/slotsNew/'+String(i).padStart(2,'0')+'.json'))):null)
}
