import {codec,learn} from './codec.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const docs=Array.from({length:300},(_,i)=>JSON.parse(readFileSync(new URL('../../../dist/type-only/'+(i+1)+'.json',import.meta.url))));
const table=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):learn(docs);
const {encode,decode}=codec(table);
for(const g of docs){
 const program=encode(g);
 assert.equal(JSON.stringify(decode(program)),JSON.stringify(g));
 assert.equal(encode(decode(program)),program);
}
const x={op:'waves',seed:42},simple={op:'vector',x,y:{...x}};
const code=encode(simple),result=decode(code);
assert.equal(result.x,result.y);
assert.equal(code.split('\n').length,3);
for(const bad of ['0=unknown()\nreturn @0','0=named_settings(a=@1)\nreturn @0',
 '0=named_settings(__proto__=7)\nreturn @0','0=named_settings(x=1,x=2)\nreturn @0',
 '0=named_settings(x=1)\nreturn @1','0=named_settings(x=1e999)\nreturn @0']){
 assert.throws(()=>decode(bad));
}
console.log('300 byte-exact examples, shared references and rejection checks passed');
