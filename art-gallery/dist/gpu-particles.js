import {operationSettings,hybridSettings,structuralSettings} from './operation-settings.js';
import {sample} from './simulation.js?v=operation-controls-1';
import {rasterStamps} from './gpu-raster.js?v=operation-controls-1';
function color(p,t){t=Math.max(0,Math.min(1,t))*3.999;const i=Math.floor(t),f=t-i;return p[i].map((v,c)=>v*(1-f)+p[i+1][c]*f);}
export function particleLayer(gpu,f,fn,n,l,p,random,flow,options){
 const cfg=operationSettings(l),values=options.particleValues??gpu.read(f,1),stamps=[];fn=options.particleValues?192:fn;
 const stamp=(x,y,col,weight,radius)=>stamps.push(x,y,Math.max(.65*n/420,radius),weight,col[0],col[1],col[2],0);
 if(l.treatment==='stipple')for(let k=0;k<cfg.dotCount;k++){const x=random()*n,y=random()*n,v=sample(values,fn,x/n*fn,y/n*fn);if(random()>v)continue;stamp(x,y,color(p,v),cfg.dotOpacity,(cfg.radiusMin+random()*cfg.radiusRange)*n/420);}
 else for(let k=0;k<cfg.strokeCount;k++){let x=random()*n,y=random()*n;const col=color(p,sample(values,fn,x/n*fn,y/n*fn));for(let step=0;step<cfg.steps;step++){const u=sample(flow.u,flow.n,x/n*flow.n,y/n*flow.n),v=sample(flow.v,flow.n,x/n*flow.n,y/n*flow.n),fv=sample(values,fn,x/n*fn,y/n*fn),reference=options.referenceSize??420,speed=(.9+reference/420)*n/reference*cfg.speedScale,xx=x+(u+Math.cos(fv*6.283)*cfg.fieldInfluence)*speed,yy=y+(v+Math.sin(fv*6.283)*cfg.fieldInfluence)*speed,distance=Math.hypot(xx-x,yy-y),parts=Math.max(1,Math.ceil(distance*420/n));for(let s=0;s<parts;s++)stamp(x+(xx-x)*s/parts,y+(yy-y)*s/parts,col,cfg.strokeOpacity,n/420*cfg.strokeRadius);x=xx;y=yy;if(x<0||x>=n||y<0||y>=n)break;}}
 return rasterStamps(stamps,n,false,true);
}
