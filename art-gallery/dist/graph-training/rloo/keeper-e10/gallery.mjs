const $=id=>document.getElementById(id)
const review=new URLSearchParams(location.search).get('review')
const roundId=review==='active3'?3:review==='active2'?2:1
const second=roundId>1
const active=second||review==='active'
const complete=()=>active&&items.length===5000
const grammar=active||review==='grammar'
const endpoint=active?'http://localhost:'+(8790+roundId)+'/':grammar?'http://localhost:8789/':'http://localhost:8787/'
let restored=false
const kernels=review==="-direct6000"
const direct=kernels||review==="-direct1750-3620"
const blind=direct||/^-floor(1250|1500|1750|3620)$/.test(review)||/^[1-9][0-9]*$/.test(review)
const study=active?'grammar-active-v'+roundId:grammar?'grammar-keepers-v1':blind?'keeper-blind'+review+'-v2':'epoch10-keepers-v1'
const stored=JSON.parse(localStorage.getItem(study)||'{}')
let returnY=0,restore=true,only=false,paused=!!stored.paused,busy=false,locked=false,waiting=false,training='idle'
let items=[],current=null,version=0,online=false,shownReport=false
const viewed=new Set(stored.viewed),kept=new Set(stored.keepers)
const save=()=>{
 try{localStorage.setItem(study,JSON.stringify({viewed:[...viewed],keepers:[...kept],paused,size:$('size').value}))}
 catch{$('message').textContent='Browser storage unavailable. Export a backup before leaving.'}
}
const post=async(path,data)=>{
 const response=await fetch(endpoint+path,{method:'POST',body:JSON.stringify(data),signal:AbortSignal.timeout(12000)})
 const result=await response.json()
 if(!response.ok)throw Error(result.message)
 return result
}
const source=(id,small=false)=>active?(review+'-live/')+id+'.webp':grammar?'grammar-live/'+id+'.webp':blind?'live/blind'+review+'-v2/'+items[id].file+'.webp':'live/'+id+(small?'-s':'')+'.webp'
let resumeAt=0,continuing=false
const pool=()=>only?items.filter(r=>kept.has(r.id)):continuing?items.slice(resumeAt):items
const viewer=$('viewer')
history.scrollRestoration='manual'
const scrollKey=study+'-scroll'
function demand(){
 const grid=$('grid'),sample=grid.firstElementChild
 const gap=parseFloat(getComputedStyle(grid).columnGap)
 const width=sample?.offsetWidth||Number($('size').value)
 const cols=Math.max(1,Math.floor((grid.clientWidth+gap+1)/(width+gap)))
 const rows=Math.ceil((innerHeight-grid.getBoundingClientRect().top)/(width+gap))
 const end=viewer.open?items.findIndex(r=>r.id===current)+1:cols*Math.max(rows,1)
 return end+Math.max(24,cols*3)
}
let timer
function moved(){
 clearTimeout(timer)
 timer=setTimeout(()=>{
  if(!only&&!viewer.open&&!restore)sessionStorage.setItem(scrollKey,String(scrollY))
  if(!grammar&&!only&&!paused&&!locked&&items.length<demand())poll()
 },120)
}
addEventListener('scroll',moved,{passive:true})
addEventListener('resize',moved)
$('top').onclick=()=>scrollTo(0,0)
function counts(){
 $('counts').innerHTML='<b>'+kept.size+' kept</b> · '+viewed.size+(active?' / 5,000 viewed':' viewed')
 $('download').disabled=!viewed.size||!items.length
 if(blind){
  $('status').textContent=((kernels?1500:items.length)-viewed.size)+' remaining'
  $('nextUnseen').disabled=items.length===viewed.size
 }
 $('evaluate').disabled=!online||locked&&training!=='failed'
}
function seen(id){
 if(locked||viewed.has(id)||(grammar&&document.hidden))return
 viewed.add(id);save();counts()
}
const timers=new Map()
const observer=new IntersectionObserver(entries=>{
 for(const e of entries){
  const img=e.target
  clearTimeout(timers.get(img));timers.delete(img)
  if(e.intersectionRatio<.6)continue
  timers.set(img,setTimeout(()=>{
   if(img.isConnected&&img.naturalWidth&&!document.hidden&&!document.querySelector('dialog[open]'))seen(Number(img.dataset.id))
  },500))
 }
},{threshold:[0,.6,1]})
function recheck(){
 observer.disconnect()
 for(const t of timers.values())clearTimeout(t)
 timers.clear()
 for(const img of document.querySelectorAll('.open img'))if(img.naturalWidth)observer.observe(img)
}
function decorate(tile,id){
 const on=kept.has(id)
 tile.classList.toggle('kept',on)
 const star=tile.querySelector('.star')
 star.textContent=on?'★':'☆';star.setAttribute('aria-pressed',on);star.disabled=locked
}
function toggle(id){
 if(locked)return
 seen(id)
 if(kept.has(id))kept.delete(id);else kept.add(id)
 const tile=$('tile'+id)
 if(tile)decorate(tile,id)
 save();counts()
 if(viewer.open)controls()
 else if(only)paint(true)
}
function tile(r){
 const box=document.createElement('div')
 box.className='tile';box.id='tile'+r.id
 box.innerHTML='<button class="open"><img alt="Inspect draw '+(r.id+1)+'" data-id="'+r.id+'"></button><button class="star" aria-label="Keep draw '+(r.id+1)+'"></button>'
 const img=box.querySelector('img')
 img.loading='lazy';img.decoding='async'
 img.onload=()=>{if(img.isConnected)observer.observe(img)}
 img.src=source(r.id,true)
 box.firstChild.onclick=()=>inspect(r.id)
 box.lastChild.onclick=()=>toggle(r.id)
 decorate(box,r.id)
 return box
}
function paint(reset=false){
 const a=pool()
 const grid=$('grid')
 if(reset){grid.replaceChildren();recheck()}
 const n=grid.children.length
 if(n<a.length){
  const frag=document.createDocumentFragment()
  for(const row of a.slice(n))frag.append(tile(row))
  grid.append(frag)
 }
 if(restore&&items.length){
  restore=false
  const y=Number(sessionStorage.getItem(scrollKey))
  if(continuing)scrollTo(0,0)
  else if(grammar&&viewed.size&&!only){
   const last=a.findLastIndex(r=>viewed.has(r.id))
   const next=grid.children[Math.min(last+1,a.length-1)]
   if(next)scrollTo(0,Math.max(0,scrollY+next.getBoundingClientRect().top-document.querySelector('nav').offsetHeight-12))
  }else if(y>0)scrollTo(0,y)
  else if(stored.page>0)grid.children[stored.page*96]?.scrollIntoView()
  moved()
 }
 $('available').textContent=a.length+' '+(only?'keepers':'draws ready')
 $('message').textContent=blind?'':only?(a.length?'':'Star an image to see it here.'):locked?'':complete()?(viewed.size===5000?'Review complete. Export votes to finish.':'Use Next unseen to review skipped images.'):paused?'Generation paused.':grammar&&!active&&items.length-viewed.size>=200?'Review unseen draws to load more.':a.length<demand()?'Generating more artwork…':'Scroll down to load more'
 counts()
}
function controls(){
 const a=pool(),i=a.findIndex(r=>r.id===current),on=kept.has(current)
 $('keep').innerHTML=(on?'★ Kept':'☆ Keep')+' <kbd>X</kbd>'
 $('keep').setAttribute('aria-pressed',on)
 $('keep').disabled=locked||!$('full').naturalWidth
 $('position').textContent=waiting?'Waiting…':'#'+(current+1)
 $('back').disabled=i<=0
 $('forward').disabled=i===a.length-1&&(only||paused||locked||complete()&&viewed.size===5000)
}
function inspect(id){
 current=id;waiting=false
 const v=++version
 $('stage').classList.remove('actual');$('zoom').textContent='1:1'
 if(!viewer.open)viewer.showModal()
 const img=$('full')
 img.style.visibility='hidden';img.src=source(id)
 controls()
 img.decode().then(()=>{
  if(v!==version||!viewer.open)return
  if(img.naturalWidth!==900||img.naturalHeight!==900)throw Error('Wrong size')
  img.style.visibility='visible';seen(id);controls()
 }).catch(()=>{if(v===version)$('position').textContent='Could not load'})
 if(!only&&items.findIndex(r=>r.id===id)>=items.length-20)poll()
}
function step(n){
 const a=pool(),i=a.findIndex(r=>r.id===current)
 const index=id=>items.findIndex(r=>r.id===id)
 const row=i<0?(n>0?a.find(r=>index(r.id)>index(current)):a.findLast(r=>index(r.id)<index(current))):a[i+n]
 if(row)inspect(row.id)
 else if(n>0&&!only&&!paused&&!locked){
  if(grammar&&(complete()||(!active&&items.length-viewed.size>=200))){const next=items.find(r=>!viewed.has(r.id));if(next)return inspect(next.id);if(complete())return}
  waiting=true;controls();poll()}
}
$('full').onclick=$('zoom').onclick=()=>{
 const actual=$('stage').classList.toggle('actual')
 $('zoom').textContent=actual?'Fit':'1:1'
}
$('back').onclick=()=>step(-1)
$('forward').onclick=()=>step(1)
$('close').onclick=()=>viewer.close()
viewer.onclose=()=>{
 version++;waiting=false
 const i=pool().findIndex(r=>r.id===current)
 paint(only);recheck();save()
 if(i>=0)$('tile'+current)?.scrollIntoView({block:'nearest'})
 current=null;poll()
}
document.addEventListener('keydown',e=>{
 if(!viewer.open||e.metaKey||e.altKey||e.ctrlKey)return
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
 if(e.key.toLowerCase()==='x'&&!e.repeat){e.preventDefault();if(!$('keep').disabled)toggle(current)}
})
function filter(value,resume=false){
 if(only===value&&continuing===resume)return
 continuing=resume
 if(grammar)$('continueReview').setAttribute('aria-pressed',resume)
 if(value)returnY=scrollY
 only=value
 $('all').setAttribute('aria-pressed',!only&&!continuing);$('saved').setAttribute('aria-pressed',only)
 paint(true);scrollTo(0,value||resume?0:returnY);poll()
}
$('all').onclick=()=>filter(false)
$('saved').onclick=()=>filter(true)
$('pause').textContent=paused?'Resume':'Pause'
$('pause').onclick=()=>{
 paused=!paused;save();$('pause').textContent=paused?'Resume':'Pause'
 if(paused&&!grammar) navigator.sendBeacon(endpoint+'more',JSON.stringify({study,offset:items.length,through:0}))
 poll()
}
$('size').value=stored.size||(innerWidth<700?'94':'132')
$('size').onchange=()=>{document.body.style.setProperty('--tile',$('size').value+'px');save();recheck()}
$('size').onchange()
$('about').onclick=e=>{e.preventDefault();$('info').showModal()}
for(const id of ['info','confirm'])$(id).onclose=recheck
function ballot(){
 const rows=items.filter(r=>viewed.has(r.id))
 if(rows.length!==viewed.size)throw Error('Wait for your saved draws to reload')
 return {study,viewed:rows.map(r=>r.id),hashes:rows.map(r=>r.sha),keepers:rows.filter(r=>kept.has(r.id)).map(r=>r.id)}
}
$('download').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(ballot())],{type:'application/json'}))
 a.download=(active?'grammar-'+review+'-':grammar?'grammar-keepers-':blind?'keeper-blind'+review+'-':'epoch10-keepers-')+viewed.size+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$('evaluate').onclick=()=>{
 $('plan').textContent=kept.size+' keepers and '+(viewed.size-kept.size)+' passes. '+(kept.size<125?'I recommend collecting about 125 keepers for a more informative test.':'')
 $('submit').disabled=kept.size<5||viewed.size-kept.size<5
 $('confirm').showModal()
}
$('cancel').onclick=()=>$('confirm').close()
$('submit').onclick=async()=>{
 $('submit').disabled=true
 try{const state=await post('train',ballot());locked=true;training=state.status;$('confirm').close();paint(true);poll()}
 catch(e){$('plan').textContent=e.message;$('submit').disabled=false}
}
async function report(){
 const r=await fetch('live/results.json',{cache:'no-store'}).then(r=>r.json())
 const t=r.test
 $('report').hidden=false
 $('metrics').textContent=t.yes+' keepers among '+t.count+' held-out images · AUC '+t.auc.toFixed(3)+' · Average precision '+t.ap.toFixed(3)+' · Baseline '+(t.yes/t.count).toFixed(3)+' · Top decile '+t.top+'/'+t.topN+' kept. Held-out draws in predicted order follow.'
 $('results').innerHTML=r.held.map(x=>'<a class="'+(x.keep?'yes':'')+'" href="'+source(x.id)+'" target="_blank"><img loading="lazy" src="'+source(x.id,true)+'" alt="Draw '+(x.id+1)+'"></a>').join('')
 $('evaluate').textContent='Results ↓';$('evaluate').disabled=false;$('evaluate').onclick=()=>$('report').scrollIntoView()
 shownReport=true
}
function request(through){
 const data={study,offset:items.length,through,viewed:viewed.size}
 if(grammar){
  if(!restored)data.restore=true
  else Object.assign(data,{paused,votes:{viewed:[...viewed],keepers:[...kept]}})
 }
 return data
}
async function poll(){
 if(blind)return
 if(busy||document.hidden)return
 busy=true
 try{
  const stop=paused||locked
  const through=stop?0:only?1:demand()
  const r=await post('more',request(through))
  if(grammar&&!restored){
   const remote=r.saved
   if(remote.viewed.some(id=>!viewed.has(id))||!stored.viewed){
    for(const id of remote.viewed)viewed.add(id)
    for(const id of remote.keepers)kept.add(id)
    paused=remote.paused
    $('pause').textContent=paused?'Resume':'Pause'
   }
   restored=true
  }
  online=true
  items.push(...r.items)
  if(grammar&&restore&&items.length&&viewed.size&&!only){
   resumeAt=items.findIndex(r=>!viewed.has(r.id))
   if(resumeAt<0)resumeAt=items.length
   continuing=resumeAt>0
   $('continueReview').hidden=!continuing
   $('continueReview').setAttribute('aria-pressed',continuing)
   $('all').setAttribute('aria-pressed',!continuing)
  }
  training=r.training.status;locked=training!=='idle'
  $('pause').disabled=locked
  const remaining=Math.max(0,items.length-viewed.size)
  $('status').textContent=locked?r.training.message:(paused?'Paused':r.status==='Ready'?'Ready':r.status)+' · '+remaining+' unseen'
  if(waiting&&viewer.open&&items.length&&items.at(-1).id!==current)step(1)
  paint()
  if(training==='done'&&!shownReport)await report()
  if(shownReport)$('evaluate').disabled=false
 }catch(e){online=false;$('status').textContent='Reconnecting to local generator…';counts()}
 finally{busy=false}
}
document.addEventListener('visibilitychange',()=>{
 if(blind){if(!document.hidden)recheck();return}
 if(!document.hidden){recheck();if(grammar&&viewer.open&&$('full').style.visibility==='visible')seen(current);poll();return}
 // Flush the last viewed count before the browser suspends timers.
 navigator.sendBeacon(endpoint+'more',JSON.stringify(request(paused||locked?0:1)))
})
if(grammar){
 document.title='Grammar keeper review'
 document.querySelector('.eyebrow').textContent='Typed grammar / 900 × 900'
 document.querySelector('h1').textContent='Keeper review'
 $('evaluate').hidden=true
 $('download').classList.add('accent')
 $('info').querySelector('h2').textContent='Supplementary keeper data'
 const paragraphs=$('info').querySelectorAll('p')
 paragraphs[0].textContent='These graphs passed the exact single-color check at 192 × 192. The original draws came from Endymion. New draws use directly screened graphs from Kalachakra, so graph numbers jump. This laptop renders them at 900 × 900. Failed renders and identical files are skipped. No aesthetic scores are used.'
 paragraphs[2].textContent='Votes are saved separately from the epoch 10 study. Export votes to keep a portable copy. Reviewing images here does not train a model.'
 if(active){
  document.title=second?'Keeper review · Round '+roundId:'Active keeper review'
  document.querySelector('.eyebrow').textContent=(second?'Round '+roundId+' / ':'')+'5,000 draws / 900 × 900'
  $('info').querySelector('h2').textContent='Active keeper study'
  paragraphs[0].textContent='Keep anything you find worth saving. Random and model-selected draws are shuffled together. The source of each image stays hidden during review.'
  paragraphs[1].textContent=paragraphs[1].textContent.split('The local generator')[0]+'The renderer continues until all 5,000 images are ready, even when this tab is hidden or closed. Pause stops new work after in-flight renders finish.'
  paragraphs[2].textContent='Use Next unseen to revisit skipped images. At 5,000 viewed, export your votes. Progress is saved separately from your previous reviews.'
 }
 const resume=document.createElement('button')
 resume.id='continueReview';resume.textContent='Continue';resume.hidden=true
 resume.onclick=()=>filter(false,true)
 $('all').before(resume)
 const next=document.createElement('button')
 next.textContent='Next unseen'
 next.onclick=()=>{if(only)filter(false,resumeAt>0);const row=items.find(r=>!viewed.has(r.id));if(row)inspect(row.id);else poll()}
 $('pause').before(next)
}
if(blind){
 paused=true
 const label=kernels?'Step 6,000 · Two DPP runs':direct?'1750 vs 3620':review.startsWith('-floor')?review.slice(6)+' (Floor)':review
 document.title='Blind keeper review · '+label
 document.querySelector('.eyebrow').textContent=kernels?'Step 6,000 · Two DPP runs':direct?'Step 1750 / Step 3620':'Epoch 10 / Step '+label
 document.querySelector('h1').textContent='Blind keeper review'
 $('evaluate').hidden=$('pause').hidden=true
 $('download').classList.add('accent')
 $('intro').firstChild.textContent='Two equally sized samples, shuffled together. Click an image to inspect it. Click ☆ or press '
 $('info').querySelector('h2').textContent='A blind comparison'
 const paragraphs=$('info').querySelectorAll('p')
 paragraphs[0].textContent='Half of these random draws come from pretraining and half from step '+label+'. Every image is rendered at 900 × 900. No predicted scores were used to select them.'
 if(direct)paragraphs[0].textContent='750 fresh draws from each checkpoint, shuffled together. Each image is rendered at 900 × 900. No predicted scores were used for selection.'
 paragraphs[2].textContent='Use Next unseen to find skipped images. When none remain, export votes and share the file. Your selections are saved separately from the original keeper study.'
 paragraphs[1].textContent=paragraphs[1].textContent.split('The local generator')[0]
 const next=document.createElement('button')
 next.id='nextUnseen';next.textContent='Next unseen'
 next.onclick=()=>{filter(false);const row=items.find(r=>!viewed.has(r.id));if(row)inspect(row.id)}
 $('pause').before(next)
 $('status').textContent='Loading…'
 async function refreshBlind(){
  try{
   const response=await fetch('live/blind'+review+'-v2/manifest.json',{cache:'no-store'})
   if(!response.ok)throw Error('Manifest unavailable')
   const next=await response.json()
   if(next.length>=items.length){
    items=next
    paint()
    if(viewer.open)controls()
   }
   if(kernels&&items.length<1500)$('message').textContent='Rendering more in the background · '+items.length+' of 1,500 ready'
  }catch{
   $('message').textContent='Unable to load the survey. Retrying…'
   setTimeout(refreshBlind,10000)
   return
  }
  if(kernels&&items.length<1500)setTimeout(refreshBlind,10000)
 }
 await refreshBlind()
}else{paint();poll();setInterval(poll,1800)}
