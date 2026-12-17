// Reuse exactly the 5000 rows in the lossless-v2 length audit.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {setup} from './quant.mjs';
import {validateProgram} from '../type-only-v1/dist/hybrid-genome.js';
const table=JSON.parse(readFileSync('data/compact-v2/schema.json'));
const encoders=['64','256','1000','adaptive'].map(m=>setup(table,m));
const counts={},escapes={};
for(let i=0;i<500;i++){
 const file='data/compact-v2/train/'+String(i).padStart(4,'0')+'.jsonl.gz';
 const data=gunzipSync(readFileSync(file)).toString().trimEnd().split('\n');
 const sample=[];
 for(let n=0;n<data.length;n+=200){
  const {id,code}=JSON.parse(data[n]);
  const records=encoders.map(q=>q.encode(code));
  for(let k=0;k<records.length;k++)validateProgram(encoders[k].decode(records[k]));
  sample.push([code,...records.map(r=>r.code)]);
  for(const instr of records[2].code.split('\n').slice(0,-1)){
   const [,op,body]=instr.match(/^\d+=(\w+)\((.*)\)$/);
   const {fixed,keys}=table[op],fields=keys.filter(key=>!Object.hasOwn(fixed,key));
   body.split(',').forEach((val,index)=>{
    if(/\d\.\d/.test(val)){
     const key=op+'.'+fields[index];
     counts[key]=(counts[key]??0)+1;
     escapes[key]??=val;
    }
   });
  }
 }
 writeFileSync('runs/quant-v1/lengths/'+i+'.gz',gzipSync(JSON.stringify(sample),{level:1}));
 if(i%50===0)console.log(i);
}
console.log(Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,50).map(([k,n])=>[k,n,escapes[k]]));
