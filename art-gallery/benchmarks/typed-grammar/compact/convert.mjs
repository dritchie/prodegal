import {codec,learn} from './codec.mjs';
import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const [src,out,task]=process.argv.slice(2);
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=file=>JSON.parse(readFileSync(file));
const manifest=read(join(src,'manifest.json'));
function lines(f){
 const raw=readFileSync(join(src,f.file));
 assert.equal(sha(raw),f.sha256);
 const rows=gunzipSync(raw).toString().trimEnd().split('\n');
 assert.equal(rows.length,f.rows);
 return rows;
}
function save(name,data){
 const file=join(out,name);
 writeFileSync(file+'.tmp',data);
 renameSync(file+'.tmp',file);
}
if(task==='schema'){
 function* training(){
  for(const f of manifest.files.filter(f=>f.file.startsWith('train/')).slice(0,12))
   for(const line of lines(f))yield JSON.parse(line).program;
 }
 const table=learn(training());
 save('schema.json',JSON.stringify(table,null,1));
 console.log(Object.keys(table).length,'signatures');
}else{
 const schema=readFileSync(join(out,'schema.json'));
 const hash=sha(schema),{encode,decode}=codec(JSON.parse(schema));
 const worker=Number(task),workers=Number(process.argv[5]);
 const files=manifest.files.filter((f,i)=>i%workers===worker);
 for(const f of files){
  const result=f.file+'.verified';
  if(existsSync(join(out,result))){
   const old=read(join(out,result));
   assert.equal(old.schema,hash);assert.equal(old.source,f.sha256);
   assert.equal(old.sha256,sha(readFileSync(join(out,f.file))));
   continue;
  }
  const examples=[],stats={file:f.file,source:f.sha256,schema:hash,rows:f.rows,chars:0,refs:0,instructions:0,shared:0,named:0};
  for(const line of lines(f)){
   const {id,seed,structure,program}=JSON.parse(line);
   const code=encode(program);
   // Match the original serialized program, not just an operation inventory.
   const raw=line.slice(line.indexOf('"program":')+10,-1);
   if(JSON.stringify(decode(code))!==raw)throw Error('Round trip failed at '+id);
   const refs=code.match(/@\d+/g).length-1, instructions=code.split('\n').length-1;
   stats.chars+=code.length;stats.instructions+=instructions;stats.refs+=refs;
   stats.shared+=Number(refs>=instructions);
   stats.named+=(code.match(/=named_/g)??[]).length;
   examples.push(JSON.stringify({id,seed,structure,code})+'\n');
  }
  const text=examples.join('');
  mkdirSync(join(out,f.file.split('/')[0]),{recursive:true});
  save(f.file,gzipSync(text,{level:2}));
  const data=readFileSync(join(out,f.file));
  assert.equal(gunzipSync(data).toString(),text);
  stats.bytes=data.length;stats.sha256=sha(data);
  save(result,JSON.stringify(stats));
 }
}
