// Learn conservative argument domains for checking raw model samples, from train only.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const load=path=>JSON.parse(readFileSync(path));
const dir='data/tokens-v1/',manifest=load(dir+'manifest.json'),v=load(dir+'vocab.json');
const profile=Object.fromEntries(v.ops.map(([op,keys])=>[op,keys.map(key=>({key,ref:{},enum:{}}))]));
function observe(p,s,types){
 if(s.startsWith('@')){p.ref[types[+s.slice(1)]]=1;return}
 if(s.startsWith('#')){p.seed=true;return}
 if(s.startsWith('[')){
  const items=s==='[]'?[]:s.slice(1,-1).split(';');
  p.length??={};p.length[items.length]=1;
  for(const item of items)observe(p,item,types);
  return;
 }
 if(s.startsWith('!'))s=s.slice(1);
 if(Number.isFinite(+s)){
  p.min=Math.min(p.min??Infinity,+s);p.max=Math.max(p.max??-Infinity,+s);
  if(!Number.isInteger(+s))p.real=true;
 }else p.enum[s]=1;
}
let count=0;
for(const f of manifest.files){
 if(f.split!=='train')continue;
 const buf=gunzipSync(readFileSync('data/quant-adaptive-v1/'+f.stem+'.jsonl.gz')).toString().trimEnd();
 for(const line of buf.split('\n')){
  const {code}=JSON.parse(line),types=[];
  for(const inst of code.split('\n').slice(0,-1)){
   const [,op,body]=inst.match(/^\d+=(\w+)\((.*)\)$/);
   const args=body?body.split(','):[];
   const spec=profile[op];
   for(let i=0;i<args.length;i++)observe(spec[i],args[i],types);
   types.push(op);
  }
  count++;
 }
}
writeFileSync('runs/graph15-v1/ports.json',JSON.stringify({count,profile}));
console.log('Checked argument profiles from',count,'training examples');
