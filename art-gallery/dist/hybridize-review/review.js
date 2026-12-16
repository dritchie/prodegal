import {diagram} from '../review-diagram.js';

const groups=[
 ['Cross-advection','24 draws · Follow the contours of B to move the values of A.',[
  [2116166803,'Terrain','Inverted cells','Cell boundaries pull the green terraces into eddies. Large shadow shapes still anchor the lower half.'],
  [89399966,'Fluid','Stepped rectangles','The rectangular guide gives a soft swirl angular corners. Some steps look jagged along the brightest edge.'],
  [3769834547,'Waves','Inverted noise','The broad oval survives, but its even contour lines become irregular and the smallest loops disappear.'],
  [1459380420,'Folded waves','Bent ridges','The magenta bands break into short curls. The new texture overwhelms the long diagonal rhythm.']]],
 ['Difference','27 draws · Use the absolute difference in height to form a new surface.',[
  [2321441243,'Gyroid','Inverted rings','Alternating smooth bands and sharp facets show both structures at once.'],
  [887972553,'Folded waves','Deformed cells','The thin blue highlight becomes a chain of bright points. Broad quiet areas keep the chain legible.'],
  [642382219,'Cells','Inverted noise','The symmetry holds the red facets together, though the new peaks obscure the smaller concentric lines.'],
  [407450423,'Rings','Stepped waves','A failure case. The two rhythms produce too many crossings for the fine gold contours to resolve at this scale.']]],
 ['Modulation','34 draws · Scale A by the height of B, retaining at least 26% of the original amplitude.',[
  [1135233420,'Julia','Folded cells','The silhouette stays intact while broad internal planes replace a nearly uniform fill.'],
  [2139827430,'Waves','Folded cells','The gold stripe gains a pair of bright focal points. The dark side margins remain clear.'],
  [542567372,'Terrain','Stepped waves','Concentric ripples dominate the green relief. The terrain gives each ring an uneven edge.'],
  [1903576844,'Folded gyroid','Inverted cells','The smooth red bands barely change at thumbnail size. The second input adds little here.']]]
];
const figure=(file,label)=>`<figure><img src="${file}.webp" alt="${label}"><figcaption>${label}</figcaption></figure>`;
function controls(container,key){
 container.innerHTML=`<details><summary>Inspect graph</summary><div class="canvas">Laying out graph…</div></details><a href="${key}.json" download>Download graph JSON</a>`;
 const details=container.querySelector('details');
 details.ontoggle=()=>{
  if(!details.open)return;
  details.ontoggle=null;
  diagram(key,details).catch(e=>details.querySelector('.canvas').textContent=e.message);
 };
}
const hero=document.querySelector('#hero');
hero.innerHTML=figure('2321441243-before','A alone');
for(const [i,key] of ['carry',2321441243,'modulate'].entries()){
 const label=groups[i][0];
 hero.insertAdjacentHTML('beforeend',figure(key+'-after',label));
 const button=document.createElement('button');
 button.textContent=label;
 const modes=document.querySelector('#modes');
 modes.append(button);
 button.onclick=()=>{
  for(const b of modes.children)b.setAttribute('aria-pressed',String(b===button));
  controls(document.querySelector('#inspect'),key);
 };
}
document.querySelector('#modes').children[1].click();
for(const [name,intro,examples] of groups){
 const section=document.createElement('section');
 section.innerHTML=`<h2>${name}</h2><p>${intro}</p>`;
 document.querySelector('main').append(section);
 for(const [seed,a,b,note] of examples){
  const article=document.createElement('article');
  article.innerHTML=`<header><h3>${a} × ${b.toLowerCase()}</h3><small>SEED ${seed}</small></header>
  <p>${note}</p><div class="grid">${figure(seed+'-a','A · '+a)}${figure(seed+'-b','B · '+b)}
  ${figure(seed+'-before','A alone')}${figure(seed+'-after',name)}</div><div class="actions"></div>`;
  controls(article.querySelector('.actions'),seed);
  section.append(article);
 }
}
