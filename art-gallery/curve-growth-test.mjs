import test from 'node:test';import assert from 'node:assert/strict';
import {extractContours,growContours} from './dist/curve-growth.js';import {field,context} from './dist/fields.js';
import {encodePrograms} from './dist/program-format.js';import {buildGraph} from '../graph-viewer/graph.js';import {examples} from '../graph-viewer/examples.js';import {parameterRows} from '../graph-viewer/inspector.js';
const n=32,grid=f=>Float32Array.from({length:n*n},(_,i)=>f(i%n/n,Math.floor(i/n)/n));
test('extracts closed loops, separate components, open lines, and empty levels',()=>{
 const circle=extractContours(grid((x,y)=>Math.hypot(x-.5,y-.5)),n,.2);assert.equal(circle.length,1);assert(circle[0].closed);
 const pair=extractContours(grid((x,y)=>Math.min(Math.hypot(x-.25,y-.5),Math.hypot(x-.75,y-.5))),n,.14);assert.equal(pair.length,2);assert(pair.every(c=>c.closed));
 const line=extractContours(grid(x=>x),n,.4);assert.equal(line.length,1);assert(!line[0].closed);assert(line[0].points.every(p=>Math.abs(p[0]-.4)<1e-6));
 assert.deepEqual(extractContours(grid(()=>.2),n,.5),[]);
 const saddle=extractContours(new Float32Array([1,0,0,1]),2,.5);assert.equal(saddle.length,2);assert(saddle.every(c=>!c.closed));
});
test('growth retains all components and open endpoints without closing the boundary',()=>{
 const curves=extractContours(grid((x,y)=>Math.min(Math.hypot(x-.25,y-.5),Math.hypot(x-.75,y-.5))),n,.14),node={scale:.8,detail:.4,bias:0};
 const result=growContours(curves,node,()=>.5,()=>[0,0]);assert.deepEqual(new Set(result.segments.map(s=>s.region)),new Set([0,1]));assert(result.segments.every(s=>[...s.a,...s.b].every(Number.isFinite)));
 const open=extractContours(grid(x=>x),n,.4)[0],out=growContours([open],node,()=>.5,()=>[0,0]);assert.deepEqual(out.segments[0].a,open.points[0]);assert.deepEqual(out.segments.at(-1).b,open.points.at(-1));
 assert.equal(growContours([],node,()=>.5,()=>[0,0]).segments.length,0);
});
test('growth examples use a separate Isocontour operation',()=>{
 const cases=examples.filter(e=>e.name.startsWith('Curve growth ·'));assert.equal(cases.length,3);
 for(const e of cases){const saved=encodePrograms(e.program);assert.equal(encodePrograms(saved),saved);const model=buildGraph(saved),node=model.nodes.find(n=>n.op==='growth'),iso=model.nodes.find(n=>n.op==='isocontour');assert(iso);assert(model.edges.some(e=>e.target===node.id&&e.port==='initialContours'));assert(!parameterRows(node,model,[]).some(r=>r.label==='Iso-level'));assert(parameterRows(iso,model,[]).some(r=>r.label==='Iso-level'));}
});
test('renderer consumes the field and iso-level, including no-contour output',()=>{
 const node={op:'growth',seed:1,scale:.8,detail:.4,bias:0,initialField:{op:'shapes',shape:'circle',profile:'soft',x:.5,y:.5,radius:.25,softness:.05,strength:1},isoLevel:.5};
 const render=node=>field(node,context(32));const a=render(node);assert(a.some(v=>v>0));assert.notDeepEqual(a,render({...node,isoLevel:.8}));assert(render({...node,isoLevel:2}).every(v=>v===0));
 const offset={...node.initialField,x:.3,y:.4,radius:.16};const single=render({...node,initialField:offset}),mirrored=render({...node,initialField:{op:'symmetry',a:offset,symmetry:{mode:'mirrorX'}}});assert.notDeepEqual(single,mirrored);
});

test('optimized neighbor lookup preserves reference geometry, including off-canvas contours',async()=>{
 const {createHash}=await import('node:crypto');
 // Frozen from the original neighbor-search implementation, including history.
 const cases=[
  [{points:[[.1,.1],[.9,.1],[.9,.9],[.1,.9]],closed:true},'f205c3403b18149aaa5c312ba4734e67df6cb344d308eded8e59ff4db74bee2f'],
  [{points:[[-.5,.1],[.5,.6],[1.5,.9]],closed:false},'6cc8668d269d11e8cb7c1b08779c631ecf8867d65e1d51ed57dc77d6535fa506'],
  [{points:[[0,0],[1,0],[1,1],[0,1]],closed:true},'ea9fc6e85fb9a18bb73a6c40e25596cf34298aed8bf3e1b78daf717a37d4fdcd']
 ];
 for(const [curve,expected] of cases){const model=growContours([curve],{iterations:30,retainHistory:true,historyInterval:3,repulsionRadius:.025,maxCurvePoints:420},(x,y)=>x*y,(x,y)=>[x-.5,y-.5]);assert.equal(createHash('sha256').update(JSON.stringify(model)).digest('hex'),expected);}
});
