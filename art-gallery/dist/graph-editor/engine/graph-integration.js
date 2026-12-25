import {reviseCompletedVotes} from './guided-preferences.js';
import {id,validateProgram} from './hybrid-genome.js';
// Work on a detached session; callers persist it before exposing the edited artwork.
export function replaceArtwork(state,original,edited,revision=crypto.randomUUID()){
 validateProgram(edited);
 const next=structuredClone(state),g=structuredClone(edited),oldKey=id(original);
 // Hybrid nodes are shared in the packed library. Give this edited graph its own
 // namespace so editing an ancestor cannot silently change another artwork.
 if(g.version===3){const keys=new Map(Object.keys(g.graph.nodes).map(k=>[k,`${k}-edit-${revision}`]));g.graph={root:keys.get(g.graph.root),nodes:Object.fromEntries(Object.entries(g.graph.nodes).map(([k,n])=>[keys.get(k),n.kind==='source'?n:{...n,a:keys.get(n.a),b:keys.get(n.b)}]))};delete g.audit;}
 // An edited graph no longer represents its original semantic choices.
 delete g.generationTrace;
 if(next.guidedLearning){for(const round of next.guidedLearning.rounds)round.rows=round.rows.filter(row=>row.id!==oldKey);}
 const key=id(g);
 next.rounds=next.rounds.map(batch=>batch.map(item=>id(item)===oldKey?g:item));
 for(const entry of next.mixingBoard??[])if(id(entry.g)===oldKey)entry.g=g;
 if(next.favorites[oldKey]){delete next.favorites[oldKey];next.favorites[key]=g;}
 if(next.votes[oldKey]){const vote=next.votes[oldKey];delete next.votes[oldKey];next.votes[key]={...vote,g};}
 for(const field of ['titles','favoriteFolders'])if(next[field]&&Object.hasOwn(next[field],oldKey)){const value=next[field][oldKey];delete next[field][oldKey];next[field][key]=value;}
 if(next.guidedLearning)reviseCompletedVotes(next);
 delete next.descriptors?.[oldKey];
 return {state:next,artwork:g};
}
export async function graphImage(program){
 const [{buildGraph},{layoutInput,applyLayout,connectionPoints,routePath}]=await Promise.all([import('./graph-editor/graph.js'),import('./graph-editor/layout.js')]);
 const model=buildGraph(program);
 const result=await new Promise((resolve,reject)=>{const worker=new Worker(new URL('./graph-editor/layout-worker.js',import.meta.url));const timer=setTimeout(()=>{worker.terminate();reject(Error('Graph layout timed out.'));},60000);const finish=(error,value)=>{clearTimeout(timer);worker.terminate();error?reject(error):resolve(value);};worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data.result);worker.onerror=()=>finish(Error('Could not lay out this graph.'));worker.postMessage(layoutInput(model));});
 applyLayout(model,result);
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const lookup=new Map(model.nodes.map(n=>[n.id,n]));
 const colors={generator:'#245c55',operation:'#354b69',spatial:'#594175',simulation:'#715022',material:'#703f57',post:'#4b522d'};
 const links=model.connections.map(e=>`<path d="${routePath(connectionPoints(e,lookup),model.nodes)}" fill="none" stroke="#8893a5" stroke-width="2"/>`).join('');
 const nodes=model.nodes.map(n=>`<g><rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="${n.kind==='generator'||n.kind==='simulation'?16:3}" fill="${colors[n.kind]??'#343943'}" stroke="#a6b2c4"/><foreignObject x="${n.x+12}" y="${n.y+10}" width="${n.width-24}" height="${n.height-12}"><div xmlns="http://www.w3.org/1999/xhtml" style="font:600 14px system-ui;color:#f5f6fa">${esc(n.label)}<div style="font:12px system-ui;color:#d2d8df;margin-top:3px">${esc(n.op==='output'?'Image':n.kind)}</div></div></foreignObject></g>`).join('');
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${model.width}" height="${model.height}" viewBox="0 0 ${model.width} ${model.height}"><rect width="100%" height="100%" fill="#17191e"/>${links}${nodes}</svg>`);
}
