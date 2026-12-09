import test from 'node:test';import assert from 'node:assert/strict';
import {buildGraph} from './graph.js';import {examples} from './examples.js';import {parameterSections,parameterRows} from './inspector.js';import {nodeDescription} from './help.js';
test('pipeline channels form one category and consumed spatial controls are visible',()=>{
 const program=examples.find(e=>e.name==='Layered growth & image pipeline').program,before=JSON.stringify(program),m=buildGraph(program);
 for(const op of ['deform','transform','glaze','relief']){const n=m.nodes.find(n=>n.pipeline&&n.op===op),sections=parameterSections(n,m,[]);const image=sections.find(s=>s.rows.some(r=>r.edge!==undefined));assert(image.label);assert.deepEqual(image.rows.map(r=>r.label),['Color','Height']);assert.equal(new Set(image.rows.map(r=>r.edge)).size,1);}
 const deform=m.nodes.find(n=>n.pipeline&&n.op==='deform'),transform=m.nodes.find(n=>n.pipeline&&n.op==='transform');
 assert(parameterRows(deform,m,[]).some(r=>r.label==='Type'&&r.value==='Twist'));assert(parameterRows(deform,m,[]).some(r=>r.label==='Amount'&&r.value==='0.25'));assert(parameterRows(deform,m,[]).some(r=>r.label==='Boundary'&&r.value==='Repeat'));
 assert(parameterRows(transform,m,[]).some(r=>r.label==='Count'&&r.value==='3'));assert.match(nodeDescription(deform),/twist/);assert.match(nodeDescription(transform),/angular sector/);
 const light=m.nodes.find(n=>n.pipeline&&n.op==='relief');assert.equal(light.label,'Relief Lighting');assert(parameterRows(light,m,[]).some(r=>r.label==='Light direction'&&r.value==='90°'));assert.match(nodeDescription(light),/without changing height/);
 const hybrid=buildGraph(examples.find(e=>e.name==='Legacy · Stacked hybrid materials').program),emboss=hybrid.nodes.find(n=>n.hybrid&&n.op==='relief');assert.equal(emboss.label,'Emboss');assert.match(nodeDescription(emboss),/raised or recessed/);assert.equal(JSON.stringify(program),before);
});
test('deformations are separate nodes with flat controls; mapping sequences retain groups',()=>{
 const g=structuredClone(examples.find(e=>e.name==='Layered growth & image pipeline').program);g.pipeline[0].warps.push({type:'wave',amount:.6});g.pipeline[1].symmetry={mode:'sequence',steps:[{mode:'rotate',count:5},{mode:'kelvin',radius:.4}]};const m=buildGraph(g);
 const deform=m.nodes.find(n=>n.pipeline&&n.op==='deform'),transform=m.nodes.find(n=>n.pipeline&&n.op==='transform');const deforms=m.nodes.filter(n=>n.pipeline&&n.op==='deform');assert.equal(deforms.length,2);for(const n of deforms){assert(!parameterSections(n,m,[]).some(s=>s.label&&s.rows.some(r=>r.label==='Type')));assert(parameterRows(n,m,[]).some(r=>r.label==='Amount'));}assert(parameterRows(deforms[1],m,[]).some(r=>r.label==='Frequency'));assert(parameterSections(transform,m,[]).some(s=>s.label==='Mapping 2'&&s.rows.some(r=>r.label==='Radius'&&r.value==='0.4')));
 for(const e of examples){const graph=buildGraph(e.program);for(const n of graph.nodes)for(const s of parameterSections(n,graph,[]))if(s.label)assert(s.rows.length>1,`${e.name}: single-row group ${s.label}`);}
});
test('Normalize keeps sampling resolution internal',()=>{
 const n={id:'normalize',op:'normalize',params:{reference:192},inputs:[]};
 assert(!parameterRows(n,{nodes:[n],edges:[]},[]).some(r=>/resolution|reference/i.test(r.label)));
});
test('primary inputs precede grouped mapping controls',()=>{
 for(const name of ['Transformed velocity','Horizontal mirror','Rotational symmetry']){
 const model=buildGraph(examples.find(e=>e.name===name).program);
 const node=model.nodes.find(n=>['vectorTransform','transform','symmetry'].includes(n.op));
 const rows=parameterRows(node,model,[]),sections=parameterSections(node,model,[]);
 assert(rows[0].edge!==undefined,name);
 assert(sections[0].rows[0].edge!==undefined,name);
 }
});
test('every example displays its primary input before controls and secondary inputs',async()=>{
 const {primaryInputPort,inputLabel}=await import('./inspector.js');
 for(const example of examples){const model=buildGraph(example.program);for(const node of model.nodes){
 const port=primaryInputPort(node);if(!port)continue;
 const label=inputLabel(node,port),rows=parameterRows(node,model,[]),primary=rows.find(r=>r.label===label||r.label.startsWith(label+' · '));if(!primary)continue;
 assert.equal(rows[0],primary,example.name+': '+node.label);
 const first=parameterSections(node,model,[])[0];
 assert(first.label===label||first.rows[0].label===label||first.label+' · '+first.rows[0].label===label,example.name+': '+node.label+' displayed order');
 }}
});

test('mapping modes expose the same parameters and disable only unused controls',async()=>{
 const {mappingControls,mappingDisabled}=await import('./inspector-controls.js');
 const modes={mirrorX:['angle'],mirrorY:['angle'],mirrorXY:['angle'],rotate:['angle','count'],dihedral:['angle','count'],tile:['angle','count','rows'],brick:['angle','count','rows'],glide:['angle','count','rows'],kelvin:['cx','cy','zoom','boundary','radius'],mobius:['angle','cx','cy','zoom','boundary','variant','strength','direction'],logPolar:['angle','cx','cy','zoom','boundary','radius','ratio','sectors','spiral'],wallpaper:['angle','cx','cy','zoom','boundary','frequency','group'],hyperbolic:['angle','cx','cy','zoom','boundary','view','p','q'],joukowski:['angle','cx','cy','zoom','boundary','radius','direction']};
 const keys=Object.keys(mappingControls({mode:'mirrorX'}));
 for(const [mode,active]of Object.entries(modes)){
  const params=mappingControls({mode}),node={id:'test',op:'symmetry',params,inputs:[],preview:{type:'field'}};
  assert.deepEqual(Object.keys(params),keys,mode);
  for(const key of keys)assert.equal(mappingDisabled(node,key),key!=='mode'&&!active.includes(key),`${mode}.${key}`);
  const rows=parameterRows(node,{edges:[],nodes:[node]},[]);
  assert(rows.filter(r=>r.disabled).every(r=>r.value==='---'));
 }
 const node={op:'transform',params:mappingControls({mode:'rotate',variation:'alternate'}),preview:{type:'image'}};
 for(const key of ['variation','contrast','material','paletteOffset'])assert.equal(mappingDisabled(node,key),false,key);
 assert(mappingDisabled({...node,pipeline:true},'paletteOffset'));
 assert(mappingDisabled({...node,params:{...node.params,variation:'none'}},'contrast'));
 assert(mappingDisabled({...node,params:{...node.params,mode:'kelvin'}},'variation'));
 assert(mappingDisabled({...node,params:mappingControls({mode:'mobius',strength:0})},'direction'));
 assert.equal(mappingControls({mode:'tile',count:99}).rows,12);
});
test('Kelvin display name and angle invariance match the implemented map',async()=>{
 const {spatialMap,spatialLabel}=await import('../art-gallery/dist/spatial-transforms.js');
 assert.equal(spatialLabel({mode:'kelvin'}),'Kelvin transform');
 const a=spatialMap({mode:'kelvin',radius:.3}),b=spatialMap({mode:'kelvin',radius:.3,angle:1.1});
 const expected=[.36,.18],actual=a(.2,.1);for(let i=0;i<2;i++){assert(Math.abs(actual[i]-expected[i])<1e-12);assert(Math.abs(b(.2,.1)[i]-actual[i])<1e-12);}
});
