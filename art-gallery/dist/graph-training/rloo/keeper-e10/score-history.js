export function scoreHistory(root, steps, selectStep, run='mmd9') {
  const runLabel={coverage9:'Coverage',nearest9:'Nearest neighbor',mmd9:'MMD',sl9:'Supervised'}[run]
  root.hidden=false
  root.innerHTML=`<style>
  #scores section{padding:16px 20px}
  #scores input{accent-color:#16685f;cursor:pointer}
  #scores .controls{display:flex;gap:14px;align-items:center}
  #scores input[type=range]{min-width:50px;flex:1}
  #scores .legend{display:flex;gap:4px 24px;flex-wrap:wrap;margin:12px 0;font-size:14px}
  #scores .plot{position:relative;margin:22px 6px 32px 40px;height:222px;display:flex}
  #scores .guide{position:absolute;width:100%;border-top:1px solid #dce6dc;pointer-events:none}
  #scores .guide span{position:absolute;right:101%;transform:translateY(-55%);font-size:12px}
  #scores .bin{display:flex;position:relative;align-items:end;justify-content:center;gap:3%;flex:1;min-width:0;padding:0;margin:0;border:0;border-radius:0}
  #scores .bin:hover,#scores .bin:focus{background:#2035310b}
  #scores .bin i{width:39%;border-radius:3px 3px 0 0}
  #scores .bin i:only-of-type{width:86%}
  #scores .bin span{position:absolute;top:102%;left:0;transform:translateX(-50%);font-size:12px}
  #scores .bin:last-child span{left:100%}
  @media(max-width:650px){#scores .bin:nth-of-type(4n+3) span{display:none}#scores section{padding:12px}}
  </style>
  <nav><h2>Predicted keeper probabilities</h2>
  ${run==='sl9'?'':`<select aria-label="Comparison run">
    ${run==='coverage9'||run==='nearest9'?'<option value="mmd9" selected>MMD</option>':''}
    <option value="triple9">Three-kernel DPP</option>
    <option value="continuous9">Original DPP</option>
    <option value="prune9">DPP with pruning</option>
    <option value="sat9">DPP with saturating reward</option>
  </select>`}</nav>
  <section>
  <div class="controls"><strong></strong><input type="range" min="0" max="${steps.length-1}" aria-label="Histogram checkpoint">
  <label><input type="checkbox" checked> Square-root scale</label></div>
  <div class="legend"></div><div class="plot"></div>
  <nav><output></output><small>Share of scored draws · 512 attempts per checkpoint</small></nav>
  </section>`
  const find=s=>root.querySelector(s), slider=find('[type=range]'), compare=find('select'), sqrt=find('[type=checkbox]')
  const cache=new Map(), colors=['#14685e','#c56531']
  const pct=x=>(100*x).toFixed(1)+'%'
  async function load(run,n){
    const url=run+'/'+n+'/gallery.json'
    if(!cache.has(url))cache.set(url,fetch(url).then(async r=>{
      if(!r.ok)throw Error(url)
      const rows=await r.json(), scores=rows.map(x=>x?.q).filter(Number.isFinite).sort((a,b)=>a-b)
      if(rows.length!==512||!scores.length)throw Error(url)
      const bins=Array(20).fill(0)
      for(const q of scores)bins[Math.min(19,Math.floor(q*20))]++
      const count=scores.length
      const entropy=bins.reduce((h,n)=>n?h-(n/count)*Math.log2(n/count):h,0)
      return {bins,count,entropy,mean:scores.reduce((a,b)=>a+b,0)/count,median:(scores[(count-1)>>1]+scores[count>>1])/2}
    }).catch(e=>{cache.delete(url);throw e}))
    return cache.get(url)
  }
  let version=0, active=0, first=true
  async function draw(){
    const ticket=++version,n=steps[slider.value]
    find('strong').textContent='Step '+n
    slider.setAttribute('aria-valuetext','Step '+n)
    const legend=find('.legend'),plot=find('.plot'),out=find('output')
    const labels=compare?[runLabel,compare.selectedOptions[0].text]:[runLabel]
    legend.textContent='Loading…';plot.replaceChildren();out.textContent=''
    const results=await Promise.allSettled(compare?[load(run,n),load(compare.value,n)]:[load(run,n)])
    if(ticket!==version)return
    const data=results.map(r=>r.value)
    legend.innerHTML=data.map((d,i)=>'<span style="color:'+colors[i]+'"><b>■ '+labels[i]+'</b> · '+(d?
      'Mean '+pct(d.mean)+' · Median '+pct(d.median)+' · <span title="Shannon entropy of the 20 score bins, from 0 to 4.32 bits. Higher values mean scores are spread more evenly across bins.">Entropy '+d.entropy.toFixed(2)+' bits</span> · '+(512-d.count)+' failed':
      'No scores available at step '+n)+'</span>').join('')
    const height=f=>100*(sqrt.checked?Math.sqrt(f):f)+'%'
    plot.innerHTML=(sqrt.checked?[0,.04,.16,.36,.64,1]:[0,.2,.4,.6,.8,1]).map(f=>
      '<div class="guide" style="bottom:'+height(f)+'"><span>'+Math.round(f*100)+'%</span></div>').join('')
    for(let j=0;j<20;j++){
      const b=document.createElement('button')
      b.className='bin'
      const detail=j*5+'–'+(j+1)*5+'% · '+data.map((d,i)=>d?labels[i]+' '+d.bins[j]+' ('+pct(d.bins[j]/d.count)+')':'').filter(Boolean).join(' · ')
      b.setAttribute('aria-label',detail)
      b.innerHTML=data.map((d,i)=>d?'<i style="background:'+colors[i]+';height:'+height(d.bins[j]/d.count)+'"></i>':'').join('')+
        (j%2===0||j===19?'<span>'+(j===19?100:j*5)+'%</span>':'')
      b.onpointerenter=b.onfocus=b.onclick=()=>{active=j;out.textContent=detail}
      if(j===active)out.textContent=detail
      plot.append(b)
    }
  }
  if(compare)compare.onchange=draw
  slider.oninput=sqrt.onchange=draw
  slider.onchange=()=>selectStep(steps[slider.value],steps[slider.value]===steps.at(-1))
  const show=n=>{
    slider.value=steps.indexOf(n)
    draw()
    if(first){
      first=false
      if(location.hash==='#scores')root.scrollIntoView()
      if(compare)for(const k of steps)for(const r of [run,compare.value])load(r,k).catch(()=>{})
    }
  }
  show.refresh=()=>{slider.max=steps.length-1}
  return show
}
