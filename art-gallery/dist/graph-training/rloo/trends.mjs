const $=x=>document.querySelector(x)
const step=Number(new URLSearchParams(location.search).get('step'))||1525
const dual=new URLSearchParams(location.search).get('run')==='dual'
const floor=new URLSearchParams(location.search).get('run')==='floor'
const id=floor?'-floor'+step:step
const keeper=floor||new URLSearchParams(location.search).get('run')==='keeper'
const dir=keeper?'keeper-e10/live/trends'+id+'/':dual?'dual'+step+'/trends/':'trends/'+step+'/'
const {groups,rows,replica,texture}=await fetch(dir+'data.json',{cache:'no-store'}).then(r=>r.json())
if(keeper)document.querySelector('#method').textContent='The same frozen keeper classifier scores both policies at rollout resolution. Scores are probabilities. The extremes each contain 40 draws.'
if(dual)document.querySelector('#method').textContent='The frozen ranking head combines normalized TIPS and SigLIP2 patch means. Both checkpoints use the same head.'
$('h1').textContent+=' · Step '+step
$('#intro').textContent=rows.length+' fresh renders ranked by the aesthetic head used for training. Select any image to inspect its graph. Use the arrow keys to compare adjacent ranks.'
$('#keeper1250').hidden=!(keeper&&!floor&&step===1250)
$('#keeper2500').hidden=!(keeper&&step===2500)
$('#keeper1000').hidden=!(keeper&&step===1000)
$('#keeper750').hidden=!(keeper&&step===750)
$('#keeper500').hidden=!(keeper&&step===500)
$('#keeper250').hidden=!(keeper&&step===250)
$('#notes').hidden=step!==1525
$('#notes1775').hidden=step!==1775
if(rows.some(r=>r.vote)){
 $('#votes').href=dual?'dual'+step+'-results.html':'blind'+step+'.html'
 $('#votes').hidden=false
 if(keeper)$('#votes').href='keeper-e10/blind250.html?step='+step+(floor?'&run=floor':'')
 if(floor){
  $('h1').textContent='Floor DPP · Step '+step
  $('#keeper1250').hidden=false
  $('#keeper1250').innerHTML=step===3620?`<p><b>53 of 380 Floor draws kept vs 36 of 380 pretrained.</b> The difference was +4.47 percentage points (95% interval −0.12 to +9.09). The frozen Floor 1750 MoE predicted 48.7 and 21.6. You kept 24 of its highest 40 trained draws and none of the lowest 40.</p><p>At step 1750 you kept 59 of 381 vs 27 of 381. The change across surveys is uncertain. Both relief operations occurred in 146 graphs, with 16 keepers. You kept 37 of the remaining 234. Grain appeared in 179 graphs and 25 keepers, almost exactly proportional.</p><p>Inspect high-scoring passes #570 and #314 alongside lower-scoring keepers #414 and #586. The first two have prominent metallic ridges. The latter two use quieter regions to separate forms.</p><a href="keeper-e10/audit.html?step=3620&run=floor">Independent audit and training comparison</a>`:step===1750?'<p><b>59 of 381 Floor draws kept vs 27 of 381 pretrained.</b> The classifier predicted 28.7 and 17.8. You kept 16 of its top 40 and none of its bottom 40. The table includes one extra Floor draw outside the balanced ballot.</p><p>Among rated graphs, you kept 28 of 127 with relief alone, 20 of 137 with both relief and cross relief, 3 of 30 with cross relief alone, and 8 of 87 with neither. Four of 38 disks were keepers. These are associations within this sample.</p><p>Across the three Floor ballots, average precision on trained draws rose by 0.040 on average when switching from the through-1000 linear classifier to through-2500 linear. The exploratory 95% paired bootstrap interval was +0.013 to +0.067 (5,000 resamples within rounds, equal weight per round).</p><a href="keeper-e10/audit.html?step=1750&run=floor">Independent audit and training comparison</a>':step===1500?'<p><b>57 of 382 kept vs 30 of 382 pretrained.</b> The through-1000 classifier predicted 26.7 and 14.6. The top 40 included 19 keepers and the bottom 40 had none.</p><p>Cross relief appeared in 169 of 382 rated graphs. You kept 26 with it (15.4%) and 31 without (14.6%). Five of 38 hyperbolic disks were keepers.</p><a href="keeper-e10/audit.html?step=1500&run=floor">Independent audit and training comparison</a>':'<p><b>34 of 381 kept vs 14 of 381 pretrained.</b> The through-1000 linear head predicted 24.7 and 14.8. The table includes every valid draw, including two trained draws outside the balanced ballot.</p><p>Of the 381 rated Floor images, you kept 5 of 33 disks and 29 of 348 others. You kept 19 of 223 with relief and 15 of 158 without. Ballot #261 scored just 0.19% and was a keeper.</p><a href="keeper-e10/audit.html?step=1250&run=floor">Independent audit and training comparison</a>'
 }
 if(keeper){
  $('#slice').length=4
  $('#slice').add(new Option('Passes','pass'))
  $('#intro').textContent+=' Vote numbers refer to the shuffled keeper review.'
 }
}else{
 $('#intro').textContent+=' Viewing these draws can reveal the source of images on the blind ballot.'
 $('#slice').length=3
}
const ops=Object.keys(groups[step].ops).sort()
for(const k of ops)$('#op').add(new Option(k,k))
rows.forEach((r,i)=>r.rank=i+1)
let showing=[],index=0,limit=40
let scoreText=(r,digits)=>keeper?(100*r.score).toFixed(2)+'%':r.score.toFixed(digits)
if(dual&&step===500){
 const {scores,setup,remember,format}=await import('./model-sort500.mjs')
 const nav=$('#slice').parentNode
 const label=document.createElement('label')
 label.innerHTML='Sort by <select id="model" style="max-width:100%"></select>'
 nav.prepend(label)
 const model=$('#model')
 setup(model)
 const original=new Map(rows.map(r=>[r.name,r.score]))
 function sortDraws(){
  const idx=scores.labels.indexOf(model.value)
  for(const r of rows)r.score=idx<0?original.get(r.name):scores.draws[r.name][idx]
  rows.sort((a,b)=>b.score-a.score)
  rows.forEach((r,i)=>r.rank=i+1)
  scoreText=(r,digits)=>idx<0?r.score.toFixed(digits):format(r.score,idx)
  $('#intro').textContent='383 unfiltered draws. '+(idx<0?'Raw scores from the training head.':'Keeper estimates use the full fit including step 500 votes. Some reviewed images may appear here.')+' The summary tables below use the original training head. Click any draw to inspect its graph.'
  $('#votes').href='dual500-results.html?model='+model.value+'#review'
  $('#votes').textContent='Step 500 votes'
 }
 model.onchange=()=>{remember(model);sortDraws();limit=40;render()}
 sortDraws()
}
function render(){
 const slice=$('#slice').value,op=$('#op').value
 showing=rows.filter(r=>{
  const vote=r.vote?.[1]
  return (slice==='all'||slice==='pass'&&vote==='Pass'||slice==='high'&&r.rank<=40||slice==='low'&&r.rank>rows.length-40||slice==='kept'&&vote==='Kept'||slice==='favorite'&&['Favorite','Kept'].includes(vote)||slice==='rejected'&&vote==='reject')&&(!op||op==='mapped'&&r.tiled||op==='other'&&!r.tiled||r.ops.includes(op))
 })
 if(slice==='low')showing.reverse()
 $('#count').textContent=showing.length+' draws · #1 is highest'
 $('main').replaceChildren(...showing.slice(0,limit).map((r,j)=>{
   const b=document.createElement('button')
   b.innerHTML='<img alt="" src="'+dir+r.name+'.webp"><b>#'+r.rank+'</b> · '+scoreText(r,2)+'<small>'+r.nodes+' nodes'+(r.vote?' · Set '+r.vote.join(' · '):'')+'</small>'
   b.onclick=()=>inspect(j)
   return b
 }))
 $('#more').hidden=limit>=showing.length
}
function inspect(j){
 index=(j+showing.length)%showing.length
 const r=showing[index]
 $('#label').textContent='#'+r.rank+' · '+scoreText(r,3)+' · '+r.nodes+' nodes'
 $('#preview').src=dir+r.name+'.webp'
 $('#caption').textContent=(keeper&&step>=1000?'Scored at 384 × 384.':'Scored at 192 × 192.')+(r.detail?' ': ' No larger render available.')
 if(r.detail){
  const a=document.createElement('a')
  a.href=keeper?'keeper-e10/live/blind'+id+'-v2/'+r.digest+'.webp':dir+'detail/'+r.name+'.webp'
  a.textContent=keeper?'Open 900 × 900 replay':'Open 768 × 768 replay'
  $('#caption').append(a)
 }
 $('pre').textContent=r.code
 if(!$('dialog').open)$('dialog').showModal()
}
$('#next').onclick=()=>inspect(index+1)
$('#back').onclick=()=>inspect(index-1)
$('#close').onclick=()=>$('dialog').close()
$('dialog').onkeydown=e=>{if(e.key==='ArrowRight')inspect(index+1);if(e.key==='ArrowLeft')inspect(index-1)}
$('#more').onclick=()=>{limit+=40;render()}
$('#op').onchange=$('#slice').onchange=()=>{limit=40;render()}
if(location.hash==='#low')$('#slice').value='low'
render()
const labels={n:'Draws',score:keeper?'Median keeper probability':'Raw aesthetic score',nodes:'Live nodes',depth:'Longest path',shapes:'Distinct wiring',multi:'Multiple layer nodes',shared:'Reused node',tiled:'Hyperbolic or wallpaper',both:'Hyperbolic and relief',stack:'Multiple maps',map_hyperbolic:'Hyperbolic',map_wallpaper:'Wallpaper',relief:'Relief',applyPalette:'Palette operation',composite:'Composite',fluid:'Fluid',reaction:'Reaction',branches:'Branches',light:'Mean luma',contrast:'Contrast',chroma:'Chroma',edge:'Luma gradient',active:'Active area',flat:'Flat',nn:'Neighbor distance'}
const columns=Object.keys(groups)
function table(keys){
 const names=['Sculptural','Painterly','Illustrative','Graphic','Atmospheric']
 return '<table><tr><th>Feature'+columns.map(k=>'<th>'+({'0':'Epoch 10',top:'Top 40',bottom:'Bottom 40'}[k]||k)).join('')+keys.map(k=>'<tr><td>'+(labels[k]||k)+columns.map(c=>{
  const g=groups[c],i=names.indexOf(k)
  const count=i>=0?g.styles[i]:['multi','shared','tiled','both','stack','flat'].includes(k)?g[k]:Object.hasOwn(labels,k)&&Object.hasOwn(g,k)?null:g.ops[k]||0
  return '<td>'+(count===null?Number(g[k].toFixed(3)):(100*count/g.n).toFixed(1)+'%')
 }).join('')).join('')+'</table>'
}
$('#metrics').innerHTML=table([...Object.keys(labels),'Sculptural','Painterly','Illustrative','Graphic','Atmospheric'])
$('#operations').innerHTML=table([...new Set(Object.values(groups).flatMap(g=>Object.keys(g.ops)))].sort())
if(replica)$('#replica').textContent='Independent evaluation draws with a hyperbolic or wallpaper map · '+replica.map(([n,total],i)=>['Overall','Top','Bottom'][i]+' '+n+' / '+total).join(' · ')

if(texture){
 const body=Object.entries(texture).map(([key,r])=>'<tr><td>'+(key==='0'?'Epoch 10':key)+'</td><td>'+(100*r.active).toFixed(1)+'%</td><td>'+(100*r.spread).toFixed(1)+'%</td>'+[r.change,r.texture,r.residual].map(x=>'<td>'+x.toFixed(3)+'</td>').join('')+'</tr>').join('')
 $('#metrics').insertAdjacentHTML('beforebegin',`<div id="texture"><h2>How much of the score change tracks texture?</h2>
 <p>A linear model fitted on epoch-10 draws estimates the shift associated with changes in active area, detail spread and luminance contrast. All columns use means. Score changes are relative to epoch 10 using the same frozen training head.</p>
 <article><table><tr><th>Checkpoint</th><th>Active area</th><th>Spread</th><th>Score change</th><th>Texture estimate</th><th>Remainder</th></tr>${body}</table></article>
 <p>Spread measures how evenly local contrast is distributed. These are associations. The remainder can include other biases and does not measure aesthetic progress.</p></div><h2>Image and graph statistics</h2>`)
}

const requestedDraw=new URLSearchParams(location.search).get('draw')
if(requestedDraw){
 if(!showing.some(r=>r.name===requestedDraw)){
  $('#slice').value='all'
  render()
 }
 const position=showing.findIndex(r=>r.name===requestedDraw)
 if(position>=0)inspect(position)
}
