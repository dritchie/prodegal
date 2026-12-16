import {diagram} from '../review-diagram.js';

const groups=[
 ['Structure-guided drawing','Pigment from a second field follows the curl of distance to a contour. One stroke simulation supplies both color and coverage.',[
  [3926385819,'Cells × waves','Fine arcs connect the isolated highlights. The dark gaps still separate the clusters.'],
  [2380252291,'Julia × gyroid','The vertical bands pick up a grain that bends around the central opening. The brightest bands lose some contrast.'],
  [1129147736,'Branches × waves','The trunk survives, but fine forks compete with the new lines. Thin branching structures are a weak fit.']]],
 ['Relational mask','A soft threshold on the absolute difference between two fields reveals the second field through the first.',[
  [2608005376,'Cells × gyroid','A broad amber patch bridges the facets and pulls attention toward the center.'],
  [3455187757,'Radial × gyroid','The pale center interrupts the concentric rhythm while preserving the outer rings.'],
  [271518653,'Terrain × waves','The extra patches merge with the existing grain. The result has little hierarchy at thumbnail scale.']]],
 ['Coupled simulation','The original field seeds a reaction–diffusion simulation. A different field varies the feed rate. Growth controls both pigment and its coverage.',[
  [4116248382,'Radial × noise','Small changes in the pink highlights break up the repeated facets without shifting the silhouette.'],
  [2780843877,'Terrain × cells','The new pigment gathers around the mirrored ridges. The large dark valleys stay open.'],
  [1634893097,'Tiles × waves','The new bands are subtle against the bright green relief. This is the weakest change in this group.']]]
];
for(const [name,description,examples] of groups){
 const section=document.createElement('section');
 section.innerHTML='<h2>'+name+'</h2><p>'+description+'</p>';
 document.querySelector('main').append(section);
 for(const [seed,title,note] of examples){
  const article=document.createElement('article');
  article.innerHTML=`<div class="row"><figure><img src="${seed}-before.webp" alt="Original ${title}"><figcaption>Original</figcaption></figure>
  <figure><img src="${seed}-after.webp" alt="${title} with ${name}"><figcaption>${name}</figcaption></figure>
  <div class="notes"><small>SEED ${seed}</small><h3>${title}</h3><p>${note}</p><a download href="${seed}.json">Download graph JSON</a></div></div>
  <details><summary>Inspect graph</summary><div class="canvas">Laying out graph…</div></details>`;
  section.append(article);
  const details=article.querySelector('details');
  details.ontoggle=()=>{
   if(!details.open)return;
   details.ontoggle=null;
   diagram(seed,details).catch(e=>details.querySelector('.canvas').textContent=e.message);
  };
 }
}
