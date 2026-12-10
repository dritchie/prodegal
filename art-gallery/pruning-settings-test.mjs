import test from 'node:test';import assert from 'node:assert/strict';
import {DEFAULT_PRUNING_SETTINGS,loadPruningSettings,savePruningSettings,validatePruningSettings} from './dist/pruning-settings.js';
const memory=()=>{let value=null;return {getItem:()=>value,setItem:(_,next)=>{value=next;}};};
test('pruning settings roundtrip and invalid storage falls back to calibrated defaults',()=>{
 const storage=memory();assert.deepEqual(loadPruningSettings(storage),DEFAULT_PRUNING_SETTINGS);
 const chosen={threshold:.005,ssimThreshold:.99,rmsCap:.03};savePruningSettings(storage,chosen);assert.deepEqual(loadPruningSettings(storage),chosen);
 storage.setItem('',JSON.stringify({threshold:1}));assert.deepEqual(loadPruningSettings(storage),DEFAULT_PRUNING_SETTINGS);
 assert.deepEqual(loadPruningSettings({getItem(){throw Error('blocked')}}),DEFAULT_PRUNING_SETTINGS);
});
test('invalid, inverted, and nonnumeric thresholds cannot be saved',()=>{
 const storage=memory();savePruningSettings(storage,DEFAULT_PRUNING_SETTINGS);
 for(const value of [{threshold:-.1},{threshold:'1'},{rmsCap:.005},{rmsCap:Infinity},{ssimThreshold:1.1},{ssimThreshold:NaN}])assert.throws(()=>savePruningSettings(storage,{...DEFAULT_PRUNING_SETTINGS,...value}));
 assert.deepEqual(loadPruningSettings(storage),DEFAULT_PRUNING_SETTINGS);
 assert.deepEqual(validatePruningSettings({threshold:0,ssimThreshold:1,rmsCap:0}),{threshold:0,ssimThreshold:1,rmsCap:0});
});
