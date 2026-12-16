import {buildGraph} from './graph-editor/graph.js';
import {layoutInput,applyLayout,routePath} from './graph-editor/layout.js';

export async function diagram(seed,details){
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
 const highlights=['Advect','Advection','Multiply','Distance Transform','Trace Flow','Curl','Difference','Threshold','Reaction','Reaction–diffusion','Isocontour'];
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
