import test from 'node:test';import assert from 'node:assert/strict';
import {generatorControls,generatorInputs,generatorSpec} from './generator-controls.js';import {buildGraph} from './graph.js';import {parameterSections,parameterRows} from './inspector.js';import {examples} from './examples.js';
const controls=(op,extra={})=>generatorControls({op,params:{seed:1,scale:.5,detail:.5,bias:.5,...extra}});
test('generator inspectors omit fields that have no effect and give retained controls meaningful labels',()=>{
 const expected={cells:['seed','detail','bias'],gyroid:['seed','scale'],waves:['seed','scale','detail'],julia:['seed','detail','bias'],physarum:['seed'],deposition:['seed','detail','bias'],branches:['seed'],tiles:['seed','scale','detail'],fracture:['seed','scale','detail'],flame:['seed','detail']};
 for(const [op,keys] of Object.entries(expected)){assert.deepEqual(Object.keys(controls(op)),keys,op);for(const key of keys.filter(k=>['scale','detail','bias'].includes(k)))assert(generatorSpec({op,params:{}},key)?.help,`${op}.${key}`);}
 assert.deepEqual(Object.keys(controls('reaction',{seedField:{op:'constant',value:1}})),['detail','bias']);
 assert(!('detail'in controls('shapes',{shape:'circle',profile:'fill'})));assert(!('bias'in controls('shapes',{shape:'star',profile:'outline'})));assert('detail'in controls('shapes',{shape:'star',profile:'fill'}));
 assert.deepEqual(generatorInputs('fracture'),['driver']);assert.deepEqual(generatorInputs('flame'),['driver']);
});
test('all noise nodes use the consolidated name and explicit fractal controls',()=>{
 for(const e of examples)for(const n of buildGraph(e.program).nodes){assert.notEqual(n.op,'noise');if(n.op!=='fbm')continue;const rows=parameterRows(n,{nodes:[n],edges:[]},[]);for(const label of ['Seed','Basis','Frequency','Octaves'])assert(rows.some(r=>r.label===label),label);assert(!rows.some(r=>['Scale','Detail','Bias'].includes(r.label)));}
});
test('explicit flame transforms are visible, and ignored flow connections are omitted',()=>{
 const g=structuredClone(examples[0].program);g.layers[0].field={op:'flame',seed:1,detail:.8,scale:.4,bias:.2,transforms:[{angle:.2,scale:.4,x:.1,y:.2,variation:2}],flow:{op:'fluid',seed:2,scale:.5,detail:.5,bias:.5}};const m=buildGraph(g),n=m.nodes.find(n=>n.op==='flame');assert(!m.nodes.some(n=>n.op==='fluid'));assert(parameterSections(n,m,[]).some(s=>s.label==='Transform 1'&&s.rows.length===5));assert(!parameterRows(n,m,[]).some(r=>r.label==='Transform count'));
});
