import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {generatorSettings} from './generator-settings.js?v=warp-distance-1';
import {noiseGLSL,noiseUniforms} from './noise.js';
import {gpuRun} from './gpu.js?v=warp-distance-1';
import {rng} from './genetics.js?v=warp-distance-1';
const leafShader=`uniform float mode,scale,phase,detail,bias,seedLow,seedHigh;uniform vec2 rotation;uniform float siteCount,distanceMode,planeFrequency,radialFrequency,planeAmplitude,radialAmplitude,radialCenterX,radialCenterY,iterations,escapeRadius,viewScale,real,imaginary;uniform sampler2D sites;
uint seed(){return uint(seedLow)+uint(seedHigh)*65536u;}
float hash(ivec2 p,uint s){uint h=uint(p.x)*374761393u+uint(p.y)*668265263u+s;h=(h^(h>>13u))*1274126177u;return float(h^(h>>16u))/4294967295.;}
float noise(vec2 p,uint s){ivec2 q=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(q,s),hash(q+ivec2(1,0),s),f.x),mix(hash(q+ivec2(0,1),s),hash(q+ivec2(1,1),s),f.x),f.y);}
${noiseGLSL}
float fbm(vec2 p){return fractalNoise(p,seed());}
void main(){vec2 xy=floor(gl_FragCoord.xy)/outputSize;vec2 p=xy-.5;p=vec2(p.x*rotation.x-p.y*rotation.y,p.x*rotation.y+p.y*rotation.x);float v=0.;
if(mode<1.5){v=fbm(p*scale+20.);if(mode>.5)v=1.-abs(v*2.-1.);}
else if(mode<2.5){float d1=10.,d2=10.;for(int k=0;k<4096;k++){if(k>=int(siteCount))break;float d=distance(xy,texelFetch(sites,ivec2(k%64,k/64),0).rg);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}v=distanceMode>.5?(d2-d1)*8.:d1*5.;}
else if(mode<3.5)v=.5+planeAmplitude*sin(p.x*scale*planeFrequency+phase+sin(p.y*scale)*detail*3.)+radialAmplitude*cos(length(p-vec2(radialCenterX,radialCenterY))*scale*radialFrequency);
else if(mode<4.5)v=.5+.2*(sin(p.x*scale)*cos(p.y*scale)+sin(p.y*scale)*cos(phase)+sin(phase)*cos(p.x*scale));
else{vec2 z=p*viewScale;;int k=0;for(int j=0;j<4096;j++){if(j>=int(iterations)||dot(z,z)>=escapeRadius*escapeRadius)break;z=vec2(z.x*z.x-z.y*z.y+real,2.*z.x*z.y+imaginary);k++;}v=float(k)/iterations;}
result=vec4(v,0,0,0);}`.replace('uniform float mode','uniform float outputSize;uniform float mode');
const kinds=['fbm','ridged','cells','waves','gyroid','julia'];
export function gpuLeaf(node,n,resident=false){const mode=kinds.indexOf(node.op);if(mode<0||node.a||(!resident&&n<384&&!['cells','julia'].includes(node.op)))return null;return gpuRun('field',gpu=>{
 const cfg=generatorSettings(node),r=rng(node.seed),phase=r()*6.283,angle=r()*6.283,sites=new Float32Array(64*64*4);
 for(let i=0;i<(cfg.siteCount??14+Math.floor(node.detail*24));i++){sites[i*4]=r();sites[i*4+1]=r();}
 const out=gpu.texture(n),points=gpu.texture(64,sites);gpu.draw(leafShader,out,{sites:points},{mode,outputSize:n,...cfg,distanceMode:cfg.distanceMode==='boundaries'?1:0,...noiseUniforms(node),scale:['fbm','ridged'].includes(node.op)?node.frequency??(2+node.scale*12):cfg.frequency??2+node.scale*12,phase,detail:cfg.modulation??node.detail,bias:node.bias,rotation:[Math.cos(angle),Math.sin(angle)],seedLow:(node.seed>>>0)&65535,seedHigh:(node.seed>>>0)>>>16});if(resident){gpu.free(points);return out;}return gpu.read(out,1);
});}
const operatorShader=`uniform sampler2D a,b,flow;uniform float mode,amount,nativeScale,steps,stepSize,displacementScale,offsetX,offsetY,sectors,levels,boundaryMode;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 p=vec2(q);float n=float(textureSize(a,0).x),av=at(a,q).r,bv=at(b,q).r,v=av;
if(mode<.5)v=av*(1.-amount)+bv*amount;else if(mode<1.5)v=av*bv;else if(mode<2.5)v=abs(av-bv);
else if(mode<3.5){float by=sampleBoundary(b,p+vec2(offsetX,offsetY)*n,boundaryMode).r;v=sampleBoundary(a,p+(vec2(bv,by)-.5)*n*amount*displacementScale,boundaryMode).r;}
else if(mode<4.5){vec2 delta=p-n*.5;float angle=abs(mod((dot(delta,delta)==0.?0.:atan(delta.y,delta.x))+6.28318530718,6.28318530718/sectors)-3.14159265359/sectors);v=sampleGrid(a,vec2(n*.5)+vec2(cos(angle),sin(angle))*length(delta)).r;}
else if(mode<5.5){v=floor(av*levels+1.e-6)/levels;}
else if(mode<6.5){float sn=float(textureSize(flow,0).x);vec2 pos=p/n*sn;for(int k=0;k<int(steps);k++)pos-=sampleGrid(flow,pos).rg*stepSize;v=sampleGrid(a,pos/sn*n).r;}
else v=av+bv;
result=vec4(v,0,0,0);}`;
export function gpuOperator(node,n,a,b,flow,nativeResolution,resident=false){const mode=['mix','multiply','difference','warp','fold','terrace','advect','add'].indexOf(node.op);if(mode<0||(!resident&&(!['warp','fold','advect'].includes(node.op)||(n<384&&node.op!=='advect'))))return null;return gpuRun('fieldOperator',gpu=>{
 const ta=gpu.upload(a,n),tb=b?gpu.upload(b,n):ta,out=gpu.texture(n);let tf=ta;if(flow){const data=new Float32Array(flow.n*flow.n*4);for(let i=0;i<flow.u.length;i++){data[i*4]=flow.u[i];data[i*4+1]=flow.v[i];}tf=gpu.texture(flow.n,data);}
 gpu.draw(operatorShader,out,{a:ta,b:tb,flow:tf},{...operationSettings(node),boundaryMode:node.boundary==='repeat'?0:node.boundary==='clamp'?2:1,mode,amount:node.amount,nativeScale:nativeResolution?1:0});if(resident){if(flow)gpu.free(tf);return out;}return gpu.read(out,1);
});}
const gaborShader=`uniform sampler2D driver,flow;uniform float size,scale,detail,bias,seedLow,seedHigh,hasDriver,hasFlow,clampGuide,cellFrequency,carrierFrequency,orientation,flowInfluence,guideInfluence,envelopeFalloff;
float random(inout uint s){s+=0x6D2B79F5u;uint t=(s^(s>>15u))*(1u|s);t=(t+(t^(t>>7u))*(61u|t))^t;return float(t^(t>>14u))/4294967296.;}
void main(){vec2 uv=floor(gl_FragCoord.xy)/size;float f=cellFrequency;ivec2 cell=ivec2(floor(uv*f));vec2 velocity=hasFlow>.5?sampleGrid(flow,uv*float(textureSize(flow,0).x)).rg:vec2(0);float guide=hasDriver>.5?sampleGrid(driver,clampGuide>.5?min(uv*96.,vec2(95.)):uv*96.).r:.5;float angle=orientation+(dot(velocity,velocity)==0.?0.:atan(velocity.y,velocity.x))*flowInfluence+guide*guideInfluence,sum=0.;uint seed=uint(seedLow)+uint(seedHigh)*65536u;
for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 q=cell+ivec2(i,j);uint s=seed^(uint(q.x)*73856093u)^(uint(q.y)*19349663u);float rx=random(s),ry=random(s),phase=random(s)*6.283185307179586;vec2 d=uv*f-(vec2(q)+vec2(rx,ry));sum+=exp(-dot(d,d)*envelopeFalloff)*cos(dot(d,vec2(cos(angle),sin(angle)))*carrierFrequency+phase);}result=vec4(.5+sum*.25,0,0,0);}`;
export function gpuGabor(node,n,driver,flow){return gpuRun('gabor',gpu=>{
 const guide=gpu.upload(driver??new Float32Array(96*96),96),data=new Float32Array((flow?.n??96)**2*4);if(flow)for(let i=0;i<flow.u.length;i++){data[i*4]=flow.u[i];data[i*4+1]=flow.v[i];}
 const velocity=gpu.texture(flow?.n??96,data),out=gpu.texture(n);gpu.draw(gaborShader,out,{driver:guide,flow:velocity},{...generatorSettings(node),size:n,scale:node.scale,detail:node.detail,bias:node.bias,hasDriver:driver?1:0,hasFlow:flow?1:0,clampGuide:node.guideBoundary==='clamp'?1:0,seedLow:(node.seed>>>0)&65535,seedHigh:(node.seed>>>0)>>>16});return gpu.read(out,1);
});}
