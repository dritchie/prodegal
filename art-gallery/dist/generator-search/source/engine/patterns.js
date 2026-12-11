// Palette-independent raster patterns. Value stores the scalar painted by the
// last mark; coverage accumulates separately, just as the particle renderer does.
import {rng} from './legacy-engine.js';
import {sample} from './simulation.js';
import {sampleClamped} from './resolution.js';
import {operationSettings} from './operation-settings.js';
import {patternTreatment} from './pattern-format.js';
const clamp=x=>Math.max(0,Math.min(1,x));
export function rasterPattern(node,n,inputs,random=rng(node.seed??0)){
 const cfg=operationSettings({...node,treatment:patternTreatment[node.op]}),value=new Float32Array(n*n),coverage=new Float32Array(n*n),f=inputs.field,fn=inputs.n;
 const at=(x,y)=>sample(f,fn,x/n*fn,y/n*fn);
 const stamp=(x,y,v,weight,radius)=>{const rad=Math.max(.65*n/420,radius);for(let yy=Math.max(0,Math.floor(y-rad));yy<=Math.min(n-1,Math.ceil(y+rad));yy++)for(let xx=Math.max(0,Math.floor(x-rad));xx<=Math.min(n-1,Math.ceil(x+rad));xx++){const a=Math.max(0,1-Math.hypot(xx-x,yy-y)/rad)*weight;if(a<=0)continue;const i=yy*n+xx;coverage[i]=Math.min(1,coverage[i]+a);value[i]=v;}};
 if(node.op==='stipplePattern')for(let k=0;k<cfg.dotCount;k++){const x=random()*n,y=random()*n,v=at(x,y);if(random()>v)continue;stamp(x,y,v,cfg.dotOpacity,(cfg.radiusMin+random()*cfg.radiusRange)*n/420);}
 else if(node.op==='traceFlow')for(let k=0;k<cfg.strokeCount;k++){
  let x=random()*n,y=random()*n;const v=at(x,y);
  for(let j=0;j<cfg.steps;j++){const [u,w]=inputs.velocity(x/n,y/n),speed=(.9+1)*n/420*cfg.speedScale,xx=x+u*speed,yy=y+w*speed,parts=Math.max(1,Math.ceil(Math.hypot(xx-x,yy-y)*420/n));for(let s=0;s<parts;s++)stamp(x+(xx-x)*s/parts,y+(yy-y)*s/parts,v,cfg.strokeOpacity,n/420*cfg.strokeRadius);x=xx;y=yy;if(x<0||x>=n||y<0||y>=n)break;}
 }
 else for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,v=sampleClamped(f,fn,x/n*fn,y/n*fn),hatch=node.op==='hatching',wave=Math.abs(Math.sin((v*cfg.lineFrequency+(hatch?x/n*cfg.hatchSlope:0))*Math.PI)),edge=clamp((cfg.lineWidth-wave)*cfg.lineSharpness);value[i]=hatch?.1+edge*.85:.3+v*.7;coverage[i]=hatch?cfg.baseCoverage+edge*(1-cfg.baseCoverage):edge;}
 return {value,coverage};
}
