// Check how well the 60x60 planning approximation predicts the actual
// threshold operation, before texture, color and any outline extraction.
import fs from 'node:fs'
import {renderPrograms} from '../../dist/program-format.js'
import {field,context} from '../../dist/fields.js'
import {groups} from './mass-plan.mjs'
const root='../../dist/atelier/runs/',v=process.argv[2],dir=root+v+'/'
if(!/^\d+$/.test(v))throw Error('expected a revision')
const results=[]
for(let i=0;i<64;i++){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const id=String(i).padStart(2,'0')
 const g=renderPrograms(JSON.parse(fs.readFileSync(dir+id+'.json')))
 if(g.lineage.experiment!=='groups')continue
 const out=dir+id+'.support.json'
 if(!fs.existsSync(out)){
  const {parts:plan,route}=g.lineage
  let mask=route==='paper'?g.images.at(-1).mask:g.images[0].field.a
  if(route==='outline')mask=mask.a
  if(mask.op!=='threshold')throw Error('unexpected mask in '+id)
  const f=field(mask,{...context(900),nativeResolution:true}),blocks=new Float64Array(3600)
  for(let j=0;j<f.length;j++)blocks[Math.floor(j/13500)*60+Math.floor(j%900/15)]+=f[j]/225
  const seen=[.2,.5,.8].map(level=>groups(blocks,level).parts)
  const matches=seen.map(actual=>actual.length===plan.length&&plan.every(p=>actual.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<.1)))
  fs.writeFileSync(out+'.tmp',JSON.stringify({id,plan,seen,matches}))
  fs.renameSync(out+'.tmp',out)
 }
 results.push(JSON.parse(fs.readFileSync(out)))
}
if(results.length!==24)throw Error('expected 24 spatial plans')
console.log(v,results.length,'midpoint matches',results.filter(s=>s.matches[1]).length,'all levels',results.filter(s=>s.matches.every(Boolean)).length)
fs.writeFileSync(dir+'support.tmp',JSON.stringify(results))
fs.renameSync(dir+'support.tmp',dir+'support.json')
