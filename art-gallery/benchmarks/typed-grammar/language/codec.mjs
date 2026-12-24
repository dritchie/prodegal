// Reference token grammar. Each yield is the exact set of choices at that
// syntactic position. The encoder supplies its choice via the same traversal.
import {forms,specification} from './spec.mjs'
import {infer,accepts} from '../../../dist/graph-editor/field-types.js'
const bytes=Array.from({length:256},(_,i)=>'byte/'+i)
const bits=new DataView(new ArrayBuffer(8)),sign=1n<<63n,mask=2n*sign-1n
function rank(x){
 bits.setFloat64(0,x)
 const u=bits.getBigUint64(0)
 return u&sign?u^mask:u^sign
}
function unrank(u){
 bits.setBigUint64(0,u&sign?u^sign:u^mask)
 return bits.getFloat64(0)
}
function* unsigned(lo,hi,x){
 let result=0n
 for(let shift=BigInt(Math.floor((hi.toString(2).length-1)/8)*8);shift>=0;shift-=8n){
  const min=Number(((lo>>shift)-result)>0n?(lo>>shift)-result:0n)
  const max=Math.min(255,Number((hi>>shift)-result))
  const token=yield [bytes.slice(min,max+1),x===undefined?undefined:bytes[Number((x>>shift)&255n)]]
  result=(result+BigInt(token.slice(5)))<<8n
 }
 return result>>8n
}
function* value(d,x){
 if(d.type==='list'){
  if(x!==undefined&&(!Array.isArray(x)||!x.length))throw Error('Expected nonempty list')
  const result=[]
  do{
   const item={},given=x?.[result.length]
   if(given&&Object.keys(given).some(k=>!Object.hasOwn(d.element,k)))throw Error('Unknown item key')
   for(const [k,field] of Object.entries(d.element))item[k]=yield* value(field,given?.[k])
   result.push(item)
  }while((yield [['more','stop'],result.length<x?.length?'more':'stop'])==='more')
  return result
 }
 if(d.type==='enum'){
  const list=d.values.map(v=>'enum/'+JSON.stringify(v))
  return JSON.parse((yield [list,'enum/'+JSON.stringify(x)]).slice(5))
 }
 if(d.type==='vector'||d.type==='colors'){
  const colors=d.type==='colors',out=[],size=colors?5:d.size
  if(x!==undefined&&(!Array.isArray(x)||x.length!==size))throw Error('Invalid tuple')
  for(let i=0;i<size;i++){
   const v=x?.[i]
   if(!colors)out.push(yield* value({type:'number',min:-Number.MAX_VALUE,max:Number.MAX_VALUE},v))
   else{
    if(x&&!/^#[0-9a-f]{6}$/i.test(v))throw Error('Invalid RGB stop')
    const u=yield* unsigned(0n,16777215n,v===undefined?undefined:BigInt('0x'+v.slice(1)))
    out.push('#'+u.toString(16).padStart(6,'0'))
   }
  }
  return out
 }
 if(x!==undefined&&(!Number.isFinite(x)||x<d.min||x>d.max||d.integer&&!Number.isInteger(x)))throw Error('Out of domain '+x)
 if(d.integer)return d.min+Number(yield* unsigned(0n,BigInt(d.max-d.min),x===undefined?undefined:BigInt(x-d.min)))
 return unrank(yield* unsigned(rank(d.min),rank(d.max),x===undefined?undefined:rank(x)))
}
export function options(nodes,expected){
 const refs=[]
 for(let i=0;i<nodes.length;i++)for(const [key,type] of Object.entries(nodes[i].fields))
  if(accepts(type,expected))refs.push(i+'.'+key)
 return refs
}
export function node(form,params,inputs,nodes){
 const f=forms[form],fields=Object.fromEntries(Object.entries(f.outputs).map(([k,kind])=>[k,{kind}]))
 if(!f.vector&&Object.values(f.outputs).includes('scalar')&&!['material','reader','pattern'].includes(f.kind)){
  const incoming=Object.entries(inputs).map(([port,ref])=>{
   const [id,output]=ref.split('.')
   return {source:+id,output,port}
  })
  const n={op:f.op,params:{...f.defaults,...params},sockets:Object.keys(inputs),types:f.inputs,outputs:Object.keys(fields),fields,incoming}
  infer(n,new Map(nodes.map((x,i)=>[i,x])))
  if(n.issue)throw Error(n.issue)
 }
 if(fields.coverage)Object.assign(fields.coverage,{lo:0,hi:1})
 return {form,params,inputs,fields}
}
export function* grammar(source){
 const nodes=[]
 while(true){
  const next=source?.[nodes.length],cache={}
  const refs=t=>cache[t]??=options(nodes,t)
  const ops=Object.keys(forms).filter(k=>Object.entries(forms[k].inputs).every(([p,t])=>forms[k].optional.includes(p)||refs(t).length||t==='scalar'&&specification.constraints.binding[forms[k].kind]))
  const allowed=ops.map(k=>'op/'+k)
  if(nodes.at(-1)?.fields.art)allowed.push('end')
  const op=yield [allowed,next?'op/'+next.form:'end']
  if(op==='end')return nodes.map(({fields,...rest})=>rest)
  const form=op.slice(3),f=forms[form],inputs={},params={}
  const check=(obj,keys)=>{for(const k of Object.keys(obj??{}))if(!Object.hasOwn(keys,k))throw Error(form+' unknown key '+k)}
  check(next?.inputs,f.inputs);check(next?.params,f.params)
  for(const [port,t] of Object.entries(f.inputs)){
   const choices=refs(t).map(r=>'ref/'+r)
   if(t==='scalar')for(const parent of specification.constraints.binding[f.kind]??[])
    for(const channel of specification.channels)choices.push('ref/@'+parent+'.'+channel)
   if(f.optional.includes(port))choices.push('omit')
   const r=yield [choices,next?.inputs?.[port]!==undefined?'ref/'+next.inputs[port]:'omit']
   if(r!=='omit')inputs[port]=r.slice(4)
  }
  let keys=Object.keys(f.params).sort()
  while(keys.length){
   const wanted=keys.find(k=>Object.hasOwn(next?.params??{},k))
   const tok=yield [[...keys.map(k=>'key/'+k),'done'],wanted?'key/'+wanted:'done']
   if(tok==='done')break
   const k=tok.slice(4)
   params[k]=yield* value(f.params[k],next?.params?.[k])
   keys=keys.slice(keys.indexOf(k)+1)
  }
  nodes.push(node(form,params,inputs,nodes))
 }
}
function run(source,tokens){
 const it=grammar(source),out=[]
 let r=it.next()
 while(!r.done){
  const [allowed,wanted]=r.value,t=source?wanted:tokens[out.length]
  if(!allowed.includes(t))throw Error('Illegal token '+t+' at '+out.length+' (expected '+allowed.slice(0,4)+')')
  out.push(t);r=it.next(t)
 }
 if(!source&&out.length!==tokens.length)throw Error('Trailing tokens')
 return source?out:r.value
}
export const encode=nodes=>run(nodes)
export const decode=tokens=>run(null,tokens)
