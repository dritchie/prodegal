// Apply a finishing operation to the shared scalar field before palette mapping.
import {sampleStyle} from './sampler-v9.mjs';
import {buildGraph} from './graph/graph.js';
import {finish as applyFinish} from '../../gallery/finishes.js';
export function finish(sample,recipe,seed){
 const result=applyFinish(sample,recipe,seed);
 if(result!==sample)result.nodes=buildGraph(result.genome).nodes.length;
 return result;
}
export function sampleFinished(seed,c,norm){
 const base=sampleStyle(seed,c,norm);
 base.genome=JSON.parse(JSON.stringify(base.genome));
 return finish(base,c.finish,seed);
}
