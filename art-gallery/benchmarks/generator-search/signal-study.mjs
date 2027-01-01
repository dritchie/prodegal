// Paired interventions. No rendered artwork is used to decide routing.
import fs from 'node:fs'
import {compile} from '../typed-grammar/language/compile.mjs'
import {forms} from '../typed-grammar/language/spec.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest'),signals=read('signals').filter(x=>x.sd>.03)
const broad=signals.filter(x=>x.broad>.6),fine=signals.filter(x=>x.broad<.22)
const recipes={}
for(const [id,g] of bank.entries())for(const {form,params} of g){
 if(form.startsWith('post/transform/')||form.startsWith('hybrid/')||forms[form].kind==='material')
  (recipes[form]??=[]).push({id,params})
}
const modes=['dihedral','wallpaper','logPolar','hyperbolic']
const shuffle=(a,r)=>{
 for(let j=a.length-1;j>0;j--){
  const k=Math.floor(r()*(j+1));[a[j],a[k]]=[a[k],a[j]]
 }
 return a
}
function makeGraphs(spec,seed,first,second,random){
 const choose=a=>a[Math.floor(a.length*random())]
 const parents=new Set([first.id])
 if(second)parents.add(second.id)
 const params=form=>{
  const n=choose(recipes[form]);parents.add(n.id)
  return {...n.params}
 }
 const palette=samplePalette((seed^0x53a9c271)>>>0).palette
 const mat=choose(['applyPalette','glaze','iridescent'])
 const coats=spec.hybrid?['relief',mat]:['relief']
 if(spec.hybrid&&spec.swap)coats.reverse()
 const paints=coats.map((k,i)=>({...params(k),colors:i?palette.inkColors:palette.colors}))
 const finish=spec.hybrid?'hybrid/'+spec.mode:'post/transform/'+spec.mode
 const setup=params(finish)
 if(spec.hybrid){
  setup.reverse=false;setup.seed=seed;setup.stack=[]
  for(const k of Object.keys(setup))if(k.includes('.')&&!k.startsWith(spec.mode+'.'))delete setup[k]
  if(spec.mode==='shade')setup.materialChannel='height'
 }else if(spec.mode==='dihedral'){
  for(const k of Object.keys(setup))if(!['count','angle'].includes(k))delete setup[k]
 }
 const strength=.35+.55*random(),steps=12+Math.floor(28*random()),stepSize=.8+random()*1.6
 function variant(test){
  const nodes=[]
  const op=(form,inputs,params={},out='field')=>{
   nodes.push({form,inputs,params})
   return (nodes.length-1)+'.'+out
  }
  const graft=part=>{
   const offset=nodes.length
   const adjust=ref=>ref.replace(/^\d+/,i=>Number(i)+offset)
   for(const {form,params,inputs} of part.nodes)
    op(form,Object.fromEntries(Object.entries(inputs).map(([p,x])=>[p,adjust(x)])),params)
   return adjust(part.port)
  }
  const paint=(field,k)=>{
   const color=op(coats[k],{field},paints[k],'color')
   return op('art',{color},{seed:seed+k},'art')
  }
  let label
  if(spec.hybrid){
   // A supplies fine detail in multiscale, but geometry in shade.
   const a=paint(graft(first),0),b=paint(graft(second),1)
   const broadFirst=test===(spec.mode==='shade')
   // The grammar requires a mask port. Neither fusion operation reads it.
   const mask=op('constant',{},{value:1})
   op(finish,{a:broadFirst?a:b,b:broadFirst?b:a,mask},setup,'art')
   label=broadFirst?'broad first':'fine first'
  }else{
   let field=graft(first)
   if(!test)field=op('transform/'+spec.mode+'/scalar',{a:field},setup)
   if(spec.transport){
    const flow=op('curl',{field:graft(second)},{amount:strength},'velocity')
    field=op('advect',{a:field,flow},{steps,stepSize})
   }
   const base=paint(field,0)
   if(test)op(finish,{base},setup,'art')
   label=test?'after paint':'before paint'
  }
  audit(nodes)
  const g=compile(nodes)
  assertDistinctBlends(g)
  g.colorPalette=palette
  g.lineage={kind:'keeper-forest',experiment:'routing',seed,mode:spec.mode,transport:!!spec.transport,
   label,parents:[...parents],signals:[first,second].filter(Boolean).map(({id,j,broad,sd})=>({id,j,broad,sd})),
   forms:nodes.map(x=>x.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
  return g
 }
 return [variant(false),variant(true)]
}
export function pairs(key=513902){
 const r=rng(key),pick=a=>a[Math.floor(r()*a.length)]
 const jobs=[]
 for(const mode of [...modes,'shade','multiscale']){
  const hybrid=!modes.includes(mode)
  // Balance which condition is in the first sheet within each method.
  for(let i=0;i<(hybrid?16:8);i++)jobs.push({mode,hybrid,swap:i%4<2,transport:!hybrid&&i%4<2,flip:i%2===0})
 }
 const seen=new Set()
 return shuffle(jobs,r).map((job,i)=>{
  let last
  for(let j=0;j<2000;j++){
   const first=pick(job.hybrid?broad:signals),second=job.hybrid?pick(fine):job.transport?pick(broad):null
   if(seen.has(first.id)||second&&(seen.has(second.id)||second.id===first.id))continue
   try{
    const pair=makeGraphs(job,key*100+2*i,first,second,r)
    seen.add(first.id);if(second)seen.add(second.id)
    return job.flip?pair.reverse():pair
   }catch(e){last=e}
  }
  throw last??Error('No disjoint sources for '+job.mode)
 })
}
