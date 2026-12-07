import {buildGraph,title} from './graph.js';
import {examples} from './examples.js';
import {inputLabel,parameterRows} from './inspector.js';
import {palettes} from './engine/genetics.js?v=composable-fast-1';
import {setupSplitter} from './splitter.js';
import {readSettings,saveSettings,backendLabel} from './settings.js';
import {validateProgram} from './engine/hybrid-genome.js';
const $=s=>document.querySelector(s),graph=$('#graph'),world=$('#world'),canvas=$('canvas'),ctx=canvas.getContext('2d');
let storage;try{storage=window.localStorage;}catch{}
const settings=readSettings(storage);
let model,selected,worker,renderTimer,busy=false,job=0,lastResult,view={x:30,y:30,k:1},cache=new Map();
const buttons=new Map();
function transform(){world.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.k})`;$('#zoom').textContent=Math.round(view.k*100)+'%';}
function fit(){if(!model)return;const left=Math.min(...model.nodes.map(n=>n.x)),top=Math.min(...model.nodes.map(n=>n.y)),width=Math.max(...model.nodes.map(n=>n.x+176))-left,height=Math.max(...model.nodes.map(n=>n.y+buttons.get(n.id).offsetHeight))-top;view.k=Math.min(1.2,Math.max(.12,Math.min((graph.clientWidth-90)/width,(graph.clientHeight-110)/height)));view.x=(graph.clientWidth-width*view.k)/2-left*view.k;view.y=(graph.clientHeight-height*view.k)/2-top*view.k;transform();}
function inputY(node,index){return 32+(index-(node.inputs.length-1)/2)*10;}
function updateLinks(){const lookup=new Map(model.nodes.map(n=>[n.id,n]));for(const [i,e] of model.edges.entries()){const a=lookup.get(e.source),b=lookup.get(e.target),x=a.x+176,y=a.y+32,xx=b.x,yy=b.y+inputY(b,b.inputs.findIndex(([port,id])=>port===e.port&&id===e.source));for(const path of $('#links').children[i].querySelectorAll('path'))path.setAttribute('d',y===yy?`M ${x} ${y} L ${xx} ${yy}`:`M ${x} ${y} C ${x+50} ${y}, ${xx-50} ${yy}, ${xx} ${yy}`);}}
function highlightEdge(index){for(const [i,edge] of Array.from($('#links').children).entries())edge.classList.toggle('hovered',i===index);for(const row of $('#parameters').children)row.classList.toggle('highlighted',index!==null&&Number(row.dataset.edge)===index);}
function clearEdgeHover(){highlightEdge(null);$('#edge-tooltip').hidden=true;}
function positionTooltip(e){const tip=$('#edge-tooltip');if(tip.hidden)return;tip.style.left=Math.max(8,Math.min(e.clientX+14,window.innerWidth-tip.offsetWidth-8))+'px';tip.style.top=Math.max(8,Math.min(e.clientY+14,window.innerHeight-tip.offsetHeight-8))+'px';}
function positionNode(n){const button=buttons.get(n.id);button.style.left=n.x+'px';button.style.top=n.y+'px';}

function zoom(factor,x=graph.clientWidth/2,y=graph.clientHeight/2){const k=Math.min(2.5,Math.max(.1,view.k*factor));view.x=x-(x-view.x)*k/view.k;view.y=y-(y-view.y)*k/view.k;view.k=k;transform();}
function updateBackend(){ $('#backend').textContent=backendLabel(lastResult,settings.renderer);$('#render-time').textContent=lastResult?Math.round(lastResult.milliseconds)+' ms':'—'; }
function showPixels(result){lastResult=result;ctx.putImageData(new ImageData(result.pixels,420,420),0,0);canvas.setAttribute('aria-busy','false');$('#render-status').textContent='';updateBackend();}
function stopWorker(){worker?.terminate();worker=null;busy=false;}
function renderNode(n,request){
 const current=worker??=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});busy=true;
 current.onmessage=({data})=>{
  if(current!==worker||data.job!==job||selected!==data.id)return;
  if(data.progress){$('#render-status').textContent=data.progress;return;}
  busy=false;
  if(data.error){$('#render-status').textContent=data.error;canvas.setAttribute('aria-busy','false');stopWorker();return;}
  cache.set(data.id,data);if(cache.size>30)cache.delete(cache.keys().next().value);showPixels(data);
 };
 current.onerror=()=>{if(current!==worker||request!==job)return;$('#render-status').textContent='Preview could not be rendered.';canvas.setAttribute('aria-busy','false');stopWorker();};
 current.postMessage({job:request,id:n.id,preview:n.preview,size:420,renderer:settings.renderer});
} 
function select(id){
 selected=id;const n=model.nodes.find(n=>n.id===id);for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(key===id));for(const edge of $('#links').children)edge.classList.toggle('active',edge.dataset.target===id||edge.dataset.source===id);
 $('#selection').textContent=n.label;canvas.setAttribute('aria-label',n.label+' output');$('#parameters').replaceChildren();
 clearEdgeHover();
 for(const row of parameterRows(n,model,palettes)){
  const item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');item.className='parameter';dt.textContent=row.label;
  if(row.edge!==undefined){item.classList.add('driven');item.dataset.edge=row.edge;item.tabIndex=0;dd.textContent='From '+row.source;item.title=`${row.label} is driven by ${row.source}`;item.onpointerenter=()=>highlightEdge(row.edge);item.onpointerleave=()=>highlightEdge(null);item.onfocus=()=>highlightEdge(row.edge);item.onblur=()=>highlightEdge(null);}
  else if(row.colors){dd.className='palette-swatches';dd.setAttribute('aria-label','Palette: '+row.colors.join(', '));for(const color of row.colors){const swatch=document.createElement('span');swatch.style.backgroundColor=color;swatch.title=color;dd.append(swatch);}}
  else dd.textContent=row.value;
  item.append(dt,dd);$('#parameters').append(item);
 }
 clearTimeout(renderTimer);const request=++job;if(busy)stopWorker();
 if(cache.has(id)){showPixels(cache.get(id));return;}ctx.clearRect(0,0,420,420);canvas.setAttribute('aria-busy','true');$('#render-status').textContent='Rendering…';
 renderTimer=setTimeout(()=>renderNode(n,request),40);
}
function load(program){
 validateProgram(program);const next=buildGraph(program);if(next.nodes.length>1500)throw new Error('This graph is too large to display.');clearTimeout(renderTimer);stopWorker();model=next;cache.clear();lastResult=null;updateBackend();buttons.clear();$('#nodes').replaceChildren();$('#links').replaceChildren();
 for(const n of model.nodes){const button=document.createElement('button');button.className='node';button.dataset.kind=n.kind;button.dataset.op=n.op;button.dataset.node=n.id;n.initialPosition={x:n.x,y:n.y};button.style.left=n.x+'px';button.style.top=n.y+'px';button.setAttribute('aria-pressed','false');button.title=n.label;const strong=document.createElement('strong');strong.textContent=n.label;button.append(strong);const small=document.createElement('small');small.textContent=n.op==='output'?'Image':n.kind;button.append(small);if(n.op!=='output'){const stamp=document.createElement('span');stamp.className='node-stamp';stamp.setAttribute('aria-hidden','true');button.append(stamp);}n.inputs.forEach(([port],i)=>{const dot=document.createElement('i');dot.className='port';dot.style.top=(inputY(n,i)-3.5)+'px';dot.title=inputLabel(n,port);button.append(dot);});if(n.id!==model.root){const dot=document.createElement('i');dot.className='port out';button.append(dot);}button.onfocus=()=>{const left=n.x*view.k+view.x,right=left+176*view.k,top=n.y*view.k+view.y;if(left<0||right>graph.clientWidth||top<0||top+70*view.k>graph.clientHeight){view.x=(graph.clientWidth-176*view.k)/2-n.x*view.k;view.y=(graph.clientHeight-70*view.k)/2-n.y*view.k;transform();}};button.onclick=()=>{if(n.id!==selected)select(n.id);};$('#nodes').append(button);buttons.set(n.id,button);}
 for(const [index,e] of model.edges.entries()){
  const group=document.createElementNS('http://www.w3.org/2000/svg','g');group.dataset.source=e.source;group.dataset.target=e.target;group.dataset.edge=index;group.classList.add('edge');
  for(const className of ['edge-line','edge-hit']){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.classList.add(className);group.append(path);}
  group.onpointerenter=event=>{if(drag)return;highlightEdge(index);const target=model.nodes.find(n=>n.id===e.target),source=model.nodes.find(n=>n.id===e.source);$('#edge-tooltip').textContent=`${target.label} · ${inputLabel(target,e.port)} — from ${source.label}`;$('#edge-tooltip').hidden=false;positionTooltip(event);};
  group.onpointermove=positionTooltip;group.onpointerleave=clearEdgeHover;$('#links').append(group);
 }updateLinks();
 $('#message').textContent='';view={x:28,y:Math.max(30,(graph.clientHeight-model.height*.85)/2),k:.85};transform();select(model.root);
}
const exampleGroups=new Map();
for(const [i,example] of examples.entries()){
 const groupName=example.group??'Examples';
 if(!exampleGroups.has(groupName)){const group=document.createElement('optgroup');group.label=groupName;exampleGroups.set(groupName,group);$('#examples').append(group);}
 exampleGroups.get(groupName).append(new Option(example.name,String(i)));
}
$('#examples').onchange=()=>{const index=Number($('#examples').value);if(Number.isInteger(index)&&examples[index])load(examples[index].program);};
$('#open').onclick=()=>$('#file').click();
async function openFile(file){if(!file)return;try{if(file.size>5e6)throw new Error('Choose a JSON file smaller than 5 MB.');const data=JSON.parse(await file.text());const program=data.genome??data.g??data;load(program);let option=$('#examples option[value="file"]');if(!option){option=new Option('','file');$('#examples').add(option);}option.textContent=file.name;$('#examples').value='file';}catch(error){$('#message').textContent=error.message;}finally{$('#file').value='';}}
$('#file').onchange=e=>openFile(e.target.files[0]);
graph.ondragover=e=>e.preventDefault();graph.ondrop=e=>{e.preventDefault();openFile(e.dataTransfer.files[0]);};
$('#layout').onclick=()=>{for(const n of model.nodes){Object.assign(n,n.initialPosition);positionNode(n);}updateLinks();};
$('#fit').onclick=fit;$('#plus').onclick=()=>zoom(1.2);$('#minus').onclick=()=>zoom(1/1.2);
graph.addEventListener('wheel',e=>{e.preventDefault();if(drag)return;const rect=graph.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0015),e.clientX-rect.left,e.clientY-rect.top);},{passive:false});
let drag=null;
graph.onpointerdown=e=>{
 if(e.button!==0||drag||e.target.closest('.edge'))return;
 clearEdgeHover();
 const button=e.target.closest('.node');
 if(button&&button.dataset.node!==selected)select(button.dataset.node);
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

document.addEventListener('keydown',e=>{if($('#settings-dialog').open)return;if(e.target.matches('input,select')||e.ctrlKey||e.metaKey||e.altKey)return;if(e.key.toLowerCase()==='f')fit();if(e.key==='+'||e.key==='=')zoom(1.2);if(e.key==='-')zoom(1/1.2);});
$('#renderer').value=settings.renderer;
$('#settings').onclick=()=>{$('#settings-dialog').showModal();};
$('#close-settings').onclick=()=>$('#settings-dialog').close();
$('#settings-dialog').addEventListener('click',e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close();});
$('#renderer').onchange=()=>{settings.renderer=$('#renderer').value;saveSettings(storage,settings);clearTimeout(renderTimer);stopWorker();cache.clear();lastResult=null;updateBackend();if(selected)select(selected);};
window.addEventListener('pagehide',()=>{clearTimeout(renderTimer);stopWorker();});
setupSplitter($('main'),$('#divider'));
load(examples[0].program);
