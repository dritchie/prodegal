// The private Site uses one compressed JSON index. Local builds load the same data directly.
(async()=>{
 const response=await fetch('index.json.gz');
 if(!response.ok)throw Error('Report index unavailable');
 const bytes=new Uint8Array(await response.arrayBuffer());
 const compressed=bytes[0]===31&&bytes[1]===139;
 window.GENERATOR_SEARCH=await new Response(compressed?
  new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes).json();
 const data=window.GENERATOR_SEARCH;
 for(const run of data.iterations)if(run.drawRefs){
  run.rows=run.drawRefs.map(index=>data.draws[index]);
  delete run.drawRefs;
 }
 delete data.draws;
 for(const {config} of data.iterations)if(config.predictorIndex!==undefined){
  config.predictor=data.predictors[config.predictorIndex];
  delete config.predictorIndex;
 }
 delete data.predictors;
 for(const src of ['search.js?v=15','quality.js?v=3']){
  await new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=src;script.onload=resolve;script.onerror=()=>reject(Error('Could not load '+src));
   document.head.append(script);
  });
 }
})().catch(error=>{document.getElementById('iteration-note').textContent=error.message});
