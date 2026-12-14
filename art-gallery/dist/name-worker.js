import {ArtworkPriority} from './artwork-priority.js?v=warp-distance-1';
import {generateVariant} from './title-pipeline.js?v=text-titles-1';
let model,tokenizer,api,currentJob=null;const cancelled=new Set();const priority=new ArtworkPriority();const waitForArtwork=check=>priority.wait(check);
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
   send({progress:'Loading Qwen locally (language weights on first use)…'});
   api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=false;
   tokenizer=await api.AutoTokenizer.from_pretrained(MODEL,{revision:REVISION});
   model=await api.AutoModelForCausalLM.from_pretrained(MODEL,{revision:REVISION,device:'webgpu',dtype:{embed_tokens:'q4',decoder_model_merged:'q4'},progress_callback:p=>{if(p.status==='progress'&&!cancelled.has(data.job))send({progress:`Loading Qwen: ${p.file?.split('/').at(-1)} · ${Math.round(p.progress??0)}%`});}});
  }
  check();
  const generate=async(prompt,{maxTokens})=>{
   await waitForArtwork(check);
   const text=tokenizer.apply_chat_template([{role:'user',content:prompt}],{tokenize:false,add_generation_prompt:true,enable_thinking:false});
   const inputs=tokenizer(text),offset=inputs.input_ids.dims.at(-1);
   const configured=model.configs.generation_config?.eos_token_id??tokenizer.eos_token_id,eos=new Set(Array.isArray(configured)?configured:[configured]);
   let answer='',reason='',output;
   class FirstLine extends api.StoppingCriteria{_call(ids){check();return ids.map(seq=>{const tokens=seq.slice(offset),raw=tokenizer.decode(tokens,{skip_special_tokens:true}),trimmed=raw.trimStart(),newline=trimmed.indexOf('\n');
    if(newline>=0||eos.has(Number(tokens.at(-1)))||tokens.length>=maxTokens){answer=newline>=0?trimmed.slice(0,newline):trimmed;reason=newline>=0?'newline':eos.has(Number(tokens.at(-1)))?'eos':'cap';return true;}return false;});}}
   try{await waitForArtwork(check);output=await model.generate({...inputs,max_new_tokens:maxTokens,do_sample:true,temperature:.8,top_p:.9,top_k:40,repetition_penalty:1.08,stopping_criteria:new FirstLine()});check();return reason==='cap'?'':answer;}
   finally{output?.dispose?.();for(const value of Object.values(inputs))value?.dispose?.();}
  };
  send({result:await generateVariant(data,generate,message=>send({progress:message}),check)});
 }catch(error){send(error.name==='AbortError'?{cancelled:true}:{error:error.message||String(error)});}
 finally{cancelled.delete(data.job);if(currentJob===data.job)currentJob=null;}
};
