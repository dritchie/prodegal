// Gallery generation policy only. Import/render validation remains unrestricted.
import {context,field,contourCurves} from './fields.js?v=gallery-reuse-1';
import {extractContours} from './curve-growth.js?v=gallery-reuse-1';
import {generatorSettings} from './generator-settings.js';
export const growthInputLimits=Object.freeze({contours:16,length:10,points:600,potentialPoints:6000,coverage:.2});
const cache=new Map();
function affordable(expr){
 let count=0,ok=true;
 function visit(n){if(!n||typeof n!=='object')return;if(++count>64){ok=false;return;}
  if(n.artwork||['channel','artworkChannel','vectorChannel','reaction','physarum','deposition','flame'].includes(n.op))ok=false;
  if(['growth','branches','fracture','tiles','fluid'].includes(n.op)){
   const c=generatorSettings(n);
   if(n.op==='growth'&&(n.initialContours||n.initialField||c.iterations>48||c.retainHistory))ok=false;
   if(n.op==='branches'&&(c.iterations>100||c.maxPoints>400))ok=false;
   if(n.op==='fracture'&&(c.iterations>60||c.maxTips>20))ok=false;
   if(n.op==='tiles'&&c.gridSize>8)ok=false;
   if(n.op==='fluid'&&c.iterations>40)ok=false;
  }
  if(n.op==='traceFlow'&&((n.strokeCount??1000)>64||(n.steps??100)>64))ok=false;
  if(n.op==='stipplePattern')ok=false; // Dots are poor starting paths, even when sparse.
  for(const v of Object.values(n))if(v&&typeof v==='object')Array.isArray(v)?v.forEach(visit):visit(v);
 }visit(expr);return ok;
}
export function inspectGrowthInput(node){
 const expr=node.initialContours??node.initialField;if(!expr)return {accepted:true,defaultCircle:true};
 const legacy=!node.initialContours&&!!node.initialField,cfg=generatorSettings(node),key=JSON.stringify([expr,legacy,node.isoLevel,cfg.subdivisionSpacing,cfg.maxCurvePoints]);
 if(cache.has(key))return cache.get(key);
 let result={accepted:false,reason:'evaluation budget'};
 if(affordable(expr))try{
  const ctx=context(128);ctx.residentDisabled=true;
  const direct=legacy||expr.op==='isocontour'||(['growth','branches','fracture','tiles'].includes(expr.op)&&!expr.channel);
  let coverage=0;
  if(!direct){const values=field(expr,ctx);coverage=values.reduce((sum,v)=>sum+(v>=.25),0)/values.length;}
  const curves=legacy?extractContours(field(expr,ctx),128,node.isoLevel??.5):contourCurves(expr,ctx);
  let length=0,points=0,potentialPoints=0;
  for(const c of curves){let len=0;for(let i=0;i<c.points.length-(c.closed?0:1);i++){const a=c.points[i],b=c.points[(i+1)%c.points.length];len+=Math.hypot(a[0]-b[0],a[1]-b[1]);}if(len<1e-9)continue;length+=len;const count=Math.max(c.closed?3:1,Math.ceil(len/cfg.subdivisionSpacing))+(c.closed?0:1);points+=count;potentialPoints+=Math.max(count,cfg.maxCurvePoints);}
  const limits=growthInputLimits;
  result={accepted:curves.length>0&&curves.length<=limits.contours&&length<=limits.length&&points<=limits.points&&potentialPoints<=limits.potentialPoints&&coverage<=limits.coverage,contours:curves.length,length,points,potentialPoints,coverage};
 }catch{result={accepted:false,reason:'input evaluation failed'};}
 cache.set(key,result);while(cache.size>256)cache.delete(cache.keys().next().value);return result;
}
export function repairGrowthInputs(program,candidate,r){
 function visit(n){if(!n||typeof n!=='object')return;
  for(const [key,v]of Object.entries(n)){if(key==='artwork')continue;if(v&&typeof v==='object')Array.isArray(v)?v.forEach(visit):visit(v);}
  if(n.op!=='growth'||(!n.initialContours&&!n.initialField)||inspectGrowthInput(n).accepted)return;
  delete n.initialField;delete n.isoLevel;
  for(let i=0;i<3;i++){n.initialContours=candidate(r);if(inspectGrowthInput(n).accepted)return;}
  // A bounded analytic loop is the deterministic fallback, never a noise field.
  n.initialContours={op:'isocontour',a:{op:'shapes',shape:'circle',profile:'soft',x:.5,y:.5,radius:.2,softness:.02,strength:1},isoLevel:.5,width:.002};
  if(!inspectGrowthInput(n).accepted)delete n.initialContours; // Extreme inherited spacing: use the built-in circle.
 }
 visit(program);return program;
}
