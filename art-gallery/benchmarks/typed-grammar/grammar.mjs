import {SOURCES,OPERATORS,TREATMENTS,EFFECTS,rng,palettes,leaf} from '../../dist/genetics.js';
import {patternOps} from '../../dist/pattern-format.js';
import {settingsFor,priorsFor,sampleHybridControls} from '../../dist/node-sampling.js';
import {randomSymmetry} from '../../dist/spatial.js';
import {randomTransform} from '../../dist/spatial-transforms.js';
import {WARP_TYPES} from '../../dist/coordinate-warps.js';
import {ACTIVE_HYBRID_METHODS} from '../../dist/hybrid-methods.js';
export const exhausted=Symbol('field and artwork budget exceeded');
const materials=['glaze','relief','iridescent'];
const stages=[...EFFECTS,...materials,'transform','deform'];
const choices=[...SOURCES,'constant'];
export function draw(seed,stats={}){
 const r=rng(seed),int=n=>Math.floor(r()*n),pick=a=>a[int(a.length)],key=()=>int(2**30);
 // Sample every exposed control independently over its bounded domain.
 function params(n){
  Object.assign(n,settingsFor(n));
  for(const [k,p] of Object.entries(priorsFor(n))){
   if(p.values)n[k]=pick(p.values);
   else n[k]=p.integer?p.min+int(p.max-p.min+1):p.min+r()*(p.max-p.min);
  }
  if(n.op==='reaction'){n.feedRate=r()*.1;n.killRate=r()*.1}
  if(n.op==='growth')n.initialPoints=Math.min(n.initialPoints,n.maxCurvePoints);
  if(n.op==='deposition')n.maxDeposition=Math.max(n.minDeposition,n.maxDeposition);
  return n;
 }
 // Each binary blend starts a separate scope for its second input. This
 // prevents a warped copy or a second setting of a shared field from
 // rejoining its original through a mask, nested artwork or channel.
 let pool={scalar:[],velocity:[]},budget=96;
 function independent(fn){
  const previous=pool;
  pool={scalar:[],velocity:[]};
  try{return fn()}finally{pool=previous}
 }
 function port(type,d,construct){
  if(--budget<0)throw exhausted;
  const prior=pool[type];
  if(prior.length&&int(prior.length+constructors[type])<prior.length){stats.shared=true;return pick(prior);}
  const n=construct(d);
  prior.push(n);
  return n;
 }
 const constructors={scalar:choices.length+OPERATORS.length+2,velocity:9};
 const scalar=d=>port('scalar',d,newScalar),velocity=d=>port('velocity',d,newVelocity);
 function source(op,d){
  if(op==='constant')return {op,value:r()};
  const n=params(leaf(r,op,false));
  if(d>0){
   if(['growth','branches','fracture','tiles','physarum','deposition','gabor','flame'].includes(op)&&r()<.5)n.driver=scalar(d-1);
   if(['growth','branches','physarum','deposition','gabor'].includes(op)&&r()<.5)n.flow=velocity(d-1);
   if(op==='growth'&&r()<.5)n.initialContours={op:'isocontour',a:scalar(d-1),isoLevel:r()};
   if(op==='reaction')for(const k of ['seedField','feedField'])if(r()<.5)n[k]=scalar(d-1);
  }
  return n;
 }
 function warp(d){
  const type=pick(WARP_TYPES),w={type,seed:key(),amount:r(),angle:r(),frequency:r(),phase:r(),cx:r()-.5,cy:r()-.5,reverse:r()<.5};
  if(['displace','curl'].includes(type))w.driver=scalar(d);
  if(type==='flow')w.flow=velocity(d);
  return params(w);
 }
 function newVelocity(d){
  const options=['directionField','gradient','curl','vector'];
  options.push('fluid');
  if(d>0)options.push('add','mix','transform','vectorChannel');
  const op=pick(options),n={op,amount:r()};
  if(op==='fluid')return source(op,0);
  if(op==='vectorChannel')return {op,artwork:art(d-1)};
  if(op==='vector')return params({...n,x:scalar(d-1),y:scalar(d-1)});
  if(op==='transform')return {op,inputType:'velocity',a:velocity(d-1),symmetry:randomTransform(r)};
  if(['add','mix'].includes(op))return {...n,inputType:'velocity',a:velocity(d-1),b:independent(()=>velocity(d-1))};
  return params({...n,field:scalar(d-1),turns:r()*4});
 }
 function newScalar(d){

  const op=pick([...choices,...(d>0?[...OPERATORS,'field','artworkChannel']:[])]);
  if(choices.includes(op))return op==='fluid'?{op:'field',field:source(op,d)}:source(op,d);
  if(op==='artworkChannel')return {op,channel:pick(['luminance','height','density','edge','distance','normalX','normalY','speed','vorticity','orientation','chemA','chemB','coverage','age','region','thickness','tangent']),artwork:art(d-1)};
  if(op==='field')return {op,field:scalar(d-1)};
  if(op==='patternChannel'){
   const pattern=pick(patternOps);
   return {op,channel:pick(['value','coverage']),source:params({op:pattern,field:scalar(d-1),seed:key(),...(pattern==='traceFlow'?{flow:velocity(d-1)}:{})})};
  }
  const n={op,a:scalar(d-1),amount:r()};
  if(['add','mix','multiply','difference','warp'].includes(op))n.b=independent(()=>scalar(d-1));
  if(op==='advect')n.flow=velocity(d-1);
  if(op==='deform')n.warps=[warp(d-1)];
  if(op==='symmetry')n.symmetry=randomSymmetry(r);
  if(op==='transform')n.symmetry=randomTransform(r);
  if(op==='isocontour')n.isoLevel=r();
  return params(n);
 }
 function stage(op,d){
  if(op==='transform')return {op,symmetry:randomTransform(r)};
  if(op==='deform')return {op,warps:Array.from({length:1+int(3)},()=>warp(d-1))};
  const n={op,amount:r(),angle:r(),light:r(),frequency:r()};
  if(materials.includes(op)&&r()<.5)n.field=r()<.5?scalar(d-1):{op:'channel',parent:'self',channel:pick(['height','density','luminance','edge'])};
  if(op==='chromaticDispersion'&&r()<.5)n.guide=scalar(d-1);
  if(r()<.5)n.mask=independent(()=>scalar(d-1));
  return params(n);
 }
 function layer(treatment,d,base){
  const n={treatment,field:scalar(d),palette:int(palettes.length),light:r(),frequency:r(),opacity:base?1:r(),blend:base?'normal':pick(['normal','screen','multiply','difference','softlight'])};
  if(treatment==='filaments')n.flow=velocity(d-1);
  if(r()<.5)n.mask=independent(()=>scalar(d-1));
  if(treatment==='applyPalette'&&r()<.5)n.alpha=independent(()=>scalar(d-1));
  return params(n);
 }
 // Expand an image port backwards. Each additional stage, layer and
 // hybrid competes with termination, including inside channel readers.
 function art(d){
  if(--budget<0)throw exhausted;
  const pipeline=[];
  let op;
  for(;;){
   const options=[...TREATMENTS,...(d>0?[...stages.map(s=>'stage:'+s),'composite',...ACTIVE_HYBRID_METHODS.map(m=>'hybrid:'+m)]:[])];
   op=pick(options);
   if(!op.startsWith('stage:'))break;
   pipeline.unshift(stage(op.slice(6),d--));
   if(pipeline.length===8)d=0;
  }
  if(op.startsWith('hybrid:')){
   const nodes={};
   function parent(prefix){
    const g=independent(()=>art(d-1));
    if(g.version===2){nodes[prefix]={kind:'source',genome:g};return prefix}
    for(const [k,n] of Object.entries(g.graph.nodes))nodes[prefix+k]=n.kind==='source'?n:{...n,a:prefix+n.a,b:prefix+n.b};
    return prefix+g.graph.root;
   }
   const h={kind:'hybrid',seed:key(),method:op.slice(7),a:parent('a'),b:parent('b'),stack:[],amount:r(),detail:r(),variant:int(4),materialChannel:pick(['height','density','luminance','distance']),guideChannel:'height',mask:{op:'constant',value:.5},pipeline};
   sampleHybridControls(h,r);nodes.root=h;
   return {version:3,fieldFormat:'literal-v1',seed:key(),graph:{root:'root',nodes}};
  }
  const composite=op==='composite';
  const layers=[layer(composite?pick(TREATMENTS):op,d,true)];
  if(composite)do{
   layers.push(independent(()=>layer(pick(TREATMENTS),d-1,false)));
  }while(layers.length<4&&r()<.5);
  return {version:2,fieldFormat:'literal-v1',seed:key(),layers,effects:[],pipeline};
 }
 return art(8);
}
