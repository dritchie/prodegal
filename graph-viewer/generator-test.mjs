import test from 'node:test';import assert from 'node:assert/strict';
import {generatorControls,generatorInputs,generatorSpec} from './generator-controls.js';import {buildGraph} from './graph.js';import {parameterSections,parameterRows} from './inspector.js';import {examples} from './examples.js';
const controls=(op,extra={})=>generatorControls({op,params:{seed:1,scale:.5,detail:.5,bias:.5,...extra}});
test('every generator exposes semantic controls and input defaults consistently',()=>{
 const expected={cells:['Site count','Distance mode'],gyroid:['Frequency'],waves:['Frequency','Wave modulation'],julia:['Julia constant · Real','Julia constant · Imaginary','Iterations'],physarum:['Agent count','Sensor distance','Trail retention'],deposition:['Initial drops','Base absorption','Edge deposition'],tiles:['Grid size','Stroke width'],flame:['Random transform count'],growth:['Neighbor spacing','Stroke width']};
 for(const [op,labels] of Object.entries(expected)){const n={id:'test',op,params:{seed:1,scale:.5,detail:.5,bias:.5},inputs:[]};const rows=parameterRows(n,{nodes:[n],edges:[]},[]);for(const label of labels)assert(rows.some(r=>r.label===label),op+' '+label);assert(!rows.some(r=>['Scale','Detail','Bias'].includes(r.label)),op);}
 assert.deepEqual(generatorInputs('fracture'),['driver']);assert.deepEqual(generatorInputs('flame'),['driver']);
});
test('unused controls remain present, disabled, with a dash value',()=>{
 for(const [op,params,labels]of [['fbm',{octaves:1},['Lacunarity','Persistence']],['reaction',{seedField:{op:'constant',value:1}},['Random Seed','Num Random Initial Spots','Minimum spot radius']],['growth',{initialContours:{op:'constant',value:1}},['Seed','Random circle radius','Outward force']],['shapes',{shape:'circle',profile:'fill'},['Outline sharpness','Star indentation']],['flame',{transforms:[{angle:0,scale:.5,x:0,y:0,variation:0}]},['Random transform count']]]){const n={id:'test',op,params:{seed:1,scale:.5,detail:.5,bias:.5,...params},inputs:[]};const rows=parameterRows(n,{nodes:[n],edges:[]},[]);for(const label of labels){const r=rows.find(r=>r.label===label);assert(r?.disabled,op+' '+label);assert.equal(r.value,'---');}}
});
test('all noise nodes use the consolidated name and explicit fractal controls',()=>{
 for(const e of examples)for(const n of buildGraph(e.program).nodes){assert.notEqual(n.op,'noise');if(n.op!=='fbm')continue;const rows=parameterRows(n,{nodes:[n],edges:[]},[]);for(const label of ['Seed','Basis','Frequency','Octaves'])assert(rows.some(r=>r.label===label),label);assert(!rows.some(r=>['Scale','Detail','Bias'].includes(r.label)));}
});
test('explicit flame transforms are visible, and ignored flow connections are omitted',()=>{
 const g=structuredClone(examples[0].program);g.layers[0].field={op:'flame',seed:1,detail:.8,scale:.4,bias:.2,transforms:[{angle:.2,scale:.4,x:.1,y:.2,variation:2}],flow:{op:'fluid',seed:2,scale:.5,detail:.5,bias:.5}};const m=buildGraph(g),n=m.nodes.find(n=>n.op==='flame');assert(!m.nodes.some(n=>n.op==='fluid'));assert(parameterSections(n,m,[]).some(s=>s.label==='Transform 1'&&s.rows.length===5));assert(parameterRows(n,m,[]).some(r=>r.label==='Random transform count'&&r.disabled));
});
test('every Shapes profile and example has the same complete inspector schema',()=>{
 const expected=['seed','shape','profile','x','y','radius','softness','strength','invert','angle','coordinateScale','bandFrequency','phase','fillSharpness','outlineSharpness','starIndentation'];
 let circleBands=false,count=0;
 for(const e of examples){const model=buildGraph(e.program);for(const n of model.nodes.filter(n=>n.op==='shapes'&&!n.hybrid)){
  assert.deepEqual(Object.keys(generatorControls(n)),expected,e.name);const rows=parameterRows(n,model,[]);
  for(const row of rows)if(row.disabled)assert.equal(row.value,'---',e.name+' '+row.label);
  if(e.name==='Circle bands'){circleBands=true;assert(rows.some(r=>r.label==='Band frequency'&&!r.disabled));assert(rows.some(r=>r.label==='Outline sharpness'&&r.disabled));}
  count++;
 }}
 assert(circleBands);assert(count>10);
 for(const params of [{shape:'circle',profile:'soft'},{shape:'circle',profile:'bands',frequency:4},{shape:'star',profile:'outline'},{shape:'box',profile:'fill'},{}])
  assert.deepEqual(Object.keys(controls('shapes',params)),expected);
});

test('deposition inspector exposes the GPU grid size',()=>{
 for(const gpuResolution of [undefined,96,768]){
 const n={id:'test',op:'deposition',params:{seed:1,detail:.5,bias:.5,...(gpuResolution?{gpuResolution}:{})},inputs:[]};
 assert(parameterRows(n,{nodes:[n],edges:[]},[]).some(r=>r.label==='GPU simulation resolution'&&r.value===((gpuResolution??384)+' × '+(gpuResolution??384))));
 }
});
