import {computeSimulation,computeDiagnostics} from './gpu-compute.js?v=terrace-levels-1';
import {reaction,fluidInitial,finishFluid,normalize} from './simulation.js?v=terrace-levels-1';
import {installSimulation,hasSimulation} from './fields.js?v=terrace-levels-1';
import {transformScalar,transformVectors} from './spatial.js?v=terrace-levels-1';
export {computeDiagnostics};
export async function gpuReactionResult(n,node,steps=520,coupling=null){
 const len=n*n,{u,v}=reaction(n,node,0,coupling),initial=new Float32Array(len*4),feeds=new Float32Array(len*4);
 const regimes=[[.0367,.0649],[.026,.055],[.042,.061],[.022,.051],[.03,.062],[.0545,.062]], [feed,kill]=regimes[Math.min(5,Math.floor(node.detail*6))];
 for(let i=0;i<len;i++){initial[i*4]=u[i];initial[i*4+1]=v[i];feeds[i*4]=feed+(node.bias-.5)*.003*Math.sin((i%n)/n*6.283)+(coupling?(coupling.feed[i]-.5)*.018:0);}
 const data=await computeSimulation('reaction',n,initial,{steps,kill,feed:feeds});if(!data)return null;
 const uu=new Float32Array(len),vv=new Float32Array(len);for(let i=0;i<len;i++){uu[i]=data[i*4];vv[i]=data[i*4+1];}return {u:uu,v:vv,field:normalize(vv)};
}
export async function prepareGpuSimulations(programs,onProgress=()=>{}){
 const nodes=new Map();
 function field(node){if(!node||typeof node!=='object')return;if(node.op==='reaction'||node.op==='fluid')nodes.set(`${node.op}:${JSON.stringify(node)}`,node);for(const k of ['a','b','driver','flow'])field(node[k]);for(const w of node.warps??[]){field(w.driver);field(w.flow);}}
 const seen=new Set();function program(g){if(!g)return;if(g.version===3){for(const node of Object.values(g.graph.nodes))if(node.kind==='source')program(node.genome);return;}const key=JSON.stringify(g);if(seen.has(key))return;seen.add(key);for(const l of g.layers??[]){field(l.field);field(l.mask);if(l.treatment==='filaments')field(l.flow);}}
 for(const g of programs)program(g);
 for(const [key,node] of nodes){const cacheKey=`96:${key}`;if(hasSimulation(cacheKey))continue;onProgress(`Simulating ${node.op==='fluid'?'fluid':'reaction–diffusion'} on GPU`);
  const n=96,len=n*n,initial=new Float32Array(len*4);let data;
  if(node.op==='reaction'){
   const chemistry=await gpuReactionResult(n,node);if(!chemistry)break;installSimulation(cacheKey,chemistry);
  }else{
   const {u,v,dye}=fluidInitial(n,node);for(let i=0;i<len;i++){initial[i*4]=u[i];initial[i*4+1]=v[i];initial[i*4+2]=dye[i];}
   data=await computeSimulation('fluid',n,initial,{steps:32,amount:.015+node.bias*.06});if(!data)break;
   const uu=new Float32Array(len),vv=new Float32Array(len),dd=new Float32Array(len);for(let i=0;i<len;i++){uu[i]=data[i*4];vv[i]=data[i*4+1];dd[i]=data[i*4+2];}const f=finishFluid(uu,vv,dd,n);
   if(node.symmetry){Object.assign(f,transformVectors(f.u,f.v,n,node.symmetry));for(const k of ['dye','curl','speed'])f[k]=transformScalar(f[k],n,node.symmetry);}installSimulation(cacheKey,f);
  }
 }
}
