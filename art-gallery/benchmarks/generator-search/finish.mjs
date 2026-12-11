import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {finish} from '../../dist/generator-search/source/finish.mjs';
const [id,control]=process.argv.slice(2),root='art-gallery/dist/generator-search/',out=root+'iterations/'+id+'/';
const load=p=>JSON.parse(readFileSync(p));
const rows=[],recipe=load(out+'config.json').finish;
for(const d of ['programs','images'])mkdirSync(out+d,{recursive:true});
for(const [index,r] of load(out+'control.json').entries()){
 const p=load(root+'iterations/'+r.run+'/'+r.program);
 const sample=finish({...r,genome:p.genome},recipe,r.seed);
 if(!sample.edits.finish)continue;
 const key='i'+id+'-validation-'+index,program='programs/'+key+'.json';
 writeFileSync(out+program,JSON.stringify({...p,title:key}));
 const {genome,...row}=sample;
 rows.push({...row,id:key,image:'images/'+key+'.png',program});
}
writeFileSync(out+'manifest.json',JSON.stringify({size:512,rows,count:rows.length}));
