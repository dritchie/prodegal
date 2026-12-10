import {renderPreviewAsync,previewDiagnostics} from './preview.js?v=warp-distance-1';
// The UI serializes jobs. Completed workers retain shaders, textures, and simulations;
// changing renderer or cancelling a busy worker discards all backend-specific caches.
self.onmessage=async({data})=>{
 const start=performance.now();
 try{
  const pixels=await renderPreviewAsync(data.preview,data.size,{renderer:data.renderer,onProgress:progress=>self.postMessage({job:data.job,id:data.id,progress})});
  self.postMessage({job:data.job,id:data.id,pixels,backend:previewDiagnostics(),milliseconds:performance.now()-start},[pixels.buffer]);
 }catch(error){self.postMessage({job:data.job,id:data.id,error:error.message??String(error)});}
};
