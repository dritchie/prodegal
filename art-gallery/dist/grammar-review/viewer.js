const el=id=>document.getElementById(id)
const d=await fetch('data/report.json').then(r=>r.json())
const items=d.items.map((x,i)=>({...x,num:String(i+1).padStart(3,'0'),group:x.target?'Targeted':'Ordinary'}))
let visible=items,index=0
function show(){
 visible=items.filter(x=>(!el('group').value||x.group===el('group').value)&&x.forms.some(k=>k.toLowerCase().includes(el('filter').value.trim().toLowerCase())))
 el('count').textContent=visible.length+' / 300'
 el('tiles').innerHTML=visible.map((x,i)=>'<button data-i="'+i+'"><img loading="lazy" src="data/'+x.id+'.webp" alt="Draw '+x.num+'"><figcaption>'+x.num+' &nbsp; '+x.forms.length+' nodes'+(x.target?' · targeted':'')+'</figcaption></button>').join('')
}
show()
el('filter').oninput=el('group').onchange=show
el('size').oninput=e=>el('tiles').style.setProperty('--sz',e.target.value+'px')
const dialog=el('detail')
function zoom(){el('zoom').textContent=el('view').classList.toggle('zoom')?'Fit':'1:1'}
el('zoom').onclick=el('view').onclick=zoom
async function open(i){
 index=(i+visible.length)%visible.length
 const x=visible[index]
 if(!dialog.open)dialog.showModal()
 el('art').src='data/'+x.id+'.webp'
 el('title').textContent='Draw '+x.num+' · '+x.group+' · 900 × 900'
 el('info').innerHTML=''
 const {graph}=await fetch('data/'+x.id+'.json').then(r=>r.json())
 if(visible[index]!==x)return
 el('info').innerHTML='<small>GRAPH · '+graph.length+' NODES</small><p>Seed '+x.seed+' · Depth '+x.depth+'<br>Tail draws '+x.tails+' · '+(x.sources.join(', ')||'No ramp')+'</p><p><a download href="data/'+x.id+'.json">Download graph and program</a> · <a target="_blank" href="data/'+x.id+'.webp">Image</a></p>'+
 graph.map((n,j)=>'<details><summary><b>'+j+'</b> '+n.form+'</summary><pre>'+JSON.stringify({inputs:n.inputs,params:n.params},null,2)+'</pre></details>').reverse().join('')
 el('info').scrollTop=0
}
el('tiles').onclick=e=>{const b=e.target.closest('button');if(b)open(+b.dataset.i)}
el('prev').onclick=()=>open(index-1)
el('next').onclick=()=>open(index+1)
el('close').onclick=()=>dialog.close()
dialog.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();open(index+(e.key==='ArrowLeft'?-1:1))}}
const table=(heads,rows)=>'<section><table><thead><tr>'+heads.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>'
const med=a=>a[2],fmt=n=>Number(n.toPrecision(4)),pct=n=>n+'%'
const a=d.all
el('report').innerHTML='<h2>10,000 graphs per grammar</h2><p>9,500 ordinary draws and 500 targeting the least frequent instruction forms. All '+Object.keys(d.ordinary.forms).length+' forms appeared in ordinary sampling. No artwork scores or human preferences entered selection.</p>'+
 table(['New grammar','Ordinary','Targeted','Combined'],[
 ['Draws','n'],['Median nodes',s=>med(s.sizes)],['Median depth',s=>med(s.depth)],['Shared inputs',s=>pct(s.shared)],['Distinct port connections','edges'],['Outside prior per eligible parameter',s=>pct(s.tails)],['Graphs with tails',s=>pct(s.tailGraphs)],['No explicit palette sampled',s=>pct(s.noRamp)]].map(([label,k])=>[label,...[d.ordinary,d.targeted,a].map(s=>typeof k==='string'?s[k]:k(s))]))+
 '<p>Graph sizes span '+a.sizes[0]+'–'+a.sizes[4]+' instructions. The 95th percentile is '+a.sizes[3]+'. The longest reference reaches back '+a.far[4]+' instructions.</p>'+
 table(['Engine representation','Original','Expanded'],[['Median operation records¹',d.v1.size[2],d.v2.size[2]],['Median branching records¹',d.v1.branches[2],d.v2.branches[2]],['Distinct paint ramps',d.v1.distinct,d.v2.distinct],['Multiple paint ramps',pct(d.v1.multi),pct(d.v2.multi)]])+
 '<p>¹ Lowered records include version-specific helpers. A branching record has at least two child expressions. Image indices and hybrid parent IDs are separate from these expression counts.</p>'+
 '<h2>Palette and parameter sampling</h2><p>Palette draws include materials and alternating mappings. A shared palette counts once. '+a.sharedPolicy+'% of graphs used the shared policy.</p>'+
 table(['Palette source','Draws','Share'],Object.entries(a.sources).map(([k,v])=>[k,v,pct(fmt(100*v/Object.values(a.sources).reduce((a,b)=>a+b,0)))]))+
 table(['Tail policy','Graphs','Realized parameter rate','Graphs with tails'],d.rates.map((s,i)=>[[0,5,20][i]+'%',s.n,pct(s.tails),pct(s.tailGraphs)]))+
 '<h2>CUDA execution</h2><p>500 seeded draws per grammar at 192 × 192, alternating order after warmup. One graph per call. Latency includes worker recovery when the previous render failed. Throughput includes failed attempts. Preview colors are diagnostic only.</p>'+
 table(['Metric','Original','Expanded'],[['Completed',s=>s.passed+' / '+s.total],['Single color',s=>s.solid],['Almost black¹',s=>pct(s.black)],['Median RGB channel range²',s=>fmt(med(s.chroma))],['Median ms',s=>med(s.ms)],['95th percentile ms',s=>s.ms[3]],['Completed per second',s=>s.fps]].map(([k,f])=>[k,f(d.og),f(d.g)]))+
 '<p>¹ Over 95% of pixels below 10 in every RGB channel. ² For each image, average the difference between the brightest and darkest channels at each pixel. Neither metric filters the gallery.</p>'+
 '<h2>Native review sample</h2><p>'+d.native.total+' attempts at 900 × 900. '+(d.native.total-d.native.passed)+' failed to execute and '+d.solid+' were exactly one color. The 300 accepted renders include '+d.native.subtle+' with small but nonzero variation (mean channel standard deviation below 2). The gallery preserves those in lossless WebP. Replacements come from the same quota.</p>'+
 table(['Native failure','Count'],Object.entries(d.native.fail))+
 '<p>'+d.js.filter(x=>x.js==='pass').length+' of '+d.js.length+' CUDA failures rendered in JavaScript at 900 × 900. All involved a stage reading its own speed, vorticity or chemistry channel. Excluding them can bias the distribution. The language still permits those reads.</p>'+
 '<h2>Before rendering</h2><p>The sampler retried '+Object.values(d.rejects).reduce((a,b)=>a+b,0)+' new and '+d.oldRetries+' original programs before reaching 10,000 validated graphs each.</p>'+table(['New grammar rejection','Count'],Object.entries(d.rejects))+
 '<h2>Coverage explorer</h2><p>Engine operations and connections count graphs containing each name after lowering. Aliases and helper nodes differ across versions. Form counts are instruction occurrences. Parameter values are in engine units.</p><div class="row"><select id="kind"><option value="ops">Operations</option><option value="maps">Mappings</option><option value="warps">Warps</option><option value="links">Expression links</option><option value="forms">Instruction forms</option><option value="parameters">Parameters</option></select><input id="find" placeholder="Filter by name"></div><div id="inventory"></div><p><a href="data/report.json">Download measurements</a></p>'
function inventory(){
 const k=el('kind').value,params=k==='parameters',forms=k==='forms'
 const sets=forms?[d.ordinary.forms,d.targeted.forms,a.forms]:params?[d.parameters]:[d.v1[k],d.v2[k]]
 const keys=[...new Set(sets.flatMap(s=>Object.keys(s)))].filter(t=>t.toLowerCase().includes(el('find').value.toLowerCase())).sort()
 el('inventory').innerHTML=table(params?['Parameter','N','Min','P05','Median','P95','Max']:forms?['Form','Ordinary','Targeted','Total']:['Name','Original','Expanded'],keys.map(t=>[t,...(params?d.parameters[t].map(fmt):sets.map(s=>s[t]??0))]))
}
el('kind').onchange=el('find').oninput=inventory
inventory()
function tab(){
 const report=location.hash==='#report'
 el('report').hidden=!report;el('browse').hidden=report
 el('analysis').setAttribute('aria-pressed',report);el('gallery').setAttribute('aria-pressed',!report)
 scrollTo(0,0)
}
el('analysis').onclick=()=>location.hash='report'
el('gallery').onclick=()=>location.hash='gallery'
onhashchange=tab;tab()
