import {convertArchivedBlends} from './single-pass.mjs';
import {assertDistinctBlends} from '../../dist/guided-blends.js';
import {buildGraph} from '../../dist/generator-search/source/graph/graph.js';
import {refineDetail,tune,finalizeGround} from '../../dist/generator-search/source/detail.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {finish} from '../../dist/generator-search/source/finish.mjs';
const [id,control]=process.argv.slice(2),root='art-gallery/dist/generator-search/',out=root+'iterations/'+id+'/';
const load=p=>JSON.parse(readFileSync(p));
const rows=[],config=load(out+'config.json'),recipe=config.finish;
for(const d of ['programs','images'])mkdirSync(out+d,{recursive:true});
for(const [index,r] of load(out+'control.json').entries()){
 const p=load(root+'iterations/'+r.run+'/'+r.program);
 const base={...r,genome:p.genome};
 const changed=convertArchivedBlends(base.genome);
 let sample=process.argv[4]==='singlePass'?base:config.tune?tune(base,process.argv[4],config.tune[process.argv[4]]):config.detail?refineDetail(base,config.detail):finish(base,recipe,r.seed);
 sample=finalizeGround(sample,config.iteration);
 assertDistinctBlends(sample.genome);
 if(sample===base&&!changed)continue;
 if(changed){
  sample.nodes=buildGraph(sample.genome).nodes.length;
  sample.edits={...sample.edits,singlePass:true};
 }
 const key='i'+id+'-validation-'+index,program='programs/'+key+'.json';
 writeFileSync(out+program,JSON.stringify({...p,genome:sample.genome,title:key}));
 const {genome,...row}=sample;
 rows.push({...row,id:key,image:'images/'+key+'.png',program});
}
writeFileSync(out+'manifest.json',JSON.stringify({size:512,rows,count:rows.length}));
