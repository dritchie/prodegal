import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGraph} from './graph.js';
import {examples} from './examples.js';
import {renderPreview} from './dist/preview.js';
import {renderPixels} from './dist/engine/engine.js';
import {makeHybrid} from './dist/engine/hybrid-genome.js';
import {rng} from './dist/engine/genetics.js';
import {renderHybrid} from './dist/engine/hybrid-renderer.js';
for(const {name,program} of examples)test(name+': all selectable nodes render finite output',()=>{
 const model=buildGraph(program);const ids=new Set(model.nodes.map(n=>n.id));
 for(const e of model.edges){assert(ids.has(e.source));assert(ids.has(e.target));}
 for(const n of model.nodes){const pixels=renderPreview(n.preview,48);assert.equal(pixels.length,48*48*4);assert(pixels.some((v,i)=>i%4!==3&&v>0),n.label+' is blank');}
 assert.deepEqual(renderPreview(model.nodes.at(-1).preview,48),(program.version===3?renderHybrid(program,48):renderPixels(program,48)));
});
test('hybrid nodes preserve shared parents and mask bindings',()=>{
 const a=examples[0].program,b=examples[2].program,g=makeHybrid(a,b,'mask',rng(42));g.graph.nodes[g.graph.root].mask={op:'channel',parent:'a',channel:'height'};
 const model=buildGraph(g);for(const n of model.nodes)assert.equal(renderPreview(n.preview,32).length,32*32*4);
 assert.deepEqual(renderPreview(model.nodes.at(-1).preview,32),renderHybrid(g,32));
 const root=model.nodes.find(n=>n.op==='mask');assert.deepEqual(new Set(root.inputs.map(([port])=>port)),new Set(['a.color','b.color','a.height','b.height','mask']));
});
test('viewer does not mutate its input',()=>{const g=structuredClone(examples[0].program),before=JSON.stringify(g);buildGraph(g);assert.equal(JSON.stringify(g),before);});
test('deformations and image-stage masks render at every node',()=>{
 const g=structuredClone(examples[0].program);g.layers[0].field={op:'deform',a:g.layers[0].field,warps:[{type:'twist',amount:.4,frequency:.5,phase:.3,angle:.2,cx:0,cy:0,seed:2}]};g.pipeline=[{op:'bloom',amount:.2,mask:{op:'channel',parent:'self',channel:'height'}}];
 const model=buildGraph(g);for(const n of model.nodes)assert.equal(renderPreview(n.preview,32).length,32*32*4,n.label);
 assert.deepEqual(renderPreview(model.nodes.at(-1).preview,32),renderPixels(g,32));
});
test('automatic rendering falls back without GPU and CPU mode matches the reference',async()=>{
 const {renderPreviewAsync}=await import('./dist/preview.js');
 for(const program of [examples[0].program,makeHybrid(examples[0].program,examples[2].program,'mask',rng(83))]){
  const descriptor={type:'program',program};
  assert.deepEqual(await renderPreviewAsync(descriptor,32,{renderer:'cpu'}),renderPreview(descriptor,32));
  assert.deepEqual(await renderPreviewAsync(descriptor,32),renderPreview(descriptor,32));
 }
 const scalar={type:'field',expr:examples[1].program.layers[0].field};
 assert.deepEqual(await renderPreviewAsync(scalar,32),renderPreview(scalar,32));
});
test('renderer preference persists and tolerates unavailable or invalid storage',async()=>{
 const {readSettings,saveSettings,backendLabel}=await import('./settings.js');let value=null;const storage={getItem:()=>value,setItem:(_,v)=>value=v};
 assert.equal(readSettings(storage).renderer,'auto');saveSettings(storage,{renderer:'cpu'});assert.equal(readSettings(storage).renderer,'cpu');
 value='invalid';assert.equal(readSettings(storage).renderer,'auto');assert.equal(readSettings(undefined).renderer,'auto');assert.doesNotThrow(()=>saveSettings(undefined,{renderer:'cpu'}));
 assert.equal(backendLabel({backend:{render:{backend:'cpu'},simulation:{backend:'cpu'}}},'auto'),'CPU · automatic fallback');
});
test('inspector pairs each connected parameter with its exact edge and displays palette colors',async()=>{
 const {parameterRows,inputLabel}=await import('./inspector.js');const {palettes}=await import('./dist/engine/genetics.js');const model=buildGraph(examples[0].program),warp=model.nodes.find(n=>n.op==='warp');
 const rows=parameterRows(warp,model,palettes),connected=rows.filter(row=>row.edge!==undefined);assert.equal(connected.length,2);assert.deepEqual(connected.map(row=>row.label),['Input A','Warp field']);
 for(const row of connected){const edge=model.edges[row.edge];assert.equal(edge.target,warp.id);assert.equal(row.source,model.nodes.find(n=>n.id===edge.source).label+' · Field');}
 assert(rows.some(row=>row.label==='Amount'&&row.value==='0.48'));
 const pigment=model.nodes.find(n=>n.op==='pigment');assert.deepEqual(parameterRows(pigment,model,palettes).find(row=>row.label==='Palette').colors,palettes[pigment.params.palette]);
 const colors=['#112233','#445566'];assert.deepEqual(parameterRows({...pigment,params:{...pigment.params,colors}},model,palettes).find(row=>row.label==='Palette').colors,colors);
 assert.equal(inputLabel(warp,'warps.1.driver'),'Warp 2 field');
});
test('example library covers all gallery operation catalogs and validates',async()=>{
 const {SOURCES,OPERATORS,VECTOR_OPS,TREATMENTS,EFFECTS}=await import('./dist/engine/genetics.js');
 const {METHODS,validateProgram}=await import('./dist/engine/hybrid-genome.js');
 const {WARP_TYPES}=await import('./dist/engine/coordinate-warps.js');
 const {SPATIAL_TRANSFORMS}=await import('./dist/engine/spatial-transforms.js');
 const {SYMMETRIES}=await import('./dist/engine/spatial.js');
 const seen=new Set(),names=new Set();
 const visit=value=>{if(!value||typeof value!=='object')return;for(const [key,item] of Object.entries(value)){if(['op','treatment','type','mode','method'].includes(key)&&typeof item==='string')seen.add(item);visit(item);}};
 for(const {name,program} of examples){assert(!names.has(name),'Duplicate example: '+name);names.add(name);validateProgram(program);visit(program);}
 for(const op of [...SOURCES,...OPERATORS,...VECTOR_OPS,...TREATMENTS,...EFFECTS,...Object.keys(METHODS),...WARP_TYPES,...SPATIAL_TRANSFORMS,...SYMMETRIES,'constant','noise','radial','field','channel','artworkChannel'])assert(seen.has(op),'Missing example operation: '+op);
});
test('hybrid stages expose their own controls, mask dependencies, and cumulative previews',async()=>{
 const {parameterRows}=await import('./inspector.js');
 for(const reverse of [false,true]){
  const g=structuredClone(examples.find(e=>e.name==='Stacked hybrid materials').program),root=g.graph.nodes[g.graph.root];root.reverse=reverse;
  const before=JSON.stringify(g),model=buildGraph(g),stages=model.nodes.filter(n=>['relief','iridescent','effects'].includes(n.op));
  assert.equal(stages.length,3);
  const [relief,iridescent,effect]=stages;
  assert.equal(effect.label,'Masked chromatic dispersion');assert.equal(effect.kind,'post');
  assert.deepEqual(Object.keys(iridescent.params),['amount']);
  assert(!('effect' in relief.params));assert(!('method' in effect.params));assert(!('materialChannel' in effect.params));
  const maskEdge=model.edges.find(e=>e.target===effect.id&&e.port==='mask');
  assert.equal(maskEdge.source,relief.id);assert.equal(maskEdge.output,'height');
  assert(!iridescent.outputs.includes('height'));
  assert(relief.outputs.includes('height'));
  assert.equal(effect.inputs.find(([port])=>port==='b.color')[1],relief.inputs.find(([port])=>port===(reverse?'a.color':'b.color'))[1]);
  assert(parameterRows(effect,model,[]).some(row=>row.label==='Mask'&&row.edge!==undefined));
  for(const [i,stage] of stages.entries()){
   const expected=structuredClone(g);expected.graph.nodes[g.graph.root].stack=root.stack.slice(0,i);
   assert.deepEqual(renderPreview(stage.preview,24),renderHybrid(expected,24));
  }
  assert.equal(JSON.stringify(g),before);
 }
});
test('layer properties do not create synthetic opacity or blend operations',()=>{
 const g=structuredClone(examples[0].program);g.layers[0].opacity=.4;g.layers[0].mask={op:'radial',seed:8,scale:.4,detail:.5,bias:.5};
 g.layers.push({...structuredClone(g.layers[0]),blend:'screen',opacity:.6,pipeline:[{op:'bloom',amount:.3}]});
 const before=JSON.stringify(g),model=buildGraph(g);
 assert(!model.nodes.some(n=>n.label==='Opacity'||n.op==='screen'||n.op==='normal'));
 const terminal=model.nodes.find(n=>n.op==='bloom'&&n.params.opacity===.6);
 assert(terminal.inputs.some(([port])=>port==='base'));assert(terminal.inputs.some(([port])=>port==='mask'));
 for(const edge of model.edges)assert(model.nodes.findIndex(n=>n.id===edge.source)<model.nodes.findIndex(n=>n.id===edge.target));
 assert.deepEqual(renderPreview(model.nodes.at(-1).preview,24),renderPixels(g,24));assert.equal(JSON.stringify(g),before);
});
test('channel extractions become named ports while preserving channel previews and source programs',()=>{
 for(const example of examples){
  const before=JSON.stringify(example.program),model=buildGraph(example.program);
  assert(!model.nodes.some(n=>['channel','artworkChannel'].includes(n.op)&&n.inputs.some(([p])=>p==='artwork')));
  for(const edge of model.edges){const node=model.nodes.find(n=>n.id===edge.source);assert(node.outputs.includes(edge.output));if(edge.output!=='all')assert.equal(renderPreview(node.channelPreviews[edge.output],24).length,24*24*4);}
  assert.equal(JSON.stringify(example.program),before);
 }
});
test('explicit outputs bypass unchanged material data and expose simulation results',()=>{
 const g=examples.find(e=>e.name==='Hybrid of hybrids').program,model=buildGraph(g),gyroid=model.nodes.find(n=>n.op==='gyroid'),ridge=model.nodes.find(n=>n.op==='ridge');
 assert(model.edges.some(e=>e.source===gyroid.id&&e.target===ridge.id&&e.output==='field'));
 assert(!model.nodes.some(n=>n.outputs.includes('all')||n.op==='field'));
 for(const pigment of model.nodes.filter(n=>n.op==='pigment'))assert(!pigment.outputs.includes('height'));
 for(const op of ['reaction','fluid']){const m=buildGraph(examples.find(e=>e.program.layers?.[0].field.op===op).program),node=m.nodes.find(n=>n.op===op);for(const output of op==='reaction'?['field','chemA','chemB']:['field','dye','velocity','speed','vorticity']){assert(node.outputs.includes(output));assert.equal(renderPreview(node.channelPreviews[output],24).length,24*24*4);}}
 for(const example of examples){const m=buildGraph(example.program);for(const e of m.edges){assert.notEqual(e.output,'all');assert(m.nodes.find(n=>n.id===e.source).outputs.includes(e.output));assert(m.nodes.findIndex(n=>n.id===e.source)<m.nodes.findIndex(n=>n.id===e.target),example.name+' has a backward dependency');}}
});
