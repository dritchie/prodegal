const $=selector=>document.querySelector(selector)
const study='prodegal-ordinal-v3'
const labels=['Poor','Mediocre','Good','Excellent']
const status=text=>$('#status').textContent=text
let groups,ready=false,version=0,canSave=true
let state={index:0,answers:{}}

function save(){
  try{
    localStorage.setItem(study,JSON.stringify(state))
    canSave=true
  }catch{canSave=false}
  updateStatus()
}
function updateStatus(){
  if(!canSave)return status('Storage unavailable. Export before leaving.')
  const complete=Object.values(state.answers).filter(a=>a.submitted).length
  status(complete+' of '+groups.length+' submitted · Saved locally')
  $('progress').value=complete
}
function current(){
  return state.answers[state.index]??={ratings:[null,null,null,null],reason:null,note:'',submitted:false}
}
const cards=Array.from({length:4},(_,i)=>{
  const card=document.createElement('article')
  const img=new Image()
  img.alt='Artwork '+(i+1)
  const choices=document.createElement('div')
  choices.className='choices'
  choices.setAttribute('role','group')
  choices.setAttribute('aria-label','Rate artwork '+(i+1))
  labels.forEach((label,j)=>{
    const button=document.createElement('button')
    button.textContent=label
    button.onclick=()=>rate(i,j+1)
    choices.append(button)
  })
  card.append(img,choices)
  $('#grid').append(card)
  return {card,img,choices}
})
function update(){
  const {ratings,reason}=current()
  const focus=ratings.indexOf(null)
  cards.forEach(({card,choices},i)=>{
    card.classList.toggle('current',i===focus)
    Array.from(choices.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(ratings[i]===j+1)))
  })
  for(const b of document.querySelectorAll('[data-reason]')){
    b.setAttribute('aria-pressed',String(b.dataset.reason===reason))
    b.disabled=!ready
  }
  $('#next').disabled=!ready||focus!==-1
  $('#next').textContent=(state.index===groups.length-1?'Finish':'Next')+' ↵'
  $('#previous').disabled=state.index===0
}
function rate(i,value){
  if(!ready||i<0)return
  const answer=current()
  answer.ratings[i]=value
  answer.reason=null
  answer.submitted=false
  save()
  update()
}
async function show(){
  const token=++version
  ready=false
  const g=groups[state.index]
  $('#complete').hidden=!!g
  $('#layout').hidden=!g
  $('#count').textContent=g?'Set '+(state.index+1)+' / '+groups.length:'Finished'
  updateStatus()
  if(!g)return
  $('#notes').hidden=!g.prompt
  $('#note').value=current().note
  $('#grid').style.visibility='hidden'
  update()
  try{
    await Promise.all(cards.map(async({img},i)=>{
      img.src='study03/'+g.images[i]+'.webp'
      await img.decode()
    }))
    if(token!==version)return
    $('#grid').style.visibility='visible'
    ready=true
    update()
  }catch{
    if(token===version)status('Could not load this set. Reload to retry.')
  }
}
function advance(reason=null){
  if(!ready||(!reason&&$('#next').disabled))return
  const answer=current()
  if(reason){
    answer.ratings.fill(null)
    answer.reason=reason
  }
  answer.submitted=true
  state.index++
  save()
  show()
}
function previous(){
  if(!state.index)return
  state.index--
  save()
  show()
}
$('#previous').onclick=$('#review').onclick=previous
$('#next').onclick=()=>advance()
$('#note').oninput=e=>{
  current().note=e.target.value
  save()
}
for(const b of document.querySelectorAll('[data-reason]'))b.onclick=()=>advance(b.dataset.reason)
document.onkeydown=e=>{
  if(!ready||e.metaKey||e.ctrlKey||e.altKey||e.target.matches('textarea,input'))return
  if(/^[1-4]$/.test(e.key)){
    e.preventDefault()
    if(!e.repeat)rate(current().ratings.indexOf(null),Number(e.key))
  }else if(e.key==='Enter'&&!e.target.matches('summary,a,footer button')){
    e.preventDefault()
    if(!e.repeat)advance()
  }
}
$('#export').onclick=()=>{
  const votes=groups.flatMap((g,i)=>{
    const a=state.answers[i]
    if(!a||(!a.submitted&&!a.note&&a.ratings.every(x=>x===null)))return []
    return [{group:i+1,...g,...a}]
  })
  const data={study,labels,votes}
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  a.download='artwork-ratings-v3-'+votes.filter(v=>v.submitted).length+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
try{
  groups=await fetch('study-v3.json').then(r=>r.json())
  try{
    const existing=localStorage.getItem(study)
    if(existing)state=JSON.parse(existing)
  }catch{canSave=false}
  $('#export').disabled=false
  await show()
}catch{status('Cannot open this study. Reload to retry.')}
