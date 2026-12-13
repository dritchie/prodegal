import assert from 'node:assert/strict';
import {applyMotif} from '../../dist/generator-search/source/motifs.mjs';
const genome=field=>({seed:31,layers:[{field}]});
const waves={op:'waves'};
const g=genome(waves);
const c={field:'waves',appearance:'texture'};
assert(applyMotif(g,c,'refract','facets'));
const lens=g.layers[0].field;
assert.equal(lens.op,'advect');
assert.equal(lens.a,waves);
assert.equal(lens.flow.field.op,'cells');
assert.equal(JSON.stringify(g).match(/"waves"/g).length,1);
assert(applyMotif(g,c,'lensDepth',3));
assert.equal(lens.steps,3);
assert(!applyMotif(genome(waves),c,'lensScale',6));
const shared={op:'cells',siteCount:100};
const cells=genome({op:'multiply',a:shared,b:shared});
assert(applyMotif(cells,{field:'cells'},'cellNetwork','broad'));
assert.equal(shared.siteCount,42);
assert.equal(shared.distanceMode,'boundaries');
const tiles={op:'tiles'};
const t=genome({op:'normalize',a:tiles});
assert(applyMotif(t,{field:'tiles'},'tileTubes','tubes'));
assert.equal(t.layers[0].field.a.a.a,tiles);
assert.equal(t.layers[0].treatment,'relief');
assert(applyMotif(t,{field:'tiles'},'tubeWidth',.014));
assert.equal(tiles.strokeWidth,.014);
const stroke={op:'traceFlow',flow:{op:'curl',amount:.8}};
assert(applyMotif(genome(stroke),{...c,marks:'flow'},'stream','shelter'));
assert.equal(stroke.flow.op,'curl');
for(const [source,key,variants] of [
 ['gabor','filaments',['silk','tuft','woven','comb','brush','sweep']],
 ['julia','orbit',['inside','outside']],
 ['physarum','trail',['long','short']],
 ['reaction','chemistry',['worms','dense']]
]){
 for(const v of variants){
  const field={op:source,seed:855};
  const graph=genome(field);
  graph.pipeline=[{op:'relief',field:{...field}}];
  assert(applyMotif(graph,{field:source},key,v));
  assert.deepEqual(graph.pipeline[0].field,field);
  assert.equal(field.op,source);
  assert(Object.keys(field).length>2);
  assert(Object.values(field).slice(1).every(Number.isFinite));
  assert(!applyMotif(graph,{field:'waves'},key,v));
 }
}

for(const [source,variant] of [['growth','loops'],['fluid','plumes'],['deposition','tide']]){
 const surface=genome({op:source,seed:7});
 surface.effects=[{op:'relief',field:{...surface.layers[0].field}}];
 assert(applyMotif(surface,{field:source},'structure',variant));
 assert.deepEqual(surface.effects[0].field,surface.layers[0].field);
 assert.equal(surface.layers[0].field.op,source);
}
const relief=genome({op:'gyroid'});
relief.layers[0].treatment='relief';
assert(applyMotif(relief,{field:'gyroid'},'perspective','bend'));
assert.equal(relief.layers[0].field.a.op,'gyroid');
assert(applyMotif(relief,{field:'gyroid'},'lightShape','smoothEdge'));
assert.equal(relief.layers[0].shininess,44);
assert(!applyMotif(relief,{field:'gyroid'},'lightShape','satin'));
const mixed={op:'mix',a:waves,b:{op:'terrain'}};
const broad=genome(mixed);
broad.layers[0].treatment='relief';
assert(!applyMotif(broad,{...c,field:'gyroid'},'variedLens','broad'));
assert(applyMotif(broad,c,'variedLens','broad'));
const transported=broad.layers[0].field;
assert.equal(transported.op,'advect');
assert.equal(transported.a,mixed);
assert.equal(transported.flow.op,'gradient');
assert(transported.flow.field.siteCount>=5 && transported.flow.field.siteCount<=15);
assert(!applyMotif(broad,c,'variedLens','broad'));
for(const mode of ['satin','pleat','step','pool','channel']){
 const paint=genome(mixed);
 paint.layers[0].treatment='applyPalette';
 assert(!applyMotif(paint,{...c,marks:'flow'},'carve',mode));
 assert(applyMotif(paint,c,'carve',mode));
 assert.equal(paint.layers[0].treatment,'relief');
 assert(!applyMotif(paint,c,'carve',mode));
}
const hatch=genome(mixed);
hatch.layers[0].mask={op:'patternChannel',source:{op:'hatching',hatchSlope:-2}};
assert(applyMotif(hatch,{marks:'hatch'},'cutInk','level'));
assert.equal(hatch.layers[0].mask.source.hatchSlope,-.42);
assert.equal(hatch.layers[0].field,mixed);

// A source-family route must leave unrelated fields alone. Carved height
// should collapse back to its original source, without a duplicate branch.
const original={op:'waves'};
const carved={op:'normalize',a:{op:'distanceTransform',a:{op:'isocontour',a:original}}};
const work=genome(carved);
work.layers[0].treatment='relief';
work.layers[0].colors=['#101010','#404040','#707070','#aaaaaa','#eeeeee'];
assert(!applyMotif(work,c,'inkSurface',{deposition:'wash'}));
assert(applyMotif(work,c,'inkSurface',{waves:'wash'}));
assert.equal(work.layers[0].field,original);
assert.equal(work.layers[0].treatment,'applyPalette');
assert(!applyMotif(work,c,'inkSurface',{waves:'wash'}));

for(const [key,variant] of Object.entries({compositionStudy:'figure',currentPrint:'veil',drift:'stone',partition:'shard'})){
 const field=key==='partition'?'cells':'waves';
 const input=genome(key==='drift'?{op:'terrace',a:waves}: {op:field});
 Object.assign(input.layers[0],{colors:work.layers[0].colors,treatment:key==='drift'?'applyPalette':'relief'});
 const direct=structuredClone(input);
 assert(!applyMotif(input,{...c,field},key,{terrain:variant}));
 assert.deepEqual(input,direct);
 assert(applyMotif(input,{...c,field},key,{[field]:variant}));
 assert(applyMotif(direct,{...c,field},key,variant));
 assert.deepEqual(input,direct);
}

for(const [key,field,variants] of [
 ['brushPlane','cells',['bristle','chalk','sweep','block','pool']],
 ['printGround','waves',['linocut','reserve','brush','wash','mist']],
 ['airAndInk','cells',['distance','bloom','drybrush','grain','flow']],
 ['loadedBrush','ridged',['rake','drag','ribbon','dab','opaque']]
]){
 for(const variant of variants){
  const input=genome({op:field,seed:31});
  Object.assign(input.layers[0],{colors:work.layers[0].colors,treatment:'relief'});
  const direct=structuredClone(input);
  assert(!applyMotif(input,{...c,field},key,{}));
  assert.deepEqual(input,direct);
  assert(applyMotif(input,{...c,field},key,{[field]:variant}));
  assert(applyMotif(direct,{...c,field},key,variant));
  assert.deepEqual(input,direct);
 }
}

for(const variant of ['crop','open','draft','scumble','paper']){
 const terrain=genome({op:'ridged',seed:31});
 const choice={...c,field:'terrain'};
 Object.assign(terrain.layers[0],{colors:work.layers[0].colors,treatment:'relief'});
 assert(!applyMotif(terrain,choice,'vaporStudy',variant));
 assert(applyMotif(terrain,choice,'airAndInk','distance'));
 const direct=structuredClone(terrain);
 assert(!applyMotif(terrain,choice,'vaporStudy',{}));
 assert.deepEqual(terrain,direct);
 assert(applyMotif(terrain,choice,'vaporStudy',{terrain:variant}));
 assert(applyMotif(direct,choice,'vaporStudy',variant));
 assert.deepEqual(terrain,direct);
}

for(const key of ['wetEdge','linePlate']){
 const wet=key==='wetEdge';
 const variants=wet?['bleed','gilt','print','resist','rim']:['cut','veil','ribbon','paths','screen'];
 for(const variant of variants){
  const art=genome({op:'waves',seed:31});
  Object.assign(art.layers[0],{colors:work.layers[0].colors,treatment:wet?'relief':'applyPalette'});
  if(!wet){
   art.layers[0].mask={op:'patternChannel',source:{op:'hatching',field:waves,lineFrequency:8}};
   art.layers.unshift({field:{op:'constant',value:0},colors:['#101010']});
  }
  const original=structuredClone(art);
  assert(!applyMotif(art,c,key,{cells:variant}));
  assert.deepEqual(art,original);
  assert(applyMotif(art,c,key,{waves:variant}));
  assert(applyMotif(original,c,key,variant));
  assert.deepEqual(art,original);
  assert(!JSON.stringify(art).includes('traceFlow'));
 }
}

const inkTest=genome(waves);
inkTest.layers.unshift({field:{op:'constant',value:0},colors:['#404040']});
Object.assign(inkTest.layers[1],{colors:work.layers[0].colors,mask:{op:'patternChannel',source:{op:'hatching',field:{op:'fbm',seed:5}}}});
const beforeInk=structuredClone(inkTest);
assert(!applyMotif(inkTest,c,'linePlate','screen'));
assert.deepEqual(inkTest,beforeInk);
for(const variant of ['pool','rough','split','dry','marble']){
 const art=genome({op:'terrace',a:waves,levels:5});
 art.layers[0].treatment='applyPalette';
 const direct=structuredClone(art);
 assert(!applyMotif(art,c,'paperTooth',{radial:variant}));
 assert.deepEqual(art,direct);
 assert(applyMotif(art,c,'paperTooth',{waves:variant}));
 assert(applyMotif(direct,c,'paperTooth',variant));
 assert.deepEqual(art,direct);
}

const temporary=structuredClone(beforeInk);
temporary.version=2;
Object.assign(temporary.layers[0],{colors:['#000000'],opacity:1,treatment:'applyPalette'});
temporary.layers[1].blend='normal';
const unedited=structuredClone(temporary);
assert(!applyMotif(temporary,c,'linePlate','cut'));
assert.deepEqual(temporary,unedited);

// New compositions do not inherit the parent's geometry.
for(const [key,variants] of Object.entries({
 scaffold:['arbor','circuit','fan','islands','lace'],
 cartography:['veins','river','braid','reef','fault'],
 escapeDrawing:['archipelago','tide','resin','fresco','filigree'],
 networkPrint:['atlas','rubbing','float','pigment','mosaic'],
 blockwork:['lanes','tributary','interlock','orchard','cloisonne']
})){
 for(const variant of variants){
  const art=genome({op:'waves',seed:31});
  Object.assign(art.layers[0],{colors:work.layers[0].colors,treatment:'relief'});
  const other=structuredClone(art);
  const ctx=key==='blockwork'?{...c,marks:'contours'}:c;
  assert(!applyMotif(art,ctx,key,{cells:variant}));
  assert.deepEqual(art,other);
  other.layers[0].field={op:'ridged',seed:901};
  assert(applyMotif(art,ctx,key,{waves:variant}));
  assert(applyMotif(other,ctx,key,variant));
  assert.deepEqual(art,other);
  assert(!JSON.stringify(art).includes('traceFlow'));
 }
}
for(const variant of ['shore','plume','reserve','faults','silk']){
 const art=genome(waves);
 Object.assign(art.layers[0],{colors:work.layers[0].colors,treatment:'applyPalette'});
 const ctx={field:'terrain',marks:'contours'};
 const other=structuredClone(art);
 assert(!applyMotif(art,ctx,'luminousInk',{cells:variant}));
 assert.deepEqual(art,other);
 assert(applyMotif(art,ctx,'luminousInk',variant));
 assert(applyMotif(other,ctx,'luminousInk',{terrain:variant}));
 assert.deepEqual(art,other);
}

// Reuse the substrate by reference. A second finish must not layer over it.
for(const style of ['engrave','brush','pigment']){
 for(const field of [{op:'cells'},{op:'flame'}]){
  const base={field,colors:['a','b','c','d','e'],treatment:'relief'};
  const sample={seed:0,layers:[base]};
  if(field.op==='flame'){
   base.treatment='applyPalette';
   sample.layers.push({opacity:.83,mask:{op:'threshold'}});
  }
  assert(applyMotif(sample,c,'fieldFinish',style));
  assert.equal(sample.layers[0].field,field);
  const {mask}=sample.layers[1];
  assert.equal(style==='pigment'?mask.a.driver:mask.source.flow.field,field);
  for(const other of ['engrave','brush','pigment'])assert(!applyMotif(sample,c,'fieldFinish',other));
 }
}

const treatments=['chalk','screen','cut','scumble','keyline','drypoint','mezzotint','select','wide','open','rings'];
for(const style of treatments){
 const field={op:'ridge',a:{op:'cells'}};
 const layer={field,colors:['a','b','c','d','e'],treatment:'relief'};
 const sample={seed:0,layers:[layer]};
 assert(applyMotif(sample,c,'fieldFinish',style));
 assert.equal(sample.layers[0].field.op==='terrace'?sample.layers[0].field.a:sample.layers[0].field,field);
 if(sample.layers[1])assert.equal(sample.layers[1].mask.source.field,field);
 for(const next of treatments)assert(!applyMotif(sample,c,'fieldFinish',next));
 const flame={seed:0,layers:[{...layer,treatment:'applyPalette',field:{op:'flame'}},{opacity:.83,mask:{op:'threshold'}}]};
 const original=structuredClone(flame);
 assert(!applyMotif(flame,c,'fieldFinish',style));
 assert.deepEqual(flame,original);
}
const banded={op:'deform',a:{op:'shapes',shape:'circle',profile:'bands'}};
const plateTest=()=>({seed:0,layers:[{field:banded,treatment:'relief',colors:['a','b','c','d','e']}]});
const intact=plateTest(),routed=plateTest();
assert(applyMotif(intact,c,'fieldFinish','reliefOnly'));
assert(applyMotif(routed,c,'fieldFinish','rings'));
assert.deepEqual(routed,intact);

import {shapeLayout,shapeStudy} from '../../dist/generator-search/source/shape-study.mjs';
import {assertDistinctBlends as verifyShapeBlends} from '../../dist/guided-blends.js';
for(const layout of ['fold','tiling','arches','orbit','portal','hinge','window']){
 for(const finish of ['cut','block','screen','scumble']){
  let count=0;
  for(let seed=1;seed<=64;seed++){
   const sample={seed,layers:[{treatment:'relief',field:{op:'cells'},colors:['a','b','c','d','e']}]};
   if(!shapeStudy(sample,{layout,finish}))continue;
   count++;
   const raw=sample.layers[0].field;
   assert.deepEqual(raw.op==='terrace'?raw.a:raw,shapeLayout(layout,seed));
   if(sample.layers[1])assert.deepEqual(sample.layers[1].mask.source.field,shapeLayout(layout,seed));
   verifyShapeBlends(sample);
   assert(!shapeStudy(sample,{layout,finish:'cut'}));
  }
  assert(count>0);
 }
}

for(const render of ['low','deep','stepped','screen','scumble']){
 for(let seed=1;seed<=70;seed++){
  const sample={seed,layers:[{treatment:'relief',field:{op:'cells'},colors:['a','b','c','d','e']}]};
  const print=structuredClone(sample);
  assert.equal(shapeStudy(sample,{layout:'collection',render}),shapeStudy(print,'collection'));
  if(print.layers[0].treatment==='relief')continue;
  const source=print.layers[0].field;
  const result=sample.layers[0].field;
  assert.deepEqual(result.op==='terrace'?result.a:result,source.a);
  assert.deepEqual(sample.layers[0].colors,print.layers[0].colors);
  if(render==='stepped')assert.deepEqual(result,source);
  verifyShapeBlends(sample);
 }
}

for(const pool of ['shared','simple','sparse','paper']){
 const variant={layout:'contrast',pool,paper:true,render:'folds'};
 const art={seed:0,layers:[{field:{op:'constant'},colors:Array(5).fill('#eeeeee')},
  {field:{op:'mix'},colors:Array(5).fill('#101018'),mask:{source:{op:'traceFlow'}}}]};
 const keep=structuredClone(art);
 keep.layers[0].field.op='flame';
 assert(!shapeStudy(keep,variant));
 let hits=0;
 for(let seed=0;seed<100;seed++){
  const test=structuredClone(art);
  test.seed=seed;
  if(!shapeStudy(test,variant))continue;
  hits++;
  assert.equal(test.layers[0].treatment,'applyPalette');
  assert(test.layers[0].colors.includes('#eeeeee'));
  assert(test.layers[0].colors.includes('#101018'));
  verifyShapeBlends(test);
 }
 assert(hits>0);
}

import {paperForms,paperLayout} from '../../dist/generator-search/source/shape-study.mjs';
for(const layout of ['arcade','links','delta','weave','strata','mosaic','carving']){
 const field=paperLayout(layout,23);
 for(const finish of ['cut','screen','print']){
  const sample={seed:23,layers:[{treatment:'relief',field:{op:'cells'},colors:['a','b','c','d','e']}]};
  assert(paperForms(sample,{layout,finish,reliefRate:1}));
  const bands=sample.layers[0].field;
  assert.deepEqual(finish==='print'?bands.a.a:bands.a,field);
  verifyShapeBlends(sample);
  assert(!paperForms(sample,{layout,pool:'both'}));
 }
}
for(const layout of ['arches','alternating','assortment']){
 const paper={seed:91,layers:[{field:{op:'constant'},colors:['#eeeeee']},
  {colors:Array(5).fill('#111111'),mask:{source:{op:'hatching'}}}]};
 const flame=structuredClone(paper);
 flame.layers[0].field.op='flame';
 const variant={layout,pool:'both',paperRate:1};
 assert(!paperForms(flame,variant));
 assert(paperForms(paper,variant));
 assert.equal(paper.layers.length,1);
 assert(paper.layers[0].colors.includes('#eeeeee'));
 verifyShapeBlends(paper);
}

for(const variant of ['bloom','soft','veil','density','halo','silk','feather','radiance']){
 const light={op:'flame',seed:31};
 const fire={field:light};
 const veil={field:waves,opacity:.83,mask:{op:'threshold',a:waves,sharpness:12}};
 const scene={layers:[fire,veil]};
 assert(applyMotif(scene,{},'flameEdge',variant));
 if(['density','halo'].includes(variant)){
  assert.equal(scene.layers[1],fire);
  assert.equal(fire.mask.a,light);
  assert.equal(veil.mask,undefined);
  assert.equal(veil.opacity,1);
 }else assert.equal(scene.layers[0],fire);
 if(['feather','radiance'].includes(variant)){
  assert.equal(fire.pipeline[0].mask.op,'invert');
  assert.equal(fire.pipeline[0].mask.a,light);
 }
 assert(!applyMotif(genome(waves),{},'flameEdge',variant));
}

for(const variant of ['shadow','peaks','transmit','softlight']){
 const fire={field:{op:'flame',seed:31}};
 const veil={field:waves,treatment:'applyPalette',colors:['#ffffff','#000000','#aaaaaa'],opacity:.83,mask:{op:'threshold',a:waves}};
 const scene={seed:31,layers:[fire,veil]};
 assert(applyMotif(scene,{},'localLight',variant));
 if(variant==='softlight')assert.equal(fire.blend,'softlight');
 else {
  const mask=variant==='transmit'?fire.mask:veil.mask;
  const light=variant==='transmit'?mask.b:variant==='peaks'?mask.a.b.a.a.a:mask.b.a;
  assert.equal(light.channel,'luminance');
  const [base]=light.artwork.layers;
  assert.equal(base.field,waves);
  assert.equal(base.colors,veil.colors);
  assert.equal(base.mask,undefined);
  assert.equal(base.opacity,1);
 }
 assert(!applyMotif(genome(waves),{},'localLight',variant));
}

// A pinhole should not erode a whole flame. Test actual signed distances.
import {distanceTransform as signedDistance} from '../../dist/generator-search/source/engine/contour-ops.js';
{
 const source={op:'flame',seed:31};
 const veil={field:waves,opacity:.83,mask:{op:'threshold',a:waves}};
 const scene={layers:[{field:source},veil]};
 assert(applyMotif(scene,{},'flameMargin',[.055,.028,.075,0]));
 const {a,b}=scene.layers[0].field;
 assert.equal(a,source);
 assert.equal(b.a.a.a,source);
 assert.equal(scene.layers[1],veil);
 for(const n of [128,256]){
  const box=Float32Array.from({length:n*n},(_,i)=>+(i%n>=n/4&&i%n<3*n/4&&i!==n*n/2+n/2));
  const depth=signedDistance(signedDistance(box,n,b.a.a.threshold),n,b.a.threshold);
  const weight=x=>1/(1+Math.exp((b.amount-depth[n*n/2+x])*b.sharpness));
  assert(weight(n/4)<.3);
  assert(weight(n/4)<weight(n/4+n/32));
  assert(weight(n/2-1)>.99);
 }
}

{
 const ground={op:'fbm',seed:4};
 const paint={op:'waves'};
 const mask={op:'patternChannel',channel:'coverage',source:{op:'traceFlow',field:paint}};
 const scene={seed:2,layers:[{field:ground},{field:paint,mask,treatment:'applyPalette'}]};
 const black=structuredClone(scene);
 black.layers[0].field={op:'constant',value:0};
 assert(!applyMotif(black,{},'featherStudy','selective'));
 assert(applyMotif(scene,{},'featherStudy','selective'));
 const coverage=scene.layers[1].mask;
 assert.equal(coverage.a,mask);
 assert.equal(coverage.b.a.a.a.a,ground);
 assert.equal(scene.layers[1].field,paint);
 verifyShapeBlends(scene);
 assert(!applyMotif(scene,{},'featherStudy','light'));
}
