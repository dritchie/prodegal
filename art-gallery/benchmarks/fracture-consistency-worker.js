import {configureGpu,gpuDiagnostics} from '../dist/gpu.js?v=exact-audit-1';
import {prepareGpuSimulations} from '../dist/gpu-prepare.js?v=exact-audit-1';
import {renderPixels} from '../dist/engine.js?v=exact-audit-1';
self.onmessage=async({data})=>{try{
 const g=await (await fetch(`../fixtures/fracture-${data.seed==='615889054'?'615889054':'61264839'}.json`)).json();configureGpu(data.gpu);
 if(data.gpu)await prepareGpuSimulations([g]);
 for(const n of [420,900,1600]){const pixels=renderPixels(g,n,()=>{},null,{nativeResolution:n!==420});self.postMessage({n,pixels},[pixels.buffer]);}
 self.postMessage({done:true,diagnostics:gpuDiagnostics()});
}catch(error){self.postMessage({error:error.stack});}};
