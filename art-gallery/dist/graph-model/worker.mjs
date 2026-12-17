import {loadGPU} from './gpu.mjs'
import {compile} from './grammar.mjs'
import {tokenizer} from './assets/tokenizer.mjs'
import {quantCodec} from './assets/quantized.mjs'
import {eliminateDeadCode} from './assets/eliminate.mjs'
import {validateProgram} from '../hybrid-genome.js'

function random(seed){
  return ()=>{
    let t=seed=(seed+0x6d2b79f5)|0
    t=Math.imul(t^t>>>15,t|1)
    t^=t+Math.imul(t^t>>>7,t|61)
    return ((t^t>>>14)>>>0)/4294967296
  }
}
function sample(scores,allowed,rng){
  let peak=-Infinity
  for(const i of allowed)peak=Math.max(peak,scores[i])
  if(!Number.isFinite(peak))throw Error('Invalid logits or empty grammar mask')
  let sum=0
  for(const i of allowed)sum+=Math.exp(scores[i]-peak)
  let u=rng()*sum
  for(const i of allowed)if((u-=Math.exp(scores[i]-peak))<0)return i
  return allowed.at(-1)
}

function checkExpansion(code){
  const nodes=[]
  for(const line of code.split('\n').slice(0,-1)){
    let cost=1,depth=1
    for(const [,r] of line.matchAll(/@(\d+)/g)){
      cost+=nodes[r].cost
      depth=Math.max(depth,1+nodes[r].depth)
    }
    nodes.push({cost,depth})
  }
  const root=nodes.at(-1)
  if(root.cost>8192||root.depth>64)throw Error('Expansion limit')
}

async function init(){
  const [meta,bytes]=await Promise.all([fetch('assets/model.json').then(r=>r.json()),fetch('assets/model.bin').then(r=>r.arrayBuffer())])
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==meta.sha256)throw Error('Checkpoint hash mismatch')
  const gpu=await loadGPU(meta,bytes)
  const grammar=compile(meta),tok=tokenizer(meta.vocab),codec=quantCodec(meta.schema,meta.rules)
  await gpu.step(0,1)
  postMessage({adapter:gpu.adapter,step:meta.step,hash:meta.sha256,bytes:bytes.byteLength})
  onmessage=async({data:seed})=>{
    const start=performance.now(),ids=[1],g=grammar(),rng=random(seed)
    const row={seed}
    try{
      while(ids.length<meta.config.context){
        const pos=ids.length-1
        const allowed=g.next(ids[pos]).value
        const scores=await gpu.step(pos,ids[pos])
        const t=sample(scores,allowed,rng)
        ids.push(t)
        if(t===2)break
      }
      row.tokens=ids.length-1
      row.sampleMs=performance.now()-start
      if(ids.at(-1)!==2)throw Error('Context limit')
      const slots=random(seed^0x967ab231)
      const live=eliminateDeadCode(tok.decode(ids),Array.from({length:128},()=>Math.floor(slots()*2**30)))
      checkExpansion(live.code)
      const graph=codec.decode(live)
      validateProgram(graph)
      postMessage({...row,nodes:live.nodes,graph})
    }catch(e){postMessage({...row,error:String(e)})}
  }
}
init().catch(e=>postMessage({error:String(e)}))
