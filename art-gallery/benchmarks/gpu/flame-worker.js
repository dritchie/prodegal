import {flameCases,flameGuide} from '../flame-fixtures.js';
import {measureSimulations,simulationCases,simulationFixture} from '../cpu-workload.js';
self.onmessage=async({data})=>{try{
 const base=data.baseline?'/baseline/dist/':'../../dist/',version=data.baseline?'?v=terrace-levels-1':'?v=terrace-levels-1',modules={...await import(base+'structures.js'+version),...await import(base+'simulation.js'+version),...await import(base+'gpu-guided.js'+version)};
 const hash=async out=>{const bytes=out.segments?new TextEncoder().encode(JSON.stringify(out)):new Uint8Array(out.buffer),digest=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');};
 const results=await measureSimulations(modules,hash,text=>self.postMessage({progress:(data.baseline?'Previous: ':'Optimized: ')+text}));
 const checks=[];for(const spec of simulationCases)checks.push({spec,hash:await hash(simulationFixture(modules,spec))});for(const spec of flameCases)checks.push({spec,hash:await hash(modules.flame(spec.node,spec.n,flameGuide))});self.postMessage({results,checks});
}catch(error){self.postMessage({error:error.stack});}};
