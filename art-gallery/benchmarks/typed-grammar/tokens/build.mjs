import {vocabulary,tokenizer,SIZE} from './tokenizer.mjs';
import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {endianness} from 'node:os';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [src,out,job,workers]=process.argv.slice(2);
assert.equal(endianness(),'LE');
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=(dir,name)=>JSON.parse(readFileSync(join(dir,name)));
const manifest=read(src,'manifest.json'),schema=read(src,'schema.json');
function save(name,data){
 const file=join(out,name);
 writeFileSync(file+'.tmp',data);
 renameSync(file+'.tmp',file);
}
function lines(f){
 const buf=readFileSync(join(src,f.file));assert.equal(sha(buf),f.sha256);
 const rows=gunzipSync(buf).toString().trimEnd().split('\n');
 assert.equal(rows.length,f.rows);return rows;
}
if(job==='vocab'){
 function* train(){
  for(const f of manifest.files.filter(f=>f.file.startsWith('train/')).slice(0,12))
   for(const s of lines(f))yield JSON.parse(s).code;
 }
 const vocab=vocabulary(schema,train());
 save('vocab.json',JSON.stringify(vocab,null,1));
 console.log(vocab.ops.length,'operations',vocab.enums.length,'enums');
 process.exit();
}
const vocab=read(out,'vocab.json'),rel=tokenizer(vocab),abs=tokenizer(vocab,{absolute:true});
const vocabHash=sha(readFileSync(join(out,'vocab.json')));
for(const f of manifest.files){
 const stem=f.file.replace('.jsonl.gz',''),[split,index]=stem.split('/');
 if(Number(index)%Number(workers)!==Number(job))continue;
 if(existsSync(join(out,stem+'.json'))){
  const old=read(out,stem+'.json');
  assert.equal(old.sha256,f.sha256);assert.equal(old.vocab,vocabHash);
  for(const ext of ['bin','idx'])assert.equal(old[ext],sha(readFileSync(join(out,stem+'.'+ext))));
  continue;
 }
 const series=[],counts=new Uint32Array(SIZE),offsets=new Uint32Array(f.rows*3);
 const refs={},sample=[],data=lines(f);
 let length=0,absolute=0,totalRefs=0,adjacent=0;
 function record(op,port,i,j){
  totalRefs++;if(j===i-1)adjacent++;
  if(split!=='train')return;
  const key=op*64+port;
  const pair=refs[key]??=[{},{}];
  pair[0][i-j-1]=(pair[0][i-j-1]??0)+1;
  pair[1][j]=(pair[1][j]??0)+1;
 }
 for(let n=0;n<data.length;n++){
  const {id,code}=JSON.parse(data[n]);
  const ids=rel.encode(code);
  const other=abs.encode(code);
  assert.equal(abs.decode(other),code);
  absolute+=other.length;
  offsets.set([id,length,ids.length],3*n);
  for(const k of ids)counts[k]++;
  length+=ids.length;
  series.push(Buffer.from(ids.buffer));
  if(split==='train'&&n%200===0)sample.push(ids.length);
 }
 mkdirSync(join(out,split),{recursive:true});
 save(stem+'.bin',Buffer.concat(series));
 save(stem+'.idx',Buffer.from(offsets.buffer));
 const disk=readFileSync(join(out,stem+'.bin')),idx=readFileSync(join(out,stem+'.idx'));
 assert.equal(idx.length,f.rows*12);assert.equal(disk.length,length*2);
 const saved=new Uint16Array(disk.buffer,disk.byteOffset,length);
 for(let n=0;n<data.length;n++){
  const {id,code}=JSON.parse(data[n]),start=idx.readUInt32LE(n*12+4),size=idx.readUInt32LE(n*12+8);
  assert.equal(idx.readUInt32LE(n*12),id);
  assert.equal(rel.decode(saved.subarray(start,start+size),record),code);
 }
 save(stem+'.json',JSON.stringify({...f,vocab:vocabHash,bin:sha(disk),idx:sha(idx),length,absolute,totalRefs,adjacent,sample,counts:[...counts],refs}));
}
