const $=selector=>document.querySelector(selector)
const requested=Number(new URLSearchParams(location.search).get('study'))
const revision=[1,3,4,5,6,7].includes(requested)?requested:2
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
const study='prodegal-best-worst-v'+revision
const groups=await fetch('study-v'+revision+'.json').then(r=>r.json())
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

const buttons=Array.from({length:4},(_,i)=>{
  const b=document.createElement('button')
  b.innerHTML='<img alt=""><span class="badge"></span>'
  b.onclick=()=>select(i)
  $('#grid').append(b)
  return b
})
function update(){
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
async function show(note=""){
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
      img.src=group.images[i]+'.webp'
      await img.decode()
    }))
    if(id!==version)return
    $('#grid').style.visibility='visible'
    ready=true
    update()
  }catch{
    if(id===version)status('A preview could not load. Reload to retry.')
  }
}
const keep=$('#keep')
keep.querySelector('.back').onclick=()=>keep.close()
for(const b of keep.querySelectorAll('[data-answer]'))b.onclick=()=>{
  keep.close()
  submit(null,b.dataset.answer)
}
function submit(reason,answer){
  if(!ready||(!reason&&$('#next').disabled))return
  const {images,family,split}=groups[votes.length]
  const extra=revision>=3?{group:votes.length+1,kind:groups[votes.length].kind,note:$('#note').value.trim()}:{}
  if(revision===7){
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
$('#clear').onclick=()=>{best=worst=null;update()}
$('#undo').onclick=()=>{const last=votes.pop();save();show(last?.note)}
for(const b of document.querySelectorAll('[data-reason]'))b.onclick=()=>submit(b.dataset.reason)
document.onkeydown=e=>{
  if(e.target.matches("textarea")||e.metaKey||e.altKey||e.ctrlKey)return
  if(keep.open){
    const answer={y:'yes',n:'no',s:'skip'}[e.key.toLowerCase()]
    if(answer&&!e.repeat){
      e.preventDefault()
      keep.querySelector('[data-answer='+answer+']').click()
    }
    return
  }
  const reason={e:revision>=3?'equal':null,t:'similar',d:'mismatch',n:'reject',s:'skip'}[e.key.toLowerCase()]
  if(!reason&&!['1','2','3','4','Enter','Backspace'].includes(e.key))return
  if(e.key==='Enter'&&e.target.matches('summary,footer button')&&e.target.matches(':focus-visible'))return
  e.preventDefault()
  if(e.repeat)return
  if(reason)submit(reason)
  else if(e.key==='Backspace')$('#undo').click()
  else if(e.key==='Enter')submit(null)
  else select(Number(e.key)-1)
}
$('#export').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({study,votes},null,2)],{type:'application/json'}))
  a.download='artwork-review-v'+revision+'-'+votes.length+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
show()
