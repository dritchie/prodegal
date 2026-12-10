import {finishPreviewTransaction,clearRetainedPreviews,retainedPreviewDiagnostics} from './gpu-preview-cache.js?v=warp-distance-1';
import {GpuBundleCache} from './gpu-cache.js?v=warp-distance-1';
// A worker-local WebGL2 compute backend. CPU code remains the reference/fallback.
// Float targets, nearest texel access, explicit bilinear sampling and no blending.
let enabled=false,backend=null,failed=false,depth=0;
const stats={backend:'cpu',calls:{},milliseconds:{},error:null,uploads:0,readbacks:0,draws:0,uploadBytes:0,readbackBytes:0};
export function configureGpu(value=true){enabled=value;if(!value&&!depth){backend?.cache.clear();clearRetainedPreviews(backend);}}
export function clearGpuCache(){if(depth)throw new Error('Clear GPU cache only between renders');backend?.cache.clear();clearRetainedPreviews(backend);}
export function gpuAvailable(){return enabled&&!failed&&typeof OffscreenCanvas!=='undefined';}
export function gpuDiagnostics(){return {...stats,calls:{...stats.calls},milliseconds:{...stats.milliseconds},previewCache:retainedPreviewDiagnostics(),parentCache:backend?.cache.diagnostics()??null};}
const vertex=`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}`;
export const sampling=`
ivec2 wrap(ivec2 p,ivec2 n){return (p%n+n)%n;}
vec4 at(sampler2D a,ivec2 p){return texelFetch(a,wrap(p,textureSize(a,0)),0);}
vec4 sampleClamped(sampler2D a,vec2 p);
vec4 sampleGrid(sampler2D a,vec2 p){vec2 f=fract(p);ivec2 q=ivec2(floor(p));return mix(mix(at(a,q),at(a,q+ivec2(1,0)),f.x),mix(at(a,q+ivec2(0,1)),at(a,q+ivec2(1,1)),f.x),f.y);}
vec4 boundaryTexel(sampler2D a,ivec2 q,float mode){
 ivec2 n=textureSize(a,0);
 if(mode<.5)return at(a,q);
 if(mode>1.5)q=clamp(q,ivec2(0),n-1);
 else {q=wrap(q,n*2);q=min(q,n*2-1-q);}
 return texelFetch(a,q,0);
}
vec4 sampleBoundary(sampler2D a,vec2 p,float mode){
 vec2 f=fract(p);ivec2 q=ivec2(floor(p));
 return mix(mix(boundaryTexel(a,q,mode),boundaryTexel(a,q+ivec2(1,0),mode),f.x),mix(boundaryTexel(a,q+ivec2(0,1),mode),boundaryTexel(a,q+ivec2(1,1),mode),f.x),f.y);
}
vec4 sampleClamped(sampler2D a,vec2 p){return sampleGrid(a,clamp(p,vec2(0),vec2(textureSize(a,0))-1.));}
`;
class Compute {
 constructor(){
  const canvas=new OffscreenCanvas(1,1),gl=canvas.getContext('webgl2',{antialias:false,depth:false,stencil:false,alpha:false,preserveDrawingBuffer:false});
  if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw new Error('Floating-point WebGL2 unavailable');
  this.gl=gl;this.programs=new Map();this.targets=new Set();this.pins=new Map();this.cache=new GpuBundleCache(this);this.pool=[];this.poolBytes=0;this.framebuffer=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);gl.disable(gl.DITHER);gl.disable(gl.BLEND);
  canvas.addEventListener('webglcontextlost',()=>{failed=true;stats.backend='cpu';stats.error='GPU context lost; using CPU';this.cache.clear();clearRetainedPreviews(this);this.release();});
 }
 program(body,vertexSource=vertex){
  const gl=this.gl,key=body+vertexSource;if(this.programs.has(key))return this.programs.get(key);
  const compile=(kind,source)=>{const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(message);}return s;};
  const vs=compile(gl.VERTEX_SHADER,vertexSource),fs=compile(gl.FRAGMENT_SHADER,`#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;out vec4 result;\n${sampling}\n${body}`),p=gl.createProgram();
  gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const message=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw new Error(message);}
  const value={p,uniforms:new Map()};this.programs.set(key,value);return value;
 }
 texture(n,data=null,bytes=false,scalar=false){
  const gl=this.gl;if(n>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw new Error('GPU texture limit exceeded');
  const index=this.pool.findIndex(t=>t.n===n&&!!t.bytes===bytes&&!!t.scalar===scalar);let t;if(index>=0){t=this.pool.splice(index,1)[0];this.poolBytes-=n*n*(bytes||scalar?4:16);this.targets.add(t);gl.bindTexture(gl.TEXTURE_2D,t.texture);if(data)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,n,n,scalar?gl.RED:gl.RGBA,bytes?gl.UNSIGNED_BYTE:gl.FLOAT,data);return t;}t={texture:gl.createTexture(),n,bytes,scalar};this.targets.add(t);gl.bindTexture(gl.TEXTURE_2D,t.texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,bytes?gl.RGBA8:scalar?gl.R32F:gl.RGBA32F,n,n,0,scalar?gl.RED:gl.RGBA,bytes?gl.UNSIGNED_BYTE:gl.FLOAT,data);return t;
 }
 scalar(n,data=null){return this.texture(n,data,false,true);}
 upload(a,n,channels=1){if(a?.texture){if(!this.targets.has(a))throw new Error('Expired GPU field');return a;}stats.uploads++;stats.uploadBytes+=n*n*(channels===1?4:16);if(channels===1)return this.scalar(n,a);const data=new Float32Array(n*n*4);for(let i=0;i<n*n;i++)for(let c=0;c<channels;c++)data[i*4+c]=a[i*channels+c];return this.texture(n,data);}
 draw(body,out,textures={},uniforms={},options={}){stats.draws++;
  const gl=this.gl,p=this.program(body,options.vertex);gl.useProgram(p.p);gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out.texture,0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,options.depth??null);
  if(!out.checked){if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('GPU framebuffer incomplete');out.checked=true;}
  if(options.depth){gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);}else gl.disable(gl.DEPTH_TEST);
  if(options.blend){gl.enable(gl.BLEND);gl.blendEquation(options.blend==='max'?gl.MAX:gl.FUNC_ADD);if(options.blend==='over')gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);else gl.blendFuncSeparate(gl.ONE,options.blend==='add'||options.blend==='max'?gl.ONE:gl.ZERO,gl.ONE,gl.ONE);}else gl.disable(gl.BLEND);
  if(options.clear){gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|(options.depth?gl.DEPTH_BUFFER_BIT:0));}
  gl.viewport(0,0,out.n,out.n);
  const location=name=>{if(!p.uniforms.has(name))p.uniforms.set(name,gl.getUniformLocation(p.p,name));return p.uniforms.get(name);};
  let unit=0;for(const [name,t] of Object.entries(textures)){if(t===out)throw new Error('GPU texture feedback');gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t.texture);gl.uniform1i(location(name),unit++);}
  for(const [name,value] of Object.entries(uniforms)){const loc=location(name);if(Array.isArray(value))gl[`uniform${value.length}fv`](loc,value);else gl.uniform1f(loc,value);}
  if(options.instances!==undefined)gl.drawArraysInstanced(options.points?gl.POINTS:gl.TRIANGLES,0,options.points?1:6,options.instances);else gl.drawArrays(options.points?gl.POINTS:gl.TRIANGLES,0,options.vertices??3);
 }
 read(t,channels=4){if(channels===1){
  // Pack consecutive scalar texels into RGBA. RGBA/FLOAT readPixels is portable,
  // and this transfers ~4 bytes per input texel without a CPU unpacking loop.
  const packed=this.texture(Math.ceil(t.n/2));this.draw(`uniform sampler2D source;uniform float width;void main(){int n=textureSize(source,0).x,k=(int(gl_FragCoord.y)*int(width)+int(gl_FragCoord.x))*4;vec4 values=vec4(0);for(int c=0;c<4;c++){int i=k+c;if(i<n*n)values[c]=texelFetch(source,ivec2(i%n,i/n),0).r;}result=values;}`,packed,{source:t},{width:packed.n});try{return this.read(packed).subarray(0,t.n*t.n);}finally{this.free(packed);}
 }if(t.scalar){const rgba=this.texture(t.n);this.draw('uniform sampler2D source;void main(){result=at(source,ivec2(gl_FragCoord.xy));}',rgba,{source:t});try{return this.read(rgba,channels);}finally{this.free(rgba);}}stats.readbacks++;stats.readbackBytes+=t.n*t.n*16;const gl=this.gl,data=new Float32Array(t.n*t.n*4);gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.texture,0);gl.readPixels(0,0,t.n,t.n,gl.RGBA,gl.FLOAT,data);if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw new Error('GPU readback failed');if(!data.every(Number.isFinite))throw new Error('Nonfinite GPU result');if(channels===4)return data;const out=new Float32Array(t.n*t.n*channels);for(let i=0;i<t.n*t.n;i++)for(let c=0;c<channels;c++)out[i*channels+c]=data[i*4+c];return out;}
 readBytes(t){const gl=this.gl,out=this.texture(t.n,null,true);this.draw('uniform sampler2D source;void main(){result=vec4(clamp(at(source,ivec2(gl_FragCoord.xy)).rgb,0.,1.),1.);}',out,{source:t});const pixels=new Uint8ClampedArray(t.n*t.n*4);gl.readPixels(0,0,t.n,t.n,gl.RGBA,gl.UNSIGNED_BYTE,pixels);stats.readbacks++;stats.readbackBytes+=pixels.byteLength;if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw new Error('GPU byte readback failed');this.free(out);return pixels;}
 pin(t){if(!this.targets.has(t))throw new Error('Cannot pin expired GPU texture');this.pins.set(t,(this.pins.get(t)??0)+1);}
 unpin(t){const count=this.pins.get(t);if(!count)return;if(count>1)this.pins.set(t,count-1);else{this.pins.delete(t);this.free(t);}}
 free(t){if(this.pins.has(t)||!this.targets.delete(t))return;const bytes=t.n*t.n*(t.bytes||t.scalar?4:16);if(this.poolBytes+bytes<=32*1024*1024){this.pool.push(t);this.poolBytes+=bytes;}else this.gl.deleteTexture(t.texture);}
 release(){for(const t of [...this.targets])this.free(t);}
}
export function gpuRun(name,compute){
 if(!enabled||failed||typeof OffscreenCanvas==='undefined')return null;
 const nested=depth++>0,start=performance.now();try{backend??=new Compute();const result=compute(backend);stats.backend='webgl2';stats.calls[name]=(stats.calls[name]??0)+1;stats.milliseconds[name]=(stats.milliseconds[name]??0)+performance.now()-start;return result;}
 catch(error){if(nested)throw error;backend?.cache.clear();clearRetainedPreviews(backend);failed=true;stats.backend='cpu';stats.error=name+': '+String(error.message??error);console.warn('GPU renderer fell back to CPU:',stats.error);return null;}
 finally{if(--depth===0){finishPreviewTransaction(backend);if(!enabled)backend?.cache.clear();backend?.release();}}
}

// Synchronous reference calculations must not inherit backend arithmetic or clear live GPU caches.
export function withCpuRendering(compute){const previous=enabled;enabled=false;try{return compute();}finally{enabled=previous;}}
