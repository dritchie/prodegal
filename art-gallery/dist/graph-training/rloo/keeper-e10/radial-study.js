export async function radialStudy(container,ready,run='mmd9'){
 const keys=['keepers',0,...ready]
 async function load(k){
   const a=await (await fetch((run!=='mmd9'&&Number(k)>0?run+'/radial/':'radial-study/')+k+'.json')).json()
   return a.sort((x,y)=>y.q-x.q)
 }
 const data=await Promise.all(keys.map(load))
 container.hidden=false
 container.innerHTML=`<nav><h2>Radial symmetry</h2><select aria-label="Symmetry threshold"><option>Standard</option><option>Strict</option><option>Broad</option></select></nav>
 <p class="baseline"></p>
 <section style="max-height:340px"></section>
 <details><summary>Inspect classifications and method</summary>
 <p>Each image is compared with copies rotated around its center in 3 to 24 equal steps. The strongest average color correlation over the central disk must reach 0.50, or 0.65 after blurring to reveal larger forms. Strict uses 0.65 and 0.80. Broad uses 0.35 and 0.50. Nearly uniform images are excluded from the radial count.</p>
 <p>This includes concentric rings and some square grids. It can miss offset motifs, loosely symmetric designs and fine details. The keeper rankings use training scores and are descriptive only. This measurement does not enter the reward.</p>
 <select aria-label="Image set"></select> <select aria-label="Filter"><option>Top 24 by score</option><option>Classified radial</option><option>Closest to threshold</option><option>Classified non-radial</option></select>
 <div class="radialGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(135px,1fr));gap:8px;margin:14px 0"></div><button>Show more</button></details>`
 const [threshold,bank,filter]=container.querySelectorAll('select'),more=container.querySelector('button')
 const label=k=>k==='keepers'?'Training keepers':k?'Step '+k:'Epoch 9'
 keys.forEach((k,i)=>bank.add(new Option(label(k),i)))
 bank.selectedIndex=keys.length-1
 const pct=x=>(100*x).toFixed(1)+'%'
 const margin=r=>Math.max(r.s-.5,r.coarse-.65)-[0,.15,-.15][threshold.selectedIndex]
 const hit=r=>margin(r)>=-1e-8
 const rate=a=>a.filter(hit).length/a.length
 function paint(){
  const a=data[0],weight=a.filter(hit).reduce((v,r)=>v+r.w,0)
  container.querySelector('.baseline').textContent=a.filter(hit).length.toLocaleString()+' of 2,513 training keepers ('+pct(rate(a))+') · '+pct(weight)+' of the frequency-corrected MMD target. Rankings use the keeper classifier.'
  const cell=v=>pct(rate(v))+' ('+v.filter(hit).length+'/'+v.length+')'
  container.querySelector('section').innerHTML='<table><thead><tr><th>Set<th>All images<th>Top 24<th>Top 50<th>All vs keepers (pp)</thead><tbody>'+[0,...keys.map((_,i)=>i).slice(1).reverse()].map(i=>{
    const b=data[i],delta=100*(rate(b)-rate(a))
    return '<tr><td>'+label(keys[i])+'<td>'+cell(b)+'<td>'+cell(b.slice(0,24))+'<td>'+cell(b.slice(0,50))+'<td>'+(i?(delta>0?'+':'')+delta.toFixed(1):'—')+'</tr>'
  }).join('')+'</tbody></table>'
  gallery()
 }
 function gallery(){
   let rows=data[bank.selectedIndex]
   const mode=filter.selectedIndex
   if(mode===0)rows=rows.slice(0,24)
   if(mode===2)rows=rows.slice().sort((a,b)=>Math.abs(margin(a))-Math.abs(margin(b)))
   if(mode===1||mode===3)rows=rows.filter(r=>hit(r)===(mode===1))
   const grid=container.querySelector('.radialGrid')
   grid.replaceChildren()
   let n=0
   more.onclick=()=>{
     grid.insertAdjacentHTML('beforeend',rows.slice(n,n+48).map(r=>'<a target="_blank" href="'+(r.src||r.file)+'"><img loading="lazy" src="'+r.file+'" alt="Classified '+(hit(r)?'radial':'non-radial')+'">'+(hit(r)?'Radial':'Non-radial')+' · '+r.s.toFixed(2)+'</a>').join(''))
     n+=48;more.hidden=n>=rows.length
   }
   more.onclick()
 }
 threshold.onchange=paint;bank.onchange=filter.onchange=gallery;paint()
 if(location.hash==="#radial")container.scrollIntoView()
 return async steps=>{
  const added=steps.filter(k=>!keys.includes(k))
  const rows=await Promise.all(added.map(load))
  const latest=bank.selectedIndex===keys.length-1
  for(const k of added)bank.add(new Option(label(k),keys.push(k)-1))
  data.push(...rows)
  if(latest)bank.selectedIndex=keys.length-1
  paint()
 }
}
