export async function historyPlot(container, select, run='mmd9') {
 const visible=rows=>run==='sl9'?rows.filter(r=>r.step%5000===0):rows
 const rows=await fetch(run+'/mmd-history.json',{cache:'no-store'}).then(r=>r.json()).then(visible)
 container.hidden=false
 container.innerHTML=`<nav><h2>Distance to all 2,513 keepers</h2><select aria-label="Distance metric"><option>MMD²</option><option>MMD</option></select></nav>
 <p>Lower means closer in TIPS feature space. All successful draws are pooled across the four batches, regardless of the score filter below.</p>
 <section style="padding:14px"><b style="color:#127665">● Frequency corrected</b> &nbsp; <b style="color:#a65122">◆ Equal weights</b>
 <div style="overflow:auto"><svg style="display:block;width:100%;min-width:600px" role="img" aria-label="Keeper distance by checkpoint"></svg></div>
 <div class="readout"></div></section>
 <details><summary>Checkpoint values and method</summary><p>Frequency correction uses the training weights. Equal weighting gives every keeper the same mass. MMD² excludes generated self-pairs and uses the exact empirical keeper target, including its diagonal. The reward multiplies the corrected estimate by −11.2. MMD displays the square root, flooring negative estimates at zero.</p><section></section></details>`
 const menu=container.querySelector('select'),svg=container.querySelector('svg')
 let selected=rows.at(-1).step
 function draw(){
  const val=x=>menu.selectedIndex?Math.sqrt(Math.max(0,x)):x
  const fmt=x=>val(x).toFixed(5)
  const series=[['weighted','#127665'],['equal','#a65122']]
  const w=Math.max(600,svg.clientWidth),left=76,right=w-38
  const values=rows.flatMap(r=>series.map(([k])=>val(r[k])))
  const lo=Math.min(0,...values),hi=Math.max(...values)*1.10
  const X=i=>left+rows[i].step*(right-left)/Math.max(1,rows.at(-1).step),Y=v=>180-161*(v-lo)/(hi-lo||1)
  const skip=Math.ceil(rows.length*74/(right-left))
  svg.setAttribute('viewBox','0 0 '+w+' 218')
  svg.innerHTML=Array.from({length:5},(_,i)=>{
   const v=lo+(hi-lo)*i/4
   return `<path d="M${left} ${Y(v)}H${right}" stroke="#dce6dc"/><text x="6" y="${Y(v)+5}">${v.toFixed(4)}</text>`
  }).join('')+series.map(([k,c],j)=>`<polyline stroke="${c}" stroke-width="2.5" fill="none" points="${rows.map((r,i)=>X(i)+','+Y(val(r[k]))).join(' ')}"/>`+rows.map((r,i)=>`<g transform="translate(${X(i)},${Y(val(r[k]))})" fill="${c}" style="cursor:pointer" data-i="${i}"><title>${r.step||'Epoch 9'} · ${fmt(r[k])}</title>${j?'<rect x="-4" y="-4" width="8" height="8" transform="rotate(45)"/>':'<circle r="5"/>'}</g>`).join('')).join('')+rows.map((r,i)=>i===rows.length-1||i%skip===0&&i<=rows.length-1-skip?`<text x="${X(i)}" y="204" text-anchor="middle">${r.step||'Epoch 9'}</text>`:'').join('')
  svg.querySelectorAll('g').forEach(g=>g.onclick=()=>{const n=rows[g.dataset.i].step;if(n)select(n);else update(0)})
  container.querySelector('details section').innerHTML='<table><thead><tr><th>Checkpoint<th>Rendered<th>Corrected<th>Equal weights</thead><tbody>'+rows.map(r=>`<tr><td>${r.step||'Epoch 9'}<td>${r.n}/512<td>${fmt(r.weighted)}<td>${fmt(r.equal)}</tr>`).join('')+'</tbody></table>'
  const r=rows.find(r=>r.step===selected)||rows.at(-1)
  const change=100*(val(r.weighted)/val(rows[0].weighted)-1)
  container.querySelector('.readout').textContent=(r.step?'Step '+r.step:'Epoch 9')+' · '+r.n+'/512 rendered · Corrected '+fmt(r.weighted)+' ('+(change>0?'+':'')+change.toFixed(1)+'% vs epoch 9) · Equal weights '+fmt(r.equal)
 }
 function update(n){selected=n;draw()}
 menu.onchange=draw
 window.addEventListener('resize',draw)
 draw()
 update.refresh=async()=>{
  const fresh=await fetch(run+'/mmd-history.json',{cache:'no-store'}).then(r=>r.json()).then(visible)
  rows.splice(0,rows.length,...fresh)
  draw()
 }
 return update
}
