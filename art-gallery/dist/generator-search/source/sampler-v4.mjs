import {buildGraph} from './graph/graph.js';
import {generate,featureMap,BASE_ABSTRACTIONS,EDITS} from './library-v4.mjs';
import {enrich} from './sampler-v3.mjs';
import {seededRandom} from './engine/guided-generation.js';
import {samplePalette} from './engine/continuous-palette.js';
export function sampleCandidate(seed,config,normalization,countNodes=g=>buildGraph(g).nodes.length){
 const r=seededRandom(seed^0x197715),first=generate(seed,config.libraryVersion,undefined,undefined,config),symmetry=first.choices.symmetry,radial=first.choices.field==='radial';
 const exploratory=r()<config.exploration,candidates=[],seen=new Set();let evaluated=0;
 function add(sample,maxNodes=Infinity){evaluated++;const key=JSON.stringify([sample.genome.seed,sample.choices,sample.edits]);if(seen.has(key))return;seen.add(key);const nodes=countNodes(sample.genome);if(nodes>maxNodes)return;const features=enrich(featureMap(sample.genome,sample.choices,sample.edits,true),sample.choices,sample.edits,config.featureMode,sample.genome),prediction=(config.predictor?.intercept??0)+Object.entries(features).reduce((s,[k,v])=>s+(config.predictor?.weights[k]??0)*v,0),clip=config.predictionClip??2.5,objective=Math.max(-clip,Math.min(clip,prediction))-config.lambda*(Math.log(nodes)-normalization.logNodesMean)/normalization.logNodesSD;candidates.push({...sample,nodes,features,prediction,objective});}
 const count=exploratory?1:config.pool;
 for(let j=0;j<count;j++)add(j===0?first:generate(Math.floor(r()*4294967296),config.libraryVersion,symmetry,config.preserveRadialMass?radial:undefined,config));
 if(!exploratory)for(let j=0;j<(config.localSteps??0);j++){
  const elites=[...candidates].sort((a,b)=>b.objective-a.objective).slice(0,config.eliteCount??8),parent=elites[Math.floor(r()*elites.length)],choices={...parent.choices},edits={...parent.edits};
  const mutations=BASE_ABSTRACTIONS.filter(a=>a.id!=='symmetry'&&choices[a.id]!==undefined&&(a.kind==='continuous'||a.options.filter(o=>(!config.allowedChoices?.[a.id]||config.allowedChoices[a.id].includes(o.id))&&(a.id!=='field'||!config.preserveRadialMass||(o.id==='radial')===radial)).length>1)).map(a=>({kind:'choice',a}));
  for(const a of EDITS.filter(a=>(a.introduced??1)<=config.libraryVersion&&(!config.enabledEdits||config.enabledEdits.includes(a.id))))mutations.push({kind:'edit',a});mutations.push({kind:'reseed'});
  const mutation=mutations[Math.floor(r()*mutations.length)];let newSeed=parent.genome.seed;
  if(mutation.kind==='reseed')newSeed=Math.floor(r()*4294967296);
  else if(mutation.kind==='edit'){const options=mutation.a.options.filter(o=>o.id!==edits[mutation.a.id]);edits[mutation.a.id]=options[Math.floor(r()*options.length)].id;}
  else if(mutation.a.kind==='continuous')choices.palette=samplePalette(Math.floor(r()*4294967296),{},0).palette;
  else{const a=mutation.a,options=a.options.filter(o=>o.id!==choices[a.id]&&(!config.allowedChoices?.[a.id]||config.allowedChoices[a.id].includes(o.id))&&(a.id!=='field'||!config.preserveRadialMass||(o.id==='radial')===radial));choices[a.id]=options[Math.floor(r()*options.length)].id;}
  add(generate(newSeed,config.libraryVersion,symmetry,config.preserveRadialMass?radial:undefined,{...config,forcedChoices:choices,forcedEdits:edits}),config.mutationNoGrowth?parent.nodes:Infinity);
 }
 const max=Math.max(...candidates.map(c=>c.objective)),ws=candidates.map(c=>Math.exp((c.objective-max)/config.temperature));let draw=r()*ws.reduce((s,x)=>s+x,0),selected=candidates.at(-1);for(let j=0;j<candidates.length;j++){draw-=ws[j];if(draw<=0){selected=candidates[j];break;}}
 return {...selected,exploratory,candidates:evaluated};
}
