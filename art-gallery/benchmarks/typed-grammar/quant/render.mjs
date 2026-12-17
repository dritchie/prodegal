import {readFileSync,writeFileSync,mkdirSync,existsSync,renameSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {codec} from '../compact-v2/codec.mjs';
import {setup} from './quant.mjs';
import {renderPixels} from '../type-only-v1/dist/engine.js';
import {renderHybrid} from '../type-only-v1/dist/hybrid-renderer.js';
import {validateProgram} from '../type-only-v1/dist/hybrid-genome.js';
const [worker,workers,root='runs/quant-v1',size='192']=process.argv.slice(2);
const table=JSON.parse(readFileSync('data/compact-v2/schema.json'));
const modes=['original','64','256','1000','adaptive'];
const quant=modes.slice(1).map(m=>setup(table,m)),{decode}=codec(table);
mkdirSync(root,{recursive:true});
for(let shard=0;shard<10;shard++){
 const rows=gunzipSync(readFileSync('data/compact-v2/train/'+String(shard).padStart(4,'0')+'.jsonl.gz')).toString().split('\n');
 for(let j=0;j<100;j++){
  const i=shard*100+j,path=root+'/'+i;
  if(i%workers!==+worker||existsSync(path+'.json'))continue;
  const {id,code}=JSON.parse(rows[j*19]),imgs=[],errors=[],tokens=[];
  for(const [k,m] of modes.entries()){
   try{
    const q=k?quant[k-1]:null,record=k?q.encode(code):{code};
    tokens.push(record.code);
    const g=k?q.decode(record):decode(code);
    validateProgram(g);
    const rgba=(g.version===3?renderHybrid:renderPixels)(g,+size);
    const rgb=Buffer.alloc(+size*size*3);
    for(let a=0,b=0;a<rgba.length;a+=4){rgb[b++]=rgba[a];rgb[b++]=rgba[a+1];rgb[b++]=rgba[a+2]}
    imgs.push(rgb);
   }catch(e){errors.push([m,e.message]);imgs.push(Buffer.alloc(size*size*3))}
  }
  writeFileSync(path+'.rgb.gz',gzipSync(Buffer.concat(imgs),{level:1}));
  writeFileSync(path+'.txt.gz',gzipSync(tokens.join('\n\n')));
  writeFileSync(path+'.tmp',JSON.stringify({i,id,errors}));
  renameSync(path+'.tmp',path+'.json');
  console.log(i,id,JSON.stringify(errors));
 }
}
