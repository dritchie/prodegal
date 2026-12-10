import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGenome,rng,SOURCES,OPERATORS,TREATMENTS,EFFECTS} from './dist/genetics.js';
import {patternOps,patternTreatment} from './dist/pattern-format.js';
import {WARP_TYPES} from './dist/coordinate-warps.js';
import {SYMMETRY_MODES,APPEARANCE_INSERTIONS} from './dist/composed-generator.js';
import {ACTIVE_HYBRID_METHODS,isLegacyHybrid} from './dist/hybrid-methods.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {validateProgram} from './dist/hybrid-genome.js';
import {buildGraph} from '../graph-viewer/graph.js';

// Public vocabulary catalogs are the contract, not a list inferred from what
// the generator happens to produce. Adapter/output operations are checked too.
const patternFor=Object.fromEntries(Object.entries(patternTreatment).map(([op,treatment])=>[treatment,op]));
const expected=new Set([...SOURCES,...OPERATORS,...TREATMENTS.map(t=>patternFor[t]??t),...EFFECTS,...patternOps,
 'constant','field','channel','artworkChannel','vectorChannel','fluidChannel','vector','gradient','curl','directionField','composite','previousComposite','output',
 ...ACTIVE_HYBRID_METHODS.map(m=>'hybrid:'+m)]);
function inventory(value,found){
 if(!value||typeof value!=='object')return;
 if(value.op){found.ops.add(value.op);if(value.inputType==='velocity')found.typed.add(value.op);}
 if(value.kind==='hybrid'){found.ops.add('hybrid:'+value.method);assert(!isLegacyHybrid(value.method));}
 if(value.type&&WARP_TYPES.includes(value.type))found.warps.add(value.type);
 if(value.symmetry?.mode)found.symmetries.add(value.symmetry.mode);
 for(const [key,v]of Object.entries(value))if(key!=='lineage')inventory(v,found);
}
test('every current language operation has a reachable initial-discovery route',()=>{
 const found={ops:new Set(),warps:new Set(),symmetries:new Set(),typed:new Set()},insertions=new Set();
 for(let seed=0;seed<1600;seed++){
  const g=makeGenome(rng(seed));validateProgram(g);
  const saved=encodePrograms(g);validateProgram(decodePrograms(saved));inventory(saved,found);
  for(const i of g.lineage.insertions)insertions.add(i.kind);
 }
 // Output is a real terminal node, synthesized by the graph adapter.
 for(const n of buildGraph(makeGenome(rng(1))).nodes)found.ops.add(n.op);
 for(const op of expected)assert(found.ops.has(op),`${op} is unreachable from initial discovery`);
 for(const op of ['add','mix','transform'])assert(found.typed.has(op),`${op} cannot operate on velocity`);
 assert.deepEqual(found.warps,new Set(WARP_TYPES));assert.deepEqual(found.symmetries,new Set(SYMMETRY_MODES));assert.deepEqual(insertions,new Set(APPEARANCE_INSERTIONS));
 for(const op of ['fold','legacyGuidedComposite','chromatic','vectorMix','vectorAdd','vectorTransform'])assert(!found.ops.has(op),`legacy/alias ${op} was emitted`);
});
