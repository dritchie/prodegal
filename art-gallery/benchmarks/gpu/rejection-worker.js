import {measureRejection} from '../rejection-workload.js';
self.onmessage=async({data})=>{try{
 const base=data.baseline?'/baseline/dist/':'../../dist/',version=data.baseline?'?v=terrace-levels-1':'?v=terrace-levels-1';
 const {configureGpu,gpuDiagnostics}=await import(base+'gpu.js'+version);configureGpu(true);
 const modules={...await import(base+'hybrid-renderer.js'+version),...await import(base+'hybrid-genome.js'+version),...await import(base+'genetics.js'+version)};
 const results=await measureRejection(modules,progress=>self.postMessage({progress}));self.postMessage({results,diagnostics:gpuDiagnostics()});
}catch(error){self.postMessage({error:error.stack});}};
