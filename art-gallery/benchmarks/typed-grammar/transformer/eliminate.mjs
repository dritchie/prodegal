// Tokenizer output has one instruction per line, followed by a return.
// Keep the original order, including shared dependencies, and carry the
// original seed values across slot renumbering.
export function eliminateDeadCode(code,seeds){
 const lines=code.split('\n'),result=lines.pop();
 if(!lines.length||result!=='return @'+(lines.length-1))throw Error('Invalid return');
 const live=new Set([lines.length-1]);
 for(let i=lines.length-1;i>=0;i--){
  if(!live.has(i))continue;
  for(const [,n] of lines[i].matchAll(/@(\d+)/g)){
   if(+n>=i)throw Error('Invalid backward reference');
   live.add(+n);
  }
 }
 if(live.size===lines.length)return {code,seeds,nodes:lines.length};
 const indices=new Map(),slots=new Map(),values=[],out=[];
 for(const [i,line] of lines.entries()){
  if(!live.has(i))continue;
  indices.set(i,out.length);
  out.push(line.replace(/^\d+=/,out.length+'=')
   .replace(/@(\d+)/g,(_,n)=>'@'+indices.get(+n))
   .replace(/#(\d+)/g,(_,n)=>{
    if(!slots.has(n)){
     if(seeds[+n]===undefined)throw Error('Missing seed');
     slots.set(n,values.length);
     values.push(seeds[+n]);
    }
    return '#'+slots.get(n);
   }));
 }
 return {code:out.join('\n')+'\nreturn @'+(out.length-1),seeds:values,nodes:out.length};
}
