// Portable runtime. Only codec.mjs, schema.json and rules.json are needed.
import {codec} from './codec.mjs';
export function quantCodec(table,{mode,rules}){
 const {decode}=codec(table);
 function spec(op,args){
  if(!Object.hasOwn(rules,op))throw Error('Unknown instruction '+op);
  const spec=rules[op];
  if(!spec.types)return spec;
  const type=args[spec.index];
  if(!Object.hasOwn(spec.types,type))throw Error('Unknown warp '+type);
  return spec.types[type];
 }
 function scalar(s,p,read){
  if(!p||!Number.isFinite(+s))return s;
  const x=+s,{min,max,log,levels}=p;
  if(!read){
   if(x<min||x>max)return '!'+s;
   if(x===0&&min<0&&max>0)return '!0';
   const t=log?Math.log(x/min)/Math.log(max/min):(x-min)/(max-min);
   return String(Math.round(t*(levels-1)));
  }
  if(x<0||x>=levels||!Number.isInteger(x))throw Error('Invalid bin');
  if(x===0)return String(min);
  if(x===levels-1)return String(max);
  const t=x/(levels-1);
  return String(log?min*Math.pow(max/min,t):min+(max-min)*t);
 }
 function convert(code,seeds,read){
  return code.replace(/^(\d+=)(\w+)\((.*)\)$/gm,(_,idx,op,body)=>{
   const args=body?body.split(','):[],rules=spec(op,args);
   if(rules.length!==args.length)throw Error('Unexpected arity '+op);
   const values=args.map((s,i)=>{
    const p=rules[i];
    if(!p)return s;
    if(p==='seed'){
     if(read){
      if(!/^#\d+$/.test(s)||seeds[+s.slice(1)]===undefined)throw Error('Missing seed');
      return String(seeds[+s.slice(1)]);
     }
     if(!seeds.includes(+s))seeds.push(+s);
     return '#'+seeds.indexOf(+s);
    }
    if(p==='pair'){
     const pair=s.slice(1,-1).split(';').map(v=>v==='!0'&&read?'0':scalar(v,{min:-.25,max:.25,levels:mode==='adaptive'?65536:+mode},read));
     return '['+pair.join(';')+']';
    }
    if(read&&s.startsWith('!'))return s.slice(1);
    return scalar(s,p,read);
   });
   return idx+op+'('+values.join(',')+')';
  });
 }
 return {encode(code){const seeds=[];return {code:convert(code,seeds,false),seeds}},
 decode({code,seeds}){return decode(convert(code,seeds,true))}};
}
