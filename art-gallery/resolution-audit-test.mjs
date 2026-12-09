import test from 'node:test';import assert from 'node:assert/strict';
import {field,context} from './dist/fields.js?v=polymorphic-transform-1';
import {rasterizeGeometry} from './dist/structures.js?v=polymorphic-transform-1';
import {gradient,grainValues,normalizeGrid} from './dist/resolution.js?v=polymorphic-transform-1';
import {rng,SOURCES,TREATMENTS,EFFECTS} from './dist/genetics.js?v=polymorphic-transform-1';
import {SHAPES,SYMMETRIES} from './dist/spatial.js?v=polymorphic-transform-1';
import {WARP_TYPES} from './dist/coordinate-warps.js?v=polymorphic-transform-1';
import {renderPixels,postprocess} from './dist/engine.js?v=polymorphic-transform-1';
import {evaluateGraph,channel} from './dist/hybrid-renderer.js?v=polymorphic-transform-1';
import {makeHybrid,METHODS} from './dist/hybrid-genome.js?v=polymorphic-transform-1';
const leaf=op=>({op,seed:31,scale:.25,detail:.5,bias:.4});
const source=(field=leaf('waves'))=>({version:2,seed:field.op==='waves'?43:44,layers:[{field,mask:null,flow:leaf('fluid'),treatment:'applyPalette',blend:'normal',opacity:1,palette:2,frequency:.3,light:.2}],effects:[]});
function down(a,n,to){const out=new Float32Array(to*to);for(let y=0;y<to;y++)for(let x=0;x<to;x++)out[y*to+x]=a[Math.floor(y*n/to)*n+Math.floor(x*n/to)];return out;}
function rms(a,b){let s=0;for(let i=0;i<a.length;i++)s+=(a[i]-b[i])**2;return Math.sqrt(s/a.length);}
test('every scalar source is finite at preview/native field sizes',()=>{for(const op of SOURCES){const a=field(leaf(op),context(192)),ctx=context(384);ctx.nativeResolution=true;const b=field(leaf(op),ctx);assert.equal(b.length,384**2,op);assert.ok(b.every(v=>Number.isFinite(v)&&v>=0&&v<=1),op);assert.ok(a.every(Number.isFinite),op);}});
test('all shapes, profiles and coordinate warps keep normalized parameters',()=>{
 for(const shape of SHAPES)for(const profile of ['fill','outline','bands']){const node={...leaf('shapes'),shape,profile},a=field(node,context(192)),ctx=context(384);ctx.nativeResolution=true;assert.ok(rms(a,down(field(node,ctx),384,192))<1e-5,`${shape}/${profile}`);}
 for(const type of WARP_TYPES){const node={...leaf('shapes'),shape:'circle',profile:'fill',warps:[{type,amount:.3,frequency:.2,driver:leaf('waves'),flow:leaf('fluid')}]},ctx=context(384);ctx.nativeResolution=true;assert.ok(rms(field(node,context(192)),down(field(node,ctx),384,192))<.025,type);}
});
test('all retained geometry kinds preserve physical stroke width',()=>{for(const kind of ['growth','branches','fracture','tiles','composite']){const model={kind,segments:[{a:[.125,.5],b:[.875,.5],age:.7,region:1,width:.001}]};let reference;for(const n of [192,420,900,1600]){const a=rasterizeGeometry(model,n);let integral=0;for(let y=0;y<n;y++)integral+=a[y*n+n/2]/n;if(n===192)reference=integral;else assert.ok(Math.abs(integral-reference)<.001,`${kind} ${n}`);}}});
test('gradients, normalization and grain use fixed artwork coordinates',()=>{
 const values=n=>Float32Array.from({length:n*n},(_,i)=>.5+.4*Math.sin(i%n/n*8)+.1*Math.cos(Math.floor(i/n)/n*6));const g=gradient(values(420),420),large=gradient(values(840),840);assert.ok(rms(g.x,down(large.x,840,420))<1e-6);assert.ok(rms(g.y,down(large.y,840,420))<1e-6);assert.ok(rms(normalizeGrid(values(192),192),down(normalizeGrid(values(384),384),384,192))<1e-6);assert.deepEqual(grainValues(420,rng(18),.5),down(grainValues(840,rng(18),.5),840,420));
});
test('all source treatments, effects and symmetries support native rendering',()=>{
 for(const treatment of TREATMENTS){const g=source();g.layers[0].treatment=treatment;for(const nativeResolution of [false,true]){const p=renderPixels(g,192,()=>{},null,{nativeResolution});assert.equal(p.length,192**2*4);assert.ok(p.some(v=>v!==0),treatment);}}
 const rgb=Float32Array.from({length:192**2*3},(_,i)=>.5+.25*Math.sin(i*.01));for(const op of EFFECTS)assert.ok(postprocess(rgb,192,[{op,amount:.4,angle:.3}],43).every(Number.isFinite),op);
 for(const mode of [...SYMMETRIES,'tile','brick','glide']){const g=source();g.symmetry={mode,count:4,rows:3,angle:.2,variation:'alternate',material:'ink'};assert.equal(renderPixels(g,192,()=>{},null,{nativeResolution:true}).length,192**2*4,mode);}
});
test('hybrid geometry and simulation controls retain the preview program',()=>{for(const method of ['grow','fracture','deposit','recursive','coupled','guided']){const g=makeHybrid(source(),source({...leaf('shapes'),shape:'star',profile:'bands'}),method,rng(123)),root=g.graph.nodes[g.graph.root];root.stack=[];root.symmetry=null;root.structure='branches';root.guideChannel='height';const preview=evaluateGraph(g,420),native=evaluateGraph(g,192,()=>{},{nativeResolution:true});assert.ok(native.reference,method);assert.deepEqual(native.reference.color,preview.color,method+' reference');if(preview.structure)assert.deepEqual(native.structure,preview.structure,method+' geometry');for(const key of ['density','chemA','chemB'])assert.ok(native[key].every(Number.isFinite),method+' '+key);}});
test('every hybrid operator and reusable channel supports native bundles',()=>{for(const method of Object.keys(METHODS)){const g=makeHybrid(source(),source(leaf('gyroid')),method,rng(5));g.graph.nodes[g.graph.root].stack=[];const b=evaluateGraph(g,96,()=>{},{nativeResolution:true});for(const key of ['luminance','edge','distance','normalX','normalY','speed','vorticity','orientation','age','region','thickness','tangent'])assert.ok(channel(b,key).every(Number.isFinite),method+' '+key);}});

test('display-edge interpolation cannot expand into symmetry wedges',async()=>{
 const {reduce,error}=await import('./benchmarks/resolution-fixtures.js');
 const g=source();g.symmetry={mode:'dihedral',count:4,angle:.2,variation:'alternate',material:'invert'};
 const preview=renderPixels(g,420),native=renderPixels(g,900,()=>{},null,{nativeResolution:true});
 assert.ok(error(reduce(preview,420),reduce(native,900)).rms<.02);
});
