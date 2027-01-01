// In keepers 293, 1656, 2005 and 2228, the tile graph displaces a
// separate image before lighting it. Vary the reach of the same joints.
// No other branch gets the original surface, even as a mask.
import {workshop} from './inlay.mjs'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
const models=[{id:293,kind:'flame'},{id:1656,kind:'cells'},{id:2005,kind:'reaction'},{id:2228,kind:'fracture'}]
export function enamelPigments(seed){
 const p=samplePalette((seed^0x456fa1c9)>>>0).palette,z=p.latents
 const hue=z[0],arc=(z[1]<.5?-1:1)*(.28+.18*z[9])
 const strength=z[11]<.072?.11:.77+.38*z[2]
 const light=z[7]<.21
 const colors=[.124,.274,.531,.664,.854].map((l,i)=>{
  const L=l+(z[3]-.5)*.095
  return oklchHex(light?1.012-L:L,strength*[.042,.095,.146,.148,.101][i],
   hue+arc*[-.17,.03,.26,.87,1.09][i])
 })
 return {...p,design:'muntin',colors,lch:colors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function muntin(seed,used,round,kind){
 const {r,add,borrow,pick,finish}=workshop(seed,used)
 const model=pick(kind?models.filter(m=>m.kind===kind):models),type=model.kind,p=enamelPigments(seed)
 const field=borrow(type,n=>!Object.keys(n.inputs).length)
 if(type==='cells')field.siteCount=6+Math.floor(r()*29)
 if(type==='flame')field.samplesPerPixel=3
 if(type==='reaction')field.iterations=43+Math.floor(57*r())
 if(type==='fracture')Object.assign(field,{channel:'density',crackWidth:.003+.007*r()})
 const source=add(type,{},field)
 const tile=borrow('tiles'),gridSize=3+Math.floor(9*r())
 const width=(.068+.126*r())/gridSize
 const bars=add('tiles',{},{...tile,gridSize,channel:'density',connectionProbability:.44+.35*r(),strokeWidth:width})
 // The signed distance is measured in frame units. Reverse its sign
 // once, then roll off the displacement over the width of one joint.
 const support=round?add('threshold',{a:add('invert',{a:add('distanceTransform',{a:bars},{threshold:.5})})},
  {amount:1,sharpness:2.52/width}):bars
 const rule=borrow('warp'),distance=(.14+.31*r())/gridSize
 const body=add('warp',{a:source,b:support},{...rule,boundary:'mirror',amount:distance,displacementScale:1,
  offsetX:(r()-.5)*.51/gridSize,offsetY:(r()-.5)*.51/gridSize})
 const paint=add('relief',{field:body},{...borrow('relief'),colors:p.colors,
  slopeStrength:1.03+3.92*r(),ambient:.48+.13*r(),lightElevation:.6+.58*r(),diffuse:.52+.23*r(),
  specular:.117+.185*r(),shininess:6+12*r()},'color')
 return finish(paint,p,'muntin',{mode:round?'round':'cut',model,gridSize,width,distance})
}
export function muntinSet(round){
 const used=new Set()
 return Array.from({length:64},(_,i)=>muntin(1465350000+i*11,used,round))
}
