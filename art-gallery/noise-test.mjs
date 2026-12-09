import test from 'node:test';import assert from 'node:assert/strict';
import {fbm,noise} from './dist/noise.js';import {field,context} from './dist/fields.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';import {validateProgram} from './dist/hybrid-genome.js';
import {examples} from '../graph-viewer/examples.js';import {maskField} from './dist/hybrid-renderer.js';
const legacy={op:'fbm',seed:874,scale:.48,detail:.7,bias:.3};
const program=expr=>({version:2,seed:22,layers:[{treatment:'applyPalette',field:expr,palette:1,frequency:.3,light:.5,opacity:1,blend:'normal'}],effects:[]});
test('old fractal constants and source alias preserve exact values',()=>{
 for(let i=0;i<40;i++){let x=i*.271-4,y=i*.193+2,a=.5,v=0;for(let k=0;k<5;k++){v+=noise(x,y,874+k*37)*a;x=x*2.03+5.2;y=y*2.03+1.7;a*=.5;}assert.equal(fbm(i*.271-4,i*.193+2,874),v);}
 for(const op of ['fbm','noise','ridged']){const before={...legacy,op},next=decodePrograms(program(before)).layers[0].field;assert.equal(next.op,op==='noise'?'fbm':op);assert(!('detail'in next));assert(!('scale'in next));assert.deepEqual(field(before,context(32)),field(next,context(32)));}
});
test('hybrid-mask alias retains literal frequency and old coordinates',()=>{
 const g=structuredClone(examples.find(e=>e.name==='Legacy · Spatial effects').program);const old={op:'noise',seed:92,scale:7};g.graph.nodes[g.graph.root].mask=old;
 const encoded=encodePrograms(g),next=decodePrograms(encoded).graph.nodes[g.graph.root].mask;assert.equal(next.op,'fbm');assert.equal(next.coordinateSpace,'legacyMask');assert.equal(next.frequency,7);assert.deepEqual(maskField(old,{n:32},{}),maskField(next,{n:32},{}));assert.equal(encodePrograms(encoded),encoded);
});
test('every noise control changes its output and one octave is ordinary noise',()=>{
 const base={...legacy,frequency:7,octaves:5,lacunarity:2.03,persistence:.5,basis:'value'};const values=n=>field(n,context(32));
 for(const [key,value] of Object.entries({frequency:10,octaves:2,lacunarity:1.7,persistence:.8,basis:'perlin',seed:100}))assert.notDeepEqual(values({...base,[key]:value}),values(base),key);
 assert.equal(fbm(.72,.46,23,{octaves:1}),noise(.72,.46,23)*.5);
 for(const bad of [{octaves:0},{octaves:13},{octaves:1.5},{basis:'unknown'},{lacunarity:0},{persistence:2}])assert.throws(()=>validateProgram(program({...base,...bad})),/noise/);
});

test('new Fractal Noise uses the same coordinates in scalar and hybrid-mask contexts',()=>{const n={op:'fbm',seed:88,frequency:6,basis:'perlin',octaves:4,lacunarity:2,persistence:.5};assert.deepEqual(maskField(n,{n:32},{}),field(n,context(32)));});
