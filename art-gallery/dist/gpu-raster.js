import {geometryRasterSpec} from './structures.js?v=operation-controls-1';
import {gpuRun,gpuAvailable} from './gpu.js?v=operation-controls-1';
const vertex=`#version 300 es
precision highp float;precision highp int;uniform sampler2D stamps;uniform float size,edgeScale;flat out vec4 stamp;flat out vec4 color;
vec4 item(int i){int n=textureSize(stamps,0).x;return texelFetch(stamps,ivec2(i%n,i/n),0);}
void main(){stamp=item(gl_InstanceID*2);color=item(gl_InstanceID*2+1);vec2 corner=vec2((gl_VertexID==1||gl_VertexID==2||gl_VertexID==4)?1.:0.,(gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:0.);float reach=stamp.z+edgeScale*stamp.w*.5;vec2 lo=floor(stamp.xy-reach),hi=ceil(stamp.xy+reach)+1.;gl_Position=vec4(mix(lo,hi,corner)/size*2.-1.,0,1);}`;
const geometryShader=`uniform float edgeScale;flat in vec4 stamp;flat in vec4 color;void main(){float w=clamp((stamp.z+edgeScale*stamp.w*.5-length(floor(gl_FragCoord.xy)-stamp.xy))/(edgeScale*stamp.w),0.,1.);if(w<=0.)discard;gl_FragDepth=1.-w;result=vec4(color.r*w,0,0,0);}`;
const particleShader=`flat in vec4 stamp;flat in vec4 color;void main(){float a=max(0.,1.-length(floor(gl_FragCoord.xy)-stamp.xy)/stamp.z)*stamp.w;if(a<=0.)discard;result=vec4(color.rgb,a);}`;
export function rasterStamps(stamps,n,geometry=false,resident=false,edgeScale=1){if(n<192)return null;return gpuRun(geometry?'geometryRaster':'particleRaster',gpu=>{
 const gl=gpu.gl;if(!geometry&&!gl.getExtension('EXT_float_blend'))return null;
 const count=stamps.length/8,side=Math.max(1,Math.ceil(Math.sqrt(count*2))),data=new Float32Array(side*side*4);data.set(stamps);const input=gpu.texture(side,data),out=gpu.texture(n);let depth;
 try{if(geometry){depth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT32F,n,n);}
 gpu.draw(geometry?geometryShader:particleShader,out,{stamps:input},{size:n,edgeScale:geometry?edgeScale:0},{vertex,instances:count,depth,blend:!geometry,clear:true});gpu.free(input);
 if(!geometry){const normalized=gpu.texture(n);gpu.draw('uniform sampler2D source;void main(){vec4 v=at(source,ivec2(gl_FragCoord.xy));result=vec4(v.rgb,min(v.a,1.));}',normalized,{source:out});gpu.free(out);return resident?normalized:gpu.read(normalized);}
 return resident?out:gpu.read(out,1);
 }finally{gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,null);if(depth)gl.deleteRenderbuffer(depth);}
});}
export function gpuGeometry(model,n,channel='density',resident=false){
 if(!resident||!gpuAvailable()||n<768||channel==='orientation'||model.kind==='fracture'&&channel==='region')return null;
 const stamps=[];for(const s of model.segments){const dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1],{radius:rad,edgeScale,steps}=geometryRasterSpec(model,s,n),value=channel==='age'?s.age:channel==='region'?(s.region*.61803398875)%1:channel==='thickness'?Math.max(0,Math.min(1,s.width*100)):channel==='orientation'?Math.atan2(dy,dx)/(Math.PI*2)+.5:1;
 for(let j=0;j<=steps;j++)stamps.push((s.a[0]+dx*j/steps)*n,(s.a[1]+dy*j/steps)*n,rad,edgeScale,value,0,0,0);}
 return rasterStamps(stamps,n,true,true,1);
}
