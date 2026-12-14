import {features,unit} from '../title-retrieval/features.js';
self.onmessage=async({data})=>{try{
 const config={modelId:'onnx-community/siglip2-base-patch16-224-ONNX',revision:'dedd1e35000301332db9d8d769b3c0f9d5af72ad',dtype:'fp16',device:'webgpu'};
 const adapter=await navigator.gpu?.requestAdapter();if(!adapter?.features.has('shader-f16'))throw Error('WebGPU with fp16 support is required for this index.');
 const api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=false;
 const started=performance.now();self.postMessage({message:'Loading the image encoder…'});
 const processor=await api.AutoProcessor.from_pretrained(config.modelId,{revision:config.revision});
 const model=await api.SiglipVisionModel.from_pretrained(config.modelId,{revision:config.revision,dtype:config.dtype,device:config.device});
 const loadMs=performance.now()-started,rows=[];
 for(const r of data.rows){
  const image=await api.RawImage.read(r.image),t=performance.now(),input=await processor(image),output=await model(input),embedding=unit(output.pooler_output.data),encodeMs=performance.now()-t;
  for(const tensor of Object.values(output))tensor?.dispose?.();for(const tensor of Object.values(input))tensor?.dispose?.();
  const bitmap=await createImageBitmap(await(await fetch(r.image)).blob()),canvas=new OffscreenCanvas(64,64),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,64,64);bitmap.close();
  rows.push({number:r.number,seed:r.seed,imageSha256:r.imageSha256,embedding,features:features(ctx.getImageData(0,0,64,64).data,64,64),encodeMs});
  self.postMessage({message:`Encoded ${rows.length} / ${data.rows.length} source images`});
  if(rows.length%100===0||rows.length===data.rows.length)self.postMessage({result:{version:1,...config,loadMs,rows,note:'Offline source-image encodings, not query latency benchmarks.'},complete:rows.length===data.rows.length});
 }
 await model.dispose();
}catch(e){self.postMessage({error:String(e.stack??e)});}};
