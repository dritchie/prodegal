import test from 'node:test';import assert from 'node:assert/strict';
import {field,context} from './dist/fields.js';import {maskField} from './dist/hybrid-renderer.js';
import {rng} from './dist/legacy-engine.js';import {encodePrograms,decodePrograms} from './dist/program-format.js';import {radialToShape,circleBands} from './dist/field-format.js';import {buildGraph} from '../graph-viewer/graph.js';import {examples} from '../graph-viewer/examples.js';
const source=e=>({version:2,seed:1,layers:[{field:e,treatment:'applyPalette',palette:0,frequency:.2,light:.4,opacity:1,blend:'normal'}],effects:[]});
test('scalar and seeded hybrid rings preserve old fields and explicit centers',()=>{
 for(const n of [24,192])for(const scale of [.44,4,11.7]){
  const e={op:'radial',scale,seed:31,cx:.2,cy:.7},r=rng(e.seed),x=r(),y=r();
  for(const scalar of [true,false]){const s=radialToShape(e,scalar),actual=scalar?field(s,context(n)):maskField(s,{n},{n});
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){const expected=Math.fround(.5+.5*Math.sin(Math.hypot(i/n-(scalar?.2:x),j/n-(scalar?.7:y))*scale*8));assert(Math.abs(actual[j*n+i]-expected)<1e-6);}
  }
 }
});
test('migration is idempotent in sources, hybrid expressions and scalar wrappers',()=>{
 const e={op:'radial',scale:5,seed:22};const g={version:3,fieldFormat:'literal-v1',graph:{root:'r',nodes:{s:{kind:'source',genome:source(e)},r:{kind:'hybrid',a:'s',b:'s',mask:{op:'multiply',a:e,b:{op:'field',field:e}},method:'mask',stack:[]}}}};
 const saved=encodePrograms(g);assert(!JSON.stringify(saved).includes('"op":"radial"'));assert.equal(encodePrograms(saved),saved);
 const m=decodePrograms(saved).graph.nodes.r.mask;assert.equal(m.a.x,rng(22)());assert.equal(m.b.field.x,.5);
 assert(!buildGraph(g).nodes.some(n=>n.op==='radial'));
});
test('circle bands expose frequency, phase, and center without changing existing shape profiles',()=>{
 const s={op:'shapes',shape:'circle',profile:'bands',x:.5,y:.5,frequency:4,phase:0};assert.equal(circleBands(s,.5,.5),.5);assert.equal(circleBands({...s,phase:Math.PI/2},.5,.5),1);
 for(const e of examples)assert(!buildGraph(e.program).nodes.some(n=>n.op==='radial'));
 assert(examples.some(e=>e.name==='Circle bands'));assert(!examples.some(e=>e.name==='Radial waves'));
});
