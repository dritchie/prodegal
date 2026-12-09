import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {renderPixels} from './dist/engine.js?v=polymorphic-transform-1';
import {context} from './dist/fields.js?v=polymorphic-transform-1';
import {reduce,error} from './benchmarks/resolution-fixtures.js';
test('terraced relief preview samples at display resolution and reduces block artifacts',async()=>{
 const g=JSON.parse(await readFile(new URL('./fixtures/terrace-2104286127.json',import.meta.url))),channels={};
 const preview=renderPixels(g,420,()=>{},channels),native=renderPixels(g,420,()=>{},null,{nativeResolution:true});
 assert.equal(channels.context.n,420);assert.equal(channels.context.simN,96);assert.deepEqual(preview,native);
 const coarse=renderPixels(g,420,()=>{},null,{context:context(192)}),full=reduce(renderPixels(g,900,()=>{},null,{nativeResolution:true}),900);
 const before=error(reduce(coarse,420),full).rms,after=error(reduce(preview,420),full).rms;
 assert.ok(after<before*.6,`preview error ${before} -> ${after}`);
});
