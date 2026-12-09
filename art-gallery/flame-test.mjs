import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {flame} from './dist/structures.js?v=polymorphic-transform-1';
import {flameGuide} from './benchmarks/flame-fixtures.js';
test('flame preserves generated and custom transform orbit histograms exactly',async()=>{
 const cases=JSON.parse(await readFile(new URL('./benchmarks/flame-reference.json',import.meta.url),'utf8'));
 for(const {spec,hash} of cases)assert.equal(createHash('sha256').update(new Uint8Array(flame(spec.node,spec.n,flameGuide).buffer)).digest('hex'),hash,JSON.stringify(spec));
});
