// All numbers are for complete batches. Membership of a drawing with a
// majority fragment is determined without the brush, render or decisions.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {largestPlate} from './flint.mjs'
const root='../../dist/atelier/runs/'
const pad=i=>String(i).padStart(2,'0')
function load(name){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 return JSON.parse(fs.readFileSync(root+name+'.json'))
}
function compare(name,source){
 if(!fs.existsSync(root+name+'/votes.json'))return
 const votes=load(name+'/votes'),pairs=load(name+'/pairs')
 assert.equal(votes.length,2)
 assert.equal(pairs.length,64)
 const rows=pairs.map(({first},i)=>{
  const g=load(source+'/'+pad(i))
  const area=source==='cleaveTurn'?largestPlate(g):g.lineage.area
  if(g.lineage.experiment==='flint')assert.equal(area,largestPlate(g))
  return {i,first,area}
 })
 for(const [label,group] of [['all',rows],['majority',rows.filter(t=>t.area>.5)],['broken',rows.filter(t=>t.area<=.5)]]){
  if(!group.length)continue
  for(const k of [0,1]){
   const side=t=>k?(t.first==='A'?'B':'A'):t.first
   const wins=group.filter(t=>votes.every(v=>v.choices[t.i]===side(t))).length
   const ids=score=>group.filter(t=>votes.every(v=>v[score].includes(pad(t.i)+side(t)))).map(t=>t.i)
   const strong=ids('strong'),novel=ids('novel')
   console.log(name,label,group.length,k,'wins',wins,'strong',strong.length,'novel',novel.length,'points',strong.length+novel.length,novel.join(','))
  }
 }
}
compare('cleave','cleaveTurn')
compare('coppice','coppiceMany')
compare('breaks','breaksFit')
compare('flint','flintNew')
for(const v of [1670,1680]){
 let numbers=[0,0,0,0,0],pages=0
 for(let i=0;i<3;i++){
  const key='best-'+v+'-'+(v===1670?i+8:i)
  const store='comparison-1680/'+i
  if(!fs.existsSync(root+key+'/review.json')||!fs.existsSync(root+store+'/mixed-review.json'))continue
  const full=load(key+'/review')
  const shuffled=load(store+'/mixed-review').results[key]
  const counts=[full.strong.length,full.novel.length,shuffled.strong.length,shuffled.novel.length,full.novel.filter(k=>shuffled.novel.includes(k)).length]
  numbers=numbers.map((n,j)=>n+counts[j])
  pages++
 }
 if(pages===3)console.log(v,'whole, shuffled, shared discoveries',numbers)
}
