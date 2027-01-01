// One continuous ramp maps the darker flow and brighter islands. Only
// the underpainting changes. Preserve the existing luminous stipple ink.
import {oklchHex,hexLch} from '../../dist/continuous-palette.js'
export function twoInks(g){
 const {colorPalette:p,lineage:m}=g
 if(m.experiment!=='tidal'||m.mode!=='scatter'||m.colorDesign!=='tidal')throw Error('Expected an untreated stippled current')
 const z=p.latents,h=z[0],d=(z[2]<.5?-1:1)*(.315+.118*z[5])
 const chroma=(z[4]<.105?.16:.85+.29*z[8])
 // The first two stops both contribute to the paper between strokes.
 // Bring chroma into this interval without pushing up the highlights.
 const levels=[.147+.049*z[7],.288+.058*z[3],.449+.04*z[9],.654,.873]
 const arc=[-.071,-.039,.87,1,1.055],sat=[.075,.134,.156,.153,.095]
 const colors=levels.map((L,i)=>oklchHex(L,chroma*sat[i],h+arc[i]*d))
 if(g.images[0].treatment!=='applyPalette'||g.images[0].field.op!=='mix')throw Error('Expected the flow on paper')
 g.images[0].colors=colors
 Object.assign(p,{design:'twoInks',colors,lch:colors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])})
 m.colorDesign='twoInks'
 return g
}

import {context,field} from '../../dist/fields.js'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
// Find the outer end of a populated arm of the actual Julia, then light
// the nearby part of the curve. Only this one field reaches both readers.
export function sideLight(g){
 const {lineage:m}=g
 if(m.experiment!=='tidal'||m.mode!=='scatter'||m.colorDesign!=='tidal')throw Error('Expected stippled current')
 const z=g.colorPalette.latents,theta=z[7]*2*Math.PI,co=Math.cos(theta),si=Math.sin(theta)
 const [ground,ink,blend]=g.images,mass=ink.field
 const dist=ground.field.b.a.a,dots=blend.mask.source.field
 if(dist.op!=='distanceTransform'||dist.a.op!=='julia'||dots.op!=='linearRemap'||dots.a.op!=='julia')throw Error('Wrong sources')
 const n=192,values=field(mass,context(n)),hits=[]
 for(let i=0;i<values.length;i++)if(values[i]>=dist.threshold){
  const dx=i%n/n-.5,dy=Math.floor(i/n)/n-.5
  hits.push({dx,dy,d:dx*co+dy*si})
 }
 if(!hits.length)throw Error('Empty field')
 hits.sort((a,b)=>b.d-a.d)
 const count=Math.max(1,Math.round(hits.length*(.045+.133*z[1])))
 let x=.5+.049*co,y=.5+.049*si
 for(const point of hits.slice(0,count)){x+=point.dx/count;y+=point.dy/count}
 const spot={op:'shapes',shape:'circle',profile:'soft',seed:m.seed,x,y,
   radius:.113+.149*z[8],softness:.027+.052*z[9],strength:.89}
 const light={op:'multiply',a:mass,b:spot}
 dist.a=light
 dots.a=light
 // Leave the contour signal and both pigment ramps alone. The new node
 // gates the support of the two readers, including their blurred halo.
 m.forms.push('shapes','multiply')
 m.edges=m.edges.map(s=>s.replace(/^julia>a>(distanceTransform|linearRemap)$/,'multiply>a>$1'))
 m.edges.push('julia>a>multiply','shapes>b>multiply')
 m.mode='side'
 audit(m.forms.map(form=>({form,inputs:{}})))
 assertDistinctBlends(g)
 return g
}
