import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {field,context} from './dist/fields.js?v=polymorphic-transform-1';
import {renderPixels} from './dist/engine.js?v=polymorphic-transform-1';
import {reduce,error} from './benchmarks/resolution-fixtures.js';
const genome=()=>readFile(new URL('./fixtures/terrace-778432675.json',import.meta.url),'utf8').then(JSON.parse);
test('nested terrace plateau levels retain the established preview mapping',async()=>{
 const g=await genome(),expected=[0,0.21262457966804504,0.4252491593360901,0.6378737688064575,0.8504983186721802,1];
 // Render export first too: the calibration must not depend on which size ran first.
 for(const n of [900,420,1600,192]){const values=field(g.layers[0].field,context(n));assert.deepEqual([...new Set(values)].sort((a,b)=>a-b),expected,`${n}px plateau levels`);}
});
test('saved contour bands retain their light area at detail and export sizes',async()=>{
 const g=await genome();let preview,coverage;
 for(const n of [420,900,1600]){const p=renderPixels(g,n,()=>{},null,{nativeResolution:n!==420}),small=reduce(p,n);let lit=0;for(let i=0;i<p.length;i+=4)if(p[i]+p[i+1]+p[i+2]>300)lit++;lit/=n*n;
 if(n===420){preview=small;coverage=lit;assert.ok(lit>.07,'established light bands survive');}else{assert.ok(Math.abs(lit-coverage)<.015,`${n}px light area ${lit} vs ${coverage}`);assert.ok(error(preview,small).rms<.02,`${n}px image mismatch`);}}
});


test('pattern rasters stay resolution-specific during terrace calibration',()=>{
 const pattern={op:'patternChannel',channel:'coverage',source:{op:'contourBands',field:{op:'waves',seed:17,scale:.4,detail:.4,bias:.5},lineFrequency:9,lineWidth:.2,lineSharpness:12}};
 const ctx=context(96),small=field(pattern,ctx);
 const larger={...ctx,n:420,cache:new Map()},large=field(pattern,larger);
 assert.equal(small.length,96*96);assert.equal(large.length,420*420);
 const values=field({op:'terrace',a:pattern,levels:8},ctx);
 assert(values.every(Number.isFinite));
 assert.deepEqual(large,field(pattern,context(420)));
});
