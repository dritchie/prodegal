// Graph-only construction. No render, pixel predicate or learned metric here.
import {draw} from './distribution.mjs'
import {compile} from './compile.mjs'
import {forms,specification} from './spec.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {writeFileSync,renameSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createInterface} from 'node:readline'
import {join} from 'node:path'

const dir=process.argv[2]
const hash=b=>createHash('sha256').update(b).digest('hex')
const spec=JSON.stringify(specification)
if(process.argv[3]==='spec'){
 writeFileSync(join(dir,'spec.json'),spec)
 process.exit()
}
const bump=(table,k)=>table[k]=(table[k]??0)+1
function shard({part,size,first,targets}){
 const stem=join(dir,'part-'+String(part).padStart(4,'0'))
 const body=[],counts={},errors={},sizes={},rates={}
 let attempts=0
 for(let row=0;row<size;row++){
  const id=first+row,target=targets?.[row]??null
  if(targets)assert(Object.hasOwn(forms,target))
  let record
  // Disjoint ranges for retries. Pilot seeds use the first ~1M indices.
  for(let retry=0;retry<256;retry++){
   attempts++
   const seed=Math.imul(10000000+256*id+retry,2654435761)>>>0
   try{
    const {graph,stats}=draw(seed,target)
    const g=compile(graph)
    const used=new Set(),depth=[]
    for(const [i,n] of graph.entries()){
     const deps=Object.values(n.inputs).filter(ref=>!ref.startsWith('@')).map(ref=>parseInt(ref,10))
     for(const j of deps){assert(j>=0&&j<i);used.add(j)}
     depth.push(deps.length?1+Math.max(...deps.map(j=>depth[j])):0)
    }
    assert(used.size===graph.length-1&&depth.at(-1)<=8&&graph.length<=96)
    assert(!target||graph.some(n=>n.form===target))
    record=JSON.stringify({id,seed,target,graph,g})
    for(const n of graph)bump(counts,n.form)
    bump(sizes,graph.length)
    bump(rates,stats.rate)
    break
   }catch(e){
    if(!/^(Invalid composition:|dependent bounds |budget$|Program exceeds render budget|Invalid image graph:)/.test(e.message)){
     throw new Error('Unexpected failure at '+JSON.stringify({id,seed,target}),{cause:e})
    }
    bump(errors,e.message)
   }
  }
  assert(record,'Retry limit for '+id)
  body.push(record)
 }
 const compressed=gzipSync(body.join('\n')+'\n',{level:3})
 const result={part,first,size,attempts,counts,errors,sizes,rates,bytes:compressed.length,sha256:hash(compressed),spec:hash(spec)}
 for(const [suffix,data] of [['.jsonl.gz',compressed],['.json',JSON.stringify(result)]]){
  writeFileSync(stem+suffix+'.tmp',data)
  renameSync(stem+suffix+'.tmp',stem+suffix)
 }
 return result
}
for await(const line of createInterface({input:process.stdin}))console.log(JSON.stringify(shard(JSON.parse(line))))
