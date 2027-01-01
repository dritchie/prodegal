import fs from 'node:fs'
import {renderPrograms} from '../../dist/program-format.js'
import {context,field} from '../../dist/fields.js'
const root='../../dist/atelier/runs/'
let total=0,free=0,readers=0
const result=[]
function walk(g,t,path,k){
 if(!t||typeof t!=='object')return
 if(t.op==='artworkChannel'){
  readers++
  const p=t.artwork?.images?.[0]
  if(p?.treatment==='applyPalette'&&typeof p.alpha==='number'&&p.alpha<1&&t.artwork.images.length===1){
   const layer=g.images?.[0]
   const record={k,path,alpha:p.alpha,channel:t.channel,input:p.field.op,forms:g.lineage.forms}
   if(t.channel==='luminance'&&g.version===2&&g.images.length===1&&!layer.mask&&layer.kind==='paint'&&layer.field){
    const x=field(layer.field,{...context(192),nativeResolution:true}).slice().sort()
    record.quantiles=[0,.02,.1,.50,.90,.98,1].map(v=>x[Math.floor((x.length-1)*v)])
   }
   result.push(record)
  }
 }
 for(const [name,value] of Object.entries(t))if(value&&typeof value==='object')walk(g,value,path+'/'+(t.op??t.treatment??name),k)
}
for(const k of fs.readdirSync(root).filter(s=>(+s>=1250&&+s<=1686)||(/^best-1\d+-\d+$/.test(s)&&+s.split('-')[1]<=1690&&(!s.startsWith('best-1690')||+s.split('-')[2]<=2)))){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 for(const file of fs.readdirSync(root+k).filter(s=>/^\d\d\.json$/.test(s))){
  const s=fs.readFileSync(root+k+'/'+file,'utf8')
  total++
  if(!s.includes('keeper-forest'))continue
  const g=JSON.parse(s)
  if(g.lineage?.kind!=='keeper-forest'||g.lineage.experiment)continue
  free++
  if(!s.includes('artworkChannel'))continue
  const v=renderPrograms(g)
  walk(v,v.images??v.graph,'',k+'/'+file.slice(0,2))
 }
}
fs.writeFileSync(root+'readerLight-survey.json',JSON.stringify({total,free,readers,result}),{flag:'wx'})
console.log({total,free,readers,eligible:result.length})
