import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {eliminateDeadCode} from './eliminate.mjs';
import {createHash} from 'node:crypto';
import {tokenizer} from '../../data/tokens-v1/tokenizer.mjs';
import {quantCodec} from '../../data/tokens-v1/quantized.mjs';
import {validateProgram} from '../image-dag-review/dist/hybrid-genome.js';
const read=f=>JSON.parse(readFileSync(f));
const root=(process.argv[3]||'runs/graph15-v1')+'/',dir='data/tokens-v1/',mode=process.argv[2]||'raw';
const out=root+(mode==='raw'?'review':mode+'-review')+'/';
if(mode!=='rollout')mkdirSync(out,{recursive:true});
const tok=tokenizer(read(dir+'vocab.json')),codec=quantCodec(read(dir+'schema.json'),read(dir+'rules.json'));
const {profile}=read('runs/graph15-v1/ports.json');
function need(ok,why){if(!ok)throw Error(why)}
function assess({ids,temp,index}){
 const id=Math.round(temp*100)+'-'+String(index).padStart(4,'0');
 const r={temp,index,id,length:ids.length,stage:'context'};
 try{
  need(ids.at(-1)===2,'Missing EOS');
  r.stage='syntax';
  const code=tok.decode(ids),lines=code.split('\n').slice(0,-1);
  r.generatedNodes=lines.length;
  r.stage='root';
  need(/^\d+=(art|hybrid)\(/.test(lines.at(-1)),'Missing artwork root');
  r.stage='ports';
  const nodes=[],seeds=[];
  for(const line of lines){
   const [,op,body]=line.match(/^\d+=(\w+)\((.*)\)$/);
   const args=body?body.split(','):[];
   let cost=1,depth=1;
   function check(p,s,inside=false){
    const port=op+'.'+p.key;
    if(s.startsWith('[')){
     const a=s==='[]'?[]:s.slice(1,-1).split(';');
     need(p.length?.[a.length],port+' list');
     for(const t of a)check(p,t,true);
    }else if(s.startsWith('@')){
     const j=+s.slice(1),n=nodes[j];
     need(!!p.length===inside&&p.ref[n.op],port+' reference');
     cost+=n.cost;depth=Math.max(depth,n.depth+1);
    }else if(s.startsWith('#')){
     const k=+s.slice(1);
     need(p.seed&&k<=seeds.length,port+' seed');
     seeds[k]??=createHash('sha256').update(id+'-'+k).digest().readUInt32LE()>>>2;
    }else if(Object.hasOwn(p.enum,s))return;
    else{
     const v=Number(s.replace(/^!/,''));
     need(!!p.length===inside&&v>=p.min&&v<=p.max&&(p.real||Number.isInteger(v)),port+' number');
    }
   }
   args.forEach((s,i)=>check(profile[op][i],s));
   nodes.push({op,cost,depth});
  }
  const live=eliminateDeadCode(code,seeds);
  r.nodes=live.nodes;
  r.deadNodes=r.generatedNodes-r.nodes;
  // The root cost and depth already include all reachable dependencies.
  const rootNode=nodes.at(-1);
  need(rootNode.cost<=8192&&rootNode.depth<=64,'Expansion limit');
  r.stage='engine';
  const graph=codec.decode(live);
  validateProgram(graph);
  if(mode==='rollout')return {...r,stage:'ready',graph};
  if(mode==='control'){r.stage='ready';return r}
  writeFileSync(out+id+'.json',JSON.stringify(graph));
  writeFileSync(out+id+'.txt',live.code);
  r.stage='ready';
 }catch(e){r.error=e.message.slice(0,100)}
 return r;
}
if(mode==='rollout'){
 for await(const line of createInterface({input:process.stdin})){
  console.log(JSON.stringify(JSON.parse(line).map(assess)));
 }
}else{
const rows=readFileSync(root+mode+'/outputs.jsonl','utf8').trim().split('\n').map(s=>assess(JSON.parse(s)));
writeFileSync(out+'checks.json',JSON.stringify(rows));
console.log(Object.entries(Object.groupBy(rows,r=>r.error||r.stage)).map(([k,v])=>[k,v.length]).sort((a,b)=>b[1]-a[1]).slice(0,12));
}
