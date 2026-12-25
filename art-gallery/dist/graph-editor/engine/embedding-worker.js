import {loadIndex} from './title-bank/index-data.js';
import {unit,rankEmbedding} from './title-retrieval/features.js';
let model,processor,api,bank,runtime;
let tail=Promise.resolve();
self.onmessage=({data})=>{tail=tail.then(()=>run(data)).catch(error=>self.postMessage({request:data.request,error:error.message||String(error)}));};
async function run(data){
 const send=value=>self.postMessage({request:data.request,...value});
 if(data.action==='init'){
  runtime=data.runtime;
  if(runtime==='webgpu'){
   const adapter=await navigator.gpu?.requestAdapter();
   if(!adapter?.features.has('shader-f16'))throw Error('WebGPU with half-precision support is unavailable. Choose CPU to continue.');
  }
  send({progress:{message:'Loading image encoder weights…'}});
  bank=await loadIndex(runtime==='cpu');
  api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=false;
  const files=new Map();const progress_callback=p=>{
   if(p.status==='progress'&&p.total){files.set(p.file,{loaded:p.loaded,total:p.total});const totals=[...files.values()];send({progress:{message:'Loading image encoder weights…',value:totals.reduce((n,f)=>n+f.loaded,0)/totals.reduce((n,f)=>n+f.total,0)}});}
  };
  processor=await api.AutoProcessor.from_pretrained(bank.modelId,{revision:bank.revision});
  model=await api.SiglipVisionModel.from_pretrained(bank.modelId,{revision:bank.revision,device:runtime==='cpu'?'wasm':'webgpu',dtype:runtime==='cpu'?'fp32':'fp16',progress_callback});
  send({progress:{message:'Preparing image encoder…'}});
  // Warm up before exposing the gallery, including shader compilation.
  await embed(new api.RawImage(new Uint8ClampedArray(224*224*3),224,224,3));
  send({result:{ready:true,runtime}});return;
 }
 if(!model)throw Error('Image encoder is not ready.');
 const embedding=await embed(await api.RawImage.read(data.image));
 send({result:{...rankEmbedding(embedding,bank.rows)[0],runtime,...(data.debug?{embedding}: {})}});
}
async function embed(image){let input,output;try{input=await processor(image);output=await model(input);const tensor=output.pooler_output;if(tensor.type==='float16'){const converted=tensor.to('float32');try{return unit(converted.data);}finally{converted.dispose?.();}}return unit(tensor.data);}finally{for(const value of Object.values(output??{}))value?.dispose?.();for(const value of Object.values(input??{}))value?.dispose?.();}}
