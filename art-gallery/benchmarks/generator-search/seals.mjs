// Construct a small fractured die. Impress the whole sheet once.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {geometry} from '../../dist/structures.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={}
for(const [id,g] of bank.entries())for(const [j,t] of g.entries()){
 if(['growth','fracture'].includes(t.form)||!Object.keys(t.inputs).length)(pool[t.form]??=[]).push({id,j,params:t.params})
}
function colorsFor(seed,enamel){
 const p=samplePalette((seed^0x2871c39)>>>0).palette,z=p.latents
 const h=z[0],pale=z[4]<.23,arc=(z[1]<.5?1:-1)*(.22+.246*z[8])
 const colors=[],inkColors=[],s=z[2]<.09?.027:.61+.56*z[10]
 for(let i=0;i<5;i++){
  const t=i/4,l=.104+.254*t+.04*z[7]
  const light=[.175,.281,.359,.445,.331][i]
  const hue=h+(arc<0?-1:1)*(.249+.171*z[6])*[0,-.045,.07,.946,1][i]
  colors.push(enamel?oklchHex(pale?1.096-.77*light:light,s*[.068,.139,.127,.174,.154][i],hue):oklchHex(pale?1.06-l:l,s*(.027+.059*t),h+arc*.46*t))
  inkColors.push(oklchHex((pale?[.44,.33,.27,.58,.22]:[.13,.62,.43,.74,.91])[i],s*[.06,.18,.144,.12,.056][i],h+arc*(.34+t)))
 }
 return {...p,design:'seals',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0]),pale}
}
function die(r,params,sectors){
 const wedge=Math.PI/sectors
 for(let k=0;k<100;k++){
  const azimuth=wedge*(.18+.64*r()),radius=.101+.178*r()
  const x=.5+Math.cos(azimuth)*radius,y=.5+Math.sin(azimuth)*radius
  const angle=azimuth+Math.PI*r()
  const p={...params,seed:Math.floor(2e9*r()),initialCracks:r()>.53?2:3,iterations:12+Math.floor(17*r()),stepLength:.008+.005*r(),
   turnRange:.03+.38*r(),branchProbability:.011+.102*r(),maxTips:12,crackWidth:.007+.007*r(),
   initialAngleMin:angle,initialAngleMax:angle+Math.PI*(.41+1.57*r()),
   startMinX:x-.02,startMaxX:x+.02,startMinY:y-.016,startMaxY:y+.016,channel:'density'}
  const {segments}=geometry({op:'fracture',...p})
  const radii=segments.flatMap(({a:[x,y]})=>{
   const t=Math.atan2(y-.5,x-.5)
   return t>=-.11&&t<wedge+.11?[Math.hypot(x-.5,y-.5)]:[]
  })
  const reach=Math.max(...radii)
  if(reach>.439||reach<.166||reach-Math.min(...radii)<.076)continue
  if(segments.some(s=>Math.hypot(s.b[0]-.5,s.b[1]-.5)>.46))continue
  const n=segments.filter(({a:[x,y]})=>x>.5&&y>.5&&Math.atan2(y-.5,x-.5)<wedge).length
  if(n*p.stepLength*sectors>.58&&n*p.stepLength*sectors<3.68)return p
 }
 throw Error('No paths inside sector')
}
export function seal(seed,used,lens,enamel=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const parents=[],signals=[],nodes=[]
 function donor(form){
  const t=pick(pool[form].filter(t=>!used.has(t.id)&&!parents.includes(t.id)))
  if(!t)throw Error('Exhausted '+form)
  parents.push(t.id);signals.push({id:t.id,j:t.j})
  return {...t.params}
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const p=colorsFor(seed,enamel)
 const sectors=3+Math.floor(7*r()),mode=pick(['brick','glide','tile'])
 const paths=add('fracture',{},die(r,donor('fracture'),sectors))
 const motif=add('fold',{a:paths},{sectors})
 const count=pick([2,3,3,4]),rows=pick([2,3,4]),angle=r()*Math.PI
 const sheet=add('transform/'+mode+'/scalar',{a:motif},{angle,rows,count})
 // Invert the rotation and the stagger to select an actual impression.
 const centers=[]
 for(let j=0;j<rows;j++)for(let i=0;i<count;i++){
  const x=(i+.5-(mode==='brick'&&j%2?.5:0))/count-.5,y=(j+.5)/rows-.5
  if(Math.hypot(x,y)<.36)centers.push([Math.cos(angle)*x-Math.sin(angle)*y,Math.sin(angle)*x+Math.cos(angle)*y])
 }
 const [cx,cy]=pick(centers)
 const options={cx,cy,amount:.57+.407*r(),falloff:7.5+16*r(),boundary:'mirror',reverse:true}
 const impression=lens?add('deform/pinch',{a:sheet},options):sheet
 const type=pick(['fbm','gyroid','cells','ridged','waves']),params=donor(type)
 if(type==='cells')params.siteCount=Math.floor(6+17*r())
 else if(type==='waves')Object.assign(params,{radialFrequency:1.4+3*r(),planeFrequency:1.25+2*r()})
 else params.frequency=1.02+3.1*r()
 const air=add(type,{},params)
 const grain=pick(['gabor','deposition','physarum','reaction'])
 const detail=add(grain,{},donor(grain))
 const height=add('mix',{a:impression,b:detail},{amount:.16+.29*r()})
 // Inlay the ground at the actual edge of the enlarged impressions.
 // Only the final sheet feeds height, coverage and the distance field.
 let under=air
 if(enamel){
  const distance=add('distanceTransform',{a:impression},{threshold:.29})
  const reach=add('ridge',{a:distance})
  under=add('normalize',{a:add('add',{a:air,b:reach})})
 }
 const ground=add('applyPalette',{field:under},{colors:p.colors},'color')
 const ink=add('relief',{field:height},{colors:p.inkColors,light:r()*Math.PI*2,slopeStrength:1.17+3.06*r(),ambient:p.pale?.68:.49,diffuse:.44+.29*r(),specular:.25+.32*r(),lightElevation:.49+.42*r(),shininess:12+38*r()},'color')
 const strength=add('threshold',{a:air},{amount:.31+.16*r(),sharpness:4+5*r()})
 const transfer=add('linearRemap',{a:impression},{inputMin:0,inputMax:1,outputMin:.061+.123*r(),outputMax:1.13+.39*r()})
 const mask=add('multiply',{a:strength,b:transfer})
 const color=add('composite',{foreground:ink,background:ground,mask},{opacity:.96,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'seals',mode:enamel?'enamel':lens?'lens':'even',seed,parents,signals,type,grain,options,sectors,
  material:'relief',colorDesign:'seals',forms:nodes.map(n=>n.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function sealSet(lens,enamel=false){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return seal(937000000+i,used,lens,enamel)
 })
}
