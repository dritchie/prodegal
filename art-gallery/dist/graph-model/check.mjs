import {loadGPU} from './gpu.mjs'
export async function check(portable=false){
 const get=async(name)=>{const r=await fetch('assets/'+name);return name.endsWith('json')?r.json():r.arrayBuffer()}
 const [meta,bytes,{seq,positions},ref]=await Promise.all(['model.json','model.bin','tests.json','reference.bin'].map(get))
 const gpu=await loadGPU(meta,bytes,portable)
 const target=new Float32Array(ref)
 const result=[{max:0,sq:0,matches:0},{max:0,sq:0,matches:0}]
 const start=performance.now()
 for(let i=0;i<seq.length;i++){
   const a=await gpu.step(i,seq[i])
   const j=positions.indexOf(i)
   if(j<0)continue
   result.forEach((r,k)=>{
     const off=(positions.length*k+j)*2048,b=target.subarray(off,off+2048)
     if(a.indexOf(Math.max(...a))===b.indexOf(Math.max(...b)))r.matches++
     a.forEach((v,n)=>{const d=v-b[n];r.max=Math.max(r.max,Math.abs(d));r.sq+=d*d})
   })
 }
 if(!(result[1].max<0.01))throw Error('WebGPU logits disagree with rounded PyTorch model')
 return {adapter:gpu.adapter,positions,result:result.map(r=>({...r,rms:Math.sqrt(r.sq/positions.length/2048)})),ms:performance.now()-start}
}
