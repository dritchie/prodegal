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
 for(const n of model.nodes){const pixels=renderPreview(n.preview,48);assert.equal(pixels.length,48*48*4);assert((n.op==='constant'&&n.params.value===0)||pixels.some((v,i)=>i%4!==3&&v>0),n.label+' is blank');}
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
 const rows=parameterRows(warp,model,palettes),connected=rows.filter(row=>row.edge!==undefined);assert.equal(connected.length,2);assert.deepEqual(connected.map(row=>row.label),['Field to warp','Displacement field']);
 for(const row of connected){const edge=model.edges[row.edge];assert.equal(edge.target,warp.id);assert.equal(row.source,model.nodes.find(n=>n.id===edge.source).label+' · Field');}
 assert(rows.some(row=>row.label==='Amount'&&row.value==='0.48'));
 const pigment=model.nodes.find(n=>n.op==='applyPalette');assert.deepEqual(parameterRows(pigment,model,palettes).find(row=>row.label==='Palette').colors,palettes[pigment.params.palette]);
 const colors=['#112233','#445566'];assert.deepEqual(parameterRows({...pigment,params:{...pigment.params,colors}},model,palettes).find(row=>row.label==='Palette').colors,colors);
 assert.equal(inputLabel(warp,'warps.1.driver'),'Warp 2 · Displacement field');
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
 for(const op of [...SOURCES,...OPERATORS,...VECTOR_OPS,...TREATMENTS,...EFFECTS,...Object.keys(METHODS),...WARP_TYPES,...SPATIAL_TRANSFORMS,...SYMMETRIES,'constant','noise','field','channel','artworkChannel'])assert(seen.has(op),'Missing example operation: '+op);
});
test('hybrid stages expose their own controls, mask dependencies, and cumulative previews',async()=>{
 const {parameterRows}=await import('./inspector.js');
 for(const reverse of [false,true]){
  const g=structuredClone(examples.find(e=>e.name==='Legacy · Stacked hybrid materials').program),root=g.graph.nodes[g.graph.root];root.reverse=reverse;
  const before=JSON.stringify(g),model=buildGraph(g),stages=model.nodes.filter(n=>['relief','iridescent','legacyGuidedComposite'].includes(n.op));
  assert.equal(stages.length,3);
  const [relief,iridescent,effect]=stages;
  assert.equal(effect.label,'Legacy Guided Composite');assert.equal(effect.kind,'operation');assert(model.nodes.some(n=>n.op==='chromaticDispersion'));
  for(const key of ['amount','slopeStrength','refractiveIndex','baseThickness','thicknessRange'])assert(key in iridescent.params,key);
  assert(!('effect' in relief.params));assert(!('method' in effect.params));assert(!('materialChannel' in effect.params));
  const maskEdge=model.edges.find(e=>e.target===effect.id&&e.port==='mask');
  assert.equal(maskEdge.source,iridescent.id);assert.equal(maskEdge.output,'height');
  assert(iridescent.outputs.includes('height'));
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
test('layer compositing is a separate explicit operation',()=>{
 const g=structuredClone(examples[0].program);g.layers[0].opacity=.4;g.layers[0].mask={op:'radial',seed:8,scale:.4,detail:.5,bias:.5};
 g.layers.push({...structuredClone(g.layers[0]),blend:'screen',opacity:.6,pipeline:[{op:'bloom',amount:.3}]});
 const before=JSON.stringify(g),model=buildGraph(g);
 assert(!model.nodes.some(n=>n.label==='Opacity'||n.op==='screen'||n.op==='normal'));
 const terminal=model.nodes.find(n=>n.op==='composite'&&n.params.opacity===.6);
 assert(model.nodes.filter(n=>n.op==='applyPalette'||n.op==='bloom').every(n=>!('opacity' in n.params)&&!('blend' in n.params)));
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
test('composited image bundles carry height and simulations expose their results',()=>{
 const g=examples.find(e=>e.name==='Legacy · Hybrid of hybrids').program,model=buildGraph(g),gyroid=model.nodes.find(n=>n.op==='gyroid'),ridge=model.nodes.find(n=>n.op==='ridge');
 const palette=model.nodes.find(n=>n.op==='applyPalette'&&n.inputs.some(([,id])=>id===gyroid.id));
 const pigment=palette;
 assert(model.edges.some(e=>e.source===pigment.id&&e.target===ridge.id&&e.output==='height'));
 const material=model.nodes.find(n=>n.op==='shade');
 assert(model.connections.filter(e=>e.target===material.id).every(e=>model.nodes.find(n=>n.id===e.source).op==='applyPalette'));
 assert.equal(model.connections.filter(e=>e.target===material.id).length,2);
 assert(!model.nodes.some(n=>n.outputs.includes('all')||n.op==='field'));
 assert(pigment.outputs.includes('height'));
 assert.equal(renderPreview(pigment.channelPreviews.height,24).length,24*24*4);
 for(const op of ['reaction','fluid']){const m=buildGraph(examples.find(e=>e.program.layers?.[0].field.op===op).program),node=m.nodes.find(n=>n.op===op);for(const output of op==='reaction'?['field','chemA','chemB']:['dye','velocity','speed','vorticity']){assert(node.outputs.includes(output));assert.equal(renderPreview(node.channelPreviews[output],24).length,24*24*4);}}
 for(const example of examples){const m=buildGraph(example.program);for(const e of m.edges){assert.notEqual(e.output,'all');assert(m.nodes.find(n=>n.id===e.source).outputs.includes(e.output));assert(m.nodes.findIndex(n=>n.id===e.source)<m.nodes.findIndex(n=>n.id===e.target),example.name+' has a backward dependency');}}
});
test('bundled connections preserve channel roles and share inspector highlights',async()=>{
 const {parameterRows}=await import('./inspector.js');
 for(const example of examples){const model=buildGraph(example.program),pairs=new Set();
  for(const [index,connection] of model.connections.entries()){
   const pair=connection.source+':'+connection.target;assert(!pairs.has(pair));pairs.add(pair);
   const details=model.edges.filter(e=>e.source===connection.source&&e.target===connection.target);
   assert.equal(connection.channels.length,details.length);assert(details.every(e=>e.connection===index));
   const node=model.nodes.find(n=>n.id===connection.target),rows=parameterRows(node,model,[]).filter(row=>row.edge===index);
   assert.equal(rows.length,details.length);assert(rows.every(row=>row.source.includes(' · ')));
  }
 }
 const model=buildGraph(examples.find(e=>e.name==='Legacy · Hybrid of hybrids').program);
 assert(model.connections.some(e=>e.channels.length>1));assert(model.connections.length<model.edges.length);
});
test('inspector groups by source identity and names meaningful input roles',async()=>{
 const {parameterRows,inputLabel}=await import('./inspector.js');
 for(const example of examples){const model=buildGraph(example.program);for(const node of model.nodes){const rows=parameterRows(node,model,[]).filter(row=>row.edge!==undefined);let previous=null;const seen=new Set();for(const row of rows){assert(!/Input [AB]/.test(row.label),example.name+': '+row.label);if(row.edge!==previous){assert(!seen.has(row.edge),'Disconnected source group');seen.add(row.edge);previous=row.edge;}}}}
 const model=buildGraph(examples.find(e=>e.name==='Legacy · Hybrid of hybrids').program),node=model.nodes.find(n=>n.op==='shade');
 assert.deepEqual(parameterRows(node,model,[]).filter(row=>row.edge!==undefined).map(row=>row.label),['Geometry · Color','Geometry · Density','Geometry · Height','Material · Color','Material · Height']);
 assert.equal(inputLabel({op:'mask',hybrid:true},'a.color'),'Foreground · Color');
 assert.equal(inputLabel({op:'mask',hybrid:true},'b.color'),'Background · Color');
});
test('inspector translates enum values using the operation semantics',async()=>{
 const {displayParameter,parameterRows}=await import('./inspector.js');
 const variants={mask:['Standard','Edge-aware','Banded','Standard'],relief:['Raised density','Raised distance','Recessed density','Recessed distance'],effects:['Direct','Along guide orientation','Direct','Along guide orientation'],fracture:['Uniform','Varied by region','Uniform','Varied by region']};
 for(const [op,labels] of Object.entries(variants))for(const [value,label] of labels.entries())assert.equal(displayParameter({op,hybrid:true},'variant',value).value,label);
 assert.deepEqual(displayParameter({op:'mask',hybrid:true},'variant',1),{label:'Blend mode',value:'Edge-aware'});
 assert.equal(displayParameter({op:'mask',hybrid:true},'variant',9).value,'Unknown (9)');
 assert.equal(displayParameter({op:'transform'},'variant','plane').value,'Plane');
 assert.equal(displayParameter({op:'transform'},'mode','logPolar').value,'Log-polar mapping');
 assert.equal(displayParameter({op:'effects'},'effect','chromatic').value,'Chromatic dispersion');
 assert.equal(displayParameter({op:'channel'},'channel','chemB').value,'Chemical B');
 for(const key of ['seed','amount','frequency'])assert.equal(displayParameter({op:'mask',hybrid:true},key,1).value,'1');
 const program=examples.find(e=>e.name==='Legacy · Hybrid of hybrids').program,before=JSON.stringify(program),model=buildGraph(program),node=model.nodes.find(n=>n.op==='mask');
 assert(parameterRows(node,model,[]).some(row=>row.label==='Blend mode'&&row.value==='Edge-aware'));assert.equal(JSON.stringify(program),before);
});

test('every example input describes its operation role rather than a generic data type',async()=>{
 const {inputLabel}=await import('./inspector.js');
 for(const example of examples)for(const node of buildGraph(example.program).nodes)for(const [port] of node.inputs){
  const role=inputLabel(node,port).split(' · ')[0];
  if(role==='Mask'&&['composite','legacyGuidedComposite','remapMask'].includes(node.op))continue;
  assert(!/^(Image|Field|Guide field|Source field|Mask|Input(?: [AB])?|[abxy])$/i.test(role),`${example.name}: ${node.op}.${port} = ${role}`);
 }
 const program=op=>({op,preview:{type:'program'}}),field=op=>({op,preview:{type:'field'}});
 for(const [op,label] of Object.entries({composition:'Image to frame',deform:'Image to deform',transform:'Image to transform',symmetry:'Image to repeat',relief:'Surface to light',glaze:'Surface to glaze',iridescent:'Surface to coat',output:'Final image'}))assert.equal(inputLabel(program(op),'input'),label);
 assert.equal(inputLabel(field('transform'),'a'),'Field to transform');
 assert.equal(inputLabel(field('deform'),'input'),'Field to deform');
 assert.equal(inputLabel(program('applyPalette'),'field'),'Field to colorize');
 assert.equal(inputLabel(program('relief'),'field'),'Surface height');
 for(const op of ['growth','branches','fracture','tiles','flame','gabor','physarum','deposition'])assert(!inputLabel(field(op),'driver').includes('Guide field'));
 assert.equal(inputLabel({op:'deform',params:{warps:[{type:'curl'}]}},'warps.0.driver'),'Warp 1 · Curl potential');
 assert.equal(inputLabel({op:'deform',params:{type:'displace'}},'driver'),'Displacement field');
 assert.equal(inputLabel({op:'effects',hybrid:true},'b.color'),'Image to process · Color');
});
test('stacked materials retain channel bundles and contiguous inspector roles',async()=>{
 const {parameterRows}=await import('./inspector.js');
 const program=examples.find(e=>e.name==='Legacy · Stacked hybrid materials').program,before=JSON.stringify(program),model=buildGraph(program);
 const relief=model.nodes.find(n=>n.hybrid&&n.op==='relief'),film=model.nodes.find(n=>n.hybrid&&n.op==='iridescent');
 for(const node of [relief,film]){
  const connections=model.connections.filter(e=>e.target===node.id);
  assert.equal(connections.length,2,'Only the two upstream image bundles should connect');
  const velocities=model.edges.filter(e=>e.target===node.id&&e.output==='velocity');
  assert.equal(velocities.length,2);
  assert(velocities.every(e=>model.nodes.find(n=>n.id===e.source).preview.type==='program'));
  const roles=parameterRows(node,model,[]).filter(r=>r.edge!==undefined).map(r=>r.label.split(' · ')[0]);
  const seen=new Set();let last;
  for(const role of roles){if(role!==last){assert(!seen.has(role),'Input role must remain contiguous');seen.add(role);last=role;}}
 }
 assert(model.edges.filter(e=>e.target===relief.id).every(e=>model.nodes.find(n=>n.id===e.source).op==='applyPalette'));
 assert(model.edges.filter(e=>e.target===film.id&&e.port.startsWith('a.')).every(e=>e.source===relief.id));
 assert.equal(JSON.stringify(program),before);
});

test('every example keeps each hybrid input on one upstream image bundle',async()=>{
 const {parameterRows}=await import('./inspector.js');
 for(const example of examples){const model=buildGraph(example.program);
  for(const node of model.nodes.filter(n=>n.hybrid)){
   for(const port of ['a','b']){
    const edges=model.edges.filter(e=>e.target===node.id&&e.port.startsWith(port+'.'));
    assert.equal(new Set(edges.map(e=>e.source)).size,1,example.name+': '+node.label+' '+port);
    assert(edges.every(e=>model.nodes.find(n=>n.id===e.source).preview.type==='program'));
   }
   const rows=parameterRows(node,model,[]).filter(r=>r.edge!==undefined&&r.label.includes(' · '));
   let previous;const seen=new Set();for(const row of rows){const role=row.label.split(' · ')[0];if(role!==previous){assert(!seen.has(role),example.name+': split '+role);seen.add(role);previous=role;}}
  }
 }
});

import {EditorHistory} from './editor.js';
import {wire,patch} from './wiring.js';
import {parameterRows} from './inspector.js';

test('explicit image dependencies, shared branches, edits and export',()=>{
 const solid={op:'solidColor',color:[.1,.2,.3]};
 const paint={op:'applyPalette',palette:0,field:{op:'constant',value:.3}};
 const mix=(background,foreground)=>({op:'composite',background,foreground,blend:'normal',opacity:.75,mask:{op:'constant',value:.6}});
 const program={version:2,seed:7,effects:[],pipeline:[],image:mix(mix(solid,paint),solid)};
 const h=new EditorHistory(program),m=wire(buildGraph(h.program));
 const nodes=op=>m.nodes.filter(n=>n.op===op);
 assert.equal(nodes('solidColor').length,1);
 assert.equal(nodes('composite').length,2);
 assert.equal(m.byId.get(m.root).blocked,false);
 const rgb=nodes('solidColor')[0];
 assert.equal(m.edges.filter(e=>e.source===rgb.id&&e.output==='color').length,2);
 const before=renderPreview(m.byId.get(m.root).preview,48);
 assert.deepEqual(before,renderPixels(program,48));
 const red=parameterRows(rgb,m,[]).find(r=>r.label==='Red');
 assert(h.commit(rgb,[{path:red.edit.path,value:.9}]));
 const saved=JSON.parse(JSON.stringify(h.export()));
 assert.equal(saved.images[0].color[0],.9);
 assert.equal(saved.images.at(-1).foreground,0);
 assert.notDeepEqual(renderPreview(buildGraph(saved).nodes.at(-1).preview,48),before);
 h.undo();assert.deepEqual(renderPixels(h.export(),48),before);
 const edits=patch(m,[{target:nodes('composite')[1].id,port:'foreground',source:nodes('applyPalette')[0].id,output:'color'}]);
 const changed=wire(buildGraph(h.program),edits);
 assert.equal(changed.result.images.at(-1).foreground,1);
 assert.notDeepEqual(renderPixels(changed.result,48),before);
 assert.throws(()=>buildGraph({...saved,images:[{...saved.images.at(-1),foreground:2}]}),/reference/);
});
