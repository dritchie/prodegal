import test from 'node:test';import assert from 'node:assert/strict';
import {postprocess,renderPixels} from './dist/engine.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {compose,evaluateArtwork,channel} from './dist/hybrid-renderer.js';
import {hybridSettings} from './dist/operation-settings.js';
import {examples} from '../graph-viewer/examples.js';import {buildGraph} from '../graph-viewer/graph.js';import {parameterRows} from '../graph-viewer/inspector.js';
const input=Float32Array.from({length:24*24*3},(_,i)=>(i%79)/79);
test('Chromatic migrates to explicit channel shift with identical sampling',()=>{
 for(const amount of [0,.1,.65,1]){const old={op:'chromatic',amount,angle:.3},saved=encodePrograms(old);assert.equal(saved.op,'chromaticDispersion');assert(!('amount'in saved));assert(!('angle'in saved));assert.deepEqual(postprocess(input,24,[old],3),postprocess(input,24,[saved],3));assert.equal(encodePrograms(saved),saved);}
 assert.deepEqual(postprocess(input,24,[{op:'chromaticDispersion',channelShift:0}],3),input);
});
test('guided sampling is the same operation as the extracted hybrid effect',()=>{
 const template=examples.find(e=>e.name==='Legacy · Spatial effects').program,g=decodePrograms(template),node=g.graph.nodes[g.graph.root],n=24,a=evaluateArtwork({...g,graph:{...g.graph,root:node.a}},n),b=evaluateArtwork({...g,graph:{...g.graph,root:node.b}},n);
 for(const variant of [0,1]){const h=hybridSettings(node,'chromaticDispersion'),stage={op:'chromaticDispersion',channelShift:h.channelShift,samplingDistance:h.samplingDistance,...(variant?{guide:{op:'channel',parent:'a',channel:'orientation'}}:{})},ctx={resolveChannel:()=>channel(a,'orientation')};
  const standalone=postprocess(b.color,n,[stage],node.seed,ctx),hybrid=compose({...node,method:'chromaticDispersion',variant},a,b).color;assert.deepEqual(standalone,hybrid);
 }
 const direct=postprocess(input,24,[{op:'chromaticDispersion',channelShift:.03}],1),guided=postprocess(input,24,[{op:'chromaticDispersion',channelShift:.03,guide:{op:'constant',value:.25},samplingDistance:.12}],1);assert.notDeepEqual(guided,direct);
});
test('every dispersion inspector has the same controls and optional guide state',()=>{
 for(const e of examples){const m=buildGraph(e.program);assert(!m.nodes.some(n=>n.op==='chromatic'));for(const n of m.nodes.filter(n=>n.op==='chromaticDispersion')){const rows=parameterRows(n,m,[]);assert(rows[0].label.startsWith('Image to disperse'));assert(rows.some(r=>r.label==='Channel shift'));assert(rows.some(r=>r.label.startsWith('Sampling guide')));const distance=rows.find(r=>r.label==='Sampling distance');assert(distance);assert(!rows.some(r=>['Amount','Effect','Sampling'].includes(r.label)));if(rows.some(r=>r.label==='Sampling guide'&&r.value==='None')){assert(distance.disabled);assert.equal(distance.value,'---');}}}
});
test('guided standalone pipelines serialize and preserve pixels',()=>{
 const g=examples.find(e=>e.name==='Chromatic Dispersion · guided').program,saved=encodePrograms(g);assert.equal(encodePrograms(saved),saved);assert.deepEqual(renderPixels(saved,48),renderPixels(g,48));
});
