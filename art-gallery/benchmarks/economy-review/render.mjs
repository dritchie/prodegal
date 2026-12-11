// Unfiltered paired seeds plus removal tests; image differences are evidence,
// not a perceptual-quality score. Never fit preferences or alter saved artworks.
import {mkdir,writeFile} from 'node:fs/promises';
import {compileRun,createRun,finishRun} from '../../dist/guided-generation.js';
import * as old from '../../dist/guided-generation-v5.js';
import {renderPixels} from '../../dist/engine.js';
import {renderHybrid} from '../../dist/hybrid-renderer.js';
import {imageDifference,structuralSimilarity} from '../../dist/discovery-pruning.js';
import {buildGraph} from '../../../graph-viewer/graph.js';
import {png} from '../guided-review/png.mjs';
const [out='/private/tmp/economy-review',start='14101',count='24',size='240']=process.argv.slice(2),n=+size;
await mkdir(out,{recursive:true});
const draw=g=>g.version===3?renderHybrid(g,n):renderPixels(g,n),rows=[],sheet=new Uint8Array(6*n*Math.ceil(+count/3)*n*4);
const remove={rewrite:'none',deformation:'none',composition:'allover',region:'none',accent:'none',tonality:'smooth',finish:'none',detailWeave:'none',imageBlend:'none',selective:'none'};
for(let i=0;i<+count;i++){
 const seed=+start+i,run=finishRun(createRun(seed)),g=compileRun(run),previous=old.compileRun(old.finishRun(old.createRun(seed))),before=draw(previous),after=draw(g);
 const row={seed,before:buildGraph(previous).nodes.length,after:buildGraph(g).nodes.length,choices:run.choices,ablations:[]};
 for(const [k,value]of Object.entries(remove))if(run.choices[k]&&run.choices[k]!==value){
  const choices={...run.choices,[k]:value},variant=compileRun({...run,choices}),pixels=draw(variant),nodes=buildGraph(variant).nodes.length;
  row.ablations.push({choice:k,removedNodes:row.after-nodes,rms:imageDifference(after,pixels),ssim:structuralSimilarity(after,pixels)});
  await writeFile(`${out}/${seed}-without-${k}.png`,png(n,n,pixels));
 }
 for(const [j,pixels]of [before,after].entries()){
  await writeFile(`${out}/${seed}-${j?'after':'before'}.png`,png(n,n,pixels));
  for(let y=0;y<n;y++)sheet.set(pixels.subarray(y*n*4,(y+1)*n*4),((Math.floor(i/3)*n+y)*6*n+(i%3*2+j)*n)*4);
 }
 rows.push(row);console.log(seed,row.before,row.after);
}
await writeFile(`${out}/sheet.png`,png(6*n,Math.ceil(+count/3)*n,sheet));
await writeFile(`${out}/report.json`,JSON.stringify(rows,null,2));
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;');
await writeFile(`${out}/index.html`,`<!doctype html><meta charset="utf-8"><title>Graph economy review</title><style>body{font:16px system-ui;background:#15191c;color:#eee;margin:32px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(500px,1fr));gap:24px}figure{margin:0}img{width:240px}section>div{display:flex;gap:12px}summary{cursor:pointer;margin:10px 0}table{text-align:left;border-spacing:12px}</style><h1>Smaller constructions</h1><p>${count} consecutive seeds, zero preference weights. Each pair: v5, v6. Counts are executable viewer nodes with shared expressions counted once in both versions. Ablations remove one choice from v6; similarity is not an aesthetic score.</p><main>${rows.map(r=>`<section><h2>Seed ${r.seed}</h2><div><figure><img src="${r.seed}-before.png"><figcaption>v5 · ${r.before} nodes</figcaption></figure><figure><img src="${r.seed}-after.png"><figcaption>v6 · ${r.after} nodes</figcaption></figure></div><details><summary>Removal tests</summary>${r.ablations.map(a=>`<figure><img src="${r.seed}-without-${a.choice}.png"><figcaption>Without ${esc(a.choice)} · ${a.removedNodes} fewer nodes · RMS ${a.rms.toFixed(3)} · SSIM ${a.ssim.toFixed(3)}</figcaption></figure>`).join('')||'No optional additions in this sample.'}</details></section>`).join('')}</main>`);
