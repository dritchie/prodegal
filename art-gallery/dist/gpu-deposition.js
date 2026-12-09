import {generatorSettings} from './generator-settings.js?v=unified-dispersion-1';
import {rng} from './genetics.js?v=unified-dispersion-1';
import {normalized} from './gpu-resident.js?v=unified-dispersion-1';
// Configurable GPU simulation grid; independent of output image resolution.
// State packs water, mobile pigment, and accumulated pigment in RGB; every
// timestep reads only the previous target. No simulation fields cross to CPU.
export function textureDeposition(gpu,node,density,u,v){
 const cfg=generatorSettings({...node,op:'deposition'}),n=cfg.gpuResolution,len=n*n,r=rng(node.seed),drops=Array.from({length:cfg.dropCount},()=>[r(),r(),cfg.dropSpreadMin+r()*cfg.dropSpreadRange]);
 const substrate=Float32Array.from({length:len},()=>r()),pool=new Float32Array(len);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){let sum=0;for(const [cx,cy,s]of drops)sum+=Math.exp(-((x/n-cx)**2+(y/n-cy)**2)/s);pool[y*n+x]=Math.min(1,Math.max(0,sum));}
 const ground=gpu.upload(substrate,n),water=gpu.upload(pool,n),velocity=gpu.texture(n);let state=gpu.texture(n),next=gpu.texture(n);
 gpu.draw('uniform float simSize;uniform sampler2D u,v;void main(){vec2 p=floor(gl_FragCoord.xy)/simSize*float(textureSize(u,0).x);result=vec4(sampleGrid(u,p).r,sampleGrid(v,p).r,0,0);}',velocity,{u,v},{simSize:n});
 gpu.draw('uniform sampler2D density,pool,ground;uniform float pigmentBase,simSize;void main(){ivec2 q=ivec2(gl_FragCoord.xy);float wet=at(pool,q).r*sampleGrid(density,vec2(q)/simSize*float(textureSize(density,0).x)).r;result=vec4(wet,wet*(pigmentBase+at(ground,q).r),0,0);}',state,{density,pool:water,ground},{...cfg,simSize:n});
 const step=`uniform sampler2D state,velocity,ground;uniform float flowInfluence,baseAbsorption,substrateAbsorption,edgeDeposition,minDeposition,maxDeposition,waterDiffusion,pigmentDiffusion;void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec2 p=vec2(q)-at(velocity,q).rg*flowInfluence;vec4 center=sampleGrid(state,p),left=sampleGrid(state,p-vec2(1,0)),right=sampleGrid(state,p+vec2(1,0)),up=sampleGrid(state,p-vec2(0,1)),down=sampleGrid(state,p+vec2(0,1));float avg=(left.r+right.r+up.r+down.r)*.25,absorb=baseAbsorption+at(ground,q).r*substrateAbsorption,edge=abs(at(state,q).r-avg),deposit=clamp(absorb+edge*edgeDeposition,minDeposition,maxDeposition),water=max(0.,(center.r*(1.-waterDiffusion)+avg*waterDiffusion)*(1.-absorb)),mobile=center.g*(1.-pigmentDiffusion)+(left.g+right.g+up.g+down.g)*(pigmentDiffusion/4.);result=vec4(water,mobile*(1.-deposit),at(state,q).b+mobile*deposit,0);}`;
 for(let i=0;i<cfg.iterations;i++){gpu.draw(step,next,{state,velocity,ground},{...cfg,simSize:n});[state,next]=[next,state];}
 const deposited=gpu.scalar(n);gpu.draw('uniform sampler2D state;void main(){vec4 s=at(state,ivec2(gl_FragCoord.xy));result=vec4(s.b+s.g,0,0,0);}',deposited,{state});
 for(const t of [ground,water,velocity,state,next])gpu.free(t);
 return normalized(gpu,deposited,n);
}
