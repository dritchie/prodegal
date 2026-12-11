// Reusable candidate generator: no renderer, image model, or personal votes.
import {buildGraph} from './graph/graph.js';
import {generate,featureMap} from './library-v3.mjs';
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
 const r=seededRandom(seed^0x197715),first=generate(seed,config.libraryVersion,undefined,undefined,config),symmetry=first.choices.symmetry;
 const exploratory=config.iteration===0||r()<config.exploration,candidates=[];
 const count=exploratory?1:config.pool;
 for(let j=0;j<count;j++){
  const sample=j===0?first:generate(Math.floor(r()*4294967296),config.libraryVersion,symmetry,config.preserveRadialMass?first.choices.field==='radial':undefined,config),nodes=countNodes(sample.genome);
  const features=enrich(featureMap(sample.genome,sample.choices,sample.edits,true),sample.choices,sample.edits,config.featureMode,sample.genome);
  const prediction=(config.predictor?.intercept??0)+Object.entries(features).reduce((s,[k,v])=>s+(config.predictor?.weights[k]??0)*v,0);
  const objective=Math.max(-2.5,Math.min(2.5,prediction))-config.lambda*(Math.log(nodes)-normalization.logNodesMean)/normalization.logNodesSD;
  candidates.push({...sample,nodes,features,prediction,objective});
 }
 const max=Math.max(...candidates.map(c=>c.objective)),ws=candidates.map(c=>Math.exp((c.objective-max)/config.temperature)),total=ws.reduce((s,x)=>s+x,0);let draw=r()*total,selected=candidates.at(-1);for(let j=0;j<candidates.length;j++){draw-=ws[j];if(draw<=0){selected=candidates[j];break;}}
 return {...selected,exploratory,candidates:count};
}
