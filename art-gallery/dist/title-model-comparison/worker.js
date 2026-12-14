self.onmessage=async({data:d})=>{try{
 if(d.model.localId==='qwen35-2'){self.postMessage({status:'Waiting for language-weight download to finish…'});while(!(await fetch('/title-model-comparison/qwen35-2/ready.json',{cache:'no-store'})).ok)await new Promise(r=>setTimeout(r,1500));}
 const start=performance.now();const api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=!!d.model.localId;if(d.model.localId){api.env.localModelPath=d.model.localRoot;api.env.allowRemoteModels=false;}const modelId=d.model.localId||d.model.id;
 const tokenizer=await api.AutoTokenizer.from_pretrained(modelId,{revision:d.model.revision});const files=new Set();
 const model=await api.AutoModelForCausalLM.from_pretrained(modelId,{revision:d.model.revision,device:'webgpu',dtype:d.model.dtype,progress_callback:p=>{if(p.file)files.add(p.file);if(p.status==='progress')self.postMessage({status:`${p.file}: ${Math.round(p.progress)}%`});}});
 const loadMs=performance.now()-start;const sessions=Object.keys(model.sessions);if(sessions.some(s=>s.includes('vision')))throw Error('Unexpected vision session loaded');
 async function generate(prompt,settings){
 const begin=performance.now();const text=tokenizer.apply_chat_template([{role:'user',content:prompt}],{tokenize:false,add_generation_prompt:true,enable_thinking:false});const inputs=tokenizer(text);const generateStart=performance.now();
 const output=await model.generate({...inputs,...settings});const generationMs=performance.now()-generateStart;const tokens=output.dims.at(-1)-inputs.input_ids.dims.at(-1);const inputTokens=inputs.input_ids.dims.at(-1);
 const answer=tokenizer.batch_decode(output.slice(null,[inputTokens,null]),{skip_special_tokens:true})[0];const totalMs=performance.now()-begin;output.dispose?.();for(const v of Object.values(inputs))v?.dispose?.();
 if(answer.includes('<think>')||answer.includes('</think>'))throw Error('Unexpected thinking output; run stopped before saving response.');
 return {raw:answer,totalMs,generationMs,preprocessMs:generateStart-begin,tokens,inputTokens,tokensPerSecond:tokens/(generationMs/1000)};
 }
 self.postMessage({status:'Warming up language model…'});const warmup=await generate('Reply with READY.',{max_new_tokens:8,do_sample:false});self.postMessage({metadata:{loadMs,warmupMs:warmup.totalMs,sessions,loadedFiles:[...files],started:new Date().toISOString(),userAgent:navigator.userAgent}});
 for(const row of d.rows){self.postMessage({status:`Writing six titles for image ${row.number}…`});self.postMessage({row:{number:row.number,promptSha256:row.promptSha256,...await generate(row.prompt,d.generation)}});}
 await model.dispose();self.postMessage({done:true});
}catch(e){self.postMessage({error:e.message,stack:e.stack});}};
