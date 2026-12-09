import {makeHybrid} from './dist/hybrid-genome.js';
import {rng} from './dist/genetics.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {renderHybrid,evaluateArtwork,compose,channel,maskField} from './dist/hybrid-renderer.js';
import {normalize} from './dist/simulation.js';
import {examples} from '../graph-viewer/examples.js';
import {buildGraph} from '../graph-viewer/graph.js';
import {parameterRows} from '../graph-viewer/inspector.js';
const template=examples.find(e=>e.name==='Legacy · Spatial effects').program;
test('legacy dispersion migrates to explicit effect and compatibility operations, retaining pixels',()=>{
 for(const reverse of [false,true])for(const variant of [0,1,2,3])for(const stack of [[],['effects'],['shade','effects']]){
  const g=structuredClone(template),n=g.graph.nodes[g.graph.root];Object.assign(n,{reverse,variant,stack});
  const next=encodePrograms(g),record=next.graph.nodes[next.graph.root];
  assert(!('method'in record));assert(!('effect'in record));assert.equal(record.operations[0].op,'chromaticDispersion');assert.equal(record.operations[1].op,'legacyGuidedComposite');
  assert.deepEqual(decodePrograms(next),decodePrograms(g));assert.equal(encodePrograms(next),next);
  assert.deepEqual(renderHybrid(next,16),renderHybrid(g,16));
 }
});
test('viewer effect preview is unmasked and composite retains original result and semantic inputs',()=>{
 const graph=buildGraph(encodePrograms(template)),dispersion=graph.nodes.find(n=>n.op==='chromaticDispersion'),composite=graph.nodes.find(n=>n.op==='legacyGuidedComposite');
 assert(dispersion&&composite);assert(!graph.nodes.some(n=>n.op==='effects'));
 assert(graph.edges.some(e=>e.source===dispersion.id&&e.target===composite.id&&e.port==='foreground'));
 assert(!graph.edges.some(e=>e.target===dispersion.id&&e.port==='mask'));
 assert(!parameterRows(dispersion,graph,[]).some(r=>r.label==='Effect'));
 assert(parameterRows(composite,graph,[]).some(r=>r.label==='Guide color contribution'&&r.value==='0.18'));
 const g=decodePrograms(template),n=g.graph.nodes[g.graph.root],a=evaluateArtwork({...g,graph:{...g.graph,root:n.a}},16),b=evaluateArtwork({...g,graph:{...g.graph,root:n.b}},16);
 channel(b,'luminance');channel(b,'edge');
 const fx=compose({...n,method:'chromaticDispersion'},a,b),out=compose(n,a,b),mask=normalize(maskField(n.mask,a,b));
 for(let i=0;i<mask.length;i++)for(let c=0;c<3;c++){const k=i*3+c,t=Math.max(0,Math.min(1,mask[i]*1.5));const expected=Math.max(0,Math.min(1,b.color[k]*(1-t)+fx.color[k]*t+a.color[k]*.18*t));assert(Math.abs(out.color[k]-expected)<1e-6);}
 assert.notDeepEqual(channel(fx,'luminance'),channel(b,'luminance'));assert.notDeepEqual(channel(fx,'edge'),channel(b,'edge'));
 assert.deepEqual(fx.height,b.height);assert.notDeepEqual(fx.color,out.color);
 assert.deepEqual(evaluateArtwork(dispersion.preview.program,16).color,fx.color);
});
test('malformed compatibility sequences fail instead of silently changing images',()=>{
 const g=encodePrograms(template);const n=g.graph.nodes[g.graph.root];n.operations[1].guideContribution=.3;assert.throws(()=>decodePrograms(g),/Invalid Legacy/);
});

test('new effect generation does not introduce legacy guided composites',()=>{
 for(let i=0;i<50;i++){const g=makeHybrid(examples[0].program,examples[2].program,'effects',rng(i));assert.notEqual(g.graph.nodes[g.graph.root].effect,'chromatic');assert(!JSON.stringify(encodePrograms(g)).includes('legacyGuidedComposite'));}
});
