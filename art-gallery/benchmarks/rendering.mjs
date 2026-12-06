// Deterministic CPU rendering workload. Run with node --cpu-prof for a DevTools profile.
// Sequential timings include JIT warmup; later methods reuse parent caches.
import {performance} from 'node:perf_hooks';
import {makeGenome,rng} from '../dist/genetics.js';
import {renderPixels} from '../dist/engine.js';
import {renderHybrid,auditHybrid,chooseAudited} from '../dist/hybrid-renderer.js';
import {makeHybrid} from '../dist/hybrid-genome.js';
const results=[];function measure(label,fn){const t=performance.now();fn();results.push({label,ms:Math.round(performance.now()-t)});}
const a=makeGenome(rng(34)),b=makeGenome(rng(78));
for(const seed of [34,78,10,20,55,100]){const g=makeGenome(rng(seed));measure(`source ${seed} 420`,()=>renderPixels(g,420));}
for(const [index,method] of ['mask','advect','coupled','grow','recursive'].entries()){const g=makeHybrid(a,b,method,rng(100+index));measure(`${method} audit (shared parent caches)`,()=>auditHybrid(g));measure(`${method} preview 420`,()=>renderHybrid(g,420));measure(`${method} preview warm 420`,()=>renderHybrid(g,420));}
for(const size of [64,420]){const {renderHybrid:isolatedRender}=await import('../dist/hybrid-renderer.js?profile='+size);const g=makeHybrid(a,b,'mask',rng(999));measure(`cold mask preview ${size}`,()=>isolatedRender(g,size));}
console.log(JSON.stringify({node:process.version,results},null,2));
