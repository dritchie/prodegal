// Appended to the grammar instrumentation prefix in portable/numbers.mjs.
const {vocab,keys,stats}=JSON.parse(fs.readFileSync('reason-schema.json'))
const byKey=new Map(keys.map((k,i)=>[k,stats[i]]))
function physical(u,key){
 const [l,h,c,s]=byKey.get(key),t=x=>(x-c)/(s+Math.abs(x-c))
 const z=Math.max(-1+1e-12,Math.min(1-1e-12,t(l)+u*(t(h)-t(l))))
 return Math.min(h,Math.max(l,c+s*z/(1-Math.abs(z))))
}
function unpack(trace){
 const it=grammar()
 let r=it.next()
 for(const [t,u] of trace)r=it.next(t===2?physical(u,r.value[2]):vocab[t])
 assert(r.done)
 return r.value
}
function clean(nodes){
 const ids=new Set()
 function mark(i){
  if(ids.has(i))return
  ids.add(i)
  for(const ref of Object.values(nodes[i].inputs))if(!ref.startsWith('@'))mark(+ref.split('.')[0])
 }
 mark(nodes.length-1)
 const order=[...ids].sort((a,b)=>a-b)
 return order.map(i=>({...nodes[i],inputs:Object.fromEntries(Object.entries(nodes[i].inputs).map(([k,r])=>[k,r.replace(/^\d+/,s=>order.indexOf(+s))]))}))
}
function propose(nodes){
 const seen=new Set(),out=[]
 function test(n,label){
  try{
   const a=clean(n),key=JSON.stringify(a)
   if(a.length>=nodes.length||seen.has(key))return
   seen.add(key)
   const g=compile(a)
   out.push({a,g,label,d:nodes.length-a.length})
  }catch{} // Incompatible type, missing prerequisite or invalid binding.
 }
 const base=clean(nodes)
 if(base.length<nodes.length)test(base,'unreachable')
 for(let i=nodes.length-1;i>=0;i--){
  const node=nodes[i]
  for(const [port,ref] of Object.entries(node.inputs)){
   const name=node.form+'.'+port
   const copy=structuredClone(nodes)
   delete copy[i].inputs[port]
   test(copy,'omit '+name)
   if(ref.startsWith('@'))continue
   const bypass=structuredClone(nodes)
   if(i===nodes.length-1){
    if(ref.endsWith('.art'))test(nodes.slice(0,+ref.split('.')[0]+1),'keep '+name)
   }else{
    for(const next of bypass.slice(i+1))for(const [k,v] of Object.entries(next.inputs))if(v.startsWith(i+'.'))next.inputs[k]=ref
    test(bypass,'keep '+name)
   }
  }
 }
 return out
}
for await(const line of createInterface({input:process.stdin})){
 const r=JSON.parse(line),a=r.trace?unpack(r.trace):r.a
 if(r.pack)console.log(JSON.stringify(pack(a,false).map(x=>Array.isArray(x)?x.slice(0,2):x)))
 else console.log(JSON.stringify({a,g:compile(a),edits:propose(a)}))
}
