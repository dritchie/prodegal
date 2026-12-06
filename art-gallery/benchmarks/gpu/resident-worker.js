self.onmessage=async({data})=>{try{
 const base=data.baseline?'/baseline/dist/':'../../dist/',version=data.baseline?'?v=gpu-3':'?v=gpu-4e';
 const {configureGpu,gpuDiagnostics}=await import(base+'gpu.js'+version),{renderPixels}=await import(base+'engine.js'+version),{prepareGpuSimulations}=await import(base+'gpu-prepare.js'+version),{makeGenome,rng}=await import(base+'genetics.js'+version);configureGpu(true);
 const particle=treatment=>({version:2,seed:99,layers:[{field:{op:'waves',seed:99,scale:.3,detail:.4,bias:.5},flow:{op:'fluid',seed:11,scale:.3,detail:.4,bias:.5},mask:null,treatment,blend:'normal',opacity:1,palette:3,frequency:.4,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
 const fixture=await(await fetch('./export-fixture.json')).json(),results=[];
 for(const [name,g,n,native] of [['preview34',makeGenome(rng(34)),420,false],['preview78',makeGenome(rng(78)),420,false],['preview10',makeGenome(rng(10)),420,false],['stipple420',particle('stipple'),420,true],['stipple900',particle('stipple'),900,true],['filaments420',particle('filaments'),420,true],['filaments900',particle('filaments'),900,true],['native900',fixture,900,true],['export1600',fixture,1600,true]]){
  const times=[];let pixels;for(let i=0;i<4;i++){self.postMessage({progress:`${name} ${i+1}/4`});const start=performance.now();await prepareGpuSimulations([g]);pixels=renderPixels(g,n,()=>{},null,{nativeResolution:native});times.push(performance.now()-start);}results.push({name,times,pixels,size:n});
 }
 self.postMessage({results,diagnostics:gpuDiagnostics()});
}catch(e){self.postMessage({error:e.stack});}};
