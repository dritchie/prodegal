// Run with TRANSFORMERS_MODULE pointing to an installed @huggingface/transformers ESM entry.
import fs from 'node:fs';
import os from 'node:os';
const {pipeline,env}=await import(process.env.TRANSFORMERS_MODULE||'@huggingface/transformers');
env.cacheDir=process.env.MODEL_CACHE||'/tmp/prodegal-model-cache';
import {rankMessages} from './instruction-review.mjs';
const cases=[
 ['Blue currents and glowing ripples',['The Azure Undertow','Current of the Between','Quarterly Tax Return'],1],
 ['Coral growth in copper relief',['Embossed the of','Copper Garden','Database Migration'],2],
 ['Mirrored stars with soft golden light',['Meeting Agenda','Stars of a the','A Constellation Held in Amber'],3],
 ['Flowing ink and delicate streamlines',['The River Remembers','To of Ink','Shopping Receipt'],1],
 ['Mosslike reaction diffusion and cellular growth',['Meeting Minutes','A Garden Without Soil','The of Growing'],2],
 ['Silver filaments crossing dark stone',['Expense Report','Thread the from','Silver Threads Through Basalt'],3],
 ['Blue ripples',['Of the and','To a from','In by the'],0],
 ['Golden glowing stars',['Annual Payroll Report','Database Backup Schedule','Invoice Processing Guide'],0]
];
const results={runtime:'Transformers.js 3.8.1 / ONNX CPU q8',hardware:os.cpus()[0].model,cases,models:[]};
for(const size of ['360M','Qwen']){
 const model=size==='Qwen'?'onnx-community/Qwen2.5-0.5B-Instruct':`onnx-community/SmolLM2-${size}-Instruct-ONNX`;
 console.log('Loading',model);const start=Date.now();
 const gen=await pipeline('text-generation',model,{dtype:'q8',device:'cpu',session_options:{intraOpNumThreads:2}});
 const result={model,loadMs:Date.now()-start,rank:[],generate:[]};
 for(const [description,candidates,expected] of cases){const t=Date.now();const out=await gen(rankMessages(description,candidates),{max_new_tokens:8,do_sample:false,return_full_text:false});const text=out[0].generated_text.at(-1).content;result.rank.push({text,expected,ms:Date.now()-t});console.log(size,'rank',JSON.stringify(result.rank.at(-1)));}
 for(const [description] of cases.slice(0,3)){const t=Date.now();const out=await gen([{role:'system',content:'Write one coherent poetic title for an abstract artwork. Use 2 to 8 words. Reply with only the title.'},{role:'user',content:description}],{max_new_tokens:24,do_sample:false,return_full_text:false});result.generate.push({text:out[0].generated_text.at(-1).content,ms:Date.now()-t});console.log(size,'generate',JSON.stringify(result.generate.at(-1)));}
 results.models.push(result);fs.writeFileSync(new URL('./names-results.json',import.meta.url),JSON.stringify(results,null,2));await gen.dispose();
}
