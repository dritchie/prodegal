import fs from 'node:fs'
import {createGzip} from 'node:zlib'
import {draw} from './distribution.mjs'
import {forms} from './spec.mjs'
import {compile} from './compile.mjs'
import {draw as old,exhausted} from '../grammar.mjs'
import {encodePrograms,renderPrograms} from '../../../dist/program-format.js'
import {validateProgram} from '../../../dist/hybrid-genome.js'
const path='cache/pilot/',file=process.argv[2],base=Number(file)
fs.mkdirSync(path,{recursive:true})
// Use the same lowered engine representation for both populations. Count unique
// operations by identity, skipping settings records and literal array entries.
function profile(program){
 const seen=new Map(),ops=[],pal=[],modes=[],warps=[],links=[]
 let reused=0,branches=0
 function visit(x){
  if(!x||typeof x!=='object')return []
  if(seen.has(x)){const result=seen.get(x);if(result.length)reused++;return result}
  const name=x.op??x.treatment??(x.kind==='hybrid'?x.method:['solid','composite'].includes(x.kind)?x.kind:null)
  const kids=Object.values(x).flatMap(visit)
  if(x.mode)modes.push(x.mode)
  if(x.type)warps.push(x.type)
  if(x.treatment)pal.push(x.colors?.join('')??String(x.palette))
  if(name){
   ops.push(name)
   if(kids.length>=2)branches++
   for(const k of kids)links.push(name+' ← '+k)
  }
  const result=name?[name]:kids
  seen.set(x,result);return result
 }
 visit(renderPrograms(program))
 return {ops,modes,warps,pal,branches,reused,links}
}
function structure(g){
 const depths=[],edges=[],used=new Set(),counts={}
 let far=0,duplicates=0
 for(const [i,n] of g.entries()){
  const deps=[]
  for(const [k,r] of Object.entries(n.inputs)){
   if(r.startsWith('@'))continue
   const j=parseInt(r)
   deps.push(depths[j])
   far=Math.max(far,i-j)
   if(used.has(j))duplicates++
   used.add(j)
   edges.push(n.form+'.'+k+' ← '+g[j].form+'.'+r.split('.')[1])
  }
  depths.push(deps.length?Math.max(...deps)+1:0)
  for(const [k,v] of Object.entries(n.params))if(typeof v==='number'&&k!=='seed')(counts[n.form+'.'+k]??=[]).push(v)
 }
 if(depths.at(-1)>8||g.length>96||used.size!==g.length-1)throw Error('structure invariant')
 return {depth:depths.at(-1),far,duplicates,edges,counts,forms:g.map(n=>n.form)}
}
if(file==='plan'){
 const counts=Object.fromEntries(Object.keys(forms).map(k=>[k,0]))
 for(let i=0;i<10;i++)for(const row of JSON.parse(fs.readFileSync(path+i+'.json')).rows)for(const k of row.forms)counts[k]++
 const targets=[]
 for(let j=0;j<500;j++){
  const k=Object.keys(counts).sort((a,b)=>counts[a]-counts[b])[0]
  targets.push(k);counts[k]++
 }
 fs.writeFileSync(path+'targets.json',JSON.stringify(targets))
 process.exit()
}
const targets=base===10?JSON.parse(fs.readFileSync(path+'targets.json')):null
const rows=[],rejects={},stream=createGzip({level:2})
stream.pipe(fs.createWriteStream(path+file+'.jsonl.gz'))
let trial=0,previous=0
while(rows.length<(targets?500:950)){
 const seed=(Math.imul(++trial+base*100000,2654435761)>>>0)
 const id=targets?9500+rows.length:base*950+rows.length,target=targets?.[rows.length]
 if(trial>3000)throw Error('Too many failures '+JSON.stringify(rejects))
 try{
  const {graph,stats}=draw(seed,target)
  const g=compile(graph)
  const summary=structure(graph),v2=profile(g)
  let og
  while(!og){
   try{const p=encodePrograms(old(100000000+base*100000+ ++previous));validateProgram(p);og=p}
   catch(e){if(e!==exhausted)throw e}
  }
  rows.push({id,seed,target,...summary,...stats,v2,v1:profile(og)})
  stream.write(JSON.stringify({id,g,og,graph})+'\n')
 }catch(e){
  const reason=e.message
  if(!/^(Invalid composition|dependent bounds|budget|Program exceeds|Invalid image graph)/.test(reason))throw e
  rejects[reason]=(rejects[reason]??0)+1
 }
}
stream.end()
fs.writeFileSync(path+file+'.json',JSON.stringify({rows,rejects,oldRetries:previous-rows.length}))
console.log(file,trial,previous,rejects)
