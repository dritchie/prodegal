import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {normalized} from './gpu-resident.js?v=operation-controls-1';
// Coupled chemistry uses parent density instead of random initial spots. Keep
// both drivers and all 380 timesteps in the graph's WebGL context, avoiding a
// WebGL → CPU → WebGPU → CPU → WebGL round trip. Audits retain their WebGPU path.
export function textureCoupled(gpu,node,density,guide){
 const h=hybridSettings(node,'coupled'),n=96,regimes=[[.0367,.0649],[.026,.055],[.042,.061],[.022,.051],[.03,.062],[.0545,.062]], {feedRate:feed,killRate:kill}=h;
 let state=gpu.texture(n),next=gpu.texture(n);const feeds=gpu.scalar(n);
 gpu.draw('uniform sampler2D density;uniform float seedBase,seedStrength,seedDepletion;void main(){vec2 p=floor(gl_FragCoord.xy)/96.*float(textureSize(density,0).x);float seed=clamp(sampleGrid(density,p).r,0.,1.),v=seedBase+seed*seedStrength;result=vec4(1.-v*seedDepletion,v,0,0);}',state,{density},h);
 gpu.draw('uniform sampler2D guide;uniform float feed,feedInfluence;void main(){vec2 p=floor(gl_FragCoord.xy)/96.*float(textureSize(guide,0).x);result=vec4(feed+(sampleGrid(guide,p).r-.5)*feedInfluence,0,0,0);}',feeds,{guide},{...h,feed});
 const step=`uniform sampler2D state,feeds;uniform float kill,diffusionA,diffusionB;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec2 c=at(state,p).rg,lap=.2*(at(state,p+ivec2(-1,0)).rg+at(state,p+ivec2(1,0)).rg+at(state,p+ivec2(0,-1)).rg+at(state,p+ivec2(0,1)).rg)+.05*(at(state,p+ivec2(-1,-1)).rg+at(state,p+ivec2(1,-1)).rg+at(state,p+ivec2(-1,1)).rg+at(state,p+ivec2(1,1)).rg)-c;float uvv=c.x*c.y*c.y,f=at(feeds,p).r;result=vec4(clamp(c+vec2(diffusionA*lap.x-uvv+f*(1.-c.x),diffusionB*lap.y+uvv-(f+kill)*c.y),0.,1.),0,0);}`;
 for(let i=0;i<h.iterations;i++){gpu.draw(step,next,{state,feeds},{...h,kill});[state,next]=[next,state];}
 const u=gpu.scalar(n),v=gpu.scalar(n),field=gpu.scalar(n);
 gpu.draw('uniform sampler2D state;void main(){result=vec4(at(state,ivec2(gl_FragCoord.xy)).r,0,0,0);}',u,{state});
 gpu.draw('uniform sampler2D state;void main(){result=vec4(at(state,ivec2(gl_FragCoord.xy)).g,0,0,0);}',v,{state});
 gpu.draw('uniform sampler2D v;void main(){result=at(v,ivec2(gl_FragCoord.xy));}',field,{v});
 for(const t of [state,next,feeds])gpu.free(t);
 return {u,v,field:normalized(gpu,field)};
}
