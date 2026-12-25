// Collapse equal scalar expressions, not merely nodes with equal labels.
// Context-dependent channel reads retain their preview binding and input ports.
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const bound=v=>!!v&&typeof v==='object'&&(v.op==='channel'||v.op==='previousComposite'||Object.values(v).some(bound));
export function shareExpressions(nodes,edges,program){
 // An artworkChannel expands a complete, self-contained program. When its
 // scalar consumer is shared, share the corresponding material stages too.
 // Keep distinct stages inside one artwork separate, even with equal settings.
 const artworkKeys=new WeakMap();
 function embeddedKey(n){
  const path=n.edit?.path;
  const index=path?.lastIndexOf('artwork')??-1;
  if(index<0)return null;
  let artwork=program;
  for(let i=0;i<=index;i++)artwork=artwork[path[i]];
  if(!artwork?.version)return null;
  if(!artworkKeys.has(artwork))artworkKeys.set(artwork,canonical(artwork));
  return canonical([artworkKeys.get(artwork),path.slice(index+1),n.op,n.edit.kind,n.edit.method]);
 }
 const groups=new Map(),redirect=new Map(),kept=[];
 for(const n of nodes){
  const p=n.preview;
  const eligible=['field','mask'].includes(p?.type)&&p.expr&&n.edit&&!n.edit.kind&&!n.sequenceStep;
  const key=eligible?canonical({type:p.type,expr:p.expr,binding:bound(p.expr)?p.binding:null}):embeddedKey(n);
  const prior=key&&groups.get(key);
  if(prior){
   // Different consumers of the same artwork can request different channels.
   for(const key of n.outputs)if(!prior.outputs.includes(key)){
    prior.outputs.push(key);
    prior.channelPreviews[key]=n.channelPreviews[key];
   }
   redirect.set(n.id,prior.id);
   prior.sharedEdits??=[prior.edit];
   if(!prior.sharedEdits.some(e=>canonical(e)===canonical(n.edit)))prior.sharedEdits.push(n.edit);
   prior.sharedCopies=(prior.sharedCopies??1)+1;
  }else{kept.push(n);if(key)groups.set(key,n);}
 }
 const id=k=>redirect.get(k)??k;
 const seen=new Set(),links=[];
 for(const e of edges){
  // A duplicate expression's input edges are already represented by its owner.
  if(redirect.has(e.target))continue;
  const next={...e,source:id(e.source)},key=canonical([next.source,next.target,next.port,next.output]);
  if(!seen.has(key)){seen.add(key);links.push(next);}
 }
 for(const n of kept){n.inputs=n.inputs.map(([port,source])=>[port,id(source)]);if(n.layerHeight)n.layerHeight=id(n.layerHeight);if(n.layerSource)n.layerSource=id(n.layerSource);}
 return {nodes:kept,edges:links};
}
