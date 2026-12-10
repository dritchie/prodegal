export function setupInspectorTooltips(panel){
 const tip=document.createElement('div');tip.id='inspector-tooltip';tip.role='tooltip';tip.hidden=true;document.body.append(tip);
 let timer,target;
 function hide(){clearTimeout(timer);target?.removeAttribute('aria-describedby');target=null;tip.hidden=true;}
 function show(element){
  if(target===element)return;hide();if(!element?.dataset.help)return;target=element;
  timer=setTimeout(()=>{
   if(!element.isConnected||!panel.getClientRects().length)return hide();
   tip.textContent=element.dataset.help;tip.hidden=false;const r=element.getBoundingClientRect(),t=tip.getBoundingClientRect();
   tip.style.left=Math.max(10,Math.min(r.left,innerWidth-t.width-10))+'px';
   tip.style.top=Math.max(10,Math.min(r.bottom+8+t.height>innerHeight?r.top-t.height-8:r.bottom+8,innerHeight-t.height-10))+'px';
   element.setAttribute('aria-describedby',tip.id);
  },650);
 }
 panel.addEventListener('pointerover',e=>show(e.target.closest('[data-help]')));
 panel.addEventListener('pointerout',e=>{if(target&&!target.contains(e.relatedTarget))hide();});
 panel.addEventListener('focusin',e=>show(e.target.closest('[data-help]')));
 panel.addEventListener('focusout',hide);panel.addEventListener('scroll',hide,true);
 window.addEventListener('resize',hide);document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
 return hide;
}
