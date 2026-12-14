import {id} from './hybrid-genome.js';
import {aspects} from './gallery/fragments.js';

const icons={geometry:'△',material:'◐',transform:'⤨',ink:'✎',mask:'◩',palette:'◉',image:'▧'};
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
 $('#board-close').onclick=()=>{open(false);toggle.focus();};
 panel.onkeydown=e=>{if(e.key==='Escape')$('#board-close').click();};
 function mark(button,added){
  button.textContent=added?'✓ On Mixing Board':'+ Mixing Board';
  button.title=added?'Show on Mixing Board':'Add to Mixing Board';
 }
 function update(){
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
  const expanded=new Set([...list.querySelectorAll('details[open]')].map(d=>d.parentNode.dataset.key));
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
   active.onchange=()=>{
    item.active=active.checked;
    if(item.active&&!item.enabled.length){
     item.enabled=parts.map(p=>p.role);
     for(const box of details.querySelectorAll('input'))box.checked=true;
     count();
    }
    changed();
   };
   details.open=expanded.has(key);
   function count(){
    const n=parts.filter(p=>item.enabled.includes(p.role)).length;
    row.querySelector('summary').textContent='Parts · '+n+' of '+parts.length;
   }
   for(const {role,label,help} of parts){
    const option=document.createElement('label');
    option.title=help;
    option.innerHTML='<input type="checkbox"><span aria-hidden="true"></span>';
    option.querySelector('span').textContent=icons[role];
    option.append(label);
    const box=option.querySelector('input');
    box.checked=item.enabled.includes(role);
    box.onchange=()=>{
     item.enabled=box.checked?[...item.enabled,role]:item.enabled.filter(x=>x!==role);
     if(!item.enabled.length)active.checked=item.active=false;
     count();changed();
    };
    details.lastChild.append(option);
   }
   count();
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
