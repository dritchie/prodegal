import fs from 'node:fs'
import {renderPrograms} from '../../dist/program-format.js'
import {field,context} from '../../dist/fields.js'
import {operationSettings} from '../../dist/operation-settings.js'
const root='../../dist/atelier/runs/'
const report=[],ids=new Set()
let total=0,forests=0
function walk(t,path,name){
 if(!t||typeof t!=='object')return
 if(t.op==='patternChannel'&&t.source?.op==='stipplePattern'){
  const pat=t.source
  const x=field(pat.field,{...context(192),nativeResolution:true}).slice().sort()
  const f=operationSettings(pat),mean=x.reduce((s,v)=>s+Math.min(1,Math.max(0,v)),0)/x.length
  const q=p=>x[Math.floor(p*x.length)]
  report.push({name,path,channel:t.channel,op:pat.field.op,port:pat.field.channel,mean,dots:Math.round(mean*f.dotCount),q:[x[0],q(.5),q(.95),q(.99),x.at(-1)]})
 }
 for(const [k,o] of Object.entries(t))if(typeof o==='object'&&o)walk(o,path+'/'+(t.op??t.treatment??k),name)
}
for(const id of fs.readdirSync(root).filter(v=>(+v>=1250&&+v<=1677)||(/^best-1\d+-\d+$/.test(v)&&+v.split('-')[1]<=1680&&(!v.startsWith('best-1680-')||+v.split('-')[2]<=2)))){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 for(const f of fs.readdirSync(root+id).filter(s=>/^\d\d\.json$/.test(s))){
  const s=fs.readFileSync(root+id+'/'+f,'utf8')
  total++
  if(!s.includes('keeper-forest'))continue
  const g=JSON.parse(s)
  if(g.lineage?.kind!=='keeper-forest'||g.lineage.experiment)continue
  forests++
  if(!s.includes('stipplePattern'))continue
  ids.add(id+'/'+f)
  walk(renderPrograms(g),'',id+'/'+f.slice(0,-5))
 }
}
fs.writeFileSync(root+'stipple-survey.json',JSON.stringify({total,forests,signals:ids.size,report}),{flag:'wx'})
console.log({total,forests,signals:ids.size,measured:report.length})
