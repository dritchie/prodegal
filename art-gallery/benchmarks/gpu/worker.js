import {configureGpu,gpuDiagnostics} from '../../dist/gpu.js?v=gpu-3';
import {prepareGpuSimulations,computeDiagnostics} from '../../dist/gpu-prepare.js?v=gpu-3';
import {field,context,getFlow} from '../../dist/fields.js?v=gpu-3';
import {renderPixels,postprocess} from '../../dist/engine.js?v=gpu-3';
import {makeGenome,rng} from '../../dist/genetics.js?v=gpu-3';
import {makeHybrid,METHODS} from '../../dist/hybrid-genome.js?v=gpu-3';
import {renderHybrid,renderHybridAsync,chooseAudited,chooseAuditedAsync} from '../../dist/hybrid-renderer.js?v=gpu-3';
import {transformImage} from '../../dist/spatial.js?v=gpu-3';
import {SHAPES} from '../../dist/spatial.js?v=gpu-3';
const simple=seed=>({version:2,seed,layers:[{field:{op:'waves',seed,scale:.3,detail:.4,bias:.5},mask:null,treatment:'relief',blend:'normal',opacity:1,palette:seed%8,frequency:.4,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
self.onmessage=async({data})=>{try{
 configureGpu(data.gpu);const results=[];
 async function measure(kind,fn){self.postMessage({progress:kind});const start=performance.now(),result=await fn();results.push({kind,ms:performance.now()-start,...result});}
 for(const kind of ['reaction','fluid'])await measure(kind,async()=>{const node=kind==='reaction'?{op:kind,seed:11,scale:.5,detail:.35,bias:.4}:{op:kind,seed:7,detail:.5,scale:.4,bias:.2};if(data.gpu)await prepareGpuSimulations([{version:2,layers:[{field:node}]}]);const ctx=context(96);field(node,ctx);const r=kind==='reaction'?[...ctx.simCache.values()][0]:getFlow(node,ctx);return {field:kind==='reaction'?r.field:r.dye,u:r.u};});
 for(const op of ['fbm','cells','waves','gyroid','julia','gabor'])await measure(op,()=>{const values=field({op,seed:72,scale:.5,detail:.6,bias:.7},context(192));return {field:values,u:values};});
 for(const shape of SHAPES)await measure('shape '+shape,()=>{const values=field({op:'shapes',shape,profile:'bands',seed:93,scale:.4,detail:.6,bias:.3,warps:[{type:'wave',amount:.2},{type:'twist',amount:.3}]},context(420));return {field:values,u:values};});
 const shared={op:'waves',seed:34,scale:.3,detail:.5,bias:.7};
 for(const size of [192,193,420])for(const op of ['mix','multiply','difference','warp','fold','terrace','advect'])await measure(`resident ${op} ${size}`,()=>{const node={op,amount:.4,a:shared,b:shared,flow:{op:'fluid',seed:7,detail:.5,scale:.4,bias:.2}},ctx=context(size);ctx.nativeResolution=true;const before=gpuDiagnostics(),values=field(node,ctx),after=gpuDiagnostics();if(data.gpu&&after.readbacks-before.readbacks!==1)throw new Error('Resident field should read back once');return {field:values,u:values};});
 for(const seed of [34,78,10])for(const warm of [false,true])await measure(`source ${seed}${warm?' warm':''}`,async()=>{const g=makeGenome(rng(seed));if(data.gpu)await prepareGpuSimulations([g]);const pixels=renderPixels(g,420);return {field:pixels,u:pixels,pixels,size:420};});
 for(const treatment of ['wash','contours','ink','relief','iridescent','glaze'])await measure('treatment '+treatment,()=>{const g=simple(100);g.layers[0].treatment=treatment;const pixels=renderPixels(g,192);return {field:pixels,u:pixels};});
 const n=192,rgb=Float32Array.from({length:n*n*3},(_,i)=>(Math.sin(i*.02)+1)*.5);
 for(const op of ['bloom','soften','directional','chromatic','vignette'])await measure('effect '+op,()=>{const values=postprocess(rgb,n,[{op,amount:.6,angle:.3}],12);return {field:values,u:values};});
 for(const mode of ['mirrorX','mirrorY','mirrorXY','tile','brick','glide','rotate','dihedral'])await measure('symmetry '+mode,()=>{const values=transformImage(rgb,null,n,{mode,count:5,rows:3,angle:.3,variation:'alternate',contrast:1.2,material:'ink'},rgb).rgb;return {field:values,u:values};});
 for(const [i,method] of Object.keys(METHODS).entries())await measure('hybrid '+method,async()=>{const g=makeHybrid(simple(201),simple(202),method,rng(300+i));const pixels=await (data.gpu?renderHybridAsync:renderHybrid)(g,method==='advect'?420:128);return {field:pixels,u:pixels};});
 await measure('native 900',async()=>{const g=makeHybrid(simple(211),simple(212),'advect',rng(401));const pixels=await (data.gpu?renderHybridAsync:renderHybrid)(g,900,()=>{},{nativeResolution:true});return {field:pixels,u:pixels,pixels,size:900};});
 await measure('audit coupled',async()=>{const groups=[Array.from({length:3},(_,i)=>makeHybrid(simple(221),simple(222),'coupled',rng(500+i)))];const selected=await (data.gpu?chooseAuditedAsync:chooseAudited)(groups);const metrics=Float32Array.from(selected.flatMap(g=>[g.audit.a,g.audit.b]));return {field:metrics,u:metrics,selected:selected.map(g=>g.graph.root)};});
 self.postMessage({results,diagnostics:gpuDiagnostics(),compute:computeDiagnostics()});
}catch(error){self.postMessage({error:error.stack});}};
