// Specialized to graph15-v1. Addresses are in scalar elements.
// Workspace: residual 0, normalized 384, QKV 768, attention 1920,
// MLP hidden 2304, logits 3840. Cache is [layer, K/V, position, width].
function shader(fast) {
  // Clamp only the saturated tails of GELU. Metal tanh can overflow there.
  const products = [
    ['qkv','b.qkv',384,768,384,'v'],
    ['project','b.proj',1920,0,384,'a[row]+v'],
    ['expand','b.up',384,2304,384,'v*0.5*(1.+tanh(clamp(0.79788456*v*(1.+0.044715*v*v),-10.,10.)))'],
    ['contract','b.down',2304,0,1536,'a[row]+v'],
    ['logits','0u',384,3840,384,'v']
  ]
  return `
${fast?'enable subgroups;':''}
struct Params { pos:u32, token:u32 }
struct Block { base:u32, ln:u32, qkv:u32, proj:u32, ff:u32, up:u32, down:u32 }
@group(0) @binding(0) var<storage,read> w:array<vec2u>;
@group(0) @binding(1) var<storage,read_write> a:array<f32>;
@group(0) @binding(2) var<storage,read_write> cache:array<f32>;
@group(0) @binding(3) var<uniform> p:Params;
@group(0) @binding(4) var<uniform> b:Block;
var<workgroup> tmp:array<vec4f,128>;
var<workgroup> scores:array<f32,2560>;
fn weight(i:u32)->vec4f{
  let pair=w[i/4];
  return vec4f(unpack2x16float(pair.x),unpack2x16float(pair.y));
}
fn read4(i:u32)->vec4f{return vec4f(a[i],a[i+1],a[i+2],a[i+3]);}
fn kv(i:u32)->vec4f{return vec4f(cache[i],cache[i+1],cache[i+2],cache[i+3]);}
fn reduce(i:u32,x:vec4f,maximum:bool)->vec4f{
  tmp[i]=x;
  for(var n=64u;n>0;n/=2){
    workgroupBarrier();
    if(i<n){
      let y=tmp[i+n];
      tmp[i]=select(tmp[i]+y,max(tmp[i],y),maximum);
    }
  }
  workgroupBarrier();
  let result=tmp[0];
  workgroupBarrier();
  return result;
}
@compute @workgroup_size(96)
fn embed(@builtin(local_invocation_index) i:u32){
  let x=weight(p.token*384+i*4);
  for(var j=0u;j<4;j++){a[i*4+j]=x[j];}
}
fn norm(i:u32,start:u32){
  var x=vec4f(0.);
  if(i<96){x=read4(i*4);}
  let s=reduce(i,vec4f(dot(x,vec4f(1.)),dot(x,x),0.,0.),false)/384.;
  if(i<96){
    let k=start+i*4;
    let y=(x-s.x)*inverseSqrt(max(0.,s.y-s.x*s.x)+1e-5)*weight(k)+weight(k+384);
    for(var j=0u;j<4;j++){a[384+i*4+j]=y[j];}
  }
}
@compute @workgroup_size(128) fn ln(@builtin(local_invocation_index) i:u32){norm(i,b.ln);}
@compute @workgroup_size(128) fn ff(@builtin(local_invocation_index) i:u32){norm(i,b.ff);}
${products.map(([name,base,input,out,width,expr])=>`
@compute @workgroup_size(32,4)
fn ${name}(@builtin(local_invocation_id) id:vec3u,@builtin(global_invocation_id) g:vec3u){
  let row=g.y;
  var acc=0.;
  for(var k=id.x*4;k<${width}u;k+=128){
    acc+=dot(weight(${base}+row*${width}u+k),read4(${input}u+k));
  }
  ${fast?'let v=subgroupAdd(acc);':`
  let idx=id.y*32+id.x;
  tmp[idx].x=acc;
  for(var n=16u;n>0;n/=2){
    workgroupBarrier();
    if(id.x<n){tmp[idx].x+=tmp[idx+n].x;}
  }
  workgroupBarrier();
  let v=tmp[id.y*32].x;`}
  if(id.x==0){a[${out}u+row]=${expr};}
}`).join('')}
@compute @workgroup_size(192)
fn rotate(@builtin(local_invocation_index) i:u32){
  let j=i%32;
  let d=i/32*64+j;
  let theta=f32(p.pos)*pow(10000.,-f32(j)/32.);
  let c=cos(theta);
  let s=sin(theta);
  let q=768+d;
  let k=q+384;
  let dest=b.base+p.pos*384+d;
  let x=a[q];
  let y=a[q+32];
  a[q]=x*c-y*s;
  a[q+32]=x*s+y*c;
  cache[dest]=a[k]*c-a[k+32]*s;
  cache[dest+32]=a[k]*s+a[k+32]*c;
  cache[dest+983040]=a[k+384];
  cache[dest+983072]=a[k+416];
}
@compute @workgroup_size(128)
fn attend(@builtin(local_invocation_index) i:u32,@builtin(workgroup_id) group:vec3u){
  let h=group.x*64;
  var peak=-1e30;
  for(var t=i;t<=p.pos;t+=128){
    var score=0.;
    for(var j=0u;j<64;j+=4){
      score+=dot(read4(768+h+j),kv(b.base+t*384+h+j));
    }
    scores[t]=score*0.125;
    peak=max(peak,scores[t]);
  }
  let m=reduce(i,vec4f(peak),true).x;
  var sum=0.;
  for(var t=i;t<=p.pos;t+=128){
    scores[t]=exp(scores[t]-m);
    sum+=scores[t];
  }
  let total=reduce(i,vec4f(sum),false).x;
  let d=h+i%16*4;
  var value=vec4f(0.);
  for(var t=i/16;t<=p.pos;t+=8){
    value+=scores[t]*kv(b.base+983040+t*384+d);
  }
  tmp[i]=value;
  workgroupBarrier();
  if(i<16){
    for(var j=16u;j<128;j+=16){value+=tmp[i+j];}
    for(var j=0u;j<4;j++){a[1920+d+j]=value[j]/total;}
  }
}
`
}

export async function loadGPU(meta, bytes, portable=false) {
  const {width,heads,layers,context,vocab}=meta.config
  const w=meta.weights
  if(width!==384||heads!==6||layers!==8||context!==2560||vocab!==2048||w['embed.weight']!==0)
    throw Error('Unexpected transformer layout')
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter) throw Error('WebGPU unavailable. Try Chrome on localhost with hardware acceleration.')
  const info=adapter.info
  const fast=!portable && adapter.features.has('subgroups') && info.subgroupMinSize===32 && info.subgroupMaxSize===32
  const device=await adapter.requestDevice({requiredFeatures:fast?['subgroups']:[]})
  const module=device.createShaderModule({code:shader(fast)})
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
  if(errors.length) throw Error(errors.map(m=>m.lineNum+' '+m.message).join('\n'))
  const types=['read-only-storage','storage','storage','uniform','uniform']
  const layout=device.createBindGroupLayout({entries:types.map((type,binding)=>({
    binding,visibility:GPUShaderStage.COMPUTE,buffer:{type}
  }))})
  const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]})
  const pipes={}
  await Promise.all('embed ln qkv rotate attend project ff expand contract logits'.split(' ').map(async entryPoint=>{
    pipes[entryPoint]=await device.createComputePipelineAsync({layout:pipelineLayout,compute:{module,entryPoint}})
  }))
  const {STORAGE,UNIFORM,COPY_SRC,COPY_DST,MAP_READ}=GPUBufferUsage
  function buf(size,usage,data){
    const buffer=device.createBuffer({size,usage:usage|(data?COPY_DST:0)})
    if(data) device.queue.writeBuffer(buffer,0,data)
    return buffer
  }
  const params=buf(8,UNIFORM|COPY_DST), work=buf(5888*4,STORAGE|COPY_SRC), stage=buf(8192,MAP_READ|COPY_DST)
  const common=[buf(bytes.byteLength,STORAGE,bytes),work,buf(layers*2*context*width*4,STORAGE),params]
  const groups=Array.from({length:layers+1},(_,i)=>{
    const offsets=i===layers?[0,w['final.weight']]:[i*2*context*width,
      ...['ln','qkv','proj','ff.0','ff.1','ff.3'].map(key=>w['blocks.'+i+'.'+key+'.weight'])]
    const buffers=[...common,buf(32,UNIFORM,new Uint32Array(offsets))]
    return device.createBindGroup({layout,entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))})
  })
  async function step(pos,token){
    device.queue.writeBuffer(params,0,new Uint32Array([pos,token]))
    const enc=device.createCommandEncoder(), pass=enc.beginComputePass()
    function run(name,x=1,y=1){
      pass.setPipeline(pipes[name])
      pass.dispatchWorkgroups(x,y)
    }
    for(let i=0;i<layers;i++){
      pass.setBindGroup(0,groups[i])
      if(!i) run('embed')
      run('ln')
      run('qkv',1,288)
      run('rotate')
      run('attend',6)
      run('project',1,96)
      run('ff')
      run('expand',1,384)
      run('contract',1,96)
    }
    pass.setBindGroup(0,groups[layers])
    run('ln')
    run('logits',1,512)
    pass.end()
    enc.copyBufferToBuffer(work,3840*4,stage,0,8192)
    device.queue.submit([enc.finish()])
    await stage.mapAsync(GPUMapMode.READ)
    const scores=new Float32Array(stage.getMappedRange().slice(0))
    stage.unmap()
    return scores
  }
  return {step,adapter:[info.vendor,info.architecture,fast?'subgroups':'portable'].join(' ')}
}
