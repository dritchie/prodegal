import test from 'node:test';
import assert from 'node:assert/strict';
import {textureThreshold} from './dist/gpu-distance.js?v=warp-distance-1';
test('GPU thresholds preserve double-precision >= classification of Float32 texels',()=>{
 const values=Float32Array.from([0,-0,1,-1,.5,-.5,1e-40,-1e-40,1e20,-1e20]);
 for(const value of values)for(const threshold of [value,value+Number.EPSILON,value-Number.EPSILON,value*1.00000001,value*.99999999]){
  const bound=textureThreshold(threshold);for(const sample of values)assert.equal(sample>=bound,sample>=threshold,`${sample} >= ${threshold}`);
 }
 assert.equal(textureThreshold(Infinity),Infinity);assert.equal(textureThreshold(-Infinity),-Infinity);
 assert.ok(Number.isNaN(textureThreshold(NaN)));
});
