import test from 'node:test';
import assert from 'node:assert/strict';
import {STRUCTURES,geometry,rasterizeGeometry,simulateStructure,flame} from './dist/structures.js?v=polymorphic-transform-1';
import {field,context} from './dist/fields.js?v=polymorphic-transform-1';
import {leaf,rng,makeGenome,mutate,walk} from './dist/genetics.js?v=polymorphic-transform-1';
import {preferenceFeatures} from './dist/preferences.js?v=polymorphic-transform-1';
import {thinFilm,compositionMask} from './dist/materials.js?v=polymorphic-transform-1';
const spec=op=>({op,seed:1234,scale:.5,detail:.6,bias:.4});
test('fracture region boundaries follow native geometry across preview and export sizes',()=>{
 const model={kind:'fracture',segments:[{a:[0,0],b:[1,1],width:.002,age:0,region:0}]};
 const preview=rasterizeGeometry(model,96,'region');
 for(const n of [900,1600]){
  const regions=rasterizeGeometry(model,n,'region');
  assert.equal(regions.length,n*n);
  // Crack width is fixed in artwork coordinates, independent of pixel size.
  const y=Math.floor(n/2),x=y+Math.ceil(n*.012);
  assert.ok(regions[y*n+x]>0);
  assert.equal(regions[y*n+y],0);
  assert.equal(regions[Math.floor(n*.25)*n+Math.floor(n*.75)],preview[24*96+72],'fragment identity is stable');
  assert.notEqual(regions[Math.floor(n*.25)*n+Math.floor(n*.75)],regions[Math.floor(n*.75)*n+Math.floor(n*.25)]);
 }
 assert.deepEqual(rasterizeGeometry(model,96,'region'),preview,'export cannot contaminate the preview');
});
test('all new sources are deterministic, finite, nonconstant, and respond to drivers',()=>{
 for(const op of STRUCTURES){const a=field(spec(op),context(64)),b=field(spec(op),context(64));assert.deepEqual(a,b,op);assert.ok(a.every(Number.isFinite),op);assert.ok(Math.max(...a)-Math.min(...a)>.1,op);
 const driven={...spec(op),driver:{op:'waves',seed:7,scale:.8,detail:.6,bias:.3}};
 // Tile compatibility is structural; other generators consume the driver field.
 if(op!=='tiles')assert.notDeepEqual(a,field(driven,context(64)),op);
 }
});
test('retained geometry has bounded segments and native rasterization',()=>{for(const op of ['growth','branches','fracture','tiles']){const g=geometry(spec(op));assert.ok(g.segments.length>0&&g.segments.length<20000,op);const a=rasterizeGeometry(g,64),b=rasterizeGeometry(g,256);assert.equal(b.length,256*256);assert.ok(b.some(x=>x>0));assert.ok(g.segments.every(s=>s.a.every(Number.isFinite)&&s.b.every(Number.isFinite)));assert.notDeepEqual(a,rasterizeGeometry(g,64,'age'));}});
test('evolution includes new sources, materials, composition, and learnable features',()=>{const r=rng(88);for(const op of STRUCTURES){const g=makeGenome(r);g.layers[0].field=leaf(r,op);assert.ok(preferenceFeatures(g)[`field:${op}`]);}let g=makeGenome(r);for(let i=0;i<200;i++){g=mutate(g,r);assert.ok(g.layers.flatMap(l=>walk(l.field)).length<2000);}});
test('thin film responds to incidence and composition leaves negative space',()=>{assert.notDeepEqual(thinFilm([.5,.5,.5],.5,0,0),thinFilm([.5,.5,.5],.5,3,2));const c={mode:'island',x:.5,y:.5,radius:.2,softness:.05,strength:1};assert.ok(compositionMask(c,.5,.5)>.9);assert.ok(compositionMask(c,0,0)<.01);});

test('spatial repulsion preserves pre-optimization geometry with scalar and velocity drivers',async()=>{
 const {createHash}=await import('node:crypto');
 const fixtures=[[1,'96781f6e5dc470cd4714913348b663163954cc2e080191817e104d4071ea26b9'],[42,'bbb975a9121d3dc289cae5be21faa25603ec721fd6f220ccbb8901c2ec2065d4'],[93,'0941ddbb6a781d77522d649d4b280d1809f470ed54bbd3e855635276f51b70f4']];
 for(const [seed,expected]of fixtures){const model=geometry({op:'growth',seed,detail:.6,scale:.4,bias:.7},(u,v)=>u*v,(u,v)=>[v*.1,-u*.1]);assert.equal(createHash('sha256').update(JSON.stringify(model)).digest('hex'),expected);}
});
test('geometry reuse spans raster sizes and isolates changed drivers',()=>{
 const node={...spec('growth'),seed:9876},a=context(48),b=context(72),c=context(48);field(node,a);field(node,b);
 const first=[...a.structures.values()][0];assert.equal([...b.structures.values()][0],first);
 field({...node,driver:spec('waves')},c);assert.notEqual([...c.structures.values()][0],first);
});


test('optimized structures preserve reference geometry and Float32 fields',async()=>{
 const {createHash}=await import('node:crypto'),{readFile}=await import('node:fs/promises'),fixtures=JSON.parse(await readFile(new URL('./benchmarks/gpu/structure-reference.json',import.meta.url),'utf8'));
 const guide=(x,y)=>.5+.2*Math.sin(x*10)*Math.cos(y*9),velocity=(x,y)=>[Math.sin(y*5),Math.cos(x*7)],hash=x=>createHash('sha256').update(x).digest('hex');
 for(const fixture of fixtures){const node={op:fixture.op,seed:123,scale:.5,detail:.6,bias:.7},out=['physarum','deposition'].includes(node.op)?simulateStructure(node,guide,velocity):node.op==='flame'?flame(node,420,guide):geometry(node,guide,velocity);assert.equal(hash(out.segments?JSON.stringify({segments:out.segments,kind:out.kind}):new Uint8Array(out.buffer)),fixture.hash,node.op);if(out.segments)assert.equal(hash(new Uint8Array(rasterizeGeometry(out,420).buffer)),fixture.rasterHash,node.op+' raster');}
});


test('fracture density keeps its preview stroke width and edge profile at export sizes',()=>{
 for(const width of [.001,.008,.02]){
  const model={kind:'fracture',segments:[{a:[.125,.5],b:[.875,.5],width,age:.7,region:1}]};let reference;
  for(const n of [192,420,900,1600]){
   const values=rasterizeGeometry(model,n);let integral=0;
   for(let y=0;y<n;y++)integral+=values[y*n+Math.floor(n/2)]/n;
   if(n===192)reference=integral;
   else assert.ok(Math.abs(integral-reference)<.001,`${width} width changed at ${n}px: ${integral} vs ${reference}`);
  }
 }
});

test('CPU simulation buffers and stencils preserve boundary-case reference hashes',async()=>{
 const {createHash}=await import('node:crypto'),{readFile}=await import('node:fs/promises'),{simulationFixture}=await import('./benchmarks/cpu-workload.js'),{sample}=await import('./dist/simulation.js?v=polymorphic-transform-1');
 const fixtures=JSON.parse(await readFile(new URL('./benchmarks/cpu-simulation-reference.json',import.meta.url),'utf8'));
 for(const {spec,hash} of fixtures){const out=simulationFixture({geometry,simulateStructure,sample},spec);assert.equal(createHash('sha256').update(out.segments?JSON.stringify({segments:out.segments,kind:out.kind}):new Uint8Array(out.buffer)).digest('hex'),hash,`${spec.op} ${spec.seed} ${spec.n}`);}
});
