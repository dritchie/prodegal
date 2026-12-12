import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {sampleDetailed} from '../../dist/generator-search/source/detail.mjs';
import {compileRun} from '../../dist/generator-search/source/engine/guided-generation.js';
import {fieldWithPrior,BASE_ABSTRACTIONS} from '../../dist/generator-search/source/library-v6.mjs';
import {buildGraph} from '../../dist/generator-search/source/graph/graph.js';
import {assertDistinctBlends} from '../../dist/guided-blends.js';
import {convertArchivedBlends} from './single-pass.mjs';
const root='art-gallery/dist/generator-search/',out=root+'iterations/'+process.argv[2]+'/';
const load=p=>JSON.parse(readFileSync(p+'.json'));
const c=load(out+'config'),norm=load(root+'normalization'),rows=[];
const field=Object.fromEntries(BASE_ABSTRACTIONS.find(a=>a.id==='field').options.map(o=>[o.id,o.prior]));
for(const [from,to,fraction] of c.transfers){
 if([from,to].includes('radial')||!field[from]||!field[to]||!(fraction>0&&fraction<1))throw Error('Invalid transfer');
 const amount=field[from]*fraction;
 field[from]-=amount;field[to]+=amount;
}
c.libraryPriors={field};
writeFileSync(out+'config.json',JSON.stringify(c,null,2));
c.replayCompiler=compileRun;c.convertControl=convertArchivedBlends;
for(const d of ['programs','images'])mkdirSync(out+d,{recursive:true});
for(const [index,r] of load(out+'control').entries()){
 const target=fieldWithPrior(r.seed,r.choices.field,field);
 if(target===r.choices.field)continue;
 const {genome,choices,edits,exploratory,candidates}=sampleDetailed(r.seed,c,norm,{choices:r.choices});
 if(choices.field!==target)throw Error('Source mismatch');
 assertDistinctBlends(genome);
 const id='i'+c.iteration+'-validation-'+index,program='programs/'+id+'.json';
 writeFileSync(out+program,JSON.stringify({format:'prodegal-program',version:2,title:id,genome}));
 rows.push({id,program,choices,edits,exploratory,candidates,seed:r.seed,split:r.split,image:'images/'+id+'.png',nodes:buildGraph(genome).nodes.length});
}
writeFileSync(out+'manifest.json',JSON.stringify({size:512,rows,count:rows.length}));
