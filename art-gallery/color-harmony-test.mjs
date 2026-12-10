import test from 'node:test';
import assert from 'node:assert/strict';
import {samplePalette} from './dist/color-harmony.js';
import {makeGenome,mutate,crossover,rng} from './dist/genetics.js';
import {makeHybrid,mutateHybrid} from './dist/hybrid-genome.js';
import {renderPixels} from './dist/engine.js';
function check(g){const allowed=new Set(g.colorPalette.colors);let slots=0;function visit(v){if(!v||typeof v!=='object')return;if(v.colors){slots++;assert.equal(v.colors.length,5);assert(v.colors.every(c=>allowed.has(c)));}for(const [k,c] of Object.entries(v))if(!['colorPalette','colors','artwork'].includes(k))visit(c);}visit(g);assert(slots>0);}
test('authored palettes retain perceptual value order under seeded variation',()=>{
 const designs=new Set(),categories={};
 for(let seed=1;seed<=1000;seed++){
  const p=samplePalette(rng(seed));designs.add(p.design);categories[p.category]=(categories[p.category]??0)+1;
  if(p.category==='neutral-color'){const neutral=c=>c.slice(1,3)===c.slice(3,5)&&c.slice(3,5)===c.slice(5,7);assert(p.colors.some(neutral));assert(p.colors.some(c=>!neutral(c)));if(p.design.startsWith('black-')||p.design==='ink-jade-coral'||p.design==='silver-rose')assert.equal(p.colors[0],'#000000');}
  if(p.category==='monochrome')for(const c of p.colors){assert.equal(c.slice(1,3),c.slice(3,5));assert.equal(c.slice(3,5),c.slice(5,7));}
  assert.deepEqual(p,samplePalette(rng(seed)));assert.equal(p.model,'authored-perceptual');
  assert.equal(new Set(p.colors).size,5);assert(p.colors.every(c=>/^#[0-9a-f]{6}$/.test(c)));
  for(let i=1;i<5;i++)assert(p.lightness[i]-p.lightness[i-1]>.07);
 }
 assert.equal(designs.size,40);for(const category of ['tonal','multihue','monochrome','neutral-color'])assert(categories[category]>25);
});
test('all generation paths share a palette without changing parents',()=>{const a=makeGenome(rng(21)),b=makeGenome(rng(32)),before=JSON.stringify([a,b]);for(const g of [a,b,mutate(a,rng(43)),crossover(a,b,rng(54)),makeHybrid(a,b,'mask',rng(65))]){check(g);check(JSON.parse(JSON.stringify(g)));}check(mutateHybrid(makeHybrid(a,b,'mask',rng(76)),rng(87)));assert.equal(JSON.stringify([a,b]),before);});
test('renderer uses stored slots; old programs remain deterministic',()=>{const g=makeGenome(rng(18));g.layers=g.layers.slice(0,1);Object.assign(g.layers[0],{field:{op:'waves',seed:5,scale:.4,detail:.4,bias:.5},treatment:'applyPalette',mask:null,pipeline:[],symmetry:null});g.effects=[];g.symmetry=null;g.pipeline=[];const a=renderPixels(g,24);g.layers[0].colors=Array(5).fill('#ff0000');assert.notDeepEqual(a,renderPixels(g,24));delete g.layers[0].colors;delete g.colorPalette;assert.deepEqual(renderPixels(g,24),renderPixels(JSON.parse(JSON.stringify(g)),24));});
test('GPU alternating palettes recolor images without recoloring scalar geometry',async()=>{
 const {textureSymmetry}=await import('./dist/gpu-spatial.js');
 const draws=[],gpu={texture:n=>({n,scalar:false}),scalar:n=>({n,scalar:true}),draw:(shader,out,inputs,uniforms)=>draws.push({shader,out,inputs,uniforms}),free:()=>{}};
 const symmetry={mode:'mirrorXY',variation:'alternate',colors:samplePalette(rng(99)).colors};
 const scalar=textureSymmetry(gpu,{n:4,scalar:true},symmetry);
 assert.equal(scalar.scalar,true);assert.equal(draws.length,1);assert.equal(draws[0].uniforms.useAlternate,0);
 draws.length=0;
 textureSymmetry(gpu,{n:4,scalar:false},symmetry,()=>Array(5).fill([0,0,0]));
 assert.equal(draws.length,2);assert.deepEqual(draws[0].uniforms.c0,[1,3,5].map(i=>parseInt(symmetry.colors[0].slice(i,i+2),16)/255));
});
