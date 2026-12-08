import test from 'node:test';import assert from 'node:assert/strict';
import {distanceTransform,imageContours,segmentContours} from './dist/contour-ops.js';
import {field,context,contourCurves} from './dist/fields.js';import {encodePrograms} from './dist/program-format.js';
import {examples} from '../graph-viewer/examples.js';import {buildGraph} from '../graph-viewer/graph.js';
test('signed distance matches brute-force distances to opposite pixels without wrapping',()=>{
 for(const n of [3,8,17]){const a=Float32Array.from({length:n*n},(_,i)=>i%13===2?1:0),actual=distanceTransform(a,n,.5);for(let i=0;i<a.length;i++){const sites=[...a.keys()].filter(j=>a[j]!==a[i]);const d=Math.min(...sites.map(j=>Math.hypot(i%n-j%n,Math.floor(i/n)-Math.floor(j/n))/n));const expected=(a[i]?-1:1)*Math.max(0,d-.5/n);assert(Math.abs(actual[i]-expected)<1e-7);}}
 assert(distanceTransform(new Float32Array(64),8).every(v=>v>0));assert(distanceTransform(new Float32Array(64).fill(1),8).every(v=>v<0));
 const a=new Float32Array(64);a[0]=1;assert(Math.abs(distanceTransform(a,8,.5)[7]-.8125)<1e-7);
});
test('only bright stroke thickness is negative; enclosed dark holes remain positive',()=>{
 const n=32,a=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const r=Math.hypot(x-16,y-16);a[y*n+x]=r>=8&&r<=11?1:0;}const sdf=distanceTransform(a,n);assert(sdf[16*n+16]>0);assert(sdf[16*n+26]<0);assert(sdf[0]>0);
 const b=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=13;x<=18;x++)b[y*n+x]=1;const line=distanceTransform(b,n);assert(line[16*n+15]<line[16*n+13]);assert(line[16*n+12]>0);
 const expr={op:'distanceTransform',a:{op:'shapes',shape:'circle',profile:'soft',radius:.25,softness:0},threshold:.5};const result=field(expr,context(n));assert(result[16*n+16]<0);assert(result[0]>0);
});
test('raster centerline tracing preserves open paths, loops, and forks',()=>{
 const n=20,a=new Float32Array(n*n);for(let y=2;y<18;y++)for(let x=9;x<=11;x++)a[y*n+x]=1;const lines=imageContours(a,n);assert.equal(lines.length,1);assert(!lines[0].closed);
 const ring=new Float32Array(n*n);for(let i=4;i<=15;i++){ring[4*n+i]=ring[15*n+i]=ring[i*n+4]=ring[i*n+15]=1;}assert(imageContours(ring,n).some(c=>c.closed));
 const paths=segmentContours([{a:[0,0],b:[.5,.5]},{a:[.5,.5],b:[1,0]},{a:[.5,.5],b:[.5,1]}]);assert.equal(paths.length,3);assert(paths.every(p=>!p.closed));
});
test('legacy extraction migrates into explicit operations with identical growth',()=>{
 const old={op:'growth',seed:1,scale:.5,detail:.4,bias:0,initialField:{op:'shapes',shape:'circle',profile:'soft',x:.5,y:.5,radius:.25,softness:.05},isoLevel:.6};const next=encodePrograms(old);assert.equal(next.initialContours.op,'isocontour');assert(!('isoLevel'in next));assert(!('initialField'in next));assert.equal(encodePrograms(next),next);assert.deepEqual(field(old,context(32)),field(next,context(32)));
});
test('Isocontour renders linework and Growth accepts arbitrary raster contour images',()=>{
 const iso={op:'isocontour',a:{op:'shapes',shape:'circle',profile:'soft',radius:.25,softness:.05},isoLevel:.5};const a=field(iso,context(64));assert(a.some(v=>v>0));assert(a.some(v=>v===0));const transformed={op:'symmetry',a:iso,symmetry:{mode:'mirrorX'}};assert(contourCurves(transformed,context(64)).length>0);const growth={op:'growth',initialContours:transformed,scale:.5,detail:.4,bias:0};assert(field(growth,context(32)).some(v=>v>0));
});
test('distance examples wire operations from each structural source',()=>{
 for(const op of ['growth','branches','fracture','tiles']){assert(examples.some(e=>{const m=buildGraph(e.program);return m.nodes.some(n=>n.op==='distanceTransform')&&m.nodes.some(n=>n.op===op);}));}
});
