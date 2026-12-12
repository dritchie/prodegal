async function readJSON(url){const response=await fetch(url);if(!response.ok)throw Error('Could not load '+url);const bytes=new Uint8Array(await response.arrayBuffer());if(bytes[0]===31&&bytes[1]===139)return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();return JSON.parse(new TextDecoder().decode(bytes));}
const $=id=>document.getElementById(id),data=window.GENERATOR_SEARCH,N=data.normalization;
const fmt=(n,d=2)=>Number(n).toFixed(d),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iterations=data.iterations,byId=new Map(iterations.map(i=>[String(i.config.iteration),i]));let snapshot,request=0;
const current=()=>byId.get($('iteration').value),lambda=()=>Math.max(0,Math.min(3,Number($('lambda').value)||0)),objective=r=>(r.styleZ??r.scoreZ)-lambda()*r.nodeZ;
$('normalization').textContent=`Display objective = within-style score − λ × node z. Node z = (ln(nodes) − ${fmt(N.logNodesMean,3)}) / ${fmt(N.logNodesSD,3)}. The slider affects only the display. Style gain compares each batch to its paired reference, including the balance of styles, variety and complexity. Compare iterations using the same seed block.`;
$('iteration').innerHTML=iterations.map(i=>`<option value="${i.config.iteration}">${i.config.iteration}${i.config.iteration===data.baseline?" · Baseline":""} · ${esc(i.config.name)}</option>`).join('');$('iteration').value=String(byId.has(String(data.selected))?data.selected:data.baseline);
function progress(){
 $('diversity-table').querySelector('tbody').innerHTML=iterations.filter(i=>i.diversity?.validation||i.diversity?.final).map(i=>{const s=i.summary.validation??i.summary.final,d=i.diversity.validation??i.diversity.final;return `<tr><td><button data-iteration="${i.config.iteration}">${i.config.iteration}${i.config.iteration===data.baseline?" · Baseline":""} · ${esc(i.config.name)}</button></td><td>${fmt(s.meanScore)}</td><td>${fmt(s.meanNodes)}</td><td>${i.config.librarySize.options}</td><td>${fmt(d.color.meanPairwise,3)}</td><td>${fmt(d.appearance.medianNearestNeighbor,3)}</td><td>${fmt(d.graph.medianNearestNeighbor,3)}</td><td>${d.uniqueSkeletons}/${d.count}</td><td>${fmt(d.lowChromaPaletteFraction*100,0)}%</td></tr>`;}).join('');
 $('iterations').querySelector('tbody').innerHTML=iterations.map(i=>{const s=i.summary.validation??i.summary.final;if(!s)return '';const rs=i.rows.filter(r=>r.split===(i.summary.validation?'validation':'final')),u=rs.reduce((s,r)=>s+objective(r),0)/rs.length;return `<tr class="${i===current()?'active':''}"><td><button data-iteration="${i.config.iteration}">${i.config.iteration}${i.config.iteration===data.baseline?" · Baseline":""} · ${esc(i.config.name)}</button></td><td>${s.count}</td><td>${i.config.iteration===data.baseline?'—':fmt(s.aesthetic.gain,3)}</td><td>${fmt(s.meanScore)} ± ${fmt(s.scoreSE)} SE</td><td>${fmt(s.p10Score)}</td><td>${fmt(s.meanNodes)}</td><td>${s.medianNodes}</td><td>${fmt(u)}</td><td>${Object.keys(s.fieldCounts).length}</td><td>${i.config.librarySize?.options??'—'}</td><td>${i.config.librarySize?.editFamilies??'—'}</td><td>${Object.keys(i.config.predictor?.weights??{}).length}</td><td>${i.config.evaluationStart??810001}</td></tr>`;}).join('');
 const points=iterations.filter(i=>i.summary.validation).map(i=>({id:i.config.iteration,...i.summary.validation}));if(!points.length)return;
 const maxX=Math.max(...points.map(p=>p.meanNodes))*1.15,maxY=Math.ceil(Math.max(...points.map(p=>p.meanScore))/5)*5,minY=Math.floor(Math.min(...points.map(p=>p.meanScore))/5)*5;
 const x=n=>70+n/maxX*760,y=n=>260-(n-minY)/(maxY-minY||1)*210;
 $('progress-chart').innerHTML=`<svg viewBox="0 0 900 320" role="img" aria-label="Mean ArtCLIP score against mean node count for each validation iteration"><path d="M70 40V260H840" fill="none" stroke="#75818a"/>${[0,.25,.5,.75,1].map(t=>`<text x="${x(t*maxX)}" y="282" text-anchor="middle">${fmt(t*maxX,1)}</text><text x="60" y="${y(minY+t*(maxY-minY))+5}" text-anchor="end">${fmt(minY+t*(maxY-minY),0)}</text>`).join('')}<text x="450" y="310" text-anchor="middle">Mean nodes (lower is better)</text><text x="75" y="24">Mean ArtCLIP (higher is better)</text>${points.map(p=>`<g><circle cx="${x(p.meanNodes)}" cy="${y(p.meanScore)}" r="7" fill="${p.id===+ $('iteration').value?'#ffe2a5':'#b5dccc'}"/><text x="${x(p.meanNodes)+10}" y="${y(p.meanScore)-8}">${p.id}</text><title>Iteration ${p.id}: ${fmt(p.meanScore)} score / ${fmt(p.meanNodes)} nodes</title></g>`).join('')}</svg>`;
}
// Hosted previews are grouped by source bank. Only keep URLs for the active batch.
let previewBatch=0,statsURL;
function statsLink(i){
 if(!data.packedStats)return `batches/${i.config.iteration}.json.gz`;
 // Build the download from the displayed batch rather than duplicating all
 // historical rows in a second set of files on the Site.
 const {config,summary,diversity,rows,completeBatch,visualReview}=i;
 statsURL=URL.createObjectURL(new Blob([JSON.stringify({config,summary,diversity,rows,completeBatch,visualReview})],{type:'application/json'}));
 return statsURL;
}
const previews=new Map();
function imageURL(i,r){
 return r.slice?previews.get(r.id):`iterations/${i.config.iteration}/${r.image}`;
}
async function loadPreviews(i){
 const ticket=++previewBatch;
 for(const url of previews.values())URL.revokeObjectURL(url);
 previews.clear();
 const banks=new Map();
 for(const r of i.rows){
  if(!r.slice)continue;
  if(!banks.has(r.image))banks.set(r.image,[]);
  banks.get(r.image).push(r);
 }
 if(banks.size)$('images').textContent='Loading previews…';
 await Promise.all([...banks].map(async ([file,rows])=>{
  const response=await fetch(`iterations/${i.config.iteration}/${file}`);
  if(!response.ok)throw Error('Could not load '+file);
  const bank=new Blob([await response.arrayBuffer()]);
  if(ticket!==previewBatch)return;
  for(const r of rows){
   const [start,length]=r.slice;
   previews.set(r.id,URL.createObjectURL(bank.slice(start,start+length,'image/webp')));
  }
 }));
 return ticket===previewBatch;
}
async function selectIteration(){
 const i=current(),id=i.config.iteration;progress();$('family').innerHTML='<option value="all">All families</option>'+[...new Set(i.rows.map(r=>r.choices.field))].sort().map(f=>`<option>${f}</option>`).join('');
 $('iteration-note').textContent=i.config.description??i.config.name;$('visual-review').innerHTML=i.visualReview?`<strong>Visual review · ${esc(i.visualReview.sample)}</strong><p>${esc(i.visualReview.observation)}</p><p><strong>Search implication:</strong> ${esc(i.visualReview.searchImplication)}</p>`:'';$('config-description').textContent=`Library ${i.config.libraryVersion}${i.config.abstractionRevision?' · revision '+i.config.abstractionRevision:''}; ${i.config.preserveRadialMass?'radial-source frequency preserved; ':''}pool ${i.config.pool}; exploration ${fmt(i.config.exploration*100,0)}%; sampling λ ${i.config.lambda}; temperature ${i.config.temperature}. ${i.config.training?`Fitted on ${i.config.training.count} search samples, ${i.config.training.featureCount} terms, ridge penalty ${i.config.training.ridgeAlpha}. Library: ${i.config.librarySize?.options??'?'} discrete options, ${i.config.librarySize?.editFamilies??'?'} edit families.`:'Original zero-preference prior.'}`;
 if(i.config.finish){
  const labels={echo:'self-warp',incise:'fine contour bands',weather:'shallow curl',rake:'stronger relief shadows',light:'grazing light',halo:'bloom',space:'wider line spacing'};
  const describe=([group,rule])=>{
   if(typeof rule==='string')return group+' · '+labels[rule];
   let prior=0;
   const parts=rule.map(({op,until})=>{
    const share=until-prior;prior=until;
    return Math.round(100*share)+'% '+labels[op];
   });
   if(prior<1)parts.push(Math.round(100*(1-prior))+'% unchanged');
   return group+' · '+parts.join(', ');
  };
  $('config-description').textContent+=' Finish rules for eligible graphs — '+Object.entries(i.config.finish).map(describe).join(' / ')+'.';
 }
 if(i.config.detail){
  const labels={distance:'blend normalized distance into the field',distort:'warp distance gradients before blending',steps:'terrace the distance gradient',patina:'blend in fine noise',wash:'mix distance with noise',cut:'distort coordinates with noise',offset:'self-warp ring contours'};
  $('config-description').textContent+=' Detail edits · '+Object.entries(i.config.detail).map(([group,op])=>group+' · '+labels[op]).join(' / ')+'.';
 }
 if(i.config.tune){
  function motif(key,v){
   const rule=i.config.motifRules?.[key];
   const name=key.slice(6).replace(/[A-Z]/g,c=>' '+c.toLowerCase());
   return name+' · '+v+(rule?' ('+Math.round(rule.rate*100)+'% of eligible '+(rule.styles?.join(' and ')??'sources')+')':'');
  }
  const labels={cellRange:'cell count ±28% around',waveRange:'opposing wave frequency variation ±',terrainMass:'terrain scale multiplier',ringPitch:'ring frequency multiplier',glazeDepth:'glaze concentration',inkRhythm:'contour frequency multiplier',softSpecular:'curved surface shininess',waveBend:'wave modulation variation ±',cellSpacing:'non-ink cell count multiplier (ink ×0.82)',period:'Gyroid frequency multiplier',sites:'cell count',bands:'shape band frequency',nib:'line width',slope:'line slope magnitude',orbit:'ring placement',waveform:'wave profile or radial amplitude',carrier:'Gabor structure',reaction:'reaction centers',hatch:'hatch frequency multiplier',contours:'contour frequency multiplier',softLight:'soft field light elevation',waveLight:'wave slope strength',gabor:'carrier frequency',fluid:'vortex count',deposition:'drop count',shapes:'shape coordinate scale',waves:'wave modulation'};
  const jumps={crest:'sharpen crests',cutPaper:'terrace soft fields',bend:'bend relief',taper:'taper relief',drift:'displace with a ridge field',scrape:'blend in ridge displacement differences',scuff:'displace with fine noise',dust:'mix in fine noise',raw:'take the difference from a self-warped copy',veil:'mix the difference into a smooth field',frost:'fold the difference into a ridge',silver:'invert the difference',tint:'restore some original tone',short:'use short displacement',long:'use long displacement',fault:'subtract a warped copy',facet:'mix in displaced edges',bleed:'mix in warped contours',break:'subtract warped contours',vortex:'use fluid motion to displace the field',veins:'blend in fluid warped by the original field',undercut:'shade the contour ground with the original field',partial:'shade half of eligible contour grounds',tarnish:'mix a displaced copy into coverage',foil:'reuse the field as iridescent ground',glass:'self-warp the ground',chisel:'advect along the curl of the field',inlay:'blend in iridescent luminance',negative:'normalize the difference from a self-warped copy',cross:'mix in a warped gyroid',unscaled:'skip difference normalization',fold:'fold the difference into ridges',split:'displace with a cell field',interfere:'subtract a cell-displaced copy',etched:'mix in an outline',emboss:'displace with an outline',lace:'warp the mask',braid:'blend original and warped masks',slip:'blend in a ridge-displaced copy',torn:'subtract a ridge-displaced copy'};
  $('config-description').textContent+=' Parameter edits · '+Object.entries(i.config.tune).filter(([key])=>key!=='sites'||!i.config.tune.cellRange).map(([key,v])=>key.startsWith('jump-')?(i.config.gates?.[key]?.join(' and ')??key.slice(5))+' · '+jumps[v]:key.startsWith('motif-')?motif(key,v):(labels[key]??key)+' '+v).join(' / ')+'.';
 }
 if(statsURL){URL.revokeObjectURL(statsURL);statsURL=null;}
 $('config-links').innerHTML=i.completeBatch?`<a href="batches/library.json.gz" download>Library + prior snapshot</a> · <a href="data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(i.config))}" download="${id}.json">Executable configuration</a> · <a href="${statsLink(i)}" download="${id}.json${data.packedStats?'':'.gz'}">All scores and statistics</a> · <a href="batches/replay.zip" download>Reproduce all graphs</a>`:`<a href="iterations/${id}/snapshot.json" download>Full library + prior snapshot</a> · <a href="iterations/${id}/config.json" download>Executable configuration</a> · <a href="iterations/${id}/results.json" download>All scores and statistics</a> · <a href="iterations/${id}/full-programs.zip" download>Full graph provenance archive</a>`;
 if(!i.rows.some(r=>r.split===$('split').value))$('split').value=i.summary.validation?'validation':i.summary.final?'final':'search';
 try{if(!await loadPreviews(i))return;}catch(e){if(current()===i)$('images').textContent=e.message;return;}
 render();const expected=id;snapshot=null;
 try{const s=await readJSON(i.completeBatch?"batches/library.json.gz":`iterations/${id}/snapshot.json`);if(current().config.iteration!==expected)return;if(i.config.singlePass){
  const hatch=s.abstractions.find(a=>a.id==='marks')?.options.find(o=>o.id==='hatch');
  if(hatch)Object.assign(hatch,{label:'Hatching',effect:'Use one seed-selected hatch direction.'});
 }snapshot=s;$('library').innerHTML=(i.config.abstractionRevision?`<p><strong>Abstraction revision:</strong> ${esc(i.config.description)}</p>`:'')+s.abstractions.filter(a=>a.options.length||a.kind==='continuous').map(a=>`<details><summary>${esc(a.label)} · ${a.options.length||'continuous'} choices</summary><div class="method-body"><p>${esc(a.intent)}</p>${a.options.map(o=>`<p><strong>${esc(o.label)}</strong> · base prior ${fmt(i.config.libraryPriors?.[a.id]?.[o.id]??o.prior,4)}<br>${esc(o.effect)}</p>`).join('')}</div></details>`).join('')+s.edits.map(a=>`<div class="library-item"><strong>${esc(a.label)}</strong><p>${esc(a.description)}</p><p>${a.options.map(o=>`${o.id}: ×${o.factor} (prior ${fmt(i.config.libraryPriors?.[a.id]?.[o.id]??1/a.options.length,4)})`).join(' · ')}</p></div>`).join('');weights();}catch(e){$('library').textContent=e.message;}
}
function weights(){const q=$('weight-search').value.toLowerCase(),terms=new Map((snapshot?.preferenceTerms??[]).map(t=>[t.id,t.description??t.label]));$('weights').innerHTML=Object.entries(current().config.predictor.weights).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).filter(([k])=>(k+' '+(terms.get(k)??'')).toLowerCase().includes(q)).map(([k,v])=>`<tr><td>${esc(k)}</td><td>${esc((k.startsWith('structure:')?'Preference for '+(k.endsWith('Curl')?'curl deformation':'contour accents')+' on non-graphic waves, gyroids, terrain, Gabor fields, cells and ridges.':terms.get(k))??(k.startsWith('pair:')?'Joint occurrence of these two construction choices.':k.startsWith('context:')?'Joint occurrence of '+k.slice(8).replace('|',' and '):k.startsWith('palette-context:')?'Palette property conditional on '+k.slice(16).replace('|','; '):'In-place parameter edit preference.'))}</td><td style="color:${v>=0?'#a8dfbc':'#f1b0b0'}">${v>=0?'+':''}${fmt(v,3)}</td></tr>`).join('')||'<tr><td colspan="3">No learned weights.</td></tr>';}
// A shared graph retains its original file ID, even in a later batch.
function displayId(i,r){
 return i.completeBatch?'i'+i.config.iteration+'-validation-'+(r.seed-i.config.evaluationStart):r.id;
}
function styles(summary){
 const info=summary?.aesthetic;
 if(!info)return;
 const filter=$('aesthetic');
 if(!filter.dataset?.ready){
  filter.innerHTML='<option value="all">All styles</option>'+info.categories.map((name,k)=>`<option value="${k}">${name}</option>`).join('');
  if(filter.dataset)filter.dataset.ready='yes';
 }
 $('style-mix').innerHTML=info.categories.map((name,k)=>`<div><strong>${name}</strong><br>${fmt(100*info.share[k],1)}% overall · ${fmt(100*info.leaders[k],1)}% in top fifth</div>`).join('')+
  '<details><summary>How style scores work</summary>SigLIP 2 compares each rendered image with three descriptions per style. Softmax converts the five similarity scores to relative weights, not calibrated confidence. No graph metadata is used. Shares cover the full batch. The filter uses the largest membership. Within-style scores average five standardized ArtiCLIP scores using those memberships. Zero is typical for that mix of styles in the frozen 1,024-image reference (553 and 554). The top fifth uses this score. The search rewards quality and balance across both groups, with variety and complexity costs. Categories are estimates, especially for hybrids.'+
  Object.entries(data.classifier.prompts).map(([style,phrases])=>`<p><strong>${esc(style)}</strong> · ${phrases.map(esc).join(' / ')}</p>`).join('')+'</details>';
}
function styleLabel(r,s){
 if(!s?.aesthetic)return '';
 const labels=s.aesthetic.categories;
 const tip=labels.map((name,k)=>name+' '+fmt(r.membership[k]*100,1)+'%').join(' · ');
 return `<div title="${tip}">${labels[r.dominant]} · within style ${r.styleZ>0?'+':''}${fmt(r.styleZ)} σ</div>`;
}
function render(){const i=current(),split=$('split').value,rs=i.rows.filter(r=>r.split===split),s=i.summary[split];styles(s);$('stats').innerHTML=s?[['Mean ArtCLIP',fmt(s.meanScore)],['Mean nodes',fmt(s.meanNodes)],['10th-percentile score',fmt(s.p10Score)],['Distinct source families',Object.keys(s.fieldCounts).length]].map(([label,v])=>`<div class="stat"><strong>${v}</strong><span>${label}</span></div>`).join(''):'';let visible=rs.filter(r=>(!s?.aesthetic||!$('aesthetic').value||$('aesthetic').value==='all'||r.dominant===Number($('aesthetic').value))&&r.published!==false&&($('family').value==='all'||r.choices.field===$('family').value));
 const [metric,direction]=$('sort').value.split('-');
 if(metric==='sample'){
  if(direction==='desc')visible.reverse();
 }else{
  const value=metric==='objective'?objective:r=>r[metric];
  const sign=direction==='asc'?1:-1;
  visible.sort((a,b)=>sign*(value(a)-value(b)));
 }
 $('image-count').textContent=i.completeBatch?`${visible.length} of ${rs.length} images · ${split}`:`${visible.length} previews from ${rs.length} ${split} draws. Statistics include every draw, not just previews.`;$('images').innerHTML=visible.map(r=>`<article class="card"><button class="image-button" data-id="${r.id}"><img src="${imageURL(i,r)}" alt="Artwork ${r.id}" width="512" height="512" loading="lazy"></button><div class="card-metrics"><span>ArtCLIP ${fmt(r.artclip)}</span><span>${r.nodes} nodes</span></div>${styleLabel(r,s)}<small>${esc(r.choices.field)} · objective ${fmt(objective(r))}<br>${displayId(i,r)}</small></article>`).join('')||'<p>No samples in this view.</p>';progress();}
let sharedChoices;
async function showChoices(i,r,token){
 const node=$('choices');
 try{
  if(i.completeBatch){
   node.textContent='Loading choices…';
   if(data.packedStats||i.rows.some(row=>row.bundled)){
    sharedChoices??=readJSON('batches/choices.json.gz').catch(e=>{sharedChoices=null;throw e});
    r=(await sharedChoices)[r.id];
   }else{
   i.details??=readJSON(`batches/${i.config.iteration}.json.gz`).then(d=>new Map(d.rows.map(row=>[row.id,row])));
   r=(await i.details).get(r.id);
   }
  }
  if(token===request)node.textContent=JSON.stringify({choices:r.choices,edits:r.edits},null,2);
 }catch(e){delete i.details;if(token===request)node.textContent=e.message;}
}
let downloadURL;
async function readProgram(url,r){
 const data=await readJSON(url);
 return r.bundled?data[r.id]:data;
}
async function prepareDownload(url,r,token){
 const a=$('program-link');
 if(downloadURL)URL.revokeObjectURL(downloadURL);
 a.download=r.id+'.json';
 if(!r.bundled){a.href=url;return;}
 a.removeAttribute('href');
 try{
  const program=await readProgram(url,r);
  if(token!==request)return;
  downloadURL=URL.createObjectURL(new Blob([JSON.stringify(program)],{type:'application/json'}));
  a.href=downloadURL;
 }catch(e){if(token===request)$('graph-status').textContent=e.message;}
}
const graphs=new Map();async function inspect(id){const i=current(),r=i.rows.find(r=>r.id===id);if(!r)return;const prefix=`iterations/${i.config.iteration}/`,token=++request;$('detail-title').textContent=displayId(i,r);$('detail-image').src=imageURL(i,r);$('detail-image').alt=r.id;$('detail-info').textContent=`ArtCLIP ${fmt(r.artclip)} · ${r.nodes} nodes · normalized objective ${fmt(objective(r))}. Seed ${r.seed}; ${r.candidates} candidate plans; ${r.exploratory?'direct exploration':'weighted prior draw'}.`;showChoices(i,r,token);prepareDownload(prefix+r.program,r,token);const link=$('graph-preview');link.replaceChildren();link.href='../graph-editor/?search='+encodeURIComponent(r.id)+(r.program.endsWith('.gz')?'&packed=1':'');$('graph-open').href=link.href;$('graph-section').open=false;$('graph-status').textContent='Expand to generate the graph screenshot.';$('graph-section').ontoggle=async()=>{if(!$('graph-section').open||link.childElementCount)return;$('graph-status').textContent='Building graph preview…';try{if(!graphs.has(id))graphs.set(id,(async()=>{const g=await readProgram(prefix+r.program,r),{graphImage}=await import('../graph-integration.js');return graphImage(g.genome);})());const src=await graphs.get(id);if(token!==request)return;const im=new Image();im.src=src;im.alt='Graph for '+id;link.replaceChildren(im);$('graph-status').textContent='Click the screenshot to open the graph viewer.';}catch(e){if(token===request)$('graph-status').textContent=e.message;}};$('detail').showModal();}
$('iteration').onchange=selectIteration;for(const id of ['split','sort','family','aesthetic'])$(id).onchange=render;$('lambda').oninput=render;$('weight-search').oninput=weights;$('close').onclick=()=>$('detail').close();document.addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(b)inspect(b.dataset.id);const it=e.target.closest('[data-iteration]');if(it){$('iteration').value=it.dataset.iteration;selectIteration();}});selectIteration();
