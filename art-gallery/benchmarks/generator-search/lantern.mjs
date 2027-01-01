// Locate empty space among the donor's points before designing illumination.
// Every use of the distance field is downstream of the same coordinate change.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {field,context} from '../../dist/fields.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {forms} from '../typed-grammar/language/spec.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const points=[],marks=[]
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(n.form==='cells'&&!Object.keys(n.inputs).length)points.push({id,j})
 if(Object.keys(n.inputs).length!==1)continue
 const [key,link]=Object.entries(n.inputs)[0],prev=parseInt(link),leaf=g[prev]
 if(!leaf||Object.keys(leaf.inputs).length)continue
 if(key==='flow'&&link.endsWith('.velocity')&&leaf.form==='fluid'&&['physarum','deposition','gabor','growth','branches'].includes(n.form)
  ||key==='field'&&link.endsWith('.field')&&['waves','ridged','gyroid','fbm'].includes(leaf.form)&&n.form==='contourBands')
  marks.push({id,j,prev,key})
}
function vacant(plain,params,target,offset){
 const n=64,{boundary,...spec}={...forms['deform/noise'].defaults,...params}
 const map=field({op:'deform',a:{op:'cells',...plain},boundary,warps:[{type:'noise',...spec}]},context(n))
 const [a,b]=target
 let best=-Infinity,center
 for(let i=0;i<map.length;i++){
  const x=(i%n)/n,y=Math.floor(i/n)/n,d=Math.hypot(x-.5,y-.5)
  if(Math.min(x,y,1-x,1-y)<.14||(offset?d<.175:d>.09))continue
  const value=map[i]-2.4*Math.hypot(x-a,y-b)
  if(value>best){best=value;center=[x,y]}
 }
 return center
}
function dye(seed){
 const p=samplePalette((seed^0x7ef54113)>>>0).palette,z=p.latents
 const h=z[1],arc=(z[4]>.5?-1:1)*(.238+.202*z[6]),t=z[3]<.062?.11:.72+.46*z[5]
 const colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  colors.push(oklchHex([.114,.24,.329,.255,.421][i]+.07*(z[7]-.5),t*[.027,.083,.115,.071,.106][i],h+arc*[.19,.01,-.05,-.17,.28][i]))
  inkColors.push(oklchHex([.21,.38,.601,.768,.975][i],t*[.071,.122,.174,.116,.046][i],h+arc*[.12,.82,1.08,.94,.75][i]))
 }
 return {...p,design:'lantern',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function lantern(seed,used,mode){
 const r=rng(seed),parents=[],signals=[],nodes=[]
 function source(list){
  const pool=list.filter(s=>!used.has(s.id)&&!parents.includes(s.id))
  const s=pool[Math.floor(r()*pool.length)]
  if(!s)throw Error('No available donor')
  parents.push(s.id);signals.push(s)
  return bank[s.id][s.j]
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const p=dye(seed),sites={...source(points).params,siteCount:8+Math.floor(28*r()),distanceMode:'nearest'}
 const change={seed,frequency:.105+.42*r(),amount:.19+.58*r(),octaves:4,persistence:.26+.22*r(),boundary:'mirror'}
 const body=add('deform/noise',{a:add('cells',{},sites)},change)
 const angle=2*Math.PI*r(),reach=.23+.11*r(),offset=mode==='offset'
 const target=offset?[.5+Math.cos(angle)*reach,.5+Math.sin(angle)*reach]:[.5,.5]
 const [x,y]=vacant(sites,change,target,offset)
 const sourceLight=add('shapes',{},{shape:'circle',profile:'soft',x,y,radius:.128+.172*r(),softness:.066+.062*r(),strength:.934+.066*r(),seed})
 const motif=source(marks),{id,prev,key}=signals[1],leaf=bank[id][prev]
 const guide=add(leaf.form,{},leaf.params,key==='flow'?'velocity':'field')
 const grain=add(motif.form,{[key]:guide},motif.params,key==='flow'?'field':'coverage')
 const stone=add('mix',{a:body,b:grain},{amount:.055+.171*r()})
 const hot=add('normalize',{a:add('multiply',{a:sourceLight,b:stone})})
 const mask=add('threshold',{a:hot},{amount:.245+.107*r(),sharpness:8+5*r()})
 const background=add('applyPalette',{field:stone},{colors:p.colors},'color')
 const foreground=add('relief',{field:hot},{colors:p.inkColors,light:r(),slopeStrength:4.1+6*r(),lightElevation:.56+.32*r(),
  ambient:.49,diffuse:.68,specular:.17+.24*r(),shininess:23+24*r()},'color')
 const color=add('composite',{foreground,background,mask},{opacity:1,blend:'normal'},'color')
 const base=add('art',{color},{seed},'art')
 add('post/soften',{base},{blurRadius:1.44/900,secondaryRadius:1.14/900,blendAmount:.75},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'lantern',mode,seed,parents,signals,type:leaf.form,grain:motif.form,material:'relief',colorDesign:'lantern',center:[x,y],
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function lanternSet(mode){
 const used=new Set()
 return Array.from({length:64},(_,i)=>lantern(936000000+i,used,mode))
}

