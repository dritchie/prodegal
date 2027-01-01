// A construction from the live Favorites library. One multiscale parent
// fuses fine marks with broad pigment. In the final shading step, does
// that parent work better supplying geometry or the colored surface?
import fs from 'node:fs'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {rng} from '../../dist/engine.js'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const safe=read('signals').filter(x=>x.sd>.05&&x.nodes.every(n=>!['constant','artworkChannel','flame','reaction','traceFlow'].includes(n.form)))
const fine=safe.filter(t=>t.broad<.31)
const broad=safe.filter(t=>t.broad>.59)
const mid=safe.filter(t=>t.broad>.25&&t.broad<.88)
const bank=read('forest')
const pool={}
for(const [id,g] of bank.entries())for(const [j,{form,params}] of g.entries())
 if(['applyPalette','glaze','iridescent','relief','hybrid/multiscale','hybrid/shade'].includes(form))
  (pool[form]??=[]).push({params,id,j})
// The historical search treats all hybrid methods as one operation.
// Recognize only this exact serial pair. Leave older generators intact.
export function auditNested(nodes){
 const joins=nodes.filter(n=>n.form.startsWith('hybrid/'))
 if(joins.length!==2||joins[0].form!=='hybrid/multiscale'||joins[1].form!=='hybrid/shade'||
    joins[1].inputs.a!==nodes.indexOf(joins[0])+'.art'||joins[1]!==nodes.at(-1)||
    joins.some(n=>Object.values(n.inputs).some(s=>s.startsWith('@'))))throw Error('Expected a serial multiscale to shade path')
 audit(nodes.filter(n=>n!==joins[0]))
}
export function nested(seed,used,pigment){
 const r=rng(seed),pick=xs=>xs[Math.floor(r()*xs.length)],free=xs=>xs.filter(s=>!used.has(s.id))
 const choices=[fine,broad,mid].map(free),palette=tideColors(seed)
 const coats=[r()<.55?'glaze':'iridescent','applyPalette','relief']
 const channel=r()<.5?'height':'luminance'
 let last
 for(let step=0;step<500;step++){
  const sources=choices.map(pick)
  const ids=new Set(sources.map(s=>s.id))
  if(ids.size<3)continue
  const params=form=>{
   const t=pick(pool[form].filter(n=>!ids.has(n.id)&&!used.has(n.id)))
   if(!t)throw Error('Exhausted '+form)
   ids.add(t.id)
   return {...t.params}
  }
  const nodes=[]
  function add(form,inputs,params={},out='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+out
  }
  try{
   const [detail,ground,third]=sources.map((source,i)=>{
    const off=nodes.length,ref=x=>x.replace(/^\d+/,k=>Number(k)+off)
    for(const n of source.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,v])=>[k,ref(v)])),n.params)
    const recipe=params(coats[i])
    if(i===2)Object.assign(recipe,{slopeStrength:1.2+r()*3,ambient:.43+.18*r(),diffuse:.69,specular:.08+.13*r()})
    const color=add(coats[i],{field:ref(source.port)},{...recipe,colors:palette.colors},'color')
    return add('art',{color},{seed:seed+i},'art')
   })
   // Required port, shared identically. Both operators ignore masks.
   const mask=add('constant',{},{value:1})
   function join(method,a,b,reverse){
    const t=params('hybrid/'+method)
    for(const key of Object.keys(t))if(key.includes('.')&&!key.startsWith(method+'.'))delete t[key]
    if(method==='shade')Object.assign(t,{materialChannel:channel,'shade.ambient':.27+.15*r(),'shade.diffuse':.74+.22*r(),'shade.geometryWeight':.72+.22*r()})
    return add('hybrid/'+method,{a,b,mask},{...t,stack:[],reverse,seed:seed+(method==='shade'?4:3)},'art')
   }
   const inlay=join('multiscale',detail,ground,false)
   join('shade',inlay,third,pigment)
   auditNested(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'nested',seed,mode:pigment?'pigment':'geometry',channel,parents:[...ids],
    signals:sources.map(({id,j})=>({id,j})),material:coats.join('/'),colorDesign:'tides',forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of ids)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible trio')
}
export function nestedBatch(pigment){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return nested(486000000+8*i,used,pigment)
 })
}
