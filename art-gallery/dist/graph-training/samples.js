const el=s=>document.querySelector(s);
const dialog=document.createElement('dialog');
dialog.innerHTML='<nav><button>Close</button><a target="_blank">Program JSON</a><a target="_blank">Compact code</a></nav><section><img alt="Output"><iframe title="Graph editor"></iframe></section>';
document.body.append(dialog);
let current;
const frame=dialog.querySelector('iframe');
function show(r){
 current=r;
 dialog.querySelector('img').src=r.id+'.webp';
 dialog.querySelectorAll('a').forEach((a,i)=>a.href=r.id+(i?'.txt':'.json'));
 frame.src='/graph-editor/?gallery&draw='+r.id;
 dialog.showModal();
}
dialog.querySelector('button').onclick=()=>dialog.close();
dialog.onclose=()=>{current=null;frame.src='about:blank'};
window.addEventListener('message',async e=>{
 if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.channel!=='prodegal-editor'||!current)return;
 if(e.data.type==='exit')dialog.close();
 if(e.data.type==='ready'){
  const r=current,program=await fetch(r.id+'.json').then(x=>x.json());
  if(current===r)frame.contentWindow.postMessage({channel:'prodegal-gallery',type:'load',program},location.origin);
 }
 if(e.data.type==='save'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(e.data.program)],{type:'application/json'}));
  a.download=current.id+'-edited.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);dialog.close();
 }
});
async function load(){
 const f=await fetch('review.json',{cache:'no-store'});
 if(!f.ok){setTimeout(load,30000);return}
 const rows=await f.json(),groups=[1,.85].map(t=>rows.filter(r=>r.temp===t));
 const stages=['context','syntax','root','ports','reachability','engine','render','rendered'];
 const header=['Temperature','Draws','Decoded','Passed checks','Rendered','Unique pixels','Low contrast'];
 const table=groups.map(g=>{
  const ok=g.filter(r=>r.stage==='rendered');
  const n=k=>g.filter(r=>stages.indexOf(r.stage)>=k).length;
  return '<tr>'+[g[0].temp,g.length,n(2),n(6),ok.length+' ('+(100*ok.length/g.length).toFixed(1)+'%)',new Set(ok.map(r=>r.hash)).size,ok.filter(r=>r.contrast<2.55).length].map(v=>'<td>'+v+'</td>').join('')+'</tr>';
 }).join('');
 const labels=['Context limit','Token syntax or back-reference','Missing root','Argument or resource check','Unused node','Gallery validation','Render error or timeout'];
 const mode=document.body.dataset.mode||'Unfiltered sampling from this epoch’s checkpoint.';
 el('#generation').innerHTML='<p>'+mode+' No retries or repairs. Every successful render appears below in draw order. Select an image to explore its graph.</p><div class="scroll"><table><tr>'+header.map(v=>'<th>'+v+'</th>').join('')+'</tr>'+table+'</table></div>'+
 '<details><summary>Failures and measurement details</summary><table><tr><th>First exclusion</th><th>T = 1</th><th>T = 0.85</th></tr>'+labels.map((v,i)=>'<tr><td>'+v+'</td>'+groups.map(g=>'<td>'+g.filter(r=>r.stage===stages[i]).length+'</td>').join('')+'</tr>').join('')+'</table><p>Checks cover the root, training-derived argument profiles, expansion limits, reachability and engine validation. Shared inputs are allowed. All 3,951 training controls passed validation. Seed slots get deterministic values. Unique counts compare exact RGB buffers at 192 × 192. Low contrast means a luminance standard deviation below 1% of full scale. Neither measures artistic quality.</p><a href="review.json">All draws</a> · <a href="'+(document.body.dataset.mode?"../e10/":"")+'tokens.json">Validation by token class</a></details><p><select aria-label="Filter draws"><option>All renders</option><option>Temperature 1</option><option>Temperature 0.85</option><option>Low contrast</option></select></p>';
 const select=el('#generation select');
 select.onchange=()=>{
  const i=select.selectedIndex;
  el('#gallery').replaceChildren(...rows.filter(r=>r.stage==='rendered'&&(!i||(i===3?r.contrast<2.55:r.temp===groups[i-1][0].temp))).map(r=>{
   const b=document.createElement('button');b.onclick=()=>show(r);
   b.innerHTML='<img loading="lazy" alt="Draw '+r.id+'" src="'+r.id+'.webp">T '+r.temp+' · #'+(r.index+1)+' · '+r.nodes+' nodes';
   return b;
  }));
 };
 select.onchange();el('#samples').hidden=false;
}
load();
