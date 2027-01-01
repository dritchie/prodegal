// Lift a pair of connected finishing steps and their complete scalar inputs.
// Only the program entering the first step can change. No image from the
// receiving program is available to the mask or field branches.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {forms} from '../typed-grammar/language/spec.mjs'
import {audit} from './forest.mjs'
const read=s=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/'+s+'.json'))
const forest=read('references/forest')
const neutral=[
 {form:'constant',inputs:{},params:{value:.5}},
 {form:'applyPalette',inputs:{field:'0.field'},params:{colors:['#000000','#444444','#888888','#cccccc','#ffffff']}},
 {form:'art',inputs:{color:'1.color'},params:{seed:0}}]
function lift(id,j,i){
 const graph=forest[id],nodes=[...neutral],seen=new Set(),edges=[]
 function add(k,stage=false){
  if(!Number.isInteger(k)||k<0||seen.has(k))throw Error('Reused or external input')
  seen.add(k)
  const {form,inputs,params}=graph[k]
  if(!stage&&(!forms[form]||['art','constant','artworkChannel'].includes(form)||forms[form].kind==='material'||form.includes('post/')))throw Error('Other artwork')
  const ports={}
  for(const [name,link] of Object.entries(inputs)){
   if(stage&&name==='base'){
    ports.base=k===j?'2.art':(nodes.findIndex(x=>x.form===graph[j].form)+'.art')
    edges.push((k===j?'art':graph[j].form)+'>base>'+form)
    continue
   }
   const [ref,p]=link.split('.'),u=Number(ref)
   if(!(u<k))throw Error('Open input')
   ports[name]=add(u)+'.'+p
   edges.push(graph[u].form+'>'+name+'>'+form)
  }
  nodes.push({form,inputs:ports,params})
  return nodes.length-1
 }
 add(j,true);add(i,true)
 const body=nodes.slice(neutral.length)
 if(body.length>13)throw Error('Oversized attachment')
 audit(body)
 const g=compile(nodes)
 if(g.pipeline?.length!==2)throw Error('Incomplete attachment')
 const stages=g.pipeline
 if(stages[0].op==='relief')stages[0].normalBoundary='frame'
 return {id,j,i,stages,forms:body.map(n=>n.form),edges}
}
export function mine(first,second){
 const out=[]
 for(const [id,g] of forest.entries())for(const [i,node] of g.entries()){
  if(node.form!=='post/'+second)continue
  const j=Number(node.inputs.base.split('.')[0])
  if(g[j]?.form!=='post/'+first)continue
  try{out.push(lift(id,j,i))}catch{}
 }
 return out
}
export const pairs={carve:mine('relief','soften'),light:mine('bloom','glaze')}
export function compatible(g,chain){
 const m=g.lineage
 if(g.version!==2||m?.kind!=='keeper-forest'||m.finish||g.pipeline?.length||m.parents?.includes(chain.id))return false
 try{audit([...m.forms,...chain.forms].map(form=>({form,inputs:{}})))}catch{return false}
 return true
}
export function attach(g,chain){
 if(!compatible(g,chain))throw Error('Incompatible finish')
 const m=g.lineage
 g.pipeline=structuredClone(chain.stages)
 m.forms.push(...chain.forms)
 m.edges.push(...chain.edges)
 m.parents.push(chain.id)
 m.finish={id:chain.id,j:chain.j,i:chain.i}
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function studies(){
 const r=rng(182772),out=[],uses=new Map()
 const source=[]
 for(let i=0;i<64;i++)for(const page of ['best-1454-0','best-1454-1','best-1454-2','1454','1455'])source.push(page+'/'+String(i).padStart(2,'0'))
 for(const id of source){
  const g=read(id)
  if(!g.images?.length||g.images.length!==1)continue
  function choose(name){
   const choices=pairs[name].filter(t=>compatible(g,t))
   return choices.map(t=>[t,(uses.get(t.id)??0)+r()*.65+(t.forms.length===2?.44:0)]).sort((a,b)=>a[1]-b[1])[0]?.[0]
  }
  const carve=choose('carve'),light=choose('light')
  if(!carve||!light)continue
  for(const t of [carve,light])uses.set(t.id,1+(uses.get(t.id)??0))
  out.push({id,carve:attach(structuredClone(g),carve),light:attach(structuredClone(g),light)})
  if(out.length===64)break
 }
 if(out.length!==64)throw Error('Insufficient paired controls '+out.length)
 return out
}
