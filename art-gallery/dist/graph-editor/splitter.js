// Resizing changes only the panel tracks, never the graph's pan or zoom.
export function setupSplitter(main,divider,toggle,onToggle=()=>{}){
 const stacked=matchMedia('(max-width:760px)'),shares={wide:.72,stacked:.6};let drag=null,collapsed=false;
 const mode=()=>stacked.matches?'stacked':'wide';
 function dimensions(){const rect=main.getBoundingClientRect();return {rect,size:Math.max(1,(stacked.matches?rect.height:rect.width)-6)};}
 function limits(size){const min=Math.min(.4,(stacked.matches?110:180)/size);return [min,1-min];}
 function apply(value=shares[mode()]){if(collapsed)return;const {size}=dimensions(),[min,max]=limits(size);const share=Math.max(min,Math.min(max,value));shares[mode()]=share;main.style.setProperty('--graph-share',share+'fr');main.style.setProperty('--preview-share',(1-share)+'fr');divider.setAttribute('aria-orientation',stacked.matches?'horizontal':'vertical');divider.setAttribute('aria-valuemin',Math.round(min*100));divider.setAttribute('aria-valuemax',Math.round(max*100));divider.setAttribute('aria-valuenow',Math.round(share*100));divider.setAttribute('aria-valuetext',Math.round(share*100)+'% graph, '+Math.round((1-share)*100)+'% preview');}
 function end(e){if(!drag||e&&e.pointerId!==drag.pointer)return;const pointer=drag.pointer;drag=null;document.body.classList.remove('resizing-panels','resizing-stacked');if(divider.hasPointerCapture(pointer))divider.releasePointerCapture(pointer);}
 divider.onpointerdown=e=>{if(e.button!==0||drag||collapsed||e.target.closest('button'))return;e.preventDefault();divider.focus({preventScroll:true});drag={pointer:e.pointerId,start:stacked.matches?e.clientY:e.clientX,share:shares[mode()],size:dimensions().size};divider.setPointerCapture(e.pointerId);document.body.classList.add('resizing-panels');document.body.classList.toggle('resizing-stacked',stacked.matches);};
 divider.onpointermove=e=>{if(!drag||e.pointerId!==drag.pointer)return;apply(drag.share+((stacked.matches?e.clientY:e.clientX)-drag.start)/drag.size);};
 divider.onpointerup=divider.onpointercancel=divider.onlostpointercapture=end;
 divider.onkeydown=e=>{if(e.target!==divider||collapsed)return;const backward=stacked.matches?'ArrowUp':'ArrowLeft',forward=stacked.matches?'ArrowDown':'ArrowRight';if(![backward,forward,'Home','End'].includes(e.key))return;e.preventDefault();const [min,max]=limits(dimensions().size);apply(e.key==='Home'?min:e.key==='End'?max:shares[mode()]+(e.key===forward?1:-1)*(e.shiftKey?.1:.02));};
 toggle.onclick=()=>{end();collapsed=!collapsed;main.classList.toggle('inspector-collapsed',collapsed);main.querySelector('#preview-panel').hidden=collapsed;toggle.setAttribute('aria-expanded',String(!collapsed));toggle.setAttribute('aria-label',collapsed?'Expand inspector':'Collapse inspector');divider.tabIndex=collapsed?-1:0;onToggle();if(!collapsed)apply();};
 stacked.addEventListener('change',()=>{end();apply();});
 new ResizeObserver(()=>{end();apply();}).observe(main);apply();
}
