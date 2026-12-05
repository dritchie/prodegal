import fs from 'node:fs';
const {pipeline,env}=await import(process.env.TRANSFORMERS_MODULE||'@huggingface/transformers');env.cacheDir='/tmp/prodegal-model-cache';
const cases=JSON.parse(fs.readFileSync(new URL('./names-results.json',import.meta.url))).cases;
const result=[];
for(const size of ['135M','360M']){
 const gen=await pipeline('text-generation',`onnx-community/SmolLM2-${size}-Instruct-ONNX`,{dtype:'q8',device:'cpu',session_options:{intraOpNumThreads:2}});
 const scores=[];
 for(const [description,candidates,expected] of cases){const start=Date.now();const values=[];for(const title of candidates){
  const prefix=`An abstract artwork shows ${description.toLowerCase()}. Its poetic title is "`;
  const n=gen.tokenizer(prefix,{add_special_tokens:false}).input_ids.dims[1];
  const inputs=gen.tokenizer(prefix+title+'".',{add_special_tokens:false});
  const out=await gen.model(inputs);const [batch,seq,vocab]=out.logits.dims;let sum=0,count=0;
  for(let i=n-1;i<seq-1;i++){let max=-Infinity;const offset=i*vocab;for(let j=0;j<vocab;j++)max=Math.max(max,out.logits.data[offset+j]);let denom=0;for(let j=0;j<vocab;j++)denom+=Math.exp(out.logits.data[offset+j]-max);sum+=max+Math.log(denom)-out.logits.data[offset+Number(inputs.input_ids.data[i+1])];count++;}
  values.push(sum/count);
 }
 scores.push({description,candidates,expected,values,ms:Date.now()-start});console.log(size,JSON.stringify(scores.at(-1)));}
 result.push({size,scores});await gen.dispose();
}
fs.writeFileSync(new URL('./likelihood-results.json',import.meta.url),JSON.stringify(result,null,2));
