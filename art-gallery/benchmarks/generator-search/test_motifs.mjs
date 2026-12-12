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
