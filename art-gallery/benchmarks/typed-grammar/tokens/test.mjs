import {tokenizer,SIZE} from './tokenizer.mjs';
import {codec} from '../compact/codec.mjs';
import {quantCodec} from '../quant/quantized.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('../../../dist/',import.meta.url);
const load=name=>JSON.parse(readFileSync(new URL(name,root)));
const vocab=load('graph-tokens/vocab.json'),schema=load('type-only-dataset/schema.json');
assert.equal(createHash('sha256').update(JSON.stringify(vocab,null,1)).digest('hex'),load('graph-tokens/audit.json').vocabulary);
const {encode}=codec(schema),q=quantCodec(schema,load('graph-tokens/rules.json'));
const relative=tokenizer(vocab),absolute=tokenizer(vocab,{absolute:true});
const examples=[];
for(let i=1;i<=300;i++){
 const g=load('type-only/'+i+'.json'),record=q.encode(encode(g));
 const {code}=record;
 const ids=relative.encode(code),alt=absolute.encode(code);
 assert.equal(relative.decode(ids),code);
 assert.equal(absolute.decode(alt),code);
 assert(ids.every(x=>x<SIZE&&vocab.names[x]));
 assert.deepEqual(q.decode({...record,code:relative.decode(ids)}),q.decode(record));
 if([282,4,3,1,24].includes(i)){
  const groups=[];
  for(const id of ids){
   if(id===1||id===2||id>=32&&id<212)groups.push([]);
   groups.at(-1).push(id);
  }
  examples.push({i,code,groups,absolute:[...alt]});
 }
}
for(const t of [relative,absolute]){
 const lines=Array.from({length:514},(_,i)=>i+'=constant(0)');
 lines.push('514=add(@0,123,@513)');
 const far=lines.join('\n')+'\nreturn @514';
 assert.equal(t.decode(t.encode(far)),far);
 assert.throws(()=>t.encode('0=add(@0,5,@1)\nreturn @0'));
 assert.throws(()=>t.encode('0=constant(3,4)\nreturn @0'));
 for(const bad of [[1,2],[1,32,1277,2],[1,32,212,2],[1,32,1,2],[1,32,277],[1,32,277,2,0],[1,32,SIZE,2]])assert.throws(()=>t.decode(bad));
}
if(process.argv.includes('--examples'))writeFileSync(new URL('graph-tokens/examples.json',root),JSON.stringify(examples));
console.log('300 reviewed graphs passed in both modes. Extended references and malformed streams checked.');
