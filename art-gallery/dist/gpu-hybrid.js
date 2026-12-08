import {hybridSettings} from './operation-settings.js';
import {gpuRun} from './gpu.js?v=operation-controls-1';
const advect=`uniform sampler2D flow,material,source;uniform float amount,size,steps,stepSize,sourceContribution;void main(){vec2 p=floor(gl_FragCoord.xy),q=p;for(int i=0;i<int(steps);i++)q-=sampleGrid(flow,q).rg*size/96.*stepSize;vec4 b=sampleGrid(material,q);result=vec4(b.rgb*(1.-sourceContribution)+at(source,ivec2(p)).rgb*sourceContribution,b.a);}`;
export function gpuAdvect(a,b,amount,settings=hybridSettings({amount},'advect')){if(a.n<192)return null;return gpuRun('hybridAdvect',gpu=>{
 const n=a.n,velocity=new Float32Array(n*n*4),material=new Float32Array(n*n*4);for(let i=0;i<n*n;i++){velocity[i*4]=a.u[i];velocity[i*4+1]=a.v[i];for(let c=0;c<3;c++)material[i*4+c]=b.color[i*3+c];material[i*4+3]=b.height[i];}
 const flow=gpu.texture(n,velocity),mat=gpu.texture(n,material),src=gpu.upload(a.color,n,3),out=gpu.texture(n);gpu.draw(advect,out,{flow,material:mat,source:src},{...settings,amount,size:n});const data=gpu.read(out),color=new Float32Array(n*n*3),height=new Float32Array(n*n);for(let i=0;i<n*n;i++){for(let c=0;c<3;c++)color[i*3+c]=data[i*4+c];height[i]=data[i*4+3];}return {color,height};
});}
