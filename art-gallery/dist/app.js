import {sessionWriter} from './session-writer.js';
import {mixingBoard} from './mixing-board.js';
import {createWeightTable} from './weight-table.js';
import {effectiveModel} from './generation-lab/lab-state.js';
import {loadGuidedSettings,validateGuidedSettings,saveGuidedSettings} from './guided-settings.js';
import {guidedBatch,INGREDIENTS as ABSTRACTIONS} from './gallery-generator.js';
import {sessionModel,learningState,completeGallery,reviseCompletedVotes,reviseVote} from './guided-preferences.js';
import {DEFAULT_PRUNING_SETTINGS,loadPruningSettings,validatePruningSettings,savePruningSettings} from './pruning-settings.js';
import {graphImage,replaceArtwork} from './graph-integration.js';
import {encodePrograms,coverageModes} from './program-format.js';
import {spatialLabel} from './spatial-transforms.js?v=warp-distance-1';
import {createStorage,loadSession,storageMessage} from './storage.js?v=warp-distance-1';
import {AutomaticTitles} from './automatic-titles.js?v=preload1';
import {parseTitles} from './title-pipeline.js';
import {titleKey,EmbeddingNames,RUNTIME_KEY,sourceTitles,addVariants,pickSourceTitle} from './embedding-names.js?v=4k';
import {NameService} from './name-service.js?v=text-titles-1';
import {initTitles,titleFor,acceptTitle,pruneTitles} from './title-state.js?v=embedding-names-2';
import {exportLibrary,importLibrary} from './library.js?v=4k';
import {initCollections,moveFavorite,deleteCollection,collectionItems} from './collections.js?v=warp-distance-1';
import {describe,labels} from './genetics.js?v=warp-distance-1';
import {id,ingredients,METHODS,isProgram} from './hybrid-genome.js?v=warp-distance-1';
import {packState,unpackState} from './exploration.js?v=embedding-names-2';
import {toggleVote,toggleFavorite,resetFeedback,migrateChoices} from './choices.js?v=warp-distance-1';
import {render as legacyRender,families} from './legacy-engine.js?v=warp-distance-1';
const $=s=>document.querySelector(s),storage=createStorage();
let state;
try{
 state=await loadSession(storage,()=>localStorage,saved=>{
  const decoded=unpackState(saved);
  if(!decoded?.rounds?.length||!decoded.votes||!decoded.favorites)throw new Error('The saved session is invalid.');
  return decoded;
 },migrateChoices);
}catch(error){
 $('#startup-message').textContent=`Could not load your saved session. Your stored data has not been changed. ${error.message} Reload to retry.`;
 throw error;
}
// Only newly sampled discoveries are pruned; saved/history programs stay immutable.
let pruningSettings;try{pruningSettings=loadPruningSettings(localStorage)}catch{pruningSettings={...DEFAULT_PRUNING_SETTINGS}}
let guidedSettings=loadGuidedSettings();
const newGuidedBatch=model=>guidedBatch(effectiveModel(model,guidedSettings.overrides),Math.random,12,guidedSettings);
const pendingPruning=new WeakMap();
function discoveries(batch){for(const g of batch)if(g.version===2&&g.lineage?.kind==='discovery')pendingPruning.set(g,{...pruningSettings});return batch;}
if(!state)state={rounds:[newGuidedBatch()],votes:{},favorites:{},generation:1};
learningState(state);const renderedIds=new Set();
state.descriptors??={};initCollections(state);initTitles(state);let selectedFolder="all";
let current=state.rounds.length-1,view='explore',historyFilter='all',busy=false,generationPending=false,selected=null,detailToken=0,galleryToken=0;
const pendingTitle='Generating title…';
function setTitleText(element,text){
 element.textContent=text;
 element.classList.toggle('title-pending',text===pendingTitle);
}
function displayName(g){
 const text=titleFor(state,g);
 return state.titles[id(g)].source==='pending'?pendingTitle:text;
}
const board=mixingBoard({session:()=>state,title:displayName,render,inspect:openArt,
 save:()=>{reviseCompletedVotes(state);save();}});
const displayIngredients=g=>g.generationTrace?[...(g.generationTrace.choices.reuse??[]).map(p=>(p.label??p.role)+' from '+p.name),...ABSTRACTIONS.flatMap(a=>a.kind==='continuous'&&typeof g.generationTrace.choices[a.id]==='object'?['Continuous palette']:a.options.filter(o=>o.id===g.generationTrace.choices[a.id]).map(o=>a.parameter?`${a.label}: ${o.label}`:o.label))]:ingredients(g);
let encoderRuntime='webgpu';try{if(localStorage.getItem(RUNTIME_KEY)==='cpu')encoderRuntime='cpu';}catch{}
const automaticTitles=new AutomaticTitles();
const encoder=new EmbeddingNames(showStartupProgress);
let renderer='auto';try{if(localStorage.getItem('prodegal-renderer-v1')==='cpu')renderer='cpu';}catch{}

const manualTitles=new Set();let briefArtwork=null;
const titleProposals=new Map(),titleStatuses=new Map();
const names=new NameService({getRecent:()=>Object.values(state.titles).filter(r=>r.source!=='pending').slice(-40).map(r=>r.text),onStatus:(message,key)=>{
 if(!message)titleStatuses.clear();else if(key)titleStatuses.set(key,message);
 if(names.unavailable)manualTitles.clear();refreshNamingStatuses();
},onResult:(key,record)=>{manualTitles.delete(key);titleStatuses.delete(key);titleProposals.set(key,{record,saving:false});refreshNamingStatuses();}});
function renderNamingStatus(container,key){
 container.replaceChildren();const proposal=titleProposals.get(key);
 if(!proposal){container.textContent=titleStatuses.get(key)||(manualTitles.has(key)?'New title queued…':'');return;}
 const row=document.createElement('span');row.className='title-proposal';
 const text=document.createElement('span');text.className='title-candidate';text.textContent=proposal.record.text;row.append(text);
 for(const [symbol,label,accept] of [['✓','Accept title suggestion',true],['×','Reject title suggestion',false]]){
  const button=document.createElement('button');button.type='button';button.textContent=symbol;button.setAttribute('aria-label',label);button.title=label;button.disabled=proposal.saving;button.onclick=()=>resolveTitleProposal(key,accept);row.append(button);
 }
 container.append(row);
}
function refreshNamingStatuses(){
 renderNamingStatus($('#detail-name-status'),selected?id(selected):null);
 for(const card of document.querySelectorAll('#gallery .card')){const status=card.querySelector('.name-status');if(status)renderNamingStatus(status,card.dataset.artId);}
}
async function resolveTitleProposal(key,accepted){
 const proposal=titleProposals.get(key);if(!proposal||proposal.saving)return;
 if(!accepted){titleProposals.delete(key);refreshNamingStatuses();return;}
 const {record}=proposal;
 if(!acceptTitle(state,key,{...record,variants:[record.text]},true))return;
 proposal.saving=true;refreshNamingStatuses();addVariants(state.titleAdditions,record.sourceSeed,[record.text]);
 board.rename(key,record.text);for(const card of document.querySelectorAll('.card'))if(card.dataset.artId===key)refreshTitle(card,record.text,key);
 if(selected&&id(selected)===key)setTitleText($('#art-title'),record.text);
 if(briefArtwork&&id(briefArtwork)===key)showNamingBrief(briefArtwork);
 const saved=await save();titleProposals.delete(key);refreshNamingStatuses();if(saved)toast('Title accepted and added to the source’s title pool.');
}
function refreshTitle(card,title,key){
 setTitleText(card.querySelector('.art-name'),title);
 for(const [selector,prefix] of [['.art-button',card.querySelector('.art-button[aria-pressed]')?'Select':'Inspect'],['.like','Like'],['.pass','Don’t like'],['.favorite',state.favorites[key]?'Remove from favorites:':'Favorite'],['.folder-picker select','Collection for']])card.querySelector(selector)?.setAttribute('aria-label',`${prefix} ${title}`);
 card.querySelector('canvas')?.setAttribute('aria-label',title);
}
function toast(message){$('#toast').textContent=message;$('#toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').style.display='none',5000)}
const persist=sessionWriter(snapshot=>storage.save(packState(snapshot)));
let pendingSaves=0,saveFailed=false;
window.addEventListener('beforeunload',event=>{if(pendingSaves||saveFailed){event.preventDefault();event.returnValue=''}});
async function save(){pendingSaves++;try{pruneTitles(state);await persist(state);const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('prodegal-learning'):null;channel?.postMessage('saved');channel?.close();saveFailed=false;return true}catch(error){saveFailed=true;toast(storageMessage(error));return false}finally{pendingSaves--}}
const feedback=()=>Object.values(state.votes).filter(f=>isProgram(f.g));
// Two persistent workers keep simulations off the UI thread. Thumbnails are
// bounded in memory; export re-evaluates the same deterministic program.
let serial=0;const queue=[],cache=new Map(),slots=[];
function finish(slot,error,result){const task=slot.task;slot.task=null;if(task){clearTimeout(task.timer);error?task.reject(error):task.resolve(result)}pump()}
function setupSlot(){const slot={worker:new Worker('./render-worker.js?v=discovery-pruning-settings-1',{type:'module'}),task:null};slot.worker.onmessage=({data})=>{if(data.job!==slot.task?.job)return;if(data.selection){slot.task.onSelection?.(data.selection);return}if(data.progress){slot.task.onProgress?.(data.progress);return}if(data.error)finish(slot,new Error(data.error));else finish(slot,null,data)};slot.worker.onerror=e=>{e.preventDefault();slot.dead=true;slot.worker.terminate();finish(slot,new Error(e.message||'The rendering worker failed.'))};return slot}
try{slots.push(setupSlot(),setupSlot())}catch(error){toast(`Could not start renderer: ${error.message}`)}
function pump(){names.setPaused(queue.length>0||slots.some(s=>s.task));if(slots.length&&!slots.some(s=>!s.dead)){while(queue.length)queue.shift().reject(new Error('Renderer unavailable. Reload to restart.'));names.setPaused(false);return}for(const slot of slots){if(slot.dead||slot.task||!queue.length)continue;const task=queue.shift();slot.task=task;task.timer=setTimeout(()=>{slot.dead=true;slot.worker.terminate();finish(slot,new Error('Rendering timed out. Reload to restart the renderer.'))},task.nativeResolution?600000:120000);slot.worker.postMessage({job:task.job,g:task.g,size:task.size,groups:task.groups,rejected:task.rejected,model:task.model,nativeResolution:task.nativeResolution,prune:task.prune,pruningOptions:task.pruningOptions,renderer})}}
// Terminate active workers to interrupt CPU work and outstanding GPU jobs.
// Completed thumbnails remain cached; pending entries must be removed before reuse.
function cancelRendering(){

  galleryToken++;
  const error=new DOMException('Rendering interrupted by navigation.','AbortError');
  for(const task of queue.splice(0)){if(task.key)cache.delete(task.key);task.reject(error)}
  for(let i=0;i<slots.length;i++){
    const slot=slots[i],task=slot.task;if(!task)continue;
    slot.task=null;clearTimeout(task.timer);slot.worker.onmessage=null;slot.worker.onerror=null;slot.worker.terminate();
    if(task.key)cache.delete(task.key);task.reject(error);
    try{slots[i]=setupSlot()}catch{slot.dead=true}
  }
  busy=false;generationPending=false;names.setPaused(false);
}
function switchView(next){if(view===next)return;cancelRendering();view=next;showGallery()}
function render(g,size=420,onProgress,nativeResolution=false,priority=false){if(!isProgram(g)){const canvas=legacyRender(document.createElement('canvas'),g,size);return Promise.resolve(canvas)}const key=`${id(g)}:${size}:${nativeResolution?'native':'preview'}`;let promise=cache.get(key);if(!promise){promise=new Promise((resolve,reject)=>{if(!slots.some(s=>!s.dead)){reject(new Error('Web Workers are unavailable in this browser.'));return}const task={job:++serial,g,size,key,onProgress,nativeResolution,prune:pendingPruning.has(g),pruningOptions:pendingPruning.get(g),resolve,reject,priority};const ahead=priority?queue.findIndex(t=>!t.priority):-1;if(ahead<0)queue.push(task);else queue.splice(ahead,0,task);pump()}).then(({pixels,size,descriptor,pruned})=>{if(pruned){Object.assign(g,pruned);pendingPruning.delete(g);}if(descriptor)state.descriptors[id(g)]=descriptor;const canvas=document.createElement('canvas');canvas.width=canvas.height=size;canvas.getContext('2d').putImageData(new ImageData(pixels,size,size),0,0);return canvas});if(size===420&&!nativeResolution){cache.set(key,promise);promise.catch(()=>{if(cache.get(key)===promise)cache.delete(key)});if(cache.size>60)cache.delete(cache.keys().next().value)}}return promise.then(canvas=>{const copy=document.createElement('canvas');copy.width=copy.height=size;copy.getContext('2d').drawImage(canvas,0,0);return copy})}
function update(){$('#history-filters').hidden=view!=='history';$('#history-filter').value=historyFilter;$("#favorite-collections").hidden=view!=="saved";const likes=feedback().filter(f=>f.vote===1).length,passes=feedback().filter(f=>f.vote===-1).length;$('#saved-count').textContent=Object.keys(state.favorites).length;$('#history-count').textContent=Object.keys(state.votes).length;$('#feedback-title').textContent=likes?`${likes} liked. We’ll try new combinations.`:passes?`${passes} disliked. Exploring different structures.`:'Like what draws you in. We’ll explore the possibilities.';$('#feedback-note').textContent='Next collection learns from liked > unmarked > disliked. Every slot uses your preference strength setting.';$('#explore').setAttribute('aria-selected',view==='explore');$('#saved').setAttribute('aria-selected',view==='saved');$('#history-tab').setAttribute('aria-selected',view==='history');$('#round-label').textContent=generationPending?'Next':String(state.generation-state.rounds.length+1+current).padStart(2,'0');$('#history').innerHTML=state.rounds.map((_,i)=>`<option value="${i}">Round ${state.generation-state.rounds.length+1+i}</option>`).join('');$('#history').value=current;$('#history').disabled=view!=='explore'||busy;$('#restart').disabled=false;$('#generate').disabled=busy;$('#generate').innerHTML=busy?'Rendering collection…':'Next collection <span>✳</span>'}
function refreshEmpty(){const count=$('#gallery').children.length;$('#empty').hidden=count>0;if(!busy)$('#render-status').textContent=count?`${count} static ${view==='saved'?'favorites':view==='history'?'reviewed designs':'programs'} · ready to explore`:''}
function vote(g,value,card){toggleVote(state,g,value);reviseVote(state,id(g));save();card.dataset.vote=state.votes[id(g)]?.vote??0;card.querySelector('.like').setAttribute('aria-pressed',card.dataset.vote==='1');card.querySelector('.pass').setAttribute('aria-pressed',card.dataset.vote==='-1');const badge=card.querySelector('.history-vote');if(badge)badge.textContent=card.dataset.vote==='1'?'Liked':'Disliked';if(view==='history'&&!historyMatches(state.votes[id(g)])){cancelRendering();showGallery();return;}update();refreshEmpty()}
function favorite(g,card){toggleFavorite(state,g);if(state.favorites[id(g)]){displayName(g);if(state.titles[id(g)].source!=='pending')state.titles[id(g)].source='saved';}save();const saved=!!state.favorites[id(g)],button=card.querySelector('.favorite');if(view==='saved'&&!saved){cancelRendering();showGallery();return;}else{button.textContent=saved?'★ Favorited':'☆ Favorite';button.setAttribute('aria-pressed',String(saved));button.setAttribute('aria-label',`${saved?'Remove from favorites:':'Favorite'} ${displayName(g)}`)}update();refreshEmpty()}
async function showGallery(){if(busy)return;board.refresh();const token=++galleryToken;busy=true;update();$('#gallery').replaceChildren();$('#favorite-actions').hidden=true;const items=visibleItems();$('#empty').textContent=view==='history'?(historyFilter==='all'?'No feedback yet in this session. Like or dislike designs in Explore.':`No ${historyFilter} artworks in this session. Choose All to see your other feedback.`):(view==='saved'&&selectedFolder!=='all'?'No favorites in this collection. Move designs here using their collection selector in All favorites.':'No favorites yet. Click Favorite on a design you want to keep.');$('#empty').hidden=items.length>0;$('#gallery').setAttribute('aria-busy','true');const renderFolderPreviews=view==='saved'?renderCollections(token):null;let done=0,errors=0;$('#render-status').textContent=items.length?'Computing frozen simulations and hybrid programs…':'';
await Promise.all(items.map(async g=>{const ok=await renderCard(g,token);if(token!==galleryToken)return;if(ok===false)errors++;done++;$('#render-status').textContent=done<items.length?`Rendering ${done} / ${items.length} · simulations stop at a frozen frame`:errors?`${errors} image(s) could not render. Reload to retry.`:`${items.length} static ${view==='saved'?'favorites':'programs'} · ready to explore`;
}));if(token!==galleryToken)return;await renderFolderPreviews?.();if(token!==galleryToken)return;save();busy=false;$('#gallery').setAttribute('aria-busy','false');update();if(!errors)refreshEmpty()}

async function renderCard(g,token,priority=false){const title=displayName(g),card=document.createElement('article');card.className='card';card.dataset.artId=id(g);card.dataset.vote=view==='saved'?0:state.votes[id(g)]?.vote??0;card.innerHTML='<button class="art-button"><span class="render-placeholder">Computing fields…</span><span class="expand" aria-hidden="true">⤢</span></button><div class="card-bottom"><div><div class="art-name"></div><div class="art-family"></div></div><div class="votes"><button class="pass">× Don’t like</button><button class="like">♡ Like</button></div></div><div class="ingredients"></div>';if(view==='saved')card.querySelector('.votes').replaceChildren();if(view==='history'){const badge=document.createElement('span');badge.className='history-vote';badge.textContent=state.votes[id(g)].vote===1?'Liked':'Disliked';card.querySelector('.art-family').after(badge)}const bookmark=document.createElement('button');bookmark.className='favorite';const isSaved=!!state.favorites[id(g)];bookmark.textContent=view==='saved'?'Remove from favorites':isSaved?'★ Favorited':'☆ Favorite';bookmark.setAttribute('aria-label',`${isSaved?'Remove from favorites:':'Favorite'} ${title}`);if(view!=='saved')bookmark.setAttribute('aria-pressed',String(isSaved));bookmark.onclick=()=>favorite(g,card);card.append(bookmark);board.attach(card,g);const naming=document.createElement('div');naming.className='naming-actions';const regenerate=document.createElement('button');regenerate.textContent='Generate New Title';regenerate.disabled=true;regenerate.onclick=()=>regenerateTitle(g,card.querySelector('canvas'));const brief=document.createElement('button');brief.textContent='Naming brief';brief.onclick=()=>openNamingBrief(g);naming.append(regenerate,brief);card.append(naming);const namingStatus=document.createElement('div');namingStatus.className='name-status';namingStatus.setAttribute('role','status');namingStatus.setAttribute('aria-live','polite');card.append(namingStatus);renderNamingStatus(namingStatus,id(g));if(view==='saved')addCollectionPicker(card,g);
const art=card.querySelector('.art-button');art.setAttribute('aria-label',`Inspect ${title}`);art.disabled=true;setTitleText(card.querySelector('.art-name'),title);card.querySelector('.art-family').textContent=g.version===3?`${METHODS[g.graph.nodes[g.graph.root].method]}${g.graph.nodes[g.graph.root].stack.length?' + layered interaction':''}`:g.version===2?`${g.layers.length} layers · ${g.lineage.kind}`:`Legacy · ${families[g.family]}`;card.querySelector('.ingredients').textContent=isProgram(g)?displayIngredients(g).slice(0,4).join(' × '):'Original gallery artwork';for(const [selector,v]of[['.like',1],['.pass',-1]]){const button=card.querySelector(selector);if(!button)continue;button.setAttribute('aria-label',`${v===1?'Like':'Don’t like'} ${title}`);button.setAttribute('aria-pressed',String(Number(card.dataset.vote)===v));button.onclick=()=>vote(g,v,card)}art.onclick=()=>{
 if(!art.hasAttribute('aria-pressed'))return openArt(g);
 art.setAttribute('aria-pressed',String(art.getAttribute('aria-pressed')!=='true'));
 updateSelection();
};$('#gallery').append(card);
try{const canvas=await render(g,420,message=>{if(token!==galleryToken)return;const placeholder=card.querySelector('.render-placeholder');if(placeholder)placeholder.textContent=message},false,priority);if(token!==galleryToken)return;card.dataset.artId=id(g);refreshTitle(card,displayName(g),id(g));card.querySelector('.art-family').textContent=g.version===2?`${g.layers.length} layers · ${g.lineage.kind}`:card.querySelector('.art-family').textContent;card.querySelector('.ingredients').textContent=isProgram(g)?displayIngredients(g).slice(0,4).join(' × '):'Original gallery artwork';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',displayName(g));card.querySelector('.render-placeholder').replaceWith(canvas);art.disabled=false;renderedIds.add(id(g));
 const key=id(g);
 regenerate.disabled=state.titles[key].source==='pending';
 if(regenerate.disabled)void finishCardTitle(g,canvas,card,regenerate,token);
}catch(error){if(token!==galleryToken)return;card.querySelector('.render-placeholder').textContent=`Render failed: ${error.message}`;return false}
return true;}

function historyMatches(f){return !!f&&(historyFilter==='all'||f.vote===(historyFilter==='liked'?1:-1));}
$('#history-filter').onchange=e=>{historyFilter=e.target.value;cancelRendering();showGallery();};
function visibleItems(){return view==='saved'?collectionItems(state,selectedFolder):view==='history'?Object.values(state.votes).map((f,i)=>({...f,order:f.reviewedAt??i})).filter(historyMatches).sort((a,b)=>b.order-a.order).map(f=>f.g):state.rounds[current];}
async function finishCardTitle(g,canvas,card,regenerate,token){
 const key=id(g);
 try{
  await ensureArtworkTitle(g,canvas);
 }catch(error){
  if(token!==galleryToken)return;
  console.warn('Title matching failed',error);
  setTitleText(card.querySelector('.art-name'),titleFor(state,g));
  regenerate.disabled=false;
  if(selected&&id(selected)===key)setTitleText($('#art-title'),titleFor(state,g));
  return;
 }
 if(token!==galleryToken||!card.isConnected)return;
 const title=displayName(g);
 refreshTitle(card,title,key);
 regenerate.disabled=false;
 board.rename(key,title);
 if(selected&&id(selected)===key){
  setTitleText($('#art-title'),title);
  $('#regenerate-title').disabled=false;
 }
 if(briefArtwork&&id(briefArtwork)===key)showNamingBrief(g);
 await save();
}
async function ensureArtworkTitle(g,canvas,matchOnly=false){
 const token=galleryToken;
 const key=id(g);titleFor(state,g);const previous=state.titles[key];
 if(previous.source!=='pending'&&(!matchOnly||encoder.sources.has(previous.sourceSeed)))return previous;
 const match=await encoder.match(canvas),source=encoder.sources.get(match.seed);
 if(!source)throw Error('Matched title source is missing.');
 // Preserve named favorites and manual titles; attach a source only when requested.
 const isCurrent=()=>token===galleryToken&&state.titles[key]===previous;
 if(!isCurrent())return previous;
 if(previous.source==='pending'){
  let raw;
  try{
   raw=await automaticTitles.write(source.titles,encoderRuntime,isCurrent,()=>{});
  }catch(error){
   console.warn('Automatic naming failed',error);
   toast('Title model unavailable. Using matched titles until reload.');
  }
  if(!isCurrent()||previous.source!=='pending')return state.titles[key];
  const recent=Object.values(state.titles).filter(r=>r.source!=='pending').map(r=>r.text);
  const [text]=parseTitles(raw||'');
  const generated=text&&![...recent,...sourceTitles(source,state.titleAdditions)].some(t=>titleKey(t)===titleKey(text));
  state.titles[key]={text:generated?text:pickSourceTitle(source,state.titleAdditions,g.seed,recent),source:generated?'qwen':'embedding',version:3,sourceSeed:source.seed,score:match.score,runtime:encoderRuntime};
 }else previous.sourceSeed=source.seed;
 return state.titles[key];
}
function showStartupProgress({message,value}){
 $('#startup-message').textContent=message;
 const progress=$('#startup-progress');if(Number.isFinite(value))progress.value=Math.max(0,Math.min(1,value));else progress.removeAttribute('value');
}
async function startGallery(runtime=encoderRuntime){
 document.body.classList.add('booting');$('#startup').hidden=false;$('#startup-retry').hidden=true;$('#startup-cpu').hidden=true;
 try{
  encoderRuntime=runtime;await encoder.init(runtime);
  await automaticTitles.init(runtime,(message,value)=>showStartupProgress({message,value}));
  try{localStorage.setItem(RUNTIME_KEY,runtime);}catch{}
  document.body.classList.remove('booting');$('#startup').hidden=true;
  await showGallery();
 }catch(error){showStartupProgress({message:`Could not prepare image naming. ${error.message}`});$('#startup-progress').hidden=true;$('#startup-retry').hidden=false;$('#startup-cpu').textContent=encoderRuntime==='cpu'?'Use GPU instead':'Use CPU instead';$('#startup-cpu').hidden=false;}
}
$('#startup-retry').onclick=()=>{$('#startup-progress').hidden=false;startGallery();};
$('#startup-cpu').onclick=()=>{$('#startup-progress').hidden=false;startGallery(encoderRuntime==='cpu'?'webgpu':'cpu');};
const settingsTabs=[...document.querySelectorAll('.settings-tabs [role="tab"]')];
function selectSettingsTab(key,focus=false){
 for(const tab of settingsTabs){const active=tab.id===`settings-tab-${key}`;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;document.getElementById(tab.getAttribute('aria-controls')).hidden=!active;if(active&&focus)tab.focus();}
}
for(const [index,tab] of settingsTabs.entries()){
 tab.onclick=()=>selectSettingsTab(tab.id.slice('settings-tab-'.length));
 tab.onkeydown=event=>{let next;if(event.key==='ArrowRight')next=(index+1)%settingsTabs.length;else if(event.key==='ArrowLeft')next=(index+settingsTabs.length-1)%settingsTabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=settingsTabs.length-1;else return;event.preventDefault();selectSettingsTab(settingsTabs[next].id.slice('settings-tab-'.length),true);};
}
// Reveal the first invalid field before native form validation tries to focus it.
$('#title-settings-form').addEventListener('invalid',()=>{
 const field=$('#title-settings-form').querySelector('input:invalid,textarea:invalid,select:invalid'),panel=field?.closest('.settings-panel');
 if(panel)selectSettingsTab(panel.id.slice('settings-panel-'.length));
},true);
function readPruningSettings(){
 try{return validatePruningSettings({threshold:$('#pruning-rms').valueAsNumber/100,ssimThreshold:$('#pruning-ssim').valueAsNumber,rmsCap:$('#pruning-rms-cap').valueAsNumber/100});}
 catch(error){selectSettingsTab('generation');$('#pruning-rms-cap').focus();throw error;}
}

function fillPruningSettings(value){$('#pruning-rms').value=String(value.threshold*100);$('#pruning-ssim').value=String(value.ssimThreshold);$('#pruning-rms-cap').value=String(value.rmsCap*100);}
$('#reset-pruning').onclick=()=>{fillPruningSettings(DEFAULT_PRUNING_SETTINGS);$('#settings-message').textContent='Pruning defaults restored in this form. Save to apply them.';};
let draftWeights={};
const weightTable=createWeightTable({
 settings:true,
 onEdit:next=>{draftWeights=next;},
 onError:error=>{$('#settings-message').textContent=error.message;},
 onStatus:values=>{
  const count=Object.keys(values).length;
  const {galleries=0,pairs=0}=learningState(state).model;
  $('#model-stats').textContent=`Learned from ${galleries} rated ${galleries===1?'collection':'collections'} · ${pairs} ${pairs===1?'comparison':'comparisons'} · ${count} manual ${count===1?'edit':'edits'}`;
  $('#restore-weights').disabled=!count;
 }
});
function showWeights(values){
 draftWeights={...values};
 weightTable.show(sessionModel(state),draftWeights);
}
$('#restore-weights').onclick=()=>showWeights({});
$('#settings').onclick=()=>{showWeights(guidedSettings.overrides);fillPruningSettings(pruningSettings);$('#preference-beta').value=guidedSettings.beta;$('#encoder-runtime').value=encoderRuntime;$('#renderer').value=renderer;$('#settings-message').textContent='';$('#settings-dialog').showModal();};
$('#title-settings-form').onsubmit=async e=>{
 e.preventDefault();
 try{
  const nextPruning=readPruningSettings(),nextGuided=validateGuidedSettings({beta:$('#preference-beta').valueAsNumber,overrides:draftWeights});
  const nextRenderer=$('#renderer').value,nextRuntime=$('#encoder-runtime').value,rendererChanged=nextRenderer!==renderer,runtimeChanged=nextRuntime!==encoderRuntime;
  localStorage.setItem('prodegal-renderer-v1',nextRenderer);localStorage.setItem(RUNTIME_KEY,nextRuntime);
  pruningSettings=savePruningSettings(localStorage,nextPruning);guidedSettings=saveGuidedSettings(localStorage,nextGuided);save();$('#settings-dialog').close();
  if(rendererChanged||runtimeChanged){cancelRendering();renderer=nextRenderer;if(rendererChanged){cache.clear();for(let i=0;i<slots.length;i++){slots[i].worker.terminate();slots[i]=setupSlot();}}detailToken++;$('#detail').close();if(runtimeChanged)await startGallery(nextRuntime);else await showGallery();}
  toast('Settings saved in this browser.');
 }catch(error){$('#settings-message').textContent=`Could not save settings. ${error.message}`;}
};
async function regenerateTitle(g,canvas){
 if(!g||!canvas){toast('Wait for the artwork to finish rendering.');return;}
 const key=id(g);if((manualTitles.has(key)||titleProposals.has(key))){toast('This title already has a pending suggestion.');return;}
 manualTitles.add(key);
 try{
  const record=await ensureArtworkTitle(g,canvas,true),source=encoder.sources.get(record.sourceSeed);
  if(names.unavailable)names.retry();
  names.enqueue({key,sourceSeed:source.seed,sourceTitles:sourceTitles(source,state.titleAdditions),currentTitle:record.text});
  toast('New title queued. Qwen language weights load locally on first use.');
 }catch(error){manualTitles.delete(key);toast(error.message);}
}
function showNamingBrief(g){
 const container=$('#naming-brief-content');container.replaceChildren();const record=state.titles[id(g)],brief=record?.brief;
 $('#naming-brief-title').textContent=displayName(g);
 if(encoder.sources.has(record?.sourceSeed)){
  const source=encoder.sources.get(record.sourceSeed),img=document.createElement('img');img.src='./title-bank/'+source.image;img.alt=source.observation;img.width=256;img.height=256;
  const p=document.createElement('p');p.textContent=`Matched source artwork ${source.number}. ${source.observation}`;
  const list=document.createElement('ul');for(const title of sourceTitles(source,state.titleAdditions)){const li=document.createElement('li');li.textContent=title;list.append(li);}container.append(img,p,list);return;
 }
 if(!brief){container.textContent='This saved title predates image retrieval. Generate New Title will find its source and write a variant.';return;}
 for(const [heading,text] of [['Image description',brief.observation],['Poetic associations',brief.associations],['Candidate titles',brief.candidates.join('\n')]]){const h=document.createElement('h3'),p=document.createElement('p');h.textContent=heading;p.textContent=text;container.append(h,p);}
 const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent='Prompts used';pre.textContent=Object.entries(brief.prompts).map(([k,v])=>k+'\n'+v).join('\n\n');details.append(summary,pre);container.append(details);
}
function openNamingBrief(g){briefArtwork=g;showNamingBrief(g);$('#naming-brief-dialog').showModal();}
$('#regenerate-title').onclick=()=>regenerateTitle(selected,$('#large-art canvas'));
$('#view-naming-brief').onclick=()=>openNamingBrief(selected);

function openFolder(folder){cancelRendering();selectedFolder=folder;view='saved';showGallery()}
function addFolderOptions(select){
 select.add(new Option('Unfiled',''));for(const [key,folder] of Object.entries(state.collections))select.add(new Option(folder.name,key));
}
const selectedFavorites=()=>document.querySelectorAll('#gallery .art-button[aria-pressed=true]');
function setSelectionMode(enabled){
 $('#favorite-actions').hidden=!enabled;
 $('#select-artworks').hidden=enabled;
 for(const art of document.querySelectorAll('#gallery .art-button')){
  if(enabled)art.setAttribute('aria-pressed','false');
  else art.removeAttribute('aria-pressed');
  art.setAttribute('aria-label',(enabled?'Select ':'Inspect ')+art.closest('.card').querySelector('.art-name').textContent);
 }
 updateSelection();
 if(enabled)$('#select-all-favorites').focus({preventScroll:true});
 else $('#select-artworks').focus({preventScroll:true});
}
$('#select-artworks').onclick=()=>setSelectionMode(true);
$('#cancel-selection').onclick=()=>setSelectionMode(false);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('#favorite-actions').hidden&&!document.querySelector('dialog[open]')&&$('#mixing-board').hidden)setSelectionMode(false);
});
function updateSelection(){
 const count=selectedFavorites().length;
 $('#select-all-favorites').disabled=!document.querySelector('#gallery .art-button[aria-pressed=false]');
 $('#clear-selection').disabled=!count;
 $('#selection-count').textContent=count+' selected';
 if(!count)$('#move-target').selectedIndex=0;
 $('#move-selected').disabled=!count||!$('#move-target').selectedIndex;
}
$('#move-target').onchange=updateSelection;
function selectFavorites(selected){
 for(const art of document.querySelectorAll('#gallery .art-button[aria-pressed]')){
  art.setAttribute('aria-pressed',String(selected));
 }
 updateSelection();
}
$('#select-all-favorites').onclick=()=>selectFavorites(true);
$('#clear-selection').onclick=()=>selectFavorites(false);
$('#move-selected').onclick=()=>{
 const artworks=selectedFavorites(),target=$('#move-target');
 if(!artworks.length||!target.selectedIndex)return;
 let folder=target.value;
 if(target.selectedIndex===1){
  const name=prompt('New collection name')?.trim();
  if(!name)return;
  folder=crypto.randomUUID();
  state.collections[folder]={name:name.slice(0,80)};
 }
 for(const art of artworks)moveFavorite(state,art.closest('.card').dataset.artId,folder);
 save();
 openFolder(folder);
};
function addCollectionPicker(card,g){
 const label=document.createElement('label');label.className='folder-picker';label.textContent='Collection';
 const select=document.createElement('select');select.setAttribute('aria-label',`Collection for ${displayName(g)}`);
 addFolderOptions(select);
 select.value=state.favoriteFolders[id(g)]??'';select.onchange=()=>{moveFavorite(state,id(g),select.value);save();openFolder(selectedFolder)};label.append(select);card.append(label);
}
function renderCollections(token){
 $('#select-artworks').hidden=!collectionItems(state,selectedFolder).length;
 const target=$('#move-target');
 target.replaceChildren(new Option('Move to…','placeholder'),new Option('New collection…','new'));
 addFolderOptions(target);
 updateSelection();
 const list=$('#folder-list');list.replaceChildren();const entries=[['all',{name:'All favorites'}],['',{name:'Unfiled'}],...Object.entries(state.collections)];
 $('#folder-title').textContent=entries.find(([key])=>key===selectedFolder)?.[1].name??'All favorites';
 $('#rename-collection').hidden=$('#delete-collection').hidden=!state.collections[selectedFolder];
 const previews=entries.map(([key,folder])=>{
  const items=collectionItems(state,key),button=document.createElement('button');button.className='folder-card';button.setAttribute('aria-pressed',String(key===selectedFolder));button.setAttribute('aria-label',`Open ${folder.name} (${items.length})`);
  const preview=document.createElement('span');preview.className='folder-preview';preview.textContent=items.length?'Rendering preview…':'Empty collection';const title=document.createElement('strong');title.textContent=folder.name;const count=document.createElement('span');count.textContent=`${items.length} favorite${items.length===1?'':'s'}`;button.append(preview,title,count);button.onclick=()=>openFolder(key);list.append(button);
  return async()=>{if(token!==galleryToken||!items.length)return;try{const canvas=await render(items[0],420);if(token===galleryToken)preview.replaceChildren(canvas)}catch{if(token===galleryToken)preview.textContent='Preview unavailable'}};
 });
 // Keep collection navigation available immediately, but give visible artwork the workers first.
 return ()=>Promise.all(previews.map(renderPreview=>renderPreview()));
}
$('#export-library').onclick=()=>{downloadBlob(new Blob([JSON.stringify(exportLibrary(state),null,2)],{type:'application/json'}),`prodegal-library-${new Date().toISOString().slice(0,10)}.json`);toast('Library backup downloaded. Keep this file somewhere safe.')};
$('#import-library').onclick=()=>$('#library-file').click();
$('#library-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;$('#import-library').disabled=true;try{
 if(file.size>50*1024*1024)throw new Error('This backup exceeds the 50 MB import limit.');
 const text=await file.text();cancelRendering();document.body.inert=true;pendingSaves++;const result=importLibrary(state,text);
 // Commit storage before changing the current library, so quota failures are atomic.
 await persist(result.state,true);
 cancelRendering();state=result.state;initTitles(state);selectedFolder='all';view='saved';showGallery();toast(`Imported ${result.added} favorites; ${result.duplicates} already saved. Existing favorites and feedback were kept.`);
 }catch(error){toast(`Import failed. Your library is unchanged. ${error.message}`)}finally{if(document.body.inert)pendingSaves--;document.body.inert=false;$('#import-library').disabled=false}};
$('#create-collection').onsubmit=e=>{e.preventDefault();const input=$('#collection-name'),name=input.value.trim();if(!name)return;const key=crypto.randomUUID();state.collections[key]={name};input.value='';save();openFolder(key)};
$('#rename-collection').onclick=()=>{const folder=state.collections[selectedFolder];if(!folder)return;const name=prompt('Collection name',folder.name)?.trim();if(!name)return;folder.name=name.slice(0,80);save();openFolder(selectedFolder)};
$('#delete-collection').onclick=()=>{if(!state.collections[selectedFolder])return;if(!confirm('Delete this collection? All of its favorites will be kept in Unfiled.'))return;deleteCollection(state,selectedFolder);save();openFolder('')};
let graphPreviewRequest=0;
function programView(g){
 const container=$('#program-view'),request=++graphPreviewRequest;container.replaceChildren();
 if(!isProgram(g)){container.textContent='This legacy artwork does not have an editable program graph.';return;}
 const button=document.createElement('button');button.className='graph-preview';button.textContent='Building graph preview…';button.disabled=true;container.append(button);
 graphImage(g).then(src=>{if(request!==graphPreviewRequest)return;const image=new Image();image.alt='Entire artwork graph. Open graph editor';image.src=src;const caption=document.createElement('span');caption.textContent='Click to edit this graph';button.replaceChildren(image,caption);button.disabled=false;button.onclick=()=>openGraphEditor(g,button);}).catch(error=>{if(request!==graphPreviewRequest)return;button.textContent='Open graph editor';button.disabled=false;button.onclick=()=>openGraphEditor(g,button);toast(error.message);});
}
function openGraphEditor(g,trigger){
 const dialog=document.createElement('dialog'),frame=document.createElement('iframe');dialog.className='graph-editor-dialog';dialog.setAttribute('aria-label','Edit artwork graph');frame.title='Artwork graph editor';frame.src='./graph-editor/?gallery';dialog.append(frame);document.body.append(dialog);
 let saving=false;
 const send=data=>frame.contentWindow.postMessage({channel:'prodegal-gallery',...data},location.origin);
 const close=()=>{window.removeEventListener('message',receive);dialog.close();dialog.remove();trigger.focus();};
 dialog.addEventListener('cancel',event=>{event.preventDefault();if(!saving)close();});
 async function receive(event){
  if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.channel!=='prodegal-editor')return;
  if(event.data.type==='ready')send({type:'load',program:g});
  if(event.data.type==='exit'&&!saving)close();
  if(event.data.type!=='save'||saving)return;
  saving=true;pendingSaves++;
  try{
   names.cancel();manualTitles.clear();titleProposals.delete(id(g));titleStatuses.delete(id(g));const result=replaceArtwork(state,g,event.data.program);
   await persist(result.state,true);cancelRendering();state=result.state;cache.clear();
   const scroll=$('#detail').scrollTop;
   close();showGallery();openArt(result.artwork);$('#detail').scrollTop=scroll;toast('Artwork changes saved.');
  }catch(error){send({type:'error',message:`Could not save changes. ${error.message} Try Save & Exit again.`});}
  finally{saving=false;pendingSaves--;}
 }
 window.addEventListener('message',receive);dialog.showModal();
}
async function openArt(g){selected=g;$('#regenerate-title').disabled=state.titles[id(g)]?.source==='pending';renderNamingStatus($('#detail-name-status'),id(g));const token=++detailToken;setTitleText($('#art-title'),displayName(g));$('#art-info').textContent=`Seed ${g.seed} · ${g.version===3?'Hybrid program graph':g.version===2?'Evolving field program':'Legacy artwork'}`;$('#large-art').textContent='Rendering a larger frozen image…';$('#download').disabled=true;programView(g);if(!$('#detail').open)$('#detail').showModal();try{const canvas=await render(g,900,message=>{if(token===detailToken)$('#large-art').textContent=message},true);if(token!==detailToken)return;$('#large-art').replaceChildren(canvas);$('#download').disabled=false}catch(e){if(token===detailToken)$('#large-art').textContent=e.message}}
function downloadBlob(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
$('#download').onclick=async()=>{const g=selected;$('#download').disabled=true;$('#download').textContent='Rendering PNG…';try{const c=await render(g,1600,message=>{$('#download').textContent=message},true),blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)throw new Error('PNG encoding failed');downloadBlob(blob,`prodegal-${g.seed}.png`);toast('1600 × 1600 PNG downloaded.')}catch(e){toast(e.message)}finally{$('#download').disabled=false;$('#download').textContent='Download PNG'}};
$('#recipe').onclick=()=>downloadBlob(new Blob([JSON.stringify({format:'prodegal-program',version:selected.version??1,title:displayName(selected),genome:encodePrograms(selected)},null,2)],{type:'application/json'}),`prodegal-${selected.seed}.json`);
$('#generate').onclick=async()=>{
 if(busy)return;const token=++galleryToken;busy=true;update();
 completeGallery(state,state.rounds[current],renderedIds);
 if(!await save()){busy=false;update();return;}
 if(token!==galleryToken)return;

 state.rounds.push(newGuidedBatch(sessionModel(state)));state.generation++;
 if(state.rounds.length>20)state.rounds.shift();
 current=state.rounds.length-1;view='explore';
 await save();if(token!==galleryToken)return;busy=false;await showGallery();
};

$('#explore').onclick=()=>switchView('explore');$('#saved').onclick=()=>switchView('saved');$('#history-tab').onclick=()=>switchView('history');$('#history').onchange=e=>{if(busy)return;current=Number(e.target.value);showGallery()};$('#restart').onclick=()=>{if(Object.keys(state.votes).length&&!confirm('Start a new search? Favorites and the Mixing Board stay in place; current feedback and collection history will reset.'))return;cancelRendering();delete state.guidedLearning;resetFeedback(state,newGuidedBatch(sessionModel(state)));current=0;view='explore';save();showGallery()};$('#about').onclick=()=>$('#about-dialog').showModal();document.querySelectorAll('dialog').forEach(d=>{d.querySelector('.close').onclick=()=>d.close();d.onclick=e=>{if(e.target===d){const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}}});save();startGallery();

function hybridProgramView(g,container){const root=g.graph.nodes[g.graph.root];const add=(heading,body)=>{const section=document.createElement('section'),h=document.createElement('strong'),p=document.createElement('p');h.textContent=heading;p.textContent=body;section.append(h,p);container.append(section)};add('Automatic combination',METHODS[root.method]+(root.stack.length?' with '+root.stack.map(m=>METHODS[m]).join(', '):''));if(root.pipeline?.length)add('Output stages',root.pipeline.map(describeStage).join(' → '));if(root.symmetry)add('Output mapping',spatialLabel(root.symmetry));add('Inherited programs',`${root.a} × ${root.b}. ${root.reverse?'B supplies structure; A supplies material.':'A supplies structure; B supplies material.'}`);add('Reusable representations','Color, coverage, height, normals, density, boundaries, feature distance, velocity, orientation, and chemical concentrations.');add('Spatial control expression',JSON.stringify(root.mask,null,2));if(g.audit)add('Visible contribution check',`Neutralizing A changes pixels by ${(g.audit.a*100).toFixed(1)}%; neutralizing B by ${(g.audit.b*100).toFixed(1)}% RMS at ${g.audit.resolution}×${g.audit.resolution}. ${g.audit.passed?'Both exceed the contribution threshold.':'Exploratory variation; weak contribution.'} This measures influence, not human-recognizable style.`);add('Ancestry',`${Object.keys(g.graph.nodes).length} reusable nodes. Save program includes the entire graph.`)}

function describeStage(s){return s.op==='deform'?'Deform: '+s.warps.map(w=>w.type).join(', '):s.op==='transform'?spatialLabel(s.symmetry):(labels[s.op]??s.op)+(s.mask?' masked by '+describe(s.mask):'');}
