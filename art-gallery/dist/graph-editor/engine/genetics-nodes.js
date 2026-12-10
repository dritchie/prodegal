import {sampleParameters,mutateParameters,sampleHybridControls,sampleSpatial,priorsFor} from './node-sampling.js';
export const generationPolicy={sampleHybridControls,expression:randomMask,prepare:node=>repairGrowthInputs(node,randomContourCandidate,rng(node.seed??0))};
import {isVectorExpression} from './expression-types.js?v=sparse-growth-1';
import {assignPalette} from './color-harmony.js';
import {randomTransform as legacyRandomTransform,spatialLabel,spatialFeatures} from './spatial-transforms.js?v=sparse-growth-1';
import {STRUCTURES} from './structures.js?v=sparse-growth-1';
import {repairGrowthInputs} from './growth-input-policy.js';
import {WARP_TYPES,WARP_LABELS} from './coordinate-warps.js?v=sparse-growth-1';
import {poeticName} from './names.js?v=sparse-growth-1';
import {SHAPES,randomSpatial as legacyRandomSpatial} from './spatial.js?v=sparse-growth-1';
// Bounded, typed genetic programs. Every field node produces a scalar texture;
// vector fields are explicit inputs to advection and streamline renderers.
export {rng, palettes} from './legacy-engine.js?v=sparse-growth-1';
import {rng,palettes} from './legacy-engine.js?v=sparse-growth-1';
export const SOURCES=['reaction','fluid','fbm','ridged','cells','waves','gyroid','shapes','julia',...STRUCTURES];
export const OPERATORS=['mix','multiply','difference','warp','advect','terrace','symmetry','transform','deform','invert','ridge','threshold','add','normalize','linearRemap','isocontour','distanceTransform','patternChannel'];
export const TREATMENTS=['applyPalette','contours','relief','ink','filaments','stipple','iridescent','glaze'];
export const EFFECTS=['bloom','soften','directional','chromaticDispersion','grain','vignette'];
export const labels={isocontour:'Isocontour',distanceTransform:'Distance Transform',deform:'Coordinate deformation',invert:'Inversion',ridge:'Ridge',threshold:'Threshold',field:'Scalar expression',channel:'Artwork channel',artworkChannel:'Saved artwork channel',gradient:'Gradient velocity',curl:'Contour velocity',vector:'Vector components',vectorMix:'Mix',vectorTransform:'Transformed velocity',vectorChannel:'Artwork velocity',constant:'Constant',radial:'Radial waves',noise:'Fractal noise',transform:'Spatial transform',growth:'Differential Curve Growth',branches:'Branching veins',fracture:'Stress fractures',flame:'Fractal flame',tiles:'Connected tile grammar',deposition:'Pigment deposition',gabor:'Oriented Gabor fibers',physarum:'Chemotactic networks',iridescent:'Thin-film iridescence',glaze:'Absorbing pigment glaze',reaction:'Reaction–diffusion',fluid:'Fluid dye',fbm:'Fractal noise',ridged:'Ridged turbulence',cells:'Voronoi cells',waves:'Interference',gyroid:'Gyroid section',shapes:'Distance geometry',julia:'Julia fractal',add:'Add',mix:'Mix',multiply:'Multiply',linearRemap:'Linear Remap',normalize:'Normalize',difference:'Difference',warp:'Domain warp',advect:'Fluid advection',symmetry:'Spatial symmetry',fold:'Legacy Fold',terrace:'Terracing',applyPalette:'Apply Palette',contours:'Isolines',relief:'Relief lighting',ink:'Etched ink',filaments:'Streamlines',stipple:'Stippling',bloom:'Bloom',soften:'Soft diffusion',directional:'Directional blur',chromatic:'Chromatic Dispersion',chromaticDispersion:'Chromatic Dispersion',grain:'Film grain',vignette:'Vignette'};
export const pick=(r,a)=>a[Math.floor(r()*a.length)];
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const clone=x=>JSON.parse(JSON.stringify(x));
const randomTransform=r=>sampleSpatial(legacyRandomTransform(r),r);
const randomSpatial=r=>sampleSpatial(legacyRandomSpatial(r),r);
// Typed graph productions. Inputs use a shallow, inexpensive field vocabulary;
// expensive simulations remain features rather than recursively multiplying.
const INPUT_SOURCES=['fbm','cells','waves','gyroid','shapes'];
const FLOW_STRUCTURES=['growth','branches','physarum','deposition','gabor'];
export function leaf(r,op=pick(r,SOURCES),inputs=true){
 const node={op,seed:Math.floor(r()*2147483647),scale:.18+r()*.75,detail:r(),bias:r()};
 if(op==='shapes'){
  const family=r();
  Object.assign(node,family<.15?{shape:pick(r,['circle','band','spots']),profile:'soft'}:family<.3?{shape:'circle',profile:'bands',frequency:2+r()*3}:{shape:pick(r,SHAPES),profile:pick(r,['fill','bands','outline'])});
  if(inputs&&r()<.4)node.warps=[randomWarp(r)];
 }
 if(STRUCTURES.includes(op)){
  if(inputs&&r()<.6)node.driver=leaf(r,pick(r,INPUT_SOURCES),false);
  if(inputs&&FLOW_STRUCTURES.includes(op)&&r()<.35)node.flow=randomVector(r);
  if(['growth','branches','fracture','tiles'].includes(op))node.channel=pick(r,['density','density','density','age','region','thickness','orientation']);
 }
 if(op==='reaction'&&inputs){
  if(r()<.3)node.seedField=leaf(r,pick(r,['shapes','waves','cells']),false);
  if(r()<.3)node.feedField=leaf(r,pick(r,INPUT_SOURCES),false);
 }
 if(['fbm','ridged'].includes(op))Object.assign(node,{frequency:2+node.scale*12,basis:'value',octaves:5,lacunarity:2.03,persistence:.5});
 sampleParameters(node,r);
 // The controls above are now explicit. Do not keep obsolete coupled knobs.
 delete node.scale;delete node.detail;delete node.bias;
 if(op==='growth'&&inputs&&r()<.45){node.initialContours=randomContourCandidate(r);repairGrowthInputs(node,randomContourCandidate,r);}
 if(op==='flame'&&r()<.55)node.transforms=Array.from({length:node.transformCount},()=>({angle:r()*Math.PI*2,scale:node.transformScaleMin+r()*node.transformScaleRange,x:(r()-.5)*node.transformTranslationRange,y:(r()-.5)*node.transformTranslationRange,variation:Math.floor(r()*4)}));
 return node;
}
export function randomContours(r){
 const node={op:'growth',initialContours:randomContourCandidate(r)};
 repairGrowthInputs(node,randomContourCandidate,r);return node.initialContours;
}
function randomContourCandidate(r){
 // Diverse contour candidates; bound() measures their actual extracted geometry.
 const kind=pick(r,['shape','rings','waves','gyroid','noise','branches','fracture','tiles','growth','traceFlow','contourBands','hatching']);
 if(['branches','fracture','tiles','growth'].includes(kind)){
  const n=leaf(r,kind,false);delete n.channel;
  if(kind==='branches')Object.assign(n,{iterations:40,maxPoints:180,attractorCount:100,maxChildren:2,baseWidth:.002,thicknessScale:.0003});
  if(kind==='fracture')Object.assign(n,{iterations:25,initialCracks:2,maxTips:8,branchProbability:.015,crackWidth:.002});
  if(kind==='tiles')Object.assign(n,{gridSize:3,strokeWidth:.002,connectionProbability:.3});
  if(kind==='growth')Object.assign(n,{iterations:25,retainHistory:false,maxCurvePoints:180,strokeWidth:.002});
  return n;
 }
 if(['traceFlow','contourBands','hatching'].includes(kind)){
  const field={...leaf(r,'waves',false),planeFrequency:1,radialFrequency:1,modulation:0};
  return {op:kind,seed:Math.floor(r()*2147483647),field,lineFrequency:2,lineWidth:.035,lineSharpness:80,baseCoverage:0,hatchSlope:.5,strokeCount:8,steps:24,strokeOpacity:1,strokeRadius:.7,speedScale:1,...(kind==='traceFlow'?{flow:{op:'directionField',field:{op:'constant',value:r()},amount:1,turns:1}}:{})};
 }
 let a;
 if(kind==='shape')a={...leaf(r,'shapes',false),shape:pick(r,['circle','star','box','triangle','heart','cross']),profile:'fill',coordinateScale:.9+r()*.9};
 else if(kind==='rings')a={op:'shapes',shape:'circle',profile:'bands',x:.35+r()*.3,y:.35+r()*.3,frequency:1.5+r()*2,phase:r()*Math.PI*2};
 else if(kind==='noise')a={...leaf(r,'fbm',false),frequency:1+r()*2,octaves:2};
 else a={...leaf(r,kind,false),frequency:1.2+r()*1.8,...(kind==='waves'?{planeFrequency:2,radialFrequency:2,modulation:r()*.4}:{})};
 return {op:'isocontour',a,isoLevel:.4+r()*.2,width:.001+r()*.002};
}
export function randomWarp(r){const type=pick(r,WARP_TYPES);return sampleParameters({type,amount:.2+r()*.45,frequency:r(),phase:r(),angle:r(),cx:(r()-.5)*.35,cy:(r()-.5)*.35,seed:Math.floor(r()*2147483647),reverse:r()<.5,...(['displace','curl'].includes(type)?{driver:leaf(r,pick(r,INPUT_SOURCES),false)}:{}),...(type==='flow'?{flow:leaf(r,'fluid',false)}:{})},r);}
export function tree(r,depth=2){
 if(depth===0||r()<.3)return leaf(r);
 const op=pick(r,OPERATORS);
 if(op==='symmetry'||op==='transform')return {op,amount:r(),symmetry:op==='transform'?randomTransform(r):randomSpatial(r),a:tree(r,depth-1)};
 if(op==='isocontour')return randomContours(r);
 if(op==='patternChannel')return randomPattern(r);
 const node={op,amount:.15+r()*.7,a:tree(r,depth-1)};
 if(['mix','multiply','difference','warp','add'].includes(op))node.b=tree(r,depth-1);
 if(op==='advect')node.flow=randomVector(r);
 if(op==='deform')node.warps=[randomWarp(r)];
 sampleParameters(node,r);
 // Keep arithmetic and distances in the useful palette/threshold domain.
 return ['add','distanceTransform'].includes(op)?{op:'normalize',a:node}:node;
}
export function randomPattern(r){
 const op=pick(r,['contourBands','hatching','stipplePattern','traceFlow']);
 const source=sampleParameters({op,seed:Math.floor(r()*2147483647),field:leaf(r,pick(r,INPUT_SOURCES),false),...(op==='traceFlow'?{flow:randomVector(r,0)}:{})},r);
 return {op:'patternChannel',source,channel:pick(r,['coverage','value'])};
}
export function randomMask(r,depth,channels){
 function scalar(d){
  if(d===0||r()<.35)return r()<.65?{op:'channel',parent:pick(r,['a','b']),channel:pick(r,channels)}:leaf(r,pick(r,INPUT_SOURCES),false);
  const op=pick(r,['mix','multiply','difference','threshold','warp','invert','ridge','linearRemap']);
  return sampleParameters({op,amount:.2+r()*.6,a:scalar(d-1),...(['mix','multiply','difference','warp'].includes(op)?{b:scalar(d-1)}:{})},r);
 }
 return {op:'field',field:scalar(depth)};
}
export const VECTOR_OPS=['gradient','curl','vector','mix','add','vectorChannel'];
export function walk(n,out=[]){if(!n)return out;out.push(n);for(const k of ['source','a','b','field','flow','driver','initialContours','initialField','seedField','feedField','x','y'])if(n[k])walk(n[k],out);for(const w of n.warps??[]){walk(w.driver,out);walk(w.flow,out)}return out}
function scalarNodes(root){const out=[];function visit(n,velocity=false){if(!n||typeof n!=='object')return;if(!velocity&&!isVectorExpression(n))out.push(n);for(const key of ['a','b','field','driver','initialContours','seedField','feedField','x','y'])if(n[key])visit(n[key],['a','b'].includes(key)&&isVectorExpression(n));if(n.flow)visit(n.flow,true);for(const w of n.warps??[]){visit(w.driver);visit(w.flow,true);}}visit(root);return out;}
export function stageNodes(stages){return (stages??[]).flatMap(s=>[...walk(s.guide),...walk(s.field),...walk(s.mask),...(s.warps??[]).flatMap(w=>[...walk(w.driver),...walk(w.flow)])]);}
export function randomVector(r,depth=1){
 const op=pick(r,depth?['fluid','gradient','curl','directionField','vector','mix','add','transform']:['fluid','gradient','curl','directionField','vector']);
 if(op==='fluid')return leaf(r,'fluid',false);
 if(op==='transform')return {op,inputType:'velocity',symmetry:randomTransform(r),a:randomVector(r,0)};
 if(['mix','add'].includes(op))return {op,inputType:'velocity',amount:op==='add'?.35:.2+r()*.6,a:randomVector(r,0),b:randomVector(r,0)};
 if(op==='vector')return sampleParameters({op,amount:.5,x:leaf(r,'fbm',false),y:leaf(r,'fbm',false)},r);
 return sampleParameters({op,amount:.3+r()*.6,turns:1,field:leaf(r,pick(r,INPUT_SOURCES),false)},r);
}
export function randomStage(r){const op=pick(r,[...EFFECTS,'glaze','relief','iridescent','deform','transform']);return op==='deform'?{op,warps:[randomWarp(r)]}:op==='transform'?{op,symmetry:randomTransform(r)}:sampleParameters({op,amount:.2+r()*.5,angle:r(),light:r(),frequency:r(),...(r()<.25?{mask:leaf(r,pick(r,INPUT_SOURCES),false)}:{})},r);}
export function programNodes(g){return [...stageNodes(g.pipeline),...g.layers.flatMap(l=>[...walk(l.field),...walk(l.alpha),...walk(l.mask),...stageNodes(l.pipeline),...(l.treatment==='filaments'&&l.flow?walk(l.flow):[])])]}
function newLayer(r,base=false){
 const treatment=pick(r,base?['applyPalette','relief','contours']:TREATMENTS);
 const layer={...(r()<.25?{symmetry:randomSpatial(r)}:{}),field:base&&r()<.4?leaf(r):tree(r,2),mask:!base&&r()<.35?leaf(r,pick(r,INPUT_SOURCES),false):null,
  ...(treatment==='filaments'?{flow:randomVector(r)}:{}),...(r()<.2?{pipeline:[randomStage(r)]}:{}),
  treatment,blend:base?'normal':pick(r,['normal','screen','multiply','difference','softlight']),opacity:base?1:.3+r()*.45,palette:Math.floor(r()*palettes.length),frequency:.2+r()*.7,light:r()};
 return sampleParameters(layer,r);
}
function changeTreatment(layer,treatment,r){
 // Remove parameters of the previous material before sampling the next one.
 const old=priorsFor(layer);for(const key of Object.keys(old))delete layer[key];
 layer.treatment=treatment;if(treatment==='filaments')layer.flow??=randomVector(r);else delete layer.flow;
 sampleParameters(layer,r);
}
export function randomComposition(r){return {mode:pick(r,['island','void','diagonal','clusters']),x:.2+r()*.6,y:.2+r()*.6,radius:.18+r()*.3,softness:.06+r()*.15,angle:r()*6.283,strength:.45+r()*.5};}
export function makeGenome(r=Math.random){
 const g={version:2,fieldFormat:'literal-v1',...(r()<.45?{composition:randomComposition(r)}:{}),...(r()<.18?{symmetry:randomSpatial(r)}:{}),seed:Math.floor(r()*2147483647),
  layers:Array.from({length:r()<.7?2:3},(_,i)=>newLayer(r,i===0)),effects:[],lineage:{kind:'discovery',generator:'nodes-v1',parents:[]}};
 // Keep geometry legible: zero to two finishing effects, without duplicates.
 const effects=[...EFFECTS],count=pick(r,[0,1,1,2]);
 for(let i=0;i<count;i++){const at=Math.floor(r()*effects.length),op=effects.splice(at,1)[0];g.effects.push(sampleParameters({op,amount:.2+r()*.5,angle:r()},r));}
 return assignPalette(bound(g),r);
}
export function bound(g){g.layers=g.layers.slice(0,4);const trim=(n,depth=0)=>{if(depth>=4&&(n.a||n.driver||n.field||n.initialContours||n.initialField||n.seedField||n.feedField))return leaf(rng(n.seed??g.seed),isVectorExpression(n)?'fluid':'fbm');for(const k of ['field','initialContours','initialField','seedField','feedField','x','y'])if(n[k]&&!(n.op==='growth'&&['initialContours','initialField'].includes(k)))n[k]=trim(n[k],depth+1);if(n.warps){n.warps=n.warps.slice(0,3);for(const w of n.warps){if(w.driver)w.driver=trim(w.driver,depth+1);if(w.flow)w.flow=trim(w.flow,depth+1)}}if(n.driver)n.driver=trim(n.driver,depth+1);if(n.flow)n.flow=trim(n.flow,depth+1);if(n.a)n.a=trim(n.a,depth+1);if(n.b)n.b=trim(n.b,depth+1);return n};for(const l of g.layers){l.field=trim(l.field);if(l.mask)l.mask=trim(l.mask);if(l.flow)l.flow=trim(l.flow);if(l.pipeline){l.pipeline=l.pipeline.slice(-8);for(const s of l.pipeline){for(const k of ['mask','field'])if(s[k])s[k]=trim(s[k]);if(s.warps)s.warps=s.warps.slice(0,3);}}}if(g.pipeline)g.pipeline=g.pipeline.slice(-8);g.effects=g.effects.slice(0,5);return repairGrowthInputs(g,randomContourCandidate,rng(g.seed))}
export function signature(g){return JSON.stringify({layers:g.layers,effects:g.effects,composition:g.composition,symmetry:g.symmetry,pipeline:g.pipeline,renderSeed:g.renderSeed,colorPalette:g.colorPalette})}
export function id(g){return g.version===2?`v2-${g.seed}`:`v1-${g.seed}-${g.family}-${g.palette}`}
export function crossover(a,b,r=Math.random){const g=clone(a);g.seed=Math.floor(r()*2147483647);const target=pick(r,g.layers),donor=pick(r,b.layers);const candidates=scalarNodes(donor.field);const subtree=clone(pick(r,candidates));const slots=[{parent:target,key:'field'}];function collect(n){for(const k of ['a','b'])if(n[k]){slots.push({parent:n,key:k});collect(n[k])}}collect(target.field);const slot=pick(r,slots);slot.parent[slot.key]=subtree;
// Inherit a complete visual layer too: both parents contribute even when a
// subtree replacement happens to replace a whole recipient field.
const inherited=clone(donor);inherited.opacity=Math.min(.72,inherited.opacity);if(g.layers.length<4)g.layers.push(inherited);else g.layers[(g.layers.indexOf(target)+1)%g.layers.length]=inherited;
if(b.effects.length&&r()<.7){const e=clone(pick(r,b.effects));g.effects=g.effects.filter(x=>x.op!==e.op);g.effects.push(e)}
const flamesA=programNodes(g).filter(n=>n.op==='flame'&&n.transforms),flamesB=programNodes(b).filter(n=>n.op==='flame'&&n.transforms);if(flamesA.length&&flamesB.length)flamesA[0].transforms=[...flamesA[0].transforms.slice(0,3),...clone(flamesB[0].transforms.slice(0,3))];if(b.composition&&r()<.5)g.composition=clone(b.composition);
g.lineage={kind:'crossover',parents:[id(a),id(b)]};return assignPalette(bound(g),r)}
export function mutate(parent,r=Math.random,strength=.5){const g=clone(parent);g.seed=Math.floor(r()*2147483647);const layer=pick(r,g.layers),op=pick(r,['insert','replace','remove','layer','treatment','effect','parameter','symmetry','shape','coordinate','composition','structure','transform','pipeline','velocity','chemistry','reference','contours','inputs']);if(op==='contours'){const targets=programNodes(g).filter(n=>n.op==='growth');if(targets.length){const target=pick(r,targets);if(target.initialContours&&r()<.2)delete target.initialContours;else target.initialContours=randomContours(r);}else layer.field={...leaf(r,'growth'),initialContours:randomContours(r)};}else if(op==='inputs'){const targets=programNodes(g).filter(n=>STRUCTURES.includes(n.op)||n.op==='reaction');if(targets.length){const target=pick(r,targets),keys=target.op==='reaction'?['seedField','feedField']:FLOW_STRUCTURES.includes(target.op)?['driver','flow']:['driver'],key=pick(r,keys);if(target[key]&&r()<.2)delete target[key];else target[key]=key==='flow'?randomVector(r):leaf(r,pick(r,INPUT_SOURCES),false);}}else if(op==='pipeline'){const target=r()<.5?g:layer;target.pipeline??=[];if(target.pipeline.length&&r()<.25)target.pipeline.splice(Math.floor(r()*target.pipeline.length),1);else target.pipeline.push(randomStage(r));}else if(op==='velocity'){layer.flow=randomVector(r);layer.field={op:'advect',amount:.2+r()*.5,a:layer.field,flow:randomVector(r)};}else if(op==='chemistry'){layer.field={...leaf(r,'reaction'),seedField:layer.field,feedField:tree(r,1)};}else if(op==='reference'){if(JSON.stringify(parent).length<12000&&!JSON.stringify(parent).includes('artworkChannel'))layer.field={op:'artworkChannel',artwork:clone(parent),channel:pick(r,['height','density','edge','distance'])};else layer.field={op:'invert',a:layer.field};}else if(op==='transform'){const transform=randomTransform(r);if(r()<.5)layer.field={op:'transform',symmetry:transform,a:layer.field};else {const old=g.symmetry;g.symmetry=old?{mode:'sequence',steps:[...(old.mode==='sequence'?old.steps:[old]).slice(-2),transform]}:transform;}}else if(op==='composition'){g.composition=randomComposition(r);}else if(op==='structure'){const structure=leaf(r,pick(r,STRUCTURES));structure.driver=layer.field;layer.field=structure;}else if(op==='coordinate'){const shapes=programNodes(g).filter(n=>n.op==='shapes');const target=shapes.length?pick(r,shapes):null;if(target){target.warps??=[];if(target.warps.length&&r()<.3)target.warps.splice(Math.floor(r()*target.warps.length),1);else if(target.warps.length<3)target.warps.push(randomWarp(r));else target.warps[Math.floor(r()*3)]=randomWarp(r)}else layer.field={op:'mix',amount:.5,a:layer.field,b:leaf(r,'shapes')};}else if(op==='symmetry'){if(r()<.4)g.symmetry=randomSpatial(r);else if(layer.symmetry&&r()<.2)delete layer.symmetry;else layer.symmetry=randomSpatial(r)}else if(op==='shape'){layer.field={...leaf(r,'shapes')};}else if(op==='insert'){layer.field={op:pick(r,['warp','mix','difference','multiply']),amount:.25+r()*.5,a:layer.field,b:tree(r,1)}}else if(op==='replace'){const nodes=scalarNodes(layer.field),target=pick(r,nodes);const replacement=tree(r,1);Object.keys(target).forEach(k=>delete target[k]);Object.assign(target,replacement)}else if(op==='remove'){layer.field=clone(layer.field.a??leaf(r))}else if(op==='layer'){if(g.layers.length>2&&r()<.5)g.layers.splice(g.layers.indexOf(layer),1);else if(g.layers.length<4)g.layers.push(newLayer(r))}else if(op==='treatment'){changeTreatment(layer,pick(r,TREATMENTS),r);layer.blend=pick(r,['screen','normal','multiply','softlight','difference'])}else if(op==='effect'){const e=sampleParameters({op:pick(r,EFFECTS),amount:.2+r()*.7,angle:r()},r);g.effects=g.effects.filter(x=>x.op!==e.op);g.effects.push(e)}
const nodes=programNodes(g),stages=[...(g.pipeline??[]),...g.layers.flatMap(l=>l.pipeline??[]),...g.effects],warps=[...nodes,...stages].flatMap(n=>n.warps??[]),spatial=[g,...g.layers,...nodes,...stages].flatMap(n=>n.symmetry?.mode==='sequence'?n.symmetry.steps:n.symmetry?[n.symmetry]:[]),targets=[...nodes,...g.layers,...stages,...warps,...spatial];
for(let i=0,count=op==='parameter'?2:1;i<count;i++)if(targets.length)mutateParameters(pick(r,targets),r,strength);
if(nodes.length&&r()<.15){const n=pick(r,nodes);if(n.seed!==undefined)n.seed=Math.floor(r()*2147483647);}
if(r()<.15){const n=pick(r,nodes.filter(n=>n.transforms));if(n?.transforms?.length){const t=pick(r,n.transforms);t.angle+=(r()-.5);t.scale=clamp(t.scale+(r()-.5)*.15,.2,.8);if(r()<.3)t.variation=Math.floor(r()*4);}}
if(r()<.12){const structural=nodes.filter(n=>STRUCTURES.includes(n.op)&&n.channel);if(structural.length)pick(r,structural).channel=pick(r,['density','age','region','thickness','orientation']);}
if(r()<.25)layer.palette=Math.floor(r()*palettes.length);if(r()<.3)layer.frequency=r();if(r()<.3)layer.opacity=.25+r()*.7;
g.lineage={kind:'mutation',generator:'nodes-v1',parents:[id(parent)],change:op};return assignPalette(bound(g),r)}
export function features(g){const f={};const add=(k,w=1)=>f[k]=(f[k]??0)+w;spatialFeatures(g.symmetry,add);if(g.composition)add(`composition:${g.composition.mode}`);for(const l of g.layers){for(const n of walk(l.field)){add(`node:${n.op}`);spatialFeatures(n.symmetry,add);for(const w of n.warps??[])add(`warp:${w.type}`);if(n.a)add(`edge:${n.op}:${n.a.op}`,.8);if(n.b)add(`edge:${n.op}:${n.b.op}`,.8)}spatialFeatures(l.symmetry,add);add(`style:${l.treatment}`,2);add(`blend:${l.blend}`,.6);add(`palette:${l.palette}`,1);if(l.mask)add(`mask:${l.mask.op}`)}for(const e of g.effects)add(`fx:${e.op}`,1.2);for(const s of [g,...g.layers].flatMap(x=>x.pipeline??[])){add(`stage:${s.op}`,1.2);for(const w of s.warps??[])add(`warp:${w.type}`);}return f}
export function similarity(a,b){const x=features(a),y=features(b);let dot=0,xx=0,yy=0;for(const k in x){dot+=x[k]*(y[k]??0);xx+=x[k]**2}for(const k in y)yy+=y[k]**2;return dot/Math.sqrt(xx*yy||1)}
export function preference(g,feedback){let pos=0,neg=0;for(const f of feedback){if(f.g.version!==2)continue;const s=similarity(g,f.g)**3;if(f.vote>0)pos=Math.max(pos,s);else neg=Math.max(neg,s)}return pos-neg*.85}
export function nextBatch(feedback=[],exploration=.5,r=Math.random){const usable=feedback.filter(f=>f.g.version===2),likes=usable.filter(f=>f.vote>0).map(f=>f.g);const pool=[];for(let i=0;i<100;i++){let g;if(likes.length>1&&r()<.65){const a=pick(r,likes),b=pick(r,likes.filter(b=>id(b)!==id(a)));g=crossover(a,b,r);if(r()<exploration){const lineage=g.lineage;g=mutate(g,r,exploration);g.lineage={...lineage,change:g.lineage.change}}}else if(likes.length&&r()<.8)g=mutate(pick(r,likes),r,.3+exploration*.6);else g=makeGenome(r);pool.push(g)}
const batch=[],seen=new Set(),exploreCount=Math.max(2,Math.round(2+exploration*4));for(let i=0;i<12;i++){const explore=i>=12-exploreCount;let winner=-1,best=-Infinity;for(let j=0;j<pool.length;j++){const g=pool[j];if(seen.has(signature(g)))continue;if(likes.length>1&&i<3&&g.lineage.kind!=='crossover')continue;const diversity=batch.length?1-Math.max(...batch.map(b=>similarity(g,b))):1;const rejection=Math.max(0,...usable.filter(f=>f.vote<0).map(f=>similarity(g,f.g)**3));const score=preference(g,usable)*(explore?.15:1)-rejection*2+diversity*(1.1+exploration)+r()*.015;if(score>best){best=score;winner=j}}const g=winner>=0?pool.splice(winner,1)[0]:makeGenome(r);seen.add(signature(g));batch.push(g)}return batch}
export function ingredients(g){const nodes=programNodes(g);return [...new Set([...[g,...g.layers].flatMap(x=>(x.pipeline??[]).map(s=>s.op==='transform'?spatialLabel(s.symmetry):s.op==='deform'?s.warps.map(w=>WARP_LABELS[w.type]).join(' → '):labels[s.op])),...nodes.filter(n=>!n.a).map(n=>n.op==='shapes'&&n.shape?`${n.shape} SDF`:labels[n.op]),...[g,...g.layers,...nodes].filter(n=>n.symmetry).map(n=>spatialLabel(n.symmetry))])]}
export const name=poeticName;
export function describe(n){if(n.op==='artworkChannel')return `Saved artwork ${n.channel}`;if(n.op==='channel')return `${n.parent??'self'}.${n.channel}`;if(n.op==='deform')return `${n.warps.map(w=>WARP_LABELS[w.type]).join(' → ')}(${describe(n.a)})`;if(n.op==='reaction'&&(n.seedField||n.feedField))return `Reaction–diffusion(seed: ${n.seedField?describe(n.seedField):'default'}, feed: ${n.feedField?describe(n.feedField):'default'})`;if(isVectorExpression(n))return `${labels[n.op]}${n.field?'('+describe(n.field)+')':''}`;if(!n.a)return n.op==='shapes'&&n.shape?`${n.shape} SDF (${n.profile??'bands'})${n.warps?.length?' ← '+n.warps.map(w=>WARP_LABELS[w.type]+(w.driver?' ['+describe(w.driver)+']':'')).join(' → '):''}`:labels[n.op];if(n.op==='symmetry'||n.op==='transform')return `${spatialLabel(n.symmetry)}(${describe(n.a)})`;return `${labels[n.op]}(${describe(n.a)}${n.b?`, ${describe(n.b)}`:''}${n.flow?', Fluid velocity':''})`}
