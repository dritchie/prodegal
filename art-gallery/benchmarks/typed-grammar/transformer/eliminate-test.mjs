import test from 'node:test';
import assert from 'node:assert/strict';
import {eliminateDeadCode} from './eliminate.mjs';

test('retain only the final root and its shared inputs, preserving seed values',()=>{
 const input='0=waves(#0)\n1=waves(#1)\n2=art(#2,[@0],[])\n3=layer(@1)\n4=layer(@1)\n5=art(#1,[@3;@4],[])\nreturn @5';
 const live=eliminateDeadCode(input,[900,111,222]);
 assert.deepEqual(live,{nodes:4,seeds:[111],code:
  '0=waves(#0)\n1=layer(@0)\n2=layer(@0)\n3=art(#0,[@1;@2],[])\nreturn @3'});
 assert.deepEqual(eliminateDeadCode(live.code,live.seeds),live);
});
test('hybrid roots retain seed identity even when first-use order changes',()=>{
 const live=eliminateDeadCode('0=discard(#0)\n1=art(#1,[],[])\n2=source(a,@1)\n3=graph(@2)\n4=hybrid(#0,@3)\nreturn @4',[100,200]);
 assert.deepEqual(live.seeds,[200,100]);
 assert.equal(live.code,'0=art(#0,[],[])\n1=source(a,@0)\n2=graph(@1)\n3=hybrid(#1,@2)\nreturn @3');
});
test('reject forward references and invalid returns',()=>{
 assert.throws(()=>eliminateDeadCode('0=graph(@1)\n1=hybrid(#0,@0)\nreturn @1',[1]),/backward/);
 assert.throws(()=>eliminateDeadCode('0=art(#0,[],[])\nreturn @1',[1]),/return/);
});
