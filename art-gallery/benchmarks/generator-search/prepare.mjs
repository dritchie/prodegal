import {assertDistinctBlends} from '../../dist/guided-blends.js';
import {sampleDetailed} from '../../dist/generator-search/source/detail.mjs';
import {sampleFinished} from '../../dist/generator-search/source/finish.mjs';
import {sampleCandidate as override,route,sampleStyle} from '../../dist/generator-search/source/sampler-v9.mjs';
import {sampleCandidate as sampleV8} from '../../dist/generator-search/source/sampler-v8.mjs';
import {sampleCandidate as sampleV7} from '../../dist/generator-search/source/sampler-v7.mjs';
import {sampleCandidate as sampleV6} from '../../dist/generator-search/source/sampler-v6.mjs';
import {snapshot as snapshotV6} from '../../dist/generator-search/source/library-v6.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {generate,featureMap,snapshot} from '../../dist/generator-search/source/library.mjs';
import {sampleCandidate as sampleV1} from '../../dist/generator-search/source/sampler.mjs';
import {sampleCandidate as sampleV5} from '../../dist/generator-search/source/sampler-v5.mjs';
import {snapshot as snapshotV5} from '../../dist/generator-search/source/library-v5.mjs';
import {sampleCandidate as sampleV4} from '../../dist/generator-search/source/sampler-v4.mjs';
import {snapshot as snapshotV4} from '../../dist/generator-search/source/library-v4.mjs';
import {sampleCandidate as sampleV3} from '../../dist/generator-search/source/sampler-v3.mjs';
import {snapshot as snapshotV3} from '../../dist/generator-search/source/library-v3.mjs';
import {sampleCandidate as sampleV2} from '../../dist/generator-search/source/sampler-v2.mjs';
import {buildGraph} from '../../dist/generator-search/source/graph/graph.js';
const [configPath,out,trainArg='96',evalArg='32',workerArg,workersArg='1']=process.argv.slice(2),config=JSON.parse(await readFile(configPath)),norm=JSON.parse(await readFile('art-gallery/dist/generator-search/normalization.json'));
if(config.optimizePriors||config.fixedPriorAudit){
 config.replayCompiler=(await import('../../dist/generator-search/source/engine/guided-generation.js')).compileRun;
 config.convertControl=(await import('./single-pass.mjs')).convertArchivedBlends;
}
const sampleCandidate=config.detail?sampleDetailed:config.finish?sampleFinished:config.samplerVersion===9?sampleStyle:config.samplerVersion===8?sampleV8:config.samplerVersion===7?sampleV7:config.samplerVersion===6?sampleV6:config.samplerVersion===5?sampleV5:config.samplerVersion===4?sampleV4:config.samplerVersion===3?sampleV3:config.samplerVersion===2?sampleV2:sampleV1;
await mkdir(out+'/programs',{recursive:true});await mkdir(out+'/images',{recursive:true});
const eligible=process.argv[8]?new Set(JSON.parse(await readFile(process.argv[8]))):null;
const audit=config.auditControl?JSON.parse(await readFile('art-gallery/dist/generator-search/iterations/'+config.auditControl+'/manifest.json')).rows:null;
const control=config.styleDelta?JSON.parse(await readFile('art-gallery/dist/generator-search/iterations/84/manifest.json')).rows:null;
const rows=[],train=+trainArg,evaluate=+evalArg;
const worker=workerArg===undefined?0:+workerArg,workers=+workersArg;
for(let i=worker;i<train+evaluate;i+=workers){
 const split=i<train?'search':(config.evaluationSplit??'validation'),index=i<train?i:i-train,seed=split!=='search'?(config.evaluationStart??810001)+index:(config.iteration>=41?41000001:410001)+config.iteration*10000+index;
 if(eligible&&!eligible.has(seed))continue;
 const patch=control&&route(seed,control[index].choices,config.stylePolicy);
 if(control&&(!patch||control[index].seed!==seed)){
  if(control[index].seed!==seed)throw Error('Control seed mismatch');
  continue;
 }
 let cached;
 if(audit){
  const reference=audit[index];
  if(reference.seed!==seed)throw Error('Audit seed mismatch');
  const {genome}=JSON.parse(await readFile('art-gallery/dist/generator-search/iterations/'+config.auditControl+'/'+reference.program));
  cached=sampleStyle(seed,config,norm,{...reference,genome});
  if(cached.genome===genome && !(config.boldInk&&['hatch','contours'].includes(reference.choices.marks)))continue;
 }
 const selected=cached??(patch?override(seed,{...config,styleOverride:patch},norm):sampleCandidate(seed,config,norm,config.samplerVersion===9?undefined:g=>buildGraph(g).nodes.length)),exploratory=selected.exploratory,count=selected.candidates;
 if(config.optimizePriors||config.fixedPriorAudit){
  config.convertControl(selected.genome);
  selected.nodes=buildGraph(selected.genome).nodes.length;
 }
 assertDistinctBlends(selected.genome);
 const id=`i${config.iteration}-${split}-${index}`,program=`programs/${id}.json`,image=`images/${id}.png`;
 await writeFile(out+'/'+program,JSON.stringify({format:'prodegal-program',version:2,title:id,genome:selected.genome}));
 rows.push({id,seed,split,version:6,image,program,nodes:selected.nodes,choices:selected.choices,edits:selected.edits,features:selected.features,prediction:selected.prediction,exploratory,candidates:count});
 if((i+1)%32===0)console.log('Plans',i+1,train+evaluate);
}
await writeFile(out+(workerArg===undefined?'/manifest.json':`/manifest-${worker}.json`),JSON.stringify({schemaVersion:1,size:512,count:rows.length,selection:'Unfiltered random draws from the frozen candidate generator; all rendered draws retained.',rows},null,2));
if(worker===0)await writeFile(out+'/snapshot.json',JSON.stringify((config.samplerVersion>=6?snapshotV6:config.samplerVersion===5?snapshotV5:config.samplerVersion===4?snapshotV4:config.samplerVersion===3?snapshotV3:snapshot)(config),null,2));
