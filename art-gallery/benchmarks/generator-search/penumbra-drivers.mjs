// Inspect the fields exactly as saved. No variation, culling, or renderer edits.
import fs from 'node:fs'
import {field,context} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {rng} from '../../dist/engine.js'
import {sample} from '../../dist/simulation.js'
const root='../../dist/atelier/runs/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
const read=k=>JSON.parse(fs.readFileSync(root+k+'.json'))
const output=root+'penumbra/support/'
fs.mkdirSync(output,{recursive:true})
function summarize(x){
 let lo=Infinity,hi=-Infinity,nonzero=0,marks=0,mean=0
 for(const v of x){
  if(!Number.isFinite(v))throw Error('Nonfinite field')
  if(Math.abs(v)>.00001)nonzero++
  if(v>.05)marks++
  lo=Math.min(lo,v)
  hi=Math.max(hi,v)
  mean+=v
 }
 return {lo,hi,nonzero:nonzero/x.length,marks:marks/x.length,mean:mean/x.length}
}
function inspect(key){
 stop()
 const file=output+key.replace('/','_')+'.json'
 if(fs.existsSync(file))return JSON.parse(fs.readFileSync(file))
 const g=renderPrograms(read(key))
 const ctx={...context(900),nativeResolution:true}
 const p=g.images[0]
 const layers=[]
 function step(op,path,depth){
  if(!op?.op||depth>9||op.op==='artworkChannel')return
  stop()
  const row={name:path+' '+op.op+' '+(op.channel??''),...summarize(field(op,ctx))}
  layers.push(row)
  if(op.op==='patternChannel'){
   const s=op.source
   if(s.op==='traceFlow'){
    const driver=field(s.field,{...context(192),nativeResolution:true})
    const random=rng(s.seed)
    let hit=0
    for(let i=0;i<s.strokeCount;i++)if(sample(driver,192,random()*192,random()*192)>.05)hit++
    row.starts=[hit,s.strokeCount]
   }
   step(s.field,path+'.'+s.op,depth+1)
  }else if(!['branches','growth','fracture','tiles','fluidChannel','reaction'].includes(op.op)){
   step(op.a,path+'.a',depth+1)
   step(op.b,path+'.b',depth+1)
  }
 }
 step(p.field,'f',0)
 step(p.alpha,'alpha',0)
 const report={key,material:p.treatment,layers}
 fs.writeFileSync(file+'.tmp',JSON.stringify(report),{flag:'wx'})
 fs.renameSync(file+'.tmp',file)
 return report
}
const keys=new Set(['best-1700-4/21','best-1700-4/28','best-1700-5/35','best-1730-0/38','best-1700-9/46',
 'best-1700-0/14','best-1700-2/17','best-1700-2/44','best-1700-8/22','1711/12','best-1610-5/54'])
for(const t of read('penumbra/archive'))if(t.area<.055)keys.add(t.key)
for(const k of keys){
 const {material,layers}=inspect(k)
 console.log(k,material,layers.map(x=>x.name.trim()+' '+[x.lo,x.hi,x.marks].map(v=>v.toFixed(4)).join('/')+(x.starts?' starts '+x.starts.join('/'):'')).join(' | '))
}
