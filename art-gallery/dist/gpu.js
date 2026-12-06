// A worker-local WebGL2 compute backend. CPU code remains the reference/fallback.
// Float targets, nearest texel access, explicit bilinear sampling and no blending.
let enabled=false,backend=null,failed=false,depth=0;
const stats={backend:'cpu',calls:{},milliseconds:{},error:null,uploads:0,readbacks:0,uploadBytes:0,readbackBytes:0};
export function configureGpu(value=true){enabled=value;}
export function gpuDiagnostics(){return {...stats,calls:{...stats.calls},milliseconds:{...stats.milliseconds}};}
const vertex=`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}`;
export const sampling=`
ivec2 wrap(ivec2 p,ivec2 n){return (p%n+n)%n;}
vec4 at(sampler2D a,ivec2 p){return texelFetch(a,wrap(p,textureSize(a,0)),0);}
vec4 sampleGrid(sampler2D a,vec2 p){vec2 f=fract(p);ivec2 q=ivec2(floor(p));return mix(mix(at(a,q),at(a,q+ivec2(1,0)),f.x),mix(at(a,q+ivec2(0,1)),at(a,q+ivec2(1,1)),f.x),f.y);}
`;
class Compute {
 constructor(){
  const canvas=new OffscreenCanvas(1,1),gl=canvas.getContext('webgl2',{antialias:false,depth:false,stencil:false,alpha:false,preserveDrawingBuffer:false});
  if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw new Error('Floating-point WebGL2 unavailable');
  this.gl=gl;this.programs=new Map();this.targets=new Set();this.pool=[];this.poolBytes=0;this.framebuffer=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);gl.disable(gl.DITHER);gl.disable(gl.BLEND);
  canvas.addEventListener('webglcontextlost',()=>{failed=true;stats.backend='cpu';stats.error='GPU context lost; using CPU';});
 }
 program(body){
  const gl=this.gl;if(this.programs.has(body))return this.programs.get(body);
  const compile=(kind,source)=>{const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(message);}return s;};
  const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,`#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;out vec4 result;\n${sampling}\n${body}`),p=gl.createProgram();
  gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const message=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw new Error(message);}
  const value={p,uniforms:new Map()};this.programs.set(body,value);return value;
 }
 texture(n,data=null){
  const gl=this.gl;if(n>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw new Error('GPU texture limit exceeded');
  const index=this.pool.findIndex(t=>t.n===n);let t;if(index>=0){t=this.pool.splice(index,1)[0];this.poolBytes-=n*n*16;this.targets.add(t);gl.bindTexture(gl.TEXTURE_2D,t.texture);if(data)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,n,n,gl.RGBA,gl.FLOAT,data);return t;}t={texture:gl.createTexture(),n};this.targets.add(t);gl.bindTexture(gl.TEXTURE_2D,t.texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,n,n,0,gl.RGBA,gl.FLOAT,data);return t;
 }
 upload(a,n,channels=1){if(a?.texture){if(!this.targets.has(a))throw new Error('Expired GPU field');return a;}stats.uploads++;stats.uploadBytes+=n*n*4*4;const data=new Float32Array(n*n*4);for(let i=0;i<n*n;i++)for(let c=0;c<channels;c++)data[i*4+c]=a[i*channels+c];return this.texture(n,data);}
 draw(body,out,textures={},uniforms={}){
  const gl=this.gl,p=this.program(body);gl.useProgram(p.p);gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out.texture,0);
  if(!out.checked){if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('GPU framebuffer incomplete');out.checked=true;}
  gl.viewport(0,0,out.n,out.n);
  const location=name=>{if(!p.uniforms.has(name))p.uniforms.set(name,gl.getUniformLocation(p.p,name));return p.uniforms.get(name);};
  let unit=0;for(const [name,t] of Object.entries(textures)){if(t===out)throw new Error('GPU texture feedback');gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t.texture);gl.uniform1i(location(name),unit++);}
  for(const [name,value] of Object.entries(uniforms)){const loc=location(name);if(Array.isArray(value))gl[`uniform${value.length}fv`](loc,value);else gl.uniform1f(loc,value);}
  gl.drawArrays(gl.TRIANGLES,0,3);
 }
 read(t,channels=4){stats.readbacks++;stats.readbackBytes+=t.n*t.n*16;const gl=this.gl,data=new Float32Array(t.n*t.n*4);gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.texture,0);gl.readPixels(0,0,t.n,t.n,gl.RGBA,gl.FLOAT,data);if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw new Error('GPU readback failed');if(!data.every(Number.isFinite))throw new Error('Nonfinite GPU result');if(channels===4)return data;const out=new Float32Array(t.n*t.n*channels);for(let i=0;i<t.n*t.n;i++)for(let c=0;c<channels;c++)out[i*channels+c]=data[i*4+c];return out;}
 free(t){if(!this.targets.delete(t))return;const bytes=t.n*t.n*16;if(this.poolBytes+bytes<=32*1024*1024){this.pool.push(t);this.poolBytes+=bytes;}else this.gl.deleteTexture(t.texture);}
 release(){for(const t of [...this.targets])this.free(t);}
}
export function gpuRun(name,compute){
 if(!enabled||failed||typeof OffscreenCanvas==='undefined')return null;
 const nested=depth++>0,start=performance.now();try{backend??=new Compute();const result=compute(backend);stats.backend='webgl2';stats.calls[name]=(stats.calls[name]??0)+1;stats.milliseconds[name]=(stats.milliseconds[name]??0)+performance.now()-start;return result;}
 catch(error){if(nested)throw error;failed=true;stats.backend='cpu';stats.error=name+': '+String(error.message??error);console.warn('GPU renderer fell back to CPU:',stats.error);return null;}
 finally{if(--depth===0)backend?.release();}
}
