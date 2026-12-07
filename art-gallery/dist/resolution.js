// Artistic reference units. Destination pixels only control raster sampling.
import {sample} from './simulation.js?v=exact-audit-1';
export const FIELD_REFERENCE=192,ART_REFERENCE=420;
export function resizeScalar(a,from,to){if(from===to)return a;const out=new Float32Array(to*to);for(let y=0;y<to;y++)for(let x=0;x<to;x++)out[y*to+x]=sample(a,from,x/to*from,y/to*from);return out;}
export function normalizeGrid(a,n,reference=FIELD_REFERENCE){
 const count=Math.min(n,reference);let lo=Infinity,hi=-Infinity;
 for(let y=0;y<count;y++)for(let x=0;x<count;x++){const v=sample(a,n,x/count*n,y/count*n);lo=Math.min(lo,v);hi=Math.max(hi,v);}
 const range=hi-lo,out=new Float32Array(a.length);for(let i=0;i<a.length;i++)out[i]=range<1e-8?.5:Math.max(0,Math.min(1,(a[i]-lo)/range));return out;
}
export function gradient(a,n,reference=ART_REFERENCE){const x=new Float32Array(a.length),y=new Float32Array(a.length),step=n/reference;for(let yy=0;yy<n;yy++)for(let xx=0;xx<n;xx++){const i=yy*n+xx;x[i]=(sample(a,n,xx+step,yy)-sample(a,n,xx-step,yy))*.5;y[i]=(sample(a,n,xx,yy+step)-sample(a,n,xx,yy-step))*.5;}return {x,y};}
export function rgbAt(a,n,x,y,c){x=Math.max(0,Math.min(n-1,x));y=Math.max(0,Math.min(n-1,y));const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,jx=Math.min(n-1,ix+1),jy=Math.min(n-1,iy+1);return (a[(iy*n+ix)*3+c]*(1-fx)+a[(iy*n+jx)*3+c]*fx)*(1-fy)+(a[(jy*n+ix)*3+c]*(1-fx)+a[(jy*n+jx)*3+c]*fx)*fy;}
export function grainValues(n,random,amount){const ref=ART_REFERENCE,noise=Float32Array.from({length:ref*ref},()=>(random()-.5)*amount*.1);return resizeScalar(noise,ref,n);}

export function sampleClamped(a,n,x,y){return sample(a,n,Math.max(0,Math.min(n-1,x)),Math.max(0,Math.min(n-1,y)));}
