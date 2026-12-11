import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {coverage} from './coverage.mjs';
import {BASE_ABSTRACTIONS,EDITS} from '../../dist/generator-search/source/library-v3.mjs';
const [parent,idArg,targetArg,costArg]=process.argv.slice(2),config=JSON.parse(await readFile(parent)),id=+idArg,target=+targetArg,allowed=structuredClone(config.allowedChoices??{}),removed=[],protectedGroups=new Set(['field','symmetry','deformation','palette']);
const costWeight=+(costArg??0),routes=coverage(config.allowedChoices).routes,costs=new Map(routes.map(r=>[`${r.decision}:${r.option}`,r.nodes]));
const candidates=BASE_ABSTRACTIONS.filter(a=>!protectedGroups.has(a.id)).flatMap(a=>a.options.filter(o=>!['none','smooth','allover','tone'].includes(o.id)&&!(a.parameter&&o.id==='2')).map(o=>({group:a.id,id:o.id,weight:a.parameter?['low','middle','high'].reduce((s,k,i)=>s+(config.predictor.weights[`${a.id}:${k}`]??0)*[(1-o.value)**2,2*o.value*(1-o.value),o.value**2][i],0):(config.predictor.weights[`${a.id}:${o.id}`]??0)}))).map(c=>({...c,cost:costs.get(`${c.group}:${c.id}`)??0,priority:c.weight-costWeight*(costs.get(`${c.group}:${c.id}`)??0)})).sort((a,b)=>a.priority-b.priority);
for(const candidate of candidates){
 if(removed.length>=target)break;
 const a=BASE_ABSTRACTIONS.find(a=>a.id===candidate.group),before=allowed[a.id]??a.options.map(o=>o.id);if(before.length<=1||!before.includes(candidate.id))continue;
 allowed[a.id]=before.filter(x=>x!==candidate.id);const check=coverage(allowed);
 if(check.missing.length)allowed[a.id]=before;else{removed.push(candidate);console.log('Removed',a.id,candidate.id,removed.length);}
}
const p=`art-gallery/dist/generator-search/iterations/${id}`;await mkdir(p,{recursive:true});config.iteration=id;config.samplerVersion=3;config.allowedChoices=allowed;config.name=`Pruned construction library · ${removed.length} removals`;config.description=`Coverage-constrained backward elimination: propose removing the weakest fitted main-effect options, retain a removal only if all 89 language capabilities remain reachable, then measure the resulting generator on held-out development seeds. Removed ${removed.length} options; this experiment does not assume fitted weights prove causality.`;config.pruning={costWeight,parentIteration:JSON.parse(await readFile(parent)).iteration,removed};
await writeFile(p+'/config.json',JSON.stringify(config,null,2));await writeFile(p+'/coverage.json',JSON.stringify(coverage(allowed)));console.log('Pruning complete',id,removed.length);
