self.onmessage=async({data})=>{try{
 const base=data.label==='before'?'/baseline/dist/':'../../dist/',v=data.label==='before'?'?v=preview-retention-1':'?v=growth-particles-1';const {configureGpu,gpuDiagnostics}=await import(base+'gpu.js'+v),{renderPixels}=await import(base+'engine.js'+v);configureGpu(true);const results=[];
 for(const treatment of ['stipple','filaments'])for(const mode of ['color','mask','layerPipeline','imagePipeline','height']){
  const l={field:{op:'waves',seed:12,scale:.5,detail:.5,bias:.5},treatment,palette:2,opacity:1,blend:'normal',dotCount:500,strokeCount:40,steps:5,flow:{op:'fluid',seed:15,iterations:2,scale:.5,detail:.5,bias:.5}};
  const g={version:2,seed:12,layers:[l],effects:[]};if(mode==='mask')l.mask={op:'shapes',shape:'circle',profile:'soft',x:.5,y:.5,radius:.3};if(mode==='layerPipeline')l.pipeline=[{op:'relief',amount:.5}];if(mode==='imagePipeline')g.pipeline=[{op:'relief',amount:.5}];const channels=mode==='height'?{}:null;
  const pixels=renderPixels(g,256,()=>{},channels,{nativeResolution:true}),digest=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a))).map(x=>x.toString(16).padStart(2,'0')).join('');
  results.push({name:treatment+' '+mode,hash:await digest(pixels),height:channels?await digest(channels.height):null});
 }self.postMessage({results,backend:gpuDiagnostics()});
}catch(e){self.postMessage({error:e.stack})}};
