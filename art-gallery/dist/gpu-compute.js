// WebGPU batches all simulation timesteps in one command submission/readback.
let initialization=null,disabled=false;
const stats={backend:'cpu',reaction:0,fluid:0,error:null};
export const computeDiagnostics=()=>({...stats});
const header=`struct Params {n:u32,pad:u32,amount:f32,kill:f32,diffusionA:f32,diffusionB:f32,timeStep:f32,pad2:f32};
@group(0) @binding(0) var<storage,read> state:array<vec4<f32>>;
@group(0) @binding(1) var<storage,read> other:array<vec4<f32>>;
@group(0) @binding(2) var<storage,read_write> output:array<vec4<f32>>;
@group(0) @binding(3) var<uniform> params:Params;
fn index(p:vec2<i32>)->u32{let n=i32(params.n);let q=(p%vec2<i32>(n)+vec2<i32>(n))%vec2<i32>(n);return u32(q.y*n+q.x);}
fn at(p:vec2<i32>)->vec4<f32>{return state[index(p)];}
fn sampleGrid(p:vec2<f32>)->vec4<f32>{let q=vec2<i32>(floor(p));let f=fract(p);return mix(mix(at(q),at(q+vec2<i32>(1,0)),f.x),mix(at(q+vec2<i32>(0,1)),at(q+vec2<i32>(1,1)),f.x),f.y);}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3<u32>){if(id.x>=params.n||id.y>=params.n){return;}let p=vec2<i32>(id.xy);let i=id.y*params.n+id.x;let c=state[i];
`;
const kernels={
reaction:`let lap=.2*(at(p+vec2<i32>(-1,0)).xy+at(p+vec2<i32>(1,0)).xy+at(p+vec2<i32>(0,-1)).xy+at(p+vec2<i32>(0,1)).xy)+.05*(at(p+vec2<i32>(-1,-1)).xy+at(p+vec2<i32>(1,-1)).xy+at(p+vec2<i32>(-1,1)).xy+at(p+vec2<i32>(1,1)).xy)-c.xy;let f=other[i].x;let uvv=c.x*c.y*c.y;output[i]=vec4<f32>(clamp(c.xy+vec2<f32>(params.diffusionA*lap.x-uvv+f*(1.-c.x),params.diffusionB*lap.y+uvv-(f+params.kill)*c.y),vec2<f32>(0),vec2<f32>(1)),0,0);`,
divergence:`output[i]=vec4<f32>(0,at(p+vec2<i32>(1,0)).x-c.x+at(p+vec2<i32>(0,1)).y-c.y,0,0);`,
project:`let v=other[i].x;output[i]=vec4<f32>(c.xy-vec2<f32>(v-other[index(p+vec2<i32>(-1,0))].x,v-other[index(p+vec2<i32>(0,-1))].x),c.zw);`,
advect:`let pos=vec2<f32>(p);let vu=sampleGrid(pos+vec2<f32>(-.5,.5)).y;let uv=sampleGrid(pos+vec2<f32>(.5,-.5)).x;output[i]=vec4<f32>(sampleGrid(pos-params.timeStep*vec2<f32>(c.x,vu)).x,sampleGrid(pos-params.timeStep*vec2<f32>(uv,c.y)).y,c.zw);`,
diffuse:`let sum=at(p+vec2<i32>(1,0)).xy+at(p+vec2<i32>(-1,0)).xy+at(p+vec2<i32>(0,1)).xy+at(p+vec2<i32>(0,-1)).xy;output[i]=vec4<f32>((other[i].xy+params.amount*sum)/(1.+4.*params.amount),other[i].zw);`,
dye:`let pos=vec2<f32>(p);let vel=vec2<f32>(sampleGrid(pos+vec2<f32>(.5,0)).x,sampleGrid(pos+vec2<f32>(0,.5)).y);output[i]=vec4<f32>(c.xy,sampleGrid(pos-params.timeStep*vel).z,0);`
};
for(let parity=0;parity<2;parity++)kernels['pressure'+parity]=`var value=c.x;if((id.x+id.y)%2u==${parity}u){value=(at(p+vec2<i32>(-1,0)).x+at(p+vec2<i32>(1,0)).x+at(p+vec2<i32>(0,-1)).x+at(p+vec2<i32>(0,1)).x-c.y)*.25;}output[i]=vec4<f32>(value,c.yzw);`;
function withDeadline(promise,label,onTimeout=()=>{}){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>{onTimeout();reject(new Error(label+' timed out; using CPU'));},10000);})]).finally(()=>clearTimeout(timer));}
async function initialize(){
 if(!globalThis.navigator?.gpu)return null;
 const adapter=await navigator.gpu.requestAdapter();if(!adapter)return null;
 const device=await adapter.requestDevice();device.lost.then(info=>{disabled=true;stats.backend='cpu';stats.error=info.message||'GPU device lost';});
 const layout=device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:'read-only-storage'}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:'read-only-storage'}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:'storage'}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:'uniform'}}]});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]}),pipelines={};
 await Promise.all(Object.entries(kernels).map(async([name,body])=>{pipelines[name]=await device.createComputePipelineAsync({layout:pipelineLayout,compute:{module:device.createShaderModule({code:header+body+'}'}),entryPoint:'main'}});}));
 if(disabled){device.destroy();throw new Error('GPU initialization cancelled');}return {device,layout,pipelines};
}
export async function computeSimulation(kind,n,initial,{steps,amount=0,kill=0,feed=null,diffusionA=1,diffusionB=.5,timeStep=.7}={}){
 if(disabled||n%2&&kind==='fluid')return null;
 let resources=[],gpu,scopeOpen=false;
 try{
  initialization??=initialize();gpu=await withDeadline(initialization,'GPU initialization');if(!gpu)return null;const {device,layout,pipelines}=gpu;device.pushErrorScope('validation');scopeOpen=true;
  const length=n*n*16;
  const buffer=(size,usage,data)=>{const b=device.createBuffer({size,usage});resources.push(b);if(data)device.queue.writeBuffer(b,0,data);return b;};
  const storage=data=>buffer(length,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST,data);
  let a=storage(initial),b=storage(),c=storage(),pa=storage(),pb=storage();const feedBuffer=feed?storage(feed):a;
  const values=new ArrayBuffer(32);new Uint32Array(values)[0]=n;new Float32Array(values)[2]=amount;new Float32Array(values)[3]=kill;new Float32Array(values).set([diffusionA,diffusionB,timeStep],4);
  const params=buffer(32,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST,values),readback=buffer(length,GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST);
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass(),groups=new Map();
  const ids=new Map(resources.map((b,i)=>[b,i]));
  function dispatch(name,input,other,out){const key=[ids.get(input),ids.get(other),ids.get(out)].join(':');let group=groups.get(key);if(!group){group=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:input}},{binding:1,resource:{buffer:other}},{binding:2,resource:{buffer:out}},{binding:3,resource:{buffer:params}}]});groups.set(key,group);}pass.setPipeline(pipelines[name]);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(n/8),Math.ceil(n/8));}
  function project(iterations){dispatch('divergence',a,a,pa);for(let k=0;k<iterations;k++)for(let parity=0;parity<2;parity++){dispatch('pressure'+parity,pa,pa,pb);[pa,pb]=[pb,pa];}dispatch('project',a,pa,b);[a,b]=[b,a];}
  if(kind==='reaction'){for(let t=0;t<steps;t++){dispatch('reaction',a,feedBuffer,b);[a,b]=[b,a];}}
  else{project(80);for(let t=0;t<steps;t++){dispatch('advect',a,a,b);[a,b]=[b,a];const original=a;let previous=a;for(let k=0;k<6;k++){const target=k%2?c:b;dispatch('diffuse',previous,original,target);previous=target;}a=c;c=original;project(35);dispatch('dye',a,a,b);[a,b]=[b,a];}project(100);}
  pass.end();encoder.copyBufferToBuffer(a,0,readback,0,length);device.queue.submit([encoder.finish()]);
  scopeOpen=false;const validation=await device.popErrorScope();if(validation)throw new Error(validation.message);
  await withDeadline(readback.mapAsync(GPUMapMode.READ),'GPU readback',()=>device.destroy());const result=new Float32Array(readback.getMappedRange()).slice();readback.unmap();if(!result.every(Number.isFinite))throw new Error('Nonfinite compute result');
  stats.backend='webgpu';stats[kind]++;return result;
 }catch(error){disabled=true;stats.backend='cpu';stats.error=String(error.message??error);console.warn('GPU simulation fell back to CPU:',stats.error);return null;}
 finally{if(scopeOpen)await gpu.device.popErrorScope().catch(()=>{});for(const b of resources)b.destroy();}
}
