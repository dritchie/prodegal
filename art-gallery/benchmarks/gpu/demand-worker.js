import {demandFixtures} from '../demand-fixtures.js';
self.onmessage=async({data})=>{try{
 const base=data.baseline?'/baseline/dist/':'../../dist/',version=data.baseline?'?v=legacy-fold-1':'?v=render-demand-1';
 const {configureGpu,gpuDiagnostics}=await import(base+'gpu.js'+version),{renderHybridAsync}=await import(base+'hybrid-renderer.js'+version),{prepareGpuSimulations}=await import(base+'gpu-prepare.js'+version);
 configureGpu(true);const results=[],cacheChecks=[];
 for(const {name,g,n,nativeResolution} of demandFixtures()){
  if(data.only&&name!==data.only)continue;const before=gpuDiagnostics(),times=[];let pixels;
  for(let i=0;i<3;i++){self.postMessage({progress:`${name} ${i+1}/3`});const start=performance.now();await prepareGpuSimulations([g]);pixels=await renderHybridAsync(g,n,()=>{},{nativeResolution,gpuCache:false});times.push(performance.now()-start);}
  const after=gpuDiagnostics(),work={readbacks:after.readbacks-before.readbacks,layers:(after.calls.layerPipeline??0)-(before.calls.layerPipeline??0)};
  if(!data.baseline&&name==='guided 900'&&work.readbacks!==9)throw new Error('Unused guided reference was rendered');
  if(!data.baseline&&name==='shade 900'&&work.layers!==6)throw new Error('Unused source references were rendered');
  results.push({name,times,pixels,size:n,work});
 }
 for(const name of ['shade 420','channel chemA','mask 420']){
  const f=demandFixtures().find(f=>f.name===name),g=structuredClone(f.g);
  for(const edit of [false,true]){if(edit)g.graph.nodes[g.graph.root].amount=.37;
   const reference=await renderHybridAsync(g,420,()=>{},{gpuCache:false});
   for(let repeat=0;repeat<2;repeat++){const cached=await renderHybridAsync(g,420);if(!reference.every((v,i)=>v===cached[i]))throw new Error('Cache mismatch: '+name);cached.fill(0);}
   cacheChecks.push({name,edit,passed:true});
  }
 }
 self.postMessage({results,cacheChecks,diagnostics:gpuDiagnostics()});
}catch(e){self.postMessage({error:e.stack});}};
