// Reusable candidate generator: no renderer, image model, or personal votes.
import {buildGraph} from './graph/graph.js';
import {generate,featureMap} from './library.mjs';
import {seededRandom} from './engine/guided-generation.js';
export function sampleCandidate(seed,config,normalization,countNodes=g=>buildGraph(g).nodes.length){
 const r=seededRandom(seed^0x197715),first=generate(seed,config.libraryVersion),symmetry=first.choices.symmetry;
 const exploratory=config.iteration===0||r()<config.exploration,candidates=[];
 const count=exploratory?1:config.pool;
 for(let j=0;j<count;j++){
  const sample=j===0?first:generate(Math.floor(r()*4294967296),config.libraryVersion,symmetry,config.preserveRadialMass?first.choices.field==='radial':undefined),nodes=countNodes(sample.genome);
  const features=featureMap(sample.genome,sample.choices,sample.edits,true);
  const prediction=(config.predictor?.intercept??0)+Object.entries(features).reduce((s,[k,v])=>s+(config.predictor?.weights[k]??0)*v,0);
  const objective=Math.max(-2.5,Math.min(2.5,prediction))-config.lambda*(Math.log(nodes)-normalization.logNodesMean)/normalization.logNodesSD;
  candidates.push({...sample,nodes,features,prediction,objective});
 }
 const max=Math.max(...candidates.map(c=>c.objective)),ws=candidates.map(c=>Math.exp((c.objective-max)/config.temperature)),total=ws.reduce((s,x)=>s+x,0);let draw=r()*total,selected=candidates.at(-1);for(let j=0;j<candidates.length;j++){draw-=ws[j];if(draw<=0){selected=candidates[j];break;}}
 return {...selected,exploratory,candidates:count};
}
