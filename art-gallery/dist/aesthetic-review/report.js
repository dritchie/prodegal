/* Static report: scores are computed offline, never inferred in the browser. */
const $=id=>document.getElementById(id), data=window.AESTHETIC_REPORT;
const rows=data.rows, state={page:0,mode:'grid'};
const fmt=n=>Number(n).toFixed(3), gib=n=>(n/2**30).toFixed(2)+' GiB';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={artclip:'ArtCLIP',v25:'V2.5',nima:'NIMA',musiq:'MUSIQ-AVA',topiq:'TOPIQ-IAA'}, modelKeys=Object.keys(data.models);
const pair=()=>[$('model-a').value,$('model-b').value];
for(const id of ['model-a','model-b'])$(id).innerHTML=modelKeys.map(k=>`<option value="${k}">${names[k]}</option>`).join('');
$('model-b').value='v25';
$('sort').innerHTML=modelKeys.map(k=>`<option value="${k}">${names[k]} score</option><option value="${k}SizeDifference">${names[k]} · above average for size</option>`).join('')+'<option value="disagreement">Selected pair · rank disagreement</option><option value="artclip-favors">Left model favors more</option><option value="v25-favors">Right model favors more</option><option value="nodes">Graph node count</option><option value="seed">Seed</option>';
const sizeHTML=(r,k)=>`<div class="size-score"><strong>${r[k+'SizeDifference']>=0?'+':''}${fmt(r[k+'SizeDifference'])}</strong> ${names[k]} vs size average<small>Score ${fmt(r[k])} − mean ${fmt(r[k+'SizeMean'])}<br>${r.sizePeers} samples · ${r.sizeMin}–${r.sizeMax} nodes · bin ${r.sizeBin}</small></div>`;
const scoreHTML=r=>`<div class="scores">${modelKeys.map(k=>`<div class="score ${k}">${names[k]}<strong>${fmt(r[k])}</strong><div class="score-bar"><span style="width:${r[k+'Percentile']}%"></span></div><small>Rank ${r[k+'Rank']} / ${rows.length} · Percentile ${r[k+'Percentile'].toFixed(1)}</small></div>`).join('')}</div>`;
function card(r,rank){return `<article class="card"><button class="image-button" data-id="${r.id}" aria-label="Inspect ${r.id}"><img src="${r.image}" alt="Procedural artwork ${r.id}" loading="lazy" width="512" height="512"></button><div class="card-top"><span>${rank?`#${rank} · `:''}${r.id}</span><span>${r.nodes} nodes</span></div>${scoreHTML(r)}${state.mode==='grid'&&$('sort').value.endsWith('SizeDifference')?sizeHTML(r,$('sort').value.replace('SizeDifference','')):''}</article>`;}
function filtered(){const q=$('search').value.trim().toLowerCase(),v=$('version').value;return rows.filter(r=>(v==='all'||r.version===+v)&&(!q||(/^\d+$/.test(q)?String(r.seed).includes(q):(r.id+' '+JSON.stringify(r.choices)).toLowerCase().includes(q))));}
function key(r,k){const [a,b]=pair(),difference=r[a+'Percentile']-r[b+'Percentile'];if(k==='disagreement')return Math.abs(difference);if(k==='artclip-favors')return difference;if(k==='v25-favors')return -difference;return r[k];}
function sorted(list,k){const sign=$('order').value==='desc'?-1:1;return [...list].sort((a,b)=>sign*(key(a,k)-key(b,k))||a.id.localeCompare(b.id));}
function render(){
 const list=filtered(),pageSize=$('page-size').value==='all'?Math.max(1,list.length):+$('page-size').value,pages=Math.max(1,Math.ceil(list.length/pageSize));state.page=Math.max(0,Math.min(state.page,pages-1));const begin=state.page*pageSize;
 $('count').textContent=`${list.length} of ${rows.length} images · ${list.length?begin+1:0}–${Math.min(begin+pageSize,list.length)}${state.mode==='compare'?' in each ranking':''}`;
 $('sort-note').textContent=state.mode==='compare'?'Each column is sorted independently.':$('sort').value.endsWith('SizeDifference')?`${names[$('sort').value.replace('SizeDifference','')]} score minus the mean in its size bin (8 approximately equal-count bins).`:$('sort').value.includes('favors')||$('sort').value==='disagreement'?'Rank differences use global percentile points.':'Click an image to compare its paired seeds.';
 $('sort').disabled=state.mode==='compare';$('images').className=state.mode==='compare'?'paired-columns':'grid';
 $('images').innerHTML=!list.length?'<p class="empty">No images match these filters.</p>':state.mode==='compare'?pair().map(k=>`<section class="ranking-column"><h2 class="ranking-heading">${names[k]}</h2>${sorted(list,k).slice(begin,begin+pageSize).map((r,i)=>card(r,begin+i+1)).join('')}</section>`).join(''):sorted(list,$('sort').value).slice(begin,begin+pageSize).map(r=>card(r)).join('');
 $('page-label').textContent=`Page ${state.page+1} of ${pages}`;$('prev').disabled=state.page===0;$('next').disabled=state.page>=pages-1;
 $('gallery-view').setAttribute('aria-pressed',state.mode==='grid');$('compare-view').setAttribute('aria-pressed',state.mode==='compare');
}
function inspect(id){const r=rows.find(r=>r.id===id);if(!r)return;$('detail-title').textContent=r.id;prepareGraph(r);$('detail-image').src=r.image;$('detail-image').alt=`Procedural artwork ${r.id}`;$('detail-scores').innerHTML=scoreHTML(r)+modelKeys.map(k=>sizeHTML(r,k)).join('');$('detail-info').textContent=`Generator v${r.version} · seed ${r.seed} · ${r.nodes} shared graph nodes. Selected pair rank gap: ${Math.abs(r[pair()[0]+'Percentile']-r[pair()[1]+'Percentile']).toFixed(1)} percentile points.`;$('program-link').href=r.program;$('choices').textContent=JSON.stringify(r.choices,null,2);$('paired').innerHTML=rows.filter(x=>x.seed===r.seed).map(x=>`<button data-id="${x.id}" aria-label="Inspect ${x.id}"><img src="${x.image}" alt="${x.id}">v${x.version} · ${x.nodes} nodes</button>`).join('');if(!$('detail').open)$('detail').showModal();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(b)inspect(b.dataset.id);});
for(const id of ['sort','order','version','page-size','model-a','model-b'])$(id).addEventListener('change',()=>{state.page=0;render();});$('search').addEventListener('input',()=>{state.page=0;render();});
$('gallery-view').onclick=()=>{state.mode='grid';state.page=0;render();};$('compare-view').onclick=()=>{state.mode='compare';state.page=0;render();};
$('prev').onclick=()=>{state.page--;render();};$('next').onclick=()=>{state.page++;render();};$('hide-scores').onchange=()=>document.body.classList.toggle('hide-scores',$('hide-scores').checked);$('close').onclick=()=>$('detail').close();
$('detail').addEventListener('click',e=>{if(e.target===$('detail')){const b=$('detail').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('detail').close();}});
$('export').onclick=()=>{const cols=['id','version','seed','nodes',...modelKeys.flatMap(k=>[k,k+'Rank',k+'Percentile',k+'SizeMean',k+'SizeDifference']),'sizePeers','sizeMin','sizeMax','sizeBin'];const csv=[cols.join(','),...rows.map(r=>cols.map(k=>r[k]).join(','))].join('\n');const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.href=url;a.download='aesthetic-model-scores.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
const a=data.models.artclip.benchmark,b=data.models.v25.benchmark;
$('summary').innerHTML=[['240','Unfiltered images'],['3','Generator versions'],[String(modelKeys.length),'Aesthetic models'],['8','Shared size bins']].map(([value,label])=>`<div class="stat"><strong>${value}</strong><span>${label}</span></div>`).join('');
const metrics=[['Device / precision',m=>`${m.device.toUpperCase()} / ${m.dtype}`],['Model input',(_,k)=>data.models[k].provenance.inputResolution],['Cached model loading',m=>m.cachedLoadSeconds.toFixed(2)+' s'],['Warmup (3 images)',m=>m.warmupSeconds.toFixed(2)+' s'],['All 240 images',m=>m.scoringTotalSeconds.toFixed(1)+' s'],['Mean per image',m=>m.meanSeconds.toFixed(3)+' s'],['Median / p95 per image',m=>m.medianSeconds.toFixed(3)+' / '+m.p95Seconds.toFixed(3)+' s'],['Throughput',m=>m.imagesPerSecond.toFixed(2)+' images/s'],['Peak process RSS · loading',m=>gib(m.loadPeak.rss)],['Peak process RSS · scoring',m=>gib(m.inferencePeak.rss)],['Peak Metal driver allocation · scoring',m=>gib(m.inferencePeak.mps_driver)],['Peak Metal tensor allocation · scoring',m=>gib(m.inferencePeak.mps_tensor)]];
$('benchmark').querySelector('thead').innerHTML='<tr><th>Measurement</th>'+modelKeys.map(k=>`<th>${names[k]}</th>`).join('')+'</tr>';
$('benchmark').querySelector('tbody').innerHTML=metrics.map(([label,f])=>`<tr><th>${label}</th>${modelKeys.map(k=>`<td>${f(data.models[k].benchmark,k)}</td>`).join('')}</tr>`).join('');
$('benchmark-note').textContent=`${data.models.artclip.hardware.chip} · ${gib(data.models.artclip.hardware.ramBytes)} unified memory · ${data.models.artclip.hardware.os} · PyTorch ${data.models.artclip.hardware.torch}. Separate sequential processes; batch size 1, float32, 4 CPU threads. Timings include PNG decoding, published preprocessing, device transfer, inference, and synchronized score readback. Downloads, loading, warmup, and validation are excluded from per-image times.`;
$('provenance').innerHTML=modelKeys.map(k=>`<p><a href="${data.models[k].provenance.repository}" target="_blank" rel="noopener">${names[k]} source</a> · ${escape(data.models[k].provenance.scoreTransform)}</p>`).join('')+`<p>Repeated GPU scores and CPU checks were run on three images per model. Maximum absolute CPU/GPU differences: ${modelKeys.map(k=>names[k]+' '+data.validation[k].cpuMaxDifference.toExponential(2)).join('; ')}. Checkpoint hashes and software details are included in the downloadable measurements.</p>`;
render();

let graphRequest=0;
const graphCache=new Map();
function prepareGraph(r){
 const request=++graphRequest,section=$('graph-section'),link=$('graph-preview'),status=$('graph-status');
 section.open=false;link.replaceChildren();link.href='../graph-editor/?experiment='+encodeURIComponent(r.id);status.textContent='Expand to load the graph preview.';
 section.ontoggle=async()=>{
  if(!section.open||link.childElementCount)return;
  status.textContent='Building graph preview…';
  try{
   if(!graphCache.has(r.id))graphCache.set(r.id,(async()=>{const response=await fetch(r.program);if(!response.ok)throw Error('Could not load graph.');const program=await response.json();const {graphImage}=await import('../graph-integration.js');return graphImage(program.genome);})().catch(error=>{graphCache.delete(r.id);throw error;}));
   const src=await graphCache.get(r.id);if(request!==graphRequest)return;
   const image=new Image();image.src=src;image.alt='Graph for '+r.id+' — open graph viewer';link.replaceChildren(image);status.textContent='Click the graph to open the graph viewer. Edits there do not change this experiment.';
  }catch(error){if(request===graphRequest)status.textContent=error.message+' Use Open graph viewer below.';}
 };
 $('graph-open').href=link.href;
}
