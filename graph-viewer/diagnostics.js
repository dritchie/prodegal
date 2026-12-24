// Interactive disclosures need a focusable popover instead of an ARIA tooltip.
export function diagnostics(graph){
 const card=document.createElement('section');
 card.id='graph-diagnostic';card.hidden=true;
 card.setAttribute('role','dialog');card.setAttribute('aria-labelledby','diagnostic-name');
 document.body.append(card);
 let anchor,timer,pinned=false;
 function add(parent,tag,text){
  const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
 }
 function position(){
  if(!anchor?.isConnected)return hide();
  const r=anchor.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight;
  const left=r.right+12+w<innerWidth?r.right+10:r.left-w-10;
  card.style.left=Math.max(10,Math.min(left,innerWidth-w-10))+'px';
  card.style.top=Math.max(10,Math.min(r.top-10,innerHeight-h-10))+'px';
 }
 function hide(){
  clearTimeout(timer);anchor?.setAttribute('aria-expanded','false');
  card.hidden=true;anchor=null;pinned=false;
 }
 function later(){
  clearTimeout(timer);
  if(!pinned)timer=setTimeout(()=>{if(!card.contains(document.activeElement))hide();},260);
 }
 function show(badge,n){
  clearTimeout(timer);
  if(anchor===badge||pinned)return;
  hide();anchor=badge;badge.setAttribute('aria-expanded','true');
  card.replaceChildren();card.classList.toggle('warning',!n.issue);
  const head=add(card,'header','');
  add(head,'strong',(n.issue?'Error':'Warning')+' · '+n.label).id='diagnostic-name';
  const close=add(head,'button','×');close.setAttribute('aria-label','Close diagnostic');
  close.onclick=()=>{badge.focus();hide();};
  const d=n.diagnostic;
  add(card,'p',d?.expected?'Expected '+d.expected.toLowerCase()+'.':n.issue||'Unused operation. This branch does not contribute to Output.');
  if(d?.received){
   const list=add(card,'dl','');
   for(const row of d.received){
    add(list,'dt',row.label);
    const value=add(list,'dd',row.value);add(value,'small','From '+row.source);
    if(row.refinedScalar)add(value,'small','Counts as a scalar field.').className='match';
    if(row.expected)add(value,'small','Expected '+row.expected.toLowerCase());
   }
  }
  for(const [label,items,tag]of [['Supported signatures',d?.signatures,'code'],['Suggested fixes',d?.fixes,'p']]){
   if(!items?.length)continue;
   const section=add(card,'details','');
   add(section,'summary',label+' ('+items.length+')');
   for(const [i,item] of items.entries()){
    if(tag!=='code'){add(section,tag,item);continue;}
    const group=add(section,'div','');group.className='signature';
    add(group,'code',item);
    for(const input of d.checks[i]){
     const status=input.matches?'✓ Matches':'✕ Needs '+input.expected.toLowerCase();
     add(group,'div',input.label+'  '+status).className=input.matches?'match':'mismatch';
    }
   }
   section.ontoggle=position;
  }
  card.hidden=false;position();
 }
 function attach(button,n){
  const badge=add(button,'span',n.issue?'!':'⚠');badge.className='diagnostic';
  button.classList.add(n.issue?'invalid':'unused');
  badge.tabIndex=0;badge.setAttribute('role','button');badge.setAttribute('aria-controls',card.id);
  badge.setAttribute('aria-expanded','false');badge.setAttribute('aria-haspopup','dialog');
  badge.setAttribute('aria-label',n.label+' · '+(n.issue||'Unused operation'));
  badge.onpointerenter=()=>show(badge,n);badge.onpointerleave=later;
  badge.onfocus=()=>show(badge,n);badge.onblur=later;
  badge.onclick=e=>{
   e.stopPropagation();
   if(anchor===badge&&pinned)return hide();
   hide();show(badge,n);pinned=true;card.querySelector('summary,button').focus({preventScroll:true});
  };
  badge.onkeydown=e=>{
   if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();badge.click();}
  };
 }
 card.onpointerenter=()=>clearTimeout(timer);card.onpointerleave=later;
 card.onfocusout=e=>{if(!card.contains(e.relatedTarget)&&e.relatedTarget!==anchor)hide();};
 document.addEventListener('pointerdown',e=>{if(!card.contains(e.target)&&e.target!==anchor)hide();},true);
 document.addEventListener('keydown',e=>{
  if(!anchor)return;
  if(e.key==='Escape'){
   e.stopImmediatePropagation();e.preventDefault();
   if(card.contains(document.activeElement))anchor.focus({preventScroll:true});
   hide();
  }else if(card.contains(e.target))e.stopPropagation();
 });
 window.addEventListener('resize',position);graph.addEventListener('wheel',hide);
 return {attach,hide};
}
