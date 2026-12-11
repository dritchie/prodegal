import {readFile,writeFile,readdir} from 'node:fs/promises';import{createHash}from'node:crypto';
import{buildGraph}from'../../dist/generator-search/source/graph/graph.js';
const root='art-gallery/dist/generator-search/iterations';
for(const id of process.argv.slice(2)){
 const p=root+'/'+id,m=JSON.parse(await readFile(p+'/manifest.json')),rows=[];
 for(const r of m.rows.filter(r=>r.split!=='search')){const g=JSON.parse(await readFile(p+'/'+r.program)),model=buildGraph(g.genome),ops=new Map(model.nodes.map(n=>[n.id,n.op])),features={};
 for(const n of model.nodes)features['node:'+n.op]=(features['node:'+n.op]??0)+1;
 for(const e of model.edges){const key=`edge:${ops.get(e.source)}>${ops.get(e.target)}:${e.input??''}:${e.output??''}`;features[key]=(features[key]??0)+1;}
 const incoming=new Map(model.nodes.map(n=>[n.id,model.edges.filter(e=>e.target===n.id)])),cache=new Map();function signature(id){if(cache.has(id))return cache.get(id);const s=ops.get(id)+'('+incoming.get(id).map(e=>`${e.input??''}:${e.output??''}:${signature(e.source)}`).sort().join('|')+')',h=createHash('sha256').update(s).digest('hex');cache.set(id,h);return h;}
 const skeleton=createHash('sha256').update(model.nodes.map(n=>signature(n.id)).sort().join('|')).digest('hex');rows.push({id:r.id,features,skeleton});}
 await writeFile(p+'/graph-diversity.json',JSON.stringify(rows));console.log('Graph descriptors',id,rows.length);
}
