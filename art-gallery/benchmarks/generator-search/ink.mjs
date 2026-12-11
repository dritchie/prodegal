import {buildGraph} from '../../dist/generator-search/source/graph/graph.js';
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {strengthen} from '../../dist/generator-search/source/sampler-v9.mjs';
const base='art-gallery/dist/generator-search/iterations/',out=base+'87/';
for(const d of ['programs','images'])mkdirSync(out+d,{recursive:true});
const load=p=>JSON.parse(read(p));
let m=load(base+'84/manifest.json');
m.rows=[...m.rows.filter(r=>['hatch','contours'].includes(r.choices.marks)),...load(base+'85/manifest.json').rows].sort((a,b)=>a.seed-b.seed);
for(const r of m.rows){
 const p=load(base+r.id.split('-')[0].slice(1)+'/'+r.program);
 for(const k of ['id','image','program'])r[k]=r[k].replace(/i(84|85)-/,'i87-');
 strengthen(p.genome);r.nodes=buildGraph(p.genome).nodes.length;p.title=r.id;write(out+r.program,JSON.stringify(p));
}
m.count=m.rows.length;write(out+'manifest.json',JSON.stringify(m));
