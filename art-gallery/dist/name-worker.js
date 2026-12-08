import {ArtworkPriority} from './artwork-priority.js?v=operation-controls-1';
import {generateTitle} from './title-pipeline.js?v=operation-controls-1';
let model,processor,api,currentJob=null;const cancelled=new Set();const priority=new ArtworkPriority();const waitForArtwork=check=>priority.wait(check);
const MODEL='onnx-community/Qwen3.5-4B-ONNX-OPT',REVISION='bb072268d0912bdc5cf4f41c8c6f53a03fd68624';
self.onmessage=async({data})=>{
 if(data.action==='pause'){priority.setPaused(data.paused);return;}
 if(data.action==='cancel'){if(currentJob===data.job)cancelled.add(data.job);priority.wake();return;}
 currentJob=data.job;
 const send=value=>self.postMessage({job:data.job,...value}),check=()=>{if(cancelled.has(data.job))throw new DOMException('Naming cancelled.','AbortError');};
 try{
  await waitForArtwork(check);
  if(!model){
   if(!navigator.gpu)throw new Error('WebGPU is unavailable. Use a browser with WebGPU support.');
   const adapter=await navigator.gpu.requestAdapter();if(!adapter?.features.has('shader-f16'))throw new Error('This GPU does not support the required WebGPU features.');
   send({progress:'Loading Qwen locally (about 3.8 GB on first use)…'});
   api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=false;
   processor=await api.AutoProcessor.from_pretrained(MODEL,{revision:REVISION});
   model=await api.Qwen3_5ForConditionalGeneration.from_pretrained(MODEL,{revision:REVISION,device:'webgpu',dtype:{embed_tokens:'q4',vision_encoder:'fp16',decoder_model_merged:'q4'},progress_callback:p=>{if(p.status==='progress'&&!cancelled.has(data.job))send({progress:`Loading Qwen: ${p.file?.split('/').at(-1)} · ${Math.round(p.progress??0)}%`});}});
  }
  check();
  const generate=async(prompt,{image,maxTokens})=>{
   await waitForArtwork(check);const picture=image?await(await api.RawImage.read(image)).resize(448,448):null;
   const messages=[{role:'user',content:[...(picture?[{type:'image'}]:[]),{type:'text',text:prompt}]}];
   const text=processor.apply_chat_template(messages,{add_generation_prompt:true,enable_thinking:false});
   const inputs=picture?await processor(text,picture):await processor(text);
   await waitForArtwork(check);const output=await model.generate({...inputs,max_new_tokens:maxTokens,do_sample:true,temperature:.8,top_p:.9,top_k:40,repetition_penalty:1.08});
   try{return processor.batch_decode(output.slice(null,[inputs.input_ids.dims.at(-1),null]),{skip_special_tokens:true})[0];}
   finally{output.dispose?.();for(const value of Object.values(inputs))value?.dispose?.();}
  };
  send({result:await generateTitle(data,generate,message=>send({progress:message}),check)});
 }catch(error){send(error.name==='AbortError'?{cancelled:true}:{error:error.message||String(error)});}
 finally{cancelled.delete(data.job);if(currentJob===data.job)currentJob=null;}
};
