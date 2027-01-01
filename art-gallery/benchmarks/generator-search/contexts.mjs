// Keep a keeper's downstream operators together. Cut one upstream scalar
// expression and ask how the same chain responds to a different scale.
import fs from 'node:fs'
import {forms} from '../typed-grammar/language/spec.mjs'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const read=key=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+key+'.json'))
const bank=read('forest')
const signals=read('signals').filter(s=>s.sd>.055)
const broad=signals.filter(s=>s.broad>.67),fine=signals.filter(s=>s.broad<.23)
const allowed=new Set(['simulation','generator','pattern','operation','spatial','warp','map','reader'])
const families=new Map()
function catalog(id,paint){
 const g=bank[id]
 // A path must pass through a spatial operation and at least one other
 // operator before reaching pigment. Keep every auxiliary input intact.
 function walk(ref,chain){
  if(ref.startsWith('@')||chain.length>8)return
  const [i,port]=ref.split('.'),n=g[i],spec=forms[n.form]
  if(!allowed.has(spec.kind))return
  const focus=chain.find(k=>['simulation','spatial','warp','pattern','map'].includes(forms[g[k].form].kind))
  if(chain.length>=2&&focus!==undefined&&spec.outputs[port]==='scalar'){
   const group=g[focus].form
   const list=families.get(group)??[]
   list.push({id,paint,ref,chain,group})
   families.set(group,list)
  }
  for(const x of Object.values(n.inputs))walk(x,[+i,...chain])
 }
 walk(g[paint].inputs.field,[])
}
for(const [id,g] of bank.entries())for(const [i,n] of g.entries()){
 if(forms[n.form].kind==='material'&&n.inputs.field&&(n.params.alpha??1)>=.6&&!n.inputs.mask)catalog(id,i)
}
function bind(c,s,palette,seed,scale){
 const g=bank[c.id],nodes=structuredClone(s.nodes)
 let cuts=0
 const walk=ref=>{
  if(ref===c.ref){cuts++;return s.port}
  if(ref.startsWith('@'))throw Error('external')
  const [i,out]=ref.split('.'),n=g[i]
  if(!allowed.has(forms[n.form].kind)||n.form==='constant')throw Error('embedded artwork')
  const inputs=Object.fromEntries(Object.entries(n.inputs).map(([k,x])=>[k,walk(x)]))
  nodes.push({...n,inputs})
  return (nodes.length-1)+'.'+out
 }
 const material=g[c.paint],field=walk(material.inputs.field)
 if(cuts!==1||nodes.length>18)throw Error('unsuitable socket')
 const {palette:legacy,...params}=material.params
 nodes.push({form:material.form,params:{...params,colors:palette.colors},inputs:{field}})
 nodes.push({form:'art',params:{seed},inputs:{color:(nodes.length-1)+'.color'}})
 audit(nodes)
 const program=compile(structuredClone(nodes))
 assertDistinctBlends(program)
 program.colorPalette=structuredClone(palette)
 program.lineage={kind:'keeper-forest',experiment:'contexts',seed,scale,group:c.group,
  slot:{paint:c.paint,cut:c.ref,chain:c.chain.map(k=>g[k].form)},parents:[c.id,s.id],
  signals:[{id:c.id,j:c.paint},{id:s.id,j:s.j,broad:s.broad,sd:s.sd}],
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 return program
}
export function contextPairs(){
 const r=rng(835024),pick=a=>a[Math.floor(r()*a.length)],used=new Set(),counts=new Map(),result=[]
 const options=[...families.keys()]
 for(let i=0;i<64;i++){
  const seed=83084000+i,palette=samplePalette((seed^0x53a9c271)>>>0).palette
  if(i%16===0)used.clear()
  let last
  for(let attempt=0;attempt<2500;attempt++){
   const group=pick(options),c=pick(families.get(group))
   if(used.has(c.id)||(counts.get(group)??0)>=4&&attempt<1400)continue
   const a=pick(broad),b=pick(fine)
   if(used.has(a.id)||used.has(b.id)||new Set([c.id,a.id,b.id]).size<3)continue
   // Avoid confounding scale with a large change in overall brightness.
   if(Math.abs(a.mean-b.mean)>.18||Math.max(a.sd,b.sd)>2.8*Math.min(a.sd,b.sd))continue
   if(a.nodes.at(-1).form===bank[c.id][parseInt(c.ref)].form||b.nodes.at(-1).form===bank[c.id][parseInt(c.ref)].form)continue
   try{
    const pair=[bind(c,a,palette,seed,'broad'),bind(c,b,palette,seed,'fine')]
    result.push(pair)
    for(const id of [c.id,a.id,b.id])used.add(id)
    counts.set(group,1+(counts.get(group)??0))
    break
   }catch(e){last=e}
  }
  if(result.length!==i+1)throw last??Error('No disjoint keeper chains for pair '+i)
 }
 return result
}
