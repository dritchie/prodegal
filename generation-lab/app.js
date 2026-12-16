import {buildGraph} from '../art-gallery/dist/graph-editor/graph.js';
import {paletteView} from './palette-view.js';
import {sessionModel} from '../art-gallery/dist/guided-preferences.js';
import {loadGuidedSettings} from '../art-gallery/dist/guided-settings.js';
import {graphImage} from '../art-gallery/dist/graph-integration.js';
import {ABSTRACTIONS,FINISHES,emptyModel,createPlanner,createRun,stepRun,finishRun,compileRun,nextDecision,graphNodes,graphDelta} from '../art-gallery/dist/gallery-generator.js';
import {createStorage} from '../art-gallery/dist/storage.js';
import {unpackState} from '../art-gallery/dist/exploration.js';
import {createWeightTable} from '../art-gallery/dist/weight-table.js';
import {effectiveModel} from './lab-state.js';
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let guidedSettings=loadGuidedSettings();
const storage=createStorage();let gallery=emptyModel(),overrides={},run=createRun(42,emptyModel(),guidedSettings),previous=null,artworks=[],job=0;
let worker=new Worker(new URL('../art-gallery/dist/render-worker.js',import.meta.url),{type:'module'});
const error=e=>{$('#error').textContent=e.message??String(e);$('#error').hidden=false;setTimeout(()=>$('#error').hidden=true,8000);};
worker.onmessage=({data})=>{if(data.job!==job)return;if(data.progress){$('#preview-status').textContent=data.progress;return;}if(data.error){$('#preview-status').textContent=`Preview failed: ${data.error}`;return;}const canvas=$('#preview');canvas.width=canvas.height=data.size;canvas.getContext('2d').putImageData(new ImageData(data.pixels,data.size,data.size),0,0);$('#preview-status').textContent='Actual renderer · 320 × 320 · prefix defaults shown until choices are made';};
worker.onerror=e=>{$('#preview-status').textContent=`Preview unavailable: ${e.message}`;};
function preview(){const message=worker.onmessage,failure=worker.onerror;worker.terminate();worker=new Worker(new URL('../art-gallery/dist/render-worker.js',import.meta.url),{type:'module'});worker.onmessage=message;worker.onerror=failure;worker.postMessage({job:++job,g:compileRun(run),size:320,renderer:'auto'});$('#preview-status').textContent='Rendering current graph…';}
// A saved graph replays without its board. If the source disappears,
 // return to the first decision before allowing a new construction.
function checkSource(){
 const {boardStart,partner,startProgram}=run.choices;
 if(startProgram||!boardStart||boardStart==='fresh')return;
 const has=key=>gallery.library?.some(f=>f.key===key);
 if(!has(boardStart.split('/')[1])||partner&&partner!=='fresh'&&!has(partner)){
  previous=null;
  run=createRun(run.seed,effectiveModel(gallery,overrides),guidedSettings);
  error(new Error('A selected Mixing Board part is no longer active. Choose a new starting point.'));
 }
}
function applyWeights(){run={...run,library:run.replaying?undefined:gallery.library,weights:{...effectiveModel(gallery,overrides).weights},modelGalleries:gallery.galleries,beta:guidedSettings.beta};}
const weightTable=createWeightTable({
 onEdit:next=>{overrides=next;applyWeights();renderRun(false);},
 onError:error,
 onStatus:renderModelStatus
});
function renderWeights(){
 weightTable.show(gallery,overrides);
 const entries=gallery.fragmentTerms??[];
 $('#learned-library').innerHTML=entries.length?`<details class="category abstraction"><summary>Mixing Board · ${entries.length}</summary><ul>${entries.map(t=>`<li><strong>${esc(t.label)}</strong><br>${esc(t.description)}</li>`).join('')}</ul></details>`:'';
}
function renderModelStatus(){const count=Object.keys(overrides).length;$('#override-count').textContent=count?`${count} temporary override${count===1?'':'s'}`:'Live';$('#mode').textContent=run.prior?'Authored prior':count?'Temporary lab weights':'Gallery weights';$('#model-stats').textContent=`${gallery.completedGalleries??0} completed collections · ${gallery.galleries??0} informative · ${gallery.pairs??0} pairwise comparisons. Preference strength β = ${run.prior?0:run.beta}. Shared state is read-only here.`;}
function renderRun(renderPreview=true){
 checkSource();
 const decision=createPlanner(effectiveModel(gallery,overrides),run.prior?0:run.beta,run.grammarVersion).distribution(run.choices),baseline=createPlanner(gallery,run.prior?0:run.beta,run.grammarVersion).distribution(run.choices);
 $('#run-status').textContent=decision?`Step ${run.steps.length+1} · ${decision.label}`:`Complete · ${run.steps.length} choices. Change weights and restart this seed to compare full constructions.`;
 $('#step').disabled=$('#finish').disabled=!decision;$('#back').disabled=!run.steps.length;
 $('#decision').innerHTML=decision?.continuous?'<p>This step samples a continuous palette from coherent hue, saturation, lightness, background and accent parameters. It has no finite list of palette choices. Use Sample next choice to draw colors and inspect their feature contributions and sampling diagnostics below.</p>':decision?`<table><thead><tr><th>Eligible choice</th><th>Cost</th><th>Prior</th><th>Gallery</th><th>Lab</th><th></th></tr></thead><tbody>${decision.options.map((o,i)=>`<tr><td>${esc(o.label)}<small>${esc(o.effect)}</small></td><td class="numeric">${o.cost??0}</td><td class="numeric">${(o.prior*100).toFixed(1)}%</td><td class="numeric">${(baseline.options[i].probability*100).toFixed(2)}%</td><td class="numeric">${(o.probability*100).toFixed(2)}%<div class="prob"><span style="width:${o.probability*100}%"></span></div></td><td><button data-force="${o.id}">Choose</button></td></tr>`).join('')}</tbody></table><p>Sample uses the displayed Lab probabilities. Choose forces a branch and labels it in the trace. Weight changes affect future steps; previous decisions retain their recorded probabilities.</p>`:'<p>This graph is ready to render or export. Back one step to inspect its final alternatives.</p>';
 $('#decision').querySelectorAll('[data-force]').forEach(b=>b.onclick=()=>advance(b.dataset.force));
 $('#palette-inspector').innerHTML=paletteView(run.steps.find(s=>s.continuous));
 const graph=compileRun(run),model=buildGraph(graph);
 const trace=graph.generationTrace;
 const finishes=[trace?.hybridize,trace?.material,trace?.wash,trace?.interaction].filter(Boolean);
 const history=[...run.steps,...finishes,...(trace?.fragmentSteps??[])];
 $('#history').innerHTML=history.length?history.map((s,i)=>s.continuous?`<details><summary>${i+1}. Continuous palette · ${s.diagnostics.method}</summary>${paletteView(s)}</details>`:`<details><summary>${i+1}. ${esc(s.label)}: ${esc(s.options.find(o=>o.id===s.selected)?.label??s.selected)} ${s.forced?'(forced)':''}</summary><p>Random draw: ${s.draw.toFixed(6)}</p><table><thead><tr><th>Choice</th><th>Prior</th><th>Recorded probability</th></tr></thead><tbody>${s.options.map(o=>`<tr><td>${esc(o.label)}${o.id===s.selected?' · selected':''}</td><td>${(o.prior*100).toFixed(1)}%</td><td>${(o.probability*100).toFixed(3)}%</td></tr>`).join('')}</tbody></table></details>`).join(''):'<p>No choices yet.</p>';
 if(finishes.length){
  $('#decision').innerHTML=finishes.map(a=>`<p>${esc(a.label)} · choose a different finish for this layout</p>`+a.options.map(o=>`<button data-finish="${a.id}" data-value="${o.id}" ${a.selected===o.id?'disabled':''}>${esc(o.label)} · ${(100*o.probability).toFixed(1)}%</button>`).join('')).join('');
  $('#decision').querySelectorAll('[data-finish]').forEach(b=>b.onclick=()=>{
   previous=run;
   run={...run,choices:{...run.choices,[b.dataset.finish]:b.dataset.value}};
   renderRun();
  });
 }
 if(trace?.fragmentSteps?.length&&!run.choices.reuse){
  const panel=document.createElement('div');
  panel.innerHTML='<h3>Mixing Board</h3>'+trace.fragmentSteps.map(s=>
   `<details><summary>${esc(s.label)} · ${esc(s.options.find(o=>o.id===s.selected)?.label)}</summary>
   <p>${esc(s.effect)}</p>`+s.options.map(o=>
   `<button data-part="${esc(s.id)}" data-value="${esc(o.id)}" ${s.selected===o.id?'disabled':''}>${esc(o.label)} · ${(100*o.probability).toFixed(1)}%</button>`).join('')+'</details>').join('');
  panel.querySelectorAll('button').forEach(b=>b.onclick=()=>{
   previous=run;
   run={...run,fragmentOverrides:{...run.fragmentOverrides,[b.dataset.part]:b.dataset.value}};
   renderRun();
  });
  $('#decision').append(panel);
 }
 const edits=Object.keys(trace?.edits??{}).map(key=>key.replace(/^motif-/,'').replace(/[A-Z]/g,x=>' '+x.toLowerCase()));
 $('#edits').textContent=edits.length?'Applied edits · '+edits.join(', '):'';
 $('#graph').innerHTML=`<p>${model.nodes.length} nodes · identical field expressions shown once. Shared-node edits in the graph editor update every use.</p>`+model.nodes.map(n=>{
  const params=Object.fromEntries(Object.entries(n.params).filter(([,v])=>v===null||typeof v!=='object'));
  return `<div class="graph-node"><strong>${esc(n.label)}</strong><small>${esc(n.id)}${n.sharedCopies>1?` · shared across ${n.sharedCopies} uses`:''}</small>${n.inputs.length?`<small>Inputs: ${n.inputs.map(([port,id])=>esc(port)+': '+esc(id)).join(', ')}</small>`:''}<small>${esc(JSON.stringify(params))}</small></div>`;
 }).join('');
 if(previous){const d=graphDelta(compileRun(previous),graph);$('#delta').innerHTML=['added','modified','removed'].flatMap(type=>d[type].map(n=>`<div class="change ${type}"><strong>${type}: ${esc(n.op??n.after.op)}</strong><code>${esc(n.path)}</code><code>${esc(JSON.stringify(type==='modified'?{before:n.before.params,after:n.after.params}:n.params))}</code></div>`)).join('')||'<p>No executable node changes for this choice.</p>';}
 else $('#delta').textContent='Take a step to inspect its graph changes.';
 $('#json').textContent=JSON.stringify(graph,null,2);renderModelStatus();if(renderPreview){preview();const request=job;graphImage(graph).then(url=>{if(request===job){$('#graph-image').src=url;$('#graph-image').hidden=false;}}).catch(()=>{$('#graph-image').hidden=true;});}
}
function advance(choice){previous=run;applyWeights();run=stepRun(run,choice);renderRun();}
function restart(){const seed=Number($('#seed').value);if(!Number.isInteger(seed)||seed<0||seed>4294967295){error(new Error('Seed must be an integer from 0 to 4294967295.'));return;}run=createRun(seed,effectiveModel(gallery,overrides),{prior:$('#prior').checked,beta:guidedSettings.beta});previous=null;renderRun();}
$('#step').onclick=()=>advance();$('#restart').onclick=restart;$('#new-seed').onclick=()=>{$('#seed').value=crypto.getRandomValues(new Uint32Array(1))[0];restart();};$('#prior').onchange=()=>{run={...run,prior:$('#prior').checked};renderRun(false);};
$('#finish').onclick=()=>{applyWeights();while(nextDecision(run.choices,run.grammarVersion)){previous=run;run=stepRun(run);}renderRun();};
$('#back').onclick=()=>{const steps=run.steps.slice(0,-1);run={...run,replaying:false,library:gallery.library,fragmentSteps:undefined,fragmentOverrides:undefined,choices:Object.fromEntries(steps.map(s=>[s.id,s.continuous?s.palette:s.selected])),steps};previous=null;renderRun();};
$('#restore').onclick=()=>{overrides={};applyWeights();renderWeights();renderRun(false);};
$('#export').onclick=()=>{const blob=new Blob([JSON.stringify({format:'prodegal-program',version:2,genome:compileRun(run)},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`prodegal-guided-${run.seed}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
let refreshSerial=0;
async function refresh(){guidedSettings=loadGuidedSettings();const serial=++refreshSerial;try{const saved=await storage.load();if(serial!==refreshSerial)return;const state=saved?unpackState(saved):null;gallery=effectiveModel(state?sessionModel(state):emptyModel(),guidedSettings.overrides);artworks=(state?.rounds??[]).flat().filter(g=>g.generationTrace?.version===1);$('#shared-status').textContent=state?'Connected to the gallery session on this origin. Updates arrive when the gallery saves.':'No gallery session on this origin yet. Open the gallery from the header and complete a collection.';$('#gallery-trace').innerHTML='<option value="">Choose a gallery artwork…</option>'+artworks.map((g,i)=>`<option value="${i}">Seed ${g.seed} · ${g.generationTrace.prior?'prior':'guided'}</option>`).join('');applyWeights();renderWeights();renderRun(false);}catch(e){$('#shared-status').textContent='Shared storage is unavailable. Diagnostic generation still works with zero weights.';error(e);}}
$('#refresh').onclick=refresh;
$('#gallery-trace').onchange=e=>{if(e.target.value==='')return;const t=artworks[Number(e.target.value)].generationTrace;run={...createRun(t.seed,effectiveModel(gallery,overrides),{prior:t.prior,beta:t.beta??1}),grammarVersion:t.grammarVersion??1,replaying:true,library:undefined,choices:{...t.choices},fragmentSteps:t.fragmentSteps,steps:structuredClone(t.steps)};$('#seed').value=t.seed;$('#prior').checked=t.prior;previous=null;renderRun();};
if(typeof BroadcastChannel==='function'){const channel=new BroadcastChannel('prodegal-learning');channel.onmessage=refresh;}
window.addEventListener('focus',refresh);
$('#abstractions').innerHTML=FINISHES.map(a=>`<details class="category abstraction"><summary>${esc(a.label)} · compatible layouts only</summary><p>${esc(a.intent)}</p><ul>${a.options.map(o=>`<li><strong>${esc(o.label)}</strong> · ${(100*o.prior).toFixed(0)}%<br>${esc(o.effect)}</li>`).join('')}</ul></details>`).join('')+ABSTRACTIONS.filter(a=>!['guide','branchDisplacement'].includes(a.id)).map(a=>`<details class="category abstraction"><summary>${esc(a.label)} <span class="category-count">${a.kind==='continuous'?'Continuous space':a.options.length+' choices'}</span></summary><p>${esc(a.intent)}${a.when?' Offered only in compatible constructions.':''}</p>${a.kind==='continuous'?'<p>Background, main colors and accent are generated continuously. Preferences describe color properties, not named palettes.</p><button data-abstraction="palette">Try</button>':''}<ul>${a.options.map(o=>`<li><strong>${esc(o.label)}</strong> · cost ${o.cost??0} · prior ${(o.prior*100).toFixed(0)}%<button data-abstraction="${a.id}" data-option="${o.id}">Try</button><br>${esc(o.effect)}</li>`).join('')}</ul></details>`).join('');
$('#abstractions').querySelectorAll('button').forEach(b=>b.onclick=()=>{run=createRun(Number($('#seed').value)||42,effectiveModel(gallery,overrides),guidedSettings);if(run.library?.length&&run.beta)run=stepRun(run,'fresh');const target=b.dataset.abstraction;while(nextDecision(run.choices,run.grammarVersion)?.id!==target){const a=nextDecision(run.choices,run.grammarVersion);if(!a)break;let selected=a.options[0]?.id;if(a.id==='appearance'&&target==='deformation')selected='graphic';if(a.id==='appearance'&&['marks','guide','density','velocity','markScale'].includes(target))selected='graphic';if(a.id==='marks'&&['guide','density','velocity','markScale'].includes(target))selected='flow';if(a.id==='detailWeave'&&target.startsWith('branch'))selected='etched';if(a.id==='imageBlend'&&target==='branchMix')selected='multiscale';if(a.id==='selective'&&['branchCoverage','branchLight'].includes(target))selected='light';run=stepRun(run,selected);}previous=run;run=stepRun(run,b.dataset.option);$('#prior').checked=false;renderRun();$('.run').scrollIntoView({behavior:'smooth'});});
renderWeights();renderRun();await refresh();
