const $=id=>document.getElementById(id)
const grid=$('grid'),viewer=$('view'),nav=document.querySelector('nav')
const api='http://'+location.hostname+':8796'
const prefix='atelier-explicit-v1:'
const source=id=>api+'/art/'+id+'.webp'
const pending=new Map(JSON.parse(localStorage.getItem(prefix+'pending')||'[]'))
let state,version,mode='all',current=0,selection=[],votes={},high=0,posting=false,opening=true
let allAnchor=Number(localStorage.getItem(prefix+'anchor')) || 1
let lastRange='',frame=0,reachTimer,sequence=0
history.scrollRestoration='manual'
$('size').value=localStorage.getItem(prefix+'size')||'160'
async function request(path,data){
  const options=data ? {method:'POST',body:JSON.stringify(data),keepalive:true} : {}
  const res=await fetch(api+path,{...options,cache:'no-store',signal:AbortSignal.timeout(8000)})
  if(!res.ok) throw Error('Review service '+res.status)
  return res.json()
}
function alertOffline(){
  $('alert').textContent='Review service offline · Retrying…'
  $('alert').hidden=false
  if(viewer.open)$('pos').textContent='Offline · votes queued'
}
function markReached(id){
  if(!state||mode!=='all'||document.hidden||id<=high)return
  high=id
  if(!reachTimer)reachTimer=setTimeout(syncReach,450)
}
async function syncReach(){
  reachTimer=null
  if(!state||high<=state.reached)return
  const reached=high
  try{
    await request('/update',{reached})
    state.reached=Math.max(state.reached,reached)
    counts()
  }catch{alertOffline()}
}
function counts(){
  if(!state)return
  const labels=Object.values(votes)
  $('all').querySelector('b').textContent=state.total.toLocaleString()
  $('yes').querySelector('b').textContent=labels.filter(v=>v===1).length
  $('no').querySelector('b').textContent=labels.filter(v=>v===-1).length
  const queued=state.total-Math.max(state.reached,high)
  const status=state.paused?'Paused':state.phase==='Disk space low'?state.phase:queued>=state.limit?'Ready':'Rendering'
  $('status').textContent=status+' · '+queued+' / '+state.limit+' ahead'
  $('pause').textContent=state.paused?'Resume':'Pause'
  $('saved').textContent=pending.size?'Saving…':'Votes saved locally'
  $('export').disabled=!!pending.size
  if(viewer.open)paintDetail()
}
function persist(){
  localStorage.setItem(prefix+'pending',JSON.stringify([...pending]))
}
async function sendVotes(){
  if(posting||!pending.size)return
  posting=true
  try{
    while(pending.size){
      const [id,vote]=pending.entries().next().value
      await request('/update',{id,vote})
      if(pending.get(id)===vote)pending.delete(id)
      persist()
      sequence++
    }
  }catch{alertOffline()}
  finally{posting=false;counts()}
}
function vote(id,v){
  if(!id||!state)return
  if(votes[id]===v)v=0
  if(v)votes[id]=v
  else delete votes[id]
  pending.set(id,v)
  persist()
  sequence++
  counts()
  if(!viewer.open&&mode!=='all')refreshSelection()
  else paintTile(id)
  sendVotes()
}
function paintTile(id){
  const tile=$('tile'+id)
  if(!tile)return
  tile.dataset.vote=votes[id]||0
  tile.querySelector('.up').setAttribute('aria-pressed',votes[id]===1)
  tile.querySelector('.down').setAttribute('aria-pressed',votes[id]===-1)
}
function card(id){
  const tile=document.createElement('article')
  tile.id='tile'+id
  const icon='<svg aria-hidden="true"><use href="#hand"></use></svg>'
  tile.innerHTML='<button class="open" aria-label="Inspect artwork '+id+'"><img width="900" height="900" alt="" decoding="async" src="'+source(id)+'"></button>'+
    '<div class="rail"><span>#'+id+'</span><button class="up" aria-label="Like '+id+'" title="Like">'+icon+'</button>'+
    '<button class="down" aria-label="Dislike '+id+'" title="Dislike">'+icon+'</button></div>'
  tile.querySelector('.open').onclick=()=>open(id)
  tile.querySelector('.up').onclick=()=>vote(id,1)
  tile.querySelector('.down').onclick=()=>vote(id,-1)
  return tile
}
function count(){return mode==='all'?state.total:selection.length}
function at(i){return mode==='all'?i+1:selection[i]}
function index(id){return mode==='all'?id-1:selection.indexOf(id)}
function geometry(){
  const cols=Math.max(1,Math.floor((grid.clientWidth+12)/(Number($('size').value)+12)))
  const row=(grid.clientWidth+12)/cols-12+38
  return {cols,row,start:grid.getBoundingClientRect().top+scrollY}
}
// Keep the DOM and decoded images bounded even after thousands of draws.
function layout(){
  frame=0
  if(!state)return
  const {cols,row,start}=geometry(),n=count(),rows=Math.ceil(n/cols)
  const top=Math.max(0,scrollY+nav.offsetHeight-start)
  const bottom=Math.max(0,scrollY+innerHeight-start)
  const first=Math.min(rows,Math.max(0,Math.floor(top/row)-2))
  const end=Math.min(rows,Math.ceil(bottom/row)+2)
  const key=[mode,cols,row,first,end,Math.min(n,end*cols)].join('/')
  grid.style.gridTemplateColumns='repeat('+cols+',minmax(0,1fr))'
  grid.style.height=(rows*row)+'px'
  grid.style.paddingTop=(first*row)+'px'
  if(lastRange!==key){
    const cards=[]
    for(let i=first*cols;i<Math.min(n,end*cols);i++){
      const id=at(i)
      cards.push($('tile'+id)||card(id))
    }
    grid.replaceChildren(...cards)
    for(const tile of cards)paintTile(Number(tile.id.slice(4)))
    lastRange=key
  }
  if(!viewer.open&&!opening&&mode==='all'&&n){
    allAnchor=Math.min(n,Math.floor(top/row)*cols+1)
    localStorage.setItem(prefix+'anchor',String(allAnchor))
    markReached(Math.min(n,Math.max(0,Math.floor(bottom/row+.4))*cols))
  }
  $('message').textContent=n?'':mode==='all'?'Preparing the first native renders…':'No '+(mode==='yes'?'liked':'disliked')+' artworks yet.'
}
function schedule(){if(!frame)frame=requestAnimationFrame(layout)}
function jump(id){
  const {start,cols,row}=geometry()
  scrollTo(0,id<=1?0:start+Math.floor((id-1)/cols)*row-nav.offsetHeight-5)
  layout()
}
function refreshSelection(){
  selection=mode==='all'?[]:Object.keys(votes).map(Number).filter(id=>votes[id]===(mode==='yes'?1:-1))
  lastRange=''
  layout()
}
for(const tab of ['all','yes','no'])$(tab).onclick=()=>{
  if(!state||mode===tab)return
  mode=tab
  for(const key of ['all','yes','no'])$(key).setAttribute('aria-pressed',key===tab)
  const anchor=mode==='all'?allAnchor:1
  opening=true
  refreshSelection()
  opening=false
  jump(anchor)
}
function paintDetail(){
  const i=index(current)
  $('pos').textContent='#'+current+(pending.size?' · Saving…':votes[current]===1?' · Liked':votes[current]===-1?' · Disliked':' · Unlabeled')
  $('like').setAttribute('aria-pressed',votes[current]===1)
  $('dislike').setAttribute('aria-pressed',votes[current]===-1)
  $('prev').disabled=i<=0
  $('next').disabled=i+1>=count()
}
const ahead=new Image()
function open(id){
  if(!id||id>state.total)return
  current=id
  $('stage').classList.remove('zoom')
  $('full').src=source(id)
  $('full').alt='Artwork '+id
  if(!viewer.open)viewer.showModal()
  paintDetail()
  markReached(current)
  if(index(id)+1<count())ahead.src=source(at(index(id)+1))
}
function move(by){
  const i=index(current)+by
  if(i>=0&&i<count())open(at(i))
}
$('prev').onclick=()=>move(-1)
$('next').onclick=()=>move(1)
$('like').onclick=()=>vote(current,1)
$('dislike').onclick=()=>vote(current,-1)
$('close').onclick=()=>viewer.close()
$('full').onclick=()=>$('stage').classList.toggle('zoom')
viewer.onclick=e=>{if(e.target===viewer)viewer.close()}
viewer.onclose=()=>{
  const pos=index(current)
  if(mode!=='all')refreshSelection()
  layout()
  const tile=$('tile'+current)
  if(!tile&&pos>=0)jump(pos+1)
  else if(tile){
    const rect=tile.getBoundingClientRect()
    if(rect.top<nav.offsetHeight||rect.bottom>innerHeight)tile.scrollIntoView({block:'center'})
  }
  current=0
}
viewer.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  const k=e.key.toLowerCase()
  if(['x','d','0','arrowright','arrowleft',' '].includes(k)){
    e.preventDefault()
    if(k==='arrowright'||k===' ')move(1)
    else if(k==='arrowleft')move(-1)
    else if(!e.repeat)vote(current,k==='x'?1:k==='d'?-1:0)
  }
}
$('top').onclick=()=>scrollTo(0,0)
$('size').onchange=()=>{
  const id=mode==='all'?allAnchor:1
  localStorage.setItem(prefix+'size',$('size').value)
  layout()
  jump(id)
}
$('pause').onclick=async()=>{
  if(!state)return
  try{await request('/update',{paused:!state.paused});await poll()}catch{alertOffline()}
}
$('export').onclick=async()=>{
  try{
    const ballot=await request('/export')
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(ballot)],{type:'application/json'}))
    link.download='atelier-v'+ballot.revision+'-votes-'+ballot.labels.length+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),3000)
  }catch{alertOffline()}
}
let polling=false
async function poll(){
  if(polling)return
  polling=true
  const seq=sequence
  try{
    const data=await request(version==null?'/state':'/state?v='+version)
    if(data.study!=='atelier-explicit-v1')throw Error('Different study')
    state=data
    if(data.votes&&seq===sequence){
      votes=data.votes
      version=data.version
      for(const [id,v] of pending){if(v)votes[id]=v;else delete votes[id]}
      if(!viewer.open&&mode!=='all')refreshSelection()
      for(const tile of grid.children)paintTile(Number(tile.id.slice(4)))
    }
    $('alert').hidden=true
    $('version').textContent='Atelier  /  Generator v'+data.revision
    counts()
    if(opening&&state.total){
      layout()
      opening=false
      jump(Math.min(allAnchor,state.total))
    }else layout()
    if(pending.size)sendVotes()
    if(!reachTimer&&high>state.reached)syncReach()
  }catch(error){alertOffline();console.error(error)}
  finally{polling=false}
}
addEventListener('scroll',schedule,{passive:true})
addEventListener('resize',schedule)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()})
poll()
setInterval(poll,3000)
