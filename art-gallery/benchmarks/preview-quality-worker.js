import {configureGpu,gpuDiagnostics} from '../dist/gpu.js?v=operation-controls-1';
import {prepareGpuSimulations} from '../dist/gpu-prepare.js?v=operation-controls-1';
import {renderPixels} from '../dist/engine.js?v=operation-controls-1';
import {context} from '../dist/fields.js?v=operation-controls-1';
self.onmessage=async({data})=>{try{const g=await(await fetch('../fixtures/terrace-2104286127.json')).json();configureGpu(data.gpu);if(data.gpu)await prepareGpuSimulations([g]);for(const [name,n,options] of [['old',420,{context:context(192)}],['preview',420,{}],['full',900,{nativeResolution:true}]]){const start=performance.now(),pixels=renderPixels(g,n,()=>{},null,options);self.postMessage({name,n,pixels,ms:performance.now()-start},[pixels.buffer]);}self.postMessage({done:true,diagnostics:gpuDiagnostics()});}catch(e){self.postMessage({error:e.stack});}};
