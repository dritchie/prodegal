import {makeGenome,mutate,crossover,rng} from '../../dist/genetics.js';
import {configureGpu,gpuDiagnostics} from '../../dist/gpu.js?v=sparse-growth-1';
import {inspectGrowthInput} from '../../dist/growth-input-policy.js';
self.onmessage=({data})=>{try{configureGpu(data.gpu);let checked=0;const programs=[],start=performance.now();function inspect(n){if(!n||typeof n!=='object')return;if(n.op==='growth'){checked++;if(!inspectGrowthInput(n).accepted)throw Error('Rejected growth input escaped generation');}for(const [k,v]of Object.entries(n))if(k!=='artwork')inspect(v);}
for(let i=0;i<80;i++){const a=makeGenome(rng(i+1)),b=makeGenome(rng(i+800));for(const g of [a,mutate(a,rng(i+1000)),crossover(a,b,rng(i+2000))]){inspect(g);programs.push(g);}}
self.postMessage({passed:true,checked,ms:performance.now()-start,programs:JSON.stringify(programs),backend:gpuDiagnostics().backend});}catch(e){self.postMessage({error:e.stack});}};
