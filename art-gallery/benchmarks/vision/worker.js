const revisions={'2B':'ed446636739bf426e73c5a00714fd8e010d36c21','4B':'bb072268d0912bdc5cf4f41c8c6f53a03fd68624'};
let model,processor,api;
self.onmessage=async({data})=>{
 const send=value=>self.postMessage({...value,job:data.job});
 try{
  if(data.action==='load'){
   if(!navigator.gpu)throw new Error('WebGPU is unavailable in this browser.');
   const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw new Error('No WebGPU adapter available.');
   send({hardware:{vendor:adapter.info?.vendor,architecture:adapter.info?.architecture,description:adapter.info?.description,maxBufferSize:adapter.limits.maxBufferSize,maxStorageBufferBindingSize:adapter.limits.maxStorageBufferBindingSize,shaderF16:adapter.features.has('shader-f16')}});
   api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');
   api.env.allowLocalModels=false;
   const modelId=`onnx-community/Qwen3.5-${data.size}-ONNX-OPT`,options={revision:revisions[data.size]};
   const start=performance.now();processor=await api.AutoProcessor.from_pretrained(modelId,options);
   model=await api.Qwen3_5ForConditionalGeneration.from_pretrained(modelId,{...options,device:'webgpu',dtype:{embed_tokens:'q4',vision_encoder:'fp16',decoder_model_merged:'q4'},progress_callback:p=>{if(p.status==='progress')send({progress:{file:p.file,loaded:p.loaded,total:p.total,percent:p.progress}})}});
   send({loaded:true,loadMs:performance.now()-start,modelId,revision:revisions[data.size]});return;
  }
  const image=data.image?await api.RawImage.read(data.image):null,messages=[{role:'user',content:[...(image?[{type:'image'}]:[]),{type:'text',text:data.prompt}]}];
  const start=performance.now(),text=processor.apply_chat_template(messages,{add_generation_prompt:true,enable_thinking:false}),inputs=image?await processor(text,image):await processor(text);
  const output=await model.generate({...inputs,max_new_tokens:data.maxTokens??192,do_sample:true,temperature:.8,top_p:.9,top_k:40,repetition_penalty:1.08});
  const result=processor.batch_decode(output.slice(null,[inputs.input_ids.dims.at(-1),null]),{skip_special_tokens:true})[0];
  send({result,ms:performance.now()-start,inputTokens:inputs.input_ids.dims.at(-1),outputTokens:output.dims.at(-1)-inputs.input_ids.dims.at(-1)});
 }catch(error){send({error:String(error.stack||error.message||error)});}
};
