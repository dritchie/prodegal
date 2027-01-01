// A keeper tree is an armature, never a drawing pasted over another.
// Its signed distance determines the scope of the ink and the direction
// of the individual marks. Change only the tangent/normal relationship.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={fbm:[],waves:[],gyroid:[],branches:[],traceFlow:[],relief:[]}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(!Object.hasOwn(pool,n.form))continue
 if(['waves','gyroid','fbm'].includes(n.form)&&Object.keys(n.inputs).length)continue
 pool[n.form].push({id,j})
}
export function pigments(seed){
 const p=samplePalette((seed^0x35f817cb)>>>0).palette,z=p.latents
 const h=z[0],arc=(z[1]<.5?1:-1)*(.219+.211*z[7]),pale=z[3]<.25
 const strength=z[11]<.086?.147:.78+.35*z[4]
 const colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  const base=[.08,.156,.252,.322,.41][i]+z[9]*.038
  colors.push(oklchHex(pale?1.04-base:base,strength*[.029,.064,.085,.108,.133][i],h+arc*[-.26,-.12,0,.1,.34][i]))
  const ink=[.173,.368,.631,.803,.944][i]
  inkColors.push(oklchHex(pale?1.092-ink:ink,strength*[.046,.119,.168,.148,.072][i],h+arc*[.052,.606,.931,1.071,1.24][i]))
 }
 return {...p,design:'cambium',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function cambium(seed,used,tangent){
 const r=rng(seed),p=pigments(seed),parents=[],signals=[],nodes=[]
 const pick=a=>a[Math.floor(a.length*r())]
 function source(kind){
  const s=pick(pool[kind].filter(t=>!used.has(t.id)&&!parents.includes(t.id)))
  if(!s)throw Error('No distinct '+kind+' available')
  parents.push(s.id);signals.push(s)
  return bank[s.id][s.j].params
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const type=pick(['fbm','waves','gyroid']),air=source(type),rule=source('branches'),pen=source('traceFlow'),light=source('relief')
 const paper=add('normalize',{a:add(type,{},air)})
 const x=.15+.7*rule.startX,y=.15+.7*rule.startY
 const angle=Math.atan2(.5-y,.5-x)+Math.PI*(.22+.56*r())
 const guide=add('shapes',{},{shape:'band',seed,x,y,angle,profile:'soft',radius:.059+.181*r(),softness:.011+.04*r(),strength:1})
 const current=add('directionField',{field:paper},{turns:.56+1.05*r(),amount:1},'velocity')
 const wood=add('branches',{driver:guide,flow:current},{...rule,seed,startX:x,startY:y,
  maxChildren:pick([2,2,3]),maxPoints:66+Math.floor(191*r()),attractorCount:270+Math.floor(370*r()),
  stepLength:.014+.012*r(),minForkSpacing:.034+.068*r(),attractionRadius:.26+.18*r(),
  baseWidth:.003+.003*r(),thicknessScale:.00047+.00072*r(),flowInfluence:.26+1.33*r(),channel:'density'})
 const near=add('distanceTransform',{a:wood},{threshold:.47})
 const radius=.021+.067*r()
 const body=add('invert',{a:add('threshold',{a:near},{amount:radius,sharpness:(2.22+2.78*r())/radius})})
 const flow=add(tangent?'curl':'gradient',{field:near},{amount:(tangent?1:-1)*(.66+.54*r())},'velocity')
 const marks=add('traceFlow',{field:body,flow},{...pen,seed,strokeCount:1480+Math.floor(3130*r()),
  steps:27+Math.floor(47*r()),strokeRadius:.58+.38*r(),strokeOpacity:.43+.29*r()},'coverage')
 const bark=add('mix',{a:body,b:marks},{amount:.45+.29*r()})
 const ground=add('applyPalette',{field:paper},{colors:p.colors},'color')
 const raised=add('relief',{field:bark},{...light,ambient:.47+.21*r(),slopeStrength:2.07+3.78*r(),specular:.065+.18*r(),colors:p.inkColors},'color')
 const color=add('composite',{background:ground,foreground:raised,mask:body},{opacity:1,blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[1].normalBoundary='frame'
 g.images[1].field.b.source.flow.flowBoundary='frame'
 assertDistinctBlends(g);validateProgram(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'cambium',mode:tangent?'along':'across',seed,parents,signals,type,radius,material:'relief',colorDesign:'cambium',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function cambiumSet(tangent){
 const used=new Set()
 return Array.from({length:64},(_,i)=>cambium(1005750000+i,used,tangent))
}
