import {deformationSettings} from './operation-settings.js';
import {generatorSettings} from './generator-settings.js?v=unified-dispersion-1';
import {gpuRun} from './gpu.js?v=unified-dispersion-1';
import {rng} from './genetics.js?v=unified-dispersion-1';
const shader=`uniform sampler2D points;uniform float size,shape,pointCount,profile,scale,detail;uniform vec2 rotation;uniform float coordinateScale,bandFrequency,fillSharpness,outlineSharpness,starIndentation;
uniform vec4 w0a,w0b,w0c,w1a,w1b,w1c,w2a,w2b,w2c;
float segment(vec2 p,vec2 a,vec2 b){vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);return length(p-a-d*t);}
float box(vec2 p,vec2 extent){vec2 d=abs(p)-extent;return length(max(d,0.))+min(max(d.x,d.y),0.);}
vec2 warp(vec2 p,vec4 a,vec4 b,vec4 c){if(a.x<0.||a.y==0.)return p;float co=cos(b.y),si=sin(b.y);p-=b.zw;vec2 q=vec2(co*p.x+si*p.y,-si*p.x+co*p.y),v=q;float radius=length(q);
if(a.x==0.){float t=a.y*8.*exp(-radius*radius*c.z);v=vec2(cos(t)*q.x-sin(t)*q.y,sin(t)*q.x+cos(t)*q.y);}
else if(a.x==1.)v.x=q.x+a.y*2.*q.y*q.y;
else if(a.x==2.)v.x=q.x*exp(clamp(a.y*2.*q.y,-2.,2.));
else if(a.x==3.)v=q*exp(a.y*1.6*exp(-radius*radius*c.z));
else if(a.x==4.)v=q*(1.+a.y*.55*sin(radius*a.z*6.+b.x));
else if(a.x==5.)v=q+a.y*.17*vec2(sin(q.y*a.z*6.+b.x),sin(q.x*a.z*6.-b.x));
return clamp(vec2(co*v.x-si*v.y,si*v.x+co*v.y)+b.zw,-8.,8.);}
void main(){vec2 p=floor(gl_FragCoord.xy)/size-.5;p=vec2(p.x*rotation.x-p.y*rotation.y,p.x*rotation.y+p.y*rotation.x);p=warp(p,w0a,w0b,w0c);p=warp(p,w1a,w1b,w1c);p=warp(p,w2a,w2b,w2c);
float d=0.,v=0.;if(shape==8.){vec2 q=(p+.5)*3.;q=q-trunc(q)-.5;d=min(length(q)-.2,max(abs(p.x)-.22,abs(p.y)-.3));v=.5+sin(d*bandFrequency)*.5;}
else{p*=coordinateScale;
if(shape==0.)d=length(p)-.24;else if(shape==1.)d=box(p,vec2(.26,.17));else if(shape==2.)d=box(p,vec2(.22,.14))-.04;
else if(shape==3.)d=segment(p,vec2(-.2,0),vec2(.2,0))-.09;else if(shape==4.)d=abs(length(p)-.22)-.035;
else if(shape==5.)d=min(box(p,vec2(.08,.28)),box(p,vec2(.28,.08)));else if(shape==6.)d=max(length(p)-.27,-(length(p-vec2(.12,-.02))-.24));
else{d=100.;bool inside=false;for(int i=0;i<40;i++){if(i>=int(pointCount))break;int j=(i+int(pointCount)-1)%int(pointCount);vec2 a=texelFetch(points,ivec2(i%8,i/8),0).rg,b=texelFetch(points,ivec2(j%8,j/8),0).rg;d=min(d,segment(p,a,b));if((a.y>p.y)!=(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;}if(inside)d=-d;}
v=profile==0.?1./(1.+exp(d*fillSharpness)):profile==1.?exp(-abs(d)*outlineSharpness):.5+.5*sin(d*bandFrequency);}
result=vec4(v,0,0,0);}`;
export function gpuShape(node,n,resident=false){if(node.op!=='shapes'||(!resident&&n<384)||(node.warps??[]).slice(0,3).some(w=>!['twist','bend','taper','pinch','ripple','wave'].includes(w.type)))return null;return gpuRun('shape',gpu=>{
 const cfg=generatorSettings(node),r=rng(node.seed);r();const angle=r()*6.283,points=[];
 let shape=['circle','box','roundedBox','capsule','ring','cross','crescent'].indexOf(node.shape);if(shape<0)shape=node.shape?7:8;
 if(node.shape==='diamond')points.push([0,-.32],[.22,0],[0,.32],[-.22,0]);
 else if(node.shape==='heart')for(let i=0;i<40;i++){const t=i/40*Math.PI*2;points.push([.018*16*Math.sin(t)**3,-.018*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))]);}
 else if(shape===7){const sides={triangle:3,pentagon:5,hexagon:6,octagon:8,star:5}[node.shape]??6,count=node.shape==='star'?sides*2:sides;for(let i=0;i<count;i++){const a=i/count*2*Math.PI-Math.PI/2,rad=node.shape==='star'&&i%2?.24*(.3+cfg.starIndentation*.4):.24;points.push([Math.cos(a)*rad,Math.sin(a)*rad]);}}
 const data=new Float32Array(8*8*4);points.forEach((p,i)=>{data[i*4]=p[0];data[i*4+1]=p[1];});
 const uniforms={...cfg,size:n,shape,pointCount:points.length,profile:node.profile==='fill'?0:node.profile==='outline'?1:2,scale:node.scale,detail:node.detail,rotation:[Math.cos(angle),Math.sin(angle)]};
 for(let i=0;i<3;i++){const w=node.warps?.[i];uniforms[`w${i}a`]=w?[['twist','bend','taper','pinch','ripple','wave'].indexOf(w.type),Math.max(0,Math.min(1,w.amount??.5))*(w.reverse?-1:1),1+Math.max(0,Math.min(1,w.frequency??.5))*7,0]:[-1,0,0,0];uniforms[`w${i}b`]=w?[(w.phase??0)*Math.PI*2,(w.angle??0)*Math.PI*2,w.cx??0,w.cy??0]:[0,0,0,0];uniforms[`w${i}c`]=[0,0,w?deformationSettings(w).falloff??0:0,0];}
 const pt=gpu.texture(8,data),out=gpu.texture(n);gpu.draw(shader,out,{points:pt},uniforms);if(resident){gpu.free(pt);return out;}return gpu.read(out,1);
});}
