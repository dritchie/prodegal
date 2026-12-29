// Instrument the frozen grammar in memory. Its on-disk digest is part of corpus provenance.
import fs from 'node:fs'
import {createInterface} from 'node:readline'
import {compile} from '../language/compile.mjs'
import {encode,decode} from '../language/codec.mjs'
import assert from 'node:assert/strict'
const path=new URL('../language/codec.mjs',import.meta.url)
const src=fs.readFileSync(path,'utf8')
 .replace(/from '([^']+)'/g,(_,p)=>"from '"+new URL(p,path).href+"'")
 .replace('value(d,x)','value(d,x,key)')
 .replace('value(field,given?.[k])',"value(field,given?.[k],key+'.'+k)")
 .replace('max:Number.MAX_VALUE},v)',"max:Number.MAX_VALUE},v,key+'.'+i)")
 .replace('value(f.params[k],next?.params?.[k])',"value(f.params[k],next?.params?.[k],form+':'+k)")
 .replace('return unrank(yield* unsigned(rank(d.min),rank(d.max),x===undefined?undefined:rank(x)))', "return yield [null,x,key,d.min,d.max]")
const {grammar}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
function pack(graph,verify){
 const orig=encode(graph),seq=[],it=grammar(graph)
 let a=it.next(),i=0
 while(!a.done){
  const [choices,x,k,lo,hi]=a.value
  if(choices){assert.equal(orig[i++],x);seq.push(x)}
  else{
   const n=8
   assert(orig.slice(i,i+n).every(t=>t.startsWith('byte/')))
   seq.push([k,x,lo,hi,orig.slice(i,i+n).map(s=>+s.slice(5))]);i+=n
  }
  a=it.next(x)
 }
 assert.equal(i,orig.length)
 if(verify)assert.deepEqual(a.value,graph)
 return seq
}
const traceIds=new Map(),traceChoices=[]
let pool,ids,keys,retainNodes=false
const emit=x=>console.log(JSON.stringify(x))
for await(const line of createInterface({input:process.stdin})){
 const r=JSON.parse(line)
 if(r.traceVocab){ids=new Map(r.traceVocab.map((v,i)=>[v,i]));emit(true);continue}
 if(r.traceChoices){emit(traceChoices);continue}
 if(r.traceGraph){
  const it=grammar(r.traceGraph),row=[]
  for(let a=it.next();!a.done;){
   const [choices,x,k]=a.value
   if(!choices)row.push([2,[k,x],-1])
   else{
    const legal=choices.map(c=>ids.get(c)).filter(i=>i!==undefined)
    const key=legal.join(',')
    if(!traceIds.has(key))traceIds.set(key,traceChoices.push(legal)-1)
    row.push([ids.get(x),0,traceIds.get(key)])
   }
   a=it.next(x)
  }
  assert.deepEqual(row.length>0,true)
  emit(row);continue
 }
 if(r.graph){emit(pack(r.graph,r.verify));continue}
 if(r.pruningSchema){
  const {forms}=await import('../language/spec.mjs')
  emit(Object.fromEntries(Object.entries(forms).map(([k,v])=>[k,v.optional])))
  continue
 }
 if(r.pruningEdit){
  try{emit(compile(r.pruningEdit))}catch{emit(null)}
  continue
 }
 if(r.init){
  retainNodes=r.retainNodes===true
  ids=new Map(r.vocab.map((v,i)=>[v,i]));keys=new Map(r.keys.map((v,i)=>[v,i]))
  pool=Array.from({length:r.init},()=>r.byte?null:grammar())
  if(r.byte){
   const {grammar:original}=await import('../language/codec.mjs')
   pool=pool.map(()=>original())
  }
  r.actions=pool.map(()=>null)
 }
 if(r.actions){
  emit(r.actions.map((x,i)=>{
   const it=pool[i]
   if(!it)return null
   try{
    const {done,value}=it.next(x)
    if(done){pool[i]=null;return {g:compile(value),...(retainNodes?{typed:value}:{}),ops:value.map(n=>n.form)}}
    if(!value[0]){const k=keys.get(value[2]);if(k===undefined)throw Error('unseen field '+value[2]);return {k}}
    const a=value[0].map(s=>ids.get(s)).filter(t=>t!==undefined)
    if(!a.length)throw Error('unseen token')
    return a
   }catch(e){pool[i]=null;return {error:e.message.slice(0,120)}}
  }));continue
 }
 try{emit({g:compile(decode(r.tokens))})}catch(e){emit({error:String(e).slice(0,110)})}
}
