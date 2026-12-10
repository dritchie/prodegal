import test from 'node:test';import assert from 'node:assert/strict';
import {sdf} from './dist/spatial.js?v=polymorphic-transform-1';import {normalize} from './dist/simulation.js?v=polymorphic-transform-1';
import {decodePrograms,encodePrograms} from './dist/program-format.js';
import {coordinateMapper,WARP_TYPES} from './dist/coordinate-warps.js?v=polymorphic-transform-1';
import {field,context,fbm} from './dist/fields.js?v=polymorphic-transform-1';import {makeGenome,mutate,rng,programNodes,describe,randomWarp} from './dist/genetics.js?v=polymorphic-transform-1';
import {preferenceFeatures} from './dist/preferences.js?v=polymorphic-transform-1';import {packState,unpackState} from './dist/exploration.js?v=polymorphic-transform-1';
const shape={op:'shapes',shape:'box',profile:'outline',seed:7,scale:.4,detail:.5,bias:.5};
const deps={noise:fbm,scalar:()=>((x,y)=>.5+.3*Math.sin(x*13+y*7)),velocity:()=>()=>[.01,-.02]};
test('all inverse maps are finite and zero-strength is identity; fluid backtrace has correct units and direction',()=>{
 for(const type of WARP_TYPES){const w={type,amount:.7,frequency:.5,angle:.2,cx:.1,cy:-.1};const map=coordinateMapper([w],deps);for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)assert.ok(map(i/10,j/10).every(Number.isFinite),type);assert.deepEqual(coordinateMapper([{...w,amount:0}],deps)(.12,-.27),[.12,-.27]);}
 const p=coordinateMapper([{type:'flow',amount:.5}],deps)(.2,.1);assert.ok(Math.abs(p[0]-.08)<1e-10);assert.ok(Math.abs(p[1]-.34)<1e-10);
});
test('warp order matters and SDF evaluation creates distinct deterministic shapes',()=>{
 const a={type:'bend',amount:.7},b={type:'twist',amount:.6};assert.notDeepEqual(coordinateMapper([a,b],deps)(.2,.3),coordinateMapper([b,a],deps)(.2,.3));
 const base=field(shape,context(40)),signatures=new Set();for(const type of WARP_TYPES){const w={type,amount:.7,frequency:.5,seed:12,driver:{op:'waves',seed:3,scale:.4,detail:.3,bias:.2},flow:{op:'fluid',seed:3,scale:.4,detail:.3,bias:.2}};const node={...shape,warps:[w]},ctx=context(40);ctx.simN=24;const out=field(node,ctx);assert.ok(out.every(Number.isFinite));assert.ok(out.some((v,i)=>Math.abs(v-base[i])>.05),type);assert.deepEqual(out,field(node,ctx));signatures.add(Array.from(out,v=>v.toFixed(3)).join(','));}assert.equal(signatures.size,WARP_TYPES.length);
 assert.deepEqual(field({...shape,warps:[{type:'bend',amount:0}]},context(40)),base);
});
test('evolution discovers and mutates warps, preference features and saved programs retain them',()=>{
 const types=new Set();let g;for(let i=0;i<200;i++){types.add(randomWarp(rng(i+900)).type);g=makeGenome(rng(i));for(const n of programNodes(g))for(const w of n.warps??[])types.add(w.type);g=mutate(g,rng(i+500));for(const n of programNodes(g))assert.ok((n.warps?.length??0)<=3);}assert.equal(types.size,WARP_TYPES.length);
 g.layers[0].field={...shape,warps:[{type:'bend',amount:.5},{type:'displace',amount:.5,driver:{op:'reaction',seed:2,scale:.3,detail:.2,bias:.2}}]};const f=preferenceFeatures(g);assert.equal(f['warp:bend'],1);assert.equal(f['warp:displace'],1);assert.equal(f['field:reaction'],1);assert.match(describe(g.layers[0].field),/Parabolic bend/);
 const state={rounds:[[g]],favorites:{},votes:{},generation:1};assert.deepEqual(unpackState(packState(state)).rounds[0][0],decodePrograms(encodePrograms(g)));
});

test('coordinates are warped before analytic SDF evaluation, not after rasterization',()=>{
 const n=24,node={...shape,warps:[{type:'bend',amount:.6}]},r=rng(node.seed);r();const angle=r()*6.283,c=Math.cos(angle),s=Math.sin(angle),raw=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n-.5,v=y/n-.5,xx=u*c-v*s,yy=u*s+v*c,d=sdf('box',(xx+1.2*yy*yy)*1.32,yy*1.32,.5);raw.push(Math.exp(-Math.abs(d)*60));}
 const expected=normalize(new Float32Array(raw)),actual=field(node,context(n));for(let i=0;i<raw.length;i++)assert.ok(Math.abs(expected[i]-actual[i])<1e-6);
});
