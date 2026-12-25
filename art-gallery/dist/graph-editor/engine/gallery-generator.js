import {hybridize,eligible,secondStructure,combineStructures} from './gallery/hybridize.js';
import {interaction,interactionPlan,applyInteraction} from './gallery/interactions.js';
import {seededRandom} from './guided-generation.js';
import {learned,continuation,boardPlanner,startingUnits,frame} from './gallery/starts.js';
import {composeFragments,fragmentFeatures,buildAround} from './gallery/fragments.js';
// Grammar 7 draws one plan. All later operations edit that plan in place.
import * as base from './guided-generation.js';
import {materialDraw,printLayout} from './gallery/construction-study.js';
import {recipe} from './gallery-prior.js';
import {finish,refineDetail,tune,strengthen} from './gallery/finishes.js';
import {assertDistinctBlends} from './guided-blends.js';
import {compactBlackGround} from './black-ground.js';
export {emptyModel,utility,legacyPaletteFeatures,graphNodes,graphDelta,seededRandom} from './guided-generation.js';

export const GRAMMAR_VERSION=7;
const scale=(id,label,intent,values)=>({id,label,intent,options:Object.entries(values).map(([id,factor])=>({
 id,label:id,prior:1/Object.keys(values).length,factor,effect:intent+' Multiply by '+factor+'.'
}))});
const sourceScale=scale('sourceScale','Source scale','Rescale frequencies in the existing field.',{broad:.5,open:.75,native:1,fine:1.5,intricate:2.2});
const markScale=scale('markScale','Mark spacing','Adjust line spacing or stroke count, compensating for thickness.',{open:.55,native:1,fine:1.8});
markScale.when=c=>['hatch','contours','flow','stipple'].includes(c.marks);

function normalize(options){
 const total=options.reduce((s,o)=>s+o.prior,0);
 return options.map(o=>({...o,prior:o.prior/total}));
}
// 30% graphic, 30% relief, 18% texture, 22% from the original grammar.
// Half the soft appearances become flow drawings.
const style={graphic:.388,relief:.344,texture:.224,gradient:.022,atmosphere:.022};
export const ABSTRACTIONS=base.ABSTRACTIONS.map(a=>{
 const allowed=recipe.allowedChoices[a.id];
 let options=normalize(a.options.filter(o=>!allowed||allowed.includes(o.id)));
 if(a.id==='appearance')options=options.map(o=>({...o,prior:style[o.id]}));
 if(a.id==='marks'){
  const flow=options.find(o=>o.id==='flow').prior*.344+.044;
  options=options.map(o=>({...o,prior:(o.id==='flow'?flow*.6:
   .344*o.prior+(['contours','hatch'].includes(o.id)?flow*.2:0))/.388}));
 }
 return {...a,options};
});
ABSTRACTIONS.splice(ABSTRACTIONS.findIndex(a=>a.id==='finish'),0,sourceScale,markScale);
const wash={id:'wash',label:'Wash drawing',intent:'Color distance-field hatching with a smooth pigment wash.',options:[
 {id:'cracks',label:'Fracture hatch',prior:.5,effect:'Track distance to fracture paths.'},
 {id:'knots',label:'Knot hatch',prior:.3,effect:'Track distance to curved tile paths.'},
 {id:'loops',label:'Loop hatch',prior:.2,effect:'Track distance to a growing loop.'}
]};
const rates=recipe.tune['motif-printMaterial'];
const material={id:'printMaterial',label:'Print material',intent:'Use the continuous height behind a geometric print to light it or guide strokes.',options:[
 {id:'matte',label:'Matte relief',prior:rates.matte,effect:'Use broad, diffuse lighting over the flat print.'},
 {id:'cast',label:'Lit ink',prior:rates.cast,effect:'Light the stepped ink with a directional highlight.'},
 {id:'smooth',label:'Soft relief',prior:rates.smooth,effect:'Shade and color the continuous surface.'},
 {id:'bristle',label:'Bristle',prior:rates.bristle,effect:'Guide short pigment strokes along the print.'},
 {id:'flat',label:'Flat print',prior:1-Object.values(rates).reduce((a,b)=>a+b),effect:'Keep the unlit print.'}
]};
export const FINISHES=[wash,material,interaction,hybridize];
export const INGREDIENTS=[...base.ABSTRACTIONS,sourceScale,markScale,...FINISHES];
export const TERMS=[...base.TERMS,...[sourceScale,markScale,...FINISHES].flatMap(a=>a.options.map(o=>({
 id:a.id+':'+o.id,label:a.label+' / '+o.label,category:a.label,name:o.label,description:o.effect,penalty:1
})))];
export function features(c,version=7){
 const f=base.features(c.keptLayout?{...c,field:undefined,surface:undefined}:c,version);
 if(version===7)for(const a of [sourceScale,markScale,...FINISHES])if(c[a.id])f[a.id+':'+c[a.id]]=1;
 return c.reuse?fragmentFeatures(f,c.reuse):f;
}
export function nextDecision(c,version=7){
 if(version!==7)return base.nextDecision(c,version);
 if(learned(c))return continuation(c,ABSTRACTIONS);
 const a=ABSTRACTIONS.find(a=>c[a.id]===undefined&&(!a.when||a.when(c)));
 if(!a)return null;
 // Fold the style-specific reroutes into the corresponding direct draws.
 const boost=(id,mass)=>({...a,options:a.options.map(o=>({...o,prior:o.prior*(1-mass)+(o.id===id?mass:0)}))});
 if(a.id==='deformation'){
  if(c.appearance==='texture')return boost('curl',.5);
  if(['gradient','atmosphere'].includes(c.appearance))return {...a,options:normalize(a.options.filter(o=>o.id==='curl'))};
 }
 if(c.appearance==='relief'){
  if(a.id==='rewrite')return boost('ridge',.25);
  if(a.id==='tonality'&&c.rewrite!=='ridge')return boost('terraced',1/3);
 }
 return a;
}
export function createPlanner(model,beta,version=7){
 const planner=base.createPlanner(model,beta,version,version===7?{abstractions:ABSTRACTIONS,terms:TERMS,nextDecision,features}:undefined);
 return version===7?boardPlanner({...planner,weights:model?.weights??{}},model?.library,ABSTRACTIONS):planner;
}
export function createRun(...args){return {...base.createRun(...args),grammarVersion:7,fieldInteractions:true,hybridize:true,library:args[1]?.library};}
export function stepRun(run,forced,planner){
 planner??=createPlanner({weights:run.weights,library:run.library},run.prior?0:run.beta,run.grammarVersion);
 // Keep the original grammar's seed stream independent of board selection.
 if(run.choices.boardStart==='fresh'){
  const next=base.stepRun({...run,steps:run.steps.slice(1)},forced,planner);
  return {...next,steps:[run.steps[0],...next.steps]};
 }
 if(!run.steps.length&&run.library?.length&&run.beta&&!run.prior)
  return {...base.stepRun({...run,seed:run.seed^0x51ade},forced,planner),seed:run.seed};
 return base.stepRun(run,forced,planner);
}
export function finishRun(run,planner=createPlanner({weights:run.weights,library:run.library},run.prior?0:run.beta,run.grammarVersion)){
 while(nextDecision(run.choices,run.grammarVersion))run=stepRun(run,undefined,planner);
 return run;
}
function rescale(g,c){
 const factor=a=>a.options.find(o=>o.id===c[a.id])?.factor??1;
 const scale=factor(sourceScale),mark=factor(markScale);
 const seen=new WeakSet();
 function visit(n){
  if(!n||typeof n!=='object'||seen.has(n))return;
  seen.add(n);
  if(['fbm','ridged','waves','gyroid','julia','gabor','shapes'].includes(n.op)){
   for(const k of ['frequency','planeFrequency','radialFrequency','carrierFrequency','cellFrequency','bandFrequency'])if(Number.isFinite(n[k]))n[k]*=scale;
  }
  if(['contourBands','hatching'].includes(n.op)&&n.lineFrequency)n.lineFrequency*=mark;
  if(c.hybridize&&c.hybridize!=='none'&&['contourBands','hatching'].includes(n.op)){
   // Hybrid fields already have more crossings per band.
   n.lineFrequency=Math.min(8,n.lineFrequency*.52);
  }
  if(n.op==='traceFlow'){n.strokeCount=Math.round(Math.min(4000,n.strokeCount*mark));n.strokeRadius/=Math.sqrt(mark);}
  if(n.op==='stipplePattern'){n.dotCount=Math.round(Math.min(40000,n.dotCount*mark));n.radiusMin/=Math.sqrt(mark);n.radiusRange/=Math.sqrt(mark);}
  for(const [k,v] of Object.entries(n))if(k!=='generationTrace'&&k!=='lineage')visit(v);
 }
 visit(g);
}
function finishChoice(run,a,draw){
 const beta=run.prior?0:run.beta;
 const masses=a.options.map(o=>o.prior*Math.exp(beta*(run.weights[a.id+':'+o.id]??0)));
 const sum=masses.reduce((a,b)=>a+b);
 const options=a.options.map((o,i)=>({...o,probability:masses[i]/sum}));

 let remaining=draw;
 const selected=options.find(o=>(remaining-=o.probability)<0)??options.at(-1);
 const recorded=run.choices[a.id];
 return {...a,draw,options,selected:recorded??selected.id,forced:!!recorded&&recorded!==selected.id};
}
function compileStart(run){
 const c={...run.choices};
 let g,anchors;
 if(c.startProgram){
  g=JSON.parse(c.startProgram);
  anchors=c.reuse.filter(p=>p.role==='start'||p.role==='partner');
 }else{
  const units=startingUnits(run),[first,partner]=units;
  g=first.whole?JSON.parse(first.template):buildAround(first,{...run,choices:c},base.compileRun);
  delete g.generationTrace;
  delete g.lineage;
  g=frame(g,run,partner);
  anchors=units.map(({key,source,name,label,components},i)=>({
   version:5,role:i?'partner':'start',key,source,name,label,
   parts:components.map(({role,key,semantics})=>({role,key,semantics}))
  }));
  if(!nextDecision(c))c.startProgram=JSON.stringify(g);
 }
 const {seed,steps,prior,beta,weights,modelGalleries}=run;
 g.lineage={kind:'preference-guided',parents:[],change:'Mixing Board starting point'};
 g.generationTrace={version:1,grammarVersion:7,seed,steps,prior,beta,weights,modelGalleries,choices:c,features:base.features(c,7)};
 if(c.startProgram&&!c.boardStart.startsWith('whole/')){
  const reuse=c.reuse?.slice(anchors.length);
  g=composeFragments(g,{...run,choices:{...c,reuse},reserved:anchors.flatMap(a=>a.parts.map(p=>p.role))});
  c.reuse=[...anchors,...(c.reuse??[])];
 }else c.reuse=anchors;
 g.generationTrace.fragmentSteps??=[];
 g.generationTrace.features=features(c);
 g.lineage.parents=[...new Set(c.reuse.map(a=>a.source))];
 return g;
}
export function compileRun(run){
 if(run.grammarVersion!==7)return base.compileRun(run);
 if(learned(run.choices))return compileStart(run);
 const c={...run.choices},seed=run.seed;
 // Fork the seed stream so existing material and palette draws stay fixed.
 const fresh=run.hybridize&&!run.library?.length&&!c.reuse&&!nextDecision(c);
 let decision;
 function combine(a){
  const b=secondStructure(a,(seed^0x73ac14bf)>>>0,seededRandom(seed^0x727bd195));
  decision=finishChoice(run,hybridize,seededRandom(seed^0x6fa37c81)());
  c.hybridize=decision.selected;
  return c.hybridize==='none'?a:combineStructures(a,b,c.hybridize);
 }
 const g=base.compileRun(run,{keepGround:true,combine:(fresh||c.hybridize)&&eligible(c)?combine:undefined});
 if(decision)g.generationTrace.hybridize=decision;
 rescale(g,c);
 if(nextDecision(c)){
  Object.assign(g.generationTrace,{grammarVersion:7,features:features(c)});
  return g;
 }
 // Isolate shared branches before modifying masks or materials.
 const genome=JSON.parse(JSON.stringify(g));
 if(['hatch','contours'].includes(c.marks)&&(Math.imul(seed,0x9e3779b1)>>>0)/4294967296<.8)strengthen(genome);
 // Source-specific motifs may replace the field. Preserve the complete
 // two-input graph and use the sampled marks, material and finish directly.
 if(decision&&c.hybridize!=='none'){
  Object.assign(genome.generationTrace,{grammarVersion:7,choices:c,features:features(c),edits:{}});
  genome.lineage.change='Hybridized structures';
  assertDistinctBlends(genome);
  return compactBlackGround(genome);
 }
 let sample=finish({genome,choices:c,seed,edits:{}},recipe.finish,seed);
 sample=refineDetail(sample,recipe.detail);
 const trace=genome.generationTrace;
 for(const [key,value] of Object.entries(recipe.tune)){
  const rule=recipe.motifRules[key],fields=recipe.gates[key];
  if(fields&&!fields.includes(c.field))continue;
  if(rule?.styles&&!rule.styles.includes(c.marks??c.appearance))continue;
  if(rule&&(Math.imul(seed,0x27d4eb2d)>>>0)/4294967296>=rule.rate)continue;
  if(key==='motif-printMaterial'){
   if(!genome.layers||!printLayout(genome))continue;
   trace.material=finishChoice(run,material,materialDraw(seed));
   c.printMaterial=trace.material.selected;
   if(c.printMaterial!=='flat')sample=tune(sample,key,c.printMaterial);
  }else if(key==='motif-distancePrint'){
   if(!sample.edits['motif-fractureInk'])continue;
   trace.wash=finishChoice(run,wash,(Math.imul(seed^(seed>>>13),3266489917)>>>0)/4294967296);
   c.wash=trace.wash.selected;
   if(c.wash!=='cracks')sample=tune(sample,key,c.wash+'/hatch/wash');
  }else sample=tune(sample,key,value);
 }
 Object.assign(trace,{grammarVersion:7,choices:c,features:features(c),edits:sample.edits});
 genome.lineage.change='Direct gallery grammar v7';
 assertDistinctBlends(genome);
 const result=composeFragments(compactBlackGround(genome),run);
 // Old traces have neither the new-run flag nor a recorded interaction.
 if((run.fieldInteractions||c.interaction)&&interactionPlan(result,seed)){
  const t=result.generationTrace;
  t.interaction=finishChoice(run,interaction,seededRandom(seed^0x3de52171)());
  t.choices.interaction=t.interaction.selected;
  applyInteraction(result,t.interaction.selected,seed);
  t.features=features(t.choices);
  assertDistinctBlends(result);
 }
 return result;
}
export function guidedBatch(model=base.emptyModel(),random=Math.random,count=12,{beta=1}={}){
 if(beta===0)model=base.emptyModel();
 const planner=createPlanner(model,beta);
 return Array.from({length:count},()=>compileRun(finishRun(createRun(Math.floor(random()*4294967296),model,{beta}),planner)));
}
