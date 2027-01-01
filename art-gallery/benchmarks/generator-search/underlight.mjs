// Keep the marks, including their original ink colors. Shift the second
// family of hues to occupy the middle of the wash under them. Unchanged
// light paper and neutrals remain part of the paired sample.
import fs from 'node:fs'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {auditFlock} from './flock-audit.mjs'

export function underlight(g){
 auditFlock(g)
 const p=g.colorPalette,z=p.latents
 if(z[11]<.095||p.light)return g
 const arc=(z[6]<.5?-1:1)*(.245+.103*z[1])
 const h=z[0]+.106*arc,m=.91+.24*z[2]
 const colors=p.colors.map((old,i)=>{
  if(i===0)return old
  const t=[0,-.13,-.045,.95,1.105][i],l=p.lch[i][0]
  const c=[0,.082,.127,.127,.108][i]
  return oklchHex(l,m*c,h+arc*t)
 })
 Object.assign(p,{colors,lch:colors.map(hexLch),design:'underlight'})
 g.lineage.colorDesign=p.design
 for(const key of ['ab','b'])g.graph.nodes[key].genome.images[0].colors=colors
 auditFlock(g)
 return g
}

export function underSet(){
 return Array.from({length:64},(_,i)=>{
  const id=String(i).padStart(2,'0')
  return underlight(JSON.parse(fs.readFileSync('../../dist/atelier/runs/flightNew/'+id+'.json')))
 })
}
