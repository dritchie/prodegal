// Reserve part of a continuous ramp for the broad keeper field. The
// remaining stops let the orbit move from that local hue into the light.
import {oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {detailBatch} from './orbit-detail.mjs'

export function ground(g){
 const p=g.images[0],f=p.field
 if(g.lineage.experiment!=='orbit'||f.op!=='mix'||f.a.op!=='linearRemap')throw Error('Expected measured paper')
 const palette=g.colorPalette,z=palette.latents
 const dark=hexLch(p.colors[0])[0]<hexLch(p.colors[4])[0]
 const light=x=>dark?x:1-x
 const h=z[0],sign=z[6]<.5?-1:1,k=h+sign*(.245+.113*z[4]),q=h-sign*(.16+.17*z[10])
 const c=.081+.063*z[2]
 const colors=[
  oklchHex(light(.135+.075*z[1]),c*.86,h),
  oklchHex(light(.28+.054*z[3]),c,h+.047*sign),
  oklchHex(light(.395+.073*z[5]),c+.028,k),
  oklchHex(light(.752+.073*z[4]),c+.024,q),
  oklchHex(light(.93+.042*z[7]),.055,q+.035)
 ]
 if(z[11]<.12)for(const [j,v] of colors.entries())colors[j]=oklchHex(hexLch(v)[0],.012,h)
 const before={amount:f.amount,colors:p.colors}
 f.amount=.50+.057*z[9]
 p.colors=colors
 g.colorPalette={...palette,design:'orbit-ground',colors,lch:colors.map(hexLch)}
 g.lineage.ground=before
 g.lineage.colorDesign='orbit-ground'
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function groundBatch(){return detailBatch(true).map(ground)}
