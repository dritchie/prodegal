import {configureGpu,gpuDiagnostics} from '../dist/gpu.js?v=polymorphic-transform-1';
import {prepareGpuSimulations} from '../dist/gpu-prepare.js?v=polymorphic-transform-1';
import {renderPixels} from '../dist/engine.js?v=polymorphic-transform-1';
self.onmessage=async({data})=>{try{
 const g=await (await fetch(`../fixtures/${data.seed==='778432675'?'terrace-778432675':data.seed==='615889054'?'fracture-615889054':'fracture-61264839'}.json`)).json();configureGpu(data.gpu);
 if(data.gpu)await prepareGpuSimulations([g]);
 for(const n of [420,900,1600]){const pixels=renderPixels(g,n,()=>{},null,{nativeResolution:n!==420});self.postMessage({n,pixels},[pixels.buffer]);}
 self.postMessage({done:true,diagnostics:gpuDiagnostics()});
}catch(error){self.postMessage({error:error.stack});}};
