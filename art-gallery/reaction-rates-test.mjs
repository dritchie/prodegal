import test from 'node:test';import assert from 'node:assert/strict';
import {reactionRates,migrateReaction} from './dist/reaction-format.js';
import {reaction} from './dist/simulation.js';
import {encodePrograms} from './dist/program-format.js';
test('all legacy reaction regimes migrate exactly, including driven initial conditions',()=>{
 for(let i=0;i<6;i++){const old={op:'reaction',seed:23,scale:.4,detail:(i+.5)/6,bias:.6},next=migrateReaction(old);assert(!('detail'in next));assert.equal(migrateReaction(next),next);for(const coupling of [null,{seed:new Float32Array(256).fill(.25),feed:new Float32Array(256).fill(.7)}])assert.deepEqual(reaction(16,old,30,coupling),reaction(16,next,30,coupling));const saved=encodePrograms(next);assert.equal(encodePrograms(saved),saved);assert.deepEqual(reaction(16,next,30),reaction(16,saved,30));}
});
test('feed and kill override regimes independently, including zero',()=>{
 assert.deepEqual(reactionRates({detail:.5,feedRate:0,killRate:0}),{feedRate:0,killRate:0});
 const n=migrateReaction({op:'reaction',seed:23,scale:.4,detail:.5,bias:.6});const base=reaction(16,n,30);
 for(const key of ['feedRate','killRate'])assert.notDeepEqual(base,reaction(16,{...n,[key]:n[key]+.01},30));
});
