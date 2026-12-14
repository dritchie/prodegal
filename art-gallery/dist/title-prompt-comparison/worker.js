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
 for(const row of d.rows){
 const examples=row.titles.map(t=>'- '+t).join('\n');const singlePrompt=d.singleTemplate.replace('{examples}',examples);const themePrompt=d.themeTemplate.replace('{examples}',examples);
 const response={number:row.number,order:row.number%2===0?['single','two']:['two','single']};
 for(const approach of response.order){
 self.postMessage({status:`Image ${row.number} · ${approach==='single'?'direct thematic prompt':'theme extraction + titles'}…`});
 if(approach==='single')response.single={prompt:singlePrompt,...await generate(singlePrompt,d.generation)};
 else{response.theme={prompt:themePrompt,...await generate(themePrompt,d.themeGeneration)};const prompt=d.twoTemplate.replace('{theme}',response.theme.raw.trim()).replace('{examples}',examples);response.two={prompt,...await generate(prompt,d.generation)};}
 }
 self.postMessage({row:response});
 }
 await model.dispose();self.postMessage({done:true});
}catch(e){self.postMessage({error:e.message,stack:e.stack});}};
