const $=selector=>document.querySelector(selector)
const requested=Number(new URLSearchParams(location.search).get('study'))
const round=new URLSearchParams(location.search).get("round")
const blind=/^(?:blind|adaptive|keeper)[1-9][0-9]*$/.test(round)
const fresh=round==='fresh00'
const corrective=round==='corrective1250'||round==='balanced1250'||round==='allkeep1250'||round==='dual250'||round==='dual500'||round==='dual750'
const online=fresh||blind||corrective||/^[0-9]$/.test(round)
const roundId=fresh||blind||corrective?round:'0'+round
const revision=online?8:[1,3,4,5,6,7].includes(requested)?requested:2
if(revision>=3){
  document.title='Artwork comparisons · Study 0'+revision
  $('#label').textContent='Artwork study / 0'+revision
  $('#other').href='?study='+(revision-1)
  $('#other').textContent='Study 0'+(revision-1)
  $('#equal').hidden=false
  $('[data-reason=similar]').firstChild.textContent='Look almost identical '
  $('#tips').textContent='Choose Equally appealing if you see differences but have no preference. Use Look almost identical for visual similarity, or None worth keeping if all four fall short.'
}
if(revision===1){
  document.title='Artwork review · Study 01'
  $('#label').textContent='Artwork study / 01'
  $('#other').href='?study=2'
  $('#other').textContent='Study 02'
}
if(online){
  document.title='Online preferences · Round '+round
  $('#label').textContent='Online preferences / Round '+round
  $('#other').href='/'
  $('#other').textContent='Gallery'
  $('#prompt + p').textContent='Pick the best, then the worst, even if none is a keeper. You’ll decide separately whether to keep your favorite.'
  $('[data-reason=reject]').firstChild.textContent='All poor, no preference '
  $('#tips').textContent='Rank any set where you see a meaningful difference. After Next, press Y or N to say whether you would keep the best. S skips only the keep question.'
  $('#question').textContent='Would you keep your favorite?'
}
if(fresh){document.title='Fresh start · Round 0'; $('#label').textContent='Fresh start / Round 0'}
if(blind){
  document.title='Blind comparison · Epoch 10 and step '+round.replace(/^\D+/, '')
  $('#label').textContent='Blind comparison / Epoch 10 and step '+round.replace(/^\D+/, '')
}
const originalStudy=online?'prodegal-online-round-'+roundId:'prodegal-best-worst-v'+revision
const groups=await fetch(online?'online-'+roundId+'/groups.json':'study-v'+revision+'.json').then(r=>r.json())
const tiered=fresh||groups[0]?.ranking==='tiers'
if(tiered && round?.startsWith('adaptive')){
  document.title='Artwork comparisons · Step '+round.slice(8)
  $('#label').textContent='Artwork comparisons / Step '+round.slice(8)
}
if(tiered && round?.startsWith('keeper')){
  document.title='Keeper exploration · Artwork comparisons'
  $('#label').textContent='Keeper exploration / '+groups.length+' sets'
}
if(tiered && corrective){
  document.title='Artwork comparisons · Keeper follow-up'
  $('#label').textContent='Keeper follow-up / '+groups.length+' sets'
}
const askAll=groups[0]?.keeperScope==='all'
const study=originalStudy+(tiered?'-tiers-v1':'')
$('progress').max=groups.length
if(revision===3)groups.forEach((g,i)=>{
  g.family='study03-'+(i+1)
  g.images=g.images.map(k=>'study03/'+k)
})
let votes=[],best=null,worst=null,ready=false,version=0
const status=text=>$('#status').textContent=text
try{
  votes=JSON.parse(localStorage.getItem(study)??'[]')
}catch{status('Storage unavailable. Export before leaving.')}
function save(){
  try{
    localStorage.setItem(study,JSON.stringify(votes))
    status('Saved in this browser')
  }catch{status('Couldn’t save locally. Export before leaving.')}
}

const letters='ABCD'
let tiers=[],active=0,keepers=[]
const rows=[]
if(tiered){
  $('#grid').classList.add('tiers')
  $('#prompt + p').textContent='1 is best. Give equally appealing images the same number. Use only the tiers you need.'
  $('#prompt').parentElement.insertAdjacentHTML('beforeend','<div id="order" aria-live="polite"></div>')
  $('#equal').firstChild.textContent='Tie all four '
  $('#alternatives small').textContent='Tie all four, or move on without a ranking.'
  $('details p').textContent='Press 1–4 to rank the highlighted artwork. Click an image to revisit it, or use its numbered buttons. J submits. I inspects. Use ← and → in detail view. Backspace reopens the last set.'
  $('#tips').textContent='Tiers are relative to this set. For example, 1 1 2 2 means A and B tie above C and D. E fills an all-equal ranking. You can answer the keeper question separately for each top image.'
}
if(askAll){
  $('#label').textContent='Artwork comparisons / '+groups.length+' sets'
  $('#prompt + p').textContent='1 is best. Ties are fine. Press J to decide which of the four you would keep.'
  $('#tips').textContent='Rate A through D independently after ranking. Y keeps the image, N passes and S leaves it unanswered. You can keep any number, including none.'
  $('#keep img').alt='Artwork under review'
  $('#keep p').textContent='Decide independently of the tier. Skip leaves this answer blank.'
  $('#keep img').style.cursor='zoom-in'
  $('#keep img').onclick=()=>inspect(keepers.length)
  const detail=document.createElement('button')
  detail.className='back'
  detail.textContent='Inspect details (I)'
  detail.onclick=()=>inspect(keepers.length)
  $('#keep').append(detail)
  $('[data-reason=reject]').hidden=true
}
function assign(i,value){
  if(!ready)return
  tiers[i]=value
  active=i
  for(let n=1;n<=4;n++){
    const next=(i+n)%4
    if(!tiers[next]){active=next;break}
  }
  update()
}
function updateTiers(){
  const complete=tiers.every(Boolean)
  buttons.forEach((b,i)=>{
    b.parentElement.classList.toggle('active',i===active)
    const label=letters[i]+(tiers[i]?' · Tier '+tiers[i]:'')
    b.lastElementChild.textContent=label
    b.setAttribute('aria-label','Artwork '+label)
    b.setAttribute('aria-pressed',String(i===active))
    rows[i].forEach((button,j)=>button.setAttribute('aria-pressed',String(tiers[i]===j+1)))
  })
  $('#prompt').textContent=complete?'Review your tiers':'Rank artwork '+letters[active]
  $('#order').textContent=complete?[...new Set(tiers)].sort().map(t=>[...letters].filter((_,i)=>tiers[i]===t).join(' = ')).join('  >  '):'Press 1–4 for '+letters[active]
  $('#next').disabled=!ready||!complete
  $('#clear').disabled=!tiers.some(Boolean)
}
const buttons=Array.from({length:4},(_,i)=>{
  const b=document.createElement('button')
  b.innerHTML='<img alt=""><span class="badge"></span>'
  if(tiered){
    const tile=document.createElement('div'),row=document.createElement('div')
    tile.className='tile'
    row.className='tierRow'
    b.onclick=()=>{active=i;update()}
    rows.push([1,2,3,4].map(value=>{
      const option=document.createElement('button')
      option.textContent=value
      option.setAttribute('aria-label',letters[i]+' tier '+value)
      option.onclick=()=>assign(i,value)
      row.append(option)
      return option
    }))
    tile.append(b,row)
    $('#grid').append(tile)
  }else{
    b.onclick=()=>select(i)
    $('#grid').append(b)
  }
  return b
})
function update(){
  if(tiered)return updateTiers()
  buttons.forEach((b,i)=>{
    const mark=i===best?'best':i===worst?'worst':''
    if(mark)b.dataset.mark=mark
    else delete b.dataset.mark
    const label=(i+1)+(mark?' · '+(mark==='best'?'Best':'Worst'):'')
    b.lastElementChild.textContent=label
    b.setAttribute('aria-label','Artwork '+label)
    b.setAttribute('aria-pressed',String(!!mark))
  })
  $('#prompt').textContent=best===null?'Choose the best':worst===null?'Choose the worst':'Ready to submit?'
  $('#next').disabled=!ready||best===null||worst===null
  $('#clear').disabled=best===null&&worst===null
}
function select(i){
  if(!ready)return
  if(i===best)best=null
  else if(i===worst)worst=null
  else if(best===null)best=i
  else worst=i
  update()
}
async function show(note="",previous=null){
  tiers=previous?.tiers?.slice()??Array(4).fill(null)
  active=0
  keepers=[]
  const id=++version,group=groups[votes.length]
  ready=false
  best=worst=null
  update()
  $('#count').textContent=votes.length+' / '+groups.length+' reviewed'
  $('progress').value=votes.length
  $('#undo').disabled=!votes.length
  $('#layout').hidden=!group
  $('#done').hidden=!!group
  if(!group)return
  $('#notes').hidden=!group.prompt
  $('#note').value=note
  $('#grid').style.visibility='hidden'
  try{
    await Promise.all(buttons.map(async(b,i)=>{
      const img=b.firstElementChild
      const key=group.images[i]
      img.src=(group.detail?key.replace('/','/detail/'):key)+'.webp'
      await img.decode()
      if(group.resolution && (img.naturalWidth!==group.resolution || img.naturalHeight!==group.resolution))throw Error("Incorrect review resolution")
    }))
    if(id!==version)return
    $('#grid').style.visibility='visible'
    $('#enlarge').hidden=!group.detail
    ready=true
    update()
  }catch{
    if(id===version)status('A preview could not load. Reload to retry.')
  }
}
const inspector=$('#inspect')
let inspected=0
function zoom(native){
  inspector.classList.toggle('native',native)
  $('#zoom').textContent=native?'Fit':'Actual size'
  $('#zoom').setAttribute('aria-pressed',String(native))
  const box=$('#inspect .viewport')
  box.scrollTo((box.scrollWidth-box.clientWidth)/2,(box.scrollHeight-box.clientHeight)/2)
}
$('#zoom').onclick=$('#inspect img').onclick=()=>zoom(!inspector.classList.contains('native'))
inspector.onclose=()=>zoom(false)
function inspect(i){
  if(!ready)return
  inspected=(i+4)%4
  $('#inspect img').src=buttons[inspected].firstElementChild.src
  $('#position').textContent=(inspected+1)+' / 4 · '+buttons[inspected].firstElementChild.naturalWidth+' px'
  if(!inspector.open)inspector.showModal()
}
$('#enlarge').onclick=()=>inspect(tiered?active:best??0)
$('#prevImage').onclick=()=>inspect(inspected-1)
$('#nextImage').onclick=()=>inspect(inspected+1)
$('#closeImage').onclick=()=>inspector.close()
const keep=$('#keep')
keep.querySelector('.back').onclick=()=>{keepers=[];keep.close()}
keep.oncancel=()=>{keepers=[]}
for(const b of keep.querySelectorAll('[data-answer]'))b.onclick=()=>{
  keep.close()
  submit(null,b.dataset.answer)
}
function submit(reason,answer){
  if(!ready||(!reason&&$('#next').disabled))return
  const {images,family,split}=groups[votes.length]
  const extra=revision>=3?{group:votes.length+1,kind:groups[votes.length].kind,note:$('#note').value.trim()}:{}
  if(tiered){
    if(reason==='equal'){tiers.fill(1);update();return}
    const top=reason||!groups[votes.length].askKeep?[]:[0,1,2,3].filter(i=>askAll||tiers[i]===Math.min(...tiers))
    if(answer)keepers.push({image:images[top[keepers.length]],keep:answer==='skip'?null:answer==='yes'})
    if(keepers.length<top.length){
      const i=top[keepers.length]
      keep.querySelector('img').src=buttons[i].firstElementChild.src
      $('#question').textContent='Would you keep artwork '+letters[i]+'?' + (askAll?' · '+(i+1)+'/4':'')
      keep.showModal()
      keep.querySelector('.back').focus()
      return
    }
    votes.push({...extra,family,images,reason,tiers:reason?null:tiers.slice(),keepers})
    save()
    show()
    return
  }
  if(revision===7||online){
    const ask=!reason&&groups[votes.length].askKeep
    if(ask&&!answer){
      keep.querySelector('img').src=buttons[best].firstElementChild.src
      keep.showModal()
      keep.querySelector('.back').focus()
      return
    }
    extra.keepAsked=!!ask
    extra.keep=answer==='yes'?true:answer==='no'?false:null
  }
  votes.push({...extra,family,images,split,reason,best:reason?null:images[best],worst:reason?null:images[worst]})
  save()
  show()
}
$('#next').onclick=()=>submit(null)
$('#clear').onclick=()=>{best=worst=null;tiers.fill(null);active=0;update()}
$('#undo').onclick=()=>{const last=votes.pop();save();show(last?.note,last)}
for(const b of document.querySelectorAll('[data-reason]'))b.onclick=()=>submit(b.dataset.reason)
document.onkeydown=e=>{
  if(e.target.matches?.('textarea,input,select')||e.target.isContentEditable||e.isComposing||e.metaKey||e.altKey||e.ctrlKey)return
  const key=e.key.toLowerCase()
  if(inspector.open){
    if(key==='i'&&!e.repeat)inspector.close()
    if(e.key==='ArrowRight')inspect(inspected+1)
    if(e.key==='ArrowLeft')inspect(inspected-1)
    return
  }
  if(keep.open){
    if(askAll&&key==='i'&&!e.repeat){e.preventDefault();inspect(keepers.length);return}
    const answer={y:'yes',n:'no',s:'skip'}[key]
    if(answer&&!e.repeat){
      e.preventDefault()
      keep.querySelector('[data-answer='+answer+']').click()
    }
    return
  }
  if(key==='j'||key==='i'){
    e.preventDefault()
    if(e.repeat||!ready)return
    if(key==='j')$('#next').click()
    else if(!$('#enlarge').hidden)$('#enlarge').click()
    return
  }
  const reason={e:revision>=3?'equal':null,t:'similar',d:'mismatch',n:'reject',s:'skip'}[key]
  if(askAll&&reason==='reject')return
  if(!reason&&!['1','2','3','4','Backspace'].includes(e.key))return
  e.preventDefault()
  if(e.repeat)return
  if(reason)submit(reason)
  else if(e.key==='Backspace')$('#undo').click()
  else if(tiered)assign(active,Number(e.key))
  else select(Number(e.key)-1)
}
$('#export').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({study,votes},null,2)],{type:'application/json'}))
  a.download=online?'artwork-round-'+roundId+(tiered?'-tiers-':'-')+votes.length+'.json':'artwork-review-v'+revision+'-'+votes.length+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
show()
