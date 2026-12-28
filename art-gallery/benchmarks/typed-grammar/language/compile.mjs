import {forms} from './spec.mjs'
import {encode,decode} from './codec.mjs'
import {validateProgram} from '../../../dist/hybrid-genome.js'
import {encodePrograms} from '../../../dist/program-format.js'
import {prepareImages} from '../../../dist/image-graph.js'

function hybrid(f,{a,b,mask},p){
 const nodes={},controls={}
 const parent=(g,id)=>{
  if(g.version===2){nodes[id]={kind:'source',genome:g};return id}
  for(const [k,v] of Object.entries(g.graph.nodes))nodes[id+k]=v.kind==='source'?v:{...v,a:id+v.a,b:id+v.b}
  return id+g.graph.root
 }
 for(const [key,v] of Object.entries(p))if(key.includes('.')){
  const [m,k]=key.split('.')
  ;(controls[m]??={})[k]=v
  delete p[key]
 }
 nodes.root={kind:'hybrid',method:f.method,...p,controls,a:parent(a,'a'),b:parent(b,'b'),mask,pipeline:[]}
 return {version:3,seed:p.seed,fieldFormat:'literal-v1',graph:{root:'root',nodes}}
}
const art=(image,seed=1)=>({version:2,seed,fieldFormat:'literal-v1',image})
function build(f,inputs,p,sharedBase){
 const op=f.op
 if(f.kind==='root')return {art:art(inputs.color,p.seed)}
 if(f.kind==='hybrid')return {art:hybrid(f,inputs,p)}
 if(f.kind==='solid')return {color:{op:'solidColor',...p}}
 if(f.kind==='composite')return {color:{op:'composite',...p,...inputs}}
 if(f.kind==='material'){
  const color={op,...p,...inputs}
  return {color,...Object.fromEntries(['coverage','luminance'].map(channel=>[channel,{op:'artworkChannel',channel,artwork:art(color)}]))}
 }
 if(f.kind==='stage'||f.kind==='postProgram'){
  const {base,...ports}=inputs
  let stage={op,...p,...ports}
  if(f.mode)stage={op,symmetry:{mode:f.mode,...p}}
  if(f.warp){
   const {boundary,compose,...params}=p
   stage={op,boundary,warps:[{type:f.warp,...params,...ports}]}
  }
  function append(pipeline=[]){
   if(!p.compose)return [...pipeline,stage]
   const prior=pipeline.at(-1)
   if(prior?.op!=='deform'||prior.boundary!==stage.boundary)throw Error('Incompatible deformation chain')
   return [...pipeline.slice(0,-1),{...stage,warps:[...prior.warps,...stage.warps]}]
  }
  if(f.kind==='postProgram'){
   if(base.version===2)return {art:{...base,pipeline:append(base.pipeline)}}
   const {root,nodes}=base.graph
   return {art:{...base,graph:{root,nodes:{...nodes,[root]:{...nodes[root],pipeline:append(nodes[root].pipeline)}}}}}
  }
  // Preserve the input edge at a fork. Composed warps must still fuse
  // before sampling, so they cannot reuse an already sampled result.
  if(sharedBase&&!p.compose)return {color:{op:'imageStage',input:base,pipeline:[stage]}}
  // Solid leaves have no local pipeline in imagePlan.
  const target=base.op==='solidColor'?{op:'composite',foreground:base,background:base}:base
  return {color:{...target,pipeline:append(target.pipeline)}}
 }
 const v=f.vector?{inputType:'velocity'}:{}
 let expr={op:op??(f.outputs.velocity?'vectorChannel':'artworkChannel'),...p,...inputs,...v}
 if(f.mode){
  const {amount,...mapping}=p
  expr={op,...inputs,...v,symmetry:{mode:f.mode,...mapping},...amount===undefined?{}:{amount}}
 }
 if(f.warp){
  const {a,...ports}=inputs,{boundary,compose,...params}=p
  if(compose&&(a.op!=='deform'||a.boundary!==boundary))throw Error('Incompatible deformation chain')
  expr={op,a:compose?a.a:a,boundary,warps:[...compose?a.warps:[],{type:f.warp,...params,...ports}]}

 }
 if(f.kind==='pattern'||op==='fluid')return Object.fromEntries(Object.keys(f.outputs).map(channel=>[channel,
  {op:op==='fluid'?'fluidChannel':'patternChannel',source:expr,channel}]))
 return {[Object.keys(f.outputs)[0]]:expr}
}
export function compile(graph){
 const results=[],nodes=decode(encode(graph)),uses=new Map()
 for(const {inputs} of nodes)for(const ref of Object.values(inputs))uses.set(ref,(uses.get(ref)??0)+1)
 for(const {form,inputs,params} of nodes){
  const f=forms[form],ports={}
  for(const [key,ref] of Object.entries(inputs)){
   const [id,output]=ref.split('.')
   ports[key]=id.startsWith('@')?{op:'channel',parent:id.slice(1),channel:output}:results[id][output]
  }
  const p={...f.defaults,...params}
  if(form==='shapes'&&(['band','spots'].includes(p.shape)&&p.profile!=='soft'||p.profile==='soft'&&!['circle','band','spots'].includes(p.shape)))throw Error('Incompatible shape/profile')
  if(form==='linearRemap'&&p.inputMin===p.inputMax)throw Error('Empty remap interval')
  results.push(build(f,ports,p,uses.get(inputs.base)>1))
 }
 const g=encodePrograms(prepareImages(results.at(-1).art))
 validateProgram(g)
 return g
}
