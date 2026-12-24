import {diagnostics} from './diagnostics.js';
import {channelLabel,describe,names} from './field-types.js';
import {assignments,patch} from './wiring.js';
import {outputLabel} from './graph.js?v=warp-distance-1';

export function connections(graph,getModel,buttons,commit,create){
 const tips=diagnostics(graph);
 const hint=document.createElement('div');
 hint.className='wire-hint';hint.hidden=true;graph.append(hint);
 const world=graph.querySelector('#world'),links=graph.querySelector('#links');
 const svg=document.createElementNS(links.namespaceURI,'svg');
 svg.classList.add('wires');world.append(svg);
 let focus,chosen,start,ghost;
 const label=p=>p.split('.').map(outputLabel).join(' · ');
 const point=el=>{
  const r=el.getBoundingClientRect(),w=world.getBoundingClientRect(),scale=buttons.values().next().value;
  const k=scale.getBoundingClientRect().width/scale.offsetWidth;
  return {x:(r.left+r.width/2-w.left)/k,y:(r.top+r.height/2-w.top)/k,k};
 };
 function curve(path,a,b){
  const d=Math.max(48,Math.abs(b.x-a.x)*.45);
  path.setAttribute('d',`M${a.x} ${a.y} C${a.x+d} ${a.y} ${b.x-d} ${b.y} ${b.x} ${b.y}`);
 }
 function path(){
  const p=document.createElementNS(svg.namespaceURI,'path');svg.append(p);return p;
 }
 function close(){
  hint.hidden=true;start=ghost=chosen=focus=null;svg.replaceChildren();world.classList.remove('wiring');
  for(const b of buttons.values()){
   b.classList.remove('expanded');b.style.removeProperty('--more');
   b.querySelectorAll('.socket').forEach(x=>x.remove());
  }
  for(const g of links.children)g.style.visibility='';
 }
 function open(source,target){
  close();if(source===target)return;
  const m=getModel(),a=m.byId.get(source),b=m.byId.get(target);
  if(!a||!b)return;
  hint.hidden=false;
  const linked=b.incoming.some(e=>e.source===source);
  hint.textContent=linked?'Drag between rows to rewire   ·   Delete disconnects this edge   ·   Esc closes':'Drag between rows to assign an input   ·   Esc closes';
  focus={source,target};world.classList.add('wiring');
  const ports=new Map();
  for(const n of [a,b]){
   const el=buttons.get(n.id),out=n===a,keys=out?[...n.outputs]:n.sockets;
   if(out){
    const rank=k=>{const i=b.sockets.findIndex(p=>b.incoming.some(e=>e.source===source&&e.output===k&&e.port===p));return i<0?Infinity:i;};
    keys.sort((x,y)=>rank(x)-rank(y));
   }
   el.classList.add('expanded');el.style.setProperty('--more',keys.length*32+12+'px');
   keys.forEach((key,i)=>{
    const row=document.createElement('span');row.className='socket '+(out?'out':'in');
    row.style.top=n.height+i*32+'px';
    const other=!out&&n.incoming.find(e=>e.port===key&&e.source!==source);
    const text=document.createElement('span');
    text.textContent=(out?channelLabel(n,key):label(key))+(other?'  ← '+m.byId.get(other.source).label:'');row.append(text);
    const field=out?describe(n.fields[key]):n.generic?.includes(key)?'Scalar field or vector field':names[n.types[key]];
    row.title=row.textContent+' · '+field;
    const dot=document.createElement('i');dot.className='pin';row.append(dot);
    row.dataset.port=key;el.append(row);ports.set((out?'o':'i')+key,dot);
   });
  }
  for(const [i,c]of m.connections.entries())if(c.source===source&&c.target===target){
   links.children[i].style.visibility='hidden';
   for(const {output,port}of c.channels){
    const p=path(),hit=path();hit.classList.add('hit');
    const from=ports.get('o'+output),to=ports.get('i'+port);
    from.classList.add('lit');to.classList.add('lit');
    for(const line of [p,hit])curve(line,point(from),point(to));
    Object.assign(hit.dataset,{source,target,port});
    hit.onpointerdown=e=>{
     if(e.button!==0)return;
     e.stopPropagation();svg.querySelector('.chosen')?.classList.remove('chosen');
     hint.textContent=channelLabel(a,output)+' → '+label(port)+'   ·   Delete disconnects this wire   ·   Esc closes';
     chosen=port;p.classList.add('chosen');
    };
   }
  }
 }
 function mount(){
  tips.hide();close();const m=getModel();
  for(const n of m.nodes){
   const b=buttons.get(n.id);
   if(n.issue||!n.used)tips.attach(b,n);
  }
  for(const [i,c]of m.connections.entries()){
   const g=links.children[i],tip=document.createElementNS(svg.namespaceURI,'title');
   tip.textContent=c.channels.map(e=>channelLabel(m.byId.get(c.source),e.output)+' → '+label(e.port)).join('\n');g.append(tip);
   g.onpointerdown=e=>{if(e.button!==0)return;e.stopPropagation();open(c.source,c.target);};
  }
 }
 const handle=el=>el?.closest('.socket,.port');
 function finish(el){
  const from=start;ghost?.remove();start=ghost=null;
  if(!el||from===el||from.classList.contains('out')===el.classList.contains('out'))return;
  const [o,i]=from.classList.contains('out')?[from,el]:[el,from];
  const source=o.closest('.node').dataset.node,target=i.closest('.node').dataset.node;
  if(source===target)return;
  const m=getModel(),output=o.dataset.port,port=i.dataset.port;
  const changes=port&&output?[{source,target,output,port}]:assignments(m,source,target);
  if(changes.length)commit(patch(m,changes),{source,target});
  else open(source,target);
 }
 graph.addEventListener('pointerdown',e=>{
  if(e.target.closest('.diagnostic')){e.stopImmediatePropagation();return;}
  if(e.button!==0||e.target.closest('.edge,.hit'))return;
  const el=handle(e.target);
  if(!el){if(e.target.closest('.node'))close();return;}
  e.preventDefault();e.stopImmediatePropagation();
  if(start){finish(el);return;}
  origin={x:e.clientX,y:e.clientY};start=el;ghost=path();ghost.classList.add('ghost');
 },true);
 window.addEventListener('pointermove',e=>{
  if(!start)return;
  const a=point(start.querySelector('.pin')||start),w=world.getBoundingClientRect();
  const b={x:(e.clientX-w.left)/a.k,y:(e.clientY-w.top)/a.k};
  start.classList.contains('out')?curve(ghost,a,b):curve(ghost,b,a);
 });
 let origin;
 window.addEventListener('pointerup',e=>{
  if(start&&e.button===0&&graph.contains(e.target)&&!e.target.closest('.node,.edge,.hit')&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>=12){
   const id=start.closest('.node').dataset.node,key=start.dataset.port;
   const context=start.classList.contains('out')?{source:id,output:key}:{target:id,port:key};
   start=null;origin=null;
   create(e.clientX,e.clientY,context);return;
  }
  if(start&&handle(e.target)!==start)finish(handle(e.target));
 });
 let down;
 graph.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];},true);
 graph.addEventListener('click',e=>{
  if(!ghost&&down&&!e.target.closest('.node,.edge,.hit')&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<4)close();
  if(handle(e.target))e.stopImmediatePropagation();},true);
 window.addEventListener('pointercancel',close);
 document.addEventListener('keydown',e=>{
  if(e.target.closest('#graph-diagnostic'))return;
  if(e.key==='Escape')close();
  if(!focus||!['Delete','Backspace'].includes(e.key)||e.repeat||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||
     e.target.closest('input,textarea,select,[contenteditable],.diagnostic,dialog')||document.querySelector('dialog[open]'))return;
  e.preventDefault();const m=getModel();
  const changes=m.edges.filter(x=>x.source===focus.source&&x.target===focus.target&&(!chosen||chosen===x.port)).map(({target,port})=>({target,port}));
  if(changes.length)commit(patch(m,changes),focus);
 });
 return {mount,open,close,get active(){return !!(focus||start);}};
}
