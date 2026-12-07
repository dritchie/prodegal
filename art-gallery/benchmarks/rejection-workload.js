import {auditGroups} from './audit-workload.js';
export async function measureRejection(modules,progress=()=>{}){
 const results=[];for(const {name,group}of auditGroups(modules)){progress(name);const stats={},start=performance.now(),selected=await modules.chooseAuditedAsync([group],()=>{},[],null,()=>{},{stats}),ms=performance.now()-start;results.push({name,ms,stats,selected:selected.map(g=>({root:g.graph.root,audit:g.audit}))});}return results;
}
