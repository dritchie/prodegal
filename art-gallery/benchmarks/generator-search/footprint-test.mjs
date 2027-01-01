import fs from 'node:fs'
import {footprint} from './orbit-footprint.mjs'
const root='../../dist/atelier/runs/'
const read=p=>JSON.parse(fs.readFileSync(root+p+'.json'))
const pairs=read('weight/pairs'),votes=read('weight/votes')
const results=[]
for(const [i,{first}] of pairs.entries()){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const g=read('orbitThin/'+String(i).padStart(2,'0'))
 const sides=votes.map(v=>v.choices[i]===first?'fine':'soft')
 results.push({i,area:footprint(g),preference:sides[0]===sides[1]?sides[0]:'split'})
}
fs.writeFileSync(root+'weight/area.tmp',JSON.stringify(results))
fs.renameSync(root+'weight/area.tmp',root+'weight/area.json')
