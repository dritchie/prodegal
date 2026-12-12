// Reusable candidate generator: no renderer, image model, or personal votes.
import {buildGraph} from './graph/graph.js';
import {generate,featureMap,paletteBin} from './library-v6.mjs';
import {seededRandom} from './engine/guided-generation.js';
export function enrich(features,c,edits,mode=0,genome){
 const f={...features};
 if(mode>=1){
  for(const [a,b] of [['field','tonality'],['field','composition'],['appearance','composition'],['appearance','tonality'],['surface','tonality'],['field','articulation'],['field','marks'],['rewrite','deformation'],['appearance','sourceScale'],['surface','lighting']])f[`context:${a}=${c[a]??edits[a]??'native'}|${b}=${c[b]??edits[b]??'native'}`]=1;
  for(const category of ['appearance','surface','field'])for(const [k,v] of Object.entries(features))if(k.startsWith('color:')&&(category!=='field'||['contrast','chroma','neutral'].some(s=>k.includes(s))))f[`palette-context:${category}=${c[category]??'none'}|${k}`]=v;
 }
 if(mode>=2&&genome){
  const values={};function walk(n){if(!n||typeof n!=='object')return;const op=n.op??n.treatment;if(op)for(const [k,v] of Object.entries(n))if(typeof v==='number'&&!['seed','palette','version'].includes(k)&&Math.abs(v)<1e6)(values[`parameter:${op}:${k}`]??=[]).push(Math.sign(v)*Math.log1p(Math.abs(v)));for(const [k,v] of Object.entries(n))if(!['generationTrace','lineage'].includes(k))walk(v);}walk(genome);
  for(const [k,vs] of Object.entries(values))f[k]=vs.reduce((a,b)=>a+b,0)/vs.length;
 }
 return f;
}
export function sampleCandidate(seed,config,normalization,countNodes=g=>buildGraph(g).nodes.length){
 const r=seededRandom(seed^0x197715),strataRng=seededRandom(seed^0x349721),reference=generate(seed,config.libraryVersion,undefined,undefined,config.optimizePriors?{libraryPriors:config.libraryPriors,optimizePriors:true}:{}),symmetry=reference.choices.symmetry,radial=reference.choices.field==='radial';
 let sourceTarget=config.sourceMode==='fixed'?config.fixedSource:config.sourceMode==='prior'?reference.choices.field:undefined;
 if(config.sourceMode==='balanced'){
  if(radial)sourceTarget='radial';else{const opts=Object.entries(config.fieldWeights).filter(([key])=>key!=='radial');let draw=strataRng()*opts.reduce((s,[,w])=>s+w,0);sourceTarget=opts.at(-1)[0];for(const [key,w] of opts){draw-=w;if(draw<=0){sourceTarget=key;break;}}}
 }
 // Stratify by material family before ranking to prevent domination by flow marks.
 const styleDraw=seededRandom(seed^0x49abc1)();
 const family=styleDraw<config.graphicShare?'graphic':styleDraw<config.graphicShare+.30?'relief':styleDraw<config.graphicShare+.48?'texture':reference.choices.appearance;
 const soft=['gradient','atmosphere'].includes(family);
 const useMarks=soft&&config.softFlow&&seededRandom(seed^0xb71c9)()<(config.markShare??1);
 const patch=config.styleOverride??{};
 const appearance=patch.appearance??(useMarks?'graphic':family);
 const constraints={...config,forcedChoices:{appearance,...(useMarks?{marks:config.softFlow==='mixed'?(seededRandom(seed^0x99177)()<.5?'flow':'contours'):config.softFlow}:{}),...(config.shapeSoftFields&&['gradient','atmosphere'].includes(appearance)?{deformation:'curl'}:{}),...patch},sourceTarget,hueAnchor:config.preserveHueMass?reference.choices.palette.latents[0]:undefined,paletteReference:reference.choices.palette,paletteTarget:config.preservePaletteMass?paletteBin(reference.choices.palette):undefined},first=generate(seed,config.libraryVersion,symmetry,config.preserveRadialMass?radial:undefined,constraints);
 const exploratory=config.iteration===0||r()<config.exploration,candidates=[];
 const count=exploratory?1:config.pool;
 for(let j=0;j<count;j++){
  const sample=j===0?first:generate(Math.floor(r()*4294967296),config.libraryVersion,symmetry,config.preserveRadialMass?radial:undefined,constraints),nodes=countNodes(sample.genome);
  const features=enrich(featureMap(sample.genome,sample.choices,sample.edits,true),sample.choices,sample.edits,config.featureMode,sample.genome);
  features['structure:tonalCurl']=Number(sample.choices.deformation==='curl'&&['waves','gyroid','terrain','gabor','cells','ridged'].includes(sample.choices.field)&&appearance!=='graphic');
  features['structure:tonalAccent']=Number(sample.choices.accent==='contours'&&['waves','gyroid','terrain','gabor','cells','ridged'].includes(sample.choices.field)&&appearance!=='graphic');
  const prediction=(config.predictor?.intercept??0)+Object.entries(features).reduce((s,[k,v])=>s+(config.predictor?.weights[k]??0)*v,0);
  const objective=Math.max(-2.5,Math.min(2.5,prediction))-config.lambda*(Math.log(nodes)-normalization.logNodesMean)/normalization.logNodesSD;
  candidates.push({...sample,nodes,features,prediction,objective});
 }
 const max=Math.max(...candidates.map(c=>c.objective)),ws=candidates.map(c=>Math.exp((c.objective-max)/config.temperature)),total=ws.reduce((s,x)=>s+x,0);let draw=r()*total,selected=candidates.at(-1);for(let j=0;j<candidates.length;j++){draw-=ws[j];if(draw<=0){selected=candidates[j];break;}}
 return {...selected,exploratory,candidates:count};
}

// Route by the original sampled plan, never by its measured image score.
export function route(seed,choices,policy){
 const draw=seededRandom(seed^0x782ab)();
 const key=choices.marks && policy[choices.marks]?choices.marks:choices.appearance;
 return (policy[key]??[]).find(rule=>draw<rule.until)?.patch;
}
export function sampleStyle(seed,config,norm,control){
 const base=control??sampleCandidate(seed,config,norm);
 const original=base.choices.appearance;
 if(config.mixtures){
  const u=(Math.imul(seed,0x9e3779b1)>>>0)/4294967296;
  const item=config.mixtures[original]?.find(item=>u<item.until);
  if(!item)return base;
  config={...config,stylePolicy:item.policy,boldInk:item.boldInk};
 }
 const patch=route(seed,base.choices,config.stylePolicy);
 const result=patch?sampleCandidate(seed,{...config,styleOverride:patch},norm):base;
 if(config.boldInk&&['hatch','contours'].includes(result.choices.marks)){
  // Isolate the mask from shared tone fields, exactly as for saved programs.
  result.genome=JSON.parse(JSON.stringify(result.genome));
  strengthen(result.genome);
  result.nodes=buildGraph(result.genome).nodes.length;
 }
 return result;
}
export function strengthen(genome){
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(n.op==='hatching'||n.op==='contourBands'){
   n.lineFrequency*=.68;n.lineWidth=Math.min(.48,n.lineWidth*1.75);
   if(n.op==='hatching')n.hatchSlope*=.55;
  }
  Object.values(n).forEach(visit);
 }
 if(!genome.layers){visit(genome.graph);return;}
 const ground=genome.layers[0].colors[0];
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 const target=rgb(ground).reduce((a,b)=>a+b)<382?255:0;
 for(const layer of genome.layers){
  if(!layer.mask)continue;
  visit(layer.mask);
  layer.colors=layer.colors.map(h=>'#'+rgb(h).map(v=>Math.round(.72*v+.28*target).toString(16).padStart(2,'0')).join(''));
 }
}
