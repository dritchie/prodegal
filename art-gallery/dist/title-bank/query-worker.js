import {loadIndex} from './index-data.js';
import {unit,rankEmbedding,features,rankFeatures} from '../title-retrieval/features.js';
let bank,api,processor,model;
self.onmessage=async({data})=>{try{
 if(!bank)bank=await loadIndex(false,true);
 let ranking,queryMs;
 if(data.method==='features'){
  const bitmap=await createImageBitmap(await(await fetch(data.image)).blob()),c=new OffscreenCanvas(64,64),ctx=c.getContext('2d',{willReadFrequently:true}),t=performance.now();ctx.drawImage(bitmap,0,0,64,64);bitmap.close();ranking=rankFeatures(features(ctx.getImageData(0,0,64,64).data,64,64),bank.rows);queryMs=performance.now()-t;
 }else{
  if(!model){self.postMessage({message:'Loading the image encoder (first use may download weights)…'});api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=false;processor=await api.AutoProcessor.from_pretrained(bank.modelId,{revision:bank.revision});model=await api.SiglipVisionModel.from_pretrained(bank.modelId,{revision:bank.revision,device:bank.device,dtype:bank.dtype});}
  const image=await api.RawImage.read(data.image),t=performance.now(),input=await processor(image),output=await model(input),embedding=unit(output.pooler_output.data);ranking=rankEmbedding(embedding,bank.rows);queryMs=performance.now()-t;for(const tensor of Object.values(output))tensor?.dispose?.();for(const tensor of Object.values(input))tensor?.dispose?.();
 }
 self.postMessage({ranking:ranking.slice(0,3),queryMs,method:data.method});
}catch(e){self.postMessage({error:String(e.message??e)});}};
