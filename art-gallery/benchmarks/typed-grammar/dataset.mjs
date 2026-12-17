// Run under Node 18+ on the training host. Each process owns one shard.
import {draw,exhausted} from './grammar.mjs';
import {encodePrograms} from '../../dist/program-format.js';
import {validateProgram} from '../../dist/hybrid-genome.js';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {mkdirSync,writeFileSync,renameSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const [out,index,size]=process.argv.slice(2);
const part=Number(index),count=Number(size);
assert(Number.isInteger(part)&&part>=0&&Number.isInteger(count)&&count>0);
const digest=data=>createHash('sha256').update(data).digest('hex');
// Only operation identity, port names and ordered child structure matter.
// Group even unshared copies with shared variants of the same expression.
const labels=new Set(['op','kind','method','inputType','type','mode','channel','treatment']);
function topology(n){
 let s='';
 for(const k of Object.keys(n).sort()){
  const v=n[k];
  if(v&&typeof v==='object'){
   const child=topology(v);
   if(child)s+=k+'('+child+')';
  }else if(labels.has(k)&&typeof v==='string')s+=k+'='+v+',';
 }
 return s;
}
const name=String(part).padStart(4,'0');
const rows={train:[],validation:[],test:[]},errors={},files=[];
const stats={part,count,errors,files,shared:0,hybrid:0,programBytes:0,maxBytes:0};
const ids=[];
for(let id=part*count;id<(part+1)*count;id++){
 let seed=100000000+id,g,shared;
 for(let attempt=0;attempt<100;attempt++,seed+=10000000){
  const state={};
  try{
   const candidate=encodePrograms(draw(seed,state));
   validateProgram(candidate);
   g=candidate;shared=state.shared;break;
  }catch(e){
   const reason=e===exhausted?'expansion budget':e.message;
   if(e!==exhausted&&!/^(Invalid composition:|Program exceeds render budget)/.test(reason))throw e;
   errors[reason]=(errors[reason]??0)+1;
  }
 }
 assert(g,'retry limit');
 const shape=digest(topology(g)),bucket=parseInt(shape.slice(0,8),16)%100;
 const split=bucket===0?'test':bucket===1?'validation':'train';
 const json=JSON.stringify(g,(_,v)=>{
  if(typeof v==='number')assert(Number.isFinite(v),'nonfinite parameter at '+seed);
  return v;
 });
 stats.shared+=Number(!!shared);stats.hybrid+=Number(g.version===3);
 stats.programBytes+=json.length;stats.maxBytes=Math.max(stats.maxBytes,json.length);
 rows[split].push('{"id":'+id+',"seed":'+seed+',"structure":"'+shape+'","program":'+json+'}\n');
 ids.push(digest(json)+'\n');
}
function save(file,bytes){
 const path=join(out,file);
 writeFileSync(path+'.partial',bytes);
 renameSync(path+'.partial',path);
}
for(const [split,lines] of Object.entries(rows)){
 if(!lines.length)continue;
 mkdirSync(join(out,split),{recursive:true});
 const file=split+'/'+name+'.jsonl.gz',text=lines.join('');
 const compressed=gzipSync(text,{level:2});
 save(file,compressed);
 const disk=readFileSync(join(out,file));
 assert.equal(gunzipSync(disk).toString(),text);
 files.push({file,rows:lines.length,bytes:disk.length,sha256:digest(disk)});
}
save(name+'.hashes',ids.join(''));
save(name+'.json',JSON.stringify(stats));
