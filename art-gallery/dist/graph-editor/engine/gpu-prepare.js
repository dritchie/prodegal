import {activeCoordinateWarps} from './coordinate-warps.js?v=warp-distance-1';
import {generatorSettings} from './generator-settings.js?v=warp-distance-1';
import {reactionRates} from './reaction-format.js';
import {fluidSettings} from './fluid-format.js';
import {renderPrograms as decodePrograms} from './program-format.js';
import {expressionKey} from './composition-schema.js?v=warp-distance-1';
import {computeSimulation,computeDiagnostics} from './gpu-compute.js?v=warp-distance-1';
import {reaction,fluidInitial,finishFluid,normalize} from './simulation.js?v=warp-distance-1';
import {installSimulation,hasSimulation,context,reactionInputs} from './fields.js?v=warp-distance-1';
import {transformScalar,transformVectors} from './spatial.js?v=warp-distance-1';
export {computeDiagnostics};
export async function gpuReactionResult(n,node,steps=generatorSettings({...node,op:'reaction'}).iterations,coupling=null){
 const cfg=generatorSettings({...node,op:'reaction'}),len=n*n,{u,v}=reaction(n,node,0,coupling),initial=new Float32Array(len*4),feeds=new Float32Array(len*4);
 const {feedRate:feed,killRate:kill}=reactionRates(node);
 for(let i=0;i<len;i++){initial[i*4]=u[i];initial[i*4+1]=v[i];feeds[i*4]=feed+cfg.feedVariation*Math.sin((i%n)/n*6.283)+(coupling?.feed?(coupling.feed[i]-.5)*cfg.feedInfluence:0);}
 const data=await computeSimulation('reaction',n,initial,{steps,kill,feed:feeds,diffusionA:cfg.diffusionA,diffusionB:cfg.diffusionB});if(!data)return null;
 const uu=new Float32Array(len),vv=new Float32Array(len);for(let i=0;i<len;i++){uu[i]=data[i*4];vv[i]=data[i*4+1];}return {u:uu,v:vv,field:normalize(vv)};
}
export async function prepareGpuSimulations(programs,onProgress=()=>{}){
 const nodes=new Map(),seen=new Set();
 function visit(node){if(!node||typeof node!=='object')return;for(const k of ['source','a','b','guide','driver','flow','field','initialContours','initialField','seedField','feedField','x','y','mask'])visit(node[k]);for(const w of activeCoordinateWarps(node.warps??[])){visit(w.driver);visit(w.flow);}if(node.artwork)program(node.artwork);if(['reaction','fluid'].includes(node.op)&&!boundInput(node))nodes.set(`${node.op}:${JSON.stringify(node)}`,node);}
 function stages(ss){for(const s of ss??[])visit(s);}
 function program(g){if(!g)return;const key=JSON.stringify(g);if(seen.has(key))return;seen.add(key);if(g.version===3){for(const node of Object.values(g.graph.nodes))if(node.kind==='source')program(node.genome);else{visit(node.mask);stages(node.pipeline);}return;}for(const l of g.images??g.layers??[]){visit(l.field);visit(l.alpha);visit(l.mask);if(l.treatment==='filaments')visit(l.flow);stages(l.pipeline);}stages(g.pipeline);stages(g.effects);}
 for(const g of programs)program(decodePrograms(g));
 for(const [key,node] of nodes){const cacheKey=`96:${key}`;if(hasSimulation(cacheKey))continue;onProgress(`Simulating ${node.op==='fluid'?'fluid':'reaction–diffusion'} on GPU`);
  const n=96,len=n*n,initial=new Float32Array(len*4);let data;
  if(node.op==='reaction'){
   const chemistry=await gpuReactionResult(n,node,generatorSettings(node).iterations,reactionInputs(node,context(n)));if(!chemistry)break;installSimulation(cacheKey,chemistry);
  }else{
   const {u,v,dye}=fluidInitial(n,node);for(let i=0;i<len;i++){initial[i*4]=u[i];initial[i*4+1]=v[i];initial[i*4+2]=dye[i];}
   data=await computeSimulation('fluid',n,initial,{steps:generatorSettings(node).iterations,timeStep:generatorSettings(node).timeStep,amount:fluidSettings(node).viscosity});if(!data)break;
   const uu=new Float32Array(len),vv=new Float32Array(len),dd=new Float32Array(len);for(let i=0;i<len;i++){uu[i]=data[i*4];vv[i]=data[i*4+1];dd[i]=data[i*4+2];}const f=finishFluid(uu,vv,dd,n);
   if(node.symmetry){Object.assign(f,transformVectors(f.u,f.v,n,node.symmetry));for(const k of ['dye','curl','speed'])f[k]=transformScalar(f[k],n,node.symmetry);}installSimulation(cacheKey,f);
  }
 }
}

function boundInput(n){if(!n||typeof n!=='object')return false;if(['channel','vectorChannel'].includes(n.op)&&!n.artwork)return true;return Object.entries(n).some(([k,v])=>k!=='artwork'&&(Array.isArray(v)?v.some(boundInput):v&&typeof v==='object'&&boundInput(v)));}
export async function prepareScalarSimulations(expr,ctx){
 const seen=new Set();async function visit(n){if(!n||typeof n!=='object')return;const key=expressionKey(n,ctx);if(seen.has(key))return;seen.add(key);for(const k of ['source','a','b','field','driver','initialContours','initialField','seedField','feedField'])await visit(n[k]);for(const w of activeCoordinateWarps(n.warps??[]))await visit(w.driver);if(n.op==='reaction'){const cacheKey=`${ctx.simN}:reaction:${key}`;if(!hasSimulation(cacheKey)){const value=await gpuReactionResult(ctx.simN,n,generatorSettings(n).iterations,reactionInputs(n,ctx));if(value)installSimulation(cacheKey,value);}}}await visit(expr);
}
