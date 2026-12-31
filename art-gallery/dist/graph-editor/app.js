import {channelLabel,describe,portLabel} from './field-types.js';
import {connections} from './connections.js';
import {nodeMenu} from './node-menu.js';
import {wire,deleteNode,addNode} from './wiring.js';
import {EditorHistory,nodeKey} from './editor.js?v=warp-distance-1';
import {parameterControl,groupParameterRows} from './parameter-controls.js?v=warp-distance-1';
import {nodeDescription} from './help.js?v=warp-distance-1';
import {setupInspectorTooltips} from './tooltips.js';
import {layoutInput,applyLayout,connectionPoints,routePath} from './layout.js';
import {restoreImageForks} from './engine/image-graph.js';
import {renameOperations} from './engine/operation-names.js?v=warp-distance-1';
import {buildGraph,title,outputLabel} from './graph.js?v=warp-distance-1';
import {examples} from './examples.js?v=warp-distance-1';
import {parameterSections} from './inspector.js?v=warp-distance-1';
import {palettes} from './engine/genetics.js?v=warp-distance-1';
import {setupSplitter} from './splitter.js';
import {readSettings,saveSettings,backendLabel} from './settings.js';
import {validateProgram} from './engine/hybrid-genome.js';
const $=s=>document.querySelector(s),graph=$('#graph'),world=$('#world'),canvas=$('canvas'),ctx=canvas.getContext('2d');
let storage;try{storage=window.localStorage;}catch{}
const settings=readSettings(storage);
const epochDraw=new URLSearchParams(location.search).get('epoch9');
const runKey=new URLSearchParams(location.search).has("nearest9")?"nearest9":new URLSearchParams(location.search).has("coverage9")?"coverage9":new URLSearchParams(location.search).has("sl9")?"sl9":new URLSearchParams(location.search).has("mmd9")?"mmd9":new URLSearchParams(location.search).has("prune9")?"prune9":new URLSearchParams(location.search).has("sat9")?"sat9":new URLSearchParams(location.search).has('triple9')?'triple9':'continuous9';
const continuousDraw=new URLSearchParams(location.search).get(runKey);
const pretrainId=new URLSearchParams(location.search).get('pretraining');
const drawId=pretrainId??epochDraw??continuousDraw??new URLSearchParams(location.search).get('rloo');
const exampleIndex=examples.findIndex(e=>e.name===new URLSearchParams(location.search).get('example'));
const draftKey='prodegal.graph-editor.draft'+(exampleIndex<0?'':'.'+examples[exampleIndex].name);
const previewSize=pretrainId||epochDraw||continuousDraw?900:drawId?512:420;
if(drawId){
 canvas.width=canvas.height=previewSize;
 $('#size').textContent=previewSize+' × '+previewSize;
}
const searchId=new URLSearchParams(location.search).get('search');
const experimentId=new URLSearchParams(location.search).get('experiment')??searchId;
const galleryMode=new URLSearchParams(location.search).has('gallery')&&parent!==window;
const tellGallery=data=>parent.postMessage({channel:'prodegal-editor',...data},location.origin);
let model,selected,worker,renderTimer,busy=false,job=0,lastResult,view={x:30,y:30,k:1},cache=new Map();
const buttons=new Map();
let history,documentKey='example:0',dirty=false;const documents=new Map();let initialValues=new Map();
const wiring=connections(graph,()=>model,buttons,async(edits,pair)=>{
 history.replace(history.program,edits);
 persist();
 if(await load(history.program,{editing:true}))wiring.open(pair.source,pair.target);
},(...args)=>menu.open(...args));
const menu=nodeMenu(graph,()=>model,async(record,context,point,strict)=>{
 if(model.nodes.length>=1500){$('#message').textContent='Graph size limit reached.';return;}
 cancelAnimationFrame(editFrame);
 const rect=world.getBoundingClientRect();
 const x=(point.x-rect.left)/view.k,y=(point.y-rect.top)/view.k;
 const inserting=context.source&&context.target;
 const width=280,height=Math.max(106,48+Math.ceil(title(record.op).length/13)*28);
 const left=x-(inserting||!context.source&&!context.target?width/2:context.target?width:0);
 // Short edges usually have less than a node's width between their endpoints.
 // Find the closest open row without moving either endpoint.
 let top=y-height/2;
 if(inserting){
  const clear=t=>model.nodes.every(n=>left+width+16<n.x||left>n.x+n.width+16||t+height+16<n.y||t>n.y+n.height+16);
  for(let step=1;!clear(top);step++){
   const offset=Math.ceil(step/2)*(height+32);
   top=y-height/2+(step%2?offset:-offset);
  }
 }
 record.position={x:left,y:top};
 const {edits,changes}=addNode(model,record,context,strict);
 history.replace(history.program,edits);persist();
 if(await load(history.program,{editing:true,selectId:record.target})){
  if(!inserting&&changes.length){
   const {source,target}=changes[0];
   const a=model.byId.get(source),b=model.byId.get(target);
   if(changes.length>1||b.sockets.length>1||a.outputs.length>1)wiring.open(source,target);
  }
  graph.focus({preventScroll:true});
 }
},()=>wiring.close());
function removeSelected(){
 if(!model||selected===model.root||drag||!model.byId.has(selected))return;
 cancelAnimationFrame(editFrame);
 const n=model.byId.get(selected);
 // Layout is transient. Keep deleted positions per document for undo.
 history.removedPositions??=new Map();
 history.removedPositions.set(nodeKey(n),{x:n.x,y:n.y,initialPosition:n.initialPosition});
 history.replace(history.program,deleteNode(model,selected));
 persist();
 load(history.program,{editing:true});
}
function updateHistory(){ dirty=!!history&&history.signature()!==history.savedJSON; $('#undo').disabled=!history?.undoStack.length;$('#redo').disabled=!history?.redoStack.length;$('#save').disabled=!history||!!model?.byId.get(model.root).blocked||(galleryMode&&!dirty);$('#save').textContent=galleryMode?'Save & Exit':dirty?'Save JSON *':'Save JSON'; }
function persist(){if(galleryMode||experimentId||drawId)return;try{storage?.setItem(documentKey==='example:'+exampleIndex?draftKey:'prodegal.graph-editor.draft',JSON.stringify({...history.snapshot(),name:$('#examples').selectedOptions[0]?.textContent??'Edited graph'}));}catch{}}
let editFrame;function commitParameter(node,changes){if(!history.commit(node,changes))return;dirty=true;persist();cancelAnimationFrame(editFrame);editFrame=requestAnimationFrame(()=>load(history.program,{editing:true}));updateHistory();}

const hideInspectorTooltip=setupInspectorTooltips($('#preview-panel'));
$('#selection').tabIndex=0;
function transform(){world.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.k})`;$('#zoom').textContent=Math.round(view.k*100)+'%';}
function fit(){
 if(!model)return;
 const lookup=new Map(model.nodes.map(n=>[n.id,n])),points=model.connections.flatMap(e=>connectionPoints(e,lookup));
 const left=Math.min(...model.nodes.map(n=>n.x),...points.map(p=>p.x)),top=Math.min(...model.nodes.map(n=>n.y),...points.map(p=>p.y));
 const width=Math.max(...model.nodes.map(n=>n.x+n.width),...points.map(p=>p.x))-left,height=Math.max(...model.nodes.map(n=>n.y+n.height),...points.map(p=>p.y))-top;
 view.k=Math.min(1.2,Math.max(.12,Math.min((graph.clientWidth-90)/width,(graph.clientHeight-110)/height)));view.x=(graph.clientWidth-width*view.k)/2-left*view.k;view.y=(graph.clientHeight-height*view.k)/2-top*view.k;transform();
}
function updateLinks(){const lookup=new Map(model.nodes.map(n=>[n.id,n]));for(const [i,e] of model.connections.entries()){const d=routePath(connectionPoints(e,lookup),model.nodes);for(const path of $('#links').children[i].querySelectorAll('path'))path.setAttribute('d',d);}}
const sectionState=new Map();
let hoveredEdge=null,hoveredRow=null,focusedRow=null;
function refreshHighlights(){
 const single=hoveredEdge===null?(hoveredRow??focusedRow):null,index=hoveredEdge??(single?Number(single.dataset.edge):null);
 for(const [i,edge] of Array.from($('#links').children).entries())edge.classList.toggle('hovered',i===index);
 for(const row of $('#parameters').querySelectorAll('.parameter'))row.classList.toggle('highlighted',index!==null&&(single?row===single:Number(row.dataset.edge)===index));
 for(const section of $('#parameters').querySelectorAll('details'))section.querySelector('summary').classList.toggle('highlighted',!section.open&&!!section.querySelector('.parameter.highlighted'));
}
function highlightEdge(index,onlyRow=null){hoveredEdge=onlyRow?null:index;hoveredRow=onlyRow;refreshHighlights();}
function clearPointerHover(){hoveredEdge=null;hoveredRow=null;refreshHighlights();}
function clearEdgeHover(){hoveredEdge=null;hoveredRow=null;focusedRow=null;refreshHighlights();}

function positionNode(n){const button=buttons.get(n.id);button.style.left=n.x+'px';button.style.top=n.y+'px';}

function zoom(factor,x=graph.clientWidth/2,y=graph.clientHeight/2){const k=Math.min(2.5,Math.max(.1,view.k*factor));view.x=x-(x-view.x)*k/view.k;view.y=y-(y-view.y)*k/view.k;view.k=k;transform();}
function updateBackend(){ $('#backend').textContent=backendLabel(lastResult,settings.renderer);$('#render-time').textContent=lastResult?Math.round(lastResult.milliseconds)+' ms':'—'; }
function showPixels(result){lastResult=result;ctx.putImageData(new ImageData(result.pixels,previewSize,previewSize),0,0);canvas.setAttribute('aria-busy','false');$('#render-status').textContent='';updateBackend();}
let pendingPreview=null;
function stopWorker(){pendingPreview=null;worker?.terminate();worker=null;busy=false;}
function renderNode(n,request,cacheKey=n.id){
 if(busy){pendingPreview={n,request,cacheKey};return;}
 const current=worker??=new Worker(new URL('./worker.js?v=warp-distance-1',import.meta.url),{type:'module'});busy=true;
 current.onmessage=({data})=>{
  if(current!==worker)return;
  if(data.progress){if(data.job===job&&selected===data.id)$('#render-status').textContent=data.progress;return;}
  busy=false;
  if(data.error){const next=pendingPreview;stopWorker();if(data.job===job){$('#render-status').textContent=data.error;canvas.setAttribute('aria-busy','false');}else if(next&&next.request===job)renderNode(next.n,next.request,next.cacheKey);return;}
  cache.set(cacheKey,data);if(cache.size>160)cache.delete(cache.keys().next().value);if(data.job===job&&selected===data.id)showPixels(data);
  const next=pendingPreview;pendingPreview=null;if(next&&next.request===job)renderNode(next.n,next.request,next.cacheKey);
 };
 current.onerror=()=>{if(current!==worker)return;const next=pendingPreview;stopWorker();if(request===job){$('#render-status').textContent='Preview could not be rendered.';canvas.setAttribute('aria-busy','false');}else if(next&&next.request===job)renderNode(next.n,next.request,next.cacheKey);};
 current.postMessage({job:request,id:n.id,preview:n.preview,size:previewSize,renderer:settings.renderer});
} 
function select(id,output=null){
 if($('#parameters').contains(document.activeElement))document.activeElement.blur();
 hideInspectorTooltip();
 selected=id;const original=model.nodes.find(n=>n.id===id);output=original.outputs.includes(output)?output:original.outputs.includes('color')?'color':original.outputs[0]??null;const n=output===null?original:{...original,label:original.label,preview:original.channelPreviews?.[output]??{type:'field',expr:{op:'artworkChannel',artwork:original.preview.program,channel:output}}},cacheKey=id+':'+(output??'node');for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(key===id));for(const edge of $('#links').children)edge.classList.toggle('active',edge.dataset.target===id||edge.dataset.source===id);
 const channelSelect=$('#preview-channel');channelSelect.replaceChildren();for(const key of original.outputs)channelSelect.add(new Option(channelLabel(original,key),key));channelSelect.value=output??'';channelSelect.hidden=original.outputs.length<2;$('#selection').textContent=n.label;$('#selection').dataset.help=nodeDescription(original);canvas.setAttribute('aria-label',n.label+' output');$('#parameters').replaceChildren();
 clearEdgeHover();
 const types=document.createElement('details');types.className='field-info';
 const caption=document.createElement('summary');
 caption.textContent=output?'Output · '+describe(original.fields[output]):'Input types';
 types.append(caption);
 for(const e of original.incoming){
  const source=model.byId.get(e.source),row=document.createElement('div');
  row.textContent=portLabel(e.port)+' · '+describe(source.fields[e.output]);types.append(row);
 }
 if(!original.incoming.length)types.open=true;
 const controls=document.createElement('div');controls.className='node-controls';controls.append(types);
 if(id!==model.root){
  const remove=document.createElement('button');remove.id='delete-node';remove.type='button';
  remove.textContent='Delete node';remove.setAttribute('aria-label','Delete node · '+original.label);
  remove.dataset.help='Remove '+original.label+' and its connections. Undo restores them.';
  remove.onclick=removeSelected;controls.append(remove);
 }
 $('#parameters').append(controls);
 if(original.sharedCopies>1){const note=document.createElement('p');note.textContent=`Shared expression · ${original.sharedCopies} uses. Parameter edits update every use.`;$('#parameters').append(note);}
 for(const section of parameterSections(n,model,palettes)){
  const list=document.createElement('dl');
  if(section.label){
   const details=document.createElement('details'),summary=document.createElement('summary'),key=id+':'+section.label;
   details.className='parameter-section';details.open=sectionState.get(key)??true;summary.textContent=section.label;
   details.append(summary,list);$('#parameters').append(details);
   details.ontoggle=()=>{sectionState.set(key,details.open);hideInspectorTooltip();clearEdgeHover();};
  }else{list.className='plain-parameters';$('#parameters').append(list);}
  for(const row of groupParameterRows(section.rows)){
  const item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');item.className='parameter';if(row.disabled){item.classList.add('disabled');item.setAttribute('aria-disabled','true');}dt.dataset.help=row.description;item.tabIndex=0;dt.textContent=row.label;
  if(row.edge!==undefined){item.classList.add('driven');item.dataset.edge=row.edge;item.onclick=()=>{const c=model.connections[row.edge];if(c)wiring.open(c.source,c.target);};item.tabIndex=0;dd.textContent='From '+row.source;item.onpointerenter=()=>highlightEdge(row.edge,item);item.onpointerleave=clearPointerHover;item.onfocus=()=>{focusedRow=item;refreshHighlights();};item.onblur=()=>{focusedRow=null;refreshHighlights();};}
  else if(row.edit&&history){const initialKey=nodeKey(original)+':'+JSON.stringify(row.edit.path);if(!initialValues.has(initialKey))initialValues.set(initialKey,row.edit.value);const control=parameterControl(original,row,{commit:changes=>commitParameter(original,changes),palettes,initial:initialValues.get(initialKey)});if(control){dd.className='editable-value';dd.append(control);item.tabIndex=-1;}else if(row.colors){dd.className='palette-swatches';for(const color of row.colors){const swatch=document.createElement('span');swatch.style.backgroundColor=color;dd.append(swatch);}}else{dd.textContent=row.value;if(!row.disabled)dt.dataset.help+=' This value is fixed by the original compatibility recipe.';}}
  else if(row.colors){dd.className='palette-swatches';dd.setAttribute('aria-label','Palette: '+row.colors.join(', '));for(const color of row.colors){const swatch=document.createElement('span');swatch.style.backgroundColor=color;dd.append(swatch);}}
  else dd.textContent=row.value;
  item.append(dt,dd);list.append(item);
  }
 }
 clearTimeout(renderTimer);const request=++job;pendingPreview=null;
 if(original.blocked){ctx.clearRect(0,0,previewSize,previewSize);canvas.setAttribute('aria-busy','false');$('#render-status').textContent=original.issue||'Resolve upstream errors to preview';return;}
 if(cache.has(cacheKey)){showPixels(cache.get(cacheKey));return;}ctx.clearRect(0,0,previewSize,previewSize);canvas.setAttribute('aria-busy','true');$('#render-status').textContent='Rendering…';
 renderTimer=setTimeout(()=>renderNode(n,request,cacheKey),40);
}
let layoutWorker,loadRequest=0,cancelLayout;
function computeLayout(next){
 cancelLayout?.();
 return new Promise((resolve,reject)=>{
  const current=new Worker(new URL('./layout-worker.js',import.meta.url));layoutWorker=current;
  const finish=(error,result)=>{current.terminate();if(layoutWorker===current){layoutWorker=null;cancelLayout=null;}error?reject(error):resolve(result);};
  cancelLayout=()=>finish(new Error('Layout superseded'));
  current.onmessage=({data})=>finish(data.error?new Error(data.error):null,data.result);
  current.onerror=()=>finish(new Error('Could not calculate graph layout.'));
  current.postMessage(layoutInput(next));
 });
}
async function load(program,{editing=false,restoreHistory=null,selectId=null}={}){
 menu.hide();
 const oldModel=model,oldSelected=model?.nodes.find(n=>n.id===selected),oldOutput=$('#preview-channel').value,oldView={...view},oldScroll=$('#preview-panel').scrollTop;
 if(!editing)sectionState.clear();
 const request=++loadRequest;
 try{
 validateProgram(program);const edits=editing?history.edits:restoreHistory?.edits??(documentKey==='draft'?draft.edits:[])??[];
 const next=wire(buildGraph(program),edits);
 try{validateProgram(next.result);}catch(error){const root=next.byId.get(next.root);root.issue=error.message;root.blocked=true;}
 if(next.nodes.length>1500)throw new Error('This graph is too large to display.');
 if(editing&&oldModel){const previous=new Map(oldModel.nodes.map(n=>[nodeKey(n),n]));for(const n of next.nodes){const old=previous.get(nodeKey(n))??history.removedPositions?.get(nodeKey(n))??(n.added?n:null);Object.assign(n,old?{x:old.x,y:old.y,initialPosition:old.initialPosition}:{x:oldSelected?.x??30,y:(oldSelected?.y??30)+next.nodes.indexOf(n)*10,initialPosition:{x:30,y:30}});}next.width=oldModel.width;next.height=oldModel.height;for(const e of next.connections){const old=oldModel.connections.find(x=>x.source===e.source&&x.target===e.target);if(old)e.route=old.route;}}
 else{$('#message').textContent='Arranging…';$('#layout').disabled=true;applyLayout(next,await computeLayout(next));}if(request!==loadRequest)return;
 if(!editing){history=restoreHistory??new EditorHistory(next.program,edits);initialValues=history.initialValues??=new Map();if(documentKey==='draft'&&!restoreHistory)history.savedJSON=null;documents.set(documentKey,history);}else history.program=next.program;updateHistory();
 if(drag){const pointer=drag.pointer;drag=null;graph.classList.remove('dragging');if(graph.hasPointerCapture(pointer))graph.releasePointerCapture(pointer);}clearTimeout(renderTimer);stopWorker();model=next;updateHistory();cache.clear();lastResult=null;updateBackend();buttons.clear();$('#nodes').replaceChildren();$('#links').replaceChildren();
 for(const n of model.nodes){const button=document.createElement('button');button.className='node';button.dataset.kind=n.kind;button.dataset.op=n.op;button.dataset.node=n.id;button.dataset.noInputs=String(!n.inputs.length);button.dataset.noOutputs=String(!n.outputs.length);button.style.width=n.width+'px';button.style.left=n.x+'px';button.style.top=n.y+'px';button.setAttribute('aria-pressed','false');const strong=document.createElement('strong');strong.textContent=n.label;const heading=document.createElement('span');heading.className='node-heading';heading.append(strong);button.append(heading);const small=document.createElement('small');small.textContent=n.op==='output'?'Color field':n.kind;heading.append(small);if(n.op!=='output'){const stamp=document.createElement('span');stamp.className='node-stamp';stamp.setAttribute('aria-hidden','true');heading.append(stamp);}button.style.height=n.height+'px';for(const [connected,kind] of [[n.sockets.length,'in'],[n.outputs.length,'out']])if(connected){const dot=document.createElement('i');dot.className='port '+kind;dot.style.top=(n.height/2-3.5)+'px';dot.setAttribute('aria-hidden','true');button.append(dot);}button.onfocus=()=>{const left=n.x*view.k+view.x,right=left+n.width*view.k,top=n.y*view.k+view.y;if(left<0||right>graph.clientWidth||top<0||top+70*view.k>graph.clientHeight){view.x=(graph.clientWidth-n.width*view.k)/2-n.x*view.k;view.y=(graph.clientHeight-70*view.k)/2-n.y*view.k;transform();}};button.onclick=e=>{select(n.id);};$('#nodes').append(button);buttons.set(n.id,button);}
 for(const [index,e] of model.connections.entries()){
  const group=document.createElementNS('http://www.w3.org/2000/svg','g');group.dataset.source=e.source;group.dataset.target=e.target;group.dataset.edge=index;group.classList.add('edge');
  for(const className of ['edge-line','edge-hit']){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.classList.add(className);group.append(path);}
  group.onpointerenter=()=>{if(!drag)highlightEdge(index);};
  group.onpointerleave=clearPointerHover;$('#links').append(group);
 }updateLinks();wiring.mount();
 const errors=model.nodes.filter(n=>n.issue),unused=model.nodes.filter(n=>!n.used);
 const message=$('#message');
 message.textContent=[errors.length&&errors.length+' error'+(errors.length===1?'':'s'),unused.length&&unused.length+' unused'].filter(Boolean).join(' · ');

 view=editing?oldView:{x:28,y:Math.max(30,(graph.clientHeight-model.height*.85)/2),k:.85};transform();const selection=editing?model.nodes.find(n=>nodeKey(n)===nodeKey(oldSelected??{})):null;select(selectId??selection?.id??model.root,editing&&!selectId?oldOutput:null);if(editing)$('#preview-panel').scrollTop=selectId?0:oldScroll;return true;
 }catch(error){if(request===loadRequest)$('#message').textContent=error.message;return false;}
 finally{if(request===loadRequest)$('#layout').disabled=false;}
}
const exampleGroups=new Map();
for(const [i,example] of examples.entries()){
 const groupName=example.group??'Examples';
 if(!exampleGroups.has(groupName)){const group=document.createElement('optgroup');group.label=groupName;exampleGroups.set(groupName,group);$('#examples').append(group);}
 exampleGroups.get(groupName).append(new Option(example.name,String(i)));
}
$('#examples').onchange=()=>{const index=Number($('#examples').value);if(Number.isInteger(index)&&examples[index]){documentKey='example:'+index;const saved=documents.get(documentKey);load(saved?.program??examples[index].program,{restoreHistory:saved});}else{const saved=documents.get($('#examples').value);if(saved){documentKey=$('#examples').value;load(saved.program,{restoreHistory:saved});}}};
$('#open').onclick=()=>$('#file').click();
async function openFile(file){if(galleryMode||!file)return;try{if(file.size>5e6)throw new Error('Choose a JSON file smaller than 5 MB.');const data=JSON.parse(await file.text());const program=renameOperations(data.genome??data.g??data);documentKey='file:'+file.name+':'+Date.now();if(!await load(program))return;const option=new Option(file.name,documentKey);$('#examples').add(option);$('#examples').value=documentKey;}catch(error){$('#message').textContent=error.message;}finally{$('#file').value='';}}
$('#file').onchange=e=>openFile(e.target.files[0]);
graph.ondragover=e=>e.preventDefault();graph.ondrop=e=>{e.preventDefault();openFile(e.dataTransfer.files[0]);};
$('#layout').onclick=async()=>{
 if(!model)return;
 const current=model,revision=loadRequest,button=$('#layout');
 button.disabled=true;
 try{
  const result=await computeLayout(current);
  if(revision!==loadRequest||current!==model)return;
  wiring.close();
  applyLayout(current,result);
  for(const n of current.nodes)positionNode(n);
  updateLinks();
 }catch(error){
  if(revision===loadRequest)$('#message').textContent=error.message;
 }finally{
  if(revision===loadRequest)button.disabled=false;
 }
};
$('#fit').onclick=fit;$('#plus').onclick=()=>zoom(1.2);$('#minus').onclick=()=>zoom(1/1.2);
graph.addEventListener('wheel',e=>{e.preventDefault();if(drag)return;const rect=graph.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0015),e.clientX-rect.left,e.clientY-rect.top);},{passive:false});
graph.tabIndex=-1;
graph.addEventListener('keydown',e=>{
 if(!['Delete','Backspace'].includes(e.key)||e.defaultPrevented||wiring.active||drag||
    e.repeat||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return;
 if(e.target!==graph&&(!e.target.matches('.node')||e.target.dataset.node!==selected))return;
 e.preventDefault();removeSelected();
});
let drag=null;
graph.onpointerdown=e=>{
 if(e.button!==0||drag||e.target.closest('.edge'))return;
 clearEdgeHover();
 const button=e.target.closest('.node');
 if(button){
  if(button.dataset.node!==selected)select(button.dataset.node);
  graph.focus({preventScroll:true});
 }
 const node=button?model.nodes.find(n=>n.id===selected):null;
 e.preventDefault();drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,vx:view.x,vy:view.y,node,nx:node?.x,ny:node?.y,moved:false};
 graph.setPointerCapture(e.pointerId);
};
graph.onpointermove=e=>{
 if(!drag||e.pointerId!==drag.pointer)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.moved&&Math.hypot(dx,dy)<3)return;
 drag.moved=true;graph.classList.add('dragging');
 if(drag.node){drag.node.x=drag.nx+dx/view.k;drag.node.y=drag.ny+dy/view.k;positionNode(drag.node);updateLinks();}
 else{view.x=drag.vx+dx;view.y=drag.vy+dy;transform();}
};
function endDrag(e){if(!drag||e.pointerId!==drag.pointer)return;drag=null;graph.classList.remove('dragging');if(graph.hasPointerCapture(e.pointerId))graph.releasePointerCapture(e.pointerId);}
graph.onpointerup=graph.onpointercancel=graph.onlostpointercapture=endDrag;

document.addEventListener('keydown',e=>{if(e.target.closest('#graph-diagnostic')||document.querySelector('dialog[open]'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea')){e.preventDefault();(e.shiftKey?$('#redo'):$('#undo')).click();return;}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'&&!e.target.matches('input,textarea')){e.preventDefault();$('#redo').click();return;}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();$('#save').click();return;}if(e.target.matches('input,select')||e.ctrlKey||e.metaKey||e.altKey)return;if(e.key.toLowerCase()==='f')fit();if(e.key==='+'||e.key==='=')zoom(1.2);if(e.key==='-')zoom(1/1.2);});
$('#preview-channel').onchange=e=>{if(selected)select(selected,e.target.value||null);};
$('#renderer').value=settings.renderer;
$('#settings').onclick=()=>{$('#settings-dialog').showModal();};
$('#close-settings').onclick=()=>$('#settings-dialog').close();
$('#settings-dialog').addEventListener('click',e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close();});
$('#renderer').onchange=()=>{settings.renderer=$('#renderer').value;saveSettings(storage,settings);clearTimeout(renderTimer);stopWorker();cache.clear();lastResult=null;updateBackend();if(selected)select(selected);};
window.addEventListener('pagehide',()=>{clearTimeout(renderTimer);stopWorker();cancelLayout?.();});
setupSplitter($('main'),$('#divider'),$('#toggle-inspector'),hideInspectorTooltip);
$('#undo').onclick=()=>{if(history?.undo()){dirty=true;persist();load(history.program,{editing:true});updateHistory();}};
$('#redo').onclick=()=>{if(history?.redo()){dirty=true;persist();load(history.program,{editing:true});updateHistory();}};
$('#save').onclick=()=>{if(!history)return;if(galleryMode){document.activeElement?.blur();updateHistory();if(!dirty)return;$('#save').disabled=true;tellGallery({type:'save',program:history.export(model.result)});return;}const url=URL.createObjectURL(new Blob([JSON.stringify(history.export(model.result),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=($('#examples').selectedOptions[0]?.textContent??'artwork').replace(/\.json$/i,'')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);history.savedJSON=history.signature();updateHistory();};
let draft;try{draft=JSON.parse(storage?.getItem(draftKey));if(draft)validateProgram(draft.program);}catch{draft=null;}
if(galleryMode){
 document.body.classList.add('gallery-mode');
 for(const selector of ['#examples','#open','#file'])$(selector).hidden=true;
 const exit=document.createElement('button');exit.textContent='Exit without Saving';exit.id='exit';exit.onclick=()=>tellGallery({type:'exit'});$('#save').after(exit);
 $('#save').textContent='Save & Exit';
 window.addEventListener('message',async event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.channel!=='prodegal-gallery')return;
 if(event.data.type==='load'){documentKey='gallery';if(await load(event.data.program))fit();}
 if(event.data.type==='error'){$('#message').textContent=event.data.message;updateHistory();}
 });tellGallery({type:'ready'});
}else if(drawId){
 (async()=>{try{
  if(epochDraw){
   if(!/^\d{1,3}$/.test(epochDraw))throw Error('Invalid draw ID.');
   const response=await fetch('../graph-numbers/data/epoch9/draws.json');
   if(!response.ok)throw Error('Epoch 9 report unavailable.');
   const draw=(await response.json())[Number(epochDraw)];
   if(!draw?.g)throw Error('Graph unavailable.');
   documentKey='epoch9:'+drawId;
   document.title='Epoch 9 · Draw '+(Number(drawId)+1);
   $('#examples').add(new Option(document.title,documentKey));
   $('#examples').value=documentKey;
   if(await load(restoreImageForks(renameOperations(draw.g))))fit();
   return;
  }
  if(pretrainId){
   if(!/^\d+$/.test(pretrainId))throw Error('Invalid pretraining ID.');
   const result=await fetch('../graph-training/rloo/keeper-e10/grammar-live/score-graphs/'+pretrainId+'.json');
   if(!result.ok)throw Error('Pretraining graph unavailable.');
   documentKey='pretraining:'+pretrainId;
   document.title='Pretraining · Draw '+pretrainId;
   $('#examples').add(new Option(document.title,documentKey));
   $('#examples').value=documentKey;
   if(await load(restoreImageForks(renameOperations(await result.json()))))fit();
   return;
  }
  if(!/^\d+-\d+$/.test(drawId))throw Error('Invalid RLOO draw ID.');
  const response=await fetch(continuousDraw?'../graph-training/rloo/keeper-e10/'+runKey+'/'+drawId.replace('-','/')+'.json':'../graph-training/rloo/programs/'+drawId+'.json',{cache:'no-store'});
  if(!response.ok)throw Error('Draw unavailable. Check the RLOO dashboard sync and reload.');
  const [step,index]=drawId.split('-');
  documentKey='rloo:'+drawId;
  document.title='RLOO · Step '+step+' · Draw '+index;
  $('#examples').add(new Option(document.title,documentKey));
  $('#examples').value=documentKey;
  if(await load(restoreImageForks(renameOperations(await response.json()))))fit();
 }catch(error){$('#message').textContent=error.message;}})();
}else if(experimentId){
 (async()=>{try{
  const searchMatch=searchId?.match(/^i(\d+)-(search|validation|final)-\d+$/);
  if(searchId&&!searchMatch||!searchId&&!/^v[456]-\d+$/.test(experimentId))throw Error('Invalid experiment artwork ID.');
  const path=searchMatch?'../generator-search/iterations/'+searchMatch[1]+'/programs/':'../aesthetic-review/programs/';
  const url=path+encodeURIComponent(experimentId)+'.json';
  const packed=searchMatch&&new URLSearchParams(location.search).has('packed');
  const bundle=Boolean(searchMatch);
  let response=await fetch(packed&&bundle?path.slice(0,-1)+'.json.gz':url+(packed?'.gz':''));
  if(!response.ok&&searchMatch&&!packed)response=await fetch(bundle?path.slice(0,-1)+'.json.gz':url+'.gz');
  if(!response.ok)throw Error('Could not load experiment graph.');
  const bytes=new Uint8Array(await response.arrayBuffer());
  const result=await new Response(bytes[0]===31&&bytes[1]===139?
   new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes).json();
  const data=result.genome?result:result[experimentId];
  documentKey='experiment:'+experimentId;
  $('#examples').add(new Option(experimentId+' (experiment)',documentKey));$('#examples').value=documentKey;
  if(await load(renameOperations(data.genome)))fit();
 }catch(error){$('#message').textContent=error.message;}})();
}else if(exampleIndex>=0){
 documentKey='example:'+exampleIndex;$('#examples').value=String(exampleIndex);
 load(draft?.program??examples[exampleIndex].program,{restoreHistory:draft?new EditorHistory(draft.program,draft.edits):null}).then(ok=>{if(ok)fit();});
}else if(draft){documentKey='draft';$('#examples').add(new Option(draft.name+' (draft)','draft'));$('#examples').value='draft';load(draft.program);}else load(examples[0].program);
