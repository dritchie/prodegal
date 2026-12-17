import test from 'node:test';
import assert from 'node:assert/strict';
import {renderPixels} from './dist/engine.js';
import {validateProgram} from './dist/hybrid-genome.js';
import {renderPrograms,encodePrograms} from './dist/program-format.js';
import {art,over,solid,constant,examples} from './dist/image-graph/examples.js';

const red=solid(1,0,0),blue=solid(0,0,1),green=solid(0,1,0);
const pixel=g=>Array.from(renderPixels(g,8).slice(0,4));

test('both composite inputs can be graphs with a shared image',()=>{
 const a=over(red,blue,constant(.5)),b=over(green,blue,constant(.5));
 const g=art(over(a,b,constant(.5))),plan=renderPrograms(g);
 assert.equal(plan.images.length,6);
 assert.deepEqual(pixel(g),[64,64,128,255]);
 assert.deepEqual(pixel(JSON.parse(JSON.stringify(plan))),pixel(g));
 assert.deepEqual(pixel(art(over(red,b,constant(0)))),pixel(art(b)));
});
test('reject cycles, forward references and vector masks',()=>{
 const loop=over(red,blue);
 loop.foreground=loop;
 assert.throws(()=>validateProgram(art(loop)),/cyclic/);
 assert.throws(()=>validateProgram(art({op:'previousComposite',index:0})),/unresolved/);
 assert.throws(()=>validateProgram(art(over(red,blue,{op:'gradient'}))),/scalar mask/);
 const g=renderPrograms(art(over(red,blue)));
 g.images.at(-1).background=2;
 assert.throws(()=>validateProgram(g),/image reference/);
});
test('fourth map survives encoding and affects the image',()=>{
 const [,a,b]=examples[3];
 const g=encodePrograms(art(b));
 assert.deepEqual(renderPixels(g,32),renderPixels(art(b),32));
 assert.notDeepEqual(renderPixels(g,32),renderPixels(art(a),32));
});

import {examples as saved} from '../graph-viewer/examples.js';
test('legacy contour metadata does not dictate the background or mask',()=>{
 const g=structuredClone(encodePrograms(saved.find(x=>x.name==='Contours').program));
 const image=g.layers[0].image;
 image.background=green;
 image.mask=constant(0);
 validateProgram(g);
 assert.deepEqual(pixel(g),[0,255,0,255]);
 image.mask=constant(1);
 image.foreground.alpha=constant(0);
 assert.deepEqual(pixel(g),[0,255,0,255]);
});
