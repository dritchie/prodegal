import {renderPrograms} from '../../dist/program-format.js'
// Characterize inputs to paint, never score the resulting artwork.
import fs from 'node:fs'
import {compile} from '../typed-grammar/language/compile.mjs'
import {forms} from '../typed-grammar/language/spec.mjs'
import {audit} from './forest.mjs'
import {rng} from '../../dist/engine.js'
import {context,field} from '../../dist/fields.js'
const root='../../dist/atelier/runs/',dir=root+'references/scalars-v2/'
fs.mkdirSync(dir,{recursive:true})
const bank=JSON.parse(fs.readFileSync(root+'references/forest.json'))
function extract(g,link){
 const nodes=[]
 function walk(ref){
  if(ref.startsWith('@'))throw Error('implicit')
  const [id,out]=ref.split('.'),n=g[id]
  if(nodes.length>=11||['material','root','solid','hybrid','stage','postProgram','composite'].includes(forms[n.form].kind)||n.form==='constant')throw Error('not standalone')
  const inputs=Object.fromEntries(Object.entries(n.inputs).map(([key,x])=>[key,walk(x)]))
  nodes.push({...n,inputs})
  return (nodes.length-1)+'.'+out
 }
 const port=walk(link)
 if(nodes.length>11)throw Error('length')
 audit(nodes)
 return {nodes,port}
}
const buckets=new Map(),r=rng(414913)
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(forms[n.form]?.kind!=='material')continue
 let part
 try{part=extract(g,n.inputs.field)}catch{continue}
 const key=part.nodes.at(-1).form
 if(!buckets.has(key))buckets.set(key,[])
 buckets.get(key).push({id,j,...part})
}
const order=[]
while(order.length<384&&buckets.size){
 for(const [key,list] of buckets){
  order.push(list.splice(Math.floor(r()*list.length),1)[0])
  if(!list.length)buckets.delete(key)
 }
}
function describe({nodes,port}){
 const art=compile([...nodes,{form:'applyPalette',params:{palette:1},inputs:{field:port}},{form:'art',params:{seed:1},inputs:{color:nodes.length+'.color'}}])
 const n=900,f=field(renderPrograms(art).images[0].field,{...context(n),nativeResolution:true})
 const cells=new Float64Array(15*15),layout=new Float64Array(60*60)
 let sum=0,ss=0
 for(let i=0;i<n*n;i++){
  const x=f[i]
  if(!Number.isFinite(x))throw Error('nonfinite')
  layout[Math.floor(i/(15*n))*60+Math.floor(i%n/15)]+=x/225
  sum+=x;ss+=x*x;cells[Math.floor(i/(60*n))*15+Math.floor(i%n/60)]+=x/3600
 }
 const mean=sum/f.length,variance=Math.max(0,ss/f.length-mean*mean)
 const coarse=cells.reduce((s,x)=>s+(x-mean)**2,0)/cells.length
 return {layout:Array.from(layout,x=>Math.round(x*10000)/10000),mean,sd:Math.sqrt(variance),broad:Math.min(1,coarse/(variance+1e-10))}
}
const name=i=>dir+i+'.json'
function save(p,data){
 fs.writeFileSync(p+'.part',JSON.stringify(data));fs.renameSync(p+'.part',p)
}
if(process.argv[2]==='join'){
 const data=order.slice(0,384).map((obj,i)=>{
  const d=JSON.parse(fs.readFileSync(name(i)))
  if(d.id!==obj.id||d.j!==obj.j)throw Error('stale bank')
  return {...obj,...d}
 })
 if(data.length!==384||data.filter(x=>x.sd>.02).length<200)throw Error('incomplete')
 const list=data.map(({layout,...rest})=>rest)
 const file=root+'references/signals.json'
 if(fs.existsSync(file)&&JSON.stringify(list)!==fs.readFileSync(file,'utf8'))throw Error('signal bank changed')
 save(file,list)
 save(root+'references/layouts.json',data.filter(d=>d.broad>.60&&d.sd>.05).map(({id,j,layout})=>({id,j,layout})))
 console.log('verified',data.length,data.filter(x=>x.sd>.02).length)
}else for(let i=+process.argv[2];i<384;i+=3){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 if(fs.existsSync(name(i)))continue
 const obj=order[i],{id,j}=obj
 const values=describe(obj)
 save(name(i),{id,j,...values})
 if(i%30===0)console.log(i,values.sd)
}
