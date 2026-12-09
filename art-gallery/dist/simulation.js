import {generatorSettings} from './generator-settings.js?v=unified-dispersion-1';
import {reactionRates} from './reaction-format.js';
import {fluidSettings} from './fluid-format.js';
import {rng} from './legacy-engine.js?v=unified-dispersion-1';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
// Warp boundary sampling: reflect texel indices, then interpolate. Repeat remains explicit.
export function sampleBoundary(a,n,x,y,boundary='mirror'){
 if(boundary==='repeat')return sample(a,n,x,y);
 const coord=k=>boundary==='clamp'?Math.max(0,Math.min(n-1,k)):((k=((k%(2*n))+2*n)%(2*n))<n?k:2*n-1-k);
 const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,at=(u,v)=>a[coord(v)*n+coord(u)];
 return (at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;
}
export function sample(a,n,x,y){x=((x%n)+n)%n;y=((y%n)+n)%n;const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;const j=iy*n,k=((iy+1)%n)*n;return (a[j+ix]*(1-fx)+a[j+(ix+1)%n]*fx)*(1-fy)+(a[k+ix]*(1-fx)+a[k+(ix+1)%n]*fx)*fy}
export function normalize(a){let min=Infinity,max=-Infinity;for(const x of a){min=Math.min(min,x);max=Math.max(max,x)}const d=max-min;if(d<1e-8)return new Float32Array(a.length).fill(.5);const out=new Float32Array(a.length);for(let i=0;i<a.length;i++)out[i]=(a[i]-min)/d;return out}
// Gray–Scott, periodic boundaries, explicit Euler dt=1. The 9-point
// Laplacian has weights .2 (axial), .05 (diagonal), -1 (center).
export function reaction(n,node,steps=generatorSettings({...node,op:'reaction'}).iterations,coupling=null){const cfg=generatorSettings({...node,op:'reaction'});let u=new Float32Array(n*n).fill(1),v=new Float32Array(n*n),un=new Float32Array(n*n),vn=new Float32Array(n*n);const r=rng(node.seed);const {feedRate:feed,killRate:kill}=reactionRates(node);for(let s=0;s<cfg.spotCount;s++){const cx=r()*n,cy=r()*n,rad=cfg.spotRadiusMin+r()*cfg.spotRadiusRange;for(let y=Math.max(0,Math.floor(cy-rad));y<Math.min(n,cy+rad);y++)for(let x=Math.max(0,Math.floor(cx-rad));x<Math.min(n,cx+rad);x++)if((x-cx)**2+(y-cy)**2<rad*rad){u[y*n+x]=cfg.chemicalAMin+r()*cfg.chemicalARange;v[y*n+x]=cfg.chemicalBMin+r()*cfg.chemicalBRange}}
if(coupling?.seed){for(let i=0;i<n*n;i++){const seed=clamp(coupling.seed[i]);v[i]=cfg.seedBase+seed*cfg.seedStrength;u[i]=1-v[i]*cfg.seedDepletion}}
for(let t=0;t<steps;t++){for(let y=0;y<n;y++){const ym=((y+n-1)%n)*n,yp=((y+1)%n)*n,row=y*n;for(let x=0;x<n;x++){const xm=(x+n-1)%n,xp=(x+1)%n,i=row+x;const lap=a=>.2*(a[row+xm]+a[row+xp]+a[ym+x]+a[yp+x])+.05*(a[ym+xm]+a[ym+xp]+a[yp+xm]+a[yp+xp])-a[i];const uvv=u[i]*v[i]*v[i];const f=feed+cfg.feedVariation*Math.sin(x/n*6.283)+(coupling?.feed?(coupling.feed[i]-.5)*cfg.feedInfluence:0);un[i]=clamp(u[i]+cfg.diffusionA*lap(u)-uvv+f*(1-u[i]));vn[i]=clamp(v[i]+cfg.diffusionB*lap(v)+uvv-(f+kill)*v[i])}}[u,un]=[un,u];[v,vn]=[vn,v]}
return {u,v,field:normalize(v)}}
// MAC-style periodic face velocities. Forward divergence / backward gradient
// are adjoints, so the 5-point pressure Laplacian matches the projection.
export function divergence(u,v,n){const out=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;out[i]=u[y*n+(x+1)%n]-u[i]+v[((y+1)%n)*n+x]-v[i]}return out}
export function project(u,v,n,iterations=50){const d=divergence(u,v,n),p=new Float32Array(n*n);for(let k=0;k<iterations;k++)for(let parity=0;parity<2;parity++)for(let y=0;y<n;y++)for(let x=(y+parity)%2;x<n;x+=2){const i=y*n+x;p[i]=(p[y*n+(x+n-1)%n]+p[y*n+(x+1)%n]+p[((y+n-1)%n)*n+x]+p[((y+1)%n)*n+x]-d[i])*.25}for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;u[i]-=p[i]-p[y*n+(x+n-1)%n];v[i]-=p[i]-p[((y+n-1)%n)*n+x]}return {u,v,pressure:p}}
export function fluidInitial(n,node){const settings={...fluidSettings(node),...generatorSettings({...node,op:'fluid'})};const r=rng(node.seed),len=n*n;let u=new Float32Array(len),v=new Float32Array(len),dye=new Float32Array(len);const vortices=Array.from({length:settings.vortexCount},()=>({x:r()*n,y:r()*n,spin:(r()>.5?1:-1)*(settings.spinMin+r()*settings.spinRange),radius:n*(settings.vortexRadiusMin+r()*settings.vortexRadiusRange)}));for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;for(const c of vortices){const dx=x-c.x,dy=y-c.y,f=Math.exp(-(dx*dx+dy*dy)/(c.radius*c.radius))*c.spin;u[i]+=-dy/c.radius*f;v[i]+=dx/c.radius*f}dye[i]=.5+settings.dyeAmplitudeX*Math.sin(x/n*settings.dyeFrequencyX)+settings.dyeAmplitudeY*Math.cos(y/n*settings.dyeFrequencyY)}return {u,v,dye};}
export function fluid(n,node,steps=generatorSettings({...node,op:'fluid'}).iterations){const len=n*n;let {u,v,dye}=fluidInitial(n,node);project(u,v,n,80);
for(let t=0;t<steps;t++){const un=new Float32Array(len),vn=new Float32Array(len),dn=new Float32Array(len),dt=generatorSettings({...node,op:'fluid'}).timeStep;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;const vu=sample(v,n,x-.5,y+.5),uv=sample(u,n,x+.5,y-.5);un[i]=sample(u,n,x-dt*u[i],y-dt*vu);vn[i]=sample(v,n,x-dt*uv,y-dt*v[i]);}
// Implicit viscosity diffusion (Jacobi), followed by pressure projection.
const a=fluidSettings(node).viscosity;let du=un.slice(),dv=vn.slice();for(let k=0;k<6;k++){const nu=new Float32Array(len),nv=new Float32Array(len);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,indices=[y*n+(x+1)%n,y*n+(x+n-1)%n,((y+1)%n)*n+x,((y+n-1)%n)*n+x];let su=0,sv=0;for(const j of indices){su+=du[j];sv+=dv[j]}nu[i]=(un[i]+a*su)/(1+4*a);nv[i]=(vn[i]+a*sv)/(1+4*a)}du=nu;dv=nv}project(du,dv,n,35);u=du;v=dv;
for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,uc=sample(u,n,x+.5,y),vc=sample(v,n,x,y+.5);dn[i]=sample(dye,n,x-dt*uc,y-dt*vc)}dye=dn}
project(u,v,n,100);return finishFluid(u,v,dye,n);}
export function finishFluid(u,v,dye,n){const len=n*n;const speed=new Float32Array(len),curl=new Float32Array(len);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;speed[i]=Math.hypot(u[i],v[i]);curl[i]=(v[y*n+(x+1)%n]-v[y*n+(x+n-1)%n]-u[((y+1)%n)*n+x]+u[((y+n-1)%n)*n+x])*.5}return {u,v,dye:normalize(dye),speed:normalize(speed),curl:normalize(curl),n}}
