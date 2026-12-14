import {unit,rankEmbedding} from './features.js';
self.onmessage=async({data:{device,fixtures}})=>{try{
 const start=performance.now(),hardware={userAgent:navigator.userAgent,cores:navigator.hardwareConcurrency};
 if(device==='webgpu'){const a=await navigator.gpu?.requestAdapter();if(!a)throw Error('WebGPU adapter unavailable');hardware.adapter={vendor:a.info.vendor,architecture:a.info.architecture,description:a.info.description,shaderF16:a.features.has('shader-f16')};}
 const api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=false;
 const modelId='onnx-community/siglip2-base-patch16-224-ONNX',revision='dedd1e35000301332db9d8d769b3c0f9d5af72ad',dtype=device==='webgpu'?'fp16':'q8';
 const processor=await api.AutoProcessor.from_pretrained(modelId,{revision}),downloads={};
 self.postMessage({message:'Loading '+device+' vision encoder ('+dtype+')…'});
 const model=await api.SiglipVisionModel.from_pretrained(modelId,{revision,device,dtype,progress_callback:p=>{if(p.total&&p.file)downloads[p.file]=p.total;if(p.status==='progress')self.postMessage({message:'Loading '+p.file+' '+Math.round(p.progress)+'%'});}});
 const loadMs=performance.now()-start,rows=[],trials=[];
 async function encode(image){const t=performance.now(),inputs=await processor(image),p=performance.now(),out=await model(inputs),vec=unit(out.pooler_output.data);return {embedding:vec,preprocessMs:p-t,inferenceMs:performance.now()-p,totalMs:performance.now()-t};}
 for(let i=0;i<fixtures.length;i++){
  const row=fixtures[i],d=performance.now(),image=await api.RawImage.read(row.image),decodeMs=performance.now()-d,v=await encode(image);rows.push({...row,...v,decodeMs});
  self.postMessage({message:device+' encoded '+(i+1)+' / '+fixtures.length+' ('+v.totalMs.toFixed(0)+' ms)'});
 }
 const bank=rows.filter(r=>r.split==='bank');
 // Warm sequential batch-one latency: three passes, order alternates; no embedding cache.
 for(let pass=0;pass<3;pass++)for(const row of fixtures.filter(x=>x.split==='test').sort((a,b)=>pass%2?b.seed-a.seed:a.seed-b.seed)){
  const image=await api.RawImage.read(row.image),v=await encode(image),t=performance.now();rankEmbedding(v.embedding,bank);trials.push({seed:row.seed,pass,preprocessMs:v.preprocessMs,inferenceMs:v.inferenceMs,searchMs:performance.now()-t,totalMs:v.totalMs+performance.now()-t});
  self.postMessage({message:device+' warm trial '+trials.length+' / 144'});
 }
 await model.dispose();self.postMessage({result:{modelId,revision,dtype,device,hardware,downloads,loadMs,rows,trials,note:'Batch size 1. First pass includes 96 bank images for offline corpus construction; production needs only query image. Warm trials include preprocessing, inference/readback/normalization and 96-vector search; exclude PNG loading/decoding.'}});
}catch(e){self.postMessage({error:String(e.stack??e)});}};
