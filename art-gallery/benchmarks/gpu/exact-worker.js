import {auditGroups} from '../audit-workload.js';
self.onmessage=async({data})=>{try{
 const base=data.baseline?'/baseline/dist/':'../../dist/',version=data.baseline?'?v=terrace-levels-1':'?v=terrace-levels-1';
 const {configureGpu,gpuDiagnostics}=await import(base+'gpu.js'+version);configureGpu(true);
 const modules={...await import(base+'hybrid-renderer.js'+version),...await import(base+'hybrid-genome.js'+version),...await import(base+'genetics.js'+version)};
 const {speculativePlan}=await import(base+'exploration.js'+version),fixture=auditGroups(modules),parents=Object.values(fixture[0].group[0].graph.nodes).filter(n=>n.kind==='source').slice(0,2).map(n=>n.genome),results=[];
 for(const [name,groups] of [['fixtures',fixture.map(x=>x.group)],['generation',speculativePlan(parents.map(g=>({g,vote:1})),{},2,modules.rng(123456)).groups]]){
 const stats={},start=performance.now(),selected=await modules.chooseAuditedAsync(groups,()=>{},[],null,()=>{},{...data.options,stats});results.push({name,ms:performance.now()-start,stats,selected:selected.map(g=>({root:g.graph.root,audit:g.audit}))});
 }
 self.postMessage({results,diagnostics:gpuDiagnostics()});
}catch(error){self.postMessage({error:error.stack});}};
