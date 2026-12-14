const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let rows=new Map(),worker;
for(let i=1;i<=48;i++)$('#query').add(new Option('Test artwork '+String(i).padStart(2,'0'),String(729000+i)));
function imageUrl(){return new URL(`../title-retrieval/images/${$('#query').value}.png`,location.href).href;}
$('#query-image').src=imageUrl();$('#query').onchange=()=>{$('#query-image').src=imageUrl();$('#grid').replaceChildren();$('#status').textContent='Ready to match this artwork.';};
$('#controls').onsubmit=async e=>{e.preventDefault();$('#match').disabled=true;$('#query').disabled=true;$('#method').disabled=true;$('#status').textContent='Matching…';try{
 if(!rows.size){const r=await fetch('titles.json');if(!r.ok)throw Error('Title bank unavailable');const data=await r.json();rows=new Map(data.rows.map(r=>[r.seed,r]));}
 if(!worker){worker=new Worker('query-worker.js?v=2',{type:'module'});worker.onmessage=({data})=>{if(data.message)$('#status').textContent=data.message;if(data.ranking){$('#status').textContent=`Three nearest sources · ${data.method==='embedding'?'Image embeddings':'Fixed features'} · ${data.queryMs.toFixed(1)} ms for this query`;$('#grid').innerHTML=data.ranking.map((hit,i)=>{const r=rows.get(hit.seed);return `<article class="card"><img src="${r.image}" width="256" height="256" style="width:100%;height:auto" alt="${esc(r.observation||'Source artwork')}"><div class="body"><p class="number">Match ${i+1} · Source ${r.number}</p><ol class="titles">${(r.titles||['Titles pending']).map(t=>`<li>${esc(t)}</li>`).join('')}</ol></div></article>`}).join('');ready();}if(data.error){$('#status').textContent=data.error;ready();}};}
 worker.postMessage({image:imageUrl(),method:$('#method').value});
 }catch(err){$('#status').textContent=err.message;ready();}};
function ready(){$('#match').disabled=false;$('#query').disabled=false;$('#method').disabled=false;}
