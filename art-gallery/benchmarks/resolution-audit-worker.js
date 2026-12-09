import {fixtures,reduce,error} from './resolution-fixtures.js';
import {configureGpu,gpuDiagnostics} from '../dist/gpu.js?v=polymorphic-transform-1';
import {prepareGpuSimulations} from '../dist/gpu-prepare.js?v=polymorphic-transform-1';
import {renderPixels} from '../dist/engine.js?v=polymorphic-transform-1';
import {renderHybridAsync} from '../dist/hybrid-renderer.js?v=polymorphic-transform-1';
self.onmessage=async({data})=>{try{configureGpu(data.gpu);const all=fixtures().filter(f=>!data.filter||f.name.startsWith(data.filter)),results=[];for(const [i,{name,g}] of all.entries()){
 self.postMessage({progress:`${data.gpu?'GPU':'CPU'} ${i+1}/${all.length}: ${name}`});
 if(data.gpu)await prepareGpuSimulations([g]);const images={};for(const n of [420,900]){const p=g.version===3?await renderHybridAsync(g,n,()=>{},{nativeResolution:n!==420}):renderPixels(g,n,()=>{},null,{nativeResolution:n!==420});images[n]=reduce(p,n);if(data.filter&&all.length===1)self.postMessage({image:{name,n,pixels:p}});}
 results.push({name,...error(images[420],images[900]),preview:images[420],native:images[900]});
 }self.postMessage({results,diagnostics:gpuDiagnostics()});}catch(error){self.postMessage({error:error.stack});}};
