// Straight-line programs. Arrays contain atomic arguments or backward references.
// Restore named hybrid edges from the same references used by ordinary operations.
const symbol=/^[A-Za-z_][A-Za-z0-9_.-]*$/;
const literal=/^(?:true|false|null)$/;
function fail(s){throw Error(s)}
function checkKey(k){
 if(!symbol.test(k)||['constructor','prototype','__proto__'].includes(k))fail('Invalid key '+k);
 return k;
}
function atom(x){
 if(typeof x==='string'){
  if(!symbol.test(x)||literal.test(x))fail('Unsupported enum '+x);
  return x;
 }
 if(typeof x==='number'&&Number.isFinite(x))return String(x);
 if(x===true||x===false||x===null)return String(x);
 fail('Invalid literal');
}
function name(n){
 if(n.op)return n.inputType==='velocity'?'velocity_'+n.op:n.op;
 if(n.kind==='hybrid')return 'cross_'+n.method;
 if(n.kind==='source')return 'source';
 if(n.version&&n.original)return 'patternFormat';
 if(n.version===3&&n.graph)return 'hybrid';
 if(n.version===2&&n.layers)return 'art';
 if(n.mode)return 'map_'+n.mode;
 if(n.type)return 'warp_'+n.type;
 if(n.image)return 'layer';
 if(n.dag)return 'graph';
 return 'settings';
}
function signature(n){return name(n)+'/'+Object.keys(n).join(',')}
function unfold(g){
 const nodes=new Map();
 for(const [label,node] of Object.entries(g.nodes)){
  const copy={label,...node};
  if(node.kind==='hybrid'){
   copy.a=nodes.get(node.a);copy.b=nodes.get(node.b);
   if(!copy.a||!copy.b)fail('Non-topological hybrid');
  }
  nodes.set(label,copy);
 }
 return {dag:nodes.get(g.root)};
}
function fold(dag){
 const nodes={},seen=new Set();
 function add(n){
  if(seen.has(n))return n.label;
  const {label,...node}=n;
  checkKey(label);
  if(node.kind==='hybrid'){node.a=add(node.a);node.b=add(node.b)}
  if(Object.hasOwn(nodes,label))fail('Duplicate label');
  nodes[label]=node;seen.add(n);return label;
 }
 return {root:add(dag),nodes};
}
export function learn(programs){
 const forms=new Map();
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(Array.isArray(n)){n.forEach(visit);return}
  if(n.root&&n.nodes)n=unfold(n);
  const sig=signature(n);
  if(!forms.has(sig))forms.set(sig,{base:name(n),keys:Object.keys(n),fixed:{},count:0});
  const form=forms.get(sig);
  for(const k of form.keys){
   const v=n[k];
   if(!form.count&&(typeof v!=='object'||Array.isArray(v)&&!v.length))form.fixed[k]=v;
   else if(form.fixed[k]!==v&&!(Array.isArray(v)&&!v.length&&Array.isArray(form.fixed[k])))delete form.fixed[k];
   visit(v);
  }
  form.count++;
 }
 for(const g of programs)visit(g);
 const table={};
 for(const form of [...forms.values()].sort((a,b)=>b.count-a.count)){
  const {base,keys,fixed,count}=form;
  if(count<32)continue;
  let op=base;
  for(let i=2;Object.hasOwn(table,op);i++)op=base+i;
  table[checkKey(op)]={base,keys,fixed};
 }
 return table;
}
export function codec(table){
 const bySignature=new Map();
 for(const [op,{base,keys,fixed}] of Object.entries(table)){
  bySignature.set(base+'/'+keys.join(','),{op,keys,fixed});
 }
 function encode(program){
  const lines=[],memo=new Map();
  function arg(n){
   if(!n||typeof n!=='object')return atom(n);
   if(Array.isArray(n))return '['+n.map(arg).join(';')+']';
   if(n.root&&n.nodes)n=unfold(n);
   const form=bySignature.get(signature(n));
   const args=[];
   let op;
   if(form&&Object.entries(form.fixed).every(([k,v])=>n[k]===v||Array.isArray(v)&&Array.isArray(n[k])&&!n[k].length)){
    op=form.op;
    for(const k of form.keys)if(!Object.hasOwn(form.fixed,k))args.push(arg(n[k]));
   }else{
    op='named_'+checkKey(name(n));
    for(const k of Object.keys(n))args.push(checkKey(k)+'='+arg(n[k]));
   }
   const expr=op+'('+args.join(',')+')';
   if(!memo.has(expr)){
    memo.set(expr,'@'+lines.length);
    lines.push(lines.length+'='+expr);
   }
   return memo.get(expr);
  }
  const root=arg(program);
  return lines.join('\n')+'\nreturn '+root;
 }
 function decode(code){
  const lines=code.split('\n'),last=lines.pop(),nodes=[];
  function read(s){
   if(/^@(?:0|[1-9]\d*)$/.test(s))return nodes[Number(s.slice(1))]??fail('Invalid reference '+s);
   if(s==='[]')return [];
   if(s.startsWith('[')&&s.endsWith(']'))return s.slice(1,-1).split(';').map(read);
   if(literal.test(s))return JSON.parse(s);
   if(symbol.test(s))return s;
   if(s!==''&&Number.isFinite(+s)&&String(+s)===s)return +s;
   fail('Invalid argument '+s);
  }
  for(const line of lines){
   const m=/^(\d+)=([A-Za-z_][\w.-]*)\(([^()]*)\)$/.exec(line);
   if(!m||m[1]!==String(nodes.length))fail('Invalid instruction '+nodes.length);
   const [, ,op,body]=m, args=body?body.split(','):[];
   const n={};
   if(op.startsWith('named_')){
    for(const item of args){
     const [k,s,extra]=item.split('=');
     if(extra!==undefined||!s||Object.hasOwn(n,k))fail('Invalid named argument');
     n[checkKey(k)]=read(s);
    }
    if(op!=='named_'+name(n))fail('Incorrect operation');
   }else{
    if(!Object.hasOwn(table,op))fail('Unknown operation '+op);
    const {keys,fixed}=table[op];
    let i=0;
    for(const k of keys)n[k]=Object.hasOwn(fixed,k)?(Array.isArray(fixed[k])?[]:fixed[k]):read(args[i++]??'');
    if(i!==args.length)fail('Wrong argument count');
   }
   nodes.push(n.dag?fold(n.dag):n);
  }
  if(!nodes.length||last!=='return @'+(nodes.length-1))fail('Invalid return');
  return nodes.at(-1);
 }
 return {encode,decode};
}
