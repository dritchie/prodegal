self.onmessage=async({data})=>{try{
 const base=data.baseline?'/baseline/dist/':'../../dist/',version=data.baseline?'?v=terrace-levels-1':'?v=terrace-levels-1';
 const {configureGpu,gpuDiagnostics}=await import(base+'gpu.js'+version),{renderHybridAsync,chooseAuditedAsync,evaluateGraphAsync}=await import(base+'hybrid-renderer.js'+version),{makeHybrid}=await import(base+'hybrid-genome.js'+version),{rng}=await import(base+'genetics.js'+version);configureGpu(true);
 const source=seed=>({version:2,seed,layers:[{field:{op:'waves',seed,scale:.3,detail:.4,bias:.5},mask:null,treatment:'relief',blend:'normal',opacity:1,palette:seed%8,frequency:.4,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}}),results=[];
 const first=makeHybrid(source(1801),source(1802),'material',rng(1851));first.graph.nodes[first.graph.root].materialChannel='height';

 if(data.mode==='validation'||data.mode==='failure'){
  const checks=[],check=(name,value)=>{if(!value)throw new Error(name);checks.push(name);},equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const agrees=(a,b)=>{let sum=0,above=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);sum+=d*d;if(d>8)above++;}return Math.sqrt(sum/a.length)<2&&above/a.length<.01;};
  const parent=makeHybrid(first,source(1803),'grow',rng(2161));parent.graph.nodes[parent.graph.root].structure='growth';parent.graph.nodes[parent.graph.root].symmetry=null;
  const child=(seed,key='density')=>{const g=makeHybrid(parent,first,'material',rng(seed));g.graph.nodes[g.graph.root].materialChannel=key;g.graph.nodes[g.graph.root].symmetry=null;return g;};
  const g=child(2171),cpu=await evaluateGraphAsync(parent,420),original=Object.fromEntries(['color','height','density','coverage','u','v','chemA','chemB'].map(k=>[k,cpu[k].slice()]));
  if(data.mode==='failure'){
   await renderHybridAsync(g,420);const fallback=await renderHybridAsync(child(2199),420,message=>{if(message==='Combining parent textures on GPU')throw new Error('injected mixed failure');});
   check('mixed failure returns valid fallback pixels',fallback.length===420*420*4);check('mixed failure clears retained textures',gpuDiagnostics().parentCache.entries===0);check('mixed failure disables failed backend',gpuDiagnostics().backend==='cpu');self.postMessage({checks,passed:true});return;
  }
  const pixels=await renderHybridAsync(g,420);for(const k of Object.keys(original))check('CPU boundary stays unchanged: '+k,equal(cpu[k],original[k]));
  check('mixed output agrees with legacy evaluator',agrees(pixels,await renderHybridAsync(g,420,()=>{},{mixedGpu:false})));
  for(const [size,options]of [[193,{}],[420,{referencePreview:true}],[900,{nativeResolution:true}]]){const c=child(2200+size),before=gpuDiagnostics().parentCache,out=await renderHybridAsync(c,size,()=>{},options),after=gpuDiagnostics().parentCache;check('resolution/mode agreement '+size,agrees(out,await renderHybridAsync(c,size,()=>{},{...options,mixedGpu:false})));if(options.nativeResolution)check('native mixed cache isolation',before.entries===after.entries&&before.bytes===after.bytes&&before.hits===after.hits&&before.misses===after.misses);}
  for(const [i,key]of ['age','region','thickness','tangent'].entries()){const c=child(2300+i,key);check('imported structural metadata '+key,agrees(await renderHybridAsync(c,420),await renderHybridAsync(c,420,()=>{},{mixedGpu:false})));}
  const edited=structuredClone(g);edited.graph.nodes[parent.graph.root].detail=.12;const changed=await renderHybridAsync(edited,420);check('same-ID edit changes fixture',!equal(changed,pixels));check('same-ID edit matches uncached mixed output',equal(changed,await renderHybridAsync(edited,420,()=>{},{gpuCache:false})));
  const before=gpuDiagnostics(),root=await renderHybridAsync(parent,420);check('root simulation stays on legacy evaluator',(gpuDiagnostics().calls.residentHybrid??0)===(before.calls.residentHybrid??0));check('root simulation unchanged',equal(root,await renderHybridAsync(parent,420,()=>{},{mixedGpu:false})));
  const stacked=child(2401);stacked.graph.nodes[stacked.graph.root].stack=['guided'];stacked.graph.nodes[stacked.graph.root].guideChannel='height';check('simulation in root stack unchanged',equal(await renderHybridAsync(stacked,420),await renderHybridAsync(stacked,420,()=>{},{mixedGpu:false})));
  const tiny=child(2402);check('audit-size rendering unchanged',equal(await renderHybridAsync(tiny,96),await renderHybridAsync(tiny,96,()=>{},{mixedGpu:false})));
  const d=gpuDiagnostics();check('mixed cache remains bounded',d.parentCache.bytes<=d.parentCache.maxBytes&&d.parentCache.entries<=d.parentCache.maxEntries);check('mixed GPU remained available',!d.error);self.postMessage({checks,passed:true,diagnostics:d});return;
 }
 for(const [j,kind] of ['edge','density','growth','physarum'].entries())for(const n of (data.previewOnly?[420]:[420,900])){
  const parent=makeHybrid(first,source(1803),j<2?'guided':'grow',rng(1861+j),{reverse:!!(j%2)}),node=parent.graph.nodes[parent.graph.root];node.guideChannel=kind;node.structure=kind;node.variant=j%2;node.symmetry={mode:'mirrorXY'};
  for(let i=0;i<3;i++){
   const g=makeHybrid(parent,first,['material','iridescent','effects'][i],rng(1871+i+j*10));g.graph.nodes[g.graph.root].materialChannel='density';g.graph.nodes[g.graph.root].symmetry=null;
   self.postMessage({progress:`${data.baseline?'Previous':'Mixed'} ${kind} ${n} child ${i}`});const before=gpuDiagnostics(),start=performance.now(),pixels=await renderHybridAsync(g,n,()=>{},{nativeResolution:n===900}),ms=performance.now()-start,after=gpuDiagnostics();
   results.push({name:`${kind} ${n} child ${i}`,ms,pixels,readbacks:after.readbacks-before.readbacks,resident:(after.calls.residentHybrid??0)-(before.calls.residentHybrid??0)});
  }
 }
 // Measure the separately scheduled candidate checks rather than attributing
 // their unchanged cost to the preview rendering optimization.
 const group=Array.from({length:3},(_,i)=>makeHybrid(first,source(1803),'guided',rng(1971+i)));for(const g of group)g.graph.nodes[g.graph.root].guideChannel='edge';
 const start=performance.now(),selected=await chooseAuditedAsync([group]);const audit={ms:performance.now()-start,selected:selected.map(g=>g.graph.root),metrics:selected.map(g=>g.audit)};
 self.postMessage({results,audit,diagnostics:gpuDiagnostics()});
}catch(error){self.postMessage({error:error.stack});}};
