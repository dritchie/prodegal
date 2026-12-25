import {id} from './hybrid-genome.js';
import {aspects,boardUnits} from './gallery/fragments.js';

const icons={
 material:'<path d="M3 8 12 3l9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
 geometry:'<circle cx="8" cy="9" r="6"/><path d="M13 6 22 21H5l4-7"/>',
 transform:'<path d="M3 6C9 0 15 12 21 6M3 12C9 6 15 18 21 12M3 18C9 12 15 24 21 18"/>',
 palette:'<path d="M12 2C9 7 4 11 4 15a8 8 0 0 0 16 0C20 11 15 7 12 2Z"/><path fill="currentColor" d="M5 15h14a7 7 0 0 1-14 0"/>',
 ink:'<path d="m3 21 2-7L17 2l5 5-12 12-7 2Zm2-7 5 5M14 5l5 5"/>',
 link:'<path d="m9 15 6-6m-5-3 2-2a5.7 5.7 0 0 1 8 8l-3 3m-3 3-2 2a5.7 5.7 0 0 1-8-8l3-3"/>'
};
const icon=key=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+icons[key]+'</svg>';

function renderChips(item,parts,details,active,changed){
 const container=details.lastChild,summary=details.querySelector('summary');
 const keys=parts.map(p=>p.role),byRole=new Map(parts.map(p=>[p.role,p]));
 let units=boardUnits(item,keys),selecting=false;
 const selected=new Set();
 function commit(){
  item.enabled=units.filter(u=>u.on).flatMap(u=>u.members);
  item.groups=units.filter(u=>u.members.length>1).map(u=>u.members);
  if(!item.enabled.length)active.checked=item.active=false;
  changed();
 }
 active.onchange=()=>{
  item.active=active.checked;
  if(item.active&&!units.some(u=>u.on))units.forEach(u=>u.on=true);
  commit();draw();
 };
 function draw(){
  container.replaceChildren();
  const count=units.reduce((n,u)=>n+(u.on?u.members.length:0),0);
  summary.textContent='Parts · '+count+' of '+keys.length;
  function button(parent,css,text,callback){
   const b=document.createElement('button');
   b.type='button';b.className=css;b.textContent=text;b.onclick=callback;
   parent.append(b);return b;
  }
  if(selecting){
   const note=document.createElement('small');
   note.textContent='Choose at least two parts to link.';
   container.append(note);
  }
  for(const unit of units){
   const {members}=unit;
   const wrap=document.createElement('div');
   wrap.className='mix-unit';
   const chip=button(wrap,'mix-chip','',()=>{
    if(selecting){
     if(selected.has(unit))selected.delete(unit);else selected.add(unit);
    }else{
     unit.on=!unit.on;
     if(unit.on&&!units.some(other=>other!==unit&&other.on))active.checked=item.active=true;
     commit();
    }
    draw();
    container.querySelectorAll('.mix-chip')[units.indexOf(unit)]?.focus({preventScroll:true});
   });
   chip.setAttribute('aria-pressed',String(selecting?selected.has(unit):unit.on));
   chip.title=members.map(k=>byRole.get(k).help).join(' ');
   chip.innerHTML=members.map(k=>icon(k)+byRole.get(k).label).join(' + ');
   if(!selecting&&members.length>1){
    const unlink=button(wrap,'mix-unlink','',()=>{
     units.splice(units.indexOf(unit),1,...members.map(k=>({members:[k],on:unit.on})));
     commit();draw();
    });
    unlink.innerHTML=icon('link');
    unlink.title='Ungroup '+members.map(k=>byRole.get(k).label).join(' + ');
    unlink.setAttribute('aria-label',unlink.title);
   }
   container.append(wrap);
  }
  if(units.length<2)return;
  const actions=document.createElement('div');
  actions.className='mix-actions';
  const group=button(actions,'',selecting?'Link selected':'Group parts',()=>{
   if(!selecting){selecting=true;draw();return;}
   const members=units.filter(u=>selected.has(u)).flatMap(u=>u.members);
   units=units.filter(u=>!selected.has(u));
   units.unshift({members,on:true});
   selected.clear();selecting=false;
   commit();draw();
  });
  if(selecting){
   group.disabled=selected.size<2;
   button(actions,'','Cancel',()=>{selected.clear();selecting=false;draw();});
  }
  container.append(actions);
 }
 draw();
}
const $=s=>document.querySelector(s);

export function mixingBoard({session,save,title,render,inspect}){
 const panel=$('#mixing-board'),toggle=$('#board-toggle'),list=$('#mix-list');
 const items=()=>(session().mixingBoard??=[]);
 const find=g=>items().find(item=>id(item.g)===id(g));
 function open(show){
  panel.hidden=!show;
  toggle.setAttribute('aria-expanded',String(show));
  if(show)refresh();
 }
 toggle.onclick=()=>open(panel.hidden);
 $('#board-clear').onclick=()=>{
  items().length=0;
  changed();
  refresh();
 };
 $('#board-close').onclick=()=>{open(false);toggle.focus();};
 panel.onkeydown=e=>{if(e.key==='Escape')$('#board-close').click();};
 function mark(button,added){
  button.textContent=added?'✓ On Mixing Board':'+ Mixing Board';
  button.title=added?'Show on Mixing Board':'Add to Mixing Board';
 }
 function update(){
 $('#board-clear').disabled=!items().length;
  const active=items().filter(item=>item.active).length;
  $('#board-count').textContent=active;
  toggle.title=active+' active of '+items().length+' designs';
  for(const button of document.querySelectorAll('.mix-add')){
   const added=items().some(item=>id(item.g)===button.closest('.card').dataset.artId);
   mark(button,added);
  }
 }
 function changed(){
  update();
  save();
 }
 function refresh(){
  update();
  if(panel.hidden)return;
  const expanded=new Set([...list.querySelectorAll('.mix-item > details[open]')].map(d=>d.parentNode.dataset.key));
  list.replaceChildren();
  if(!items().length)list.textContent='Use + Mixing Board on a design to add it here.';
  for(const item of items()){
   const {g}=item,key=id(g),parts=aspects(g);
   const row=document.createElement('section');
   row.dataset.key=key;
   row.className='mix-item';
   row.innerHTML='<button class="mix-preview"></button><div><strong></strong><label><input type="checkbox"> Active</label></div><button class="mix-remove">×</button><details><summary></summary><div class="mix-parts"></div></details>';
   const preview=row.querySelector('.mix-preview'),remove=row.querySelector('.mix-remove');
   const active=row.querySelector('input'),details=row.querySelector('details');
   row.querySelector('strong').textContent=title(g);
   preview.setAttribute('aria-label','Inspect '+title(g));
   preview.onclick=()=>inspect(g);
   render(g,420).then(canvas=>{
    if(!row.isConnected)return;
    const copy=document.createElement('canvas');
    copy.width=copy.height=160;
    copy.getContext('2d').drawImage(canvas,0,0,160,160);
    preview.replaceChildren(copy);
   }).catch(()=>{preview.textContent='Preview unavailable';});
   remove.title='Remove from Mixing Board';
   remove.setAttribute('aria-label',remove.title+' · '+title(g));
   remove.onclick=()=>{items().splice(items().indexOf(item),1);changed();refresh();};
   active.checked=item.active;
   active.setAttribute('aria-label','Active · '+title(g));
   details.open=expanded.has(key);
   renderChips(item,parts,details,active,changed);
   list.append(row);
  }
 }
 function attach(card,g){
  const button=document.createElement('button');
  button.className='mix-add';
  button.onclick=()=>{
   if(!find(g)){
    const enabled=aspects(g).map(p=>p.role);
    if(!enabled.length){button.textContent='No reusable parts';button.disabled=true;return;}
    items().unshift({g,active:true,enabled});
    changed();
   }
   open(true);
   const row=[...list.children].find(el=>el.dataset.key===id(g));
   panel.scrollTop=row.offsetTop-75;
   row.querySelector('.mix-preview').focus({preventScroll:true});
  };
  card.querySelector('.favorite').after(button);
  mark(button,!!find(g));
 }
 update();
 function rename(key,name){
  for(const row of list.querySelectorAll('.mix-item'))if(row.dataset.key===key){
   row.querySelector('strong').textContent=name;
   row.querySelector('.mix-preview').setAttribute('aria-label','Inspect '+name);
   row.querySelector('input').setAttribute('aria-label','Active · '+name);
   row.querySelector('.mix-remove').setAttribute('aria-label','Remove from Mixing Board · '+name);
  }
 }
 return {attach,refresh,rename};
}
