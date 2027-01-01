// Descriptive graph census. Read only. Never use branches of learned
// examples to reject or alter a learned program.
import fs from 'node:fs'
const root='../../dist/atelier/runs/'
const read=k=>JSON.parse(fs.readFileSync(root+k+'.json'))
const bank=read('references/forest')
const brush=new Set(),combined=new Set(),mixed=new Set(),partners={}
let count=0
for(const [id,g] of bank.entries())for(const n of g){
 const src=k=>g[parseInt(n.inputs[k])]?.form
 if(n.form==='traceFlow'&&src('flow')==='fluid'){brush.add(id);count++}
 if(!['add/vector','mix/vector'].includes(n.form))continue
 const pair=[src('a'),src('b')]
 if(!pair.includes('fluid'))continue
 combined.add(id)
 const other=pair.find(k=>k&&k!=='fluid')
 if(!other)continue
 mixed.add(id)
 partners[other]=(partners[other]??0)+1
}
console.log({keepers:bank.length,direct:brush.size,edges:count,combined:combined.size,mixed:mixed.size,partners})
function census(names){
 const counts={}
 let total=0
 for(const dir of names)for(let i=0;i<64;i++){
  if(fs.existsSync(root+'STOP'))process.exit(2)
  const seen=new Set()
  const kind=v=>v?.op==='fluidChannel'?'fluid':v?.op
  function walk(v){
   if(!v||typeof v!=='object')return
   if((v.op==='traceFlow')&&kind(v.flow)==='fluid')seen.add('direct')
   if((['add','mix'].includes(v.op)&&v.inputType==='velocity')||['vectorAdd','vectorMix'].includes(v.op)){
    const pair=[kind(v.a),kind(v.b)]
    if(pair.includes('fluid')){
     seen.add('combined')
     if(pair.some(k=>k&&k!=='fluid'))seen.add('mixed')
    }
   }
   if(v.treatment==='relief'&&v.field?.op==='gabor')seen.add('packetRelief')
   if(v.pipeline?.some(n=>n.op==='bloom'))seen.add('bloom')
   for(const [key,child] of Object.entries(v))if(key!=='lineage'&&key!=='colorPalette')walk(child)
  }
  walk(read(dir+'/'+String(i).padStart(2,'0')))
  for(const k of seen)counts[k]=(counts[k]??0)+1
  total++
 }
 console.log(names,total,counts)
}
for(const group of [['best-1620-0','best-1620-1','best-1620-2'],[1635,1636,1637],['gallery'],['rl'],['reedCross']])census(group)
if(process.argv.length>2)census(process.argv.slice(2))
