self.onmessage=async({data})=>{try{
 const base=data.baseline?'/baseline/dist/':'../../dist/',version=data.baseline?'?v=terrace-levels-1':'?v=terrace-levels-1';
 const {configureGpu,gpuRun,gpuDiagnostics,clearGpuCache}=await import(base+'gpu.js'+version),{renderHybridAsync,renderHybrid}=await import(base+'hybrid-renderer.js'+version),{makeHybrid}=await import(base+'hybrid-genome.js'+version),{rng}=await import(base+'genetics.js'+version);configureGpu(true);
 const source=seed=>({version:2,seed,layers:[{field:{op:'waves',seed,scale:.3,detail:.4,bias:.5},mask:null,treatment:'relief',blend:'normal',opacity:1,palette:seed%8,frequency:.4,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
 const a=source(2101),b=source(2102),parent=makeHybrid(a,b,'coupled',rng(2151));parent.graph.nodes[parent.graph.root].guideChannel='height';
 const child=i=>{const g=makeHybrid(parent,b,['material','iridescent','deposit'][i%3],rng(2200+i));g.graph.nodes[g.graph.root].materialChannel='height';g.graph.nodes[g.graph.root].symmetry=null;return g;};
 const render=(g,n=420,options={})=>renderHybridAsync(g,n,()=>{},options);
 if(data.mode==='performance'){
  const results=[];for(let i=data.lane??0;i<12;i+=data.lanes??1){self.postMessage({progress:`${data.baseline?'Previous':'Cached'} offspring ${i+1}/12`});const start=performance.now(),pixels=await render(child(i));results.push({index:i,ms:performance.now()-start,pixels});}
  self.postMessage({results,diagnostics:gpuDiagnostics()});return;
 }
 const checks=[];function check(name,value){if(!value)throw new Error(name);checks.push(name);}
 const bounded=()=>{const c=gpuDiagnostics().parentCache;return c&&c.bytes<=c.maxBytes&&c.entries<=c.maxEntries;};
 const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 if(data.mode==='failure'){
  await render(child(0));check('cache populated before failure',gpuDiagnostics().parentCache.entries>0);
  try{await renderHybridAsync(makeHybrid(source(2801),source(2802),'material',rng(2851)),420,message=>{if(message.includes('Combining'))throw new Error('injected verification failure');});}catch(error){check('injected partial render failed as expected',error.message.includes('injected'));}check('failed render drops retained bundles',gpuDiagnostics().parentCache.entries===0);
  const fallback=makeHybrid(a,b,'material',rng(2501)),pixels=await render(fallback,64);check('CPU fallback still renders',equal(pixels,renderHybrid(fallback,64)));
  self.postMessage({checks,passed:true});return;
 }
 if(data.mode==='loss'){
  await render(child(0));const lose=gpuRun('context loss verification',gpu=>{const ext=gpu.gl.getExtension('WEBGL_lose_context');if(!ext)return false;ext.loseContext();return true;});
  if(!lose){self.postMessage({checks,skipped:'WEBGL_lose_context unavailable',passed:true});return;}
  for(let i=0;i<50&&gpuDiagnostics().parentCache.entries;i++)await new Promise(resolve=>setTimeout(resolve,20));check('context loss clears cache',gpuDiagnostics().parentCache.entries===0);check('context loss enables fallback',gpuDiagnostics().backend==='cpu');self.postMessage({checks,passed:true});return;
 }
 const first=child(0),firstPixels=await render(first);const before=gpuDiagnostics(),second=child(1),cached=await render(second),after=gpuDiagnostics();
 check('different offspring reuse parent fields',after.parentCache.hits>before.parentCache.hits);check('shared sources are not rerendered',(after.calls.layerPipeline??0)===(before.calls.layerPipeline??0));
 check('cached and uncached previews are byte-identical',equal(cached,await render(second,420,{gpuCache:false})));check('bounded cache after reuse',bounded());
 const renamed=structuredClone(first),names=Object.fromEntries(Object.keys(renamed.graph.nodes).map((key,i)=>[key,'renamed-'+i]));renamed.graph.nodes=Object.fromEntries(Object.entries(renamed.graph.nodes).map(([key,node])=>[names[key],node.kind==='source'?node:{...node,a:names[node.a],b:names[node.b]}]));renamed.graph.root=names[renamed.graph.root];const renameBefore=gpuDiagnostics();check('equivalent graphs with new IDs reuse bundles',equal(firstPixels,await render(renamed))&&gpuDiagnostics().parentCache.hits>renameBefore.parentCache.hits);
 const edited=structuredClone(first);edited.graph.nodes[parent.graph.root].detail=.12;edited.graph.nodes[Object.keys(edited.graph.nodes).find(k=>edited.graph.nodes[k].kind==='source')].genome.layers[0].palette=6;
 const editedPixels=await render(edited);check('edited fixture actually changes its image',!equal(editedPixels,firstPixels));check('same-ID content edits invalidate ancestors',equal(editedPixels,await render(edited,420,{gpuCache:false})));
 for(const [size,options]of [[193,{}],[420,{referencePreview:true}],[512,{}]]){const g=child(3+size);check('resolution/mode isolation '+size+' '+!!options.referencePreview,equal(await render(g,size,options),await render(g,size,{...options,gpuCache:false})));check('bounded at '+size,bounded());}
 const nativeBefore=gpuDiagnostics().parentCache,g=child(50),native=await render(g,900,{nativeResolution:true}),nativeAfter=gpuDiagnostics().parentCache;
 check('native exports do not read or populate cache',nativeBefore.hits===nativeAfter.hits&&nativeBefore.misses===nativeAfter.misses&&nativeBefore.bytes===nativeAfter.bytes&&nativeBefore.entries===nativeAfter.entries);
 check('native output is unchanged',equal(native,await render(g,900,{nativeResolution:true,gpuCache:false})));
 const structure=makeHybrid(a,b,'grow',rng(2901));structure.graph.nodes[structure.graph.root].structure='branches';structure.graph.nodes[structure.graph.root].symmetry=null;await render(structure);
 for(const [i,key]of ['age','region','thickness'].entries()){const g=makeHybrid(structure,b,'material',rng(2951+i));g.graph.nodes[g.graph.root].materialChannel=key;const hits=gpuDiagnostics().parentCache.hits;check('cached structural metadata '+key,equal(await render(g),await render(g,420,{gpuCache:false}))&&gpuDiagnostics().parentCache.hits>hits);}
 const evictions=gpuDiagnostics().parentCache.evictions;for(let i=0;i<10;i++){const x=makeHybrid(source(2600+i*2),source(2601+i*2),'material',rng(2700+i));x.graph.nodes[x.graph.root].materialChannel='height';await render(x);check('bounded eviction '+i,bounded());}
 check('LRU evicts old bundles',gpuDiagnostics().parentCache.evictions>evictions);check('evicted parent can be recomputed',equal(await render(child(90)),await render(child(90),420,{gpuCache:false})));
 clearGpuCache();check('explicit clear releases all retained bundles',gpuDiagnostics().parentCache.entries===0&&gpuDiagnostics().parentCache.bytes===0);
 await render(child(91));configureGpu(false);check('GPU disable clears retained bundles',gpuDiagnostics().parentCache.entries===0);
 self.postMessage({checks,diagnostics:gpuDiagnostics(),passed:true});
}catch(error){self.postMessage({error:error.stack});}};
