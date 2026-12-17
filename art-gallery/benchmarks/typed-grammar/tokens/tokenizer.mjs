// Graph tokens v1. Numerical prefixes are quotient digits in base 1,000.
// The frozen compact-v2 signature table is used only for operation arities.
export const SIZE=2048, PAD=0, BOS=1, EOS=2;
const FLOAT=3,EXACT=4,SYMBOL=5,FAR=6,SEED_EXT=7,LONG=8,LIST=16,OP=32,
 HIGH=212,NUMBER=277,REF=1277,SEED=1789,ENUM=1917;
const literals=['!0','0.12','0.3','0.025','0.05','0.08'];
const label=/^[a-zA-Z_][a-zA-Z0-9_.-]*$/;
function requireThat(ok,why){if(!ok)throw new Error(why)}
export function vocabulary(schema,trainingCodes){
 const ops=Object.entries(schema).map(([name,f])=>[name,f.keys.filter(k=>!Object.hasOwn(f.fixed,k))]);
 requireThat(ops.length===HIGH-OP,'Unexpected signature count');
 const freq=new Map();
 for(const code of trainingCodes){
  for(const line of code.split('\n').slice(0,-1)){
   for(const x of line.slice(line.indexOf('(')+1,-1).split(/[,;\[\]]/)){
    if(label.test(x))freq.set(x,(freq.get(x)??0)+1);
   }
  }
 }
 const enums=[...freq.keys()].sort((a,b)=>freq.get(b)-freq.get(a)||(a<b?-1:a>b?1:0)).slice(0,SIZE-ENUM);
 const names=Array(SIZE).fill(null);
 function add(start,list){list.forEach((s,i)=>{requireThat(names[start+i]===null,'Vocabulary overlap');names[start+i]=s})}
 const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
 add(0,['PAD','BOS','EOS','FLOAT64','EXACT64','ASCII','FAR','SEED_EXT','LIST_EXT']);
 add(9,literals.map(x=>'literal:'+x));
 add(LIST,range(16,i=>'length:'+i));
 add(OP,ops.map(([k])=>'op:'+k));
 add(HIGH,range(65,i=>'high:'+(i+1)));
 add(NUMBER,range(1000,i=>'num:'+i));
 add(REF,range(512,i=>'back:'+(i+1)));
 add(SEED,range(128,i=>'seed:'+i));
 add(ENUM,enums.map(k=>'enum:'+k));
 return {format:'graph-tokens-v1',size:SIZE,ops,enums,names};
}
export function tokenizer(vocab,{absolute=false}={}){
 requireThat(vocab.format==='graph-tokens-v1'&&vocab.size===SIZE,'Vocabulary format');
 const ops=new Map(vocab.ops.map(([name,ports],i)=>[name,{id:OP+i,ports}]));
 const enums=new Map(vocab.enums.map((s,i)=>[s,ENUM+i]));
 const bytes=new DataView(new ArrayBuffer(8));
 function encode(code){
  const out=[BOS],lines=code.split('\n'),ret=lines.pop();
  requireThat(lines.length&&ret==='return @'+(lines.length-1),'Invalid return');
  function uint(x){
   requireThat(Number.isInteger(x)&&x>=0&&x<=65535,'Integer out of bounds');
   if(x>=1000)out.push(HIGH+Math.floor(x/1000)-1);
   out.push(NUMBER+x%1000);
  }
  function arg(s,i){
   const first=s[0];
   if(first==='['){
    requireThat(s.endsWith(']'),'Unterminated array');
    const list=s==='[]'?[]:s.slice(1,-1).split(';');
    if(list.length<16)out.push(LIST+list.length);
    else{out.push(LONG);uint(list.length)}
    for(const item of list){requireThat(item[0]!=='[','Nested list');arg(item,i)}
   }else if(first==='@'||first==='#'){
    const j=Number(s.slice(1));
    requireThat(Number.isInteger(j)&&j>=0&&s===first+j,'Invalid index');
    if(first==='@'){
     requireThat(j<i,'Forward reference');
     const n=absolute?j:i-j-1;
     if(n<512)out.push(REF+n);else{out.push(FAR);uint(n)}
    }else if(j<128)out.push(SEED+j);else{out.push(SEED_EXT);uint(j)}
   }else if(/^(0|[1-9]\d*)$/.test(s)&&+s<=65535)uint(+s);
   else if(enums.has(s))out.push(enums.get(s));
   else if(literals.includes(s))out.push(9+literals.indexOf(s));
   else if(label.test(s)){
    out.push(SYMBOL);uint(s.length);
    for(const c of s)out.push(NUMBER+c.charCodeAt(0));
   }else{
    const raw=first==='!'?s.slice(1):s,x=+raw;
    requireThat(Number.isFinite(x)&&String(x)===raw,'Invalid literal '+s);
    out.push(first==='!'?EXACT:FLOAT);
    bytes.setFloat64(0,x);
    for(let j=0;j<8;j++)out.push(NUMBER+bytes.getUint8(j));
   }
  }
  for(let i=0;i<lines.length;i++){
   const m=/^(\d+)=(\w+)\((.*)\)$/.exec(lines[i]);
   requireThat(m&&m[1]===String(i)&&ops.has(m[2]),'Invalid instruction '+i);
   const op=ops.get(m[2]),args=m[3]?m[3].split(','):[];
   requireThat(op.ports.length===args.length,'Invalid arity for '+m[2]);
   out.push(op.id);
   for(const s of args)arg(s,i);
  }
  out.push(EOS);
  return Uint16Array.from(out);
 }
 function decode(ids,onRef){
  let p=0;
  const lines=[];
  function take(){
   const id=ids[p++];
   requireThat(Number.isInteger(id)&&id>=0&&id<SIZE,'Invalid or missing token');
   return id;
  }
  function low(){
   const n=take()-NUMBER;requireThat(n>=0&&n<1000,'Expected base-1000 digit');return n;
  }
  function uint(){
   const id=ids[p],hi=id>=HIGH&&id<NUMBER?take()-HIGH+1:0;
   const n=1000*hi+low();
   requireThat(n<=65535,'Oversized integer');return n;
  }
  function arg(op,port,inside=false){
   const id=take();
   if(id>=NUMBER&&id<REF)return String(id-NUMBER);
   if(id>=HIGH&&id<NUMBER){p--;return String(uint())}
   if(id>=REF&&id<SEED||id===FAR){
    const n=id===FAR?uint():id-REF,i=lines.length,j=absolute?n:i-1-n;
    requireThat(j>=0&&j<i,'Invalid backward reference');
    if(onRef)onRef(op,port,i,j);
    return '@'+j;
   }
   if(id>=SEED&&id<ENUM||id===SEED_EXT)return '#'+(id===SEED_EXT?uint():id-SEED);
   if(id>=ENUM&&vocab.enums[id-ENUM]!==undefined)return vocab.enums[id-ENUM];
   if(id>=9&&id<9+literals.length)return literals[id-9];
   if(!inside&&(id===LONG||id>=LIST&&id<OP)){
    const n=id===LONG?uint():id-LIST,a=[];
    requireThat(n<=ids.length-p,'Truncated list');
    for(let i=0;i<n;i++)a.push(arg(op,port,true));
    return '['+a.join(';')+']';
   }
   if(id===SYMBOL){
    const n=uint();let s='';
    for(let i=0;i<n;i++)s+=String.fromCharCode(low());
    requireThat(label.test(s),'Invalid enum');return s;
   }
   if(id===FLOAT||id===EXACT){
    for(let j=0;j<8;j++){const b=low();requireThat(b<=255,'Invalid byte');bytes.setUint8(j,b)}
    const x=bytes.getFloat64(0);requireThat(Number.isFinite(x),'Invalid float');
    return (id===EXACT?'!':'')+String(x);
   }
   throw Error('Invalid argument token '+id);
  }
  requireThat(take()===BOS,'Expected BOS');
  while(ids[p]!==EOS){
   const op=take()-OP;
   requireThat(op>=0&&op<vocab.ops.length,'Expected operation');
   const [name,keys]=vocab.ops[op],args=[];
   for(let port=0;port<keys.length;port++)args.push(arg(op,port));
   lines.push(lines.length+'='+name+'('+args.join(',')+')');
  }
  requireThat(lines.length&&p+1===ids.length,'Empty program or trailing data');
  return lines.join('\n')+'\nreturn @'+(lines.length-1);
 }
 return {encode,decode};
}
