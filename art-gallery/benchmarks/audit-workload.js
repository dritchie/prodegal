export function auditGroups({makeHybrid,rng}){
 const source=seed=>({version:2,seed,layers:[{field:{op:'waves',seed,scale:.3,detail:.4,bias:.5},mask:null,treatment:'relief',blend:'normal',opacity:1,palette:seed%8,frequency:.4,light:.3}],effects:[],lineage:{kind:'discovery',parents:[]}});
 const first=makeHybrid(source(1801),source(1802),'material',rng(1851));first.graph.nodes[first.graph.root].materialChannel='height';
 const guided=Array.from({length:3},(_,i)=>makeHybrid(first,source(1803),'guided',rng(1971+i)));for(const g of guided)g.graph.nodes[g.graph.root].guideChannel='edge';
 let a=first,b=makeHybrid(source(1811),source(1812),'material',rng(1852));
 for(let i=0;i<2;i++){a=makeHybrid(a,source(1820+i),'material',rng(1860+i));b=makeHybrid(b,source(1830+i),'iridescent',rng(1870+i));}
 const nested=['material','iridescent','effects'].map((method,i)=>makeHybrid(a,b,method,rng(2000+i)));
 const edited=nested.map(g=>structuredClone(g));edited[1].graph.nodes[edited[1].graph.nodes[edited[1].graph.root].a].amount=.13;edited[2].graph.nodes[edited[2].graph.nodes[edited[2].graph.root].b].detail=.91;
 const stacked=['material','mask','relief'].map((method,i)=>{const g=makeHybrid(first,source(1840),method,rng(2100+i)),root=g.graph.nodes[g.graph.root];root.reverse=!!(i%2);root.stack=['effects'];root.symmetry={mode:'mirrorXY'};root.amount=[.001,.02,.7][i];return g;});
 const coupled=Array.from({length:3},(_,i)=>makeHybrid(first,source(1841),'coupled',rng(2200+i)));
 return [{name:'guided',group:guided},{name:'nested parents',group:nested},{name:'same-ID edits',group:edited},{name:'stacks and weak contributions',group:stacked},{name:'coupled chemistry',group:coupled},{name:'ties',group:[nested[0],structuredClone(nested[0])]}];
}
export async function measureAudits(modules,progress=()=>{}){
 const results=[];for(const {name,group} of auditGroups(modules)){progress(name);const start=performance.now(),selected=await modules.chooseAuditedAsync([group]),ms=performance.now()-start;const candidates=[];for(const g of group)candidates.push((await modules.chooseAuditedAsync([[g]]))[0].audit);results.push({name,ms,selected:selected.map(g=>({root:g.graph.root,audit:g.audit})),candidates});}return results;
}
