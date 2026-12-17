import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeDeformations} from './dist/deformation-format.js';
import {renderPixels} from './dist/engine.js';
import {art,paint,waves} from './dist/image-graph/examples.js';

const taper={op:'deform',type:'taper',amount:.3,_compose:true};
const bend={op:'deform',type:'bend',amount:.4};
const transform={op:'transform',symmetry:{type:'hyperbolic',mode:'strip',curvature:.7}};
const stages=pipeline=>decodeDeformations({pipeline}).pipeline;
test('a different stage or end of pipeline terminates a chain without dropping maps',()=>{
 const first={op:'deform',warps:[{type:'taper',amount:.3}]};
 assert.deepEqual(stages([taper]),[first]);
 assert.deepEqual(stages([taper,transform,bend]),[first,transform,{op:'deform',warps:[{type:'bend',amount:.4}]}]);
 const g=art(paint(waves,2));
 assert.deepEqual(renderPixels({...g,pipeline:[taper]},32),renderPixels({...g,pipeline:[first]},32));
});
test('a shared stage can continue in one use and terminate in another',()=>{
 const [fused,other,last]=stages([taper,bend,transform,taper]);
 assert.equal(fused.warps.length,2);
 assert.deepEqual(other,transform);
 assert.equal(last.warps.length,1);
 assert.equal(taper._compose,true);
 assert.throws(()=>stages([taper,{op:'deform'}]),/Invalid deformation chain/);
});
