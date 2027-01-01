// Branches, hatching and light meet in the serial join from the
// favorites. Compare carving across the branches with following them.
// All three source pictures have the very same scalar dependencies
// wherever a node is shared. Never feed a transformed copy around it.
import {workshop} from './inlay.mjs'
import {enamelPigments} from './muntin.mjs'
import {geometry} from '../../dist/structures.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {auditNested} from './nested.mjs'
import {auditGallery} from './flock-audit.mjs'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
export function briar(seed,used,follow){
 const {r,pick,borrow:take,parents,signals}=workshop(seed,used),nodes=[]
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const p=enamelPigments(seed),z=p.latents
 const light=z[7]<.21
 p.design='briar'
 const arc=(z[1]<.5?-1:1)*(.28+.18*z[9])
 p.inkColors=[.12,.38,.62,.81,.94].map((L,i)=>oklchHex(light?1.03-L:L,
  (z[11]<.072?.096:.78+.37*z[4])*[.041,.147,.137,.096,.065][i],z[0]+arc*[1.15,1.1,.89,.37,.28][i]))
 p.inkLch=p.inkColors.map(hexLch)
 const tree=take('branches')
 const growth={...tree,channel:'density',maxChildren:pick([2,2,3]),maxPoints:51+Math.floor(171*r()),
  minForkSpacing:.038+.078*r(),stepLength:.012+.018*r(),iterations:27+Math.floor(45*r()),
  attractionRadius:.29+.22*r(),attractorCount:240+Math.floor(384*r()),baseWidth:.002+.004*r(),
  thicknessScale:.00031+.00077*r(),flowInfluence:0,removalDistance:.038+.018*r()}
 if(!geometry({op:'branches',...growth}).segments.length)throw Error('No connected branches')
 const path=add('branches',{},growth)
 const radius=.019+.044*r()
 const distance=add('distanceTransform',{a:path},{threshold:.47})
 const tissue=add('invert',{a:add('threshold',{a:distance},{amount:radius,sharpness:2.53/radius})})
 const cells=add('cells',{},{...take('cells'),siteCount:5+Math.floor(28*r())})
 const pen=take('hatching')
 // One fine mark layer. The branch material always controls its reach.
 const marks=add('hatching',{field:follow?tissue:cells},{...pen,lineFrequency:2.2+3.6*r(),lineWidth:.32+.225*r(),lineSharpness:3.2+3.5*r()},'value')
 const cut=add('multiply',{a:marks,b:tissue})
 function surface(kind,field,options,offset){
  const color=add(kind,{field},options,'color')
  return add('art',{color},{seed:seed+offset},'art')
 }
 const line=surface('glaze',cut,{...take('glaze'),colors:p.inkColors,baseAbsorption:.7,concentrationScale:1.24},0)
 const wash=surface('applyPalette',tissue,{colors:p.colors},1)
 const lamp=surface('relief',cells,{...take('relief'),colors:p.colors,ambient:.38,diffuse:.73,slopeStrength:3.5,specular:.14},2)
 const mask=add('constant',{},{value:1})
 function join(method,a,b,reverse,settings){
  const params=take('hybrid/'+method)
  for(const k in params)if(k.includes('.')&&!k.startsWith(method+'.'))delete params[k]
  return add('hybrid/'+method,{a,b,mask},{...params,...settings,reverse,stack:[],seed:seed+(reverse?4:3)},'art')
 }
 const surface1=join('multiscale',line,wash,false,{amount:.23+.203*r(),'multiscale.blurRadius':.009+.014*r(),'multiscale.backgroundRadiusRatio':.62+.37*r()})
 join('shade',surface1,lamp,true,{amount:.91,materialChannel:'luminance','shade.ambient':light?.52:.57,
  'shade.diffuse':light?.56:1.01,'shade.geometryWeight':.83,'shade.blurRadius':.002,'shade.shadingExponent':.84})
 auditNested(nodes)
 const g=compile(nodes)
 g.graph.nodes.b.genome.images[0].normalBoundary='frame'
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'briar',mode:follow?'along':'across',seed,radius,parents,signals,
  structure:nodes.map(({form,inputs})=>({form,inputs})),forms:nodes.map(n=>n.form),material:'multiscale/shade',colorDesign:p.design,
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
 auditGallery(g)
 for(const id of parents)used.add(id)
 return g
}
export function briarSet(follow){
 const used=new Set()
 return Array.from({length:64},(_,i)=>briar(1468600000+13*i,used,follow))
}
