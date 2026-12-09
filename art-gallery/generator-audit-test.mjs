import test from 'node:test';import assert from 'node:assert/strict';
import {generatorSettings,migrateGeneratorSettings,validateGeneratorSettings} from './dist/generator-settings.js?v=polymorphic-transform-1';
import {field,context} from './dist/fields.js';import {geometry,simulateStructure,flame} from './dist/structures.js';import {reaction,fluid} from './dist/simulation.js';import {encodePrograms,decodePrograms} from './dist/program-format.js';
const ops=['cells','waves','gyroid','julia','tiles','physarum','deposition','flame','gabor','reaction','fluid','growth','shapes'];
const node=op=>({op,seed:1019,scale:.58,detail:.47,bias:.63,...(op==='shapes'?{shape:'star',profile:'outline'}:{})});
const render=n=>['growth','tiles'].includes(n.op)?geometry(n):['physarum','deposition'].includes(n.op)?simulateStructure(n,undefined,undefined,24):n.op==='flame'?flame(n,24):n.op==='reaction'?reaction(24,n,10).v:n.op==='fluid'?fluid(24,n).dye:field(n,context(24));
test('all audited sources preserve legacy defaults and migration is idempotent',()=>{for(const op of ops){const n=node(op),m=migrateGeneratorSettings(n);assert.deepEqual(render(n),render(m),op);assert.equal(migrateGeneratorSettings(m),m,op);assert.deepEqual(decodePrograms(encodePrograms(m)),decodePrograms(m),op);}});
test('independent controls affect their renderer',()=>{const changes={cells:{siteCount:8},waves:{radialFrequency:2},gyroid:{frequency:3},julia:{iterations:20},tiles:{connectionProbability:.1},physarum:{sensorAngle:1.2},deposition:{iterations:20},flame:{samplesPerPixel:2},gabor:{envelopeFalloff:6},reaction:{diffusionB:.25},fluid:{timeStep:.3},growth:{neighborSpacing:.02},shapes:{outlineSharpness:15}};for(const [op,values]of Object.entries(changes)){const n=node(op);assert.notDeepEqual(render(n),render({...n,...values}),op);}});
test('invalid artistic control values are rejected',()=>{const need=(ok,msg)=>{if(!ok)throw Error(msg)};for(const n of [{op:'cells',siteCount:0},{op:'physarum',agentCount:1.5},{op:'growth',repulsionRadius:0},{op:'fluid',timeStep:NaN},{op:'deposition',waterDiffusion:2},{op:'julia',iterations:100000}])assert.throws(()=>validateGeneratorSettings(n,need));});

test('deposition GPU resolution defaults and overrides persist without changing CPU rendering',()=>{
 const a=node('deposition');assert.equal(generatorSettings(a).gpuResolution,384);
 const b={...a,gpuResolution:768};assert.equal(decodePrograms(encodePrograms(b)).gpuResolution,768);
 assert.deepEqual(render(a),render(b));
 const need=(ok,msg)=>{if(!ok)throw Error(msg)};
 for(const gpuResolution of [0,15,384.5,2049])assert.throws(()=>validateGeneratorSettings({...a,gpuResolution},need));
});
