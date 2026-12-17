// From art-gallery, run node benchmarks/typed-grammar/open.mjs render
// then node benchmarks/typed-grammar/open.mjs check. ImageMagick 7 is needed.
// Optional render shard 0..4 partitions by ID. No ranking or aesthetic rejection.
import {SOURCES,OPERATORS,TREATMENTS,EFFECTS} from '../../dist/genetics.js';
import {patternOps,patternTreatment} from '../../dist/pattern-format.js';
import {SYMMETRIES} from '../../dist/spatial.js';
import {SPATIAL_TRANSFORMS} from '../../dist/spatial-transforms.js';
import {WARP_TYPES} from '../../dist/coordinate-warps.js';
import {ACTIVE_HYBRID_METHODS} from '../../dist/hybrid-methods.js';
import {encodePrograms,decodePrograms} from '../../dist/program-format.js';
import {validateProgram} from '../../dist/graph-editor/engine/hybrid-genome.js';
import {buildGraph} from '../../dist/graph-editor/graph.js';
import {renderPixels} from '../../dist/engine.js';
import {renderHybrid} from '../../dist/hybrid-renderer.js';
import {writeFileSync,readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {draw,exhausted} from './grammar.mjs';
const root='dist/type-only';
const rows=[];
for(let id=1;id<=300;id++){
 if(process.argv[2]==='render'&&process.argv[3]!==undefined&&(id-1)%5!==Number(process.argv[3]))continue;
 let seed=36120000+id,program,stats;
 for(;;){
  try{stats={shared:false};program=encodePrograms(draw(seed,stats));break}
  catch(e){if(e!==exhausted)throw e;seed+=300}
 }
 validateProgram(program);validateProgram(decodePrograms(program));
 const graph=buildGraph(program);
 const path=root+'/'+id;
 const json=JSON.stringify(program,null,2);
 if(process.argv[2]==='check'){
  assert.equal(readFileSync(path+'.json','utf8'),json,'program '+id);
  const image=readFileSync(path+'.webp');
  assert.equal(image.toString('ascii',8,12),'WEBP');
  assert.equal(image.readUInt32LE(4)+8,image.length);
  assert.equal(image.readUInt16LE(26)&16383,480);
  assert.equal(image.readUInt16LE(28)&16383,480);
 }
 if(process.argv[2]==='render'){


  if(existsSync(path+'.webp')&&existsSync(path+'.json')&&readFileSync(path+'.json','utf8')===json)continue;
  console.log(id);
  const pixels=(program.version===3?renderHybrid:renderPixels)(program,480);
  execFileSync('magick',['-size','480x480','-depth','8','rgba:-','-quality','92',path+'.webp'],{input:pixels});
  writeFileSync(path+'.json',json);
 }
 const ops=new Set(graph.nodes.map(n=>n.op));
 const sources=new Map();
 let repeated=false;
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(n.op)ops.add(n.op);
  if(SOURCES.includes(n.op)&&n.seed!==undefined){
   const instances=sources.get(n.op)??new Set();
   if(instances.size&&!instances.has(n.seed))repeated=true;
   instances.add(n.seed);
   sources.set(n.op,instances);
  }
  if(n.inputType==='velocity')ops.add('velocity:'+n.op);
  if(n.kind==='hybrid')ops.add('hybrid:'+n.method);
  if(n.type&&WARP_TYPES.includes(n.type))ops.add('warp:'+n.type);
  if(n.symmetry?.mode)ops.add('spatial:'+n.symmetry.mode);
  for(const [k,v] of Object.entries(n))if(k!=='mask'||n.kind!=='hybrid')visit(v);
 }
 visit(program);
 rows.push({id,seed,shared:stats.shared,repeated,nodes:graph.nodes.length,ops:[...ops].sort(),hybrid:program.version===3});
}
if(process.argv[2]!=='render'){
 const patterns=Object.fromEntries(Object.entries(patternTreatment).map(([a,b])=>[b,a]));
 const expected=new Set([...SOURCES,...OPERATORS,...TREATMENTS.map(t=>patterns[t]??t),...EFFECTS,...patternOps,
 'constant','field','channel','artworkChannel','vectorChannel','fluidChannel','vector','gradient','curl','directionField','composite','previousComposite','output',
 ...ACTIVE_HYBRID_METHODS.map(m=>'hybrid:'+m),...WARP_TYPES.map(t=>'warp:'+t),...[...SYMMETRIES,...SPATIAL_TRANSFORMS].map(m=>'spatial:'+m),...['add','mix','transform'].map(o=>'velocity:'+o)]);
 console.log(rows.length,'graphs,',rows.filter(r=>r.hybrid).length,'hybrids,',expected.size,'coverage checks');
 for(const op of expected)assert(rows.some(r=>r.ops.includes(op)),op);
 if(process.argv[2]==='check')assert.deepEqual(JSON.parse(readFileSync(root+'/index.json')),rows);
 else writeFileSync(root+'/index.json',JSON.stringify(rows));
}
