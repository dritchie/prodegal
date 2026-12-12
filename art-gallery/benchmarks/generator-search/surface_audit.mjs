// Apply only the two disjoint edits to newly sampled controls.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tune} from '../../dist/generator-search/source/detail.mjs';
import {assertDistinctBlends} from '../../dist/guided-blends.js';
const [base,out,id]=process.argv.slice(2);
const read=f=>JSON.parse(readFileSync(f));
const recipe=read(`art-gallery/dist/generator-search/iterations/${id}/config.json`);
const original=read(base+'/config.json');
const manifest=read(base+'/manifest.json');
const rows=[];
for(const folder of ['images','programs'])mkdirSync(out+'/'+folder,{recursive:true});
for(const r of manifest.rows){
 const program=read(base+'/'+r.program);
 let sample={...r,genome:program.genome};
 for(const key of ['motif-structure','motif-lightShape'])sample=tune(sample,key,recipe.tune[key]);
 const {genome,...row}=sample;
 if(!row.edits?.['motif-structure']&&!row.edits?.['motif-lightShape'])continue;
 assertDistinctBlends(genome);
 if(row.nodes!==r.nodes)throw Error('Graph size changed for '+r.id);
 writeFileSync(out+'/'+r.program,JSON.stringify({...program,genome}));
 rows.push(row);
}
writeFileSync(out+'/manifest.json',JSON.stringify({...manifest,rows,count:rows.length}));
writeFileSync(out+'/config.json',JSON.stringify({...original,tune:recipe.tune,iteration:Number(id)}));
