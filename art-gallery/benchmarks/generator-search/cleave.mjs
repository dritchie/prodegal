// One fracture guided by the ground. Mask strokes rather than whole panes.
// Compare bending the pen with the continuous ground to turning it at a crack.
import {workshop} from './inlay.mjs'
import {pigments} from './cambium.mjs'

export function cleave(seed,used,turn){
 const {r,pick,add,borrow,finish}=workshop(seed,used)
 const p={...pigments(seed),design:'cleave'}
 const kind=pick(['waves','fbm','gyroid','ridged'])
 const sky=borrow(kind,t=>!Object.keys(t.inputs).length)
 Object.assign(sky,{seed,frequency:.8+1.61*r()})
 if('octaves' in sky)sky.octaves=3
 if(kind==='waves')Object.assign(sky,{planeFrequency:.65+1.55*r(),radialFrequency:.73+1.47*r()})
 const broad=add('normalize',{a:add(kind,{},sky)})
 // Initiate cracks in a band, sometimes quite close to one edge. Limit
 // opening angles when the band occupies much of the width of the sheet.
 const span=.64+4.74*r(),start=(Math.PI*2-span)*r()
 const u=.19+.62*r(),v=.19+.62*r(),w=.074+.32*r(),h=.068+.31*r()
 const plate=add('fracture',{driver:broad},{...borrow('fracture'),seed:seed+1,channel:'region',
  initialAngleMin:start,initialAngleMax:start+span,iterations:104+Math.floor(67*r()),
  initialCracks:6+Math.floor(11*r()),branchProbability:.026+.048*r(),
  crackWidth:.0028+.0046*r(),turnRange:.035+.365*r(),stepLength:.012+.008*r(),maxTips:101,
  guideInfluence:.18+1.48*r(),startMinX:Math.max(.02,u-w),startMaxX:Math.min(.98,u+w),
  startMinY:Math.max(.02,v-h),startMaxY:Math.min(.98,v+h)})
 const pigment=add('mix',{a:plate,b:broad},{amount:.33+.27*r()})
 const turnCount=.38+.81*r()
 const pen=add('directionField',{field:turn?plate:broad},{turns:turnCount,amount:.72+.34*r()},'velocity')
 const strokes=add('traceFlow',{field:pigment,flow:pen},{...borrow('traceFlow'),seed:seed+2,
  strokeCount:1470+Math.floor(1900*r()),steps:51+Math.floor(56*r()),strokeRadius:.68+.38*r(),
  strokeOpacity:.39+.28*r(),speedScale:.46+.61*r()},'coverage')
 // Give the brush a little bite even where the ground rejects most pigment.
 const band=add('threshold',{a:broad},{amount:.26+.42*r(),sharpness:8+24*r()})
 const amount=add('linearRemap',{a:band},{inputMin:0,inputMax:1,outputMin:.14+.19*r(),outputMax:1})
 const mask=add('multiply',{a:amount,b:strokes})
 const background=add('relief',{field:plate},{...borrow('relief'),colors:p.colors,
  lightElevation:.58+.48*r(),ambient:.57+.18*r(),diffuse:.47+.23*r(),specular:.038+.081*r(),slopeStrength:1.68+1.61*r()},'color')
 const foreground=add('applyPalette',{field:pigment},{colors:p.inkColors},'color')
 const both=add('composite',{foreground,background,mask},{blend:'normal',opacity:.96},'color')
 return finish(both,p,'cleave',{kind,mode:turn?'turn':'slide',turnCount},null)
}

export function cleaveSet(turn){
 const used=new Set()
 return Array.from({length:64},(_,i)=>cleave(1515000000+131*i,used,turn))
}
