import {catalog,categories,newRecord,plan} from './catalog.js';
import {channelLabel,portLabel,describe} from './field-types.js';

function element(parent,tag,cls,text){
 const el=document.createElement(tag);el.className=cls;
 if(text)el.textContent=text;
 parent.append(el);return el;
}
export function nodeMenu(graph,getModel,create,reset){
 const menu=element(document.body,'div','node-menu');menu.hidden=true;menu.role='dialog';
 const heading=element(menu,'strong','menu-heading');
 menu.setAttribute('aria-label','Add node');
 const search=element(menu,'input','node-search');search.type='search';search.placeholder='Search nodes…';search.setAttribute('aria-label','Search nodes');
 const contextLabel=element(menu,'div','menu-context');
 const channels=element(menu,'select','menu-channels');channels.setAttribute('aria-label','Connection to split');
 const lists=element(menu,'div','node-lists');
 const primary=element(lists,'div','menu-list'),secondary=element(lists,'div','menu-list submenu');
 const filter=element(menu,'label','menu-filter'),check=element(filter,'input','');
 check.type='checkbox';filter.append(' Compatible nodes only');
 let at,context,active,group,hover,records;
 function hide(){
  if(menu.hidden)return;
  clearTimeout(hover);menu.hidden=true;reset();graph.focus({preventScroll:true});
 }
 function position(){
  const flip=at.x+menu.offsetWidth>innerWidth-8;
  menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,flip?at.x-menu.offsetWidth:at.x))+'px';
  menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,at.y))+'px';
  const bounds=menu.getBoundingClientRect();
  const spaceLeft=bounds.left,spaceRight=innerWidth-bounds.right;
  menu.classList.toggle('leftward',spaceRight<240&&spaceLeft>spaceRight);
  secondary.style.width=Math.min(235,Math.max(spaceLeft,spaceRight)-8)+'px';
  if(!secondary.hidden&&innerWidth>550){
   const start=lists.getBoundingClientRect().top;
   secondary.style.top=Math.min(0,innerHeight-10-start-secondary.offsetHeight)+'px';
  }
 }
 function highlight(el){
  active?.classList.remove('current');active=el;
  if(el){el.classList.add('current');search.setAttribute('aria-activedescendant',el.id);}
 }
 function choose(spec){
  const record=records.get(spec.op),strict=check.checked,point=at,options=context;
  hide();create(record,options,point,strict);
 }
 function row(parent,kind,label,op){
  const button=element(parent,'button','menu-item');
  button.id='pick-'+(op||kind);button.dataset.kind=kind;
  const icon=element(button,'img','');icon.src='./icons/'+kind+'.svg';icon.alt='';
  element(button,'span','',label);
  if(!op)element(button,'b','','›');
  else if(parent===primary)element(button,'small','',categories[kind]);
  button.tabIndex=-1;button.onpointerdown=e=>e.preventDefault();
  return button;
 }
 function choices(parent,items){
  for(const spec of items){
   const b=row(parent,spec.kind,spec.label,spec.op);
   b.onpointerenter=()=>{clearTimeout(hover);highlight(b);};
   b.onclick=()=>choose(spec);
  }
 }
 function render(){
  clearTimeout(hover);group=null;highlight(null);
  primary.replaceChildren();secondary.replaceChildren();secondary.hidden=true;
  search.removeAttribute('aria-activedescendant');
  const q=search.value.toLowerCase().trim();
  const items=catalog.filter(s=>plan(getModel(),records.get(s.op),context,check.checked)&&q.split(/\s+/).every(t=>s.keywords.includes(t)));
  if(q){
   items.sort((a,b)=>Number(b.label.toLowerCase().startsWith(q))-Number(a.label.toLowerCase().startsWith(q)));
   choices(primary,items);
  }else for(const [kind,label] of Object.entries(categories)){
   const subset=items.filter(x=>x.kind===kind);
   if(!subset.length)continue;
   const b=row(primary,kind,label);
   function expand(keyboard){
    clearTimeout(hover);
    group?.classList.remove('group');group=b;b.classList.add('group');
    secondary.replaceChildren();choices(secondary,subset);secondary.hidden=false;
    secondary.scrollTop=0;position();
    if(keyboard)highlight(secondary.firstElementChild);
   }
   b.onpointerenter=()=>{clearTimeout(hover);highlight(b);hover=setTimeout(()=>expand(false),150);};
   b.onpointerleave=e=>{if(e.relatedTarget&&secondary.contains(e.relatedTarget))clearTimeout(hover);};
   b.onclick=()=>expand(true);
  }
  if(!items.length)element(primary,'div','menu-empty','No matching nodes');
  primary.scrollTop=0;highlight(primary.querySelector('button'));position();
 }
 function open(x,y,options={}){
  const m=getModel();if(!m)return;
  at={x,y};context={...options};
  const a=m.byId.get(context.source),b=m.byId.get(context.target);
  const inserting=a&&b;
  heading.textContent=inserting?'Insert node':'Add node';
  channels.replaceChildren();channels.hidden=true;
  if(inserting){
   const mappings=m.edges.filter(e=>e.source===a.id&&e.target===b.id&&(!context.port||context.port===e.port));
   if(!mappings.length)return;
   for(const e of mappings)channels.add(new Option(channelLabel(a,e.output)+' → '+portLabel(e.port)));
   channels.hidden=mappings.length<2;
   const update=()=>{const e=mappings[channels.selectedIndex];context={source:a.id,target:b.id,output:e.output,port:e.port};};
   update();channels.onchange=()=>{update();render();search.focus();};
  }
  contextLabel.textContent=inserting?a.label+' → '+b.label:a?'From '+a.label+(context.output?' · '+describe(a.fields[context.output]):''):b?'To '+b.label+(context.port?' · '+portLabel(context.port):''):'';
  contextLabel.hidden=!a&&!b;
  filter.hidden=!a&&!b;check.checked=!filter.hidden;
  search.value='';menu.hidden=false;
  const id='added-'+crypto.randomUUID();
  records=new Map(catalog.map(s=>[s.op,newRecord(s.op,id,at)]));
  render();search.focus({preventScroll:true});
 }
 search.oninput=render;check.onchange=()=>{render();search.focus();};
 menu.onkeydown=e=>{
  e.stopPropagation();
  if(e.key==='Escape'){e.preventDefault();hide();return;}
  if(e.target!==search||e.isComposing)return;
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();clearTimeout(hover);
   if(!active)return;
   const next=e.key==='ArrowDown'?active.nextElementSibling||active.parentNode.firstElementChild:active.previousElementSibling||active.parentNode.lastElementChild;
   highlight(next);next.scrollIntoView({block:'nearest'});
  }else if(e.key==='Enter'||e.key==='ArrowRight'&&!search.value&&active?.parentNode===primary){
   e.preventDefault();active?.click();
  }else if(e.key==='ArrowLeft'&&!search.value&&group){
   e.preventDefault();highlight(group);secondary.hidden=true;position();
  }
 };
 search.onpointerdown=e=>e.stopPropagation();
 let pointer;
 graph.addEventListener('pointermove',e=>{pointer={x:e.clientX,y:e.clientY};});
 graph.addEventListener('pointerleave',()=>{pointer=null;});
 graph.addEventListener('contextmenu',e=>{
  e.preventDefault();if(e.target.closest('.node'))return;
  const g=e.target.closest('.edge,.hit');reset();
  open(e.clientX,e.clientY,g?{source:g.dataset.source,target:g.dataset.target,port:g.dataset.port}:{});
 });
 document.addEventListener('keydown',e=>{
  if(!menu.hidden||!e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||e.key.toLowerCase()!=='a'||e.target.closest('input,textarea,select,[contenteditable],dialog')||document.querySelector('dialog[open]'))return;
  e.preventDefault();reset();
  const r=graph.getBoundingClientRect();open(pointer?.x??r.left+r.width/2,pointer?.y??r.top+r.height/2);
 });
 document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target))hide();},true);
 menu.addEventListener('focusout',e=>{if(e.relatedTarget&&!menu.contains(e.relatedTarget))hide();});
 window.addEventListener('resize',hide);window.addEventListener('blur',hide);
 return {open,hide,get visible(){return !menu.hidden;}};
}
