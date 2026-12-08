import {hybridSettings} from './operation-settings.js';
import {pipelineSupported} from './gpu-pipeline.js?v=operation-controls-1';
// A mixed graph keeps every simulation's complete input cone on the established
// evaluator. Only image operations downstream of those boundaries move to GPU.
const methods=new Set(['mask','shade','advect','relief','multiscale','effects','chromaticDispersion','iridescent','grow','fracture','deposit','recursive','coupled','guided']);
const simulations=new Set(['guided','coupled','grow','fracture','deposit','recursive']);
export function residentNodeSupported(node,n){
 if(!pipelineSupported(node.pipeline,n))return false;
 if(node.kind==='source')return pipelineSupported(node.genome.pipeline,n)&&pipelineSupported(node.genome.effects,n)&&!node.genome.layers?.some(l=>!pipelineSupported(l.pipeline,n))&& node.genome.effects.every(e=>['bloom','soften','directional','chromatic','vignette','grain'].includes(e.op));
 return [node.method,...node.stack].every(method=>methods.has(method)&&!(method==='guided'&&!['height','distance'].includes(node.guideChannel))&&!(method==='grow'&&['growth','physarum'].includes(node.structure))&&!(method==='multiscale'&&n*hybridSettings(node,method).blurRadius*Math.max(1,hybridSettings(node,method).backgroundRadiusRatio)>64)&&!(method==='shade'&&n*hybridSettings(node,method).blurRadius>64));
}
export function mixedGraphBoundaries(graph,n){
 if(n<192)return null;
 const seen=new Set();let needsBoundary=false;
 function inspect(key){if(seen.has(key))return;seen.add(key);const node=graph.nodes[key];if(!residentNodeSupported(node,n))needsBoundary=true;if(node.kind!=='source'){inspect(node.a);inspect(node.b);}}inspect(graph.root);
 if(!needsBoundary)return null;
 const cuts=new Set(),visited=new Set();
 function visit(key){if(visited.has(key))return;visited.add(key);const node=graph.nodes[key];if(!residentNodeSupported(node,n)||node.kind!=='source'&&[node.method,...node.stack].some(m=>simulations.has(m))){cuts.add(key);return;}if(node.kind!=='source'){visit(node.a);visit(node.b);}}visit(graph.root);
 return cuts.has(graph.root)?null:cuts;
}
