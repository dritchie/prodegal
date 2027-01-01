// Read only a library export. Leave the browser database and all saved
// programs untouched. Keep local study inputs outside the served site.
import fs from 'node:fs'
import {unpackState} from '../../dist/exploration.js'
import {renderHybrid} from '../../dist/hybrid-renderer.js'
import {renderPixels} from '../../dist/engine.js'
import {png} from '../guided-review/png.mjs'
const dir='favorite-study/'+process.argv[2]+'/',part=Number(process.argv[3])
const data=JSON.parse(fs.readFileSync(dir+'library.json'))
if(data.format!=='prodegal-library')throw Error('Expected a gallery export')
const {favorites,collections,favoriteFolders}=unpackState(data.library)
const rows=Object.entries(favorites).map(([id,g])=>({id,g,collection:collections[favoriteFolders[id]]?.name??'Unfiled'}))
const save=(p,bytes)=>{fs.writeFileSync(p+'.tmp',bytes);fs.renameSync(p+'.tmp',p)}
if(part===0)save(dir+'index.json',JSON.stringify(rows))
for(let i=part;i<rows.length;i+=3){
 if(fs.existsSync('../../dist/atelier/runs/STOP'))process.exit(2)
 const p=dir+String(i).padStart(3,'0')+'.png'
 if(fs.existsSync(p))continue
 const {g}=rows[i]
 const pixels=g.version===3?renderHybrid(g,900,undefined,{nativeResolution:true}):renderPixels(g,900,undefined,null,{nativeResolution:true})
 save(p,png(900,900,pixels))
 console.log(i,rows[i].collection)
}
