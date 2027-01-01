// Change only the chromatic paths of the two continuous ramps. The paper
// crosses to the second color just beyond the center. The ink crosses back.
import fs from 'node:fs'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {auditFlock} from './flock-audit.mjs'

export function nightArc(g){
 auditFlock(g)
 const p=g.colorPalette,z=p.latents
 if(z[11]<.095)return g
 const arc=(z[6]<.5?-1:1)*(.298+.134*z[1])
 const h=z[0],c=.88+.39*z[2]
 function ramp(old,turn,levels){
  return old.map(([l],i)=>oklchHex(l,c*levels[i],h+arc*turn[i]))
 }
 const colors=ramp(p.lch,[-.14,-.08,.008,.99,1.12],[.048,.101,.137,.153,.124])
 const inkColors=ramp(p.inkLch,[1.09,1.03,.96,.09,-.17],[.04,.123,.147,.117,.027])
 Object.assign(p,{colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),
  ground:colors[0],groundLch:hexLch(colors[0]),design:'night-arc'})
 g.lineage.colorDesign=p.design
 const {aa,ab,b}=g.graph.nodes
 aa.genome.images[0].colors=inkColors
 ab.genome.images[0].colors=colors
 b.genome.images[0].colors=colors
 auditFlock(g)
 return g
}

export function nightSet(){
 return Array.from({length:64},(_,i)=>{
  const id=String(i).padStart(2,'0')
  return nightArc(JSON.parse(fs.readFileSync('../../dist/atelier/runs/flightNew/'+id+'.json')))
 })
}
