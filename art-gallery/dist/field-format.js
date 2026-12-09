import {rng} from './legacy-engine.js?v=unified-dispersion-1';
// Scalar fields have literal arithmetic. Only imports expand the old modulation.
export const FIELD_FORMAT='literal-v1';
export function migrateFields(value){
 const caches=Array.from({length:4},()=>new WeakMap());
 function visit(item,scalar=false,modern=false){
  if(!item||typeof item!=='object'||ArrayBuffer.isView(item))return item;
  const program=item.version===2||item.version===3||item.format===3;
  if(program){modern=item.fieldFormat===FIELD_FORMAT;scalar=item.version===2;}
  const cache=caches[Number(scalar)+2*Number(modern)];if(cache.has(item))return cache.get(item);
  let out=item;cache.set(item,item);
  for(const [key,value] of Object.entries(item)){
   if(['lineage','titles','collections','favoriteFolders','descriptors','audit'].includes(key))continue;
   let childScalar=scalar;
   if(['field','driver','flow','initialContours','initialField','seedField','feedField','pipeline','warps'].includes(key))childScalar=true;
   if(key==='composite')childScalar=false;
   const next=visit(value,childScalar,modern);
   if(next!==value){if(out===item)out=Array.isArray(item)?item.slice():{...item};out[key]=next;}
  }
  if(item.op==='radial')out=radialToShape(out,scalar);
  if(!modern&&!scalar&&item.op==='multiply')out={op:'normalize',reference:0,a:out};
  if(!modern&&scalar&&item.op==='multiply')out={op:'normalize',a:{op:'multiply',a:out.a,b:{op:'linearRemap',a:out.b,inputMin:0,inputMax:1,outputMin:.2,outputMax:1.6}}};
  if(program&&!modern)out={...out,fieldFormat:FIELD_FORMAT};
  cache.set(item,out);return out;
 }
 return visit(value);
}
export function shapeFromCoverage(c){const {mode,...params}=c;return {op:'shapes',profile:'soft',shape:mode==='diagonal'?'band':mode==='clusters'?'spots':'circle',invert:mode==='void',...params};}
export function coverageFromShape(s){if(s?.op!=='shapes'||s.profile!=='soft'||!['circle','band','spots'].includes(s.shape))return null;const {op,profile,shape,invert,...params}=s;return {mode:shape==='band'?'diagonal':shape==='spots'?'clusters':invert?'void':'island',...params};}
// A soft shape is a scalar field, independent of what consumes it.
export function softShape(s,u,v){const dx=u-(s.x??.5),dy=v-(s.y??.5);let d=Math.hypot(dx,dy);if(s.shape==='band')d=Math.abs(dx*Math.cos(s.angle??0)+dy*Math.sin(s.angle??0));if(s.shape==='spots')d=Math.min(d,Math.hypot(u-(1-(s.x??.5)),v-(1-(s.y??.5)))*.8,Math.hypot(u-.5,v-.5)*1.4);const softness=s.softness??.1;let m=softness===0?(d<=(s.radius??.3)?1:0):1/(1+Math.exp((d-(s.radius??.3))/softness));if(s.invert)m=1-m;const strength=s.strength??1;return 1-strength+strength*m;}

// Old hybrid rings used seed-derived centers; scalar rings used explicit centers.
export function radialToShape(node,scalar=true){const r=rng(node.seed);return {op:'shapes',shape:'circle',profile:'bands',x:scalar?(node.cx??.5):r(),y:scalar?(node.cy??.5):r(),frequency:(node.scale??4)*8/(2*Math.PI),phase:0};}
export const circleBands=(s,u,v)=>.5+.5*Math.sin((s.bandFrequency===undefined?Math.hypot(u-(s.x??.5),v-(s.y??.5))*(s.frequency??4)*2*Math.PI:Math.hypot(u-(s.x??.5),v-(s.y??.5))*s.bandFrequency)+(s.phase??0));
