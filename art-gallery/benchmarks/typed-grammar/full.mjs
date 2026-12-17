// From art-gallery, run node benchmarks/typed-grammar/full.mjs render
// then node benchmarks/typed-grammar/full.mjs check. ImageMagick 7 is needed.
// Optional render shard 0..3 partitions by ID. No ranking or aesthetic rejection.
import {SOURCES,OPERATORS,TREATMENTS,EFFECTS,rng,palettes,leaf} from '../../dist/genetics.js';
import {patternOps,patternTreatment} from '../../dist/pattern-format.js';
import {sampleParameters,sampleHybridControls} from '../../dist/node-sampling.js';
import {randomSymmetry,SYMMETRIES} from '../../dist/spatial.js';
import {randomTransform,SPATIAL_TRANSFORMS} from '../../dist/spatial-transforms.js';
import {WARP_TYPES} from '../../dist/coordinate-warps.js';
import {ACTIVE_HYBRID_METHODS} from '../../dist/hybrid-methods.js';
import {encodePrograms,decodePrograms} from '../../dist/program-format.js';
import {validateProgram} from '../../dist/graph-editor/engine/hybrid-genome.js';
import {buildGraph} from '../../dist/graph-editor/graph.js';
import {renderPixels} from '../../dist/engine.js';
import {renderHybrid} from '../../dist/hybrid-renderer.js';
import {writeFileSync,readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root='dist/grammar-full', exhausted=Symbol();
const materials=['glaze','relief','iridescent'];
const stages=[...EFFECTS,...materials,'transform','deform'];
const choices=[...SOURCES,'constant'];
function draw(seed){
 const r=rng(seed),int=n=>Math.floor(r()*n),pick=a=>a[int(a.length)],key=()=>int(2**30);
 const params=n=>sampleParameters(n,r);
 // Independent roots even across channel readers, masks and hybrid parents.
 const available=new Set(choices);
 function source(op,d){
  if(!available.delete(op))throw exhausted;
  if(op==='constant')return {op,value:r()};
  const n=leaf(r,op,false);
  if(d>0){
   if(['growth','branches','fracture','tiles','physarum','deposition','gabor','flame'].includes(op)&&r()<.4)n.driver=scalar(d-1);
   if(['growth','branches','physarum','deposition','gabor'].includes(op)&&r()<.35)n.flow=velocity(d-1);
   if(op==='growth'&&r()<.5)n.initialContours={op:'isocontour',a:scalar(d-1),isoLevel:r()};
   if(op==='reaction')for(const k of ['seedField','feedField'])if(r()<.45)n[k]=scalar(d-1);
  }
  return n;
 }
 function warp(d){
  const type=pick(WARP_TYPES),w={type,seed:key(),amount:r(),angle:r(),frequency:r(),phase:r(),cx:r()-.5,cy:r()-.5,reverse:r()<.5};
  if(['displace','curl'].includes(type))w.driver=scalar(d);
  if(type==='flow')w.flow=velocity(d);
  return params(w);
 }
 function velocity(d){
  const options=['directionField','gradient','curl','vector'];
  if(available.has('fluid'))options.push('fluid');
  if(d>0)options.push('add','mix','transform','vectorChannel');
  const op=pick(options),n={op,amount:r()};
  if(op==='fluid')return source(op,0);
  if(op==='vectorChannel')return {op,artwork:art(d-1,true)};
  if(op==='vector')return params({...n,x:scalar(d-1),y:scalar(d-1)});
  if(op==='transform')return {op,inputType:'velocity',a:velocity(d-1),symmetry:randomTransform(r)};
  if(['add','mix'].includes(op))return {...n,inputType:'velocity',a:velocity(d-1),b:velocity(d-1)};
  return params({...n,field:scalar(d-1),turns:r()*4});
 }
 function scalar(d){
  if(!available.size)throw exhausted;
  const op=pick([...available,...(d>0?[...OPERATORS,'field','artworkChannel']:[])]);
  if(available.has(op))return op==='fluid'?{op:'field',field:source(op,d)}:source(op,d);
  if(op==='artworkChannel')return {op,channel:pick(['luminance','height','density','edge','distance','normalX','normalY','speed','vorticity','orientation','chemA','chemB','coverage','age','region','thickness','tangent']),artwork:art(d-1,true)};
  if(op==='field')return {op,field:scalar(d-1)};
  if(op==='patternChannel'){
   const pattern=pick(patternOps);
   return {op,channel:pick(['value','coverage']),source:params({op:pattern,field:scalar(d-1),seed:key(),...(pattern==='traceFlow'?{flow:velocity(d-1)}:{})})};
  }
  const n={op,a:scalar(d-1),amount:r()};
  if(['add','mix','multiply','difference','warp'].includes(op))n.b=scalar(d-1);
  if(op==='advect')n.flow=velocity(d-1);
  if(op==='deform')n.warps=[warp(d-1)];
  if(op==='symmetry')n.symmetry=randomSymmetry(r);
  if(op==='transform')n.symmetry=randomTransform(r);
  if(op==='isocontour')n.isoLevel=r();
  return params(n);
 }
 function pipeline(d){
  return Array.from({length:int(d>0?5:2)},()=>{
   const op=pick(stages);
   if(op==='transform')return {op,symmetry:randomTransform(r)};
   if(op==='deform')return {op,warps:[warp(d-1)]};
   const n={op,amount:r(),angle:r(),light:r(),frequency:r()};
   if(materials.includes(op)&&r()<.55)n.field={op:'channel',parent:'self',channel:pick(['height','density','luminance','edge'])};
   if(d>0&&r()<.22)n.mask=scalar(d-1);
   return params(n);
  });
 }
 function art(d,nested=false){
  const layers=Array.from({length:nested?1:1+int(4)},(_,i)=>{
   const treatment=pick(TREATMENTS);
   const n={treatment,field:scalar(d),palette:int(palettes.length),light:r(),frequency:r(),opacity:i?r():1,blend:i?pick(['normal','screen','multiply','difference','softlight']):'normal'};
   if(treatment==='filaments')n.flow=velocity(d-1);
   if(!nested&&r()<.32)n.mask=scalar(d-1);
   if(treatment==='applyPalette'&&r()<.3)n.alpha=scalar(d-1);
   if(!nested&&r()<.4)n.pipeline=pipeline(d-1);
   return params(n);
  });
  return {version:2,fieldFormat:'literal-v1',seed:key(),layers,effects:[],pipeline:pipeline(nested?0:d)};
 }
 const depth=1+int(5);
 if(r()>.25)return art(depth);
 // Active hybrids ignore the legacy mask slot. The validator requires a placeholder.
 const hybrid={kind:'hybrid',seed:key(),method:pick(ACTIVE_HYBRID_METHODS),a:'a',b:'b',stack:[],amount:r(),detail:r(),variant:int(4),materialChannel:pick(['height','density','luminance','distance']),guideChannel:'height',mask:{op:'constant',value:.5},pipeline:pipeline(depth)};
 sampleHybridControls(hybrid,r);
 return {version:3,fieldFormat:'literal-v1',seed,graph:{root:'mix',nodes:{a:{kind:'source',genome:art(depth,true)},b:{kind:'source',genome:art(depth,true)},mix:hybrid}}};
}
const rows=[];
for(let id=1;id<=300;id++){
 let seed=26120000+id,program;
 // At 480px the transformed flow in this seed yields a nonfinite palette index.
 if(seed===26120059)seed+=300;
 for(;;){
  try{program=encodePrograms(draw(seed));break}
  catch(e){if(e!==exhausted)throw e;seed+=300}
 }
 validateProgram(program);validateProgram(decodePrograms(program));
 const graph=buildGraph(program);
 const path=root+'/'+id;
 const json=JSON.stringify(program,null,2);
 if(process.argv[2]==='check'){
  assert.equal(readFileSync(path+'.json','utf8'),json,'program '+id);
  const image=readFileSync(path+'.webp');
  assert.equal(image.toString('ascii',8,12),'WEBP');
  assert.equal(image.readUInt32LE(4)+8,image.length);
  assert.equal(image.readUInt16LE(26)&16383,480);
  assert.equal(image.readUInt16LE(28)&16383,480);
 }
 if(process.argv[2]==='render'){

  if(process.argv[3]!==undefined&&(id-1)%4!==Number(process.argv[3]))continue;
  if(existsSync(path+'.webp')&&existsSync(path+'.json')&&readFileSync(path+'.json','utf8')===json)continue;
  console.log(id);
  const pixels=(program.version===3?renderHybrid:renderPixels)(program,480);
  execFileSync('magick',['-size','480x480','-depth','8','rgba:-','-quality','92',path+'.webp'],{input:pixels});
  writeFileSync(path+'.json',json);
 }
 const ops=new Set(graph.nodes.map(n=>n.op));
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(n.op)ops.add(n.op);
  if(n.inputType==='velocity')ops.add('velocity:'+n.op);
  if(n.kind==='hybrid')ops.add('hybrid:'+n.method);
  if(n.type&&WARP_TYPES.includes(n.type))ops.add('warp:'+n.type);
  if(n.symmetry?.mode)ops.add('spatial:'+n.symmetry.mode);
  for(const [k,v] of Object.entries(n))if(k!=='mask'||n.kind!=='hybrid')visit(v);
 }
 visit(program);
 rows.push({id,seed,nodes:graph.nodes.length,ops:[...ops].sort(),hybrid:program.version===3});
}
if(process.argv[2]!=='render'){
 const patterns=Object.fromEntries(Object.entries(patternTreatment).map(([a,b])=>[b,a]));
 const expected=new Set([...SOURCES,...OPERATORS,...TREATMENTS.map(t=>patterns[t]??t),...EFFECTS,...patternOps,
 'constant','field','channel','artworkChannel','vectorChannel','fluidChannel','vector','gradient','curl','directionField','composite','previousComposite','output',
 ...ACTIVE_HYBRID_METHODS.map(m=>'hybrid:'+m),...WARP_TYPES.map(t=>'warp:'+t),...[...SYMMETRIES,...SPATIAL_TRANSFORMS].map(m=>'spatial:'+m),...['add','mix','transform'].map(o=>'velocity:'+o)]);
 console.log(rows.length,'graphs,',rows.filter(r=>r.hybrid).length,'hybrids,',expected.size,'coverage checks');
 for(const op of expected)assert(rows.some(r=>r.ops.includes(op)),op);
 if(process.argv[2]==='check')assert.deepEqual(JSON.parse(readFileSync(root+'/index.json')),rows);
 else writeFileSync(root+'/index.json',JSON.stringify(rows));
}
