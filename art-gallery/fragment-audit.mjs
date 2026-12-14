// Offline reachability check. Each chip set must produce an actual edit
// on a different seed. Forced selection only bypasses the random draw.
import assert from 'node:assert/strict';
import {guidedBatch,seededRandom,compileRun,createRun,finishRun} from './dist/gallery-generator.js';
import {aspects,fragmentLibrary,composeFragments} from './dist/gallery/fragments.js';
import {assertDistinctBlends} from './dist/guided-blends.js';
import {validateProgram} from './dist/hybrid-genome.js';

const donors=guidedBatch(undefined,seededRandom(120),600);
const candidates=[...donors,...guidedBatch(undefined,seededRandom(688),2400),
 // A Trace Flow drawing with an embedded artwork driving its field.
 compileRun(finishRun(createRun(462016367)))];
const graph=g=>g.graph??g.layers;
const content=({generationTrace,lineage,...g})=>JSON.stringify(g);
let tested=0,passed=0,rejected=0;
const missing=[];
for(const source of donors){
 const roles=aspects(source).map(p=>p.role);
 for(let mask=1;mask<2**roles.length;mask++){
  const enabled=roles.filter((_,i)=>mask&(1<<i));
  const library=fragmentLibrary({mixingBoard:[{g:source,enabled,active:true,groups:[enabled]}]});
  assert.equal(library.length,1);
  const [unit]=library;
  const fragmentOverrides={[unit.role]:unit.key};
  tested++;
  const found=candidates.some(g=>{
   if(g.seed===source.seed)return false;
   const t=g.generationTrace;
   const copy={...g,lineage:{...g.lineage},generationTrace:{...t,choices:{...t.choices}}};
   const result=composeFragments(copy,{seed:g.seed,beta:1,choices:{},weights:{},library,fragmentOverrides});
   if(result.generationTrace.fragmentSteps.some(d=>d.rejected))rejected++;
   if(!result.generationTrace.choices.reuse.length||content(result)===content(g))return false;
   validateProgram(result);
   assertDistinctBlends(result);
   const replay=compileRun(result.generationTrace);
   assert.deepEqual(graph(replay),graph(result));
   assert.equal(content(replay),content(result));
   return true;
  });
  if(found)passed++;
  else missing.push([source.seed,unit.label]);
 }
}
console.log({tested,passed,rejected,missing});
assert.equal(missing.length,0);
