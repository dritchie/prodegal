import test from 'node:test';import assert from 'node:assert/strict';
import {ABSTRACTIONS,createRun,stepRun,nextDecision,finishRun,compileRun} from '../art-gallery/dist/guided-generation.js';
import {SOURCES,OPERATORS,TREATMENTS,EFFECTS} from '../art-gallery/dist/genetics.js';
import {patternOps,patternTreatment} from '../art-gallery/dist/pattern-format.js';
import {WARP_TYPES} from '../art-gallery/dist/coordinate-warps.js';
import {SYMMETRY_MODES} from '../art-gallery/dist/composed-generator.js';
import {ACTIVE_HYBRID_METHODS} from '../art-gallery/dist/hybrid-methods.js';
import {encodePrograms,decodePrograms} from '../art-gallery/dist/program-format.js';
import {validateProgram} from '../art-gallery/dist/hybrid-genome.js';
import {buildGraph} from '../graph-viewer/graph.js';
export function exampleFor(decision,option,seed=812){let run=createRun(seed);while(nextDecision(run.choices)?.id!==decision){const a=nextDecision(run.choices);if(!a)throw Error(`Unreachable ${decision}`);let selected=a.options[0]?.id;if(a.id==='appearance'&&['marks','guide','density','velocity'].includes(decision))selected='graphic';if(a.id==='region'&&decision==='guide')selected='offset';if(a.id==='marks'&&['guide','density','velocity'].includes(decision))selected='flow';if(a.id==='detailWeave'&&decision.startsWith('branch'))selected='etched';if(a.id==='imageBlend'&&decision==='branchMix')selected='shade';if(a.id==='selective'&&['branchCoverage','branchLight'].includes(decision))selected='light';if(a.id==='branchAlignment'&&decision==='branchDisplacement')selected='deform';run=stepRun(run,selected);}run=stepRun(run,option);return finishRun(run);}
const patternFor=Object.fromEntries(Object.entries(patternTreatment).map(([op,t])=>[t,op]));
const expected=new Set([...SOURCES,...OPERATORS,...TREATMENTS.map(t=>patternFor[t]??t),...EFFECTS,...patternOps,'constant','field','channel','artworkChannel','vectorChannel','fluidChannel','vector','gradient','curl','directionField','composite','previousComposite','output',...ACTIVE_HYBRID_METHODS.map(x=>'hybrid:'+x)]);
test('all current language nodes, typed arithmetic, mappings and deformations have executable abstraction routes',()=>{const ops=new Set(),warps=new Set(),symmetries=new Set(),typed=new Set();function walk(x){if(!x||typeof x!=='object')return;if(x.op){ops.add(x.op);if(x.inputType==='velocity')typed.add(x.op);}if(x.kind==='hybrid')ops.add('hybrid:'+x.method);if(WARP_TYPES.includes(x.type))warps.add(x.type);if(x.symmetry?.mode)symmetries.add(x.symmetry.mode);for(const [k,v]of Object.entries(x))if(!['generationTrace','lineage'].includes(k))walk(v);}
 for(const a of ABSTRACTIONS)for(const o of a.options){assert.ok(o.prior>0);const g=compileRun(exampleFor(a.id,o.id));validateProgram(g);const saved=encodePrograms(g);validateProgram(decodePrograms(saved));walk(saved);for(const n of buildGraph(g).nodes)ops.add(n.op);}
 assert.deepEqual([...expected].filter(x=>!ops.has(x)),[],'missing language nodes');assert.deepEqual([...WARP_TYPES].filter(x=>!warps.has(x)),[],'missing deformations');assert.deepEqual([...SYMMETRY_MODES].filter(x=>!symmetries.has(x)),[],'missing mappings');for(const op of ['add','mix','transform'])assert.ok(typed.has(op),`${op} velocity route`);
});
