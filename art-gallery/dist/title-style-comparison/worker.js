self.onmessage=async({data:d})=>{try{
 const api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=!!d.model.localId;if(d.model.localId){api.env.localModelPath='/title-text-comparison/';api.env.allowRemoteModels=false;}const modelId=d.model.localId||d.model.id;
 const start=performance.now();
 const tokenizer=await api.AutoTokenizer.from_pretrained(modelId,{revision:d.model.revision});
 const model=await api.AutoModelForCausalLM.from_pretrained(modelId,{revision:d.model.revision,device:'webgpu',dtype:'q4f16',progress_callback:p=>{if(p.status==='progress')self.postMessage({status:`${p.file}: ${Math.round(p.progress)}%`});}});
 const loadMs=performance.now()-start;
 async function generate(prompt,settings){
  const text=tokenizer.apply_chat_template([{role:'user',content:prompt}],{tokenize:false,add_generation_prompt:true,enable_thinking:false});
  const inputs=tokenizer(text);const begin=performance.now();const output=await model.generate({...inputs,...settings});
  const count=output.dims.at(-1)-inputs.input_ids.dims.at(-1);
  const raw=tokenizer.batch_decode(output.slice(null,[inputs.input_ids.dims.at(-1),null]),{skip_special_tokens:true})[0];
  const durationMs=performance.now()-begin;output.dispose?.();for(const v of Object.values(inputs))v?.dispose?.();
  return {raw:raw.replace(/<think>[\s\S]*?<\/think>/g,''),unexpectedThinking:raw.includes('<think>'),durationMs,tokens:count};
 }
 self.postMessage({status:'Warming up…'});const warmup=await generate('Reply with READY.',{max_new_tokens:8,do_sample:false});
 self.postMessage({metadata:{loadMs,warmupMs:warmup.durationMs,packaging:d.model.localId?'Identical weights repackaged as external data; served from localhost':'Published monolithic ONNX; loaded from Hugging Face'}});
 for(const job of d.jobs){self.postMessage({status:`Image ${job.number} · ${job.arm} · candidate ${job.trial+1}/6`});const result=await generate(job.prompt,d.generation);self.postMessage({result:{id:job.id,number:job.number,arm:job.arm,trial:job.trial,promptSha256:job.promptSha256,...result}});}
 await model.dispose();self.postMessage({done:true});
}catch(e){self.postMessage({error:e.message,stack:e.stack});}};
