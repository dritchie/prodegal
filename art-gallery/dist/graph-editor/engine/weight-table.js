import {ABSTRACTIONS,TERMS} from './gallery-generator.js';
import {termDescriptions} from './generation-lab/term-descriptions.js';
import {setOverride} from './generation-lab/lab-state.js';
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const termRows=TERMS.map(term=>{
 const group=ABSTRACTIONS.find(a=>a.id===term.id.split(':')[0]);
 const option=group?.options.find(o=>group.id+':'+o.id===term.id);
 // Keep historical terms in the lab to inspect older traces. The current
 // gallery cannot draw a pruned option or change an unconditional constant.
 const active=!group||(!['guide','branchDisplacement'].includes(group.id)
  &&(group.parameter||!!option)&&(!!group.when||group.options.length>1));
 return {...term,active,description:termDescriptions[term.id]??term.description,
  name:term.name??option?.label??term.label,category:term.category??group?.label??'Interactions'};
});
// Fixed symmetric scale: zero is white, increasing magnitude approaches red/green.
function weightColor(value){const amount=Math.abs(value)/(1+Math.abs(value)),end=value>=0?[78,185,121]:[230,100,100];return `rgb(${end.map(c=>Math.round(255+(c-255)*amount)).join(',')})`;}

export function createWeightTable({settings=false,onEdit,onError,onStatus}){
 let gallery,overrides;
 let available;
 const weightView={query:'',limit:10,page:0,sort:'weight',direction:-1};
function renderWeights(){
 const rows=available.map(t=>({...t,weight:overrides[t.id]??gallery.weights[t.id]??0})).filter(t=>[t.name,t.category,t.description].some(v=>v.toLocaleLowerCase().includes(weightView.query)));
 rows.sort((a,b)=>weightView.direction*(weightView.sort==='weight'?a.weight-b.weight:a[weightView.sort].localeCompare(b[weightView.sort]))||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 weightView.page=Math.min(weightView.page,Math.max(0,Math.ceil(rows.length/weightView.limit)-1));
 const start=weightView.page*weightView.limit,visible=rows.slice(start,start+weightView.limit);
 $('#weights').innerHTML=visible.map(t=>`<tr title="${esc(t.description)}"><td>${esc(t.name)}${Object.hasOwn(overrides,t.id)?(settings?'<small>Edited · learned '+(gallery.weights[t.id]??0).toFixed(3)+'</small>':'<small>Temporary override</small>'):''}</td><td>${esc(t.category)}</td><td><input aria-label="${esc(t.label)} weight" title="${esc(t.description)} ${settings?"Learned":"Gallery"} weight: ${(gallery.weights[t.id]??0).toFixed(3)}" data-term="${t.id}" type="number" required min="-8" max="8" step="any" style="background:${weightColor(t.weight)}" value="${Object.hasOwn(overrides,t.id)?t.weight:t.weight.toFixed(3)}">${settings?'<button type="button" data-reset="'+t.id+'" aria-label="Restore learned weight for '+esc(t.name)+'" title="Restore learned weight" '+(Object.hasOwn(overrides,t.id)?'':'disabled')+'>↶</button>':''}</td></tr>`).join('')||'<tr><td colspan="3">No matching terms.</td></tr>';
 $('#weight-range').textContent=rows.length?`${start+1}–${Math.min(start+weightView.limit,rows.length)} of ${rows.length} terms`:'0 terms';
 $('#weight-prev').disabled=weightView.page===0;$('#weight-next').disabled=start+weightView.limit>=rows.length;
 $('#weight-table').querySelectorAll('[data-sort]').forEach(button=>{const active=button.dataset.sort===weightView.sort;button.parentElement.setAttribute('aria-sort',active?(weightView.direction===1?'ascending':'descending'):'none');button.innerHTML=({name:'Term name',category:'Category',weight:'Current weight'})[button.dataset.sort]+(active?` <span aria-hidden="true">${weightView.direction===1?'▲':'▼'}</span>`:'');});
 $('#weights').querySelectorAll('input').forEach(input=>{
  input.oninput=()=>{if(input.value.trim()===''||!input.validity.valid)return;try{const value=Number(input.value);overrides=setOverride(overrides,input.dataset.term,value);input.style.background=weightColor(value);onEdit(overrides);onStatus(overrides);
   if(settings)input.parentElement.querySelector('button').disabled=false;
  }catch(e){onError(e);}};
  // Re-sort only after the edit is committed so typing does not move its row.
  input.onchange=()=>{
   if(!input.validity.valid||input.value.trim()===''){
    if(settings)return;
    onError(new Error('Enter a weight between -8 and 8.'));
   }
   if(!settings||input.validity.valid)renderWeights();
  };
 });
 $('#weights').querySelectorAll('[data-reset]').forEach(button=>{
  button.onmousedown=e=>e.preventDefault();
  button.onclick=()=>{
  overrides={...overrides};
  delete overrides[button.dataset.reset];
  onEdit(overrides);
  renderWeights();
  };
 });
 onStatus(overrides);
}
$('#weight-search').oninput=e=>{weightView.query=e.target.value.trim().toLocaleLowerCase();weightView.page=0;renderWeights();};

$('#weight-limit').oninput=e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=available.length){weightView.limit=n;weightView.page=0;renderWeights();}};
$('#weight-limit').onchange=e=>{e.target.value=weightView.limit;};
$('#weight-table').querySelectorAll('[data-sort]').forEach(button=>button.onclick=()=>{const key=button.dataset.sort;weightView.direction=weightView.sort===key?-weightView.direction:key==='weight'?-1:1;weightView.sort=key;weightView.page=0;renderWeights();});
$('#weight-prev').onclick=()=>{weightView.page--;renderWeights();};$('#weight-next').onclick=()=>{weightView.page++;renderWeights();};
 return {show(model,values){
  gallery=model;
  available=[...(model.fragmentTerms??[]),...(settings?termRows.filter(t=>t.active):termRows)];
  $('#weight-limit').max=available.length;
  weightView.limit=Math.min(available.length,weightView.limit);
  $('#weight-limit').value=weightView.limit;
  overrides={...values};
  renderWeights();
 }};
}
