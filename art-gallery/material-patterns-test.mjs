import test from 'node:test';import assert from 'node:assert/strict';
import {examples} from '../graph-viewer/examples.js';
import {encodePrograms,decodePrograms} from './dist/program-format.js';
import {splitPattern,patternOps} from './dist/pattern-format.js';
import {field,context,patternBundle,getFlow} from './dist/fields.js';
import {renderPixels} from './dist/engine.js';
import {palettes} from './dist/genetics.js';
import {buildGraph} from '../graph-viewer/graph.js';
import {parameterRows} from '../graph-viewer/inspector.js';
import {loadSession} from './dist/storage.js';
import {validateProgram} from './dist/hybrid-genome.js';
const materials=examples.filter(e=>e.group==='Materials');
test('material migrations preserve pixels, channels, round trips and saved Favorites',async()=>{
 for(const e of materials){const before=JSON.stringify(e.program),encoded=encodePrograms(e.program);assert.equal(encodePrograms(encoded),encoded);assert.deepEqual(decodePrograms(encoded),decodePrograms(e.program));
  for(const n of [32,64]){const a={},b={};assert.deepEqual(renderPixels(encoded,n,()=>{},a,{needHeight:true}),renderPixels(e.program,n,()=>{},b,{needHeight:true}));assert.deepEqual(a.coverage,b.coverage);assert.deepEqual(a.height,b.height);}
  assert.equal(JSON.stringify(e.program),before);
 }
 const saved={favorites:materials.map(e=>e.program),titles:{old:'Keep this title'}},writes=[],backups=[];
 await loadSession({load:async()=>saved,save:async v=>writes.push(v),backup:async(v,key)=>backups.push({v,key})},null,v=>v);
 assert.equal(writes.length,1);assert.equal(backups[0].key,'before-unified-dispersion-v1');assert.deepEqual(backups[0].v,saved);assert.deepEqual(writes[0].titles,saved.titles);assert(writes[0].favorites.some(g=>g.layers[0].patternFormat));
});
test('patterns produce independent values and coverage that reconstruct legacy colors',()=>{
 const n=64;
 for(const e of materials){const g=decodePrograms(e.program),l=g.layers[0],pattern=splitPattern(l,g.seed);if(!pattern)continue;
  const b=patternBundle(pattern,context(n)),pixels=renderPixels(g,n),p=palettes[l.palette].map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));let error=0;
  for(let i=0;i<n*n;i++){const t=Math.max(0,Math.min(3.999,b.value[i]*4)),j=Math.floor(t),f=t-j;for(let c=0;c<3;c++){const col=p[j][c]*(1-f)+p[j+1][c]*f,bg=pattern.op==='contourBands'?p[0][c]:0,v=(bg*(1-b.coverage[i])+col*b.coverage[i])*255;error=Math.max(error,Math.abs(Math.round(v)-pixels[i*4+c]));}}
  assert(error<=1,`${e.name}: ${error}`);assert.deepEqual(field({op:'patternChannel',source:pattern,channel:'value'},context(n)),b.value);assert.deepEqual(field(pattern,context(n)),b.coverage);
 }
});
test('Trace Flow accepts independent velocity sources and has no hidden steering',()=>{
 const scalar={op:'constant',value:.5},trace={op:'traceFlow',field:scalar,seed:91,strokeCount:30,steps:12,strokeRadius:1,strokeOpacity:.3,speedScale:1};
 const flows=[{op:'directionField',field:scalar,amount:1,turns:0},{op:'directionField',field:scalar,amount:1,turns:.5},{op:'curl',field:{op:'fbm',seed:3,frequency:5,octaves:3},amount:1}];
 const outputs=flows.map(flow=>field({...trace,flow},context(64)));assert.notDeepEqual(outputs[0],outputs[1]);assert.notDeepEqual(outputs[1],outputs[2]);assert.deepEqual(field({...trace,flow:flows[0],fieldInfluence:100},context(64)),outputs[0]);
 const a=getFlow(flows[0],context(32)),sum=getFlow({op:'vectorAdd',a:flows[0],b:flows[0]},context(32));assert.equal(sum.u[0],2*a.u[0]);
 for(const e of examples.filter(e=>e.name.startsWith('Trace Flow ·'))){validateProgram(e.program);assert(field(e.program.layers[0].field,context(32)).some(v=>v>0));}
});
test('viewer separates patterns, palettes, coverage and steering with semantic inputs',()=>{
 for(const e of materials){const m=buildGraph(encodePrograms(e.program));assert(!m.nodes.some(n=>['contours','ink','filaments','stipple'].includes(n.op)));const patterns=m.nodes.filter(n=>patternOps.includes(n.op));
  for(const p of patterns){assert.deepEqual(new Set(p.outputs),new Set(['coverage','value']));assert(!parameterRows(p,m,palettes).some(r=>r.label==='Palette'));if(p.op!=='contourBands')assert(m.edges.some(edge=>edge.source===p.id&&m.nodes.find(n=>n.id===edge.target)?.op==='applyPalette'&&edge.output==='value'));assert(m.edges.some(edge=>edge.source===p.id&&m.nodes.find(n=>n.id===edge.target)?.op==='applyPalette'&&edge.port==='alpha'&&edge.output==='coverage'));}
  const trace=m.nodes.find(n=>n.op==='traceFlow');if(trace){assert.equal(parameterRows(trace,m,palettes)[0].label,'Tracing velocity');assert(!('fieldInfluence' in trace.params));assert(m.nodes.some(n=>n.op==='add'));assert(m.nodes.some(n=>n.op==='directionField'));}
  for(const p of m.nodes.filter(n=>n.op==='applyPalette')){const incoming=m.edges.filter(edge=>edge.target===p.id);assert.equal(incoming.filter(e=>e.port==='field').length,1);assert(incoming.every(e=>['field','alpha'].includes(e.port)));assert(p.outputs.includes('coverage'));assert.equal(parameterRows(p,m,palettes).filter(row=>row.label==='Field to colorize').length,1);}
 }
});
test('v1 coverage-bearing palettes migrate to explicit optional Alpha',()=>{
 for(const e of materials){const runtime=decodePrograms(e.program),pattern=splitPattern(runtime.layers[0],runtime.seed);if(!pattern)continue;
  const encoded=encodePrograms(e.program),old=structuredClone(encoded),layer=old.layers[0],first=layer.image.op==='composite',palette=first?layer.image.foreground:layer.image;
  delete palette.alpha;palette.field={op:'patternChannel',source:pattern,channel:'value'};palette.coverage={op:'patternChannel',source:pattern,channel:'coverage'};palette.height=pattern.field;
  if(first)layer.image.mask={op:'constant',value:1};else layer.composite={op:'composite',background:{op:'constant',value:0},mask:{op:'constant',value:1},opacity:1,blend:'normal'};layer.patternFormat.version=1;
  const next=encodePrograms(old);assert.equal(next.layers[0].patternFormat.version,3);assert.deepEqual(decodePrograms(old),decodePrograms(next));assert.deepEqual(renderPixels(old,40),renderPixels(next,40));
  const visit=v=>{if(!v||typeof v!=='object')return;if(v.op==='applyPalette'){assert(!('coverage' in v));assert(!('height' in v));assert(!('mask' in v));}for(const value of Object.values(v))visit(value);};visit(next);
  assert.equal(encodePrograms(next),next);
 }
});
test('Contours uses Alpha on Apply Palette and retains its nonblack background',()=>{
 const g=encodePrograms(materials.find(e=>e.name==='Contours').program),image=g.layers[0].image;
 assert.equal(image.op,'composite');assert.equal(image.foreground.field.op,'linearRemap');assert.deepEqual(image.foreground.field.a,image.foreground.alpha.source.field);assert.equal(image.foreground.alpha.source.op,'contourBands');assert.equal(image.foreground.alpha.channel,'coverage');assert.deepEqual(image.mask,{op:'constant',value:1});
 const model=buildGraph(g),contours=model.nodes.find(n=>n.op==='contourBands'),remap=model.nodes.find(n=>n.op==='linearRemap');assert(contours&&remap);
 assert(!model.edges.some(e=>e.source===contours.id&&e.port==='field'&&model.nodes.find(n=>n.id===e.target)?.op==='applyPalette'));
});
test('multi-layer random streams and explicit per-pattern seed edits remain deterministic',()=>{
 const g=structuredClone(materials.find(e=>e.name==='Stipple').program),filaments=structuredClone(materials.find(e=>e.name==='Filaments').program.layers[0]),contours=structuredClone(materials.find(e=>e.name==='Contours').program.layers[0]);
 g.layers.push({...filaments,opacity:.6},{...contours,opacity:.7});const encoded=encodePrograms(g);
 assert.deepEqual(renderPixels(encoded,48),renderPixels(g,48));assert.deepEqual(decodePrograms(encoded),decodePrograms(g));
 const trace=encoded.layers[1].image.field.source;assert.equal(trace.randomBefore.length,1);trace.seed+=17;
 const changed=renderPixels(encoded,48);assert.notDeepEqual(changed,renderPixels(g,48));assert.deepEqual(changed,renderPixels(encoded,48));
});
test('optional Alpha produces premultiplied color and composites exactly once',()=>{
 const red={field:{op:'constant',value:.5},treatment:'applyPalette',colors:Array(5).fill('#ff0000'),palette:0,opacity:1,blend:'normal'},base={version:2,seed:1,layers:[red],effects:[]};
 const white={...red,colors:Array(5).fill('#ffffff')};
 for(const alpha of [0,.25,.5,1,{op:'constant',value:.25}]){
  const a=typeof alpha==='number'?alpha:alpha.value,g={...base,layers:[{...red,alpha}]},channels={},pixels=renderPixels(g,24,()=>{},channels);
  assert.equal(pixels[0],Math.round(255*a));assert.equal(pixels[1],0);assert.equal(channels.coverage[0],a);
  const over=renderPixels({...g,layers:[white,...g.layers]},24);assert.equal(over[0],255);assert.equal(over[1],Math.round(255*(1-a)));assert.equal(over[2],Math.round(255*(1-a)));
  assert.deepEqual(renderPixels(encodePrograms(g),24),pixels);validateProgram(g);
  const model=buildGraph(g),palette=model.nodes.find(n=>n.op==='applyPalette'),rows=parameterRows(palette,model,palettes);assert.equal(rows.filter(r=>r.label==='Alpha').length,1);assert(!model.nodes.some(n=>n.op==='composite'));
 }
 assert.deepEqual(renderPixels(base,24),renderPixels({...base,layers:[{...red,alpha:1}]},24));
 assert.throws(()=>validateProgram({...base,layers:[{...red,alpha:-1}]}),/alpha/);
});
test('explicit-mask saves migrate to Alpha without double masking or extra black composites',()=>{
 for(const e of materials){const modern=encodePrograms(e.program),old=structuredClone(modern),layer=old.layers[0];if(!layer.patternFormat)continue;
  const first=layer.image.op==='composite',palette=first?layer.image.foreground:layer.image,alpha=palette.alpha;delete palette.alpha;layer.patternFormat.version=2;
  if(first)layer.image.mask=alpha;else layer.composite={op:'composite',background:{op:'constant',value:0},mask:alpha,opacity:1,blend:'normal'};
  const next=encodePrograms(old);assert.deepEqual(next,modern);assert.deepEqual(renderPixels(old,48),renderPixels(next,48));
  const graph=buildGraph(next);assert.equal(graph.nodes.filter(n=>n.op==='composite').length,first?1:0);
 }
});

test('learned contours retain independent background light and color routing through editing',()=>{
 const original=materials.find(e=>e.name==='Contours').program;
 for(const separateField of [false,true]){
  const g=structuredClone(encodePrograms(original)),image=g.layers[0].image;
  image.foreground.light=252/255;
  image.background.light=253/255;
  if(separateField)image.foreground.field.a={op:'constant',value:.65};
  const model=buildGraph(g),saved=encodePrograms(model.program);
  assert.deepEqual(saved.layers[0].image,image);
  assert.deepEqual(renderPixels(model.program,64),renderPixels(g,64));
  assert.ok(model.nodes.some(n=>n.op==='contourBands'));
  image.background.field.value=.5;
  assert.throws(()=>buildGraph(g),/Invalid contour background/);
 }
});
