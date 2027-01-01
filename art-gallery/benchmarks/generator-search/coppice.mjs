// Space-colonizing trees give the repeated stencil its hierarchy.
// Distance is measured after projection so the lines circling a stem
// have constant width on paper, even as the repeat changes size.
import {workshop} from './inlay.mjs'
import {pigments} from './cambium.mjs'
import {geometry} from '../../dist/structures.js'

export function coppice(seed,used,project){
 const {r,pick,add,borrow,finish}=workshop(seed,used)
 const p={...pigments(seed),design:'coppice'}
 const kind=pick(['waves','gyroid','fbm','ridged'])
 const cloud=borrow(kind,t=>!Object.keys(t.inputs).length)
 Object.assign(cloud,{seed,frequency:.72+1.37*r()})
 if(kind==='waves')Object.assign(cloud,{planeFrequency:.78+.86*r(),radialFrequency:1+1.47*r()})
 if('octaves' in cloud)cloud.octaves=3
 const broad=add('normalize',{a:add(kind,{},cloud)})
 const skeleton={...borrow('branches'),seed:seed+1,attractorCount:280+Math.floor(475*r()),
  startX:.41+.18*r(),startY:.54+.05*r(),channel:'density',attractionRadius:.17+.115*r(),
  removalDistance:.032+.02*r(),stepLength:.018,iterations:19,maxPoints:42+Math.floor(98*r()),
  minForkSpacing:.04+.065*r(),maxChildren:pick([2,2,3]),upwardBias:.19+.8*r(),
  flowInfluence:0,attractorDensity:.8,baseWidth:.006+.005*r(),thicknessScale:.0011+.0032*r()}
 const tree=geometry({op:'branches',...skeleton})
 if(!tree.segments.length)throw Error('No tree')
 const frame=Math.min(...tree.points.map(([x,y])=>Math.min(x,1-x,y,1-y)))
 if(frame<.049||tree.segments.some(t=>t.width>=frame))throw Error('Branch reaches the edge of its repeat')
 const root=add('branches',{},skeleton)
 const rows=2+Math.floor(r()*3),count=2+Math.floor(r()*3),angle=(r()-.5)*2.7
 const group=pick(['glide','brick','tile'])
 const repeat=add('transform/'+group+'/scalar',{a:root},{angle,rows,count})
 const lens=pick(['taper','taper','pinch','bend','twist'])
 const params={angle:r(),cx:(r()-.5)*.55,cy:(r()-.5)*.55,amount:lens==='twist'?.13+.22*r():.45+.5*r(),reverse:r()<.5,boundary:'mirror'}
 const network=project?add('deform/'+lens,{a:repeat},params):repeat
 const d=add('distanceTransform',{a:network},{threshold:.38})
 // A varying reach through the sheet changes the width of each halo.
 const radius=.016+.04*r()
 const slope=add('linearRemap',{a:broad},{inputMin:0,inputMax:1,outputMin:.2,outputMax:1.83})
 const ground=add('multiply',{a:d,b:slope})
 const veil=add('invert',{a:add('threshold',{a:ground},{amount:radius,sharpness:4.4/radius})})
 const stripes=add('contourBands',{field:d},{...borrow('contourBands'),lineFrequency:21+28*r(),
  lineWidth:.23+.25*r(),lineSharpness:3.6+4*r()},'coverage')
 const ring=add('mix',{a:broad,b:stripes},{amount:.28+.35*r()})
 const under=add('applyPalette',{field:broad},{colors:p.colors},'color')
 const ink=add('relief',{field:ring},{...borrow('relief'),colors:p.inkColors,
  lightElevation:.78+.57*r(),slopeStrength:.83+1.27*r(),specular:.026+.073*r(),diffuse:.46+.19*r(),ambient:.6+.15*r()},'color')
 const result=add('composite',{foreground:ink,background:under,mask:veil},{opacity:.96,blend:'normal'},'color')
 return finish(result,p,'coppice',{mode:project?'project':'flat',kind,radius,lens,group,rows,count,frame,points:tree.points.length})
}

export function coppiceSet(project){
 const taken=new Set()
 return Array.from({length:64},(_,i)=>coppice(1527349000+113*i,taken,project))
}
