import {renderPixels} from './engine.js?v=gallery-reuse-1';
import {renderHybrid,renderHybridAsync,chooseAudited,chooseAuditedAsync,visualDescriptor} from './hybrid-renderer.js?v=gallery-reuse-1';
import {configureGpu,gpuDiagnostics} from './gpu.js?v=gallery-reuse-1';
import {prepareGpuSimulations,computeDiagnostics} from './gpu-prepare.js?v=gallery-reuse-1';
import {pruneDiscovery} from './discovery-pruning.js?v=ssim-1';
// One app task per worker. Navigation still cancels by terminating the worker,
// including pending GPU preparation; no stale completion reaches the gallery.
self.onmessage=async({data})=>{
 const {job,size,groups,rejected,model,nativeResolution=false,renderer='auto',prune=false,pruningOptions}=data;
 let {g}=data,pruned;
 const progress=message=>self.postMessage({job,progress:message});
 try{
  configureGpu(renderer!=='cpu');
  if(renderer!=='cpu')await prepareGpuSimulations(groups?groups.flat():[g],progress);
  if(groups){self.postMessage({job,genomes:await (renderer==='cpu'?chooseAudited:chooseAuditedAsync)(groups,progress,rejected,model,(genome,index,total)=>self.postMessage({job,selection:{genome,index,total}})),backend:{render:gpuDiagnostics(),simulation:computeDiagnostics()}});return;}
  if(prune&&g.version===2&&g.lineage?.kind==='discovery'){
   const result=await pruneDiscovery(g,{...pruningOptions,onProgress:progress,prepare:renderer==='cpu'?undefined:program=>prepareGpuSimulations([program])});
   g=result.genome;pruned=g;
  }
  const pixels=g.version===3?await (renderer==='cpu'?renderHybrid:renderHybridAsync)(g,size,progress,{nativeResolution}):renderPixels(g,size,progress,null,{nativeResolution});
  self.postMessage({job,pixels,size,pruned,descriptor:visualDescriptor(pixels,size),backend:{render:gpuDiagnostics(),simulation:computeDiagnostics()}},[pixels.buffer]);
 }catch(error){self.postMessage({job,error:error.message??String(error)});}
};
