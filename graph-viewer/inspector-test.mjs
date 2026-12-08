import test from 'node:test';import assert from 'node:assert/strict';
import {buildGraph} from './graph.js';import {examples} from './examples.js';import {parameterSections,parameterRows} from './inspector.js';import {nodeDescription} from './help.js';
test('pipeline channels form one category and consumed spatial controls are visible',()=>{
 const program=examples.find(e=>e.name==='Layered growth & image pipeline').program,before=JSON.stringify(program),m=buildGraph(program);
 for(const op of ['deform','transform','glaze','relief']){const n=m.nodes.find(n=>n.pipeline&&n.op===op),sections=parameterSections(n,m,[]);const image=sections.find(s=>s.rows.some(r=>r.edge!==undefined));assert(image.label);assert.deepEqual(image.rows.map(r=>r.label),['Color','Height']);assert.equal(new Set(image.rows.map(r=>r.edge)).size,1);}
 const deform=m.nodes.find(n=>n.pipeline&&n.op==='deform'),transform=m.nodes.find(n=>n.pipeline&&n.op==='transform');
 assert(parameterRows(deform,m,[]).some(r=>r.label==='Type'&&r.value==='Twist'));assert(parameterRows(deform,m,[]).some(r=>r.label==='Amount'&&r.value==='0.25'));assert(parameterRows(deform,m,[]).some(r=>r.label==='Boundary'&&r.value==='Repeat'));
 assert(parameterRows(transform,m,[]).some(r=>r.label==='Count'&&r.value==='3'));assert.match(nodeDescription(deform),/twist/);assert.match(nodeDescription(transform),/angular sector/);
 const light=m.nodes.find(n=>n.pipeline&&n.op==='relief');assert.equal(light.label,'Relief Lighting');assert(parameterRows(light,m,[]).some(r=>r.label==='Light direction'&&r.value==='90°'));assert.match(nodeDescription(light),/without changing height/);
 const hybrid=buildGraph(examples.find(e=>e.name==='Stacked hybrid materials').program),emboss=hybrid.nodes.find(n=>n.hybrid&&n.op==='relief');assert.equal(emboss.label,'Emboss');assert.match(nodeDescription(emboss),/raised or recessed/);assert.equal(JSON.stringify(program),before);
});
test('deformations are separate nodes with flat controls; mapping sequences retain groups',()=>{
 const g=structuredClone(examples.find(e=>e.name==='Layered growth & image pipeline').program);g.pipeline[0].warps.push({type:'wave',amount:.6});g.pipeline[1].symmetry={mode:'sequence',steps:[{mode:'rotate',count:5},{mode:'kelvin',radius:.4}]};const m=buildGraph(g);
 const deform=m.nodes.find(n=>n.pipeline&&n.op==='deform'),transform=m.nodes.find(n=>n.pipeline&&n.op==='transform');const deforms=m.nodes.filter(n=>n.pipeline&&n.op==='deform');assert.equal(deforms.length,2);for(const n of deforms){assert(!parameterSections(n,m,[]).some(s=>s.label&&s.rows.some(r=>r.label==='Type')));assert(parameterRows(n,m,[]).some(r=>r.label==='Amount'));}assert(parameterRows(deforms[1],m,[]).some(r=>r.label==='Frequency'));assert(parameterSections(transform,m,[]).some(s=>s.label==='Mapping 2'&&s.rows.some(r=>r.label==='Radius'&&r.value==='0.4')));
 for(const e of examples){const graph=buildGraph(e.program);for(const n of graph.nodes)for(const s of parameterSections(n,graph,[]))if(s.label)assert(s.rows.length>1,`${e.name}: single-row group ${s.label}`);}
});
