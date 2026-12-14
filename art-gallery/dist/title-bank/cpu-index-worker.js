import {unit} from '../title-retrieval/features.js';
self.onmessage=async()=>{try{
 const config={modelId:'onnx-community/siglip2-base-patch16-224-ONNX',revision:'dedd1e35000301332db9d8d769b3c0f9d5af72ad',dtype:'fp32',device:'webgpu'};
 self.postMessage({message:'Loading full-precision encoder…'});
 const api=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');api.env.allowLocalModels=false;
 const processor=await api.AutoProcessor.from_pretrained(config.modelId,{revision:config.revision}),model=await api.SiglipVisionModel.from_pretrained(config.modelId,{revision:config.revision,device:config.device,dtype:config.dtype});
 const manifest=await(await fetch('manifest.json')).json(),rows=[],queries=[];
 const encode=async path=>{const input=await processor(await api.RawImage.read(new URL(path,location.href).href));let output;try{output=await model(input);return unit(output.pooler_output.data);}finally{for(const t of Object.values(input))t?.dispose?.();for(const t of Object.values(output??{}))t?.dispose?.();}};
 for(const r of manifest.rows){rows.push({seed:r.seed,imageSha256:r.imageSha256,embedding:await encode(r.image)});if(rows.length%20===0)self.postMessage({message:`Encoded ${rows.length} / 1000 sources`});}
 for(let seed=729001;seed<=729048;seed++){queries.push({seed,embedding:await encode('../title-retrieval/images/'+seed+'.png')});self.postMessage({message:`Encoded ${queries.length} / 48 validation queries`});}
 await model.dispose();self.postMessage({result:{...config,rows,queries}});
}catch(e){self.postMessage({error:e.stack??String(e)});}};
