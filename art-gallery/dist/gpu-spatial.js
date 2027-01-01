import {rgbColors} from './color-harmony.js';
import {textureSpatial,textureSpatialVectors} from './gpu-spatial-transforms.js?v=warp-distance-1';
import {isStructured} from './spatial-transforms.js?v=warp-distance-1';
import {gpuRun} from './gpu.js?v=warp-distance-1';
const mapping=`uniform float mode,copies,rows,angle;
vec3 mapped(vec2 uv){float co=cos(angle),si=sin(angle);vec2 p=vec2(co*uv.x+si*uv.y,-si*uv.x+co*uv.y);float cell=0.;
if(mode==0.||mode==2.){cell+=p.x<0.?1.:0.;p.x=abs(p.x)*2.-.5;}
if(mode==1.||mode==2.){cell+=p.y<0.?1.:0.;p.y=abs(p.y)*2.-.5;}
if(mode>=3.&&mode<=5.){float row=floor((p.y+.5)*rows),shift=mode==4.?mod(row,2.)*.5:0.,col=floor((p.x+.5)*copies+shift);p=vec2(mod((p.x+.5)*copies+shift,1.)-.5,mod((p.y+.5)*rows,1.)-.5);cell=col+row;if(mode==5.&&mod(col,2.)!=0.)p.y=-p.y;}
if(mode>=6.){float sector=6.283185307179586/copies,theta=dot(p,p)==0.?0.:atan(p.y,p.x),k=floor((theta+sector*.5)/sector+1.e-6),rot=k*sector,cc=cos(rot),ss=sin(rot);p=vec2(cc*p.x+ss*p.y,-ss*p.x+cc*p.y);cell=k;if(mode==7.){if(p.y<0.){p.y=-p.y;cell=k*2.+1.;}else cell=k*2.;}}
return vec3(p,mod(cell,2.));}
vec4 readClamped(sampler2D src,vec2 uv){vec2 n=vec2(textureSize(src,0)),p=clamp((uv+.5)*n-.5,vec2(0),n-1.);ivec2 q=ivec2(floor(p)),nn=ivec2(n)-1;vec2 f=fract(p);return mix(mix(texelFetch(src,q,0),texelFetch(src,min(nn,q+ivec2(1,0)),0),f.x),mix(texelFetch(src,min(nn,q+ivec2(0,1)),0),texelFetch(src,min(nn,q+ivec2(1,1)),0),f.x),f.y);}
`;
const imageShader=mapping+`uniform sampler2D source,alternate;uniform float useAlternate,contrast,material,size;
void main(){vec3 p=mapped((gl_FragCoord.xy-size*.5)/size);vec4 v=readClamped(source,p.xy);if(useAlternate>.5&&p.z>.5){vec3 c=readClamped(alternate,p.xy).rgb;c=clamp((c-.5)*contrast+.5,0.,1.);if(material==1.)c=1.-c;else if(material==2.)c=floor(c*5.)/4.;else if(material==3.)c=sqrt(max(vec3(0),c));v.rgb=c;}result=v;}`;
const scalarShader=mapping+`uniform sampler2D source;uniform float size;void main(){result=readClamped(source,mapped((gl_FragCoord.xy-size*.5)/size).xy);}`;
// Match the optional scalar boundary in transformScalar without a second pass.
const reflectedScalar=mapping+`uniform sampler2D source;uniform float size;
void main(){
 vec2 p=mapped((gl_FragCoord.xy-size*.5)/size).xy;
 result=readClamped(source,clamp(p,-.5,.5)*2.-p);
}`;
const scalarFor=s=>s.scalarBoundary==='mirror'&&['mirrorX','mirrorY','mirrorXY'].includes(s.mode)?reflectedScalar:scalarShader;
function uniforms(s,n){return {mode:['mirrorX','mirrorY','mirrorXY','tile','brick','glide','rotate','dihedral'].indexOf(s.mode),copies:Math.max(2,Math.min(12,Math.round(s.count??4))),rows:Math.max(2,Math.min(12,Math.round(s.rows??s.count??4))),angle:s.angle??0,size:n};}
export function gpuTransformScalar(src,n,s){if(!s||n<192)return null;if(isStructured(s))return gpuRun('spatialScalar',gpu=>gpu.read(textureSymmetry(gpu,gpu.upload(src,n),s),1));if(n<384)return null;return gpuRun('symmetry',gpu=>{const source=gpu.upload(src,n),out=gpu.texture(n);gpu.draw(scalarFor(s),out,{source},uniforms(s,n));return gpu.read(out,1);});}
export function gpuTransformImage(rgb,alpha,n,s,alternate){if(!s||n<192)return null;return gpuRun('imageSymmetry',gpu=>{
 const data=new Float32Array(n*n*4);for(let i=0;i<n*n;i++){for(let c=0;c<3;c++)data[i*4+c]=rgb[i*3+c];data[i*4+3]=alpha?.[i]??0;}
 const source=gpu.texture(n,data);if(isStructured(s)){const pixels=gpu.read(textureSymmetry(gpu,source,s)),result=new Float32Array(rgb.length),coverage=alpha?new Float32Array(alpha.length):null;for(let i=0;i<n*n;i++){for(let c=0;c<3;c++)result[i*3+c]=pixels[i*4+c];if(coverage)coverage[i]=pixels[i*4+3];}return {rgb:result,alpha:coverage};}const other=alternate?gpu.upload(alternate,n,3):source,out=gpu.texture(n);gpu.draw(imageShader,out,{source,alternate:other},{...uniforms(s,n),useAlternate:s.variation==='alternate'?1:0,contrast:s.contrast??1,material:['none','invert','ink','glow'].indexOf(s.material??'none')});
 const pixels=gpu.read(out),result=new Float32Array(rgb.length),coverage=alpha?new Float32Array(alpha.length):null;for(let i=0;i<n*n;i++){for(let c=0;c<3;c++)result[i*3+c]=pixels[i*4+c];if(coverage)coverage[i]=pixels[i*4+3];}return {rgb:result,alpha:coverage};
});}

const recolorShader=`uniform sampler2D source;uniform vec3 c0,c1,c2,c3,c4;void main(){vec4 v=at(source,ivec2(gl_FragCoord.xy));float t=clamp(dot(v.rgb,vec3(.2126,.7152,.0722))*4.,0.,3.999);int i=int(floor(t));vec3 a=i==0?c0:i==1?c1:i==2?c2:c3,b=i==0?c1:i==1?c2:i==2?c3:c4;result=vec4(mix(a,b,fract(t)),v.a);}`;
export function textureSymmetry(gpu,source,s,palette=null){if(!s)return source;if(s.mode==='sequence'){let out=source;for(const step of s.steps){const next=textureSymmetry(gpu,out,step,palette);if(out!==source&&out!==next)gpu.free(out);out=next;}return out;}if(isStructured(s))return textureSpatial(gpu,source,s);if(typeof palette==='function')palette=palette(s);if(s.colors&&palette)palette=rgbColors(s.colors);const n=source.n,out=source.scalar&&!palette?gpu.scalar(n):gpu.texture(n);let other=source;
 if(palette&&s.variation==='alternate'){other=gpu.texture(n);gpu.draw(recolorShader,other,{source},{c0:palette[0],c1:palette[1],c2:palette[2],c3:palette[3],c4:palette[4]});}
 gpu.draw(palette?imageShader:scalarFor(s),out,{source,alternate:other},{...uniforms(s,n),useAlternate:palette&&s.variation==='alternate'?1:0,contrast:s.contrast??1,material:['none','invert','ink','glow'].indexOf(s.material??'none')});if(other!==source)gpu.free(other);return out;
}

// Transport both components with the inverse coordinate Jacobian, matching
// mapSpace. Keep fields resident; splitting RG into scalar targets costs no CPU transfer.
const vectorShader=mapping+`uniform sampler2D velocityU,velocityV;uniform float size;
void main(){vec2 uv=(gl_FragCoord.xy-size*.5)/size;float co=cos(angle),si=sin(angle);vec2 p=vec2(co*uv.x+si*uv.y,-si*uv.x+co*uv.y);float a=1.,b=0.,c=0.,d=1.;
if(mode==0.||mode==2.){a=p.x<0.?-.5:.5;p.x=abs(p.x)*2.-.5;}
if(mode==1.||mode==2.){d=p.y<0.?-.5:.5;p.y=abs(p.y)*2.-.5;}
if(mode>=3.&&mode<=5.){float row=floor((p.y+.5)*rows),shift=mode==4.?mod(row,2.)*.5:0.,col=floor((p.x+.5)*copies+shift);p=vec2(mod((p.x+.5)*copies+shift,1.)-.5,mod((p.y+.5)*rows,1.)-.5);a=1./copies;d=1./rows;if(mode==5.&&mod(col,2.)!=0.){p.y=-p.y;d=-d;}}
if(mode>=6.){float sector=6.283185307179586/copies,theta=dot(p,p)==0.?0.:atan(p.y,p.x),k=floor((theta+sector*.5)/sector+1.e-6),rot=k*sector,cc=cos(rot),ss=sin(rot);p=vec2(cc*p.x+ss*p.y,-ss*p.x+cc*p.y);a=cc;b=-ss;c=ss;d=cc;if(mode==7.&&p.y<0.){p.y=-p.y;b=-b;d=-d;}}
vec2 v=vec2(readClamped(velocityU,p).r,readClamped(velocityV,p).r);result=vec4((co*a-si*c)*v.x+(co*b-si*d)*v.y,(si*a+co*c)*v.x+(si*b+co*d)*v.y,0,0);}`;

// Floating-point sector/side choices are discontinuous at seams. Compute only
// a narrow set of seam coordinates/Jacobians in CPU precision, then patch their
// GPU samples without reading either velocity field back to JavaScript.
const seamCache=new Map();let seamBytes=0;
function vectorSeams(n,s,mapSpace){const count=Math.max(2,Math.min(12,Math.round(s.count??4))),rows=Math.max(2,Math.min(12,Math.round(s.rows??count))),angle=s.angle??0,key=JSON.stringify([n,s.mode,count,rows,angle]);if(seamCache.has(key)){const hit=seamCache.get(key);seamCache.delete(key);seamCache.set(key,hit);return hit;}
 const points=new Set(),co=Math.cos(angle),si=Math.sin(angle),center=(n-1)*.5;
 function line(u,v,dx,dy){const ox=u*n+center,oy=v*n+center;if(Math.abs(dx)>=Math.abs(dy)){for(let x=0;x<n;x++){const y=Math.round(oy+(x-ox)*dy/dx);for(let d=-1;d<=1;d++)if(y+d>=0&&y+d<n)points.add((y+d)*n+x);}}else for(let y=0;y<n;y++){const x=Math.round(ox+(y-oy)*dx/dy);for(let d=-1;d<=1;d++)if(x+d>=0&&x+d<n)points.add(y*n+x+d);}}
 if(['rotate','dihedral'].includes(s.mode)){for(let k=0;k<count*2;k++){const theta=angle+k*Math.PI/count;line(0,0,Math.cos(theta),Math.sin(theta));}}
 else if(['tile','brick','glide'].includes(s.mode)){for(let k=-count*2;k<=count*4;k++){const t=k/(count*2)-.5;line(co*t,si*t,-si,co);}for(let k=-rows;k<=rows*2;k++){const t=k/rows-.5;line(-si*t,co*t,co,si);}}
 else{if(s.mode==='mirrorX'||s.mode==='mirrorXY')line(0,0,-si,co);if(s.mode==='mirrorY'||s.mode==='mirrorXY')line(0,0,co,si);}
 const width=Math.max(1,Math.ceil(Math.sqrt(points.size))),position=new Float32Array(width*width*4),matrix=new Float32Array(position.length);let j=0;for(const i of points){const x=i%n,y=Math.floor(i/n),p=mapSpace((x+.5)/n-.5,(y+.5)/n-.5,s);position.set([x,y,p.u,p.v],j*4);matrix.set([p.a,p.b,p.c,p.d],j*4);j++;}const result={width,position,matrix,count:j,bytes:position.byteLength+matrix.byteLength};seamCache.set(key,result);seamBytes+=result.bytes;while(seamCache.size>12||seamBytes>16*1024*1024){const oldest=seamCache.keys().next().value;seamBytes-=seamCache.get(oldest).bytes;seamCache.delete(oldest);}return result;
}
const seamVertex=`#version 300 es
precision highp float;precision highp int;uniform sampler2D positions,matrices;uniform float size;out vec2 uv;out vec4 jacobian;void main(){int n=textureSize(positions,0).x;ivec2 q=ivec2(gl_VertexID%n,gl_VertexID/n);vec4 p=texelFetch(positions,q,0);uv=p.zw;jacobian=texelFetch(matrices,q,0);gl_Position=vec4((p.xy+.5)/size*2.-1.,0,1);gl_PointSize=1.;}`;
const seamShader=mapping+`uniform sampler2D velocityU,velocityV;in vec2 uv;in vec4 jacobian;void main(){vec2 v=vec2(readClamped(velocityU,uv).r,readClamped(velocityV,uv).r);result=vec4(dot(jacobian.xy,v),dot(jacobian.zw,v),0,0);}`;
export function textureVectors(gpu,u,v,s,mapSpace){if(!s)return {u,v};if(s.mode==='sequence'){let out={u,v};for(const step of s.steps){const next=textureVectors(gpu,out.u,out.v,step,mapSpace);if(out.u!==u)gpu.free(out.u);if(out.v!==v)gpu.free(out.v);out=next;}return out;}if(isStructured(s))return textureSpatialVectors(gpu,u,v,s);const n=u.n,packed=gpu.texture(n),outU=gpu.scalar(n),outV=gpu.scalar(n);gpu.draw(vectorShader,packed,{velocityU:u,velocityV:v},uniforms(s,n));
 const seams=vectorSeams(n,s,mapSpace),positions=gpu.upload(seams.position,seams.width,4),matrices=gpu.upload(seams.matrix,seams.width,4);gpu.draw(seamShader,packed,{velocityU:u,velocityV:v,positions,matrices},{size:n},{vertex:seamVertex,points:true,vertices:seams.count});gpu.free(positions);gpu.free(matrices);
 for(const [out,component] of [[outU,'r'],[outV,'g']])gpu.draw(`uniform sampler2D source;void main(){result=vec4(at(source,ivec2(gl_FragCoord.xy)).${component},0,0,0);}`,out,{source:packed});gpu.free(packed);return {u:outU,v:outV};}

export function gpuTransformVectors(u,v,n,s){if(n<192)return null;return gpuRun('spatialVectors',gpu=>{const out=textureSpatialVectors(gpu,gpu.upload(u,n),gpu.upload(v,n),s);return {u:gpu.read(out.u,1),v:gpu.read(out.v,1)};});}
