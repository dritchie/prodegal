const $=id=>document.getElementById(id)
const fmt=(x,n=4)=>x.toFixed(n)
const percent=x=>fmt(100*x,1)+'%'
function table(id,headers,rows){
  $(id).innerHTML='<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(({cells,selected})=>'<tr class="'+(selected?'chosen':'')+'">'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
export function renderDiagnostics(data){
  const d=data.diagnostics,c=d.curve,last=c.at(-1),best=c[d.best],rise=last[3]-best[3]
  const conclusion=rise<.0001?'Validation finished at its minimum to four decimal places.':'Validation rose '+fmt(rise)+' from its lowest recorded value of '+fmt(best[3])+'. Check whether the rise repeats across ballots.'
  $('verdict').textContent=conclusion+' The all-data fit converged in '+d.steps+' steps. Mean training loss changed by '+(Math.abs(d.lateDrop)<1e-6?'less than 0.000001':fmt(Math.abs(d.lateDrop),6))+' over approximately the last tenth of the fit.'
  $('finish').textContent='At convergence, training accuracy was '+percent(d.fullAccuracy)+' and grouped validation accuracy was '+percent(data.cv/data.pairs)+'. The fold training–validation gap in log loss was '+fmt(last[3]-last[2])+'.'
  const lo=Math.floor(20*Math.min(...c.flatMap(a=>a.slice(1))))/20
  const hi=Math.ceil(20*Math.max(...c.flatMap(a=>a.slice(1))))/20
  const x=i=>65+i*790/last[0],y=v=>255-(v-lo)*229/(hi-lo)
  const text=(a,b,t)=>'<text fill="#bfc4cb" x="'+a+'" y="'+b+'" font-size="15">'+t+'</text>'
  const chart=$('curve')
  chart.innerHTML=Array.from({length:6},(_,i)=>{
    const v=lo+(hi-lo)*i/5,n=Math.round(i*last[0]/5)
    return text(5,y(v)+5,fmt(v,2))+'<path stroke="#35383c" d="M65 '+y(v)+'H855"/>'+text(x(n)-10,284,n)
  }).join('')+['#b6b5ff','#a2dfcf','#ffbf85'].map((color,i)=>{
    const index=[2,1,3][i]
    return '<polyline fill="none" stroke="'+color+'" stroke-width="2.5" points="'+c.map(a=>x(a[0])+','+y(a[index])).join(' ')+'"/>'
  }).join('')+'<path id="marker" stroke="#fff" stroke-dasharray="4 3"/>'
  const input=$('iteration')
  input.max=c.length-1
  input.value=input.max
  input.oninput=()=>{
    const [n,all,train,valid]=c[+input.value]
    $('marker').setAttribute('d','M'+x(n)+' 20V258')
    $('reading').textContent='Step '+n+'   ·   All '+fmt(all)+'   ·   Fold training '+fmt(train)+'   ·   Validation '+fmt(valid)
  }
  input.oninput()
  chart.onclick=e=>{
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(chart.getScreenCTM().inverse())
    input.value=c.reduce((j,a,i)=>Math.abs(x(a[0])-point.x)<Math.abs(x(c[j][0])-point.x)?i:j,0)
    input.oninput()
  }
  if(data.regularization)table('sweep',['L2','Train','Five-fold','CV accuracy','Later loss','Later correct','Adaptive loss'],data.regularization.rows.map(r=>({
    selected:r.l2===data.l2,cells:[r.l2,fmt(r.train),fmt(r.cv),percent(r.hits/(5*data.regularization.rankings)),fmt(r.forward),r.correct+' / '+5*r.sets,fmt(r.adaptive)]
  })))
  if(data.experiment){
    const {step,rankings,rows}=data.experiment
    $('comparison').textContent='Sweep through step '+step+' · '+rankings+' ranked sets. Later-ballot replay covers '+rows[0].forwardN+' ranked sets starting at step 775. Larger L2 means more shrinkage.'
    table('bench',['Head','L2','Train loss','CV loss','CV accuracy','Later loss','Later accuracy'],rows.map(r=>({
      selected:r.name==='linear'&&r.l2===1,cells:[r.name,r.l2,fmt(r.train),fmt(r.valid),percent(r.accuracy),fmt(r.forward),percent(r.laterAcc)]
    })))
    const r=rows.find(r=>r.scaled)
    $('calibration').textContent='Multiplying the earlier linear scores by 1.5 leaves rankings unchanged. It changes later-ballot loss from '+fmt(r.forward)+' to '+fmt(r.scaled.later)+'. Score confidence explains part of the difference.'
  }else $('capacity').hidden=true
  const f=data.families
  table('families',['Step','All mapped','Mixed','No maps','Within mapped pairs','Mapped wins','Same checkpoint'],f.map(r=>({
    cells:[r.study?.startsWith("adaptive")?r.step+" adaptive":r.step,r.all,r.mixed,r.none,r.within,r.mappedWins+' / '+r.cross,r.sameSourceWins+' / '+r.sameSource]
  })))
  const sum=k=>f.reduce((a,r)=>a+r[k],0)
  $('familyNote').textContent='Among '+sum('ranked')+' ranked sets, '+sum('allRanked')+' contained four mapped images. '+sum('hyperOnly')+' were exclusively hyperbolic and '+sum('wallOnly')+' exclusively wallpaper. Mixed sets also contribute comparisons within a family.'
}

export function renderMLP({step,sets,rows}){
  const label=r=>r.width+(r.skip?' residual':' plain')
  const names=[...new Set(rows.map(label))]
  const history=name=>rows.filter(r=>label(r)===name)
  const best=names.map(name=>history(name).reduce((a,b)=>a.cv<b.cv?a:b))
  const winner=best.reduce((a,b)=>a.cv<b.cv?a:b)
  $('mlpSummary').textContent='Through step '+step+' · '+sets+' ranked sets. Lowest grouped validation loss came from '+label(winner)+' at update '+winner.t+'. Compare with the linear and quadratic results above. The final column shows validation loss after 120 updates.'
  table('mlpTable',['Units','Update','Train','Five-fold','Later','Later accuracy','Final five-fold'],best.map(r=>({
    selected:r===winner,cells:[label(r),r.t,fmt(r.train),fmt(r.cv),fmt(r.forward),percent(r.forwardAcc),fmt(history(label(r)).at(-1).cv)]
  })))
  const select=$('mlpSelect')
  for(const name of names)select.add(new Option(name,name))
  select.value=label(winner)
  select.onchange=()=>table('mlpCurve',['Update','Train','Five-fold','Later','Later SD across seeds'],history(select.value).map(r=>({
    selected:best.includes(r),cells:[r.t,fmt(r.train),fmt(r.cv),fmt(r.forward),fmt(r.forwardSD)]
  })))
  select.onchange()
}

export function renderGraphComparison({rows,rankings}){
  function draw(){
    const period=$('period').value
    const chosen=rows.filter(r=>r.reg===Number($('reg').value)&&(!r.share||r.share===Number($('share').value)))
    const n=chosen[0][period].sets
    $('graphNote').textContent='Frozen epoch 10 transformer · '+rankings+' cumulative rankings through adaptive 1525. Showing '+n+' ranked sets. Earlier tests cover steps 775, 1025, 1275 and 1525. The adaptive ballot matches on mapping family as well as style.'
    table('graphTable',['Graph input','Log loss','Δ loss','95% interval for Δ','Correct pairs','Favorites'],chosen.map(r=>{
      const s=r[period]
      return {selected:!r.share,cells:[r.share?r.name:'TIPS alone',fmt(s.loss),r.share?fmt(s.delta):'—',r.share?s.ci.map(x=>fmt(x)).join(' to '):'—',s.correct+' / '+5*n,s.favorites+' / '+n]}
    }))
  }
  for(const key of ['share','reg','period'])$(key).onchange=draw
  draw()
}
