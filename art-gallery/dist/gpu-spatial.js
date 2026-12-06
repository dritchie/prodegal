import {gpuRun} from './gpu.js?v=gpu-5c';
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
function uniforms(s,n){return {mode:['mirrorX','mirrorY','mirrorXY','tile','brick','glide','rotate','dihedral'].indexOf(s.mode),copies:Math.max(2,Math.min(12,Math.round(s.count??4))),rows:Math.max(2,Math.min(12,Math.round(s.rows??s.count??4))),angle:s.angle??0,size:n};}
export function gpuTransformScalar(src,n,s){if(!s||n<384)return null;return gpuRun('symmetry',gpu=>{const source=gpu.upload(src,n),out=gpu.texture(n);gpu.draw(scalarShader,out,{source},uniforms(s,n));return gpu.read(out,1);});}
export function gpuTransformImage(rgb,alpha,n,s,alternate){if(!s||n<192)return null;return gpuRun('imageSymmetry',gpu=>{
 const data=new Float32Array(n*n*4);for(let i=0;i<n*n;i++){for(let c=0;c<3;c++)data[i*4+c]=rgb[i*3+c];data[i*4+3]=alpha?.[i]??0;}
 const source=gpu.texture(n,data),other=alternate?gpu.upload(alternate,n,3):source,out=gpu.texture(n);gpu.draw(imageShader,out,{source,alternate:other},{...uniforms(s,n),useAlternate:s.variation==='alternate'?1:0,contrast:s.contrast??1,material:['none','invert','ink','glow'].indexOf(s.material??'none')});
 const pixels=gpu.read(out),result=new Float32Array(rgb.length),coverage=alpha?new Float32Array(alpha.length):null;for(let i=0;i<n*n;i++){for(let c=0;c<3;c++)result[i*3+c]=pixels[i*4+c];if(coverage)coverage[i]=pixels[i*4+3];}return {rgb:result,alpha:coverage};
});}

const recolorShader=`uniform sampler2D source;uniform vec3 c0,c1,c2,c3,c4;void main(){vec4 v=at(source,ivec2(gl_FragCoord.xy));float t=clamp(dot(v.rgb,vec3(.2126,.7152,.0722))*4.,0.,3.999);int i=int(floor(t));vec3 a=i==0?c0:i==1?c1:i==2?c2:c3,b=i==0?c1:i==1?c2:i==2?c3:c4;result=vec4(mix(a,b,fract(t)),v.a);}`;
export function textureSymmetry(gpu,source,s,palette=null){if(!s)return source;const n=source.n,out=gpu.texture(n);let other=source;
 if(palette&&s.variation==='alternate'){other=gpu.texture(n);gpu.draw(recolorShader,other,{source},{c0:palette[0],c1:palette[1],c2:palette[2],c3:palette[3],c4:palette[4]});}
 gpu.draw(palette?imageShader:scalarShader,out,{source,alternate:other},{...uniforms(s,n),useAlternate:palette&&s.variation==='alternate'?1:0,contrast:s.contrast??1,material:['none','invert','ink','glow'].indexOf(s.material??'none')});if(other!==source)gpu.free(other);return out;
}
