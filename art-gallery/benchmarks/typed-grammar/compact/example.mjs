// Build the local example only from a reviewed draw. No training shards are served.
import {codec} from './codec.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../../../dist/',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path,root)));
const {encode,decode}=codec(read('type-only-dataset/schema.json'));
const g=read('type-only/282.json'),code=encode(g);
assert.equal(JSON.stringify(decode(code)),JSON.stringify(g));
writeFileSync(new URL('type-only-dataset/example.txt',root),code);
