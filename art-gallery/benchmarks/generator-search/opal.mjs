// Use one fracture both for the leaded glass and for a printing stencil.
// A separate keeper chip supplies the inlay. Then light the multiscale
// hybrid once with the same broad field that guided the fractures.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {oklchHex} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {auditNested} from './nested.mjs'
import {tideColors} from './tides.mjs'
import {chart} from './panes.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const reserved=new Set(['threshold','constant','glaze','applyPalette','relief','invert','fracture','multiply','flame','artworkChannel','vectorChannel','traceFlow','fluid','reaction','deposition','warp'])
const fine=read('signals').filter(v=>v.broad<.51&&v.nodes.length<6&&v.sd>.055&&v.nodes.every(n=>!reserved.has(n.form)))
const pool={'hybrid/shade':[],'hybrid/multiscale':[],glaze:[],relief:[],fracture:[],waves:[],fbm:[],gyroid:[]}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(!Object.hasOwn(pool,n.form))continue
 if(['waves','fbm','gyroid'].includes(n.form)&&Object.keys(n.inputs).length)continue
 pool[n.form].push({id,j})
}
export function opal(seed,used,negative){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],palette=tideColors(seed)
 const ink=[.26,.4,.54,.71,.84].map((l,i)=>oklchHex(l,.048+.021*palette.latents[4],palette.latents[0]+.31+i*.025))
 let error
 for(let attempt=0;attempt<150;attempt++){
  const nodes=[],signals=[],parents=[]
  const select=list=>{
   const t=pick(list.filter(t=>!used.has(t.id)&&!parents.includes(t.id)))
   if(!t)throw Error('No free donor')
   parents.push(t.id);signals.push({id:t.id,j:t.j})
   return t
  }
  const settings=k=>{
   const {id,j}=select(pool[k])
   return {...bank[id][j].params}
  }
  function add(form,inputs={},params={},out='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+out
  }
  try{
   const chip=select(fine)
   const type=pick(['gyroid','waves','fbm'].filter(f=>!chip.nodes.some(n=>n.form===f)))
   if(!type)continue
   const guide=add(type,{},{...settings(type),frequency:.8+2.15*r()})
   const span=.37+4.56*r(),start=r()*(2*Math.PI-span)
   const boundary=add('fracture',{driver:guide},{...settings('fracture'),seed,channel:'region',
    initialAngleMin:start,initialAngleMax:start+span,iterations:104+Math.floor(67*r()),initialCracks:7+Math.floor(14*r()),branchProbability:.021+.055*r(),
    crackWidth:.0025+.0046*r(),turnRange:.047+.47*r(),stepLength:.011+.011*r(),maxTips:107,guideInfluence:.14+1.34*r(),
    startMinX:.08,startMaxX:.92,startMinY:.08,startMaxY:.92})
   const baseColor=add('applyPalette',{field:boundary},{colors:palette.colors},'color')
   const body=add('art',{color:baseColor},{seed},'art')
   const layout=chart(renderPrograms(compile(nodes)).images[0].field,r)
   if(!layout)continue
   const amount=layout.level
   const stencil=add('threshold',{a:boundary},{amount,sharpness:88})
   const mask=negative?add('invert',{a:stencil}):stencil
   const offset=nodes.length,ref=x=>x.replace(/^\d+/,d=>offset+Number(d))
   for(const n of chip.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,v])=>[k,ref(v)])),n.params)
   audit(nodes)
   const veins=add('multiply',{a:mask,b:ref(chip.port)})
   const etched=add('glaze',{field:veins},{...settings('glaze'),colors:ink},'color')
   const face=add('art',{color:etched},{seed:seed+1},'art')
   const relief=add('relief',{field:guide},{...settings('relief'),colors:palette.colors,slopeStrength:3,ambient:.42,diffuse:.67,specular:.19},'color')
   const lamp=add('art',{color:relief},{seed:seed+2},'art')
   const white=add('constant',{},{value:1})
   function join(method,a,b,reverse,params){
    const t=settings('hybrid/'+method)
    for(const key of Object.keys(t))if(key.includes('.')&&!key.startsWith(method+'.'))delete t[key]
    return add('hybrid/'+method,{a,b,mask:white},{...t,...params,reverse,stack:[],seed:seed+(reverse?4:3)},'art')
   }
   const cut=join('multiscale',face,body,false,{amount:.21+.45*r(),'multiscale.blurRadius':.0034+.0071*r(),'multiscale.backgroundRadiusRatio':.63+.65*r()})
   join('shade',cut,lamp,true,{amount:.84,materialChannel:'luminance','shade.ambient':.56+.15*r(),'shade.diffuse':.53+.32*r(),'shade.geometryWeight':.81,'shade.shadingExponent':1.02})
   auditNested(nodes)
   const g=compile(nodes)
   validateProgram(g);assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'opal',mode:negative?'low':'high',seed,type,signals,parents,share:layout.share,level:amount,chip:chip.nodes.map(t=>t.form),
    structure:nodes.map(({form,inputs})=>({form,inputs})),forms:nodes.map(t=>t.form),material:'multiscale/shade',colorDesign:'tides',
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
   parents.forEach(id=>used.add(id))
   return g
  }catch(e){error=e}
 }
 throw error??Error('Exhausted viable panes')
}
export function opalSet(negative){
 const used=new Set([521,942,404,1323])
 return Array.from({length:64},(_,i)=>opal(1036640000+8*i,used,negative))
}
