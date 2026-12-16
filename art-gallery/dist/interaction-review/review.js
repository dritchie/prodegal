import {buildGraph} from '../graph-editor/graph.js';
import {layoutInput,applyLayout,routePath} from '../graph-editor/layout.js';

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
async function diagram(seed,details){
 const {genome}=await (await fetch(seed+'.json')).json();
 const model=buildGraph(genome);
 for(const n of model.nodes){n.width=Math.max(100,20+n.label.length*8);n.height=42;}
 const input=layoutInput(model);
 input.layoutOptions['elk.layered.spacing.nodeNodeBetweenLayers']='48';
 const worker=new Worker('../graph-editor/layout-worker.js');
 try{
  const result=await new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.result);
   worker.onerror=()=>reject(Error('Graph layout failed'));
   worker.postMessage(input);
  });
  applyLayout(model,result);
 }finally{worker.terminate();}
 const box=details.querySelector('.canvas');
 const highlights=['Distance Transform','Trace Flow','Curl','Difference','Threshold','Reaction','Reaction–diffusion','Isocontour'];
 box.innerHTML=`<svg viewBox="0 0 ${model.width} ${model.height}" width="${model.width}" role="img" aria-label="Graph for seed ${seed}">
 <defs><marker id="tip${seed}" markerWidth="7" markerHeight="7" refX="7" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#b3c1c7"/></marker></defs>
 ${model.connections.map(e=>`<path d="${routePath(e.route)}" fill="none" stroke="#b3c1c7" stroke-width="1.6" marker-end="url(#tip${seed})"/>`).join('')}
 ${model.nodes.map(n=>`<g transform="translate(${n.x},${n.y})"><rect width="${n.width}" height="42" rx="7" fill="${highlights.includes(n.label)?'#955126':'#344952'}"/><text x="${n.width/2}" y="26" text-anchor="middle" fill="white" font-size="14">${n.label}</text></g>`).join('')}</svg>`;
 const button=document.createElement('button');
 button.textContent='Fit graph';
 button.onclick=()=>{
  const svg=box.querySelector('svg');
  svg.style.width=svg.style.width?'':'100%';
  button.textContent=svg.style.width?'Actual size':'Fit graph';
 };
 details.querySelector('summary').after(button);
}
