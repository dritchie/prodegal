// Only used for newly generated programs. Never rewrite imported or saved art.
const blends=new Set(['mix','vectorMix','difference','add','vectorAdd','subtract']);
const readers=new Set(['patternChannel','fluidChannel']);
function producer(node){
 return readers.has(node?.op)?node.source:node;
}
function settings(node){
 return JSON.stringify(Object.keys(node).sort().filter(k=>!node[k]?.op&&k!=='artwork').map(k=>[k,node[k]]));
}
export function hatchSlope(seed){
 return Math.imul(seed,0x9e3779b1)<0?-3.5:3.5;
}
export function assertDistinctBlends(genome){
 const seen=new WeakSet();

 function visit(n){
  if(!n||typeof n!=='object')return n;
  if(seen.has(n))return;
  seen.add(n);
  for(const k of Object.keys(n)){
   if(k!=='generationTrace'&&k!=='lineage'&&n[k]&&typeof n[k]==='object')visit(n[k]);
  }
  if(!blends.has(n.op))return n;
  const a=producer(n.a),b=producer(n.b);
  for(const [mapped,original] of [[a,b],[b,a]]){
   if(mapped?.op==='warp'&&original?.op&&JSON.stringify(producer(mapped.a))===JSON.stringify(original)){
    throw new Error('A warp cannot be combined with its original input');
   }
  }
  if(!a?.op||a.op!==b?.op||settings(a)===settings(b))return n;
  throw new Error('Parallel '+a.op+' variants cannot be combined with '+n.op);
 }
 visit(genome);
}
