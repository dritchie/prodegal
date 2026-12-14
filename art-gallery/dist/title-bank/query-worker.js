import {unit,rankEmbedding,features,rankFeatures} from '../title-retrieval/features.js';
let bank,api,processor,model;
self.onmessage=async({data})=>{try{
 if(!bank){const response=await fetch('bank-vectors.json');if(!response.ok)throw Error('The image index is not ready.');bank=await response.json();}
 if(data.method!=='features'&&!bank.rows[0].embedding){const response=await fetch(bank.embeddingFile);if(!response.ok)throw Error('Embedding data unavailable.');const buffer=await response.arrayBuffer();if(buffer.byteLength!==bank.rows.length*bank.dimension*4)throw Error('Embedding index size mismatch.');const view=new DataView(buffer),values=new Float32Array(buffer.byteLength/4);for(let i=0;i<values.length;i++)values[i]=view.getFloat32(i*4,true);for(const r of bank.rows)r.embedding=values.subarray(r.embeddingOffset,r.embeddingOffset+bank.dimension);}
 let ranking,queryMs;
 if(data.method==='features'){
  const bitmap=await createImageBitmap(await(await fetch(data.image)).blob()),c=new OffscreenCanvas(64,64),ctx=c.getContext('2d',{willReadFrequently:true}),t=performance.now();ctx.drawImage(bitmap,0,0,64,64);bitmap.close();ranking=rankFeatures(features(ctx.getImageData(0,0,64,64).data,64,64),bank.rows);queryMs=performance.now()-t;
 }else{
  if(!model){self.postMessage({message:'Loading the image encoder (first use may download weights)…'});api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=false;processor=await api.AutoProcessor.from_pretrained(bank.modelId,{revision:bank.revision});model=await api.SiglipVisionModel.from_pretrained(bank.modelId,{revision:bank.revision,device:bank.device,dtype:bank.dtype});}
  const image=await api.RawImage.read(data.image),t=performance.now(),input=await processor(image),output=await model(input),embedding=unit(output.pooler_output.data);ranking=rankEmbedding(embedding,bank.rows);queryMs=performance.now()-t;for(const tensor of Object.values(output))tensor?.dispose?.();for(const tensor of Object.values(input))tensor?.dispose?.();
 }
 self.postMessage({ranking:ranking.slice(0,3),queryMs,method:data.method});
}catch(e){self.postMessage({error:String(e.message??e)});}};
