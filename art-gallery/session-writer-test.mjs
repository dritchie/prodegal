import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionWriter} from './dist/session-writer.js';
import {reviseVote,reviseCompletedVotes} from './dist/guided-preferences.js';

test('new votes skip fitting, historical edits still refit and undo',()=>{
 const state={votes:{},guidedLearning:{featureVersion:2,rounds:[{rows:[
  {id:'a',features:{'field:terrain':1},vote:0},{id:'b',features:{},vote:0}
 ]}]}};
 reviseCompletedVotes(state);
 const original=state.guidedLearning.model;
 state.votes.c={vote:-1};
 reviseVote(state,'c');
 assert.equal(state.guidedLearning.model,original);
 state.votes.a={vote:-1};
 reviseVote(state,'a');
 assert.ok(state.guidedLearning.model.weights['field:terrain']<0);
 delete state.votes.a;
 reviseVote(state,'a');
 assert.deepEqual(state.guidedLearning.model,original);
});

test('coalesce clicks, keep imports separate, recover from a failed commit',async()=>{
 const writes=[];
 const persist=sessionWriter(()=>assert.fail(),()=>({
  postMessage(data){
   writes.push(data.value);
   queueMicrotask(()=>this.onmessage({data:data.fail?{name:'QuotaExceededError',message:'full'}:null}));
  }
 }));
 const state={value:1};
 const first=persist(state);
 state.value=2;
 assert.equal(first,persist(state));
 const failed=assert.rejects(persist({value:3,fail:true},true),{name:'QuotaExceededError'});
 const last=persist({value:4});
 await Promise.all([first,failed,last]);
 assert.deepEqual(writes,[2,3,4]);
});

test('unavailable worker falls back to ordered saves',async()=>{
 const writes=[];
 const persist=sessionWriter(async x=>writes.push(x),()=>{throw Error('blocked');});
 await Promise.all([persist(1),persist(2)]);
 assert.deepEqual(writes,[1,2]);
});
