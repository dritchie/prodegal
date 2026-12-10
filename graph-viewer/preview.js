import {configurePreviewRetention} from './engine/gpu-preview-cache.js?v=gallery-reuse-1';
import {PreviewContextCache} from './preview-cache.js';
import {expressionKey} from './engine/composition-schema.js?v=gallery-reuse-1';
import {boundChannels} from './engine/graph-demand.js?v=gallery-reuse-1';
import {isVectorExpression} from './engine/expression-types.js?v=gallery-reuse-1';
import {transformScalar} from './engine/spatial.js?v=gallery-reuse-1';
import {sampleClamped} from './engine/resolution.js?v=gallery-reuse-1';
import {compositionMask} from './engine/materials.js?v=gallery-reuse-1';
// Match the gallery's module URLs: GPU flags and simulation caches are singletons.
import {context,field,getFlow,bindingKey,reactionInputs} from './engine/fields.js?v=gallery-reuse-1';
import {renderPixels,VECTOR_OPS} from './engine/engine.js?v=gallery-reuse-1';
import {renderHybrid,renderHybridAsync,evaluateArtwork,evaluateArtworkChannel,evaluateGraphAsync,channel,maskField} from './engine/hybrid-renderer.js?v=gallery-reuse-1';
import {sample,reaction} from './engine/simulation.js?v=gallery-reuse-1';
import {configureGpu,gpuDiagnostics} from './engine/gpu.js?v=gallery-reuse-1';
import {prepareGpuSimulations,prepareScalarSimulations,computeDiagnostics} from './engine/gpu-prepare.js?v=gallery-reuse-1';
const contexts=new PreviewContextCache(context);let backend=null;
export function clearPreviewCache(){contexts.clear();}
function previewContext(descriptor,size,renderer){return contexts.get(size,renderer,descriptor.binding);}
function parentNeeds(descriptor){const needs=boundChannels(descriptor.expr);for(const k of needs.self)needs.b.add(k);return needs;}
function parentBundle(g,size,needed){
 const b={n:size};let complete;
 const full=()=>complete??=evaluateArtwork(g,size);
 for(const key of needed){const selective=['height','normalX','normalY'].includes(key);Object.defineProperty(b,key,{enumerable:true,configurable:true,get(){const value=selective?evaluateArtworkChannel(g,key,size):channel(full(),key);Object.defineProperty(b,key,{value,enumerable:true});return value;}});}
 return b;
}
function bind(ctx,a,b,binding){Object.assign(ctx,{bindingKey:JSON.stringify(binding)+':',resolveBundle:p=>p==='a'?a:b,resolveChannel:(p,k)=>channel(p==='a'?a:b,k)});}
function bindParents(descriptor,size,ctx){const needs=parentNeeds(descriptor),a=parentBundle(descriptor.binding.a,size,needs.a),b=parentBundle(descriptor.binding.b,size,needs.b);bind(ctx,a,b,descriptor.binding);return [a,b];}
function scalarPreview(descriptor,size,ctx,a,b){
 const expr=descriptor.expr,vector=isVectorExpression(expr);let values;
 if(vector){const f=getFlow(expr,ctx);values=Float32Array.from({length:size*size},(_,i)=>Math.hypot(sample(f.u,f.n,(i%size)/size*f.n,Math.floor(i/size)/size*f.n),sample(f.v,f.n,(i%size)/size*f.n,Math.floor(i/size)/size*f.n)));let max=0;for(const v of values)max=Math.max(max,v);if(max)values=values.map(v=>v/max);}
 else values=descriptor.type==='mask'?maskField(expr,a,b):field(expr,ctx);
 if(descriptor.output&&descriptor.output!=='field'){
  const key=descriptor.output;
  if(['contourBands','hatching','stipplePattern','traceFlow'].includes(expr.op)){values=field({op:'patternChannel',source:expr,channel:key==='field'?'coverage':key},ctx);}
  else if(expr.op==='fluid'&&key!=='velocity'){values=field({...expr,output:key},ctx);}
  else if(expr.op==='fluid'){const f=getFlow(expr,ctx),source=key==='dye'?f.dye:key==='speed'?f.speed:key==='vorticity'?f.curl:null;values=Float32Array.from({length:size*size},(_,i)=>{const x=(i%size)/size*f.n,y=Math.floor(i/size)/size*f.n;return source?sample(source,f.n,x,y):Math.hypot(sample(f.u,f.n,x,y),sample(f.v,f.n,x,y));});if(key==='velocity'){let max=0;for(const v of values)max=Math.max(max,v);if(max)values=values.map(v=>v/max);}}
  else if(expr.op==='reaction'&&['chemA','chemB'].includes(key)){field(expr,ctx);const sim=ctx.simCache.get('reaction:'+expressionKey(expr,ctx))??reaction(ctx.simN,expr,520,reactionInputs(expr,ctx)),source=key==='chemA'?sim.u:sim.v;values=Float32Array.from({length:size*size},(_,i)=>sample(source,ctx.simN,(i%size)/size*ctx.simN,Math.floor(i/size)/size*ctx.simN));}
  else if(['age','region','thickness','tangent'].includes(key))values=field({...expr,channel:key==='tangent'?'orientation':key},ctx);
  else {const bundle=evaluateArtwork({version:2,fieldFormat:'literal-v1',seed:1,layers:[{field:expr,treatment:'applyPalette',palette:7,frequency:.22,light:.4,opacity:1,blend:'normal'}],effects:[]},size);values=key==='velocity'?Float32Array.from(bundle.u,(v,i)=>Math.hypot(v,bundle.v[i])):channel(bundle,key);}
 }
 // Signed-distance previews use blue inside, white at zero, and orange outside.
 if(expr.op==='distanceTransform'){const pixels=new Uint8ClampedArray(size*size*4);for(let i=0;i<values.length;i++){const t=Math.min(1,Math.abs(values[i])/.05),color=values[i]<0?[55,120,230]:[235,135,40];for(let c=0;c<3;c++)pixels[i*4+c]=255+(color[c]-255)*t;pixels[i*4+3]=255;}return pixels;}
 const pixels=new Uint8ClampedArray(size*size*4);for(let i=0;i<values.length;i++){const v=Math.max(0,Math.min(1,values[i]))*255;pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=v;pixels[i*4+3]=255;}return pixels;
}
// Synchronous reference entry point, retained for engine parity checks.
export function renderPreview(descriptor,size=420,reused=null){
 if(descriptor.type==='transformedField'){const ctx=reused??context(size),a=transformScalar(field(descriptor.field,ctx),size,descriptor.symmetry),out=new Uint8ClampedArray(size*size*4);for(let i=0;i<a.length;i++){out[i*4]=out[i*4+1]=out[i*4+2]=a[i]*255;out[i*4+3]=255;}return out;}
 if(descriptor.type==='compositeMask'){const ctx=reused??context(Math.max(192,size)),values=descriptor.field?transformScalar(field(descriptor.field,ctx),ctx.n,descriptor.symmetry):null,out=new Uint8ClampedArray(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,m=values?.length ? .12+.88*sampleClamped(values,ctx.n,x/size*ctx.n,y/size*ctx.n):1,v=m*compositionMask(descriptor.coverage,x/size,y/size)*255;out[i]=out[i+1]=out[i+2]=v;out[i+3]=255;}return out;}
 if(descriptor.type==='program')return descriptor.program.version===3?renderHybrid(descriptor.program,size):renderPixels(descriptor.program,size,()=>{},null,{context:reused??undefined});
 const ctx=reused??context(size);let a,b;
 if(descriptor.binding){if(reused)[a,b]=bindParents(descriptor,size,ctx);else{a=evaluateArtwork(descriptor.binding.a,size);b=evaluateArtwork(descriptor.binding.b,size);bind(ctx,a,b,descriptor.binding);}}
 return scalarPreview(descriptor,size,ctx,a,b);
}
export async function renderPreviewAsync(descriptor,size=420,{renderer='auto',onProgress=()=>{}}={}){
 const accelerated=renderer!=='cpu';if(backend!==renderer){contexts.clear();backend=renderer;}configureGpu(accelerated);configurePreviewRetention(accelerated);
 const ctx=previewContext(descriptor,['program','compositeMask'].includes(descriptor.type)?Math.max(192,size):size,renderer);
 try{
 if(['transformedField','compositeMask'].includes(descriptor.type)){if(accelerated&&descriptor.field)await prepareGpuSimulations([{version:2,layers:[{field:descriptor.field}]}],onProgress);return renderPreview(descriptor,size,ctx);}
 if(!accelerated)return renderPreview(descriptor,size,ctx);
 if(descriptor.type==='program'){
  await prepareGpuSimulations([descriptor.program],onProgress);
  return descriptor.program.version===3?renderHybridAsync(descriptor.program,size,onProgress):renderPixels(descriptor.program,size,onProgress,null,{context:ctx});
 }
 // A scalar/vector root needs the same simulation preparation as a layer field.
 const needs=parentNeeds(descriptor),parents=Object.entries(descriptor.binding??{}).filter(([role])=>needs[role]?.size).map(([,g])=>g);
 await prepareGpuSimulations([{version:2,layers:[{field:descriptor.expr} ]},...parents],onProgress);
 let a,b;
 if(descriptor.binding){
  const evaluate=async(g,keys)=>[...keys].every(k=>['height','normalX','normalY'].includes(k))?parentBundle(g,size,keys):g.version===3?evaluateGraphAsync(g,size,onProgress):evaluateArtwork(g,size);
  a=await evaluate(descriptor.binding.a,needs.a);b=await evaluate(descriptor.binding.b,needs.b);bind(ctx,a,b,descriptor.binding);
 }
 await prepareScalarSimulations(descriptor.expr,ctx);
 return scalarPreview(descriptor,size,ctx,a,b);
 }finally{if(ctx){delete ctx.resolveBundle;delete ctx.resolveChannel;delete ctx.bindingKey;}contexts.trim();}
}
export function previewDiagnostics(){return {render:gpuDiagnostics(),simulation:computeDiagnostics(),fields:contexts.diagnostics()};}
