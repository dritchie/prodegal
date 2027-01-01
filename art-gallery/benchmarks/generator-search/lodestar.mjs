// The same branching skeleton sets the extent of light and (in one arm)
// attracts agents that also follow one another's trails. A fine point cloud
// condenses wherever many trails cross. No branch is rendered as a line.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'

const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const skies=['waves','gyroid','fbm','cells']
const pool={}
for(const [id,row] of bank.entries())for(const [j,n] of row.entries()){
 if(skies.includes(n.form)&&Object.keys(n.inputs).length)continue
 ;(pool[n.form]??=[]).push({id,j})
}

function stars(seed){
 const p=samplePalette((seed^0x4af2c73b)>>>0).palette,z=p.latents
 const h=z[0],arc=(z[1]>.5?1:-1)*(.248+.185*z[7]),light=z[5]>.76
 const c=z[11]<.095?.125:.79+.41*z[2]
 function ramp(v,a,t){
  return v.map((l,i)=>oklchHex(light?1.057-l:l,a[i]*c,h+arc*t[i]))
 }
 const colors=ramp([.09,.164,.232,.304,.391],[.033,.052,.078,.099,.117],[-.17,-.08,0,.14,.36])
 const inkColors=ramp([.168,.37,.557,.815,.969],[.063,.137,.171,.125,.039],[.18,.93,1.04,1.26,1.48])
 return {...p,design:'lodestar',light,colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}

export function lodestar(seed,used,bound){
 const r=rng(seed),p=stars(seed),nodes=[],signals=[]
 const pick=a=>a[Math.floor(r()*a.length)]
 function borrow(form){
  const s=pick(pool[form].filter(t=>!used.has(t.id)))
  if(!s)throw Error('Out of '+form)
  used.add(s.id);signals.push(s)
  return {...bank[s.id][s.j].params}
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const type=pick(skies),sky=borrow(type)
 if(type==='cells')Object.assign(sky,{distanceMode:pick(['nearest','boundaries']),siteCount:4+Math.floor(r()*15)})
 else Object.assign(sky,{frequency:.56+1.57*r(),...(type==='fbm'?{octaves:3}:{})})
 const ground=add('normalize',{a:add(type,{},sky)})
 const direction=add('directionField',{field:ground},{amount:1,turns:.29+1.36*r()},'velocity')
 const branch=borrow('branches'),concentration=r(),radius=.032+.105*r()
 const tree=add('branches',{driver:ground,flow:direction},{...branch,seed,startX:.11+.78*branch.startX,startY:.11+.78*branch.startY,
  maxChildren:pick([2,2,3]),maxPoints:52+Math.floor(188*concentration),attractorCount:265+Math.floor(422*r()),
  stepLength:.015+.016*r(),minForkSpacing:.021+.092*r(),attractionRadius:.27+.15*r(),
  baseWidth:.0029+.002*r(),thicknessScale:.00068+.0012*r(),flowInfluence:.24+1.39*r(),channel:'density'})
 const distance=add('distanceTransform',{a:tree},{threshold:.45})
 const light=add('invert',{a:add('threshold',{a:distance},{amount:radius,sharpness:(2.36+2.18*r())/radius})})
 const agents=borrow('physarum'),pull=.49+1.37*r()
 const trail=add('physarum',{driver:light,flow:direction},{...agents,seed:seed+1,agentCount:216+Math.floor(770*r()),
  guideInfluence:bound?pull:0,flowInfluence:.082+.475*r(),depositAmount:.037+.037*r(),trailRetention:.938+.047*r(),
  sensorDistance:2.24+5.25*r(),iterations:84+Math.floor(r()*108)})
 const path=add('linearRemap',{a:trail},{inputMin:0,inputMax:.37+.21*r(),outputMin:0,outputMax:1})
 const density=add('multiply',{a:path,b:light})
 const dew=add('stipplePattern',{field:density},{...borrow('stipplePattern'),seed:seed+2,dotCount:31500+Math.floor(46900*r()),
  dotOpacity:.67+.32*r(),radiusMin:.54+.21*r(),radiusRange:.41+.74*r()},'coverage')
 const level=add('mix',{a:light,b:path},{amount:.69+.17*r()})
 const height=add('add',{a:level,b:dew})
 const back=add('applyPalette',{field:ground},{colors:p.colors},'color')
 const front=add('relief',{field:height},{...borrow('relief'),colors:p.inkColors,ambient:.58,diffuse:.55,
  slopeStrength:.93+1.17*r(),specular:.058+.129*r(),lightElevation:.91+.31*r()},'color')
 const color=add('composite',{background:back,foreground:front,mask:light},{opacity:1,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 assertDistinctBlends(g);validateProgram(g);validateProgram(renderPrograms(g))
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'lodestar',mode:bound?'drawn':'free',seed,type,radius,pull,parents:signals.map(s=>s.id),
  signals,material:'relief',colorDesign:'lodestar',forms:nodes.map(n=>n.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 return g
}
export function starSet(bound){
 const used=new Set()
 return Array.from({length:64},(_,i)=>lodestar(1307900000+i*8,used,bound))
}
