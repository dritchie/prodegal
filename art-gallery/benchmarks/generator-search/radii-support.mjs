// Diagnose native loss of coverage in archived graphs without changing
// operators, re-rendering different settings, or ranking alternatives.
import fs from 'node:fs'
import {renderPrograms} from '../../dist/program-format.js'
import {context,field} from '../../dist/fields.js'
import {rng} from '../../dist/engine.js'
import {sample} from '../../dist/simulation.js'
const root='../../dist/atelier/runs/'
const stop=()=>{if(fs.existsSync(root+'STOP'))process.exit(2)}
const read=path=>JSON.parse(fs.readFileSync(root+path+'.json'))
function chain(v){
 const outer=v.images?.[0]
 if(v.version!==2||v.images?.length!==1||outer.kind!=='paint'||outer.mask||!outer.field)return []
 const path=[]
 for(let n=outer.field;n?.op;){
  path.push(n)
  if(['branches','fracture','growth'].includes(n.op))break
  n=n.op==='patternChannel'?n.source:n.op==='traceFlow'?n.field:n.a
 }
 return path
}
function inspect(key){
 stop()
 const path=chain(renderPrograms(read(key)))
 const c={...context(900),nativeResolution:true}
 console.log(key)
 for(const op of path.reverse()){
  if(op.op==='traceFlow')continue
  const data=field(op,c)
  let positive=0,clear=0,max=-Infinity
  for(const v of data){
   if(v>.00001)positive++
   if(v>.05)clear++
   max=Math.max(max,v)
  }
  console.log(op.op,op.channel??'',positive,clear,'of',data.length,'peak',max.toFixed(3))
  if(op.op==='isocontour'){
   const pen=path.find(n=>n.op==='traceFlow')
   if(!pen)continue
   // Native strokes sample a fixed 192² field (patterns.js and fields.js).
   if(pen.randomBefore?.length)throw Error('Replay the preceding patterns first')
   const starts=field(pen.field,{...context(192),nativeResolution:true})
   const rand=rng(pen.seed)
   let hits=0
   for(let i=0;i<pen.strokeCount;i++)if(sample(starts,192,rand()*192,rand()*192)>.05)hits++
   console.log('starts picking up over .05',hits,pen.strokeCount)
  }
 }
}
for(const key of ['best-1700-0/14','best-1700-2/17','best-1700-2/44'])inspect(key)
const counts=new Map(),totals=new Map()
let free=0,solo=0
for(const folder of fs.readdirSync(root).filter(s=>(+s>=1250&&+s<=1700)||(/^best-1\d+-\d+$/.test(s)&&+s.split('-')[1]<=1700))){
 stop()
 for(const f of fs.readdirSync(root+folder).filter(s=>/^\d\d\.json$/.test(s))){
  const key=folder+'/'+f.slice(0,2)
  const g=read(key)
  if(g.lineage?.kind!=='keeper-forest'||g.lineage.experiment)continue
  free++
  const path=chain(g)
  if(!path.length)continue
  solo++
  const leaf=path.at(-1)
  if(!['branches','fracture','growth'].includes(leaf.op)||leaf.channel!=='orientation')continue
  const which=path.map(n=>n.op).reverse().join(' > ')
  const list=counts.get(which)??[]
  list.push(key)
  counts.set(which,list)
  totals.set(leaf.op,1+(totals.get(leaf.op)??0))
 }
}
console.log({free,solo},Object.fromEntries(totals))
for(const [name,list] of counts)if(list.length>1||list.some(n=>n.startsWith('best-1700')))console.log(name,list.length,list.slice(0,4))
