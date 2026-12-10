import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {imageDifference,structuralSimilarity,negligibleDifference,pruneDiscovery} from './dist/discovery-pruning.js';
function fixture(name){const rgb=gunzipSync(readFileSync(new URL(`./fixtures/pruning/${name}.rgb.gz`,import.meta.url))),rgba=new Uint8ClampedArray(420*420*4);assert.equal(rgb.length,420*420*3);for(let i=0;i<420*420;i++){rgba.set(rgb.subarray(i*3,i*3+3),i*4);rgba[i*4+3]=255;}return rgba;}
const before=fixture('before'),after=fixture('after');
// Area average, including fractional source pixels, to model the small audit.
function resize(pixels,size){const out=new Uint8ClampedArray(size*size*4),scale=420/size;for(let y=0;y<size;y++)for(let x=0;x<size;x++){const sums=[0,0,0];for(let sy=Math.floor(y*scale);sy<Math.ceil((y+1)*scale);sy++)for(let sx=Math.floor(x*scale);sx<Math.ceil((x+1)*scale);sx++){const weight=(Math.min(sy+1,(y+1)*scale)-Math.max(sy,y*scale))*(Math.min(sx+1,(x+1)*scale)-Math.max(sx,x*scale));for(let c=0;c<3;c++)sums[c]+=pixels[(sy*420+sx)*4+c]*weight;}for(let c=0;c<3;c++)out[(y*size+x)*4+c]=sums[c]/(scale*scale);out[(y*size+x)*4+3]=255;}return out;}
const smallBefore=resize(before,96),smallAfter=resize(after,96);
const solid=(r,g=r,b=r)=>Uint8ClampedArray.from({length:16*16*4},(_,i)=>[r,g,b,255][i%4]);
test('supplied faint overlay is prunable at both audit and preview sizes',()=>{
 for(const [a,b] of [[before,after],[smallBefore,smallAfter]]){
  const rms=imageDifference(a,b),ssim=structuralSimilarity(a,b);
  console.log({size:Math.sqrt(a.length/4),rms,ssim});
  assert.ok(rms>.01&&rms<=.02);assert.ok(ssim>=.975);assert.equal(negligibleDifference(a,b),true);
 }
});
test('the pruning pass removes the supplied overlay with default settings',async()=>{
 const field={op:'constant',value:.4},layer={field,treatment:'applyPalette',palette:0,opacity:1,blend:'normal'};
 const g={version:2,fieldFormat:'literal-v1',seed:42,layers:[layer,{...layer,opacity:.1}],effects:[]};
 const result=await pruneDiscovery(g,{render:(p,n)=>p.layers.length===2?(n===96?smallAfter:after):(n===96?smallBefore:before)});
 assert.equal(result.genome.layers.length,1);assert.equal(g.layers.length,2);
});
test('low-amplitude new structure fails SSIM even inside the relaxed RMS cap',()=>{
 const a=solid(128),b=solid(128);for(let i=0;i<16*16;i++)for(let c=0;c<3;c++)b[i*4+c]+=((i+Math.floor(i/16))%2?5:-5);
 assert.ok(imageDifference(a,b)>.01&&imageDifference(a,b)<.02);
 assert.ok(structuralSimilarity(a,b)<.975);assert.equal(negligibleDifference(a,b),false);
});
test('RGB cap protects color changes that luminance SSIM considers similar',()=>{
 const a=solid(128),b=solid(148,122,128);
 assert.ok(structuralSimilarity(a,b)>.975);assert.ok(imageDifference(a,b)>.02);assert.equal(negligibleDifference(a,b),false);
});
test('SSIM includes partial edge blocks, is symmetric, and matches identical images',()=>{
 assert.ok(Math.abs(structuralSimilarity(before,before)-1)<1e-12);
 assert.equal(structuralSimilarity(before,after),structuralSimilarity(after,before));
 const a=new Uint8ClampedArray(9*9*4).fill(128),b=a.slice();for(let i=0;i<9;i++)b[(i*9+8)*4]=255;
 assert.ok(structuralSimilarity(a,b)<1);assert.throws(()=>structuralSimilarity(a,b,0),/dimensions/);
});
