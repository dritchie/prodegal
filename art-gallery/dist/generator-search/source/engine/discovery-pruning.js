import {withRetainedFields} from './gpu-preview-cache.js?v=warp-distance-1';
import {renderPixels} from './engine.js?v=warp-distance-1';
import {decodePrograms} from './program-format.js';
import {context} from './fields.js?v=warp-distance-1';
import {STRUCTURES} from './structures.js?v=warp-distance-1';
import {DEFAULT_PRUNING_SETTINGS} from './pruning-settings.js';

// RGB RMS in [0,1], like the hybrid contribution audit. Keep one reference
// throughout the pass so individually small removals cannot accumulate drift.
export const DISCOVERY_PRUNING_THRESHOLD=DEFAULT_PRUNING_SETTINGS.threshold;
export const DISCOVERY_PRUNING_SSIM=DEFAULT_PRUNING_SETTINGS.ssimThreshold;
export const DISCOVERY_PRUNING_RGB_CAP=DEFAULT_PRUNING_SETTINGS.rmsCap;
export function imageDifference(a,b){
 if(a.length!==b.length)throw new Error('Audit images must have matching dimensions');
 let sum=0;for(let i=0;i<a.length;i++)if(i%4!==3)sum+=(a[i]-b[i])**2;
 return Math.sqrt(sum/(a.length/4*3))/255;
}
// Cheap luminance SSIM: non-overlapping 8x8 windows, population statistics,
// standard K1=.01/K2=.03 for 8-bit pixels. Weight partial edge windows by area.
// This block approximation deliberately avoids Gaussian/sliding-window work.
export function structuralSimilarity(a,b,width=Math.sqrt(a.length/4)){
 if(a.length!==b.length||!Number.isInteger(width)||width<1||a.length%(width*4))throw new Error('Invalid SSIM image dimensions');
 const height=a.length/(width*4),c1=(.01*255)**2,c2=(.03*255)**2;
 let score=0;
 for(let y=0;y<height;y+=8)for(let x=0;x<width;x+=8){
  let sa=0,sb=0,saa=0,sbb=0,sab=0,count=0;
  for(let yy=y;yy<Math.min(y+8,height);yy++)for(let xx=x;xx<Math.min(x+8,width);xx++){
   const i=(yy*width+xx)*4,u=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2],v=.2126*b[i]+.7152*b[i+1]+.0722*b[i+2];
   sa+=u;sb+=v;saa+=u*u;sbb+=v*v;sab+=u*v;count++;
  }
  const ma=sa/count,mb=sb/count,va=Math.max(0,saa/count-ma*ma),vb=Math.max(0,sbb/count-mb*mb),cov=sab/count-ma*mb;
  score+=count*((2*ma*mb+c1)/(ma*ma+mb*mb+c1))*((2*cov+c2)/(va+vb+c2));
 }
 return Math.max(-1,Math.min(1,score/(width*height)));
}
export function negligibleDifference(a,b,{threshold=DISCOVERY_PRUNING_THRESHOLD,ssimThreshold=DISCOVERY_PRUNING_SSIM,rmsCap=DISCOVERY_PRUNING_RGB_CAP}={}){
 const rms=imageDifference(a,b);
 // Most proposals need only RMS. SSIM runs solely in the relaxed middle band.
 return rms<=threshold||rms<=rmsCap&&structuralSimilarity(a,b)>=ssimThreshold;
}
const scalarBypass=new Set(['mix','add','multiply','difference','warp','advect','terrace','symmetry','transform','deform','invert','ridge','threshold','normalize','linearRemap','distanceTransform']);
const vectorBypass=new Set(['mix','add','transform','vectorMix','vectorAdd','vectorTransform']);
const children=['a','b','source','field','alpha','mask','guide','driver','flow','initialContours','initialField','seedField','feedField','x','y'];
const at=(root,path)=>path.reduce((value,key)=>value?.[key],root);
// Copy only the edited path. Never mutate a shared node: removing an edge
// drops its exclusively owned upstream branch, while other users retain it.
function edit(root,path,change){
 if(!path.length)return change(root);
 const [key,...rest]=path,copy=Array.isArray(root)?root.slice():{...root};
 copy[key]=edit(root[key],rest,change);return copy;
}
const without=(value,key)=>{const copy={...value};delete copy[key];return copy;};

async function pruneDiscoveryImpl(input,{threshold=DISCOVERY_PRUNING_THRESHOLD,ssimThreshold=DISCOVERY_PRUNING_SSIM,rmsCap=DISCOVERY_PRUNING_RGB_CAP,size=96,verifySize=420,render,prepare=async()=>{},onProgress=()=>{}}={}){
 if(input.version!==2)throw new Error('Discovery pruning requires a source artwork');
 if(!Number.isFinite(threshold)||threshold<0)throw new Error('Invalid pruning threshold');
 if(!Number.isFinite(ssimThreshold)||ssimThreshold<0||ssimThreshold>1||!Number.isFinite(rmsCap)||rmsCap<0)throw new Error('Invalid perceptual pruning thresholds');
 const comparison={threshold,ssimThreshold,rmsCap};
 const original=decodePrograms(input);
 let g=original,checks=0,removed=0,previewReference;
 // Reuse immutable scalar/simulation results across edits in this one audit.
 const contexts=new Map();
 const draw=render??(async(program,n)=>{
  await prepare(program);if(!contexts.has(n))contexts.set(n,context(Math.max(192,n)));
  return renderPixels(program,n,()=>{},null,{context:contexts.get(n)});
 });
 const reference=await draw(g,size);let acceptedAudit=reference;
 async function accept(candidate){
  checks++;onProgress('Checking which branches affect the image…');
  // Bypassing an operator can remove a numerical prerequisite (for example,
  // normalization before a simulation). A failed proposal must not discard
  // the last renderable graph. Errors rendering the original still propagate.
  let audit;try{audit=await draw(candidate,size);}catch{return false;}
  if(!negligibleDifference(reference,audit,comparison))return false;
  // Fine marks can disappear in the cheap audit. Verify only its survivors.
  if(verifySize>size){
   previewReference??=await draw(original,verifySize);
   let preview;try{preview=await draw(candidate,verifySize);}catch{return false;}
   if(!negligibleDifference(previewReference,preview,comparison))return false;
  }
  g=candidate;acceptedAudit=audit;removed++;return true;
 }
 async function list(path,min=0){
  for(let i=(at(g,path)?.length??0)-1;i>=0;i--){
   if(at(g,path).length>min&&await accept(edit(g,path,items=>items.filter((_,j)=>j!==i))))continue;
   await visit([...path,i]);
  }
 }
 async function visit(path,velocity=false){
  let node=at(g,path);if(!node||typeof node!=='object')return;
  // Bypass unary operations, or keep either same-typed input of a join.
  // Coordinate warps/advect retain the material input, not the control input.
  while((velocity?vectorBypass:scalarBypass).has(node.op)&&node.a){
   const choices=node.b&&!['warp','advect'].includes(node.op)?['a','b']:['a'];
   let accepted=false;
   for(const key of choices)if(await accept(edit(g,path,value=>value[key]))){accepted=true;break;}
   if(!accepted)break;node=at(g,path);
  }
  const optional=[];
  if(STRUCTURES.includes(node.op))optional.push('driver','flow');
  if(node.op==='reaction')optional.push('seedField','feedField');
  if(node.op==='growth')optional.push('initialContours','initialField');
  if(node.treatment)optional.push('mask');
  for(const key of optional)if(node[key]){
   await accept(edit(g,path,value=>without(value,key)));node=at(g,path);
  }
  for(const key of ['pipeline','warps'])if(node[key]?.length)await list([...path,key],key==='warps'&&node.op==='deform'?1:0);
  node=at(g,path);
  for(const key of children)if(node[key]&&typeof node[key]==='object'){
   const childVelocity=key==='flow'||velocity&&['a','b'].includes(key);
   await visit([...path,key],childVelocity);
  }
 }
 // Output-first traversal: finishing stages, then compositions, then inputs.
 await list(['pipeline']);await list(['effects']);await list(['layers'],1);
 return {genome:g,checks,removed,difference:imageDifference(reference,acceptedAudit)};
}

export async function pruneDiscovery(input,options={}){
 return options.retainFields===false?pruneDiscoveryImpl(input,options):withRetainedFields(()=>pruneDiscoveryImpl(input,options));
}
